import { createHash } from "node:crypto";
import { dirname } from "node:path";
import { writeAtomic } from "@solodrama/file";
import type { MediaGenerationRequest, MediaModel, MediaReference, ToolContext } from "@solodrama/tools-scaffold/runtime";
import type { BatchConfig, DramaPlan, DramaJob } from "./types";
import { burnEpisodeSubtitles, extractVideoFrame, probeMedia, renderCover, renderEpisodeBase, writeEpisodeSrt, type EpisodeClip } from "./render";
import { buildH3VideoPrompt } from "./videoPrompt";

type ModelType = "image" | "video" | "audio";

export type DramaProgress = {
  version: 1;
  characters: Record<string, { basePath?: string; sheetPath?: string }>;
  locations: Record<string, string>;
  props: Record<string, string>;
  episodes: Record<string, { shots: Record<string, string>; videos?: Record<string, string>; basePath?: string; upscaledPath?: string; finalPath?: string; srtPath?: string; postprocessVersion?: number }>;
  tasks?: Record<string, { taskId: string }>;
  videoSeed?: number;
  coverPath?: string;
  coverVersion?: number;
  referenceVersion?: number;
  videoGroupVersion?: number;
};

type MediaRunState = { key: string; progress: DramaProgress; save: () => Promise<void> };

const progressName = ".solodrama/tiktokDramaCenter/progress.json";
const referenceVersion = 4;
const referenceLongEdge = 2048;
const referenceUpscalerResolution = 2160;
const videoGroupVersion = 2;
const minVideoTaskSeconds = 5;
const maxVideoTaskSeconds = 8;
const maxGroupedShots = 5;
const maxVideoReferences = 5;
type ImageAspectPreset = { ratio: "1:1" | "16:9" | "9:16" | "3:2"; size: string; label: string };
const squareAssetAspect: ImageAspectPreset = { ratio: "1:1", size: "2048x2048", label: "1:1 (Square)" };
const widescreenAssetAspect: ImageAspectPreset = { ratio: "16:9", size: "2048x1152", label: "16:9 (Widescreen)" };
const characterSheetAspect: ImageAspectPreset = { ratio: "3:2", size: "2112x1408", label: "3:2 (Character Turnaround Sheet)" };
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

export async function resolveMediaModel(context: ToolContext, key: string, type: ModelType) {
  if (!context.media) throw new Error("当前宿主不支持媒体模型调用");
  const models = (await context.media.listModels()).filter(model => model.type === type);
  const [providerId, explicitModelId] = key.includes("::") ? key.split("::", 2) : ["", key];
  const model = explicitModelId
    ? models.find(item => (!providerId || item.providerId === providerId) && (item.modelId === explicitModelId || item.label === explicitModelId))
    : undefined;
  if (!model) throw new Error(`找不到可用的${type === "image" ? "图片" : type === "video" ? "视频" : "音频"}工作流：${key}`);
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
    images: images.length ? images : undefined, other: { aspectRatioLabel: aspect.label, megapixels: 16, ...(negativePrompt ? { negativePrompt } : {}), ...(instanceId ? { instanceId } : {}) } };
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

