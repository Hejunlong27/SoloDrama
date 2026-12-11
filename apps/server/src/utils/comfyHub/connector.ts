import { randomUUID } from "node:crypto";
import { remoteAddress } from "@/utils/workspace/download";
import { assertProviderUrl } from "@/utils/media/providerUrl";
import type { RuntimeComfyInstance, RuntimeComfyWorkflow } from "./store";

export type ComfyHealth = {
  status: "online" | "offline" | "degraded" | "unknown";
  checkedAt: number;
  latency?: number;
  version?: string;
  system?: Record<string, unknown>;
  features?: string[];
  nodeCount?: number;
  queueRunning?: number;
  queuePending?: number;
  websocket?: "connected" | "unavailable" | "unknown";
  error?: string;
};

export type ConnectionProbe = { health: ComfyHealth; nodeNames: string[]; modelNames: string[]; features: string[] };

function collectModelNames(value: unknown, output: Set<string>) {
  if (typeof value === "string") {
    if (/\.(?:safetensors|gguf|ckpt|pt|pth|bin)$/i.test(value)) output.add(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectModelNames(item, output);
    return;
  }
  if (value && typeof value === "object") {
    for (const item of Object.values(value as Record<string, unknown>)) collectModelNames(item, output);
  }
}

function endpointUrl(instance: RuntimeComfyInstance, path: string) {
  const url = new URL(path, instance.endpoint.endsWith("/") ? instance.endpoint : `${instance.endpoint}/`);
  if (!instance.allowPrivateNetwork) remoteAddress(url.href);
  else assertProviderUrl(url);
  return url;
}

function websocketUrl(instance: RuntimeComfyInstance) {
  if (instance.websocketEndpoint) {
    const url = new URL(instance.websocketEndpoint);
    if (!["ws:", "wss:"].includes(url.protocol) || url.username || url.password) throw Object.assign(new Error("WebSocket 地址无效"), { status: 400 });
    return url;
  }
  const url = new URL(instance.endpoint);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.pathname = `${url.pathname.replace(/\/+$/, "")}/ws`;
  url.search = `?clientId=${encodeURIComponent(`solodrama-${randomUUID()}`)}`;
  url.hash = "";
  if (!instance.allowPrivateNetwork) remoteAddress(url.href.replace(/^ws/, "http"));
  else assertProviderUrl(url.href.replace(/^ws/, "http"));
  return url;
}

function headers(instance: RuntimeComfyInstance, json = false) {
  const token = instance.token.trim().replace(/^Bearer\s+/i, "");
  const result: Record<string, string> = { Accept: "application/json", ...instance.customHeaders };
  if (json) result["Content-Type"] = "application/json";
  if (instance.authMode === "bearer" && token) result.Authorization = `Bearer ${token}`;
  if (instance.authMode === "header" && instance.authHeaderName && token) result[instance.authHeaderName] = instance.token.trim();
  return result;
}

async function request(instance: RuntimeComfyInstance, path: string, init: RequestInit = {}, timeoutMs = instance.connectionTimeoutMs) {
  const url = endpointUrl(instance, path);
  const timeout = AbortSignal.timeout(timeoutMs);
  const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  return fetch(url, { ...init, headers: { ...headers(instance, typeof init.body === "string"), ...(init.headers as Record<string, string> | undefined) }, redirect: "error", signal });
}

async function json(response: Response, limit = 32 * 1024 * 1024): Promise<Record<string, unknown>> {
  const length = Number(response.headers.get("content-length"));
  if (length > limit) throw Object.assign(new Error("ComfyUI 响应超过大小限制"), { status: 502 });
  const text = await response.text();
  if (Buffer.byteLength(text, "utf8") > limit) throw Object.assign(new Error("ComfyUI 响应超过大小限制"), { status: 502 });
  try {
    const value: unknown = JSON.parse(text);
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
    return value as Record<string, unknown>;
  } catch { throw Object.assign(new Error("ComfyUI 返回了无效 JSON"), { status: 502 }); }
}

function probeFailureMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error || "");
  if (/fetch failed|econnrefused|econnreset|enotfound|timed out|timeout|networkerror/i.test(message)) return "无法连接 ComfyUI；实例可能未启动，或地址、端口不可达";
  return message || "无法连接 ComfyUI";
}

