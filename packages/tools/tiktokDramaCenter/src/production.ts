import { createHash } from "node:crypto";
import { dirname } from "node:path";
import { writeAtomic } from "@solodrama/file";
import { getAssetStylePrompt, styleByKey } from "@solodrama/node-shared/styleLibrary";
import { extractAssetStyleName, fourViewComposition, propReferenceComposition, sceneReferenceComposition, stripLegacyComposition } from "@solodrama/production";
import { resolveMediaProviderId } from "@solodrama/tools-scaffold/mediaCompat";
import type { LongVideoStartInput, MediaGenerationRequest, MediaModel, MediaReference, ToolContext } from "@solodrama/tools-scaffold/runtime";
import type { BatchConfig, DramaPlan, DramaJob } from "./types";
import { burnEpisodeSubtitles, extractVideoFrame, probeMedia, renderCover, renderEpisodeBase, writeEpisodeSrt, type EpisodeClip } from "./render";
import { generateEpisodeDialogueAudio, longVideoSegmentDurations, mixDialogueIntoVideo, resolveOptionalAudioModel } from "./dialogueAudio";
import { filterGenerationModels, normalizeWorkflowKey } from "./workflowKeys";

type ModelType = "image" | "video" | "audio";

export type DramaProgress = {
  version: 1;
  characters: Record<string, { sheetPath?: string }>;
  locations: Record<string, string>;
  props: Record<string, string>;
  episodes: Record<string, { shots: Record<string, string>; videos?: Record<string, string>; basePath?: string; upscaledPath?: string; finalPath?: string; srtPath?: string; postprocessVersion?: number; longVideoKey?: string }>;
  tasks?: Record<string, { taskId: string }>;
  videoSeed?: number;
  voiceReferences?: Record<string, string>;
  coverPath?: string;
  coverVersion?: number;
  referenceVersion?: number;
  propReferenceVersion?: number;
  videoGroupVersion?: number;
};

type MediaRunState = { key: string; progress: DramaProgress; save: () => Promise<void> };

const progressName = ".solodrama/tiktokDramaCenter/progress.json";
const referenceVersion = 8;
const propReferenceVersion = 1;
const referenceLongEdge = 2048;
const referenceUpscalerResolution = 2160;
const videoGroupVersion = 2;
const maxGroupedShots = 10;
const preferredVideoMinSeconds = 8;
const preferredVideoMaxSeconds = 12;
const maxVideoReferences = 9;
type ImageAspectPreset = { ratio: "1:1" | "16:9" | "9:16" | "3:2"; size: string; label: string };
const squareAssetAspect: ImageAspectPreset = { ratio: "1:1", size: "1MP", label: "1:1 (Square)" };
const widescreenAssetAspect: ImageAspectPreset = { ratio: "16:9", size: "1MP", label: "16:9 (Widescreen)" };
const characterSheetAspect: ImageAspectPreset = { ratio: "3:2", size: "1MP", label: "3:2 (Character Turnaround Sheet)" };
const portraitCoverAspect: ImageAspectPreset = { ratio: "9:16", size: "1152x2048", label: "9:16 (Portrait Widescreen)" };
const postprocessVersion = 2;
const coverVersion = 2;
const deliveryWidth = 1080;
const deliveryHeight = 1920;
const rtxVsrWorkflowKey = "solodramaComfyHub::c4d6e9a1-7b2f-4c83-9a51-8e3d5f7b1c42";
const referenceUpscalerWorkflowKey = "solodramaComfyHub::3c5f8f42-9d37-4f2c-8b1a-7e6d5c4b3a21";

function pathJoin(...parts: string[]) {
  return parts.filter(Boolean).map(part => part.replaceAll("\\", "/").replace(/^\/+|\/+$/g, "")).join("/");
}

export async function resolveMediaModel(context: ToolContext, key: string, type: ModelType, options: { allowUpscale?: boolean } = {}) {
  if (!context.media) throw new Error("当前宿主不支持媒体模型调用");
  const normalizedKey = normalizeWorkflowKey(key);
  const available = (await context.media.listModels()).filter(model => model.type === type);
  const models = options.allowUpscale ? available : filterGenerationModels(available);
  const [providerId, explicitModelId] = normalizedKey.includes("::") ? normalizedKey.split("::", 2) : ["", normalizedKey];
  const providerIds = new Set(models.map(item => item.providerId));
  const resolvedProviderId = providerId ? resolveMediaProviderId(providerId, providerIds) : "";
  const model = explicitModelId
    ? models.find(item => (!resolvedProviderId || resolveMediaProviderId(item.providerId, providerIds) === resolvedProviderId) && (item.modelId === explicitModelId || item.label === explicitModelId))
    : undefined;
  if (!model) throw new Error(`找不到可用的${type === "image" ? "图片" : type === "video" ? "视频" : "音频"}工作流：${normalizedKey}`);
  return model;
}

export async function ensureDramaStructure(context: ToolContext, directory: string) {
  const dirs = [
    "00-创作", "03-剧本", "04-资产", "05-分镜", "06-提示词", "07-成片", "08-合规", "09-发行",
    "09-发行/版权资料", "09-发行/版权资料/AI生成过程", "09-发行/版权资料/原始文件",
    "09-发行/封面", "09-发行/剧集", "09-发行/文案",
  ];
  for (const item of dirs) {
    await context.files.mkdir(await context.resolvePath(pathJoin(directory, item)), true);
  }
}

async function writeText(context: ToolContext, path: string, content: string) {
  const absolute = await context.resolvePath(path);
  await context.files.mkdir(dirname(absolute), true);
  await writeAtomic(absolute, content);
}

async function writeJson(context: ToolContext, path: string, value: unknown) {
  await writeText(context, path, `${JSON.stringify(value, null, 2)}\n`);
}

async function exists(context: ToolContext, path: string) {
  return context.files.access(await context.resolvePath(path, true), true).then(() => true).catch(() => false);
}

async function imageReference(context: ToolContext, path: string): Promise<MediaReference> {
  const absolute = await context.resolvePath(path, true);
  const mimeType = await context.files.detectImageMimeType(absolute, true);
  if (!mimeType) throw new Error(`参考图格式不受支持：${path}`);
  return { path, mimeType };
}

async function probeImage(context: ToolContext, path: string, signal?: AbortSignal) {
  const metadata = await probeMedia(context, await context.resolvePath(path, true), signal);
  return { width: metadata.width, height: metadata.height };
}

async function is2KReference(context: ToolContext, path: string, signal?: AbortSignal) {
  if (!await exists(context, path)) return false;
  try {
    const { width, height } = await probeImage(context, path, signal);
    return Math.max(width, height) >= referenceLongEdge;
  } catch {
    return false;
  }
}

