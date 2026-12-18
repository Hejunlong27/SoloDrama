import { z } from "@solodrama/nodes-scaffold/runtime";
import { createFirstPersonPovState, h3GenerationModes } from "@solodrama/node-shared/interactiveDrama";

export const firstPersonPovStateSchema = z.strictObject({
  eyeHeight: z.string().max(500).default(""),
  bodyState: z.string().max(1000).default(""),
  facing: z.string().max(1000).default(""),
  hands: z.string().max(2000).default(""),
  heldItems: z.string().max(2000).default(""),
  knownFacts: z.string().max(5000).default(""),
  immediateGoal: z.string().max(2000).default(""),
  spaceLayout: z.string().max(10000).default(""),
  screenDirection: z.string().max(2000).default(""),
  lightDirection: z.string().max(2000).default(""),
  entryAnchor: z.string().max(5000).default(""),
  exitAnchor: z.string().max(5000).default(""),
});

export const firstPersonCharacterReferenceSchema = z.strictObject({
  id: z.string().min(1).max(128),
  name: z.string().max(200).default(""),
  role: z.enum(["player", "character", "environment", "prop"]).default("character"),
  sheetPath: z.string().max(4096).default(""),
  costume: z.string().max(5000).default(""),
  notes: z.string().max(10000).default(""),
  referencePrompt: z.string().max(20000).default(""),
});

export const firstPersonDialogueLineSchema = z.strictObject({
  id: z.string().min(1).max(128),
  speaker: z.string().max(200).default(""),
  line: z.string().max(5000).default(""),
  delivery: z.string().max(2000).default(""),
});

export const firstPersonPromptFieldsSchema = z.strictObject({
  integratedMultimodalDescription: z.string().max(100000).default(""),
  overallSoundscape: z.string().max(20000).default(""),
  nonDiegeticMusic: z.string().max(20000).default("N/A"),
});

export const firstPersonReferenceSchema = z.strictObject({
  id: z.string().min(1).max(128),
  label: z.string().min(1).max(64),
  role: z.enum(["character", "environment", "prop", "style", "video", "audio"]).default("environment"),
  description: z.string().max(10000).default(""),
  retention: z.enum(["fullyPreserved", "partiallyPreserved", "reference"]).default("fullyPreserved"),
});

export const firstPersonShotSchema = z.strictObject({
  id: z.string().min(1).max(128),
  title: z.string().max(200).default(""),
  duration: z.number().min(4).max(15).default(5),
  generationMode: z.enum(h3GenerationModes).default("T2VA"),
  action: z.string().max(20000).default(""),
  gazeTarget: z.string().max(2000).default(""),
  cameraMotion: z.string().max(2000).default("POV, eye-level, subtle head movement"),
  continuity: z.string().max(10000).default(""),
  references: z.array(firstPersonReferenceSchema).max(12).default([]),
  dialogue: z.array(firstPersonDialogueLineSchema).max(32).default([]),
  prompt: firstPersonPromptFieldsSchema,
});

export const firstPersonProjectSettingsSchema = z.strictObject({
  perspective: z.literal("firstPerson"),
  protagonist: z.string().max(200).default(""),
  eyeHeight: z.string().max(500).default(""),
  handedness: z.enum(["left", "right", "both", "none"]).default("right"),
  visibleBodyParts: z.string().max(2000).default(""),
  playerOutfit: z.string().max(5000).default(""),
  cameraStyle: z.string().max(5000).default(""),
  movementRules: z.string().max(5000).default(""),
  audioPerspective: z.string().max(5000).default(""),
  characterReferences: z.array(firstPersonCharacterReferenceSchema).max(32).default([]),
  forbiddenBreaks: z.array(z.string().max(2000)).max(32).default([]),
});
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
  povState: firstPersonPovStateSchema.optional(),
  shots: z.array(firstPersonShotSchema).max(64).default([]),
});

export const dramaProjectSchema = z.strictObject({
  kind: z.literal("solodramaInteractiveDrama"),
  version: z.literal(1),
  revision: z.number().int().nonnegative().default(0),
  title: z.string().max(200).default("互动影游"),
  startSceneId: z.string().min(1).max(128),
  scenes: z.array(dramaSceneSchema).min(1).max(200),
  firstPerson: firstPersonProjectSettingsSchema.optional(),
  updatedAt: z.number().int().nonnegative().default(0),
});

