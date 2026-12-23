import { dirname, isAbsolute, relative } from "node:path";
import { writeAtomic } from "@solodrama/file";
import { z } from "zod";
import type { ToolDefinition, ToolPlugin, ToolContext } from "@solodrama/tools-scaffold/runtime";
import { createBatchState, editBatchState, loadBatchState, requireBatchState, saveBatchState } from "./batch";
import { themeListText, themeSkills, findTheme } from "./themeSkills";
import { resolveDramaStyle, applyPlanStyle } from "./styleRules";
import { applyThemeSkillRules } from "./themeSkillRules";
import { dramaPlanSchema, dramaEpisodeSchema, batchConfigSchema, videoModeSchema, languageSchema, type BatchState, type DramaPlan } from "./types";
import { clearDramaTask, ensureDramaStructure, generateDramaMedia, loadProgress, resetDramaAssets, resetDramaMediaProgress, resolveMediaModel } from "./production";
import { syncDramaToWorkbench } from "./workbenchSync";
import { archiveDramaRelease, packageDramaRelease, writeDramaDocuments } from "./release";
import type { BrowserExecutionContext } from "./workbenchCapture";
import { recordDramaCompletion } from "./ledger";
import { filterGenerationModels, normalizeWorkflowKey } from "./workflowKeys";

const configSchema = z.strictObject({
  defaultOutputDirectory: z.string().trim().min(1).max(4096).default("shortDramaPipeline"),
  defaultDramaCount: z.number().int().min(1).max(100).default(1),
  defaultEpisodesPerDrama: z.number().int().min(1).default(10),
  defaultEpisodeSeconds: z.number().int().min(10).max(600).default(65),
  defaultShotsPerEpisode: z.number().int().min(1).max(200).default(24),
  defaultShotsPerVideoTask: z.number().int().min(1).max(10).default(3),
  defaultConcurrency: z.number().int().min(1).max(32).default(2),
  defaultWidth: z.number().int().min(240).max(7680).default(1080),
  defaultHeight: z.number().int().min(240).max(7680).default(1920),
  defaultFps: z.number().int().min(1).max(120).default(30),
  defaultVideoDuration: z.number().positive().max(120).default(10),
  defaultVideoExecution: z.enum(["standard", "longVideo"]).default("standard"),
  defaultLongVideoQuality: z.enum(["quality8", "turbo4"]).default("quality8"),
  defaultAudioMode: z.enum(["generate", "tts", "none"]).default("generate"),
  defaultTtsModel: z.string().trim().max(512).optional(),
  defaultVoiceDesignModel: z.string().trim().max(512).optional(),
  defaultWorkbenchBaseUrl: z.string().trim().max(4096).optional(),
  defaultStyleKeyEn: z.string().trim().max(128).default("american-street-action-cartoon"),
  defaultStyleKeyEs: z.string().trim().max(128).default("latin-american-magic-realism"),
  defaultStyleKeyZh: z.string().trim().max(128).default("3d-semi-realistic-guoman"),
}).strict();

const startSchema = z.strictObject({
  themeId: z.string().trim().min(1).max(128).optional(),
  scriptText: z.string().trim().min(1).max(2000000).optional(),
  scriptPath: z.string().trim().min(1).max(4096).optional(),
  sourceDirectory: z.string().trim().min(1).max(4096).optional(),
  creativeSkillVersion: z.string().trim().min(1).max(64).default("1.1.1.8"),
  language: languageSchema.optional(),
  styleKey: z.string().trim().max(128).optional(),
  stylePrompt: z.string().max(10000).optional(),
  dramaCount: z.number().int().min(1).max(100).optional(),
  episodesPerDrama: z.number().int().min(1).optional(),
  episodeSeconds: z.number().int().min(10).max(600).optional(),
  shotsPerEpisode: z.number().int().min(1).max(200).optional(),
  shotsPerVideoTask: z.number().int().min(1).max(10).optional(),
  outputDirectory: z.string().trim().min(1).max(4096).optional(),
  textToImageModel: z.string().trim().min(1).max(512).optional(),
  imageEditModel: z.string().trim().min(1).max(512).optional(),
  videoModel: z.string().trim().min(1).max(512).optional(),
  videoMode: videoModeSchema.optional(),
  videoResolution: z.string().trim().max(32).optional(),
  videoExecution: z.enum(["standard", "longVideo"]).optional(),
  longVideoQuality: z.enum(["quality8", "turbo4"]).optional(),
  audioMode: z.enum(["generate", "tts", "none"]).optional(),
  ttsModel: z.string().trim().min(1).max(512).optional(),
  voiceDesignModel: z.string().trim().min(1).max(512).optional(),
  workbenchBaseUrl: z.string().trim().min(1).max(4096).optional(),
  videoDuration: z.number().positive().max(60).optional(),
  fps: z.number().int().min(1).max(120).optional(),
  concurrency: z.number().int().min(1).max(32).optional(),
  instanceIds: z.array(z.string().trim().min(1).max(128)).max(64).optional(),
  signedRightsPath: z.string().trim().max(4096).optional(),
  replaceExisting: z.boolean().default(false),
});

const planRequestSchema = z.strictObject({
  dramaIndex: z.number().int().positive().optional(),
  plan: dramaPlanSchema,
});

const runSchema = z.strictObject({ dramaIndex: z.number().int().positive().optional() });
const syncWorkbenchSchema = z.strictObject({ dramaIndex: z.number().int().positive().optional() });
const getPlanSchema = z.strictObject({ dramaIndex: z.number().int().positive().optional() });
const getEpisodesSchema = z.strictObject({ dramaIndex: z.number().int().positive().optional(), from: z.number().int().positive(), to: z.number().int().positive() }).refine(value => value.to >= value.from, "结束集数不能小于开始集数");
const saveEpisodesSchema = z.strictObject({ dramaIndex: z.number().int().positive().optional(), episodes: z.array(dramaEpisodeSchema).min(1) });
const splitShotsSchema = z.strictObject({
  dramaIndex: z.number().int().positive().optional(),
  targetSeconds: z.number().min(0.5).max(60).optional(),
  maxSeconds: z.number().min(1).max(120).optional(),
});
const clearTaskSchema = z.strictObject({ dramaIndex: z.number().int().positive().optional(), taskKey: z.string().trim().min(1).max(512), taskId: z.uuid() });
const rightsSchema = z.strictObject({ path: z.string().trim().min(1).max(4096) });
const instancesSchema = z.strictObject({ instanceIds: z.array(z.string().trim().min(1).max(128)).max(64) });
const modelsSchema = z.strictObject({
  textToImageModel: z.string().trim().min(1).max(512).optional(),
  imageEditModel: z.string().trim().min(1).max(512).optional(),
  videoModel: z.string().trim().min(1).max(512).optional(),
  videoMode: videoModeSchema.optional(),
  videoResolution: z.string().trim().max(32).optional(),
}).refine(value => !!(value.textToImageModel || value.imageEditModel || value.videoModel || value.videoMode || value.videoResolution), "至少指定一条工作流、视频模式或分辨率");
const resetMediaSchema = z.strictObject({ episodeNumbers: z.array(z.number().int().positive()).min(1) });
const videoGroupingSchema = z.strictObject({ shotsPerVideoTask: z.number().int().min(1).max(10).default(3) });
const emptySchema = z.strictObject({});

const controllers = new Map<string, AbortController>();

const defaultWorkflowKeys = {
  textToImageModel: "solodramaComfyHub::91966584-48b2-4f01-9d9c-d94329ae8001",
  imageEditModel: "solodramaComfyHub::a1f8b493-8656-4f11-bf2b-7f4e9ab43002",
  videoModel: "solodramaComfyHub::48a45365-af1d-46d8-b0fd-98d35fdc3de0",
  rtxVsrModel: "solodramaComfyHub::c4d6e9a1-7b2f-4c83-9a51-8e3d5f7b1c42",
} as const;

function languageFromText(value: unknown): "en" | "es" | "zh" | undefined {
  if (value === "英语" || value === "en" || value === "English") return "en";
  if (value === "西语" || value === "es" || value === "Spanish" || value === "Español") return "es";
  if (value === "中文" || value === "zh" || value === "Chinese") return "zh";
  return undefined;
}

function resolveTheme(value: string) {
  const direct = findTheme(value);
  if (direct) return direct;
  const numeric = Number(value);
  return Number.isInteger(numeric) ? themeSkills[numeric - 1] : undefined;
}

async function ensureBatchStyle(context: ToolContext, state: BatchState) {
  if (state.config.stylePrompt?.trim()) return state;
  const style = await resolveDramaStyle(context, state.config.language, state.config.styleKey, state.config.stylePrompt);
  return editBatchState(context, next => {
    next.config = batchConfigSchema.parse({ ...next.config, styleKey: style.styleKey, stylePrompt: style.stylePrompt });
  });
}

