import { createHash } from "node:crypto";
import { createReadStream, lstat, mkdir, realpath, stat } from "@solodrama/file";
import { dirname, extname, relative } from "node:path";
import type { ProductionDocument } from "@solodrama/production";
import { resolveGenerationExecutionStatus } from "@solodrama/production";
import { executeWorkspaceFfmpeg, prepareWorkspaceFfmpeg } from "@/utils/ffmpeg";
import { resolveWorkspacePath } from "@/utils/workspace/files";
import { loadProduction, mutateProduction } from "./store";
import { selectionHash, timelineHash } from "./governance/hash";

export type ProductionExportMode = "draft" | "formal";
export type ProductionExportBlocker = { code: string; message: string; targetId?: string };
export type ProductionExportQc = {
  ready: boolean;
  mode: ProductionExportMode;
  checkedRevision: number;
  checkedAt: number;
  blockers: ProductionExportBlocker[];
  warnings: ProductionExportBlocker[];
};
export class ProductionExportQcError extends Error {
  readonly status = 409;
  readonly code: string;
  readonly blockers: ProductionExportBlocker[];
  readonly qc: ProductionExportQc;
  readonly deliveryId?: string;
  readonly qcRunId?: string;
  constructor(qc: ProductionExportQc, details: { code?: string; deliveryId?: string; qcRunId?: string } = {}) {
    super("正式导出未通过质量门禁");
    this.name = "ProductionExportQcError";
    this.code = details.code ?? "PRODUCTION_QC_BLOCKED";
    this.blockers = qc.blockers;
    this.qc = qc;
    if (details.deliveryId) this.deliveryId = details.deliveryId;
    if (details.qcRunId) this.qcRunId = details.qcRunId;
  }
}

