import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { error, success } from "@/lib/responseFormat";
import { ProductionExportQcError } from "@/utils/production/export";
import u from "@/utils";

export default Router().post("/", validateFields({
  directory: z.string().min(1).max(4096), outputPath: z.string().min(1).max(4096),
  width: z.number().int().min(2).max(8192).optional(), height: z.number().int().min(2).max(8192).optional(), fps: z.number().positive().max(120).optional(),
  mode: z.enum(["draft", "formal"]).optional(), requireAudio: z.boolean().optional(), requireSubtitle: z.boolean().optional(),
}), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.body.directory);
  const controller = new AbortController();
  const close = () => controller.abort();
  res.once("close", close);
  req.once("aborted", close);
  try {
    res.json(success(await u.production.exportProduction(cwd, req.body.outputPath, {
      mode: req.body.mode, width: req.body.width, height: req.body.height, fps: req.body.fps,
      requireAudio: req.body.requireAudio === true, requireSubtitle: req.body.requireSubtitle === true, signal: controller.signal,
    })));
  } catch (cause) {
    if (cause instanceof ProductionExportQcError) {
      const summary = cause.blockers.map(item => item.message).join("；");
      res.status(409).json(error(`正式导出未通过质量门禁：${summary}`, { code: "PRODUCTION_QC_BLOCKED", blockers: cause.blockers, qc: cause.qc }, 409));
      return;
    }
    throw cause;
  } finally {
    res.off("close", close);
    req.off("aborted", close);
  }
});
