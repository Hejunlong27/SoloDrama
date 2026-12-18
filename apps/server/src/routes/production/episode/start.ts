import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().post("/", validateFields({
  directory: z.string().min(1).max(4096),
  expectedRevision: z.number().int().min(0),
  episodeId: z.uuid(),
  sheetId: z.uuid().optional(),
  mode: z.enum(["firstFrame", "continuity", "longVideo"]),
  providerId: z.string().min(1).max(96),
  modelId: z.string().min(1).max(256),
  resolution: z.string().min(1).max(64).optional(),
  workflowId: z.string().max(128).optional(),
  instanceId: z.string().max(128).optional(),
  contextFrames: z.union([z.literal(5), z.literal(22), z.literal(39), z.literal(56)]).default(22),
  quality: z.enum(["quality8", "turbo4"]).optional(),
  targetDurationSeconds: z.number().positive().max(3600).optional(),
  seed: z.number().int().nonnegative().optional(),
  segmentLimit: z.number().int().min(1).max(25).optional(),
  other: z.record(z.string(), z.json()).optional(),
}), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.body.directory);
  const { directory: _directory, expectedRevision, ...input } = req.body;
  res.set("Cache-Control", "no-store").json(success(await u.production.startEpisodeVideoGeneration(cwd, expectedRevision, input, u.multiTenant.requestIdentity(req))));
});
