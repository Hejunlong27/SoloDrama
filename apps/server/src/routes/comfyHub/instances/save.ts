import { Router } from "express";
import { error, success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().put("/", async (req, res) => {
  if (!u.workspace.isComfyHubManagementRequest(req)) return res.status(403).json(error("请在桌面端或服务器本机管理云端 ComfyUI 实例", null, 403));
  res.set("Cache-Control", "no-store").json(success(await u.comfyHub.comfyHubStore.saveInstance(req.body)));
});
