import { inject, nextTick, type Ref } from "vue";
import { useNode, useVueFlow } from "@vue-flow/core";
import { useNodeToolsContext, type NodeMediaModel, type NodeMediaValue } from "@solodrama/nodes-scaffold/runtime";

export type MediaUpscaleMode = "rtx" | "seedvr" | "topaz";
export type MediaUpscaleRequest = {
  mode: MediaUpscaleMode;
  resolution: string | number;
  label?: string;
  aspectRatio?: number;
  sourceWidth?: number;
  sourceHeight?: number;
  interpolation?: boolean;
  interpolationFps?: number;
  fps?: number;
};
export type UpscaleRequestOptions = {
  aspectRatio?: number;
  sourceWidth?: number;
  sourceHeight?: number;
  interpolation?: boolean;
  interpolationFps?: number;
  fps?: number;
};
export type UpscaleResolutionOption = { value: string; label: string };
export type UpscaleModeOption = { value: MediaUpscaleMode; label: string; description: string; resolutions: UpscaleResolutionOption[] };
export type WorkflowDefinition = { id: string; label: string; description: string; namePattern: RegExp; resolutions: UpscaleResolutionOption[] };
type WorkflowDefinitions = Record<"image" | "video", Partial<Record<MediaUpscaleMode, WorkflowDefinition>>>;

const workflowDefinitions: WorkflowDefinitions = {
  image: {
    rtx: {
      id: "9f5c2f10-3d4b-4f8a-b7c1-2e6a8d0f4a31",
      label: "RTX 图像高清放大",
      description: "NVIDIA RTX 超分，保留原构图和色彩。",
      namePattern: /rtx.*图像.*放大/i,
      resolutions: [{ value: "1080", label: "1080P" }, { value: "1440", label: "1440P" }, { value: "2160", label: "2160P" }, { value: "3840", label: "3840P" }],
    },
    seedvr: {
      id: "3c5f8f42-9d37-4f2c-8b1a-7e6d5c4b3a21",
      label: "SeedVR2 图像高清放大",
      description: "SeedVR2 3B FP8 图像超分，适合角色、场景和道具参考图。",
      namePattern: /seedvr/i,
      resolutions: [{ value: "1080", label: "1080P" }, { value: "1440", label: "1440P" }, { value: "2160", label: "2160P" }, { value: "3840", label: "3840P" }],
    },
  },
  video: {
    rtx: {
      id: "e5c7a1b3-9f4d-4c28-8a61-3b2e7d0f5c94",
      label: "RTX VSR 视频高清放大",
      description: "NVIDIA RTX VSR 流式超分，保留原音轨。",
      namePattern: /rtx.*视频.*放大/i,
      resolutions: [{ value: "1080", label: "1080P" }, { value: "1440", label: "1440P" }, { value: "2160", label: "2160P" }],
    },
    seedvr: {
      id: "b6f1a7d2-8c4e-4a19-9e3b-7d5c0a2f6b84",
      label: "SeedVR2 视频高清放大",
      description: "SeedVR2 3B FP8 视频超分，适合短剧片段和成片。",
      namePattern: /seedvr.*视频.*放大/i,
      resolutions: [{ value: "1080", label: "1080P" }, { value: "1440", label: "1440P" }, { value: "2160", label: "2160P" }],
    },
    topaz: {
      id: "d8a4e2c6-1f7b-4c39-8a52-6e0d3b9f7c15",
      label: "Topaz 视频高清放大",
      description: "使用社区 TopazVideoAI 节点和已授权 Topaz Video，支持目标分辨率与可选补帧。",
      namePattern: /topaz/i,
      resolutions: [{ value: "1080", label: "1080P" }, { value: "1440", label: "1440P" }, { value: "2160", label: "2160P" }],
    },
  },
};

export function getUpscaleModeOptions(mediaType: "image" | "video"): UpscaleModeOption[] {
  return Object.entries(workflowDefinitions[mediaType]).map(([value, definition]) => ({
    value: value as MediaUpscaleMode,
    label: definition!.label,
    description: definition!.description,
    resolutions: definition!.resolutions,
  }));
}

export function getUpscaleResolutionOptions(mediaType: "image" | "video", mode: MediaUpscaleMode) {
  return getUpscaleWorkflowDefinition(mediaType, mode).resolutions;
}

