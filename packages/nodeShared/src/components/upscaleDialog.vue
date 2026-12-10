<template>
  <el-dialog
    v-model="visible"
    :title="title"
    width="520px"
    appendToBody
    :closeOnClickModal="!processing"
    :closeOnPressEscape="!processing"
    :showClose="!processing"
    :style="{ maxWidth: 'calc(100vw - 24px)' }">
    <div class="upscalePanel nodrag nopan nowheel" @pointerdown.stop @mousedown.stop @dblclick.stop @keydown.stop>
      <p class="upscaleHint">选择放大方式和目标分辨率，完成后会新建下游节点，原素材节点不会被覆盖。</p>
      <div class="modeGrid" role="group" aria-label="放大方式">
        <button
          v-for="item in modeOptions"
          :key="item.value"
          type="button"
          :class="{ active: selectedMode === item.value }"
          :aria-pressed="selectedMode === item.value"
          :disabled="processing"
          @click="selectedMode = item.value">
          <strong>{{ item.label }}</strong>
          <span>{{ item.description }}</span>
        </button>
      </div>
      <label class="field">
        <span>目标分辨率</span>
        <el-select v-model="selectedResolution" :disabled="processing" aria-label="目标分辨率">
          <el-option v-for="item in resolutionOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </label>
      <div v-if="selectedMode === 'topaz'" class="interpolationOptions">
        <label class="switchField">
          <span>Topaz 补帧</span>
          <el-switch v-model="selectedInterpolation" :disabled="processing" aria-label="Topaz 补帧" />
        </label>
        <label v-if="selectedInterpolation" class="field">
          <span>补帧倍率</span>
          <el-select v-model="selectedInterpolationMultiplier" :disabled="processing" aria-label="补帧倍率">
            <el-option label="2x" :value="2" />
            <el-option label="4x" :value="4" />
          </el-select>
        </label>
      </div>
      <label class="field">
        <span>输出节点名称</span>
        <el-input v-model="outputLabel" maxlength="120" :disabled="processing" aria-label="输出节点名称" />
      </label>
      <p class="modeHint">{{ selectedModeOption?.description }}</p>
      <div v-if="processing" class="processingStatus" role="status">
        <span>正在创建下游节点并提交放大任务…</span>
      </div>
    </div>
    <template #footer>
      <el-button :disabled="processing" @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="processing" :disabled="!canSubmit" @click="submit">开始放大</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { ElButton, ElDialog, ElInput, ElMessage, ElOption, ElSelect, ElSwitch } from "element-plus";
import type { NodeMediaValue } from "@solodrama/nodes-scaffold/runtime";
import { getUpscaleModeOptions, type MediaUpscaleMode, type MediaUpscaleRequest } from "../upscaleMedia";
import { showNodeError } from "../showNodeError";

const props = defineProps<{
  mediaType: "image" | "video";
  source?: NodeMediaValue;
  aspectRatio?: number;
  sourceWidth?: number;
  sourceHeight?: number;
  disabled?: boolean;
  create: (request: MediaUpscaleRequest, signal?: AbortSignal) => Promise<unknown>;
}>();
const visible = ref(false);
const selectedMode = ref<MediaUpscaleMode>("rtx");
const selectedResolution = ref("");
const selectedInterpolation = ref(false);
const selectedInterpolationMultiplier = ref(2);
const outputLabel = ref("");
const processing = ref(false);
const modeOptions = computed(() => getUpscaleModeOptions(props.mediaType));
const selectedModeOption = computed(() => modeOptions.value.find(item => item.value === selectedMode.value));
const resolutionOptions = computed(() => selectedModeOption.value?.resolutions ?? []);
const title = computed(() => props.mediaType === "video" ? "视频高清放大" : "图片高清放大");
const canSubmit = computed(() => !!props.source && !!selectedResolution.value && !!outputLabel.value.trim() && !processing.value);
let controller: AbortController | undefined;

watch(selectedMode, () => {
  selectedResolution.value = resolutionOptions.value[0]?.value ?? "";
  selectedInterpolation.value = false;
}, { flush: "sync" });
watch(modeOptions, () => {
  if (!modeOptions.value.some(item => item.value === selectedMode.value)) selectedMode.value = modeOptions.value[0]?.value ?? "rtx";
  if (!resolutionOptions.value.some(item => item.value === selectedResolution.value)) selectedResolution.value = resolutionOptions.value[0]?.value ?? "";
}, { flush: "sync" });

function defaultLabel() {
  const sourceLabel = props.source?.url.split(/[\\/]/).at(-1) || (props.mediaType === "video" ? "视频" : "图片");
  return `${sourceLabel} · ${selectedModeOption.value?.label ?? "高清放大"}`;
}

function open() {
  if (props.disabled || !props.source || processing.value) return;
  selectedMode.value = "rtx";
  selectedResolution.value = resolutionOptions.value[0]?.value ?? "";
  selectedInterpolation.value = false;
  selectedInterpolationMultiplier.value = 2;
  outputLabel.value = defaultLabel();
  visible.value = true;
}

async function submit() {
  if (!canSubmit.value) return;
  const current = controller = new AbortController();
  processing.value = true;
  try {
    await props.create({
      mode: selectedMode.value,
      resolution: selectedResolution.value,
      label: outputLabel.value.trim(),
      aspectRatio: props.aspectRatio,
      sourceWidth: props.sourceWidth,
      sourceHeight: props.sourceHeight,
      interpolation: selectedMode.value === "topaz" && selectedInterpolation.value,
      interpolationMultiplier: selectedInterpolationMultiplier.value,
    }, current.signal);
    ElMessage.success("已创建放大节点并提交任务");
    visible.value = false;
  } catch (error) {
    if (!current.signal.aborted) showNodeError(error, "高清放大失败");
  } finally {
    if (controller === current) controller = undefined;
    processing.value = false;
  }
}

onBeforeUnmount(() => controller?.abort());
defineExpose({ open });
</script>

<style scoped lang="scss">
.upscalePanel {
  display: grid;
  gap: 16px;
  .upscaleHint { margin: 0; color: var(--el-text-color-secondary); font-size: 13px; line-height: 1.6; }
  .modeGrid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .modeGrid button {
    display: grid;
    gap: 6px;
    min-height: 88px;
    padding: 12px 10px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 10px;
    background: var(--el-fill-color-light);
    color: var(--el-text-color-regular);
    text-align: left;
    cursor: pointer;
    font: inherit;
    &:hover { border-color: var(--el-border-color-hover); }
    &.active { border-color: var(--el-color-primary); background: var(--el-color-primary-light-9); color: var(--el-text-color-primary); }
    &:disabled { opacity: .55; cursor: default; }
    strong { font-size: 13px; }
    span { color: var(--el-text-color-secondary); font-size: 11px; line-height: 1.45; }
  }
  .field { display: grid; gap: 8px; color: var(--el-text-color-regular); font-size: 13px; }
  .interpolationOptions { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; align-items: end; }
  .switchField { display: flex; align-items: center; justify-content: space-between; min-height: 32px; color: var(--el-text-color-regular); font-size: 13px; }
  .modeHint { margin: 0; color: var(--el-text-color-secondary); font-size: 12px; line-height: 1.6; }
  .processingStatus { color: var(--el-text-color-secondary); font-size: 12px; }
}
@media (max-width: 560px) {
  .upscalePanel .modeGrid { grid-template-columns: 1fr; }
}
</style>
