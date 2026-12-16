<template>
  <main class="workspacePage" :inert="workspaceStore.projectLoadingVisible" :style="{ '--agentWidth': `${agentVisible ? agentWidth : 0}px` }">
    <canvasPanel
      :key="workspaceStore.project?.directory"
      v-model:selectedTool="selectedTool"
      ref="canvasPanelRef"
      class="canvasPanel"
      :class="{ backgroundPanel: activePanel !== 'canvas' }"
      :inert="activePanel !== 'canvas'"
      :aria-hidden="activePanel !== 'canvas'"
      :active="activePanel === 'canvas'"
      :settingsVisible="settingsVisible" />
    <keep-alive :key="workspaceStore.project?.directory" :max="1">
      <documentPanel
        v-if="activePanel === 'document'"
        :key="workspaceStore.project?.directory"
        :ref="setDocumentPanel"
        :readNode="readDocumentNode"
        :readNodes="readDocumentNodes"
        :focusNode="focusDocumentNode"
        :mountNode="mountDocumentNode"
        :resolveNodeFile="resolveDocumentNodeFile"
        :observeNode="observeDocumentNode"
        :flushNodes="flushDocumentNodes"
        :fileAction="performFileAction"
        :saveNode="saveDocumentNode" />
    </keep-alive>
    <productionPanel
      v-if="activePanel === 'workbench'"
      :key="workspaceStore.project?.directory"
      ref="productionPanelRef"
      :directory="workspaceStore.project?.directory ?? ''"
      :focusNode="focusWorkbenchNode"
      :createNode="createWorkbenchNode"
      :openAgent="() => agentVisible = true"
      :publishAssetToCanvas="publishProductionAssetToCanvas"
      :syncToCanvas="syncProductionToCanvas"
      @openCanvas="switchPanel('canvas')" />
    <workspaceMenu class="workspaceMenu" @openSettings="settingsVisible = true" @openLauncher="router.push('/launcher')" />
    <div class="workspaceTools">
      <el-segmented :modelValue="activePanel" class="panelSwitcher" :options="panelOptions" size="small" aria-label="切换面板" @update:modelValue="switchPanel">
        <template #default="{ item }">
          <span class="panelOption">
            <component :is="item.icon" :size="15" aria-hidden="true" />
            {{ item.label }}
          </span>
        </template>
      </el-segmented>
      <div class="bottomTools">
        <el-card v-if="activePanel === 'canvas'" class="toolMenu" shadow="never" :bodyStyle="{ padding: '2px 4px' }">
          <div class="toolMenuContent" role="toolbar" aria-label="画布工具">
            <el-tooltip content="添加节点" placement="top" :showArrow="false" :hideAfter="0" :enterable="false" :triggerKeys="[]">
              <el-button class="toolButton addNodeButton" :disabled="!canvasPanelRef?.canvasReady || settingsVisible" aria-label="添加节点" aria-haspopup="menu" @click="canvasPanelRef?.addNodeAtPointer()">
                <icon-plus :size="18" aria-hidden="true" />
              </el-button>
            </el-tooltip>
            <el-tooltip :content="selectedTool === 'move' ? '移动工具，点击切换为抓手' : '抓手工具，点击切换为移动'" placement="top" :showArrow="false" :hideAfter="0" :enterable="false" :triggerKeys="[]">
              <el-button
                class="toolButton"
                text
                :type="selectedTool === 'hand' ? 'primary' : 'default'"
                :aria-pressed="selectedTool === 'hand'"
                aria-label="切换抓手/移动工具"
                @click="selectedTool = selectedTool === 'move' ? 'hand' : 'move'">
                <component :is="selectedTool === 'move' ? IconPointer : IconHandStop" :size="18" aria-hidden="true" />
              </el-button>
            </el-tooltip>
            <el-tooltip content="搜索节点" placement="top" :showArrow="false" :hideAfter="0" :enterable="false" :triggerKeys="[]">
              <el-button class="toolButton" text :disabled="!canvasPanelRef?.canvasReady || settingsVisible" aria-label="搜索节点" @click="canvasPanelRef?.openNodeSearch()">
                <icon-search :size="18" aria-hidden="true" />
              </el-button>
            </el-tooltip>
          </div>
        </el-card>
      </div>
    </div>
    <agentPet :active="agentVisible" @toggle="agentVisible = !agentVisible" />
    <floatingAgent v-model="agentVisible" :inert="workspaceStore.projectLoadingVisible" @resize="agentWidth = $event" />
    <settings v-model="settingsVisible" />
  </main>
