import { dirname } from "node:path";
import { writeAtomic } from "@solodrama/file";
import { z } from "zod";
import type { ToolDefinition, ToolPlugin, ToolContext } from "@solodrama/tools-scaffold/runtime";
import { createBatchState, editBatchState, loadBatchState, requireBatchState, saveBatchState } from "./batch";
import { themeListText, themeSkills, findTheme } from "./themeSkills";
import { dramaPlanSchema, batchConfigSchema, type DramaPlan } from "./types";
import { ensureDramaStructure, generateDramaMedia, resolveMediaModel } from "./production";
import { packageDramaRelease, writeDramaDocuments } from "./release";

const configSchema = z.strictObject({
  defaultOutputDirectory: z.string().trim().min(1).max(4096).default("tiktokDramaCenter"),
  defaultDramaCount: z.number().int().min(1).max(100).default(30),
  defaultEpisodesPerDrama: z.number().int().min(1).max(100).default(30),
  defaultEpisodeSeconds: z.number().int().min(15).max(600).default(60),
  defaultShotsPerEpisode: z.number().int().min(4).max(60).default(12),
  defaultConcurrency: z.number().int().min(1).max(32).default(2),
  defaultWidth: z.number().int().min(240).max(7680).default(1080),
  defaultHeight: z.number().int().min(240).max(7680).default(1920),
  defaultFps: z.number().int().min(1).max(120).default(30),
  defaultVideoDuration: z.number().positive().max(60).default(5),
}).strict();

