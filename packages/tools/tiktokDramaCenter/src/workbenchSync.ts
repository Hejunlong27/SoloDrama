import type { ProductionAsset, ProductionDocument, ScriptUnderstanding } from "@solodrama/production";
import { canonicalMediaProviderId } from "@solodrama/tools-scaffold/mediaCompat";
import type { ToolContext } from "@solodrama/tools-scaffold/runtime";
import type { DramaProgress } from "./production";
import type { BatchConfig, DramaJob, DramaPlan } from "./types";
import { ensureStudioProjectMetadata } from "./workbenchCapture";

type DramaShot = DramaPlan["episodes"][number]["shots"][number];

function pathJoin(...parts: string[]) {
  return parts.filter(Boolean).map(part => part.replaceAll("\\", "/").replace(/^\/+|\/+$/g, "")).join("/");
}

function cameraFields(shot: DramaShot) {
  const camera = shot.camera.trim();
  const shotSize = shot.shotSize?.trim() || (
    /extreme close|macro|大特写/i.test(camera) ? "大特写"
      : /extreme wide|大远景/i.test(camera) ? "大远景"
        : /wide|establishing|远景/i.test(camera) ? "远景"
          : /full shot|full.body|全景|全身/i.test(camera) ? "全景"
            : /medium close|中近景/i.test(camera) ? "中近景"
              : /close|近景/i.test(camera) ? "近景"
                : /medium|中景/i.test(camera) ? "中景"
                  : "中景"
  );
  const angleMatch = camera.match(/平视|俯拍|俯视|仰拍|仰视|过肩|侧拍|侧面|正面|背面|POV|主观视角|斜侧/i);
  const cameraAngle = shot.cameraAngle?.trim() || angleMatch?.[0] || "平视";
  const movementMatch = camera.match(/(?:缓慢|快速|急速|slow|fast|quick)?\s*(?:推近|推进|拉远|后退|摇|移|跟拍|升降|环绕|手持|固定|push.?in|pull.?out|dolly|pan|tilt|track|orbit|handheld|static|locked)/i);
  const cameraMovement = shot.cameraMovement?.trim() || movementMatch?.[0]?.trim() || (camera.slice(0, 80) || "固定");
  return { shotSize, cameraAngle, cameraMovement };
}

function sceneNumberFor(episode: DramaPlan["episodes"][number], shot: DramaShot) {
  const ordered = [...episode.shots].sort((left, right) => left.number - right.number);
  let sceneNumber = 1;
  let location = ordered[0]?.locationKey;
  for (const item of ordered) {
    if (item.locationKey !== location) { sceneNumber += 1; location = item.locationKey; }
    if (item.number === shot.number) return sceneNumber;
  }
  return 1;
}

function understandingFor(plan: DramaPlan, config: BatchConfig): ScriptUnderstanding {
  return {
    synopsis: plan.synopsis,
    world: [plan.logline, plan.stylePrompt].filter(Boolean).join("\n"),
    characters: plan.characters.map(character => ({
      name: character.name,
      description: [character.role, character.basePrompt].filter(Boolean).join("\n"),
      appearance: character.basePrompt,
      personality: "",
      age: "",
      voice: "",
      relationships: [],
    })),
    locations: plan.locations.map(location => ({
      name: location.name,
      description: location.prompt,
      spatialStructure: location.prompt,
      lighting: "",
      colorPalette: "",
      timeOfDay: "",
      atmosphere: "",
    })),
    props: plan.props.map(prop => ({ name: prop.name, description: prop.prompt })),
    episodes: plan.episodes.map(episode => {
      const ordered = [...episode.shots].sort((left, right) => left.number - right.number);
      const scenes: ScriptUnderstanding["episodes"][number]["scenes"] = [];
      for (const shot of ordered) {
        const number = sceneNumberFor(episode, shot);
        let scene = scenes.find(item => item.number === number);
        if (!scene) {
          const location = plan.locations.find(item => item.key === shot.locationKey);
          scene = { number, title: location?.name || `场 ${number}`, description: location?.prompt || "", locationName: location?.name || "", characterNames: [], shots: [] };
          scenes.push(scene);
        }
        for (const key of shot.characterKeys) {
          const name = plan.characters.find(item => item.key === key)?.name;
          if (name && !scene.characterNames.includes(name)) scene.characterNames.push(name);
        }
        const camera = cameraFields(shot);
        scene.shots.push({
          number: shot.number,
          duration: shot.duration,
          shotSize: camera.shotSize,
          cameraAngle: camera.cameraAngle,
          cameraMovement: camera.cameraMovement,
          description: shot.prompt,
          action: shot.action,
          positions: "",
          expressions: "",
          dialogue: shot.dialogue,
          ambientSound: "自然同期声",
          characterNames: shot.characterKeys.flatMap(key => plan.characters.find(item => item.key === key)?.name ?? []),
          propNames: shot.propKeys.flatMap(key => plan.props.find(item => item.key === key)?.name ?? []),
          firstFramePrompt: [plan.stylePrompt, shot.prompt, shot.camera].filter(Boolean).join("\n"),
          lastFramePrompt: "",
          videoPrompt: shot.videoPrompt?.trim() || [plan.stylePrompt, shot.prompt, shot.camera, shot.action, shot.dialogue].filter(Boolean).join("\n"),
        });
      }
      return { number: episode.number, title: episode.title, synopsis: episode.synopsis, script: episode.script, scenes };
    }),
    timeline: plan.episodes.map(episode => ({ title: `第 ${episode.number} 集 ${episode.title}`, description: episode.synopsis, episodeNumber: episode.number })),
    continuityWarnings: [],
  };
}
function mimeForPath(path: string) {
  if (/\.(?:mp4|mov|webm|mkv)$/i.test(path)) return "video/mp4";
  if (/\.(?:mp3|wav|m4a|ogg)$/i.test(path)) return "audio/mpeg";
  return "image/png";
}

