import { createHash } from "node:crypto";
import { z } from "zod";
import {
  batchWritePlanSchema,
  episodeScriptBatchItemSchema,
  episodeScriptBatchOperationKind,
  maxBatchInputSnapshotBytes,
  maxBatchItems,
  type BatchJobDraftItem,
  type BatchRecord,
  type BatchWritePlan,
  type BatchWritePlanItem,
  type EpisodeScriptBatchItem,
  type ProductionDocument,
  type ProductionEpisode,
} from "@solodrama/production";
import { mutateProduction, readProduction } from "../store";
import { batchInputSnapshotBytes, computeBatchInputSnapshotHash, computeBatchPlanHash, type BatchPlanFingerprintItem } from "./state";
import { batchStore, type BatchActor, type BatchScope } from "./store";

const batchWriteConcurrency = 1;

const episodeScriptInputSnapshotSchema = z.object({
  schemaVersion: z.literal(1),
  sourceRevision: z.number().int().nonnegative(),
  clientItemId: z.string().nullable(),
  episodeId: z.uuid().nullable(),
  episodeNumber: z.number().int().positive().nullable(),
  title: z.string().nullable(),
  synopsis: z.string().nullable(),
  script: z.string(),
});

type EpisodeScriptInputSnapshot = {
  [key: string]: string | number | null;
  schemaVersion: 1;
  sourceRevision: number;
  clientItemId: string | null;
  episodeId: string | null;
  episodeNumber: number | null;
  title: string | null;
  synopsis: string | null;
  script: string;
};

const episodeScriptApplyInputSchema = z.object({
  requestId: z.string().trim().min(1).max(128),
  expectedRevision: z.number().int().nonnegative(),
  planHash: z.string().regex(/^[a-f0-9]{64}$/),
  items: z.array(episodeScriptBatchItemSchema).min(1).max(maxBatchItems),
});

export type EpisodeScriptBatchApplyInput = z.infer<typeof episodeScriptApplyInputSchema>;

type EpisodeScriptOperation = {
  action: "create" | "update" | "unchanged";
  targetId: string;
  episodeNumber: number;
  existingRevision?: number;
  input: EpisodeScriptBatchItem;
};

type EpisodeScriptPlanInternal = {
  plan: BatchWritePlan;
  draftItems: BatchJobDraftItem[];
  operations: EpisodeScriptOperation[];
};

export type EpisodeScriptBatchApplyResult = {
  applied: boolean;
  batch?: BatchRecord;
  plan?: BatchWritePlan;
  productionRevision: number;
  idempotent: boolean;
};

function invalid(message: string, status = 400, code?: string): never {
  throw Object.assign(new Error(message), { status, ...(code ? { code } : {}) });
}

function plannedEpisodeId(projectId: string, episodeNumber: number) {
  const bytes = createHash("sha256").update(`solodrama:episode:${projectId}:${episodeNumber}`).digest().subarray(0, 16);
  bytes[6] = (bytes[6]! & 0x0f) | 0x50;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function createInputSnapshot(item: EpisodeScriptBatchItem, sourceRevision: number): EpisodeScriptInputSnapshot {
  return {
    schemaVersion: 1,
    sourceRevision,
    clientItemId: item.clientItemId ?? null,
    episodeId: item.episodeId ?? null,
    episodeNumber: item.episodeNumber ?? null,
    title: item.title ?? null,
    synopsis: item.synopsis ?? null,
    script: item.script,
  };
}

function planHashOfDrafts(draftItems: BatchJobDraftItem[]) {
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
    costRequired: item.costRequired ?? false,
  }));
  return computeBatchPlanHash({ operationType: "write", operationKind: episodeScriptBatchOperationKind, concurrency: batchWriteConcurrency, items });
}

