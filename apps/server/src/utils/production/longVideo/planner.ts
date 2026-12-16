import { createHash, randomUUID } from "node:crypto";
import type { ProductionAsset, ProductionDocument, ProductionShot } from "@solodrama/production";
import { readProductionProjectContext } from "../projectContext";
import type {
  LongVideoGroup,
  LongVideoGroupMode,
  LongVideoMasterReference,
  LongVideoPlan,
  LongVideoSegment,
  LongVideoStartInput,
  LongVideoTransition,
} from "./types";

const fps = 24;
const maxTelaReferences = 9;
const windowThresholdFrames = 209;

function invalid(message: string, status = 409): never {
  throw Object.assign(new Error(message), { status });
}

function unique<T>(items: T[]) {
  return [...new Set(items)];
}

function orderedEpisodeShots(document: ProductionDocument, episodeId: string) {
  const episode = document.episodes.find(item => item.id === episodeId) ?? invalid("分集不存在", 404);
  const shots = episode.scenes
    .slice()
    .sort((left, right) => left.number - right.number)
    .flatMap(scene => scene.shots.slice().sort((left, right) => left.number - right.number).map(shot => ({ shot, scene })));
  return { episode, shots };
}

function imageAsset(document: ProductionDocument, assetId: string | undefined) {
  if (!assetId) return undefined;
  const asset = document.assets.find(item => item.id === assetId);
  return asset?.type === "image" ? asset : undefined;
}

function masterAssetId(assetId: string | undefined, referenceImages: Array<{ assetId: string }> | undefined, document: ProductionDocument) {
  const preferred = imageAsset(document, assetId);
  if (preferred) return preferred.id;
  for (const reference of referenceImages ?? []) {
    const asset = imageAsset(document, reference.assetId);
    if (asset) return asset.id;
  }
  return undefined;
}

export function allocateLongVideoFrames(durations: number[], targetDurationSeconds: number) {
  const totalDuration = durations.reduce((sum, value) => sum + Math.max(0.1, value), 0);
  const count = durations.length;
  const targetFrames = Math.max(count * 5, Math.round(targetDurationSeconds * fps));
  const unitTotal = Math.max(0, Math.round((targetFrames - count * 5) / 17));
  if (!count) return [];
  if (!unitTotal) return durations.map(() => 5);
  const raw = durations.map(value => unitTotal * Math.max(0.1, value) / totalDuration);
  const units = raw.map(Math.floor);
  let remaining = unitTotal - units.reduce((sum, value) => sum + value, 0);
  const order = raw
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((left, right) => right.fraction - left.fraction || durations[right.index]! - durations[left.index]!);
  for (let index = 0; remaining > 0 && index < order.length; index++, remaining -= 1) {
    units[order[index]!.index] = (units[order[index]!.index] ?? 0) + 1;
  }
  return units.map(value => value * 17 + 5);
}

function referenceRoleLabel(document: ProductionDocument, asset: ProductionAsset, shot: ProductionShot, transition: LongVideoTransition) {
  const character = document.characters.find(item => item.masterImageAssetId === asset.id || item.referenceImages.some(reference => reference.assetId === asset.id));
  if (character) return `character identity reference for ${character.name}; keep face, hair, body and costume consistent`;
  const location = document.locations.find(item => item.masterImageAssetId === asset.id || item.referenceImages.some(reference => reference.assetId === asset.id));
  if (location) return `location reference for ${location.name}; keep spatial layout, lighting and color palette consistent without copying framing`;
  const prop = document.props.find(item => item.masterImageAssetId === asset.id || item.referenceImages.some(reference => reference.assetId === asset.id));
  if (prop) return `prop reference for ${prop.name}; keep its shape, material and markings consistent`;
  if (transition === "continue" && shot.firstFrameAssetId === asset.id) {
    return "storyboard reference for this shot; the exact opening frame comes from the previous shot tail because this shot continues";
  }
  return `shot-specific reference for ${asset.name || "this shot"}`;
}

