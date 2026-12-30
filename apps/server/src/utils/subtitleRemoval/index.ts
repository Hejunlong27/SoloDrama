import { delimiter, dirname, extname, isAbsolute, join, resolve, sep } from "node:path";
import { existsSync, mkdir, realpath, rm, stat, statSync, writeAtomic } from "@solodrama/file";
import conf from "@/utils/conf";
import { prepareWorkspaceFfmpeg } from "@/utils/ffmpeg";

const engineVersion = "3.42.0";
const jobProtocolVersion = 1;
const maxRegionCount = 8;

export type SubtitleRegion = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type SubtitleRemovalOptions = {
  mode: "migan" | "lama";
  detection: "auto" | "manual";
  regions?: SubtitleRegion[];
  maskDilate?: number;
  maskFeather?: number;
};

export type SubtitleRemovalInput = {
  source: string;
  output: string;
  options: SubtitleRemovalOptions;
};

export type SubtitleRemovalEvent =
  | { type: "progress"; progress: number; message: string }
  | { type: "warning"; message: string }
  | { type: "complete"; width: number; height: number; duration: number; elapsedMs: number; mode: string; detection: string }
  | { type: "error"; message: string };

export type SubtitleRemovalStatus = {
  available: boolean;
  engineVersion: string;
  protocolVersion: number | null;
  cuda: boolean;
  miganReady: boolean;
  lamaReady: boolean;
  message: string;
};

type ToolPaths = {
  toolHome: string;
  vsrDir: string;
  pythonPath: string;
  appData: string;
  modelPath: string;
  miganModelPath: string;
  workRoot: string;
};

type EngineProbe = SubtitleRemovalStatus & {
  device: "cuda:0" | "cpu";
  torchLibDir: string;
  paths: ToolPaths;
};

type JobConfig = Record<string, unknown>;

let cachedProbe: { at: number; value: EngineProbe } | undefined;

function errorStatus(message: string, status: number) {
  return Object.assign(new Error(message), { status });
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function readConfiguredHome(): string {
  const settings = conf.get("settings", {});
  const section = settings.subtitleRemoval;
  if (!section || typeof section !== "object" || Array.isArray(section)) return "";
  const home = (section as Record<string, unknown>).home;
  return typeof home === "string" ? home.trim() : "";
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
  const configuredHome = readConfiguredHome();
  const dataParent = dirname(dirname(conf.path));
  const candidates = [
    envHome,
    configuredHome,
    join(dataParent, "tools", "subtitleRemover"),
    join(process.cwd(), "tools", "subtitleRemover"),
    join(dirname(conf.path), "subtitleRemover"),
  ].filter(Boolean);
  const toolHome = resolve(candidates.find(isDirectory) ?? candidates[0] ?? join(process.cwd(), "tools", "subtitleRemover"));
  const envPython = process.env.SOLODRAMA_SUBTITLE_REMOVAL_PYTHON?.trim() ?? "";
  const appData = join(toolHome, "appData");
  return {
    toolHome,
    vsrDir: join(toolHome, "vsrPro"),
    pythonPath: envPython || (process.platform === "win32" ? join(toolHome, "venv", "Scripts", "python.exe") : join(toolHome, "venv", "bin", "python")),
    appData,
    modelPath: join(appData, "VideoSubtitleRemoverPro", "models", "lama_fp32.onnx"),
    miganModelPath: join(appData, "VideoSubtitleRemoverPro", "models", "migan_pipeline_v2.onnx"),
    workRoot: join(toolHome, "work"),
  };
}

function workerEnv(paths: ToolPaths, torchLibDir = "", ffmpegDir = "") {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (typeof value === "string") env[key] = value;
  }
  delete env.VSR_LAMA_ONNX;
  delete env.VSR_OPENCV_LAMA;
  Object.assign(env, {
    VSR_MIGAN_ONNX: paths.miganModelPath,
    VSR_GLYPH_MASK: "1",
    APPDATA: paths.appData,
    LOCALAPPDATA: join(paths.toolHome, "cache", "localAppData"),
    TORCH_HOME: join(paths.toolHome, "cache", "torch"),
    HF_HOME: join(paths.toolHome, "cache", "huggingface"),
    XDG_CACHE_HOME: join(paths.toolHome, "cache"),
    TEMP: join(paths.toolHome, "temp"),
    TMP: join(paths.toolHome, "temp"),
    PYTHONUNBUFFERED: "1",
    PYTHONIOENCODING: "utf-8",
  });
  const pathKey = Object.keys(env).find(key => key.toLowerCase() === "path") ?? "PATH";
  env[pathKey] = [ffmpegDir, torchLibDir, env[pathKey]].filter(Boolean).join(delimiter);
  return env;
}

