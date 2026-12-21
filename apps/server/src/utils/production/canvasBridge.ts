import { createHash } from "node:crypto";
import { basename, extname, join, relative } from "node:path";
import { createReadStream, lstat, readFile, readdir, realpath } from "@solodrama/file";
import type {
  ProductionAsset,
  ProductionCanvasBinding,
  ProductionCanvasOperation,
  ProductionDocument,
  ProductionEpisode,
  ProductionShot,
} from "@solodrama/production";
import { resolveWorkspacePath } from "@/utils/workspace/files";
import { loadProduction, mutateProduction } from "./store";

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
        status: take.status,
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

function importRequestHash(input: CanvasImportInput) {
  return hashCanonical({
    kind: "import",
    sourceId: input.sourceId,
    targetType: input.targetType ?? null,
    targetId: input.targetId ?? null,
    expectedSourceHash: input.expectedSourceHash ?? null,
  });
}

function matchingOperation(document: ProductionDocument, requestId: string | undefined, kind: "import" | "publish" | "resolve") {
  if (!requestId) return undefined;
  return document.canvasOperations.find(operation => operation.requestId === requestId && operation.kind === kind);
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
  const applied = matchingOperation(inspection.document, input.requestId, "import");
  if (applied) {
    if (applied.requestHash !== requestHash) invalid("requestId 已被用于不同的导入请求", 409, "CANVAS_REQUEST_CONFLICT");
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