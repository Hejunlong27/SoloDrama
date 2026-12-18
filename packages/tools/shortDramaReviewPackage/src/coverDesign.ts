import { readFile } from "@solodrama/file";
import type { ProductionAsset, ProductionDocument, ProductionShot } from "@solodrama/production";
import type { MediaModel, ToolContext } from "@solodrama/tools-scaffold/runtime";
import { resolveMediaProviderId } from "@solodrama/tools-scaffold/mediaCompat";
import { resolvePlatform } from "./platforms";
import { coverPlanSchema, type CoverPlan, type CoverPlanRequest, type GenerateCoverRequest, type PluginConfig } from "./types";

type CoverComposition = CoverPlan["composition"];
type CoverTextPosition = CoverPlan["textPosition"];
type CoverStyle = CoverPlan["style"];
type CoverReference = CoverPlan["references"][number];

type StylePreset = {
  label: string;
  composition: CoverComposition;
  textPosition: CoverTextPosition;
  palette: string;
  lighting: string;
  background: string;
  typography: { fill: string; outline: string; depth: string };
  marketPattern: string;
  negative: string[];
};

const productionPath = ".solodrama/production.json";

const stylePresets: Record<CoverStyle, StylePreset> = {
  romance: {
    label: "情感婚恋/甜宠",
    composition: "couple",
    textPosition: "bottomCenter",
    palette: "warm ivory, champagne gold, blush pink, deep cocoa and soft skin tones",
    lighting: "romantic cinematic key light, glowing rim light, warm bokeh and soft realistic skin",
    background: "luxury wedding or intimate domestic setting with depth, flowers, candles and cinematic bokeh",
    typography: { fill: "champagne-gold and ivory gradient", outline: "thin dark chocolate outline", depth: "subtle beveled 3D relief" },
    marketPattern: "爆款婚恋封面常见双人胸像、女性脸部清楚位于上半区、男主在后方形成保护关系，标题集中在下方 25%-32%，暖金色或奶油白衬线标题最有辨识度。",
    negative: ["flat stock-photo couple", "empty lower title area", "oversized empty background"],
  },
  family: {
    label: "亲情/萌宝/家庭",
    composition: "family",
    textPosition: "bottomCenter",
    palette: "sunny cream, honey gold, sky blue, soft green and warm family colors",
    lighting: "bright natural daylight, soft face fill, cheerful cinematic contrast",
    background: "bright home, garden or celebratory family environment with children and supportive adult group",
    typography: { fill: "warm cream-to-gold gradient", outline: "dark caramel outline", depth: "rounded dimensional lettering" },
    marketPattern: "亲情萌宝封面采用家庭人物簇拥、儿童在前景或视觉中心，表情直接、信息密度高，标题常占下方三分之一并配暖色大字。",
    negative: ["cold color grade", "single isolated character", "adult-only composition"],
  },
  revenge: {
    label: "豪门复仇/身份反转",
    composition: "hero",
    textPosition: "bottomCenter",
    palette: "black, crimson, antique gold and cold ivory",
    lighting: "high-contrast luxury interior lighting, hard rim light, glossy shadows",
    background: "dark luxury mansion, courtroom, corporate office or opulent staircase with hostile supporting cast behind",
    typography: { fill: "metallic antique gold", outline: "deep black outline", depth: "strong embossed serif with cinematic shadow" },
    marketPattern: "复仇爽剧封面强调中心女主权力姿态、黑色红金主色、反派在背后压暗，标题常为两行金属金大字并占据下方三分之一。",
    negative: ["soft pastel tone", "cute styling", "weak central pose"],
  },
  fantasy: {
    label: "玄幻/仙侠/古装",
    composition: "ensemble",
    textPosition: "bottomCenter",
    palette: "dark crimson, molten gold, jade, silver and smoky black",
    lighting: "epic fantasy rim light, glowing magical particles, dramatic volumetric atmosphere",
    background: "ornate palace, dragon motif, enchanted forest or costume-world montage with layered supporting figures",
    typography: { fill: "molten gold and pale silver", outline: "black and deep red double outline", depth: "heavy sculpted metal lettering with ornate flourishes" },
    marketPattern: "玄幻封面常用人物群像、神兽或法阵叠层、红黑金高饱和配色，标题使用厚重立体书法或金属字，几乎占满下方 30%。",
    negative: ["modern city", "plain modern clothing", "thin minimal typography"],
  },
  urban: {
    label: "都市/职场/逆袭",
    composition: "couple",
    textPosition: "lowerLeft",
    palette: "midnight blue, neon cyan, warm amber, ivory and graphite",
    lighting: "cinematic neon city lighting, cool-warm split, glossy highlights and atmospheric haze",
    background: "modern skyline, glass office, luxury car or night street with strong perspective",
    typography: { fill: "ivory and pale gold", outline: "smoky black outline", depth: "sleek high-contrast English or serif display lettering" },
    marketPattern: "都市封面常采用夜景双人构图、冷蓝和暖光分区、人物占据中上部，标题在左下或下方偏左以打破居中模板感。",
    negative: ["daytime flat lighting", "empty city background", "generic fashion editorial"],
  },
  suspense: {
    label: "悬疑/暗恋/秘密",
    composition: "closeUp",
    textPosition: "lowerLeft",
    palette: "deep teal, midnight blue, silver, muted skin and a single warm accent",
    lighting: "low-key cinematic lighting, partial face shadow, narrow rim light, mist and shallow focus",
    background: "rain, night window, dark corridor or blurred secret interior",
    typography: { fill: "cold silver and ivory", outline: "black-blue outline", depth: "elegant thin serif with restrained glow" },
    marketPattern: "悬疑封面更克制，偏侧脸、眼神和局部遮挡，大面积暗部留出细体标题，文字通常在左侧或下方，避免喜庆暖金模板。",
    negative: ["bright festive colors", "large smiling group", "comedy styling"],
  },
  comedy: {
    label: "轻喜/反差/爽感",
    composition: "family",
    textPosition: "bottomCenter",
    palette: "bright coral, lemon, sky blue, mint and saturated cream",
    lighting: "bright playful commercial lighting, crisp faces and colorful highlights",
    background: "exaggerated everyday situation, colorful props and expressive supporting cast",
    typography: { fill: "white, coral and lemon gradient", outline: "bold dark outline", depth: "playful inflated 3D lettering" },
    marketPattern: "轻喜封面人物表情夸张、配色明亮、标题字体圆润厚实且带明显 3D 或贴纸感，信息一眼可读。",
    negative: ["grim tragedy tone", "muted monochrome", "thin elegant serif"],
  },
  costume: {
    label: "古装权谋/宫廷",
    composition: "ensemble",
    textPosition: "bottomCenter",
    palette: "royal crimson, jade, aged gold, ink black and porcelain white",
    lighting: "palace candlelight, deep shadows and luxurious fabric highlights",
    background: "imperial palace, throne room, embroidered screens and layered court figures",
    typography: { fill: "aged gold and porcelain ivory", outline: "ink-black outline", depth: "ornate carved-calligraphy lettering" },
    marketPattern: "古装权谋封面常以中轴人物和宫廷群像建立等级关系，服饰纹理清晰，标题采用书法/雕刻感金字并占据下方安全区。",
    negative: ["modern clothing", "neon lighting", "minimalist poster"],
  },
};

