import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().get("/", validateFields({
  directory: z.string().min(1).max(4096),
  sourceId: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  entityType: z.enum(["episode", "character", "location", "prop", "shot", "asset"]).optional(),
  entityId: z.uuid().optional(),
}, "query"), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.query.directory as string);
  res.set("Cache-Control", "no-store").json(success(await u.production.diffCanvasSync(cwd, {
    sourceId: req.query.sourceId as string | undefined,
    entityType: req.query.entityType as "episode" | "character" | "location" | "prop" | "shot" | "asset" | undefined,
    entityId: req.query.entityId as string | undefined,
  })));
});