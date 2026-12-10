<template>
  <nodeSkeleton
    v-bind="nodeProps"
    :topVisible="node.selected"
    :bottomVisible="node.selected"
    :topWidth="'max-content'"
    :bottomWidth="560"
    :downloadUrl="outputFile ? previewUrl : ''"
    :downloadName="outputFile?.url.split(/[\\/]/).at(-1)"
    :style="{ width: mediaWidth ? `${mediaWidth + 18}px` : undefined }">
    <template #topActions>
      <el-button :icon="IconArrowUp" text :loading="generating" :disabled="!canGenerate" @click.stop="startGeneration">开始放大</el-button>
      <el-button v-if="generating || pendingRecovery" :icon="IconPlayerStop" text :loading="cancelling" @click.stop="cancelGeneration">停止</el-button>
    </template>
    <div class="upscaleContent nopan" :class="{ empty: !previewUrl }">
      <template v-if="previewUrl">
        <img
          v-if="previewFile?.mimeType.startsWith('image/')"
          :src="previewUrl"
          class="mediaPreview"
          alt="高清放大预览"
          @load="readAspectRatio" />
        <video v-else :src="previewUrl" class="mediaPreview" controls playsinline preload="metadata" @loadedmetadata="readAspectRatio" />
        <el-tag class="previewBadge" effect="dark" size="small">{{ outputFile ? "放大输出" : "原始输入" }}</el-tag>
      </template>
      <div v-else class="emptyState">
        <icon-zoom-in :size="32" />
        <span>连接图片或视频节点后开始放大</span>
      </div>
    </div>
    <template #bottom>
      <el-card class="settingsCard" shadow="never" :bodyStyle="{ padding: '14px 16px' }">
        <div class="settingsHeader">
          <div>
            <strong>高清放大</strong>
            <span>{{ sourceMediaType === 'video' ? '视频增强' : '图片增强' }}</span>
          </div>
          <el-tag effect="plain" size="small">{{ workflowLabel }}</el-tag>
        </div>
        <div class="modeGrid" role="group" aria-label="放大模式">
          <button
            v-for="mode in modeOptions"
            :key="mode.value"
            type="button"
            :class="{ active: data.mode === mode.value }"
            :aria-pressed="data.mode === mode.value"
            :disabled="generating || !sourceMediaType"
            @click="chooseMode(mode.value)">
            <strong>{{ mode.label }}</strong>
            <small>{{ mode.description }}</small>
          </button>
        </div>
        <div class="settingsRow">
          <label>
            <span>目标分辨率</span>
            <el-select v-model="data.resolution" :disabled="generating || !sourceMediaType" aria-label="放大分辨率">
              <el-option v-for="item in resolutionOptions" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </label>
          <div class="summary">
            <span>{{ sourceMediaType === 'video' ? '视频输出' : '图片输出' }}</span>
            <strong>{{ selectedResolutionLabel }}</strong>
          </div>
        </div>
        <div v-if="sourceMediaType === 'video' && data.mode === 'topaz'" class="topazOptions">
          <label class="switchRow">
            <span>Topaz 补帧</span>
            <el-switch v-model="data.interpolation" :disabled="generating" aria-label="Topaz 补帧" />
          </label>
          <label v-if="data.interpolation">
            <span>目标帧率</span>
            <el-select v-model="data.interpolationFps" :disabled="generating" aria-label="目标帧率">
              <el-option label="30 fps" :value="30" />
              <el-option label="45 fps" :value="45" />
            </el-select>
          </label>
        </div>
        <p v-if="sourceMediaType === 'video' && data.mode === 'topaz'" class="modeHint">Topaz 需要目标 ComfyUI 安装社区 TopazVideoAI 节点，并使用已授权的 Topaz Video；补帧会按源视频帧率自动计算，并输出到目标帧率。</p>
        <p v-if="!sourceMediaType" class="modeHint">当前节点还没有可放大的输入素材。</p>
      </el-card>
    </template>
  </nodeSkeleton>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, onScopeDispose, ref, shallowRef, watch } from "vue";
