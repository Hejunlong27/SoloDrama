<template>
  <nodeSkeleton
    v-bind="nodeProps"
    :topVisible="node.selected"
    :bottomVisible="node.selected"
    topWidth="max-content"
    :bottomWidth="520"
    :downloadUrl="sourceUrl"
    :downloadName="sourceValue?.url.split(/[\\/]/).at(-1)"
    :style="{ width: previewWidth ? `${previewWidth}px` : undefined }">
    <template #topActions>
      <el-button :icon="IconLayoutGrid" text :loading="splitting" :disabled="!canSplit" @click.stop="splitImage">切分为图片节点</el-button>
    </template>
    <div class="gridContent nopan" :class="{ empty: !sourceUrl }">
      <template v-if="sourceUrl">
        <div class="previewFrame">
          <img :src="sourceUrl" alt="宫格分割预览" @load="readSourceSize" />
          <div v-if="sourceSize.width && validGrid" class="gridOverlay" :style="{ gridTemplateColumns: `repeat(${columns}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)` }" aria-hidden="true">
            <span v-for="cell in rows * columns" :key="cell"><small>{{ cell }}</small></span>
          </div>
        </div>
        <span class="previewBadge">{{ rows }} × {{ columns }} · {{ rows * columns }} 张</span>
      </template>
      <div v-else class="emptyState">
        <icon-layout-grid :size="30" />
        <span>连接图片节点后进行宫格图分割</span>
      </div>
    </div>
    <template #bottom>
      <el-card class="settingsCard" shadow="never" :bodyStyle="{ padding: '14px 16px' }">
        <div class="settingsHeader">
          <div><strong>宫格图分割</strong><span>逐行从左到右生成图片节点</span></div>
          <el-tag effect="plain" size="small">{{ rows * columns }} 格</el-tag>
        </div>
        <div class="presetGrid" role="group" aria-label="常用宫格">
          <button v-for="size in [2, 3, 4, 5]" :key="size" type="button" :class="{ active: rows === size && columns === size }" :aria-pressed="rows === size && columns === size" :disabled="splitting" @click="rows = columns = size">
            <strong>{{ size * size }} 宫格</strong>
            <small>{{ size }} × {{ size }}</small>
          </button>
        </div>
        <div class="customGrid">
          <label><span>行数</span><el-input-number v-model="rows" :min="1" :max="10" :precision="0" :disabled="splitting" controlsPosition="right" aria-label="切分行数" /></label>
          <span class="multiply">×</span>
          <label><span>列数</span><el-input-number v-model="columns" :min="1" :max="10" :precision="0" :disabled="splitting" controlsPosition="right" aria-label="切分列数" /></label>
        </div>
        <div class="summaryRow">
          <span>{{ sourceSize.width ? `${sourceSize.width} × ${sourceSize.height}` : "等待图片" }}</span>
          <small>{{ validGrid ? `${rows * columns} 张输出` : "行列数无效" }}</small>
          <strong v-if="splitting">{{ completed }} / {{ rows * columns }}</strong>
        </div>
        <el-button class="splitButton" type="primary" :icon="IconLayoutGrid" :loading="splitting" :disabled="!canSplit" @click="splitImage">切分为图片节点</el-button>
      </el-card>
    </template>
  </nodeSkeleton>
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref, watch } from "vue";
import { useVueFlow, type Node } from "@vue-flow/core";
import { ElButton, ElCard, ElInputNumber, ElMessage, ElTag } from "element-plus";
import { IconLayoutGrid } from "@tabler/icons-vue";
import { nodeSkeleton, nodeTools, useNode, useNodeInputs, z, type NodeHandle, type NodeMediaValue } from "@solodrama/nodes-scaffold/runtime";
import { uploadNodeFile } from "@solodrama/nodes-scaffold/workspaceFiles";
import { showNodeError } from "@solodrama/node-shared/showNodeError";

defineOptions({
  inheritAttrs: false,
  icon: IconLayoutGrid,
  handles: [
    { id: "in", type: "target", dataType: "IMAGE", label: "来源图片" },
    { id: "image", type: "source", dataType: "IMAGE", label: "原图透传" },
  ] satisfies NodeHandle[],
});

