import { Router } from "express";
import { z } from "zod";
import { productionExportProfileSchema } from "@solodrama/production";
import { validateFields } from "@/lib/middleware";
import { error, success } from "@/lib/responseFormat";
import { ProductionExportQcError } from "@/utils/production/export";
import u from "@/utils";

export default Router().post("/", validateFields({
  directory: z.string().min(1).max(4096),
  operationId: z.string().trim().min(1).max(160),
  requestId: z.string().trim().min(1).max(160).optional(),
  expectedProductionRevision: z.number().int().min(0),
  outputPath: z.string().trim().min(1).max(4096),
  exportProfile: productionExportProfileSchema.optional(),
  registerAsset: z.boolean().optional(),
}), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.body.directory);
  const actor = u.production.resolveGovernanceActor(req);
  const controller = new AbortController();
  const close = () => controller.abort();
  res.once("close", close);
  req.once("aborted", close);
  try {
    const { directory: _directory, ...input } = req.body;
    res.set("Cache-Control", "no-store").json(success(await u.production.exportDelivery(cwd, input, actor, { signal: controller.signal })));
  } catch (cause) {
    if (cause instanceof ProductionExportQcError) {
      const summary = cause.blockers.map(item => item.message).join("；");
      res.status(409).json(error(`正式交付导出未通过质量门禁：${summary}`, {
        code: cause.code,
        blockers: cause.blockers,
        qc: cause.qc,
        ...(cause.deliveryId ? { deliveryId: cause.deliveryId } : {}),
        ...(cause.qcRunId ? { qcRunId: cause.qcRunId } : {}),
      }, 409));
      return;
    }
    const failure = cause as { status?: number; code?: string; deliveryId?: string };
    if (failure?.status === 409 && failure?.code === "DELIVERY_ASSET_REGISTRATION_PENDING") {
      res.status(409).json(error(cause instanceof Error ? cause.message : "交付 Asset 登记待处理", { code: failure.code, deliveryId: failure.deliveryId ?? null }, 409));
      return;
    }
    throw cause;
  } finally {
    res.off("close", close);
    req.off("aborted", close);
  }
});