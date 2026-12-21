import { Router } from "express";
import { z } from "zod";
import { approvalActionSchema, approvalEventSourceSchema, approvalTargetTypeSchema } from "@solodrama/production";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().post("/", validateFields({
  directory: z.string().min(1).max(4096),
  operationId: z.string().trim().min(1).max(160),
  requestId: z.string().trim().min(1).max(160).optional(),
  targetType: approvalTargetTypeSchema,
  targetId: z.string().trim().min(1).max(160).optional(),
  expectedProductionRevision: z.number().int().min(0),
  expectedTargetHash: z.string().regex(/^[a-f0-9]{64}$/),
  action: approvalActionSchema,
  comment: z.string().trim().max(2000).optional(),
  source: approvalEventSourceSchema.optional(),
}), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.body.directory);
  const actor = u.production.resolveGovernanceActor(req);
  const { directory: _directory, ...input } = req.body;
  const result = await u.production.recordApprovalEvent(cwd, input, actor);
  res.set("Cache-Control", "no-store").json(success(result));
});
