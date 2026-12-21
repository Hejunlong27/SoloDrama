import { z } from "zod";

const id = z.uuid();
const timestamp = z.number().finite().nonnegative();
const sha256 = z.string().regex(/^[a-f0-9]{64}$/);
const decimalAmount = z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/).max(32);

export const maxBatchItems = 500;
export const maxBatchConcurrency = 32;
export const maxBatchAttempts = 100;
export const maxBatchInputSnapshotBytes = 512 * 1024;

export const batchExecutionStatusSchema = z.enum(["queued", "generating", "completed", "failed", "cancelled", "interrupted", "timeout"]);
export const batchScheduleStatusSchema = z.enum(["preparing", "running", "paused", "terminated"]);
export const batchOperationTypeSchema = z.enum(["write", "mediaGeneration"]);
export const batchTargetTypeSchema = z.enum(["episode", "scene", "shot", "asset", "character", "location", "prop", "productionDocument", "canvasNode", "comicPanel", "comicVoice"]);
export const episodeScriptBatchOperationKind = "episodeScriptImport" as const;

export const episodeScriptBatchItemSchema = z.object({
  clientItemId: z.string().trim().min(1).max(128).optional(),
  episodeId: id.optional(),
  episodeNumber: z.number().int().positive().optional(),
  targetRevision: z.number().int().nonnegative().optional(),
  title: z.string().max(200).optional(),
  synopsis: z.string().max(20000).optional(),
  script: z.string().min(1).max(2000000).refine(value => value.trim().length > 0, "剧本正文不能为空"),
}).superRefine((item, context) => {
  if (!item.episodeId && item.episodeNumber === undefined) {
    context.addIssue({ code: "custom", message: "必须指定 episodeId 或 episodeNumber", path: ["episodeId"] });
  }
});

export type EpisodeScriptBatchItem = z.infer<typeof episodeScriptBatchItemSchema>;

export const batchWriteActionSchema = z.enum(["create", "update", "unchanged", "conflict", "invalid"]);
export const batchWriteConflictSchema = z.object({
  reason: z.string().trim().min(1).max(128),
  existingRevision: z.number().int().nonnegative().optional(),
  existingConfirmed: z.boolean().optional(),
});

export const batchWritePlanSummarySchema = z.object({
  total: z.number().int().nonnegative(),
  create: z.number().int().nonnegative(),
  update: z.number().int().nonnegative(),
  unchanged: z.number().int().nonnegative(),
  conflict: z.number().int().nonnegative(),
  invalid: z.number().int().nonnegative(),
});

export const batchWritePlanItemSchema = z.object({
  clientItemId: z.string().trim().min(1).max(128).optional(),
  targetType: z.literal("episode"),
  targetId: z.string().trim().min(1).max(128).optional(),
  episodeNumber: z.number().int().positive().optional(),
  action: batchWriteActionSchema,
  changes: z.array(z.string().trim().min(1).max(128)).max(20).default([]),
  conflict: batchWriteConflictSchema.optional(),
  error: z.string().max(4000).optional(),
});

export const batchWritePlanSchema = z.object({
  operationType: z.literal("write"),
  operationKind: z.literal(episodeScriptBatchOperationKind),
  planHash: sha256,
  sourceRevision: z.number().int().nonnegative(),
  summary: batchWritePlanSummarySchema,
  items: z.array(batchWritePlanItemSchema).min(1).max(maxBatchItems),
}).superRefine((plan, context) => {
  const expected = {
    total: plan.items.length,
    create: plan.items.filter(item => item.action === "create").length,
    update: plan.items.filter(item => item.action === "update").length,
    unchanged: plan.items.filter(item => item.action === "unchanged").length,
    conflict: plan.items.filter(item => item.action === "conflict").length,
    invalid: plan.items.filter(item => item.action === "invalid").length,
  };
  if (Object.entries(expected).some(([key, value]) => plan.summary[key as keyof typeof expected] !== value)) {
    context.addIssue({ code: "custom", message: "批量写入计划汇总与子项不一致", path: ["summary"] });
  }
});

export type BatchWritePlanItem = z.infer<typeof batchWritePlanItemSchema>;
export type BatchWritePlan = z.infer<typeof batchWritePlanSchema>;

export const batchCurrencySchema = z.enum(["CNY", "USD"]);
export const batchMoneySchema = z.strictObject({
  currency: batchCurrencySchema,
  amount: decimalAmount,
});
export type BatchMoney = z.infer<typeof batchMoneySchema>;

