import { z } from "zod";

const id = z.uuid();
const timestamp = z.number().finite().nonnegative();
const mediaType = z.enum(["image", "video", "audio"]);
const status = z.enum(["draft", "queued", "generating", "completed", "failed", "cancelled", "interrupted", "timeout", "confirmed", "rejected"]);
export const generationExecutionStatusSchema = z.enum(["queued", "generating", "completed", "failed", "cancelled", "interrupted", "timeout"]);

export const productionAssetSchema = z.object({
  id,
  type: mediaType,
  path: z.string().min(1).max(4096),
  mimeType: z.string().min(1).max(256),
  name: z.string().max(512).optional(),
  sourceTaskId: z.string().max(128).optional(),
  providerId: z.string().max(96).optional(),
  modelId: z.string().max(256).optional(),
  instanceId: z.string().max(128).optional(),
  workflowId: z.string().max(128).optional(),
  workflowVersion: z.number().int().positive().optional(),
  metadata: z.record(z.string(), z.json()).optional(),
  version: z.number().int().positive().default(1),
  previousAssetId: id.optional(),
  confirmed: z.boolean().default(false),
  createdAt: timestamp,
});

export const canvasSyncStatusSchema = z.enum(["synced", "canvasChanged", "productionChanged", "conflict", "sourceMissing", "targetMissing"]);

export const canvasBindingSchema = z.object({
  id,
  sourceId: z.string().regex(/^[a-f0-9]{64}$/),
  entityType: z.enum(["episode", "character", "location", "prop", "shot", "asset"]),
  entityId: id,
  productionEntityId: id.optional(),
  productionRevision: z.number().int().nonnegative().optional(),
  entityRevision: z.number().int().nonnegative().optional(),
  canvasPath: z.string().min(1).max(4096),
  nodeId: z.string().min(1).max(512),
  relation: z.enum(["source", "reference", "output"]).default("source"),
  sourceHash: z.string().regex(/^[a-f0-9]{64}$/),
  canvasHash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  productionHash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  syncStatus: canvasSyncStatusSchema.optional(),
  lastSyncedAt: timestamp.optional(),
  importedAt: timestamp,
  updatedAt: timestamp.optional(),
});

export const canvasOperationSchema = z.object({
  id,
  requestId: z.string().min(1).max(128).optional(),
  kind: z.enum(["import", "publish", "resolve"]),
  action: z.enum(["create", "update", "noop", "resolve"]),
  actorId: z.string().min(1).max(128).optional(),
  actorRole: z.enum(["admin", "user", "system"]).optional(),
  sourceId: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  canvasPath: z.string().min(1).max(4096).optional(),
  entityType: z.enum(["episode", "character", "location", "prop", "shot", "asset"]).optional(),
  entityId: id.optional(),
  bindingId: id.optional(),
  entityRevision: z.number().int().nonnegative().optional(),
  productionRevision: z.number().int().nonnegative().optional(),
  result: z.enum(["created", "updated", "unchanged", "resolved"]),
  requestHash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  detail: z.string().max(2000).optional(),
  createdAt: timestamp,
});

export const generationJobSchema = z.object({
  id,
  taskId: z.string().min(1).max(128),
  kind: z.enum(["storyboard", "storyboardSheet", "shotImage", "blocking", "comicPanelImage", "comicVoice", "characterReference", "locationReference", "propReference", "voice", "voiceDesign", "videoDubbing", "music", "sfx"]),
  mediaType: mediaType,
  targetId: id,
  variantId: id.optional(),
  batchId: id.optional(),
  batchItemId: id.optional(),
  providerId: z.string().max(96),
  modelId: z.string().max(256),
  status,
  executionStatus: generationExecutionStatusSchema.optional(),
  assetId: id.optional(),
  error: z.string().max(4000).optional(),
  createdAt: timestamp,
  updatedAt: timestamp,
});

