import { dirname, extname, relative } from "node:path";
import { z } from "zod";
import type { ToolPlugin, ProductionGenerationRequest } from "@solodrama/tools-scaffold/runtime";
import { buildImagePromptPreset, resolveGenerationExecutionStatus, scriptUnderstandingSchema, type ProductionDocument, type ScriptUnderstanding } from "@solodrama/production";
import { projectDimension, readSoloDramaProject } from "@solodrama/tools-scaffold/project";
import { resolveMediaProviderId } from "@solodrama/tools-scaffold/mediaCompat";

const configSchema = z.object({
  width: z.number().int().min(240).max(7680).default(1080),
  height: z.number().int().min(240).max(7680).default(1920),
  fps: z.number().int().min(1).max(120).default(30),
  outputDirectory: z.string().default("09-发行/剧集"),
  bgmPath: z.string().default(""),
  bgmVolume: z.number().finite().min(0).max(2).default(0.18),
}).strict();
const renderSchema = z.strictObject({
  clips: z.array(z.string().trim().min(1)).min(1).max(500).describe("按播放顺序排列的工作区视频路径"),
  clipAudios: z.array(z.string().trim().min(1).nullable()).optional().describe("与 clips 一一对应的逐镜配音路径；无配音的位置填 null"),
  narrationPath: z.string().trim().min(1).optional().describe("可选整段旁白音频"),
  bgmPath: z.string().trim().min(1).optional().describe("可选背景音乐"),
  bgmVolume: z.number().finite().min(0).max(2).optional(),
  subtitlePath: z.string().trim().min(1).optional().describe("可选 SRT/ASS 字幕，设置后默认烧录"),
  burnSubtitles: z.boolean().optional(),
  coverPath: z.string().trim().min(1).optional(),
  coverSeconds: z.number().finite().min(0.01).max(10).optional(),
  audioMode: z.enum(["clip", "narration", "mix", "none"]).default("clip"),
  outputPath: z.string().trim().min(1).max(4096),
  width: z.number().int().min(240).max(7680).optional(),
  height: z.number().int().min(240).max(7680).optional(),
  fps: z.number().int().min(1).max(120).optional(),
  overwrite: z.boolean().default(false),
});
const roughCutSchema = z.strictObject({
  manifestPath: z.string().trim().min(1).max(4096),
  outputPath: z.string().trim().min(1).max(4096),
  width: z.number().int().min(240).max(7680).optional(),
  height: z.number().int().min(240).max(7680).optional(),
  fps: z.number().int().min(1).max(120).optional(),
  bgmPath: z.string().trim().min(1).optional(),
  bgmVolume: z.number().finite().min(0).max(2).optional(),
  subtitlePath: z.string().trim().min(1).optional(),
  burnSubtitles: z.boolean().optional(),
  coverPath: z.string().trim().min(1).optional(),
  coverSeconds: z.number().finite().min(0.01).max(10).optional(),
  audioMode: z.enum(["clip", "narration", "mix", "none"]).optional(),
  overwrite: z.boolean().default(false),
});
const inspectSchema = z.strictObject({
  directory: z.string().trim().min(1).default("."),
  depth: z.number().int().min(0).max(8).default(4),
});

