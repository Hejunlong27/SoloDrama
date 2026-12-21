import { randomUUID } from "node:crypto";
import {
  normalizeProjectBudgetCurrency,
  projectBudgetLedgerEntrySchema,
  type ProjectBudgetBreakdownRow,
  type ProjectBudgetBreakdowns,
  type ProjectBudgetFile,
  type ProjectBudgetLedgerEntry,
  type ProjectBudgetLimit,
  type ProjectBudgetSummary,
} from "@solodrama/production";
import {
  projectBudgetLedgerInputSchema,
  projectBudgetLedgerQuerySchema,
  projectBudgetSummaryOptionsSchema,
  projectBudgetUpdateSchema,
  type ProjectBudgetLedgerInput,
  type ProjectBudgetLedgerQuery,
  type ProjectBudgetSummaryOptions,
  type ProjectBudgetUpdateInput,
} from "./schema";
import {
  decimalToMicros,
  effectiveProjectBudgetLimit,
  listProjectBudgetOperations,
  microsToDecimal,
  summarizeProjectBudget,
  type ProjectBudgetOperationState,
} from "./state";
import { readProduction } from "@/utils/production/store";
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

export type ProjectBudgetLedgerReport = {
  budget: ProjectBudgetView;
  summary: ProjectBudgetSummary;
  ledger: {
    total: number;
    offset: number;
    limit: number;
    entries: ProjectBudgetLedgerEntry[];
  };
  breakdowns: ProjectBudgetBreakdowns;
  legacyEntryCount: number;
  legacyUnknownCount: number;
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

type BudgetLabelMaps = {
  episodes: Map<string, string>;
  shots: Map<string, string>;
  generationJobs: Map<string, string>;
};

type BreakdownBucket = {
  key: string;
  label: string;
  currency: string;
  operationCount: number;
  entryCount: number;
  estimated: bigint;
  reserved: bigint;
  settled: bigint;
  released: bigint;
  pendingReview: bigint;
  unknownCount: number;
  pendingReviewCount: number;
  firstActivityAt: number;
  lastActivityAt: number;
};

type OperationAmounts = {
  estimated: bigint;
  reserved: bigint;
  settled: bigint;
  released: bigint;
  pendingReview: bigint;
  unknownCount: number;
  pendingReviewCount: number;
};

const budgetLinkKeys = [
  "batchId",
  "batchItemId",
  "episodeId",
  "shotId",
  "generationJobId",
  "episodeVideoJobId",
  "mediaTaskId",
  "attemptId",
  "walletRequestId",
  "provider",
  "model",
] as const;

function shortIdText(value: string) {
  return value.length > 16 ? `${value.slice(0, 8)}…${value.slice(-4)}` : value;
}

function budgetDayKey(value: number) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "时间未知" : date.toISOString().slice(0, 10);
}

async function readBudgetLabels(cwd: string): Promise<BudgetLabelMaps> {
  const episodes = new Map<string, string>();
  const shots = new Map<string, string>();
  const generationJobs = new Map<string, string>();
  const document = await readProduction(cwd);
  if (!document) return { episodes, shots, generationJobs };
  for (const episode of document.episodes) {
    const title = episode.title ? ` · ${episode.title}` : "";
    episodes.set(episode.id, `第${episode.number}集${title}`);
    for (const scene of episode.scenes) {
      for (const shot of scene.shots) {
        const shotTitle = shot.title ? ` · ${shot.title}` : "";
        shots.set(shot.id, `第${episode.number}集 / 第${scene.number}场 / 镜${shot.number}${shotTitle}`);
      }
    }
  }
  for (const job of document.generationJobs) {
    const asset = job.assetId ? document.assets.find(item => item.id === job.assetId) : undefined;
    const assetLabel = asset?.name || asset?.path.split(/[\\/]/).at(-1);
    generationJobs.set(job.id, assetLabel ? `${assetLabel} · ${job.kind}` : `生成任务 ${shortIdText(job.id)} · ${job.kind}`);
  }
  return { episodes, shots, generationJobs };
}

function operationAmounts(operation: ProjectBudgetOperationState): OperationAmounts {
  let estimated = 0n;
  for (const entry of operation.entries) {
    if (entry.status === "estimated" && entry.estimatedAmount !== undefined) estimated += decimalToMicros(entry.estimatedAmount);
  }
  const status = operation.status;
  return {
    estimated,
    reserved: (status === "reserved" || status === "unknown") && operation.holdMicros !== null ? operation.holdMicros : 0n,
    settled: status === "settled" ? operation.settledMicros : 0n,
    released: operation.releasedMicros,
    pendingReview: status === "pendingReview" && operation.holdMicros !== null ? operation.holdMicros : 0n,
    unknownCount: status === "unknown" || operation.unknownUnpriced ? 1 : 0,
    pendingReviewCount: status === "pendingReview" ? 1 : 0,
  };
}

