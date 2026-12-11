# 画布高清放大

画布图片节点、图片生成节点、视频节点和视频生成节点的工具栏都提供「高清放大」。选择模式与目标分辨率后，SoloDrama 会创建下游生成节点、自动连线，并启动 ComfyUI 任务；原素材节点保持不变。

## 模式

| 媒体 | 模式 | ComfyUI 依赖 | 可选分辨率 |
| --- | --- | --- | --- |
| 图片 | RTX | `SolodramaRtxImageUpscale` + `nvidia-vfx` + CUDA GPU | 1080 / 1440 / 2160 / 3840 短边 |
| 图片 | SeedVR | `SeedVR2LoadDiTModel`、`SeedVR2LoadVAEModel`、`SeedVR2VideoUpscaler` | 1080 / 1440 / 2160 / 3840 短边 |
| 视频 | RTX | `SolodramaRtxVsr` + `nvidia-vfx` + CUDA GPU | 1080P / 1440P / 2160P |
| 视频 | SeedVR | 镜像已有 SeedVR2 3B FP8 与 FP16 VAE | 1080P / 1440P / 2160P |
| 视频 | Topaz | 社区 `TopazVideoAI` + 已授权并登录的 Topaz Video + `prob-4` | 1080P / 1440P / 2160P，可选 30fps / 45fps 补帧 |

SeedVR2 默认模型文件：

```text
seedvr2_ema_3b_fp8_e4m3fn.safetensors
ema_vae_fp16.safetensors
```

## 部署 RTX 图像节点

把仓库中的：

```text
packages/tools/tiktokDramaCenter/comfyNodes/solodramaRtxImageUpscale
```

复制到目标 ComfyUI 的：

```text
ComfyUI/custom_nodes/solodramaRtxImageUpscale
```

然后在 ComfyUI 的 Python 环境中安装并验证：

```bash
pip install nvidia-vfx
```

该节点使用 `nvvfx.VideoSuperRes` 处理单张图片，要求 NVIDIA RTX/Turing 及以上 GPU 和可用的 CUDA 环境。缺失依赖时会明确报错，不会用普通 Lanczos 缩放冒充 RTX 结果。

## 可选：社区本地 Topaz Video AI

Topaz 模式使用社区 `ComfyUI-TopazVideoAI` 本地节点，必须满足：

1. 已安装并登录授权的 Topaz Video（旧名 Topaz Video AI）。
2. ComfyUI 已安装 `sh570655308/ComfyUI-TopazVideoAI`。
3. 模型的真实目录中至少有 `prob-4.json` 和它引用的 `.tz3` / `.tz` 权重。

Topaz 工作流会优先根据源视频短边计算合适的初始放大倍数，再校正到用户选择的目标分辨率。开启补帧后，工作流会读取源视频真实帧率，自动计算 Topaz 所需倍率，并将输出校正为 30fps 或 45fps，避免帧数增加后播放速度变慢。

从夸克网盘：

```text
资源整合包 / topaz1.6.1 / models / topaz-models
```

只复制 `prob-4` 的 JSON 及其引用的权重，不要复制整套 Topaz 模型。默认模型目录为：

```text
C:\ProgramData\Topaz Labs LLC\Topaz Video\models
```

必要时设置：

```text
TVAI_MODEL_DIR=C:\ProgramData\Topaz Labs LLC\Topaz Video\models
TVAI_MODEL_DATA_DIR=C:\ProgramData\Topaz Labs LLC\Topaz Video\models
```

Topaz 模型属于 Topaz 的授权内容，仓库不内置、不代为分发，也不自动从网盘下载。
