import { join, relative, sep } from "node:path";
import { lstat, readdir } from "@solodrama/file";
import { readProduction } from "@/utils/production/store";
import { resolveWorkspacePath } from "@/utils/workspace/files";
import { governanceActorForBudget, type GovernanceActor } from "./actor";
import { listDeliveries, type DeliveryView } from "./delivery";
import { readGovernanceFile, resolveGovernanceScope, type GovernanceScope } from "./store";

export type GovernanceRecoveryItem = {
  deliveryId: string;
  effectiveStatus: DeliveryView["effectiveStatus"];
  blockers: string[];
  suggestedAction: string;
};

export type GovernanceOrphanOutput = {
  path: string;
  bytes: number;
  modifiedAt: number;
};

export type GovernanceReconciliation = {
  governanceRevision: number;
  productionRevision: number | null;
  projectId: string;
  tenantId: string | null;
  scannedAt: number;
  counts: {
    deliveries: number;
    prepared: number;
    deliveryReady: number;
    deliveryApproved: number;
    delivered: number;
    stale: number;
    rejected: number;
    revoked: number;
    qcRuns: number;
    approvalEvents: number;
    reviewVerifications: number;
    deliveryTransitions: number;
    costPendingReview: number;
    costUnknown: number;
  };
  recoveryItems: GovernanceRecoveryItem[];
  orphanOutputs: GovernanceOrphanOutput[];
  orphanScan: { directory: string; scannedFiles: number; truncated: boolean };
};

const maxOrphanFiles = 500;
const maxScanDepth = 6;

function suggestedAction(view: DeliveryView) {
  if (view.effectiveStatus === "delivered") return "无需操作，历史交付记录保持不可变";
  if (view.effectiveStatus === "rejected" || view.effectiveStatus === "revoked") return "保持终止状态，需要时使用新 operationId 重新导出";
  if (view.effectiveStatus === "prepared") return "检查输出文件与 Production Asset 登记状态，人工确认后再补登记或保留待核对";
  if (view.effectiveStatus === "stale") return "保留历史记录和输出文件，使用新 operationId 重新导出并重新完成 QC、审批";
  if (view.approval.status === "not_requested") return "在提审与交付中提交管理员审批";
  if (view.approval.status === "pending" || view.approval.status === "stale" || view.approval.status === "rejected" || view.approval.status === "revoked") return "等待管理员处理当前交付快照的审批事件";
  if (view.effectiveStatus === "deliveryApproved") return "当前快照已批准，可在提审与交付中确认正式交付";
  return "等待管理员审批";
}

async function scanOrphanOutputs(scope: GovernanceScope, views: DeliveryView[]) {
  const referenced = new Set(views.map(view => view.delivery.output.path.replaceAll("\\", "/")));
  const root = await resolveWorkspacePath(scope.cwd, "outputs", true);
  const orphanOutputs: GovernanceOrphanOutput[] = [];
  let scannedFiles = 0;
  let truncated = false;
  async function walk(directory: string, depth: number) {
    if (truncated) return;
    if (depth > maxScanDepth) { truncated = true; return; }
    const entries = await readdir(directory, { withFileTypes: true }).catch((cause: NodeJS.ErrnoException) => {
      if (cause.code === "ENOENT") return [];
      throw cause;
    });
    for (const entry of entries) {
      if (truncated) return;
      if (entry.isSymbolicLink()) continue;
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        await walk(path, depth + 1);
        continue;
      }
      if (!entry.isFile() || !/\.(?:mp4|mov)$/i.test(entry.name)) continue;
      scannedFiles += 1;
      const relativePath = relative(scope.cwd, path).split(sep).join("/");
      if (referenced.has(relativePath)) continue;
      if (orphanOutputs.length >= maxOrphanFiles) { truncated = true; return; }
      const info = await lstat(path);
      orphanOutputs.push({ path: relativePath, bytes: info.size, modifiedAt: info.mtimeMs });
    }
  }
  await walk(root.path, 0);
  return { orphanOutputs, orphanScan: { directory: "outputs", scannedFiles, truncated } };
}
export async function reconcileGovernance(cwd: string, actor: GovernanceActor | null): Promise<GovernanceReconciliation> {
  if (!actor) throw Object.assign(new Error("治理恢复扫描需要服务端身份"), { status: 403, code: "GOVERNANCE_ACTOR_REQUIRED" });
  const scope = await resolveGovernanceScope(cwd, governanceActorForBudget(actor));
  const loaded = await readGovernanceFile(scope);
  const document = await readProduction(scope.cwd).catch(() => null);
  const views: DeliveryView[] = [];
  let offset = 0;
  let total = 0;
  while (true) {
    const page = await listDeliveries(scope.cwd, { limit: 100, offset }, actor);
    total = page.total;
    views.push(...page.deliveries);
    if (views.length >= total || !page.deliveries.length) break;
    offset += page.deliveries.length;
  }
  let costPendingReview = 0;
  let costUnknown = 0;
  for (const view of views) {
    for (const reference of view.delivery.costReferences) {
      if (reference.status === "pendingReview") costPendingReview += 1;
      if (reference.status === "unknown") costUnknown += 1;
    }
  }
  const scan = await scanOrphanOutputs(scope, views);
  const recoveryItems = views
    .filter(view => view.effectiveStatus !== "delivered" || view.blockers.length)
    .map(view => ({
      deliveryId: view.delivery.id,
      effectiveStatus: view.effectiveStatus,
      blockers: view.blockers.map(item => `${item.code}: ${item.message}`),
      suggestedAction: suggestedAction(view),
    }));
  const countStatus = (status: DeliveryView["effectiveStatus"]) => views.filter(view => view.effectiveStatus === status).length;
  return {
    governanceRevision: loaded.file.revision,
    productionRevision: document?.revision ?? null,
    projectId: scope.projectId,
    tenantId: scope.tenantId,
    scannedAt: Date.now(),
    counts: {
      deliveries: views.length,
      prepared: countStatus("prepared"),
      deliveryReady: countStatus("deliveryReady"),
      deliveryApproved: countStatus("deliveryApproved"),
      delivered: countStatus("delivered"),
      stale: countStatus("stale"),
      rejected: countStatus("rejected"),
      revoked: countStatus("revoked"),
      qcRuns: loaded.file.qcRuns.length,
      approvalEvents: loaded.file.approvalEvents.length,
      reviewVerifications: loaded.file.reviewVerificationEvents.length,
      deliveryTransitions: loaded.file.deliveryTransitions.length,
      costPendingReview,
      costUnknown,
    },
    recoveryItems,
    orphanOutputs: scan.orphanOutputs,
    orphanScan: scan.orphanScan,
  };
}