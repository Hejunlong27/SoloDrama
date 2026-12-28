import { z } from "zod";
import type { MediaGenerationRequest } from "@solodrama/tools-scaffold/runtime";
import {
  batchMoneySchema,
  maxBatchConcurrency,
  maxBatchItems,
  mediaBatchGenerationTypeSchema,
  mediaBatchPlanSchema,
  mediaBatchTargetTypeSchema,
  maxBatchInputSnapshotBytes,
  type BatchJobDraftItem,
  type BatchMoney,
  type BatchRecord,
  type MediaBatchGenerationType,
  type MediaBatchPlan,
  type MediaBatchPlanItem,
  type MediaBatchTargetType,
  type ProductionCharacter,
  type ProductionDocument,
  type ProductionGenerationJob,
  type ProductionLocation,
  type ProductionProp,
  type ProductionShot,
  type ShotTake,
} from "@solodrama/production";
import { prepareProductionGeneration, type PreparedProductionGeneration, type ProductionGenerationInput } from "../pipeline";
import { mutateProduction, readProduction } from "../store";
import { batchInputSnapshotBytes, canonicalBatchJson, computeBatchInputSnapshotHash, computeBatchPlanHash, hashBatchValue, type BatchPlanFingerprintItem } from "./state";
import { batchStore, type BatchActor, type BatchGenerationLink, type BatchScope } from "./store";
import { batchBudgetPort, type BatchBudgetRequestItem } from "./budget";

const mediaTargetSchema = z.strictObject({
  clientItemId: z.string().trim().min(1).max(128).optional(),
  targetType: mediaBatchTargetTypeSchema,
  targetId: z.uuid(),
  variantId: z.uuid().optional(),
  targetRevision: z.number().int().nonnegative().optional(),
});

const mediaParametersSchema = z.strictObject({
  providerId: z.string().regex(/^[a-z][a-zA-Z0-9]{0,95}$/),
  modelId: z.string().trim().min(1).max(256),
  prompt: z.string().max(100000).optional(),
  negativePrompt: z.string().max(100000).optional(),
  referenceAssetIds: z.array(z.uuid()).max(64).optional(),
  videoGroupShotIds: z.array(z.uuid()).max(50).optional(),
  firstFrameAssetId: z.uuid().optional(),
  lastFrameAssetId: z.uuid().optional(),
  workflowId: z.string().trim().min(1).max(128).optional(),
  workflowVersion: z.number().int().positive().optional(),
  instanceId: z.string().trim().min(1).max(128).optional(),
  ratio: z.string().max(32).optional(),
  size: z.string().max(64).optional(),
  resolution: z.string().max(64).optional(),
  duration: z.number().finite().positive().max(3600).optional(),
  continueFromPreviousShot: z.boolean().optional(),
  other: z.record(z.string(), z.json()).optional(),
});

const mediaPreviewInputSchema = z.object({
  operationType: z.literal("mediaGeneration"),
  generationType: mediaBatchGenerationTypeSchema,
  targets: z.array(mediaTargetSchema).min(1).max(maxBatchItems),
  commonParameters: mediaParametersSchema,
  concurrency: z.number().int().min(1).max(maxBatchConcurrency),
  costLimit: batchMoneySchema.optional(),
});

const mediaSubmitInputSchema = mediaPreviewInputSchema.extend({
  expectedRevision: z.number().int().nonnegative(),
  planHash: z.string().regex(/^[a-f0-9]{64}$/),
  requestId: z.string().trim().min(1).max(128),
});

export const mediaBatchSnapshotSchema = z.object({
  schemaVersion: z.literal(1),
  sourceRevision: z.number().int().nonnegative(),
  clientItemId: z.string().nullable(),
  generationType: mediaBatchGenerationTypeSchema,
  targetType: mediaBatchTargetTypeSchema,
  targetId: z.uuid(),
  variantId: z.uuid().nullable(),
  targetRevision: z.number().int().nonnegative().nullable(),
  targetHash: z.string().regex(/^[a-f0-9]{64}$/).nullable(),
  input: z.record(z.string(), z.json()),
  prepared: z.object({
    prompt: z.string(),
    request: z.record(z.string(), z.json()),
    referenceAssetIds: z.array(z.uuid()),
    mediaType: z.enum(["image", "video"]),
  }).nullable(),
});
export type MediaBatchSnapshot = z.infer<typeof mediaBatchSnapshotSchema>;

export type MediaBatchPreviewInput = z.infer<typeof mediaPreviewInputSchema>;
export type MediaBatchSubmitInput = z.infer<typeof mediaSubmitInputSchema>;

