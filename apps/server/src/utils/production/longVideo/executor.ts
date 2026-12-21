import { createHash, randomUUID } from "node:crypto";
import { basename, dirname } from "node:path";
import { mkdir } from "@solodrama/file";
import type { AuthIdentity } from "@solodrama/multi-tenant-auth";
import type { MediaTaskBudgetQuote } from "@/utils/media/budget";
import type { ProductionAsset, ProductionDocument, ProductionEpisodeVideoJob, ProductionShot, ShotTake } from "@solodrama/production";
import conf from "@/utils/conf";
import { runExclusiveLocalGpu } from "@/utils/gpuLease";
import { resolveTelaQualityProfile, sizeArgument, type TelaQuality } from "@/utils/tela";
import { startTelaServeSession, type TelaServeRenderRequest, type TelaServeSession, type TelaServeWindowOptions } from "@/utils/tela/serve";
import { resolveWorkspacePath, writeWorkspaceFile } from "@/utils/workspace/files";
import { loadProduction, mutateProduction } from "../store";
import { longVideoBudgetOperationId, quoteLongVideoSegment, releaseLongVideoSegment, reserveLongVideoSegment, settleLongVideoSegment } from "./budget";
import { buildLongVideoPlan } from "./planner";
import { concatLongVideoSegments, extractContinuityAnchor, probeLongVideoMedia } from "./stitch";
import type { LongVideoGroup, LongVideoPlan, LongVideoQuality, LongVideoRetryInput, LongVideoSegment, LongVideoStartInput } from "./types";

const activeJobs = new Map<string, AbortController>();
const fps = 24;

function invalid(message: string, status = 409): never {
  throw Object.assign(new Error(message), { status });
}

function telaProviderConfig() {
  const settings = conf.get("settings", {}) as Record<string, unknown>;
  const configs = settings.mediaProviderConfigs;
  if (!configs || typeof configs !== "object" || Array.isArray(configs)) return {};
  const config = (configs as Record<string, unknown>).solodramaTela;
  return config && typeof config === "object" && !Array.isArray(config) ? config as Record<string, unknown> : {};
}

function locateEpisodeShot(document: ProductionDocument, shotId: string) {
  for (const episode of document.episodes) {
    for (const scene of episode.scenes) {
      const shot = scene.shots.find(item => item.id === shotId);
      if (shot) return { episode, scene, shot };
    }
  }
  return undefined;
}

function isPlanSnapshot(value: unknown): value is LongVideoPlan {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const plan = value as Partial<LongVideoPlan>;
  return plan.version === 1 && typeof plan.episodeId === "string" && Array.isArray(plan.segments) && Array.isArray(plan.groups);
}

function planForJob(cwd: string, document: ProductionDocument, job: ProductionEpisodeVideoJob): Promise<LongVideoPlan> {
  if (isPlanSnapshot(job.planSnapshot)) return Promise.resolve(job.planSnapshot);
  return buildLongVideoPlan(cwd, document, {
    episodeId: job.episodeId,
    mode: "longVideo",
    providerId: job.providerId,
    modelId: job.modelId,
    ...(job.resolution ? { resolution: job.resolution } : {}),
    ...(job.quality ? { quality: job.quality } : {}),
    contextFrames: job.contextFrames as 5 | 22 | 39 | 56,
    ...(job.targetDurationSeconds ? { targetDurationSeconds: job.targetDurationSeconds } : {}),
  });
}

async function updateJob(cwd: string, jobId: string, update: (job: ProductionEpisodeVideoJob, document: ProductionDocument) => void) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const document = await loadProduction(cwd);
    const job = document.episodeVideoJobs.find(item => item.id === jobId);
    if (!job) invalid("整集长视频任务不存在", 404);
    try {
      return await mutateProduction(cwd, document.revision, "longVideo:update", latest => {
        const target = latest.episodeVideoJobs.find(item => item.id === jobId);
        if (!target) invalid("整集长视频任务不存在", 404);
        update(target, latest);
        target.updatedAt = Date.now();
      });
    } catch (error) {
      if ((error as { status?: number }).status !== 409 || attempt === 3) throw error;
    }
  }
  invalid("整集长视频任务状态更新失败", 409);
}

