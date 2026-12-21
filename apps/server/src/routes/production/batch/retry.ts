import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().post("/", validateFields({
  directory: z.string().min(1).max(4096),
  batchId: z.uuid(),
  expectedBatchRevision: z.number().int().min(0),
  itemIds: z.array(z.uuid()).min(1).max(500).optional(),
  requestId: z.string().trim().min(1).max(128),
}), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.body.directory);
  const identity = u.multiTenant.requestIdentity(req);
  const actor = identity ? { id: identity.id, role: identity.role } : { id: "local", role: "system" as const };
  res.set("Cache-Control", "no-store").json(success(await u.production.retryBatchExecution(cwd, {
    batchId: req.body.batchId,
    expectedBatchRevision: req.body.expectedBatchRevision,
    requestId: req.body.requestId,
    ...(req.body.itemIds ? { itemIds: req.body.itemIds } : {}),
  }, actor)));
});
