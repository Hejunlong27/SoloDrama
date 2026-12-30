import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { translateError, validationOptions } from "@/lib/i18n";
import u from "@/utils";

const regionSchema = z.object({
  x: z.number().finite().min(0).max(1),
  y: z.number().finite().min(0).max(1),
  width: z.number().finite().positive().max(1),
  height: z.number().finite().positive().max(1),
}).strict().refine(region => region.x + region.width <= 1.0001 && region.y + region.height <= 1.0001, {
  message: "字幕框选区域超出画面范围",
});

const optionsSchema = z.object({
  mode: z.enum(["migan", "lama"]),
  detection: z.enum(["auto", "manual"]),
  regions: z.array(regionSchema).max(8).optional(),
  maskDilate: z.number().int().min(0).max(100).optional(),
  maskFeather: z.number().int().min(0).max(100).optional(),
}).strict().refine(value => value.detection !== "manual" || (value.regions?.length ?? 0) > 0, {
  message: "手动识别需要先框选字幕区域",
  path: ["regions"],
});

const inputSchema = z.object({
  directory: z.string().min(1).max(4096),
  source: z.string().min(1).max(4096),
  output: z.string().min(1).max(4096),
  options: optionsSchema,
}).strict();

export default Router().post("/", validateFields(inputSchema.shape), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const input = inputSchema.parse(req.body, validationOptions()) as z.infer<typeof inputSchema>;
  const cwd = await u.workspace.resolveWorkspace(req, input.directory);
  const controller = new AbortController();
  const close = () => controller.abort();
  res.once("close", close);
  req.once("aborted", close);
  req.socket.once("close", close);
  let streaming = false;
  const emit = (event: unknown) => {
    if (res.destroyed || res.writableEnded) return;
    res.write(`${JSON.stringify(event)}\n`);
  };
  try {
    if (req.aborted || res.destroyed) controller.abort();
    res.set({
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders();
    streaming = true;
    await u.subtitleRemoval.runSubtitleRemoval(cwd, {
      source: input.source,
      output: input.output,
      options: input.options,
    }, emit, controller.signal);
    res.end();
  } catch (error) {
    if (!streaming) throw error;
    if (!controller.signal.aborted) emit({ type: "error", message: translateError(error) });
    if (!res.destroyed && !res.writableEnded) res.end();
  } finally {
    res.off("close", close);
    req.off("aborted", close);
    req.socket.off("close", close);
  }
});