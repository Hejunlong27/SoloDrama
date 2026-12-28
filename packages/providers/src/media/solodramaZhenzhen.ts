/**
 * SoloDrama 真真 AI Provider
 *
 * 真真 AI 图片、Muse Video、Seedance 2.6 Flash 特价版、MiniMax H3 ComfyUI Max 与文戏共用异步任务协议。
 * 不依赖 SoloDrama 内部模块，可由「设置 → 闭源模型接口 → 添加自定义供应商」直接导入。
 */

type MediaType = "image" | "video" | "audio";
type ProviderFormRule = {
  type: string;
  field: string;
  title: string;
  value: unknown;
  props?: Record<string, unknown>;
  options?: readonly { label: string; value: string }[];
};
type ProviderModel = {
  id: string;
  label: string;
  type: "text" | "image" | "video" | "audio";
  mode?: (string | string[])[];
  audio?: "optional" | boolean;
  imageSizes?: string[];
  imageRatios?: string[];
  durationResolutionMap?: { duration: number[]; resolution: string[] }[];
  voices?: { title: string; voice: string }[];
  rules?: readonly ProviderFormRule[];
};
type MediaInput =
  | { type: "url"; url: string; mimeType?: string; name?: string }
  | { type: "base64"; data: string; mimeType: string; name?: string }
  | { type: "binary"; data: Uint8Array; mimeType: string; name?: string };
type MediaAsset = MediaInput & { mediaType: MediaType };
type ImageRequest = {
  model: string;
  prompt: string;
  images?: MediaInput[];
  mask?: MediaInput;
  n?: number;
  ratio?: string;
  size?: string;
  quality?: string;
  outputFormat?: string;
  other?: Record<string, unknown>;
};
type VideoRequest = {
  model: string;
  prompt: string;
  mode?: string | string[];
  images?: MediaInput[];
  videos?: MediaInput[];
  audios?: MediaInput[];
  firstFrame?: MediaInput;
  lastFrame?: MediaInput;
  duration?: number;
  ratio?: string;
  resolution?: string;
  generateAudio?: boolean;
  watermark?: boolean;
  other?: Record<string, unknown>;
};
type AudioRequest = {
  model: string;
  text?: string;
  prompt?: string;
  voice?: string;
  speed?: number;
  language?: string;
  format?: string;
  sampleRate?: number;
  other?: Record<string, unknown>;
  images?: MediaInput[];
  audios?: (MediaInput & { text?: string })[];
};
type Context = {
  config: {
    apiKey?: string;
    baseUrl?: string;
    pollIntervalSeconds?: number;
    timeoutMinutes?: number;
  };
  signal?: AbortSignal;
  saveTaskData?: (data: ProviderTaskData) => Promise<void>;
  tool: {
    fetch: typeof fetch;
    errorMessage(value: unknown): string;
  };
};
type ZhenzhenTaskData = {
  kind: "solodramaZhenzhen";
  mediaType: MediaType;
  taskId: string;
  deadline: number;
  usage?: ProviderTaskValue;
};
type Estimate = { amount: number | null; currency: string; raw: Record<string, unknown> };
type PollResult = {
  status: "queued" | "running" | "succeeded" | "failed" | "canceled" | "unknown";
  taskId: string;
  progress?: unknown;
  urls: string[];
  usage?: ProviderTaskValue;
  error: string;
  raw: Record<string, unknown>;
};

const DEFAULT_BASE_URL = "https://api.seedance.nz";
const DEFAULT_POLL_SECONDS = 3;
const DEFAULT_TIMEOUT_MINUTES = 30;
const qwen3TtsVoices = [
  { title: "Vivian（女・明亮年轻・中文）", voice: "vivian" },
  { title: "Serena（女・温暖温柔・中文）", voice: "serena" },
  { title: "Uncle Fu（男・低沉醇厚・中文）", voice: "uncle_fu" },
  { title: "Dylan（男・北京青年・北京话）", voice: "dylan" },
  { title: "Eric（男・活泼沙哑・四川话）", voice: "eric" },
  { title: "Ryan（男・节奏张力・英语）", voice: "ryan" },
  { title: "Aiden（男・阳光美式・英语）", voice: "aiden" },
  { title: "Ono Anna（女・轻快俏皮・日语）", voice: "ono_anna" },
  { title: "Sohee（女・温暖情感・韩语）", voice: "sohee" },
];
const qwen3TtsVoiceIds = new Set(qwen3TtsVoices.map(item => item.voice));

const rules = [
  {
    type: "input",
    field: "apiKey",
    title: "真真 AI API Key",
    value: "",
    props: { type: "password", showPassword: true, autocomplete: "off" },
  },
  {
    type: "input",
    field: "baseUrl",
    title: "API 地址",
    value: "https://api.seedance.nz",
    props: { placeholder: "https://api.seedance.nz" },
  },
  {
    type: "inputNumber",
    field: "pollIntervalSeconds",
    title: "轮询间隔（秒）",
    value: 3,
    props: { min: 1, max: 30, step: 1 },
  },
  {
    type: "inputNumber",
    field: "timeoutMinutes",
    title: "任务等待上限（分钟）",
    value: 30,
    props: { min: 1, max: 240, step: 1 },
  },
] as const;

function keyOf(context: Context): string {
  const key = typeof context.config.apiKey === "string" ? context.config.apiKey.trim().replace(/^Bearer\s+/i, "") : "";
  if (!key) throw new Error("请先在供应商配置中填写真真 AI API Key");
  return key;
}

function baseUrlOf(context: Context): string {
  const raw = typeof context.config.baseUrl === "string" && context.config.baseUrl.trim() ? context.config.baseUrl.trim() : DEFAULT_BASE_URL;
  const url = new URL(raw);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("真真 AI API 地址必须是无内嵌凭据的 HTTP(S) URL");
  return url.toString().replace(/\/+$/, "");
}