function errorForStatus(status: number) {
  if (status === 401 || status === 403) return "鉴权失败，请检查 Token 或自定义 Header";
  if (status === 404) return "ComfyUI 接口不存在，请检查服务地址和版本";
  if (status === 429) return "ComfyUI 请求过于频繁";
  if (status >= 500) return `ComfyUI 服务异常（HTTP ${status}）`;
  return `ComfyUI 请求失败（HTTP ${status}）`;
}

async function optionalJson(instance: RuntimeComfyInstance, path: string, timeoutMs?: number) {
  const response = await request(instance, path, {}, timeoutMs);
  if (!response.ok) throw Object.assign(new Error(errorForStatus(response.status)), { status: response.status });
  return json(response);
}

function queueCounts(payload: Record<string, unknown>) {
  const running = Array.isArray(payload.queue_running) ? payload.queue_running.length : 0;
  const pending = Array.isArray(payload.queue_pending) ? payload.queue_pending.length : 0;
  return { running, pending };
}

function queueContainsPrompt(payload: Record<string, unknown>, promptId: string) {
  return ["queue_running", "queue_pending"].some(key => Array.isArray(payload[key]) && payload[key].some(item => Array.isArray(item) && String(item[1]) === promptId));
}

function featureNames(value: Record<string, unknown>) {
  return Object.keys(value).filter(key => value[key] !== false && value[key] != null).sort();
}

async function websocketProbe(instance: RuntimeComfyInstance) {
  const url = websocketUrl(instance);
  return new Promise<"connected" | "unavailable">(resolve => {
    let settled = false;
    let socket: WebSocket | undefined;
    const finish = (value: "connected" | "unavailable") => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { socket?.close(); } catch { /* 探测连接关闭失败不影响结果。 */ }
      resolve(value);
    };
    const timer = setTimeout(() => finish("unavailable"), Math.min(5000, instance.connectionTimeoutMs));
    try {
      socket = new WebSocket(url);
      socket.onopen = () => finish("connected");
      socket.onerror = () => finish("unavailable");
      socket.onclose = () => finish("unavailable");
    } catch { finish("unavailable"); }
  });
}

export async function probeInstance(instance: RuntimeComfyInstance): Promise<ConnectionProbe> {
  const startedAt = performance.now();
  let system: Record<string, unknown>;
  try {
    system = await optionalJson(instance, "system_stats");
  } catch (error) {
    return { health: { status: "offline", checkedAt: Date.now(), latency: Math.round(performance.now() - startedAt), error: probeFailureMessage(error) }, nodeNames: [], modelNames: [], features: [] };
  }
  let nodeNames: string[] = [];
  let modelNames: string[] = [];
  let features: string[] = [];
  let queueRunning: number | undefined;
  let queuePending: number | undefined;
  let objectInfoError: string | undefined;
  let degraded = false;
  try {
    // ACT: 大型云端实例的 /object_info 首次加载可能超过连接超时，单独给予节点清单更长的读取窗口。
    const objectInfo = await optionalJson(instance, "object_info", Math.max(instance.connectionTimeoutMs, 60000));
    nodeNames = Object.keys(objectInfo).sort();
    if (!nodeNames.length) throw new Error("节点清单为空");
    const models = new Set<string>();
    collectModelNames(objectInfo, models);
    modelNames = [...models].sort();
  } catch (error) {
    degraded = true;
    const message = error instanceof Error ? error.message : String(error || "");
    objectInfoError = /timeout|timed out|abort/i.test(message)
      ? "ComfyUI 节点清单读取超时；实例可能仍在加载节点，请稍后重试"
      : `ComfyUI 节点清单读取失败：${message || "实例未返回节点信息"}`;
  }
  try { const counts = queueCounts(await optionalJson(instance, "queue")); queueRunning = counts.running; queuePending = counts.pending; }
  catch { degraded = true; }
  try { features = featureNames(await optionalJson(instance, "features")); }
  catch { /* features 是可选扩展，不降低基础可用性。 */ }
  const websocket = await websocketProbe(instance).catch(() => "unavailable" as const);
  if (websocket !== "connected") degraded = true;
  const versionValue = system.system && typeof system.system === "object" ? (system.system as Record<string, unknown>).comfyui_version : undefined;
  return {
    health: {
      status: degraded ? "degraded" : "online", checkedAt: Date.now(), latency: Math.round(performance.now() - startedAt),
      version: typeof versionValue === "string" ? versionValue : undefined, system, features, nodeCount: nodeNames.length,
      queueRunning, queuePending, websocket, ...(objectInfoError ? { error: objectInfoError } : {}),
    },
    nodeNames, modelNames, features,
  };
}

