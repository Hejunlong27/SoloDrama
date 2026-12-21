import { createHash } from "node:crypto";
import {
  applyDerivedBatchSummary,
  batchRecordSchema,
  canTransitionBatchItem,
  isTerminalBatchExecutionStatus,
  maxBatchAttempts,
  type BatchExecutionStatus,
  type BatchItem,
  type BatchItemAttempt,
  type BatchJobDraftItem,
  type BatchRecord,
  type BatchRecoveryState,
} from "@solodrama/production";

export type BatchItemPatch = {
  executionStatus?: BatchExecutionStatus;
  generationJobId?: string | null;
  takeId?: string | null;
  episodeVideoJobId?: string | null;
  mediaTaskId?: string | null;
  outputAssetId?: string | null;
  outputAssetIds?: string[] | null;
  currentAttemptId?: string | null;
  error?: string | null;
  recoveryState?: BatchRecoveryState;
  chargeStatus?: BatchItem["chargeStatus"];
  costEstimate?: BatchItem["costEstimate"] | null;
  costReserved?: BatchItem["costReserved"] | null;
  costActual?: BatchItem["costActual"] | null;
  costReleased?: BatchItem["costReleased"] | null;
  costPendingReview?: BatchItem["costPendingReview"] | null;
  attempt?: BatchItemAttempt;
};

export type BatchPatchOptions = {
  leaseOwner?: string;
  internal?: boolean;
};

export type BatchLeaseRecovery = {
  batchId: string;
  itemId: string;
  previousStatus: BatchExecutionStatus;
  nextStatus: BatchExecutionStatus;
  recoveryState: BatchRecoveryState;
  attemptId?: string;
  executionTaskId?: string;
};

function canonicalValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
      .map(([key, item]) => [key, canonicalValue(item)]));
  }
  return value;
}

export function canonicalBatchJson(value: unknown) {
  return JSON.stringify(canonicalValue(value));
}

export function hashBatchValue(value: unknown) {
  return createHash("sha256").update(canonicalBatchJson(value)).digest("hex");
}

export function computeBatchIdempotencyKey(projectId: string, tenantId: string | null, requestId: string) {
  return hashBatchValue({ projectId, tenantId, requestId });
}

export function computeBatchInputSnapshotHash(snapshot: Record<string, unknown>) {
  return hashBatchValue(snapshot);
}

export type BatchPlanFingerprintItem = Pick<BatchJobDraftItem, "clientItemId" | "targetType" | "targetEntityId" | "targetRevision" | "inputSnapshot" | "dispatchKind" | "generationJobId" | "takeId" | "episodeVideoJobId" | "mediaTaskId" | "dependsOnIndexes" | "costEstimate" | "chargeStatus"> & {
  costRequired: boolean;
};

export function computeBatchPlanHash(input: {
  operationType: string;
  operationKind: string;
  concurrency: number;
  items: BatchPlanFingerprintItem[];
}) {
  return hashBatchValue({
    operationType: input.operationType,
    operationKind: input.operationKind,
    concurrency: input.concurrency,
    items: input.items.map(item => ({
      clientItemId: item.clientItemId ?? null,
      targetType: item.targetType,
      targetEntityId: item.targetEntityId,
      targetRevision: item.targetRevision ?? null,
      inputSnapshot: item.inputSnapshot,
      dispatchKind: item.dispatchKind,
      generationJobId: item.generationJobId ?? null,
      takeId: item.takeId ?? null,
      episodeVideoJobId: item.episodeVideoJobId ?? null,
      mediaTaskId: item.mediaTaskId ?? null,
      dependsOnIndexes: item.dependsOnIndexes,
      costEstimate: item.costEstimate ?? null,
      chargeStatus: item.chargeStatus,
      costRequired: item.costRequired,
    })),
  });
}

export function batchInputSnapshotBytes(snapshot: Record<string, unknown>) {
  return Buffer.byteLength(JSON.stringify(snapshot), "utf8");
}

function assignOptional<T extends object, K extends keyof T>(target: T, key: K, value: T[K] | null | undefined) {
  if (value === null) delete target[key];
  else if (value !== undefined) target[key] = value;
}

function clearLease(item: BatchItem) {
  delete item.leaseOwner;
  delete item.leaseExpiresAt;
}

