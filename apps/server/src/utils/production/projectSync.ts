import { randomUUID } from "node:crypto";
import type { Dirent } from "node:fs";
import { basename, extname, join, relative } from "node:path";
import { lstat, readFile, readdir } from "@solodrama/file";
import {
  parseEpisodeRange,
  productionFolders,
  type ProductionAssetKind,
  type ProductionDocument,
  type ProductionEpisode,
  type ProductionScene,
  type ProductionShot,
  type ProductionStoryboardSheet,
} from "@solodrama/production";
import { loadProduction, saveProduction } from "./store";
import { canvasStoryboardAssetName, collectCanvasStoryboardSheets } from "./canvasStoryboards";
import { collectCanvasCharacterAssets } from "./canvasCharacterAssets";

type ProjectFileStats = { scripts: number; prompts: number; shots: number; assets: number; references: number; skippedAssets: number };
type SourceFile = { path: string; priority: number };
type ScriptSection = { number: number; title: string; body: string };
type VideoPromptGroup = { label: string; start: number; end: number; duration: string; prompt: string };
type DeliverableVideo = { path: string; episodeNumber: number; role: "videoTaskGroup" | "episodeFinal"; groupKey?: string; shotStart?: number; shotEnd?: number };
type StoryboardRow = {
  number: number; duration: number; shotSize: string; cameraMovement: string; cameraAngle: string;
  description: string; sound: string;
};
type DirectoryBuckets = { scripts: SourceFile[]; storyboards: SourceFile[]; prompts: SourceFile[]; assets: SourceFile[]; documents: SourceFile[] };

const imageExtensions = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif", ".bmp"]);
const skippedDirectories = new Set([".git", ".agent", ".solodrama", "assets", "build", "dist", "node_modules", "outputs", "画布"]);
const genericNameParts = /角色|人物|场景|道具|设定|参考图|四视图|群像|主图|测试|资产/g;

function normalizeName(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(genericNameParts, "").replace(/[^\p{L}\p{N}]+/gu, "");
}

function nameKeys(value: string) {
  const keys = new Set<string>();
  const add = (item: string) => { const key = normalizeName(item); if (key.length >= 2) keys.add(key); };
  add(value);
  add(value.replace(/内部/g, "内").replace(/外部/g, "外"));
  for (const part of value.split(/与|和|及|、|，|,|\//g)) add(part);
  return [...keys].sort((left, right) => right.length - left.length);
}

function fileCode(name: string) {
  return basename(name, extname(name)).match(/^((?:SC|PR)-[A-Z]\d{1,3}(?:-[A-Z])?|(?:S|A|B)\d{1,3}(?:V\d+)?)(?:_|\s|$)/i)?.[1] ?? "";
}

function assetKindFromPath(path: string): ProductionAssetKind {
  const name = basename(path);
  if (/^PR-/i.test(name) || /[\\/]道具[\\/]/.test(path)) return "prop";
  if (/^SC-/i.test(name) || /[\\/]场景[\\/]/.test(path)) return "location";
  return "character";
}
function assetMime(path: string) {
  return ({ ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".avif": "image/avif", ".bmp": "image/bmp" } as Record<string, string>)[extname(path).toLowerCase()] ?? "application/octet-stream";
}

function markdownSections(text: string) {
  const pattern = /^#{1,3}\s*第\s*0*(\d{1,4})\s*集\s*[：:]?\s*(.*)$/gm;
  const matches = [...text.matchAll(pattern)];
  return matches.map((match, index) => {
    const number = Number(match[1]);
    const title = String(match[2] || "").trim();
    const start = (match.index ?? 0) + match[0].length;
    const end = matches[index + 1]?.index ?? text.length;
    return { number, title, body: text.slice(start, end).replace(/\n---\s*$/g, "").trim() };
  });
}
function storyboardRows(body: string) {
  return body.split(/\r?\n/).flatMap(line => {
    if (!line.trim().startsWith("|")) return [];
    const cells = line.split("|").slice(1, -1).map(cell => cell.replace(/\\\|/g, "|").trim());
    if (cells.length < 6 || !/^\d+$/.test(cells[0]!.replace(/\*/g, ""))) return [];
    const number = Number(cells[0]!.replace(/\*/g, ""));
    const camera = cells[2] || "";
    const durationText = (cells[3] || "").match(/\d+(?:\.\d+)?/)?.[0];
    const duration = Number(durationText || 5);
    const visual = cells[4] || "";
    const sound = cells.slice(5).join("｜");
    return [{
      number,
      duration: Number.isFinite(duration) && duration > 0 ? duration : 5,
      shotSize: camera.split(/[→>]/)[0]?.trim() || "中景",
      cameraMovement: camera.split(/[→>]/).slice(1).join("→").trim() || "固定",
      cameraAngle: visual.match(/机位[：:]\s*([^。；]+)/)?.[1]?.trim() || "平视",
      description: visual,
      sound,
    }];
  });
}

async function childDirectories(path: string) {
  const entries = (await readdir(path, { withFileTypes: true }).catch((cause: NodeJS.ErrnoException) => {
    if (cause.code === "ENOENT") return [] as Dirent[];
    throw cause;
  })) as Dirent[];
  return entries.filter(entry => entry.isDirectory() && !entry.isSymbolicLink());
}

function pushDirectory(buckets: DirectoryBuckets, path: string, name: string, priority: number) {
  const normalized = name.normalize("NFKC");
  if (normalized === productionFolders.scripts || (/剧本/.test(normalized) && !/提示词|分镜/.test(normalized))) buckets.scripts.push({ path, priority });
  if (/分镜/.test(normalized)) buckets.storyboards.push({ path, priority });
  if (normalized === productionFolders.prompts || (/视频提示词|分镜提示词/.test(normalized) && !/资产/.test(normalized))) buckets.prompts.push({ path, priority });
  if (normalized === productionFolders.assets || /(?:人物|角色)资产|场景道具|场景资产|道具资产/.test(normalized)) {
    buckets.assets.push({ path, priority });
  }
  if (/资产提示词|人物资产清单|场景道具资产/.test(normalized)) buckets.documents.push({ path, priority });
}

async function discoverSourceDirectories(root: string) {
  const buckets: DirectoryBuckets = { scripts: [], storyboards: [], prompts: [], assets: [], documents: [] };
  const entries = await childDirectories(root);
  for (const entry of entries) {
    if (skippedDirectories.has(entry.name.toLowerCase()) || entry.name.startsWith("_sealed_")) continue;
    const path = join(root, entry.name);
    if (entry.name.startsWith("_handoff_")) {
      for (const child of await childDirectories(path)) pushDirectory(buckets, join(path, child.name), child.name, 2);
      continue;
    }
    pushDirectory(buckets, path, entry.name, entry.name === productionFolders.scripts || entry.name === productionFolders.storyboards || entry.name === productionFolders.assets ? 0 : 1);
  }
  for (const list of Object.values(buckets)) list.sort((left, right) => left.priority - right.priority || left.path.localeCompare(right.path, "zh-CN", { numeric: true }));
  return buckets;
}

async function collectFiles(directory: string, depth: number, visit: (path: string, name: string) => void) {
  const entries = (await readdir(directory, { withFileTypes: true }).catch((cause: NodeJS.ErrnoException) => {
    if (cause.code === "ENOENT") return [] as Dirent[];
    throw cause;
  })) as Dirent[];
  for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name, "zh-CN", { numeric: true }))) {
    if (entry.isSymbolicLink()) continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (depth > 0 && !skippedDirectories.has(entry.name.toLowerCase())) await collectFiles(path, depth - 1, visit);
    } else if (entry.isFile()) visit(path, entry.name);
  }
}

