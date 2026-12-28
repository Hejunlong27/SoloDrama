import { randomUUID } from "node:crypto";
import { dirname } from "node:path";
import { lstat, mkdir, realpath, stat } from "@solodrama/file";
import type { AuthIdentity } from "@solodrama/multi-tenant-auth";
import type { GeneratedMedia, MediaGenerationRequest } from "@solodrama/tools-scaffold/runtime";
import { buildImagePromptPreset, normalizeVideoTaskDuration, propReferenceComposition, isManagedTimelineVideo, resolveGenerationExecutionStatus, resolveVideoModelCapability, sceneReferenceComposition, stripLegacyComposition, type GenerationExecutionStatus, type VideoModelCapability } from "@solodrama/production";
import type { ComicAudioClip, ProductionAsset, ProductionCharacter, ProductionDocument, ProductionGenerationJob, ProductionShot, ShotTake } from "@solodrama/production";
import { loadProduction, mutateProduction } from "./store";
import { applyProjectStyle, readProductionProjectContext } from "./projectContext";
import { resolveWorkspacePath } from "@/utils/workspace/files";
import { cancel as cancelMediaTasks, start as startMediaTask, status as mediaTaskStatus } from "@/utils/media/tasks";
import { createWorkspaceFfmpeg } from "@/utils/ffmpeg";
import { resolveProductionVideoCapability } from "./modelCapabilities";

export type ProductionGenerationInput = {
  targetType: "shot" | "storyboard" | "storyboardSheet" | "shotImage" | "blocking" | "comicPanelImage" | "comicVoice" | "characterReference" | "locationReference" | "propReference" | "voice" | "voiceDesign" | "videoDubbing" | "music" | "sfx";
  targetId: string;
  variantId?: string;
  mediaType: "image" | "video" | "audio";
  providerId: string;
  modelId: string;
  prompt?: string;
  negativePrompt?: string;
  referenceAssetIds?: string[];
  videoGroupShotIds?: string[];
  firstFrameAssetId?: string;
  lastFrameAssetId?: string;
  workflowId?: string;
  workflowVersion?: number;
  instanceId?: string;
  ratio?: string;
  size?: string;
  resolution?: string;
  duration?: number;
  voice?: string;
  speed?: number;
  language?: string;
  emotion?: string;
  instructions?: string;
  format?: string;
  continueFromPreviousShot?: boolean;
  other?: Record<string, unknown>;
};

export type ProductionGenerationBudgetContext = {
  operationType?: "productionMedia" | "episodeVideo";
  batchId?: string;
  batchItemId?: string;
  episodeId?: string;
  episodeVideoJobId?: string;
  attemptId?: string;
};
export type PreparedProductionGeneration = {
  input: ProductionGenerationInput;
  prompt: string;
  request: MediaGenerationRequest;
  referenceAssetIds: string[];
  videoCapability?: VideoModelCapability;
};

type TaskSnapshot = {
  taskId: string;
  state: string;
  submissionState?: string;
  resumable?: boolean;
  result?: { code: number; data: GeneratedMedia[] | null; message: string };
};
type TerminalGenerationExecutionStatus = Exclude<GenerationExecutionStatus, "queued" | "generating">;
function terminalTaskStatus(task: TaskSnapshot): TerminalGenerationExecutionStatus | undefined {
  if (task.state === "succeeded") return task.result?.data?.length ? "completed" : "failed";
  if (task.state === "cancelled") return "cancelled";
  if (task.state === "timeout") return "timeout";
  if (task.state === "interrupted" && task.resumable === false) return "interrupted";
  if (task.state === "failed") return "failed";
  return undefined;
}
function terminalTaskMessage(task: TaskSnapshot, status: TerminalGenerationExecutionStatus) {
  if (status === "cancelled") return task.result?.message ?? "生成已取消";
  if (status === "interrupted") return task.result?.message ?? "任务中断，未能确认结果";
  if (status === "timeout") return task.result?.message ?? "任务执行超时";
  return task.result?.message ?? "生成失败或任务记录不存在";
}

function invalid(message: string, status = 400): never {
  throw Object.assign(new Error(message), { status });
}

function allShots(document: ProductionDocument) {
  return document.episodes.flatMap(episode => episode.scenes.flatMap(scene => scene.shots));
}

function safeFilePart(value: string, fallback: string) {
  const safe = value.normalize("NFKC").replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").replace(/\s+/g, " ").trim().replace(/[. ]+$/g, "").slice(0, 80);
  return safe || fallback;
}
function fileTimestamp() {
  const date = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}
function productionVideoOutputBase(document: ProductionDocument, shot: ProductionShot, takeNumber: number) {
  const episode = document.episodes.find(item => item.scenes.some(scene => scene.shots.some(candidate => candidate.id === shot.id)));
  const prompt = shot.h3VideoPrompt || shot.happywanVideoPrompt || shot.videoPrompt || "";
  const match = prompt.match(/^(G\d+)｜对应镜(\d+)-(\d+)镜｜/);
  const group = match?.[1] || `G${String(shot.number).padStart(2, "0")}`;
  const start = Number(match?.[2] || shot.number);
  const end = Number(match?.[3] || shot.number);
  const range = `${String(start).padStart(2, "0")}-${String(end).padStart(2, "0")}`;
  return [
    safeFilePart(document.name, "未命名短剧"),
    `第${String(episode?.number ?? 0).padStart(3, "0")}集`,
    safeFilePart(group, "未分组"),
    `分段${range}`,
    `Take${String(takeNumber).padStart(2, "0")}`,
    fileTimestamp(),
  ].join("_");
}
function locateShot(document: ProductionDocument, shotId: string) {
  return allShots(document).find(item => item.id === shotId);
}

function locateComicPanel(document: ProductionDocument, panelId: string) {
  for (const chapter of document.comic?.chapters ?? []) {
    for (const page of chapter.pages) {
      const panel = page.panels.find(item => item.id === panelId);
      if (panel) return { chapter, page, panel };
    }
  }
  return undefined;
}

function locateComicBubble(document: ProductionDocument, bubbleId: string) {
  for (const chapter of document.comic?.chapters ?? []) {
    for (const page of chapter.pages) {
      for (const panel of page.panels) {
        const bubble = panel.bubbles.find(item => item.id === bubbleId);
        if (bubble) return { chapter, page, panel, bubble };
      }
    }
  }
  return undefined;
}

