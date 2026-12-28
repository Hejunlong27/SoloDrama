<template>
  <section class="deliveryPanel" v-loading="loading">
    <header class="deliveryHeader">
      <div>
        <p class="eyebrow">REVIEW & DELIVERY</p>
        <h2>提审与交付</h2>
        <p>生成交付成片只创建待审核记录；正式交付必须重新通过 QC、Review Package 与管理员审批，并绑定当前 Production 版本。</p>
      </div>
      <div class="deliveryHeaderActions">
        <el-input v-model="outputPath" class="deliveryPathInput" placeholder="05_成片/EP001/EP001_成片.mp4" />
        <el-button type="primary" :loading="exporting" @click="exportDelivery">生成交付成片</el-button>
        <el-button :loading="loading" @click="load">刷新</el-button>
      </div>
    </header>

    <el-alert v-if="error" :title="error" type="error" :closable="false" showIcon />
    <div class="deliveryToolbar">
      <span>当前 Production revision {{ document.revision }} · 已保存内容才能绑定交付版本</span>
      <span v-if="deliveries.length">共 {{ deliveries.length }} 条交付记录</span>
    </div>

    <div class="deliveryLayout">
      <aside class="deliveryList">
        <button v-for="view in deliveries" :key="view.delivery.id" type="button" class="deliveryListItem" :class="{ active: selectedId === view.delivery.id }" @click="selectDelivery(view.delivery.id)">
          <span class="deliveryQuickRow"><strong>{{ statusLabel(view.effectiveStatus) }}</strong><el-tag size="small" effect="plain" :type="statusTagType(view.effectiveStatus)">{{ view.delivery.qcSummary.status }}</el-tag></span>
          <code>{{ shortId(view.delivery.id) }}</code>
          <small>{{ view.delivery.output.path }}</small>
          <small v-if="view.blockers.length">{{ view.blockers.length }} 项阻塞</small>
        </button>
        <el-empty v-if="!loading && !deliveries.length" description="还没有正式交付记录" :imageSize="58" />
      </aside>

      <section v-if="selectedView" class="deliveryDetail">
        <header class="detailHeader">
          <div>
            <span class="detailLabel">DELIVERY RECORD</span>
            <h3>{{ selectedView.delivery.output.path }}</h3>
            <code>{{ selectedView.delivery.id }}</code>
          </div>
          <el-tag effect="plain" :type="statusTagType(selectedView.effectiveStatus)">{{ statusLabel(selectedView.effectiveStatus) }}</el-tag>
        </header>

        <div class="deliveryFacts">
          <article><span>源版本</span><strong>{{ selectedView.delivery.sourceProductionRevision }}</strong><small>登记后 revision {{ selectedView.delivery.registeredProductionRevision ?? '未登记' }}</small></article>
          <article><span>QC</span><strong>{{ qcLabel(selectedView.delivery.qcSummary.status) }}</strong><small>阻塞 {{ selectedView.delivery.qcSummary.blockingCount }} · 警告 {{ selectedView.delivery.qcSummary.warningCount }}</small></article>
          <article><span>正式审批</span><strong>{{ approvalLabel(selectedView.approval.status) }}</strong><small>管理员批准后才可正式交付</small></article>
          <article><span>输出文件</span><strong>{{ formatBytes(selectedView.delivery.output.bytes) }}</strong><small>SHA-256 {{ shortHash(selectedView.delivery.output.sha256) }}</small></article>
        </div>

        <div v-if="selectedView.blockers.length" class="blockerList">
          <article v-for="blocker in selectedView.blockers" :key="`${blocker.code}:${blocker.targetId || ''}`">
            <strong>{{ blocker.code }}</strong><span>{{ blocker.message }}</span>
          </article>
        </div>

        <div class="deliveryActions">
          <el-button v-if="canRequestApproval" type="primary" plain :loading="actionId === 'request'" @click="submitApproval('request')">提交审批</el-button>
          <el-button v-if="canApproveDelivery" type="primary" :loading="actionId === 'approve'" @click="submitApproval('approve')">管理员批准</el-button>
          <el-button v-if="canRejectApproval" type="danger" plain :loading="actionId === 'reject'" @click="submitApproval('reject')">驳回</el-button>
          <el-button v-if="canRevokeApproval" :loading="actionId === 'revoke'" @click="submitApproval('revoke')">撤销批准</el-button>
          <el-button v-if="canDeliver" type="success" :loading="actionId === 'deliver'" @click="deliver">确认正式交付</el-button>
          <span v-if="selectedView.effectiveStatus === 'stale'">当前记录已失效，请重新导出并完成审批。</span>
          <span v-else-if="selectedView.effectiveStatus === 'prepared'">Asset 登记仍待处理，当前记录不能进入正式交付。</span>
        </div>

        <section class="detailSection">
          <header><h4>QC findings</h4><span v-if="qcView">{{ qcView.run.ruleSetVersion }}</span></header>
          <div v-if="qcView?.run.findings.length" class="findingList">
            <article v-for="finding in qcView.run.findings" :key="`${finding.code}:${finding.targetId || ''}`">
              <el-tag size="small" effect="plain" :type="finding.severity === 'blocking' ? 'danger' : finding.severity === 'warning' ? 'warning' : 'info'">{{ finding.severity }}</el-tag>
              <span><strong>{{ finding.code }}</strong><small>{{ finding.message }}</small><em v-if="finding.remediation">{{ finding.remediation }}</em></span>
            </article>
          </div>
          <el-empty v-else description="没有可展示的 QC findings" :imageSize="46" />
        </section>

        <section class="detailSection">
          <header><h4>审批历史</h4><span>{{ approvalEvents.length }} 条</span></header>
          <div v-if="approvalEvents.length" class="eventList">
            <article v-for="event in approvalEvents" :key="event.id">
              <el-tag size="small" effect="plain" :type="approvalEventTagType(event.action)">{{ approvalActionLabel(event.action) }}</el-tag>
              <span><strong>{{ event.actorId }} · {{ event.actorRole }}</strong><small>{{ formatTime(event.createdAt) }} · Production revision {{ event.productionRevision }}</small><em v-if="event.comment">{{ event.comment }}</em></span>
            </article>
          </div>
          <el-empty v-else description="尚未记录审批事件" :imageSize="46" />
        </section>

        <section class="detailSection">
          <header><h4>费用引用（只读）</h4><span>不修改 Project Budget / Wallet</span></header>
          <div v-if="selectedView.delivery.costReferences.length" class="costList">
            <article v-for="cost in selectedView.delivery.costReferences" :key="`${cost.operationId}:${cost.currency}:${cost.status}`">
              <strong>{{ cost.operationId }}</strong>
              <span>{{ cost.currency }} · {{ cost.status }} · {{ cost.amount === null ? '金额未知' : cost.amount }}</span>
              <small>{{ cost.ledgerEntryIds.length }} 条 ledger 引用</small>
            </article>
          </div>
          <p v-else class="emptyText">未找到可关联的成本流水，未按 0 处理。</p>
        </section>

        <section class="detailSection">
          <header><h4>状态流水</h4><span>{{ selectedView.transitions.length }} 条</span></header>
          <div v-if="selectedView.transitions.length" class="eventList">
            <article v-for="transition in selectedView.transitions" :key="transition.id">
              <el-tag size="small" effect="plain" :type="statusTagType(transition.toStatus)">{{ statusLabel(transition.toStatus) }}</el-tag>
              <span><strong>{{ transition.fromStatus ? `${statusLabel(transition.fromStatus)} → ${statusLabel(transition.toStatus)}` : '创建交付记录' }}</strong><small>{{ transition.actorId }} · {{ formatTime(transition.createdAt) }}</small><em v-if="transition.reason">{{ transition.reason }}</em></span>
            </article>
          </div>
          <p v-else class="emptyText">暂无状态流水。</p>
        </section>
      </section>
      <el-empty v-else description="选择一条交付记录查看 QC、审批与状态流水" :imageSize="64" />
    </div>
  </section>