function headersOf(context: Context, json = true, maxCost?: number): Record<string, string> {
  return {
    Authorization: "Bearer " + keyOf(context),
    Accept: "application/json",
    ...(json ? { "Content-Type": "application/json" } : {}),
    ...(maxCost !== undefined && Number.isFinite(maxCost) ? { "X-Max-Cost": String(maxCost) } : {}),
  };
}

function pollMs(context: Context): number {
  const value = Number(context.config.pollIntervalSeconds);
  return Math.round((Number.isFinite(value) && value >= 1 ? Math.min(30, value) : DEFAULT_POLL_SECONDS) * 1000);
}

function deadlineOf(context: Context): number {
  const value = Number(context.config.timeoutMinutes);
  return Date.now() + (Number.isFinite(value) && value >= 1 ? Math.min(240, value) : DEFAULT_TIMEOUT_MINUTES) * 60_000;
}

function wait(context: Context, ms: number): Promise<void> {
  context.signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const abort = () => { clearTimeout(timer); reject(context.signal?.reason || new DOMException("已取消", "AbortError")); };
    const timer = setTimeout(() => { context.signal?.removeEventListener("abort", abort); resolve(); }, ms);
    context.signal?.addEventListener("abort", abort, { once: true });
  });
}

function mediaBytes(input: MediaInput, context: Context): Promise<{ data: Uint8Array; mimeType: string; name: string }> {
  if (input.type === "binary") return Promise.resolve({ data: input.data, mimeType: input.mimeType, name: input.name || "input" });
  if (input.type === "base64") {
    return Promise.resolve({ data: Uint8Array.from(Buffer.from(input.data.replace(/^data:[^;]+;base64,/, ""), "base64")), mimeType: input.mimeType, name: input.name || "input" });
  }
  return context.tool.fetch(input.url, { signal: context.signal, redirect: "error" }).then(async response => {
    if (!response.ok) throw new Error("读取参考素材失败：HTTP " + response.status);
    return { data: new Uint8Array(await response.arrayBuffer()), mimeType: response.headers.get("content-type") || input.mimeType || "application/octet-stream", name: input.name || "input" };
  });
}

async function upload(context: Context, input: MediaInput): Promise<string> {
  const media = await mediaBytes(input, context);
  const mimeType = media.mimeType.split(";")[0].trim().toLowerCase();
  const mimeExtensions: Record<string, string> = {
    "image/jpeg": "jpg", "image/jpg": "jpg", "image/png": "png", "image/webp": "webp",
    "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/wav": "wav", "audio/x-wav": "wav",
    "audio/flac": "flac", "audio/x-flac": "flac", "audio/mp4": "m4a", "audio/aac": "aac", "audio/ogg": "ogg",
    "video/mp4": "mp4", "video/x-msvideo": "avi", "video/quicktime": "mov", "video/x-matroska": "mkv",
  };
  const allowedExtensions = new Set(Object.values(mimeExtensions));
  const originalExtension = media.name.split(".").at(-1)?.trim().toLowerCase() ?? "";
  const extension = mimeExtensions[mimeType] ?? (allowedExtensions.has(originalExtension) ? originalExtension : "bin");
  const name = (media.name || "reference").replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80) || "reference";
  const form = new FormData();
  form.append("file", new Blob([media.data.slice().buffer as ArrayBuffer], { type: media.mimeType }), name + "." + extension);
  const response = await context.tool.fetch(baseUrlOf(context) + "/v1/files/upload", {
    method: "POST", headers: headersOf(context, false), body: form, signal: context.signal, redirect: "error",
  });
  const payload = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok) throw new Error("真真 AI 参考素材上传失败：HTTP " + response.status + (context.tool.errorMessage(payload) ? "\n" + context.tool.errorMessage(payload) : ""));
  const url = typeof payload.url === "string" ? payload.url : "";
  if (!/^https?:\/\//i.test(url)) throw new Error("真真 AI 上传响应缺少 url");
  return url;
}

async function inputUrls(context: Context, inputs?: MediaInput[]): Promise<string[]> {
  const urls: string[] = [];
  for (const input of inputs ?? []) urls.push(await upload(context, input));
  return urls;
}

async function imageUrls(context: Context, request: ImageRequest | VideoRequest): Promise<string[]> {
  const inputs = request.images?.length ? request.images : "firstFrame" in request && request.firstFrame ? [request.firstFrame, ...(request.lastFrame ? [request.lastFrame] : [])] : [];
  return inputUrls(context, inputs);
}

function imagePayload(request: ImageRequest, images: string[]): Record<string, unknown> {
  const ratio = [request.size, request.ratio]
    .map(value => value?.trim() ?? "")
    .find(value => /^\d+:\d+$/.test(value));
  const resolution = [request.size, typeof request.other?.resolution === "string" ? request.other.resolution : ""]
    .map(value => typeof value === "string" ? value.trim().toLowerCase() : "")
    .find(value => /^(?:0\.5k|1k|2k|4k)$/.test(value));
  const payload: Record<string, unknown> = {
    model: request.model,
    prompt: request.prompt,
    images,
    size: ratio || "auto",
    ...(request.quality ? { quality: request.quality } : {}),
    ...(request.outputFormat ? { output_format: request.outputFormat } : {}),
    n: Number.isSafeInteger(request.n) && request.n! > 0 ? request.n : 1,
  };
  if (resolution && request.model.startsWith("zhenzhen-image-g")) payload.resolution = resolution;
  else if (resolution) payload.metadata = { resolution };
  return payload;
}

