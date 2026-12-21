import type { BillingChargeReceipt, BillingSettlement, BillingUsage } from "@solodrama/multi-tenant-billing";
import type { BatchCostSummary, BatchMoney, MediaBatchPlan } from "@solodrama/production";
import type { MediaGenerationRequest } from "@solodrama/tools-scaffold/runtime";
import { getMediaPrice } from "@/utils/media/generation";
import { modelGateway } from "@/utils/multiTenant/gateway";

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
  itemId: string;
  attemptId: string;
  requestId: string;
  mediaType: "image" | "video" | "audio";
  directory?: string;
  request: MediaGenerationRequest;
  actor?: { id: string; role: "user" | "admin" } | null;
};

export interface BatchBudgetPort {
  capability(): BatchBudgetCapability;
  quoteBatch(plan: MediaBatchPlan, requests?: BatchBudgetRequestItem[]): Promise<BatchBudgetQuote>;
  reserveBatch(plan: MediaBatchPlan, requestId: string): Promise<BatchBudgetReservation>;
  reserveAttempt(input: BatchBudgetAttemptInput): Promise<BillingChargeReceipt>;
  settleAttempt(attemptId: string, usage: BillingUsage): Promise<BillingSettlement>;
  releaseAttempt(attemptId: string, reason: string): Promise<void>;
  reconcileAttempt(attemptId: string): Promise<"settled" | "released" | "pendingReview" | "unknown">;
  summarize(batchId: string): Promise<BatchCostSummary>;
}

function emptySummary(): BatchCostSummary {
  return { entries: [], unknownCount: 0, pendingReviewCount: 0 };
}

function parseQuote(value: unknown): BatchMoney | undefined {
  if (!value || typeof value !== "object") return undefined;
  const quote = value as { amount?: unknown; currency?: unknown };
  if (typeof quote.amount !== "string" || !/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/.test(quote.amount)) return undefined;
  if (quote.currency !== "CNY" && quote.currency !== "USD") return undefined;
  return { currency: quote.currency, amount: quote.amount };
}

function moneyToMicros(amount: string) {
  const [whole, fraction = ""] = amount.split(".");
  return BigInt(whole!) * 1000000n + BigInt(fraction.padEnd(6, "0"));
}

// ACT: 批次层不创建新的钱包账本；实际预占、结算和释放仍由 mediaTasks/modelGateway 负责。
export function createWalletOnlyBatchBudgetPort(): BatchBudgetPort {
  return {
    capability() {
      return modelGateway.enabled() ? "walletOnly" : "unavailable";
    },
    async quoteBatch(plan, requests = []) {
      const capability = this.capability();
      if (capability === "unavailable") return { capability, available: false, items: [], total: emptySummary() };
      const items: BatchBudgetQuoteItem[] = [];
      for (const item of requests) {
        const targetId = plan.items[item.index]?.targetId ?? "";
        try {
          const quote = await getMediaPrice(item.directory, item.mediaType, item.request);
          const money = parseQuote(quote);
          items.push({ index: item.index, targetId, ...(money ? { quote: money } : { error: "报价不可用" }) });
        } catch (cause) {
          items.push({ index: item.index, targetId, error: cause instanceof Error ? cause.message : "报价不可用" });
        }
      }
      const currencies = new Map<"CNY" | "USD", bigint>();
      for (const item of items) {
        if (!item.quote) continue;
        const micros = moneyToMicros(item.quote.amount);
        currencies.set(item.quote.currency, (currencies.get(item.quote.currency) ?? 0n) + micros);
      }
      const entries = [...currencies].sort(([left], [right]) => left.localeCompare(right)).map(([currency, value]) => {
        const fraction = (value % 1000000n).toString().padStart(6, "0").replace(/0+$/, "");
        return { currency, estimated: fraction ? `${value / 1000000n}.${fraction}` : (value / 1000000n).toString(), reserved: "0", settled: "0", released: "0", pendingReview: "0" };
      });
      return { capability, available: true, items, total: { entries, unknownCount: items.filter(item => !item.quote).length, pendingReviewCount: 0 } };
    },
    async reserveBatch(plan, requestId) {
      return { requestId, itemIds: plan.items.map(item => item.targetId), delegatedToMediaTasks: true };
    },
    async reserveAttempt() {
      throw Object.assign(new Error("批次钱包预占由 mediaTasks 负责，不能绕过当前媒体任务服务"), { status: 409, code: "BATCH_BUDGET_DELEGATED_TO_MEDIA_TASKS" });
    },
    async settleAttempt() {
      throw Object.assign(new Error("批次钱包结算由 mediaTasks 负责，不能绕过当前媒体任务服务"), { status: 409, code: "BATCH_BUDGET_DELEGATED_TO_MEDIA_TASKS" });
    },
    async releaseAttempt() {
      throw Object.assign(new Error("批次钱包释放由 mediaTasks 负责，不能绕过当前媒体任务服务"), { status: 409, code: "BATCH_BUDGET_DELEGATED_TO_MEDIA_TASKS" });
    },
    async reconcileAttempt() {
      return "unknown";
    },
    async summarize() {
      return emptySummary();
    },
  };
}

export const batchBudgetPort: BatchBudgetPort = createWalletOnlyBatchBudgetPort();
