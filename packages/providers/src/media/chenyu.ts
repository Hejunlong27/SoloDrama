/**
 * 晨羽智云视频模型 Provider
 *
 * 使用晨羽智云 OpenAI 兼容大模型网关：
 * - POST /v1/assets 上传本地参考素材并换取 asset:// 资源
 * - POST /v1/videos 创建异步视频任务
 * - GET  /v1/videos/{id} 查询任务状态和结果
 *
 * 文档：https://enterprise.chenyu.cn/userguide/introduction
 */

type MediaType = "image" | "video" | "audio";
type MediaInput =
  | { type: "url"; url: string; mimeType?: string; name?: string }
  | { type: "base64"; data: string; mimeType: string; name?: string }
  | { type: "binary"; data: Uint8Array; mimeType: string; name?: string };
type MediaAsset = MediaInput & { mediaType: MediaType };
type ReferenceOrderItem =
  | { type: "text" }
  | { type: "firstFrame" }
  | { type: "lastFrame" }
  | { type: "image" | "video" | "audio"; index: number };
type VideoRequest = {
  model: string;
  prompt: string;
  mode?: string | string[];
  images?: MediaInput[];
  videos?: MediaInput[];
  audios?: MediaInput[];
  firstFrame?: MediaInput;
  lastFrame?: MediaInput;
  referenceOrder?: ReferenceOrderItem[];
  duration?: number;
  ratio?: string;
  resolution?: string;
  generateAudio?: boolean;
  watermark?: boolean;
  other?: Record<string, unknown>;
};
type ChenyuVideoTaskData = {
  kind: "chenyuVideo";
  taskId: string;
  model: string;
  baseUrl: string;
};
type Context = {
  config: {
    apiKey?: string;
    baseUrl?: string;
    pollIntervalSeconds?: number;
    timeoutMinutes?: number;
  };
  models: ProviderModel[];
  signal?: AbortSignal;
  saveTaskData?: (data: ProviderTaskData) => Promise<void>;
  tool: {
    fetch: typeof fetch;
    errorMessage(value: unknown): string;
  };
};

const DEFAULT_BASE_URL = "https://api.chenyu.cn/v1";
const BALANCE_URL = "https://www.chenyu.cn/api/open/v2/balance/info";
const DEFAULT_POLL_SECONDS = 3;
const DEFAULT_TIMEOUT_MINUTES = 30;

