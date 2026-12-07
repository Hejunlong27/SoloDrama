import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm } from "@solodrama/file";
import { isAbsolute, relative, resolve } from "node:path";
import { tmpdir } from "node:os";
import { probeInstance, queueLoad, verifyWorkflow } from "./connector";
import { ensureComfyInstance } from "./launcher";
import { comfyHubStore } from "./store";
import { createComfyHubProviderTools, type ComfyHubGenerationObservation } from "./runtime";
import { remoteAddress } from "@/utils/workspace/download";

export { comfyHubStore } from "./store";
export { createComfyHubProviderTools } from "./runtime";
export { getCloudLifecycleAdapter, listCloudLifecycleAdapters, registerCloudLifecycleAdapter } from "./lifecycle";
export { ensureComfyInstance } from "./launcher";
export type { CloudLifecycleAdapter, CloudLifecycleAction } from "./lifecycle";
export type { PublicComfyInstance, PublicComfyWorkflow } from "./store";

const execFileAsync = promisify(execFile);
const maxWorkflowBytes = 5 * 1024 * 1024;
const maxDebugPreviewBytes = 16 * 1024 * 1024;

export type WorkflowDebugInput = {
  workflowId: string;
  instanceId?: string;
  prompt: string;
  negativePrompt?: string;
  seed?: number;
  size?: string;
  ratio?: string;
  duration?: number;
  timeoutMinutes?: number;
  images?: { data: string; mimeType: string; name?: string }[];
};

export async function testInstance(id: string) {
  const instance = await comfyHubStore.getRuntimeInstance(id);
  if (!instance) throw Object.assign(new Error("实例不存在"), { status: 404 });
  const result = await ensureComfyInstance(instance);
  return { ...result.probe, ...(result.launch ? { launch: result.launch } : {}) };
}

export async function connectLocalInstance(endpointValue?: string) {
  const endpoint = (endpointValue?.trim() || "http://127.0.0.1:8188").replace(/\/+$/, "");
  let url: URL;
  try { url = new URL(endpoint); }
  catch { throw Object.assign(new Error("本地 ComfyUI 地址无效"), { status: 400 }); }
  if (!["http:", "https:"].includes(url.protocol) || !["127.0.0.1", "localhost", "::1", "[::1]"].includes(url.hostname)) {
    throw Object.assign(new Error("本地 ComfyUI 只允许回环地址"), { status: 400 });
  }
  const state = await comfyHubStore.listInstances();
  const existing = state.items.find(item => item.endpoint.replace(/\/+$/, "") === endpoint);
  const instance = await comfyHubStore.saveInstance({
    ...(existing ? { id: existing.id } : {}),
    name: existing?.name || "本地 ComfyUI",
    platformLabel: "本地",
    endpoint,
    authMode: "none",
    allowPrivateNetwork: true,
    connectionTimeoutMs: existing?.connectionTimeoutMs ?? 15000,
    priority: existing?.priority ?? 200,
    enabled: true,
    favorite: true,
    group: existing?.group || "本地算力",
    tags: [...new Set([...(existing?.tags ?? []), "本地", "ComfyUI"])],
    note: existing?.note || "SoloDrama 本地 ComfyUI 标准入口。",
    autoStart: existing?.autoStart ?? false,
    startMode: existing?.startMode ?? "none",
    startMethod: existing?.startMethod ?? "POST",
    startTimeoutSeconds: existing?.startTimeoutSeconds ?? 120,
    expectedRevision: state.revision,
  });
  const probe = await testInstance(instance.id);
  return { instance, probe };
}

export async function verifyInstanceWorkflow(workflowId: string, instanceId: string) {
  const workflow = await comfyHubStore.getWorkflow(workflowId);
  const instance = await comfyHubStore.getRuntimeInstance(instanceId);
  if (!instance) throw Object.assign(new Error("实例不存在"), { status: 404 });
  await ensureComfyInstance(instance);
  return verifyWorkflow(instance, workflow);
}

