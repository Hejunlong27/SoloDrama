import { z } from "zod";
import { productionExportProfileSchema, qcScopeSchema } from "@solodrama/production";

export const qcRunInputSchema = z.strictObject({
  operationId: z.string().trim().min(1).max(160),
  requestId: z.string().trim().min(1).max(160).optional(),
  expectedProductionRevision: z.number().int().nonnegative(),
  scope: qcScopeSchema,
  targetId: z.string().trim().min(1).max(160).optional(),
  exportProfile: productionExportProfileSchema.optional(),
  ruleSetVersion: z.string().trim().min(1).max(120).optional(),
});
export type QcRunInput = z.infer<typeof qcRunInputSchema>;

export const qcRunQuerySchema = z.strictObject({ runId: z.uuid() });
export type QcRunQuery = z.infer<typeof qcRunQuerySchema>;