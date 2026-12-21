import { createToolConfig } from "@solodrama/tools-scaffold";

await createToolConfig({
  name: "projectBudget",
  displayName: "项目预算管理",
  description: "读取服务端项目预算与账本，或在用户明确要求时通过服务端预算服务调整项目总预算。",
  author: "SoloDrama",
  github: "",
  prompt: `项目预算由服务端统一管理，正式账本位于当前项目的 .solodrama/budget.json，但禁止 Agent 直接写入、删除或绕过服务端预算服务。每次付费生成由服务端在调用上游前统一检查与预占；实际费用由统一媒体任务/钱包链路自动结算。需要查看额度时调用 projectBudget 的 summary；用户明确要求修改预算时调用 setBudget，由服务端 CAS 更新并保留历史。record、recordUnknown、removeEntry 已停用，不得把未知费用写成 0。项目总预算与节点单任务上限均在服务端执行门禁；预算内任务不要反复询问批准，只有预算缺失、报价未知或超限时才询问。`,
  configRules: [
    { type: "input", field: "currency", title: "默认币种", value: "CNY" },
    { type: "inputNumber", field: "warnPercent", title: "预警阈值（%）", value: 80, props: { min: 1, max: 100, step: 1 } },
  ],
}, import.meta.url);
