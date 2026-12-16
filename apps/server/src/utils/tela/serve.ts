import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { mkdir, rm, writeAtomic } from "@solodrama/file";
import {
  classifyFailure,
  resolveConfig,
  resolveTelaQualityProfile,
  terminateProcess,
  type TelaQuality,
} from "./index";

export type TelaServeReference = {
  path: string;
  scope?: string;
  promptOnly?: boolean;
};

export type TelaServeWindowOptions = {
  frames: number;
  overlap: number;
  blend: string;
  rope?: "local" | "global";
};

export type TelaServeRenderRequest = {
  prompt: string;
  frames: number;
  size: string;
  seed?: number;
  references?: TelaServeReference[];
  firstFrame?: string;
  lastFrame?: string;
  negativePrompt?: string;
  audio?: "generate" | "none" | "forced";
  windows?: TelaServeWindowOptions;
  signal?: AbortSignal;
};

export type TelaServeRenderResult = {
  bytes: Uint8Array;
  jobId: string;
  elapsedSeconds: number;
};

export type TelaServeSession = {
  readonly port: number;
  readonly quality: TelaQuality;
  readonly workDirectory: string;
  render(request: TelaServeRenderRequest): Promise<TelaServeRenderResult>;
  close(): Promise<void>;
};

type StartOptions = {
  signal?: AbortSignal;
  preferredPort?: number;
};

type HealthResponse = {
  status?: string;
  ready?: boolean;
};

const defaultServePort = 8791;
const maxLogTail = 64 * 1024;

function sleep(milliseconds: number) {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

function combinedSignal(timeoutMs: number, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

async function findFreePort(preferredPort: number) {
  for (const port of [preferredPort, 0]) {
    try {
      const server = Bun.serve({
        hostname: "127.0.0.1",
        port,
        fetch: () => new Response("ok"),
      });
      const selected = server.port ?? port;
      server.stop(true);
      return selected;
    } catch {
      // ACT: 首选端口占用时交给系统分配临时端口，不修改其他服务配置。
    }
  }
  throw new Error("找不到可用本地端口启动 Tela 服务");
}

async function requestJson<T>(url: string, init: RequestInit, timeoutMs: number, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { ...init, signal: combinedSignal(timeoutMs, signal) });
  const text = await response.text();
  if (!response.ok) throw new Error(`Tela HTTP ${response.status}：${text.trim().slice(0, 600) || response.statusText}`);
  if (!text.trim()) return {} as T;
  return JSON.parse(text) as T;
}

async function waitForHealth(baseUrl: string, processHandle: ReturnType<typeof Bun.spawn<"ignore", "pipe", "pipe">>, timeoutMs: number, logTail: () => string, signal?: AbortSignal) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    signal?.throwIfAborted();
    if (processHandle.exitCode !== null) {
      throw new Error(`Tela 服务提前退出（退出码 ${processHandle.exitCode}）：${logTail() || "无日志"}`);
    }
    try {
      const health = await requestJson<HealthResponse>(`${baseUrl}/health`, { method: "GET" }, 3_000, signal);
      const status = String(health.status ?? "").toLowerCase();
      if (health.ready === true || status === "ok" || status === "ready" || (!status && health.ready !== false)) return;
    } catch (error) {
      if (signal?.aborted) throw error;
      // ACT: 启动阶段服务尚未监听时继续轮询；真正的启动失败由进程退出或总超时报告。
    }
    await sleep(500);
  }
  throw new Error(`等待 Tela 服务就绪超时（${Math.round(timeoutMs / 1000)} 秒）：${logTail() || "无日志"}`);
}

async function consumeLog(stream: ReadableStream<Uint8Array> | undefined, append: (text: string) => void) {
  if (!stream) return;
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      append(decoder.decode(value, { stream: true }));
    }
    const tail = decoder.decode();
    if (tail) append(tail);
  } catch {
    // ACT: 服务进程终止时日志流可能中断，不影响主任务的错误报告。
  }
}

function referenceArgument(reference: TelaServeReference) {
  let value = reference.path;
  if (reference.promptOnly) value += ":prompt";
  if (reference.scope) value += `:${reference.scope.replace(/^:/, "")}`;
  return value;
}

