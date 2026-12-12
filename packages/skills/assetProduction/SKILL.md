---
name: assetProduction
description: 短剧资产提取与生成流程。用户要求提取角色、场景、道具资产，生成角色标准四视图、场景图或道具图，或将 AI 资产同步到 Production 时使用。
metadata:
  version: "1.0.0"
  displayName: 资产提取与生成
  defaultEnabled: false
---

# 资产提取与生成

必须复用 Production 数据，不另建人物表、资产表或散落 JSON。

## 流程

1. 调用 `getProduction` 获取当前 revision、已确认内容和实体 ID。
2. 生成资产前读取 `.solodrama/project.json` 的 `styleKey`/`stylePrompt`；文件缺失时使用 Production 的 `creationContext.styleLock`。不得自行替换项目画风。
3. 从剧本生成符合 `ScriptUnderstanding` 结构的角色、场景、道具、分集、场次和镜头数据，再调用 `applyScriptUnderstanding`。默认按 sections 增量合并，不覆盖已确认内容。
4. 选择真实模型前调用 `listCreativeModels`，只使用返回的 providerId、modelId、尺寸和比例。
5. 每个角色只生成一张标准四视图，不生成定妆照或独立基础图。构图固定为左侧 40% 脸部特写，右侧 60% 三等分为正面全身、侧面全身、背面全身。角色描述只写外貌、服装和配饰，不写构图或视图排版。
6. 角色参考生成使用 `startProductionGeneration.targetType = "characterReference"`；场景使用 `locationReference`；道具使用 `propReference`。
7. 场景参考统一保留前景纵深画框、中景开阔平坦站位区、背景空间层次、对称三分法、汇聚引导线和柔和明亮主光；场景描述只写空间、建筑、材质、时段、光照和氛围。
8. 道具参考统一为纯色米白背景，左侧 50%-55% 为 3/4 英雄视角，右侧 45%-50% 为正面、侧面、背面正交三视图；道具描述只写外形、结构、材质、配色、尺寸关系、磨损和状态。
9. 生成后调用 `syncProductionGeneration`。成功结果会登记为 Production Asset，并自动写回对应实体的 referenceImages。
10. 再次 `getProduction` 核对实体 revision、参考图数量和 Asset 路径。

## 约束

- 已确认的标准参考图不能被新生成自动覆盖。
- 角色、场景、道具 ID 必须使用 Production 返回的稳定 ID。
- 不把 ComfyUI output 目录当作项目素材目录。资产文件和导出命名遵守仓库 [项目命名规范](../../../docs/projectNaming.md)，业务关联只使用 Production ID。
- 不通过 `web_fetch`、浏览器截图、读取本机 `/view` 地址或绝对输出目录取回生成文件。
- `generateCreativeImage` 与 `startProductionGeneration` 返回的工作区路径才是正式来源。
