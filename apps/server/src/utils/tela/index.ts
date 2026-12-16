import { randomUUID } from "node:crypto";
import { basename, join } from "node:path";
import { mkdir, readFile, readdir, rm, stat, writeAtomic } from "@solodrama/file";
import { runExclusiveLocalGpu } from "@/utils/gpuLease";

type MediaInput =
  | { type: "url"; url: string; mimeType?: string; name?: string }
  | { type: "base64"; data: string; mimeType: string; name?: string }
  | { type: "binary"; data: Uint8Array; mimeType: string; name?: string };

type MediaAsset = MediaInput & { mediaType: "image" | "video" | "audio" };

export type TelaGenerateRequest = {
  prompt: string;
  negativePrompt?: string;
  images?: MediaInput[];
  videos?: MediaInput[];
  audios?: MediaInput[];
  firstFrame?: MediaInput;
  lastFrame?: MediaInput;
  duration?: number;
  ratio?: string;
  resolution?: string;
  generateAudio?: boolean;
  seed?: number;
  size?: string;
  steps?: number;
  quant?: Record<string, string>;
};

export type TelaProviderTools = {
  generate(request: TelaGenerateRequest, signal?: AbortSignal): Promise<MediaAsset[]>;
};

export const preferredCheckpoint = "minimax_h3_hybrid_fl2va_ref2va_b25-49-int8.safetensors";
export const preferredLora = "minimax_h3_fl2v_turbo_8step_v1.0_comfyui_bf16.safetensors";

const preferred4StepLora = "minimax_h3_fl2v_turbo_4step_v1.2_768p_comfyui_bf16.safetensors";
export const onedramaKnots = "1.0,0.976744,0.947368,0.909091,0.857143,0.782609,0.666667,0.461538,0.0";
const onedramaSizes: Record<string, { vertical: string; horizontal: string; square: string }> = {
  "480p": { vertical: "480x864", horizontal: "864x480", square: "480x480" },
  "768p": { vertical: "768x1344", horizontal: "1344x768", square: "768x768" },
  "1088p": { vertical: "1088x1920", horizontal: "1920x1088", square: "1088x1088" },
};
const maxInputBytes = 100 * 1024 * 1024;
const outputCheckBytes = 4096;
export const defaultFps = 24;

export type TelaQuality = "quality8" | "turbo4";

export type TelaQualityProfile = {
  quality: TelaQuality;
  ready: boolean;
  reason: string;
  checkpoint?: string;
  lora?: string;
  preset: string;
  steps?: number;
  knots?: string;
  sparkReblockReuse: boolean;
};

export type ResolvedTelaConfig = {
  home: string;
  models: string;
  cache: string;
  executable: string;
  vramBudget: string;
  timeoutMs: number;
  textQuant?: string;
  externalPreset?: string;
  checkpoint4Step?: string;
  lora4Step?: string;
  serveStartupTimeoutMs: number;
};

function configuredString(config: Record<string, unknown>, key: string, envNames: string[]) {
  const direct = config[key];
  if (typeof direct === "string" && direct.trim()) return direct.trim();
  for (const name of envNames) {
    const value = process.env[name];
    if (value?.trim()) return value.trim();
  }
  return undefined;
}

function configuredNumber(config: Record<string, unknown>, key: string, envNames: string[], fallback: number) {
  const direct = Number(config[key]);
  if (Number.isFinite(direct) && direct > 0) return direct;
  for (const name of envNames) {
    const value = Number(process.env[name]);
    if (Number.isFinite(value) && value > 0) return value;
  }
  return fallback;
}