function comicPanelReferenceAssets(document: ProductionDocument, panelId: string) {
  const target = locateComicPanel(document, panelId);
  if (!target) return [];
  const { panel } = target;
  const characterAssets = panel.characterIds.flatMap(id => {
    const character = document.characters.find(item => item.id === id);
    const assetId = character?.masterImageAssetId ?? character?.referenceImages[0]?.assetId;
    return assetId ? [assetId] : [];
  });
  const location = panel.locationId ? document.locations.find(item => item.id === panel.locationId) : undefined;
  const locationAssetId = location?.masterImageAssetId ?? location?.referenceImages[0]?.assetId;
  const propAssets = panel.propIds.flatMap(id => {
    const prop = document.props.find(item => item.id === id);
    const assetId = prop?.masterImageAssetId ?? prop?.referenceImages[0]?.assetId;
    return assetId ? [assetId] : [];
  });
  return referenceAssets(document, [
    ...(panel.imageAssetId ? [panel.imageAssetId] : []),
    ...(locationAssetId ? [locationAssetId] : []),
    ...characterAssets,
    ...propAssets,
  ]).slice(0, maxShotReferences);
}

function variantEntity(document: ProductionDocument, input: ProductionGenerationInput) {
  if (input.targetType === "characterReference") return document.characters.find(item => item.id === input.targetId);
  if (input.targetType === "locationReference") return document.locations.find(item => item.id === input.targetId);
  if (input.targetType === "propReference") return document.props.find(item => item.id === input.targetId);
  return undefined;
}

function targetVariant(document: ProductionDocument, input: ProductionGenerationInput) {
  if (!input.variantId) return undefined;
  return variantEntity(document, input)?.variants?.find(item => item.id === input.variantId);
}

function referenceAssets(document: ProductionDocument, ids: string[]) {
  return ids.flatMap(id => {
    const asset = document.assets.find(item => item.id === id);
    return asset?.type === "image" ? [asset] : [];
  });
}

const maxShotReferences = 6;

