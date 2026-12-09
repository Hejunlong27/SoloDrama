<template>
  <el-dialog
    v-model="visible"
    title="拼接视频片段"
    width="640px"
    appendToBody
    :closeOnClickModal="!processing"
    :closeOnPressEscape="!processing"
    :showClose="!processing"
    :style="{ maxWidth: 'calc(100vw - 24px)' }">
    <div class="mergePanel nodrag nopan nowheel">
      <p class="mergeHint">按下方顺序合成完整剧集；所有片段会统一分辨率和帧率，原片段保留。</p>
      <div class="clipList" aria-label="拼接顺序">
        <div v-for="(item, index) in items" :key="item.id" class="clipItem">
          <span class="clipIndex">{{ index + 1 }}</span>
          <div class="clipMeta"><strong>{{ item.label }}</strong><small>{{ item.path }}</small></div>
          <el-button :icon="IconArrowUp" text :disabled="processing || index === 0" aria-label="上移片段" @click="move(index, -1)" />
          <el-button :icon="IconArrowDown" text :disabled="processing || index === items.length - 1" aria-label="下移片段" @click="move(index, 1)" />
        </div>
      </div>
      <label class="nameField"><span>成片名称</span><el-input v-model="outputLabel" maxlength="120" :disabled="processing" aria-label="拼接成片名称" /></label>
      <div v-if="processing" class="processingStatus" role="status"><el-progress :percentage="100" :indeterminate="true" :showText="false" /><span>正在统一画面、音轨并拼接…</span></div>
    </div>
    <template #footer>
      <el-button :disabled="processing" @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="processing" :disabled="items.length < 2 || !outputLabel.trim()" @click="merge">开始拼接</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { getRectOfNodes, useVueFlow, type GraphNode, type Node } from "@vue-flow/core";
import { ElButton, ElDialog, ElInput, ElMessage, ElProgress } from "element-plus";
import { IconArrowDown, IconArrowUp } from "@tabler/icons-vue";
import { useNodeFiles, useNodeFfmpeg, type WorkspaceFiles } from "@solodrama/nodes-scaffold/runtime";
import { showNodeError } from "@solodrama/node-shared/showNodeError";
import { mergeVideoClips } from "../videoProcessing";

const props = defineProps<{
  nodes: GraphNode[];
  batchHistory: (action: () => Promise<void>) => Promise<void>;
  getSignal: () => AbortSignal;
}>();
const visible = defineModel<boolean>({ required: true });
const flow = useVueFlow();
const files = useNodeFiles();
const loadFfmpeg = useNodeFfmpeg();
const processing = ref(false);
const outputLabel = ref("第1集成片");
type MergeItem = { id: string; label: string; path: string; mimeType: string };
const items = ref<MergeItem[]>([]);

const sortedItems = computed(() => props.nodes
  .filter(node => node.type !== "canvasGroup")
  .map(node => {
    const output = node.data?.outputs?.video;
    if (output?.dataType !== "VIDEO" || typeof output.value?.url !== "string") return undefined;
    return {
      id: node.id,
      label: String(node.data?.label || "视频片段"),
      path: output.value.url,
      mimeType: output.value.mimeType || "video/mp4",
      x: node.computedPosition.x,
      y: node.computedPosition.y,
    };
  })
  .filter((item): item is NonNullable<typeof item> => !!item)
  .sort((left, right) => left.x - right.x || left.y - right.y)
  .map(({ x: _x, y: _y, ...item }) => item));

watch(visible, value => {
  if (!value || processing.value) return;
  items.value = sortedItems.value.map(item => ({ ...item }));
  outputLabel.value = items.value.length ? `${items.value[0]!.label} 等 ${items.value.length} 段 · 成片` : "第1集成片";
});

function move(index: number, offset: number) {
  if (processing.value) return;
  const target = index + offset;
  if (target < 0 || target >= items.value.length) return;
  const next = [...items.value];
  [next[index], next[target]] = [next[target]!, next[index]!];
  items.value = next;
}

function findOpenPosition(width: number, height: number) {
  const bounds = getRectOfNodes(props.nodes);
  let position = { x: bounds.x, y: bounds.y + bounds.height + 120 };
  const occupied = flow.getNodes.value.filter(node => !node.parentNode);
  for (let attempt = 0; attempt < 40; attempt++) {
    const collision = occupied.some(node => position.x < node.computedPosition.x + node.dimensions.width + 48
      && position.x + width + 48 > node.computedPosition.x
      && position.y < node.computedPosition.y + node.dimensions.height + 48
      && position.y + height + 48 > node.computedPosition.y);
    if (!collision) return position;
    position = { x: position.x, y: position.y + height + 72 };
  }
  return position;
}

async function merge() {
  if (processing.value || items.value.length < 2) return;
  const signal = props.getSignal();
  const id = crypto.randomUUID();
  const directory = `assets/${id}`;
  const outputPath = `${directory}/video.mp4`;
  let workspace: WorkspaceFiles | undefined;
  let committed = false;
  processing.value = true;
  try {
    workspace = files.getWorkspaceFiles();
    await workspace.mkdir("assets").catch(error => { if (error?.response?.data?.data?.code !== "EEXIST") throw error; });
    await workspace.mkdir(directory);
    const ffmpeg = await loadFfmpeg(signal);
    signal.throwIfAborted();
    const media = await mergeVideoClips(ffmpeg, items.value.map(item => item.path), outputPath, signal);
    signal.throwIfAborted();
    const width = Math.max(320, media.width && media.height ? 240 * media.width / media.height + 18 : 320);
    const position = findOpenPosition(width, 320);
    const node: Node = {
      id,
      type: "remote-videoNode",
      position,
      data: {
        label: outputLabel.value.trim(),
        outputs: { video: { dataType: "VIDEO", value: { url: outputPath, mimeType: "video/mp4" } } },
      },
    };
    await props.batchHistory(async () => {
      signal.throwIfAborted();
      flow.addNodes(node);
      committed = true;
    });
    await flow.fitView({ nodes: [id], padding: 0.4, maxZoom: 1, duration: 200 }).catch(() => false);
    visible.value = false;
    ElMessage.success(`已拼接 ${items.value.length} 个片段`);
  } catch (error) {
    if (!signal.aborted) showNodeError(error, "拼接视频失败");
  } finally {
    if (!committed && workspace) await workspace.remove(directory, true).catch(() => {});
    processing.value = false;
  }
}
</script>

<style scoped lang="scss">
.mergePanel {
  display: grid;
  gap: 16px;
  .mergeHint { margin: 0; color: var(--el-text-color-secondary); font-size: 13px; line-height: 1.6; }
  .clipList { display: grid; gap: 8px; max-height: 46vh; overflow: auto; }
  .clipItem {
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr) 32px 32px;
    align-items: center;
    gap: 8px;
    padding: 10px 12px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 10px;
    background: var(--el-fill-color-lighter);
    .clipIndex { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: var(--el-color-primary-light-8); color: var(--el-color-primary); font-size: 12px; font-weight: 600; }
    .clipMeta { display: grid; min-width: 0; gap: 3px; strong, small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } strong { font-size: 13px; } small { color: var(--el-text-color-secondary); font-size: 11px; } }
  }
  .nameField { display: grid; gap: 8px; color: var(--el-text-color-regular); font-size: 13px; }
  .processingStatus { display: grid; gap: 8px; color: var(--el-text-color-secondary); font-size: 12px; }
}
</style>
