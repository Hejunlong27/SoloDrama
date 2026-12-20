import { z } from "zod";

export const platformSchema = z.enum(["tiktokDramaCenter", "reelShort", "dramaBox", "shortMax", "generic3x4"]);
export const coverLanguageSchema = z.enum(["zh", "en", "es"]);
export const coverStyleSchema = z.enum(["romance", "family", "revenge", "fantasy", "urban", "suspense", "comedy", "costume"]);
export const coverCompositionSchema = z.enum(["couple", "family", "hero", "ensemble", "closeUp"]);
export const coverTextPositionSchema = z.enum(["bottomCenter", "lowerLeft", "lowerRight", "center"]);
export const relativePathSchema = z.string().trim().min(1).max(4096).refine(value => {
  const normalized = value.replaceAll("\\", "/");
  return !normalized.startsWith("/") && !/^[a-z][a-z\d+.-]*:/i.test(normalized) && !normalized.split("/").includes("..");
}, "必须使用工作区内的相对路径");

export const pluginConfigSchema = z.strictObject({
  defaultOutputDirectory: relativePathSchema.default("09-发行/短剧提审包"),
  defaultPlatform: platformSchema.default("tiktokDramaCenter"),
  coverWidth: z.number().int().min(720).max(2160).default(1080),
  coverHeight: z.number().int().min(960).max(2880).default(1440),
  screenshotLimit: z.number().int().min(4).max(20).default(12),
  browserBaseUrl: z.string().trim().url().default("http://127.0.0.1:10888"),
  defaultCoverStyle: coverStyleSchema.default("romance"),
  defaultCoverModelKey: z.string().trim().min(1).max(512).default("solodramaRunningHubClosed::gptImage26Flare"),
  allowUnknownCostSubmit: z.boolean().default(false),
  licenseeName: z.string().trim().max(500).default(""),
  licensorName: z.string().trim().max(500).default(""),
  contractName: z.string().trim().max(500).default(""),
}).strict();

export const inspectSchema = z.strictObject({
  platform: platformSchema.optional(),
}).strict();

export const prepareSchema = z.strictObject({
  outputDirectory: relativePathSchema.optional(),
  platform: platformSchema.optional(),
  title: z.string().trim().min(1).max(200).optional(),
  coverPath: relativePathSchema,
  screenshotLimit: z.number().int().min(4).max(20).optional(),
  browserBaseUrl: z.string().trim().url().optional(),
  rightsDocumentPath: relativePathSchema.optional(),
  licenseeName: z.string().trim().max(500).optional(),
  licensorName: z.string().trim().max(500).optional(),
  contractName: z.string().trim().max(500).optional(),
  statementDate: z.string().trim().max(100).optional(),
  createFileInfoScreenshots: z.boolean().default(true),
  overwrite: z.boolean().default(false),
}).strict();

export type PluginConfig = z.infer<typeof pluginConfigSchema>;
export type PrepareRequest = z.infer<typeof prepareSchema>;

export type ReviewMaterialPolicy = { rights: "verified"; titleConfirmation: "template" | "verified" };

export type ReviewPlatformSpec = {
  id: z.infer<typeof platformSchema>;
  label: string;
  aspect: "3:4";
  width: number;
  height: number;
  safeArea: { top: number; right: number; bottom: number; left: number };
  aiEvidence: { min: number; max: number; requirements: string[] };
  rawEvidence: { min: number; max: number; requirements: string[] };
  coverVerification: string;
  countVerification: string;
  sources: string[];
  materialPolicy: ReviewMaterialPolicy;
};

export type CaptureAsset = {
  id: string;
  path: string;
  mimeType: string;
  type: "image" | "video" | "audio";
  label: string;
};

export type AiCaptureItem = {
  id: string;
  kind: "script" | "character" | "location" | "prop" | "storyboard";
  title: string;
  outputPath: string;
  episodeId?: string;
  entityId?: string;
  shotIds?: string[];
  assetIds: string[];
};

export type RawFileInfo = {
  name: string;
  kind: string;
  path: string;
  sourcePath: string;
  bytes: number;
  sha256: string;
  previewAssetId?: string;
  previewText?: string;
};

export type RawInfoCaptureItem = {
  id: string;
  title: string;
  outputPath: string;
  files: RawFileInfo[];
};

export type CapturePlan = {
  version: 1;
  projectName: string;
  outputRoot: string;
  resultPath: string;
  aiItems: AiCaptureItem[];
  rawInfoItems: RawInfoCaptureItem[];
  assets: CaptureAsset[];
  generatedAt: string;
};

export type CaptureResult = {
  status: "completed" | "failed";
  error?: string;
  files: Array<{ kind: "ai" | "rawInfo"; id: string; title: string; path: string; bytes: number; width: number; height: number }>;
  completedAt?: string;
};


export const coverPlanRequestSchema = z.strictObject({
  language: coverLanguageSchema,
  style: coverStyleSchema.optional(),
  composition: coverCompositionSchema.optional(),
  textPosition: coverTextPositionSchema.optional(),
  typographyDirection: z.string().trim().max(2000).optional(),
  title: z.string().trim().min(1).max(200).optional(),
  subtitle: z.string().trim().max(300).optional(),
  referencePaths: z.array(relativePathSchema).max(16).optional(),
  platform: platformSchema.optional(),
}).strict();

export const coverReferenceSchema = z.object({
  path: relativePathSchema,
  mimeType: z.string().trim().min(1).max(256),
  label: z.string().trim().max(200),
});

export const coverTypographySchema = z.object({
  direction: z.string().max(4000),
  fill: z.string().max(1000),
  outline: z.string().max(1000),
  depth: z.string().max(1000),
  caseStyle: z.string().max(1000),
});

export const coverPlanSchema = z.object({
  version: z.literal(1),
  platform: platformSchema,
  language: coverLanguageSchema,
  style: coverStyleSchema,
  title: z.string().min(1).max(200),
  subtitle: z.string().max(300).optional(),
  composition: coverCompositionSchema,
  textPosition: coverTextPositionSchema,
  typography: coverTypographySchema,
  palette: z.string().max(2000),
  lighting: z.string().max(2000),
  background: z.string().max(4000),
  prompt: z.string().min(1).max(12000),
  negativePrompt: z.string().max(6000),
  references: z.array(coverReferenceSchema).min(1).max(16),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

export const generateCoverSchema = z.strictObject({
  plan: coverPlanSchema,
  modelKey: z.string().trim().min(1).max(512).optional(),
  outputPath: relativePathSchema,
  allowUnknownCostSubmit: z.boolean().default(false),
}).strict();

export type CoverPlanRequest = z.infer<typeof coverPlanRequestSchema>;
export type CoverPlan = z.infer<typeof coverPlanSchema>;
export type GenerateCoverRequest = z.infer<typeof generateCoverSchema>;
