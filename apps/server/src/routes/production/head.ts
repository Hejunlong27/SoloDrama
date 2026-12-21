import { Router } from "express";
import { z } from "zod";
import { join } from "node:path";
import { lstat } from "@solodrama/file";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().get("/", validateFields({
  directory: z.string().min(1).max(4096),
}, "query"), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.query.directory as string);
  const info = await lstat(join(cwd, ".solodrama", "production.json")).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return undefined;
    throw error;
  });
  res.set("Cache-Control", "no-store").json(success(info ? {
    version: `${info.mtimeMs}:${info.size}`,
    modifiedAt: info.mtimeMs,
    size: info.size,
  } : { version: "missing", modifiedAt: 0, size: 0 }));
});
