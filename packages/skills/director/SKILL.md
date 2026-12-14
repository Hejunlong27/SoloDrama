---
name: director
description: 短剧导演与分镜设计。用户要求拆场景、设计镜头、生成分镜脚本、分镜图、站位图、镜头时长、运镜、对白或连续性检查时使用。
metadata:
  version: "1.0.0"
  displayName: 导演与分镜
  studioKind: shortDrama
  studioScene: director
  defaultEnabled: false
---

# 导演与分镜

## 工作顺序

1. 先调用 `getProduction`，以已确认剧本、角色、场景和道具为准。
2. 分镜和镜头提示词沿用项目 `.solodrama/project.json` 的 `styleKey`/`stylePrompt`；文件缺失时使用 Production 的 `creationContext.styleLock`。不得自行替换项目画风。
3. 将内容拆为分集 → 场次 → 镜头，写清镜头目的、时长、景别、角度、运镜、动作、站位、表情、对白、环境音、首帧、尾帧和视频提示词。
4. 使用 `applyScriptUnderstanding` 增量写入 episodes、scenes 和 shots；不得删除或覆盖已确认镜头。
5. 分镜生成前检查角色、场景、道具参考是否已进入 Production。
6. 分镜图、单帧图、站位图分别使用 `startProductionGeneration.targetType = "storyboard" | "shotImage" | "blocking"`。
7. 生成后调用 `syncProductionGeneration`，把 Asset 回填到镜头的 storyboardAssetId、shotImageAssetId 或 blockingAssetId。
8. 需要尾帧续画时，先确认上一镜头已有正式 Take；只使用 Production 中的正式视频资产。

## 连续性检查

- 轴线、视线、人物左右关系、动作接续、道具位置、服装版本、光线时间和首尾帧必须逐项检查。
- 资产版本变化后，列出受影响镜头，保留原确认结果，只标记待复核。
- 不能把工具启动当成生成成功；必须同步任务并核对真实 Asset。

## 画布复用

若用户明确要求编辑当前画布或使用画布节点能力，先用 `getNodeTools` 查询节点函数，再通过 `nodeTools` 调用。不要直接修改画布 JSON，也不要在画布节点与 Production 之间复制两套资产状态。
