import { randomUUID } from "node:crypto";
import {
  normalizeProjectBudgetCurrency,
  projectBudgetLedgerEntrySchema,
  type ProjectBudgetFile,
  type ProjectBudgetLedgerEntry,
  type ProjectBudgetLedgerStatus,
  type ProjectBudgetSummary,
} from "@solodrama/production";
import {
  projectBudgetReconcileInputSchema,
  projectBudgetReleaseInputSchema,
  projectBudgetReserveInputSchema,
  projectBudgetSettleInputSchema,
  projectBudgetUnknownReserveInputSchema,
  type ProjectBudgetReconcileInput,
  type ProjectBudgetReleaseInput,
  type ProjectBudgetReserveInput,
  type ProjectBudgetSettleInput,
  type ProjectBudgetUnknownReserveInput,
} from "./schema";
import {
  decimalToMicros,
  microsToDecimal,
  projectBudgetRequestHash,
  replayProjectBudgetOperation,
  summarizeProjectBudget,
  type ProjectBudgetOperationState,
} from "./state";
import {
  mutateProjectBudgetFile,
  resolveProjectBudgetScope,
  type ProjectBudgetActor,
  type ProjectBudgetMutationContext,
  type ProjectBudgetScope,
} from "./store";

export type ProjectBudgetOperationResult = {
  entry: ProjectBudgetLedgerEntry;
  status: ProjectBudgetLedgerStatus | null;
  summary: ProjectBudgetSummary;
  reused: boolean;
};

type LinkKey = "batchId" | "batchItemId" | "episodeId" | "shotId" | "generationJobId" | "episodeVideoJobId" | "mediaTaskId" | "attemptId" | "walletRequestId" | "provider" | "model";
type LinkOverride = Partial<Pick<ProjectBudgetLedgerEntry, LinkKey | "requestId">>;
type FollowUpFields = Pick<ProjectBudgetLedgerEntry, "status"> & Partial<Pick<
  ProjectBudgetLedgerEntry,
  "estimatedAmount" | "reservedAmount" | "settledAmount" | "releasedAmount" | "relatedEntryId" | "reversalOf" | "error" | "note" | "settledAt"
>>;

const linkKeys: LinkKey[] = ["batchId", "batchItemId", "episodeId", "shotId", "generationJobId", "episodeVideoJobId", "mediaTaskId", "attemptId", "walletRequestId", "provider", "model"];

function invalid(message: string, status = 400, code?: string): never {
  throw Object.assign(new Error(message), { status, ...(code ? { code } : {}) });
}

function pickLinks(source: ProjectBudgetLedgerEntry | undefined, override?: LinkOverride): Partial<Pick<ProjectBudgetLedgerEntry, LinkKey>> {
  const result: Partial<Pick<ProjectBudgetLedgerEntry, LinkKey>> = {};
  for (const key of linkKeys) {
    const value = override?.[key] ?? source?.[key];
    if (value !== undefined) (result as Record<string, unknown>)[key] = value;
  }
  return result;
}

function canonicalAmount(value: string | undefined) {
  return value === undefined ? undefined : microsToDecimal(decimalToMicros(value));
}

function reserveRequestHash(input: ProjectBudgetReserveInput) {
  const semantic = {
    operationId: input.operationId,
    operationType: input.operationType,
    currency: normalizeProjectBudgetCurrency(input.currency),
    ...(input.estimatedAmount !== undefined ? { estimatedAmount: canonicalAmount(input.estimatedAmount) } : {}),
    ...(input.reservedAmount !== undefined ? { reservedAmount: canonicalAmount(input.reservedAmount) } : {}),
    ...pickLinks(undefined, input),
  };
  return projectBudgetRequestHash(semantic);
}

function assertCurrency(operation: ProjectBudgetOperationState, currency?: string) {
  if (currency && normalizeProjectBudgetCurrency(currency) !== operation.currency) {
    invalid("预算流水币种不一致", 409, "PROJECT_BUDGET_CURRENCY_MISMATCH");
  }
}

