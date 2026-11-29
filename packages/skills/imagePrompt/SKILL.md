---
name: imagePrompt
description: 图片生成提示词设计。用户要求写生图提示词、优化角色/场景/道具提示词、设计四视图或设定卡，或调用图片模型生成资产时使用。
metadata:
  version: "1.0.0"
  displayName: 图片提示词设计
---

# 图片提示词设计

## 执行原则

1. 先确定用途：角色标准参考、角色设定卡、场景主视图、道具展示、分镜首帧或普通创作图。
2. 角色四视图和角色设定卡必须使用 `buildAssetPromptPreset`，保持与画布节点预置一致。
3. 提示词写可见内容：主体、身份锚点、外形、服装、材质、动作、空间关系、镜头、光线、色彩和背景。不要只堆“masterpiece、best quality”等空泛词。
4. 明确数量、朝向、构图、画幅和排除项。多视图必须保持同一身份、比例、服装和配饰。
5. 参考图要说明保留项与变更项，不能用文字要求模型猜测未提供的细节。
6. 生成前调用 `listCreativeModels`，按模型真实支持的 mode、尺寸和比例组织参数；不能把比例和分辨率混为一谈。

## 输出与取回

- 单张或批量创作图使用 `generateCreativeImage`。
- Production 资产、分镜图、站位图和镜头图使用 `startProductionGeneration`，随后调用 `syncProductionGeneration`。
- 返回结果中的 workspace `files[].path` 是唯一正式文件路径。
- 不通过 ComfyUI 原始 output 目录、`web_fetch`、浏览器截图、ffmpeg 读取本机 URL 取回图片。