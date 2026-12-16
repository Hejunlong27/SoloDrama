import { dirname } from "node:path";
import type { ToolContext } from "@solodrama/tools-scaffold/runtime";
import { probeMedia } from "./render";

export const copyrightImageLimitBytes = 10 * 1024 * 1024;

export type LimitedImage = { path: string; bytes: number; compressed: boolean };

async function fileSize(context: ToolContext, relativePath: string) {
  const absolute = await context.resolvePath(relativePath, true);
  const info = await context.files.stat(absolute, true).catch(() => undefined);
  if (!info?.isFile()) throw new Error(`版权资料图片不存在：${relativePath}`);
  return { absolute, bytes: info.size };
}

async function compressImage(context: ToolContext, sourcePath: string, targetPath: string, signal?: AbortSignal): Promise<LimitedImage> {
  const source = await context.resolvePath(sourcePath, true);
  const target = await context.resolvePath(targetPath);
  await context.files.mkdir(dirname(target), true);
  const media = await probeMedia(context, source, signal).catch(() => undefined);
  const sourceEdge = Math.max(Number(media?.width) || 0, Number(media?.height) || 0) || 4096;
  const edges = [...new Set([Math.min(sourceEdge, 4096), 3072, 2048, 1536].filter(edge => edge >= 320))];
  let lastError = "";
  for (const edge of edges) {
    const temporary = `${target}.limit-${edge}.jpg`;
    await context.files.remove(temporary).catch(() => {});
    let failure: Error | undefined;
    await context.executeFfmpeg({
      directory: context.cwd,
      requestId: crypto.randomUUID(),
      options: { cwd: context.cwd },
      calls: [
        { method: "input", args: [source] },
        { method: "videoFilters", args: [`scale='min(${edge},iw)':'min(${edge},ih)':force_original_aspect_ratio=decrease`] },
        { method: "outputOptions", args: ["-frames:v", "1", "-q:v", "3"] },
        { method: "output", args: [temporary] },
      ],
      operation: { method: "run", args: [] },
    }, event => { if (event.event === "error") failure = event.args[0] as Error; }, signal);
    if (!failure) {
      const info = await context.files.stat(temporary, true).catch(() => undefined);
      if (info?.isFile() && info.size > 0 && info.size <= copyrightImageLimitBytes) {
        await context.files.remove(target).catch(() => {});
        await context.files.rename(temporary, target);
        return { path: targetPath.replaceAll("\\", "/"), bytes: info.size, compressed: true };
      }
      lastError = info?.isFile() ? `压缩后仍为 ${info.size} 字节` : "压缩没有生成文件";
    } else {
      lastError = failure.message;
    }
    await context.files.remove(temporary).catch(() => {});
  }
  throw new Error(`图片超过 10MB 且无法压缩到限制内：${sourcePath}${lastError ? `（${lastError}）` : ""}`);
}

export async function copyImageWithinLimit(context: ToolContext, sourcePath: string, targetPath: string, signal?: AbortSignal): Promise<LimitedImage> {
  const source = await fileSize(context, sourcePath);
  if (source.bytes <= copyrightImageLimitBytes) {
    const target = await context.resolvePath(targetPath);
    await context.files.mkdir(dirname(target), true);
    await context.files.copyFile(source.absolute, target);
    return { path: targetPath.replaceAll("\\", "/"), bytes: source.bytes, compressed: false };
  }
  const jpegTarget = targetPath.replace(/\.[^./\\]+$/, "") + ".jpg";
  return compressImage(context, sourcePath, jpegTarget, signal);
}

export async function ensureImageWithinLimit(context: ToolContext, relativePath: string, signal?: AbortSignal): Promise<LimitedImage> {
  const info = await fileSize(context, relativePath);
  if (info.bytes <= copyrightImageLimitBytes) return { path: relativePath.replaceAll("\\", "/"), bytes: info.bytes, compressed: false };
  const jpegPath = relativePath.replace(/\.[^./\\]+$/, "") + ".jpg";
  const compressed = await compressImage(context, relativePath, jpegPath, signal);
  if (jpegPath !== relativePath) await context.files.remove(info.absolute).catch(() => {});
  return compressed;
}
