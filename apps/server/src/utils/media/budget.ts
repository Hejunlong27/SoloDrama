import { z } from "zod";
import type { AuthIdentity } from "@solodrama/multi-tenant-auth";
import {
  normalizeProjectBudgetCurrency,
  projectBudgetCurrencySchema,
  projectBudgetDecimalAmountSchema,
  projectBudgetOperationTypeSchema,

} from "@solodrama/production";
import {
  getProjectBudget,
  reconcileProjectBudget,
  reserveProjectBudget,
  reserveUnknownProjectBudget,
  settleProjectBudget,
  type ProjectBudgetOperationResult,
} from "@/utils/projectBudget";
import type { ProjectBudgetActor } from "@/utils/projectBudget/store";

const budgetLinkShape = {
  batchId: z.uuid().optional(),
  batchItemId: z.uuid().optional(),
  episodeId: z.uuid().optional(),
  shotId: z.uuid().optional(),
  generationJobId: z.uuid().optional(),
  episodeVideoJobId: z.uuid().optional(),
  attemptId: z.uuid().optional(),
  provider: z.string().trim().min(1).max(256).optional(),
  model: z.string().trim().min(1).max(256).optional(),
};

export const mediaBudgetAttachmentSchema = z.strictObject({
  operationType: projectBudgetOperationTypeSchema,
  operationId: z.string().trim().min(1).max(160).optional(),
  ...budgetLinkShape,
});
export type MediaBudgetAttachment = z.infer<typeof mediaBudgetAttachmentSchema>;

export const mediaTaskChargeReceiptSchema = z.strictObject({
  status: z.enum(["settled", "released", "pendingReview"]),
  amount: projectBudgetDecimalAmountSchema.optional(),
  currency: projectBudgetCurrencySchema.optional(),
});
export type MediaTaskChargeReceipt = z.infer<typeof mediaTaskChargeReceiptSchema>;

export const mediaTaskProjectBudgetSchema = z.strictObject({
  operationId: z.string().trim().min(1).max(160),
  operationType: projectBudgetOperationTypeSchema,
  currency: projectBudgetCurrencySchema,
  estimatedAmount: projectBudgetDecimalAmountSchema.optional(),
  reservedAmount: projectBudgetDecimalAmountSchema.optional(),
  settledAmount: projectBudgetDecimalAmountSchema.optional(),
  releasedAmount: projectBudgetDecimalAmountSchema.optional(),
  ...budgetLinkShape,
  status: z.enum(["pending", "reserved", "settled", "released", "pendingReview", "unknown"]),
  actorId: z.string().trim().min(1).max(128),
  actorRole: z.enum(["user", "admin", "system"]),
  error: z.string().max(4000).optional(),
});
export type MediaTaskProjectBudget = z.infer<typeof mediaTaskProjectBudgetSchema>;

export type MediaTaskBudgetQuote = {
  currency: string;
  amount: string;
};

function invalid(message: string, status = 400, code?: string): never {
  throw Object.assign(new Error(message), { status, ...(code ? { code } : {}) });
}

function actorOf(owner?: AuthIdentity | null): ProjectBudgetActor {
  return owner ? { id: owner.id, role: owner.role } : { id: "system", role: "system" };
}

function actorFromBudget(budget: MediaTaskProjectBudget): ProjectBudgetActor {
  return { id: budget.actorId, role: budget.actorRole };
}

function trimAmount(value: string) {
  const [whole, fraction = ""] = value.split(".");
  const trimmed = fraction.replace(/0+$/, "");
  return trimmed ? `${whole}.${trimmed}` : whole;
}

export function canonicalMediaBudgetAmount(value: unknown) {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) return undefined;
    const fixed = value.toFixed(6);
    if (!/^\d+(?:\.\d{1,6})?$/.test(fixed)) return undefined;
    return trimAmount(fixed);
  }
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  if (!/^\d+(?:\.\d+)?$/.test(text) || text.length > 64) return undefined;
  const [whole, fraction = ""] = text.split(".");
  if (fraction.length > 6) return canonicalMediaBudgetAmount(Number(text));
  const normalizedWhole = whole!.replace(/^0+(?=\d)/, "");
  return trimAmount(fraction ? `${normalizedWhole}.${fraction}` : normalizedWhole);
}

