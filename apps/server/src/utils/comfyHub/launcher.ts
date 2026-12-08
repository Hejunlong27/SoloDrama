import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { mkdtemp, readFile, rm, stat, writeAtomic } from "@solodrama/file";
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
  cleanupDirectory?: string;
};

type DesktopInstallation = {
  installPath?: string;
  sourceId?: string;
  status?: string;
  lastLaunchedAt?: number;
};

type DesktopSettings = {
  inputDir?: string;
  outputDir?: string;
  modelsDirs?: string[];
};

type DetectedComfyDesktop = {
  executable: string;
  workingDirectory: string;
  inputDirectory?: string;
  outputDirectory?: string;
  modelDirectories: string[];
};

const processes = new Map<string, LaunchProcess>();
const inflight = new Map<string, Promise<EnsureComfyInstanceResult>>();
const modelCategoryNames = [
  "checkpoints", "classifiers", "clip_vision", "configs", "controlnet", "t2i_adapter",
  "diffusers", "diffusion_models", "embeddings", "gligen", "hypernetworks", "latent_upscale_models",
  "loras", "model_patches", "audio_encoders", "photomaker", "style_models", "text_encoders",
  "upscale_models", "background_removal", "frame_interpolation", "geometry_estimation", "optical_flow",
  "detection", "vae", "vae_approx", "LLM", "SEEDVR2", "minimax_music3_training", "moss_music",
  "semantic_bridge", "vosr2", "clip", "unet",
];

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

function localEndpoint(value: string) {
  let url: URL;
  try { url = new URL(value); } catch { return undefined; }
  if (!["http:", "https:"].includes(url.protocol)) return undefined;
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!["127.0.0.1", "localhost", "::1"].includes(host)) return undefined;
  return { host: host === "localhost" ? "127.0.0.1" : host, port: Number(url.port || (url.protocol === "https:" ? 443 : 80)) };
}

async function readDesktopJson<T>(name: string) {
  const root = process.env.APPDATA;
  if (!root) return undefined;
  try { return JSON.parse(await readFile(join(root, "Comfy Desktop", name), "utf8")) as T; }
  catch { return undefined; }
}

function yamlValue(value: string) {
  return `'${value.replaceAll("'", "''")}'`;
}

function extraModelPathsYaml(directories: string[]) {
  return directories.map((directory, index) => [
    `solodrama_${index}:`,
    `  base_path: ${yamlValue(directory)}`,
    ...modelCategoryNames.map(name => `  ${name}: ${name}`),
  ].join("\n")).join("\n") + "\n";
}

async function discoverComfyDesktop(endpointValue: string): Promise<DetectedComfyDesktop> {
  const endpoint = localEndpoint(endpointValue);
  if (!endpoint) throw new Error("只有本机回环地址可以自动启动 ComfyUI Desktop");
  if (process.platform !== "win32") throw new Error("当前系统未提供 ComfyUI Desktop 自动启动");
  const installations = await readDesktopJson<DesktopInstallation[]>("installations.json");
  const installation = installations?.filter(item => item.status === "installed" && item.installPath && item.sourceId !== "cloud")
    .sort((left, right) => (right.lastLaunchedAt ?? 0) - (left.lastLaunchedAt ?? 0))[0];
  if (!installation?.installPath) throw new Error("未检测到已安装的 ComfyUI Desktop 本地实例");
  const comfyDirectory = join(installation.installPath, "ComfyUI");
  const mainPath = join(comfyDirectory, "main.py");
  if (!(await stat(mainPath).catch(() => undefined))?.isFile()) throw new Error("ComfyUI Desktop 安装目录缺少 main.py");
  const candidates = [join(comfyDirectory, ".venv", "Scripts", "python.exe"), join(installation.installPath, "standalone-env", "python.exe")];
  let executable: string | undefined;
  for (const candidate of candidates) {
    if ((await stat(candidate).catch(() => undefined))?.isFile()) { executable = candidate; break; }
  }
  if (!executable) throw new Error("ComfyUI Desktop 安装目录缺少可用的 Python 环境");
  const settings = await readDesktopJson<DesktopSettings>("settings.json");
  const modelDirectories: string[] = [];
  for (const directory of settings?.modelsDirs ?? []) {
    if ((await stat(directory).catch(() => undefined))?.isDirectory()) modelDirectories.push(directory);
  }
  return {
    executable,
    workingDirectory: comfyDirectory,
    inputDirectory: settings?.inputDir,
    outputDirectory: settings?.outputDir,
    modelDirectories,
  };
}