function assetType(path: string): ProductionAsset["type"] {
  if (/\.(?:mp4|mov|webm|mkv)$/i.test(path)) return "video";
  if (/\.(?:mp3|wav|m4a|ogg)$/i.test(path)) return "audio";
  return "image";
}

function ensureAsset(document: ProductionDocument, path: string, name: string, sourceTaskId?: string) {
  const normalized = path.replaceAll("\\", "/");
  const existing = document.assets.find(item => item.path.replaceAll("\\", "/") === normalized);
  if (existing) return existing;
  const type = assetType(normalized);
  const asset: ProductionAsset = {
    id: crypto.randomUUID(), type, path: normalized, mimeType: mimeForPath(normalized), name,
    ...(sourceTaskId ? { sourceTaskId } : {}), version: 1, confirmed: false, createdAt: Date.now(),
  };
  document.assets.push(asset);
  return asset;
}

function attachReference(entity: { referenceImages: { id: string; assetId: string; kind: string; confirmed: boolean }[]; revision: number; updatedAt: number }, assetId: string, kind: string) {
  if (entity.referenceImages.some(item => item.assetId === assetId)) return;
  entity.referenceImages.push({ id: crypto.randomUUID(), assetId, kind, confirmed: false });
  entity.revision += 1;
  entity.updatedAt = Date.now();
}

async function groupPromptMap(context: ToolContext, job: DramaJob, episodeNumber: number) {
  const directory = pathJoin(job.directory, `06-提示词/视频/Episode${String(episodeNumber).padStart(2, "0")}`);
  const entries = await context.files.readdir(await context.resolvePath(directory, true), true).catch(() => []);
  const prompts = new Map<number, { text: string; group: string }>();
  for (const name of entries) {
    if (!name.toLowerCase().endsWith(".txt")) continue;
    const group = name.match(/Group0*(\d+)To0*(\d+)/i);
    const single = name.match(/Shot0*(\d+)/i);
    const start = group ? Number(group[1]) : single ? Number(single[1]) : 0;
    const end = group ? Number(group[2]) : start;
    if (!start || !end) continue;
    const text = (await context.files.readFile(await context.resolvePath(pathJoin(directory, name), true), true, { maxBytes: 200000 })).toString("utf8");
    for (let number = start; number <= end; number += 1) prompts.set(number, { text, group: name });
  }
  return prompts;
}

function parseGroupKey(key: string) {
  const match = key.match(/^(\d+)-(\d+)$/);
  if (match) return Array.from({ length: Number(match[2]) - Number(match[1]) + 1 }, (_, index) => Number(match[1]) + index);
  const number = Number(key);
  return Number.isInteger(number) && number > 0 ? [number] : [];
}

