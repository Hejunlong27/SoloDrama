import type { ToolDefinition } from "@earendil-works/pi-coding-agent";
import type { Rule } from "@form-create/element-ui";
import type { BrowserFfmpegRequest, FfmpegFactory, FfmpegRemoteEvent } from "@solodrama/ffmpeg/types";
import type { Stats } from "@solodrama/file";
import type { ProductionCanvasBinding, ProductionDocument, ScriptUnderstanding } from "@solodrama/production";
import { z } from "zod";

export type { ToolDefinition } from "@earendil-works/pi-coding-agent";
export type { FfmpegFactory, FfmpegCommand, FfprobeData } from "@solodrama/ffmpeg/types";

export const asrRequestSchema = z.strictObject({
  path: z.string().min(1).max(4096).refine(path => !/^(?:[\\/]|[a-z][a-z\d+.-]*:)/i.test(path)
    && !path.replaceAll("\\", "/").split("/").includes(".."), "音频路径必须位于工作区内"),
  lang: z.string().min(1).max(100).optional(),
});

export const toolNameSchema = z.string().max(96).regex(/^[a-z][a-zA-Z0-9]*$/);
export const toolMetadataSchema = z.object({
  name: toolNameSchema,
  version: z.string().trim().min(1).max(100).default(""),
  displayName: z.string().trim().min(1).max(100),
  description: z.string().max(2000),
  prompt: z.string().max(20000).default(""),
  readme: z.string().max(200000).default(""),
  components: z.array(z.string().max(96).regex(/^[a-z][a-zA-Z0-9_]*$/)).max(100)
    .refine(names => new Set(names).size === names.length, "工具组件名称不能重复").default([]),
  author: z.string().max(100),
  github: z.string().refine(value => !value || (URL.canParse(value) && new URL(value).origin === "https://github.com" && !new URL(value).username && !new URL(value).password)),
  configRules: z.array(z.record(z.string(), z.json())).max(100),
});

export interface ToolMetadata {
  name: string;
  version?: string;
  displayName: string;
  description: string;
  prompt?: string;
  readme?: string;
  components?: string[];
  author: string;
  github: string;
  configRules: Rule[];
}

