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
import { recordDramaCompletion } from "./ledger";
import { filterGenerationModels, normalizeWorkflowKey } from "./workflowKeys";

const configSchema = z.strictObject({
  defaultOutputDirectory: z.string().trim().min(1).max(4096).default("shortDramaPipeline"),
  defaultDramaCount: z.number().int().min(1).max(100).default(30),
  defaultEpisodesPerDrama: z.number().int().min(1).max(100).default(60),
  defaultEpisodeSeconds: z.number().int().min(60).max(90).default(60),
  defaultShotsPerEpisode: z.number().int().min(10).max(60).default(20),
  defaultShotsPerVideoTask: z.number().int().min(2).max(5).default(3),
  defaultConcurrency: z.number().int().min(1).max(32).default(2),
  defaultWidth: z.number().int().min(240).max(7680).default(1080),
  defaultHeight: z.number().int().min(240).max(7680).default(1920),
  defaultFps: z.number().int().min(1).max(120).default(30),
  defaultVideoDuration: z.number().positive().max(60).default(10),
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
  episodesPerDrama: z.number().int().min(1).max(100).optional(),
  episodeSeconds: z.number().int().min(60).max(90).optional(),
  shotsPerEpisode: z.number().int().min(4).max(60).optional(),
  shotsPerVideoTask: z.number().int().min(2).max(5).optional(),
  outputDirectory: z.string().trim().min(1).max(4096).optional(),
  textToImageModel: z.string().trim().min(1).max(512).optional(),
  imageEditModel: z.string().trim().min(1).max(512).optional(),
  videoModel: z.string().trim().min(1).max(512).optional(),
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
const saveEpisodesSchema = z.strictObject({ dramaIndex: z.number().int().positive().optional(), episodes: z.array(dramaEpisodeSchema).min(1).max(10) });
const splitShotsSchema = z.strictObject({
  dramaIndex: z.number().int().positive().optional(),
  targetSeconds: z.number().min(2).max(3).default(3),
  maxSeconds: z.number().min(2).max(6).default(6),
});
const clearTaskSchema = z.strictObject({ dramaIndex: z.number().int().positive().optional(), taskKey: z.string().trim().min(1).max(512), taskId: z.uuid() });
const rightsSchema = z.strictObject({ path: z.string().trim().min(1).max(4096) });
const instancesSchema = z.strictObject({ instanceIds: z.array(z.string().trim().min(1).max(128)).max(64) });
const modelsSchema = z.strictObject({
  textToImageModel: z.string().trim().min(1).max(512).optional(),
  imageEditModel: z.string().trim().min(1).max(512).optional(),
  videoModel: z.string().trim().min(1).max(512).optional(),
  videoMode: videoModeSchema.optional(),
}).refine(value => !!(value.textToImageModel || value.imageEditModel || value.videoModel || value.videoMode), "至少指定一条工作流或视频模式");
const resetMediaSchema = z.strictObject({ episodeNumbers: z.array(z.number().int().positive()).min(1).max(100) });
const videoGroupingSchema = z.strictObject({ shotsPerVideoTask: z.number().int().min(2).max(5).default(3) });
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
  return models.filter(item => item.type === "image" || item.type === "video")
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
      question: `当前创作引擎默认为 v1.1.1.8 长篇短剧制作技能（v118workflow）。如果已经有剧本，可以直接填写剧本路径、剧本文件夹或粘贴剧本正文，不需要再选题材；没有剧本时才选择题材。未单独指定时，文生图使用 Moss 文生图，图像编辑使用 Qwen Image 2.1 Turbo，视频使用 MiniMax H3 多参考图工作流。\n\n题材编号（仅在无剧本时使用）：\n${themeListText()}\n\n当前可用模型：\n${models || "无"}\n\n每部默认 ${defaults.defaultEpisodesPerDrama} 集 × ${defaults.defaultEpisodeSeconds} 秒，整条流水线只生产用户指定的一种语言。`,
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
        { field: "shotsPerVideoTask", title: "每个视频任务目标镜头数（实际按 8-12 秒自动调整）", type: "inputNumber", placeholder: String(defaults.defaultShotsPerVideoTask) },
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
  // ACT: 视频固定使用多参考图，禁止回到首帧/首尾帧模式。
  const videoMode = "imageReferences" as const;
  const style = await resolveDramaStyle(context, language, request.styleKey ?? (typeof values.styleKey === "string" ? values.styleKey : undefined), request.stylePrompt);
  const toNumber = (value: unknown, fallback: number) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  };
  const outputDirectory = String(request.outputDirectory ?? values.outputDirectory ?? defaults.defaultOutputDirectory).trim();
  return batchConfigSchema.parse({
    themeId: theme?.id ?? "scriptAdaptation",
    creativeSkill: "v118workflow",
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

function validateEpisode(episode: DramaPlan["episodes"][number], config: z.infer<typeof batchConfigSchema>) {
  if (episode.shots.length < 10) throw new Error(`第 ${episode.number} 集至少需要 10 个镜头`);
  const duration = episode.shots.reduce((sum, shot) => sum + shot.duration, 0);
  if (duration < 60 || duration > 90) throw new Error(`第 ${episode.number} 集镜头总时长为 ${duration} 秒，必须在 60-90 秒之间`);
  if (episode.shots.some(shot => shot.duration > 6)) throw new Error(`第 ${episode.number} 集存在超过 6 秒的镜头`);
  const average = duration / episode.shots.length;
  if (average < 2 || average > 3) throw new Error(`第 ${episode.number} 集平均镜头时长为 ${average.toFixed(2)} 秒，必须在 2-3 秒之间`);
  const content = [episode.title, episode.synopsis, episode.script, ...episode.shots.flatMap(shot => [shot.prompt, shot.negativePrompt, shot.dialogue, shot.subtitle, shot.camera, shot.action])].join("\n");
  const placeholderText = /placeholder|待完善|待补|占位/i;
  const placeholderMarker = /\b(?:TBD|TODO)\b|(?:^|\n)\s*(?:Pendiente|pending)\s*(?:\n|$)/;
  if (placeholderText.test(content) || placeholderMarker.test(content)) throw new Error(`第 ${episode.number} 集仍包含占位内容，必须写完整后再生产`);
  if (episode.synopsis.trim().length < 80) throw new Error(`第 ${episode.number} 集 synopsis 过短，必须写清本集冲突、升级和结尾悬念`);
  if (episode.script.trim().length < 120) throw new Error(`第 ${episode.number} 集 script 过短，必须包含完整可制作剧本`);
  const first = episode.shots[0];
  if (!first?.prompt.trim() || !first.action.trim() || !first.camera.trim()) throw new Error(`第 ${episode.number} 集第 1 镜必须同时填写 prompt、action 和 camera，确保开场有可见钩子`);
  const wideShot = /(?:wide shot|wide angle|establishing shot|full shot|long shot|distant (?:figure|character|face)|远景|全景|大全景|拉远|广角)/i;
  for (const shot of episode.shots) {
    if (wideShot.test(`${shot.prompt}\n${shot.camera}\n${shot.action}`)) throw new Error(`第 ${episode.number} 集第 ${shot.number} 镜包含远景/全景/广角描述，请改成近景或中近景`);
    if (shot.prompt.trim().length < 20) throw new Error(`第 ${episode.number} 集第 ${shot.number} 镜 prompt 过短`);
    if (shot.action.trim().length < 3) throw new Error(`第 ${episode.number} 集第 ${shot.number} 镜 action 过短`);
    if (shot.camera.trim().length < 4) throw new Error(`第 ${episode.number} 集第 ${shot.number} 镜 camera 过短`);
  }
}

function validateEpisodeSequence(episodes: DramaPlan["episodes"], expectedEpisodes: number, allowPartial: boolean) {
  const numbers = episodes.map(episode => episode.number);
  if (new Set(numbers).size !== numbers.length) throw new Error("制作计划存在重复集数");
  if (numbers.some(number => number < 1 || number > expectedEpisodes)) throw new Error(`制作计划集数必须在 1-${expectedEpisodes} 之间`);
  if (numbers.length > expectedEpisodes) throw new Error(`制作计划不能超过 ${expectedEpisodes} 集`);
  const sorted = [...numbers].sort((left, right) => left - right);
  if (sorted.some((number, index) => number !== index + 1)) throw new Error("制作计划必须从第 1 集开始连续编号");
  if (!allowPartial && sorted.length !== expectedEpisodes) throw new Error(`制作计划必须包含 ${expectedEpisodes} 集，当前为 ${sorted.length} 集`);
}

function assertCompletePlan(plan: DramaPlan, config: z.infer<typeof batchConfigSchema>) {
  validateEpisodeSequence(plan.episodes, config.episodesPerDrama, false);
  for (const episode of plan.episodes) validateEpisode(episode, config);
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

function sanitizeShotText(value: string) {
  return value
    .replace(/\bwide shot\b/gi, "close-up")
    .replace(/\bwide angle\b/gi, "tight lens")
    .replace(/\bestablishing shot\b/gi, "reaction shot")
    .replace(/\bfull shot\b/gi, "medium close-up")
    .replace(/\blong shot\b/gi, "medium close-up")
    .replace(/\bwide\b/gi, "tight")
    .replace(/远景|全景|大全景|广角|拉远/g, "近景")
    .replace(/\bgran plano general\b/gi, "plano medio")
    .replace(/\bplano general corto\b/gi, "plano medio")
    .replace(/\bplano general\b/gi, "plano medio")
    .replace(/\bplano entero\b/gi, "plano medio")
    .replace(/\bplano largo\b/gi, "plano medio")
    .replace(/\bvista general\b/gi, "plano medio")
    .replace(/\bplano amplio\b/gi, "plano medio")
    .replace(/\bplano medio largo\b/gi, "plano medio");
}

function splitEpisodeShots(episode: DramaPlan["episodes"][number], targetSeconds: number, maxSeconds: number) {
  const microShots: DramaPlan["episodes"][number]["shots"] = [];
  const cameraBeats = [
    "50mm close-up, hard snap focus on the immediate reaction.",
    "85mm over-shoulder medium close-up, face large in frame.",
    "50mm medium close-up with a foreground object, focus kept on the speaker's face.",
    "35mm handheld medium close-up, quick reaction cut.",
    "70mm close-up on the emotional turn, fast rack focus.",
    "65mm side-profile close-up, controlled breathing and a small reaction.",
    "45mm reaction close-up, pull focus between listener and speaker.",
    "55mm moving medium close-up, following the action without losing the face.",
  ];
  const middleBeats = ["reaction beat", "escalation beat", "turning point beat", "reversal beat"];
  let microShotIndex = 0;
  for (const [sourceIndex, source] of episode.shots.entries()) {
    const parts = Math.max(1, Math.ceil(source.duration / Math.min(targetSeconds, maxSeconds)));
    const baseDuration = source.duration / parts;
    const dialogueParts = splitText(source.dialogue, parts);
    const actionParts = splitText(source.action, parts);
    for (let index = 0; index < parts; index++) {
      const duration = Number(baseDuration.toFixed(3));
      if (duration > maxSeconds + 0.001) throw new Error(`第 ${episode.number} 集镜头拆分后仍超过 ${maxSeconds} 秒`);
      const beat = sourceIndex === 0 && index === 0
        ? "immediate hook"
        : sourceIndex === episode.shots.length - 1 && index === parts - 1
          ? "reaction cliffhanger"
          : middleBeats[microShotIndex % middleBeats.length]!;
      microShots.push({
        number: microShots.length + 1,
        duration,
        prompt: `${sanitizeShotText(source.prompt)} Micro-shot ${index + 1}/${parts}: ${beat}; no text, no watermark.`,
        negativePrompt: [source.negativePrompt, "no wide shot", "no establishing shot", "no full-body shot", "no distant figures", "no tiny faces", "no deformed faces", "no extra limbs", "no text", "no watermark"].filter(Boolean).join(", "),
        dialogue: dialogueParts[index] ?? "",
        subtitle: dialogueParts[index] ?? "",
        camera: cameraBeats[microShotIndex % cameraBeats.length],
        action: `${sanitizeShotText(actionParts[index] || source.action)} ${beat}.`,
        characterKeys: source.characterKeys,
        locationKey: source.locationKey,
        propKeys: source.propKeys,
      });
      microShotIndex += 1;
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
    styleKey: state.config.styleKey,
    stylePrompt: state.config.stylePrompt,
    concurrency: state.config.concurrency,
    instanceIds: state.config.instanceIds,
    rightsStatus: state.config.signedRightsPath ? "provided" : "unsigned",
    currentIndex: state.currentIndex,
    dramas: state.dramas.map(item => ({ index: item.index, title: item.title, status: item.status, directory: item.directory, error: item.error })),
  };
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
  await saveBatchState(context, state);
  return { content: [{ type: "text" as const, text: JSON.stringify(batchSummary(state), null, 2) }], details: batchSummary(state) };
}

const plugin: ToolPlugin = {
  validateConfig: config => configSchema.parse(config),
  createTools(context) {
    const defaults = configSchema.parse(context.config);
    const tools: ToolDefinition[] = [{
      name: "listTikTokDramaThemes",
      label: "列出短剧题材",
      description: "列出插件内置的 21 个短剧题材及其编号。",
      parameters: z.toJSONSchema(emptySchema, { io: "input", target: "draft-07" }),
      async execute() {
        const themes = themeSkills.map((item, index) => ({ number: index + 1, id: item.id, category: item.category, label: item.label, description: item.description }));
        return { content: [{ type: "text", text: themeListText() }], details: { themes } };
      },
    }, {
      name: "listTikTokDramaModels",
      label: "列出可用媒体工作流",
      description: "列出 SoloDrama 当前可用的图片和视频模型，返回 providerId::modelId，供启动流水线时确认三条 ComfyUI 工作流。",
      parameters: z.toJSONSchema(emptySchema, { io: "input", target: "draft-07" }),
      async execute() {
        if (!context.media) throw new Error("当前宿主不支持媒体模型调用");
        const models = filterGenerationModels(await context.media.listModels());
        const result = models.filter(item => item.type === "image" || item.type === "video").map(item => { const key = `${item.providerId}::${item.modelId}`; return { type: item.type, providerId: item.providerId, providerLabel: item.providerLabel, modelId: item.modelId, label: item.label, key, isDefault: Object.values(defaultWorkflowKeys).includes(key as never), ratio: item.imageRatios ?? [], durations: item.durationResolutionMap ?? [] }; });
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], details: { models: result } };
      },
    }, {
      name: "startShortDramaPipeline",
      label: "启动短剧流水线",
      description: "启动短剧流水线。可直接传入剧本正文、剧本文件路径或剧本文件夹；有剧本时不要求选题材。创作阶段默认调用 v1.1.1.8 长篇短剧制作技能（v118workflow），本工具负责批次、生产、断点、工作台同步和发行。旧名称 startTikTokDramaBatch 继续兼容。",
      promptSnippet: "用户在画布 Agent 中给出剧本、剧本路径或剧本文件夹时，直接使用本工具启动；随后调用 getShortDramaCreationSkill 读取 v118workflow，并按技能完成计划。",
      parameters: z.toJSONSchema(startSchema, { io: "input", target: "draft-07" }),
      executionMode: "sequential",
      async execute(id, params, signal) {
        return startDramaBatch(context, id, params, signal);
      },
    }, {
      name: "startTikTokDramaBatch",
      label: "启动短剧流水线",
      description: "兼容旧名称的短剧流水线启动入口。新调用优先使用 startShortDramaPipeline；参数和批次状态与新版一致。",
      promptSnippet: "启动前一次性确认全部配置；启动后不再逐部询问，按顺序持续生产直到完成。",
      parameters: z.toJSONSchema(startSchema, { io: "input", target: "draft-07" }),
      executionMode: "sequential",
      async execute(id, params, signal) {
        return startDramaBatch(context, id, params, signal);
      },
    }, {
      name: "getShortDramaCreationSkill",
      label: "读取长篇短剧创作技能",
      description: "读取默认 v1.1.1.8 长篇短剧制作技能 v118workflow 的 SKILL.md 或指定资料。短剧流水线的创作、剧本、资产、导演、分镜和视频提示词阶段必须先读取该技能，插件只承担批次和执行编排。",
      promptSnippet: "创作前先读取 SKILL.md；按技能要求再读取 references。不要把插件题材摘要当成完整创作技能。",
      parameters: z.toJSONSchema(creativeSkillSchema, { io: "input", target: "draft-07" }),
      executionMode: "sequential",
      async execute(_id, params, signal) {
        if (!context.skills) throw new Error("当前宿主未提供技能读取能力，请启用 skillOperator 或恢复工作区技能");
        const request = creativeSkillSchema.parse(params);
        const result = await context.skills.read({ name: "v118workflow", path: request.path }, signal);
        const version = result.path.endsWith("SKILL.md") ? result.content.match(/^\s*version:\s*["']?([^"'\r\n]+)/m)?.[1]?.trim() ?? "unknown" : "1.1.1.8";
        const value = { defaultSkill: "长篇短剧制作技能", version, skill: result };
        return { content: [{ type: "text", text: JSON.stringify(value, null, 2) }], details: value };
      },
    }, {
      name: "getTikTokDramaThemeSkill",
      label: "读取题材 Skill（旧版兼容）",
      description: "旧版题材 Skill 兼容入口。新流程请使用 getShortDramaCreationSkill 读取 v118workflow；只有用户明确要求使用内置题材 Skill 时才调用本工具。",
      promptSnippet: "旧版兼容入口，默认不调用。新创作流程使用 getShortDramaCreationSkill。",
      parameters: z.toJSONSchema(z.strictObject({ themeId: z.string().trim().min(1).max(128), language: languageSchema, styleKey: z.string().trim().max(128).optional(), stylePrompt: z.string().max(10000).optional(), episodesPerDrama: z.number().int().min(1).max(100).default(defaults.defaultEpisodesPerDrama), episodeSeconds: z.number().int().min(60).max(90).default(defaults.defaultEpisodeSeconds) }), { io: "input", target: "draft-07" }),
      async execute(_id, params) {
        const request = z.strictObject({ themeId: z.string().trim().min(1).max(128), language: languageSchema, styleKey: z.string().trim().max(128).optional(), stylePrompt: z.string().max(10000).optional(), episodesPerDrama: z.number().int().min(1).max(100).default(defaults.defaultEpisodesPerDrama), episodeSeconds: z.number().int().min(60).max(90).default(defaults.defaultEpisodeSeconds) }).parse(params);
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
    description: "分批新增或替换剧集内容，保留元数据和全部资产定义；每批最多 10 集。连续补齐到批次要求的集数后才能启动媒体生产。",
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
        if (episode.number < 1 || episode.number > state.config.episodesPerDrama) throw new Error(`第 ${episode.number} 集超出本剧的 1-${state.config.episodesPerDrama} 集范围`);
        if (incoming.has(episode.number)) throw new Error(`第 ${episode.number} 集重复`);
        validateEpisode(episode, state.config);
        incoming.set(episode.number, episode);
      }
      const merged = new Map(plan.episodes.map(episode => [episode.number, episode]));
      for (const [number, episode] of incoming) merged.set(number, episode);
      const episodes = [...merged.values()].sort((left, right) => left.number - right.number);
      validateEpisodeSequence(episodes, state.config.episodesPerDrama, true);
      const nextPlan = applyPlanStyle(dramaPlanSchema.parse({ ...plan, episodes }), state.config);
      await writePlanFile(context, job.directory, nextPlan);
      await writeDramaDocuments(context, job.directory, nextPlan, state.config);
      const workbench = await syncDramaToWorkbench(context, job, nextPlan, state.config, await loadProgress(context, job.directory), { syncCanvas: false }).catch(error => ({ revision: 0, warnings: [error instanceof Error ? error.message : String(error)] }));
      const remainingEpisodes = Math.max(0, state.config.episodesPerDrama - episodes.length);
      return { content: [{ type: "text", text: JSON.stringify({ dramaIndex: job.index, updatedEpisodes: [...incoming.keys()], totalEpisodes: episodes.length, totalShots: episodes.reduce((sum, episode) => sum + episode.shots.length, 0), complete: remainingEpisodes === 0, remainingEpisodes, workbenchRevision: workbench.revision, workbenchWarnings: workbench.warnings }, null, 2) }], details: { job, updatedEpisodes: [...incoming.keys()], complete: remainingEpisodes === 0, remainingEpisodes, workbenchRevision: workbench.revision, workbenchWarnings: workbench.warnings } };
    },
  }, {
    name: "splitTikTokDramaShots",
    label: "拆分 2-3 秒短镜",
    description: "把当前计划的长镜头自动拆成平均 2-3 秒的短镜，单镜不超过 6 秒，并强制改为近景/中近景/特写；同时重置媒体断点，保留资产。",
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
      const episodes = plan.episodes.map(episode => splitEpisodeShots(episode, request.targetSeconds, request.maxSeconds));
      const nextConfig = batchConfigSchema.parse({ ...state.config, shotsPerEpisode: Math.max(...episodes.map(item => item.shots.length)) });
      for (const episode of episodes) validateEpisode(episode, nextConfig);
      const nextPlan = applyPlanStyle(dramaPlanSchema.parse({ ...plan, episodes }), nextConfig);
      await writePlanFile(context, job.directory, nextPlan);
      await writeDramaDocuments(context, job.directory, nextPlan, nextConfig);
      const reset = await resetDramaMediaProgress(context, job.directory, episodes.map(episode => episode.number));
      const updated = await editBatchState(context, next => { next.config = nextConfig; });
      const shotCount = episodes.reduce((sum, episode) => sum + episode.shots.length, 0);
      return { content: [{ type: "text", text: JSON.stringify({ dramaIndex: job.index, previousShotCount, shotCount, shotsPerEpisode: updated.config.shotsPerEpisode, averageSeconds: Number((episodes.reduce((sum, episode) => sum + episode.shots.reduce((value, shot) => value + shot.duration, 0), 0) / shotCount).toFixed(3)), maxSeconds: Math.max(...episodes.flatMap(episode => episode.shots.map(shot => shot.duration))), reset }, null, 2) }], details: { job, previousShotCount, shotCount, reset } };
    },
  }, {
    name: "saveTikTokDramaPlan",
    label: "保存单部短剧制作计划",
    description: "先保存制作计划的元数据、角色、场景、道具和首批剧集，生成 00-创作、03-剧本、05-分镜和 06-提示词文件；其余剧集用 saveTikTokDramaEpisodes 分批补齐。",
    promptSnippet: "先保存元数据、资产和第 1-10 集；再用 saveTikTokDramaEpisodes 分批补齐剩余集数。计划未满 60 集时禁止启动生产。",
    parameters: z.toJSONSchema(planRequestSchema, { io: "input", target: "draft-07" }),
    executionMode: "sequential",
    async execute(_id, params) {
      const request = planRequestSchema.parse(params);
      let state = await requireBatchState(context);
      state = await ensureBatchStyle(context, state);
      const job = request.dramaIndex ? state.dramas.find(item => item.index === request.dramaIndex) : state.dramas.find(item => item.status !== "delivered" && !item.planPath);
      if (!job) throw new Error("没有可保存计划的待制作剧集");
      if (job.status === "delivered") throw new Error("已交付的剧不能覆盖制作计划");
      const styledPlan = applyPlanStyle(request.plan, state.config);
      validateEpisodeSequence(styledPlan.episodes, state.config.episodesPerDrama, true);
      for (const episode of styledPlan.episodes) validateEpisode(episode, state.config);
      const slug = (styledPlan.slug || styledPlan.title).trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "drama";
      const directory = `${state.config.outputDirectory.replaceAll("\\", "/").replace(/\/+$/, "")}/${String(job.index).padStart(3, "0")}-${slug}`;
      await ensureDramaStructure(context, directory);
      const planPath = await writePlanFile(context, directory, styledPlan);
      await writeDramaDocuments(context, directory, styledPlan, state.config);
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
      return { content: [{ type: "text", text: JSON.stringify({ dramaIndex: saved.index, title: saved.title, directory: saved.directory, planPath: saved.planPath, complete: remainingEpisodes === 0, remainingEpisodes, workbenchRevision: workbench.revision, workbenchWarnings: workbench.warnings }, null, 2) }], details: { job: saved, planPath, complete: remainingEpisodes === 0, remainingEpisodes, workbenchRevision: workbench.revision, workbenchWarnings: workbench.warnings } };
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
    label: "生产一部短剧",
    description: "先同步当前剧计划到工作台，再调用 ComfyUI 工作流生成资产、分镜、分组视频、字幕、逐集母版和封面；每集完成后回写工作台 Take 和画布索引。任务按批次并发数派发，成功结果写入断点状态。",
    promptSnippet: "计划保存后先调用 syncTikTokDramaWorkbench 让工作台显示正式内容，再调用本工具；完成后继续下一部，不要等待用户逐部验收。",
    parameters: z.toJSONSchema(runSchema, { io: "input", target: "draft-07" }),
    executionMode: "sequential",
    async execute(_id, params, signal) {
      const request = runSchema.parse(params);
      let state = await requireBatchState(context);
      state = await ensureBatchStyle(context, state);
      await backfillDeliveredLedger(context, state);
      const job = request.dramaIndex ? state.dramas.find(item => item.index === request.dramaIndex) : state.dramas.find(item => item.planPath && item.status !== "delivered");
      if (!job?.planPath) throw new Error("没有可生产的短剧计划，请先保存制作计划");
      if (job.status === "delivered") return { content: [{ type: "text", text: JSON.stringify({ dramaIndex: job.index, title: job.title, status: "delivered" }) }], details: { job } };
      const controller = new AbortController();
      let stage = "initializing";
      controllers.set(state.id, controller);
      const activeSignal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
      const plan = applyPlanStyle(await readPlanFile(context, job.planPath), state.config);
      assertCompletePlan(plan, state.config);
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
        const release = await packageDramaRelease(context, job.directory, plan, state.config, result.progress, activeSignal);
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
        return { content: [{ type: "text", text: JSON.stringify({ dramaIndex: delivered.index, title: delivered.title, status: delivered.status, release, archive }, null, 2) }], details: { job: delivered, release, archive } };
      } catch (error) {
        const aborted = activeSignal.aborted;
        const message = error instanceof Error ? error.message : String(error);
        try {
          const diagnosticPath = ".solodrama/tiktokDramaCenter/lastError.json";
          await context.files.mkdir(await context.resolvePath(".solodrama/tiktokDramaCenter"), true);
          await writeAtomic(await context.resolvePath(diagnosticPath), `${JSON.stringify({ stage, message, stack: error instanceof Error ? error.stack : undefined, at: Date.now() }, null, 2)}\n`);
        } catch {}
        state = await editBatchState(context, next => {
          const current = next.dramas.find(item => item.index === job.index);
          if (current) { current.status = aborted ? "planning" : "failed"; current.error = aborted ? "生产已停止，可重新运行继续" : message; current.updatedAt = Date.now(); }
          next.status = aborted ? "paused" : "failed";
        });
        throw error;
      } finally {
        controllers.delete(state.id);
      }
    },
  }, {
    name: "getTikTokDramaBatch",
    label: "读取短剧流水线状态",
    description: "读取当前批次、逐部状态、当前剧和下一部待制作剧。可用于断点恢复和持续生产循环。",
    parameters: z.toJSONSchema(emptySchema, { io: "input", target: "draft-07" }),
    async execute() {
      const state = await requireBatchState(context);
      const summary = batchSummary(state);
      const next = state.dramas.find(item => item.status !== "delivered");
      return { content: [{ type: "text", text: JSON.stringify({ ...summary, next: next ?? null }, null, 2) }], details: { state: summary, next: next ?? null } };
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
    description: "切换当前批次后续任务使用的文生图、图像编辑或视频工作流，不改动已生成资产和计划。传入 providerId::modelId，工具会校验工作流类型。",
    parameters: z.toJSONSchema(modelsSchema, { io: "input", target: "draft-07" }),
    executionMode: "sequential",
    async execute(_id, params) {
      const request = modelsSchema.parse(params);
      const requestedVideoModel = request.videoModel ? normalizeWorkflowKey(request.videoModel) : undefined;
      if (requestedVideoModel === defaultWorkflowKeys.rtxVsrModel) throw new Error("RTX VSR 是流水线内部后期工作流，不能作为视频生成工作流");
      if (request.videoMode && request.videoMode !== "imageReferences") throw new Error("视频模式已固定为多参考图 imageReferences；不再支持首帧、首尾帧或文生视频模式");
      await requireBatchState(context);
      const textToImage = request.textToImageModel ? await resolveMediaModel(context, request.textToImageModel, "image") : undefined;
      const imageEdit = request.imageEditModel ? await resolveMediaModel(context, request.imageEditModel, "image") : undefined;
      const video = requestedVideoModel ? await resolveMediaModel(context, requestedVideoModel, "video") : undefined;
      const patch = {
        ...(textToImage ? { textToImageModel: `${textToImage.providerId}::${textToImage.modelId}` } : {}),
        ...(imageEdit ? { imageEditModel: `${imageEdit.providerId}::${imageEdit.modelId}` } : {}),
        ...(video ? { videoModel: `${video.providerId}::${video.modelId}` } : {}),
        videoMode: "imageReferences",
      };
      const updated = await editBatchState(context, next => { next.config = batchConfigSchema.parse({ ...next.config, ...patch }); });
      return { content: [{ type: "text", text: JSON.stringify({ textToImageModel: updated.config.textToImageModel, imageEditModel: updated.config.imageEditModel, videoModel: updated.config.videoModel, videoMode: updated.config.videoMode }, null, 2) }], details: { config: updated.config } };
    },
  }, {
    name: "setTikTokDramaVideoGrouping",
    label: "设置视频任务分组",
    description: "设置当前批次每个 H3 视频任务的目标相邻镜头数（2-5）。实际分组会优先满足单段 8-12 秒，并自动拼接前后镜头；只更新配置，下一次生产会切换到新的视频分组断点，保留资产、旧文件和全部 taskId。",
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
      return { content: [{ type: "text", text: JSON.stringify(batchSummary(updated), null, 2) }], details: batchSummary(updated) };
    },
  }];
}
