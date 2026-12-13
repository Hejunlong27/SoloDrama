import { Router } from "express";
import { z } from "zod";
import u from "@/utils";
import { success } from "@/lib/responseFormat";
import { validateFields } from "@/lib/middleware";

const schema = {
  directory: z.string().min(1).max(4096),
  providerId: z.string().trim().min(1).max(200),
  modelId: z.string().trim().min(1).max(500),
  confirmed: z.literal(true),
};
export default Router().post("/", validateFields(schema), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const input = req.body as { directory: string; providerId: string; modelId: string; confirmed: true };
  const controller = new AbortController();
  res.once("close", () => controller.abort());
  res.set("Cache-Control", "no-store").json(success(await u.studio.handoffEcommerce({ directory: input.directory, providerId: input.providerId, modelId: input.modelId, signal: controller.signal })));
});