function normalizeReferenceText(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}
function preferredCharacterAssetId(character: ProductionCharacter, shot: ProductionShot) {
  const context = normalizeReferenceText([shot.h3VideoPrompt, shot.videoPrompt, shot.description, shot.action, shot.positions, shot.expressions].filter(Boolean).join(" "));
  const candidates = [
    ...(character.variants ?? []).flatMap(variant => variant.assetId ? [{ assetId: variant.assetId, name: variant.name, prompt: variant.prompt }] : []),
    ...character.clothingVersions.flatMap(version => version.assetIds.map(assetId => ({ assetId, name: version.name, prompt: version.description }))),
  ];
  const scored = candidates.map(candidate => {
    const shortName = candidate.name.replace(character.name, "").replace(/^[_\s·・-]+/, "");
    const tokens = [shortName, candidate.name, candidate.prompt].map(normalizeReferenceText).filter(token => token.length >= 2);
    const score = Math.max(0, ...tokens.map(token => context.includes(token) ? token.length * 10 : 0), ...tokens.flatMap(token => token.match(/[\p{Script=Han}]{2,8}/gu) ?? []).map(token => context.includes(token) ? token.length : 0));
    return { ...candidate, score };
  }).sort((left, right) => right.score - left.score);
  return scored[0]?.score ? scored[0].assetId : character.masterImageAssetId ?? character.referenceImages[0]?.assetId;
}
export function shotReferenceAssets(document: ProductionDocument, shot: ProductionShot, limit = maxShotReferences) {
  const scene = document.episodes.flatMap(episode => episode.scenes).find(item => item.id === shot.sceneId);
  const characterAssets = shot.characterIds.flatMap(id => {
    const character = document.characters.find(item => item.id === id);
    if (!character) return [];
    const preferred = preferredCharacterAssetId(character, shot);
    return preferred ? [preferred] : character.referenceImages
      .filter(reference => ["sheet", "fourview", "turnaround", "charactersheet", "board"].includes(reference.kind.toLowerCase()))
      .map(reference => reference.assetId);
  });
  const locationAssets = scene?.locationId ? document.locations.find(item => item.id === scene.locationId)?.referenceImages.map(item => item.assetId) ?? [] : [];
  const propAssets = shot.propIds.flatMap(id => document.props.find(item => item.id === id)?.referenceImages ?? []).map(item => item.assetId);
  return referenceAssets(document, [...locationAssets, ...characterAssets, ...propAssets]).slice(0, limit);
}
function storyboardSheetShots(document: ProductionDocument, sheetId: string) {
  const sheet = document.storyboardSheets.find(item => item.id === sheetId) ?? invalid("分镜总图不存在", 404);
  const episode = document.episodes.find(item => item.id === sheet.episodeId) ?? invalid("分集不存在", 404);
  const shots = episode.scenes
    .slice()
    .sort((left, right) => left.number - right.number)
    .flatMap(scene => scene.shots.slice().sort((left, right) => left.number - right.number));
  return { sheet, episode, shots: sheet.shotIds.flatMap(id => shots.find(shot => shot.id === id) ?? []) };
}
function promptFor(document: ProductionDocument, input: ProductionGenerationInput, videoCapability?: VideoModelCapability) {
  if (input.prompt?.trim()) return input.prompt.trim();
  if (input.variantId) {
    const variant = targetVariant(document, input) ?? invalid("资产变体不存在", 404);
    if (variant.prompt.trim()) return variant.prompt.trim();
  }
  if (input.targetType === "storyboardSheet") {
    const { sheet, episode, shots } = storyboardSheetShots(document, input.targetId);
    const cells = Array.from({ length: 25 }, (_, index) => {
      const shot = shots[index];
      if (!shot) return `第${index + 1}格：留白占位，不要添加人物、文字或标记`;
      const scene = episode.scenes.find(item => item.id === shot.sceneId);
      const characterNames = shot.characterIds.flatMap(id => document.characters.find(character => character.id === id)?.name ?? []);
      const locationName = scene?.locationId ? document.locations.find(location => location.id === scene.locationId)?.name : undefined;
      const content = [
        characterNames.length ? `角色：${characterNames.join("、")}` : "",
        locationName ? `场景：${locationName}` : "",
        shot.description, shot.action, shot.positions, shot.expressions, shot.firstFramePrompt, shot.videoPrompt,
      ].filter(Boolean).join("；");
      return `第${index + 1}格（第${Math.floor(index / 5) + 1}行第${index % 5 + 1}列）：${content || shot.title || `镜头${shot.number}`}`;
    });
    return [
      `生成一张严谨的4K电影分镜总图，分集《${sheet.index === 1 ? "本集" : `第${sheet.index}组分镜`}》，严格为5列×5行共25个等宽等高画幅。`,
      "画布必须被25个连续画幅完全填满；禁止外边距、禁止格间留白、禁止分隔线、禁止标题、禁止编号文字、禁止字幕、禁止水印。",
      "25格必须保持同一项目画风、同一角色外貌、同一服装逻辑和同一场景空间关系；按从左到右、从上到下的顺序对应镜头。",
      ...cells,
    ].join("\n");
  }
  if (input.targetType === "comicVoice") {
    const target = locateComicBubble(document, input.targetId) ?? invalid("漫画画格文本不存在", 404);
    const text = target.bubble.text.trim();
    if (!text) invalid("画格文本为空，不能生成配音", 400);
    return target.bubble.kind === "sfx" ? "拟声音效：" + text : text;
  }
  if (input.targetType === "comicPanelImage") {
    const target = locateComicPanel(document, input.targetId) ?? invalid("漫画画格不存在", 404);
    const { panel } = target;
    const characterNames = panel.characterIds.flatMap(id => document.characters.find(item => item.id === id)?.name ?? []);
    const locationName = panel.locationId ? document.locations.find(item => item.id === panel.locationId)?.name : undefined;
    const propNames = panel.propIds.flatMap(id => document.props.find(item => item.id === id)?.name ?? []);
    const bubbleText = panel.bubbles.map(item => item.text.trim()).filter(Boolean);
    return panel.prompt.trim() || [
      panel.description,
      characterNames.length ? `角色：${characterNames.join("、")}` : "",
      locationName ? `场景：${locationName}` : "",
      propNames.length ? `道具：${propNames.join("、")}` : "",
      bubbleText.length ? `画格文本：${bubbleText.join("；")}` : "",
    ].filter(Boolean).join("\n") || invalid("画格缺少画面描述或提示词", 400);
  }
  if (input.targetType === "videoDubbing") {
    if (!document.assets.some(item => item.id === input.targetId && item.type === "video")) invalid("视频素材不存在", 404);
    return input.prompt?.trim() || invalid("视频配音需要台词或旁白文本", 400);
  }
  if (["shot", "storyboard", "shotImage", "blocking", "voice"].includes(input.targetType)) {
    const shot = locateShot(document, input.targetId) ?? invalid("镜头不存在", 404);
    if (input.targetType === "voice") return shot.dialogue.trim() || invalid("镜头没有可配音的对白");
    if (input.targetType === "storyboard") return [shot.description, shot.positions, shot.expressions, shot.firstFramePrompt].filter(Boolean).join("\n");
    if (input.targetType === "shotImage") return [shot.firstFramePrompt, shot.description, shot.positions, shot.expressions].filter(Boolean).join("\n");
    if (input.targetType === "blocking") return ["俯视站位图，平面构图", shot.positions, shot.action, shot.description].filter(Boolean).join("\n");
    if (input.mediaType === "video") {
      const capability = videoCapability ?? resolveVideoModelCapability(input);
      if (capability.family === "happywan") {
        const happyWanPrompt = shot.happywanVideoPrompt?.trim();
        if (!happyWanPrompt) invalid(`镜头${shot.number}缺少 HappyWan 多镜合生提示词，请先按 HappyWan 重写当前视频任务组`, 400);
        return happyWanPrompt;
      }
      const activeMode = shot.generationOptions?.videoPromptMode;
      if (capability.family === "h3") {
        if (shot.h3VideoPrompt?.trim()) return [shot.h3VideoPrompt, shot.description, shot.action, shot.positions, shot.expressions, shot.dialogue].filter(Boolean).join("\n");
        if (activeMode === "happywan" || activeMode === "general") invalid(`镜头${shot.number}当前没有 H3 提示词，请先按 H3 重写，不能复用 ${activeMode === "happywan" ? "HappyWan" : "通用"}提示词`, 400);
        return [shot.videoPrompt, shot.description, shot.action, shot.positions, shot.expressions, shot.dialogue].filter(Boolean).join("\n");
      }
      if (activeMode && activeMode !== "general") invalid(`镜头${shot.number}当前提示词属于 ${activeMode === "h3" ? "H3" : "HappyWan"} 模式，请先按通用模型重写提示词`, 400);
      return [shot.videoPrompt, shot.description, shot.action, shot.positions, shot.expressions, shot.dialogue].filter(Boolean).join("\n");
    }
    return [shot.firstFramePrompt, shot.description, shot.positions, shot.expressions].filter(Boolean).join("\n");
  }
  if (input.targetType === "voiceDesign") {
    const character = document.characters.find(entry => entry.id === input.targetId) ?? invalid("角色不存在", 404);
    return input.prompt?.trim() || `${character.name}的角色音色试听`;
  }
  if (input.targetType === "characterReference") {
    const item = document.characters.find(entry => entry.id === input.targetId) ?? invalid("角色不存在", 404);
    const appearance = stripLegacyComposition(item.imagePrompt || [item.visualDescription, item.appearance, item.visualProfile.face, item.visualProfile.hair, item.visualProfile.body, item.visualProfile.style].filter(Boolean).join("；"));
    const outfit = stripLegacyComposition(item.clothingVersions.find(version => version.confirmed)?.description
      || item.clothingVersions[0]?.description
      || item.visualProfile.style);
    return buildImagePromptPreset("fourView", {
      subjectName: item.name,
      appearance,
      outfit,
      notes: stripLegacyComposition(item.description),
    });
  }
  if (input.targetType === "locationReference") {
    const item = document.locations.find(entry => entry.id === input.targetId) ?? invalid("场景不存在", 404);
    return [stripLegacyComposition(item.imagePrompt || [item.description, item.spatialStructure, item.lighting, item.colorPalette, item.timeOfDay, item.atmosphere].filter(Boolean).join("\n") || item.name), sceneReferenceComposition].join("\n");
  }
  if (input.targetType === "propReference") {
    const item = document.props.find(entry => entry.id === input.targetId) ?? invalid("道具不存在", 404);
    return [stripLegacyComposition(item.imagePrompt || item.description || item.name), propReferenceComposition].join("\n");
  }
  return "生成短剧制作素材";
}