export const takeSchema = z.object({
  id,
  shotId: id,
  number: z.number().int().positive(),
  status,
  executionStatus: generationExecutionStatusSchema.optional(),
  selected: z.boolean().default(false),
  batchId: id.optional(),
  batchItemId: id.optional(),
  taskId: z.string().max(128).optional(),
  workflowId: z.string().max(128).optional(),
  workflowVersion: z.number().int().positive().optional(),
  providerId: z.string().max(96).optional(),
  instanceId: z.string().max(128).optional(),
  modelId: z.string().max(256).optional(),
  prompt: z.string().max(100000).default(""),
  negativePrompt: z.string().max(100000).default(""),
  referenceAssetIds: z.array(id).default([]),
  videoGroupShotIds: z.array(id).optional(),
  firstFrameAssetId: id.optional(),
  firstFrameSourceHash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  seam: z.object({
    mode: z.enum(["none", "tailFrame", "referenceSheet", "nativeMotionContext", "segmentGuide", "window", "extend"]).default("none"),
    sourceShotId: id.optional(),
    sourceTakeId: id.optional(),
    sourceAssetId: id.optional(),
    contextAssetIds: z.array(id).default([]),
    contextFrames: z.number().int().positive().max(256).optional(),
    audioContextFrames: z.number().int().positive().max(256).optional(),
    prefixTrimFrames: z.number().int().nonnegative().optional(),
  }).optional(),
  seed: z.number().int().optional(),
  parameters: z.record(z.string(), z.json()).default({}),
  outputAssetId: id.optional(),
  createdAt: timestamp,
  updatedAt: timestamp,
  startedAt: timestamp.optional(),
  completedAt: timestamp.optional(),
  durationMs: z.number().int().nonnegative().optional(),
  error: z.string().max(4000).optional(),
});

export const shotSchema = z.object({
  id,
  sceneId: id,
  number: z.number().int().positive(),
  title: z.string().max(200).default(""),
  duration: z.number().positive().max(3600).default(5),
  shotSize: z.string().max(80).default("中景"),
  cameraAngle: z.string().max(80).default("平视"),
  cameraMovement: z.string().max(80).default("固定"),
  description: z.string().max(10000).default(""),
  action: z.string().max(10000).default(""),
  positions: z.string().max(10000).default(""),
  expressions: z.string().max(10000).default(""),
  dialogue: z.string().max(100000).default(""),
  ambientSound: z.string().max(10000).default(""),
  characterIds: z.array(id).default([]),
  propIds: z.array(id).default([]),
  firstFramePrompt: z.string().max(100000).default(""),
  lastFramePrompt: z.string().max(100000).default(""),
  videoPrompt: z.string().max(100000).default(""),
  h3VideoPrompt: z.string().max(100000).optional(),
  happywanVideoPrompt: z.string().max(100000).optional(),
  takes: z.array(takeSchema).default([]),
  selectedTakeId: id.optional(),
  storyboardAssetId: id.optional(),
  firstFrameAssetId: id.optional(),
  firstFrameSource: z.enum(["storyboardSheet", "manual", "generated"]).optional(),
  firstFrameLocked: z.boolean().optional(),
  firstFrameSourceHash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  storyboardSheetId: id.optional(),
  storyboardCellIndex: z.number().int().nonnegative().optional(),
  shotImageAssetId: id.optional(),
  blockingAssetId: id.optional(),
  continuationSourceShotId: id.optional(),
  continuationTakeId: id.optional(),
  videoTransition: z.enum(["cut", "continue"]).optional(),
  videoReferenceAssetIds: z.array(id).optional(),
  comicShape: z.enum(["wide", "square", "tall"]).optional(),
  comicCaption: z.string().max(10000).optional(),
  comicSfx: z.string().max(10000).optional(),
  generationOptions: z.object({
    storyboardEnabled: z.boolean().default(true),
    shotImageEnabled: z.boolean().default(false),
    blockingEnabled: z.boolean().default(false),
    useStoryboardReference: z.boolean().default(true),
    useShotImageReference: z.boolean().default(true),
    useBlockingReference: z.boolean().default(true),
    continueFromPreviousShot: z.boolean().default(false),
    imageModelKey: z.string().max(1024).optional(),
    videoModelKey: z.string().max(1024).optional(),
    promptModelKey: z.string().max(1024).optional(),
    videoPromptMode: z.enum(["h3", "happywan", "general"]).optional(),
    videoResolution: z.string().max(64).optional(),
    videoRatio: z.string().max(32).optional(),
    videoOther: z.record(z.string(), z.json()).optional(),
    imageSize: z.string().max(64).optional(),
    imageRatio: z.string().max(32).optional(),
  }).optional(),
  confirmed: z.boolean().default(false),
  revision: z.number().int().nonnegative().default(0),
  createdAt: timestamp,
  updatedAt: timestamp,
});

