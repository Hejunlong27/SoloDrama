import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().post("/", validateFields({
  directory: z.string().min(1).max(4096),
  expectedRevision: z.number().int().min(0),
  canvasPath: z.string().trim().min(1).max(4096),
  targets: z.array(z.object({
    entityType: z.enum(["episode", "character", "location", "prop", "shot", "asset"]),
    entityId: z.uuid(),
  })).min(1).max(500).optional(),
  requestId: z.string().trim().min(1).max(128).optional(),
}), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.body.directory);
  const identity = u.multiTenant.requestIdentity(req);
  const actor = identity ? { id: identity.id, role: identity.role } : { role: "system" as const };
  res.set("Cache-Control", "no-store").json(success(await u.production.publishProductionChanges(cwd, req.body.expectedRevision, {
    canvasPath: req.body.canvasPath,
    targets: req.body.targets,
    requestId: req.body.requestId,
  }, actor)));
});