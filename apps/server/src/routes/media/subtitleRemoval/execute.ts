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
  start: z.number().finite().min(0).max(86400).optional(),
  end: z.number().finite().min(0).max(86400).optional(),
}).strict()
  .refine(region => region.x + region.width <= 1.0001 && region.y + region.height <= 1.0001, {
    message: "字幕框选区域超出画面范围",
  })
  .refine(region => region.end === undefined || region.end === 0 || region.start === undefined || region.end > region.start, {
    message: "字幕区域结束时间必须大于开始时间",
    path: ["end"],
  });

const optionsSchema = z.object({
  regions: z.array(regionSchema).min(1).max(32),
}).strict();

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