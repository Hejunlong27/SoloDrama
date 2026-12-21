<template>
  <section
    v-if="hasCostRule"
    class="budgetControl nodrag nopan"
    :class="{ missing: costLimitMissing || projectBudgetMissing, over: overBudget }"
    @pointerdown.stop
    @mousedown.stop
    @dblclick.stop
    @keydown.stop>
    <div class="budgetLead">
      <icon-wallet :size="18" aria-hidden="true" />
      <div>
        <strong>生成预算</strong>
        <small>{{ budgetHint }}</small>
      </div>
    </div>
    <label class="budgetField">
      <span>单任务上限</span>
      <el-input-number
        :modelValue="taskLimit"
        :min="0.01"
        :max="10000"
        :precision="4"
        :step="0.1"
        :controls="false"
        :disabled="disabled"
        aria-label="单任务费用上限"
        @update:modelValue="updateTaskLimit" />
      <em>CNY</em>
    </label>
    <label class="budgetField">
      <span>项目总预算</span>
      <el-input-number
        v-model="budgetDraft"
        :min="0"
        :precision="2"
        :step="100"
        :controls="false"
        :disabled="disabled || saving"
        aria-label="项目总预算"
        @change="saveProjectBudget" />
      <em>{{ currency }}</em>
    </label>
    <div class="budgetStats" role="status">
      <span>已结算 {{ money(settledText) }}</span>
      <strong v-if="remainingText !== null" :class="{ negative: overBudget }">剩余 {{ money(remainingText) }}</strong>
      <strong v-else class="unset">总预算未设置或待核对</strong>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, inject, onMounted, ref, watch } from "vue";
import { ElInputNumber, ElMessage } from "element-plus";
import { IconWallet } from "@tabler/icons-vue";
import type { NodeMediaModel } from "@solodrama/nodes-scaffold/runtime";

type BudgetCurrencySummary = {
  currency: string;
  limit: string | null;
  reserved: string;
  settled: string;
  legacySettled: string;
  pendingReview: string;
  available: string | null;
  overLimit: boolean;
  unknownCount: number;
};

type BudgetView = {
  revision: number;
  primaryCurrency: string;
  legacyBudget: number | null;
  limits: { currency: string; amount: string }[];
  summary: {
    currencies: BudgetCurrencySummary[];
  };
};

type BudgetEnvelope<T> = {
  code: number;
  data: T | null;
  message?: string;
};

type BudgetUpdateResult = {
  budget: BudgetView;
};

const props = defineProps<{ model?: NodeMediaModel; disabled?: boolean }>();
const other = defineModel<Record<string, unknown>>("other", { required: true });
const getDirectory = inject<(() => string) | undefined>("workspaceDirectory", undefined);
const budgetView = ref<BudgetView | null>(null);
const budgetDraft = ref<number | undefined>();
const saving = ref(false);
const currency = computed(() => budgetView.value?.primaryCurrency || "CNY");
const hasCostRule = computed(() => (props.model?.rules ?? []).some(rule => rule && typeof rule === "object" && (rule as Record<string, unknown>).field === "confirmedMaxCost"));
const taskLimit = computed(() => {
  const value = Number(other.value.confirmedMaxCost);
  return Number.isFinite(value) && value > 0 ? value : undefined;
});
const costLimitMissing = computed(() => hasCostRule.value && taskLimit.value === undefined);
const activeSummary = computed(() => {
  const summary = budgetView.value?.summary.currencies ?? [];
  return summary.find(item => item.currency === currency.value) ?? summary[0];
});
const projectBudgetMissing = computed(() => {
  const limit = activeSummary.value?.limit;
  return limit === null || limit === undefined;
});
const settledText = computed(() => activeSummary.value?.settled ?? "0");
const remainingText = computed(() => activeSummary.value?.available ?? null);
const overBudget = computed(() => activeSummary.value?.overLimit === true || (remainingText.value !== null && Number(remainingText.value) <= 0));
const budgetHint = computed(() => costLimitMissing.value || projectBudgetMissing.value
  ? "设置后可减少重复确认；超限或未报价仍会拦截"
  : "报价不超过两项上限时可直接生成");

function currentDirectory() {
  try { return getDirectory?.(); }
  catch { return undefined; }
}

function updateTaskLimit(value: number | undefined) {
  const rule = (props.model?.rules ?? []).find(item => item && typeof item === "object" && (item as Record<string, unknown>).field === "confirmedMaxCost") as Record<string, unknown> | undefined;
  const fallback = Number(rule?.value);
  // ACT: 预算输入被清空时回退到模型规则默认上限，避免把 0 写入节点后导致每次生成都被拦截。
  other.value = { ...other.value, confirmedMaxCost: value && value > 0 ? value : Number.isFinite(fallback) && fallback > 0 ? fallback : 0 };
}

