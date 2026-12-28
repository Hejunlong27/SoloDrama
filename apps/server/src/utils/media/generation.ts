import { t, translateMessage } from "@/lib/i18n";
import { mkdir, readFile, realpath, stat, unlink } from "@solodrama/file";
import { join, relative } from "node:path";
import { createHash } from "node:crypto";
import { mediaProviders, type Provider, type ProviderSubmissionState, type ProviderTaskData } from "@solodrama/providers";
import { normalizeProviderApiKeys } from "@solodrama/providers/providerKeys";
import { modelRuleDefaults } from "@solodrama/production";
import { mediaProviderConfig } from "@solodrama/tools-scaffold/mediaCompat";
import type { GeneratedMedia, MediaGenerationRequest, MediaModel, MediaReference } from "@solodrama/tools-scaffold/runtime";
import conf from "@/utils/conf";
import { getMediaProvider, getMediaProviderRuntime, listMediaProviders, loadMediaProviderSource, providerConfigForModel } from "@/utils/media/provider";
import { lockWorkspaceFiles, resolveWorkspacePath, writeWorkspaceFile } from "@/utils/workspace/files";
import { beginGeneration, getProviderPrice } from "@/utils/media/billing";
import { detectMimeType, readPriceReference } from "@/utils/media/priceReference";
import { modelGateway } from "@/utils/multiTenant/gateway";
import { assertProviderUrl } from "@/utils/media/providerUrl";
import { createComfyHubProviderTools } from "@/utils/comfyHub/runtime";
import { createTelaProviderTools, getTelaReadiness } from "@/utils/tela";
import { comfyHubStore } from "@/utils/comfyHub/store";
import { verifyWorkflow } from "@/utils/comfyHub/connector";

const maxMediaSize = 100 * 1024 * 1024;
export type MediaGenerationCheckpoint = {
  submissionState?: ProviderSubmissionState;
  providerData?: ProviderTaskData;
  assets?: Extract<MediaAsset, { type: "url" }>[];
  assetCount?: number;
  files?: (GeneratedMedia & { index: number; hash: string })[];
};

type MediaGenerationTask = {
  taskId: string;
  resume: boolean;
  checkpoint: MediaGenerationCheckpoint;
  modelRouteCipher?: string;
  save: (patch: Partial<MediaGenerationCheckpoint>) => Promise<void>;
};
const notSubmittedFailures = new WeakSet<object>();

export function isMediaNotSubmitted(cause: unknown) {
  return !!cause && typeof cause === "object" && notSubmittedFailures.has(cause);
}
const mediaExtensions: Record<string, string> = {
  "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif",
  "image/avif": "avif", "image/bmp": "bmp", "image/tiff": "tiff",
  "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov", "video/ogg": "ogv",
  "audio/mpeg": "mp3", "audio/wav": "wav", "audio/ogg": "ogg", "audio/webm": "webm",
  "audio/flac": "flac", "audio/aac": "aac", "audio/mp4": "m4a", "audio/opus": "opus", "audio/pcm": "pcm",
};

function outputStem(request: MediaGenerationRequest, mediaType: "image" | "video" | "audio", task: { taskId: string } | undefined, index: number) {
  const base = (request.outputBaseName ?? "").replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").trim().replace(/[. ]+$/g, "").slice(0, 160);
  if (base) return `${base}${index ? `-${index + 1}` : ""}`;
  return `${mediaType}${task ? `${task.taskId.replaceAll("-", "")}${index}` : crypto.randomUUID()}`;
}

function invalid(message: string): never {
  throw Object.assign(new Error(message), { status: 400 });
}