const assetPromptSchema = z.strictObject({
  kind: z.literal("fourView").describe("角色标准四视图"),
  subjectName: z.string().trim().min(1).max(80),
  appearance: z.string().max(2000).optional(),
  outfit: z.string().max(500).optional(),
  notes: z.string().max(2000).optional(),
  stylePrompt: z.string().max(5000).optional(),
});
const applyUnderstandingSchema = z.strictObject({
  expectedRevision: z.number().int().nonnegative().describe("先用 getProduction 读取；不允许覆盖更新后的确认内容"),
  result: z.record(z.string(), z.json()).describe("符合 ScriptUnderstanding Schema 的结构化结果"),
  source: z.strictObject({
    kind: z.string().min(1).max(80),
    input: z.string().min(1).max(2 * 1024 * 1024),
    providerId: z.string().max(96).optional(),
    modelId: z.string().max(256).optional(),
    section: z.string().min(1).max(120),
    rawResponse: z.string().max(500000).optional(),
  }),
  sections: z.array(z.enum(["synopsis", "world", "characters", "locations", "props", "episodes", "timeline"])).max(7).optional(),
  force: z.boolean().default(false),
});
const productionGenerationSchema = z.strictObject({
  expectedRevision: z.number().int().nonnegative().optional(),
  targetType: z.enum(["shot", "storyboard", "storyboardSheet", "shotImage", "blocking", "characterReference", "locationReference", "propReference", "voice", "voiceDesign", "music", "sfx"]),
  targetId: z.uuid(),
  mediaType: z.enum(["image", "video", "audio"]),
  providerId: z.string().min(1).max(96).optional(),
  modelId: z.string().min(1).max(256).optional(),
  prompt: z.string().max(100000).optional(),
  negativePrompt: z.string().max(100000).optional(),
  referenceAssetIds: z.array(z.uuid()).max(64).optional(),
  videoGroupShotIds: z.array(z.uuid()).max(50).optional(),
  firstFrameAssetId: z.uuid().optional(),
  lastFrameAssetId: z.uuid().optional(),
  workflowId: z.string().max(128).optional(),
  workflowVersion: z.number().int().positive().optional(),
  instanceId: z.string().max(128).optional(),
  ratio: z.string().regex(/^[1-9]\d{0,3}:[1-9]\d{0,3}$/).optional(),
  size: z.string().max(64).optional(),
  resolution: z.string().max(64).optional(),
  duration: z.number().positive().max(3600).optional(),
  voice: z.string().max(256).optional(),
  speed: z.number().positive().optional(),
  language: z.string().max(64).optional(),
  format: z.string().max(64).optional(),
  continueFromPreviousShot: z.boolean().optional(),
});
const createStoryboardSheetSchema = z.strictObject({
  expectedRevision: z.number().int().nonnegative(),
  episodeId: z.uuid(),
  gridSize: z.union([z.literal(9), z.literal(25)]).default(25).describe("9 为 3×3、1920×1080 轻量参考；25 为 5×5、3840×2160 执行分镜"),
});
const sliceStoryboardSheetSchema = z.strictObject({ expectedRevision: z.number().int().nonnegative(), sheetId: z.uuid() });
const syncProductionSchema = z.strictObject({ expectedRevision: z.number().int().nonnegative().optional(), resume: z.boolean().default(false) });
const syncProjectSchema = z.strictObject({ expectedRevision: z.number().int().nonnegative().optional() });
const creativeMediaSchema = z.strictObject({
  providerId: z.string().max(96).optional(),
  modelId: z.string().max(256).optional(),
  prompt: z.string().trim().min(1).max(100000),
  outputDirectory: z.string().max(4096).default("assets/agent/generated"),
  images: z.array(z.string().max(4096)).max(64).optional(),
  firstFrame: z.string().max(4096).optional(),
  lastFrame: z.string().max(4096).optional(),
  ratio: z.string().max(64).optional(),
  size: z.string().max(64).optional(),
  resolution: z.string().max(64).optional(),
  duration: z.number().positive().max(3600).optional(),
  negativePrompt: z.string().max(100000).optional(),
});

function isUpscaleMediaModel(model: { providerId: string; label: string; category?: string }) {
  return model.providerId === "solodramaComfyHub" && (model.category === "高清放大" || /(?:高清放大|超分|RTX\\s*(?:VSR|图像|视频)?.*放大|SeedVR2?.*放大|RelayVSR.*放大)/i.test(model.label));
}
function productionSummary(document: ProductionDocument) {
  return {
    revision: document.revision,
    id: document.id,
    name: document.name,
    confirmedSections: document.confirmedSections,
    characters: document.characters.map(item => ({ id: item.id, name: item.name, confirmed: item.confirmed, references: item.referenceImages.length })),
    locations: document.locations.map(item => ({ id: item.id, name: item.name, confirmed: item.confirmed, references: item.referenceImages.length })),
    props: document.props.map(item => ({ id: item.id, name: item.name, confirmed: item.confirmed, references: item.referenceImages.length })),
    episodes: document.episodes.map(episode => ({ id: episode.id, number: episode.number, title: episode.title, scenes: episode.scenes.map(scene => ({
      id: scene.id, number: scene.number, title: scene.title, shots: scene.shots.map(shot => ({ id: shot.id, number: shot.number, title: shot.title, confirmed: shot.confirmed, takes: shot.takes.length, selectedTakeId: shot.selectedTakeId })),
    })) })),
    assets: document.assets.map(item => ({ id: item.id, type: item.type, path: item.path, confirmed: item.confirmed })),
    pendingJobs: document.generationJobs.filter(item => resolveGenerationExecutionStatus(item) === "generating").map(item => ({ id: item.id, taskId: item.taskId, kind: item.kind, targetId: item.targetId })),
    storyboardSheets: document.storyboardSheets.map(sheet => ({ id: sheet.id, episodeId: sheet.episodeId, index: sheet.index, status: sheet.status, rows: sheet.rows, columns: sheet.columns, width: sheet.width, height: sheet.height, shotIds: sheet.shotIds, assetId: sheet.assetId })),
  };
}
async function scanVideos(context: Parameters<ToolPlugin["createTools"]>[0], directory: string, depth: number) {
  const root = await context.resolvePath(directory, true);
  const results: string[] = [];
  async function walk(path: string, remaining: number) {
    const names = await context.files.readdir(path, true).catch(() => []);
    for (const name of names) {
      const child = `${path.replaceAll("\\", "/").replace(/\/$/, "")}/${name}`;
      const info = await context.files.stat(child, true).catch(() => null);
      if (!info) continue;
      if (info.isDirectory() && remaining > 0) await walk(child, remaining - 1);
      else if (info.isFile() && [".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v"].includes(extname(name).toLowerCase())) {
        results.push(relative(context.cwd, child).replaceAll("\\", "/"));
      }
    }
  }
  await walk(root, depth);
  return results.sort((left, right) => left.localeCompare(right, "zh-CN", { numeric: true }));
}

