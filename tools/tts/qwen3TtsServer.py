"""Qwen3-TTS 音色设计服务（独立进程，零第三方依赖）。

## 为什么必须是独立进程

这台机器上 ComfyUI 主环境是 transformers 5.16.1，而 Qwen3-TTS 的推理代码是
transformers 4.57.3 时代写的。两者**不能共存于一个进程**：

    4.57.3 要求 huggingface-hub<1.0
    diffusers 0.41（ComfyUI 核心依赖）要求 huggingface-hub>=1.32

硬冲突，且 diffusers 是 comfy/sd.py 的核心依赖，降不得。

所以 TTS 跑在单独的解释器里，用 `sys.path` 前置一个隔离目录（里面只放
transformers 4.57.3 / tokenizers / huggingface_hub 三个包），主环境一个字节都不动。
两边只通过 HTTP 说话。

## 为什么用 http.server 而不是 FastAPI

这个服务只在一台机器上跑、只有本项目调用、请求体很小、并发几乎为 0。
为它往 ComfyUI 的 venv 里再装一套 web 框架，等于给自己埋一个依赖冲突点。
标准库够用。

## 启动

    python tools/qwen3tts_server.py --port 9890
    # 等价环境变量：
    #   QWEN_TTS_MODEL  模型目录
    #   QWEN_TTS_ISOLATED  隔离版 transformers 目录

健康检查：GET /health
生成：    POST /design  {"text": "...", "instruct": "...", "language": "Chinese", "seed": 0}
          → 返回 audio/wav 二进制
"""

from __future__ import annotations

import argparse
import gc
import json
import os
import struct
import sys
import threading
import time
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

# SoloDrama Linux 部署默认目录（可用环境变量覆盖）
DEFAULT_ROOT = os.environ.get("SOLODRAMA_TTS_ROOT", "/opt/solodrama-tts")
DEFAULT_ISOLATED = os.environ.get("QWEN_TTS_ISOLATED", f"{DEFAULT_ROOT}/isolated/tts457")
DEFAULT_MODEL = os.environ.get("QWEN_TTS_MODEL", f"{DEFAULT_ROOT}/models/qwen-tts/Qwen3-TTS-12Hz-1.7B-VoiceDesign")
DEFAULT_CODE = os.environ.get("QWEN_TTS_CODE", f"{DEFAULT_ROOT}/qwenTtsCode")