export type MediaBatchSubmitResult = {
  submitted: boolean;
  batch?: BatchRecord;
  plan?: MediaBatchPlan;
  productionRevision: number;
  idempotent: boolean;
};

type MediaTargetInput = z.infer<typeof mediaTargetSchema>;
type MediaParametersInput = z.infer<typeof mediaParametersSchema>;
type MediaSnapshot = MediaBatchSnapshot;

type ResolvedTarget = {
  target: MediaTargetInput;
  index: number;
  action: MediaBatchPlanItem["action"];
  changes: string[];
  conflict?: MediaBatchPlanItem["conflict"];
  error?: string;
  revision?: number;
  targetHash?: string;
  episodeId?: string;
  shotOrder?: number;
  previousShotId?: string;
  costEstimate?: BatchMoney;
  input: ProductionGenerationInput;
  prepared?: PreparedProductionGeneration;
  snapshot: MediaSnapshot;
  dependsOnIndexes: number[];
};

type MediaPlanInternal = {
  plan: MediaBatchPlan;
  draftItems: BatchJobDraftItem[];
  resolved: ResolvedTarget[];
};

function moneyToMicros(amount: string) {
  const [whole, fraction = ""] = amount.split(".");
  return BigInt(whole!) * 1000000n + BigInt(fraction.padEnd(6, "0"));
}
function invalid(message: string, status = 400, code?: string): never {
  throw Object.assign(new Error(message), { status, ...(code ? { code } : {}) });
}

function wakeWorker(scope: BatchScope) {
  void import("./worker").then(module => module.wakeBatchWorker(scope)).catch(error => console.error("Batch Worker 启动失败", error));
}

function targetKey(target: MediaTargetInput) {
  return `${target.targetType}:${target.targetId}:${target.variantId ?? ""}`;
}

export function mediaTargetContentHash(targetType: MediaBatchTargetType, target: ProductionShot | ProductionCharacter | ProductionLocation | ProductionProp, variantId?: string) {
  const copy = structuredClone(target) as unknown as Record<string, unknown>;
  delete copy.takes;
  delete copy.referenceImages;
  delete copy.masterImageAssetId;
  delete copy.variants;
  delete copy.confirmed;
  delete copy.revision;
  delete copy.createdAt;
  delete copy.updatedAt;
  if (variantId) {
    const variants = (target as ProductionCharacter | ProductionLocation | ProductionProp).variants;
    copy.selectedVariantPrompt = variants?.find(variant => variant.id === variantId)?.prompt ?? null;
  }
  return hashBatchValue(copy);
}

function generationInputOf(target: MediaTargetInput, parameters: MediaParametersInput, generationType: MediaBatchGenerationType): ProductionGenerationInput {
  const targetType: ProductionGenerationInput["targetType"] = generationType === "shotVideo"
    ? "shot"
    : target.targetType === "character" ? "characterReference"
      : target.targetType === "location" ? "locationReference" : "propReference";
  return {
    targetType,
    targetId: target.targetId,
    ...(target.variantId ? { variantId: target.variantId } : {}),
    mediaType: generationType === "shotVideo" ? "video" : "image",
    providerId: parameters.providerId,
    modelId: parameters.modelId,
    ...(parameters.prompt !== undefined ? { prompt: parameters.prompt } : {}),
    ...(parameters.negativePrompt !== undefined ? { negativePrompt: parameters.negativePrompt } : {}),
    ...(parameters.referenceAssetIds ? { referenceAssetIds: parameters.referenceAssetIds } : {}),
    ...(parameters.videoGroupShotIds ? { videoGroupShotIds: parameters.videoGroupShotIds } : {}),
    ...(parameters.firstFrameAssetId ? { firstFrameAssetId: parameters.firstFrameAssetId } : {}),
    ...(parameters.lastFrameAssetId ? { lastFrameAssetId: parameters.lastFrameAssetId } : {}),
    ...(parameters.workflowId ? { workflowId: parameters.workflowId } : {}),
    ...(parameters.workflowVersion ? { workflowVersion: parameters.workflowVersion } : {}),
    ...(parameters.instanceId ? { instanceId: parameters.instanceId } : {}),
    ...(parameters.ratio ? { ratio: parameters.ratio } : {}),
    ...(parameters.size ? { size: parameters.size } : {}),
    ...(parameters.resolution ? { resolution: parameters.resolution } : {}),
    ...(parameters.duration ? { duration: parameters.duration } : {}),
    ...(parameters.continueFromPreviousShot ? { continueFromPreviousShot: true } : {}),
    ...(parameters.other ? { other: parameters.other } : {}),
  };
}

