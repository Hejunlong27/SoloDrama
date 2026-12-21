<template>
  <section class="governanceSummary" v-loading="loading">
    <header class="governanceHeader">
      <div>
        <p class="eyebrow">GOVERNANCE CHECK</p>
        <h3>正式审批与 QC 摘要</h3>
        <p>正式审批绑定当前 Production revision 与内容 Hash；编辑确认和 Take 采用不等于正式批准。</p>
      </div>
      <div class="governanceActions">
        <el-button size="small" :loading="runningQc" @click="runQc">运行当前 QC</el-button>
        <el-button size="small" type="primary" plain @click="emit('openReview')">提审与交付</el-button>
      </div>
    </header>
    <div class="governanceGrid">
      <article>
        <span>Production 正式审批</span>
        <el-tag size="small" effect="plain" :type="approvalTagType(approval?.status)">{{ approvalLabel(approval?.status) }}</el-tag>
        <small v-if="approval?.effectiveEvent">{{ approvalActor }} · {{ formatTime(approval.effectiveEvent.createdAt) }}</small>
        <small v-else>尚未针对当前版本记录正式批准</small>
      </article>
      <article>
        <span>当前 QC</span>
        <el-tag size="small" effect="plain" :type="qcTagType(qcStatus)">{{ qcStatusLabel }}</el-tag>
        <small v-if="lastQc">阻塞 {{ blockingCount }} · 警告 {{ warningCount }} · {{ lastQc.run.ruleSetVersion }}</small>
        <small v-else>运行 QC 后可查看结构化 findings，正式导出也会自动校验</small>
      </article>
      <article>
        <span>编辑内容确认（兼容）</span>
        <strong>{{ confirmedSummary }}</strong>
        <small>仅表示用户确认内容，不等于正式批准、Take 采用或正式交付</small>
      </article>
    </div>
    <div v-if="lastQc && lastQc.run.findings.length" class="findingList">
      <div v-for="finding in lastQc.run.findings.slice(0, 6)" :key="`${finding.code}:${finding.targetId || ''}`" class="findingRow">
        <el-tag size="small" effect="plain" :type="finding.severity === 'blocking' ? 'danger' : finding.severity === 'warning' ? 'warning' : 'info'">{{ finding.severity }}</el-tag>
        <span><strong>{{ finding.code }}</strong><small>{{ finding.message }}</small></span>
      </div>
      <small v-if="lastQc.run.findings.length > 6" class="moreHint">还有 {{ lastQc.run.findings.length - 6 }} 项，请在提审与交付中查看完整 QC。</small>
    </div>
    <el-alert v-if="error" :title="error" type="error" :closable="false" showIcon />
  </section>
</template>
<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import type { ProductionDocument, QcFinding } from "@solodrama/production";
import http from "@/lib/http";

type ApprovalStatus = "not_requested" | "pending" | "approved" | "rejected" | "revoked" | "stale";
type ApprovalEvent = {
  id: string;
  action: "request" | "approve" | "reject" | "revoke";
  productionRevision: number;
  targetHash: string;
  actorId: string;
  actorRole: string;
  comment?: string;
  createdAt: number;
};
type ApprovalState = {
  status: ApprovalStatus;
  effectiveEvent: ApprovalEvent | null;
  events: ApprovalEvent[];
  productionRevision: number;
  targetHash: string;
};
type ApprovalListResponse = { governanceRevision: number; productionRevision: number | null; target?: ApprovalState };
type QcRun = { id: string; status: "passed" | "blocked" | "failed" | "cancelled"; ruleSetVersion: string; productionRevision: number; findings: QcFinding[] };
type QcRunResult = { run: QcRun; effectiveStatus: QcRun["status"] | "stale"; reused: boolean; governanceRevision: number };
type GovernanceSummaryProps = { directory: string; document: ProductionDocument };

const props = defineProps<GovernanceSummaryProps>();
const emit = defineEmits<{ openReview: [] }>();
const loading = ref(false);
const runningQc = ref(false);
const error = ref("");
const approval = ref<ApprovalState>();
const lastQc = ref<QcRunResult>();

const blockingCount = computed(() => lastQc.value?.run.findings.filter(item => item.severity === "blocking").length ?? 0);
const warningCount = computed(() => lastQc.value?.run.findings.filter(item => item.severity === "warning").length ?? 0);
const qcStatus = computed<QcRun["status"] | "stale" | undefined>(() => {
  if (!lastQc.value) return undefined;
  return lastQc.value.run.productionRevision === props.document.revision ? lastQc.value.effectiveStatus : "stale";
});
const qcStatusLabel = computed(() => qcStatus.value
  ? ({ passed: "已通过", blocked: "存在阻塞", failed: "运行失败", cancelled: "已取消", stale: "版本已变化，需重跑" } as Record<string, string>)[qcStatus.value] ?? qcStatus.value
  : "尚未运行");
