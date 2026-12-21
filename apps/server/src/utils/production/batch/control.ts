import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { BatchItem, BatchRecord, ProductionDocument } from "@solodrama/production";
import { cancel as cancelMediaTask } from "@/utils/media/tasks";
import { loadProduction, mutateProduction } from "../store";
import { batchStore, type BatchActor, type BatchRequeueAttempt } from "./store";
import { batchOwner, wakeBatchWorker } from "./worker";

const cancelBatchInputSchema = z.object({
  batchId: z.uuid(),
  expectedBatchRevision: z.number().int().nonnegative(),
  itemIds: z.array(z.uuid()).min(1).max(500).optional(),
});

const retryBatchInputSchema = z.object({
  batchId: z.uuid(),
  expectedBatchRevision: z.number().int().nonnegative(),
  itemIds: z.array(z.uuid()).min(1).max(500).optional(),
  requestId: z.string().trim().min(1).max(128),
});

export type BatchCancelInput = z.infer<typeof cancelBatchInputSchema>;
export type BatchRetryInput = z.infer<typeof retryBatchInputSchema>;

export type BatchControlResult = {
  batch: BatchRecord;
  errors: string[];
};

function invalid(message: string, status = 400, code?: string): never {
  throw Object.assign(new Error(message), { status, ...(code ? { code } : {}) });
}

function currentAttempt(item: BatchItem) {
  return item.attempts.find(attempt => attempt.attemptId === item.currentAttemptId) ?? item.attempts.at(-1);
}

function findTake(document: ProductionDocument, item: BatchItem) {
  const takeId = item.takeId ?? item.itemId;
  return document.episodes.flatMap(episode => episode.scenes.flatMap(scene => scene.shots.flatMap(shot => shot.takes.filter(take => take.id === takeId).map(take => ({ shot, take })))))[0];
}

function findJob(document: ProductionDocument, item: BatchItem) {
  const jobId = item.generationJobId ?? item.itemId;
  return document.generationJobs.find(job => job.id === jobId);
}

function checkRevision(batch: BatchRecord, expected: number) {
  if (batch.revision !== expected) invalid("Batch 已被更新，请重新加载后重试", 409, "BATCH_REVISION_CONFLICT");
}

export async function cancelBatchExecution(cwd: string, rawInput: BatchCancelInput, actor?: BatchActor | null): Promise<BatchControlResult> {
  const input = cancelBatchInputSchema.parse(rawInput);
  const scope = await batchStore.resolveScope(cwd, actor);
  const current = await batchStore.get(scope, input.batchId);
  checkRevision(current, input.expectedBatchRevision);
  const selected = input.itemIds ? new Set(input.itemIds) : undefined;
  if (selected) for (const itemId of selected) if (!current.items.some(item => item.itemId === itemId)) invalid("BatchItem 不存在", 404, "BATCH_ITEM_NOT_FOUND");
  const targetGenerating = current.items.filter(item => item.executionStatus === "generating" && (!selected || selected.has(item.itemId)));
  await batchStore.cancelItems(scope, input.batchId, input.expectedBatchRevision, input.itemIds);
  const errors: string[] = [];
  const owner = batchOwner(current);
  for (const target of targetGenerating) {
    try {
      const attempt = currentAttempt(target);
      if (attempt?.executionTaskId) await cancelMediaTask(cwd, [attempt.executionTaskId], owner);
      const latest = await batchStore.get(scope, input.batchId);
      const item = latest.items.find(entry => entry.itemId === target.itemId);
      if (!item || item.executionStatus !== "generating") continue;
      const latestAttempt = currentAttempt(item);
      const patch: Parameters<typeof batchStore.updateItem>[4] = {
        executionStatus: "cancelled",
        error: "任务已取消",
        recoveryState: "none",
        ...(latestAttempt ? { attempt: { ...latestAttempt, state: "cancelled", error: "任务已取消", updatedAt: Date.now(), completedAt: Date.now() } } : {}),
      };
      await batchStore.updateItem(scope, input.batchId, target.itemId, latest.revision, patch, { internal: true }, Date.now());
    } catch (cause) {
      errors.push(`${target.itemId}: ${cause instanceof Error ? cause.message : String(cause)}`);
    }
  }
  return { batch: await batchStore.get(scope, input.batchId), errors };
}

