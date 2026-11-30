#!/usr/bin/env python3
"""
Local PC Neural TTS Server using the already-installed k2-fsa/OmniVoice model.
Exposes an OpenAI-compatible endpoint at http://127.0.0.1:8880/v1/audio/speech
with curated natural feminine PT-BR voices for KORA.

Usage:
  python3 scripts/omnivoice_server.py
"""

import io
import json
import os
import threading
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np
from omnivoice import OmniVoice

HOST = os.environ.get("OMNIVOICE_HOST", "127.0.0.1")
PORT = int(os.environ.get("OMNIVOICE_PORT", "8880"))
MODEL_ID = os.environ.get("OMNIVOICE_MODEL", "k2-fsa/OmniVoice")
MAX_BODY_BYTES = 32 * 1024
MAX_TEXT_CHARS = 1200

VOICE_INSTRUCT_PRESETS = {
    "pt-BR-ThalitaMultilingualNeural": "young female, sweet, warm, natural Brazilian Portuguese voice, clear articulation",
    "pt-BR-FranciscaNeural": "gentle female, calm, warm, soothing Brazilian Portuguese voice",
    "en-US-AvaMultilingualNeural": "expressive young female, energetic, friendly assistant voice, natural",
    "en-US-EmmaMultilingualNeural": "bright cheerful young female voice, crisp and lively",
    "fr-FR-VivienneMultilingualNeural": "elegant soft female voice, smooth and composed",
    "pt-BR-AntonioNeural": "clear calm young male voice, natural Brazilian Portuguese",
}

INFERENCE_LOCK = threading.Lock()

print(f"[KORA OmniVoice] Loading local model {MODEL_ID}...")
MODEL = OmniVoice.from_pretrained(MODEL_ID)
SAMPLE_RATE = int(getattr(MODEL, "sample_rate", 24000))
print(f"[KORA OmniVoice] Ready on http://{HOST}:{PORT}/v1/audio/speech (SR={SAMPLE_RATE})")


def pcm_to_wav_bytes(audio, sample_rate: int) -> bytes:
    if hasattr(audio, "detach"):
        audio = audio.detach().cpu().numpy()
    arr = np.asarray(audio, dtype=np.float32).squeeze()
    arr = np.clip(arr, -1.0, 1.0)
    int16 = (arr * 32767.0).astype(np.int16)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(int16.tobytes())
    return buf.getvalue()


ALLOWED_ORIGINS = {
    "http://localhost:3000",
    "http://127.0.0.1:3000",
}


class Handler(BaseHTTPRequestHandler):
    def _cors(self):
        origin = self.headers.get("Origin", "")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS, GET")

    def _send_json(self, status: int, payload: dict):
        data = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self._cors()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        self._send_json(200, {"ok": True, "engine": "omnivoice", "model": MODEL_ID})

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self._send_json(400, {"error": "Invalid Content-Length"})
            return

        if length <= 0 or length > MAX_BODY_BYTES:
            self._send_json(413, {"error": "Request body size out of bounds"})
            return

        try:
            raw = self.rfile.read(length)
            body = json.loads(raw.decode("utf-8") or "{}")
            if not isinstance(body, dict):
                raise ValueError("JSON object expected")
        except (ValueError, UnicodeDecodeError):
            self._send_json(400, {"error": "Invalid JSON body"})
            return

        text = str(body.get("input", "")).strip()[:MAX_TEXT_CHARS]
        if not text:
            self._send_json(400, {"error": "Empty input text"})
            return

        voice = str(body.get("voice", "pt-BR-ThalitaMultilingualNeural"))
        language = str(body.get("language", "pt"))[:8]
        try:
            speed = float(body.get("speed", 1.0))
        except (TypeError, ValueError):
            speed = 1.0

        instruct = VOICE_INSTRUCT_PRESETS.get(
            voice,
            "young female, natural, warm, pleasant Brazilian Portuguese voice",
        )

        try:
            with INFERENCE_LOCK:
                wav_arrays = MODEL.generate(
                    text=text,
                    language=language,
                    instruct=instruct,
                    speed=max(0.75, min(1.3, speed)),
                )
            wav_bytes = pcm_to_wav_bytes(wav_arrays[0], SAMPLE_RATE)
        except Exception as exc:
            self._send_json(500, {"error": f"Synthesis error: {type(exc).__name__}"})
            return

        self.send_response(200)
        self._cors()
        self.send_header("Content-Type", "audio/wav")
        self.send_header("Content-Length", str(len(wav_bytes)))
        self.end_headers()
        self.wfile.write(wav_bytes)


if __name__ == "__main__":
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    server.serve_forever()
