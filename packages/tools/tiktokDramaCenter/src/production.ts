import { dirname } from "node:path";
import { writeAtomic } from "@solodrama/file";
import type { MediaGenerationRequest, MediaModel, MediaReference, ToolContext } from "@solodrama/tools-scaffold/runtime";
import type { BatchConfig, DramaPlan, DramaJob } from "./types";
import { renderCover, renderEpisode } from "./render";

type ModelType = "image" | "video" | "audio";

export type DramaProgress = {
  version: 1;
  characters: Record<string, { basePath?: string; sheetPath?: string }>;
  locations: Record<string, string>;
  props: Record<string, string>;
  episodes: Record<string, { shots: Record<string, string>; videos?: Record<string, string>; finalPath?: string; srtPath?: string }>;
  tasks?: Record<string, { taskId: string }>;
  coverPath?: string;
};

type MediaRunState = { key: string; progress: DramaProgress; save: () => Promise<void> };

const progressName = ".solodrama/tiktokDramaCenter/progress.json";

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

async function generateImage(context: ToolContext, model: MediaModel, prompt: string, outputDirectory: string, references: string[], negativePrompt = "", signal?: AbortSignal, instanceId?: string, task?: MediaRunState) {
  if (!context.media) throw new Error("当前宿主不支持媒体模型调用");
  const images = await Promise.all(references.map(path => imageReference(context, path)));
  const request: MediaGenerationRequest = { providerId: model.providerId, modelId: model.modelId, prompt, outputDirectory,
    images: images.length ? images : undefined, other: { ...(negativePrompt ? { negativePrompt } : {}), ...(instanceId ? { instanceId } : {}) } };
  const files = await runMediaTask(context, "image", request, task, signal);
  const image = files.find(item => item.mediaType === "image");
  if (!image) throw new Error("图片工作流没有返回图片结果");
  return image.path.replaceAll("\\", "/");
}

async function generateVideo(context: ToolContext, config: BatchConfig, model: MediaModel, prompt: string, negativePrompt: string, firstFrame: string | undefined, lastFrame: string | undefined, referenceImages: string[], outputDirectory: string, signal?: AbortSignal, instanceId?: string, task?: MediaRunState) {
  if (!context.media) throw new Error("当前宿主不支持媒体模型调用");
  const images = await Promise.all(referenceImages.map(path => imageReference(context, path)));
  const first = firstFrame ? await imageReference(context, firstFrame) : undefined;
  const last = lastFrame ? await imageReference(context, lastFrame) : undefined;
  const request: MediaGenerationRequest = { providerId: model.providerId, modelId: model.modelId, prompt, outputDirectory,
    ratio: config.videoRatio, duration: config.videoDuration, ...(config.videoResolution ? { resolution: config.videoResolution } : {}),
    ...(images.length ? { images } : {}), ...(first ? { firstFrame: first } : {}), ...(last ? { lastFrame: last } : {}),
    other: { ...(negativePrompt ? { negativePrompt } : {}), ...(instanceId ? { instanceId } : {}) } };
  const files = await runMediaTask(context, "video", request, task, signal);
  const video = files.find(item => item.mediaType === "video");
  if (!video) throw new Error("视频工作流没有返回视频结果");
  return video.path.replaceAll("\\", "/");
}

