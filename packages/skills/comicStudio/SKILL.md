---
name: comicStudio
description: SoloDrama 漫画工作室通用底座，负责 漫剧编剧台、章节、页面、画格、气泡、动态漫画、资产一致性和交付，不进入短剧出海或电商场景。
metadata:
  version: "1.0.0"
  displayName: "漫画工作室底座"
  author: SoloDrama
  studioKind: comic
  studioScene: comic
---

# SoloDrama 漫画工作室底座

本技能只用于漫画工作室。执行时优先复用现有 `magic comic grid`、`assetProduction`、`workflow` 和 `director` 能力，完成 漫剧编剧台、章节、页面、画格、气泡、动态漫画和交付。

## 场景边界

  只在 `studioKind=comic` 的项目执行。
  不因出现“剧本医生”“小说改编”“视频翻译”“电商短剧”等词切换到短剧工作室技能。
- 所有图片、视频和音频使用 SoloDrama 自有 Provider，并登记到漫画项目的任务记录。

## 工作流程

1. 读取项目 `.solodrama/project.json`、`.solodrama/production.json`、comic 结构和资产 ID。
2. 先确定章节、页面、画格和阅读顺序，再处理生成。
3. 角色、场景、道具和风格资产保持一致；生成候选必须登记到 Production。
4. 完成后检查页面布局、画格、文本、音频、字幕、动态时间轴和导出结果。