</template>

<script setup lang="ts">
import { translate } from "@solodrama/i18n/vue";
import { computed, defineAsyncComponent, nextTick, onMounted, onScopeDispose, provide, ref, shallowRef, watch, type ComponentPublicInstance } from "vue";
import { useRoute, useRouter, onBeforeRouteLeave } from "vue-router";
import axios from "axios";
import { IconVector, IconFileText, IconPointer, IconHandStop, IconPlus, IconSearch, IconLayoutDashboard } from "@tabler/icons-vue";
import { ElMessage, ElMessageBox } from "element-plus";
import settings from "@/components/settings/index.vue";
import { useWorkspaceStore } from "@/stores/workspace";
import type { ProductionAsset, ProductionDocument } from "@solodrama/production";
import { registerWorkspaceControl, waitForControlValue } from "@/lib/mcpControl";
import { useProviderBalances } from "@/lib/providerBilling";
import canvasPanel from "./panels/canvas/canvasHost.vue";
import type { DocumentNodeOptions } from "./panels/canvas/canvasFiles";
import workspaceMenu from "./components/workspaceMenu.vue";
import floatingAgent from "./components/floatingAgent.vue";
import agentPet from "./components/agentPet.vue";
import productionPanel from "./panels/production/productionPanel.vue";

const route = useRoute();
const router = useRouter();
const documentPanel = defineAsyncComponent(() => import("./panels/document/index.vue"));

const requestedPanel = String(route.query.panel || "");
const activePanel = ref<"canvas" | "workbench" | "document">(
  requestedPanel === "workbench" || requestedPanel === "document" ? requestedPanel : "canvas",
);
const productionPanelRef = ref<InstanceType<typeof productionPanel>>();
const selectedTool = ref<"move" | "hand">("move");
const sideButtonEvents = ["mousedown", "mouseup", "auxclick"] as const;
// 鼠标侧键会直接触发原生历史导航，需在 DOM 事件阶段拦截，避免生成中的工作区被误关闭。
function preventSideButtonNavigation(event: MouseEvent) {
  if (event.button === 3 || event.button === 4) event.preventDefault();
}
onMounted(() => {
  for (const eventName of sideButtonEvents) window.addEventListener(eventName, preventSideButtonNavigation, true);
});
onScopeDispose(() => {
  for (const eventName of sideButtonEvents) window.removeEventListener(eventName, preventSideButtonNavigation, true);
});
const workspaceStore = useWorkspaceStore();
useProviderBalances();
const panelOptions = [
  { label: "画布", value: "canvas", icon: IconVector },
  { label: "工作台", value: "workbench", icon: IconLayoutDashboard },
  { label: "文档", value: "document", icon: IconFileText },
];
const agentVisible = ref(false);
const agentWidth = ref(0);
const settingsVisible = ref(false);
const canvasPanelRef = ref<InstanceType<typeof canvasPanel>>();
watch(() => canvasPanelRef.value?.canvasListReady, ready => {
  workspaceStore.projectLoading = !ready;
}, { immediate: true });
onScopeDispose(() => { workspaceStore.projectLoading = false; });
const documentPanelCache = shallowRef<{ directory: string; instance: InstanceType<typeof documentPanel> }>();
const documentPanelRef = computed(() => documentPanelCache.value?.directory === workspaceStore.project?.directory ? documentPanelCache.value?.instance : undefined);
watch(() => workspaceStore.project?.directory, () => {
  documentPanelCache.value?.instance.cancelSave();
  documentPanelCache.value = undefined;
}, { flush: "sync" });
function setDocumentPanel(value: Element | ComponentPublicInstance | null) {
  const directory = workspaceStore.project?.directory;
  // KeepAlive 失活会清空模板 ref，保留同一工作区实例以协调后台文档保存和文件操作。
  if (value && directory) documentPanelCache.value = { directory, instance: value as InstanceType<typeof documentPanel> };
}
provide("canvas", () => canvasPanelRef.value?.getCanvasContext());
provide("mentionCanvas", () => canvasPanelRef.value?.mentionSource);
provide("activateCanvasPanel", () => switchPanel("canvas"));
provide("performWorkspaceFileAction", (directory: string, action: "copy" | "rename" | "move" | "delete", path: string, target?: string, entryType: "canvas" | "directory" = "canvas") =>
  documentPanelRef.value ? documentPanelRef.value.performFileAction(directory, action, path, target, entryType) : performFileAction(directory, action, path, target));