function shotEntries(document: ProductionDocument) {
  return document.episodes
    .slice().sort((left, right) => left.number - right.number)
    .flatMap(episode => episode.scenes.slice().sort((left, right) => left.number - right.number)
      .flatMap(scene => scene.shots.slice().sort((left, right) => left.number - right.number)
        .map(shot => ({ shot, episodeId: episode.id, sceneId: scene.id }))));
}

function referenceTarget(document: ProductionDocument, target: MediaTargetInput): ProductionCharacter | ProductionLocation | ProductionProp | undefined {
  if (target.targetType === "character") return document.characters.find(item => item.id === target.targetId);
  if (target.targetType === "location") return document.locations.find(item => item.id === target.targetId);
  if (target.targetType === "prop") return document.props.find(item => item.id === target.targetId);
  return undefined;
}

function resolveTarget(document: ProductionDocument, target: MediaTargetInput, index: number, generationType: MediaBatchGenerationType, parameters: MediaParametersInput): ResolvedTarget {
  const input = generationInputOf(target, parameters, generationType);
  const base: ResolvedTarget = { target, index, action: "create", changes: ["generation.create"], input, snapshot: {
    schemaVersion: 1, sourceRevision: document.revision, clientItemId: target.clientItemId ?? null, generationType, targetType: target.targetType, targetId: target.targetId,
    variantId: target.variantId ?? null, targetRevision: null, targetHash: null, input: input as unknown as MediaSnapshot["input"], prepared: null,
  }, dependsOnIndexes: [] };
  if (generationType === "shotVideo" && target.targetType !== "shot") {
    return { ...base, action: "invalid", changes: [], error: "BATCH_MEDIA_TARGET_TYPE_INVALID" };
  }
  if (generationType === "assetReference" && target.targetType === "shot") {
    return { ...base, action: "invalid", changes: [], error: "BATCH_MEDIA_TARGET_TYPE_INVALID" };
  }
  if (generationType === "assetReference" && parameters.continueFromPreviousShot) {
    return { ...base, action: "invalid", changes: [], error: "BATCH_CONTINUITY_UNSUPPORTED" };
  }
  if (generationType === "shotVideo") {
    const shots = shotEntries(document);
    const found = shots.find(item => item.shot.id === target.targetId);
    if (!found) return { ...base, action: "invalid", changes: [], error: "BATCH_MEDIA_TARGET_NOT_FOUND" };
    const previous = shots[shots.indexOf(found) - 1];
    const previousShot = previous && previous.episodeId === found.episodeId ? previous.shot : undefined;
    const revision = found.shot.revision;
    const targetHash = mediaTargetContentHash("shot", found.shot);
    if (target.targetRevision !== undefined && target.targetRevision !== revision) {
      return { ...base, action: "conflict", changes: [], conflict: { reason: "BATCH_MEDIA_REVISION_MISMATCH", existingRevision: revision, existingConfirmed: false }, revision, targetHash, episodeId: found.episodeId, shotOrder: shots.indexOf(found), previousShotId: previousShot?.id };
    }
    return { ...base, revision, targetHash, episodeId: found.episodeId, shotOrder: shots.indexOf(found), previousShotId: previousShot?.id, snapshot: { ...base.snapshot, targetRevision: revision, targetHash } };
  }
  const entity = referenceTarget(document, target);
  if (!entity) return { ...base, action: "invalid", changes: [], error: "BATCH_MEDIA_TARGET_NOT_FOUND" };
  if (target.variantId && !entity.variants?.some(variant => variant.id === target.variantId)) {
    return { ...base, action: "invalid", changes: [], error: "BATCH_MEDIA_VARIANT_NOT_FOUND" };
  }
  const revision = entity.revision;
  const targetHash = mediaTargetContentHash(target.targetType, entity, target.variantId);
  if (target.targetRevision !== undefined && target.targetRevision !== revision) {
    return { ...base, action: "conflict", changes: [], conflict: { reason: "BATCH_MEDIA_REVISION_MISMATCH", existingRevision: revision, existingConfirmed: entity.confirmed }, revision, targetHash, snapshot: { ...base.snapshot, targetRevision: revision, targetHash } };
  }
  return { ...base, revision, targetHash, snapshot: { ...base.snapshot, targetRevision: revision, targetHash } };
}

