<template>
  <nodeSkeleton
    v-bind="nodeProps"
    :topVisible="node.selected"
    :bottomVisible="node.selected"
    topWidth="max-content"
    :bottomWidth="520"
    :downloadUrl="previewUrl"
    :downloadName="outputFile?.url.split(/[\\/]/).at(-1)"
    :style="{ width: previewWidth ? `${previewWidth}px` : undefined }">
    <template #topActions>
      <el-button :icon="IconCrop" text :loading="processing" :disabled="!canCrop" @click.stop="applyCrop">裁剪</el-button>
    </template>
    <div class="cropContent nopan" :class="{ empty: !previewUrl }">
      <template v-if="previewUrl">
        <img :src="previewUrl" class="previewImage" alt="裁剪预览" @load="readPreviewSize" />
        <span class="previewBadge">{{ outputFile ? "裁剪输出" : "原始输入" }}</span>
      </template>
      <div v-else class="emptyState">
        <icon-crop :size="30" />
        <span>连接图片节点后开始裁剪</span>
      </div>
    </div>
    <template #bottom>
      <el-card class="settingsCard" shadow="never" :bodyStyle="{ padding: '14px 16px' }">
        <div class="settingsHeader">
          <div><strong>图片裁剪</strong><span>{{ sourceLabel }}</span></div>
          <el-tag effect="plain" size="small">{{ ratioLabel }}</el-tag>
        </div>
        <div class="settingsGrid">
          <label>
            <span>裁剪比例</span>
            <el-select v-model="data.ratio" :disabled="processing || !sourceValue" aria-label="裁剪比例">
              <el-option v-for="item in ratioOptions" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </label>
          <label>
            <span>裁剪范围</span>
            <el-select v-model="data.scale" :disabled="processing || !sourceValue" aria-label="裁剪范围">
              <el-option :value="100" label="完整范围 100%" />
              <el-option :value="90" label="保留中心 90%" />
              <el-option :value="80" label="保留中心 80%" />
              <el-option :value="70" label="保留中心 70%" />
            </el-select>
          </label>
          <label class="span2">
            <span>对齐位置</span>
            <el-segmented v-model="data.anchor" :options="anchorOptions" :disabled="processing || !sourceValue" aria-label="裁剪对齐位置" />
          </label>
        </div>
        <div class="summaryRow">
          <span>输出尺寸</span>
          <strong>{{ outputSizeLabel }}</strong>
          <small>{{ ratioLabel }}</small>
        </div>
        <el-button class="applyButton" type="primary" :icon="IconCrop" :loading="processing" :disabled="!canCrop" @click="applyCrop">裁剪并输出</el-button>
      </el-card>
    </template>
  </nodeSkeleton>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ElButton, ElCard, ElOption, ElSelect, ElSegmented, ElTag } from "element-plus";
import { IconCrop } from "@tabler/icons-vue";
import { nodeSkeleton, nodeTools, useNode, useNodeInputs, z, type NodeHandle, type NodeMediaValue } from "@solodrama/nodes-scaffold/runtime";
import { showNodeError } from "@solodrama/node-shared/showNodeError";

type CropRatio = "original" | "9:16" | "16:9" | "1:1" | "3:4" | "4:3";
type CropAnchor = "center" | "top" | "bottom" | "left" | "right";

defineOptions({
  inheritAttrs: false,
  icon: IconCrop,
  handles: [
    { id: "in", type: "target", dataType: "IMAGE", label: "来源图片" },
    { id: "image", type: "source", dataType: "IMAGE", label: "裁剪输出" },
  ] satisfies NodeHandle[],
});

