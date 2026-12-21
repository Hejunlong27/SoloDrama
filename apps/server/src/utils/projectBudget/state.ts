import { createHash } from "node:crypto";
import {
  normalizeProjectBudgetCurrency,
  projectBudgetDecimalAmountSchema,
  type ProjectBudgetCurrencySummary,
  type ProjectBudgetFile,
  type ProjectBudgetLedgerEntry,
  type ProjectBudgetLedgerStatus,
  type ProjectBudgetSummary,
} from "@solodrama/production";

const microsPerUnit = 1000000n;

function invalid(message: string, status = 400, code?: string): never {
  throw Object.assign(new Error(message), { status, ...(code ? { code } : {}) });
}

export function decimalToMicros(value: string) {
  const parsed = projectBudgetDecimalAmountSchema.safeParse(value);
  if (!parsed.success) invalid("预算金额格式无效", 400, "PROJECT_BUDGET_AMOUNT_INVALID");
  const [whole, fraction = ""] = parsed.data.split(".");
  return BigInt(whole!) * microsPerUnit + BigInt(fraction.padEnd(6, "0"));
}

export function microsToDecimal(value: bigint) {
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const fraction = (absolute % microsPerUnit).toString().padStart(6, "0").replace(/0+$/, "");
  const text = fraction ? `${absolute / microsPerUnit}.${fraction}` : (absolute / microsPerUnit).toString();
  return negative ? `-${text}` : text;
}

export function numberToMicros(value: number) {
  if (!Number.isFinite(value) || value < 0) invalid("旧预算金额无效", 503, "PROJECT_BUDGET_STORE_INVALID");
  if (Number.isInteger(value)) return BigInt(value) * microsPerUnit;
  const fixed = value.toFixed(6);
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/.test(fixed)) invalid("旧预算金额超出支持范围", 503, "PROJECT_BUDGET_STORE_INVALID");
  return decimalToMicros(fixed);
}

export function effectiveProjectBudgetLimit(file: ProjectBudgetFile, currency: string) {
  const normalized = normalizeProjectBudgetCurrency(currency);
  const explicit = file.limits.find(limit => normalizeProjectBudgetCurrency(limit.currency) === normalized);
  if (explicit) return decimalToMicros(explicit.amount);
  if (normalizeProjectBudgetCurrency(file.currency) === normalized && file.budget !== null) return numberToMicros(file.budget);
  return null;
}

export function projectBudgetRequestHash(value: unknown) {
  const json = JSON.stringify(value, (_key, item) => item && typeof item === "object" && !Array.isArray(item)
    ? Object.fromEntries(Object.entries(item).sort(([left], [right]) => left.localeCompare(right)))
    : item);
  return createHash("sha256").update(json).digest("hex");
}

type ReplayState = {
  status: ProjectBudgetLedgerStatus | null;
  hold: bigint | null;
  holdEntryId?: string;
  settled: bigint;
  settledEntryId?: string;
  released: bigint;
  releasedEntryId?: string;
  unknownUnpriced: boolean;
};

export type ProjectBudgetOperationState = {
  operationId: string;
  currency: string;
  status: ProjectBudgetLedgerStatus | null;
  holdMicros: bigint | null;
  holdEntryId?: string;
  settledMicros: bigint;
  settledEntryId?: string;
  releasedMicros: bigint;
  releasedEntryId?: string;
  unknownUnpriced: boolean;
  entries: ProjectBudgetLedgerEntry[];
  latestEntry: ProjectBudgetLedgerEntry;
  reservationEntry?: ProjectBudgetLedgerEntry;
};

function emptyReplayState(): ReplayState {
  return { status: null, hold: null, settled: 0n, released: 0n, unknownUnpriced: false };
}