function planHashOfDrafts(draftItems: BatchJobDraftItem[], generationType: MediaBatchGenerationType, concurrency: number) {
  const items: BatchPlanFingerprintItem[] = draftItems.map(item => ({
    clientItemId: item.clientItemId,
    targetType: item.targetType,
    targetEntityId: item.targetEntityId,
    targetRevision: item.targetRevision,
    inputSnapshot: item.inputSnapshot,
    dispatchKind: item.dispatchKind,
    generationJobId: item.generationJobId,
    takeId: item.takeId,
    episodeVideoJobId: item.episodeVideoJobId,
    mediaTaskId: item.mediaTaskId,
    dependsOnIndexes: item.dependsOnIndexes,
    costEstimate: item.costEstimate,
    chargeStatus: item.chargeStatus,
    costRequired: item.costRequired ?? true,
  }));
  return computeBatchPlanHash({ operationType: "mediaGeneration", operationKind: generationType, concurrency, items });
}

function applyContinuityDependencies(document: ProductionDocument, resolved: ResolvedTarget[], generationType: MediaBatchGenerationType, parameters: MediaParametersInput) {
  if (generationType !== "shotVideo" || !parameters.continueFromPreviousShot) return;
  const validByShot = new Map(resolved.filter(item => item.action === "create" && item.target.targetType === "shot").map(item => [item.target.targetId, item]));
  for (const item of resolved) {
    if (item.action !== "create" || item.target.targetType !== "shot") continue;
    const shots = shotEntries(document);
    const current = shots.find(entry => entry.shot.id === item.target.targetId);
    const previous = current ? shots[shots.indexOf(current) - 1] : undefined;
    const previousShot = previous && current && previous.episodeId === current.episodeId ? previous.shot : undefined;
    if (!previousShot) {
      item.action = "conflict";
      item.changes = [];
      item.conflict = { reason: "BATCH_CONTINUITY_PREVIOUS_REQUIRED", existingConfirmed: false };
      continue;
    }
    const previousInBatch = validByShot.get(previousShot.id);
    if (previousInBatch) {
      item.dependsOnIndexes = [previousInBatch.index];
      continue;
    }
    const selectedTake = previousShot.selectedTakeId ? previousShot.takes.find(take => take.id === previousShot.selectedTakeId) : undefined;
    if (!selectedTake?.outputAssetId || !document.assets.some(asset => asset.id === selectedTake.outputAssetId && asset.type === "video")) {
      item.action = "conflict";
      item.changes = [];
      item.conflict = { reason: "BATCH_CONTINUITY_PREVIOUS_TAKE_REQUIRED", existingConfirmed: false };
    }
  }
}

