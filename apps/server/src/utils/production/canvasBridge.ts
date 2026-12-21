import { createHash } from "node:crypto";
import { basename, extname, isAbsolute, join, relative, sep } from "node:path";
import { createReadStream, lstat, readFile, readdir, realpath } from "@solodrama/file";
import type {
  ProductionAsset,
  ProductionCanvasBinding,
  ProductionCanvasOperation,
  ProductionDocument,
  ProductionEpisode,
  ProductionShot,
} from "@solodrama/production";
import { lockWorkspaceFiles, resolveWorkspacePath, writeWorkspaceFile } from "@/utils/workspace/files";
import { loadProduction, mutateProduction, saveProduction } from "./store";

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
    const actual = await realpath(directory).catch(() => "");
    const offset = actual ? relative(root, actual) : "..";
    if (!actual || offset === ".." || offset.startsWith(`..${sep}`) || isAbsolute(offset)) return;
    const entries = await readdir(actual, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return [];
      throw error;
    });
    for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
      if (files.length >= maxCanvasFiles) break;
      const path = join(actual, entry.name);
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

async function describeCanvasNode(
  root: string,
  canvasPath: string,
  item: CanvasNode,
  hashMedia: (path: string | undefined) => Promise<string | undefined>,
): Promise<CanvasBridgeSource | undefined> {
  const nodeId = text(item?.id);
  const kind = candidateKind(item);
  if (!nodeId || !kind) return undefined;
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
  let mediaHash: string | undefined;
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
    mediaHash = await hashMedia(mediaPath);
    mediaMissing = !!media?.path && (!mediaPath || !mediaHash);
    preview = prompt || text(data.description);
  }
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
  return {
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
    bindings: [],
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
      const source = await describeCanvasNode(root, canvasPath, item, hashMedia);
      if (!source) continue;
      source.bindings = sourceBindings(document, source.id);
      sources.push(source);
    }
  }  return { root, document, sources, canvasCount, boundCount: sources.filter(source => source.bindings.length > 0).length, skippedFiles };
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

async function hashProductionEntityWithHasher(
  root: string,
  document: ProductionDocument,
  entityType: ProductionCanvasBinding["entityType"],
  entityId: string,
  hashMedia: (path: string | undefined) => Promise<string | undefined>,
) {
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
        output: await assetProjection(root, take.outputAssetId ? document.assets.find(asset => asset.id === take.outputAssetId) : undefined, hashMedia),
      } : null,
    });
  }
  const character = entityType === "character" ? document.characters.find(item => item.id === entityId) : undefined;
  const location = entityType === "location" ? document.locations.find(item => item.id === entityId) : undefined;
  const prop = entityType === "prop" ? document.props.find(item => item.id === entityId) : undefined;
  const entity = character ?? location ?? prop;
  if (!entity) return hashCanonical(null);
  const masterId = entity.masterImageAssetId;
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
      clothingVersions: await Promise.all(character.clothingVersions.map(async item => ({
        name: item.name,
        description: item.description,
        assets: await referenceProjection(root, document, item.assetIds, hashMedia),
      }))),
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
      asset: await assetProjection(root, variant.assetId ? document.assets.find(asset => asset.id === variant.assetId) : undefined, hashMedia),
    }))),
    references: await referenceProjection(root, document, entity.referenceImages.map(reference => reference.assetId), hashMedia),
  });
}

export async function hashProductionEntity(cwd: string, document: ProductionDocument, entityType: ProductionCanvasBinding["entityType"], entityId: string) {
  const root = await realpath(cwd);
  return hashProductionEntityWithHasher(root, document, entityType, entityId, mediaHasher(root));
}

export type CanvasBridgeTarget = {
  entityType: ProductionCanvasBinding["entityType"];
  entityId: string;
  label: string;
  revision: number;
  confirmed: boolean;
  hasOutputBinding: boolean;
};

export type CanvasBridgePreview = {
  revision: number;
  documentId: string;
  canvasCount: number;
  boundCount: number;
  skippedFiles: number;
  sources: ReturnType<typeof publicCanvasSource>[];
  targets: CanvasBridgeTarget[];
};

function productionTargetLabel(document: ProductionDocument, entityType: ProductionCanvasBinding["entityType"], entityId: string) {
  if (entityType === "episode") {
    const episode = document.episodes.find(item => item.id === entityId);
    return episode ? `第${episode.number}集 · ${episode.title || "未命名"}` : "";
  }
  if (entityType === "character") return document.characters.find(item => item.id === entityId)?.name ?? "";
  if (entityType === "location") return document.locations.find(item => item.id === entityId)?.name ?? "";
  if (entityType === "prop") return document.props.find(item => item.id === entityId)?.name ?? "";
  if (entityType === "asset") {
    const asset = document.assets.find(item => item.id === entityId);
    return asset ? `${asset.name || basename(asset.path)} · ${asset.type}` : "";
  }
  for (const episode of document.episodes) for (const scene of episode.scenes) {
    const shot = scene.shots.find(item => item.id === entityId);
    if (shot) return `第${episode.number}集 · 镜${shot.number}${shot.title ? ` · ${shot.title}` : ""}`;
  }
  return "";
}

function productionTargetMeta(document: ProductionDocument, entityType: ProductionCanvasBinding["entityType"], entityId: string) {
  if (entityType === "episode") {
    const entity = document.episodes.find(item => item.id === entityId);
    return entity ? { exists: true, revision: entity.revision, confirmed: entity.confirmed } : { exists: false, revision: 0, confirmed: false };
  }
  if (entityType === "character") {
    const entity = document.characters.find(item => item.id === entityId);
    return entity ? { exists: true, revision: entity.revision, confirmed: entity.confirmed } : { exists: false, revision: 0, confirmed: false };
  }
  if (entityType === "location") {
    const entity = document.locations.find(item => item.id === entityId);
    return entity ? { exists: true, revision: entity.revision, confirmed: entity.confirmed } : { exists: false, revision: 0, confirmed: false };
  }
  if (entityType === "prop") {
    const entity = document.props.find(item => item.id === entityId);
    return entity ? { exists: true, revision: entity.revision, confirmed: entity.confirmed } : { exists: false, revision: 0, confirmed: false };
  }
  if (entityType === "asset") {
    const entity = document.assets.find(item => item.id === entityId);
    return entity ? { exists: true, revision: entity.version, confirmed: entity.confirmed } : { exists: false, revision: 0, confirmed: false };
  }
  const shot = document.episodes.flatMap(episode => episode.scenes).flatMap(scene => scene.shots).find(item => item.id === entityId);
  return shot ? { exists: true, revision: shot.revision, confirmed: shot.confirmed } : { exists: false, revision: 0, confirmed: false };
}

export function findProductionTarget(document: ProductionDocument, entityType: ProductionCanvasBinding["entityType"], entityId: string) {
  const meta = productionTargetMeta(document, entityType, entityId);
  return { ...meta, label: meta.exists ? productionTargetLabel(document, entityType, entityId) : "" };
}

export async function previewCanvasSync(cwd: string): Promise<CanvasBridgePreview> {
  const inspection = await inspectCanvasSources(cwd);
  const outputBindings = new Set(inspection.document.canvasBindings
    .filter(binding => binding.relation === "output")
    .map(binding => `${binding.entityType}:${binding.productionEntityId ?? binding.entityId}`));
  const targets: CanvasBridgeTarget[] = [];
  const push = (entityType: ProductionCanvasBinding["entityType"], entityId: string, revision: number, confirmed: boolean) => {
    targets.push({
      entityType,
      entityId,
      label: productionTargetLabel(inspection.document, entityType, entityId),
      revision,
      confirmed,
      hasOutputBinding: outputBindings.has(`${entityType}:${entityId}`),
    });
  };
  for (const episode of inspection.document.episodes) {
    push("episode", episode.id, episode.revision, episode.confirmed);
    for (const scene of episode.scenes) for (const shot of scene.shots) push("shot", shot.id, shot.revision, shot.confirmed);
  }
  for (const character of inspection.document.characters) push("character", character.id, character.revision, character.confirmed);
  for (const location of inspection.document.locations) push("location", location.id, location.revision, location.confirmed);
  for (const prop of inspection.document.props) push("prop", prop.id, prop.revision, prop.confirmed);
  for (const asset of inspection.document.assets) push("asset", asset.id, asset.version, asset.confirmed);
  return {
    revision: inspection.document.revision,
    documentId: inspection.document.id,
    canvasCount: inspection.canvasCount,
    boundCount: inspection.boundCount,
    skippedFiles: inspection.skippedFiles,
    sources: inspection.sources.map(publicCanvasSource),
    targets,
  };
}

export type CanvasDiffStatus = "added" | "unchanged" | "canvasChanged" | "productionChanged" | "conflict" | "sourceMissing" | "targetMissing";
export type CanvasDiffAction = "none" | "import" | "publish" | "resolve" | "rebind";

export type CanvasBridgeDiffItem = {
  id: string;
  status: CanvasDiffStatus;
  suggestedAction: CanvasDiffAction;
  legacyBaselineUnknown: boolean;
  bindingId?: string;
  relation?: ProductionCanvasBinding["relation"];
  sourceId?: string;
  canvasPath?: string;
  nodeId?: string;
  entityType?: ProductionCanvasBinding["entityType"];
  entityId?: string;
  source?: ReturnType<typeof publicCanvasSource>;
  targetLabel?: string;
  targetRevision?: number;
  baselineCanvasHash?: string;
  baselineProductionHash?: string;
  canvasHash?: string;
  productionHash?: string;
  detail?: string;
};

export type CanvasBridgeDiff = {
  revision: number;
  documentId: string;
  canvasCount: number;
  boundCount: number;
  skippedFiles: number;
  items: CanvasBridgeDiffItem[];
  counts: Record<CanvasDiffStatus, number>;
  conflictCount: number;
};

export type CanvasDiffOptions = {
  sourceId?: string;
  entityType?: ProductionCanvasBinding["entityType"];
  entityId?: string;
};

