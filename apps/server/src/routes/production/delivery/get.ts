import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().get("/", validateFields({
  directory: z.string().min(1).max(4096),
  deliveryId: z.uuid(),
}, "query"), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.query.directory as string);
  const actor = u.production.resolveGovernanceActor(req);
  res.set("Cache-Control", "no-store").json(success(await u.production.getDelivery(cwd, { deliveryId: req.query.deliveryId }, actor)));
});