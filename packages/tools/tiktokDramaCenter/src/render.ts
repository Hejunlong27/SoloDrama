import { dirname } from "node:path";
import { writeAtomic } from "@solodrama/file";
import type { ToolContext } from "@solodrama/tools-scaffold/runtime";
import type { BatchConfig, DramaEpisode } from "./types";
import { alignFirstVersionCuesToAsr, applySubtitleGaps, capSubtitleCoverage, firstVersionSubtitleCues, makeAssFromSrt, makeSrt, parseSrt, SUBTITLE_MAX_COVERAGE, subtitleAudit, subtitleGroupWindows, subtitleMetrics, type AsrWord } from "./subtitles";
export type EpisodeClip = { path: string; shotNumbers: number[] };
const minContentCropPixels = 2;

function escapeFilterPath(path: string) {
  return path.replaceAll("\\", "/").replaceAll(":", "\\:").replaceAll("'", "\\'");
}

function normalizedDurations(episode: DramaEpisode, targetSeconds: number) {
  const total = episode.shots.reduce((sum, shot) => sum + shot.duration, 0);
  const scale = total > 0 ? targetSeconds / total : 1;
  return episode.shots.map(shot => Math.max(0.2, Number((shot.duration * scale).toFixed(3))));
}

function wrapText(value: string, width: number) {
  const paragraphs = value.replaceAll("\r\n", "\n").split("\n");
  const lines: string[] = [];
  for (const paragraph of paragraphs) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (!line) line = word;
      else if (`${line} ${word}`.length <= width) line += ` ${word}`;
      else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
  }
  return lines.join("\n");
}

async function ensureTextFile(context: ToolContext, relativePath: string, content: string) {
  const absolute = await context.resolvePath(relativePath);
  await context.files.mkdir(dirname(absolute), true);
  await writeAtomic(absolute, content);
  return absolute;
}

export async function probeMedia(context: ToolContext, absolutePath: string, signal?: AbortSignal) {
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
  const video = streams.find(stream => stream.codec_type === "video");
  return {
    duration: Number(format.duration),
    hasAudio: streams.some(stream => stream.codec_type === "audio"),
    width: Number(video?.width),
    height: Number(video?.height),
  };
}

export async function extractVideoFrame(context: ToolContext, inputPath: string, outputPath: string, atRatio = 0.35, signal?: AbortSignal) {
  const source = await context.resolvePath(inputPath, true);
  const output = await context.resolvePath(outputPath);
  await context.files.mkdir(dirname(output), true);
  const media = await probeMedia(context, source, signal);
  const seek = Math.max(0, Math.min(media.duration - 0.05, media.duration * atRatio));
  let failure: Error | undefined;
  await context.executeFfmpeg({
    directory: context.cwd,
    requestId: crypto.randomUUID(),
    options: { cwd: context.cwd },
    calls: [
      { method: "input", args: ["-ss", String(seek), "-i", source] },
      { method: "outputOptions", args: ["-frames:v", "1"] },
      { method: "output", args: [output] },
    ],
    operation: { method: "run", args: [] },
  }, event => { if (event.event === "error") failure = event.args[0] as Error; }, signal);
  if (failure) throw failure;
  await context.files.access(output).catch(() => { throw new Error("封面抽帧结束但没有找到输出文件"); });
  return outputPath.replaceAll("\\", "/");
}

type ContentCrop = { width: number; height: number; x: number; y: number; sourceWidth: number; sourceHeight: number; applied: boolean };

