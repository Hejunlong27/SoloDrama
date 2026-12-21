import { Router } from "express";
import { z } from "zod";
import { batchMoneySchema, maxBatchConcurrency, maxBatchItems, mediaBatchGenerationTypeSchema } from "@solodrama/production";
import { validateFields } from "@/lib/middleware";
import { error, success } from "@/lib/responseFormat";
import u from "@/utils";

const targetSchema = z.object({
  clientItemId: z.string().trim().min(1).max(128).optional(),
  targetType: z.enum(["shot", "character", "location", "prop"]),
  targetId: z.uuid(),
  variantId: z.uuid().optional(),
  targetRevision: z.number().int().nonnegative().optional(),
});

export default Router().post("/", validateFields({
  directory: z.string().min(1).max(4096),
  expectedRevision: z.number().int().min(0),
  operationType: z.literal("mediaGeneration"),
  generationType: mediaBatchGenerationTypeSchema,
  targets: z.array(targetSchema).min(1).max(maxBatchItems),
  commonParameters: z.record(z.string(), z.json()),
  concurrency: z.number().int().min(1).max(maxBatchConcurrency),
  planHash: z.string().regex(/^[a-f0-9]{64}$/),
  requestId: z.string().trim().min(1).max(128),
  costLimit: batchMoneySchema.optional(),
}), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.body.directory);
  const identity = u.multiTenant.requestIdentity(req);
  const actor = identity ? { id: identity.id, role: identity.role } : { id: "local", role: "system" as const };
  const result = await u.production.submitMediaGenerationBatch(cwd, {
    operationType: "mediaGeneration",
    generationType: req.body.generationType,
    targets: req.body.targets,
    commonParameters: req.body.commonParameters,
    concurrency: req.body.concurrency,
    expectedRevision: req.body.expectedRevision,
    planHash: req.body.planHash,
    requestId: req.body.requestId,
    ...(req.body.costLimit ? { costLimit: req.body.costLimit } : {}),
  }, actor);
  res.set("Cache-Control", "no-store");
  if (!result.submitted) {
    res.status(409).json(error(result.batch ? "媒体批次未提交" : "媒体批次计划存在冲突或无效项", result, 409));
    return;
  }
  res.json(success(result));
});