async function loadLatestMutation(cwd: string, action: string, mutate: (document: ProductionDocument) => void) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const document = await loadProduction(cwd);
    try {
      return await mutateProduction(cwd, document.revision, action, mutate);
    } catch (error) {
      if ((error as { status?: number }).status !== 409 || attempt === 3) throw error;
    }
  }
  invalid("制作数据已更新，长视频任务写入失败", 409);
}

function ensureImageAsset(document: ProductionDocument, relativePath: string, metadata: Record<string, unknown>) {
  let asset = document.assets.find(item => item.path === relativePath && item.type === "image");
  if (!asset) {
    asset = {
      id: randomUUID(),
      type: "image",
      path: relativePath,
      mimeType: "image/png",
      name: basename(relativePath),
      version: 1,
      confirmed: false,
      metadata: metadata as ProductionAsset["metadata"],
      createdAt: Date.now(),
    } satisfies ProductionAsset;
    document.assets.push(asset);
  } else if (metadata && typeof metadata === "object") {
    asset.metadata = { ...(asset.metadata ?? {}), ...(metadata as NonNullable<ProductionAsset["metadata"]>) };
  }
  return asset;
}

function ensureVideoAsset(document: ProductionDocument, relativePath: string, sourceTaskId: string, metadata: Record<string, unknown>) {
  let asset = document.assets.find(item => item.path === relativePath && item.type === "video");
  if (!asset) {
    asset = {
      id: randomUUID(),
      type: "video",
      path: relativePath,
      mimeType: "video/mp4",
      name: basename(relativePath),
      sourceTaskId,
      version: 1,
      confirmed: false,
      metadata: metadata as ProductionAsset["metadata"],
      createdAt: Date.now(),
    } satisfies ProductionAsset;
    document.assets.push(asset);
  } else {
    asset.metadata = { ...(asset.metadata ?? {}), ...(metadata as NonNullable<ProductionAsset["metadata"]>) };
    asset.sourceTaskId = sourceTaskId;
  }
  return asset;
}

function resolveReferences(document: ProductionDocument, referenceIds: string[]) {
  return referenceIds.flatMap(id => {
    const asset = document.assets.find(item => item.id === id);
    return asset ? [asset] : [];
  });
}

function segmentOutputRelative(job: ProductionEpisodeVideoJob, plan: LongVideoPlan, segment: LongVideoSegment) {
  return `assets/production/longVideo/${job.id}/EP${String(plan.episodeNumber).padStart(3, "0")}_镜${String(segment.number).padStart(2, "0")}_片段.mp4`;
}

function windowOptions(segment: LongVideoSegment, group: LongVideoGroup | undefined, quality: LongVideoQuality): TelaServeWindowOptions | undefined {
  if (segment.plannedFrames < 209 && group?.mode !== "window") return undefined;
  return {
    frames: 124,
    overlap: 22,
    blend: quality === "turbo4" ? "pin" : "warmup:4:5",
    rope: "local",
  };
}

async function createRenderSessions(signal: AbortSignal) {
  const sessions = new Map<TelaQuality, TelaServeSession>();
  return {
    async get(quality: TelaQuality) {
      const existing = sessions.get(quality);
      if (existing) return existing;
      const created = await startTelaServeSession(telaProviderConfig(), quality, { signal });
      sessions.set(quality, created);
      return created;
    },
    async close() {
      await Promise.all([...sessions.values()].map(session => session.close().catch(error => console.warn("Tela 长视频服务关闭失败", error))));
      sessions.clear();
    },
  };
}