function even(value: number, label: string) {
  if (!Number.isInteger(value) || value < 2 || value > 8192 || value % 2) throw Object.assign(new Error(`${label}必须是 2 到 8192 之间的偶数`), { status: 400 });
}
function validOutputConfig(width: number, height: number, fps: number) {
  const blockers: ProductionExportBlocker[] = [];
  if (!Number.isInteger(width) || width < 2 || width > 8192 || width % 2) blockers.push({ code: "output_width_invalid", message: "输出宽度必须是 2 到 8192 之间的偶数" });
  if (!Number.isInteger(height) || height < 2 || height > 8192 || height % 2) blockers.push({ code: "output_height_invalid", message: "输出高度必须是 2 到 8192 之间的偶数" });
  if (!Number.isFinite(fps) || fps < 1 || fps > 120) blockers.push({ code: "output_fps_invalid", message: "输出帧率必须在 1 到 120 之间" });
  return blockers;
}
type ExportClip = {
  asset: ProductionDocument["assets"][number];
  duration: number;
  transition: "cut" | "fade";
  shotId?: string;
  takeId?: string;
  timelineItemId?: string;
};
function selectedTake(document: ProductionDocument, shotId: string) {
  const shot = document.episodes.flatMap(episode => episode.scenes).flatMap(scene => scene.shots).find(item => item.id === shotId);
  if (!shot?.selectedTakeId) return undefined;
  return shot.takes.find(item => item.id === shot.selectedTakeId);
}
function selectedClips(document: ProductionDocument): ExportClip[] {
  return document.episodes.flatMap(episode => episode.scenes.flatMap(scene => scene.shots.flatMap(shot => {
    const take = shot.selectedTakeId ? shot.takes.find(item => item.id === shot.selectedTakeId) : undefined;
    const asset = take?.outputAssetId ? document.assets.find(item => item.id === take.outputAssetId) : undefined;
    const timelineItem = document.timeline.find(item => item.kind === "video" && item.shotId === shot.id);
    return asset?.type === "video" && take ? [{ episode, scene, shot, asset, take, timelineItem }] : [];
  }))).sort((left, right) => left.episode.number - right.episode.number || left.scene.number - right.scene.number || left.shot.number - right.shot.number)
    .map(item => ({
      asset: item.asset, duration: item.shot.duration, transition: item.timelineItem?.transition ?? "cut",
      shotId: item.shot.id, takeId: item.take.id, timelineItemId: item.timelineItem?.id,
    }));
}
function timelineVideoClips(document: ProductionDocument): ExportClip[] {
  return document.timeline
    .filter(item => (item.kind === "video" || item.kind === "remotion") && item.assetId)
    .sort((left, right) => left.start - right.start)
    .flatMap(item => {
      const asset = document.assets.find(entry => entry.id === item.assetId);
      return asset?.type === "video" ? [{
        asset, duration: item.duration, transition: item.transition,
        ...(item.shotId ? { shotId: item.shotId } : {}), ...(item.takeId ? { takeId: item.takeId } : {}), timelineItemId: item.id,
      }] : [];
    });
}
export async function inspectWorkspaceFile(root: string, path: string) {
  if (!path) return { ok: false, resolvedPath: "", bytes: 0, reason: "missing" };
  try {
    const resolved = await resolveWorkspacePath(root, path);
    const info = await lstat(resolved.path).catch((error: NodeJS.ErrnoException) => error.code === "ENOENT" ? null : Promise.reject(error));
    if (!info?.isFile() || info.isSymbolicLink()) return { ok: false, resolvedPath: "", bytes: 0, reason: "missing" };
    if (info.size <= 0) return { ok: false, resolvedPath: "", bytes: 0, reason: "empty" };
    return { ok: true, resolvedPath: resolved.path, bytes: info.size, reason: "" };
  } catch {
    return { ok: false, resolvedPath: "", bytes: 0, reason: "unreadable" };
  }
}
function hashPath(path: string) {
  return new Promise<string>((resolve, reject) => {
    const hash = createHash("sha256");
    const stream = createReadStream(path);
    stream.on("data", chunk => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
    stream.on("error", reject);
  });
}
async function sourceFiles(root: string, document: ProductionDocument, assetIds: string[], strict: boolean) {
  const files: Array<{ assetId: string; path: string; bytes: number; sha256: string }> = [];
  const blockers: ProductionExportBlocker[] = [];
  for (const assetId of [...new Set(assetIds)]) {
    const asset = document.assets.find(item => item.id === assetId);
    if (!asset) {
      if (strict) blockers.push({ code: "source_asset_missing", message: "导出源素材不存在", targetId: assetId });
      continue;
    }
    const info = await inspectWorkspaceFile(root, asset.path);
    if (!info.ok) {
      if (strict) blockers.push({ code: "source_file_invalid", message: `导出源文件不可读或为空：${asset.path}`, targetId: assetId });
      continue;
    }
    try {
      files.push({ assetId, path: asset.path, bytes: info.bytes, sha256: await hashPath(info.resolvedPath) });
    } catch {
      if (strict) blockers.push({ code: "source_hash_failed", message: `无法计算导出源文件哈希：${asset.path}`, targetId: assetId });
    }
  }
  return { files, blockers };
}
export async function formalQc(document: ProductionDocument, root: string, width: number, height: number, fps: number, options: { requireAudio?: boolean; requireSubtitle?: boolean }) {
  const blockers = validOutputConfig(width, height, fps);
  const warnings: ProductionExportBlocker[] = [];
  const seen = new Set<string>();
  const block = (item: ProductionExportBlocker) => {
    const key = `${item.code}:${item.targetId ?? ""}:${item.message}`;
    if (seen.has(key)) return;
    seen.add(key);
    blockers.push(item);
  };
  const shotContexts = document.episodes.flatMap(episode => episode.scenes.flatMap(scene => scene.shots.map(shot => ({ episode, scene, shot }))));
  const shotById = new Map(shotContexts.map(item => [item.shot.id, item]));
  const takeById = new Map(shotContexts.flatMap(item => item.shot.takes.map(take => [take.id, take])));
  const assetById = new Map(document.assets.map(asset => [asset.id, asset]));
  const fileChecks = new Map<string, ReturnType<typeof inspectWorkspaceFile>>();
  const checkFile = (path: string) => {
    if (!fileChecks.has(path)) fileChecks.set(path, inspectWorkspaceFile(root, path));
    return fileChecks.get(path)!;
  };
  if (!shotContexts.length) block({ code: "no_shots", message: "Production 中没有可导出的镜头" });
  for (const { shot } of shotContexts) {
    const take = shot.selectedTakeId ? shot.takes.find(item => item.id === shot.selectedTakeId) : undefined;
    if (!take) {
      block({ code: "shot_take_missing", message: `镜头${shot.number}尚未选择正式 Take`, targetId: shot.id });
      continue;
    }
    if (resolveGenerationExecutionStatus(take) !== "completed") block({ code: "take_not_completed", message: `镜头${shot.number}的正式 Take 尚未完成`, targetId: take.id });
    const output = take.outputAssetId ? assetById.get(take.outputAssetId) : undefined;
    if (!output || output.type !== "video") {
      block({ code: "take_output_missing", message: `镜头${shot.number}的正式 Take 缺少视频输出`, targetId: take.id });
      continue;
    }
    const info = await checkFile(output.path);
    if (!info.ok) block({ code: "take_output_file_invalid", message: `镜头${shot.number}的正式 Take 输出文件不存在、为空或不可读`, targetId: output.id });
  }
  const hasTimelineAsset = new Set<string>();
  for (const item of document.timeline) {
    if (item.shotId && !shotById.has(item.shotId)) block({ code: "timeline_shot_missing", message: "时间轴引用了不存在的镜头", targetId: item.shotId });
    if (item.takeId && !takeById.has(item.takeId)) block({ code: "timeline_take_missing", message: "时间轴引用了不存在的 Take", targetId: item.takeId });
    if (item.kind === "video" || item.kind === "remotion") {
      if (!item.assetId) {
        block({ code: "timeline_video_asset_missing", message: "视频时间轴片段缺少素材", targetId: item.id });
        continue;
      }
    }
    if (!item.assetId) continue;
    const asset = assetById.get(item.assetId);
    if (!asset) {
      block({ code: "timeline_asset_missing", message: "时间轴引用了不存在的素材", targetId: item.assetId });
      continue;
    }
    const expected = item.kind === "video" || item.kind === "remotion" ? "video" : ["audio", "music", "sfx"].includes(item.kind) ? "audio" : undefined;
    if (expected && asset.type !== expected) {
      block({ code: "timeline_asset_type_invalid", message: `时间轴片段素材类型不匹配：${asset.path}`, targetId: item.id });
      continue;
    }
    const info = await checkFile(asset.path);
    if (!info.ok) block({ code: "timeline_asset_file_invalid", message: `时间轴素材文件不存在、为空或不可读：${asset.path}`, targetId: item.id });
    else hasTimelineAsset.add(item.assetId);
  }
  for (const { shot } of shotContexts) {
    const covered = document.timeline.some(item => (item.kind === "video" || item.kind === "remotion") && item.shotId === shot.id && Boolean(item.assetId) && assetById.get(item.assetId!)?.type === "video");
    if (!covered) block({ code: "shot_timeline_missing", message: `镜头${shot.number}尚未编排到有效视频轨`, targetId: shot.id });
  }
  const videoClips = timelineVideoClips(document);
  if (!videoClips.length) block({ code: "no_video_clips", message: "正式导出没有可用的时间轴视频片段" });
  if (videoClips.some(item => !Number.isFinite(item.duration) || item.duration <= 0)) block({ code: "invalid_video_duration", message: "时间轴存在无效视频时长" });
  const hasAudio = document.timeline.some(item => ["audio", "music", "sfx"].includes(item.kind) && Boolean(item.assetId) && assetById.get(item.assetId!)?.type === "audio" && hasTimelineAsset.has(item.assetId!));
  if (options.requireAudio && !hasAudio) block({ code: "audio_track_missing", message: "正式导出要求至少一条有效音频轨" });
  const hasSubtitle = document.timeline.some(item => item.kind === "subtitle" && Boolean(item.text?.trim()));
  if (options.requireSubtitle && !hasSubtitle) block({ code: "subtitle_track_missing", message: "正式导出要求至少一条有效字幕轨" });
  const sourceIds = [
    ...videoClips.map(item => item.asset.id),
    ...document.timeline.filter(item => ["audio", "music", "sfx"].includes(item.kind) && item.assetId).map(item => item.assetId!),
    ...shotContexts.map(item => selectedTake(document, item.shot.id)?.outputAssetId).filter((id): id is string => Boolean(id)),
  ];
  const sourceCheck = await sourceFiles(root, document, sourceIds, true);
  for (const item of sourceCheck.blockers) block(item);
  const checkedAt = Date.now();
  return { ready: blockers.length === 0, mode: "formal" as const, checkedRevision: document.revision, checkedAt, blockers, warnings } satisfies ProductionExportQc;
}

export async function exportProduction(cwd: string, outputPath: string, options: { mode?: ProductionExportMode; width?: number; height?: number; fps?: number; requireAudio?: boolean; requireSubtitle?: boolean; signal?: AbortSignal; registerAsset?: boolean } = {}) {
  const root = await realpath(cwd);
  const document = await loadProduction(root);
  const mode = options.mode ?? "draft";
  const width = options.width ?? document.output.width;
  const height = options.height ?? document.output.height;
  const fps = options.fps ?? document.output.fps;
  const timelineClips = timelineVideoClips(document);
  const fallbackClips = timelineClips.length ? timelineClips : selectedClips(document);
  if (mode === "draft") {
    even(width, "宽度");
    even(height, "高度");
    if (!Number.isFinite(fps) || fps < 1 || fps > 120) throw Object.assign(new Error("帧率无效"), { status: 400 });
  }
  const qc = mode === "formal"
    ? await formalQc(document, root, width, height, fps, options)
    : { ready: true, mode: "draft" as const, checkedRevision: document.revision, checkedAt: Date.now(), blockers: [], warnings: [] } satisfies ProductionExportQc;
  if (mode === "formal" && !qc.ready) throw new ProductionExportQcError(qc);
  if (!/\.(?:mp4|mov)$/i.test(outputPath)) throw Object.assign(new Error("成片输出必须为 MP4 或 MOV 路径"), { status: 400 });
  const output = await resolveWorkspacePath(root, outputPath, true);
  const existing = await stat(output.path).catch((cause: NodeJS.ErrnoException) => cause.code === "ENOENT" ? null : Promise.reject(cause));
  if (existing) throw Object.assign(new Error("输出文件已存在，请更换文件名，避免覆盖已有成片"), { status: 409 });
  const clips = mode === "formal" ? timelineClips : fallbackClips;
  if (!clips.length) throw Object.assign(new Error("时间轴没有视频片段，无法导出成片"), { status: 409 });
  await mkdir(dirname(output.path), { recursive: true });
  const clipPaths = await Promise.all(clips.map(item => resolveWorkspacePath(root, item.asset.path)));
  const timelineAudios = document.timeline.filter(item => item.kind === "audio" || item.kind === "music" || item.kind === "sfx").flatMap(item => {
    const asset = item.assetId ? document.assets.find(entry => entry.id === item.assetId) : undefined;
    return asset?.type === "audio" ? [{ item, asset }] : [];
  });
  const audioPaths = await Promise.all(timelineAudios.map(item => resolveWorkspacePath(root, item.asset.path)));
  const totalDuration = clips.reduce((sum, item) => sum + item.duration, 0);
  const calls: { method: string; args: unknown[] }[] = [];
  let inputIndex = 0;
  const clipIndexes = clipPaths.map(clip => { calls.push({ method: "input", args: [clip.path] }); return inputIndex++; });
  const audioIndexes = audioPaths.map(audio => { calls.push({ method: "input", args: [audio.path] }); return inputIndex++; });
  const filters = clipIndexes.map((index, position) => {
    const clip = clips[position]!;
    const fade = clip.transition === "cut" ? "" : `,fade=t=in:st=0:d=0.2,fade=t=out:st=${Math.max(0, clip.duration - 0.2)}:d=0.2`;
    return `[${index}:v]scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black,fps=${fps},setsar=1,tpad=stop_mode=clone:stop_duration=${clip.duration},trim=duration=${clip.duration},setpts=PTS-STARTPTS${fade}[v${position}]`;
  });
  const videoLabels = clipIndexes.map((_index, position) => `[v${position}]`).join("");
  filters.push(`${videoLabels}concat=n=${clipIndexes.length}:v=1:a=0[basev]`);
  const audioLabels: string[] = [];
  filters.push(`anullsrc=channel_layout=stereo:sample_rate=48000,atrim=duration=${totalDuration},asetpts=PTS-STARTPTS[basea]`);
  audioLabels.push("[basea]");
  for (const [index, entry] of timelineAudios.entries()) {
    const delay = Math.max(0, Math.round(entry.item.start * 1000));
    filters.push(`[${audioIndexes[index]}:a]aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo,volume=${entry.item.volume},adelay=${delay}|${delay},atrim=duration=${entry.item.duration},asetpts=PTS-STARTPTS[ta${index}]`);
    audioLabels.push(`[ta${index}]`);
  }
  filters.push(`${audioLabels.join("")}amix=inputs=${audioLabels.length}:duration=first:dropout_transition=0[outa]`);
  calls.push({ method: "complexFilter", args: [filters.join(";")] });
  calls.push({ method: "videoCodec", args: ["libx264"] });
  calls.push({ method: "audioCodec", args: ["aac"] });
  calls.push({ method: "outputOptions", args: ["-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-map", "[basev]", "-map", "[outa]", "-shortest"] });
  calls.push({ method: "output", args: [output.path] });
  const paths = await prepareWorkspaceFfmpeg(options.signal);
  let failure: Error | undefined;
  await executeWorkspaceFfmpeg(root, {
    directory: root, requestId: crypto.randomUUID(), options: { cwd: root }, calls, operation: { method: "run", args: [] },
  }, event => { if (event.event === "error") failure = event.args[0] as Error; }, options.signal, paths);
  if (failure) throw failure;
  const info = await stat(output.path).catch(() => null);
  if (!info?.isFile() || info.size <= 0) throw new Error("FFmpeg 已结束，但没有找到输出成片");
  const relativeOutput = relative(root, output.path).replaceAll("\\", "/");
  const outputHash = await hashPath(output.path);
  const timelineSnapshotHash = timelineHash(document);
  const selectedTakes = document.episodes.flatMap(episode => episode.scenes).flatMap(scene => scene.shots).map(shot => {
    const take = shot.selectedTakeId ? shot.takes.find(item => item.id === shot.selectedTakeId) : undefined;
    return take ? { shotId: shot.id, takeId: take.id, assetId: take.outputAssetId ?? null } : undefined;
  }).filter((item): item is { shotId: string; takeId: string; assetId: string | null } => Boolean(item));
  const selectionSnapshotHash = selectionHash(document);
  const sourceAssetIds = [
    ...clips.map(item => item.asset.id),
    ...timelineAudios.map(item => item.asset.id),
    ...selectedTakes.flatMap(item => item.assetId ? [item.assetId] : []),
  ];
  const source = await sourceFiles(root, document, sourceAssetIds, mode === "formal");
  if (mode === "formal" && source.blockers.length) throw new ProductionExportQcError({ ...qc, ready: false, blockers: [...qc.blockers, ...source.blockers] });
  const latest = await loadProduction(root);
  if (mode === "formal" && latest.revision !== document.revision) {
    const blocker = { code: "production_revision_changed", message: "导出期间 Production 已更新，结果未登记为正式导出，请重新导出", targetId: "production" };
    throw new ProductionExportQcError({ ...qc, ready: false, blockers: [...qc.blockers, blocker] });
  }
  const registerAsset = options.registerAsset !== false;
  let assetId: string | null = null;
  let registeredProductionRevision: number | null = null;
  if (registerAsset) {
    assetId = crypto.randomUUID();
    const metadata = {
      exportMode: mode,
      productionRevision: document.revision,
      timelineSnapshotHash,
      selectionSnapshotHash,
      outputHash,
      width,
      height,
      fps,
      duration: totalDuration,
      sourceShotIds: clips.flatMap(item => item.shotId ? [item.shotId] : []),
      sourceTakeIds: selectedTakes.map(item => item.takeId),
      sourceAssetIds,
      sourceTimelineItemIds: clips.flatMap(item => item.timelineItemId ? [item.timelineItemId] : []),
      sourceFiles: source.files,
      selectedTakes,
      qc,
    };
    const saved = await mutateProduction(root, latest.revision, "timeline:export", latestDocument => {
      latestDocument.assets.push({
        id: assetId!, type: "video", path: relativeOutput, mimeType: extname(output.path).toLowerCase() === ".mov" ? "video/quicktime" : "video/mp4",
        name: output.path.split(/[\\/]/).at(-1), confirmed: false, version: 1, createdAt: Date.now(), metadata,
      });
    });
    registeredProductionRevision = saved.revision;
  }
  return {
    outputPath: relativeOutput, assetId, bytes: info.size, duration: totalDuration, width, height, fps, mode,
    productionRevision: document.revision, registeredProductionRevision, timelineSnapshotHash, selectionSnapshotHash, outputHash,
    clips: clips.map(item => ({ shotId: item.shotId, takeId: item.takeId, assetId: item.asset.id })),
    audioItems: timelineAudios.map(item => item.item.id), sourceFiles: source.files, qc,
  };
}