function reservationAmount(operation: ProjectBudgetOperationState) {
  if (operation.reservationEntry?.reservedAmount === undefined) return null;
  return decimalToMicros(operation.reservationEntry.reservedAmount);
}

function availableFor(current: ProjectBudgetFile, currency: string, requiredMicros: bigint) {
  const summary = summarizeProjectBudget(current, { currency });
  const item = summary.currencies.find(entry => entry.currency === currency);
  if (!item) invalid("项目预算汇总不可用", 503, "PROJECT_BUDGET_STORE_INVALID");
  if (item.limit === null) return;
  if (item.unknownUnpricedCount > 0) invalid("项目存在金额未知的费用，无法确认剩余预算，请先核对", 409, "PROJECT_BUDGET_UNKNOWN_AMOUNT");
  const limit = decimalToMicros(item.limit);
  const occupancy = decimalToMicros(item.settled) + decimalToMicros(item.legacySettled) + decimalToMicros(item.reserved) + decimalToMicros(item.pendingReview);
  if (requiredMicros > limit - occupancy) invalid("项目预算不足", 409, "PROJECT_BUDGET_EXCEEDED");
}

function buildFollowUpEntry(
  scope: ProjectBudgetScope,
  operation: ProjectBudgetOperationState,
  context: ProjectBudgetMutationContext,
  fields: FollowUpFields,
  override?: LinkOverride,
) {
  const source = operation.reservationEntry ?? operation.latestEntry;
  const requestHash = operation.reservationEntry?.requestHash ?? operation.entries.find(entry => entry.requestHash)?.requestHash;
  const requestId = override?.requestId;
  return projectBudgetLedgerEntrySchema.parse({
    id: randomUUID(),
    operationId: operation.operationId,
    projectId: scope.projectId,
    tenantId: scope.tenantId,
    operationType: source.operationType,
    currency: operation.currency,
    ...pickLinks(source, override),
    ...(requestHash ? { requestHash } : {}),
    actorId: scope.actorId,
    ...(requestId ? { requestId } : {}),
    ...fields,
    budgetRevision: context.nextRevision,
    createdAt: context.now,
    updatedAt: context.now,
  });
}

function withEntry(current: ProjectBudgetFile, entry: ProjectBudgetLedgerEntry) {
  const next = structuredClone(current) as ProjectBudgetFile;
  next.ledger.push(entry);
  return next;
}

function resultEntry(operation: ProjectBudgetOperationState, entryId?: string) {
  if (!entryId) return operation.latestEntry;
  return operation.entries.find(entry => entry.id === entryId) ?? operation.latestEntry;
}

function assertReservationExists(operation: ProjectBudgetOperationState | undefined): asserts operation is ProjectBudgetOperationState & { reservationEntry: ProjectBudgetLedgerEntry } {
  if (!operation || !operation.reservationEntry) invalid("项目预算预占不存在", 409, "PROJECT_BUDGET_RESERVATION_NOT_FOUND");
}

