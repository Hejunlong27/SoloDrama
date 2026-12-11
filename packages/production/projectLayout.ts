export const productionFolders = {
  scripts: "01_剧本",
  storyboards: "02_分镜",
  assets: "03_资产",
  prompts: "04_提示词",
  deliverables: "05_成片",
} as const;

export type ProductionAssetKind = "character" | "location" | "prop";
export type EpisodeRange = { start: number; end: number };

function episodeNumber(value: number) {
  return String(Math.max(1, Math.trunc(value))).padStart(3, "0");
}

export function parseEpisodeRange(value: string): EpisodeRange | undefined {
  const text = value.normalize("NFKC").toUpperCase();
  const match = text.match(/(?:第|EP|E)\s*0*(\d{1,4})(?:\s*[-~至]\s*0*(\d{1,4}))?\s*集?/);
  if (!match) return undefined;
  const start = Number(match[1]);
  const end = Number(match[2] || match[1]);
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start) return undefined;
  return { start, end };
}

export function safeFileSegment(value: string, fallback = "未命名") {
  const text = value.normalize("NFKC").replace(/[<>:"/\\|?*\u0000-\u001F]/g, " ").replace(/\s+/g, " ").trim().replace(/[. ]+$/g, "");
  return (text || fallback).slice(0, 120);
}

export function episodeScriptPath(number: number) {
  const episode = episodeNumber(number);
  return `${productionFolders.scripts}/EP${episode}_剧本.md`;
}

export function episodeStoryboardPath(number: number) {
  const episode = episodeNumber(number);
  return `${productionFolders.storyboards}/EP${episode}_分镜.md`;
}

export function episodePromptPath(number: number) {
  const episode = episodeNumber(number);
  return `${productionFolders.prompts}/EP${episode}_视频提示词.md`;
}

export function episodeDeliverablePath(number: number, extension = "mp4") {
  const episode = episodeNumber(number);
  return `${productionFolders.deliverables}/EP${episode}/EP${episode}_成片.${extension.replace(/^\./, "")}`;
}

export function assetFolder(kind: ProductionAssetKind) {
  return `${productionFolders.assets}/${{ character: "角色", location: "场景", prop: "道具" }[kind]}`;
}

export function assetPath(kind: ProductionAssetKind, code: string, name: string, extension: string, purpose = "参考图") {
  return `${assetFolder(kind)}/${safeFileSegment(code)}_${safeFileSegment(name)}_${safeFileSegment(purpose)}.${extension.replace(/^\./, "")}`;
}