export function patchBatchItem(record: BatchRecord, itemId: string, patch: BatchItemPatch, options: BatchPatchOptions = {}, now = Date.now()) {
  const next = structuredClone(record) as BatchRecord;
  const item = next.items.find(entry => entry.itemId === itemId);
  if (!item) throw Object.assign(new Error("BatchItem 不存在"), { status: 404, code: "BATCH_ITEM_NOT_FOUND" });
  if (!options.internal && item.leaseOwner && options.leaseOwner !== item.leaseOwner) {
    throw Object.assign(new Error("BatchItem 租约归属已变化"), { status: 409, code: "BATCH_LEASE_MISMATCH" });
  }
  let hasNewAttempt = false;
  const syncItemCostFromAttempt = (attempt: BatchItemAttempt) => {
    if (attempt.costRequired) item.costRequired = true;
    if (attempt.costEstimate !== undefined) item.costEstimate = attempt.costEstimate;
    if (attempt.costReserved !== undefined) item.costReserved = attempt.costReserved;
    else delete item.costReserved;
    if (attempt.costActual !== undefined) item.costActual = attempt.costActual;
    else delete item.costActual;
    if (attempt.costReleased !== undefined) item.costReleased = attempt.costReleased;
    else delete item.costReleased;
    if (attempt.costPendingReview !== undefined) item.costPendingReview = attempt.costPendingReview;
    else delete item.costPendingReview;
    item.chargeStatus = attempt.chargeStatus ?? "none";
  };
  if (patch.attempt) {
    const attempt = structuredClone(patch.attempt) as BatchItemAttempt;
    const existingIndex = item.attempts.findIndex(entry => entry.attemptId === attempt.attemptId);
    if (existingIndex >= 0) {
      const existing = item.attempts[existingIndex]!;
      if (item.currentAttemptId !== attempt.attemptId) throw Object.assign(new Error("历史 Attempt 不可修改，只能追加新 Attempt"), { status: 409, code: "BATCH_ATTEMPT_IMMUTABLE" });
      if (existing.attemptNo !== attempt.attemptNo || existing.createdAt !== attempt.createdAt
        || (existing.executionTaskId && existing.executionTaskId !== attempt.executionTaskId)
        || (existing.walletRequestId && existing.walletRequestId !== attempt.walletRequestId)) {
        throw Object.assign(new Error("Attempt 身份字段不可修改"), { status: 409, code: "BATCH_ATTEMPT_IMMUTABLE" });
      }
      if (!canTransitionBatchItem(existing.state, attempt.state, false, existing.state === "interrupted" && attempt.state === "generating")) {
        throw Object.assign(new Error(`Attempt 状态不能从 ${existing.state} 转为 ${attempt.state}`), { status: 409, code: "BATCH_ATTEMPT_TRANSITION_INVALID" });
      }
      if (canonicalBatchJson(existing) !== canonicalBatchJson(attempt)) {
        item.attempts[existingIndex] = attempt;
        syncItemCostFromAttempt(attempt);
      }
    } else {
      if (item.attempts.length >= maxBatchAttempts) throw Object.assign(new Error("Attempt 数量超过上限"), { status: 409, code: "BATCH_ATTEMPT_LIMIT" });
      if (attempt.attemptNo !== item.attempts.length + 1) throw Object.assign(new Error("Attempt 序号必须连续递增"), { status: 400, code: "BATCH_ATTEMPT_SEQUENCE" });
      const currentAttempt = item.attempts.find(entry => entry.attemptId === item.currentAttemptId) ?? item.attempts.at(-1);
      if (currentAttempt && !isTerminalBatchExecutionStatus(currentAttempt.state)) {
        throw Object.assign(new Error("当前 Attempt 尚未终结，不能创建新 Attempt"), { status: 409, code: "BATCH_ATTEMPT_ACTIVE" });
      }
      if (item.executionStatus === "interrupted" && (item.recoveryState === "resumeTask" || item.recoveryState === "unknownSubmission")) {
        throw Object.assign(new Error("存在待恢复或待核对的执行任务，不能直接重试"), { status: 409, code: "BATCH_RECOVERY_REQUIRED" });
      }
      if (currentAttempt && (currentAttempt.submissionState === "submitting" || currentAttempt.submissionState === "unknown"
        || item.executionStatus === "interrupted" && (currentAttempt.submissionState === "submitted" || currentAttempt.submissionState === "accepted"))) {
        throw Object.assign(new Error("供应商提交状态尚未确认，不能盲目创建新 Attempt"), { status: 409, code: "BATCH_SUBMISSION_UNKNOWN" });
      }
      if (attempt.executionTaskId && item.attempts.some(entry => entry.executionTaskId === attempt.executionTaskId)) {
        throw Object.assign(new Error("执行任务 ID 已在当前 BatchItem 使用"), { status: 409, code: "BATCH_EXECUTION_TASK_CONFLICT" });
      }
      item.attempts.push(attempt);
      item.currentAttemptId = attempt.attemptId;
      item.retryCount = Math.max(0, item.attempts.length - 1);
      hasNewAttempt = true;
      syncItemCostFromAttempt(attempt);
    }
  }
  const targetStatus = patch.executionStatus ?? item.executionStatus;
  if (item.executionStatus !== targetStatus && targetStatus === "generating" && !item.leaseOwner && !options.internal) {
    throw Object.assign(new Error("BatchItem 必须先通过 Worker 租约领取"), { status: 409, code: "BATCH_LEASE_REQUIRED" });
  }
  if (patch.attempt && patch.attempt.state !== targetStatus) {
    throw Object.assign(new Error("Attempt 状态与 BatchItem 状态不一致"), { status: 400, code: "BATCH_ATTEMPT_STATE_MISMATCH" });
  }
  const resumeExistingAttempt = item.executionStatus === "interrupted" && targetStatus === "generating"
    && item.attempts.some(entry => entry.attemptId === item.currentAttemptId && entry.state === "interrupted");
  if (!canTransitionBatchItem(item.executionStatus, targetStatus, hasNewAttempt, resumeExistingAttempt)) {
    throw Object.assign(new Error(`BatchItem 状态不能从 ${item.executionStatus} 转为 ${targetStatus}`), { status: 409, code: "BATCH_STATUS_TRANSITION_INVALID" });
  }
  item.executionStatus = targetStatus;
  assignOptional(item, "generationJobId", patch.generationJobId);
  assignOptional(item, "takeId", patch.takeId);
  assignOptional(item, "episodeVideoJobId", patch.episodeVideoJobId);
  assignOptional(item, "mediaTaskId", patch.mediaTaskId);
  assignOptional(item, "outputAssetId", patch.outputAssetId);
  assignOptional(item, "outputAssetIds", patch.outputAssetIds);
  const attemptManagedCurrentId = item.currentAttemptId;
  assignOptional(item, "currentAttemptId", patch.currentAttemptId);
  if (patch.currentAttemptId !== undefined && patch.currentAttemptId !== attemptManagedCurrentId) {
    throw Object.assign(new Error("currentAttemptId 只能由 Attempt 变更维护"), { status: 409, code: "BATCH_ATTEMPT_CONFLICT" });
  }
  if (item.attempts.length > 0 && (!item.currentAttemptId || !item.attempts.some(entry => entry.attemptId === item.currentAttemptId))) {
    throw Object.assign(new Error("BatchItem 缺少有效的当前 Attempt"), { status: 409, code: "BATCH_ATTEMPT_CONFLICT" });
  }
  assignOptional(item, "error", patch.error);
  if (patch.recoveryState) item.recoveryState = patch.recoveryState;
  if (patch.chargeStatus) item.chargeStatus = patch.chargeStatus;
  assignOptional(item, "costEstimate", patch.costEstimate);
  assignOptional(item, "costReserved", patch.costReserved);
  assignOptional(item, "costActual", patch.costActual);
  assignOptional(item, "costReleased", patch.costReleased);
  assignOptional(item, "costPendingReview", patch.costPendingReview);
  if (patch.executionStatus === "generating") {
    item.startedAt ??= now;
    item.recoveryState = patch.recoveryState ?? "none";
  }
  if (isTerminalBatchExecutionStatus(targetStatus)) {
    item.completedAt ??= now;
    clearLease(item);
    if (targetStatus === "completed") delete item.error;
    if (targetStatus !== "interrupted" && patch.recoveryState === undefined) item.recoveryState = "none";
  } else {
    if (targetStatus === "queued") {
      delete item.completedAt;
      item.error = patch.error === undefined ? undefined : patch.error ?? undefined;
      if (item.error === undefined) delete item.error;
    }
  }
  item.updatedAt = now;
  next.updatedAt = now;
  return next;
}