const approvalActor = computed(() => {
  const event = approval.value?.effectiveEvent;
  return event ? `${event.actorId} · ${event.actorRole}${event.comment ? ` · ${event.comment}` : ""}` : "";
});
const confirmedSummary = computed(() => {
  const sections = Object.values(props.document.confirmedSections ?? {}).filter(Boolean).length;
  const entities = props.document.characters.filter(item => item.confirmed).length
    + props.document.locations.filter(item => item.confirmed).length
    + props.document.props.filter(item => item.confirmed).length
    + props.document.episodes.filter(item => item.confirmed).length
    + props.document.episodes.flatMap(item => item.scenes).filter(item => item.confirmed).length
    + props.document.episodes.flatMap(item => item.scenes).flatMap(item => item.shots).filter(item => item.confirmed).length;
  return `已确认区块 ${sections} · 实体 ${entities}`;
});

function approvalLabel(status?: ApprovalStatus) {
  return status ? ({ not_requested: "未申请", pending: "待审批", approved: "已批准", rejected: "已驳回", revoked: "已撤销", stale: "已失效" } as Record<ApprovalStatus, string>)[status] : "读取中";
}
function approvalTagType(status?: ApprovalStatus): "success" | "warning" | "danger" | "info" {
  if (status === "approved") return "success";
  if (status === "rejected" || status === "revoked") return "danger";
  if (status === "pending" || status === "stale") return "warning";
  return "info";
}
function qcTagType(status?: QcRun["status"] | "stale"): "success" | "warning" | "danger" | "info" {
  if (status === "passed") return "success";
  if (status === "blocked" || status === "failed") return "danger";
  if (status === "stale" || status === "cancelled") return "warning";
  return "info";
}
function formatTime(value: number) {
  return new Date(value).toLocaleString("zh-CN", { hour12: false });
}
async function loadApproval() {
  if (!props.directory) return;
  loading.value = true;
  error.value = "";
  try {
    const result = await http<ApprovalListResponse>({ method: "GET", url: "/api/production/approval/list", params: { directory: props.directory, targetType: "production" }, timeout: 30000 });
    approval.value = result.target;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "读取正式审批状态失败";
  } finally {
    loading.value = false;
  }
}
async function runQc() {
  if (!props.directory || runningQc.value) return;
  runningQc.value = true;
  try {
    lastQc.value = await http<QcRunResult>({
      method: "POST",
      url: "/api/production/qc/run",
      data: { directory: props.directory, operationId: crypto.randomUUID(), expectedProductionRevision: props.document.revision, scope: "production" },
      timeout: 60000,
    });
    ElMessage.success(lastQc.value.run.status === "passed" ? "当前 QC 已通过" : "当前 QC 存在需要处理的问题");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "运行 QC 失败");
  } finally {
    runningQc.value = false;
  }
}
watch([() => props.directory, () => props.document.revision], () => { void loadApproval(); }, { immediate: true });
</script>
<style scoped lang="scss">
.governanceSummary { display: grid; gap: 12px; padding: 14px 16px; border: 1px solid var(--el-border-color-light); border-radius: 14px; background: var(--el-bg-color-overlay); }
.governanceHeader { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; }
.governanceHeader h3 { margin: 3px 0 4px; font-size: 16px; }
.governanceHeader p { margin: 0; color: var(--el-text-color-secondary); font-size: 11px; line-height: 1.6; }
.eyebrow { color: var(--el-color-primary); font-size: 10px; font-weight: 700; letter-spacing: .14em; }
.governanceActions { display: flex; flex: 0 0 auto; gap: 6px; }
.governanceGrid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.governanceGrid article { display: grid; align-content: start; gap: 6px; min-width: 0; padding: 10px; border-radius: 9px; background: var(--el-fill-color-lighter); }
.governanceGrid span { color: var(--el-text-color-secondary); font-size: 11px; }
.governanceGrid strong { font-size: 14px; }
.governanceGrid small { color: var(--el-text-color-secondary); font-size: 10px; line-height: 1.5; overflow-wrap: anywhere; }
.findingList { display: grid; gap: 5px; }
.findingRow { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: start; gap: 8px; padding: 7px 9px; border-radius: 8px; background: var(--el-fill-color-lighter); }
.findingRow span { display: grid; gap: 2px; }
.findingRow strong { font-size: 11px; }
.findingRow small, .moreHint { color: var(--el-text-color-secondary); font-size: 10px; line-height: 1.5; }
@media (max-width: 820px) { .governanceHeader { flex-direction: column; } .governanceGrid { grid-template-columns: 1fr; } }
</style>