async function detectContentCrop(context: ToolContext, absolutePath: string, signal?: AbortSignal): Promise<ContentCrop> {
  const media = await probeMedia(context, absolutePath, signal);
  if (!Number.isFinite(media.width) || !Number.isFinite(media.height) || media.width < 2 || media.height < 2) {
    throw new Error("无法读取视频画面尺寸");
  }
  const nullOutput = await context.resolvePath(`.solodrama/tiktokDramaCenter/tmp/${crypto.randomUUID()}-crop.log`);
  const stderr: string[] = [];
  let failure: Error | undefined;
  await context.executeFfmpeg({
    directory: context.cwd,
    requestId: crypto.randomUUID(),
    options: { cwd: context.cwd },
    calls: [
      { method: "input", args: [absolutePath] },
      { method: "videoFilters", args: ["cropdetect=limit=24:round=2:reset=0"] },
      { method: "outputOptions", args: ["-an", "-f", "null"] },
      { method: "output", args: [nullOutput] },
    ],
    operation: { method: "run", args: [] },
  }, event => {
    if (event.event === "stderr") stderr.push(String(event.args[0] ?? ""));
    else if (event.event === "end") stderr.push(String(event.args[1] ?? ""));
    else if (event.event === "error") failure = event.args[0] as Error;
  }, signal);
  await context.files.remove(nullOutput).catch(() => {});
  if (failure) throw failure;

  const matches = [...stderr.join("\n").matchAll(/crop=(\d+):(\d+):(\d+):(\d+)/g)];
  const last = matches.at(-1);
  const width = Number(last?.[1] ?? media.width);
  const height = Number(last?.[2] ?? media.height);
  const x = Number(last?.[3] ?? 0);
  const y = Number(last?.[4] ?? 0);
  const valid = Number.isFinite(width) && Number.isFinite(height) && Number.isFinite(x) && Number.isFinite(y)
    && width >= 2 && height >= 2 && x >= 0 && y >= 0 && x + width <= media.width && y + height <= media.height;
  const areaRatio = valid ? (width * height) / (media.width * media.height) : 0;
  const removesHorizontal = media.width - width >= minContentCropPixels;
  const removesVertical = media.height - height >= minContentCropPixels;
  const applied = valid && areaRatio >= 0.65 && width / media.width >= 0.7 && height / media.height >= 0.7
    && (removesHorizontal || removesVertical);
  return { width: applied ? width : media.width, height: applied ? height : media.height, x: applied ? x : 0, y: applied ? y : 0,
    sourceWidth: media.width, sourceHeight: media.height, applied };
}

function contentCropFilter(crop: ContentCrop) {
  return crop.applied ? `crop=${crop.width}:${crop.height}:${crop.x}:${crop.y}` : undefined;
}

export async function writeEpisodeSrt(context: ToolContext, config: BatchConfig, episode: DramaEpisode, srtPath: string, asrWords?: AsrWord[], groupKeys?: string[]) {
  const subtitlePath = await context.resolvePath(srtPath);
  await context.files.mkdir(dirname(subtitlePath), true);
  const raw = firstVersionSubtitleCues(episode, config.episodeSeconds);
  const groups = subtitleGroupWindows(episode, config.episodeSeconds, groupKeys);
  const alignment = asrWords?.length ? alignFirstVersionCuesToAsr(raw, asrWords, config.episodeSeconds, groups) : { cues: raw, matches: [] };
  const cues = capSubtitleCoverage(alignment.cues, config.episodeSeconds);
  const srt = makeSrt(cues);
  await writeAtomic(subtitlePath, srt);
  const rawCoverage = alignment.cues.reduce((sum, cue) => sum + cue.end - cue.start, 0) / Math.max(0.1, config.episodeSeconds);
  const fallbackCount = alignment.matches.filter(item => item.fallback).length;
  const audit = {
    source: asrWords?.length ? "first-version-local-audio-match" : "first-version-shot-timeline",
    totalDuration: config.episodeSeconds,
    asrWordCount: asrWords?.length ?? 0,
    asrMatchCount: alignment.matches.length - fallbackCount,
    asrFallbackCount: fallbackCount,
    groupCount: groups.length,
    coverageLimitApplied: rawCoverage > SUBTITLE_MAX_COVERAGE,
    ...subtitleAudit(parseSrt(srt), config.episodeSeconds),
  };
  await writeAtomic(`${subtitlePath}.audit.json`, `${JSON.stringify(audit, null, 2)}\n`);
  if (alignment.matches.length) await writeAtomic(`${subtitlePath}.asr-match.json`, `${JSON.stringify({ matches: alignment.matches }, null, 2)}\n`);
  return srtPath.replaceAll("\\", "/");
}

