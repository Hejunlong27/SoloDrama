import { nextTick } from "vue";
import type { GraphNode, useVueFlow } from "@vue-flow/core";

export type CanvasNodeRole = "character" | "scene" | "prop" | "assetOther" | "planning" | "storyboard" | "video" | "upscale" | "audio" | "other";

type RoleNode = {
  type?: string;
  label?: unknown;
  data?: { label?: unknown };
};

const roleOrder: CanvasNodeRole[] = ["character", "scene", "prop", "assetOther", "planning", "storyboard", "video", "upscale", "audio", "other"];
const assetRoles = new Set<CanvasNodeRole>(["character", "scene", "prop", "assetOther"]);

function nodeLabel(node: RoleNode) {
  return typeof node.data?.label === "string" ? node.data.label : typeof node.label === "string" ? node.label : "";
}

export function canvasNodeRole(node: RoleNode): CanvasNodeRole {
  const type = String(node.type ?? "");
  const label = nodeLabel(node);
  if (/audioGenerationNode|audioNode/i.test(type) || /配音|音频|声音/.test(label)) return "audio";
  if (/分镜|九宫格|故事板|storyboard/i.test(label)) return "storyboard";
  if (/upscaleNode|高清放大|超分/i.test(type) || /高清放大|超分/i.test(label)) return "upscale";
  if (/videoGenerationNode|videoNode/i.test(type) || /视频|片段|成片|G\d+|镜头/.test(label)) return "video";
  if (/道具|prop|USP|手枪|武器/.test(label)) return "prop";
  if (/场景|环境|背景|正堂|室内|室外|SC[-_]?\d/i.test(label)) return "scene";
  if (/角色|人物|侍卫|顾凌天|赵峰|囚服|REF_[SB]\d|D[1-3]_/i.test(label)) return "character";
  if (/imageNode|imageGenerationNode/i.test(type)) return "assetOther";
  if (/textNode|text/i.test(type)) return "planning";
  return "other";
}

function layoutGrid(nodes: GraphNode[], role: CanvasNodeRole) {
  const gap = 96;
  const items = nodes.map(node => {
    if (node.draggable === false) throw new Error(`节点 ${node.id} 不允许移动`);
    const { width, height } = node.dimensions;
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      throw new Error(`节点 ${node.id} 尚未完成尺寸测量，请等待节点显示后重试`);
    }
    const position = node.position;
    if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) throw new Error(`节点 ${node.id} 的位置无效`);
    return { node, width, height };
  }).sort((left, right) => left.node.position.y - right.node.position.y
    || left.node.position.x - right.node.position.x
    || nodeLabel(left.node).localeCompare(nodeLabel(right.node), "zh-CN", { numeric: true }));

  const maxWidth = Math.max(...items.map(item => item.width));
  const targetWidth = role === "video" ? 1760 : role === "storyboard" ? 1760 : role === "upscale" ? 1480 : 1480;
  const maxColumns = role === "planning" ? 2 : role === "video" ? 3 : 4;
  const columns = Math.max(1, Math.min(items.length, maxColumns, Math.floor((targetWidth + gap) / (maxWidth + gap))));
  const rows = Math.ceil(items.length / columns);
  const columnWidths = Array<number>(columns).fill(0);
  const rowHeights = Array<number>(rows).fill(0);
  items.forEach((item, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    columnWidths[column] = Math.max(columnWidths[column]!, item.width);
    rowHeights[row] = Math.max(rowHeights[row]!, item.height);
  });
  const columnOffsets = columnWidths.map((_, index) => columnWidths.slice(0, index).reduce((sum, width) => sum + width + gap, 0));
  const rowOffsets = rowHeights.map((_, index) => rowHeights.slice(0, index).reduce((sum, height) => sum + height + gap, 0));
  const positioned = items.map((item, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    return {
      node: item.node,
      x: columnOffsets[column]! + (columnWidths[column]! - item.width) / 2,
      y: rowOffsets[row]! + (rowHeights[row]! - item.height) / 2,
    };
  });
  return {
    role,
    items: positioned,
    width: columnWidths.reduce((sum, width) => sum + width, 0) + gap * (columns - 1),
    height: rowHeights.reduce((sum, height) => sum + height, 0) + gap * (rows - 1),
  };
}