import { ElButton, ElCard, ElMessage, ElOption, ElSelect, ElSwitch, ElTag } from "element-plus";
import { IconArrowUp, IconPlayerStop, IconZoomIn } from "@tabler/icons-vue";
import {
  findUpscaleWorkflowModel,
  getUpscaleModeOptions,
  getUpscaleRequestConfig,
  getUpscaleResolutionOptions,
  getUpscaleWorkflowDefinition,
  type MediaUpscaleMode,
} from "@solodrama/node-shared/upscaleMedia";
import { nodeSkeleton, nodeTools, useNode, useNodeFfmpeg, z, type BrowserFfmpegCommand, type NodeHandle, type NodeMediaModel, type NodeMediaValue } from "@solodrama/nodes-scaffold/runtime";
import { showNodeError } from "@solodrama/node-shared/showNodeError";
import { useNodeGeneration } from "@solodrama/node-shared/useNodeGeneration";
import { useNodeReferences } from "@solodrama/node-shared/useNodeReferences";

defineOptions({
  inheritAttrs: false,
  icon: IconZoomIn,
  handles: [
    { id: "in", type: "target", dataType: ["IMAGE", "VIDEO"], label: "图片或视频输入" },
    { id: "image", type: "source", dataType: "IMAGE", label: "图片放大输出" },
    { id: "video", type: "source", dataType: "VIDEO", label: "视频放大输出" },
  ] satisfies NodeHandle[],
});

type UpscaleData = {
  mode: MediaUpscaleMode;
  resolution: string;
  interpolation?: boolean;
  interpolationFps?: number;
  sourcePixelWidth?: number;
  sourcePixelHeight?: number;
  outputMediaType?: "image" | "video";
  mediaTask?: Record<string, unknown>;
};
const { id, node, nodeProps, outputs, nodeEvent, files, ai, updateNodeInternals } = useNode({
  label: "高清放大",
  onModelsChanged: () => void loadModels(),
});
const data = computed(() => node.data as UpscaleData);
data.value.mode ??= "rtx";
data.value.resolution ??= "1080";
data.value.interpolation ??= false;
data.value.interpolationFps ??= 30;
const { refList } = useNodeReferences("in");
const models = shallowRef<NodeMediaModel[]>([]);
const modelsLoading = ref(false);
const generating = ref(false);
const cancelling = ref(false);
const aspectRatio = ref(9 / 16);
const sourceWidth = ref(Number(data.value.sourcePixelWidth) || 0);
const sourceHeight = ref(Number(data.value.sourcePixelHeight) || 0);
const mediaWidth = ref(320);
let controller: AbortController | undefined;
let generation: Promise<void> | undefined;
let disposed = false;
const generationState = useNodeGeneration(outputs, () => controller?.abort(), { ai });
const { pendingRecovery } = generationState;
const createFfmpeg = useNodeFfmpeg();
const source = computed(() => refList.value.find(item => (item.dataType === "IMAGE" || item.dataType === "VIDEO") && item.value && typeof item.value !== "string"));
const sourceMediaType = computed<"image" | "video" | undefined>(() => source.value?.dataType === "VIDEO" ? "video" : source.value?.dataType === "IMAGE" ? "image" : undefined);
const sourceValue = computed<NodeMediaValue | undefined>(() => {
  const value = source.value?.value;
  return value && typeof value !== "string" ? value as NodeMediaValue : undefined;
});
const outputFile = computed<NodeMediaValue | undefined>(() => {
  if (outputs.value.image?.dataType === "IMAGE") return outputs.value.image.value;
  if (outputs.value.video?.dataType === "VIDEO") return outputs.value.video.value;
  return undefined;
});
const previewFile = computed(() => outputFile.value ?? sourceValue.value);
const previewUrl = files.useFileUrl(previewFile, error => showNodeError(error, "放大预览读取失败"));
const modeOptions = computed(() => getUpscaleModeOptions(sourceMediaType.value ?? "image"));
const resolutionOptions = computed(() => getUpscaleResolutionOptions(sourceMediaType.value ?? "image", data.value.mode));
const selectedMode = computed(() => modeOptions.value.find(item => item.value === data.value.mode));
const selectedResolutionLabel = computed(() => resolutionOptions.value.find(item => item.value === data.value.resolution)?.label ?? data.value.resolution);
const selectedWorkflow = computed(() => sourceMediaType.value ? findUpscaleWorkflowModel(models.value, sourceMediaType.value, getUpscaleWorkflowDefinition(sourceMediaType.value, data.value.mode)) : undefined);
const workflowLabel = computed(() => selectedWorkflow.value?.label ?? "等待 ComfyUI 工作流");
const canGenerate = computed(() => !!sourceValue.value && !!sourceMediaType.value && !generating.value && !modelsLoading.value);

