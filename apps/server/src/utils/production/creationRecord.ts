import { createHash } from "node:crypto";
import { basename, extname } from "node:path";
import { readFile } from "@solodrama/file";
import type { ProductionAsset, ProductionDocument } from "@solodrama/production";
import { zip } from "fflate";
import { resolveWorkspacePath } from "@/utils/workspace/files";
import { loadProduction } from "./store";

const maxBytes = 1024 * 1024 * 1024;

function safeName(value: string) {
  return value.replace(/[<>:"/\\|?*\u0000-\u001f\u007f-\u009f]/g, "_").replace(/[. ]+$/g, "").trim().slice(0, 120) || "file";
}

function assetKind(asset: ProductionAsset) {
  const role = typeof asset.metadata?.role === "string" ? asset.metadata.role : "";
  if (role === "storyboard") return "storyboards";
  if (role === "shotVideo") return "videos";
  if (asset.type === "video") return "videos";
  return "references";
}

export async function exportCreationRecord(cwd: string) {
  const document = await loadProduction(cwd);
  const files: Record<string, Uint8Array> = Object.create(null);
  const hashes = new Map<string, { path: string; sha256: string; bytes: number }>();
  const used = new Set<string>();
  const exportAsset = async (asset: ProductionAsset) => {
    if (hashes.has(asset.id)) return hashes.get(asset.id)!;
    const source = await resolveWorkspacePath(cwd, asset.path);
    const bytes = await readFile(source.path);
    const directory = `media/${assetKind(asset)}`;
    let path = `${directory}/${asset.id.slice(0, 8)}-${safeName(basename(asset.path) || asset.id)}`;
    for (let index = 2; used.has(path); index++) path = `${directory}/${asset.id.slice(0, 8)}-${index}-${safeName(basename(asset.path) || asset.id)}`;
    used.add(path);
    files[path] = bytes;
    const result = { path, sha256: createHash("sha256").update(bytes).digest("hex"), bytes: bytes.byteLength };
    hashes.set(asset.id, result);
    return result;
  };
  const assetById = new Map(document.assets.map(asset => [asset.id, asset]));
  const assetItems = [
    ...document.characters.map(item => ({ kind: "character", item })),
    ...document.locations.map(item => ({ kind: "location", item })),
    ...document.props.map(item => ({ kind: "prop", item })),
  ];
  const assets = [];
  for (const { kind, item } of assetItems) {
    const referenceFiles = [];
    for (const reference of item.referenceImages) {
      const asset = assetById.get(reference.assetId);
      if (!asset) continue;
      const file = await exportAsset(asset);
      referenceFiles.push({ assetId: asset.id, kind: reference.kind, confirmed: reference.confirmed, ...file });
    }
    const variants = [];
    for (const variant of item.variants ?? []) {
      const asset = variant.assetId ? assetById.get(variant.assetId) : undefined;
      variants.push({ name: variant.name, prompt: variant.prompt, confirmed: variant.confirmed, output: asset ? await exportAsset(asset) : undefined });
    }
    if (item.masterImageAssetId && !referenceFiles.some(file => file.assetId === item.masterImageAssetId)) {
      const asset = assetById.get(item.masterImageAssetId);
      if (asset) referenceFiles.push({ assetId: asset.id, kind: "master", confirmed: asset.confirmed, ...(await exportAsset(asset)) });
    }
    assets.push({
      kind, id: item.id, name: item.name, description: item.description,
      masterImageAssetId: item.masterImageAssetId, referenceFiles, variants,
    });
  }

  const shots = [];
  for (const episode of document.episodes) {
    for (const scene of episode.scenes) {
      for (const shot of scene.shots) {
        const referenceIds = [
          ...(shot.storyboardAssetId ? [shot.storyboardAssetId] : []),
          ...shot.characterIds.flatMap(id => document.characters.find(item => item.id === id)?.referenceImages.map(reference => reference.assetId) ?? []),
          ...(scene.locationId ? document.locations.find(item => item.id === scene.locationId)?.referenceImages.map(reference => reference.assetId) ?? [] : []),
          ...shot.propIds.flatMap(id => document.props.find(item => item.id === id)?.referenceImages.map(reference => reference.assetId) ?? []),
        ].filter((id, index, list) => list.indexOf(id) === index);
        const references = [];
        for (const id of referenceIds) {
          const asset = assetById.get(id);
          if (asset) references.push({ assetId: id, type: asset.type, ...(await exportAsset(asset)) });
        }
        const take = shot.takes.find(item => item.id === shot.selectedTakeId) ?? shot.takes.find(item => item.outputAssetId);
        const outputAsset = take?.outputAssetId ? assetById.get(take.outputAssetId) : undefined;
        shots.push({
          episode: episode.number, episodeTitle: episode.title, scene: scene.number, sceneTitle: scene.title,
          shotId: shot.id, number: shot.number, title: shot.title, duration: shot.duration,
          cast: shot.characterIds.flatMap(id => document.characters.find(item => item.id === id)?.name ?? []),
          props: shot.propIds.flatMap(id => document.props.find(item => item.id === id)?.name ?? []),
          boardPrompt: shot.firstFramePrompt,
          videoPrompt: take?.prompt || shot.h3VideoPrompt || shot.happywanVideoPrompt || shot.videoPrompt,
          negativePrompt: take?.negativePrompt ?? "",
          references,
          output: outputAsset ? await exportAsset(outputAsset) : undefined,
          providerId: take?.providerId, modelId: take?.modelId, taskId: take?.taskId,
        });
      }
    }
  }

  const record = {
    spec: "solodrama-ai-creation-record/1",
    project: { id: document.id, name: document.name, description: document.description, updatedAt: document.updatedAt },
    creationContext: document.creationContext ?? { source: "manual", styleLock: "", negativePrompt: "", delivery: {} },
    forwardOrder: ["script", "assets", "storyboard", "videoPrompt", "video"],
    script: { synopsis: document.synopsis, world: document.world, storyIdea: document.storyIdea, episodes: document.episodes.map(episode => ({ number: episode.number, title: episode.title, synopsis: episode.synopsis, script: episode.script })) },
    assets,
    shots,
    provenance: {
      sources: document.sources,
      generationJobs: document.generationJobs,
      episodeVideoJobs: document.episodeVideoJobs,
    },
    exportedAt: Date.now(),
  };
  files["aiCreationRecord.json"] = new TextEncoder().encode(`${JSON.stringify(record, null, 2)}\n`);
  const markdown = creationMarkdown(record);
  files["aiCreationRecord.md"] = new TextEncoder().encode(markdown);
  files["aiCreationRecord.csv"] = new TextEncoder().encode(creationCsv(record));
  const totalBytes = Object.values(files).reduce((sum, bytes) => sum + bytes.byteLength, 0);
  if (totalBytes > maxBytes) throw Object.assign(new Error("AI 创作记录超过 1 GB，无法打包"), { status: 413 });
  const bytes = await new Promise<Uint8Array>((resolve, reject) => zip(files, { level: 1 }, (error, data) => error ? reject(error) : resolve(data)));
  return { bytes, filename: `${safeName(document.name)}-AI创作记录.zip` };
}

function creationMarkdown(record: Record<string, unknown>) {
  const assets = Array.isArray(record.assets) ? record.assets as Array<Record<string, unknown>> : [];
  const shots = Array.isArray(record.shots) ? record.shots as Array<Record<string, unknown>> : [];
  const project = record.project as Record<string, unknown>;
  const context = record.creationContext as Record<string, unknown>;
  const lines = [`# ${project?.name || "SoloDrama"} · AI 创作记录`, "", `- 项目 ID：${project?.id || ""}`, `- 导出时间：${new Date(Number(record.exportedAt)).toISOString()}`, `- 创作包来源：${context?.source || ""}`, `- 风格锁定：${context?.styleLock || ""}`, `- 负向约束：${context?.negativePrompt || ""}`, "", "## 正向创作顺序", "", "剧本 → 资产参考图与提示词 → 分镜参考图与分镜提示词 → 视频提示词 → 视频片段", "", "## 资产创作", ""];
  for (const item of assets) {
    lines.push(`### ${item.kind} · ${item.name}`, "", `- 实体 ID：${item.id}`, `- 描述：${item.description || ""}`);
    for (const variant of Array.isArray(item.variants) ? item.variants as Array<Record<string, unknown>> : []) lines.push("", `#### ${variant.name || "变体"}`, "", String(variant.prompt || ""), ...(variant.output ? ["", `输出：${(variant.output as Record<string, unknown>).path}`] : []));
    for (const file of Array.isArray(item.referenceFiles) ? item.referenceFiles as Array<Record<string, unknown>> : []) lines.push(`- 参考图：${file.path} · SHA-256 ${file.sha256}`);
  }
  lines.push("", "## 分镜与视频创作", "");
  for (const shot of shots) {
    lines.push(`### 第${shot.episode}集 · 镜头${shot.number} · ${shot.title}`, "", `- 时长：${shot.duration} 秒`, `- 出场角色：${Array.isArray(shot.cast) ? shot.cast.join("、") : ""}`, "", "#### 分镜提示词", "", String(shot.boardPrompt || ""), "", "#### 视频提示词", "", String(shot.videoPrompt || ""));
    for (const file of Array.isArray(shot.references) ? shot.references as Array<Record<string, unknown>> : []) lines.push(`- 参考图：${file.path} · SHA-256 ${file.sha256}`);
    if (shot.output) lines.push(`- 视频片段：${(shot.output as Record<string, unknown>).path} · SHA-256 ${(shot.output as Record<string, unknown>).sha256}`);
    lines.push("");
  }
  return `${lines.join("\n").trim()}\n`;
}

function creationCsv(record: Record<string, unknown>) {
  const escape = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  const rows = [["stage", "type", "name", "prompt", "referenceFiles", "outputFiles", "providerId", "modelId", "sha256"].map(escape).join(",")];
  for (const item of Array.isArray(record.assets) ? record.assets as Array<Record<string, unknown>> : []) {
    for (const variant of Array.isArray(item.variants) ? item.variants as Array<Record<string, unknown>> : []) {
      rows.push([item.kind, item.name, variant.name, variant.prompt, "", variant.output ? (variant.output as Record<string, unknown>).path : "", "", "", variant.output ? (variant.output as Record<string, unknown>).sha256 : ""].map(escape).join(","));
    }
  }
  for (const shot of Array.isArray(record.shots) ? record.shots as Array<Record<string, unknown>> : []) {
    const references = Array.isArray(shot.references) ? (shot.references as Array<Record<string, unknown>>).map(file => file.path).join(" | ") : "";
    rows.push(["storyboard-video", `第${shot.episode}集镜头${shot.number}`, shot.title, shot.videoPrompt, references, shot.output ? (shot.output as Record<string, unknown>).path : "", shot.providerId, shot.modelId, shot.output ? (shot.output as Record<string, unknown>).sha256 : ""].map(escape).join(","));
  }
  return `${rows.join("\n")}\n`;
}
