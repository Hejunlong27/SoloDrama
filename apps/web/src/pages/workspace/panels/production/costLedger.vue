<template>
  <section class="costLedger" v-loading="loading">
    <header class="ledgerHeader">
      <div>
        <h2>项目成本台账</h2>
        <p>预算与项目预算流水由服务端统一维护；预估、预占、已结算、待核对和未知费用分列展示，不同币种不合并。</p>
      </div>
      <el-button :icon="IconRefresh" :loading="loading" @click="load">刷新台账</el-button>
    </header>

    <div v-if="currencies.length > 1" class="currencyTabs" role="tablist" aria-label="预算币种">
      <button v-for="item in currencies" :key="item.currency" type="button" :class="{ active: selectedCurrency === item.currency }" @click="selectCurrency(item.currency)">{{ item.currency }}</button>
    </div>

    <section v-if="activeSummary" class="metricGrid">
      <article>
        <span>项目预算</span>
        <strong :class="{ unset: activeSummary.limit === null }">{{ activeSummary.limit === null ? "未设置" : money(activeSummary.limit, activeSummary.currency) }}</strong>
        <small>{{ activeSummary.currency }} 独立限额</small>
      </article>
      <article>
        <span>已结算</span>
        <strong>{{ money(activeSummary.settled, activeSummary.currency) }}</strong>
        <small>旧账本已结算 {{ money(activeSummary.legacySettled, activeSummary.currency) }}</small>
      </article>
      <article class="estimate">
        <span>当前预占</span>
        <strong>{{ money(activeSummary.reserved, activeSummary.currency) }}</strong>
        <small>执行中与未知金额占位</small>
      </article>
      <article class="success">
        <span>可用预算</span>
        <strong :class="{ negative: activeSummary.overLimit }">{{ activeSummary.available === null ? "待核对" : money(activeSummary.available, activeSummary.currency) }}</strong>
        <small>预算减已结算与活动占用</small>
      </article>
      <article class="warning">
        <span>待核对费用</span>
        <strong>{{ money(activeSummary.pendingReview, activeSummary.currency) }}</strong>
        <small>{{ activeSummary.pendingReviewCount }} 项 · 保留预占不按 0 处理</small>
      </article>
      <article class="danger">
        <span>未知费用</span>
        <strong>{{ activeSummary.unknownCount }}</strong>
        <small>{{ activeSummary.unknownUnpricedCount }} 项未报价，未折算为 0</small>
      </article>
    </section>

    <div class="ledgerGrid">
      <div class="mainColumn">
        <section class="ledgerCard breakdownCard">
          <div class="sectionHeader">
            <div><h3>费用分解</h3><span>按当前币种与筛选条件统计预算操作，金额单位均为 {{ selectedCurrency }}</span></div>
          </div>
          <el-tabs v-model="breakdownTab">
            <el-tab-pane v-for="tab in breakdownTabs" :key="tab.value" :label="tab.label" :name="tab.value">
              <el-table :data="activeBreakdown" maxHeight="340" emptyText="当前币种还没有对应费用流水">
                <el-table-column label="对象" minWidth="220">
                  <template #default="{ row }">
                    <div class="twoLines"><strong>{{ row.label }}</strong><code>{{ shortId(row.key) }}</code></div>
                  </template>
                </el-table-column>
                <el-table-column label="操作数" width="80">
                  <template #default="{ row }">{{ row.operationCount }}</template>
                </el-table-column>
                <el-table-column label="预估" minWidth="120">
                  <template #default="{ row }">{{ money(row.estimated, row.currency) }}</template>
                </el-table-column>
                <el-table-column label="已结算" minWidth="120">
                  <template #default="{ row }">{{ money(row.settled, row.currency) }}</template>
                </el-table-column>
                <el-table-column label="预占" minWidth="120">
                  <template #default="{ row }">{{ money(row.reserved, row.currency) }}</template>
                </el-table-column>
                <el-table-column label="待核对" minWidth="120">
                  <template #default="{ row }">{{ money(row.pendingReview, row.currency) }}</template>
                </el-table-column>
                <el-table-column label="未知" width="80">
                  <template #default="{ row }">{{ row.unknownCount }} 项</template>
                </el-table-column>
              </el-table>
            </el-tab-pane>
          </el-tabs>
        </section>

        <section class="ledgerCard ledgerCardTable">
          <div class="sectionHeader">
            <div><h3>预算流水</h3><span>最近 {{ ledger.entries.length }} / {{ ledger.total }} 条 · 只读审计流水</span></div>
          </div>
          <el-table :data="ledger.entries" maxHeight="520" emptyText="当前项目还没有预算流水">
            <el-table-column label="时间" width="155">
              <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
            </el-table-column>
            <el-table-column label="类型" width="110">
              <template #default="{ row }">{{ operationTypeLabel(row.operationType) }}</template>
            </el-table-column>
            <el-table-column label="状态" width="105">
              <template #default="{ row }"><el-tag size="small" effect="plain" :type="statusType(row.status)">{{ statusLabel(row.status) }}</el-tag></template>
            </el-table-column>
            <el-table-column label="金额" minWidth="230">
              <template #default="{ row }">
                <div class="costLines">
                  <span v-if="row.estimatedAmount">预估 {{ money(row.estimatedAmount, row.currency) }}</span>
                  <span v-if="row.reservedAmount">预占 {{ money(row.reservedAmount, row.currency) }}</span>
                  <span v-if="row.settledAmount">结算 {{ money(row.settledAmount, row.currency) }}</span>
                  <span v-if="row.releasedAmount">释放 {{ money(row.releasedAmount, row.currency) }}</span>
                  <span v-if="!row.estimatedAmount && !row.reservedAmount && !row.settledAmount && !row.releasedAmount">{{ row.currency }} 金额待核对</span>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="供应商 / 模型" minWidth="180">
              <template #default="{ row }">
                <div class="twoLines"><strong>{{ row.provider || "未知供应商" }}</strong><span>{{ row.model || "未知模型" }}</span></div>
              </template>
            </el-table-column>
            <el-table-column label="关联" minWidth="250">
              <template #default="{ row }">
                <div class="linkLines">
                  <span v-if="row.batchId">批次 {{ shortId(row.batchId) }}</span>
                  <span v-if="row.attemptId">Attempt {{ shortId(row.attemptId) }}</span>
                  <span v-if="row.episodeId">分集 {{ shortId(row.episodeId) }}</span>
                  <span v-if="row.shotId">镜头 {{ shortId(row.shotId) }}</span>
                  <span v-if="row.generationJobId">生成任务 {{ shortId(row.generationJobId) }}</span>
                  <span v-if="row.mediaTaskId">媒体任务 {{ shortId(row.mediaTaskId) }}</span>
                  <span v-if="row.walletRequestId">钱包 {{ shortId(row.walletRequestId) }}</span>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="说明" minWidth="180">
              <template #default="{ row }"><span class="noteText">{{ row.note || row.error || row.operationId }}</span></template>
            </el-table-column>
          </el-table>
          <div class="pagination">
            <el-button size="small" :disabled="offset === 0 || loading" @click="previousPage">上一页</el-button>
            <span>{{ pageLabel }}</span>
            <el-button size="small" :disabled="offset + pageSize >= ledger.total || loading" @click="nextPage">下一页</el-button>
          </div>
        </section>
      </div>

      <aside class="ledgerCard sideCard">
        <h3>项目预算设置</h3>
        <div class="limitList">
          <span v-for="item in currencies" :key="item.currency">{{ item.currency }}：{{ item.limit === null ? "未设置" : money(item.limit, item.currency) }}</span>
        </div>
        <el-form labelPosition="top">
          <el-form-item label="币种"><el-input v-model="currencyDraft" maxlength="16" placeholder="例如 CNY、USD" /></el-form-item>
          <el-form-item label="项目总预算"><el-input v-model="budgetDraft" maxlength="32" placeholder="留空表示清除该币种上限" /></el-form-item>
          <el-form-item label="修改原因（可选）"><el-input v-model="budgetReason" maxlength="500" placeholder="用于预算历史记录" /></el-form-item>
          <el-button type="primary" :loading="savingBudget" style="width:100%" @click="saveBudget">保存预算</el-button>
        </el-form>
        <p class="hint">预算上限通过服务端更新接口提交，校验项目权限、revision 与历史记录；已保留 {{ historyCount }} 条预算调整记录。实际费用由任务、Wallet 和预算流水自动入账。</p>
        <el-divider />
        <h3>历史兼容</h3>
        <p class="hint">旧 budget.json 的 entries 保留只读：{{ legacyEntryCount }} 条，其中未知金额 {{ legacyUnknownCount }} 条。旧成本已计入汇总结算，不会被删除或覆盖。</p>
      </aside>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { IconRefresh } from "@tabler/icons-vue";