function pathJoin(...parts: string[]) {
  return parts.filter(Boolean).map(part => part.replaceAll("\\", "/").replace(/^\/+|\/+$/g, "")).join("/");
}

async function readProduction(context: ToolContext): Promise<ProductionDocument> {
  if (context.production) return context.production.get();
  return JSON.parse(await readFile(await context.resolvePath(productionPath, true), "utf8")) as ProductionDocument;
}

function assetMap(document: ProductionDocument) {
  return new Map(document.assets.map(asset => [asset.id, asset]));
}

function entityAssetIds(document: ProductionDocument, item: { masterImageAssetId?: string; variants?: Array<{ assetId?: string }>; referenceImages?: Array<{ assetId: string }>; clothingVersions?: Array<{ assetIds: string[] }> }) {
  const assets = assetMap(document);
  return [...new Set([
    item.masterImageAssetId,
    ...(item.variants ?? []).map(variant => variant.assetId),
    ...(item.referenceImages ?? []).map(reference => reference.assetId),
    ...(item.clothingVersions ?? []).flatMap(version => version.assetIds),
  ].filter((id): id is string => Boolean(id)))].filter(id => assets.get(id)?.type === "image");
}

function storyboardAssetIds(shot: ProductionShot) {
  return [shot.storyboardAssetId, shot.firstFrameAssetId, shot.shotImageAssetId, shot.blockingAssetId].filter((id): id is string => Boolean(id));
}

