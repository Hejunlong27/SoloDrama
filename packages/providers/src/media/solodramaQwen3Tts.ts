type MediaInput = { type: "url"; url: string; mimeType?: string; name?: string } | { type: "base64"; data: string; mimeType: string; name?: string } | { type: "binary"; data: Uint8Array; mimeType: string; name?: string };
type MediaAsset = MediaInput & { mediaType: "image" | "video" | "audio" };
type AudioRequest = {
  model: string;
  text?: string;
  prompt?: string;
  audios?: (MediaInput & { text?: string })[];
  voice?: string;
  speed?: number;
  language?: string;
  format?: string;
  other?: Record<string, unknown>;
};
type Context = {
  config: { baseUrl?: string; apiKey?: string; timeoutSeconds?: number; language?: string };
  signal?: AbortSignal;
  tool: { fetch: typeof fetch };
};

function stringValue(value: unknown) { return typeof value === "string" ? value.trim() : ""; }
function numberValue(value: unknown) { const valueNumber = Number(value); return Number.isFinite(valueNumber) ? valueNumber : undefined; }
function localUrl(value: string) { return /^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?(?:\/|$)/i.test(value); }
function designEndpoint(baseUrl: string) {
  const base = (baseUrl || "http://127.0.0.1:9890").replace(/\/+$/, "");
  return /\/design$/i.test(base) ? base : `${base}/design`;
}
function normalizedLanguage(value: string) {
  const lower = value.toLowerCase();
  if (lower === "en" || lower.startsWith("en-") || lower === "english") return "English";
  return "Chinese";
}
async function generateAudio(this: Context, request: AudioRequest): Promise<MediaAsset[]> {
  const text = (request.text ?? request.prompt ?? "").trim();
  if (!text) throw new Error("Qwen3-TTS 音色设计需要试听文本");
  const other = request.other ?? {};
  const instruct = stringValue(other.instructions) || stringValue(other.instruct) || stringValue(other.designPrompt);
  if (!instruct) throw new Error("Qwen3-TTS 音色设计需要填写音色描述（designPrompt / instructions）");
  const body: Record<string, unknown> = {
    text,
    instruct,
    language: normalizedLanguage(request.language || this.config.language || "zh-CN"),
    ...(numberValue(other.seed) !== undefined ? { seed: Math.trunc(numberValue(other.seed)!) } : {}),
  };
  const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "audio/*,application/json,application/octet-stream" };
  if (this.config.apiKey?.trim()) headers.Authorization = `Bearer ${this.config.apiKey.trim().replace(/^Bearer\s+/i, "")}`;
  const timeout = Math.max(10, this.config.timeoutSeconds ?? 600);
  const signal = this.signal ? AbortSignal.any([this.signal, AbortSignal.timeout(timeout * 1000)]) : AbortSignal.timeout(timeout * 1000);
  const response = await this.tool.fetch(designEndpoint(this.config.baseUrl ?? ""), { method: "POST", headers, body: JSON.stringify(body), signal });
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 2000);
    throw new Error(`Qwen3-TTS VoiceDesign 请求失败（HTTP ${response.status}）：${detail || "无错误正文"}`);
  }
  const contentType = response.headers.get("content-type")?.toLowerCase() || "";
  const payload = new Uint8Array(await response.arrayBuffer());
  if (!payload.length) throw new Error("Qwen3-TTS 返回了空音频");
  if (contentType.startsWith("audio/") || (payload[0] === 0x52 && payload[1] === 0x49 && payload[2] === 0x46 && payload[3] === 0x46)) {
    return [{ type: "binary", data: payload, mimeType: contentType.startsWith("audio/") ? contentType.split(";")[0]! : "audio/wav", mediaType: "audio" }];
  }
  let data: Record<string, unknown> = {};
  try { data = JSON.parse(new TextDecoder().decode(payload)) as Record<string, unknown>; }
  catch { throw new Error("Qwen3-TTS 返回了无法识别的响应"); }
  if (typeof data.audio_base64 === "string" && data.audio_base64.trim()) {
    return [{ type: "binary", data: new Uint8Array(Buffer.from(data.audio_base64.replace(/\s/g, ""), "base64")), mimeType: stringValue(data.mime_type) || "audio/wav", mediaType: "audio" }];
  }
  throw new Error(stringValue(data.error) || stringValue(data.message) || "Qwen3-TTS 没有返回音频");
}
export default {
  id: "solodramaQwen3Tts",
  label: "SoloDrama Qwen3-TTS VoiceDesign",
  icon: "",
  version: "1.0.1",
  apiKeyOptional: true,
  readme: `# SoloDrama Qwen3-TTS VoiceDesign

ONEDRAMA 音色设计服务适配器。按自然语言描述设计角色音色，输出 WAV 试听/克隆参考音频。

- 接口：\`POST {baseUrl}/design\`，JSON：\`{ text, instruct, language, seed? }\`
- 返回：\`audio/wav\` 字节
- 典型端口：\`9890\`
- 该服务只负责设计音色；对白量产交给 IndexTTS 2.5。`,
  rules: [
    { type: "input", field: "baseUrl", title: "服务地址", value: "http://127.0.0.1:9890", props: { placeholder: "http://127.0.0.1:9890" } },
    { type: "input", field: "apiKey", title: "API Key（本地可留空）", value: "", props: { type: "password", showPassword: true, autocomplete: "off" } },
    { type: "input", field: "language", title: "默认语言", value: "zh-CN" },
    { type: "inputNumber", field: "timeoutSeconds", title: "请求超时（秒）", value: 600, props: { min: 10, max: 1800, step: 10 } },
  ],
  models: [{
    id: "qwen3VoiceDesign",
    label: "Qwen3-TTS 音色设计（VoiceDesign）",
    type: "audio" as const,
    voices: [],
    rules: [
      { type: "input", field: "instructions", title: "音色描述", value: "", props: { type: "textarea", rows: 3, placeholder: "例如：26岁女性，声线清亮偏冷，语速克制，普通话标准" } },
    ],
  }],
  generateAudio,
  getPrice(this: Context, request: ProviderPriceRequest) {
    if (request.type !== "audio") return Promise.resolve(null);
    const baseUrl = typeof this.config.baseUrl === "string" ? this.config.baseUrl : "";
    return Promise.resolve(localUrl(baseUrl) ? { price: "0", tips: "本地 Qwen3-TTS 音色设计服务，不产生供应商费用" } : null);
  },
};