export const sceneSchema = z.object({
  id,
  episodeId: id,
  number: z.number().int().positive(),
  title: z.string().max(200).default(""),
  description: z.string().max(20000).default(""),
  locationId: id.optional(),
  characterIds: z.array(id).default([]),
  propIds: z.array(id).default([]),
  comicLayout: z.enum(["grid2", "grid3", "cinematic", "vertical"]).optional(),
  status,
  shots: z.array(shotSchema).default([]),
  confirmed: z.boolean().default(false),
  revision: z.number().int().nonnegative().default(0),
  createdAt: timestamp,
  updatedAt: timestamp,
});

export const episodeSchema = z.object({
  id,
  number: z.number().int().positive(),
  title: z.string().max(200).default(""),
  synopsis: z.string().max(20000).default(""),
  script: z.string().max(2000000).default(""),
  status,
  scenes: z.array(sceneSchema).default([]),
  confirmed: z.boolean().default(false),
  revision: z.number().int().nonnegative().default(0),
  createdAt: timestamp,
  updatedAt: timestamp,
});

export const referenceImageSchema = z.object({ id, assetId: id, kind: z.string().max(80).default("reference"), confirmed: z.boolean().default(false) });

export const productionVariantSchema = z.object({
  id,
  name: z.string().min(1).max(160),
  prompt: z.string().max(40000).default(""),
  assetId: id.optional(),
  confirmed: z.boolean().default(false),
  createdAt: timestamp,
  updatedAt: timestamp,
});

export const characterSchema = z.object({
  id,
  name: z.string().min(1).max(200),
  description: z.string().max(20000).default(""),
  appearance: z.string().max(20000).default(""),
  visualDescription: z.string().max(40000).optional(),
  personality: z.string().max(20000).default(""),
  age: z.string().max(80).default(""),
  clothingVersions: z.array(z.object({ id, name: z.string().max(160), description: z.string().max(10000).default(""), assetIds: z.array(id).default([]), confirmed: z.boolean().default(false) })).default([]),
  visualProfile: z.object({ face: z.string().max(10000).default(""), hair: z.string().max(10000).default(""), body: z.string().max(10000).default(""), style: z.string().max(10000).default("") }).default({ face: "", hair: "", body: "", style: "" }),
  imagePrompt: z.string().max(100000).optional(),
  masterImageAssetId: id.optional(),
  variants: z.array(productionVariantSchema).optional(),
  referenceImages: z.array(referenceImageSchema).default([]),
  voice: z.object({ providerId: z.string().max(96).optional(), voiceId: z.string().max(256).optional(), speed: z.number().optional(), language: z.string().max(64).optional(), designPrompt: z.string().max(10000).optional(), previewText: z.string().max(10000).optional(), previewAssetId: id.optional(), emotion: z.string().max(256).optional(), instructions: z.string().max(10000).optional() }).default({}),
  relationships: z.array(z.object({ characterId: id, label: z.string().max(160), description: z.string().max(10000).default("") })).default([]),
  confirmed: z.boolean().default(false),
  revision: z.number().int().nonnegative().default(0),
  createdAt: timestamp,
  updatedAt: timestamp,
});

export const locationSchema = z.object({
  id,
  name: z.string().min(1).max(200),
  description: z.string().max(20000).default(""),
  spatialStructure: z.string().max(20000).default(""),
  lighting: z.string().max(10000).default(""),
  colorPalette: z.string().max(10000).default(""),
  timeOfDay: z.string().max(200).default(""),
  atmosphere: z.string().max(10000).default(""),
  imagePrompt: z.string().max(100000).optional(),
  masterImageAssetId: id.optional(),
  variants: z.array(productionVariantSchema).optional(),
  referenceImages: z.array(referenceImageSchema).default([]),
  propIds: z.array(id).default([]),
  confirmed: z.boolean().default(false),
  revision: z.number().int().nonnegative().default(0),
  createdAt: timestamp,
  updatedAt: timestamp,
});

