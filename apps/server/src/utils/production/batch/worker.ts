import { randomUUID } from "node:crypto";
import type { AuthIdentity } from "@solodrama/multi-tenant-auth";
import type { GeneratedMedia, MediaGenerationRequest } from "@solodrama/tools-scaffold/runtime";
import type { BatchItem, BatchItemAttempt, BatchRecord, ProductionAsset, ProductionDocument, ProductionGenerationJob, ProductionShot, ShotTake } from "@solodrama/production";
import { extractPreviousTailFrame, syncProductionGeneration, type ProductionGenerationInput } from "../pipeline";
import { loadProduction, mutateProduction } from "../store";
import { listWorkspaceTasks, start as startMediaTask, status as mediaTaskStatus } from "@/utils/media/tasks";
import { mediaBatchSnapshotSchema, mediaTargetContentHash, type MediaBatchSnapshot } from "./media";
import { batchStore, type BatchClaim, type BatchScope } from "./store";

const maxWorkerConcurrency = 4;
const leaseDurationMs = 60_000;
const heartbeatIntervalMs = 20_000;
const pollIntervalMs = 750;

type MediaTaskSnapshot = {
  taskId: string;
  state: string;
  submissionState?: string;
  resumable?: boolean;
  result?: { code: number; data: GeneratedMedia[] | null; message: string };
};

type ContinuationView = Awaited<ReturnType<typeof extractPreviousTailFrame>>;

type ExecutionSpec = {
  snapshot: MediaBatchSnapshot;
  request: MediaGenerationRequest;
  mediaType: "image" | "video";
  continuation?: ContinuationView;
};

type ChargeView = {
  chargeStatus: BatchItem["chargeStatus"];
  costActual?: BatchItem["costActual"];
  costReserved?: BatchItem["costReserved"];
  costReleased?: BatchItem["costReleased"];
  costPendingReview?: BatchItem["costPendingReview"];
};

function chargeAttemptFields(charge: ChargeView) {
  return {
    chargeStatus: charge.chargeStatus,
    ...(charge.costActual ? { costActual: charge.costActual } : {}),
    ...(charge.costReserved ? { costReserved: charge.costReserved } : {}),
    ...(charge.costReleased ? { costReleased: charge.costReleased } : {}),
    ...(charge.costPendingReview ? { costPendingReview: charge.costPendingReview } : {}),
  };
}

type AttemptPlan = {
  isNew: boolean;
  executionTaskId: string;
  attempt: BatchItemAttempt;
};

const workerRuns = new Map<string, Promise<void>>();

function invalid(message: string, status = 400, code?: string): never {
  throw Object.assign(new Error(message), { status, ...(code ? { code } : {}) });
}

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function batchSubmissionState(value: string | undefined): BatchItemAttempt["submissionState"] {
  return value === "submitting" || value === "submitted" || value === "accepted" || value === "unknown" ? value : undefined;
}

function retryable(cause: unknown) {
  const value = cause as { status?: number; code?: string } | null;
  return value?.status === 409 || value?.code === "EBUSY" || value?.code === "BATCH_REVISION_CONFLICT";
}

export function batchOwner(batch: BatchRecord): AuthIdentity | null {
  if (batch.createdByRole === "system") return null;
  return { id: batch.createdBy, userName: "", role: batch.createdByRole };
}

function allShots(document: ProductionDocument) {
  return document.episodes.flatMap(episode => episode.scenes.flatMap(scene => scene.shots));
}

function findTake(document: ProductionDocument, item: BatchItem) {
  const takeId = item.takeId ?? item.itemId;
  return allShots(document).flatMap(shot => shot.takes.filter(take => take.id === takeId).map(take => ({ shot, take })))[0];
}

function findJob(document: ProductionDocument, item: BatchItem): ProductionGenerationJob | undefined {
  const jobId = item.generationJobId ?? item.itemId;
  return document.generationJobs.find(job => job.id === jobId);
}

