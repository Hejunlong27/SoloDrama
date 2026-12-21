import type { BillingChargeReceipt, BillingSettlement, BillingUsage } from "@solodrama/multi-tenant-billing";
import {
  batchCostSummarySchema,
  normalizeProjectBudgetCurrency,
  type BatchCostSummary,
  type BatchMoney,
  type MediaBatchPlan,
} from "@solodrama/production";
import type { MediaGenerationRequest } from "@solodrama/tools-scaffold/runtime";
import { getMediaPrice } from "@/utils/media/generation";
import { parseMediaPriceQuote } from "@/utils/media/budget";
import {
  getProjectBudget,
  getProjectBudgetSummary,
  reconcileProjectBudget,
  reserveProjectBudget,
  settleProjectBudget,
} from "@/utils/projectBudget";
import { decimalToMicros, microsToDecimal, replayProjectBudgetOperation } from "@/utils/projectBudget/state";
import { readProjectBudget, resolveProjectBudgetScope, type ProjectBudgetActor } from "@/utils/projectBudget/store";
import { batchStore } from "./store";

export type BatchBudgetCapability = "unavailable" | "walletOnly" | "projectBudget";

export type BatchBudgetQuoteItem = {
  index: number;
  targetId: string;
  quote?: BatchMoney;
  error?: string;
};

export type BatchBudgetQuote = {
  capability: BatchBudgetCapability;
  available: boolean;
  items: BatchBudgetQuoteItem[];
  total: BatchCostSummary;
};

export type BatchBudgetReservation = {
  requestId: string;
  itemIds: string[];
  delegatedToMediaTasks: boolean;
};

export type BatchBudgetRequestItem = {
  index: number;
  mediaType: "image" | "video" | "audio";
  request: MediaGenerationRequest;
  directory?: string;
};

export type BatchBudgetAttemptInput = {
  batchId?: string;
  itemId: string;
  attemptId: string;
  requestId: string;
  mediaType: "image" | "video" | "audio";
  directory?: string;
  request: MediaGenerationRequest;
  actor?: { id: string; role: "user" | "admin" } | null;
};

export type BatchBudgetContext = {
  directory?: string;
  actor?: { id: string; role: "user" | "admin" } | null;
};

export type BatchBudgetAttemptContext = BatchBudgetContext & {
  operationId?: string;
  settledAmount?: string;
  releasedAmount?: string;
  currency?: string;
  reason?: string;
};

export interface BatchBudgetPort {
  capability(): BatchBudgetCapability;
  quoteBatch(plan: MediaBatchPlan, requests?: BatchBudgetRequestItem[]): Promise<BatchBudgetQuote>;
  reserveBatch(plan: MediaBatchPlan, requestId: string, context?: BatchBudgetContext): Promise<BatchBudgetReservation>;
  reserveAttempt(input: BatchBudgetAttemptInput): Promise<BillingChargeReceipt>;
  settleAttempt(attemptId: string, usage: BillingUsage, context?: BatchBudgetAttemptContext): Promise<BillingSettlement>;
  releaseAttempt(attemptId: string, reason: string, context?: BatchBudgetAttemptContext): Promise<void>;
  reconcileAttempt(attemptId: string, context?: BatchBudgetAttemptContext): Promise<"settled" | "released" | "pendingReview" | "unknown">;
  summarize(batchId: string, context?: BatchBudgetContext): Promise<BatchCostSummary>;
}

function invalid(message: string, status = 400, code?: string): never {
  throw Object.assign(new Error(message), { status, ...(code ? { code } : {}) });
}

function emptySummary(): BatchCostSummary {
  return { entries: [], unknownCount: 0, pendingReviewCount: 0 };
}

function actorOf(actor?: { id: string; role: "user" | "admin" } | null): ProjectBudgetActor {
  return actor ? { id: actor.id, role: actor.role } : { id: "system", role: "system" };
}

function currencyOf(value: string): BatchMoney["currency"] | undefined {
  const normalized = normalizeProjectBudgetCurrency(value);
  return normalized === "CNY" || normalized === "USD" ? normalized : undefined;
}

function parseBatchQuote(value: unknown, defaultCurrency: string): BatchMoney | undefined {
  const quote = parseMediaPriceQuote(value as { price?: string; amount?: unknown; currency?: unknown }, defaultCurrency);
  if (!quote) return undefined;
  const currency = currencyOf(quote.currency);
  if (!currency) return undefined;
  return { currency, amount: quote.amount };
}

