import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

const sha256 = z.string().regex(/^[a-f0-9]{64}$/);

export default Router().post("/", validateFields({
  directory: z.string().min(1).max(4096),
  expectedRevision: z.number().int().min(0),
  requestId: z.string().trim().min(1).max(128).optional(),
  items: z.array(z.object({
    sourceId: sha256,
    targetType: z.enum(["episode", "character", "location", "prop", "shot", "asset"]).optional(),
    targetId: z.uuid().optional(),
    expectedSourceHash: sha256.optional(),
  })).min(1).max(100),
}), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.body.directory);
  const identity = u.multiTenant.requestIdentity(req);
  const actor = identity ? { id: identity.id, role: identity.role } : { id: "local", role: "system" as const };
  res.set("Cache-Control", "no-store").json(success(await u.production.importCanvasBatch(cwd, req.body.expectedRevision, {
    requestId: req.body.requestId,
    items: req.body.items,
  }, actor)));
});
