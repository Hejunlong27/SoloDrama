import { createHash } from "node:crypto";
import { readFile, writeAtomic } from "@solodrama/file";
import { dirname, extname } from "node:path";
import { z } from "zod";
import type { ProductionAsset, ProductionDocument, ProductionEpisode, ProductionShot } from "@solodrama/production";
import type { ToolContext, ToolPlugin } from "@solodrama/tools-scaffold/runtime";
import { captureReviewScreenshots } from "./capture";
import { generateShortDramaCover, planShortDramaCover } from "./coverDesign";
import { platformSpecs, resolvePlatform } from "./platforms";
import { normalizeCoverImage } from "./render";
import { createRightsStatementDocx, createTitleConfirmationDocx } from "./rights";
import {
  coverPlanRequestSchema,
  generateCoverSchema,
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
  rightsStatus: "provided" | "unsigned" | "verified";
  rightsEditablePath: string;
  titleConfirmationPath: string;
  titleConfirmationEditablePath: string;
  rawMaterials: RawMaterial[];
  spec: ReturnType<typeof resolvePlatform>;
  outputDirectory: string;
}) {
  const { context, tempRoot, document, capture, coverPath, width, height, rightsPath, rightsStatus, rightsEditablePath, titleConfirmationPath, titleConfirmationEditablePath, rawMaterials, spec, outputDirectory } = input;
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
  const aiEvidenceReady = aiFiles.length >= spec.aiEvidence.min && aiFiles.length <= spec.aiEvidence.max;
  const rawEvidenceReady = rawInfoFiles.length >= spec.rawEvidence.min && rawInfoFiles.length <= spec.rawEvidence.max;
  const countRequirementsReady = aiEvidenceReady && rawEvidenceReady;
  const rightsReady = spec.materialPolicy.rights !== "verified" || rightsStatus === "verified";
  const titleReady = spec.materialPolicy.titleConfirmation === "template";
  const requirementsReady = countRequirementsReady && rightsReady && titleReady;
  const missing = [
    aiEvidenceReady ? "" : `AI 创作记录截图需为 ${spec.aiEvidence.min}-${spec.aiEvidence.max} 张`,
    rawEvidenceReady ? "" : `原始文件信息截图需为 ${spec.rawEvidence.min}-${spec.rawEvidence.max} 张`,
    rightsReady ? "" : rightsStatus === "unsigned" ? "权利声明尚未签章" : "权利声明已提供但尚未核验",
    titleReady ? "" : "剧名确认书尚未签章或核验",
  ].filter(Boolean);
  const manifest = {
    version: 1,
    kind: "solodrama-short-drama-review-package",
    title: document.name,
    platform: spec.id,
    platformLabel: spec.label,
    cover: { status: "provided", path: finalPath(coverPath), width, height, aspect: "3:4", textRendering: "image-model-baked" },
    rights: { status: rightsStatus, path: finalPath(rightsPath), ...(rightsEditablePath ? { editablePath: finalPath(rightsEditablePath) } : {}) },
    titleConfirmation: { status: "unsigned", path: finalPath(titleConfirmationPath), editablePath: finalPath(titleConfirmationEditablePath) },
    aiCreation: { status: aiEvidenceReady ? "provided" : "missing", count: aiFiles.length, min: spec.aiEvidence.min, max: spec.aiEvidence.max, screenshots: aiFiles.map(file => ({ title: file.title, path: finalPath(file.path), width: file.width, height: file.height, bytes: file.bytes })) },
    rawMaterials: { status: rawEvidenceReady ? "provided" : "missing", files: rawMaterials.map(({ stagePath: _stagePath, previewText: _previewText, ...item }) => item), fileInfoScreenshots: rawInfoFiles.map(file => ({ title: file.title, path: finalPath(file.path), width: file.width, height: file.height, bytes: file.bytes })) },
    requirements: { ready: requirementsReady, missing, materialPolicy: spec.materialPolicy, aiEvidence: spec.aiEvidence, rawEvidence: spec.rawEvidence },
    verification: { cover: spec.coverVerification, counts: spec.countVerification, sources: spec.sources },
    generatedAt: new Date().toISOString(),
  };
  await writeJson(context, pathJoin(tempRoot, "review-package.json"), manifest);
  await writeJson(context, pathJoin(tempRoot, "平台规格.json"), spec);
  await writeText(context, pathJoin(tempRoot, "提审包清单.md"), `# 短剧提审包 · ${document.name}\n\n- 平台：${spec.label}\n- 剧壳：\`${coverPath}\`（${width}×${height}，3:4）\n- 权利声明：\`${rightsPath}\`（${rightsStatus === "provided" ? "用户提供" : "未签章模板"}）\n- AI 创作记录：${aiFiles.length} 张（要求 ${spec.aiEvidence.min}-${spec.aiEvidence.max} 张）\n- 原始资料：${rawMaterials.length} 个文件\n- 原始文件信息截图：${rawInfoFiles.length} 张（要求 ${spec.rawEvidence.min}-${spec.rawEvidence.max} 张）\n- 平台材料数量校验：${countRequirementsReady ? "通过" : "未通过，请按平台后台字段补齐"}\n- 正式材料门禁：${requirementsReady ? "通过" : "未通过（以 requirements.missing 为准）"}\n\n## 使用提醒\n\n- 封面由闭源模型直接生成标题与字体效果，插件只做尺寸归一化，不二次叠字；${spec.coverVerification}\n- ${spec.countVerification}\n- 权利声明仅生成模板或复制用户提供文件，不核验签章真实性。\n- 所有截图均经过非空内容与非空白像素检查，未使用空白界面或占位内容。\n`);
  await writeText(context, pathJoin(tempRoot, "README.md"), `# ${document.name} · 短剧提审包\n\n目录结构：\n\n- \`01-剧壳/\`\n- \`02-权利声明/\`\n- \`03-AI创作记录/\`\n- \`05-原始资料/\`\n\n先阅读 \`提审包清单.md\` 和 \`review-package.json\`。平台字段或像素要求发生变化时，以目标平台当前后台上传提示为准。\n`);
  return { manifest, requirementsReady, aiFiles, rawInfoFiles };
}

