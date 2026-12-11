import { createHash } from "node:crypto";
import { readFile, writeAtomic } from "@solodrama/file";
import { dirname, extname } from "node:path";
import { z } from "zod";
import type { ProductionAsset, ProductionDocument, ProductionEpisode, ProductionShot } from "@solodrama/production";
import type { ToolContext, ToolPlugin } from "@solodrama/tools-scaffold/runtime";
import { captureReviewScreenshots } from "./capture";
import { platformSpecs, resolvePlatform } from "./platforms";
import { renderReviewCover } from "./render";
import { createRightsStatementDocx } from "./rights";
import {
  inspectSchema,
  pluginConfigSchema,
  prepareSchema,
  type AiCaptureItem,
  type CaptureAsset,
  type CapturePlan,
  type CaptureResult,
  type PluginConfig,
  type PrepareRequest,
  type RawFileInfo,
  type RawInfoCaptureItem,
} from "./types";

const productionPath = ".solodrama/production.json";
const workingRoot = ".solodrama/shortDramaReviewPackage";
const finalDirectories = ["01-剧壳", "02-权利声明", "03-AI创作记录/screenshots", "05-原始资料/文件信息截图", "05-原始资料/剧本", "05-原始资料/角色", "05-原始资料/场景", "05-原始资料/道具"];

type BrowserExecutionContext = { sessionManager?: { getSessionId(): string } };
type RawMaterial = RawFileInfo & { stagePath: string };

function pathJoin(...parts: string[]) {
  return parts.filter(Boolean).map(part => part.replaceAll("\\", "/").replace(/^\/+|\/+$/g, "")).join("/");
}

