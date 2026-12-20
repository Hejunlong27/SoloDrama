import type { ReviewMaterialPolicy, ReviewPlatformSpec } from "./types";

const tiktokEvidenceRequirements = [
  "至少 4 张、最多 20 张。",
  "必须展示提示词、操作过程及对应生成结果。",
  "截图需对应拟上线作品的具体画面、角色、场景或片段。",
];

const tiktokRawRequirements = [
  "至少 4 张、最多 20 张包含文件信息的截图。",
  "材料可包括剧本、角色矢量图、场景设计图、视频 raw 文件、项目素材文件等。",
];

const commonCoverNote = "公开网络未检索到可稳定引用的平台像素硬性规范。默认按主流短剧后台常用的 3:4 剧壳交付 1080×1440；提交前以目标平台当前上传字段提示为准。";
const commonMaterialPolicy: ReviewMaterialPolicy = { rights: "verified", titleConfirmation: "template" };

export const platformSpecs: Record<ReviewPlatformSpec["id"], ReviewPlatformSpec> = {
  tiktokDramaCenter: {
    id: "tiktokDramaCenter",
    label: "TikTok Drama Center",
    aspect: "3:4",
    width: 1080,
    height: 1440,
    safeArea: { top: 0.06, right: 0.06, bottom: 0.06, left: 0.06 },
    aiEvidence: { min: 4, max: 20, requirements: tiktokEvidenceRequirements },
    rawEvidence: { min: 4, max: 20, requirements: tiktokRawRequirements },
    coverVerification: commonCoverNote,
    countVerification: "数量与字段要求来自用户提供的 TikTok 提审后台截图（2026-12-11）；规则可能随后台版本变化。",
    materialPolicy: commonMaterialPolicy,
    sources: ["用户提供的 TikTok Drama Center 提审页面截图"],
  },
  reelShort: {
    id: "reelShort",
    label: "ReelShort",
    aspect: "3:4",
    width: 1080,
    height: 1440,
    safeArea: { top: 0.06, right: 0.06, bottom: 0.06, left: 0.06 },
    aiEvidence: { min: 4, max: 20, requirements: ["使用平台当前提审字段要求的数量与内容。"] },
    rawEvidence: { min: 4, max: 20, requirements: ["使用平台当前提审字段要求的数量与内容。"] },
    coverVerification: commonCoverNote,
    countVerification: "未取得可公开引用的 ReelShort 创作者后台规范；数量按通用提审包范围生成，提交前以后台为准。",
    materialPolicy: commonMaterialPolicy,
    sources: [],
  },
  dramaBox: {
    id: "dramaBox",
    label: "DramaBox",
    aspect: "3:4",
    width: 1080,
    height: 1440,
    safeArea: { top: 0.06, right: 0.06, bottom: 0.06, left: 0.06 },
    aiEvidence: { min: 4, max: 20, requirements: ["使用平台当前提审字段要求的数量与内容。"] },
    rawEvidence: { min: 4, max: 20, requirements: ["使用平台当前提审字段要求的数量与内容。"] },
    coverVerification: commonCoverNote,
    countVerification: "未取得可公开引用的 DramaBox 创作者后台规范；数量按通用提审包范围生成，提交前以后台为准。",
    materialPolicy: commonMaterialPolicy,
    sources: [],
  },
  shortMax: {
    id: "shortMax",
    label: "ShortMax",
    aspect: "3:4",
    width: 1080,
    height: 1440,
    safeArea: { top: 0.06, right: 0.06, bottom: 0.06, left: 0.06 },
    aiEvidence: { min: 4, max: 20, requirements: ["使用平台当前提审字段要求的数量与内容。"] },
    rawEvidence: { min: 4, max: 20, requirements: ["使用平台当前提审字段要求的数量与内容。"] },
    coverVerification: commonCoverNote,
    countVerification: "未取得可公开引用的 ShortMax 创作者后台规范；数量按通用提审包范围生成，提交前以后台为准。",
    materialPolicy: commonMaterialPolicy,
    sources: [],
  },
  generic3x4: {
    id: "generic3x4",
    label: "通用 3:4 提审包",
    aspect: "3:4",
    width: 1080,
    height: 1440,
    safeArea: { top: 0.06, right: 0.06, bottom: 0.06, left: 0.06 },
    aiEvidence: { min: 4, max: 20, requirements: ["展示真实提示词、操作过程与生成结果。"] },
    rawEvidence: { min: 4, max: 20, requirements: ["截图需包含真实文件信息。"] },
    coverVerification: commonCoverNote,
    countVerification: "通用范围：AI 记录与原始文件信息各 4-20 张。",
    materialPolicy: commonMaterialPolicy,
    sources: ["用户提供的短剧提审页面截图"],
  },
};

export function resolvePlatform(platform: ReviewPlatformSpec["id"], width?: number, height?: number): ReviewPlatformSpec {
  const base = platformSpecs[platform];
  const resolved = { ...base, width: width ?? base.width, height: height ?? base.height };
  if (resolved.width % 2 || resolved.height % 2) throw new Error("封面宽高必须为偶数");
  if (Math.abs(resolved.width / resolved.height - 3 / 4) > 0.001) throw new Error("短剧剧壳必须保持 3:4 画幅，例如 1080×1440");
  return resolved;
}