function findSnapshotTarget(document: ProductionDocument, snapshot: MediaBatchSnapshot) {
  if (snapshot.targetType === "shot") return allShots(document).find(shot => shot.id === snapshot.targetId);
  if (snapshot.targetType === "character") return document.characters.find(item => item.id === snapshot.targetId);
  if (snapshot.targetType === "location") return document.locations.find(item => item.id === snapshot.targetId);
  return document.props.find(item => item.id === snapshot.targetId);
}

function currentTargetHash(document: ProductionDocument, snapshot: MediaBatchSnapshot) {
  const target = findSnapshotTarget(document, snapshot);
  return target ? mediaTargetContentHash(snapshot.targetType, target, snapshot.variantId ?? undefined) : undefined;
}

function snapshotInput(snapshot: MediaBatchSnapshot) {
  return snapshot.input as unknown as ProductionGenerationInput;
}

function parseChargeMoney(value: unknown): { currency: "CNY" | "USD"; amount: string } | undefined {
  if (typeof value !== "string") return undefined;
  const match = value.trim().match(/^([0-9]+(?:\.[0-9]{1,6})?)\s+(CNY|USD)$/i);
  if (!match) return undefined;
  return { currency: match[2]!.toUpperCase() as "CNY" | "USD", amount: match[1]! };
}

async function readChargeView(cwd: string, taskId: string): Promise<ChargeView> {
  const records = await listWorkspaceTasks(cwd, 1000).catch(() => []);
  const record = records.find(item => item.taskId === taskId) as Record<string, unknown> | undefined;
  const projectBudget = record?.projectBudget as {
    status?: unknown; settledAmount?: unknown; reservedAmount?: unknown; releasedAmount?: unknown; currency?: unknown;
  } | undefined;
  if (projectBudget) {
    const currency: "CNY" | "USD" | undefined = projectBudget.currency === "CNY" ? "CNY" : projectBudget.currency === "USD" ? "USD" : undefined;
    const money = (amount: unknown): { currency: "CNY" | "USD"; amount: string } | undefined => currency && typeof amount === "string" ? { currency, amount } : undefined;
    const reserved = money(projectBudget.reservedAmount);
    if (projectBudget.status === "settled") {
      const actual = money(projectBudget.settledAmount) ?? reserved;
      return { chargeStatus: "settled", ...(actual ? { costActual: actual } : {}) };
    }
    if (projectBudget.status === "released") {
      const released = money(projectBudget.releasedAmount) ?? reserved;
      return { chargeStatus: "released", ...(released ? { costReleased: released } : {}) };
    }
    if (projectBudget.status === "pendingReview") {
      return { chargeStatus: "pendingReview", ...(reserved ? { costPendingReview: reserved } : {}) };
    }
    if (projectBudget.status === "unknown") {
      return { chargeStatus: "unknown", ...(reserved ? { costPendingReview: reserved } : {}) };
    }
    if (projectBudget.status === "reserved") {
      return { chargeStatus: "reserved", ...(reserved ? { costReserved: reserved } : {}) };
    }
  }
  const rawStatus = typeof record?.chargeStatus === "string" ? record.chargeStatus : undefined;
  const quote = record?.quote as { price?: unknown } | undefined;
  const money = parseChargeMoney(quote?.price);
  if (rawStatus === "released") return { chargeStatus: "released" };
  if (rawStatus === "pendingReview") return { chargeStatus: "pendingReview" };
  if (rawStatus === "settled") return money ? { chargeStatus: "settled", costActual: money } : { chargeStatus: "unknown" };
  return { chargeStatus: "unknown" };
}