export const propSchema = z.object({
  id,
  name: z.string().min(1).max(200),
  description: z.string().max(20000).default(""),
  imagePrompt: z.string().max(100000).optional(),
  masterImageAssetId: id.optional(),
  variants: z.array(productionVariantSchema).optional(),
  referenceImages: z.array(referenceImageSchema).default([]),
  confirmed: z.boolean().default(false),
  revision: z.number().int().nonnegative().default(0),
  createdAt: timestamp,
  updatedAt: timestamp,
});

export const timelineItemSchema = z.object({
  id,
  kind: z.enum(["video", "audio", "subtitle", "music", "sfx", "remotion"]),
  shotId: id.optional(),
  takeId: id.optional(),
  assetId: id.optional(),
  start: z.number().nonnegative(),
  duration: z.number().positive(),
  track: z.string().max(120),
  text: z.string().max(100000).optional(),
  volume: z.number().min(0).max(4).default(1),
  muted: z.boolean().default(false),
  transition: z.enum(["cut", "fade"]).default("cut"),
  origin: z.enum(["shot_selection", "generation_sync", "manual", "imported"]).optional(),
  userModified: z.boolean().optional(),
});

export const storyboardCellSchema = z.object({
  id,
  index: z.number().int().nonnegative(),
  row: z.number().int().nonnegative(),
  column: z.number().int().nonnegative(),
  shotId: id.optional(),
  assetId: id.optional(),
  confirmed: z.boolean().default(false),
  crop: z.object({
    x: z.number().int().nonnegative(),
    y: z.number().int().nonnegative(),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
  createdAt: timestamp,
  updatedAt: timestamp,
});

export const storyboardSheetSchema = z.object({
  id,
  episodeId: id,
  index: z.number().int().positive().default(1),
  assetId: id.optional(),
  status: z.enum(["draft", "generating", "completed", "failed", "cancelled", "interrupted", "timeout"]).default("draft"),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  rows: z.union([z.literal(3), z.literal(5)]).default(5),
  columns: z.union([z.literal(3), z.literal(5)]).default(5),
  prompt: z.string().max(100000).default(""),
  providerId: z.string().max(96).optional(),
  modelId: z.string().max(256).optional(),
  shotIds: z.array(id).max(25).default([]),
  cells: z.array(storyboardCellSchema).max(25).default([]),
  error: z.string().max(4000).optional(),
  confirmed: z.boolean().default(false),
  createdAt: timestamp,
  updatedAt: timestamp,
});

export const episodeVideoSegmentSchema = z.object({
  shotId: id,
  index: z.number().int().nonnegative(),
  status: z.enum(["queued", "running", "completed", "failed", "cancelled", "interrupted", "timeout"]).default("queued"),
  taskId: z.string().max(128).optional(),
  takeId: id.optional(),
  assetId: id.optional(),
  firstFrameAssetId: id.optional(),
  continuityContextAssetId: id.optional(),
  continuityLastFrameAssetId: id.optional(),
  groupId: z.string().max(128).optional(),
  transition: z.enum(["cut", "continue"]).optional(),
  resolvedReferenceAssetIds: z.array(id).optional(),
  contextFrames: z.number().int().positive().max(256).optional(),
  plannedFrames: z.number().int().positive().optional(),
  promptSnapshot: z.string().max(100000).optional(),
  outputHash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  quality: z.enum(["quality8", "turbo4"]).optional(),
  error: z.string().max(4000).optional(),
  startedAt: timestamp.optional(),
  completedAt: timestamp.optional(),
});

export const episodeVideoJobSchema = z.object({
  id,
  episodeId: id,
  sheetId: id.optional(),
  batchId: id.optional(),
  batchItemId: id.optional(),
  mode: z.enum(["firstFrame", "continuity", "longVideo"]),
  status: z.enum(["queued", "running", "completed", "failed", "cancelled", "interrupted", "timeout"]).default("queued"),
  providerId: z.string().min(1).max(96),
  modelId: z.string().min(1).max(256),
  resolution: z.string().max(64).optional(),
  workflowId: z.string().max(128).optional(),
  instanceId: z.string().max(128).optional(),
  contextFrames: z.union([z.literal(5), z.literal(22), z.literal(39), z.literal(56)]).default(22),
  quality: z.enum(["quality8", "turbo4"]).optional(),
  other: z.record(z.string(), z.json()).optional(),
  planHash: z.string().max(128).optional(),
  planSnapshot: z.record(z.string(), z.json()).optional(),
  masterReferenceAssetIds: z.array(id).optional(),
  targetDurationSeconds: z.number().positive().max(3600).optional(),
  selectedSegmentIndexes: z.array(z.number().int().nonnegative()).optional(),
  groups: z.array(z.object({
    id: z.string().min(1).max(128),
    mode: z.enum(["cut", "continuous", "window"]),
    segmentIndexes: z.array(z.number().int().nonnegative()).min(1),
    contextFrames: z.number().int().positive().max(256).optional(),
    plannedFrames: z.number().int().positive().optional(),
  })).optional(),
  currentIndex: z.number().int().nonnegative().default(0),
  totalSegments: z.number().int().nonnegative().default(0),
  segments: z.array(episodeVideoSegmentSchema).default([]),
  outputAssetId: id.optional(),
  error: z.string().max(4000).optional(),
  createdAt: timestamp,
  updatedAt: timestamp,
  startedAt: timestamp.optional(),
  completedAt: timestamp.optional(),
});

export const comicBubbleSchema = z.object({
  id,
  kind: z.enum(["dialogue", "narration", "sfx"]).default("dialogue"),
  text: z.string().max(20000).default(""),
  speakerId: id.optional(),
  x: z.number().min(0).max(1).default(0.08),
  y: z.number().min(0).max(1).default(0.08),
  width: z.number().positive().max(1).default(0.84),
  height: z.number().positive().max(1).default(0.16),
  order: z.number().int().nonnegative().default(0),
  revision: z.number().int().nonnegative().default(0),
  createdAt: timestamp,
  updatedAt: timestamp,
});

export const comicPanelSchema = z.object({
  id,
  number: z.number().int().positive(),
  shape: z.enum(["rect", "wide", "square", "tall", "free"]).default("rect"),
  x: z.number().min(0).max(1).default(0),
  y: z.number().min(0).max(1).default(0),
  width: z.number().positive().max(1).default(1),
  height: z.number().positive().max(1).default(1),
  description: z.string().max(20000).default(""),
  prompt: z.string().max(100000).default(""),
  negativePrompt: z.string().max(20000).default(""),
  imageAssetId: id.optional(),
  characterIds: z.array(id).default([]),
  locationId: id.optional(),
  propIds: z.array(id).default([]),
  bubbles: z.array(comicBubbleSchema).default([]),
  confirmed: z.boolean().default(false),
  revision: z.number().int().nonnegative().default(0),
  createdAt: timestamp,
  updatedAt: timestamp,
});

export const comicPageSchema = z.object({
  id,
  number: z.number().int().positive(),
  title: z.string().max(200).default(""),
  layout: z.enum(["free", "grid2", "grid3", "cinematic", "vertical"]).default("free"),
  width: z.number().positive().max(8192).default(1080),
  height: z.number().positive().max(8192).default(1920),
  background: z.string().max(10000).default(""),
  panels: z.array(comicPanelSchema).default([]),
  thumbnailAssetId: id.optional(),
  status,
  confirmed: z.boolean().default(false),
  revision: z.number().int().nonnegative().default(0),
  createdAt: timestamp,
  updatedAt: timestamp,
});

export const comicChapterSchema = z.object({
  id,
  number: z.number().int().positive(),
  title: z.string().max(200).default(""),
  synopsis: z.string().max(20000).default(""),
  script: z.string().max(2000000).default(""),
  pages: z.array(comicPageSchema).default([]),
  status,
  confirmed: z.boolean().default(false),
  revision: z.number().int().nonnegative().default(0),
  createdAt: timestamp,
  updatedAt: timestamp,
});

export const comicMotionItemSchema = z.object({
  id,
  pageId: id,
  panelId: id.optional(),
  startMs: z.number().int().nonnegative().default(0),
  durationMs: z.number().int().positive().max(3600000).default(2500),
  effect: z.enum(["still", "zoomIn", "zoomOut", "panLeft", "panRight"]).default("still"),
  transition: z.enum(["cut", "fade", "slide"]).default("fade"),
  audioAssetId: id.optional(),
  createdAt: timestamp,
  updatedAt: timestamp,
});

export const comicAudioClipSchema = z.object({
  id,
  kind: z.enum(["voice", "music", "sfx"]).default("voice"),
  track: z.string().min(1).max(120).default("dialogue"),
  label: z.string().max(200).default(""),
  assetId: id.optional(),
  startMs: z.number().int().nonnegative().default(0),
  durationMs: z.number().int().positive().max(3600000).default(3000),
  offsetMs: z.number().int().nonnegative().default(0),
  volume: z.number().min(0).max(4).default(1),
  muted: z.boolean().default(false),
  fadeInMs: z.number().int().nonnegative().max(60000).default(0),
  fadeOutMs: z.number().int().nonnegative().max(60000).default(0),
  createdAt: timestamp,
  updatedAt: timestamp,
});

export const comicSubtitleClipSchema = z.object({
  id,
  text: z.string().max(20000).default(""),
  style: z.enum(["dialogue", "narration", "sfx"]).default("dialogue"),
  startMs: z.number().int().nonnegative().default(0),
  durationMs: z.number().int().positive().max(3600000).default(2500),
  createdAt: timestamp,
  updatedAt: timestamp,
});

export const comicDocumentSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  revision: z.number().int().nonnegative().default(0),
  chapters: z.array(comicChapterSchema).default([]),
  motionItems: z.array(comicMotionItemSchema).default([]),
  audioClips: z.array(comicAudioClipSchema).default([]),
  subtitleClips: z.array(comicSubtitleClipSchema).default([]),
  selectedChapterId: id.optional(),
  selectedPageId: id.optional(),
  readingMode: z.enum(["scroll", "page", "animation"]).default("page"),
  updatedAt: timestamp,
});

