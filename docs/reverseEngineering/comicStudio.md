# 即梦漫画工作室 REA

## 目标与证据

目标：即梦桌面端 `1.2.550` 的漫画工作室。

- 入口：`https://jimeng.jianying.com/ai-tool/comic-studio`
- 桌面端模块名：`comic`
- 页面标题：漫画工作室
- 页面运行时证据：REA `inspect_web_page`，URL 为 `https://jimeng.jianying.com/ai-tool/comic-studio`
- 打开详情页后 URL 示例：`/ai-tool/comic-studio?comicTemplate=<templateId>`

本轮只读浏览和接口复核，没有创建付费漫画项目。

## 首页创作入口

首页核心提示：

> 在漫画工作室，让故事跃然纸上

创作配置：

- 故事文本输入
- 上传剧本
- 漫剧编剧台
- 风格
- 题材
- 受众题材筛选
- 画面比例：默认 `9:16`
- 默认章节数：`10`
- 开始创作

首页还有：

- 我的漫画项目
- 选题库
- 精选作品
- 题材筛选
- 封面和创建时间信息

## 题材

官方题材标签：

- 都市
- 军事
- 科幻
- 历史
- 奇幻玄幻
- 武侠
- 仙侠
- 现实
- 游戏
- 悬疑推理
- 灵异民俗
- 诸天无限
- 言情纯爱

受众：

- 男频
- 女频
- 通用

对应接口：

- `POST /api/web/v3/comic/script_library/tag/list`
- `POST /api/web/v3/comic/showcase/category_list`

## 风格

风格库分为七个分类：

1. 日漫赛璐璐
2. 美漫与复古印刷
3. 绘本与卡通
4. 厚涂与奇幻CG
5. 国风与民俗
6. 韩漫与唯美
7. 梦核与实验风格

接口返回 50 个稳定漫画风格条目，每条包含：

- `style_id`
- `title`
- `category`
- `model_key`
- `style_pe_before`
- `style_pe_after`
- `source`
- `status`

当前默认风格：

```text
comic_style_01_01_npr_cel
哑光三渲二风格
```

代表风格：

- 美式剪影插画风格
- 复古红绿漫画风格
- 国风水墨志怪风格
- 日式少年热血漫画风格
- 洋红珠光厚涂风格
- 冷灰三渲二风格
- 清透三渲二风格
- 热血三渲二风格
- 淡彩少女漫画风格
- 冷色调韩系厚涂风格
- 80 年代中式梦核风格
- 暖赭色系赛璐璐风格

完整目录已写入 `packages/nodeShared/src/studioCatalog.ts` 的 `comicStudioStyles`。

## 漫画详情结构

点击模板封面后会进入漫画详情/阅读界面。详情字段包括：

- 标题
- 动画 / 漫画模式
- 章节导航
- 第 1 章、共 N 章
- 目标受众
- 故事类型
- 核心梗
- 故事概览
- 七段式故事大纲
- 引用剧本改编
- 封面、分页和视频预览

示例详情：

- 标题：逆风做局
- 章节数：24
- 目标受众：男频
- 故事类型：都市
- 核心梗：纯智斗、白手起家、死盘商铺改造、高智商商战、资本绞杀、底层逆袭、双强感情线
- 输出形态：动画
- 当前章节：第 1 章
- 当前页：1 / 18
- 预览规格：720P

## 漫画创作状态模型

基于页面和接口，重建时应至少保留：

```text
ComicProject
  projectId
  title
  cover
  styleId
  styleName
  genreIds[]
  audience
  chapterCount
  status

ComicChapter
  chapterId
  number
  title
  pageCount
  script
  outline

ComicPage
  pageId
  index
  layout
  panels[]

ComicPanel
  panelId
  index
  shotSize
  cameraAngle
  characters[]
  dialogue
  narration
  prompt
  referenceAssetIds[]
  outputAssetId
```

即梦展示字段中的 `total_page_count`、`episode_count`、`script_id`、`project_id`、`category`、`audience`、`showcase_type` 应在 SoloDrama 中映射为稳定业务 ID 和 Production 兼容字段。

## 关键接口

- `POST /api/web/v3/comic/showcase/category_list`
- `POST /api/web/v3/comic/list_showcase`
- `POST /api/web/v3/comic/style/category_list`
- `POST /api/web/v3/comic/style/list`
- `POST /api/web/v3/comic/script_library/tag/list`
- `POST /api/web/v3/comic/get_available_model_list`
- `POST /api/web/v3/context/list_history_project`

