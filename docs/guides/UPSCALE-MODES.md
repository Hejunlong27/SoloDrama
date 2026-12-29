# 画布高清放大

画布图片节点、图片生成节点、视频节点和视频生成节点的工具栏都提供「高清放大」。选择放大模式和规格后，SoloDrama 会创建下游生成节点、自动连线，并启动 ComfyUI 任务；原素材节点保持不变。

## 模式

| 媒体 | 模式 | ComfyUI 依赖 | 可选分辨率 |
| --- | --- | --- | --- |
| 图片 | RTX | `SolodramaRtxImageUpscale` + `nvidia-vfx` + CUDA GPU | 1080 / 1440 / 2160 / 3840 短边 |
| 图片 | SeedVR | `SeedVR2LoadDiTModel`、`SeedVR2LoadVAEModel`、`SeedVR2VideoUpscaler` | 1080 / 1440 / 2160 / 3840 短边 |
| 视频 | RTX | `SolodramaRtxVsr` + `nvidia-vfx` + CUDA GPU | 1080P / 1440P / 2160P |
| 视频 | SeedVR | 镜像已有 SeedVR2 3B FP8 与 FP16 VAE | 1080P / 1440P / 2160P |
| 视频 | RelayVSR | `RelayVSRConditioning`、`VSRDecode`、`FrameInterpolationModelLoader`、`FrameInterpolate` + RelayVSR x2 与 RIFE v4.25 | 固定 2x 源分辨率，可选 RIFE 补帧（默认 2x 帧率） |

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

## RelayVSR 视频 2x 超分与补帧

视频放大中的 RelayVSR 模式使用 ComfyUI 内置节点 `RelayVSRConditioning`、`VSRDecode`、`FrameInterpolationModelLoader` 与 `FrameInterpolate`，不再依赖商业 Topaz Video 授权。

需要的模型文件：

```text
ComfyUI/models/diffusion_models/relayvsr_x2_lightx2v_int8_convrot.safetensors
ComfyUI/models/vae/relayvsr_flash_vae_x2_fp32.safetensors
ComfyUI/models/frame_interpolation/rife_v4.25.safetensors
```

模型来自 `Comfy-Org/RelayVSR` 与 `Comfy-Org/Frame-Interpolation`（仙宫云镜像从 ModelScope 同名仓库下载）。依赖 `comfy-kitchen>=0.2.41`，当前 ComfyUI `requirements.txt` 已要求 `0.2.41`。

工作流按源分辨率放大 2 倍并保留原音轨；开启 RIFE 补帧后，输出帧率按补帧倍率提升（默认 2x，例如 24fps → 48fps），关闭补帧时只输出 2x 超分视频。
