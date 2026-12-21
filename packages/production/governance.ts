import { z } from "zod";
import {
  projectBudgetCurrencySchema,
  projectBudgetDecimalAmountSchema,
  projectBudgetLedgerStatusSchema,
} from "./projectBudget";

const id = z.uuid();
const timestamp = z.number().finite().nonnegative();
const sha256 = z.string().regex(/^[a-f0-9]{64}$/);

export const approvalTargetTypeSchema = z.enum([
  "production",
  "episode",
  "scene",
  "shot",
  "take",
  "asset",
  "timeline",
  "reviewPackage",
  "delivery",
]);
export type ApprovalTargetType = z.infer<typeof approvalTargetTypeSchema>;

export const approvalActionSchema = z.enum(["request", "approve", "reject", "revoke"]);
export type ApprovalAction = z.infer<typeof approvalActionSchema>;

export const approvalActorRoleSchema = z.enum(["user", "admin", "system"]);
export type ApprovalActorRole = z.infer<typeof approvalActorRoleSchema>;

export const approvalEventSourceSchema = z.enum(["studio", "review", "delivery", "api", "legacy"]);
export type ApprovalEventSource = z.infer<typeof approvalEventSourceSchema>;

export const approvalActorSourceSchema = z.enum(["session", "localHost", "remoteControl", "system"]);
export type ApprovalActorSource = z.infer<typeof approvalActorSourceSchema>;

export const approvalEventSchema = z.strictObject({
  id,
  projectId: id,
  tenantId: z.string().trim().min(1).max(128).nullable(),
  operationId: z.string().trim().min(1).max(160),
  requestHash: sha256,
  targetType: approvalTargetTypeSchema,
  targetId: z.string().trim().min(1).max(160).nullable(),
  productionRevision: z.number().int().nonnegative(),
  targetRevision: z.number().int().nonnegative().nullable(),
  targetHash: sha256,
  action: approvalActionSchema,
  comment: z.string().trim().min(1).max(2000).optional(),
  actorId: z.string().trim().min(1).max(128),
  actorRole: approvalActorRoleSchema,
  actorSource: approvalActorSourceSchema,
  source: approvalEventSourceSchema,
  relatedEventId: id.optional(),
  createdAt: timestamp,
});
export type ApprovalEvent = z.infer<typeof approvalEventSchema>;

export const productionExportProfileSchema = z.strictObject({
  version: z.string().trim().min(1).max(64).default("production-export-v1"),
  width: z.number().int().min(2).max(8192),
  height: z.number().int().min(2).max(8192),
  fps: z.number().finite().positive().max(120),
  format: z.enum(["mp4", "mov"]),
  requireAudio: z.boolean().default(false),
  requireSubtitle: z.boolean().default(false),
});
export type ProductionExportProfile = z.infer<typeof productionExportProfileSchema>;

export const qcScopeSchema = z.enum(["production", "export", "delivery", "episode", "shot", "take", "timeline", "reviewPackage"]);
export type QcScope = z.infer<typeof qcScopeSchema>;

export const qcTargetTypeSchema = z.enum([
  "production",
  "episode",
  "scene",
  "shot",
  "take",
  "asset",
  "timeline",
  "reviewPackage",
  "delivery",
  "cost",
]);
export type QcTargetType = z.infer<typeof qcTargetTypeSchema>;

export const qcSeveritySchema = z.enum(["blocking", "warning", "info"]);
export type QcSeverity = z.infer<typeof qcSeveritySchema>;

export const qcFindingSchema = z.strictObject({
  code: z.string().trim().min(1).max(160),
  severity: qcSeveritySchema,
  targetType: qcTargetTypeSchema,
  targetId: z.string().trim().min(1).max(160).nullable(),
  targetRevision: z.number().int().nonnegative().nullable(),
  targetHash: sha256.nullable(),
  message: z.string().trim().min(1).max(4000),
  remediation: z.string().trim().min(1).max(2000).nullable(),
});
export type QcFinding = z.infer<typeof qcFindingSchema>;

export const qcRunStatusSchema = z.enum(["passed", "blocked", "failed", "cancelled"]);
export type QcRunStatus = z.infer<typeof qcRunStatusSchema>;