const { id, node, nodeProps, outputs, nodeEvent, files } = useNode({ label: "图片裁剪" });
const inputs = useNodeInputs();
const processing = ref(false);
const previewWidth = ref(0);
const data = computed(() => node.data as { ratio: CropRatio; scale: number; anchor: CropAnchor });
data.value.ratio ??= "original";
data.value.scale ??= 100;
data.value.anchor ??= "center";
const ratioOptions: Array<{ label: string; value: CropRatio }> = [
  { label: "保持原比例", value: "original" },
  { label: "竖屏 9:16", value: "9:16" },
  { label: "横屏 16:9", value: "16:9" },
  { label: "方形 1:1", value: "1:1" },
  { label: "竖版 3:4", value: "3:4" },
  { label: "横版 4:3", value: "4:3" },
];
const anchorOptions = [
  { label: "居中", value: "center" },
  { label: "顶部", value: "top" },
  { label: "底部", value: "bottom" },
  { label: "左侧", value: "left" },
  { label: "右侧", value: "right" },
];
const ratioLabel = computed(() => ratioOptions.find(item => item.value === data.value.ratio)?.label || "保持原比例");
const sourceValue = computed<NodeMediaValue | undefined>(() => {
  const source = inputs.getTargetValues(id, "in").find(item => item.value !== undefined);
  return source?.value as NodeMediaValue | undefined;
});
const outputFile = computed(() => outputs.value.image?.dataType === "IMAGE" ? outputs.value.image.value : undefined);
const sourcePreviewUrl = files.useFileUrl(sourceValue, error => showNodeError(error, "读取来源图片失败"));
const outputPreviewUrl = files.useFileUrl(outputFile, error => showNodeError(error, "读取裁剪结果失败"));
const previewUrl = computed(() => outputPreviewUrl.value || sourcePreviewUrl.value);
const sourceSize = ref<{ width: number; height: number }>();
const sourceLabel = computed(() => sourceValue.value ? "连接图片" : "等待图片输入");
const canCrop = computed(() => !!sourcePreviewUrl.value && !!sourceSize.value && !processing.value);

function targetRatioValue(ratio: CropRatio, width: number, height: number) {
  if (ratio === "original") return width / height;
  const [left, right] = ratio.split(":").map(Number);
  return left && right ? left / right : width / height;
}
const estimatedOutputSize = computed(() => {
  const size = sourceSize.value;
  if (!size) return undefined;
  const ratio = targetRatioValue(data.value.ratio, size.width, size.height);
  const scale = Math.min(100, Math.max(10, Number(data.value.scale) || 100)) / 100;
  let width = size.width;
  let height = size.height;
  if (width / height > ratio) width = height * ratio;
  else height = width / ratio;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
});
const outputSizeLabel = computed(() => estimatedOutputSize.value ? `${estimatedOutputSize.value.width} × ${estimatedOutputSize.value.height}` : "连接图片后计算");

function readPreviewSize(event: Event) {
  const image = event.currentTarget as HTMLImageElement;
  if (!image.naturalWidth || !image.naturalHeight) return;
  previewWidth.value = Math.max(240, 240 * image.naturalWidth / image.naturalHeight + 18);
}
watch(sourcePreviewUrl, async url => {
  sourceSize.value = undefined;
  if (!url) return;
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    sourceSize.value = { width: image.naturalWidth, height: image.naturalHeight };
  } catch { /* 预览加载失败由 useFileUrl 的错误回调处理 */ }
}, { immediate: true });
watch(() => sourceValue.value?.url, () => {
  if (!processing.value) delete outputs.value.image;
});

