import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import u from "@/utils";

export default Router().get("/", validateFields({ directory: z.string().min(1).max(4096) }, "query"), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.query.directory as string);
  const result = await u.production.exportCreationRecord(cwd);
  res.set("Cache-Control", "no-store").attachment(result.filename).send(Buffer.from(result.bytes));
});
