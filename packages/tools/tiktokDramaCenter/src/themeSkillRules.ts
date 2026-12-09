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
  const contract = `# TikTok Drama Center 统一制作合同（最高优先级）

本规则覆盖下方 Skill 中所有旧时长、画风、分镜图、首帧和四视图规定；冲突时以本规则为准。

- 本剧只生产一种语言：${languageLabel}。剧名、人物名、对白、字幕、封面和发布文案必须全部使用该语言。
- 每集目标时长 ${episodeSeconds} 秒，允许范围 60-90 秒；镜头总时长必须落在该范围内并与剧本时间轴一致。
- 单个镜头不得超过 6 秒，平均镜头时长必须控制在 2-3 秒；不得用慢动作、空镜或重复动作凑时长。
- 单个视频生成任务默认必须为 8-12 秒；自动拼接前后连续镜头，优先保持 2-3 个镜头一段，必要时可扩展镜头数量，但不得超过 12 秒或当前模型上限。
- 每集开头 0-3 秒必须出现可见强钩子：具体威胁、羞辱、背叛、利益冲突、身份揭露或异常事件；前 6 秒必须建立主角目标、阻碍和代价，禁止用空镜、散步、环境展示或纯氛围开场。
- 每集最后一个镜头必须形成强悬念：新证据、身份反转、危险逼近、关系破裂或关键抉择，不能平收。
- MiniMax H3 类视频默认生成 3×3 九宫格分镜参考，使用真真图片 G v2.6 低价版、1K、项目画幅，验收后切分为 9 张图；每个视频任务图片参考合计不得超过 9 张，角色、场景和道具与分镜格共同计入。其他视频模型按实际参考能力执行。
- 视频参考图只用于身份、场景结构和道具连续性，不是视频的首帧或起始画面；不得复制参考图姿势、构图或背景，不得让每个片段出现高度相似的开场。
- 每个角色只生成一张标准四视图，不生成定妆照或独立基础图：左侧 40% 为脸部特写；右侧 60% 平均分为三格，依次为正面全身、侧面全身、背面全身。四个视角必须是同一角色、同一身份、同一服装和同一身体比例。
- 场景参考统一保留前景纵深画框、中景开阔平坦站位区、背景空间层次、对称三分法、汇聚引导线和柔和明亮主光。
- 道具参考统一为纯色米白背景，左侧 50%-55% 为 3/4 英雄视角，右侧 45%-50% 为正面、侧面、背面正交三视图。
- 角色、场景和道具描述只写内容、外貌、空间、材质和叙事信息，不写构图、视图数量、背景、排版或负面提示；这些统一由流水线模板注入。
- 不得自行设定画风。唯一画风来自当前项目/用户选择：${styleName}。所有角色、场景、道具、视频和封面提示词必须使用以下画风提示词：
${stylePrompt}
- 全部内容必须原创，不使用真实人物、真实品牌或已有作品设定；保留 AI 生成内容披露。`;

  let text = content;
  text = text.replace(/^\| 集数与时长 \|.*$/gm, `| 集数与时长 | 每集 60-90 秒，当前目标 ${episodeSeconds} 秒 |`);
  text = text.replace(/^\| 风格 \|.*$/gm, "| 风格 | 使用项目/用户选定的全局画风，禁止自行指定 |");
  text = text.replace(/第一季\s*\d+\s*集，每集约\s*(?:3\s*[-–]\s*5|4)\s*分钟[^\n]*/g, `每集 ${episodeSeconds} 秒（允许 60-90 秒）`);
  text = text.replace(/每集约?\s*(?:3\s*[-–]\s*5|4)\s*分钟/g, `每集 ${episodeSeconds} 秒（允许 60-90 秒）`);
  text = text.replace(/每集\s*(?:3\s*[-–]\s*5|4)\s*分钟/g, `每集 ${episodeSeconds} 秒（允许 60-90 秒）`);
  text = text.replace(/30fps/gi, "24fps");
  text = text.replace(/然后每镜三块：A段分镜图、B段视频、制作信息。/g, "然后每镜两块：A段多参视频参考、B段视频时间轴，制作信息附在B段之后。");
  text = text.replace(/\*\*A段：分镜图提示词[\s\S]*?(?=\*\*B段：视频提示词)/g, `**A段：多参视频参考**\n\nMiniMax H3 默认先给出 3×3 九宫格分镜提示词、验收结果和切分图顺序；每个视频任务把实际需要的分镜格与角色、场景、道具参考一起列出，图片总数不得超过 9 张。其他模型按实际能力列出参考图。不得把参考图冒充首帧。\n\n`);
  text = text.replace(/首帧编号/g, "参考组合");
  text = text.replace(/首尾帧/g, "多参考图");
  text = text.replace(/首帧图/g, "参考资产图");
  text = text.replace(/首帧/g, "参考资产起始状态");
  text = text.replace(/不生成多参参考图/g, "不使用图片分镜");
  text = text.replace(/^\s*风格：.*$/gm, "风格：使用当前项目选定的全局画风，禁止自行指定。");
  text = text.replace(/^.*(?:定妆照|角色基础图|基础图|四视图|四格|2×2|2x2|上下两排|四个等宽|横向单排).*$/gm, "");
  return insertAfterFrontmatter(text, contract);
}