export function getUpscaleWorkflowDefinition(mediaType: "image" | "video", mode: MediaUpscaleMode) {
  const definition = workflowDefinitions[mediaType][mode];
  if (!definition) throw new Error(`当前${mediaType === "video" ? "视频" : "图片"}节点不支持 ${mode} 放大模式`);
  return definition;
}

export function findUpscaleWorkflowModel(models: NodeMediaModel[], mediaType: "image" | "video", definition: WorkflowDefinition) {
  const candidates = models.filter(model => model.providerId === "solodramaComfyHub" && model.type === mediaType);
  return candidates.find(model => model.modelId === definition.id)
    ?? candidates.find(model => definition.namePattern.test(model.label));
}

function targetRatio(aspectRatio: number | undefined) {
  const ratio = Number(aspectRatio);
  if (!Number.isFinite(ratio) || ratio <= 0) return "9:16";
  const common = [
    { ratio: 16 / 9, label: "16:9" }, { ratio: 9 / 16, label: "9:16" }, { ratio: 1, label: "1:1" },
    { ratio: 4 / 3, label: "4:3" }, { ratio: 3 / 4, label: "3:4" }, { ratio: 21 / 9, label: "21:9" },
  ];
  return common.toSorted((left, right) => Math.abs(Math.log(left.ratio / ratio)) - Math.abs(Math.log(right.ratio / ratio)))[0]!.label;
}

function targetDimensions(resolution: number, aspectRatio: number | undefined) {
  const ratio = Number(aspectRatio);
  const safeRatio = Number.isFinite(ratio) && ratio > 0 ? ratio : 9 / 16;
  const align = (value: number) => Math.max(8, Math.round(value / 8) * 8);
  return safeRatio >= 1
    ? { width: align(resolution * safeRatio), height: align(resolution) }
    : { width: align(resolution), height: align(resolution / safeRatio) };
}

function topazUpscaleFactor(resolution: number, sourceWidth: number | undefined, sourceHeight: number | undefined) {
  const width = Number(sourceWidth);
  const height = Number(sourceHeight);
  const sourceShortSide = Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0 ? Math.min(width, height) : resolution / 2;
  // ACT: Topaz 节点接受 1.0-4.0 的缩放倍数；最终仍由 ImageScale 精确校正到目标分辨率。
  return Math.min(4, Math.max(1, Math.round(resolution / sourceShortSide * 2) / 2));
}

export function getUpscaleRequestConfig(mediaType: "image" | "video", mode: MediaUpscaleMode, resolution: string | number, options: UpscaleRequestOptions = {}) {
  const numericResolution = Number(resolution);
  if (mediaType === "image") {
    return { resolution: numericResolution, ...(mode === "seedvr" ? { maxResolution: Math.max(6000, numericResolution * 2) } : {}) };
  }
  if (mode === "rtx") {
    const target = targetDimensions(numericResolution, options.aspectRatio);
    const sourceWidth = Number(options.sourceWidth);
    const sourceHeight = Number(options.sourceHeight);
    if (!Number.isFinite(sourceWidth) || sourceWidth <= 0 || !Number.isFinite(sourceHeight) || sourceHeight <= 0) {
      throw new Error("无法读取源视频分辨率，请等待视频预览加载完成后再开始 RTX 放大");
    }
    // ACT: NVIDIA VFX 只稳定支持 2x/3x/4x；先按原生整数倍放大，完成后在本地精确缩放到目标尺寸。
    const factor = Math.max(2, Math.min(4, Math.ceil(Math.max(target.width / sourceWidth, target.height / sourceHeight))));
    const align = (value: number) => Math.max(8, Math.round(value / 8) * 8);
    return {
      outputWidth: align(sourceWidth * factor),
      outputHeight: align(sourceHeight * factor),
      targetWidth: target.width,
      targetHeight: target.height,
      ...(Number.isFinite(Number(options.fps)) && Number(options.fps) > 0 ? { fps: Number(options.fps) } : {}),
      quality: "ULTRA",
      crf: 18,
    };
  }
  if (mode === "seedvr") return { resolution: numericResolution, maxResolution: Math.max(6000, numericResolution * 2) };
  const dimensions = targetDimensions(numericResolution, options.aspectRatio);
  const interpolation = options.interpolation === true;
  const interpolationFps = Number(options.interpolationFps) === 45 ? 45 : 30;
  return {
    upscaleFactor: topazUpscaleFactor(numericResolution, options.sourceWidth, options.sourceHeight),
    upscaleModel: "prob-4",
    outputWidth: dimensions.width,
    outputHeight: dimensions.height,
    enableInterpolation: interpolation,
    interpolationFps,
    targetFrameRate: interpolation ? interpolationFps : 0,
    interpolationModel: "apo-8",
  };
}