import type {
  ProjectBudgetBreakdownRow,
  ProjectBudgetBreakdowns,
  ProjectBudgetCurrencySummary,
  ProjectBudgetLedgerEntry,
  ProjectBudgetLedgerStatus,
  ProjectBudgetOperationType,
  ProjectBudgetSummary,
} from "@solodrama/production";
import http from "@/lib/http";

type BudgetView = {
  projectId: string;
  revision: number;
  updatedAt: number;
  primaryCurrency: string;
  legacyBudget: number | null;
  limits: { currency: string; amount: string }[];
  legacyEntryCount: number;
  ledgerEntryCount: number;
  historyCount: number;
  exists: boolean;
  summary: ProjectBudgetSummary;
};

type BudgetReport = {
  budget: BudgetView;
  summary: ProjectBudgetSummary;
  ledger: { total: number; offset: number; limit: number; entries: ProjectBudgetLedgerEntry[] };
  breakdowns: ProjectBudgetBreakdowns;
  legacyEntryCount: number;
  legacyUnknownCount: number;
};

type BreakdownTab = "episode" | "shot" | "asset" | "batch" | "attempt" | "providerModel" | "day";

const pageSize = 200;
const props = defineProps<{ directory: string }>();
const loading = ref(false);
const savingBudget = ref(false);
const report = ref<BudgetReport | null>(null);
const selectedCurrency = ref("CNY");
const currencyDraft = ref("CNY");
const budgetDraft = ref("");
const budgetReason = ref("");
const offset = ref(0);
const breakdownTab = ref<BreakdownTab>("episode");
const breakdownTabs: { value: BreakdownTab; label: string }[] = [
  { value: "episode", label: "分集" },
  { value: "shot", label: "镜头" },
  { value: "asset", label: "素材 / 生成任务" },
  { value: "batch", label: "父批次" },
  { value: "attempt", label: "Attempt 历史" },
  { value: "providerModel", label: "供应商 / 模型" },
  { value: "day", label: "时间" },
];

