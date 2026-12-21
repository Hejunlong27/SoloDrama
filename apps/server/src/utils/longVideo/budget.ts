import type { AuthIdentity } from "@solodrama/multi-tenant-auth";
import type { MediaGenerationRequest } from "@solodrama/tools-scaffold/runtime";
import type { LongVideoSegment } from "@/utils/production/longVideo/types";
import { getMediaPrice } from "@/utils/media/generation";
import { parseMediaPriceQuote, type MediaTaskBudgetQuote } from "@/utils/media/budget";
import { getProjectBudget, reconcileProjectBudget, reserveProjectBudget, settleProjectBudget } from "@/utils/projectBudget";
import type { ProjectBudgetActor } from "@/utils/projectBudget/store";

export type CanvasLongVideoBudgetActor = {
  id: string;
  role: "user" | "admin" | "system";
};

export function canvasLongVideoBudgetActor(
  owner?: AuthIdentity | null,
  stored?: CanvasLongVideoBudgetActor,
): ProjectBudgetActor {
  if (stored) return { id: stored.id, role: stored.role };
  return owner ? { id: owner.id, role: owner.role } : { id: "system", role: "system" };
}

export function canvasLongVideoBudgetOperationId(jobId: string, segmentIndex: number, startedAt: number) {
  return `canvasLongVideo:${jobId}:segment:${segmentIndex}:attempt:${startedAt}`;
}

export async function quoteCanvasLongVideoSegment(
  cwd: string,
  segment: LongVideoSegment,
  actor: ProjectBudgetActor,
  signal?: AbortSignal,
) {
  const view = await getProjectBudget(cwd, actor);
  const request: MediaGenerationRequest = {
    providerId: "solodramaTela",
    modelId: "minimaxH3Balanced",
    prompt: segment.prompt || "Tela 画布长视频分段",
    duration: Math.max(1, segment.plannedFrames / 24),
  };
  let rawPrice: { price?: string; amount?: unknown; currency?: unknown } | null = null;
  try {
    const price = await getMediaPrice(cwd, "video", request, signal);
    if (price) rawPrice = price as unknown as { price?: string; amount?: unknown; currency?: unknown };
  } catch (cause) {
    if (signal?.aborted) throw cause;
  }
  const quote = parseMediaPriceQuote(rawPrice, view.primaryCurrency);
  if (quote) return quote;
  // ACT: solodramaTela 的公开 provider 明确声明本机推理为“¥0（本地）”。
  return { currency: "CNY", amount: "0" } satisfies MediaTaskBudgetQuote;
}

export async function reserveCanvasLongVideoSegment(
  cwd: string,
  jobId: string,
  segment: LongVideoSegment,
  operationId: string,
  quote: MediaTaskBudgetQuote,
  actor: ProjectBudgetActor,
) {
  return reserveProjectBudget(cwd, {
    operationId,
    operationType: "longVideo",
    currency: quote.currency,
    estimatedAmount: quote.amount,
    reservedAmount: quote.amount,
    provider: "solodramaTela",
    model: "minimaxH3Balanced",
    requestId: operationId,
  }, actor);
}

export async function settleCanvasLongVideoSegment(
  cwd: string,
  operationId: string,
  quote: MediaTaskBudgetQuote,
  actor: ProjectBudgetActor,
) {
  try {
    if (quote.amount === "0") {
      await settleProjectBudget(cwd, {
        operationId,
        currency: quote.currency,
        settledAmount: "0",
        requestId: operationId,
      }, actor);
      return true;
    }
    await reconcileProjectBudget(cwd, {
      operationId,
      action: "acceptedUnknown",
      note: "画布长视频本地执行未接入钱包，供应商实际费用待核对",
      requestId: operationId,
    }, actor);
    return true;
  } catch (cause) {
    console.warn(`画布长视频分段项目预算结算失败：${operationId}`, cause);
    return false;
  }
}

export async function releaseCanvasLongVideoSegment(
  cwd: string,
  operationId: string,
  quote: MediaTaskBudgetQuote,
  notSubmitted: boolean,
  reason: string,
  actor: ProjectBudgetActor,
) {
  try {
    await reconcileProjectBudget(cwd, {
      operationId,
      action: notSubmitted || quote.amount === "0" ? "notSubmitted" : "unknown",
      note: reason,
      requestId: operationId,
    }, actor);
  } catch (cause) {
    console.warn(`画布长视频分段项目预算释放失败：${operationId}`, cause);
  }
}
