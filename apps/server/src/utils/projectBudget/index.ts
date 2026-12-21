import { randomUUID } from "node:crypto";
import {
  normalizeProjectBudgetCurrency,
  projectBudgetLedgerEntrySchema,
  type ProjectBudgetFile,
  type ProjectBudgetLedgerEntry,
  type ProjectBudgetLimit,
  type ProjectBudgetSummary,
} from "@solodrama/production";
import {
  projectBudgetUpdateSchema,
  projectBudgetLedgerInputSchema,
  projectBudgetSummaryOptionsSchema,
  type ProjectBudgetLedgerInput,
  type ProjectBudgetSummaryOptions,
  type ProjectBudgetUpdateInput,
} from "./schema";
import {
  effectiveProjectBudgetLimit,
  microsToDecimal,
  summarizeProjectBudget,
} from "./state";
import {
  mutateProjectBudgetFile,
  readProjectBudget,
  resolveProjectBudgetScope,
  type ProjectBudgetActor,
} from "./store";

export type ProjectBudgetView = {
  projectId: string;
  revision: number;
  updatedAt: number;
  primaryCurrency: string;
  legacyBudget: number | null;
  limits: ProjectBudgetLimit[];
  legacyEntryCount: number;
  ledgerEntryCount: number;
  historyCount: number;
  exists: boolean;
  summary: ProjectBudgetSummary;
};

export type ProjectBudgetUpdateResult = {
  budget: ProjectBudgetView;
  summary: ProjectBudgetSummary;
  changed: boolean;
};

export type ProjectBudgetLedgerAppendResult = {
  entry: ProjectBudgetLedgerEntry;
  budgetRevision: number;
  summary: ProjectBudgetSummary;
};

function invalid(message: string, status = 400, code?: string): never {
  throw Object.assign(new Error(message), { status, ...(code ? { code } : {}) });
}

function viewOf(file: ProjectBudgetFile, exists = false): ProjectBudgetView {
  return {
    projectId: file.projectId ?? "",
    revision: file.revision,
    updatedAt: file.updatedAt,
    primaryCurrency: normalizeProjectBudgetCurrency(file.currency),
    legacyBudget: file.budget,
    limits: file.limits.map(limit => ({ currency: normalizeProjectBudgetCurrency(limit.currency), amount: limit.amount })),
    legacyEntryCount: file.entries.length,
    ledgerEntryCount: file.ledger.length,
    historyCount: file.history.length,
    exists,
    summary: summarizeProjectBudget(file),
  };
}

export async function getProjectBudget(cwd: string, actor?: ProjectBudgetActor | null): Promise<ProjectBudgetView> {
  const scope = await resolveProjectBudgetScope(cwd, actor);
  const loaded = await readProjectBudget(scope);
  return viewOf(loaded.file, loaded.exists);
}

export async function getProjectBudgetSummary(
  cwd: string,
  options: ProjectBudgetSummaryOptions = {},
  actor?: ProjectBudgetActor | null,
): Promise<ProjectBudgetSummary> {
  const parsedOptions = projectBudgetSummaryOptionsSchema.parse(options);
  const scope = await resolveProjectBudgetScope(cwd, actor);
  const loaded = await readProjectBudget(scope);
  return summarizeProjectBudget(loaded.file, parsedOptions);
}