export function recoverExpiredLeases(record: BatchRecord, now = Date.now()) {
  const next = structuredClone(record) as BatchRecord;
  const recovered: BatchLeaseRecovery[] = [];
  for (const item of next.items) {
    if (item.executionStatus !== "generating") continue;
    if (item.leaseExpiresAt !== undefined && item.leaseExpiresAt > now) continue;
    const previousStatus = item.executionStatus;
    const latest = item.attempts.at(-1);
    let targetStatus: BatchExecutionStatus;
    let recoveryState: BatchRecoveryState;
    let error: string | undefined;
    if (latest?.submissionState === "accepted" || latest?.submissionState === "submitted") {
      targetStatus = "interrupted";
      recoveryState = "resumeTask";
      error = "BATCH_LEASE_EXPIRED_RESUME";
    } else if (latest?.submissionState === "unknown" || latest?.submissionState === "submitting" || latest?.executionTaskId || latest?.walletRequestId) {
      targetStatus = "interrupted";
      recoveryState = "unknownSubmission";
      error = "BATCH_SUBMISSION_UNKNOWN";
    } else if (next.cancelRequested) {
      targetStatus = "cancelled";
      recoveryState = "none";
      error = "任务已取消";
    } else {
      targetStatus = "queued";
      recoveryState = "requeue";
    }
    if (latest && latest.state === "generating") {
      latest.state = targetStatus === "queued" ? "failed" : targetStatus;
      latest.error = targetStatus === "queued" ? "BATCH_LEASE_EXPIRED_UNSUBMITTED" : error;
      if (targetStatus === "queued" || targetStatus === "cancelled") latest.completedAt ??= now;
      latest.updatedAt = now;
    }
    clearLease(item);
    item.executionStatus = targetStatus;
    item.recoveryState = recoveryState;
    if (error) item.error = error;
    else delete item.error;
    if (targetStatus === "cancelled") item.completedAt ??= now;
    else delete item.completedAt;
    item.updatedAt = now;
    recovered.push({ batchId: next.batchId, itemId: item.itemId, previousStatus, nextStatus: targetStatus, recoveryState, ...(latest ? { attemptId: latest.attemptId } : {}), ...(latest?.executionTaskId ? { executionTaskId: latest.executionTaskId } : {}) });
  }
  if (recovered.length) {
    next.updatedAt = now;
    const derived = applyDerivedBatchSummary(next);
    const parsed = batchRecordSchema.safeParse(derived);
    if (!parsed.success) throw Object.assign(new Error("恢复后的 BatchRecord 数据结构无效"), { status: 503, code: "BATCH_STORE_INVALID", cause: parsed.error });
    return { record: parsed.data, recovered };
  }
  return { record: next, recovered };
}