async function referenceFromAsset(context: ToolContext, asset: ProductionAsset, label: string): Promise<CoverReference> {
  const mimeType = asset.mimeType || await context.files.detectImageMimeType(await context.resolvePath(asset.path, true), true) || "image/png";
  return { path: asset.path, mimeType, label };
}

async function chooseReferences(context: ToolContext, document: ProductionDocument, requested?: string[]) {
  if (requested?.length) {
    return Promise.all(requested.map(async (path, index): Promise<CoverReference> => ({
      path,
      mimeType: await context.files.detectImageMimeType(await context.resolvePath(path, true), true) || "image/png",
      label: `用户指定参考图 ${index + 1}`,
    })));
  }
  const assets = assetMap(document);
  const references: CoverReference[] = [];
  const add = async (assetId: string | undefined, label: string) => {
    const asset = assetId ? assets.get(assetId) : undefined;
    if (!asset || asset.type !== "image" || references.some(item => item.path === asset.path)) return;
    references.push(await referenceFromAsset(context, asset, label));
  };
  for (const character of document.characters.slice(0, 5)) {
    for (const assetId of entityAssetIds(document, character).slice(0, 2)) await add(assetId, `角色 ${character.name}`);
  }
  for (const location of document.locations.slice(0, 2)) {
    for (const assetId of entityAssetIds(document, location).slice(0, 1)) await add(assetId, `场景 ${location.name}`);
  }
  const shots = document.episodes.flatMap(episode => episode.scenes.flatMap(scene => scene.shots));
  const storyboard = shots.find(shot => storyboardAssetIds(shot).length && [shot.firstFramePrompt, shot.videoPrompt, shot.h3VideoPrompt].some(Boolean));
  for (const assetId of storyboardAssetIds(storyboard ?? {} as ProductionShot).slice(0, 2)) await add(assetId, "分镜与镜头参考");
  if (!references.length) {
    for (const asset of document.assets.filter(item => item.type === "image").slice(0, 6)) await add(asset.id, asset.name || "项目图片素材");
  }
  if (!references.length) throw new Error("没有可用于图生图封面的角色、场景或分镜图片");
  return references.slice(0, 16);
}

function languageText(language: CoverPlan["language"]) {
  if (language === "zh") return {
    label: "中文",
    font: "premium Chinese cinematic display lettering, thick calligraphic or modern serif strokes, sculpted 3D bevel and clean counters",
    exact: "Use the supplied Chinese characters exactly. Do not translate, romanize, or convert between Simplified and Traditional forms.",
  };
  if (language === "es") return {
    label: "西语",
    font: "Latin American telenovela cover lettering, expressive high-contrast serif with elegant italic accents and readable counters",
    exact: "Use Spanish accents and punctuation exactly as supplied. Do not translate or remove diacritics.",
  };
  return {
    label: "英语",
    font: "premium English short-drama poster lettering, high-contrast condensed serif or bold cinematic sans, precise kerning",
    exact: "Use the English title exactly as supplied. Do not add or omit words.",
  };
}

function textPositionInstruction(position: CoverTextPosition) {
  if (position === "lowerLeft") return "Place the title block in the lower-left third. Keep the right side visually open enough for the main character silhouette.";
  if (position === "lowerRight") return "Place the title block in the lower-right third with a strong left-facing character composition.";
  if (position === "center") return "Place the title block in the central lower-middle area, but never cover eyes or faces.";
  return "Place the title block centered in the lower third, with generous top and side padding and a clear gap below the faces.";
}

