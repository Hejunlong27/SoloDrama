import { createHash } from "node:crypto";
import { extname } from "node:path";
import {
  normalizeProjectBudgetCurrency,
  productionExportProfileSchema,
  deliveryRecordSchema,
  deliveryTransitionSchema,
  type ApprovalEffectiveStatus,
  type DeliveryCostReference,
  type DeliveryRecord,
  type DeliveryStatus,
  type DeliveryTransition,
  type ProductionDocument,
  type ProductionExportProfile,
  type ProjectBudgetLedgerEntry,
  type QcRunStatus,
} from "@solodrama/production";
import { mutateProduction, readProduction } from "@/utils/production/store";
import { exportProduction, inspectWorkspaceFile, ProductionExportQcError, type ProductionExportQc } from "@/utils/production/export";
import { getReviewPackageSnapshot, type ReviewPackageSnapshot } from "@/utils/production/reviewPackage";
import { readProjectBudget, resolveProjectBudgetScope } from "@/utils/projectBudget/store";
import { decimalToMicros, microsToDecimal } from "@/utils/projectBudget/state";
import { assertApprovalAuthority, governanceActorForBudget, type GovernanceActor } from "./actor";
import { hashWorkspaceFile, productionDocumentHash, resolveApprovalTarget, selectedTakeSnapshots, selectionHash, timelineHash, deliverySnapshotHash } from "./hash";
import { mutateGovernanceFile, readGovernanceFile, resolveGovernanceScope, type GovernanceScope } from "./store";
import { deliveryDeliverInputSchema, deliveryExportInputSchema, deliveryListQuerySchema, type DeliveryDeliverInput, type DeliveryExportInput } from "./deliverySchema";
import { defaultQcReviewPackageDirectory, runProjectQc, type QcRunResult } from "../qc/engine";

export type DeliveryBlocker = {
  code: string;
  message: string;
  targetId?: string;
};

export type DeliveryApprovalSummary = {
  status: ApprovalEffectiveStatus;
  eventId: string | null;
};

export type DeliveryView = {
  delivery: DeliveryRecord;
  effectiveStatus: DeliveryStatus;
  blockers: DeliveryBlocker[];
  transitions: DeliveryTransition[];
  approval: DeliveryApprovalSummary;
  qcEffectiveStatus: QcRunStatus | "stale" | null;
  currentProductionRevision: number | null;
  governanceRevision: number;
};

export type DeliveryExportResult = {
  delivery: DeliveryView;
  reused: boolean;
  governanceRevision: number;
};

export type DeliveryListResult = {
  governanceRevision: number;
  productionRevision: number | null;
  total: number;
  offset: number;
  limit: number;
  deliveries: DeliveryView[];
};

export type DeliveryDeliverResult = DeliveryExportResult;
function invalid(message: string, status = 400, code?: string): never {
  throw Object.assign(new Error(message), { status, ...(code ? { code } : {}) });
}

function approvalStatus(action: string): ApprovalEffectiveStatus {
  if (action === "approve") return "approved";
  if (action === "reject") return "rejected";
  if (action === "revoke") return "revoked";
  return "pending";
}

function hashCanonicalValue(value: unknown) {
  const canonical = (input: unknown): unknown => {
    if (Array.isArray(input)) return input.map(canonical);
    if (!input || typeof input !== "object") return input;
    return Object.fromEntries(Object.entries(input as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, item]) => [key, canonical(item)]));
  };
  return createHash("sha256").update(JSON.stringify(canonical(value))).digest("hex");
}

function deliveryRequestHash(input: DeliveryExportInput, scope: GovernanceScope, actor: GovernanceActor) {
  return hashCanonicalValue({
    operationId: input.operationId,
    requestId: input.requestId ?? null,
    projectId: scope.projectId,
    tenantId: scope.tenantId,
    expectedProductionRevision: input.expectedProductionRevision,
    outputPath: input.outputPath,
    exportProfile: input.exportProfile ?? null,
    registerAsset: input.registerAsset !== false,
    actorId: actor.id,
    actorRole: actor.role,
    actorSource: actor.source,
  });
}

