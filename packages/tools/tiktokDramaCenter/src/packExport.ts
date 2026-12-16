import { dirname, extname } from "node:path";
import { writeAtomic } from "@solodrama/file";
import type { ToolContext } from "@solodrama/tools-scaffold/runtime";
import type { BatchConfig, DramaPlan } from "./types";
import type { DramaProgress } from "./production";

type PackAssetVariant = { code: string; label: string; kind: string; prompt: string; aspect: string; sourcePath?: string };
type PackAssetItem = { id: string; kind: "character" | "scene" | "prop"; name: string; role: string; anchors: string[]; variants: PackAssetVariant[] };
type PackMissing = { kind: string; key: string; note: string };

function pathJoin(...parts: string[]) { return parts.filter(Boolean).map(part => part.replaceAll("\\", "/").replace(/^\/+|\/+$/g, "")).join("/"); }
function pad(value: number, size = 2) { return String(value).padStart(size, "0"); }
function safePart(value: string) { return value.replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 48).toUpperCase() || "ITEM"; }
function safeFileName(value: string) { return value.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").replace(/[. ]+$/g, "").trim().slice(0, 100) || "file"; }
function extensionOf(path: string, fallback = ".png") { const extension = extname(path).toLowerCase(); return extension && extension.length <= 6 ? extension : fallback; }

async function writeText(context: ToolContext, path: string, content: string) {
  const absolute = await context.resolvePath(path);
  await context.files.mkdir(dirname(absolute), true);
  await writeAtomic(absolute, content);
}
async function writeJson(context: ToolContext, path: string, value: unknown) {
  await writeText(context, path, `${JSON.stringify(value, null, 2)}\n`);
}
async function copyIntoPack(context: ToolContext, sourcePath: string, targetPath: string) {
  const source = await context.resolvePath(sourcePath, true);
  const target = await context.resolvePath(targetPath);
  await context.files.mkdir(dirname(target), true);
  await context.files.remove(target).catch(() => {});
  await context.files.copyFile(source, target);
}
async function fileExists(context: ToolContext, path: string) {
  const absolute = await context.resolvePath(path, true).catch(() => undefined);
  if (!absolute) return false;
  return context.files.access(absolute, true).then(() => true).catch(() => false);
}

async function stageAssets(context: ToolContext, root: string, plan: DramaPlan, progress: DramaProgress) {
  const missing: PackMissing[] = [];
  const characters: PackAssetItem[] = [];
  const scenes: PackAssetItem[] = [];
  const props: PackAssetItem[] = [];
  const characterIds = new Map<string, string>();
  const sceneIds = new Map<string, string>();
  const propIds = new Map<string, string>();

  for (const [index, character] of plan.characters.entries()) {
    const id = `CHAR_${safePart(character.key)}_${pad(index + 1)}`;
    characterIds.set(character.key, id);
    const sourcePath = progress.characters[character.key]?.sheetPath;
    const variant: PackAssetVariant = { code: "sheet", label: "标准四视图", kind: "reference", prompt: character.basePrompt, aspect: "3:2" };
    if (sourcePath && await fileExists(context, sourcePath)) {
      const target = pathJoin(root, "assets", "characters", `${id}_sheet${extensionOf(sourcePath)}`);
      await copyIntoPack(context, sourcePath, target);
      variant.sourcePath = target;
    } else {
      missing.push({ kind: "character-image", key: character.key, note: "角色四视图不存在" });
    }
    characters.push({ id, kind: "character", name: character.name, role: character.role ?? "", anchors: [character.basePrompt].filter(Boolean), variants: [variant] });
  }

  for (const [index, location] of plan.locations.entries()) {
    const id = `SCENE_${safePart(location.key)}_${pad(index + 1)}`;
    sceneIds.set(location.key, id);
    const sourcePath = progress.locations[location.key];
    const variant: PackAssetVariant = { code: "main", label: "场景设定图", kind: "reference", prompt: location.prompt, aspect: "16:9" };
    if (sourcePath && await fileExists(context, sourcePath)) {
      const target = pathJoin(root, "assets", "scenes", `${id}_main${extensionOf(sourcePath)}`);
      await copyIntoPack(context, sourcePath, target);
      variant.sourcePath = target;
    } else {
      missing.push({ kind: "scene-image", key: location.key, note: "场景设定图不存在" });
    }
    scenes.push({ id, kind: "scene", name: location.name, role: "", anchors: [location.prompt].filter(Boolean), variants: [variant] });
  }

  for (const [index, prop] of plan.props.entries()) {
    const id = `PROP_${safePart(prop.key)}_${pad(index + 1)}`;
    propIds.set(prop.key, id);
    const sourcePath = progress.props[prop.key];
    const variant: PackAssetVariant = { code: "main", label: "道具设定图", kind: "reference", prompt: prop.prompt, aspect: "1:1" };
    if (sourcePath && await fileExists(context, sourcePath)) {
      const target = pathJoin(root, "assets", "props", `${id}_main${extensionOf(sourcePath)}`);
      await copyIntoPack(context, sourcePath, target);
      variant.sourcePath = target;
    } else {
      missing.push({ kind: "prop-image", key: prop.key, note: "道具设定图不存在" });
    }
    props.push({ id, kind: "prop", name: prop.name, role: "", anchors: [prop.prompt].filter(Boolean), variants: [variant] });
  }

  const toDoc = (items: PackAssetItem[]) => ({
    version: 1,
    items: items.map(item => ({
      id: item.id, kind: item.kind, name: item.name, role: item.role, anchors: item.anchors,
      variants: item.variants.map(({ sourcePath: _sourcePath, ...variant }) => variant),
    })),
  });
  await writeJson(context, pathJoin(root, "assets", "characters.json"), toDoc(characters));
  await writeJson(context, pathJoin(root, "assets", "scenes.json"), toDoc(scenes));
  await writeJson(context, pathJoin(root, "assets", "props.json"), toDoc(props));
  return { characters, scenes, props, characterIds, sceneIds, propIds, missing };
}

function groupShotNumbers(key: string) {
  const range = key.match(/^(\d+)-(\d+)$/);
  if (range) {
    const start = Number(range[1]); const end = Number(range[2]);
    return Array.from({ length: Math.max(0, end - start + 1) }, (_, index) => start + index);
  }
  const single = Number(key);
  return Number.isInteger(single) && single > 0 ? [single] : [];
}

function shotDocumentText(episode: DramaPlan["episodes"][number], episodeKey: string) {
  const rows = episode.shots.slice().sort((left, right) => left.number - right.number).map(shot => `| ${pad(shot.number, 3)} | ${shot.duration}s | ${(shot.characterKeys ?? []).join("、")} | ${(shot.locationKey ?? "")} | ${(shot.action ?? "").replaceAll("|", "/")} | ${(shot.videoPrompt?.trim() || shot.prompt).replaceAll("|", "/")} |`);
  return `# 第${episode.number}集 · ${episode.title} · 分镜\n\n${episode.synopsis || ""}\n\n| 镜号 | 时长 | 角色 | 场景 | 动作 | 视频提示词 |\n| --- | --- | --- | --- | --- | --- |\n${rows.join("\n")}\n`;
}

async function readEpisodeScript(context: ToolContext, directory: string, episode: DramaPlan["episodes"][number]) {
  if (episode.script?.trim()) return episode.script.trim();
  const relative = pathJoin(directory, "03-剧本", `ep_${pad(episode.number)}.md`);
  try {
    const absolute = await context.resolvePath(relative, true);
    await context.files.access(absolute, true);
    const text = (await context.files.readFile(absolute, true, { maxBytes: 4 * 1024 * 1024 })).toString("utf8").trim();
    if (text) return text;
  } catch { /* fall back to synopsis */ }
  return episode.synopsis?.trim() || "";
}

async function stageEpisodes(context: ToolContext, root: string, directory: string, plan: DramaPlan, config: BatchConfig, progress: DramaProgress, assets: Awaited<ReturnType<typeof stageAssets>>) {
  const missing: PackMissing[] = [...assets.missing];
  const episodeManifests: Record<string, unknown>[] = [];
  let videoCount = 0;
  let boardCount = 0;
  for (const episode of plan.episodes) {
    const epKey = `ep${pad(episode.number)}`;
    const orderedShots = episode.shots.slice().sort((left, right) => left.number - right.number);
    const script = await readEpisodeScript(context, directory, episode);
    await writeText(context, pathJoin(root, "script", `${epKey}.md`), `# 第${episode.number}集 ${episode.title}\n\n${script || episode.synopsis || ""}\n`);
    await writeText(context, pathJoin(root, "storyboard", `${epKey}.md`), shotDocumentText(episode, epKey));
    const manifestShots: Record<string, unknown>[] = [];
    for (const shot of orderedShots) {
      const shotId = `${epKey}Shot${pad(shot.number, 3)}`;
      const boardSource = progress.episodes[String(episode.number)]?.shots[String(shot.number)];
      let boardPath = "";
      if (boardSource && await fileExists(context, boardSource)) {
        boardPath = pathJoin(root, "assets", "boards", epKey, `${shotId}${extensionOf(boardSource)}`);
        await copyIntoPack(context, boardSource, boardPath);
        boardCount += 1;
      } else {
        missing.push({ kind: "storyboard-image", key: `${epKey}:${shot.number}`, note: "分镜图不存在" });
      }
      const cast: Record<string, string>[] = [];
      for (const key of shot.characterKeys) {
        const asset = assets.characterIds.get(key);
        if (asset) cast.push({ asset, variant: "sheet" });
      }
      if (shot.locationKey) {
        const asset = assets.sceneIds.get(shot.locationKey);
        if (asset) cast.push({ asset, variant: "main" });
      }
      for (const key of shot.propKeys) {
        const asset = assets.propIds.get(key);
        if (asset) cast.push({ asset, variant: "main" });
      }
      const videoPrompt = shot.videoPrompt?.trim() || [plan.stylePrompt, shot.prompt, shot.camera, shot.action, shot.dialogue].filter(Boolean).join("\n");
      const boardPrompt = [shot.prompt, shot.camera].filter(Boolean).join("\n");
      manifestShots.push({
        id: shotId, number: shot.number, duration: shot.duration, ratio: config.videoRatio,
        shotsWithin: shot.duration, cast,
        boardPrompt, videoPrompt, description: shot.prompt, action: shot.action,
        dialogue: shot.dialogue.trim() ? [shot.dialogue.trim()] : [],
        notes: shot.action || "",
        boardPath, videoPath: "",
        shotSize: shot.shotSize ?? "", cameraAngle: shot.cameraAngle ?? "", cameraMovement: shot.cameraMovement ?? "",
      });
    }

    const episodeProgress = progress.episodes[String(episode.number)];
    const allShotIds = orderedShots.map(shot => `${epKey}Shot${pad(shot.number, 3)}`);
    const videoGroups: Array<{ key: string; file: string; shotIds: string[] }> = [];
    const videoEntries = Object.entries(episodeProgress?.videos ?? {});
    let groupVideoCount = 0;
    for (const [groupKey, sourcePath] of videoEntries) {
      if (!sourcePath || !await fileExists(context, sourcePath)) continue;
      const numbers = groupShotNumbers(groupKey);
      const ids = numbers.length ? numbers.map(number => `${epKey}Shot${pad(number, 3)}`).filter(id => allShotIds.includes(id)) : allShotIds;
      if (!ids.length) continue;
      const fileName = `${epKey}-${ids.join("-")}${extensionOf(sourcePath, ".mp4")}`;
      const target = pathJoin(root, "assets", "videos", fileName);
      await copyIntoPack(context, sourcePath, target);
      videoGroups.push({ key: groupKey, file: target, shotIds: ids });
      groupVideoCount += 1;
      videoCount += 1;
    }
    if (!groupVideoCount) {
      const fullVideo = episodeProgress?.basePath || episodeProgress?.finalPath || pathJoin(directory, "09-发行/剧集", `Episode${pad(episode.number)}.mp4`);
      if (await fileExists(context, fullVideo)) {
        const fileName = `${epKey}-all-${allShotIds.join("-")}.mp4`;
        const target = pathJoin(root, "assets", "videos", fileName);
        await copyIntoPack(context, fullVideo, target);
        videoGroups.push({ key: "all", file: target, shotIds: allShotIds });
        videoCount += 1;
      } else {
        missing.push({ kind: "episode-video", key: epKey, note: "整集或分段视频不存在" });
      }
    }
    const finalEpisode = episodeProgress?.finalPath || pathJoin(directory, "09-发行/剧集", `Episode${pad(episode.number)}.mp4`);
    if (await fileExists(context, finalEpisode)) {
      await copyIntoPack(context, finalEpisode, pathJoin(root, "release", "剧集", `Episode${pad(episode.number)}.mp4`));
    }
    episodeManifests.push({
      episode: episode.number, title: episode.title, synopsis: episode.synopsis || "", script,
      duration_total: orderedShots.reduce((sum, shot) => sum + shot.duration, 0), shots: manifestShots, videoGroups,
    });
    await writeJson(context, pathJoin(root, "episodes", `${epKey}.json`), episodeManifests[episodeManifests.length - 1]);
  }
  return { episodeManifests, missing, videoCount, boardCount };
}

export async function writeCreationPack(context: ToolContext, directory: string, plan: DramaPlan, config: BatchConfig, progress: DramaProgress) {
  const root = pathJoin(directory, "09-发行/创作包");
  await context.files.mkdir(await context.resolvePath(root), true);
  const assets = await stageAssets(context, root, plan, progress);
  const episodes = await stageEpisodes(context, root, directory, plan, config, progress, assets);
  const negative = [
    ...plan.characters.map(item => item.negativePrompt),
    ...plan.locations.map(item => item.negativePrompt),
    ...plan.props.map(item => item.negativePrompt),
  ].map(item => item.trim()).filter(Boolean);
  const pack = {
    spec: "solodrama-pack/1",
    title: plan.title,
    slug: plan.slug || safePart(plan.title).toLowerCase(),
    logline: plan.logline,
    synopsis: plan.synopsis,
    language: config.language,
    aigcDisclosure: plan.aigcDisclosure,
    style_lock: plan.stylePrompt,
    negative: [...new Set(negative)].join("\n"),
    aspect: { video: config.videoRatio },
    delivery: { width: config.width, height: config.height, fps: config.fps, resolution: "1080P", aspectRatio: config.videoRatio, format: "mp4" },
    episodes: episodes.episodeManifests.map(item => ({
      episode: item.episode, title: item.title, synopsis: item.synopsis, durationTotal: item.duration_total, shotCount: Array.isArray(item.shots) ? item.shots.length : 0,
    })),
    characters: assets.characters.map(item => ({ id: item.id, name: item.name, role: item.role, anchors: item.anchors })),
    locations: assets.scenes.map(item => ({ id: item.id, name: item.name, anchors: item.anchors })),
    props: assets.props.map(item => ({ id: item.id, name: item.name, anchors: item.anchors })),
    videoTasks: plan.videoTasks,
    generator: "tiktokDramaCenter",
    createdAt: new Date().toISOString(),
  };
  await writeJson(context, pathJoin(root, "pack.json"), pack);
  await writeJson(context, pathJoin(root, "layout.json"), {
    version: 1,
    stages: {
      script: "script", assets: "assets", storyboard: "storyboard", prompts: "prompts",
      film: "assets/videos", compliance: "compliance", release: "release",
    },
  });
  return {
    root,
    packPath: pathJoin(root, "pack.json"),
    layoutPath: pathJoin(root, "layout.json"),
    counts: {
      characters: assets.characters.length,
      scenes: assets.scenes.length,
      props: assets.props.length,
      episodes: episodes.episodeManifests.length,
      boards: episodes.boardCount,
      videos: episodes.videoCount,
    },
    missing: episodes.missing,
  };
}
