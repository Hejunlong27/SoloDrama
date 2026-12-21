import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().post("/", validateFields({
  directory: z.string().min(1).max(4096),
  operationId: z.string().trim().min(1).max(160),
  requestId: z.string().trim().min(1).max(160).optional(),
  deliveryId: z.uuid(),
  expectedDeliveryRevision: z.number().int().min(0),
  note: z.string().trim().max(2000).optional(),
}), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.body.directory);
  const actor = u.production.resolveGovernanceActor(req);
  const { directory: _directory, ...input } = req.body;
  res.set("Cache-Control", "no-store").json(success(await u.production.deliverProject(cwd, input, actor)));
});