function applyLedgerEntry(
  state: ReplayState,
  entry: ProjectBudgetLedgerEntry,
  entriesById: Map<string, ProjectBudgetLedgerEntry>,
) {
  if (entry.status === "estimated") return;
  if (entry.status === "reserved") {
    const amount = entry.reservedAmount ?? entry.estimatedAmount;
    if (amount !== undefined) {
      state.hold = decimalToMicros(amount);
      state.holdEntryId = entry.id;
    }
    state.status = "reserved";
    state.unknownUnpriced = state.hold === null;
    return;
  }
  if (entry.status === "pendingReview") {
    if (entry.reservedAmount !== undefined) {
      state.hold = decimalToMicros(entry.reservedAmount);
      state.holdEntryId = entry.id;
    }
    state.status = "pendingReview";
    state.unknownUnpriced = state.hold === null;
    return;
  }
  if (entry.status === "settled") {
    if (entry.settledAmount === undefined) {
      state.status = "unknown";
      state.unknownUnpriced = state.hold === null;
      return;
    }
    state.hold = null;
    delete state.holdEntryId;
    state.settled = decimalToMicros(entry.settledAmount);
    state.settledEntryId = entry.id;
    state.released = entry.releasedAmount === undefined ? 0n : decimalToMicros(entry.releasedAmount);
    state.status = "settled";
    state.unknownUnpriced = false;
    return;
  }
  if (entry.status === "released") {
    const release = entry.releasedAmount !== undefined ? decimalToMicros(entry.releasedAmount) : state.hold ?? 0n;
    state.hold = null;
    delete state.holdEntryId;
    state.released = release;
    state.releasedEntryId = entry.id;
    state.status = "released";
    state.unknownUnpriced = false;
    return;
  }
  if (entry.status === "unknown") {
    if (entry.reservedAmount !== undefined) {
      state.hold = decimalToMicros(entry.reservedAmount);
      state.holdEntryId = entry.id;
    }
    state.status = "unknown";
    state.unknownUnpriced = state.hold === null;
    return;
  }
  if (entry.status === "reversed") {
    const target = entry.reversalOf ? entriesById.get(entry.reversalOf) : undefined;
    if (!target) {
      state.status = "unknown";
      state.unknownUnpriced = true;
      return;
    }
    if (target.status === "settled") {
      const reversible = entry.settledAmount ?? target.settledAmount;
      if (reversible === undefined) {
        state.status = "unknown";
        state.unknownUnpriced = true;
        return;
      }
      const amount = decimalToMicros(reversible);
      state.settled = state.settled > amount ? state.settled - amount : 0n;
      state.hold = null;
      delete state.holdEntryId;
      state.status = state.settled === 0n ? "reversed" : "settled";
      state.unknownUnpriced = false;
      return;
    }
    if (target.status === "reserved" || target.status === "pendingReview" || target.status === "unknown") {
      const release = entry.releasedAmount !== undefined
        ? decimalToMicros(entry.releasedAmount)
        : target.reservedAmount !== undefined ? decimalToMicros(target.reservedAmount) : state.hold ?? 0n;
      state.hold = null;
      delete state.holdEntryId;
      state.released = release;
      state.releasedEntryId = entry.id;
      state.status = "released";
      state.unknownUnpriced = false;
    }
  }
}

function replayEntries(entries: ProjectBudgetLedgerEntry[], entriesById: Map<string, ProjectBudgetLedgerEntry>) {
  const states = new Map<string, ReplayState>();
  for (const entry of entries) {
    const state = states.get(entry.operationId) ?? emptyReplayState();
    applyLedgerEntry(state, entry, entriesById);
    states.set(entry.operationId, state);
  }
  return states;
}

function operationStateOf(
  operationId: string,
  entries: ProjectBudgetLedgerEntry[],
  entriesById: Map<string, ProjectBudgetLedgerEntry>,
): ProjectBudgetOperationState {
  const state = replayEntries(entries, entriesById).get(operationId) ?? emptyReplayState();
  const reservationEntry = entries.find(entry => entry.status === "reserved");
  return {
    operationId,
    currency: normalizeProjectBudgetCurrency(entries[0]!.currency),
    status: state.status,
    holdMicros: state.hold,
    ...(state.holdEntryId ? { holdEntryId: state.holdEntryId } : {}),
    settledMicros: state.settled,
    ...(state.settledEntryId ? { settledEntryId: state.settledEntryId } : {}),
    releasedMicros: state.released,
    ...(state.releasedEntryId ? { releasedEntryId: state.releasedEntryId } : {}),
    unknownUnpriced: state.unknownUnpriced,
    entries,
    latestEntry: entries.at(-1)!,
    ...(reservationEntry ? { reservationEntry } : {}),
  };
}

