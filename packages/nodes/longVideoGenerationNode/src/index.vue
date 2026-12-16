<template>
  <nodeSkeleton
    v-bind="nodeProps"
    v-model:bottomVisible="node.selected"
    :topVisible="node.selected"
    :downloadUrl="previewUrl"
    :downloadName="outputFile?.url.split(/[\\/]/).at(-1)"
    :bottomWidth="780"
    :style="{ width: previewUrl && videoWidth ? `${videoWidth + 18}px` : undefined }"
    @fullscreen="player?.enterFullscreen()">
    <template #topActions>
      <el-button v-if="generating" :icon="IconPlayerStop" text @click.stop="cancelGeneration().catch(error => showNodeError(error, '取消长视频生成失败'))">停止</el-button>
    </template>
    <div class="videoContent nopan">
      <videoPlayer v-if="previewUrl" ref="player" :src="previewUrl" label="整集视频" @loadedmetadata="resizeVideo" />
      <div v-else class="videoEmpty">
        <icon-movie :size="44" stroke="1.25" aria-hidden="true" />
        <span>{{ generating ? "正在生成整集视频" : "连接参考并填写分段计划后生成" }}</span>
      </div>
    </div>
    <template #bottom>
      <el-card class="planCard" shadow="never" :bodyStyle="{ padding: '14px 16px 12px' }">
        <div class="referenceSummary">
          <el-tag size="small" effect="plain">公共母参考 {{ masterCount }}</el-tag>
          <el-tag size="small" effect="plain">分段参考 {{ segmentRefCount }}</el-tag>
          <el-tag size="small" effect="plain">计划输入 {{ planCharacters }} 字</el-tag>
        </div>
        <el-input
          v-model="data.planText"
          class="planInput"
          type="textarea"
          :rows="8"
          maxlength="100000"
          :disabled="generating"
          placeholder="每段用空行分隔，可写 [5s] 或 [continue 5s]；用 {{ref 1}} 引用分段参考。例如：&#10;[5s] 女主推门进入庭院，镜头缓慢跟随。&#10;&#10;[continue 5s] 她停在石阶前，用 {{ref 1}} 锁定手中玉佩。" />
        <div class="generationRow">
          <el-select v-model="data.quality" :disabled="generating" aria-label="生成档位">
            <el-option label="8 步质量" value="quality8" />
            <el-option label="4 步加速" value="turbo4" />
          </el-select>
          <el-select v-model="data.resolution" :disabled="generating" aria-label="生成分辨率">
            <el-option label="768P" value="768P" />
            <el-option label="480P" value="480P" />
            <el-option label="1088P" value="1088P" />
          </el-select>
          <el-select v-model="data.aspectRatio" :disabled="generating" aria-label="画面比例">
            <el-option label="9:16" value="9:16" />
            <el-option label="16:9" value="16:9" />
            <el-option label="1:1" value="1:1" />
          </el-select>
          <el-select v-model="data.contextFrames" :disabled="generating" aria-label="连续段上下文帧数">
            <el-option label="5 帧" :value="5" />
            <el-option label="22 帧" :value="22" />
            <el-option label="39 帧" :value="39" />
            <el-option label="56 帧" :value="56" />
          </el-select>
          <el-button type="primary" :icon="IconArrowUp" :loading="generating" @click="startGeneration().catch(error => showNodeError(error, '长视频生成失败'))">生成整集</el-button>
        </div>
        <div v-if="generating || jobStatus" class="jobStatus">
          <el-progress :percentage="jobProgress" :status="jobError ? 'exception' : jobStatus === '已完成' ? 'success' : undefined" />
          <span>{{ jobError || jobStatus }}</span>
        </div>
      </el-card>
    </template>
  </nodeSkeleton>
</template>

<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref } from "vue";
import { ElButton, ElCard, ElInput, ElOption, ElProgress, ElSelect, ElTag } from "element-plus";
import { IconArrowUp, IconMovie, IconPlayerStop } from "@tabler/icons-vue";
import { nodeSkeleton, nodeTools, useNode, z, type NodeInputValue, type NodeMediaValue } from "@solodrama/nodes-scaffold/runtime";
import { useNodePersistence } from "@solodrama/nodes-scaffold/nodeDocument";
import { useNodeReferences } from "@solodrama/node-shared/useNodeReferences";
import { showNodeError } from "@solodrama/node-shared/showNodeError";
import videoPlayer from "@solodrama/node-video/videoPlayer";