const probeImageRatios = ["auto", "1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"];
const probeImageRatiosPro = [...probeImageRatios, "1:4", "4:1", "1:8", "8:1"];
const probeImageRatiosG = ["auto", "1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "5:4", "4:5", "21:9", "9:21", "1:2", "2:1"];
const probeVideoDurations = (start: number, end: number) => Array.from({ length: end - start + 1 }, (_, index) => start + index);
function inferredModelCapabilities(modelId: string): Record<string, unknown> | undefined {
  const id = modelId.trim().toLowerCase();
  if (id === "qwen/qwen3-tts-1.7b") return {
    type: "audio",
    voices: qwen3TtsVoices,
    rules: [
      { type: "select", field: "voice", title: "音色", value: "vivian", options: qwen3TtsVoices.map(item => ({ label: item.title, value: item.voice })) },
      { type: "inputNumber", field: "confirmedMaxCost", title: "本次单任务 CNY 上限（必须大于 0）", value: 5, props: { min: 0, max: 1000, step: 0.01 } },
    ],
  };
  if (id.startsWith("zhenzhen-image-")) {
    if (id === "zhenzhen-image-g-v2.6-lowprice") return { type: "image", mode: ["text", "singleImage", "multiReference"], imageSizes: ["1k", "2k", "4k"], imageRatios: probeImageRatiosG };
    if (id === "zhenzhen-image-nb-2") return { type: "image", mode: ["text", "singleImage", "multiReference"], imageSizes: ["0.5k", "1k", "2k", "4k"], imageRatios: probeImageRatiosPro };
    if (id === "zhenzhen-image-nb-flash" || id === "zhenzhen-image-nb-2-lite") return { type: "image", mode: ["text", "singleImage", "multiReference"], imageSizes: ["1k"], imageRatios: probeImageRatios };
    return { type: "image", mode: ["text", "singleImage", "multiReference"], imageSizes: ["1k", "2k", "4k"], imageRatios: probeImageRatiosPro };
  }
  if (id === "seedance-2.6-flash-lowprice") return { type: "video", mode: ["text", ["imageReference:10", "videoReference:5", "audioReference:5"]], audio: "optional", durationResolutionMap: [{ duration: probeVideoDurations(4, 30), resolution: ["480p", "720p", "1080p"] }], imageRatios: ["16:9", "4:3", "1:1", "3:4", "9:16", "21:9"] };
  if (id === "happywan-standard-r2v" || id === "happywan-prime-r2v") return { type: "video", mode: [["imageReference:50", "videoReference:10", "audioReference:10"]], audio: "optional", durationResolutionMap: [{ duration: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45], resolution: ["480p", "720p", "1080p"] }], imageRatios: ["16:9", "9:16"] };
  if (id === "minimax-h3-comfyui-max") return { type: "video", mode: ["text", "singleImage", ["imageReference:9", "audioReference:3"]], audio: true, durationResolutionMap: [{ duration: probeVideoDurations(3, 15), resolution: ["480P", "608P", "768P", "896P", "1088P", "1280P", "1440P"] }], imageRatios: ["16:9", "9:16"] };
  if (id === "minimax-h3-comfyui-wenxi") return { type: "video", mode: ["text", "singleImage", ["imageReference:9", "videoReference:3", "audioReference:3"]], audio: true, durationResolutionMap: [{ duration: probeVideoDurations(5, 15), resolution: ["480P", "704P", "768P", "928P", "1088P", "1440P", "2160P"] }], imageRatios: ["16:9", "9:16", "1:1", "4:3", "3:4"] };
  if (id.startsWith("zhenzhen-video-") || id.includes("r2v") || id.includes("t2v")) return { type: "video", mode: ["text", "singleImage"], audio: false, durationResolutionMap: [{ duration: probeVideoDurations(2, 15), resolution: ["480p", "720p", "1080p"] }], imageRatios: ["16:9", "9:16"] };
  return undefined;
}
async function probeModelCapabilities(context: Context, modelId: string) {
  const id = modelId.trim();
  const catalog = await requestJson(context, "GET", "/v1/models");
  const list = Array.isArray(catalog.data) ? catalog.data : Array.isArray(catalog.models) ? catalog.models : [];
  if (!list.some(item => item && typeof item === "object" && String((item as Record<string, unknown>).id) === id)) throw new Error(`真真 AI 模型目录中没有 ${id}`);
  const capabilities = inferredModelCapabilities(id);
  if (!capabilities) throw new Error(`真真 AI 已找到模型 ${id}，但当前供应商无法自动识别它的媒体能力，请手动填写`);
  return { ...capabilities, id, label: id };
}
const videoResolutions = ["480p", "608p", "672p", "704p", "768p", "896p", "928p", "1088p", "1280p", "1440p", "2160p"];
const videoResolutionAliases: Record<string, string> = { "720p": "768p", "1080p": "1088p", "2k": "1440p", "4k": "1440p" };

function videoResolution(value: string | undefined, model = ""): string | undefined {
  const normalized = value?.trim().toLowerCase();
  if (!normalized) return undefined;
  if (/happy\s*wan/i.test(model)) {
    if (["480p", "720p", "1080p"].includes(normalized)) return normalized;
    return normalized === "480p" || normalized === "480" ? "480p" : normalized === "720p" || normalized === "720" ? "720p" : "1080p";
  }
  return videoResolutions.includes(normalized) ? normalized : videoResolutionAliases[normalized] ?? videoResolutionAliases[`${normalized}p`] ?? "1088p";
}

function videoRatio(value: string | undefined): string | undefined {
  const normalized = value?.trim().toLowerCase();
  if (!normalized || normalized === "adaptive") return "9:16";
  if (["16:9", "9:16", "1:1", "4:3", "3:4"].includes(normalized)) return normalized;
  const match = /^(\d+):(\d+)$/.exec(normalized);
  if (!match) return "9:16";
  return Number(match[2]) >= Number(match[1]) ? "9:16" : "16:9";
}

