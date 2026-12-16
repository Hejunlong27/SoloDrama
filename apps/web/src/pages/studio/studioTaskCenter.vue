<template>
  <teleport to="body">
    <div v-if="modelValue" class="taskOverlay" @click.self="close">
      <section ref="drawerRef" class="taskDrawer" role="dialog" aria-modal="true" aria-label="任务中心" tabindex="-1">
        <header class="taskHeader">
          <div><span class="eyebrow">TASK CENTER</span><h2>任务中心</h2><p>统一查看媒体生成、Production 任务、进度、结果与成本。</p></div>
          <button type="button" class="closeButton" aria-label="关闭任务中心" @click="close"><icon-x :size="18" /></button>
        </header>
        <div class="taskSummary">
          <article v-for="item in summary" :key="item.label"><span>{{ item.label }}</span><strong>{{ item.value }}</strong><small>{{ item.hint }}</small></article>
        </div>
        <div class="taskToolbar">
          <div class="taskFilters"><button v-for="item in filters" :key="item.value" type="button" :class="{ active: filter === item.value }" @click="filter = item.value">{{ item.label }}<b>{{ filterCount(item.value) }}</b></button></div>
          <el-button :icon="IconRefresh" :loading="loading" @click="load">刷新</el-button>
        </div>
        <div class="taskList" v-loading="loading && !tasks.length">
          <article v-for="task in visibleTasks" :key="task.id" class="taskItem" :class="task.state">
            <div class="stateMark" aria-hidden="true"><component :is="stateIcon(task.state)" :size="17" /></div>
            <div class="taskBody">
              <div class="taskTitleRow"><strong>{{ task.title }}</strong><el-tag size="small" effect="plain" :type="stateTagType(task.state)">{{ stateLabel(task.state) }}</el-tag></div>
              <p>{{ task.kind }} · {{ task.providerId || '本地' }}{{ task.modelId ? ` / ${task.modelId}` : '' }}</p>
              <div class="taskMeta"><span>{{ formatTime(task.updatedAt) }}</span><span v-if="task.quote">{{ task.quote }}</span><span v-if="task.resultCount">{{ task.resultCount }} 个结果</span><code>{{ shortId(task.taskId) }}</code></div>
              <p v-if="task.error" class="taskError">{{ task.error }}</p>
            </div>
            <div class="taskActions"><button v-if="task.canCancel" type="button" :disabled="actionTaskId === task.id" @click="cancelTask(task)">取消</button><button v-if="task.canRetry" type="button" :disabled="actionTaskId === task.id" @click="retryTask(task)">{{ actionTaskId === task.id ? '处理中' : '重试' }}</button></div>
          </article>
          <div v-if="!loading && !visibleTasks.length" class="emptyTasks"><icon-checklist :size="34" /><strong>当前没有任务</strong><p>{{ filter === 'all' ? '项目还没有生成、渲染或导出任务。' : '这个筛选下没有任务。' }}</p></div>
        </div>
      </section>
    </div>
  </teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import axios from "axios";
