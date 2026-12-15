import { dirname } from "node:path";
import { writeAtomic } from "@solodrama/file";
import type { ToolContext } from "@solodrama/tools-scaffold/runtime";
import type { BatchConfig, BatchState, DramaJob, DramaPlan } from "./types";

export type DramaLedgerEntry = {
  id: string;
  batchId: string;
  dramaIndex: number;
  title: string;
  themeId: string;
  language: "en" | "es" | "zh";
  episodeCount: number;
  episodeSeconds: number;
  totalDurationSeconds: number;
  startedAt: string | null;
  completedAt: string;
  gpuUsageSeconds: number;
  gpuUsageBasis: "wall-clock upper-bound";
  releaseStatus: "pending" | "archived" | "published";
  releasePath: string;
  localReleaseDirectory: string;
  releaseManifest: string;
  cost: { modelRequests: number | null; note: string };
};

export type DramaLedger = {
  version: 1;
  batchId: string;
  updatedAt: string;
  entries: DramaLedgerEntry[];
};

export const ledgerPath = ".solodrama/tiktokDramaCenter/ledger.json";
export const ledgerCsvPath = ".solodrama/tiktokDramaCenter/ledger.csv";
export const ledgerMarkdownPath = ".solodrama/tiktokDramaCenter/ledger.md";

async function writeLedgerFiles(context: ToolContext, ledger: DramaLedger) {
  const absolute = await context.resolvePath(ledgerPath);
  await context.files.mkdir(dirname(absolute), true);
  await writeAtomic(absolute, `${JSON.stringify(ledger, null, 2)}\n`);
  const columns = [
    "batch_id", "drama_index", "title", "theme_id", "language", "episode_count", "episode_seconds",
    "total_duration_seconds", "started_at", "completed_at", "gpu_usage_seconds", "gpu_usage_basis",
    "release_status", "release_path", "local_release_directory",
  ];
  const csvCell = (value: unknown) => `"${String(value ?? "").replaceAll("\"", "\"\"")}"`;
  const rows = ledger.entries.map(entry => [
    entry.batchId, entry.dramaIndex, entry.title, entry.themeId, entry.language, entry.episodeCount,
    entry.episodeSeconds, entry.totalDurationSeconds, entry.startedAt, entry.completedAt,
    entry.gpuUsageSeconds, entry.gpuUsageBasis, entry.releaseStatus, entry.releasePath, entry.localReleaseDirectory,
  ].map(csvCell).join(","));
  const csv = [columns.map(csvCell).join(","), ...rows].join("\n");
  await writeAtomic(await context.resolvePath(ledgerCsvPath), `\uFEFF${csv}\n`);
  const markdownCell = (value: unknown) => String(value ?? "").replaceAll("|", "\\|").replaceAll("\n", " ");
  const markdownRows = ledger.entries.map(entry => [
    entry.dramaIndex, entry.title, entry.themeId, entry.language, entry.episodeCount, entry.episodeSeconds,
    entry.totalDurationSeconds, entry.startedAt, entry.completedAt, entry.gpuUsageSeconds, entry.releaseStatus, entry.releasePath,
  ].map(markdownCell).join(" | "));
  await writeAtomic(await context.resolvePath(ledgerMarkdownPath), `# SoloDrama 短剧流水线台账\n\n- 批次：${ledger.batchId}\n- 更新时间：${ledger.updatedAt}\n\n| 序号 | 剧名 | 题材 | 语言 | 集数 | 单集秒数 | 总秒数 | 开始时间 | 完成时间 | GPU 秒数（上界） | 发行状态 | 归档路径 |\n| ---: | --- | --- | --- | ---: | ---: | ---: | --- | --- | ---: | --- | --- |\n${markdownRows.map(row => `| ${row} |`).join("\n")}\n\n> GPU 时长按该剧开始生产到网盘归档完成计算，是资源占用时间的上界。模型请求明细与供应商实际账单需后续接入。\n`);
}

export async function loadDramaLedger(context: ToolContext) {
  const absolute = await context.resolvePath(ledgerPath, true);
  try {
    await context.files.access(absolute, true);
    return JSON.parse((await context.files.readFile(absolute, true, { maxBytes: 16 * 1024 * 1024 })).toString("utf8")) as DramaLedger;
  } catch {
    return undefined;
  }
}

export async function recordDramaCompletion(
  context: ToolContext,
  state: BatchState,
  job: DramaJob,
  plan: DramaPlan,
  config: BatchConfig,
  archive: { remotePath: string; uploadedAt: number },
) {
  const ledger: DramaLedger = await loadDramaLedger(context) ?? { version: 1, batchId: state.id, updatedAt: new Date().toISOString(), entries: [] };
  const completedAt = new Date(archive.uploadedAt || Date.now()).toISOString();
  const startedAt = job.startedAt ? new Date(job.startedAt).toISOString() : null;
  const gpuUsageSeconds = job.startedAt ? Math.max(0, Math.round(((archive.uploadedAt || Date.now()) - job.startedAt) / 1000)) : 0;
  const totalDurationSeconds = Number(plan.episodes.reduce((sum, episode) => sum + episode.shots.reduce((episodeSum, shot) => episodeSum + shot.duration, 0), 0).toFixed(3));
  const entry: DramaLedgerEntry = {
    id: `${state.id}:${job.index}`,
    batchId: state.id,
    dramaIndex: job.index,
    title: plan.title,
    themeId: config.themeId,
    language: config.language,
    episodeCount: plan.episodes.length,
    episodeSeconds: config.episodeSeconds,
    totalDurationSeconds,
    startedAt,
    completedAt,
    gpuUsageSeconds,
    gpuUsageBasis: "wall-clock upper-bound",
    releaseStatus: "archived",
    releasePath: archive.remotePath,
    localReleaseDirectory: `${job.directory}/09-发行`,
    releaseManifest: `${job.directory}/09-发行/release-manifest.json`,
    cost: {
      modelRequests: null,
      note: "GPU 时长为该剧生产开始至网盘归档完成的上界；模型请求明细由后续成本接入补充。",
    },
  };
  ledger.batchId = state.id;
  ledger.updatedAt = new Date().toISOString();
  ledger.entries = [...ledger.entries.filter(item => item.id !== entry.id), entry].sort((left, right) => left.dramaIndex - right.dramaIndex);
  await writeLedgerFiles(context, ledger);
  return entry;
}