async function executeRender(context: Parameters<ToolPlugin["createTools"]>[0], config: z.infer<typeof configSchema>, request: z.infer<typeof renderSchema>, signal?: AbortSignal) {
  const project = await readSoloDramaProject(context);
  const dimensions = projectDimension(project, config.width, config.height);
  const width = request.width ?? dimensions.width;
  const height = request.height ?? dimensions.height;
  const fps = request.fps ?? project?.fps ?? config.fps;
  if (width % 2 || height % 2) throw new Error("输出宽高必须为偶数");
  const output = await context.resolvePath(request.outputPath);
  if (!request.overwrite && await context.files.access(output).then(() => true).catch(() => false)) throw new Error("输出文件已存在；如需覆盖请显式设置 overwrite=true");
  await context.files.mkdir(dirname(output), true);
  if (request.clipAudios && request.clipAudios.length !== request.clips.length) throw new Error("clipAudios 必须与 clips 数量一致");
  const clipPaths: string[] = [];
  for (const clip of request.clips) clipPaths.push(await context.resolvePath(clip, true));
  const clipAudioPaths: string[] = [];
  for (const audio of request.clipAudios ?? []) clipAudioPaths.push(audio ? await context.resolvePath(audio, true) : "");
  const narration = request.narrationPath ? await context.resolvePath(request.narrationPath, true) : undefined;
  const bgmPath = request.bgmPath ?? project?.pipeline?.bgmPath ?? config.bgmPath;
  const bgm = bgmPath ? await context.resolvePath(bgmPath, true) : undefined;
  const subtitle = request.subtitlePath ? await context.resolvePath(request.subtitlePath, true) : undefined;
  const cover = request.coverPath ? await context.resolvePath(request.coverPath, true) : undefined;
  const coverSeconds = request.coverSeconds ?? 0.06;
  const audioMode = request.audioMode ?? "clip";
  if ((audioMode === "narration" || audioMode === "mix") && !narration) throw new Error(`${audioMode} 音频模式需要提供 narrationPath`);
  const calls: { method: string; args: unknown[] }[] = [];
  let inputIndex = 0;
  let coverIndex = -1;
  if (cover) {
    calls.push({ method: "inputOptions", args: [["-loop", "1", "-t", String(coverSeconds)]] });
    calls.push({ method: "input", args: [cover] });
    coverIndex = inputIndex++;
  }
  const clipIndexes = clipPaths.map(clip => { calls.push({ method: "input", args: [clip] }); return inputIndex++; });
  const clipAudioIndexes = clipAudioPaths.map(audio => {
    if (!audio) return -1;
    calls.push({ method: "input", args: [audio] });
    return inputIndex++;
  });
  const clipMedia = await Promise.all(clipPaths.map(clip => probeMedia(context, clip, signal)));
  const narrationIndex = narration ? (calls.push({ method: "input", args: [narration] }), inputIndex++) : -1;
  const bgmIndex = bgm ? (calls.push({ method: "input", args: [bgm] }), inputIndex++) : -1;
  const filters: string[] = [];
  const videoLabels: string[] = [];
  let videoNumber = 0;
  if (cover && coverIndex >= 0) filters.push(`[${coverIndex}:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},fps=${fps},setsar=1,trim=duration=${coverSeconds},setpts=PTS-STARTPTS[v${videoNumber}]`), videoLabels.push(`[v${videoNumber++}]`);
  for (const [index, clip] of clipPaths.entries()) filters.push(`[${clipIndexes[index]}:v]scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black,fps=${fps},setsar=1,setpts=PTS-STARTPTS[v${videoNumber}]`), videoLabels.push(`[v${videoNumber++}]`);
  filters.push(`${videoLabels.join("")}concat=n=${videoLabels.length}:v=1:a=0[basev]`);
  let videoLabel = "[basev]";
  if (subtitle && (request.burnSubtitles ?? true)) {
    filters.push(`[basev]subtitles='${escapeFilterPath(subtitle)}'[outv]`);
    videoLabel = "[outv]";
  }
  let audioLabel = "";
  if (audioMode !== "none") {
    const audioLabels: string[] = [];
    let audioNumber = 0;
    if (cover) filters.push(`anullsrc=channel_layout=stereo:sample_rate=48000,atrim=duration=${coverSeconds},asetpts=PTS-STARTPTS[a${audioNumber}]`), audioLabels.push(`[a${audioNumber++}]`);
    for (const [index, media] of clipMedia.entries()) {
      const clipAudioIndex = clipAudioIndexes[index] ?? -1;
      if (clipAudioIndex >= 0) filters.push(`[${clipAudioIndex}:a]aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo,apad,atrim=duration=${media.duration},asetpts=PTS-STARTPTS[a${audioNumber}]`);
      else if (media.hasAudio) filters.push(`[${clipIndexes[index]}:a]aresample=48000,asetpts=PTS-STARTPTS[a${audioNumber}]`);
      else filters.push(`anullsrc=channel_layout=stereo:sample_rate=48000,atrim=duration=${media.duration},asetpts=PTS-STARTPTS[a${audioNumber}]`);
      audioLabels.push(`[a${audioNumber++}]`);
    }
    filters.push(`${audioLabels.join("")}concat=n=${audioLabels.length}:v=0:a=1[basea]`);
    audioLabel = "[basea]";
    if (narrationIndex >= 0 && audioMode !== "clip") {
      filters.push(`[${narrationIndex}:a]aresample=48000,asetpts=PTS-STARTPTS[narration]`);
      if (audioMode === "narration") audioLabel = "[narration]";
      else filters.push(`${audioLabel}[narration]amix=inputs=2:duration=first:dropout_transition=2[mixednarration]`), audioLabel = "[mixednarration]";
    }
    if (bgmIndex >= 0) {
      filters.push(`[${bgmIndex}:a]aresample=48000,volume=${request.bgmVolume ?? project?.pipeline?.bgmVolume ?? config.bgmVolume}[bgm]`);
      filters.push(`${audioLabel}[bgm]amix=inputs=2:duration=first:dropout_transition=2[mixedbgm]`);
      audioLabel = "[mixedbgm]";
    }
  } else if (bgmIndex >= 0) {
    filters.push(`[${bgmIndex}:a]aresample=48000,volume=${request.bgmVolume ?? project?.pipeline?.bgmVolume ?? config.bgmVolume}[audiobgm]`);
    audioLabel = "[audiobgm]";
  }
  calls.push({ method: "complexFilter", args: [filters.join(";")] });
  calls.push({ method: "videoCodec", args: ["libx264"] });
  calls.push({ method: "outputOptions", args: ["-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart"] });
  if (audioLabel) {
    calls.push({ method: "audioCodec", args: ["aac"] });
    calls.push({ method: "outputOptions", args: ["-map", videoLabel, "-map", audioLabel, "-shortest"] });
  } else calls.push({ method: "outputOptions", args: ["-map", videoLabel, "-an"] });
  calls.push({ method: "output", args: [output] });
  let failure: Error | undefined;
  await context.executeFfmpeg({
    directory: context.cwd,
    requestId: crypto.randomUUID(),
    options: { cwd: context.cwd },
    calls,
    operation: { method: "run", args: [] },
  }, event => {
    if (event.event === "error") failure = event.args[0] as Error;
  }, signal);
  if (failure) throw failure;
  await context.files.access(output).catch(() => { throw new Error("FFmpeg 已结束，但没有找到输出成片"); });
  return { outputPath: request.outputPath.replaceAll("\\", "/"), clips: clipPaths.length, width, height, fps, audioMode, narration: !!narration, bgm: !!bgm, subtitles: !!subtitle, cover: !!cover, styleKey: project?.styleKey ?? "" };
}