function formatDecimal(value: string) {
  const [whole, fraction = ""] = value.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const trimmed = fraction.replace(/0+$/, "");
  return trimmed ? `${grouped}.${trimmed}` : grouped;
}

function money(value: string | null | undefined) {
  return value === null || value === undefined ? "未设置" : `${currency.value} ${formatDecimal(value)}`;
}

function decimalString(value: number) {
  if (!Number.isFinite(value) || value < 0) throw new Error("项目预算金额无效");
  return value.toFixed(6).replace(/\.?0+$/, "") || "0";
}

async function requestBudget<T>(url: string, init?: RequestInit) {
  const response = await fetch(url, {
    ...init,
    headers: {
      "x-solodrama-workspace": "1",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const body = await response.json().catch(() => null) as BudgetEnvelope<T> | null;
  if (!response.ok || !body || body.code !== 200 || body.data === null) throw new Error(body?.message || "项目预算请求失败");
  return body.data;
}

async function loadBudget() {
  const directory = currentDirectory();
  if (!directory) {
    budgetView.value = null;
    budgetDraft.value = undefined;
    return;
  }
  const query = new URLSearchParams({ directory }).toString();
  const view = await requestBudget<BudgetView>(`/api/production/budget/get?${query}`);
  budgetView.value = view;
  const limit = view.limits.find(item => item.currency === view.primaryCurrency)?.amount;
  const fallback = view.legacyBudget;
  budgetDraft.value = limit !== undefined ? Number(limit) : fallback !== null ? fallback : undefined;
}

async function saveProjectBudget(value: number | null | undefined) {
  const directory = currentDirectory();
  if (saving.value || !directory || !budgetView.value) return;
  saving.value = true;
  try {
    const nextBudget = value === null || value === undefined ? null : decimalString(value);
    const result = await requestBudget<BudgetUpdateResult>("/api/production/budget/update", {
      method: "PUT",
      body: JSON.stringify({
        directory,
        expectedRevision: budgetView.value.revision,
        currency: currency.value,
        limits: [{ currency: currency.value, amount: nextBudget }],
        reason: "工作台节点预算更新",
      }),
    });
    budgetView.value = result.budget;
    budgetDraft.value = nextBudget === null ? undefined : Number(nextBudget);
    ElMessage.success(nextBudget === null ? "项目总预算已清除" : `项目总预算已保存：${money(nextBudget)}`);
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "保存项目预算失败");
    await loadBudget().catch(() => {});
  } finally {
    saving.value = false;
  }
}

async function refreshBudget() {
  try { await loadBudget(); }
  catch (error) { ElMessage.error(error instanceof Error ? error.message : "读取项目预算失败"); }
}

watch(() => currentDirectory(), (directory, previous) => {
  if (directory !== previous) void refreshBudget();
});
onMounted(() => { void refreshBudget(); });
</script>

<style scoped lang="scss">
.budgetControl {
  display: grid;
  grid-template-columns: minmax(190px, 1fr) 150px 150px minmax(150px, auto);
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid var(--el-color-primary-light-5);
  border-radius: 10px;
  background: linear-gradient(135deg, var(--el-color-primary-light-9), var(--el-fill-color-blank));
  box-shadow: inset 3px 0 0 var(--el-color-primary);

  &.missing { border-color: var(--el-color-warning); box-shadow: inset 3px 0 0 var(--el-color-warning); }
  &.over { border-color: var(--el-color-danger); box-shadow: inset 3px 0 0 var(--el-color-danger); }

  .budgetLead {
    display: flex;
    align-items: center;
    gap: 9px;
    min-width: 0;
    color: var(--el-color-primary);

    div { display: grid; gap: 2px; min-width: 0; }
    strong { color: var(--el-text-color-primary); font-size: 13px; }
    small { overflow: hidden; color: var(--el-text-color-secondary); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
  }

  .budgetField {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 5px;
    color: var(--el-text-color-secondary);
    font-size: 11px;

    span { white-space: nowrap; }
    em { color: var(--el-text-color-placeholder); font-size: 10px; font-style: normal; }
    :deep(.el-input-number) { width: 100%; }
  }

  .budgetStats {
    display: grid;
    justify-items: end;
    gap: 2px;
    color: var(--el-text-color-secondary);
    font-size: 10px;
    white-space: nowrap;

    strong { color: var(--el-color-success); font-size: 12px; }
    .negative { color: var(--el-color-danger); }
    .unset { color: var(--el-color-warning); }
  }

  @media (max-width: 690px) {
    grid-template-columns: 1fr 1fr;
    .budgetLead { grid-column: 1 / -1; }
    .budgetStats { justify-items: start; grid-column: 1 / -1; }
  }
}
</style>