const controlLifetime = new AbortController();
onScopeDispose(() => {
  controlLifetime.abort(new Error("工作区已关闭"));
  // 离开守卫已完成保存，先释放文档观察者，避免画布卸载被当成节点删除。
  documentPanelRef.value?.cancelSave();
});
registerWorkspaceControl({
  getState: () => ({
    directory: workspaceStore.project?.directory ?? null,
    canvasId: canvasPanelRef.value?.canvasId || null,
    panel: activePanel.value,
    tools: canvasPanelRef.value?.canvasReady ? canvasPanelRef.value.getCanvasContext()?.tools ?? [] : [],
    document: documentPanelRef.value?.getDocument(false),
  }),
  flushSave,
  async call(request, signal) {
    const directory = workspaceStore.project?.directory;
    if (!directory) throw new Error("请先打开工作区");
    const callSignal = AbortSignal.any([signal, controlLifetime.signal]);
    const checkDirectory = () => {
      callSignal.throwIfAborted();
      if (directory !== workspaceStore.project?.directory) throw new Error("工作区已切换，本次调用已停止");
    };
    checkDirectory();
    if (request.name === "switchPanel") {
      const requestedPanel = request.args.panel === "production" ? "workbench" : request.args.panel;
      if (requestedPanel !== "canvas" && requestedPanel !== "workbench" && requestedPanel !== "document") throw new Error("未知面板");
      if (!(await switchPanel(requestedPanel))) throw new Error("面板切换失败，请检查文档是否保存成功");
      if (requestedPanel === "document") await waitForControlValue(() => documentPanelRef.value?.ready ? documentPanelRef.value : undefined, callSignal);
      checkDirectory();
      return { panel: activePanel.value };
    }
    if (["getDocument", "openDocument", "writeDocument"].includes(request.name)) {
      if (!(await switchPanel("document"))) throw new Error("文档面板无法打开");
      const panel = await waitForControlValue(() => documentPanelRef.value?.ready ? documentPanelRef.value : undefined, callSignal);
      checkDirectory();
      if (request.name === "openDocument") await panel.openDocument(request.args, callSignal);
      if (request.name === "writeDocument") await panel.writeDocument(request.args, callSignal);
      checkDirectory();
      return panel.getDocument();
    }
    if (!(await switchPanel("canvas"))) throw new Error("画布面板无法打开");
    const context = await waitForControlValue(
      () => (canvasPanelRef.value?.canvasReady || (!canvasPanelRef.value?.canvasId && canvasPanelRef.value?.canvasListReady) ? canvasPanelRef.value.getCanvasContext() : undefined),
      callSignal
    );
    checkDirectory();
    return context.call({ name: request.name, args: request.args }, callSignal);
  },
});

async function flushSave() {
  await documentPanelRef.value?.flushSave();
  await canvasPanelRef.value?.flushSave();
}

onBeforeRouteLeave(async () => {
  if (canvasPanelRef.value?.saveBusy) {
    ElMessage.warning("画布操作尚未完成，请稍后退出");
    return false;
  }
  try {
    await flushSave();
    return true;
  } catch (error) {
    const message = axios.isAxiosError<{ message?: string }>(error)
      ? error.response?.data?.message || error.message
      : error instanceof Error
      ? error.message
      : translate("项目保存失败");
    const leave = await ElMessageBox.confirm(`无法保存项目：${message}。文件或目录可能已被移动或删除。仍然退出将丢弃尚未保存的修改。`, "项目未保存", {
      type: "warning",
      confirmButtonText: "仍然退出",
      cancelButtonText: "留在项目",
      closeOnClickModal: false,
    }).then(
      () => true,
      () => false
    );
    if (leave) {
      documentPanelRef.value?.cancelSave();
      canvasPanelRef.value?.cancelSave();
    }
    return leave;
  }
});

async function switchPanel(value: string | number | boolean) {
  if (value !== "canvas" && value !== "workbench" && value !== "document") return false;
  try {
    const previousPanel = activePanel.value;
    if (previousPanel === "document") await documentPanelRef.value?.flushSave();
    if (previousPanel === "workbench") await productionPanelRef.value?.flushSave();
    activePanel.value = value;
    await nextTick();
    // ACT: 画布切换后仍保持挂载并继续自动保存，不在切换动作里强制刷新节点。
    return true;
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "文本保存失败");
    return false;
  }
}

async function focusWorkbenchNode(canvasPath: string, nodeId: string) {
  const directory = workspaceStore.project?.directory;
  if (!directory) throw new Error("请先打开项目");
  if (!await switchPanel("canvas")) throw new Error("画布面板无法打开");
  if (!canvasPanelRef.value) throw new Error("画布尚未就绪");
  await canvasPanelRef.value.focusDocumentNode(directory, canvasPath, nodeId);
}