export function parseMediaPriceQuote(
  raw: { price?: string; amount?: unknown; currency?: unknown } | null | undefined,
  defaultCurrency: string,
): MediaTaskBudgetQuote | undefined {
  if (!raw) return undefined;
  let fallbackCurrency: string;
  try { fallbackCurrency = normalizeProjectBudgetCurrency(defaultCurrency); }
  catch { return undefined; }
  const explicitAmount = canonicalMediaBudgetAmount(raw.amount);
  if (explicitAmount !== undefined && typeof raw.currency === "string") {
    try { return { currency: normalizeProjectBudgetCurrency(raw.currency), amount: explicitAmount }; }
    catch { return undefined; }
  }
  if (typeof raw.price !== "string") return undefined;
  const text = raw.price.trim();
  if (!text || /未知|unknown|unavailable/i.test(text)) return undefined;
  const number = text.match(/([0-9]+(?:\.[0-9]+)?)/)?.[1];
  if (!number) return undefined;
  const amount = canonicalMediaBudgetAmount(number);
  if (amount === undefined) return undefined;
  const code = text.match(/\b(CNY|RMB|USD)\b/i)?.[1]?.toUpperCase();
  const currency = code === "USD" ? "USD" : code === "CNY" || code === "RMB" ? "CNY"
    : /[¥￥]/.test(text) ? "CNY" : /\$/.test(text) ? "USD" : fallbackCurrency;
  return { currency, amount };
}

export async function createMediaTaskProjectBudget(
  cwd: string,
  taskId: string,
  rawAttachment: MediaBudgetAttachment,
  rawPrice: { price?: string; amount?: unknown; currency?: unknown } | null | undefined,
  owner?: AuthIdentity | null,
  provider?: string,
  model?: string,
  allowUnknown = false,
) {
  const attachment = mediaBudgetAttachmentSchema.parse(rawAttachment);
  const actor = actorOf(owner);
  const view = await getProjectBudget(cwd, actor);
  const operationId = attachment.operationId ?? taskId;
  const links = {
    ...(attachment.batchId ? { batchId: attachment.batchId } : {}),
    ...(attachment.batchItemId ? { batchItemId: attachment.batchItemId } : {}),
    ...(attachment.episodeId ? { episodeId: attachment.episodeId } : {}),
    ...(attachment.shotId ? { shotId: attachment.shotId } : {}),
    ...(attachment.generationJobId ? { generationJobId: attachment.generationJobId } : {}),
    ...(attachment.episodeVideoJobId ? { episodeVideoJobId: attachment.episodeVideoJobId } : {}),
    ...(attachment.attemptId ? { attemptId: attachment.attemptId } : {}),
    ...(provider ? { provider } : {}),
    ...(model ? { model } : {}),
  };
  const quote = parseMediaPriceQuote(rawPrice, view.primaryCurrency);
  if (quote) {
    return {
      budget: mediaTaskProjectBudgetSchema.parse({
        operationId,
        operationType: attachment.operationType,
        currency: normalizeProjectBudgetCurrency(quote.currency),
        estimatedAmount: quote.amount,
        reservedAmount: quote.amount,
        ...links,
        status: "pending",
        actorId: actor.id,
        actorRole: actor.role,
      }),
      amount: quote.amount,
      currency: normalizeProjectBudgetCurrency(quote.currency),
    };
  }
  if (!allowUnknown) invalid("无法确定本次生成费用，项目预算门禁已阻止派发", 409, "PROJECT_BUDGET_QUOTE_UNAVAILABLE");
  const currency = normalizeProjectBudgetCurrency(view.primaryCurrency);
  const summary = view.summary.currencies.find(item => item.currency === currency);
  if (summary && summary.limit !== null) {
    invalid("项目已设置预算上限，当前媒体模型缺少可核验报价，项目预算门禁已阻止派发", 409, "PROJECT_BUDGET_QUOTE_UNAVAILABLE");
  }
  const result = await reserveUnknownProjectBudget(cwd, {
    operationId,
    operationType: attachment.operationType,
    currency,
    ...links,
    mediaTaskId: taskId,
    requestId: taskId,
  }, actor);
  const budget = mediaTaskProjectBudgetSchema.parse({
    operationId,
    operationType: attachment.operationType,
    currency,
    ...links,
    status: "unknown",
    actorId: actor.id,
    actorRole: actor.role,
  });
  return { budget: applyOperationResult(budget, result) };
}