</template><script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { episodeDeliverablePath, type ProductionDocument, type QcFinding } from "@solodrama/production";
import http from "@/lib/http";

type DeliveryStatus = "prepared" | "deliveryReady" | "deliveryApproved" | "delivered" | "stale" | "rejected" | "revoked";
type ApprovalStatus = "not_requested" | "pending" | "approved" | "rejected" | "revoked" | "stale";
type DeliveryBlocker = { code: string; message: string; targetId?: string };
type DeliveryCostReference = { operationId: string; ledgerEntryIds: string[]; currency: string; status: string; amount: string | null };
type DeliveryTransition = { id: string; fromStatus: DeliveryStatus | null; toStatus: DeliveryStatus; actorId: string; reason?: string; createdAt: number };
type DeliveryRecord = {
  id: string;
  operationId: string;
  sourceProductionRevision: number;
  registeredProductionRevision: number | null;
  output: { path: string; bytes: number; sha256: string };
  qcRunId: string;
  qcSummary: { status: string; ruleSetVersion: string; blockingCount: number; warningCount: number };
  costReferences: DeliveryCostReference[];
  createdAt: number;
  revision: number;
};
type DeliveryView = { delivery: DeliveryRecord; effectiveStatus: DeliveryStatus; blockers: DeliveryBlocker[]; transitions: DeliveryTransition[]; approval: { status: ApprovalStatus; eventId: string | null }; qcEffectiveStatus: string | null };
type ApprovalEvent = { id: string; action: "request" | "approve" | "reject" | "revoke"; productionRevision: number; actorId: string; actorRole: string; comment?: string; createdAt: number };
type ApprovalState = { status: ApprovalStatus; effectiveEvent: ApprovalEvent | null; events: ApprovalEvent[]; productionRevision: number; targetHash: string };
type DeliveryListResponse = { total: number; deliveries: DeliveryView[] };
type DeliveryExportResponse = { delivery: DeliveryView; reused: boolean };
type DeliveryDeliverResponse = { delivery: DeliveryView; reused: boolean };
type QcRun = { id: string; status: string; ruleSetVersion: string; productionRevision: number; findings: QcFinding[] };
type QcView = { run: QcRun; effectiveStatus: string };
type ApprovalListResponse = { target?: ApprovalState; events: ApprovalEvent[] };
type ApprovalEventResponse = { event: ApprovalEvent; effective: ApprovalState; reused: boolean };

