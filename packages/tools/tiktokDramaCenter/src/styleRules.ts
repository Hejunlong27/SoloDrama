import type { BatchConfig, DramaPlan } from "./types";
import { getStylePrompt, styleByKey, styleLibrary } from "@solodrama/node-shared/styleLibrary";
import { readSoloDramaProject } from "@solodrama/tools-scaffold/project";
import type { ToolContext } from "@solodrama/tools-scaffold/runtime";

export const defaultStyleKeys: Record<BatchConfig["language"], string> = {
  en: "american-street-action-cartoon",
  es: "latin-american-magic-realism",
  zh: "3d-semi-realistic-guoman",
};

const defaultStyleFields: Record<BatchConfig["language"], string> = {
  en: "defaultStyleKeyEn",
  es: "defaultStyleKeyEs",
  zh: "defaultStyleKeyZh",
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
  const configuredKey = context.config[defaultStyleFields[language]];
  const styleKey = requestedKey?.trim() || project?.styleKey?.trim()
    || (typeof configuredKey === "string" && configuredKey.trim() ? configuredKey.trim() : "")
    || defaultStyleKeys[language];
  const style = findStyle(styleKey);
  let stylePrompt = requestedPrompt?.trim()
    || project?.stylePrompt?.trim()
    || promptForStyle(styleKey, language)
    || getStylePrompt(styleKey);
  if (!stylePrompt) stylePrompt = "保持全剧统一的短剧视觉风格，人物造型、场景、道具、光线和色彩前后一致。";
  return { styleKey: style?.key || styleKey, styleName: style?.nameZh || styleKey, stylePrompt };
}

export function applyPlanStyle(plan: DramaPlan, config: BatchConfig): DramaPlan {
  return { ...plan, stylePrompt: config.stylePrompt?.trim() || plan.stylePrompt };
}
