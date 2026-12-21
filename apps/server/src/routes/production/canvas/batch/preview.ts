import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().get("/", validateFields({
  directory: z.string().min(1).max(4096),
  sourceIds: z.string().max(20000).optional(),
}, "query"), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.query.directory as string);
  const sourceIds = typeof req.query.sourceIds === "string" ? req.query.sourceIds.split(",").map(item => item.trim()).filter(Boolean) : undefined;
  res.set("Cache-Control", "no-store").json(success(await u.production.previewCanvasBatchImport(cwd, sourceIds?.length ? { sourceIds } : {})));
});
