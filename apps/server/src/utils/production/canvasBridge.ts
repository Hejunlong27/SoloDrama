import { createHash } from "node:crypto";
import { basename, extname, join, relative } from "node:path";
import { createReadStream, lstat, readFile, readdir, realpath } from "@solodrama/file";
import type {
  ProductionAsset,
  ProductionCanvasBinding,
  ProductionDocument,
  ProductionEpisode,
  ProductionShot,
} from "@solodrama/production";
import { resolveWorkspacePath } from "@/utils/workspace/files";
import { loadProduction } from "./store";

export type CanvasSourceKind = "script" | "image" | "video" | "audio";
export type CanvasSuggestedTarget = "episode" | "character" | "location" | "prop" | "shot" | "asset";

export type CanvasBridgeSource = {
  id: string;
  sourceId: string;
  sourceHash: string;
  canvasPath: string;
  canvasName: string;
  nodeId: string;
  kind: CanvasSourceKind;
  label: string;
  typeLabel: string;
  preview?: string;
  textPath?: string;
  mediaPath?: string;
  mediaMimeType?: string;
  prompt?: string;
  model?: string;
  suggestedTarget: CanvasSuggestedTarget;
  contentText?: string;
  mediaMissing?: boolean;
  bindings: ProductionCanvasBinding[];
};

export type CanvasBridgeInspection = {
  root: string;
  document: ProductionDocument;
  sources: CanvasBridgeSource[];
  canvasCount: number;
  boundCount: number;
  skippedFiles: number;
};

export type CanvasBindingIdentity = {
  identityKey: string;
  productionEntityId: string;
  canvasHash: string;
  productionHash?: string;
  legacyBaselineUnknown: boolean;
};

type CanvasNode = { id?: unknown; type?: unknown; data?: unknown };
type CanvasFile = { solodramaCanvas?: unknown; nodes?: unknown };

