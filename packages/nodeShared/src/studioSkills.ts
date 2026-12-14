import { type StudioKind, type StudioSkillOption } from "./studioCatalog";
export type { StudioKind } from "./studioCatalog";

export type StudioSkillSource = "dreaminaCatalog" | "soloDramaSkill" | "soloDramaWorkflow";
export type StudioSkillExecutionKind = "agentPrompt" | "localSkill";
export type StudioSkillParameterType = "text" | "textarea" | "number" | "select";
export type StudioSkillOutputKind = "text" | "productionPatch" | "assetSet" | "storyboard" | "video" | "audio" | "mixed";
export type StudioSkillScene = "script" | "assets" | "storyboard" | "director" | "production" | "promotion" | "localization" | "ecommerce" | "comic";

export type StudioSkillParameter = {
  key: string;
  label: string;
  type: StudioSkillParameterType;
  required?: boolean;
  placeholder?: string;
  defaultValue?: string | number;
  options?: { label: string; value: string }[];
};

export type StudioSkillOutputContract = {
  kind: StudioSkillOutputKind;
  description: string;
  persistTo?: string[];
};

export type StudioSkillRegistryEntry = StudioSkillOption & {
  id: string;
  studioKinds: StudioKind[];
  source: StudioSkillSource;
  execution: StudioSkillExecutionKind;
  localSkillName?: string;
  sceneScopes: StudioSkillScene[];
  version: string;
  parameters: StudioSkillParameter[];
  outputContract: StudioSkillOutputContract;
  toolPermissions: string[];
};

export type StudioSkillRunState = "queued" | "running" | "verifying" | "awaitingArtifacts" | "completed" | "failed" | "cancelled";
export type StudioSkillRun = {
  id: string;
  skillId: string;
  skillName: string;
  displayName: string;
  studioKind: StudioKind;
  scene?: StudioSkillScene;
  state: StudioSkillRunState;
  prompt: string;
  parameters: Record<string, string | number>;
  conversationFile?: string;
  runId?: string;
  error?: string;
  verification?: {
    verified: boolean;
    checkedAt: number;
    changedPaths: string[];
    missingPaths: string[];
    reason?: string;
  };
  createdAt: number;
  updatedAt: number;
};

export const studioSkillRunsPath = ".solodrama/studioSkillRuns.json";

const scriptParameters: StudioSkillParameter[] = [
  { key: "brief", label: "创作要求", type: "textarea", required: true, placeholder: "说明本次要完成的剧本任务、目标受众、风格和限制。" },
  { key: "source", label: "参考原文或素材", type: "textarea", placeholder: "粘贴剧本、小说、故事梗概或素材引用路径；没有可留空。" },
  { key: "episodeCount", label: "目标集数", type: "number", defaultValue: 1 },
];

const storyboardParameters: StudioSkillParameter[] = [
  { key: "brief", label: "分镜目标", type: "textarea", required: true, placeholder: "说明要拆分的剧本、镜头重点、节奏和输出范围。" },
  { key: "shotCount", label: "目标镜头数", type: "number", defaultValue: 12 },
  { key: "ratio", label: "画面比例", type: "select", defaultValue: "9:16", options: [{ label: "竖屏 9:16", value: "9:16" }, { label: "横屏 16:9", value: "16:9" }, { label: "方形 1:1", value: "1:1" }] },
];

const assetParameters: StudioSkillParameter[] = [
  { key: "brief", label: "资产要求", type: "textarea", required: true, placeholder: "说明角色、场景或道具的用途、视觉方向和一致性要求。" },
  { key: "assetKind", label: "资产类型", type: "select", defaultValue: "character", options: [{ label: "角色", value: "character" }, { label: "场景", value: "location" }, { label: "道具", value: "prop" }] },
  { key: "reference", label: "参考素材", type: "textarea", placeholder: "可填写资产 ID、素材路径或参考图说明。" },
];

const directorParameters: StudioSkillParameter[] = [
  { key: "brief", label: "预演要求", type: "textarea", required: true, placeholder: "说明场景、镜头、机位、景别、运镜和预演输出要求。" },
  { key: "duration", label: "目标时长（秒）", type: "number", defaultValue: 10 },
  { key: "style", label: "导演风格", type: "text", placeholder: "例如：悬疑、冷峻、手持、长镜头。" },
];