import { ElButton, ElMessage, ElTag } from "element-plus";
import { IconAlertTriangle, IconCheck, IconChecklist, IconClock, IconLoader2, IconRefresh, IconRotateClockwise, IconX } from "@tabler/icons-vue";
import type { ProductionDocument } from "@solodrama/production";
import { projectStudioLocalizationTask, projectStudioMediaTask, projectStudioProductionJob, projectStudioSkillRun, sortStudioTasks, type StudioLocalizationTaskRecord, type StudioMediaTaskRecord, type StudioTask, type StudioTaskState } from "@solodrama/node-shared/studioTasks";
import { studioSkillRunsPath, type StudioSkillRun } from "@solodrama/node-shared/studioSkills";
import useWorkspaceFiles from "@/lib/workspaceFiles";
import http from "@/lib/http";
const visible = defineModel<boolean>({ default: false });
const props = defineProps<{ directory: string }>();
const loading = ref(false);
const tasks = ref<StudioTask[]>([]);
const filter = ref<"all" | "running" | "failed" | "history">("all");
const actionTaskId = ref("");
const drawerRef = ref<HTMLElement>();
let previousFocus: HTMLElement | null = null;
const productionRevision = ref(0);
const filters = [{ label: "全部", value: "all" as const }, { label: "进行中", value: "running" as const }, { label: "失败", value: "failed" as const }, { label: "历史", value: "history" as const }];
const visibleTasks = computed(() => tasks.value.filter(task => filter.value === "all" ? true : filter.value === "running" ? task.state === "running" || task.state === "queued" : filter.value === "failed" ? task.state === "failed" || task.state === "interrupted" || task.state === "needsReview" : ["succeeded", "cancelled", "failed", "needsReview"].includes(task.state)));
const summary = computed(() => [
  { label: "进行中", value: tasks.value.filter(task => task.state === "running" || task.state === "queued").length, hint: "正在执行或等待执行" },
  { label: "成功", value: tasks.value.filter(task => task.state === "succeeded").length, hint: "已完成的任务" },
  { label: "异常", value: tasks.value.filter(task => task.state === "failed" || task.state === "interrupted" || task.state === "needsReview").length, hint: "失败、结果未知或待处理" },
  { label: "结果", value: tasks.value.reduce((sum, task) => sum + (task.resultCount ?? 0), 0), hint: "已登记结果数量" },
]);
function filterCount(value: typeof filter.value) {
  return value === "all" ? tasks.value.length : value === "running" ? tasks.value.filter(task => task.state === "running" || task.state === "queued").length : value === "failed" ? tasks.value.filter(task => task.state === "failed" || task.state === "interrupted" || task.state === "needsReview").length : tasks.value.filter(task => ["succeeded", "cancelled", "failed", "needsReview"].includes(task.state)).length;
}
async function readStudioSkillRuns(directory: string) {
  const files = useWorkspaceFiles(directory);
  const { entries } = await files.list(".solodrama").catch(() => ({ entries: [] as { name: string; type: "file" | "directory" }[] }));
  if (!entries.some(entry => entry.name === "studioSkillRuns.json" && entry.type === "file")) return [];
  const value = await files.readJson<{ runs?: StudioSkillRun[] }>(studioSkillRunsPath);
  return Array.isArray(value.runs) ? value.runs : [];
}

async function readStudioLocalizationTasks(directory: string) {
  const files = useWorkspaceFiles(directory);
  const { entries } = await files.list(".solodrama").catch(() => ({ entries: [] as { name: string; type: "file" | "directory" }[] }));
  if (!entries.some(entry => entry.name === "localizationTasks.json" && entry.type === "file")) return [];
  const value = await files.readJson<{ tasks?: StudioLocalizationTaskRecord[] }>(".solodrama/localizationTasks.json");
  return Array.isArray(value.tasks) ? value.tasks : [];
}

async function load() {
  if (!props.directory || loading.value) return;
  loading.value = true;
  try {
    const [mediaResponse, production, skillRuns, localizationTasks] = await Promise.all([
      axios.get<{ code: number; data: StudioMediaTaskRecord[]; message?: string }>("/api/ai/media/tasks/list", { params: { directory: props.directory, limit: 500 }, headers: { "x-solodrama-workspace": "1" } }),
      http<ProductionDocument>({ method: "GET", url: "/api/production/get", params: { directory: props.directory } }),
      readStudioSkillRuns(props.directory),
      readStudioLocalizationTasks(props.directory),
    ]);
    if (mediaResponse.data.code !== 200 || !Array.isArray(mediaResponse.data.data)) throw new Error(mediaResponse.data.message || "读取媒体任务失败");
    productionRevision.value = production.revision;
    tasks.value = sortStudioTasks([
      ...mediaResponse.data.data.map(projectStudioMediaTask),
      ...production.generationJobs.map(projectStudioProductionJob),
      ...skillRuns.map(projectStudioSkillRun),
      ...localizationTasks.map(projectStudioLocalizationTask),
    ]);
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : "读取任务失败"); }
  finally { loading.value = false; }
}