async function probeMedia(context: Parameters<ToolPlugin["createTools"]>[0], path: string, signal?: AbortSignal) {
  let result: Record<string, unknown> | undefined;
  let failure: Error | undefined;
  await context.executeFfmpeg({
    directory: context.cwd, requestId: crypto.randomUUID(), options: { cwd: context.cwd },
    calls: [{ method: "input", args: [path] }], operation: { method: "ffprobe", args: [{ options: [], json: true }] },
  }, event => {
    if (event.event === "result") result = event.args[0] as Record<string, unknown>;
    if (event.event === "error") failure = event.args[0] as Error;
  }, signal);
  if (failure) throw failure;
  const format = result?.format && typeof result.format === "object" ? result.format as Record<string, unknown> : {};
  const streams = Array.isArray(result?.streams) ? result.streams as Record<string, unknown>[] : [];
  const duration = Number(format.duration);
  if (!Number.isFinite(duration) || duration <= 0) throw new Error(`无法读取视频时长：${path}`);
  return { duration, hasAudio: streams.some(stream => stream.codec_type === "audio") };
}

function escapeFilterPath(path: string) {
  return path.replaceAll("\\", "/").replaceAll(":", "\\:").replaceAll("'", "\\'");
}

const plugin: ToolPlugin = {
  validateConfig: config => configSchema.parse(config),
  createTools(context) {
    const config = configSchema.parse(context.config);
    const requireProduction = () => {
      if (!context.production) throw new Error("当前工作区无法使用 Production 制作数据");
      return context.production;
    };
    async function chooseMediaModel(type: "image" | "video" | "audio", providerId?: string, modelId?: string) {
      if (!context.media) throw new Error("当前宿主不支持媒体模型调用");
      const models = (await context.media.listModels()).filter(model => model.type === type && !isUpscaleMediaModel(model));
      if (!models.length) throw new Error(`没有可用的${type === "image" ? "图片" : type === "video" ? "视频" : "音频"}模型`);
      const availableProviderIds = new Set(models.map(model => model.providerId));
      if (providerId || modelId) {
        const requestedProviderId = providerId ? resolveMediaProviderId(providerId, availableProviderIds) : undefined;
        const selected = models.find(model => (!requestedProviderId || model.providerId === requestedProviderId) && (!modelId || model.modelId === modelId));
        if (!selected) throw new Error("指定的媒体模型不存在或类型不匹配");
        return selected;
      }
      const project = await readSoloDramaProject(context);
      const projectModel = project?.generationModels?.[type];
      if (projectModel) {
        const selected = models.find(model => model.providerId === resolveMediaProviderId(projectModel.providerId, availableProviderIds) && model.modelId === projectModel.modelId);
        if (selected) return selected;
      }
      const preferred = await context.media.getDefaultModel?.(type);
      const configured = preferred && models.find(model => model.providerId === resolveMediaProviderId(preferred.providerId, availableProviderIds) && model.modelId === preferred.modelId);
      return configured ?? models[0]!;
    }
    async function imageReference(path: string) {
      const absolute = await context.resolvePath(path, true);
      const mimeType = await context.files.detectImageMimeType(absolute, true);
      if (!mimeType) throw new Error(`参考图格式不受支持：${path}`);
      return { path, mimeType };
    }
    return [{
      name: "getProduction",
      label: "读取制作项目",
      description: "读取短剧项目的 Production 业务数据（.solodrama/production.json，不是工作台界面或画布 JSON），返回 revision、角色、场景、道具、分集、场次、镜头、Take、资产和待同步任务摘要。任何 Production 修改前先调用。",
      parameters: z.toJSONSchema(z.strictObject({}), { io: "input", target: "draft-07" }),
      async execute() {
        const document = await requireProduction().get();
        const summary = productionSummary(document);
        return { content: [{ type: "text", text: JSON.stringify(summary, null, 2) }], details: summary };
      },
    }, {
      name: "listCreativeModels",
      label: "列出创作模型",
      description: "列出当前可用媒体模型（不是供应商或技能）。返回每个模型的 providerId、modelId 和模型能力（模式、尺寸、比例、时长分辨率映射等）。模型选择优先级：本轮指定 → 项目默认生成模型 → Agent 默认媒体模型 → 列表中首个匹配；不要编造模型，也不要把模型能力当作模型。",
      parameters: z.toJSONSchema(z.strictObject({}), { io: "input", target: "draft-07" }),
      async execute() {
        if (!context.media) throw new Error("当前宿主不支持媒体模型调用");
        const models = (await context.media.listModels()).filter(model => !isUpscaleMediaModel(model));
        const result = models.filter(model => ["image", "video", "audio"].includes(model.type)).map(model => ({
          providerId: model.providerId, providerLabel: model.providerLabel, modelId: model.modelId, label: model.label, type: model.type,
          mode: model.mode, imageSizes: model.imageSizes, imageRatios: model.imageRatios, durationResolutionMap: model.durationResolutionMap,
        }));
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], details: result };
      },
    }, {
      name: "buildAssetPromptPreset",
      label: "生成资产提示词预设",
      description: "使用 SoloDrama 标准角色四视图规范生成提示词：左侧40%脸部特写，右侧60%三等分为正面、侧面、背面全身。不再生成设定卡、定妆照或基础图。",
      parameters: z.toJSONSchema(assetPromptSchema, { io: "input", target: "draft-07" }),
      async execute(_id, params) {
        const request = assetPromptSchema.parse(params);
        const project = await readSoloDramaProject(context);
        const prompt = buildImagePromptPreset(request.kind, { ...request, stylePrompt: request.stylePrompt ?? project?.stylePrompt });
        return { content: [{ type: "text", text: prompt }], details: { kind: request.kind, prompt } };
      },
    }, {
      name: "applyScriptUnderstanding",
      label: "写入剧本理解与资产结构",
      description: "把符合 ScriptUnderstanding Schema 的结构化结果合并到 Production。服务端按 sections 增量合并，默认不覆盖已确认内容；force 只能用于用户明确要求覆盖时。用于提取角色、场景、道具、分集、场次、镜头和时间线。",
      parameters: z.toJSONSchema(applyUnderstandingSchema, { io: "input", target: "draft-07" }),
      async execute(_id, params) {
        const request = applyUnderstandingSchema.parse(params);
        const result = scriptUnderstandingSchema.parse(request.result) as ScriptUnderstanding;
        const document = await requireProduction().applyUnderstanding(request.expectedRevision, result, request.source, { force: request.force, sections: request.sections });
        const summary = productionSummary(document);
        return { content: [{ type: "text", text: JSON.stringify(summary, null, 2) }], details: summary };
      },
    }, {
      name: "generateCreativeImage",
      label: "生成图片到工作区",
      description: "对话内直接调用图片模型生成图片并保存到工作区，不自动登记 Production 资产或 Take。返回的 files[].path 是正式工作区路径；不要用 web_fetch、浏览器截图或读取 ComfyUI output 目录取回结果。正式角色/场景/道具参考图或分镜图请用 startProductionGeneration。未指定模型时按项目默认生成模型 → Agent 默认媒体模型 → 可用列表首个匹配选择。",
      parameters: z.toJSONSchema(creativeMediaSchema, { io: "input", target: "draft-07" }),
      executionMode: "sequential",
      async execute(_id, params, signal) {
        if (!context.media) throw new Error("当前宿主不支持媒体模型调用");
        const request = creativeMediaSchema.parse(params);
        const model = await chooseMediaModel("image", request.providerId, request.modelId);
        const images = [];
        for (const path of request.images ?? []) images.push(await imageReference(path));
        const files = await context.media.generateImage({
          providerId: model.providerId, modelId: model.modelId, prompt: request.prompt,
          outputDirectory: request.outputDirectory, ratio: request.ratio, size: request.size,
          ...(images.length ? { images } : {}),
          other: request.negativePrompt ? { negativePrompt: request.negativePrompt } : undefined,
        }, signal);
        const result = { providerId: model.providerId, modelId: model.modelId, files };
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], details: result };
      },
    }, {
      name: "generateCreativeVideo",
      label: "生成视频到工作区",
      description: "对话内直接调用视频模型生成视频并保存到工作区，不自动登记 Production 资产或镜头 Take。返回的 files[].path 是正式工作区路径；不要用 web_fetch、浏览器截图或读取 ComfyUI output 目录取回结果。正式镜头视频请用 startProductionGeneration。未指定模型时按项目默认生成模型 → Agent 默认媒体模型 → 可用列表首个匹配选择。",
      parameters: z.toJSONSchema(creativeMediaSchema, { io: "input", target: "draft-07" }),
      executionMode: "sequential",
      async execute(_id, params, signal) {
        if (!context.media) throw new Error("当前宿主不支持媒体模型调用");
        const request = creativeMediaSchema.parse(params);
        const model = await chooseMediaModel("video", request.providerId, request.modelId);
        const images = [];
        for (const path of request.images ?? []) images.push(await imageReference(path));
        const firstFrame = request.firstFrame ? await imageReference(request.firstFrame) : undefined;
        const lastFrame = request.lastFrame ? await imageReference(request.lastFrame) : undefined;
        const files = await context.media.generateVideo({
          providerId: model.providerId, modelId: model.modelId, prompt: request.prompt,
          outputDirectory: request.outputDirectory, ratio: request.ratio, duration: request.duration,
          resolution: request.resolution,
          ...(images.length ? { images } : {}),
          ...(firstFrame ? { firstFrame } : {}), ...(lastFrame ? { lastFrame } : {}),
          other: request.negativePrompt ? { negativePrompt: request.negativePrompt } : undefined,
        }, signal);
        const result = { providerId: model.providerId, modelId: model.modelId, files };
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], details: result };
      },
    }, {
      name: "startProductionGeneration",
      label: "启动 Production 生成",
      description: "为正式 Production 目标（角色/场景/道具参考图、分镜、站位图、镜头图片/视频、配音或音乐）启动持久生成任务；这是正式生成路径，会回填实体、Asset 或 Take，不同于 generateCreativeImage/Video 的对话内直接生成。角色参考使用 characterReference，场景使用 locationReference，道具使用 propReference；完成后调用 syncProductionGeneration 核对结果。",
      parameters: z.toJSONSchema(productionGenerationSchema, { io: "input", target: "draft-07" }),
      executionMode: "sequential",
      async execute(_id, params) {
        const request = productionGenerationSchema.parse(params);
        const model = await chooseMediaModel(request.mediaType, request.providerId, request.modelId);
        const production = requireProduction();
        const expectedRevision = request.expectedRevision ?? (await production.get()).revision;
        const { expectedRevision: _expectedRevision, ...input } = request;
        const task = await production.startGeneration(expectedRevision, { ...input, providerId: model.providerId, modelId: model.modelId } as ProductionGenerationRequest);
        return { content: [{ type: "text", text: JSON.stringify(task, null, 2) }], details: task };
      },
    }, {
      name: "createProductionStoryboardSheet",
      label: "创建分镜参考组",
      description: "按当前分集尚未分配镜头的顺序创建 9 或 25 宫格分镜参考组。H3 镜头较少时优先用 9（3×3、1920×1080），镜头较多或需要 4K 逐镜首帧时用 25（5×5、3840×2160）。创建后用 startProductionGeneration 生成 storyboardSheet，再同步并切割。",
      parameters: z.toJSONSchema(createStoryboardSheetSchema, { io: "input", target: "draft-07" }),
      executionMode: "sequential",
      async execute(_id, params) {
        const request = createStoryboardSheetSchema.parse(params);
        const document = await requireProduction().createStoryboardSheet(request.expectedRevision, request.episodeId, request.gridSize);
        const rows = request.gridSize === 9 ? 3 : 5;
        const columns = rows;
        const sheet = document.storyboardSheets
          .filter(item => item.episodeId === request.episodeId && item.rows === rows && item.columns === columns)
          .sort((left, right) => right.index - left.index)[0];
        const result = {
          revision: document.revision,
          recommendedSize: request.gridSize === 9 ? "1920x1080" : "3840x2160",
          sheet: sheet ? { id: sheet.id, index: sheet.index, rows: sheet.rows, columns: sheet.columns, width: sheet.width, height: sheet.height, status: sheet.status, shotIds: sheet.shotIds, assetId: sheet.assetId } : null,
        };
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], details: result };
      },
    }, {
      name: "sliceProductionStoryboardSheet",
      label: "切割分镜参考组",
      description: "把已生成并同步的 9 或 25 宫格总图按实际行列切割，登记每格图片为 Production Asset，并绑定对应镜头的锁定首帧。",
      parameters: z.toJSONSchema(sliceStoryboardSheetSchema, { io: "input", target: "draft-07" }),
      executionMode: "sequential",
      async execute(_id, params) {
        const request = sliceStoryboardSheetSchema.parse(params);
        const document = await requireProduction().sliceStoryboardSheet(request.expectedRevision, request.sheetId);
        const result = { revision: document.revision, sheetId: request.sheetId };
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], details: result };
      },
    }, {
      name: "syncProductionProjectFiles",
      label: "扫描画布同步差异",
      description: "只读扫描 Canvas 与 Production 的差异，返回待确认的导入、发布和冲突候选；不自动确认资产、不覆盖正式剧本/角色/场景/分镜，也不删除用户文件。正式变更必须通过显式 CanvasBridge 导入、发布或冲突处理完成。",
      parameters: z.toJSONSchema(syncProjectSchema, { io: "input", target: "draft-07" }),
      executionMode: "sequential",
      async execute(_id, params) {
        const request = syncProjectSchema.parse(params);
        const production = requireProduction();
        const diff = await production.diffCanvasSync();
        if (request.expectedRevision !== undefined && request.expectedRevision !== diff.revision) throw Object.assign(new Error("Production 已更新，请重新扫描画布差异"), { status: 409 });
        const result = {
          revision: diff.revision,
          counts: diff.counts,
          conflictCount: diff.conflictCount,
          candidates: diff.items.filter(item => item.status !== "unchanged"),
        };
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], details: result };
      },
    }, {
      name: "syncProductionGeneration",
      label: "同步 Production 任务",
      description: "查询未完成的 Production 生成任务，把成功输出登记为 Production Asset，并回填角色/场景/道具参考图、分镜图、站位图、Take、配音和音乐时间轴。正式生成任务后必须调用此工具确认真实结果。",
      parameters: z.toJSONSchema(syncProductionSchema, { io: "input", target: "draft-07" }),
      async execute(_id, params) {
        const request = syncProductionSchema.parse(params);
        const document = await requireProduction().syncGeneration(request.expectedRevision, request.resume);
        const summary = productionSummary(document);
        return { content: [{ type: "text", text: JSON.stringify(summary, null, 2) }], details: summary };
      },
    }, {
      name: "inspectProduction",
      label: "扫描出片素材",
      description: "递归扫描工作区视频文件，返回可作为成片合成输入的相对路径；不调用模型生成。",
      parameters: z.toJSONSchema(inspectSchema, { io: "input", target: "draft-07" }),
      async execute(_id, params) {
        const request = inspectSchema.parse(params);
        const videos = await scanVideos(context, request.directory, request.depth);
        return { content: [{ type: "text", text: JSON.stringify({ videos }, null, 2) }], details: { videos } };
      },
    }, {
      name: "renderProduction",
      label: "按镜头列表出片",
      description: "按给定顺序统一分辨率、帧率和像素格式，串联合成 MP4，并可绑定整段旁白音频；这是本地成片合成，不调用模型生成。",
      promptSnippet: "镜头与配音都已有真实文件时使用；先检查路径和顺序，输出使用新文件名。",
      parameters: z.toJSONSchema(renderSchema, { io: "input", target: "draft-07" }),
      executionMode: "sequential",
      async execute(_id, params, signal) {
        signal?.throwIfAborted();
        const result = await executeRender(context, config, renderSchema.parse(params), signal);
        return { content: [{ type: "text", text: JSON.stringify(result) }], details: result };
      },
    }, {
      name: "renderRoughCut",
      label: "从粗剪清单出片",
      description: "读取 solodrama-voice-rough-cut 粗剪清单，按镜头顺序和逐镜配音合成成片；这是本地成片合成，不调用模型生成。",
      promptSnippet: "已有粗剪清单时按清单中的镜头和逐镜音频顺序合成，不伪造缺失素材。",
      parameters: z.toJSONSchema(roughCutSchema, { io: "input", target: "draft-07" }),
      executionMode: "sequential",
      async execute(_id, params, signal) {
        signal?.throwIfAborted();
        const request = roughCutSchema.parse(params);
        const manifestPath = await context.resolvePath(request.manifestPath, true);
        const manifest = JSON.parse((await context.files.readFile(manifestPath, true)).toString("utf8")) as Record<string, unknown>;
        if (manifest.kind !== "solodrama-voice-rough-cut" || !Array.isArray(manifest.clips)) throw new Error("不是有效的配音粗剪清单");
        const clipEntries = manifest.clips.flatMap(item => item && typeof item === "object" && typeof (item as Record<string, unknown>).videoPath === "string" ? [item as Record<string, unknown>] : []);
        const clips = clipEntries.map(item => item.videoPath as string);
        const clipAudios = clipEntries.map(item => typeof item.audioPath === "string" ? item.audioPath : null);
        const result = await executeRender(context, config, renderSchema.parse({
          clips,
          ...(clipAudios.some(Boolean) ? { clipAudios } : {}),
          ...(typeof manifest.narrationPath === "string" ? { narrationPath: manifest.narrationPath } : {}),
          outputPath: request.outputPath,
          width: request.width,
          height: request.height,
          fps: request.fps,
          bgmPath: request.bgmPath,
          bgmVolume: request.bgmVolume,
          subtitlePath: request.subtitlePath,
          burnSubtitles: request.burnSubtitles,
          coverPath: request.coverPath,
          coverSeconds: request.coverSeconds,
          audioMode: request.audioMode,
          overwrite: request.overwrite,
        }), signal);
        return { content: [{ type: "text", text: JSON.stringify(result) }], details: result };
      },
    }];
  },
};

export default plugin;
