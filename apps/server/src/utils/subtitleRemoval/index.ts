import { delimiter, dirname, extname, isAbsolute, join, resolve, sep } from "node:path";
import { existsSync, mkdir, realpath, rm, stat, statSync, writeAtomic } from "@solodrama/file";
import conf from "@/utils/conf";
import { prepareWorkspaceFfmpeg } from "@/utils/ffmpeg";

const engineVersion = "lamaTorchscript";
const maxRegionCount = 32;

export type SubtitleRegion = {
  x: number;
  y: number;
  width: number;
  height: number;
  start?: number;
  end?: number;
};

export type SubtitleRemovalOptions = {
  regions: SubtitleRegion[];
};

export type SubtitleRemovalInput = {
  source: string;
  output: string;
  options: SubtitleRemovalOptions;
};

export type SubtitleRemovalEvent =
  | { type: "progress"; progress: number; message: string }
  | { type: "warning"; message: string }
  | { type: "complete"; width: number; height: number; duration: number; elapsedMs: number }
  | { type: "error"; message: string };

export type SubtitleRemovalStatus = {
  available: boolean;
  engineVersion: string;
  cuda: boolean;
  modelReady: boolean;
  message: string;
};

type ToolPaths = {
  toolHome: string;
  pythonPath: string;
  workerPath: string;
  modelPath: string;
  workRoot: string;
};

type EngineProbe = SubtitleRemovalStatus & {
  device: "cuda" | "cpu";
  paths: ToolPaths;
};

type WorkerRegion = {
  start: number;
  end: number;
  boxes: [number, number, number, number][];
};

let cachedProbe: { at: number; value: EngineProbe } | undefined;

function errorStatus(message: string, status: number) {
  return Object.assign(new Error(message), { status });
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function isDirectory(path: string) {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

export function resolveSubtitleRemovalPaths(): ToolPaths {
  const envHome = process.env.SOLODRAMA_SUBTITLE_REMOVAL_HOME?.trim() ?? "";
  const dataParent = dirname(dirname(conf.path));
  const candidates = [
    envHome,
    join(dataParent, "tools", "subtitleRemover"),
    join(process.cwd(), "tools", "subtitleRemover"),
    join(dirname(conf.path), "subtitleRemover"),
  ].filter(Boolean);
  const toolHome = resolve(candidates.find(isDirectory) ?? candidates[0] ?? join(process.cwd(), "tools", "subtitleRemover"));
  const envPython = process.env.SOLODRAMA_SUBTITLE_REMOVAL_PYTHON?.trim() ?? "";
  return {
    toolHome,
    pythonPath: envPython || (process.platform === "win32" ? join(toolHome, "venv", "Scripts", "python.exe") : join(toolHome, "venv", "bin", "python")),
    workerPath: join(toolHome, "lamaInpaintWorker.py"),
    modelPath: join(toolHome, "models", "lamaTorchscript.pt"),
    workRoot: join(toolHome, "work"),
  };
}

function workerEnv(paths: ToolPaths, ffmpegDir = "") {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (typeof value === "string") env[key] = value;
  }
  Object.assign(env, {
    TORCH_HOME: join(paths.toolHome, "cache", "torch"),
    XDG_CACHE_HOME: join(paths.toolHome, "cache"),
    TEMP: join(paths.toolHome, "temp"),
    TMP: join(paths.toolHome, "temp"),
    PYTHONUNBUFFERED: "1",
    PYTHONIOENCODING: "utf-8",
  });
  const pathKey = Object.keys(env).find(key => key.toLowerCase() === "path") ?? "PATH";
  env[pathKey] = [ffmpegDir, env[pathKey]].filter(Boolean).join(delimiter);
  return env;
}

async function ensureRuntimeDirectories(paths: ToolPaths) {
  for (const directory of [join(paths.toolHome, "cache", "torch"), join(paths.toolHome, "cache"), join(paths.toolHome, "temp"), paths.workRoot]) {
    await mkdir(directory, { recursive: true });
  }
}

async function readTextTail(stream: ReadableStream<Uint8Array>, limit = 16000) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let text = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      text += decoder.decode(value, { stream: true });
      if (text.length > limit) text = text.slice(-limit);
    }
    text += decoder.decode();
    return text;
  } finally {
    reader.releaseLock();
  }
}

