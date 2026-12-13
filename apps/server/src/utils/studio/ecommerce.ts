import { dirname } from "node:path";
import { mkdir, readFile, writeAtomic } from "@solodrama/file";
import { generateText } from "@/utils/production/ai";
import { resolveWorkspacePath } from "@/utils/workspace/files";

type EcommerceBrief = {
  entry?: "remakeVideo" | "product" | "character";
  template?: string;
  productName?: string;
  sellingPoints?: string;
  hook?: string;
  creative?: string;
  preference?: string;
};

export async function handoffEcommerce(input: { directory: string; providerId: string; modelId: string; signal: AbortSignal }) {
  const briefFile = await resolveWorkspacePath(input.directory, ".solodrama/ecommerce.json");
  const brief = JSON.parse(await readFile(briefFile.path, "utf8")) as EcommerceBrief;
  const prompt = `你是电商短剧策划与导演。请基于以下 Brief 输出一份可直接进入 Production 的电商短剧方案。

工作入口：${brief.entry ?? "product"}
模板：${brief.template || "无"}
商品：${brief.productName || "待补充"}
核心卖点：${brief.sellingPoints || "待补充"}
Hook：${brief.hook || "待补充"}
创意：${brief.creative || "待补充"}
风格偏好：${brief.preference || "待补充"}

输出必须包含：
1. 一句话卖点；
2. 3 个开头 Hook 备选；
3. 15-60 秒剧情结构；
4. 角色与商品关系；
5. 分镜表，字段为镜号、时长、景别、画面动作、对白/旁白、商品露出方式；
6. 拍摄或 AI 生成提示词；
7. 合规风险与避免事项。

只输出方案文本，不调用任何媒体生成工具，不声称已经生成或发布视频。`;
  const text = await generateText(input.providerId, input.modelId, "你是严谨的电商短剧策划，负责把商品卖点转化为合规、可拍摄、可生成的分镜方案。", prompt, input.signal, "电商短剧 Agent 执行失败");
  const output = await resolveWorkspacePath(input.directory, ".solodrama/ecommercePlan.md", true);
  await mkdir(dirname(output.path), { recursive: true });
  await writeAtomic(output.path, text);
  return { path: ".solodrama/ecommercePlan.md", content: text };
}