import { randomUUID } from "node:crypto";
import type { ProviderTaskData } from "@solodrama/providers";
import { assertProviderUrl } from "@/utils/media/providerUrl";
import { runExclusiveLocalGpu } from "@/utils/gpuLease";
import { cancelQueuedPrompt, probeInstance, queueLoad, submitWorkflow, uploadMedia, waitForResult } from "./connector";
import { comfyHubStore, type RuntimeComfyInstance, type RuntimeComfyWorkflow } from "./store";
import { ensureComfyInstance } from "./launcher";

type Target = [string, string] | { nodeId: string; field: string };
type Mapping = Record<string, unknown> & {
  prompt?: Target | Target[];
  negativePrompt?: Target | Target[];
  images?: Target[];
  videos?: Target[];
  audios?: Target[];
  width?: Target;
  height?: Target;
  size?: Target;
  ratio?: Target;
  duration?: Target;
  steps?: Target;
  seed?: Target;
  prefix?: Target;
  ratioValues?: Record<string, string>;
  extra?: Record<string, Target | Target[]>;
};
type HubTaskData = { kind: "solodramaComfyHub"; promptId: string; instanceId: string; baseUrl: string; mediaType: "image" | "video" | "audio"; deadline?: number };
export type ComfyHubGenerationObservation = { imageSlotCount: number; imageCount: number; videoSlotCount?: number; videoCount?: number; audioSlotCount?: number; audioCount?: number; closedNodeIds: string[] };
type HubRequest = {
  model: string;
  prompt?: string;
  text?: string;
  images?: MediaInput[];
  videos?: MediaInput[];
  audios?: MediaInput[];
  firstFrame?: MediaInput;
  lastFrame?: MediaInput;
  ratio?: string;
  size?: string;
  resolution?: string;
  duration?: number;
  generateAudio?: boolean;
  other?: Record<string, unknown>;
};

const healthCache = new Map<string, { expires: number; nodes: Set<string>; models: Set<string>; online: boolean; queue: number; error?: string }>();

function usesLocalGpu(endpoint: string) {
  try {
    const host = new URL(endpoint).hostname.replace(/^\[|\]$/g, "").toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  } catch { return false; }
}

