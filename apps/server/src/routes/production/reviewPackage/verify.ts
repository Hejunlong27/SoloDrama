import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().post("/", validateFields({
  directory: z.string().min(1).max(4096),
  packageDirectory: z.string().min(1).max(4096),
  material: z.enum(["rights", "titleConfirmation"]),
  note: z.string().trim().max(2000).optional(),
  operationId: z.string().trim().min(1).max(160).optional(),
}), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.body.directory);
  const actor = u.production.resolveGovernanceActor(req);
  if (!actor) throw Object.assign(new Error("材料核验需要服务端身份"), { status: 403, code: "REVIEW_ACTOR_REQUIRED" });
  const result = await u.production.verifyReviewMaterial(cwd, {
    packageDirectory: req.body.packageDirectory,
    material: req.body.material,
    note: req.body.note,
    operationId: req.body.operationId,
  }, actor);
  res.set("Cache-Control", "no-store").json(success(result));
});
