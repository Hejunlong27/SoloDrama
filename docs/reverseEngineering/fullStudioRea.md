# 即梦工作室全量 REA 记录

## 1. 目标与边界

本记录用于把即梦短剧工作室、漫画工作室和通用画布能力重构为 SoloDrama 的自有实现。即梦只作为只读逆向、交互分析和任务模型参考：

- 不调用即梦的图片、视频、音频、文本、翻译、转绘或其他生成接口。
- 不把即梦积分接口包装成 Provider。
- 不复制即梦私有源码或受保护资源。
- 所有生成能力最终走 SoloDrama 自有 Provider。

目标不是复制 `app.asar` 中的 Electron 壳，而是还原远程 Web 应用的功能、流程、信息架构、任务模型和交互行为。

## 2. 目标身份

- 即梦桌面端版本：`1.2.550`
- `app.asar` SHA-256：`ab6578d77d68aa47a9ea3bd1132b5272499509b24dbfbf4361fe1d336d2c617d`
- 已确认真实功能主要运行在远程 Web 页面，而不是 `app.asar` 的 renderer bundle 内。
- 已连接本机只读 CDP：`http://127.0.0.1:9223`。
- 当前认证态页面：`https://jimeng.jianying.com/ai-tool/novel`。

## 3. 页面和路由图谱

已观察到的路由：

| 路由 | 作用 | 证据 |
| --- | --- | --- |
| `/ai-tool/novel` | 短剧工作室首页、创作模式和最近项目 | `ev_1ad289d282c626367d3572ae176c86cd9d875e375d6fc4ef59cef08b19a65b03` |
| `/novel/detail/canvas?projectId=...&canvasId=...` | 短剧制作资产库画布 | 同上 |
| `/novel/detail/script?projectId=...&canvasId=...` | 短剧剧本工作区 | 旧捕获集合，未固定单条 Evidence ID |
| `/novel/detail/video?projectId=...` | 短剧剪辑工作区 | 旧捕获集合，未固定单条 Evidence ID |
| `/ai-tool/comic-studio` | 漫画工作室首页 | `ev_0320d4204d29bcc096c5e9fc64637279968958a701fc8e2e5d30849f2b92c3e4` |
| `/ai-tool/desktop-home` | 桌面首页 | 旧捕获集合，未固定单条 Evidence ID |

远程页面是 SPA；页面切换会复用同一个 CDP page target，不能只按 URL 判断当前工作区。必须同时记录当前 tab、面板、项目 ID 和画布 ID。

## 4. 短剧画布事实

认证态画布的主导航为：

- 剧本
- 制作资产库
- 分镜
- 剪辑

画布顶部还包含：

- 生成历史
- 项目记忆
- 灵感库
- 帮助中心
- 风格库
- 全局比例
- 分享
- 积分超市、会员中心

画布左侧菜单：

- 添加节点
- 工具箱
- 打开使用教程
- 打开快捷键说明
- 指针工具

画布视口工具栏：

- 重置
- 边的显示方式
- 整理画布
- 展示角色和场景
- 画布小地图
- 网格吸附
- 触摸板模式 / 鼠标模式
- 画布配色
- 缩放

添加节点菜单：

- 剧本：放置剧本内容
- 分镜故事板
- 角色
- 场景
- 3D 导演台
- 文本
- 图片
- 视频
- 音频
- 多轨剪辑器

右侧 Agent 区域：

- 项目记忆
- 灵感库
- 对话记录
- 新对话
- Agent 设置
- 模型与偏好
- 添加素材
- 引用素材
- 使用技能
- 发送

画布节点统计、项目名称、画布切换、ComfyUI 通道和供应商余额均在画布壳层内显示。

## 5. Skill 目录

### 5.1 分类

认证态 Skill 选择器包含：

- 全部
- 我的技能
- 收藏
- 短剧剧本
- 画布创作
- 分镜编辑
- 3D导演
- 智能剪辑

### 5.2 官方 Skill ID

以下 ID 来自 Skill 选择器 DOM 的 `data-value`，属于只读运行时观察。`packages/nodeShared/src/studioCatalog.ts` 已同步保存为 `dreaminaSkillId`。