function buildEpisodeScriptPlan(document: ProductionDocument, sourceRevision: number, rawItems: EpisodeScriptBatchItem[]): EpisodeScriptPlanInternal {
  const items = z.array(episodeScriptBatchItemSchema).min(1).max(maxBatchItems).parse(rawItems);
  const clientCounts = new Map<string, number>();
  const targetCounts = new Map<string, number>();
  const resolved = items.map((item, index) => {
    const existingById = item.episodeId ? document.episodes.find(episode => episode.id === item.episodeId) : undefined;
    const existingByNumber = !item.episodeId && item.episodeNumber !== undefined ? document.episodes.find(episode => episode.number === item.episodeNumber) : undefined;
    const existing = existingById ?? existingByNumber;
    const episodeNumber = existing?.number ?? item.episodeNumber;
    const targetId = existing?.id ?? item.episodeId ?? (episodeNumber !== undefined ? plannedEpisodeId(document.id, episodeNumber) : "");
    const targetKey = existing ? `id:${existing.id}` : item.episodeId ? `missing:${item.episodeId}` : `number:${episodeNumber ?? index}`;
    if (item.clientItemId) clientCounts.set(item.clientItemId, (clientCounts.get(item.clientItemId) ?? 0) + 1);
    targetCounts.set(targetKey, (targetCounts.get(targetKey) ?? 0) + 1);
    return { item, index, existing, episodeNumber, targetId, targetKey };
  });
  const draftItems: BatchJobDraftItem[] = [];
  const planItems: BatchWritePlanItem[] = [];
  const operations: EpisodeScriptOperation[] = [];
  for (const entry of resolved) {
    const { item, index, existing, episodeNumber, targetId, targetKey } = entry;
    const inputSnapshot = createInputSnapshot(item, sourceRevision);
    let action: BatchWritePlanItem["action"] = "create";
    let changes: string[] = [];
    let conflict: BatchWritePlanItem["conflict"];
    let error: string | undefined;
    if (item.episodeId && !existing) error = "EPISODE_NOT_FOUND";
    else if (item.clientItemId && (clientCounts.get(item.clientItemId) ?? 0) > 1) error = "CLIENT_ITEM_DUPLICATE";
    else if ((targetCounts.get(targetKey) ?? 0) > 1) error = "DUPLICATE_TARGET";
    else if (batchInputSnapshotBytes(inputSnapshot) > maxBatchInputSnapshotBytes) error = "INPUT_SNAPSHOT_TOO_LARGE";
    if (error) {
      action = "invalid";
    } else if (document.confirmedSections.episodes === true) {
      action = "conflict";
      conflict = { reason: "EPISODES_SECTION_CONFIRMED", existingConfirmed: true, ...(existing ? { existingRevision: existing.revision } : {}) };
    } else if (existing) {
      if (existing.confirmed) {
        action = "conflict";
        conflict = { reason: "EPISODE_CONFIRMED", existingRevision: existing.revision, existingConfirmed: true };
      } else if (item.targetRevision !== undefined && item.targetRevision !== existing.revision) {
        action = "conflict";
        conflict = { reason: "EPISODE_REVISION_MISMATCH", existingRevision: existing.revision, existingConfirmed: false };
      } else if (item.episodeId && item.episodeNumber !== undefined && item.episodeNumber !== existing.number) {
        action = "conflict";
        conflict = { reason: "EPISODE_NUMBER_MISMATCH", existingRevision: existing.revision, existingConfirmed: false };
      } else {
        if (item.title !== undefined && item.title !== existing.title) changes.push("title");
        if (item.synopsis !== undefined && item.synopsis !== existing.synopsis) changes.push("synopsis");
        if (item.script !== existing.script) changes.push("script");
        action = changes.length ? "update" : "unchanged";
        operations.push({ action, targetId, episodeNumber: existing.number, existingRevision: existing.revision, input: item });
      }
    } else {
      if (item.targetRevision !== undefined) {
        action = "conflict";
        conflict = { reason: "EPISODE_TARGET_NOT_FOUND", existingConfirmed: false };
      } else if (episodeNumber === undefined) {
        action = "invalid";
        error = "EPISODE_TARGET_REQUIRED";
      } else {
        action = "create";
        changes = ["episode.create", "episodeNumber", "script", ...(item.title !== undefined ? ["title"] : []), ...(item.synopsis !== undefined ? ["synopsis"] : [])];
        operations.push({ action, targetId, episodeNumber, input: item });
      }
    }
    if (error) changes = [];
    if (conflict) changes = [];
    if (action === "invalid") conflict = undefined;
    if (action === "conflict") error = undefined;
    if (action === "unchanged") changes = [];
    draftItems.push({
      ...(item.clientItemId ? { clientItemId: item.clientItemId } : {}),
      targetType: "episode",
      targetEntityId: targetId || (item.episodeId ?? `episode:${index + 1}`),
      ...(existing ? { targetRevision: existing.revision } : {}),
      inputSnapshot,
      dispatchKind: "write",
      dependsOnIndexes: [],
      chargeStatus: "none",
      costRequired: false,
    });
    planItems.push({
      ...(item.clientItemId ? { clientItemId: item.clientItemId } : {}),
      targetType: "episode",
      ...(targetId ? { targetId } : {}),
      ...(episodeNumber !== undefined ? { episodeNumber } : {}),
      action,
      changes,
      ...(conflict ? { conflict } : {}),
      ...(error ? { error } : {}),
    });
  }
  const planHash = planHashOfDrafts(draftItems);
  const summary = {
    total: planItems.length,
    create: planItems.filter(item => item.action === "create").length,
    update: planItems.filter(item => item.action === "update").length,
    unchanged: planItems.filter(item => item.action === "unchanged").length,
    conflict: planItems.filter(item => item.action === "conflict").length,
    invalid: planItems.filter(item => item.action === "invalid").length,
  };
  const plan = batchWritePlanSchema.parse({
    operationType: "write",
    operationKind: episodeScriptBatchOperationKind,
    planHash,
    sourceRevision,
    summary,
    items: planItems,
  });
  return { plan, draftItems, operations };
}