defineOptions({
  inheritAttrs: false,
  icon: IconMovie,
  handles: [
    { id: "masterRef", type: "target", dataType: ["IMAGE", "VIDEO", "AUDIO", "STRING"], label: "公共母参考 / 公共提示词" },
    { id: "segmentRef", type: "target", dataType: ["IMAGE", "VIDEO"], label: "分段独有参考（计划中用 {{ref N}} 引用）" },
    { id: "plan", type: "target", dataType: "STRING", label: "分集计划文本" },
    { id: "video", type: "source", dataType: "VIDEO", label: "整集成片" },
  ],
});

type LongVideoNodeTask = {
  jobId: string;
  directory: string;
  canvasPath: string;
  state: string;
  outputPath?: string;
};
type LongVideoNodeData = {
  planText: string;
  quality: "quality8" | "turbo4";
  resolution: string;
  aspectRatio: "9:16" | "16:9" | "1:1";
  contextFrames: 5 | 22 | 39 | 56;
  targetDurationSeconds?: number;
  seed?: number;
  masterPrompt: string;
  longVideoTask?: LongVideoNodeTask;
};
type CanvasJobSegment = { index: number; status: string; error?: string; outputPath?: string };
type CanvasJob = {
  id: string;
  status: string;
  segments: CanvasJobSegment[];
  outputPath?: string;
  error?: string;
  duration?: number;
};
type CanvasStartResult = CanvasJob;
type SegmentDraft = { prompt: string; durationSeconds: number; transition: "cut" | "continue"; refs: number[]; firstRef?: number };
type MediaInputItem = { url: string; mimeType: string; dataType: "IMAGE" | "VIDEO" | "AUDIO" };

const { node, nodeProps, outputs, files } = useNode({
  label: "长视频生成",
});
const data = computed(() => node.data as LongVideoNodeData);
data.value.planText ??= "";
data.value.quality ??= "quality8";
data.value.resolution ??= "768P";
data.value.aspectRatio ??= "9:16";
data.value.contextFrames ??= 22;
data.value.masterPrompt ??= "";

const getPersistence = useNodePersistence();
const masterRefs = useNodeReferences("masterRef");
const segmentRefs = useNodeReferences("segmentRef");
const planRefs = useNodeReferences("plan");
const generating = ref(false);
const jobStatus = ref("");
const jobProgress = ref(0);
const jobError = ref("");
const videoWidth = ref(0);
const player = ref<InstanceType<typeof videoPlayer>>();
let pollTimer: ReturnType<typeof setTimeout> | undefined;
let disposed = false;

function mediaFromInput(item: NodeInputValue, allowAudio = false): MediaInputItem | undefined {
  if (item.dataType !== "IMAGE" && item.dataType !== "VIDEO" && (!allowAudio || item.dataType !== "AUDIO")) return;
  const value = item.value as NodeMediaValue | undefined;
  if (!value || typeof value !== "object" || !value.url) return;
  return { url: value.url, mimeType: value.mimeType || `${item.dataType.toLowerCase()}/mp4`, dataType: item.dataType };
}
const masterMedia = computed(() => masterRefs.refList.value.flatMap(item => mediaFromInput(item, true) ? [mediaFromInput(item, true)!] : []));
const segmentMedia = computed(() => segmentRefs.refList.value.flatMap(item => {
  if (item.dataType !== "IMAGE" && item.dataType !== "VIDEO") return [];
  const media = mediaFromInput(item);
  return media ? [media] : [];
}));
const masterText = computed(() => masterRefs.refList.value.flatMap(item => item.dataType === "STRING" && typeof item.value === "string" && item.value.trim() ? [item.value.trim()] : []));
const connectedPlan = computed(() => planRefs.refList.value.flatMap(item => item.dataType === "STRING" && typeof item.value === "string" && item.value.trim() ? [item.value.trim()] : []).join("\n\n"));
const planSource = computed(() => connectedPlan.value || data.value.planText.trim());
const masterCount = computed(() => masterMedia.value.length + masterText.value.length);
const segmentRefCount = computed(() => segmentMedia.value.length);
const planCharacters = computed(() => planSource.value.length);
const outputFile = computed(() => outputs.value.video?.dataType === "VIDEO" ? outputs.value.video.value : undefined);
const previewUrl = files.useFileUrl(outputFile, error => showNodeError(error, "视频读取失败"));

