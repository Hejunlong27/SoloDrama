import torch

try:
    import nvvfx
except ImportError:
    nvvfx = None


def _quality_levels():
    names = ["ULTRA", "HIGH", "MEDIUM", "LOW"]
    if nvvfx is None:
        return names
    enum_type = getattr(nvvfx.VideoSuperRes, "QualityLevel", None)
    if enum_type is None:
        return names
    available = [item.name for item in enum_type]
    return [name for name in names if name in available] or available


def _align(value):
    return max(8, int(round(value / 8)) * 8)


class SolodramaRtxImageUpscale:
    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "image": ("IMAGE",),
                "resolution": ("INT", {"default": 1080, "min": 64, "max": 7680, "step": 8}),
                "quality": (_quality_levels(), {"default": "ULTRA"}),
            }
        }

    RETURN_TYPES = ("IMAGE",)
    RETURN_NAMES = ("IMAGE",)
    FUNCTION = "upscale"
    CATEGORY = "SoloDrama/image"

    def upscale(self, image, resolution, quality):
        if nvvfx is None:
            raise RuntimeError(
                "NVIDIA RTX Image Super Resolution is unavailable. "
                "Install nvidia-vfx in the ComfyUI Python environment."
            )
        if not torch.cuda.is_available():
            raise RuntimeError("RTX Image Super Resolution requires a CUDA GPU")
        if image.ndim != 4 or image.shape[-1] < 3:
            raise ValueError("Expected an IMAGE batch shaped [B, H, W, C]")

        source_height = int(image.shape[1])
        source_width = int(image.shape[2])
        if source_height <= 0 or source_width <= 0:
            raise ValueError("Input image has invalid dimensions")

        # resolution is the target short edge; preserve the source aspect ratio.
        aspect = source_width / source_height
        if aspect >= 1:
            output_height = _align(resolution)
            output_width = _align(resolution * aspect)
        else:
            output_width = _align(resolution)
            output_height = _align(resolution / aspect)

        enum_type = getattr(nvvfx.VideoSuperRes, "QualityLevel", None)
        quality_level = getattr(enum_type, str(quality), None) if enum_type is not None else None
        vsr = nvvfx.VideoSuperRes(quality=quality_level) if quality_level is not None else nvvfx.VideoSuperRes()
        vsr.output_width = output_width
        vsr.output_height = output_height
        vsr.load()

        output_frames = []
        for frame in image:
            frame_tensor = frame[..., :3].to(device="cuda", dtype=torch.float32).permute(2, 0, 1).contiguous()
            result = vsr.run(frame_tensor)
            output = torch.from_dlpack(result.image).clone()
            if output.ndim == 4:
                output = output[0]
            output_frames.append(output.permute(1, 2, 0).clamp(0, 1).to(device=image.device, dtype=image.dtype))

        return (torch.stack(output_frames, dim=0),)


NODE_CLASS_MAPPINGS = {"SolodramaRtxImageUpscale": SolodramaRtxImageUpscale}
NODE_DISPLAY_NAME_MAPPINGS = {"SolodramaRtxImageUpscale": "SoloDrama RTX 图像高清放大"}