function seedanceLowpricePayload(request: VideoRequest, images: string[], videos: string[], audios: string[]): Record<string, unknown> {
  if (request.firstFrame || request.lastFrame) throw new Error("Seedance 2.6 Flash 特价版不支持首尾帧，请改用参考图或参考视频");
  const rawDuration = request.duration ?? 5;
  const duration = Number.isFinite(rawDuration) ? Math.max(4, Math.min(30, Math.round(rawDuration))) : 5;
  // 上游按条计费，与视频时长无关；seconds 只决定生成时长。
  const rawResolution = request.resolution?.trim().toLowerCase();
  const resolution = rawResolution === "480" || rawResolution === "480p" ? "480p"
    : rawResolution === "720" || rawResolution === "720p" ? "720p"
    : rawResolution === "1080" || rawResolution === "1080p" ? "1080p"
    : undefined;
  const rawRatio = request.ratio?.trim().toLowerCase();
  const ratio = rawRatio && ["16:9", "4:3", "1:1", "3:4", "9:16", "21:9"].includes(rawRatio) ? rawRatio : undefined;
  const seed = Number(request.other?.seed);
  // ACT: 该模型不是 -multi 后缀，真真网关按顶层 images + metadata.video_url/audio_urls 收参考素材。
  const metadata: Record<string, unknown> = {
    ...(resolution ? { resolution } : {}),
    ...(ratio ? { ratio } : {}),
    ...(Number.isSafeInteger(seed) && seed >= 0 && seed <= 2147483647 ? { seed } : {}),
    ...(request.generateAudio !== undefined ? { generate_audio: request.generateAudio } : {}),
    ...(videos.length ? { video_url: videos.length === 1 ? videos[0] : videos } : {}),
    ...(audios.length ? { audio_urls: audios } : {}),
  };
  return {
    model: request.model,
    prompt: request.prompt,
    ...(images.length ? { images } : {}),
    seconds: String(duration),
    ...(Object.keys(metadata).length ? { metadata } : {}),
  };
}

function videoPayload(request: VideoRequest, images: string[], videos: string[] = [], audios: string[] = []): Record<string, unknown> {
  if (request.model === "seedance-2.6-flash-lowprice") return seedanceLowpricePayload(request, images, videos, audios);
  const resolution = videoResolution(request.resolution, request.model);
  const ratio = videoRatio(request.ratio);
  const seed = Number(request.other?.seed);
  if (request.model === "minimax-h3-comfyui-max" || request.model === "minimax-h3-comfyui-wenxi") {
    return {
      model: request.model,
      prompt: request.prompt,
      images,
      seconds: String(Math.max(1, Math.round(request.duration ?? 5))),
      metadata: {
        ...(resolution ? { resolution } : {}),
        ...(ratio ? { ratio } : {}),
        ...(audios.length ? { audio_urls: audios } : {}),
        ...(videos.length ? { video_url: videos } : {}),
        ...(Number.isSafeInteger(seed) && seed >= 0 && seed <= 2147483647 ? { seed } : {}),
      },
    };
  }
  if (/happy\s*wan/i.test(request.model)) {
    if (request.prompt.length > 20000) throw new Error("HappyWan 提示词不能超过 20000 字符");
    const seconds = request.duration !== undefined ? Math.max(2, Math.min(45, Math.round(request.duration))) : 5;
    const metadata: Record<string, unknown> = {
      ...(resolution ? { resolution } : {}),
      ...(ratio ? { ratio } : {}),
      ...(request.generateAudio !== undefined ? { generate_audio: request.generateAudio } : {}),
      ...(videos.length ? { video_url: videos.length === 1 ? videos[0] : videos } : {}),
      ...(audios.length ? { audio_urls: audios } : {}),
    };
    return {
      model: request.model,
      prompt: request.prompt,
      ...(images.length ? { images } : {}),
      seconds: String(seconds),
      ...(Object.keys(metadata).length ? { metadata } : {}),
    };
  }
  return {
    model: request.model,
    prompt: request.prompt,
    images,
    ...(request.duration !== undefined ? { duration: request.duration } : {}),
    ...(resolution ? { resolution } : {}),
    ...(ratio ? { aspect_ratio: ratio } : {}),
    ...(request.generateAudio !== undefined ? { generate_audio: request.generateAudio } : {}),
  };
}

function audioPayload(request: AudioRequest): Record<string, unknown> {
  const text = (request.text ?? request.prompt ?? "").trim();
  if (!text) throw new Error("qwen/qwen3-tts-1.7b 需要待朗读文本");
  if (text.length > 5000) throw new Error("qwen/qwen3-tts-1.7b 单次最多支持 5000 字符，请缩短文本或分段合成");
  const format = String(request.format ?? "").trim().toLowerCase();
  if (format && format !== "wav") throw new Error("qwen/qwen3-tts-1.7b 仅支持 WAV 输出，请将输出格式设为 WAV");
  const requested = (String(request.voice ?? "").trim() || String(request.other?.voice ?? "").trim()).toLowerCase();
  const voice = requested || "vivian";
  if (!qwen3TtsVoiceIds.has(voice)) {
    throw new Error(`qwen/qwen3-tts-1.7b 不支持音色「${requested}」，可选音色：${qwen3TtsVoices.map(item => item.voice).join("、")}`);
  }
  return { model: request.model, prompt: text, metadata: { voice, format: "wav" } };
}

function payloadFor(context: Context, request: ImageRequest | VideoRequest, mediaType: "image" | "video", images: string[], videos: string[] = [], audios: string[] = []): Record<string, unknown> {
  void context;
  return mediaType === "image" ? imagePayload(request as ImageRequest, images) : videoPayload(request as VideoRequest, images, videos, audios);
}

async function requestJson(context: Context, method: "GET" | "POST", path: string, body?: Record<string, unknown>, maxCost?: number): Promise<Record<string, unknown>> {
  const response = await context.tool.fetch(baseUrlOf(context) + path, {
    method, headers: headersOf(context, body !== undefined, maxCost), body: body === undefined ? undefined : JSON.stringify(body), signal: context.signal, redirect: "error",
  });
  const payload = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok) {
    const message = context.tool.errorMessage(payload) || "真真 AI 请求失败 HTTP " + response.status;
    const error = Object.assign(new Error(message), { status: response.status, retryable: response.status === 429 || response.status >= 500 });
    if (response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429) Object.assign(error, { notSubmitted: true });
    throw error;
  }
  return payload;
}