function requireGenerationMode(task?: MediaGenerationTask) {
  if (modelGateway.enabled()) {
    if (!task?.modelRouteCipher) invalid("多租户媒体生成必须通过持久任务提交");
  } else if (task?.modelRouteCipher) {
    throw Object.assign(new Error("多租户模型路由尚未开启"), { status: 403 });
  }
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

// ACT: 与节点/工作台表单一致，补齐模型规则声明的默认值。调用方缺失、0 或非法预算时不阻断，
// 统一回退到模型默认上限，避免 Agent、旧节点或旧项目因无法填写该字段而卡住；只有模型没有有效默认值时才拒绝。
function withModelRuleDefaults(request: MediaGenerationRequest, rules: unknown, modelLabel = ""): MediaGenerationRequest {
  const list = Array.isArray(rules) ? rules : [];
  const defaults = modelRuleDefaults(list) as Record<string, unknown>;
  const requiresCost = list.some(rule => rule && typeof rule === "object" && (rule as Record<string, unknown>).field === "confirmedMaxCost");
  if (!Object.keys(defaults).length && !requiresCost) return request;
  const other: Record<string, unknown> = { ...defaults };
  for (const [field, value] of Object.entries(request.other ?? {})) {
    if (value !== undefined && value !== null) other[field] = value;
  }
  if (requiresCost && !(Number(other.confirmedMaxCost) > 0)) {
    const fallback = Number(defaults.confirmedMaxCost);
    if (Number.isFinite(fallback) && fallback > 0) other.confirmedMaxCost = fallback;
    else throw Object.assign(new Error("模型" + (modelLabel ? "「" + modelLabel + "」" : "") + "声明了单任务 CNY 上限规则，但模型规则没有提供有效默认值，且本次请求未传入大于 0 的 other.confirmedMaxCost。请在生成节点的预算栏设置上限后再试。"), { status: 400, notSubmitted: true });
  }
  return { ...request, other };
}

function withResolvedModelDefaults(provider: Provider, request: MediaGenerationRequest, mediaType: "image" | "video" | "audio") {
  const model = provider.models.find(item => item.id === request.modelId && item.type === mediaType);
  return model ? withModelRuleDefaults(request, model.rules, model.label) : request;
}

function imageOptions(value: unknown, pattern: RegExp) {
  return Array.isArray(value) ? [...new Set(value.filter((item): item is string => typeof item === "string" && item.length <= 64 && item === item.trim() && pattern.test(item)))] : undefined;
}

export async function listMediaModels(): Promise<MediaModel[]> {
  if (modelGateway.enabled()) return modelGateway.catalog(["image", "video", "audio"]);
  const hubModels = await comfyHubStore.models();
  const installedProviders = await listMediaProviders();
  const hiddenProviderIds = new Set(["solodramaComfy", "solodramaComfyCloud"]);
  const providerConfigs = record(conf.get("settings", {}).mediaProviderConfigs);
  const restConfig = record(providerConfigs.solodramaRest);
  const restConfigured = restConfig.enabled === true && typeof restConfig.baseUrl === "string" && !!restConfig.baseUrl.trim();
  const telaReady = installedProviders.some(provider => provider.id === "solodramaTela")
    && (await getTelaReadiness(record(providerConfigs.solodramaTela))).ready;
  const isConfigured = (provider: typeof installedProviders[number]) => {
    // ACT: 内置 REST 适配器只是通用占位，必须显式启用并填写服务地址后才进入普通模型选择器。
    if (provider.id === "solodramaRest") return restConfigured;
    const apiKeyRule = Array.isArray(provider.rules) && provider.rules.some(rule => rule && typeof rule === "object" && (rule as Record<string, unknown>).field === "apiKey");
    if (!apiKeyRule || provider.apiKeyOptional === true) return true;
    const config = mediaProviderConfig(providerConfigs, provider.id);
    return normalizeProviderApiKeys(config.apiKeys, config.apiKey).length > 0;
  };
  installedProviders.sort((left, right) => Number(right.id === "solodrama") - Number(left.id === "solodrama"));
  const providerModels = installedProviders.filter(provider => provider.id !== "solodrama" && provider.id !== "solodramaComfyHub"
    && !hiddenProviderIds.has(provider.id) && !provider.loadError && isConfigured(provider) && (provider.id !== "solodramaTela" || telaReady)).flatMap(provider => provider.models.flatMap(model => {
    if (model.type !== "image" && model.type !== "video" && model.type !== "audio") return [];
    const builtIn = (mediaProviders as readonly Provider[]).find(item => item.id === provider.id)?.models.find(item => item.id === model.id);
    const rules = Array.isArray(model.rules) ? [...model.rules] : [];
    if (provider.id !== "solodramaTela" && !rules.some(rule => rule && typeof rule === "object" && (rule as Record<string, unknown>).field === "confirmedMaxCost")) {
      rules.push({
        type: "inputNumber",
        field: "confirmedMaxCost",
        title: model.type === "image" ? "本次单图 CNY 上限（必须大于 0）" : "本次单任务 CNY 上限（必须大于 0）",
        value: model.type === "image" ? 1 : 5,
        props: { min: 0, max: model.type === "image" ? 100 : 10000, step: 0.01 },
      });
    }
    return [{
      providerId: provider.id, providerLabel: provider.label, modelId: model.id, label: model.label, type: model.type,
      ...(typeof model.category === "string" && model.category.trim() ? { category: model.category.trim() } : {}),
      supportsPrice: "supportsPrice" in provider && provider.supportsPrice === true,
      rules,
      mode: model.mode, durationResolutionMap: model.durationResolutionMap, audio: model.audio,
      ...(model.type === "audio" ? { voices: model.voices } : {}),
      ...(model.type === "image" ? {
        imageSizes: imageOptions(Array.isArray(model.imageSizes) ? model.imageSizes : builtIn?.imageSizes, /^[^\u0000-\u001f\u007f]+$/),
        imageRatios: imageOptions(Array.isArray(model.imageRatios) ? model.imageRatios : builtIn?.imageRatios, /^(?:auto|[1-9]\d{0,3}:[1-9]\d{0,3})$/),
      } : model.type === "video" ? {
        imageRatios: imageOptions(Array.isArray(model.imageRatios) ? model.imageRatios : builtIn?.imageRatios, /^(?:auto|[1-9]\d{0,3}:[1-9]\d{0,3})$/),
      } : {}),
    } as MediaModel];
  }));
  return [...hubModels, ...providerModels];
}

export async function readReference(cwd: string, reference: MediaReference, mediaType: string, signal?: AbortSignal): Promise<Extract<MediaInput, { type: "base64" }>> {
  signal?.throwIfAborted();
  const { path } = await resolveWorkspacePath(cwd, reference.path);
  const info = await stat(path);
  if (!info.isFile() || info.size > maxMediaSize) invalid("参考媒体须为不超过 100 MB 的文件");
  const bytes = await readFile(path, { signal });
  if (!bytes.length || bytes.length > maxMediaSize) invalid("参考媒体为空或超过 100 MB");
  const mimeType = detectMimeType(bytes, reference.mimeType);
  if (!mimeType.startsWith(`${mediaType}/`)) invalid(t`参考媒体类型须为 ${mediaType}`);
  return { type: "base64", data: bytes.toString("base64"), mimeType, name: reference.path };
}

async function downloadAsset(url: string, signal?: AbortSignal) {
  if (!/^https?:\/\//i.test(url)) invalid("生成结果必须使用 HTTP 或 HTTPS 地址");
  assertProviderUrl(url);
  const response = await fetch(url, { signal });
  if (!response.ok) {
    await response.body?.cancel();
    throw Object.assign(new Error(t`下载生成结果失败（HTTP ${response.status}）`), {
      code: [401, 403, 404, 410].includes(response.status) ? "MEDIA_ASSET_URL_EXPIRED" : "MEDIA_ASSET_DOWNLOAD_FAILED",
    });
  }
  if (Number(response.headers.get("content-length")) > maxMediaSize) {
    await response.body?.cancel();
    invalid("生成文件不能超过 100 MB");
  }
  const reader = response.body?.getReader();
  if (!reader) invalid("生成结果为空");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      signal?.throwIfAborted();
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxMediaSize) invalid("生成文件不能超过 100 MB");
      chunks.push(value);
    }
  } finally { await reader.cancel(); }
  return { bytes: Buffer.concat(chunks, size), mimeType: response.headers.get("content-type") ?? "" };
}