async function waitForTask(cwd: string, taskId: string, owner: AuthIdentity | null) {
  while (true) {
    const snapshots = await mediaTaskStatus(cwd, [taskId], true, owner) as MediaTaskSnapshot[];
    const snapshot = snapshots[0] ?? { taskId, state: "interrupted", resumable: false };
    if (["succeeded", "failed", "cancelled", "timeout"].includes(snapshot.state)) return snapshot;
    if (snapshot.state === "interrupted" && !snapshot.resumable) return snapshot;
    await sleep(pollIntervalMs);
  }
}

async function mutateProductionWithRetry(cwd: string, action: string, mutate: (document: ProductionDocument) => void) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const document = await loadProduction(cwd);
    try { return await mutateProduction(cwd, document.revision, action, mutate); }
    catch (cause) {
      if (!retryable(cause) || attempt === 7) throw cause;
      await sleep(25 * (attempt + 1));
    }
  }
  throw new Error("Production 重试次数已耗尽");
}

async function syncProductionWithRetry(cwd: string, owner: AuthIdentity | null) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try { return await syncProductionGeneration(cwd, undefined, false, owner); }
    catch (cause) {
      if (!retryable(cause) || attempt === 7) throw cause;
      await sleep(25 * (attempt + 1));
    }
  }
  throw new Error("Production 同步重试次数已耗尽");
}

function updateProductionGenerating(document: ProductionDocument, item: BatchItem, taskId: string, continuation?: ContinuationView) {
  const now = Date.now();
  if (continuation && !document.assets.some(asset => asset.id === continuation.asset.id)) document.assets.push(continuation.asset);
  if (item.dispatchKind === "shotTake") {
    const found = findTake(document, item) ?? invalid("镜头 Take 不存在", 404, "BATCH_MEDIA_TAKE_MISSING");
    found.take.taskId = taskId;
    found.take.status = "generating";
    found.take.executionStatus = "generating";
    found.take.updatedAt = now;
    delete found.take.error;
    if (continuation) {
      found.shot.continuationSourceShotId = continuation.previousShotId;
      found.shot.continuationTakeId = continuation.previousTakeId;
      found.shot.generationOptions = {
        ...(found.shot.generationOptions ?? { storyboardEnabled: true, shotImageEnabled: false, blockingEnabled: false, useStoryboardReference: true, useShotImageReference: true, useBlockingReference: true }),
        continueFromPreviousShot: true,
      };
    }
    return;
  }
  const job = findJob(document, item) ?? invalid("媒体 GenerationJob 不存在", 404, "BATCH_MEDIA_JOB_MISSING");
  job.taskId = taskId;
  job.status = "generating";
  job.executionStatus = "generating";
  job.updatedAt = now;
  delete job.error;
}

function updateProductionFailure(document: ProductionDocument, item: BatchItem, status: BatchItem["executionStatus"], error: string) {
  const now = Date.now();
  if (item.dispatchKind === "shotTake") {
    const found = findTake(document, item);
    if (!found) return;
    found.take.status = status;
    found.take.executionStatus = status;
    found.take.error = error.slice(0, 4000);
    found.take.completedAt = status === "interrupted" ? undefined : now;
    found.take.updatedAt = now;
    return;
  }
  const job = findJob(document, item);
  if (!job) return;
  job.status = status;
  job.executionStatus = status;
  job.error = error.slice(0, 4000);
  job.updatedAt = now;
}

