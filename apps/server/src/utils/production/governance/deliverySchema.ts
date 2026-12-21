import { z } from "zod";
import { productionExportProfileSchema } from "@solodrama/production";

export const deliveryExportInputSchema = z.strictObject({
  operationId: z.string().trim().min(1).max(160),
  requestId: z.string().trim().min(1).max(160).optional(),
  expectedProductionRevision: z.number().int().nonnegative(),
  outputPath: z.string().trim().min(1).max(4096),
  exportProfile: productionExportProfileSchema.optional(),
  registerAsset: z.boolean().optional(),
});
export type DeliveryExportInput = z.infer<typeof deliveryExportInputSchema>;

export const deliveryDeliverInputSchema = z.strictObject({
  operationId: z.string().trim().min(1).max(160),
  requestId: z.string().trim().min(1).max(160).optional(),
  deliveryId: z.uuid(),
  expectedDeliveryRevision: z.number().int().nonnegative(),
  note: z.string().trim().max(2000).optional(),
});
export type DeliveryDeliverInput = z.infer<typeof deliveryDeliverInputSchema>;

export const deliveryListQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});
export type DeliveryListQuery = z.infer<typeof deliveryListQuerySchema>;