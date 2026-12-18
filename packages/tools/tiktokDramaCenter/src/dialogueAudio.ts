import { dirname } from "node:path";
import { resolveMediaProviderId } from "@solodrama/tools-scaffold/mediaCompat";
import type { MediaGenerationRequest, MediaModel, ToolContext } from "@solodrama/tools-scaffold/runtime";
import type { BatchConfig, DramaEpisode, DramaPlan } from "./types";
import type { DramaProgress } from "./production";
import { probeMedia } from "./render";

export type DialogueAudioClip = {
  shotNumber: number;
  path: string;
  startSeconds: number;
  durationSeconds: number;
};

type DialogueOptions = {
  episode: DramaEpisode;
  orderedShots: DramaPlan["episodes"][number]["shots"];
  episodeToken: string;
  config: BatchConfig;
  ttsModel: MediaModel;
  voiceDesignModel?: MediaModel;
  progress: DramaProgress;
  saveProgress: () => Promise<void>;
  segmentDurations?: number[];
  signal?: AbortSignal;
};

function pathJoin(...parts: string[]) {
  return parts.filter(Boolean).map(part => part.replaceAll("\\", "/").replace(/^\/+|\/+$/g, "")).join("/");
}

function safeKey(value: string) {
  return value.replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 48) || "character";
}

function languageCode(language: BatchConfig["language"]) {
  return language === "es" ? "es-ES" : language === "zh" ? "zh-CN" : "en-US";
}

function audioMime(path: string) {
  const extension = path.split(".").at(-1)?.toLowerCase();
  if (extension === "mp3") return "audio/mpeg";
  if (extension === "m4a" || extension === "aac") return "audio/mp4";
  if (extension === "flac") return "audio/flac";
  if (extension === "ogg") return "audio/ogg";
  return "audio/wav";
}

export async function resolveOptionalAudioModel(context: ToolContext, key: string | undefined, label: string) {
  if (!context.media) throw new Error("当前宿主不支持音频模型调用");
  if (key?.trim()) {
    const [providerId, explicitModelId] = key.includes("::") ? key.split("::", 2) : ["", key];
    const models = (await context.media.listModels()).filter(item => item.type === "audio");
    const providerIds = new Set(models.map(item => item.providerId));
    const resolvedProviderId = providerId ? resolveMediaProviderId(providerId, providerIds) : "";
    const model = explicitModelId
      ? models.find(item => (!resolvedProviderId || resolveMediaProviderId(item.providerId, providerIds) === resolvedProviderId) && (item.modelId === explicitModelId || item.label === explicitModelId))
      : undefined;
    if (!model) throw new Error(`找不到可用的${label}：${key}`);
    return model;
  }
  const models = (await context.media.listModels()).filter(item => item.type === "audio");
  if (!models.length) throw new Error(`当前没有可用的${label}，请先在媒体模型中配置音频模型`);
  return models.find(item => item.providerId === "solodramaTts" || /indextts|index.?tts/i.test(`${item.modelId} ${item.label}`)) ?? models[0];
}

function firstCharacterForShot(plan: DramaPlan, shot: DramaPlan["episodes"][number]["shots"][number]) {
  return shot.characterKeys.flatMap(key => plan.characters.find(character => character.key === key) ?? [])[0];
}

function sampleTextForCharacter(plan: DramaPlan, characterKey: string, fallback: string) {
  for (const episode of plan.episodes) {
    for (const shot of episode.shots) {
      if (shot.dialogue.trim() && shot.characterKeys.includes(characterKey)) return shot.dialogue.trim();
    }
  }
  return fallback;
}