function generationRequest(document: ProductionDocument, input: ProductionGenerationInput, prompt: string, videoCapability?: VideoModelCapability) {
  const capability = input.mediaType === "video" ? (videoCapability ?? resolveVideoModelCapability(input)) : undefined;
  const referenceLimit = capability?.maxImageReferences ?? maxShotReferences;
  const variant = targetVariant(document, input);
  const entity = variantEntity(document, input);
  const masterAssetId = variant ? entity?.masterImageAssetId ?? entity?.referenceImages[0]?.assetId : undefined;
  const explicit = referenceAssets(document, [
    ...(masterAssetId ? [masterAssetId] : []),
    ...(input.referenceAssetIds ?? []),
    ...(capability?.family === "happywan" ? [] : (input.firstFrameAssetId ? [input.firstFrameAssetId] : [])),
    ...(capability?.family === "happywan" ? [] : (input.lastFrameAssetId ? [input.lastFrameAssetId] : [])),
  ]);
  const automatic = input.targetType === "comicPanelImage"
    ? comicPanelReferenceAssets(document, input.targetId)
    : ["shot", "storyboard", "voice"].includes(input.targetType)
      ? shotReferenceAssets(document, locateShot(document, input.targetId)!, referenceLimit) : [];
  const images = [...explicit, ...automatic].filter((asset, index, list) => list.findIndex(item => item.id === asset.id) === index).slice(0, referenceLimit);
  const firstFrame = capability?.family === "happywan" ? undefined : images.find(item => item.id === input.firstFrameAssetId);
  const lastFrame = capability?.family === "happywan" ? undefined : images.find(item => item.id === input.lastFrameAssetId);
  const duration = capability?.family === "happywan" && input.duration !== undefined
    ? normalizeVideoTaskDuration(input.duration, capability)
    : input.duration;
  const request: MediaGenerationRequest = {
    providerId: input.providerId,
    modelId: input.modelId,
    prompt,
    outputDirectory: `assets/production/${input.targetType}`,
    ...(input.ratio ? { ratio: input.ratio } : {}),
    ...(input.size ? { size: input.size } : {}),
    ...(input.resolution ? { resolution: input.resolution } : {}),
    ...(duration ? { duration } : {}),
    ...(input.voice ? { voice: input.voice } : {}),
    ...(input.speed ? { speed: input.speed } : {}),
    ...(input.language ? { language: input.language } : {}),
    ...(input.format ? { format: input.format } : {}),
    ...(images.length ? { images: images.map(item => ({ path: item.path, mimeType: item.mimeType })) } : {}),
    ...(input.mediaType === "video" && images.length ? { referenceOrder: images.map((_item, index) => ({ type: "image" as const, index })) } : {}),
    ...(input.mediaType === "video" && firstFrame ? { firstFrame: { path: firstFrame.path, mimeType: firstFrame.mimeType } } : {}),
    ...(input.mediaType === "video" && lastFrame ? { lastFrame: { path: lastFrame.path, mimeType: lastFrame.mimeType } } : {}),
    other: {
      ...(input.other ?? {}),
      ...(input.negativePrompt ? { negativePrompt: input.negativePrompt } : {}),
      ...(input.workflowId ? { workflowId: input.workflowId } : {}),
      ...(input.workflowVersion ? { workflowVersion: input.workflowVersion } : {}),
      ...(input.instanceId ? { instanceId: input.instanceId } : {}),
      ...(input.emotion ? { emotion: input.emotion } : {}),
      ...(input.instructions ? { instructions: input.instructions } : {}),
      productionTarget: { type: input.targetType, id: input.targetId },
    },
  };
  return { request, referenceAssetIds: images.map(item => item.id) };
}

export async function prepareProductionGeneration(cwd: string, document: ProductionDocument, input: ProductionGenerationInput): Promise<PreparedProductionGeneration> {
  const videoCapability = input.mediaType === "video" ? await resolveProductionVideoCapability(input) : undefined;
  if (videoCapability?.family === "happywan") {
    if (input.continueFromPreviousShot) invalid("HappyWan 使用多镜合生提示词完成组内衔接，不使用 H3 尾帧续接模式", 400);
    if (input.duration !== undefined && (input.duration < 2 || input.duration > videoCapability.maxDurationSeconds)) {
      invalid(`HappyWan 单个视频任务时长必须在 2–${videoCapability.maxDurationSeconds} 秒之间`, 400);
    }
  }
  const root = await realpath(cwd);
  const project = await readProductionProjectContext(root, document);
  const voiceDesignCharacter = input.targetType === "voiceDesign"
    ? document.characters.find(item => item.id === input.targetId) : undefined;
  const voiceDesignInstructions = input.targetType === "voiceDesign"
    ? [voiceDesignCharacter?.voice.designPrompt, voiceDesignCharacter?.visualDescription, voiceDesignCharacter?.personality, input.instructions, input.emotion].filter(Boolean).join("\n")
    : "";
  const effectiveInput = input.targetType === "voiceDesign"
    ? {
        ...input,
        ...(!input.prompt?.trim() && voiceDesignCharacter?.voice.previewText?.trim() ? { prompt: voiceDesignCharacter.voice.previewText.trim() } : {}),
        ...(voiceDesignInstructions ? { instructions: voiceDesignInstructions } : {}),
      }
    : input;
  const basePrompt = promptFor(document, effectiveInput, videoCapability);
  const prompt = input.mediaType === "audio" ? basePrompt : applyProjectStyle(basePrompt, project.stylePrompt);
  const { request, referenceAssetIds } = generationRequest(document, effectiveInput, prompt, videoCapability);
  return { input: effectiveInput, prompt, request, referenceAssetIds, videoCapability };
}

