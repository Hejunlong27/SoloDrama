export type ImagePromptPresetKind = "fourView";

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
};

export function buildImagePromptPreset(kind: ImagePromptPresetKind, input: ImagePromptPresetInput) {
  const name = input.subjectName.trim() || "the protagonist";
  const details = [stripLegacyComposition(input.appearance ?? ""), stripLegacyComposition(input.outfit ?? "")].filter(Boolean).join(". ");
  const style = input.stylePrompt?.trim() ? ` Visual style: ${input.stylePrompt.trim()}.` : "";
  const notes = stripLegacyComposition(input.notes ?? "");
  const extra = notes ? ` Additional requirements: ${notes}.` : "";
  return `${compositions[kind]} Subject: ${name}.${details ? ` Character details: ${details}.` : ""}${style}${extra}`;
}
