<template>
  <div class="shortDramaWorkbench" :class="{ agentOpen: agentVisible }">
    <div v-if="loading" class="workbenchState" v-loading="true">
      <span>正在打开短剧工作台</span>
    </div>
    <div v-else-if="error" class="workbenchState workbenchError">
      <strong>无法打开短剧工作台</strong>
      <p>{{ error }}</p>
      <div class="workbenchStateActions">
        <button type="button" @click="goStudio">返回工作室</button>
        <button type="button" class="primary" @click="openProject">重试</button>
      </div>
    </div>
    <template v-else>
      <productionPanel
        ref="panelRef"
        :directory="directory"
        :standalone="true"
        :initialSection="initialSection"
        :captureSelection="captureSelection"
        :openAgent="openAgent"
        :openTasks="openTasks"
        @openCanvas="openCanvas"
        @sectionChange="handleSectionChange" />
      <studioTaskCenter v-model="taskCenterVisible" :directory="directory" />
      <aside v-if="agentVisible" class="agentDock" aria-label="短剧 Agent">
        <button class="agentCollapse" type="button" aria-label="收起 Agent" @click="agentVisible = false">
          <icon-layout-sidebar-right :size="17" />
        </button>
        <agent v-model="agentVisible" studioKind="shortDrama" :studioScene="agentScene" @event="handleAgentEvent" />
      </aside>
    </template>
  </div>
</template>
<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref, watch } from "vue";
import { onBeforeRouteLeave, useRoute, useRouter } from "vue-router";
import { IconLayoutSidebarRight } from "@tabler/icons-vue";
import type { AgentEvent } from "@solodrama/server/agent/types";
import { useWorkspaceStore, type Project } from "@/stores/workspace";
import { openStudioProject } from "@/lib/studioProject";
import agent from "@/components/agent/index.vue";
import productionPanel from "@/pages/workspace/panels/production/productionPanel.vue";
import studioTaskCenter from "./studioTaskCenter.vue";

const props = defineProps<{ project: Project; initialSection?: string }>();
const route = useRoute();
const router = useRouter();
const workspaceStore = useWorkspaceStore();
const panelRef = ref<InstanceType<typeof productionPanel>>();
const openedProject = ref<Project>(props.project);
const activeSection = ref(props.initialSection || "script");
const captureSelection = computed(() => ({
  ...(Number.isInteger(Number(route.query.episode)) ? { episodeNumber: Number(route.query.episode) } : {}),
  ...(Number.isInteger(Number(route.query.shot)) ? { shotNumber: Number(route.query.shot) } : {}),
  ...(typeof route.query.entity === "string" && route.query.entity.trim() ? { entityName: route.query.entity.trim() } : {}),
}));
const agentVisible = ref(false);
const taskCenterVisible = ref(false);
const loading = ref(true);
const error = ref("");
let panelSyncTimer: ReturnType<typeof setTimeout> | undefined;
let pendingDocumentSync = false;

const directory = computed(() => workspaceStore.project?.directory || openedProject.value.directory);
const sceneBySection: Record<string, string> = {
  overview: "script",
  script: "script",
  assets: "assets",
  characters: "assets",
  props: "assets",
  locations: "assets",
  storyboard: "storyboard",
  timeline: "production",
  cost: "production",
  review: "production",
  canvas: "director",
  canvasSources: "director",
};
const agentScene = computed(() => sceneBySection[activeSection.value] || "script");

function goStudio() {
  void router.replace("/studio");
}

async function openProject() {
  loading.value = true;
  error.value = "";
  try {
    const projectId = String(route.params.projectId || props.project.id || "");
    if (!projectId) throw new Error("项目 ID 缺失");
    openedProject.value = await openStudioProject(projectId);
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "短剧工作台打开失败";
  } finally {
    loading.value = false;
  }
}

function openAgent() {
  agentVisible.value = true;
}
function openTasks() {
  taskCenterVisible.value = true;
}

function openCanvas() {
  const projectId = String(route.params.projectId || props.project.id || "");
  if (!projectId) return;
  void router.push(`/studio/project/${projectId}/canvas`);
}