export async function arrangeCanvas(flow: ReturnType<typeof useVueFlow>, signal?: AbortSignal) {
  signal?.throwIfAborted();
  await nextTick();
  signal?.throwIfAborted();
  flow.updateNodeInternals(flow.getNodes.value.map(node => node.id));
  await nextTick();
  signal?.throwIfAborted();

  const nodes = flow.getNodes.value.filter(node => !node.parentNode);
  const snapshot = nodes.map(node => ({ id: node.id, position: { ...node.position } }));
  if (!nodes.length) return { snapshot, viewport: { ...flow.viewport.value }, arrangedNodeIds: [] };
  for (const node of nodes) {
    if (node.draggable === false) throw new Error(`节点 ${node.id} 不允许移动`);
    const { width, height } = node.dimensions;
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      throw new Error(`节点 ${node.id} 尚未完成尺寸测量，请等待节点显示后重试`);
    }
    if (!Number.isFinite(node.position.x) || !Number.isFinite(node.position.y)) throw new Error(`节点 ${node.id} 的位置无效`);
  }

  const blocks = roleOrder.flatMap(role => {
    const members = nodes.filter(node => canvasNodeRole(node) === role);
    return members.length ? [layoutGrid(members, role)] : [];
  });
  const origin = { x: Math.min(...nodes.map(node => node.position.x)), y: Math.min(...nodes.map(node => node.position.y)) };
  const blockGap = 144;
  const shelfWidth = 2200;
  const positions: { id: string; position: { x: number; y: number } }[] = [];
  const place = (block: ReturnType<typeof layoutGrid>, x: number, y: number) => {
    for (const item of block.items) {
      positions.push({ id: item.node.id, position: { x: origin.x + x + item.x, y: origin.y + y + item.y } });
    }
  };

  // ACT: 资产先按角色/场景/道具横向拼组；分镜、视频、配音再按制作阶段纵向展开，避免全图拉成一条长线。
  const assetBlocks = blocks.filter(block => assetRoles.has(block.role));
  let shelfX = 0;
  let shelfY = 0;
  let shelfHeight = 0;
  for (const block of assetBlocks) {
    if (shelfX > 0 && shelfX + block.width > shelfWidth) {
      shelfX = 0;
      shelfY += shelfHeight + blockGap;
      shelfHeight = 0;
    }
    place(block, shelfX, shelfY);
    shelfX += block.width + blockGap;
    shelfHeight = Math.max(shelfHeight, block.height);
  }
  let cursorY = assetBlocks.length ? shelfY + shelfHeight + blockGap : 0;
  for (const block of blocks.filter(block => !assetRoles.has(block.role))) {
    place(block, 0, cursorY);
    cursorY += block.height + blockGap;
  }

  positions.forEach(({ id, position }) => flow.updateNode(id, { position }));
  await nextTick();
  signal?.throwIfAborted();
  await flow.fitView({ duration: 0 });
  signal?.throwIfAborted();
  return { snapshot, viewport: { ...flow.viewport.value }, arrangedNodeIds: nodes.map(node => node.id) };
}