const props = defineProps<{ directory: string; document: ProductionDocument; episodeNumber?: number; flushSave?: () => Promise<boolean> }>();
const emit = defineEmits<{ changed: [] }>();
const loading = ref(false);
const exporting = ref(false);
const actionId = ref("");
const error = ref("");
const deliveries = ref<DeliveryView[]>([]);
const selectedId = ref("");
const qcView = ref<QcView>();
const approvalEvents = ref<ApprovalEvent[]>([]);
function defaultOutputPath() {
  const episode = props.episodeNumber ?? [...props.document.episodes].sort((left, right) => left.number - right.number)[0]?.number ?? 1;
  const extension = props.document.output.format === "mov" ? "mov" : "mp4";
  return episodeDeliverablePath(episode, extension);
}
const outputPath = ref(defaultOutputPath());
const defaultPath = computed(defaultOutputPath);
const lastDefaultPath = ref("");
watch(defaultPath, value => {
  if (!outputPath.value || outputPath.value === lastDefaultPath.value) outputPath.value = value;
  lastDefaultPath.value = value;
}, { immediate: true });

const selectedView = computed(() => deliveries.value.find(item => item.delivery.id === selectedId.value));
const canRequestApproval = computed(() => Boolean(selectedView.value && selectedView.value.effectiveStatus !== "delivered" && ["not_requested", "rejected", "revoked", "stale"].includes(selectedView.value.approval.status)));
const canApproveDelivery = computed(() => selectedView.value?.approval.status === "pending" && selectedView.value.effectiveStatus === "deliveryReady");
const canRejectApproval = computed(() => Boolean(selectedView.value && selectedView.value.effectiveStatus !== "delivered" && ["pending", "approved"].includes(selectedView.value.approval.status)));
const canRevokeApproval = computed(() => Boolean(selectedView.value && selectedView.value.effectiveStatus !== "delivered" && ["pending", "approved"].includes(selectedView.value.approval.status)));
const canDeliver = computed(() => selectedView.value?.effectiveStatus === "deliveryApproved" && selectedView.value.approval.status === "approved");

