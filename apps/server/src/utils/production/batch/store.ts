import { createHash, randomUUID } from "node:crypto";
import type { Dirent } from "node:fs";
import { lstat, mkdir, readFile, readdir, realpath } from "@solodrama/file";
import { z } from "zod";
import {
  applyDerivedBatchSummary,
  batchJobDraftItemSchema,
  batchMoneySchema,
  batchOperationTypeSchema,
  batchRecordSchema,
  batchScheduleStatusSchema,
  hasPendingBatchRecovery,
  maxBatchConcurrency,
  maxBatchInputSnapshotBytes,
  maxBatchItems,
  type BatchExecutionStatus,
  type BatchItem,
  type BatchItemAttempt,
  type BatchJobDraftItem,
  type BatchRecord,
  type BatchRecoveryState,
} from "@solodrama/production";
import { lockWorkspaceFiles, resolveWorkspacePath, writeWorkspaceFile } from "@/utils/workspace/files";
import { productionPath, readProduction } from "../store";
import {
  batchInputSnapshotBytes,
  computeBatchIdempotencyKey,
  computeBatchInputSnapshotHash,
  computeBatchPlanHash,
  patchBatchItem,
  propagateFailedDependencies,
  recoverExpiredLeases,
  validateDependencyIndexes,
  type BatchItemPatch,
  type BatchLeaseRecovery,
  type BatchPatchOptions,
  type BatchPlanFingerprintItem,
} from "./state";

export const batchStoreFolder = ".solodrama/batch";
export const batchJobsFolder = ".solodrama/batch/jobs";
export const batchLocksFolder = ".solodrama/batch/locks";
// ACT: MVP 以每批次单文件保证原子提交，requestId 通过扫描 Batch 文件校验；不维护跨文件索引。
export const maxBatchRecordBytes = 32 * 1024 * 1024;
// ACT: 单项目最多扫描 5000 个批次文件；超过时显式报告截断，不静默忽略或删除旧批次。
export const maxBatchScanFiles = 5000;

export type BatchActor = {
  id: string;
  role: "user" | "admin" | "system";
  tenantId?: string | null;
};

export type BatchScope = {
  cwd: string;
  projectId: string;
  tenantId: string | null;
  workspaceKey: string;
  actorId: string;
  actorRole: "user" | "admin" | "system";
};

export type BatchCreateInput = {
  requestId: string;
  operationType: "write" | "mediaGeneration";
  operationKind: string;
  concurrency: number;
  items: BatchJobDraftItem[];
  costLimit?: { currency: "CNY" | "USD"; amount: string };
};

export type BatchCreateResult = { batch: BatchRecord; reused: boolean };

export type BatchListResult = {
  batches: BatchRecord[];
  total: number;
  skippedFiles: string[];
  truncated: boolean;
};

export type BatchClaim = {
  batch: BatchRecord;
  item?: BatchItem;
  lease?: { owner: string; expiresAt: number };
};

export type BatchGenerationLink = {
  itemId: string;
  takeId?: string;
  generationJobId?: string;
  mediaTaskId?: string;
};

export type BatchRequeueAttempt = {
  itemId: string;
  attempt: BatchItemAttempt;
};

export type BatchRecoveryReport = {
  scanned: number;
  skippedFiles: string[];
  preparingBatches: string[];
  recoveredItems: BatchLeaseRecovery[];
  conflicts: string[];
};

export type BatchStoreRecoveryOptions = {
  now?: number;
  orphanAfterMs?: number;
};

export type BatchWorkerPersistence = {
  claimNext(scope: BatchScope, batchId: string, workerId: string, leaseDurationMs: number, now?: number): Promise<BatchClaim>;
  claimRecovered(scope: BatchScope, batchId: string, itemId: string, workerId: string, leaseDurationMs: number, now?: number): Promise<BatchClaim>;
  renewLease(scope: BatchScope, batchId: string, itemId: string, workerId: string, expectedRevision: number, leaseExpiresAt: number, now?: number): Promise<BatchRecord>;
  updateItem(scope: BatchScope, batchId: string, itemId: string, expectedRevision: number, patch: BatchItemPatch, options?: BatchPatchOptions, now?: number): Promise<BatchRecord>;
  recover(scope: BatchScope, options?: BatchStoreRecoveryOptions): Promise<BatchRecoveryReport>;
};

type StorePaths = { root: string; jobsDirectory: string; locksDirectory: string };

const createBatchInputSchema = z.strictObject({
  requestId: z.string().trim().min(1).max(128),
  operationType: batchOperationTypeSchema,
  operationKind: z.string().trim().min(1).max(80),
  concurrency: z.number().int().min(1).max(maxBatchConcurrency),
  items: z.array(batchJobDraftItemSchema).min(1).max(maxBatchItems),
  costLimit: batchMoneySchema.optional(),
});

function invalid(message: string, status = 400, code?: string): never {
  throw Object.assign(new Error(message), { status, ...(code ? { code } : {}) });
}

function normalizeWorkerId(workerId: string) {
  const normalized = workerId.trim();
  if (!normalized || normalized.length > 128) invalid("Worker ID 无效", 400, "BATCH_WORKER_INVALID");
  return normalized;
}

function assertBatchId(batchId: string) {
  if (!z.uuid().safeParse(batchId).success) invalid("Batch ID 无效", 400, "BATCH_ID_INVALID");
}

function workspaceKeyFor(root: string) {
  const canonical = process.platform === "win32" ? root.toLowerCase() : root;
  return createHash("sha256").update(canonical).digest("hex");
}

