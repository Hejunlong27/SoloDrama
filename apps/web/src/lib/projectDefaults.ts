import type { ComicStudioSettings, ShortDramaStudioSettings, SoloDramaProjectSettings } from "@solodrama/node-shared/projectSettings";
import type { StudioKind } from "@solodrama/node-shared/studioCatalog";
import { normalizeSkillName, normalizeStudioSkillId } from "@solodrama/node-shared/studioSkills";

export type ProjectSetupValue = Pick<SoloDramaProjectSettings,
  "name" | "aspectRatio" | "resolution" | "width" | "height" | "styleKey" | "stylePrompt" | "language" | "directorSkill"
  | "episodeCount" | "episodeSeconds" | "fps"> & {
  brief?: string;
  studioKind?: StudioKind;
  shortDrama?: ShortDramaStudioSettings;
  comic?: ComicStudioSettings;
  tts: Pick<SoloDramaProjectSettings["tts"], "voice" | "speed">;
};

export function buildProjectSettings(value: ProjectSetupValue, existing?: SoloDramaProjectSettings): SoloDramaProjectSettings {
  const now = new Date().toISOString();
  const existingShortDrama = existing?.shortDrama
    ? { ...existing.shortDrama, ...(existing.shortDrama.skillId ? { skillId: normalizeStudioSkillId(existing.shortDrama.skillId) } : {}) }
    : existing?.shortDrama;
  const shortDrama = value.shortDrama
    ? { ...(existingShortDrama ?? {}), ...value.shortDrama, ...(value.shortDrama.skillId ? { skillId: normalizeStudioSkillId(value.shortDrama.skillId) } : {}) }
    : existingShortDrama;
  const comic = value.comic
    ? { ...(existing?.comic ?? {}), ...value.comic }
    : existing?.comic;
  return {
    version: 1,
    id: existing?.id ?? crypto.randomUUID(),
    studioKind: value.studioKind ?? existing?.studioKind ?? "shortDrama",
    ...(shortDrama ? { shortDrama } : {}),
    ...(comic ? { comic } : {}),
    brief: value.brief ?? existing?.brief,
    name: value.name,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    aspectRatio: value.aspectRatio,
    resolution: value.resolution,
    width: value.width,
    height: value.height,
    styleKey: value.styleKey,
    stylePrompt: value.stylePrompt,
    language: value.language,
    directorSkill: normalizeSkillName(value.directorSkill) ?? value.directorSkill,
    episodeCount: value.episodeCount,
    episodeSeconds: value.episodeSeconds,
    fps: value.fps,
    generationModels: existing?.generationModels ?? {},
    tts: {
      voice: value.tts.voice,
      speed: value.tts.speed,
      language: value.language,
      format: existing?.tts.format ?? "mp3",
      sampleRate: existing?.tts.sampleRate ?? 44100,
      volume: existing?.tts.volume ?? 0,
    },
    jianying: existing?.jianying ?? {
      mode: "episode",
      includeCover: true,
      includeSubtitles: true,
      includeBgm: false,
      bgmPath: "",
      bgmVolume: 0.18,
      coverSeconds: 0.06,
    },
    pipeline: existing?.pipeline ?? {
      includeSubtitles: true,
      includeCover: false,
      includeBgm: false,
      bgmPath: "",
      bgmVolume: 0.18,
    },
    cover: {
      platform: value.aspectRatio,
      fontPath: existing?.cover.fontPath ?? "C:/Windows/Fonts/msyhbd.ttc",
      titleSize: Math.max(48, Math.round(value.width * 0.095)),
      subtitleSize: Math.max(28, Math.round(value.width * 0.042)),
      textPosition: existing?.cover.textPosition ?? "bottom",
      safeArea: existing?.cover.safeArea ?? 0.12,
      outline: existing?.cover.outline ?? 3,
      shadow: existing?.cover.shadow ?? 1,
    },
  };
}