const rules = [
  {
    type: "input",
    field: "apiKey",
    title: "API Key",
    value: "",
    props: { type: "password", showPassword: true, autocomplete: "off" },
  },
  {
    type: "input",
    field: "baseUrl",
    title: "API 地址",
    value: "https://api.chenyu.cn/v1",
    props: { placeholder: "https://api.chenyu.cn/v1" },
  },
  {
    type: "inputNumber",
    field: "pollIntervalSeconds",
    title: "任务轮询间隔（秒）",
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

function numbers(min: number, max: number) {
  return Array.from({ length: max - min + 1 }, (_, index) => min + index);
}



function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function stringValue(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function numberValue(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function stringArray(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && !!item.trim()).map(item => item.trim()) : [];
}

function keyOf(context: Context) {
  const key = typeof context.config.apiKey === "string" ? context.config.apiKey.trim().replace(/^Bearer\s+/i, "") : "";
  if (!key) throw new Error("请先在供应商配置中填写晨羽智云 API Key");
  return key;
}

function baseUrlOf(context: Context) {
  const raw = typeof context.config.baseUrl === "string" && context.config.baseUrl.trim() ? context.config.baseUrl.trim() : DEFAULT_BASE_URL;
  const url = new URL(raw);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("晨羽智云 API 地址必须是不含账号密码的 HTTP(S) 地址");
  }
  return url.toString().replace(/\/+$/, "");
}

function headersOf(context: Context, json = true) {
  return {
    Authorization: "Bearer " + keyOf(context),
    Accept: "application/json",
    ...(json ? { "Content-Type": "application/json" } : {}),
  };
}

function pollMs(context: Context) {
  const value = Number(context.config.pollIntervalSeconds);
  return Math.round((Number.isFinite(value) && value >= 1 ? Math.min(30, value) : DEFAULT_POLL_SECONDS) * 1000);
}

function timeoutMs(context: Context) {
  const value = Number(context.config.timeoutMinutes);
  return (Number.isFinite(value) && value >= 1 ? Math.min(240, value) : DEFAULT_TIMEOUT_MINUTES) * 60_000;
}

function wait(context: Context, ms: number): Promise<void> {
  const signal = context.signal;
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(signal?.reason || new DOMException("已取消", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", abort, { once: true });
  });
}

function beforeSubmit(message: string): never {
  throw Object.assign(new Error(message), { notSubmitted: true });
}

function isHttpUrl(value: string) {
  return /^https?:\/\//i.test(value);
}

const mimeExtensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/wave": "wav",
  "audio/flac": "flac",
  "audio/x-flac": "flac",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
};
const supportedExtensions = new Set(["jpg", "jpeg", "png", "webp", "mp3", "wav", "m4a", "flac", "mp4", "mov"]);

function mediaExtension(mimeType: string, name: string) {
  const original = name.split(".").at(-1)?.trim().toLowerCase() ?? "";
  const extension = mimeExtensions[mimeType.split(";")[0].trim().toLowerCase()] || original;
  if (!supportedExtensions.has(extension)) {
    beforeSubmit(`晨羽智云不支持该参考媒体格式（${mimeType || original || "未知格式"}）`);
  }
  return extension;
}

async function mediaBytes(context: Context, input: MediaInput) {
  if (input.type === "binary") return { bytes: input.data, mimeType: input.mimeType, name: input.name || "input" };
  if (input.type === "base64") {
    const data = input.data.replace(/^data:[^;]+;base64,/, "");
    const bytes = new Uint8Array(Buffer.from(data, "base64"));
    return { bytes, mimeType: input.mimeType, name: input.name || "input" };
  }
  const response = await context.tool.fetch(input.url, { signal: context.signal, redirect: "follow" });
  if (!response.ok) beforeSubmit(`读取参考素材失败：HTTP ${response.status}`);
  const mimeType = (response.headers.get("content-type") || input.mimeType || "application/octet-stream").split(";")[0].trim().toLowerCase();
  return { bytes: new Uint8Array(await response.arrayBuffer()), mimeType, name: input.name || "input" };
}

async function uploadAsset(context: Context, input: MediaInput, mediaType: MediaType): Promise<string> {
  if (input.type === "url" && isHttpUrl(input.url)) return input.url;
  const media = await mediaBytes(context, input);
  const extension = mediaExtension(media.mimeType, media.name);
  const stem = (media.name || "reference").replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80) || "reference";
  const form = new FormData();
  form.append("file", new Blob([media.bytes.slice().buffer as ArrayBuffer], { type: media.mimeType }), `${stem}.${extension}`);
  form.append("media_type", mediaType);
  form.append("purpose", "temp_input");
  const response = await context.tool.fetch(`${baseUrlOf(context)}/assets`, {
    method: "POST",
    headers: headersOf(context, false),
    body: form,
    signal: context.signal,
    redirect: "error",
  });
  const payload = await response.json().catch(() => null) as Record<string, unknown> | null;
  if (!response.ok) {
    beforeSubmit(context.tool.errorMessage(payload) || `晨羽智云素材上传失败（HTTP ${response.status}）`);
  }
  const assetUri = stringValue(record(payload).asset_uri)
    || stringValue(record(payload).data && record(record(payload).data).asset_uri);
  if (!assetUri) beforeSubmit("晨羽智云素材上传响应缺少 asset_uri");
  return assetUri;
}

function modelById(context: Context, id: string) {
  return context.models.find(model => model.id === id);
}

function referenceLimit(model: ProviderModel | undefined, kind: "image" | "video" | "audio") {
  for (const entry of model?.mode ?? []) {
    if (!Array.isArray(entry)) continue;
    for (const item of entry) {
      const match = /^(image|video|audio)Reference:(\d+)$/.exec(String(item));
      if (match?.[1] === kind) return Number(match[2]);
    }
  }
  return 0;
}

