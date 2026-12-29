import type { Context } from "@earendil-works/pi-ai";
import type { AuthIdentity } from "@solodrama/multi-tenant-auth";
import type { BillingUsage, ModelOutcome, ModelRunFailure } from "@solodrama/multi-tenant-gateway/types";
import { z } from "zod";
import { scriptUnderstandingSchema, type ScriptUnderstanding } from "@solodrama/production";
import { randomUUID } from "node:crypto";
import { realpath } from "@solodrama/file";
import { loadProduction } from "./store";
import { shotReferenceAssets } from "./pipeline";
import { applyProjectStyle, readProductionProjectContext } from "./projectContext";
import { getConfiguredModel, streamAi } from "@/utils/ai";
import { translateError } from "@/lib/i18n";
import { modelGateway } from "@/utils/multiTenant/gateway";
import { finalizeTextBudget, reserveTextBudget, type TextBudgetLinks } from "@/utils/ai/budget";

const maxChunkChars = 50000;

function chunksOf(text: string) {
  if (text.length <= maxChunkChars) return [text];
  const chunks: string[] = [];
  let current = "";
  for (const paragraph of text.split(/(?<=\n)\s*(?=\S)/)) {
    if (paragraph.length > maxChunkChars) {
      for (let offset = 0; offset < paragraph.length; offset += maxChunkChars) {
        const part = paragraph.slice(offset, offset + maxChunkChars);
        if (current) { chunks.push(current); current = ""; }
        chunks.push(part);
      }
      continue;
    }
    if (current.length + paragraph.length > maxChunkChars) { chunks.push(current); current = ""; }
    current += paragraph;
  }
  if (current.trim()) chunks.push(current);
  return chunks;
}

function extractJson(text: string) {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { return JSON.parse(trimmed); }
  catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try { return JSON.parse(trimmed.slice(start, end + 1)); }
      catch { /* 继续返回统一错误。 */ }
    }
    throw Object.assign(new Error("AI 返回的剧本结构不是有效 JSON，请重试或更换模型"), { code: "INVALID_RESPONSE" });
  }
}



function numericValue(value: unknown) {
  if (typeof value === "number") return value;
  if (typeof value !== "string") return value;
  const match = value.match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : value;
}

function integerValue(value: unknown) {
  const parsed = numericValue(value);
  return typeof parsed === "number" && Number.isFinite(parsed) ? Math.trunc(parsed) : value;
}

function normalizeUnderstanding(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const result = structuredClone(value) as Record<string, unknown>;
  if (Array.isArray(result.episodes)) {
    result.episodes = result.episodes.map(inputEpisode => {
      if (!inputEpisode || typeof inputEpisode !== "object" || Array.isArray(inputEpisode)) return inputEpisode;
      const episode = inputEpisode as Record<string, unknown>;
      episode.number = integerValue(episode.number);
      if (Array.isArray(episode.scenes)) episode.scenes = episode.scenes.map(inputScene => {
        if (!inputScene || typeof inputScene !== "object" || Array.isArray(inputScene)) return inputScene;
        const scene = inputScene as Record<string, unknown>;
        scene.number = integerValue(scene.number);
        if (Array.isArray(scene.shots)) scene.shots = scene.shots.map(inputShot => {
          if (!inputShot || typeof inputShot !== "object" || Array.isArray(inputShot)) return inputShot;
          const shot = inputShot as Record<string, unknown>;
          shot.number = integerValue(shot.number);
          shot.duration = numericValue(shot.duration);
          return shot;
        });
        return scene;
      });
      return episode;
    });
  }
  if (Array.isArray(result.characters)) result.characters = result.characters.map(inputCharacter => {
    if (!inputCharacter || typeof inputCharacter !== "object" || Array.isArray(inputCharacter)) return inputCharacter;
    const character = inputCharacter as Record<string, unknown>;
    if (typeof character.age === "number" && Number.isFinite(character.age)) character.age = String(character.age);
    return character;
  });
  if (Array.isArray(result.timeline)) result.timeline = result.timeline.map(inputItem => {
    if (!inputItem || typeof inputItem !== "object" || Array.isArray(inputItem)) return inputItem;
    const item = inputItem as Record<string, unknown>;
    if (item.episodeNumber !== undefined) item.episodeNumber = integerValue(item.episodeNumber);
    if (item.sceneNumber !== undefined) item.sceneNumber = integerValue(item.sceneNumber);
    return item;
  });
  return result;
}