function targets(value: unknown): Target[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error("工作流映射目标必须是 [nodeId, fieldName] 或目标数组");
  if (value.length === 2 && typeof value[0] === "string" && typeof value[1] === "string") return [[value[0], value[1]]];
  return value.map(item => {
    if (!Array.isArray(item) || item.length !== 2 || typeof item[0] !== "string" || typeof item[1] !== "string") throw new Error("工作流映射目标必须是 [nodeId, fieldName]");
    return [item[0], item[1]] as Target;
  });
}
function applyTarget(workflow: Record<string, unknown>, target: Target, value: unknown) {
  const nodeId = Array.isArray(target) ? target[0] : target.nodeId;
  const field = Array.isArray(target) ? target[1] : target.field;
  const node = workflow[nodeId];
  if (!node || typeof node !== "object" || Array.isArray(node)) throw new Error(`工作流缺少节点 ${nodeId}`);
  const inputs = (node as Record<string, unknown>).inputs;
  if (!inputs || typeof inputs !== "object" || Array.isArray(inputs)) throw new Error(`工作流节点 ${nodeId} 缺少 inputs`);
  (inputs as Record<string, unknown>)[field] = value;
}
function applyTargets(workflow: Record<string, unknown>, targetValue: unknown, value: unknown) {
  for (const target of targets(targetValue)) applyTarget(workflow, target, value);
}
function targetNodeId(target: Target) {
  return Array.isArray(target) ? target[0] : target.nodeId;
}
function workflowModelFiles(workflow: RuntimeComfyWorkflow) {
  const models = new Set<string>();
  try {
    const parsed: unknown = JSON.parse(workflow.apiWorkflow);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];
    for (const rawNode of Object.values(parsed as Record<string, unknown>)) {
      if (!rawNode || typeof rawNode !== "object" || Array.isArray(rawNode)) continue;
      const node = rawNode as Record<string, unknown>;
      const classType = typeof node.class_type === "string" ? node.class_type : "";
      if (!/(?:Loader|Lora|Checkpoint|UNET|VAE|CLIP)/i.test(classType)) continue;
      if (!node.inputs || typeof node.inputs !== "object" || Array.isArray(node.inputs)) continue;
      for (const [field, value] of Object.entries(node.inputs as Record<string, unknown>)) {
        if (typeof value === "string" && /(?:name|ckpt|lora|unet|vae|clip|model)/i.test(field) && /\.(?:safetensors|gguf|ckpt|pt|pth|bin)$/i.test(value)) models.add(value);
      }
    }
  } catch { return []; }
  return [...models].sort();
}
function detachNodeReferences(workflow: Record<string, unknown>, nodeId: string) {
  for (const node of Object.values(workflow)) {
    if (!node || typeof node !== "object" || Array.isArray(node)) continue;
    const inputs = (node as Record<string, unknown>).inputs;
    if (!inputs || typeof inputs !== "object" || Array.isArray(inputs)) continue;
    for (const [field, value] of Object.entries(inputs)) {
      if (Array.isArray(value) && value[0] === nodeId) delete (inputs as Record<string, unknown>)[field];
    }
  }
}
function nodeIsReferenced(workflow: Record<string, unknown>, nodeId: string) {
  return Object.values(workflow).some(node => {
    if (!node || typeof node !== "object" || Array.isArray(node)) return false;
    const inputs = (node as Record<string, unknown>).inputs;
    return !!inputs && typeof inputs === "object" && !Array.isArray(inputs)
      && Object.values(inputs).some(value => Array.isArray(value) && value[0] === nodeId);
  });
}
function slotChainConsumers(workflow: Record<string, unknown>, chain: Set<string>) {
  const consumers: { nodeId: string; fields: string[] }[] = [];
  for (const [nodeId, rawNode] of Object.entries(workflow)) {
    if (chain.has(nodeId) || !rawNode || typeof rawNode !== "object" || Array.isArray(rawNode)) continue;
    const inputs = (rawNode as Record<string, unknown>).inputs;
    if (!inputs || typeof inputs !== "object" || Array.isArray(inputs)) continue;
    const fields = Object.entries(inputs as Record<string, unknown>)
      .filter(([, value]) => Array.isArray(value) && value.length === 2 && typeof value[0] === "string" && chain.has(value[0]))
      .map(([field]) => field);
    if (fields.length) consumers.push({ nodeId, fields });
  }
  return consumers;
}
function linkedInputs(workflow: Record<string, unknown>, nodeId: string) {
  const node = workflow[nodeId];
  if (!node || typeof node !== "object" || Array.isArray(node)) return [];
  const inputs = (node as Record<string, unknown>).inputs;
  if (!inputs || typeof inputs !== "object" || Array.isArray(inputs)) return [];
  return Object.entries(inputs as Record<string, unknown>)
    .filter(([, value]) => Array.isArray(value) && value.length === 2 && typeof value[0] === "string") as [string, [string, unknown]][];
}
function closeImageSlotChain(workflow: Record<string, unknown>, startNodeId: string) {
  const chain = new Set<string>([startNodeId]);
  let frontier = new Set<string>([startNodeId]);
  const terminalFields = new Map<string, string[]>();
  while (frontier.size) {
    const next = new Set<string>();
    for (const consumer of slotChainConsumers(workflow, frontier)) {
      const linked = linkedInputs(workflow, consumer.nodeId);
      const chainLinked = linked.filter(([, value]) => chain.has(value[0]));
      // ACT: 仅合并“只有一个链路输入且仍被下游引用”的预处理节点（如 ImageScale）；遇到主节点或多输入节点即停止，避免误删分支。
      if (linked.length > 0 && chainLinked.length === linked.length && nodeIsReferenced(workflow, consumer.nodeId)) {
        chain.add(consumer.nodeId);
        next.add(consumer.nodeId);
        continue;
      }
      terminalFields.set(consumer.nodeId, [...new Set([...(terminalFields.get(consumer.nodeId) ?? []), ...consumer.fields])]);
    }
    frontier = next;
  }
  for (const [nodeId, fields] of terminalFields) {
    const node = workflow[nodeId];
    if (!node || typeof node !== "object" || Array.isArray(node)) continue;
    const inputs = (node as Record<string, unknown>).inputs;
    if (!inputs || typeof inputs !== "object" || Array.isArray(inputs)) continue;
    for (const field of fields) delete (inputs as Record<string, unknown>)[field];
  }
  const closed: string[] = [];
  for (const nodeId of [...chain].reverse()) {
    if (nodeIsReferenced(workflow, nodeId)) continue;
    delete workflow[nodeId];
    closed.push(nodeId);
  }
  return closed;
}
function closeUnusedImageSlots(workflow: Record<string, unknown>, slots: Target[], usedCount: number) {
  const closed: string[] = [];
  for (const target of slots.slice(usedCount)) {
    const nodeId = targetNodeId(target);
    if (!workflow[nodeId]) continue;
    for (const closedNodeId of closeImageSlotChain(workflow, nodeId)) if (!closed.includes(closedNodeId)) closed.push(closedNodeId);
  }
  // ACT: 用户工作流可能保留未映射的旧图片节点；删除所有已经没有任何下游引用的 LoadImage。
  for (const [nodeId, node] of Object.entries(workflow)) {
    if (!node || typeof node !== "object" || Array.isArray(node)) continue;
    const classType = (node as Record<string, unknown>).class_type;
    if (typeof classType !== "string" || !/(?:LoadImage|ImageLoader|Load.*Image)/i.test(classType)) continue;
    if (nodeIsReferenced(workflow, nodeId) || closed.includes(nodeId)) continue;
    delete workflow[nodeId];
    closed.push(nodeId);
  }
  return closed;
}function closeUnusedAudioSlots(workflow: Record<string, unknown>, slots: Target[], usedCount: number) {
  const closed: string[] = [];
  for (const target of slots.slice(usedCount)) {
    const nodeId = targetNodeId(target);
    detachNodeReferences(workflow, nodeId);
    const node = workflow[nodeId];
    if (!node || typeof node !== "object" || Array.isArray(node) || nodeIsReferenced(workflow, nodeId)) continue;
    const classType = (node as Record<string, unknown>).class_type;
    if (typeof classType !== "string" || !/(?:LoadAudio|AudioLoader|Load.*Audio)/i.test(classType)) continue;
    delete workflow[nodeId];
    closed.push(nodeId);
  }
  return closed;
}
function mappingOf(workflow: RuntimeComfyWorkflow): Mapping {
  try {
    const value: unknown = JSON.parse(workflow.mapping || "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
    return value as Mapping;
  } catch { throw new Error("工作流参数映射不是有效 JSON 对象"); }
}
async function mediaBytes(input: MediaInput, signal: AbortSignal) {
  if (input.type === "binary") return { data: input.data, mimeType: input.mimeType, name: input.name || "reference" };
  if (input.type === "base64") return { data: Uint8Array.from(Buffer.from(input.data.replace(/^data:[^;]+;base64,/, ""), "base64")), mimeType: input.mimeType, name: input.name || "reference" };
  assertProviderUrl(input.url);
  const response = await fetch(input.url, { redirect: "error", signal });
  if (!response.ok) throw Object.assign(new Error(`读取参考素材失败（HTTP ${response.status}）`), { status: response.status });
  return { data: new Uint8Array(await response.arrayBuffer()), mimeType: response.headers.get("content-type") || input.mimeType || "application/octet-stream", name: input.name || "reference" };
}
async function prepareImages(workflow: Record<string, unknown>, mapping: Mapping, inputs: MediaInput[] | undefined, instance: RuntimeComfyInstance, signal: AbortSignal) {
  const slots = targets(mapping.images);
  const images = inputs ?? [];
  if (images.length && !slots.length) throw new Error("当前工作流没有配置参考图输入映射");
  if (images.length > slots.length) throw new Error(`工作流最多支持 ${slots.length} 张参考图，本次收到 ${images.length} 张`);
  for (let index = 0; index < images.length; index++) {
    signal.throwIfAborted();
    const media = await mediaBytes(images[index]!, signal);
    applyTarget(workflow, slots[index]!, await uploadMedia(instance, media.data, media.mimeType, media.name));
  }
  return { imageSlotCount: slots.length, imageCount: images.length, closedNodeIds: closeUnusedImageSlots(workflow, slots, images.length) };
}
async function prepareAudios(workflow: Record<string, unknown>, mapping: Mapping, inputs: MediaInput[] | undefined, instance: RuntimeComfyInstance, signal: AbortSignal) {
  const slots = targets(mapping.audios);
  const audios = inputs ?? [];
  if (audios.length && !slots.length) throw new Error("当前工作流没有配置参考音频输入映射");
  if (audios.length > slots.length) throw new Error(`工作流最多支持 ${slots.length} 路参考音频，本次收到 ${audios.length} 路`);
  for (let index = 0; index < audios.length; index++) {
    signal.throwIfAborted();
    const media = await mediaBytes(audios[index]!, signal);
    applyTarget(workflow, slots[index]!, await uploadMedia(instance, media.data, media.mimeType, media.name));
  }
  return { audioSlotCount: slots.length, audioCount: audios.length, closedNodeIds: closeUnusedAudioSlots(workflow, slots, audios.length) };
}
async function prepareVideos(workflow: Record<string, unknown>, mapping: Mapping, inputs: MediaInput[] | undefined, instance: RuntimeComfyInstance, signal: AbortSignal) {
  const slots = targets(mapping.videos);
  const videos = inputs ?? [];
  if (videos.length && !slots.length) throw new Error("当前工作流没有配置参考视频输入映射");
  if (videos.length > slots.length) throw new Error(`工作流最多支持 ${slots.length} 条参考视频，本次收到 ${videos.length} 条`);
  for (let index = 0; index < videos.length; index++) {
    signal.throwIfAborted();
    const media = await mediaBytes(videos[index]!, signal);
    applyTarget(workflow, slots[index]!, await uploadMedia(instance, media.data, media.mimeType, media.name));
  }
  return { videoSlotCount: slots.length, videoCount: videos.length };
}
async function evaluateInstance(instance: RuntimeComfyInstance, requiredNodes: string[], signal?: AbortSignal) {
  const cached = healthCache.get(instance.id);
  if (cached && cached.expires > Date.now()) {
    if (!cached.nodes.size) return cached.error ? cached : { ...cached, error: "ComfyUI 节点清单为空或尚未加载完成" };
    const missingNodes = requiredNodes.filter(node => !cached.nodes.has(node));
    return missingNodes.length ? { ...cached, error: `当前实例缺少以下节点：${missingNodes.join("、")}` } : cached;
  }
  try {
    const readiness = await ensureComfyInstance(instance, signal);
    const probe = readiness.probe;
    if (probe.health.status === "offline" || !probe.nodeNames.length) {
      const value = { expires: Date.now() + 5000, nodes: new Set<string>(), models: new Set<string>(), online: false, queue: 0, error: probe.health.error || readiness.launch?.message || "ComfyUI 节点清单为空或尚未加载完成" };
      healthCache.set(instance.id, value);
      return value;
    }
    const queue = await queueLoad(instance);
    const nodes = new Set(probe.nodeNames);
    const models = new Set(probe.modelNames);
    const missing = requiredNodes.filter(node => !nodes.has(node));
    const value = {
      expires: Date.now() + 15000,
      nodes,
      models,
      online: true,
      queue: queue.running + queue.pending,
      ...(missing.length ? { error: `当前实例缺少以下节点：${missing.join("、")}` } : {}),
    };
    healthCache.set(instance.id, value);
    return value;
  } catch (error) {
    const message = error instanceof Error ? error.message : "实例连接失败";
    const value = { expires: Date.now() + 5000, nodes: new Set<string>(), models: new Set<string>(), online: false, queue: 0, error: message };
    healthCache.set(instance.id, value);
    return value;
  }
}
async function selectInstance(request: HubRequest, workflow: RuntimeComfyWorkflow, signal?: AbortSignal) {
  const instances = (await comfyHubStore.listRuntimeInstances()).filter(item => item.enabled);
  const requestedId = typeof request.other?.instanceId === "string" ? request.other.instanceId : "";
  const candidates = requestedId ? instances.filter(item => item.id === requestedId) : instances;
  if (!candidates.length) throw new Error(requestedId ? "指定实例不存在或已禁用" : "没有可用的 ComfyUI 实例");
  const evaluated = [] as { instance: RuntimeComfyInstance; queue: number }[];
  const failures: { name: string; error: string }[] = [];
  const requiredModels = [...new Set([...workflow.requiredModels, ...workflowModelFiles(workflow)])];
  for (const instance of candidates) {
    const value = await evaluateInstance(instance, workflow.requiredNodes, signal);
    const missingModels = requiredModels.filter(model => !value.models.has(model));
    if (value?.online && !value.error && missingModels.length === 0) evaluated.push({ instance, queue: value.queue });
    else if (value?.online && !value.error) failures.push({ name: instance.name, error: `当前实例缺少工作流要求的模型：${missingModels.join("、")}` });
    else failures.push({ name: instance.name, error: value?.error || "实例离线" });
  }
  if (!evaluated.length) {
    const failure = failures.sort((left, right) => Number(right.error.includes("启动")) - Number(left.error.includes("启动")))[0];
    throw new Error(failure ? `ComfyUI 实例“${failure.name}”不可用：${failure.error}` : `当前实例缺少以下节点，无法运行该工作流：${workflow.requiredNodes.join("、") || "实例离线"}`);
  }
  evaluated.sort((left, right) => right.instance.priority - left.instance.priority || left.queue - right.queue || left.instance.name.localeCompare(right.instance.name));
  return evaluated[0]!.instance;
}
function buildWorkflow(workflow: RuntimeComfyWorkflow, request: HubRequest, instance: RuntimeComfyInstance, signal: AbortSignal) {
  let parsed: Record<string, unknown>;
  try {
    const value: unknown = JSON.parse(workflow.apiWorkflow);
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
    parsed = JSON.parse(JSON.stringify(value)) as Record<string, unknown>;
  } catch { throw new Error("工作流 API JSON 无效"); }
  const mapping = mappingOf(workflow);
  const prompt = request.prompt ?? request.text ?? "";
  if (!prompt.trim()) throw new Error("请输入提示词");
  applyTargets(parsed, mapping.prompt, prompt);
  if (typeof request.other?.negativePrompt === "string") applyTargets(parsed, mapping.negativePrompt, request.other.negativePrompt);
  if (request.ratio) applyTargets(parsed, mapping.ratio, mapping.ratioValues?.[request.ratio] ?? request.ratio);
  if (request.duration !== undefined) applyTargets(parsed, mapping.duration, request.duration);
  const seed = Number(request.other?.seed);
  applyTargets(parsed, mapping.seed, Number.isFinite(seed) ? seed : Math.floor(Math.random() * 2_147_483_647));
  const steps = Number(request.other?.steps);
  if (Number.isFinite(steps) && steps > 0) applyTargets(parsed, mapping.steps, Math.round(steps));
  applyTargets(parsed, mapping.prefix, `solodrama_${Date.now().toString(36)}`);
  if (request.size && mapping.size) {
    const megapixels = /^(\d+(?:\.\d+)?)MP$/i.exec(request.size);
    const dimensions = /^(\d+)x(\d+)$/i.exec(request.size);
    const numeric = megapixels ? Number(megapixels[1]) : dimensions ? Number(dimensions[1]) * Number(dimensions[2]) / 1_000_000 : Number(request.size);
    applyTargets(parsed, mapping.size, Number.isFinite(numeric) ? numeric : request.size);
  }
  if (request.size && mapping.width && mapping.height) {
    const match = /^(\d+)x(\d+)$/i.exec(request.size);
    if (match) { applyTarget(parsed, targets(mapping.width)[0]!, Number(match[1])); applyTarget(parsed, targets(mapping.height)[0]!, Number(match[2])); }
  }
  if (!request.size && request.resolution) {
    const dimensions = resolutionDimensions(request.resolution, request.ratio);
    if (dimensions && mapping.width && mapping.height) {
      applyTarget(parsed, targets(mapping.width)[0]!, dimensions.width);
      applyTarget(parsed, targets(mapping.height)[0]!, dimensions.height);
    } else if (dimensions && mapping.size) {
      applyTarget(parsed, targets(mapping.size)[0]!, Math.round(dimensions.width * dimensions.height / 10000) / 100);
    }
  }
  if (mapping.extra && typeof mapping.extra === "object") for (const [field, target] of Object.entries(mapping.extra)) if (Object.hasOwn(request.other || {}, field)) applyTargets(parsed, target, request.other![field]);
  return { workflow: parsed, mapping, images: request.images?.length ? request.images : request.firstFrame ? [request.firstFrame, ...(request.lastFrame ? [request.lastFrame] : [])] : [], videos: request.videos ?? [], audios: request.audios ?? [] };
}

function resolutionDimensions(resolution: string, ratio?: string) {
  const match = /^(\d+):(\d+)$/.exec(ratio ?? "");
  const widthRatio = match ? Number(match[1]) : 9;
  const heightRatio = match ? Number(match[2]) : 16;
  if (!widthRatio || !heightRatio) return undefined;
  const megapixels = /^(\d+(?:\.\d+)?)MP$/i.exec(resolution);
  if (megapixels) {
    const targetPixels = Number(megapixels[1]) * 1_000_000;
    if (!Number.isFinite(targetPixels) || targetPixels <= 0) return undefined;
    const scale = Math.sqrt(targetPixels / (widthRatio * heightRatio));
    const align = (value: number) => Math.max(64, Math.round(value / 64) * 64);
    const width = align(widthRatio * scale);
    const height = align(heightRatio * scale);
    return { width, height };
  }
  const requestedShortSide = Math.round(Number.parseFloat(resolution));
  if (!Number.isFinite(requestedShortSide) || requestedShortSide < 64) return undefined;
  // ACT: H3 视频节点要求宽高按 64 对齐；以短边档位为基准，长边按比例取最近的 64 倍数。
  const shortSide = Math.max(64, Math.round(requestedShortSide / 64) * 64);
  const longSide = Math.max(64, Math.round(shortSide * Math.max(widthRatio, heightRatio) / Math.min(widthRatio, heightRatio) / 64) * 64);
  return widthRatio >= heightRatio ? { width: longSide, height: shortSide } : { width: shortSide, height: longSide };
}

function markNotSubmitted(error: unknown) {
  if (!error || typeof error !== "object") return error;
  try {
    Object.assign(error, { notSubmitted: true });
    return error;
  } catch {
    // 有些运行时错误对象不可扩展；包装后保留原始 cause 和消息，避免掩盖真正的预提交错误。
    const wrapped = new Error(error instanceof Error ? error.message : String(error), { cause: error }) as Error & { notSubmitted?: boolean };
    wrapped.notSubmitted = true;
    return wrapped;
  }
}

export function createComfyHubProviderTools(saveTaskData?: (data: ProviderTaskData) => Promise<void>, observe?: (observation: ComfyHubGenerationObservation) => void) {
  return {
    async generate(mediaType: "image" | "video" | "audio", input: Record<string, unknown>, signal?: AbortSignal) {
      const request = input as HubRequest;
      const activeSignal = signal ?? new AbortController().signal;
      let selected: RuntimeComfyInstance;
      let workflow: RuntimeComfyWorkflow;
      let prepared: ReturnType<typeof buildWorkflow>;
      try {
        workflow = await comfyHubStore.getWorkflow(request.model, typeof request.other?.workflowVersion === "number" ? request.other.workflowVersion : undefined);
        selected = await selectInstance(request, workflow, activeSignal);
        prepared = buildWorkflow(workflow, request, selected, activeSignal);
        const imagePlan = await prepareImages(prepared.workflow, prepared.mapping, prepared.images, selected, activeSignal);
        const videoPlan = await prepareVideos(prepared.workflow, prepared.mapping, prepared.videos, selected, activeSignal);
        const audioPlan = await prepareAudios(prepared.workflow, prepared.mapping, prepared.audios, selected, activeSignal);
        observe?.({ ...imagePlan, ...videoPlan, ...audioPlan, closedNodeIds: [...new Set([...imagePlan.closedNodeIds, ...audioPlan.closedNodeIds])] });
      } catch (error) {
        console.error("ComfyHub 预提交阶段异常", error);
        throw markNotSubmitted(error);
      }
      let promptId = "";
      const taskData: HubTaskData = { kind: "solodramaComfyHub", promptId: "", instanceId: selected.id, baseUrl: selected.endpoint, mediaType };
      try {
        const execute = async () => {
          promptId = await submitWorkflow(selected, workflow, prepared.workflow);
          taskData.promptId = promptId;
          await saveTaskData?.(taskData);
          return waitForResult(selected, promptId, mediaType, activeSignal);
        };
        return usesLocalGpu(selected.endpoint) ? await runExclusiveLocalGpu(execute) : await execute();
      } catch (error) {
        console.error("ComfyHub 提交或等待阶段异常", error);
        if (activeSignal.aborted && promptId) await cancelQueuedPrompt(selected, promptId).catch(() => {});
        throw error;
      }
    },
    async resume(data: ProviderTaskData, signal?: AbortSignal) {
      if (data.kind !== "solodramaComfyHub" || typeof data.promptId !== "string" || typeof data.instanceId !== "string"
        || !["image", "video", "audio"].includes(String(data.mediaType))) throw new Error("云端 ComfyUI 任务恢复数据无效");
      const task = data as HubTaskData;
      const instance = await comfyHubStore.getRuntimeInstance(task.instanceId);
      if (!instance) throw new Error("原 ComfyUI 实例已被删除，无法恢复任务");
      return waitForResult(instance, task.promptId, task.mediaType, signal);
    },
    async capability(workflowId: string, instanceId?: string) {
      const workflow = await comfyHubStore.getWorkflow(workflowId);
      const instances = (await comfyHubStore.listRuntimeInstances()).filter(item => item.enabled && (!instanceId || item.id === instanceId));
      const results = [];
      for (const instance of instances) {
        const value = await evaluateInstance(instance, workflow.requiredNodes);
        results.push({ instanceId: instance.id, compatible: !!value?.online, queue: value?.queue });
      }
      return results;
    },
  };
}

export function newHubTaskId() { return randomUUID(); }