export type FirstPersonPovState = z.infer<typeof firstPersonPovStateSchema>;
export type FirstPersonPromptFields = z.infer<typeof firstPersonPromptFieldsSchema>;
export type FirstPersonReference = z.infer<typeof firstPersonReferenceSchema>;
export type FirstPersonCharacterReference = z.infer<typeof firstPersonCharacterReferenceSchema>;
export type FirstPersonDialogueLine = z.infer<typeof firstPersonDialogueLineSchema>;
export type FirstPersonShot = z.infer<typeof firstPersonShotSchema>;
export type FirstPersonProjectSettings = z.infer<typeof firstPersonProjectSettingsSchema>;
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
    povState: createFirstPersonPovState(),
    shots: [],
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
    firstPerson: {
      perspective: "firstPerson",
      protagonist: "玩家",
      eyeHeight: "约 1.65m",
      handedness: "right",
      visibleBodyParts: "双手和双臂，必要时允许鞋尖或衣物边缘；不显示玩家面部",
      playerOutfit: "黑色修身西装外套、象牙白丝质内搭、银色袖扣、右手无名指细银戒",
      cameraStyle: "固定玩家眼睛视角，轻微呼吸和头部运动，不切换为第三人称",
      movementRules: "身体移动带动镜头；避免无来源的漂移、环绕和无人机式运动",
      audioPerspective: "以玩家双耳位置为听觉中心，保留呼吸、衣料摩擦和空间遮挡",
      characterReferences: [],
      forbiddenBreaks: ["第三人称", "反打", "过肩", "客观机位", "玩家全身可见"],
    },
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


function cleanSentence(value: string) {
  return value.trim().replace(/[。.!！?？]+$/u, "");
}

function sentence(value: string, fallback: string) {
  const text = cleanSentence(value);
  return text ? `${text}.` : fallback;
}

function normalizeShotDescription(value: string) {
  const description = value.trim().replace(/^\[Shot\s+\d+\]\s*/i, "");
  return description ? `[Shot 1] ${description}` : "[Shot 1]";
}

function referenceLabel(shot: FirstPersonShot, label: string) {
  return shot.references.find(reference => reference.label.trim() === label)?.label.trim() || label;
}

function buildReferenceInstruction(shot: FirstPersonShot) {
  const duration = shot.duration.toFixed(2);
  if (shot.generationMode === "I2VA") {
    return `For the target video, at 0.00 seconds into the target video, ${referenceLabel(shot, "<Picture 1>")} (from [Shot 1]) is fully referenced.`;
  }
  if (shot.generationMode === "FL2VA") {
    return `How the reference pictures align with the target video — ${referenceLabel(shot, "<Picture 1>")} (from [Shot 1]) aligns with the 0.00-second mark of the target video; ${referenceLabel(shot, "<Picture 2>")} (from [Shot 1]) aligns with the ${duration}-second mark of the target video.`;
  }
  if (shot.generationMode === "L2VA") {
    return `How the reference pictures align with the target video — ${referenceLabel(shot, "<Picture 1>")} (from [Shot 1]) aligns with the ${duration}-second mark of the target video.`;
  }
  return "";
}