export async function extractPreviousTailFrame(root: string, document: ProductionDocument, shotId: string) {
  const shots = allShots(document);
  const index = shots.findIndex(shot => shot.id === shotId);
  if (index <= 0) invalid("当前镜头没有可续接的上一个镜头", 409);
  const previous = shots[index - 1]!;
  const take = previous.takes.find(item => item.id === previous.selectedTakeId) ?? invalid("上一个镜头还没有正式 Take，不能尾帧续画", 409);
  const source = take.outputAssetId ? document.assets.find(item => item.id === take.outputAssetId) : undefined;
  if (source?.type !== "video") invalid("上一个正式 Take 不是视频素材，不能提取尾帧", 409);
  const relativePath = `assets/production/tailFrames/${take.id}.png`;
  const existing = document.assets.find(item => item.path === relativePath && item.type === "image");
  if (existing) return { asset: existing, previousShotId: previous.id, previousTakeId: take.id };
  const input = await resolveWorkspacePath(root, source.path);
  const output = await resolveWorkspacePath(root, relativePath, true);
  await mkdir(dirname(output.path), { recursive: true });
  const ffmpeg = await createWorkspaceFfmpeg(root);
  await new Promise<void>((resolve, reject) => {
    ffmpeg(input.path)
      .inputOptions(["-sseof", "-0.15"])
      .outputOptions(["-frames:v", "1", "-y"])
      .output(output.path)
      .on("end", () => resolve())
      .on("error", error => reject(error))
      .run();
  });
  const info = await stat(output.path).catch(() => null);
  if (!info?.isFile() || info.size <= 0) invalid("尾帧提取失败，没有生成图片", 500);
  return {
    asset: {
      id: randomUUID(), type: "image" as const, path: relativePath, mimeType: "image/png",
      name: `镜头${previous.number}-尾帧.png`, version: 1, confirmed: false, createdAt: Date.now(),
      metadata: { tailFrameFromAssetId: source.id, previousShotId: previous.id, previousTakeId: take.id },
    } satisfies ProductionAsset,
    previousShotId: previous.id,
    previousTakeId: take.id,
  };
}

export async function startProductionGeneration(cwd: string, expectedRevision: number, input: ProductionGenerationInput, owner?: AuthIdentity | null, budgetContext?: ProductionGenerationBudgetContext) {
  const document = await loadProduction(cwd);
  if (document.revision !== expectedRevision) invalid("制作数据已更新，请重新加载后生成", 409);
  const prepared = await prepareProductionGeneration(cwd, document, input);
  const { prompt, videoCapability } = prepared;
  let { request, referenceAssetIds } = prepared;
  const root = await realpath(cwd);
  const continuation = input.targetType === "shot" && input.mediaType === "video" && input.continueFromPreviousShot
    ? await extractPreviousTailFrame(root, document, input.targetId) : undefined;
  if (continuation) {
    const image = { path: continuation.asset.path, mimeType: continuation.asset.mimeType };
    request = { ...request, images: [...(request.images ?? []), image], firstFrame: image };
    referenceAssetIds = [...referenceAssetIds, continuation.asset.id];
  }
  const taskId = randomUUID();
  const itemId = randomUUID();
  const shot = ["shot", "storyboard", "shotImage", "blocking", "voice"].includes(input.targetType) ? locateShot(document, input.targetId) : undefined;
  if (["shot", "storyboard", "shotImage", "blocking", "voice"].includes(input.targetType) && !shot) invalid("镜头不存在", 404);
  if (input.targetType === "comicPanelImage" && input.mediaType !== "image") invalid("漫画画格只支持图片生成", 400);
  if (input.targetType === "comicPanelImage" && !locateComicPanel(document, input.targetId)) invalid("漫画画格不存在", 404);
  if (input.targetType === "comicVoice" && input.mediaType !== "audio") invalid("漫画配音只支持音频生成", 400);
  if (input.targetType === "comicVoice" && !locateComicBubble(document, input.targetId)) invalid("漫画画格文本不存在", 404);
  if (input.targetType === "videoDubbing" && input.mediaType !== "audio") invalid("视频配音只支持音频生成", 400);
  if (input.targetType === "videoDubbing" && !document.assets.some(item => item.id === input.targetId && item.type === "video")) invalid("视频素材不存在", 404);
  if (["characterReference", "voiceDesign"].includes(input.targetType) && !document.characters.some(item => item.id === input.targetId)) invalid("角色不存在", 404);
  if (input.targetType === "locationReference" && !document.locations.some(item => item.id === input.targetId)) invalid("场景不存在", 404);
  if (input.targetType === "propReference" && !document.props.some(item => item.id === input.targetId)) invalid("道具不存在", 404);
  if (input.targetType === "storyboardSheet" && !document.storyboardSheets.some(item => item.id === input.targetId)) invalid("分镜总图不存在", 404);
  if (input.variantId && !targetVariant(document, input)) invalid("资产变体不存在", 404);
  const episode = shot
    ? document.episodes.find(item => item.scenes.some(scene => scene.shots.some(candidate => candidate.id === shot.id)))
    : undefined;
  const budgetAttachment = {
    operationType: budgetContext?.operationType ?? "productionMedia" as const,
    ...(budgetContext?.batchId ? { batchId: budgetContext.batchId } : {}),
    ...(budgetContext?.batchItemId ? { batchItemId: budgetContext.batchItemId } : {}),
    ...(budgetContext?.episodeId || episode?.id ? { episodeId: budgetContext?.episodeId ?? episode!.id } : {}),
    ...(shot ? { shotId: shot.id } : {}),
    ...(budgetContext?.episodeVideoJobId ? { episodeVideoJobId: budgetContext.episodeVideoJobId } : {}),
    ...(shot ? { attemptId: budgetContext?.attemptId ?? itemId } : {}),
    ...(!shot ? { generationJobId: itemId } : {}),
    provider: input.providerId,
    model: input.modelId,
  };
  if (input.targetType === "shot") {
    const numbering = Math.max(0, ...shot!.takes.map(item => item.number)) + 1;
    if (input.mediaType === "video") request = { ...request, outputBaseName: productionVideoOutputBase(document, shot!, numbering) };
    const episodeShots = input.mediaType === "video"
      ? document.episodes.find(episode => episode.scenes.some(scene => scene.shots.some(item => item.id === shot!.id)))
          ?.scenes.flatMap(scene => scene.shots) ?? []
      : [];
    const requestedGroupShotIds = new Set([input.targetId, ...(input.videoGroupShotIds ?? [])]);
    const videoGroupShotIds = episodeShots.filter(item => requestedGroupShotIds.has(item.id)).map(item => item.id);
    const take: ShotTake = {
      id: itemId, shotId: shot!.id, number: numbering, status: "generating", executionStatus: "generating", selected: false, taskId,
      ...(videoGroupShotIds.length ? { videoGroupShotIds } : {}),
      ...(input.workflowId ? { workflowId: input.workflowId } : {}), ...(input.workflowVersion ? { workflowVersion: input.workflowVersion } : {}),
      providerId: input.providerId, modelId: input.modelId, ...(input.instanceId ? { instanceId: input.instanceId } : {}),
      prompt, negativePrompt: input.negativePrompt ?? "", referenceAssetIds, parameters: request as unknown as Record<string, never>, createdAt: Date.now(), updatedAt: Date.now(),
    };
    await mutateProduction(cwd, expectedRevision, "generation:start", latest => {
      const currentShot = locateShot(latest, input.targetId)!;
      if (continuation && !latest.assets.some(item => item.id === continuation.asset.id)) latest.assets.push(continuation.asset);
      currentShot.takes.push(take);
      if (continuation) {
        currentShot.continuationSourceShotId = continuation.previousShotId;
        currentShot.continuationTakeId = continuation.previousTakeId;
        currentShot.generationOptions = { ...(currentShot.generationOptions ?? { storyboardEnabled: true, shotImageEnabled: false, blockingEnabled: false, useStoryboardReference: true, useShotImageReference: true, useBlockingReference: true }), continueFromPreviousShot: true };
      }
    });
  } else {
    const job: ProductionGenerationJob = {
      id: itemId, taskId, kind: input.targetType, mediaType: input.mediaType, targetId: input.targetId,
      ...(input.variantId ? { variantId: input.variantId } : {}),
      providerId: input.providerId, modelId: input.modelId, status: "generating", executionStatus: "generating", createdAt: Date.now(), updatedAt: Date.now(),
    };
    await mutateProduction(cwd, expectedRevision, "generation:start", latest => {
      latest.generationJobs.push(job);
      if (input.targetType === "storyboardSheet") {
        const sheet = latest.storyboardSheets.find(item => item.id === input.targetId);
        if (sheet) Object.assign(sheet, { status: "generating", prompt, providerId: input.providerId, modelId: input.modelId, error: undefined, updatedAt: Date.now() });
      }
    });
  }
  try {
    const task = await startMediaTask(cwd, taskId, input.mediaType, request, { nodeId: itemId, canvasPath: ".solodrama/production.json", projectBudget: budgetAttachment }, owner);
    return { itemId, taskId, task };
  } catch (error) {
    const latest = await loadProduction(cwd);
    await mutateProduction(cwd, latest.revision, "generation:start-failed", next => {
      const take = allShots(next).flatMap(item => item.takes).find(item => item.id === itemId);
      if (take) Object.assign(take, { status: "failed", executionStatus: "failed", error: error instanceof Error ? error.message : String(error), updatedAt: Date.now() });
      const job = next.generationJobs.find(item => item.id === itemId);
      if (job) Object.assign(job, { status: "failed", executionStatus: "failed", error: error instanceof Error ? error.message : String(error), updatedAt: Date.now() });
      if (input.targetType === "storyboardSheet") {
        const sheet = next.storyboardSheets.find(item => item.id === input.targetId);
        if (sheet) Object.assign(sheet, { status: "failed", error: error instanceof Error ? error.message : String(error), updatedAt: Date.now() });
      }
    });
    throw error;
  }
}

