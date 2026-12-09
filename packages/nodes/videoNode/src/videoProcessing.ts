import type { BrowserFfmpegCommand, BrowserFfmpegFactory, FfprobeData } from "@solodrama/ffmpeg/browser";

export type VideoProcessingOptions = {
  action: "extractAudio" | "separate" | "trim" | "removeSubtitles";
  audioPath?: string;
  videoPath?: string;
  start?: number;
  end?: number;
  subtitleMode?: "repair" | "crop";
  subtitleHeight?: number;
};

function normalizePath(path: string) {
  if (!path || /[\x00-\x1f]/.test(path) || /^(?:[\\/]|[a-z][a-z\d+.-]*:)/i.test(path) || path.split(/[\\/]+/).includes("..")) {
    throw new Error("视频处理必须使用工作区相对路径");
  }
  return path.split(/[\\/]+/).filter(part => part && part !== ".").join("/").toLowerCase();
}

function probeMedia(ffmpeg: BrowserFfmpegFactory, path: string, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const command = ffmpeg(path);
  const cancel = () => command.kill();
  signal?.addEventListener("abort", cancel, { once: true });
  return new Promise<FfprobeData>((resolve, reject) => {
    command.ffprobe((error, data) => {
      if (signal?.aborted) reject(signal.reason);
      else if (error) reject(error);
      else resolve(data);
    });
  }).finally(() => signal?.removeEventListener("abort", cancel));
}

function runCommand(command: BrowserFfmpegCommand, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const cancel = () => command.kill();
  signal?.addEventListener("abort", cancel, { once: true });
  return new Promise<void>((resolve, reject) => {
    command.on("start", () => { if (signal?.aborted) command.kill(); });
    command.on("error", error => reject(signal?.aborted ? signal.reason : error));
    command.on("end", () => signal?.aborted ? reject(signal.reason) : resolve());
    command.run();
  }).finally(() => signal?.removeEventListener("abort", cancel));
}

