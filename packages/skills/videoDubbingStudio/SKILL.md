---
name: videoDubbingStudio
description: SoloDrama 视频配音技能。读取已选视频的声音或用户提供的台词，选择项目音频 Provider 和音色，生成可回填时间线的配音资产。
metadata:
  version: "1.0.0"
  displayName: "视频配音"
  author: SoloDrama
  studioKind: shortDrama
  studioScene: production
---

# SoloDrama 视频配音

本技能只在短剧项目的剪辑/配音场景执行，以视频原声或用户台词为依据生成可回填时间线的配音资产。

## 工作流程

1. 选择当前工作区中的视频资产，读取视频原声或由用户手动提供台词。
2. 使用浏览器本地音频识别辅助提取对白；识别失败时允许手动修正，不把识别结果冒充 Provider 生成。
3. 选择项目已配置的音频模型、音色、语速、语言、情绪和表演说明。
4. 通过 SoloDrama 自有 TTS/音频 Provider 提交任务，登记任务 ID、Provider、模型、费用和输出资产。
5. 结果写入当前 Production 资产与音频时间线；视频源、原始音频和生成音频都保留。

## 场景和质量门

- 只处理短剧视频配音，不触发漫画、出海、电商、剧本医生或图片生成技能。
- 不在未确认额度时提交付费任务。
- 试听、采用和正式回填必须使用真实任务状态区分。
- 真实生成失败时保留失败任务，不创建空音频或伪造完成状态。