export async function resolveBatchScope(cwd: string, actor?: BatchActor | null): Promise<BatchScope> {
  const root = await realpath(cwd);
  const production = await resolveWorkspacePath(root, productionPath, true);
  const info = await lstat(production.path).catch((cause: NodeJS.ErrnoException) => { if (cause.code === "ENOENT") return null; throw cause; });
  if (!info?.isFile() || info.isSymbolicLink()) invalid("Production 数据尚未初始化，无法创建 Batch", 409, "BATCH_PROJECT_NOT_READY");
  const document = await readProduction(root);
  if (!document) invalid("Production 数据不存在或无效，无法访问 Batch", 409, "BATCH_PROJECT_NOT_READY");
  const normalizedActor = actor ?? { id: "system", role: "system" as const };
  const actorId = normalizedActor.id.trim();
  const tenantId = normalizedActor.tenantId?.trim() || null;
  if (!actorId || actorId.length > 128) invalid("Batch 操作人无效", 403, "BATCH_ACTOR_INVALID");
  if (tenantId && tenantId.length > 128) invalid("Batch 租户归属无效", 403, "BATCH_ACTOR_INVALID");
  if (!["user", "admin", "system"].includes(normalizedActor.role)) invalid("Batch 操作人角色无效", 403, "BATCH_ACTOR_INVALID");
  return {
    cwd: root,
    projectId: document.id,
    tenantId,
    workspaceKey: workspaceKeyFor(root),
    actorId,
    actorRole: normalizedActor.role,
  };
}

async function verifyBatchProject(scope: BatchScope) {
  const root = await realpath(scope.cwd);
  if (workspaceKeyFor(root) !== scope.workspaceKey) invalid("Batch 工作区身份已变化", 403, "BATCH_SCOPE_MISMATCH");
  const production = await resolveWorkspacePath(root, productionPath, true);
  const info = await lstat(production.path).catch((cause: NodeJS.ErrnoException) => { if (cause.code === "ENOENT") return null; throw cause; });
  if (!info?.isFile() || info.isSymbolicLink()) invalid("Production 数据不存在或无效，无法访问 Batch", 409, "BATCH_PROJECT_NOT_READY");
  const document = await readProduction(root);
  if (!document) invalid("Production 数据不存在或无效，无法访问 Batch", 409, "BATCH_PROJECT_NOT_READY");
  if (document.id !== scope.projectId) invalid("Batch 不属于当前项目", 403, "BATCH_SCOPE_MISMATCH");
}
function assertRecordScope(scope: BatchScope, record: BatchRecord) {
  if (record.workspaceKey !== scope.workspaceKey || record.projectId !== scope.projectId || record.tenantId !== scope.tenantId) {
    invalid("Batch 不属于当前项目或租户", 403, "BATCH_SCOPE_MISMATCH");
  }
}

function jobRelativePath(batchId: string) {
  assertBatchId(batchId);
  return `${batchJobsFolder}/${batchId}.json`;
}

async function storePaths(scope: BatchScope, createDirectories = true): Promise<StorePaths> {
  const root = await realpath(scope.cwd);
  if (workspaceKeyFor(root) !== scope.workspaceKey) invalid("Batch 工作区身份已变化", 403, "BATCH_SCOPE_MISMATCH");
  const store = await resolveWorkspacePath(root, batchStoreFolder, true);
  const jobs = await resolveWorkspacePath(root, batchJobsFolder, true);
  const locks = await resolveWorkspacePath(root, batchLocksFolder, true);
  if (createDirectories) {
    await mkdir(store.path, { recursive: true, mode: 0o700 });
    await mkdir(jobs.path, { recursive: true, mode: 0o700 });
    await mkdir(locks.path, { recursive: true, mode: 0o700 });
  }
  return { root, jobsDirectory: jobs.path, locksDirectory: locks.path };
}

async function lockPath(scope: BatchScope, name: string) {
  const paths = await storePaths(scope, true);
  const resolved = await resolveWorkspacePath(paths.root, `${batchLocksFolder}/${name}.lock`, true);
  return { paths, resolved: resolved.path };
}

