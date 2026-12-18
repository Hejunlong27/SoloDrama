<template>
  <section
    v-if="hasCostRule"
    class="budgetControl nodrag nopan"
    :class="{ missing: costLimitMissing || projectBudgetMissing, over: remaining !== null && remaining <= 0 }"
    @pointerdown.stop
    @mousedown.stop
    @dblclick.stop
    @keydown.stop>
    <div class="budgetLead">
      <IconWallet :size="18" aria-hidden="true" />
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
      <span>已用 {{ money(spent) }}</span>
      <strong v-if="remaining !== null" :class="{ negative: remaining <= 0 }">剩余 {{ money(remaining) }}</strong>
      <strong v-else class="unset">总预算未设置</strong>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { ElInputNumber, ElMessage } from "element-plus";
import { IconWallet } from "@tabler/icons-vue";
import type { NodeMediaModel } from "@solodrama/nodes-scaffold/runtime";
import { useNodeFiles } from "@solodrama/nodes-scaffold/workspaceFiles";

const props = defineProps<{ model?: NodeMediaModel; disabled?: boolean }>();
const other = defineModel<Record<string, unknown>>("other", { required: true });
const files = useNodeFiles();
const budgetPath = ".solodrama/budget.json";
const rawBudget = ref<Record<string, unknown>>({ currency: "CNY", budget: null, entries: [] });
const budgetDraft = ref<number | undefined>();
const saving = ref(false);
const currency = computed(() => typeof rawBudget.value.currency === "string" && rawBudget.value.currency.trim() ? rawBudget.value.currency : "CNY");
const hasCostRule = computed(() => (props.model?.rules ?? []).some(rule => rule && typeof rule === "object" && (rule as Record<string, unknown>).field === "confirmedMaxCost"));
const taskLimit = computed(() => {
  const value = Number(other.value.confirmedMaxCost);
  return Number.isFinite(value) && value > 0 ? value : undefined;
});
const costLimitMissing = computed(() => hasCostRule.value && taskLimit.value === undefined);
const entries = computed(() => Array.isArray(rawBudget.value.entries) ? rawBudget.value.entries : []);
const spent = computed(() => entries.value.reduce((sum, entry) => {
  if (!entry || typeof entry !== "object") return sum;
  const amount = Number((entry as Record<string, unknown>).amount);
  return Number.isFinite(amount) && amount > 0 ? sum + amount : sum;
}, 0));
const projectBudget = computed(() => {
  const value = Number(rawBudget.value.budget);
  return rawBudget.value.budget !== null && rawBudget.value.budget !== undefined && Number.isFinite(value) ? value : null;
});
const projectBudgetMissing = computed(() => projectBudget.value === null);
const remaining = computed(() => projectBudget.value === null ? null : projectBudget.value - spent.value);
const budgetHint = computed(() => costLimitMissing.value || projectBudgetMissing.value
  ? "设置后可减少重复确认；超限或未报价仍会拦截"
  : "报价不超过两项上限时可直接生成");

function updateTaskLimit(value: number | undefined) {
  const rule = (props.model?.rules ?? []).find(item => item && typeof item === "object" && (item as Record<string, unknown>).field === "confirmedMaxCost") as Record<string, unknown> | undefined;
  const fallback = Number(rule?.value);
  // ACT: 预算输入被清空时回退到模型规则默认上限，避免把 0 写入节点后导致每次生成都被拦截。
  other.value = { ...other.value, confirmedMaxCost: value && value > 0 ? value : Number.isFinite(fallback) && fallback > 0 ? fallback : 0 };
}

function money(value: number) {
  return `${currency.value} ${value.toFixed(2)}`;
}

async function loadBudget() {
  const value = await files.getWorkspaceFiles().readJson<unknown>(budgetPath).catch((error: { response?: { status?: number; data?: { data?: { code?: string } } } }) => {
    if (error.response?.status === 404 || error.response?.data?.data?.code === "ENOENT") return null;
    throw error;
  });
  rawBudget.value = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : { currency: "CNY", budget: null, entries: [] };
  const budget = Number(rawBudget.value.budget);
  budgetDraft.value = rawBudget.value.budget !== null && rawBudget.value.budget !== undefined && Number.isFinite(budget) ? budget : undefined;
}

async function saveProjectBudget(value: number | undefined) {
  const nextBudget = typeof value === "number" && Number.isFinite(value) ? value : null;
  saving.value = true;
  try {
    rawBudget.value = {
      ...rawBudget.value,
      currency: currency.value,
      budget: nextBudget,
      entries: Array.isArray(rawBudget.value.entries) ? rawBudget.value.entries : [],
    };
    await files.getWorkspaceFiles().writeJson(budgetPath, rawBudget.value);
    budgetDraft.value = nextBudget ?? undefined;
    ElMessage.success(nextBudget === null ? "项目总预算已清除" : `项目总预算已保存：${money(nextBudget)}`);
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "保存项目预算失败");
    await loadBudget().catch(() => {});
  } finally {
    saving.value = false;
  }
}

onMounted(() => { void loadBudget().catch(error => ElMessage.error(error instanceof Error ? error.message : "读取项目预算失败")); });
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