function characterPrompt(plan: DramaPlan, key: string, sheet = false) {
  const character = plan.characters.find(item => item.key === key);
  if (!character) throw new Error(`镜头引用了不存在的角色：${key}`);
  return [plan.stylePrompt, character.basePrompt, sheet ? character.sheetPrompt || "角色标准四视图，面部特写、正面全身、侧面全身、背面全身，统一角色一致性，横向四格排列" : ""].filter(Boolean).join("\n");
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

async function loadProgress(context: ToolContext, directory: string): Promise<DramaProgress> {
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

async function runMediaTask(context: ToolContext, mediaType: "image" | "video" | "audio", request: MediaGenerationRequest, task: MediaRunState | undefined, signal?: AbortSignal) {
  if (!context.media) throw new Error("当前宿主不支持媒体模型调用");
  if (context.media.startTask && context.media.waitTask) {
    const existing = task ? task.progress.tasks?.[task.key] : undefined;
    if (existing) {
      try {
        return await context.media.waitTask(existing.taskId, signal);
      } catch (error) {
        if (signal?.aborted) throw error;
        if (task) {
          delete task.progress.tasks![task.key];
          await task.save();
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

export async function generateDramaMedia(context: ToolContext, job: DramaJob, plan: DramaPlan, config: BatchConfig, onStage: (stage: DramaJob["status"]) => Promise<void>, signal?: AbortSignal) {
  if (!context.media) throw new Error("当前宿主不支持媒体模型调用");
  const textToImage = await resolveMediaModel(context, config.textToImageModel, "image");
  const imageEdit = await resolveMediaModel(context, config.imageEditModel, "image");
  const video = await resolveMediaModel(context, config.videoModel, "video");
  let dispatchIndex = 0;
  const nextInstance = () => config.instanceIds.length ? config.instanceIds[dispatchIndex++ % config.instanceIds.length] : undefined;
  const progress = await loadProgress(context, job.directory);
  const save = () => saveProgress(context, job.directory, progress);
  const mediaTask = (key: string): MediaRunState => ({ key, progress, save });
  await ensureDramaStructure(context, job.directory);
  await onStage("generating");

  for (const character of plan.characters) {
    signal?.throwIfAborted();
    const entry = progress.characters[character.key] ?? {};
    if (!entry.basePath || !await exists(context, entry.basePath)) {
      entry.basePath = await generateImage(context, textToImage, characterPrompt(plan, character.key), pathJoin(job.directory, "04-资产/characters/base"), [], character.negativePrompt, signal, nextInstance(), mediaTask(`characters:${character.key}:base`));
      progress.characters[character.key] = entry;
      await saveProgress(context, job.directory, progress);
    }
    if (!entry.sheetPath || !await exists(context, entry.sheetPath)) {
      entry.sheetPath = await generateImage(context, imageEdit, characterPrompt(plan, character.key, true), pathJoin(job.directory, "04-资产/characters/sheet"), [entry.basePath], character.negativePrompt, signal, nextInstance(), mediaTask(`characters:${character.key}:sheet`));
      progress.characters[character.key] = entry;
      await saveProgress(context, job.directory, progress);
    }
  }

  await mapConcurrent(plan.locations, config.concurrency, async location => {
    if (progress.locations[location.key] && await exists(context, progress.locations[location.key]!)) return;
    progress.locations[location.key] = await generateImage(context, textToImage, locationPrompt(plan, location.key), pathJoin(job.directory, "04-资产/scenes"), [], location.negativePrompt, signal, nextInstance(), mediaTask(`locations:${location.key}`));
    await saveProgress(context, job.directory, progress);
  }, signal);

  await mapConcurrent(plan.props, config.concurrency, async prop => {
    if (progress.props[prop.key] && await exists(context, progress.props[prop.key]!)) return;
    progress.props[prop.key] = await generateImage(context, textToImage, propPrompt(plan, prop.key), pathJoin(job.directory, "04-资产/props"), [], prop.negativePrompt, signal, nextInstance(), mediaTask(`props:${prop.key}`));
    await saveProgress(context, job.directory, progress);
  }, signal);

  for (const episode of plan.episodes) {
    signal?.throwIfAborted();
    const episodeKey = String(episode.number);
    const episodeProgress = progress.episodes[episodeKey] ?? { shots: {} };
    progress.episodes[episodeKey] = episodeProgress;
    const orderedShots = [...episode.shots].sort((left, right) => left.number - right.number);
    const imagePaths = new Map<number, string>();

    await mapConcurrent(orderedShots, config.concurrency, async shot => {
      const existing = episodeProgress.shots[String(shot.number)];
      if (existing && await exists(context, existing)) { imagePaths.set(shot.number, existing); return; }
      const refs = [
        ...shot.characterKeys.flatMap(key => progress.characters[key]?.sheetPath ? [progress.characters[key]!.sheetPath!] : []),
        ...(shot.locationKey && progress.locations[shot.locationKey] ? [progress.locations[shot.locationKey]!] : []),
        ...shot.propKeys.flatMap(key => progress.props[key] ? [progress.props[key]!] : []),
      ];
      const prompt = [plan.stylePrompt, shot.prompt, shot.camera, shot.action].filter(Boolean).join("\n");
      const outputDirectory = pathJoin(job.directory, `05-分镜/${String(episode.number).padStart(2, "0")}`);
      const generated = refs.length
        ? await generateImage(context, imageEdit, prompt, outputDirectory, refs, shot.negativePrompt, signal, nextInstance())
        : await generateImage(context, textToImage, prompt, outputDirectory, [], shot.negativePrompt, signal, nextInstance());
      episodeProgress.shots[String(shot.number)] = generated;
      imagePaths.set(shot.number, generated);
      await saveProgress(context, job.directory, progress);
    }, signal);

    const videoPaths = new Map<number, string>();
    await mapConcurrent(orderedShots, config.concurrency, async shot => {
      const existing = episodeProgress.videos?.[String(shot.number)];
      if (existing && await exists(context, existing)) { videoPaths.set(shot.number, existing); return; }
      const currentIndex = orderedShots.findIndex(item => item.number === shot.number);
      const next = orderedShots[currentIndex + 1];
      const firstFrame = imagePaths.get(shot.number) ?? episodeProgress.shots[String(shot.number)];
      if (!firstFrame) throw new Error(`镜头 ${shot.number} 缺少首帧图`);
      const lastFrame = config.videoMode === "firstLastFrame" && next ? imagePaths.get(next.number) ?? episodeProgress.shots[String(next.number)] : undefined;
      const referenceImages = shot.characterKeys.flatMap(key => progress.characters[key]?.sheetPath ? [progress.characters[key]!.sheetPath!] : []);
      const prompt = [plan.stylePrompt, shot.prompt, shot.action, shot.dialogue ? `${config.language === "es" ? "Diálogo" : "Dialogue"}: ${shot.dialogue}` : ""].filter(Boolean).join("\n");
      const generated = await generateVideo(context, config, video, prompt, shot.negativePrompt,
        config.videoMode === "text" ? undefined : firstFrame, lastFrame,
        config.videoMode === "imageReferences" ? [...new Set([firstFrame, ...referenceImages])] : [],
        pathJoin(job.directory, `07-成片/${String(episode.number).padStart(2, "0")}/shots`), signal, nextInstance(), mediaTask(`episodes:${episode.number}:shots:${shot.number}:video`));
      episodeProgress.videos ??= {};
      episodeProgress.videos[String(shot.number)] = generated;
      videoPaths.set(shot.number, generated);
      await saveProgress(context, job.directory, progress);
    }, signal);

    await onStage("assembling");
    const episodeDir = pathJoin(job.directory, "07-成片", String(episode.number).padStart(2, "0"));
    const finalPath = pathJoin(episodeDir, `Episode${String(episode.number).padStart(2, "0")}.mp4`);
    const srtPath = pathJoin(episodeDir, `Episode${String(episode.number).padStart(2, "0")}.srt`);
    if (!await exists(context, finalPath)) await renderEpisode(context, config, episode, orderedShots.map(shot => videoPaths.get(shot.number)!), finalPath, srtPath, signal);
    const releasePath = pathJoin(job.directory, "09-发行/剧集", `Episode${String(episode.number).padStart(2, "0")}.mp4`);
    if (!await exists(context, releasePath)) await context.files.copyFile(await context.resolvePath(finalPath, true), await context.resolvePath(releasePath));
    episodeProgress.finalPath = finalPath;
    episodeProgress.srtPath = srtPath;
    await saveProgress(context, job.directory, progress);
  }

  await onStage("packaging");
  if (!progress.coverPath || !await exists(context, progress.coverPath)) {
    progress.coverPath = await generateImage(context, textToImage, [plan.stylePrompt, plan.coverPrompt, "竖屏短剧封面，无文字，无水印，留出下方标题安全区"].filter(Boolean).join("\n"), pathJoin(job.directory, "09-发行/封面/_raw"), [], "", signal, nextInstance(), mediaTask("cover"));
    await saveProgress(context, job.directory, progress);
  }
  const coverPath = pathJoin(job.directory, "09-发行/封面/cover.jpg");
  if (!await exists(context, coverPath)) await renderCover(context, config, progress.coverPath, plan.coverTitle, plan.coverSubtitle, coverPath, signal);
  return { progress, coverPath };
}