async function applyCrop() {
  if (!canCrop.value || !sourcePreviewUrl.value || !sourceSize.value) return;
  processing.value = true;
  try {
    const image = new Image();
    image.src = sourcePreviewUrl.value;
    await image.decode();
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    const ratio = targetRatioValue(data.value.ratio, width, height);
    const scale = Math.min(100, Math.max(10, Number(data.value.scale) || 100)) / 100;
    let cropWidth = width;
    let cropHeight = height;
    if (width / height > ratio) cropWidth = height * ratio;
    else cropHeight = width / ratio;
    cropWidth *= scale;
    cropHeight *= scale;
    const anchor = data.value.anchor;
    const left = anchor === "left" ? 0 : anchor === "right" ? width - cropWidth : (width - cropWidth) / 2;
    const top = anchor === "top" ? 0 : anchor === "bottom" ? height - cropHeight : (height - cropHeight) / 2;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(cropWidth));
    canvas.height = Math.max(1, Math.round(cropHeight));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("无法创建裁剪画布");
    context.drawImage(image, left, top, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("图片裁剪失败")), "image/png"));
    const path = await files.uploadFile(new File([blob], "crop.png", { type: "image/png" }));
    outputs.value.image = { dataType: "IMAGE", value: { url: path, mimeType: "image/png" } };
    canvas.width = canvas.height = 0;
  } catch (error) {
    showNodeError(error, "图片裁剪失败");
  } finally {
    processing.value = false;
  }
}

nodeEvent.on("save", reason => {
  if (processing.value && reason === "reload") throw new Error("图片正在裁剪，请稍后再刷新节点");
});
nodeEvent.on("delete", async () => {
  if (processing.value) throw new Error("图片正在裁剪，请稍后再删除节点");
  await files.removeNodeFiles();
});

nodeTools.register({
  name: "setConfig",
  description: "设置裁剪比例、范围和锚点但不执行裁剪；ratio 可选 original、9:16、16:9、1:1、3:4、4:3，anchor 可选 center、top、bottom、left、right",
  parameters: z.strictObject({
    ratio: z.enum(["original", "9:16", "16:9", "1:1", "3:4", "4:3"]).optional(),
    scale: z.number().min(10).max(100).optional(),
    anchor: z.enum(["center", "top", "bottom", "left", "right"]).optional(),
  }),
  execute(args) {
    if (args.ratio !== undefined) data.value.ratio = args.ratio;
    if (args.scale !== undefined) data.value.scale = args.scale;
    if (args.anchor !== undefined) data.value.anchor = args.anchor;
    return { ratio: data.value.ratio, scale: data.value.scale, anchor: data.value.anchor };
  },
});
nodeTools.register({
  name: "applyCrop",
  description: "按当前裁剪设置处理输入图片并输出到本节点的图片端口",
  parameters: z.strictObject({}),
  async execute() {
    if (processing.value) throw new Error("图片正在裁剪，请等待完成");
    await applyCrop();
    return { output: outputs.value.image };
  },
});
</script>

<style scoped lang="scss">
.cropContent { position: relative; display: grid; place-items: center; min-height: 160px; overflow: hidden; border-radius: var(--el-border-radius-base); background: var(--el-fill-color-lighter); }
.cropContent.empty { min-height: 180px; }
.previewImage { display: block; width: 100%; max-height: 460px; object-fit: contain; background: var(--el-bg-color); }
.previewBadge { position: absolute; right: 8px; top: 8px; padding: 3px 7px; border-radius: 6px; color: #fff; background: rgb(20 24 32 / 56%); font-size: 10px; }
.emptyState { display: grid; place-items: center; gap: 10px; padding: 28px; color: var(--el-text-color-secondary); font-size: 12px; text-align: center; }
.settingsCard {
  .settingsHeader { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
  .settingsHeader > div { display: flex; align-items: baseline; gap: 8px; }
  .settingsHeader strong { font-size: 15px; }
  .settingsHeader span { color: var(--el-text-color-secondary); font-size: 11px; }
  .settingsGrid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .settingsGrid label { display: grid; gap: 6px; color: var(--el-text-color-regular); font-size: 12px; }
  .settingsGrid .span2 { grid-column: 1 / -1; }
  .summaryRow { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 10px; margin-top: 12px; padding: 9px 10px; border-radius: 8px; background: var(--el-fill-color-lighter); }
  .summaryRow span, .summaryRow small { color: var(--el-text-color-secondary); font-size: 11px; }
  .summaryRow strong { font-size: 13px; }
  .applyButton { width: 100%; margin-top: 12px; }
}
</style>