watch(sourceMediaType, (type) => {
  if (!type) return;
  const options = getUpscaleModeOptions(type);
  if (!options.some(item => item.value === data.value.mode)) data.value.mode = options[0]?.value ?? "rtx";
  const resolutions = getUpscaleResolutionOptions(type, data.value.mode);
  if (!resolutions.some(item => item.value === data.value.resolution)) data.value.resolution = resolutions[0]?.value ?? "";
}, { flush: "sync" });
watch(() => sourceValue.value?.url, () => {
  if (!generating.value) {
    delete outputs.value.image;
    delete outputs.value.video;
    data.value.outputMediaType = undefined;
  }
  sourceWidth.value = Number(data.value.sourcePixelWidth) || 0;
  sourceHeight.value = Number(data.value.sourcePixelHeight) || 0;
});
onMounted(() => { void loadModels(); });
onScopeDispose(() => { disposed = true; controller?.abort(); });
nodeEvent.on("save", reason => {
  if (generating.value && reason === "reload") throw new Error("高清放大任务进行中，请等待完成或停止后再刷新节点");
});
nodeEvent.on("delete", async () => {
  if (generating.value) throw new Error("高清放大任务进行中，请稍后再删除节点");
  await files.removeNodeFiles();
});

async function loadModels() {
  if (modelsLoading.value || disposed) return;
  modelsLoading.value = true;
  try { models.value = (await ai.getMediaModels(undefined, false)).filter(model => model.type === "image" || model.type === "video"); }
  catch (error) { if (!disposed) showNodeError(error, "放大工作流读取失败"); }
  finally { modelsLoading.value = false; }
}

function chooseMode(mode: MediaUpscaleMode) {
  if (generating.value || !sourceMediaType.value) return;
  data.value.mode = mode;
  if (mode !== "topaz") data.value.interpolation = false;
  const resolutions = getUpscaleResolutionOptions(sourceMediaType.value, mode);
  if (!resolutions.some(item => item.value === data.value.resolution)) data.value.resolution = resolutions[0]?.value ?? "";
}

function readAspectRatio(event: Event) {
  const element = event.currentTarget as HTMLImageElement | HTMLVideoElement;
  const width = element instanceof HTMLVideoElement ? element.videoWidth : element.naturalWidth;
  const height = element instanceof HTMLVideoElement ? element.videoHeight : element.naturalHeight;
  if (!width || !height) return;
  aspectRatio.value = width / height;
  sourceWidth.value = width;
  sourceHeight.value = height;
  data.value.sourcePixelWidth = width;
  data.value.sourcePixelHeight = height;
  mediaWidth.value = Math.max(240, 240 * width / height + 18);
  void nextTick().then(() => updateNodeInternals());
}