export function placeCanvasNode(flow: ReturnType<typeof useVueFlow>, options: {
  preferred?: { x: number; y: number };
  anchorNodeId?: string;
  placement?: "auto" | "right" | "below";
  size?: { width: number; height: number };
  type?: string;
  label?: unknown;
  excludeNodeId?: string;
}) {
  const fallback = /upscaleNode|高清放大/i.test(String(options.type ?? "")) || /高清放大/i.test(String(options.label ?? ""))
    ? { width: 360, height: 380 }
    : /video/i.test(String(options.type ?? "")) ? { width: 300, height: 340 }
      : /image/i.test(String(options.type ?? "")) ? { width: 320, height: 320 }
        : /text/i.test(String(options.type ?? "")) ? { width: 420, height: 300 }
          : { width: 360, height: 260 };
  const validSize = options.size && options.size.width > 0 && options.size.height > 0 ? options.size : fallback;
  const size = { width: Math.max(64, validSize.width), height: Math.max(64, validSize.height) };
  const anchor = options.anchorNodeId ? flow.findNode(options.anchorNodeId) : undefined;
  if (options.anchorNodeId && !anchor) throw new Error(`定位节点不存在：${options.anchorNodeId}`);
  const gap = 72;
  const margin = 48;
  const shelfWidth = /video|storyboard/i.test(String(options.type ?? "")) ? 1800 : 1500;
  const topLevel = flow.getNodes.value.filter(node => !node.parentNode && node.id !== options.excludeNodeId);
  const role = options.type || options.label ? canvasNodeRole({ type: options.type, data: { label: options.label } }) : undefined;
  const nodeBounds = topLevel.map(node => ({
    node,
    x: node.computedPosition.x,
    y: node.computedPosition.y,
    width: node.dimensions.width || fallback.width,
    height: node.dimensions.height || fallback.height,
    role: canvasNodeRole(node),
  }));
  const bounds = nodeBounds.map(({ x, y, width, height }) => ({ x, y, width, height }));
  const roleBounds = role ? nodeBounds.filter(item => item.role === role) : [];
  let origin: { x: number; y: number };
  if (options.preferred) {
    origin = { ...options.preferred };
  } else if (anchor) {
    origin = options.placement === "below"
      ? { x: anchor.computedPosition.x, y: anchor.computedPosition.y + (anchor.dimensions.height || fallback.height) + gap }
      : { x: anchor.computedPosition.x + (anchor.dimensions.width || fallback.width) + gap, y: anchor.computedPosition.y };
  } else if (roleBounds.length) {
    // ACT: 同一语义块从左上角开始寻找空位，优先填洞，再向下扩展，避免一直向右侧拉成超长横排。
    origin = {
      x: Math.min(...roleBounds.map(item => item.x)),
      y: Math.min(...roleBounds.map(item => item.y)),
    };
  } else if (bounds.length) {
    origin = {
      x: Math.min(...bounds.map(item => item.x)),
      y: Math.max(...bounds.map(item => item.y + item.height)) + gap,
    };
  } else {
    const center = flow.screenToFlowCoordinate({ x: flow.dimensions.value.width / 2, y: flow.dimensions.value.height / 2 });
    origin = { x: center.x - size.width / 2, y: center.y - size.height / 2 };
  }
  const overlaps = (x: number, y: number) => bounds.some(item =>
    x < item.x + item.width + margin && x + size.width + margin > item.x
    && y < item.y + item.height + margin && y + size.height + margin > item.y);
  const columns = Math.max(1, Math.min(8, Math.floor((shelfWidth + gap) / (size.width + gap))));
  // ACT: 先在语义块内按行优先补空位；最多检查 12 行 × 8 列，超出后沿纵向新增安全行。
  for (let index = 0; index < 96; index++) {
    const row = Math.floor(index / columns);
    const column = index % columns;
    const candidate = {
      x: origin.x + column * (size.width + gap),
      y: origin.y + row * (size.height + gap),
    };
    if (!overlaps(candidate.x, candidate.y)) return candidate;
  }
  for (let row = 0; row < 80; row++) {
    const candidate = { x: origin.x, y: origin.y + row * (size.height + gap) };
    if (!overlaps(candidate.x, candidate.y)) return candidate;
  }
  throw new Error("当前视口附近没有可用空位，请先整理画布或将已有节点移开");
}