function deliverRequestHash(input: DeliveryDeliverInput, scope: GovernanceScope, actor: GovernanceActor) {
  return hashCanonicalValue({
    operationId: input.operationId,
    requestId: input.requestId ?? null,
    projectId: scope.projectId,
    tenantId: scope.tenantId,
    deliveryId: input.deliveryId,
    expectedDeliveryRevision: input.expectedDeliveryRevision,
    note: input.note?.trim() || null,
    actorId: actor.id,
    actorRole: actor.role,
    actorSource: actor.source,
  });
}

function effectiveExportProfile(document: ProductionDocument, outputPath: string, input?: ProductionExportProfile) {
  const extension = extname(outputPath).toLowerCase();
  if (extension !== ".mp4" && extension !== ".mov") invalid("成片输出必须为 MP4 或 MOV 路径", 400, "DELIVERY_OUTPUT_INVALID");
  const format = extension === ".mov" ? "mov" as const : "mp4" as const;
  if (input?.format && input.format !== format) invalid("导出格式与输出文件扩展名不一致", 400, "DELIVERY_FORMAT_MISMATCH");
  return productionExportProfileSchema.parse({
    version: input?.version ?? "production-export-v1",
    width: input?.width ?? document.output.width,
    height: input?.height ?? document.output.height,
    fps: input?.fps ?? document.output.fps,
    format: input?.format ?? format,
    requireAudio: input?.requireAudio ?? false,
    requireSubtitle: input?.requireSubtitle ?? false,
  });
}

function deliveryTarget(document: ProductionDocument) {
  const episodeIds = document.episodes.map(episode => episode.id);
  const shotIds = document.episodes.flatMap(episode => episode.scenes).flatMap(scene => scene.shots).map(shot => shot.id);
  const selectedTakes = selectedTakeSnapshots(document).map(item => ({ shotId: item.shotId, takeId: item.takeId, assetId: item.assetId }));
  if (episodeIds.length > 1000 || shotIds.length > 5000 || selectedTakes.length > 5000) {
    invalid("交付目标数量超过治理记录上限，请拆分交付范围", 413, "DELIVERY_TARGET_TOO_LARGE");
  }
  return { episodeIds, shotIds, selectedTakes };
}

async function inspectReviewPackage(scope: GovernanceScope, packageDirectory = defaultQcReviewPackageDirectory) {
  const snapshot = await getReviewPackageSnapshot(scope.cwd, packageDirectory);
  const rightsHash = snapshot.rights.path ? await hashWorkspaceFile(scope.cwd, snapshot.rights.path) : null;
  const titleHash = snapshot.titleConfirmation.path ? await hashWorkspaceFile(scope.cwd, snapshot.titleConfirmation.path) : null;
  const rightsValid = snapshot.rights.status === "verified"
    && !snapshot.rights.verificationStale
    && Boolean(snapshot.rights.path)
    && rightsHash === snapshot.rights.fileHash;
  const titlePolicy = snapshot.requirements.materialPolicy.titleConfirmation;
  const titleReady = titlePolicy === "verified"
    ? snapshot.titleConfirmation.status === "verified"
    : ["unsigned", "provided", "verified"].includes(snapshot.titleConfirmation.status);
  const titleHashValid = titlePolicy !== "verified"
    || (Boolean(snapshot.titleConfirmation.path) && titleHash === snapshot.titleConfirmation.fileHash);
  const valid = snapshot.exists && snapshot.requirements.ready && rightsValid && titleReady && !snapshot.titleConfirmation.verificationStale && titleHashValid;
  const status = !snapshot.exists
    ? "missing" as const
    : snapshot.rights.status === "rejected" || snapshot.titleConfirmation.status === "rejected"
      ? "rejected" as const
      : valid ? "valid" as const : "stale" as const;
  return { snapshot, rightsHash, titleHash, valid, status };
}

function costAmountForStatus(entry: ProjectBudgetLedgerEntry) {
  if (entry.status === "estimated") return entry.estimatedAmount;
  if (entry.status === "reserved") return entry.reservedAmount;
  if (entry.status === "settled") return entry.settledAmount;
  if (entry.status === "released") return entry.releasedAmount;
  return undefined;
}

