import { approvalEventSchema, type ApprovalAction, type ApprovalEvent, type ApprovalState, type ApprovalTargetType, type GovernanceFile } from "@solodrama/production";
import { readProduction } from "@/utils/production/store";
import { hashCanonical } from "@/utils/production/canvasBridge";
import { approvalEventInputSchema, approvalListQuerySchema, type ApprovalEventInput, type ApprovalListQuery } from "./schema";
import { deliverySnapshotHash, resolveApprovalTarget } from "./hash";
import { getReviewPackageSnapshot } from "../reviewPackage";
import { assertApprovalAuthority, governanceActorForBudget, type GovernanceActor } from "./actor";
import { mutateGovernanceFile, readGovernanceFile, resolveGovernanceScope, type GovernanceScope } from "./store";

type ApprovalSubmissionResult = {
  event: ApprovalEvent;
  effective: ApprovalState;
  reused: boolean;
  governanceRevision: number;
};

type ApprovalListResult = {
  governanceRevision: number;
  productionRevision: number | null;
  target?: ApprovalState;
  events: ApprovalEvent[];
};

function invalid(message: string, status = 400, code?: string): never {
  throw Object.assign(new Error(message), { status, ...(code ? { code } : {}) });
}

function actionStatus(action: ApprovalAction): ApprovalState["status"] {
  if (action === "request") return "pending";
  if (action === "approve") return "approved";
  if (action === "reject") return "rejected";
  return "revoked";
}

function assertActionAllowed(action: ApprovalAction, previous: ApprovalEvent | undefined) {
  const status = previous ? actionStatus(previous.action) : "not_requested";
  if (action === "revoke" && !["approved", "pending"].includes(status)) {
    invalid("只有待审批或已批准的审批可以撤销", 409, "APPROVAL_ACTION_INVALID");
  }
  if (action === "reject" && !["pending", "approved"].includes(status)) {
    invalid("只有待审批或已批准的审批可以驳回", 409, "APPROVAL_ACTION_INVALID");
  }
}

function requestHash(input: ApprovalEventInput, scope: GovernanceScope, actor: GovernanceActor) {
  return hashCanonical({
    operationId: input.operationId,
    requestId: input.requestId ?? null,
    projectId: scope.projectId,
    tenantId: scope.tenantId,
    targetType: input.targetType,
    targetId: input.targetId ?? null,
    expectedProductionRevision: input.expectedProductionRevision,
    expectedTargetHash: input.expectedTargetHash,
    action: input.action,
    comment: input.comment ?? null,
    source: input.source ?? "api",
    actorId: actor.id,
    actorRole: actor.role,
    actorSource: actor.source,
  });
}

function includeHistory(value: ApprovalListQuery["includeHistory"]) {
  return value !== false && value !== "false";
}

function stateFromEvents(
  events: ApprovalEvent[],
  targetType: ApprovalTargetType,
  targetId: string | null,
  productionRevision: number,
  targetRevision: number | null,
  targetHash: string,
  showHistory: boolean,
): ApprovalState {
  const current = events.filter(event => event.productionRevision === productionRevision && event.targetHash === targetHash);
  const latest = current.at(-1) ?? null;
  return {
    targetType,
    targetId,
    productionRevision,
    targetRevision,
    targetHash,
    status: latest ? actionStatus(latest.action) : events.length ? "stale" : "not_requested",
    effectiveEvent: latest,
    events: showHistory ? events : current,
    historicalEventCount: events.length - current.length,
  };
}

type ResolvedApprovalTarget = {
  targetRevision: number | null;
  targetHash: string;
  productionRevision: number;
};

