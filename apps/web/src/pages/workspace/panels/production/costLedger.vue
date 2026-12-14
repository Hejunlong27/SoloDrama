<template>
  <section class="costLedger" v-loading="loading">
    <header class="ledgerHeader">
      <div><h2>项目成本台账</h2><p>预算来自 .solodrama/budget.json；供应商报价用于预估，实际入账独立核验，未报价不按 0 计算。</p></div>
      <el-button :loading="loading" @click="load">刷新台账</el-button>
    </header>

    <section class="metricGrid">
      <article><span>项目预算</span><strong>{{ budget === null ? "未设置" : money(budget, currency) }}</strong><small>可在右侧设置</small></article>
      <article><span>已核验支出</span><strong>{{ money(spent, currency) }}</strong><small>{{ entries.filter(entry => entry.amount !== null).length }} 条核验记录</small></article>
      <article class="estimate"><span>已知报价 / 预估</span><strong>{{ money(quoteSum, currency) }}</strong><small>{{ quoteCount }} 条有报价</small></article>
      <article><span>剩余可用</span><strong>{{ budget === null ? "未设置" : money(budget - spent - quoteSum, currency) }}</strong><small>预算减核验与已知预估</small></article>
      <article class="warning"><span>未报价任务</span><strong>{{ unknownQuoteCount }}</strong><small>金额未知，未计为 0</small></article>
    </section>

    <div class="ledgerGrid">
      <section class="ledgerCard tasksCard">
        <div class="sectionHeader"><div><h3>任务与费用</h3><span>最近 {{ tasks.length }} 条 · 实时读取媒体任务</span></div><el-button size="small" @click="load">刷新</el-button></div>
        <el-table :data="tasks" maxHeight="520" emptyText="当前项目还没有生成任务">
          <el-table-column label="时间" width="150"><template #default="{ row }">{{ formatTime(row.createdAt) }}</template></el-table-column>
          <el-table-column label="类型" width="72"><template #default="{ row }">{{ mediaTypeLabel(row.mediaType) }}</template></el-table-column>
          <el-table-column label="供应商 / 模型" minWidth="220"><template #default="{ row }"><div class="twoLines"><strong>{{ row.providerId || "未知供应商" }}</strong><span>{{ row.modelId || "未知模型" }}</span></div></template></el-table-column>
          <el-table-column label="供应商报价" width="140"><template #default="{ row }"><span :class="{ muted: parseAmount(row.quote?.price) === null }">{{ row.quote?.price || "未报价" }}</span></template></el-table-column>
          <el-table-column label="实际入账" width="110"><template #default="{ row }"><span>{{ actualCost(row.taskId) === null ? "待核验" : money(actualCost(row.taskId)!, currency) }}</span></template></el-table-column>
          <el-table-column label="状态" width="90"><template #default="{ row }"><el-tag size="small" :type="stateType(row.state)">{{ stateLabel(row.state) }}</el-tag></template></el-table-column>
          <el-table-column label="任务" minWidth="220"><template #default="{ row }"><div class="twoLines task"><code>{{ row.taskId }}</code><span>{{ row.prompt || row.canvasPath || row.nodeId || "无任务说明" }}</span></div></template></el-table-column>
        </el-table>
      </section>

      <aside class="ledgerCard sideCard">
        <h3>预算与成本设置</h3>
        <el-form labelPosition="top">
          <el-form-item label="项目预算"><el-input-number v-model="budgetDraft" :min="0" :precision="2" :step="100" controlsPosition="right" style="width:100%" /></el-form-item>
          <el-form-item label="币种"><el-input v-model="currencyDraft" maxlength="16" /></el-form-item>
          <el-button type="primary" :loading="savingBudget" style="width:100%" @click="saveBudget">保存预算</el-button>
        </el-form>
        <el-divider />
        <h3>记录实际支出</h3>
        <el-form labelPosition="top">
          <el-form-item label="金额"><el-input-number v-model="entryForm.amount" :min="0.01" :precision="4" controlsPosition="right" style="width:100%" /></el-form-item>
          <el-form-item label="类别"><el-input v-model="entryForm.category" placeholder="image / video / audio" /></el-form-item>
          <el-form-item label="任务 ID（可选）"><el-input v-model="entryForm.taskId" /></el-form-item>
          <el-form-item label="备注"><el-input v-model="entryForm.note" type="textarea" :rows="2" /></el-form-item>
          <el-button :disabled="!entryForm.amount" style="width:100%" @click="recordEntry">写入核验条目</el-button>
        </el-form>
        <p class="hint">成本条目只新增，不做自动回滚或静默删除。需要更正时由用户明确处理。</p>
      </aside>
    </div>
  </section>