let workbenchNodeQueue = Promise.resolve();
function createWorkbenchNode(type: string, label: string) {
  const task = workbenchNodeQueue.then(() => insertWorkbenchNode(type, label));
  workbenchNodeQueue = task.catch(() => undefined);
  return task;
}
async function insertWorkbenchNode(type: string, label: string) {
  const directory = workspaceStore.project?.directory;
  if (!directory) throw new Error("请先打开项目");
  if (!await switchPanel("canvas")) throw new Error("画布面板无法打开");
  const context = await waitForControlValue(
    () => canvasPanelRef.value?.canvasReady ? canvasPanelRef.value.getCanvasContext() : undefined,
    controlLifetime.signal
  );
  const positions = await readCanvasNodePositions(context);
  const created = await context.call({
    name: "addNode",
    args: { type, label, position: findCanvasFreePosition(positions) },
  }, controlLifetime.signal) as { node?: { id?: string } };
  const nodeId = created?.node?.id;
  if (!nodeId || !canvasPanelRef.value?.canvasId) throw new Error("画布节点创建结果无效");
  await canvasPanelRef.value.focusDocumentNode(directory, canvasPanelRef.value.canvasId, nodeId);
}
async function publishProductionAssetToCanvas(asset: ProductionAsset) {
  const directory = workspaceStore.project?.directory;
  if (!directory) throw new Error("请先打开项目");
  if (!await switchPanel("canvas")) throw new Error("画布面板无法打开");
  const context = await waitForControlValue(
    () => canvasPanelRef.value?.canvasReady ? canvasPanelRef.value.getCanvasContext() : undefined,
    controlLifetime.signal
  );
  const nodeType = asset.type === "image" ? "remote-imageNode" : asset.type === "video" ? "remote-videoNode" : "remote-audioNode";
  const toolName = asset.type === "image" ? "node:setImage" : asset.type === "video" ? "node:setVideo" : "node:setAudio";
  const positions = await readCanvasNodePositions(context);
  const created = await context.call({
    name: "addNode",
    args: { type: nodeType, label: asset.name || asset.path.split(/[\/]/).at(-1) || "Production 素材", position: findCanvasFreePosition(positions) },
  }, controlLifetime.signal) as { node?: { id?: string } };
  const nodeId = created?.node?.id;
  if (!nodeId || !canvasPanelRef.value?.canvasId) throw new Error("画布节点创建结果无效");
  await context.call({ name: "nodeTools", args: { nodeId, name: toolName, args: { path: asset.path, mimeType: asset.mimeType } } }, controlLifetime.signal);
  await canvasPanelRef.value.focusDocumentNode(directory, canvasPanelRef.value.canvasId, nodeId);
}
async function syncProductionToCanvas(document: ProductionDocument) {
  const directory = workspaceStore.project?.directory;
  if (!directory) throw new Error("请先打开项目");
  if (!await switchPanel("canvas")) throw new Error("画布面板无法打开");
  const context = await waitForControlValue(
    () => canvasPanelRef.value?.canvasReady ? canvasPanelRef.value.getCanvasContext() : undefined,
    controlLifetime.signal
  );
  const existing = new Map<string, string>();
  let cursor: string | undefined;
  do {
    const page = await context.call({ name: "findCanvasNodes", args: { limit: 100, ...(cursor ? { cursor } : {}) } }, controlLifetime.signal) as {
      nodes?: { id?: string; label?: string }[];
      hasMore?: boolean;
      nextCursor?: string | null;
    };
    for (const node of page.nodes ?? []) {
      if (node.id && node.label) existing.set(node.label, node.id);
    }
    cursor = page.hasMore && page.nextCursor ? page.nextCursor : undefined;
  } while (cursor);

  const created: { id: string; label: string; category: string }[] = [];
  const groups = new Map<string, string[]>();
  const assetsById = new Map(document.assets.map(asset => [asset.id, asset]));
  const assetNodes = new Map<string, { id: string; sourceHandle: "image" | "text" }>();
  let remaining = 0;
  const maxNewNodes = 80;

  const addNode = async (type: string, label: string, category: string) => {
    const found = existing.get(label);
    if (found) return found;
    if (created.length >= maxNewNodes) {
      remaining += 1;
      return undefined;
    }
    const result = await context.call({ name: "addNode", args: { type, label } }, controlLifetime.signal) as { node?: { id?: string } };
    const id = result?.node?.id;
    if (!id) throw new Error(`画布节点创建失败：${label}`);
    existing.set(label, id);
    created.push({ id, label, category });
    const members = groups.get(category) ?? [];
    members.push(id);
    groups.set(category, members);
    return id;
  };
  const callNodeTool = (nodeId: string, name: string, args: Record<string, unknown>) =>
    context.call({ name: "nodeTools", args: { nodeId, name, args } }, controlLifetime.signal);
  const connectCanvasEdges = async (connections: { source: string; sourceHandle: string; target: string; targetHandle: string }[]) => {
    for (let offset = 0; offset < connections.length; offset += 64) {
      const chunk = connections.slice(offset, offset + 64);
      try {
        await context.call({ name: "connectNodes", args: { connections: chunk } }, controlLifetime.signal);
      } catch {
        // ACT: 单条兼容性异常不阻塞整批工作台同步；有效连接继续建立，无效连接由画布自身规则拒绝。
        for (const connection of chunk) {
          await context.call({ name: "connectNodes", args: { connections: [connection] } }, controlLifetime.signal).catch(() => undefined);
        }
      }
    }
  };
  const setNodeText = async (nodeId: string, text: string) => {
    for (let attempt = 0; attempt < 8; attempt++) {
      try { return await callNodeTool(nodeId, "node:setText", { text }); }
      catch (error) {
        if (!(error instanceof Error) || !/尚未加载/.test(error.message) || attempt === 7) throw error;
        await new Promise(resolve => setTimeout(resolve, 50));
      }
    }
  };

  const syncAsset = async (kind: "character" | "location" | "prop", entity: {
    id: string; name: string; description?: string; masterImageAssetId?: string;
    referenceImages?: { assetId: string }[]; appearance?: string; visualDescription?: string;
  }) => {
    const asset = assetsById.get(entity.masterImageAssetId ?? entity.referenceImages?.[0]?.assetId ?? "");
    const category = kind === "character" ? "角色资产" : kind === "location" ? "场景资产" : "道具资产";
    const prefix = kind === "character" ? "角色" : kind === "location" ? "场景" : "道具";
    const label = `[工作台] ${prefix} · ${entity.name}`;
    if (asset?.type === "image") {
      const id = await addNode("remote-imageNode", label, category);
      if (id) {
        await callNodeTool(id, "node:setImage", { path: asset.path, mimeType: asset.mimeType });
        assetNodes.set(entity.id, { id, sourceHandle: "image" });
      }
      return;
    }
    const id = await addNode("remote-textNode", `${label} · 设定`, category);
    if (id) {
      await setNodeText(id, [entity.description, entity.appearance, entity.visualDescription].filter(Boolean).join("\n\n").slice(0, 12000));
      assetNodes.set(entity.id, { id, sourceHandle: "text" });
    }
  };

  for (const entity of document.characters) await syncAsset("character", entity);
  for (const entity of document.locations) await syncAsset("location", entity);
  for (const entity of document.props) await syncAsset("prop", entity);

  const connections: { source: string; sourceHandle: string; target: string; targetHandle: string }[] = [];
  for (const episode of document.episodes) {
    const scriptNode = await addNode("remote-textNode", `[工作台] 第${episode.number}集 · 剧本`, "剧本");
    if (scriptNode) {
      await setNodeText(scriptNode, (episode.script || episode.synopsis || "").slice(0, 50000));
    }
    const prompt = episode.scenes.flatMap(scene => scene.shots.map(shot =>
      `镜头 ${shot.number}｜${shot.duration}s｜${shot.shotSize}｜${shot.cameraMovement}\n${shot.description}\n${shot.action}\n${shot.videoPrompt}`
    )).join("\n\n").slice(0, 30000) || episode.synopsis;
    const storyboardNode = await addNode("remote-imageGenerationNode", `[工作台] 第${episode.number}集 · 分镜参考板`, "分镜");
    if (storyboardNode) {
      await callNodeTool(storyboardNode, "node:setPrompt", { prompt });
      if (scriptNode) connections.push({ source: scriptNode, sourceHandle: "text", target: storyboardNode, targetHandle: "in" });
      const entityIds = new Set<string>();
      for (const scene of episode.scenes) {
        if (scene.locationId) entityIds.add(scene.locationId);
        for (const shot of scene.shots) {
          for (const id of shot.characterIds) entityIds.add(id);
          for (const id of shot.propIds) entityIds.add(id);
        }
      }
      for (const entityId of entityIds) {
        const source = assetNodes.get(entityId);
        if (source) connections.push({ source: source.id, sourceHandle: source.sourceHandle, target: storyboardNode, targetHandle: "in" });
      }
    }
  }

  const videoAssetIds = new Set(document.episodes.flatMap(episode =>
    episode.scenes.flatMap(scene => scene.shots).flatMap(shot => {
      const take = shot.takes.find(item => item.id === shot.selectedTakeId) ?? shot.takes.find(item => item.selected);
      return take?.outputAssetId ? [take.outputAssetId] : [];
    })
  ));
  for (const assetId of videoAssetIds) {
    const asset = assetsById.get(assetId);
    if (!asset || asset.type !== "video") continue;
    const id = await addNode("remote-videoNode", `[工作台] 成片 · ${asset.name || asset.path.split(/[\\/]/).at(-1) || "视频"}`, "成片");
    if (id) await callNodeTool(id, "node:setVideo", { path: asset.path, mimeType: asset.mimeType });
  }

  await connectCanvasEdges(connections);
  for (const [label, nodeIds] of groups) {
    if (nodeIds.length >= 2) await context.call({ name: "groupNodes", args: { nodeIds, label, layout: "grid" } }, controlLifetime.signal);
  }
  if (created.length) await context.call({ name: "fitCanvas", args: { nodeIds: created.map(item => item.id).slice(0, 100) } }, controlLifetime.signal);
  return { created: created.length, remaining, groups: groups.size };
}