function buildExecutionRequest(cwd: string, batch: BatchRecord, item: BatchItem): Promise<ExecutionSpec> {
  return (async () => {
    const snapshot = mediaBatchSnapshotSchema.parse(item.inputSnapshot);
    const document = await loadProduction(cwd);
    const target = findSnapshotTarget(document, snapshot);
    if (!target) invalid("媒体生成目标不存在", 409, "BATCH_MEDIA_TARGET_NOT_FOUND");
    if (item.targetRevision !== undefined && target.revision !== item.targetRevision) invalid("媒体生成目标 revision 已变化", 409, "BATCH_MEDIA_TARGET_CHANGED");
    if (snapshot.targetHash && currentTargetHash(document, snapshot) !== snapshot.targetHash) invalid("媒体生成目标内容已变化", 409, "BATCH_MEDIA_TARGET_CHANGED");
    if (!snapshot.prepared) invalid("媒体生成输入快照不完整", 409, "BATCH_MEDIA_SNAPSHOT_INVALID");
    const mediaType = snapshot.prepared.mediaType;
    let request = structuredClone(snapshot.prepared.request) as unknown as MediaGenerationRequest;
    let continuation: ContinuationView | undefined;
    const input = snapshotInput(snapshot);
    if (input.continueFromPreviousShot) {
      if (item.dependsOn.length) {
        const previousItem = item.dependsOn.flatMap(id => batch.items.filter(entry => entry.itemId === id))[0];
        const asset = previousItem?.outputAssetId ? document.assets.find(entry => entry.id === previousItem.outputAssetId) : undefined;
        if (!previousItem || !asset || asset.type !== "video") invalid("连续性依赖项缺少可用视频输出", 409, "BATCH_CONTINUITY_PREVIOUS_OUTPUT_MISSING");
        const image = { path: asset.path, mimeType: asset.mimeType };
        request = { ...request, images: [...(request.images ?? []), image], firstFrame: image };
      } else {
        continuation = await extractPreviousTailFrame(cwd, document, snapshot.targetId);
        const image = { path: continuation.asset.path, mimeType: continuation.asset.mimeType };
        request = { ...request, images: [...(request.images ?? []), image], firstFrame: image };
      }
    }
    return { snapshot, request, mediaType, continuation };
  })();
}

function currentAttempt(item: BatchItem) {
  return item.attempts.find(attempt => attempt.attemptId === item.currentAttemptId) ?? item.attempts.at(-1);
}

function attemptForStart(item: BatchItem, workerId: string, leaseExpiresAt: number, now: number): AttemptPlan {
  const existing = currentAttempt(item);
  if (existing?.state === "queued") {
    const executionTaskId = existing.executionTaskId ?? item.mediaTaskId ?? item.itemId;
    return {
      isNew: false,
      executionTaskId,
      attempt: {
        ...existing,
        executionTaskId,
        walletRequestId: existing.walletRequestId ?? executionTaskId,
        state: "generating" as const,
        submissionState: "submitting" as const,
        chargeStatus: "none" as const,
        costRequired: true,
        leaseOwner: workerId,
        leaseExpiresAt,
        startedAt: existing.startedAt ?? now,
        updatedAt: now,
      },
    };
  }
  const executionTaskId = item.attempts.length === 0 ? item.mediaTaskId ?? item.itemId : randomUUID();
  return {
    isNew: true,
    executionTaskId,
    attempt: {
      attemptId: randomUUID(),
      attemptNo: item.attempts.length + 1,
      executionTaskId,
      walletRequestId: executionTaskId,
      state: "generating" as const,
      submissionState: "submitting" as const,
      chargeStatus: "none" as const,
      costRequired: true,
      leaseOwner: workerId,
      leaseExpiresAt,
      startedAt: now,
      createdAt: now,
      updatedAt: now,
    } satisfies BatchItemAttempt,
  };
}

async function updateClaimedItem(scope: BatchScope, batchId: string, itemId: string, workerId: string, patchFactory: (item: BatchItem, batch: BatchRecord) => Parameters<typeof batchStore.updateItem>[4], now = Date.now()) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const batch = await batchStore.get(scope, batchId);
    const item = batch.items.find(entry => entry.itemId === itemId) ?? invalid("BatchItem 不存在", 404, "BATCH_ITEM_NOT_FOUND");
    if (item.executionStatus !== "generating" || item.leaseOwner !== workerId) invalid("BatchItem 租约归属已变化", 409, "BATCH_LEASE_MISMATCH");
    const patch = patchFactory(item, batch);
    try { return await batchStore.updateItem(scope, batchId, itemId, batch.revision, patch, { leaseOwner: workerId }, now); }
    catch (cause) {
      if (!retryable(cause) || attempt === 7) throw cause;
      await sleep(25 * (attempt + 1));
    }
  }
  throw new Error("Batch 更新重试次数已耗尽");
}