function statusLabel(status?: DeliveryStatus | null) {
  return status ? ({ prepared: "准备中", deliveryReady: "待审批", deliveryApproved: "已批准", delivered: "已交付", stale: "已失效", rejected: "已驳回", revoked: "已撤销" } as Record<DeliveryStatus, string>)[status] : "未记录";
}
function statusTagType(status?: DeliveryStatus | null): "success" | "warning" | "danger" | "info" {
  if (status === "delivered" || status === "deliveryApproved") return "success";
  if (status === "rejected" || status === "revoked" || status === "stale") return "danger";
  if (status === "deliveryReady") return "warning";
  return "info";
}
function approvalLabel(status?: ApprovalStatus) {
  return status ? ({ not_requested: "未申请", pending: "待审批", approved: "已批准", rejected: "已驳回", revoked: "已撤销", stale: "已失效" } as Record<ApprovalStatus, string>)[status] : "读取中";
}
function approvalActionLabel(action: ApprovalEvent["action"]) {
  return ({ request: "提交审批", approve: "批准", reject: "驳回", revoke: "撤销" } as Record<ApprovalEvent["action"], string>)[action];
}
function approvalEventTagType(action: ApprovalEvent["action"]): "success" | "warning" | "danger" | "info" {
  if (action === "approve") return "success";
  if (action === "reject" || action === "revoke") return "danger";
  if (action === "request") return "warning";
  return "info";
}
function qcLabel(status: string) {
  return ({ passed: "已通过", blocked: "已阻塞", failed: "失败", cancelled: "已取消" } as Record<string, string>)[status] ?? status;
}
function formatTime(value: number) { return new Date(value).toLocaleString("zh-CN", { hour12: false }); }
function formatBytes(value: number) { return value >= 1024 * 1024 ? `${(value / 1024 / 1024).toFixed(1)} MB` : value >= 1024 ? `${(value / 1024).toFixed(1)} KB` : `${value} B`; }
function shortId(value: string) { return value.length > 14 ? `${value.slice(0, 8)}…${value.slice(-4)}` : value; }
function shortHash(value: string) { return value ? `${value.slice(0, 12)}…` : "未记录"; }
async function loadSelected() {
  const id = selectedId.value;
  if (!id || !props.directory) {
    qcView.value = undefined;
    approvalEvents.value = [];
    return;
  }
  const current = selectedView.value;
  const [view, qc, approvals] = await Promise.all([
    http<DeliveryView>({ method: "GET", url: "/api/production/delivery/get", params: { directory: props.directory, deliveryId: id }, timeout: 30000 }).catch(() => undefined),
    current?.delivery.qcRunId
      ? http<QcView>({ method: "GET", url: "/api/production/qc/get", params: { directory: props.directory, runId: current.delivery.qcRunId }, timeout: 30000 }).catch(() => undefined)
      : Promise.resolve(undefined),
    http<ApprovalListResponse>({ method: "GET", url: "/api/production/approval/list", params: { directory: props.directory, targetType: "delivery", targetId: id, includeHistory: "true" }, timeout: 30000 }).catch(() => undefined),
  ]);
  if (view) {
    const index = deliveries.value.findIndex(item => item.delivery.id === id);
    if (index >= 0) deliveries.value[index] = view;
  }
  qcView.value = qc;
  approvalEvents.value = approvals?.events ?? [];
}