async function preparePackage(context: ToolContext, config: PluginConfig, request: PrepareRequest, signal: AbortSignal, executionContext: BrowserExecutionContext) {
  const document = await readProduction(context);
  const summary = summarizeProduction(document);
  if (!summary.ready) throw new Error(`当前 Production 数据不足以生成提审包：${summary.issues.join("；")}`);
  const spec = resolvePlatform(request.platform ?? config.defaultPlatform, config.coverWidth, config.coverHeight);
  const outputDirectory = request.outputDirectory ?? config.defaultOutputDirectory;
  await ensureUsableOutput(context, outputDirectory, request.overwrite);
  const title = request.title?.trim() || document.name;
  const screenshotLimit = request.screenshotLimit ?? config.screenshotLimit;
  const token = crypto.randomUUID();
  const tempRoot = pathJoin(workingRoot, `capture-${token}`);
  for (const directory of finalDirectories) await ensureDirectory(context, pathJoin(tempRoot, directory));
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
  const coverExtension = extname(request.coverPath) || ".png";
  const coverPath = pathJoin(tempRoot, "01-剧壳", `cover-${spec.width}x${spec.height}${coverExtension}`);
  await normalizeCoverImage(context, request.coverPath, coverPath, spec.width, spec.height, signal);
  const rightsStatus = request.rightsDocumentPath ? "provided" : "unsigned";
  const licenseeName = request.licenseeName ?? config.licenseeName;
  const licensorName = request.licensorName ?? config.licensorName;
  const contractName = request.contractName ?? config.contractName;
  const statementDate = request.statementDate ?? "";
  let rightsPath = "";
  let rightsEditablePath = "";
  if (request.rightsDocumentPath) {
    const extension = extname(request.rightsDocumentPath) || ".pdf";
    rightsPath = pathJoin(tempRoot, "02-权利声明", `权利声明（用户提供）${extension}`);
    await context.files.copyFile(await context.resolvePath(request.rightsDocumentPath, true), await context.resolvePath(rightsPath));
  } else {
    rightsPath = pathJoin(tempRoot, "02-权利声明", "权利声明（未签章）.docx");
    const bytes = createRightsStatementDocx({ title, licenseeName, licensorName, contractName, statementDate });
    await writeAtomic(await context.resolvePath(rightsPath), bytes);
    rightsEditablePath = pathJoin(tempRoot, "02-权利声明", "权利声明.md");
    await writeText(context, rightsEditablePath, `# 权利声明\n\n- 项目：${document.name}\n- 剧名：《${title}》\n- 甲方／发行方：${licenseeName || "【甲方／发行方名称】"}\n- 乙方／承制方：${licensorName || "【承制方名称】"}\n- 合同名称：${contractName || "【短剧承制合同名称】"}\n- 确认日期：${statementDate || "【　　　】年【　　】月【　　】日"}\n\n本公司${licensorName || "【承制方名称】"}与贵方已签署《${contractName || "【短剧承制合同名称】"}》，依约负责短剧的拍摄、制作等服务，并确认短剧成果不存在侵权、违法有害或违背公序良俗的内容；短剧成果的相关著作权及权益按双方协议归甲方永久独占所有。\n\n本声明自签章之日起生效并永久有效。未签章版本不构成已签署或已盖章文件。\n`);
  }
  const titleConfirmationPath = pathJoin(tempRoot, "01-剧壳", "剧名确认书（未签章）.docx");
  await writeAtomic(await context.resolvePath(titleConfirmationPath), createTitleConfirmationDocx({ projectName: document.name, title, licenseeName, licensorName, statementDate }));
  const titleConfirmationEditablePath = pathJoin(tempRoot, "01-剧壳", "剧名确认书.md");
  await writeText(context, titleConfirmationEditablePath, `# 剧名确认书\n\n- 项目名称：${document.name}\n- 确认剧名：《${title}》\n- 甲方／发行方：${licenseeName || "【甲方／发行方名称】"}\n- 乙方／承制方：${licensorName || "【承制方名称】"}\n- 确认日期：${statementDate || "【　　　】年【　　】月【　　】日"}\n\n双方确认上述剧名为本项目用于提审及上线申报的剧名，信息真实、准确，并同意以该版本提交平台审核。后续如变更剧名，应重新确认并更新提审资料。\n\n（甲方签章）（乙方签章）\n`);
  const docs = await writePackageDocuments({ context, tempRoot, document, capture, coverPath, width: spec.width, height: spec.height, rightsPath, rightsStatus, rightsEditablePath, titleConfirmationPath, titleConfirmationEditablePath, rawMaterials, spec, outputDirectory });
  await ensureUsableOutput(context, outputDirectory, request.overwrite);
  await copyDirectory(context, tempRoot, outputDirectory, new Set([".capture"]));
  const finalRoot = await context.resolvePath(outputDirectory, true);
  for (const required of [
    pathJoin(outputDirectory, "review-package.json"),
    pathJoin(outputDirectory, "提审包清单.md"),
    pathJoin(outputDirectory, "README.md"),
    pathJoin(outputDirectory, coverPath.slice(`${tempRoot}/`.length)),
    pathJoin(outputDirectory, rightsPath.slice(`${tempRoot}/`.length)),
    pathJoin(outputDirectory, titleConfirmationPath.slice(`${tempRoot}/`.length)),
    pathJoin(outputDirectory, titleConfirmationEditablePath.slice(`${tempRoot}/`.length)),
  ]) await context.files.access(await context.resolvePath(required, true), true);
  await removeOwnedTemp(context, tempRoot);
  return {
    outputDirectory,
    title,
    platform: spec.id,
    platformLabel: spec.label,
    cover: pathJoin(outputDirectory, coverPath.slice(`${tempRoot}/`.length)),
    rights: { status: rightsStatus, path: pathJoin(outputDirectory, rightsPath.slice(`${tempRoot}/`.length)), ...(rightsEditablePath ? { editablePath: pathJoin(outputDirectory, rightsEditablePath.slice(`${tempRoot}/`.length)) } : {}) },
    titleConfirmation: { path: pathJoin(outputDirectory, titleConfirmationPath.slice(`${tempRoot}/`.length)), editablePath: pathJoin(outputDirectory, titleConfirmationEditablePath.slice(`${tempRoot}/`.length)) },
    aiCreationScreenshots: docs.aiFiles.length,
    rawFileInfoScreenshots: docs.rawInfoFiles.length,
    rawMaterials: rawMaterials.length,
    requirementsReady: docs.requirementsReady,
    warnings: [
      spec.coverVerification,
      spec.countVerification,
      ...(rightsStatus === "unsigned" ? ["权利声明尚未签章，发行前需由承制方签署并盖章。"] : rightsStatus === "provided" ? ["权利声明由用户提供，尚未完成核验。"] : []),
      ...docs.manifest.requirements.missing,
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
      name: "planShortDramaCover",
      label: "规划短剧封面",
      description: "先确定语种、题材风格、人物与背景构图、标题位置和字体设计，再输出可直接提交给闭源图生图模型的完整封面提示词和参考图清单。该工具不生成图片、不添加文字。",
      parameters: z.toJSONSchema(coverPlanRequestSchema, { io: "input", target: "draft-07" }),
      async execute(_id, params, signal) {
        const request = coverPlanRequestSchema.parse(params);
        const details = await planShortDramaCover(context, config, request, signal);
        return { content: [{ type: "text", text: JSON.stringify(details, null, 2) }], details };
      },
    }, {
      name: "generateShortDramaCover",
      label: "闭源模型生成含字封面",
      description: "把已确认的封面方案交给闭源图片模型做图生图，标题、副标题、文字位置和字体效果必须由模型直接生成并烘焙进最终封面。插件不添加任何文字，只做尺寸归一化。",
      parameters: z.toJSONSchema(generateCoverSchema, { io: "input", target: "draft-07" }),
      promptSnippet: "先调用 planShortDramaCover 确认语种、构图、文字位置和字体设计；提交闭源模型前必须确认可能产生的未知费用。",
      executionMode: "sequential",
      async execute(_id, params, signal) {
        const request = generateCoverSchema.parse(params);
        const details = await generateShortDramaCover(context, config, request, signal);
        return { content: [{ type: "text", text: JSON.stringify(details, null, 2) }], details };
      },
    }, {
      name: "getReviewPackagePlatformSpecs",
      label: "读取提审包平台规格",
      description: "读取内置的 TikTok Drama Center、ReelShort、DramaBox、ShortMax 和通用 3:4 提审包预设，包括 3:4 封面尺寸、AI 创作过程截图和原始文件信息截图数量范围及查证边界。",
      parameters: z.toJSONSchema(inspectSchema, { io: "input", target: "draft-07" }),
      async execute(_id, params) {
        const request = inspectSchema.parse(params);
        const specs = request.platform ? [platformSpecs[request.platform]] : Object.values(platformSpecs);
        return { content: [{ type: "text", text: JSON.stringify({ specs, coverFlow: ["确认语种", "规划构图与文字位置", "确认字体设计", "闭源图生图生成含字封面", "3:4 尺寸归一化"] }, null, 2) }], details: { specs, coverFlow: ["确认语种", "规划构图与文字位置", "确认字体设计", "闭源图生图生成含字封面", "3:4 尺寸归一化"] } };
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
      description: "接收闭源模型直接生成的含字封面路径，只做 3:4 尺寸归一化；随后生成权利声明、4-20 张真实工作台 AI 创作记录截图、原始角色/场景/道具/剧本文档和 4-20 张文件信息截图。插件不添加封面文字。",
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