function referenceLabel(type: "image" | "video" | "audio", index: number) {
  const names = { image: "图片", video: "视频", audio: "音频" } as const;
  return names[type] + (index + 1);
}

function referencePrompt(request: VideoRequest) {
  if (!request.referenceOrder) {
    if (/\{\{ref \d+\}\}/.test(request.prompt)) {
      beforeSubmit("提示词包含 {{ref N}} 引用标记，但没有提供 referenceOrder；请通过视频节点生成或改用 @标签 / <Picture N> 指定参考素材");
    }
    return request.prompt;
  }
  return request.prompt.replace(/\{\{ref (\d+)\}\}/g, (marker, rawNumber: string) => {
    const index = Number(rawNumber) - 1;
    const reference = request.referenceOrder?.[index];
    if (!reference) beforeSubmit(`引用标记 ${marker} 缺少 referenceOrder 映射`);
    if (reference.type === "text") return `参考 ${index + 1}`;
    if (reference.type === "firstFrame") {
      if (!request.firstFrame) beforeSubmit(`引用标记 ${marker} 对应的首帧未提交`);
      return "首帧";
    }
    if (reference.type === "lastFrame") {
      if (!request.lastFrame) beforeSubmit(`引用标记 ${marker} 对应的尾帧未提交`);
      return "尾帧";
    }
    const media = { image: request.images, video: request.videos, audio: request.audios };
    if (!Number.isSafeInteger(reference.index) || reference.index < 0 || !media[reference.type]?.[reference.index]) {
      beforeSubmit(`引用标记 ${marker} 对应的参考素材未提交`);
    }
    return "@" + referenceLabel(reference.type, reference.index);
  });
}

function generationCategory(request: VideoRequest, hasReferences: boolean) {
  if (request.firstFrame && request.lastFrame) return "first_last_frame";
  if (request.firstFrame) return "first_frame_to_video";
  if (hasReferences || Array.isArray(request.mode)) return "reference_to_video";
  return "text_to_video";
}

function normalizedDuration(model: ProviderModel, value: unknown) {
  const number = Number(value);
  let duration = Number.isFinite(number) && number > 0 ? Math.round(number) : 5;
  const allowed = (model.durationResolutionMap ?? []).flatMap(item => item.duration).filter(item => Number.isFinite(item) && item > 0);
  if (allowed.length) {
    duration = Math.max(Math.min(...allowed), Math.min(Math.max(...allowed), duration));
  }
  return duration;
}

function normalizedOption(value: unknown, allowed?: string[]) {
  const text = stringValue(value);
  if (!text) return undefined;
  return allowed?.find(item => item.toLowerCase() === text.toLowerCase()) ?? text;
}

function defaultResolution(model: ProviderModel) {
  const resolutions = model.durationResolutionMap?.flatMap(item => item.resolution) ?? [];
  const preferred = model.id.toLowerCase().includes("seedance") ? "720p" : "768P";
  return resolutions.find(item => item.toLowerCase() === preferred.toLowerCase()) ?? resolutions[0];
}

function videoUrlOf(payload: unknown): string {
  const data = record(payload);
  const nested = record(data.data);
  const output = record(data.output);
  const nestedOutput = record(nested.output);
  const values = [
    data.url,
    data.video_url,
    data.result_url,
    nested.url,
    nested.video_url,
    nested.result_url,
    output.url,
    output.video_url,
    output.result_url,
    nestedOutput.url,
    nestedOutput.video_url,
    nestedOutput.result_url,
  ];
  const direct = values.find((value): value is string => typeof value === "string" && isHttpUrl(value));
  if (direct) return direct;
  const videos = Array.isArray(data.videos) ? data.videos : Array.isArray(nested.videos) ? nested.videos : Array.isArray(output.videos) ? output.videos : [];
  for (const item of videos) {
    const url = typeof item === "string" ? item : record(item).url;
    if (typeof url === "string" && isHttpUrl(url)) return url;
  }
  return "";
}

function statusOf(payload: unknown) {
  const data = record(payload);
  const nested = record(data.data);
  return stringValue(data.status ?? data.state ?? nested.status ?? nested.state).toLowerCase();
}

function responseError(context: Context, payload: unknown, fallback: string) {
  return context.tool.errorMessage(payload) || stringValue(record(payload).msg) || stringValue(record(payload).message) || fallback;
}