async function upscaleReferenceImage(context: ToolContext, model: MediaModel, path: string, outputDirectory: string, signal?: AbortSignal, instanceId?: string, task?: MediaRunState) {
  if (!context.media) throw new Error("当前宿主不支持媒体模型调用");
  const request: MediaGenerationRequest = {
    providerId: model.providerId,
    modelId: model.modelId,
    prompt: "SeedVR2 reference image upscale to 2K",
    outputDirectory: pathJoin(outputDirectory, "seedvr2k"),
    images: [await imageReference(context, path)],
    other: {
      resolution: referenceUpscalerResolution,
      maxResolution: 6000,
      batchSize: 1,
      colorCorrection: "lab",
      inputNoiseScale: 0,
      latentNoiseScale: 0,
      temporalOverlap: 0,
      prependFrames: 0,
      ...(instanceId ? { instanceId } : {}),
    },
  };
  const files = await runMediaTask(context, "image", request, task, signal);
  const image = files.find(item => item.mediaType === "image");
  if (!image) throw new Error("SeedVR2 参考图放大工作流没有返回图片结果");
  const outputPath = image.path.replaceAll("\\", "/");
  if (!await is2KReference(context, outputPath, signal)) throw new Error("SeedVR2 参考图放大结果未达到 2K");
  return outputPath;
}

async function generateImage(context: ToolContext, model: MediaModel, prompt: string, outputDirectory: string, references: string[], negativePrompt = "", signal?: AbortSignal, instanceId?: string, task?: MediaRunState, aspect: ImageAspectPreset = squareAssetAspect, referenceUpscaler?: MediaModel) {
  if (!context.media) throw new Error("当前宿主不支持媒体模型调用");
  const images = await Promise.all(references.map(path => imageReference(context, path)));
  const request: MediaGenerationRequest = { providerId: model.providerId, modelId: model.modelId, prompt, outputDirectory, ratio: aspect.ratio, size: aspect.size,
    images: images.length ? images : undefined, other: { aspectRatioLabel: aspect.label, ...(negativePrompt ? { negativePrompt } : {}), ...(instanceId ? { instanceId } : {}) } };
  const files = await runMediaTask(context, "image", request, task, signal);
  const image = files.find(item => item.mediaType === "image");
  if (!image) throw new Error("图片工作流没有返回图片结果");
  const generatedPath = image.path.replaceAll("\\", "/");
  if (!referenceUpscaler) return generatedPath;
  const upscaleTask = task ? { ...task, key: `${task.key}:seedvr2k` } : undefined;
  return upscaleReferenceImage(context, referenceUpscaler, generatedPath, outputDirectory, signal, instanceId, upscaleTask);
}

async function videoReference(context: ToolContext, path: string): Promise<MediaReference> {
  await context.files.access(await context.resolvePath(path, true), true);
  const extension = path.split(".").at(-1)?.toLowerCase();
  const mimeType = extension === "webm" ? "video/webm" : extension === "mov" ? "video/quicktime" : "video/mp4";
  return { path: path.replaceAll("\\", "/"), mimeType };
}

async function audioReference(context: ToolContext, path: string): Promise<MediaReference> {
  await context.files.access(await context.resolvePath(path, true), true);
  const extension = path.split(".").at(-1)?.toLowerCase();
  const mimeType = extension === "mp3" ? "audio/mpeg"
    : extension === "m4a" || extension === "aac" ? "audio/mp4"
      : extension === "flac" ? "audio/flac"
        : extension === "ogg" ? "audio/ogg"
          : "audio/wav";
  return { path: path.replaceAll("\\", "/"), mimeType };
}

async function generateVideo(context: ToolContext, config: BatchConfig, model: MediaModel, prompt: string, negativePrompt: string, firstFrame: string | undefined, lastFrame: string | undefined, referenceImages: string[], outputDirectory: string, duration: number, seed: number, signal?: AbortSignal, instanceId?: string, task?: MediaRunState, referenceVideos: string[] = [], referenceAudios: string[] = []) {
  if (!context.media) throw new Error("当前宿主不支持媒体模型调用");
  const images = await Promise.all(referenceImages.map(path => imageReference(context, path)));
  const videos = await Promise.all(referenceVideos.map(path => videoReference(context, path)));
  const audios = await Promise.all(referenceAudios.map(path => audioReference(context, path)));
  const first = firstFrame ? await imageReference(context, firstFrame) : undefined;
  const last = lastFrame ? await imageReference(context, lastFrame) : undefined;
  const request: MediaGenerationRequest = { providerId: model.providerId, modelId: model.modelId, prompt, outputDirectory,
    ratio: config.videoRatio, duration, ...(config.videoResolution ? { resolution: config.videoResolution } : {}),
    ...(model.audio === true || model.audio === "optional" ? { generateAudio: config.audioMode === "generate" } : {}),
    ...(images.length ? { images } : {}), ...(videos.length ? { videos } : {}), ...(audios.length ? { audios } : {}),
    ...(first ? { firstFrame: first } : {}), ...(last ? { lastFrame: last } : {}),
    other: { ...(negativePrompt ? { negativePrompt } : {}), seed, ...(instanceId ? { instanceId } : {}) } };
  const files = await runMediaTask(context, "video", request, task, signal);
  const video = files.find(item => item.mediaType === "video");
  if (!video) throw new Error("视频工作流没有返回视频结果");
  return video.path.replaceAll("\\", "/");
}

async function upscaleVideoWithRtxVsr(context: ToolContext, config: BatchConfig, model: MediaModel, inputPath: string, outputDirectory: string, signal?: AbortSignal, instanceId?: string, task?: MediaRunState) {
  if (!context.media) throw new Error("当前宿主不支持媒体模型调用");
  const request: MediaGenerationRequest = {
    providerId: model.providerId,
    modelId: model.modelId,
    prompt: "RTX VSR 1080p postprocess",
    outputDirectory,
    videos: [await videoReference(context, inputPath)],
    other: {
      outputWidth: deliveryWidth,
      outputHeight: deliveryHeight,
      frameRate: config.fps,
      quality: "ULTRA",
      crf: 18,
      ...(instanceId ? { instanceId } : {}),
      timeoutMinutes: 120,
    },
  };
  const files = await runMediaTask(context, "video", request, task, signal);
  const video = files.find(item => item.mediaType === "video" && item.path.includes("rtxvsr")) ?? files.find(item => item.mediaType === "video");
  if (!video) throw new Error("RTX VSR 工作流没有返回视频结果");
  return video.path.replaceAll("\\", "/");
}

function dramaVideoSeed(plan: DramaPlan) {
  const digest = createHash("sha256").update(plan.slug || plan.title).digest("hex");
  return Number.parseInt(digest.slice(0, 8), 16) & 0x7fffffff;
}