function buildPrompt(document: ProductionDocument, shot: ProductionShot, referenceIds: string[], transition: LongVideoTransition) {
  const basePrompt = shot.h3VideoPrompt?.trim()
    || shot.videoPrompt?.trim()
    || [
      shot.description,
      shot.action,
      shot.positions,
      shot.expressions,
      shot.dialogue ? `Dialogue: ${shot.dialogue}` : "",
      shot.ambientSound ? `Ambient sound: ${shot.ambientSound}` : "",
    ].filter(Boolean).join("\n").trim()
    || shot.title.trim()
    || `镜头 ${shot.number}`;
  if (!referenceIds.length) return basePrompt;
  const lines = referenceIds.flatMap((assetId, index) => {
    const asset = document.assets.find(item => item.id === assetId);
    if (!asset) return [];
    return [`<Picture ${index + 1}>: ${referenceRoleLabel(document, asset, shot, transition)}.`];
  });
  if (!lines.length) return basePrompt;
  return [
    basePrompt,
    "Reference guide (stable slots):",
    ...lines,
    "Use each image only for its listed purpose. Keep character identity, costume, scene layout, lighting and props consistent across the episode. Do not copy reference framing unless it is explicitly the exact first frame.",
  ].join("\n");
}

export function buildLongVideoGroups(segments: LongVideoSegment[], contextFrames: number) {
  const groups: LongVideoGroup[] = [];
  let start = 0;
  while (start < segments.length) {
    let end = start;
    while (end + 1 < segments.length && segments[end + 1]!.transition === "continue") end += 1;
    const indexes = Array.from({ length: end - start + 1 }, (_, offset) => start + offset);
    const plannedFrames = indexes.reduce((sum, index) => sum + segments[index]!.plannedFrames, 0);
    const mode: LongVideoGroupMode = indexes.length > 1 ? "continuous" : plannedFrames >= windowThresholdFrames ? "window" : "cut";
    const id = `G${String(groups.length + 1).padStart(2, "0")}`;
    for (const index of indexes) segments[index]!.groupId = id;
    groups.push({
      id,
      mode,
      segmentIndexes: indexes,
      plannedFrames,
      ...(mode === "cut" ? {} : { contextFrames }),
    });
    start = end + 1;
  }
  return groups;
}

