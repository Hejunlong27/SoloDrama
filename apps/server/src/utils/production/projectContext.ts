import { readFile, realpath } from "@solodrama/file";
import { join } from "node:path";
import type { ProductionDocument } from "@solodrama/production";
import { loadProduction } from "./store";

export type ProductionProjectContext = {
  styleKey: string;
  stylePrompt: string;
  aspectRatio: string;
  width?: number;
  height?: number;
  generationModels: Partial<Record<"text" | "image" | "video" | "audio", { providerId: string; modelId: string }>>;
};

function inferredStylePrompt(document?: ProductionDocument) {
  const locked = document?.creationContext?.styleLock?.trim();
  if (locked) return locked;
  const prompts = [
    ...(document?.characters ?? []).map(item => item.imagePrompt),
    ...(document?.locations ?? []).map(item => item.imagePrompt),
    ...(document?.props ?? []).map(item => item.imagePrompt),
  ];
  for (const prompt of prompts) {
    const text = prompt?.trim();
    if (!text) continue;
    // ACT: 只取提示词开头的画风句，避免把某个角色的服装、构图或参考图约束误当成全项目画风。
    const sentences = text.replace(/\s+/g, " ").split(/(?<=[。！？!?])\s*/);
    const styleSentence = sentences.slice(0, 4).find(sentence => sentence.length <= 300 && /(?:2D|3D|CG|动画|写实|国漫|二次元|像素|黏土|水墨|赛博|风格|画风)/i.test(sentence));
    if (styleSentence) return styleSentence.trim();
  }
  return "";
}

export async function readProductionProjectContext(cwd: string, document?: ProductionDocument): Promise<ProductionProjectContext> {
  try {
    const root = await realpath(cwd);
    const value = JSON.parse(await readFile(join(root, ".solodrama/project.json"), "utf8")) as Record<string, unknown>;
    const currentDocument = document ?? (typeof value.stylePrompt === "string" && value.stylePrompt.trim() ? undefined : await loadProduction(root).catch(() => undefined));
    const generationModels = value.generationModels && typeof value.generationModels === "object" && !Array.isArray(value.generationModels)
      ? value.generationModels as ProductionProjectContext["generationModels"] : {};
    return {
      styleKey: typeof value.styleKey === "string" ? value.styleKey : "",
      stylePrompt: (typeof value.stylePrompt === "string" ? value.stylePrompt.trim() : "") || inferredStylePrompt(currentDocument),
      aspectRatio: typeof value.aspectRatio === "string" ? value.aspectRatio : "9:16",
      width: typeof value.width === "number" ? value.width : undefined,
      height: typeof value.height === "number" ? value.height : undefined,
      generationModels,
    };
  } catch {
    const currentDocument = document ?? await loadProduction(cwd).catch(() => undefined);
    return { styleKey: "", stylePrompt: inferredStylePrompt(currentDocument), aspectRatio: currentDocument?.output.aspectRatio || "9:16", width: currentDocument?.output.width, height: currentDocument?.output.height, generationModels: {} };
  }
}

export function applyProjectStyle(prompt: string, stylePrompt: string) {
  const base = prompt.trim();
  const style = stylePrompt.trim();
  if (!style) return base;
  const constraint = `【项目统一画风｜最高优先级】\n${style}\n如果上文出现其他画风描述，一律以本段项目画风为准。`;
  if (base.includes(style) && base.includes("项目统一画风｜最高优先级")) return base;
  return [base, constraint].filter(Boolean).join("\n\n");
}