const characterAssetNegative = "complex background, environment, scenery, room, landscape, furniture, props, extra people, multiple people, crowd, inconsistent face, extra limbs, text, labels, watermark";
const locationAssetNegative = "people, person, human, character, man, woman, child, face, figure, silhouette, crowd, animal, text, labels, watermark, cluttered staging area";
const propAssetNegative = "multiple views, multi-view, multiple angles, side view, back view, top view, bottom view, angled view, three-quarter view, turnaround sheet, character sheet, three-view, four-view, duplicate object, repeated object, multiple copies, multiple props, people, person, human, character, man, woman, child, face, hand, figure, silhouette, crowd, animal, inconsistent shape, perspective distortion, cropped object, cut off edges, scene, room, table, gradient, border, text, labels, watermark";

function assetStyleClause(plan: DramaPlan, config: BatchConfig) {
  const prompt = plan.stylePrompt.trim();
  const style = config.styleKey ? styleByKey.get(config.styleKey) : undefined;
  const builtinAssetPrompt = style && (!prompt || prompt === style.promptZh || prompt === style.promptEn)
    ? getAssetStylePrompt(config.styleKey)
    : "";
  const customStyleName = builtinAssetPrompt ? "" : extractAssetStyleName(prompt);
  const groupHint = builtinAssetPrompt ? ""
    : style?.groupKey === "3d-special" ? "3D CG渲染质感，PBR材质与自然体积光"
      : style?.groupKey === "2d" ? "2D动画渲染质感，清晰描边与平涂色彩"
        : style?.groupKey === "realistic" ? "真人电影写实质感，自然光影与真实材质" : "";
  const styleText = builtinAssetPrompt || [groupHint, customStyleName].filter(Boolean).join("，");
  return `${styleText ? `整体画风：${styleText}。` : "保持项目统一画风；"}画风只作用于渲染方式、线条、材质、配色和光影，不改变主体造型、构图、纯白或米白背景，也不添加风格描述中的人物、环境或故事元素。`;
}

function characterPrompt(plan: DramaPlan, key: string, assetStyle: string) {
  const character = plan.characters.find(item => item.key === key);
  if (!character) throw new Error(`镜头引用了不存在的角色：${key}`);
  return [assetStyle, stripLegacyComposition(character.basePrompt), fourViewComposition].filter(Boolean).join("\n");
}

function locationPrompt(plan: DramaPlan, key: string | undefined, assetStyle: string) {
  if (!key) return "";
  const location = plan.locations.find(item => item.key === key);
  if (!location) throw new Error(`镜头引用了不存在的场景：${key}`);
  return [assetStyle, stripLegacyComposition(location.prompt), sceneReferenceComposition].filter(Boolean).join("\n");
}

function propPrompt(plan: DramaPlan, key: string, assetStyle: string) {
  const prop = plan.props.find(item => item.key === key);
  if (!prop) throw new Error(`镜头引用了不存在的道具：${key}`);
  return [assetStyle, stripLegacyComposition(prop.prompt), propReferenceComposition].filter(Boolean).join("\n");
}

type ConcurrentFailure = { index: number; error: unknown; label?: string };

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error ?? "未知错误");
}

function isFatalMediaError(error: unknown) {
  const status = (error as { status?: unknown } | null)?.status;
  return status === 401 || status === 402 || status === 403 || status === 404;
}

function concurrentFailure(label: string, failures: ConcurrentFailure[]) {
  const details = failures.slice(0, 8).map(item => `${item.label || `${label} #${item.index + 1}`}：${errorMessage(item.error)}`);
  const more = failures.length > 8 ? `；另有 ${failures.length - 8} 项` : "";
  return new Error(`${label}有 ${failures.length} 项失败，已完成其余可执行任务并保留断点：${details.join("；")}${more}`, { cause: failures[0]?.error });
}

async function mapConcurrent<T>(items: T[], limit: number, action: (item: T, index: number) => Promise<void>, signal?: AbortSignal) {
  let next = 0;
  let fatalFailure: unknown;
  const failures: ConcurrentFailure[] = [];
  async function worker() {
    while (true) {
      if (fatalFailure) return;
      signal?.throwIfAborted();
      const index = next++;
      if (index >= items.length) return;
      try { await action(items[index]!, index); }
      catch (error) {
        if (signal?.aborted) throw error;
        failures.push({ index, error });
        if (isFatalMediaError(error)) fatalFailure = error;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(Math.max(1, limit), items.length) }, worker));
  signal?.throwIfAborted();
  if (fatalFailure) throw fatalFailure;
  return failures;
}

export async function loadProgress(context: ToolContext, directory: string): Promise<DramaProgress> {
  const path = pathJoin(directory, progressName);
  try {
    const value = JSON.parse((await context.files.readFile(await context.resolvePath(path, true), true, { maxBytes: 32 * 1024 * 1024 })).toString("utf8")) as DramaProgress;
    if (value?.version === 1) return value;
  } catch {}
  return { version: 1, characters: {}, locations: {}, props: {}, episodes: {} };
}

async function saveProgress(context: ToolContext, directory: string, progress: DramaProgress) {
  await writeJson(context, pathJoin(directory, progressName), progress);
}

export async function resetDramaAssets(context: ToolContext, directory: string) {
  const progress = await loadProgress(context, directory);
  const previousAssets = Object.keys(progress.characters).length + Object.keys(progress.locations).length + Object.keys(progress.props).length;
  progress.characters = {};
  progress.locations = {};
  progress.props = {};
  progress.episodes = {};
  progress.tasks = {};
  delete progress.coverPath;
  await saveProgress(context, directory, progress);
  return { previousAssets, videoSeed: progress.videoSeed };
}

export async function resetDramaMediaProgress(context: ToolContext, directory: string, episodeNumbers: number[]) {
  if (!episodeNumbers.length) throw new Error("必须明确指定要重置的集数，禁止无参数清空全部媒体断点");
  const progress = await loadProgress(context, directory);
  const keys = [...new Set(episodeNumbers.map(String))];
  for (const key of keys) {
    delete progress.episodes[key];
    for (const taskKey of Object.keys(progress.tasks ?? {})) if (taskKey.startsWith(`episodes:${key}:`)) delete progress.tasks![taskKey];
  }
  delete progress.coverPath;
  if (progress.tasks) delete progress.tasks.cover;
  await saveProgress(context, directory, progress);
  return { episodeNumbers: keys.map(Number), videoSeed: progress.videoSeed, retainedTasks: Object.keys(progress.tasks ?? {}).length };
}

export async function clearDramaTask(context: ToolContext, directory: string, taskKey: string, taskId: string) {
  const progress = await loadProgress(context, directory);
  const existing = progress.tasks?.[taskKey];
  if (!existing) throw new Error(`断点任务不存在：${taskKey}`);
  if (existing.taskId !== taskId) throw new Error(`断点任务 ID 不匹配：${taskKey}`);
  delete progress.tasks![taskKey];
  await saveProgress(context, directory, progress);
  return { taskKey, taskId, retainedTasks: Object.keys(progress.tasks ?? {}).length };
}

async function runMediaTask(context: ToolContext, mediaType: "image" | "video" | "audio", request: MediaGenerationRequest, task: MediaRunState | undefined, signal?: AbortSignal) {
  if (!context.media) throw new Error("当前宿主不支持媒体模型调用");
  if (context.media.startTask && context.media.waitTask) {
    const maxAttempts = 3;
    const retryable = (error: unknown) => {
      const info = error as { notSubmitted?: boolean; cancelled?: boolean } | null;
      const message = errorMessage(error);
      return info?.notSubmitted === true || info?.cancelled === true || /out.?of.?memory|allocation on device|gpu.{0,12}busy|cuda.{0,12}busy/i.test(message);
    };
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const existing = task ? task.progress.tasks?.[task.key] : undefined;
      if (existing) {
        try {
          return await context.media.waitTask(existing.taskId, signal);
        } catch (error) {
          if (signal?.aborted) throw error;
          if (task && retryable(error) && attempt < maxAttempts - 1) {
            delete task.progress.tasks![task.key];
            await task.save();
            await Bun.sleep(3000 * (attempt + 1));
            continue;
          }
          const label = task?.key ?? mediaType;
          throw new Error(`${label} taskId=${existing.taskId}：${errorMessage(error)}`, { cause: error });
        }
      }
      let handle: { taskId: string };
      try {
        handle = await context.media.startTask(mediaType, request);
      } catch (error) {
        if (signal?.aborted) throw error;
        if (retryable(error) && attempt < maxAttempts - 1) {
          await Bun.sleep(3000 * (attempt + 1));
          continue;
        }
        throw error;
      }
      if (task) {
        task.progress.tasks ??= {};
        task.progress.tasks[task.key] = { taskId: handle.taskId };
        await task.save();
      }
      try {
        return await context.media.waitTask(handle.taskId, signal);
      } catch (error) {
        if (signal?.aborted) throw error;
        if (task && retryable(error) && attempt < maxAttempts - 1) {
          // ACT: 仅预提交失败、取消或 OOM 这类明确失败终态才清理 taskId；未知提交状态必须保留供下次核实。
          delete task.progress.tasks![task.key];
          await task.save();
          await Bun.sleep(3000 * (attempt + 1));
          continue;
        }
        const label = task?.key ?? mediaType;
        throw new Error(`${label} taskId=${handle.taskId}：${errorMessage(error)}`, { cause: error });
      }
    }
    throw new Error(`${task?.key ?? mediaType} 媒体任务重试后仍未完成`);
  }
  if (mediaType === "image") return context.media.generateImage(request, signal);
  if (mediaType === "video") return context.media.generateVideo(request, signal);
  return context.media.generateAudio(request, signal);
}