export interface NodeToolInfo {
  nodeId: string;
  name: `node:${string}`;
  nodeLabel?: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface NodeToolCall {
  nodeId: string;
  name: `node:${string}`;
  args: Record<string, unknown>;
}

export interface NodeToolsContext {
  readonly tools: NodeToolInfo[];
  readonly version: number;
  list(nodeIds: string[], names?: string[]): IterableIterator<NodeToolInfo>;
  call(request: NodeToolCall, signal?: AbortSignal): Promise<unknown>;
}

export interface CanvasToolCall {
  name: string;
  args: Record<string, unknown>;
}

export interface CanvasInfo {
  id: string;
  tools: NodeToolInfo[];
}

export interface CanvasContext extends CanvasInfo {
  getNodeLabel?(nodeId: string): string | undefined;
  call(request: CanvasToolCall, signal?: AbortSignal): Promise<unknown>;
}

export interface MediaModel {
  rules?: Rule[];
  supportsPrice?: boolean;
  providerId: string;
  providerLabel: string;
  modelId: string;
  label: string;
  type: "image" | "video" | "audio";
  category?: string;
  mode?: unknown;
  imageSizes?: string[];
  imageRatios?: string[];
  durationResolutionMap?: { duration: number[]; resolution: string[] }[];
  audio?: boolean | "optional";
  voices?: { title: string; voice: string }[];
}

export interface MediaReference {
  path: string;
  mimeType: string;
}

/** referenceOrder[0] 对应 {{ref 1}}；媒体 index 为分类数组的零基下标。 */
export type VideoReference = { type: "image" | "video" | "audio"; index: number }
  | { type: "firstFrame" | "lastFrame" | "text" };

export interface MediaGenerationRequest {
  providerId: string;
  modelId: string;
  prompt: string;
  other?: Record<string, unknown>;
  outputDirectory?: string;
  outputBaseName?: string;
  images?: MediaReference[];
  videos?: MediaReference[];
  audios?: MediaReference[];
  firstFrame?: MediaReference;
  lastFrame?: MediaReference;
  /** 原引用顺序，媒体 index 为分类数组的零基下标。 */
  referenceOrder?: VideoReference[];
  ratio?: string;
  size?: string;
  resolution?: string;
  duration?: number;
  generateAudio?: boolean;
  voice?: string;
  speed?: number;
  volume?: number;
  pitch?: number;
  language?: string;
  format?: string;
  sampleRate?: number;
  mode?: "singleImage" | "startEndRequired" | "endFrameOptional" | "startFrameOptional" | "text"
    | (`${"image" | "video" | "audio"}Reference:${number}`)[];
}

export interface GeneratedMedia {
  path: string;
  mimeType: string;
  mediaType: "image" | "video" | "audio";
}

export interface MediaTaskHandle {
  taskId: string;
  state?: string;
}

export interface MediaContext {
  listModels(): Promise<MediaModel[]>;
  getDefaultModel?(type: "image" | "video" | "audio"): Promise<{ providerId: string; modelId: string } | null>;
  generateImage(request: MediaGenerationRequest, signal?: AbortSignal): Promise<GeneratedMedia[]>;
  generateVideo(request: MediaGenerationRequest, signal?: AbortSignal): Promise<GeneratedMedia[]>;
  generateAudio(request: MediaGenerationRequest, signal?: AbortSignal): Promise<GeneratedMedia[]>;
  /** 持久任务入口：先返回 taskId，再等待；用于进程重启后的恢复。 */
  startTask?(mediaType: "image" | "video" | "audio", request: MediaGenerationRequest): Promise<MediaTaskHandle>;
  waitTask?(taskId: string, signal?: AbortSignal): Promise<GeneratedMedia[]>;
}

export interface QuestionField {
  field: string;
  title: string;
  type: "input" | "textarea" | "radio" | "checkbox" | "select" | "inputNumber" | "switch";
  required?: boolean;
  options?: string[];
  placeholder?: string;
}

export interface QuestionRequest {
  title: string;
  question: string;
  options?: string[];
  fields?: QuestionField[];
}

export interface QuestionAnswer {
  answer: string;
  values?: Record<string, string | number | boolean | string[]>;
  skipped?: boolean;
}

export type ToolCall = {
  id: string;
  name: string;
  args?: Record<string, unknown>;
  status: "running" | "success" | "error" | "interrupted";
  result?: string;
  question?: QuestionRequest & { callId: string };
};

export interface QuestionContext {
  ask(toolCallId: string, request: QuestionRequest, signal?: AbortSignal): Promise<QuestionAnswer>;
}

export type SkillScope = "workspace" | "global";
export type SkillLocation = { name: string; scope?: SkillScope; path?: string };
export type SkillDocument = { name: string; scope: SkillScope; path: string; content: string };

export type ProductionGenerationRequest = {
  targetType: "shot" | "storyboard" | "storyboardSheet" | "shotImage" | "blocking" | "characterReference" | "locationReference" | "propReference" | "voice" | "voiceDesign" | "music" | "sfx";
  targetId: string;
  mediaType: "image" | "video" | "audio";
  providerId: string;
  modelId: string;
  prompt?: string;
  negativePrompt?: string;
  referenceAssetIds?: string[];
  videoGroupShotIds?: string[];
  firstFrameAssetId?: string;
  lastFrameAssetId?: string;
  workflowId?: string;
  workflowVersion?: number;
  instanceId?: string;
  ratio?: string;
  size?: string;
  resolution?: string;
  duration?: number;
  voice?: string;
  speed?: number;
  language?: string;
  format?: string;
  continueFromPreviousShot?: boolean;
};

export type ProductionCanvasSource = {
  id: string;
  label: string;
  kind: "script" | "image" | "video" | "audio";
  suggestedTarget: "episode" | "character" | "location" | "prop" | "shot" | "asset";
  canvasPath?: string;
  nodeId?: string;
  sourceHash?: string;
  binding?: ProductionCanvasBinding;
};

export type ProductionCanvasDiffStatus = "added" | "unchanged" | "canvasChanged" | "productionChanged" | "conflict" | "sourceMissing" | "targetMissing";
export type ProductionCanvasDiff = {
  revision: number;
  documentId: string;
  canvasCount: number;
  boundCount: number;
  skippedFiles: number;
  counts: Record<ProductionCanvasDiffStatus, number>;
  conflictCount: number;
  items: Array<{
    id: string;
    status: ProductionCanvasDiffStatus;
    suggestedAction: "none" | "import" | "publish" | "resolve" | "rebind";
    legacyBaselineUnknown: boolean;
    bindingId?: string;
    sourceId?: string;
    entityType?: "episode" | "character" | "location" | "prop" | "shot" | "asset";
    entityId?: string;
  }>;
};
export type ProductionCanvasPublishInput = {
  canvasPath: string;
  targets?: Array<{ entityType: "episode" | "character" | "location" | "prop" | "shot" | "asset"; entityId: string }>;
  requestId?: string;
};
export type ProductionCanvasConflictInput = {
  bindingId: string;
  strategy: "useCanvas" | "keepProduction" | "createCopy" | "merge";
  expectedSourceHash?: string;
  expectedProductionHash?: string;
  mergedText?: string;
  requestId?: string;
};

export interface ProductionContext {
  get(): Promise<ProductionDocument>;
  applyUnderstanding(expectedRevision: number, result: ScriptUnderstanding, source: {
    kind: string; input: string; providerId?: string; modelId?: string; section: string; rawResponse?: string;
  }, options?: { force?: boolean; sections?: string[] }): Promise<ProductionDocument>;
  startGeneration(expectedRevision: number, input: ProductionGenerationRequest): Promise<{ itemId: string; taskId: string; task: unknown }>;
  createStoryboardSheet(expectedRevision: number, episodeId: string, gridSize: 9 | 25): Promise<ProductionDocument>;
  sliceStoryboardSheet(expectedRevision: number, sheetId: string): Promise<ProductionDocument>;
  syncProjectFiles(expectedRevision?: number): Promise<ProductionDocument>;
  syncGeneration(expectedRevision?: number, resume?: boolean): Promise<ProductionDocument>;
  confirmEntity(expectedRevision: number, targetType: string, targetId: string | undefined, confirmed: boolean): Promise<ProductionDocument>;
  attachReference(expectedRevision: number, input: { targetType: "character" | "location" | "prop"; targetId: string; assetId: string; kind?: string; confirmed?: boolean }): Promise<ProductionDocument>;
  selectTake(expectedRevision: number, shotId: string, takeId: string): Promise<ProductionDocument>;
  mutate(expectedRevision: number, action: string, mutate: (document: ProductionDocument) => void | Promise<void>): Promise<ProductionDocument>;
  listCanvasSources(): Promise<{ sources: ProductionCanvasSource[]; canvasCount: number; boundCount: number; skippedFiles: number }>;
  previewCanvasSync(): Promise<{ revision: number; documentId: string; canvasCount: number; boundCount: number; skippedFiles: number; sources: ProductionCanvasSource[]; targets: Array<{ entityType: string; entityId: string; label: string; revision: number; confirmed: boolean; hasOutputBinding: boolean }> }>;
  diffCanvasSync(options?: { sourceId?: string; entityType?: "episode" | "character" | "location" | "prop" | "shot" | "asset"; entityId?: string }): Promise<ProductionCanvasDiff>;
  importCanvasSource(expectedRevision: number, sourceId: string, options: { targetType?: ProductionCanvasSource["suggestedTarget"]; targetId?: string; expectedSourceHash?: string; requestId?: string }): Promise<{ document: ProductionDocument; binding?: ProductionCanvasBinding }>;
  publishProductionChanges(expectedRevision: number, input: ProductionCanvasPublishInput): Promise<{ document: ProductionDocument; created: number; updated: number; unchanged: number; bindings: ProductionCanvasBinding[]; idempotent: boolean; canvasWritten: boolean }>;
  resolveCanvasConflict(expectedRevision: number, input: ProductionCanvasConflictInput): Promise<{ document: ProductionDocument; binding?: ProductionCanvasBinding; strategy: ProductionCanvasConflictInput["strategy"]; status: "resolved" | "unchanged"; idempotent: boolean; canvasWritten: boolean }>;
}
export interface SkillContext {
  list(scope?: SkillScope): { name: string; description: string; scope: SkillScope; filePath: string; disableModelInvocation: boolean }[];
  read(request: SkillLocation, signal?: AbortSignal): Promise<SkillDocument>;
  create(request: SkillLocation & { content: string }, signal?: AbortSignal): Promise<Omit<SkillDocument, "content">>;
  update(request: SkillLocation & { content: string }, signal?: AbortSignal): Promise<Omit<SkillDocument, "content">>;
}

export interface ToolFiles {
  readFile(path: string, readOnly?: boolean, options?: { signal?: AbortSignal; maxBytes?: number }): Promise<Buffer>;
  access(path: string, readOnly?: boolean): Promise<void>;
  stat(path: string, readOnly?: boolean): Promise<Stats>;
  readdir(path: string, readOnly?: boolean, signal?: AbortSignal): Promise<string[]>;
  detectImageMimeType(path: string, readOnly?: boolean): Promise<string | null>;
  writeFile(path: string, content: string | Uint8Array, exclusive?: boolean): Promise<void>;
  mkdir(path: string, recursive?: boolean): Promise<void>;
  rename(path: string, target: string): Promise<void>;
  remove(path: string, recursive?: boolean): Promise<void>;
  copyFile(path: string, target: string, exclusive?: boolean): Promise<void>;
  importImage(url: string): Promise<{ path: string; mimeType: string }>;
}

export type LongVideoReferenceInput = {
  path: string;
  label?: string;
  role?: "character" | "location" | "prop" | "style" | "keyframe" | "pose" | "audio";
};

export type LongVideoSegmentInput = {
  prompt: string;
  durationSeconds: number;
  transition?: "cut" | "continue";
  referencePaths?: string[];
  masterReferencePaths?: string[];
  firstFramePath?: string;
  contextFrames?: 5 | 22 | 39 | 56;
};

export type LongVideoStartInput = {
  title?: string;
  quality?: "quality8" | "turbo4";
  resolution?: string;
  aspectRatio?: "9:16" | "16:9" | "1:1";
  targetDurationSeconds?: number;
  contextFrames?: 5 | 22 | 39 | 56;
  seed?: number;
  audioMode?: "generate" | "none";
  masterPrompt?: string;
  masterReferences: LongVideoReferenceInput[];
  segments: LongVideoSegmentInput[];
};

export type LongVideoJob = {
  id: string;
  status: string;
  segments: Array<{ index: number; status: string; error?: string; outputPath?: string }>;
  outputPath?: string;
  duration?: number;
  error?: string;
  plan?: { fps?: number; audioMode?: "generate" | "none"; segments?: Array<{ index: number; plannedFrames?: number }> };
};

export type LongVideoContext = {
  start(input: LongVideoStartInput): Promise<LongVideoJob>;
  status(jobId: string): Promise<LongVideoJob>;
  cancel(jobId: string): Promise<LongVideoJob>;
};

export type ProjectBudgetContext = {
  summary(input?: { currency?: string }): Promise<unknown>;
  update(input: { currency?: string; limits: Array<{ currency: string; amount: string | null }>; reason?: string }): Promise<unknown>;
};
export interface ToolContext {
  /** 平台要求模型请求统一路由时，阻止插件直接使用独立供应商凭据。 */
  requireDirectModelAccess?(): void;
  asr: {
    transcribe(path: string, options?: { lang?: string; signal?: AbortSignal }): Promise<string>;
  };
  assets?: { execute: ToolDefinition["execute"] };
  sandbox?: { execute: ToolDefinition["execute"] };
  browser?: {
    execute(sessionId: string, args: Record<string, unknown>, config: Record<string, unknown>, signal?: AbortSignal,
      onUpdate?: Parameters<ToolDefinition["execute"]>[3]): ReturnType<ToolDefinition["execute"]>;
  };
  ffmpeg(signal?: AbortSignal): Promise<FfmpegFactory>;
  executeFfmpeg(request: BrowserFfmpegRequest, emit: (event: FfmpegRemoteEvent) => void, signal?: AbortSignal): Promise<void>;
  media?: MediaContext;
  canvas?: CanvasContext;
  question?: QuestionContext;
  skills?: SkillContext;
  production?: ProductionContext;
  longVideo?: LongVideoContext;
  projectBudget?: ProjectBudgetContext;
  cwd: string;
  config: Record<string, unknown>;
  files: ToolFiles;
  resolvePath(path: string, readOnly?: boolean): Promise<string>;
  writeFile(path: string, content: string): Promise<void>;
  sdk: Pick<typeof import("@earendil-works/pi-coding-agent"),
    "defineTool" | "createReadToolDefinition" | "createWriteToolDefinition" |
    "createEditToolDefinition" | "createLsToolDefinition" | "detectSupportedImageMimeTypeFromFile">;
}

export interface ToolPlugin {
  validateConfig(config: Record<string, unknown>): Record<string, unknown>;
  createTools(context: ToolContext): ToolDefinition[] | Promise<ToolDefinition[]>;
}
