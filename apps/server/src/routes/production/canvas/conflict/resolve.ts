import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().post("/", validateFields({
  directory: z.string().min(1).max(4096),
  expectedRevision: z.number().int().min(0),
  bindingId: z.uuid(),
  strategy: z.enum(["useCanvas", "keepProduction", "createCopy", "merge"]),
  expectedSourceHash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  expectedProductionHash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  mergedText: z.string().max(2000000).optional(),
  requestId: z.string().trim().min(1).max(128).optional(),
}), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.body.directory);
  const identity = u.multiTenant.requestIdentity(req);
  const actor = identity ? { id: identity.id, role: identity.role } : { role: "system" as const };
  res.set("Cache-Control", "no-store").json(success(await u.production.resolveCanvasConflict(cwd, req.body.expectedRevision, {
    bindingId: req.body.bindingId,
    strategy: req.body.strategy,
    expectedSourceHash: req.body.expectedSourceHash,
    expectedProductionHash: req.body.expectedProductionHash,
    mergedText: req.body.mergedText,
    requestId: req.body.requestId,
  }, actor)));
});