function probeScript() {
  return [
    "import json",
    "import torch, cv2, numpy",
    "cuda = bool(torch.cuda.is_available())",
    "print(json.dumps({'cuda': cuda, 'torch': torch.__version__, 'device': torch.cuda.get_device_name(0) if cuda else ''}))",
  ].join("\n");
}

async function probeEngine(): Promise<EngineProbe> {
  const paths = resolveSubtitleRemovalPaths();
  const base = {
    engineVersion,
    cuda: false,
    modelReady: existsSync(paths.modelPath),
    device: "cpu" as const,
    paths,
  };
  const missing = [
    !existsSync(paths.pythonPath) ? "Python 环境" : "",
    !existsSync(paths.workerPath) ? "LaMa 推理脚本" : "",
    !existsSync(paths.modelPath) ? "LaMa TorchScript 模型" : "",
  ].filter(Boolean);
  if (missing.length) return { ...base, available: false, message: `本机 LaMa 引擎缺少${missing.join("、")}` };
  await ensureRuntimeDirectories(paths);
  let proc: ReturnType<typeof Bun.spawn> | undefined;
  try {
    proc = Bun.spawn({
      cmd: [paths.pythonPath, "-c", probeScript()],
      cwd: paths.toolHome,
      env: workerEnv(paths),
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
      windowsHide: true,
    });
    const timer = setTimeout(() => { try { proc?.kill(); } catch { /* 进程已经结束 */ } }, 30000);
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout as ReadableStream<Uint8Array>).text(),
      new Response(proc.stderr as ReadableStream<Uint8Array>).text(),
      proc.exited,
    ]);
    clearTimeout(timer);
    if (exitCode !== 0) return { ...base, available: false, message: `探测 LaMa 引擎失败：${stderr.trim().slice(-500) || `退出码 ${exitCode}`}` };
    const line = stdout.split(/\r?\n/).reverse().find(item => item.trim().startsWith("{"));
    if (!line) return { ...base, available: false, message: "LaMa 引擎没有返回有效探测结果" };
    const data = JSON.parse(line) as { cuda?: boolean; torch?: string; device?: string };
    const cuda = data.cuda === true;
    return {
      ...base,
      available: true,
      cuda,
      device: cuda ? "cuda" : "cpu",
      message: cuda ? `LaMa 本机 GPU 可用${data.device ? `（${data.device}）` : ""}` : "LaMa 本机 CPU 模式，速度较慢",
    };
  } catch (error) {
    return { ...base, available: false, message: `探测 LaMa 引擎失败：${errorMessage(error)}` };
  }
}

async function getEngineProbe() {
  if (cachedProbe && Date.now() - cachedProbe.at < 30000) return cachedProbe.value;
  const value = await probeEngine();
  cachedProbe = { at: Date.now(), value };
  return value;
}

export async function getSubtitleRemovalStatus(): Promise<SubtitleRemovalStatus> {
  const probe = await getEngineProbe();
  return {
    available: probe.available,
    engineVersion: probe.engineVersion,
    cuda: probe.cuda,
    modelReady: probe.modelReady,
    message: probe.message,
  };
}

function resolveInsideWorkspace(root: string, relativePath: string, label: string) {
  if (!relativePath || /[\x00-\x1f]/.test(relativePath) || isAbsolute(relativePath) || /^[a-zA-Z]:/.test(relativePath)) {
    throw errorStatus(`${label}路径无效`, 400);
  }
  const parts = relativePath.replaceAll("\\", "/").split("/");
  if (parts.some(part => !part || part === "..")) throw errorStatus(`${label}路径无效`, 400);
  const full = resolve(root, ...parts);
  if (full !== root && !full.startsWith(`${root}${sep}`)) throw errorStatus(`${label}必须位于工作区内`, 400);
  return full;
}

