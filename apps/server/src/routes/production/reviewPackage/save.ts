import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().put("/", validateFields({
  directory: z.string().min(1).max(4096), packageDirectory: z.string().min(1).max(4096),
  title: z.string().trim().min(1).max(200), licenseeName: z.string().max(500).optional(),
  licensorName: z.string().max(500).optional(), contractName: z.string().max(500).optional(),
  statementDate: z.string().max(100).optional(), rightsMarkdown: z.string().max(200000).optional(), titleMarkdown: z.string().max(200000).optional(),
}), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.body.directory);
  res.set("Cache-Control", "no-store").json(success(await u.production.saveReviewPackageInfo(cwd, req.body)));
});
