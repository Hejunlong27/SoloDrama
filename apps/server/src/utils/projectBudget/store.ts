import { createHash } from "node:crypto";
import { dirname } from "node:path";
import { lstat, mkdir, readFile, realpath } from "@solodrama/file";
import { z } from "zod";
import {
  projectBudgetFileSchema,
  type ProjectBudgetFile,
} from "@solodrama/production";
import { lockWorkspaceFiles, resolveWorkspacePath, writeWorkspaceFile } from "@/utils/workspace/files";
import { productionPath, readProduction } from "@/utils/production/store";

export const projectBudgetPath = ".solodrama/budget.json";
const projectSettingsPath = ".solodrama/project.json";
// ACT: 预算文件必须能承载长期审计流水；读取超过上限时显式报错，不截断或自动清理历史。
export const maxProjectBudgetFileBytes = 32 * 1024 * 1024;
const budgetLockWaitMs = 5000;

export type ProjectBudgetActor = {
  id: string;
  role: "user" | "admin" | "system";
  tenantId?: string | null;
};

export type ProjectBudgetScope = {
  cwd: string;
  projectId: string;
  tenantId: string | null;
  workspaceKey: string;
  actorId: string;
  actorRole: "user" | "admin" | "system";
};

export type ProjectBudgetLoaded = {
  file: ProjectBudgetFile;
  exists: boolean;
};

export type ProjectBudgetMutationContext = {
  exists: boolean;
  now: number;
  nextRevision: number;
};

export type ProjectBudgetMutation = (
  current: ProjectBudgetFile,
  context: ProjectBudgetMutationContext,
) => ProjectBudgetFile | null | Promise<ProjectBudgetFile | null>;

function invalid(message: string, status = 400, code?: string): never {
  throw Object.assign(new Error(message), { status, ...(code ? { code } : {}) });
}

function workspaceKeyFor(root: string) {
  const canonical = process.platform === "win32" ? root.toLowerCase() : root;
  return createHash("sha256").update(canonical).digest("hex");
}

function normalizedTenantId(actor?: ProjectBudgetActor | null) {
  const tenantId = actor?.tenantId?.trim() || null;
  if (tenantId && tenantId.length > 128) invalid("项目预算租户归属无效", 403, "PROJECT_BUDGET_SCOPE_INVALID");
  return tenantId;
}

async function requireProjectIdentity(root: string) {
  const production = await resolveWorkspacePath(root, productionPath, true);
  const productionInfo = await lstat(production.path).catch((cause: NodeJS.ErrnoException) => {
    if (cause.code === "ENOENT") return null;
    throw cause;
  });
  if (productionInfo) {
    if (!productionInfo.isFile() || productionInfo.isSymbolicLink()) {
      invalid("Production 数据文件无效，无法访问项目预算", 503, "PROJECT_BUDGET_STORE_INVALID");
    }
    const document = await readProduction(root);
    if (!document) invalid("Production 数据不存在或无效，无法访问项目预算", 409, "PROJECT_BUDGET_PROJECT_NOT_READY");
    return document.id;
  }
  const settings = await resolveWorkspacePath(root, projectSettingsPath, true);
  const settingsInfo = await lstat(settings.path).catch((cause: NodeJS.ErrnoException) => {
    if (cause.code === "ENOENT") return null;
    throw cause;
  });
  if (settingsInfo?.isFile() && !settingsInfo.isSymbolicLink() && settingsInfo.size <= 1024 * 1024) {
    try {
      const value = JSON.parse(await readFile(settings.path, "utf8")) as { id?: unknown };
      const parsed = z.uuid().safeParse(value?.id);
      if (parsed.success) return parsed.data;
    } catch {
      invalid("项目元数据文件损坏，无法确认项目预算归属", 503, "PROJECT_BUDGET_STORE_INVALID");
    }
  }
  invalid("项目缺少有效项目身份，无法访问项目预算", 409, "PROJECT_BUDGET_PROJECT_NOT_READY");
}