export function listProjectBudgetOperations(file: ProjectBudgetFile): ProjectBudgetOperationState[] {
  const entriesByOperation = new Map<string, ProjectBudgetLedgerEntry[]>();
  for (const entry of file.ledger) {
    const entries = entriesByOperation.get(entry.operationId);
    if (entries) entries.push(entry);
    else entriesByOperation.set(entry.operationId, [entry]);
  }
  const entriesById = new Map(file.ledger.map(entry => [entry.id, entry]));
  return [...entriesByOperation].map(([operationId, entries]) => operationStateOf(operationId, entries, entriesById));
}

export function replayProjectBudgetOperation(file: ProjectBudgetFile, operationId: string): ProjectBudgetOperationState | undefined {
  const entries = file.ledger.filter(entry => entry.operationId === operationId);
  if (!entries.length) return undefined;
  const entriesById = new Map(file.ledger.map(entry => [entry.id, entry]));
  return operationStateOf(operationId, entries, entriesById);
}

export function summarizeProjectBudget(file: ProjectBudgetFile, options: { currency?: string } = {}): ProjectBudgetSummary {
  const primaryCurrency = normalizeProjectBudgetCurrency(file.currency);
  const currencies = new Set<string>();
  if (options.currency) currencies.add(normalizeProjectBudgetCurrency(options.currency));
  else {
    currencies.add(primaryCurrency);
    for (const limit of file.limits) currencies.add(normalizeProjectBudgetCurrency(limit.currency));
    for (const entry of file.entries) currencies.add(normalizeProjectBudgetCurrency(entry.currency));
    for (const entry of file.ledger) currencies.add(normalizeProjectBudgetCurrency(entry.currency));
  }

  const entriesById = new Map(file.ledger.map(entry => [entry.id, entry]));
  const summaries: ProjectBudgetCurrencySummary[] = [];
  for (const currency of [...currencies].sort((left, right) => left.localeCompare(right))) {
    let legacySettled = 0n;
    let legacyUnknownCount = 0;
    for (const entry of file.entries) {
      if (normalizeProjectBudgetCurrency(entry.currency) !== currency) continue;
      if (entry.amount === null) legacyUnknownCount++;
      else legacySettled += numberToMicros(entry.amount);
    }

    const currencyEntries = file.ledger.filter(entry => normalizeProjectBudgetCurrency(entry.currency) === currency);
    let estimated = 0n;
    for (const entry of currencyEntries) {
      if (entry.status === "estimated" && entry.estimatedAmount !== undefined) estimated += decimalToMicros(entry.estimatedAmount);
    }
    const operations = replayEntries(currencyEntries, entriesById);

    let reserved = 0n;
    let settled = 0n;
    let released = 0n;
    let pendingReview = 0n;
    let pendingReviewCount = 0;
    let unknownCount = legacyUnknownCount;
    let unknownUnpricedCount = legacyUnknownCount;
    for (const state of operations.values()) {
      if (state.unknownUnpriced) unknownUnpricedCount++;
      if (state.status === "reserved" || state.status === "unknown") {
        if (state.hold !== null) reserved += state.hold;
      } else if (state.status === "pendingReview") {
        pendingReviewCount++;
        if (state.hold !== null) pendingReview += state.hold;
      } else if (state.status === "settled") {
        settled += state.settled;
      }
      released += state.released;
      if (state.status === "unknown") unknownCount++;
    }

    const limit = effectiveProjectBudgetLimit(file, currency);
    const knownOccupancy = settled + legacySettled + reserved + pendingReview;
    const available = limit === null || unknownUnpricedCount > 0 ? null : limit - knownOccupancy;
    summaries.push({
      currency,
      limit: limit === null ? null : microsToDecimal(limit),
      estimated: microsToDecimal(estimated),
      reserved: microsToDecimal(reserved),
      settled: microsToDecimal(settled),
      legacySettled: microsToDecimal(legacySettled),
      released: microsToDecimal(released),
      pendingReview: microsToDecimal(pendingReview),
      available: available === null ? null : microsToDecimal(available),
      overLimit: limit !== null && knownOccupancy > limit,
      pendingReviewCount,
      unknownCount,
      unknownUnpricedCount,
      legacyUnknownCount,
    });
  }

  return {
    projectId: file.projectId ?? "",
    revision: file.revision,
    primaryCurrency,
    updatedAt: file.updatedAt,
    currencies: summaries,
    pendingReviewCount: summaries.reduce((total, item) => total + item.pendingReviewCount, 0),
    unknownCount: summaries.reduce((total, item) => total + item.unknownCount, 0),
  };
}
