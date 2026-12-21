import { randomUUID } from "node:crypto";
import {
  normalizeProjectBudgetCurrency,
} from "@solodrama/production";
import type { BillingUsage, ModelExecution, ModelFinalization } from "@solodrama/multi-tenant-gateway/types";
import { modelGateway } from "@/utils/multiTenant/gateway";
import {
  getProjectBudget,
  reconcileProjectBudget,
  reserveProjectBudget,
  reserveUnknownProjectBudget,
  settleProjectBudget,
  type ProjectBudgetOperationResult,
} from "@/utils/projectBudget";
import type { ProjectBudgetActor } from "@/utils/projectBudget/store";

export type TextBudgetReservation = {
  operationId: string;
  requestId: string;
  currency: string;
  reservedAmount?: string;
  unknown: boolean;
  actorId: string;
  actorRole: "user" | "admin" | "system";
  provider: string;
  model: string;
};

export type TextBudgetLinks = {
  batchId?: string;
  batchItemId?: string;
  episodeId?: string;
  shotId?: string;
  generationJobId?: string;
  episodeVideoJobId?: string;
  attemptId?: string;
};

export type TextBudgetOutcome = {
  submitted?: boolean;
  billing?: ModelFinalization;
  execution?: ModelExecution;
  usage?: BillingUsage;
  note?: string;
};

export type TextBudgetFinalizeResult = {
  ok: boolean;
  status?: ProjectBudgetOperationResult["status"];
  error?: string;
};

function invalid(message: string, status = 409, code?: string): never {
  throw Object.assign(new Error(message), { status, ...(code ? { code } : {}) });
}

function actorOf(actor?: { id: string; role: "user" | "admin" | "system" } | null): ProjectBudgetActor {
  return actor ? { id: actor.id, role: actor.role } : { id: "system", role: "system" };
}

function reservationActor(reservation: TextBudgetReservation): ProjectBudgetActor {
  return { id: reservation.actorId, role: reservation.actorRole };
}

export async function quoteTextBudget(providerId: string, modelId: string, payload: unknown) {
  if (!modelGateway.enabled()) {
    invalid("当前文本模型未提供可核验报价，项目预算门禁已阻止派发", 409, "PROJECT_BUDGET_QUOTE_UNAVAILABLE");
  }
  let quote: { amount: string; currency: string };
  try {
    quote = await modelGateway.quoteRequest("text", providerId, modelId, payload);
  } catch (cause) {
    invalid(`无法确定本次文本模型费用，项目预算门禁已阻止派发：${cause instanceof Error ? cause.message : "报价不可用"}`, 409, "PROJECT_BUDGET_QUOTE_UNAVAILABLE");
  }
  return { currency: normalizeProjectBudgetCurrency(quote.currency), amount: quote.amount };
}

export async function reserveTextBudget(
  cwd: string,
  input: {
    requestId?: string;
    operationId?: string;
    providerId: string;
    modelId: string;
    payload: unknown;
    actor?: { id: string; role: "user" | "admin" | "system" } | null;
    links?: TextBudgetLinks;
  },
): Promise<TextBudgetReservation> {
  const requestId = input.requestId?.trim() || randomUUID();
  const operationId = input.operationId ?? `text:${requestId}`;
  const actor = actorOf(input.actor);
  if (!modelGateway.enabled()) {
    const view = await getProjectBudget(cwd, actor);
    const currency = normalizeProjectBudgetCurrency(view.primaryCurrency);
    const summary = view.summary.currencies.find(item => item.currency === currency);
    if (summary && summary.limit !== null) {
      invalid("项目已设置预算上限，当前文本模型没有可核验报价，项目预算门禁已阻止派发", 409, "PROJECT_BUDGET_QUOTE_UNAVAILABLE");
    }
    await reserveUnknownProjectBudget(cwd, {
      operationId,
      operationType: "textModel",
      currency,
      provider: input.providerId,
      model: input.modelId,
      requestId,
      ...(input.links?.batchId ? { batchId: input.links.batchId } : {}),
      ...(input.links?.batchItemId ? { batchItemId: input.links.batchItemId } : {}),
      ...(input.links?.episodeId ? { episodeId: input.links.episodeId } : {}),
      ...(input.links?.shotId ? { shotId: input.links.shotId } : {}),
      ...(input.links?.generationJobId ? { generationJobId: input.links.generationJobId } : {}),
      ...(input.links?.episodeVideoJobId ? { episodeVideoJobId: input.links.episodeVideoJobId } : {}),
      ...(input.links?.attemptId ? { attemptId: input.links.attemptId } : {}),
    }, actor);
    return {
      operationId,
      requestId,
      currency,
      unknown: true,
      actorId: actor.id,
      actorRole: actor.role,
      provider: input.providerId,
      model: input.modelId,
    };
  }
  const quote = await quoteTextBudget(input.providerId, input.modelId, input.payload);
  await reserveProjectBudget(cwd, {
    operationId,
    operationType: "textModel",
    currency: quote.currency,
    estimatedAmount: quote.amount,
    reservedAmount: quote.amount,
    provider: input.providerId,
    model: input.modelId,
    requestId,
    ...(input.links?.batchId ? { batchId: input.links.batchId } : {}),
    ...(input.links?.batchItemId ? { batchItemId: input.links.batchItemId } : {}),
    ...(input.links?.episodeId ? { episodeId: input.links.episodeId } : {}),
    ...(input.links?.shotId ? { shotId: input.links.shotId } : {}),
    ...(input.links?.generationJobId ? { generationJobId: input.links.generationJobId } : {}),
    ...(input.links?.episodeVideoJobId ? { episodeVideoJobId: input.links.episodeVideoJobId } : {}),
    ...(input.links?.attemptId ? { attemptId: input.links.attemptId } : {}),
  }, actor);
  return {
    operationId,
    requestId,
    currency: quote.currency,
    reservedAmount: quote.amount,
    unknown: false,
    actorId: actor.id,
    actorRole: actor.role,
    provider: input.providerId,
    model: input.modelId,
  };
}

