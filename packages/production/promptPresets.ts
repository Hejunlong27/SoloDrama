export type ImagePromptPresetKind = "fourView" | "characterCard" | "scenePanorama" | "propCard";

export type ImagePromptPresetInput = {
  subjectName: string;
  appearance?: string;
  outfit?: string;
  notes?: string;
  stylePrompt?: string;
};

export const fourViewComposition = "角色四视图参考图，单张画面。左侧为脸部近景；右侧从左到右依次为正面全身、侧面全身、背面全身。四个视角必须是同一角色、同一身份、同一脸型、发型、体型、服装、配色和配饰；全身视角头顶到脚部完整入镜，互不遮挡。纯白无缝摄影棚背景，干净自然、柔和均匀的棚拍光，背景保持纯白整洁。画面干净，无文字、标注或水印。";

export const sceneReferenceComposition = "空场景参考图，画面只展示场景本身。前景两侧以场景固有建筑、廊柱、门框或陈设边缘形成自然纵深画框；中景保留宽阔平坦的站位与行动区；背景建筑、灯饰、门廊和远处空间层次清晰。严格对称三分法构图，地面拼缝、通道与两侧结构形成向中景汇聚的视觉引导线。中景主光柔和明亮，预留人物合成位置轮廓清晰。画面干净，无文字、标注或水印。";

export const propReferenceComposition = "道具单体参考图，单张画面仅展示一件道具的单一正面主视图。正面平视，道具整体居中，完整展示外形轮廓、结构、材质、细节、配色和状态，主体占画面约70%-80%，轮廓完整不裁切、不被遮挡。纯色米白无缝摄影棚背景，背景干净整洁，柔和均匀棚拍光，底部仅极轻微自然接触影。画面干净，无文字、标注或水印。";

export const characterCardComposition = "角色设定卡，单张画面。左侧为主角色清晰完整的3/4全身站姿主视图；右侧上下分区，上方为负责识别身份的脸部近景，下方为服装轮廓、关键配饰和配色细节。所有视图必须是同一角色、同一身份、同一脸型、发型、体型、服装、配色和配饰。纯白无缝摄影棚背景，自然柔和均匀的棚拍光，背景保持纯白整洁；构图整齐、留白充足、互不遮挡，无文字、标注或水印。";

export const imagePromptPresetOptions = [
  { kind: "fourView", label: "角色四视图", title: "角色四视图提示词", subjectLabel: "角色名称", appearanceLabel: "外貌与身份特征", outfitLabel: "服装与配色", defaultSubject: "主角" },
  { kind: "characterCard", label: "角色设定卡", title: "角色设定卡提示词", subjectLabel: "角色名称", appearanceLabel: "外貌、性格与标志特征", outfitLabel: "服装、配饰与配色", defaultSubject: "主角" },
  { kind: "scenePanorama", label: "场景全景图", title: "场景全景图提示词", subjectLabel: "场景名称", appearanceLabel: "空间结构、陈设与纵深细节", outfitLabel: "时段、光照与色调", defaultSubject: "主场景" },
  { kind: "propCard", label: "道具设定卡", title: "道具设定卡提示词", subjectLabel: "道具名称", appearanceLabel: "结构、材质与关键细节", outfitLabel: "尺寸比例、磨损与状态", defaultSubject: "关键道具" },
] as const;

const legacyCompositionPattern = /四个等宽|横向四格|横向单排|四格|四方向|四个视角|四个角度|四个视图|前后左右|同中心点|2×2|2x2|上下两排|单张画面|左侧为脸部|右侧为脸部|全身视角|完整入镜|互不遮挡|左侧\s*40%|右侧\s*60%|画面严格左右分区|左侧\s*50\s*%?\s*[-–]\s*55\s*%?|右侧\s*45\s*%?\s*[-–]\s*50\s*%?|角色基础形象严格构图|角色四视图参考板严格构图|四视图|三视图|多视图|多视角|正交视图|3\/4英雄视角|英雄视角|正面全身|侧面全身|背面全身|正面[、,，/／与和及]侧面[、,，/／与和及]背面|three[- ]?view|four[- ]?view|multi[- ]?view|multiple views|turnaround sheet|character sheet|orthographic views?|定妆照|角色基础图|展示方式|棚拍光|画面干净|无文字、标注或水印/i;
const legacyBackgroundPattern = /背景保持纯白整洁|浅灰纯色摄影棚背景|纯白无缝摄影棚背景|纯色米白无缝摄影棚背景|背景保持纯白|plain light-gray studio background|plain white seamless studio background|plain warm neutral background/i;
const assetStyleCuePattern = /背景|环境|场景|房间|室内|室外|人物|角色|氛围|空间|故事|构图|background|environment|scene|room|interior|exterior|character|people|person|atmosphere|story|composition/i;

export function stripLegacyComposition(value: string) {
  return value
    .split(/(?<=[。\n；;，,])/)
    .filter(part => !legacyCompositionPattern.test(part) && !legacyBackgroundPattern.test(part))
    .join("")
    .replace(/[，,；;]+(?=[。！？])/g, "")
    .replace(/([，,；;])\s*[，,；;]+/g, "$1")
    .replace(/([。！？])[，,；;]+/g, "$1")
    .replace(/^[；;，,\s]+|[；;，,\s]+$/g, "")
    .replace(/。{2,}/g, "。")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

const compositions: Record<ImagePromptPresetKind, string> = {
  fourView: fourViewComposition,
  characterCard: characterCardComposition,
  scenePanorama: sceneReferenceComposition,
  propCard: propReferenceComposition,
};
const detailLabels: Record<ImagePromptPresetKind, string> = {
  fourView: "Character details",
  characterCard: "Character card details",
  scenePanorama: "Scene details",
  propCard: "Prop details",
};

export function extractAssetStyleName(value?: string) {
  const head = value?.trim().split(/[：:，,\n。.]/, 1)[0]?.trim() ?? "";
  if (!head || head.length > 48 || assetStyleCuePattern.test(head)) return "";
  return head;
}

export function buildImagePromptPreset(kind: ImagePromptPresetKind, input: ImagePromptPresetInput) {
  const name = input.subjectName.trim() || "the protagonist";
  const details = [stripLegacyComposition(input.appearance ?? ""), stripLegacyComposition(input.outfit ?? "")].filter(Boolean).join(". ");
  const styleName = extractAssetStyleName(input.stylePrompt);
  const style = styleName ? ` Visual style: ${styleName}. Apply this style only to rendering, line, material, color and lighting; do not change the subject, composition, plain background or empty-scene/no-people requirements.` : "";
  const notes = stripLegacyComposition(input.notes ?? "");
  const extra = notes ? ` Additional requirements: ${notes}.` : "";
  return `${compositions[kind]} Subject: ${name}.${details ? ` ${detailLabels[kind]}: ${details}.` : ""}${style}${extra}`;
}