async function ensureRuntimeDirectories(paths: ToolPaths) {
  for (const directory of [
    paths.appData,
    join(paths.toolHome, "cache", "localAppData"),
    join(paths.toolHome, "cache", "torch"),
    join(paths.toolHome, "cache", "huggingface"),
    join(paths.toolHome, "cache"),
    join(paths.toolHome, "temp"),
    paths.workRoot,
  ]) {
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
    "import json, pathlib",
    "from backend.job_worker import JOB_PROTOCOL_VERSION, JOB_PROTOCOL_SCHEMA",
    "import onnxruntime as ort",
    "import torch",
    "print(json.dumps({",
    "  'protocolVersion': JOB_PROTOCOL_VERSION,",
    "  'schema': JOB_PROTOCOL_SCHEMA,",
    "  'cuda': bool(torch.cuda.is_available()),",
    "  'torchLibDir': str(pathlib.Path(torch.__file__).parent / 'lib'),",
    "  'providers': list(ort.get_available_providers()),",
    "}))",
  ].join("\n");
}

async function probeEngine(): Promise<EngineProbe> {
  const paths = resolveSubtitleRemovalPaths();
  const base = {
    engineVersion,
    protocolVersion: null,
    cuda: false,
    miganReady: existsSync(paths.miganModelPath),
    lamaReady: existsSync(paths.modelPath),
    device: "cpu" as const,
    torchLibDir: "",
    paths,
  };
  const missing = [
    !existsSync(paths.vsrDir) ? "主程序目录" : "",
    !existsSync(paths.pythonPath) ? "Python 环境" : "",
    !existsSync(join(paths.vsrDir, "backend", "job_worker.py")) ? "任务协议模块" : "",
  ].filter(Boolean);
  if (missing.length) {
    return { ...base, available: false, message: `本机去字幕引擎缺少${missing.join("、")}` };
  }
  await ensureRuntimeDirectories(paths);
  let proc: ReturnType<typeof Bun.spawn> | undefined;
  try {
    proc = Bun.spawn({
      cmd: [paths.pythonPath, "-c", probeScript()],
      cwd: paths.vsrDir,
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
    if (exitCode !== 0) {
      return { ...base, available: false, message: `探测去字幕引擎失败：${stderr.trim().slice(-500) || `退出码 ${exitCode}`}` };
    }
    const line = stdout.split(/\r?\n/).reverse().find(item => item.trim().startsWith("{"));
    if (!line) return { ...base, available: false, message: "去字幕引擎没有返回有效探测结果" };
    const data = JSON.parse(line) as { protocolVersion?: number; schema?: string; cuda?: boolean; torchLibDir?: string; providers?: string[] };
    if (data.protocolVersion !== jobProtocolVersion || data.schema !== "vsr.job_protocol.v1") {
      return { ...base, available: false, protocolVersion: data.protocolVersion ?? null, message: "去字幕引擎任务协议版本不兼容" };
    }
    const cudaReady = data.cuda === true && Array.isArray(data.providers) && data.providers.includes("CUDAExecutionProvider");
    return {
      ...base,
      available: true,
      protocolVersion: data.protocolVersion,
      cuda: cudaReady,
      device: cudaReady ? "cuda:0" : "cpu",
      torchLibDir: typeof data.torchLibDir === "string" ? data.torchLibDir : "",
      message: cudaReady ? "本机 GPU 加速可用" : "本机 GPU 未启用，将使用 CPU 运行",
    };
  } catch (error) {
    return { ...base, available: false, message: `探测去字幕引擎失败：${errorMessage(error)}` };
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
    protocolVersion: probe.protocolVersion,
    cuda: probe.cuda,
    miganReady: probe.miganReady,
    lamaReady: probe.lamaReady,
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

async function probeMedia(ffprobe: string, file: string, label: string) {
  const proc = Bun.spawn({
    cmd: [ffprobe, "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", file],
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
  let data: { streams?: { width?: number; height?: number }[]; format?: { duration?: string } };
  try { data = JSON.parse(stdout); }
  catch { throw errorStatus(`${label}画面信息格式无效`, 400); }
  const width = Number(data.streams?.[0]?.width);
  const height = Number(data.streams?.[0]?.height);
  const duration = Number(data.format?.duration);
  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
    throw errorStatus(`${label}不包含有效视频画面`, 400);
  }
  return { width, height, duration: Number.isFinite(duration) && duration > 0 ? duration : 0 };
}

function toPixelRegions(regions: SubtitleRegion[] | undefined, width: number, height: number) {
  if (!regions?.length) throw errorStatus("手动识别模式需要先框选字幕区域", 400);
  if (regions.length > maxRegionCount) throw errorStatus(`字幕区域不能超过 ${maxRegionCount} 个`, 400);
  return regions.map((region, index) => {
    const x1 = Math.max(0, Math.min(width - 1, Math.round(region.x * width)));
    const y1 = Math.max(0, Math.min(height - 1, Math.round(region.y * height)));
    const x2 = Math.max(0, Math.min(width, Math.round((region.x + region.width) * width)));
    const y2 = Math.max(0, Math.min(height, Math.round((region.y + region.height) * height)));
    if (x2 - x1 < 2 || y2 - y1 < 2) throw errorStatus(`第 ${index + 1} 个字幕区域过小`, 400);
    return [x1, y1, x2, y2];
  });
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
    : stderrTail.trim().split(/\r?\n/).slice(-6).join("\n") || `任务退出码 ${exitCode}`;
  return raw.length > 1200 ? raw.slice(-1200) : raw;
}

export async function runSubtitleRemoval(
  cwd: string,
  input: SubtitleRemovalInput,
  emit: (event: SubtitleRemovalEvent) => void,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const probe = await getEngineProbe();
  if (!probe.available) throw errorStatus(probe.message || "本机去字幕引擎未就绪", 424);
  const paths = probe.paths;
  const ffmpegPaths = await prepareWorkspaceFfmpeg(signal);
  const sourcePath = await resolveSourcePath(cwd, input.source);
  const outputPath = await resolveOutputPath(cwd, input.output);
  if (sourcePath === outputPath) throw errorStatus("输出文件不能覆盖源视频", 400);
  const sourceMedia = await probeMedia(ffmpegPaths.ffprobe, sourcePath, "源视频");
  if (input.options.mode === "migan" && !probe.miganReady) {
    throw errorStatus("MI-GAN 快速修复模型尚未安装，请改用画质修复或补齐本地模型", 424);
  }
  if (input.options.mode === "lama" && !probe.lamaReady) {
    throw errorStatus("LaMa 画质修复模型尚未安装，请改用快速修复或补齐本地模型", 424);
  }
  if (input.options.mode === "lama" && (sourceMedia.width < 512 || sourceMedia.height < 512)) {
    throw errorStatus("LaMa 画质修复要求视频宽高均不小于 512 像素，请改用快速修复", 400);
  }
  const manual = input.options.detection === "manual";
  const pixelRegions = manual ? toPixelRegions(input.options.regions, sourceMedia.width, sourceMedia.height) : undefined;
  const startedAt = Date.now();
  const workDirectory = join(paths.workRoot, crypto.randomUUID());
  const requestPath = join(workDirectory, "request.json");
  const controlPath = join(workDirectory, "control.json");
  const workerWorkDirectory = join(workDirectory, "work");
  await mkdir(workDirectory, { recursive: true });
  await writeAtomic(controlPath, JSON.stringify({ cancel: false, pause: false }));
  const glyphDilate = Math.max(10, Math.min(32, Math.round(sourceMedia.width * 0.022)));
  const config: JobConfig = {
    mode: input.options.mode,
    device: probe.device,
    detection_lang: "en",
    detection_engine: "auto",
    sttn_skip_detection: manual,
    mask_dilate_px: input.options.maskDilate ?? glyphDilate,
    mask_feather_px: input.options.maskFeather ?? 3,
    output_format: "mp4",
    output_codec: "h264",
    output_quality: 20,
    preserve_audio: true,
    preserve_color_metadata: false,
    use_hw_encode: true,
    tbe_enable: true,
    work_directory: workerWorkDirectory,
  };
  if (manual) config.subtitle_areas = pixelRegions;
  const request = {
    schema: "vsr.job_protocol.v1",
    version: jobProtocolVersion,
    input_path: sourcePath,
    output_path: outputPath,
    is_image: false,
    preview_dir: "",
    control_path: controlPath,
    resume_checkpoint: false,
    selective_rerun_from: "",
    selective_rerun_ranges: null,
    auto_band: false,
    config,
  };
  await writeAtomic(requestPath, JSON.stringify(request));
  let proc: ReturnType<typeof Bun.spawn> | undefined;
  let cancelTimer: ReturnType<typeof setTimeout> | undefined;
  let finished = false;
  let resultEvent: { status?: string; error?: unknown } | undefined;
  try {
    proc = Bun.spawn({
      cmd: [paths.pythonPath, "-m", "backend.job_worker", "--request", requestPath],
      cwd: paths.vsrDir,
      env: workerEnv(paths, probe.torchLibDir, dirname(ffmpegPaths.ffmpeg)),
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
      windowsHide: true,
    });
    const abort = () => {
      void writeAtomic(controlPath, JSON.stringify({ cancel: true, pause: false })).catch(() => {});
      cancelTimer = setTimeout(() => { if (proc && !finished) void terminateTree(proc); }, 8000);
    };
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
    const stderrPromise = readTextTail(proc.stderr as ReadableStream<Uint8Array>);
    const stdout = proc.stdout as ReadableStream<Uint8Array>;
    const reader = stdout.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    const handleLine = (line: string) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith("{")) return;
      let event: Record<string, unknown>;
      try { event = JSON.parse(trimmed) as Record<string, unknown>; }
      catch { return; }
      if (event.schema !== "vsr.job_protocol.v1") return;
      if (event.event === "progress") {
        const progress = Math.max(0, Math.min(1, Number(event.progress) || 0));
        emit({ type: "progress", progress, message: typeof event.message === "string" ? event.message : "" });
      } else if (event.event === "warning") {
        emit({ type: "warning", message: typeof event.message === "string" ? event.message : "处理过程中出现警告" });
      } else if (event.event === "result") {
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
      mode: input.options.mode,
      detection: input.options.detection,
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