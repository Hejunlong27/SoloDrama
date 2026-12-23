import { type StudioKind, type StudioSkillOption } from "./studioCatalog";
export type { StudioKind } from "./studioCatalog";

export type StudioSkillSource = "soloDramaSkill";
export type StudioSkillExecutionKind = "agentPrompt" | "localSkill";
export type StudioSkillParameterType = "text" | "textarea" | "number" | "select";
export type StudioSkillOutputKind = "text" | "productionPatch" | "assetSet" | "storyboard" | "video" | "audio" | "mixed";
export type StudioSkillScene = "script" | "assets" | "storyboard" | "director" | "production" | "promotion" | "comic";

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

const renamedSkillNames = new Map([
  ["v118workflow", "longDramaWorkflow"],
]);
const renamedStudioSkillIds = new Map([
  ["shortDrama:v118workflow", "shortDrama:longDramaWorkflow"],
]);

export function normalizeSkillName(name: string | undefined) {
  return name ? renamedSkillNames.get(name) ?? name : name;
}

export function normalizeStudioSkillId(id: string | undefined) {
  return id ? renamedStudioSkillIds.get(id) ?? id : id;
}

export function normalizeStudioSkillRun(run: StudioSkillRun): StudioSkillRun {
  const skillId = normalizeStudioSkillId(run.skillId) ?? run.skillId;
  const skillName = normalizeSkillName(run.skillName) ?? run.skillName;
  return skillId === run.skillId && skillName === run.skillName ? run : { ...run, skillId, skillName };
}

export const studioSkillRunsPath = ".solodrama/studioSkillRuns.json";

const scriptParameters: StudioSkillParameter[] = [
  { key: "brief", label: "创作要求", type: "textarea", required: true, placeholder: "说明本次要完成的剧本任务、目标受众、风格和限制。" },
  { key: "source", label: "参考原文或素材", type: "textarea", placeholder: "粘贴剧本、小说、故事梗概或素材引用路径；没有可留空。" },
  { key: "episodeCount", label: "目标集数", type: "number", defaultValue: 1 },
];

const comicParameters: StudioSkillParameter[] = [
  { key: "brief", label: "漫画任务", type: "textarea", required: true, placeholder: "说明本次漫画任务、章节、页面、画格、对白和风格要求。" },
  { key: "source", label: "剧本或故事素材", type: "textarea", placeholder: "粘贴故事、剧本或章节梗概。" },
  { key: "chapterCount", label: "目标章节数", type: "number", defaultValue: 1 },
];

const editingParameters: StudioSkillParameter[] = [
  { key: "brief", label: "剪辑要求", type: "textarea", required: true, placeholder: "说明素材范围、节奏、情绪、字幕、音乐和输出目标。" },
  { key: "duration", label: "目标时长（秒）", type: "number", defaultValue: 60 },
  { key: "format", label: "交付格式", type: "select", defaultValue: "mp4", options: [{ label: "MP4", value: "mp4" }, { label: "剪映草稿", value: "jianying" }, { label: "仅剪辑方案", value: "plan" }] },
];

