#!/usr/bin/env python3
"""Local LaMa TorchScript subtitle inpainter for Solodrama.

Usage: python lamaInpaintWorker.py --request request.json

The request is one JSON object with inputPath, outputPath, modelPath, device,
regions (each with start, end and source-pixel boxes), optional fps, preset,
crf, ffmpegPath and controlPath. Events are written as JSON lines to stdout.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import shutil
import subprocess
from pathlib import Path
from typing import Any

import cv2
import numpy as np
import torch

CROP_SIZE = 512
TAPER_SIZE = 48


def emit(event: dict[str, Any]) -> None:
    print(json.dumps(event, ensure_ascii=False), flush=True)


def fail(message: str) -> None:
    raise RuntimeError(message)


def readRequest(path: str) -> dict[str, Any]:
    with open(path, "r", encoding="utf-8") as file:
        data = json.load(file)
    if not isinstance(data, dict):
        fail("request must be a JSON object")
    return data


def checkCancelled(path: str) -> bool:
    if not path:
        return False
    try:
        with open(path, "r", encoding="utf-8") as file:
            data = json.load(file)
        return bool(isinstance(data, dict) and data.get("cancel"))
    except (OSError, ValueError, TypeError):
        return False


def buildMask(frameShape: tuple[int, ...], boxes: list[list[int]]) -> np.ndarray:
    height, width = frameShape[:2]
    mask = np.zeros((height, width), dtype=np.uint8)
    for rawBox in boxes:
        if len(rawBox) != 4:
            continue
        x0, y0, x1, y1 = (int(value) for value in rawBox)
        x0 = max(0, min(width, x0))
        y0 = max(0, min(height, y0))
        x1 = max(0, min(width, x1))
        y1 = max(0, min(height, y1))
        if x1 > x0 and y1 > y0:
            mask[y0:y1, x0:x1] = 255
    return mask


def axisOrigins(minValue: int, maxValue: int, limit: int) -> list[int]:
    if limit <= CROP_SIZE:
        return [0]
    maxOrigin = limit - CROP_SIZE
    clamp = lambda value: max(0, min(maxOrigin, int(value)))
    span = maxValue - minValue
    if span <= CROP_SIZE:
        return [clamp((minValue + maxValue) // 2 - CROP_SIZE // 2)]
    if span <= CROP_SIZE * 2:
        first = clamp(minValue)
        last = clamp(maxValue - CROP_SIZE)
        return [first] if first == last else [first, last]
    origins: list[int] = []
    position = minValue
    while position < maxValue:
        origin = clamp(position)
        if not origins or origins[-1] != origin:
            origins.append(origin)
        if origin >= maxOrigin:
            break
        position = origin + CROP_SIZE
    last = clamp(maxValue - CROP_SIZE)
    if origins[-1] != last:
        origins.append(last)
    return origins


def tileWindow(height: int, width: int) -> np.ndarray:
    wy = np.ones(height, dtype=np.float32)
    wx = np.ones(width, dtype=np.float32)
    ry = min(TAPER_SIZE, height // 3)
    rx = min(TAPER_SIZE, width // 3)
    if ry > 1:
        ramp = 0.5 - 0.5 * np.cos(
            np.linspace(0.5 * np.pi / ry, np.pi - 0.5 * np.pi / ry, ry, dtype=np.float32)
        )
        wy[:ry] *= ramp
        wy[-ry:] *= ramp[::-1]
    if rx > 1:
        ramp = 0.5 - 0.5 * np.cos(
            np.linspace(0.5 * np.pi / rx, np.pi - 0.5 * np.pi / rx, rx, dtype=np.float32)
        )
        wx[:rx] *= ramp
        wx[-rx:] *= ramp[::-1]
    return np.outer(wy, wx)


def inpaintRegion(
    frame: np.ndarray,
    boxes: list[list[int]],
    model: torch.jit.ScriptModule,
    device: torch.device,
) -> np.ndarray:
    mask = buildMask(frame.shape, boxes)
    ys, xs = np.where(mask > 0)
    if len(xs) == 0:
        return frame
    minX, maxX = int(xs.min()), int(xs.max() + 1)
    minY, maxY = int(ys.min()), int(ys.max() + 1)
    height, width = frame.shape[:2]
    xOrigins = axisOrigins(minX, maxX, width)
    yOrigins = axisOrigins(minY, maxY, height)
    crops = []
    for originY in yOrigins:
        for originX in xOrigins:
            cropHeight = min(CROP_SIZE, height - originY)
            cropWidth = min(CROP_SIZE, width - originX)
            cropMask = mask[originY:originY + cropHeight, originX:originX + cropWidth]
            if cropMask.max() == 0:
                continue
            crops.append((originY, originX, cropHeight, cropWidth, cropMask))
    if not crops:
        return frame
    accY1 = min(item[0] for item in crops)
    accY2 = max(item[0] + item[2] for item in crops)
    accX1 = min(item[1] for item in crops)
    accX2 = max(item[1] + item[3] for item in crops)
    colorAcc = np.zeros((accY2 - accY1, accX2 - accX1, 3), dtype=np.float32)
    weightAcc = np.zeros((accY2 - accY1, accX2 - accX1), dtype=np.float32)
    for originY, originX, cropHeight, cropWidth, cropMask in crops:
        crop = frame[originY:originY + cropHeight, originX:originX + cropWidth]
        if cropHeight < CROP_SIZE or cropWidth < CROP_SIZE:
            paddedCrop = cv2.copyMakeBorder(
                crop,
                0,
                CROP_SIZE - cropHeight,
                0,
                CROP_SIZE - cropWidth,
                cv2.BORDER_REPLICATE,
            )
            paddedMask = np.zeros((CROP_SIZE, CROP_SIZE), dtype=np.uint8)
            paddedMask[:cropHeight, :cropWidth] = cropMask
        else:
            paddedCrop = crop
            paddedMask = cropMask
        rgb = cv2.cvtColor(paddedCrop, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
        imageTensor = torch.from_numpy(np.ascontiguousarray(rgb.transpose(2, 0, 1))).unsqueeze(0).to(device)
        maskTensor = torch.from_numpy((paddedMask > 0).astype(np.float32)).unsqueeze(0).unsqueeze(0).to(device)
        with torch.inference_mode():
            output = model(imageTensor, maskTensor)
        if isinstance(output, (tuple, list)):
            output = output[0]
        if output.ndim == 4:
            output = output[0]
        result = output.permute(1, 2, 0).detach().cpu().numpy()
        result = (np.clip(result, 0.0, 1.0) * 255.0).astype(np.float32)[:cropHeight, :cropWidth, ::-1]
        weight = tileWindow(cropHeight, cropWidth) * (cropMask > 0).astype(np.float32)
        offsetY = originY - accY1
        offsetX = originX - accX1
        colorAcc[offsetY:offsetY + cropHeight, offsetX:offsetX + cropWidth] += result * weight[..., None]
        weightAcc[offsetY:offsetY + cropHeight, offsetX:offsetX + cropWidth] += weight
    valid = weightAcc > 0
    if not np.any(valid):
        return frame
    blended = np.clip(colorAcc / np.maximum(weightAcc, 1e-6)[..., None], 0.0, 255.0).astype(np.uint8)
    region = frame[accY1:accY2, accX1:accX2]
    region[valid] = blended[valid]
    return frame


def parseRegions(value: Any) -> list[dict[str, Any]]:
    if not isinstance(value, list) or not value:
        fail("regions must be a non-empty list")
    regions: list[dict[str, Any]] = []
    for index, raw in enumerate(value):
        if not isinstance(raw, dict):
            fail(f"region {index + 1} must be an object")
        start = float(raw.get("start", 0.0))
        end = float(raw.get("end", 0.0))
        if not math.isfinite(start) or start < 0:
            fail(f"region {index + 1} has invalid start time")
        if not math.isfinite(end) or end <= start:
            fail(f"region {index + 1} has invalid end time")
        boxes = raw.get("boxes")
        if not isinstance(boxes, list) or not boxes:
            fail(f"region {index + 1} needs at least one box")
        normalizedBoxes: list[list[int]] = []
        for box in boxes:
            if not isinstance(box, list) or len(box) != 4:
                fail(f"region {index + 1} has an invalid box")
            x0, y0, x1, y1 = (int(item) for item in box)
            if x1 <= x0 or y1 <= y0:
                fail(f"region {index + 1} has an empty box")
            normalizedBoxes.append([x0, y0, x1, y1])
        regions.append({"start": start, "end": end, "boxes": normalizedBoxes})
    return regions


def ffmpegError(proc: subprocess.Popen) -> str:
    try:
        stderr = proc.stderr.read().decode("utf-8", errors="replace") if proc.stderr else ""
    except Exception:
        stderr = ""
    return stderr.strip()[-2000:] or f"ffmpeg exited with code {proc.returncode}"


def terminateProcess(proc: subprocess.Popen) -> None:
    if proc.poll() is not None:
        return
    try:
        proc.terminate()
        proc.wait(timeout=3)
    except Exception:
        try:
            proc.kill()
            proc.wait(timeout=3)
        except Exception:
            pass


def main() -> int:
    parser = argparse.ArgumentParser(description="Local LaMa TorchScript subtitle inpainter")
    parser.add_argument("--request", required=True)
    args = parser.parse_args()
    try:
        request = readRequest(args.request)
        inputPath = Path(str(request.get("inputPath") or ""))
        outputPath = Path(str(request.get("outputPath") or ""))
        modelPath = Path(str(request.get("modelPath") or ""))
        controlPath = str(request.get("controlPath") or "")
        if not inputPath.is_file():
            fail(f"input video does not exist: {inputPath}")
        if not modelPath.is_file():
            fail(f"LaMa model does not exist: {modelPath}")
        regions = parseRegions(request.get("regions"))
        device = torch.device(str(request.get("device") or ("cuda" if torch.cuda.is_available() else "cpu")))
        if device.type == "cuda" and not torch.cuda.is_available():
            fail("CUDA is not available")
        outputPath.parent.mkdir(parents=True, exist_ok=True)
        with open(modelPath, "rb") as modelFile:
            model = torch.jit.load(modelFile, map_location=device).eval()
        with torch.inference_mode():
            _ = model(
                torch.zeros(1, 3, CROP_SIZE, CROP_SIZE, device=device),
                torch.zeros(1, 1, CROP_SIZE, CROP_SIZE, device=device),
            )
        capture = cv2.VideoCapture(str(inputPath))
        if not capture.isOpened():
            fail(f"cannot open video: {inputPath}")
        try:
            width = int(capture.get(cv2.CAP_PROP_FRAME_WIDTH))
            height = int(capture.get(cv2.CAP_PROP_FRAME_HEIGHT))
            fps = float(request.get("fps") or capture.get(cv2.CAP_PROP_FPS) or 24.0)
            total = int(capture.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
            if width <= 0 or height <= 0:
                fail("cannot read video size")
            if not math.isfinite(fps) or fps <= 0:
                fps = 24.0
            ffmpeg = str(request.get("ffmpegPath") or shutil.which("ffmpeg") or "ffmpeg")
            preset = str(request.get("preset") or "veryfast")
            crf = int(request.get("crf") or 16)
            command = [
                ffmpeg,
                "-y",
                "-hide_banner",
                "-loglevel",
                "error",
                "-f",
                "rawvideo",
                "-pix_fmt",
                "bgr24",
                "-s",
                f"{width}x{height}",
                "-r",
                f"{fps:.6f}",
                "-i",
                "-",
                "-i",
                str(inputPath),
                "-map",
                "0:v:0",
                "-map",
                "1:a:0?",
                "-c:v",
                "libx264",
                "-preset",
                preset,
                "-crf",
                str(crf),
                "-pix_fmt",
                "yuv420p",
                "-c:a",
                "copy",
                "-movflags",
                "+faststart",
                str(outputPath),
            ]
            creationFlags = getattr(subprocess, "CREATE_NO_WINDOW", 0) if os.name == "nt" else 0
            encoder = subprocess.Popen(
                command,
                stdin=subprocess.PIPE,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.PIPE,
                creationflags=creationFlags,
            )
            frameIndex = 0
            cancelled = False
            try:
                while True:
                    if frameIndex % 5 == 0 and checkCancelled(controlPath):
                        cancelled = True
                        break
                    ok, frame = capture.read()
                    if not ok:
                        break
                    timestamp = frameIndex / fps
                    for region in regions:
                        if region["start"] <= timestamp < region["end"]:
                            frame = inpaintRegion(frame, region["boxes"], model, device)
                    try:
                        encoder.stdin.write(frame.tobytes())
                    except (BrokenPipeError, OSError) as error:
                        raise RuntimeError(ffmpegError(encoder)) from error
                    frameIndex += 1
                    if frameIndex % 5 == 0 or (total > 0 and frameIndex >= total):
                        progress = min(0.99, frameIndex / total) if total > 0 else 0.0
                        message = f"正在处理第 {frameIndex}/{total} 帧…" if total > 0 else f"正在处理第 {frameIndex} 帧…"
                        emit({"type": "progress", "progress": progress, "message": message})
                if cancelled:
                    terminateProcess(encoder)
                    emit({"type": "result", "status": "cancelled"})
                    return 0
                try:
                    encoder.stdin.close()
                except OSError:
                    pass
                returnCode = encoder.wait()
                if returnCode != 0:
                    raise RuntimeError(ffmpegError(encoder))
                emit({"type": "progress", "progress": 1.0, "message": "视频处理完成"})
                emit({"type": "result", "status": "complete"})
                return 0
            except Exception:
                terminateProcess(encoder)
                raise
        finally:
            capture.release()
    except Exception as error:
        emit({"type": "result", "status": "error", "error": str(error)})
        return 1


if __name__ == "__main__":
    raise SystemExit(main())