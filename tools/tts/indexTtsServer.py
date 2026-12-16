"""IndexTTS-2.5 local HTTP service for SoloDrama.

GET  /health -> readiness and CUDA facts
POST /tts    -> synthesize speech from a reference audio
  JSON fields:
    text, spk_audio_prompt OR spk_audio_base64 + spk_audio_mime,
    lang, emo_vector (8 floats), duration_factor, temperature,
    return_audio (bool), output_path (optional)
  If return_audio is true, returns audio/wav bytes. Otherwise returns JSON metadata.
"""

from __future__ import annotations

import base64
import json
import os
import sys
import threading
import time
import traceback
import uuid
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

os.environ.setdefault("HF_ENDPOINT", "https://hf-mirror.com")
ROOT = Path(os.environ.get("SOLODRAMA_TTS_ROOT", "/opt/solodrama-tts"))
_CANDIDATE_CODE = ROOT / "indexTtsCode"
REPO = _CANDIDATE_CODE if _CANDIDATE_CODE.exists() else Path(os.environ.get("IDX_CODE", "/opt/solodrama-tts/indexTtsCode"))
WEIGHTS = Path(os.environ.get("IDX_WEIGHTS", str(ROOT / "models" / "indextts-2.5")))
TEMP_ROOT = Path(os.environ.get("SOLODRAMA_TTS_TMP", str(ROOT / "tmp")))
HOST = os.environ.get("IDX_HOST", "127.0.0.1")
PORT = int(os.environ.get("IDX_PORT", "9880"))
MAX_REF_BYTES = 50 * 1024 * 1024

sys.path.insert(0, str(REPO))
os.chdir(REPO)
if (ROOT / "wetext").exists():
    sys.path.insert(0, str(ROOT))

_TTS = None
_LOAD_ERROR = ""
_LOCK = threading.Lock()


def load_model() -> None:
    global _TTS, _LOAD_ERROR
    print(f"[server] loading IndexTTS 2.5 ... weights={WEIGHTS}", flush=True)
    started = time.time()
    try:
        from indextts.infer_v2_5 import IndexTTS2

        want_qwen_emo = os.environ.get("IDX_QWEN_EMO", "0") != "0"
        use_cuda_kernel = os.environ.get("IDX_CUDA_KERNEL", "0") != "0"
        _TTS = IndexTTS2(
            cfg_path=str(WEIGHTS / "config.yaml"),
            model_dir=str(WEIGHTS),
            use_bf16=True,
            use_qwen_emo=want_qwen_emo,
            use_cuda_kernel=use_cuda_kernel,
        )
        print(f"[server] model ready in {time.time() - started:.1f}s", flush=True)
    except Exception as exc:  # noqa: BLE001
        _TTS = None
        _LOAD_ERROR = f"{type(exc).__name__}: {exc}"
        print(f"[server] model load failed: {_LOAD_ERROR}", flush=True)
        traceback.print_exc()


def probe_wav(path: Path) -> tuple[float, int, int]:
    with wave.open(str(path), "rb") as handle:
        return handle.getnframes() / handle.getframerate(), handle.getframerate(), handle.getnchannels()


def normalize_lang(value: object) -> str:
    code = str(value or "ZH").upper().replace("_", "-")
    aliases = {"ZH-CN": "ZH", "ZH-TW": "ZH", "EN-US": "EN", "EN-GB": "EN", "ES-ES": "ES", "ES-LA": "ES", "JA-JP": "JA"}
    return aliases.get(code, code[:2] or "ZH")