const { id, node, nodeProps, outputs, nodeEvent, files } = useNode({ label: "宫格图分割" });
const inputs = useNodeInputs();
const flow = useVueFlow();
const batchHistory = inject<(action: () => Promise<void>) => Promise<void>>("batchCanvasHistory", action => action());
const splitting = ref(false);
const completed = ref(0);
const sourceSize = ref({ width: 0, height: 0 });
const previewWidth = ref(0);
let activeController: AbortController | undefined;
const data = computed(() => node.data as { rows: number; columns: number });
data.value.rows ||= 3;
data.value.columns ||= 3;
const rows = computed({ get: () => Math.min(10, Math.max(1, Number(data.value.rows) || 3)), set: (value: number) => { data.value.rows = value; } });
const columns = computed({ get: () => Math.min(10, Math.max(1, Number(data.value.columns) || 3)), set: (value: number) => { data.value.columns = value; } });
const validGrid = computed(() => [data.value.rows, data.value.columns].every(value => Number.isInteger(value) && value >= 1 && value <= 10));
const sourceValue = computed<NodeMediaValue | undefined>(() => {
  const source = inputs.getTargetValues(id, "in").find(item => item.value !== undefined);
  return source?.value as NodeMediaValue | undefined;
});
const sourceUrl = files.useFileUrl(sourceValue, error => showNodeError(error, "读取来源图片失败"));
const canSplit = computed(() => !!sourceUrl.value && validGrid.value && rows.value * columns.value > 1 && sourceSize.value.width >= columns.value && sourceSize.value.height >= rows.value && !splitting.value);

watch(sourceValue, value => {
  outputs.value.image = value ? { dataType: "IMAGE", value } : undefined;
  sourceSize.value = { width: 0, height: 0 };
}, { immediate: true, flush: "sync" });
watch(() => flow.getSelectedNodes.value.length, count => {
  if (count !== 1 && splitting.value) activeController?.abort(new Error("选区已变化"));
});

function readSourceSize(event: Event) {
  const image = event.currentTarget as HTMLImageElement;
  if (!image.naturalWidth || !image.naturalHeight) return;
  sourceSize.value = { width: image.naturalWidth, height: image.naturalHeight };
  previewWidth.value = Math.max(240, 240 * image.naturalWidth / image.naturalHeight + 18);
}

async function splitImage() {
  if (!canSplit.value || !sourceUrl.value) return;
  if (!flow.nodeTypes?.value?.["remote-imageNode"]) return void ElMessage.error("请先启用图片节点插件");
  splitting.value = true;
  completed.value = 0;
  const controller = activeController = new AbortController();
  const rowCount = rows.value;
  const columnCount = columns.value;
  const source = new Image();
  const canvas = document.createElement("canvas");
  const pendingIds: string[] = [];
  const nodes: Node[] = [];
  let workspace: ReturnType<typeof files.getWorkspaceFiles> | undefined;
  let committed = false;
  try {
    workspace = files.getWorkspaceFiles();
    source.src = sourceUrl.value;
    await source.decode();
    controller.signal.throwIfAborted();
    const { naturalWidth: width, naturalHeight: height } = source;
    if (width < columnCount || height < rowCount) throw new Error("图片尺寸小于切分行列数");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("无法创建图片画布");
    for (let row = 0; row < rowCount; row++) {
      for (let column = 0; column < columnCount; column++) {
        controller.signal.throwIfAborted();
        const left = Math.floor(column * width / columnCount);
        const top = Math.floor(row * height / rowCount);
        canvas.width = Math.floor((column + 1) * width / columnCount) - left;
        canvas.height = Math.floor((row + 1) * height / rowCount) - top;
        context.drawImage(source, left, top, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("图片切分失败")), "image/png"));
        controller.signal.throwIfAborted();
        const nodeId = crypto.randomUUID();
        pendingIds.push(nodeId);
        const path = await uploadNodeFile(workspace, nodeId, new File([blob], "tile.png", { type: "image/png" }));
        controller.signal.throwIfAborted();
        nodes.push({
          id: nodeId,
          type: "remote-imageNode",
          position: { x: 0, y: 0 },
          data: { label: `${node.data.label || "宫格图"} · ${row + 1}-${column + 1}`, outputs: { image: { dataType: "IMAGE", value: { url: path, mimeType: "image/png" } } } },
        });
        completed.value++;
      }
    }
    if (flow.findNode(node.id) !== node || !flow.nodeTypes?.value?.["remote-imageNode"]) throw new Error("画布节点已变化，请重新切分");
    const tileWidth = Math.ceil(width / columnCount) / Math.max(1, Math.floor(height / rowCount)) * 240 + 18;
    const gridWidth = columnCount * (tileWidth + 40) - 40;
    const gridHeight = rowCount * 320 - 20;
    const x = node.computedPosition.x + node.dimensions.width + 80;
    let y = node.computedPosition.y;
    for (const other of [...flow.getNodes.value].sort((left, right) => left.computedPosition.y - right.computedPosition.y)) {
      const position = other.computedPosition;
      if (position.x < x + gridWidth && position.x + other.dimensions.width > x && position.y < y + gridHeight && position.y + other.dimensions.height > y) {
        y = position.y + other.dimensions.height + 40;
      }
    }
    nodes.forEach((item, index) => {
      item.position = { x: x + index % columnCount * (tileWidth + 40), y: y + Math.floor(index / columnCount) * 320 };
    });
    await batchHistory(async () => {
      controller.signal.throwIfAborted();
      flow.addNodes(nodes);
      committed = true;
    });
    ElMessage.success(`已切分为 ${nodes.length} 个图片节点`);
  } catch (error) {
    if (!controller.signal.aborted) showNodeError(error, "宫格图分割失败");
  } finally {
    source.removeAttribute("src");
    canvas.width = canvas.height = 0;
    if (!committed && workspace) {
      const results = await Promise.allSettled(pendingIds.map(nodeId => workspace!.remove(`assets/${nodeId}`, true)));
      if (results.some(result => result.status === "rejected" && result.reason?.response?.data?.data?.code !== "ENOENT")) {
        ElMessage.error("切分中断，部分临时图片清理失败");
      }
    }
    splitting.value = false;
    activeController = undefined;
  }
}