function summaryEntry(currency: BatchMoney["currency"], estimated: bigint): BatchCostSummary["entries"][number] {
  return { currency, estimated: microsToDecimal(estimated), reserved: "0", settled: "0", released: "0", pendingReview: "0" };
}

function estimatedFromPlan(plan: MediaBatchPlan) {
  const totals = new Map<BatchMoney["currency"], bigint>();
  for (const item of plan.items) {
    if (!item.costEstimate) continue;
    const currency = currencyOf(item.costEstimate.currency);
    if (!currency) continue;
    totals.set(currency, (totals.get(currency) ?? 0n) + decimalToMicros(item.costEstimate.amount));
  }
  return totals;
}

// ACT: 批次级只做聚合预检，不创建额外预算持有；每个子任务由 mediaTasks 以独立 Attempt 原子预占，避免父子重复占用同一笔预算。
export function createProjectBudgetBatchBudgetPort(): BatchBudgetPort {
  return {
    capability() {
      return "projectBudget";
    },
    async quoteBatch(plan, requests = []) {
      if (this.capability() !== "projectBudget") return { capability: "unavailable", available: false, items: [], total: emptySummary() };
      const defaults = new Map<string, string>();
      const items: BatchBudgetQuoteItem[] = await Promise.all(requests.map(async request => {
        const targetId = plan.items[request.index]?.targetId ?? "";
        let raw: unknown;
        try {
          raw = await getMediaPrice(request.directory, request.mediaType, request.request);
        } catch (cause) {
          if (request.request.providerId === "solodramaTela") {
            return { index: request.index, targetId, quote: { currency: "CNY", amount: "0" } };
          }
          return { index: request.index, targetId, error: cause instanceof Error ? cause.message : "报价不可用" };
        }
        let defaultCurrency = "CNY";
        if (request.directory) {
          defaultCurrency = defaults.get(request.directory) ?? "";
          if (!defaultCurrency) {
            try { defaultCurrency = (await getProjectBudget(request.directory)).primaryCurrency; }
            catch { defaultCurrency = "CNY"; }
            defaults.set(request.directory, defaultCurrency);
          }
        }
        const quote = parseBatchQuote(raw, defaultCurrency) ?? (request.request.providerId === "solodramaTela" ? { currency: "CNY" as const, amount: "0" } : undefined);
        if (!quote) return { index: request.index, targetId, error: "报价不可用或币种不受支持" };
        return { index: request.index, targetId, quote };
      }));
      const totals = new Map<BatchMoney["currency"], bigint>();
      for (const item of items) {
        if (!item.quote) continue;
        totals.set(item.quote.currency, (totals.get(item.quote.currency) ?? 0n) + decimalToMicros(item.quote.amount));
      }
      const entries = [...totals].sort(([left], [right]) => left.localeCompare(right)).map(([currency, amount]) => summaryEntry(currency, amount));
      return {
        capability: "projectBudget",
        available: true,
        items,
        total: batchCostSummarySchema.parse({ entries, unknownCount: items.filter(item => !item.quote).length, pendingReviewCount: 0 }),
      };
    },
    async reserveBatch(plan, requestId, context = {}) {
      if (!context.directory) invalid("批次预算预检缺少项目目录", 409, "BATCH_BUDGET_CONTEXT_REQUIRED");
      const actor = actorOf(context.actor);
      for (const [currency, estimatedMicros] of estimatedFromPlan(plan)) {
        const summary = await getProjectBudgetSummary(context.directory, { currency }, actor);
        const entry = summary.currencies.find(item => normalizeProjectBudgetCurrency(item.currency) === currency);
        if (!entry || entry.limit === null) continue;
        if (entry.unknownUnpricedCount > 0 || entry.available === null) invalid("项目存在未知费用，无法确认批次预算余量", 409, "PROJECT_BUDGET_UNKNOWN_AMOUNT");
        if (estimatedMicros > decimalToMicros(entry.available)) invalid("项目预算不足以预检整个批次", 409, "PROJECT_BUDGET_EXCEEDED");
      }
      return { requestId, itemIds: plan.items.map(item => item.targetId), delegatedToMediaTasks: true };
    },
    async reserveAttempt(input) {
      if (!input.directory) invalid("批次 Attempt 预占缺少项目目录", 409, "BATCH_BUDGET_CONTEXT_REQUIRED");
      const actor = actorOf(input.actor);
      const defaultCurrency = (await getProjectBudget(input.directory, actor)).primaryCurrency;
      let quote: BatchMoney | undefined;
      try {
        quote = parseBatchQuote(await getMediaPrice(input.directory, input.mediaType, input.request), defaultCurrency);
      } catch (cause) {
        if (input.request.providerId !== "solodramaTela") {
          invalid(`批次 Attempt 无法获取报价，项目预算门禁已阻止派发：${cause instanceof Error ? cause.message : "报价不可用"}`, 409, "PROJECT_BUDGET_QUOTE_UNAVAILABLE");
        }
        quote = { currency: "CNY", amount: "0" };
      }
      if (!quote) {
        quote = input.request.providerId === "solodramaTela" ? { currency: "CNY", amount: "0" } : undefined;
      }
      if (!quote) invalid("批次 Attempt 没有可核验报价，项目预算门禁已阻止派发", 409, "PROJECT_BUDGET_QUOTE_UNAVAILABLE");
      const result = await reserveProjectBudget(input.directory, {
        operationId: input.attemptId,
        operationType: "mediaTask",
        currency: quote.currency,
        estimatedAmount: quote.amount,
        reservedAmount: quote.amount,
        ...(input.batchId ? { batchId: input.batchId } : {}),
        batchItemId: input.itemId,
        attemptId: input.attemptId,
        mediaTaskId: input.requestId,
        provider: input.request.providerId,
        model: input.request.modelId,
        requestId: input.requestId,
      }, actor);
      return {
        status: result.status === "settled" ? "settled" : result.status === "released" ? "released" : "reserved",
        amount: result.entry.settledAmount ?? result.entry.reservedAmount ?? quote.amount,
        currency: quote.currency,
      };
    },
    async settleAttempt(attemptId, usage, context = {}) {
      if (!context.directory) invalid("批次 Attempt 结算缺少项目目录", 409, "BATCH_BUDGET_CONTEXT_REQUIRED");
      if (!context.settledAmount) invalid("批次 Attempt 结算必须提供实际金额，未知费用不能记为 0", 409, "BATCH_BUDGET_SETTLEMENT_AMOUNT_REQUIRED");
      const operationId = context.operationId ?? attemptId;
      const actor = actorOf(context.actor);
      const result = await settleProjectBudget(context.directory, {
        operationId,
        ...(context.currency ? { currency: context.currency } : {}),
        settledAmount: context.settledAmount,
        ...(context.releasedAmount ? { releasedAmount: context.releasedAmount } : {}),
        requestId: attemptId,
      }, actor);
      if (result.status !== "settled") invalid("批次 Attempt 尚未进入已结算状态", 409, "BATCH_BUDGET_SETTLEMENT_INCOMPLETE");
      const currency = currencyOf(result.entry.currency);
      if (!currency) invalid("批次预算币种不受支持", 409, "BATCH_BUDGET_CURRENCY_UNSUPPORTED");
      return { status: "settled", amount: result.entry.settledAmount ?? context.settledAmount, currency, capped: false };
    },
    async releaseAttempt(attemptId, reason, context = {}) {
      if (!context.directory) invalid("批次 Attempt 释放缺少项目目录", 409, "BATCH_BUDGET_CONTEXT_REQUIRED");
      await reconcileProjectBudget(context.directory, {
        operationId: context.operationId ?? attemptId,
        action: "notSubmitted",
        note: context.reason ?? reason,
        requestId: attemptId,
      }, actorOf(context.actor));
    },
    async reconcileAttempt(attemptId, context = {}) {
      if (!context.directory) return "unknown";
      const scope = await resolveProjectBudgetScope(context.directory, actorOf(context.actor));
      const loaded = await readProjectBudget(scope);
      const operation = replayProjectBudgetOperation(loaded.file, context.operationId ?? attemptId);
      if (!operation) return "unknown";
      if (operation.status === "settled") return "settled";
      if (operation.status === "released" || operation.status === "reversed") return "released";
      if (operation.status === "pendingReview") return "pendingReview";
      return "unknown";
    },
    async summarize(batchId, context = {}) {
      if (!context.directory) return emptySummary();
      const actor = actorOf(context.actor);
      const scope = await batchStore.resolveScope(context.directory, { id: actor.id, role: actor.role });
      const batch = await batchStore.get(scope, batchId);
      const budgetScope = await resolveProjectBudgetScope(context.directory, actor);
      const loaded = await readProjectBudget(budgetScope);
      const ledger = loaded.file.ledger.filter(entry => entry.batchId === batchId && currencyOf(entry.currency));
      const estimate = new Map<BatchMoney["currency"], bigint>();
      for (const item of batch.costEstimate.entries) estimate.set(item.currency, decimalToMicros(item.estimated));
      const currencies = new Set<BatchMoney["currency"]>([
        ...batch.costEstimate.entries.map(item => item.currency),
        ...batch.costActual.entries.map(item => item.currency),
        ...ledger.map(entry => currencyOf(entry.currency)!).filter(Boolean),
      ]);
      const ops = new Map<string, ReturnType<typeof replayProjectBudgetOperation>>();
      for (const entry of ledger) ops.set(entry.operationId, replayProjectBudgetOperation(loaded.file, entry.operationId));
      const totals = new Map<BatchMoney["currency"], { reserved: bigint; settled: bigint; released: bigint; pendingReview: bigint; estimated: bigint }>();
      let unknownCount = 0;
      let pendingReviewCount = 0;
      for (const state of ops.values()) {
        if (!state) continue;
        const currency = currencyOf(state.currency);
        if (!currency) continue;
        const total = totals.get(currency) ?? { reserved: 0n, settled: 0n, released: 0n, pendingReview: 0n, estimated: 0n };
        if (state.status === "reserved" || state.status === "unknown") {
          if (state.holdMicros !== null) total.reserved += state.holdMicros;
        } else if (state.status === "pendingReview") {
          pendingReviewCount++;
          if (state.holdMicros !== null) total.pendingReview += state.holdMicros;
        } else if (state.status === "settled") {
          total.settled += state.settledMicros;
        }
        total.released += state.releasedMicros;
        if (state.status === "unknown") unknownCount++;
        totals.set(currency, total);
      }
      for (const entry of ledger) if (entry.status === "estimated" && entry.estimatedAmount) {
        const currency = currencyOf(entry.currency);
        if (!currency) continue;
        const total = totals.get(currency) ?? { reserved: 0n, settled: 0n, released: 0n, pendingReview: 0n, estimated: 0n };
        total.estimated += decimalToMicros(entry.estimatedAmount);
        totals.set(currency, total);
      }
      const entries = [...currencies].sort((left, right) => left.localeCompare(right)).map(currency => {
        const total = totals.get(currency) ?? { reserved: 0n, settled: 0n, released: 0n, pendingReview: 0n, estimated: 0n };
        const estimateEntry = estimate.get(currency);
        const estimated = estimateEntry !== undefined && estimateEntry > 0n ? estimateEntry : total.estimated;
        return {
          currency,
          estimated: microsToDecimal(estimated),
          reserved: microsToDecimal(total.reserved),
          settled: microsToDecimal(total.settled),
          released: microsToDecimal(total.released),
          pendingReview: microsToDecimal(total.pendingReview),
        };
      });
      return batchCostSummarySchema.parse({
        entries,
        unknownCount: ledger.length ? unknownCount : batch.costActual.unknownCount,
        pendingReviewCount: ledger.length ? pendingReviewCount : batch.costActual.pendingReviewCount,
      });
    },
  };
}


