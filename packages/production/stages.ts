import type { ProductionDocument, ProductionEpisode, ProductionShot, ShotTake } from "./schema";
import { resolveGenerationExecutionStatus } from "./status";
import { shotPromptForMode } from "./videoModelCapabilities";

export type StageStatus = "not_started" | "in_progress" | "pending_review" | "approved" | "blocked" | "rejected";
export type StageIssue = { code: string; message: string; targetId?: string };
export type ProductionWorkflowStage = "script" | "assets:character" | "assets:prop" | "assets:location" | "storyboard" | "timeline";
export type StageSummary = {
  stage: ProductionWorkflowStage;
  status: StageStatus;
  completedCount: number;
  totalCount: number;
  blockers: StageIssue[];
  warnings: StageIssue[];
};
export type ProductionStageConfig = {
  expectedEpisodeCount?: number;
  requiredCharacterIds?: string[];
  requiredLocationIds?: string[];
  requiredPropIds?: string[];
  requiredShotIds?: string[];
  requireAudio?: boolean;
  requireSubtitle?: boolean;
};

type ShotContext = { episode: ProductionEpisode; scene: ProductionEpisode["scenes"][number]; shot: ProductionShot };
type AssetEntity = { id: string; name?: string; confirmed: boolean; masterImageAssetId?: string; referenceImages?: Array<{ assetId: string; confirmed?: boolean }> };

function unique(values: Array<string | undefined>) {
  return [...new Set(values.filter((value): value is string => Boolean(value)))];
}
function shotContexts(document: ProductionDocument): ShotContext[] {
  return document.episodes.flatMap(episode => episode.scenes.flatMap(scene => scene.shots.map(shot => ({ episode, scene, shot }))));
}
function compatiblePrompt(shot: ProductionShot) {
  return Boolean(shotPromptForMode(shot, "h3") || shotPromptForMode(shot, "happywan") || shotPromptForMode(shot, "general"));
}
function selectedTake(shot: ProductionShot): ShotTake | undefined {
  const byId = shot.selectedTakeId ? shot.takes.find(take => take.id === shot.selectedTakeId) : undefined;
  if (byId) return byId;
  // ACT: 旧项目仅在存在唯一 selected 标记时兼容读取，消除多选歧义后由 selectedTakeId 统一接管。
  const legacy = shot.takes.filter(take => take.selected);
  return legacy.length === 1 ? legacy[0] : undefined;
}

// ACT: H3 多镜头视频的 Take 只挂在组内一个锚点镜头上；按 videoGroupShotIds 回查，供预览阶段共享同一成片。
function videoGroupShotIdsForTake(shots: ProductionShot[], owner: ProductionShot, take: ShotTake) {
  const knownShotIds = new Set(shots.map(shot => shot.id));
  const explicit = (take.videoGroupShotIds ?? []).filter(shotId => knownShotIds.has(shotId));
  if (explicit.length) return explicit;
  const shotNumbers = Array.isArray(take.parameters?.shotNumbers)
    ? take.parameters.shotNumbers.filter((value): value is number => typeof value === "number" && Number.isFinite(value))
    : [];
  if (shotNumbers.length) {
    const numbers = new Set(shotNumbers);
    const legacyIds = shots.filter(shot => numbers.has(shot.number)).map(shot => shot.id);
    if (legacyIds.length) return legacyIds;
  }
  const groupKey = typeof take.parameters?.groupKey === "string" ? take.parameters.groupKey.trim() : "";
  const prompt = [take.prompt, shotPromptForMode(owner, "h3"), shotPromptForMode(owner, "happywan")]
    .map(value => value?.trim() ?? "")
    .find(Boolean) ?? "";
  const match = prompt.match(/(?:^|\n)(G\d+)｜对应镜(\d+)-(\d+)镜｜/);
  if (match && (!groupKey || groupKey.toUpperCase() === match[1]!.toUpperCase())) {
    const start = Number(match[2]);
    const end = Number(match[3]);
    const rangeIds = shots.filter(shot => shot.number >= start && shot.number <= end).map(shot => shot.id);
    if (rangeIds.length) return rangeIds;
  }
  return [owner.id];
}