function promptFor(input: { title: string; sourceText: string; sourceKind: string; sections?: string[]; context?: unknown }) {
  return `你是 AI 短剧制片系统的剧本理解引擎。请把输入内容转换为严格 JSON，不要输出 Markdown、解释或 JSON 之外的文字。

输入类型：${input.sourceKind}
项目名称：${input.title}
目标部分：${input.sections?.length ? input.sections.join("、") : "synopsis, world, characters, locations, props, episodes, timeline"}
${input.context ? `已确认上下文（不得改写）：${JSON.stringify(input.context).slice(0, 120000)}` : ""}

JSON 顶层必须包含：
- synopsis: string
- world: string
- characters: { name, description, appearance, personality, age, voice, relationships: { name, label, description }[] }[]
- locations: { name, description, spatialStructure, lighting, colorPalette, timeOfDay, atmosphere }[]
- props: { name, description }[]
- episodes: { number, title, synopsis, script, scenes: { number, title, description, locationName, characterNames: string[], shots: { number, duration, shotSize, cameraAngle, cameraMovement, description, action, positions, expressions, dialogue, ambientSound, characterNames, propNames, firstFramePrompt, lastFramePrompt, videoPrompt }[] }[] }[]
- timeline: { title, description, episodeNumber?, sceneNumber? }[]
- continuityWarnings: string[]

要求：
1. 人物、地点、道具名称在全集保持一致。
2. 镜头数量必须足以覆盖场景，每个镜头具备可执行的画面、动作、对白和视频提示词。
3. shot.duration 必须是数字（单位为秒），不能输出带“秒”的字符串；集、场、镜编号也必须是整数。
4. 不编造输入中不存在的重要事实；不确定内容写入 continuityWarnings。
5. 保持原文语言。
6. 输出只包含 JSON。

输入内容：
${input.sourceText}`;
}

export async function generateText(
  cwd: string,
  providerId: string,
  modelId: string,
  systemPrompt: string,
  prompt: string,
  signal: AbortSignal,
  timeoutMessage: string,
  actor?: AuthIdentity | null,
  links?: TextBudgetLinks,
) {
  const configured = await getConfiguredModel(providerId, modelId);
  const requestId = randomUUID();
  const payload = { providerId, modelId, systemPrompt, prompt };
  const budget = await reserveTextBudget(cwd, {
    requestId,
    providerId,
    modelId,
    payload,
    actor: actor ? { id: actor.id, role: actor.role } : null,
    ...(links ? { links } : {}),
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error(timeoutMessage)), 5 * 60 * 1000);
  const combined = AbortSignal.any([signal, controller.signal]);
  const context: Context = {
    systemPrompt,
    messages: [{ role: "user", content: prompt, timestamp: Date.now() }],
  };
  let stream: ReturnType<typeof streamAi> | undefined;
  let latestUsage: BillingUsage | undefined;
  let budgetFinalized = false;
  const execute = async () => {
    stream = streamAi(configured, context, combined);
    let text = "";
    for await (const event of stream) {
      if (event.type === "text_delta" && event.delta) text += event.delta;
    }
    const message = await stream.result();
    if (message.stopReason === "error" || message.stopReason === "aborted") throw new Error(message.errorMessage || timeoutMessage);
    if (!text.trim()) text = message.content.filter(part => part.type === "text").map(part => part.text).join("");
    const usage = configured.execution ? await stream.billingUsage() : undefined;
    latestUsage = usage;
    return { value: text, outcome: usage ? { kind: "usage" as const, usage } : { kind: "unknown" as const } };
  };
  const failure = (): ModelOutcome => !stream?.upstreamSubmitted() ? { kind: "notSubmitted" }
    : stream.upstreamRejected() ? { kind: "rejected", delivered: false } : { kind: "unknown" };
  try {
    const result = configured.execution ? await modelGateway.run({
      execution: configured.execution,
      context: {
        actor: actor ? { id: actor.id, role: actor.role } : null,
        requestId,
        payload,
        scope: cwd,
      },
      execute,
      failure,
    }) : { ...await execute(), billing: undefined };
    await finalizeTextBudget(cwd, budget, {
      submitted: stream?.upstreamSubmitted() ?? false,
      billing: result.billing,
      execution: configured.execution,
      usage: latestUsage,
    });
    budgetFinalized = true;
    if (result.billing?.status === "held") throw new Error("模型账务处理失败，请联系管理员");
    if (result.billing?.status === "released") throw new Error(timeoutMessage);
    return result.value;
  } catch (error) {
    if (!budgetFinalized) {
      await finalizeTextBudget(cwd, budget, {
        submitted: stream?.upstreamSubmitted() ?? false,
        billing: (error as ModelRunFailure | null)?.billing,
        execution: configured.execution,
        usage: latestUsage,
      });
    }
    if (signal.aborted) throw signal.reason;
    throw Object.assign(new Error(translateError(error)), { cause: error });
  } finally {
    clearTimeout(timer);
  }
}