async function load() {
  if (!props.directory) return;
  loading.value = true;
  error.value = "";
  try {
    const result = await http<DeliveryListResponse>({ method: "GET", url: "/api/production/delivery/list", params: { directory: props.directory, limit: 30 }, timeout: 30000 });
    deliveries.value = result.deliveries ?? [];
    if (!selectedId.value || !deliveries.value.some(item => item.delivery.id === selectedId.value)) selectedId.value = deliveries.value[0]?.delivery.id ?? "";
    await loadSelected();
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "读取交付记录失败";
  } finally {
    loading.value = false;
  }
}
function selectDelivery(id: string) {
  selectedId.value = id;
  qcView.value = undefined;
  approvalEvents.value = [];
  void loadSelected().catch(cause => { error.value = cause instanceof Error ? cause.message : "读取交付详情失败"; });
}
async function exportDelivery() {
  if (!props.directory || exporting.value) return;
  if (props.flushSave && !(await props.flushSave())) return;
  await nextTick();
  const path = outputPath.value.trim();
  if (!path) { ElMessage.warning("请填写输出路径"); return; }
  exporting.value = true;
  try {
    const format = path.toLowerCase().endsWith(".mov") ? "mov" : "mp4";
    const result = await http<DeliveryExportResponse>({
      method: "POST",
      url: "/api/production/delivery/export",
      data: {
        directory: props.directory,
        operationId: crypto.randomUUID(),
        expectedProductionRevision: props.document.revision,
        outputPath: path,
        exportProfile: {
          version: "production-export-v1",
          width: props.document.output.width,
          height: props.document.output.height,
          fps: props.document.output.fps,
          format,
          requireAudio: false,
          requireSubtitle: false,
        },
      },
      timeout: 30 * 60 * 1000,
    });
    selectedId.value = result.delivery.delivery.id;
    emit("changed");
    await load();
    ElMessage.success(result.reused ? "已返回原有交付记录" : "交付成片已生成，请提交审批");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "生成交付成片失败");
    await load().catch(() => {});
  } finally {
    exporting.value = false;
  }
}
async function approvalTarget() {
  if (!selectedView.value) throw new Error("请选择交付记录");
  const result = await http<ApprovalListResponse>({
    method: "GET",
    url: "/api/production/approval/list",
    params: { directory: props.directory, targetType: "delivery", targetId: selectedView.value.delivery.id, includeHistory: "true" },
    timeout: 30000,
  });
  if (!result.target) throw new Error("无法读取当前交付审批目标");
  return result.target;
}
async function submitApproval(action: ApprovalEvent["action"]) {
  if (!selectedView.value || actionId.value) return;
  actionId.value = action;
  try {
    const target = await approvalTarget();
    await http<ApprovalEventResponse>({
      method: "POST",
      url: "/api/production/approval/event",
      data: {
        directory: props.directory,
        operationId: crypto.randomUUID(),
        targetType: "delivery",
        targetId: selectedView.value.delivery.id,
        expectedProductionRevision: target.productionRevision,
        expectedTargetHash: target.targetHash,
        action,
        source: "delivery",
      },
      timeout: 30000,
    });
    await load();
    ElMessage.success(action === "request" ? "已提交交付审批" : action === "approve" ? "交付审批已批准" : action === "reject" ? "交付审批已驳回" : "交付审批已撤销");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "审批操作失败");
  } finally {
    actionId.value = "";
  }
}
async function deliver() {
  if (!selectedView.value || actionId.value) return;
  actionId.value = "deliver";
  try {
    await http<DeliveryDeliverResponse>({
      method: "POST",
      url: "/api/production/delivery/deliver",
      data: { directory: props.directory, operationId: crypto.randomUUID(), deliveryId: selectedView.value.delivery.id, expectedDeliveryRevision: selectedView.value.delivery.revision, note: "通过提审与交付界面确认正式交付" },
      timeout: 60000,
    });
    await load();
    ElMessage.success("已完成正式交付");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "正式交付失败");
  } finally {
    actionId.value = "";
  }
}
watch(() => props.directory, () => { void load(); }, { immediate: true });
</script>
<style scoped lang="scss">
.deliveryPanel { display: grid; gap: 14px; padding: 2px 0 24px; }
.deliveryHeader { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; padding: 16px 18px; border: 1px solid var(--el-border-color-light); border-radius: 14px; background: var(--el-bg-color-overlay); }
.deliveryHeader h2 { margin: 4px 0 5px; font-size: 21px; }
.deliveryHeader p { margin: 0; color: var(--el-text-color-secondary); font-size: 12px; line-height: 1.6; }
.eyebrow { color: var(--el-color-primary); font-size: 10px; font-weight: 700; letter-spacing: .14em; }
.deliveryHeaderActions { display: flex; width: min(640px, 52vw); flex: 0 0 auto; gap: 6px; }
.deliveryPathInput { min-width: 220px; }
.deliveryToolbar { display: flex; justify-content: space-between; gap: 12px; color: var(--el-text-color-secondary); font-size: 11px; }
.deliveryLayout { display: grid; grid-template-columns: minmax(210px, .28fr) minmax(0, 1fr); gap: 12px; align-items: start; }
.deliveryList { display: grid; max-height: 720px; overflow: auto; gap: 7px; }
.deliveryListItem { display: grid; width: 100%; gap: 5px; padding: 11px; border: 1px solid var(--el-border-color-light); border-radius: 10px; color: inherit; background: var(--el-bg-color-overlay); text-align: left; cursor: pointer; }
.deliveryListItem:hover, .deliveryListItem.active { border-color: var(--el-color-primary-light-5); background: var(--el-color-primary-light-9); }
.deliveryListItem code, .deliveryListItem small { overflow: hidden; color: var(--el-text-color-secondary); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
.deliveryQuickRow { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.deliveryDetail { display: grid; min-width: 0; gap: 12px; padding: 16px; border: 1px solid var(--el-border-color-light); border-radius: 14px; background: var(--el-bg-color-overlay); }
.detailHeader { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.detailHeader h3 { margin: 3px 0; overflow-wrap: anywhere; font-size: 16px; }
.detailHeader code { color: var(--el-text-color-secondary); font-size: 10px; }
.detailLabel { color: var(--el-color-primary); font-size: 9px; font-weight: 700; letter-spacing: .14em; }
.deliveryFacts { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.deliveryFacts article { display: grid; gap: 4px; min-width: 0; padding: 10px; border-radius: 9px; background: var(--el-fill-color-lighter); }
.deliveryFacts span, .deliveryFacts small { color: var(--el-text-color-secondary); font-size: 10px; }
.deliveryFacts strong { font-size: 15px; }
.blockerList { display: grid; gap: 5px; padding: 10px; border: 1px solid var(--el-color-danger-light-7); border-radius: 9px; background: var(--el-color-danger-light-9); }
.blockerList article { display: grid; grid-template-columns: minmax(120px, auto) 1fr; gap: 8px; color: var(--el-color-danger-dark-2); font-size: 11px; }
.deliveryActions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.deliveryActions span { color: var(--el-text-color-secondary); font-size: 11px; }
.detailSection { display: grid; gap: 8px; padding-top: 10px; border-top: 1px solid var(--el-border-color-lighter); }
.detailSection > header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.detailSection h4 { margin: 0; font-size: 13px; }
.detailSection > header span, .detailSection p, .emptyText { color: var(--el-text-color-secondary); font-size: 10px; }
.findingList, .eventList, .costList { display: grid; gap: 5px; }
.findingList article, .eventList article, .costList article { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: start; gap: 8px; padding: 8px; border-radius: 8px; background: var(--el-fill-color-lighter); }
.findingList span, .eventList span, .costList article { min-width: 0; }
.findingList strong, .eventList strong, .costList strong { display: block; font-size: 11px; overflow-wrap: anywhere; }
.findingList small, .findingList em, .eventList small, .eventList em, .costList span, .costList small { display: block; margin-top: 2px; color: var(--el-text-color-secondary); font-size: 10px; font-style: normal; line-height: 1.45; overflow-wrap: anywhere; }
.costList article { grid-template-columns: minmax(0, 1fr) auto; }
.costList strong { grid-column: 1 / -1; }
.costList small { grid-column: 1 / -1; }
@media (max-width: 1080px) { .deliveryHeader { align-items: flex-start; flex-direction: column; } .deliveryHeaderActions { width: 100%; } .deliveryLayout { grid-template-columns: 1fr; } .deliveryList { max-height: 260px; } .deliveryFacts { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 680px) { .deliveryHeaderActions { flex-direction: column; } .deliveryFacts { grid-template-columns: 1fr; } }
</style>