async function assetBytes(asset: MediaAsset, mediaType: "image" | "video" | "audio", signal?: AbortSignal) {
  if (!asset || asset.mediaType !== mediaType) invalid("供应商返回的媒体类型不正确");
  let bytes: Uint8Array;
  let mimeType = asset.mimeType ?? "";
  if (asset.type === "url") {
    const result = await downloadAsset(asset.url, signal);
    bytes = result.bytes;
    const responseMimeType = result.mimeType.split(";")[0].trim().toLowerCase();
    mimeType = responseMimeType && responseMimeType !== "application/octet-stream" ? result.mimeType : mimeType;
  } else if (asset.type === "base64") {
    const data = /^data:([^;,]+);base64,([\s\S]+)$/.exec(asset.data);
    const content = (data?.[2] ?? asset.data).replace(/\s/g, "");
    if (content.length > Math.ceil(maxMediaSize / 3) * 4 || !/^[a-zA-Z0-9+/]*={0,2}$/.test(content) || content.length % 4 === 1) invalid("生成结果的 base64 内容无效或超过 100 MB");
    bytes = Buffer.from(content, "base64");
    mimeType = data?.[1] ?? mimeType;
  } else if (asset.type === "binary" && ArrayBuffer.isView(asset.data) && asset.data.BYTES_PER_ELEMENT === 1) {
    bytes = asset.data;
  } else { return invalid("供应商返回了无效的媒体结果"); }
  if (!bytes.byteLength || bytes.byteLength > maxMediaSize) invalid("生成文件为空或超过 100 MB");
  mimeType = detectMimeType(bytes, mimeType);
  if (!mimeType.startsWith(`${mediaType}/`) || !mediaExtensions[mimeType]) invalid("生成结果不是支持的图片、视频或音频格式");
  return { bytes, mimeType };
}

