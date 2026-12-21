import { createHash, randomUUID } from "node:crypto";
import { dirname } from "node:path";
import { mkdir, readFile } from "@solodrama/file";
import type { AuthIdentity } from "@solodrama/multi-tenant-auth";
import type { MediaTaskBudgetQuote } from "@/utils/media/budget";
import conf from "@/utils/conf";
import { runExclusiveLocalGpu } from "@/utils/gpuLease";
import { allocateLongVideoFrames, buildLongVideoGroups } from "@/utils/production/longVideo/planner";
import { concatLongVideoClips, extractContinuityAnchor } from "@/utils/production/longVideo/stitch";
import type { LongVideoMasterReference, LongVideoPlan, LongVideoSegment, LongVideoTransition } from "@/utils/production/longVideo/types";
import { resolveTelaQualityProfile, sizeArgument, type TelaQuality } from "@/utils/tela";
import { startTelaServeSession, type TelaServeSession, type TelaServeWindowOptions } from "@/utils/tela/serve";
import { resolveWorkspacePath, writeWorkspaceFile } from "@/utils/workspace/files";
import {
  canvasLongVideoBudgetActor,
  canvasLongVideoBudgetOperationId,
  quoteCanvasLongVideoSegment,
  releaseCanvasLongVideoSegment,
  reserveCanvasLongVideoSegment,
  settleCanvasLongVideoSegment,
  type CanvasLongVideoBudgetActor,
} from "./budget";

export type CanvasLongVideoReferenceInput = {
  path: string;
  label?: string;
  role?: "character" | "location" | "prop" | "style" | "keyframe" | "pose" | "audio";
};

export type CanvasLongVideoSegmentInput = {
  prompt: string;
  durationSeconds: number;
  transition?: "cut" | "continue";
  referencePaths?: string[];
  masterReferencePaths?: string[];
  firstFramePath?: string;
  contextFrames?: 5 | 22 | 39 | 56;
};

export type CanvasLongVideoInput = {
  title?: string;
  quality?: TelaQuality;
  resolution?: string;
  aspectRatio?: "9:16" | "16:9" | "1:1";
  targetDurationSeconds?: number;
  contextFrames?: 5 | 22 | 39 | 56;
  seed?: number;
  audioMode?: "generate" | "none";
  masterPrompt?: string;
  masterReferences: CanvasLongVideoReferenceInput[];
  segments: CanvasLongVideoSegmentInput[];
};

export type CanvasLongVideoSegmentState = {
  index: number;
  status: "queued" | "running" | "completed" | "failed";
  outputPath?: string;
  outputHash?: string;
  error?: string;
  startedAt?: number;
  completedAt?: number;
};

export type CanvasLongVideoJob = {
  version: 1;
  id: string;
  status: "queued" | "running" | "completed" | "failed" | "cancelled";
  title: string;
  quality: TelaQuality;
  resolution: string;
  aspectRatio: "9:16" | "16:9" | "1:1";
  targetDurationSeconds: number;
  plannedDurationSeconds: number;
  createdAt: number;
  updatedAt: number;
  startedAt?: number;
  completedAt?: number;
  plan: LongVideoPlan;
  segments: CanvasLongVideoSegmentState[];
  outputPath?: string;
  outputHash?: string;
  budgetActor?: CanvasLongVideoBudgetActor;
  duration?: number;
  width?: number;
  height?: number;
  error?: string;
};

const activeJobs = new Map<string, AbortController>();
const fps = 24;
const maxReferences = 9;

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

function unique<T>(items: T[]) {
  return [...new Set(items)];
}

function jobRelativePath(jobId: string) {
  return `.solodrama/longVideo/canvasJobs/${jobId}.json`;
}

async function saveCanvasJob(cwd: string, job: CanvasLongVideoJob) {
  const output = await resolveWorkspacePath(cwd, jobRelativePath(job.id), true);
  await mkdir(dirname(output.path), { recursive: true });
  await writeWorkspaceFile(output.path, `${JSON.stringify(job, null, 2)}\n`);
}