export async function reserveProjectBudget(
  cwd: string,
  rawInput: ProjectBudgetReserveInput,
  actor?: ProjectBudgetActor | null,
): Promise<ProjectBudgetOperationResult> {
  const input = projectBudgetReserveInputSchema.parse(rawInput);
  const currency = normalizeProjectBudgetCurrency(input.currency);
  const scope = await resolveProjectBudgetScope(cwd, actor);
  const requestHash = reserveRequestHash(input);
  let entry: ProjectBudgetLedgerEntry | undefined;
  let status: ProjectBudgetLedgerStatus | null = null;
  let reused = false;

  const result = await mutateProjectBudgetFile(scope, (current, context) => {
    const operation = replayProjectBudgetOperation(current, input.operationId);
    if (operation) {
      const existingHash = operation.reservationEntry?.requestHash ?? operation.entries.find(item => item.requestHash)?.requestHash;
      if (!existingHash || existingHash !== requestHash) invalid("相同 operationId 已用于不同预算请求", 409, "PROJECT_BUDGET_IDEMPOTENCY_CONFLICT");
      if (!operation.reservationEntry) invalid("operationId 已存在但缺少预占流水", 409, "PROJECT_BUDGET_IDEMPOTENCY_CONFLICT");
      entry = operation.reservationEntry;
      status = operation.status;
      reused = true;
      return null;
    }

    const reservationText = input.reservedAmount ?? input.estimatedAmount;
    if (reservationText === undefined) invalid("预算预占必须提供已知金额", 400, "PROJECT_BUDGET_AMOUNT_REQUIRED");
    availableFor(current, currency, decimalToMicros(reservationText));
    const links = pickLinks(undefined, input);
    const common = {
      operationId: input.operationId,
      projectId: scope.projectId,
      tenantId: scope.tenantId,
      operationType: input.operationType,
      currency,
      ...links,
      requestHash,
      actorId: scope.actorId,
      ...(input.requestId ? { requestId: input.requestId } : {}),
      budgetRevision: context.nextRevision,
      createdAt: context.now,
      updatedAt: context.now,
    };
    const next = structuredClone(current) as ProjectBudgetFile;
    if (input.estimatedAmount !== undefined) {
      next.ledger.push(projectBudgetLedgerEntrySchema.parse({ ...common, id: randomUUID(), status: "estimated", estimatedAmount: input.estimatedAmount }));
    }
    const reserved = projectBudgetLedgerEntrySchema.parse({
      ...common,
      id: randomUUID(),
      status: "reserved",
      reservedAmount: reservationText,
      ...(input.estimatedAmount !== undefined ? { estimatedAmount: input.estimatedAmount } : {}),
    });
    next.ledger.push(reserved);
    entry = reserved;
    status = "reserved";
    return next;
  });

  if (!entry) invalid("项目预算预占写入失败", 503, "PROJECT_BUDGET_STORE_INVALID");
  return { entry, status, summary: summarizeProjectBudget(result.file), reused };
}