function handleSectionChange(section: string) {
  activeSection.value = section;
  const projectId = String(route.params.projectId || props.project.id || "");
  if (!projectId) return;
  const target = `/studio/project/${projectId}/${section}`;
  if (route.path !== target) void router.replace(target);
}

function schedulePanelSync(syncDocuments = false, delay = 400) {
  if (syncDocuments) pendingDocumentSync = true;
  if (panelSyncTimer) clearTimeout(panelSyncTimer);
  panelSyncTimer = setTimeout(() => {
    const syncDocs = pendingDocumentSync;
    pendingDocumentSync = false;
    panelSyncTimer = undefined;
    void panelRef.value?.syncExternal(syncDocs);
  }, delay);
}

function handleAgentEvent(event: AgentEvent) {
  if (event.type === "subAgentEvent") { handleAgentEvent(event.event); return; }
  // ACT: 工具完成后立即同步 Production 索引；整轮结束后再做一次项目文档回填，避免等待 5 秒轮询或工作台停留在旧内容。
  if (event.type === "done" || event.type === "error") schedulePanelSync(true, 200);
  else if (event.type === "tool" && event.tool.status !== "running") schedulePanelSync(false, 400);
}

watch(() => props.initialSection, section => {
  if (section) activeSection.value = section;
});

onBeforeRouteLeave(async () => {
  const saved = await panelRef.value?.flushSave();
  return saved !== false;
});
onMounted(() => { void openProject(); });
onScopeDispose(() => {
  if (panelSyncTimer) clearTimeout(panelSyncTimer);
});
</script>
<style scoped lang="scss">
.shortDramaWorkbench { display: grid; height: 100dvh; min-height: 0; grid-template-columns: minmax(0, 1fr); overflow: hidden; background: var(--studio-bg); }
.shortDramaWorkbench.agentOpen { grid-template-columns: minmax(0, 1fr) 384px; }
.shortDramaWorkbench > :deep(.productionPage) { min-width: 0; min-height: 0; }
.agentDock { position: relative; min-width: 0; min-height: 0; overflow: hidden; border-left: 1px solid var(--studio-border); background: var(--studio-surface); }
.agentDock :deep(.agent) { width: 100%; height: 100%; border: 0; border-radius: 0; color: var(--studio-text); background: var(--studio-surface); }
.agentCollapse { position: absolute; z-index: 4; top: 14px; right: 14px; display: grid; width: 28px; height: 28px; place-items: center; border: 0; border-radius: 8px; color: var(--studio-text-muted); background: transparent; cursor: pointer; }
.agentCollapse:hover { color: var(--studio-text); background: var(--studio-surface-muted); }
.workbenchState { display: grid; min-height: 100dvh; place-items: center; align-content: center; gap: 10px; padding: 24px; color: var(--studio-text-muted); background: var(--studio-bg); text-align: center; }
.workbenchError strong { color: var(--studio-text); font-size: 16px; }
.workbenchError p { max-width: 520px; margin: 0 0 8px; line-height: 1.7; overflow-wrap: anywhere; }
.workbenchStateActions { display: flex; gap: 8px; }
.workbenchStateActions button { min-height: 34px; padding: 0 14px; border: 1px solid var(--studio-border); border-radius: 8px; color: var(--studio-text-soft); background: var(--studio-surface); font: inherit; cursor: pointer; }
.workbenchStateActions button:hover { border-color: var(--el-color-primary); color: var(--el-color-primary); }
.workbenchStateActions button.primary { border-color: var(--el-color-primary); color: #fff; background: var(--el-color-primary); }
@media (max-width: 1180px) {
  .shortDramaWorkbench.agentOpen { grid-template-columns: minmax(0, 1fr); }
  .agentDock { position: fixed; z-index: 20; inset: 0 0 0 auto; width: min(400px, 94vw); box-shadow: -18px 0 40px rgb(31 43 64 / 18%); }
}
@media (prefers-reduced-motion: reduce) { .agentCollapse { transition: none; } }
</style>