export const qcRunSchema = z.strictObject({
  id,
  projectId: id,
  tenantId: z.string().trim().min(1).max(128).nullable(),
  operationId: z.string().trim().min(1).max(160),
  requestHash: sha256,
  scope: qcScopeSchema,
  targetType: qcTargetTypeSchema,
  targetId: z.string().trim().min(1).max(160).nullable(),
  productionRevision: z.number().int().nonnegative(),
  targetRevision: z.number().int().nonnegative().nullable(),
  sourceHash: sha256,
  timelineHash: sha256.nullable(),
  exportProfile: productionExportProfileSchema.optional(),
  ruleSetVersion: z.string().trim().min(1).max(120),
  status: qcRunStatusSchema,
  checkedBy: z.string().trim().min(1).max(128).nullable(),
  checkedAt: timestamp,
  findings: z.array(qcFindingSchema).max(1000).default([]),
});
export type QcRun = z.infer<typeof qcRunSchema>;

export const reviewVerificationMaterialSchema = z.enum(["rights", "titleConfirmation"]);
export type ReviewVerificationMaterial = z.infer<typeof reviewVerificationMaterialSchema>;

export const reviewVerificationStatusSchema = z.enum(["verified", "rejected", "stale"]);
export type ReviewVerificationStatus = z.infer<typeof reviewVerificationStatusSchema>;

export const reviewVerificationEventSchema = z.strictObject({
  id,
  projectId: id,
  tenantId: z.string().trim().min(1).max(128).nullable(),
  operationId: z.string().trim().min(1).max(160),
  requestHash: sha256,
  packageDirectory: z.string().trim().min(1).max(4096),
  material: reviewVerificationMaterialSchema,
  filePath: z.string().trim().min(1).max(4096),
  fileHash: sha256,
  status: reviewVerificationStatusSchema,
  actorId: z.string().trim().min(1).max(128),
  actorRole: approvalActorRoleSchema,
  actorSource: approvalActorSourceSchema,
  comment: z.string().trim().min(1).max(2000).optional(),
  createdAt: timestamp,
});
export type ReviewVerificationEvent = z.infer<typeof reviewVerificationEventSchema>;

export const deliveryStatusSchema = z.enum(["prepared", "deliveryReady", "deliveryApproved", "delivered", "stale", "rejected", "revoked"]);
export type DeliveryStatus = z.infer<typeof deliveryStatusSchema>;

export const deliveryOutputSchema = z.strictObject({
  assetId: id.nullable(),
  path: z.string().trim().min(1).max(4096),
  mimeType: z.string().trim().min(1).max(256),
  bytes: z.number().int().nonnegative(),
  sha256,
  exportedAt: timestamp,
});
export type DeliveryOutput = z.infer<typeof deliveryOutputSchema>;

export const deliveryTargetSchema = z.strictObject({
  episodeIds: z.array(id).max(1000).default([]),
  shotIds: z.array(id).max(5000).default([]),
  selectedTakes: z.array(z.strictObject({
    shotId: id,
    takeId: id,
    assetId: id.nullable(),
  })).max(5000).default([]),
});
export type DeliveryTarget = z.infer<typeof deliveryTargetSchema>;

export const deliveryReviewPackageSchema = z.strictObject({
  packageDirectory: z.string().trim().min(1).max(4096),
  manifestSha256: sha256.nullable(),
  rightsFileHash: sha256.nullable(),
  titleFileHash: sha256.nullable(),
  status: z.enum(["valid", "missing", "stale", "rejected"]),
});
export type DeliveryReviewPackage = z.infer<typeof deliveryReviewPackageSchema>;

export const deliveryCostReferenceSchema = z.strictObject({
  operationId: z.string().trim().min(1).max(160),
  ledgerEntryIds: z.array(id).max(1000).default([]),
  currency: projectBudgetCurrencySchema,
  status: projectBudgetLedgerStatusSchema,
  amount: projectBudgetDecimalAmountSchema.nullable(),
});
export type DeliveryCostReference = z.infer<typeof deliveryCostReferenceSchema>;

export const deliveryQcSummarySchema = z.strictObject({
  status: qcRunStatusSchema,
  ruleSetVersion: z.string().trim().min(1).max(120),
  blockingCount: z.number().int().nonnegative(),
  warningCount: z.number().int().nonnegative(),
});
export type DeliveryQcSummary = z.infer<typeof deliveryQcSummarySchema>;

export const deliverySupportingArtifactSchema = z.strictObject({
  kind: z.string().trim().min(1).max(80),
  path: z.string().trim().min(1).max(4096),
  sha256,
});
export type DeliverySupportingArtifact = z.infer<typeof deliverySupportingArtifactSchema>;

