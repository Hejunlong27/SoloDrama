import type { BatchConfig, DramaPlan } from "./types";
import { getStylePrompt, styleByKey, styleLibrary } from "@solodrama/node-shared/styleLibrary";
import { readSoloDramaProject } from "@solodrama/tools-scaffold/project";
import type { ToolContext } from "@solodrama/tools-scaffold/runtime";

export const defaultStyleKeys: Record<BatchConfig["language"], string> = {
  en: "us-retro-hollywood",
  es: "magical-realism",
  zh: "short-form-drama",
};

function findStyle(value: string | undefined) {
  const input = value?.trim();
  if (!input) return undefined;
  return styleByKey.get(input) ?? styleLibrary.find(item => item.nameZh === input || item.nameEn.toLowerCase() === input.toLowerCase());
}

function promptForStyle(styleKey: string | undefined, language: BatchConfig["language"]) {
  const style = findStyle(styleKey);
  if (!style) return "";
  return (language === "zh" ? style.promptZh : style.promptEn || style.promptZh).trim();
}

export async function resolveDramaStyle(context: ToolContext, language: BatchConfig["language"], requestedKey?: string, requestedPrompt?: string) {
  const project = await readSoloDramaProject(context).catch(() => undefined);
  const styleKey = requestedKey?.trim() || project?.styleKey?.trim() || defaultStyleKeys[language];
  const style = findStyle(styleKey);
  const stylePrompt = requestedPrompt?.trim()
    || project?.stylePrompt?.trim()
    || promptForStyle(styleKey, language)
    || getStylePrompt(styleKey);
  if (!stylePrompt) throw new Error(`找不到可用画风：${styleKey}`);
  return { styleKey: style?.key || styleKey, styleName: style?.nameZh || styleKey, stylePrompt };
}

export function applyPlanStyle(plan: DramaPlan, config: BatchConfig): DramaPlan {
  return { ...plan, stylePrompt: config.stylePrompt?.trim() || plan.stylePrompt };
}