class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def _json(self, code: int, payload: dict) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _audio(self, code: int, payload: bytes) -> None:
        self.send_response(code)
        self.send_header("Content-Type", "audio/wav")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self) -> None:  # noqa: N802
        if self.path.rstrip("/") in ("/health", "/"):
            self._json(200, {
                "ready": _TTS is not None,
                "weights": str(WEIGHTS),
                "repo": str(REPO),
                "load_error": _LOAD_ERROR,
                "cuda": _cuda_info(),
            })
            return
        self._json(404, {"ok": False, "error": "not found"})

    def do_POST(self) -> None:  # noqa: N802
        if self.path.rstrip("/") != "/tts":
            self._json(404, {"ok": False, "error": "not found"})
            return
        temporary: list[Path] = []
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > 70 * 1024 * 1024:
                self._json(400, {"ok": False, "error": "invalid content-length"})
                return
            req = json.loads(self.rfile.read(length).decode("utf-8"))
            if _TTS is None:
                self._json(503, {"ok": False, "error": f"model not ready: {_LOAD_ERROR}"})
                return
            text = str(req.get("text") or "").strip()
            if not text:
                self._json(400, {"ok": False, "error": "text is required"})
                return

            TEMP_ROOT.mkdir(parents=True, exist_ok=True)
            spk = ""
            encoded = req.get("spk_audio_base64")
            if isinstance(encoded, str) and encoded.strip():
                raw = encoded.strip()
                if raw.startswith("data:"):
                    raw = raw.split(",", 1)[-1]
                try:
                    audio_bytes = base64.b64decode(raw, validate=False)
                except Exception as exc:  # noqa: BLE001
                    self._json(400, {"ok": False, "error": f"invalid spk_audio_base64: {exc}"})
                    return
                if not audio_bytes or len(audio_bytes) > MAX_REF_BYTES:
                    self._json(400, {"ok": False, "error": "reference audio empty or exceeds 50MB"})
                    return
                reference = TEMP_ROOT / f"ref-{uuid.uuid4().hex}.wav"
                reference.write_bytes(audio_bytes)
                temporary.append(reference)
                spk = str(reference)
            else:
                spk = str(req.get("spk_audio_prompt") or "").strip()
                if not spk or not Path(spk).is_file():
                    self._json(400, {"ok": False, "error": f"reference audio not found: {spk or '(empty)'}"})
                    return

            return_audio = bool(req.get("return_audio", False))
            requested_output = str(req.get("output_path") or "").strip()
            if requested_output and not return_audio:
                output_path = Path(requested_output)
                if not output_path.is_absolute():
                    output_path = (ROOT / output_path).resolve()
            else:
                output_path = TEMP_ROOT / f"out-{uuid.uuid4().hex}.wav"
                temporary.append(output_path)
            output_path.parent.mkdir(parents=True, exist_ok=True)

            kwargs: dict = {
                "spk_audio_prompt": spk,
                "text": text,
                "lang": normalize_lang(req.get("lang")),
                "output_path": str(output_path),
            }
            emo_vector = req.get("emo_vector")
            if isinstance(emo_vector, list) and len(emo_vector) == 8:
                kwargs["emo_vector"] = [float(value) for value in emo_vector]
            if req.get("emo_text"):
                kwargs["emo_text"] = str(req["emo_text"])
                kwargs["use_emo_text"] = bool(req.get("use_emo_text", False))
            if req.get("duration_factor") is not None:
                kwargs["duration_factor"] = max(0.5, min(2.0, float(req["duration_factor"])))
            if req.get("temperature") is not None:
                kwargs["temperature"] = float(req["temperature"])
            if req.get("interval_silence") is not None:
                kwargs["interval_silence"] = int(req["interval_silence"])
            if req.get("ref_seconds") is not None:
                os.environ["IDX_REF_SECONDS"] = str(float(req["ref_seconds"]))
            if req.get("chunk_chars") is not None:
                os.environ["IDX_CHUNK_CHARS"] = str(int(req["chunk_chars"]))

            started = time.time()
            try:
                with _LOCK:
                    _TTS.infer(**kwargs)
            except Exception as exc:  # noqa: BLE001
                self._json(500, {"ok": False, "error": f"{type(exc).__name__}: {exc}"})
                return
            if not output_path.exists():
                self._json(500, {"ok": False, "error": "inference returned but no file produced"})
                return
            duration, sample_rate, channels = probe_wav(output_path)
            if return_audio or not requested_output:
                payload = output_path.read_bytes()
                self._audio(200, payload)
                return
            self._json(200, {
                "ok": True,
                "path": str(output_path),
                "duration": round(duration, 4),
                "sample_rate": sample_rate,
                "channels": channels,
                "elapsed": round(time.time() - started, 2),
            })
        except Exception as exc:  # noqa: BLE001
            try:
                self._json(500, {"ok": False, "error": f"{type(exc).__name__}: {exc}"})
            except Exception:
                pass
        finally:
            for path in temporary:
                try:
                    path.unlink(missing_ok=True)
                except Exception:
                    pass

    def log_message(self, fmt: str, *args: object) -> None:
        print(f"[server] {fmt % args}", flush=True)


def _cuda_info() -> dict:
    try:
        import torch

        if not torch.cuda.is_available():
            return {"available": False}
        return {
            "available": True,
            "device": torch.cuda.get_device_name(0),
            "vram_gb": round(torch.cuda.get_device_properties(0).total_memory / 1e9, 2),
        }
    except Exception:
        return {"available": False}


def main() -> int:
    load_model()
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f"[server] listening on http://{HOST}:{PORT} (GET /health, POST /tts)", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("[server] stopped", flush=True)
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
