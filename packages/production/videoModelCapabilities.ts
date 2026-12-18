export type VideoPromptMode = "h3" | "happywan" | "general";
export type VideoReferenceMode = "perShot" | "wholeGrid" | "standard";

export type VideoModelLike = {
  providerId?: string;
  modelId?: string;
  label?: string;
  durationResolutionMap?: { duration: number[]; resolution: string[] }[];
};

export type VideoModelCapability = {
  family: VideoPromptMode;
  promptMode: VideoPromptMode;
  promptField: "h3VideoPrompt" | "happywanVideoPrompt" | "videoPrompt";
  referenceMode: VideoReferenceMode;
  maxDurationSeconds: number;
  maxImageReferences: number;
  supportsMultiShot: boolean;
  label: string;
};

export type PromptCarrier = {
  h3VideoPrompt?: string;
  happywanVideoPrompt?: string;
  videoPrompt?: string;
  generationOptions?: { videoPromptMode?: VideoPromptMode } | undefined;
};

export function promptFieldOf(mode: VideoPromptMode) {
  if (mode === "h3") return "h3VideoPrompt" as const;
  if (mode === "happywan") return "happywanVideoPrompt" as const;
  return "videoPrompt" as const;
}

export function resolveVideoModelCapability(model?: VideoModelLike): VideoModelCapability {
  const identity = [model?.providerId, model?.modelId, model?.label]
    .filter(Boolean)
    .join(" ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase();
  const happyWan = /happy\s*wan/.test(identity);
  const h3 = model?.providerId === "solodramaTela" || /minimax[-\s_]*h3|\bh3\b/.test(identity);
  const family: VideoPromptMode = happyWan ? "happywan" : h3 ? "h3" : "general";
  const durations = (model?.durationResolutionMap ?? [])
    .flatMap(item => item.duration)
    .filter(value => Number.isFinite(value) && value > 0);
  const maxDurationSeconds = durations.length
    ? Math.max(...durations)
    : family === "happywan"
      ? 45
      : 15;
  return {
    family,
    promptMode: family,
    promptField: promptFieldOf(family),
    referenceMode: family === "happywan" ? "wholeGrid" : family === "h3" ? "perShot" : "standard",
    maxDurationSeconds,
    maxImageReferences: family === "happywan" ? 50 : family === "h3" ? 9 : 6,
    supportsMultiShot: family === "happywan",
    label: family === "happywan"
      ? `HappyWan · ${maxDurationSeconds} 秒多镜合生`
      : family === "h3"
        ? "H3 · 逐镜首帧"
        : "通用视频 · 逐镜生成",
  };
}

export function shotPromptForMode(shot: PromptCarrier, mode: VideoPromptMode) {
  if (mode === "h3") {
    const h3Prompt = shot.h3VideoPrompt?.trim();
    if (h3Prompt) return h3Prompt;
    const activeMode = shot.generationOptions?.videoPromptMode ?? "h3";
    return activeMode === "h3" ? shot.videoPrompt?.trim() ?? "" : "";
  }
  if (mode === "happywan") return shot.happywanVideoPrompt?.trim() ?? "";
  const activeMode = shot.generationOptions?.videoPromptMode;
  return activeMode && activeMode !== "general" ? "" : shot.videoPrompt?.trim() ?? "";
}

export function setShotPromptForMode(shot: PromptCarrier, mode: VideoPromptMode, prompt: string) {
  if (mode === "h3") shot.h3VideoPrompt = prompt;
  else if (mode === "happywan") shot.happywanVideoPrompt = prompt;
  else shot.videoPrompt = prompt;
}

export function normalizeVideoTaskDuration(seconds: number, capability: VideoModelCapability) {
  if (!Number.isFinite(seconds) || seconds <= 0) return capability.maxDurationSeconds;
  if (capability.family !== "happywan") return seconds;
  return Math.max(2, Math.min(capability.maxDurationSeconds, Math.round(seconds)));
}

export function groupVideoShots<T extends { sceneId: string; duration: number }>(shots: T[], capability: VideoModelCapability): T[][] {
  if (!capability.supportsMultiShot) return shots.map(shot => [shot]);
  const groups: T[][] = [];
  let bucket: T[] = [];
  let duration = 0;
  const flush = () => {
    if (!bucket.length) return;
    groups.push(bucket);
    bucket = [];
    duration = 0;
  };
  for (const shot of shots) {
    const shotDuration = Number.isFinite(shot.duration) && shot.duration > 0 ? shot.duration : 0;
    if (bucket.length && (bucket[0]!.sceneId !== shot.sceneId || duration + shotDuration > capability.maxDurationSeconds + 0.001)) flush();
    bucket.push(shot);
    duration += shotDuration;
  }
  flush();
  return groups;
}

export function modelRuleDefaults(rules: unknown) {
  if (!Array.isArray(rules)) return {} as Record<string, unknown>;
  const values: Record<string, unknown> = {};
  for (const rule of rules) {
    if (!rule || typeof rule !== "object" || Array.isArray(rule)) continue;
    const entry = rule as Record<string, unknown>;
    if (typeof entry.field === "string" && Object.hasOwn(entry, "value")) values[entry.field] = entry.value;
  }
  return values;
}

export function modelParameterValues(rules: unknown, stored?: Record<string, unknown>) {
  const defaults = modelRuleDefaults(rules);
  const allowed = new Set((Array.isArray(rules) ? rules : []).flatMap(rule => {
    if (!rule || typeof rule !== "object" || Array.isArray(rule)) return [];
    const field = (rule as Record<string, unknown>).field;
    return typeof field === "string" ? [field] : [];
  }));
  if (!allowed.size) return {};
  const values = { ...defaults };
  if (stored) for (const [key, value] of Object.entries(stored)) if (allowed.has(key)) values[key] = value;
  return values;
}
