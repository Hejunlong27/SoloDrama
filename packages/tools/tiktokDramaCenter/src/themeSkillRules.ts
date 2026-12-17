export type ThemeSkillRuleInput = {
  content: string;
  language: "en" | "es" | "zh";
  episodeSeconds: number;
  styleName: string;
  stylePrompt: string;
};

function insertAfterFrontmatter(content: string, section: string) {
  if (!content.startsWith("---\n")) return `${section}\n\n${content}`;
  const end = content.indexOf("\n---\n", 4);
  if (end < 0) return `${section}\n\n${content}`;
  return `${content.slice(0, end + 5)}\n${section}\n\n${content.slice(end + 5)}`;
}

export function applyThemeSkillRules({ content, language, episodeSeconds, styleName, stylePrompt }: ThemeSkillRuleInput) {
  const languageLabel = language === "es" ? "拉美西语" : language === "zh" ? "中文" : "美式英语";
  const contract = `# TikTok Drama Center 统一制作约定（最高优先级）

本约定覆盖下方 Skill 中旧时长、画风、分镜图和四视图描述；冲突时以本约定为准。以下均为推荐默认值与审核控制点，不是否定项门禁；用户指定或剧情需要时可以调整。

- 本剧只生产一种语言：${languageLabel}。剧名、人物名、对白、字幕、封面和发布文案统一使用该语言。
- 每集一般建议 65 秒左右（当前起始目标 ${episodeSeconds} 秒），可按剧本和用户要求调整；保存计划与生产前提示总时长偏差，但不因时长超限阻断任务。
- 单镜一般建议不超过 6 秒，单集平均镜头时长建议 2-3 秒；镜头数量和时长仍由内容决定，不要求统一切成 3 秒，也不限制单镜必须小于 6 秒。审核时重点关注节奏是否清楚、对白是否放得下。
- 视频任务一般建议按 8-12 秒相邻镜头分组，同时参考所选模型能力与用户设置，不把 8-12 秒作为硬门禁。ComfyUI 与 Tela 均可作为视频工作流；镜头时长超出建议时由分组和模型参数适配，不直接拒绝派发。
- 每集开头建议尽快给出冲突或钩子，结尾建议留下悬念；这些是审核与修改建议，可由用户调整。
- 视频参考优先使用项目已生成的分镜图、角色、场景和道具参考；参考图数量按所选模型能力安排。MiniMax H3 可默认使用 3×3 九宫格分镜参考，但不是强制格式。
- 参考图可用于身份、场景结构、道具连续性和用户指定的首帧/视频参考；不要在不相关镜头间机械复制构图。
- 每个角色只生成一张标准四视图，不生成定妆照或独立基础图：左侧 40% 为脸部特写；右侧 60% 平均分为三格，依次为正面全身、侧面全身、背面全身。四个视角必须是同一角色、同一身份、同一服装和同一身体比例。
- 场景参考统一保留前景纵深画框、中景开阔平坦站位区、背景空间层次、对称三分法、汇聚引导线和柔和明亮主光。
- 道具参考统一为纯色米白背景的单张正面主视图：只放一个完整居中的道具，正面平视，清晰展示结构、材质和状态，不生成多视角、三视图或四视图。
- 角色、场景和道具描述只写内容、外貌、空间、材质和叙事信息，不写构图、视图数量、背景、排版或负面提示；这些统一由流水线模板注入。
- 统一画风优先来自当前项目或用户选择：${styleName}。所有角色、场景、道具、视频和封面提示词保持风格一致：
${stylePrompt}
- 全部内容必须原创，不使用真实人物、真实品牌或已有作品设定；保留 AI 生成内容披露。`;

  let text = content;
  text = text.replace(/^\| 集数与时长 \|.*$/gm, `| 集数与时长 | 每集一般建议 65 秒左右，当前目标 ${episodeSeconds} 秒，可调整 |`);
  text = text.replace(/^\| 风格 \|.*$/gm, "| 风格 | 使用项目/用户选定的全局画风，禁止自行指定 |");
  text = text.replace(/第一季\s*\d+\s*集，每集约\s*(?:3\s*[-–]\s*5|4)\s*分钟[^\n]*/g, `每集一般建议 65 秒左右（当前 ${episodeSeconds} 秒），可调整`);
  text = text.replace(/每集约?\s*(?:3\s*[-–]\s*5|4)\s*分钟/g, `每集一般建议 65 秒左右（当前 ${episodeSeconds} 秒）`);
  text = text.replace(/每集\s*(?:3\s*[-–]\s*5|4)\s*分钟/g, `每集一般建议 65 秒左右（当前 ${episodeSeconds} 秒）`);
  text = text.replace(/30fps/gi, "24fps");
  text = text.replace(/然后每镜三块：A段分镜图、B段视频、制作信息。/g, "然后每镜两块：A段多参视频参考、B段视频时间轴，制作信息附在B段之后。");
  text = text.replace(/\*\*A段：分镜图提示词[\s\S]*?(?=\*\*B段：视频提示词)/g, `**A段：多参视频参考**\n\n按所选模型能力列出分镜图、角色、场景和道具参考；MiniMax H3 可默认使用 3×3 九宫格。参考图数量与首帧/视频参考使用方式遵循当前模型配置和用户选择。\n\n`);
  text = text.replace(/首帧编号/g, "参考组合");
  text = text.replace(/首尾帧/g, "多参考图");
  text = text.replace(/首帧图/g, "参考资产图");
  text = text.replace(/首帧/g, "参考资产起始状态");
  text = text.replace(/不生成多参参考图/g, "不使用图片分镜");
  text = text.replace(/^\s*风格：.*$/gm, "风格：使用当前项目选定的全局画风，禁止自行指定。");
  text = text.replace(/^.*(?:定妆照|角色基础图|基础图|四视图|四格|2×2|2x2|上下两排|四个等宽|横向单排).*$/gm, "");
  return insertAfterFrontmatter(text, contract);
}
