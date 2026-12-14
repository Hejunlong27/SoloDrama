import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().post("/", validateFields({
  providerId: z.string().regex(/^[a-z][a-zA-Z0-9]{0,95}$/), apiKey: z.string().max(16384).optional(),
}), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  try {
    res.set("Cache-Control", "no-store").json(success(await u.mediaBilling.getProviderBalance(req.body.providerId, req.body.apiKey)));
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "余额查询失败";
    if (/API Key|未配置|请先/.test(message)) {
      res.set("Cache-Control", "no-store").json(success({ accountId: `unconfigured:${req.body.providerId}`, balance: null, revision: 0 }, message));
      return;
    }
    throw cause;
  }
});
