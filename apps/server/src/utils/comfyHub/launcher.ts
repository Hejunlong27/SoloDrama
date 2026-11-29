import { spawn } from "node:child_process";
import { isAbsolute } from "node:path";
import { stat } from "@solodrama/file";
import { getRuntimePlatform } from "@/lib/platform";
import { assertProviderUrl } from "@/utils/media/providerUrl";
import { remoteAddress } from "@/utils/workspace/download";
import { probeInstance, type ConnectionProbe } from "./connector";
import { comfyHubStore, type RuntimeComfyInstance } from "./store";

export type ComfyLaunchState = {
  attempted: boolean;
  started: boolean;
  mode?: RuntimeComfyInstance["startMode"];
  message?: string;
};

export type EnsureComfyInstanceResult = {
  probe: ConnectionProbe;
  launch?: ComfyLaunchState;
};

type LaunchProcess = {
  startedAt: number;
  mode: "command" | "http";
  pid?: number;
  exitCode?: number | null;
  error?: string;
};

const processes = new Map<string, LaunchProcess>();
const inflight = new Map<string, Promise<EnsureComfyInstanceResult>>();

function wait(ms: number, signal?: AbortSignal) {
  signal?.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, ms);
    const abort = () => {
      clearTimeout(timer);
      reject(signal?.reason || new DOMException("已取消", "AbortError"));
    };
    signal?.addEventListener("abort", abort, { once: true });
  });
}

function launchError(error: unknown) {
  return error instanceof Error ? error.message : String(error || "启动失败");
}

async function startCommand(instance: RuntimeComfyInstance) {
  if (!getRuntimePlatform().local) throw new Error("当前服务器环境不允许执行本地启动命令，请改用 HTTP 启动接口");
  const command = instance.startCommand?.trim();
  if (!command) throw new Error("未填写本地 ComfyUI 启动命令");
  let cwd: string | undefined;
  if (instance.startWorkingDirectory?.trim()) {
    cwd = instance.startWorkingDirectory.trim();
    if (!isAbsolute(cwd)) throw new Error("ComfyUI 工作目录必须是绝对路径");
    const info = await stat(cwd).catch(() => undefined);
    if (!info?.isDirectory()) throw new Error("ComfyUI 工作目录不存在或不是文件夹");
  }
  const child = spawn(command, {
    cwd,
    shell: true,
    windowsHide: true,
    stdio: "ignore",
    env: process.env,
  });
  await new Promise<void>((resolve, reject) => {
    child.once("spawn", () => resolve());
    child.once("error", reject);
  });
  const record: LaunchProcess = { startedAt: Date.now(), mode: "command", pid: child.pid };
  processes.set(instance.id, record);
  child.once("exit", (code, signal) => {
    record.exitCode = code;
    if (code && code !== 0) record.error = `启动命令退出，代码 ${code}${signal ? `，信号 ${signal}` : ""}`;
  });
  child.unref();
}

async function startHttp(instance: RuntimeComfyInstance) {
  const value = instance.startUrl?.trim();
  if (!value) throw new Error("未填写云端 ComfyUI 启动接口");
  const url = instance.allowPrivateNetwork ? assertProviderUrl(value) : remoteAddress(value);
  const body = instance.startBody?.trim();
  const response = await fetch(url, {
    method: instance.startMethod,
    headers: body && instance.startMethod !== "GET" ? { "Content-Type": "application/json", Accept: "application/json" } : { Accept: "application/json" },
    body: body && instance.startMethod !== "GET" ? body : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(Math.min(30000, Math.max(5000, instance.connectionTimeoutMs))),
  });
  if (!response.ok) throw new Error(`ComfyUI 启动接口返回 HTTP ${response.status}`);
  processes.set(instance.id, { startedAt: Date.now(), mode: "http" });
}

async function startService(instance: RuntimeComfyInstance) {
  if (instance.startMode === "command") return startCommand(instance);
  if (instance.startMode === "http") return startHttp(instance);
  throw new Error("未配置 ComfyUI 启动方式");
}

async function runEnsure(instance: RuntimeComfyInstance, initial: ConnectionProbe, signal?: AbortSignal): Promise<EnsureComfyInstanceResult> {
  const timeoutMs = instance.startTimeoutSeconds * 1000;
  const previous = processes.get(instance.id);
  const recentAttempt = previous && Date.now() - previous.startedAt < timeoutMs;
  let launch: ComfyLaunchState = {
    attempted: !!recentAttempt,
    started: !!recentAttempt,
    mode: instance.startMode,
    ...(recentAttempt ? { message: "实例启动已在处理中" } : {}),
  };

  if (!recentAttempt) {
    try {
      await startService(instance);
      launch = { attempted: true, started: true, mode: instance.startMode, message: "已执行实例启动" };
    } catch (error) {
      const message = `自动启动失败：${launchError(error)}`;
      const probe = { ...initial, health: { ...initial.health, status: "offline" as const, error: message } };
      await comfyHubStore.updateHealth(instance.id, probe.health);
      return { probe, launch: { attempted: true, started: false, mode: instance.startMode, message } };
    }
  }

  const deadline = Date.now() + timeoutMs;
  let latest = initial;
  while (Date.now() < deadline) {
    signal?.throwIfAborted();
    await wait(Math.min(1500, Math.max(250, deadline - Date.now())), signal);
    latest = await probeInstance(instance);
    await comfyHubStore.updateHealth(instance.id, latest.health);
    if (latest.health.status !== "offline") {
      return { probe: latest, launch: { ...launch, started: true, message: "实例已自动启动并连接" } };
    }
    const processState = processes.get(instance.id);
    if (processState?.error) {
      const message = `自动启动失败：${processState.error}`;
      const probe = { ...latest, health: { ...latest.health, status: "offline" as const, error: message } };
      await comfyHubStore.updateHealth(instance.id, probe.health);
      return { probe, launch: { attempted: true, started: false, mode: instance.startMode, message } };
    }
  }

  const message = `已执行实例启动，但在 ${instance.startTimeoutSeconds} 秒内未就绪`;
  const probe = { ...latest, health: { ...latest.health, status: "offline" as const, error: message } };
  await comfyHubStore.updateHealth(instance.id, probe.health);
  return { probe, launch: { attempted: true, started: false, mode: instance.startMode, message } };
}

export async function ensureComfyInstance(instance: RuntimeComfyInstance, signal?: AbortSignal): Promise<EnsureComfyInstanceResult> {
  const probe = await probeInstance(instance);
  await comfyHubStore.updateHealth(instance.id, probe.health);
  if (probe.health.status !== "offline" || !instance.autoStart || instance.startMode === "none") return { probe };

  const current = inflight.get(instance.id);
  if (current) return current;
  const task = runEnsure(instance, probe, signal).finally(() => inflight.delete(instance.id));
  inflight.set(instance.id, task);
  return task;
}