async function collectMarkdownSections(directories: SourceFile[]) {
  const sections = new Map<number, { title: string; body: string; path: string }>();
  for (const source of directories) {
    const files: string[] = [];
    await collectFiles(source.path, 1, (path, name) => { if (/\.md$/i.test(name) && parseEpisodeRange(name)) files.push(path); });
    for (const path of files.sort((left, right) => left.localeCompare(right, "zh-CN", { numeric: true }))) {
      const text = (await readFile(path, "utf8").catch(() => "")).replace(/^\uFEFF/, "");
      for (const section of markdownSections(text)) {
        if (!sections.has(section.number)) sections.set(section.number, { ...section, path });
      }
    }
  }
  return [...sections.entries()].sort(([left], [right]) => left - right);
}

async function collectVideoPromptGroups(directories: SourceFile[]) {
  const episodePrompts = new Map<number, VideoPromptGroup[]>();
  for (const source of directories) {
    const files: string[] = [];
    await collectFiles(source.path, 1, (path, name) => { if (/\.md$/i.test(name) && /视频提示词|分镜提示词/.test(name)) files.push(path); });
    for (const path of files.sort((left, right) => left.localeCompare(right, "zh-CN", { numeric: true }))) {
      if ([...episodePrompts.keys()].length && episodePrompts.size >= 100) break;
      const text = (await readFile(path, "utf8").catch(() => "")).replace(/^\uFEFF/, "");
      const fileEpisode = parseEpisodeRange(path)?.start;
      const headerEpisode = Number(text.match(/^#\s*第\s*0*(\d{1,4})\s*集/m)?.[1]);
      const episode = Number.isInteger(headerEpisode) && headerEpisode > 0 ? headerEpisode : fileEpisode;
      if (!episode || episodePrompts.has(episode)) continue;
      const pattern = /^##\s+(G\d+)[｜|]\s*(\d+)\s*[-–]\s*(\d+)\s*镜[｜|]\s*([^｜|\r\n]+)[^\r\n]*/gm;
      const matches = [...text.matchAll(pattern)];
      const groups = matches.map((match, index) => {
        const start = (match.index ?? 0) + match[0].length;
        const end = matches[index + 1]?.index ?? text.length;
        const body = text.slice(start, end).replace(/\n---\s*$/g, "").trim();
        return {
          label: match[1]!, start: Number(match[2]), end: Number(match[3]), duration: match[4]!.trim(),
          prompt: `${match[1]}｜对应镜${match[2]}-${match[3]}镜｜${match[4]!.trim()}\n\n${body}`,
        } satisfies VideoPromptGroup;
      }).filter(group => group.start >= 1 && group.end >= group.start && group.prompt.trim());
      if (groups.length) episodePrompts.set(episode, groups);
    }
  }
  return episodePrompts;
}
function stripMarkdown(value: string) {
  return value.replace(/\*\*/g, "").replace(/`/g, "").trim();
}

function characterPromptFromRow(cells: string[]) {
  const code = cells[0]!.toUpperCase();
  const name = cells[1] || code;
  const values = cells.slice(2).map(value => value.replace(/<br\s*\/?>/gi, "；").trim()).filter(Boolean);
  const isGroup = /^B\d{1,3}$/i.test(code);
  const age = isGroup ? "" : values[2] || "";
  const face = isGroup ? values[1] || "" : values[3] || "";
  const memory = isGroup ? "" : values[4] || "";
  const outfit = isGroup ? "" : values[5] || values[3] || "";
  const faction = isGroup ? values[0] || "" : values[1] || "";
  return [
    "3D半写实国漫风，电影级渲染，材质细腻，色调沉稳，非真人照片",
    `角色：${name}${age ? `；年龄与核心气质：${age}` : ""}${faction ? `；身份或阵营：${faction}` : ""}`,
    face ? `面部骨相与辨识特征：${face}` : "",
    memory ? `专属记忆点：${memory}` : "",
    outfit ? `基准造型：${outfit}` : "",
    "单人角色四视图排版：画面左侧40%为脸部特写，右侧60%三等分为正面、侧面、背面全身立姿，三份等高；全身比例、脸型、发型、服装和材质保持一致",
    "纯中性灰背景，柔光棚拍；无格线、无标题、无编号、画面内无任何文字与水印；画面内只出现一个角色",
  ].filter(Boolean).join("；");
}

async function collectDeliverableVideos(root: string) {
  const videos: DeliverableVideo[] = [];
  const outputDirectories = (await childDirectories(root)).filter(entry => /成片|交付/.test(entry.name) && !entry.name.startsWith("_sealed_"));
  for (const directory of outputDirectories) {
    const paths: string[] = [];
    await collectFiles(join(root, directory.name), 4, (path, name) => { if (/\.(?:mp4|mov|webm|mkv)$/i.test(name)) paths.push(path); });
    for (const path of paths.sort((left, right) => left.localeCompare(right, "zh-CN", { numeric: true }))) {
      const relativePath = relative(root, path).replaceAll("\\", "/");
      const episodeNumber = parseEpisodeRange(relativePath)?.start;
      if (!episodeNumber) continue;
      const name = basename(path);
      const group = name.match(/^G(\d+)_镜(\d+)-(\d+)/i);
      if (group) {
        videos.push({ path: relativePath, episodeNumber, role: "videoTaskGroup", groupKey: `G${group[1]!.padStart(2, "0")}`, shotStart: Number(group[2]), shotEnd: Number(group[3]) });
        continue;
      }
      if (/(?:^|[_-])(?:E|EP)?0*\d+[_-](?:母版|成片)\.(?:mp4|mov|webm|mkv)$/i.test(name)) {
        videos.push({ path: relativePath, episodeNumber, role: "episodeFinal" });
      }
    }
  }
  return videos;
}
async function collectAssetFiles(directories: SourceFile[]) {
  const files: string[] = [];
  const markdownFiles: string[] = [];
  const codeNames = new Map<string, string>();
  const prompts = new Map<string, string>();
  const seen = new Set<string>();
  for (const source of directories) {
    await collectFiles(source.path, 3, (path, name) => {
      if (/\.md$/i.test(name) && !name.startsWith("_")) {
        markdownFiles.push(path);
        return;
      }
      if (!imageExtensions.has(extname(name).toLowerCase()) || name.startsWith("_")) return;
      const pathKey = path.toLowerCase();
      const semanticKey = `${assetKindFromPath(path)}:${basename(name, extname(name)).toLowerCase()}`;
      if (seen.has(pathKey) || seen.has(semanticKey)) return;
      seen.add(pathKey);
      seen.add(semanticKey);
      files.push(path);
    });
  }
  for (const path of markdownFiles.sort((left, right) => left.localeCompare(right, "zh-CN", { numeric: true }))) {
    const info = await lstat(path).catch(() => null);
    if (!info?.isFile() || info.size > 2 * 1024 * 1024) continue;
    const text = (await readFile(path, "utf8").catch(() => "")).replace(/^\uFEFF/, "");
    const detailPattern = /^###\s+((?:SC|PR)-[A-Z]\d{1,3})(?:-(\d+))?[：:][^\r\n]*/gm;
    const detailMatches = [...text.matchAll(detailPattern)];
    for (const [detailIndex, match] of detailMatches.entries()) {
      const start = (match.index ?? 0) + match[0].length;
      const end = detailMatches[detailIndex + 1]?.index ?? text.length;
      const body = text.slice(start, end);
      const prompt = body.match(/```(?:text)?\s*\r?\n([\s\S]*?)```/i)?.[1]?.trim();
      if (!prompt) continue;
      const key = `${match[1]!.toUpperCase()}${match[2] ? `-${match[2]}` : ""}`;
      const baseKey = match[1]!.toUpperCase();
      if ((prompts.get(key)?.length ?? 0) < prompt.length) prompts.set(key, prompt);
      if ((prompts.get(baseKey)?.length ?? 0) < prompt.length) prompts.set(baseKey, prompt);
    }
    for (const line of text.split(/\r?\n/)) {
      const cells = line.split("|").slice(1, -1).map(cell => stripMarkdown(cell));
      if (cells.length < 2) continue;
      const code = cells[0]!.toUpperCase();
      if (!/^(?:SC|PR)-[A-Z]\d{1,3}(?:-[A-Z])?$|^(?:S|A|B)\d{1,3}$/.test(code)) continue;
      if (cells[1]) codeNames.set(code, cells[1]!);
      const promptText = /^(?:S|A|B)\d{1,3}$/.test(code) ? characterPromptFromRow(cells) : cells.slice(1).join("；").trim();
      if (promptText && (prompts.get(code)?.length ?? 0) < promptText.length) prompts.set(code, promptText);
    }
  }
  return { files, codeNames, prompts };
}
function codeDisplayName(code: string) {
  return code.replace(/V\d+$/i, "");
}

function matchByCodeName<T extends { name: string }>(items: T[], code: string, codeNames: Map<string, string>) {
  const name = codeNames.get(codeDisplayName(code));
  const key = name ? normalizeName(name) : "";
  return key ? items.find(item => normalizeName(item.name) === key) : undefined;
}

function matchEntity<T extends { name: string }>(items: T[], filePath: string, code: string, codeNames: Map<string, string>) {
  const exact = matchByCodeName(items, code, codeNames);
  if (exact) return exact;
  const fileKey = normalizeName(`${basename(filePath, extname(filePath))}`);
  let best: { item: T; score: number } | undefined;
  for (const item of items) {
    const keys = nameKeys(item.name);
    for (const key of keys) {
      const score = fileKey === key ? 10000 + key.length : fileKey.includes(key) ? key.length : 0;
      if (score > (best?.score ?? 0)) best = { item, score };
    }
    const parts = item.name.split(/与|和|及|、|，|,|\//g).map(normalizeName).filter(part => part.length >= 3);
    if (parts.length > 1 && parts.every(part => fileKey.includes(part))) {
      const score = parts.reduce((sum, part) => sum + part.length, 0);
      if (score > (best?.score ?? 0)) best = { item, score };
    }
  }
  return best?.item;
}

function ensureEpisode(document: ProductionDocument, number: number, title: string, now: number) {
  let episode = document.episodes.find(item => item.number === number);
  if (episode) return episode;
  episode = { id: randomUUID(), number, title: title || `第${number}集`, synopsis: "", script: "", status: "draft", scenes: [], confirmed: false, revision: 0, createdAt: now, updatedAt: now };
  document.episodes.push(episode);
  return episode;
}

function ensureScene(episode: ProductionEpisode, title: string, locationId: string | undefined, now: number) {
  let scene = episode.scenes.find(item => item.number === 1) ?? episode.scenes[0];
  if (!scene) {
    scene = {
      id: randomUUID(), episodeId: episode.id, number: 1, title: title || "主场景", description: "", characterIds: [], propIds: [],
      ...(locationId ? { locationId } : {}), status: "draft", shots: [], confirmed: false, revision: 0, createdAt: now, updatedAt: now,
    };
    episode.scenes.push(scene);
  }
  return scene;
}

function shotDefaults(scene: ProductionScene, number: number, now: number): ProductionShot {
  return {
    id: randomUUID(), sceneId: scene.id, number, title: `镜头${number}`, duration: 5, shotSize: "中景", cameraAngle: "平视", cameraMovement: "固定",
    description: "", action: "", positions: "", expressions: "", dialogue: "", ambientSound: "", characterIds: [], propIds: [],
    firstFramePrompt: "", lastFramePrompt: "", videoPrompt: "", takes: [], confirmed: false, revision: 0, createdAt: now, updatedAt: now,
  };
}

function mentionIds<T extends { id: string; name: string }>(items: T[], text: string) {
  const value = normalizeName(text);
  return items.flatMap(item => nameKeys(item.name).some(key => value.includes(key)) ? [item.id] : []);
}

function changedShot(shot: ProductionShot, row: StoryboardRow, document: ProductionDocument, scene: ProductionScene, now: number) {
  const legacyPrompt = [shot.description, shot.ambientSound].filter(Boolean).join("\n");
  const text = `${row.description}\n${row.sound}`;
  const characterIds = [...new Set([...shot.characterIds, ...mentionIds(document.characters, text)])];
  const propIds = [...new Set([...shot.propIds, ...mentionIds(document.props, text)])];
  const values = {
    duration: row.duration,
    shotSize: row.shotSize,
    cameraMovement: row.cameraMovement,
    cameraAngle: row.cameraAngle,
    description: row.description,
    dialogue: row.sound,
    ambientSound: row.sound,
    characterIds,
    propIds,
  };
  const snapshot = () => JSON.stringify({ duration: shot.duration, shotSize: shot.shotSize, cameraMovement: shot.cameraMovement, cameraAngle: shot.cameraAngle, description: shot.description, dialogue: shot.dialogue, ambientSound: shot.ambientSound, videoPrompt: shot.videoPrompt, h3VideoPrompt: shot.h3VideoPrompt, characterIds: shot.characterIds, propIds: shot.propIds });
  const before = snapshot();
  if (shot.confirmed) {
    shot.description ||= values.description;
    shot.dialogue ||= values.dialogue;
    shot.ambientSound ||= values.ambientSound;
    shot.characterIds = characterIds;
    shot.propIds = propIds;
  } else {
    Object.assign(shot, values);
    shot.sceneId = scene.id;
    if (legacyPrompt && shot.videoPrompt === legacyPrompt) {
      shot.videoPrompt = "";
      shot.h3VideoPrompt = "";
    }
  }
  if (snapshot() === before) return false;
  shot.updatedAt = now;
  shot.revision += 1;
  return true;
}
export async function syncProjectFiles(cwd: string, expectedRevision: number) {
  const document = await loadProduction(cwd);
  if (document.revision !== expectedRevision) throw Object.assign(new Error("制作数据已更新，请重新加载后保存"), { status: 409 });
  const directories = await discoverSourceDirectories(cwd);
  const [scripts, storyboards, videoPrompts, deliverableVideos, canvasStoryboards, canvasCharacterAssets] = await Promise.all([collectMarkdownSections(directories.scripts), collectMarkdownSections(directories.storyboards), collectVideoPromptGroups(directories.prompts), collectDeliverableVideos(cwd), collectCanvasStoryboardSheets(cwd), collectCanvasCharacterAssets(cwd, document.characters.map(item => ({ id: item.id, name: item.name })))]);
  const { files: assetFiles, codeNames, prompts: assetPrompts } = await collectAssetFiles([...directories.assets, ...directories.documents]);
  if (!scripts.length && !storyboards.length && !videoPrompts.size && !assetFiles.length && !deliverableVideos.length && !canvasStoryboards.length && !canvasCharacterAssets.length) return document;

  const next = structuredClone(document);
  const now = Date.now();
  const stats: ProjectFileStats = { scripts: 0, prompts: 0, shots: 0, assets: 0, references: 0, skippedAssets: 0 };
  let documentChanged = false;

  for (const record of canvasStoryboards) {
    const episode = next.episodes.find(item => item.number === record.episodeNumber);
    if (!episode) continue;
    let asset = next.assets.find(item => item.path.replaceAll("\\", "/") === record.path);
    if (!asset) {
      asset = {
        id: randomUUID(), type: "image", path: record.path, mimeType: assetMime(record.path), name: canvasStoryboardAssetName(record),
        version: 1, confirmed: true, metadata: { role: "storyboardSheet", episodeNumber: record.episodeNumber, canvasNodeId: record.nodeId, rows: record.rows, columns: record.columns },
        createdAt: now,
      };
      next.assets.push(asset);
      stats.assets += 1;
      documentChanged = true;
    } else if (asset.metadata?.role !== "storyboardSheet") {
      asset.metadata = { ...asset.metadata, role: "storyboardSheet", episodeNumber: record.episodeNumber, canvasNodeId: record.nodeId, rows: record.rows, columns: record.columns };
      documentChanged = true;
    }
    const shots = episode.scenes
      .slice()
      .sort((left, right) => left.number - right.number)
      .flatMap(scene => scene.shots.slice().sort((left, right) => left.number - right.number));
    const shotIds = shots.filter(shot => shot.number >= record.shotStart && shot.number <= record.shotEnd).map(shot => shot.id).slice(0, record.rows * record.columns);
    let sheet = next.storyboardSheets.find(item => item.assetId === asset!.id);
    if (!sheet) {
      sheet = {
        id: randomUUID(), episodeId: episode.id, index: record.index, assetId: asset.id, status: "completed",
        width: record.width, height: record.height, rows: record.rows, columns: record.columns, prompt: record.prompt,
        shotIds, cells: [], confirmed: true, createdAt: now, updatedAt: now,
      } satisfies ProductionStoryboardSheet;
      next.storyboardSheets.push(sheet);
      documentChanged = true;
    }
    const previousSheet = JSON.stringify({ index: sheet.index, width: sheet.width, height: sheet.height, rows: sheet.rows, columns: sheet.columns, shotIds: sheet.shotIds, prompt: sheet.prompt });
    sheet.index = record.index;
    sheet.status = "completed";
    sheet.width = record.width;
    sheet.height = record.height;
    sheet.rows = record.rows;
    sheet.columns = record.columns;
    sheet.shotIds = shotIds;
    sheet.prompt ||= record.prompt;
    sheet.confirmed = true;
    sheet.updatedAt = now;
    sheet.cells = Array.from({ length: record.rows * record.columns }, (_, index) => {
      const column = index % record.columns;
      const row = Math.floor(index / record.columns);
      const left = Math.round(column * record.width / record.columns);
      const right = Math.round((column + 1) * record.width / record.columns);
      const top = Math.round(row * record.height / record.rows);
      const bottom = Math.round((row + 1) * record.height / record.rows);
      const existing = sheet!.cells.find(cell => cell.index === index);
      return {
        id: existing?.id ?? randomUUID(), index, row, column,
        ...(shotIds[index] ? { shotId: shotIds[index] } : {}),
        confirmed: true,
        crop: { x: left, y: top, width: right - left, height: bottom - top },
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
    });
    if (previousSheet !== JSON.stringify({ index: sheet.index, width: sheet.width, height: sheet.height, rows: sheet.rows, columns: sheet.columns, shotIds: sheet.shotIds, prompt: sheet.prompt })) documentChanged = true;
    for (const [index, shotId] of shotIds.entries()) {
      const shot = shots.find(item => item.id === shotId);
      if (!shot) continue;
      if (shot.storyboardSheetId !== sheet.id || shot.storyboardCellIndex !== index) {
        shot.storyboardSheetId = sheet.id;
        shot.storyboardCellIndex = index;
        shot.updatedAt = now;
        shot.revision += 1;
        documentChanged = true;
      }
    }
  }
  const canvasPromptCharacterIds = new Set<string>();
  for (const record of canvasCharacterAssets) {
    const character = next.characters.find(item => item.id === record.characterId);
    if (!character) continue;
    let asset = next.assets.find(item => item.path.replaceAll("\\", "/") === record.path);
    if (!asset) {
      asset = {
        id: randomUUID(), type: "image", path: record.path, mimeType: assetMime(record.path), name: record.label || basename(record.path),
        version: 1, confirmed: true, metadata: { sourceKind: "canvasNode", assetKind: "character", characterId: character.id, canvasNodeId: record.nodeId }, createdAt: now,
      };
      next.assets.push(asset);
      stats.assets += 1;
      documentChanged = true;
    }
    if (!character.referenceImages.some(reference => reference.assetId === asset!.id)) {
      character.referenceImages.push({ id: randomUUID(), assetId: asset.id, kind: "variant", confirmed: true });
      stats.references += 1;
      documentChanged = true;
    }
    const variantName = record.variantName && record.variantName !== character.name ? `${character.name}_${record.variantName}` : record.variantName;
    const variants = character.variants ?? (character.variants = []);
    let variant = variants.find(item => item.assetId === asset!.id) ?? variants.find(item => normalizeName(item.name) === normalizeName(variantName));
    if (!variant) {
      variant = { id: randomUUID(), name: variantName || character.name, prompt: record.prompt, assetId: asset.id, confirmed: true, createdAt: now, updatedAt: now };
      variants.push(variant);
      documentChanged = true;
    } else {
      variant.prompt = record.prompt;
      variant.assetId = asset.id;
      variant.confirmed = true;
      variant.updatedAt = now;
      documentChanged = true;
    }
    if (!character.imagePrompt || /集\s*\/\s*\d+句/.test(character.imagePrompt) || record.priority >= 20) {
      character.imagePrompt = record.prompt;
      character.updatedAt = now;
      character.revision += 1;
      canvasPromptCharacterIds.add(character.id);
      documentChanged = true;
    }
  }
  for (const character of next.characters) {
    if (!canvasPromptCharacterIds.has(character.id) && /集\s*\/\s*\d+句/.test(character.imagePrompt || "")) {
      character.imagePrompt = "";
      character.updatedAt = now;
      character.revision += 1;
      documentChanged = true;
    }
  }
  for (const [number, section] of scripts) {
    if (!next.episodes.some(item => item.number === number)) documentChanged = true;
    const episode = ensureEpisode(next, number, section.title, now);
    if ((!episode.confirmed || !episode.script) && episode.script !== section.body) {
      episode.script = section.body;
      episode.updatedAt = now;
      episode.revision += 1;
      stats.scripts += 1;
      documentChanged = true;
    }
    if (!episode.title && section.title) {
      episode.title = section.title;
      documentChanged = true;
    }
  }

  for (const [number, section] of storyboards) {
    if (!next.episodes.some(item => item.number === number)) documentChanged = true;
    const episode = ensureEpisode(next, number, section.title, now);
    const mainScene = section.body.match(/主场景\s*\*{0,2}[：:]\s*([^\n]+)/)?.[1]?.replace(/\*\*/g, "").trim() || "";
    const mainSceneKey = normalizeName(mainScene);
    const location = next.locations.find(item => {
      const key = normalizeName(item.name);
      return key.length >= 2 && (mainSceneKey.includes(key) || key.includes(mainSceneKey));
    });
    const scene = ensureScene(episode, mainScene || section.title, location?.id, now);
    if (!scene.title && (mainScene || section.title)) {
      scene.title = mainScene || section.title;
      scene.updatedAt = now;
      scene.revision += 1;
      documentChanged = true;
    }
    if (location && scene.locationId !== location.id) {
      scene.locationId = location.id;
      scene.updatedAt = now;
      scene.revision += 1;
      documentChanged = true;
    }
    for (const row of storyboardRows(section.body)) {
      let shot = scene.shots.find(item => item.number === row.number);
      if (!shot) {
        shot = shotDefaults(scene, row.number, now);
        scene.shots.push(shot);
      }
      if (changedShot(shot, row, next, scene, now)) {
        stats.shots += 1;
        documentChanged = true;
      }
    }
    scene.shots.sort((left, right) => left.number - right.number);
    scene.characterIds = [...new Set(scene.shots.flatMap(shot => shot.characterIds))];
    scene.propIds = [...new Set(scene.shots.flatMap(shot => shot.propIds))];
  }

  for (const [episodeNumber, groups] of videoPrompts) {
    const episode = next.episodes.find(item => item.number === episodeNumber);
    if (!episode) continue;
    const shots = episode.scenes.flatMap(scene => scene.shots);
    for (const group of groups) {
      for (let number = group.start; number <= group.end; number++) {
        const shot = shots.find(item => item.number === number);
        if (!shot) continue;
        const storyboardPrompt = [shot.description, shot.ambientSound].filter(Boolean).join("\n");
        if (shot.confirmed && shot.videoPrompt.trim() && shot.videoPrompt !== storyboardPrompt) continue;
        if (shot.videoPrompt === group.prompt && shot.h3VideoPrompt === group.prompt) continue;
        shot.videoPrompt = group.prompt;
        shot.h3VideoPrompt = group.prompt;
        shot.updatedAt = now;
        shot.revision += 1;
        stats.prompts += 1;
        documentChanged = true;
      }
    }
  }
  for (const output of deliverableVideos) {
    const episode = next.episodes.find(item => item.number === output.episodeNumber);
    if (!episode) continue;
    let asset = next.assets.find(item => item.path === output.path && item.type === "video");
    if (!asset) {
      const extension = extname(output.path).toLowerCase();
      const mimeType = extension === ".mov" ? "video/quicktime" : extension === ".webm" ? "video/webm" : "video/mp4";
      asset = {
        id: randomUUID(), type: "video", path: output.path, mimeType, name: basename(output.path), version: 1, confirmed: true,
        metadata: { sourceKind: "projectFile", role: output.role, episodeNumber: output.episodeNumber, ...(output.groupKey ? { groupKey: output.groupKey, shotStart: output.shotStart, shotEnd: output.shotEnd } : {}) },
        createdAt: now,
      };
      next.assets.push(asset);
      stats.assets += 1;
      documentChanged = true;
    }
    if (output.role !== "videoTaskGroup" || !output.groupKey || output.shotStart === undefined || output.shotEnd === undefined) continue;
    const shots = episode.scenes.flatMap(scene => scene.shots).filter(shot => shot.number >= output.shotStart! && shot.number <= output.shotEnd!).sort((left, right) => left.number - right.number);
    const firstShot = shots[0];
    if (!firstShot) continue;
    const duration = shots.reduce((sum, shot) => sum + shot.duration, 0);
    let take = firstShot.takes.find(item => item.outputAssetId === asset.id);
    if (!take) {
      take = {
        id: randomUUID(), shotId: firstShot.id, number: Math.max(0, ...firstShot.takes.map(item => item.number)) + 1,
        status: "completed", selected: true, providerId: "projectFiles", modelId: "existingOutput",
        prompt: firstShot.videoPrompt || firstShot.h3VideoPrompt || "", negativePrompt: "", referenceAssetIds: [],
        ...(firstShot.firstFrameAssetId ? { firstFrameAssetId: firstShot.firstFrameAssetId } : {}),
        parameters: { groupKey: output.groupKey, shotNumbers: shots.map(shot => shot.number), groupDuration: duration },
        outputAssetId: asset.id, createdAt: now, updatedAt: now, completedAt: now,
      };
      firstShot.takes.push(take);
      documentChanged = true;
    }
    for (const item of firstShot.takes) item.selected = item.id === take.id;
    if (firstShot.selectedTakeId !== take.id) {
      firstShot.selectedTakeId = take.id;
      firstShot.updatedAt = now;
      firstShot.revision += 1;
      documentChanged = true;
    }
    if (!next.timeline.some(item => item.takeId === take.id)) {
      const end = next.timeline.reduce((max, item) => Math.max(max, item.start + item.duration), 0);
      next.timeline.push({ id: randomUUID(), kind: "video", shotId: firstShot.id, takeId: take.id, assetId: asset.id, start: end, duration, track: "video", volume: 1, muted: false, transition: "cut", origin: "imported" });
      documentChanged = true;
    }
  }
  const sortedAssets = [...assetFiles].sort((left, right) => {
    const leftPenalty = /测试|_test|预览/.test(basename(left)) ? 1 : 0;
    const rightPenalty = /测试|_test|预览/.test(basename(right)) ? 1 : 0;
    const leftVariant = /V\d+_/i.test(basename(left)) ? 1 : 0;
    const rightVariant = /V\d+_/i.test(basename(right)) ? 1 : 0;
    return leftPenalty - rightPenalty || leftVariant - rightVariant || left.localeCompare(right, "zh-CN", { numeric: true });
  });
  for (const path of sortedAssets) {
    const kind = assetKindFromPath(path);
    const code = fileCode(path);
    const collection = kind === "character" ? next.characters : kind === "location" ? next.locations : next.props;
    const entity = matchEntity(collection, path, code, codeNames);
    if (!entity) {
      stats.skippedAssets += 1;
      continue;
    }
    let entityChanged = false;
    const promptCode = code.replace(/V\d+$/i, "");
    const imagePrompt = assetPrompts.get(promptCode) || assetPrompts.get(code);
    if (imagePrompt && !entity.imagePrompt?.trim()) {
      entity.imagePrompt = imagePrompt;
      entity.updatedAt = now;
      entity.revision += 1;
      entityChanged = true;
    }
    const relativePath = relative(cwd, path).replaceAll("\\", "/");
    let asset = next.assets.find(item => item.path.replaceAll("\\", "/").toLowerCase() === relativePath.toLowerCase());
    if (!asset) {
      asset = {
        id: randomUUID(), type: "image", path: relativePath, mimeType: assetMime(path), name: basename(path), version: 1, confirmed: false,
        metadata: { sourceKind: "projectFile", assetKind: kind, assetCode: code, assetName: entity.name }, createdAt: now,
      };
      next.assets.push(asset);
      stats.assets += 1;
      entityChanged = true;
    }
    if (!entity.referenceImages.some(reference => reference.assetId === asset!.id)) {
      entity.referenceImages.push({ id: randomUUID(), assetId: asset.id, kind: /V\d+_/i.test(basename(path)) ? "variant" : "projectFile", confirmed: false });
      stats.references += 1;
      entityChanged = true;
    }
    const variantMatch = code.match(/^(.*?)V(\d+)$/i);
    if (variantMatch) {
      const variants = entity.variants ?? (entity.variants = []);
      const name = basename(path, extname(path)).replace(/^[^_]+_/, "").replace(/_四视图$/i, "") || `变体${variantMatch[2]}`;
      let variant = variants.find(item => item.name === name);
      if (!variant) {
        variant = { id: randomUUID(), name, prompt: "", confirmed: false, createdAt: now, updatedAt: now };
        variants.push(variant);
        entityChanged = true;
      }
      if (variant.assetId !== asset.id) {
        variant.assetId = asset.id;
        variant.updatedAt = now;
        entityChanged = true;
      }
    } else if (!entity.masterImageAssetId) {
      entity.masterImageAssetId = asset.id;
      entityChanged = true;
    }
    if (entityChanged) {
      entity.updatedAt = now;
      entity.revision += 1;
      documentChanged = true;
    }
  }

  const assetById = new Map(next.assets.map(asset => [asset.id, asset]));
  for (const entity of [...next.characters, ...next.locations, ...next.props]) {
    const refs = [...entity.referenceImages].sort((left, right) => {
      const leftPath = assetById.get(left.assetId)?.path || "";
      const rightPath = assetById.get(right.assetId)?.path || "";
      return Number(leftPath.startsWith("_handoff_")) - Number(rightPath.startsWith("_handoff_")) || leftPath.localeCompare(rightPath, "zh-CN", { numeric: true });
    });
    const seen = new Set<string>();
    const deduped = refs.filter(reference => {
      const path = assetById.get(reference.assetId)?.path;
      if (!path) return true;
      const key = `${assetKindFromPath(path)}:${basename(path).toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (JSON.stringify(deduped) !== JSON.stringify(entity.referenceImages)) {
      entity.referenceImages = deduped;
      entity.updatedAt = now;
      entity.revision += 1;
      documentChanged = true;
    }
  }

  for (const character of next.characters) {
    for (const variant of character.variants ?? []) {
      if (variant.prompt.trim()) continue;
      const variantLabel = variant.name.replace(character.name, "").replace(/^[_\s·・-]+/, "") || variant.name;
      variant.prompt = `保持${character.name}的脸型、发型、体型和人物身份不变，只将服装与状态调整为${variantLabel}；保持角色四视图版式、纯中性背景和项目统一画风，禁止换脸、重复人物、文字、水印和格线。`;
      variant.updatedAt = now;
      documentChanged = true;
    }
  }

  if (!documentChanged) return document;
  return saveProduction(cwd, next, expectedRevision, `project:files:sync:${stats.scripts}/${stats.prompts}/${stats.shots}/${stats.assets}/${stats.references}`);
}