| Skill | ID | 分类 |
| --- | --- | --- |
| 爆款短剧复刻 | `sk_official_a8ac91aa010d46f9` | 短剧剧本 |
| 剧本医生 | `sk_official_4f34fd8d256e1b7f` | 短剧剧本 |
| 创意生成剧本 | `sk_official_f7be1f39ed411f53` | 短剧剧本 |
| 玄幻仙侠短剧创意 | `sk_official_567175c3bf5a5025` | 短剧剧本 |
| 都市男频短剧创意 | `sk_official_6232b87f3a53d7eb` | 短剧剧本 |
| 小说改编 | `sk_official_33d8c499416a1077` | 短剧剧本 |
| 东方神话志怪短剧创意 | `sk_official_e6c45bac0548da77` | 短剧剧本 |
| 拉片反解剧本 | `sk_official_0aeb8e08c5115fb0` | 短剧剧本 |
| 种田赶海短剧创意 | `sk_official_db092efc1330b12a` | 短剧剧本 |
| 古装爱情短剧创意 | `sk_official_78f665237dceac71` | 短剧剧本 |
| 末世规则短剧创意 | `sk_official_63f6eb55c996a8b0` | 短剧剧本 |
| 都市恋爱短剧创意 | `sk_official_3a430b3e3f674c17` | 短剧剧本 |
| 年代家庭短剧创意 | `sk_official_2200e78d7c8083e7` | 短剧剧本 |
| 小说拆解 | `sk_official_6e20403c1950c75c` | 短剧剧本 |
| 旁白型剧本改编 | `sk_official_562dd41d2f1f99aa` | 短剧剧本 |
| 播客 | `sk_official_ce4fb5c85263b18f` | 短剧剧本 |
| 美术资产设计 | `sk_official_c4254e122d155e0a` | 画布创作 |
| 角色音色定制 | `sk_official_da2768b2e838459a` | 画布创作 |
| 短剧配音 | `sk_official_dcc6e45762d745b0` | 画布创作 |
| 情绪导演Skill | `sk_official_375032f84a48a8f1` | 画布创作 |
| 多宫格分镜 | `sk_official_ecfcada7762ac5e4` | 画布创作 |
| The Accident｜高颜值偶像剧 | `sk_official_bbcae5c1595eac8c` | 画布创作 |
| 视频局部精修 | `sk_official_1aa4fd9f099b3497` | 画布创作 |
| 白模渲染 | `sk_official_a7bc5c39b0218d73` | 画布创作 |
| 摄影增强 | `sk_official_faa09b476e6d04bf` | 分镜编辑 |
| 表演优化 | `sk_official_e50ed24dad8d172b` | 分镜编辑 |
| 引用优化 | `sk_official_b5c6efccc683b7ff` | 分镜编辑 |
| 分镜打分 | `sk_official_1c4e5172b2eba2d7` | 分镜编辑 |
| 剧本拆分镜 | `sk_official_0ff48c5c524445a6` | 分镜编辑 |
| 道具尺寸优化 | `sk_official_bfcd01326024509b` | 分镜编辑 |
| 安全优化 | `sk_official_3118d27d6de05852` | 分镜编辑 |
| 搭建 3D 场景 | `sk_official_53c56a7da18fb23a` | 3D导演 |
| 镜头预演 | `sk_official_5d138a92e780a913` | 3D导演 |
| 故事板3D预演 | `sk_official_9e9ddf63d471427c` | 3D导演 |
| 生成 3D 模型 | `sk_official_a8c511258bfad7cc` | 3D导演 |
| 生成角色动作 | `sk_official_9fcd8ce1257ea99e` | 3D导演 |
| 角色姿势 | `sk_official_a93ec5f6f63e8634` | 3D导演 |
| 预设场景搭建 | `sk_official_78bb878669b76def` | 3D导演 |
| 剧情粗剪 | `sk_official_9f927e71cdb44f24` | 智能剪辑 |
| 悬念预告 | `sk_official_8001a31f2eb9f38c` | 智能剪辑 |
| 短剧审片 | `sk_official_d36f9b9f1b97749c` | 智能剪辑 |
| 高能燃剪 | `sk_official_527efda46e81a8cf` | 智能剪辑 |
| 名场面切片 | `sk_official_6acb2c825a0ce4eb` | 智能剪辑 |
| 第三人称解说 | `sk_official_c0042a383046ecaf` | 智能剪辑 |
| 喜剧混剪 | `sk_official_24366bb881c19099` | 智能剪辑 |
| 高能混剪 | `sk_official_89735890af1f0f53` | 智能剪辑 |
| 角色混剪 | `sk_official_013504a940215fd6` | 智能剪辑 |
| 剧集字幕与配乐 | `sk_official_47bc03bf20755e2f` | 智能剪辑 |

