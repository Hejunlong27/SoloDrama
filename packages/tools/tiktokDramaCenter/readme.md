# TikTok Drama Center

面向英语或拉美西语的单语言短剧持续生产流水线。插件内置 21 个题材 Skill，启动时确认题材和语言，默认使用 Qwen 文生图/编辑与 MiniMax H3 视频工作流，之后按剧逐部生成并写入发行目录。

## 启动

1. 调用 `startTikTokDramaBatch`，确认题材、英语或西语、总剧数、每部集数、输出目录、视频输入模式和并行数。
2. 未明确指定工作流时，自动使用以下全局默认工作流：
   - 文生图与图像编辑：`Qwen Image 2.1 Turbo 图生图（4 图）`（`solodramaComfyHub::a1f8b493-8656-4f11-bf2b-7f4e9ab43002`）
   - 视频：`MiniMax H3 短剧视频（稳定版）`（`solodramaComfyHub::f3f7c7d7-6f6f-4a6d-9b1a-2c4d5e6f7081`）
3. 启动时填写已签章权利声明路径；没有则留空，交付时会生成未签章 DOCX 并明确标记。

## 单部生产

1. 调用 `getTikTokDramaThemeSkill` 读取所选题材的完整 Skill。
2. Agent 按 Skill 生成整部结构化制作计划，并把原 Skill 的 4 分钟默认值改成当前每集秒数。
3. 调用 `saveTikTokDramaPlan` 写入计划、剧本、分镜和提示词。
4. 调用 `runTikTokDramaProduction` 生成资产、首帧、镜头视频、逐集字幕与母版、剧壳封面和版权资料。
5. 该部标记 `delivered` 后继续下一部，不等待逐部人工验收。

## 工作台与画布

工作台是正式制作数据源，画布是工作台实体的索引，不是第二套制作数据。

1. 工作台 Agent 发起创作，结构化计划先通过 `syncTikTokDramaWorkbench` 同步到 `.solodrama/production.json`。
2. 同步内容包含简介、世界观、角色、场景、道具、30 集剧本、分场、分镜、H3 视频提示词和分组视频 Take。
3. 工作台“角色与场景”“分镜与 Take”页签负责审阅和编辑正式实体。
4. 画布节点通过 `canvasBindings` 指向角色、场景、道具、镜头或素材；节点只承担索引、预览和定位。
5. `runTikTokDramaProduction` 在开始前自动同步工作台，并在每集完成后回写 Take、素材和阶段状态。
6. 同步不启动媒体任务，不删除资产、旧视频或 taskId；未知提交状态继续保留。
## 发行目录

```text
00-创作
03-剧本
04-资产
05-分镜
06-提示词
07-成片
08-合规
09-发行
  版权资料
    AI生成过程
    原始文件
  封面
  剧集
  文案
  README.md
  release-manifest.json
  发布清单.md
```

## 多实例

- 未设置实例列表时，任务交给云端 ComfyUI Hub，按实例兼容性、优先级和队列自动选择。
- 调用 `setTikTokDramaInstances` 可固定本批次使用的实例 ID；任务按轮转顺序派发，并继续受 `concurrency` 总并发限制。
- 已提交任务使用原实例的 `promptId` 恢复，不在失败后自动换实例重复提交。

## 凭据

- 插件不保存仙宫云或 ComfyUI 令牌。实例地址、Token 和 Header 统一在“设置 → 云端算力中心”配置，由宿主加密存储。
- 插件只引用已确认的 `providerId::modelId`，不读取令牌明文。

## 规则

- 一次只生产英语或西语中的一种，不做双语版本。
- 视频工作流自带声音优先；字幕由 FFmpeg 后期烧录。
- 成功镜头持久化到进度文件，重跑时跳过已真实存在的文件。
- 签章文件只做复制和登记，不核验真实性、不伪造签章。
- AI 生成过程材料使用真实提示词与真实生成结果合成，不伪造应用界面。
- 题材 Skill 基于 `ai-manju-skills-main`（MIT License，Copyright (c) 2026 zhanghao123vip）改编集成。
