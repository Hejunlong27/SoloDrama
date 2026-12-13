# 即梦短剧工作室迁移方案

## 1. 目标

把即梦“短剧工作室”的信息架构和关键创作流程迁入 SoloDrama，并替换当前工作台的默认入口，同时保留现有 Production 文档、画布、媒体任务和项目文件格式。

本方案不复制即梦的私有 UI、未知接口、会员与积分体系，也不把桌面端内部动态 MCP 作为正式生产依赖。

## 2. 已确认事实

REA 对即梦桌面端 `1.2.550` 的静态和运行时分析确认：

- 桌面端内部把 `novel` 标记为 Short Drama Studio。
- 短剧工作室入口为 `/ai-tool/novel`。
- 内部子路由包括 `/novel/list`、`/novel/edit`、`/novel/detail/*` 和 `/novel/detail/canvas`。
- 当前首页模块包括剧本创作、短剧画布、3D 虚拟片场、角色创作工坊、剪辑工作台、剧集配音、音频编辑、音色库、剧本拆分镜、智能预演、片段重拍、重制转绘、超分和视频拉片。
- 桌面端 Agent 使用运行时注入的 `DREAMINA_DESKTOP_MCP_URL` 与 `DREAMINA_DESKTOP_MCP_TOKEN` 连接内部 `streamable-http` MCP。该入口随桌面端会话变化，不支持作为稳定外部接口。

## 3. 接入架构

正式接入使用：

```text
SoloDrama MCP / Agent
  → Dreamina 只读工具层
    → dreamina-canvas CLI
      → 即梦画布、模型目录和任务查询
```

CLI 可通过 `DREAMINA_CANVAS_COMMAND` 指定绝对路径；缺省使用 PATH 中的 `dreamina-canvas`。

第一阶段只开放只读能力：

- `dreaminaStatus`
- `dreaminaCanvasList`
- `dreaminaModelList`
- `dreaminaVoiceList`
- `dreaminaNodeList`
- `dreaminaResourceGet`
- `dreaminaOperationStatus`

这些工具不会提交生成、上传素材、修改节点或消耗积分。

生成写入必须在下一阶段单独实现，并满足：

- 调用前明确用户意图和费用上限。
- 保留 `projectId`、`nodeId`、`submitId`、`operationId`。
- 超时后只查询原操作，不重复提交。
- 不把 Token、签名 URL、内部存储标识写入 Production 文档。

## 4. 工作台替换

当前工作台继续复用 `productionPanel.vue` 和现有子组件，外层改为短剧工作室导航：

- 项目：项目总览。
- 创作：剧本创作、角色与场景。
- 制作：分镜与预演、画布来源。
- 后期：剪辑与成片。
- 交付：成本台账、提审包。

左侧导航同时提供：

- 即梦账号、CLI 和当前画布状态。
- 打开剧集画布。
- 在画布中创建现有 `remote-director3dNode` 3D 导演台节点。

## 4.1 深度 REA 产物

- 短剧工作室完整分析：[shortDramaStudio.md](../reverseEngineering/shortDramaStudio.md)
- 漫画工作室完整分析：[comicStudio.md](../reverseEngineering/comicStudio.md)
- 可复用目录：`packages/nodeShared/src/studioCatalog.ts`

目录中已固化：

- 短剧 74 个风格
- 漫画 50 个风格
- 短剧六类题材标签
- 漫画题材与受众
- 短剧技能、电商模板、出海语言和创作模式
- 漫画分类、受众和详情字段

## 4.2 当前已落地

- 新建项目可选择短剧工作室或漫画工作室。
- 短剧项目可选择剧本创作、上传剧本、本土化/出海、电商短剧模式。
- 本土化项目可设置转绘/翻译、原片语言和目标语言。
- 电商短剧项目可选择复刻视频、商品或角色入口。
- 漫画项目可设置风格、题材、受众和章节数。
- 漫画分镜页签已替换为章 → 页 → 画格编辑器。
- 画格支持景别、角度、画面描述、对白和视觉提示词编辑。
- 画格可显示已关联的 Production 图片素材。
- 工作台标题、阶段名称和操作文案会按工作室类型切换。
- 本土化/出海工作区可选择工作区视频、配置翻译/转绘和语言方向，并保存 `.solodrama/localization.json`。
- 电商短剧工作区可配置模板、商品、卖点、Hook、创意和风格偏好，并保存 `.solodrama/ecommerce.json`。
- 工作室配置和生产数据共用“保存修改”入口。
- Dreamina MCP 保持只读：账号、画布、模型、音色、节点、资源和操作状态查询。
- 不新增 Dreamina 生成 Provider，不调用即梦图片、视频、音频、翻译或转绘生成。
- SoloDrama 生成 API 继续使用原有本地/仙宫云 ComfyUI、真真 AI 等媒体 Provider。
- 漫画工作区增加页面布局、画格形状、旁白、拟声词和阅读预览。
- 本土化工作区只负责视频选择、语言/模式配置和 `.solodrama/localization.json` 保存。
- 电商短剧 Brief 可交给所选语言模型生成完整策划与分镜方案，并保存到 `.solodrama/ecommercePlan.md`。

## 5. 模块对应

| 即梦模块 | SoloDrama 复用 |
| --- | --- |
| 我的短剧 | 项目列表、工作区文件 |
| 短剧 Agent | 现有 Agent、Skills、MCP |
| 剧本创作 | `scriptReader.vue`、Production AI |
| 角色创作工坊 | `assetOverview.vue`、`assetDesigner.vue` |
| 剧集画布 | Vue Flow 画布、`canvasBindings` |
| 剧本拆分镜 | `shotStoryboard.vue` |
| 智能预演 | 分镜、首帧、Take 和媒体任务 |
| 3D 虚拟片场 | `director3dNode` |
| 剧集配音 | `voiceDesignDialog.vue`、音频 Provider |
| 剪辑工作台 | `productionTimeline.vue`、FFmpeg、剪映导出 |
| 片段重拍、重制转绘、超分、视频拉片 | 后续接入现有媒体 Provider 或本地媒体工具，不使用即梦生成 API |

## 6. 数据与兼容边界

- `production.json` 仍是唯一短剧业务索引。
- `solodramaCanvas` 画布格式不变。
- 不新增第二套媒体任务状态机。
- 旧 `workbenchPanel.vue` 保留作兼容参考，不删除。
- 新文件、目录、组件和标识继续使用小驼峰命名。
- 未经用户明确确认，不删除线上 OSS、数据库记录或用户工作区文件。