export async function reserveUnknownProjectBudget(
  cwd: string,
  rawInput: ProjectBudgetUnknownReserveInput,
  actor?: ProjectBudgetActor | null,
): Promise<ProjectBudgetOperationResult> {
  const input = projectBudgetUnknownReserveInputSchema.parse(rawInput);
  const currency = normalizeProjectBudgetCurrency(input.currency);
  const scope = await resolveProjectBudgetScope(cwd, actor);
  const requestHash = projectBudgetRequestHash({
    operationId: input.operationId,
    operationType: input.operationType,
    currency,
    unknown: true,
    ...pickLinks(undefined, input),
  });
  let entry: ProjectBudgetLedgerEntry | undefined;
  let status: ProjectBudgetLedgerStatus | null = null;
  let reused = false;
  const result = await mutateProjectBudgetFile(scope, (current, context) => {
    const existing = replayProjectBudgetOperation(current, input.operationId);
    if (existing) {
      const existingHash = existing.reservationEntry?.requestHash ?? existing.entries.find(item => item.requestHash)?.requestHash;
      if (!existingHash || existingHash !== requestHash) invalid("相同 operationId 已用于不同预算请求", 409, "PROJECT_BUDGET_IDEMPOTENCY_CONFLICT");
      entry = existing.latestEntry;
      status = existing.status;
      reused = true;
      return null;
    }
    const summary = summarizeProjectBudget(current, { currency }).currencies[0];
    if (summary && summary.limit !== null) {
      invalid("项目已设置预算上限，缺少可核验报价时不能派发", 409, "PROJECT_BUDGET_QUOTE_UNAVAILABLE");
    }
    const unknownEntry = projectBudgetLedgerEntrySchema.parse({
      id: randomUUID(),
      operationId: input.operationId,
      projectId: scope.projectId,
      tenantId: scope.tenantId,
      operationType: input.operationType,
      currency,
      ...pickLinks(undefined, input),
      status: "unknown",
      requestHash,
      actorId: scope.actorId,
      ...(input.requestId ? { requestId: input.requestId } : {}),
      budgetRevision: context.nextRevision,
      createdAt: context.now,
      updatedAt: context.now,
    });
    const next = structuredClone(current) as ProjectBudgetFile;
    next.ledger.push(unknownEntry);
    entry = unknownEntry;
    status = "unknown";
    return next;
  });
  if (!entry) invalid("项目预算未知费用登记失败", 503, "PROJECT_BUDGET_STORE_INVALID");
  return { entry, status, summary: summarizeProjectBudget(result.file), reused };
}
export async function settleProjectBudget(
  cwd: string,
  rawInput: ProjectBudgetSettleInput,
  actor?: ProjectBudgetActor | null,
): Promise<ProjectBudgetOperationResult> {
  const input = projectBudgetSettleInputSchema.parse(rawInput);
  const scope = await resolveProjectBudgetScope(cwd, actor);
  const settledMicros = decimalToMicros(input.settledAmount);
  let entry: ProjectBudgetLedgerEntry | undefined;
  let status: ProjectBudgetLedgerStatus | null = null;
  let reused = false;

  const result = await mutateProjectBudgetFile(scope, (current, context) => {
    const operation = replayProjectBudgetOperation(current, input.operationId);
    assertReservationExists(operation);
    assertCurrency(operation, input.currency);
    if (operation.status === "settled") {
      if (operation.settledMicros !== settledMicros) invalid("该操作已按不同金额结算，如需调整请使用冲正", 409, "PROJECT_BUDGET_TERMINAL_CONFLICT");
      entry = resultEntry(operation, operation.settledEntryId);
      status = operation.status;
      reused = true;
      return null;
    }
    if (operation.status === "released" || operation.status === "reversed") {
      invalid("该操作已释放或冲正，迟到的供应商费用必须通过 reconcile 记录", 409, "PROJECT_BUDGET_ALREADY_RELEASED");
    }
    if (operation.status !== "reserved" && operation.status !== "pendingReview" && operation.status !== "unknown") {
      invalid("项目预算没有可结算的活动预占", 409, "PROJECT_BUDGET_RESERVATION_NOT_ACTIVE");
    }
    const reserved = operation.holdMicros ?? reservationAmount(operation);
    let releasedAmount: string | undefined;
    if (input.releasedAmount !== undefined) {
      const released = decimalToMicros(input.releasedAmount);
      if (reserved !== null && released > reserved) invalid("释放金额不能超过原预占金额", 400, "PROJECT_BUDGET_RELEASE_AMOUNT_MISMATCH");
      releasedAmount = input.releasedAmount;
    } else if (reserved !== null && reserved > settledMicros) {
      releasedAmount = microsToDecimal(reserved - settledMicros);
    }
    const nextEntry = buildFollowUpEntry(scope, operation, context, {
      status: "settled",
      settledAmount: input.settledAmount,
      ...(releasedAmount !== undefined ? { releasedAmount } : {}),
      settledAt: context.now,
      relatedEntryId: operation.holdEntryId ?? operation.reservationEntry!.id,
    }, input);
    entry = nextEntry;
    status = "settled";
    return withEntry(current, nextEntry);
  });

  if (!entry) invalid("项目预算结算写入失败", 503, "PROJECT_BUDGET_STORE_INVALID");
  return { entry, status, summary: summarizeProjectBudget(result.file), reused };
}

