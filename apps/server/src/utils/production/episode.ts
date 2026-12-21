import { createHash, randomUUID } from "node:crypto";
import { dirname } from "node:path";
import { mkdir, readFile } from "@solodrama/file";
import type { AuthIdentity } from "@solodrama/multi-tenant-auth";
import type { ProductionAsset, ProductionEpisodeVideoJob, ProductionShot } from "@solodrama/production";
import { createWorkspaceFfmpeg } from "@/utils/ffmpeg";
import { wait as waitMediaTask } from "@/utils/media/tasks";
import { resolveWorkspacePath } from "@/utils/workspace/files";
import { loadProduction, mutateProduction } from "./store";
import { selectProductionTake, startProductionGeneration, syncProductionGeneration } from "./pipeline";
import { resumeLongVideoJobIfNeeded, startLongVideoEpisode } from "./longVideo";
import { resolveProductionVideoCapability } from "./modelCapabilities";

type EpisodeVideoInput = {
  episodeId: string;
  sheetId?: string;
  mode: "firstFrame" | "continuity" | "longVideo";
  providerId: string;
  modelId: string;
  resolution?: string;
  workflowId?: string;
  instanceId?: string;
  contextFrames: 5 | 22 | 39 | 56;
  quality?: "quality8" | "turbo4";
  targetDurationSeconds?: number;
  segmentLimit?: number;
  other?: ProductionEpisodeVideoJob["other"];
};

type MediaProbe = { width: number; height: number; duration: number; fps: number; hasAudio: boolean };
const activeJobs = new Set<string>();

function invalid(message: string, status = 400): never {
  throw Object.assign(new Error(message), { status });
}

function orderedShots(document: Awaited<ReturnType<typeof loadProduction>>, episodeId: string) {
  const episode = document.episodes.find(item => item.id === episodeId) ?? invalid("分集不存在", 404);
  return episode.scenes
    .slice()
    .sort((left, right) => left.number - right.number)
    .flatMap(scene => scene.shots.slice().sort((left, right) => left.number - right.number));
}

async function probeMedia(cwd: string, path: string): Promise<MediaProbe> {
  const ffmpeg = await createWorkspaceFfmpeg(cwd);
  const metadata = await new Promise<Record<string, unknown>>((resolve, reject) => {
    ffmpeg.ffprobe(path, (error, value) => error ? reject(error) : resolve(value as unknown as Record<string, unknown>));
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
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) invalid("视频尺寸无效", 409);
  return { width, height, duration: Number.isFinite(duration) && duration > 0 ? duration : 0, fps: Number.isFinite(fps) && fps > 0 ? fps : 24, hasAudio: !!audio };
}

async function updateJob(cwd: string, jobId: string, update: (job: ProductionEpisodeVideoJob, document: Awaited<ReturnType<typeof loadProduction>>) => void) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const document = await loadProduction(cwd);
    const job = document.episodeVideoJobs.find(item => item.id === jobId);
    if (!job) invalid("整集生成任务不存在", 404);
    try {
      return await mutateProduction(cwd, document.revision, "episode:video:update", latest => {
        const target = latest.episodeVideoJobs.find(item => item.id === jobId) ?? invalid("整集生成任务不存在", 404);
        update(target, latest);
        target.updatedAt = Date.now();
      });
    } catch (error) {
      if ((error as { status?: number }).status !== 409 || attempt === 3) throw error;
    }
  }
  invalid("整集任务状态更新失败", 409);
}