async function readCanvasNodePositions(context: { call: (request: { name: string; args: Record<string, unknown> }, signal?: AbortSignal) => Promise<unknown> }) {
  const overview = await context.call({ name: "getCanvas", args: {} }, controlLifetime.signal) as { nodeCount?: number };
  if (!overview.nodeCount) return [];
  const nodeIds = new Set<string>();
  let cursor: string | undefined;
  do {
    const page = await context.call({
      name: "findCanvasNodes",
      args: { limit: 100, ...(cursor ? { cursor } : {}) },
    }, controlLifetime.signal) as { nodes?: { id?: string }[]; hasMore?: boolean; nextCursor?: string | null };
    for (const node of page.nodes ?? []) if (node.id) nodeIds.add(node.id);
    cursor = page.hasMore && page.nextCursor ? page.nextCursor : undefined;
  } while (cursor && nodeIds.size < 2000);
  const positions: { x: number; y: number }[] = [];
  const ids = [...nodeIds];
  for (let offset = 0; offset < ids.length; offset += 20) {
    const page = await context.call({
      name: "getCanvasNodes",
      args: { nodeIds: ids.slice(offset, offset + 20), fields: ["position"] },
    }, controlLifetime.signal) as { nodes?: { position?: { x?: number; y?: number } }[] };
    for (const node of page.nodes ?? []) {
      if (Number.isFinite(node.position?.x) && Number.isFinite(node.position?.y)) {
        positions.push({ x: node.position!.x!, y: node.position!.y! });
      }
    }
  }
  return positions;
}
function findCanvasFreePosition(occupied: { x: number; y: number }[]) {
  const columnWidth = 440;
  const rowHeight = 320;
  const columns = 5;
  for (let row = 0; row < 1000; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const candidate = { x: 220 + column * columnWidth, y: 180 + row * rowHeight };
      const overlaps = occupied.some(position => Math.abs(position.x - candidate.x) < 360 && Math.abs(position.y - candidate.y) < 250);
      if (!overlaps) return candidate;
    }
  }
  return { x: 220 + occupied.length * 40, y: 180 + occupied.length * 24 };
}