export async function releaseProjectBudget(
  cwd: string,
  rawInput: ProjectBudgetReleaseInput,
  actor?: ProjectBudgetActor | null,
): Promise<ProjectBudgetOperationResult> {
  const input = projectBudgetReleaseInputSchema.parse(rawInput);
  const scope = await resolveProjectBudgetScope(cwd, actor);
  let entry: ProjectBudgetLedgerEntry | undefined;
  let status: ProjectBudgetLedgerStatus | null = null;
  let reused = false;

  const result = await mutateProjectBudgetFile(scope, (current, context) => {
    const operation = replayProjectBudgetOperation(current, input.operationId);
    assertReservationExists(operation);
    assertCurrency(operation, input.currency);
    if (operation.status === "released") {
      if (input.releasedAmount !== undefined && decimalToMicros(input.releasedAmount) !== operation.releasedMicros) {
        invalid("该操作已按不同金额释放", 409, "PROJECT_BUDGET_TERMINAL_CONFLICT");
      }
      entry = resultEntry(operation, operation.releasedEntryId);
      status = operation.status;
      reused = true;
      return null;
    }
    if (operation.status === "settled" || operation.status === "reversed") invalid("已结算或已冲正的操作不能直接释放", 409, "PROJECT_BUDGET_ALREADY_SETTLED");
    if (operation.status === "pendingReview" || operation.status === "unknown") invalid("待核对费用必须通过 reconcile 确认后释放", 409, "PROJECT_BUDGET_RELEASE_REQUIRES_RECONCILE");
    if (operation.status !== "reserved" || operation.holdMicros === null) invalid("项目预算没有可释放的活动预占", 409, "PROJECT_BUDGET_RESERVATION_NOT_ACTIVE");
    if (input.releasedAmount !== undefined && decimalToMicros(input.releasedAmount) !== operation.holdMicros) {
      invalid("释放金额必须等于当前预占金额", 400, "PROJECT_BUDGET_RELEASE_AMOUNT_MISMATCH");
    }
    const nextEntry = buildFollowUpEntry(scope, operation, context, {
      status: "released",
      releasedAmount: microsToDecimal(operation.holdMicros),
      relatedEntryId: operation.holdEntryId ?? operation.reservationEntry!.id,
      ...(input.reason ? { note: input.reason } : {}),
    }, input);
    entry = nextEntry;
    status = "released";
    return withEntry(current, nextEntry);
  });

  if (!entry) invalid("项目预算释放写入失败", 503, "PROJECT_BUDGET_STORE_INVALID");
  return { entry, status, summary: summarizeProjectBudget(result.file), reused };
}

