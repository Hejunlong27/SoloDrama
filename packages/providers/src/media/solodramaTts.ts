type TtsProtocol = "openai" | "indexTts";
type MediaInput = { type: "url"; url: string; mimeType?: string; name?: string } | { type: "base64"; data: string; mimeType: string; name?: string } | { type: "binary"; data: Uint8Array; mimeType: string; name?: string };
type MediaAsset = MediaInput & { mediaType: "image" | "video" | "audio" };
type AudioRequest = {
  model: string;
  text?: string;
  prompt?: string;
  audios?: (MediaInput & { text?: string })[];
  voice?: string;
  speed?: number;
  volume?: number;
  pitch?: number;
  emotion?: string;
  language?: string;
  normalizeText?: boolean;
  format?: string;
  sampleRate?: number;
  bitrateKbps?: number;
  other?: Record<string, unknown>;
};
type Context = {
  config: {
    protocol?: TtsProtocol;
    baseUrl?: string;
    apiKey?: string;
    model?: string;
    defaultVoice?: string;
    language?: string;
    format?: string;
    timeoutSeconds?: number;
    extraHeadersJson?: string;
    extraBodyJson?: string;
  };
  signal?: AbortSignal;
  tool: { fetch: typeof fetch; errorMessage(value: unknown): string };
};

