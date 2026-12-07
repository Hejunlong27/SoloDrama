import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().post("/", validateFields({ directory: z.string().min(1).max(4096), expectedRevision: z.number().int().min(0) }), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.body.directory);
  const document = await u.production.syncPackProduction(cwd, req.body.expectedRevision);
  res.set("Cache-Control", "no-store").json(success(document ?? await u.production.loadProduction(cwd)));
});