function assetForResult(document: ProductionDocument, taskId: string, file: GeneratedMedia) {
  const existing = document.assets.find(item => item.sourceTaskId === taskId && item.path === file.path);
  if (existing) return existing;
  const asset: ProductionAsset = {
    id: randomUUID(), type: file.mediaType, path: file.path, mimeType: file.mimeType, sourceTaskId: taskId,
    name: file.path.split(/[\\/]/).at(-1), createdAt: Date.now(), version: 1, confirmed: false,
  };
  document.assets.push(asset);
  return asset;
}

function shotOffset(document: ProductionDocument, shotId: string) {
  let offset = 0;
  for (const episode of document.episodes) for (const scene of episode.scenes) for (const shot of scene.shots) {
    if (shot.id === shotId) return offset;
    offset += shot.duration;
  }
  return offset;
}
export async function syncProductionGeneration(cwd: string, expectedRevision: number | undefined, resume: boolean, owner?: AuthIdentity | null) {
  const document = await loadProduction(cwd);
  if (expectedRevision !== undefined && document.revision !== expectedRevision) invalid("制作数据已更新，请重新加载后同步", 409);
  const taskIds = new Set<string>();
  for (const take of allShots(document).flatMap(item => item.takes)) if (take.taskId && resolveGenerationExecutionStatus(take) === "generating") taskIds.add(take.taskId);
  for (const job of document.generationJobs) if (job.taskId && resolveGenerationExecutionStatus(job) === "generating") taskIds.add(job.taskId);
  if (!taskIds.size) return document;
  const statuses = await mediaTaskStatus(cwd, [...taskIds], resume, owner) as TaskSnapshot[];
  const byTask = new Map(statuses.map(item => [item.taskId, item]));
  return mutateProduction(cwd, document.revision, "generation:sync", latest => {
    for (const shot of allShots(latest)) for (const take of shot.takes) {
      if (!take.taskId || resolveGenerationExecutionStatus(take) !== "generating") continue;
      const task = byTask.get(take.taskId);
      if (!task) continue;
      const terminal = terminalTaskStatus(task);
      if (terminal === "completed") {
        const assets = task.result!.data!.map(file => assetForResult(latest, task.taskId, file));
        take.outputAssetId = assets[0]!.id;
        take.executionStatus = "completed";
        take.status = "completed";
        take.completedAt = Date.now();
        take.updatedAt = Date.now();
        take.durationMs = Math.max(0, take.completedAt - take.createdAt);
        delete take.error;
      } else if (terminal) {
        take.executionStatus = terminal;
        take.status = terminal;
        take.error = terminalTaskMessage(task, terminal);
        take.completedAt = terminal === "interrupted" ? undefined : Date.now();
        take.updatedAt = Date.now();
      } else {
        take.updatedAt = Date.now();
        if (task.result?.message) take.error = task.result.message;
      }
    }
    for (const job of latest.generationJobs) {
      if (resolveGenerationExecutionStatus(job) !== "generating") continue;
      const task = byTask.get(job.taskId);
      if (!task) continue;
      const terminal = terminalTaskStatus(task);
      if (terminal === "completed") {
        const assets = task.result!.data!.map(file => assetForResult(latest, task.taskId, file));
        job.assetId = assets[0]!.id;
        job.executionStatus = "completed";
        job.status = "completed";
        delete job.error;
        if (job.targetId && ["characterReference", "locationReference", "propReference"].includes(job.kind)) {
          const reference = { id: randomUUID(), assetId: assets[0]!.id, kind: job.kind.replace("Reference", ""), confirmed: false };
          const entity = job.kind === "characterReference" ? latest.characters.find(item => item.id === job.targetId)
            : job.kind === "locationReference" ? latest.locations.find(item => item.id === job.targetId)
              : latest.props.find(item => item.id === job.targetId);
          if (entity && job.variantId) {
            const variant = entity.variants?.find(item => item.id === job.variantId);
            if (variant) {
              variant.assetId = reference.assetId;
              variant.updatedAt = Date.now();
              entity.revision += 1;
              entity.updatedAt = Date.now();
            }
          } else if (entity && !entity.referenceImages.some(item => item.assetId === reference.assetId)) {
            entity.referenceImages.push(reference);
            entity.masterImageAssetId ??= reference.assetId;
            entity.revision += 1;
            entity.updatedAt = Date.now();
          }
        }
        if (job.targetId && ["storyboard", "shotImage", "blocking"].includes(job.kind)) {
          const shot = locateShot(latest, job.targetId);
          if (shot && job.kind === "storyboard") shot.storyboardAssetId = assets[0]!.id;
          if (shot && job.kind === "shotImage") shot.shotImageAssetId = assets[0]!.id;
          if (shot && job.kind === "blocking") shot.blockingAssetId = assets[0]!.id;
        }
        if (job.kind === "storyboardSheet" && job.targetId) {
          const sheet = latest.storyboardSheets.find(item => item.id === job.targetId);
          if (sheet) {
            sheet.assetId = assets[0]!.id;
            sheet.status = "completed";
            sheet.updatedAt = Date.now();
            delete sheet.error;
          }
        }
        if (job.kind === "comicPanelImage" && job.targetId) {
          const target = locateComicPanel(latest, job.targetId);
          if (target) {
            target.panel.imageAssetId = assets[0]!.id;
            target.panel.revision += 1;
            target.panel.updatedAt = Date.now();
            target.page.revision += 1;
            target.page.updatedAt = Date.now();
            target.chapter.revision += 1;
            target.chapter.updatedAt = Date.now();
            if (latest.comic) {
              latest.comic.revision += 1;
              latest.comic.updatedAt = Date.now();
            }
          }
        }
        if (job.kind === "comicVoice" && job.targetId && latest.comic) {
          const target = locateComicBubble(latest, job.targetId);
          if (target) {
            const motion = latest.comic.motionItems.find(item => item.panelId === target.panel.id);
            const time = Date.now();
            const clip: ComicAudioClip = {
              id: randomUUID(),
              kind: target.bubble.kind === "sfx" ? "sfx" : "voice",
              track: target.bubble.kind === "sfx" ? "sfx" : "dialogue",
              label: target.bubble.text.trim().slice(0, 80) || "漫画配音",
              assetId: assets[0]!.id,
              startMs: motion?.startMs ?? 0,
              durationMs: Math.max(300, motion?.durationMs ?? 3000),
              offsetMs: 0,
              volume: 1,
              muted: false,
              fadeInMs: 0,
              fadeOutMs: 0,
              createdAt: time,
              updatedAt: time,
            };
            latest.comic.audioClips.push(clip);
            target.bubble.revision += 1;
            target.bubble.updatedAt = time;
            target.panel.revision += 1;
            target.panel.updatedAt = time;
            latest.comic.revision += 1;
            latest.comic.updatedAt = time;
          }
        }
        if (job.kind === "voiceDesign" && job.targetId) {
          const character = latest.characters.find(item => item.id === job.targetId);
          if (character) {
            character.voice.previewAssetId = assets[0]!.id;
            character.updatedAt = Date.now();
            character.revision += 1;
          }
        }
        if (job.kind === "videoDubbing" && job.targetId) {
          const video = latest.assets.find(item => item.id === job.targetId && item.type === "video");
          const audio = assets[0]!;
          const duration = Number(audio.metadata?.duration);
          if (video && !latest.timeline.some(item => item.assetId === audio.id)) {
            latest.timeline.push({ id: randomUUID(), kind: "audio", assetId: audio.id, start: 0, duration: Number.isFinite(duration) && duration > 0 ? duration : 5, track: "dubbing", volume: 1, muted: false, transition: "cut", origin: "generation_sync" });
          }
        }
        if (job.kind === "voice" && job.targetId) {
          const shot = locateShot(latest, job.targetId);
          const asset = assets[0]!;
          if (shot && !latest.timeline.some(item => item.assetId === asset.id)) {
            const start = shotOffset(latest, shot.id);
            latest.timeline.push({ id: randomUUID(), kind: "audio", shotId: shot.id, assetId: asset.id, start, duration: shot.duration, track: "dialogue", volume: 1, muted: false, transition: "cut", origin: "generation_sync" });
            if (shot.dialogue.trim() && !latest.timeline.some(item => item.kind === "subtitle" && item.shotId === shot.id)) {
              latest.timeline.push({ id: randomUUID(), kind: "subtitle", shotId: shot.id, start, duration: shot.duration, track: "subtitle", text: shot.dialogue, volume: 1, muted: false, transition: "cut", origin: "generation_sync" });
            }
          }
        }
        if ((job.kind === "music" || job.kind === "sfx") && !latest.timeline.some(item => item.assetId === assets[0]!.id)) {
          const duration = Math.max(0.1, allShots(latest).reduce((sum, shot) => sum + shot.duration, 0));
          latest.timeline.push({ id: randomUUID(), kind: job.kind, assetId: assets[0]!.id, start: 0, duration, track: job.kind, volume: 1, muted: false, transition: "cut", origin: "generation_sync" });
        }
      } else if (terminal) {
        job.executionStatus = terminal;
        job.status = terminal;
        job.error = terminalTaskMessage(task, terminal);
        if (job.kind === "storyboardSheet" && job.targetId) {
          const sheet = latest.storyboardSheets.find(item => item.id === job.targetId);
          if (sheet) {
            sheet.status = terminal;
            sheet.error = job.error;
            sheet.updatedAt = Date.now();
          }
        }
      }
      job.updatedAt = Date.now();
    }
  });
}