/** 目录创建、唯一文件名和失败清理由调用方负责，原视频始终保留。 */
export async function processVideo(ffmpeg: BrowserFfmpegFactory, source: string, options: VideoProcessingOptions, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const sourcePath = normalizePath(source);
  if (!["extractAudio", "separate", "trim", "removeSubtitles"].includes(options.action)) throw new Error("未知的视频处理操作");
  const needsAudio = options.action === "extractAudio" || options.action === "separate";
  const needsVideo = options.action !== "extractAudio";
  if (needsAudio && !options.audioPath) throw new Error("缺少音轨输出路径");
  if (needsVideo && !options.videoPath) throw new Error("缺少视频输出路径");
  const outputs = [needsAudio ? options.audioPath : undefined, needsVideo ? options.videoPath : undefined].filter((path): path is string => !!path).map(normalizePath);
  if (outputs.includes(sourcePath) || new Set(outputs).size !== outputs.length) throw new Error("输出文件不能覆盖原视频或彼此覆盖");

  const media = await probeMedia(ffmpeg, source, signal);
  const video = media.streams.find(stream => stream.codec_type === "video" && !stream.disposition?.attached_pic);
  if (!video) throw new Error("文件不包含视频画面");
  const duration = Number(media.format.duration ?? video.duration);
  if (!Number.isFinite(duration) || duration <= 0) throw new Error("无法读取有效的视频时长");
  const hasAudio = media.streams.some(stream => stream.codec_type === "audio");
  if (needsAudio && !hasAudio) throw new Error("该视频没有音轨");
  if (options.action === "trim" && (!Number.isFinite(options.start) || !Number.isFinite(options.end)
    || options.start! < 0 || options.end! <= options.start! || options.end! > duration)) {
    throw new Error("截取范围须满足 0 ≤ 开始时间 < 结束时间 ≤ 视频时长");
  }

  const command = ffmpeg(source);
  if (options.action === "trim") command.seekInput(options.start!);
  if (needsAudio) {
    command.output(options.audioPath!).noVideo().audioCodec("aac").audioBitrate(192).format("ipod")
      .outputOptions("-map", "0:a:0", "-movflags", "+faststart");
  }
  if (needsVideo) {
    const width = Math.max(2, Math.floor(Number(video.width || 0) / 2) * 2);
    const height = Math.max(2, Math.floor(Number(video.height || 0) / 2) * 2);
    const subtitleHeight = Math.min(0.35, Math.max(0.05, options.subtitleHeight ?? 0.16));
    const bandHeight = Math.max(2, Math.round(height * subtitleHeight));
    const filter = options.action === "removeSubtitles"
      ? options.subtitleMode === "crop"
        ? `crop=${width}:${height - bandHeight}:0:0,scale=${width}:${height}:flags=lanczos,pad=ceil(iw/2)*2:ceil(ih/2)*2`
        : `pad=ceil(iw/2)*2:ceil(ih/2)*2,delogo=x=2:y=${Math.max(1, height - bandHeight)}:w=${Math.max(2, width - 4)}:h=${Math.max(2, bandHeight - 2)}:show=0`
      : "pad=ceil(iw/2)*2:ceil(ih/2)*2";
    // ACT: 重编码到 H.264，按帧精度截取并兼容播放器；奇数边长只补齐到偶数，不拉伸画面。
    command.output(options.videoPath!).videoCodec("libx264").format("mp4")
      .videoFilters(filter)
      .outputOptions("-map", `0:${video.index}`, "-preset", "fast", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart");
    if (options.action === "separate") command.noAudio();
    else {
      if (options.action === "trim") command.duration(options.end! - options.start!);
      if (hasAudio) command.audioCodec("aac").audioBitrate(192);
      command.outputOptions("-map", "0:a:0?");
    }
  }
  await runCommand(command, signal);
  const result = await probeMedia(ffmpeg, needsVideo ? options.videoPath! : options.audioPath!, signal);
  const resultVideo = result.streams.find(stream => stream.codec_type === "video");
  const resultDuration = Number(result.format.duration);
  if (!Number.isFinite(resultDuration) || resultDuration <= 0 || (needsVideo && !resultVideo)) throw new Error("生成的媒体文件无效");
  return { duration: resultDuration, width: resultVideo?.width ?? video.width, height: resultVideo?.height ?? video.height };
}

/** 按传入顺序把多个视频统一分辨率、帧率和音轨后拼接，原片段始终保留。 */
export async function mergeVideoClips(
  ffmpeg: BrowserFfmpegFactory,
  sources: string[],
  outputPath: string,
  signal?: AbortSignal,
  options: { fps?: number } = {},
) {
  signal?.throwIfAborted();
  if (sources.length < 2) throw new Error("至少需要两个视频片段才能拼接");
  const inputs = sources.map(normalizePath);
  const output = normalizePath(outputPath);
  if (new Set(inputs).size !== inputs.length || inputs.includes(output)) throw new Error("拼接输入不能重复，输出文件不能覆盖原视频");
  const media = [];
  for (const input of inputs) media.push(await probeMedia(ffmpeg, input, signal));
  const videos = media.map(item => item.streams.find(stream => stream.codec_type === "video" && !stream.disposition?.attached_pic));
  if (videos.some(video => !video)) throw new Error("所选片段中存在没有视频画面的文件");
  const durations = media.map((item, index) => Number(item.format.duration ?? videos[index]?.duration));
  if (durations.some(duration => !Number.isFinite(duration) || duration <= 0)) throw new Error("无法读取全部片段的视频时长");
  const hasAudio = media.map(item => item.streams.some(stream => stream.codec_type === "audio"));
  const width = Math.max(2, Math.floor(Number(videos[0]!.width || 0) / 2) * 2);
  const height = Math.max(2, Math.floor(Number(videos[0]!.height || 0) / 2) * 2);
  const fps = Math.max(1, Math.min(120, Math.round(options.fps ?? 30)));
  const anyAudio = hasAudio.some(Boolean);
  const filters: string[] = [];
  for (let index = 0; index < inputs.length; index++) {
    const duration = durations[index]!.toFixed(3);
    filters.push(`[${index}:v]scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=${fps},trim=duration=${duration},setpts=PTS-STARTPTS[v${index}]`);
    if (!anyAudio) continue;
    filters.push(hasAudio[index]
      ? `[${index}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,atrim=duration=${duration},asetpts=PTS-STARTPTS[a${index}]`
      : `anullsrc=channel_layout=stereo:sample_rate=48000,atrim=duration=${duration},asetpts=PTS-STARTPTS[a${index}]`);
  }
  filters.push(anyAudio
    ? `${inputs.map((_, index) => `[v${index}][a${index}]`).join("")}concat=n=${inputs.length}:v=1:a=1[v][a]`
    : `${inputs.map((_, index) => `[v${index}]`).join("")}concat=n=${inputs.length}:v=1:a=0[v]`);
  const command = ffmpeg(inputs[0]!);
  for (const input of inputs.slice(1)) command.input(input);
  command.complexFilter(filters).output(output).videoCodec("libx264").format("mp4")
    .outputOptions("-map", "[v]", ...(anyAudio ? ["-map", "[a]"] : []), "-preset", "fast", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart");
  if (anyAudio) command.audioCodec("aac").audioBitrate(192);
  await runCommand(command, signal);
  const result = await probeMedia(ffmpeg, output, signal);
  const resultVideo = result.streams.find(stream => stream.codec_type === "video");
  const resultDuration = Number(result.format.duration);
  if (!resultVideo || !Number.isFinite(resultDuration) || resultDuration <= 0) throw new Error("拼接后的视频文件无效");
  return { duration: resultDuration, width: resultVideo.width ?? width, height: resultVideo.height ?? height };
}
