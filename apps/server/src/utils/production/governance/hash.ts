import { createHash } from "node:crypto";
import { createReadStream, lstat } from "@solodrama/file";
import type { DeliveryRecord, ProductionDocument, ProductionEpisode, ProductionScene, ProductionShot, ShotTake } from "@solodrama/production";
import { hashCanonical } from "@/utils/production/canvasBridge";
import { resolveWorkspacePath } from "@/utils/workspace/files";

const volatileKeys = new Set([
  "createdAt",
  "updatedAt",
  "revision",
  "revisions",
  "confirmed",
  "confirmedSections",
  "error",
  "lastSyncedAt",
  "externalizedContent",
]);

function invalid(message: string, status = 404, code = "APPROVAL_TARGET_NOT_FOUND"): never {
  throw Object.assign(new Error(message), { status, code });
}

function stableValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableValue);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value as Record<string, unknown>)
    .filter(([key, item]) => !volatileKeys.has(key) && item !== undefined)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, item]) => [key, stableValue(item)]));
}

export async function hashWorkspaceFile(root: string, path: string) {
  try {
    const resolved = await resolveWorkspacePath(root, path, true);
    const info = await lstat(resolved.path).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return null;
      throw error;
    });
    if (!info?.isFile() || info.isSymbolicLink()) return null;
    return await hashFile(resolved.path);
  } catch {
    return null;
  }
}

