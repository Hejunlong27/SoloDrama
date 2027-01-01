# Solodrama 本地 LaMa 字幕填补引擎

- 引擎：LaMa TorchScript，本地 GPU 推理（PyTorch 2.14.0+cu132）。
- 模型：`models/lamaTorchscript.pt`（196.6 MB，从 D 盘项目素材目录复制而来）。
- 推理脚本：`lamaInpaintWorker.py`（随 Solodrama 仓库维护）。
- Python 环境：`venv/`，继承本机 ComfyUI 独立环境（D 盘）中的 PyTorch CUDA 运行时，并安装了 OpenCV / NumPy。

## 工作方式

Solodrama 的「去除字幕」只保留这一种能力：

1. 用户在视频预览上框选实际字幕文字行，可框选多个矩形区域。
2. 每个区域设置生效的起止时间，结束时间填 0 表示处理到片尾。
3. 服务端把同一时间窗的多个矩形合并为一个任务区域，并自动向外扩约 0.8% 画宽的安全边距，覆盖字幕描边。
4. Python Worker 按帧判断命中的时间窗，仅在这些帧、这些矩形内生成掩膜，用 512×512 LaMa TorchScript 局部推理补画；多个重叠裁块采用余弦权重融合，避免拼接接缝。
5. 画面通过 `rawvideo` 管道直接交给 FFmpeg 编码为 H.264（CRF 16、veryfast），音轨 `-c:a copy`，不裁剪、不变形、不使用 `-shortest`。

## 模型与运行文件

- 模型：`models/lamaTorchscript.pt` 必须保留在 D 盘本目录。
- 运行缓存、临时文件：`cache/`、`temp/`、`work/`。
- 这些大文件和虚拟环境已通过 `.gitignore` 排除，不进入 GitHub。

## 实测参数

参考素材：`test/sampleClip10s.mp4`（1080×1920，29.7 fps，302 帧）。
在 RTX 4060 Laptop 8GB 上：
- 两段时间窗（0–2.2s、2.2–4.6s）四行字幕框，共 302 帧重编码，LaMa 只在命中的帧上推理：约 40–50 秒。
- 原 MI-GAN/VSR 方案已删除；旧的字幕带 `delogo`、裁掉底部和字形掩膜分支不再保留。