export const mediaBatchGenerationTypeSchema = z.enum(["shotVideo", "assetReference"]);
export const mediaBatchTargetTypeSchema = z.enum(["shot", "character", "location", "prop"]);
export type MediaBatchGenerationType = z.infer<typeof mediaBatchGenerationTypeSchema>;
export type MediaBatchTargetType = z.infer<typeof mediaBatchTargetTypeSchema>;

export const mediaBatchPlanItemSchema = z.object({
  clientItemId: z.string().trim().min(1).max(128).optional(),
  targetType: mediaBatchTargetTypeSchema,
  targetId: id,
  variantId: id.optional(),
  targetRevision: z.number().int().nonnegative().optional(),
  generationType: mediaBatchGenerationTypeSchema,
  mediaType: z.enum(["image", "video"]),
  action: z.enum(["create", "conflict", "invalid"]),
  changes: z.array(z.string().trim().min(1).max(128)).max(20).default([]),
  conflict: batchWriteConflictSchema.optional(),
  error: z.string().max(4000).optional(),
  inputSnapshotHash: sha256.optional(),
  dependsOnIndexes: z.array(z.number().int().nonnegative()).max(maxBatchItems).default([]),
  costEstimate: batchMoneySchema.optional(),
}).superRefine((item, context) => {
  if (new Set(item.dependsOnIndexes).size !== item.dependsOnIndexes.length) context.addIssue({ code: "custom", message: "依赖索引不能重复", path: ["dependsOnIndexes"] });
});

export const mediaBatchPlanSchema = z.object({
  operationType: z.literal("mediaGeneration"),
  generationType: mediaBatchGenerationTypeSchema,
  concurrency: z.number().int().min(1).max(maxBatchConcurrency),
  planHash: sha256,
  sourceRevision: z.number().int().nonnegative(),
  summary: batchWritePlanSummarySchema,
  items: z.array(mediaBatchPlanItemSchema).min(1).max(maxBatchItems),
}).superRefine((plan, context) => {
  const counts = { total: plan.items.length, create: 0, update: 0, unchanged: 0, conflict: 0, invalid: 0 };
  for (const [index, item] of plan.items.entries()) {
    if (item.action === "create") counts.create += 1;
    else if (item.action === "conflict") counts.conflict += 1;
    else counts.invalid += 1;
    if (item.dependsOnIndexes.some(dependency => dependency >= plan.items.length || dependency === index)) context.addIssue({ code: "custom", message: "依赖索引无效", path: ["items"] });
  }
  if (Object.entries(counts).some(([key, value]) => plan.summary[key as keyof typeof counts] !== value)) context.addIssue({ code: "custom", message: "媒体批次汇总与子项不一致", path: ["summary"] });
  const visiting = new Set<number>();
  const visited = new Set<number>();
  const visit = (index: number) => {
    if (visited.has(index)) return;
    if (visiting.has(index)) { context.addIssue({ code: "custom", message: "媒体批次依赖存在循环", path: ["items"] }); return; }
    visiting.add(index);
    for (const dependency of plan.items[index]!.dependsOnIndexes) if (dependency < plan.items.length && dependency !== index) visit(dependency);
    visiting.delete(index);
    visited.add(index);
  };
  for (const index of plan.items.keys()) visit(index);
});

export type MediaBatchPlanItem = z.infer<typeof mediaBatchPlanItemSchema>;
export type MediaBatchPlan = z.infer<typeof mediaBatchPlanSchema>;

export const batchCostStatusSchema = z.enum(["none", "estimated", "reserved", "settled", "released", "pendingReview", "unknown"]);
export const batchRecoveryStateSchema = z.enum(["none", "requeue", "resumeTask", "unknownSubmission"]);
export type BatchRecoveryState = z.infer<typeof batchRecoveryStateSchema>;
export const batchDispatchKindSchema = z.enum(["write", "generationJob", "shotTake", "episodeVideoJob", "mediaTask"]);

const costFields = {
  costEstimate: batchMoneySchema.optional(),
  costReserved: batchMoneySchema.optional(),
  costActual: batchMoneySchema.optional(),
  costReleased: batchMoneySchema.optional(),
  costPendingReview: batchMoneySchema.optional(),
  chargeStatus: batchCostStatusSchema.default("none"),
  costRequired: z.boolean().default(false),
};