export const productionDocumentSchema = z.object({
  schemaVersion: z.union([z.literal(1), z.literal(2)]).default(1),
  revision: z.number().int().nonnegative(),
  id,
  name: z.string().min(1).max(200),
  description: z.string().max(20000).default(""),
  storyIdea: z.string().max(1000000).default(""),
  synopsis: z.string().max(100000).default(""),
  world: z.string().max(100000).default(""),
  characters: z.array(characterSchema).default([]),
  locations: z.array(locationSchema).default([]),
  props: z.array(propSchema).default([]),
  storyTimeline: z.array(z.object({ id, title: z.string().max(200), description: z.string().max(10000).default(""), episodeNumber: z.number().int().positive().optional(), sceneNumber: z.number().int().positive().optional() })).default([]),
  continuityWarnings: z.array(z.string().max(2000)).default([]),
  episodes: z.array(episodeSchema).default([]),
  assets: z.array(productionAssetSchema).default([]),
  canvasBindings: z.array(canvasBindingSchema).default([]),
  canvasOperations: z.array(canvasOperationSchema).max(100).default([]),
  generationJobs: z.array(generationJobSchema).default([]),
  storyboardSheets: z.array(storyboardSheetSchema).default([]),
  episodeVideoJobs: z.array(episodeVideoJobSchema).default([]),
  creationContext: z.object({
    source: z.enum(["solodramaPack", "manual"]).default("manual"),
    packSpec: z.string().max(80).optional(),
    title: z.string().max(200).optional(),
    slug: z.string().max(200).optional(),
    styleLock: z.string().max(20000).default(""),
    negativePrompt: z.string().max(20000).default(""),
    delivery: z.record(z.string(), z.json()).default({}),
    importedAt: timestamp.optional(),
  }).optional(),
  timeline: z.array(timelineItemSchema).default([]),
  output: z.object({
    aspectRatio: z.enum(["9:16", "16:9", "1:1"]).default("9:16"),
    width: z.number().int().min(2).max(8192).default(1080),
    height: z.number().int().min(2).max(8192).default(1920),
    fps: z.number().positive().max(120).default(30),
    format: z.enum(["mp4", "mov"]).default("mp4"),
    subtitle: z.object({
      enabled: z.boolean().default(true),
      preset: z.enum(["tiktok", "hongguo", "custom"]).default("tiktok"),
      fontFamily: z.string().max(200).default("思源黑体"),
      fontSize: z.number().positive().max(200).default(42),
      textColor: z.string().max(32).default("#FFFFFF"),
      strokeColor: z.string().max(32).default("#111111"),
      backgroundColor: z.string().max(32).default("transparent"),
      safeArea: z.number().min(0).max(0.4).default(0.08),
    }).default({ enabled: true, preset: "tiktok", fontFamily: "思源黑体", fontSize: 42, textColor: "#FFFFFF", strokeColor: "#111111", backgroundColor: "transparent", safeArea: 0.08 }),
  }).default({ aspectRatio: "9:16", width: 1080, height: 1920, fps: 30, format: "mp4", subtitle: { enabled: true, preset: "tiktok", fontFamily: "思源黑体", fontSize: 42, textColor: "#FFFFFF", strokeColor: "#111111", backgroundColor: "transparent", safeArea: 0.08 } }),
  sources: z.array(z.object({ id, kind: z.string().max(80), providerId: z.string().max(96).optional(), modelId: z.string().max(256).optional(), inputHash: z.string().max(128), section: z.string().max(120), rawResponse: z.string().max(500000).optional(), createdAt: timestamp })).default([]),
  externalizedContent: z.object({ version: z.literal(1), path: z.string().min(1).max(4096) }).optional(),
  revisions: z.array(z.object({ revision: z.number().int().nonnegative(), action: z.string().max(120), createdAt: timestamp, snapshot: z.string().max(16 * 1024 * 1024).default(""), snapshotPath: z.string().min(1).max(4096).optional() })).max(20).default([]),
  comic: comicDocumentSchema.optional(),
  confirmedSections: z.record(z.string(), z.boolean()).default({}),
  createdAt: timestamp,
  updatedAt: timestamp,
});