export async function verifyWorkflow(instance: RuntimeComfyInstance, workflow: RuntimeComfyWorkflow) {
  const probe = await probeInstance(instance);
  if (probe.health.status === "offline" || !probe.nodeNames.length) return { compatible: false, missingNodes: [] as string[], missingModels: [] as string[], health: probe.health, nodeNames: [] as string[] };
  const availableNodes = new Set(probe.nodeNames);
  const availableModels = new Set(probe.modelNames);
  const missingNodes = workflow.requiredNodes.filter(node => !availableNodes.has(node));
  const missingModels = workflow.requiredModels.filter(model => !availableModels.has(model));
  return {
    compatible: missingNodes.length === 0 && missingModels.length === 0,
    missingNodes, missingModels, health: probe.health, nodeNames: probe.nodeNames,
  };
}

export async function submitWorkflow(instance: RuntimeComfyInstance, workflow: RuntimeComfyWorkflow, prompt: Record<string, unknown>) {
  const body: Record<string, unknown> = { prompt, client_id: `solodrama-${randomUUID()}` };
  if (workflow.format === "ui" && workflow.sourceWorkflow) {
    try {
      body.extra_data = { extra_pnginfo: { workflow: JSON.parse(workflow.sourceWorkflow), prompt } };
    } catch {
      // ACT: 源工作流损坏时仍允许执行 API prompt，但历史任务只能回看 API 工作流。
    }
  }
  const response = await request(instance, "prompt", {
    method: "POST", body: JSON.stringify(body),
  });
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).trim().slice(0, 4000);
    const message = detail ? `${errorForStatus(response.status)}：${detail}` : errorForStatus(response.status);
    const error = Object.assign(new Error(message), { status: response.status }) as Error & { notSubmitted?: boolean };
    // ACT: 4xx（408 除外）和 429 表示请求在接单前被明确拒绝；5xx/408 仍可能是已处理但响应丢失。
    if (response.status >= 400 && response.status < 500 && response.status !== 408 || response.status === 429) error.notSubmitted = true;
    throw error;
  }
  const payload = await json(response);
  if (typeof payload.prompt_id !== "string" || !payload.prompt_id) throw Object.assign(new Error("ComfyUI 提交响应缺少 prompt_id"), { status: 502, code: "MEDIA_TASK_FAILED" });
  return payload.prompt_id;
}