function assertInsideWorkspace(root: string, path: string, label: string) {
  if (path !== root && !path.startsWith(`${root}${sep}`)) throw errorStatus(`${label}必须位于工作区内`, 400);
}

async function resolveSourcePath(cwd: string, relativePath: string) {
  const root = await realpath(cwd);
  const candidate = resolveInsideWorkspace(root, relativePath, "源视频");
  const info = await stat(candidate).catch(() => undefined);
  if (!info?.isFile()) throw errorStatus("源视频文件不存在", 404);
  const actual = await realpath(candidate);
  assertInsideWorkspace(root, actual, "源视频");
  return actual;
}

async function resolveOutputPath(cwd: string, relativePath: string) {
  const root = await realpath(cwd);
  const candidate = resolveInsideWorkspace(root, relativePath, "输出视频");
  if (extname(candidate).toLowerCase() !== ".mp4") throw errorStatus("去字幕输出必须是 MP4 文件", 400);
  const parent = await realpath(dirname(candidate)).catch(() => undefined);
  if (!parent) throw errorStatus("输出目录不存在", 404);
  assertInsideWorkspace(root, parent, "输出视频");
  const parentInfo = await stat(parent);
  if (!parentInfo.isDirectory()) throw errorStatus("输出目录无效", 400);
  const existing = await stat(candidate).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return undefined;
    throw error;
  });
  if (existing) throw errorStatus("输出文件已存在，请重新发起任务", 409);
  return candidate;
}

function parseFrameRate(value: unknown) {
  const text = String(value ?? "").trim();
  if (!text) return 0;
  const [numerator, denominator] = text.split("/");
  if (denominator === undefined) return Number(text) || 0;
  const top = Number(numerator);
  const bottom = Number(denominator);
  return Number.isFinite(top) && Number.isFinite(bottom) && bottom > 0 ? top / bottom : 0;
}

async function probeMedia(ffprobe: string, file: string, label: string) {
  const proc = Bun.spawn({
    cmd: [ffprobe, "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate,avg_frame_rate,duration:format=duration", "-of", "json", file],
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
    windowsHide: true,
  });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout as ReadableStream<Uint8Array>).text(),
    new Response(proc.stderr as ReadableStream<Uint8Array>).text(),
    proc.exited,
  ]);
  if (exitCode !== 0) throw errorStatus(`${label}画面信息读取失败：${stderr.trim().slice(-300) || `退出码 ${exitCode}`}`, 400);
  let data: { streams?: { width?: number; height?: number; r_frame_rate?: string; avg_frame_rate?: string; duration?: string }[]; format?: { duration?: string } };
  try { data = JSON.parse(stdout); }
  catch { throw errorStatus(`${label}画面信息格式无效`, 400); }
  const stream = data.streams?.[0];
  const width = Number(stream?.width);
  const height = Number(stream?.height);
  const duration = Number(data.format?.duration ?? stream?.duration);
  const fps = parseFrameRate(stream?.avg_frame_rate) || parseFrameRate(stream?.r_frame_rate);
  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) throw errorStatus(`${label}不包含有效视频画面`, 400);
  return { width, height, duration: Number.isFinite(duration) && duration > 0 ? duration : 0, fps: Number.isFinite(fps) && fps > 0 ? fps : 0 };
}