async function hashFile(path: string) {
  return new Promise<string>((resolve, reject) => {
    const hash = createHash("sha256");
    const stream = createReadStream(path);
    stream.on("data", chunk => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
    stream.on("error", reject);
  });
}

async function assetFileHashes(root: string, document: ProductionDocument, assetIds: Iterable<string>) {
  const unique = [...new Set(assetIds)].sort();
  const results: Array<{ assetId: string; sha256: string | null }> = [];
  for (const assetId of unique) {
    const asset = document.assets.find(item => item.id === assetId);
    if (!asset) {
      results.push({ assetId, sha256: null });
      continue;
    }
    try {
      const resolved = await resolveWorkspacePath(root, asset.path, true);
      const info = await lstat(resolved.path).catch((error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") return null;
        throw error;
      });
      results.push({ assetId, sha256: info?.isFile() && !info.isSymbolicLink() ? await hashFile(resolved.path) : null });
    } catch {
      results.push({ assetId, sha256: null });
    }
  }
  return results;
}

function assetIdsOfShot(shot: ProductionShot) {
  const ids = new Set<string>();
  for (const take of shot.takes) {
    if (take.outputAssetId) ids.add(take.outputAssetId);
    if (take.firstFrameAssetId) ids.add(take.firstFrameAssetId);
    for (const id of take.referenceAssetIds) ids.add(id);
    if (take.seam) {
      if (take.seam.sourceAssetId) ids.add(take.seam.sourceAssetId);
      for (const id of take.seam.contextAssetIds) ids.add(id);
    }
  }
  for (const id of [shot.storyboardAssetId, shot.firstFrameAssetId, shot.shotImageAssetId, shot.blockingAssetId, ...(shot.videoReferenceAssetIds ?? [])]) {
    if (id) ids.add(id);
  }
  return ids;
}

function assetIdsOfScene(document: ProductionDocument, scene: ProductionScene) {
  const ids = new Set<string>();
  for (const shot of scene.shots) for (const id of assetIdsOfShot(shot)) ids.add(id);
  for (const id of [...scene.characterIds, ...scene.propIds, ...(scene.locationId ? [scene.locationId] : [])]) {
    const character = document.characters.find(item => item.id === id);
    if (character) {
      if (character.masterImageAssetId) ids.add(character.masterImageAssetId);
      for (const reference of character.referenceImages) ids.add(reference.assetId);
      for (const variant of character.variants ?? []) if (variant.assetId) ids.add(variant.assetId);
    }
    const location = document.locations.find(item => item.id === id);
    if (location) {
      for (const reference of location.referenceImages) ids.add(reference.assetId);
      for (const variant of location.variants ?? []) if (variant.assetId) ids.add(variant.assetId);
    }
    const prop = document.props.find(item => item.id === id);
    if (prop) {
      for (const reference of prop.referenceImages) ids.add(reference.assetId);
      for (const variant of prop.variants ?? []) if (variant.assetId) ids.add(variant.assetId);
    }
  }
  return ids;
}

function assetIdsOfEpisode(document: ProductionDocument, episode: ProductionEpisode) {
  const ids = new Set<string>();
  for (const scene of episode.scenes) for (const id of assetIdsOfScene(document, scene)) ids.add(id);
  return ids;
}

function locateEpisode(document: ProductionDocument, targetId: string) {
  return document.episodes.find(item => item.id === targetId) ?? invalid("分集审批目标不存在");
}

function locateScene(document: ProductionDocument, targetId: string) {
  for (const episode of document.episodes) {
    const scene = episode.scenes.find(item => item.id === targetId);
    if (scene) return { episode, scene };
  }
  return invalid("场次审批目标不存在");
}

function locateShot(document: ProductionDocument, targetId: string) {
  for (const episode of document.episodes) {
    for (const scene of episode.scenes) {
      const shot = scene.shots.find(item => item.id === targetId);
      if (shot) return { episode, scene, shot };
    }
  }
  return invalid("镜头审批目标不存在");
}

function locateTake(document: ProductionDocument, targetId: string): { shot: ProductionShot; take: ShotTake } {
  for (const shot of document.episodes.flatMap(episode => episode.scenes).flatMap(scene => scene.shots)) {
    const take = shot.takes.find(item => item.id === targetId);
    if (take) return { shot, take };
  }
  return invalid("Take 审批目标不存在");
}

type ApprovalTargetResolution = {
  targetRevision: number | null;
  projection: unknown;
  assetIds: string[];
};

export async function resolveApprovalTarget(root: string, document: ProductionDocument, targetType: string, targetId: string | null): Promise<ApprovalTargetResolution & { targetHash: string }> {
  let projection: unknown;
  let targetRevision: number | null = null;
  let assetIds: string[] = [];
  if (targetType === "production") {
    projection = stableValue(document);
    targetRevision = document.revision;
    assetIds = document.assets.map(asset => asset.id);
  } else if (targetType === "timeline") {
    projection = stableValue(document.timeline);
    targetRevision = document.revision;
    assetIds = document.timeline.flatMap(item => item.assetId ? [item.assetId] : []);
  } else if (targetType === "episode") {
    const episode = locateEpisode(document, targetId ?? "");
    projection = stableValue(episode);
    targetRevision = episode.revision;
    assetIds = [...assetIdsOfEpisode(document, episode)];
  } else if (targetType === "scene") {
    const { scene } = locateScene(document, targetId ?? "");
    projection = stableValue(scene);
    targetRevision = scene.revision;
    assetIds = [...assetIdsOfScene(document, scene)];
  } else if (targetType === "shot") {
    const { shot } = locateShot(document, targetId ?? "");
    projection = stableValue(shot);
    targetRevision = shot.revision;
    assetIds = [...assetIdsOfShot(shot)];
  } else if (targetType === "take") {
    const { shot, take } = locateTake(document, targetId ?? "");
    projection = { shotId: shot.id, take: stableValue(take) };
    assetIds = [...assetIdsOfShot(shot)];
  } else if (targetType === "asset") {
    const asset = document.assets.find(item => item.id === targetId) ?? invalid("Asset 审批目标不存在");
    projection = stableValue(asset);
    targetRevision = asset.version;
    assetIds = [asset.id];
  } else {
    invalid(`当前阶段尚未支持审批目标类型：${targetType}`, 409, "APPROVAL_TARGET_UNSUPPORTED");
  }
  const files = await assetFileHashes(root, document, assetIds);
  return { targetRevision, projection: { targetType, projection, files }, targetHash: hashCanonical({ targetType, projection, files }), assetIds };
}

export function productionDocumentHash(document: ProductionDocument) {
  return hashCanonical(stableValue(document));
}

export function timelineHash(document: ProductionDocument) {
  return hashCanonical(stableValue(document.timeline));
}

export function selectionHash(document: ProductionDocument) {
  return hashCanonical(selectedTakeSnapshots(document));
}

export function deliverySnapshotHash(record: DeliveryRecord) {
  return hashCanonical({
    id: record.id,
    projectId: record.projectId,
    sourceProductionRevision: record.sourceProductionRevision,
    registeredProductionRevision: record.registeredProductionRevision,
    sourceHash: record.sourceHash,
    timelineHash: record.timelineHash,
    selectionHash: record.selectionHash,
    output: record.output,
    exportProfile: record.exportProfile,
    target: record.target,
    qcRunId: record.qcRunId,
    qcSummary: record.qcSummary,
    reviewPackage: record.reviewPackage,
    costReferences: record.costReferences,
    supportingArtifacts: record.supportingArtifacts,
    createdAt: record.createdAt,
  });
}

export function selectedTakeSnapshots(document: ProductionDocument) {
  return document.episodes.flatMap(episode => episode.scenes.flatMap(scene => scene.shots.flatMap(shot => {
    const take = shot.selectedTakeId ? shot.takes.find(item => item.id === shot.selectedTakeId) : undefined;
    return take ? [{ episodeId: episode.id, shotId: shot.id, takeId: take.id, assetId: take.outputAssetId ?? null }] : [];
  })));
}