async function modelListText(context: ToolContext) {
  if (!context.media) return "当前宿主没有媒体模型，无法选择工作流。";
  const models = filterGenerationModels(await context.media.listModels());
  return models.filter(item => item.type === "image" || item.type === "video" || item.type === "audio")
    .filter(item => `${item.providerId}::${item.modelId}` !== defaultWorkflowKeys.rtxVsrModel)
    .slice(0, 40).map(item => `${item.type}｜${item.providerLabel} / ${item.label}｜${item.providerId}::${item.modelId}`).join("\n").slice(0, 3200);
}

async function normalizeSourcePath(context: ToolContext, value: string) {
  const input = value.trim();
  if (!input) return "";
  const absolute = isAbsolute(input) ? input : await context.resolvePath(input, true);
  const path = relative(context.cwd, absolute).replaceAll("\\", "/");
  if (!path || path === ".." || path.startsWith("../") || isAbsolute(path)) throw new Error("剧本来源必须位于当前工作区内");
  return path;
}

async function resolveStartConfig(context: ToolContext, request: z.infer<typeof startSchema>, toolCallId: string, signal?: AbortSignal) {
  const defaults = configSchema.parse(context.config);
  const models = await modelListText(context);
  const hasInitialSource = Boolean(request.scriptText?.trim() || request.scriptPath || request.sourceDirectory);
  const needsQuestion = !request.language || (!request.themeId && !hasInitialSource);
  let values: Record<string, string | number | boolean | string[]> = {};
  if (needsQuestion) {
    if (!context.question) throw new Error("当前宿主不支持启动提问，请直接传入 scriptText/scriptPath/sourceDirectory（或 themeId）、language 和三个工作流模型");
    const answer = await context.question.ask(toolCallId, {
      title: "启动短剧流水线",
      question: `本流程先接收并使用用户提供的剧本，再调用 v1.1.1.8 长篇短剧制作技能（longDramaWorkflow）完成结构化改编与制作。可以直接填写剧本路径、剧本文件夹或粘贴剧本正文；没有剧本时才选择题材或由技能创作。未单独指定时，文生图使用 Moss 文生图，图像编辑使用 Qwen Image 2.1 Turbo，视频使用 MiniMax H3 工作流（可选 ComfyUI 或 Tela）。\n\n题材编号（仅在无剧本时使用）：\n${themeListText()}\n\n当前可用模型：\n${models || "无"}\n\n默认每部 ${defaults.defaultEpisodesPerDrama} 集 × ${defaults.defaultEpisodeSeconds} 秒；集数和时长只是起始配置，保存计划与生产时可随时调整，不因集数或镜头时长不足阻断后续工作。`,
      fields: [
        { field: "scriptPath", title: "剧本文件路径（有剧本可填）", type: "input" },
        { field: "sourceDirectory", title: "剧本所在文件夹（可选）", type: "input" },
        { field: "scriptText", title: "直接粘贴剧本正文（可选）", type: "textarea" },
        { field: "themeId", title: "题材编号或名称（无剧本时填写）", type: "input" },
        { field: "language", title: "语言", type: "radio", options: ["英语", "西语", "中文"], required: true },
        { field: "styleKey", title: "画风（画风库 key 或名称，留空按语言默认）", type: "input" },
        { field: "dramaCount", title: "总剧数", type: "inputNumber", placeholder: String(defaults.defaultDramaCount) },
        { field: "episodesPerDrama", title: "每部集数", type: "inputNumber", placeholder: String(defaults.defaultEpisodesPerDrama) },
        { field: "outputDirectory", title: "输出目录（工作区相对路径）", type: "input", placeholder: defaults.defaultOutputDirectory },
        { field: "videoDuration", title: "单段视频秒数", type: "inputNumber", placeholder: String(defaults.defaultVideoDuration) },
        { field: "videoResolution", title: "视频分辨率（留空按模型默认，Tela 默认 768P）", type: "input" },
        { field: "videoExecution", title: "视频生产模式", type: "radio", options: ["standard", "longVideo"] },
        { field: "longVideoQuality", title: "长视频生成档位", type: "radio", options: ["quality8", "turbo4"] },
        { field: "audioMode", title: "音频生产方式", type: "radio", options: ["generate", "tts", "none"] },
        { field: "shotsPerVideoTask", title: "每个视频任务目标镜头数（可随模型时长能力自动分组）", type: "inputNumber", placeholder: String(defaults.defaultShotsPerVideoTask) },
        { field: "concurrency", title: "并行任务数", type: "inputNumber", placeholder: String(defaults.defaultConcurrency) },
        { field: "signedRightsPath", title: "已盖章权利声明路径（可留空）", type: "input" },
      ],
    }, signal);
    if (answer.skipped) throw new Error("用户跳过了流水线启动配置，未创建批次");
    values = answer.values ?? {};
  }
  const scriptText = String(request.scriptText ?? values.scriptText ?? "").trim();
  const scriptPath = await normalizeSourcePath(context, String(request.scriptPath ?? values.scriptPath ?? ""));
  const sourceDirectory = await normalizeSourcePath(context, String(request.sourceDirectory ?? values.sourceDirectory ?? ""));
  const hasSource = Boolean(scriptText || scriptPath || sourceDirectory);
  if (scriptPath) {
    const absolute = await context.resolvePath(scriptPath, true);
    const info = await context.files.stat(absolute, true);
    if (!info.isFile()) throw new Error(`剧本路径不是文件：${scriptPath}`);
  }
  if (sourceDirectory) {
    const absolute = await context.resolvePath(sourceDirectory, true);
    const info = await context.files.stat(absolute, true);
    if (!info.isDirectory()) throw new Error(`剧本来源不是文件夹：${sourceDirectory}`);
  }
  const themeInput = String(request.themeId ?? values.themeId ?? "").trim();
  const theme = themeInput ? resolveTheme(themeInput) : undefined;
  if (themeInput && !theme) throw new Error(`无法识别题材：${themeInput}`);
  if (!theme && !hasSource) throw new Error("请提供剧本、剧本文件夹或选择一个题材");
  const language = request.language ?? languageFromText(values.language);
  if (!language) throw new Error("必须选择英语、西语或中文其中一种语言");
  const textToImageModel = normalizeWorkflowKey(String(request.textToImageModel ?? defaultWorkflowKeys.textToImageModel));
  const imageEditModel = normalizeWorkflowKey(String(request.imageEditModel ?? defaultWorkflowKeys.imageEditModel));
  const videoModel = normalizeWorkflowKey(String(request.videoModel ?? defaultWorkflowKeys.videoModel));
  if (!textToImageModel || !imageEditModel || !videoModel) throw new Error("必须确认文生图、图像编辑和视频三条工作流");
  if (videoModel === defaultWorkflowKeys.rtxVsrModel) throw new Error("RTX VSR 是流水线内部后期工作流，不能作为视频生成工作流");
  await resolveMediaModel(context, textToImageModel, "image");
  await resolveMediaModel(context, imageEditModel, "image");
  await resolveMediaModel(context, videoModel, "video");
  const videoMode = request.videoMode ?? "imageReferences";
  const style = await resolveDramaStyle(context, language, request.styleKey ?? (typeof values.styleKey === "string" ? values.styleKey : undefined), request.stylePrompt);
  const toNumber = (value: unknown, fallback: number) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  };
  const outputDirectory = String(request.outputDirectory ?? values.outputDirectory ?? defaults.defaultOutputDirectory).trim();
  const videoResolution = String(request.videoResolution ?? (typeof values.videoResolution === "string" ? values.videoResolution : "")).trim();
  const videoExecution = request.videoExecution ?? (values.videoExecution === "longVideo" ? "longVideo" : defaults.defaultVideoExecution);
  const longVideoQuality = request.longVideoQuality ?? (values.longVideoQuality === "turbo4" ? "turbo4" : defaults.defaultLongVideoQuality);
  const audioMode = request.audioMode ?? (values.audioMode === "tts" || values.audioMode === "none" ? values.audioMode : defaults.defaultAudioMode);
  const ttsModel = request.ttsModel ?? (typeof values.ttsModel === "string" && values.ttsModel.trim() ? values.ttsModel.trim() : defaults.defaultTtsModel);
  const voiceDesignModel = request.voiceDesignModel ?? (typeof values.voiceDesignModel === "string" && values.voiceDesignModel.trim() ? values.voiceDesignModel.trim() : defaults.defaultVoiceDesignModel);
  const workbenchBaseUrl = request.workbenchBaseUrl ?? (typeof values.workbenchBaseUrl === "string" && values.workbenchBaseUrl.trim() ? values.workbenchBaseUrl.trim() : defaults.defaultWorkbenchBaseUrl) ?? `http://127.0.0.1:${process.env.SOLODRAMA_SERVER_PORT || 3000}`;
  return batchConfigSchema.parse({
    themeId: theme?.id ?? "scriptAdaptation",
    creativeSkill: "longDramaWorkflow",
    creativeSkillVersion: request.creativeSkillVersion,
    ...(scriptText ? { scriptText } : {}),
    ...(scriptPath ? { scriptPath } : {}),
    ...(sourceDirectory ? { sourceDirectory } : {}),
    language,
    dramaCount: request.dramaCount ?? toNumber(values.dramaCount, defaults.defaultDramaCount),
    episodesPerDrama: request.episodesPerDrama ?? toNumber(values.episodesPerDrama, defaults.defaultEpisodesPerDrama),
    episodeSeconds: request.episodeSeconds ?? defaults.defaultEpisodeSeconds,
    shotsPerEpisode: request.shotsPerEpisode ?? defaults.defaultShotsPerEpisode,
    shotsPerVideoTask: request.shotsPerVideoTask ?? toNumber(values.shotsPerVideoTask, defaults.defaultShotsPerVideoTask),
    outputDirectory,
    styleKey: style.styleKey,
    stylePrompt: style.stylePrompt,
    textToImageModel,
    imageEditModel,
    videoModel,
    videoMode,
    ...(videoResolution ? { videoResolution } : {}),
    videoExecution,
    longVideoQuality,
    audioMode,
    ...(ttsModel ? { ttsModel } : {}),
    ...(voiceDesignModel ? { voiceDesignModel } : {}),
    workbenchBaseUrl,
    videoDuration: request.videoDuration ?? toNumber(values.videoDuration, defaults.defaultVideoDuration),
    videoRatio: "9:16",
    width: defaults.defaultWidth,
    height: defaults.defaultHeight,
    fps: request.fps ?? defaults.defaultFps,
    concurrency: request.concurrency ?? toNumber(values.concurrency, defaults.defaultConcurrency),
    instanceIds: request.instanceIds ?? [],
    signedRightsPath: request.signedRightsPath ?? (typeof values.signedRightsPath === "string" && values.signedRightsPath.trim() ? values.signedRightsPath.trim() : undefined),
  });
}

