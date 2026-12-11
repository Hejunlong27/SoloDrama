import { dirname } from "node:path";
import type { ToolContext } from "@solodrama/tools-scaffold/runtime";

function pathJoin(...parts: string[]) {
  return parts.filter(Boolean).map(part => part.replaceAll("\\", "/").replace(/^\/+|\/+$/g, "")).join("/");
}

async function probeMedia(context: ToolContext, absolutePath: string, signal?: AbortSignal) {
  let result: Record<string, unknown> | undefined;
  let failure: Error | undefined;
  await context.executeFfmpeg({
    directory: context.cwd,
    requestId: crypto.randomUUID(),
    options: { cwd: context.cwd },
    calls: [{ method: "input", args: [absolutePath] }],
    operation: { method: "ffprobe", args: [{ options: [], json: true }] },
  }, event => {
    if (event.event === "result") result = event.args[0] as Record<string, unknown>;
    if (event.event === "error") failure = event.args[0] as Error;
  }, signal);
  if (failure) throw failure;
  const format = result?.format && typeof result.format === "object" ? result.format as Record<string, unknown> : {};
  const streams = Array.isArray(result?.streams) ? result.streams as Record<string, unknown>[] : [];
  return { duration: Number(format.duration), streams };
}

function imageDimensions(media: Awaited<ReturnType<typeof probeMedia>>) {
  const video = media.streams.find(stream => stream.codec_type === "video");
  return { width: Number(video?.width), height: Number(video?.height) };
}

export async function extractVideoFrame(context: ToolContext, inputPath: string, outputPath: string, atRatio = 0.18, signal?: AbortSignal) {
  const source = await context.resolvePath(inputPath, true);
  const output = await context.resolvePath(outputPath);
  await context.files.mkdir(dirname(output), true);
  const media = await probeMedia(context, source, signal);
  const duration = Number.isFinite(media.duration) && media.duration > 0 ? media.duration : 1;
  const seek = Math.max(0, Math.min(duration - 0.05, duration * atRatio));
  let failure: Error | undefined;
  await context.executeFfmpeg({
    directory: context.cwd,
    requestId: crypto.randomUUID(),
    options: { cwd: context.cwd },
    calls: [
      { method: "input", args: ["-ss", String(seek), "-i", source] },
      { method: "outputOptions", args: ["-frames:v", "1", "-q:v", "2"] },
      { method: "output", args: [output] },
    ],
    operation: { method: "run", args: [] },
  }, event => { if (event.event === "error") failure = event.args[0] as Error; }, signal);
  if (failure) throw failure;
  await context.files.access(output).catch(() => { throw new Error("封面参考抽帧结束但没有找到输出文件"); });
  return outputPath.replaceAll("\\", "/");
}

export async function normalizeCoverImage(context: ToolContext, sourcePath: string, outputPath: string, width: number, height: number, signal?: AbortSignal) {
  if (Math.abs(width / height - 3 / 4) > 0.001) throw new Error("封面目标尺寸必须保持 3:4");
  const source = await context.resolvePath(sourcePath, true);
  const output = await context.resolvePath(outputPath);
  await context.files.mkdir(dirname(output), true);
  const media = await probeMedia(context, source, signal);
  const sourceSize = imageDimensions(media);
  if (!Number.isFinite(sourceSize.width) || !Number.isFinite(sourceSize.height) || sourceSize.width < 2 || sourceSize.height < 2) {
    throw new Error("无法读取闭源模型返回的封面尺寸");
  }
  const filters = [
    `scale=${width}:${height}:force_original_aspect_ratio=increase`,
    `crop=${width}:${height}`,
    "setsar=1",
  ];
  let failure: Error | undefined;
  await context.executeFfmpeg({
    directory: context.cwd,
    requestId: crypto.randomUUID(),
    options: { cwd: context.cwd },
    calls: [
      { method: "input", args: [source] },
      { method: "videoFilters", args: [filters.join(",")] },
      { method: "outputOptions", args: ["-frames:v", "1"] },
      { method: "output", args: [output] },
    ],
    operation: { method: "run", args: [] },
  }, event => { if (event.event === "error") failure = event.args[0] as Error; }, signal);
  if (failure) throw failure;
  await context.files.access(output).catch(() => { throw new Error("封面归一化结束但没有找到输出文件"); });
  const finalMedia = await probeMedia(context, output, signal);
  const finalSize = imageDimensions(finalMedia);
  if (finalSize.width !== width || finalSize.height !== height) throw new Error(`封面归一化尺寸错误：期望 ${width}×${height}，实际 ${finalSize.width}×${finalSize.height}`);
  return { path: outputPath.replaceAll("\\", "/"), width, height };
}
