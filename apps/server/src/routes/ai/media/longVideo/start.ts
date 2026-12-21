import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

const relativePath = z.string().trim().min(1).max(4096);
const periods = z.union([z.literal(5), z.literal(22), z.literal(39), z.literal(56)]);
const referenceSchema = z.strictObject({
  path: relativePath,
  label: z.string().trim().max(200).optional(),
  role: z.enum(["character", "location", "prop", "style", "keyframe", "pose", "audio"]).optional(),
});
const segmentSchema = z.strictObject({
  prompt: z.string().trim().min(1).max(100000),
  durationSeconds: z.number().positive().max(3600),
  transition: z.enum(["cut", "continue"]).optional(),
  referencePaths: z.array(relativePath).max(9).optional(),
  firstFramePath: relativePath.optional(),
  contextFrames: periods.optional(),
});

export default Router().post("/", validateFields({
  directory: z.string().min(1).max(4096),
  title: z.string().trim().max(200).optional(),
  quality: z.enum(["quality8", "turbo4"]).optional(),
  resolution: z.string().trim().min(1).max(64).optional(),
  aspectRatio: z.enum(["9:16", "16:9", "1:1"]).optional(),
  targetDurationSeconds: z.number().positive().max(3600).optional(),
  contextFrames: periods.optional(),
  seed: z.number().int().nonnegative().optional(),
  masterPrompt: z.string().max(100000).optional(),
  masterReferences: z.array(referenceSchema).max(9).default([]),
  segments: z.array(segmentSchema).min(1).max(200),
}), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.body.directory);
  const { directory: _directory, ...input } = req.body;
  res.set("Cache-Control", "no-store").json(success(await u.longVideo.startCanvasLongVideo(cwd, input, u.multiTenant.requestIdentity(req))));
});