async function writePlanFile(context: ToolContext, directory: string, plan: DramaPlan) {
  const path = `${directory}/.solodrama/tiktokDramaCenter/plan.json`;
  const absolute = await context.resolvePath(path);
  await context.files.mkdir(dirname(absolute), true);
  await writeAtomic(absolute, `${JSON.stringify(plan, null, 2)}\n`);
  return path;
}

async function readPlanFile(context: ToolContext, path: string) {
  const absolute = await context.resolvePath(path, true);
  return dramaPlanSchema.parse(JSON.parse((await context.files.readFile(absolute, true, { maxBytes: 64 * 1024 * 1024 })).toString("utf8")));
}

function episodeReviewWarnings(episode: DramaPlan["episodes"][number], config: z.infer<typeof batchConfigSchema>) {
  const warnings: string[] = [];
  const duration = episode.shots.reduce((sum, shot) => sum + shot.duration, 0);
  const average = duration / Math.max(1, episode.shots.length);
  const targetSeconds = config.episodeSeconds;
  if (episode.shots.length < 4) warnings.push(`第 ${episode.number} 集目前只有 ${episode.shots.length} 个镜头，建议核对节奏是否足够表达情节。`);
  if (Math.abs(duration - targetSeconds) > Math.max(10, targetSeconds * 0.15)) warnings.push(`第 ${episode.number} 集镜头总时长 ${duration.toFixed(2)} 秒，建议控制在 ${targetSeconds} 秒左右（可审核后调整，不阻断生产）。`);
  const longShots = episode.shots.filter(shot => shot.duration > 6);
  if (longShots.length) warnings.push(`第 ${episode.number} 集有 ${longShots.length} 个镜头超过建议的 6 秒，最长 ${Math.max(...longShots.map(shot => shot.duration)).toFixed(2)} 秒；可保留，当前不阻断。`);
  if (average < 2 || average > 3) warnings.push(`第 ${episode.number} 集平均镜头时长 ${average.toFixed(2)} 秒，建议保持在 2–3 秒左右；可审核后调整，不阻断生产。`);
  const content = [episode.title, episode.synopsis, episode.script, ...episode.shots.flatMap(shot => [shot.prompt, shot.negativePrompt, shot.dialogue, shot.subtitle, shot.camera, shot.action])].join("\n");
  if (/placeholder|待完善|待补|占位|\b(?:TBD|TODO)\b/i.test(content)) warnings.push(`第 ${episode.number} 集包含待完善标记，建议在发布前替换为正式内容。`);
  if (episode.synopsis.trim().length < 80) warnings.push(`第 ${episode.number} 集 synopsis 较短，建议补充冲突、升级与结尾钩子。`);
  if (episode.script.trim().length < 120) warnings.push(`第 ${episode.number} 集 script 较短，建议确认剧本完整性。`);
  for (const shot of episode.shots) {
    if (!shot.prompt.trim()) warnings.push(`第 ${episode.number} 集第 ${shot.number} 镜缺少画面提示词。`);
    if (!shot.action.trim()) warnings.push(`第 ${episode.number} 集第 ${shot.number} 镜缺少动作描述。`);
    if (!shot.camera.trim() && !shot.shotSize?.trim() && !shot.cameraAngle?.trim() && !shot.cameraMovement?.trim()) warnings.push(`第 ${episode.number} 集第 ${shot.number} 镜缺少机位描述。`);
  }
  return warnings;
}

function episodeSequenceWarnings(episodes: DramaPlan["episodes"], expectedEpisodes: number) {
  const rawNumbers = episodes.map(episode => episode.number);
  const warnings: string[] = [];
  if (new Set(rawNumbers).size !== rawNumbers.length) warnings.push("制作计划存在重复集数，已按最后一次提交的版本保留。");
  const sorted = [...new Set(rawNumbers)].sort((left, right) => left - right);
  const missing: number[] = [];
  for (let number = 1; number <= Math.max(expectedEpisodes, ...sorted, 0); number++) if (!sorted.includes(number)) missing.push(number);
  if (missing.length) warnings.push(`当前计划未包含第 ${missing.slice(0, 20).join("、")}${missing.length > 20 ? " 等" : ""} 集；可先生产已有剧集，稍后继续补齐。`);
  if (sorted.length !== expectedEpisodes) warnings.push(`当前共 ${sorted.length} 集，批次目标为 ${expectedEpisodes} 集；仅作进度提示，不阻断生产。`);
  return warnings;
}

function planReviewWarnings(plan: DramaPlan, config: z.infer<typeof batchConfigSchema>) {
  return [
    ...episodeSequenceWarnings(plan.episodes, config.episodesPerDrama),
    ...(plan.stylePrompt.trim() ? [] : ["制作计划尚未填写统一画风提示词，建议确认项目画风。"]),
    ...plan.episodes.flatMap(episode => episodeReviewWarnings(episode, config)),
  ];
}

async function writeReviewChecklist(context: ToolContext, directory: string, plan: DramaPlan, config: z.infer<typeof batchConfigSchema>) {
  const warnings = planReviewWarnings(plan, config);
  const path = `${directory}/00-创作/审核清单.md`;
  const absolute = await context.resolvePath(path);
  await context.files.mkdir(dirname(absolute), true);
  const lines = [
    `# ${plan.title} 审核与修改清单`,
    "",
    `- 当前剧集：${plan.episodes.length} / ${config.episodesPerDrama} 集`,
    `- 目标单集时长：${config.episodeSeconds} 秒`,
    `- 审核时间：${new Date().toISOString()}`,
    "",
    "> 以下内容均为审核提示，不构成生产门禁。可以保留当前版本继续生成，也可以修改后重新保存。",
    "",
    "## 自动检查提示",
    "",
    ...(warnings.length ? warnings.map(item => `- ${item}`) : ["- 当前未发现需要特别提示的问题。"]),
    "",
    "## 节奏建议（非门禁）",
    "",
    "- 单镜建议不超过 6 秒；剧情确有需要时可以保留更长镜头。",
    "- 单集平均镜头时长建议在 2–3 秒左右。",
    "- 单个视频任务一般按 8–12 秒相邻镜头分组，同时兼顾所选模型的时长能力。",
    `- 每集一般控制在 ${config.episodeSeconds} 秒左右（插件默认建议 65 秒），可按剧本和用户要求调整。`,
    "",
    "## 人工审核控制点",
    "",
    "- 核对剧本主线、人物动机、分集钩子和结尾悬念。",
    "- 核对角色、场景、道具、画风和时长是否符合当前项目要求。",
    "- 需要修改时，可重新调用 saveTikTokDramaPlan / saveTikTokDramaEpisodes 覆盖对应内容。",
    "- 确认无需修改后，可直接调用 runTikTokDramaProduction 继续生产。",
  ];
  await writeAtomic(absolute, `${lines.join("\n")}\n`);
  return { path, warnings };
}

function splitText(value: string, parts: number) {
  const words = value.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return Array.from({ length: parts }, () => "");
  const result: string[] = [];
  let offset = 0;
  for (let index = 0; index < parts; index++) {
    const remainingWords = words.length - offset;
    const remainingParts = parts - index;
    const take = Math.ceil(remainingWords / remainingParts);
    result.push(words.slice(offset, offset + take).join(" "));
    offset += take;
  }
  return result;
}