export async function uploadMedia(instance: RuntimeComfyInstance, data: Uint8Array, mimeType: string, name: string) {
  const extension = mimeType.split("/")[1]?.replace("jpeg", "jpg").replace(/[^a-z0-9]/gi, "") || "png";
  const safeName = name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 48) || "reference";
  const unique = `solodrama_${randomUUID().replaceAll("-", "")}_${safeName}`;
  const form = new FormData();
  form.append("image", new Blob([data.slice().buffer as ArrayBuffer], { type: mimeType }), `${unique}.${extension}`);
  form.append("overwrite", "false");
  const response = await request(instance, "upload/image", { method: "POST", body: form });
  if (!response.ok) throw Object.assign(new Error(errorForStatus(response.status)), { status: response.status });
  const payload = await json(response);
  if (typeof payload.name !== "string" || !payload.name) throw Object.assign(new Error("ComfyUI 上传响应缺少 name"), { status: 502 });
  return typeof payload.subfolder === "string" && payload.subfolder ? `${payload.subfolder.replace(/^\/+|\/+$/g, "")}/${payload.name}` : payload.name;
}

export async function cancelQueuedPrompt(instance: RuntimeComfyInstance, promptId: string) {
  const queue = await optionalJson(instance, "queue");
  const pending = Array.isArray(queue.queue_pending) ? queue.queue_pending : [];
  if (!pending.some(item => Array.isArray(item) && item[1] === promptId)) return false;
  const response = await request(instance, "queue", { method: "POST", body: JSON.stringify({ delete: [promptId] }) });
  return response.ok;
}

