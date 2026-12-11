import { join } from "node:path";
import type { Dirent } from "node:fs";
import { readFile, readdir } from "@solodrama/file";

export type CanvasCharacterAssetRecord = {
  nodeId: string;
  label: string;
  prompt: string;
  path: string;
  characterId: string;
  variantName: string;
  priority: number;
};

const skippedDirectories = new Set([".agent", ".git", ".solodrama", "assets", "build", "dist", "node_modules", "outputs"]);
const genericNameParts = /角色|人物|场景|道具|设定|参考图|四视图|群像|主图|测试|资产/g;

function normalize(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(genericNameParts, "").replace(/[^\p{L}\p{N}]+/gu, "");
}

function nameKeys(value: string) {
  const keys = new Set<string>();
  const add = (item: string) => { const key = normalize(item); if (key.length >= 2) keys.add(key); };
  add(value);
  for (const part of value.split(/与|和|及|、|，|,|\//g)) add(part);
  return [...keys].sort((left, right) => right.length - left.length);
}

async function collectJsonFiles(directory: string, depth: number, files: string[]) {
  const entries = (await readdir(directory, { withFileTypes: true }).catch((cause: NodeJS.ErrnoException) => {
    if (cause.code === "ENOENT") return [] as Dirent[];
    throw cause;
  })) as Dirent[];
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (depth > 0 && !skippedDirectories.has(entry.name.toLowerCase())) await collectJsonFiles(path, depth - 1, files);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".json")) files.push(path);
  }
}

export async function collectCanvasCharacterAssets(cwd: string, characters: Array<{ id: string; name: string }>) {
  const files: string[] = [];
  await collectJsonFiles(cwd, 2, files);
  const records = new Map<string, CanvasCharacterAssetRecord>();
  for (const file of files.sort((left, right) => left.localeCompare(right, "zh-CN", { numeric: true }))) {
    const text = await readFile(file, "utf8").catch(() => "");
    if (!text.includes("imageGenerationNode") || !/顾凌天|侍卫|周虎|imageGenerationNode/.test(text)) continue;
    let parsed: Record<string, unknown>;
    try { parsed = JSON.parse(text.replace(/^\uFEFF/, "")); }
    catch { continue; }
    const nodes = Array.isArray(parsed.nodes) ? parsed.nodes : [];
    for (const candidate of nodes) {
      if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) continue;
      const node = candidate as { id?: string; type?: string; data?: Record<string, unknown> };
      if (!/imageGenerationNode/i.test(node.type || "")) continue;
      const data = node.data && typeof node.data === "object" && !Array.isArray(node.data) ? node.data : {};
      const label = typeof data.label === "string" ? data.label : "";
      const prompt = typeof data.prompt === "string" ? data.prompt.trim() : "";
      const outputs = data.outputs && typeof data.outputs === "object" && !Array.isArray(data.outputs) ? data.outputs as Record<string, unknown> : {};
      const image = outputs.image && typeof outputs.image === "object" && !Array.isArray(outputs.image) ? outputs.image as Record<string, unknown> : {};
      const value = image.value && typeof image.value === "object" && !Array.isArray(image.value) ? image.value as Record<string, unknown> : {};
      const path = typeof value.url === "string" ? value.url.replaceAll("\\", "/") : "";
      if (!prompt || !path || !/\.(?:png|jpg|jpeg|webp)$/i.test(path)) continue;
      const labelKey = normalize(label);
      const matched = characters.flatMap(character => nameKeys(character.name).map(key => ({ character, score: labelKey.includes(key) ? key.length : 0 })))
        .filter(item => item.score > 0)
        .sort((left, right) => right.score - left.score)[0]?.character;
      if (!matched) continue;
      const suffix = label.replace(/^[^_]+_/, "").trim();
      const matchedKeys = nameKeys(matched.name);
      const variantName = matchedKeys.reduce((valueName, key) => normalize(valueName).startsWith(key) ? valueName.slice(key.length) : valueName, suffix).replace(/^[_\s·・-]+/, "") || suffix || matched.name;
      const priority = /^(?:S|A|B)\d+v\d+_/i.test(label) ? 30 : /^D1_/i.test(label) ? 20 : 10;
      const record = { nodeId: node.id || "", label, prompt, path, characterId: matched.id, variantName, priority };
      records.set(`${matched.id}|${path}|${label}`, record);
    }
  }
  return [...records.values()];
}