const startSchema = z.strictObject({
  themeId: z.string().trim().min(1).max(128).optional(),
  language: z.enum(["en", "es"]).optional(),
  dramaCount: z.number().int().min(1).max(100).optional(),
  episodesPerDrama: z.number().int().min(1).max(100).optional(),
  episodeSeconds: z.number().int().min(15).max(600).optional(),
  shotsPerEpisode: z.number().int().min(4).max(60).optional(),
  outputDirectory: z.string().trim().min(1).max(4096).optional(),
  textToImageModel: z.string().trim().min(1).max(512).optional(),
  imageEditModel: z.string().trim().min(1).max(512).optional(),
  videoModel: z.string().trim().min(1).max(512).optional(),
  videoMode: z.enum(["firstFrame", "firstLastFrame", "imageReferences", "text"]).optional(),
  videoDuration: z.number().positive().max(60).optional(),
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
const rightsSchema = z.strictObject({ path: z.string().trim().min(1).max(4096) });
const instancesSchema = z.strictObject({ instanceIds: z.array(z.string().trim().min(1).max(128)).max(64) });
const emptySchema = z.strictObject({});

const controllers = new Map<string, AbortController>();

const defaultWorkflowKeys = {
  textToImageModel: "solodramaComfyHub::a1f8b493-8656-4f11-bf2b-7f4e9ab43002",
  imageEditModel: "solodramaComfyHub::a1f8b493-8656-4f11-bf2b-7f4e9ab43002",
  videoModel: "solodramaComfyHub::f3f7c7d7-6f6f-4a6d-9b1a-2c4d5e6f7081",
} as const;

function languageFromText(value: unknown): "en" | "es" | undefined {
  if (value === "英语" || value === "en" || value === "English") return "en";
  if (value === "西语" || value === "es" || value === "Spanish" || value === "Español") return "es";
  return undefined;
}

function videoModeFromText(value: unknown): "firstFrame" | "firstLastFrame" | "imageReferences" | "text" | undefined {
  const text = String(value ?? "");
  if (text === "firstFrame" || text.includes("首帧")) return "firstFrame";
  if (text === "firstLastFrame" || text.includes("首尾")) return "firstLastFrame";
  if (text === "imageReferences" || text.includes("多参考")) return "imageReferences";
  if (text === "text" || text.includes("文生视频")) return "text";
  return undefined;
}

function resolveTheme(value: string) {
  const direct = findTheme(value);
  if (direct) return direct;
  const numeric = Number(value);
  return Number.isInteger(numeric) ? themeSkills[numeric - 1] : undefined;
}

async function modelListText(context: ToolContext) {
  if (!context.media) return "当前宿主没有媒体模型，无法选择工作流。";
  const models = await context.media.listModels();
  return models.filter(item => item.type === "image" || item.type === "video").slice(0, 40).map(item => `${item.type}｜${item.providerLabel} / ${item.label}｜${item.providerId}::${item.modelId}`).join("\n").slice(0, 3200);
}

async function resolveStartConfig(context: ToolContext, request: z.infer<typeof startSchema>, toolCallId: string, signal?: AbortSignal) {
  const defaults = configSchema.parse(context.config);
  const models = await modelListText(context);
  const needsQuestion = !request.themeId || !request.language;
  let values: Record<string, string | number | boolean | string[]> = {};
  if (needsQuestion) {
    if (!context.question) throw new Error("当前宿主不支持启动提问，请直接传入 themeId、language 和三个工作流模型");
    const answer = await context.question.ask(toolCallId, {
      title: "启动 TikTok Drama Center",
      question: `请选择题材和语言。未单独指定时，文生图和图像编辑使用 Qwen Image 2.1 Turbo，视频使用 MiniMax H3 短剧视频（稳定版）。\n\n题材编号：\n${themeListText()}\n\n当前可用模型：\n${models || "无"}\n\n每部默认 ${defaults.defaultEpisodesPerDrama} 集 × ${defaults.defaultEpisodeSeconds} 秒，整条流水线只生产用户指定的一种语言。`,
      fields: [
        { field: "themeId", title: "题材编号或名称", type: "input", required: true },
        { field: "language", title: "语言", type: "radio", options: ["英语", "西语"], required: true },
        { field: "dramaCount", title: "总剧数", type: "inputNumber", placeholder: String(defaults.defaultDramaCount) },
        { field: "episodesPerDrama", title: "每部集数", type: "inputNumber", placeholder: String(defaults.defaultEpisodesPerDrama) },
        { field: "outputDirectory", title: "输出目录（工作区相对路径）", type: "input", placeholder: defaults.defaultOutputDirectory },
        { field: "videoMode", title: "视频输入模式", type: "select", options: ["首帧图生视频", "首尾帧", "多参考图", "文生视频"], required: true },
        { field: "videoDuration", title: "单段视频秒数", type: "inputNumber", placeholder: String(defaults.defaultVideoDuration) },
        { field: "concurrency", title: "并行任务数", type: "inputNumber", placeholder: String(defaults.defaultConcurrency) },
        { field: "signedRightsPath", title: "已盖章权利声明路径（可留空）", type: "input" },
      ],
    }, signal);
    if (answer.skipped) throw new Error("用户跳过了流水线启动配置，未创建批次");
    values = answer.values ?? {};
  }
  const themeInput = String(request.themeId ?? values.themeId ?? "").trim();
  const theme = resolveTheme(themeInput);
  if (!theme) throw new Error(`无法识别题材：${themeInput || "未选择"}`);
  const language = request.language ?? languageFromText(values.language);
  if (!language) throw new Error("必须选择英语或西语其中一种语言");
  const textToImageModel = String(request.textToImageModel ?? defaultWorkflowKeys.textToImageModel).trim();
  const imageEditModel = String(request.imageEditModel ?? defaultWorkflowKeys.imageEditModel).trim();
  const videoModel = String(request.videoModel ?? defaultWorkflowKeys.videoModel).trim();
  if (!textToImageModel || !imageEditModel || !videoModel) throw new Error("必须确认文生图、图像编辑和视频三条工作流");
  await resolveMediaModel(context, textToImageModel, "image");
  await resolveMediaModel(context, imageEditModel, "image");
  await resolveMediaModel(context, videoModel, "video");
  const videoMode = request.videoMode ?? videoModeFromText(values.videoMode) ?? "firstFrame";
  const toNumber = (value: unknown, fallback: number) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  };
  const outputDirectory = String(request.outputDirectory ?? values.outputDirectory ?? defaults.defaultOutputDirectory).trim();
  return batchConfigSchema.parse({
    themeId: theme.id,
    language,
    dramaCount: request.dramaCount ?? toNumber(values.dramaCount, defaults.defaultDramaCount),
    episodesPerDrama: request.episodesPerDrama ?? toNumber(values.episodesPerDrama, defaults.defaultEpisodesPerDrama),
    episodeSeconds: request.episodeSeconds ?? defaults.defaultEpisodeSeconds,
    shotsPerEpisode: request.shotsPerEpisode ?? defaults.defaultShotsPerEpisode,
    outputDirectory,
    textToImageModel,
    imageEditModel,
    videoModel,
    videoMode,
    videoDuration: request.videoDuration ?? toNumber(values.videoDuration, defaults.defaultVideoDuration),
    videoRatio: "9:16",
    width: defaults.defaultWidth,
    height: defaults.defaultHeight,
    fps: defaults.defaultFps,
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

function batchSummary(state: Awaited<ReturnType<typeof requireBatchState>>) {
  return {
    id: state.id,
    status: state.status,
    language: state.config.language,
    themeId: state.config.themeId,
    dramaCount: state.config.dramaCount,
    episodesPerDrama: state.config.episodesPerDrama,
    episodeSeconds: state.config.episodeSeconds,
    outputDirectory: state.config.outputDirectory,
    rightsStatus: state.config.signedRightsPath ? "provided" : "unsigned",
    currentIndex: state.currentIndex,
    dramas: state.dramas.map(item => ({ index: item.index, title: item.title, status: item.status, directory: item.directory, error: item.error })),
  };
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
        const models = await context.media.listModels();
        const result = models.filter(item => item.type === "image" || item.type === "video").map(item => { const key = `${item.providerId}::${item.modelId}`; return { type: item.type, providerId: item.providerId, providerLabel: item.providerLabel, modelId: item.modelId, label: item.label, key, isDefault: Object.values(defaultWorkflowKeys).includes(key as never), ratio: item.imageRatios ?? [], durations: item.durationResolutionMap ?? [] }; });
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], details: { models: result } };
      },
    }, {
      name: "startTikTokDramaBatch",
      label: "启动短剧流水线",
      description: "询问或接收题材、语言、剧数、输出目录和文生图/图像编辑/视频三条 ComfyUI 工作流，创建持续生产批次。用户选择英语或西语其中一条语言线。",
      promptSnippet: "启动前一次性确认全部配置；启动后不再逐部询问，按顺序持续生产直到完成。",
      parameters: z.toJSONSchema(startSchema, { io: "input", target: "draft-07" }),
      executionMode: "sequential",
      async execute(id, params, signal) {
        const request = startSchema.parse(params);
        const existing = await loadBatchState(context);
        if (existing && !request.replaceExisting) throw new Error(`已存在批次 ${existing.id}，请继续现有批次或明确设置 replaceExisting=true`);
        const config = await resolveStartConfig(context, request, id, signal);
        if (config.signedRightsPath) {
          const absolute = await context.resolvePath(config.signedRightsPath, true);
          await context.files.access(absolute, true);
        }
        const state = createBatchState(config);
        state.status = "running";
        await saveBatchState(context, state);
        return { content: [{ type: "text", text: JSON.stringify(batchSummary(state), null, 2) }], details: batchSummary(state) };
      },
    }, {
      name: "getTikTokDramaThemeSkill",
      label: "读取题材 Skill",
      description: "读取指定题材内置完整 Skill，并附加本流水线的 60 秒、英语/西语单语言线和结构化输出约束。",
      promptSnippet: "每部剧开始前读取一次题材 Skill；不要用摘要替代正文。",
      parameters: z.toJSONSchema(z.strictObject({ themeId: z.string().trim().min(1).max(128), language: z.enum(["en", "es"]), episodesPerDrama: z.number().int().min(1).max(100).default(defaults.defaultEpisodesPerDrama), episodeSeconds: z.number().int().min(15).max(600).default(defaults.defaultEpisodeSeconds) }), { io: "input", target: "draft-07" }),
      async execute(_id, params) {
        const request = z.strictObject({ themeId: z.string().trim().min(1).max(128), language: z.enum(["en", "es"]), episodesPerDrama: z.number().int().min(1).max(100).default(defaults.defaultEpisodesPerDrama), episodeSeconds: z.number().int().min(15).max(600).default(defaults.defaultEpisodeSeconds) }).parse(params);
        const theme = resolveTheme(request.themeId);
        if (!theme) throw new Error(`无法识别题材：${request.themeId}`);
        const language = request.language === "es" ? "拉美西语" : "美式英语";
        const override = `# TikTok Drama Center 强制覆盖\n\n- 本剧只生产一种语言：${language}。所有剧名、人物名、对白、字幕、封面和文案都使用该语言。\n- 第一季 ${request.episodesPerDrama} 集，每集约 ${request.episodeSeconds} 秒，9:16 竖屏，1080×1920，30fps。\n- 每集拆成适合 5 秒左右单段视频的镜头，镜头时长合计必须回到 ${request.episodeSeconds} 秒；不要沿用原 Skill 的 4 分钟和 24fps 默认值。\n- 生成文本必须同时产出结构化制作数据，字段为 title、slug、logline、synopsis、audience、stylePrompt、coverPrompt、coverTitle、coverSubtitle、descriptionShort、descriptionMedium、descriptionLong、tags、aigcDisclosure、characters、locations、props、episodes。\n- characters 必须有 key、name、basePrompt；locations 必须有 key、name、prompt；episodes 必须有 number、title、synopsis、script、shots；shots 必须有 number、duration、prompt、dialogue、subtitle、action、camera、characterKeys、locationKey、propKeys。\n- 不要逐集等待用户确认。完成整部结构化制作数据后直接保存，然后启动媒体生产。\n- 所有内容原创，不模仿真实人物或已有作品。AI 生成内容必须保留披露。\n\n---\n\n`;
        return { content: [{ type: "text", text: `${override}${theme.content}` }], details: { themeId: theme.id, title: theme.title, language: request.language, episodesPerDrama: request.episodesPerDrama, episodeSeconds: request.episodeSeconds } };
      },
    }];
    return [...tools, ...createProductionTools(context, defaults)];
  },
};

