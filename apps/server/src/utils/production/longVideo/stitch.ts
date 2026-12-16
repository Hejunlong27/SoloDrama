import { createHash } from "node:crypto";
import { dirname } from "node:path";
import { mkdir, readFile } from "@solodrama/file";
import type { ProductionDocument } from "@solodrama/production";
import { createWorkspaceFfmpeg } from "@/utils/ffmpeg";
import { resolveWorkspacePath } from "@/utils/workspace/files";

export type LongVideoMediaProbe = {
  width: number;
  height: number;
  duration: number;
  fps: number;
  hasAudio: boolean;
};

type LongVideoClip = { relativePath: string; plannedFrames: number };

type ConcatLongVideoOptions = {
  width: number;
  height: number;
  fps: number;
  outputRelative: string;
  clips: LongVideoClip[];
};

function invalid(message: string, status = 409): never {
  throw Object.assign(new Error(message), { status });
}

export async function probeLongVideoMedia(cwd: string, absolutePath: string): Promise<LongVideoMediaProbe> {
  const ffmpeg = await createWorkspaceFfmpeg(cwd);
  const metadata = await new Promise<Record<string, unknown>>((resolve, reject) => {
    ffmpeg.ffprobe(absolutePath, (error, value) => error ? reject(error) : resolve(value as unknown as Record<string, unknown>));
  });
  const streams = Array.isArray(metadata.streams) ? metadata.streams as Record<string, unknown>[] : [];
  const video = streams.find(stream => stream.codec_type === "video");
  const audio = streams.find(stream => stream.codec_type === "audio");
  const width = Number(video?.width);
  const height = Number(video?.height);
  const duration = Number(metadata.format && typeof metadata.format === "object" ? (metadata.format as Record<string, unknown>).duration : video?.duration);
  const rate = String(video?.avg_frame_rate || video?.r_frame_rate || "24");
  const [numerator, denominator] = rate.split("/").map(Number);
  const fps = denominator ? numerator / denominator : Number(rate);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) invalid("生成视频尺寸无效", 409);
  return {
    width,
    height,
    duration: Number.isFinite(duration) && duration > 0 ? duration : 0,
    fps: Number.isFinite(fps) && fps > 0 ? fps : 24,
    hasAudio: !!audio,
  };
}

export async function extractContinuityAnchor(
  cwd: string,
  jobId: string,
  segmentIndex: number,
  sourceRelativePath: string,
  contextFrames: number,
  baseRoot = "assets/production/longVideo",
) {
  const source = await resolveWorkspacePath(cwd, sourceRelativePath);
  const media = await probeLongVideoMedia(cwd, source.path);
  const columns = contextFrames === 5 ? 5 : contextFrames === 22 ? 6 : contextFrames === 39 ? 7 : 8;
  const rows = Math.ceil(contextFrames / columns);
  const relativeBase = `${baseRoot}/${jobId}/continuity`;
  const contextRelative = `${relativeBase}/${String(segmentIndex).padStart(3, "0")}-tail.png`;
  const lastRelative = `${relativeBase}/${String(segmentIndex).padStart(3, "0")}-last.png`;
  const contextOutput = await resolveWorkspacePath(cwd, contextRelative, true);
  const lastOutput = await resolveWorkspacePath(cwd, lastRelative, true);
  await mkdir(dirname(contextOutput.path), { recursive: true });
  const ffmpeg = await createWorkspaceFfmpeg(cwd);
  const window = Math.max(0.25, contextFrames / Math.max(1, media.fps) + 0.2);
  await new Promise<void>((resolve, reject) => {
    ffmpeg(source.path)
      .inputOptions(["-sseof", `-${window.toFixed(3)}`])
      .videoFilters(`fps=${media.fps.toFixed(6)},scale=320:-2,tile=${columns}x${rows}:padding=4:margin=4`)
      .outputOptions(["-frames:v", "1", "-y"])
      .output(contextOutput.path)
      .on("end", () => resolve())
      .on("error", reject)
      .run();
  });
  await new Promise<void>((resolve, reject) => {
    ffmpeg(source.path)
      .inputOptions(["-sseof", "-0.2"])
      .outputOptions(["-frames:v", "1", "-update", "1", "-y"])
      .output(lastOutput.path)
      .on("end", () => resolve())
      .on("error", reject)
      .run();
  });
  return {
    contextPath: contextOutput.path,
    lastPath: lastOutput.path,
    contextRelative,
    lastRelative,
  };
}