const editingParameters: StudioSkillParameter[] = [
  { key: "brief", label: "剪辑要求", type: "textarea", required: true, placeholder: "说明素材范围、节奏、情绪、字幕、音乐和输出目标。" },
  { key: "duration", label: "目标时长（秒）", type: "number", defaultValue: 60 },
  { key: "format", label: "交付格式", type: "select", defaultValue: "mp4", options: [{ label: "MP4", value: "mp4" }, { label: "剪映草稿", value: "jianying" }, { label: "仅剪辑方案", value: "plan" }] },
];

const comicParameters: StudioSkillParameter[] = [
  { key: "brief", label: "漫画任务", type: "textarea", required: true, placeholder: "说明本次漫画任务、章节、页面、画格、对白和风格要求。" },
  { key: "source", label: "剧本或故事素材", type: "textarea", placeholder: "粘贴故事、剧本或章节梗概。" },
  { key: "chapterCount", label: "目标章节数", type: "number", defaultValue: 1 },
];

const comicSkillSeeds: Array<Pick<StudioSkillRegistryEntry, "name" | "displayName" | "description" | "category" | "parameters" | "outputContract" | "toolPermissions" | "localSkillName">> = [
  {
    name: "comic-dream-script",
    displayName: "漫剧编剧台",
    description: "从点子、梗概或已有剧本生成漫画章节、页面、画格和对白结构。",
    category: "漫画剧本",
    parameters: comicParameters,
    outputContract: { kind: "storyboard", description: "输出 漫剧编剧台 漫画剧本结构。", persistTo: [".solodrama/production.json"] },
    toolPermissions: ["getProduction", "listCreativeModels", "applyScriptUnderstanding"],
  },
  {
    name: "comic-page-layout",
    displayName: "页面布局",
    description: "规划章节页面、版式、画格形状、尺寸和阅读顺序。",
    category: "页面与画格",
    parameters: comicParameters,
    outputContract: { kind: "storyboard", description: "输出页面布局与画格结构。", persistTo: [".solodrama/production.json"] },
    toolPermissions: ["getProduction", "canvas", "syncProductionProjectFiles"],
    localSkillName: "magic-comic-grid",
  },
  {
    name: "comic-panel-generation",
    displayName: "画格生成",
    description: "根据画格描述、角色和场景资产准备一致性画面提示词并提交真实生成。",
    category: "页面与画格",
    parameters: comicParameters,
    outputContract: { kind: "assetSet", description: "输出画格提示词并生成可登记图片。", persistTo: [".solodrama/production.json"] },
    toolPermissions: ["getProduction", "listCreativeModels", "startProductionGeneration", "syncProductionGeneration"],
    localSkillName: "assetProduction",
  },
  {
    name: "comic-dialogue",
    displayName: "对白与旁白",
    description: "整理画格对白、旁白、气泡、拟声词和阅读顺序。",
    category: "对白与排版",
    parameters: comicParameters,
    outputContract: { kind: "productionPatch", description: "输出画格文本和排版修改建议。", persistTo: [".solodrama/production.json"] },
    toolPermissions: ["getProduction", "applyScriptUnderstanding"],
  },
  {
    name: "comic-consistency",
    displayName: "角色一致性",
    description: "检查角色跨章节的外形、服装、配色、参考图和画格一致性。",
    category: "资产一致性",
    parameters: comicParameters,
    outputContract: { kind: "assetSet", description: "输出一致性检查结果和修正建议。", persistTo: [".solodrama/production.json"] },
    toolPermissions: ["getProduction", "canvas", "syncProductionProjectFiles"],
    localSkillName: "assetProduction",
  },
  {
    name: "comic-dynamic",
    displayName: "动态漫画",
    description: "把页面画格编排成镜头、动态时间轴、音频和字幕预览。",
    category: "动态漫画",
    parameters: comicParameters,
    outputContract: { kind: "video", description: "输出动态漫画时间轴和预览方案。", persistTo: [".solodrama/production.json"] },
    toolPermissions: ["getProduction", "ffmpeg", "productionExport"],
    localSkillName: "workflow",
  },
  {
    name: "comic-export",
    displayName: "导出与发布",
    description: "整理阅读版、图片、音频和动态漫画交付物，准备发布。",
    category: "交付",
    parameters: comicParameters,
    outputContract: { kind: "mixed", description: "输出漫画交付包和发布检查结果。", persistTo: [".solodrama/production.json"] },
    toolPermissions: ["getProduction", "productionExport"],
  },
];

