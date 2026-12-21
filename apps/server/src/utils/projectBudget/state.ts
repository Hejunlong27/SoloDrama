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

type ReplayState = {
  status: ProjectBudgetLedgerStatus | null;
  hold: bigint | null;
  settled: bigint;
  released: bigint;
  unknownUnpriced: boolean;
};

function emptyReplayState(): ReplayState {
  return { status: null, hold: null, settled: 0n, released: 0n, unknownUnpriced: false };
}

function applyLedgerEntry(
  state: ReplayState,
  entry: ProjectBudgetLedgerEntry,
  entriesById: Map<string, ProjectBudgetLedgerEntry>,
) {
  if (entry.status === "reserved") {
    state.status = "reserved";
    state.hold = entry.reservedAmount !== undefined
      ? decimalToMicros(entry.reservedAmount)
      : entry.estimatedAmount !== undefined ? decimalToMicros(entry.estimatedAmount) : state.hold;
    state.unknownUnpriced = state.hold === null;
    return;
  }
  if (entry.status === "pendingReview") {
    state.status = "pendingReview";
    if (entry.reservedAmount !== undefined) state.hold = decimalToMicros(entry.reservedAmount);
    state.unknownUnpriced = state.hold === null;
    return;
  }
  if (entry.status === "settled") {
    state.hold = null;
    if (entry.settledAmount === undefined) {
      state.status = "unknown";
      state.unknownUnpriced = true;
      return;
    }
    state.status = "settled";
    state.settled = decimalToMicros(entry.settledAmount);
    state.unknownUnpriced = false;
    return;
  }
  if (entry.status === "released") {
    const previousHold = state.hold;
    state.hold = null;
    state.status = "released";
    state.released = entry.releasedAmount !== undefined
      ? decimalToMicros(entry.releasedAmount)
      : previousHold ?? 0n;
    state.unknownUnpriced = false;
    return;
  }
  if (entry.status === "unknown") {
    state.status = "unknown";
    if (entry.reservedAmount !== undefined) state.hold = decimalToMicros(entry.reservedAmount);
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
      state.status = state.settled === 0n ? "reversed" : "settled";
      state.unknownUnpriced = false;
      return;
    }
    if (target.status === "reserved" || target.status === "pendingReview" || target.status === "unknown") {
      state.hold = null;
      state.status = "released";
      state.released = entry.releasedAmount !== undefined
        ? decimalToMicros(entry.releasedAmount)
        : target.reservedAmount !== undefined ? decimalToMicros(target.reservedAmount) : state.released;
      state.unknownUnpriced = false;
    }
  }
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

    let estimated = 0n;
    const operations = new Map<string, ReplayState>();
    for (const entry of file.ledger) {
      if (normalizeProjectBudgetCurrency(entry.currency) !== currency) continue;
      if (entry.status === "estimated" && entry.estimatedAmount !== undefined) estimated += decimalToMicros(entry.estimatedAmount);
      const state = operations.get(entry.operationId) ?? emptyReplayState();
      applyLedgerEntry(state, entry, entriesById);
      operations.set(entry.operationId, state);
    }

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