async function deliveryCostReferences(scope: GovernanceScope, actor: GovernanceActor, target: DeliveryRecord["target"]): Promise<DeliveryCostReference[]> {
  const episodeIds = new Set(target.episodeIds);
  const shotIds = new Set(target.shotIds);
  if (!episodeIds.size && !shotIds.size) return [];
  const budgetScope = await resolveProjectBudgetScope(scope.cwd, governanceActorForBudget(actor));
  const budget = await readProjectBudget(budgetScope);
  const groups = new Map<string, { operationId: string; currency: string; status: ProjectBudgetLedgerEntry["status"]; entries: ProjectBudgetLedgerEntry[] }>();
  for (const entry of budget.file.ledger) {
    const related = (entry.episodeId && episodeIds.has(entry.episodeId)) || (entry.shotId && shotIds.has(entry.shotId));
    if (!related) continue;
    const currency = normalizeProjectBudgetCurrency(entry.currency);
    const key = `${entry.operationId}|${currency}|${entry.status}`;
    const group = groups.get(key);
    if (group) group.entries.push(entry);
    else groups.set(key, { operationId: entry.operationId, currency, status: entry.status, entries: [entry] });
  }
  const references: DeliveryCostReference[] = [];
  for (const group of groups.values()) {
    let amountMissing = false;
    let total = 0n;
    // ACT: 汇总同一 operationId、币种、状态下的已知金额；任何一笔缺失时保持 null，绝不按 0 处理。
    for (const entry of group.entries) {
      const amount = costAmountForStatus(entry);
      if (amount === undefined) { amountMissing = true; continue; }
      total += decimalToMicros(amount);
    }
    const amount = amountMissing ? null : microsToDecimal(total);
    for (let index = 0; index < group.entries.length; index += 1000) {
      references.push({
        operationId: group.operationId,
        ledgerEntryIds: group.entries.slice(index, index + 1000).map(entry => entry.id),
        currency: group.currency,
        status: group.status,
        amount,
      });
      if (references.length > 5000) invalid("关联费用流水超过交付记录上限", 413, "DELIVERY_COST_REFERENCE_LIMIT");
    }
  }
  return references;
}
function qcSummary(run: QcRunResult["run"]) {
  return {
    status: run.status,
    ruleSetVersion: run.ruleSetVersion,
    blockingCount: run.findings.filter(item => item.severity === "blocking").length,
    warningCount: run.findings.filter(item => item.severity === "warning").length,
  };
}

function qcExportError(result: QcRunResult, details: { deliveryId?: string } = {}) {
  const blockers = result.run.findings.filter(item => item.severity === "blocking")
    .map(item => ({ code: item.code, message: item.message, ...(item.targetId ? { targetId: item.targetId } : {}) }));
  const warnings = result.run.findings.filter(item => item.severity === "warning")
    .map(item => ({ code: item.code, message: item.message, ...(item.targetId ? { targetId: item.targetId } : {}) }));
  const qc: ProductionExportQc = {
    ready: false,
    mode: "formal",
    checkedRevision: result.run.productionRevision,
    checkedAt: result.run.checkedAt,
    blockers,
    warnings,
  };
  return new ProductionExportQcError(qc, {
    code: "DELIVERY_QC_BLOCKED",
    qcRunId: result.run.id,
    ...(details.deliveryId ? { deliveryId: details.deliveryId } : {}),
  });
}

function sourceHashWithoutRegisteredOutput(document: ProductionDocument, record: DeliveryRecord) {
  if (record.registeredProductionRevision === null || !record.output.assetId) return productionDocumentHash(document);
  // ACT: 登记正式导出 Asset 会推进 Production revision；校验源内容时仅排除本次输出 Asset，避免把自身登记误判为内容变化。
  return productionDocumentHash({ ...document, assets: document.assets.filter(asset => asset.id !== record.output.assetId) });
}

function currentApproval(file: Awaited<ReturnType<typeof readGovernanceFile>>["file"], record: DeliveryRecord, productionRevision: number) {
  const events = file.approvalEvents.filter(event => event.targetType === "delivery" && event.targetId === record.id);
  const targetHash = deliverySnapshotHash(record);
  const currentEvents = events.filter(event => event.productionRevision === productionRevision && event.targetHash === targetHash);
  const latest = currentEvents.at(-1);
  return {
    status: latest ? approvalStatus(latest.action) : events.length ? "stale" as const : "not_requested" as const,
    eventId: latest?.id ?? null,
  };
}