export function propagateFailedDependencies(record: BatchRecord, now = Date.now()) {
  const failedItems = new Set(record.items
    .filter(item => item.executionStatus === "failed" || item.executionStatus === "cancelled" || item.executionStatus === "timeout")
    .map(item => item.itemId));
  let changed = false;
  let progressed = true;
  while (progressed) {
    progressed = false;
    for (const item of record.items) {
      if (item.executionStatus !== "queued" || !item.dependsOn.some(id => failedItems.has(id))) continue;
      item.executionStatus = "failed";
      item.error = "DEPENDENCY_FAILED";
      item.recoveryState = "none";
      clearLease(item);
      item.completedAt = now;
      item.updatedAt = now;
      failedItems.add(item.itemId);
      changed = true;
      progressed = true;
    }
  }
  return changed;
}

export function validateDependencyIndexes(items: BatchJobDraftItem[]) {
  for (const [index, item] of items.entries()) {
    for (const dependency of item.dependsOnIndexes) {
      if (!Number.isInteger(dependency) || dependency < 0 || dependency >= items.length) throw Object.assign(new Error("BatchItem 依赖索引无效"), { status: 400, code: "BATCH_DEPENDENCY_INVALID" });
      if (dependency === index) throw Object.assign(new Error("BatchItem 不能依赖自身"), { status: 400, code: "BATCH_DEPENDENCY_INVALID" });
    }
  }
  const visiting = new Set<number>();
  const visited = new Set<number>();
  function visit(index: number) {
    if (visited.has(index)) return;
    if (visiting.has(index)) throw Object.assign(new Error("BatchItem 依赖存在循环"), { status: 400, code: "BATCH_DEPENDENCY_CYCLE" });
    visiting.add(index);
    for (const dependency of items[index]!.dependsOnIndexes) visit(dependency);
    visiting.delete(index);
    visited.add(index);
  }
  for (const index of items.keys()) visit(index);
}
