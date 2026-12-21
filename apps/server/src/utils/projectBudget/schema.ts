import { z } from "zod";
import {
  projectBudgetCurrencySchema,
  projectBudgetDecimalAmountSchema,
  projectBudgetLedgerEntrySchema,
  projectBudgetLedgerStatusSchema,
  projectBudgetOperationTypeSchema,
} from "@solodrama/production";

export const projectBudgetLimitUpdateSchema = z.strictObject({
  currency: projectBudgetCurrencySchema,
  amount: projectBudgetDecimalAmountSchema.nullable(),
});
export type ProjectBudgetLimitUpdate = z.infer<typeof projectBudgetLimitUpdateSchema>;

export const projectBudgetUpdateSchema = z.strictObject({
  currency: projectBudgetCurrencySchema.optional(),
  limits: z.array(projectBudgetLimitUpdateSchema).min(1).max(32),
  reason: z.string().trim().min(1).max(500).optional(),
}).superRefine((input, context) => {
  const currencies = input.limits.map(item => item.currency.trim().toUpperCase());
  if (new Set(currencies).size !== currencies.length) {
    context.addIssue({ code: "custom", message: "同一预算更新中币种不能重复", path: ["limits"] });
  }
});
export type ProjectBudgetUpdateInput = z.infer<typeof projectBudgetUpdateSchema>;

export const projectBudgetLedgerInputSchema = projectBudgetLedgerEntrySchema.omit({
  id: true,
  projectId: true,
  tenantId: true,
  createdAt: true,
  updatedAt: true,
  budgetRevision: true,
});
export type ProjectBudgetLedgerInput = z.infer<typeof projectBudgetLedgerInputSchema>;

export const projectBudgetSummaryOptionsSchema = z.strictObject({
  currency: projectBudgetCurrencySchema.optional(),
});
export type ProjectBudgetSummaryOptions = z.infer<typeof projectBudgetSummaryOptionsSchema>;

const linkageShape = {
  batchId: z.uuid().optional(),
  batchItemId: z.uuid().optional(),
  episodeId: z.uuid().optional(),
  shotId: z.uuid().optional(),
  generationJobId: z.uuid().optional(),
  episodeVideoJobId: z.uuid().optional(),
  mediaTaskId: z.uuid().optional(),
  attemptId: z.uuid().optional(),
  walletRequestId: z.string().trim().min(1).max(128).optional(),
  provider: z.string().trim().min(1).max(256).optional(),
  model: z.string().trim().min(1).max(256).optional(),
};

export const projectBudgetLedgerQuerySchema = z.strictObject({
  currency: projectBudgetCurrencySchema.optional(),
  operationId: z.string().trim().min(1).max(160).optional(),
  operationType: projectBudgetOperationTypeSchema.optional(),
  status: projectBudgetLedgerStatusSchema.optional(),
  ...linkageShape,
  from: z.coerce.number().finite().nonnegative().optional(),
  to: z.coerce.number().finite().nonnegative().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(200),
  offset: z.coerce.number().int().min(0).default(0),
}).superRefine((input, context) => {
  if (input.from !== undefined && input.to !== undefined && input.from > input.to) {
    context.addIssue({ code: "custom", message: "查询起始时间不能晚于结束时间", path: ["from"] });
  }
});
export type ProjectBudgetLedgerQuery = z.infer<typeof projectBudgetLedgerQuerySchema>;

export const projectBudgetReserveInputSchema = z.strictObject({
  operationId: z.string().trim().min(1).max(160),
  operationType: projectBudgetOperationTypeSchema,
  currency: projectBudgetCurrencySchema,
  estimatedAmount: projectBudgetDecimalAmountSchema.optional(),
  reservedAmount: projectBudgetDecimalAmountSchema.optional(),
  ...linkageShape,
  requestId: z.string().trim().min(1).max(128).optional(),
}).superRefine((input, context) => {
  if (input.reservedAmount === undefined && input.estimatedAmount === undefined) {
    context.addIssue({ code: "custom", message: "预算预占必须提供已知金额；未知报价不能直接派发", path: ["reservedAmount"] });
  }
});
export type ProjectBudgetReserveInput = z.infer<typeof projectBudgetReserveInputSchema>;
export const projectBudgetUnknownReserveInputSchema = z.strictObject({
  operationId: z.string().trim().min(1).max(160),
  operationType: projectBudgetOperationTypeSchema,
  currency: projectBudgetCurrencySchema,
  ...linkageShape,
  requestId: z.string().trim().min(1).max(128).optional(),
});
export type ProjectBudgetUnknownReserveInput = z.infer<typeof projectBudgetUnknownReserveInputSchema>;

export const projectBudgetSettleInputSchema = z.strictObject({
  operationId: z.string().trim().min(1).max(160),
  currency: projectBudgetCurrencySchema.optional(),
  settledAmount: projectBudgetDecimalAmountSchema,
  releasedAmount: projectBudgetDecimalAmountSchema.optional(),
  ...linkageShape,
  requestId: z.string().trim().min(1).max(128).optional(),
});
export type ProjectBudgetSettleInput = z.infer<typeof projectBudgetSettleInputSchema>;

export const projectBudgetReleaseInputSchema = z.strictObject({
  operationId: z.string().trim().min(1).max(160),
  currency: projectBudgetCurrencySchema.optional(),
  releasedAmount: projectBudgetDecimalAmountSchema.optional(),
  reason: z.string().trim().min(1).max(500).optional(),
  requestId: z.string().trim().min(1).max(128).optional(),
});
export type ProjectBudgetReleaseInput = z.infer<typeof projectBudgetReleaseInputSchema>;

export const projectBudgetReconcileActionSchema = z.enum(["notSubmitted", "usage", "actual", "acceptedUnknown", "unknown", "reverse"]);
export type ProjectBudgetReconcileAction = z.infer<typeof projectBudgetReconcileActionSchema>;

export const projectBudgetReconcileInputSchema = z.strictObject({
  operationId: z.string().trim().min(1).max(160),
  action: projectBudgetReconcileActionSchema,
  currency: projectBudgetCurrencySchema.optional(),
  settledAmount: projectBudgetDecimalAmountSchema.optional(),
  reservedAmount: projectBudgetDecimalAmountSchema.optional(),
  releasedAmount: projectBudgetDecimalAmountSchema.optional(),
  targetEntryId: z.uuid().optional(),
  note: z.string().trim().min(1).max(1000).optional(),
  ...linkageShape,
  requestId: z.string().trim().min(1).max(128).optional(),
}).superRefine((input, context) => {
  if ((input.action === "usage" || input.action === "actual") && input.settledAmount === undefined) {
    context.addIssue({ code: "custom", message: "记录实际费用必须提供 settledAmount", path: ["settledAmount"] });
  }
});
export type ProjectBudgetReconcileInput = z.infer<typeof projectBudgetReconcileInputSchema>;