export function buildVideoGroupTakeByShot(shots: ProductionShot[]) {
  const byShot = new Map<string, { take: ShotTake; selected: boolean }>();
  for (const owner of shots) {
    for (const take of owner.takes) {
      if (!take.outputAssetId) continue;
      const selected = take.selected || owner.selectedTakeId === take.id;
      for (const shotId of videoGroupShotIdsForTake(shots, owner, take)) {
        const current = byShot.get(shotId);
        if (!current || (selected && !current.selected)) byShot.set(shotId, { take, selected });
      }
    }
  }
  return new Map([...byShot].map(([shotId, entry]) => [shotId, entry.take]));
}
function validImage(document: ProductionDocument, entity: AssetEntity) {
  const assetId = entity.masterImageAssetId || entity.referenceImages?.find(item => item.confirmed)?.assetId || entity.referenceImages?.[0]?.assetId;
  return Boolean(assetId && document.assets.some(asset => asset.id === assetId && asset.type === "image"));
}
function rejectedForShots(contexts: ShotContext[], shotIds?: Set<string>) {
  return contexts.some(item => (!shotIds || shotIds.has(item.shot.id)) && (item.episode.status === "rejected" || item.scene.status === "rejected"));
}

function scriptStage(document: ProductionDocument, config: ProductionStageConfig): StageSummary {
  const expected = Math.max(0, Math.trunc(Number(config.expectedEpisodeCount) || 0));
  const requiredNumbers = unique([
    ...Array.from({ length: expected }, (_, index) => String(index + 1)),
    ...document.episodes.map(episode => String(episode.number)),
  ]).map(Number).sort((left, right) => left - right);
  const totalCount = requiredNumbers.length;
  if (!totalCount) return { stage: "script", status: "not_started", completedCount: 0, totalCount: 0, blockers: [], warnings: [] };
  const byNumber = new Map(document.episodes.map(episode => [episode.number, episode]));
  const blockers: StageIssue[] = [];
  const warnings: StageIssue[] = [];
  let completedCount = 0;
  let confirmedCount = 0;
  let rejected = false;
  for (const number of requiredNumbers) {
    const episode = byNumber.get(number);
    if (!episode) {
      warnings.push({ code: "episode_missing", message: `第${number}集尚未建立` });
      continue;
    }
    if (episode.status === "rejected") rejected = true;
    const hasScript = Boolean(episode.script.trim());
    if (hasScript) completedCount += 1;
    else warnings.push({ code: "script_missing", message: `第${number}集缺少剧本正文`, targetId: episode.id });
    if (episode.confirmed) {
      confirmedCount += 1;
      if (!hasScript) blockers.push({ code: "confirmed_without_script", message: `第${number}集已确认但没有剧本正文`, targetId: episode.id });
    } else if (hasScript) {
      warnings.push({ code: "script_pending_review", message: `第${number}集剧本待确认`, targetId: episode.id });
    }
  }
  const allScripts = completedCount === totalCount;
  let status: StageStatus;
  if (rejected) status = "rejected";
  else if (blockers.length) status = "blocked";
  else if (!completedCount) status = "not_started";
  else if (allScripts && confirmedCount === totalCount) status = "approved";
  else if (allScripts && confirmedCount === 0) status = "pending_review";
  else status = "in_progress";
  return { stage: "script", status, completedCount, totalCount, blockers, warnings };
}

function assetStage(document: ProductionDocument, stage: "assets:character" | "assets:prop" | "assets:location", config: ProductionStageConfig): StageSummary {
  const contexts = shotContexts(document);
  const kind = stage === "assets:character" ? "character" : stage === "assets:prop" ? "prop" : "location";
  const collection: AssetEntity[] = kind === "character" ? document.characters : kind === "prop" ? document.props : document.locations;
  const referenced = kind === "character"
    ? contexts.flatMap(item => [...item.scene.characterIds, ...item.shot.characterIds])
    : kind === "prop"
      ? contexts.flatMap(item => [...item.scene.propIds, ...item.shot.propIds])
      : contexts.map(item => item.scene.locationId).filter((id): id is string => Boolean(id));
  const configured = kind === "character" ? config.requiredCharacterIds : kind === "prop" ? config.requiredPropIds : config.requiredLocationIds;
  const requiredIds = unique(configured !== undefined ? configured : [...collection.map(item => item.id), ...referenced]);
  const totalCount = requiredIds.length;
  const label = kind === "character" ? "角色" : kind === "prop" ? "道具" : "场景";
  if (!totalCount) return { stage, status: "not_started", completedCount: 0, totalCount: 0, blockers: [], warnings: [] };
  const blockers: StageIssue[] = [];
  const warnings: StageIssue[] = [];
  let completedCount = 0;
  let pendingCount = 0;
  for (const id of requiredIds) {
    const entity = collection.find(item => item.id === id);
    if (!entity) {
      blockers.push({ code: `${kind}_missing`, message: `${label}不存在`, targetId: id });
      continue;
    }
    const imageReady = validImage(document, entity);
    if (!imageReady) blockers.push({ code: `${kind}_reference_missing`, message: `${entity.name || label}缺少有效参考图`, targetId: id });
    if (entity.confirmed) completedCount += imageReady ? 1 : 0;
    else {
      pendingCount += 1;
      warnings.push({ code: `${kind}_pending_review`, message: `${entity.name || label}待确认`, targetId: id });
    }
  }
  let status: StageStatus;
  if (blockers.length) status = "blocked";
  else if (completedCount === totalCount) status = "approved";
  else if (completedCount > 0) status = "in_progress";
  else if (pendingCount > 0) status = "pending_review";
  else status = "not_started";
  return { stage, status, completedCount, totalCount, blockers, warnings };
}