const comicEntries: StudioSkillRegistryEntry[] = comicSkillSeeds.map(seed => ({
  ...seed,
  id: `comic:${seed.name}`,
  studioKinds: ["comic"],
  source: seed.localSkillName ? "soloDramaSkill" : "soloDramaWorkflow",
  execution: seed.localSkillName ? "localSkill" : "agentPrompt",
  sceneScopes: ["comic"],
  version: "1.0.0",
}));

const coreSkillEntries: StudioSkillRegistryEntry[] = [
  {
    id: "shortDrama:shortDramaCore", name: "shortDramaCore", displayName: "短剧项目总控", description: "维护短剧项目的制作形态、视觉定调、阶段路由、进度和交付结构，并协调其余核心技能。",
    category: "项目", studioKinds: ["shortDrama"], source: "soloDramaSkill", execution: "localSkill", localSkillName: "shortDramaCore",
    sceneScopes: ["script"], version: "adapted-1.0.0", parameters: scriptParameters,
    outputContract: { kind: "productionPatch", description: "输出项目配置、阶段决策和可恢复的制作进度。", persistTo: [".solodrama/production.json"] },
    toolPermissions: ["getProduction", "canvas", "listCreativeModels", "productionExport"],
  },
  {
    id: "shortDrama:shortDramaNovelAnalyze", name: "shortDramaNovelAnalyze", displayName: "小说原著拆解", description: "拆解长篇小说、连载网文或多章原著，完成章节索引、改编价值、情节提取和分集候选。",
    category: "小说改编", studioKinds: ["shortDrama"], source: "soloDramaSkill", execution: "localSkill", localSkillName: "shortDramaNovelAnalyze",
    sceneScopes: ["script"], version: "adapted-1.0.0", parameters: scriptParameters,
    outputContract: { kind: "text", description: "输出章节索引、人物情节提取和分集候选。", persistTo: [".solodrama/production.json"] },
    toolPermissions: ["getProduction", "readWorkspaceFile", "writeWorkspaceFile"],
  },
  {
    id: "shortDrama:shortDramaDevelop", name: "shortDramaDevelop", displayName: "改编与分集开发", description: "把点子、梗概、原著分析或多集完整剧本整理为改编方案、导演阐述、核心冲突和分集大纲。",
    category: "剧本开发", studioKinds: ["shortDrama"], source: "soloDramaSkill", execution: "localSkill", localSkillName: "shortDramaDevelop",
    sceneScopes: ["script"], version: "adapted-1.0.0", parameters: scriptParameters,
    outputContract: { kind: "text", description: "输出改编方案和分集大纲。", persistTo: [".solodrama/production.json"] },
    toolPermissions: ["getProduction", "readWorkspaceFile", "writeWorkspaceFile"],
  },
  {
    id: "shortDrama:shortDramaWrite", name: "shortDramaWrite", displayName: "单集剧本创作", description: "编写、修订和格式化可拍摄的短剧单集剧本，保留作者原文与口吻，处理场景、动作和对白。",
    category: "剧本创作", studioKinds: ["shortDrama"], source: "soloDramaSkill", execution: "localSkill", localSkillName: "shortDramaWrite",
    sceneScopes: ["script"], version: "adapted-1.0.0", parameters: scriptParameters,
    outputContract: { kind: "text", description: "输出可拍摄的单集剧本并登记到 Production。", persistTo: [".solodrama/production.json"] },
    toolPermissions: ["getProduction", "readWorkspaceFile", "writeWorkspaceFile"],
  },
  {
    id: "shortDrama:shortDramaReview", name: "shortDramaReview", displayName: "剧本与连续性审查", description: "独立审查剧本、分集大纲和连续性，输出问题单、结论与返修要求，不直接改原稿。",
    category: "剧本医生", studioKinds: ["shortDrama"], source: "soloDramaSkill", execution: "localSkill", localSkillName: "shortDramaReview",
    sceneScopes: ["script"], version: "adapted-1.0.0", parameters: scriptParameters,
    outputContract: { kind: "text", description: "输出结构化审查问题单和返修要求。", persistTo: [".solodrama/production.json"] },
    toolPermissions: ["getProduction", "readWorkspaceFile"],
  },
  {
    id: "shortDrama:shortDramaStudio", name: "shortDramaStudio", displayName: "小说改编与长篇制作", description: "SoloDrama 原有长篇短剧制作底座，覆盖原文分析、分集剧本、资产、分镜、视频提示词、配音和交付。",
    category: "长篇小说改编", studioKinds: ["shortDrama"], source: "soloDramaSkill", execution: "localSkill", localSkillName: "shortDramaStudio",
    sceneScopes: ["script"], version: "1.1.0", parameters: scriptParameters,
    outputContract: { kind: "productionPatch", description: "输出跨集一致的短剧制作包和可恢复项目状态。", persistTo: [".solodrama/production.json"] },
    toolPermissions: ["getProduction", "readWorkspaceFile", "writeWorkspaceFile", "canvas", "listCreativeModels"],
  },
  {
    id: "shortDrama:shortDramaAssets", name: "shortDramaAssets", displayName: "视觉设定与资产", description: "从定稿剧本提取人物、造型、场景、道具和声线，建立跨场连戏锁并写入视觉设定。",
    category: "资产", studioKinds: ["shortDrama"], source: "soloDramaSkill", execution: "localSkill", localSkillName: "shortDramaAssets",
    sceneScopes: ["assets"], version: "adapted-1.0.0", parameters: assetParameters,
    outputContract: { kind: "assetSet", description: "输出人物、场景、道具和声线的结构化资产设定。", persistTo: [".solodrama/production.json"] },
    toolPermissions: ["getProduction", "canvas", "readWorkspaceFile", "writeWorkspaceFile"],
  },
  {
    id: "shortDrama:shortDramaImagePrompts", name: "shortDramaImagePrompts", displayName: "资产生图提示词", description: "为角色、场景、道具、状态变化和首尾帧编写可直接使用的静态图片提示词。",
    category: "资产", studioKinds: ["shortDrama"], source: "soloDramaSkill", execution: "localSkill", localSkillName: "shortDramaImagePrompts",
    sceneScopes: ["assets"], version: "adapted-1.0.0", parameters: assetParameters,
    outputContract: { kind: "assetSet", description: "输出可登记到资产库的图片提示词。", persistTo: [".solodrama/production.json"] },
    toolPermissions: ["getProduction", "canvas", "listCreativeModels", "writeWorkspaceFile"],
  },
  {
    id: "shortDrama:shortDramaStoryboard", name: "shortDramaStoryboard", displayName: "剧本拆分镜", description: "把剧本和视觉设定拆成切镜有据、调度清晰并包含首尾帧提示词的分镜。",
    category: "分镜", studioKinds: ["shortDrama"], source: "soloDramaSkill", execution: "localSkill", localSkillName: "shortDramaStoryboard",
    sceneScopes: ["storyboard"], version: "adapted-1.0.0", parameters: storyboardParameters,
    outputContract: { kind: "storyboard", description: "输出镜头、起止画面、运镜和首尾帧提示词。", persistTo: [".solodrama/production.json"] },
    toolPermissions: ["getProduction", "canvas", "writeWorkspaceFile"],
  },
  {
    id: "shortDrama:shortDramaVideoPrompts", name: "shortDramaVideoPrompts", displayName: "视频提示词", description: "把分镜、首帧和表演要求写成适配 MiniMax H3、Seedance、可灵、Wan 等模型的视频提示词。",
    category: "视频提示词", studioKinds: ["shortDrama"], source: "soloDramaSkill", execution: "localSkill", localSkillName: "shortDramaVideoPrompts",
    sceneScopes: ["production"], version: "adapted-1.0.0", parameters: storyboardParameters,
    outputContract: { kind: "video", description: "输出逐镜视频提示词和参考图绑定计划。", persistTo: [".solodrama/production.json"] },
    toolPermissions: ["getProduction", "canvas", "listCreativeModels", "writeWorkspaceFile"],
  },
  {
    id: "shortDrama:shortDramaProduce", name: "shortDramaProduce", displayName: "生成任务执行", description: "在用户明确确认后，批量预览并执行图片、视频、配音或配乐任务，保存产物和运行记录。",
    category: "生产", studioKinds: ["shortDrama"], source: "soloDramaSkill", execution: "localSkill", localSkillName: "shortDramaProduce",
    sceneScopes: ["production"], version: "adapted-1.0.0", parameters: editingParameters,
    outputContract: { kind: "mixed", description: "输出真实生成任务、任务 ID、资产和失败记录。", persistTo: [".solodrama/production.json"] },
    toolPermissions: ["getProduction", "listCreativeModels", "startProductionGeneration", "syncProductionGeneration"],
  },
  {
    id: "shortDrama:shortDramaEdit", name: "shortDramaEdit", displayName: "剪辑与成片", description: "把已生成镜头、配音和音乐剪成成片，处理字幕、响度、节奏和渲染验收。",
    category: "剪辑", studioKinds: ["shortDrama"], source: "soloDramaSkill", execution: "localSkill", localSkillName: "shortDramaEdit",
    sceneScopes: ["production"], version: "adapted-1.0.0", parameters: editingParameters,
    outputContract: { kind: "video", description: "输出剪辑单、时间线和经校验的成片。", persistTo: [".solodrama/production.json"] },
    toolPermissions: ["getProduction", "ffmpeg", "productionExport"],
  },
  {
    id: "shortDrama:shortDramaBreakdown", name: "shortDramaBreakdown", displayName: "视频拉片与对标", description: "拆解对标短剧的集长、镜长、对白密度和留钩节奏，或把成片反推成剧本与制作文档。",
    category: "拉片", studioKinds: ["shortDrama"], source: "soloDramaSkill", execution: "localSkill", localSkillName: "shortDramaBreakdown",
    sceneScopes: ["production"], version: "adapted-1.0.0", parameters: scriptParameters,
    outputContract: { kind: "text", description: "输出拉片报告、节奏差距和反推制作文档。", persistTo: [".solodrama/production.json"] },
    toolPermissions: ["getProduction", "ffmpeg", "transcribeAudio", "readWorkspaceFile", "writeWorkspaceFile"],
  },
  {
    id: "shortDrama:director", name: "director", displayName: "3D导演与镜头预演", description: "搭建 3D 场景、设计机位和运镜、制作镜头预演并检查空间关系和表演调度。",
    category: "导演", studioKinds: ["shortDrama"], source: "soloDramaSkill", execution: "localSkill", localSkillName: "director",
    sceneScopes: ["director"], version: "1.0.0", parameters: directorParameters,
    outputContract: { kind: "video", description: "输出 3D 场景、镜头预演和导演方案。", persistTo: [".solodrama/production.json"] },
    toolPermissions: ["getProduction", "canvas", "startProductionGeneration", "syncProductionProjectFiles"],
  },
];