function stringValue(value: unknown) { return typeof value === "string" ? value.trim() : ""; }
function numberValue(value: unknown) { const number = Number(value); return Number.isFinite(number) ? number : undefined; }
function localUrl(value: string) { return /^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?(?:\/|$)/i.test(value); }
function endpointOf(baseUrl: string, protocol: TtsProtocol) {
  const fallback = protocol === "indexTts" ? "http://127.0.0.1:9880" : "http://127.0.0.1:8000";
  const base = (baseUrl || fallback).replace(/\/+$/, "");
  if (protocol === "indexTts") return /\/tts$/i.test(base) ? base : `${base}/tts`;
  return /\/v1\/audio\/speech$/i.test(base) ? base : `${base}/v1/audio/speech`;
}
function parseObject(value: unknown, label: string) {
  if (typeof value !== "string" || !value.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("必须是 JSON 对象");
    return parsed as Record<string, unknown>;
  } catch (error) {
    throw new Error(`${label} JSON 无效：${error instanceof Error ? error.message : String(error)}`);
  }
}
function normalizedLanguage(value: string) {
  const lower = value.toLowerCase();
  if (lower === "zh" || lower.startsWith("zh-") || lower === "chinese" || lower === "中文") return "ZH";
  if (lower === "en" || lower.startsWith("en-") || lower === "english" || lower === "英语") return "EN";
  if (lower === "es" || lower.startsWith("es-") || lower === "spanish" || lower === "西语") return "ES";
  if (lower === "ja" || lower.startsWith("ja-") || lower === "japanese") return "JA";
  return "ZH";
}
function base64OfAudio(input: MediaInput | undefined) {
  if (!input) return undefined;
  if (input.type === "base64") {
    const data = /^data:([^;,]+);base64,([\s\S]+)$/.exec(input.data);
    return { data: (data?.[2] ?? input.data).replace(/\s/g, ""), mimeType: data?.[1] ?? input.mimeType };
  }
  if (input.type === "binary") return { data: Buffer.from(input.data).toString("base64"), mimeType: input.mimeType };
  return undefined;
}
const emotionVectors: Array<[RegExp, number[]]> = [
  [/happy|joy|开心|高兴|喜悦|欢快/i, [1, 0, 0, 0, 0, 0, 0, 0]],
  [/angry|愤怒|生气|恼怒|怒吼/i, [0, 1, 0, 0, 0, 0, 0, 0]],
  [/sad|悲伤|难过|伤心|哭/i, [0, 0, 1, 0, 0, 0, 0, 0]],
  [/afraid|fear|tense|nervous|恐惧|害怕|紧张|焦虑/i, [0, 0, 0, 0.6, 0, 0, 0, 0.4]],
  [/disgust|厌恶|恶心/i, [0, 0, 0, 0, 1, 0, 0, 0]],
  [/melanchol|depress|忧郁|忧伤|低落/i, [0, 0, 0.35, 0, 0, 0.65, 0, 0]],
  [/surpris|惊讶|震惊|吃惊/i, [0, 0, 0, 0, 0, 0, 1, 0]],
  [/calm|gentle|neutral|平静|冷静|克制|温柔|沉稳/i, [0, 0, 0, 0, 0, 0, 0, 1]],
];
function emotionVectorFor(emotion: string) {
  if (!emotion.trim()) return undefined;
  const direct = emotionVectors.find(([pattern]) => pattern.test(emotion));
  return direct?.[1];
}
function toBase64Bytes(body: Uint8Array, contentType: string) {
  return {
    bytes: body,
    mimeType: contentType.split(";")[0]?.trim() || (body[0] === 0x52 && body[1] === 0x49 && body[2] === 0x46 && body[3] === 0x46 ? "audio/wav" : "audio/mpeg"),
  };
}
async function audioFromResponse(response: Response, fallbackFormat: string) {
  const payload = new Uint8Array(await response.arrayBuffer());
  if (!payload.length) throw new Error("TTS 服务返回了空音频");
  const contentType = response.headers.get("content-type")?.toLowerCase() || "";
  if (contentType.startsWith("audio/") || (payload[0] === 0x52 && payload[1] === 0x49 && payload[2] === 0x46 && payload[3] === 0x46)) {
    return toBase64Bytes(payload, contentType || (fallbackFormat === "wav" ? "audio/wav" : "audio/mpeg"));
  }
  let data: Record<string, unknown> = {};
  try { data = JSON.parse(new TextDecoder().decode(payload)) as Record<string, unknown>; }
  catch { throw new Error(`TTS 服务返回了无法识别的响应（HTTP ${response.status}，content-type=${contentType || "unknown"}）`); }
  if (data.ok === false) throw new Error(stringValue(data.error) || stringValue(data.message) || "TTS 服务返回失败");
  if (typeof data.audio_base64 === "string" && data.audio_base64.trim()) {
    const raw = data.audio_base64.replace(/^data:[^;]+;base64,/, "").replace(/\s/g, "");
    return { bytes: new Uint8Array(Buffer.from(raw, "base64")), mimeType: stringValue(data.mime_type) || "audio/wav" };
  }
  if (typeof data.error === "string" && data.error.trim()) throw new Error(data.error.trim());
  throw new Error("TTS 服务没有返回音频字节；IndexTTS 适配器需要新版 /tts 的 return_audio 能力（或返回 audio_base64）");
}
async function resolveReferenceBase64(fetchImpl: typeof fetch, request: AudioRequest, signal?: AbortSignal) {
  const input = request.audios?.[0];
  const direct = base64OfAudio(input);
  if (direct) return direct;
  if (input?.type === "url") {
    const response = await fetchImpl(input.url, { signal });
    if (!response.ok) throw new Error(`读取音色参考音频失败（HTTP ${response.status}）`);
    return { data: Buffer.from(await response.arrayBuffer()).toString("base64"), mimeType: input.mimeType || response.headers.get("content-type") || "audio/wav" };
  }
  return undefined;
}
async function generateAudio(this: Context, request: AudioRequest): Promise<MediaAsset[]> {
  const text = (request.text ?? request.prompt ?? "").trim();
  if (!text) throw new Error("请输入待朗读文本或语音提示词");
  const protocol = this.config.protocol ?? "indexTts";
  const endpoint = endpointOf(this.config.baseUrl ?? "", protocol);
  const other = request.other ?? {};
  const speed = numberValue(other.speed) ?? request.speed ?? 1;
  const format = request.format || this.config.format || "wav";
  const language = request.language || this.config.language || "zh-CN";
  const emotion = stringValue(other.emotion) || request.emotion || "";
  const instructions = stringValue(other.instructions);
  const durationFactor = numberValue(other.durationFactor);
  const temperature = numberValue(other.temperature);
  const extraBody = parseObject(this.config.extraBodyJson, "附加请求体");
  const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "audio/*,application/json,application/octet-stream", ...parseObject(this.config.extraHeadersJson, "附加请求头") as Record<string, string> };
  if (this.config.apiKey?.trim()) headers.Authorization = `Bearer ${this.config.apiKey.trim().replace(/^Bearer\s+/i, "")}`;
  const timeout = Math.max(10, this.config.timeoutSeconds ?? 300);
  const signal = this.signal ? AbortSignal.any([this.signal, AbortSignal.timeout(timeout * 1000)]) : AbortSignal.timeout(timeout * 1000);
  if (protocol === "indexTts") {
    const reference = await resolveReferenceBase64(this.tool.fetch, request, signal);
    const voice = stringValue(other.voice) || request.voice || this.config.defaultVoice || "";
    if (!reference && !voice) throw new Error("IndexTTS 2.5 需要参考音频：请为角色提供 voiceReferencePath，或改用 Qwen3-TTS 设计音色");
    if (!reference && voice && !voice.startsWith("data:") && !/^[A-Za-z]:[\\/]|^\//.test(voice)) {
      throw new Error("IndexTTS 2.5 的 voice 必须是参考音频（工作区音频参考或服务端可访问的文件路径）");
    }
    const vector = Array.isArray(other.emoVector) ? (other.emoVector as unknown[]).map(Number).filter(Number.isFinite).slice(0, 8)
      : emotionVectorFor(emotion);
    const body: Record<string, unknown> = {
      ...extraBody,
      text,
      lang: normalizedLanguage(language),
      duration_factor: durationFactor ?? Math.min(2, Math.max(0.5, 1 / Math.max(0.25, speed))),
      return_audio: true,
      ...(reference ? { spk_audio_base64: reference.data, spk_audio_mime: reference.mimeType } : { spk_audio_prompt: voice }),
      ...(vector?.length === 8 ? { emo_vector: vector } : {}),
      ...(temperature !== undefined ? { temperature } : {}),
    };
    const response = await this.tool.fetch(endpoint, { method: "POST", headers, body: JSON.stringify(body), signal });
    if (!response.ok) {
      const detail = (await response.text().catch(() => "")).slice(0, 2000);
      throw new Error(`IndexTTS 2.5 请求失败（HTTP ${response.status}）：${detail || "无错误正文"}`);
    }
    const audio = await audioFromResponse(response, "wav");
    return [{ type: "binary", data: audio.bytes, mimeType: audio.mimeType, mediaType: "audio" }];
  }
  const body: Record<string, unknown> = {
    ...extraBody,
    model: this.config.model || request.model || "tts-1",
    input: text,
    voice: stringValue(other.voice) || request.voice || this.config.defaultVoice || "alloy",
    response_format: format,
    speed,
    ...(instructions ? { instructions } : {}),
  };
  const response = await this.tool.fetch(endpoint, { method: "POST", headers, body: JSON.stringify(body), signal });
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 2000);
    throw new Error(`TTS 请求失败（HTTP ${response.status}）：${detail || "无错误正文"}`);
  }
  const audio = await audioFromResponse(response, format);
  return [{ type: "binary", data: audio.bytes, mimeType: audio.mimeType, mediaType: "audio" }];
}
export default {
  id: "solodramaTts",
  label: "SoloDrama TTS",
  icon: "",
  version: "1.1.1",
  apiKeyOptional: true,
  readme: `# SoloDrama TTS

支持 OpenAI TTS 兼容接口与 ONEDRAMA 的 IndexTTS 2.5 服务。

- OpenAI 兼容：\`POST {baseUrl}/v1/audio/speech\`
- IndexTTS 2.5：\`POST {baseUrl}/tts\`，发送 \`text\`、\`spk_audio_base64\`（或无参考时的 \`spk_audio_prompt\`）、\`lang\`、\`duration_factor\`、\`emo_vector\` 与 \`return_audio: true\`；服务返回 WAV 字节。
- IndexTTS 的 8 维情绪向量顺序为 happy, angry, sad, afraid, disgusted, melancholic, surprised, calm。
- 本地地址默认成本为 0；第三方地址费用未知时不会显示为 0。`,
  rules: [
    { type: "select", field: "protocol", title: "接口协议", value: "indexTts", options: [{ label: "ONEDRAMA IndexTTS 2.5", value: "indexTts" }, { label: "OpenAI TTS 兼容接口", value: "openai" }] },
    { type: "input", field: "baseUrl", title: "服务地址", value: "http://127.0.0.1:9880", props: { placeholder: "IndexTTS: http://127.0.0.1:9880/tts" } },
    { type: "input", field: "apiKey", title: "API Key（本地可留空）", value: "", props: { type: "password", showPassword: true, autocomplete: "off" } },
    { type: "input", field: "model", title: "请求模型名", value: "indextts" },
    { type: "input", field: "defaultVoice", title: "默认音色 ID / 参考音频路径", value: "", props: { placeholder: "优先使用请求里的音频参考" } },
    { type: "input", field: "language", title: "默认语言", value: "zh-CN" },
    { type: "select", field: "format", title: "默认输出格式", value: "wav", options: [{ label: "WAV（推荐）", value: "wav" }, { label: "MP3", value: "mp3" }, { label: "FLAC", value: "flac" }, { label: "OPUS", value: "opus" }, { label: "PCM", value: "pcm" }] },
    { type: "inputNumber", field: "timeoutSeconds", title: "请求超时（秒）", value: 300, props: { min: 10, max: 1800, step: 10 } },
    { type: "textarea", field: "extraHeadersJson", title: "附加请求头 JSON", value: "{}", props: { rows: 3 } },
    { type: "textarea", field: "extraBodyJson", title: "附加请求体 JSON", value: "{}", props: { rows: 3 } },
  ],
  models: [
    { id: "indexTts25", label: "IndexTTS 2.5（音色克隆/配音）", type: "audio" as const, voices: [{ title: "自定义参考音频", voice: "reference" }], rules: [
      { type: "input", field: "voice", title: "参考音频路径或音色 ID", value: "", props: { placeholder: "留空时使用角色的音色参考" } },
      { type: "inputNumber", field: "speed", title: "语速倍率", value: 1, props: { min: 0.25, max: 4, step: 0.05 } },
      { type: "input", field: "emotion", title: "情绪提示（可选）", value: "", props: { placeholder: "例如：克制、紧张、温柔" } },
      { type: "input", field: "instructions", title: "表演说明（可选）", value: "" },
      { type: "inputNumber", field: "durationFactor", title: "IndexTTS 时长系数（可选）", value: 1, props: { min: 0.5, max: 2, step: 0.05 } },
      { type: "inputNumber", field: "temperature", title: "采样温度（可选）", value: 0.8, props: { min: 0, max: 2, step: 0.05 } },
    ] },
    { id: "openaiTtsCompatible", label: "OpenAI TTS 兼容", type: "audio" as const, voices: [{ title: "自定义音色 ID", voice: "alloy" }], rules: [
      { type: "input", field: "voice", title: "音色 ID", value: "", props: { placeholder: "例如：alloy，或第三方服务支持的声音名称" } },
      { type: "inputNumber", field: "speed", title: "语速倍率", value: 1, props: { min: 0.25, max: 4, step: 0.05 } },
      { type: "input", field: "instructions", title: "表演说明（可选）", value: "" },
    ] },
  ],
  generateAudio,
  getPrice(this: Context, request: ProviderPriceRequest) {
    if (request.type !== "audio") return Promise.resolve(null);
    const baseUrl = typeof this.config.baseUrl === "string" ? this.config.baseUrl : "";
    return Promise.resolve(localUrl(baseUrl) ? { price: "0", tips: "本地或自建 TTS 服务，未产生供应商费用" } : null);
  },
};
