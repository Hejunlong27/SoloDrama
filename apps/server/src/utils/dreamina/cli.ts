import { spawn } from "node:child_process";

const defaultTimeoutMs = 60_000;
const maxOutputBytes = 16 * 1024 * 1024;

type DreaminaEnvelope<T> = {
  schemaVersion?: string;
  ok?: boolean;
  data?: T;
  error?: { code?: string; reason?: string; message?: string };
  meta?: { requestId?: string };
};

export type DreaminaResult<T> = { data: T; requestId?: string };

type DreaminaRunOptions = { signal?: AbortSignal; timeoutMs?: number };

function dreaminaCommand() {
  return process.env.DREAMINA_CANVAS_COMMAND?.trim() || "dreamina-canvas";
}

function commandError(message: string, details: Record<string, unknown> = {}) {
  return Object.assign(new Error(message), { status: 502, ...details });
}

export async function runDreamina<T = unknown>(args: string[], options: DreaminaRunOptions = {}): Promise<DreaminaResult<T>> {
  if (args.some(value => !value || value.includes("\0") || value.length > 8192)) throw new Error("即梦命令参数无效");
  options.signal?.throwIfAborted();
  const timeoutMs = Math.max(1_000, Math.min(options.timeoutMs ?? defaultTimeoutMs, 10 * 60_000));
  return await new Promise<DreaminaResult<T>>((resolve, reject) => {
    const child = spawn(dreaminaCommand(), [...args, "--format", "json", "--non-interactive"], {
      windowsHide: true,
      shell: false,
      env: { ...process.env, NO_COLOR: "1" },
    });
    let stdout = "";
    let stderr = "";
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", abort);
      callback();
    };
    const stop = (error: Error) => {
      finish(() => reject(error));
      if (!child.killed) child.kill();
    };
    const abort = () => stop(commandError("即梦命令已取消", { code: "DREAMINA_ABORTED" }));
    options.signal?.addEventListener("abort", abort, { once: true });
    timer = setTimeout(() => stop(commandError("即梦命令超时", { code: "DREAMINA_TIMEOUT" })), timeoutMs);
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
      if (Buffer.byteLength(stdout, "utf8") > maxOutputBytes) stop(commandError("即梦命令输出过大", { code: "DREAMINA_OUTPUT_OVERFLOW" }));
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr = `${stderr}${chunk.toString("utf8")}`.slice(-32_768);
    });
    child.once("error", error => stop(commandError(`无法启动即梦 CLI：${error.message}`, { code: "DREAMINA_START_FAILED" })));
    child.once("close", code => {
      if (settled) return;
      const text = stdout.trim();
      let payload: DreaminaEnvelope<T> | undefined;
      try { payload = text ? JSON.parse(text) as DreaminaEnvelope<T> : undefined; }
      catch { /* ACT: CLI 非 JSON 输出只在错误信息中保留摘要，不向调用方返回原始进程输出。 */ }
      if (payload?.ok === true && payload.data !== undefined) {
        finish(() => resolve({ data: payload!.data as T, ...(payload!.meta?.requestId ? { requestId: payload!.meta.requestId } : {}) }));
        return;
      }
      const reason = payload?.error?.message || payload?.error?.reason || stderr.trim() || (code === 0 ? "即梦 CLI 未返回有效数据" : `即梦 CLI 退出码 ${code}`);
      finish(() => reject(commandError(reason.slice(0, 4000), {
        code: payload?.error?.code || payload?.error?.reason || "DREAMINA_COMMAND_FAILED",
        requestId: payload?.meta?.requestId,
      })));
    });
  });
}

export function dreaminaVersion(signal?: AbortSignal) {
  return runDreamina<{ version?: string; commit?: string; buildTime?: string; edition?: string; distribution?: string }>(["version"], { signal, timeoutMs: 15_000 });
}

export function dreaminaAccount(signal?: AbortSignal) {
  return runDreamina<Record<string, unknown>>(["auth", "account"], { signal });
}

export function dreaminaCurrentCanvas(signal?: AbortSignal) {
  return runDreamina<Record<string, unknown>>(["canvas", "current"], { signal });
}

export function dreaminaCanvasList(signal?: AbortSignal) {
  return runDreamina<Record<string, unknown>>(["canvas", "ls"], { signal });
}

export function dreaminaModelList(type: "image" | "video" | "audio" | "model3d" | undefined, signal?: AbortSignal) {
  return runDreamina<Record<string, unknown>>(["model", "ls", ...(type ? ["--type", type] : [])], { signal });
}

export function dreaminaVoiceList(signal?: AbortSignal) {
  return runDreamina<Record<string, unknown>>(["voice", "ls"], { signal, timeoutMs: 90_000 });
}

export function dreaminaNodeList(input: { projectId: string; query?: string; types?: string[]; limit?: number; offset?: number }, signal?: AbortSignal) {
  return runDreamina<Record<string, unknown>>([
    "node", "ls",
    "--project-id", input.projectId,
    ...(input.query ? ["--query", input.query] : []),
    ...(input.types ?? []).flatMap(type => ["--type", type]),
    ...(input.limit ? ["--limit", String(input.limit)] : []),
    ...(input.offset !== undefined ? ["--offset", String(input.offset)] : []),
  ], { signal });
}

export function dreaminaResourceGet(input: { resourceId: string; projectId?: string }, signal?: AbortSignal) {
  return runDreamina<Record<string, unknown>>([
    "resource", "get",
    "--resource-id", input.resourceId,
    ...(input.projectId ? ["--project-id", input.projectId] : []),
  ], { signal });
}

export function dreaminaNodeShow(input: { nodeId: string; projectId?: string }, signal?: AbortSignal) {
  return runDreamina<Record<string, unknown>>([
    "node", "show",
    "--node-id", input.nodeId,
    ...(input.projectId ? ["--project-id", input.projectId] : []),
  ], { signal });
}

export function dreaminaOperationStatus(input: { operationRef: string; projectId?: string }, signal?: AbortSignal) {
  return runDreamina<Record<string, unknown>>([
    "operation", "status", input.operationRef,
    ...(input.projectId ? ["--project-id", input.projectId] : []),
  ], { signal });
}

export function dreaminaOperationWait(input: { operationRef: string; projectId?: string; timeout?: string; interval?: string }, signal?: AbortSignal) {
  return runDreamina<Record<string, unknown>>([
    "operation", "wait", input.operationRef,
    ...(input.projectId ? ["--project-id", input.projectId] : []),
    ...(input.timeout ? ["--timeout", input.timeout] : []),
    ...(input.interval ? ["--interval", input.interval] : []),
  ], { signal, timeoutMs: 15 * 60_000 });
}
