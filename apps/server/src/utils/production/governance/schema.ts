import { z } from "zod";
import { approvalActionSchema, approvalEventSourceSchema, approvalTargetTypeSchema } from "@solodrama/production";

export const approvalEventInputSchema = z.strictObject({
  operationId: z.string().trim().min(1).max(160),
  requestId: z.string().trim().min(1).max(160).optional(),
  targetType: approvalTargetTypeSchema,
  targetId: z.string().trim().min(1).max(160).nullable().optional(),
  expectedProductionRevision: z.number().int().nonnegative(),
  expectedTargetHash: z.string().regex(/^[a-f0-9]{64}$/),
  action: approvalActionSchema,
  comment: z.string().trim().min(1).max(2000).optional(),
  source: approvalEventSourceSchema.optional(),
}).superRefine((input, context) => {
  const targetless = input.targetType === "production" || input.targetType === "timeline";
  if (targetless && input.targetId) context.addIssue({ code: "custom", message: "该审批目标不能指定 targetId", path: ["targetId"] });
  if (!targetless && !input.targetId) context.addIssue({ code: "custom", message: "该审批目标必须指定 targetId", path: ["targetId"] });
});
export type ApprovalEventInput = z.infer<typeof approvalEventInputSchema>;

export const approvalListQuerySchema = z.strictObject({
  targetType: approvalTargetTypeSchema.optional(),
  targetId: z.string().trim().min(1).max(160).optional(),
  includeHistory: z.union([z.boolean(), z.enum(["true", "false"])]).optional(),
}).superRefine((input, context) => {
  if (input.targetType && input.targetType !== "production" && input.targetType !== "timeline" && !input.targetId) {
    context.addIssue({ code: "custom", message: "查询实体审批状态必须提供 targetId", path: ["targetId"] });
  }
});
export type ApprovalListQuery = z.infer<typeof approvalListQuerySchema>;