function parsePlainBlock(block: string, _index: number): SegmentDraft {
  let prompt = block.trim();
  let durationSeconds = 5;
  let transition: "cut" | "continue" = "cut";
  const bracket = prompt.match(/^\[([^\]]+)\]\s*/);
  if (bracket) {
    const content = bracket[1]!.trim();
    const duration = content.match(/(\d+(?:\.\d+)?)\s*s/i);
    if (duration) durationSeconds = Number(duration[1]) || 5;
    if (/continue|连续/i.test(content)) transition = "continue";
    prompt = prompt.slice(bracket[0].length).trim();
  } else {
    const simple = prompt.match(/^(\d+(?:\.\d+)?)\s*s\s*[:：]\s*/i);
    if (simple) {
      durationSeconds = Number(simple[1]) || 5;
      prompt = prompt.slice(simple[0].length).trim();
    }
  }
  const refs = [...prompt.matchAll(/\{\{\s*ref\s+(\d+)\s*\}\}/gi)].map(match => Number(match[1])).filter(value => Number.isInteger(value) && value > 0);
  const first = prompt.match(/\{\{\s*first\s+(\d+)\s*\}\}/i);
  const firstRef = first ? Number(first[1]) : undefined;
  if (!prompt.trim()) throw new Error("分段计划中存在空提示词");
  return { prompt, durationSeconds, transition, refs, ...(firstRef ? { firstRef } : {}) };
}

function parseSegments(raw: string): SegmentDraft[] {
  if (!raw.trim()) throw new Error("请填写分段计划");
  if (raw.trim().startsWith("{") || raw.trim().startsWith("[")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = undefined;
    }
    if (parsed) {
      const source = Array.isArray(parsed) ? parsed : parsed && typeof parsed === "object" && Array.isArray((parsed as { segments?: unknown }).segments) ? (parsed as { segments: unknown[] }).segments : [];
      if (!source.length) throw new Error("分段计划 JSON 中没有 segments");
      return source.map((item, index) => {
        if (typeof item === "string") return parsePlainBlock(item, index);
        if (!item || typeof item !== "object") throw new Error(`第 ${index + 1} 段格式无效`);
        const value = item as Record<string, unknown>;
        const prompt = String(value.prompt ?? value.text ?? "").trim();
        if (!prompt) throw new Error(`第 ${index + 1} 段缺少提示词`);
        const durationSeconds = Number(value.durationSeconds ?? value.duration ?? 5);
        const transition = String(value.transition ?? "").toLowerCase() === "continue" ? "continue" : "cut";
        const refs = Array.isArray(value.refs) ? value.refs.map(Number).filter(Number.isInteger) : Array.isArray(value.referenceIndexes) ? value.referenceIndexes.map(Number).filter(Number.isInteger) : [];
        return { prompt, durationSeconds: Number.isFinite(durationSeconds) && durationSeconds > 0 ? durationSeconds : 5, transition, refs };
      });
    }
  }
  const blocks = raw.split(/\n\s*---\s*\n|\n\s*\n/).map(block => block.trim()).filter(Boolean);
  if (!blocks.length) throw new Error("没有可生成的分段");
  return blocks.map(parsePlainBlock);
}

