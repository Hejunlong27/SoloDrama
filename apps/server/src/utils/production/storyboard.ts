import { createHash, randomUUID } from "node:crypto";
import { dirname } from "node:path";
import { mkdir, readFile } from "@solodrama/file";
import type { ProductionAsset, ProductionStoryboardCell, ProductionStoryboardSheet } from "@solodrama/production";
import { createWorkspaceFfmpeg } from "@/utils/ffmpeg";
import { resolveWorkspacePath } from "@/utils/workspace/files";
import { loadProduction, mutateProduction } from "./store";

function invalid(message: string, status = 400): never {
  throw Object.assign(new Error(message), { status });
}

function episodeShots(document: Awaited<ReturnType<typeof loadProduction>>, episodeId: string) {
  const episode = document.episodes.find(item => item.id === episodeId) ?? invalid("分集不存在", 404);
  return {
    episode,
    shots: episode.scenes
      .slice()
      .sort((left, right) => left.number - right.number)
      .flatMap(scene => scene.shots.slice().sort((left, right) => left.number - right.number)),
  };
}

function storyboardDimensions(gridSize: 9 | 25) {
  // ACT: 9 宫格使用 1080p 作为轻量参考，25 宫格使用 4K 执行图。
  return gridSize === 9 ? { width: 1920, height: 1080 } : { width: 3840, height: 2160 };
}
export async function createStoryboardSheet(cwd: string, expectedRevision: number, episodeId: string, gridSize: 9 | 25 = 25) {
  const gridRows = gridSize === 9 ? 3 : 5;
  const gridColumns = gridSize === 9 ? 3 : 5;
  const gridCells = gridRows * gridColumns;
  const document = await loadProduction(cwd);
  const { shots } = episodeShots(document, episodeId);
  if (!shots.length) invalid("当前分集没有可生成分镜的镜头", 409);
  const assigned = new Set(document.storyboardSheets
    .filter(sheet => sheet.episodeId === episodeId && sheet.rows === gridRows && sheet.columns === gridColumns)
    .flatMap(sheet => sheet.shotIds));
  const pending = shots.filter(shot => !assigned.has(shot.id)).slice(0, gridCells);
  if (!pending.length) return document;
  const dimensions = storyboardDimensions(gridSize);
  const index = Math.max(0, ...document.storyboardSheets.filter(sheet => sheet.episodeId === episodeId).map(sheet => sheet.index)) + 1;
  return mutateProduction(cwd, expectedRevision, "storyboard:sheet:create", latest => {
    latest.storyboardSheets.push({
      id: randomUUID(),
      episodeId,
      index,
      status: "draft",
      width: dimensions.width,
      height: dimensions.height,
      rows: gridRows,
      columns: gridColumns,
      prompt: "",
      shotIds: pending.map(shot => shot.id),
      cells: pending.map((shot, cellIndex) => {
        const column = cellIndex % gridColumns;
        const row = Math.floor(cellIndex / gridColumns);
        const left = Math.round(column * dimensions.width / gridColumns);
        const right = Math.round((column + 1) * dimensions.width / gridColumns);
        const top = Math.round(row * dimensions.height / gridRows);
        const bottom = Math.round((row + 1) * dimensions.height / gridRows);
        return {
          id: randomUUID(), index: cellIndex, row, column, shotId: shot.id, confirmed: false,
          crop: { x: left, y: top, width: right - left, height: bottom - top },
          createdAt: Date.now(), updatedAt: Date.now(),
        };
      }),
      confirmed: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  });
}

async function probeImageDimensions(cwd: string, path: string) {
  const ffmpeg = await createWorkspaceFfmpeg(cwd);
  const value = await new Promise<Record<string, unknown>>((resolve, reject) => {
    ffmpeg.ffprobe(path, (error, metadata) => error ? reject(error) : resolve(metadata as unknown as Record<string, unknown>));
  });
  const streams = Array.isArray(value.streams) ? value.streams as Record<string, unknown>[] : [];
  const stream = streams.find(item => Number(item.width) > 0 && Number(item.height) > 0);
  const width = Number(stream?.width);
  const height = Number(stream?.height);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) invalid("分镜总图尺寸无效", 409);
  return { width, height };
}

async function cropImage(cwd: string, input: string, output: string, crop: ProductionStoryboardCell["crop"]) {
  const ffmpeg = await createWorkspaceFfmpeg(cwd);
  await new Promise<void>((resolve, reject) => {
    ffmpeg(input)
      .videoFilters(`crop=${crop.width}:${crop.height}:${crop.x}:${crop.y}`)
      .outputOptions(["-frames:v", "1", "-y"])
      .output(output)
      .on("end", () => resolve())
      .on("error", reject)
      .run();
  });
}

// ACT: 分镜切片结果仍标记为内容确认；正式交付必须另走 QC 与 ApprovalEvent。
export async function sliceStoryboardSheet(cwd: string, expectedRevision: number, sheetId: string) {
  const document = await loadProduction(cwd);
  const sheet = document.storyboardSheets.find(item => item.id === sheetId) ?? invalid("分镜总图不存在", 404);
  if (!sheet.assetId) invalid("请先生成分镜总图", 409);
  const sourceAsset = document.assets.find(item => item.id === sheet.assetId);
  if (!sourceAsset || sourceAsset.type !== "image") invalid("分镜总图素材不存在", 409);
  const source = await resolveWorkspacePath(cwd, sourceAsset.path);
  const dimensions = await probeImageDimensions(cwd, source.path);
  const now = Date.now();
  const gridRows = sheet.rows;
  const gridColumns = sheet.columns;
  const gridCells = gridRows * gridColumns;
  const prepared = Array.from({ length: gridCells }, (_, index) => {
    const column = index % gridColumns;
    const row = Math.floor(index / gridColumns);
    const left = Math.round(column * dimensions.width / gridColumns);
    const right = Math.round((column + 1) * dimensions.width / gridColumns);
    const top = Math.round(row * dimensions.height / gridRows);
    const bottom = Math.round((row + 1) * dimensions.height / gridRows);
    const existing = sheet.cells.find(cell => cell.index === index);
    const shotId = sheet.shotIds[index] ?? existing?.shotId;
    const outputPath = `assets/production/storyboardTiles/${sheet.id}/${String(index + 1).padStart(2, "0")}.png`;
    return {
      cell: {
        id: existing?.id ?? randomUUID(), index, row, column, ...(shotId ? { shotId } : {}), confirmed: true,
        crop: { x: left, y: top, width: right - left, height: bottom - top }, createdAt: existing?.createdAt ?? now, updatedAt: now,
      } satisfies ProductionStoryboardCell,
      outputPath,
    };
  });
  const outputs: Array<(typeof prepared)[number] & { hash: string }> = [];
  for (const item of prepared.filter(candidate => candidate.cell.shotId)) {
    const output = await resolveWorkspacePath(cwd, item.outputPath, true);
    await mkdir(dirname(output.path), { recursive: true });
    await cropImage(cwd, source.path, output.path, item.cell.crop);
    const hash = createHash("sha256").update(await readFile(output.path)).digest("hex");
    outputs.push({ ...item, hash });
  }
  const outputByIndex = new Map(outputs.map(item => [item.cell.index, item]));
  return mutateProduction(cwd, expectedRevision, "storyboard:sheet:slice", latest => {
    const target = latest.storyboardSheets.find(item => item.id === sheetId) ?? invalid("分镜总图不存在", 404);
    const cells: ProductionStoryboardCell[] = [];
    for (const item of prepared) {
      const output = outputByIndex.get(item.cell.index);
      if (!output) {
        cells.push({ ...item.cell, updatedAt: now });
        continue;
      }
      let asset = latest.assets.find(candidate => candidate.path === output.outputPath && candidate.type === "image");
      if (!asset) {
        asset = {
          id: randomUUID(), type: "image", path: output.outputPath, mimeType: "image/png",
          name: `分镜格 ${String(item.cell.index + 1).padStart(2, "0")}.png`, version: 1, confirmed: true,
          metadata: { storyboardSheetId: sheetId, storyboardCellIndex: item.cell.index, sourceAssetId: sourceAsset.id },
          createdAt: now,
        } satisfies ProductionAsset;
        latest.assets.push(asset);
      }
      asset.sourceTaskId = sourceAsset.sourceTaskId;
      asset.confirmed = true;
      asset.metadata = { ...asset.metadata, storyboardSheetId: sheetId, storyboardCellIndex: item.cell.index, sourceAssetId: sourceAsset.id, sourceHash: output.hash };
      cells.push({ ...item.cell, assetId: asset.id });
      const shot = latest.episodes.flatMap(episode => episode.scenes).flatMap(scene => scene.shots).find(candidate => candidate.id === item.cell.shotId);
      if (shot) {
        shot.firstFrameAssetId = asset.id;
        shot.firstFrameSource = "storyboardSheet";
        shot.firstFrameLocked = true;
        shot.firstFrameSourceHash = output.hash;
        shot.storyboardSheetId = sheetId;
        shot.storyboardCellIndex = item.cell.index;
        shot.updatedAt = now;
        shot.revision += 1;
      }
    }
    target.width = dimensions.width;
    target.height = dimensions.height;
    target.cells = cells;
    target.status = "completed";
    target.confirmed = true;
    target.updatedAt = now;
  });
}
