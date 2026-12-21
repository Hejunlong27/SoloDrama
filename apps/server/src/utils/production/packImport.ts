import { randomUUID } from "node:crypto";
import { basename, extname } from "node:path";
import { lstat, readFile } from "@solodrama/file";
import { emptyProductionDocument, type ProductionAsset, type ProductionCharacter, type ProductionDocument, type ProductionLocation, type ProductionProp, type ProductionShot, type ProductionVariant } from "@solodrama/production";
import { resolveWorkspacePath } from "@/utils/workspace/files";
import { loadProduction, mutateProduction, productionPath, saveProduction } from "./store";

type PackManifestVariant = { code?: string; label?: string; kind?: string; prompt?: string; aspect?: string; path?: string };
type PackManifestAsset = { id?: string; kind?: string; name?: string; role?: string; anchors?: unknown[]; variants?: PackManifestVariant[] };
type PackManifestShot = {
  id?: string; duration?: unknown; ratio?: string; shotsWithin?: unknown; cast?: unknown[];
  boardPrompt?: string; videoPrompt?: string; dialogue?: unknown; notes?: string; boardPath?: string; videoPath?: string;
  description?: string; action?: string; shotSize?: string; cameraAngle?: string; cameraMovement?: string; videoSource?: string;
};
type PackManifestEpisode = { episode?: number; title?: string; durationTotal?: unknown; synopsis?: string; script?: string; shots?: PackManifestShot[] };
type PackManifest = {
  spec?: string;
  pack?: Record<string, unknown>;
  assets?: PackManifestAsset[];
  episodes?: PackManifestEpisode[];
};

function dialogueText(value: unknown) {
  if (typeof value === "string") return value.trim();
  if (!Array.isArray(value)) return "";
  return value.map(item => {
    if (typeof item === "string") return item.trim();
    if (!item || typeof item !== "object" || Array.isArray(item)) return "";
    const record = item as Record<string, unknown>;
    return String(record.text ?? record.line ?? record.speech ?? record.content ?? "").trim();
  }).filter(Boolean).join("\n");
}

function mimeType(path: string) {
  return ({ ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".avif": "image/avif", ".bmp": "image/bmp", ".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime", ".mkv": "video/x-matroska" } as Record<string, string>)[extname(path).toLowerCase()] ?? "application/octet-stream";
}

function mediaAsset(path: string | undefined, metadata: Record<string, string | number | boolean | null>, now: number): ProductionAsset | undefined {
  if (!path?.trim()) return undefined;
  const mime = mimeType(path);
  return {
    id: randomUUID(), type: mime.startsWith("video/") ? "video" : "image", path,
    mimeType: mime, name: basename(path), version: 1, confirmed: true, metadata, createdAt: now,
  };
}