function operationMatchesQuery(operation: ProjectBudgetOperationState, query: ProjectBudgetLedgerQuery) {
  if (query.operationId && operation.operationId !== query.operationId) return false;
  if (query.currency && operation.currency !== normalizeProjectBudgetCurrency(query.currency)) return false;
  if (query.operationType && !operation.entries.some(entry => entry.operationType === query.operationType)) return false;
  if (query.status && operation.status !== query.status) return false;
  for (const key of budgetLinkKeys) {
    const wanted = query[key] as string | undefined;
    if (wanted !== undefined && !operation.entries.some(entry => (entry[key] as string | undefined) === wanted)) return false;
  }
  const firstAt = operation.entries[0]?.createdAt ?? operation.latestEntry.createdAt;
  return (query.from === undefined || firstAt >= query.from) && (query.to === undefined || firstAt <= query.to);
}

function entryMatchesQuery(entry: ProjectBudgetLedgerEntry, query: ProjectBudgetLedgerQuery) {
  if (query.operationId && entry.operationId !== query.operationId) return false;
  if (query.operationType && entry.operationType !== query.operationType) return false;
  if (query.status && entry.status !== query.status) return false;
  if (query.currency && normalizeProjectBudgetCurrency(entry.currency) !== normalizeProjectBudgetCurrency(query.currency)) return false;
  for (const key of budgetLinkKeys) {
    const wanted = query[key] as string | undefined;
    if (wanted !== undefined && (entry[key] as string | undefined) !== wanted) return false;
  }
  return (query.from === undefined || entry.createdAt >= query.from) && (query.to === undefined || entry.createdAt <= query.to);
}

function addBreakdownBucket(
  buckets: Map<string, BreakdownBucket>,
  key: string,
  label: string,
  currency: string,
  operation: ProjectBudgetOperationState,
  amounts: OperationAmounts,
  firstActivityAt: number,
  lastActivityAt: number,
) {
  const identity = `${currency}\u0000${key}`;
  let bucket = buckets.get(identity);
  if (!bucket) {
    bucket = {
      key,
      label,
      currency,
      operationCount: 0,
      entryCount: 0,
      estimated: 0n,
      reserved: 0n,
      settled: 0n,
      released: 0n,
      pendingReview: 0n,
      unknownCount: 0,
      pendingReviewCount: 0,
      firstActivityAt,
      lastActivityAt,
    };
    buckets.set(identity, bucket);
  }
  bucket.operationCount += 1;
  bucket.entryCount += operation.entries.length;
  bucket.estimated += amounts.estimated;
  bucket.reserved += amounts.reserved;
  bucket.settled += amounts.settled;
  bucket.released += amounts.released;
  bucket.pendingReview += amounts.pendingReview;
  bucket.unknownCount += amounts.unknownCount;
  bucket.pendingReviewCount += amounts.pendingReviewCount;
  bucket.firstActivityAt = Math.min(bucket.firstActivityAt, firstActivityAt);
  bucket.lastActivityAt = Math.max(bucket.lastActivityAt, lastActivityAt);
}

function breakdownRows(buckets: Map<string, BreakdownBucket>): ProjectBudgetBreakdownRow[] {
  return [...buckets.values()]
    .map(bucket => ({
      key: bucket.key,
      label: bucket.label,
      currency: bucket.currency,
      operationCount: bucket.operationCount,
      entryCount: bucket.entryCount,
      estimated: microsToDecimal(bucket.estimated),
      reserved: microsToDecimal(bucket.reserved),
      settled: microsToDecimal(bucket.settled),
      released: microsToDecimal(bucket.released),
      pendingReview: microsToDecimal(bucket.pendingReview),
      unknownCount: bucket.unknownCount,
      pendingReviewCount: bucket.pendingReviewCount,
      firstActivityAt: bucket.firstActivityAt,
      lastActivityAt: bucket.lastActivityAt,
    }))
    .sort((left, right) => left.currency.localeCompare(right.currency)
      || right.lastActivityAt - left.lastActivityAt
      || left.label.localeCompare(right.label));
}

