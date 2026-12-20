import { resolveGenerationExecutionStatus, type ProductionGenerationJob } from "@solodrama/production";
import type { StudioSkillRun } from "./studioSkills";

export type StudioTaskSource = "media" | "production" | "skill";
export type StudioTaskState = "queued" | "running" | "succeeded" | "failed" | "cancelled" | "interrupted" | "timeout" | "needsReview";
export type StudioTask = {
  id: string;
  taskId: string;
  source: StudioTaskSource;
  kind: string;
  title: string;
  state: StudioTaskState;
  mediaType?: "image" | "video" | "audio";
  providerId?: string;
  modelId?: string;
  prompt?: string;
  error?: string;
  quote?: string;
  resultCount?: number;
  createdAt: number;
  updatedAt: number;
  canCancel: boolean;
  canRetry: boolean;
};

export type StudioMediaTaskRecord = {
  taskId: string;
  state: "running" | "interrupted" | "succeeded" | "failed" | "cancelled" | "timeout";
  submissionState?: "submitting" | "submitted" | "accepted" | "unknown";
  mediaType: "image" | "video" | "audio";
  providerId?: string;
  modelId?: string;
  prompt?: string;
  nodeId?: string;
  canvasPath?: string;
  quote?: { price: string; tips: string; capturedAt: number };
  quoteError?: string;
  chargeStatus?: string;
  createdAt: number;
  updatedAt: number;
  result?: { code: number; data: Array<unknown> | null; message: string };
};

export function mediaTaskState(state: StudioMediaTaskRecord["state"]): StudioTaskState {
  if (state === "running") return "running";
  if (state === "interrupted") return "interrupted";
  if (state === "succeeded") return "succeeded";
  if (state === "cancelled") return "cancelled";
  if (state === "timeout") return "timeout";
  return "failed";
}

export function projectStudioMediaTask(task: StudioMediaTaskRecord): StudioTask {
  const kind = task.mediaType === "image" ? "图片生成" : task.mediaType === "video" ? "视频生成" : "音频生成";
  return {
    id: `media:${task.taskId}`,
    taskId: task.taskId,
    source: "media",
    kind,
    title: task.prompt?.trim() || task.canvasPath || task.nodeId || kind,
    state: mediaTaskState(task.state),
    mediaType: task.mediaType,
    providerId: task.providerId,
    modelId: task.modelId,
    prompt: task.prompt,
    error: task.result && task.result.code !== 200 ? task.result.message : undefined,
    quote: task.quote?.price ?? task.quoteError,
    resultCount: task.result?.data?.length ?? 0,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
    canCancel: task.state === "running",
    canRetry: task.state === "cancelled" || ((task.state === "failed" || task.state === "timeout") && !["submitted", "accepted", "unknown"].includes(task.submissionState ?? "")),
  };
}

export function productionJobState(job: ProductionGenerationJob): StudioTaskState {
  const status = resolveGenerationExecutionStatus(job);
  if (status === "queued") return "queued";
  if (status === "generating") return "running";
  if (status === "completed") return "succeeded";
  return status;
}

export function projectStudioProductionJob(job: ProductionGenerationJob): StudioTask {
  return {
    id: `production:${job.id}`,
    taskId: job.taskId,
    source: "production",
    kind: job.kind,
    title: job.kind,
    state: productionJobState(job),
    mediaType: job.mediaType,
    providerId: job.providerId,
    modelId: job.modelId,
    error: job.error,
    resultCount: job.assetId ? 1 : 0,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    canCancel: ["queued", "generating"].includes(resolveGenerationExecutionStatus(job)),
    canRetry: false,
  };
}

export function studioSkillRunState(run: StudioSkillRun): StudioTaskState {
  if (run.state === "queued") return "queued";
  if (run.state === "running") return "running";
  if (run.state === "verifying") return "running";
  if (run.state === "awaitingArtifacts") return "needsReview";
  if (run.state === "completed") return "succeeded";
  if (run.state === "cancelled") return "cancelled";
  return "failed";
}

export function projectStudioSkillRun(run: StudioSkillRun): StudioTask {
  return {
    id: `skill:${run.id}`,
    taskId: run.runId || run.id,
    source: "skill",
    kind: "Skill",
    title: `${run.displayName}${run.parameters.brief ? ` · ${String(run.parameters.brief).slice(0, 80)}` : ""}`,
    state: studioSkillRunState(run),
    prompt: run.prompt,
    error: run.error,
    resultCount: run.state === "completed" ? 1 : 0,
    createdAt: run.createdAt,
    updatedAt: run.updatedAt,
    canCancel: false,
    canRetry: false,
  };
}

export function sortStudioTasks(tasks: StudioTask[]) {
  return [...tasks].sort((left, right) => right.updatedAt - left.updatedAt || left.id.localeCompare(right.id));
}
