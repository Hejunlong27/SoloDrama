import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().get("/", validateFields({
  directory: z.string().min(1).max(4096),
  packageDirectory: z.string().max(4096).optional(),
}, "query"), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.query.directory as string);
  const actor = u.production.resolveGovernanceActor(req);
  if (!actor) throw Object.assign(new Error("核验历史查询需要服务端身份"), { status: 403, code: "REVIEW_ACTOR_REQUIRED" });
  res.set("Cache-Control", "no-store").json(success(await u.production.listReviewVerificationEvents(cwd, req.query.packageDirectory as string | undefined, actor)));
});