export async function importPackProduction(cwd: string, manifestRelativePath = "imported/solodrama/production-manifest.json") {
  const manifestPath = await resolveWorkspacePath(cwd, manifestRelativePath, true);
  const info = await lstat(manifestPath.path).catch(() => null);
  if (!info?.isFile() || info.isSymbolicLink()) return undefined;
  const manifest = JSON.parse((await readFile(manifestPath.path, "utf8")).replace(/^\uFEFF/, "")) as PackManifest;
  if (manifest.spec !== "solodrama-production-import/1") return undefined;
  const now = Date.now();
  const pack = manifest.pack ?? {};
  const delivery = pack.delivery && typeof pack.delivery === "object" && !Array.isArray(pack.delivery) ? pack.delivery as Record<string, unknown> : {};
  const width = Number(delivery.width);
  const height = Number(delivery.height);
  const fps = Number(delivery.fps);
  const deliveryRecord = Object.fromEntries(Object.entries(delivery).flatMap(([key, value]) => typeof value === "string" || typeof value === "number" || typeof value === "boolean" || value === null ? [[key, value]] : []));
  const doc = emptyProductionDocument(String(pack.title || "SoloDrama 创作包"));
  doc.storyIdea = String(pack.logline || "");
  doc.description = String(pack.logline || "");
  doc.synopsis = String(pack.synopsis || "");
  doc.world = [pack.style_lock, pack.negative].filter(Boolean).map(String).join("\n");
  doc.creationContext = {
    source: "solodramaPack",
    ...(typeof pack.spec === "string" ? { packSpec: pack.spec } : {}),
    ...(typeof pack.title === "string" ? { title: pack.title } : {}),
    ...(typeof pack.slug === "string" ? { slug: pack.slug } : {}),
    styleLock: String(pack.style_lock || ""),
    negativePrompt: String(pack.negative || ""),
    delivery: deliveryRecord,
    importedAt: now,
  };
  if (Number.isFinite(width) && width >= 2) doc.output.width = Math.round(width);
  if (Number.isFinite(height) && height >= 2) doc.output.height = Math.round(height);
  if (Number.isFinite(fps) && fps > 0) doc.output.fps = fps;
  const videoRatio = pack.aspect && typeof pack.aspect === "object" && !Array.isArray(pack.aspect) ? (pack.aspect as Record<string, unknown>).video : undefined;
  if (videoRatio === "9:16" || videoRatio === "16:9" || videoRatio === "1:1") doc.output.aspectRatio = videoRatio;

  const assetByIdentity = new Map<string, { kind: string; productionId: string; images: string[]; name: string }>();
  for (const item of manifest.assets ?? []) {
    const packId = String(item.id || "").trim();
    if (!packId) continue;
    const kind = String(item.kind || "prop");
    const anchors = Array.isArray(item.anchors) ? item.anchors.map(value => String(value)).filter(Boolean) : [];
    const description = [String(item.role || ""), ...anchors].filter(Boolean).join("\n");
    const variants: ProductionVariant[] = [];
    const referenceImages: Array<{ id: string; assetId: string; kind: string; confirmed: boolean }> = [];
    for (const [index, variant] of (item.variants ?? []).entries()) {
      const asset = mediaAsset(variant.path, { packAssetId: packId, packKind: kind, packVariant: variant.code || "", variantPrompt: variant.prompt || "" }, now);
      if (asset) {
        doc.assets.push(asset);
        referenceImages.push({ id: randomUUID(), assetId: asset.id, kind: variant.kind || "reference", confirmed: true });
      }
      variants.push({
        id: randomUUID(), name: String(variant.label || variant.code || (index ? `变体${index + 1}` : "主卡")),
        prompt: String(variant.prompt || ""), ...(asset ? { assetId: asset.id } : {}), confirmed: true, createdAt: now, updatedAt: now,
      });
    }
    const masterImageAssetId = referenceImages[0]?.assetId;
    const common = {
      id: randomUUID(), name: String(item.name || packId), description, referenceImages,
      ...(masterImageAssetId ? { masterImageAssetId } : {}), variants, confirmed: true, revision: 0, createdAt: now, updatedAt: now,
    };
    if (kind === "character") {
      const character: ProductionCharacter = {
        ...common, appearance: anchors.join("，"), visualDescription: anchors.join("，"), personality: "", age: "",
        clothingVersions: [], visualProfile: { face: "", hair: "", body: "", style: "" }, voice: {}, relationships: [],
      };
      doc.characters.push(character);
      assetByIdentity.set(packId.toUpperCase(), { kind, productionId: character.id, images: referenceImages.map(reference => reference.assetId), name: String(item.name || packId) });
    } else if (kind === "scene") {
      const location: ProductionLocation = {
        ...common, spatialStructure: description, lighting: "", colorPalette: "", timeOfDay: "", atmosphere: "", propIds: [],
      };
      doc.locations.push(location);
      assetByIdentity.set(packId.toUpperCase(), { kind, productionId: location.id, images: referenceImages.map(reference => reference.assetId), name: String(item.name || packId) });
    } else {
      const prop: ProductionProp = { ...common };
      doc.props.push(prop);
      assetByIdentity.set(packId.toUpperCase(), { kind: "prop", productionId: prop.id, images: referenceImages.map(reference => reference.assetId), name: String(item.name || packId) });
    }
  }

  let timelineOffset = 0;
  for (const episodeManifest of manifest.episodes ?? []) {
    const episodeId = randomUUID();
    const sceneId = randomUUID();
    const shots: ProductionShot[] = [];
    const locationIds: string[] = [];
    const sharedVideoSources = new Set<string>();
    let sceneTitle = "";
    for (const [index, shotManifest] of (episodeManifest.shots ?? []).entries()) {
      const shotId = randomUUID();
      const cast = (shotManifest.cast ?? []).flatMap(value => value && typeof value === "object" ? [value as Record<string, unknown>] : []);
      const castIdentities = cast.flatMap(item => assetByIdentity.get(String(item.asset || "").toUpperCase()) ?? []);
      const characterIds = castIdentities.filter(item => item.kind === "character").map(item => item.productionId);
      const propIds = castIdentities.filter(item => item.kind === "prop").map(item => item.productionId);
      const location = castIdentities.find(item => item.kind === "scene");
      const locationId = location?.productionId;
      if (locationId) { locationIds.push(locationId); sceneTitle ||= location?.name || ""; }
      const referenceAssetIds = castIdentities.flatMap(item => item.images);
      const board = mediaAsset(shotManifest.boardPath, { packShotId: shotManifest.id || "", role: "storyboard", boardPrompt: shotManifest.boardPrompt || "" }, now);
      if (board) doc.assets.push(board);
      const videoSourceKey = String(shotManifest.videoSource || shotManifest.videoPath || "").trim();
      const videoGroupKey = videoSourceKey || `${shotManifest.id || index}::${shotManifest.videoPath || ""}`;
      const video = shotManifest.videoPath && !sharedVideoSources.has(videoGroupKey)
        ? mediaAsset(shotManifest.videoPath, { packShotId: shotManifest.id || "", role: "shotVideo", videoPrompt: shotManifest.videoPrompt || "" }, now)
        : undefined;
      if (video) { doc.assets.push(video); sharedVideoSources.add(videoGroupKey); }
      const takeId = randomUUID();
      const duration = Number(shotManifest.duration);
      const normalizedDuration = Number.isFinite(duration) && duration > 0 ? duration : 5;
      shots.push({
        id: shotId, sceneId, number: index + 1, title: String(shotManifest.id || `镜头${index + 1}`),
        duration: normalizedDuration,
        shotSize: String(shotManifest.shotSize || "中景") || "中景", cameraAngle: String(shotManifest.cameraAngle || "平视") || "平视",
        cameraMovement: String(shotManifest.cameraMovement || ""),
        description: String(shotManifest.description || shotManifest.boardPrompt || ""), action: String(shotManifest.action || ""),
        positions: "", expressions: "", dialogue: dialogueText(shotManifest.dialogue), ambientSound: "",
        characterIds, propIds, firstFramePrompt: String(shotManifest.boardPrompt || ""), lastFramePrompt: "",
        videoPrompt: String(shotManifest.videoPrompt || ""), h3VideoPrompt: String(shotManifest.videoPrompt || ""),
        takes: video ? [{
          id: takeId, shotId, number: 1, status: "confirmed", selected: true,
          providerId: "solodramaPackImport", modelId: "legacy-pack",
          prompt: String(shotManifest.videoPrompt || ""), negativePrompt: String(pack.negative || ""),
          referenceAssetIds: [...(board ? [board.id] : []), ...referenceAssetIds],
          parameters: {
            importedFromPack: true, packShotId: shotManifest.id || "", ratio: shotManifest.ratio || "",
            ...(["string", "number", "boolean"].includes(typeof shotManifest.shotsWithin) ? { shotsWithin: shotManifest.shotsWithin as string | number | boolean } : {}),
          },
          outputAssetId: video.id, createdAt: now, updatedAt: now, completedAt: now,
        }] : [],
        ...(video ? { selectedTakeId: takeId } : {}),
        ...(board ? { storyboardAssetId: board.id, firstFrameAssetId: board.id, firstFrameSource: "storyboardSheet" as const, firstFrameLocked: false } : {}),
        confirmed: true, revision: 0, createdAt: now, updatedAt: now,
      });
      if (video) {
        doc.timeline.push({ id: randomUUID(), kind: "video", shotId, takeId, assetId: video.id, start: timelineOffset, duration: normalizedDuration, track: "video", volume: 1, muted: false, transition: "cut", origin: "imported" });
        timelineOffset += normalizedDuration;
      }
    }
    const episodeSynopsis = String(episodeManifest.synopsis || "");
    const episodeScript = String(episodeManifest.script || "");
    doc.episodes.push({
      id: episodeId, number: Number(episodeManifest.episode) || doc.episodes.length + 1,
      title: String(episodeManifest.title || `第${doc.episodes.length + 1}集`), synopsis: episodeSynopsis, script: episodeScript, status: "completed",
      scenes: [{
        id: sceneId, episodeId, number: 1, title: sceneTitle || "创作包场次", description: episodeSynopsis, characterIds: [...new Set(shots.flatMap(shot => shot.characterIds))],
        propIds: [...new Set(shots.flatMap(shot => shot.propIds))], ...(locationIds[0] ? { locationId: locationIds[0] } : {}),
        status: "completed", shots, confirmed: true, revision: 0, createdAt: now, updatedAt: now,
      }],
      confirmed: true, revision: 0, createdAt: now, updatedAt: now,
    });
  }
  doc.episodes.sort((left, right) => left.number - right.number);
  doc.sources.push({ id: randomUUID(), kind: "solodramaPack", inputHash: "0".repeat(64), section: "pack:import", createdAt: now });
  const existing = await lstat((await resolveWorkspacePath(cwd, productionPath, true)).path).catch(() => null);
  if (existing) throw Object.assign(new Error("导入工作区已存在制作数据，不能覆盖"), { status: 409 });
  return saveProduction(cwd, doc as ProductionDocument, 0, "pack:production:import");
}

