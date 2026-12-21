import { z } from "zod";
import type { ToolPlugin } from "@solodrama/tools-scaffold/runtime";

const BUDGET_PATH = ".solodrama/budget.json";
const configSchema = z.object({
  currency: z.string().trim().min(1).max(16).default("CNY"),
  warnPercent: z.number().int().min(1).max(100).default(80),
}).strict();
const entrySchema = z.object({
  id: z.string(),
  amount: z.number().finite().nonnegative().nullable(),
  currency: z.string(),
  category: z.string(),
  provider: z.string().optional(),
  model: z.string().optional(),
  taskId: z.string().optional(),
  note: z.string().optional(),
  createdAt: z.string(),
});
const budgetFileSchema = z.object({
  currency: z.string().default("CNY"),
  budget: z.number().finite().nonnegative().nullable().default(null),
  entries: z.array(entrySchema).default([]),
}).passthrough();
type BudgetFile = z.infer<typeof budgetFileSchema>;

const requestSchema = z.strictObject({
  action: z.enum(["summary", "setBudget", "record", "recordUnknown", "removeEntry"]).describe("操作类型"),
  budget: z.number().finite().nonnegative().optional().describe("setBudget 必填，项目总预算"),
  amount: z.number().finite().positive().optional().describe("record 已停用"),
  currency: z.string().trim().min(1).max(16).optional().describe("币种"),
  category: z.string().trim().min(1).max(100).optional().describe("成本类别"),
  provider: z.string().trim().max(200).optional().describe("供应商名称或 ID"),
  model: z.string().trim().max(200).optional().describe("模型名称或 ID"),
  taskId: z.string().trim().max(200).optional().describe("供应商任务 ID"),
  note: z.string().trim().max(2000).optional().describe("备注或任务说明"),
  entryId: z.string().trim().min(1).optional().describe("removeEntry 已停用"),
});

function parseBudget(text: string, currency: string): BudgetFile {
  if (!text.trim()) return budgetFileSchema.parse({ currency, budget: null, entries: [] });
  try { return budgetFileSchema.parse(JSON.parse(text)); }
  catch (error) { throw new Error("预算文件格式无效：" + (error instanceof Error ? error.message : String(error))); }
}

async function readLegacyBudget(context: Parameters<ToolPlugin["createTools"]>[0], currency: string) {
  const path = await context.resolvePath(BUDGET_PATH);
  const bytes = await context.files.readFile(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return Buffer.from("");
    throw error;
  });
  return parseBudget(bytes.toString("utf8"), currency);
}

function legacySummary(data: BudgetFile, warnPercent: number) {
  const known = data.entries.filter(entry => entry.amount !== null) as Array<z.infer<typeof entrySchema> & { amount: number }>;
  const unknownCost = data.entries.length - known.length;
  const spent = known.reduce((sum, entry) => sum + entry.amount, 0);
  const remaining = data.budget === null ? null : data.budget - spent;
  const percent = data.budget && data.budget > 0 ? spent / data.budget * 100 : null;
  return {
    currency: data.currency,
    budget: data.budget,
    spent,
    remaining,
    percent: percent === null ? null : Math.round(percent * 100) / 100,
    warning: percent !== null && percent >= warnPercent,
    unknownCost,
    entries: data.entries.length,
  };
}

function decimalString(value: number) {
  if (!Number.isFinite(value) || value < 0) throw new Error("项目预算金额无效");
  const fixed = value.toFixed(6);
  if (!/^\d+(?:\.\d{1,6})?$/.test(fixed)) throw new Error("项目预算金额超出支持范围");
  const [whole, fraction = ""] = fixed.split(".");
  const trimmed = fraction.replace(/0+$/, "");
  return trimmed ? `${whole}.${trimmed}` : whole;
}

function primaryCurrency(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const record = value as Record<string, unknown>;
  if (typeof record.primaryCurrency === "string" && record.primaryCurrency.trim()) return record.primaryCurrency.trim();
  if (typeof record.currency === "string" && record.currency.trim()) return record.currency.trim();
  return undefined;
}

const plugin: ToolPlugin = {
  validateConfig: config => configSchema.parse(config),
  createTools(context) {
    const config = configSchema.parse(context.config);
    return [{
      name: "projectBudget",
      label: "项目预算管理",
      description: "读取服务端项目预算与账本，或在用户明确要求时通过服务端预算服务调整项目总预算。实际费用由统一任务/钱包链路结算，不能由 Agent 直接写入或删除。",
      promptSnippet: "项目付费生成前通过服务端预算汇总检查额度；实际费用由统一任务/钱包自动记账，不能把未知费用写成 0。",
      promptGuidelines: [
        "首次使用先调用 summary 读取服务端项目预算。",
        "setBudget 仅用于用户明确要求修改项目预算；修改必须经过服务端 CAS 并保留历史记录。",
        "record、recordUnknown、removeEntry 已停用；禁止通过 Agent 直接改写或删除预算账本。",
        "项目预算与节点单任务上限均在服务端执行门禁；预算内任务不要反复要求确认。",
      ],
      parameters: z.toJSONSchema(requestSchema, { io: "input", target: "draft-07" }),
      async execute(_id, params) {
        const request = requestSchema.parse(params);
        if (request.action === "summary") {
          if (context.projectBudget) {
            const value = await context.projectBudget.summary(request.currency ? { currency: request.currency } : {});
            return { content: [{ type: "text", text: JSON.stringify(value, null, 2) }], details: value };
          }
          const data = await readLegacyBudget(context, config.currency);
          const value = legacySummary(data, config.warnPercent);
          return { content: [{ type: "text", text: JSON.stringify(value, null, 2) }], details: value };
        }
        if (request.action === "setBudget") {
          if (!context.projectBudget) throw new Error("当前环境未提供服务端项目预算服务，不能直接写入预算文件");
          if (request.budget === undefined) throw new Error("setBudget 需要 budget");
          const current = await context.projectBudget.summary();
          const currency = request.currency?.trim().toUpperCase() || primaryCurrency(current) || config.currency;
          const amount = decimalString(request.budget);
          const updated = await context.projectBudget.update({
            currency,
            limits: [{ currency, amount }],
            reason: "Agent 调整项目预算",
          });
          return { content: [{ type: "text", text: `项目预算已通过服务端预算服务更新：${amount} ${currency}` }], details: updated };
        }
        throw new Error("项目预算已由服务端统一管理，不能通过 Agent 直接写入或删除成本记录；请通过统一媒体任务、钱包结算与成本台账处理。");
      },
    }];
  },
};

export default plugin;
