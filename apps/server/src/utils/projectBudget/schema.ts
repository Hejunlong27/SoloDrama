import { z } from "zod";
import {
  projectBudgetCurrencySchema,
  projectBudgetDecimalAmountSchema,
  projectBudgetLedgerEntrySchema,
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