// ACT: 旧提审包导入路径保持兼容；confirmed=true 仅表示导入内容确认，不参与正式 Approval/Delivery。
export async function syncPackProduction(cwd: string, expectedRevision: number, manifestRelativePath = "imported/solodrama/production-manifest.json") {
  const manifestPath = await resolveWorkspacePath(cwd, manifestRelativePath, true);
  const info = await lstat(manifestPath.path).catch(() => null);
  if (!info?.isFile() || info.isSymbolicLink()) return undefined;
  const manifest = JSON.parse((await readFile(manifestPath.path, "utf8")).replace(/^\uFEFF/, "")) as PackManifest;
  if (manifest.spec !== "solodrama-production-import/1") return undefined;
  const now = Date.now();
  return mutateProduction(cwd, expectedRevision, "pack:production:sync", document => {
    for (const item of manifest.assets ?? []) {
      const packId = String(item.id || "").trim().toUpperCase();
      if (!packId) continue;
      const kind = String(item.kind || "prop");
      const collection = kind === "character" ? document.characters : kind === "scene" ? document.locations : document.props;
      const entity = collection.find(entry => {
        const ids = [entry.masterImageAssetId, ...entry.referenceImages.map(reference => reference.assetId), ...(entry.variants ?? []).map(variant => variant.assetId)]
          .flatMap(id => id ? [document.assets.find(asset => asset.id === id)?.metadata?.packAssetId] : []);
        return ids.some(id => String(id || "").toUpperCase() === packId);
      }) ?? collection.find(entry => entry.name === String(item.name || ""));
      if (!entity) continue;
      const anchors = Array.isArray(item.anchors) ? item.anchors.map(value => String(value)).filter(Boolean) : [];
      entity.description = [String(item.role || ""), ...anchors].filter(Boolean).join("\n");
      if (kind === "character") {
        const character = entity as ProductionCharacter;
        character.appearance = anchors.join("，");
        character.visualDescription = anchors.join("，");
      }
      const variants = entity.variants ?? (entity.variants = []);
      for (const [index, variant] of (item.variants ?? []).entries()) {
        const name = String(variant.label || variant.code || (index ? `变体${index + 1}` : "主卡"));
        let asset = variant.path ? document.assets.find(candidate => candidate.path === variant.path && candidate.type === "image") : undefined;
        if (!asset && variant.path) {
          asset = mediaAsset(variant.path, { packAssetId: packId, packKind: kind, packVariant: variant.code || "", variantPrompt: variant.prompt || "" }, now);
          if (asset) document.assets.push(asset);
        }
        const target = variants.find(candidate => candidate.name === name) ?? (() => {
          const created: ProductionVariant = { id: randomUUID(), name, prompt: "", confirmed: true, createdAt: now, updatedAt: now };
          variants.push(created);
          return created;
        })();
        target.prompt = String(variant.prompt || "");
        target.updatedAt = now;
        if (asset) {
          target.assetId = asset.id;
          if (!entity.referenceImages.some(reference => reference.assetId === asset.id)) entity.referenceImages.push({ id: randomUUID(), assetId: asset.id, kind: variant.kind || "reference", confirmed: true });
          entity.masterImageAssetId ??= asset.id;
        }
      }
      entity.updatedAt = now;
      entity.revision += 1;
    }
    const shots = document.episodes.flatMap(episode => episode.scenes).flatMap(scene => scene.shots);
    for (const episodeManifest of manifest.episodes ?? []) {
      const episode = document.episodes.find(candidate => candidate.number === Number(episodeManifest.episode));
      if (episode) {
        if (episodeManifest.synopsis !== undefined) episode.synopsis = String(episodeManifest.synopsis || "");
        if (episodeManifest.script !== undefined) episode.script = String(episodeManifest.script || "");
      }
      for (const shotManifest of episodeManifest.shots ?? []) {
        const shot = shots.find(candidate => candidate.title === String(shotManifest.id || ""));
        if (!shot) continue;
        shot.firstFramePrompt = String(shotManifest.boardPrompt || shot.firstFramePrompt || "");
        shot.videoPrompt = String(shotManifest.videoPrompt || shot.videoPrompt || "");
        shot.h3VideoPrompt = shot.videoPrompt;
        if (shotManifest.description !== undefined) shot.description = String(shotManifest.description || "");
        if (shotManifest.action !== undefined) shot.action = String(shotManifest.action || "");
        if (shotManifest.dialogue !== undefined) shot.dialogue = dialogueText(shotManifest.dialogue);
        if (shotManifest.shotSize !== undefined) shot.shotSize = String(shotManifest.shotSize || "中景");
        if (shotManifest.cameraAngle !== undefined) shot.cameraAngle = String(shotManifest.cameraAngle || "平视");
        if (shotManifest.cameraMovement !== undefined) shot.cameraMovement = String(shotManifest.cameraMovement || "");
        if (shotManifest.boardPath) {
          let board = document.assets.find(asset => asset.path === shotManifest.boardPath && asset.type === "image");
          if (!board) {
            board = mediaAsset(shotManifest.boardPath, { packShotId: shotManifest.id || "", role: "storyboard" }, now);
            if (board) document.assets.push(board);
          }
          if (board) {
            shot.storyboardAssetId = board.id;
            shot.firstFrameAssetId = board.id;
            shot.firstFrameSource = "storyboardSheet";
          }
        }
        shot.updatedAt = now;
        shot.revision += 1;
      }
    }
  });
}