const budget = computed(() => report.value?.budget ?? null);
const currencies = computed<ProjectBudgetCurrencySummary[]>(() => budget.value?.summary.currencies ?? []);
const activeSummary = computed(() => currencies.value.find(item => item.currency === selectedCurrency.value) ?? currencies.value[0]);
const ledger = computed(() => report.value?.ledger ?? { total: 0, offset: 0, limit: pageSize, entries: [] as ProjectBudgetLedgerEntry[] });
const legacyEntryCount = computed(() => report.value?.legacyEntryCount ?? 0);
const legacyUnknownCount = computed(() => report.value?.legacyUnknownCount ?? 0);
const historyCount = computed(() => budget.value?.historyCount ?? 0);
const activeBreakdown = computed<ProjectBudgetBreakdownRow[]>(() => {
  const data = report.value?.breakdowns;
  if (!data) return [];
  const rows = breakdownTab.value === "episode" ? data.byEpisode
    : breakdownTab.value === "shot" ? data.byShot
      : breakdownTab.value === "asset" ? data.byAssetGeneration
        : breakdownTab.value === "batch" ? data.byBatch
          : breakdownTab.value === "attempt" ? data.byAttempt
            : breakdownTab.value === "providerModel" ? data.byProviderModel
              : data.byDay;
  return rows.filter(row => row.currency === selectedCurrency.value);
});
const pageLabel = computed(() => {
  const total = ledger.value.total;
  if (!total) return "0 条";
  const start = offset.value + 1;
  const end = Math.min(offset.value + pageSize, total);
  return `${start}–${end} / ${total} 条`;
});