class TTSEngine:
    """模型单例。GPU 上同时只能跑一个推理，用锁串行化。"""

    def __init__(self, model_dir: str, code_dir: str, isolated_dir: str, device: str = "cuda") -> None:
        self.model_dir = model_dir
        self.code_dir = code_dir
        self.isolated_dir = isolated_dir
        self.device = device
        self._lock = threading.Lock()
        self._model: Any = None
        self._torch: Any = None
        self._sample_rate = 24000
        self.load_seconds: float | None = None
        # ★ 必须在这里就插好隔离路径：health() 会 import transformers 报告版本，
        #   一旦先导入了主环境的 5.x，后面再插 sys.path 也改不回来（sys.modules 已缓存）。
        self._prepare_paths()

    # ------------------------------------------------------------------ 加载

    def _prepare_paths(self) -> None:
        if Path(self.isolated_dir).exists():
            sys.path.insert(0, self.isolated_dir)
        if self.code_dir and self.code_dir not in sys.path:
            sys.path.insert(0, self.code_dir)

    def load(self) -> None:
        if self._model is not None:
            return
        self._prepare_paths()

        import torch  # noqa: PLC0415 - 必须等 sys.path 就位后再导入

        self._torch = torch
        try:
            from _qwen_tts_haigc import Qwen3TTSModel  # noqa: PLC0415
        except ImportError as exc:  # pragma: no cover
            raise RuntimeError(
                f"导入 Qwen3-TTS 推理包失败: {exc}\n"
                f"  代码目录: {self.code_dir}\n"
                f"  隔离目录: {self.isolated_dir}\n"
                f"  修复: 确认 --code 指向含 _qwen_tts_haigc 的目录，"
                f"且 --isolated 下已装 transformers==4.57.3"
            ) from exc

        started = time.time()
        # ★ 不能直接 device_map=“cuda”：实测 transformers 4.57.3 的 meta-device 装载
        #   路径（_load_state_dict_into_meta_model -> torch storage[...]）在当前
        #   torch 上会 access violation（段错误，进程直接退出）。
        #   改为先完整载入 CPU，再整体 .to(cuda) —— 权重小（4.3GB）内存够用且稳定。
        self._model = Qwen3TTSModel.from_pretrained(
            self.model_dir,
            device_map=None,
            dtype=torch.float16,
            low_cpu_mem_usage=False,
            local_files_only=True,
            force_download=False,
            # 不用 flash_attention_2：新 transformers 只认 _supports_flash_attn（默认 False），
            # 且本机没装 flash-attn。sdpa 是同一数量级的安全选项。
            attn_implementation="sdpa",
        )
        dev = torch.device("cuda" if self.device == "cuda" else self.device)
        self._model.model.to(dev)
        self._model.device = dev
        # ★ 语音 tokenizer 也要搬上 GPU：它默认留在 CPU，decode 一段 3 秒音频要
        #   32 秒（实测），搬过去后不到 1 秒。
        try:
            tok = getattr(self._model.model, "speech_tokenizer", None)
            if tok is not None and getattr(tok, "model", None) is not None:
                tok.model.to(dev)
                tok.device = dev
        except Exception:  # noqa: BLE001 - 搬不动就退回 CPU 解码，只是慢
            pass
        self.load_seconds = round(time.time() - started, 1)

    # ------------------------------------------------------------------ 推理

    def design(self, text: str, instruct: str, language: str | None, seed: int | None) -> bytes:
        self.load()
        assert self._model is not None
        with self._lock:
            if seed:
                self._torch.manual_seed(int(seed))
            outputs, sr = self._model.generate_voice_design(
                text=text,
                instruct=instruct,
                language=language,
                max_new_tokens=4096,
                top_p=None,
                top_k=None,
                temperature=None,
                repetition_penalty=None,
            )
            self._sample_rate = int(sr)
            return _to_wav_bytes(outputs, self._sample_rate, self._torch)

    def unload(self) -> dict[str, Any]:
        """释放模型并清 CUDA 缓存，把显存让给 IndexTTS。

        为什么必须显式做：8GB 卡上 Qwen3-TTS（4.18GB）与 IndexTTS（3.8GB）
        共存会直接 CUDA error。设计完音色立刻卸载，量产阶段才能跑得动。
        本服务不退出，下次请求会重新加载（约 7s，可接受）。
        """
        with self._lock:
            had_model = self._model is not None
            self._model = None
            if self._torch is not None:
                self._torch.cuda.empty_cache()
            gc.collect()
            free = None
            if self._torch is not None and self._torch.cuda.is_available():
                free = round(self._torch.cuda.mem_get_info()[0] / 1e9, 2)
        return {"unloaded": had_model, "vram_free_gb": free}

    def health(self) -> dict[str, Any]:
        info: dict[str, Any] = {
            "ready": self._model is not None,
            "model_dir": self.model_dir,
            "model_exists": Path(self.model_dir).exists(),
            "isolated_dir": self.isolated_dir,
            "isolated_exists": Path(self.isolated_dir).exists(),
            "code_dir": self.code_dir,
            "device": self.device,
            "load_seconds": self.load_seconds,
        }
        try:
            import transformers  # noqa: PLC0415

            info["transformers"] = transformers.__version__
        except Exception:  # noqa: BLE001
            info["transformers"] = "unavailable"
        return info


def _to_wav_bytes(outputs: list[Any], sample_rate: int, torch_mod: Any) -> bytes:
    """多段 np 数组拼成 16-bit PCM WAV。不依赖 soundfile，减少依赖面。"""
    import io  # noqa: PLC0415

    import numpy as np  # noqa: PLC0415

    chunks = [np.asarray(seg, dtype=np.float32).reshape(-1) for seg in outputs]
    audio = np.concatenate(chunks) if chunks else np.zeros(1, dtype=np.float32)
    audio = np.clip(audio, -1.0, 1.0)
    pcm = (audio * 32767.0).astype("<i2")

    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm.tobytes())
    return buf.getvalue()