function mergeAttempt(attempt: BatchItemAttempt, updates: Partial<BatchItemAttempt>, now = Date.now()): BatchItemAttempt {
  return { ...attempt, ...updates, updatedAt: now };
}

function terminalStatusFromTask(snapshot: MediaTaskSnapshot): BatchItem["executionStatus"] {
  if (snapshot.state === "succeeded") return snapshot.result?.data?.length ? "completed" : "failed";
  if (snapshot.state === "cancelled") return "cancelled";
  if (snapshot.state === "timeout") return "timeout";
  if (snapshot.state === "interrupted") return "interrupted";
  if (snapshot.state === "failed" && snapshot.submissionState === "unknown") return "interrupted";
  return "failed";
}

async function updateBatchAttempt(scope: BatchScope, batchId: string, itemId: string, workerId: string, attemptId: string, updates: Partial<BatchItemAttempt>, targetStatus: BatchItem["executionStatus"], extra: Partial<Parameters<typeof batchStore.updateItem>[4]> = {}) {
  return updateClaimedItem(scope, batchId, itemId, workerId, item => {
    const base = item.attempts.find(attempt => attempt.attemptId === attemptId) ?? currentAttempt(item) ?? invalid("当前 Attempt 不存在", 409, "BATCH_ATTEMPT_MISSING");
    const attempt = mergeAttempt(base, updates);
    return {
      executionStatus: targetStatus,
      attempt,
      ...(targetStatus === "completed" ? { error: null, recoveryState: "none" as const } : {}),
      ...extra,
    };
  });
}

async function markClaimedFailure(scope: BatchScope, batchId: string, itemId: string, workerId: string, current: BatchItem, status: BatchItem["executionStatus"], error: string, attemptUpdates: Partial<BatchItemAttempt> = {}, recoveryState?: BatchItem["recoveryState"]) {
  await mutateProductionWithRetry(scope.cwd, "batch:generation:failed", document => updateProductionFailure(document, current, status, error));
  const latestBatch = await batchStore.get(scope, batchId).catch(() => undefined);
  const latestItem = latestBatch?.items.find(entry => entry.itemId === itemId) ?? current;
  const attempt = currentAttempt(latestItem);
  return updateClaimedItem(scope, batchId, itemId, workerId, item => {
    const base = item.attempts.find(entry => entry.attemptId === attempt?.attemptId) ?? currentAttempt(item);
    const patch: Parameters<typeof batchStore.updateItem>[4] = {
      executionStatus: status,
      error,
      ...(recoveryState ? { recoveryState } : {}),
    };
    if (base) patch.attempt = mergeAttempt(base, { ...attemptUpdates, state: status, error, ...(status === "interrupted" ? {} : { completedAt: attemptUpdates.completedAt ?? Date.now() }) });
    return patch;
  });
}