export async function runLongVideoJob(cwd: string, jobId: string, owner?: AuthIdentity | null, controller = new AbortController()) {
  if (activeJobs.has(jobId)) return;
  activeJobs.set(jobId, controller);
  let sessionSet: Awaited<ReturnType<typeof createRenderSessions>> | undefined;
  let activeBudget: { operationId: string; quote: MediaTaskBudgetQuote } | undefined;
  let renderStarted = false;
  let renderCompleted = false;
  try {
    await runExclusiveLocalGpu(async () => {
      await updateJob(cwd, jobId, job => {
        job.status = "running";
        job.startedAt ??= Date.now();
        job.completedAt = undefined;
        job.error = undefined;
      });
      const initialDocument = await loadProduction(cwd);
      const initialJob = initialDocument.episodeVideoJobs.find(item => item.id === jobId) ?? invalid("整集长视频任务不存在", 404);
      const plan = await planForJob(cwd, initialDocument, initialJob);
      sessionSet = await createRenderSessions(controller.signal);

      for (const segment of plan.segments) {
        controller.signal.throwIfAborted();
        let document = await loadProduction(cwd);
        let job = document.episodeVideoJobs.find(item => item.id === jobId) ?? invalid("整集长视频任务不存在", 404);
        if (job.status === "cancelled") return;
        const state = job.segments.find(item => item.index === segment.index) ?? job.segments[segment.index];
        if (!state) invalid(`长视频分段 ${segment.index} 不存在`, 404);
        if (state.status === "completed" && state.assetId && document.assets.some(asset => asset.id === state.assetId)) continue;
        const segmentStartedAt = state.startedAt ?? Date.now();

        const quality = (state.quality ?? job.quality ?? plan.quality) as LongVideoQuality;
        const shotTarget = locateEpisodeShot(document, segment.shotId) ?? invalid(`镜头${segment.number}不存在`, 404);
        await updateJob(cwd, jobId, current => {
          current.status = "running";
          current.currentIndex = segment.index;
          const state = current.segments[segment.index];
          if (!state) return;
          state.status = "running";
          state.startedAt = segmentStartedAt;
          state.completedAt = undefined;
          state.error = undefined;
          state.quality = quality;
        });

        const referenceAssets = resolveReferences(document, segment.referenceIds);
        if (referenceAssets.length !== segment.referenceIds.length) invalid(`镜头${segment.number}的参考素材缺失，请检查资产记录`, 409);
        const references = await Promise.all(referenceAssets.map(async asset => ({
          path: (await resolveWorkspacePath(cwd, asset.path)).path,
        })));
        if (references.length > 9) invalid(`镜头${segment.number}参考图超过 9 张`, 409);

        let anchor: Awaited<ReturnType<typeof extractContinuityAnchor>> | undefined;
        let firstFramePath: string | undefined;
        let firstFrameAssetId: string | undefined = segment.firstFrameId;
        if (segment.transition === "continue") {
          const previousPlan = plan.segments[segment.index - 1] ?? invalid(`镜头${segment.number}缺少上一段，无法连续衔接`, 409);
          const previousState = job.segments[segment.index - 1] ?? invalid("上一分段状态不存在", 409);
          if (!previousState.assetId) invalid(`上一段镜头${previousPlan.number}尚未完成，无法衔接`, 409);
          const previousAsset = document.assets.find(item => item.id === previousState.assetId) ?? invalid("上一段视频素材不存在", 409);
          anchor = await extractContinuityAnchor(cwd, job.id, segment.index, previousAsset.path, segment.contextFrames ?? job.contextFrames ?? 22);
          if (references.length >= 9) invalid(`镜头${segment.number}已使用 9 张参考图，无法附加连续段尾帧上下文`, 409);
          references.push({ path: anchor.contextPath });
          firstFramePath = anchor.lastPath;
          firstFrameAssetId = undefined;
        } else if (segment.firstFrameId) {
          const firstFrameAsset = document.assets.find(item => item.id === segment.firstFrameId);
          if (!firstFrameAsset) invalid(`镜头${segment.number}的首帧素材不存在`, 409);
          firstFramePath = (await resolveWorkspacePath(cwd, firstFrameAsset.path)).path;
        }

        const group = plan.groups.find(item => item.segmentIndexes.includes(segment.index));
        const windows = windowOptions(segment, group, quality);
        const prompt = [
          plan.masterPrompt,
          segment.prompt,
          anchor ? `<Picture ${references.length}>: previous shot tail contact sheet for motion, spatial and lighting continuity only.` : "",
        ].filter(Boolean).join("\n\n");
        const session = await sessionSet.get(quality);
        const request: TelaServeRenderRequest = {
          prompt,
          frames: segment.plannedFrames,
          size: sizeArgument(plan.resolution, plan.aspectRatio),
          seed: plan.seed + segment.index,
          references,
          ...(firstFramePath ? { firstFrame: firstFramePath } : {}),
          audio: plan.audioMode === "none" ? "none" : "generate",
          ...(windows ? { windows } : {}),
          signal: controller.signal,
        };
        const quote = await quoteLongVideoSegment(cwd, job, segment, owner, controller.signal);
        const operationId = longVideoBudgetOperationId(job.id, segment.index, segmentStartedAt);
        await reserveLongVideoSegment(cwd, job, segment, operationId, quote, owner);
        activeBudget = { operationId, quote };
        renderStarted = false;
        renderCompleted = false;
        controller.signal.throwIfAborted();
        renderStarted = true;
        const render = await session.render(request);
        renderCompleted = true;
        if (activeBudget) {
          const completedBudget = activeBudget;
          activeBudget = undefined;
          if (!await settleLongVideoSegment(cwd, completedBudget.operationId, completedBudget.quote, owner)) {
            console.warn(`长视频分段预算结算未完成，保留预占待核对：${completedBudget.operationId}`);
          }
        }
        const relativePath = segmentOutputRelative(job, plan, segment);
        const output = await resolveWorkspacePath(cwd, relativePath, true);
        await mkdir(dirname(output.path), { recursive: true });
        await writeWorkspaceFile(output.path, render.bytes);
        const media = await probeLongVideoMedia(cwd, output.path);
        const hash = createHash("sha256").update(render.bytes).digest("hex");
        const sourceTaskId = `longvideo:${job.id.slice(0, 8)}:${segment.index}:${Date.now().toString(36)}`;

        const saved = await loadLatestMutation(cwd, "longVideo:segment", latest => {
          const currentJob = latest.episodeVideoJobs.find(item => item.id === jobId) ?? invalid("整集长视频任务不存在", 404);
          const currentState = currentJob.segments[segment.index] ?? invalid("长视频分段不存在", 404);
          const currentShot = locateEpisodeShot(latest, segment.shotId)?.shot ?? invalid(`镜头${segment.number}不存在`, 404);
          const previousState = segment.index > 0 ? currentJob.segments[segment.index - 1] : undefined;
          const previousPlan = segment.index > 0 ? plan.segments[segment.index - 1] : undefined;
          const now = Date.now();
          const contextAssets = anchor ? [
            ensureImageAsset(latest, anchor.contextRelative, { longVideoJobId: job.id, segmentIndex: segment.index, role: "continuityContext", contextFrames: segment.contextFrames ?? job.contextFrames ?? 22 }),
            ensureImageAsset(latest, anchor.lastRelative, { longVideoJobId: job.id, segmentIndex: segment.index, role: "continuityLastFrame" }),
          ] : [];
          if (anchor) firstFrameAssetId = contextAssets[1]?.id;
          const asset = ensureVideoAsset(latest, relativePath, sourceTaskId, {
            longVideoJobId: job.id,
            planHash: plan.planHash,
            quality,
            plannedFrames: segment.plannedFrames,
            durationSeconds: media.duration,
            fps: media.fps,
            width: media.width,
            height: media.height,
            hasAudio: media.hasAudio,
            sourceHash: hash,
            transition: segment.transition,
            groupId: segment.groupId,
            windowMode: windows ?? null,
          });
          const referenceAssetIds = [...referenceAssets.map(item => item.id), ...(contextAssets[0] ? [contextAssets[0].id] : [])];
          const seamMode = segment.transition === "continue" ? (windows ? "window" : "segmentGuide") : windows ? "window" : "none";
          const takeNumber = currentShot.takes.reduce((max, take) => Math.max(max, take.number), 0) + 1;
          const take: ShotTake = {
            id: randomUUID(),
            shotId: currentShot.id,
            number: takeNumber,
            status: "confirmed",
            selected: true,
            taskId: sourceTaskId,
            workflowId: currentJob.workflowId,
            providerId: currentJob.providerId,
            instanceId: currentJob.instanceId,
            modelId: currentJob.modelId,
            prompt,
            negativePrompt: "",
            referenceAssetIds,
            ...(firstFrameAssetId ? { firstFrameAssetId } : {}),
            seam: {
              mode: seamMode,
              ...(segment.transition === "continue" && previousState?.shotId ? { sourceShotId: previousState.shotId, sourceTakeId: previousState.takeId, sourceAssetId: previousState.assetId } : {}),
              contextAssetIds: contextAssets.map(item => item.id),
              ...(segment.transition === "continue" ? { contextFrames: segment.contextFrames ?? currentJob.contextFrames ?? 22, prefixTrimFrames: 0 } : {}),
            },
            seed: plan.seed + segment.index,
            parameters: {
              longVideoJobId: job.id,
              planHash: plan.planHash,
              quality,
              segmentIndex: segment.index,
              groupId: segment.groupId,
              plannedFrames: segment.plannedFrames,
              durationSeconds: segment.plannedFrames / fps,
              transition: segment.transition,
              contextFrames: segment.contextFrames ?? (segment.transition === "continue" ? currentJob.contextFrames : null),
              windowMode: windows ?? null,
              renderJobId: render.jobId,
              renderSeconds: render.elapsedSeconds,
              previousShotId: previousPlan?.shotId ?? null,
            },
            outputAssetId: asset.id,
            createdAt: now,
            updatedAt: now,
            startedAt: state.startedAt ?? now,
            completedAt: now,
            durationMs: Math.max(0, now - (state.startedAt ?? now)),
          };
          // ACT: 长视频旧执行器保持兼容；自动采用只用于历史工作流，不触发正式交付审批。
          for (const item of currentShot.takes) item.selected = false;
          currentShot.takes.push(take);
          currentShot.selectedTakeId = take.id;
          currentState.status = "completed";
          currentState.taskId = sourceTaskId;
          currentState.takeId = take.id;
          currentState.assetId = asset.id;
          currentState.outputHash = hash;
          currentState.promptSnapshot = prompt;
          currentState.resolvedReferenceAssetIds = referenceAssetIds;
          currentState.firstFrameAssetId = firstFrameAssetId;
          currentState.continuityContextAssetId = contextAssets[0]?.id;
          currentState.continuityLastFrameAssetId = contextAssets[1]?.id;
          currentState.contextFrames = segment.contextFrames;
          currentState.plannedFrames = segment.plannedFrames;
          currentState.quality = quality;
          currentState.transition = segment.transition;
          currentState.groupId = segment.groupId;
          currentState.error = undefined;
          currentState.completedAt = now;
          currentJob.currentIndex = segment.index;
          currentJob.error = undefined;
        });
        document = saved;
        job = saved.episodeVideoJobs.find(item => item.id === jobId)!;
      }

      const finalDocument = await loadProduction(cwd);
      const finalJob = finalDocument.episodeVideoJobs.find(item => item.id === jobId) ?? invalid("整集长视频任务不存在", 404);
      const clips = plan.segments.map(segment => {
        const state = finalJob.segments[segment.index] ?? invalid(`分段 ${segment.index} 状态缺失`, 409);
        if (state.status !== "completed" || !state.assetId) invalid(`镜头${segment.number}尚未完成，无法整集拼接`, 409);
        const asset = finalDocument.assets.find(item => item.id === state.assetId) ?? invalid(`镜头${segment.number}输出资产不存在`, 409);
        return { relativePath: asset.path, plannedFrames: segment.plannedFrames };
      });
      const output = await concatLongVideoSegments(cwd, finalDocument, plan.episodeId, jobId, clips);
      await updateJob(cwd, jobId, (current, document) => {
        const now = Date.now();
        let asset = document.assets.find(item => item.path === output.outputRelative && item.type === "video");
        if (!asset) {
          asset = {
            id: randomUUID(),
            type: "video",
            path: output.outputRelative,
            mimeType: "video/mp4",
            name: `EP${String(plan.episodeNumber).padStart(3, "0")}_成片.mp4`,
            sourceTaskId: `longvideo-episode:${jobId.slice(0, 8)}`,
            version: 1,
            confirmed: false,
            metadata: {
              episodeVideoJobId: jobId,
              planHash: plan.planHash,
              quality: current.quality ?? plan.quality,
              sourceHash: output.hash,
              durationSeconds: output.duration,
              plannedDurationSeconds: output.plannedDuration,
              width: output.width,
              height: output.height,
              fps: output.fps,
              groupIds: plan.groups.map(group => group.id),
              segmentAssetIds: current.segments.flatMap(segment => segment.assetId ?? []),
              masterReferenceAssetIds: plan.masterReferences.map(item => item.assetId),
            },
            createdAt: now,
          } satisfies ProductionAsset;
          document.assets.push(asset);
        } else {
          asset.metadata = {
            ...(asset.metadata ?? {}),
            episodeVideoJobId: jobId,
            planHash: plan.planHash,
            sourceHash: output.hash,
            durationSeconds: output.duration,
            plannedDurationSeconds: output.plannedDuration,
            width: output.width,
            height: output.height,
            fps: output.fps,
          };
        }
        current.outputAssetId = asset.id;
        current.status = "completed";
        current.currentIndex = current.segments.length;
        current.completedAt = now;
        current.error = undefined;
        current.updatedAt = now;
      });
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (activeBudget && !renderCompleted) {
      await releaseLongVideoSegment(cwd, activeBudget.operationId, activeBudget.quote, !renderStarted,
        controller.signal.aborted ? "任务已取消，长视频分段未完成" : "长视频分段渲染失败，费用待核对", owner);
      activeBudget = undefined;
    }
    if (controller.signal.aborted) {
      await updateJob(cwd, jobId, job => {
        if (job.status === "cancelled") return;
        const running = job.segments.find(segment => segment.status === "running");
        if (running) {
          running.status = "cancelled";
          running.error = "任务已取消";
          running.completedAt = Date.now();
        }
        job.status = "cancelled";
        job.error = "任务已取消";
        job.completedAt = Date.now();
      }).catch(() => undefined);
    } else {
      await updateJob(cwd, jobId, job => {
        const running = job.segments.find(segment => segment.status === "running");
        if (running) {
          running.status = "failed";
          running.error = message;
          running.completedAt = Date.now();
        }
        job.status = "failed";
        job.error = message;
        job.completedAt = Date.now();
      }).catch(() => undefined);
      console.warn(`长视频任务失败（${jobId}，owner=${owner?.id ?? "local"}）：${message}`);
    }
  } finally {
    await sessionSet?.close();
    activeJobs.delete(jobId);
  }
}

export async function startLongVideoEpisode(cwd: string, expectedRevision: number, input: LongVideoStartInput, owner?: AuthIdentity | null) {
  const document = await loadProduction(cwd);
  if (document.revision !== expectedRevision) invalid("制作数据已更新，请重新加载后生成", 409);
  if (input.providerId !== "solodramaTela") invalid("统一长视频执行器当前使用 Tela 工作流（solodramaTela）", 409);
  if (document.episodeVideoJobs.some(job => job.episodeId === input.episodeId && ["queued", "running"].includes(job.status))) {
    invalid("当前分集已有运行中的整集任务", 409);
  }
  const plan = await buildLongVideoPlan(cwd, document, input);
  const quality = input.quality ?? plan.quality;
  await resolveTelaQualityProfile(telaProviderConfig(), quality);
  const now = Date.now();
  const job: ProductionEpisodeVideoJob = {
    id: randomUUID(),
    episodeId: input.episodeId,
    ...(input.sheetId ? { sheetId: input.sheetId } : {}),
    mode: "longVideo",
    status: "queued",
    providerId: input.providerId,
    modelId: input.modelId,
    ...(input.resolution ? { resolution: input.resolution } : {}),
    contextFrames: input.contextFrames ?? 22,
    quality,
    planHash: plan.planHash,
    planSnapshot: JSON.parse(JSON.stringify(plan)) as ProductionEpisodeVideoJob["planSnapshot"],
    masterReferenceAssetIds: plan.masterReferences.map(item => item.assetId),
    targetDurationSeconds: plan.targetDurationSeconds,
    groups: plan.groups,
    currentIndex: 0,
    totalSegments: plan.segments.length,
    segments: plan.segments.map(segment => ({
      shotId: segment.shotId,
      index: segment.index,
      status: "queued" as const,
      groupId: segment.groupId,
      transition: segment.transition,
      contextFrames: segment.contextFrames,
      plannedFrames: segment.plannedFrames,
      promptSnapshot: segment.prompt,
      resolvedReferenceAssetIds: segment.referenceIds,
      quality,
    })),
    createdAt: now,
    updatedAt: now,
  };
  const saved = await mutateProduction(cwd, expectedRevision, "longVideo:start", latest => {
    latest.episodeVideoJobs.push(job);
  });
  const controller = new AbortController();
  void runLongVideoJob(cwd, job.id, owner, controller);
  return { document: saved, job: saved.episodeVideoJobs.find(item => item.id === job.id) ?? job };
}

export async function resumeLongVideoJobIfNeeded(cwd: string, jobId: string, owner?: AuthIdentity | null) {
  const document = await loadProduction(cwd);
  const job = document.episodeVideoJobs.find(item => item.id === jobId);
  if (!job || job.mode !== "longVideo" || !["queued", "running"].includes(job.status) || activeJobs.has(job.id)) return;
  void runLongVideoJob(cwd, job.id, owner);
}

export async function retryLongVideoEpisode(cwd: string, expectedRevision: number, input: LongVideoRetryInput, owner?: AuthIdentity | null) {
  const document = await loadProduction(cwd);
  if (document.revision !== expectedRevision) invalid("制作数据已更新，请重新加载后重试", 409);
  const job = document.episodeVideoJobs.find(item => item.id === input.jobId);
  if (!job || job.mode !== "longVideo") invalid("整集长视频任务不存在", 404);
  if (["queued", "running"].includes(job.status)) invalid("长视频任务正在运行，请等待完成或先取消", 409);
  const indexes = input.segmentIndexes?.length
    ? [...new Set(input.segmentIndexes)].sort((left, right) => left - right)
    : job.segments.filter(segment => segment.status !== "completed").flatMap(segment => [segment.index]);
  if (!indexes.length) invalid("没有需要重试的分段", 409);
  if (indexes.some(index => !job.segments.some(segment => segment.index === index))) invalid("重试分段序号无效", 400);
  const quality = input.quality ?? job.quality ?? "quality8";
  await resolveTelaQualityProfile(telaProviderConfig(), quality);
  const saved = await mutateProduction(cwd, expectedRevision, "longVideo:retry", latest => {
    const target = latest.episodeVideoJobs.find(item => item.id === input.jobId);
    if (!target) invalid("整集长视频任务不存在", 404);
    for (const index of indexes) {
      const segment = target.segments.find(item => item.index === index);
      if (!segment) continue;
      segment.status = "queued";
      segment.error = undefined;
      delete segment.startedAt;
      segment.completedAt = undefined;
      segment.quality = quality;
    }
    target.quality = quality;
    target.selectedSegmentIndexes = indexes;
    target.status = "queued";
    target.error = undefined;
    target.completedAt = undefined;
    target.currentIndex = indexes[0] ?? 0;
  });
  const controller = new AbortController();
  void runLongVideoJob(cwd, input.jobId, owner, controller);
  return { document: saved, job: saved.episodeVideoJobs.find(item => item.id === input.jobId) ?? job };
}

export async function cancelLongVideoEpisode(cwd: string, expectedRevision: number, jobId: string, _owner?: AuthIdentity | null) {
  const controller = activeJobs.get(jobId);
  controller?.abort();
  const saved = await mutateProduction(cwd, expectedRevision, "longVideo:cancel", document => {
    const job = document.episodeVideoJobs.find(item => item.id === jobId);
    if (!job || job.mode !== "longVideo") invalid("整集长视频任务不存在", 404);
    if (!["queued", "running"].includes(job.status)) return;
    job.status = "cancelled";
    job.error = "任务已取消";
    job.completedAt = Date.now();
    for (const segment of job.segments) {
      if (segment.status === "running") {
        segment.status = "cancelled";
        segment.error = "任务已取消";
        segment.completedAt = Date.now();
      }
    }
  });
  return { document: saved, job: saved.episodeVideoJobs.find(item => item.id === jobId) ?? null };
}