export function mediaBudgetAttachmentFromTaskBudget(budget: MediaTaskProjectBudget): MediaBudgetAttachment {
  return mediaBudgetAttachmentSchema.parse({
    operationType: budget.operationType,
    ...(budget.batchId ? { batchId: budget.batchId } : {}),
    ...(budget.batchItemId ? { batchItemId: budget.batchItemId } : {}),
    ...(budget.episodeId ? { episodeId: budget.episodeId } : {}),
    ...(budget.shotId ? { shotId: budget.shotId } : {}),
    ...(budget.generationJobId ? { generationJobId: budget.generationJobId } : {}),
    ...(budget.episodeVideoJobId ? { episodeVideoJobId: budget.episodeVideoJobId } : {}),
    ...(budget.attemptId ? { attemptId: budget.attemptId } : {}),
    ...(budget.provider ? { provider: budget.provider } : {}),
    ...(budget.model ? { model: budget.model } : {}),
  });
}

function budgetStatus(status: ProjectBudgetOperationResult["status"]): MediaTaskProjectBudget["status"] {
  if (status === "settled") return "settled";
  if (status === "released" || status === "reversed") return "released";
  if (status === "pendingReview") return "pendingReview";
  if (status === "unknown") return "unknown";
  if (status === "reserved" || status === "estimated") return "reserved";
  return "pending";
}

function applyOperationResult(budget: MediaTaskProjectBudget, result: ProjectBudgetOperationResult, error?: string) {
  const status = budgetStatus(result.status);
  return mediaTaskProjectBudgetSchema.parse({
    ...budget,
    status,
    ...(result.entry.reservedAmount !== undefined ? { reservedAmount: result.entry.reservedAmount } : {}),
    ...(status === "settled" && result.entry.settledAmount !== undefined ? { settledAmount: result.entry.settledAmount } : {}),
    ...((status === "released" || status === "settled") && result.entry.releasedAmount !== undefined ? { releasedAmount: result.entry.releasedAmount } : {}),
    ...(error ? { error } : { error: undefined }),
  });
}

function errorMessage(cause: unknown) {
  return (cause instanceof Error ? cause.message : String(cause)).slice(0, 4000);
}

export async function ensureMediaTaskProjectBudget(cwd: string, taskId: string, rawBudget: MediaTaskProjectBudget) {
  const budget = mediaTaskProjectBudgetSchema.parse(rawBudget);
  if (budget.status !== "pending" && budget.status !== "reserved") return budget;
  const result = await reserveProjectBudget(cwd, {
    operationId: budget.operationId,
    operationType: budget.operationType,
    currency: budget.currency,
    estimatedAmount: budget.estimatedAmount,
    reservedAmount: budget.reservedAmount,
    mediaTaskId: taskId,
    ...(budget.batchId ? { batchId: budget.batchId } : {}),
    ...(budget.batchItemId ? { batchItemId: budget.batchItemId } : {}),
    ...(budget.episodeId ? { episodeId: budget.episodeId } : {}),
    ...(budget.shotId ? { shotId: budget.shotId } : {}),
    ...(budget.generationJobId ? { generationJobId: budget.generationJobId } : {}),
    ...(budget.episodeVideoJobId ? { episodeVideoJobId: budget.episodeVideoJobId } : {}),
    ...(budget.attemptId ? { attemptId: budget.attemptId } : {}),
    ...(budget.provider ? { provider: budget.provider } : {}),
    ...(budget.model ? { model: budget.model } : {}),
    requestId: taskId,
  }, actorFromBudget(budget));
  return applyOperationResult(budget, result);
}