const skippedDirectories = new Set([".git", ".solodrama", ".agent", "assets", "outputs", "node_modules", "build", "dist"]);
const maxCanvasFiles = 4000;
const maxCanvasFileBytes = 8 * 1024 * 1024;
const maxCanvasTextBytes = 2 * 1024 * 1024;
const maxPreviewCharacters = 16 * 1024;

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export function normalizeCanvasText(value: string) {
  return value.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(item => canonicalJson(item)).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, item]) => item !== undefined)
    .sort(([left], [right]) => left.localeCompare(right));
  return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(",")}}`;
}

export function hashCanonical(value: unknown) {
  return createHash("sha256").update(canonicalJson(value)).digest("hex");
}

function digest(...values: string[]) {
  const hash = createHash("sha256");
  for (const value of values) hash.update(value).update("\0");
  return hash.digest("hex");
}

function outputMedia(node: CanvasNode, key: "image" | "video" | "audio") {
  const output = record(record(record(node.data).outputs)[key]);
  const value = record(output.value);
  const path = text(value.url);
  return path ? { path: path.replaceAll("\\", "/"), mimeType: text(value.mimeType) || `${key}/octet-stream` } : undefined;
}

function outputText(node: CanvasNode) {
  const value = record(record(node.data).outputs).text;
  const output = record(value);
  return typeof output.value === "string" ? output.value : text(record(output.value).value);
}

function suggestedTarget(label: string, kind: CanvasSourceKind): CanvasSuggestedTarget {
  if (kind === "script") return "episode";
  if (kind === "video") return "shot";
  if (kind === "audio") return "asset";
  if (/场景|地点|环境/.test(label)) return "location";
  if (/道具|物件/.test(label)) return "prop";
  if (/角色|人物|主角|配角|群演/.test(label)) return "character";
  return "asset";
}

function candidateKind(node: CanvasNode): CanvasSourceKind | undefined {
  const type = String(node.type ?? "").replace(/^remote-/, "");
  if (/textnode/i.test(type)) return "script";
  if (/audio/i.test(type) || outputMedia(node, "audio")) return "audio";
  if (/video/i.test(type) || outputMedia(node, "video")) return "video";
  if (/image/i.test(type) || outputMedia(node, "image")) return "image";
}

async function canvasFiles(root: string) {
  const files: string[] = [];
  async function walk(directory: string, depth: number) {
    if (depth > 12 || files.length >= maxCanvasFiles) return;
    const entries = await readdir(directory, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return [];
      throw error;
    });
    for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
      if (files.length >= maxCanvasFiles) break;
      const path = join(directory, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (!skippedDirectories.has(entry.name.toLowerCase())) await walk(path, depth + 1);
        continue;
      }
      if (entry.isFile() && extname(entry.name).toLowerCase() === ".json") files.push(path);
    }
  }
  await walk(root, 0);
  return files;
}

async function safeCanvasPath(root: string, path: string) {
  const normalized = path.replaceAll("\\", "/");
  if (!normalized || normalized.startsWith("/") || normalized.split("/").includes("..")) return undefined;
  try {
    await resolveWorkspacePath(root, normalized, true);
    return normalized;
  } catch {
    return undefined;
  }
}

async function hashCanvasMediaFile(root: string, mediaPath: string | undefined) {
  if (!mediaPath) return undefined;
  try {
    const resolved = await resolveWorkspacePath(root, mediaPath, true);
    const info = await lstat(resolved.path).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return null;
      throw error;
    });
    if (!info?.isFile() || info.isSymbolicLink()) return undefined;
    const hash = createHash("sha256");
    for await (const chunk of createReadStream(resolved.path)) hash.update(chunk as Buffer);
    return hash.digest("hex");
  } catch {
    return undefined;
  }
}

function mediaHasher(root: string) {
  const cache = new Map<string, Promise<string | undefined>>();
  return (path: string | undefined) => {
    if (!path) return Promise.resolve(undefined);
    let pending = cache.get(path);
    if (!pending) {
      pending = hashCanvasMediaFile(root, path);
      cache.set(path, pending);
    }
    return pending;
  };
}

async function readCanvasText(root: string, path: string | undefined) {
  if (!path) return "";
  try {
    const resolved = await resolveWorkspacePath(root, path, true);
    const info = await lstat(resolved.path).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return null;
      throw error;
    });
    if (!info?.isFile() || info.isSymbolicLink() || info.size > maxCanvasTextBytes) return "";
    return readFile(resolved.path, "utf8");
  } catch {
    return "";
  }
}

function sourceBindings(document: ProductionDocument, sourceId: string) {
  return document.canvasBindings.filter(binding => binding.sourceId === sourceId);
}

export function bindingIdentity(source: Pick<CanvasBridgeSource, "id" | "canvasPath" | "nodeId">, binding: ProductionCanvasBinding): CanvasBindingIdentity {
  const productionEntityId = binding.productionEntityId ?? binding.entityId;
  const canvasHash = binding.canvasHash ?? binding.sourceHash;
  return {
    identityKey: hashCanonical({ sourceId: source.id, canvasPath: source.canvasPath, nodeId: source.nodeId, entityType: binding.entityType, entityId: productionEntityId, relation: binding.relation }),
    productionEntityId,
    canvasHash,
    ...(binding.productionHash ? { productionHash: binding.productionHash } : {}),
    legacyBaselineUnknown: !binding.canvasHash || !binding.productionHash || !binding.productionEntityId,
  };
}

export async function inspectCanvasSources(cwd: string, current?: ProductionDocument): Promise<CanvasBridgeInspection> {
  const root = await realpath(cwd);
  const document = current ?? await loadProduction(root);
  const hashMedia = mediaHasher(root);
  const sources: CanvasBridgeSource[] = [];
  let canvasCount = 0;
  let skippedFiles = 0;
  for (const path of await canvasFiles(root)) {
    const info = await lstat(path);
    if (!info.isFile() || info.isSymbolicLink() || info.size > maxCanvasFileBytes) {
      skippedFiles += 1;
      continue;
    }
    let value: CanvasFile;
    try { value = JSON.parse(await readFile(path, "utf8")) as CanvasFile; }
    catch { skippedFiles += 1; continue; }
    if (value.solodramaCanvas !== true || !Array.isArray(value.nodes)) continue;
    canvasCount += 1;
    const canvasPath = relative(root, path).replaceAll("\\", "/");
    for (const item of value.nodes as CanvasNode[]) {
      const nodeId = text(item?.id);
      const kind = candidateKind(item);
      if (!nodeId || !kind) continue;
      const data = record(item.data);
      const rawLabel = text(data.label);
      const label = rawLabel || basename(canvasPath) || nodeId;
      const prompt = text(data.prompt);
      const model = text(data.model);
      let contentText: string | undefined;
      let textPath: string | undefined;
      let preview: string | undefined;
      let mediaPath: string | undefined;
      let mediaMimeType: string | undefined;
      let mediaMissing = false;
      if (kind === "script") {
        const requestedTextPath = text(data.textPath) || `assets/${nodeId}/content.md`;
        textPath = await safeCanvasPath(root, requestedTextPath);
        const fileText = await readCanvasText(root, textPath);
        contentText = normalizeCanvasText(fileText || outputText(item));
        preview = contentText.slice(0, maxPreviewCharacters) || prompt || text(data.description);
      } else {
        const media = outputMedia(item, kind);
        mediaPath = media ? await safeCanvasPath(root, media.path) : undefined;
        mediaMimeType = media?.mimeType;
        const mediaHash = await hashMedia(mediaPath);
        mediaMissing = !!mediaPath && !mediaHash;
        preview = prompt || text(data.description);
      }
      const mediaHash = kind === "script" ? undefined : await hashMedia(mediaPath);
      const sourceHash = hashCanonical({
        kind,
        ...(rawLabel ? { label: rawLabel } : {}),
        ...(prompt ? { prompt } : {}),
        ...(model ? { model } : {}),
        ...(mediaMimeType ? { mimeType: mediaMimeType } : {}),
        ...(kind !== "script" ? { media: mediaHash ?? "missing" } : {}),
        ...(kind === "script" ? { text: contentText ?? "" } : {}),
      });
      const sourceId = digest(canvasPath, nodeId);
      const typeLabel = String(item.type ?? "").replace(/^remote-/, "") || kind;
      sources.push({
        id: sourceId,
        sourceId,
        sourceHash,
        canvasPath,
        canvasName: basename(canvasPath),
        nodeId,
        kind,
        label,
        typeLabel,
        ...(preview ? { preview } : {}),
        ...(textPath ? { textPath } : {}),
        ...(mediaPath ? { mediaPath } : {}),
        ...(mediaMimeType ? { mediaMimeType } : {}),
        ...(prompt ? { prompt } : {}),
        ...(model ? { model } : {}),
        ...(contentText !== undefined ? { contentText } : {}),
        ...(mediaMissing ? { mediaMissing } : {}),
        suggestedTarget: suggestedTarget(label, kind),
        bindings: sourceBindings(document, sourceId),
      });
    }
  }
  return { root, document, sources, canvasCount, boundCount: sources.filter(source => source.bindings.length > 0).length, skippedFiles };
}

export function publicCanvasSource(source: CanvasBridgeSource) {
  const binding = source.bindings.find(item => item.relation === "source")
    ?? source.bindings.find(item => item.relation === "reference")
    ?? source.bindings[0];
  const { contentText: _contentText, mediaMissing: _mediaMissing, bindings: _bindings, sourceId: _sourceId, ...result } = source;
  return { ...result, id: source.id, ...(binding ? { binding } : {}) };
}

async function assetProjection(root: string, asset: ProductionAsset | undefined, hashMedia: (path: string | undefined) => Promise<string | undefined>) {
  if (!asset) return null;
  return {
    type: asset.type,
    mimeType: asset.mimeType,
    name: asset.name ?? "",
    content: await hashMedia(asset.path) ?? "missing",
  };
}

async function referenceProjection(root: string, document: ProductionDocument, assetIds: string[], hashMedia: (path: string | undefined) => Promise<string | undefined>) {
  return Promise.all(assetIds.map(async assetId => assetProjection(root, document.assets.find(asset => asset.id === assetId), hashMedia)));
}

function selectedTake(shot: ProductionShot) {
  return shot.selectedTakeId ? shot.takes.find(take => take.id === shot.selectedTakeId) : shot.takes.find(take => take.selected);
}

function productionEpisodeProjection(episode: ProductionEpisode | undefined) {
  return episode ? { script: normalizeCanvasText(episode.script) } : null;
}

export async function hashProductionEntity(cwd: string, document: ProductionDocument, entityType: ProductionCanvasBinding["entityType"], entityId: string) {
  const root = await realpath(cwd);
  const hashMedia = mediaHasher(root);
  if (entityType === "asset") {
    return hashCanonical(await assetProjection(root, document.assets.find(asset => asset.id === entityId), hashMedia));
  }
  if (entityType === "episode") {
    return hashCanonical(productionEpisodeProjection(document.episodes.find(episode => episode.id === entityId)));
  }
  if (entityType === "shot") {
    const shot = document.episodes.flatMap(episode => episode.scenes).flatMap(scene => scene.shots).find(item => item.id === entityId);
    if (!shot) return hashCanonical(null);
    const take = selectedTake(shot);
    return hashCanonical({
      title: shot.title,
      description: shot.description,
      action: shot.action,
      dialogue: shot.dialogue,
      ambientSound: shot.ambientSound,
      firstFramePrompt: shot.firstFramePrompt,
      lastFramePrompt: shot.lastFramePrompt,
      videoPrompt: shot.videoPrompt,
      h3VideoPrompt: shot.h3VideoPrompt ?? "",
      characterIds: shot.characterIds,
      propIds: shot.propIds,
      selectedTake: take ? {
        prompt: take.prompt,
        negativePrompt: take.negativePrompt,
        status: take.status,
        outputAssetId: take.outputAssetId ?? "",
        output: await assetProjection(root, take.outputAssetId ? document.assets.find(asset => asset.id === take.outputAssetId) : undefined, hashMedia),
      } : null,
    });
  }
  const character = entityType === "character" ? document.characters.find(item => item.id === entityId) : undefined;
  const location = entityType === "location" ? document.locations.find(item => item.id === entityId) : undefined;
  const prop = entityType === "prop" ? document.props.find(item => item.id === entityId) : undefined;
  const entity = character ?? location ?? prop;
  if (!entity) return hashCanonical(null);
  const masterId = "masterImageAssetId" in entity ? entity.masterImageAssetId : undefined;
  const variants = entity.variants ?? [];
  return hashCanonical({
    name: entity.name,
    description: entity.description,
    ...(character ? {
      appearance: character.appearance,
      visualDescription: character.visualDescription ?? "",
      personality: character.personality,
      age: character.age,
      visualProfile: character.visualProfile,
      clothingVersions: character.clothingVersions,
    } : {}),
    ...(location ? {
      spatialStructure: location.spatialStructure,
      lighting: location.lighting,
      colorPalette: location.colorPalette,
      timeOfDay: location.timeOfDay,
      atmosphere: location.atmosphere,
    } : {}),
    imagePrompt: entity.imagePrompt ?? "",
    master: await assetProjection(root, masterId ? document.assets.find(asset => asset.id === masterId) : undefined, hashMedia),
    variants: await Promise.all(variants.map(async variant => ({
      name: variant.name,
      prompt: variant.prompt,
      confirmed: variant.confirmed,
      asset: await assetProjection(root, variant.assetId ? document.assets.find(asset => asset.id === variant.assetId) : undefined, hashMedia),
    }))),
    references: await referenceProjection(root, document, (entity.referenceImages ?? []).map(reference => reference.assetId), hashMedia),
  });
}