async function registerContextAssets(cwd: string, jobId: string, index: number, contextPath: string, lastFramePath: string, sourceAssetId: string, contextFrames: number) {
  const [contextBytes, lastFrameBytes] = await Promise.all([readFile(contextPath), readFile(lastFramePath)]);
  const contextHash = createHash("sha256").update(contextBytes).digest("hex");
  const lastFrameHash = createHash("sha256").update(lastFrameBytes).digest("hex");
  const document = await loadProduction(cwd);
  const job = document.episodeVideoJobs.find(item => item.id === jobId) ?? invalid("整集生成任务不存在", 404);
  let contextAsset = document.assets.find(asset => asset.path.endsWith(contextPath.split(/[\\/]/).slice(-3).join("/")) && asset.type === "image");
  let lastFrameAsset = document.assets.find(asset => asset.path.endsWith(lastFramePath.split(/[\\/]/).slice(-3).join("/")) && asset.type === "image");
  const contextRelative = `assets/production/continuity/${jobId}/${String(index).padStart(3, "0")}-context.png`;
  const lastFrameRelative = `assets/production/continuity/${jobId}/${String(index).padStart(3, "0")}-last.png`;
  contextAsset ??= document.assets.find(asset => asset.path === contextRelative && asset.type === "image");
  lastFrameAsset ??= document.assets.find(asset => asset.path === lastFrameRelative && asset.type === "image");
  const now = Date.now();
  const updated = await mutateProduction(cwd, document.revision, "episode:video:context", latest => {
    let context = latest.assets.find(asset => asset.id === contextAsset?.id);
    if (!context) {
      context = {
        id: randomUUID(), type: "image", path: contextRelative, mimeType: "image/png", name: `接缝上下文 ${String(index).padStart(3, "0")}.png`,
        version: 1, confirmed: false, metadata: { sourceAssetId, contextFrames, sourceHash: contextHash }, createdAt: now,
      } satisfies ProductionAsset;
      latest.assets.push(context);
    }
    let lastFrame = latest.assets.find(asset => asset.id === lastFrameAsset?.id);
    if (!lastFrame) {
      lastFrame = {
        id: randomUUID(), type: "image", path: lastFrameRelative, mimeType: "image/png", name: `接缝尾帧 ${String(index).padStart(3, "0")}.png`,
        version: 1, confirmed: false, metadata: { sourceAssetId, sourceHash: lastFrameHash }, createdAt: now,
      } satisfies ProductionAsset;
      latest.assets.push(lastFrame);
    }
    const target = latest.episodeVideoJobs.find(item => item.id === jobId) ?? invalid("整集生成任务不存在", 404);
    const segment = target.segments[index] ?? invalid("整集分段不存在", 404);
    segment.continuityContextAssetId = context.id;
    segment.continuityLastFrameAssetId = lastFrame.id;
    target.updatedAt = now;
  });
  const latestJob = updated.episodeVideoJobs.find(item => item.id === jobId)!;
  return {
    contextId: latestJob.segments[index]!.continuityContextAssetId!,
    lastFrameId: latestJob.segments[index]!.continuityLastFrameAssetId!,
  };
}

async function extractContinuityContext(cwd: string, jobId: string, index: number, sourceAssetId: string, contextFrames: number) {
  const document = await loadProduction(cwd);
  const sourceAsset = document.assets.find(item => item.id === sourceAssetId);
  if (!sourceAsset || sourceAsset.type !== "video") invalid("上一段视频素材不存在", 409);
  const source = await resolveWorkspacePath(cwd, sourceAsset.path);
  const media = await probeMedia(cwd, source.path);
  const columns = contextFrames === 5 ? 5 : contextFrames === 22 ? 6 : contextFrames === 39 ? 7 : 8;
  const rows = Math.ceil(contextFrames / columns);
  const relativeBase = `assets/production/continuity/${jobId}`;
  const contextRelative = `${relativeBase}/${String(index).padStart(3, "0")}-context.png`;
  const lastFrameRelative = `${relativeBase}/${String(index).padStart(3, "0")}-last.png`;
  const contextOutput = await resolveWorkspacePath(cwd, contextRelative, true);
  const lastFrameOutput = await resolveWorkspacePath(cwd, lastFrameRelative, true);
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
      .output(lastFrameOutput.path)
      .on("end", () => resolve())
      .on("error", reject)
      .run();
  });
  return registerContextAssets(cwd, jobId, index, contextOutput.path, lastFrameOutput.path, sourceAssetId, contextFrames);
}