async function buildMediaPlan(cwd: string, document: ProductionDocument, input: MediaBatchPreviewInput | MediaBatchSubmitInput): Promise<MediaPlanInternal> {
  const parsed = mediaPreviewInputSchema.parse({
    operationType: input.operationType,
    generationType: input.generationType,
    targets: input.targets,
    commonParameters: input.commonParameters,
    concurrency: input.concurrency,
    ...(input.costLimit ? { costLimit: input.costLimit } : {}),
  });
  if (parsed.costLimit && batchBudgetPort.capability() !== "projectBudget") invalid("Phase 3 项目预算服务尚未接入，不能启用 costLimit", 409, "BATCH_BUDGET_UNAVAILABLE");
  const clientCounts = new Map<string, number>();
  const targetCounts = new Map<string, number>();
  for (const target of parsed.targets) targetCounts.set(targetKey(target), (targetCounts.get(targetKey(target)) ?? 0) + 1);
  const resolved = await Promise.all(parsed.targets.map(async (target, index) => {
    const item = resolveTarget(document, target, index, parsed.generationType, parsed.commonParameters);
    if (item.action === "create") {
      try {
        item.prepared = await prepareProductionGeneration(cwd, document, item.input);
        item.snapshot.prepared = {
          prompt: item.prepared.prompt,
          request: item.prepared.request as unknown as NonNullable<MediaSnapshot["prepared"]>["request"],
          referenceAssetIds: item.prepared.referenceAssetIds,
          mediaType: parsed.generationType === "shotVideo" ? "video" : "image",
        };
      } catch (cause) {
        item.action = "invalid";
        item.changes = [];
        item.error = cause instanceof Error ? cause.message : "生成参数无效";
      }
    }
    if (batchInputSnapshotBytes(item.snapshot) > maxBatchInputSnapshotBytes) {
      item.action = "invalid";
      item.changes = [];
      item.error = "INPUT_SNAPSHOT_TOO_LARGE";
      item.conflict = undefined;
    }
    return item;
  }));
  for (const item of resolved) {
    if (item.target.clientItemId) clientCounts.set(item.target.clientItemId, (clientCounts.get(item.target.clientItemId) ?? 0) + 1);
    if (targetCounts.get(targetKey(item.target))! > 1 && item.action === "create") {
      item.action = "invalid";
      item.changes = [];
      item.error = "DUPLICATE_TARGET";
    }
  }
  for (const item of resolved) {
    if (item.target.clientItemId && clientCounts.get(item.target.clientItemId)! > 1) {
      item.action = "invalid";
      item.changes = [];
      item.error = "CLIENT_ITEM_DUPLICATE";
    }
  }
  applyContinuityDependencies(document, resolved, parsed.generationType, parsed.commonParameters);
  const quoteRequests: BatchBudgetRequestItem[] = resolved.flatMap(item => item.action === "create" && item.prepared ? [{
    index: item.index,
    mediaType: (parsed.generationType === "shotVideo" ? "video" : "image") as "video" | "image",
    request: item.prepared.request,
    directory: cwd,
  }] : []);
  const quotes = await batchBudgetPort.quoteBatch({ items: resolved.map(item => ({ targetId: item.target.targetId })) } as unknown as MediaBatchPlan, quoteRequests);
  for (const quote of quotes.items) {
    const item = resolved[quote.index];
    if (!item || item.action !== "create") continue;
    if (quote.quote) item.costEstimate = quote.quote;
    else {
      item.action = "invalid";
      item.changes = [];
      item.error = quote.error ?? "报价不可用";
    }
  }
  if (parsed.costLimit) {
    if (quotes.total.unknownCount > 0) invalid("批次存在未报价子项，不能按费用上限提交", 409, "BATCH_COST_LIMIT_UNQUOTED");
    const otherCurrency = quotes.total.entries.some(entry => entry.currency !== parsed.costLimit!.currency && entry.estimated !== "0");
    if (otherCurrency) invalid("批次报价币种与费用上限币种不一致", 409, "BATCH_COST_LIMIT_CURRENCY_MISMATCH");
    const estimated = quotes.total.entries.find(entry => entry.currency === parsed.costLimit!.currency)?.estimated ?? "0";
    if (moneyToMicros(estimated) > moneyToMicros(parsed.costLimit.amount)) {
      invalid("批次预估费用超过费用上限", 409, "BATCH_COST_LIMIT_EXCEEDED");
    }
  }
  const draftItems: BatchJobDraftItem[] = resolved.map(item => ({
    ...(item.target.clientItemId ? { clientItemId: item.target.clientItemId } : {}),
    targetType: item.target.targetType,
    targetEntityId: item.target.targetId,
    ...(item.revision !== undefined ? { targetRevision: item.revision } : {}),
    inputSnapshot: item.snapshot as unknown as BatchJobDraftItem["inputSnapshot"],
    dispatchKind: parsed.generationType === "shotVideo" ? "shotTake" : "generationJob",
    dependsOnIndexes: item.dependsOnIndexes,
    ...(item.costEstimate ? { costEstimate: item.costEstimate } : {}),
    chargeStatus: "none",
    costRequired: true,
  }));
  const planHash = planHashOfDrafts(draftItems, parsed.generationType, parsed.concurrency);
  const planItems: MediaBatchPlanItem[] = resolved.map(item => ({
    ...(item.target.clientItemId ? { clientItemId: item.target.clientItemId } : {}),
    targetType: item.target.targetType,
    targetId: item.target.targetId,
    ...(item.target.variantId ? { variantId: item.target.variantId } : {}),
    ...(item.revision !== undefined ? { targetRevision: item.revision } : {}),
    generationType: parsed.generationType,
    mediaType: parsed.generationType === "shotVideo" ? "video" : "image",
    action: item.action,
    changes: item.changes,
    ...(item.conflict ? { conflict: item.conflict } : {}),
    ...(item.error ? { error: item.error } : {}),
    inputSnapshotHash: computeBatchInputSnapshotHash(item.snapshot),
    dependsOnIndexes: item.dependsOnIndexes,
    ...(item.costEstimate ? { costEstimate: item.costEstimate } : {}),
  }));
  const summary = {
    total: planItems.length,
    create: planItems.filter(item => item.action === "create").length,
    update: 0,
    unchanged: 0,
    conflict: planItems.filter(item => item.action === "conflict").length,
    invalid: planItems.filter(item => item.action === "invalid").length,
  };
  const plan = mediaBatchPlanSchema.parse({
    operationType: "mediaGeneration",
    generationType: parsed.generationType,
    concurrency: parsed.concurrency,
    planHash,
    sourceRevision: document.revision,
    summary,
    items: planItems,
  });
  return { plan, draftItems, resolved };
}

function mediaProductionRecordExists(document: ProductionDocument, item: BatchRecord["items"][number]) {
  if (item.dispatchKind === "shotTake") return document.episodes.some(episode => episode.scenes.some(scene => scene.shots.some(shot => shot.takes.some(take => take.id === item.itemId))));
  if (item.dispatchKind === "generationJob") return document.generationJobs.some(job => job.id === item.itemId);
  return false;
}

