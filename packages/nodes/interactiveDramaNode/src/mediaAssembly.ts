import type { BrowserFfmpegFactory, FfprobeData, NodeMediaValue } from "@solodrama/nodes-scaffold/runtime";

export type AssemblySettings = {
  width: number;
  height: number;
  fps: number;
};

export type MediaClipInput = NodeMediaValue & {
  id: string;
  title: string;
};

export function normalizeWorkspacePath(path: string) {
  const value = path.trim();
  if (!value || /[\x00-\x1f]/.test(value) || /^(?:[\\/]|[a-z][a-z\d+.-]*:)/i.test(value)) {
    throw new Error("媒体路径必须是工作区内的相对路径");
  }
  const parts = value.replaceAll("\\", "/").split("/").filter(part => part && part !== ".");
  if (parts.some(part => part === "..")) throw new Error("媒体路径不能离开当前工作区");
  if (!parts.length) throw new Error("媒体路径不能为空");
  return parts.join("/");
}

export function safeOutputName(value: string, fallback = "interactiveDrama") {
  const name = value
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/g, "")
    .slice(0, 60);
  return name || fallback;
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

function runCommand(command: ReturnType<BrowserFfmpegFactory>, signal?: AbortSignal) {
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

function mediaDuration(media: FfprobeData) {
  const video = media.streams.find(stream => stream.codec_type === "video" && !stream.disposition?.attached_pic);
  if (!video) throw new Error("视频片段不包含画面");
  const duration = Math.max(...[media.format.duration, video.duration].map(Number).filter(value => Number.isFinite(value) && value > 0));
  if (!Number.isFinite(duration) || duration <= 0) throw new Error("无法读取有效的视频片段时长");
  return { duration, video, hasAudio: media.streams.some(stream => stream.codec_type === "audio") };
}

/** 规范化后再串联一个场景内的片段；源文件保持不动，输出路径不得覆盖输入。 */
export async function renderSceneVideo(
  ffmpeg: BrowserFfmpegFactory,
  clips: MediaClipInput[],
  outputPath: string,
  settings: AssemblySettings,
  signal?: AbortSignal,
) {
  if (!clips.length) throw new Error("场景没有可合成的视频片段");
  const inputs = clips.map(clip => normalizeWorkspacePath(clip.url));
  const output = normalizeWorkspacePath(outputPath);
  if (inputs.includes(output)) throw new Error("导出文件不能覆盖源视频");

  const probes = await Promise.all(inputs.map(path => probeMedia(ffmpeg, path, signal)));
  const media = probes.map(probe => mediaDuration(probe));
  const filters: string[] = [];
  const concatInputs: string[] = [];
  const width = Math.round(settings.width);
  const height = Math.round(settings.height);
  const fps = Math.round(settings.fps);
  if (!Number.isFinite(width) || !Number.isFinite(height) || !Number.isFinite(fps) || width < 2 || height < 2 || fps < 1) {
    throw new Error("导出分辨率或帧率无效");
  }

  for (const [index, item] of media.entries()) {
    const duration = item.duration.toFixed(6);
    filters.push(`[${index}:v:0]scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black,fps=${fps},setsar=1,setpts=PTS-STARTPTS[v${index}]`);
    if (item.hasAudio) {
      filters.push(`[${index}:a:0]aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo,apad,atrim=duration=${duration},asetpts=PTS-STARTPTS[a${index}]`);
    } else {
      filters.push(`anullsrc=channel_layout=stereo:sample_rate=48000,atrim=duration=${duration},asetpts=PTS-STARTPTS[a${index}]`);
    }
    concatInputs.push(`[v${index}][a${index}]`);
  }
  filters.push(`${concatInputs.join("")}concat=n=${media.length}:v=1:a=1[outv][outa]`);

  const command = ffmpeg();
  for (const path of inputs) command.input(path);
  command
    .complexFilter(filters)
    .output(output)
    .videoCodec("libx264")
    .audioCodec("aac")
    .audioBitrate(192)
    .format("mp4")
    .outputOptions("-map", "[outv]", "-map", "[outa]", "-preset", "fast", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart");
  await runCommand(command, signal);
  const result = await probeMedia(ffmpeg, output, signal);
  const resultVideo = result.streams.find(stream => stream.codec_type === "video");
  const resultAudio = result.streams.find(stream => stream.codec_type === "audio");
  const resultDuration = Number(result.format.duration);
  if (!resultVideo || !resultAudio || !Number.isFinite(resultDuration) || resultDuration <= 0) {
    throw new Error("生成的场景视频无效");
  }
  return {
    path: output,
    duration: resultDuration,
    width: resultVideo.width ?? width,
    height: resultVideo.height ?? height,
    fps,
  };
}