function buildFirstPersonLocks(project: FirstPersonProjectSettings | undefined, povState: FirstPersonPovState | undefined, shot: FirstPersonShot) {
  const projectParts = project ? [
    project.protagonist.trim() ? `the player embodies ${cleanSentence(project.protagonist)}` : "the viewer embodies the unseen player character",
    project.eyeHeight.trim() ? `eye height ${cleanSentence(project.eyeHeight)}` : "",
    `handedness ${project.handedness}`,
    project.visibleBodyParts.trim() ? `visible body ${cleanSentence(project.visibleBodyParts)}` : "",
    project.playerOutfit.trim() ? `player outfit ${cleanSentence(project.playerOutfit)}` : "",
    project.cameraStyle.trim() ? `camera style ${cleanSentence(project.cameraStyle)}` : "",
    project.movementRules.trim() ? `movement rules ${cleanSentence(project.movementRules)}` : "",
  ].filter(Boolean).join("; ") : "the camera is anchored at the player's eyes";
  const povParts = povState ? [
    povState.eyeHeight.trim() ? `eye height ${cleanSentence(povState.eyeHeight)}` : "",
    povState.bodyState.trim() ? `body ${cleanSentence(povState.bodyState)}` : "",
    povState.facing.trim() ? `facing ${cleanSentence(povState.facing)}` : "",
    povState.hands.trim() ? `hands ${cleanSentence(povState.hands)}` : "",
    povState.heldItems.trim() ? `held items ${cleanSentence(povState.heldItems)}` : "",
    povState.knownFacts.trim() ? `known facts ${cleanSentence(povState.knownFacts)}` : "",
    povState.immediateGoal.trim() ? `immediate goal ${cleanSentence(povState.immediateGoal)}` : "",
    povState.spaceLayout.trim() ? `space layout ${cleanSentence(povState.spaceLayout)}` : "",
    povState.screenDirection.trim() ? `screen direction ${cleanSentence(povState.screenDirection)}` : "",
    povState.lightDirection.trim() ? `light direction ${cleanSentence(povState.lightDirection)}` : "",
  ].filter(Boolean).join("; ") : "";
  const camera = shot.cameraMotion.trim() ? `Camera movement: ${cleanSentence(shot.cameraMotion)}.` : "";
  const gaze = shot.gazeTarget.trim() ? `Gaze target: ${cleanSentence(shot.gazeTarget)}.` : "";
  const continuity = shot.continuity.trim() ? `Continuity: ${cleanSentence(shot.continuity)}.` : "";
  const referenceLock = project?.characterReferences.length
    ? `Reference sheets: ${project.characterReferences.map(reference => `${reference.name || reference.role} uses ${reference.sheetPath || "a four-view character sheet"}`).join("; ")}.`
    : "";
  return [
    `First-person POV lock: ${projectParts}. The camera stays at the player's eyes and remains caused by the player's body, head and gaze.`,
    povParts ? `Scene POV state: ${povParts}.` : "",
    camera,
    gaze,
    continuity,
    referenceLock,
  ].filter(Boolean).join(" ");
}

function retentionText(retention: FirstPersonReference["retention"]) {
  if (retention === "partiallyPreserved") return "partially_preserved";
  if (retention === "reference") return "reference";
  return "fully_preserved";
}

function composeReferenceSections(project: FirstPersonProjectSettings | undefined, povState: FirstPersonPovState | undefined, shot: FirstPersonShot) {
  const description = normalizeShotDescription(shot.prompt.integratedMultimodalDescription);
  const locks = buildFirstPersonLocks(project, povState, shot);
  const definitions = shot.references.map((reference, index) => {
    const role = reference.role === "character" ? "character identity" : reference.role === "environment" ? "environment" : reference.role;
    const detail = reference.description.trim() || `the ${role} asset referenced by this label`;
    return `<Subject ${index + 1}> is ${detail}, derived from ${reference.label.trim()}. It supplies ${role} continuity to the target video.`;
  }).join("\n");
  const retention = shot.references.map((reference, index) => {
    const detail = reference.retention === "reference" ? "reference only; preserve the stated property and keep unrelated content unchanged" : reference.retention === "partiallyPreserved" ? "partially preserved according to the stated reference description" : "fully preserved according to the stated reference description";
    return `<Subject ${index + 1}> (appears in [Shot 1], from ${reference.label.trim()}): ${retentionText(reference.retention)} - ${detail}.`;
  }).join("\n");
  const summary = `[reference generation] The target video is a ${shot.duration.toFixed(2)}-second first-person POV shot titled "${shot.title || "Untitled shot"}". ${shot.references.map((reference, index) => `<Subject ${index + 1}> from ${reference.label.trim()}`).join(", ")} anchor character, environment, prop or style continuity. The camera remains at the player's eyes throughout.`;
  const detailed = [description, locks, shot.action.trim() ? `Player action: ${cleanSentence(shot.action)}.` : ""].filter(Boolean).join(" ");
  return [
    "subject_definitions:",
    definitions,
    "",
    "summary:",
    summary,
    "",
    "retention_analysis:",
    retention,
    "",
    "detailed_description:",
    detailed,
  ].join("\n");
}

