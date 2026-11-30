import { z } from "@solodrama/nodes-scaffold/runtime";

export const dramaClipSchema = z.strictObject({
  id: z.string().min(1).max(128),
  title: z.string().max(120).default(""),
  sourceNodeId: z.string().min(1).max(256).optional(),
  path: z.string().max(4096).optional(),
  mimeType: z.string().min(1).max(256).default("video/mp4"),
  prompt: z.string().max(100000).default(""),
});

export const dramaChoiceSchema = z.strictObject({
  id: z.string().min(1).max(128),
  label: z.string().max(500).default(""),
  targetSceneId: z.string().min(1).max(128),
});

export const dramaSceneSchema = z.strictObject({
  id: z.string().min(1).max(128),
  title: z.string().max(200).default(""),
  clips: z.array(dramaClipSchema).max(64).default([]),
  nextSceneId: z.string().min(1).max(128).optional(),
  choices: z.array(dramaChoiceSchema).max(8).default([]),
});

export const dramaProjectSchema = z.strictObject({
  kind: z.literal("solodramaInteractiveDrama"),
  version: z.literal(1),
  revision: z.number().int().nonnegative().default(0),
  title: z.string().max(200).default("互动影游"),
  startSceneId: z.string().min(1).max(128),
  scenes: z.array(dramaSceneSchema).min(1).max(200),
  updatedAt: z.number().int().nonnegative().default(0),
});

export type DramaClip = z.infer<typeof dramaClipSchema>;
export type DramaChoice = z.infer<typeof dramaChoiceSchema>;
export type DramaScene = z.infer<typeof dramaSceneSchema>;
export type DramaProject = z.infer<typeof dramaProjectSchema>;

export type DramaIssue = {
  code: string;
  level: "error" | "warning";
  message: string;
  sceneId?: string;
  choiceId?: string;
  clipId?: string;
};

export type DramaValidation = {
  errors: DramaIssue[];
  warnings: DramaIssue[];
  reachableSceneIds: string[];
};

export type VideoSourceNode = {
  id: string;
  label: string;
  path?: string;
  mimeType?: string;
  canGenerate: boolean;
  generating: boolean;
  error?: string;
};

export type SceneRuntimeStatus = {
  ready: number;
  total: number;
  generating: boolean;
  missing: number;
  error?: string;
};

export function createScene(title = "新场景"): DramaScene {
  return {
    id: crypto.randomUUID(),
    title,
    clips: [],
    choices: [],
  };
}

export function createDramaProject(title = "互动影游"): DramaProject {
  const scene = createScene("开场");
  return {
    kind: "solodramaInteractiveDrama",
    version: 1,
    revision: 0,
    title,
    startSceneId: scene.id,
    scenes: [scene],
    updatedAt: Date.now(),
  };
}

export function normalizeDramaProject(value: unknown, fallbackTitle = "互动影游") {
  const parsed = dramaProjectSchema.safeParse(value);
  if (!parsed.success) return createDramaProject(fallbackTitle);
  const project = parsed.data;
  if (!project.scenes.some(scene => scene.id === project.startSceneId)) project.startSceneId = project.scenes[0]!.id;
  return project;
}

export function snapshotProject(project: DramaProject): DramaProject {
  return JSON.parse(JSON.stringify(project)) as DramaProject;
}

export function touchProject(project: DramaProject) {
  project.revision++;
  project.updatedAt = Date.now();
}

export function getScene(project: DramaProject, sceneId: string | undefined) {
  return sceneId ? project.scenes.find(scene => scene.id === sceneId) : undefined;
}

export function getSceneTargets(scene: DramaScene) {
  return [...new Set([scene.nextSceneId, ...scene.choices.map(choice => choice.targetSceneId)].filter((id): id is string => !!id))];
}

export function getReachableSceneIds(project: DramaProject) {
  const byId = new Map(project.scenes.map(scene => [scene.id, scene]));
  const reached = new Set<string>();
  const queue = byId.has(project.startSceneId) ? [project.startSceneId] : [];
  while (queue.length) {
    const sceneId = queue.shift()!;
    if (reached.has(sceneId)) continue;
    reached.add(sceneId);
    const scene = byId.get(sceneId);
    if (!scene) continue;
    for (const target of getSceneTargets(scene)) if (!reached.has(target) && byId.has(target)) queue.push(target);
  }
  return reached;
}

export function getSceneOrder(project: DramaProject) {
  const byId = new Map(project.scenes.map(scene => [scene.id, scene]));
  const order: string[] = [];
  const visited = new Set<string>();
  const queue = [project.startSceneId];
  while (queue.length) {
    const sceneId = queue.shift()!;
    if (visited.has(sceneId)) continue;
    visited.add(sceneId);
    const scene = byId.get(sceneId);
    if (!scene) continue;
    order.push(sceneId);
    for (const target of getSceneTargets(scene)) if (!visited.has(target) && byId.has(target)) queue.push(target);
  }
  for (const scene of project.scenes) if (!visited.has(scene.id)) order.push(scene.id);
  return order;
}