Skill 详情弹窗还显示了用途描述、收藏数、使用数、示例媒体、分类和“立即使用”按钮。当前已确认“剧本医生”的用途为：诊断优化剧本，可定位节奏、钩子、人设、逻辑漏洞并给出可执行修改建议。

### 5.3 详情接口限制

已观察到只读详情接口：

`POST /api/biz/v3/agent/get_public_skill_detail`

请求体为 `{ "skill_id": "sk_official_..." }`。返回内容包括：

- `display_name`
- `description`
- `guide_words`
- `material_guide_words`
- `agent_name`
- `category_list`
- `output_genre`
- `app_effective_version`
- `favorite_count`
- `usage_count`
- `showcase_list`

官方 Skill 的 `content` 字段当前为 `null`，说明服务端没有把完整 Skill 提示词内容暴露给公开详情接口。因此只能稳定得到目录、输入引导、Agent 绑定和输出类型，不能把 `content: null` 解释为 Skill 没有内部提示词。

当前 49 个短剧 Skill 的官方 ID、描述、输入引导、Agent 名和输出类型已写入 `shortDramaSkillCatalog`，但这仍不等于完整 Skill 执行实现。完整执行还需要取得或重建每个 Skill 的工作流和工具契约。

## 6. 漫画工作室事实

漫画首页已确认：

- 创作模式：上传剧本、漫剧编剧台
- 题材选择
- 画面比例
- 生成章数
- 风格选择
- 选题库
- 剧情描述
- 参考素材
- 引用素材

漫剧编剧台 模型选择层已确认：

- 漫剧编剧台
- Doubao Seed 2.1 Lite
- GLM 5.3 Flash
- Minimax 2.7
- Doubao-Seed-2.0-lite
- 观星语言模型 3.5 flash

公开漫画模板详情已确认：

- 章节
- 逐页阅读
- 动画/漫画
- 七段式故事大纲
- 引用剧本改编

模板阅读器已观察到的运行时结构：

- `fullscreen-reader`
- `reader-container`
- `reader`
- `page-counter`（示例为 `1/17`）
- `page-slot`
- `page-video`
- `page-image`

模板示例数据：

- 标题：逃离死星
- 标签：硬核科幻、末日危机、星际逃亡
- 章节：共 28 章
- 受众：男频
- 类型：科幻
- 单页示例：第 1 章，`1/17`，720P，约 9 秒
- 创作模式：动画/漫画
- 页面操作：引用剧本改编、直接使用

这说明漫画阅读器是“章节 → 页面序列 → 页面媒体”的结构，页面可以承载图片或视频。认证态编辑器的页面布局、画格和气泡编辑仍需继续采集。

尚未取得认证态漫画项目编辑器证据，因此以下内容仍是未知：

- 章 → 页 → 画格的完整编辑状态
- 页面布局模板的具体 schema
- 画格形状、裁切、出血和对白锚点
- 阅读预览和动态漫画时间轴的状态模型
- 漫画项目导出和发布结构

这部分不能根据首页截图推断为已完成。

## 7. 对 SoloDrama 重构的约束

1. 画布必须复用现有 Vue Flow / `canvasHost`，不能另建第二套画布。
2. Skill 必须进入统一 Skill Registry，包含来源、官方 ID、分类、提示词、参数、工具权限、输入输出契约和版本。
3. 漫画必须有独立的 `Chapter / Page / Panel / Bubble / Caption / SFX` 领域模型，不能继续复用短剧的 `episode / scene / shot`。
4. 短剧和漫画共用 Agent 会话、任务、Provider、资产和文件系统，但必须注入不同的 Studio 上下文和 Skill 集合。
5. 即梦只读查询可以进入 MCP 工具层，但不能进入生成 Provider Registry。
6. 生成能力统一走 SoloDrama 自有 Provider，不调用即梦生成接口，不消耗即梦积分。

## 8. 当前结论

- 短剧画布和 Skill 目录已经具备较高置信度的只读运行时证据。
- 漫画首页和 漫剧编剧台 入口已确认，但漫画编辑器仍需认证态项目证据。
- 当前 SoloDrama 的 `studioCatalog` 只能视为目录和任务上下文，不能视为 Skill 已迁移。
- 全量重构应继续采集 Skill 详情、画布节点配置、任务状态、漫画项目编辑器和导出结构，再进入代码实现。
