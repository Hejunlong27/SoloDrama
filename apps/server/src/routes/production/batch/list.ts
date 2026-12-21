import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().get("/", validateFields({
  directory: z.string().min(1).max(4096),
  limit: z.coerce.number().int().min(1).max(500).optional(),
  offset: z.coerce.number().int().min(0).optional(),
  status: z.enum(["queued", "generating", "completed", "failed", "cancelled", "interrupted", "timeout"]).optional(),
  scheduleStatus: z.enum(["preparing", "running", "paused", "terminated"]).optional(),
}, "query"), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.query.directory as string);
  const identity = u.multiTenant.requestIdentity(req);
  const actor = identity ? { id: identity.id, role: identity.role } : { id: "local", role: "system" as const };
  const scope = await u.production.batchStore.resolveScope(cwd, actor);
  const result = await u.production.batchStore.list(scope, {
    limit: req.query.limit as number | undefined,
    offset: req.query.offset as number | undefined,
    status: req.query.status as never,
    scheduleStatus: req.query.scheduleStatus as never,
  });
  void u.production.wakeBatchWorker(scope);
  res.set("Cache-Control", "no-store").json(success(result));
});