nodeEvent.on("save", reason => {
  if (splitting.value && reason === "reload") throw new Error("宫格图正在切分，请稍后再刷新节点");
});
nodeEvent.on("delete", () => {
  if (splitting.value) throw new Error("宫格图正在切分，请稍后再删除节点");
});
onBeforeUnmount(() => activeController?.abort());

nodeTools.register({
  name: "setConfig",
  description: "修改宫格图切分行列数，不执行切分；行列数范围 1 到 10，且不能同时为 1",
  parameters: z.strictObject({ rows: z.number().int().min(1).max(10).optional(), columns: z.number().int().min(1).max(10).optional() }),
  execute(args) {
    const nextRows = args.rows ?? rows.value;
    const nextColumns = args.columns ?? columns.value;
    if (nextRows === 1 && nextColumns === 1) throw new Error("至少需要切分为 2 格");
    data.value.rows = nextRows;
    data.value.columns = nextColumns;
    return { rows: nextRows, columns: nextColumns };
  },
});
nodeTools.register({
  name: "splitImage",
  description: "按当前行列数将输入图片切分为多个图片节点；生成节点会放在本节点右侧，原图保留",
  parameters: z.strictObject({}),
  async execute() {
    if (splitting.value) throw new Error("宫格图正在切分，请等待完成");
    await splitImage();
    return { nodes: completed.value };
  },
});

</script>

<style scoped lang="scss">
.gridContent { position: relative; display: grid; place-items: center; min-height: 160px; overflow: hidden; border-radius: var(--el-border-radius-base); background: var(--el-fill-color-lighter); }
.gridContent.empty { min-height: 180px; }
.previewFrame { position: relative; width: 100%; max-height: 460px; overflow: hidden; background: var(--el-bg-color); }
.previewFrame img { display: block; width: 100%; height: 100%; max-height: 460px; object-fit: contain; }
.gridOverlay { position: absolute; inset: 0; display: grid; pointer-events: none; }
.gridOverlay span { display: grid; place-items: center; border: 1px solid rgb(255 255 255 / 70%); background: rgb(20 24 32 / 8%); }
.gridOverlay small { padding: 1px 5px; border-radius: 999px; color: #fff; background: rgb(20 24 32 / 58%); font-size: 9px; }
.previewBadge { position: absolute; right: 8px; top: 8px; padding: 3px 7px; border-radius: 6px; color: #fff; background: rgb(20 24 32 / 56%); font-size: 10px; }
.emptyState { display: grid; place-items: center; gap: 10px; padding: 28px; color: var(--el-text-color-secondary); font-size: 12px; text-align: center; }
.settingsCard {
  .settingsHeader { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
  .settingsHeader > div { display: grid; gap: 3px; }
  .settingsHeader strong { font-size: 15px; }
  .settingsHeader span { color: var(--el-text-color-secondary); font-size: 11px; }
  .presetGrid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
  .presetGrid button { display: grid; gap: 3px; padding: 8px 4px; border: 1px solid var(--el-border-color-light); border-radius: 8px; color: var(--el-text-color-regular); background: var(--el-fill-color-blank); font: inherit; cursor: pointer; }
  .presetGrid button:hover, .presetGrid button.active { border-color: var(--el-color-primary); color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
  .presetGrid button:disabled { cursor: wait; opacity: .65; }
  .presetGrid strong { font-size: 12px; }
  .presetGrid small { color: var(--el-text-color-secondary); font-size: 10px; }
  .customGrid { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: end; gap: 10px; margin-top: 12px; }
  .customGrid label { display: grid; gap: 6px; color: var(--el-text-color-regular); font-size: 12px; }
  .customGrid .el-input-number { width: 100%; }
  .multiply { line-height: 32px; color: var(--el-text-color-secondary); }
  .summaryRow { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 10px; margin-top: 12px; padding: 9px 10px; border-radius: 8px; background: var(--el-fill-color-lighter); color: var(--el-text-color-secondary); font-size: 11px; }
  .summaryRow strong { color: var(--el-color-primary); font-size: 12px; }
  .splitButton { width: 100%; margin-top: 12px; }
}
</style>