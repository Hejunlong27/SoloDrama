import { Router } from "express";
import { z } from "zod";
import { success } from "@/lib/responseFormat";
import { validateFields } from "@/lib/middleware";
import u from "@/utils";

export default Router().get("/", validateFields({
  directory: z.string().min(1).max(4096),
  limit: z.coerce.number().int().min(1).max(1000).optional(),
}, "query"), async (req, res) => {
  const directory = await u.workspace.resolveWorkspace(req, req.query.directory as string);
  const tasks = await u.mediaTasks.listWorkspaceTasks(directory, req.query.limit === undefined ? 500 : Number(req.query.limit));
  res.set("Cache-Control", "no-store").json(success(tasks));
});