function splitEpisodeShots(episode: DramaPlan["episodes"][number], targetSeconds?: number, maxSeconds?: number) {
  const splitLimit = maxSeconds ?? targetSeconds;
  if (!splitLimit) return episode;
  const microShots: DramaPlan["episodes"][number]["shots"] = [];
  for (const source of episode.shots) {
    const desired = Math.max(0.5, targetSeconds ?? splitLimit);
    const parts = source.duration > splitLimit ? Math.max(2, Math.ceil(source.duration / desired)) : 1;
    const baseDuration = source.duration / parts;
    const dialogueParts = splitText(source.dialogue, parts);
    const actionParts = splitText(source.action, parts);
    for (let index = 0; index < parts; index++) {
      const duration = Number(baseDuration.toFixed(3));
      microShots.push({
        ...source,
        number: microShots.length + 1,
        duration,
        prompt: parts > 1 ? `${source.prompt}\nContinuation ${index + 1}/${parts} of the same shot; preserve continuity.` : source.prompt,
        dialogue: dialogueParts[index] ?? "",
        subtitle: dialogueParts[index] ?? "",
        camera: source.camera,
        action: actionParts[index] || source.action,
      });
    }
  }
  let cursor = 0;
  const script = microShots.map(shot => {
    const start = cursor;
    cursor += shot.duration;
    return `SHOT ${shot.number} (${start.toFixed(2)}-${cursor.toFixed(2)}s): ${shot.dialogue || shot.action}`;
  }).join("\n");
  return { ...episode, script, shots: microShots };
}

function batchSummary(state: Awaited<ReturnType<typeof requireBatchState>>) {
  return {
    id: state.id,
    status: state.status,
    language: state.config.language,
    themeId: state.config.themeId,
    creativeSkill: state.config.creativeSkill ?? "legacyTheme",
    creativeSkillVersion: state.config.creativeSkillVersion ?? "legacy",
    source: state.config.scriptPath ? "scriptPath" : state.config.sourceDirectory ? "sourceDirectory" : state.config.scriptText ? "scriptText" : state.config.themeId === "scriptAdaptation" ? "script" : "theme",
    scriptPath: state.config.scriptPath,
    sourceDirectory: state.config.sourceDirectory,
    dramaCount: state.config.dramaCount,
    episodesPerDrama: state.config.episodesPerDrama,
    episodeSeconds: state.config.episodeSeconds,
    shotsPerEpisode: state.config.shotsPerEpisode,
    outputDirectory: state.config.outputDirectory,
    textToImageModel: state.config.textToImageModel,
    imageEditModel: state.config.imageEditModel,
    videoModel: state.config.videoModel,
    videoMode: state.config.videoMode,
    videoResolution: state.config.videoResolution,
    styleKey: state.config.styleKey,
    stylePrompt: state.config.stylePrompt,
    concurrency: state.config.concurrency,
    instanceIds: state.config.instanceIds,
    rightsStatus: state.config.signedRightsPath ? "provided" : "unsigned",
    currentIndex: state.currentIndex,
    dramas: state.dramas.map(item => ({ index: item.index, title: item.title, status: item.status, directory: item.directory, error: item.error })),
  };
}

type SupervisorAction = "continue" | "recover" | "blocked" | "done";

function batchProgress(state: BatchState) {
  const completedDramas = state.dramas.filter(item => item.status === "delivered").length;
  const failedDramas = state.dramas.filter(item => item.status === "failed").length;
  const plannedDramas = state.dramas.filter(item => item.status !== "delivered" && !!item.planPath).length;
  const unplannedDramas = state.dramas.filter(item => item.status !== "delivered" && !item.planPath).length;
  const total = state.dramas.length;
  const remainingDramas = total - completedDramas;
  return { total, completedDramas, remainingDramas, failedDramas, plannedDramas, unplannedDramas };
}

function supervisorDecision(state: BatchState, override: { nextAction?: SupervisorAction; nextTool?: string | null; reason?: string; nextDramaIndex?: number | null } = {}) {
  const nextDrama = state.dramas.find(item => item.status !== "delivered") ?? null;
  const counts = batchProgress(state);
  let nextAction: SupervisorAction = "done";
  let nextTool: string | null = null;
  let reason = "全部短剧已交付，可以汇总最终产物。";
  if (nextDrama) {
    if (state.status === "paused") {
      nextAction = "blocked";
      reason = "批次已由用户暂停；收到继续指令后再调用 runTikTokDramaProduction 从断点恢复。";
    } else if (nextDrama.planPath) {
      nextAction = nextDrama.status === "failed" ? "recover" : "continue";
      nextTool = "runTikTokDramaProduction";
      reason = nextAction === "recover"
        ? `第 ${nextDrama.index} 部存在可恢复断点，立即再次调用 runTikTokDramaProduction（dramaIndex=${nextDrama.index}），不要等待用户确认。`
        : `第 ${nextDrama.index} 部制作计划已就绪，调用 runTikTokDramaProduction（dramaIndex=${nextDrama.index}）继续生产。`;
    } else {
      nextAction = "continue";
      nextTool = "getShortDramaCreationSkill";
      reason = `第 ${nextDrama.index} 部尚未保存制作计划。先调用 getShortDramaCreationSkill 读取 longDramaWorkflow 完成剧本、分镜、运镜和视频提示词，再调用 saveTikTokDramaPlan；插件不代替创作，也不要直接开始媒体生产。`;
    }
  }
  if (override.nextAction) nextAction = override.nextAction;
  if (override.nextTool !== undefined) nextTool = override.nextTool;
  if (override.reason) reason = override.reason;
  const nextDramaIndex = override.nextDramaIndex !== undefined ? override.nextDramaIndex : nextDrama?.index ?? null;
  return {
    batchStatus: state.status,
    nextAction,
    nextTool,
    nextDramaIndex,
    continueWithoutUserConfirmation: nextAction === "continue" || nextAction === "recover",
    reason,
    ...counts,
    progress: {
      completed: counts.completedDramas,
      total: counts.total,
      remaining: counts.remainingDramas,
      failed: counts.failedDramas,
      planned: counts.plannedDramas,
      unplanned: counts.unplannedDramas,
      percent: counts.total ? Math.round(counts.completedDramas / counts.total * 100) : 100,
    },
  };
}

function errorChain(error: unknown) {
  const chain: unknown[] = [];
  let current: unknown = error;
  for (let depth = 0; current && depth < 8; depth += 1) {
    chain.push(current);
    current = typeof current === "object" && current !== null ? (current as { cause?: unknown }).cause : undefined;
  }
  return chain;
}

function isBlockedProductionError(error: unknown) {
  for (const item of errorChain(error)) {
    if (!item || typeof item !== "object") continue;
    const status = Number((item as { status?: unknown }).status);
    if (status === 400 || status === 401 || status === 402 || status === 403 || status === 404) return true;
    const message = item instanceof Error ? item.message : String(item);
    if (/未配置\s*SOLODRAMA_BAIDU_REMOTE_ROOT|当前宿主不支持|当前宿主未连接|当前工作区无法使用 Production|找不到可用的(?:图片|视频|音频)?工作流|找不到 Tela|Tela (?:模型目录|底模|Turbo LoRA)不存在|请先.*API Key|不兼容当前工作流|尚未初始化|ENOENT|未登录|无权限|权限不足|授权.*(?:失效|失败|过期)/i.test(message)) return true;
  }
  return false;
}

function toolJson(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }], details: value };
}

const creativeSkillSchema = z.strictObject({
  path: z.string().trim().min(1).max(4096).default("SKILL.md"),
});

async function startDramaBatch(context: ToolContext, toolCallId: string, params: unknown, signal?: AbortSignal) {
  const request = startSchema.parse(params);
  const existing = await loadBatchState(context);
  if (existing && !request.replaceExisting) throw new Error(`已存在批次 ${existing.id}，请继续现有批次或明确设置 replaceExisting=true`);
  const config = await resolveStartConfig(context, request, toolCallId, signal);
  if (config.signedRightsPath) {
    const absolute = await context.resolvePath(config.signedRightsPath, true);
    await context.files.access(absolute, true);
  }
  const state = createBatchState(config);
  state.status = "running";
  const saved = await saveBatchState(context, state);
  const value = {
    ...batchSummary(saved),
    ...supervisorDecision(saved),
    stage: "awaiting_creative_plan",
    message: "用户提供的剧本来源已登记。下一步必须先调用 getShortDramaCreationSkill 读取 longDramaWorkflow，由 Agent 完成剧本理解、分集、资产、分镜、运镜、视频提示词和视频任务后保存计划；不要跳过创作直接开始生产。",
  };
  return toolJson(value);
}