function taskIdOf(payload: Record<string, unknown>): string {
  const data = payload.data && typeof payload.data === "object" ? payload.data as Record<string, unknown> : {};
  const taskId = payload.id ?? payload.task_id ?? data.id ?? data.task_id;
  if (typeof taskId !== "string" && typeof taskId !== "number") throw new Error("真真 AI 提交响应缺少 task_id");
  return String(taskId);
}

function amountOf(payload: Record<string, unknown>): Estimate {
  const data = payload.data && typeof payload.data === "object" ? payload.data as Record<string, unknown> : payload;
  const amount = Number(data.amount ?? data.price ?? data.cost);
  const currency = typeof data.currency === "string" && data.currency ? data.currency : "CNY";
  return { amount: Number.isFinite(amount) ? amount : null, currency, raw: payload };
}

async function estimate(context: Context, mediaType: MediaType, payload: Record<string, unknown>): Promise<Estimate> {
  return amountOf(await requestJson(context, "POST", "/v1/" + mediaType + "/generations/estimate", payload));
}

function statusText(payload: Record<string, unknown>): string {
  const data = payload.data && typeof payload.data === "object" ? payload.data as Record<string, unknown> : {};
  const task = payload.task && typeof payload.task === "object" ? payload.task as Record<string, unknown> : {};
  return String(payload.status ?? data.status ?? task.status ?? "").trim().toLowerCase().replace(/[-\s]+/g, "_");
}

function normalizeStatus(value: string): PollResult["status"] {
  if (["not_start", "submitted", "queued"].includes(value)) return "queued";
  if (["in_progress", "running", "processing"].includes(value)) return "running";
  if (["success", "succeeded", "completed"].includes(value)) return "succeeded";
  if (["failure", "failed", "error"].includes(value)) return "failed";
  if (["canceled", "cancelled"].includes(value)) return "canceled";
  return "unknown";
}

