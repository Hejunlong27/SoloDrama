import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().get("/", validateFields({
  directory: z.string().min(1).max(4096),
  currency: z.string().trim().min(1).max(16).optional(),
  operationId: z.string().trim().min(1).max(160).optional(),
  operationType: z.string().trim().min(1).max(64).optional(),
  status: z.string().trim().min(1).max(64).optional(),
  batchId: z.uuid().optional(),
  batchItemId: z.uuid().optional(),
  episodeId: z.uuid().optional(),
  shotId: z.uuid().optional(),
  generationJobId: z.uuid().optional(),
  episodeVideoJobId: z.uuid().optional(),
  mediaTaskId: z.uuid().optional(),
  attemptId: z.uuid().optional(),
  walletRequestId: z.string().trim().min(1).max(128).optional(),
  provider: z.string().trim().min(1).max(256).optional(),
  model: z.string().trim().min(1).max(256).optional(),
  from: z.coerce.number().finite().nonnegative().optional(),
  to: z.coerce.number().finite().nonnegative().optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
  offset: z.coerce.number().int().min(0).optional(),
}, "query"), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.query.directory as string);
  const identity = u.multiTenant.requestIdentity(req);
  const actor = identity ? { id: identity.id, role: identity.role } : { id: "local", role: "system" as const };
  const { directory: _directory, ...query } = req.query;
  res.set("Cache-Control", "no-store").json(success(await u.projectBudget.queryProjectBudgetLedger(cwd, query, actor)));
});