function outputFiles(history: Record<string, unknown>, instance: RuntimeComfyInstance) {
  const outputs = history.outputs && typeof history.outputs === "object" && !Array.isArray(history.outputs) ? history.outputs as Record<string, unknown> : {};
  const files: { url: URL; mediaType: "image" | "video" | "audio"; filename: string; mimeType?: string; referenceType: string }[] = [];
  for (const output of Object.values(outputs)) {
    if (!output || typeof output !== "object" || Array.isArray(output)) continue;
    for (const [key, entries] of Object.entries(output as Record<string, unknown>)) {
      if (!Array.isArray(entries)) continue;
      for (const entry of entries) {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
        const value = entry as Record<string, unknown>;
        const filename = typeof value.filename === "string" ? value.filename : "";
        const direct = typeof value.url === "string" ? value.url : "";
        const label = `${key} ${filename} ${direct}`.trim();
        const fileSource = `${filename} ${direct}`.trim();
        const mediaType = /\.(?:mp4|webm|mov|mkv|avi|flv)(?:$|[?#])/i.test(fileSource) || /video/i.test(label) ? "video"
          : /\.(?:mp3|wav|flac|ogg|m4a|opus)(?:$|[?#])/i.test(`${filename} ${direct}`) || /audio/i.test(key) ? "audio"
          : /image|\.(?:png|jpe?g|webp|gif|avif|bmp)(?:$|[?#])/i.test(label) ? "image" : undefined;
        if (!mediaType) continue;
        const url = direct && /^https?:/i.test(direct) ? new URL(direct) : endpointUrl(instance, `view?${new URLSearchParams({
          filename, subfolder: typeof value.subfolder === "string" ? value.subfolder : "", type: typeof value.type === "string" ? value.type : "output",
        })}`);
        if (direct && /^https?:/i.test(direct)) {
          if (instance.allowPrivateNetwork) assertProviderUrl(url);
          else remoteAddress(url.href);
        }
        files.push({ url, mediaType, filename, referenceType: typeof value.type === "string" ? value.type : "" });
      }
    }
  }
  return files;
}

function historyFailure(status: Record<string, unknown>) {
  const messages = Array.isArray(status.messages) ? status.messages : [];
  for (const message of messages) {
    if (!Array.isArray(message) || message[0] !== "execution_error" || !message[1] || typeof message[1] !== "object" || Array.isArray(message[1])) continue;
    const detail = (message[1] as Record<string, unknown>).exception_message;
    if (typeof detail === "string" && detail.trim()) return detail.trim();
  }
  return "";
}

export async function waitForResult(instance: RuntimeComfyInstance, promptId: string, deadline: number, expected: "image" | "video" | "audio", signal?: AbortSignal) {
  const wsUrl = websocketUrl(instance);
  const ws = new WebSocket(wsUrl);
  let wake: (() => void) | undefined;
  let socketError: unknown;
  ws.onmessage = event => {
    try {
      const message = JSON.parse(String(event.data)) as Record<string, unknown>;
      if (["executed", "execution_error", "execution_interrupted"].includes(String(message.type ?? ""))) wake?.();
    } catch { /* 忽略非 JSON 扩展事件，最终以 history 为准。 */ }
  };
  ws.onerror = event => { socketError = event; wake?.(); };
  ws.onclose = () => wake?.();
  const queueExtensionMs = 30 * 60 * 1000;
  const maxQueueDeadline = Math.max(deadline, Date.now()) + 12 * 60 * 60 * 1000;
  let effectiveDeadline = deadline;
  try {
    while (true) {
      if (Date.now() > effectiveDeadline) {
        signal?.throwIfAborted();
        const queue = await optionalJson(instance, "queue").catch(() => undefined);
        if (queue && queueContainsPrompt(queue, promptId) && Date.now() < maxQueueDeadline) {
          // ACT: ComfyUI 排队可能超过普通生成时限；仅当队列仍包含当前任务时续期，避免无限等待。
          effectiveDeadline = Math.min(maxQueueDeadline, Date.now() + queueExtensionMs);
        } else {
          break;
        }
      }

      signal?.throwIfAborted();
      try {
        const response = await request(instance, `history/${encodeURIComponent(promptId)}`, { signal });
        if (response.ok) {
          const payload = await json(response);
          const raw = payload[promptId];
          const history = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : undefined;
          const status = history?.status && typeof history.status === "object" ? history.status as Record<string, unknown> : {};
          if (status.status_str === "error") { const detail = historyFailure(status); throw Object.assign(new Error(detail ? `ComfyUI 任务执行失败：${detail}` : "ComfyUI 任务执行失败"), { code: "MEDIA_TASK_FAILED" }); }
          if (status.completed === true) {
            const candidates = outputFiles(history!, instance).filter(file => file.mediaType === expected);
            const durable = candidates.filter(file => file.referenceType === "output");
            const files = (durable.length ? durable : candidates)
              .sort((left, right) => Number(right.filename.includes("-audio")) - Number(left.filename.includes("-audio")))
              .slice(0, 8);
            if (!files.length) throw Object.assign(new Error("ComfyUI 任务完成但没有返回可用媒体"), { code: "MEDIA_TASK_FAILED" });
            const assets: MediaAsset[] = [];
            for (const file of files) {
              const downloaded = await fetch(file.url, { headers: headers(instance), redirect: "error", signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(instance.connectionTimeoutMs)]) : AbortSignal.timeout(instance.connectionTimeoutMs) });
              if (!downloaded.ok) throw Object.assign(new Error(errorForStatus(downloaded.status)), { status: downloaded.status });
              assets.push({ mediaType: expected, type: "binary", data: new Uint8Array(await downloaded.arrayBuffer()), mimeType: downloaded.headers.get("content-type") || `${expected}/octet-stream`, name: file.filename });
            }
            return assets;
          }
        }
      } catch (error) {
        if (signal?.aborted || (error && typeof error === "object" && (error as { code?: string }).code === "MEDIA_TASK_FAILED")) throw error;
      }
      await Promise.race([
        new Promise<void>(resolve => setTimeout(resolve, 1500)),
        new Promise<void>(resolve => { wake = resolve; }),
      ]).finally(() => { wake = undefined; });
    }
    if (socketError) throw Object.assign(new Error("ComfyUI WebSocket 和 HTTP 查询均未完成任务"), { retryable: true });
    throw Object.assign(new Error("ComfyUI 任务等待超时；任务可能仍在执行"), { retryable: true });
  } finally {
    try { ws.close(); } catch { /* 已经断开。 */ }
  }
}

export async function queueLoad(instance: RuntimeComfyInstance) {
  try { return queueCounts(await optionalJson(instance, "queue")); }
  catch { return { running: 0, pending: 0 }; }
}