export function resolveConfig(config: Record<string, unknown>): ResolvedTelaConfig {
  const windows = process.platform === "win32";
  const home = configuredString(config, "home", ["TELA_HOME"]) ?? (windows ? "D:/tools/tela" : "/opt/tela");
  const models = configuredString(config, "models", ["TELA_MODELS"]) ?? (windows ? join(home, "models") : "/data/tela/models");
  const cache = configuredString(config, "cache", ["TELA_CACHE"]) ?? (windows ? join(home, "cache") : "/data/tela/cache");
  const executable = configuredString({}, "executable", ["TELA_EXE"]) ?? join(home, "bin", windows ? "tela.exe" : "tela");
  return {
    home,
    models,
    cache,
    executable,
    vramBudget: configuredString(config, "vramBudget", ["SOLODRAMA_TELA_VRAM_BUDGET", "TELA_VRAM_BUDGET"]) ?? (windows ? "7.5gb" : "22gb"),
    timeoutMs: configuredNumber(config, "timeoutSeconds", ["SOLODRAMA_TELA_TIMEOUT_SECONDS", "TELA_TIMEOUT_SECONDS"], 1200) * 1000,
    textQuant: configuredString(config, "textQuant", ["SOLODRAMA_TELA_QUANT_TEXT", "TELA_QUANT_TEXT"]),
    externalPreset: configuredString(config, "preset", ["SOLODRAMA_TELA_PRESET"]),
    checkpoint4Step: configuredString(config, "checkpoint4Step", ["SOLODRAMA_TELA_CHECKPOINT_4STEP", "TELA_CHECKPOINT_4STEP"]),
    lora4Step: configuredString(config, "lora4Step", ["SOLODRAMA_TELA_LORA_4STEP", "TELA_LORA_4STEP"]),
    serveStartupTimeoutMs: configuredNumber(config, "serveStartupTimeoutSeconds", ["SOLODRAMA_TELA_SERVE_STARTUP_SECONDS"], 240) * 1000,
  };
}

