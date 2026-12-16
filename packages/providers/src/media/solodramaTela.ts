/** SOLODRAMA Tela 视频工作流 Provider。宿主注入本地 Tela 执行工具，Provider 只负责参数映射。 */

type MediaType = "image" | "video" | "audio";
type MediaInput =
  | { type: "url"; url: string; mimeType?: string; name?: string }
  | { type: "base64"; data: string; mimeType: string; name?: string }
  | { type: "binary"; data: Uint8Array; mimeType: string; name?: string };
type MediaAsset = MediaInput & { mediaType: MediaType };
type TelaRequest = {
  model: string;
  prompt: string;
  images?: MediaInput[];
  videos?: MediaInput[];
  audios?: MediaInput[];
  firstFrame?: MediaInput;
  lastFrame?: MediaInput;
  duration?: number;
  ratio?: string;
  resolution?: string;
  generateAudio?: boolean;
  other?: Record<string, unknown>;
};
type Context = {
  signal?: AbortSignal;
  tool: {
    tela?: {
      generate(request: {
        prompt: string;
        negativePrompt?: string;
        images?: MediaInput[];
        videos?: MediaInput[];
        audios?: MediaInput[];
        firstFrame?: MediaInput;
        lastFrame?: MediaInput;
        duration?: number;
        ratio?: string;
        resolution?: string;
        generateAudio?: boolean;
        seed?: number;
        size?: string;
        steps?: number;
        quant?: Record<string, string>;
      }, signal?: AbortSignal): Promise<MediaAsset[]>;
    };
  };
};
type ProviderModel = {
  id: string;
  label: string;
  type: "text" | "image" | "video" | "audio";
  [key: string]: unknown;
};

function optionalNumber(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function tela(context: Context) {
  if (!context.tool.tela) throw new Error("Tela 本地执行能力尚未初始化");
  return context.tool.tela;
}

export default {
  id: "solodramaTela",
  label: "Tela 视频工作流",
  version: "1.0.0",
  readme: "本地 Tela MiniMax-H3 加速视频工作流。默认 768P（480P/1088P 可切换），复用 ONEDRAMA 的 8 步蒸馏、Spark、24fps 与量化设置，并优先使用 Solodrama 均衡版 Hybrid INT8 底模，避免额外部署第二套 H3 底模。支持文本、首帧、多参考图、视频参考和音色参考；可通过 TELA_HOME、TELA_MODELS、TELA_CACHE、TELA_QUANT_TEXT 配置运行环境。",
  rules: [
    { type: "input", field: "home", title: "Tela 安装目录（留空使用 TELA_HOME）", value: "" },
    { type: "input", field: "models", title: "模型目录（留空使用 TELA_MODELS）", value: "" },
    { type: "input", field: "cache", title: "缓存目录（留空使用 TELA_CACHE）", value: "" },
    { type: "input", field: "vramBudget", title: "显存预算（如 7.5gb 或 22gb）", value: "" },
    { type: "input", field: "checkpoint", title: "底模文件名（留空优先均衡版 Hybrid INT8）", value: "" },
    { type: "input", field: "lora", title: "8 步 Turbo LoRA 文件名（留空自动检测）", value: "" },
    { type: "input", field: "checkpoint4Step", title: "4 步底模文件名（留空复用当前 8 步 Hybrid INT8 底模）", value: "" },
    { type: "input", field: "lora4Step", title: "4 步 Turbo LoRA 文件名（留空自动检测，缺失时禁用 4 步档）", value: "" },
    { type: "input", field: "textQuant", title: "文本编码器量化（留空使用 TELA_QUANT_TEXT 或 auto）", value: "" },
    { type: "input", field: "preset", title: "排障用外部 preset（优先 SOLODRAMA_TELA_PRESET，留空自动按均衡底模生成）", value: "" },
    { type: "inputNumber", field: "timeoutSeconds", title: "单次渲染超时秒数", value: 1200, props: { min: 30, max: 7200, step: 30 } },
    { type: "inputNumber", field: "serveStartupTimeoutSeconds", title: "Tela 常驻服务启动超时秒数", value: 240, props: { min: 30, max: 1800, step: 30 } },
  ],
  models: [{
    id: "minimaxH3Balanced",
    label: "MiniMax H3 均衡加速（Tela）",
    type: "video",
    category: "工作流视频",
    mode: ["text", "singleImage", "endFrameOptional", ["imageReference:9", "videoReference:3", "audioReference:3"]],
    audio: true,
    imageRatios: ["9:16", "16:9", "1:1"],
    durationResolutionMap: [{
      duration: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
      resolution: ["768P", "480P", "1088P"],
    }],
  }] satisfies ProviderModel[],
  async getPrice() {
    return { price: "¥0（本地）", tips: "Tela 在本机 GPU 推理，不按条计费；电费和设备折旧未计入。" };
  },
  async generateVideo(this: Context, request: TelaRequest): Promise<MediaAsset[]> {
    const other = request.other && typeof request.other === "object" ? request.other : {};
    const negativePrompt = typeof other.negativePrompt === "string" ? other.negativePrompt : undefined;
    const quant = other.quant && typeof other.quant === "object" && !Array.isArray(other.quant)
      ? Object.fromEntries(Object.entries(other.quant as Record<string, unknown>).filter((entry): entry is [string, string] => typeof entry[1] === "string")) : undefined;
    return tela(this).generate({
      prompt: request.prompt,
      negativePrompt,
      images: request.images,
      videos: request.videos,
      audios: request.audios,
      firstFrame: request.firstFrame,
      lastFrame: request.lastFrame,
      duration: request.duration,
      ratio: request.ratio,
      resolution: request.resolution || "768P",
      generateAudio: request.generateAudio,
      seed: optionalNumber(other.seed),
      size: typeof other.size === "string" ? other.size : undefined,
      steps: optionalNumber(other.steps),
      quant,
    }, this.signal);
  },
};