function voiceDesignInstruction(plan: DramaPlan, character: DramaPlan["characters"][number], config: BatchConfig) {
  if (character.voiceDesignPrompt?.trim()) return character.voiceDesignPrompt.trim();
  const language = languageCode(config.language);
  return [
    `设计角色“${character.name}”的音色，用于 ${language} 短剧对白。`,
    character.role?.trim() ? `角色定位：${character.role.trim()}。` : "",
    character.basePrompt?.trim() ? `角色设定：${character.basePrompt.trim()}。` : "",
    "要求声线清晰、自然、有辨识度，适合连续对白与情绪表演；只生成声音，不朗读设定描述。",
  ].filter(Boolean).join("\n");
}

async function ensureVoiceReference(
  context: ToolContext,
  options: DialogueOptions,
  plan: DramaPlan,
  character: DramaPlan["characters"][number],
  dialogueText: string,
) {
  if (character.voiceReferencePath?.trim()) return character.voiceReferencePath.trim();
  const cached = options.progress.voiceReferences?.[character.key];
  if (cached) return cached;

  const designModel = options.voiceDesignModel;
  if (!designModel) {
    throw new Error(
      `角色 ${character.name} 没有音色参考音频，且未配置 voiceDesignModel。` +
      "请为角色提供 voiceReferencePath，或为流水线配置 Qwen3-TTS VoiceDesign 模型。",
    );
  }
  if (!context.media) throw new Error("当前宿主不支持 Qwen3-TTS 音色设计");
  const sampleText = character.voiceSampleText?.trim() || sampleTextForCharacter(plan, character.key, dialogueText || `${character.name}的声音`);
  const request: MediaGenerationRequest = {
    providerId: designModel.providerId,
    modelId: designModel.modelId,
    prompt: sampleText,
    outputDirectory: pathJoin("07-成片", options.episodeToken, "voiceRefs"),
    outputBaseName: `${safeKey(character.key)}-voice-design`,
    language: languageCode(options.config.language),
    other: {
      instructions: voiceDesignInstruction(plan, character, options.config),
      ...(character.voiceDesignPrompt?.trim() ? { designPrompt: character.voiceDesignPrompt.trim() } : {}),
    },
  };
  const generated = await context.media.generateAudio(request, options.signal);
  const path = generated[0]?.path?.replaceAll("\\", "/");
  if (!path) throw new Error(`Qwen3-TTS 没有为角色 ${character.name} 生成音色参考音频`);
  options.progress.voiceReferences ??= {};
  options.progress.voiceReferences[character.key] = path;
  await options.saveProgress();
  return path;
}

function cumulativeOffsets(orderedShots: DialogueOptions["orderedShots"], segmentDurations?: number[]) {
  const starts = new Map<number, number>();
  let cursor = 0;
  orderedShots.forEach((shot, index) => {
    starts.set(shot.number, cursor);
    cursor += segmentDurations?.[index] && segmentDurations[index]! > 0 ? segmentDurations[index]! : shot.duration;
  });
  return starts;
}

export function longVideoSegmentDurations(job: { plan?: { fps?: number; segments?: Array<{ plannedFrames?: number }> } } | undefined) {
  const fps = Number(job?.plan?.fps) || 24;
  const segments = job?.plan?.segments;
  if (!Array.isArray(segments) || !segments.length) return undefined;
  return segments.map(segment => (Number(segment.plannedFrames) || 0) / fps);
}