export default plugin;


function createProductionTools(context: ToolContext, defaults: z.infer<typeof configSchema>): ToolDefinition[] {
  return [{
    name: "saveTikTokDramaPlan",
    label: "保存单部短剧制作计划",
    description: "把 Agent 根据题材 Skill 生成的结构化制作计划写入当前剧目录，生成 00-创作、03-剧本、05-分镜和 06-提示词文件。每部剧调用一次。",
    promptSnippet: "先读取题材 Skill 并生成完整结构，再保存；保存后立即启动该部媒体生产，不等待用户逐部确认。",
    parameters: z.toJSONSchema(planRequestSchema, { io: "input", target: "draft-07" }),
    executionMode: "sequential",
    async execute(_id, params) {
      const request = planRequestSchema.parse(params);
      const state = await requireBatchState(context);
      const job = request.dramaIndex ? state.dramas.find(item => item.index === request.dramaIndex) : state.dramas.find(item => item.status !== "delivered" && !item.planPath);
      if (!job) throw new Error("没有可保存计划的待制作剧集");
      if (job.status === "delivered") throw new Error("已交付的剧不能覆盖制作计划");
      if (request.plan.episodes.length !== state.config.episodesPerDrama) throw new Error(`制作计划必须包含 ${state.config.episodesPerDrama} 集，当前为 ${request.plan.episodes.length} 集`);
      for (const episode of request.plan.episodes) if (episode.shots.length < 4) throw new Error(`第 ${episode.number} 集至少需要 4 个镜头`);
      const slug = (request.plan.slug || request.plan.title).trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "drama";
      const directory = `${state.config.outputDirectory.replaceAll("\\", "/").replace(/\/+$/, "")}/${String(job.index).padStart(3, "0")}-${slug}`;
      await ensureDramaStructure(context, directory);
      const planPath = await writePlanFile(context, directory, request.plan);
      await writeDramaDocuments(context, directory, request.plan, state.config);
      const updated = await editBatchState(context, next => {
        const current = next.dramas.find(item => item.index === job.index)!;
        current.title = request.plan.title;
        current.slug = slug;
        current.directory = directory;
        current.planPath = planPath;
        current.status = "planning";
        current.updatedAt = Date.now();
        next.currentIndex = job.index - 1;
      });
      const saved = updated.dramas.find(item => item.index === job.index)!;
      return { content: [{ type: "text", text: JSON.stringify({ dramaIndex: saved.index, title: saved.title, directory: saved.directory, planPath: saved.planPath }, null, 2) }], details: { job: saved, planPath } };
    },
  }, {
    name: "runTikTokDramaProduction",
    label: "生产一部短剧",
    description: "读取当前剧的制作计划，调用三条 ComfyUI 工作流生成资产、分镜首帧、镜头视频、字幕、逐集母版和封面。任务按批次并发数派发，成功的镜头会写入断点状态。",
    promptSnippet: "保存计划后立即调用；完成后继续下一部，不要等待用户逐部验收。",
    parameters: z.toJSONSchema(runSchema, { io: "input", target: "draft-07" }),
    executionMode: "sequential",
    async execute(_id, params, signal) {
      const request = runSchema.parse(params);
      let state = await requireBatchState(context);
      const job = request.dramaIndex ? state.dramas.find(item => item.index === request.dramaIndex) : state.dramas.find(item => item.planPath && item.status !== "delivered");
      if (!job?.planPath) throw new Error("没有可生产的短剧计划，请先保存制作计划");
      if (job.status === "delivered") return { content: [{ type: "text", text: JSON.stringify({ dramaIndex: job.index, title: job.title, status: "delivered" }) }], details: { job } };
      const controller = new AbortController();
      controllers.set(state.id, controller);
      const activeSignal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
      const plan = await readPlanFile(context, job.planPath);
      try {
        await editBatchState(context, next => {
          const current = next.dramas.find(item => item.index === job.index)!;
          current.status = "generating";
          current.error = undefined;
          current.startedAt ??= Date.now();
          current.updatedAt = Date.now();
          next.status = "running";
        });
        const result = await generateDramaMedia(context, job, plan, state.config, async stage => {
          await editBatchState(context, next => {
            const current = next.dramas.find(item => item.index === job.index)!;
            current.status = stage;
            current.updatedAt = Date.now();
          });
        }, activeSignal);
        const release = await packageDramaRelease(context, job.directory, plan, state.config, result.progress, activeSignal);
        state = await editBatchState(context, next => {
          const current = next.dramas.find(item => item.index === job.index)!;
          current.status = "delivered";
          current.deliveredAt = Date.now();
          current.updatedAt = Date.now();
          next.currentIndex = job.index;
          next.status = next.dramas.every(item => item.status === "delivered") ? "completed" : "running";
        });
        const delivered = state.dramas.find(item => item.index === job.index)!;
        return { content: [{ type: "text", text: JSON.stringify({ dramaIndex: delivered.index, title: delivered.title, status: delivered.status, release }, null, 2) }], details: { job: delivered, release } };
      } catch (error) {
        const aborted = activeSignal.aborted;
        const message = error instanceof Error ? error.message : String(error);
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