function currentTargetHash(document: ProductionDocument, resolved: ResolvedTarget) {
  if (resolved.target.targetType === "shot") {
    const shot = document.episodes.flatMap(episode => episode.scenes.flatMap(scene => scene.shots)).find(entry => entry.id === resolved.target.targetId);
    return shot ? mediaTargetContentHash("shot", shot) : undefined;
  }
  const entity = referenceTarget(document, resolved.target);
  return entity ? mediaTargetContentHash(resolved.target.targetType, entity, resolved.target.variantId) : undefined;
}

function mediaLinksOf(batch: BatchRecord): BatchGenerationLink[] {
  return batch.items.map(item => ({
    itemId: item.itemId,
    mediaTaskId: item.itemId,
    ...(item.dispatchKind === "shotTake" ? { takeId: item.itemId } : { generationJobId: item.itemId }),
  }));
}

function createMediaRecords(document: ProductionDocument, batch: BatchRecord, internal: MediaPlanInternal) {
  if (batch.items.length !== internal.resolved.length) invalid("批次子项与计划不一致", 409, "BATCH_MEDIA_PLAN_MISMATCH");
  const now = Date.now();
  for (const [index, item] of batch.items.entries()) {
    const resolved = internal.resolved[index]!;
    const prepared = resolved.prepared ?? invalid("媒体生成计划缺少准备结果", 409, "BATCH_MEDIA_PREPARE_MISSING");
    if (resolved.action !== "create") invalid("媒体生成计划存在未解决项", 409, "BATCH_MEDIA_PLAN_BLOCKED");
    if (resolved.targetHash && currentTargetHash(document, resolved) !== resolved.targetHash) {
      invalid("媒体生成目标内容已变化，请重新预览", 409, "BATCH_MEDIA_TARGET_CHANGED");
    }
    if (mediaProductionRecordExists(document, item)) continue;
    if (item.targetRevision !== undefined) {
      const currentRevision = resolved.target.targetType === "shot"
        ? document.episodes.flatMap(episode => episode.scenes.flatMap(scene => scene.shots)).find(shot => shot.id === item.targetEntityId)?.revision
        : referenceTarget(document, resolved.target)?.revision;
      if (currentRevision !== item.targetRevision) invalid("媒体生成目标 revision 已变化，请重新预览", 409, "BATCH_MEDIA_TARGET_CHANGED");
    }
    if (item.dispatchKind === "shotTake") {
      const shot = document.episodes.flatMap(episode => episode.scenes.flatMap(scene => scene.shots)).find(entry => entry.id === item.targetEntityId);
      if (!shot) invalid("镜头不存在", 404, "BATCH_MEDIA_TARGET_NOT_FOUND");
      const episodeShots = document.episodes
        .find(episode => episode.scenes.some(scene => scene.shots.some(entry => entry.id === shot.id)))
        ?.scenes.flatMap(scene => scene.shots) ?? [];
      const requestedGroupShotIds = new Set([shot.id, ...(prepared.input.videoGroupShotIds ?? [])]);
      const videoGroupShotIds = episodeShots.filter(entry => requestedGroupShotIds.has(entry.id)).map(entry => entry.id);
      const take: ShotTake = {
        id: item.itemId, shotId: shot.id, number: Math.max(0, ...shot.takes.map(entry => entry.number)) + 1,
        status: "queued", executionStatus: "queued", selected: false, taskId: item.itemId,
        providerId: prepared.input.providerId, modelId: prepared.input.modelId,
        prompt: prepared.prompt, negativePrompt: prepared.input.negativePrompt ?? "", referenceAssetIds: prepared.referenceAssetIds,
        ...(videoGroupShotIds.length ? { videoGroupShotIds } : {}),
        parameters: prepared.request as unknown as Record<string, never>, batchId: batch.batchId, batchItemId: item.itemId,
        createdAt: now, updatedAt: now,
      };
      shot.takes.push(take);
    } else {
      const kind = resolved.target.targetType === "character" ? "characterReference" : resolved.target.targetType === "location" ? "locationReference" : "propReference";
      const job: ProductionGenerationJob = {
        id: item.itemId, taskId: item.itemId, kind, mediaType: "image", targetId: item.targetEntityId,
        ...(resolved.target.variantId ? { variantId: resolved.target.variantId } : {}),
        batchId: batch.batchId, batchItemId: item.itemId, providerId: prepared.input.providerId, modelId: prepared.input.modelId,
        status: "queued", executionStatus: "queued", createdAt: now, updatedAt: now,
      };
      document.generationJobs.push(job);
    }
  }
}