async function startGeneration() {
  if (!canGenerate.value || !sourceMediaType.value || !sourceValue.value) return;
  const mediaType = sourceMediaType.value;
  const definition = getUpscaleWorkflowDefinition(mediaType, data.value.mode);
  if (!definition.resolutions.some(item => item.value === data.value.resolution)) throw new Error(`当前模式不支持 ${data.value.resolution}`);
  await loadModels();
  const choice = findUpscaleWorkflowModel(models.value, mediaType, definition);
  if (!choice) throw new Error(`未找到「${definition.label}」ComfyUI 工作流，请先启用对应实例并同步默认工作流`);
  const current = controller = new AbortController();
  const sourceFps = mediaType === "video" && data.value.mode === "rtx"
    ? await probeVideoFps(sourceValue.value.url, current.signal)
    : undefined;
  const other = getUpscaleRequestConfig(mediaType, data.value.mode, data.value.resolution, {
    aspectRatio: aspectRatio.value,
    sourceWidth: sourceWidth.value,
    sourceHeight: sourceHeight.value,
    interpolation: data.value.interpolation,
    interpolationFps: data.value.interpolationFps,
    fps: sourceFps,
  });
  const requestBase = { providerId: choice.providerId, modelId: choice.modelId, prompt: "高清放大", outputDirectory: `assets/${id}`, other };
  generating.value = true;
  generation = generationState.run(async () => {
    const workspace = files.getWorkspaceFiles();
    const { directory } = await workspace.list();
    current.signal.throwIfAborted();
    const request = mediaType === "image"
      ? { ...requestBase, images: [{ path: sourceValue.value!.url, mimeType: sourceValue.value!.mimeType }], ratio: ratioLabel(aspectRatio.value) }
      : { ...requestBase, videos: [{ path: sourceValue.value!.url, mimeType: sourceValue.value!.mimeType }], ratio: ratioLabel(aspectRatio.value) };
    const [result] = mediaType === "image"
      ? await generationState.generate("image", { ...request, directory }, current.signal)
      : await generationState.generate("video", { ...request, directory }, current.signal);
    current.signal.throwIfAborted();
    if (!result) throw new Error("放大工作流没有返回媒体结果");
    let resultPath = result.path;
    if (mediaType === "video" && data.value.mode === "rtx" && "targetWidth" in other && "targetHeight" in other) {
      const targetWidth = Number(other.targetWidth);
      const targetHeight = Number(other.targetHeight);
      if (!Number.isFinite(targetWidth) || !Number.isFinite(targetHeight)) throw new Error("RTX 放大目标尺寸无效");
      resultPath = await resizeRtxOutput(result.path, targetWidth, targetHeight, current.signal);
    }
    data.value.outputMediaType = mediaType;
    if (mediaType === "image") outputs.value.image = { dataType: "IMAGE", value: { url: result.path, mimeType: result.mimeType } };
    else outputs.value.video = { dataType: "VIDEO", value: { url: resultPath, mimeType: result.mimeType } };
    await nextTick();
    updateNodeInternals();
    ElMessage.success("高清放大完成");
  }).catch(error => {
    if (!current.signal.aborted) showNodeError(error, "高清放大失败");
    throw error;
  }).finally(() => {
    if (controller === current) controller = undefined;
    generating.value = false;
  });
  return { status: "generating" };
}

async function cancelGeneration() {
  if (cancelling.value) return;
  cancelling.value = true;
  try { await generationState.cancel(); }
  catch (error) { showNodeError(error, "停止放大失败"); }
  finally { cancelling.value = false; }
}

function ratioLabel(value: number) {
  const target = Number.isFinite(value) && value > 0 ? value : 9 / 16;
  const ratios = [{ ratio: 9 / 16, label: "9:16" }, { ratio: 16 / 9, label: "16:9" }, { ratio: 1, label: "1:1" }, { ratio: 4 / 3, label: "4:3" }, { ratio: 3 / 4, label: "3:4" }];
  return ratios.toSorted((left, right) => Math.abs(Math.log(left.ratio / target)) - Math.abs(Math.log(right.ratio / target)))[0]!.label;
}