function readDocumentNode(directory: string, canvasPath: string, nodeId: string) {
  if (!canvasPanelRef.value) throw new Error("画布尚未就绪");
  return canvasPanelRef.value.readDocumentNode(directory, canvasPath, nodeId);
}

function readDocumentNodes(directory: string, options?: DocumentNodeOptions) {
  if (!canvasPanelRef.value) throw new Error("画布尚未就绪");
  return canvasPanelRef.value.readDocumentNodes(directory, options);
}

async function focusDocumentNode(directory: string, canvasPath: string, nodeId: string) {
  if (!directory || workspaceStore.project?.directory !== directory) throw new Error("工作目录已切换，请重新选择节点");
  if (!await switchPanel("canvas")) throw new Error("画布面板无法打开");
  if (!canvasPanelRef.value) throw new Error("画布尚未就绪");
  await canvasPanelRef.value.focusDocumentNode(directory, canvasPath, nodeId);
}

function mountDocumentNode(directory: string, canvasPath: string, nodeId: string, target: HTMLElement) {
  if (!canvasPanelRef.value) throw new Error("画布尚未就绪");
  return canvasPanelRef.value.mountDocumentNode(directory, canvasPath, nodeId, target);
}

function resolveDocumentNodeFile(directory: string, path: string) {
  if (!canvasPanelRef.value) throw new Error("画布尚未就绪");
  return canvasPanelRef.value.resolveDocumentNodeFile(directory, path);
}