function formatDecimal(value: string) {
  const [whole, fraction = ""] = value.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const trimmed = fraction.replace(/0+$/, "");
  return trimmed ? `${grouped}.${trimmed}` : grouped;
}

function money(value: string | null | undefined, unit = selectedCurrency.value) {
  return value === null || value === undefined ? "未设置" : `${unit} ${formatDecimal(value)}`;
}

function formatTime(value: number) {
  return Number.isFinite(value) && value > 0 ? new Date(value).toLocaleString("zh-CN", { hour12: false }) : "-";
}

function shortId(value: string) {
  return value.length > 16 ? `${value.slice(0, 8)}…${value.slice(-4)}` : value;
}

function operationTypeLabel(value: ProjectBudgetOperationType) {
  return ({
    mediaTask: "媒体任务",
    productionMedia: "Production 媒体",
    episodeVideo: "整集逐镜",
    longVideo: "长视频",
    canvasMedia: "Canvas 媒体",
    agentMedia: "Agent 媒体",
    textModel: "文本模型",
    other: "其他",
  } as Record<ProjectBudgetOperationType, string>)[value] ?? value;
}

function statusLabel(value: ProjectBudgetLedgerStatus) {
  return ({
    estimated: "已预估",
    reserved: "已预占",
    settled: "已结算",
    released: "已释放",
    pendingReview: "待核对",
    unknown: "未知",
    reversed: "已冲正",
  } as Record<ProjectBudgetLedgerStatus, string>)[value] ?? value;
}

function statusType(value: ProjectBudgetLedgerStatus) {
  if (value === "settled") return "success";
  if (value === "pendingReview") return "warning";
  if (value === "unknown" || value === "reversed") return "danger";
  if (value === "reserved") return "primary";
  return "info";
}

function syncDraft() {
  const summary = activeSummary.value;
  currencyDraft.value = summary?.currency ?? (selectedCurrency.value || "CNY");
  budgetDraft.value = summary?.limit ?? "";
}

function selectCurrency(currency: string) {
  if (selectedCurrency.value === currency) return;
  selectedCurrency.value = currency;
  offset.value = 0;
  const summary = currencies.value.find(item => item.currency === currency);
  currencyDraft.value = currency;
  budgetDraft.value = summary?.limit ?? "";
  void load();
}

async function requestLedger(currency: string) {
  return http<BudgetReport>({
    method: "GET",
    url: "/api/production/budget/ledger",
    params: { directory: props.directory, currency, limit: pageSize, offset: offset.value },
  });
}

async function load() {
  if (!props.directory || loading.value) return;
  loading.value = true;
  try {
    let result = await requestLedger(selectedCurrency.value);
    if (!result.budget.summary.currencies.some(item => item.currency === selectedCurrency.value)) {
      selectedCurrency.value = result.budget.primaryCurrency || result.budget.summary.currencies[0]?.currency || "CNY";
      result = await requestLedger(selectedCurrency.value);
    }
    report.value = result;
    syncDraft();
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "读取成本台账失败");
  } finally {
    loading.value = false;
  }
}

async function saveBudget() {
  if (!props.directory || savingBudget.value || !budget.value) return;
  const currency = currencyDraft.value.trim().toUpperCase();
  if (!/^[A-Za-z0-9._-]+$/.test(currency)) {
    ElMessage.warning("请输入有效币种代码，例如 CNY 或 USD");
    return;
  }
  const amount = budgetDraft.value.trim();
  if (amount && !/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/.test(amount)) {
    ElMessage.warning("预算金额需为非负数字，最多保留 6 位小数");
    return;
  }
  savingBudget.value = true;
  try {
    await http<{ budget: BudgetView; summary: ProjectBudgetSummary; changed: boolean }>({
      method: "PUT",
      url: "/api/production/budget/update",
      data: {
        directory: props.directory,
        expectedRevision: budget.value.revision,
        currency,
        limits: [{ currency, amount: amount || null }],
        ...(budgetReason.value.trim() ? { reason: budgetReason.value.trim() } : {}),
      },
    });
    ElMessage.success("项目预算已保存");
    selectedCurrency.value = currency;
    offset.value = 0;
    budgetReason.value = "";
    await load();
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "保存预算失败");
  } finally {
    savingBudget.value = false;
  }
}