function verifyExistingMediaPayload(existing: BatchRecord, input: MediaBatchSubmitInput) {
  if (existing.operationType !== "mediaGeneration" || existing.operationKind !== input.generationType || existing.items.length !== input.targets.length || existing.concurrency !== input.concurrency) return false;
  if ((existing.costLimit?.currency ?? null) !== (input.costLimit?.currency ?? null) || (existing.costLimit?.amount ?? null) !== (input.costLimit?.amount ?? null)) return false;
  for (const [index, item] of existing.items.entries()) {
    const snapshot = mediaBatchSnapshotSchema.safeParse(item.inputSnapshot);
    if (!snapshot.success || snapshot.data.sourceRevision !== input.expectedRevision || snapshot.data.generationType !== input.generationType) return false;
    const target = input.targets[index]!;
    const expectedInput = generationInputOf(target, input.commonParameters, input.generationType);
    if (snapshot.data.targetType !== target.targetType || snapshot.data.targetId !== target.targetId || (snapshot.data.variantId ?? null) !== (target.variantId ?? null)
      || (snapshot.data.clientItemId ?? null) !== (target.clientItemId ?? null)) return false;
    if (canonicalBatchJson(snapshot.data.input) !== canonicalBatchJson(expectedInput)) return false;
    const dependsOnIndexes = item.dependsOn.map(id => existing.items.findIndex(entry => entry.itemId === id));
    if (dependsOnIndexes.some(index => index < 0)) return false;
  }
  return true;
}

function existingMediaPlanHash(existing: BatchRecord) {
  const items: BatchPlanFingerprintItem[] = existing.items.map(item => ({
    clientItemId: item.clientItemId,
    targetType: item.targetType,
    targetEntityId: item.targetEntityId,
    targetRevision: item.targetRevision,
    inputSnapshot: item.inputSnapshot,
    dispatchKind: item.dispatchKind,
    dependsOnIndexes: item.dependsOn.map(id => existing.items.findIndex(entry => entry.itemId === id)).filter(index => index >= 0),
    costEstimate: item.costEstimate,
    chargeStatus: item.chargeStatus,
    costRequired: item.costRequired,
  }));
  return computeBatchPlanHash({ operationType: "mediaGeneration", operationKind: existing.operationKind, concurrency: existing.concurrency, items });
}

export async function previewMediaGenerationBatch(cwd: string, expectedRevision: number, rawInput: MediaBatchPreviewInput): Promise<MediaBatchPlan> {
  expectedRevision = z.number().int().nonnegative().parse(expectedRevision);
  const input = mediaPreviewInputSchema.parse(rawInput);
  const document = await readProduction(cwd);
  if (!document) invalid("Production 数据尚未初始化，无法生成媒体批次计划", 409, "BATCH_PROJECT_NOT_READY");
  if (document.revision !== expectedRevision) invalid("制作数据已更新，请重新加载后生成媒体批次计划", 409, "BATCH_MEDIA_REVISION_CONFLICT");
  return (await buildMediaPlan(cwd, document, input)).plan;
}