async function cancelTask(task: StudioTask) {
  if (actionTaskId.value) return;
  actionTaskId.value = task.id;
  try {
    if (task.source === "media") await axios.post("/api/ai/media/tasks/cancel", { directory: props.directory, taskIds: [task.taskId] }, { headers: { "x-solodrama-workspace": "1" } });
    else await axios.post("/api/production/generation/cancel", { directory: props.directory, expectedRevision: productionRevision.value, taskIds: [task.taskId] }, { headers: { "x-solodrama-workspace": "1" } });
    ElMessage.success("已发送取消请求");
    await load();
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : "取消任务失败"); }
  finally { actionTaskId.value = ""; }
}
async function retryTask(task: StudioTask) {
  if (actionTaskId.value || task.source !== "media") return;
  actionTaskId.value = task.id;
  try {
    const { data } = await axios.post<{ code: number; data: { taskId: string }; message?: string }>("/api/ai/media/tasks/retry", { directory: props.directory, taskId: task.taskId }, { headers: { "x-solodrama-workspace": "1" } });
    if (data.code !== 200 || !data.data?.taskId) throw new Error(data.message || "重试任务失败");
    ElMessage.success("已创建新的生成任务");
    await load();
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : "重试任务失败"); }
  finally { actionTaskId.value = ""; }
}
function stateLabel(state: StudioTaskState) {
  return ({ queued: "等待中", running: "进行中", succeeded: "已完成", failed: "失败", cancelled: "已取消", interrupted: "待核对", needsReview: "待处理" })[state];
}
function stateTagType(state: StudioTaskState) {
  return state === "succeeded" ? "success" : state === "failed" || state === "interrupted" ? "danger" : state === "needsReview" ? "warning" : state === "running" ? "primary" : "info";
}
function stateIcon(state: StudioTaskState) {
  return state === "succeeded" ? IconCheck : state === "running" || state === "queued" ? IconLoader2 : state === "failed" || state === "interrupted" || state === "needsReview" ? IconAlertTriangle : IconClock;
}
function formatTime(value: number) { return new Date(value).toLocaleString("zh-CN", { hour12: false }); }
function shortId(value: string) { return value.length > 14 ? `${value.slice(0, 8)}…${value.slice(-4)}` : value; }
function close() { visible.value = false; }
let timer: ReturnType<typeof setInterval> | undefined;
function handleDialogKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") {
    event.preventDefault();
    close();
    return;
  }
  if (event.key !== "Tab" || !drawerRef.value) return;
  const items = [...drawerRef.value.querySelectorAll<HTMLElement>("button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled)")];
  if (!items.length) return;
  const first = items[0]!;
  const last = items.at(-1)!;
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
}
watch([visible, () => props.directory], ([open]) => {
  if (timer) { clearInterval(timer); timer = undefined; }
  document.removeEventListener("keydown", handleDialogKeydown);
  if (!open) {
    const focusTarget = previousFocus;
    previousFocus = null;
    void nextTick(() => focusTarget?.focus());
    return;
  }
  previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  document.addEventListener("keydown", handleDialogKeydown);
  void nextTick(() => drawerRef.value?.querySelector<HTMLElement>("button")?.focus());
  void load();
  timer = setInterval(() => { if (!loading.value && tasks.value.some(task => task.state === "running" || task.state === "queued")) void load(); }, 3000);
}, { immediate: true });
onBeforeUnmount(() => { if (timer) clearInterval(timer); document.removeEventListener("keydown", handleDialogKeydown); });
</script>