const sceneSkillEntries: StudioSkillRegistryEntry[] = [
  {
    id: "shortDrama:promotionStudio", name: "promotionStudio", displayName: "宣发素材", description: "从已确认剧集、角色和成片中生成封面、海报、切片、预告和宣发文案；不执行发布。",
    category: "宣发", studioKinds: ["shortDrama"], source: "soloDramaSkill", execution: "localSkill", localSkillName: "promotionStudio",
    sceneScopes: ["promotion"], version: "1.0.0", parameters: editingParameters,
    outputContract: { kind: "mixed", description: "输出宣发文案、素材清单和真实媒体任务结果。", persistTo: [".solodrama/production.json"] },
    toolPermissions: ["getProduction", "canvas", "listCreativeModels", "startProductionGeneration", "productionExport"],
  },
  {
    id: "shortDrama:localizationStudio", name: "localizationStudio", displayName: "一键出海", description: "配置短剧出海、翻译/转绘、语言方向和音画交付；只使用当前项目的本地化任务和 SoloDrama Provider。",
    category: "出海", studioKinds: ["shortDrama"], source: "soloDramaSkill", execution: "localSkill", localSkillName: "localizationStudio",
    sceneScopes: ["localization"], version: "1.0.0", parameters: scriptParameters,
    outputContract: { kind: "productionPatch", description: "输出可恢复的本地化任务配置和真实生产结果。", persistTo: [".solodrama/localization.json", ".solodrama/production.json"] },
    toolPermissions: ["getProduction", "ffmpeg", "transcribeAudio", "translationProvider", "ttsProvider"],
  },
  {
    id: "shortDrama:videoDubbingStudio", name: "videoDubbingStudio", displayName: "视频配音", description: "读取视频原声或手动台词，使用项目音频 Provider 生成可回填时间线的配音资产。",
    category: "配音", studioKinds: ["shortDrama"], source: "soloDramaSkill", execution: "localSkill", localSkillName: "videoDubbingStudio",
    sceneScopes: ["production"], version: "1.0.0", parameters: editingParameters,
    outputContract: { kind: "audio", description: "输出真实配音任务、音频资产和音频时间线片段。", persistTo: [".solodrama/production.json"] },
    toolPermissions: ["getProduction", "transcribeAudio", "ttsProvider", "startProductionGeneration", "syncProductionGeneration"],
  },
  {
    id: "shortDrama:ecommerceStudio", name: "ecommerceStudio", displayName: "电商短剧", description: "从商品、卖点和受众建立电商短剧剧情、角色、分镜和复刻视频生产计划。",
    category: "电商", studioKinds: ["shortDrama"], source: "soloDramaSkill", execution: "localSkill", localSkillName: "ecommerceStudio",
    sceneScopes: ["ecommerce"], version: "1.0.0", parameters: scriptParameters,
    outputContract: { kind: "productionPatch", description: "输出商品短剧方案、分集分镜和可登记任务。", persistTo: [".solodrama/ecommerce.json", ".solodrama/production.json"] },
    toolPermissions: ["getProduction", "listCreativeModels", "startProductionGeneration", "syncProductionProjectFiles"],
  },
  {
    id: "comic:comicStudio", name: "comicStudio", displayName: "漫画工作室底座", description: "漫画 漫剧编剧台、章节页面、画格、气泡、动态漫画和交付的通用执行底座。",
    category: "漫画工作流", studioKinds: ["comic"], source: "soloDramaSkill", execution: "localSkill", localSkillName: "comicStudio",
    sceneScopes: ["comic"], version: "1.0.0", parameters: comicParameters,
    outputContract: { kind: "storyboard", description: "输出漫画章节、页面、画格、文本和交付结构。", persistTo: [".solodrama/production.json"] },
    toolPermissions: ["getProduction", "canvas", "listCreativeModels", "startProductionGeneration", "productionExport"],
  },
];