</template>

<script setup lang="ts">
import axios from "axios";
import { computed, onMounted, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import useWorkspaceFiles from "@/lib/workspaceFiles";

type BudgetEntry = { id: string; amount: number | null; currency: string; category: string; provider?: string; model?: string; taskId?: string; note?: string; createdAt: string };
type BudgetFile = { currency: string; budget: number | null; entries: BudgetEntry[] };
type TaskRecord = { taskId: string; state: string; mediaType: "image" | "video" | "audio"; providerId?: string; modelId?: string; prompt?: string; nodeId?: string; canvasPath?: string; quote?: { price: string; tips: string; capturedAt: number }; quoteError?: string; createdAt: number; updatedAt: number };
const props = defineProps<{ directory: string }>();
const loading = ref(false);
const savingBudget = ref(false);
const budgetFile = ref<BudgetFile>({ currency: "CNY", budget: null, entries: [] });
const tasks = ref<TaskRecord[]>([]);
const budgetDraft = ref<number | null>(null);
const currencyDraft = ref("CNY");
const entryForm = ref({ amount: 0, category: "image", taskId: "", note: "" });
const currency = computed(() => budgetFile.value.currency || "CNY");
const budget = computed(() => budgetFile.value.budget);
const entries = computed(() => budgetFile.value.entries);
const spent = computed(() => entries.value.reduce((sum, entry) => sum + (entry.amount ?? 0), 0));
const quoteValues = computed(() => tasks.value.map(task => parseAmount(task.quote?.price)).filter((value): value is number => value !== null));
const quoteSum = computed(() => quoteValues.value.reduce((sum, value) => sum + value, 0));
const quoteCount = computed(() => quoteValues.value.length);
const unknownQuoteCount = computed(() => tasks.value.length - quoteCount.value);
const costsByTask = computed(() => new Map(entries.value.filter(entry => entry.taskId && entry.amount !== null).map(entry => [entry.taskId!, entry.amount!])));
function parseAmount(value?: string) {
  if (!value) return null;
  const match = value.replaceAll(",", "").match(/(?:¥|CNY|RMB)?\s*(\d+(?:\.\d+)?)/i);
  return match ? Number(match[1]) : null;
}
function money(value: number, unit: string) { return `${new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 4 }).format(value)} ${unit}`; }
function formatTime(value: number) { return Number.isFinite(value) ? new Date(value).toLocaleString() : "-"; }
function actualCost(taskId: string) { return costsByTask.value.get(taskId) ?? null; }
function mediaTypeLabel(value: TaskRecord["mediaType"]) { return ({ image: "图片", video: "视频", audio: "音频" })[value]; }
function stateLabel(value: string) { return ({ running: "运行中", interrupted: "待恢复", succeeded: "成功", failed: "失败", cancelled: "已取消" } as Record<string, string>)[value] ?? value; }
function stateType(value: string) { return value === "succeeded" ? "success" : value === "failed" || value === "cancelled" ? "danger" : value === "interrupted" ? "warning" : "info"; }
function normalizeBudget(value: unknown): BudgetFile {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const rawEntries = Array.isArray(source.entries) ? source.entries : [];
  return {
    currency: typeof source.currency === "string" && source.currency.trim() ? source.currency : "CNY",
    budget: typeof source.budget === "number" && Number.isFinite(source.budget) ? source.budget : null,
    entries: rawEntries.flatMap(value => {
      if (!value || typeof value !== "object" || Array.isArray(value)) return [];
      const item = value as Record<string, unknown>;
      if (typeof item.id !== "string" || typeof item.category !== "string" || typeof item.createdAt !== "string") return [];
      return [{ id: item.id, amount: typeof item.amount === "number" ? item.amount : null, currency: typeof item.currency === "string" ? item.currency : "CNY", category: item.category, provider: typeof item.provider === "string" ? item.provider : undefined, model: typeof item.model === "string" ? item.model : undefined, taskId: typeof item.taskId === "string" ? item.taskId : undefined, note: typeof item.note === "string" ? item.note : undefined, createdAt: item.createdAt }];
    }),
  };
}
async function load() {
  if (!props.directory || loading.value) return;
  loading.value = true;
  try {
    const files = useWorkspaceFiles(props.directory);
    const directoryEntries = await files.list(".solodrama").then(result => result.entries).catch(() => []);
    const raw = directoryEntries.some(entry => entry.name === "budget.json" && entry.type === "file") ? await files.readJson<unknown>(".solodrama/budget.json") : null;
    budgetFile.value = raw ? normalizeBudget(raw) : { currency: "CNY", budget: null, entries: [] };
    budgetDraft.value = budgetFile.value.budget;
    currencyDraft.value = budgetFile.value.currency;
    const { data } = await axios.get<{ code: number; data: TaskRecord[]; message?: string }>("/api/ai/media/tasks/list", { params: { directory: props.directory, limit: 500 }, headers: { "x-solodrama-workspace": "1" } });
    if (data.code !== 200 || !Array.isArray(data.data)) throw new Error(data.message || "读取任务台账失败");
    tasks.value = data.data;
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : "读取成本台账失败"); }
  finally { loading.value = false; }
}
async function saveBudget() {
  if (savingBudget.value) return;
  savingBudget.value = true;
  try {
    const files = useWorkspaceFiles(props.directory);
    budgetFile.value = { ...budgetFile.value, budget: budgetDraft.value, currency: currencyDraft.value.trim() || "CNY" };
    await files.writeJson(".solodrama/budget.json", budgetFile.value);
    ElMessage.success("项目预算已保存");
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : "保存预算失败"); }
  finally { savingBudget.value = false; }
}
async function recordEntry() {
  if (!entryForm.value.amount) return;
  const files = useWorkspaceFiles(props.directory);
  const entry: BudgetEntry = { id: crypto.randomUUID(), amount: entryForm.value.amount, currency: currency.value, category: entryForm.value.category || "other", taskId: entryForm.value.taskId || undefined, note: entryForm.value.note || undefined, createdAt: new Date().toISOString() };
  budgetFile.value = { ...budgetFile.value, entries: [...budgetFile.value.entries, entry] };
  try { await files.writeJson(".solodrama/budget.json", budgetFile.value); entryForm.value = { amount: 0, category: "image", taskId: "", note: "" }; ElMessage.success("已写入核验成本"); }
  catch (error) { ElMessage.error(error instanceof Error ? error.message : "写入成本失败"); }
}
watch(() => props.directory, load);
onMounted(load);
</script>