function resumableAssets(assets: MediaAsset[], mediaType: "image" | "video" | "audio") {
  for (const asset of assets) {
    if (!asset || asset.mediaType !== mediaType || !["url", "base64", "binary"].includes(asset.type)) invalid("供应商返回的媒体类型不正确");
    if (asset.type === "url" && (typeof asset.url !== "string" || !/^https?:\/\//i.test(asset.url))) invalid("生成结果必须使用 HTTP 或 HTTPS 地址");
  }
  return assets.every(asset => asset.type === "url") ? assets.map(asset => {
    const value = asset as Extract<MediaAsset, { type: "url" }>;
    return { type: "url" as const, mediaType, url: value.url, ...(typeof value.mimeType === "string" ? { mimeType: value.mimeType } : {}) };
  }) : undefined;
}

async function prepareRequest<T>(directory: string | undefined, mediaType: "image" | "video" | "audio", request: MediaGenerationRequest,
  read: (cwd: string, reference: MediaReference, type: string, signal?: AbortSignal) => Promise<T>, signal?: AbortSignal) {
  // ACT: 仅向已适配引用映射的内置供应商传递，其他第三方适配器仍接收原有公共参数。
  const referenceOrder = mediaType === "video" && ["solodrama", "apiMart", "metaso", "chenyu", "solodramaRunningHub", "solodramaRunningHubClosed", "solodramaTela"].includes(request.providerId) ? request.referenceOrder : undefined;
  if (referenceOrder) {
    const media = { image: request.images, video: request.videos, audio: request.audios };
    for (const [index, reference] of referenceOrder.entries()) {
      const available = reference.type === "text" || ("index" in reference
        ? Number.isSafeInteger(reference.index) && reference.index >= 0 && !!media[reference.type]?.[reference.index]
        : !!request[reference.type]);
      if (!available) invalid(`参考 ${index + 1} 指向的素材不存在，请重新选择引用`);
    }
    for (const match of request.prompt.matchAll(/\{\{ref (\d+)\}\}/g)) {
      if (!referenceOrder[Number(match[1]) - 1]) invalid(`引用标记 ${match[0]} 没有对应素材，请重新选择引用`);
    }
  }
  const references = async (items: MediaReference[] | undefined, type: string) => {
    if (!items?.length) return items ? [] : undefined;
    if (!directory) invalid("参考媒体需要工作目录");
    // ACT: 单次请求顺序处理引用，避免数十个参考媒体同时启动探测进程。
    const result: T[] = [];
    for (const item of items) result.push(await read(directory, item, type, signal));
    return result;
  };
  const images = await references(request.images, "image");
  if (mediaType === "audio") return {
    type: "audio" as const, model: request.modelId, text: request.prompt, images, audios: await references(request.audios, "audio"), other: request.other,
    voice: request.voice, speed: request.speed, volume: request.volume, pitch: request.pitch, language: request.language, format: request.format, sampleRate: request.sampleRate,
  };
  if (mediaType === "image") return { type: "image" as const, model: request.modelId, prompt: request.prompt, images, ratio: request.ratio, size: request.size, other: request.other };
  return {
    type: "video" as const, model: request.modelId, prompt: request.prompt, images, other: request.other,
    ...(referenceOrder ? { referenceOrder } : {}),
    videos: await references(request.videos, "video"), audios: await references(request.audios, "audio"),
    firstFrame: (await references(request.firstFrame ? [request.firstFrame] : undefined, "image"))?.[0],
    lastFrame: (await references(request.lastFrame ? [request.lastFrame] : undefined, "image"))?.[0],
    ratio: request.ratio, resolution: request.resolution, duration: request.duration, generateAudio: request.generateAudio, mode: request.mode,
  };
}

async function configuredProvider(request: MediaGenerationRequest, mediaType: "image" | "video" | "audio", signal?: AbortSignal, directory?: string,
  saveTaskData?: (data: ProviderTaskData) => Promise<void>, resume = false, modelRouteCipher?: string) {
  if (request.providerId === "solodramaComfyHub") {
    const info = await getMediaProvider("solodramaComfyHub");
    if (!resume) {
      const models = await comfyHubStore.models();
      if (!models.some(model => model.modelId === request.modelId && model.type === mediaType)) invalid("所选云端 ComfyUI 工作流不存在或类型不匹配，请刷新后重试");
      const workflowId = typeof request.other?.workflowId === "string" ? request.other.workflowId : request.modelId;
      const instanceId = typeof request.other?.instanceId === "string" ? request.other.instanceId : undefined;
      const workflow = await comfyHubStore.getWorkflow(workflowId, typeof request.other?.workflowVersion === "number" ? request.other.workflowVersion : undefined);
      const instance = instanceId
        ? await comfyHubStore.getRuntimeInstance(instanceId)
        : (await comfyHubStore.listRuntimeInstances()).find(item => item.enabled);
      if (!instance) invalid(instanceId ? "所选 ComfyUI 实例不存在，请重新选择" : "没有可用的 ComfyUI 实例，请先在连接中心启用实例");
      const check = await verifyWorkflow(instance, workflow);
      if (!check.compatible) {
        const missing = [
          check.missingNodes.length ? `缺少节点：${check.missingNodes.join("、")}` : "",
          check.missingModels.length ? `缺少模型：${check.missingModels.join("、")}` : "",
        ].filter(Boolean).join("；");
        invalid(`所选 ComfyUI 实例不兼容当前工作流${missing ? `；${missing}` : ""}`);
      }
    }
    const provider = await loadMediaProviderSource(info.source, {}, signal, undefined, directory, saveTaskData, false, { comfyHub: createComfyHubProviderTools(saveTaskData) });
    return { provider, request: withResolvedModelDefaults(provider, request, mediaType) };
  }
  if (request.providerId === "solodramaTela" && !modelGateway.enabled() && !modelRouteCipher) {
    const info = await getMediaProvider("solodramaTela");
    if (!resume && !info.models.some(model => model.id === request.modelId && model.type === mediaType)) invalid("所选 Tela 视频工作流不存在或类型不匹配，请刷新后重试");
    const configurations = record(conf.get("settings", {}).mediaProviderConfigs);
    const config = record(configurations.solodramaTela);
    const provider = await loadMediaProviderSource(info.source, config, signal, undefined, directory, saveTaskData, false, { tela: createTelaProviderTools(config) });
    return { provider, request: withResolvedModelDefaults(provider, request, mediaType) };
  }
  if (modelGateway.enabled() || modelRouteCipher) {
    const { upstream } = await modelGateway.resolve(mediaType, request.providerId, request.modelId, modelRouteCipher, request);
    const provider = await loadMediaProviderSource(upstream.source, providerConfigForModel(upstream.config, upstream.upstreamModelId), signal, undefined, directory, saveTaskData, upstream.cloud);
    const resolvedRequest = { ...request, providerId: provider.id, modelId: upstream.upstreamModelId };
    return { provider, request: withResolvedModelDefaults(provider, resolvedRequest, mediaType) };
  }
  let info = await getMediaProviderRuntime(request.providerId);
  let model = info.models.find(model => model.id === request.modelId && model.type === mediaType);
  if (!model && info.id !== request.providerId) {
    // ACT: 旧自定义供应商可能包含内置供应商尚未收录的旧模型，仅在精确模型缺失时回退读取旧文件。
    const legacy = await getMediaProvider(request.providerId).catch(() => undefined);
    const legacyModel = legacy?.models.find(item => item.id === request.modelId && item.type === mediaType);
    if (legacy && legacyModel) { info = legacy; model = legacyModel; }
  }
  if (!resume && !model) invalid("所选媒体模型不存在或类型不匹配，请重新选择");
  const configurations = record(conf.get("settings", {}).mediaProviderConfigs);
  const config = providerConfigForModel(mediaProviderConfig(configurations, info.id), model?.id ?? request.modelId);
  const provider = await loadMediaProviderSource(info.source, config, signal, undefined, directory, saveTaskData);
  const resolvedRequest = { ...request, providerId: provider.id };
  return { provider, request: withResolvedModelDefaults(provider, resolvedRequest, mediaType) };
}

async function preparePriceRequest(directory: string | undefined, mediaType: "image" | "video" | "audio", request: MediaGenerationRequest, signal?: AbortSignal) {
  const deadline = AbortSignal.timeout(5000);
  const combined = signal ? AbortSignal.any([signal, deadline]) : deadline;
  try {
    const prepared = await prepareRequest(directory, mediaType, request, readPriceReference, combined);
    if (prepared.type === "video") delete prepared.referenceOrder;
    return prepared;
  }
  catch (error) {
    signal?.throwIfAborted();
    if (deadline.aborted) throw new Error("读取参考媒体信息超时，请稍后重试");
    throw error;
  }
}

export async function getMediaPrice(directory: string | undefined, mediaType: "image" | "video" | "audio", request: MediaGenerationRequest, signal?: AbortSignal) {
  signal?.throwIfAborted();
  if (modelGateway.enabled()) {
    const quote = await modelGateway.quoteRequest(mediaType, request.providerId, request.modelId, request);
    return { ...quote, price: `${quote.amount} ${quote.currency}`, tips: translateMessage("平台售价，按实际用量结算") };
  }
  const { provider, request: resolvedRequest } = await configuredProvider(request, mediaType, signal, directory);
  if (!provider.getPrice) return null;
  const prepared = await preparePriceRequest(directory, mediaType, resolvedRequest, signal);
  signal?.throwIfAborted();
  return getProviderPrice(provider, prepared);
}

export async function generateMedia(
  cwd: string,
  mediaType: "image" | "video" | "audio",
  request: MediaGenerationRequest,
  signal?: AbortSignal,
  task?: MediaGenerationTask,
): Promise<GeneratedMedia[]> {
  requireGenerationMode(task);
  const checkpoint = task?.checkpoint;
  let submitted = task?.resume === true || !!checkpoint?.providerData || checkpoint?.assetCount !== undefined || !!checkpoint?.files?.length
    || ["submitted", "accepted", "unknown"].includes(checkpoint?.submissionState ?? "");
  try {
    return await executeMedia(cwd, mediaType, request, signal, task, async () => {
      if (task) await task.save({ submissionState: "submitted" });
      submitted = true;
    });
  } catch (cause) {
    // ACT: 供应商显式标记的预提交失败，以及宿主在调用供应商前标记的失败，才能证明未提交。
    const info = cause && typeof cause === "object" ? cause as { notSubmitted?: boolean } : null;
    const failure = cause instanceof Error ? cause : new Error(String(cause));
    if (info?.notSubmitted === true && failure !== cause) Object.assign(failure, { notSubmitted: true });
    if (task && (!submitted || info?.notSubmitted === true)) notSubmittedFailures.add(failure);
    throw failure;
  }
}

async function executeMedia(
  cwd: string,
  mediaType: "image" | "video" | "audio",
  request: MediaGenerationRequest,
  signal: AbortSignal | undefined,
  task: MediaGenerationTask | undefined,
  markSubmitted: () => Promise<void>,
): Promise<GeneratedMedia[]> {
  signal?.throwIfAborted();
  if (!request.prompt.trim()) invalid("请输入生成提示词");
  const modelRouteCipher = task?.modelRouteCipher;
  const directory = await realpath(cwd);
  const outputDirectory = request.outputDirectory ?? "assets/generated";
  await resolveWorkspacePath(directory, outputDirectory, true);
  const checkpoint = task?.checkpoint;
  const saved = new Map<number, GeneratedMedia>();
  for (const file of checkpoint?.files ?? []) {
    const expected = join(outputDirectory, `${outputStem(request, mediaType, task, file.index)}.${mediaExtensions[file.mimeType]}`).replace(/\\/g, "/");
    if (file.path !== expected || file.mediaType !== mediaType) invalid("任务结果文件记录与原生成请求不匹配");
    const { path } = await resolveWorkspacePath(directory, file.path);
    try {
      const info = await stat(path);
      if (!info.isFile() || info.size > maxMediaSize) invalid("任务结果文件已被修改，不能覆盖");
      const bytes = await readFile(path, { signal });
      if (createHash("sha256").update(bytes).digest("hex") !== file.hash) invalid("任务结果文件已被修改，不能覆盖");
      saved.set(file.index, { path: file.path, mimeType: file.mimeType, mediaType });
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  }
  if (checkpoint?.assetCount && saved.size === checkpoint.assetCount && [...saved.keys()].every(index => index >= 0 && index < checkpoint.assetCount!)) {
    return Array.from({ length: checkpoint.assetCount }, (_, index) => saved.get(index)!);
  }
  let finish = () => {};
  const resumeAssets = async () => {
    const { provider } = await configuredProvider(request, mediaType, signal, directory, data => task!.save({ providerData: data, submissionState: "accepted" }), true, modelRouteCipher);
    if (!checkpoint?.providerData || !provider.resumeTask) invalid("该任务没有可恢复的供应商凭据，不能重新提交生成");
    requireGenerationMode(task);
    finish();
    if (!modelRouteCipher) finish = beginGeneration(provider);
    // 恢复只使用已保存的凭据，不重新读取参考文件、预处理或提交生成。
    return provider.resumeTask(checkpoint.providerData);
  };
  const written: string[] = [];
  const result: GeneratedMedia[] = [];
  try {
    signal?.throwIfAborted();
    let assets: MediaAsset[] | undefined;
    if (task?.resume) {
      assets = checkpoint?.assets ?? await resumeAssets();
    } else {
      const { provider, request: upstreamRequest } = await configuredProvider(request, mediaType, signal, directory,
        task ? data => task.save({ providerData: data, submissionState: "accepted" }) : undefined, false, modelRouteCipher);
      const generate = mediaType === "image" ? provider.generateImage : mediaType === "video" ? provider.generateVideo : provider.generateAudio;
      if (typeof generate !== "function") invalid(t`此供应商不支持${translateMessage({ image: "图片", video: "视频", audio: "音频" }[mediaType])}生成`);
      const rules = Array.isArray(provider.rules) ? provider.rules : [];
      if (provider.id !== "solodrama" && provider.apiKeyOptional !== true && rules.some(rule => rule.field === "apiKey")
        && (typeof provider.config.apiKey !== "string" || !provider.config.apiKey.trim())) invalid("请先在闭源模型接口中配置供应商 API Key");
      const { type, ...parameters } = await prepareRequest(directory, mediaType, upstreamRequest, readReference, signal);
      signal?.throwIfAborted();
      requireGenerationMode(task);
      if (!modelRouteCipher) finish = beginGeneration(provider);
      await markSubmitted();
      assets = type === "audio" ? await provider.generateAudio!(parameters as AudioRequest)
        : type === "image" ? await provider.generateImage!(parameters as ImageRequest) : await provider.generateVideo!(parameters as VideoRequest);
    }
    if (!Array.isArray(assets) || !assets.length) invalid("供应商未返回生成结果");
    if (checkpoint?.assetCount !== undefined && checkpoint.assetCount !== assets.length) invalid("恢复任务的结果数量发生变化");
    // ACT: 只持久化下载地址；二进制直接落盘，避免把大媒体复制进任务 JSON。未落盘部分由 resumeTask 重新取回。
    await task?.save({ assetCount: assets.length, assets: resumableAssets(assets, mediaType), submissionState: "accepted" });
    let refreshed = false;
    for (let index = 0; index < assets.length; index++) {
      signal?.throwIfAborted();
      const existing = saved.get(index);
      if (existing) { result.push(existing); continue; }
      let content: Awaited<ReturnType<typeof assetBytes>>;
      try { content = await assetBytes(assets[index]!, mediaType, signal); }
      catch (cause) {
        if (refreshed || !checkpoint?.providerData || (cause as { code?: string } | null)?.code !== "MEDIA_ASSET_URL_EXPIRED") throw cause;
        // 下载地址过期时只重新查询原任务一次，不重提生成，也不无限重试同一失效地址。
        assets = await resumeAssets();
        refreshed = true;
        if (!Array.isArray(assets) || assets.length !== checkpoint.assetCount) invalid("恢复任务的结果数量发生变化");
        await task!.save({ assets: resumableAssets(assets, mediaType) });
        content = await assetBytes(assets[index]!, mediaType, signal);
      }
      const { bytes, mimeType } = content;
      signal?.throwIfAborted();
      const output = await resolveWorkspacePath(directory, outputDirectory, true);
      const release = lockWorkspaceFiles([output.path]);
      try {
        await mkdir(output.path, { recursive: true });
        const file = join(outputDirectory, `${outputStem(request, mediaType, task, index)}.${mediaExtensions[mimeType]}`);
        const { path } = await resolveWorkspacePath(directory, file);
        const outputFile = { path: relative(directory, path).replace(/\\/g, "/"), mimeType, mediaType };
        if (task) {
          const fileRecord = { ...outputFile, index, hash: createHash("sha256").update(bytes).digest("hex") };
          await task.save({ files: [...(checkpoint?.files ?? []).filter(item => item.index !== index), fileRecord] });
        }
        signal?.throwIfAborted();
        await writeWorkspaceFile(path, bytes, true);
        written.push(path);
        result.push(outputFile);
      } finally { release(); }
    }
    signal?.throwIfAborted();
    return result;
  } catch (err) {
    // ACT: 只回滚本次创建的文件，保留目录中已有的节点资源。
    if (!task && !modelRouteCipher) await Promise.all(written.map(path => unlink(path).catch((error: NodeJS.ErrnoException) => { if (error.code !== "ENOENT") throw error; })));
    throw err;
  } finally { finish(); }
}
