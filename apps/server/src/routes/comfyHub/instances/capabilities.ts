import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { error, success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().post("/", validateFields({ id: z.uuid() }), async (req, res) => {
  if (!u.workspace.isComfyHubManagementRequest(req)) return res.status(403).json(error("请在桌面端或服务器本机读取云端 ComfyUI 能力", null, 403));
  res.set("Cache-Control", "no-store").json(success(await u.comfyHub.instanceCapabilities(req.body.id)));
});
