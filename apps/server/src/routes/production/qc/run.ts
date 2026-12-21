import { Router } from "express";
import { z } from "zod";
import { productionExportProfileSchema, qcScopeSchema } from "@solodrama/production";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().post("/", validateFields({
  directory: z.string().min(1).max(4096),
  operationId: z.string().trim().min(1).max(160),
  requestId: z.string().trim().min(1).max(160).optional(),
  expectedProductionRevision: z.number().int().min(0),
  scope: qcScopeSchema,
  targetId: z.string().trim().min(1).max(160).optional(),
  exportProfile: productionExportProfileSchema.optional(),
  ruleSetVersion: z.string().trim().min(1).max(120).optional(),
}), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.body.directory);
  const actor = u.production.resolveGovernanceActor(req);
  if (!actor) throw Object.assign(new Error("QC 操作需要服务端身份"), { status: 403, code: "QC_ACTOR_REQUIRED" });
  const { directory: _directory, ...input } = req.body;
  res.set("Cache-Control", "no-store").json(success(await u.production.runProjectQc(cwd, input, actor)));
});