function storyboardStage(document: ProductionDocument, config: ProductionStageConfig): StageSummary {
  const contexts = shotContexts(document);
  const contextById = new Map(contexts.map(item => [item.shot.id, item]));
  const configured = config.requiredShotIds;
  const requiredIds = unique(configured !== undefined ? configured : contexts.map(item => item.shot.id));
  const totalCount = requiredIds.length;
  if (!totalCount) return { stage: "storyboard", status: "not_started", completedCount: 0, totalCount: 0, blockers: [], warnings: [] };
  const blockers: StageIssue[] = [];
  const warnings: StageIssue[] = [];
  const rejected = rejectedForShots(contexts, new Set(requiredIds));
  let readyCount = 0;
  let confirmedCount = 0;
  for (const id of requiredIds) {
    const context = contextById.get(id);
    if (!context) {
      blockers.push({ code: "shot_missing", message: "镜头不存在", targetId: id });
      continue;
    }
    const { shot, scene } = context;
    const promptReady = compatiblePrompt(shot);
    const contentReady = Boolean(shot.description.trim() || shot.action.trim() || promptReady);
    if (!promptReady) warnings.push({ code: "shot_prompt_missing", message: `镜头${shot.number}缺少提示词`, targetId: shot.id });
    if (!contentReady) blockers.push({ code: "shot_content_missing", message: `镜头${shot.number}缺少内容描述`, targetId: shot.id });
    for (const characterId of shot.characterIds) if (!document.characters.some(item => item.id === characterId)) blockers.push({ code: "shot_character_missing", message: `镜头${shot.number}引用的角色不存在`, targetId: characterId });
    for (const propId of shot.propIds) if (!document.props.some(item => item.id === propId)) blockers.push({ code: "shot_prop_missing", message: `镜头${shot.number}引用的道具不存在`, targetId: propId });
    if (scene.locationId && !document.locations.some(item => item.id === scene.locationId)) blockers.push({ code: "shot_location_missing", message: `镜头${shot.number}引用的场景不存在`, targetId: scene.locationId });
    for (const [field, assetId] of [["storyboardAssetId", shot.storyboardAssetId], ["firstFrameAssetId", shot.firstFrameAssetId], ["shotImageAssetId", shot.shotImageAssetId]] as const) {
      if (assetId && !document.assets.some(asset => asset.id === assetId)) blockers.push({ code: `shot_${field}_missing`, message: `镜头${shot.number}的${field}素材不存在`, targetId: assetId });
    }
    if (shot.confirmed) confirmedCount += 1;
    else warnings.push({ code: "shot_pending_review", message: `镜头${shot.number}待确认`, targetId: shot.id });
    if (promptReady && contentReady) readyCount += 1;
  }
  let status: StageStatus;
  if (rejected) status = "rejected";
  else if (blockers.length) status = "blocked";
  else if (!readyCount) status = "in_progress";
  else if (readyCount === totalCount && confirmedCount === totalCount) status = "approved";
  else if (readyCount === totalCount && confirmedCount === 0) status = "pending_review";
  else status = "in_progress";
  return { stage: "storyboard", status, completedCount: readyCount, totalCount, blockers, warnings };
}