function baseResolution(config: BatchConfig, media: { width: number; height: number }[]) {
  const valid = media.filter(item => Number.isFinite(item.width) && item.width > 0 && Number.isFinite(item.height) && item.height > 0);
  if (!valid.length) return { width: config.width, height: config.height };
  const aspect = config.width / config.height;
  const even = (value: number) => Math.max(2, Math.round(value / 2) * 2);
  if (aspect >= 1) {
    const width = Math.max(2, Math.floor(Math.min(...valid.map(item => item.width)) / 2) * 2);
    return { width, height: even(width / aspect) };
  }
  const height = Math.max(2, Math.floor(Math.min(...valid.map(item => item.height)) / 2) * 2);
  return { width: even(height * aspect), height };
}

export async function renderEpisodeBase(context: ToolContext, config: BatchConfig, episode: DramaEpisode, clips: EpisodeClip[], outputPath: string, signal?: AbortSignal) {
  const clipPaths = await Promise.all(clips.map(clip => context.resolvePath(clip.path, true)));
  const absoluteOutput = await context.resolvePath(outputPath);
  await context.files.mkdir(dirname(absoluteOutput), true);
  const partial = `${absoluteOutput}.partial.mp4`;
  await context.files.remove(partial).catch(() => {});
  const media = await Promise.all(clipPaths.map(path => probeMedia(context, path, signal)));
  const crops: ContentCrop[] = [];
  for (const clipPath of clipPaths) crops.push(await detectContentCrop(context, clipPath, signal));
  const resolution = baseResolution(config, media);
  const normalized = normalizedDurations(episode, config.episodeSeconds);
  const shotDurations = new Map(episode.shots.map((shot, index) => [shot.number, normalized[index] ?? 0]));
  const durations = clips.map(clip => clip.shotNumbers.reduce((sum, number) => sum + (shotDurations.get(number) ?? 0), 0));
  const calls: { method: string; args: unknown[] }[] = [];
  clipPaths.forEach(path => calls.push({ method: "input", args: [path] }));
  const filters: string[] = [];
  const videoLabels: string[] = [];
  const audioLabels: string[] = [];
  for (const [index] of clipPaths.entries()) {
    const duration = durations[index] ?? config.videoDuration;
    const contentCrop = contentCropFilter(crops[index]!);
    filters.push(`[${index}:v]${contentCrop ? `${contentCrop},` : ""}scale=${resolution.width}:${resolution.height}:force_original_aspect_ratio=increase,crop=${resolution.width}:${resolution.height},fps=${config.fps},setsar=1,tpad=stop_mode=clone:stop_duration=${duration},trim=duration=${duration},setpts=PTS-STARTPTS[v${index}]`);
    videoLabels.push(`[v${index}]`);
    if (media[index]?.hasAudio) filters.push(`[${index}:a]aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo,apad,atrim=duration=${duration},asetpts=PTS-STARTPTS[a${index}]`);
    else filters.push(`anullsrc=channel_layout=stereo:sample_rate=48000,atrim=duration=${duration},asetpts=PTS-STARTPTS[a${index}]`);
    audioLabels.push(`[a${index}]`);
  }
  filters.push(`${videoLabels.join("")}concat=n=${videoLabels.length}:v=1:a=0[outv]`);
  filters.push(`${audioLabels.join("")}concat=n=${audioLabels.length}:v=0:a=1[outa]`);
  calls.push({ method: "complexFilter", args: [filters.join(";")] });
  calls.push({ method: "outputOptions", args: ["-map", "[outv]", "-map", "[outa]"] });
  calls.push({ method: "videoCodec", args: ["libx264"] });
  calls.push({ method: "audioCodec", args: ["aac"] });
  calls.push({ method: "outputOptions", args: ["-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-shortest"] });
  calls.push({ method: "output", args: [partial] });
  let failure: Error | undefined;
  await context.executeFfmpeg({
    directory: context.cwd,
    requestId: crypto.randomUUID(),
    options: { cwd: context.cwd },
    calls,
    operation: { method: "run", args: [] },
  }, event => { if (event.event === "error") failure = event.args[0] as Error; }, signal);
  if (failure) throw failure;
  await context.files.access(partial).catch(() => { throw new Error("FFmpeg 已结束，但没有找到无字幕拼接母版"); });
  await context.files.rename(partial, absoluteOutput);
  return {
    outputPath: outputPath.replaceAll("\\", "/"),
    duration: durations.reduce((sum, item) => sum + item, 0),
    width: resolution.width,
    height: resolution.height,
  };
}