function buildPrompt(plan: Omit<CoverPlan, "prompt" | "negativePrompt">, referenceLabels: string[], episodeCount: number) {
  const language = languageText(plan.language);
  const subtitle = plan.subtitle ? `Secondary line, rendered exactly: "${plan.subtitle}".` : "Do not add any series line, episode count or additional text.";
  return [
    "Create one finished, ready-to-publish vertical TikTok short-drama cover as a single bitmap image.",
    `Target canvas: ${plan.width}x${plan.height}, strict 3:4 aspect ratio. Compose with safe margins because the final package may normalize to exact 3:4 without changing the baked-in text.`,
    `Language: ${language.label}. ${language.exact}`,
    `Exact main title text, fully baked into the image: "${plan.title}".`,
    subtitle,
    "All lettering must be generated by the image model as part of the artwork. Do not leave a blank title area for later typography.",
    `Composition: ${plan.composition}. ${stylePresets[plan.style].marketPattern}`,
    "Keep all faces and eyes in the upper or middle half. Use a strong foreground-background hierarchy, cinematic depth, realistic skin and premium poster finish.",
    `Text layout: ${textPositionInstruction(plan.textPosition)} The title must be highly legible at phone-feed thumbnail size, with no clipped strokes.`,
    `Typography design: ${plan.typography.direction} ${language.font}. Fill: ${plan.typography.fill}. Outline: ${plan.typography.outline}. Depth: ${plan.typography.depth}. ${plan.typography.caseStyle}.`,
    `Palette: ${plan.palette}.`,
    `Lighting: ${plan.lighting}.`,
    `Background: ${plan.background}.`,
    `Reference roles: ${referenceLabels.join("; ")}. Preserve character identity, facial structure, hairstyle, costume and key location details. Do not copy layout, lettering or watermarks from any reference.`,
    "The final image must contain only the supplied title and optional supplied subtitle. No episode count, no platform UI, no logos, no watermarks, no random extra text.",
    "No empty studio backdrop. Subject must fill the frame. The finished cover should look like a high-performing short-drama poster, not a generic stock photo.",
  ].join("\n");
}

export async function planShortDramaCover(context: ToolContext, config: PluginConfig, request: CoverPlanRequest, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const document = await readProduction(context);
  const platform = resolvePlatform(request.platform ?? config.defaultPlatform, config.coverWidth, config.coverHeight);
  const style = request.style ?? config.defaultCoverStyle;
  const preset = stylePresets[style];
  const language = request.language;
  const composition = request.composition ?? preset.composition;
  const textPosition = request.textPosition ?? preset.textPosition;
  const title = request.title?.trim() || document.name.trim();
  if (!title) throw new Error("封面标题不能为空");
  const references = await chooseReferences(context, document, request.referencePaths);
  const languageTypography = languageText(language);
  const typography = {
    direction: request.typographyDirection?.trim() || `Premium ${preset.label} short-drama poster typography with a clear thumbnail silhouette.`,
    fill: preset.typography.fill,
    outline: preset.typography.outline,
    depth: preset.typography.depth,
    caseStyle: language === "en" ? "Preserve the supplied capitalization exactly" : "Preserve the supplied characters and accents exactly",
  };
  const base = {
    version: 1 as const,
    platform: platform.id,
    language,
    style,
    title,
    subtitle: request.subtitle?.trim() || undefined,
    composition,
    textPosition,
    typography,
    palette: preset.palette,
    lighting: preset.lighting,
    background: preset.background,
    references,
    width: platform.width,
    height: platform.height,
  };
  const referenceLabels = references.map((reference, index) => `Reference ${index + 1}: ${reference.label}`);
  const prompt = buildPrompt(base, referenceLabels, document.episodes.length);
  const negativePrompt = [
    "misspelled title", "garbled Chinese characters", "wrong Spanish accents", "extra words", "duplicate title", "unreadable typography",
    "text outside safe area", "blank title area", "watermark", "logo", "platform UI", "subtitles", "small random captions",
    "deformed face", "duplicate face", "extra fingers", "bad hands", "cropped head", "plastic skin", "flat stock photo", "empty background",
    ...preset.negative,
  ].join(", ");
  const plan = coverPlanSchema.parse({ ...base, prompt, negativePrompt }) as CoverPlan;
  return {
    plan,
    guidance: {
      stepOrder: ["确认语种", "确认人物与背景构图", "确认标题位置", "确认字体设计", "闭源模型图生图生成含字封面"],
      languageLabel: languageTypography.label,
      referenceCount: references.length,
      modelNote: "下一步使用 generateShortDramaCover，文字必须由生图模型直接生成，禁止再用 FFmpeg 或插件叠字。",
      marketPattern: preset.marketPattern,
    },
  };
}