function buildPayload() {
  const drafts = parseSegments(planSource.value);
  const masterItems = masterMedia.value;
  const segmentItems = segmentMedia.value;
  const segments = drafts.map((draft, index) => {
    const refs = [...new Set(draft.refs)];
    for (const ref of refs) {
      if (ref < 1 || ref > segmentItems.length) throw new Error(`第 ${index + 1} 段引用了不存在的分段参考 {{ref ${ref}}}`);
    }
    const refPaths = refs.map(ref => segmentItems[ref - 1]!.url);
    const positions = new Map(refs.map((ref, position) => [ref, position + 1]));
    let prompt = draft.prompt.replace(/\{\{\s*ref\s+(\d+)\s*\}\}/gi, (_match, value: string) => {
      const position = positions.get(Number(value)) ?? 1;
      return `<Picture ${masterItems.length + position}>`;
    });
    let firstFramePath: string | undefined;
    if (draft.firstRef) {
      if (draft.firstRef < 1 || draft.firstRef > segmentItems.length) throw new Error(`第 ${index + 1} 段引用了不存在的首帧参考 {{first ${draft.firstRef}}}`);
      firstFramePath = segmentItems[draft.firstRef - 1]!.url;
    }
    prompt = prompt.replace(/\{\{\s*first\s+\d+\s*\}\}/gi, "").trim();
    return {
      prompt,
      durationSeconds: draft.durationSeconds,
      ...(draft.transition === "continue" ? { transition: "continue" as const } : {}),
      ...(refPaths.length ? { referencePaths: refPaths } : {}),
      ...(firstFramePath ? { firstFramePath } : {}),
    };
  });
  return {
    quality: data.value.quality,
    resolution: data.value.resolution,
    aspectRatio: data.value.aspectRatio,
    contextFrames: data.value.contextFrames,
    ...(data.value.targetDurationSeconds ? { targetDurationSeconds: data.value.targetDurationSeconds } : {}),
    ...(data.value.seed !== undefined ? { seed: data.value.seed } : {}),
    masterPrompt: [data.value.masterPrompt.trim(), ...masterText.value].filter(Boolean).join("\n\n"),
    masterReferences: masterItems.map((item, index) => ({
      path: item.url,
      label: `公共参考 ${index + 1}`,
      role: item.dataType === "AUDIO" ? "audio" : "character",
    })),
    segments,
  };
}

async function requestJson<T>(url: string, body: Record<string, unknown>): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => undefined) as { code?: number; data?: T; message?: string } | undefined;
  if (!response.ok || !payload || payload.code !== 200) throw new Error(payload?.message || `请求失败（HTTP ${response.status}）`);
  return payload.data as T;
}

async function persistTask() {
  const context = getPersistence?.();
  if (context) await context.save();
}

function stopPolling() {
  if (pollTimer) {
    clearTimeout(pollTimer);
    pollTimer = undefined;
  }
}

function jobStatusLabel(status: string) {
  return ({ queued: "排队中", running: "生成中", completed: "已完成", failed: "失败", cancelled: "已取消" } as Record<string, string>)[status] ?? status;
}

async function pollJob(jobId: string, directory: string) {
  if (disposed || !generating.value) return;
  try {
    const job = await requestJson<CanvasJob>("/api/ai/media/longVideo/status", { directory, jobId });
    if (disposed || !generating.value) return;
    const completed = job.segments.filter(segment => segment.status === "completed").length;
    jobProgress.value = job.status === "completed" ? 100 : Math.round(completed / Math.max(1, job.segments.length) * 100);
    jobStatus.value = jobStatusLabel(job.status);
    const task = data.value.longVideoTask;
    if (task && task.jobId === jobId) task.state = job.status;
    if (job.status === "completed") {
      if (!job.outputPath) throw new Error("长视频任务完成但没有输出视频");
      outputs.value.video = { dataType: "VIDEO", value: { url: job.outputPath, mimeType: "video/mp4" } };
      if (task) task.outputPath = job.outputPath;
      jobError.value = "";
      generating.value = false;
      await persistTask();
      return;
    }
    if (job.status === "failed" || job.status === "cancelled") {
      jobError.value = job.error || (job.status === "cancelled" ? "任务已取消" : "长视频生成失败");
      generating.value = false;
      await persistTask();
      return;
    }
    await persistTask();
    pollTimer = setTimeout(() => void pollJob(jobId, directory), 3000);
  } catch (error) {
    if (disposed || !generating.value) return;
    jobError.value = error instanceof Error ? error.message : String(error);
    jobStatus.value = "等待服务响应";
    pollTimer = setTimeout(() => void pollJob(jobId, directory), 5000);
  }
}

