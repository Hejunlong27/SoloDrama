import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { error, success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().post("/", validateFields({ endpoint: z.string().trim().max(4096).optional() }), async (req, res) => {
  if (!u.workspace.isComfyHubManagementRequest(req)) return res.status(403).json(error("请在本机 SoloDrama 页面连接本地 ComfyUI", null, 403));
  res.set("Cache-Control", "no-store").json(success(await u.comfyHub.connectLocalInstance(req.body.endpoint)));
});