function parseModelKey(value: string) {
  const trimmed = value.trim();
  const separator = trimmed.indexOf("::");
  return separator >= 0
    ? { providerId: trimmed.slice(0, separator).trim(), modelId: trimmed.slice(separator + 2).trim() }
    : { providerId: "", modelId: trimmed };
}

function isClosedSourceModel(model: MediaModel) {
  return model.providerId === "solodramaRunningHubClosed" || /闭源/.test(model.providerLabel);
}

function bestImageSize(model: MediaModel, width: number, height: number) {
  const target = width / height;
  const candidates = (model.imageSizes ?? []).flatMap(value => {
    const match = /^(\d+)x(\d+)$/i.exec(value);
    if (!match) return [];
    const w = Number(match[1]);
    const h = Number(match[2]);
    return w > 0 && h > 0 ? [{ value, ratio: w / h, score: Math.abs(w / h - target) }] : [];
  }).sort((left, right) => left.score - right.score);
  return candidates[0]?.value;
}

export async function generateShortDramaCover(context: ToolContext, config: PluginConfig, request: GenerateCoverRequest, signal?: AbortSignal) {
  signal?.throwIfAborted();
  if (!context.media) throw new Error("当前宿主不支持图片模型调用");
  const key = request.modelKey || config.defaultCoverModelKey;
  const parsed = parseModelKey(key);
  const models = (await context.media.listModels()).filter(model => model.type === "image");
  const providerIds = new Set(models.map(model => model.providerId));
  const providerId = parsed.providerId ? resolveMediaProviderId(parsed.providerId, providerIds) : "";
  const model = models.find(item => (!providerId || resolveMediaProviderId(item.providerId, providerIds) === providerId) && (item.modelId === parsed.modelId || item.label === parsed.modelId));
  if (!model) throw new Error(`没有找到图片模型：${key}。请先从当前可用模型中选择闭源图片模型`);
  if (!isClosedSourceModel(model)) throw new Error(`封面必须使用闭源图生图模型；${model.providerLabel} / ${model.label} 不是闭源模型`);
  const allowUnknownCostSubmit = request.allowUnknownCostSubmit || config.allowUnknownCostSubmit;
  if (!allowUnknownCostSubmit && model.rules?.some(rule => rule.field === "allowUnknownCostSubmit")) {
    throw new Error("闭源模型可能存在未知费用。请向用户说明并取得明确同意后，以 allowUnknownCostSubmit=true 再提交");
  }
  const references = [];
  for (const reference of request.plan.references) {
    const absolute = await context.resolvePath(reference.path, true);
    await context.files.access(absolute, true);
    references.push({ path: reference.path, mimeType: reference.mimeType });
  }
  const outputDirectory = pathJoin(request.outputPath.replaceAll("\\", "/").split("/").slice(0, -1).join("/"), "raw");
  const size = bestImageSize(model, request.plan.width, request.plan.height);
  const generated = await context.media.generateImage({
    providerId: model.providerId,
    modelId: model.modelId,
    prompt: request.plan.prompt,
    outputDirectory,
    ratio: "3:4",
    ...(size ? { size } : {}),
    images: references,
    other: {
      negativePrompt: request.plan.negativePrompt,
      quality: "high",
      background: "opaque",
      outputFormat: "png",
      allowUnknownCostSubmit,
    },
  }, signal);
  const image = generated.find(item => item.mediaType === "image");
  if (!image) throw new Error("闭源图片模型没有返回封面图");
  const { normalizeCoverImage } = await import("./render");
  const normalized = await normalizeCoverImage(context, image.path, request.outputPath, request.plan.width, request.plan.height, signal);
  return {
    plan: request.plan,
    model: { providerId: model.providerId, providerLabel: model.providerLabel, modelId: model.modelId, label: model.label, closedSource: true },
    rawOutput: image.path,
    coverPath: normalized.path,
    width: normalized.width,
    height: normalized.height,
    textRendering: "image-model-baked",
  };
}