export async function concatLongVideoClips(cwd: string, options: ConcatLongVideoOptions) {
  if (!options.clips.length) invalid("没有可拼接的长视频分段", 409);
  const output = await resolveWorkspacePath(cwd, options.outputRelative, true);
  await mkdir(dirname(output.path), { recursive: true });
  const paths = await Promise.all(options.clips.map(clip => resolveWorkspacePath(cwd, clip.relativePath)));
  const probes = await Promise.all(paths.map(path => probeLongVideoMedia(cwd, path.path)));
  const width = Math.max(2, Math.round(options.width / 2) * 2);
  const height = Math.max(2, Math.round(options.height / 2) * 2);
  const ffmpeg = await createWorkspaceFfmpeg(cwd);
  const command = ffmpeg();
  for (const path of paths) command.input(path.path);
  const filters: string[] = [];
  const concatInputs: string[] = [];
  for (let index = 0; index < paths.length; index++) {
    const duration = Math.max(0.2, options.clips[index]!.plannedFrames / 24);
    filters.push(`[${index}:v]scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black,fps=${options.fps},setsar=1,trim=duration=${duration.toFixed(6)},setpts=PTS-STARTPTS[v${index}]`);
    if (probes[index]!.hasAudio) {
      filters.push(`[${index}:a]aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo,atrim=duration=${duration.toFixed(6)},asetpts=PTS-STARTPTS[a${index}]`);
    } else {
      filters.push(`anullsrc=channel_layout=stereo:sample_rate=48000,atrim=duration=${duration.toFixed(6)},asetpts=PTS-STARTPTS[a${index}]`);
    }
    concatInputs.push(`[v${index}][a${index}]`);
  }
  filters.push(`${concatInputs.join("")}concat=n=${paths.length}:v=1:a=1[outv][outa]`);
  await new Promise<void>((resolve, reject) => {
    command
      .complexFilter(filters.join(";"))
      .outputOptions(["-map", "[outv]", "-map", "[outa]", "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-movflags", "+faststart", "-y"])
      .output(output.path)
      .on("end", () => resolve())
      .on("error", reject)
      .run();
  });
  const probe = await probeLongVideoMedia(cwd, output.path);
  const plannedDuration = options.clips.reduce((sum, clip) => sum + clip.plannedFrames / 24, 0);
  if (Math.abs(probe.duration - plannedDuration) > 1.5) {
    invalid(`整集拼接时长异常：计划 ${plannedDuration.toFixed(2)} 秒，实际 ${probe.duration.toFixed(2)} 秒`, 500);
  }
  const bytes = await readFile(output.path);
  const hash = createHash("sha256").update(bytes).digest("hex");
  return {
    outputRelative: options.outputRelative,
    outputPath: output.path,
    hash,
    width: probe.width,
    height: probe.height,
    fps: probe.fps,
    duration: probe.duration,
    plannedDuration,
  };
}

export async function concatLongVideoSegments(
  cwd: string,
  document: ProductionDocument,
  episodeId: string,
  jobId: string,
  clips: LongVideoClip[],
) {
  return concatLongVideoClips(cwd, {
    width: document.output.width,
    height: document.output.height,
    fps: document.output.fps,
    outputRelative: `assets/production/episodes/${episodeId}/${jobId}.mp4`,
    clips,
  });
}
