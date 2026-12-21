import { z } from "zod";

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

export const approvalActorSourceSchema = z.enum(["session", "localHost", "system"]);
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

export const governanceFileSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  revision: z.number().int().nonnegative().default(0),
  projectId: id.optional(),
  workspaceKey: sha256.optional(),
  tenantId: z.string().trim().min(1).max(128).nullable().optional(),
  approvalEvents: z.array(approvalEventSchema).default([]),
  updatedAt: timestamp.default(0),
}).passthrough().superRefine((file, context) => {
  const eventIds = new Set<string>();
  const operationIds = new Set<string>();
  for (const event of file.approvalEvents) {
    if (eventIds.has(event.id)) {
      context.addIssue({ code: "custom", message: "治理事件 ID 不能重复", path: ["approvalEvents"] });
      break;
    }
    if (operationIds.has(event.operationId)) {
      context.addIssue({ code: "custom", message: "同一治理 operationId 不能重复", path: ["approvalEvents"] });
      break;
    }
    eventIds.add(event.id);
    operationIds.add(event.operationId);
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
