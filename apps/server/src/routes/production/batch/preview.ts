import { Router } from "express";
import { z } from "zod";
import { episodeScriptBatchItemSchema, episodeScriptBatchOperationKind, maxBatchConcurrency, maxBatchItems } from "@solodrama/production";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().post("/", validateFields({
  directory: z.string().min(1).max(4096),
  expectedRevision: z.number().int().min(0),
  operationType: z.enum(["write", "mediaGeneration"]),
  operationKind: z.string().max(80).optional(),
  generationType: z.enum(["shotVideo", "assetReference"]).optional(),
  items: z.array(z.unknown()).max(maxBatchItems).optional(),
  targets: z.array(z.unknown()).max(maxBatchItems).optional(),
  commonParameters: z.record(z.string(), z.json()).optional(),
  concurrency: z.number().int().min(1).max(maxBatchConcurrency).optional(),
  costLimit: z.unknown().optional(),
}), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.body.directory);
  if (req.body.operationType === "write") {
    if (req.body.operationKind !== episodeScriptBatchOperationKind) throw Object.assign(new Error("批量写入操作类型无效"), { status: 400 });
    const items = z.array(episodeScriptBatchItemSchema).min(1).max(maxBatchItems).parse(req.body.items);
    res.set("Cache-Control", "no-store").json(success(await u.production.previewEpisodeScriptBatch(cwd, req.body.expectedRevision, items)));
    return;
  }
  res.set("Cache-Control", "no-store").json(success(await u.production.previewMediaGenerationBatch(cwd, req.body.expectedRevision, {
    operationType: "mediaGeneration",
    generationType: req.body.generationType,
    targets: req.body.targets,
    commonParameters: req.body.commonParameters,
    concurrency: req.body.concurrency,
    ...(req.body.costLimit !== undefined ? { costLimit: req.body.costLimit } : {}),
  })));
});
