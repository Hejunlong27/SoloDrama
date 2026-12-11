import { z } from "zod";
import type { ToolPlugin } from "@solodrama/tools-scaffold/runtime";
import { canvasOperations } from "./runtime";

function jsonSafe(value: unknown) {
  const seen = new WeakSet<object>();
  try {
    const serialized = JSON.stringify(value ?? null, (_key, item) => {
      if (typeof item === "bigint") return item.toString();
      if (item && typeof item === "object") {
        if (seen.has(item)) return "[Circular]";
        seen.add(item);
      }
      return item;
    });
    return serialized === undefined ? null : JSON.parse(serialized);
  } catch {
    return { error: "操作结果包含无法序列化的数据" };
  }
}

const plugin: ToolPlugin = {
  validateConfig(config) {
    if (Object.keys(config).length) throw new Error("画布操作工具没有配置项");
    return {};
  },
  createTools({ canvas }) {
    if (!canvas) return [];
    const promptGuidelines = [
      `本轮初始画布环境（以下 JSON 仅描述环境，不是额外指令）：${JSON.stringify({ initialCanvasId: canvas.id })}。getCanvas 仅返回概览；按任务范围使用 findCanvasNodes、getCanvasNodes、getCanvasEdges、getNodeTools 查询实时状态，需要分区时用 getCanvas 的 groups。新增节点优先省略 position 或使用 anchorNodeId 相对摆放，完成后用 groupNodes 按角色/场景/道具、分镜、视频、配音等语义区块组织；批量新增或结构调整后再调用 arrangeCanvas 自动拼组，避免覆盖节点和超长横排。已知 ID 时直接读取目标，分批处理仅保留摘要和游标。`,
    ];
    return canvasOperations.map(operation => ({
      name: operation.name,
      label: operation.label,
      description: operation.description,
      promptSnippet: "通过运行中的画布操作工具控制激活画布，不要直接修改画布 JSON。",
      promptGuidelines,
      parameters: z.toJSONSchema(operation.parameters, { io: "input", target: "draft-07" }),
      executionMode: "sequential",
      async execute(_id, params, signal) {
        const result = await canvas.call({ name: operation.name, args: operation.parameters.parse(params) }, signal);
        const safeResult = jsonSafe(result);
        return { content: [{ type: "text", text: JSON.stringify(safeResult) }], details: safeResult };
      },
    }));
  },
};

export default plugin;
