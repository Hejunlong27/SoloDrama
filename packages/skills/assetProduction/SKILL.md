---
name: assetProduction
description: 短剧资产提取与生成流程。用户要求提取角色、场景、道具资产，生成角色参考图、角色四视图、角色设定卡、场景图或道具图，或将 AI 资产同步到 Production 时使用。
metadata:
  version: "1.0.0"
  displayName: 资产提取与生成
---

# 资产提取与生成

必须复用 Production 数据，不另建人物表、资产表或散落 JSON。

## 流程

1. 调用 `getProduction` 获取当前 revision、已确认内容和实体 ID。
2. 从剧本生成符合 `ScriptUnderstanding` 结构的角色、场景、道具、分集、场次和镜头数据，再调用 `applyScriptUnderstanding`。默认按 sections 增量合并，不覆盖已确认内容。
3. 选择真实模型前调用 `listCreativeModels`，只使用返回的 providerId、modelId、尺寸和比例。
4. 角色标准参考图先调用 `buildAssetPromptPreset({ kind: "fourView" })`。角色四视图是统一横向四格：面部特写、正面全身、侧面全身、背面全身；不要改写成泛化的 2×2 拼图，也不要遗漏面部特写。
5. 需要展示表情、动作、配饰、道具和配色时使用 `kind: "characterSheet"`。不要用设定卡替代用户明确要求的四视图。
6. 角色参考生成使用 `startProductionGeneration.targetType = "characterReference"`；场景使用 `locationReference`；道具使用 `propReference`。
7. 生成后调用 `syncProductionGeneration`。成功结果会登记为 Production Asset，并自动写回对应实体的 referenceImages。
8. 再次 `getProduction` 核对实体 revision、参考图数量和 Asset 路径。

## 约束

- 已确认的标准参考图不能被新生成自动覆盖。
- 角色、场景、道具 ID 必须使用 Production 返回的稳定 ID。
- 不把 ComfyUI output 目录当作项目素材目录。
- 不通过 `web_fetch`、浏览器截图、读取本机 `/view` 地址或绝对输出目录取回生成文件。
- `generateCreativeImage` 与 `startProductionGeneration` 返回的工作区路径才是正式来源。