export async function settleMediaTaskProjectBudget(
  cwd: string,
  taskId: string,
  rawBudget: MediaTaskProjectBudget,
  settlement: { kind: "wallet"; receipt?: MediaTaskChargeReceipt } | { kind: "localSuccess" },
) {
  const budget = mediaTaskProjectBudgetSchema.parse(rawBudget);
  // ACT: 未知报价预算沿用现有账本的 unknown 终态，等待人工核对，不自动改写为 0 或已结算。
  if (budget.status === "settled" || budget.status === "released" || budget.status === "unknown") return budget;
  const actor = actorFromBudget(budget);
  try {
    if (settlement.kind === "wallet") {
      const receipt = settlement.receipt;
      if (receipt?.status === "settled") {
        if (!receipt.amount || !receipt.currency) {
          const result = await reconcileProjectBudget(cwd, {
            operationId: budget.operationId,
            action: "acceptedUnknown",
            note: "钱包已结算但未返回可核对金额",
            requestId: taskId,
          }, actor);
          return applyOperationResult(budget, result, "钱包已结算但缺少实际金额，项目预算保留待核对");
        }
        if (normalizeProjectBudgetCurrency(receipt.currency) !== normalizeProjectBudgetCurrency(budget.currency)) {
          const result = await reconcileProjectBudget(cwd, {
            operationId: budget.operationId,
            action: "unknown",
            note: `钱包结算币种 ${receipt.currency} 与预算预占币种 ${budget.currency} 不一致`,
            requestId: taskId,
          }, actor);
          return applyOperationResult(budget, result, "钱包结算币种与项目预算币种不一致");
        }
        const result = await settleProjectBudget(cwd, {
          operationId: budget.operationId,
          currency: receipt.currency,
          settledAmount: receipt.amount,
          requestId: taskId,
        }, actor);
        return applyOperationResult(budget, result);
      }
      if (receipt?.status === "released") {
        const result = await reconcileProjectBudget(cwd, {
          operationId: budget.operationId,
          action: "notSubmitted",
          note: "钱包预占已释放",
          requestId: taskId,
        }, actor);
        return applyOperationResult(budget, result);
      }
      const result = await reconcileProjectBudget(cwd, {
        operationId: budget.operationId,
        action: "acceptedUnknown",
        note: "钱包结算结果待核对",
        requestId: taskId,
      }, actor);
      return applyOperationResult(budget, result);
    }
    if (canonicalMediaBudgetAmount(budget.reservedAmount) === "0") {
      const result = await settleProjectBudget(cwd, {
        operationId: budget.operationId,
        currency: budget.currency,
        settledAmount: "0",
        requestId: taskId,
      }, actor);
      return applyOperationResult(budget, result);
    }
    const result = await reconcileProjectBudget(cwd, {
      operationId: budget.operationId,
      action: "acceptedUnknown",
      note: "本地执行未接入钱包，供应商实际费用待核对",
      requestId: taskId,
    }, actor);
    return applyOperationResult(budget, result);
  } catch (cause) {
    return mediaTaskProjectBudgetSchema.parse({ ...budget, error: errorMessage(cause) });
  }
}

export async function releaseMediaTaskProjectBudget(
  cwd: string,
  taskId: string,
  rawBudget: MediaTaskProjectBudget,
  options: {
    receipt?: MediaTaskChargeReceipt;
    notSubmitted?: boolean;
    pendingReview?: boolean;
    unknown?: boolean;
    reason?: string;
  },
) {
  const budget = mediaTaskProjectBudgetSchema.parse(rawBudget);
  if (budget.status === "settled" || budget.status === "released" || budget.status === "unknown") return budget;
  if (options.receipt?.status === "settled") {
    return settleMediaTaskProjectBudget(cwd, taskId, budget, { kind: "wallet", receipt: options.receipt });
  }
  const actor = actorFromBudget(budget);
  try {
    const action = options.pendingReview || options.receipt?.status === "pendingReview" ? "acceptedUnknown"
      : options.unknown && !options.notSubmitted ? "unknown" : "notSubmitted";
    const note = options.reason ?? (action === "acceptedUnknown" ? "供应商已接单或交付证据待核对"
      : action === "unknown" ? "供应商提交状态未知，费用待核对" : "确认未提交供应商");
    const result = await reconcileProjectBudget(cwd, {
      operationId: budget.operationId,
      action,
      note,
      requestId: taskId,
    }, actor);
    return applyOperationResult(budget, result);
  } catch (cause) {
    return mediaTaskProjectBudgetSchema.parse({ ...budget, error: errorMessage(cause) });
  }
}