function mismatch(reservation: TextBudgetReservation, currency: string) {
  return !currency || normalizeProjectBudgetCurrency(currency) !== normalizeProjectBudgetCurrency(reservation.currency);
}

export async function finalizeTextBudget(
  cwd: string,
  reservation: TextBudgetReservation,
  outcome: TextBudgetOutcome,
): Promise<TextBudgetFinalizeResult> {
  if (reservation.unknown) return { ok: true, status: "unknown" };
  const actor = reservationActor(reservation);
  try {
    const billing = outcome.billing;
    if (billing) {
      if (billing.status === "settled") {
        if (!billing.amount || !billing.currency) {
          const result = await reconcileProjectBudget(cwd, {
            operationId: reservation.operationId,
            action: "acceptedUnknown",
            note: outcome.note ?? "钱包文本结算缺少实际金额，项目预算待核对",
            requestId: reservation.requestId,
          }, actor);
          return { ok: true, status: result.status };
        }
        if (mismatch(reservation, billing.currency)) {
          const result = await reconcileProjectBudget(cwd, {
            operationId: reservation.operationId,
            action: "unknown",
            note: `钱包结算币种 ${billing.currency} 与项目预算预占币种 ${reservation.currency} 不一致`,
            requestId: reservation.requestId,
          }, actor);
          return { ok: true, status: result.status, error: "钱包结算币种与项目预算币种不一致" };
        }
        const result = await settleProjectBudget(cwd, {
          operationId: reservation.operationId,
          currency: billing.currency,
          settledAmount: billing.amount,
          requestId: reservation.requestId,
        }, actor);
        return { ok: true, status: result.status };
      }
      if (billing.status === "released") {
        const result = await reconcileProjectBudget(cwd, {
          operationId: reservation.operationId,
          action: "notSubmitted",
          note: outcome.note ?? "钱包预占已释放",
          requestId: reservation.requestId,
        }, actor);
        return { ok: true, status: result.status };
      }
      const result = await reconcileProjectBudget(cwd, {
        operationId: reservation.operationId,
        action: "acceptedUnknown",
        note: outcome.note ?? "钱包文本结算待核对",
        requestId: reservation.requestId,
      }, actor);
      return { ok: true, status: result.status };
    }
    if (outcome.execution && outcome.usage) {
      const actual = modelGateway.quote(outcome.execution, outcome.usage);
      if (actual) {
        if (mismatch(reservation, actual.currency)) {
          const result = await reconcileProjectBudget(cwd, {
            operationId: reservation.operationId,
            action: "unknown",
            note: `文本实际计费币种 ${actual.currency} 与项目预算预占币种 ${reservation.currency} 不一致`,
            requestId: reservation.requestId,
          }, actor);
          return { ok: true, status: result.status, error: "文本计费币种与项目预算币种不一致" };
        }
        const result = await settleProjectBudget(cwd, {
          operationId: reservation.operationId,
          currency: actual.currency,
          settledAmount: actual.amount,
          requestId: reservation.requestId,
        }, actor);
        return { ok: true, status: result.status };
      }
    }
    if (outcome.submitted === false) {
      const result = await reconcileProjectBudget(cwd, {
        operationId: reservation.operationId,
        action: "notSubmitted",
        note: outcome.note ?? "文本模型请求未提交",
        requestId: reservation.requestId,
      }, actor);
      return { ok: true, status: result.status };
    }
    const result = await reconcileProjectBudget(cwd, {
      operationId: reservation.operationId,
      action: "unknown",
      note: outcome.note ?? "文本模型提交或费用未知，项目预算待核对",
      requestId: reservation.requestId,
    }, actor);
    return { ok: true, status: result.status };
  } catch (cause) {
    const error = (cause instanceof Error ? cause.message : String(cause)).slice(0, 4000);
    console.warn(`文本项目预算结算失败：${reservation.operationId}`, cause);
    return { ok: false, error };
  }
}
