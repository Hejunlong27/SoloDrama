import type { Request } from "express";
import { lstat, mkdir, realpath, stat } from "@solodrama/file";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import conf from "@/utils/conf";
import { getMobileLinkConfig, isMobileLinkRequest } from "@/utils/mobileLink";
import { getRuntimePlatform } from "@/lib/platform";

export function isLocalHostRequest(req: Request) {
  if (isMobileLinkRequest(req) || req.res?.locals.multiTenantWeb || req.res?.locals.multiTenantUser?.role === "user") return false;
  if (conf.get("settings", {}).multiTenantEnabled === true && req.res?.locals.multiTenantUser?.role !== "admin") return false;
  const localAddress = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress ?? "") && req.get("x-solodrama-local-client") !== "0";
  const localHost = ["localhost", "127.0.0.1", "[::1]"].includes(req.hostname);
  return localAddress && localHost;
}

function configuredWorkspaceRoot() {
  return resolve(process.env.SOLODRAMA_WORKSPACES_DIR || resolve(dirname(conf.path), "workspaces"));
}

export async function getWorkspaceRoot(req: Request) {
  const user = req.res?.locals.multiTenantUser;
  if (req.res?.locals.multiTenantWeb && !user) throw Object.assign(new Error("请先登录 SoloDrama"), { status: 401 });
  if (user?.role === "user" && !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(user.id)) {
    throw Object.assign(new Error("账号工作区身份无效"), { status: 403 });
  }
  if (!user) {
    const workspaceRoot = configuredWorkspaceRoot();
    try { await mkdir(workspaceRoot, { recursive: true, mode: 0o700 }); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
    const info = await lstat(workspaceRoot);
    if (!info.isDirectory() || info.isSymbolicLink()) throw Object.assign(new Error("工作区目录必须是普通目录"), { status: 403 });
    return realpath(workspaceRoot);
  }
  let root = await realpath(dirname(conf.path));
  const parts = user.role === "user" ? ["multiTenant", "workspaces", user.id] : [];
  for (const part of parts) {
    const path = resolve(root, part);
    try { await mkdir(path, { mode: 0o700 }); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
    const info = await lstat(path);
    if (!info.isDirectory() || info.isSymbolicLink()) throw Object.assign(new Error("工作区目录必须是普通目录"), { status: 403 });
    const actual = await realpath(path);
    const offset = relative(root, actual);
    if (offset === ".." || offset.startsWith(`..${sep}`) || isAbsolute(offset)) {
      throw Object.assign(new Error("只能访问当前账号的工作区"), { status: 403 });
    }
    root = actual;
  }
  return root;
}

function isSameOriginRequest(req: Request) {
  const origin = req.get("origin");
  const localOrigin = `${req.protocol}://${req.get("host")}`;
  return origin === undefined ? req.get("referer")?.startsWith(`${localOrigin}/`) === true : origin === localOrigin;
}

export function isLocalWorkspaceRequest(req: Request) {
  return isLocalHostRequest(req) && isSameOriginRequest(req) && req.get("x-solodrama-workspace") === "1";
}

export function isServerManagedRequest(req: Request) {
  if (isLocalWorkspaceRequest(req)) return true;
  if (isMobileLinkRequest(req) || getRuntimePlatform().requiresLocalHost) return false;
  if (conf.get("settings", {}).multiTenantEnabled === true && req.res?.locals.multiTenantUser?.role !== "admin") return false;
  // ACT: 独立服务器（如仙宫云镜像）没有桌面宿主，模型供应商与 ComfyHub 允许同源页面管理；
  // 该放宽不扩大到文件选择、插件等本机能力。
  return isSameOriginRequest(req) && req.get("x-solodrama-workspace") === "1";
}

export function isComfyHubManagementRequest(req: Request) {
  return isServerManagedRequest(req);
}

export function isModelProviderManagementRequest(req: Request) {
  return isServerManagedRequest(req);
}

export async function resolveWorkspace(req: Request, path: string) {
  if (!isAbsolute(path)) throw Object.assign(new Error("工作目录必须是绝对路径"), { status: 400 });
  const user = req.res?.locals.multiTenantUser;
  if (req.res?.locals.multiTenantWeb && !user) throw Object.assign(new Error("请先登录 SoloDrama"), { status: 401 });
  const userRoot = user?.role === "user" ? await getWorkspaceRoot(req) : null;
  if (userRoot) {
    const offset = relative(userRoot, resolve(path));
    if (offset === ".." || offset.startsWith(`..${sep}`) || isAbsolute(offset)) {
      throw Object.assign(new Error("只能访问当前账号的工作区"), { status: 403 });
    }
  }
  const directory = await realpath(path).catch((err: NodeJS.ErrnoException) => {
    if (err.code === "ENOENT" || err.code === "ENOTDIR") throw Object.assign(new Error("工作目录不存在，请重新选择文件夹"), { status: 404 });
    throw err;
  });
  if (!(await stat(directory)).isDirectory()) throw Object.assign(new Error("工作目录不是文件夹，请重新选择"), { status: 404 });
  if (user?.role === "admin") return directory;
  if (userRoot) {
    const offset = relative(userRoot, directory);
    if (offset !== ".." && !offset.startsWith(`..${sep}`) && !isAbsolute(offset)) return directory;
    throw Object.assign(new Error("只能访问当前账号的工作区"), { status: 403 });
  }
  if (getRuntimePlatform().local && isLocalWorkspaceRequest(req)) return directory;

  if (isMobileLinkRequest(req)) {
    for (const root of getMobileLinkConfig().directories) {
      const offset = relative(root, directory);
      if (offset !== ".." && !offset.startsWith(`..${sep}`) && !isAbsolute(offset)) return directory;
    }
  }

  const root = await realpath(configuredWorkspaceRoot()).catch((err: NodeJS.ErrnoException) => {
    if (err.code === "ENOENT") return null;
    throw err;
  });
  if (root) {
    const offset = relative(root, directory);
    if (offset !== ".." && !offset.startsWith(`..${sep}`) && !isAbsolute(offset)) return directory;
  }
  throw Object.assign(new Error("服务器部署只能使用服务器工作区"), { status: 403 });
}