async function finishTask(scope: BatchScope, batch: BatchRecord, item: BatchItem, workerId: string, attemptPlan: AttemptPlan, taskSnapshot: MediaTaskSnapshot, owner: AuthIdentity | null) {
  const status = terminalStatusFromTask(taskSnapshot);
  const taskMessage = taskSnapshot.result?.message ?? (status === "completed" ? "生成完成" : status === "cancelled" ? "生成已取消" : "媒体生成失败");
  if (status === "completed") {
    try {
      await syncProductionWithRetry(scope.cwd, owner);
      const document = await loadProduction(scope.cwd);
      const outputAssetId = item.dispatchKind === "shotTake" ? findTake(document, item)?.take.outputAssetId : findJob(document, item)?.assetId;
      if (!outputAssetId) throw Object.assign(new Error("生成完成但 Production 输出未登记"), { code: "BATCH_MEDIA_OUTPUT_MISSING" });
      const charge = await readChargeView(scope.cwd, attemptPlan.executionTaskId);
      const chargeFields = chargeAttemptFields(charge);
      await updateBatchAttempt(scope, batch.batchId, item.itemId, workerId, attemptPlan.attempt.attemptId, {
        state: "completed", submissionState: batchSubmissionState(taskSnapshot.submissionState) ?? "submitted", outputAssetId,
        ...chargeFields, completedAt: Date.now(),
      }, "completed", { outputAssetId, ...chargeFields });
      return;
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      await markClaimedFailure(scope, batch.batchId, item.itemId, workerId, item, "failed", message);
      return;
    }
  }
  const recoveryState = status === "interrupted" ? "unknownSubmission" : undefined;
  const submissionState = batchSubmissionState(taskSnapshot.submissionState);
  const unsubmittedFailure = taskSnapshot.state === "failed" && (!submissionState || submissionState === "submitting");
  const charge = await readChargeView(scope.cwd, attemptPlan.executionTaskId).catch(() => undefined);
  try {
    await markClaimedFailure(scope, batch.batchId, item.itemId, workerId, item, status, taskMessage, {
      ...(unsubmittedFailure ? { submissionState: undefined } : submissionState ? { submissionState } : {}),
      ...(charge ? chargeAttemptFields(charge) : {}),
      state: status,
      error: taskMessage,
      ...(status === "interrupted" ? {} : { completedAt: Date.now() }),
    }, recoveryState);
  } catch { /* 租约恢复会重新核对任务状态。 */ }
}