export async function submitMediaGenerationBatch(cwd: string, rawInput: MediaBatchSubmitInput, actor?: BatchActor | null): Promise<MediaBatchSubmitResult> {
  const input = mediaSubmitInputSchema.parse(rawInput);
  if (input.costLimit && batchBudgetPort.capability() !== "projectBudget") invalid("Phase 3 项目预算服务尚未接入，不能启用 costLimit", 409, "BATCH_BUDGET_UNAVAILABLE");
  const scope = await batchStore.resolveScope(cwd, actor);
  const document = await readProduction(cwd);
  if (!document) invalid("Production 数据尚未初始化，无法提交媒体批次", 409, "BATCH_PROJECT_NOT_READY");
  const existing = await batchStore.findByRequestId(scope, input.requestId);
  if (existing) {
    if (input.planHash !== existing.planHash || !verifyExistingMediaPayload(existing, input) || existingMediaPlanHash(existing) !== existing.planHash) invalid("相同 requestId 已用于不同媒体生成计划", 409, "BATCH_IDEMPOTENCY_CONFLICT");
    if (existing.status === "completed" || existing.status === "generating" || existing.status === "interrupted") {
      if (existing.status !== "completed") wakeWorker(scope);
      return { submitted: true, batch: existing, productionRevision: document.revision, idempotent: true };
    }
    if (existing.status !== "queued") return { submitted: false, batch: existing, productionRevision: document.revision, idempotent: true };
    if (document.revision === input.expectedRevision) {
      const internal = await buildMediaPlan(cwd, document, input);
      if (internal.plan.planHash !== existing.planHash) invalid("相同 requestId 已用于不同媒体生成计划", 409, "BATCH_IDEMPOTENCY_CONFLICT");
      if (internal.plan.summary.conflict || internal.plan.summary.invalid) return { submitted: false, batch: existing, plan: internal.plan, productionRevision: document.revision, idempotent: true };
      if (existing.items.some(item => mediaProductionRecordExists(document, item))) invalid("媒体批次存在部分 Production 关联，不能安全恢复", 409, "BATCH_MEDIA_PARTIAL_RECORDS");
      const saved = await mutateProduction(cwd, input.expectedRevision, "batch:media:create", latest => createMediaRecords(latest, existing, internal));
      const activated = await batchStore.activateGeneration(scope, existing.batchId, existing.revision, mediaLinksOf(existing));
      wakeWorker(scope);
      return { submitted: true, batch: activated, productionRevision: saved.revision, idempotent: true };
    }
    if (existing.items.every(item => mediaProductionRecordExists(document, item))) {
      const activated = existing.scheduleStatus === "running" ? existing : await batchStore.activateGeneration(scope, existing.batchId, existing.revision, mediaLinksOf(existing));
      wakeWorker(scope);
      return { submitted: true, batch: activated, productionRevision: document.revision, idempotent: true };
    }
    const failed = await batchStore.failSetup(scope, existing.batchId, existing.revision, "BATCH_MEDIA_REVISION_CONFLICT").catch(() => existing);
    return { submitted: false, batch: failed, productionRevision: document.revision, idempotent: true };
  }
  if (document.revision !== input.expectedRevision) invalid("制作数据已更新，请重新加载后提交媒体批次", 409, "BATCH_MEDIA_REVISION_CONFLICT");
  const internal = await buildMediaPlan(cwd, document, input);
  if (input.planHash !== internal.plan.planHash) invalid("媒体生成计划已变化，请重新预览后提交", 409, "BATCH_MEDIA_PLAN_MISMATCH");
  if (internal.plan.summary.conflict || internal.plan.summary.invalid) return { submitted: false, plan: internal.plan, productionRevision: document.revision, idempotent: false };
  const created = await batchStore.create(scope, {
    requestId: input.requestId, operationType: "mediaGeneration", operationKind: input.generationType,
    concurrency: input.concurrency, items: internal.draftItems,
    ...(input.costLimit ? { costLimit: input.costLimit } : {}),
  });
  if (created.batch.planHash !== internal.plan.planHash) invalid("BatchStore 媒体计划指纹不一致，请先恢复批次记录", 503, "BATCH_STORE_PLAN_MISMATCH");
  if (created.reused) {
    if (created.batch.planHash !== input.planHash) invalid("相同 requestId 已用于不同媒体生成计划", 409, "BATCH_IDEMPOTENCY_CONFLICT");
    if (created.batch.status === "completed" || created.batch.status === "generating" || created.batch.status === "interrupted") {
      if (created.batch.status !== "completed") wakeWorker(scope);
      return { submitted: true, batch: created.batch, productionRevision: document.revision, idempotent: true };
    }
    if (created.batch.status !== "queued") return { submitted: false, batch: created.batch, productionRevision: document.revision, idempotent: true };
  }
  if (!created.reused) {
    try {
      await batchBudgetPort.reserveBatch(internal.plan, input.requestId, {
        directory: cwd,
        actor: actor && actor.role !== "system" ? { id: actor.id, role: actor.role } : null,
      });
    } catch (cause) {
      await batchStore.failSetup(scope, created.batch.batchId, created.batch.revision, "BATCH_BUDGET_PRECHECK_FAILED").catch(() => undefined);
      throw cause;
    }
  }  let saved;
  try {
    saved = await mutateProduction(cwd, input.expectedRevision, "batch:media:create", latest => createMediaRecords(latest, created.batch, internal));
  } catch (cause) {
    const current = await readProduction(cwd).catch(() => null);
    if (current && current.revision !== input.expectedRevision) await batchStore.failSetup(scope, created.batch.batchId, created.batch.revision, "BATCH_MEDIA_CREATE_FAILED").catch(() => undefined);
    throw cause;
  }
  let activated;
  try {
    activated = await batchStore.activateGeneration(scope, created.batch.batchId, created.batch.revision, mediaLinksOf(created.batch));
  } catch (cause) {
    throw Object.assign(new Error("Production 子记录已创建，但媒体批次尚未激活，请使用相同 requestId 重试"), { status: 503, code: "BATCH_MEDIA_ACTIVATION_PENDING", cause });
  }
  wakeWorker(scope);
  return { submitted: true, batch: activated, productionRevision: saved.revision, idempotent: created.reused };
}
