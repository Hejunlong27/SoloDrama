export type ImagePromptPresetKind = "fourView" | "characterCard" | "scenePanorama" | "propCard";

export type ImagePromptPresetInput = {
  subjectName: string;
  appearance?: string;
  outfit?: string;
  notes?: string;
  stylePrompt?: string;
};

export const fourViewComposition = "角色参考图，单张画面。左侧40%为脸部特写；右侧60%严格三等分为正面全身、侧面全身、背面全身。四个视角必须是同一角色、同一身份、同一脸型、发型、体型、服装、配色和配饰；全身视角头顶到脚部完整入镜，互不遮挡。浅灰纯色背景，无文字、标注、水印、额外人物或重复脸部。";

export const sceneReferenceComposition = "空场景参考图，无人物、人影或故事动物。前景两侧以场景固有建筑、廊柱、门框或陈设边缘形成自然纵深画框；中景保留宽阔平坦的站位与行动区；背景建筑、灯饰、门廊和远处空间层次清晰。严格对称三分法构图，地面拼缝、通道与两侧结构形成向中景汇聚的视觉引导线。中景主光柔和明亮，预留人物合成位置轮廓清晰。无文字、标注、水印。";

export const propReferenceComposition = "专业3D动画道具设定参考图，纯色米白背景，无环境、场景、桌面、渐变、边框、文字或杂乱标注。严格左右分区：左侧50%-55%为清晰立体的3/4英雄视角大图，完整展示道具主体、结构和材质细节；右侧45%-50%规整排列正面、侧面、背面正交三视图，无透视畸变。左右所有视图必须是同一道具，轮廓、长宽厚比例、结构、材质、磨损和状态完全一致；各视图留白充足、不重叠、不裁切，带极轻微柔和接触影。无额外物件、人物或水印。";

export const characterCardComposition = "角色设定卡，单张画面。左侧55%为主角色清晰完整的3/4全身站姿主视图；右侧45%上下分区，上方为负责识别身份的脸部近景，下方为服装轮廓、关键配饰和配色细节。所有视图必须是同一角色、同一身份、同一脸型、发型、体型、服装、配色和配饰。浅灰纯色背景，构图整齐、留白充足、互不遮挡，无文字、标注、水印、额外人物或重复脸部。";

export const imagePromptPresetOptions = [
  { kind: "fourView", label: "角色四视图", title: "角色四视图提示词", subjectLabel: "角色名称", appearanceLabel: "外貌与身份特征", outfitLabel: "服装与配色", defaultSubject: "主角" },
  { kind: "characterCard", label: "角色设定卡", title: "角色设定卡提示词", subjectLabel: "角色名称", appearanceLabel: "外貌、性格与标志特征", outfitLabel: "服装、配饰与配色", defaultSubject: "主角" },
  { kind: "scenePanorama", label: "场景全景图", title: "场景全景图提示词", subjectLabel: "场景名称", appearanceLabel: "空间结构、陈设与纵深细节", outfitLabel: "时段、光照与色调", defaultSubject: "主场景" },
  { kind: "propCard", label: "道具设定卡", title: "道具设定卡提示词", subjectLabel: "道具名称", appearanceLabel: "结构、材质与关键细节", outfitLabel: "尺寸比例、磨损与状态", defaultSubject: "关键道具" },
] as const;

const legacyCompositionPattern = /四个等宽|横向四格|横向单排|四格|四方向|前后左右|同中心点|2×2|2x2|上下两排|左侧\s*40%|右侧\s*60%|画面严格左右分区|左侧\s*50\s*%?\s*[-–]\s*55\s*%?|右侧\s*45\s*%?\s*[-–]\s*50\s*%?|角色基础形象严格构图|角色四视图参考板严格构图|定妆照|角色基础图|单画面主视图|展示方式/i;
const legacyBackgroundPattern = /浅灰纯色摄影棚背景|纯白背景|纯色米白背景|plain light-gray studio background|plain warm neutral background/gi;

export function stripLegacyComposition(value: string) {
  return value
    .replace(legacyBackgroundPattern, "")
    .split(/(?<=[。\n；;，,])/)
    .filter(part => !legacyCompositionPattern.test(part))
    .join("")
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

export function buildImagePromptPreset(kind: ImagePromptPresetKind, input: ImagePromptPresetInput) {
  const name = input.subjectName.trim() || "the protagonist";
  const details = [stripLegacyComposition(input.appearance ?? ""), stripLegacyComposition(input.outfit ?? "")].filter(Boolean).join(". ");
  const style = input.stylePrompt?.trim() ? ` Visual style: ${input.stylePrompt.trim()}.` : "";
  const notes = stripLegacyComposition(input.notes ?? "");
  const extra = notes ? ` Additional requirements: ${notes}.` : "";
  return `${compositions[kind]} Subject: ${name}.${details ? ` ${detailLabels[kind]}: ${details}.` : ""}${style}${extra}`;
}