function computeExistingPlanHash(existing: BatchRecord, expectedRevision: number, rawItems: EpisodeScriptBatchItem[]) {
  if (existing.operationType !== "write" || existing.operationKind !== episodeScriptBatchOperationKind || existing.items.length !== rawItems.length || existing.concurrency !== batchWriteConcurrency) return undefined;
  const items: BatchPlanFingerprintItem[] = [];
  for (const [index, item] of rawItems.entries()) {
    const stored = existing.items[index]!;
    const inputSnapshot = createInputSnapshot(item, expectedRevision);
    if (computeBatchInputSnapshotHash(inputSnapshot) !== stored.inputSnapshotHash) return undefined;
    items.push({
      clientItemId: item.clientItemId,
      targetType: "episode",
      targetEntityId: stored.targetEntityId,
      targetRevision: stored.targetRevision,
      inputSnapshot,
      dispatchKind: "write",
      dependsOnIndexes: [],
      costRequired: false,
      chargeStatus: "none",
    });
  }
  return computeBatchPlanHash({ operationType: "write", operationKind: episodeScriptBatchOperationKind, concurrency: existing.concurrency, items });
}

function batchAppliedToProduction(batch: BatchRecord, document: ProductionDocument) {
  if (batch.items.length === 0) return false;
  for (const item of batch.items) {
    const snapshot = episodeScriptInputSnapshotSchema.safeParse(item.inputSnapshot);
    if (!snapshot.success) return false;
    const episode = document.episodes.find(entry => entry.id === item.targetEntityId);
    if (!episode) return false;
    if (snapshot.data.episodeNumber !== null && episode.number !== snapshot.data.episodeNumber) return false;
    if (episode.script !== snapshot.data.script) return false;
    if (snapshot.data.title !== null && episode.title !== snapshot.data.title) return false;
    if (snapshot.data.synopsis !== null && episode.synopsis !== snapshot.data.synopsis) return false;
  }
  return true;
}