export const batchItemAttemptSchema = z.object({
  attemptId: id,
  attemptNo: z.number().int().positive(),
  executionTaskId: id.optional(),
  walletRequestId: id.optional(),
  state: batchExecutionStatusSchema,
  submissionState: z.enum(["submitting", "submitted", "accepted", "unknown"]).optional(),
  outputAssetId: id.optional(),
  error: z.string().max(4000).optional(),
  ...costFields,
  leaseOwner: z.string().trim().min(1).max(128).optional(),
  leaseExpiresAt: timestamp.optional(),
  startedAt: timestamp.optional(),
  completedAt: timestamp.optional(),
  createdAt: timestamp,
  updatedAt: timestamp,
}).superRefine((attempt, context) => {
  const costs = [attempt.costEstimate, attempt.costReserved, attempt.costActual, attempt.costReleased, attempt.costPendingReview]
    .filter((item): item is NonNullable<typeof item> => !!item);
  if (costs.some(item => item.currency !== costs[0]!.currency)) {
    context.addIssue({ code: "custom", message: "同一 Attempt 的成本币种必须一致", path: ["costEstimate"] });
  }
});

export type BatchItemAttempt = z.infer<typeof batchItemAttemptSchema>;

export const batchItemSchema = z.object({
  itemId: id,
  batchId: id,
  clientItemId: z.string().trim().min(1).max(128).optional(),
  index: z.number().int().nonnegative(),
  targetType: batchTargetTypeSchema,
  targetEntityId: z.string().trim().min(1).max(128),
  targetRevision: z.number().int().nonnegative().optional(),
  inputSnapshot: z.record(z.string(), z.json()),
  inputSnapshotHash: sha256,
  executionStatus: batchExecutionStatusSchema.default("queued"),
  dispatchKind: batchDispatchKindSchema.default("write"),
  generationJobId: id.optional(),
  takeId: id.optional(),
  episodeVideoJobId: id.optional(),
  mediaTaskId: id.optional(),
  outputAssetId: id.optional(),
  outputAssetIds: z.array(id).max(100).optional(),
  retryCount: z.number().int().nonnegative().default(0),
  currentAttemptId: id.optional(),
  error: z.string().max(4000).optional(),
  recoveryState: batchRecoveryStateSchema.default("none"),
  dependsOn: z.array(id).max(maxBatchItems).default([]),
  attempts: z.array(batchItemAttemptSchema).max(maxBatchAttempts).default([]),
  leaseOwner: z.string().trim().min(1).max(128).optional(),
  leaseExpiresAt: timestamp.optional(),
  ...costFields,
  startedAt: timestamp.optional(),
  completedAt: timestamp.optional(),
  createdAt: timestamp,
  updatedAt: timestamp,
}).superRefine((item, context) => {
  if (item.dependsOn.includes(item.itemId)) context.addIssue({ code: "custom", message: "BatchItem 不能依赖自身", path: ["dependsOn"] });
  if (new Set(item.dependsOn).size !== item.dependsOn.length) context.addIssue({ code: "custom", message: "BatchItem 依赖不能重复", path: ["dependsOn"] });
  if (item.attempts.some(attempt => attempt.attemptNo > maxBatchAttempts)) context.addIssue({ code: "custom", message: "Attempt 数量超过上限", path: ["attempts"] });
  if (item.attempts.some((attempt, index) => attempt.attemptNo !== index + 1)) context.addIssue({ code: "custom", message: "Attempt 序号必须连续递增", path: ["attempts"] });
  if (new Set(item.attempts.map(attempt => attempt.attemptId)).size !== item.attempts.length) context.addIssue({ code: "custom", message: "Attempt ID 不能重复", path: ["attempts"] });
  if (item.currentAttemptId && !item.attempts.some(attempt => attempt.attemptId === item.currentAttemptId)) context.addIssue({ code: "custom", message: "currentAttemptId 必须指向现有 Attempt", path: ["currentAttemptId"] });
  if (item.attempts.length > 0 && !item.currentAttemptId) context.addIssue({ code: "custom", message: "存在 Attempt 时必须指定 currentAttemptId", path: ["currentAttemptId"] });
  const costs = [item.costEstimate, item.costReserved, item.costActual, item.costReleased, item.costPendingReview]
    .filter((entry): entry is NonNullable<typeof entry> => !!entry);
  if (costs.some(entry => entry.currency !== costs[0]!.currency)) {
    context.addIssue({ code: "custom", message: "同一 BatchItem 的成本币种必须一致", path: ["costEstimate"] });
  }
});

