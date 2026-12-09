import { nextTick } from "vue";
import type { useVueFlow } from "@vue-flow/core";
import { graphlib, layout } from "@dagrejs/dagre";
import { getSelectionTree } from "./selectionNodes";

export async function arrangeCanvas(flow: ReturnType<typeof useVueFlow>, signal?: AbortSignal) {
  signal?.throwIfAborted();
  await nextTick();
  signal?.throwIfAborted();
  flow.updateNodeInternals(flow.getNodes.value.map((node) => node.id));
  await nextTick();
  signal?.throwIfAborted();

  const nodes = flow.getNodes.value.filter((node) => !node.parentNode);
  const snapshot = nodes.map((node) => ({ id: node.id, position: { ...node.position } }));
  if (!nodes.length) return { snapshot, viewport: { ...flow.viewport.value }, arrangedNodeIds: [] };
  for (const node of nodes) {
    if (node.draggable === false) throw new Error(`节点 ${node.id} 不允许移动`);
    const { width, height } = node.dimensions;
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      throw new Error(`节点 ${node.id} 尚未完成尺寸测量，请等待节点显示后重试`);
    }
    if (!Number.isFinite(node.position.x) || !Number.isFinite(node.position.y)) {
      throw new Error(`节点 ${node.id} 的位置无效`);
    }
  }

  const widths = nodes.map(node => node.dimensions.width).sort((left, right) => left - right);
  const heights = nodes.map(node => node.dimensions.height).sort((left, right) => left - right);
  const nodeGap = Math.max(96, Math.min(160, heights[Math.floor(heights.length / 2)]! / 4));
  const rankGap = Math.max(160, Math.min(320, widths[Math.floor(widths.length / 2)]! / 2));
  const groupGap = Math.max(nodeGap, rankGap) * 1.5;
  const graph = new graphlib.Graph();
  graph.setGraph({ rankdir: "LR", rankalign: "top", nodesep: nodeGap, ranksep: rankGap, edgesep: 32 });
  graph.setDefaultEdgeLabel(() => ({}));
  nodes.forEach((node) => graph.setNode(node.id, { width: node.dimensions.width, height: node.dimensions.height }));
  const rootIds = new Map<string, string>();
  for (const node of getSelectionTree(flow.getNodes.value, flow.getNodes.value)) {
    const rootId = node.parentNode ? rootIds.get(node.parentNode) : node.id;
    if (rootId) rootIds.set(node.id, rootId);
  }
  flow.getEdges.value.forEach((edge) => {
    const source = rootIds.get(edge.source);
    const target = rootIds.get(edge.target);
    if (source && target && source !== target) graph.setEdge(source, target);
  });
  const labelOf = (id: string) => {
    const node = nodes.find(item => item.id === id);
    return typeof node?.data?.label === "string" ? node.data.label : id;
  };
  const groups = graphlib.alg.components(graph).map(ids => {
    const members = new Set(ids);
    const subgraph = graph.filterNodes(id => members.has(id));
    subgraph.setGraph({ ...graph.graph() });
    layout(subgraph);
    return {
      ids,
      graph: subgraph,
      width: subgraph.graph().width as number,
      height: subgraph.graph().height as number,
    };
  }).sort((left, right) => labelOf(left.ids[0]!).localeCompare(labelOf(right.ids[0]!), "zh-CN", { numeric: true }));
  const { width, height } = flow.dimensions.value;
  const aspectRatio = width > 0 && height > 0 ? Math.max(0.75, Math.min(2, width / height)) : 1.6;
  const area = groups.reduce((sum, group) => sum + (group.width + groupGap) * (group.height + groupGap), 0);
  const rowWidth = Math.max(...groups.map(group => group.width), Math.sqrt(area * aspectRatio));
  const origin = { x: Math.min(...nodes.map(node => node.position.x)), y: Math.min(...nodes.map(node => node.position.y)) };
  let x = 0;
  let y = 0;
  let rowHeight = 0;
  // ACT: 以连通分组分行排布，保持每条流程完整；不追求全局最紧凑的矩形装箱。
  const positions = groups.flatMap(group => {
    if (x > 0 && x + group.width > rowWidth) {
      x = 0;
      y += rowHeight + groupGap;
      rowHeight = 0;
    }
    const result = group.ids.map(id => {
      const node = group.graph.node(id);
      const position = { x: origin.x + x + node.x - node.width / 2, y: origin.y + y + node.y - node.height / 2 };
      if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) throw new Error(`节点 ${id} 的排列位置无效`);
      return { id, position };
    });
    x += group.width + groupGap;
    rowHeight = Math.max(rowHeight, group.height);
    return result;
  });
  positions.forEach(({ id, position }) => flow.updateNode(id, { position }));
  await nextTick();
  signal?.throwIfAborted();
  await flow.fitView({ duration: 0 });
  signal?.throwIfAborted();
  return { snapshot, viewport: { ...flow.viewport.value }, arrangedNodeIds: nodes.map((node) => node.id) };
}

export function placeCanvasNode(flow: ReturnType<typeof useVueFlow>, options: {
  preferred?: { x: number; y: number };
  anchorNodeId?: string;
  placement?: "auto" | "right" | "below";
  size?: { width: number; height: number };
}) {
  const fallback = { width: 360, height: 260 };
  const size = options.size ?? fallback;
  const anchor = options.anchorNodeId ? flow.findNode(options.anchorNodeId) : undefined;
  if (options.anchorNodeId && !anchor) throw new Error(`定位节点不存在：${options.anchorNodeId}`);
  const gap = 72;
  const margin = 48;
  const topLevel = flow.getNodes.value.filter(node => !node.parentNode);
  const bounds = topLevel.map(node => ({
    x: node.computedPosition.x,
    y: node.computedPosition.y,
    width: node.dimensions.width || fallback.width,
    height: node.dimensions.height || fallback.height,
  }));
  let origin: { x: number; y: number };
  if (options.preferred) {
    origin = { ...options.preferred };
  } else if (anchor) {
    origin = options.placement === "below"
      ? { x: anchor.computedPosition.x, y: anchor.computedPosition.y + (anchor.dimensions.height || fallback.height) + gap }
      : { x: anchor.computedPosition.x + (anchor.dimensions.width || fallback.width) + gap, y: anchor.computedPosition.y };
  } else if (bounds.length) {
    origin = { x: Math.max(...bounds.map(item => item.x + item.width)) + gap, y: Math.min(...bounds.map(item => item.y)) };
  } else {
    const center = flow.screenToFlowCoordinate({ x: flow.dimensions.value.width / 2, y: flow.dimensions.value.height / 2 });
    origin = { x: center.x - size.width / 2, y: center.y - size.height / 2 };
  }
  const overlaps = (x: number, y: number) => bounds.some(item =>
    x < item.x + item.width + margin && x + size.width + margin > item.x
    && y < item.y + item.height + margin && y + size.height + margin > item.y);
  // ACT: 先沿当前视觉方向向下寻找空位，再换到右侧列；最多检查 80 个候选，避免极端画布无限扫描。
  for (let index = 0; index < 80; index++) {
    const column = Math.floor(index / 10);
    const row = index % 10;
    const candidate = {
      x: origin.x + column * (size.width + gap),
      y: origin.y + row * (size.height + gap),
    };
    if (!overlaps(candidate.x, candidate.y)) return candidate;
  }
  throw new Error("当前视口附近没有可用空位，请先整理画布或将已有节点移开");
}