export const scriptUnderstandingSchema = z.object({
  synopsis: z.string().max(100000).default(""),
  world: z.string().max(100000).default(""),
  characters: z.array(z.object({ name: z.string().min(1).max(200), description: z.string().max(20000).default(""), appearance: z.string().max(20000).default(""), personality: z.string().max(20000).default(""), age: z.string().max(80).default(""), voice: z.string().max(1000).default(""), relationships: z.array(z.object({ name: z.string().max(200), label: z.string().max(160), description: z.string().max(10000).default("") })).default([]) })).default([]),
  locations: z.array(z.object({ name: z.string().min(1).max(200), description: z.string().max(20000).default(""), spatialStructure: z.string().max(20000).default(""), lighting: z.string().max(10000).default(""), colorPalette: z.string().max(10000).default(""), timeOfDay: z.string().max(200).default(""), atmosphere: z.string().max(10000).default("") })).default([]),
  props: z.array(z.object({ name: z.string().min(1).max(200), description: z.string().max(20000).default("") })).default([]),
  episodes: z.array(z.object({ number: z.number().int().positive(), title: z.string().max(200).default(""), synopsis: z.string().max(20000).default(""), script: z.string().max(2000000).default(""), scenes: z.array(z.object({ number: z.number().int().positive(), title: z.string().max(200).default(""), description: z.string().max(20000).default(""), locationName: z.string().max(200).default(""), characterNames: z.array(z.string().max(200)).default([]), shots: z.array(z.object({ number: z.number().int().positive(), duration: z.number().positive().max(3600).default(5), shotSize: z.string().max(80).default("中景"), cameraAngle: z.string().max(80).default("平视"), cameraMovement: z.string().max(80).default("固定"), description: z.string().max(10000).default(""), action: z.string().max(10000).default(""), positions: z.string().max(10000).default(""), expressions: z.string().max(10000).default(""), dialogue: z.string().max(100000).default(""), ambientSound: z.string().max(10000).default(""), characterNames: z.array(z.string().max(200)).default([]), propNames: z.array(z.string().max(200)).default([]), firstFramePrompt: z.string().max(100000).default(""), lastFramePrompt: z.string().max(100000).default(""), videoPrompt: z.string().max(100000).default("") })).default([]) })).default([]) })).default([]),
  timeline: z.array(z.object({ title: z.string().max(200), description: z.string().max(10000).default(""), episodeNumber: z.number().int().positive().optional(), sceneNumber: z.number().int().positive().optional() })).default([]),
  continuityWarnings: z.array(z.string().max(2000)).default([]),
});