async function loadCanvasJob(cwd: string, jobId: string) {
  const output = await resolveWorkspacePath(cwd, jobRelativePath(jobId), true);
  try {
    return JSON.parse(await readFile(output.path, "utf8")) as CanvasLongVideoJob;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") invalid("长视频任务不存在", 404);
    invalid("长视频任务记录损坏", 503);
  }
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function referenceGuide(referenceIds: string[], masterReferences: LongVideoMasterReference[], input: CanvasLongVideoInput) {
  const lines = referenceIds.flatMap((path, index) => {
    const master = masterReferences.find(item => item.assetId === path);
    const label = master
      ? `common ${master.role} reference for ${master.name}`
      : `shot-specific reference for ${input.segments?.length ? "this segment" : "this shot"}`;
    return [`<Picture ${index + 1}>: ${label}. Use only for its listed purpose; do not copy framing unless it is the exact first frame.`];
  });
  return lines.length ? `Reference guide (stable slots):\n${lines.join("\n")}` : "";
}

async function buildCanvasPlan(input: CanvasLongVideoInput): Promise<LongVideoPlan> {
  if (!input.segments.length) invalid("长视频至少需要一个分段", 400);
  const contextFrames = input.contextFrames ?? 22;
  const durations = input.segments.map(segment => segment.durationSeconds);
  if (durations.some(value => !Number.isFinite(value) || value <= 0)) invalid("分段时长必须为正数", 400);
  const targetDurationSeconds = Number(input.targetDurationSeconds) > 0 ? Number(input.targetDurationSeconds) : durations.reduce((sum, value) => sum + value, 0);
  const frames = allocateLongVideoFrames(durations, targetDurationSeconds);
  const masterInputs = input.masterReferences.filter((reference, index, list) => reference.path && list.findIndex(item => item.path === reference.path) === index);
  const masterReferences: LongVideoMasterReference[] = masterInputs.map((reference, index) => ({
    assetId: reference.path,
    role: reference.role ?? "character",
    name: reference.label?.trim() || `公共参考 ${index + 1}`,
    slot: index + 1,
  }));
  const segments: LongVideoSegment[] = input.segments.map((segment, index) => {
    const transition: LongVideoTransition = index === 0 || segment.transition !== "continue" ? "cut" : "continue";
    const mentionedMasters = masterReferences.filter(reference => reference.name.trim() && new RegExp(escapeRegExp(reference.name), "i").test(segment.prompt));
    const segmentMasters = segment.masterReferencePaths !== undefined
      ? masterReferences.filter(reference => segment.masterReferencePaths!.includes(reference.assetId))
      : mentionedMasters.length ? mentionedMasters : masterReferences;
    const referenceIds = unique([...segmentMasters.map(reference => reference.assetId), ...(segment.referencePaths ?? [])]);
    if (referenceIds.length + (transition === "continue" ? 1 : 0) > maxReferences) {
      invalid(`分段 ${index + 1} 需要超过 ${maxReferences} 张参考图，请减少公共或分段参考`, 409);
    }
    const guide = referenceGuide(referenceIds, masterReferences, input);
    return {
      id: randomUUID(),
      shotId: `canvas-segment-${index + 1}`,
      index,
      number: index + 1,
      title: `分段 ${index + 1}`,
      transition,
      durationSeconds: frames[index]! / fps,
      plannedFrames: frames[index]!,
      groupId: "",
      prompt: [segment.prompt.trim(), guide].filter(Boolean).join("\n\n"),
      referenceIds,
      ...(transition === "cut" && segment.firstFramePath ? { firstFrameId: segment.firstFramePath } : {}),
      ...(transition === "continue" ? { contextFrames: segment.contextFrames ?? contextFrames } : {}),
    };
  });
  const groups = buildLongVideoGroups(segments, contextFrames);
  const masterPrompt = input.masterPrompt?.trim() || [
    "Create a coherent vertical short-drama episode with consistent characters, costumes, locations, props, lighting and screen direction across shots.",
    "The common master references are shared by the whole episode. Segment-specific references apply only to their segment. Reference images define appearance and environment, not framing. Keep continuity for segments marked continue and use a clean hard cut between independent segments.",
  ].join("\n\n");
  const planBase = {
    version: 1 as const,
    episodeId: "canvas",
    episodeNumber: 0,
    title: input.title?.trim() || "画布长视频",
    aspectRatio: input.aspectRatio ?? "9:16",
    resolution: input.resolution?.trim() || "768P",
    fps: fps as 24,
    quality: input.quality ?? "quality8" as const,
    audioMode: input.audioMode ?? "generate" as const,
    targetDurationSeconds,
    plannedDurationSeconds: segments.reduce((sum, segment) => sum + segment.plannedFrames, 0) / fps,
    masterPrompt,
    masterReferences,
    segments,
    groups,
    seed: Number.isFinite(input.seed) ? Math.trunc(Number(input.seed)) : Math.floor(Math.random() * 2_147_483_647),
    createdAt: Date.now(),
  };
  const planHash = createHash("sha256").update(JSON.stringify(planBase)).digest("hex");
  return { ...planBase, planHash };
}

function canvasWindowOptions(segment: LongVideoSegment, groupMode: string | undefined, quality: TelaQuality): TelaServeWindowOptions | undefined {
  if (segment.plannedFrames < 209 && groupMode !== "window") return undefined;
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
      await Promise.all([...sessions.values()].map(session => session.close().catch(error => console.warn("Tela 画布长视频服务关闭失败", error))));
      sessions.clear();
    },
  };
}

