import { Router } from "express";
import { z } from "zod";
import { episodeScriptBatchItemSchema, episodeScriptBatchOperationKind, maxBatchItems } from "@solodrama/production";
import { validateFields } from "@/lib/middleware";
import { error, success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().post("/", validateFields({
  directory: z.string().min(1).max(4096),
  expectedRevision: z.number().int().min(0),
  operationType: z.literal("write"),
  operationKind: z.literal(episodeScriptBatchOperationKind),
  planHash: z.string().regex(/^[a-f0-9]{64}$/),
  requestId: z.string().trim().min(1).max(128),
  items: z.array(episodeScriptBatchItemSchema).min(1).max(maxBatchItems),
}), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.body.directory);
  const identity = u.multiTenant.requestIdentity(req);
  const actor = identity ? { id: identity.id, role: identity.role } : { id: "local", role: "system" as const };
  const result = await u.production.applyEpisodeScriptBatch(cwd, {
    requestId: req.body.requestId,
    expectedRevision: req.body.expectedRevision,
    planHash: req.body.planHash,
    items: req.body.items,
  }, actor);
  res.set("Cache-Control", "no-store");
  if (!result.applied) {
    res.status(409).json(error(result.batch ? "批量写入批次未应用" : "批量写入计划存在冲突或无效项", result, 409));
    return;
  }
  res.json(success(result));
});
