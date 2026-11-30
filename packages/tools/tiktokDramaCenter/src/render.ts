import { dirname } from "node:path";
import { writeAtomic } from "@solodrama/file";
import type { ToolContext } from "@solodrama/tools-scaffold/runtime";
import type { BatchConfig, DramaEpisode } from "./types";
export type EpisodeClip = { path: string; shotNumbers: number[] };

function escapeFilterPath(path: string) {
  return path.replaceAll("\\", "/").replaceAll(":", "\\:").replaceAll("'", "\\'");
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

function srtTime(seconds: number) {
  const total = Math.max(0, seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = Math.floor(total % 60);
  const millis = Math.round((total - Math.floor(total)) * 1000);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(millis).padStart(3, "0")}`;
}

function normalizedDurations(episode: DramaEpisode, targetSeconds: number) {
  const total = episode.shots.reduce((sum, shot) => sum + shot.duration, 0);
  const scale = total > 0 ? targetSeconds / total : 1;
  return episode.shots.map(shot => Math.max(0.2, Number((shot.duration * scale).toFixed(3))));
}

function makeSrt(episode: DramaEpisode, targetSeconds: number) {
  let cursor = 0;
  const blocks: string[] = [];
  const durations = normalizedDurations(episode, targetSeconds);
  for (const [index, shot] of episode.shots.entries()) {
    const duration = durations[index]!;
    const text = (shot.subtitle || shot.dialogue).trim();
    if (text) blocks.push(`${blocks.length + 1}\n${srtTime(cursor)} --> ${srtTime(cursor + duration)}\n${text}\n`);
    cursor += duration;
  }
  return blocks.join("\n");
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

export async function writeEpisodeSrt(context: ToolContext, config: BatchConfig, episode: DramaEpisode, srtPath: string) {
  const subtitlePath = await context.resolvePath(srtPath);
  await context.files.mkdir(dirname(subtitlePath), true);
  await writeAtomic(subtitlePath, makeSrt(episode, config.episodeSeconds));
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
    filters.push(`[${index}:v]scale=${resolution.width}:${resolution.height}:force_original_aspect_ratio=decrease,pad=${resolution.width}:${resolution.height}:(ow-iw)/2:(oh-ih)/2:color=black,fps=${config.fps},setsar=1,tpad=stop_mode=clone:stop_duration=${duration},trim=duration=${duration},setpts=PTS-STARTPTS[v${index}]`);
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
  const srt = await context.files.readFile(subtitlePath, true, { maxBytes: 10 * 1024 * 1024 });
  if (!srt.toString("utf8").trim()) {
    await context.files.remove(output).catch(() => {});
    await context.files.copyFile(source, output);
    return outputPath.replaceAll("\\", "/");
  }
  const fontSize = Math.max(20, Math.round(Math.min(1080, 1920) * 0.038));
  const margin = Math.max(48, Math.round(1920 * 0.075));
  const filter = `subtitles='${escapeFilterPath(subtitlePath)}':force_style='FontName=Arial,FontSize=${fontSize},PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=3,Shadow=0,MarginV=${margin},Alignment=2'`;
  let failure: Error | undefined;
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
  if (failure) throw failure;
  await context.files.access(partial).catch(() => { throw new Error("字幕烧录结束但没有找到发行母版"); });
  await context.files.rename(partial, output);
  return outputPath.replaceAll("\\", "/");
}

export async function renderCover(context: ToolContext, config: BatchConfig, backgroundPath: string, title: string, subtitle: string, outputPath: string, signal?: AbortSignal) {
  const background = await context.resolvePath(backgroundPath, true);
  const output = await context.resolvePath(outputPath);
  await context.files.mkdir(dirname(output), true);
  const titlePath = await ensureTextFile(context, `.solodrama/tiktokDramaCenter/tmp/${crypto.randomUUID()}-title.txt`, wrapText(title, 18));
  const subtitlePath = await ensureTextFile(context, `.solodrama/tiktokDramaCenter/tmp/${crypto.randomUUID()}-subtitle.txt`, wrapText(subtitle, 30));
  const font = config.fontPath?.trim() ? `fontfile='${escapeFilterPath(await context.resolvePath(config.fontPath, true).catch(() => config.fontPath!))}'` : "font='Arial'";
  const filters = [
    `scale=${config.width}:${config.height}:force_original_aspect_ratio=increase`,
    `crop=${config.width}:${config.height}`,
    `drawbox=x=0:y=${Math.round(config.height * 0.58)}:w=iw:h=${Math.round(config.height * 0.36)}:color=black@0.66:t=fill`,
    `drawtext=${font}:textfile='${escapeFilterPath(titlePath)}':fontcolor=white:fontsize=${Math.max(36, Math.round(config.width * 0.095))}:line_spacing=12:x=(w-text_w)/2:y=${Math.round(config.height * 0.64)}:borderw=4:bordercolor=black@0.75`,
    `drawtext=${font}:textfile='${escapeFilterPath(subtitlePath)}':fontcolor=#F0E8D8:fontsize=${Math.max(20, Math.round(config.width * 0.040))}:line_spacing=8:x=(w-text_w)/2:y=${Math.round(config.height * 0.80)}:borderw=2:bordercolor=black@0.70`,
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
  await Promise.all([context.files.remove(titlePath).catch(() => {}), context.files.remove(subtitlePath).catch(() => {})]);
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


