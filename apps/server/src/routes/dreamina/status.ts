import { Router } from "express";
import u from "@/utils";
import { success } from "@/lib/responseFormat";

export default Router().get("/", async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const controller = new AbortController();
  res.once("close", () => controller.abort());
  res.set("Cache-Control", "no-store").json(success(await u.dreamina.status(controller.signal)));
});