import { z } from "zod";

const projectBudgetId = z.uuid();
const projectBudgetTimestamp = z.number().finite().nonnegative();
const projectBudgetDecimalAmount = z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/).max(32);
const projectBudgetSha256 = z.string().regex(/^[a-f0-9]{64}$/);

export const projectBudgetCurrencySchema = z.string().trim().min(1).max(16).regex(/^[A-Za-z0-9._-]+$/, "币种代码无效");
export const projectBudgetDecimalAmountSchema = projectBudgetDecimalAmount;

export function normalizeProjectBudgetCurrency(value: string) {
  return projectBudgetCurrencySchema.parse(value).toUpperCase();
}

export const projectBudgetOperationTypeSchema = z.enum([
  "mediaTask",
  "productionMedia",
  "episodeVideo",
  "longVideo",
  "canvasMedia",
  "agentMedia",
  "textModel",
  "other",
]);
export type ProjectBudgetOperationType = z.infer<typeof projectBudgetOperationTypeSchema>;

export const projectBudgetLedgerStatusSchema = z.enum([
  "estimated",
  "reserved",
  "settled",
  "released",
  "pendingReview",
  "unknown",
  "reversed",
]);
export type ProjectBudgetLedgerStatus = z.infer<typeof projectBudgetLedgerStatusSchema>;

export const legacyBudgetEntrySchema = z.object({
  id: z.string().trim().min(1).max(160),
  amount: z.number().finite().nonnegative().nullable(),
  currency: projectBudgetCurrencySchema,
  category: z.string().trim().min(1).max(120),
  provider: z.string().trim().max(256).optional(),
  model: z.string().trim().max(256).optional(),
  taskId: z.string().trim().max(256).optional(),
  note: z.string().max(4000).optional(),
  createdAt: z.string().min(1).max(80),
}).passthrough();
export type LegacyBudgetEntry = z.infer<typeof legacyBudgetEntrySchema>;

export const projectBudgetLimitSchema = z.strictObject({
  currency: projectBudgetCurrencySchema,
  amount: projectBudgetDecimalAmount,
});
export type ProjectBudgetLimit = z.infer<typeof projectBudgetLimitSchema>;

export const projectBudgetLedgerEntrySchema = z.strictObject({
  id: projectBudgetId,
  operationId: z.string().trim().min(1).max(160),
  projectId: projectBudgetId,
  tenantId: z.string().trim().min(1).max(128).nullable(),
  operationType: projectBudgetOperationTypeSchema,
  batchId: projectBudgetId.optional(),
  batchItemId: projectBudgetId.optional(),
  episodeId: projectBudgetId.optional(),
  shotId: projectBudgetId.optional(),
  generationJobId: projectBudgetId.optional(),
  episodeVideoJobId: projectBudgetId.optional(),
  mediaTaskId: projectBudgetId.optional(),
  attemptId: projectBudgetId.optional(),
  walletRequestId: z.string().trim().min(1).max(128).optional(),
  provider: z.string().trim().min(1).max(256).optional(),
  model: z.string().trim().min(1).max(256).optional(),
  currency: projectBudgetCurrencySchema,
  estimatedAmount: projectBudgetDecimalAmount.optional(),
  reservedAmount: projectBudgetDecimalAmount.optional(),
  settledAmount: projectBudgetDecimalAmount.optional(),
  releasedAmount: projectBudgetDecimalAmount.optional(),
  status: projectBudgetLedgerStatusSchema,
  relatedEntryId: projectBudgetId.optional(),
  reversalOf: projectBudgetId.optional(),
  actorId: z.string().trim().min(1).max(128).optional(),
  requestId: z.string().trim().min(1).max(128).optional(),
  error: z.string().max(4000).optional(),
  requestHash: projectBudgetSha256.optional(),
  note: z.string().trim().max(1000).optional(),
  projectRevision: z.number().int().nonnegative().optional(),
  budgetRevision: z.number().int().nonnegative().optional(),
  createdAt: projectBudgetTimestamp,
  settledAt: projectBudgetTimestamp.optional(),
  updatedAt: projectBudgetTimestamp,
});
export type ProjectBudgetLedgerEntry = z.infer<typeof projectBudgetLedgerEntrySchema>;
export type ProjectBudgetLedgerEntryInput = Omit<
  ProjectBudgetLedgerEntry,
  "id" | "projectId" | "tenantId" | "createdAt" | "updatedAt" | "budgetRevision"
>;

export const projectBudgetChangeSchema = z.strictObject({
  id: projectBudgetId,
  revision: z.number().int().nonnegative(),
  actorId: z.string().trim().min(1).max(128),
  actorRole: z.enum(["user", "admin", "system"]),
  currency: projectBudgetCurrencySchema,
  previousLimit: projectBudgetDecimalAmount.nullable(),
  nextLimit: projectBudgetDecimalAmount.nullable(),
  reason: z.string().trim().min(1).max(500).optional(),
  createdAt: projectBudgetTimestamp,
});
export type ProjectBudgetChange = z.infer<typeof projectBudgetChangeSchema>;