function runFfmpegCommand(command: BrowserFfmpegCommand, signal: AbortSignal) {
  signal.throwIfAborted();
  const cancel = () => command.kill();
  signal.addEventListener("abort", cancel, { once: true });
  return new Promise<void>((resolve, reject) => {
    command.on("start", () => { if (signal.aborted) command.kill(); });
    command.on("error", error => reject(signal.aborted ? signal.reason : error));
    command.on("end", () => signal.aborted ? reject(signal.reason) : resolve());
    command.run();
  }).finally(() => signal.removeEventListener("abort", cancel));
}

async function resizeRtxOutput(source: string, width: number, height: number, signal: AbortSignal) {
  const extension = /\.[a-z0-9]+$/i.exec(source)?.[0] ?? ".mp4";
  const output = `${source.slice(0, -extension.length)}-${width}x${height}-${Date.now()}${extension}`;
  const ffmpeg = await createFfmpeg(signal);
  const command = ffmpeg(source);
  command.videoFilters(`scale=${width}:${height}:flags=lanczos`)
    .outputOptions("-map", "0:v:0", "-map", "0:a:0?", "-c:v", "libx265", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p10le", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart")
    .output(output);
  await runFfmpegCommand(command, signal);
  return output;
}

async function probeVideoFps(source: string, signal: AbortSignal) {
  const ffmpeg = await createFfmpeg(signal);
  const command = ffmpeg(source);
  const cancel = () => command.kill();
  signal.addEventListener("abort", cancel, { once: true });
  return new Promise<number>((resolve, reject) => {
    command.ffprobe((error, data) => {
      if (error) return reject(error);
      const stream = data.streams.find(item => item.codec_type === "video" && !item.disposition?.attached_pic);
      const rate = stream?.avg_frame_rate || stream?.r_frame_rate || "";
      const [numerator, denominator] = rate.split("/").map(Number);
      const fps = denominator ? numerator / denominator : Number(rate);
      if (!Number.isFinite(fps) || fps <= 0) return reject(new Error("无法读取源视频帧率"));
      resolve(fps);
    });
  }).finally(() => signal.removeEventListener("abort", cancel));
}

nodeTools.register({
  name: "getConfig",
  description: "读取高清放大节点的输入类型、当前模式、目标分辨率、可选模式和已匹配的 ComfyUI 工作流",
  parameters: z.strictObject({}),
  async execute() {
    await loadModels();
    return {
      sourceMediaType: sourceMediaType.value,
      config: {
        mode: data.value.mode,
        resolution: data.value.resolution,
        interpolation: data.value.interpolation === true,
        interpolationFps: data.value.interpolationFps === 45 ? 45 : 30,
      },
      modes: modeOptions.value,
      resolutions: resolutionOptions.value,
      workflow: selectedWorkflow.value ? { providerId: selectedWorkflow.value.providerId, modelId: selectedWorkflow.value.modelId, label: selectedWorkflow.value.label } : null,
      output: outputFile.value,
      status: generating.value ? "running" : pendingRecovery.value ? "pendingRecovery" : "idle",
    };
  },
});
nodeTools.register({
  name: "setConfig",
  description: "修改高清放大模式、目标分辨率及 Topaz 补帧；mode 为 rtx、seedvr 或 topaz，resolution 使用 getConfig 返回的可选值；不启动任务",
  parameters: z.strictObject({
    mode: z.enum(["rtx", "seedvr", "topaz"]).optional(),
    resolution: z.string().min(1).optional(),
    interpolation: z.boolean().optional(),
    interpolationFps: z.union([z.literal(30), z.literal(45)]).optional(),
  }),
  execute(args) {
    if (!sourceMediaType.value) throw new Error("当前节点没有可放大的输入");
    const mode = args.mode ?? data.value.mode;
    const resolution = args.resolution ?? data.value.resolution;
    if (!getUpscaleModeOptions(sourceMediaType.value).some(item => item.value === mode)) throw new Error(`当前输入类型不支持 ${mode}`);
    if (!getUpscaleResolutionOptions(sourceMediaType.value, mode).some(item => item.value === resolution)) throw new Error(`当前模式不支持 ${resolution}`);
    data.value.mode = mode;
    data.value.resolution = resolution;
    if (args.interpolation !== undefined) data.value.interpolation = args.interpolation;
    if (args.interpolationFps !== undefined) data.value.interpolationFps = args.interpolationFps;
    if (mode !== "topaz") data.value.interpolation = false;
    return { mode, resolution, interpolation: data.value.interpolation === true, interpolationFps: data.value.interpolationFps === 45 ? 45 : 30 };
  },
});
nodeTools.register({
  name: "generateUpscale",
  description: "使用当前高清放大节点配置启动后台放大任务；结果输出到本节点的图片或视频端口，原输入节点不变",
  parameters: z.strictObject({}),
  async execute() {
    if (generating.value) throw new Error("高清放大节点正在生成，请等待完成");
    if (pendingRecovery.value) throw new Error("当前有未确认的放大任务，请先复查或放弃任务");
    return startGeneration();
  },
});
</script>