type ShotGroup = { key: string; shots: DramaPlan["episodes"][number]["shots"]; duration: number };
type VideoDurationLimits = { minSeconds?: number; maxSeconds?: number };
type VideoReferenceLimits = { images: number; videos: number; audios: number };

function uniquePaths(paths: string[]) {
  return [...new Set(paths.map(path => path.trim()).filter(Boolean))];
}

function videoAssetImagePaths(plan: DramaPlan, shots: DramaPlan["episodes"][number]["shots"], progress: DramaProgress) {
  const references: { key: string; path: string }[] = [];
  for (const shot of shots) {
    if (shot.locationKey && progress.locations[shot.locationKey]) references.push({ key: `scene:${shot.locationKey}`, path: progress.locations[shot.locationKey]! });
    for (const key of shot.characterKeys) {
      const path = progress.characters[key]?.sheetPath;
      if (path) references.push({ key: `character:${key}`, path });
    }
    for (const key of shot.propKeys) {
      const path = progress.props[key];
      if (path) references.push({ key: `prop:${key}`, path });
    }
  }
  return [...new Map(references.map(reference => [reference.key, reference.path])).values()];
}

function videoReferenceLimits(model: MediaModel): VideoReferenceLimits {
  const limits: VideoReferenceLimits = { images: maxVideoReferences, videos: 0, audios: 0 };
  const modes = Array.isArray(model.mode) ? model.mode : [];
  for (const mode of modes) {
    if (!Array.isArray(mode)) continue;
    for (const item of mode) {
      const match = /^(image|video|audio)Reference:(\d+)$/.exec(String(item));
      if (!match) continue;
      const count = Math.max(0, Number(match[2]));
      if (match[1] === "image") limits.images = count;
      else if (match[1] === "video") limits.videos = count;
      else limits.audios = count;
    }
  }
  return limits;
}

function videoGroupReferencePaths(plan: DramaPlan, episodeNumber: number, group: ShotGroup, progress: DramaProgress, limits: VideoReferenceLimits) {
  const authored = authoredVideoTask(plan, episodeNumber, group);
  // ACT: 参考数量按模型能力截断；分镜图优先于角色/场景/道具，其余按镜头顺序保留，不因参考过多阻断任务。
  const images = uniquePaths([
    ...(authored?.referenceImagePaths ?? []),
    ...group.shots.flatMap(shot => shot.referenceImagePaths),
    ...videoAssetImagePaths(plan, group.shots, progress),
  ]).slice(0, limits.images);
  const videos = uniquePaths([
    ...(authored?.referenceVideoPaths ?? []),
    ...group.shots.flatMap(shot => shot.referenceVideoPaths),
  ]).slice(0, limits.videos);
  const characterVoices = group.shots.flatMap(shot => shot.characterKeys
    .map(key => plan.characters.find(item => item.key === key)?.voiceReferencePath ?? "")
    .filter(Boolean));
  const audios = uniquePaths([...(authored?.audioReferencePaths ?? []), ...characterVoices]).slice(0, limits.audios);
  return { images, videos, audios };
}

function videoDurationLimits(model: MediaModel): VideoDurationLimits {
  const durations = (model.durationResolutionMap ?? []).flatMap(item => item.duration).filter(value => Number.isFinite(value) && value > 0);
  return durations.length ? { minSeconds: Math.min(...durations), maxSeconds: Math.max(...durations) } : {};
}

function groupDuration(shots: DramaPlan["episodes"][number]["shots"]) {
  return shots.reduce((sum, shot) => sum + shot.duration, 0);
}

