import { Router } from "express";
import { z } from "zod";
import { approvalTargetTypeSchema } from "@solodrama/production";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().get("/", validateFields({
  directory: z.string().min(1).max(4096),
  targetType: approvalTargetTypeSchema.optional(),
  targetId: z.string().trim().min(1).max(160).optional(),
  includeHistory: z.enum(["true", "false"]).optional(),
}, "query"), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.query.directory as string);
  const actor = u.production.resolveGovernanceActor(req);
  const { directory: _directory, ...query } = req.query;
  res.set("Cache-Control", "no-store").json(success(await u.production.getApprovalList(cwd, query, actor)));
});
