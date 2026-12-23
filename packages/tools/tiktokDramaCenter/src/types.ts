import { z } from "zod";

const relativePath = z.string().trim().min(1).max(4096).refine(value => {
  const normalized = value.replaceAll("\\", "/");
  return !normalized.startsWith("/") && !/^[a-z][a-z\d+.-]*:/i.test(normalized) && !normalized.split("/").includes("..");
}, "必须使用工作区内的相对路径");

const modelKey = z.string().trim().min(1).max(512).describe("providerId::modelId；也接受可唯一匹配的 modelId");
const prompt = z.string().max(100000);

export const languageSchema = z.enum(["en", "es", "zh"]);
export const videoModeSchema = z.enum(["firstFrame", "firstLastFrame", "imageReferences", "text"]);

export const batchConfigSchema = z.strictObject({
  themeId: z.string().trim().min(1).max(128),
  // ACT: 兼容已保存的旧批次标识；解析后统一为 longDramaWorkflow。
  creativeSkill: z.union([
    z.literal("longDramaWorkflow"),
    z.literal("v118workflow").transform(() => "longDramaWorkflow" as const),
    z.literal("legacyTheme"),
  ]).optional(),
  creativeSkillVersion: z.string().trim().min(1).max(64).optional(),
  scriptText: z.string().max(2000000).optional(),
  scriptPath: relativePath.optional(),
  sourceDirectory: relativePath.optional(),
  language: languageSchema.describe("en 为英语，es 为拉美西语，zh 为中文"),
  dramaCount: z.number().int().min(1).max(100).default(1),
  episodesPerDrama: z.number().int().min(1).default(10),
  episodeSeconds: z.number().int().min(10).max(600).default(65),
  shotsPerEpisode: z.number().int().min(1).max(200).default(20),
  shotsPerVideoTask: z.number().int().min(1).max(10).default(3),
  outputDirectory: relativePath.default("tiktokDramaCenter"),
  styleKey: z.string().trim().max(128).optional(),
  stylePrompt: z.string().max(10000).optional(),
  textToImageModel: modelKey,
  imageEditModel: modelKey,
  videoModel: modelKey,
  videoMode: videoModeSchema.default("imageReferences"),
  videoDuration: z.number().positive().max(120).default(10),
  videoRatio: z.string().trim().min(1).max(32).default("9:16"),
  videoResolution: z.string().trim().max(32).optional(),
  videoExecution: z.enum(["standard", "longVideo"]).default("standard"),
  longVideoQuality: z.enum(["quality8", "turbo4"]).default("quality8"),
  audioMode: z.enum(["generate", "tts", "none"]).default("generate"),
  ttsModel: modelKey.optional(),
  voiceDesignModel: modelKey.optional(),
  workbenchBaseUrl: z.string().trim().min(1).max(4096).optional(),
  width: z.number().int().min(240).max(7680).default(1080),
  height: z.number().int().min(240).max(7680).default(1920),
  fps: z.number().int().min(1).max(120).default(30),
  concurrency: z.number().int().min(1).max(32).default(2),
  instanceIds: z.array(z.string().trim().min(1).max(128)).max(64).default([]),
  signedRightsPath: relativePath.optional(),
  fontPath: z.string().trim().max(4096).optional(),
});

export const dramaCharacterSchema = z.object({
  key: z.string().trim().min(1).max(96),
  name: z.string().trim().min(1).max(200),
  role: z.string().trim().max(500).default(""),
  basePrompt: prompt.describe("角色外貌、年龄、发型、服装和配饰描述；不要写构图、背景、视图数量或排版"),
  negativePrompt: prompt.default(""),
  voiceReferencePath: relativePath.optional().describe("Agent 提供的角色音色参考音频（工作区相对路径）"),
  voiceDesignPrompt: z.string().max(10000).optional().describe("Qwen3-TTS VoiceDesign 的自然语言音色描述；未提供时回退角色设定"),
  voiceSampleText: z.string().max(2000).optional().describe("用于设计音色的试听台词；未提供时取该角色首句对白"),
}).passthrough();

export const dramaLocationSchema = z.strictObject({
  key: z.string().trim().min(1).max(96),
  name: z.string().trim().min(1).max(200),
  prompt: prompt.describe("场景空间、建筑、陈设、材质、时段、光照与氛围描述；不要写构图、视图数量或排版"),
  negativePrompt: prompt.default(""),
});

export const dramaPropSchema = z.strictObject({
  key: z.string().trim().min(1).max(96),
  name: z.string().trim().min(1).max(200),
  prompt: prompt.describe("道具外形、结构、材质、配色、尺寸关系、磨损与状态描述；不要写构图、视图数量或排版"),
  negativePrompt: prompt.default(""),
});