export async function queryProjectBudgetLedger(
  cwd: string,
  rawOptions: unknown,
  actor?: ProjectBudgetActor | null,
): Promise<ProjectBudgetLedgerReport> {
  const options = projectBudgetLedgerQuerySchema.parse(rawOptions);
  const scope = await resolveProjectBudgetScope(cwd, actor);
  const loaded = await readProjectBudget(scope);
  const labels = await readBudgetLabels(scope.cwd);
  const operations = listProjectBudgetOperations(loaded.file).filter(operation => operationMatchesQuery(operation, options));
  const byEpisode = new Map<string, BreakdownBucket>();
  const byShot = new Map<string, BreakdownBucket>();
  const byAssetGeneration = new Map<string, BreakdownBucket>();
  const byBatch = new Map<string, BreakdownBucket>();
  const byAttempt = new Map<string, BreakdownBucket>();
  const byProviderModel = new Map<string, BreakdownBucket>();
  const byDay = new Map<string, BreakdownBucket>();

  for (const operation of operations) {
    const representative = operation.reservationEntry ?? operation.latestEntry;
    const amounts = operationAmounts(operation);
    const firstActivityAt = operation.entries[0]?.createdAt ?? operation.latestEntry.createdAt;
    const lastActivityAt = operation.latestEntry.updatedAt || operation.latestEntry.createdAt;
    const currency = operation.currency;
    const episodeKey = representative.episodeId ?? "unassigned";
    const shotKey = representative.shotId ?? "unassigned";
    const generationKey = representative.generationJobId ?? representative.mediaTaskId ?? "unassigned";
    const batchKey = representative.batchId ?? "unassigned";
    const attemptKey = representative.attemptId ?? operation.operationId;
    const provider = representative.provider ?? "未知供应商";
    const model = representative.model ?? "未知模型";

    addBreakdownBucket(byEpisode, episodeKey, episodeKey === "unassigned" ? "未关联分集" : labels.episodes.get(episodeKey) ?? `分集 ${shortIdText(episodeKey)}`, currency, operation, amounts, firstActivityAt, lastActivityAt);
    addBreakdownBucket(byShot, shotKey, shotKey === "unassigned" ? "未关联镜头" : labels.shots.get(shotKey) ?? `镜头 ${shortIdText(shotKey)}`, currency, operation, amounts, firstActivityAt, lastActivityAt);
    const generationLabel = generationKey === "unassigned"
      ? "未关联素材 / 生成任务"
      : labels.generationJobs.get(generationKey) ?? (representative.mediaTaskId && representative.mediaTaskId === generationKey
        ? `媒体任务 ${shortIdText(generationKey)}`
        : `生成任务 ${shortIdText(generationKey)}`);
    addBreakdownBucket(byAssetGeneration, generationKey, generationLabel, currency, operation, amounts, firstActivityAt, lastActivityAt);
    addBreakdownBucket(byBatch, batchKey, batchKey === "unassigned" ? "未关联父批次" : `批次 ${shortIdText(batchKey)}`, currency, operation, amounts, firstActivityAt, lastActivityAt);
    addBreakdownBucket(byAttempt, attemptKey, representative.attemptId ? `Attempt ${shortIdText(attemptKey)}` : `操作 ${shortIdText(attemptKey)}`, currency, operation, amounts, firstActivityAt, lastActivityAt);
    addBreakdownBucket(byProviderModel, `${provider}\u0000${model}`, `${provider} / ${model}`, currency, operation, amounts, firstActivityAt, lastActivityAt);
    const day = budgetDayKey(firstActivityAt);
    addBreakdownBucket(byDay, day, day, currency, operation, amounts, firstActivityAt, lastActivityAt);
  }

  const matchingEntries = loaded.file.ledger
    .filter(entry => entryMatchesQuery(entry, options))
    .sort((left, right) => right.createdAt - left.createdAt || right.id.localeCompare(left.id));
  const entries = matchingEntries.slice(options.offset, options.offset + options.limit);
  return {
    budget: viewOf(loaded.file, loaded.exists),
    summary: summarizeProjectBudget(loaded.file, options.currency ? { currency: options.currency } : {}),
    ledger: {
      total: matchingEntries.length,
      offset: options.offset,
      limit: options.limit,
      entries,
    },
    breakdowns: {
      byEpisode: breakdownRows(byEpisode),
      byShot: breakdownRows(byShot),
      byAssetGeneration: breakdownRows(byAssetGeneration),
      byBatch: breakdownRows(byBatch),
      byAttempt: breakdownRows(byAttempt),
      byProviderModel: breakdownRows(byProviderModel),
      byDay: breakdownRows(byDay),
    },
    legacyEntryCount: loaded.file.entries.length,
    legacyUnknownCount: loaded.file.entries.filter(entry => entry.amount === null).length,
  };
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