export async function burnEpisodeSubtitles(context: ToolContext, config: BatchConfig, inputPath: string, srtPath: string, outputPath: string, signal?: AbortSignal) {
  const source = await context.resolvePath(inputPath, true);
  const subtitlePath = await context.resolvePath(srtPath, true);
  const output = await context.resolvePath(outputPath);
  await context.files.mkdir(dirname(output), true);
  const partial = `${output}.partial.mp4`;
  await context.files.remove(partial).catch(() => {});
  const media = await probeMedia(context, source, signal);
  if (!media.hasAudio) throw new Error("字幕烧录输入缺少音轨，已停止发行母版生成");
  const srtText = (await context.files.readFile(subtitlePath, true, { maxBytes: 10 * 1024 * 1024 })).toString("utf8");
  const cues = applySubtitleGaps(parseSrt(srtText)
    .map(cue => ({ ...cue, end: Math.min(cue.end, media.duration) }))
    .filter(cue => cue.start < media.duration && cue.end > cue.start));
  if (!cues.length) throw new Error("字幕文件没有有效字幕，已停止烧录以防生成缺字幕发行母版");
  const audit = subtitleAudit(cues, media.duration);
  if (audit.minGap !== null && audit.minGap < 0.18) throw new Error(`字幕间隔过小（${audit.minGap.toFixed(3)} 秒），已停止烧录以防整集连续字幕`);
  if (audit.coverage > SUBTITLE_MAX_COVERAGE) throw new Error(`字幕覆盖全集的 ${(audit.coverage * 100).toFixed(1)}%，超过 ${(SUBTITLE_MAX_COVERAGE * 100).toFixed(0)}% 风控上限`);
  if (audit.maxCueSeconds > 12) throw new Error(`单条字幕持续 ${audit.maxCueSeconds.toFixed(1)} 秒，已停止烧录`);
  const sourceCrop = await detectContentCrop(context, source, signal);
  const assPath = await ensureTextFile(context, `.solodrama/tiktokDramaCenter/tmp/${crypto.randomUUID()}-subtitle.ass`, makeAssFromSrt(makeSrt(cues), media.width, media.height));
  const cropFilter = contentCropFilter(sourceCrop);
  const filter = `${cropFilter ? `${cropFilter},` : ""}scale=${media.width}:${media.height}:force_original_aspect_ratio=increase,crop=${media.width}:${media.height},setsar=1,ass='${escapeFilterPath(assPath)}'`;
  let failure: Error | undefined;
  try {
    await context.executeFfmpeg({
      directory: context.cwd,
      requestId: crypto.randomUUID(),
      options: { cwd: context.cwd },
      calls: [
        { method: "input", args: [source] },
        { method: "outputOptions", args: ["-map", "0:v:0", "-map", "0:a?"] },
        { method: "videoFilters", args: [filter] },
        { method: "videoCodec", args: ["libx264"] },
        { method: "audioCodec", args: ["copy"] },
        { method: "outputOptions", args: ["-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart"] },
        { method: "output", args: [partial] },
      ],
      operation: { method: "run", args: [] },
    }, event => { if (event.event === "error") failure = event.args[0] as Error; }, signal);
  } finally {
    await context.files.remove(assPath).catch(() => {});
  }
  if (failure) throw failure;
  const finalMedia = await probeMedia(context, partial, signal);
  if (finalMedia.width !== media.width || finalMedia.height !== media.height) {
    await context.files.remove(partial).catch(() => {});
    throw new Error(`字幕烧录输出尺寸异常：期望 ${media.width}×${media.height}，实际 ${finalMedia.width}×${finalMedia.height}`);
  }
  if (!finalMedia.hasAudio || Math.abs(finalMedia.duration - media.duration) > 0.2) {
    await context.files.remove(partial).catch(() => {});
    throw new Error("字幕烧录输出音轨或时长异常，已停止发行");
  }
  let finalPath = partial;
  let correctionCrop: ContentCrop | undefined;
  let finalCrop = await detectContentCrop(context, partial, signal);
  if (finalCrop.applied) {
    correctionCrop = finalCrop;
    const corrected = `${output}.corrected.mp4`;
    await context.files.remove(corrected).catch(() => {});
    const correctionFilter = `crop=${finalCrop.width}:${finalCrop.height}:${finalCrop.x}:${finalCrop.y},scale=${media.width}:${media.height}:force_original_aspect_ratio=increase,crop=${media.width}:${media.height},setsar=1`;
    failure = undefined;
    try {
      await context.executeFfmpeg({
        directory: context.cwd,
        requestId: crypto.randomUUID(),
        options: { cwd: context.cwd },
        calls: [
          { method: "input", args: [partial] },
          { method: "outputOptions", args: ["-map", "0:v:0", "-map", "0:a?"] },
          { method: "videoFilters", args: [correctionFilter] },
          { method: "videoCodec", args: ["libx264"] },
          { method: "audioCodec", args: ["copy"] },
          { method: "outputOptions", args: ["-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart"] },
          { method: "output", args: [corrected] },
        ],
        operation: { method: "run", args: [] },
      }, event => { if (event.event === "error") failure = event.args[0] as Error; }, signal);
    } catch (error) {
      await context.files.remove(corrected).catch(() => {});
      await context.files.remove(partial).catch(() => {});
      throw error;
    }
    if (failure) {
      await context.files.remove(corrected).catch(() => {});
      await context.files.remove(partial).catch(() => {});
      throw failure;
    }
    const correctedMedia = await probeMedia(context, corrected, signal);
    if (correctedMedia.width !== media.width || correctedMedia.height !== media.height
      || !correctedMedia.hasAudio || Math.abs(correctedMedia.duration - media.duration) > 0.2) {
      await context.files.remove(corrected).catch(() => {});
      await context.files.remove(partial).catch(() => {});
      throw new Error("黑边二次校正后输出尺寸、音轨或时长异常，已停止发行");
    }
    await context.files.remove(partial).catch(() => {});
    finalPath = corrected;
    finalCrop = await detectContentCrop(context, corrected, signal);
    if (finalCrop.applied) {
      await context.files.remove(corrected).catch(() => {});
      throw new Error(`黑边二次校正后仍检测到黑边：画面 ${finalCrop.sourceWidth}×${finalCrop.sourceHeight}，有效画面 ${finalCrop.width}×${finalCrop.height}`);
    }
  }
  await writeAtomic(`${output}.subtitle-audit.json`, `${JSON.stringify({
    ...audit,
    width: finalMedia.width,
    height: finalMedia.height,
    duration: finalMedia.duration,
    ...subtitleMetrics(finalMedia.width, finalMedia.height),
    subtitleBottomPercent: Number((((finalMedia.height - subtitleMetrics(finalMedia.width, finalMedia.height).verticalMargin) / finalMedia.height) * 100).toFixed(2)),
    sourceCrop,
    correctionCrop,
    finalCrop,
  }, null, 2)}\n`);
  await context.files.rename(finalPath, output);
  return outputPath.replaceAll("\\", "/");
}

