import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { error, success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().post("/", validateFields({
  workflowId: z.uuid(),
  instanceId: z.uuid().optional(),
  prompt: z.string().min(1).max(100000),
  negativePrompt: z.string().max(100000).optional(),
  seed: z.number().int().min(0).max(2147483647).optional(),
  size: z.string().max(64).refine(value => /^(?:\d+(?:\.\d+)?x\d+(?:\.\d+)?|\d+(?:\.\d+)?)$/.test(value), "尺寸格式无效").optional(),
  ratio: z.string().min(1).max(64).optional(),
  duration: z.number().positive().max(3600).optional(),
  timeoutMinutes: z.number().int().min(1).max(60).optional(),
  images: z.array(z.object({
    data: z.string().min(1).max(20 * 1024 * 1024),
    mimeType: z.string().regex(/^image\/(?:png|jpe?g|webp)$/i),
    name: z.string().min(1).max(240).optional(),
  })).max(16).optional(),
}), async (req, res) => {
  if (!u.workspace.isComfyHubManagementRequest(req)) return res.status(403).json(error("请在桌面端或服务器本机调试 ComfyUI 工作流", null, 403));
  const totalBytes = (req.body.images ?? []).reduce((total: number, image: { data: string }) => total + image.data.length, 0);
  if (totalBytes > 40 * 1024 * 1024) return res.status(413).json(error("调试参考图总大小不能超过 40 MB", null, 413));
  res.set("Cache-Control", "no-store").json(success(await u.comfyHub.debugWorkflow(req.body)));
});
