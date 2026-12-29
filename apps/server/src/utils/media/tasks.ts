import { createHash } from "node:crypto";
import { dirname, join, relative } from "node:path";
import { lstat, mkdir, readFile, readdir, realpath, writeAtomic } from "@solodrama/file";
import type { ProviderTaskData } from "@solodrama/providers";
import { classifyProviderError } from "@solodrama/providers/errors";
import type { GeneratedMedia, MediaGenerationRequest } from "@solodrama/tools-scaffold/runtime";
import type { AuthIdentity } from "@solodrama/multi-tenant-auth";
import type { ModelOutcome } from "@solodrama/multi-tenant-gateway/types";
import { audioGenerationSchema, imageGenerationSchema, videoGenerationSchema } from "@/utils/media/schemas";
import { z } from "zod";
import { error, errorFromCause, success } from "@/lib/responseFormat";
import { projectBudgetCurrencySchema, projectBudgetDecimalAmountSchema } from "@solodrama/production";
import conf from "@/utils/conf";
import { generateMedia, getMediaPrice, isMediaNotSubmitted, type MediaGenerationCheckpoint } from "@/utils/media/generation";
import { lockWorkspaceFiles, resolveWorkspacePath } from "@/utils/workspace/files";
import { modelGateway } from "@/utils/multiTenant/gateway";
import { readPriceReference } from "@/utils/media/priceReference";
import {
  createMediaTaskProjectBudget,
  ensureMediaTaskProjectBudget,
  mediaBudgetAttachmentSchema,
  mediaBudgetAttachmentFromTaskBudget,
  mediaTaskChargeReceiptSchema,
  mediaTaskProjectBudgetSchema,
  releaseMediaTaskProjectBudget,
  settleMediaTaskProjectBudget,
  type MediaBudgetAttachment,
  type MediaTaskChargeReceipt,
  type MediaTaskProjectBudget,
} from "./budget";

const maxRecordSize = 16 * 1024 * 1024;
const maxBlobSize = 140 * 1024 * 1024;
const mediaTypeSchema = z.enum(["image", "video", "audio"]);
const relativePathSchema = z.string().min(1).max(4096).refine(value => !/^[\\/]|[:\u0000-\u001f]/.test(value)
  && value.split(/[\\/]/).every(part => part && part !== "." && part !== ".."));
