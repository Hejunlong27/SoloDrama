---
name: localizationStudio
description: SoloDrama 短剧一键出海工作流。只处理当前项目的语言方向、视频翻译/转绘配置、任务文件和生产回填，不触发普通剧本、漫画或电商技能。
metadata:
  version: "1.0.0"
  displayName: "一键出海"
  author: SoloDrama
  studioKind: shortDrama
  studioScene: localization
---

# SoloDrama 一键出海

本技能只在短剧项目的 `localization` 场景执行。用户进入一键出海、海外翻译或视频转绘时，先读取当前项目 `.solodrama/localization.json` 和 Production；不要把普通“小说改编”“剧本医生”“漫画”或“电商短剧”技能带入本场景。

## 工作流程

1. 确认当前视频素材、源语言、目标语言、翻译或转绘模式。
2. 读取现有 `.solodrama/localization.json`，只补充用户明确修改的字段。
3. 组织台词翻译、字幕、配音和画面转绘任务参数；先展示方案，不自动提交付费生成。
4. 使用 SoloDrama 自有翻译、TTS、ComfyUI 或自定义 Provider 执行本地化任务。
5. 产物写入当前工作区，更新任务中心与 Production 关联，保留原始素材和源语言字幕。

## 质量门

- 只处理当前短剧项目，不传入漫画工作室。
- 不因出现“角色”“剧本”“创意”等词切换到其他 Skill。
- 未确认付费生成前不提交任务。
- 输出中明确翻译/转绘是否真实完成、使用的 Provider、任务 ID 和未完成项。