export async function renderCover(context: ToolContext, config: BatchConfig, backgroundPath: string, title: string, outputPath: string, signal?: AbortSignal) {
  const background = await context.resolvePath(backgroundPath, true);
  const output = await context.resolvePath(outputPath);
  await context.files.mkdir(dirname(output), true);
  const titlePath = await ensureTextFile(context, `.solodrama/tiktokDramaCenter/tmp/${crypto.randomUUID()}-title.txt`, wrapText(title, 16));
  const font = config.fontPath?.trim() ? `fontfile='${escapeFilterPath(await context.resolvePath(config.fontPath, true).catch(() => config.fontPath!))}'` : "font='DejaVu Serif'";
  const filters = [
    `scale=${config.width}:${config.height}:force_original_aspect_ratio=increase`,
    `crop=${config.width}:${config.height}`,
    `drawbox=x=0:y=${Math.round(config.height * 0.58)}:w=iw:h=${Math.round(config.height * 0.42)}:color=black@0.20:t=fill`,
    `drawbox=x=0:y=${Math.round(config.height * 0.68)}:w=iw:h=${Math.round(config.height * 0.32)}:color=black@0.45:t=fill`,
    `drawbox=x=${Math.round(config.width * 0.35)}:y=${Math.round(config.height * 0.665)}:w=${Math.round(config.width * 0.30)}:h=3:color=#D8B56A@0.85:t=fill`,
    `drawtext=${font}:textfile='${escapeFilterPath(titlePath)}':fontcolor=#F5E8C9:fontsize=${Math.max(48, Math.round(config.width * 0.088))}:line_spacing=14:x=(w-text_w)/2:y=${Math.round(config.height * 0.70)}:borderw=4:bordercolor=black@0.88:shadowx=3:shadowy=4:shadowcolor=black@0.55`,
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
  }, event => { if (event.event === "error") failure = event.args[0] as Error; }, signal);
  await context.files.remove(titlePath).catch(() => {});
  if (failure) throw failure;
  await context.files.access(output).catch(() => { throw new Error("封面合成结束但没有找到输出文件"); });
  return outputPath.replaceAll("\\", "/");
}