function timelineStage(document: ProductionDocument, config: ProductionStageConfig): StageSummary {
  const contexts = shotContexts(document);
  const shotById = new Map(contexts.map(item => [item.shot.id, item]));
  const assetById = new Map(document.assets.map(asset => [asset.id, asset]));
  const takeIds = new Set(contexts.flatMap(item => item.shot.takes.map(take => take.id)));
  const requiredIds = unique(config.requiredShotIds !== undefined ? config.requiredShotIds : contexts.map(item => item.shot.id));
  const totalCount = requiredIds.length;
  if (!totalCount) return { stage: "timeline", status: "not_started", completedCount: 0, totalCount: 0, blockers: [], warnings: [] };
  const blockers: StageIssue[] = [];
  const warnings: StageIssue[] = [];
  const rejected = rejectedForShots(contexts, new Set(requiredIds));
  for (const item of document.timeline) {
    if (item.assetId && !assetById.has(item.assetId)) blockers.push({ code: "timeline_asset_missing", message: "时间轴引用的素材不存在", targetId: item.assetId });
    if (item.shotId && !shotById.has(item.shotId)) blockers.push({ code: "timeline_shot_missing", message: "时间轴引用的镜头不存在", targetId: item.shotId });
    if (item.takeId && !takeIds.has(item.takeId)) blockers.push({ code: "timeline_take_missing", message: "时间轴引用的 Take 不存在", targetId: item.takeId });
    if (item.kind === "video" || item.kind === "remotion") {
      if (!item.assetId) blockers.push({ code: "timeline_video_asset_missing", message: "视频时间轴片段缺少素材", targetId: item.id });
      else if (assetById.get(item.assetId)?.type !== "video") blockers.push({ code: "timeline_video_type_invalid", message: "视频时间轴片段引用的不是视频素材", targetId: item.id });
    }
    if (["audio", "music", "sfx"].includes(item.kind) && item.assetId && assetById.get(item.assetId)?.type !== "audio") blockers.push({ code: "timeline_audio_type_invalid", message: "音频时间轴片段引用的不是音频素材", targetId: item.id });
  }
  if (config.requireAudio && !document.timeline.some(item => ["audio", "music", "sfx"].includes(item.kind) && item.assetId && assetById.get(item.assetId)?.type === "audio")) blockers.push({ code: "audio_track_missing", message: "时间轴缺少必需音频" });
  if (config.requireSubtitle && !document.timeline.some(item => item.kind === "subtitle" && Boolean(item.text?.trim()))) blockers.push({ code: "subtitle_track_missing", message: "时间轴缺少必需字幕" });
  let coveredCount = 0;
  for (const id of requiredIds) {
    const context = shotById.get(id);
    if (!context) {
      blockers.push({ code: "timeline_required_shot_missing", message: "必需镜头不存在", targetId: id });
      continue;
    }
    const shot = context.shot;
    const take = selectedTake(shot);
    if (!take) {
      warnings.push({ code: "shot_take_not_selected", message: `镜头${shot.number}尚未选择正式 Take`, targetId: shot.id });
      continue;
    }
    const takeReady = resolveGenerationExecutionStatus(take) === "completed";
    const output = take.outputAssetId ? assetById.get(take.outputAssetId) : undefined;
    if (!takeReady) warnings.push({ code: "shot_take_not_ready", message: `镜头${shot.number}的正式 Take 尚未完成`, targetId: take.id });
    if (!output || output.type !== "video") warnings.push({ code: "shot_output_missing", message: `镜头${shot.number}缺少有效视频输出`, targetId: take.id });
    const hasTimelineVideo = document.timeline.some(item => (item.kind === "video" || item.kind === "remotion") && item.shotId === shot.id && Boolean(item.assetId) && assetById.get(item.assetId!)?.type === "video");
    if (!hasTimelineVideo) warnings.push({ code: "shot_timeline_missing", message: `镜头${shot.number}尚未编排到视频轨`, targetId: shot.id });
    if (takeReady && output?.type === "video" && hasTimelineVideo) coveredCount += 1;
  }
  let status: StageStatus;
  if (rejected) status = "rejected";
  else if (blockers.length) status = "blocked";
  else if (coveredCount === totalCount) status = "approved";
  else if (coveredCount > 0 || document.timeline.length > 0 || contexts.some(item => Boolean(selectedTake(item.shot)))) status = "in_progress";
  else status = "not_started";
  return { stage: "timeline", status, completedCount: coveredCount, totalCount, blockers, warnings };
}

export function summarizeProductionStages(document: ProductionDocument, config: ProductionStageConfig = {}): StageSummary[] {
  return [
    scriptStage(document, config),
    assetStage(document, "assets:character", config),
    assetStage(document, "assets:prop", config),
    assetStage(document, "assets:location", config),
    storyboardStage(document, config),
    timelineStage(document, config),
  ];
}