function isTerminalFailure(status: string) {
  return ["failed", "failure", "error", "cancelled", "canceled", "rejected", "expired"].includes(status);
}

async function requestJson(context: Context, url: string, init: RequestInit, preSubmit = false) {
  const response = await context.tool.fetch(url, { ...init, signal: context.signal, redirect: "error" });
  const payload = await response.json().catch(() => null) as unknown;
  if (!response.ok) {
    const error = Object.assign(new Error(responseError(context, payload, `晨羽智云请求失败（HTTP ${response.status}）`)), { status: response.status });
    if (preSubmit && response.status >= 400 && response.status < 500 && response.status !== 408) {
      Object.assign(error, { notSubmitted: true });
    }
    throw error;
  }
  return payload;
}

async function resolveContentUrl(context: Context, apiKey: string, baseUrl: string, taskId: string) {
  const response = await context.tool.fetch(`${baseUrl}/videos/${encodeURIComponent(taskId)}/content`, {
    method: "GET",
    headers: { Authorization: "Bearer " + apiKey, Accept: "video/*,*/*;q=0.8" },
    signal: context.signal,
    redirect: "manual",
  });
  if (response.status >= 300 && response.status < 400) {
    const location = response.headers.get("location");
    if (location) return { type: "url" as const, url: new URL(location, baseUrl + "/").toString() };
  }
  if (response.ok) {
    const contentType = (response.headers.get("content-type") || "video/mp4").split(";")[0].trim().toLowerCase();
    if (contentType.startsWith("video/") || contentType === "application/octet-stream") {
      return { type: "binary" as const, data: new Uint8Array(await response.arrayBuffer()), mimeType: contentType === "application/octet-stream" ? "video/mp4" : contentType };
    }
  }
  return undefined;
}

async function pollVideo(context: Context, apiKey: string, baseUrl: string, taskId: string, deadline: number): Promise<MediaAsset[]> {
  while (true) {
    context.signal?.throwIfAborted();
    const payload = await requestJson(context, `${baseUrl}/videos/${encodeURIComponent(taskId)}`, {
      method: "GET",
      headers: headersOf(context, false),
    });
    const status = statusOf(payload);
    if (isTerminalFailure(status)) {
      const message = responseError(context, payload, "晨羽智云视频任务失败");
      throw Object.assign(new Error(`晨羽智云视频任务失败：${message}`), { code: "MEDIA_TASK_FAILED" });
    }
    if (["completed", "succeeded", "success"].includes(status)) {
      const url = videoUrlOf(payload);
      if (url) return [{ mediaType: "video", type: "url", url }];
      const content = await resolveContentUrl(context, apiKey, baseUrl, taskId);
      if (content) return [{ ...content, mediaType: "video" }];
      throw Object.assign(new Error("晨羽智云视频任务已完成但没有返回可下载地址"), { code: "MEDIA_TASK_FAILED" });
    }
    if (Date.now() >= deadline) {
      throw Object.assign(new Error("晨羽智云视频任务等待超时；taskId 已保存，可恢复继续查询"), { retryable: true });
    }
    await wait(context, pollMs(context));
  }
}

function parseTaskData(data: ProviderTaskData): ChenyuVideoTaskData {
  if (data.kind !== "chenyuVideo" || typeof data.taskId !== "string" || !data.taskId
    || typeof data.model !== "string" || !data.model || typeof data.baseUrl !== "string" || !data.baseUrl) {
    throw new Error("晨羽智云视频任务恢复数据无效");
  }
  return { kind: "chenyuVideo", taskId: data.taskId, model: data.model, baseUrl: data.baseUrl };
}