function applyOperations(document: ProductionDocument, operations: EpisodeScriptOperation[]) {
  const now = Date.now();
  if (document.confirmedSections.episodes === true) invalid("分集内容已确认，不能批量覆盖", 409, "BATCH_WRITE_CONFIRMED");
  for (const operation of operations) {
    if (operation.action === "unchanged") continue;
    if (operation.action === "create") {
      if (document.episodes.some(episode => episode.id === operation.targetId || episode.number === operation.episodeNumber)) {
        invalid("分集目标已存在，请刷新批量写入计划", 409, "BATCH_WRITE_TARGET_CONFLICT");
      }
      const episode: ProductionEpisode = {
        id: operation.targetId,
        number: operation.episodeNumber,
        title: operation.input.title ?? "",
        synopsis: operation.input.synopsis ?? "",
        script: operation.input.script,
        status: "draft",
        scenes: [],
        confirmed: false,
        revision: 1,
        createdAt: now,
        updatedAt: now,
      };
      const insertIndex = document.episodes.findIndex(entry => entry.number > episode.number);
      if (insertIndex >= 0) document.episodes.splice(insertIndex, 0, episode);
      else document.episodes.push(episode);
      continue;
    }
    const episode = document.episodes.find(entry => entry.id === operation.targetId);
    if (!episode) invalid("目标分集不存在，请刷新批量写入计划", 409, "BATCH_WRITE_TARGET_MISSING");
    if (episode.confirmed) invalid("目标分集已确认，不能批量覆盖", 409, "BATCH_WRITE_CONFIRMED");
    if (operation.existingRevision !== undefined && episode.revision !== operation.existingRevision) {
      invalid("目标分集已更新，请刷新批量写入计划", 409, "BATCH_WRITE_TARGET_CHANGED");
    }
    let changed = false;
    if (operation.input.title !== undefined && operation.input.title !== episode.title) { episode.title = operation.input.title; changed = true; }
    if (operation.input.synopsis !== undefined && operation.input.synopsis !== episode.synopsis) { episode.synopsis = operation.input.synopsis; changed = true; }
    if (operation.input.script !== episode.script) { episode.script = operation.input.script; changed = true; }
    if (changed) {
      episode.updatedAt = now;
      episode.revision += 1;
    }
  }
}

async function completeOrReload(scope: BatchScope, batch: BatchRecord, now = Date.now()) {
  try {
    return await batchStore.completeWrite(scope, batch.batchId, batch.revision, now);
  } catch (cause) {
    const latest = await batchStore.get(scope, batch.batchId).catch(() => undefined);
    if (latest?.status === "completed") return latest;
    throw Object.assign(new Error("Production 已写入，但 Batch 状态尚未完成，请使用相同 requestId 重试"), { status: 503, code: "BATCH_WRITE_COMPLETION_PENDING", cause });
  }
}

async function executePlan(scope: BatchScope, batch: BatchRecord, internal: EpisodeScriptPlanInternal, expectedRevision: number, idempotent: boolean): Promise<EpisodeScriptBatchApplyResult> {
  let productionRevision = expectedRevision;
  const needsMutation = internal.operations.some(operation => operation.action === "create" || operation.action === "update");
  if (needsMutation) {
    try {
      const saved = await mutateProduction(scope.cwd, expectedRevision, "batch:episodeScript", document => applyOperations(document, internal.operations));
      productionRevision = saved.revision;
    } catch (cause) {
      const latest = await batchStore.get(scope, batch.batchId).catch(() => undefined);
      if (latest?.status === "completed") {
        const current = await readProduction(scope.cwd);
        return { applied: true, batch: latest, productionRevision: current?.revision ?? 0, idempotent: true };
      }
      const current = await readProduction(scope.cwd);
      if (latest && current && batchAppliedToProduction(latest, current)) {
        const completed = await completeOrReload(scope, latest);
        return { applied: true, batch: completed, productionRevision: current.revision, idempotent: true };
      }
      if (latest && current && current.revision !== expectedRevision) {
        const failed = await batchStore.failWrite(scope, latest.batchId, latest.revision, "BATCH_WRITE_REVISION_CONFLICT").catch(() => latest);
        return { applied: false, batch: failed, productionRevision: current.revision, idempotent: false };
      }
      throw cause;
    }
  }
  const completed = await completeOrReload(scope, batch);
  return { applied: true, batch: completed, productionRevision, idempotent };
}

export async function previewEpisodeScriptBatch(cwd: string, expectedRevision: number, rawItems: EpisodeScriptBatchItem[]): Promise<BatchWritePlan> {
  expectedRevision = z.number().int().nonnegative().parse(expectedRevision);
  const document = await readProduction(cwd);
  if (!document) invalid("Production 数据尚未初始化，无法生成批量写入计划", 409, "BATCH_PROJECT_NOT_READY");
  if (document.revision !== expectedRevision) invalid("制作数据已更新，请重新加载后生成批量写入计划", 409, "BATCH_WRITE_REVISION_CONFLICT");
  return buildEpisodeScriptPlan(document, expectedRevision, rawItems).plan;
}