export async function debugWorkflow(input: WorkflowDebugInput) {
  const workflow = await comfyHubStore.getWorkflow(input.workflowId);
  const instance = input.instanceId ? await comfyHubStore.getRuntimeInstance(input.instanceId) : undefined;
  if (input.instanceId && !instance) throw Object.assign(new Error("实例不存在"), { status: 404 });
  if (!input.prompt.trim()) throw Object.assign(new Error("请输入调试提示词"), { status: 400 });
  const startedAt = Date.now();
  let submitted: { promptId?: string; instanceId?: string; baseUrl?: string } = {};
  let imagePlan: ComfyHubGenerationObservation | undefined;
  const assets = await createComfyHubProviderTools(async data => {
    if (data.kind === "solodramaComfyHub" && typeof data.promptId === "string" && typeof data.instanceId === "string" && typeof data.baseUrl === "string") submitted = { promptId: data.promptId, instanceId: data.instanceId, baseUrl: data.baseUrl };
  }, observation => { imagePlan = observation; }).generate(workflow.type, {
    model: workflow.id,
    prompt: input.prompt,
    ...(input.size ? { size: input.size } : {}),
    ...(input.ratio ? { ratio: input.ratio } : {}),
    ...(input.duration !== undefined ? { duration: input.duration } : {}),
    ...(input.images?.length ? { images: input.images.map(image => ({ type: "base64" as const, ...image })) } : {}),
    other: {
      ...(input.instanceId ? { instanceId: input.instanceId } : {}),
      timeoutMinutes: input.timeoutMinutes ?? 10,
      ...(input.negativePrompt ? { negativePrompt: input.negativePrompt } : {}),
      ...(input.seed !== undefined ? { seed: input.seed } : {}),
    },
  }, AbortSignal.timeout((input.timeoutMinutes ?? 10) * 60000));
  let previewBytes = 0;
  const debugAssets = assets.map(asset => {
    const raw = asset.type === "binary" ? asset.data
      : asset.type === "base64" ? Buffer.from(asset.data.replace(/^data:[^;]+;base64,/, ""), "base64") : undefined;
    const bytes = raw?.byteLength;
    const canPreview = !!raw && previewBytes + raw.byteLength <= maxDebugPreviewBytes;
    if (canPreview) previewBytes += raw.byteLength;
    return {
      name: asset.name || "output",
      mediaType: asset.mediaType,
      mimeType: asset.mimeType,
      ...(bytes !== undefined ? { bytes } : {}),
      ...(raw ? { sha256: createHash("sha256").update(raw).digest("hex") } : {}),
      ...(canPreview ? { dataUrl: `data:${asset.mimeType};base64,${raw.toString("base64")}` } : {}),
      ...(!canPreview ? { previewOmitted: "输出文件超过调试预览上限，请在实际任务中通过素材系统查看" } : {}),
    };
  });
  return {
    workflowId: workflow.id,
    workflowName: workflow.name,
    workflowVersion: workflow.version,
    mediaType: workflow.type,
    instanceId: submitted.instanceId || input.instanceId || "自动选择",
    baseUrl: submitted.baseUrl || instance?.endpoint || "",
    promptId: submitted.promptId || "",
    elapsedMs: Date.now() - startedAt,
    ...(imagePlan ?? {}),
    assets: debugAssets,
  };
}

export async function instanceCapabilities(id: string) {
  const instance = await comfyHubStore.getRuntimeInstance(id);
  if (!instance) throw Object.assign(new Error("实例不存在"), { status: 404 });
  const probe = await probeInstance(instance);
  await comfyHubStore.updateHealth(id, probe.health);
  return {
    id,
    health: probe.health,
    nodeCount: probe.nodeNames.length,
    nodes: probe.nodeNames,
    features: probe.features,
    queue: await queueLoad(instance),
  };
}

async function fetchText(url: string, sourceType: "http" | "s3") {
  const normalized = remoteAddress(url, sourceType === "s3");
  const bytes = await (await import("@/utils/workspace/download")).downloadPublicFile(normalized.href, {
    signal: AbortSignal.timeout(30000), maxBytes: maxWorkflowBytes, label: "ComfyUI 工作流", httpsOnly: sourceType === "s3",
  });
  return bytes.toString("utf8");
}