export async function startTelaServeSession(
  providerConfig: Record<string, unknown>,
  quality: TelaQuality,
  options: StartOptions = {},
): Promise<TelaServeSession> {
  options.signal?.throwIfAborted();
  const config = resolveConfig(providerConfig);
  const profile = await resolveTelaQualityProfile(providerConfig, quality);
  const preferredPort = Number(options.preferredPort ?? process.env.TELA_SERVE_PORT ?? defaultServePort);
  const port = await findFreePort(Number.isFinite(preferredPort) && preferredPort > 0 ? preferredPort : defaultServePort);
  const workDirectory = join(config.cache, "longVideo", "serve", randomUUID());
  await mkdir(workDirectory, { recursive: true });
  const presetPath = join(workDirectory, "preset.txt");
  await writeAtomic(presetPath, profile.preset, { mode: 0o600 });

  const quant = profile.checkpoint && /w4a8|int4/i.test(profile.checkpoint) ? "w4a8" : "int8";
  const argv = [
    config.executable,
    "serve",
    "--preset", presetPath,
    "--listen", `127.0.0.1:${port}`,
    "--allow-local-paths",
    "--work-dir", workDirectory,
    "--vram-budget", config.vramBudget,
    "--quant", `dit=${quant}`,
    "--quant", "vae-video-dec=int8",
    "--sampler", "euler",
    "--cfg", "1.0",
    "--shift", "6/3",
  ];
  if (config.textQuant) argv.push("--quant", `text=${config.textQuant}`);
  if (profile.knots) argv.push("--knots", profile.knots);
  if (profile.steps) argv.push("--steps", String(profile.steps));
  if (!profile.sparkReblockReuse) argv.push("--spark-reblock-reuse", "off");

  const env: Record<string, string> = {
    ...Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => typeof entry[1] === "string")),
    TELA_MODELS: config.models,
    TELA_CACHE: config.cache,
    COMFYUI_MODELS: "off",
  };
  const processHandle = Bun.spawn(argv, {
    cwd: config.home,
    env,
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
  });
  let log = "";
  const appendLog = (text: string) => {
    log = `${log}${text}`.slice(-maxLogTail);
  };
  void consumeLog(processHandle.stdout, appendLog);
  void consumeLog(processHandle.stderr, appendLog);

  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    const baseUrl = `http://127.0.0.1:${port}`;
    try {
      await fetch(`${baseUrl}/free`, { method: "POST", signal: AbortSignal.timeout(10_000) });
    } catch {
      // ACT: /free 是尽力释放显存，子进程仍会被终止。
    }
    await terminateProcess(processHandle);
    await Promise.race([processHandle.exited, sleep(5_000)]).catch(() => undefined);
    await rm(workDirectory, { recursive: true, force: true }).catch(error => console.warn(`Tela 服务临时目录清理失败：${workDirectory}`, error));
  };

  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await waitForHealth(baseUrl, processHandle, config.serveStartupTimeoutMs, () => log, options.signal);
  } catch (error) {
    await close();
    throw error;
  }

  async function render(request: TelaServeRenderRequest): Promise<TelaServeRenderResult> {
    if (closed) throw new Error("Tela 服务已关闭");
    request.signal?.throwIfAborted();
    const references = (request.references ?? []).slice(0, 9).map(referenceArgument);
    const renderOptions = [`audio=${request.audio ?? "generate"}`];
    if (request.firstFrame) renderOptions.push(`first_frame=${request.firstFrame}`);
    if (request.lastFrame) renderOptions.push(`last_frame=${request.lastFrame}`);
    if (request.negativePrompt?.trim()) renderOptions.push(`prompt_neg=${request.negativePrompt.trim()}`);
    if (request.windows) {
      renderOptions.push(`window_frames=${request.windows.frames}`);
      renderOptions.push(`window_overlap=${request.windows.overlap}`);
      renderOptions.push(`window_blend=${request.windows.blend}`);
      if (request.windows.rope) renderOptions.push(`window_rope=${request.windows.rope}`);
    }
    const body: Record<string, unknown> = {
      prompt: request.prompt,
      frames: request.frames,
      size: request.size,
      seed: request.seed ?? 0,
      options: renderOptions,
    };
    if (references.length) body.refs = references;
    const startedAt = Date.now();
    const submitted = await requestJson<{ id?: string }>(`${baseUrl}/v1/videos`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
    }, 60_000, request.signal);
    const jobId = String(submitted.id ?? "");
    if (!jobId) throw new Error(`Tela 服务未返回任务 ID：${JSON.stringify(submitted).slice(0, 300)}`);
    try {
      const deadline = Date.now() + config.timeoutMs + 180_000;
      let job: { status?: string; error?: string; elapsed_s?: number } = {};
      while (true) {
        request.signal?.throwIfAborted();
        if (Date.now() > deadline) throw new Error(`Tela 长视频分段等待超时：${jobId}`);
        await sleep(1_000);
        job = await requestJson(`${baseUrl}/v1/videos/${encodeURIComponent(jobId)}`, { method: "GET" }, 30_000, request.signal);
        const status = String(job.status ?? "").toLowerCase();
        if (["completed", "succeeded", "done"].includes(status)) break;
        if (["failed", "error", "cancelled", "canceled"].includes(status)) {
          throw new Error(`Tela 长视频分段失败：${String(job.error ?? JSON.stringify(job)).slice(0, 500)}`);
        }
      }
      const response = await fetch(`${baseUrl}/v1/videos/${encodeURIComponent(jobId)}/content`, {
        method: "GET",
        signal: combinedSignal(300_000, request.signal),
      });
      if (!response.ok) throw new Error(`Tela 下载成片失败（HTTP ${response.status}）：${(await response.text()).slice(0, 400)}`);
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.byteLength < 1024) throw new Error(`Tela 返回成片数据过小（${bytes.byteLength} bytes）`);
      try {
        await requestJson(`${baseUrl}/v1/videos/${encodeURIComponent(jobId)}`, { method: "DELETE" }, 15_000, request.signal);
      } catch {
        // ACT: 下载成功后清理远程任务失败不覆盖成片结果。
      }
      return { bytes, jobId, elapsedSeconds: Math.max(0, (Date.now() - startedAt) / 1000) };
    } catch (error) {
      try {
        await requestJson(`${baseUrl}/v1/videos/${encodeURIComponent(jobId)}`, { method: "DELETE" }, 10_000);
      } catch {
        // ACT: 失败清理尽力而为。
      }
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`${message}${log ? `；服务日志尾部：${log.slice(-800)}` : ""}`);
    }
  }

  return {
    port,
    quality,
    workDirectory,
    render,
    close,
  };
}