async function generateJson(cwd: string, providerId: string, modelId: string, prompt: string, signal: AbortSignal, actor?: AuthIdentity | null) {
  const text = await generateText(cwd, providerId, modelId, "你是严谨的短剧剧本结构与分镜设计引擎。只输出符合要求的 JSON。", prompt, signal, "剧本理解模型执行失败", actor);
  return { value: extractJson(text), raw: text };
}

export async function understandScript(cwd: string, inputValue: unknown, providerId: string, modelId: string, signal: AbortSignal, actor?: AuthIdentity | null) {
  const input = z.strictObject({
    title: z.string().trim().min(1).max(200),
    sourceText: z.string().trim().min(1).max(2 * 1024 * 1024),
    sourceKind: z.enum(["idea", "outline", "novel", "script", "episodeScript"]),
    sections: z.array(z.enum(["synopsis", "world", "characters", "locations", "props", "episodes", "timeline"])).max(7).optional(),
    context: z.record(z.string(), z.json()).optional(),
  }).parse(inputValue);
  const chunks = chunksOf(input.sourceText);
  let context: unknown;
  if (chunks.length > 1) {
    const summaries: unknown[] = [];
    for (const [index, chunk] of chunks.entries()) {
      signal.throwIfAborted();
      const generated = await generateJson(cwd, providerId, modelId, promptFor({ ...input, sourceText: chunk, sections: ["characters", "locations", "props", "episodes", "timeline"], context: { chunk: index + 1, total: chunks.length } }), signal, actor);
      summaries.push(generated.value);
    }
    context = summaries;
  }
  const finalPrompt = chunks.length > 1
    ? promptFor({ ...input, sourceText: "以下内容由长文本分段解析得到。请合并去重，修复人物名称和时间线连续性，并输出最终结构。", context })
    : promptFor(input);
  const generated = await generateJson(cwd, providerId, modelId, finalPrompt, signal, actor);
  const result = scriptUnderstandingSchema.parse(normalizeUnderstanding(generated.value)) as ScriptUnderstanding;
  const names = new Set(result.characters.map(item => item.name.normalize("NFKC").toLowerCase()));
  const warnings = new Set(result.continuityWarnings);
  for (const episode of result.episodes) for (const scene of episode.scenes) {
    for (const name of scene.characterNames) if (!names.has(name.normalize("NFKC").toLowerCase())) warnings.add(`场景 ${episode.number}-${scene.number} 引用了未建档角色：${name}`);
    for (const shot of scene.shots) for (const name of shot.characterNames) if (!names.has(name.normalize("NFKC").toLowerCase())) warnings.add(`镜头 ${episode.number}-${scene.number}-${shot.number} 引用了未建档角色：${name}`);
  }
  return { result: { ...result, continuityWarnings: [...warnings] }, raw: generated.raw };
}
export async function optimizeShotPrompt(cwd: string, providerId: string, modelId: string, inputValue: unknown, signal: AbortSignal, actor?: AuthIdentity | null) {
  const input = z.object({
    shotId: z.uuid(),
    shotIds: z.array(z.uuid()).min(1).max(50).optional(),
    mode: z.enum(["general", "h3", "happywan"]),
    referenceAssetIds: z.array(z.uuid()).max(50).optional(),
    instructions: z.string().max(10000).optional(),
  }).parse(inputValue);
  const root = await realpath(cwd);
  const document = await loadProduction(root);
  let shot;
  let scene;
  let episode;
  for (const currentEpisode of document.episodes) for (const currentScene of currentEpisode.scenes) {
    const currentShot = currentScene.shots.find(item => item.id === input.shotId);
    if (currentShot) {
      shot = currentShot;
      scene = currentScene;
      episode = currentEpisode;
      break;
    }
  }
  if (!shot || !scene || !episode) throw Object.assign(new Error("镜头不存在"), { status: 404 });
  const stylePrompt = (await readProductionProjectContext(root, document)).stylePrompt;
  const targetIds = new Set([shot.id, ...(input.shotIds ?? [])]);
  const targetShots = episode.scenes.slice().sort((left, right) => left.number - right.number)
    .flatMap(currentScene => currentScene.shots.slice().sort((left, right) => left.number - right.number).filter(item => targetIds.has(item.id)));
  const targetScenes = episode.scenes.filter(item => targetShots.some(currentShot => currentShot.sceneId === item.id));
  const characterIds = [...new Set(targetShots.flatMap(item => item.characterIds))];
  const characters = characterIds.flatMap(id => document.characters.filter(item => item.id === id)).map(item => ({
    name: item.name,
    visual: item.imagePrompt || item.visualDescription || [item.appearance, item.visualProfile.face, item.visualProfile.hair, item.visualProfile.body, item.visualProfile.style].filter(Boolean).join("，"),
    voice: item.voice.voiceId || "",
  }));
  const targetLocations = targetScenes.flatMap(currentScene => currentScene.locationId ? document.locations.filter(item => item.id === currentScene.locationId) : []);
  const location = scene.locationId ? document.locations.find(item => item.id === scene.locationId) : targetLocations[0];
  const propIds = [...new Set(targetShots.flatMap(item => item.propIds))];
  const props = propIds.flatMap(id => document.props.filter(item => item.id === id)).map(item => ({ name: item.name, prompt: item.imagePrompt || "", description: item.description }));
  const referenceLimit = input.mode === "happywan" ? 50 : 9;
  const explicitReferences = (input.referenceAssetIds ?? []).flatMap(id => {
    const asset = document.assets.find(item => item.id === id && item.type === "image");
    return asset ? [asset] : [];
  });
  const automaticReferences = targetShots[0] ? shotReferenceAssets(document, targetShots[0], referenceLimit) : [];
  const referenceAssets = [...explicitReferences, ...automaticReferences]
    .filter((asset, index, list) => list.findIndex(item => item.id === asset.id) === index)
    .slice(0, referenceLimit);
  const references = referenceAssets.map((asset, index) => {
    const frameShot = targetShots.find(item => item.firstFrameAssetId === asset.id || item.storyboardAssetId === asset.id);
    const sheet = document.storyboardSheets.find(item => item.assetId === asset.id);
    const character = document.characters.find(item => item.masterImageAssetId === asset.id || item.referenceImages.some(reference => reference.assetId === asset.id));
    const location = document.locations.find(item => item.masterImageAssetId === asset.id || item.referenceImages.some(reference => reference.assetId === asset.id));
    const prop = document.props.find(item => item.masterImageAssetId === asset.id || item.referenceImages.some(reference => reference.assetId === asset.id));
    const role = frameShot ? "镜头关键帧" : sheet ? "分镜总图" : character ? "角色" : location ? "场景" : prop ? "道具" : "参考图";
    const name = frameShot ? `镜头${frameShot.number}构图参考` : sheet ? `第${sheet.index}组分镜总图` : character?.name || location?.name || prop?.name || asset.name || `参考素材 ${index + 1}`;
    return { index: index + 1, happywanLabel: `图${index + 1}`, h3Label: `<Picture ${index + 1}>`, role, name, assetId: asset.id };
  });
  const source = {
    project: document.name,
    globalStyle: stylePrompt,
    episode: { number: episode.number, title: episode.title },
    scene: { number: scene.number, title: scene.title, description: scene.description },
    location: location ? { name: location.name, description: location.description, lighting: location.lighting, colorPalette: location.colorPalette, timeOfDay: location.timeOfDay, atmosphere: location.atmosphere } : undefined,
    shot: {
      number: shot.number, duration: shot.duration, shotSize: shot.shotSize, cameraAngle: shot.cameraAngle, cameraMovement: shot.cameraMovement,
      description: shot.description, action: shot.action, positions: shot.positions, expressions: shot.expressions,
      dialogue: shot.dialogue, ambientSound: shot.ambientSound, generalPrompt: shot.videoPrompt, h3Prompt: shot.h3VideoPrompt, happywanPrompt: shot.happywanVideoPrompt,
    },
    shots: targetShots.map(item => ({ number: item.number, duration: item.duration, shotSize: item.shotSize, cameraAngle: item.cameraAngle, cameraMovement: item.cameraMovement, description: item.description, action: item.action, positions: item.positions, expressions: item.expressions, dialogue: item.dialogue, ambientSound: item.ambientSound, generalPrompt: item.videoPrompt, h3Prompt: item.h3VideoPrompt, happywanPrompt: item.happywanVideoPrompt })),
    taskDuration: targetShots.reduce((sum, item) => sum + item.duration, 0),
    locations: targetLocations.map(item => ({ name: item.name, prompt: item.imagePrompt || "", description: item.description, lighting: item.lighting, colorPalette: item.colorPalette, timeOfDay: item.timeOfDay, atmosphere: item.atmosphere })),
    characters, props, references, userInstructions: input.instructions ?? "",
  };
  if (input.mode === "happywan" && source.taskDuration > 45) throw Object.assign(new Error("HappyWan 单个多镜合生任务不得超过 45 秒"), { status: 400 });
  const prompt = input.mode === "h3"
    ? `你是 H3 全参考视频提示词引擎。根据以下镜头资料，输出可直接交给 H3 视频模型的完整中文提示词。必须保留参考角色、场景和道具的一致性；必须使用明确的主体定义和参考关系；参考图按 references 的 h3Label 编号；对白原文不能改写。输出结构必须包含：subject_definitions、summary、retention_analysis、detailed_description、overall_soundscape、non_diegetic_music。整体声音设计要写清空间环境底声、动作拟音、关键音效或留白以及声音承接，配音表演贴合角色当下意图；无配乐时 non_diegetic_music 明确写无，有人声时不让音效或配乐盖住台词。不要输出 Markdown 代码围栏或解释。\n\n镜头资料：\n${JSON.stringify(source, null, 2)}`
    : input.mode === "happywan"
      ? `你是 HappyWan 多镜合生视频提示词引擎。根据以下镜头资料，输出可直接交给 HappyWan 的最终中文提示词。严禁混用 H3 的六段式结构（subject_definitions、summary、retention_analysis 等），严禁输出 <Picture N>、@图片N 或 @ImageN；参考图必须严格按 references 的 happywanLabel 使用“图1、图2……”编号，首帧、尾帧不参与编号。\n\n必须遵守：\n1. 首句交代项目画风、画幅、镜头总数、相邻镜头硬切衔接，并逐一点名参考图中的人物、场景、道具和构图作用；若挂入整张分镜宫格，写明它用于各镜头构图参考。\n2. 按时间分段组织全部镜头，格式为“(0:00 - 0:07) 镜头1，……”，区间首尾连续且末段结束时刻等于总时长 ${source.taskDuration} 秒；每段只写一个镜头的景别、机位、运镜、动作、表情和台词。\n3. 对白原文不能改写，紧跟说话人的开口动作写“用某声线说道：‘逐字台词’”；配音提示用规定情境、对象、意图、潜台词、气息、停顿和重音表达，不只贴情绪词；画外音要写明画面人物嘴唇闭合。\n4. 声音设计另起一段，逐镜写清空间环境底声、与动作同步的拟音、关键音效或留白、声音承接和 BGM 决策；写具体声源、时机和空间，不写“紧张音效”这类空词；无配乐写“无背景音乐”，有配乐时写清功能、进出点和与人声关系，人声优先；无需字幕写“画面中不出现字幕”。\n5. 只输出最终提示词，不输出解释、标题或 Markdown 代码围栏。\n\n镜头资料：\n${JSON.stringify(source, null, 2)}`
      : `你是短剧视频提示词优化引擎。根据以下镜头资料，输出一段可直接用于视频生成的最终中文提示词。必须整合全局画风、角色形象、场景、道具、景别、机位、运镜、动作、表情、对白、配音表演提示、环境底声、动作拟音、关键音效/留白、声音承接和连续性；不自行添加未要求的背景音乐，有人声时声音不盖台词；不要输出解释、标题或 Markdown。\n\n镜头资料：\n${JSON.stringify(source, null, 2)}`;
  const systemPrompt = input.mode === "h3"
    ? "你是严谨的 H3 视频提示词设计师，只输出最终提示词。"
    : input.mode === "happywan"
      ? "你是严谨的 HappyWan 多镜合生视频提示词设计师，只输出最终提示词，绝不套用 H3 格式。"
      : "你是短剧导演和视频提示词设计师，只输出最终提示词。";
  const raw = await generateText(cwd, providerId, modelId, systemPrompt, prompt, signal, "提示词优化失败", actor, { shotId: shot.id, episodeId: episode.id });
  const finalPrompt = applyProjectStyle(raw.trim(), stylePrompt);
  return { prompt: finalPrompt, mode: input.mode, raw };
}