async function readGitWorkflow(input: { url: string; filePath: string; branch?: string }) {
  const url = remoteAddress(input.url, true);
  if (!input.filePath.trim() || isAbsolute(input.filePath) || input.filePath.split(/[\\/]/).includes("..")) throw Object.assign(new Error("Git 工作流文件路径必须是仓库内的相对路径"), { status: 400 });
  const directory = await mkdtemp(resolve(tmpdir(), "solodrama-comfy-workflow-"));
  try {
    const args = ["clone", "--depth", "1", "--single-branch"];
    if (input.branch?.trim()) args.push("--branch", input.branch.trim());
    args.push("--", url.href, directory);
    await execFileAsync("git", args, { windowsHide: true, timeout: 60000, maxBuffer: 2 * 1024 * 1024 });
    const target = resolve(directory, input.filePath);
    const offset = relative(directory, target);
    if (!offset || offset === ".." || offset.startsWith("..\\") || offset.startsWith("../") || isAbsolute(offset)) throw Object.assign(new Error("Git 工作流路径越界"), { status: 403 });
    const info = await import("@solodrama/file").then(module => module.stat(target));
    if (!info.isFile() || info.size > maxWorkflowBytes) throw Object.assign(new Error("Git 工作流文件无效或超过 5 MB"), { status: 400 });
    return await readFile(target, "utf8");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

export async function readWorkflowSource(input: {
  sourceType: "local" | "http" | "git" | "s3" | "market";
  content?: string;
  url?: string;
  filePath?: string;
  branch?: string;
}) {
  if (input.sourceType === "local") {
    if (!input.content?.trim()) throw Object.assign(new Error("请粘贴或选择本地工作流 JSON"), { status: 400 });
    return input.content;
  }
  if ((input.sourceType === "http" || input.sourceType === "s3") && input.url?.trim()) return fetchText(input.url.trim(), input.sourceType);
  if (input.sourceType === "git" && input.url?.trim() && input.filePath?.trim()) return readGitWorkflow({ url: input.url.trim(), filePath: input.filePath.trim(), branch: input.branch });
  if (input.sourceType === "market") throw Object.assign(new Error("当前实例或平台未提供经过确认的工作流市场扩展接口"), { status: 501 });
  throw Object.assign(new Error("工作流来源参数不完整"), { status: 400 });
}

export async function importWorkflow(input: Record<string, unknown>) {
  const sourceType = input.sourceType;
  if (!["local", "http", "git", "s3", "market"].includes(String(sourceType))) throw Object.assign(new Error("工作流来源无效"), { status: 400 });
  const content = await readWorkflowSource({
    sourceType: sourceType as "local" | "http" | "git" | "s3" | "market",
    content: typeof input.content === "string" ? input.content : undefined,
    url: typeof input.url === "string" ? input.url : undefined,
    filePath: typeof input.filePath === "string" ? input.filePath : undefined,
    branch: typeof input.branch === "string" ? input.branch : undefined,
  });
  return comfyHubStore.saveWorkflow({
    name: input.name, description: input.description, category: input.category, type: input.type,
    workflow: content, mapping: input.mapping, requiredModels: input.requiredModels,
    sourceType, sourceRef: typeof input.url === "string" ? input.url : input.sourceType === "local" ? "本地导入" : undefined,
    sourceConfig: typeof input.url === "string" ? { url: input.url, ...(typeof input.filePath === "string" ? { filePath: input.filePath } : {}), ...(typeof input.branch === "string" ? { branch: input.branch } : {}) } : undefined,
    expectedRevision: input.expectedRevision,
  });
}

export async function syncWorkflowSource(input: { id: string; sourceType: "http" | "s3" | "git" | "market"; url: string; filePath?: string; branch?: string; expectedRevision: number }) {
  const existing = await comfyHubStore.getWorkflow(input.id);
  const content = await readWorkflowSource({ ...input });
  return comfyHubStore.saveWorkflow({
    id: existing.id, name: existing.name, description: existing.description, category: existing.category, type: existing.type,
    workflow: content, mapping: existing.mapping, requiredModels: existing.requiredModels,
    sourceType: input.sourceType, sourceRef: input.url, sourceConfig: { url: input.url, ...(input.filePath ? { filePath: input.filePath } : {}), ...(input.branch ? { branch: input.branch } : {}) }, expectedRevision: input.expectedRevision,
  });
}