export type BatchItem = z.infer<typeof batchItemSchema>;

export const batchCostSummaryEntrySchema = z.object({
  currency: batchCurrencySchema,
  estimated: decimalAmount.default("0"),
  reserved: decimalAmount.default("0"),
  settled: decimalAmount.default("0"),
  released: decimalAmount.default("0"),
  pendingReview: decimalAmount.default("0"),
});

export const batchCostSummarySchema = z.object({
  entries: z.array(batchCostSummaryEntrySchema).max(2).default([]),
  unknownCount: z.number().int().nonnegative().default(0),
  pendingReviewCount: z.number().int().nonnegative().default(0),
}).default({ entries: [], unknownCount: 0, pendingReviewCount: 0 });

export type BatchCostSummary = z.infer<typeof batchCostSummarySchema>;

export const batchCountsSchema = z.object({
  total: z.number().int().nonnegative(),
  queued: z.number().int().nonnegative(),
  running: z.number().int().nonnegative(),
  succeeded: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  cancelled: z.number().int().nonnegative(),
  interrupted: z.number().int().nonnegative(),
  timeout: z.number().int().nonnegative(),
}).superRefine((counts, context) => {
  const sum = counts.queued + counts.running + counts.succeeded + counts.failed + counts.cancelled + counts.interrupted + counts.timeout;
  if (counts.total !== sum) context.addIssue({ code: "custom", message: "父任务计数与子项总数不一致", path: ["total"] });
});

export type BatchCounts = z.infer<typeof batchCountsSchema>;

export const batchJobSchema = z.object({
  schemaVersion: z.literal(1),
  batchId: id,
  projectId: id,
  tenantId: z.string().trim().min(1).max(128).nullable(),
  workspaceKey: sha256,
  requestId: z.string().trim().min(1).max(128),
  idempotencyKey: z.string().regex(/^[a-f0-9]{64}$/),
  planHash: sha256,
  operationType: batchOperationTypeSchema,
  operationKind: z.string().trim().min(1).max(80),
  scheduleStatus: batchScheduleStatusSchema.default("preparing"),
  status: batchExecutionStatusSchema.default("queued"),
  cancelRequested: z.boolean().default(false),
  total: z.number().int().nonnegative(),
  queued: z.number().int().nonnegative(),
  running: z.number().int().nonnegative(),
  succeeded: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  cancelled: z.number().int().nonnegative(),
  interrupted: z.number().int().nonnegative(),
  timeout: z.number().int().nonnegative(),
  concurrency: z.number().int().min(1).max(maxBatchConcurrency),
  progress: z.number().min(0).max(1),
  costEstimate: batchCostSummarySchema,
  costActual: batchCostSummarySchema,
  costLimit: batchMoneySchema.optional(),
  createdBy: z.string().trim().min(1).max(128),
  createdByRole: z.enum(["user", "admin", "system"]),
  createdAt: timestamp,
  updatedAt: timestamp,
  startedAt: timestamp.optional(),
  completedAt: timestamp.optional(),
  revision: z.number().int().nonnegative(),
}).superRefine((job, context) => {
  const counts = { total: job.total, queued: job.queued, running: job.running, succeeded: job.succeeded, failed: job.failed, cancelled: job.cancelled, interrupted: job.interrupted, timeout: job.timeout };
  if (!batchCountsSchema.safeParse(counts).success) context.addIssue({ code: "custom", message: "父任务计数字段不一致", path: ["total"] });
});

export type BatchJob = z.infer<typeof batchJobSchema>;