export const dramaShotSchema = z.strictObject({
  number: z.number().int().positive(),
  duration: z.number().positive().max(120),
  prompt: prompt,
  videoPrompt: prompt.optional().describe("由 Agent/longDramaWorkflow 编写的该镜头最终视频提示词；流水线只负责提交，不再自行生成"),
  negativePrompt: prompt.default(""),
  videoTransition: z.enum(["cut", "continue"]).optional(),
  shotSize: z.string().trim().max(80).optional(),
  cameraAngle: z.string().trim().max(80).optional(),
  cameraMovement: z.string().trim().max(80).optional(),
  referenceImagePaths: z.array(relativePath).max(9).default([]).describe("Agent/longDramaWorkflow 提供的分镜图或其他图片参考"),
  referenceVideoPaths: z.array(relativePath).max(3).default([]).describe("Agent 提供的视频参考，用于参考、续写或后续二创/复刻"),
  dialogue: z.string().max(20000).default(""),
  subtitle: z.string().max(20000).default(""),
  camera: z.string().max(2000).default(""),
  action: z.string().max(20000).default(""),
  characterKeys: z.array(z.string().trim().min(1).max(96)).max(24).default([]),
  locationKey: z.string().trim().max(96).optional(),
  propKeys: z.array(z.string().trim().min(1).max(96)).max(24).default([]),
});

export const dramaVideoTaskSchema = z.strictObject({
  key: z.string().trim().min(1).max(64),
  episodeNumber: z.number().int().positive().optional().describe("多集计划中建议显式填写所属集数"),
  shotNumbers: z.array(z.number().int().positive()).min(1).max(10),
  prompt: prompt,
  negativePrompt: prompt.default(""),
  referenceImagePaths: z.array(relativePath).max(9).default([]),
  referenceVideoPaths: z.array(relativePath).max(3).default([]),
  audioReferencePaths: z.array(relativePath).max(3).default([]),
});

export const dramaEpisodeSchema = z.strictObject({
  number: z.number().int().positive(),
  title: z.string().trim().min(1).max(200),
  synopsis: z.string().max(20000).default(""),
  script: z.string().max(2000000).default(""),
  shots: z.array(dramaShotSchema).min(1).max(200),
});

export const dramaPlanSchema = z.strictObject({
  title: z.string().trim().min(1).max(200),
  slug: z.string().trim().max(120).optional(),
  logline: z.string().max(10000).default(""),
  synopsis: z.string().max(100000).default(""),
  audience: z.string().max(10000).default(""),
  stylePrompt: z.string().max(10000).default(""),
  coverPrompt: z.string().max(10000).default(""),
  coverTitle: z.string().trim().min(1).max(120),
  coverSubtitle: z.string().trim().max(240).default(""),
  descriptionShort: z.string().max(10000).default(""),
  descriptionMedium: z.string().max(30000).default(""),
  descriptionLong: z.string().max(100000).default(""),
  tags: z.array(z.string().trim().min(1).max(100)).max(100).default([]),
  aigcDisclosure: z.string().max(2000).default("AI-generated content. Characters and events are fictional."),
  characters: z.array(dramaCharacterSchema).min(1).max(80),
  locations: z.array(dramaLocationSchema).min(1).max(120),
  props: z.array(dramaPropSchema).max(200).default([]),
  episodes: z.array(dramaEpisodeSchema).min(1),
  videoTasks: z.array(dramaVideoTaskSchema).max(500).default([]),
});

export const documentEntrySchema = z.strictObject({
  path: relativePath,
  content: z.string().max(4000000),
});

export const dramaJobSchema = z.object({
  index: z.number().int().positive(),
  id: z.uuid(),
  title: z.string().max(200).default(""),
  slug: z.string().max(120).default(""),
  directory: relativePath,
  status: z.enum(["pending", "planning", "generating", "assembling", "packaging", "delivered", "failed"]).default("pending"),
  planPath: relativePath.optional(),
  error: z.string().max(10000).optional(),
  startedAt: z.number().finite().nonnegative().optional(),
  deliveredAt: z.number().finite().nonnegative().optional(),
  updatedAt: z.number().finite().nonnegative(),
});

export const batchStateSchema = z.object({
  version: z.literal(1),
  id: z.uuid(),
  status: z.enum(["ready", "running", "paused", "completed", "failed"]).default("ready"),
  config: batchConfigSchema,
  dramas: z.array(dramaJobSchema),
  currentIndex: z.number().int().nonnegative().default(0),
  createdAt: z.number().finite().nonnegative(),
  updatedAt: z.number().finite().nonnegative(),
});

export type Language = z.infer<typeof languageSchema>;
export type VideoMode = z.infer<typeof videoModeSchema>;
export type BatchConfig = z.infer<typeof batchConfigSchema>;
export type DramaEpisode = z.infer<typeof dramaEpisodeSchema>;
export type DramaPlan = z.infer<typeof dramaPlanSchema>;
export type DramaJob = z.infer<typeof dramaJobSchema>;
export type BatchState = z.infer<typeof batchStateSchema>;
export type DocumentEntry = z.infer<typeof documentEntrySchema>;

export function normalizeRelativePath(value: string) {
  return value.trim().replaceAll("\\", "/").replace(/^\.\//, "").replace(/\/+$/, "");
}

export function safeSlug(value: string) {
  return value.trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "drama";
}



