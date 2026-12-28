import { Router } from "express";
import { z } from "zod";
import u from "@/utils";
import { validateFields } from "@/lib/middleware";
import { error } from "@/lib/responseFormat";

export default Router().post("/", validateFields({
  ...u.providerDebug.providerDebugSchema,
  request: z.record(z.string(), z.json()),
  models: u.mediaProvider.mediaModelsSchema.optional(),
}), async (req, res) => {
  if (!u.workspace.isModelProviderManagementRequest(req)) return res.status(403).json(error("请在桌面端或服务器本机调试供应商", null, 403));
  u.multiTenant.requireDirectModelAccess();
  res.set({ "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" });
  res.flushHeaders();
  const controller = new AbortController();
  const heartbeat = setInterval(() => {
    if (!res.destroyed && !res.writableEnded && !res.writableNeedDrain) res.write("\n");
  }, 20000);
  const close = () => { clearInterval(heartbeat); controller.abort(); };
  res.once("close", close);
  req.once("aborted", close);
  req.socket.once("close", close);
  const send = (event: Record<string, unknown>) => { if (!res.destroyed) res.write(`${JSON.stringify(event)}\n`); };
  try {
    const modelId = typeof req.body.request.model === "string" ? req.body.request.model : "";
    const config = modelId ? u.mediaProvider.providerConfigForModel(req.body.config ?? {}, modelId) : req.body.config ?? {};
    await u.providerDebug.runProviderSource(req.body.source, config, req.body.request, AbortSignal.any([controller.signal, AbortSignal.timeout(30 * 60_000)]), send, req.body.models);
    send({ type: "done" });
  } finally {
    clearInterval(heartbeat);
    res.off("close", close);
    req.off("aborted", close);
    req.socket.off("close", close);
    res.end();
  }
});
