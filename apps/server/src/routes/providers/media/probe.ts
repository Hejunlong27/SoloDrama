import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { error, success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().post("/", validateFields({
  fileName: u.mediaProvider.mediaProviderFileSchema,
  modelId: z.string().trim().min(1).max(200),
  config: z.record(z.string(), z.json()).optional(),
}), async (req, res) => {
  if (!u.workspace.isModelProviderManagementRequest(req)) return res.status(403).json(error("请在桌面端或服务器本机探测模型能力", null, 403));
  res.set("Cache-Control", "no-store").json(success(await u.mediaProvider.probeMediaModel(req.body.fileName, req.body.modelId, req.body.config)));
});