export async function fileExists(path: string) {
  const info = await stat(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  return !!info?.isFile();
}

export async function getTelaReadiness(providerConfig: Record<string, unknown> = {}) {
  const config = resolveConfig(providerConfig);
  const fail = (reason: string) => ({
    ready: false,
    reason,
    qualities: {
      quality8: { ready: false, reason },
      turbo4: { ready: false, reason },
    },
  });
  if (!await fileExists(config.executable)) return fail(`找不到 Tela 可执行文件：${config.executable}`);
  const modelsInfo = await stat(config.models).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (!modelsInfo?.isDirectory()) return fail(`Tela 模型目录不存在：${config.models}`);
  let quality8 = { ready: false, reason: "" };
  try {
    await resolveCheckpoint(config.models, providerConfig);
    quality8 = { ready: true, reason: "" };
  } catch (error) {
    quality8 = { ready: false, reason: error instanceof Error ? error.message : String(error) };
  }
  let turbo4 = { ready: false, reason: "" };
  try {
    await resolve4StepCheckpoint(config.models, config);
    await resolve4StepLora(config.models, config);
    turbo4 = { ready: true, reason: "" };
  } catch (error) {
    turbo4 = { ready: false, reason: error instanceof Error ? error.message : String(error) };
  }
  const ready = quality8.ready || turbo4.ready;
  return {
    ready,
    reason: ready ? "" : [quality8.reason, turbo4.reason].filter(Boolean).join("；"),
    qualities: { quality8, turbo4 },
  };
}

export async function listFiles(path: string): Promise<string[]> {
  const entries = await readdir(path, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  const names: string[] = [];
  for (const entry of entries) {
    if (entry.isFile()) { names.push(entry.name); continue; }
    if (!entry.isSymbolicLink()) continue;
    // ACT: Linux 镜像常用软链接复用已有模型，Dirent.isFile() 对软链接返回 false，需要跟随一次 stat。
    const info = await stat(join(path, entry.name)).catch(() => null);
    if (info?.isFile()) names.push(entry.name);
  }
  return names.sort();
}

export function safeModelName(value: string | undefined) {
  const name = value ? basename(value.trim()) : "";
  return name && name === value?.trim() && !name.startsWith(".") ? name : undefined;
}

export async function resolveCheckpoint(models: string, config: Record<string, unknown>) {
  const root = join(models, "diffusion_models");
  const available = await listFiles(root);
  const requested = safeModelName(configuredString(config, "checkpoint", ["SOLODRAMA_TELA_CHECKPOINT", "TELA_CHECKPOINT"]));
  const h3Models = available.filter(name => /(?:^|[_-])minimax[_-]h3/i.test(name) && !/image/i.test(name))
    .sort((left, right) => Number(/fl2va/i.test(right)) - Number(/fl2va/i.test(left)));
  const candidates = requested ? [requested] : [preferredCheckpoint, ...h3Models, ...available];
  const checkpoint = candidates.find(name => available.includes(name));
  if (!checkpoint) throw new Error(`Tela 底模不存在。请把 ${preferredCheckpoint} 放入 ${root}，或设置 SOLODRAMA_TELA_CHECKPOINT`);
  return checkpoint;
}

export async function resolveLora(models: string, config: Record<string, unknown>) {
  const root = join(models, "loras");
  const available = await listFiles(root);
  const requested = safeModelName(configuredString(config, "lora", ["SOLODRAMA_TELA_LORA", "TELA_LORA"]));
  if (requested) {
    if (!available.includes(requested)) throw new Error(`Tela Turbo LoRA 不存在：${join(root, requested)}`);
    return requested;
  }
  if (available.includes(preferredLora)) return preferredLora;
  return available.find(name => /turbo.*8step.*\.safetensors$/i.test(name));
}

async function resolve4StepCheckpoint(models: string, config: ResolvedTelaConfig) {
  const root = join(models, "diffusion_models");
  const available = await listFiles(root);
  const requested = safeModelName(config.checkpoint4Step);
  const checkpoint = requested ?? preferredCheckpoint;
  if (!available.includes(checkpoint)) {
    throw new Error(`Tela 4 步底模不存在：${join(root, checkpoint)}。请放入指定文件，或设置 SOLODRAMA_TELA_CHECKPOINT_4STEP`);
  }
  return checkpoint;
}

async function resolve4StepLora(models: string, config: ResolvedTelaConfig) {
  const root = join(models, "loras");
  const available = await listFiles(root);
  const requested = safeModelName(config.lora4Step);
  const lora = requested ?? preferred4StepLora;
  if (!available.includes(lora)) {
    throw new Error(`Tela 4 步 Turbo LoRA 不存在：${join(root, lora)}。请上传对应 LoRA，或设置 SOLODRAMA_TELA_LORA_4STEP`);
  }
  return lora;
}

function presetText4Step(checkpoint: string, lora: string) {
  return [
    "# SoloDrama Tela 4-step preset",
    "# 复用镜像现有 Hybrid INT8 底模 + 4 步 Turbo LoRA；4 步窗口任务由执行器关闭 spark-reblock-reuse。",
    `checkpoint=${checkpoint}`,
    `lora=${lora}:1.0:fold`,
    "steps=4",
    "spark=on",
    "",
  ].join("\n");
}

export async function resolveTelaQualityProfile(providerConfig: Record<string, unknown>, quality: TelaQuality): Promise<TelaQualityProfile> {
  const config = resolveConfig(providerConfig);
  if (!await fileExists(config.executable)) throw new Error(`找不到 Tela 可执行文件：${config.executable}。请设置 TELA_HOME 或 TELA_EXE`);
  const modelsInfo = await stat(config.models).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (!modelsInfo?.isDirectory()) throw new Error(`Tela 模型目录不存在：${config.models}`);
  if (quality === "turbo4") {
    const checkpoint = await resolve4StepCheckpoint(config.models, config);
    const lora = await resolve4StepLora(config.models, config);
    return {
      quality,
      ready: true,
      reason: "",
      checkpoint,
      lora,
      preset: presetText4Step(checkpoint, lora),
      steps: 4,
      sparkReblockReuse: false,
    };
  }
  const checkpoint = await resolveCheckpoint(config.models, providerConfig);
  const lora = await resolveLora(config.models, providerConfig);
  const eightStep = !!lora && /8step/i.test(lora);
  return {
    quality,
    ready: true,
    reason: "",
    checkpoint,
    lora,
    preset: presetText(checkpoint, lora),
    steps: eightStep ? undefined : 8,
    knots: eightStep ? onedramaKnots : undefined,
    sparkReblockReuse: true,
  };
}

export async function ensureReady(config: ResolvedTelaConfig, providerConfig: Record<string, unknown>) {
  if (!await fileExists(config.executable)) throw new Error(`找不到 Tela 可执行文件：${config.executable}。请设置 TELA_HOME 或 TELA_EXE`);
  const modelsInfo = await stat(config.models).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (!modelsInfo?.isDirectory()) throw new Error(`Tela 模型目录不存在：${config.models}`);
  await mkdir(config.cache, { recursive: true });
  if (config.externalPreset) return { checkpoint: "", lora: undefined };
  return { checkpoint: await resolveCheckpoint(config.models, providerConfig), lora: await resolveLora(config.models, providerConfig) };
}

export function presetText(checkpoint: string, lora: string | undefined) {
  const lines = [
    "# SoloDrama Tela preset",
    "# 复用 ONEDRAMA 云端镜像的 8 步蒸馏、Spark 与量化设置，底模优先使用均衡版 Hybrid INT8。",
    `checkpoint=${checkpoint}`,
  ];
  if (lora) {
    lines.push(`lora=${lora}:1.0:fold`);
    if (/8step/i.test(lora)) lines.push(`knots=${onedramaKnots}`);
  }
  lines.push("spark=on");
  return `${lines.join("\n")}\n`;
}

function extensionFor(input: MediaInput) {
  const fromName = basename(input.name || "").match(/\.([a-z0-9]{2,6})$/i)?.[1]?.toLowerCase();
  if (fromName) return fromName;
  const mime = input.mimeType?.toLowerCase() ?? "";
  if (mime.includes("jpeg")) return "jpg";
  if (mime.includes("png")) return "png";
  if (mime.includes("webp")) return "webp";
  if (mime.includes("quicktime")) return "mov";
  if (mime.includes("webm")) return "webm";
  if (mime.includes("wav")) return "wav";
  if (mime.includes("mpeg")) return "mp3";
  if (mime.includes("ogg")) return "ogg";
  if (mime.includes("mp4")) return "mp4";
  if (mime.startsWith("image/")) return "png";
  if (mime.startsWith("video/")) return "mp4";
  if (mime.startsWith("audio/")) return "wav";
  return "bin";
}

async function inputBytes(input: MediaInput, signal?: AbortSignal) {
  signal?.throwIfAborted();
  if (input.type === "binary") {
    if (!(input.data instanceof Uint8Array) || !input.data.byteLength) throw new Error("Tela 参考素材为空");
    return input.data;
  }
  if (input.type === "base64") {
    const value = input.data.replace(/^data:[^;]+;base64,/, "").replace(/\s/g, "");
    const bytes = Buffer.from(value, "base64");
    if (!bytes.byteLength) throw new Error("Tela 参考素材 base64 无效");
    return bytes;
  }
  if (!/^https?:\/\//i.test(input.url)) throw new Error("Tela 参考素材地址必须使用 HTTP 或 HTTPS");
  const response = await fetch(input.url, { signal });
  if (!response.ok) throw new Error(`下载 Tela 参考素材失败（HTTP ${response.status}）`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.byteLength) throw new Error("Tela 参考素材为空");
  return bytes;
}

async function materializeInput(input: MediaInput, directory: string, label: string, signal?: AbortSignal) {
  const bytes = await inputBytes(input, signal);
  if (bytes.byteLength > maxInputBytes) throw new Error(`Tela 参考素材超过 100 MB：${input.name || label}`);
  const path = join(directory, `${label}.${extensionFor(input)}`);
  await writeAtomic(path, bytes, { mode: 0o600 });
  return path;
}

function align32(value: number) {
  return Math.max(32, Math.round(value / 32) * 32);
}

export function sizeArgument(resolution: unknown, ratio: unknown) {
  const text = typeof resolution === "string" ? resolution.trim() : "768p";
  if (/^(\d+)x(\d+)$/i.test(text)) {
    const match = /^(\d+)x(\d+)$/i.exec(text)!;
    return `${align32(Number(match[1]))}x${align32(Number(match[2]))}`;
  }
  const ratioMatch = typeof ratio === "string" ? /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(ratio.trim()) : null;
  const widthRatio = Number(ratioMatch?.[1] ?? 9);
  const heightRatio = Number(ratioMatch?.[2] ?? 16);
  const onedramaSize = onedramaSizes[text.toLowerCase()];
  if (onedramaSize) {
    if (widthRatio === heightRatio) return onedramaSize.square;
    return widthRatio > heightRatio ? onedramaSize.horizontal : onedramaSize.vertical;
  }
  const megapixels = /^(\d+(?:\.\d+)?)mp$/i.exec(text);
  if (megapixels) {
    const pixels = Number(megapixels[1]) * 1_000_000;
    const shortRatio = Math.min(widthRatio, heightRatio);
    const longRatio = Math.max(widthRatio, heightRatio);
    const shortSide = align32(Math.sqrt(pixels * shortRatio / longRatio));
    const longSide = align32(shortSide * longRatio / shortRatio);
    return widthRatio >= heightRatio ? `${longSide}x${shortSide}` : `${shortSide}x${longSide}`;
  }
  const numeric = Number.parseFloat(text);
  const shortSide = align32(Number.isFinite(numeric) && numeric >= 64 ? numeric : 768);
  const longSide = align32(shortSide * Math.max(widthRatio, heightRatio) / Math.min(widthRatio, heightRatio));
  return widthRatio >= heightRatio ? `${longSide}x${shortSide}` : `${shortSide}x${longSide}`;
}

export function roundUpFrames(seconds: number) {
  const frames = Math.max(1, Math.round(seconds * defaultFps));
  if (frames <= 5) return 5;
  return 17 * Math.ceil((frames - 5) / 17) + 5;
}

export function classifyFailure(output: string, exitCode: number) {
  const lowered = output.toLowerCase();
  if (lowered.includes("unknown option") || lowered.includes("usage: tela")) return "Tela 参数不被当前版本接受，请核对 Tela 版本与 preset 参数";
  if (lowered.includes("alloc_host") || lowered.includes("virtualalloc") || lowered.includes("avail_commit")) return `Tela 主机内存不足，无法分配权重流式缓存。请释放内存或提高系统虚拟内存。${output.trim().slice(-500)}`;
  if (lowered.includes("out of memory") || lowered.includes("cuda error") || /\boom\b/.test(lowered)) return `Tela 显存不足；请降低分辨率、减小 VRAM 预算占用或开启分窗。${output.trim().slice(-500)}`;
  if (lowered.includes("not found") && lowered.includes("model")) return "Tela 找不到模型文件，请核对模型目录与 preset 中的文件名";
  if (lowered.includes("no space left") || lowered.includes("disk full")) return "Tela 缓存盘空间不足";
  return `Tela 渲染失败（退出码 ${exitCode}）：${output.trim().slice(-1200)}`;
}

export async function terminateProcess(processHandle: Bun.Subprocess<"ignore", "pipe", "pipe">) {
  if (processHandle.exitCode !== null) return;
  if (process.platform === "win32") {
    await Bun.spawn(["taskkill", "/F", "/T", "/PID", String(processHandle.pid)], { stdout: "ignore", stderr: "ignore" }).exited.catch(() => undefined);
  }
  if (processHandle.exitCode === null) {
    processHandle.kill("SIGTERM");
    setTimeout(() => {
      if (processHandle.exitCode === null) processHandle.kill("SIGKILL");
    }, 3000).unref();
  }
}

async function runProcess(argv: string[], options: { cwd: string; env: Record<string, string>; timeoutMs: number; signal?: AbortSignal }) {
  options.signal?.throwIfAborted();
  const processHandle = Bun.spawn(argv, {
    cwd: options.cwd,
    env: options.env,
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
  });
  let timedOut = false;
  const terminate = () => { void terminateProcess(processHandle); };
  const timer = setTimeout(() => {
    timedOut = true;
    terminate();
  }, options.timeoutMs);
  options.signal?.addEventListener("abort", terminate, { once: true });
  try {
    const [stdout, stderr] = await Promise.all([
      new Response(processHandle.stdout).text(),
      new Response(processHandle.stderr).text(),
    ]);
    const exitCode = await processHandle.exited;
    if (options.signal?.aborted) throw options.signal.reason ?? new DOMException("Tela 渲染已取消", "AbortError");
    if (timedOut) throw new Error(`Tela 渲染超时（${Math.round(options.timeoutMs / 1000)} 秒）`);
    return { exitCode, output: [stdout, stderr].filter(Boolean).join("\n") };
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", terminate);
  }
}

function quantValues(request: TelaGenerateRequest) {
  const configured = request.quant && typeof request.quant === "object" ? request.quant : {};
  const value = (key: string) => typeof configured[key] === "string" && configured[key]!.trim() ? configured[key]!.trim() : undefined;
  return { dit: value("dit"), text: value("text"), vaeDecode: value("vae-video-dec") };
}

async function renderTela(request: TelaGenerateRequest, providerConfig: Record<string, unknown>, signal?: AbortSignal) {
  const config = resolveConfig(providerConfig);
  const readiness = await ensureReady(config, providerConfig);
  const jobDirectory = join(config.cache, "jobs", randomUUID());
  await mkdir(jobDirectory, { recursive: true });
  try {
    const promptFile = join(jobDirectory, "prompt.txt");
    await writeAtomic(promptFile, request.prompt, { mode: 0o600 });
    const presetPath = config.externalPreset || join(jobDirectory, "preset.txt");
    if (!config.externalPreset) await writeAtomic(presetPath, presetText(readiness.checkpoint, readiness.lora), { mode: 0o600 });

    const argv = [config.executable, "render", "--preset", presetPath];
    const quant = quantValues(request);
    const checkpointQuant = /w4a8|int4/i.test(readiness.checkpoint) ? "w4a8" : "int8";
    if (quant.dit || readiness.checkpoint) argv.push("--quant", `dit=${quant.dit || checkpointQuant}`);
    argv.push("--quant", `vae-video-dec=${quant.vaeDecode || "int8"}`);
    if (config.textQuant || quant.text) argv.push("--quant", `text=${quant.text || config.textQuant}`);
    argv.push("--sampler", "euler", "--cfg", "1.0", "--shift", "6/3");
    const onedramaSchedule = !config.externalPreset && !!readiness.lora && /8step/i.test(readiness.lora);
    // ACT: Tela 0.5.20 的 --shift 会覆盖 preset 中的 knots；显式传入才能保证 ONEDRAMA 8 步阶梯真正生效。
    if (onedramaSchedule) argv.push("--knots", onedramaKnots);
    const requestedSteps = Number(request.steps);
    if (Number.isFinite(requestedSteps) && requestedSteps > 0) argv.push("--steps", String(Math.round(requestedSteps)));
    else if (!config.externalPreset && !readiness.lora) argv.push("--steps", "8");
    argv.push("--size", request.size || sizeArgument(request.resolution, request.ratio));
    argv.push("--frames", String(roundUpFrames(Number(request.duration) > 0 ? Number(request.duration) : 5)));
    argv.push("--seed", String(Number.isFinite(Number(request.seed)) ? Math.trunc(Number(request.seed)) : Math.floor(Math.random() * 2_147_483_647)));
    if (request.negativePrompt?.trim()) {
      const negativeFile = join(jobDirectory, "negative.txt");
      await writeAtomic(negativeFile, request.negativePrompt, { mode: 0o600 });
      argv.push("--prompt-neg", `@${negativeFile}`);
    }
    if (request.firstFrame) argv.push("--first-frame", await materializeInput(request.firstFrame, jobDirectory, "first-frame", signal));
    if (request.lastFrame) argv.push("--last-frame", await materializeInput(request.lastFrame, jobDirectory, "last-frame", signal));
    for (const [index, input] of (request.images ?? []).slice(0, 9).entries()) argv.push("--ref", await materializeInput(input, jobDirectory, `image-${index + 1}`, signal));
    for (const [index, input] of (request.videos ?? []).slice(0, 3).entries()) argv.push("--ref", await materializeInput(input, jobDirectory, `video-${index + 1}`, signal));
    for (const [index, input] of (request.audios ?? []).slice(0, 3).entries()) argv.push("--ref", await materializeInput(input, jobDirectory, `audio-${index + 1}`, signal));
    argv.push("--audio", request.generateAudio === false ? "none" : "generate");
    argv.push("--vram-budget", config.vramBudget, "--preview", "off", "--prompt", `@${promptFile}`);
    const outputPath = join(jobDirectory, "output.mp4");
    argv.push("-o", outputPath);

    const env = { ...process.env, TELA_MODELS: config.models, TELA_CACHE: config.cache, COMFYUI_MODELS: "off" } as Record<string, string>;
    const result = await runProcess(argv, { cwd: config.home, env, timeoutMs: config.timeoutMs, signal });
    if (result.exitCode !== 0) throw new Error(classifyFailure(result.output, result.exitCode));
    const outputInfo = await stat(outputPath).catch(() => null);
    if (!outputInfo?.isFile() || outputInfo.size < outputCheckBytes) throw new Error("Tela 返回成功但输出视频缺失或过小");
    const bytes = new Uint8Array(await readFile(outputPath));
    return [{ type: "binary" as const, data: bytes, mimeType: "video/mp4", mediaType: "video" as const, name: "tela.mp4" }];
  } finally {
    await rm(jobDirectory, { recursive: true, force: true }).catch(error => console.warn(`Tela 临时目录清理失败：${jobDirectory}`, error));
  }
}

export function createTelaProviderTools(providerConfig: Record<string, unknown> = {}): TelaProviderTools {
  return {
    generate(request, signal) {
      if (!request.prompt?.trim()) throw new Error("Tela 视频生成需要非空提示词");
      const execute = async () => {
        signal?.throwIfAborted();
        try {
          return await renderTela(request, providerConfig, signal);
        } catch (error) {
          if (signal?.aborted) throw error;
          // ACT: 本机 CLI 没有远端接单状态；任何本机失败都可在释放资源后安全重试。
          if (error && typeof error === "object") Object.assign(error, { notSubmitted: true });
          throw error;
        }
      };
      return runExclusiveLocalGpu(execute);
    },
  };
}