async function startDetectedComfyDesktop(instance: RuntimeComfyInstance) {
  if (!getRuntimePlatform().local) throw new Error("当前服务器环境不允许执行本地启动命令");
  const endpoint = localEndpoint(instance.endpoint);
  if (!endpoint || !Number.isInteger(endpoint.port) || endpoint.port < 1 || endpoint.port > 65535) throw new Error("本地 ComfyUI 地址端口无效");
  const desktop = await discoverComfyDesktop(instance.endpoint);
  const temporaryDirectory = await mkdtemp(resolve(tmpdir(), "solodrama-comfyui-"));
  const extraModelPaths = join(temporaryDirectory, "extraModelPaths.yaml");
  await writeAtomic(extraModelPaths, extraModelPathsYaml(desktop.modelDirectories));
  const args = [
    "main.py", "--listen", endpoint.host, "--port", String(endpoint.port),
    "--disable-auto-launch", "--enable-manager",
    ...(desktop.inputDirectory ? ["--input-directory", desktop.inputDirectory] : []),
    ...(desktop.outputDirectory ? ["--output-directory", desktop.outputDirectory] : []),
    ...(desktop.modelDirectories.length ? ["--extra-model-paths-config", extraModelPaths] : []),
  ];
  const child = spawn(desktop.executable, args, {
    cwd: desktop.workingDirectory,
    windowsHide: true,
    stdio: "ignore",
    env: process.env,
  });
  try {
    await new Promise<void>((resolveSpawn, reject) => {
      child.once("spawn", () => resolveSpawn());
      child.once("error", reject);
    });
  } catch (error) {
    await rm(temporaryDirectory, { recursive: true, force: true });
    throw error;
  }
  const record: LaunchProcess = { startedAt: Date.now(), mode: "command", pid: child.pid, cleanupDirectory: temporaryDirectory };
  processes.set(instance.id, record);
  child.once("exit", (code, signal) => {
    record.exitCode = code;
    if (code && code !== 0) record.error = `ComfyUI 启动命令退出，代码 ${code}${signal ? `，信号 ${signal}` : ""}`;
    if (record.cleanupDirectory) void rm(record.cleanupDirectory, { recursive: true, force: true });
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

async function runEnsure(instance: RuntimeComfyInstance, initial: ConnectionProbe, signal?: AbortSignal, detectedDesktop = false): Promise<EnsureComfyInstanceResult> {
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
      if (detectedDesktop) await startDetectedComfyDesktop(instance);
      else await startService(instance);
      launch = { attempted: true, started: true, mode: detectedDesktop ? "command" : instance.startMode, message: detectedDesktop ? "已自动检测并启动本地 ComfyUI Desktop" : "已执行实例启动" };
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
  if (probe.health.status !== "offline") return { probe };
  const autoStartConfigured = instance.autoStart && instance.startMode !== "none";
  const canAutoDetectDesktop = !!localEndpoint(instance.endpoint);
  if (!autoStartConfigured && !canAutoDetectDesktop) return { probe };

  const current = inflight.get(instance.id);
  if (current) return current;
  const task = runEnsure(instance, probe, signal, !autoStartConfigured).finally(() => inflight.delete(instance.id));
  inflight.set(instance.id, task);
  return task;
}