async function runClaimedItem(scope: BatchScope, claim: BatchClaim, workerId: string) {
  if (!claim.item) return;
  const batch = claim.batch;
  const item = claim.item;
  if (batch.cancelRequested) {
    await markClaimedFailure(scope, batch.batchId, item.itemId, workerId, item, "cancelled", "任务已取消");
    return;
  }
  const owner = batchOwner(batch);
  let spec: ExecutionSpec;
  try { spec = await buildExecutionRequest(scope.cwd, batch, item); }
  catch (cause) {
    const error = cause instanceof Error ? cause.message : String(cause);
    await markClaimedFailure(scope, batch.batchId, item.itemId, workerId, item, "failed", error, {}, "none");
    return;
  }
  const now = Date.now();
  const attemptPlan = attemptForStart(item, workerId, claim.lease?.expiresAt ?? now + leaseDurationMs, now);
  try {
    await mutateProductionWithRetry(scope.cwd, "batch:generation:starting", document => updateProductionGenerating(document, item, attemptPlan.executionTaskId, spec.continuation));
  } catch (cause) {
    const error = cause instanceof Error ? cause.message : String(cause);
    await markClaimedFailure(scope, batch.batchId, item.itemId, workerId, item, "failed", error);
    return;
  }
  let batchAfterStart: BatchRecord;
  try {
    batchAfterStart = await updateClaimedItem(scope, batch.batchId, item.itemId, workerId, current => ({
      executionStatus: "generating",
      attempt: attemptPlan.isNew
        ? attemptPlan.attempt
        : mergeAttempt(current.attempts.find(entry => entry.attemptId === attemptPlan.attempt.attemptId) ?? currentAttempt(current)!, attemptPlan.attempt),
      recoveryState: "none",
      error: null,
    }));
  } catch (cause) {
    throw cause;
  }
  if (batchAfterStart.cancelRequested) {
    await markClaimedFailure(scope, batch.batchId, item.itemId, workerId, item, "cancelled", "任务已取消");
    return;
  }
  const production = await loadProduction(scope.cwd);
  const targetShot = spec.snapshot.targetType === "shot" ? allShots(production).find(shot => shot.id === spec.snapshot.targetId) : undefined;
  const targetEpisode = targetShot ? production.episodes.find(episode => episode.scenes.some(scene => scene.shots.some(shot => shot.id === targetShot.id))) : undefined;
  const projectBudget = {
    operationId: attemptPlan.attempt.attemptId,
    operationType: "mediaTask" as const,
    batchId: batch.batchId,
    batchItemId: item.itemId,
    attemptId: attemptPlan.attempt.attemptId,
    provider: spec.request.providerId,
    model: spec.request.modelId,
    ...(targetEpisode ? { episodeId: targetEpisode.id } : {}),
    ...(targetShot ? { shotId: targetShot.id } : {}),
    ...(item.dispatchKind === "generationJob" ? { generationJobId: item.itemId } : {}),
  };
  const heartbeat = setInterval(() => {
    void (async () => {
      try {
        const current = await batchStore.get(scope, batch.batchId);
        await batchStore.renewLease(scope, batch.batchId, item.itemId, workerId, current.revision, Date.now() + leaseDurationMs);
      } catch { /* 下次心跳或租约恢复会处理。 */ }
    })();
  }, heartbeatIntervalMs);
  heartbeat.unref();
  let taskSnapshot: MediaTaskSnapshot;
  try {
    const started = await startMediaTask(scope.cwd, attemptPlan.executionTaskId, spec.mediaType, spec.request, { nodeId: item.itemId, canvasPath: ".solodrama/production.json", projectBudget }, owner) as MediaTaskSnapshot;
    await updateBatchAttempt(scope, batch.batchId, item.itemId, workerId, attemptPlan.attempt.attemptId, { submissionState: batchSubmissionState(started.submissionState) ?? "submitted" }, "generating");
    taskSnapshot = await waitForTask(scope.cwd, attemptPlan.executionTaskId, owner);
  } catch (cause) {
    clearInterval(heartbeat);
    const value = cause as { status?: number; notSubmitted?: boolean; code?: string; message?: string } | null;
    const message = cause instanceof Error ? cause.message : String(cause);
    const budgetFailure = typeof value?.code === "string" && value.code.startsWith("PROJECT_BUDGET_");
    const uncertain = !budgetFailure && value?.notSubmitted !== true && ![400, 401, 403, 404, 409].includes(value?.status ?? 0);
    const charge = await readChargeView(scope.cwd, attemptPlan.executionTaskId).catch(() => undefined);
    await markClaimedFailure(scope, batch.batchId, item.itemId, workerId, item, uncertain ? "interrupted" : "failed", message, {
      ...(uncertain ? { submissionState: "unknown" as const } : { submissionState: undefined }),
      ...(charge ? chargeAttemptFields(charge) : {}),
    }, uncertain ? "unknownSubmission" : "none");
    return;
  } finally {
    clearInterval(heartbeat);
  }
  await finishTask(scope, batch, item, workerId, attemptPlan, taskSnapshot, owner);
}