async function resolveApprovalTargetForGovernance(
  scope: GovernanceScope,
  document: Awaited<ReturnType<typeof readProduction>>,
  file: GovernanceFile,
  targetType: ApprovalTargetType,
  targetId: string | null,
): Promise<ResolvedApprovalTarget> {
  if (!document) invalid("Production 数据不存在，无法确认审批目标", 409, "APPROVAL_PRODUCTION_NOT_READY");
  if (targetType === "delivery") {
    if (!targetId) invalid("Delivery 审批必须提供 targetId", 400, "APPROVAL_TARGET_REQUIRED");
    const record = file.deliveryRecords.find(item => item.id === targetId) ?? invalid("Delivery 记录不存在", 404, "APPROVAL_TARGET_NOT_FOUND");
    return {
      targetRevision: record.revision,
      targetHash: deliverySnapshotHash(record),
      productionRevision: record.registeredProductionRevision ?? record.sourceProductionRevision,
    };
  }
  if (targetType === "reviewPackage") {
    const packageDirectory = targetId ?? "09-发行/短剧提审包";
    const snapshot = await getReviewPackageSnapshot(scope.cwd, packageDirectory);
    return {
      targetRevision: null,
      targetHash: hashCanonical({
        packageDirectory: snapshot.packageDirectory,
        manifestSha256: snapshot.manifestSha256,
        rights: snapshot.rights,
        titleConfirmation: snapshot.titleConfirmation,
        requirements: snapshot.requirements,
      }),
      productionRevision: document.revision,
    };
  }
  const resolved = await resolveApprovalTarget(scope.cwd, document, targetType, targetId);
  return { targetRevision: resolved.targetRevision, targetHash: resolved.targetHash, productionRevision: document.revision };
}

function eventsForTarget(file: GovernanceFile, targetType: ApprovalTargetType, targetId: string | null) {
  return file.approvalEvents.filter(event => event.targetType === targetType && event.targetId === targetId);
}

function staleReplayState(file: GovernanceFile, event: ApprovalEvent, productionRevision: number | null): ApprovalState {
  const events = eventsForTarget(file, event.targetType, event.targetId);
  return {
    targetType: event.targetType,
    targetId: event.targetId,
    productionRevision: productionRevision ?? event.productionRevision,
    targetRevision: event.targetRevision,
    targetHash: event.targetHash,
    status: "stale",
    effectiveEvent: null,
    events,
    historicalEventCount: events.length,
  };
}

export async function getApprovalList(cwd: string, rawQuery: unknown, actor: GovernanceActor | null): Promise<ApprovalListResult> {
  if (!actor) invalid("审批查询需要服务端身份", 403, "APPROVAL_ACTOR_REQUIRED");
  const query = approvalListQuerySchema.parse(rawQuery);
  const scope = await resolveGovernanceScope(cwd, governanceActorForBudget(actor));
  const loaded = await readGovernanceFile(scope);
  const showHistory = includeHistory(query.includeHistory);
  if (!query.targetType) {
    const events = query.targetId
      ? loaded.file.approvalEvents.filter(event => event.targetId === query.targetId)
      : loaded.file.approvalEvents;
    const document = await readProduction(scope.cwd);
    return { governanceRevision: loaded.file.revision, productionRevision: document?.revision ?? null, events };
  }
  const document = await readProduction(scope.cwd);
  if (!document) invalid("Production 数据不存在，无法确认审批目标", 409, "APPROVAL_PRODUCTION_NOT_READY");
  const targetId = query.targetId ?? null;
  const resolved = await resolveApprovalTargetForGovernance(scope, document, loaded.file, query.targetType, targetId);
  const events = eventsForTarget(loaded.file, query.targetType, targetId);
  return {
    governanceRevision: loaded.file.revision,
    productionRevision: resolved.productionRevision,
    target: stateFromEvents(events, query.targetType, targetId, resolved.productionRevision, resolved.targetRevision, resolved.targetHash, showHistory),
    events: showHistory ? events : events.filter(event => event.productionRevision === resolved.productionRevision && event.targetHash === resolved.targetHash),
  };
}

