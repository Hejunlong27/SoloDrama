import type { ProductionGenerationJob } from "@solodrama/production";
import type { StudioSkillRun } from "./studioSkills";

export type StudioTaskSource = "media" | "production" | "skill" | "localization";
export type StudioTaskState = "queued" | "running" | "succeeded" | "failed" | "cancelled" | "interrupted" | "needsReview";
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
  state: "running" | "interrupted" | "succeeded" | "failed" | "cancelled";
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

export type StudioLocalizationTaskRecord = {
  id: string;
  label: string;
  kind: string;
  description?: string;
  status: "pending" | "queued" | "running" | "completed" | "failed" | "cancelled" | "blocked";
  providerType?: string;
  provider?: { providerId: string; modelId: string } | null;
  sourceVideoPath?: string;
  sourceLanguage?: string;
  targetLanguage?: string;
  error?: string;
  resultCount?: number;
  createdAt?: number;
  updatedAt?: number;
};

export function mediaTaskState(state: StudioMediaTaskRecord["state"]): StudioTaskState {
  if (state === "running") return "running";
  if (state === "interrupted") return "interrupted";
  if (state === "succeeded") return "succeeded";
  if (state === "cancelled") return "cancelled";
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
    canRetry: task.state === "cancelled" || (task.state === "failed" && !["submitted", "accepted", "unknown"].includes(task.submissionState ?? "")),
  };
}

export function projectStudioLocalizationTask(task: StudioLocalizationTaskRecord): StudioTask {
  const state: StudioTaskState = task.status === "queued" ? "queued" : task.status === "running" ? "running" : task.status === "completed" ? "succeeded" : task.status === "cancelled" ? "cancelled" : task.status === "pending" || task.status === "blocked" ? "needsReview" : "failed";
  return {
    id: `localization:${task.id}`,
    taskId: task.id,
    source: "localization",
    kind: task.kind,
    title: task.label,
    state,
    mediaType: task.providerType === "video" ? "video" : task.providerType === "audio" ? "audio" : task.providerType === "image" ? "image" : undefined,
    providerId: task.provider?.providerId,
    modelId: task.provider?.modelId,
    prompt: task.description,
    error: task.error,
    resultCount: task.resultCount ?? 0,
    createdAt: task.createdAt ?? Date.now(),
    updatedAt: task.updatedAt ?? task.createdAt ?? Date.now(),
    canCancel: false,
    canRetry: false,
  };
}

export function productionJobState(job: ProductionGenerationJob): StudioTaskState {
  if (job.status === "draft") return "queued";
  if (job.status === "generating") return "running";
  if (job.status === "completed" || job.status === "confirmed") return "succeeded";
  if (job.status === "failed" || job.status === "rejected") return "failed";
  return "queued";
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
    canCancel: job.status === "generating",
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