export async function diffCanvasSync(cwd: string, options: CanvasDiffOptions = {}): Promise<CanvasBridgeDiff> {
  const inspection = await inspectCanvasSources(cwd);
  const root = inspection.root;
  const hashMedia = mediaHasher(root);
  const sourceById = new Map(inspection.sources.map(source => [source.id, source]));
  const productionHashCache = new Map<string, Promise<string>>();
  const getProductionHash = (entityType: ProductionCanvasBinding["entityType"], entityId: string) => {
    const key = `${entityType}:${entityId}`;
    let pending = productionHashCache.get(key);
    if (!pending) {
      pending = hashProductionEntityWithHasher(root, inspection.document, entityType, entityId, hashMedia);
      productionHashCache.set(key, pending);
    }
    return pending;
  };
  const items: CanvasBridgeDiffItem[] = [];
  const seenSourceIds = new Set<string>();
  for (const binding of inspection.document.canvasBindings) {
    const source = sourceById.get(binding.sourceId);
    if (source) seenSourceIds.add(source.id);
    const entityId = binding.productionEntityId ?? binding.entityId;
    const target = findProductionTarget(inspection.document, binding.entityType, entityId);
    if (options.sourceId && binding.sourceId !== options.sourceId) continue;
    if (options.entityType && binding.entityType !== options.entityType) continue;
    if (options.entityId && entityId !== options.entityId) continue;
    const baselineCanvasHash = binding.canvasHash ?? binding.sourceHash;
    const baselineProductionHash = binding.productionHash;
    const currentCanvasHash = source?.sourceHash;
    const currentProductionHash = target.exists ? await getProductionHash(binding.entityType, entityId) : undefined;
    const legacyBaselineUnknown = !binding.canvasHash || !binding.productionHash || !binding.productionEntityId;
    const canvasChanged = !!currentCanvasHash && currentCanvasHash !== baselineCanvasHash;
    const productionChanged = target.exists && (!baselineProductionHash || currentProductionHash !== baselineProductionHash);
    let status: CanvasDiffStatus;
    let suggestedAction: CanvasDiffAction;
    let detail: string | undefined;
    if (!target.exists && !source) {
      status = "targetMissing";
      suggestedAction = "rebind";
      detail = "来源与 Production 目标均不存在，不执行自动删除或重建";
    } else if (!target.exists) {
      status = "targetMissing";
      suggestedAction = "rebind";
      detail = "Production 目标不存在；保留来源，需显式重新绑定或创建";
    } else if (!source) {
      status = "sourceMissing";
      suggestedAction = "none";
      detail = "Canvas 来源不存在；保留 Production 目标，不自动删除";
    } else if (legacyBaselineUnknown) {
      if (canvasChanged) {
        status = "conflict";
        suggestedAction = "resolve";
        detail = "旧绑定缺少 Production 基线 Hash，且 Canvas 已变化，必须显式处理";
      } else {
        status = "productionChanged";
        suggestedAction = "resolve";
        detail = "旧绑定缺少 Production 基线 Hash，需先显式确认同步基线";
      }
    } else if (canvasChanged && productionChanged) {
      status = "conflict";
      suggestedAction = "resolve";
      detail = "Canvas 与 Production 在末次同步后均发生变化";
    } else if (canvasChanged) {
      status = "canvasChanged";
      suggestedAction = "import";
    } else if (productionChanged) {
      status = "productionChanged";
      suggestedAction = "publish";
    } else {
      status = "unchanged";
      suggestedAction = "none";
    }
    items.push({
      id: `binding:${binding.id}`,
      status,
      suggestedAction,
      legacyBaselineUnknown,
      bindingId: binding.id,
      relation: binding.relation,
      sourceId: binding.sourceId,
      canvasPath: binding.canvasPath,
      nodeId: binding.nodeId,
      entityType: binding.entityType,
      entityId,
      ...(source ? { source: publicCanvasSource(source) } : {}),
      ...(target.exists ? { targetLabel: target.label, targetRevision: target.revision } : {}),
      baselineCanvasHash,
      ...(baselineProductionHash ? { baselineProductionHash } : {}),
      ...(currentCanvasHash ? { canvasHash: currentCanvasHash } : {}),
      ...(currentProductionHash ? { productionHash: currentProductionHash } : {}),
      ...(detail ? { detail } : {}),
    });
  }
  for (const source of inspection.sources) {
    if (seenSourceIds.has(source.id)) continue;
    if (options.sourceId && source.id !== options.sourceId) continue;
    if (options.entityType || options.entityId) continue;
    items.push({
      id: `source:${source.id}`,
      status: "added",
      suggestedAction: "import",
      legacyBaselineUnknown: false,
      sourceId: source.id,
      canvasPath: source.canvasPath,
      nodeId: source.nodeId,
      source: publicCanvasSource(source),
      canvasHash: source.sourceHash,
      detail: "发现尚未绑定 Production 的 Canvas 来源",
    });
  }
  const order: Record<CanvasDiffStatus, number> = { conflict: 0, targetMissing: 1, canvasChanged: 2, productionChanged: 3, sourceMissing: 4, added: 5, unchanged: 6 };
  items.sort((left, right) => order[left.status] - order[right.status] || left.id.localeCompare(right.id));
  const counts: Record<CanvasDiffStatus, number> = { added: 0, unchanged: 0, canvasChanged: 0, productionChanged: 0, conflict: 0, sourceMissing: 0, targetMissing: 0 };
  for (const item of items) counts[item.status] += 1;
  return {
    revision: inspection.document.revision,
    documentId: inspection.document.id,
    canvasCount: inspection.canvasCount,
    boundCount: inspection.boundCount,
    skippedFiles: inspection.skippedFiles,
    items,
    counts,
    conflictCount: counts.conflict + counts.targetMissing,
  };
}

export type CanvasBridgeActor = {
  id?: string;
  role?: "admin" | "user" | "system";
};

export type CanvasImportInput = {
  sourceId: string;
  targetType?: CanvasSuggestedTarget;
  targetId?: string;
  expectedSourceHash?: string;
  requestId?: string;
};

export type CanvasImportResult = {
  document: ProductionDocument;
  binding?: ProductionCanvasBinding;
  status: "created" | "updated" | "unchanged";
  idempotent: boolean;
};

function invalid(message: string, status = 400, code?: string): never {
  throw Object.assign(new Error(message), { status, ...(code ? { code } : {}) });
}

function canvasCommitError(cause: unknown, canvasWritten: boolean): Error {
  if (!canvasWritten) return cause instanceof Error ? cause : new Error(String(cause));
  const failure = cause as { status?: number; code?: unknown } | null;
  const code = typeof failure?.code === "string" ? failure.code : "";
  const message = cause instanceof Error ? cause.message : String(cause);
  return Object.assign(new Error(`画布已更新，但 Production 绑定提交失败，可直接重试恢复绑定${code ? ` [${code}]` : ""}：${message}`, { cause }), {
    status: failure?.status && failure.status >= 400 && failure.status <= 599 ? failure.status : 500,
    code: "CANVAS_BINDING_PENDING",
  });
}
function importRequestHash(input: CanvasImportInput) {
  return hashCanonical({
    kind: "import",
    sourceId: input.sourceId,
    targetType: input.targetType ?? null,
    targetId: input.targetId ?? null,
    expectedSourceHash: input.expectedSourceHash ?? null,
  });
}

function matchingOperation(document: ProductionDocument, requestId: string | undefined) {
  if (!requestId) return undefined;
  return document.canvasOperations.find(operation => operation.requestId === requestId);
}

