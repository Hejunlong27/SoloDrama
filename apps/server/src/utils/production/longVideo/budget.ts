import type { AuthIdentity } from "@solodrama/multi-tenant-auth";
import type { ProductionEpisodeVideoJob } from "@solodrama/production";
import type { MediaGenerationRequest } from "@solodrama/tools-scaffold/runtime";
import { getMediaPrice } from "@/utils/media/generation";
import { parseMediaPriceQuote, type MediaTaskBudgetQuote } from "@/utils/media/budget";
import { getProjectBudget, reconcileProjectBudget, reserveProjectBudget, settleProjectBudget } from "@/utils/projectBudget";
import type { ProjectBudgetActor } from "@/utils/projectBudget/store";
import type { LongVideoSegment } from "./types";

function actorOf(owner?: AuthIdentity | null): ProjectBudgetActor {
  return owner ? { id: owner.id, role: owner.role } : { id: "system", role: "system" };
}

function invalid(message: string, status = 409, code?: string): never {
  throw Object.assign(new Error(message), { status, ...(code ? { code } : {}) });
}

export function longVideoBudgetOperationId(jobId: string, segmentIndex: number, startedAt: number) {
  return `longVideo:${jobId}:segment:${segmentIndex}:attempt:${startedAt}`;
}

export async function quoteLongVideoSegment(
  cwd: string,
  job: ProductionEpisodeVideoJob,
  segment: LongVideoSegment,
  owner?: AuthIdentity | null,
  signal?: AbortSignal,
) {
  const actor = actorOf(owner);
  const view = await getProjectBudget(cwd, actor);
  const request: MediaGenerationRequest = {
    providerId: job.providerId,
    modelId: job.modelId,
    prompt: segment.prompt || "Tela 长视频分段",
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
  // ACT: solodramaTela 的公开 provider 明确声明本机推理为“¥0（本地）”；多租户网关不可用时仍按该本地零成本声明记账。
  if (job.providerId === "solodramaTela") return { currency: "CNY", amount: "0" } satisfies MediaTaskBudgetQuote;
  invalid("无法确定长视频分段费用，项目预算门禁已阻止派发", 409, "PROJECT_BUDGET_QUOTE_UNAVAILABLE");
}

export async function reserveLongVideoSegment(
  cwd: string,
  job: ProductionEpisodeVideoJob,
  segment: LongVideoSegment,
  operationId: string,
  quote: MediaTaskBudgetQuote,
  owner?: AuthIdentity | null,
) {
  return reserveProjectBudget(cwd, {
    operationId,
    operationType: "longVideo",
    currency: quote.currency,
    estimatedAmount: quote.amount,
    reservedAmount: quote.amount,
    episodeId: job.episodeId,
    shotId: segment.shotId,
    episodeVideoJobId: job.id,
    ...(job.batchId ? { batchId: job.batchId } : {}),
    ...(job.batchItemId ? { batchItemId: job.batchItemId } : {}),
    provider: job.providerId,
    model: job.modelId,
    requestId: operationId,
  }, actorOf(owner));
}

export async function settleLongVideoSegment(
  cwd: string,
  operationId: string,
  quote: MediaTaskBudgetQuote,
  owner?: AuthIdentity | null,
) {
  try {
    if (quote.amount === "0") {
      await settleProjectBudget(cwd, {
        operationId,
        currency: quote.currency,
        settledAmount: "0",
        requestId: operationId,
      }, actorOf(owner));
      return true;
    }
    await reconcileProjectBudget(cwd, {
      operationId,
      action: "acceptedUnknown",
      note: "长视频本地执行未接入钱包，供应商实际费用待核对",
      requestId: operationId,
    }, actorOf(owner));
    return true;
  } catch (cause) {
    console.warn(`长视频分段项目预算结算失败：${operationId}`, cause);
    return false;
  }
}

export async function releaseLongVideoSegment(
  cwd: string,
  operationId: string,
  quote: MediaTaskBudgetQuote,
  notSubmitted: boolean,
  reason: string,
  owner?: AuthIdentity | null,
) {
  try {
    await reconcileProjectBudget(cwd, {
      operationId,
      action: notSubmitted || quote.amount === "0" ? "notSubmitted" : "unknown",
      note: reason,
      requestId: operationId,
    }, actorOf(owner));
  } catch (cause) {
    console.warn(`长视频分段项目预算释放失败：${operationId}`, cause);
  }
}
