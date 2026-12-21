import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

const limitUpdateSchema = z.strictObject({
  currency: z.string().trim().min(1).max(16),
  amount: z.string().trim().min(1).max(32).nullable(),
});

export default Router().put("/", validateFields({
  directory: z.string().min(1).max(4096),
  expectedRevision: z.number().int().min(0),
  currency: z.string().trim().min(1).max(16).optional(),
  limits: z.array(limitUpdateSchema).min(1).max(32),
  reason: z.string().trim().min(1).max(500).optional(),
}), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.body.directory);
  const identity = u.multiTenant.requestIdentity(req);
  const actor = identity ? { id: identity.id, role: identity.role } : { id: "local", role: "system" as const };
  const result = await u.projectBudget.updateProjectBudget(cwd, req.body.expectedRevision, {
    ...(req.body.currency ? { currency: req.body.currency } : {}),
    limits: req.body.limits,
    ...(req.body.reason ? { reason: req.body.reason } : {}),
  }, actor);
  res.set("Cache-Control", "no-store").json(success(result));
});