export function findCycle(project: DramaProject) {
  const byId = new Map(project.scenes.map(scene => [scene.id, scene]));
  const visiting = new Set<string>();
  const visited = new Set<string>();
  function visit(sceneId: string): string[] | undefined {
    if (visiting.has(sceneId)) return [sceneId];
    if (visited.has(sceneId)) return;
    visited.add(sceneId);
    visiting.add(sceneId);
    const scene = byId.get(sceneId);
    for (const target of scene ? getSceneTargets(scene) : []) {
      if (!byId.has(target)) continue;
      const cycle = visit(target);
      if (cycle) return [sceneId, ...cycle];
    }
    visiting.delete(sceneId);
    return;
  }
  for (const scene of project.scenes) {
    const cycle = visit(scene.id);
    if (cycle) return cycle;
  }
}

export function validateDramaProject(project: DramaProject): DramaValidation {
  const errors: DramaIssue[] = [];
  const warnings: DramaIssue[] = [];
  const sceneIds = new Set<string>();
  const choiceIds = new Set<string>();
  const targetChecks: { sceneId: string; choiceId?: string; target: string; kind: "next" | "choice" }[] = [];
  const reachable = getReachableSceneIds(project);

  if (!project.title.trim()) warnings.push({ code: "titleEmpty", level: "warning", message: "剧情标题为空，导出时将使用默认目录名" });
  if (!project.scenes.length) errors.push({ code: "scenesEmpty", level: "error", message: "至少需要一个剧情场景" });
  if (project.scenes.length > 200) errors.push({ code: "sceneLimit", level: "error", message: "场景数量不能超过 200 个" });
  if (!project.scenes.some(scene => scene.id === project.startSceneId)) {
    errors.push({ code: "startMissing", level: "error", message: "入口场景不存在" });
  }

  for (const scene of project.scenes) {
    if (sceneIds.has(scene.id)) errors.push({ code: "sceneDuplicate", level: "error", message: `场景 ID 重复：${scene.id}`, sceneId: scene.id });
    sceneIds.add(scene.id);
    if (!scene.title.trim()) warnings.push({ code: "sceneTitleEmpty", level: "warning", message: "场景标题为空", sceneId: scene.id });
    if (scene.nextSceneId && scene.choices.length) {
      errors.push({ code: "routeConflict", level: "error", message: `场景“${scene.title || scene.id}”不能同时设置自动续接和互动选项`, sceneId: scene.id });
    }
    if (scene.nextSceneId) targetChecks.push({ sceneId: scene.id, target: scene.nextSceneId, kind: "next" });
    for (const clip of scene.clips) {
      if (!clip.sourceNodeId && !clip.path?.trim()) {
        warnings.push({ code: "clipUnbound", level: "warning", message: "视频片段尚未绑定生成节点或工作区文件", sceneId: scene.id, clipId: clip.id });
      }
    }
    for (const choice of scene.choices) {
      if (choiceIds.has(choice.id)) errors.push({ code: "choiceDuplicate", level: "error", message: `选项 ID 重复：${choice.id}`, sceneId: scene.id, choiceId: choice.id });
      choiceIds.add(choice.id);
      if (!choice.label.trim()) errors.push({ code: "choiceLabelEmpty", level: "error", message: "互动选项文案不能为空", sceneId: scene.id, choiceId: choice.id });
      targetChecks.push({ sceneId: scene.id, choiceId: choice.id, target: choice.targetSceneId, kind: "choice" });
    }
  }

  for (const check of targetChecks) {
    if (!sceneIds.has(check.target)) {
      errors.push({
        code: check.kind === "next" ? "nextTargetMissing" : "choiceTargetMissing",
        level: "error",
        message: check.kind === "next" ? "自动续接目标场景不存在" : "互动选项目标场景不存在",
        sceneId: check.sceneId,
        choiceId: check.choiceId,
      });
    }
  }

  for (const scene of project.scenes) {
    if (!reachable.has(scene.id)) warnings.push({ code: "sceneUnreachable", level: "warning", message: `场景“${scene.title || scene.id}”无法从入口到达`, sceneId: scene.id });
  }
  const cycle = findCycle(project);
  if (cycle) warnings.push({ code: "storyCycle", level: "warning", message: `剧情包含回跳：${cycle.join(" → ")}`, sceneId: cycle[0] });

  return { errors, warnings, reachableSceneIds: [...reachable] };
}

export function bilibiliTextUnits(value: string) {
  let units = 0;
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    units += code <= 0x7f ? 0.5 : 1;
  }
  return units;
}

export function getBilibiliWarnings(project: DramaProject): DramaIssue[] {
  const warnings: DramaIssue[] = [];
  if (project.scenes.length < 3) warnings.push({ code: "bilibiliParts", level: "warning", message: "B 站互动视频至少需要上传 3 个分 P" });
  if (project.scenes.length > 200) warnings.push({ code: "bilibiliPartLimit", level: "warning", message: "B 站最多支持 200 个分 P 和 200 个模块" });
  for (const scene of project.scenes) {
    if (bilibiliTextUnits(scene.title) > 30) warnings.push({ code: "bilibiliModuleText", level: "warning", message: `场景标题超过 B 站模块文案上限：${scene.title}`, sceneId: scene.id });
    for (const choice of scene.choices) {
      if (bilibiliTextUnits(choice.label) > 20) warnings.push({ code: "bilibiliChoiceText", level: "warning", message: `选项文案超过 B 站上限：${choice.label}`, sceneId: scene.id, choiceId: choice.id });
    }
  }
  return warnings;
}