function previousPage() {
  if (offset.value === 0 || loading.value) return;
  offset.value = Math.max(0, offset.value - pageSize);
  void load();
}

function nextPage() {
  if (offset.value + pageSize >= ledger.value.total || loading.value) return;
  offset.value += pageSize;
  void load();
}

watch(() => props.directory, () => {
  report.value = null;
  selectedCurrency.value = "CNY";
  offset.value = 0;
  void load();
});
onMounted(load);
</script>

<style scoped lang="scss">
.costLedger {
  display: grid;
  gap: 14px;

  .ledgerHeader {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;

    h2, p { margin: 0; }
    p { margin-top: 6px; color: var(--el-text-color-secondary); font-size: 11px; line-height: 1.6; }
  }

  .currencyTabs {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;

    button {
      min-height: 30px;
      padding: 0 12px;
      border: 1px solid var(--el-border-color);
      border-radius: 8px;
      color: var(--el-text-color-regular);
      background: var(--el-bg-color);
      cursor: pointer;

      &.active {
        border-color: var(--el-color-primary);
        color: var(--el-color-primary);
        background: var(--el-color-primary-light-9);
      }
    }
  }

  .metricGrid {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 9px;

    article {
      display: grid;
      gap: 5px;
      padding: 13px;
      border: 1px solid var(--el-border-color-light);
      border-radius: 10px;
      background: var(--el-bg-color-overlay);
    }

    span, small { color: var(--el-text-color-secondary); font-size: 10px; }
    strong { font-size: 18px; font-variant-numeric: tabular-nums; }
    .unset, .warning strong { color: var(--el-color-warning); }
    .estimate strong { color: var(--el-color-primary); }
    .success strong { color: var(--el-color-success); }
    .danger strong { color: var(--el-color-danger); }
    .negative { color: var(--el-color-danger) !important; }
  }

  .ledgerGrid {
    display: grid;
    grid-template-columns: minmax(0, 1.5fr) minmax(300px, .5fr);
    gap: 14px;
    align-items: start;
  }

  .mainColumn { display: grid; gap: 14px; min-width: 0; }

  .ledgerCard {
    padding: 14px;
    border: 1px solid var(--el-border-color-light);
    border-radius: 12px;
    background: var(--el-bg-color-overlay);
  }

  .sectionHeader {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 12px;

    h3, span { margin: 0; }
    h3 { font-size: 14px; }
    span { display: block; margin-top: 4px; color: var(--el-text-color-secondary); font-size: 10px; }
  }

  .twoLines {
    display: grid;
    gap: 3px;
    min-width: 0;

    strong, span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    strong { font-size: 11px; }
    span { color: var(--el-text-color-secondary); font-size: 9px; }
    code { color: var(--el-text-color-placeholder); font-size: 9px; }
  }

  .costLines, .linkLines {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 8px;
    color: var(--el-text-color-secondary);
    font-size: 10px;
    line-height: 1.5;
  }

  .noteText { display: block; overflow: hidden; color: var(--el-text-color-secondary); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }

  .pagination {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 10px;
    margin-top: 12px;
    color: var(--el-text-color-secondary);
    font-size: 10px;
  }

  .sideCard {
    h3 { margin: 0 0 12px; font-size: 14px; }
    .limitList { display: grid; gap: 4px; margin-bottom: 12px; color: var(--el-text-color-secondary); font-size: 10px; }
    .hint { margin: 10px 0 0; color: var(--el-text-color-secondary); font-size: 10px; line-height: 1.6; }
  }

  @media (max-width: 1200px) {
    .metricGrid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .ledgerGrid { grid-template-columns: 1fr; }
  }

  @media (max-width: 700px) {
    .metricGrid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .ledgerHeader { flex-direction: column; }
  }
}
</style>
