import { Router } from "express";
import { z } from "zod";
import { episodeScriptBatchItemSchema, episodeScriptBatchOperationKind, maxBatchItems } from "@solodrama/production";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().post("/", validateFields({
  directory: z.string().min(1).max(4096),
  expectedRevision: z.number().int().min(0),
  operationType: z.literal("write"),
  operationKind: z.literal(episodeScriptBatchOperationKind),
  items: z.array(episodeScriptBatchItemSchema).min(1).max(maxBatchItems),
}), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.body.directory);
  res.set("Cache-Control", "no-store").json(success(await u.production.previewEpisodeScriptBatch(cwd, req.body.expectedRevision, req.body.items)));
});