function urlsOf(payload: Record<string, unknown>): string[] {
  const data = payload.data && typeof payload.data === "object" ? payload.data as Record<string, unknown> : {};
  const metadata = payload.metadata && typeof payload.metadata === "object" ? payload.metadata as Record<string, unknown> : {};
  const nestedMetadata = data.metadata && typeof data.metadata === "object" ? data.metadata as Record<string, unknown> : {};
  const content = data.content && typeof data.content === "object" ? data.content as Record<string, unknown> : {};
  const topContent = payload.content && typeof payload.content === "object" ? payload.content as Record<string, unknown> : {};
  const values: unknown[] = [payload.result_url, data.result_url, metadata.url, nestedMetadata.url, content.image_url, topContent.image_url];
  for (const key of ["image_urls", "video_urls", "audio_urls"]) if (Array.isArray(topContent[key])) values.push(...topContent[key] as unknown[]);
  for (const key of ["image_urls", "video_urls", "audio_urls"]) if (Array.isArray(content[key])) values.push(...content[key] as unknown[]);
  return [...new Set(values.filter((value): value is string => typeof value === "string" && /^https?:\/\//i.test(value)))];
}

function usageOf(payload: Record<string, unknown>): ProviderTaskValue | undefined {
  const data = payload.data && typeof payload.data === "object" ? payload.data as Record<string, unknown> : {};
  const task = payload.task && typeof payload.task === "object" ? payload.task as Record<string, unknown> : {};
  const usage = payload.usage ?? data.usage ?? task.usage;
  return usage && typeof usage === "object" && !Array.isArray(usage)
    ? JSON.parse(JSON.stringify(usage)) as ProviderTaskValue
    : undefined;
}

function errorText(payload: Record<string, unknown>, context: Context): string {
  const data = payload.data && typeof payload.data === "object" ? payload.data as Record<string, unknown> : {};
  return context.tool.errorMessage(payload) || context.tool.errorMessage(data) || "真真 AI 任务失败";
}

async function pollOnce(context: Context, mediaType: MediaType, taskId: string): Promise<PollResult> {
  const raw = await requestJson(context, "GET", "/v1/" + mediaType + "/generations/" + encodeURIComponent(taskId));
  const data = raw.data && typeof raw.data === "object" ? raw.data as Record<string, unknown> : {};
  return {
    status: normalizeStatus(statusText(raw)),
    taskId,
    progress: raw.progress ?? data.progress,
    urls: urlsOf(raw),
    usage: usageOf(raw),
    error: normalizeStatus(statusText(raw)) === "failed" ? errorText(raw, context) : "",
    raw,
  };
}

async function submitOnce(context: Context, mediaType: MediaType, payload: Record<string, unknown>, maxCost: number): Promise<string> {
  try {
    return taskIdOf(await requestJson(context, "POST", "/v1/" + mediaType + "/generations", payload, maxCost));
  } catch (error) {
    // ACT: 部分第三方模型在完成后才产生费用，提交接口会拒绝 X-Max-Cost；该请求未被接单，可去掉上限头安全重试一次。
    const message = error instanceof Error ? error.message : String(error);
    if (!/price is only known after completion/i.test(message) && !/X-Max-Cost.*(?:cannot|can't).*check/i.test(message) && !/remove the header/i.test(message)) throw error;
    return taskIdOf(await requestJson(context, "POST", "/v1/" + mediaType + "/generations", payload));
  }
}

async function awaitResult(context: Context, data: ZhenzhenTaskData): Promise<MediaAsset[]> {
  const deadline = Number.isFinite(data.deadline) ? data.deadline : deadlineOf(context);
  while (Date.now() <= deadline) {
    context.signal?.throwIfAborted();
    const result = await pollOnce(context, data.mediaType, data.taskId);
    if (result.status === "failed" || result.status === "canceled") {
      throw Object.assign(new Error("真真 AI 任务终止：" + (result.error || result.status)), { code: "MEDIA_TASK_FAILED" });
    }
    if (result.status === "succeeded") {
      if (!result.urls.length) throw Object.assign(new Error("真真 AI 任务成功但没有结果地址"), { code: "MEDIA_TASK_FAILED" });
      const checkpoint: ZhenzhenTaskData = { ...data };
      if (result.usage !== undefined) checkpoint.usage = result.usage;
      await context.saveTaskData?.(checkpoint);
      const asset = await download(context, result.urls[0]!, data.mediaType);
      return [asset];
    }
    await wait(context, pollMs(context));
  }
  throw Object.assign(new Error("真真 AI 任务等待超时；taskId 已保存，可恢复继续查询"), { retryable: true });
}

async function download(context: Context, url: string, mediaType: MediaType): Promise<MediaAsset> {
  const accept = mediaType === "image" ? "image/*,*/*;q=0.8" : mediaType === "video" ? "video/*,*/*;q=0.8" : "audio/*,*/*;q=0.8";
  const response = await context.tool.fetch(url, {
    headers: { Accept: accept, "User-Agent": "Mozilla/5.0 SoloDrama/1.0" },
    signal: context.signal, redirect: "follow",
  });
  if (!response.ok) throw new Error("真真 AI 产物下载失败：HTTP " + response.status);
  const contentType = response.headers.get("content-type") || "";
  const fallbackMime = mediaType === "image" ? "image/png" : mediaType === "video" ? "video/mp4" : "audio/wav";
  const mimeType = mediaType === "audio" && !contentType.toLowerCase().startsWith("audio/") ? fallbackMime : contentType || fallbackMime;
  return {
    mediaType,
    type: "binary",
    data: new Uint8Array(await response.arrayBuffer()),
    mimeType,
  };
}

function confirmedMaxCost(request: ImageRequest | VideoRequest | AudioRequest, mediaType: MediaType): number {
  const raw = request.other?.confirmedMaxCost;
  // ACT: 音频模型单次文本最多 5000 字符、单次成本低于 1 元；调用方未传上限时按 5 元封顶，仍以预估价拦截。
  const value = raw === undefined || raw === null || raw === "" ? (mediaType === "audio" ? 5 : Number.NaN) : Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error("这是付费任务，但本次请求缺少有效的单任务 CNY 上限（other.confirmedMaxCost 未设置或为 0），已拒绝提交。请在图片/视频生成节点的预算栏填写大于 0 的 CNY 上限，或在调用参数 other.confirmedMaxCost 中传入大于 0 的数值后重试。");
  }
  if (mediaType === "image" && value > 100) throw new Error("图片单任务 CNY 上限过高，请核对后重试");
  if (mediaType === "video" && value > 10_000) throw new Error("视频单任务 CNY 上限过高，请核对后重试");
  if (mediaType === "audio" && value > 1000) throw new Error("音频单任务 CNY 上限过高，请核对后重试");
  return value;
}

async function generate(context: Context, request: ImageRequest | VideoRequest, mediaType: "image" | "video"): Promise<MediaAsset[]> {
  let submissionAttempted = false;
  try {
    if (mediaType === "video" && request.model === "seedance-2.6-flash-lowprice" && "firstFrame" in request && (request.firstFrame || request.lastFrame)) {
      throw new Error("Seedance 2.6 Flash 特价版不支持首尾帧，请改用参考图或参考视频");
    }
    const maxCost = confirmedMaxCost(request, mediaType);
    const images = await imageUrls(context, request);
    const videos = mediaType === "video" && "videos" in request ? await inputUrls(context, request.videos) : [];
    const audios = mediaType === "video" && "audios" in request ? await inputUrls(context, request.audios) : [];
    const payload = payloadFor(context, request, mediaType, images, videos, audios);
    const quote = await estimate(context, mediaType, payload);
    if (quote.amount === null) throw new Error("真真 AI 未返回可核验的预估金额；费用未知，禁止提交");
    if (quote.amount > maxCost) throw new Error("预估 " + quote.currency + " " + quote.amount.toFixed(4) + " 超过本次上限 " + maxCost.toFixed(4) + "，未提交");
    submissionAttempted = true;
    const data: ZhenzhenTaskData = { kind: "solodramaZhenzhen", mediaType, taskId: await submitOnce(context, mediaType, payload, maxCost), deadline: deadlineOf(context) };
    await context.saveTaskData?.(data);
    return awaitResult(context, data);
  } catch (error) {
    if (!submissionAttempted && error && typeof error === "object") Object.assign(error, { notSubmitted: true });
    throw error;
  }
}

async function generateAudio(context: Context, request: AudioRequest): Promise<MediaAsset[]> {
  if (request.audios?.length) throw new Error("qwen/qwen3-tts-1.7b 暂不支持参考音频或复刻音色，请移除音频参考");
  let submissionAttempted = false;
  try {
    const maxCost = confirmedMaxCost(request, "audio");
    const payload = audioPayload(request);
    const quote = await estimate(context, "audio", payload);
    if (quote.amount === null) throw new Error("真真 AI 未返回可核验的预估金额；费用未知，禁止提交");
    if (quote.amount > maxCost) throw new Error("预估 " + quote.currency + " " + quote.amount.toFixed(4) + " 超过本次上限 " + maxCost.toFixed(4) + "，未提交");
    submissionAttempted = true;
    const data: ZhenzhenTaskData = { kind: "solodramaZhenzhen", mediaType: "audio", taskId: await submitOnce(context, "audio", payload, maxCost), deadline: deadlineOf(context) };
    await context.saveTaskData?.(data);
    return awaitResult(context, data);
  } catch (error) {
    if (!submissionAttempted && error && typeof error === "object") Object.assign(error, { notSubmitted: true });
    throw error;
  }
}

export default {
  id: "solodramaZhenzhen",
  label: "真真 AI",
  version: "1.1.1",
  icon: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+PHJlY3QgeD0iNCIgeT0iNCIgd2lkdGg9IjU2IiBoZWlnaHQ9IjU2IiByeD0iMTQiIGZpbGw9IiMxMDE3MjgiLz48cGF0aCBkPSJNMTggMjJoMjh2MjBIMTh6IiBmaWxsPSJub25lIiBzdHJva2U9IiNmZjg2NjQiIHN0cm9rZS13aWR0aD0iNCIvPjxjaXJjbGUgY3g9IjMyIiBjeT0iMzIiIHI9IjYiIGZpbGw9IiM1M2RjYzQiLz48L3N2Zz4=",
  readme: "真真 AI 先调用 estimate，再核对本次请求的单任务 CNY 上限（未指定时按模型规则默认值）；报价缺失或超过上限都不会提交。视频参数会按上游要求归一化；Seedance 2.6 Flash 特价版按条计费且与时长无关（480p 3 元、720p 4.8 元、1080p 8.8 元，带参考视频时翻倍），最多 10 张参考图、5 段视频和 5 段音频，不支持首尾帧；MiniMax H3 ComfyUI Max 与文戏按图片、视频和音频参考顺序传入，文戏支持 5–15 秒、7 档分辨率和 5 种比例；HappyWan Standard / Prime 支持 2–45 秒多镜合生、最多 50 张参考图、10 段参考视频和 10 段参考音频，按 480p / 720p / 1080p 输出。任务接单后保存 taskId，取消只停止本地等待，重新打开节点可通过 taskId 继续查询。新增 qwen/qwen3-tts-1.7b 语音合成：9 个预置音色、10 种语言、只输出 24 kHz WAV，按字符计费，不支持复刻音色与 instructions。",
  rules,
  models: [
    {
      id: "zhenzhen-image-g-v2.6-lowprice",
      label: "真真图片 G v2.6（低价版）",
      type: "image",
      mode: ["text", "multiReference"],
      imageSizes: ["1k", "2k", "4k"],
      imageRatios: ["1:1", "4:3", "3:4", "16:9", "9:16", "3:2", "2:3"],
      rules: [{ type: "inputNumber", field: "confirmedMaxCost", title: "本次单图 CNY 上限（必须大于 0）", value: 1, props: { min: 0, max: 100, step: 0.01 } }],
    },
    {
      id: "zhenzhen-video-muse",
      label: "真真 Muse Video",
      type: "video",
      mode: ["text", "singleImage"],
      audio: true,
      imageRatios: ["16:9", "9:16"],
      durationResolutionMap: [{ duration: [2, 3, 4, 5, 6, 7, 8, 9, 10], resolution: ["480P", "608P", "768P", "896P", "1088P", "1280P", "1440P"] }],
      rules: [{ type: "inputNumber", field: "confirmedMaxCost", title: "本次单镜头 CNY 上限（必须大于 0）", value: 5, props: { min: 0, max: 10000, step: 0.01 } }],
    },
    {
      id: "seedance-2.6-flash-lowprice",
      label: "Seedance 2.6 Flash 特价版",
      type: "video",
      mode: ["text", ["imageReference:10", "videoReference:5", "audioReference:5"]],
      audio: "optional",
      imageRatios: ["16:9", "4:3", "1:1", "3:4", "9:16", "21:9"],
      durationResolutionMap: [{ duration: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30], resolution: ["480p", "720p", "1080p"] }],
      rules: [{ type: "inputNumber", field: "confirmedMaxCost", title: "本次单任务 CNY 上限（必须大于 0）", value: 20, props: { min: 0, max: 10000, step: 0.01 } }],
    },
    {
      id: "happywan-standard-r2v",
      label: "HappyWan Standard（45秒多镜合生）",
      type: "video",
      mode: [["imageReference:50", "videoReference:10", "audioReference:10"]],
      audio: "optional",
      imageRatios: ["16:9", "9:16"],
      durationResolutionMap: [{ duration: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45], resolution: ["480p", "720p", "1080p"] }],
      rules: [{ type: "inputNumber", field: "confirmedMaxCost", title: "本次单任务 CNY 上限（必须大于 0）", value: 5, props: { min: 0, max: 10000, step: 0.01 } }],
    },
    {
      id: "happywan-prime-r2v",
      label: "HappyWan Prime（45秒多镜合生・高画质）",
      type: "video",
      mode: [["imageReference:50", "videoReference:10", "audioReference:10"]],
      audio: "optional",
      imageRatios: ["16:9", "9:16"],
      durationResolutionMap: [{ duration: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45], resolution: ["480p", "720p", "1080p"] }],
      rules: [{ type: "inputNumber", field: "confirmedMaxCost", title: "本次单任务 CNY 上限（必须大于 0）", value: 5, props: { min: 0, max: 10000, step: 0.01 } }],
    },
    {
      id: "minimax-h3-comfyui-max",
      label: "MiniMax H3 ComfyUI Max（图文音参考）",
      type: "video",
      mode: ["text", "singleImage", ["imageReference:9", "audioReference:3"]],
      audio: true,
      imageRatios: ["16:9", "9:16"],
      durationResolutionMap: [{ duration: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], resolution: ["480P", "608P", "768P", "896P", "1088P", "1280P", "1440P"] }],
      rules: [{ type: "inputNumber", field: "confirmedMaxCost", title: "本次单镜头 CNY 上限（必须大于 0）", value: 5, props: { min: 0, max: 10000, step: 0.01 } }],
    },
    {
      id: "minimax-h3-comfyui-wenxi",
      label: "MiniMax H3 文戏（图文音参考）",
      type: "video",
      mode: ["text", "singleImage", ["imageReference:9", "videoReference:3", "audioReference:3"]],
      audio: true,
      imageRatios: ["16:9", "9:16", "1:1", "4:3", "3:4"],
      durationResolutionMap: [{ duration: [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], resolution: ["480P", "704P", "768P", "928P", "1088P", "1440P", "2160P"] }],
      rules: [{ type: "inputNumber", field: "confirmedMaxCost", title: "本次单镜头 CNY 上限（必须大于 0）", value: 5, props: { min: 0, max: 10000, step: 0.01 } }],
    },
    {
      id: "qwen/qwen3-tts-1.7b",
      label: "Qwen3 TTS 1.7B（9 音色・多语种）",
      type: "audio",
      voices: [
        { title: "Vivian（女・明亮年轻・中文）", voice: "vivian" },
        { title: "Serena（女・温暖温柔・中文）", voice: "serena" },
        { title: "Uncle Fu（男・低沉醇厚・中文）", voice: "uncle_fu" },
        { title: "Dylan（男・北京青年・北京话）", voice: "dylan" },
        { title: "Eric（男・活泼沙哑・四川话）", voice: "eric" },
        { title: "Ryan（男・节奏张力・英语）", voice: "ryan" },
        { title: "Aiden（男・阳光美式・英语）", voice: "aiden" },
        { title: "Ono Anna（女・轻快俏皮・日语）", voice: "ono_anna" },
        { title: "Sohee（女・温暖情感・韩语）", voice: "sohee" },
      ],
      rules: [
        {
          type: "select", field: "voice", title: "音色", value: "vivian",
          options: [
            { label: "Vivian（女・明亮年轻・中文）", value: "vivian" },
            { label: "Serena（女・温暖温柔・中文）", value: "serena" },
            { label: "Uncle Fu（男・低沉醇厚・中文）", value: "uncle_fu" },
            { label: "Dylan（男・北京青年・北京话）", value: "dylan" },
            { label: "Eric（男・活泼沙哑・四川话）", value: "eric" },
            { label: "Ryan（男・节奏张力・英语）", value: "ryan" },
            { label: "Aiden（男・阳光美式・英语）", value: "aiden" },
            { label: "Ono Anna（女・轻快俏皮・日语）", value: "ono_anna" },
            { label: "Sohee（女・温暖情感・韩语）", value: "sohee" },
          ],
        },
        { type: "inputNumber", field: "confirmedMaxCost", title: "本次单任务 CNY 上限（必须大于 0）", value: 5, props: { min: 0, max: 1000, step: 0.01 } },
      ],
    },
  ] satisfies ProviderModel[],
  async probeModel(this: Context, modelId: string) {
    return probeModelCapabilities(this, modelId);
  },
  async getPrice(this: Context, request: { type: "image" | "video" | "audio"; model: string; prompt?: string; text?: string; voice?: string; images?: unknown[]; videos?: unknown[]; duration?: number; ratio?: string; resolution?: string; size?: string; quality?: string; n?: number; other?: Record<string, unknown> }) {
    if (request.type === "video" && request.model === "seedance-2.6-flash-lowprice") {
      const rawResolution = request.resolution?.trim().toLowerCase();
      const resolution = rawResolution === "1080p" || rawResolution === "1080" ? "1080p"
        : rawResolution === "720p" || rawResolution === "720" ? "720p"
        : "480p";
      const multiplier = Array.isArray(request.videos) && request.videos.length ? 2 : 1;
      const amount = (resolution === "1080p" ? 8.8 : resolution === "720p" ? 4.8 : 3) * multiplier;
      return { price: "CNY " + amount.toFixed(4), tips: "按条计费，与视频时长无关：480p 3 元、720p 4.8 元、1080p 8.8 元，带参考视频时翻倍；提交前仍会按平台预估价和 CNY 上限复核。" };
    }
    let payload: Record<string, unknown>;
    try {
      payload = request.type === "audio"
        ? audioPayload({ model: request.model, prompt: request.prompt ?? request.text, voice: request.voice, other: request.other })
        : request.type === "image"
          ? imagePayload({ model: request.model, prompt: request.prompt || "", size: request.size, ratio: request.ratio, quality: request.quality, n: request.n, other: request.other }, [])
          : videoPayload({ model: request.model, prompt: request.prompt || "", duration: request.duration, resolution: request.resolution, ratio: request.ratio, other: request.other }, [], [], []);
    } catch (error) {
      return { price: "未知", tips: this.tool.errorMessage(error) || "当前参数无法估价。" };
    }
    try {
      const quote = await estimate(this, request.type, payload);
      return quote.amount === null
        ? { price: "未知", tips: "真真 AI 报价响应未返回 amount，不会显示为 0。" }
        : { price: quote.currency + " " + quote.amount.toFixed(4), tips: "来自 /v1/" + request.type + "/generations/estimate；提交前仍会按节点中的 CNY 上限复核。" };
    } catch (error) {
      return { price: "未知", tips: this.tool.errorMessage(error) || "报价暂时不可用，不会显示为 0。" };
    }
  },
  async getBalance(this: Context) {
    const payload = await requestJson(this, "GET", "/api/usage/wallet/");
    const data = payload.data && typeof payload.data === "object" ? payload.data as Record<string, unknown> : payload;
    const amount = Number(data.amount ?? data.balance);
    if (!Number.isFinite(amount)) throw new Error("真真 AI 钱包响应未返回余额");
    return { balance: amount, unit: typeof data.currency === "string" && data.currency ? data.currency : "CNY" };
  },
  async generateImage(this: Context, request: ImageRequest): Promise<MediaAsset[]> {
    return generate(this, request, "image");
  },
  async generateVideo(this: Context, request: VideoRequest): Promise<MediaAsset[]> {
    return generate(this, request, "video");
  },
  async generateAudio(this: Context, request: AudioRequest): Promise<MediaAsset[]> {
    return generateAudio(this, request);
  },
  async resumeTask(this: Context, data: ProviderTaskData): Promise<MediaAsset[]> {
    if (data.kind !== "solodramaZhenzhen" || typeof data.taskId !== "string" || !data.taskId
      || (data.mediaType !== "image" && data.mediaType !== "video" && data.mediaType !== "audio") || typeof data.deadline !== "number" || !Number.isFinite(data.deadline)) {
      throw new Error("真真 AI 任务恢复数据无效");
    }
    return awaitResult(this, data as ZhenzhenTaskData);
  },
};
