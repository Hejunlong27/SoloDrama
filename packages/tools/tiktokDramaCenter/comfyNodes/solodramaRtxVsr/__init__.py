import hashlib
import math
import os
import shutil
import subprocess
import tempfile

import cv2
import numpy as np
import torch

import folder_paths
from comfy.utils import ProgressBar

try:
    import nvvfx
except ImportError:
    nvvfx = None


def _tool(name):
    path = shutil.which(name)
    if not path:
        raise RuntimeError(f"RTX VSR requires {name} on PATH")
    return path


def _run_checked(args, stderr):
    process = subprocess.run(args, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    if process.returncode != 0:
        detail = process.stderr.decode("utf-8", errors="replace").strip()
        raise RuntimeError(f"RTX VSR ffmpeg failed: {detail or stderr or process.returncode}")


class SolodramaRtxVsr:
    @classmethod
    def INPUT_TYPES(cls):
        quality_levels = ["ULTRA", "HIGH", "MEDIUM", "LOW"]
        if nvvfx is not None:
            quality_levels = [item.name for item in nvvfx.VideoSuperRes.QualityLevel if item.name in {"ULTRA", "HIGH", "MEDIUM", "LOW"}]
        return {
            "required": {
                "video": ("STRING", {"default": "", "placeholder": "input video filename"}),
                "width": ("INT", {"default": 1080, "min": 8, "max": 7680, "step": 8}),
                "height": ("INT", {"default": 1920, "min": 8, "max": 7680, "step": 8}),
                "fps": ("FLOAT", {"default": 30, "min": 1, "max": 120, "step": 0.001}),
                "quality": (quality_levels, {"default": "ULTRA"}),
                "crf": ("INT", {"default": 18, "min": 0, "max": 51, "step": 1}),
                "filename_prefix": ("STRING", {"default": "solodrama_rtx_vsr"}),
            }
        }

    RETURN_TYPES = ()
    FUNCTION = "upscale"
    CATEGORY = "SoloDrama/video"
    OUTPUT_NODE = True

    @classmethod
    def IS_CHANGED(cls, video, **kwargs):
        path = folder_paths.get_annotated_filepath(video)
        with open(path, "rb") as handle:
            return hashlib.sha256(handle.read()).hexdigest()

    def upscale(self, video, width, height, fps, quality, crf, filename_prefix):
        if nvvfx is None:
            raise RuntimeError("NVIDIA RTX Video Super Resolution is unavailable. Install nvidia-vfx in the ComfyUI Python environment.")
        if not torch.cuda.is_available():
            raise RuntimeError("RTX VSR requires a CUDA GPU")

        source = folder_paths.get_annotated_filepath(video)
        if not os.path.isfile(source):
            raise FileNotFoundError(source)
        width = max(8, int(round(width / 8)) * 8)
        height = max(8, int(round(height / 8)) * 8)

        capture = cv2.VideoCapture(source)
        if not capture.isOpened():
            raise RuntimeError(f"Cannot decode source video: {source}")
        source_width = int(capture.get(cv2.CAP_PROP_FRAME_WIDTH))
        source_height = int(capture.get(cv2.CAP_PROP_FRAME_HEIGHT))
        if source_width <= 0 or source_height <= 0:
            raise RuntimeError("Cannot read source video dimensions")
        # ACT: NVIDIA VFX only supports stable 2x/3x/4x scaling; scale the VSR result back to the requested size.
        scale_factor = max(2, min(4, math.ceil(max(width / source_width, height / source_height))))
        vsr_width = max(8, int(round(source_width * scale_factor / 8)) * 8)
        vsr_height = max(8, int(round(source_height * scale_factor / 8)) * 8)
        source_frames = int(capture.get(cv2.CAP_PROP_FRAME_COUNT))
        progress = ProgressBar(max(1, source_frames))

        output_dir = folder_paths.get_output_directory()
        full_output_folder, filename, counter, subfolder, _ = folder_paths.get_save_image_path(filename_prefix, output_dir)
        output_name = f"{filename}_{counter:05}-rtxvsr-{min(width, height)}p.mp4"
        output_path = os.path.join(full_output_folder, output_name)
        video_only_path = os.path.join(full_output_folder, f".{filename}_{counter:05}-rtxvsr-video.mp4")

        ffmpeg = _tool("ffmpeg")
        encoder = subprocess.Popen(
            [
                ffmpeg, "-hide_banner", "-loglevel", "error", "-y",
                "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{vsr_width}x{vsr_height}", "-r", str(fps), "-i", "pipe:0",
                "-vf", f"scale={width}:{height}:flags=lanczos",
                "-an", "-c:v", "libx265", "-preset", "medium", "-crf", str(crf), "-pix_fmt", "yuv420p10le",
                "-movflags", "+faststart", video_only_path,
            ],
            stdin=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )

        quality_level = getattr(nvvfx.VideoSuperRes.QualityLevel, quality, nvvfx.VideoSuperRes.QualityLevel.ULTRA)
        vsr = nvvfx.VideoSuperRes(quality_level)
        vsr.output_width = vsr_width
        vsr.output_height = vsr_height
        vsr.load()

        try:
            while True:
                ok, frame = capture.read()
                if not ok:
                    break
                frame_rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
                frame_tensor = torch.from_numpy(frame_rgb).permute(2, 0, 1).cuda().contiguous()
                result = torch.from_dlpack(vsr.run(frame_tensor).image).clone()
                output = result.clamp(0.0, 1.0).mul(255.0).round().byte().permute(1, 2, 0).cpu().numpy()
                encoder.stdin.write(output.tobytes())
                progress.update(1)
            encoder.stdin.close()
            encoder_code = encoder.wait()
            if encoder_code != 0:
                detail = encoder.stderr.read().decode("utf-8", errors="replace").strip()
                raise RuntimeError(f"RTX VSR video encoding failed: {detail or encoder_code}")
            _run_checked(
                [
                    ffmpeg, "-hide_banner", "-loglevel", "error", "-y",
                    "-i", video_only_path, "-i", source,
                    "-map", "0:v:0", "-map", "1:a:0?", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
                    "-shortest", "-movflags", "+faststart", output_path,
                ],
                "audio mux failed",
            )
        finally:
            capture.release()
            if encoder.poll() is None:
                encoder.kill()
                encoder.wait()
            if os.path.exists(video_only_path):
                os.remove(video_only_path)

        if not os.path.isfile(output_path) or os.path.getsize(output_path) <= 0:
            raise RuntimeError("RTX VSR completed without a valid output video")

        return {
            "ui": {
                "gifs": [{
                    "filename": output_name,
                    "subfolder": subfolder,
                    "type": "output",
                    "format": "video/h265-mp4",
                }]
            },
            "result": (),
        }


NODE_CLASS_MAPPINGS = {"SolodramaRtxVsr": SolodramaRtxVsr}
NODE_DISPLAY_NAME_MAPPINGS = {"SolodramaRtxVsr": "SoloDrama RTX VSR 1080p"}