export async function cancelProductionGeneration(cwd: string, expectedRevision: number, taskIds: string[], owner?: AuthIdentity | null) {
  await cancelMediaTasks(cwd, taskIds, owner);
  return mutateProduction(cwd, expectedRevision, "generation:cancel", document => {
    const now = Date.now();
    for (const take of allShots(document).flatMap(item => item.takes)) {
      if (!take.taskId || !taskIds.includes(take.taskId) || resolveGenerationExecutionStatus(take) !== "generating") continue;
      Object.assign(take, { status: "cancelled", executionStatus: "cancelled", error: "生成已取消", updatedAt: now });
    }
    for (const job of document.generationJobs) {
      if (!taskIds.includes(job.taskId) || resolveGenerationExecutionStatus(job) !== "generating") continue;
      Object.assign(job, { status: "cancelled", executionStatus: "cancelled", error: "生成已取消", updatedAt: now });
      if (job.kind === "storyboardSheet" && job.targetId) {
        const sheet = document.storyboardSheets.find(item => item.id === job.targetId);
        if (sheet) Object.assign(sheet, { status: "cancelled", error: "生成已取消", updatedAt: now });
      }
    }
  });
}
export async function selectProductionTake(cwd: string, expectedRevision: number, shotId: string, takeId: string) {
  return mutateProduction(cwd, expectedRevision, "take:select", document => {
    const shot = locateShot(document, shotId) ?? invalid("镜头不存在", 404);
    const take = shot.takes.find(item => item.id === takeId) ?? invalid("Take 不存在", 404);
    if (!take.outputAssetId) invalid("该 Take 尚无可用输出", 409);
    if (resolveGenerationExecutionStatus(take) !== "completed") invalid("只有已完成且输出可用的 Take 才能设为正式 Take", 409);
    const output = document.assets.find(asset => asset.id === take.outputAssetId);
    if (!output || output.type !== "video") invalid("该 Take 没有可用的视频输出", 409);
    for (const item of shot.takes) item.selected = item.id === takeId;
    shot.selectedTakeId = takeId;
    shot.updatedAt = Date.now();
    for (const item of document.timeline) {
      if (item.kind !== "video" || item.shotId !== shotId || !isManagedTimelineVideo(document, item)) continue;
      item.takeId = takeId;
      item.assetId = take.outputAssetId;
      item.origin ??= "shot_selection";
    }
  });
}
export async function attachReference(cwd: string, expectedRevision: number, input: {
  targetType: "character" | "location" | "prop"; targetId: string; assetId: string; kind?: string; confirmed?: boolean;
}) {
  const document = await loadProduction(cwd);
  const candidate = document.assets.find(item => item.id === input.assetId);
  if (!candidate) invalid("素材不存在", 404);
  if (candidate.type !== "image") invalid("参考图必须是图片素材");
  const resolved = await resolveWorkspacePath(cwd, candidate.path);
  const info = await lstat(resolved.path);
  if (!info.isFile() || info.isSymbolicLink()) invalid("参考素材不是有效文件", 409);
  return mutateProduction(cwd, expectedRevision, "asset:reference", document => {
    const asset = document.assets.find(item => item.id === input.assetId) ?? invalid("素材不存在", 404);
    if (asset.type !== "image") invalid("参考图必须是图片素材");
    const item = input.targetType === "character" ? document.characters.find(entry => entry.id === input.targetId)
      : input.targetType === "location" ? document.locations.find(entry => entry.id === input.targetId)
        : document.props.find(entry => entry.id === input.targetId);
    if (!item) invalid("参考资产所属实体不存在", 404);
    let reference = item.referenceImages.find(entry => entry.assetId === input.assetId);
    if (!reference) {
      reference = { id: randomUUID(), assetId: input.assetId, kind: input.kind ?? "reference", confirmed: input.confirmed === true };
      item.referenceImages.push(reference);
    } else if (input.confirmed === true) reference.confirmed = true;
    item.masterImageAssetId ??= input.assetId;
    item.updatedAt = Date.now();
    item.revision += 1;
  });
}

