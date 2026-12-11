import { extname, join, relative } from "node:path";
import type { Dirent } from "node:fs";
import { readFile, readdir } from "@solodrama/file";

export type CanvasStoryboardRecord = {
  path: string;
  label: string;
  nodeId: string;
  episodeNumber: number;
  shotStart: number;
  shotEnd: number;
  rows: 3 | 5;
  columns: 3 | 5;
  index: number;
  width: number;
  height: number;
  prompt: string;
};

const skippedDirectories = new Set([".agent", ".git", ".solodrama", "assets", "build", "dist", "node_modules", "outputs"]);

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
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".json")) {
      files.push(path);
    }
  }
}

async function imageDimensions(path: string) {
  const bytes = await readFile(path).catch(() => Buffer.alloc(0));
  if (bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  return { width: 0, height: 0 };
}

function storyboardNode(value: unknown): value is { id?: string; type?: string; data?: Record<string, unknown> } {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export async function collectCanvasStoryboardSheets(cwd: string): Promise<CanvasStoryboardRecord[]> {
  const files: string[] = [];
  await collectJsonFiles(cwd, 2, files);
  const records = new Map<string, CanvasStoryboardRecord>();
  for (const file of files.sort((left, right) => left.localeCompare(right, "zh-CN", { numeric: true }))) {
    const text = await readFile(file, "utf8").catch(() => "");
    if (!text.includes("imageGenerationNode") || !/九宫格|25\s*宫格|分镜总图/.test(text)) continue;
    let parsed: Record<string, unknown>;
    try { parsed = JSON.parse(text.replace(/^\uFEFF/, "")); }
    catch { continue; }
    const nodes = Array.isArray(parsed.nodes) ? parsed.nodes : [];
    for (const candidate of nodes) {
      if (!storyboardNode(candidate)) continue;
      const data = candidate.data && typeof candidate.data === "object" && !Array.isArray(candidate.data) ? candidate.data as Record<string, unknown> : {};
      const label = typeof data.label === "string" ? data.label : "";
      if (!/^E\d{3}/i.test(label) || !/九宫格|25\s*宫格|分镜总图/.test(label)) continue;
      const match = label.match(/^E0*(\d+).*?镜\s*(\d+)\s*[-–]\s*(\d+)/i);
      if (!match) continue;
      const outputs = data.outputs && typeof data.outputs === "object" && !Array.isArray(data.outputs) ? data.outputs as Record<string, unknown> : {};
      const image = outputs.image && typeof outputs.image === "object" && !Array.isArray(outputs.image) ? outputs.image as Record<string, unknown> : {};
      const imageValue = image.value && typeof image.value === "object" && !Array.isArray(image.value) ? image.value as Record<string, unknown> : {};
      const outputPath = typeof imageValue.url === "string" ? imageValue.url.replaceAll("\\", "/") : "";
      if (!outputPath || !/\.(?:png|jpg|jpeg|webp)$/i.test(outputPath)) continue;
      const isTwentyFive = /25\s*宫格/.test(label);
      const rows = (isTwentyFive ? 5 : 3) as 3 | 5;
      const dimensions = await imageDimensions(join(cwd, outputPath));
      const record: CanvasStoryboardRecord = {
        path: outputPath,
        label,
        nodeId: candidate.id || "",
        episodeNumber: Number(match[1]),
        shotStart: Number(match[2]),
        shotEnd: Number(match[3]),
        rows,
        columns: rows,
        index: Number(label.match(/S0*(\d+)/i)?.[1] || 1),
        width: dimensions.width || (isTwentyFive ? 3840 : 1920),
        height: dimensions.height || (isTwentyFive ? 2160 : 1080),
        prompt: typeof data.prompt === "string" ? data.prompt.slice(0, 100000) : "",
      };
      records.set(`${record.path}|${record.nodeId}|${label}`, record);
    }
  }
  return [...records.values()];
}

export function canvasStoryboardAssetName(record: CanvasStoryboardRecord) {
  return record.label || `E${String(record.episodeNumber).padStart(3, "0")}_分镜总图${extname(record.path)}`;
}

export function canvasStoryboardRelativePath(cwd: string, path: string) {
  return relative(cwd, path).replaceAll("\\", "/");
}