export async function resolveProjectBudgetScope(cwd: string, actor?: ProjectBudgetActor | null): Promise<ProjectBudgetScope> {
  const root = await realpath(cwd).catch((cause: NodeJS.ErrnoException) => {
    if (cause.code === "ENOENT" || cause.code === "ENOTDIR") invalid("项目目录不存在，无法访问项目预算", 404, "PROJECT_BUDGET_WORKSPACE_NOT_FOUND");
    throw cause;
  });
  const projectId = await requireProjectIdentity(root);
  const normalizedActor = actor ?? { id: "system", role: "system" as const };
  const actorId = normalizedActor.id.trim();
  if (!actorId || actorId.length > 128) invalid("项目预算操作人无效", 403, "PROJECT_BUDGET_ACTOR_INVALID");
  if (!["user", "admin", "system"].includes(normalizedActor.role)) invalid("项目预算操作人角色无效", 403, "PROJECT_BUDGET_ACTOR_INVALID");
  return {
    cwd: root,
    projectId,
    tenantId: normalizedTenantId(normalizedActor),
    workspaceKey: workspaceKeyFor(root),
    actorId,
    actorRole: normalizedActor.role,
  };
}

export async function verifyProjectBudgetScope(scope: ProjectBudgetScope) {
  const root = await realpath(scope.cwd).catch((cause: NodeJS.ErrnoException) => {
    if (cause.code === "ENOENT" || cause.code === "ENOTDIR") invalid("项目目录不存在，无法访问项目预算", 404, "PROJECT_BUDGET_WORKSPACE_NOT_FOUND");
    throw cause;
  });
  if (workspaceKeyFor(root) !== scope.workspaceKey) invalid("项目预算工作区身份已变化", 403, "PROJECT_BUDGET_SCOPE_MISMATCH");
  const projectId = await requireProjectIdentity(root);
  if (projectId !== scope.projectId) invalid("项目预算不属于当前项目", 403, "PROJECT_BUDGET_SCOPE_MISMATCH");
}

function emptyProjectBudgetFile(scope: ProjectBudgetScope): ProjectBudgetFile {
  return projectBudgetFileSchema.parse({
    schemaVersion: 1,
    revision: 0,
    projectId: scope.projectId,
    workspaceKey: scope.workspaceKey,
    tenantId: scope.tenantId,
    currency: "CNY",
    budget: null,
    entries: [],
    limits: [],
    ledger: [],
    history: [],
    updatedAt: 0,
  });
}

function assertBudgetScope(scope: ProjectBudgetScope, file: ProjectBudgetFile) {
  if (file.projectId !== undefined && file.projectId !== scope.projectId) {
    invalid("项目预算不属于当前项目", 403, "PROJECT_BUDGET_SCOPE_MISMATCH");
  }
  if (file.workspaceKey !== undefined && file.workspaceKey !== scope.workspaceKey) {
    invalid("项目预算工作区身份不匹配", 403, "PROJECT_BUDGET_SCOPE_MISMATCH");
  }
  if (file.tenantId !== undefined && file.tenantId !== scope.tenantId) {
    invalid("项目预算不属于当前租户", 403, "PROJECT_BUDGET_SCOPE_MISMATCH");
  }
  if (file.ledger.some(entry => entry.projectId !== scope.projectId || entry.tenantId !== scope.tenantId)) {
    invalid("项目预算流水不属于当前项目或租户", 403, "PROJECT_BUDGET_SCOPE_MISMATCH");
  }
}

async function budgetFilePath(scope: ProjectBudgetScope) {
  const resolved = await resolveWorkspacePath(scope.cwd, projectBudgetPath, true);
  return resolved.path;
}