async function generateVideo(context: ToolContext, config: BatchConfig, model: MediaModel, prompt: string, negativePrompt: string, firstFrame: string | undefined, lastFrame: string | undefined, referenceImages: string[], outputDirectory: string, duration: number, seed: number, signal?: AbortSignal, instanceId?: string, task?: MediaRunState) {
  if (!context.media) throw new Error("当前宿主不支持媒体模型调用");
  const images = await Promise.all(referenceImages.map(path => imageReference(context, path)));
  const first = firstFrame ? await imageReference(context, firstFrame) : undefined;
  const last = lastFrame ? await imageReference(context, lastFrame) : undefined;
  const request: MediaGenerationRequest = { providerId: model.providerId, modelId: model.modelId, prompt, outputDirectory,
    ratio: config.videoRatio, duration, ...(config.videoResolution ? { resolution: config.videoResolution } : {}),
    ...(images.length ? { images } : {}), ...(first ? { firstFrame: first } : {}), ...(last ? { lastFrame: last } : {}),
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

function characterPrompt(plan: DramaPlan, key: string, sheet = false) {
  const character = plan.characters.find(item => item.key === key);
  if (!character) throw new Error(`镜头引用了不存在的角色：${key}`);
  const baseComposition = "角色基础形象严格构图：画面中只出现这一名角色，单张完整画面，单人正面或轻微3/4角度，头部到脚部完整入镜，身体比例自然，双手自然下垂，中性表情，浅灰纯色摄影棚背景。禁止四视图、禁止多视图、禁止2×2、禁止上下两排、禁止拼贴、禁止分屏、禁止重复人物、禁止文字和标注。";
  const sheetComposition = "角色四视图参考板严格构图：单张画面内恰好四个等宽竖直面板从左到右横向排列，禁止2×2、禁止上下两排、禁止拼贴画。左一为头部到锁骨的脸部特写；左二为正面全身站立；左三为右侧90°全身侧面；左四为背面全身。四个面板保持同一角色身份、年龄、脸型、发型、体型、服装、配色和配饰完全一致，全身视图头顶到脚部完整入镜，双手自然下垂，中性表情，浅灰纯色摄影棚背景，无遮挡、无文字、无标注、无水印、无其他人物。";
  return [plan.stylePrompt, character.basePrompt, sheet ? sheetComposition : baseComposition].filter(Boolean).join("\n");
}

function locationPrompt(plan: DramaPlan, key: string | undefined) {
  if (!key) return "";
  const location = plan.locations.find(item => item.key === key);
  if (!location) throw new Error(`镜头引用了不存在的场景：${key}`);
  return [plan.stylePrompt, location.prompt].filter(Boolean).join("\n");
}

function propPrompt(plan: DramaPlan, key: string) {
  const prop = plan.props.find(item => item.key === key);
  if (!prop) throw new Error(`镜头引用了不存在的道具：${key}`);
  return [plan.stylePrompt, prop.prompt].filter(Boolean).join("\n");
}

async function mapConcurrent<T>(items: T[], limit: number, action: (item: T, index: number) => Promise<void>, signal?: AbortSignal) {
  let next = 0;
  let failure: unknown;
  async function worker() {
    while (true) {
      if (failure) return;
      signal?.throwIfAborted();
      const index = next++;
      if (index >= items.length) return;
      try { await action(items[index]!, index); }
      catch (error) { failure ??= error; return; }
    }
  }
  await Promise.all(Array.from({ length: Math.min(Math.max(1, limit), items.length) }, worker));
  if (failure) throw failure;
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
    const existing = task ? task.progress.tasks?.[task.key] : undefined;
    if (existing) {
      try {
        return await context.media.waitTask(existing.taskId, signal);
      } catch (error) {
        if (signal?.aborted) throw error;
        const mediaError = error as { notSubmitted?: boolean; cancelled?: boolean } | null;
        const message = error instanceof Error ? error.message : String(error);
        const outOfMemory = /out.?of.?memory|allocation on device/i.test(message);
        if (task && (mediaError?.notSubmitted === true || mediaError?.cancelled === true || outOfMemory)) {
          // ACT: 预提交失败、明确取消和 OOM 都是已知失败终态，可以换新 taskId；OOM 后由 ComfyUI 卸模型，短暂等待再提交短任务。
          delete task.progress.tasks![task.key];
          await task.save();
          if (outOfMemory) await Bun.sleep(5000);
        } else {
          const label = task?.key ?? mediaType;
          throw new Error(`${label} taskId=${existing.taskId}：${message}`, { cause: error });
        }
      }
    }
    const handle = await context.media.startTask(mediaType, request);
    if (task) {
      task.progress.tasks ??= {};
      task.progress.tasks[task.key] = { taskId: handle.taskId };
      await task.save();
    }
    return await context.media.waitTask(handle.taskId, signal);
  }
  if (mediaType === "image") return context.media.generateImage(request, signal);
  if (mediaType === "video") return context.media.generateVideo(request, signal);
  return context.media.generateAudio(request, signal);
}

type VideoReferenceInfo = { key: string; label: string; path: string; role: "character" | "scene" | "prop" };
type ShotGroup = { key: string; shots: DramaPlan["episodes"][number]["shots"]; duration: number };
type ShotGroupPlan = { groups: number; penalty: number; next: number };

function videoReferenceCandidates(plan: DramaPlan, shots: DramaPlan["episodes"][number]["shots"], progress: DramaProgress) {
  const references: VideoReferenceInfo[] = [];
  for (const shot of shots) {
    if (shot.locationKey && progress.locations[shot.locationKey]) references.push({
      key: shot.locationKey, label: plan.locations.find(item => item.key === shot.locationKey)?.name || shot.locationKey,
      path: progress.locations[shot.locationKey]!, role: "scene",
    });
    for (const key of shot.characterKeys) {
      const path = progress.characters[key]?.basePath;
      if (path) references.push({ key, label: plan.characters.find(item => item.key === key)?.name || key, path, role: "character" });
    }
    for (const key of shot.propKeys) {
      const path = progress.props[key];
      if (path) references.push({ key, label: plan.props.find(item => item.key === key)?.name || key, path, role: "prop" });
    }
  }
  return [...new Map(references.map(reference => [`${reference.role}:${reference.key}`, reference])).values()];
}

function videoReferencesForShots(plan: DramaPlan, shots: DramaPlan["episodes"][number]["shots"], progress: DramaProgress) {
  // ACT: 单镜或组合镜头超过 6 个参考实体时，按镜头顺序保留场景、角色、道具，避免整集分组失败并触发错误重置。
  return videoReferenceCandidates(plan, shots, progress).slice(0, maxVideoReferences);
}

function shotGroupPenalty(shotCount: number, preferredShots: number) {
  const preferred = Math.max(2, Math.min(preferredShots, maxGroupedShots));
  if (shotCount === preferred) return 0;
  if (shotCount === 2 || shotCount === 3) return 1;
  return 2 + Math.max(0, shotCount - 4);
}

function existingEpisodeGroups(plan: DramaPlan, shots: DramaPlan["episodes"][number]["shots"], progress: DramaProgress, episodeProgress: DramaProgress["episodes"][string], preferredShots: number) {
  const entries = Object.keys(episodeProgress.videos ?? {}).flatMap(key => {
    const match = /^(\d+)-(\d+)$/.exec(key);
    return match ? [{ key, start: Number(match[1]), end: Number(match[2]) }] : [];
  }).sort((left, right) => left.start - right.start);
  if (!entries.length) return groupEpisodeShots(plan, shots, progress, preferredShots);

  const indexByNumber = new Map(shots.map((shot, index) => [shot.number, index]));
  const groups: ShotGroup[] = [];
  let offset = 0;
  for (const entry of entries) {
    const start = indexByNumber.get(entry.start);
    const end = indexByNumber.get(entry.end);
    if (start === undefined || end === undefined || start < offset || end < start) return groupEpisodeShots(plan, shots, progress, preferredShots);
    if (start > offset) groups.push(...groupEpisodeShots(plan, shots.slice(offset, start), progress, preferredShots));
    const groupShots = shots.slice(start, end + 1);
    const duration = groupShots.reduce((sum, shot) => sum + shot.duration, 0);
    if (groupShots.length > maxGroupedShots || duration < minVideoTaskSeconds) return groupEpisodeShots(plan, shots, progress, preferredShots);
    groups.push({ key: entry.key, shots: groupShots, duration });
    offset = end + 1;
  }
  if (offset < shots.length) groups.push(...groupEpisodeShots(plan, shots.slice(offset), progress, preferredShots));
  return groups;
}

function groupEpisodeShots(plan: DramaPlan, shots: DramaPlan["episodes"][number]["shots"], progress: DramaProgress, preferredShots: number) {
  const memo = new Map<number, ShotGroupPlan | null>();
  const solve = (start: number): ShotGroupPlan | null => {
    if (start === shots.length) return { groups: 0, penalty: 0, next: shots.length };
    const cached = memo.get(start);
    if (cached !== undefined) return cached;
    let best: ShotGroupPlan | null = null;
    let totalDuration = 0;
    for (let end = start; end < shots.length && end - start < maxGroupedShots; end += 1) {
      totalDuration += shots[end]!.duration;
      if (totalDuration > maxVideoTaskSeconds) break;
      if (totalDuration < minVideoTaskSeconds) continue;
      if (videoReferencesForShots(plan, shots.slice(start, end + 1), progress).length > maxVideoReferences) break;
      const rest = solve(end + 1);
      if (!rest) continue;
      const candidate = {
        groups: rest.groups + 1,
        penalty: rest.penalty + shotGroupPenalty(end - start + 1, preferredShots),
        next: end + 1,
      };
      if (!best || candidate.penalty < best.penalty || (candidate.penalty === best.penalty && candidate.groups < best.groups)) best = candidate;
    }
    memo.set(start, best);
    return best;
  };

  const reachable = new Set<number>([0]);
  for (let start = 0; start < shots.length; start++) {
    if (!reachable.has(start)) continue;
    let totalDuration = 0;
    let hasCandidate = false;
    for (let end = start; end < shots.length && end - start < maxGroupedShots; end += 1) {
      totalDuration += shots[end]!.duration;
      if (totalDuration > maxVideoTaskSeconds) break;
      if (totalDuration < minVideoTaskSeconds) continue;
      hasCandidate = true;
      reachable.add(end + 1);
    }
    if (!hasCandidate) throw new Error(`无法从第 ${shots[start]!.number} 镜开始组成 5-12 秒视频任务；请检查该镜及其相邻镜头的时长`);
  }

  const groups: ShotGroup[] = [];
  let offset = 0;
  while (offset < shots.length) {
    const plan = solve(offset);
    if (!plan) throw new Error(`第 ${shots[offset]!.number} 镜附近无法形成完整的 5-12 秒相邻镜头分组；请检查镜头时长`);
    const groupShots = shots.slice(offset, plan.next);
    const duration = groupShots.reduce((sum, shot) => sum + shot.duration, 0);
    const start = groupShots[0]!.number;
    const end = groupShots.at(-1)!.number;
    groups.push({ key: `${start}-${end}`, shots: groupShots, duration });
    offset = plan.next;
  }
  return groups;
}
export async function generateDramaMedia(context: ToolContext, job: DramaJob, plan: DramaPlan, config: BatchConfig, onStage: (stage: DramaJob["status"]) => Promise<void>, signal?: AbortSignal, onEpisodeComplete?: () => Promise<void>) {
  if (!context.media) throw new Error("当前宿主不支持媒体模型调用");
  const textToImage = await resolveMediaModel(context, config.textToImageModel, "image");
  const imageEdit = await resolveMediaModel(context, config.imageEditModel, "image");
  const referenceUpscaler = await resolveMediaModel(context, referenceUpscalerWorkflowKey, "image");
  const video = await resolveMediaModel(context, config.videoModel, "video");
  const rtxUpscaler = await resolveMediaModel(context, rtxVsrWorkflowKey, "video");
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

  for (const character of plan.characters) {
    signal?.throwIfAborted();
    const entry = progress.characters[character.key] ?? {};
    if (!entry.basePath || !await is2KReference(context, entry.basePath, signal)) {
      entry.basePath = await generateImage(context, textToImage, characterPrompt(plan, character.key), pathJoin(job.directory, "04-资产/characters/base"), [], [character.negativePrompt, "no four-view sheet", "no 2x2 grid", "no split panels", "no collage", "no duplicated character"].filter(Boolean).join(", "), signal, nextInstance(), mediaTask(`characters:${character.key}:base`), squareAssetAspect, referenceUpscaler);
      progress.characters[character.key] = entry;
      await saveProgress(context, job.directory, progress);
    }
    if (!entry.sheetPath || !await is2KReference(context, entry.sheetPath, signal)) {
      entry.sheetPath = await generateImage(context, imageEdit, characterPrompt(plan, character.key, true), pathJoin(job.directory, "04-资产/characters/sheet"), [entry.basePath], [character.negativePrompt, "no 2x2 grid", "no two-row layout", "no collage", "no merged face patch", "no multi-view sheet as a single panel"].filter(Boolean).join(", "), signal, nextInstance(), mediaTask(`characters:${character.key}:sheet`), characterSheetAspect, referenceUpscaler);
      progress.characters[character.key] = entry;
      await saveProgress(context, job.directory, progress);
    }
  }

  await mapConcurrent(plan.locations, config.concurrency, async location => {
    if (progress.locations[location.key] && await is2KReference(context, progress.locations[location.key]!, signal)) return;
    progress.locations[location.key] = await generateImage(context, textToImage, locationPrompt(plan, location.key), pathJoin(job.directory, "04-资产/scenes"), [], location.negativePrompt, signal, nextInstance(), mediaTask(`locations:${location.key}`), widescreenAssetAspect, referenceUpscaler);
    await saveProgress(context, job.directory, progress);
  }, signal);

  await mapConcurrent(plan.props, config.concurrency, async prop => {
    if (progress.props[prop.key] && await is2KReference(context, progress.props[prop.key]!, signal)) return;
    progress.props[prop.key] = await generateImage(context, textToImage, propPrompt(plan, prop.key), pathJoin(job.directory, "04-资产/props"), [], prop.negativePrompt, signal, nextInstance(), mediaTask(`props:${prop.key}`), squareAssetAspect, referenceUpscaler);
    await saveProgress(context, job.directory, progress);
  }, signal);

  for (const episode of plan.episodes) {
    signal?.throwIfAborted();
    // ACT: 每集开始重新标记生成阶段，避免上一集 assembling 状态覆盖下一集的实际执行状态。
    await onStage("generating");
    const episodeKey = String(episode.number);
    const episodeProgress = progress.episodes[episodeKey] ?? { shots: {} };
    progress.episodes[episodeKey] = episodeProgress;
    const orderedShots = [...episode.shots].sort((left, right) => left.number - right.number);

    // ACT: imageReferences 直接消费 2K 角色/场景/道具多参，不生成分镜图、首帧图或首尾帧图。
    // ACT: 已有完整视频分组优先复用，避免参考图上限或分组算法调整后重新生成已完成剧集。
    const shotGroups: ShotGroup[] = existingEpisodeGroups(plan, orderedShots, progress, episodeProgress, config.shotsPerVideoTask);
    const groupPaths = new Map<string, string>();
    await mapConcurrent(shotGroups, config.concurrency, async group => {
      const existing = episodeProgress.videos?.[group.key];
      if (existing && await exists(context, existing)) { groupPaths.set(group.key, existing); return; }
      const uniqueVideoReferences = videoReferencesForShots(plan, group.shots, progress);
      const videoReferences = uniqueVideoReferences.map(reference => reference.path);
      const videoPrompt = buildH3VideoPrompt({ plan, episode, shots: group.shots, language: config.language, references: uniqueVideoReferences });
      const rangeLabel = group.key.replace("-", "To");
      await writeText(context, pathJoin(job.directory, `06-提示词/视频/Episode${String(episode.number).padStart(2, "0")}/Group${rangeLabel.padStart(7, "0")}.txt`), videoPrompt);
      const totalDuration = group.shots.reduce((sum, shot) => sum + shot.duration, 0);
      const negativePrompt = [...new Set([...group.shots.map(shot => shot.negativePrompt.trim()).filter(Boolean), "no multi-view character sheet", "no contact-sheet grid", "no split panels", "no face patch", "no rectangular blur overlay", "no duplicated face"])].join("\n");
      const generated = await generateVideo(context, config, video, videoPrompt, negativePrompt,
        undefined, undefined, videoReferences,
        pathJoin(job.directory, `07-成片/${String(episode.number).padStart(2, "0")}/shots`), totalDuration, videoSeed, signal, nextInstance(), mediaTask(`episodes:${episode.number}:groups:${group.key}:video:groupv${videoGroupVersion}`));
      episodeProgress.videos ??= {};
      episodeProgress.videos[group.key] = generated;
      groupPaths.set(group.key, generated);
      await saveProgress(context, job.directory, progress);
    }, signal);
    await onStage("assembling");
    const episodeToken = String(episode.number).padStart(2, "0");
    const episodeDir = pathJoin(job.directory, "07-成片", episodeToken);
    const basePath = pathJoin(episodeDir, `Episode${episodeToken}.base.mp4`);
    const upscaledPath = pathJoin(episodeDir, `Episode${episodeToken}.rtx1080.mp4`);
    const finalPath = pathJoin(episodeDir, `Episode${episodeToken}.mp4`);
    const srtPath = pathJoin(episodeDir, `Episode${episodeToken}.srt`);
    const stalePostprocess = episodeProgress.postprocessVersion !== postprocessVersion;
    if (stalePostprocess || !episodeProgress.basePath || !await exists(context, basePath)) {
      await context.files.remove(await context.resolvePath(basePath, true)).catch(() => {});
      const clips: EpisodeClip[] = shotGroups.map(group => {
        const path = groupPaths.get(group.key);
        if (!path) throw new Error(`第 ${episode.number} 集缺少 ${group.key} 视频片段`);
        return { path, shotNumbers: group.shots.map(shot => shot.number) };
      });
      await renderEpisodeBase(context, config, episode, clips, basePath, signal);
      episodeProgress.basePath = basePath;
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
  }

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