function fallbackModel(modelId: string): ProviderModel {
  const lower = modelId.toLowerCase();
  const seedance25 = lower.includes("seedance-2-5") || lower.includes("seedance-2.5");
  const seedance = seedance25 || lower.includes("seedance");
  const h3 = lower.includes("h3");
  const wenxi = lower.includes("wenxi");
  const comic = lower.includes("comic");
  const durations = seedance25 ? numbers(4, 30) : seedance ? numbers(4, 15) : numbers(5, 15);
  const references: ("imageReference:9" | "videoReference:3" | "audioReference:3")[] = ["imageReference:9"];
  if (wenxi || seedance) references.push("videoReference:3");
  if (h3 || seedance25) references.push("audioReference:3");
  const mode: VideoMode[] = ["text", "singleImage"];
  if (references.length) mode.push(references);
  const ratios = comic ? ["1:1", "3:4", "4:3", "9:16", "16:9", "21:9"] : ["16:9", "9:16"];
  const resolutions = seedance ? (seedance25 ? ["480p", "720p"] : ["480p", "720p", "1080p"]) : ["480P", "608P", "672P", "768P"];
  return {
    id: modelId,
    label: modelId,
    type: "video",
    mode,
    audio: seedance && !seedance25 ? false : "optional",
    imageRatios: ratios,
    durationResolutionMap: [{ duration: durations, resolution: resolutions }],
  };
}