async function readBudgetFile(scope: ProjectBudgetScope): Promise<ProjectBudgetLoaded> {
  const path = await budgetFilePath(scope);
  const info = await lstat(path).catch((cause: NodeJS.ErrnoException) => {
    if (cause.code === "ENOENT") return null;
    throw cause;
  });
  if (!info) return { file: emptyProjectBudgetFile(scope), exists: false };
  if (!info.isFile() || info.isSymbolicLink() || info.size > maxProjectBudgetFileBytes) {
    invalid("项目预算文件无效或超过大小上限", 503, "PROJECT_BUDGET_STORE_INVALID");
  }
  let value: unknown;
  try { value = JSON.parse(await readFile(path, "utf8")); }
  catch { invalid("项目预算文件损坏", 503, "PROJECT_BUDGET_STORE_INVALID"); }
  const parsed = projectBudgetFileSchema.safeParse(value);
  if (!parsed.success) invalid("项目预算文件结构无效", 503, "PROJECT_BUDGET_STORE_INVALID");
  assertBudgetScope(scope, parsed.data);
  const file: ProjectBudgetFile = {
    ...parsed.data,
    projectId: parsed.data.projectId ?? scope.projectId,
    workspaceKey: parsed.data.workspaceKey ?? scope.workspaceKey,
    ...(parsed.data.tenantId === undefined ? { tenantId: scope.tenantId } : {}),
  };
  return { file, exists: true };
}

async function acquireBudgetLock(path: string) {
  const deadline = Date.now() + budgetLockWaitMs;
  while (true) {
    try { return lockWorkspaceFiles([path]); }
    catch (cause) {
      if ((cause as NodeJS.ErrnoException).code !== "EBUSY") throw cause;
      if (Date.now() >= deadline) invalid("项目预算正在更新，请稍后重试", 409, "PROJECT_BUDGET_LOCK_TIMEOUT");
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  }
}

async function writeBudgetFile(scope: ProjectBudgetScope, file: ProjectBudgetFile) {
  const path = await budgetFilePath(scope);
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const parsed = projectBudgetFileSchema.safeParse(file);
  if (!parsed.success) invalid("项目预算数据结构无效", 503, "PROJECT_BUDGET_STORE_INVALID");
  const content = `${JSON.stringify(parsed.data, null, 2)}\n`;
  if (Buffer.byteLength(content, "utf8") > maxProjectBudgetFileBytes) {
    invalid("项目预算文件超过大小上限", 413, "PROJECT_BUDGET_FILE_TOO_LARGE");
  }
  await writeWorkspaceFile(path, content);
}

export async function readProjectBudget(scope: ProjectBudgetScope) {
  await verifyProjectBudgetScope(scope);
  return readBudgetFile(scope);
}

export async function mutateProjectBudgetFile(
  scope: ProjectBudgetScope,
  mutate: ProjectBudgetMutation,
  options: { expectedRevision?: number; now?: number } = {},
) {
  await verifyProjectBudgetScope(scope);
  const path = await budgetFilePath(scope);
  const release = await acquireBudgetLock(path);
  try {
    const current = await readBudgetFile(scope);
    if (options.expectedRevision !== undefined && current.file.revision !== options.expectedRevision) {
      invalid("项目预算已被更新，请重新加载后再保存", 409, "PROJECT_BUDGET_REVISION_CONFLICT");
    }
    const now = options.now ?? Date.now();
    const nextRevision = current.file.revision + 1;
    const changed = await mutate(current.file, { exists: current.exists, now, nextRevision });
    if (changed === null) return { file: current.file, exists: current.exists, written: false };
    const next = projectBudgetFileSchema.parse({
      ...changed,
      schemaVersion: 1,
      revision: nextRevision,
      projectId: scope.projectId,
      workspaceKey: scope.workspaceKey,
      tenantId: scope.tenantId,
      updatedAt: now,
    });
    assertBudgetScope(scope, next);
    await writeBudgetFile(scope, next);
    return { file: next, exists: true, written: true };
  } finally {
    release();
  }
}