export function useMediaUpscale(mediaType: "image" | "video", source: Readonly<Ref<NodeMediaValue | undefined>>) {
  const { id, node } = useNode();
  const flow = useVueFlow();
  const getNodeTools = useNodeToolsContext();
  const batchHistory = inject<(action: () => Promise<void>) => Promise<void>>("batchCanvasHistory", action => action());

  async function create(request: MediaUpscaleRequest, signal?: AbortSignal) {
    signal?.throwIfAborted();
    if (!source.value) throw new Error(`当前${mediaType === "video" ? "视频" : "图片"}节点还没有可放大的输出`);
    if (flow.findNode(id) !== node) throw new Error("原节点已变化，请重新操作");
    const definition = getUpscaleWorkflowDefinition(mediaType, request.mode);
    const resolution = String(request.resolution);
    if (!definition.resolutions.some(item => item.value === resolution)) {
      throw new Error(`当前模式不支持 ${resolution}，可选：${definition.resolutions.map(item => item.label).join("、")}`);
    }
    const targetType = "remote-upscaleNode";
    if (!flow.nodeTypes?.value?.[targetType]) throw new Error("请先启用高清放大节点插件");
    const targetId = crypto.randomUUID();
    const edgeId = crypto.randomUUID();
    const resolutionLabel = definition.resolutions.find(item => item.value === resolution)?.label ?? resolution;
    const sourceLabel = String(node.data.label || (mediaType === "video" ? "视频" : "图片"));
    const label = request.label?.trim() || `${sourceLabel} · ${definition.label} ${resolutionLabel}`;
    const interpolation = request.mode === "topaz" && request.interpolation === true;
    const interpolationFps = Number(request.interpolationFps) === 45 ? 45 : 30;
    const width = 340;
    const height = 360;
    const x = node.computedPosition.x + (node.dimensions.width || 320) + 96;
    let y = node.computedPosition.y;
    for (const other of [...flow.getNodes.value].sort((left, right) => left.computedPosition.y - right.computedPosition.y)) {
      const position = other.computedPosition;
      if (position.x < x + width + 48 && position.x + (other.dimensions.width || 320) + 48 > x
        && position.y < y + height + 48 && position.y + (other.dimensions.height || 320) + 48 > y) {
        y = position.y + (other.dimensions.height || 320) + 56;
      }
    }
    await batchHistory(async () => {
      signal?.throwIfAborted();
      if (flow.findNode(id) !== node || !flow.nodeTypes?.value?.[targetType]) throw new Error("画布节点已变化，请重新处理");
      flow.addNodes({
        id: targetId,
        type: targetType,
        position: { x, y },
        data: {
          label,
          mode: request.mode,
          resolution,
          outputMediaType: mediaType,
          sourceMediaType: mediaType,
          interpolation,
          interpolationFps,
          sourcePixelWidth: request.sourceWidth,
          sourcePixelHeight: request.sourceHeight,
        },
      });
      flow.addEdges({ id: edgeId, source: id, sourceHandle: mediaType === "video" ? "video" : "image", target: targetId, targetHandle: "in" });
      await nextTick();
    });
    signal?.throwIfAborted();
    const tools = getNodeTools();
    await tools.call({ nodeId: targetId, name: "node:setConfig", args: { mode: request.mode, resolution, interpolation, interpolationFps } }, signal);
    const generation = await tools.call({ nodeId: targetId, name: "node:generateUpscale", args: {} }, signal);
    await flow.fitView({ nodes: [targetId], padding: 0.4, maxZoom: 1, duration: 200 }).catch(() => false);
    return { nodeId: targetId, edgeId, mode: request.mode, resolution, interpolation, interpolationFps, generation };
  }

  return { create, modes: getUpscaleModeOptions(mediaType) };
}