function existingEpisodeGroups(plan: DramaPlan, shots: DramaPlan["episodes"][number]["shots"], progress: DramaProgress, episodeProgress: DramaProgress["episodes"][string], preferredShots: number, limits: VideoDurationLimits) {
  const entries = Object.keys(episodeProgress.videos ?? {}).flatMap(key => {
    const match = /^(\d+)-(\d+)$/.exec(key);
    return match ? [{ key, start: Number(match[1]), end: Number(match[2]) }] : [];
  }).sort((left, right) => left.start - right.start);
  if (!entries.length) return groupEpisodeShots(plan, shots, progress, preferredShots, limits);

  const indexByNumber = new Map(shots.map((shot, index) => [shot.number, index]));
  const groups: ShotGroup[] = [];
  let offset = 0;
  for (const entry of entries) {
    const start = indexByNumber.get(entry.start);
    const end = indexByNumber.get(entry.end);
    if (start === undefined || end === undefined || start < offset || end < start) return groupEpisodeShots(plan, shots, progress, preferredShots, limits);
    if (start > offset) groups.push(...groupEpisodeShots(plan, shots.slice(offset, start), progress, preferredShots, limits));
    const groupShots = shots.slice(start, end + 1);
    if (groupShots.length > maxGroupedShots) return groupEpisodeShots(plan, shots, progress, preferredShots, limits);
    groups.push({ key: entry.key, shots: groupShots, duration: groupDuration(groupShots) });
    offset = end + 1;
  }
  if (offset < shots.length) groups.push(...groupEpisodeShots(plan, shots.slice(offset), progress, preferredShots, limits));
  return groups;
}

function groupEpisodeShots(plan: DramaPlan, shots: DramaPlan["episodes"][number]["shots"], progress: DramaProgress, preferredShots: number, limits: VideoDurationLimits) {
  const groups: ShotGroup[] = [];
  const targetShots = Math.max(1, Math.min(preferredShots, maxGroupedShots));
  const groupShotLimit = targetShots === 1 ? 1 : maxGroupedShots;
  let offset = 0;
  while (offset < shots.length) {
    let end = offset;
    let totalDuration = 0;
    while (end < shots.length && end - offset < groupShotLimit) {
      const nextDuration = shots[end]!.duration;
      if (limits.maxSeconds && end > offset && totalDuration + nextDuration > limits.maxSeconds) break;
      if (end > offset && totalDuration >= preferredVideoMinSeconds && totalDuration + nextDuration > preferredVideoMaxSeconds) break;
      totalDuration += nextDuration;
      end += 1;
      if (end - offset >= targetShots && totalDuration >= preferredVideoMinSeconds) break;
      if (totalDuration >= preferredVideoMaxSeconds) break;
    }
    if (end === offset) {
      end = offset + 1;
      totalDuration = shots[offset]!.duration;
    }
    const groupShots = shots.slice(offset, end);
    const duration = groupDuration(groupShots);
    const startNumber = groupShots[0]!.number;
    const endNumber = groupShots.at(-1)!.number;
    groups.push({ key: `${startNumber}-${endNumber}`, shots: groupShots, duration });
    offset = end;
  }
  return groups;
}

function episodeVideoTasks(plan: DramaPlan, episodeNumber: number) {
  // ACT: 多集计划里未声明 episodeNumber 的 videoTasks 无法安全归属，回退到自动分组，避免把同一任务套到所有集。
  return (plan.videoTasks ?? []).filter(task => task.episodeNumber === episodeNumber || (plan.episodes.length === 1 && task.episodeNumber === undefined));
}

function authoredEpisodeGroups(plan: DramaPlan, episodeNumber: number, shots: DramaPlan["episodes"][number]["shots"]) {
  const tasks = episodeVideoTasks(plan, episodeNumber);
  if (!tasks.length) return undefined;
  const order = new Map(shots.map((shot, index) => [shot.number, index]));
  const used = new Set<number>();
  const groups: ShotGroup[] = [];
  for (const task of tasks) {
    if (new Set(task.shotNumbers).size !== task.shotNumbers.length) return undefined;
    const groupShots = task.shotNumbers.map(number => shots.find(shot => shot.number === number)).filter((shot): shot is DramaPlan["episodes"][number]["shots"][number] => !!shot);
    if (groupShots.length !== task.shotNumbers.length) return undefined;
    groupShots.sort((left, right) => (order.get(left.number) ?? 0) - (order.get(right.number) ?? 0));
    if (groupShots.some(shot => used.has(shot.number))) return undefined;
    if (groupShots.some((shot, index) => index > 0 && (order.get(shot.number) ?? 0) !== (order.get(groupShots[index - 1]!.number) ?? 0) + 1)) return undefined;
    groupShots.forEach(shot => used.add(shot.number));
    const start = groupShots[0]!.number;
    const end = groupShots.at(-1)!.number;
    groups.push({ key: `${start}-${end}`, shots: groupShots, duration: groupShots.reduce((sum, shot) => sum + shot.duration, 0) });
  }
  if (used.size !== shots.length) return undefined;
  return groups.sort((left, right) => (order.get(left.shots[0]!.number) ?? 0) - (order.get(right.shots[0]!.number) ?? 0));
}

function authoredVideoTask(plan: DramaPlan, episodeNumber: number, group: ShotGroup) {
  const signature = group.shots.map(shot => shot.number).sort((left, right) => left - right).join(",");
  return episodeVideoTasks(plan, episodeNumber).find(task => task.shotNumbers.slice().sort((left, right) => left - right).join(",") === signature);
}

function groupVideoInstruction(plan: DramaPlan, episodeNumber: number, group: ShotGroup) {
  const authored = authoredVideoTask(plan, episodeNumber, group);
  const prompt = authored?.prompt.trim() || group.shots.map(shot => shot.videoPrompt?.trim() || shot.prompt.trim()).filter(Boolean).join("\n\n");
  if (!prompt) throw new Error(`第 ${group.key} 组缺少 Agent/longDramaWorkflow 提供的视频提示词`);
  const negativePrompt = authored?.negativePrompt.trim() || [...new Set(group.shots.map(shot => shot.negativePrompt.trim()).filter(Boolean))].join("\n");
  return { prompt, negativePrompt };
}

