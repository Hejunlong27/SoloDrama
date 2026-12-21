import { dirname } from "node:path";
import { lstat, mkdir, readFile } from "@solodrama/file";
import { governanceFileSchema, type GovernanceFile } from "@solodrama/production";
import { lockWorkspaceFiles, resolveWorkspacePath, writeWorkspaceFile } from "@/utils/workspace/files";
import { resolveProjectBudgetScope, type ProjectBudgetActor } from "@/utils/projectBudget/store";

export const governancePath = ".solodrama/governance.json";
export const maxGovernanceFileBytes = 32 * 1024 * 1024;
const governanceLockWaitMs = 5000;

export type GovernanceScope = {
  cwd: string;
  projectId: string;
  tenantId: string | null;
  workspaceKey: string;
};

export type GovernanceLoaded = {
  file: GovernanceFile;
  exists: boolean;
};

export type GovernanceMutationContext = {
  exists: boolean;
  now: number;
  nextRevision: number;
};

function invalid(message: string, status = 400, code?: string): never {
  throw Object.assign(new Error(message), { status, ...(code ? { code } : {}) });
}

function emptyGovernanceFile(scope: GovernanceScope): GovernanceFile {
  return governanceFileSchema.parse({
    schemaVersion: 1,
    revision: 0,
    projectId: scope.projectId,
    workspaceKey: scope.workspaceKey,
    tenantId: scope.tenantId,
    approvalEvents: [],
    updatedAt: 0,
  });
}

function assertGovernanceScope(scope: GovernanceScope, file: GovernanceFile) {
  if (file.projectId !== undefined && file.projectId !== scope.projectId) {
    invalid("治理数据不属于当前项目", 403, "GOVERNANCE_SCOPE_MISMATCH");
  }
  if (file.workspaceKey !== undefined && file.workspaceKey !== scope.workspaceKey) {
    invalid("治理数据工作区身份不匹配", 403, "GOVERNANCE_SCOPE_MISMATCH");
  }
  if (file.tenantId !== undefined && file.tenantId !== scope.tenantId) {
    invalid("治理数据不属于当前租户", 403, "GOVERNANCE_SCOPE_MISMATCH");
  }
  if (file.approvalEvents.some(event => event.projectId !== scope.projectId || event.tenantId !== scope.tenantId)) {
    invalid("审批事件不属于当前项目或租户", 403, "GOVERNANCE_SCOPE_MISMATCH");
  }
  if (file.reviewVerificationEvents.some(event => event.projectId !== scope.projectId || event.tenantId !== scope.tenantId)) {
    invalid("材料核验事件不属于当前项目或租户", 403, "GOVERNANCE_SCOPE_MISMATCH");
  }
  if (file.deliveryRecords.some(record => record.projectId !== scope.projectId || record.tenantId !== scope.tenantId)) {
    invalid("交付记录不属于当前项目或租户", 403, "GOVERNANCE_SCOPE_MISMATCH");
  }
  const deliveryIds = new Set(file.deliveryRecords.map(record => record.id));
  if (file.deliveryTransitions.some(transition => !deliveryIds.has(transition.deliveryId))) {
    invalid("交付状态流水缺少所属交付记录", 403, "GOVERNANCE_SCOPE_MISMATCH");
  }
}

async function governanceFilePath(scope: GovernanceScope) {
  const resolved = await resolveWorkspacePath(scope.cwd, governancePath, true);
  return resolved.path;
}