export const studioSkillRegistry: StudioSkillRegistryEntry[] = [{
  id: "shortDrama:longDramaWorkflow",
  name: "longDramaWorkflow",
  displayName: "长篇短剧制作技能",
  description: "短剧工作室唯一内置创作主技能（不是模型、供应商或节点）：从原文分析、分集、剧本、角色/场景/道具资产、导演规划、分镜到视频提示词和成片交付，覆盖单集与长篇连续剧。",
  category: "短剧制作",
  studioKinds: ["shortDrama"],
  source: "soloDramaSkill",
  execution: "localSkill",
  localSkillName: "longDramaWorkflow",
  sceneScopes: ["script", "assets", "storyboard", "director", "production"],
  version: "1.1.1.8",
  parameters: scriptParameters,
  outputContract: {
    kind: "productionPatch",
    description: "按短剧制作阶段输出可审阅的剧本、资产、分镜、视频提示词并持续写入 Production 与项目画布。",
    persistTo: [".solodrama/production.json"],
  },
  toolPermissions: ["getProduction", "canvas", "listCreativeModels", "startProductionGeneration", "syncProductionGeneration", "syncProductionProjectFiles"],
}, {
  id: "comic:comicStudio",
  name: "comicStudio",
  displayName: "漫画工作室底座",
  description: "漫画工作室唯一内置底座技能：负责漫剧编剧台、章节页面、画格、气泡和动态漫画的通用制作流程。",
  category: "漫画工作流",
  studioKinds: ["comic"],
  source: "soloDramaSkill",
  execution: "localSkill",
  localSkillName: "comicStudio",
  sceneScopes: ["comic"],
  version: "1.0.0",
  parameters: comicParameters,
  outputContract: {
    kind: "storyboard",
    description: "输出漫画章节、页面、画格、文本和交付结构。",
    persistTo: [".solodrama/production.json"],
  },
  toolPermissions: ["getProduction", "canvas", "listCreativeModels", "startProductionGeneration", "productionExport"],
}, {
  id: "shortDrama:promotionStudio",
  name: "promotionStudio",
  displayName: "宣发素材",
  description: "从已确认剧集、角色和成片中提炼卖点、钩子、封面、海报、切片、预告和宣发文案；不执行发布。",
  category: "宣发",
  studioKinds: ["shortDrama"],
  source: "soloDramaSkill",
  execution: "localSkill",
  localSkillName: "promotionStudio",
  sceneScopes: ["promotion"],
  version: "1.0.0",
  parameters: editingParameters,
  outputContract: {
    kind: "mixed",
    description: "输出宣发文案、素材清单和真实媒体任务结果。",
    persistTo: [".solodrama/production.json"],
  },
  toolPermissions: ["getProduction", "canvas", "listCreativeModels", "startProductionGeneration", "productionExport"],
}, {
  id: "shortDrama:videoDubbingStudio",
  name: "videoDubbingStudio",
  displayName: "视频配音",
  description: "读取视频原声或手动台词，使用项目音频 Provider 生成可回填时间线的配音资产。",
  category: "配音",
  studioKinds: ["shortDrama"],
  source: "soloDramaSkill",
  execution: "localSkill",
  localSkillName: "videoDubbingStudio",
  sceneScopes: ["production"],
  version: "1.0.0",
  parameters: editingParameters,
  outputContract: {
    kind: "audio",
    description: "输出真实配音任务、音频资产和音频时间线片段。",
    persistTo: [".solodrama/production.json"],
  },
  toolPermissions: ["getProduction", "transcribeAudio", "ttsProvider", "startProductionGeneration", "syncProductionGeneration"],
}];

export function studioSkillsFor(kind: StudioKind, scene?: StudioSkillScene) {
  return studioSkillRegistry.filter(skill => skill.studioKinds.includes(kind) && (!scene || skill.sceneScopes.includes(scene)));
}

export function findStudioSkill(id: string) {
  const canonicalId = normalizeStudioSkillId(id) ?? id;
  return studioSkillRegistry.find(skill => skill.id === canonicalId);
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
    scene ? `当前场景：${scene}。` : "",
    `技能说明：${skill.description}`,
    skill.guideWords ? `输入引导：${skill.guideWords}` : "",
    skill.materialGuideWords ? `素材要求：${skill.materialGuideWords}` : "",
    parameterLines.length ? `本次参数：\n${parameterLines.join("\n")}` : "",
    `输出契约：${skill.outputContract.description}`,
    `工具权限：${skill.toolPermissions.join("、")}`,
    "必须复用当前项目的 Production、资产、画布和任务系统；不要新建平行项目结构，不要用空页面或静态占位冒充完成。",
    "先执行当前技能，再报告实际产物、写入位置、未完成项和需要用户确认的付费生成步骤。",
  ].filter(Boolean).join("\n\n");
  return skill.localSkillName ? `/skill:${skill.localSkillName}\n${prompt}` : prompt;
}
