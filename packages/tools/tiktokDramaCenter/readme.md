# 短剧流水线

面向英语、拉美西语或中文的单语言短剧持续生产流水线。创作阶段默认调用 v1.1.1.8 长篇短剧制作技能（`v118workflow`），插件负责批次、计划落盘、ComfyUI 媒体任务、断点恢复、工作台/画布同步、字幕和发行。旧工具名 `startTikTokDramaBatch` 继续兼容。

## 启动

1. 调用 `startShortDramaPipeline`，可以直接传入 `scriptText`、`scriptPath` 或 `sourceDirectory`；有剧本时不需要选题材。没有剧本时才选择题材。随后确认英语/西语/中文、画风、总剧数、每部集数、输出目录和并行数。
2. 未明确指定工作流时，自动使用以下全局默认工作流：
   - 文生图：`Moss 文生图`（`solodramaComfyHub::91966584-48b2-4f01-9d9c-d94329ae8001`）
   - 图像编辑：`Qwen Image 2.1 Turbo 图生图（4 图）`（`solodramaComfyHub::a1f8b493-8656-4f11-bf2b-7f4e9ab43002`）
   - 视频：`MiniMax H3 短剧视频（均衡版）`（`solodramaComfyHub::48a45365-af1d-46d8-b0fd-98d35fdc3de0`）
3. 启动时填写已签章权利声明路径；没有则留空，交付时会生成未签章 DOCX 并明确标记。

## 单部生产

1. 调用 `getShortDramaCreationSkill` 读取 v1.1.1.8 `v118workflow` 的 `SKILL.md`，再按技能引用读取当前阶段资料。
2. Agent 按 `v118workflow` 生成整部结构化制作计划；插件题材 Skill 仅作为旧版兼容入口，不作为默认创作引擎。
3. 先调用 `saveTikTokDramaPlan` 写入元数据、角色、场景、道具和第 1-10 集，再用 `saveTikTokDramaEpisodes` 按每批最多 10 集补齐剩余剧集。禁止用一个超长模型输出生成全部 60 集；计划未满 60 集时 `runTikTokDramaProduction` 会拒绝启动。单镜头不超过 6 秒、平均 2-3 秒；新视频任务按 8-12 秒自动拼接相邻镜头；历史已完成的分组继续复用，不重新生成。镜头机位按整集节奏轮换，强钩子只用于每集开头，悬念只用于每集结尾。
4. 调用 `runTikTokDramaProduction` 生成角色四视图、场景和道具参考资产。每个角色只生成一张标准四视图，不再生成定妆照或独立基础图。统一流程为：Moss 文生图 → SeedVR2 2K 高清放大；参考图生成链不使用图像编辑模型，放大完成后才允许进入视频生成。视频任务图片参考合计不超过 9 张，分镜格、角色、场景和道具共同计入；H3 默认使用真真图片 G v2.6 低价版、1K 生成的 3×3 九宫格分镜。每集按“片段拼接 → NVIDIA RTX VSR 放大到 1080p → 字幕烧录”生成发行母版，并继续制作剧壳封面和版权资料。
5. 整部剧目录生成后，必须通过镜像内置 `bdpan` 将整个剧目录上传到 `SOLODRAMA_BAIDU_REMOTE_ROOT/<MMDD+剧序号-剧名>`；上传内容包含创作记录、资产、提示词、成片和发行资料。上传失败不会标记为 `delivered`。
6. 该部标记 `delivered` 后继续下一部，不等待逐部人工验收。

## 工作台与画布

工作台是正式制作数据源，画布是工作台实体的索引，不是第二套制作数据。画布 Agent 可以直接用“用这个剧本启动短剧流水线”触发本插件。

1. 工作台 Agent 发起创作，结构化计划先通过 `syncTikTokDramaWorkbench` 同步到 `.solodrama/production.json`。
2. 同步内容包含简介、世界观、角色、场景、道具、60 集剧本、分场、分镜、H3 视频提示词和分组视频 Take。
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

## 百度网盘归档

- 目标根路径由环境变量 `SOLODRAMA_BAIDU_REMOTE_ROOT` 配置，上传目录为 `目标根路径/<MMDD+剧序号-剧名>`，例如 `120101-El Jardín de los Ecos`。
- 使用镜像内置 `/root/.local/bin/bdpan`，首次使用必须先完成百度网盘官方授权。
- 每部剧在完整生成后上传整个剧目录，不只是 `09-发行`；上传失败时该部保持失败状态，修复授权或网络后可从同一部重试。