export default {
  id: "chenyu",
  label: "晨羽智云",
  version: "1.0.0",
  readme: "晨羽智云大模型网关视频模型接入。支持 MiniMax H3 系列和 Seedance 视频模型；本地参考图、参考音频和参考视频会自动上传到 `/v1/assets` 换取 `asset://` 资源后提交 `/v1/videos` 异步任务。任务 ID 会持久化，重启或中断后可继续查询；提示词支持 `<Picture N>`、`<Audio N>` 与节点传入的 `referenceOrder`。",
  rules,
  models: [
    {
      id: "minimax-h3-comfyui-max-10021",
      label: "T8 金鱼特调 · 12步",
      type: "video",
      mode: ["text", "singleImage", ["imageReference:9", "audioReference:3"]],
      audio: "optional",
      imageRatios: ["16:9", "9:16"],
      durationResolutionMap: [{ duration: [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], resolution: ["480P", "608P", "672P", "768P"] }],
    },
    {
      id: "minimax-h3-comfyui-max-10002",
      label: "H3 Max · 真人写实极速版",
      type: "video",
      mode: ["text", "singleImage", ["imageReference:9", "audioReference:3"]],
      audio: "optional",
      imageRatios: ["16:9", "9:16"],
      durationResolutionMap: [{ duration: [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], resolution: ["480P", "608P", "768P", "896P", "1088P", "1280P", "1440P"] }],
    },
    {
      id: "minimax-h3-comfyui-max-10020",
      label: "漫剧10步",
      type: "video",
      mode: ["text", "singleImage", ["imageReference:9", "audioReference:3"]],
      audio: "optional",
      imageRatios: ["16:9", "9:16"],
      durationResolutionMap: [{ duration: [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], resolution: ["480P", "608P", "672P", "768P"] }],
    },
    {
      id: "minimax-h3-turbo-comic",
      label: "漫剧多模态 去油",
      type: "video",
      mode: ["text", "singleImage", ["imageReference:9", "audioReference:3"]],
      audio: "optional",
      imageRatios: ["1:1", "3:4", "4:3", "9:16", "16:9", "21:9"],
      durationResolutionMap: [{ duration: [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], resolution: ["480P", "608P", "672P", "768P", "1088P"] }],
    },
    {
      id: "minimax-h3-turbo-yz-special-wenxi",
      label: "H3漫剧文戏",
      type: "video",
      mode: ["text", "singleImage", ["imageReference:9", "videoReference:3", "audioReference:3"]],
      audio: "optional",
      imageRatios: ["1:1", "3:4", "4:3", "9:16", "16:9"],
      durationResolutionMap: [{ duration: [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], resolution: ["480P", "704P", "768P", "928P", "1088P", "1440P", "2160P"] }],
    },
    {
      id: "doubao-seedance-2-0-260128",
      label: "Seedance 2.0",
      type: "video",
      mode: ["text", "singleImage", ["imageReference:9", "videoReference:3"]],
      audio: "optional",
      imageRatios: ["16:9", "9:16", "1:1"],
      durationResolutionMap: [{ duration: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], resolution: ["480p", "720p", "1080p"] }],
    },
    {
      id: "doubao-seedance-2-5-260628",
      label: "Seedance 2.5",
      type: "video",
      mode: ["text", "singleImage", ["imageReference:9", "videoReference:3", "audioReference:3"]],
      audio: "optional",
      imageRatios: ["16:9", "9:16", "1:1"],
      durationResolutionMap: [{ duration: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30], resolution: ["480p", "720p"] }],
    },
  ],
  async getBalance(this: Context) {
    const payload = await requestJson(this, BALANCE_URL, {
      method: "GET",
      headers: headersOf(this, false),
    });
    const data = record(record(payload).data);
    const balance = numberValue(data.balance);
    if (balance === undefined) throw new Error("晨羽智云余额响应缺少 balance");
    return { balance, unit: "CNY" };
  },
  async probeModel(this: Context, modelId: string) {
    const payload = await requestJson(this, `${baseUrlOf(this)}/models/${encodeURIComponent(modelId)}`, {
      method: "GET",
      headers: headersOf(this, false),
    });
    const capabilities = record(record(payload).capabilities);
    const endpoints = stringArray(capabilities.endpoints);
    if (!endpoints.includes("videos")) throw new Error(`晨羽智云模型 ${modelId} 不是视频模型`);
    const adapter = record(capabilities.adapter_config);
    const modalities = stringArray(capabilities.input_modalities);
    const resolutions = stringArray(adapter.resolutions);
    const ratios = stringArray(adapter.ratios);
    const fallback = fallbackModel(modelId);
    const referenceItems: ("imageReference:9" | "videoReference:3" | "audioReference:3")[] = [];
    if (modalities.includes("image")) referenceItems.push("imageReference:9");
    if (modalities.includes("video")) referenceItems.push("videoReference:3");
    if (modalities.includes("audio")) referenceItems.push("audioReference:3");
    const mode: VideoMode[] = ["text", "singleImage"];
    if (referenceItems.length) mode.push(referenceItems);
    return {
      id: modelId,
      label: stringValue(record(payload).display_name) || fallback.label,
      type: "video" as const,
      mode,
      audio: modalities.includes("audio") ? "optional" as const : false,
      ...(ratios.length ? { imageRatios: ratios } : {}),
      ...(resolutions.length ? { durationResolutionMap: [{ duration: fallback.durationResolutionMap?.[0]?.duration ?? numbers(5, 15), resolution: resolutions }] } : {}),
    };
  },
  async generateVideo(this: Context, request: VideoRequest): Promise<MediaAsset[]> {
    const apiKey = keyOf(this);
    const baseUrl = baseUrlOf(this);
    const model = modelById(this, request.model) ?? fallbackModel(request.model);
    const images = request.images ?? [];
    const videos = request.videos ?? [];
    const audios = request.audios ?? [];
    const imageLimit = referenceLimit(model, "image");
    const videoLimit = referenceLimit(model, "video");
    const audioLimit = referenceLimit(model, "audio");
    if (images.length > imageLimit) beforeSubmit(`晨羽智云模型 ${request.model} 最多支持 ${imageLimit} 张参考图，当前提交了 ${images.length} 张`);
    if (videos.length > videoLimit) beforeSubmit(`晨羽智云模型 ${request.model} 最多支持 ${videoLimit} 段参考视频，当前提交了 ${videos.length} 段`);
    if (audios.length > audioLimit) beforeSubmit(`晨羽智云模型 ${request.model} 最多支持 ${audioLimit} 段参考音频，当前提交了 ${audios.length} 段`);

    const deadline = Date.now() + timeoutMs(this);
    const timeoutSignal = AbortSignal.any([AbortSignal.timeout(timeoutMs(this)), ...(this.signal ? [this.signal] : [])]);
    const previousSignal = this.signal;
    this.signal = timeoutSignal;
    let submitted = false;
    try {
      const prompt = referencePrompt(request);
      const labels = request.referenceOrder ? true : false;
      const imageObjects: Record<string, unknown>[] = [];
      for (let index = 0; index < images.length; index += 1) {
        const uri = await uploadAsset(this, images[index]!, "image");
        imageObjects.push({ uri, role: "reference_image", ...(labels ? { label: referenceLabel("image", index) } : {}) });
      }
      const videoObjects: Record<string, unknown>[] = [];
      for (let index = 0; index < videos.length; index += 1) {
        const uri = await uploadAsset(this, videos[index]!, "video");
        videoObjects.push({ uri, role: "reference_video", ...(labels ? { label: referenceLabel("video", index) } : {}) });
      }
      const audioObjects: Record<string, unknown>[] = [];
      for (let index = 0; index < audios.length; index += 1) {
        const uri = await uploadAsset(this, audios[index]!, "audio");
        audioObjects.push({ uri, role: "reference_audio", ...(labels ? { label: referenceLabel("audio", index) } : {}) });
      }
      const firstFrame = request.firstFrame ? await uploadAsset(this, request.firstFrame, "image") : undefined;
      const lastFrame = request.lastFrame ? await uploadAsset(this, request.lastFrame, "image") : undefined;

      const resolution = normalizedOption(request.resolution, model.durationResolutionMap?.flatMap(item => item.resolution)) ?? defaultResolution(model);
      const ratio = normalizedOption(request.ratio, model.imageRatios);
      const body: Record<string, unknown> = {
        model: request.model,
        generation_category: generationCategory(request, imageObjects.length + videoObjects.length + audioObjects.length > 0),
        prompt,
        ...(imageObjects.length ? { images: imageObjects } : {}),
        ...(videoObjects.length ? { videos: videoObjects } : {}),
        ...(audioObjects.length ? { audios: audioObjects } : {}),
        ...(firstFrame ? { first_frame: { uri: firstFrame, role: "first_frame" } } : {}),
        ...(lastFrame ? { last_frame: { uri: lastFrame, role: "last_frame" } } : {}),
        duration: normalizedDuration(model, request.duration),
        ...(resolution ? { resolution } : {}),
        ...(ratio ? { ratio } : {}),
        ...(typeof request.generateAudio === "boolean" ? { generate_audio: request.generateAudio } : {}),
        ...(typeof request.watermark === "boolean" ? { watermark: request.watermark } : {}),
        ...(typeof request.other?.containsRealPersonMaterial === "boolean" ? { contains_real_person_material: request.other.containsRealPersonMaterial } : {}),
      };

      submitted = true;
      const created = await requestJson(this, `${baseUrl}/videos`, {
        method: "POST",
        headers: headersOf(this, true),
        body: JSON.stringify(body),
      }, true);
      const taskId = stringValue(record(created).id ?? record(created).task_id ?? record(record(created).data).id ?? record(record(created).data).task_id);
      const immediateUrl = videoUrlOf(created);
      if (taskId) {
        await this.saveTaskData?.({ kind: "chenyuVideo", taskId, model: request.model, baseUrl });
      }
      if (immediateUrl && (!taskId || ["completed", "succeeded", "success"].includes(statusOf(created)))) {
        return [{ mediaType: "video", type: "url", url: immediateUrl }];
      }
      if (!taskId) {
        throw new Error("晨羽智云视频任务响应缺少任务 ID");
      }
      return pollVideo(this, apiKey, baseUrl, taskId, deadline);
    } catch (error) {
      if (!submitted && error && typeof error === "object" && (error as { notSubmitted?: boolean }).notSubmitted !== true) {
        Object.assign(error, { notSubmitted: true });
      }
      throw error;
    } finally {
      this.signal = previousSignal;
    }
  },
  async resumeTask(this: Context, data: ProviderTaskData): Promise<MediaAsset[]> {
    const task = parseTaskData(data);
    const apiKey = keyOf(this);
    const baseUrl = baseUrlOf(this);
    if (task.baseUrl !== baseUrl) throw new Error("晨羽智云视频任务恢复失败：API 地址已变更");
    const deadline = Date.now() + timeoutMs(this);
    const timeoutSignal = AbortSignal.any([AbortSignal.timeout(timeoutMs(this)), ...(this.signal ? [this.signal] : [])]);
    const previousSignal = this.signal;
    this.signal = timeoutSignal;
    try {
      return await pollVideo(this, apiKey, baseUrl, task.taskId, deadline);
    } finally {
      this.signal = previousSignal;
    }
  },
} satisfies ProviderDefinition<typeof rules>;