function toWorkerRegions(regions: SubtitleRegion[], width: number, height: number, duration: number): WorkerRegion[] {
  if (!regions.length) throw errorStatus("请先框选字幕区域", 400);
  if (regions.length > maxRegionCount) throw errorStatus(`字幕区域不能超过 ${maxRegionCount} 个`, 400);
  const padding = Math.max(4, Math.round(width * 0.008));
  const groups = new Map<string, WorkerRegion>();
  regions.forEach((region, index) => {
    const rawX1 = Math.max(0, Math.min(width - 1, Math.round(region.x * width)));
    const rawY1 = Math.max(0, Math.min(height - 1, Math.round(region.y * height)));
    const rawX2 = Math.max(0, Math.min(width, Math.round((region.x + region.width) * width)));
    const rawY2 = Math.max(0, Math.min(height, Math.round((region.y + region.height) * height)));
    if (rawX2 - rawX1 < 2 || rawY2 - rawY1 < 2) throw errorStatus(`第 ${index + 1} 个字幕区域过小`, 400);
    const start = Number(region.start ?? 0);
    const rawEnd = Number(region.end ?? 0);
    if (!Number.isFinite(start) || start < 0) throw errorStatus(`第 ${index + 1} 个字幕区域开始时间无效`, 400);
    if (!Number.isFinite(rawEnd) || rawEnd < 0) throw errorStatus(`第 ${index + 1} 个字幕区域结束时间无效`, 400);
    if (start >= duration) throw errorStatus(`第 ${index + 1} 个字幕区域开始时间超出视频时长`, 400);
    const end = rawEnd > 0 ? Math.min(duration, rawEnd) : duration;
    if (end <= start) throw errorStatus(`第 ${index + 1} 个字幕区域结束时间必须大于开始时间`, 400);
    const x1 = Math.max(0, rawX1 - padding);
    const y1 = Math.max(0, rawY1 - padding);
    const x2 = Math.min(width, rawX2 + padding);
    const y2 = Math.min(height, rawY2 + padding);
    const key = `${start.toFixed(3)}:${end.toFixed(3)}`;
    const group = groups.get(key) ?? { start, end, boxes: [] };
    group.boxes.push([x1, y1, x2, y2]);
    groups.set(key, group);
  });
  return [...groups.values()];
}

async function terminateTree(proc: ReturnType<typeof Bun.spawn>) {
  if (process.platform === "win32" && proc.pid) {
    try {
      const child = Bun.spawn({
        cmd: ["taskkill", "/PID", String(proc.pid), "/T", "/F"],
        stdin: "ignore",
        stdout: "ignore",
        stderr: "ignore",
        windowsHide: true,
      });
      await child.exited;
      return;
    } catch { /* 回退到直接结束进程 */ }
  }
  try { proc.kill(); } catch { /* 进程已经结束 */ }
}

function summarizeWorkerError(resultError: unknown, stderrTail: string, exitCode: number) {
  const raw = typeof resultError === "string" && resultError.trim()
    ? resultError.trim()
    : stderrTail.trim().split(/\r?\n/).slice(-8).join("\n") || `任务退出码 ${exitCode}`;
  return raw.length > 1500 ? raw.slice(-1500) : raw;
}