export function composeFirstPersonH3Prompt(
  project: FirstPersonProjectSettings | undefined,
  povState: FirstPersonPovState | undefined,
  shot: FirstPersonShot,
) {
  const description = normalizeShotDescription(shot.prompt.integratedMultimodalDescription);
  const action = shot.action.trim() ? `Player action: ${cleanSentence(shot.action)}.` : "";
  const integrated = [description, action, buildFirstPersonLocks(project, povState, shot)]
    .filter(Boolean)
    .join(" ");
  const audioLock = project?.audioPerspective.trim() ? ` First-person audio lock: ${cleanSentence(project.audioPerspective)}.` : "";
  const soundscape = `${sentence(shot.prompt.overallSoundscape, "Natural first-person ambience, body movement and spatially grounded action sound.")}${audioLock}`.trim();
  const music = shot.prompt.nonDiegeticMusic.trim() || "N/A";

  if (shot.generationMode === "Ref2VA") {
    return [
      composeReferenceSections(project, povState, shot),
      "",
      "overall_soundscape:",
      soundscape,
      "",
      "non_diegetic_music:",
      music,
    ].join("\n");
  }

  const instruction = buildReferenceInstruction(shot);
  return [
    ...(instruction ? [instruction, ""] : []),
    `integrated_multimodal_description: ${integrated}`,
    "",
    `overall_soundscape: ${soundscape}`,
    "",
    `non_diegetic_music: ${music}`,
  ].join("\n");
}

const defaultFirstPersonBreaks = [
  "third-person",
  "third person",
  "over-the-shoulder",
  "reverse shot",
  "reverse angle",
  "objective shot",
  "camera orbits the player",
  "shows the player from behind",
  "第三人称",
  "反打",
  "过肩",
  "客观机位",
];

const h3ReferenceLabelPattern = /^<(Picture|Video|Audio) ([1-9]\d*)>$/;