export async function confirmProductionEntity(cwd: string, expectedRevision: number, targetType: string, targetId: string | undefined, confirmed: boolean) {
  return mutateProduction(cwd, expectedRevision, "entity:confirm", document => {
    if (["synopsis", "world", "characters", "locations", "props", "episodes", "timeline"].includes(targetType)) {
      document.confirmedSections[targetType] = confirmed;
      return;
    }
    if (targetType === "character") {
      const item = document.characters.find(entry => entry.id === targetId) ?? invalid("角色不存在", 404);
      item.confirmed = confirmed;
      item.updatedAt = Date.now();
      return;
    }
    if (targetType === "location") {
      const item = document.locations.find(entry => entry.id === targetId) ?? invalid("场景不存在", 404);
      item.confirmed = confirmed;
      item.updatedAt = Date.now();
      return;
    }
    if (targetType === "prop") {
      const item = document.props.find(entry => entry.id === targetId) ?? invalid("道具不存在", 404);
      item.confirmed = confirmed;
      item.updatedAt = Date.now();
      return;
    }
    if (targetType === "episode") {
      const item = document.episodes.find(entry => entry.id === targetId);
      if (!item) invalid("分集不存在", 404);
      item.confirmed = confirmed;
      item.updatedAt = Date.now();
      return;
    }
    if (targetType === "scene") {
      const item = document.episodes.flatMap(entry => entry.scenes).find(entry => entry.id === targetId) ?? invalid("场次不存在", 404);
      item.confirmed = confirmed;
      item.updatedAt = Date.now();
      return;
    }
    if (targetType === "shot") {
      const item = locateShot(document, targetId!) ?? invalid("镜头不存在", 404);
      item.confirmed = confirmed;
      item.updatedAt = Date.now();
      return;
    }
    invalid("确认对象类型无效");
  });
}

export async function productionImpact(cwd: string, targetType: "character" | "location" | "prop", targetId: string) {
  const document = await loadProduction(cwd);
  const shots = document.episodes.flatMap(episode => episode.scenes.flatMap(scene => scene.shots.flatMap(shot => {
    const affected = targetType === "character" ? shot.characterIds.includes(targetId)
      : targetType === "prop" ? shot.propIds.includes(targetId) : scene.locationId === targetId;
    return affected ? [{ episodeNumber: episode.number, sceneNumber: scene.number, shotId: shot.id, shotNumber: shot.number, title: shot.title }] : [];
  })));
  return { targetType, targetId, shots, count: shots.length };
}