async function acquireGovernanceLock(path: string) {
  const deadline = Date.now() + governanceLockWaitMs;
  while (true) {
    try { return lockWorkspaceFiles([path]); }
    catch (cause) {
      if ((cause as NodeJS.ErrnoException).code !== "EBUSY") throw cause;
      if (Date.now() >= deadline) invalid("治理数据正在更新，请稍后重试", 409, "GOVERNANCE_LOCK_TIMEOUT");
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  }
}

async function writeGovernanceFile(scope: GovernanceScope, file: GovernanceFile) {
  const path = await governanceFilePath(scope);
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const parsed = governanceFileSchema.safeParse(file);
  if (!parsed.success) invalid("治理数据结构无效", 503, "GOVERNANCE_STORE_INVALID");
  const content = `${JSON.stringify(parsed.data, null, 2)}\n`;
  if (Buffer.byteLength(content, "utf8") > maxGovernanceFileBytes) {
    invalid("治理数据超过大小上限", 413, "GOVERNANCE_FILE_TOO_LARGE");
  }
  await writeWorkspaceFile(path, content);
}

export async function readGovernanceFile(scope: GovernanceScope): Promise<GovernanceLoaded> {
  const path = await governanceFilePath(scope);
  const info = await lstat(path).catch((cause: NodeJS.ErrnoException) => {
    if (cause.code === "ENOENT") return null;
    throw cause;
  });
  if (!info) return { file: emptyGovernanceFile(scope), exists: false };
  if (!info.isFile() || info.isSymbolicLink() || info.size > maxGovernanceFileBytes) {
    invalid("治理数据文件无效或超过大小上限", 503, "GOVERNANCE_STORE_INVALID");
  }
  let value: unknown;
  try { value = JSON.parse(await readFile(path, "utf8")); }
  catch { invalid("治理数据文件损坏", 503, "GOVERNANCE_STORE_INVALID"); }
  const parsed = governanceFileSchema.safeParse(value);
  if (!parsed.success) invalid("治理数据结构无效", 503, "GOVERNANCE_STORE_INVALID");
  assertGovernanceScope(scope, parsed.data);
  const file: GovernanceFile = {
    ...parsed.data,
    projectId: parsed.data.projectId ?? scope.projectId,
    workspaceKey: parsed.data.workspaceKey ?? scope.workspaceKey,
    ...(parsed.data.tenantId === undefined ? { tenantId: scope.tenantId } : {}),
  };
  return { file, exists: true };
}

export async function resolveGovernanceScope(cwd: string, actor?: ProjectBudgetActor | null): Promise<GovernanceScope> {
  const scope = await resolveProjectBudgetScope(cwd, actor);
  return {
    cwd: scope.cwd,
    projectId: scope.projectId,
    tenantId: scope.tenantId,
    workspaceKey: scope.workspaceKey,
  };
}

export async function getGovernanceFile(cwd: string, actor?: ProjectBudgetActor | null) {
  const scope = await resolveGovernanceScope(cwd, actor);
  return readGovernanceFile(scope);
}

export async function mutateGovernanceFile(
  scope: GovernanceScope,
  mutate: (current: GovernanceFile, context: GovernanceMutationContext) => GovernanceFile | null | Promise<GovernanceFile | null>,
  options: { expectedRevision?: number; now?: number } = {},
) {
  const path = await governanceFilePath(scope);
  const release = await acquireGovernanceLock(path);
  try {
    const current = await readGovernanceFile(scope);
    if (options.expectedRevision !== undefined && current.file.revision !== options.expectedRevision) {
      invalid("治理数据已被更新，请重新加载后再保存", 409, "GOVERNANCE_REVISION_CONFLICT");
    }
    const now = options.now ?? Date.now();
    const nextRevision = current.file.revision + 1;
    const changed = await mutate(current.file, { exists: current.exists, now, nextRevision });
    if (changed === null) return { file: current.file, exists: current.exists, written: false };
    const next = governanceFileSchema.parse({
      ...changed,
      schemaVersion: 1,
      revision: nextRevision,
      projectId: scope.projectId,
      workspaceKey: scope.workspaceKey,
      tenantId: scope.tenantId,
      updatedAt: now,
    });
    assertGovernanceScope(scope, next);
    await writeGovernanceFile(scope, next);
    return { file: next, exists: true, written: true };
  } finally {
    release();
  }
}