# --------------------------------------------------------------------- HTTP


class Handler(BaseHTTPRequestHandler):
    engine: TTSEngine

    def log_message(self, fmt: str, *args: Any) -> None:  # noqa: A003
        sys.stderr.write(f"[{time.strftime('%H:%M:%S')}] {fmt % args}\n")

    def _send(self, code: int, body: bytes, content_type: str) -> None:
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:  # noqa: N802
        if self.path.split("?")[0] in ("/health", "/"):
            payload = json.dumps(self.engine.health(), ensure_ascii=False).encode("utf-8")
            self._send(200, payload, "application/json; charset=utf-8")
            return
        self._send(404, b'{"error":"not found"}', "application/json")

    def do_POST(self) -> None:  # noqa: N802
        path = self.path.split("?")[0]
        if path == "/unload":
            try:
                payload = json.dumps(self.engine.unload(), ensure_ascii=False).encode("utf-8")
                self._send(200, payload, "application/json; charset=utf-8")
            except Exception as exc:  # noqa: BLE001
                detail = json.dumps({"error": f"{type(exc).__name__}: {exc}"}, ensure_ascii=False)
                self._send(500, detail.encode("utf-8"), "application/json; charset=utf-8")
            return

        if path != "/design":
            self._send(404, b'{"error":"not found"}', "application/json")
            return
        try:
            length = int(self.headers.get("Content-Length") or 0)
            if length <= 0 or length > 1_000_000:
                self._send(400, b'{"error":"bad content-length"}', "application/json")
                return
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            text = str(payload.get("text") or "").strip()
            instruct = str(payload.get("instruct") or "").strip()
            if not text:
                self._send(400, b'{"error":"text is required"}', "application/json")
                return
            if not instruct:
                self._send(
                    400,
                    json.dumps(
                        {"error": "instruct is required", "detail": "voice design 必须给音色描述"},
                        ensure_ascii=False,
                    ).encode("utf-8"),
                    "application/json; charset=utf-8",
                )
                return
            wav = self.engine.design(
                text=text,
                instruct=instruct,
                language=payload.get("language"),
                seed=payload.get("seed"),
            )
            self._send(200, wav, "audio/wav")
        except Exception as exc:  # noqa: BLE001 - 服务不能因为单次失败退出
            detail = f'{{"error":"{type(exc).__name__}","message":{json.dumps(str(exc), ensure_ascii=False)}}}'
            self._send(500, detail.encode("utf-8"), "application/json; charset=utf-8")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Qwen3-TTS 音色设计 HTTP 服务")
    parser.add_argument("--host", default=os.environ.get("QWEN_TTS_HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("QWEN_TTS_PORT", "9890")))
    parser.add_argument("--model", default=DEFAULT_MODEL)
    parser.add_argument("--code", default=DEFAULT_CODE)
    parser.add_argument("--isolated", default=DEFAULT_ISOLATED)
    parser.add_argument("--device", default="cuda")
    parser.add_argument("--preload", action="store_true", help="启动即加载模型（默认懒加载）")
    args = parser.parse_args(argv)

    engine = TTSEngine(args.model, args.code, args.isolated, args.device)
    Handler.engine = engine

    if args.preload:
        print("预加载模型…", flush=True)
        engine.load()
        print(f"模型就绪，耗时 {engine.load_seconds}s", flush=True)
    else:
        print("懒加载模式：首个请求时加载模型（约 7s）", flush=True)

    server = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"Qwen3-TTS VoiceDesign 服务已启动 http://{args.host}:{args.port}", flush=True)
    print(f"  模型: {args.model}", flush=True)
    print(f"  隔离 transformers: {args.isolated}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n收到中断，退出", flush=True)
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