export async function updateProjectBudget(
  cwd: string,
  expectedRevision: number,
  rawInput: ProjectBudgetUpdateInput,
  actor?: ProjectBudgetActor | null,
): Promise<ProjectBudgetUpdateResult> {
  if (!Number.isInteger(expectedRevision) || expectedRevision < 0) invalid("预算修订号无效", 400, "PROJECT_BUDGET_REVISION_INVALID");
  const input = projectBudgetUpdateSchema.parse(rawInput);
  const scope = await resolveProjectBudgetScope(cwd, actor);
  const updates = new Map<string, string | null>();
  for (const item of input.limits) updates.set(normalizeProjectBudgetCurrency(item.currency), item.amount);

  const result = await mutateProjectBudgetFile(scope, (current, context) => {
    const next = structuredClone(current) as ProjectBudgetFile;
    const nextPrimary = input.currency ? normalizeProjectBudgetCurrency(input.currency) : normalizeProjectBudgetCurrency(next.currency);
    const primaryChanged = nextPrimary !== normalizeProjectBudgetCurrency(current.currency);
    if (input.currency) next.currency = nextPrimary;

    for (const [currency, amount] of updates) {
      const index = next.limits.findIndex(limit => normalizeProjectBudgetCurrency(limit.currency) === currency);
      if (amount === null) {
        if (index >= 0) next.limits.splice(index, 1);
      } else if (index >= 0) {
        next.limits[index] = { currency, amount };
      } else {
        next.limits.push({ currency, amount });
      }
    }

    if (updates.has(nextPrimary)) {
      const amount = updates.get(nextPrimary);
      next.budget = amount === null ? null : Number(amount);
    } else if (primaryChanged) {
      const explicit = next.limits.find(limit => normalizeProjectBudgetCurrency(limit.currency) === nextPrimary);
      next.budget = explicit ? Number(explicit.amount) : null;
    }

    let changed = primaryChanged;
    const history = [...next.history];
    for (const currency of updates.keys()) {
      const before = effectiveProjectBudgetLimit(current, currency);
      const after = effectiveProjectBudgetLimit(next, currency);
      if (before === after) continue;
      changed = true;
      history.push({
        id: randomUUID(),
        revision: context.nextRevision,
        actorId: scope.actorId,
        actorRole: scope.actorRole,
        currency,
        previousLimit: before === null ? null : microsToDecimal(before),
        nextLimit: after === null ? null : microsToDecimal(after),
        ...(input.reason ? { reason: input.reason } : {}),
        createdAt: context.now,
      });
    }
    if (!changed) return null;
    next.history = history;
    return next;
  }, { expectedRevision });

  return {
    budget: viewOf(result.file, result.exists),
    summary: summarizeProjectBudget(result.file),
    changed: result.written,
  };
}

export async function appendProjectBudgetLedgerEntry(
  cwd: string,
  expectedRevision: number,
  rawInput: ProjectBudgetLedgerInput,
  actor?: ProjectBudgetActor | null,
): Promise<ProjectBudgetLedgerAppendResult> {
  if (!Number.isInteger(expectedRevision) || expectedRevision < 0) invalid("预算修订号无效", 400, "PROJECT_BUDGET_REVISION_INVALID");
  const input = projectBudgetLedgerInputSchema.parse(rawInput);
  const scope = await resolveProjectBudgetScope(cwd, actor);
  let appendedEntry: ProjectBudgetLedgerEntry | undefined;
  const result = await mutateProjectBudgetFile(scope, (current, context) => {
    const entry = projectBudgetLedgerEntrySchema.parse({
      ...input,
      id: randomUUID(),
      projectId: scope.projectId,
      tenantId: scope.tenantId,
      currency: normalizeProjectBudgetCurrency(input.currency),
      ...(input.status === "settled" && input.settledAt === undefined ? { settledAt: context.now } : {}),
      budgetRevision: context.nextRevision,
      createdAt: context.now,
      updatedAt: context.now,
    });
    const next = structuredClone(current) as ProjectBudgetFile;
    next.ledger.push(entry);
    appendedEntry = entry;
    return next;
  }, { expectedRevision });
  if (!result.written || !appendedEntry) invalid("项目预算流水写入失败", 503, "PROJECT_BUDGET_STORE_INVALID");
  return { entry: appendedEntry, budgetRevision: result.file.revision, summary: summarizeProjectBudget(result.file) };
}
export { reconcileProjectBudget, releaseProjectBudget, reserveProjectBudget, reserveUnknownProjectBudget, settleProjectBudget } from "./operations";
export type { ProjectBudgetOperationResult } from "./operations";