function episodeLongVideoInput(plan: DramaPlan, episode: DramaPlan["episodes"][number], orderedShots: DramaPlan["episodes"][number]["shots"], episodeProgress: DramaProgress["episodes"][string], progress: DramaProgress, config: BatchConfig): LongVideoStartInput {
  const masterReferences: NonNullable<LongVideoStartInput["masterReferences"]> = [];
  const seen = new Set<string>();
  const shotMasterPaths = new Map<number, string[]>();
  const addReference = (shotNumber: number, path: string | undefined, label: string, role: NonNullable<LongVideoStartInput["masterReferences"]>[number]["role"]) => {
    if (!path) return;
    if (!seen.has(path)) {
      seen.add(path);
      masterReferences.push({ path, label, role });
    }
    const paths = shotMasterPaths.get(shotNumber) ?? [];
    if (!paths.includes(path)) paths.push(path);
    shotMasterPaths.set(shotNumber, paths);
  };
  for (const shot of orderedShots) {
    if (shot.locationKey && progress.locations[shot.locationKey]) {
      const location = plan.locations.find(item => item.key === shot.locationKey);
      addReference(shot.number, progress.locations[shot.locationKey], location?.name ?? shot.locationKey, "location");
    }
    for (const key of shot.characterKeys) {
      const path = progress.characters[key]?.sheetPath;
      const character = plan.characters.find(item => item.key === key);
      addReference(shot.number, path, character?.name ?? key, "character");
    }
    for (const key of shot.propKeys) {
      const prop = plan.props.find(item => item.key === key);
      addReference(shot.number, progress.props[key], prop?.name ?? key, "prop");
    }
  }
  const segments: LongVideoStartInput["segments"] = orderedShots.map(shot => {
    const storyboard = episodeProgress.shots[String(shot.number)];
    const referencePaths = uniquePaths(shot.referenceImagePaths).filter(path => path !== storyboard);
    return {
      prompt: shot.videoPrompt?.trim() || shot.prompt,
      durationSeconds: shot.duration,
      ...(shot.videoTransition === "continue" ? { transition: "continue" as const } : { transition: "cut" as const }),
      ...(referencePaths.length ? { referencePaths } : {}),
      masterReferencePaths: shotMasterPaths.get(shot.number) ?? [],
      ...(storyboard ? { firstFramePath: storyboard } : {}),
    };
  });
  const targetDurationSeconds = orderedShots.reduce((sum, shot) => sum + shot.duration, 0);
  const aspectRatio = config.videoRatio === "16:9" || config.videoRatio === "1:1" ? config.videoRatio : "9:16";
  return {
    title: `${plan.title} 第${episode.number}集`,
    quality: config.longVideoQuality,
    resolution: config.videoResolution || "768P",
    aspectRatio,
    audioMode: config.audioMode === "generate" ? "generate" : "none",
    targetDurationSeconds,
    contextFrames: 22,
    ...(progress.videoSeed !== undefined ? { seed: progress.videoSeed } : {}),
    masterPrompt: [
      plan.stylePrompt,
      "Keep every character, costume, location, prop, lighting and screen direction consistent across the whole episode. Each segment receives only the master references for the characters, locations and props appearing in that shot. Use per-segment references only for the segment that provides them. Use a clean hard cut and the supplied first frame when a shot starts a new shot; continue from the previous tail only for segments explicitly marked continue.",
    ].filter(Boolean).join("\n\n"),
    masterReferences,
    segments,
  };
}
async function generateEpisodeLongVideo(context: ToolContext, input: LongVideoStartInput, signal?: AbortSignal) {
  if (!context.longVideo) throw new Error("当前宿主未提供统一长视频能力，无法使用 longVideo 视频生产模式");
  let job = await context.longVideo.start(input);
  while (true) {
    signal?.throwIfAborted();
    if (job.status === "completed") {
      if (!job.outputPath) throw new Error("统一长视频任务完成但没有输出文件");
      return { outputPath: job.outputPath, job };
    }
    if (job.status === "failed" || job.status === "cancelled") {
      throw new Error(job.error || (job.status === "cancelled" ? "统一长视频任务已取消" : "统一长视频任务失败"));
    }
    await Bun.sleep(3000);
    signal?.throwIfAborted();
    job = await context.longVideo.status(job.id);
  }
}
export async function generateDramaMedia(context: ToolContext, job: DramaJob, plan: DramaPlan, config: BatchConfig, onStage: (stage: DramaJob["status"]) => Promise<void>, signal?: AbortSignal, onEpisodeComplete?: () => Promise<void>) {
  if (!context.media) throw new Error("当前宿主不支持媒体模型调用");
  const textToImage = await resolveMediaModel(context, config.textToImageModel, "image");
  const referenceUpscaler = await resolveMediaModel(context, referenceUpscalerWorkflowKey, "image", { allowUpscale: true });
  const video = await resolveMediaModel(context, config.videoModel, "video");
  const durationLimits = videoDurationLimits(video);
  const referenceLimits = videoReferenceLimits(video);
  const rtxUpscaler = await resolveMediaModel(context, rtxVsrWorkflowKey, "video", { allowUpscale: true });
  let dispatchIndex = 0;
  const nextInstance = () => config.instanceIds.length ? config.instanceIds[dispatchIndex++ % config.instanceIds.length] : undefined;
  const progress = await loadProgress(context, job.directory);
  const videoSeed = progress.videoSeed ?? dramaVideoSeed(plan);
  progress.videoSeed = videoSeed;
  const save = () => saveProgress(context, job.directory, progress);
  const mediaTask = (key: string): MediaRunState => ({ key: `${key}:refv${referenceVersion}`, progress, save });
  if (progress.referenceVersion !== referenceVersion) {
    // ACT: 资产规格升级后只切换断点版本，不删除旧文件和旧 taskId；旧视频因此不会被当作 2K 素材继续交付。
    progress.referenceVersion = referenceVersion;
    progress.characters = {};
    progress.locations = {};
    progress.props = {};
    for (const episodeProgress of Object.values(progress.episodes)) {
      episodeProgress.shots = {};
      delete episodeProgress.videos;
      delete episodeProgress.basePath;
      delete episodeProgress.upscaledPath;
      delete episodeProgress.finalPath;
      delete episodeProgress.srtPath;
      delete episodeProgress.postprocessVersion;
    }
    delete progress.coverPath;
    await save();
  }
  if (progress.propReferenceVersion !== propReferenceVersion) {
    // ACT: 道具规格改为单张正面主视图后只失效旧道具断点，不复用旧多视角资产。
    progress.propReferenceVersion = propReferenceVersion;
    progress.props = {};
    await save();
  }
  if (progress.videoGroupVersion !== videoGroupVersion) {
    // ACT: 视频任务分组升级只切换视频断点，不删除旧文件和 taskId；已完成旧镜头文件保留供诊断。
    progress.videoGroupVersion = videoGroupVersion;
    for (const episodeProgress of Object.values(progress.episodes)) {
      delete episodeProgress.videos;
      delete episodeProgress.basePath;
      delete episodeProgress.upscaledPath;
      delete episodeProgress.finalPath;
      delete episodeProgress.srtPath;
      delete episodeProgress.postprocessVersion;
    }
    await save();
  }
  await ensureDramaStructure(context, job.directory);
  await onStage("generating");

  const assetStyle = assetStyleClause(plan, config);
  const assetTasks: { label: string; run: () => Promise<void> }[] = [
    ...plan.characters.map(character => ({
      label: `角色 ${character.key}`,
      run: async () => {
        const entry = progress.characters[character.key] ?? {};
        if (entry.sheetPath && await is2KReference(context, entry.sheetPath, signal)) return;
        entry.sheetPath = await generateImage(context, textToImage, characterPrompt(plan, character.key, assetStyle), pathJoin(job.directory, "04-资产/characters/sheet"), [], [character.negativePrompt, characterAssetNegative].filter(Boolean).join(", "), signal, nextInstance(), mediaTask(`characters:${character.key}:sheet`), characterSheetAspect, referenceUpscaler);
        progress.characters[character.key] = entry;
        await saveProgress(context, job.directory, progress);
      },
    })),
    ...plan.locations.map(location => ({
      label: `场景 ${location.key}`,
      run: async () => {
        if (progress.locations[location.key] && await is2KReference(context, progress.locations[location.key]!, signal)) return;
        progress.locations[location.key] = await generateImage(context, textToImage, locationPrompt(plan, location.key, assetStyle), pathJoin(job.directory, "04-资产/scenes"), [], [location.negativePrompt, locationAssetNegative].filter(Boolean).join(", "), signal, nextInstance(), mediaTask(`locations:${location.key}`), widescreenAssetAspect, referenceUpscaler);
        await saveProgress(context, job.directory, progress);
      },
    })),
    ...plan.props.map(prop => ({
      label: `道具 ${prop.key}`,
      run: async () => {
        if (progress.props[prop.key] && await is2KReference(context, progress.props[prop.key]!, signal)) return;
        progress.props[prop.key] = await generateImage(context, textToImage, propPrompt(plan, prop.key, assetStyle), pathJoin(job.directory, "04-资产/props"), [], [prop.negativePrompt, propAssetNegative].filter(Boolean).join(", "), signal, nextInstance(), mediaTask(`props:${prop.key}:assetv${propReferenceVersion}`), squareAssetAspect, referenceUpscaler);
        await saveProgress(context, job.directory, progress);
      },
    })),
  ];
  const assetFailures = await mapConcurrent(assetTasks, config.concurrency, task => task.run(), signal);
  if (assetFailures.length) throw concurrentFailure("资产生成", assetFailures.map(item => ({ ...item, label: assetTasks[item.index]?.label })));

  const ttsModel = config.audioMode === "tts" ? await resolveOptionalAudioModel(context, config.ttsModel, "TTS 配音模型") : undefined;
  let voiceDesignModel = config.audioMode === "tts" && config.voiceDesignModel
    ? await resolveOptionalAudioModel(context, config.voiceDesignModel, "Qwen3-TTS 音色设计模型") : undefined;
  if (config.audioMode === "tts" && !voiceDesignModel && context.media) {
    const audioModels = (await context.media.listModels()).filter(item => item.type === "audio");
    voiceDesignModel = audioModels.find(item => item.providerId === "solodramaQwen3Tts" || /qwen3|voice.?design/i.test(`${item.modelId} ${item.label}`));
  }
  const applyDialogueAudio = async (episodeToken: string, episode: DramaPlan["episodes"][number], orderedShots: DramaPlan["episodes"][number]["shots"], episodeDir: string, baseVideoPath: string, segmentDurations?: number[]) => {
    if (config.audioMode !== "tts" || !ttsModel) return baseVideoPath;
    const clips = await generateEpisodeDialogueAudio(context, plan, {
      episode, orderedShots, episodeToken, config, ttsModel, voiceDesignModel, progress,
      saveProgress: () => saveProgress(context, job.directory, progress), segmentDurations, signal,
    });
    if (!clips.length) return baseVideoPath;
    return mixDialogueIntoVideo(context, baseVideoPath, clips, pathJoin(episodeDir, `Episode${episodeToken}.tts.mp4`), signal);
  };
  const episodeFailures: ConcurrentFailure[] = [];
  for (const episode of plan.episodes) {
    signal?.throwIfAborted();
    try {
      // ACT: 每集开始重新标记生成阶段，避免上一集 assembling 状态覆盖下一集的实际执行状态。
      await onStage("generating");
      const episodeKey = String(episode.number);
      const episodeProgress = progress.episodes[episodeKey] ?? { shots: {} };
      progress.episodes[episodeKey] = episodeProgress;
      const orderedShots = [...episode.shots].sort((left, right) => left.number - right.number);

      // ACT: Agent/longDramaWorkflow 提供 videoTasks 时以它的分组为准；否则才使用插件兜底分组，绝不改写 Agent 提供的提示词。
      const shotGroups: ShotGroup[] = authoredEpisodeGroups(plan, episode.number, orderedShots)
        ?? existingEpisodeGroups(plan, orderedShots, progress, episodeProgress, config.shotsPerVideoTask, durationLimits);
      const groupPaths = new Map<string, string>();
      const episodeToken = String(episode.number).padStart(2, "0");
      const episodeDir = pathJoin(job.directory, "07-成片", episodeToken);
      const useLongVideo = config.videoExecution === "longVideo";
      if (useLongVideo) {
        const input = episodeLongVideoInput(plan, episode, orderedShots, episodeProgress, progress, config);
        const longVideoKey = createHash("sha256").update(JSON.stringify(input)).digest("hex").slice(0, 32);
        if (episodeProgress.longVideoKey !== longVideoKey || !episodeProgress.basePath || !await exists(context, episodeProgress.basePath)) {
          const generated = await generateEpisodeLongVideo(context, input, signal);
          episodeProgress.basePath = await applyDialogueAudio(episodeToken, episode, orderedShots, episodeDir, generated.outputPath, longVideoSegmentDurations(generated.job));
          episodeProgress.longVideoKey = longVideoKey;
          delete episodeProgress.videos;
          delete episodeProgress.upscaledPath;
          delete episodeProgress.finalPath;
          delete episodeProgress.postprocessVersion;
          await saveProgress(context, job.directory, progress);
        }
      } else {
        const groupFailures = await mapConcurrent(shotGroups, config.concurrency, async group => {
          const existing = episodeProgress.videos?.[group.key];
          if (existing && await exists(context, existing)) { groupPaths.set(group.key, existing); return; }
          const references = videoGroupReferencePaths(plan, episode.number, group, progress, referenceLimits);
          const instruction = groupVideoInstruction(plan, episode.number, group);
          const rangeLabel = group.key.replace("-", "To");
          await writeText(context, pathJoin(job.directory, `06-提示词/视频/Episode${String(episode.number).padStart(2, "0")}/Group${rangeLabel.padStart(7, "0")}.txt`), instruction.prompt);
          const totalDuration = groupDuration(group.shots);
          const generated = await generateVideo(context, config, video, instruction.prompt, instruction.negativePrompt,
            undefined, undefined, references.images,
            pathJoin(job.directory, `07-成片/${String(episode.number).padStart(2, "0")}/shots`), totalDuration, videoSeed, signal, nextInstance(), mediaTask(`episodes:${episode.number}:groups:${group.key}:video:groupv${videoGroupVersion}`),
            references.videos, references.audios);
          episodeProgress.videos ??= {};
          episodeProgress.videos[group.key] = generated;
          groupPaths.set(group.key, generated);
          await saveProgress(context, job.directory, progress);
        }, signal);
        if (groupFailures.length) {
          episodeFailures.push(...groupFailures.map(item => ({
            ...item,
            label: `第${episode.number}集 ${shotGroups[item.index]?.key ?? `视频组${item.index + 1}`}`,
          })));
          continue;
        }
      }
      await onStage("assembling");
      const basePath = pathJoin(episodeDir, `Episode${episodeToken}.base.mp4`);
      const upscaledPath = pathJoin(episodeDir, `Episode${episodeToken}.rtx1080.mp4`);
      const finalPath = pathJoin(episodeDir, `Episode${episodeToken}.mp4`);
      const srtPath = pathJoin(episodeDir, `Episode${episodeToken}.srt`);
      const stalePostprocess = episodeProgress.postprocessVersion !== postprocessVersion;
      const currentBasePath = episodeProgress.basePath ?? basePath;
      if (!useLongVideo && (stalePostprocess || !episodeProgress.basePath || !await exists(context, currentBasePath))) {
        await context.files.remove(await context.resolvePath(basePath, true)).catch(() => {});
        const clips: EpisodeClip[] = shotGroups.map(group => {
          const path = groupPaths.get(group.key);
          if (!path) throw new Error(`第 ${episode.number} 集缺少 ${group.key} 视频片段`);
          return { path, shotNumbers: group.shots.map(shot => shot.number) };
        });
        await renderEpisodeBase(context, config, episode, clips, basePath, signal);
        episodeProgress.basePath = await applyDialogueAudio(episodeToken, episode, orderedShots, episodeDir, basePath);
        delete episodeProgress.upscaledPath;
        delete episodeProgress.finalPath;
        delete episodeProgress.postprocessVersion;
        await saveProgress(context, job.directory, progress);
      }
      await writeEpisodeSrt(context, config, episode, srtPath, undefined, shotGroups.map(group => group.key));
      if (stalePostprocess || !episodeProgress.upscaledPath || !await exists(context, upscaledPath)) {
        const generated = await upscaleVideoWithRtxVsr(context, config, rtxUpscaler, episodeProgress.basePath ?? basePath,
          pathJoin(episodeDir, "rtx"), signal, nextInstance(), mediaTask(`episodes:${episode.number}:rtxVsr`));
        const generatedAbsolute = await context.resolvePath(generated, true);
        const upscaledAbsolute = await context.resolvePath(upscaledPath);
        await context.files.remove(upscaledAbsolute).catch(() => {});
        await context.files.rename(generatedAbsolute, upscaledAbsolute);
        const upscaledMedia = await probeMedia(context, upscaledAbsolute, signal);
        if (upscaledMedia.width !== deliveryWidth || upscaledMedia.height !== deliveryHeight) {
          throw new Error(`RTX VSR 输出分辨率不正确：期望 ${deliveryWidth}×${deliveryHeight}，实际 ${upscaledMedia.width}×${upscaledMedia.height}`);
        }
        episodeProgress.upscaledPath = upscaledPath;
        delete episodeProgress.finalPath;
        delete episodeProgress.postprocessVersion;
        await saveProgress(context, job.directory, progress);
      }
      if (stalePostprocess || !episodeProgress.finalPath || !await exists(context, finalPath)) {
        await context.files.remove(await context.resolvePath(finalPath, true)).catch(() => {});
        await burnEpisodeSubtitles(context, config, episodeProgress.upscaledPath ?? upscaledPath, srtPath, finalPath, signal);
      }
      const releasePath = pathJoin(job.directory, "09-发行/剧集", `Episode${episodeToken}.mp4`);
      await context.files.remove(await context.resolvePath(releasePath, true)).catch(() => {});
      await context.files.copyFile(await context.resolvePath(finalPath, true), await context.resolvePath(releasePath));
      episodeProgress.finalPath = finalPath;
      episodeProgress.srtPath = srtPath;
      episodeProgress.postprocessVersion = postprocessVersion;
      await onEpisodeComplete?.();
      await saveProgress(context, job.directory, progress);
    } catch (error) {
      if (signal?.aborted || isFatalMediaError(error)) throw error;
      episodeFailures.push({ index: plan.episodes.indexOf(episode), error, label: `第${episode.number}集` });
    }
  }
  if (episodeFailures.length) throw concurrentFailure("视频生产", episodeFailures);

  await onStage("packaging");
  if (progress.coverVersion !== coverVersion || !progress.coverPath || !await exists(context, progress.coverPath)) {
    const firstEpisode = plan.episodes.map(episode => progress.episodes[String(episode.number)]).find(Boolean);
    const frameSource = firstEpisode?.upscaledPath ?? firstEpisode?.basePath;
    if (frameSource && await exists(context, frameSource)) {
      progress.coverPath = await extractVideoFrame(context, frameSource, pathJoin(job.directory, "09-发行/封面/_raw", `cover-frame-${crypto.randomUUID()}.jpg`), 0.12, signal);
    } else {
      const cleanPrompt = [plan.stylePrompt, plan.coverPrompt?.replace(/\b(?:9\s*:\s*16\s+vertical\s+cover|cover|title|t[ií]tulo|portada)\b/gi, "cinematic vertical scene")]
        .filter(Boolean).join("\n") + "\nVertical cinematic character scene. Absolutely no text, no letters, no words, no numbers, no title, no subtitle, no caption, no logo, no watermark, no UI, no border.";
      progress.coverPath = await generateImage(context, textToImage, cleanPrompt, pathJoin(job.directory, "09-发行/封面/_raw"), [],
        "text, letters, words, numbers, title, subtitle, caption, logo, watermark, UI, typography, border, frame", signal, nextInstance(), mediaTask("cover"), portraitCoverAspect);
    }
    progress.coverVersion = coverVersion;
    await saveProgress(context, job.directory, progress);
  }
  const coverPath = pathJoin(job.directory, "09-发行/封面/cover.jpg");
  if (progress.coverVersion !== coverVersion || !await exists(context, coverPath)) await renderCover(context, config, progress.coverPath, plan.coverTitle, coverPath, signal);
  return { progress, coverPath };
}