export async function runCanvasLongVideoJob(cwd: string, jobId: string, controller = new AbortController(), owner?: AuthIdentity | null) {
  if (activeJobs.has(jobId)) return;
  activeJobs.set(jobId, controller);
  let sessions: Awaited<ReturnType<typeof createRenderSessions>> | undefined;
  let activeBudget: { operationId: string; quote: MediaTaskBudgetQuote } | undefined;
  let renderStarted = false;
  let renderCompleted = false;
  try {
    await runExclusiveLocalGpu(async () => {
      let job = await loadCanvasJob(cwd, jobId);
      if (job.status === "cancelled" || job.status === "completed") return;
      job.status = "running";
      job.startedAt ??= Date.now();
      job.updatedAt = Date.now();
      job.error = undefined;
      await saveCanvasJob(cwd, job);
      const budgetActor = canvasLongVideoBudgetActor(owner, job.budgetActor);
      const plan = job.plan;
      sessions = await createRenderSessions(controller.signal);
      const session = await sessions.get(plan.quality);

      for (const segment of plan.segments) {
        controller.signal.throwIfAborted();
        job = await loadCanvasJob(cwd, jobId);
        if (job.status === "cancelled") return;
        const state = job.segments[segment.index] ?? invalid("画布长视频分段不存在", 404);
        if (state.status === "completed" && state.outputPath) continue;
        state.status = "running";
        state.error = undefined;
        const segmentStartedAt = state.startedAt ?? Date.now();
        state.startedAt = segmentStartedAt;
        job.updatedAt = Date.now();
        await saveCanvasJob(cwd, job);

        const referencePaths = await Promise.all(segment.referenceIds.map(async relativePath => (await resolveWorkspacePath(cwd, relativePath)).path));
        const references = referencePaths.map(path => ({ path }));
        if (references.length > maxReferences) invalid(`分段 ${segment.index + 1} 参考图超过 ${maxReferences} 张`, 409);
        let anchor: Awaited<ReturnType<typeof extractContinuityAnchor>> | undefined;
        let firstFramePath: string | undefined;
        if (segment.transition === "continue") {
          const previousState = job.segments[segment.index - 1];
          if (!previousState?.outputPath) invalid(`上一段尚未完成，无法衔接分段 ${segment.index + 1}`, 409);
          anchor = await extractContinuityAnchor(cwd, job.id, segment.index, previousState.outputPath, segment.contextFrames ?? job.plan.groups.find(group => group.segmentIndexes.includes(segment.index))?.contextFrames ?? 22, "assets/longVideo");
          if (references.length >= maxReferences) invalid(`分段 ${segment.index + 1} 已使用 9 张参考图，无法附加连续性上下文`, 409);
          references.push({ path: anchor.contextPath });
          firstFramePath = anchor.lastPath;
        } else if (segment.firstFrameId) {
          firstFramePath = (await resolveWorkspacePath(cwd, segment.firstFrameId)).path;
        }
        const group = plan.groups.find(item => item.segmentIndexes.includes(segment.index));
        const windows = canvasWindowOptions(segment, group?.mode, plan.quality);
        const prompt = [
          plan.masterPrompt,
          segment.prompt,
          anchor ? `<Picture ${references.length}>: previous segment tail contact sheet for motion, spatial and lighting continuity only.` : "",
        ].filter(Boolean).join("\n\n");
        const quote = await quoteCanvasLongVideoSegment(cwd, segment, budgetActor, controller.signal);
        const operationId = canvasLongVideoBudgetOperationId(job.id, segment.index, segmentStartedAt);
        await reserveCanvasLongVideoSegment(cwd, job.id, segment, operationId, quote, budgetActor);
        activeBudget = { operationId, quote };
        renderStarted = false;
        renderCompleted = false;
        controller.signal.throwIfAborted();
        renderStarted = true;
        const result = await session.render({
          prompt,
          frames: segment.plannedFrames,
          size: sizeArgument(plan.resolution, plan.aspectRatio),
          seed: plan.seed + segment.index,
          references,
          ...(firstFramePath ? { firstFrame: firstFramePath } : {}),
          audio: plan.audioMode === "none" ? "none" : "generate",
          ...(windows ? { windows } : {}),
          signal: controller.signal,
        });
        renderCompleted = true;
        if (activeBudget) {
          const completedBudget = activeBudget;
          activeBudget = undefined;
          if (!await settleCanvasLongVideoSegment(cwd, completedBudget.operationId, completedBudget.quote, budgetActor)) {
            console.warn(`画布长视频分段预算结算未完成，保留预占待核对：${completedBudget.operationId}`);
          }
        }
        const outputRelative = `assets/longVideo/${job.id}/segment-${String(segment.index + 1).padStart(3, "0")}.mp4`;
        const output = await resolveWorkspacePath(cwd, outputRelative, true);
        await mkdir(dirname(output.path), { recursive: true });
        await writeWorkspaceFile(output.path, result.bytes);
        const hash = createHash("sha256").update(result.bytes).digest("hex");
        job = await loadCanvasJob(cwd, jobId);
        if (job.status === "cancelled") return;
        const currentState = job.segments[segment.index]!;
        currentState.status = "completed";
        currentState.outputPath = outputRelative;
        currentState.outputHash = hash;
        currentState.error = undefined;
        currentState.completedAt = Date.now();
        job.updatedAt = Date.now();
        await saveCanvasJob(cwd, job);
      }

      job = await loadCanvasJob(cwd, jobId);
      if (job.status === "cancelled") return;
      const clips = plan.segments.map(segment => {
        const state = job.segments[segment.index];
        if (!state?.outputPath) invalid(`分段 ${segment.index + 1} 尚未完成，无法拼接`, 409);
        return { relativePath: state.outputPath, plannedFrames: segment.plannedFrames };
      });
      const [width, height] = sizeArgument(plan.resolution, plan.aspectRatio).split("x").map(Number);
      const outputRelative = `assets/longVideo/${job.id}/final.mp4`;
      const result = await concatLongVideoClips(cwd, { width, height, fps, outputRelative, clips });
      job = await loadCanvasJob(cwd, jobId);
      if (job.status === "cancelled") return;
      job.outputPath = result.outputRelative;
      job.outputHash = result.hash;
      job.duration = result.duration;
      job.width = result.width;
      job.height = result.height;
      job.status = "completed";
      job.completedAt = Date.now();
      job.updatedAt = Date.now();
      job.error = undefined;
      await saveCanvasJob(cwd, job);
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (activeBudget && !renderCompleted) {
      const budgetActor = canvasLongVideoBudgetActor(owner, (await loadCanvasJob(cwd, jobId).catch(() => undefined))?.budgetActor);
      await releaseCanvasLongVideoSegment(cwd, activeBudget.operationId, activeBudget.quote, !renderStarted,
        controller.signal.aborted ? "任务已取消，画布长视频分段未完成" : "画布长视频分段渲染失败，费用待核对", budgetActor);
      activeBudget = undefined;
    }
    const job = await loadCanvasJob(cwd, jobId).catch(() => undefined);
    if (job) {
      if (controller.signal.aborted) {
        if (job.status !== "cancelled") job.status = "cancelled";
        job.error = "任务已取消";
      } else {
        job.status = "failed";
        job.error = message;
      }
      const running = job.segments.find(segment => segment.status === "running");
      if (running) {
        running.status = "failed";
        running.error = controller.signal.aborted ? "任务已取消" : message;
        running.completedAt = Date.now();
      }
      job.completedAt = Date.now();
      job.updatedAt = Date.now();
      await saveCanvasJob(cwd, job).catch(() => undefined);
      if (!controller.signal.aborted) console.warn(`画布长视频任务失败（${jobId}）：${message}`);
    }
  } finally {
    await sessions?.close();
    activeJobs.delete(jobId);
  }
}

export async function startCanvasLongVideo(cwd: string, input: CanvasLongVideoInput, owner?: AuthIdentity | null) {
  const plan = await buildCanvasPlan(input);
  await resolveTelaQualityProfile(telaProviderConfig(), plan.quality);
  const now = Date.now();
  const job: CanvasLongVideoJob = {
    version: 1,
    id: randomUUID(),
    status: "queued",
    title: plan.title,
    quality: plan.quality,
    resolution: plan.resolution,
    aspectRatio: plan.aspectRatio,
    targetDurationSeconds: plan.targetDurationSeconds,
    plannedDurationSeconds: plan.plannedDurationSeconds,
    budgetActor: (() => { const actor = canvasLongVideoBudgetActor(owner); return { id: actor.id, role: actor.role }; })(),
    createdAt: now,
    updatedAt: now,
    plan,
    segments: plan.segments.map(segment => ({ index: segment.index, status: "queued" as const })),
  };
  await saveCanvasJob(cwd, job);
  const controller = new AbortController();
  void runCanvasLongVideoJob(cwd, job.id, controller, owner);
  return job;
}

export async function getCanvasLongVideoStatus(cwd: string, jobId: string, owner?: AuthIdentity | null) {
  const job = await loadCanvasJob(cwd, jobId);
  if (["queued", "running"].includes(job.status) && !activeJobs.has(job.id)) {
    const controller = new AbortController();
    void runCanvasLongVideoJob(cwd, job.id, controller, owner);
  }
  return job;
}

export async function cancelCanvasLongVideo(cwd: string, jobId: string) {
  activeJobs.get(jobId)?.abort();
  const job = await loadCanvasJob(cwd, jobId);
  if (!["queued", "running"].includes(job.status)) return job;
  job.status = "cancelled";
  job.error = "任务已取消";
  job.completedAt = Date.now();
  job.updatedAt = Date.now();
  const running = job.segments.find(segment => segment.status === "running");
  if (running) {
    running.status = "failed";
    running.error = "任务已取消";
    running.completedAt = Date.now();
  }
  await saveCanvasJob(cwd, job);
  return job;
}