export async function reconcileProjectBudget(
  cwd: string,
  rawInput: ProjectBudgetReconcileInput,
  actor?: ProjectBudgetActor | null,
): Promise<ProjectBudgetOperationResult> {
  const input = projectBudgetReconcileInputSchema.parse(rawInput);
  const scope = await resolveProjectBudgetScope(cwd, actor);
  let entry: ProjectBudgetLedgerEntry | undefined;
  let status: ProjectBudgetLedgerStatus | null = null;
  let reused = false;

  const result = await mutateProjectBudgetFile(scope, (current, context) => {
    const operation = replayProjectBudgetOperation(current, input.operationId);
    assertReservationExists(operation);
    assertCurrency(operation, input.currency);

    if (input.action === "notSubmitted") {
      if (operation.status === "released") {
        if (input.releasedAmount !== undefined && decimalToMicros(input.releasedAmount) !== operation.releasedMicros) {
          invalid("该操作已按不同金额释放", 409, "PROJECT_BUDGET_TERMINAL_CONFLICT");
        }
        entry = resultEntry(operation, operation.releasedEntryId);
        status = operation.status;
        reused = true;
        return null;
      }
      if (operation.status === "settled" || operation.status === "reversed") invalid("已结算或已冲正的操作不能按未提交释放", 409, "PROJECT_BUDGET_ALREADY_SETTLED");
      if (operation.status !== "reserved" && operation.status !== "pendingReview" && operation.status !== "unknown") {
        invalid("项目预算没有可释放的活动预占", 409, "PROJECT_BUDGET_RESERVATION_NOT_ACTIVE");
      }
      const hold = operation.holdMicros ?? reservationAmount(operation);
      if (input.releasedAmount !== undefined && hold !== null && decimalToMicros(input.releasedAmount) !== hold) {
        invalid("释放金额必须等于当前预占金额", 400, "PROJECT_BUDGET_RELEASE_AMOUNT_MISMATCH");
      }
      const nextEntry = buildFollowUpEntry(scope, operation, context, {
        status: "released",
        ...(input.releasedAmount !== undefined ? { releasedAmount: input.releasedAmount } : hold !== null ? { releasedAmount: microsToDecimal(hold) } : {}),
        relatedEntryId: operation.holdEntryId ?? operation.reservationEntry!.id,
        ...(input.note ? { note: input.note } : {}),
      }, input);
      entry = nextEntry;
      status = "released";
      return withEntry(current, nextEntry);
    }

    if (input.action === "usage" || input.action === "actual") {
      const amount = input.settledAmount;
      if (amount === undefined) invalid("记录实际费用必须提供 settledAmount", 400, "PROJECT_BUDGET_AMOUNT_REQUIRED");
      const settledMicros = decimalToMicros(amount);
      if (operation.status === "settled") {
        if (operation.settledMicros !== settledMicros) invalid("该操作已按不同金额结算，如需调整请先冲正", 409, "PROJECT_BUDGET_TERMINAL_CONFLICT");
        entry = resultEntry(operation, operation.settledEntryId);
        status = operation.status;
        reused = true;
        return null;
      }
      const reserved = operation.reservationEntry?.reservedAmount === undefined ? null : decimalToMicros(operation.reservationEntry.reservedAmount);
      let releasedAmount: string | undefined;
      if (input.releasedAmount !== undefined) {
        const released = decimalToMicros(input.releasedAmount);
        if (reserved !== null && released > reserved) invalid("释放金额不能超过原预占金额", 400, "PROJECT_BUDGET_RELEASE_AMOUNT_MISMATCH");
        releasedAmount = input.releasedAmount;
      } else if (reserved !== null && reserved > settledMicros) {
        releasedAmount = microsToDecimal(reserved - settledMicros);
      }
      const nextEntry = buildFollowUpEntry(scope, operation, context, {
        status: "settled",
        settledAmount: amount,
        ...(releasedAmount !== undefined ? { releasedAmount } : {}),
        settledAt: context.now,
        relatedEntryId: operation.holdEntryId ?? operation.reservationEntry!.id,
        ...(input.note ? { note: input.note } : {}),
      }, input);
      const next = withEntry(current, nextEntry);
      entry = nextEntry;
      status = replayProjectBudgetOperation(next, input.operationId)?.status ?? "settled";
      return next;
    }

    if (input.action === "acceptedUnknown") {
      const requested = input.reservedAmount !== undefined ? decimalToMicros(input.reservedAmount) : null;
      if (operation.status === "pendingReview") {
        if (requested !== null && operation.holdMicros !== null && requested !== operation.holdMicros) {
          invalid("待核对预占金额与请求不一致", 409, "PROJECT_BUDGET_TERMINAL_CONFLICT");
        }
        entry = resultEntry(operation, operation.entries.find(item => item.status === "pendingReview")?.id);
        status = operation.status;
        reused = true;
        return null;
      }
      if (operation.status === "settled") invalid("已结算费用不能改为待核对", 409, "PROJECT_BUDGET_ALREADY_SETTLED");
      const hold = input.reservedAmount !== undefined
        ? decimalToMicros(input.reservedAmount)
        : operation.holdMicros ?? reservationAmount(operation);
      const nextEntry = buildFollowUpEntry(scope, operation, context, {
        status: "pendingReview",
        ...(hold !== null ? { reservedAmount: microsToDecimal(hold) } : {}),
        relatedEntryId: operation.holdEntryId ?? operation.reservationEntry!.id,
        ...(input.note ? { note: input.note } : {}),
      }, input);
      const next = withEntry(current, nextEntry);
      entry = nextEntry;
      status = "pendingReview";
      return next;
    }

    if (input.action === "unknown") {
      const requested = input.reservedAmount !== undefined ? decimalToMicros(input.reservedAmount) : null;
      if (operation.status === "unknown") {
        if (requested !== null && operation.holdMicros !== null && requested !== operation.holdMicros) {
          invalid("未知费用预占金额与请求不一致", 409, "PROJECT_BUDGET_TERMINAL_CONFLICT");
        }
        entry = resultEntry(operation, operation.entries.at(-1)?.id);
        status = operation.status;
        reused = true;
        return null;
      }
      if (operation.status === "settled") invalid("已结算费用不能改为未知", 409, "PROJECT_BUDGET_ALREADY_SETTLED");
      const hold = input.reservedAmount !== undefined
        ? decimalToMicros(input.reservedAmount)
        : operation.holdMicros ?? reservationAmount(operation);
      const nextEntry = buildFollowUpEntry(scope, operation, context, {
        status: "unknown",
        ...(hold !== null ? { reservedAmount: microsToDecimal(hold) } : {}),
        relatedEntryId: operation.holdEntryId ?? operation.reservationEntry!.id,
        ...(input.note ? { note: input.note } : {}),
      }, input);
      const next = withEntry(current, nextEntry);
      entry = nextEntry;
      status = "unknown";
      return next;
    }

    if (!input.targetEntryId) {
      const previousReversal = operation.entries.filter(item => item.status === "reversed").at(-1);
      if (previousReversal) {
        entry = previousReversal;
        status = operation.status;
        reused = true;
        return null;
      }
    }
    const target = input.targetEntryId
      ? operation.entries.find(item => item.id === input.targetEntryId)
      : operation.settledEntryId ? operation.entries.find(item => item.id === operation.settledEntryId)
        : operation.holdEntryId ? operation.entries.find(item => item.id === operation.holdEntryId) : undefined;
    if (!target) invalid("找不到可冲正的预算流水", 409, "PROJECT_BUDGET_REVERSAL_TARGET_REQUIRED");
    if (target.status === "estimated" || target.status === "released" || target.status === "reversed") {
      invalid("该预算流水不能冲正", 409, "PROJECT_BUDGET_REVERSAL_NOT_APPLICABLE");
    }
    const existingReversal = operation.entries.find(item => item.status === "reversed" && item.reversalOf === target.id);
    if (existingReversal) {
      entry = existingReversal;
      status = operation.status;
      reused = true;
      return null;
    }
    let fields: FollowUpFields;
    if (target.status === "settled") {
      const amount = input.settledAmount ?? target.settledAmount;
      if (amount === undefined) invalid("冲正已结算流水必须提供金额", 400, "PROJECT_BUDGET_AMOUNT_REQUIRED");
      fields = { status: "reversed", settledAmount: amount, reversalOf: target.id, relatedEntryId: target.id, ...(input.note ? { note: input.note } : {}) };
    } else {
      const amount = input.releasedAmount ?? target.reservedAmount
        ?? (target.id === operation.holdEntryId && operation.holdMicros !== null ? microsToDecimal(operation.holdMicros) : undefined);
      if (amount === undefined) invalid("冲正预占流水必须提供金额", 400, "PROJECT_BUDGET_AMOUNT_REQUIRED");
      fields = { status: "reversed", releasedAmount: amount, reversalOf: target.id, relatedEntryId: target.id, ...(input.note ? { note: input.note } : {}) };
    }
    const nextEntry = buildFollowUpEntry(scope, operation, context, fields, input);
    const next = withEntry(current, nextEntry);
    entry = nextEntry;
    status = replayProjectBudgetOperation(next, input.operationId)?.status ?? null;
    return next;
  });

  if (!entry) invalid("项目预算核对写入失败", 503, "PROJECT_BUDGET_STORE_INVALID");
  return { entry, status, summary: summarizeProjectBudget(result.file), reused };
}