async function acquireBatchLock(path: string, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (true) {
    try { return lockWorkspaceFiles([path]); }
    catch (cause) {
      if ((cause as NodeJS.ErrnoException).code !== "EBUSY" || Date.now() >= deadline) throw cause;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  }
}

async function readBatchFile(scope: BatchScope, batchId: string): Promise<BatchRecord | undefined> {
  const paths = await storePaths(scope, false);
  const resolved = await resolveWorkspacePath(paths.root, jobRelativePath(batchId), true);
  const info = await lstat(resolved.path).catch((cause: NodeJS.ErrnoException) => {
    if (cause.code === "ENOENT") return null;
    throw cause;
  });
  if (!info) return undefined;
  if (!info.isFile() || info.isSymbolicLink() || info.size > maxBatchRecordBytes) invalid("Batch 文件无效或超过大小上限", 503, "BATCH_STORE_INVALID");
  let value: unknown;
  try { value = JSON.parse(await readFile(resolved.path, "utf8")); }
  catch { invalid("Batch 文件损坏", 503, "BATCH_STORE_INVALID"); }
  const parsed = batchRecordSchema.safeParse(value);
  if (!parsed.success) invalid("Batch 文件结构无效", 503, "BATCH_STORE_INVALID");
  assertRecordScope(scope, parsed.data);
  return applyDerivedBatchSummary(parsed.data);
}

async function writeBatchFile(scope: BatchScope, record: BatchRecord, exclusive = false) {
  const paths = await storePaths(scope, true);
  const resolved = await resolveWorkspacePath(paths.root, jobRelativePath(record.batchId), true);
  const content = `${JSON.stringify(record, null, 2)}\n`;
  if (Buffer.byteLength(content, "utf8") > maxBatchRecordBytes) invalid("Batch 记录超过大小上限", 413, "BATCH_RECORD_TOO_LARGE");
  await writeWorkspaceFile(resolved.path, content, exclusive);
}

async function readJobFiles(scope: BatchScope): Promise<{ batches: BatchRecord[]; skippedFiles: string[]; truncated: boolean }> {
  const paths = await storePaths(scope, false);
  const entries = await readdir(paths.jobsDirectory, { withFileTypes: true }).catch((cause: NodeJS.ErrnoException) => {
    if (cause.code === "ENOENT") return [] as Dirent[];
    throw cause;
  });
  const batches: BatchRecord[] = [];
  const skippedFiles: string[] = [];
  let truncated = false;
  const files = entries.filter(entry => entry.isFile() && /^[0-9a-f-]{36}\.json$/i.test(entry.name)).sort((left, right) => left.name.localeCompare(right.name));
  if (files.length > maxBatchScanFiles) truncated = true;
  for (const entry of files.slice(0, maxBatchScanFiles)) {
    try {
      const batchId = entry.name.slice(0, -5);
      const record = await readBatchFile(scope, batchId);
      if (record) batches.push(record);
    } catch (cause) {
      if ((cause as { code?: unknown } | null)?.code === "BATCH_SCOPE_MISMATCH") continue;
      skippedFiles.push(entry.name);
    }
  }
  return { batches, skippedFiles, truncated };
}

function normalizeDraftItems(input: BatchCreateInput) {
  const normalized = input.items.map(item => {
    if (batchInputSnapshotBytes(item.inputSnapshot) > maxBatchInputSnapshotBytes) invalid("BatchItem inputSnapshot 超过大小上限", 413, "BATCH_INPUT_SNAPSHOT_TOO_LARGE");
    if (input.operationType === "write" && item.dispatchKind !== "write") invalid("写入批次不能使用媒体派发类型", 400, "BATCH_DISPATCH_KIND_INVALID");
    if (input.operationType === "mediaGeneration" && item.dispatchKind === "write") invalid("媒体批次必须指定派发类型", 400, "BATCH_DISPATCH_KIND_INVALID");
    return {
      ...item,
      costRequired: item.costRequired ?? (input.operationType === "mediaGeneration" || !!item.costEstimate),
      chargeStatus: item.chargeStatus === "none" && item.costEstimate ? "estimated" as const : item.chargeStatus,
    };
  });
  validateDependencyIndexes(normalized as BatchJobDraftItem[]);
  const clientIds = normalized.flatMap(item => item.clientItemId ? [item.clientItemId] : []);
  if (new Set(clientIds).size !== clientIds.length) invalid("BatchItem clientItemId 不能重复", 400, "BATCH_CLIENT_ITEM_DUPLICATE");
  const fingerprints: BatchPlanFingerprintItem[] = normalized.map(item => ({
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
    costRequired: item.costRequired,
  }));
  return { normalized, planHash: computeBatchPlanHash({ operationType: input.operationType, operationKind: input.operationKind, concurrency: input.concurrency, items: fingerprints }) };
}

export async function createBatch(scope: BatchScope, rawInput: BatchCreateInput): Promise<BatchCreateResult> {
  await verifyBatchProject(scope);
  const input = createBatchInputSchema.parse(rawInput) as BatchCreateInput;
  const { normalized, planHash } = normalizeDraftItems(input);
  const idempotencyKey = computeBatchIdempotencyKey(scope.projectId, scope.tenantId, input.requestId);
  // ACT: 同一幂等键使用独立锁串行化创建，避免两个 Worker 同时创建相同 requestId 的批次。
  const { resolved: idempotencyLock } = await lockPath(scope, idempotencyKey);
  const release = await acquireBatchLock(idempotencyLock);
  try {
    const existing = await readJobFiles(scope);
    if (existing.skippedFiles.length) invalid("项目 BatchStore 存在无法验证的记录，暂不能安全创建", 503, "BATCH_STORE_CORRUPT");
    if (existing.truncated) invalid("项目 Batch 数量超过扫描上限，暂不能安全创建", 503, "BATCH_SCAN_LIMIT");
    const sameKey = existing.batches.filter(record => record.idempotencyKey === idempotencyKey);
    if (sameKey.length > 1) invalid("发现重复的 Batch 幂等记录，请先恢复 BatchStore", 503, "BATCH_IDEMPOTENCY_CORRUPT");
    if (sameKey.length === 1) {
      const record = sameKey[0]!;
      assertRecordScope(scope, record);
      if (record.planHash !== planHash) invalid("相同 requestId 已用于不同计划", 409, "BATCH_IDEMPOTENCY_CONFLICT");
      return { batch: record, reused: true };
    }
    const now = Date.now();
    const batchId = randomUUID();
    const itemIds = normalized.map(() => randomUUID());
    const items: BatchItem[] = normalized.map((item, index) => {
      if (item.dependsOnIndexes.some(dep => dep >= normalized.length || dep === index)) invalid("BatchItem 依赖索引无效", 400, "BATCH_DEPENDENCY_INVALID");
      return {
        itemId: itemIds[index]!,
        batchId,
        ...(item.clientItemId ? { clientItemId: item.clientItemId } : {}),
        index,
        targetType: item.targetType,
        targetEntityId: item.targetEntityId,
        ...(item.targetRevision !== undefined ? { targetRevision: item.targetRevision } : {}),
        inputSnapshot: item.inputSnapshot,
        inputSnapshotHash: computeBatchInputSnapshotHash(item.inputSnapshot),
        executionStatus: "queued",
        dispatchKind: item.dispatchKind,
        ...(item.generationJobId ? { generationJobId: item.generationJobId } : {}),
        ...(item.takeId ? { takeId: item.takeId } : {}),
        ...(item.episodeVideoJobId ? { episodeVideoJobId: item.episodeVideoJobId } : {}),
        ...(item.mediaTaskId ? { mediaTaskId: item.mediaTaskId } : {}),
        retryCount: 0,
        recoveryState: "none",
        dependsOn: item.dependsOnIndexes.map(dep => itemIds[dep]!),
        attempts: [],
        ...(item.costEstimate ? { costEstimate: item.costEstimate } : {}),
        chargeStatus: item.chargeStatus,
        costRequired: item.costRequired,
        createdAt: now,
        updatedAt: now,
      };
    });
    const base = {
      schemaVersion: 1 as const,
      batchId,
      projectId: scope.projectId,
      tenantId: scope.tenantId,
      workspaceKey: scope.workspaceKey,
      requestId: input.requestId,
      idempotencyKey,
      planHash,
      operationType: input.operationType,
      operationKind: input.operationKind,
      scheduleStatus: "preparing" as const,
      status: "queued" as const,
      cancelRequested: false,
      total: items.length,
      queued: items.length,
      running: 0,
      succeeded: 0,
      failed: 0,
      cancelled: 0,
      interrupted: 0,
      timeout: 0,
      concurrency: input.concurrency,
      progress: 0,
      costEstimate: { entries: [], unknownCount: 0, pendingReviewCount: 0 },
      costActual: { entries: [], unknownCount: 0, pendingReviewCount: 0 },
      ...(input.costLimit ? { costLimit: input.costLimit } : {}),
      createdBy: scope.actorId,
      createdByRole: scope.actorRole,
      createdAt: now,
      updatedAt: now,
      revision: 0,
      items,
    };
    const parsed = batchRecordSchema.parse(applyDerivedBatchSummary(base as BatchRecord));
    await writeBatchFile(scope, parsed, true);
    return { batch: parsed, reused: false };
  } finally {
    release();
  }
}

export async function getBatch(scope: BatchScope, batchId: string) {
  await verifyBatchProject(scope);
  assertBatchId(batchId);
  return (await readBatchFile(scope, batchId)) ?? invalid("Batch 不存在", 404, "BATCH_NOT_FOUND");
}

export async function listBatches(scope: BatchScope, options: { limit?: number; offset?: number; status?: BatchExecutionStatus; scheduleStatus?: BatchRecord["scheduleStatus"] } = {}): Promise<BatchListResult> {
  await verifyBatchProject(scope);
  const { batches, skippedFiles, truncated } = await readJobFiles(scope);
  const filtered = batches
    .filter(record => !options.status || record.status === options.status)
    .filter(record => !options.scheduleStatus || record.scheduleStatus === options.scheduleStatus)
    .sort((left, right) => right.updatedAt - left.updatedAt || left.batchId.localeCompare(right.batchId));
  const offset = Math.max(0, options.offset ?? 0);
  const limit = Math.max(1, Math.min(500, options.limit ?? 50));
  return { batches: filtered.slice(offset, offset + limit), total: filtered.length, skippedFiles, truncated };
}

export async function findBatchByRequestId(scope: BatchScope, requestId: string) {
  await verifyBatchProject(scope);
  const normalizedRequestId = z.string().trim().min(1).max(128).parse(requestId);
  const idempotencyKey = computeBatchIdempotencyKey(scope.projectId, scope.tenantId, normalizedRequestId);
  const { batches, skippedFiles, truncated } = await readJobFiles(scope);
  if (skippedFiles.length) invalid("项目 BatchStore 存在无法验证的记录，暂不能安全读取", 503, "BATCH_STORE_CORRUPT");
  if (truncated) invalid("项目 Batch 数量超过扫描上限，暂不能安全读取", 503, "BATCH_SCAN_LIMIT");
  const matches = batches.filter(record => record.idempotencyKey === idempotencyKey && record.requestId === normalizedRequestId);
  if (matches.length > 1) invalid("发现重复的 Batch 幂等记录，请先恢复 BatchStore", 503, "BATCH_IDEMPOTENCY_CORRUPT");
  if (!matches.length) return undefined;
  assertRecordScope(scope, matches[0]!);
  return matches[0]!;
}

function finalizeRecord(previous: BatchRecord, next: BatchRecord, now: number) {
  propagateFailedDependencies(next, now);
  let derived = applyDerivedBatchSummary(next);
  derived.revision = previous.revision + 1;
  derived.updatedAt = now;
  if (derived.startedAt === undefined && derived.running > 0) derived.startedAt = now;
  const allTerminal = derived.items.every(item => item.executionStatus !== "queued" && item.executionStatus !== "generating");
  if (allTerminal && !hasPendingBatchRecovery(derived.items) && derived.scheduleStatus !== "terminated") {
    derived.scheduleStatus = "terminated";
    derived.completedAt ??= now;
  }
  return batchRecordSchema.parse(derived);
}

function assertUniqueAttemptIds(record: BatchRecord) {
  const attemptIds = new Set<string>();
  const executionTaskIds = new Set<string>();
  const walletRequestIds = new Set<string>();
  for (const item of record.items) for (const attempt of item.attempts) {
    if (attemptIds.has(attempt.attemptId)) invalid("Attempt ID 在批次内重复", 409, "BATCH_ATTEMPT_CONFLICT");
    attemptIds.add(attempt.attemptId);
    if (attempt.executionTaskId) {
      if (executionTaskIds.has(attempt.executionTaskId)) invalid("执行任务 ID 在批次内重复", 409, "BATCH_EXECUTION_TASK_CONFLICT");
      executionTaskIds.add(attempt.executionTaskId);
    }
    if (attempt.walletRequestId) {
      if (walletRequestIds.has(attempt.walletRequestId)) invalid("钱包请求 ID 在批次内重复", 409, "BATCH_WALLET_REQUEST_CONFLICT");
      walletRequestIds.add(attempt.walletRequestId);
    }
  }
}

async function mutateLockedRecord(scope: BatchScope, batchId: string, expectedRevision: number, mutate: (record: BatchRecord, now: number) => BatchRecord, now = Date.now()) {
  await verifyBatchProject(scope);
  assertBatchId(batchId);
  const paths = await storePaths(scope, true);
  const resolved = await resolveWorkspacePath(paths.root, jobRelativePath(batchId), true);
  const release = lockWorkspaceFiles([resolved.path]);
  try {
    const current = await readBatchFile(scope, batchId);
    if (!current) invalid("Batch 不存在", 404, "BATCH_NOT_FOUND");
    assertRecordScope(scope, current);
    if (current.revision !== expectedRevision) invalid("Batch 已被更新，请重新加载后重试", 409, "BATCH_REVISION_CONFLICT");
    const next = mutate(structuredClone(current), now);
    const finalized = finalizeRecord(current, next, now);
    assertUniqueAttemptIds(finalized);
    await writeBatchFile(scope, finalized);
    return finalized;
  } finally {
    release();
  }
}

export async function updateBatchItem(scope: BatchScope, batchId: string, itemId: string, expectedRevision: number, patch: BatchItemPatch, options: BatchPatchOptions = {}, now = Date.now()) {
  const normalizedOptions = options.leaseOwner === undefined ? options : { ...options, leaseOwner: normalizeWorkerId(options.leaseOwner) };
  return mutateLockedRecord(scope, batchId, expectedRevision, (record, at) => patchBatchItem(record, itemId, patch, normalizedOptions, at), now);
}

export async function completeBatchWrite(scope: BatchScope, batchId: string, expectedRevision: number, now = Date.now()) {
  return mutateLockedRecord(scope, batchId, expectedRevision, (record, at) => {
    if (record.operationType !== "write") invalid("仅数据写入批次可以执行完成提交", 409, "BATCH_WRITE_REQUIRED");
    if (record.cancelRequested) invalid("已请求取消的批次不能完成提交", 409, "BATCH_CANCEL_REQUESTED");
    for (const item of record.items) {
      if (item.executionStatus === "completed") continue;
      if (item.executionStatus !== "queued") invalid("写入批次存在非排队子项，不能完成提交", 409, "BATCH_WRITE_STATE_INVALID");
      item.executionStatus = "completed";
      item.recoveryState = "none";
      item.error = undefined;
      delete item.error;
      item.completedAt = at;
      item.updatedAt = at;
      delete item.leaseOwner;
      delete item.leaseExpiresAt;
    }
    record.startedAt ??= at;
    return record;
  }, now);
}

export async function activateBatchGeneration(scope: BatchScope, batchId: string, expectedRevision: number, links: BatchGenerationLink[], now = Date.now()) {
  return mutateLockedRecord(scope, batchId, expectedRevision, (record, at) => {
    if (record.operationType !== "mediaGeneration") invalid("仅媒体生成批次可以激活执行", 409, "BATCH_MEDIA_REQUIRED");
    if (record.cancelRequested) invalid("已请求取消的批次不能激活执行", 409, "BATCH_CANCEL_REQUESTED");
    if (links.length !== record.items.length) invalid("媒体批次生成关联不完整", 409, "BATCH_GENERATION_LINKS_INCOMPLETE");
    const byItem = new Map<string, BatchGenerationLink>();
    for (const link of links) {
      if (byItem.has(link.itemId)) invalid("媒体批次生成关联存在重复子项", 409, "BATCH_GENERATION_LINKS_INVALID");
      byItem.set(link.itemId, link);
    }
    for (const item of record.items) {
      const link = byItem.get(item.itemId) ?? invalid("媒体批次生成关联缺少子项", 409, "BATCH_GENERATION_LINKS_INCOMPLETE");
      if (item.executionStatus !== "queued") invalid("媒体批次只能在子项排队时激活", 409, "BATCH_GENERATION_STATE_INVALID");
      if (item.dispatchKind === "shotTake") {
        if (!link.takeId) invalid("镜头视频子项缺少 Take 关联", 409, "BATCH_GENERATION_LINKS_INVALID");
        item.takeId = link.takeId;
      } else if (item.dispatchKind === "generationJob") {
        if (!link.generationJobId) invalid("素材参考图子项缺少 GenerationJob 关联", 409, "BATCH_GENERATION_LINKS_INVALID");
        item.generationJobId = link.generationJobId;
      } else {
        invalid("媒体批次子项派发类型无效", 409, "BATCH_GENERATION_LINKS_INVALID");
      }
      if (!link.mediaTaskId) invalid("媒体批次子项缺少媒体任务关联", 409, "BATCH_GENERATION_LINKS_INVALID");
      item.mediaTaskId = link.mediaTaskId;
      item.updatedAt = at;
    }
    record.scheduleStatus = "running";
    record.startedAt ??= at;
    return record;
  }, now);
}

export async function requeueBatchGeneration(scope: BatchScope, batchId: string, expectedRevision: number, attempts: BatchRequeueAttempt[], now = Date.now()) {
  return mutateLockedRecord(scope, batchId, expectedRevision, (record, at) => {
    if (record.operationType !== "mediaGeneration") invalid("仅媒体生成批次可以重试子项", 409, "BATCH_MEDIA_REQUIRED");
    if (record.cancelRequested) invalid("已请求取消的批次不能重试", 409, "BATCH_CANCEL_REQUESTED");
    if (!attempts.length) invalid("没有可重试的批次子项", 400, "BATCH_RETRY_EMPTY");
    const byItem = new Map<string, BatchItemAttempt>();
    for (const entry of attempts) {
      if (byItem.has(entry.itemId)) invalid("重试子项不能重复", 409, "BATCH_RETRY_DUPLICATE");
      byItem.set(entry.itemId, entry.attempt);
    }
    let matched = 0;
    for (const item of record.items) {
      const attempt = byItem.get(item.itemId);
      if (!attempt) continue;
      matched += 1;
      if (item.executionStatus !== "failed" && item.executionStatus !== "timeout") invalid("只有失败或超时的媒体子项可以重试", 409, "BATCH_RETRY_STATUS_INVALID");
      const current = item.attempts.find(entry => entry.attemptId === item.currentAttemptId) ?? item.attempts.at(-1);
      if (current && (current.submissionState === "submitting" || current.submissionState === "unknown")) invalid("供应商提交状态尚未确认，不能直接重试", 409, "BATCH_SUBMISSION_UNKNOWN");
      if (attempt.attemptNo !== item.attempts.length + 1) invalid("重试 Attempt 序号必须连续递增", 400, "BATCH_ATTEMPT_SEQUENCE");
      if (attempt.state !== "queued") invalid("重试 Attempt 初始状态必须为 queued", 400, "BATCH_ATTEMPT_STATE_INVALID");
      if (!attempt.executionTaskId) invalid("重试 Attempt 缺少执行任务 ID", 400, "BATCH_RETRY_TASK_MISSING");
      item.attempts.push(attempt);
      item.currentAttemptId = attempt.attemptId;
      item.retryCount = item.attempts.length - 1;
      item.executionStatus = "queued";
      item.recoveryState = "none";
      item.mediaTaskId = attempt.executionTaskId;
      delete item.error;
      delete item.completedAt;
      delete item.leaseOwner;
      delete item.leaseExpiresAt;
      item.updatedAt = at;
    }
    if (matched !== attempts.length) invalid("重试子项不存在", 404, "BATCH_ITEM_NOT_FOUND");
    record.scheduleStatus = "running";
    record.startedAt ??= at;
    delete record.completedAt;
    return record;
  }, now);
}

export async function cancelBatchItemSelection(scope: BatchScope, batchId: string, expectedRevision: number, itemIds?: string[], now = Date.now()) {
  if (!itemIds?.length) return requestBatchCancel(scope, batchId, expectedRevision, now);
  return mutateLockedRecord(scope, batchId, expectedRevision, (record, at) => {
    const selected = new Set(itemIds);
    for (const itemId of selected) if (!record.items.some(item => item.itemId === itemId)) invalid("BatchItem 不存在", 404, "BATCH_ITEM_NOT_FOUND");
    for (const item of record.items) {
      if (!selected.has(item.itemId) || item.executionStatus !== "queued") continue;
      item.executionStatus = "cancelled";
      item.recoveryState = "none";
      item.error = "任务已取消";
      item.completedAt = at;
      item.updatedAt = at;
      delete item.leaseOwner;
      delete item.leaseExpiresAt;
    }
    return record;
  }, now);
}

export async function failBatchWrite(scope: BatchScope, batchId: string, expectedRevision: number, errorCode: string, now = Date.now()) {
  const normalizedError = z.string().trim().min(1).max(128).parse(errorCode);
  return mutateLockedRecord(scope, batchId, expectedRevision, (record, at) => {
    if (record.operationType !== "write") invalid("仅数据写入批次可以标记写入失败", 409, "BATCH_WRITE_REQUIRED");
    if (record.status === "completed") invalid("已完成的写入批次不能标记失败", 409, "BATCH_WRITE_COMPLETED");
    for (const item of record.items) {
      if (item.executionStatus === "completed" || item.executionStatus === "failed") continue;
      if (item.executionStatus !== "queued") invalid("写入批次存在执行中的子项，不能直接标记失败", 409, "BATCH_WRITE_STATE_INVALID");
      item.executionStatus = "failed";
      item.recoveryState = "none";
      item.error = normalizedError;
      item.completedAt = at;
      item.updatedAt = at;
      delete item.leaseOwner;
      delete item.leaseExpiresAt;
    }
    return record;
  }, now);
}

export async function failBatchSetup(scope: BatchScope, batchId: string, expectedRevision: number, errorCode: string, now = Date.now()) {
  const normalizedError = z.string().trim().min(1).max(128).parse(errorCode);
  return mutateLockedRecord(scope, batchId, expectedRevision, (record, at) => {
    if (record.status === "completed") invalid("已完成的批次不能标记失败", 409, "BATCH_COMPLETED");
    for (const item of record.items) {
      if (item.executionStatus !== "queued") continue;
      item.executionStatus = "failed";
      item.recoveryState = "none";
      item.error = normalizedError;
      item.completedAt = at;
      item.updatedAt = at;
      delete item.leaseOwner;
      delete item.leaseExpiresAt;
    }
    return record;
  }, now);
}

export async function setBatchScheduleStatus(scope: BatchScope, batchId: string, expectedRevision: number, scheduleStatus: BatchRecord["scheduleStatus"], now = Date.now()) {
  const target = batchScheduleStatusSchema.parse(scheduleStatus);
  return mutateLockedRecord(scope, batchId, expectedRevision, (record, at) => {
    if (record.scheduleStatus === target) return record;
    const allowed = (record.scheduleStatus === "preparing" && (target === "running" || target === "paused"))
      || (record.scheduleStatus === "running" && (target === "paused" || target === "terminated"))
      || (record.scheduleStatus === "paused" && (target === "running" || target === "terminated"));
    if (!allowed) invalid(`批次调度状态不能从 ${record.scheduleStatus} 转为 ${target}`, 409, "BATCH_SCHEDULE_TRANSITION_INVALID");
    if (target === "running" && record.cancelRequested) invalid("已请求取消的批次不能恢复运行", 409, "BATCH_CANCEL_REQUESTED");
    if (target === "terminated" && record.items.some(item => item.executionStatus === "queued" || item.executionStatus === "generating")) {
      invalid("仍有排队或执行中的子项，不能直接终结批次", 409, "BATCH_ACTIVE_ITEMS");
    }
    if (target === "terminated" && hasPendingBatchRecovery(record.items)) {
      invalid("存在待恢复或待核对的子项，不能直接终结批次", 409, "BATCH_PENDING_RECOVERY");
    }
    record.scheduleStatus = target;
    if (target === "running") record.startedAt ??= at;
    if (target === "terminated") record.completedAt ??= at;
    return record;
  }, now);
}

export async function requestBatchCancel(scope: BatchScope, batchId: string, expectedRevision: number, now = Date.now()) {
  return mutateLockedRecord(scope, batchId, expectedRevision, (record, at) => {
    if (record.cancelRequested && record.queued === 0 && record.running === 0) return record;
    record.cancelRequested = true;
    for (const item of record.items) {
      if (item.executionStatus === "queued") {
        item.executionStatus = "cancelled";
        item.error = "任务已取消";
        item.recoveryState = "none";
        item.completedAt = at;
        item.updatedAt = at;
        delete item.leaseOwner;
        delete item.leaseExpiresAt;
        const latest = item.attempts.at(-1);
        if (latest && (latest.state === "queued" || latest.state === "generating")) {
          latest.state = "cancelled";
          latest.error = "任务已取消";
          latest.completedAt = at;
          latest.updatedAt = at;
        }
      }
    }
    if (!record.items.some(item => item.executionStatus === "generating" || item.executionStatus === "queued") && !hasPendingBatchRecovery(record.items)) {
      record.scheduleStatus = "terminated";
      record.completedAt ??= at;
    }
    return record;
  }, now);
}

export async function renewBatchLease(scope: BatchScope, batchId: string, itemId: string, workerId: string, expectedRevision: number, leaseExpiresAt: number, now = Date.now()) {
  workerId = normalizeWorkerId(workerId);
  if (!Number.isFinite(leaseExpiresAt) || leaseExpiresAt <= now || leaseExpiresAt > now + 24 * 60 * 60 * 1000) invalid("租约到期时间无效", 400, "BATCH_LEASE_INVALID");
  return mutateLockedRecord(scope, batchId, expectedRevision, (record, at) => {
    const item = record.items.find(entry => entry.itemId === itemId) ?? invalid("BatchItem 不存在", 404, "BATCH_ITEM_NOT_FOUND");
    if (item.executionStatus !== "generating" || item.leaseOwner !== workerId) invalid("BatchItem 租约归属已变化", 409, "BATCH_LEASE_MISMATCH");
    item.leaseExpiresAt = leaseExpiresAt;
    item.updatedAt = at;
    const attempt = item.attempts.find(entry => entry.attemptId === item.currentAttemptId);
    if (attempt) {
      attempt.leaseOwner = workerId;
      attempt.leaseExpiresAt = leaseExpiresAt;
      attempt.updatedAt = at;
    }
    return record;
  }, now);
}

export async function claimBatchItem(scope: BatchScope, batchId: string, workerId: string, leaseDurationMs: number, now = Date.now()): Promise<BatchClaim> {
  await verifyBatchProject(scope);
  workerId = normalizeWorkerId(workerId);
  if (!Number.isFinite(leaseDurationMs) || leaseDurationMs < 1000 || leaseDurationMs > 24 * 60 * 60 * 1000) invalid("租约时长无效", 400, "BATCH_LEASE_INVALID");
  assertBatchId(batchId);
  const paths = await storePaths(scope, true);
  const resolved = await resolveWorkspacePath(paths.root, jobRelativePath(batchId), true);
  const release = lockWorkspaceFiles([resolved.path]);
  try {
    const current = await readBatchFile(scope, batchId);
    if (!current) invalid("Batch 不存在", 404, "BATCH_NOT_FOUND");
    assertRecordScope(scope, current);
    const recovery = recoverExpiredLeases(current, now);
    let next = recovery.record;
    let changed = recovery.recovered.length > 0;
    if (propagateFailedDependencies(next, now)) changed = true;
    if (next.scheduleStatus !== "running" || next.cancelRequested) {
      if (changed) {
        const finalized = finalizeRecord(current, next, now);
        assertUniqueAttemptIds(finalized);
        await writeBatchFile(scope, finalized);
        return { batch: finalized };
      }
      return { batch: next };
    }
    const inFlight = next.items.filter(item => item.executionStatus === "generating" || (item.executionStatus === "interrupted" && item.recoveryState !== "none" && item.recoveryState !== "requeue")).length;
    if (inFlight >= next.concurrency) {
      if (changed) {
        const finalized = finalizeRecord(current, next, now);
        assertUniqueAttemptIds(finalized);
        await writeBatchFile(scope, finalized);
        return { batch: finalized };
      }
      return { batch: next };
    }
    const candidate = next.items.slice().sort((left, right) => left.index - right.index).find(item => {
      if (item.executionStatus !== "queued") return false;
      return item.dependsOn.every(id => next.items.find(entry => entry.itemId === id)?.executionStatus === "completed");
    });
    if (!candidate) {
      if (changed) {
        const finalized = finalizeRecord(current, next, now);
        assertUniqueAttemptIds(finalized);
        await writeBatchFile(scope, finalized);
        return { batch: finalized };
      }
      return { batch: next };
    }
    candidate.executionStatus = "generating";
    candidate.leaseOwner = workerId;
    candidate.leaseExpiresAt = now + leaseDurationMs;
    candidate.startedAt ??= now;
    candidate.recoveryState = "none";
    candidate.updatedAt = now;
    delete candidate.error;
    next.startedAt ??= now;
    changed = true;
    const finalized = finalizeRecord(current, next, now);
    assertUniqueAttemptIds(finalized);
    // ACT: 租约必须先原子落盘再返回给 Worker；后续媒体任务只能在领取成功后启动。
    await writeBatchFile(scope, finalized);
    const item = finalized.items.find(entry => entry.itemId === candidate.itemId)!;
    return { batch: finalized, item, lease: { owner: workerId, expiresAt: now + leaseDurationMs } };
  } finally {
    release();
  }
}

export async function claimRecoveredBatchItem(scope: BatchScope, batchId: string, itemId: string, workerId: string, leaseDurationMs: number, now = Date.now()): Promise<BatchClaim> {
  await verifyBatchProject(scope);
  workerId = normalizeWorkerId(workerId);
  if (!Number.isFinite(leaseDurationMs) || leaseDurationMs < 1000 || leaseDurationMs > 24 * 60 * 60 * 1000) invalid("租约时长无效", 400, "BATCH_LEASE_INVALID");
  assertBatchId(batchId);
  const paths = await storePaths(scope, true);
  const resolved = await resolveWorkspacePath(paths.root, jobRelativePath(batchId), true);
  const release = lockWorkspaceFiles([resolved.path]);
  try {
    const current = await readBatchFile(scope, batchId);
    if (!current) invalid("Batch 不存在", 404, "BATCH_NOT_FOUND");
    assertRecordScope(scope, current);
    if (current.scheduleStatus !== "running" && current.scheduleStatus !== "paused") invalid("Batch 未处于可恢复状态", 409, "BATCH_NOT_RUNNING");
    const target = current.items.find(item => item.itemId === itemId);
    if (!target) invalid("BatchItem 不存在", 404, "BATCH_ITEM_NOT_FOUND");
    if (target.executionStatus !== "interrupted" || target.recoveryState !== "resumeTask") invalid("该 BatchItem 不需要或不允许恢复原执行任务", 409, "BATCH_RECOVERY_NOT_CLAIMABLE");
    const latest = target.attempts.find(attempt => attempt.attemptId === target.currentAttemptId) ?? target.attempts.at(-1);
    if (!latest?.executionTaskId) invalid("恢复项缺少原执行任务 ID", 409, "BATCH_RECOVERY_TASK_MISSING");
    const otherInFlight = current.items.filter(item => item.itemId !== itemId && (item.executionStatus === "generating" || (item.executionStatus === "interrupted" && item.recoveryState !== "none" && item.recoveryState !== "requeue"))).length;
    if (otherInFlight >= current.concurrency) invalid("Batch 并发已满，暂不能领取恢复项", 409, "BATCH_CONCURRENCY_LIMIT");
    const next = structuredClone(current);
    const item = next.items.find(entry => entry.itemId === itemId)!;
    const attempt = item.attempts.find(entry => entry.attemptId === latest.attemptId)!;
    item.executionStatus = "generating";
    item.leaseOwner = workerId;
    item.leaseExpiresAt = now + leaseDurationMs;
    item.recoveryState = "none";
    item.updatedAt = now;
    delete item.error;
    attempt.state = "generating";
    attempt.leaseOwner = workerId;
    attempt.leaseExpiresAt = now + leaseDurationMs;
    delete attempt.error;
    attempt.updatedAt = now;
    const finalized = finalizeRecord(current, next, now);
    assertUniqueAttemptIds(finalized);
    await writeBatchFile(scope, finalized);
    return { batch: finalized, item: finalized.items.find(entry => entry.itemId === itemId), lease: { owner: workerId, expiresAt: now + leaseDurationMs } };
  } finally {
    release();
  }
}
export async function recoverBatchStore(scope: BatchScope, options: BatchStoreRecoveryOptions = {}): Promise<BatchRecoveryReport> {
  await verifyBatchProject(scope);
  const now = options.now ?? Date.now();
  const orphanAfterMs = Math.max(0, options.orphanAfterMs ?? 0);
  const paths = await storePaths(scope, true);
  const directories = await readdir(paths.jobsDirectory, { withFileTypes: true }).catch((cause: NodeJS.ErrnoException) => {
    if (cause.code === "ENOENT") return [] as Dirent[];
    throw cause;
  });
  const report: BatchRecoveryReport = { scanned: 0, skippedFiles: [], preparingBatches: [], recoveredItems: [], conflicts: [] };
  const files = directories.filter(entry => entry.isFile() && /^[0-9a-f-]{36}\.json$/i.test(entry.name)).sort((left, right) => left.name.localeCompare(right.name));
  for (const entry of files.slice(0, maxBatchScanFiles)) {
    const batchId = entry.name.slice(0, -5);
    try {
      const record = await readBatchFile(scope, batchId);
      if (!record) continue;
      report.scanned += 1;
      if (record.scheduleStatus === "preparing" && now - record.updatedAt >= orphanAfterMs) report.preparingBatches.push(record.batchId);
      if (!record.items.some(item => item.executionStatus === "generating" && (item.leaseExpiresAt === undefined || item.leaseExpiresAt <= now))) continue;
      const resolved = await resolveWorkspacePath(paths.root, jobRelativePath(batchId), true);
      const release = lockWorkspaceFiles([resolved.path]);
      try {
        const current = await readBatchFile(scope, batchId);
        if (!current) continue;
        const recovered = recoverExpiredLeases(current, now);
        if (!recovered.recovered.length) continue;
        const finalized = finalizeRecord(current, recovered.record, now);
        assertUniqueAttemptIds(finalized);
        await writeBatchFile(scope, finalized);
        report.recoveredItems.push(...recovered.recovered);
      } catch {
        report.conflicts.push(batchId);
      } finally {
        release();
      }
    } catch (cause) {
      if ((cause as { code?: unknown } | null)?.code !== "BATCH_SCOPE_MISMATCH") report.skippedFiles.push(entry.name);
    }
  }
  if (files.length > maxBatchScanFiles) report.conflicts.push("BATCH_SCAN_LIMIT");
  return report;
}

export interface BatchStore {
  resolveScope(cwd: string, actor?: BatchActor | null): Promise<BatchScope>;
  create(scope: BatchScope, input: BatchCreateInput): Promise<BatchCreateResult>;
  get(scope: BatchScope, batchId: string): Promise<BatchRecord>;
  findByRequestId(scope: BatchScope, requestId: string): Promise<BatchRecord | undefined>;
  list(scope: BatchScope, options?: Parameters<typeof listBatches>[1]): Promise<BatchListResult>;
  updateItem(scope: BatchScope, batchId: string, itemId: string, expectedRevision: number, patch: BatchItemPatch, options?: BatchPatchOptions, now?: number): Promise<BatchRecord>;
  completeWrite(scope: BatchScope, batchId: string, expectedRevision: number, now?: number): Promise<BatchRecord>;
  failWrite(scope: BatchScope, batchId: string, expectedRevision: number, errorCode: string, now?: number): Promise<BatchRecord>;
  failSetup(scope: BatchScope, batchId: string, expectedRevision: number, errorCode: string, now?: number): Promise<BatchRecord>;
  activateGeneration(scope: BatchScope, batchId: string, expectedRevision: number, links: BatchGenerationLink[], now?: number): Promise<BatchRecord>;
  requeueGeneration(scope: BatchScope, batchId: string, expectedRevision: number, attempts: BatchRequeueAttempt[], now?: number): Promise<BatchRecord>;
  cancelItems(scope: BatchScope, batchId: string, expectedRevision: number, itemIds?: string[], now?: number): Promise<BatchRecord>;
  setSchedule(scope: BatchScope, batchId: string, expectedRevision: number, scheduleStatus: BatchRecord["scheduleStatus"], now?: number): Promise<BatchRecord>;
  requestCancel(scope: BatchScope, batchId: string, expectedRevision: number, now?: number): Promise<BatchRecord>;
  claimNext(scope: BatchScope, batchId: string, workerId: string, leaseDurationMs: number, now?: number): Promise<BatchClaim>;
  claimRecovered(scope: BatchScope, batchId: string, itemId: string, workerId: string, leaseDurationMs: number, now?: number): Promise<BatchClaim>;
  renewLease(scope: BatchScope, batchId: string, itemId: string, workerId: string, expectedRevision: number, leaseExpiresAt: number, now?: number): Promise<BatchRecord>;
  recover(scope: BatchScope, options?: BatchStoreRecoveryOptions): Promise<BatchRecoveryReport>;
  worker: BatchWorkerPersistence;
}

const workerPersistence: BatchWorkerPersistence = {
  claimNext: claimBatchItem,
  claimRecovered: claimRecoveredBatchItem,
  renewLease: renewBatchLease,
  updateItem: updateBatchItem,
  recover: recoverBatchStore,
};

export const batchStore: BatchStore = {
  resolveScope: resolveBatchScope,
  create: createBatch,
  get: getBatch,
  findByRequestId: findBatchByRequestId,
  list: listBatches,
  updateItem: updateBatchItem,
  completeWrite: completeBatchWrite,
  failWrite: failBatchWrite,
  failSetup: failBatchSetup,
  activateGeneration: activateBatchGeneration,
  requeueGeneration: requeueBatchGeneration,
  cancelItems: cancelBatchItemSelection,
  setSchedule: setBatchScheduleStatus,
  requestCancel: requestBatchCancel,
  claimNext: claimBatchItem,
  claimRecovered: claimRecoveredBatchItem,
  renewLease: renewBatchLease,
  recover: recoverBatchStore,
  worker: workerPersistence,
};