function findDocumentShot(document: ProductionDocument, episodeNumber: number, shotNumber: number) {
  return document.episodes.find(item => item.number === episodeNumber)?.scenes.flatMap(item => item.shots).find(item => item.number === shotNumber);
}
export async function syncDramaToWorkbench(context: ToolContext, job: DramaJob, plan: DramaPlan, config: BatchConfig, progress: DramaProgress, options: { syncCanvas?: boolean } = {}) {
  if (!context.production) throw new Error("当前宿主未连接工作台 Production 上下文");
  const current = await context.production.get();
  const promptMaps = new Map<number, Map<number, { text: string; group: string }>>();
  for (const episode of plan.episodes) promptMaps.set(episode.number, await groupPromptMap(context, job, episode.number));
  const applied = await context.production.applyUnderstanding(current.revision, understandingFor(plan, config), {
    kind: config.creativeSkill === "longDramaWorkflow" ? "shortDramaPipeline" : "tiktokDramaCenter", input: JSON.stringify(plan), section: "all",
  }, { force: false, sections: ["synopsis", "world", "characters", "locations", "props", "episodes", "timeline"] });
  let document = await context.production.mutate(applied.revision, "sync:tiktokDramaWorkbench", latest => {
    const now = Date.now();
    latest.name = plan.title;
    latest.description = plan.logline;
    latest.storyIdea = plan.logline;
    latest.synopsis = plan.synopsis;
    latest.world = [plan.logline, plan.stylePrompt].filter(Boolean).join("\n");
    latest.output = { ...latest.output, aspectRatio: "9:16", width: config.width, height: config.height, fps: config.fps, format: "mp4" };
    const characterByName = new Map(latest.characters.map(item => [item.name.toLowerCase(), item]));
    for (const character of plan.characters) {
      const target = characterByName.get(character.name.toLowerCase());
      if (!target) continue;
      target.description = [character.role, character.basePrompt].filter(Boolean).join("\n");
      target.appearance = character.basePrompt;
      target.visualDescription = character.basePrompt;
      target.updatedAt = now;
      target.revision += 1;
      const entry = progress.characters[character.key];
      if (entry?.sheetPath) attachReference(target, ensureAsset(latest, entry.sheetPath, `${character.name} 四视图`).id, "sheet");
    }
    const locationByName = new Map(latest.locations.map(item => [item.name.toLowerCase(), item]));
    for (const location of plan.locations) {
      const target = locationByName.get(location.name.toLowerCase());
      if (!target) continue;
      target.description = location.prompt;
      target.spatialStructure = location.prompt;
      target.updatedAt = now;
      target.revision += 1;
      const path = progress.locations[location.key];
      if (path) attachReference(target, ensureAsset(latest, path, location.name).id, "scene");
    }
    const propByName = new Map(latest.props.map(item => [item.name.toLowerCase(), item]));
    for (const prop of plan.props) {
      const target = propByName.get(prop.name.toLowerCase());
      if (!target) continue;
      target.description = prop.prompt;
      target.updatedAt = now;
      target.revision += 1;
      const path = progress.props[prop.key];
      if (path) attachReference(target, ensureAsset(latest, path, prop.name).id, "prop");
    }
    const characterIdByKey = new Map(plan.characters.map(item => [item.key, latest.characters.find(character => character.name.toLowerCase() === item.name.toLowerCase())?.id]));
    const propIdByKey = new Map(plan.props.map(item => [item.key, latest.props.find(prop => prop.name.toLowerCase() === item.name.toLowerCase())?.id]));
    for (const episode of plan.episodes) {
      const targetEpisode = latest.episodes.find(item => item.number === episode.number);
      if (!targetEpisode) continue;
      const prompts = promptMaps.get(episode.number);
      for (const shot of episode.shots) {
        const target = findDocumentShot(latest, episode.number, shot.number);
        if (!target) continue;
        const prompt = prompts?.get(shot.number);
        const camera = cameraFields(shot);
        target.description = shot.prompt;
        target.action = shot.action;
        target.dialogue = shot.dialogue;
        target.cameraAngle = camera.cameraAngle;
        target.cameraMovement = camera.cameraMovement;
        target.shotSize = camera.shotSize;
        const authoredPrompt = shot.videoPrompt?.trim();
        target.videoPrompt = prompt?.text || authoredPrompt || [plan.stylePrompt, shot.prompt, shot.camera, shot.action, shot.dialogue].filter(Boolean).join("\n");
        target.h3VideoPrompt = prompt?.text || authoredPrompt || target.videoPrompt;
        target.characterIds = shot.characterKeys.flatMap(key => characterIdByKey.get(key) ?? []);
        target.propIds = shot.propKeys.flatMap(key => propIdByKey.get(key) ?? []);
        target.updatedAt = now;
        target.revision += 1;
      }
      const episodeProgress = progress.episodes[String(episode.number)];
      for (const [groupKey, videoPath] of Object.entries(episodeProgress?.videos ?? {})) {
        const shotNumbers = parseGroupKey(groupKey);
        const firstShot = findDocumentShot(latest, episode.number, shotNumbers[0] ?? 0);
        if (!firstShot) continue;
        const groupShotIds = shotNumbers
          .map(number => findDocumentShot(latest, episode.number, number)?.id)
          .filter((id): id is string => Boolean(id));
        const asset = ensureAsset(latest, videoPath, `第 ${episode.number} 集镜头 ${groupKey}`);
        const promptInfo = promptMaps.get(episode.number)?.get(firstShot.number);
        let take = firstShot.takes.find(item => item.outputAssetId === asset.id && item.parameters?.groupKey === groupKey);
        if (!take) {
          take = {
            id: crypto.randomUUID(), shotId: firstShot.id, number: Math.max(0, ...firstShot.takes.map(item => item.number)) + 1,
            status: "completed" as const, selected: true,
            providerId: canonicalMediaProviderId(config.videoModel.split("::")[0] || ""), modelId: config.videoModel.split("::")[1] || config.videoModel,
            prompt: promptInfo?.text || firstShot.h3VideoPrompt || firstShot.videoPrompt, negativePrompt: "", referenceAssetIds: [],
            videoGroupShotIds: groupShotIds,
            parameters: { groupKey, shotNumbers, groupedVideo: true, ...(promptInfo?.group ? { groupPromptFile: promptInfo.group } : {}) },
            outputAssetId: asset.id, createdAt: now, updatedAt: now, completedAt: now,
          };
          firstShot.takes.push(take);
        }
        if (groupShotIds.length && take.videoGroupShotIds?.join("|") !== groupShotIds.join("|")) {
          take.videoGroupShotIds = groupShotIds;
          take.updatedAt = now;
        }
        for (const item of firstShot.takes) item.selected = item.id === take.id;
        firstShot.selectedTakeId = take.id;
        firstShot.updatedAt = now;
        firstShot.revision += 1;
      }
      const status = episodeProgress?.finalPath ? "completed" as const : Object.keys(episodeProgress?.videos ?? {}).length ? "generating" as const : "draft" as const;
      targetEpisode.status = status;
      targetEpisode.updatedAt = now;
      targetEpisode.revision += 1;
      for (const scene of targetEpisode.scenes) {
        scene.status = status;
        scene.updatedAt = now;
        scene.revision += 1;
      }
    }
  });
  const warnings: string[] = [];
  let bound = 0;
  const preview = await context.production.listCanvasSources();
  for (const source of preview.sources) {
    if (source.binding || source.kind !== "image") continue;
    const label = source.label.toLowerCase();
    let targetType: "character" | "location" | "prop" | undefined;
    let targetId: string | undefined;
    if (/角色|人物/.test(source.label)) {
      const character = plan.characters.find(item => label.includes(item.name.toLowerCase()) || label.includes(item.key.toLowerCase()));
      if (character) {
        targetType = "character";
        targetId = document.characters.find(item => item.name.toLowerCase() === character.name.toLowerCase())?.id;
      }
    } else if (/场景|地点|环境/.test(source.label)) {
      const location = plan.locations.find(item => label.includes(item.name.toLowerCase()) || label.includes(item.key.toLowerCase()));
      if (location) {
        targetType = "location";
        targetId = document.locations.find(item => item.name.toLowerCase() === location.name.toLowerCase())?.id;
      }
    } else if (/道具|物件/.test(source.label)) {
      const prop = plan.props.find(item => label.includes(item.name.toLowerCase()) || label.includes(item.key.toLowerCase()));
      if (prop) {
        targetType = "prop";
        targetId = document.props.find(item => item.name.toLowerCase() === prop.name.toLowerCase())?.id;
      }
    }
    if (!targetType || !targetId) continue;
    try {
      const imported = await context.production.importCanvasSource(document.revision, source.id, { targetType, targetId });
      document = imported.document;
      bound += 1;
    } catch (error) {
      warnings.push(`${source.label}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  await ensureStudioProjectMetadata(context, plan, config).catch(() => undefined);
  return {
    revision: document.revision,
    characters: document.characters.length,
    locations: document.locations.length,
    props: document.props.length,
    episodes: document.episodes.length,
    shots: document.episodes.flatMap(episode => episode.scenes).flatMap(scene => scene.shots).length,
    assets: document.assets.length,
    canvasSources: preview.sources.length,
    canvasBound: preview.boundCount + bound,
    warnings,
  };
}
