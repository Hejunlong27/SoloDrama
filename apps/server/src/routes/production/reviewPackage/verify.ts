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
}), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.body.directory);
  const result = await u.production.verifyReviewMaterial(cwd, {
    packageDirectory: req.body.packageDirectory,
    material: req.body.material,
    note: req.body.note,
  }, u.multiTenant.requestIdentity(req));
  res.set("Cache-Control", "no-store").json(success(result));
});