<style scoped lang="scss">
.upscaleContent {
  position: relative;
  display: grid;
  place-items: center;
  min-height: 160px;
  overflow: hidden;
  border-radius: var(--el-border-radius-base);
  background: var(--el-fill-color-lighter);

  &.empty { min-height: 180px; }
  .mediaPreview { display: block; width: 100%; max-height: 460px; object-fit: contain; background: #0d0f14; }
  .previewBadge { position: absolute; top: 8px; right: 8px; }
  .emptyState { display: grid; place-items: center; gap: 10px; padding: 28px; color: var(--el-text-color-secondary); font-size: 12px; text-align: center; }
}
.settingsCard {
  .settingsHeader { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
  .settingsHeader > div { display: flex; align-items: baseline; gap: 8px; }
  .settingsHeader strong { font-size: 15px; }
  .settingsHeader span { color: var(--el-text-color-secondary); font-size: 11px; }
  .modeGrid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .modeGrid button {
    display: grid; gap: 5px; min-height: 72px; padding: 10px; border: 1px solid var(--el-border-color-lighter); border-radius: 10px; color: var(--el-text-color-regular); background: var(--el-fill-color-light); text-align: left; cursor: pointer; font: inherit;
    &:hover { border-color: var(--el-border-color-hover); }
    &.active { border-color: var(--el-color-primary); color: var(--el-text-color-primary); background: var(--el-color-primary-light-9); }
    &:disabled { opacity: .55; cursor: default; }
    strong { font-size: 13px; }
    small { color: var(--el-text-color-secondary); font-size: 10px; line-height: 1.45; }
  }
  .settingsRow { display: grid; grid-template-columns: minmax(0, 1fr) 120px; align-items: end; gap: 14px; margin-top: 14px; }
  .settingsRow label { display: grid; gap: 7px; color: var(--el-text-color-regular); font-size: 12px; }
  .topazOptions { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: end; gap: 14px; margin-top: 14px; }
  .topazOptions label { display: grid; gap: 7px; color: var(--el-text-color-regular); font-size: 12px; }
  .topazOptions .switchRow { display: flex; align-items: center; justify-content: space-between; min-height: 32px; }
  .summary { display: grid; gap: 5px; padding: 9px 10px; border-radius: 8px; background: var(--el-fill-color-lighter); }
  .summary span { color: var(--el-text-color-secondary); font-size: 10px; }
  .summary strong { font-size: 13px; }
  .modeHint { margin: 10px 0 0; color: var(--el-text-color-secondary); font-size: 11px; line-height: 1.55; }
}
</style>