// ACT: 仅保留钱包委托占位实现供旧调用显式注入；正式服务使用 createProjectBudgetBatchBudgetPort。
export function createWalletOnlyBatchBudgetPort(): BatchBudgetPort {
  return {
    capability() { return "walletOnly"; },
    async quoteBatch(plan, requests = []) {
      const items: BatchBudgetQuoteItem[] = requests.map(item => {
        const quote = plan.items[item.index]?.costEstimate;
        return { index: item.index, targetId: plan.items[item.index]?.targetId ?? "", ...(quote ? { quote } : { error: "报价不可用" }) };
      });
      return { capability: "walletOnly", available: false, items, total: emptySummary() };
    },
    async reserveBatch(plan, requestId) { return { requestId, itemIds: plan.items.map(item => item.targetId), delegatedToMediaTasks: true }; },
    async reserveAttempt() { invalid("钱包模式由 mediaTasks 负责预占", 409, "BATCH_BUDGET_DELEGATED_TO_MEDIA_TASKS"); },
    async settleAttempt() { invalid("钱包模式由 mediaTasks 负责结算", 409, "BATCH_BUDGET_DELEGATED_TO_MEDIA_TASKS"); },
    async releaseAttempt() { invalid("钱包模式由 mediaTasks 负责释放", 409, "BATCH_BUDGET_DELEGATED_TO_MEDIA_TASKS"); },
    async reconcileAttempt() { return "unknown"; },
    async summarize() { return emptySummary(); },
  };
}

export const batchBudgetPort: BatchBudgetPort = createProjectBudgetBatchBudgetPort();