function safeName(value: string, fallback = "file") {
  return value.replace(/[<>:"/\\|?*\u0000-\u001f\u007f-\u009f]/g, "_").replace(/[. ]+$/g, "").trim().slice(0, 120) || fallback;
}

function markdownCell(value: string) {
  return value.replaceAll("|", "\\|").replaceAll("\n", " ");
}

async function exists(context: ToolContext, path: string) {
  return context.files.access(await context.resolvePath(path, true), true).then(() => true).catch(() => false);
}

async function fileStat(context: ToolContext, path: string) {
  return context.files.stat(await context.resolvePath(path, true), true);
}

async function ensureDirectory(context: ToolContext, path: string) {
  await context.files.mkdir(await context.resolvePath(path), true);
}

async function writeText(context: ToolContext, path: string, content: string) {
  const absolute = await context.resolvePath(path);
  await context.files.mkdir(dirname(absolute), true);
  await writeAtomic(absolute, content);
}

async function writeJson(context: ToolContext, path: string, value: unknown) {
  await writeText(context, path, `${JSON.stringify(value, null, 2)}\n`);
}

async function readProduction(context: ToolContext) {
  if (context.production) return context.production.get();
  if (!await exists(context, productionPath)) throw new Error("当前项目没有 Production 制作数据，请先在工作台建立剧本、角色和分镜");
  return JSON.parse(await readFile(await context.resolvePath(productionPath, true), "utf8")) as ProductionDocument;
}

function episodeList(document: ProductionDocument) {
  return [...document.episodes].sort((left, right) => left.number - right.number);
}

function allShots(document: ProductionDocument) {
  return document.episodes.flatMap(episode => episode.scenes.flatMap(scene => scene.shots.map(shot => ({ episode, shot }))));
}

function assetMap(document: ProductionDocument) {
  return new Map(document.assets.map(asset => [asset.id, asset]));
}

function imageAsset(asset: ProductionAsset | undefined): asset is ProductionAsset {
  return Boolean(asset && asset.type === "image");
}

function storyboardAssetIds(shot: ProductionShot) {
  return [shot.storyboardAssetId, shot.firstFrameAssetId, shot.shotImageAssetId, shot.blockingAssetId].filter((id): id is string => Boolean(id));
}

function entityAssetIds(document: ProductionDocument, item: { masterImageAssetId?: string; variants?: Array<{ assetId?: string }>; referenceImages?: Array<{ assetId: string }>; clothingVersions?: Array<{ assetIds: string[] }> }) {
  const assets = assetMap(document);
  return [...new Set([
    item.masterImageAssetId,
    ...(item.variants ?? []).map(variant => variant.assetId),
    ...(item.referenceImages ?? []).map(reference => reference.assetId),
    ...(item.clothingVersions ?? []).flatMap(version => version.assetIds),
  ].filter((id): id is string => Boolean(id)))].filter(id => imageAsset(assets.get(id)));
}

function scriptText(document: ProductionDocument, episode: ProductionEpisode) {
  return episode.script.trim();
}

function summarizeProduction(document: ProductionDocument) {
  const assets = assetMap(document);
  const charactersWithVisual = document.characters.filter(item => entityAssetIds(document, item).length > 0);
  const locationsWithVisual = document.locations.filter(item => entityAssetIds(document, item).length > 0);
  const propsWithVisual = document.props.filter(item => entityAssetIds(document, item).length > 0);
  const storyboardShots = allShots(document).filter(({ shot }) => storyboardAssetIds(shot).length > 0 && [shot.firstFramePrompt, shot.videoPrompt, shot.h3VideoPrompt].some(value => value?.trim()));
  const selectedVideos = allShots(document).filter(({ shot }) => {
    const take = shot.takes.find(item => item.id === shot.selectedTakeId) ?? shot.takes.find(item => item.outputAssetId);
    return take?.outputAssetId && assets.get(take.outputAssetId)?.type === "video";
  });
  const scripts = episodeList(document).filter(episode => scriptText(document, episode).length >= 20);
  const issues: string[] = [];
  if (!scripts.length) issues.push("没有可用于截图的剧集正文");
  if (!charactersWithVisual.length) issues.push("没有带生成图片的角色");
  if (!storyboardShots.length) issues.push("没有带分镜图或镜头图且包含提示词的分镜");
  if (!document.assets.some(asset => asset.type === "image")) issues.push("没有可用于封面和原始资料的图片资产");
  return {
    ready: issues.length === 0,
    issues,
    episodes: document.episodes.length,
    scripts: scripts.length,
    characters: document.characters.length,
    charactersWithVisual: charactersWithVisual.length,
    locations: document.locations.length,
    locationsWithVisual: locationsWithVisual.length,
    props: document.props.length,
    propsWithVisual: propsWithVisual.length,
    storyboardShots: storyboardShots.length,
    selectedVideos: selectedVideos.length,
    imageAssets: document.assets.filter(asset => asset.type === "image").length,
    videoAssets: document.assets.filter(asset => asset.type === "video").length,
  };
}

function chooseCoverSource(document: ProductionDocument, requestedPath?: string) {
  if (requestedPath) {
    const extension = extname(requestedPath).toLowerCase();
    return { path: requestedPath, type: [".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v"].includes(extension) ? "video" as const : "image" as const };
  }
  const assets = assetMap(document);
  const preferredIds = [
    ...allShots(document).flatMap(({ shot }) => storyboardAssetIds(shot)),
    ...document.characters.flatMap(item => entityAssetIds(document, item)),
    ...document.locations.flatMap(item => entityAssetIds(document, item)),
    ...document.props.flatMap(item => entityAssetIds(document, item)),
  ];
  for (const id of preferredIds) {
    const asset = assets.get(id);
    if (imageAsset(asset)) return { path: asset.path, type: "image" as const };
  }
  for (const { shot } of allShots(document)) {
    const take = shot.takes.find(item => item.id === shot.selectedTakeId) ?? shot.takes.find(item => item.outputAssetId);
    const asset = take?.outputAssetId ? assets.get(take.outputAssetId) : undefined;
    if (asset?.type === "video") return { path: asset.path, type: "video" as const };
  }
  const image = document.assets.find(asset => asset.type === "image");
  if (image) return { path: image.path, type: "image" as const };
  const video = document.assets.find(asset => asset.type === "video");
  if (video) return { path: video.path, type: "video" as const };
  throw new Error("没有可用于封面的角色、场景、分镜图片或视频");
}
type AiDraft = Omit<AiCaptureItem, "outputPath">;

function buildAiDrafts(document: ProductionDocument, limit: number) {
  const scripts: AiDraft[] = episodeList(document)
    .filter(episode => scriptText(document, episode).length >= 20)
    .map(episode => ({
      id: crypto.randomUUID(),
      kind: "script",
      title: `第${episode.number}集 · ${episode.title || "剧本正文"}`,
      episodeId: episode.id,
      assetIds: [],
    }));
  const characters: AiDraft[] = document.characters
    .filter(item => entityAssetIds(document, item).length > 0)
    .map(item => ({
      id: crypto.randomUUID(),
      kind: "character",
      title: `角色 · ${item.name}`,
      entityId: item.id,
      assetIds: entityAssetIds(document, item),
    }));
  const locations: AiDraft[] = document.locations
    .filter(item => entityAssetIds(document, item).length > 0)
    .map(item => ({
      id: crypto.randomUUID(),
      kind: "location",
      title: `场景 · ${item.name}`,
      entityId: item.id,
      assetIds: entityAssetIds(document, item),
    }));
  const props: AiDraft[] = document.props
    .filter(item => entityAssetIds(document, item).length > 0)
    .map(item => ({
      id: crypto.randomUUID(),
      kind: "prop",
      title: `道具 · ${item.name}`,
      entityId: item.id,
      assetIds: entityAssetIds(document, item),
    }));
  const storyboardRows = allShots(document).filter(({ shot }) =>
    storyboardAssetIds(shot).length > 0 && [shot.firstFramePrompt, shot.videoPrompt, shot.h3VideoPrompt].some(value => value?.trim()));
  const storyboards: AiDraft[] = [];
  for (let index = 0; index < storyboardRows.length; index += 2) {
    const group = storyboardRows.slice(index, index + 2);
    const first = group[0]!;
    storyboards.push({
      id: crypto.randomUUID(),
      kind: "storyboard",
      title: `第${first.episode.number}集 · 镜头 ${group.map(({ shot }) => shot.number).join(" / ")}`,
      shotIds: group.map(({ shot }) => shot.id),
      assetIds: [...new Set(group.flatMap(({ shot }) => storyboardAssetIds(shot)))].filter(id => imageAsset(assetMap(document).get(id))),
    });
  }
  if (scripts.length < 1 || characters.length < 1 || storyboards.length < 1) {
    throw new Error("AI 创作记录至少需要真实剧本、带图片的角色和带图片/提示词的分镜；请先补齐 Production 数据，不要截空白页面");
  }
  const mandatory = [scripts[0]!, characters[0]!, storyboards[0]!];
  const remaining = [
    ...storyboards.slice(1),
    ...characters.slice(1),
    ...locations,
    ...props,
    ...scripts.slice(1),
  ];
  const selected = [...mandatory];
  for (const item of remaining) {
    if (selected.length >= limit) break;
    selected.push(item);
  }
  if (selected.length < 4) {
    const extras = [...storyboards, ...characters, ...locations, ...props, ...scripts].filter(item => !selected.some(current => current.id === item.id));
    for (const item of extras) {
      if (selected.length >= 4) break;
      selected.push(item);
    }
  }
  if (selected.length < 4) throw new Error("可生成的真实创作记录不足 4 张，请补充更多剧本、角色、场景或分镜内容");
  const order = { script: 0, character: 1, location: 2, prop: 3, storyboard: 4 } as const;
  selected.sort((left, right) => order[left.kind] - order[right.kind]);
  return selected.slice(0, limit);
}

function assignAiOutputPaths(drafts: AiDraft[], tempRoot: string): AiCaptureItem[] {
  return drafts.map((item, index) => ({
    ...item,
    outputPath: pathJoin(tempRoot, "03-AI创作记录/screenshots", `ai-${String(index + 1).padStart(2, "0")}-${item.kind}-${safeName(item.title)}.png`),
  }));
}

async function stageRawMaterials(context: ToolContext, document: ProductionDocument, tempRoot: string) {
  const assets = assetMap(document);
  const records: RawMaterial[] = [];
  const usedTargets = new Set<string>();
  async function addAsset(kind: "角色" | "场景" | "道具", ownerName: string, assetId: string) {
    const asset = assets.get(assetId);
    if (!imageAsset(asset)) return;
    const extension = extname(asset.path) || ".png";
    const fileName = `${safeName(ownerName)}-${asset.id.slice(0, 8)}${extension}`;
    const targetPath = pathJoin("05-原始资料", kind, safeName(ownerName), fileName);
    if (usedTargets.has(targetPath)) return;
    usedTargets.add(targetPath);
    const stagePath = pathJoin(tempRoot, targetPath);
    const source = await context.resolvePath(asset.path, true);
    const target = await context.resolvePath(stagePath);
    await context.files.mkdir(dirname(target), true);
    await context.files.copyFile(source, target);
    const bytes = await readFile(source);
    records.push({
      name: fileName,
      kind,
      path: targetPath,
      sourcePath: asset.path,
      bytes: bytes.byteLength,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      previewAssetId: asset.id,
      stagePath,
    });
  }
  for (const item of document.characters) {
    for (const assetId of entityAssetIds(document, item)) await addAsset("角色", item.name, assetId);
  }
  for (const item of document.locations) {
    for (const assetId of entityAssetIds(document, item)) await addAsset("场景", item.name, assetId);
  }
  for (const item of document.props) {
    for (const assetId of entityAssetIds(document, item)) await addAsset("道具", item.name, assetId);
  }
  for (const episode of episodeList(document)) {
    const text = scriptText(document, episode);
    if (!text) continue;
    const fileName = `EP${String(episode.number).padStart(3, "0")}-${safeName(episode.title || "剧本")}.md`;
    const targetPath = pathJoin("05-原始资料/剧本", fileName);
    if (usedTargets.has(targetPath)) continue;
    usedTargets.add(targetPath);
    const stagePath = pathJoin(tempRoot, targetPath);
    const content = `# 第${episode.number}集 ${episode.title || ""}\n\n${text}\n`;
    await writeText(context, stagePath, content);
    const bytes = Buffer.from(content);
    records.push({
      name: fileName,
      kind: "剧本",
      path: targetPath,
      sourcePath: productionPath,
      bytes: bytes.byteLength,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      previewText: text.slice(0, 2400),
      stagePath,
    });
  }
  if (records.length < 4) throw new Error(`原始资料不足 4 个真实文件（当前 ${records.length} 个），无法生成平台要求的 4-20 张文件信息截图`);
  return records;
}

function assignRawInfoItems(records: RawMaterial[], tempRoot: string): RawInfoCaptureItem[] {
  const groupSize = Math.min(5, Math.max(1, Math.ceil(records.length / 20)));
  const groups: RawMaterial[][] = [];
  for (let index = 0; index < records.length; index += groupSize) groups.push(records.slice(index, index + groupSize));
  return groups.slice(0, 20).map((group, index) => ({
    id: crypto.randomUUID(),
    title: group.length === 1 ? group[0]!.name : `原始文件 ${index + 1}`,
    outputPath: pathJoin(tempRoot, "05-原始资料/文件信息截图", `raw-info-${String(index + 1).padStart(2, "0")}.png`),
    files: group.map(({ stagePath: _stagePath, ...file }) => file),
  }));
}

function collectCaptureAssets(document: ProductionDocument, aiItems: AiCaptureItem[], rawInfoItems: RawInfoCaptureItem[]) {
  const assets = assetMap(document);
  const ids = new Set([
    ...aiItems.flatMap(item => item.assetIds),
    ...rawInfoItems.flatMap(item => item.files.map(file => file.previewAssetId).filter((id): id is string => Boolean(id))),
  ]);
  const result: CaptureAsset[] = [];
  for (const id of ids) {
    const asset = assets.get(id);
    if (!imageAsset(asset)) continue;
    result.push({ id: asset.id, path: asset.path, mimeType: asset.mimeType, type: asset.type, label: asset.name || asset.path.split(/[\\/]/).at(-1) || asset.id });
  }
  return result;
}
async function copyDirectory(context: ToolContext, source: string, target: string, skipRootEntries = new Set<string>()) {
  await ensureDirectory(context, target);
  const sourceAbsolute = await context.resolvePath(source, true);
  const names = await context.files.readdir(sourceAbsolute, true);
  for (const name of names) {
    if (skipRootEntries.has(name)) continue;
    const sourcePath = pathJoin(source, name);
    const targetPath = pathJoin(target, name);
    const info = await context.files.stat(await context.resolvePath(sourcePath, true), true);
    if (info.isDirectory()) await copyDirectory(context, sourcePath, targetPath);
    else await context.files.copyFile(await context.resolvePath(sourcePath, true), await context.resolvePath(targetPath));
  }
}

async function removeOwnedTemp(context: ToolContext, tempRoot: string) {
  const root = (await context.resolvePath(workingRoot)).replaceAll("\\", "/").replace(/\/+$/, "");
  const target = (await context.resolvePath(tempRoot)).replaceAll("\\", "/");
  if (!target.startsWith(`${root}/capture-`)) throw new Error("拒绝清理不属于提审包任务的临时目录");
  await context.files.remove(target, true);
}

async function ensureUsableOutput(context: ToolContext, outputDirectory: string, overwrite: boolean) {
  const absolute = await context.resolvePath(outputDirectory);
  const info = await context.files.stat(absolute, true).catch(() => undefined);
  if (!info) return;
  if (!info.isDirectory()) throw new Error("输出路径已存在且不是目录");
  const entries = await context.files.readdir(absolute, true);
  if (entries.length && !overwrite) throw new Error("输出目录已存在且不为空。为避免覆盖既有提审包，请换一个目录，或明确设置 overwrite=true");
}

async function writePackageDocuments(input: {
  context: ToolContext;
  tempRoot: string;
  document: ProductionDocument;
  capture: CaptureResult;
  coverPath: string;
  width: number;
  height: number;
  rightsPath: string;
  rightsStatus: "provided" | "unsigned";
  rawMaterials: RawMaterial[];
  spec: ReturnType<typeof resolvePlatform>;
  outputDirectory: string;
}) {
  const { context, tempRoot, document, capture, coverPath, width, height, rightsPath, rightsStatus, rawMaterials, spec, outputDirectory } = input;
  const finalPath = (path: string) => path.startsWith(`${tempRoot}/`) ? pathJoin(outputDirectory, path.slice(tempRoot.length + 1)) : path;
  const aiFiles = capture.files.filter(file => file.kind === "ai");
  const rawInfoFiles = capture.files.filter(file => file.kind === "rawInfo");
  const aiRows = [];
  for (const file of aiFiles) {
    const bytes = await readFile(await context.resolvePath(file.path, true));
    aiRows.push(`| ${markdownCell(file.title)} | \`${file.path.slice(`${tempRoot}/03-AI创作记录/screenshots/`.length)}\` | ${file.width}×${file.height} | ${bytes.byteLength} | ${createHash("sha256").update(bytes).digest("hex")} |`);
  }
  const rawInfoRows = [];
  for (const file of rawInfoFiles) {
    const bytes = await readFile(await context.resolvePath(file.path, true));
    rawInfoRows.push(`| ${markdownCell(file.title)} | \`${file.path.slice(`${tempRoot}/05-原始资料/文件信息截图/`.length)}\` | ${file.width}×${file.height} | ${bytes.byteLength} |`);
  }
  await writeText(context, pathJoin(tempRoot, "03-AI创作记录/说明.md"), `# AI 创作记录\n\n- 项目：${document.name}\n- 平台预设：${spec.label}\n- 截图数量：${aiFiles.length} 张（要求 ${spec.aiEvidence.min}-${spec.aiEvidence.max} 张）\n- 截图校验：文本非空、图片加载完成、像素非空白后写入。\n\n| 记录 | 文件 | 像素 | 字节 | SHA-256 |\n|---|---|---:|---:|---|\n${aiRows.join("\n")}\n\n> 截图来自 SoloDrama 工作台的只读取证视图，对应 Production 中的真实剧本、角色、场景、道具、提示词和生成结果。\n`);
  await writeText(context, pathJoin(tempRoot, "05-原始资料/文件信息截图/说明.md"), rawInfoFiles.length
    ? `# 原始资料文件信息截图\n\n- 截图数量：${rawInfoFiles.length} 张（要求 ${spec.rawEvidence.min}-${spec.rawEvidence.max} 张）\n\n| 页码 | 文件 | 像素 | 字节 |\n|---|---|---:|---:|\n${rawInfoRows.join("\n")}\n`
    : "# 原始资料文件信息截图\n\n本次未生成文件信息截图。\n");
  const csv = [
    ["类型", "文件", "提审包路径", "源路径", "字节", "SHA-256"].map(value => `"${String(value).replaceAll('"', '""')}"`).join(","),
    ...rawMaterials.map(item => [item.kind, item.name, item.path, item.sourcePath, item.bytes, item.sha256].map(value => `"${String(value).replaceAll('"', '""')}"`).join(",")),
  ].join("\n");
  await writeText(context, pathJoin(tempRoot, "05-原始资料/文件清单.csv"), `${csv}\n`);
  const requirementsReady = aiFiles.length >= spec.aiEvidence.min && aiFiles.length <= spec.aiEvidence.max
    && rawInfoFiles.length >= spec.rawEvidence.min && rawInfoFiles.length <= spec.rawEvidence.max;
  const manifest = {
    version: 1,
    kind: "solodrama-short-drama-review-package",
    title: document.name,
    platform: spec.id,
    platformLabel: spec.label,
    cover: { path: finalPath(coverPath), width, height, aspect: "3:4" },
    rights: { status: rightsStatus, path: finalPath(rightsPath) },
    aiCreation: { count: aiFiles.length, min: spec.aiEvidence.min, max: spec.aiEvidence.max, screenshots: aiFiles.map(file => ({ title: file.title, path: finalPath(file.path), width: file.width, height: file.height, bytes: file.bytes })) },
    rawMaterials: { files: rawMaterials.map(({ stagePath: _stagePath, previewText: _previewText, ...item }) => item), fileInfoScreenshots: rawInfoFiles.map(file => ({ title: file.title, path: finalPath(file.path), width: file.width, height: file.height, bytes: file.bytes })) },
    requirements: { ready: requirementsReady, aiEvidence: spec.aiEvidence, rawEvidence: spec.rawEvidence },
    verification: { cover: spec.coverVerification, counts: spec.countVerification, sources: spec.sources },
    generatedAt: new Date().toISOString(),
  };
  await writeJson(context, pathJoin(tempRoot, "review-package.json"), manifest);
  await writeJson(context, pathJoin(tempRoot, "平台规格.json"), spec);
  await writeText(context, pathJoin(tempRoot, "提审包清单.md"), `# 短剧提审包 · ${document.name}\n\n- 平台：${spec.label}\n- 剧壳：\`${coverPath}\`（${width}×${height}，3:4）\n- 权利声明：\`${rightsPath}\`（${rightsStatus === "provided" ? "用户提供" : "未签章模板"}）\n- AI 创作记录：${aiFiles.length} 张（要求 ${spec.aiEvidence.min}-${spec.aiEvidence.max} 张）\n- 原始资料：${rawMaterials.length} 个文件\n- 原始文件信息截图：${rawInfoFiles.length} 张（要求 ${spec.rawEvidence.min}-${spec.rawEvidence.max} 张）\n- 平台材料数量校验：${requirementsReady ? "通过" : "未通过，请按平台后台字段补齐"}\n\n## 使用提醒\n\n- 封面尺寸默认 1080×1440，按 3:4 输出；${spec.coverVerification}\n- ${spec.countVerification}\n- 权利声明仅生成模板或复制用户提供文件，不核验签章真实性。\n- 所有截图均经过非空内容与非空白像素检查，未使用空白界面或占位内容。\n`);
  await writeText(context, pathJoin(tempRoot, "README.md"), `# ${document.name} · 短剧提审包\n\n目录结构：\n\n- \`01-剧壳/\`\n- \`02-权利声明/\`\n- \`03-AI创作记录/\`\n- \`05-原始资料/\`\n\n先阅读 \`提审包清单.md\` 和 \`review-package.json\`。平台字段或像素要求发生变化时，以目标平台当前后台上传提示为准。\n`);
  return { manifest, requirementsReady, aiFiles, rawInfoFiles };
}

async function preparePackage(context: ToolContext, config: PluginConfig, request: PrepareRequest, signal: AbortSignal, executionContext: BrowserExecutionContext) {
  const document = await readProduction(context);
  const summary = summarizeProduction(document);
  if (!summary.ready) throw new Error(`当前 Production 数据不足以生成提审包：${summary.issues.join("；")}`);
  const spec = resolvePlatform(request.platform ?? config.defaultPlatform, request.coverWidth ?? config.coverWidth, request.coverHeight ?? config.coverHeight);
  const outputDirectory = request.outputDirectory ?? config.defaultOutputDirectory;
  await ensureUsableOutput(context, outputDirectory, request.overwrite);
  const title = request.title?.trim() || document.name;
  const screenshotLimit = request.screenshotLimit ?? config.screenshotLimit;
  const token = crypto.randomUUID();
  const tempRoot = pathJoin(workingRoot, `capture-${token}`);
  for (const directory of finalDirectories) await ensureDirectory(context, pathJoin(tempRoot, directory));
  const coverSource = chooseCoverSource(document, request.coverBackgroundPath);
  if (request.coverBackgroundPath) {
    const absolute = await context.resolvePath(request.coverBackgroundPath, true);
    await context.files.access(absolute, true);
  }
  const aiItems = assignAiOutputPaths(buildAiDrafts(document, screenshotLimit), tempRoot);
  const rawMaterials = await stageRawMaterials(context, document, tempRoot);
  const rawInfoItems = request.createFileInfoScreenshots ? assignRawInfoItems(rawMaterials, tempRoot) : [];
  const assets = collectCaptureAssets(document, aiItems, rawInfoItems);
  const plan: CapturePlan = {
    version: 1,
    projectName: document.name,
    outputRoot: tempRoot,
    resultPath: pathJoin(tempRoot, ".capture/result.json"),
    aiItems,
    rawInfoItems,
    assets,
    generatedAt: new Date().toISOString(),
  };
  const planPath = pathJoin(tempRoot, ".capture/plan.json");
  await writeJson(context, planPath, plan);
  const baseUrl = request.browserBaseUrl || config.browserBaseUrl;
  const capture = await captureReviewScreenshots(context, plan, planPath, baseUrl, signal, executionContext);
  const aiCount = capture.files.filter(file => file.kind === "ai").length;
  const rawInfoCount = capture.files.filter(file => file.kind === "rawInfo").length;
  if (aiCount < spec.aiEvidence.min || aiCount > spec.aiEvidence.max) throw new Error(`AI 创作记录截图为 ${aiCount} 张，不符合 ${spec.aiEvidence.min}-${spec.aiEvidence.max} 张要求`);
  if (request.createFileInfoScreenshots && (rawInfoCount < spec.rawEvidence.min || rawInfoCount > spec.rawEvidence.max)) throw new Error(`原始文件信息截图为 ${rawInfoCount} 张，不符合 ${spec.rawEvidence.min}-${spec.rawEvidence.max} 张要求`);
  const coverPath = pathJoin(tempRoot, "01-剧壳", `cover-${spec.width}x${spec.height}.png`);
  await renderReviewCover(context, {
    sourcePath: coverSource.path,
    sourceType: coverSource.type,
    outputPath: coverPath,
    title,
    subtitle: request.subtitle,
    episodeCount: document.episodes.length,
    width: spec.width,
    height: spec.height,
    safeArea: spec.safeArea,
    fontPath: request.fontPath || config.fontPath,
    signal,
  });
  const rightsStatus = request.rightsDocumentPath ? "provided" : "unsigned";
  let rightsPath = "";
  if (request.rightsDocumentPath) {
    const extension = extname(request.rightsDocumentPath) || ".pdf";
    rightsPath = pathJoin(tempRoot, "02-权利声明", `权利声明（用户提供）${extension}`);
    await context.files.copyFile(await context.resolvePath(request.rightsDocumentPath, true), await context.resolvePath(rightsPath));
  } else {
    rightsPath = pathJoin(tempRoot, "02-权利声明", "权利声明（未签章）.docx");
    const bytes = createRightsStatementDocx({
      title,
      licenseeName: request.licenseeName ?? config.licenseeName,
      licensorName: request.licensorName ?? config.licensorName,
      contractName: request.contractName ?? config.contractName,
      statementDate: request.statementDate,
    });
    await writeAtomic(await context.resolvePath(rightsPath), bytes);
  }
  const docs = await writePackageDocuments({ context, tempRoot, document, capture, coverPath, width: spec.width, height: spec.height, rightsPath, rightsStatus, rawMaterials, spec, outputDirectory });
  await ensureUsableOutput(context, outputDirectory, request.overwrite);
  await copyDirectory(context, tempRoot, outputDirectory, new Set([".capture"]));
  const finalRoot = await context.resolvePath(outputDirectory, true);
  for (const required of [
    pathJoin(outputDirectory, "review-package.json"),
    pathJoin(outputDirectory, "提审包清单.md"),
    pathJoin(outputDirectory, "README.md"),
    pathJoin(outputDirectory, coverPath.slice(`${tempRoot}/`.length)),
    pathJoin(outputDirectory, rightsPath.slice(`${tempRoot}/`.length)),
  ]) await context.files.access(await context.resolvePath(required, true), true);
  await removeOwnedTemp(context, tempRoot);
  return {
    outputDirectory,
    title,
    platform: spec.id,
    platformLabel: spec.label,
    cover: pathJoin(outputDirectory, coverPath.slice(`${tempRoot}/`.length)),
    rights: { status: rightsStatus, path: pathJoin(outputDirectory, rightsPath.slice(`${tempRoot}/`.length)) },
    aiCreationScreenshots: docs.aiFiles.length,
    rawFileInfoScreenshots: docs.rawInfoFiles.length,
    rawMaterials: rawMaterials.length,
    requirementsReady: docs.requirementsReady,
    warnings: [
      spec.coverVerification,
      spec.countVerification,
      ...(rightsStatus === "unsigned" ? ["权利声明尚未签章，发行前需由承制方签署并盖章。"] : []),
    ],
  };
}

const plugin: ToolPlugin = {
  validateConfig(config) {
    return pluginConfigSchema.parse(config);
  },
  createTools(context) {
    const config = pluginConfigSchema.parse(context.config);
    return [{
      name: "getReviewPackagePlatformSpecs",
      label: "读取提审包平台规格",
      description: "读取内置的 TikTok Drama Center、ReelShort、DramaBox、ShortMax 和通用 3:4 提审包预设，包括 3:4 封面尺寸、AI 创作过程截图和原始文件信息截图数量范围及查证边界。",
      parameters: z.toJSONSchema(inspectSchema, { io: "input", target: "draft-07" }),
      async execute(_id, params) {
        const request = inspectSchema.parse(params);
        const specs = request.platform ? [platformSpecs[request.platform]] : Object.values(platformSpecs);
        return { content: [{ type: "text", text: JSON.stringify(specs, null, 2) }], details: { specs } };
      },
    }, {
      name: "inspectShortDramaReviewPackage",
      label: "检查短剧提审资料",
      description: "读取当前 Production，检查剧本、角色图片、场景、道具、分镜图片与提示词、生成视频和原始素材是否足以生成 3:4 剧壳、AI 创作记录和原始资料。",
      parameters: z.toJSONSchema(inspectSchema, { io: "input", target: "draft-07" }),
      async execute(_id, params) {
        const request = inspectSchema.parse(params);
        const document = await readProduction(context);
        const summary = summarizeProduction(document);
        const spec = resolvePlatform(request.platform ?? config.defaultPlatform, config.coverWidth, config.coverHeight);
        const details = { project: { id: document.id, name: document.name, revision: document.revision }, summary, platform: spec };
        return { content: [{ type: "text", text: JSON.stringify(details, null, 2) }], details };
      },
    }, {
      name: "prepareShortDramaReviewPackage",
      label: "生成短剧提审包",
      description: "从当前 Production 生成 3:4 剧壳、权利声明、4-20 张真实工作台 AI 创作记录截图、原始角色/场景/道具/剧本文档和 4-20 张文件信息截图。截图在文本非空、图片加载完成且像素非空白后才保存。",
      parameters: z.toJSONSchema(prepareSchema, { io: "input", target: "draft-07" }),
      executionMode: "sequential",
      async execute(_id, params, signal, _onUpdate, executionContext) {
        const request = prepareSchema.parse(params);
        const details = await preparePackage(context, config, request, signal ?? new AbortController().signal, executionContext);
        return { content: [{ type: "text", text: JSON.stringify(details, null, 2) }], details };
      },
    }];
  },
};

export default plugin;