async function buildDeliveryView(
  scope: GovernanceScope,
  file: Awaited<ReturnType<typeof readGovernanceFile>>["file"],
  record: DeliveryRecord,
  document: ProductionDocument | null,
  governanceRevision: number,
): Promise<DeliveryView> {
  const transitions = file.deliveryTransitions.filter(transition => transition.deliveryId === record.id);
  const targetRevision = record.registeredProductionRevision ?? record.sourceProductionRevision;
  const approval = currentApproval(file, record, targetRevision);
  if (["delivered", "rejected", "revoked"].includes(record.status)) {
    return {
      delivery: record,
      effectiveStatus: record.status,
      blockers: [],
      transitions,
      approval: { status: approval.status, eventId: approval.eventId },
      qcEffectiveStatus: file.qcRuns.find(run => run.id === record.qcRunId)?.status ?? null,
      currentProductionRevision: document?.revision ?? null,
      governanceRevision,
    };
  }

  const blockers: DeliveryBlocker[] = [];
  let qcEffectiveStatus: QcRunStatus | "stale" | null = null;
  if (!document) {
    blockers.push({ code: "production_missing", message: "当前项目没有可核验的 Production 数据", targetId: "production" });
  } else {
    if (document.revision !== targetRevision) {
      blockers.push({ code: "production_revision_changed", message: "Production revision 已变化，当前交付记录不再对应当前版本", targetId: "production" });
    }
    if (sourceHashWithoutRegisteredOutput(document, record) !== record.sourceHash) {
      blockers.push({ code: "production_source_changed", message: "Production 源内容已变化，当前交付记录已失效", targetId: "production" });
    }
    if (timelineHash(document) !== record.timelineHash) {
      blockers.push({ code: "timeline_changed", message: "时间轴已变化，当前交付记录已失效", targetId: "timeline" });
    }
    if (selectionHash(document) !== record.selectionHash) {
      blockers.push({ code: "selection_changed", message: "Take 采用状态已变化，当前交付记录已失效", targetId: "production" });
    }
    const currentProductionHash = (await resolveApprovalTarget(scope.cwd, document, "production", null)).targetHash;
    const qcRun = file.qcRuns.find(run => run.id === record.qcRunId);
    if (!qcRun) {
      qcEffectiveStatus = "stale";
      blockers.push({ code: "delivery_qc_missing", message: "交付记录引用的 QC Run 不存在", targetId: record.qcRunId });
    } else if (qcRun.status !== "passed") {
      qcEffectiveStatus = qcRun.status;
      blockers.push({ code: "delivery_qc_blocked", message: "交付记录引用的 QC Run 未通过", targetId: qcRun.id });
    } else if (qcRun.productionRevision !== targetRevision || qcRun.sourceHash !== currentProductionHash) {
      qcEffectiveStatus = "stale";
      blockers.push({ code: "delivery_qc_stale", message: "Production 或素材 Hash 已变化，交付记录引用的 QC Run 已失效", targetId: qcRun.id });
    } else {
      qcEffectiveStatus = qcRun.status;
    }
  }
  const outputHash = await hashWorkspaceFile(scope.cwd, record.output.path);
  if (!outputHash) blockers.push({ code: "delivery_output_missing", message: "正式交付输出文件不存在或不可读", targetId: record.output.path });
  else if (outputHash !== record.output.sha256) blockers.push({ code: "delivery_output_changed", message: "正式交付输出文件 Hash 已变化", targetId: record.output.path });

  const review = await inspectReviewPackage(scope, record.reviewPackage.packageDirectory);
  if (!review.valid) {
    blockers.push({ code: `review_package_${review.status}`, message: "Review Package 当前不满足正式交付条件", targetId: record.reviewPackage.packageDirectory });
  } else if (
    review.snapshot.manifestSha256 !== record.reviewPackage.manifestSha256
    || review.rightsHash !== record.reviewPackage.rightsFileHash
    || review.titleHash !== record.reviewPackage.titleFileHash
  ) {
    blockers.push({ code: "review_package_changed", message: "Review Package 材料或 Hash 已变化，请重新导出并审批", targetId: record.reviewPackage.packageDirectory });
  }

  let effectiveStatus: DeliveryStatus;
  if (blockers.length) effectiveStatus = "stale";
  else if (record.status === "prepared") effectiveStatus = "prepared";
  else if (approval.status === "rejected") effectiveStatus = "rejected";
  else if (approval.status === "revoked") effectiveStatus = "revoked";
  else if (approval.status === "approved") effectiveStatus = "deliveryApproved";
  else effectiveStatus = "deliveryReady";
  return {
    delivery: record,
    effectiveStatus,
    blockers,
    transitions,
    approval: { status: approval.status, eventId: approval.eventId },
    qcEffectiveStatus,
    currentProductionRevision: document?.revision ?? null,
    governanceRevision,
  };
}
function assertDeliveryActor(actor: GovernanceActor | null): GovernanceActor {
  if (!actor) invalid("正式交付操作需要服务端身份", 403, "DELIVERY_ACTOR_REQUIRED");
  return actor;
}