`get_available_model_list` 的 `scene` 取值：

- `web_comic_script`
- `web_comic_canvas`
- `web_comic_storyboard`

## SoloDrama 迁移结论

漫画工作室不应再新建一套与短剧完全不同的画布和资产中心。建议复用：

- Production 的章节、场景、镜头、资产、Take 和确认状态
- Vue Flow 画布和 `canvasBindings`
- 现有 Provider 与媒体任务
- Agent、Skills 和 MCP
- 项目工作区与文件命名规范

新增漫画专属层：

- 漫画风格目录
- 题材与受众
- 章 / 页 / 画格视图
- 画格提示词和画格产物
- 分页排版与阅读预览
- 动态漫画时间轴

这样可以让短剧和漫画共用创作基础设施，但不混淆两种工作室的表达和交互。

## 认证态补充证据

以下内容于 2026-12-13 通过本机 Dreamina 桌面端 `1.2.550` 的只读 CDP 观察补齐，未创建漫画项目、未上传素材、未执行生成或保存。

### 创作首页

- 首页存在风格选择、选题库、剧情描述、参考素材、引用素材、上传剧本、漫剧编剧台、题材、画面比例和生成章数。
- 漫画库可按分类筛选，当前公开分类包含：
  - 精选
  - 都市
  - 军事
  - 言情纯爱
  - 科幻
  - 历史
  - 奇幻玄幻
  - 武侠
  - 仙侠
  - 现实
  - 游戏
  - 悬疑推理
  - 灵异民俗
  - 诸天无限
- “题材”快捷选择实际观察到 15 项：
  - 都市、军事、科幻、历史、奇幻、武侠、仙侠、现实、玄幻、游戏、纯爱、言情、悬疑推理、灵异民俗、诸天无限
- 因此项目创建配置中的漫画题材目录已同步为 15 项；原 `fantasy` ID 保持兼容，但名称改为“奇幻”，新增 `xuanhuan`、`pureRomance`，`romance` 保留并改为“言情”。

### 画面比例与章节数

“画面比例 / 生成章数”面板确认：

- 画面比例：21:9、16:9、4:3、1:1、3:4、9:16
- 默认比例：9:16
- 默认生成章数：10，可拖动滑杆或直接输入

### 风格库

认证态风格库确认：

- 官方 / 我的风格
- 七个官方分类：
  - 日漫赛璐璐
  - 美漫与复古印刷
  - 绘本与卡通
  - 厚涂与奇幻CG
  - 国风与民俗
  - 韩漫与唯美
  - 梦核与实验风格
- 当前官方 50 条风格与 `comicStudioStyles` 的条目、名称和顺序一致。
- 默认风格为“哑光三渲二风格”。

### 漫剧编剧台

点击 漫剧编剧台 后会进入模型选择层，当前可选文本模型包括 漫剧编剧台 以及多种旗舰、智能、通用文本模型。模型条目会显示字符/积分换算和适用说明。

该步骤只确认了模型选择层，不确认后续编辑表单的完整字段。

### 公开模板详情

认证态打开公开漫画模板后确认：

- URL 使用 `comicTemplate=<templateId>`
- 阅读区提供“返回”“动画”模式、章节导航和页码导航
- 示例显示“第1章 1/17”
- 支持逐页按钮
- 信息字段包含：
  - 章节
  - 目标受众
  - 故事类型
  - 核心梗
  - 故事概览
  - 七段式故事大纲
  - 引用剧本改编
- 详情页操作包含“引用剧本改编”和“直接使用”

### 证据缺口

本轮认证态下没有发现可直接进入的已有漫画项目，因此没有创建新漫画项目，也没有把公开模板的阅读页误判为编辑器。以下能力仍需后续在用户明确允许创建测试项目或用已有漫画项目时补齐：

- 章 → 页 → 画格编辑器的真实交互
- 页面布局操作
- 画格几何编辑
- 对白/旁白/拟声词定位与字效
- 画格生成按钮、模型和任务状态
- 页面/章节版本
- 动态漫画时间轴
- 导出与发布

在这些证据补齐前，不能把 `comicWorkspace.vue` 或模板阅读页称为完整漫画工作室等价实现。