export const projectBudgetFileSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  revision: z.number().int().nonnegative().default(0),
  projectId: projectBudgetId.optional(),
  workspaceKey: projectBudgetSha256.optional(),
  tenantId: z.string().trim().min(1).max(128).nullable().optional(),
  currency: projectBudgetCurrencySchema.default("CNY"),
  budget: z.number().finite().nonnegative().nullable().default(null),
  entries: z.array(legacyBudgetEntrySchema).default([]),
  limits: z.array(projectBudgetLimitSchema).default([]),
  ledger: z.array(projectBudgetLedgerEntrySchema).default([]),
  history: z.array(projectBudgetChangeSchema).default([]),
  updatedAt: projectBudgetTimestamp.default(0),
}).passthrough().superRefine((file, context) => {
  const limits = new Set<string>();
  for (const limit of file.limits) {
    const currency = limit.currency.trim().toUpperCase();
    if (limits.has(currency)) {
      context.addIssue({ code: "custom", message: "预算限额币种不能重复", path: ["limits"] });
      break;
    }
    limits.add(currency);
  }
  const ledgerIds = new Set<string>();
  const operationScopes = new Map<string, { currency: string; projectId: string; tenantId: string | null }>();
  for (const entry of file.ledger) {
    if (ledgerIds.has(entry.id)) {
      context.addIssue({ code: "custom", message: "预算流水 ID 不能重复", path: ["ledger"] });
      break;
    }
    ledgerIds.add(entry.id);
    const currency = entry.currency.trim().toUpperCase();
    const existing = operationScopes.get(entry.operationId);
    if (existing && (existing.currency !== currency || existing.projectId !== entry.projectId || existing.tenantId !== entry.tenantId)) {
      context.addIssue({ code: "custom", message: "同一预算操作的币种、项目或租户不一致", path: ["ledger"] });
    } else if (!existing) {
      operationScopes.set(entry.operationId, { currency, projectId: entry.projectId, tenantId: entry.tenantId });
    }
  }
  for (const [index, entry] of file.ledger.entries()) {
    if (entry.status === "reversed" && !entry.reversalOf) {
      context.addIssue({ code: "custom", message: "冲正流水必须关联原流水", path: ["ledger", index, "reversalOf"] });
    }
    if (entry.reversalOf === entry.id) {
      context.addIssue({ code: "custom", message: "流水不能冲正自身", path: ["ledger", index, "reversalOf"] });
    }
    if (entry.relatedEntryId && !ledgerIds.has(entry.relatedEntryId)) {
      context.addIssue({ code: "custom", message: "关联流水不存在", path: ["ledger", index, "relatedEntryId"] });
    }
    if (entry.reversalOf && !ledgerIds.has(entry.reversalOf)) {
      context.addIssue({ code: "custom", message: "被冲正流水不存在", path: ["ledger", index, "reversalOf"] });
    } else if (entry.reversalOf) {
      const target = file.ledger.find(item => item.id === entry.reversalOf);
      if (target && target.operationId !== entry.operationId) context.addIssue({ code: "custom", message: "冲正流水必须与原流水属于同一操作", path: ["ledger", index, "reversalOf"] });
    }
  }
});
export type ProjectBudgetFile = z.infer<typeof projectBudgetFileSchema>;

export type ProjectBudgetCurrencySummary = {
  currency: string;
  limit: string | null;
  estimated: string;
  reserved: string;
  settled: string;
  legacySettled: string;
  released: string;
  pendingReview: string;
  available: string | null;
  overLimit: boolean;
  pendingReviewCount: number;
  unknownCount: number;
  unknownUnpricedCount: number;
  legacyUnknownCount: number;
};

export type ProjectBudgetSummary = {
  projectId: string;
  revision: number;
  primaryCurrency: string;
  updatedAt: number;
  currencies: ProjectBudgetCurrencySummary[];
  pendingReviewCount: number;
  unknownCount: number;
};

export type ProjectBudgetBreakdownRow = {
  key: string;
  label: string;
  currency: string;
  operationCount: number;
  entryCount: number;
  estimated: string;
  reserved: string;
  settled: string;
  released: string;
  pendingReview: string;
  unknownCount: number;
  pendingReviewCount: number;
  firstActivityAt: number;
  lastActivityAt: number;
};

export type ProjectBudgetBreakdowns = {
  byEpisode: ProjectBudgetBreakdownRow[];
  byShot: ProjectBudgetBreakdownRow[];
  byAssetGeneration: ProjectBudgetBreakdownRow[];
  byBatch: ProjectBudgetBreakdownRow[];
  byAttempt: ProjectBudgetBreakdownRow[];
  byProviderModel: ProjectBudgetBreakdownRow[];
  byDay: ProjectBudgetBreakdownRow[];
};