export type ProductionAsset = z.infer<typeof productionAssetSchema>;
export type ProductionCanvasBinding = z.infer<typeof canvasBindingSchema>;
export type ProductionCanvasOperation = z.infer<typeof canvasOperationSchema>;
export type CanvasSyncStatus = z.infer<typeof canvasSyncStatusSchema>;
export type GenerationExecutionStatus = z.infer<typeof generationExecutionStatusSchema>;
export type ProductionGenerationJob = z.infer<typeof generationJobSchema>;
export type ProductionStoryboardCell = z.infer<typeof storyboardCellSchema>;
export type ProductionStoryboardSheet = z.infer<typeof storyboardSheetSchema>;
export type ProductionEpisodeVideoSegment = z.infer<typeof episodeVideoSegmentSchema>;
export type ProductionEpisodeVideoJob = z.infer<typeof episodeVideoJobSchema>;
export type ShotTake = z.infer<typeof takeSchema>;
export type ProductionShot = z.infer<typeof shotSchema>;
export type ProductionScene = z.infer<typeof sceneSchema>;
export type ProductionEpisode = z.infer<typeof episodeSchema>;
export type ProductionCharacter = z.infer<typeof characterSchema>;
export type ProductionVariant = z.infer<typeof productionVariantSchema>;
export type ProductionLocation = z.infer<typeof locationSchema>;
export type ProductionProp = z.infer<typeof propSchema>;
export type ProductionTimelineItem = z.infer<typeof timelineItemSchema>;
export type ComicBubble = z.infer<typeof comicBubbleSchema>;
export type ComicPanel = z.infer<typeof comicPanelSchema>;
export type ComicPage = z.infer<typeof comicPageSchema>;
export type ComicChapter = z.infer<typeof comicChapterSchema>;
export type ComicMotionItem = z.infer<typeof comicMotionItemSchema>;
export type ComicAudioClip = z.infer<typeof comicAudioClipSchema>;
export type ComicSubtitleClip = z.infer<typeof comicSubtitleClipSchema>;
export type ComicDocument = z.infer<typeof comicDocumentSchema>;
export type ProductionDocument = z.infer<typeof productionDocumentSchema>;
export type ScriptUnderstanding = z.infer<typeof scriptUnderstandingSchema>;

export function emptyComicDocument(): ComicDocument {
  return { schemaVersion: 1, revision: 0, chapters: [], motionItems: [], audioClips: [], subtitleClips: [], readingMode: "page", updatedAt: Date.now() };
}

export function emptyProductionDocument(name: string): ProductionDocument {
  const now = Date.now();
  return { schemaVersion: 2, revision: 0, id: crypto.randomUUID(), name, description: "", storyIdea: "", synopsis: "", world: "", characters: [], locations: [], props: [], storyTimeline: [], continuityWarnings: [], episodes: [], assets: [], timeline: [], canvasBindings: [], canvasOperations: [], generationJobs: [], storyboardSheets: [], episodeVideoJobs: [], output: { aspectRatio: "9:16", width: 1080, height: 1920, fps: 30, format: "mp4", subtitle: { enabled: true, preset: "tiktok", fontFamily: "思源黑体", fontSize: 42, textColor: "#FFFFFF", strokeColor: "#111111", backgroundColor: "transparent", safeArea: 0.08 } }, sources: [], revisions: [], confirmedSections: {}, createdAt: now, updatedAt: now };
}