export async function applyEpisodeScriptBatch(cwd: string, rawInput: EpisodeScriptBatchApplyInput, actor?: BatchActor | null): Promise<EpisodeScriptBatchApplyResult> {
  const input = episodeScriptApplyInputSchema.parse(rawInput);
  const scope = await batchStore.resolveScope(cwd, actor);
  const document = await readProduction(scope.cwd);
  if (!document) invalid("Production 数据尚未初始化，无法应用批量写入", 409, "BATCH_PROJECT_NOT_READY");
  const existing = await batchStore.findByRequestId(scope, input.requestId);
  if (existing) {
    const existingHash = computeExistingPlanHash(existing, input.expectedRevision, input.items);
    if (input.planHash !== existing.planHash || existingHash !== existing.planHash) invalid("相同 requestId 已用于不同批量写入计划", 409, "BATCH_IDEMPOTENCY_CONFLICT");
    if (existing.status === "completed") return { applied: true, batch: existing, productionRevision: document.revision, idempotent: true };
    if (existing.status !== "queued" || existing.scheduleStatus === "terminated") {
      return { applied: false, batch: existing, productionRevision: document.revision, idempotent: true };
    }
    if (document.revision === input.expectedRevision) {
      const internal = buildEpisodeScriptPlan(document, input.expectedRevision, input.items);
      if (internal.plan.planHash !== existing.planHash) invalid("相同 requestId 已用于不同批量写入计划", 409, "BATCH_IDEMPOTENCY_CONFLICT");
      if (internal.plan.summary.conflict || internal.plan.summary.invalid) {
        const failed = await batchStore.failWrite(scope, existing.batchId, existing.revision, "BATCH_WRITE_PLAN_BLOCKED").catch(() => existing);
        return { applied: false, batch: failed, plan: internal.plan, productionRevision: document.revision, idempotent: true };
      }
      return executePlan(scope, existing, internal, input.expectedRevision, true);
    }
    if (batchAppliedToProduction(existing, document)) {
      const completed = await completeOrReload(scope, existing);
      return { applied: true, batch: completed, productionRevision: document.revision, idempotent: true };
    }
    const failed = await batchStore.failWrite(scope, existing.batchId, existing.revision, "BATCH_WRITE_REVISION_CONFLICT").catch(() => existing);
    return { applied: false, batch: failed, productionRevision: document.revision, idempotent: true };
  }
  if (document.revision !== input.expectedRevision) invalid("制作数据已更新，请重新加载后应用批量写入", 409, "BATCH_WRITE_REVISION_CONFLICT");
  const internal = buildEpisodeScriptPlan(document, input.expectedRevision, input.items);
  if (input.planHash !== internal.plan.planHash) invalid("批量写入计划已变化，请重新预览后提交", 409, "BATCH_WRITE_PLAN_MISMATCH");
  if (internal.plan.summary.conflict || internal.plan.summary.invalid) {
    return { applied: false, plan: internal.plan, productionRevision: document.revision, idempotent: false };
  }
  const created = await batchStore.create(scope, {
    requestId: input.requestId,
    operationType: "write",
    operationKind: episodeScriptBatchOperationKind,
    concurrency: batchWriteConcurrency,
    items: internal.draftItems,
  });
  if (created.batch.planHash !== internal.plan.planHash) invalid("BatchStore 计划指纹不一致，请先恢复批次记录", 503, "BATCH_STORE_PLAN_MISMATCH");
  if (created.reused) {
    const replayHash = computeExistingPlanHash(created.batch, input.expectedRevision, input.items);
    if (replayHash !== created.batch.planHash) invalid("相同 requestId 已用于不同批量写入计划", 409, "BATCH_IDEMPOTENCY_CONFLICT");
    if (created.batch.status === "completed") return { applied: true, batch: created.batch, productionRevision: document.revision, idempotent: true };
    if (created.batch.status !== "queued" || created.batch.scheduleStatus === "terminated") return { applied: false, batch: created.batch, productionRevision: document.revision, idempotent: true };
  }
  return executePlan(scope, created.batch, internal, input.expectedRevision, created.reused);
}