export async function runSubtitleRemoval(
  cwd: string,
  input: SubtitleRemovalInput,
  emit: (event: SubtitleRemovalEvent) => void,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const probe = await getEngineProbe();
  if (!probe.available) throw errorStatus(probe.message || "本机 LaMa 引擎未就绪", 424);
  const paths = probe.paths;
  const ffmpegPaths = await prepareWorkspaceFfmpeg(signal);
  const sourcePath = await resolveSourcePath(cwd, input.source);
  const outputPath = await resolveOutputPath(cwd, input.output);
  if (sourcePath === outputPath) throw errorStatus("输出文件不能覆盖源视频", 400);
  const sourceMedia = await probeMedia(ffmpegPaths.ffprobe, sourcePath, "源视频");
  if (sourceMedia.duration <= 0) throw errorStatus("无法读取源视频时长", 400);
  const regions = toWorkerRegions(input.options.regions, sourceMedia.width, sourceMedia.height, sourceMedia.duration);
  const startedAt = Date.now();
  const workDirectory = join(paths.workRoot, crypto.randomUUID());
  const requestPath = join(workDirectory, "request.json");
  const controlPath = join(workDirectory, "control.json");
  await mkdir(workDirectory, { recursive: true });
  await writeAtomic(controlPath, JSON.stringify({ cancel: false }));
  const request = {
    inputPath: sourcePath,
    outputPath,
    modelPath: paths.modelPath,
    device: probe.device,
    fps: sourceMedia.fps || undefined,
    regions,
    preset: "veryfast",
    crf: 16,
    ffmpegPath: ffmpegPaths.ffmpeg,
    controlPath,
  };
  await writeAtomic(requestPath, JSON.stringify(request));
  let proc: ReturnType<typeof Bun.spawn> | undefined;
  let cancelTimer: ReturnType<typeof setTimeout> | undefined;
  let finished = false;
  let resultEvent: { status?: string; error?: unknown } | undefined;
  try {
    proc = Bun.spawn({
      cmd: [paths.pythonPath, paths.workerPath, "--request", requestPath],
      cwd: paths.toolHome,
      env: workerEnv(paths, dirname(ffmpegPaths.ffmpeg)),
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
      windowsHide: true,
    });
    const abort = () => {
      void writeAtomic(controlPath, JSON.stringify({ cancel: true })).catch(() => {});
      cancelTimer = setTimeout(() => { if (proc && !finished) void terminateTree(proc); }, 8000);
    };
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
    const stderrPromise = readTextTail(proc.stderr as ReadableStream<Uint8Array>);
    const reader = (proc.stdout as ReadableStream<Uint8Array>).getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    const handleLine = (line: string) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith("{")) return;
      let event: Record<string, unknown>;
      try { event = JSON.parse(trimmed) as Record<string, unknown>; }
      catch { return; }
      if (event.type === "progress") {
        const progress = Math.max(0, Math.min(1, Number(event.progress) || 0));
        emit({ type: "progress", progress, message: typeof event.message === "string" ? event.message : "" });
      } else if (event.type === "warning") {
        emit({ type: "warning", message: typeof event.message === "string" ? event.message : "处理过程中出现警告" });
      } else if (event.type === "result") {
        resultEvent = { status: typeof event.status === "string" ? event.status : undefined, error: event.error };
      }
    };
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let index = buffer.indexOf("\n");
        while (index >= 0) {
          handleLine(buffer.slice(0, index));
          buffer = buffer.slice(index + 1);
          index = buffer.indexOf("\n");
        }
      }
      buffer += decoder.decode();
      if (buffer.trim()) handleLine(buffer);
    } finally {
      reader.releaseLock();
    }
    const [stderrTail, exitCode] = await Promise.all([stderrPromise, proc.exited]);
    finished = true;
    signal.removeEventListener("abort", abort);
    clearTimeout(cancelTimer);
    if (signal.aborted) throw Object.assign(new Error("已取消"), { code: "ABORT_ERR" });
    if (exitCode !== 0 || resultEvent?.status !== "complete") {
      throw errorStatus(`去字幕处理失败：${summarizeWorkerError(resultEvent?.error, stderrTail, exitCode)}`, 500);
    }
    const outputInfo = await stat(outputPath).catch(() => undefined);
    if (!outputInfo?.isFile() || outputInfo.size <= 0) throw errorStatus("去字幕处理结束，但没有生成有效的视频文件", 500);
    const outputMedia = await probeMedia(ffmpegPaths.ffprobe, outputPath, "输出视频");
    emit({
      type: "complete",
      width: outputMedia.width,
      height: outputMedia.height,
      duration: outputMedia.duration,
      elapsedMs: Date.now() - startedAt,
    });
    return outputMedia;
  } catch (error) {
    if (!finished && proc) {
      try { await terminateTree(proc); } catch { /* 进程已经结束 */ }
    }
    await rm(outputPath, { force: true }).catch(() => {});
    if (signal.aborted) throw Object.assign(new Error("已取消"), { code: "ABORT_ERR" });
    throw error;
  } finally {
    clearTimeout(cancelTimer);
    await rm(workDirectory, { recursive: true, force: true }).catch(() => {});
  }
}