function observeDocumentNode(directory: string, canvasPath: string, nodeId: string, onState: (state: { dirty: boolean; error: string; deleted: boolean }) => void) {
  if (!canvasPanelRef.value) throw new Error("画布尚未就绪");
  return canvasPanelRef.value.observeDocumentNode(directory, canvasPath, nodeId, onState);
}

async function flushDocumentNodes() {
  if (!canvasPanelRef.value) throw new Error("画布尚未就绪");
  await canvasPanelRef.value.flushSave();
}

function performFileAction(directory: string, action: "copy" | "rename" | "move" | "delete", path: string, target?: string, nodeId?: string) {
  if (!canvasPanelRef.value) throw new Error("画布尚未就绪");
  return canvasPanelRef.value.performFileAction(directory, action, path, target, nodeId);
}

function saveDocumentNode(directory: string, canvasPath: string, nodeId: string, handleId: string, text: string, expectedText?: string) {
  if (!canvasPanelRef.value) throw new Error("画布尚未就绪");
  return canvasPanelRef.value.saveDocumentNode(directory, canvasPath, nodeId, handleId, text, expectedText);
}
</script>

<style scoped lang="scss">
.workspacePage {
  position: relative;
  width: 100%;
  height: 100dvh;
  background-color: var(--el-bg-color);

  :deep(.workspaceMenu > .el-card),
  :deep(.canvasMenu),
  :deep(.balanceCard),
  :deep(.canvasControlsCard),
  .panelSwitcher,
  .toolMenu {
    background: color-mix(in srgb, var(--el-bg-color-overlay) 70%, transparent);
    backdrop-filter: blur(6px);
    border-color: var(--el-border-color-light);
    box-shadow: var(--el-box-shadow-light);
  }

  .canvasPanel {
    position: absolute;
    inset: 0;
    width: calc(100% - var(--agentWidth, 0px));
    container: canvasWorkspace / inline-size;

    &.backgroundPanel {
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
    }
  }

  .workspaceMenu {
    position: absolute;
    top: 15px;
    left: 15px;
    z-index: 10;
  }

  .workspaceTools {
    position: absolute;
    inset: 0;
    z-index: 9;
    width: calc(100% - var(--agentWidth, 0px));
    container: workspaceTools / inline-size;
    pointer-events: none;

    .panelSwitcher {
      --el-border-radius-base: var(--ui-radius-large);
      --el-segmented-color: var(--el-text-color-secondary);
      --el-segmented-item-selected-color: var(--el-color-white);
      --el-segmented-item-selected-bg-color: var(--el-color-primary);
      --el-segmented-item-hover-bg-color: color-mix(in srgb, var(--el-color-primary) 10%, transparent);
      position: absolute;
      top: 15px;
      left: 50%;
      z-index: 5;
      min-height: 28px;
      padding: 2px;
      border: 1px solid var(--el-border-color-light);
      font-size: 12px;
      transform: translateX(-50%);
      pointer-events: auto;

      .panelOption {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        padding: 0 2px;
        line-height: 22px;
        font-weight: 500;
      }
    }

    .bottomTools {
      position: absolute;
      bottom: 15px;
      left: 50%;
      z-index: 5;
      display: flex;
      align-items: center;
      gap: 8px;
      transform: translateX(-50%);
      pointer-events: auto;

      .toolMenu {
        flex-shrink: 0;
        transition: none;

        .toolMenuContent {
          display: flex;
          align-items: center;
          gap: 2px;

          .toolButton {
            width: 28px;
            height: 28px;
            margin: 0;
            padding: 0;

            &.addNodeButton {
              margin-right: 6px;
              color: var(--el-bg-color);
              background: var(--el-text-color-primary);
              border-color: transparent;

              &:hover { opacity: 0.85; }
              &.is-disabled { opacity: 0.45; }
            }
          }

          .toolTrigger { display: inline-flex; }

          .el-divider { margin: 0; }
        }
      }

      .agentButton {
        position: absolute;
        left: calc(100% + 8px);
        width: 34px;
        height: 34px;
        flex-shrink: 0;
        margin: 0;
        padding: 0;
        border: 1px solid color-mix(in srgb, #6edfdc 30%, var(--el-border-color-light));
        border-radius: 50%;
        background: linear-gradient(145deg, color-mix(in srgb, #96f9f0 15%, var(--el-bg-color-overlay)), var(--el-bg-color-overlay) 65%,
          color-mix(in srgb, #8588ff 18%, var(--el-bg-color-overlay)));
        box-shadow: inset 0 1px 0 #ffffff52;
        color: #f4fffe;
        overflow: hidden;
        isolation: isolate;
        transition: transform 180ms ease, box-shadow 180ms ease, border-color 180ms ease;

        &.standalone {
          position: relative;
          left: auto;
        }

        &::before,
        &::after {
          content: "";
          position: absolute;
          inset: 4px;
          border-radius: 50%;
          pointer-events: none;
        }

        &::before {
          z-index: -2;
          background: radial-gradient(ellipse at 22% 15%, #adfff0, transparent 50%), radial-gradient(ellipse at 85% 85%, #b29aff, transparent 55%),
            radial-gradient(ellipse at 85% 20%, #25dccc, transparent 50%), linear-gradient(150deg, #10aec1, #3765c6 60%, #765bd3);
          animation: agentFlow 5.4s linear infinite;
          filter: saturate(1.05);
          transition: filter 180ms ease;
        }

        &::after {
          z-index: -1;
          background: radial-gradient(ellipse 12% 18% at 50% 50%, #ffffffa6, #d3fff773 35%, transparent 80%),
            radial-gradient(ellipse at 32% 18%, #ffffff99, transparent 42%), radial-gradient(ellipse at 65% 95%, #17246070, transparent 65%);
          background-size: 160% 160%, 100% 100%, 100% 100%;
          background-position: 75% 85%, 0 0, 0 0;
          background-repeat: no-repeat;
          box-shadow: inset 0 0 0 1px #ffffff52, inset 0 2px 3px #ffffff80, inset 0 -3px 6px #16305b73;
          animation: agentShine 3.2s linear infinite;
        }

        &:hover::before {
          filter: saturate(1.2);
        }

        &:hover {
          transform: translateY(-1px);
          border-color: #87f2eb99;
          box-shadow: inset 0 1px 0 #ffffff70;
        }

        &:active {
          transform: scale(0.95);
        }

        &:focus-visible {
          outline: 2px solid var(--el-color-primary);
          outline-offset: 3px;
        }

        .agentLogo {
          width: 24px;
          height: 24px;
          flex-shrink: 0;
          background: currentColor;
          mask-size: contain;
          mask-position: center;
          mask-repeat: no-repeat;
        }

        @media (prefers-reduced-motion: reduce) {
          transition: none;

          &::before,
          &::after {
            animation: none;
          }
        }
      }
    }
  }
}

@keyframes agentFlow {
  from {
    transform: rotate(0deg) scale(1);
  }
  25% {
    transform: rotate(90deg) scale(1.06, 1.02);
  }
  50% {
    transform: rotate(180deg) scale(1.02, 1.06);
  }
  75% {
    transform: rotate(270deg) scale(1.05, 1.03);
  }
  to {
    transform: rotate(360deg) scale(1);
  }
}

@keyframes agentShine {
  0%,
  100% {
    background-size: 160% 160%, 100% 100%, 100% 100%;
    background-position: 75% 85%, 0 0, 0 0;
  }
  12.5% {
    background-position: 40% 98%, 0 0, 0 0;
  }
  25% {
    background-size: 180% 140%, 100% 100%, 100% 100%;
    background-position: 10% 75%, 0 0, 0 0;
  }
  37.5% {
    background-position: 2% 40%, 0 0, 0 0;
  }
  50% {
    background-size: 160% 160%, 100% 100%, 100% 100%;
    background-position: 25% 10%, 0 0, 0 0;
  }
  62.5% {
    background-position: 60% 2%, 0 0, 0 0;
  }
  75% {
    background-size: 140% 180%, 100% 100%, 100% 100%;
    background-position: 95% 25%, 0 0, 0 0;
  }
  87.5% {
    background-position: 98% 60%, 0 0, 0 0;
  }
}
.helpMenu {
  display: flex;
  flex-direction: column;
  gap: 4px;

  .helpAction {
    justify-content: flex-start;
    margin-left: 0;
  }
}

.contactContent {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;

  .contactTip {
    margin: 0;
    color: var(--el-text-color-secondary);
    font-size: 12px;
    line-height: 1.7;
  }
}
</style>