export async function buildLongVideoPlan(cwd: string, document: ProductionDocument, input: LongVideoStartInput): Promise<LongVideoPlan> {
  const { episode, shots: allShots } = orderedEpisodeShots(document, input.episodeId);
  const selected = input.segmentLimit ? allShots.slice(0, input.segmentLimit) : allShots;
  if (!selected.length) invalid("当前分集没有可生成的镜头", 409);

  const contextFrames = input.contextFrames ?? 22;
  const targetDurationSeconds = Number(input.targetDurationSeconds) > 0
    ? Number(input.targetDurationSeconds)
    : selected.reduce((sum, item) => sum + item.shot.duration, 0);
  const plannedFrames = allocateLongVideoFrames(selected.map(item => item.shot.duration), targetDurationSeconds);

  const characterIds = unique(selected.flatMap(item => item.shot.characterIds));
  const locationIds = unique(selected.map(item => item.scene.locationId).filter((value): value is string => !!value));
  const masterReferences: LongVideoMasterReference[] = [];
  const masterOwners = new Map<string, { role: "character" | "location"; ownerIds: string[] }>();
  for (const id of characterIds) {
    const character = document.characters.find(item => item.id === id);
    if (!character) continue;
    const assetId = masterAssetId(character.masterImageAssetId, character.referenceImages, document);
    if (!assetId) continue;
    if (!masterReferences.some(item => item.assetId === assetId)) {
      masterReferences.push({ assetId, role: "character", name: character.name, slot: masterReferences.length + 1 });
    }
    const existing = masterOwners.get(assetId);
    if (existing) existing.ownerIds.push(id);
    else masterOwners.set(assetId, { role: "character", ownerIds: [id] });
  }
  for (const id of locationIds) {
    const location = document.locations.find(item => item.id === id);
    if (!location) continue;
    const assetId = masterAssetId(location.masterImageAssetId, location.referenceImages, document);
    if (!assetId) continue;
    if (!masterReferences.some(item => item.assetId === assetId)) {
      masterReferences.push({ assetId, role: "location", name: location.name, slot: masterReferences.length + 1 });
    }
    const existing = masterOwners.get(assetId);
    if (existing) existing.ownerIds.push(id);
    else masterOwners.set(assetId, { role: "location", ownerIds: [id] });
  }
  if (masterReferences.length > maxTelaReferences) {
    invalid(`公共母参考共 ${masterReferences.length} 张，超过 Tela 9 张上限，请合并角色/场景母图或减少母参考`, 409);
  }

  const segments: LongVideoSegment[] = selected.map((item, index) => {
    const { shot } = item;
    const transition: LongVideoTransition = index === 0 || shot.videoTransition !== "continue" ? "cut" : "continue";
    const segmentMasterAssetIds = masterReferences.flatMap(reference => {
      const owner = masterOwners.get(reference.assetId);
      if (!owner) return [];
      if (owner.role === "character") return owner.ownerIds.some(ownerId => shot.characterIds.includes(ownerId)) ? [reference.assetId] : [];
      return item.scene.locationId && owner.ownerIds.includes(item.scene.locationId) ? [reference.assetId] : [];
    });
    const propAssets = shot.propIds.flatMap(propId => {
      const prop = document.props.find(entry => entry.id === propId);
      if (!prop) return [];
      const assetId = masterAssetId(prop.masterImageAssetId, prop.referenceImages, document);
      return assetId ? [assetId] : [];
    });
    const shotReferences = (shot.videoReferenceAssetIds ?? []).filter(assetId => !!imageAsset(document, assetId));
    const continuingStoryboard = transition === "continue" && imageAsset(document, shot.firstFrameAssetId) ? [shot.firstFrameAssetId!] : [];
    const referenceIds = unique([...segmentMasterAssetIds, ...propAssets, ...shotReferences, ...continuingStoryboard]);
    const reservedContinuityReferences = transition === "continue" ? 1 : 0;
    if (referenceIds.length + reservedContinuityReferences > maxTelaReferences) {
      invalid(`镜头${shot.number}需要 ${referenceIds.length + reservedContinuityReferences} 张参考图，超过 Tela 9 张上限；请减少该镜独有参考或合并母参考`, 409);
    }
    return {
      id: randomUUID(),
      shotId: shot.id,
      index,
      number: shot.number,
      title: shot.title.trim() || `镜头 ${shot.number}`,
      transition,
      durationSeconds: plannedFrames[index]! / fps,
      plannedFrames: plannedFrames[index]!,
      groupId: "",
      prompt: buildPrompt(document, shot, referenceIds, transition),
      referenceIds,
      ...(transition === "cut" && imageAsset(document, shot.firstFrameAssetId) ? { firstFrameId: shot.firstFrameAssetId } : {}),
      ...(transition === "continue" ? { contextFrames } : {}),
      ...(shot.dialogue.trim() ? { dialogue: shot.dialogue } : {}),
    };
  });

  const groups = buildLongVideoGroups(segments, contextFrames);
  const project = await readProductionProjectContext(cwd, document);
  const masterPrompt = [
    "Create a coherent vertical short-drama episode with consistent characters, costumes, locations, props, lighting and screen direction across shots.",
    project.stylePrompt ? `Project visual style (highest priority): ${project.stylePrompt}` : "",
    "The common master reference pool is shared by the whole episode, while each segment receives only the master references for the characters and locations appearing in that shot. Segment-specific references apply only to that shot. Reference images define appearance and environment, not framing. Keep continuity for shots marked continuous and use a clean hard cut between independent shots, using the provided first frame as the exact cut opening when present.",
  ].filter(Boolean).join("\n\n");
  const planBase = {
    version: 1 as const,
    episodeId: episode.id,
    episodeNumber: episode.number,
    title: episode.title.trim() || `第${episode.number}集`,
    aspectRatio: document.output.aspectRatio,
    resolution: input.resolution?.trim() || "768P",
    fps: fps as 24,
    quality: input.quality ?? "quality8" as const,
    audioMode: input.audioMode ?? "generate" as const,
    targetDurationSeconds,
    plannedDurationSeconds: segments.reduce((sum, segment) => sum + segment.plannedFrames, 0) / fps,
    masterPrompt,
    masterReferences,
    segments,
    groups,
    seed: Number.isFinite(input.seed) ? Math.trunc(Number(input.seed)) : Math.floor(Math.random() * 2_147_483_647),
    createdAt: Date.now(),
  };
  const planHash = createHash("sha256").update(JSON.stringify(planBase)).digest("hex");
  return { ...planBase, planHash };
}