async function runResumedItem(scope: BatchScope, claim: BatchClaim, workerId: string) {
  if (!claim.item) return;
  const batch = claim.batch;
  const item = claim.item;
  const existing = currentAttempt(item);
  if (!existing?.executionTaskId) {
    await markClaimedFailure(scope, batch.batchId, item.itemId, workerId, item, "failed", "恢复项缺少原媒体任务 ID");
    return;
  }
  const executionTaskId = existing.executionTaskId;
  const owner = batchOwner(batch);
  const attemptPlan: AttemptPlan = { isNew: false, executionTaskId, attempt: { ...existing, executionTaskId } };
  try { await mutateProductionWithRetry(scope.cwd, "batch:generation:resuming", document => updateProductionGenerating(document, item, executionTaskId)); }
  catch (cause) {
    await markClaimedFailure(scope, batch.batchId, item.itemId, workerId, item, "failed", cause instanceof Error ? cause.message : String(cause));
    return;
  }
  const heartbeat = setInterval(() => {
    void (async () => {
      try { const current = await batchStore.get(scope, batch.batchId); await batchStore.renewLease(scope, batch.batchId, item.itemId, workerId, current.revision, Date.now() + leaseDurationMs); }
      catch { /* 下次心跳或租约恢复会处理。 */ }
    })();
  }, heartbeatIntervalMs);
  heartbeat.unref();
  try {
    const taskSnapshot = await waitForTask(scope.cwd, executionTaskId, owner);
    await finishTask(scope, batch, item, workerId, attemptPlan, taskSnapshot, owner);
  } catch (cause) {
    const charge = await readChargeView(scope.cwd, executionTaskId).catch(() => undefined);
    await markClaimedFailure(scope, batch.batchId, item.itemId, workerId, item, "interrupted", cause instanceof Error ? cause.message : String(cause), {
      submissionState: "unknown",
      ...(charge ? chargeAttemptFields(charge) : {}),
    }, "unknownSubmission");
  } finally { clearInterval(heartbeat); }
}

async function claimResumeItems(scope: BatchScope, batch: BatchRecord, workerId: string, limit: number) {
  const claims: Array<{ claim: BatchClaim; resume: boolean }> = [];
  for (const item of batch.items) {
    if (claims.length >= limit) break;
    if (item.executionStatus !== "interrupted" || item.recoveryState !== "resumeTask") continue;
    try {
      const claim = await batchStore.claimRecovered(scope, batch.batchId, item.itemId, workerId, leaseDurationMs);
      if (claim.item) claims.push({ claim, resume: true });
    } catch { /* 另一 Worker 可能已领取该恢复项。 */ }
  }
  return claims;
}

async function claimNormalItems(scope: BatchScope, batch: BatchRecord, workerId: string, limit: number) {
  const claims: Array<{ claim: BatchClaim; resume: boolean }> = [];
  let current = batch;
  while (claims.length < limit && current.scheduleStatus === "running" && !current.cancelRequested) {
    const claim = await batchStore.claimNext(scope, current.batchId, workerId, leaseDurationMs);
    if (!claim.item) break;
    claims.push({ claim, resume: false });
    current = claim.batch;
  }
  return claims;
}

export async function runBatchWorkerOnce(scope: BatchScope) {
  let rounds = 0;
  while (rounds < 1000) {
    rounds += 1;
    let claimed = 0;
    await batchStore.recover(scope, { orphanAfterMs: 0 }).catch(() => undefined);
    const { batches } = await batchStore.list(scope, { limit: 500 });
    const running = batches.filter(batch => batch.scheduleStatus === "running" && !batch.cancelRequested && batch.items.some(item => item.executionStatus === "queued" || item.executionStatus === "generating" || (item.executionStatus === "interrupted" && item.recoveryState === "resumeTask")));
    for (const batch of running) {
      const limit = Math.min(batch.concurrency, maxWorkerConcurrency);
      const workerId = `batch-worker-${randomUUID()}`;
      const work = [...await claimResumeItems(scope, batch, workerId, limit)];
      const more = await claimNormalItems(scope, batch, workerId, Math.max(0, limit - work.length));
      work.push(...more);
      if (!work.length) continue;
      claimed += work.length;
      await Promise.allSettled(work.map(({ claim, resume }) => resume ? runResumedItem(scope, claim, workerId) : runClaimedItem(scope, claim, workerId)));
    }
    if (!claimed) break;
  }
}

export function wakeBatchWorker(scope: BatchScope) {
  const key = `${scope.workspaceKey}:${scope.projectId}:${scope.tenantId ?? ""}`;
  const running = workerRuns.get(key);
  if (running) return running;
  const task = runBatchWorkerOnce(scope).catch(error => { console.error("Batch Worker 执行失败", error); }).finally(() => workerRuns.delete(key));
  workerRuns.set(key, task);
  return task;
}