async function concatEpisode(cwd: string, episodeId: string, jobId: string, assets: ProductionAsset[]) {
  if (!assets.length) invalid("没有可拼接的视频分段", 409);
  const document = await loadProduction(cwd);
  const outputRelative = `assets/production/episodes/${episodeId}/${jobId}.mp4`;
  const output = await resolveWorkspacePath(cwd, outputRelative, true);
  await mkdir(dirname(output.path), { recursive: true });
  const width = Math.max(2, Math.round(document.output.width / 2) * 2);
  const height = Math.max(2, Math.round(document.output.height / 2) * 2);
  const fps = document.output.fps;
  const paths = await Promise.all(assets.map(asset => resolveWorkspacePath(cwd, asset.path)));
  const probes = await Promise.all(paths.map((path) => probeMedia(cwd, path.path)));
  const ffmpeg = await createWorkspaceFfmpeg(cwd);
  const command = ffmpeg();
  for (const path of paths) command.input(path.path);
  const filters: string[] = [];
  const concatInputs: string[] = [];
  for (let index = 0; index < paths.length; index++) {
    filters.push(`[${index}:v]scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black,fps=${fps},setsar=1,setpts=PTS-STARTPTS[v${index}]`);
    if (probes[index]!.hasAudio) filters.push(`[${index}:a]aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS[a${index}]`);
    else filters.push(`anullsrc=channel_layout=stereo:sample_rate=48000,atrim=duration=${probes[index]!.duration || 0.1},asetpts=PTS-STARTPTS[a${index}]`);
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
  const hash = createHash("sha256").update(await readFile(output.path)).digest("hex");
  return { outputRelative, hash };
}

async function runEpisodeJob(cwd: string, jobId: string, owner?: AuthIdentity | null) {
  if (activeJobs.has(jobId)) return;
  activeJobs.add(jobId);
  try {
    await updateJob(cwd, jobId, job => {
      job.status = "running";
      job.startedAt ??= Date.now();
      job.error = undefined;
    });
    for (let index = 0; index < 100; index++) {
      const document = await loadProduction(cwd);
      const job = document.episodeVideoJobs.find(item => item.id === jobId) ?? invalid("整集生成任务不存在", 404);
      if (job.status === "cancelled") return;
      if (index >= job.segments.length) break;
      const segment = job.segments[index]!;
      if (segment.status === "completed") continue;
      const shots = orderedShots(document, job.episodeId);
      const shot = shots.find(item => item.id === segment.shotId) ?? invalid("分段镜头不存在", 404);
      await updateJob(cwd, jobId, current => {
        current.currentIndex = index;
        current.segments[index]!.status = "running";
        current.segments[index]!.startedAt = Date.now();
        current.segments[index]!.error = undefined;
      });
      let firstFrameAssetId = shot.firstFrameAssetId;
      let referenceAssetIds: string[] = [];
      let seamContext: { contextId: string; lastFrameId: string } | undefined;
      let previousSegment: ProductionEpisodeVideoJob["segments"][number] | undefined;
      if (job.mode === "continuity" && index > 0) {
        previousSegment = job.segments[index - 1];
        const previousAssetId = previousSegment?.assetId;
        if (!previousAssetId) invalid("上一段视频尚未生成，无法接缝", 409);
        seamContext = await extractContinuityContext(cwd, jobId, index, previousAssetId, job.contextFrames);
        firstFrameAssetId = seamContext.lastFrameId;
        referenceAssetIds = [seamContext.contextId, ...(shot.firstFrameAssetId ? [shot.firstFrameAssetId] : [])];
      }
      if (!firstFrameAssetId) invalid(`镜头${shot.number}缺少锁定首帧`, 409);
      const prompt = [shot.h3VideoPrompt, shot.videoPrompt, shot.description, shot.action, shot.positions, shot.expressions].filter(Boolean).join("\n");
      const latest = await loadProduction(cwd);
      const generation = await startProductionGeneration(cwd, latest.revision, {
        targetType: "shot", targetId: shot.id, mediaType: "video", providerId: job.providerId, modelId: job.modelId,
        workflowId: job.workflowId, instanceId: job.instanceId, resolution: job.resolution, prompt,
        firstFrameAssetId, referenceAssetIds, duration: shot.duration,
        ...(job.other ? { other: job.other } : {}),
      }, owner, { operationType: "episodeVideo", episodeId: job.episodeId, episodeVideoJobId: job.id, ...(job.batchId ? { batchId: job.batchId } : {}), ...(job.batchItemId ? { batchItemId: job.batchItemId } : {}) });
      await updateJob(cwd, jobId, current => {
        current.segments[index]!.taskId = generation.taskId;
        current.segments[index]!.firstFrameAssetId = firstFrameAssetId;
      });
      await waitMediaTask(cwd, generation.taskId, owner);
      await syncProductionGeneration(cwd, undefined, false, owner);
      const synced = await loadProduction(cwd);
      const take = synced.episodes.flatMap(episode => episode.scenes).flatMap(scene => scene.shots).flatMap(item => item.takes).find(item => item.taskId === generation.taskId);
      if (!take?.outputAssetId) invalid("视频生成结束但未找到输出 Take", 500);
      const firstFrameHash = synced.assets.find(asset => asset.id === firstFrameAssetId)?.metadata?.sourceHash;
      const withTakeMetadata = await mutateProduction(cwd, synced.revision, "episode:video:take-metadata", latest => {
        const currentShot = latest.episodes.flatMap(episode => episode.scenes).flatMap(scene => scene.shots).find(item => item.id === shot.id);
        const currentTake = currentShot?.takes.find(item => item.id === take.id);
        if (!currentTake) invalid("生成 Take 不存在", 404);
        currentTake.firstFrameAssetId = firstFrameAssetId;
        if (typeof firstFrameHash === "string" && /^[a-f0-9]{64}$/.test(firstFrameHash)) currentTake.firstFrameSourceHash = firstFrameHash;
        currentTake.seam = seamContext && previousSegment ? {
          mode: "referenceSheet", sourceShotId: previousSegment.shotId, sourceTakeId: previousSegment.takeId,
          sourceAssetId: previousSegment.assetId, contextAssetIds: [seamContext.contextId, seamContext.lastFrameId],
          contextFrames: job.contextFrames, prefixTrimFrames: 0,
        } : { mode: "none", contextAssetIds: [] };
      });
// ACT: 旧 runEpisodeJob() 语义保持不变；Batch Execution 路径不调用此自动采用逻辑。
      await selectProductionTake(cwd, withTakeMetadata.revision, shot.id, take.id);
      await updateJob(cwd, jobId, current => {
        const target = current.segments[index]!;
        target.status = "completed";
        target.takeId = take.id;
        target.assetId = take.outputAssetId;
        target.completedAt = Date.now();
      });
    }
    const finalDocument = await loadProduction(cwd);
    const finalJob = finalDocument.episodeVideoJobs.find(item => item.id === jobId) ?? invalid("整集生成任务不存在", 404);
    const assets = finalJob.segments.flatMap(segment => segment.assetId ? finalDocument.assets.find(asset => asset.id === segment.assetId) ?? [] : []);
    const output = await concatEpisode(cwd, finalJob.episodeId, jobId, assets);
    await updateJob(cwd, jobId, (job, document) => {
      let asset = document.assets.find(item => item.path === output.outputRelative && item.type === "video");
      if (!asset) {
        asset = {
          id: randomUUID(), type: "video", path: output.outputRelative, mimeType: "video/mp4", name: `整集成片-${jobId.slice(0, 8)}.mp4`,
          version: 1, confirmed: false, metadata: { episodeVideoJobId: jobId, sourceHash: output.hash, segmentAssetIds: job.segments.flatMap(segment => segment.assetId ?? []) },
          createdAt: Date.now(),
        } satisfies ProductionAsset;
        document.assets.push(asset);
      }
      job.outputAssetId = asset.id;
      job.status = "completed";
      job.currentIndex = job.segments.length;
      job.completedAt = Date.now();
      job.error = undefined;
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const cancelled = Boolean(error && typeof error === "object" && "cancelled" in error && (error as { cancelled?: boolean }).cancelled);
    await updateJob(cwd, jobId, job => {
      const active = job.segments.find(segment => segment.status === "running");
      if (cancelled || job.status === "cancelled") {
        if (active) {
          active.status = "cancelled";
          active.error = "任务已取消";
          active.completedAt = Date.now();
        }
        job.status = "cancelled";
        job.error = "任务已取消";
        job.completedAt ??= Date.now();
        return;
      }
      if (active) {
        active.status = "failed";
        active.error = message;
        active.completedAt = Date.now();
      }
      job.status = "failed";
      job.error = message;
      job.completedAt = Date.now();
    }).catch(() => undefined);
  } finally {
    activeJobs.delete(jobId);
  }
}

export async function startEpisodeVideoGeneration(cwd: string, expectedRevision: number, input: EpisodeVideoInput, owner?: AuthIdentity | null) {
  const document = await loadProduction(cwd);
  if (document.revision !== expectedRevision) invalid("制作数据已更新，请重新加载后生成", 409);
  if (input.mode === "longVideo") {
    return startLongVideoEpisode(cwd, expectedRevision, {
      episodeId: input.episodeId,
      ...(input.sheetId ? { sheetId: input.sheetId } : {}),
      mode: "longVideo",
      providerId: input.providerId,
      modelId: input.modelId,
      ...(input.resolution ? { resolution: input.resolution } : {}),
      ...(input.quality ? { quality: input.quality } : {}),
      contextFrames: input.contextFrames,
      ...(input.targetDurationSeconds ? { targetDurationSeconds: input.targetDurationSeconds } : {}),
      ...(input.segmentLimit ? { segmentLimit: input.segmentLimit } : {}),
    }, owner);
  }
  const videoCapability = await resolveProductionVideoCapability({ providerId: input.providerId, modelId: input.modelId });
  if (videoCapability.family === "happywan") invalid("HappyWan 45 秒多镜合生请在分镜工作台按视频任务组生成，不进入逐镜首帧接缝流程", 409);
  if (videoCapability.family !== "h3") invalid("整集逐镜生成只支持 H3 模型（ComfyUI、Tela 或闭源 H3 API）", 409);
  if (input.mode === "continuity" && !["solodramaComfyHub", "solodramaTela"].includes(input.providerId)) invalid("连续接缝模式仅支持 ComfyUI H3 或 Tela 工作流；闭源 H3 模型请使用逐镜首帧模式", 409);
  const allShots = orderedShots(document, input.episodeId);
  const shots = input.segmentLimit ? allShots.slice(0, input.segmentLimit) : allShots;
  if (!shots.length) invalid("当前分集没有可生成的镜头", 409);
  if (document.episodeVideoJobs.some(job => job.episodeId === input.episodeId && ["queued", "running"].includes(job.status))) invalid("当前分集已有运行中的整集任务", 409);
  const missing = shots.filter(shot => !shot.firstFrameAssetId || shot.firstFrameLocked !== true);
  if (missing.length) invalid(`还有 ${missing.length} 个镜头没有锁定首帧`, 409);
  if (document.output.width % 2 || document.output.height % 2) invalid("项目输出宽高必须为偶数", 409);
  const now = Date.now();
  const job: ProductionEpisodeVideoJob = {
    id: randomUUID(), episodeId: input.episodeId, ...(input.sheetId ? { sheetId: input.sheetId } : {}),
    mode: input.mode, status: "queued", providerId: input.providerId, modelId: input.modelId,
    ...(input.resolution ? { resolution: input.resolution } : {}), ...(input.other ? { other: input.other } : {}), ...(input.workflowId ? { workflowId: input.workflowId } : {}), ...(input.instanceId ? { instanceId: input.instanceId } : {}),
    contextFrames: input.contextFrames, currentIndex: 0, totalSegments: shots.length,
    segments: shots.map((shot, index) => ({ shotId: shot.id, index, status: "queued" as const })),
    createdAt: now, updatedAt: now,
  };
  const saved = await mutateProduction(cwd, expectedRevision, "episode:video:start", latest => {
    latest.episodeVideoJobs.push(job);
  });
  void runEpisodeJob(cwd, job.id, owner);
  return { document: saved, job: saved.episodeVideoJobs.find(item => item.id === job.id) ?? job };
}

export async function getEpisodeVideoStatus(cwd: string, jobId?: string, owner?: AuthIdentity | null) {
  const document = await loadProduction(cwd);
  const job = jobId ? document.episodeVideoJobs.find(item => item.id === jobId) : document.episodeVideoJobs.slice().sort((left, right) => right.createdAt - left.createdAt)[0];
  if (!job) invalid("整集生成任务不存在", 404);
  if (job.mode === "longVideo") {
    await resumeLongVideoJobIfNeeded(cwd, job.id, owner);
  } else if (["queued", "running"].includes(job.status) && !activeJobs.has(job.id)) {
    void runEpisodeJob(cwd, job.id, owner);
  }
  return { document, job };
}