const hashSchema = z.string().regex(/^[a-f0-9]{64}$/);
const mediaSchema = z.strictObject({ path: relativePathSchema, mimeType: z.string().min(1).max(256), mediaType: mediaTypeSchema });
const checkpointSchema = z.strictObject({
  submissionState: z.enum(["submitting", "submitted", "accepted", "unknown"]).optional(),
  providerData: z.record(z.string(), z.json()).optional(),
  assets: z.array(z.strictObject({
    type: z.literal("url"), mediaType: mediaTypeSchema, url: z.string().regex(/^https?:\/\//i),
    mimeType: z.string().optional(), name: z.string().optional(),
  })).optional(),
  assetCount: z.number().int().positive().optional(),
  files: z.array(mediaSchema.extend({ index: z.number().int().nonnegative(), hash: hashSchema })).optional(),
});
const blobSchema = z.strictObject({
  path: z.array(z.union([z.string(), z.number().int().nonnegative()])).min(1).max(32),
  hash: hashSchema, size: z.number().int().positive().max(maxBlobSize),
});
const requestSchemas = { image: imageGenerationSchema, video: videoGenerationSchema, audio: audioGenerationSchema };
const recordSchema = z.strictObject({
  version: z.literal(1), taskId: z.uuid(), cwd: z.string().min(1).max(4096),
  mediaType: mediaTypeSchema.optional(),
  request: z.union([imageGenerationSchema, videoGenerationSchema, audioGenerationSchema]).optional(),
  nodeId: z.string().min(1).max(512).optional(), canvasPath: relativePathSchema.optional(),
  ownerUserId: z.uuid().optional(), modelRouteCipher: z.string().min(1).max(8 * 1024 * 1024).optional(),
  chargeId: z.string().min(1).max(128).optional(),
  chargeStatus: z.enum(["settled", "released", "pendingReview"]).optional(),
  quote: z.object({
    price: z.string().max(256), tips: z.string().max(2000), capturedAt: z.number().finite().nonnegative(),
    amount: projectBudgetDecimalAmountSchema.optional(), currency: projectBudgetCurrencySchema.optional(),
  }).optional(),
  quoteError: z.string().max(2000).optional(),
  chargeReceipt: mediaTaskChargeReceiptSchema.optional(),
  projectBudget: mediaTaskProjectBudgetSchema.optional(),
  state: z.enum(["running", "interrupted", "succeeded", "failed", "cancelled"]),
  createdAt: z.number().finite().nonnegative(), updatedAt: z.number().finite().nonnegative(),
  checkpoint: checkpointSchema,
  blobs: z.array(blobSchema).optional(),
  result: z.strictObject({
    code: z.number().int(), data: z.array(mediaSchema).nullable(), message: z.string(),
    providerCode: z.string().optional(), upstreamCode: z.string().optional(), retryable: z.boolean().optional(),
  }).optional(),
}).superRefine((record, context) => {
  const issue = (message: string) => context.addIssue({ code: "custom", message });
  if (!record.request || !record.mediaType) {
    if (record.state !== "cancelled" || record.request || record.mediaType) issue("任务缺少生成请求");
  } else if (!requestSchemas[record.mediaType].safeParse(record.request).success) issue("任务生成请求无效");
  if (record.state === "running" ? record.result !== undefined : record.result === undefined) issue("任务状态与结果不一致");
  if (record.state === "succeeded" && (record.result?.code !== 200 || !record.result.data?.length)) issue("任务成功结果无效");
  if (record.result && record.state !== "succeeded" && (record.result.code === 200 || record.result.data !== null)) issue("任务错误结果无效");
  const { assetCount, assets, files } = record.checkpoint;
  if (assets && (assetCount !== assets.length || assets.some(asset => asset.mediaType !== record.mediaType))) issue("任务媒体结果无效");
  if (files?.length && (assetCount === undefined || new Set(files.map(file => file.index)).size !== files.length
    || files.some(file => file.index >= assetCount || file.mediaType !== record.mediaType))) issue("任务文件索引无效");
  if (record.result?.data?.some(file => file.mediaType !== record.mediaType)) issue("任务结果类型无效");
  if (record.blobs?.length && (!record.checkpoint.providerData || new Set(record.blobs.map(blob => JSON.stringify(blob.path))).size !== record.blobs.length)) issue("任务媒体引用无效");
});

type TaskRecord = Omit<z.infer<typeof recordSchema>, "blobs" | "checkpoint"> & { checkpoint: MediaGenerationCheckpoint };
type BlobReference = z.infer<typeof blobSchema>;
type MediaTask = {
  key: string;
  record: TaskRecord;
  blobs: BlobReference[];
  prepared?: { source: ProviderTaskData; data: ProviderTaskData; blobs: BlobReference[] };
  active: boolean;
  controller?: AbortController;
  settledAt?: number;
  persistenceError?: unknown;
  completion?: Promise<void>;
  chargeFinalized?: boolean;
};
type TaskOwner = { nodeId?: string; canvasPath?: string; projectBudget?: MediaBudgetAttachment };

// ACT: 单进程最多 1000 个执行中任务；磁盘记录保留，结束后只释放五分钟未用的内存缓存。
const tasks = new Map<string, MediaTask>();
const operations = new Map<string, Promise<void>>();
let activeCount = 0;

function invalid(message: string, status = 400, code?: string): never { throw Object.assign(new Error(message), { status, ...(code ? { code } : {}) }); }
function requireOwner(owner?: AuthIdentity | null) {
  if (modelGateway.enabled() && !owner) invalid("请先登录 SoloDrama", 401);
}
function assertOwner(task: MediaTask, owner?: AuthIdentity | null) {
  if (owner?.role === "admin") return;
  if (task.record.ownerUserId ? owner?.role !== "user" || task.record.ownerUserId !== owner.id : owner?.role === "user") {
    invalid("只能访问当前账号的媒体任务", 403);
  }
}
function identity(value: string) { return process.platform === "win32" ? value.toLowerCase() : value; }
function taskPath(cwd: string, taskId: string) {
  z.uuid().parse(taskId);
  return join(dirname(conf.path), "mediaTasks", `workspace${createHash("sha256").update(identity(cwd)).digest("hex")}`, `task${taskId.replaceAll("-", "").toLowerCase()}.json`);
}
function serialize(value: unknown) {
  return JSON.stringify(value, (_key, item) => item && typeof item === "object" && !Array.isArray(item)
    ? Object.fromEntries(Object.entries(item).sort(([left], [right]) => left.localeCompare(right))) : item);
}
async function locked<T>(key: string, action: () => Promise<T>): Promise<T> {
  const next = (operations.get(key) ?? Promise.resolve()).then(action);
  // 队列只释放前一操作的占位；其错误仍由对应调用方接收。
  const tail = next.then(() => {}, () => {});
  operations.set(key, tail);
  try { return await next; }
  finally { if (operations.get(key) === tail) operations.delete(key); }
}
async function privateDirectory(path: string, create: boolean) {
  for (const folder of [dirname(path), path]) {
    let info = await lstat(folder).catch((cause: NodeJS.ErrnoException) => { if (cause.code === "ENOENT") return null; throw cause; });
    if (!info && create) {
      await mkdir(folder, { mode: 0o700 }).catch((cause: NodeJS.ErrnoException) => { if (cause.code !== "EEXIST") throw cause; });
      info = await lstat(folder);
    }
    if (!info) return false;
    if (!info.isDirectory() || info.isSymbolicLink()) invalid("任务数据目录不能是文件或符号链接", 403);
  }
  return true;
}
async function readPrivateFile(path: string, maxSize: number) {
  const info = await lstat(path);
  if (!info.isFile() || info.isSymbolicLink() || info.size > maxSize) invalid("任务记录或媒体文件无效");
  const bytes = await readFile(path);
  if (bytes.length > maxSize) invalid("任务记录或媒体文件过大");
  return bytes;
}

async function prepareBlobs(task: MediaTask) {
  const data = task.record.checkpoint.providerData;
  if (!data) { task.prepared = undefined; task.blobs = []; return { data, blobs: [] as BlobReference[] }; }
  if (task.blobs.length) return { data, blobs: task.blobs };
  if (task.prepared?.source === data) return task.prepared;
  const blobs: BlobReference[] = [];
  async function copy(value: ProviderTaskData[string], path: BlobReference["path"]): Promise<ProviderTaskData[string]> {
    if (typeof value === "string" && value.length > 4096 && /^data:(?:image|audio|video)\/[^,]*;base64,/i.test(value)) {
      const size = Buffer.byteLength(value, "utf8");
      if (size > maxBlobSize) invalid("任务参考媒体超过大小限制");
      const hash = createHash("sha256").update(value).digest("hex");
      const file = join(dirname(task.key), `media${hash}.bin`);
      const known = task.prepared?.blobs.some(blob => blob.hash === hash && blob.size === size);
      const info = known ? await lstat(file).catch((cause: NodeJS.ErrnoException) => { if (cause.code === "ENOENT") return null; throw cause; }) : undefined;
      // 同一任务推进阶段时复用已写入的素材，避免每次保存凭据都重写大文件；恢复时仍验证完整哈希。
      if (!info?.isFile() || info.isSymbolicLink() || info.size !== size) {
        try { await writeAtomic(file, value, { exclusive: true, mode: 0o600 }); }
        catch (cause) {
          if ((cause as NodeJS.ErrnoException).code !== "EEXIST") throw cause;
          const bytes = await readPrivateFile(file, maxBlobSize);
          if (bytes.length !== size || createHash("sha256").update(bytes).digest("hex") !== hash) invalid("任务参考媒体校验失败");
        }
      }
      blobs.push({ path, hash, size });
      return "";
    }
    if (Array.isArray(value)) {
      const result: ProviderTaskData[string][] = [];
      for (const [index, child] of value.entries()) result.push(await copy(child, [...path, index]));
      return result;
    }
    if (value && typeof value === "object") {
      const entries: [string, ProviderTaskData[string]][] = [];
      for (const [key, child] of Object.entries(value)) entries.push([key, await copy(child, [...path, key])]);
      return Object.fromEntries(entries);
    }
    return value;
  }
  task.prepared = { source: data, data: await copy(data, []) as ProviderTaskData, blobs };
  return task.prepared;
}

async function restoreBlobs(task: MediaTask) {
  if (!task.blobs.length) return;
  const source = task.record.checkpoint.providerData;
  if (!source) invalid("任务缺少媒体恢复数据");
  const data = structuredClone(source);
  for (const blob of task.blobs) {
    let parent: ProviderTaskData[string] = data;
    for (const key of blob.path.slice(0, -1)) {
      if (!parent || typeof parent !== "object" || !Object.hasOwn(parent, key)) invalid("任务媒体引用路径无效");
      parent = (parent as Record<string | number, ProviderTaskData[string]>)[key];
    }
    const key = blob.path.at(-1)!;
    if (!parent || typeof parent !== "object" || !Object.hasOwn(parent, key)
      || (parent as Record<string | number, unknown>)[key] !== "") invalid("任务媒体引用位置无效");
    const bytes = await readPrivateFile(join(dirname(task.key), `media${blob.hash}.bin`), maxBlobSize);
    if (bytes.length !== blob.size || createHash("sha256").update(bytes).digest("hex") !== blob.hash) invalid("任务参考媒体校验失败");
    const value = bytes.toString("utf8");
    if (!/^data:(?:image|audio|video)\/[^,]*;base64,/i.test(value)) invalid("任务参考媒体内容无效");
    Object.defineProperty(parent, key, { value, enumerable: true, configurable: true, writable: true });
  }
  task.prepared = { source: data, data: source, blobs: task.blobs };
  task.record.checkpoint.providerData = data;
  task.blobs = [];
}

async function persist(task: MediaTask, exclusive = false) {
  try {
    await privateDirectory(dirname(task.key), true);
    const prepared = await prepareBlobs(task);
    task.record.updatedAt = Date.now();
    const stored = recordSchema.parse({ ...task.record, checkpoint: { ...task.record.checkpoint, providerData: prepared.data }, blobs: prepared.blobs });
    const content = JSON.stringify(stored);
    if (Buffer.byteLength(content, "utf8") > maxRecordSize) invalid("任务元数据不能超过 16 MB");
    await writeAtomic(task.key, content, { exclusive, mode: 0o600 });
    task.persistenceError = undefined;
    if (task.record.state === "cancelled") task.controller?.abort(new Error("生成已取消"));
  } catch (cause) { task.persistenceError = cause; throw cause; }
}

async function load(cwd: string, taskId: string, key: string, owner?: AuthIdentity | null) {
  const cached = tasks.get(key);
  if (cached) { assertOwner(cached, owner); cached.settledAt = cached.active ? undefined : Date.now(); return cached; }
  if (!await privateDirectory(dirname(key), false)) return undefined;
  let bytes: Buffer;
  try { bytes = await readPrivateFile(key, maxRecordSize); }
  catch (cause) { if ((cause as NodeJS.ErrnoException).code === "ENOENT") return undefined; throw cause; }
  const stored = recordSchema.parse(JSON.parse(bytes.toString("utf8")));
  const { blobs, ...record } = stored;
  const task: MediaTask = { key, record, blobs: blobs ?? [], active: false, settledAt: Date.now() };
  assertOwner(task, owner);
  if (identity(stored.cwd) !== identity(cwd) || stored.taskId.toLowerCase() !== taskId.toLowerCase()) invalid("任务不属于当前工作区", 403);
  if (stored.canvasPath) await resolveWorkspacePath(cwd, stored.canvasPath, true);
  tasks.set(key, task);
  return task;
}

async function resumable(task: MediaTask) {
  const { checkpoint, state } = task.record;
  if (state !== "running" && state !== "interrupted") return false;
  if (checkpoint.providerData || checkpoint.assets?.length) return true;
  if (!checkpoint.assetCount || checkpoint.files?.length !== checkpoint.assetCount) return false;
  for (const file of checkpoint.files) {
    const { path } = await resolveWorkspacePath(task.record.cwd, file.path, true);
    const info = await lstat(path).catch((cause: NodeJS.ErrnoException) => { if (cause.code === "ENOENT") return null; throw cause; });
    if (!info?.isFile() || info.isSymbolicLink()) return false;
  }
  return true;
}

function publicData(task: MediaTask) {
  const data = task.record.checkpoint.providerData;
  if (!data || task.blobs.length || task.prepared?.blobs.length) return undefined;
  const pending: unknown[] = [data];
  while (pending.length) {
    const value = pending.pop();
    if (typeof value === "string") {
      if (/^data:/i.test(value)) return undefined;
      if (/^https?:\/\//i.test(value)) {
        try { const url = new URL(value); if (url.search || url.username || url.password) return undefined; }
        catch { return undefined; }
      }
    } else if (value && typeof value === "object") for (const child of Object.values(value)) pending.push(child);
  }
  return data;
}

async function snapshot(task: MediaTask, owner?: AuthIdentity | null) {
  const { taskId, state, nodeId, canvasPath, result } = task.record;
  return { taskId, state, submissionState: task.record.checkpoint.submissionState, resumable: await resumable(task), nodeId, canvasPath,
    ...(owner?.role === "user" ? {} : { providerData: publicData(task) }), ...(result ? { result } : {}) };
}

async function persistTaskProjectBudget(task: MediaTask, next: MediaTaskProjectBudget) {
  if (JSON.stringify(next) === JSON.stringify(task.record.projectBudget)) return;
  task.record.projectBudget = next;
  try { await persist(task); }
  catch (cause) {
    task.persistenceError = cause;
    console.warn(`媒体任务项目预算状态保存失败：${task.record.taskId}`, cause);
  }
}

async function ensureTaskProjectBudget(task: MediaTask) {
  const current = task.record.projectBudget;
  if (!current) return;
  const next = await ensureMediaTaskProjectBudget(task.record.cwd, task.record.taskId, current);
  if (JSON.stringify(next) !== JSON.stringify(current)) {
    task.record.projectBudget = next;
    await persist(task);
  }
}

async function settleTaskProjectBudget(
  task: MediaTask,
  settlement: { kind: "wallet"; receipt?: MediaTaskChargeReceipt } | { kind: "localSuccess" },
) {
  const current = task.record.projectBudget;
  if (!current) return;
  const next = await settleMediaTaskProjectBudget(task.record.cwd, task.record.taskId, current, settlement);
  await persistTaskProjectBudget(task, next);
}

async function releaseTaskProjectBudget(
  task: MediaTask,
  options: { receipt?: MediaTaskChargeReceipt; notSubmitted?: boolean; pendingReview?: boolean; unknown?: boolean; reason?: string },
) {
  const current = task.record.projectBudget;
  if (!current) return;
  const next = await releaseMediaTaskProjectBudget(task.record.cwd, task.record.taskId, current, options);
  await persistTaskProjectBudget(task, next);
}
async function finalizeCharge(task: MediaTask, outcome: ModelOutcome) {
  const { record } = task;
  if (!record.chargeId) return;
  const charge = await modelGateway.finalize(record.chargeId, record.ownerUserId, outcome);
  if (charge) {
    if (charge.status === "held") {
      record.chargeStatus = "pendingReview";
      record.chargeReceipt = { status: "pendingReview" };
    } else {
      record.chargeStatus = charge.status;
      record.chargeReceipt = {
        status: charge.status,
        ...(typeof charge.amount === "string" ? { amount: charge.amount } : {}),
        ...(typeof charge.currency === "string" ? { currency: charge.currency } : {}),
      };
    }
  }
  task.chargeFinalized = charge?.status !== "held";
  return charge;
}

async function settleCharge(task: MediaTask, files: GeneratedMedia[], signal = task.controller?.signal) {
  const { record } = task;
  if (!record.chargeId || !record.ownerUserId) {
    await settleTaskProjectBudget(task, { kind: "localSuccess" });
    return;
  }
  if (task.chargeFinalized || record.chargeStatus === "settled" || record.chargeStatus === "released") {
    task.chargeFinalized = true;
    await settleTaskProjectBudget(task, { kind: "wallet", receipt: record.chargeReceipt });
    return;
  }
  if (!record.modelRouteCipher || !record.request || !record.mediaType) invalid("媒体任务扣费记录无效", 409);
  if (!files.length) invalid("媒体任务扣费记录无效", 409);
  let seconds = 0;
  let durationKnown = record.mediaType === "video";
  const paths = await Promise.all(files.map(file => resolveWorkspacePath(record.cwd, file.path)));
  const release = lockWorkspaceFiles(paths.map(item => item.path));
  try {
    // 交付和计量都绑定私有哈希；业务锁阻止 HTTP 在核验和探测之间替换输出，不重复持有文件原语锁。
    for (const [index, file] of files.entries()) {
      signal?.throwIfAborted();
      const original = record.checkpoint.files?.find(item => item.path === file.path && item.mimeType === file.mimeType && item.mediaType === file.mediaType);
      const bytes = await readPrivateFile(paths[index]!.path, 100 * 1024 * 1024);
      if (!original || createHash("sha256").update(bytes).digest("hex") !== original.hash) invalid("任务结果文件已被修改，不能覆盖", 409);
      if (record.mediaType === "video") {
        const metadata = await readPriceReference(record.cwd, file, "video", signal);
        if (!metadata.duration || !Number.isFinite(metadata.duration) || metadata.duration <= 0) durationKnown = false;
        else seconds += metadata.duration;
      }
    }
  } finally { release(); }
  signal?.throwIfAborted();
  // ACT: 媒体仅证明交付与实际用量，缺失时长是否阻止结算由统一网关按价格快照决定。
  const charge = await finalizeCharge(task, { kind: "usage", usage: { requests: 1, ...(durationKnown ? { seconds } : {}) } });
  await settleTaskProjectBudget(task, { kind: "wallet", receipt: record.chargeReceipt });
  if (!charge || charge.status === "held") invalid("媒体任务扣费记录无效", 503);
}

async function releaseCharge(task: MediaTask, notSubmitted = false) {
  const { record } = task;
  if (record.chargeStatus === "settled") {
    task.chargeFinalized = true;
    await settleTaskProjectBudget(task, { kind: "wallet", receipt: record.chargeReceipt });
    return;
  }
  if (record.chargeStatus === "released") {
    task.chargeFinalized = true;
    await releaseTaskProjectBudget(task, { receipt: record.chargeReceipt, notSubmitted: true, reason: "钱包预占已释放" });
    return;
  }
  if (!record.ownerUserId || !record.chargeId && !record.modelRouteCipher) {
    const evidence = record.checkpoint;
    const submitted = ["submitted", "accepted", "unknown"].includes(evidence.submissionState ?? "")
      || !!evidence.providerData || evidence.assetCount !== undefined || !!evidence.files?.length;
    const pendingReview = !!evidence.files?.length || ["submitted", "accepted"].includes(evidence.submissionState ?? "");
    const unknown = !notSubmitted && submitted && !pendingReview;
    await releaseTaskProjectBudget(task, {
      notSubmitted: notSubmitted || !submitted,
      pendingReview,
      unknown,
      reason: pendingReview ? "本地任务存在交付证据，待核对" : unknown ? "本地任务供应商提交状态未知，费用待核对" : "确认未提交供应商",
    });
    return;
  }
  if (task.chargeFinalized) {
    await releaseTaskProjectBudget(task, { receipt: record.chargeReceipt, notSubmitted, pendingReview: record.chargeStatus === "pendingReview" });
    return;
  }
  if (!record.chargeId) {
    let existing;
    try { existing = await modelGateway.getCharge(record.taskId, record.ownerUserId); }
    catch (cause) {
      if ([403, 404].includes((cause as { status?: number } | null)?.status ?? 0)) {
        await releaseTaskProjectBudget(task, { notSubmitted, reason: "钱包任务不存在，按未提交处理" });
        return;
      }
      throw cause;
    }
    if (existing.status !== "reserved") {
      if (existing.status === "settled") {
        record.chargeStatus = "settled";
        record.chargeReceipt = { status: "settled", amount: existing.amount, currency: existing.currency };
        await settleTaskProjectBudget(task, { kind: "wallet", receipt: record.chargeReceipt });
      } else {
        record.chargeStatus = "released";
        record.chargeReceipt = { status: "released" };
        await releaseTaskProjectBudget(task, { receipt: record.chargeReceipt, notSubmitted: true, reason: "钱包预占已释放" });
      }
      return;
    }
    // ACT: taskId 可能被其他工作区或文本请求占用；按冻结快照和原 scope 证明同一预占后才可恢复并释放。
    try { await prepareCharge(task, true); }
    catch (cause) {
      if ([403, 409].includes((cause as { status?: number } | null)?.status ?? 0)) {
        await releaseTaskProjectBudget(task, { notSubmitted, reason: "钱包预占恢复失败，按未提交处理" });
        return;
      }
      throw cause;
    }
  }
  if (record.checkpoint.files?.length) {
    // 输出记录写在公开文件之前；无法确认交付时保留预占，不能把取消作为拿到部分结果后的全额退款。
    record.chargeStatus = "pendingReview";
    record.chargeReceipt = { status: "pendingReview" };
    try {
      await settleCharge(task, record.checkpoint.files.map(({ path, mimeType, mediaType }) => ({ path, mimeType, mediaType })), AbortSignal.timeout(15000));
    } catch {
      await releaseTaskProjectBudget(task, { pendingReview: true, reason: "存在交付证据，费用待核对" });
      await persist(task);
      return;
    }
    await persist(task);
    return;
  }
  await finalizeCharge(task, notSubmitted ? { kind: "notSubmitted" }
    : { kind: record.state === "cancelled" ? "cancelled" : "failed", delivered: false });
  await releaseTaskProjectBudget(task, {
    receipt: record.chargeReceipt,
    notSubmitted,
    pendingReview: record.chargeStatus === "pendingReview",
    unknown: !notSubmitted && record.chargeStatus === "pendingReview" ? false : undefined,
    reason: notSubmitted ? "确认未提交供应商" : record.chargeStatus === "pendingReview" ? "钱包结算结果待核对" : "钱包预占已释放",
  });
}

function unwrapUnknownSubmissionMessage(message: string) {
  const prefix = "供应商提交结果未知，任务可能已接单或扣费。请先核对供应商任务；不要直接重复提交。（原始错误：";
  return message.startsWith(prefix) && message.endsWith("）")
    ? message.slice(prefix.length, -1).trim()
    : message;
}

async function normalizeLegacyQuotaRejection(task: MediaTask) {
  const { record } = task;
  if (!["interrupted", "failed"].includes(record.state) || record.checkpoint.submissionState !== "unknown"
    || record.checkpoint.providerData || record.checkpoint.assetCount !== undefined || record.checkpoint.files?.length
    || !record.result) return false;
  const message = unwrapUnknownSubmissionMessage(record.result.message);
  const details = classifyProviderError({ status: record.result.code, message }, message);
  if (details.providerCode !== "QUOTA_EXCEEDED") return false;
  record.state = "failed";
  record.checkpoint.submissionState = "submitting";
  record.result = {
    ...record.result,
    code: details.status,
    message: message || record.result.message,
    providerCode: details.providerCode,
    retryable: false,
  };
  await persist(task);
  await releaseCharge(task, true);
  return true;
}
async function reconcileCharge(task: MediaTask) {
  const previous = task.record.chargeStatus;
  if (task.record.state === "succeeded") await settleCharge(task, task.record.result?.data ?? []);
  else if (["failed", "cancelled"].includes(task.record.state)) await releaseCharge(task);
  if (task.record.chargeStatus !== previous) await persist(task);
}

async function prepareCharge(task: MediaTask, recoverExisting = false) {
  const { record } = task;
  await ensureTaskProjectBudget(task);
  if (!record.ownerUserId || record.chargeId) return false;
  if (!record.modelRouteCipher || !record.request || !record.mediaType) invalid("媒体任务扣费记录无效", 409);
  try {
    record.chargeId = await modelGateway.reserveSnapshot(record.mediaType, record.request.providerId, record.request.modelId,
      record.modelRouteCipher, record.request, {
        actor: { id: record.ownerUserId, role: "user" }, requestId: record.taskId,
        payload: record.request, scope: record.cwd, recoverExisting,
      });
  } catch (cause) {
    if ((cause as { status?: number } | null)?.status === 402) {
      record.state = "failed";
      record.result = { ...errorFromCause(cause), data: null };
      await persist(task);
    }
    throw cause;
  }
  if (!record.chargeId) invalid("媒体任务扣费记录无效", 409);
  await persist(task);
  return true;
}

async function execute(task: MediaTask, resume: boolean) {
  const { record } = task;
  try {
    const files = await generateMedia(record.cwd, record.mediaType!, record.request!, task.controller!.signal, {
      taskId: record.taskId, resume, checkpoint: record.checkpoint, modelRouteCipher: record.modelRouteCipher,
      save: patch => locked(task.key, async () => {
        if (record.state !== "running") throw new Error("生成已停止");
        Object.assign(record.checkpoint, patch);
        await persist(task);
      }),
    });
    await locked(task.key, async () => {
      if (record.state !== "running") return;
      await settleCharge(task, files);
      record.checkpoint.submissionState = "accepted";
      record.state = "succeeded";
      record.result = success(files);
      await persist(task);
    });
  } catch (cause) {
    console.error("媒体任务异常", cause);
    try {
      await locked(task.key, async () => {
        if (record.state !== "running") return;
        const notSubmitted = isMediaNotSubmitted(cause)
          || (!!cause && typeof cause === "object" && (cause as { notSubmitted?: boolean }).notSubmitted === true);
        const taskFailed = (cause as { code?: string } | null)?.code === "MEDIA_TASK_FAILED";
        record.state = notSubmitted || taskFailed ? "failed" : "interrupted";
        if (notSubmitted) record.checkpoint.submissionState = "submitting";
        const result = errorFromCause(cause);
        const accepted = !!record.checkpoint.providerData || record.checkpoint.assetCount !== undefined
          || !!record.checkpoint.files?.length || record.checkpoint.submissionState === "accepted";
        if (!notSubmitted && !taskFailed && !accepted) {
          record.checkpoint.submissionState = "unknown";
          const detail = result.message && result.message !== "供应商提交结果未知，任务可能已接单或扣费。请先核对供应商任务；不要直接重复提交。"
            ? `（原始错误：${result.message}）` : "";
          result.message = `供应商提交结果未知，任务可能已接单或扣费。请先核对供应商任务；不要直接重复提交。${detail}`;
        }
        const details = result.data && typeof result.data === "object" ? result.data as Record<string, unknown> : {};
        record.result = {
          ...result, code: result.code === 200 ? 500 : result.code, data: null,
          ...(typeof details.providerCode === "string" ? { providerCode: details.providerCode } : {}),
          ...(typeof details.upstreamCode === "string" ? { upstreamCode: details.upstreamCode } : {}),
          ...(typeof details.retryable === "boolean" ? { retryable: details.retryable } : {}),
        };
        await persist(task);
        if (record.state === "failed") await releaseCharge(task, notSubmitted);
        else if (record.state === "interrupted") await releaseTaskProjectBudget(task, {
          pendingReview: !!record.checkpoint.files?.length,
          unknown: true,
          reason: "供应商提交结果未知，费用待核对",
        });
      });
    } catch (failure) { task.persistenceError = failure; console.error("保存媒体任务失败", failure); }
  } finally {
    await locked(task.key, async () => {
      task.active = false;
      task.controller = undefined;
      task.settledAt = Date.now();
      activeCount--;
      if (task.prepared && task.prepared.source === record.checkpoint.providerData && task.prepared.blobs.length) {
        record.checkpoint.providerData = task.prepared.data;
        task.blobs = task.prepared.blobs;
        task.prepared = undefined;
      }
    });
  }
}

async function launch(task: MediaTask, resume: boolean, exclusive = false) {
  if (task.active) return;
  if (task.record.ownerUserId && (!task.record.modelRouteCipher || !task.record.chargeId)) invalid("媒体任务扣费记录无效", 409);
  if (!resume && task.record.ownerUserId) {
    const chargeId = task.record.chargeId;
    if (!chargeId) invalid("媒体任务扣费记录无效", 409);
    const charge = await modelGateway.getCharge(chargeId, task.record.ownerUserId);
    if (!charge || charge.status !== "reserved") {
      task.record.state = "failed";
      task.record.chargeStatus = charge?.status === "settled" ? "settled" : charge?.status === "released" ? "released" : "pendingReview";
      task.record.chargeReceipt = charge?.status === "settled"
        ? { status: "settled", amount: charge.amount, currency: charge.currency }
        : charge?.status === "released" ? { status: "released" } : { status: "pendingReview" };
      task.record.result = error("媒体任务扣费状态已变更，不能重新提交", null, 409);
      await persist(task);
      invalid("媒体任务扣费状态已变更，不能重新提交", 409);
    }
  }
  if (activeCount >= 1000) {
    if (task.record.modelRouteCipher) {
      task.record.state = "failed";
      task.record.result = error("生成任务过多，请稍后重试", null, 429);
      await persist(task);
      await releaseCharge(task);
    }
    invalid("生成任务过多，请稍后重试", 429);
  }
  task.active = true;
  activeCount++;
  const previousState = task.record.state;
  const previousResult = task.record.result;
  try {
    await restoreBlobs(task);
    task.record.state = "running";
    task.record.result = undefined;
    task.controller = new AbortController();
    await persist(task, exclusive);
  } catch (cause) {
    task.record.state = previousState;
    task.record.result = previousResult;
    task.controller = undefined;
    task.active = false;
    activeCount--;
    throw cause;
  }
  task.completion = execute(task, resume);
}

export async function start(cwd: string, taskId: string, mediaType: "image" | "video" | "audio", request: MediaGenerationRequest,
  attachment: TaskOwner = {}, owner?: AuthIdentity | null) {
  requireOwner(owner);
  cwd = await realpath(cwd);
  const key = taskPath(cwd, taskId);
  const parsed = requestSchemas[mediaType].parse(request);
  const { projectBudget: rawProjectBudget, ...taskAttachment } = attachment;
  let normalizedAttachment = taskAttachment;
  const projectBudgetAttachment = rawProjectBudget ? mediaBudgetAttachmentSchema.parse(rawProjectBudget) : undefined;
  if (normalizedAttachment.nodeId !== undefined) z.string().min(1).max(512).parse(normalizedAttachment.nodeId);
  if (normalizedAttachment.canvasPath !== undefined) {
    relativePathSchema.parse(normalizedAttachment.canvasPath);
    const resolved = await resolveWorkspacePath(cwd, normalizedAttachment.canvasPath, true);
    normalizedAttachment = { ...normalizedAttachment, canvasPath: relative(cwd, resolved.path).replace(/\\/g, "/") };
  }
  return locked(key, async () => {
    const current = await load(cwd, taskId, key, owner);
    if (current) {
      if (current.record.request && serialize({ mediaType: current.record.mediaType, request: current.record.request, nodeId: current.record.nodeId, canvasPath: current.record.canvasPath })
        !== serialize({ mediaType, request: parsed, nodeId: normalizedAttachment.nodeId, canvasPath: normalizedAttachment.canvasPath })) invalid("相同任务 ID 不能用于不同的生成请求", 409);
      if (current.persistenceError) await persist(current);
      if (current.record.state === "running" && !current.active && await prepareCharge(current, true)) await launch(current, false);
      await reconcileCharge(current);
      return snapshot(current, owner);
    }
    if (activeCount >= 1000) invalid("生成任务过多，请稍后重试", 429);
    const modelRouteCipher = modelGateway.enabled()
      ? await modelGateway.capture(mediaType, parsed.providerId, parsed.modelId, parsed) : undefined;
    if (owner?.role === "user" && !modelRouteCipher) invalid("多租户模型路由尚未开启", 403);
    let quote: { price: string; tips: string; capturedAt: number; amount?: string; currency?: string } | undefined;
    let quoteError: string | undefined;
    let rawPrice: { price?: string; tips?: string; amount?: unknown; currency?: unknown } | null = null;
    try {
      const price = await getMediaPrice(cwd, mediaType, parsed, AbortSignal.timeout(8000));
      if (price) {
        rawPrice = price as unknown as { price?: string; tips?: string; amount?: unknown; currency?: unknown };
        quote = { ...price, capturedAt: Date.now() };
      }
    } catch (error) {
      quoteError = error instanceof Error ? error.message : String(error);
    }
    let projectBudget: MediaTaskProjectBudget | undefined;
    if (projectBudgetAttachment) {
      const allowUnknown = parsed.providerId === "solodramaComfyHub" || parsed.other?.allowUnknownCostSubmit === true;
      const resolved = await createMediaTaskProjectBudget(cwd, taskId, projectBudgetAttachment, rawPrice, owner, parsed.providerId, parsed.modelId, allowUnknown);
      projectBudget = resolved.budget;
      if (resolved.amount && resolved.currency) {
        quote = {
          ...(quote ?? { price: `${resolved.amount} ${resolved.currency}`, tips: "", capturedAt: Date.now() }),
          amount: resolved.amount,
          currency: resolved.currency,
        };
      }
    }
    const now = Date.now();
    const task: MediaTask = { key, blobs: [], active: false, record: {
      version: 1, taskId, cwd, mediaType, request: parsed, ...normalizedAttachment,
      ownerUserId: owner?.role === "user" ? owner.id : undefined, modelRouteCipher,
      ...(quote ? { quote } : {}), ...(quoteError ? { quoteError } : {}), ...(projectBudget ? { projectBudget } : {}),
      state: "running", createdAt: now, updatedAt: now, checkpoint: { submissionState: "submitting" },
    } };
    try {
      // SQL 预占与文件提交不能原子完成；先保留提交意图，chargeId 成功落盘后才允许调用上游。
      await persist(task, true);
      tasks.set(key, task);
      await prepareCharge(task);
      await launch(task, false);
    } catch (cause) {
      task.settledAt = Date.now();
      if (!task.active && !task.persistenceError) {
        task.record.state = "failed";
        const failure = errorFromCause(cause);
        task.record.result = { ...failure, data: null };
        await persist(task);
        await releaseCharge(task);
      }
      if (!task.active) await releaseTaskProjectBudget(task, { notSubmitted: true, reason: "媒体任务启动失败，未提交供应商" });
      throw cause;
    }
    return snapshot(task, owner);
  });
}

export async function status(cwd: string, taskIds: string[], resume = false, owner?: AuthIdentity | null) {
  requireOwner(owner);
  cwd = await realpath(cwd);
  return Promise.all(taskIds.map(taskId => {
    const key = taskPath(cwd, taskId);
    return locked(key, async () => {
      const task = await load(cwd, taskId, key, owner);
      if (!task) return { taskId, state: "interrupted" as const, resumable: false, result: error<GeneratedMedia[]>("生成任务不存在", null, 404) };
      if (task.persistenceError) await persist(task);
      await normalizeLegacyQuotaRejection(task);
      await reconcileCharge(task);
      if (!task.active && task.record.state === "running" && await prepareCharge(task, true)) await launch(task, false);
      if (!task.active && task.record.state === "running" && task.record.checkpoint.submissionState === "submitting"
        && !task.record.checkpoint.providerData && task.record.checkpoint.assetCount === undefined && !task.record.checkpoint.files?.length) {
        task.record.state = "failed";
        task.record.result = error("任务尚未提交，可直接重新生成", null, 409);
        await persist(task);
        await releaseCharge(task, true);
      }
      if (!task.active && (task.record.state === "running" || (resume && task.record.state === "interrupted"))) {
        if (await resumable(task)) await launch(task, true);
        else {
          task.record.state = "interrupted";
          task.record.result ??= error("上次生成已中断，缺少可恢复的任务凭据，请先确认供应商任务状态", null, 409);
          await persist(task);
          await releaseTaskProjectBudget(task, {
            pendingReview: !!task.record.checkpoint.files?.length,
            unknown: true,
            reason: "任务中断且缺少恢复凭据，费用待核对",
          });
        }
      }
      return snapshot(task, owner);
    });
  }));
}

export async function cancel(cwd: string, taskIds: string[], owner?: AuthIdentity | null) {
  requireOwner(owner);
  cwd = await realpath(cwd);
  await Promise.all(taskIds.map(taskId => {
    const key = taskPath(cwd, taskId);
    return locked(key, async () => {
      let task = await load(cwd, taskId, key, owner);
      const now = Date.now();
      const exclusive = !task;
      if (!task) {
        task = { key, blobs: [], active: false, settledAt: now, record: {
          version: 1, taskId, cwd, ownerUserId: owner?.role === "user" ? owner.id : undefined,
          state: "cancelled", checkpoint: {}, createdAt: now, updatedAt: now,
          result: error<GeneratedMedia[]>("生成已取消", null, 499),
        } };
        tasks.set(key, task);
      } else if (["succeeded", "failed", "cancelled"].includes(task.record.state)) {
        if (task.persistenceError) await persist(task);
        await reconcileCharge(task);
        return;
      }
      task.record.state = "cancelled";
      task.record.result = error<GeneratedMedia[]>("生成已取消", null, 499);
      // 取消先落盘；包括尚未收到提交的 ID，防止乱序请求稍后创建付费任务。
      await persist(task, exclusive);
      await releaseCharge(task);
    });
  }));
}


export async function retry(cwd: string, taskId: string, owner?: AuthIdentity | null) {
  requireOwner(owner);
  cwd = await realpath(cwd);
  const key = taskPath(cwd, taskId);
  const source = await locked(key, async () => {
    const current = await load(cwd, taskId, key, owner);
    if (current) await normalizeLegacyQuotaRejection(current);
    return current;
  });
  if (!source) invalid("生成任务不存在", 404);
  if (source.record.state === "running") invalid("生成任务仍在运行，请先取消后再重试", 409);
  if (source.record.state === "interrupted") invalid("上次供应商提交状态未知，请先核对供应商任务后再决定是否重新提交", 409);
  if (source.record.state === "failed" && ["submitted", "accepted", "unknown"].includes(source.record.checkpoint.submissionState ?? "")) {
    invalid("上次供应商提交状态无法确认，禁止直接重试，请先核对供应商任务", 409);
  }
  if (!source.record.request || !source.record.mediaType) invalid("原任务没有可重试的生成请求", 409);
  const nextTaskId = crypto.randomUUID();
  const projectBudget = source.record.projectBudget ? mediaBudgetAttachmentFromTaskBudget(source.record.projectBudget) : undefined;
  await start(cwd, nextTaskId, source.record.mediaType, source.record.request, {
    nodeId: source.record.nodeId,
    canvasPath: source.record.canvasPath,
    ...(projectBudget ? { projectBudget } : {}),
  }, owner);
  return { taskId: nextTaskId, sourceTaskId: taskId };
}

export async function listWorkspaceTasks(cwd: string, limit = 500) {
  cwd = await realpath(cwd);
  const folder = dirname(taskPath(cwd, "00000000-0000-4000-8000-000000000000"));
  const files = await readdir(folder, { withFileTypes: true }).catch((cause: NodeJS.ErrnoException) => {
    if (cause.code === "ENOENT") return [];
    throw cause;
  });
  const tasks: Array<Record<string, unknown>> = [];
  for (const file of files) {
    if (!file.isFile() || !/^task[a-f0-9]{32}\.json$/i.test(file.name)) continue;
    try {
      const text = await readFile(join(folder, file.name), { encoding: "utf8" });
      if (text.length > maxRecordSize) continue;
      const record = recordSchema.parse(JSON.parse(text));
      tasks.push({
        taskId: record.taskId, state: record.state, mediaType: record.mediaType, submissionState: record.checkpoint.submissionState,
        providerId: record.request?.providerId, modelId: record.request?.modelId,
        prompt: record.request?.prompt?.slice(0, 300), nodeId: record.nodeId, canvasPath: record.canvasPath,
        quote: record.quote, quoteError: record.quoteError, chargeStatus: record.chargeStatus,
        chargeReceipt: record.chargeReceipt, projectBudget: record.projectBudget,
        createdAt: record.createdAt, updatedAt: record.updatedAt, result: record.result,
      });
    } catch { /* ACT: 单条损坏任务不阻断成本台账读取。 */ }
  }
  return tasks.sort((left, right) => Number(right.updatedAt) - Number(left.updatedAt)).slice(0, Math.max(1, Math.min(1000, limit)));
}


export async function listComfyHubTasks(limit = 200) {
  const root = join(dirname(conf.path), "mediaTasks");
  const directories = await readdir(root, { withFileTypes: true }).catch((cause: NodeJS.ErrnoException) => {
    if (cause.code === "ENOENT") return [];
    throw cause;
  });
  const tasks: Record<string, unknown>[] = [];
  for (const directory of directories) {
    if (!directory.isDirectory()) continue;
    const files = await readdir(join(root, directory.name), { withFileTypes: true }).catch(() => []);
    for (const file of files) {
      if (!file.isFile() || !/^task[a-f0-9]{32}\.json$/i.test(file.name)) continue;
      try {
        const bytes = await readFile(join(root, directory.name, file.name), { encoding: "utf8" });
        if (bytes.length > maxRecordSize) continue;
        const record = recordSchema.parse(JSON.parse(bytes));
        if (record.request?.providerId !== "solodramaComfyHub") continue;
        const providerData = record.checkpoint.providerData;
        tasks.push({
          taskId: record.taskId, state: record.state, submissionState: record.checkpoint.submissionState,
          createdAt: record.createdAt, updatedAt: record.updatedAt, mediaType: record.mediaType,
          workflowId: record.request.modelId, instanceId: typeof providerData?.instanceId === "string" ? providerData.instanceId : undefined,
          promptId: typeof providerData?.promptId === "string" ? providerData.promptId : undefined,
          result: record.result,
        });
      } catch { /* ACT: 单条损坏任务不阻断任务中心读取。 */ }
    }
  }
  return tasks.sort((left, right) => Number(right.updatedAt) - Number(left.updatedAt)).slice(0, Math.max(1, Math.min(500, limit)));
}

export async function wait(cwd: string, taskId: string, owner?: AuthIdentity | null, signal?: AbortSignal): Promise<GeneratedMedia[]> {
  requireOwner(owner);
  if (signal?.aborted) { await cancel(cwd, [taskId], owner); signal.throwIfAborted(); }
  cwd = await realpath(cwd);
  const task = await load(cwd, taskId, taskPath(cwd, taskId), owner);
  if (!task) invalid("生成任务不存在", 404);
  let abort: (() => void) | undefined;
  try {
    await Promise.race([task.completion, new Promise<never>((_resolve, reject) => {
      abort = () => {
        void cancel(cwd, [taskId], owner).catch(() => { console.warn("取消媒体任务失败"); });
        reject(signal?.reason);
      };
      if (signal?.aborted) abort();
      else signal?.addEventListener("abort", abort, { once: true });
    })]);
    signal?.throwIfAborted();
    const result = task.record.result;
    if (task.record.state === "succeeded" && result?.data) return result.data;
    throw Object.assign(new Error(result?.message ?? "媒体生成失败"), { status: result?.code ?? 500, taskId, cancelled: task.record.state === "cancelled" });
  } finally { if (abort) signal?.removeEventListener("abort", abort); }
}

const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [key, task] of tasks) {
    if (!task.active && !task.persistenceError && !operations.has(key) && task.settledAt !== undefined && task.settledAt + 300000 <= now) tasks.delete(key);
  }
}, 30000);
cleanupTimer.unref();