export async function renderEvidenceBoard(context: ToolContext, resultImagePath: string, prompt: string, title: string, outputPath: string, signal?: AbortSignal) {
  const image = await context.resolvePath(resultImagePath, true);
  const output = await context.resolvePath(outputPath);
  await context.files.mkdir(dirname(output), true);
  const token = crypto.randomUUID();
  const titlePath = await ensureTextFile(context, `.solodrama/tiktokDramaCenter/tmp/${token}-evidence-title.txt`, title);
  const promptPath = await ensureTextFile(context, `.solodrama/tiktokDramaCenter/tmp/${token}-evidence-prompt.txt`, wrapText(prompt, 45));
  const filters = [
    `[0:v]scale=960:860:force_original_aspect_ratio=decrease,pad=960:860:(ow-iw)/2:(oh-ih)/2:color=black[img]`,
    `color=c=#0F1115:s=1920x1080:d=1[bg]`,
    `[bg][img]overlay=x=900:y=110[board]`,
    `[board]drawtext=font='Arial':textfile='${escapeFilterPath(titlePath)}':fontcolor=white:fontsize=36:x=60:y=45:borderw=1:bordercolor=black[withTitle]`,
    `[withTitle]drawtext=font='Arial':textfile='${escapeFilterPath(promptPath)}':fontcolor=#DCE7F5:fontsize=22:line_spacing=9:x=60:y=150:borderw=1:bordercolor=black[outv]`,
  ];
  let failure: Error | undefined;
  await context.executeFfmpeg({
    directory: context.cwd,
    requestId: crypto.randomUUID(),
    options: { cwd: context.cwd },
    calls: [
      { method: "input", args: [image] },
      { method: "complexFilter", args: [filters.join(";")] },
      { method: "outputOptions", args: ["-frames:v", "1", "-map", "[outv]"] },
      { method: "output", args: [output] },
    ],
    operation: { method: "run", args: [] },
  }, event => { if (event.event === "error") failure = event.args[0] as Error; }, signal);
  await Promise.all([context.files.remove(titlePath).catch(() => {}), context.files.remove(promptPath).catch(() => {})]);
  if (failure) throw failure;
  await context.files.access(output).catch(() => { throw new Error("AI 生成过程证据图合成结束但没有找到输出文件"); });
  return outputPath.replaceAll("\\", "/");
}