<style scoped lang="scss">
.costLedger { display: grid; gap: 14px; }.ledgerHeader { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }.ledgerHeader h2, .ledgerHeader p { margin: 0; }.ledgerHeader p { margin-top: 6px; color: var(--el-text-color-secondary); font-size: 11px; line-height: 1.6; }.metricGrid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 9px; }.metricGrid article { display: grid; gap: 5px; padding: 13px; border: 1px solid var(--el-border-color-light); border-radius: 10px; background: var(--el-bg-color-overlay); }.metricGrid span, .metricGrid small { color: var(--el-text-color-secondary); font-size: 10px; }.metricGrid strong { font-size: 20px; font-variant-numeric: tabular-nums; }.metricGrid .estimate strong { color: var(--el-color-warning); }.metricGrid .warning strong { color: var(--el-color-danger); }.ledgerGrid { display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(300px, .55fr); gap: 14px; align-items: start; }.ledgerCard { padding: 14px; border: 1px solid var(--el-border-color-light); border-radius: 12px; background: var(--el-bg-color-overlay); }.tasksCard { min-width: 0; }.sideCard h3 { margin: 0 0 12px; font-size: 14px; }.sectionHeader { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; margin-bottom: 12px; }.sectionHeader h3, .sectionHeader span { margin: 0; }.sectionHeader h3 { font-size: 14px; }.sectionHeader span { display: block; margin-top: 4px; color: var(--el-text-color-secondary); font-size: 10px; }.twoLines { display: grid; gap: 3px; min-width: 0; }.twoLines strong { overflow: hidden; font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }.twoLines span { overflow: hidden; color: var(--el-text-color-secondary); font-size: 9px; text-overflow: ellipsis; white-space: nowrap; }.twoLines.task code { font-size: 9px; }.muted { color: var(--el-text-color-placeholder); }.hint { margin: 10px 0 0; color: var(--el-text-color-secondary); font-size: 10px; line-height: 1.6; }@media (max-width: 1100px) { .metricGrid { grid-template-columns: repeat(2, minmax(0, 1fr)); }.ledgerGrid { grid-template-columns: 1fr; } }@media (max-width: 700px) { .metricGrid { grid-template-columns: 1fr; }.ledgerHeader { flex-direction: column; } }
</style>
