# Skill 与插件重叠复盘

## 1. 当前 Skill 边界

| Skill | 主要职责 | 判断 |
|---|---|---|
| `workflow` / 单集短片制作技能 | 单集短片创意、改编、剧本、资产、分镜、H3/Seedance 视频提示词、画布执行与交付 | **单集与短片主入口，保留并默认启用** |
| `magic-comic-grid` / 魔幻漫剧九宫格 | 魔幻、玄幻漫剧的六角色接力与 3×3 九宫格提示词 | 垂直题材入口，默认启用 |
| `canvas` / 画布操作手册 | 画布、节点、连线、视口和节点函数操作说明 | 工具手册，不参与内容生产，保留 |
| `interactiveDrama` / 第一人称互动影游 | 分支剧情、互动选择、互动场景和第一人称叙事 | 独立产品形态，保留 |
| `director` / 导演与分镜 | 分镜拆解、连续性检查、Production 镜头回填 | 已被主技能覆盖，默认关闭 |
| `imagePrompt` / 图片提示词设计 | 生图提示词、角色/场景/道具参考图 | 已被主技能和资产流程覆盖，默认关闭 |
| `assetProduction` / 资产提取与生成 | 角色四视图、场景图、道具图和 Production 同步 | 已被主技能覆盖，默认关闭 |
| `longDramaWorkflow` / 长篇短剧制作技能 | 长篇短剧的故事骨架、逐集剧本、资产、分镜和视频制作管理 | 独立的长篇分集生产流程，默认启用 |
| `novel-to-short-drama` | 小说到短剧的完整生产链 | 用户技能，与主技能高度重叠；当前机器建议关闭，文件保留 |

### Skill 去重结论

- 单集短片生产主链统一收敛到 `workflow`，显示名为“单集短片制作技能”。
- `director`、`imagePrompt`、`assetProduction` 不再作为独立默认入口，其规则由主技能按阶段调用。
- `longDramaWorkflow` 负责多集短剧的结构化生产管理，与主技能的单集/短片式制作边界不同，作为独立默认流程保留。
- `magic-comic-grid` 是明确题材触发入口，不与主技能合并，避免污染普通短剧提示词。
- `canvas` 和 `interactiveDrama` 属于不同能力域，不合并。

## 2. 工具插件重叠

| 重叠组 | 插件 | 重叠内容 | 建议 |
|---|---|---|---|
| 短剧总编排 | `productionPipeline`、`tiktokDramaCenter` | 剧本理解、资产、分镜、媒体生成、拼接、封面、发行 | **强重叠**。保留 `productionPipeline` 为唯一生产内核；`tiktokDramaCenter` 改为批量编排器和题材预设，复用生产内核 |
| 后期合成 | `productionPipeline`、`jianyingDraft`、`ffmpeg` | 视频拼接、音频、字幕、封面、媒体探测 | 中重叠。`ffmpeg` 作为底层媒体服务；`jianyingDraft` 作为导出适配器；主流程只调用它们 |
| 封面制作 | `coverDesign`、`tiktokDramaCenter` | 封面底图、标题叠字、导出 | 中重叠。`coverDesign` 保留为封面能力服务，批量插件调用它而非重复实现 |
| 配音 | `localTts`、`audioGenerationNode`、音频生成 Provider | 文本转语音、配音输出 | 中重叠。统一由音频生成调度选择本地 TTS、节点或远程模型，插件不各自维护任务协议 |
| 资产存储 | `assetOperator`、`workspace`、Production Asset | 查询、导入、归档、文件路径 | 低重叠。按作用域分离：全局素材库、工作区文件、项目 Production 资产 |
| 网页访问 | `browser`、`webFetch`、`webSearch` | 获取网页内容 | 低重叠。搜索负责发现，`webFetch` 负责静态正文，`browser` 负责交互页面 |
| 预算成本 | `projectBudget`、工作台成本台账 | `.solodrama/budget.json`、任务成本、预算 | 低到中重叠。共用同一数据文件，工具负责写入，工作台负责展示，不新增第二套台账 |
| 画布控制 | `canvas`、各节点 `node:*` 工具 | 节点操作与专用节点函数 | 有意分层。画布工具负责结构，节点工具负责节点配置与执行 |

## 3. 节点插件判断

- `imageGenerationNode` / `imageNode`、`videoGenerationNode` / `videoNode`、`audioGenerationNode` / `audioNode` 分别是“生成”和“引用已有素材”，不合并。
- `interactiveDramaNode` 与 `interactiveSceneNode` 是项目容器和场景子节点关系，不合并。
- `director3dNode`、`frameAnalysisNode` 是独立专业能力，不合并。

## 4. 推荐收敛架构

1. **唯一生产内核**：`productionPipeline` 负责读取和修改 Production、资产参考、分镜、镜头媒体、同步任务和基础成片。
2. **批量编排层**：`tiktokDramaCenter` 只保留批量剧目、题材、发行目录和断点恢复，生成与后期调用生产内核。
3. **共享能力服务**：`coverDesign`、`localTts`、`jianyingDraft`、`ffmpeg` 作为可复用服务，由主流程按需调用。
4. **系统原语**：`workspace`、`browser`、`webFetch`、`webSearch`、`sandbox`、`askUser` 保持独立，不放进业务管线。
5. **数据只保留一套**：Production 资产、`.solodrama/budget.json`、任务记录和发行清单各自只有一个权威来源。

本轮先完成 Skill 收敛和默认状态控制；插件重构涉及运行协议和已有项目兼容，按上述分层单独实施。