function retryProductionRecords(document: ProductionDocument, items: BatchItem[], taskIds: Map<string, string>) {
  const now = Date.now();
  for (const item of items) {
    if (item.dispatchKind === "shotTake") {
      const found = findTake(document, item) ?? invalid("镜头 Take 不存在", 404, "BATCH_MEDIA_TAKE_MISSING");
      found.take.taskId = taskIds.get(item.itemId)!;
      found.take.status = "queued";
      found.take.executionStatus = "queued";
      delete found.take.error;
      delete found.take.completedAt;
      found.take.updatedAt = now;
      continue;
    }
    const job = findJob(document, item) ?? invalid("媒体 GenerationJob 不存在", 404, "BATCH_MEDIA_JOB_MISSING");
    job.taskId = taskIds.get(item.itemId)!;
    job.status = "queued";
    job.executionStatus = "queued";
    delete job.error;
    job.updatedAt = now;
  }
}

export async function retryBatchExecution(cwd: string, rawInput: BatchRetryInput, actor?: BatchActor | null): Promise<BatchControlResult> {
  const input = retryBatchInputSchema.parse(rawInput);
  const scope = await batchStore.resolveScope(cwd, actor);
  const current = await batchStore.get(scope, input.batchId);
  checkRevision(current, input.expectedBatchRevision);
  if (current.operationType !== "mediaGeneration") invalid("只有媒体生成批次可以重试", 409, "BATCH_MEDIA_REQUIRED");
  if (current.cancelRequested) invalid("已请求取消的批次不能重试", 409, "BATCH_CANCEL_REQUESTED");
  const selected = input.itemIds ? new Set(input.itemIds) : undefined;
  if (selected) for (const itemId of selected) if (!current.items.some(item => item.itemId === itemId)) invalid("BatchItem 不存在", 404, "BATCH_ITEM_NOT_FOUND");
  const targets = current.items.filter(item => selected ? selected.has(item.itemId) : item.executionStatus === "failed" || item.executionStatus === "timeout");
  if (!targets.length) invalid("当前批次没有可重试的失败或超时子项", 409, "BATCH_RETRY_NONE");
  for (const item of targets) {
    if (item.executionStatus !== "failed" && item.executionStatus !== "timeout") invalid("只有失败或超时的媒体子项可以重试", 409, "BATCH_RETRY_STATUS_INVALID");
    const attempt = currentAttempt(item);
    if (attempt?.submissionState === "unknown" || attempt?.submissionState === "submitting") invalid("供应商提交状态尚未确认，不能直接重试", 409, "BATCH_SUBMISSION_UNKNOWN");
  }
  const now = Date.now();
  const taskIds = new Map<string, string>();
  const attempts: BatchRequeueAttempt[] = targets.map(item => {
    const executionTaskId = randomUUID();
    taskIds.set(item.itemId, executionTaskId);
    const attempt = {
      attemptId: randomUUID(),
      attemptNo: item.attempts.length + 1,
      executionTaskId,
      walletRequestId: executionTaskId,
      state: "queued" as const,
      chargeStatus: "none" as const,
      costRequired: true,
      createdAt: now,
      updatedAt: now,
    };
    return { itemId: item.itemId, attempt };
  });
  const document = await loadProduction(cwd);
  await mutateProduction(cwd, document.revision, "batch:generation:retry", latest => retryProductionRecords(latest, targets, taskIds));
  const requeued = await batchStore.requeueGeneration(scope, input.batchId, input.expectedBatchRevision, attempts, now);
  void wakeBatchWorker(scope);
  return { batch: requeued, errors: [] };
}