export const deliveryRecordSchema = z.strictObject({
  id,
  projectId: id,
  tenantId: z.string().trim().min(1).max(128).nullable(),
  operationId: z.string().trim().min(1).max(160),
  requestHash: sha256,
  status: deliveryStatusSchema,
  sourceProductionRevision: z.number().int().nonnegative(),
  registeredProductionRevision: z.number().int().nonnegative().nullable(),
  sourceHash: sha256,
  timelineHash: sha256,
  selectionHash: sha256,
  output: deliveryOutputSchema,
  exportProfile: productionExportProfileSchema,
  target: deliveryTargetSchema,
  qcRunId: id,
  qcSummary: deliveryQcSummarySchema,
  deliveryApprovalEventId: id.nullable(),
  reviewPackage: deliveryReviewPackageSchema,
  costReferences: z.array(deliveryCostReferenceSchema).max(5000).default([]),
  supportingArtifacts: z.array(deliverySupportingArtifactSchema).max(100).default([]),
  createdBy: z.string().trim().min(1).max(128),
  createdAt: timestamp,
  deliveredBy: z.string().trim().min(1).max(128).nullable(),
  deliveredAt: timestamp.nullable(),
  updatedAt: timestamp,
  revision: z.number().int().nonnegative().default(0),
});
export type DeliveryRecord = z.infer<typeof deliveryRecordSchema>;

export const deliveryTransitionSchema = z.strictObject({
  id,
  deliveryId: id,
  operationId: z.string().trim().min(1).max(160),
  requestHash: sha256,
  fromStatus: deliveryStatusSchema.nullable(),
  toStatus: deliveryStatusSchema,
  actorId: z.string().trim().min(1).max(128),
  actorRole: approvalActorRoleSchema,
  actorSource: approvalActorSourceSchema,
  reason: z.string().trim().min(1).max(2000).optional(),
  createdAt: timestamp,
});
export type DeliveryTransition = z.infer<typeof deliveryTransitionSchema>;

export const governanceFileSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  revision: z.number().int().nonnegative().default(0),
  projectId: id.optional(),
  workspaceKey: sha256.optional(),
  tenantId: z.string().trim().min(1).max(128).nullable().optional(),
  approvalEvents: z.array(approvalEventSchema).default([]),
  qcRuns: z.array(qcRunSchema).default([]),
  reviewVerificationEvents: z.array(reviewVerificationEventSchema).default([]),
  deliveryRecords: z.array(deliveryRecordSchema).default([]),
  deliveryTransitions: z.array(deliveryTransitionSchema).default([]),
  updatedAt: timestamp.default(0),
}).passthrough().superRefine((file, context) => {
  const recordIds = new Set<string>();
  const operationIds = new Set<string>();
  const checkRecord = (recordId: string, operationId: string, path: string) => {
    if (recordIds.has(recordId)) {
      context.addIssue({ code: "custom", message: "治理记录 ID 不能重复", path: [path] });
      return false;
    }
    if (operationIds.has(operationId)) {
      context.addIssue({ code: "custom", message: "同一治理 operationId 不能重复", path: [path] });
      return false;
    }
    recordIds.add(recordId);
    operationIds.add(operationId);
    return true;
  };
  for (const event of file.approvalEvents) {
    if (!checkRecord(event.id, event.operationId, "approvalEvents")) break;
  }
  for (const run of file.qcRuns) {
    if (!checkRecord(run.id, run.operationId, "qcRuns")) break;
  }
  for (const event of file.reviewVerificationEvents) {
    if (!checkRecord(event.id, event.operationId, "reviewVerificationEvents")) break;
  }
  for (const record of file.deliveryRecords) {
    if (!checkRecord(record.id, record.operationId, "deliveryRecords")) break;
  }
  for (const transition of file.deliveryTransitions) {
    if (!checkRecord(transition.id, transition.operationId, "deliveryTransitions")) break;
  }
});
export type GovernanceFile = z.infer<typeof governanceFileSchema>;

export type ApprovalEffectiveStatus = "not_requested" | "pending" | "approved" | "rejected" | "revoked" | "stale";

export type ApprovalState = {
  targetType: ApprovalTargetType;
  targetId: string | null;
  productionRevision: number;
  targetRevision: number | null;
  targetHash: string;
  status: ApprovalEffectiveStatus;
  effectiveEvent: ApprovalEvent | null;
  events: ApprovalEvent[];
  historicalEventCount: number;
};