export const studioSkillRegistry: StudioSkillRegistryEntry[] = [
  ...coreSkillEntries,
  ...comicEntries,
  ...sceneSkillEntries,
];

export function studioSkillsFor(kind: StudioKind, scene?: StudioSkillScene) {
  return studioSkillRegistry.filter(skill => skill.studioKinds.includes(kind) && (!scene || skill.sceneScopes.includes(scene)));
}

export function findStudioSkill(id: string) {
  return studioSkillRegistry.find(skill => skill.id === id);
}

export function buildStudioSkillPrompt(skill: StudioSkillRegistryEntry, parameters: Record<string, string | number>, scene?: StudioSkillScene) {
  const parameterLines = Object.entries(parameters)
    .filter(([, value]) => String(value ?? "").trim())
    .map(([key, value]) => {
      const parameter = skill.parameters.find(item => item.key === key);
      return `- ${parameter?.label || key}：${String(value)}`;
    });
  const prompt = [
    `请执行 SoloDrama Studio 技能「${skill.displayName}」。`,
    `技能分类：${skill.category}`,
    `技能作用域：${skill.sceneScopes.join("、")}`,
    scene ? `当前场景：${scene}；如果当前场景不在技能作用域内，必须停止并提示切换场景。` : "",
    `技能说明：${skill.description}`,
    skill.guideWords ? `输入引导：${skill.guideWords}` : "",
    skill.materialGuideWords ? `素材要求：${skill.materialGuideWords}` : "",
    parameterLines.length ? `本次参数：\n${parameterLines.join("\n")}` : "",
    `输出契约：${skill.outputContract.description}`,
    `工具权限：${skill.toolPermissions.join("、")}`,
    "必须复用当前项目的 Production、资产、画布和任务系统；不要新建平行项目结构，不要调用即梦生成接口，不要用空页面或静态占位冒充完成。",
    "当前场景和其他场景必须隔离；不要因为用户输入了相似关键词而自动切换到出海、电商、漫画、剪辑或 3D 导演技能。",
    "先执行当前技能，再报告实际产物、写入位置、未完成项和需要用户确认的付费生成步骤。",
  ].filter(Boolean).join("\n\n");
  return skill.localSkillName ? `/skill:${skill.localSkillName}\n${prompt}` : prompt;
}