export async function recordApprovalEvent(cwd: string, rawInput: unknown, actor: GovernanceActor | null): Promise<ApprovalSubmissionResult> {
  if (!actor) invalid("正式审批操作需要服务端身份", 403, "APPROVAL_ACTOR_REQUIRED");
  const input = approvalEventInputSchema.parse(rawInput);
  assertApprovalAuthority(actor, input.action);
  const scope = await resolveGovernanceScope(cwd, governanceActorForBudget(actor));
  const hash = requestHash(input, scope, actor);
  const loaded = await readGovernanceFile(scope);
  const previous = loaded.file.approvalEvents.find(event => event.operationId === input.operationId);
  if (previous) {
    if (previous.requestHash !== hash) invalid("相同 operationId 已用于不同审批请求", 409, "APPROVAL_IDEMPOTENCY_CONFLICT");
    const document = await readProduction(scope.cwd).catch(() => null);
    let effective = staleReplayState(loaded.file, previous, document?.revision ?? null);
    if (document) {
      try {
        const resolved = await resolveApprovalTargetForGovernance(scope, document, loaded.file, previous.targetType, previous.targetId);
        effective = stateFromEvents(eventsForTarget(loaded.file, previous.targetType, previous.targetId), previous.targetType, previous.targetId, resolved.productionRevision, resolved.targetRevision, resolved.targetHash, true);
      } catch { /* 目标已变化或移除时保留 stale 派生状态。 */ }
    }
    return { event: previous, effective, reused: true, governanceRevision: loaded.file.revision };
  }

  const document = await readProduction(scope.cwd);
  if (!document) invalid("Production 数据不存在，无法记录审批事件", 409, "APPROVAL_PRODUCTION_NOT_READY");
  const targetId = input.targetId ?? null;
  const resolved = await resolveApprovalTargetForGovernance(scope, document, loaded.file, input.targetType, targetId);
  if (document.revision !== resolved.productionRevision || resolved.productionRevision !== input.expectedProductionRevision) {
    invalid("Production revision 已变化，请重新加载后再审批", 409, "APPROVAL_REVISION_CONFLICT");
  }
  if (resolved.targetHash !== input.expectedTargetHash) invalid("审批目标内容已变化，请重新加载后再审批", 409, "APPROVAL_TARGET_CHANGED");

  let created: ApprovalEvent | undefined;
  let effective: ApprovalState | undefined;
  const result = await mutateGovernanceFile(scope, async (current, context) => {
    const duplicate = current.approvalEvents.find(event => event.operationId === input.operationId);
    if (duplicate) {
      if (duplicate.requestHash !== hash) invalid("相同 operationId 已用于不同审批请求", 409, "APPROVAL_IDEMPOTENCY_CONFLICT");
      created = duplicate;
      return null;
    }
    const latestProduction = await readProduction(scope.cwd);
    if (!latestProduction || latestProduction.revision !== resolved.productionRevision) {
      invalid("Production revision 已变化，请重新加载后再审批", 409, "APPROVAL_REVISION_CONFLICT");
    }
    const previousCurrent = eventsForTarget(current, input.targetType, targetId)
      .filter(event => event.productionRevision === resolved.productionRevision && event.targetHash === resolved.targetHash)
      .at(-1);
    assertActionAllowed(input.action, previousCurrent);
    const event = approvalEventSchema.parse({
      id: crypto.randomUUID(),
      projectId: scope.projectId,
      tenantId: scope.tenantId,
      operationId: input.operationId,
      requestHash: hash,
      targetType: input.targetType,
      targetId,
      productionRevision: document.revision,
      targetRevision: resolved.targetRevision,
      targetHash: resolved.targetHash,
      action: input.action,
      ...(input.comment ? { comment: input.comment } : {}),
      actorId: actor.id,
      actorRole: actor.role,
      actorSource: actor.source,
      source: input.source ?? "api",
      ...(previousCurrent ? { relatedEventId: previousCurrent.id } : {}),
      createdAt: context.now,
    });
    created = event;
    const next = structuredClone(current) as GovernanceFile;
    next.approvalEvents.push(event);
    effective = stateFromEvents(eventsForTarget(next, input.targetType, targetId), input.targetType, targetId, resolved.productionRevision, resolved.targetRevision, resolved.targetHash, true);
    return next;
  });

  if (!created) invalid("审批事件写入失败", 503, "GOVERNANCE_STORE_INVALID");
  if (!effective) {
    effective = stateFromEvents(eventsForTarget(result.file, input.targetType, targetId), input.targetType, targetId, resolved.productionRevision, resolved.targetRevision, resolved.targetHash, true);
  }
  return { event: created, effective, reused: result.written === false, governanceRevision: result.file.revision };
}