export const batchRecordSchema = batchJobSchema.extend({
  items: z.array(batchItemSchema).min(1).max(maxBatchItems),
}).superRefine((record, context) => {
  if (record.items.length !== record.total) context.addIssue({ code: "custom", message: "BatchRecord 子项数量与 total 不一致", path: ["items"] });
  if (record.items.some(item => item.batchId !== record.batchId)) context.addIssue({ code: "custom", message: "BatchItem 的 batchId 不一致", path: ["items"] });
  if (record.items.some((item, index) => item.index !== index)) context.addIssue({ code: "custom", message: "BatchItem 的 index 必须按顺序连续递增", path: ["items"] });
  const itemIds = new Set(record.items.map(item => item.itemId));
  if (itemIds.size !== record.items.length) context.addIssue({ code: "custom", message: "BatchItem 的 itemId 不能重复", path: ["items"] });
  if (record.items.some(item => item.dependsOn.some(dep => !itemIds.has(dep)))) context.addIssue({ code: "custom", message: "BatchItem 依赖不存在", path: ["items"] });
}).superRefine((record, context) => {
  const summary = deriveBatchSummary(record.items);
  const matches = record.status === summary.status && record.total === summary.counts.total && record.queued === summary.counts.queued
    && record.running === summary.counts.running && record.succeeded === summary.counts.succeeded && record.failed === summary.counts.failed
    && record.cancelled === summary.counts.cancelled && record.interrupted === summary.counts.interrupted && record.timeout === summary.counts.timeout
    && Math.abs(record.progress - summary.progress) < 0.000001;
  if (!matches) context.addIssue({ code: "custom", message: "父任务派生状态或计数与子项不一致", path: ["status"] });
});

export type BatchRecord = z.infer<typeof batchRecordSchema>;

export const batchJobDraftItemSchema = z.object({
  clientItemId: z.string().trim().min(1).max(128).optional(),
  targetType: batchTargetTypeSchema,
  targetEntityId: z.string().trim().min(1).max(128),
  targetRevision: z.number().int().nonnegative().optional(),
  inputSnapshot: z.record(z.string(), z.json()),
  dispatchKind: batchDispatchKindSchema.default("write"),
  generationJobId: id.optional(),
  takeId: id.optional(),
  episodeVideoJobId: id.optional(),
  mediaTaskId: id.optional(),
  dependsOnIndexes: z.array(z.number().int().nonnegative()).max(maxBatchItems).default([]),
  costEstimate: batchMoneySchema.optional(),
  chargeStatus: batchCostStatusSchema.default("none"),
  costRequired: z.boolean().optional(),
}).superRefine((item, context) => {
  if (new Set(item.dependsOnIndexes).size !== item.dependsOnIndexes.length) context.addIssue({ code: "custom", message: "依赖索引不能重复", path: ["dependsOnIndexes"] });
});

export type BatchJobDraftItem = z.infer<typeof batchJobDraftItemSchema>;

export function isTerminalBatchExecutionStatus(status: BatchExecutionStatus) {
  return status !== "queued" && status !== "generating";
}

export type BatchExecutionStatus = z.infer<typeof batchExecutionStatusSchema>;

export function hasPendingBatchRecovery(items: Array<Pick<BatchItem, "executionStatus" | "recoveryState">>) {
  return items.some(item => item.executionStatus === "interrupted" && (item.recoveryState === "resumeTask" || item.recoveryState === "unknownSubmission"));
}
export function isTerminalBatchStatus(status: BatchExecutionStatus) {
  return isTerminalBatchExecutionStatus(status);
}

export function canTransitionBatchItem(from: BatchExecutionStatus, to: BatchExecutionStatus, hasNewAttempt = false, resumeExistingAttempt = false) {
  if (from === to) return true;
  if (from === "queued") return to === "generating" || to === "completed" || to === "failed" || to === "cancelled";
  if (from === "generating") return to === "completed" || to === "failed" || to === "cancelled" || to === "interrupted" || to === "timeout";
  if (!isTerminalBatchExecutionStatus(from)) return false;
  if (from === "interrupted" && to === "generating" && resumeExistingAttempt) return true;
  return to === "queued" && hasNewAttempt && from !== "completed";
}

function decimalToMicros(value: string) {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole!) * 1000000n + BigInt(fraction.padEnd(6, "0"));
}

function microsToDecimal(value: bigint) {
  const fraction = (value % 1000000n).toString().padStart(6, "0").replace(/0+$/, "");
  return fraction ? `${value / 1000000n}.${fraction}` : (value / 1000000n).toString();
}

function addAmount(target: Map<string, bigint>, currency: string, amount: string | undefined) {
  if (!amount) return;
  const key = currency;
  target.set(key, (target.get(key) ?? 0n) + decimalToMicros(amount));
}

