import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().get("/", validateFields({
  directory: z.string().min(1).max(4096),
  currency: z.string().trim().min(1).max(16).optional(),
}, "query"), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.query.directory as string);
  const identity = u.multiTenant.requestIdentity(req);
  const actor = identity ? { id: identity.id, role: identity.role } : { id: "local", role: "system" as const };
  res.set("Cache-Control", "no-store").json(success(await u.projectBudget.getProjectBudgetSummary(cwd, {
    ...(req.query.currency ? { currency: req.query.currency as string } : {}),
  }, actor)));
});