function registerAssetMetadata(document: ProductionDocument, exported: Awaited<ReturnType<typeof exportProduction>>, operationId: string, qcRunId: string) {
  return {
    exportMode: "formal",
    productionRevision: exported.productionRevision,
    deliveryOperationId: operationId,
    timelineSnapshotHash: exported.timelineSnapshotHash,
    selectionSnapshotHash: exported.selectionSnapshotHash,
    outputHash: exported.outputHash,
    width: exported.width,
    height: exported.height,
    fps: exported.fps,
    duration: exported.duration,
    sourceShotIds: exported.clips.flatMap(item => item.shotId ? [item.shotId] : []),
    sourceTakeIds: exported.clips.flatMap(item => item.takeId ? [item.takeId] : []),
    sourceAssetIds: [...new Set(exported.clips.map(item => item.assetId))],
    sourceFiles: exported.sourceFiles,
    selectedTakes: selectedTakeSnapshots(document),
    qcRunId,
  };
}

async function createDeliveryRecord(
  scope: GovernanceScope,
  input: DeliveryExportInput,
  actor: GovernanceActor,
  hash: string,
  sourceDocument: ProductionDocument,
  profile: ProductionExportProfile,
  exported: Awaited<ReturnType<typeof exportProduction>>,
  qc: QcRunResult,
  review: Awaited<ReturnType<typeof inspectReviewPackage>>,
  costReferences: DeliveryCostReference[],
  outputAssetId: string | null,
  registeredRevision: number | null,
  status: DeliveryRecord["status"],
) {
  let created: DeliveryRecord | undefined;
  const result = await mutateGovernanceFile(scope, (current, context) => {
    const duplicate = current.deliveryRecords.find(record => record.operationId === input.operationId);
    if (duplicate) {
      if (duplicate.requestHash !== hash) invalid("相同 operationId 已用于不同交付导出请求", 409, "DELIVERY_IDEMPOTENCY_CONFLICT");
      created = duplicate;
      return null;
    }
    const record = deliveryRecordSchema.parse({
      id: crypto.randomUUID(),
      projectId: scope.projectId,
      tenantId: scope.tenantId,
      operationId: input.operationId,
      requestHash: hash,
      status,
      sourceProductionRevision: sourceDocument.revision,
      registeredProductionRevision: registeredRevision,
      sourceHash: productionDocumentHash(sourceDocument),
      timelineHash: exported.timelineSnapshotHash,
      selectionHash: exported.selectionSnapshotHash,
      output: {
        assetId: outputAssetId,
        path: exported.outputPath,
        mimeType: extname(exported.outputPath).toLowerCase() === ".mov" ? "video/quicktime" : "video/mp4",
        bytes: exported.bytes,
        sha256: exported.outputHash,
        exportedAt: context.now,
      },
      exportProfile: profile,
      target: deliveryTarget(sourceDocument),
      qcRunId: qc.run.id,
      qcSummary: qcSummary(qc.run),
      deliveryApprovalEventId: null,
      reviewPackage: {
        packageDirectory: review.snapshot.packageDirectory,
        manifestSha256: review.snapshot.manifestSha256,
        rightsFileHash: review.rightsHash,
        titleFileHash: review.titleHash,
        status: review.status,
      },
      costReferences,
      supportingArtifacts: [],
      createdBy: actor.id,
      createdAt: context.now,
      deliveredBy: null,
      deliveredAt: null,
      updatedAt: context.now,
      revision: 0,
    });
    created = record;
    const next = structuredClone(current) as typeof current;
    next.deliveryRecords.push(record);
    next.deliveryTransitions.push(deliveryTransitionSchema.parse({
      id: crypto.randomUUID(),
      deliveryId: record.id,
      operationId: `${input.operationId}:created`,
      requestHash: hash,
      fromStatus: null,
      toStatus: status,
      actorId: actor.id,
      actorRole: actor.role,
      actorSource: actor.source,
      createdAt: context.now,
    }));
    return next;
  });
  if (!created) invalid("交付记录写入失败", 503, "GOVERNANCE_STORE_INVALID");
  return { record: created as DeliveryRecord, reused: result.written === false, file: result.file };
}
export async function exportDelivery(cwd: string, rawInput: unknown, actor: GovernanceActor | null, options: { signal?: AbortSignal } = {}): Promise<DeliveryExportResult> {
  const input = deliveryExportInputSchema.parse(rawInput);
  const trustedActor = assertDeliveryActor(actor);
  const scope = await resolveGovernanceScope(cwd, governanceActorForBudget(trustedActor));
  const hash = deliveryRequestHash(input, scope, trustedActor);
  const loaded = await readGovernanceFile(scope);
  const previous = loaded.file.deliveryRecords.find(record => record.operationId === input.operationId);
  if (previous) {
    if (previous.requestHash !== hash) invalid("相同 operationId 已用于不同交付导出请求", 409, "DELIVERY_IDEMPOTENCY_CONFLICT");
    const document = await readProduction(scope.cwd).catch(() => null);
    return {
      delivery: await buildDeliveryView(scope, loaded.file, previous, document, loaded.file.revision),
      reused: true,
      governanceRevision: loaded.file.revision,
    };
  }

  const document = await readProduction(scope.cwd);
  if (!document) invalid("Production 数据不存在，无法导出正式交付物", 409, "DELIVERY_PRODUCTION_NOT_READY");
  if (document.revision !== input.expectedProductionRevision) {
    invalid("Production revision 已变化，请重新加载后再导出", 409, "DELIVERY_REVISION_CONFLICT");
  }
  const profile = effectiveExportProfile(document, input.outputPath, input.exportProfile);
  const existingOutput = await inspectWorkspaceFile(scope.cwd, input.outputPath);
  if (existingOutput.ok) invalid("输出文件已存在，请更换文件名，避免覆盖已有成片", 409, "DELIVERY_OUTPUT_EXISTS");

  const sourceQc = await runProjectQc(scope.cwd, {
    operationId: `delivery-qc:${input.operationId}:source`,
    expectedProductionRevision: document.revision,
    scope: "delivery",
    exportProfile: profile,
  }, trustedActor);
  if (sourceQc.effectiveStatus !== "passed") throw qcExportError(sourceQc);
  const review = await inspectReviewPackage(scope);
  if (!review.valid) invalid("Review Package 当前不满足正式导出条件", 409, "DELIVERY_REVIEW_PACKAGE_NOT_READY");

  const exported = await exportProduction(scope.cwd, input.outputPath, {
    mode: "formal",
    width: profile.width,
    height: profile.height,
    fps: profile.fps,
    requireAudio: profile.requireAudio,
    requireSubtitle: profile.requireSubtitle,
    registerAsset: false,
    signal: options.signal,
  });

  let outputAssetId: string | null = null;
  let registeredRevision: number | null = null;
  let registrationPending = false;
  let finalQc = sourceQc;
  if (input.registerAsset !== false) {
    try {
      const assetId = crypto.randomUUID();
      const saved = await mutateProduction(scope.cwd, document.revision, "delivery:export", latestDocument => {
        latestDocument.assets.push({
          id: assetId,
          type: "video",
          path: exported.outputPath,
          mimeType: extname(exported.outputPath).toLowerCase() === ".mov" ? "video/quicktime" : "video/mp4",
          name: input.outputPath.split(/[\\/]/).at(-1) || "正式交付成片",
          confirmed: false,
          version: 1,
          createdAt: Date.now(),
          metadata: registerAssetMetadata(document, exported, input.operationId, sourceQc.run.id),
        });
      });
      outputAssetId = assetId;
      registeredRevision = saved.revision;
      finalQc = await runProjectQc(scope.cwd, {
        operationId: `delivery-qc:${input.operationId}:registered`,
        expectedProductionRevision: saved.revision,
        scope: "delivery",
        exportProfile: profile,
      }, trustedActor);
    } catch (cause) {
      if (cause instanceof ProductionExportQcError) throw cause;
      const status = (cause as { status?: number } | null)?.status;
      if (status === 409) {
        registrationPending = true;
        outputAssetId = null;
        registeredRevision = null;
        finalQc = sourceQc;
      } else {
        throw cause;
      }
    }
  }

  const finalReview = await inspectReviewPackage(scope);
  if (!finalReview.valid && finalQc.effectiveStatus === "passed") {
    invalid("Review Package 当前不满足正式交付条件", 409, "DELIVERY_REVIEW_PACKAGE_NOT_READY");
  }
  const target = deliveryTarget(document);
  const costReferences = await deliveryCostReferences(scope, trustedActor, target);
  const status: DeliveryRecord["status"] = finalQc.effectiveStatus === "passed" && !registrationPending ? "deliveryReady" : "prepared";
  const created = await createDeliveryRecord(
    scope,
    input,
    trustedActor,
    hash,
    document,
    profile,
    exported,
    finalQc,
    finalReview,
    costReferences,
    outputAssetId,
    registeredRevision,
    status,
  );
  const currentDocument = await readProduction(scope.cwd).catch(() => null);
  const view = await buildDeliveryView(scope, created.file, created.record, currentDocument, created.file.revision);
  if (registrationPending) {
    throw Object.assign(new Error("成片已导出，但登记 Production Asset 时发生版本变化，交付记录已保留为 prepared，请核对后处理"), {
      status: 409,
      code: "DELIVERY_ASSET_REGISTRATION_PENDING",
      deliveryId: created.record.id,
    });
  }
  if (finalQc.effectiveStatus !== "passed") throw qcExportError(finalQc, { deliveryId: created.record.id });
  return { delivery: view, reused: created.reused, governanceRevision: created.file.revision };
}
export async function getDelivery(cwd: string, rawQuery: unknown, actor: GovernanceActor | null): Promise<DeliveryView> {
  const trustedActor = assertDeliveryActor(actor);
  const query = rawQuery as { deliveryId?: unknown };
  if (typeof query.deliveryId !== "string" || !query.deliveryId.trim()) invalid("deliveryId 无效", 400, "DELIVERY_ID_INVALID");
  const scope = await resolveGovernanceScope(cwd, governanceActorForBudget(trustedActor));
  const loaded = await readGovernanceFile(scope);
  const record = loaded.file.deliveryRecords.find(item => item.id === query.deliveryId);
  if (!record) invalid("交付记录不存在", 404, "DELIVERY_NOT_FOUND");
  const document = await readProduction(scope.cwd).catch(() => null);
  return buildDeliveryView(scope, loaded.file, record, document, loaded.file.revision);
}