const plugin: ToolPlugin = {
  validateConfig: config => configSchema.parse(config),
  createTools(context) {
    const defaults = configSchema.parse(context.config);
    const tools: ToolDefinition[] = [{
      name: "listTikTokDramaThemes",
      label: "列出短剧题材（旧版兼容）",
      description: "列出插件内置的 21 个旧版题材及其编号。仅在没有用户剧本且用户明确选择旧版题材流程时参考；新流程先使用用户剧本并读取 longDramaWorkflow。",
      parameters: z.toJSONSchema(emptySchema, { io: "input", target: "draft-07" }),
      async execute() {
        const themes = themeSkills.map((item, index) => ({ number: index + 1, id: item.id, category: item.category, label: item.label, description: item.description }));
        return { content: [{ type: "text", text: themeListText() }], details: { themes } };
      },
    }, {
      name: "listTikTokDramaModels",
      label: "列出可用媒体工作流",
      description: "列出 SoloDrama 当前可用的图片、视频和音频模型，返回 providerId::modelId，供启动流水线时选择文生图、图像编辑、视频工作流及音色设计/配音模型。",
      parameters: z.toJSONSchema(emptySchema, { io: "input", target: "draft-07" }),
      async execute() {
        if (!context.media) throw new Error("当前宿主不支持媒体模型调用");
        const models = filterGenerationModels(await context.media.listModels());
        const result = models.filter(item => item.type === "image" || item.type === "video" || item.type === "audio").map(item => { const key = `${item.providerId}::${item.modelId}`; return { type: item.type, providerId: item.providerId, providerLabel: item.providerLabel, modelId: item.modelId, label: item.label, category: item.category, key, isDefault: Object.values(defaultWorkflowKeys).includes(key as never), ratio: item.imageRatios ?? [], durations: item.durationResolutionMap ?? [] }; });
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], details: { models: result } };
      },
    }, {
      name: "startShortDramaPipeline",
      label: "启动短剧流水线",
      description: "启动短剧生产监督批次。优先传入用户提供的剧本正文、剧本文件路径或剧本文件夹；有剧本时不要求选题材。本工具只登记批次，不代替 Agent 创作；返回 nextAction=continue 后必须立即调用 getShortDramaCreationSkill 读取 v1.1.1.8 longDramaWorkflow，由 Agent 完成创作计划，插件负责后续调度、断点、同步和发行。旧名称 startTikTokDramaBatch 继续兼容。",
      promptSnippet: "用户给出剧本、剧本路径或剧本文件夹时先用本工具登记来源；随后按返回的 nextTool 立即读取 longDramaWorkflow。不要跳过创作直接调用生产。",
      parameters: z.toJSONSchema(startSchema, { io: "input", target: "draft-07" }),
      executionMode: "sequential",
      async execute(id, params, signal) {
        return startDramaBatch(context, id, params, signal);
      },
    }, {
      name: "startTikTokDramaBatch",
      label: "启动短剧流水线",
      description: "兼容旧名称的短剧流水线启动入口。新调用优先使用 startShortDramaPipeline；参数和批次状态与新版一致。",
      promptSnippet: "启动前一次性确认配置；启动后按 nextAction/nextTool 持续执行，不逐部询问。",
      parameters: z.toJSONSchema(startSchema, { io: "input", target: "draft-07" }),
      executionMode: "sequential",
      async execute(id, params, signal) {
        return startDramaBatch(context, id, params, signal);
      },
    }, {
      name: "getShortDramaCreationSkill",
      label: "读取长篇短剧创作技能",
      description: "读取默认 v1.1.1.8 长篇短剧制作技能 longDramaWorkflow 的 SKILL.md 或指定资料。剧本理解、分集、资产、导演、分镜、运镜和视频提示词必须由 Agent 按该技能完成；插件只承担批次、调度、断点、同步和发行。",
      promptSnippet: "创作前先读取 SKILL.md，再按技能要求读取 references，并把创作结果写入 saveTikTokDramaPlan / saveTikTokDramaEpisodes。不要把插件题材摘要当成完整创作技能。",
      parameters: z.toJSONSchema(creativeSkillSchema, { io: "input", target: "draft-07" }),
      executionMode: "sequential",
      async execute(_id, params, signal) {
        if (!context.skills) throw new Error("当前宿主未提供技能读取能力，请启用 skillOperator 或恢复工作区技能");
        const request = creativeSkillSchema.parse(params);
        const result = await context.skills.read({ name: "longDramaWorkflow", path: request.path }, signal);
        const version = result.path.endsWith("SKILL.md") ? result.content.match(/^\s*version:\s*["']?([^"'\r\n]+)/m)?.[1]?.trim() ?? "unknown" : "1.1.1.8";
        const value = { defaultSkill: "长篇短剧制作技能", version, skill: result };
        return { content: [{ type: "text", text: JSON.stringify(value, null, 2) }], details: value };
      },
    }, {
      name: "getTikTokDramaThemeSkill",
      label: "读取题材 Skill（旧版兼容）",
      description: "旧版题材 Skill 兼容入口，新批次禁止调用。新流程必须先接收用户剧本并调用 getShortDramaCreationSkill 读取 longDramaWorkflow；只有用户明确要求使用旧版内置题材 Skill 或恢复旧批次时才调用本工具。",
      promptSnippet: "旧版兼容入口，默认禁止调用。新创作流程只使用 getShortDramaCreationSkill 的 longDramaWorkflow。",
      parameters: z.toJSONSchema(z.strictObject({ themeId: z.string().trim().min(1).max(128), language: languageSchema, styleKey: z.string().trim().max(128).optional(), stylePrompt: z.string().max(10000).optional(), episodesPerDrama: z.number().int().min(1).default(defaults.defaultEpisodesPerDrama), episodeSeconds: z.number().int().min(10).max(600).default(defaults.defaultEpisodeSeconds) }), { io: "input", target: "draft-07" }),
      async execute(_id, params) {
        const request = z.strictObject({ themeId: z.string().trim().min(1).max(128), language: languageSchema, styleKey: z.string().trim().max(128).optional(), stylePrompt: z.string().max(10000).optional(), episodesPerDrama: z.number().int().min(1).default(defaults.defaultEpisodesPerDrama), episodeSeconds: z.number().int().min(10).max(600).default(defaults.defaultEpisodeSeconds) }).parse(params);
        const theme = resolveTheme(request.themeId);
        if (!theme) throw new Error(`无法识别题材：${request.themeId}`);
        const state = await loadBatchState(context).catch(() => undefined);
        const style = await resolveDramaStyle(context, request.language, request.styleKey ?? state?.config.styleKey, request.stylePrompt ?? state?.config.stylePrompt);
        const language = request.language === "es" ? "拉美西语" : request.language === "zh" ? "中文" : "美式英语";
        const content = applyThemeSkillRules({ content: theme.content, language: request.language, episodeSeconds: request.episodeSeconds, styleName: style.styleName, stylePrompt: style.stylePrompt });
        return { content: [{ type: "text", text: content }], details: { themeId: theme.id, title: theme.title, language: request.language, episodesPerDrama: request.episodesPerDrama, episodeSeconds: request.episodeSeconds, styleKey: style.styleKey, styleName: style.styleName, stylePrompt: style.stylePrompt } };
      },
    }];
    return [...tools, ...createProductionTools(context, defaults)];
  },
};

export default plugin;


function archiveFolderName(index: number, title: string, state: BatchState) {
  const delivered = state.dramas.filter(item => item.deliveredAt).sort((left, right) => left.deliveredAt! - right.deliveredAt!)[0];
  const anchor = delivered?.deliveredAt ?? Date.now();
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Hong_Kong", month: "2-digit", day: "2-digit" }).formatToParts(new Date(anchor));
  const month = parts.find(part => part.type === "month")?.value ?? "01";
  const day = parts.find(part => part.type === "day")?.value ?? "01";
  const safeTitle = title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim() || `drama-${index}`;
  return `${month}${day}${String(index).padStart(2, "0")}-${safeTitle}`;
}

async function backfillDeliveredLedger(context: ToolContext, state: BatchState) {
  const remoteRoot = process.env.SOLODRAMA_BAIDU_REMOTE_ROOT?.trim().replace(/^\/+|\/+$/g, "");
  for (const job of state.dramas.filter(item => item.status === "delivered" && item.planPath)) {
    const plan = applyPlanStyle(await readPlanFile(context, job.planPath!), state.config);
    await recordDramaCompletion(context, state, job, plan, state.config, {
      remotePath: remoteRoot ? `${remoteRoot}/${archiveFolderName(job.index, plan.title, state)}` : archiveFolderName(job.index, plan.title, state),
      uploadedAt: job.deliveredAt ?? Date.now(),
    });
  }
}