async function sourceMediaAsset(root: string, document: ProductionDocument, source: CanvasBridgeSource) {
  if (!source.mediaPath || source.mediaMissing) return undefined;
  const resolved = await resolveWorkspacePath(root, source.mediaPath);
  const info = await lstat(resolved.path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (!info?.isFile() || info.isSymbolicLink()) invalid("画布输出不是有效文件", 409, "CANVAS_MEDIA_MISSING");
  const existing = document.assets.find(asset => asset.path === source.mediaPath);
  if (existing) return existing;
  const type = source.kind === "video" ? "video" : source.kind === "audio" ? "audio" : "image";
  const asset: ProductionAsset = {
    id: crypto.randomUUID(), type, path: source.mediaPath,
    mimeType: source.mediaMimeType || `${type}/octet-stream`, name: source.label,
    metadata: { canvasPath: source.canvasPath, nodeId: source.nodeId, sourceHash: source.sourceHash },
    version: 1, confirmed: false, createdAt: Date.now(),
  };
  document.assets.push(asset);
  return asset;
}

function stagingScene(document: ProductionDocument, sceneId?: string) {
  if (sceneId) {
    const existing = document.episodes.flatMap(episode => episode.scenes).find(scene => scene.id === sceneId);
    if (existing) return existing;
    invalid("目标场次不存在", 404, "CANVAS_TARGET_NOT_FOUND");
  }
  let episode = document.episodes.find(item => item.title === "画布导入");
  if (!episode) {
    const now = Date.now();
    episode = { id: crypto.randomUUID(), number: Math.max(0, ...document.episodes.map(item => item.number)) + 1, title: "画布导入", synopsis: "", script: "", status: "draft", scenes: [], confirmed: false, revision: 0, createdAt: now, updatedAt: now };
    document.episodes.push(episode);
  }
  let scene = episode.scenes.find(item => item.title === "未归档镜头");
  if (!scene) {
    const now = Date.now();
    scene = { id: crypto.randomUUID(), episodeId: episode.id, number: Math.max(0, ...episode.scenes.map(item => item.number)) + 1, title: "未归档镜头", description: "从旧画布节点显式导入，等待归档。", characterIds: [], propIds: [], status: "draft", shots: [], confirmed: false, revision: 0, createdAt: now, updatedAt: now };
    episode.scenes.push(scene);
  }
  return scene;
}

type ImportedCanvasTarget = {
  entityType: ProductionCanvasBinding["entityType"];
  entityId: string;
  entityRevision: number;
  action: "create" | "update";
};

async function applyCanvasImport(root: string, document: ProductionDocument, source: CanvasBridgeSource, input: CanvasImportInput): Promise<ImportedCanvasTarget> {
  const now = Date.now();
  if (source.kind === "script") {
    if (input.targetType && input.targetType !== "episode") invalid("文本节点只能导入分集", 400);
    const script = source.contentText?.trim() ?? "";
    if (!script) invalid("文本节点没有可导入的正文", 409, "CANVAS_TEXT_EMPTY");
    let episode = input.targetId ? document.episodes.find(item => item.id === input.targetId) : undefined;
    if (input.targetId && !episode) invalid("目标分集不存在", 404, "CANVAS_TARGET_NOT_FOUND");
    const action = episode ? "update" : "create";
    if (!episode) {
      episode = { id: crypto.randomUUID(), number: Math.max(0, ...document.episodes.map(item => item.number)) + 1, title: source.label, synopsis: "", script, status: "draft", scenes: [], confirmed: false, revision: 1, createdAt: now, updatedAt: now };
      document.episodes.push(episode);
    } else {
      episode.script = [episode.script, script].filter(Boolean).join("\n\n");
      episode.updatedAt = now;
      episode.revision += 1;
      episode.confirmed = false;
    }
    return { entityType: "episode", entityId: episode.id, entityRevision: episode.revision, action };
  }
  if (source.kind === "image") {
    const targetType = input.targetType ?? source.suggestedTarget;
    if (!["character", "location", "prop", "asset"].includes(targetType)) invalid("图片只能导入为角色、场景、道具或素材", 400);
    const assetExisted = document.assets.some(item => item.path === source.mediaPath);
    const asset = await sourceMediaAsset(root, document, source);
    if (targetType === "asset") {
      if (!asset) invalid("图片节点没有可导入的输出文件", 409, "CANVAS_MEDIA_MISSING");
      return { entityType: "asset", entityId: asset.id, entityRevision: asset.version, action: assetExisted ? "update" : "create" };
    }
    let entityId = input.targetId;
    const collection = targetType === "character" ? document.characters : targetType === "location" ? document.locations : document.props;
    const existing = entityId ? collection.find(item => item.id === entityId) : undefined;
    if (entityId && !existing) invalid(`目标${targetType === "character" ? "角色" : targetType === "location" ? "场景" : "道具"}不存在`, 404, "CANVAS_TARGET_NOT_FOUND");
    let entity = existing;
    const action = entity ? "update" : "create";
    if (!entity) {
      if (targetType === "character") {
        document.characters.push({ id: crypto.randomUUID(), name: source.label, description: source.preview ?? "", appearance: "", personality: "", age: "", clothingVersions: [], visualProfile: { face: "", hair: "", body: "", style: "" }, referenceImages: [], voice: {}, relationships: [], confirmed: false, revision: 1, createdAt: now, updatedAt: now });
        entity = document.characters.at(-1)!;
      } else if (targetType === "location") {
        document.locations.push({ id: crypto.randomUUID(), name: source.label, description: source.preview ?? "", spatialStructure: "", lighting: "", colorPalette: "", timeOfDay: "", atmosphere: "", referenceImages: [], propIds: [], confirmed: false, revision: 1, createdAt: now, updatedAt: now });
        entity = document.locations.at(-1)!;
      } else {
        document.props.push({ id: crypto.randomUUID(), name: source.label, description: source.preview ?? "", referenceImages: [], confirmed: false, revision: 1, createdAt: now, updatedAt: now });
        entity = document.props.at(-1)!;
      }
    } else {
      entity.updatedAt = now;
      entity.revision += 1;
    }
    if (asset && !entity.referenceImages.some(reference => reference.assetId === asset.id)) {
      entity.referenceImages.push({ id: crypto.randomUUID(), assetId: asset.id, kind: "canvas", confirmed: false });
    }
    return { entityType: targetType, entityId: entity.id, entityRevision: entity.revision, action };
  }
  if (source.kind === "video") {
    if (input.targetType && input.targetType !== "shot") invalid("视频节点只能导入镜头", 400);
    const asset = await sourceMediaAsset(root, document, source);
    if (!asset) invalid("视频节点没有可导入的输出文件", 409, "CANVAS_MEDIA_MISSING");
    const scene = stagingScene(document, input.targetId);
    const shotId = crypto.randomUUID();
    const prompt = source.prompt?.slice(0, 10000) ?? "";
    const take = {
      id: crypto.randomUUID(), shotId, number: 1, status: "completed" as const, executionStatus: "completed" as const, selected: false,
      providerId: "canvas", modelId: source.model || "canvas", prompt: prompt.slice(0, 100000), negativePrompt: "", referenceAssetIds: [],
      parameters: { canvasPath: source.canvasPath, nodeId: source.nodeId }, outputAssetId: asset.id, createdAt: now, updatedAt: now, completedAt: now,
    };
    const shot = {
      id: shotId, sceneId: scene.id, number: Math.max(0, ...scene.shots.map(item => item.number)) + 1,
      title: source.label, duration: 5, shotSize: "中景", cameraAngle: "平视", cameraMovement: "固定",
      description: prompt.slice(0, 10000), action: "", positions: "", expressions: "", dialogue: "", ambientSound: "",
      characterIds: [], propIds: [], firstFramePrompt: "", lastFramePrompt: "", videoPrompt: prompt.slice(0, 100000),
      takes: [take], confirmed: false, revision: 1, createdAt: now, updatedAt: now,
    };
    scene.shots.push(shot);
    scene.updatedAt = now; scene.revision += 1;
    return { entityType: "shot", entityId: shot.id, entityRevision: shot.revision, action: "create" };
  }
  const assetExisted = document.assets.some(item => item.path === source.mediaPath);
  const asset = await sourceMediaAsset(root, document, source);
  if (!asset) invalid("音频节点没有可导入的输出文件", 409, "CANVAS_MEDIA_MISSING");
  return { entityType: "asset", entityId: asset.id, entityRevision: asset.version, action: assetExisted ? "update" : "create" };
}

export async function importCanvasChanges(cwd: string, expectedRevision: number, input: CanvasImportInput, actor?: CanvasBridgeActor): Promise<CanvasImportResult> {
  const inspection = await inspectCanvasSources(cwd);
  const root = inspection.root;
  const requestHash = importRequestHash(input);
  const applied = matchingOperation(inspection.document, input.requestId);
  if (applied) {
    if (applied.kind !== "import" || applied.requestHash !== requestHash) invalid("requestId 已被用于不同的导入请求", 409, "CANVAS_REQUEST_CONFLICT");
    const binding = applied.bindingId ? inspection.document.canvasBindings.find(item => item.id === applied.bindingId) : undefined;
    return { document: inspection.document, ...(binding ? { binding } : {}), status: applied.result === "created" ? "created" : "updated", idempotent: true };
  }
  const source = inspection.sources.find(item => item.id === input.sourceId);
  if (!source) invalid("画布来源不存在或已变化，请刷新后重试", 404, "CANVAS_SOURCE_NOT_FOUND");
  if (input.expectedSourceHash && input.expectedSourceHash !== source.sourceHash) invalid("画布来源内容已变化，请刷新差异后重试", 409, "CANVAS_SOURCE_CHANGED");
  const existingBinding = inspection.document.canvasBindings.find(item => item.sourceId === source.id && item.relation === "source");
  if (existingBinding) {
    const existingEntityId = existingBinding.productionEntityId ?? existingBinding.entityId;
    if (input.targetType && input.targetType !== existingBinding.entityType) invalid("该画布来源已绑定到其他 Production 类型", 409, "CANVAS_BINDING_CONFLICT");
    if (input.targetId && input.targetId !== existingEntityId) invalid("该画布来源已绑定到其他 Production 实体", 409, "CANVAS_BINDING_CONFLICT");
    const target = findProductionTarget(inspection.document, existingBinding.entityType, existingEntityId);
    if (!target.exists) invalid("绑定的 Production 目标不存在，请先处理冲突", 409, "CANVAS_TARGET_MISSING");
    if (!existingBinding.canvasHash || !existingBinding.productionHash) invalid("旧绑定缺少同步基线，请先显式确认同步状态", 409, "CANVAS_LEGACY_BINDING");
    const productionHash = await hashProductionEntityWithHasher(root, inspection.document, existingBinding.entityType, existingEntityId, mediaHasher(root));
    if (existingBinding.canvasHash === source.sourceHash && existingBinding.productionHash === productionHash) {
      return { document: inspection.document, binding: existingBinding, status: "unchanged", idempotent: true };
    }
    invalid("画布来源或 Production 目标已变化，请通过冲突处理显式选择版本", 409, "CANVAS_SYNC_CONFLICT");
  }
  if (inspection.document.revision !== expectedRevision) invalid("制作数据已更新，请重新加载后保存", 409, "CANVAS_REVISION_CONFLICT");
  let bindingId = "";
  let result: ImportedCanvasTarget | undefined;
  const document = await mutateProduction(root, expectedRevision, "canvas:import", async latest => {
    const current = await inspectCanvasSources(root, latest);
    const currentSource = current.sources.find(item => item.id === input.sourceId);
    if (!currentSource) invalid("画布来源不存在或已变化，请刷新后重试", 404, "CANVAS_SOURCE_NOT_FOUND");
    if (input.expectedSourceHash && input.expectedSourceHash !== currentSource.sourceHash) invalid("画布来源内容已变化，请刷新差异后重试", 409, "CANVAS_SOURCE_CHANGED");
    result = await applyCanvasImport(root, latest, currentSource, input);
    const savedRevision = latest.revision + 1;
    const productionHash = await hashProductionEntityWithHasher(root, latest, result.entityType, result.entityId, mediaHasher(root));
    bindingId = crypto.randomUUID();
    latest.canvasBindings.push({
      id: bindingId, sourceId: currentSource.id, entityType: result.entityType, entityId: result.entityId,
      productionEntityId: result.entityId, productionRevision: savedRevision, entityRevision: result.entityRevision,
      canvasPath: currentSource.canvasPath, nodeId: currentSource.nodeId, relation: "source",
      sourceHash: currentSource.sourceHash, canvasHash: currentSource.sourceHash, productionHash,
      syncStatus: "synced", lastSyncedAt: Date.now(), importedAt: Date.now(), updatedAt: Date.now(),
    });
    const operation: ProductionCanvasOperation = {
      id: crypto.randomUUID(), ...(input.requestId ? { requestId: input.requestId } : {}),
      kind: "import", action: result.action, ...(actor?.id ? { actorId: actor.id } : {}), ...(actor?.role ? { actorRole: actor.role } : {}),
      sourceId: currentSource.id, canvasPath: currentSource.canvasPath, entityType: result.entityType, entityId: result.entityId,
      bindingId, entityRevision: result.entityRevision, productionRevision: savedRevision, result: result.action === "create" ? "created" : "updated",
      requestHash, createdAt: Date.now(),
    };
    latest.canvasOperations = [...latest.canvasOperations, operation].slice(-100);
  });
  return {
    document,
    binding: document.canvasBindings.find(item => item.id === bindingId),
    status: result?.action === "create" ? "created" : "updated",
    idempotent: false,
  };
}

export type CanvasBatchImportItem = {
  sourceId: string;
  targetType?: CanvasSuggestedTarget;
  targetId?: string;
  expectedSourceHash?: string;
};

export type CanvasBatchImportInput = {
  items: CanvasBatchImportItem[];
  requestId?: string;
};

export type CanvasBatchImportPlanItem = {
  sourceId: string;
  canvasPath?: string;
  nodeId?: string;
  label?: string;
  kind?: CanvasSourceKind;
  sourceHash?: string;
  action: "create" | "update" | "unchanged" | "conflict" | "invalid";
  targetType?: CanvasSuggestedTarget;
  targetId?: string;
  reason?: string;
};

export type CanvasBatchImportPlan = {
  revision: number;
  documentId: string;
  items: CanvasBatchImportPlanItem[];
  summary: { total: number; create: number; update: number; unchanged: number; conflict: number; invalid: number };
};

export type CanvasBatchImportResult = {
  document: ProductionDocument;
  items: Array<{ sourceId: string; entityType: ProductionCanvasBinding["entityType"]; entityId: string; entityRevision: number; action: "create" | "update" | "unchanged" }>;
  idempotent: boolean;
};

function batchImportRequestHash(input: CanvasBatchImportInput) {
  return hashCanonical({
    kind: "batch-import",
    items: input.items.map(item => ({
      sourceId: item.sourceId,
      targetType: item.targetType ?? null,
      targetId: item.targetId ?? null,
      expectedSourceHash: item.expectedSourceHash ?? null,
    })),
  });
}

export async function previewCanvasBatchImport(cwd: string, options: { sourceIds?: string[] } = {}): Promise<CanvasBatchImportPlan> {
  const inspection = await inspectCanvasSources(cwd);
  const diff = await diffCanvasSync(cwd);
  const selected = new Set(options.sourceIds?.length ? options.sourceIds : inspection.sources.map(source => source.id));
  const bySource = new Map(diff.items.filter(item => item.sourceId).map(item => [item.sourceId!, item]));
  const items: CanvasBatchImportPlanItem[] = [];
  for (const source of inspection.sources) {
    if (!selected.has(source.id)) continue;
    const item = bySource.get(source.id);
    let action: CanvasBatchImportPlanItem["action"];
    let reason: string | undefined;
    if (!item || item.status === "added") action = "create";
    else if (item.status === "canvasChanged") action = "update";
    else if (item.status === "unchanged") action = "unchanged";
    else {
      action = "conflict";
      reason = `CANVAS_${item.status.toUpperCase()}`;
    }
    items.push({
      sourceId: source.id, canvasPath: source.canvasPath, nodeId: source.nodeId, label: source.label, kind: source.kind,
      sourceHash: source.sourceHash, action,
      ...(item?.entityType ? { targetType: item.entityType } : {}),
      ...(item?.entityId ? { targetId: item.entityId } : {}),
      ...(reason ? { reason } : {}),
    });
  }
  for (const sourceId of selected) if (!items.some(item => item.sourceId === sourceId)) items.push({ sourceId, action: "invalid", reason: "CANVAS_SOURCE_NOT_FOUND" });
  const summary = {
    total: items.length,
    create: items.filter(item => item.action === "create").length,
    update: items.filter(item => item.action === "update").length,
    unchanged: items.filter(item => item.action === "unchanged").length,
    conflict: items.filter(item => item.action === "conflict").length,
    invalid: items.filter(item => item.action === "invalid").length,
  };
  return { revision: diff.revision, documentId: diff.documentId, items, summary };
}

export async function importCanvasBatch(cwd: string, expectedRevision: number, input: CanvasBatchImportInput, actor?: CanvasBridgeActor): Promise<CanvasBatchImportResult> {
  if (!input.items.length) invalid("画布批量导入至少需要一个来源", 400, "CANVAS_BATCH_EMPTY");
  if (input.items.length > 100) invalid("画布批量导入最多支持 100 个来源", 413, "CANVAS_BATCH_LIMIT");
  if (new Set(input.items.map(item => item.sourceId)).size !== input.items.length) invalid("画布批量导入来源不能重复", 409, "CANVAS_BATCH_DUPLICATE");
  const inspection = await inspectCanvasSources(cwd);
  const root = inspection.root;
  const requestHash = batchImportRequestHash(input);
  const applied = input.requestId ? inspection.document.canvasOperations.filter(operation => operation.requestId === input.requestId && operation.kind === "import") : [];
  if (applied.length) {
    if (applied.some(operation => operation.requestHash !== requestHash)) invalid("requestId 已被用于不同的画布批量导入", 409, "CANVAS_REQUEST_CONFLICT");
    const ids = new Set(applied.map(operation => operation.sourceId));
    if (input.items.some(item => !ids.has(item.sourceId))) invalid("requestId 画布批量导入记录不完整", 409, "CANVAS_REQUEST_CONFLICT");
    return {
      document: inspection.document,
      items: applied.map(operation => ({
        sourceId: operation.sourceId!, entityType: operation.entityType!, entityId: operation.entityId!,
        entityRevision: operation.entityRevision ?? 0, action: operation.action === "create" ? "create" : "update",
      })),
      idempotent: true,
    };
  }
  if (inspection.document.revision !== expectedRevision) invalid("制作数据已更新，请重新加载后导入", 409, "CANVAS_REVISION_CONFLICT");
  const results: CanvasBatchImportResult["items"] = [];
  const document = await mutateProduction(root, expectedRevision, "canvas:batch-import", async latest => {
    const current = await inspectCanvasSources(root, latest);
    for (const inputItem of input.items) {
      const currentSource = current.sources.find(item => item.id === inputItem.sourceId);
      if (!currentSource) invalid("画布来源不存在或已变化，请刷新后重试", 404, "CANVAS_SOURCE_NOT_FOUND");
      if (inputItem.expectedSourceHash && inputItem.expectedSourceHash !== currentSource.sourceHash) invalid("画布来源内容已变化，请刷新差异后重试", 409, "CANVAS_SOURCE_CHANGED");
      const existingBinding = latest.canvasBindings.find(item => item.sourceId === currentSource.id && item.relation === "source");
      if (existingBinding) {
        const existingEntityId = existingBinding.productionEntityId ?? existingBinding.entityId;
        const target = findProductionTarget(latest, existingBinding.entityType, existingEntityId);
        const productionHash = target.exists ? await hashProductionEntityWithHasher(root, latest, existingBinding.entityType, existingEntityId, mediaHasher(root)) : undefined;
        if (existingBinding.canvasHash === currentSource.sourceHash && existingBinding.productionHash === productionHash) {
          results.push({ sourceId: inputItem.sourceId, entityType: existingBinding.entityType, entityId: existingEntityId, entityRevision: target.revision, action: "unchanged" });
          continue;
        }
        invalid("已绑定的画布来源需先通过 CanvasBridge Diff 处理冲突", 409, "CANVAS_SYNC_CONFLICT");
      }
      const result = await applyCanvasImport(root, latest, currentSource, {
        sourceId: inputItem.sourceId, ...(inputItem.targetType ? { targetType: inputItem.targetType } : {}),
        ...(inputItem.targetId ? { targetId: inputItem.targetId } : {}), ...(inputItem.expectedSourceHash ? { expectedSourceHash: inputItem.expectedSourceHash } : {}),
      });
      const savedRevision = latest.revision + 1;
      const productionHash = await hashProductionEntityWithHasher(root, latest, result.entityType, result.entityId, mediaHasher(root));
      const bindingId = crypto.randomUUID();
      latest.canvasBindings.push({
        id: bindingId, sourceId: currentSource.id, entityType: result.entityType, entityId: result.entityId,
        productionEntityId: result.entityId, productionRevision: savedRevision, entityRevision: result.entityRevision,
        canvasPath: currentSource.canvasPath, nodeId: currentSource.nodeId, relation: "source",
        sourceHash: currentSource.sourceHash, canvasHash: currentSource.sourceHash, productionHash,
        syncStatus: "synced", lastSyncedAt: Date.now(), importedAt: Date.now(), updatedAt: Date.now(),
      });
      appendCanvasOperation(latest, {
        id: crypto.randomUUID(), ...(input.requestId ? { requestId: input.requestId } : {}), kind: "import", action: result.action,
        ...(actor?.id ? { actorId: actor.id } : {}), ...(actor?.role ? { actorRole: actor.role } : {}),
        sourceId: currentSource.id, canvasPath: currentSource.canvasPath, entityType: result.entityType, entityId: result.entityId,
        bindingId, entityRevision: result.entityRevision, productionRevision: savedRevision,
        result: result.action === "create" ? "created" : "updated", requestHash, createdAt: Date.now(),
      });
      results.push({ sourceId: inputItem.sourceId, entityType: result.entityType, entityId: result.entityId, entityRevision: result.entityRevision, action: result.action });
    }
  });
  return { document, items: results, idempotent: false };
}

export type CanvasPublishTarget = {
  entityType: ProductionCanvasBinding["entityType"];
  entityId: string;
};

export type CanvasPublishInput = {
  canvasPath: string;
  targets?: CanvasPublishTarget[];
  requestId?: string;
};

export type CanvasPublishResult = {
  document: ProductionDocument;
  created: number;
  updated: number;
  unchanged: number;
  bindings: ProductionCanvasBinding[];
  idempotent: boolean;
  canvasWritten: boolean;
};

type StoredCanvasNode = Record<string, unknown> & { id?: unknown; type?: unknown; data?: unknown; position?: unknown };
type StoredCanvasFile = Record<string, unknown> & {
  solodramaCanvas?: unknown;
  nodes?: StoredCanvasNode[];
  edges?: unknown[];
  viewport?: { x?: unknown; y?: unknown; zoom?: unknown };
};

type PublishNodeSpec = {
  entityType: ProductionCanvasBinding["entityType"];
  entityId: string;
  nodeType: "remote-textNode" | "remote-imageNode" | "remote-videoNode" | "remote-audioNode";
  label: string;
  text?: string;
  media?: ProductionAsset;
  entityRevision: number;
  productionHash: string;
  group?: string;
};

type CanvasFileState = {
  canvasPath: string;
  absolutePath: string;
  fileHash: string;
  data: StoredCanvasFile;
};

const maxCanvasWriteBytes = maxCanvasFileBytes;

async function readPublishCanvas(root: string, canvasPath: string): Promise<CanvasFileState> {
  const normalized = canvasPath.replaceAll("\\", "/");
  const resolved = await resolveWorkspacePath(root, normalized);
  const info = await lstat(resolved.path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (!info?.isFile() || info.isSymbolicLink()) invalid("目标画布不存在或不是普通文件", 404, "CANVAS_FILE_NOT_FOUND");
  if (info.size > maxCanvasWriteBytes) invalid("目标画布超过大小上限", 413, "CANVAS_FILE_TOO_LARGE");
  const bytes = await readFile(resolved.path);
  let data: StoredCanvasFile;
  try { data = JSON.parse(bytes.toString("utf8").replace(/^\uFEFF/, "")) as StoredCanvasFile; }
  catch { invalid("目标画布 JSON 格式无效", 409, "CANVAS_FILE_INVALID"); }
  if (data.solodramaCanvas !== true || !Array.isArray(data.nodes) || !Array.isArray(data.edges) || !data.viewport
    || ![data.viewport.x, data.viewport.y, data.viewport.zoom].every(Number.isFinite) || Number(data.viewport.zoom) <= 0) {
    invalid("目标画布结构无效", 409, "CANVAS_FILE_INVALID");
  }
  const nodeIds = new Set<string>();
  for (const node of data.nodes) {
    const nodeId = typeof node?.id === "string" ? node.id : "";
    if (!nodeId || /[\\/\0]/.test(nodeId) || nodeId === "." || nodeId === ".." || nodeIds.has(nodeId)) invalid("目标画布包含无效或重复节点 ID", 409, "CANVAS_FILE_INVALID");
    nodeIds.add(nodeId);
  }
  if (data.edges.some(edge => !edge || typeof edge !== "object" || Array.isArray(edge))) invalid("目标画布连线结构无效", 409, "CANVAS_FILE_INVALID");
  return { canvasPath: normalized, absolutePath: resolved.path, fileHash: createHash("sha256").update(bytes).digest("hex"), data };
}

function publishNodeType(type: ProductionAsset["type"]) {
  return type === "image" ? "remote-imageNode" as const : type === "video" ? "remote-videoNode" as const : "remote-audioNode" as const;
}

function entityPublishLabel(entityType: ProductionCanvasBinding["entityType"], name: string) {
  if (entityType === "character") return `[工作台] 角色 · ${name}`;
  if (entityType === "location") return `[工作台] 场景 · ${name}`;
  if (entityType === "prop") return `[工作台] 道具 · ${name}`;
  return name;
}

function entityVisualAsset(document: ProductionDocument, masterId: string | undefined, references: { assetId: string }[]) {
  const ids = [masterId, ...references.map(reference => reference.assetId)].filter((value): value is string => !!value);
  return ids.flatMap(id => {
    const asset = document.assets.find(item => item.id === id);
    return asset && asset.type === "image" ? [asset] : [];
  })[0];
}

function entityText(entity: { description: string; appearance?: string; visualDescription?: string }) {
  return [entity.description, entity.appearance, entity.visualDescription].filter(Boolean).join("\n\n");
}

async function publishableAsset(root: string, asset: ProductionAsset, label: string) {
  const path = await safeCanvasPath(root, asset.path);
  if (!path) invalid(`Production 素材路径无效，不能发布：${label}`, 400, "CANVAS_ASSET_PATH_INVALID");
  return { ...asset, path };
}

function assertPublishSpecLimit(specs: PublishNodeSpec[]) {
  if (specs.length > 500) invalid("单次 Canvas 发布目标超过 500 个节点上限", 413, "CANVAS_PUBLISH_TOO_MANY_TARGETS");
}
async function publishSpecs(root: string, document: ProductionDocument, targets?: CanvasPublishTarget[]): Promise<PublishNodeSpec[]> {
  const hashMedia = mediaHasher(root);
  const productionHashes = new Map<string, Promise<string>>();
  const getProductionHash = (entityType: ProductionCanvasBinding["entityType"], entityId: string) => {
    const key = `${entityType}:${entityId}`;
    let pending = productionHashes.get(key);
    if (!pending) {
      pending = hashProductionEntityWithHasher(root, document, entityType, entityId, hashMedia);
      productionHashes.set(key, pending);
    }
    return pending;
  };
  const specs: PublishNodeSpec[] = [];
  const addAsset = async (assetInput: ProductionAsset, label: string, group?: string) => {
    const asset = await publishableAsset(root, assetInput, label);
    specs.push({
      entityType: "asset", entityId: asset.id, nodeType: publishNodeType(asset.type), label, media: asset,
      entityRevision: asset.version, productionHash: await getProductionHash("asset", asset.id), ...(group ? { group } : {}),
    });
  };
  const addEntity = async (entityType: "character" | "location" | "prop", entityId: string) => {
    const entity = entityType === "character" ? document.characters.find(item => item.id === entityId)
      : entityType === "location" ? document.locations.find(item => item.id === entityId)
        : document.props.find(item => item.id === entityId);
    if (!entity) invalid("Production 目标不存在", 404, "CANVAS_TARGET_NOT_FOUND");
    const visual = entityVisualAsset(document, entity.masterImageAssetId, entity.referenceImages);
    const asset = visual ? await publishableAsset(root, visual, entity.name) : undefined;
    const baseLabel = entityPublishLabel(entityType, entity.name);
    if (asset) {
      specs.push({ entityType, entityId, nodeType: publishNodeType(asset.type), label: baseLabel, media: asset, entityRevision: entity.revision, productionHash: await getProductionHash(entityType, entityId) });
    } else {
      specs.push({ entityType, entityId, nodeType: "remote-textNode", label: `${baseLabel} · 设定`, text: entityText(entity), entityRevision: entity.revision, productionHash: await getProductionHash(entityType, entityId) });
    }
  };
  const addEpisode = async (episodeId: string) => {
    const episode = document.episodes.find(item => item.id === episodeId);
    if (!episode) invalid("Production 分集不存在", 404, "CANVAS_TARGET_NOT_FOUND");
    specs.push({
      entityType: "episode", entityId: episode.id, nodeType: "remote-textNode",
      label: `[工作台] 第${episode.number}集 · 剧本`, text: episode.script || episode.synopsis || "",
      entityRevision: episode.revision, productionHash: await getProductionHash("episode", episode.id),
    });
  };
  const addShot = async (shotId: string) => {
    for (const episode of document.episodes) for (const scene of episode.scenes) {
      const shot = scene.shots.find(item => item.id === shotId);
      if (!shot) continue;
      const take = selectedTake(shot);
      const rawOutput = take?.outputAssetId ? document.assets.find(asset => asset.id === take.outputAssetId) : undefined;
      const label = `[工作台] 第${episode.number}集 · 镜${shot.number}${shot.title ? ` · ${shot.title}` : ""}`;
      const output = rawOutput ? await publishableAsset(root, rawOutput, label) : undefined;
      if (output) {
        specs.push({ entityType: "shot", entityId: shot.id, nodeType: publishNodeType(output.type), label, media: output, entityRevision: shot.revision, productionHash: await getProductionHash("shot", shot.id) });
      } else {
        const text = [shot.description, shot.action, shot.videoPrompt].filter(Boolean).join("\n\n");
        specs.push({ entityType: "shot", entityId: shot.id, nodeType: "remote-textNode", label, text, entityRevision: shot.revision, productionHash: await getProductionHash("shot", shot.id) });
      }
      return;
    }
    invalid("Production 镜头不存在", 404, "CANVAS_TARGET_NOT_FOUND");
  };
  if (targets?.length) {
    const seen = new Set<string>();
    for (const target of targets) {
      const key = `${target.entityType}:${target.entityId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (target.entityType === "asset") {
        const asset = document.assets.find(item => item.id === target.entityId);
        if (!asset) invalid("Production 素材不存在", 404, "CANVAS_TARGET_NOT_FOUND");
        await addAsset(asset, asset.name || basename(asset.path) || "Production 素材");
      } else if (target.entityType === "episode") await addEpisode(target.entityId);
      else if (target.entityType === "shot") await addShot(target.entityId);
      else await addEntity(target.entityType, target.entityId);
    }
    assertPublishSpecLimit(specs);
    return specs;
  }
  for (const episode of document.episodes) await addEpisode(episode.id);
  for (const character of document.characters) await addEntity("character", character.id);
  for (const location of document.locations) await addEntity("location", location.id);
  for (const prop of document.props) await addEntity("prop", prop.id);
  const selectedVideoIds = new Set<string>();
  for (const episode of document.episodes) for (const scene of episode.scenes) for (const shot of scene.shots) {
    const take = selectedTake(shot);
    if (!take?.outputAssetId) continue;
    const asset = document.assets.find(item => item.id === take.outputAssetId && item.type === "video");
    if (asset) selectedVideoIds.add(asset.id);
  }
  for (const assetId of selectedVideoIds) {
    const asset = document.assets.find(item => item.id === assetId);
    if (asset) await addAsset(asset, `[工作台] 成片 · ${asset.name || basename(asset.path) || "视频"}`, "成片");
  }
  assertPublishSpecLimit(specs);
  return specs;
}

function bridgeMetadata(entityType: ProductionCanvasBinding["entityType"], entityId: string, bindingId: string, productionHash: string, canvasHash: string, productionRevision: number, requestId?: string) {
  return {
    version: 1,
    bindingId,
    entityType,
    productionEntityId: entityId,
    productionRevision,
    productionHash,
    canvasHash,
    relation: "output",
    ...(requestId ? { requestId } : {}),
  };
}

function nodeDataForSpec(spec: PublishNodeSpec, metadata?: Record<string, unknown>) {
  const data: Record<string, unknown> = {
    label: spec.label,
    ...(metadata ? { solodramaBridge: metadata } : {}),
  };
  if (spec.nodeType === "remote-textNode") {
    data.outputs = { text: { dataType: "STRING", value: spec.text ?? "" } };
  } else if (spec.media) {
    const key = spec.media.type;
    data.outputs = {
      [key]: {
        dataType: key.toUpperCase(),
        value: { url: spec.media.path, mimeType: spec.media.mimeType },
      },
    };
  }
  return data;
}

function candidateNodeForSpec(spec: PublishNodeSpec, nodeId: string, position: unknown = { x: 0, y: 0 }): StoredCanvasNode {
  return { id: nodeId, type: spec.nodeType, position, data: nodeDataForSpec(spec) };
}

function nextCanvasNodePosition(nodes: StoredCanvasNode[]) {
  const occupied = nodes.flatMap(node => {
    const position = record(node.position);
    return Number.isFinite(position.x) && Number.isFinite(position.y) ? [{ x: Number(position.x), y: Number(position.y) }] : [];
  });
  const columnWidth = 440;
  const rowHeight = 320;
  const columns = 5;
  for (let row = 0; row < 1000; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const candidate = { x: 220 + column * columnWidth, y: 180 + row * rowHeight };
      if (!occupied.some(position => Math.abs(position.x - candidate.x) < 360 && Math.abs(position.y - candidate.y) < 250)) return candidate;
    }
  }
  return { x: 220 + nodes.length * 40, y: 180 + nodes.length * 24 };
}

function storedBridgeMetadata(node: StoredCanvasNode) {
  return record(record(node.data).solodramaBridge);
}

function publishRequestHash(input: CanvasPublishInput) {
  const targets = input.targets?.map(target => ({ entityType: target.entityType, entityId: target.entityId }))
    .sort((left, right) => `${left.entityType}:${left.entityId}`.localeCompare(`${right.entityType}:${right.entityId}`)) ?? null;
  return hashCanonical({ kind: "publish", canvasPath: input.canvasPath.replaceAll("\\", "/"), targets });
}

function parseOperationCounts(detail: string | undefined) {
  try {
    const value = JSON.parse(detail ?? "{}") as { created?: unknown; updated?: unknown; unchanged?: unknown };
    return {
      created: Number.isInteger(value.created) && Number(value.created) >= 0 ? Number(value.created) : 0,
      updated: Number.isInteger(value.updated) && Number(value.updated) >= 0 ? Number(value.updated) : 0,
      unchanged: Number.isInteger(value.unchanged) && Number(value.unchanged) >= 0 ? Number(value.unchanged) : 0,
    };
  } catch { return { created: 0, updated: 0, unchanged: 0 }; }
}

export async function publishProductionChanges(cwd: string, expectedRevision: number, input: CanvasPublishInput, actor?: CanvasBridgeActor): Promise<CanvasPublishResult> {
  const inspection = await inspectCanvasSources(cwd);
  const root = inspection.root;
  const document = inspection.document;
  const requestHash = publishRequestHash(input);
  const appliedOperation = matchingOperation(document, input.requestId);
  if (appliedOperation) {
    if (appliedOperation.kind !== "publish" || appliedOperation.requestHash !== requestHash) invalid("requestId 已被用于不同的发布请求", 409, "CANVAS_REQUEST_CONFLICT");
    const counts = parseOperationCounts(appliedOperation.detail);
    const bindings = appliedOperation.bindingId ? document.canvasBindings.filter(item => item.id === appliedOperation.bindingId) : [];
    return { document, ...counts, bindings, idempotent: true, canvasWritten: false };
  }
  const specs = await publishSpecs(root, document, input.targets);
  if (!specs.length) return { document, created: 0, updated: 0, unchanged: 0, bindings: [], idempotent: true, canvasWritten: false };
  const canvasState = await readPublishCanvas(root, input.canvasPath);
  const releaseCanvasLock = lockWorkspaceFiles([canvasState.absolutePath]);
  let canvasWritten = false;
  let nextDocument: ProductionDocument | undefined;
  let changedBindings: ProductionCanvasBinding[] = [];
  let created = 0;
  let updated = 0;
  let unchanged = 0;
  let bindingChanges = 0;
  try {
    const nextCanvas = structuredClone(canvasState.data) as StoredCanvasFile & { nodes: StoredCanvasNode[] };
    nextDocument = structuredClone(document);
    const savedRevision = document.revision + 1;
    const hashMedia = mediaHasher(root);
    const touchedBindings = new Map<string, ProductionCanvasBinding>();
    for (const spec of specs) {
      const bindingIndex = nextDocument.canvasBindings.findIndex(binding =>
        binding.relation === "output"
        && binding.entityType === spec.entityType
        && (binding.productionEntityId ?? binding.entityId) === spec.entityId
        && binding.canvasPath === canvasState.canvasPath);
      const existingBinding = bindingIndex >= 0 ? nextDocument.canvasBindings[bindingIndex] : undefined;
      const orphanNode = existingBinding ? undefined : nextCanvas.nodes.find(node => {
        const metadata = storedBridgeMetadata(node);
        return metadata.entityType === spec.entityType && metadata.productionEntityId === spec.entityId && metadata.relation === "output";
      });
      let node = existingBinding
        ? nextCanvas.nodes.find(item => item.id === existingBinding.nodeId)
        : orphanNode ?? (() => {
          const legacy = nextCanvas.nodes.filter(item => record(item.data).label === spec.label && !Object.keys(storedBridgeMetadata(item)).length);
          if (legacy.length > 1) invalid(`画布存在多个同名旧节点，无法安全绑定：${spec.label}`, 409, "CANVAS_LEGACY_NODE_AMBIGUOUS");
          return legacy[0];
        })();
      if (existingBinding && !node) invalid(`绑定画布节点不存在：${spec.label}`, 409, "CANVAS_TARGET_NODE_MISSING");
      const plannedBindingId = existingBinding?.id ?? (() => {
        const candidate = text(storedBridgeMetadata(orphanNode ?? {}).bindingId);
        return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(candidate) ? candidate : crypto.randomUUID();
      })();
      if (existingBinding) {
        const currentNode = node!;
        const currentSource = await describeCanvasNode(root, canvasState.canvasPath, currentNode, hashMedia);
        if (!currentSource) invalid(`绑定节点不再是有效画布来源：${spec.label}`, 409, "CANVAS_TARGET_NODE_INVALID");
        const baselineCanvasHash = existingBinding.canvasHash ?? existingBinding.sourceHash;
        if (currentSource.sourceHash !== baselineCanvasHash) {
          invalid(`画布节点在 Production 修改后发生变化，不能覆盖：${spec.label}`, 409, "CANVAS_PUBLISH_CONFLICT");
        }
        if (existingBinding.productionHash === spec.productionHash) {
          unchanged += 1;
          continue;
        }
        const nextData = { ...record(currentNode.data), ...nodeDataForSpec(spec) };
        delete nextData.textPath;
        delete nextData.textSnapshot;
        const nextNode: StoredCanvasNode = { ...currentNode, type: spec.nodeType, data: nextData };
        const nextSource = await describeCanvasNode(root, canvasState.canvasPath, nextNode, hashMedia);
        if (!nextSource) invalid("发布后的画布节点无效", 409, "CANVAS_TARGET_NODE_INVALID");
        nextNode.data = nodeDataForSpec(spec, bridgeMetadata(spec.entityType, spec.entityId, plannedBindingId, spec.productionHash, nextSource.sourceHash, savedRevision, input.requestId));
        const nodeIndex = nextCanvas.nodes.findIndex(item => item.id === currentNode.id);
        nextCanvas.nodes[nodeIndex] = nextNode;
        const updatedBinding: ProductionCanvasBinding = {
          ...existingBinding,
          productionEntityId: spec.entityId,
          productionRevision: savedRevision,
          entityRevision: spec.entityRevision,
          sourceHash: nextSource.sourceHash,
          canvasHash: nextSource.sourceHash,
          productionHash: spec.productionHash,
          syncStatus: "synced",
          lastSyncedAt: Date.now(),
          updatedAt: Date.now(),
        };
        nextDocument.canvasBindings[bindingIndex] = updatedBinding;
        touchedBindings.set(updatedBinding.id, updatedBinding);
        if (nextSource.sourceHash !== currentSource.sourceHash) updated += 1;
        else updated += 1;
        continue;
      }
      const expectedNode = candidateNodeForSpec(spec, node?.id ? String(node.id) : "candidate", node?.position);
      const expectedSource = await describeCanvasNode(root, canvasState.canvasPath, expectedNode, hashMedia);
      if (expectedSource?.mediaMissing) invalid(`Production 素材文件缺失，无法发布：${spec.label}`, 409, "CANVAS_MEDIA_MISSING");
      if (node) {
        const currentSource = await describeCanvasNode(root, canvasState.canvasPath, node, hashMedia);
        if (!currentSource) invalid(`画布节点无效，无法绑定：${spec.label}`, 409, "CANVAS_TARGET_NODE_INVALID");
        if (orphanNode) {
          const metadata = storedBridgeMetadata(node);
          const publishedCanvasHash = text(metadata.canvasHash);
          if (publishedCanvasHash && currentSource.sourceHash !== publishedCanvasHash) {
            invalid(`上次发布未完成且画布节点已被修改：${spec.label}`, 409, "CANVAS_PUBLISH_CONFLICT");
          }
          if (!publishedCanvasHash && currentSource.sourceHash !== expectedSource?.sourceHash) {
            invalid(`未完成发布的节点内容无法自动确认：${spec.label}`, 409, "CANVAS_PUBLISH_CONFLICT");
          }
        } else if (!expectedSource || currentSource.sourceHash !== expectedSource.sourceHash) {
          invalid(`画布已有同名节点但内容不同，不能静默覆盖：${spec.label}`, 409, "CANVAS_LEGACY_NODE_CONFLICT");
        }
      }
      const adoptedExistingNode = !!node;
      if (!node) {
        const nodeId = crypto.randomUUID();
        node = { id: nodeId, type: spec.nodeType, position: nextCanvasNodePosition(nextCanvas.nodes), data: nodeDataForSpec(spec) };
        nextCanvas.nodes.push(node);
        created += 1;
      }
      const nodeId = String(node.id);
      const withoutMetadata: StoredCanvasNode = { ...node, type: spec.nodeType, data: nodeDataForSpec(spec) };
      const source = await describeCanvasNode(root, canvasState.canvasPath, withoutMetadata, hashMedia);
      if (!source) invalid("发布后的画布节点无效", 409, "CANVAS_TARGET_NODE_INVALID");
      node.type = spec.nodeType;
      node.data = nodeDataForSpec(spec, bridgeMetadata(spec.entityType, spec.entityId, plannedBindingId, spec.productionHash, source.sourceHash, savedRevision, input.requestId));
      const now = Date.now();
      const binding: ProductionCanvasBinding = {
        id: plannedBindingId, sourceId: digest(canvasState.canvasPath, nodeId), entityType: spec.entityType,
        entityId: spec.entityId, productionEntityId: spec.entityId, productionRevision: savedRevision,
        entityRevision: spec.entityRevision, canvasPath: canvasState.canvasPath, nodeId,
        relation: "output", sourceHash: source.sourceHash,
        canvasHash: source.sourceHash, productionHash: spec.productionHash,
        syncStatus: "synced", lastSyncedAt: now, importedAt: now, updatedAt: now,
      };
      nextDocument.canvasBindings.push(binding);
      touchedBindings.set(binding.id, binding);
      if (adoptedExistingNode) unchanged += 1;
    }
    if (created === 0 && updated === 0 && touchedBindings.size === 0) {
      return { document, created: 0, updated: 0, unchanged, bindings: [], idempotent: true, canvasWritten: false };
    }
    if (document.revision !== expectedRevision) invalid("制作数据已更新，请重新加载后发布", 409, "CANVAS_REVISION_CONFLICT");
    const singleSpec = specs.length === 1 ? specs[0] : undefined;
    const operationAction = created > 0 ? "create" : "update";
    const detail = JSON.stringify({ created, updated, unchanged });
    const singleBinding = touchedBindings.size === 1 ? [...touchedBindings.values()][0] : undefined;
    const publishOperation: ProductionCanvasOperation = {
      id: crypto.randomUUID(), ...(input.requestId ? { requestId: input.requestId } : {}),
      kind: "publish", action: operationAction, ...(actor?.id ? { actorId: actor.id } : {}), ...(actor?.role ? { actorRole: actor.role } : {}),
      ...(singleSpec && singleBinding ? { sourceId: singleBinding.sourceId, bindingId: singleBinding.id } : {}),
      canvasPath: canvasState.canvasPath,
      ...(singleSpec ? { entityType: singleSpec.entityType, entityId: singleSpec.entityId, entityRevision: singleSpec.entityRevision } : {}),
      productionRevision: savedRevision, result: created > 0 ? "created" : "updated",
      requestHash, detail, createdAt: Date.now(),
    };
    nextDocument.canvasOperations = [...nextDocument.canvasOperations, publishOperation].slice(-100);
    bindingChanges = touchedBindings.size;
    changedBindings = [...touchedBindings.values()];
    if (JSON.stringify(nextCanvas) !== JSON.stringify(canvasState.data)) {
      const currentBytes = await readFile(canvasState.absolutePath);
      if (createHash("sha256").update(currentBytes).digest("hex") !== canvasState.fileHash) {
        invalid("画布在发布过程中已被修改，请刷新后重试", 409, "CANVAS_CHANGED_DURING_PUBLISH");
      }
      const serialized = `${JSON.stringify(nextCanvas, null, 2)}\n`;
      if (Buffer.byteLength(serialized, "utf8") > maxCanvasWriteBytes) invalid("发布后的画布超过大小上限", 413, "CANVAS_FILE_TOO_LARGE");
      await writeWorkspaceFile(canvasState.absolutePath, serialized);
      canvasWritten = true;
    }
    let saved: ProductionDocument;
    try {
      saved = await saveProduction(root, nextDocument!, expectedRevision, "canvas:publish");
    } catch (cause) {
      throw canvasCommitError(cause, canvasWritten);
    }
    const changedIds = new Set(changedBindings.map(binding => binding.id));
    return { document: saved, created, updated, unchanged, bindings: saved.canvasBindings.filter(binding => changedIds.has(binding.id)), idempotent: created === 0 && updated === 0 && bindingChanges === 0, canvasWritten };
  } finally {
    releaseCanvasLock();
  }
}

export type CanvasConflictStrategy = "useCanvas" | "keepProduction" | "createCopy" | "merge";

export type CanvasConflictInput = {
  bindingId: string;
  strategy: CanvasConflictStrategy;
  expectedSourceHash?: string;
  expectedProductionHash?: string;
  mergedText?: string;
  requestId?: string;
};

export type CanvasConflictResult = {
  document: ProductionDocument;
  binding?: ProductionCanvasBinding;
  strategy: CanvasConflictStrategy;
  status: "resolved" | "unchanged";
  idempotent: boolean;
  canvasWritten: boolean;
};

function resolveRequestHash(input: CanvasConflictInput) {
  return hashCanonical({
    kind: "resolve",
    bindingId: input.bindingId,
    strategy: input.strategy,
    expectedSourceHash: input.expectedSourceHash ?? null,
    expectedProductionHash: input.expectedProductionHash ?? null,
    mergedTextHash: input.mergedText === undefined ? null : createHash("sha256").update(input.mergedText).digest("hex"),
  });
}

function appendCanvasOperation(document: ProductionDocument, operation: ProductionCanvasOperation) {
  document.canvasOperations = [...document.canvasOperations, operation].slice(-100);
}

function currentBindingMeta(binding: ProductionCanvasBinding, entityId: string, entityRevision: number, savedRevision: number, sourceHash: string, productionHash: string, nodeId = binding.nodeId, canvasPath = binding.canvasPath): ProductionCanvasBinding {
  const now = Date.now();
  return {
    ...binding,
    sourceId: digest(canvasPath, nodeId),
    entityId,
    productionEntityId: entityId,
    productionRevision: savedRevision,
    entityRevision,
    canvasPath,
    nodeId,
    sourceHash,
    canvasHash: sourceHash,
    productionHash,
    syncStatus: "synced",
    lastSyncedAt: now,
    updatedAt: now,
  };
}

function targetRevision(document: ProductionDocument, entityType: ProductionCanvasBinding["entityType"], entityId: string) {
  return productionTargetMeta(document, entityType, entityId).revision;
}

async function applyCanvasVersionUse(root: string, document: ProductionDocument, binding: ProductionCanvasBinding, source: CanvasBridgeSource) {
  const now = Date.now();
  const existingId = binding.productionEntityId ?? binding.entityId;
  if (binding.entityType === "episode") {
    if (source.kind !== "script") invalid("该来源不是剧本，不能用于分集", 400, "CANVAS_SOURCE_TYPE_INVALID");
    const script = source.contentText?.trim() ?? "";
    if (!script) invalid("画布剧本正文为空", 409, "CANVAS_TEXT_EMPTY");
    let episode = document.episodes.find(item => item.id === existingId);
    const action = episode ? "update" : "create";
    if (!episode) {
      episode = { id: crypto.randomUUID(), number: Math.max(0, ...document.episodes.map(item => item.number)) + 1, title: source.label, synopsis: "", script, status: "draft", scenes: [], confirmed: false, revision: 1, createdAt: now, updatedAt: now };
      document.episodes.push(episode);
    } else {
      episode.script = script;
      episode.confirmed = false;
      episode.updatedAt = now;
      episode.revision += 1;
    }
    return { entityType: "episode" as const, entityId: episode.id, entityRevision: episode.revision, action } as const;
  }
  if (binding.entityType === "character" || binding.entityType === "location" || binding.entityType === "prop") {
    if (source.kind !== "image") invalid("角色、场景和道具采用画布版本时只支持图片节点", 400, "CANVAS_SOURCE_TYPE_INVALID");
    const asset = await sourceMediaAsset(root, document, source);
    if (!asset) invalid("画布图片没有可导入的输出文件", 409, "CANVAS_MEDIA_MISSING");
    const collection = binding.entityType === "character" ? document.characters : binding.entityType === "location" ? document.locations : document.props;
    let entity = collection.find(item => item.id === existingId) as (typeof collection)[number] | undefined;
    const action = entity ? "update" : "create";
    if (!entity) {
      if (binding.entityType === "character") {
        document.characters.push({ id: crypto.randomUUID(), name: source.label, description: source.preview ?? "", appearance: "", personality: "", age: "", clothingVersions: [], visualProfile: { face: "", hair: "", body: "", style: "" }, referenceImages: [], voice: {}, relationships: [], confirmed: false, revision: 1, createdAt: now, updatedAt: now });
        entity = document.characters.at(-1)!;
      } else if (binding.entityType === "location") {
        document.locations.push({ id: crypto.randomUUID(), name: source.label, description: source.preview ?? "", spatialStructure: "", lighting: "", colorPalette: "", timeOfDay: "", atmosphere: "", referenceImages: [], propIds: [], confirmed: false, revision: 1, createdAt: now, updatedAt: now });
        entity = document.locations.at(-1)!;
      } else {
        document.props.push({ id: crypto.randomUUID(), name: source.label, description: source.preview ?? "", referenceImages: [], confirmed: false, revision: 1, createdAt: now, updatedAt: now });
        entity = document.props.at(-1)!;
      }
    } else {
      entity.updatedAt = now;
      entity.revision += 1;
    }
    if (!entity.referenceImages.some(reference => reference.assetId === asset.id)) entity.referenceImages.push({ id: crypto.randomUUID(), assetId: asset.id, kind: "canvas", confirmed: false });
    if ("masterImageAssetId" in entity) entity.masterImageAssetId = asset.id;
    if ("imagePrompt" in entity && source.prompt) entity.imagePrompt = source.prompt.slice(0, 100000);
    entity.confirmed = false;
    return { entityType: binding.entityType, entityId: entity.id, entityRevision: entity.revision, action } as const;
  }
  if (binding.entityType === "shot") {
    if (source.kind !== "video" && source.kind !== "image") invalid("镜头采用画布版本时只支持视频或图片节点", 400, "CANVAS_SOURCE_TYPE_INVALID");
    const asset = await sourceMediaAsset(root, document, source);
    if (!asset) invalid("画布媒体没有可导入的输出文件", 409, "CANVAS_MEDIA_MISSING");
    let located: { shot: ProductionShot; sceneId: string } | undefined;
    for (const episode of document.episodes) for (const scene of episode.scenes) {
      const shot = scene.shots.find(item => item.id === existingId);
      if (shot) located = { shot, sceneId: scene.id };
    }
    const action = located ? "update" : "create";
    let shot = located?.shot;
    if (!shot) {
      const scene = stagingScene(document);
      shot = { id: crypto.randomUUID(), sceneId: scene.id, number: Math.max(0, ...scene.shots.map(item => item.number)) + 1, title: source.label, duration: 5, shotSize: "中景", cameraAngle: "平视", cameraMovement: "固定", description: source.prompt ?? "", action: "", positions: "", expressions: "", dialogue: "", ambientSound: "", characterIds: [], propIds: [], firstFramePrompt: "", lastFramePrompt: "", videoPrompt: source.prompt ?? "", takes: [], confirmed: false, revision: 1, createdAt: now, updatedAt: now };
      scene.shots.push(shot);
      scene.updatedAt = now;
      scene.revision += 1;
    }
    let take = shot.takes.find(item => item.id === shot!.selectedTakeId && item.outputAssetId === asset.id);
    if (!take) {
      take = {
        id: crypto.randomUUID(), shotId: shot.id, number: Math.max(0, ...shot.takes.map(item => item.number)) + 1,
        status: "completed", executionStatus: "completed", selected: false, providerId: "canvas", modelId: source.model || "canvas",
        prompt: (source.prompt ?? "").slice(0, 100000), negativePrompt: "", referenceAssetIds: [],
        parameters: { canvasPath: source.canvasPath, nodeId: source.nodeId, resolution: "conflict:useCanvas" },
        outputAssetId: asset.id, createdAt: now, updatedAt: now, completedAt: now,
      };
      shot.takes.push(take);
    }
// ACT: Canvas 历史导入保持兼容；自动采用只作为旧项目内容同步，不代表正式审批。
    for (const item of shot.takes) item.selected = item.id === take.id;
    shot.selectedTakeId = take.id;
    shot.confirmed = false;
    shot.updatedAt = now;
    shot.revision += 1;
    return { entityType: "shot" as const, entityId: shot.id, entityRevision: shot.revision, action } as const;
  }
  if (source.kind !== "audio" && source.kind !== "video" && source.kind !== "image") invalid("该来源不能作为 Production 素材", 400, "CANVAS_SOURCE_TYPE_INVALID");
  const asset = await sourceMediaAsset(root, document, source);
  if (!asset) invalid("画布媒体没有可导入的输出文件", 409, "CANVAS_MEDIA_MISSING");
  const previous = document.assets.find(item => item.id === existingId);
  if (previous && previous.path === asset.path && previous.mimeType === asset.mimeType) {
    previous.name = source.label;
    previous.confirmed = false;
    return { entityType: "asset" as const, entityId: previous.id, entityRevision: previous.version, action: "update" } as const;
  }
  const nextAsset: ProductionAsset = {
    id: crypto.randomUUID(), type: asset.type, path: asset.path, mimeType: asset.mimeType,
    name: source.label, version: previous ? previous.version + 1 : 1,
    ...(previous ? { previousAssetId: previous.id } : {}),
    metadata: { ...(asset.metadata ?? {}), canvasConflictAdoptedAt: now, canvasPath: source.canvasPath, nodeId: source.nodeId },
    confirmed: false, createdAt: now,
  };
  document.assets.push(nextAsset);
  return { entityType: "asset" as const, entityId: nextAsset.id, entityRevision: nextAsset.version, action: previous ? "update" : "create" } as const;
}

async function createCanvasVersionCopy(root: string, document: ProductionDocument, binding: ProductionCanvasBinding, source: CanvasBridgeSource) {
  const previousId = binding.productionEntityId ?? binding.entityId;
  if (binding.entityType === "asset") {
    if (source.kind !== "audio" && source.kind !== "video" && source.kind !== "image") invalid("文本节点不能创建 Production 素材副本", 400, "CANVAS_SOURCE_TYPE_INVALID");
    const asset = await sourceMediaAsset(root, document, source);
    if (!asset) invalid("画布媒体没有可导入的输出文件", 409, "CANVAS_MEDIA_MISSING");
    const previous = document.assets.find(item => item.id === previousId);
    const copy: ProductionAsset = {
      id: crypto.randomUUID(), type: asset.type, path: asset.path, mimeType: asset.mimeType,
      name: `${source.label}（画布副本）`.slice(0, 512), version: previous ? previous.version + 1 : asset.version + 1,
      ...(previous ? { previousAssetId: previous.id } : {}),
      metadata: { canvasPath: source.canvasPath, nodeId: source.nodeId, conflictCopy: true }, confirmed: false, createdAt: Date.now(),
    };
    document.assets.push(copy);
    return { entityType: "asset" as const, entityId: copy.id, entityRevision: copy.version, action: previous ? "update" as const : "create" as const };
  }
  if (binding.entityType === "episode" && source.kind !== "script") invalid("画布节点类型与目标分集不兼容", 409, "CANVAS_SOURCE_TYPE_INVALID");
  if (["character", "location", "prop"].includes(binding.entityType) && source.kind !== "image") invalid("画布节点类型与 Production 实体不兼容", 409, "CANVAS_SOURCE_TYPE_INVALID");
  if (binding.entityType === "shot" && source.kind !== "video" && source.kind !== "image") invalid("画布节点类型与镜头不兼容", 409, "CANVAS_SOURCE_TYPE_INVALID");
  const targetType = binding.entityType === "episode" ? undefined
    : binding.entityType === "shot" ? "shot"
      : binding.entityType;
  const created = await applyCanvasImport(root, document, source, targetType ? { sourceId: source.id, targetType } : { sourceId: source.id });
  const suffix = "（画布副本）";
  if (created.entityType === "episode") {
    const episode = document.episodes.find(item => item.id === created.entityId)!;
    episode.title = `${episode.title || source.label}${suffix}`.slice(0, 200);
  } else if (created.entityType === "character") {
    const entity = document.characters.find(item => item.id === created.entityId)!;
    entity.name = `${entity.name}${suffix}`.slice(0, 200);
  } else if (created.entityType === "location") {
    const entity = document.locations.find(item => item.id === created.entityId)!;
    entity.name = `${entity.name}${suffix}`.slice(0, 200);
  } else if (created.entityType === "prop") {
    const entity = document.props.find(item => item.id === created.entityId)!;
    entity.name = `${entity.name}${suffix}`.slice(0, 200);
  } else if (created.entityType === "shot") {
    for (const episode of document.episodes) for (const scene of episode.scenes) {
      const shot = scene.shots.find(item => item.id === created.entityId);
      if (shot) shot.title = `${shot.title || source.label}${suffix}`.slice(0, 200);
    }
  }
  return { entityType: created.entityType, entityId: created.entityId, entityRevision: created.entityRevision };
}

function backupCanvasData(node: StoredCanvasNode) {
  const data = structuredClone(record(node.data));
  delete data.solodramaBridge;
  return data;
}
async function resolveKeepProduction(root: string, document: ProductionDocument, binding: ProductionCanvasBinding, source: CanvasBridgeSource | undefined, input: CanvasConflictInput, actor?: CanvasBridgeActor) {
  const entityId = binding.productionEntityId ?? binding.entityId;
  const target = findProductionTarget(document, binding.entityType, entityId);
  if (!target.exists) invalid("Production 目标不存在，不能保留不存在的 Production 版本", 409, "CANVAS_TARGET_MISSING");
  const specs = await publishSpecs(root, document, [{ entityType: binding.entityType, entityId }]);
  const spec = specs[0];
  if (!spec) invalid("没有可发布的 Production 内容", 409, "CANVAS_PUBLISH_EMPTY");
  const canvasState = await readPublishCanvas(root, binding.canvasPath);
  const release = lockWorkspaceFiles([canvasState.absolutePath]);
  let nextDocument: ProductionDocument | undefined;
  let bindingId = binding.id;
  let nextBinding: ProductionCanvasBinding | undefined;
  let canvasWritten = false;
  try {
    const nextCanvas = structuredClone(canvasState.data) as StoredCanvasFile & { nodes: StoredCanvasNode[] };
    let node = nextCanvas.nodes.find(item => item.id === binding.nodeId);
    const productionRevision = document.revision + 1;
    const nodeId = node ? String(node.id) : crypto.randomUUID();
    const candidate = candidateNodeForSpec(spec, nodeId, node?.position ?? nextCanvasNodePosition(nextCanvas.nodes));
    const candidateSource = await describeCanvasNode(root, canvasState.canvasPath, candidate, mediaHasher(root));
    if (!candidateSource) invalid("Production 版本无法转换为有效画布节点", 409, "CANVAS_TARGET_NODE_INVALID");
    const previousCanvas = node ? { sourceHash: (await describeCanvasNode(root, canvasState.canvasPath, node, mediaHasher(root)))?.sourceHash, data: backupCanvasData(node) } : undefined;
    if (node) {
      const metadata = { ...bridgeMetadata(spec.entityType, spec.entityId, bindingId, spec.productionHash, candidateSource.sourceHash, productionRevision, input.requestId), ...(previousCanvas ? { previousCanvas } : {}) };
      node.type = spec.nodeType;
      node.data = nodeDataForSpec(spec, metadata);
    } else {
      node = { id: nodeId, type: spec.nodeType, position: nextCanvasNodePosition(nextCanvas.nodes), data: nodeDataForSpec(spec, bridgeMetadata(spec.entityType, spec.entityId, bindingId, spec.productionHash, candidateSource.sourceHash, productionRevision, input.requestId)) };
      nextCanvas.nodes.push(node);
    }
    const currentSource = await describeCanvasNode(root, canvasState.canvasPath, node, mediaHasher(root));
    if (!currentSource) invalid("保留 Production 版本后的画布节点无效", 409, "CANVAS_TARGET_NODE_INVALID");
    const serialized = `${JSON.stringify(nextCanvas, null, 2)}\n`;
    if (Buffer.byteLength(serialized, "utf8") > maxCanvasWriteBytes) invalid("发布后的画布超过大小上限", 413, "CANVAS_FILE_TOO_LARGE");
    const currentBytes = await readFile(canvasState.absolutePath);
    if (createHash("sha256").update(currentBytes).digest("hex") !== canvasState.fileHash) invalid("画布已变化，请刷新差异后重试", 409, "CANVAS_CHANGED_DURING_PUBLISH");
    if (JSON.stringify(nextCanvas) !== JSON.stringify(canvasState.data)) {
      await writeWorkspaceFile(canvasState.absolutePath, serialized);
      canvasWritten = true;
    }
    nextDocument = structuredClone(document);
    const bindingIndex = nextDocument.canvasBindings.findIndex(item => item.id === binding.id);
    nextBinding = currentBindingMeta(binding, entityId, spec.entityRevision, productionRevision, currentSource.sourceHash, spec.productionHash, nodeId, canvasState.canvasPath);
    nextDocument.canvasBindings[bindingIndex] = nextBinding;
    appendCanvasOperation(nextDocument, {
      id: crypto.randomUUID(), ...(input.requestId ? { requestId: input.requestId } : {}), kind: "resolve", action: "resolve",
      ...(actor?.id ? { actorId: actor.id } : {}), ...(actor?.role ? { actorRole: actor.role } : {}),
      sourceId: nextBinding.sourceId, bindingId, canvasPath: canvasState.canvasPath, entityType: spec.entityType,
      entityId, entityRevision: spec.entityRevision, productionRevision, result: "resolved",
      requestHash: resolveRequestHash(input), detail: JSON.stringify({ strategy: "keepProduction" }), createdAt: Date.now(),
    });
    let saved: ProductionDocument;
    try {
      saved = await saveProduction(root, nextDocument!, document.revision, "canvas:resolve:keepProduction");
    } catch (cause) {
      throw canvasCommitError(cause, canvasWritten);
    }
    return { document: saved, binding: saved.canvasBindings.find(item => item.id === bindingId) ?? nextBinding, strategy: input.strategy, status: "resolved" as const, idempotent: false, canvasWritten };
  } finally { release(); }
}

async function resolveMerge(root: string, document: ProductionDocument, binding: ProductionCanvasBinding, source: CanvasBridgeSource | undefined, input: CanvasConflictInput, actor?: CanvasBridgeActor) {
  if (binding.entityType !== "episode" || source?.kind !== "script") invalid("人工合并仅支持剧本文本来源", 400, "CANVAS_MERGE_UNSUPPORTED");
  const mergedText = normalizeCanvasText(input.mergedText ?? "");
  if (!mergedText) invalid("人工合并结果不能为空", 400, "CANVAS_MERGE_EMPTY");
  const entityId = binding.productionEntityId ?? binding.entityId;
  const episode = document.episodes.find(item => item.id === entityId);
  if (!episode) invalid("Production 分集不存在，无法人工合并", 409, "CANVAS_TARGET_MISSING");
  const canvasState = await readPublishCanvas(root, binding.canvasPath);
  const release = lockWorkspaceFiles([canvasState.absolutePath]);
  let nextDocument: ProductionDocument | undefined;
  let nextBinding: ProductionCanvasBinding | undefined;
  let canvasWritten = false;
  try {
    const nextCanvas = structuredClone(canvasState.data) as StoredCanvasFile & { nodes: StoredCanvasNode[] };
    const node = nextCanvas.nodes.find(item => item.id === binding.nodeId);
    if (!node) invalid("绑定的画布节点不存在，无法人工合并", 409, "CANVAS_TARGET_NODE_MISSING");
    const previousSource = await describeCanvasNode(root, canvasState.canvasPath, node, mediaHasher(root));
    const previousCanvas = { sourceHash: previousSource?.sourceHash, data: backupCanvasData(node) };
    const data = { ...record(node.data) };
    data.outputs = { text: { dataType: "STRING", value: mergedText } };
    delete data.textPath;
    delete data.textSnapshot;
    node.type = "remote-textNode";
    node.data = data;
    const mergedSource = await describeCanvasNode(root, canvasState.canvasPath, node, mediaHasher(root));
    if (!mergedSource) invalid("合并后的画布节点无效", 409, "CANVAS_TARGET_NODE_INVALID");
    nextDocument = structuredClone(document);
    const nextEpisode = nextDocument.episodes.find(item => item.id === entityId)!;
    nextEpisode.script = mergedText;
    nextEpisode.confirmed = false;
    nextEpisode.updatedAt = Date.now();
    nextEpisode.revision += 1;
    const savedRevision = document.revision + 1;
    const productionHash = await hashProductionEntityWithHasher(root, nextDocument, "episode", entityId, mediaHasher(root));
    const nodeIndex = nextCanvas.nodes.findIndex(item => item.id === node.id);
    const metadata = { ...bridgeMetadata("episode", entityId, binding.id, productionHash, mergedSource.sourceHash, savedRevision, input.requestId), previousCanvas };
    const nextNode = { ...node, data: nodeDataForSpec({ entityType: "episode", entityId, nodeType: "remote-textNode", label: mergedSource.label, text: mergedText, entityRevision: nextEpisode.revision, productionHash }, metadata) };
    nextCanvas.nodes[nodeIndex] = nextNode;
    const finalSource = await describeCanvasNode(root, canvasState.canvasPath, nextNode, mediaHasher(root));
    if (!finalSource) invalid("合并后的画布节点无效", 409, "CANVAS_TARGET_NODE_INVALID");
    const serialized = `${JSON.stringify(nextCanvas, null, 2)}\n`;
    if (Buffer.byteLength(serialized, "utf8") > maxCanvasWriteBytes) invalid("合并后的画布超过大小上限", 413, "CANVAS_FILE_TOO_LARGE");
    const currentBytes = await readFile(canvasState.absolutePath);
    if (createHash("sha256").update(currentBytes).digest("hex") !== canvasState.fileHash) invalid("画布已变化，请刷新差异后重试", 409, "CANVAS_CHANGED_DURING_PUBLISH");
    if (JSON.stringify(nextCanvas) !== JSON.stringify(canvasState.data)) {
      await writeWorkspaceFile(canvasState.absolutePath, serialized);
      canvasWritten = true;
    }
    const bindingIndex = nextDocument.canvasBindings.findIndex(item => item.id === binding.id);
    nextBinding = currentBindingMeta(binding, entityId, nextEpisode.revision, savedRevision, finalSource.sourceHash, productionHash);
    nextDocument.canvasBindings[bindingIndex] = nextBinding;
    appendCanvasOperation(nextDocument, {
      id: crypto.randomUUID(), ...(input.requestId ? { requestId: input.requestId } : {}), kind: "resolve", action: "resolve",
      ...(actor?.id ? { actorId: actor.id } : {}), ...(actor?.role ? { actorRole: actor.role } : {}),
      sourceId: nextBinding.sourceId, bindingId: binding.id, canvasPath: canvasState.canvasPath, entityType: "episode", entityId,
      entityRevision: nextEpisode.revision, productionRevision: savedRevision, result: "resolved",
      requestHash: resolveRequestHash(input), detail: JSON.stringify({ strategy: "merge" }), createdAt: Date.now(),
    });
    let saved: ProductionDocument;
    try {
      saved = await saveProduction(root, nextDocument!, document.revision, "canvas:resolve:merge");
    } catch (cause) {
      throw canvasCommitError(cause, canvasWritten);
    }
    return { document: saved, binding: saved.canvasBindings.find(item => item.id === binding.id) ?? nextBinding, strategy: input.strategy, status: "resolved" as const, idempotent: false, canvasWritten };
  } finally { release(); }
}

async function canvasRequestAlreadyApplied(root: string, binding: ProductionCanvasBinding, requestId: string | undefined) {
  if (!requestId) return false;
  try {
    const state = await readPublishCanvas(root, binding.canvasPath);
    const node = state.data.nodes?.find(item => item.id === binding.nodeId);
    const metadata = node ? storedBridgeMetadata(node) : {};
    return text(metadata.requestId) === requestId && text(metadata.bindingId) === binding.id;
  } catch {
    return false;
  }
}
export async function resolveCanvasConflict(cwd: string, expectedRevision: number, input: CanvasConflictInput, actor?: CanvasBridgeActor): Promise<CanvasConflictResult> {
  if (input.strategy === "merge" && input.mergedText === undefined) invalid("人工合并必须提供合并后的文本", 400, "CANVAS_MERGE_EMPTY");
  const inspection = await inspectCanvasSources(cwd);
  const root = inspection.root;
  const document = inspection.document;
  const requestHash = resolveRequestHash(input);
  const applied = matchingOperation(document, input.requestId);
  if (applied) {
    if (applied.kind !== "resolve" || applied.requestHash !== requestHash) invalid("requestId 已被用于不同的冲突处理请求", 409, "CANVAS_REQUEST_CONFLICT");
    return {
      document,
      binding: applied.bindingId ? document.canvasBindings.find(item => item.id === applied.bindingId) : undefined,
      strategy: input.strategy, status: "resolved", idempotent: true, canvasWritten: false,
    };
  }
  const bindingIndex = document.canvasBindings.findIndex(item => item.id === input.bindingId);
  if (bindingIndex < 0) invalid("Canvas binding 不存在", 404, "CANVAS_BINDING_NOT_FOUND");
  const binding = document.canvasBindings[bindingIndex]!;
  const source = inspection.sources.find(item => item.id === binding.sourceId);
  if (input.expectedSourceHash && source?.sourceHash !== input.expectedSourceHash && !await canvasRequestAlreadyApplied(root, binding, input.requestId)) invalid("Canvas 来源已变化，请刷新冲突后重试", 409, "CANVAS_SOURCE_CHANGED");
  const entityId = binding.productionEntityId ?? binding.entityId;
  const target = findProductionTarget(document, binding.entityType, entityId);
  const productionHash = target.exists ? await hashProductionEntityWithHasher(root, document, binding.entityType, entityId, mediaHasher(root)) : undefined;
  if (input.expectedProductionHash && productionHash !== input.expectedProductionHash) invalid("Production 目标已变化，请刷新冲突后重试", 409, "CANVAS_PRODUCTION_CHANGED");
  const baselineSynced = !!source && target.exists && binding.canvasHash === source.sourceHash && binding.productionHash === productionHash && !!binding.productionEntityId;
  if (baselineSynced) {
    if (input.strategy === "merge" && normalizeCanvasText(input.mergedText ?? "") !== normalizeCanvasText(source.contentText ?? "")) {
      invalid("当前两端已同步，不存在需要人工合并的冲突", 409, "CANVAS_NO_CONFLICT");
    }
    return { document, binding, strategy: input.strategy, status: "unchanged", idempotent: true, canvasWritten: false };
  }
  if (input.strategy === "keepProduction") return resolveKeepProduction(root, document, binding, source, input, actor);
  if (input.strategy === "merge") return resolveMerge(root, document, binding, source, input, actor);
  if (input.strategy === "useCanvas" && !source) invalid("Canvas 来源不存在，不能采用画布版本", 409, "CANVAS_SOURCE_MISSING");
  if (input.strategy === "createCopy" && !source) invalid("Canvas 来源不存在，无法创建画布副本", 409, "CANVAS_SOURCE_MISSING");
  if (document.revision !== expectedRevision) invalid("制作数据已更新，请重新加载后处理冲突", 409, "CANVAS_REVISION_CONFLICT");
  let bindingId = binding.id;
  let nextBinding: ProductionCanvasBinding | undefined;
  const nextDocument = await mutateProduction(root, expectedRevision, `canvas:resolve:${input.strategy}`, async latest => {
    const current = await inspectCanvasSources(root, latest);
    const currentSource = current.sources.find(item => item.id === binding.sourceId);
    if (!currentSource) invalid("Canvas 来源不存在，无法处理冲突", 409, "CANVAS_SOURCE_MISSING");
    if (input.expectedSourceHash && currentSource.sourceHash !== input.expectedSourceHash) invalid("Canvas 来源已变化，请刷新冲突后重试", 409, "CANVAS_SOURCE_CHANGED");
    const result = input.strategy === "useCanvas"
      ? await applyCanvasVersionUse(root, latest, binding, currentSource)
      : await createCanvasVersionCopy(root, latest, binding, currentSource);
    const savedRevision = latest.revision + 1;
    const nextProductionHash = await hashProductionEntityWithHasher(root, latest, result.entityType, result.entityId, mediaHasher(root));
    const next = currentBindingMeta(binding, result.entityId, result.entityRevision, savedRevision, currentSource.sourceHash, nextProductionHash);
    bindingId = next.id;
    nextBinding = next;
    const index = latest.canvasBindings.findIndex(item => item.id === binding.id);
    latest.canvasBindings[index] = next;
    appendCanvasOperation(latest, {
      id: crypto.randomUUID(), ...(input.requestId ? { requestId: input.requestId } : {}), kind: "resolve", action: "resolve",
      ...(actor?.id ? { actorId: actor.id } : {}), ...(actor?.role ? { actorRole: actor.role } : {}),
      sourceId: next.sourceId, bindingId, canvasPath: next.canvasPath, entityType: result.entityType, entityId: result.entityId,
      entityRevision: result.entityRevision, productionRevision: savedRevision, result: "resolved",
      requestHash, detail: JSON.stringify({ strategy: input.strategy, action: result.action }), createdAt: Date.now(),
    });
  });
  return { document: nextDocument, binding: nextDocument.canvasBindings.find(item => item.id === bindingId) ?? nextBinding, strategy: input.strategy, status: "resolved", idempotent: false, canvasWritten: false };
}