export async function listDeliveries(cwd: string, rawQuery: unknown, actor: GovernanceActor | null): Promise<DeliveryListResult> {
  const trustedActor = assertDeliveryActor(actor);
  const query = deliveryListQuerySchema.parse(rawQuery);
  const scope = await resolveGovernanceScope(cwd, governanceActorForBudget(trustedActor));
  const loaded = await readGovernanceFile(scope);
  const document = await readProduction(scope.cwd).catch(() => null);
  const records = [...loaded.file.deliveryRecords]
    .sort((left, right) => right.createdAt - left.createdAt || right.id.localeCompare(left.id));
  const page = records.slice(query.offset, query.offset + query.limit);
  const deliveries = await Promise.all(page.map(record => buildDeliveryView(scope, loaded.file, record, document, loaded.file.revision)));
  return {
    governanceRevision: loaded.file.revision,
    productionRevision: document?.revision ?? null,
    total: records.length,
    offset: query.offset,
    limit: query.limit,
    deliveries,
  };
}

export async function deliverProject(cwd: string, rawInput: unknown, actor: GovernanceActor | null): Promise<DeliveryDeliverResult> {
  const input = deliveryDeliverInputSchema.parse(rawInput);
  const trustedActor = assertDeliveryActor(actor);
  assertApprovalAuthority(trustedActor, "approve");
  const scope = await resolveGovernanceScope(cwd, governanceActorForBudget(trustedActor));
  const hash = deliverRequestHash(input, scope, trustedActor);
  const loaded = await readGovernanceFile(scope);
  const previousTransition = loaded.file.deliveryTransitions.find(transition => transition.operationId === input.operationId);
  if (previousTransition) {
    if (previousTransition.requestHash !== hash) invalid("相同 operationId 已用于不同交付请求", 409, "DELIVERY_IDEMPOTENCY_CONFLICT");
    const record = loaded.file.deliveryRecords.find(item => item.id === input.deliveryId);
    if (!record) invalid("交付记录不存在", 404, "DELIVERY_NOT_FOUND");
    const document = await readProduction(scope.cwd).catch(() => null);
    return { delivery: await buildDeliveryView(scope, loaded.file, record, document, loaded.file.revision), reused: true, governanceRevision: loaded.file.revision };
  }

  let delivered: DeliveryRecord | undefined;
  const result = await mutateGovernanceFile(scope, async (current, context) => {
    const duplicate = current.deliveryTransitions.find(transition => transition.operationId === input.operationId);
    if (duplicate) {
      if (duplicate.requestHash !== hash) invalid("相同 operationId 已用于不同交付请求", 409, "DELIVERY_IDEMPOTENCY_CONFLICT");
      delivered = current.deliveryRecords.find(record => record.id === input.deliveryId);
      return null;
    }
    const record = current.deliveryRecords.find(item => item.id === input.deliveryId);
    if (!record) invalid("交付记录不存在", 404, "DELIVERY_NOT_FOUND");
    if (record.revision !== input.expectedDeliveryRevision) invalid("交付记录已更新，请重新加载后再交付", 409, "DELIVERY_REVISION_CONFLICT");
    if (record.status === "delivered") invalid("该交付记录已经完成正式交付，不能重复执行", 409, "DELIVERY_ALREADY_COMPLETED");
    if (record.status === "rejected" || record.status === "revoked") invalid("该交付记录已终止，不能继续交付", 409, "DELIVERY_STATUS_INVALID");
    const document = await readProduction(scope.cwd).catch(() => null);
    const view = await buildDeliveryView(scope, current, record, document, current.revision);
    if (view.effectiveStatus === "stale") {
      const reasons = view.blockers.map(item => item.message).join("；") || "交付记录已失效";
      invalid(`当前交付记录已失效：${reasons}`, 409, "DELIVERY_STALE");
    }
    if (view.effectiveStatus === "prepared") invalid("交付记录仍在准备阶段，请先恢复 Asset 登记或重新导出", 409, "DELIVERY_PREPARED");
    if (view.approval.status !== "approved" || !view.approval.eventId) {
      invalid("正式交付需要当前交付快照的有效管理员批准", 409, "DELIVERY_APPROVAL_REQUIRED");
    }
    const now = context.now;
    const next = structuredClone(current) as typeof current;
    const nextRecord = next.deliveryRecords.find(item => item.id === record.id)!;
    nextRecord.status = "delivered";
    nextRecord.deliveryApprovalEventId = view.approval.eventId;
    nextRecord.deliveredBy = trustedActor.id;
    nextRecord.deliveredAt = now;
    nextRecord.updatedAt = now;
    nextRecord.revision += 1;
    next.deliveryTransitions.push(deliveryTransitionSchema.parse({
      id: crypto.randomUUID(),
      deliveryId: nextRecord.id,
      operationId: input.operationId,
      requestHash: hash,
      fromStatus: view.effectiveStatus,
      toStatus: "delivered",
      actorId: trustedActor.id,
      actorRole: trustedActor.role,
      actorSource: trustedActor.source,
      ...(input.note?.trim() ? { reason: input.note.trim() } : {}),
      createdAt: now,
    }));
    delivered = nextRecord;
    return next;
  });
  const finalRecord = delivered ?? result.file.deliveryRecords.find(item => item.id === input.deliveryId);
  if (!finalRecord) invalid("交付记录写入失败", 503, "GOVERNANCE_STORE_INVALID");
  const document = await readProduction(scope.cwd).catch(() => null);
  return {
    delivery: await buildDeliveryView(scope, result.file, finalRecord, document, result.file.revision),
    reused: result.written === false,
    governanceRevision: result.file.revision,
  };
}