async function startGeneration() {
  if (generating.value) throw new Error("长视频正在生成，请等待完成或先停止");
  const context = getPersistence?.();
  if (!context) throw new Error("画布尚未就绪，无法保存长视频任务");
  const payload = buildPayload();
  generating.value = true;
  jobError.value = "";
  jobProgress.value = 0;
  jobStatus.value = "排队中";
  try {
    const job = await requestJson<CanvasStartResult>("/api/ai/media/longVideo/start", {
      directory: context.directory,
      title: "画布长视频",
      ...payload,
    });
    data.value.longVideoTask = {
      jobId: job.id,
      directory: context.directory,
      canvasPath: context.canvasPath,
      state: job.status,
    };
    jobStatus.value = jobStatusLabel(job.status);
    await persistTask();
    void pollJob(job.id, context.directory);
    return { jobId: job.id, status: job.status };
  } catch (error) {
    generating.value = false;
    jobError.value = error instanceof Error ? error.message : String(error);
    throw error;
  }
}

async function cancelGeneration() {
  const task = data.value.longVideoTask;
  if (!task?.jobId) return { cancelled: false };
  await requestJson<CanvasJob>("/api/ai/media/longVideo/cancel", { directory: task.directory, jobId: task.jobId });
  stopPolling();
  generating.value = false;
  jobStatus.value = "已取消";
  jobError.value = "";
  task.state = "cancelled";
  await persistTask();
  return { cancelled: true };
}

function getStatus() {
  return {
    state: generating.value ? "running" : jobStatus.value || "idle",
    progress: jobProgress.value,
    output: outputs.value.video,
    error: jobError.value || undefined,
    task: data.value.longVideoTask,
  };
}

function resizeVideo(event: Event) {
  const video = event.currentTarget as HTMLVideoElement;
  if (!video.videoWidth || !video.videoHeight) return;
  videoWidth.value = Math.max(240, (240 * video.videoWidth) / video.videoHeight);
}

nodeTools.register({
  name: "startLongVideo",
  description: "按当前公共母参考、分段参考和分段计划启动整集长视频生成；立即返回任务 ID，用 getGenerationStatus 查询状态",
  parameters: z.strictObject({}),
  execute() {
    return startGeneration();
  },
});
nodeTools.register({
  name: "getGenerationStatus",
  description: "读取当前长视频生成状态、进度、输出和错误",
  parameters: z.strictObject({}),
  execute() {
    return getStatus();
  },
});
nodeTools.register({
  name: "cancelGeneration",
  description: "取消当前画布长视频任务，保留已完成分段和已有输出",
  parameters: z.strictObject({}),
  async execute() {
    return cancelGeneration();
  },
});

onMounted(() => {
  const task = data.value.longVideoTask;
  if (!task) return;
  if (task.state === "completed" && task.outputPath && !outputFile.value) {
    outputs.value.video = { dataType: "VIDEO", value: { url: task.outputPath, mimeType: "video/mp4" } };
  } else if (["queued", "running"].includes(task.state)) {
    generating.value = true;
    jobStatus.value = "恢复任务";
    void pollJob(task.jobId, task.directory);
  }
});
onScopeDispose(() => {
  disposed = true;
  stopPolling();
});
</script>

<style scoped lang="scss">
.videoContent {
  position: relative;
  display: grid;
  place-items: center;
  min-height: 160px;
  overflow: hidden;
  border-radius: var(--el-border-radius-base);

  .videoEmpty {
    display: grid;
    place-items: center;
    gap: 8px;
    min-height: 160px;
    color: var(--el-text-color-placeholder);
    font-size: 12px;
  }
}

.planCard {
  .referenceSummary {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 10px;
  }

  .planInput {
    margin-bottom: 10px;
  }

  .generationRow {
    display: grid;
    grid-template-columns: 112px 92px 84px 92px auto;
    gap: 8px;

    .el-button {
      width: 100%;
      justify-self: stretch;
    }
  }

  .jobStatus {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 10px;
    margin-top: 10px;
    color: var(--el-text-color-secondary);
    font-size: 12px;

    > span {
      max-width: 320px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }
}
</style>