function requiredPictureLabels(mode: FirstPersonShot["generationMode"]) {
  if (mode === "I2VA" || mode === "L2VA") return ["<Picture 1>"];
  if (mode === "FL2VA") return ["<Picture 1>", "<Picture 2>"];
  return [];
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
  const connectorTargetIds = new Set(project.scenes.flatMap(scene => getSceneTargets(scene)));

  if (!project.firstPerson) {
    errors.push({ code: "firstPersonMissing", level: "error", message: "缺少第一人称项目制作契约" });
  } else {
    if (!project.firstPerson.protagonist.trim()) errors.push({ code: "firstPersonProtagonist", level: "error", message: "第一人称契约缺少玩家角色说明" });
    if (!project.firstPerson.eyeHeight.trim()) errors.push({ code: "firstPersonEyeHeight", level: "error", message: "第一人称契约缺少眼睛高度" });
    if (!project.firstPerson.cameraStyle.trim()) errors.push({ code: "firstPersonCameraStyle", level: "error", message: "第一人称契约缺少相机风格" });
    if (!project.firstPerson.movementRules.trim()) errors.push({ code: "firstPersonMovement", level: "error", message: "第一人称契约缺少身体与头部运动规则" });
    if (!project.firstPerson.visibleBodyParts.trim()) errors.push({ code: "firstPersonVisibleBody", level: "error", message: "第一人称契约缺少可见身体部位规则" });
    if (!project.firstPerson.playerOutfit.trim()) errors.push({ code: "firstPersonPlayerOutfit", level: "error", message: "第一人称契约缺少玩家服装连续性规则" });
    if (!project.firstPerson.characterReferences.some(reference => reference.role === "player" && reference.sheetPath.trim())) errors.push({ code: "firstPersonPlayerReference", level: "error", message: "第一人称契约缺少玩家四视图或手部服装参考" });
    if (!project.firstPerson.characterReferences.some(reference => reference.role === "character" && reference.sheetPath.trim())) warnings.push({ code: "firstPersonCharacterReference", level: "warning", message: "尚未配置角色四视图参考，生成时容易出现人物形象漂移" });
    for (const reference of project.firstPerson.characterReferences) {
      if (!reference.name.trim() || !reference.sheetPath.trim()) errors.push({ code: "firstPersonReferenceIncomplete", level: "error", message: "第一人称参考的姓名和参考图路径不能为空" });
    }
    if (!project.firstPerson.audioPerspective.trim()) errors.push({ code: "firstPersonAudio", level: "error", message: "第一人称契约缺少听觉视角" });
  }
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
    if (!scene.povState) {
      errors.push({ code: "scenePovMissing", level: "error", message: "场景缺少第一人称世界状态", sceneId: scene.id });
    } else {
      if (!scene.povState.eyeHeight.trim()) errors.push({ code: "sceneEyeHeight", level: "error", message: "场景缺少眼睛高度", sceneId: scene.id });
      if (!scene.povState.bodyState.trim()) errors.push({ code: "sceneBodyState", level: "error", message: "场景缺少身体状态", sceneId: scene.id });
      if (!scene.povState.facing.trim()) errors.push({ code: "sceneFacing", level: "error", message: "场景缺少面向与空间关系", sceneId: scene.id });
      if (!scene.povState.hands.trim()) errors.push({ code: "sceneHands", level: "error", message: "场景缺少双手与持物状态", sceneId: scene.id });
      if (!scene.povState.immediateGoal.trim()) errors.push({ code: "sceneGoal", level: "error", message: "场景缺少玩家当前目标", sceneId: scene.id });
      if (!scene.povState.spaceLayout.trim()) errors.push({ code: "sceneSpaceLayout", level: "error", message: "场景缺少空间布局与人物站位", sceneId: scene.id });
      if (!scene.povState.screenDirection.trim()) errors.push({ code: "sceneScreenDirection", level: "error", message: "场景缺少屏幕方向与轴线", sceneId: scene.id });
      if (!scene.povState.lightDirection.trim()) errors.push({ code: "sceneLightDirection", level: "error", message: "场景缺少主光方向", sceneId: scene.id });
      if (connectorTargetIds.has(scene.id) && !scene.povState.entryAnchor.trim()) errors.push({ code: "sceneEntryAnchor", level: "error", message: "被连接器指向的场景缺少入口锚点镜头", sceneId: scene.id });
      if ((scene.nextSceneId || scene.choices.length) && !scene.povState.exitAnchor.trim()) errors.push({ code: "sceneExitAnchor", level: "error", message: "带出口连接器的场景缺少出口锚点镜头", sceneId: scene.id });
    }
    const generatedClipCount = scene.clips.filter(clip => clip.sourceNodeId).length;
    if (generatedClipCount && scene.shots.length !== scene.clips.length) {
      errors.push({ code: "shotCountMismatch", level: "error", message: `场景有 ${scene.clips.length} 个视频片段，但分镜提示词为 ${scene.shots.length} 个；必须一一对应`, sceneId: scene.id });
    } else if (!generatedClipCount && scene.shots.length !== scene.clips.length) {
      warnings.push({ code: "shotCountMismatch", level: "warning", message: "分镜提示词数量与场景片段数量不一致", sceneId: scene.id });
    }
    const forbidden = [...defaultFirstPersonBreaks, ...(project.firstPerson?.forbiddenBreaks ?? [])].map(item => item.trim().toLowerCase()).filter(Boolean);
    for (const shot of scene.shots) {
      const shotName = shot.title || shot.id;
      const description = shot.prompt.integratedMultimodalDescription.trim();
      if (!description) errors.push({ code: "shotPromptMissing", level: "error", message: `分镜“${shotName}”缺少 integrated_multimodal_description`, sceneId: scene.id });
      if (/<d(?:\s|>)/i.test(`${description} ${shot.prompt.overallSoundscape}`)) errors.push({ code: "shotDialogueTag", level: "error", message: `分镜“${shotName}”把对白写进了 H3 画面提示词；台词应放入独立台词字段并用于后期配音`, sceneId: scene.id });
      const negativeWord = description.match(/\b(no|not|never|avoid|without|forbidden)\b/i);
      if (negativeWord) errors.push({ code: "shotNegativePrompt", level: "error", message: `分镜“${shotName}”包含负面提示词 ${negativeWord[0]}；H3 只接受正向画面与声音描述`, sceneId: scene.id });
      for (const line of shot.dialogue ?? []) {
        if (line.line.trim() && !line.speaker.trim()) errors.push({ code: "shotDialogueSpeaker", level: "error", message: `分镜“${shotName}”的台词缺少说话者`, sceneId: scene.id });
      }
      if (!/(?:^|[^a-z])(POV|first[- ]person|first person|eye[- ]level)(?:[^a-z]|$)/i.test(description)) {
        errors.push({ code: "shotPovMissing", level: "error", message: `分镜“${shotName}”没有明确第一人称 POV`, sceneId: scene.id });
      }
      if (shot.duration < 4 || shot.duration > 15) errors.push({ code: "shotDuration", level: "error", message: `分镜“${shotName}”时长必须为 4–15 秒`, sceneId: scene.id });
      if (!shot.prompt.overallSoundscape.trim()) errors.push({ code: "shotSoundscapeMissing", level: "error", message: `分镜“${shotName}”缺少整体声音环境`, sceneId: scene.id });
      if (!shot.action.trim()) errors.push({ code: "shotActionMissing", level: "error", message: `分镜“${shotName}”缺少玩家动作`, sceneId: scene.id });
      if (!shot.gazeTarget.trim()) errors.push({ code: "shotGazeMissing", level: "error", message: `分镜“${shotName}”缺少视线目标`, sceneId: scene.id });
      if (!shot.continuity.trim()) errors.push({ code: "shotContinuityMissing", level: "error", message: `分镜“${shotName}”缺少连续性说明`, sceneId: scene.id });
      const shotNumbers = [...description.matchAll(/\[Shot\s+(\d+)\]/gi)].map(match => Number(match[1]));
      if (shotNumbers.some(number => number !== 1)) errors.push({ code: "shotTimelineNumber", level: "error", message: `分镜“${shotName}”是单片段提示词，只能使用 [Shot 1]`, sceneId: scene.id });
      const referenceLabels = shot.references.map(reference => reference.label.trim());
      const invalidReference = shot.references.find(reference => !h3ReferenceLabelPattern.test(reference.label.trim()));
      if (invalidReference) errors.push({ code: "shotReferenceLabel", level: "error", message: `分镜“${shotName}”的参考标签格式无效：${invalidReference.label}；应为 <Picture 1>、<Video 1> 或 <Audio 1>`, sceneId: scene.id });
      if (new Set(referenceLabels).size !== referenceLabels.length) errors.push({ code: "shotReferenceDuplicate", level: "error", message: `分镜“${shotName}”存在重复参考标签`, sceneId: scene.id });
      if (shot.generationMode === "T2VA" && shot.references.length) {
        errors.push({ code: "shotReferenceUnexpected", level: "error", message: `分镜“${shotName}”使用 T2VA，不应声明参考素材；需要参考时请改用 I2VA、FL2VA、L2VA 或 Ref2VA`, sceneId: scene.id });
      }
      if (shot.generationMode !== "T2VA" && shot.generationMode !== "Ref2VA") {
        const required = requiredPictureLabels(shot.generationMode);
        for (const label of required) {
          if (!referenceLabels.includes(label)) errors.push({ code: "shotReferenceMissing", level: "error", message: `分镜“${shotName}”使用 ${shot.generationMode}，缺少参考标签 ${label}`, sceneId: scene.id });
        }
        const unexpected = referenceLabels.filter(label => !required.includes(label));
        if (unexpected.length) errors.push({ code: "shotReferenceUnexpected", level: "error", message: `分镜“${shotName}”使用 ${shot.generationMode}，只允许 ${required.join("、")}；发现 ${unexpected.join("、")}`, sceneId: scene.id });
      }
      if (shot.generationMode === "Ref2VA") {
        if (!shot.references.length) errors.push({ code: "shotReferenceMissing", level: "error", message: `分镜“${shotName}”使用 Ref2VA，至少需要一个参考素材标签`, sceneId: scene.id });
        for (const reference of shot.references) {
          if (!reference.description.trim()) errors.push({ code: "shotReferenceDescription", level: "error", message: `分镜“${shotName}”的参考 ${reference.label} 缺少内容说明`, sceneId: scene.id });
        }
      }
      const broken = forbidden.find(phrase => description.toLowerCase().includes(phrase) || shot.action.toLowerCase().includes(phrase));
      if (broken) errors.push({ code: "shotPovBreak", level: "error", message: `分镜“${shotName}”包含破坏第一人称视角的表述：${broken}`, sceneId: scene.id });
    }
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