## 多实例

- 未设置实例列表时，任务交给云端 ComfyUI Hub，按实例兼容性、优先级和队列自动选择。
- 调用 `setTikTokDramaInstances` 可固定本批次使用的实例 ID；任务按轮转顺序派发，并继续受 `concurrency` 总并发限制。
- 已提交任务使用原实例的 `promptId` 恢复，不在失败后自动换实例重复提交。

## 凭据

- 插件不保存仙宫云或 ComfyUI 令牌。实例地址、Token 和 Header 统一在“设置 → 云端算力中心”配置，由宿主加密存储。
- 插件只引用已确认的 `providerId::modelId`，不读取令牌明文。

## 参考图 2K 前置放大

- 默认工作流：`SeedVR2 参考图 2K 前置放大`（`solodramaComfyHub::3c5f8f42-9d37-4f2c-8b1a-7e6d5c4b3a21`）。
- 模型：`seedvr2_ema_3b_fp8_e4m3fn.safetensors`、`ema_vae_fp16.safetensors`。
- 自定义节点：`SeedVR2 Video Upscaler`，固定提交 `912ab4a5da8bb3590c4659f8f19160a7bd88a656`。
- 角色只生成一张标准四视图：左侧40%脸部特写，右侧60%三等分为正面、侧面、背面全身；不再生成定妆照或基础图。
- 角色四视图、场景图和道具图都必须经过一次 SeedVR2 放大；不再使用 FFmpeg 普通缩放作为 2K 兜底。
- 场景构图统一保留前景纵深画框、中景开阔平坦站位区、背景空间层次、对称三分法、汇聚引导线和柔和明亮主光。
- 道具构图统一为纯色米白背景，左侧50%-55%为3/4英雄视角，右侧45%-50%为正面、侧面、背面正交三视图。

## 画布高清放大

- 图片节点和图片生成节点提供「高清放大」：RTX 图像放大需要 ComfyUI 安装 `SolodramaRtxImageUpscale` 自定义节点与 `nvidia-vfx`；SeedVR2 图像放大复用镜像已有 SeedVR2 模型。
- 视频节点和视频生成节点提供「高清放大」：RTX VSR 使用 `SolodramaRtxVsr`，SeedVR2 使用镜像已有 3B FP8 + FP16 VAE，Topaz 使用社区 `TopazVideoAI` 节点，要求已安装并登录授权的 Topaz Video，默认 Proteus `prob-4`，支持 1080P/1440P/2160P 目标分辨率和可选 30fps/45fps 补帧。
- 所有模式都创建下游节点并保留原节点；Agent 可对图片或视频节点调用 `node:upscaleImage` / `node:upscaleVideo`。
- 只有在使用社区 `ComfyUI-TopazVideoAI` 本地节点时，才需要已授权的 Topaz Video 和 `prob-4` 模型文件；从 `资源整合包/topaz1.6.1/models/topaz-models` 只复制 `prob-4.json` 及其引用的 `.tz3/.tz` 权重，不要复制整套模型。

## 规则

- 一次只生产英语、西语或中文中的一种，不做双语版本。
- 视频工作流自带声音优先；同一集先完成无字幕片段拼接，再通过 RTX VSR 流式放大到 1080p，最后用 FFmpeg 烧录字幕。
- RTX VSR 使用 `SoloDrama RTX VSR 视频放大 1080p` 默认工作流；输出分辨率不符合 1080p 时该集会报错，不把普通缩放结果冒充 RTX 结果。
- 成功镜头持久化到进度文件；已有完整视频分组优先复用，重跑时跳过已真实存在的文件。
- 单个 H3 视频任务图片参考合计不超过 9 张；超过时优先保留关键分镜，再按镜头顺序保留场景、角色和道具，不得因超限重置已完成剧集。
- `resetTikTokDramaMediaProgress` 必须明确指定 `episodeNumbers`；生产报错时禁止自动重置、拆分镜头、修改分组或清理任务。
- 签章文件只做复制和登记，不核验真实性、不伪造签章。
- AI 生成过程材料使用真实提示词与真实生成结果合成，不伪造应用界面。
- 默认创作技能为 `v118workflow` 长篇短剧制作技能；旧题材 Skill 继续保留用于兼容已有批次。
