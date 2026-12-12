import { dirname } from "node:path";
import { writeAtomic } from "@solodrama/file";
import type { ToolContext } from "@solodrama/tools-scaffold/runtime";
import { batchStateSchema, type BatchConfig, type BatchState } from "./types";
import { normalizeWorkflowKey } from "./workflowKeys";

// ACT: 保留旧状态路径，避免已启动批次因插件更名而丢失断点。
export const batchStatePath = ".solodrama/tiktokDramaCenter/batch.json";

const locks = new Map<string, Promise<void>>();

export async function withBatchLock<T>(context: ToolContext, action: () => Promise<T>): Promise<T> {
  const key = await context.resolvePath(batchStatePath);
  const previous = locks.get(key) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>(resolve => { release = resolve; });
  const tail = previous.then(() => current);
  locks.set(key, tail);
  await previous;
  try {
    return await action();
  } finally {
    release();
    if (locks.get(key) === tail) locks.delete(key);
  }
}

export async function loadBatchState(context: ToolContext): Promise<BatchState | undefined> {
  const absolute = await context.resolvePath(batchStatePath, true);
  try {
    await context.files.access(absolute, true);
  } catch {
    return undefined;
  }
  const state = batchStateSchema.parse(JSON.parse((await context.files.readFile(absolute, true, { maxBytes: 32 * 1024 * 1024 })).toString("utf8")));
  return {
    ...state,
    config: {
      ...state.config,
      textToImageModel: normalizeWorkflowKey(state.config.textToImageModel),
      imageEditModel: normalizeWorkflowKey(state.config.imageEditModel),
      videoModel: normalizeWorkflowKey(state.config.videoModel),
    },
  };
}

export async function saveBatchState(context: ToolContext, state: BatchState) {
  const absolute = await context.resolvePath(batchStatePath);
  await context.files.mkdir(dirname(absolute), true);
  const parsed = batchStateSchema.parse({ ...state, updatedAt: Date.now() });
  await writeAtomic(absolute, `${JSON.stringify(parsed, null, 2)}\n`);
  return parsed;
}

export function createBatchState(config: BatchConfig): BatchState {
  const now = Date.now();
  const root = config.outputDirectory.replaceAll("\\", "/").replace(/\/+$/, "");
  return {
    version: 1,
    id: crypto.randomUUID(),
    status: "ready",
    config,
    currentIndex: 0,
    dramas: Array.from({ length: config.dramaCount }, (_, index) => ({
      index: index + 1,
      id: crypto.randomUUID(),
      title: "",
      slug: "",
      directory: `${root}/${String(index + 1).padStart(3, "0")}`,
      status: "pending",
      updatedAt: now,
    })),
    createdAt: now,
    updatedAt: now,
  };
}

export async function editBatchState(context: ToolContext, edit: (state: BatchState) => void | Promise<void>) {
  return withBatchLock(context, async () => {
    const state = await loadBatchState(context);
    if (!state) throw new Error("短剧流水线批次尚未创建");
    await edit(state);
    return saveBatchState(context, state);
  });
}

export async function requireBatchState(context: ToolContext) {
  const state = await loadBatchState(context);
  if (!state) throw new Error("短剧流水线批次尚未创建，请先启动流水线");
  return state;
}