export async function generateEpisodeDialogueAudio(context: ToolContext, plan: DramaPlan, options: DialogueOptions) {
  if (!context.media) throw new Error("当前宿主不支持音频模型调用");
  const starts = cumulativeOffsets(options.orderedShots, options.segmentDurations);
  const clips: DialogueAudioClip[] = [];
  for (const [index, shot] of options.orderedShots.entries()) {
    options.signal?.throwIfAborted();
    const dialogue = shot.dialogue.trim();
    if (!dialogue) continue;
    const character = firstCharacterForShot(plan, shot)
      ?? plan.characters.find(item => Boolean(options.progress.characters[item.key]))
      ?? plan.characters[0];
    if (!character) throw new Error(`第 ${options.episode.number} 集第 ${shot.number} 镜有对白，但没有关联角色，无法生成配音`);
    const referencePath = await ensureVoiceReference(context, options, plan, character, dialogue);
    const request: MediaGenerationRequest = {
      providerId: options.ttsModel.providerId,
      modelId: options.ttsModel.modelId,
      prompt: dialogue,
      outputDirectory: pathJoin("07-成片", options.episodeToken, "tts", "dialogue"),
      outputBaseName: `shot${String(shot.number).padStart(3, "0")}-dialogue`,
      voice: referencePath,
      language: languageCode(options.config.language),
      audios: [{ path: referencePath, mimeType: audioMime(referencePath) }],
    };
    const generated = await context.media.generateAudio(request, options.signal);
    const path = generated[0]?.path?.replaceAll("\\", "/");
    if (!path) throw new Error(`第 ${options.episode.number} 集第 ${shot.number} 镜配音没有返回音频`);
    clips.push({
      shotNumber: shot.number,
      path,
      startSeconds: starts.get(shot.number) ?? 0,
      durationSeconds: options.segmentDurations?.[index] && options.segmentDurations[index]! > 0 ? options.segmentDurations[index]! : shot.duration,
    });
  }
  return clips;
}

export async function mixDialogueIntoVideo(context: ToolContext, inputVideoPath: string, clips: DialogueAudioClip[], outputPath: string, signal?: AbortSignal) {
  if (!clips.length) return inputVideoPath.replaceAll("\\", "/");
  const inputAbsolute = await context.resolvePath(inputVideoPath, true);
  const outputAbsolute = await context.resolvePath(outputPath);
  await context.files.mkdir(dirname(outputAbsolute), true);
  const media = await probeMedia(context, inputAbsolute, signal);
  const duration = Number.isFinite(media.duration) && media.duration > 0 ? media.duration : Math.max(...clips.map(clip => clip.startSeconds + clip.durationSeconds));
  const partial = `${outputAbsolute}.partial.mp4`;
  await context.files.remove(partial).catch(() => {});
  const calls: { method: string; args: unknown[] }[] = [{ method: "input", args: [inputAbsolute] }];
  for (const clip of clips) calls.push({ method: "input", args: [await context.resolvePath(clip.path, true)] });
  const filters: string[] = [];
  clips.forEach((clip, index) => {
    const delayMs = Math.max(0, Math.round(clip.startSeconds * 1000));
    filters.push(`[${index + 1}:a]aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo,atrim=duration=${Math.max(0.1, clip.durationSeconds)},asetpts=PTS-STARTPTS,adelay=${delayMs}|${delayMs}[a${index}]`);
  });
  if (clips.length === 1) {
    filters.push(`[a0]apad=whole_dur=${duration}[outa]`);
  } else {
    filters.push(`${clips.map((_, index) => `[a${index}]`).join("")}amix=inputs=${clips.length}:duration=longest:dropout_transition=0[amixed]`);
    filters.push(`[amixed]apad=whole_dur=${duration}[outa]`);
  }
  calls.push({ method: "complexFilter", args: [filters.join(";")] });
  calls.push({ method: "outputOptions", args: ["-map", "0:v:0", "-map", "[outa]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart"] });
  calls.push({ method: "output", args: [partial] });
  let failure: Error | undefined;
  await context.executeFfmpeg({
    directory: context.cwd,
    requestId: crypto.randomUUID(),
    options: { cwd: context.cwd },
    calls,
    operation: { method: "run", args: [] },
  }, event => { if (event.event === "error") failure = event.args[0] as Error; }, signal);
  if (failure) {
    await context.files.remove(partial).catch(() => {});
    throw failure;
  }
  await context.files.access(partial).catch(() => { throw new Error("对白混音结束但没有生成输出文件"); });
  await context.files.remove(outputAbsolute).catch(() => {});
  await context.files.rename(partial, outputAbsolute);
  return outputPath.replaceAll("\\", "/");
}
