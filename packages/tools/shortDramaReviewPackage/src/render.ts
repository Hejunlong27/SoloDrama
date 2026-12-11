import { access, constants, writeAtomic } from "@solodrama/file";
import { dirname } from "node:path";
import type { ToolContext } from "@solodrama/tools-scaffold/runtime";

function pathJoin(...parts: string[]) {
  return parts.filter(Boolean).map(part => part.replaceAll("\\", "/").replace(/^\/+|\/+$/g, "")).join("/");
}

function escapeFilterPath(value: string) {
  return value.replaceAll("\\", "/").replaceAll(":", "\\:").replaceAll("'", "\\'");
}

function wrapText(value: string, maxUnits: number) {
  const width = (character: string) => /[\u2e80-\u9fff\uff00-\uffef]/.test(character) ? 2 : 1;
  const lines: string[] = [];
  for (const paragraph of value.replaceAll("\r", "").split("\n")) {
    let line = "";
    let units = 0;
    for (const character of Array.from(paragraph.trim())) {
      const next = width(character);
      if (units + next > maxUnits && line) {
        lines.push(line);
        line = "";
        units = 0;
      }
      line += character;
      units += next;
    }
    if (line) lines.push(line);
  }
  return lines.join("\n");
}

async function ensureTextFile(context: ToolContext, path: string, content: string) {
  const absolute = await context.resolvePath(path);
  await context.files.mkdir(dirname(absolute), true);
  await writeAtomic(absolute, content);
  return absolute;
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
  await context.files.access(output).catch(() => { throw new Error("封面底图抽帧结束但没有找到输出文件"); });
  return outputPath.replaceAll("\\", "/");
}

export async function renderReviewCover(context: ToolContext, options: {
  sourcePath: string;
  sourceType: "image" | "video";
  outputPath: string;
  title: string;
  subtitle?: string;
  episodeCount: number;
  width: number;
  height: number;
  safeArea: { top: number; right: number; bottom: number; left: number };
  fontPath?: string;
  signal?: AbortSignal;
}) {
  let backgroundPath = options.sourcePath;
  if (options.sourceType === "video") {
    backgroundPath = await extractVideoFrame(context, backgroundPath,
      pathJoin(dirname(options.outputPath), `cover-source-${crypto.randomUUID()}.jpg`), 0.18, options.signal);
  }
  const background = await context.resolvePath(backgroundPath, true);
  const output = await context.resolvePath(options.outputPath);
  await context.files.mkdir(dirname(output), true);
  const token = crypto.randomUUID();
  const titleText = wrapText(options.title, 24);
  const subtitleText = wrapText(options.subtitle?.trim() || `共 ${options.episodeCount} 集 · AI 短剧`, 44);
  const titlePath = await ensureTextFile(context, `.solodrama/shortDramaReviewPackage/tmp/${token}-title.txt`, titleText);
  const subtitlePath = await ensureTextFile(context, `.solodrama/shortDramaReviewPackage/tmp/${token}-subtitle.txt`, subtitleText);
  let font = "font='sans-serif'";
  if (options.fontPath?.trim()) {
    const candidate = await context.resolvePath(options.fontPath, true).catch(() => options.fontPath!);
    try {
      await access(candidate, constants.F_OK);
      font = `fontfile='${escapeFilterPath(candidate)}'`;
    } catch { /* 字体缺失时回退到 FFmpeg 系统字体。 */ }
  }
  const width = options.width;
  const height = options.height;
  const left = Math.round(width * options.safeArea.left);
  const right = width - Math.round(width * options.safeArea.right);
  const titleSize = Math.max(68, Math.round(width * 0.082));
  const subtitleSize = Math.max(28, Math.round(width * 0.034));
  const titleTop = Math.round(height * 0.67);
  const gradientBands = Array.from({ length: 7 }, (_, index) => {
    const bandHeight = Math.round(height * 0.048);
    const y = Math.round(height * 0.58) + index * bandHeight;
    return `drawbox=x=0:y=${y}:w=iw:h=${bandHeight}:color=black@${(0.045 + index * 0.035).toFixed(3)}:t=fill`;
  });
  const filters = [
    `scale=${width}:${height}:force_original_aspect_ratio=increase`,
    `crop=${width}:${height}`,
    ...gradientBands,
    `drawbox=x=${left}:y=${Math.round(height * 0.61)}:w=84:h=5:color=#DFC17A@0.95:t=fill`,
    `drawbox=x=${left}:y=${Math.round(height * 0.645)}:w=${right - left}:h=1:color=white@0.18:t=fill`,
    `drawtext=${font}:textfile='${escapeFilterPath(titlePath)}':fontcolor=#FFF4D6:fontsize=${titleSize}:line_spacing=${Math.round(titleSize * 0.18)}:x=(w-text_w)/2:y=${titleTop}:borderw=4:bordercolor=black@0.84:shadowx=2:shadowy=3:shadowcolor=black@0.55`,
    `drawtext=${font}:textfile='${escapeFilterPath(subtitlePath)}':fontcolor=#F1ECE3:fontsize=${subtitleSize}:line_spacing=${Math.round(subtitleSize * 0.28)}:x=(w-text_w)/2:y=${Math.round(height * 0.855)}:borderw=2:bordercolor=black@0.72`,
    `drawtext=${font}:text='AI SHORT DRAMA':fontcolor=#FFF2C8@0.82:fontsize=${Math.max(20, Math.round(width * 0.018))}:x=${left}:y=${Math.round(height * 0.045)}:borderw=1:bordercolor=black@0.5`,
  ];
  let failure: Error | undefined;
  await context.executeFfmpeg({
    directory: context.cwd,
    requestId: crypto.randomUUID(),
    options: { cwd: context.cwd },
    calls: [
      { method: "input", args: [background] },
      { method: "videoFilters", args: [filters.join(",")] },
      { method: "outputOptions", args: ["-frames:v", "1"] },
      { method: "output", args: [output] },
    ],
    operation: { method: "run", args: [] },
  }, event => { if (event.event === "error") failure = event.args[0] as Error; }, options.signal);
  await Promise.all([context.files.remove(titlePath).catch(() => {}), context.files.remove(subtitlePath).catch(() => {})]);
  if (failure) throw failure;
  await context.files.access(output).catch(() => { throw new Error("剧壳合成结束但没有找到输出文件"); });
  return options.outputPath.replaceAll("\\", "/");
}