function createProductionTools(context: ToolContext, defaults: z.infer<typeof configSchema>): ToolDefinition[] {
  return [{
    name: "getTikTokDramaPlan",
    label: "读取单部短剧制作计划",
    description: "读取当前批次中指定短剧的完整结构化计划，用于在保留角色、场景和道具资产的前提下重写剧情、镜头和节奏。",
    parameters: z.toJSONSchema(getPlanSchema, { io: "input", target: "draft-07" }),
    async execute(_id, params) {
      const request = getPlanSchema.parse(params);
      let state = await requireBatchState(context);
      state = await ensureBatchStyle(context, state);
      const job = request.dramaIndex ? state.dramas.find(item => item.index === request.dramaIndex) : state.dramas.find(item => item.planPath && item.status !== "delivered");
      if (!job?.planPath) throw new Error("没有可读取的短剧计划");
      return { content: [{ type: "text", text: JSON.stringify(await readPlanFile(context, job.planPath)) }], details: { job, planPath: job.planPath } };
    },
  }, {
    name: "getTikTokDramaEpisodes",
    label: "读取指定集计划",
    description: "按集数范围读取当前短剧的剧集结构，供分批改写；不会返回角色、场景、道具等大段资产字段。",
    parameters: z.toJSONSchema(getEpisodesSchema, { io: "input", target: "draft-07" }),
    async execute(_id, params) {
      const request = getEpisodesSchema.parse(params);
      const state = await requireBatchState(context);
      const job = request.dramaIndex ? state.dramas.find(item => item.index === request.dramaIndex) : state.dramas.find(item => item.planPath && item.status !== "delivered");
      if (!job?.planPath) throw new Error("没有可读取的短剧计划");
      const plan = applyPlanStyle(await readPlanFile(context, job.planPath), state.config);
      const episodes = plan.episodes.filter(episode => episode.number >= request.from && episode.number <= request.to);
      return { content: [{ type: "text", text: JSON.stringify({ title: plan.title, slug: plan.slug, stylePrompt: plan.stylePrompt, characters: plan.characters.map(item => ({ key: item.key, name: item.name })), locations: plan.locations.map(item => ({ key: item.key, name: item.name })), props: plan.props.map(item => ({ key: item.key, name: item.name })), episodes }, null, 2) }], details: { job, from: request.from, to: request.to, count: episodes.length } };
    },
  }, {
    name: "saveTikTokDramaEpisodes",
    label: "分批保存剧集改写",
    description: "分批新增或替换剧集内容，保留元数据和全部资产定义；每批最多 10 集。可先保存部分剧集，审核提示不会阻断后续生产。",
    parameters: z.toJSONSchema(saveEpisodesSchema, { io: "input", target: "draft-07" }),
    executionMode: "sequential",
    async execute(_id, params) {
      const request = saveEpisodesSchema.parse(params);
      let state = await requireBatchState(context);
      state = await ensureBatchStyle(context, state);
      const job = request.dramaIndex ? state.dramas.find(item => item.index === request.dramaIndex) : state.dramas.find(item => item.planPath && item.status !== "delivered");
      if (!job?.planPath) throw new Error("没有可保存的短剧计划");
      if (job.status === "delivered") throw new Error("已交付的剧不能覆盖制作计划");
      const plan = applyPlanStyle(await readPlanFile(context, job.planPath), state.config);
      const incoming = new Map<number, DramaPlan["episodes"][number]>();
      for (const episode of request.episodes) {
        if (incoming.has(episode.number)) throw new Error(`第 ${episode.number} 集重复`);
        incoming.set(episode.number, episode);
      }
      const merged = new Map(plan.episodes.map(episode => [episode.number, episode]));
      for (const [number, episode] of incoming) merged.set(number, episode);
      const episodes = [...merged.values()].sort((left, right) => left.number - right.number);
      const nextPlan = applyPlanStyle(dramaPlanSchema.parse({ ...plan, episodes }), state.config);
      await writePlanFile(context, job.directory, nextPlan);
      await writeDramaDocuments(context, job.directory, nextPlan, state.config);
      const review = await writeReviewChecklist(context, job.directory, nextPlan, state.config);
      const workbench = await syncDramaToWorkbench(context, job, nextPlan, state.config, await loadProgress(context, job.directory), { syncCanvas: false }).catch(error => ({ revision: 0, warnings: [error instanceof Error ? error.message : String(error)] }));
      const remainingEpisodes = Math.max(0, state.config.episodesPerDrama - episodes.length);
      const complete = remainingEpisodes === 0;
      const supervision = supervisorDecision(state, {
        nextAction: "continue",
        nextTool: complete ? "runTikTokDramaProduction" : "saveTikTokDramaEpisodes",
        nextDramaIndex: job.index,
        reason: complete
          ? `第 ${job.index} 部剧集已保存；审核清单仅作提示，可直接调用 runTikTokDramaProduction 继续生产。`
          : `第 ${job.index} 部还需补齐 ${remainingEpisodes} 集；继续按 longDramaWorkflow 创作并调用 saveTikTokDramaEpisodes，审核提示不阻断后续工作。`,
      });
      return toolJson({ dramaIndex: job.index, updatedEpisodes: [...incoming.keys()], totalEpisodes: episodes.length, totalShots: episodes.reduce((sum, episode) => sum + episode.shots.length, 0), complete, remainingEpisodes, review, workbenchRevision: workbench.revision, workbenchWarnings: workbench.warnings, ...supervision });
    },
  }, {
    name: "splitTikTokDramaShots",
    label: "按需拆分过长镜头",
    description: "可选的镜头时长调整工具。仅在显式传入 targetSeconds 或 maxSeconds 时拆分对应镜头，保留原提示词、机位和动作语义，不再统一改成 3 秒或强制近景。",
    parameters: z.toJSONSchema(splitShotsSchema, { io: "input", target: "draft-07" }),
    executionMode: "sequential",
    async execute(_id, params) {
      const request = splitShotsSchema.parse(params);
      let state = await requireBatchState(context);
      const job = request.dramaIndex ? state.dramas.find(item => item.index === request.dramaIndex) : state.dramas.find(item => item.planPath && item.status !== "delivered");
      if (!job?.planPath) throw new Error("没有可拆分的短剧计划");
      state = await ensureBatchStyle(context, state);
      const plan = applyPlanStyle(await readPlanFile(context, job.planPath), state.config);
      const previousShotCount = plan.episodes.reduce((sum, episode) => sum + episode.shots.length, 0);
      if (!request.targetSeconds && !request.maxSeconds) {
        const shotCount = previousShotCount;
        return { content: [{ type: "text", text: JSON.stringify({ dramaIndex: job.index, skipped: true, reason: "未指定 targetSeconds 或 maxSeconds，保留全部镜头原时长", previousShotCount, shotCount }, null, 2) }], details: { job, skipped: true, previousShotCount, shotCount } };
      }
      const episodes = plan.episodes.map(episode => splitEpisodeShots(episode, request.targetSeconds, request.maxSeconds));
      const nextConfig = batchConfigSchema.parse({ ...state.config, shotsPerEpisode: Math.max(...episodes.map(item => item.shots.length)) });
      const nextPlan = applyPlanStyle(dramaPlanSchema.parse({ ...plan, episodes }), nextConfig);
      await writePlanFile(context, job.directory, nextPlan);
      await writeDramaDocuments(context, job.directory, nextPlan, nextConfig);
      const review = await writeReviewChecklist(context, job.directory, nextPlan, nextConfig);
      const reset = await resetDramaMediaProgress(context, job.directory, episodes.map(episode => episode.number));
      const updated = await editBatchState(context, next => { next.config = nextConfig; });
      const shotCount = episodes.reduce((sum, episode) => sum + episode.shots.length, 0);
      const supervision = supervisorDecision(updated, {
        nextAction: "continue",
        nextTool: "runTikTokDramaProduction",
        nextDramaIndex: job.index,
        reason: "镜头拆分完成并已重置对应媒体断点；可直接继续调用 runTikTokDramaProduction。",
      });
      return toolJson({ dramaIndex: job.index, previousShotCount, shotCount, shotsPerEpisode: updated.config.shotsPerEpisode, averageSeconds: Number((episodes.reduce((sum, episode) => sum + episode.shots.reduce((value, shot) => value + shot.duration, 0), 0) / shotCount).toFixed(3)), maxSeconds: Math.max(...episodes.flatMap(episode => episode.shots.map(shot => shot.duration))), review, reset, ...supervision });
    },
  }, {
    name: "saveTikTokDramaPlan",
    label: "保存单部短剧制作计划",
    description: "先保存制作计划的元数据、角色、场景、道具和首批剧集，生成 00-创作、03-剧本、05-分镜和 06-提示词文件；其余剧集用 saveTikTokDramaEpisodes 分批补齐。",
    promptSnippet: "先保存当前已有剧本对应的制作计划；可分批补充剧集。审核清单用于检查和修改，不作为启动生产的门禁。",
    parameters: z.toJSONSchema(planRequestSchema, { io: "input", target: "draft-07" }),
    executionMode: "sequential",
    async execute(_id, params) {
      const request = planRequestSchema.parse(params);
      let state = await requireBatchState(context);
      state = await ensureBatchStyle(context, state);
      const job = request.dramaIndex ? state.dramas.find(item => item.index === request.dramaIndex) : state.dramas.find(item => item.status !== "delivered" && !item.planPath);
      if (!job) throw new Error("没有可保存计划的待制作剧集");
      if (job.status === "delivered") throw new Error("已交付的剧不能覆盖制作计划");
      const normalizedEpisodes = [...new Map(request.plan.episodes.map(episode => [episode.number, episode])).values()].sort((left, right) => left.number - right.number);
      const styledPlan = applyPlanStyle(dramaPlanSchema.parse({ ...request.plan, episodes: normalizedEpisodes }), state.config);
      const slug = (styledPlan.slug || styledPlan.title).trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "drama";
      const directory = `${state.config.outputDirectory.replaceAll("\\", "/").replace(/\/+$/, "")}/${String(job.index).padStart(3, "0")}-${slug}`;
      await ensureDramaStructure(context, directory);
      const planPath = await writePlanFile(context, directory, styledPlan);
      await writeDramaDocuments(context, directory, styledPlan, state.config);
      const review = await writeReviewChecklist(context, directory, styledPlan, state.config);
      const updated = await editBatchState(context, next => {
        const current = next.dramas.find(item => item.index === job.index)!;
        current.title = styledPlan.title;
        current.slug = slug;
        current.directory = directory;
        current.planPath = planPath;
        current.status = "planning";
        current.updatedAt = Date.now();
        next.currentIndex = job.index - 1;
      });
      const saved = updated.dramas.find(item => item.index === job.index)!;
      const workbench = await syncDramaToWorkbench(context, saved, styledPlan, state.config, await loadProgress(context, saved.directory), { syncCanvas: false }).catch(error => ({ revision: 0, warnings: [error instanceof Error ? error.message : String(error)] }));
      const remainingEpisodes = Math.max(0, state.config.episodesPerDrama - styledPlan.episodes.length);
      const complete = remainingEpisodes === 0;
      const supervision = supervisorDecision(updated, {
        nextAction: "continue",
        nextTool: complete ? "runTikTokDramaProduction" : "saveTikTokDramaEpisodes",
        nextDramaIndex: saved.index,
        reason: complete
          ? `第 ${saved.index} 部计划已保存；审核清单仅作提示，可直接调用 runTikTokDramaProduction 继续生产。`
          : `第 ${saved.index} 部还需补齐 ${remainingEpisodes} 集；继续按 longDramaWorkflow 创作并调用 saveTikTokDramaEpisodes，审核提示不阻断后续工作。`,
      });
      return toolJson({ dramaIndex: saved.index, title: saved.title, directory: saved.directory, planPath: saved.planPath, complete, remainingEpisodes, review, workbenchRevision: workbench.revision, workbenchWarnings: workbench.warnings, ...supervision });
    },
  }, {
    name: "syncTikTokDramaWorkbench",
    label: "同步制作内容到工作台",
    description: "把当前短剧计划、剧本、角色、场景、道具、分镜、视频分组 Take 和画布索引同步到工作台 Production 文档。不启动媒体生成，不删除资产或 taskId。",
    parameters: z.toJSONSchema(syncWorkbenchSchema, { io: "input", target: "draft-07" }),
    executionMode: "sequential",
    async execute(_id, params) {
      const request = syncWorkbenchSchema.parse(params);
      let state = await requireBatchState(context);
      state = await ensureBatchStyle(context, state);
      const job = request.dramaIndex ? state.dramas.find(item => item.index === request.dramaIndex) : state.dramas.find(item => item.planPath && item.status !== "delivered");
      if (!job?.planPath) throw new Error("没有可同步的短剧计划");
      const plan = applyPlanStyle(await readPlanFile(context, job.planPath), state.config);
      const progress = await loadProgress(context, job.directory);
      const result = await syncDramaToWorkbench(context, job, plan, state.config, progress);
      return { content: [{ type: "text", text: JSON.stringify({ dramaIndex: job.index, title: plan.title, ...result }, null, 2) }], details: { job, plan, sync: result } };
    },
  }, {
    name: "runTikTokDramaProduction",
    label: "监督并执行短剧生产",
    description: "只执行 Agent/longDramaWorkflow 已保存的制作计划：同步工作台，调用所选媒体工作流（ComfyUI 或 Tela）生成资产、分组视频、字幕、逐集母版和封面，每集完成后回写工作台 Take 和画布索引。插件不创作剧本、分镜、运镜或视频提示词；审核提示只记录控制点，不阻断执行；返回 nextAction 供持续监督循环。",
    promptSnippet: "仅执行已由 Agent/longDramaWorkflow 保存的计划。nextAction=recover 时立即用返回的 dramaIndex 再次调用本工具，不等待用户确认；nextAction 为 blocked 或 done 时才停止。",
    parameters: z.toJSONSchema(runSchema, { io: "input", target: "draft-07" }),
    executionMode: "sequential",
    async execute(_id, params, signal, _onUpdate, executionContext) {
      const request = runSchema.parse(params);
      let state = await requireBatchState(context);
      state = await ensureBatchStyle(context, state);
      await backfillDeliveredLedger(context, state);
      const job = request.dramaIndex
        ? state.dramas.find(item => item.index === request.dramaIndex)
        : state.dramas.find(item => item.status !== "delivered");
      if (!job) return toolJson({ ...batchSummary(state), ...supervisorDecision(state), message: "全部短剧已交付，可以汇总最终产物。" });
      if (job.status === "delivered") {
        return toolJson({ dramaIndex: job.index, title: job.title, status: job.status, ...supervisorDecision(state) });
      }
      if (!job.planPath) {
        const decision = supervisorDecision(state, {
          nextAction: "continue",
          nextTool: "getShortDramaCreationSkill",
          nextDramaIndex: job.index,
          reason: `第 ${job.index} 部尚未保存制作计划。先调用 getShortDramaCreationSkill 读取 longDramaWorkflow 完成剧本、分镜、运镜和视频提示词，再调用 saveTikTokDramaPlan；不要由插件代替创作，也不要直接开始媒体生产。`,
        });
        return toolJson({ dramaIndex: job.index, title: job.title, status: job.status, ...decision });
      }
      const controller = new AbortController();
      let stage = "initializing";
      controllers.set(state.id, controller);
      const activeSignal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
      const plan = applyPlanStyle(await readPlanFile(context, job.planPath), state.config);
      const review = await writeReviewChecklist(context, job.directory, plan, state.config);
      try {
        await editBatchState(context, next => {
          const current = next.dramas.find(item => item.index === job.index)!;
          current.status = "generating";
          current.error = undefined;
          current.startedAt ??= Date.now();
          current.updatedAt = Date.now();
          next.status = "running";
        });
        stage = "sync-workbench";
        await syncDramaToWorkbench(context, job, plan, state.config, await loadProgress(context, job.directory));
        stage = "generate-media";
        const result = await generateDramaMedia(context, job, plan, state.config, async stage => {
          await editBatchState(context, next => {
            const current = next.dramas.find(item => item.index === job.index)!;
            current.status = stage;
            current.updatedAt = Date.now();
          });
        }, activeSignal, async () => {
          await syncDramaToWorkbench(context, job, plan, state.config, await loadProgress(context, job.directory));
        });
        stage = "package-release";
        const release = await packageDramaRelease(context, job.directory, plan, state.config, result.progress, activeSignal, executionContext as BrowserExecutionContext);
        stage = "archive-release";
        const archive = await archiveDramaRelease(context, job.directory, archiveFolderName(job.index, plan.title, state), activeSignal);
        await recordDramaCompletion(context, state, job, plan, state.config, archive);
        await syncDramaToWorkbench(context, job, plan, state.config, result.progress);
        state = await editBatchState(context, next => {
          const current = next.dramas.find(item => item.index === job.index)!;
          current.status = "delivered";
          current.deliveredAt = Date.now();
          current.updatedAt = Date.now();
          next.currentIndex = job.index;
          next.status = next.dramas.every(item => item.status === "delivered") ? "completed" : "running";
        });
        const delivered = state.dramas.find(item => item.index === job.index)!;
        return toolJson({ dramaIndex: delivered.index, title: delivered.title, status: delivered.status, review, release, archive, ...supervisorDecision(state) });
      } catch (error) {
        const aborted = activeSignal.aborted;
        const message = error instanceof Error ? error.message : String(error);
        const blocked = aborted || isBlockedProductionError(error);
        try {
          const diagnosticPath = ".solodrama/tiktokDramaCenter/lastError.json";
          await context.files.mkdir(await context.resolvePath(".solodrama/tiktokDramaCenter"), true);
          await writeAtomic(await context.resolvePath(diagnosticPath), `${JSON.stringify({ stage, message, stack: error instanceof Error ? error.stack : undefined, at: Date.now() }, null, 2)}\n`);
        } catch {}
        state = await editBatchState(context, next => {
          const current = next.dramas.find(item => item.index === job.index);
          if (current) { current.status = aborted ? "planning" : "failed"; current.error = aborted ? "生产已停止，可重新运行继续" : message; current.updatedAt = Date.now(); }
          next.status = aborted ? "paused" : blocked ? "failed" : "running";
          next.updatedAt = Date.now();
        });
        const decision = supervisorDecision(state, blocked ? {
          nextAction: "blocked",
          nextTool: null,
          nextDramaIndex: job.index,
          reason: aborted ? "用户已停止本批次；已有产物和断点均保留，收到继续指令后再恢复。" : `第 ${job.index} 部遇到不可自动恢复的问题：${message}`,
        } : {
          nextAction: "recover",
          nextTool: "runTikTokDramaProduction",
          nextDramaIndex: job.index,
          reason: `第 ${job.index} 部存在可恢复断点，其他可执行任务已经继续执行。立即再次调用 runTikTokDramaProduction（dramaIndex=${job.index}），不要等待用户确认，也不要通过重置断点绕过。`,
        });
        return toolJson({ dramaIndex: job.index, title: job.title, status: aborted ? "paused" : "failed", error: message, stage, review, ...decision });
      } finally {
        controllers.delete(state.id);
      }
    },
  }, {
    name: "getTikTokDramaBatch",
    label: "读取短剧流水线状态",
    description: "读取当前批次、逐部状态和下一部待制作剧，并返回 nextAction、nextTool、continueWithoutUserConfirmation 与进度。用于断点恢复和持续生产监督循环。",
    parameters: z.toJSONSchema(emptySchema, { io: "input", target: "draft-07" }),
    async execute() {
      const state = await requireBatchState(context);
      const summary = batchSummary(state);
      const next = state.dramas.find(item => item.status !== "delivered") ?? null;
      return toolJson({ ...summary, ...supervisorDecision(state), next });
    },
  }, {
    name: "setTikTokDramaRightsDocument",
    label: "登记签章权利声明",
    description: "登记用户提供的已签章权利声明路径。只记录并复制文件，不核验签章真实性。留空批次时交付包会生成未签章版本。",
    parameters: z.toJSONSchema(rightsSchema, { io: "input", target: "draft-07" }),
    executionMode: "sequential",
    async execute(_id, params) {
      const request = rightsSchema.parse(params);
      const absolute = await context.resolvePath(request.path, true);
      await context.files.access(absolute, true);
      const state = await editBatchState(context, next => {
        next.config.signedRightsPath = request.path.replaceAll("\\", "/");
        next.config = batchConfigSchema.parse(next.config);
      });
      return { content: [{ type: "text", text: JSON.stringify({ signedRightsPath: state.config.signedRightsPath }, null, 2) }], details: { signedRightsPath: state.config.signedRightsPath } };
    },
  }, {
    name: "setTikTokDramaInstances",
    label: "设置多实例调度",
    description: "设置本批次允许使用的 ComfyUI 实例 ID 列表。设置后按任务序号轮转派发；留空则交给云端 ComfyUI Hub 按优先级、兼容性和队列自动选择实例。",
    parameters: z.toJSONSchema(instancesSchema, { io: "input", target: "draft-07" }),
    executionMode: "sequential",
    async execute(_id, params) {
      const request = instancesSchema.parse(params);
      const state = await editBatchState(context, next => { next.config.instanceIds = [...new Set(request.instanceIds)]; });
      return { content: [{ type: "text", text: JSON.stringify({ instanceIds: state.config.instanceIds }, null, 2) }], details: { instanceIds: state.config.instanceIds } };
    },
  }, {
    name: "setTikTokDramaModels",
    label: "切换当前批次工作流",
    description: "切换当前批次后续任务使用的文生图、图像编辑、视频工作流或视频分辨率（例如 Tela 的 480P/768P/1088P），不改动已生成资产和计划。传入 providerId::modelId，工具会校验工作流类型。",
    parameters: z.toJSONSchema(modelsSchema, { io: "input", target: "draft-07" }),
    executionMode: "sequential",
    async execute(_id, params) {
      const request = modelsSchema.parse(params);
      const requestedVideoModel = request.videoModel ? normalizeWorkflowKey(request.videoModel) : undefined;
      if (requestedVideoModel === defaultWorkflowKeys.rtxVsrModel) throw new Error("RTX VSR 是流水线内部后期工作流，不能作为视频生成工作流");
      await requireBatchState(context);
      const textToImage = request.textToImageModel ? await resolveMediaModel(context, request.textToImageModel, "image") : undefined;
      const imageEdit = request.imageEditModel ? await resolveMediaModel(context, request.imageEditModel, "image") : undefined;
      const video = requestedVideoModel ? await resolveMediaModel(context, requestedVideoModel, "video") : undefined;
      const patch = {
        ...(textToImage ? { textToImageModel: `${textToImage.providerId}::${textToImage.modelId}` } : {}),
        ...(imageEdit ? { imageEditModel: `${imageEdit.providerId}::${imageEdit.modelId}` } : {}),
        ...(video ? { videoModel: `${video.providerId}::${video.modelId}` } : {}),
        ...(request.videoMode ? { videoMode: request.videoMode } : {}),
        ...(request.videoResolution ? { videoResolution: request.videoResolution } : {}),
      };
      const updated = await editBatchState(context, next => { next.config = batchConfigSchema.parse({ ...next.config, ...patch }); });
      return { content: [{ type: "text", text: JSON.stringify({ textToImageModel: updated.config.textToImageModel, imageEditModel: updated.config.imageEditModel, videoModel: updated.config.videoModel, videoMode: updated.config.videoMode, videoResolution: updated.config.videoResolution }, null, 2) }], details: { config: updated.config } };
    },
  }, {
    name: "setTikTokDramaVideoGrouping",
    label: "设置视频任务分组",
    description: "设置当前批次每个视频任务的目标相邻镜头数（1-10）。分组优先接近建议的 8-12 秒，同时参考所选模型的时长能力，不因单镜时长超限阻断；只更新配置，并保留资产、旧文件和全部 taskId。",
    parameters: z.toJSONSchema(videoGroupingSchema, { io: "input", target: "draft-07" }),
    executionMode: "sequential",
    async execute(_id, params) {
      const request = videoGroupingSchema.parse(params);
      const updated = await editBatchState(context, next => {
        next.config = batchConfigSchema.parse({ ...next.config, shotsPerVideoTask: request.shotsPerVideoTask });
      });
      return { content: [{ type: "text", text: JSON.stringify({ shotsPerVideoTask: updated.config.shotsPerVideoTask }, null, 2) }], details: { config: updated.config } };
    },
  }, {
    name: "resetTikTokDramaAssets",
    label: "重置 2K 资产断点",
    description: "清除角色、场景、道具和全部媒体断点，用于按新的 2K 参考图规格重新生成；保留制作计划和旧文件。",
    parameters: z.toJSONSchema(emptySchema, { io: "input", target: "draft-07" }),
    executionMode: "sequential",
    async execute() {
      const state = await requireBatchState(context);
      const job = state.dramas.find(item => item.planPath && item.status !== "delivered");
      if (!job) throw new Error("没有可重置资产的短剧");
      const result = await resetDramaAssets(context, job.directory);
      return { content: [{ type: "text", text: JSON.stringify({ dramaIndex: job.index, ...result }, null, 2) }], details: { job, ...result } };
    },
  }, {
    name: "resetTikTokDramaMediaProgress",
    label: "重置单部媒体断点",
    description: "仅清除当前剧明确指定的集数的镜头图、视频、成片和封面断点，保留角色、场景、道具资产及任务记录；旧文件不删除。生产报错时不得自动调用；必须逐集指定 episodeNumbers，禁止无参数清空全部断点。",
    parameters: z.toJSONSchema(resetMediaSchema, { io: "input", target: "draft-07" }),
    executionMode: "sequential",
    async execute(_id, params) {
      const request = resetMediaSchema.parse(params);
      const state = await requireBatchState(context);
      const job = state.dramas.find(item => item.planPath && item.status !== "delivered");
      if (!job) throw new Error("没有可重置断点的短剧");
      const result = await resetDramaMediaProgress(context, job.directory, request.episodeNumbers);
      return { content: [{ type: "text", text: JSON.stringify({ dramaIndex: job.index, ...result }, null, 2) }], details: { job, ...result } };
    },
  }, {
    name: "clearTikTokDramaTask",
    label: "核对后清理单个任务断点",
    description: "仅在已人工核对供应商队列和历史、确认任务没有 promptId 且未接单时，按 taskKey 和 taskId 删除单个媒体断点。不会删除已生成文件或资产。",
    parameters: z.toJSONSchema(clearTaskSchema, { io: "input", target: "draft-07" }),
    executionMode: "sequential",
    async execute(_id, params) {
      const request = clearTaskSchema.parse(params);
      const state = await requireBatchState(context);
      const job = request.dramaIndex ? state.dramas.find(item => item.index === request.dramaIndex) : state.dramas.find(item => item.planPath && item.status !== "delivered");
      if (!job) throw new Error("没有可清理断点的短剧");
      const result = await clearDramaTask(context, job.directory, request.taskKey, request.taskId);
      return { content: [{ type: "text", text: JSON.stringify({ dramaIndex: job.index, ...result }, null, 2) }], details: { job, ...result } };
    },
  }, {
    name: "stopTikTokDramaBatch",
    label: "停止持续生产",
    description: "停止当前运行中的批次并写入暂停状态。已生成文件保留，下一次 runTikTokDramaProduction 会从断点继续。",
    parameters: z.toJSONSchema(emptySchema, { io: "input", target: "draft-07" }),
    executionMode: "sequential",
    async execute() {
      const state = await requireBatchState(context);
      controllers.get(state.id)?.abort(new Error("用户停止流水线"));
      const updated = await editBatchState(context, next => { next.status = "paused"; });
      return toolJson({ ...batchSummary(updated), ...supervisorDecision(updated) });
    },
  }];
}