<style scoped lang="scss">
.taskOverlay { position: fixed; z-index: 3000; inset: 0; display: flex; justify-content: flex-end; background: #0009; backdrop-filter: blur(3px); }
.taskDrawer { display: flex; width: min(720px, 96vw); height: 100dvh; flex-direction: column; border-left: 1px solid #2a2a30; color: #f3f3f5; background: #111114; box-shadow: -24px 0 70px #0009; }
.taskHeader { display: flex; flex: 0 0 auto; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 22px 22px 16px; border-bottom: 1px solid #26262c; }.taskHeader h2 { margin: 4px 0 0; font-size: 22px; letter-spacing: -.03em; }.taskHeader p { margin: 6px 0 0; color: #85858b; font-size: 11px; }.eyebrow { color: #63b9ea; font-size: 9px; font-weight: 700; letter-spacing: .14em; }.closeButton { display: grid; width: 32px; height: 32px; place-items: center; border: 0; border-radius: 8px; color: #a5a5aa; background: transparent; cursor: pointer; }.closeButton:hover { color: #fff; background: #222227; }
.taskSummary { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; padding: 14px 22px; }.taskSummary article { display: grid; gap: 4px; padding: 12px; border: 1px solid #26262c; border-radius: 10px; background: #17171b; }.taskSummary span, .taskSummary small { color: #818187; font-size: 9px; }.taskSummary strong { font-size: 21px; }.taskToolbar { display: flex; flex: 0 0 auto; align-items: center; justify-content: space-between; gap: 12px; padding: 0 22px 12px; border-bottom: 1px solid #26262c; }.taskFilters { display: flex; gap: 4px; }.taskFilters button { display: flex; min-height: 30px; align-items: center; gap: 7px; padding: 0 10px; border: 0; border-radius: 7px; color: #929299; background: transparent; font: inherit; font-size: 10px; cursor: pointer; }.taskFilters button.active { color: #fff; background: #25252b; }.taskFilters b { color: #77777e; font-size: 9px; }.taskList { min-height: 0; flex: 1 1 auto; overflow: auto; padding: 14px 22px 60px; }.taskItem { display: grid; grid-template-columns: 34px minmax(0, 1fr) auto; gap: 12px; padding: 14px; border: 1px solid #26262c; border-radius: 11px; background: #17171b; }.taskItem + .taskItem { margin-top: 8px; }.stateMark { display: grid; width: 34px; height: 34px; place-items: center; border-radius: 9px; color: #9bd7ff; background: #202b34; }.taskItem.succeeded .stateMark { color: #61d39a; background: #1c2b24; }.taskItem.failed .stateMark, .taskItem.interrupted .stateMark { color: #ff8d8d; background: #332020; }.taskItem.running .stateMark svg { animation: spin 1s linear infinite; }.taskTitleRow { display: flex; align-items: center; gap: 8px; }.taskTitleRow strong { overflow: hidden; font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }.taskBody > p { margin: 5px 0 0; color: #85858b; font-size: 10px; }.taskMeta { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 8px; color: #74747b; font-size: 9px; }.taskMeta code { color: #9a9aa1; }.taskError { white-space: pre-wrap; overflow-wrap: anywhere; }.taskActions { display: flex; align-items: flex-start; gap: 5px; }.taskActions button { min-height: 28px; padding: 0 9px; border: 1px solid #303037; border-radius: 6px; color: #d2d2d7; background: #202025; font: inherit; font-size: 10px; cursor: pointer; }.taskActions button:hover { border-color: #46464e; }.emptyTasks { display: grid; min-height: 360px; place-items: center; align-content: center; gap: 8px; color: #84848a; text-align: center; }.emptyTasks strong { color: #dddde1; font-size: 14px; }.emptyTasks p { margin: 0; font-size: 10px; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (max-width: 700px) { .taskSummary { grid-template-columns: repeat(2, minmax(0, 1fr)); }.taskItem { grid-template-columns: 30px minmax(0, 1fr); }.taskActions { grid-column: 2; }.taskToolbar { align-items: flex-start; flex-direction: column; }.taskFilters { flex-wrap: wrap; } }
@media (prefers-reduced-motion: reduce) { .taskItem.running .stateMark svg { animation: none; } }

.taskOverlay { background: rgb(22 28 39 / 36%); }
.taskDrawer { border-left-color: var(--studio-border); color: var(--studio-text); background: var(--studio-surface); }
.taskHeader p, .taskSummary span, .taskSummary small, .taskFilters b, .taskBody > p, .taskMeta, .emptyTasks { color: var(--studio-text-muted); }
.eyebrow { color: var(--el-color-primary) !important; }
.closeButton { color: var(--studio-text-soft); }
.closeButton:hover { color: var(--studio-text); background: var(--studio-surface-muted); }
.taskSummary article, .taskItem { border-color: var(--studio-border); background: var(--studio-surface-soft); }
.taskFilters button { color: var(--studio-text-muted); }
.taskFilters button.active { color: var(--el-color-primary); background: var(--studio-primary-soft); }
.taskActions button { border-color: var(--studio-border); color: var(--studio-text-soft); background: var(--studio-surface); }
.taskActions button:hover { border-color: var(--el-color-primary); color: var(--el-color-primary); }
.stateMark { color: var(--el-color-primary); background: var(--studio-primary-soft); }
.taskItem.succeeded .stateMark { color: var(--studio-success); background: var(--el-color-success-light-9); }
.taskItem.failed .stateMark, .taskItem.interrupted .stateMark { color: var(--studio-danger); background: var(--el-color-danger-light-9); }
.emptyTasks strong { color: var(--studio-text); }
</style>