function summaryFromMaps(estimated: Map<string, bigint>, reserved: Map<string, bigint>, settled: Map<string, bigint>, released: Map<string, bigint>, pendingReview: Map<string, bigint>, unknownCount: number, pendingReviewCount: number): BatchCostSummary {
  const currencies = new Set([...estimated.keys(), ...reserved.keys(), ...settled.keys(), ...released.keys(), ...pendingReview.keys()]);
  const entries = [...currencies].sort().map(currency => ({
    currency: currency as "CNY" | "USD",
    estimated: microsToDecimal(estimated.get(currency) ?? 0n),
    reserved: microsToDecimal(reserved.get(currency) ?? 0n),
    settled: microsToDecimal(settled.get(currency) ?? 0n),
    released: microsToDecimal(released.get(currency) ?? 0n),
    pendingReview: microsToDecimal(pendingReview.get(currency) ?? 0n),
  }));
  return { entries, unknownCount, pendingReviewCount };
}

export type BatchDerivedSummary = {
  status: BatchExecutionStatus;
  counts: BatchCounts;
  progress: number;
  costEstimate: BatchCostSummary;
  costActual: BatchCostSummary;
};

export function deriveBatchSummary(items: Array<Pick<BatchItem, "executionStatus" | "costRequired" | "costEstimate" | "costReserved" | "costActual" | "costReleased" | "costPendingReview" | "chargeStatus" | "attempts">>): BatchDerivedSummary {
  const counts: BatchCounts = { total: items.length, queued: 0, running: 0, succeeded: 0, failed: 0, cancelled: 0, interrupted: 0, timeout: 0 };
  const estimated = new Map<string, bigint>();
  const reserved = new Map<string, bigint>();
  const settled = new Map<string, bigint>();
  const released = new Map<string, bigint>();
  const pendingReview = new Map<string, bigint>();
  let estimatedUnknown = 0;
  let actualUnknown = 0;
  let pendingReviewCount = 0;
  for (const item of items) {
    if (item.executionStatus === "queued") counts.queued += 1;
    else if (item.executionStatus === "generating") counts.running += 1;
    else if (item.executionStatus === "completed") counts.succeeded += 1;
    else if (item.executionStatus === "failed") counts.failed += 1;
    else if (item.executionStatus === "cancelled") counts.cancelled += 1;
    else if (item.executionStatus === "interrupted") counts.interrupted += 1;
    else counts.timeout += 1;
    if (item.costEstimate) addAmount(estimated, item.costEstimate.currency, item.costEstimate.amount);
    else if (item.costRequired) estimatedUnknown += 1;
    const costEntries = item.attempts.length ? item.attempts : [item];
    for (const costEntry of costEntries) {
      if (costEntry.costReserved) addAmount(reserved, costEntry.costReserved.currency, costEntry.costReserved.amount);
      if (costEntry.chargeStatus === "settled" && costEntry.costActual) addAmount(settled, costEntry.costActual.currency, costEntry.costActual.amount);
      if (costEntry.costReleased) addAmount(released, costEntry.costReleased.currency, costEntry.costReleased.amount);
      if (costEntry.costPendingReview) addAmount(pendingReview, costEntry.costPendingReview.currency, costEntry.costPendingReview.amount);
      if (costEntry.chargeStatus === "pendingReview") pendingReviewCount += 1;
      if (costEntry.chargeStatus === "unknown") actualUnknown += 1;
    }
  }
  const terminal = counts.succeeded + counts.failed + counts.cancelled + counts.interrupted + counts.timeout;
  let status: BatchExecutionStatus = "queued";
  if (counts.running > 0) status = "generating";
  else if (counts.queued > 0) status = "queued";
  else if (counts.failed > 0) status = "failed";
  else if (counts.interrupted > 0) status = "interrupted";
  else if (counts.timeout > 0) status = "timeout";
  else if (counts.cancelled > 0) status = "cancelled";
  else status = "completed";
  return {
    status,
    counts,
    progress: items.length ? terminal / items.length : 0,
    costEstimate: summaryFromMaps(estimated, new Map(), new Map(), new Map(), new Map(), estimatedUnknown, 0),
    costActual: summaryFromMaps(new Map(), reserved, settled, released, pendingReview, actualUnknown, pendingReviewCount),
  };
}

export function applyDerivedBatchSummary(record: BatchRecord): BatchRecord {
  const summary = deriveBatchSummary(record.items);
  return {
    ...record,
    status: summary.status,
    total: summary.counts.total,
    queued: summary.counts.queued,
    running: summary.counts.running,
    succeeded: summary.counts.succeeded,
    failed: summary.counts.failed,
    cancelled: summary.counts.cancelled,
    interrupted: summary.counts.interrupted,
    timeout: summary.counts.timeout,
    progress: summary.progress,
    costEstimate: summary.costEstimate,
    costActual: summary.costActual,
  };
}
