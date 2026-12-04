import { readFile, realpath } from "@solodrama/file";
import { join } from "node:path";

export type ProductionProjectContext = {
  styleKey: string;
  stylePrompt: string;
  aspectRatio: string;
  width?: number;
  height?: number;
  generationModels: Partial<Record<"text" | "image" | "video" | "audio", { providerId: string; modelId: string }>>;
};

export async function readProductionProjectContext(cwd: string): Promise<ProductionProjectContext> {
  try {
    const root = await realpath(cwd);
    const value = JSON.parse(await readFile(join(root, ".solodrama/project.json"), "utf8")) as Record<string, unknown>;
    const generationModels = value.generationModels && typeof value.generationModels === "object" && !Array.isArray(value.generationModels)
      ? value.generationModels as ProductionProjectContext["generationModels"] : {};
    return {
      styleKey: typeof value.styleKey === "string" ? value.styleKey : "",
      stylePrompt: typeof value.stylePrompt === "string" ? value.stylePrompt.trim() : "",
      aspectRatio: typeof value.aspectRatio === "string" ? value.aspectRatio : "9:16",
      width: typeof value.width === "number" ? value.width : undefined,
      height: typeof value.height === "number" ? value.height : undefined,
      generationModels,
    };
  } catch {
    return { styleKey: "", stylePrompt: "", aspectRatio: "9:16", generationModels: {} };
  }
}

export function applyProjectStyle(prompt: string, stylePrompt: string) {
  const base = prompt.trim();
  const style = stylePrompt.trim();
  if (!style || base.includes(style)) return base;
  return [base, `统一项目画风约束：${style}`].filter(Boolean).join("\n");
}
