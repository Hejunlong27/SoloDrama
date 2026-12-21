import { createHash } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { productionExportProfileSchema } from "@solodrama/production";
import { validateFields } from "@/lib/middleware";
import { error, success } from "@/lib/responseFormat";
import { ProductionExportQcError } from "@/utils/production/export";
import u from "@/utils";

export default Router().post("/", validateFields({
  directory: z.string().min(1).max(4096), outputPath: z.string().min(1).max(4096),
  width: z.number().int().min(2).max(8192).optional(), height: z.number().int().min(2).max(8192).optional(), fps: z.number().positive().max(120).optional(),
  mode: z.enum(["draft", "formal"]).optional(), requireAudio: z.boolean().optional(), requireSubtitle: z.boolean().optional(),
  operationId: z.string().trim().min(1).max(160).optional(), requestId: z.string().trim().min(1).max(160).optional(),
  expectedProductionRevision: z.number().int().min(0).optional(),
}), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.body.directory);
  const mode = req.body.mode ?? "draft";
  const controller = new AbortController();
  const close = () => controller.abort();
  res.once("close", close);
  req.once("aborted", close);
  try {
    if (mode === "formal") {
      const actor = u.production.resolveGovernanceActor(req);
      if (!actor) throw Object.assign(new Error("正式导出需要服务端身份"), { status: 403, code: "DELIVERY_ACTOR_REQUIRED" });
      const document = await u.production.readProduction(cwd);
      if (!document) throw Object.assign(new Error("Production 数据不存在，无法正式导出"), { status: 409, code: "DELIVERY_PRODUCTION_NOT_READY" });
      const expectedProductionRevision = req.body.expectedProductionRevision ?? document.revision;
      const format = req.body.outputPath.toLowerCase().endsWith(".mov") ? "mov" : "mp4";
      const exportProfile = productionExportProfileSchema.parse({
        version: "production-export-v1",
        width: req.body.width ?? document.output.width,
        height: req.body.height ?? document.output.height,
        fps: req.body.fps ?? document.output.fps,
        format,
        requireAudio: req.body.requireAudio === true,
        requireSubtitle: req.body.requireSubtitle === true,
      });
      const operationId = req.body.operationId ?? `timeline:formal:${createHash("sha256").update(JSON.stringify({
        expectedProductionRevision,
        outputPath: req.body.outputPath,
        exportProfile,
      })).digest("hex").slice(0, 40)}`;
      const result = await u.production.exportDelivery(cwd, {
        operationId,
        requestId: req.body.requestId,
        expectedProductionRevision,
        outputPath: req.body.outputPath,
        exportProfile,
        registerAsset: true,
      }, actor, { signal: controller.signal });
      const record = result.delivery.delivery;
      res.set("Cache-Control", "no-store").json(success({
        outputPath: record.output.path,
        assetId: record.output.assetId,
        bytes: record.output.bytes,
        mode: "formal",
        productionRevision: record.sourceProductionRevision,
        registeredProductionRevision: record.registeredProductionRevision,
        timelineSnapshotHash: record.timelineHash,
        selectionSnapshotHash: record.selectionHash,
        outputHash: record.output.sha256,
        width: record.exportProfile.width,
        height: record.exportProfile.height,
        fps: record.exportProfile.fps,
        clips: record.target.selectedTakes,
        deliveryId: record.id,
        deliveryStatus: record.status,
        deliveryEffectiveStatus: result.delivery.effectiveStatus,
        deliveryBlockers: result.delivery.blockers,
        qcRunId: record.qcRunId,
        qcSummary: record.qcSummary,
        reused: result.reused,
      }));
      return;
    }
    res.json(success(await u.production.exportProduction(cwd, req.body.outputPath, {
      mode,
      width: req.body.width,
      height: req.body.height,
      fps: req.body.fps,
      requireAudio: req.body.requireAudio === true,
      requireSubtitle: req.body.requireSubtitle === true,
      signal: controller.signal,
    })));
  } catch (cause) {
    if (cause instanceof ProductionExportQcError) {
      const summary = cause.blockers.map(item => item.message).join("；");
      res.status(409).json(error(`正式导出未通过质量门禁：${summary}`, {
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