#!/usr/bin/env python3
"""
AINE Local PC Control Bridge (Optional, 100% Free, Zero Dependencies)
Runs strictly on 127.0.0.1:8765 with token auth and a strict allowlist of safe actions:
  - ping
  - volume_up / volume_down / mute
  - media_play_pause / media_next
  - open_url (https:// only)
  - notify (desktop notification)

Usage:
  python3 scripts/pc_bridge.py
  # Optional custom token:
  AINE_BRIDGE_TOKEN="meu-token-seguro" python3 scripts/pc_bridge.py
"""

from __future__ import annotations

import hmac
import json
import os
import platform
import secrets
import shutil
import subprocess
import webbrowser
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse

HOST = "127.0.0.1"
PORT = int(os.environ.get("AINE_BRIDGE_PORT", "8765"))
TOKEN = os.environ.get("AINE_BRIDGE_TOKEN") or secrets.token_urlsafe(18)

ALLOWED_ORIGINS = {
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "https://ai-companion-mobile.vercel.app",
}


def run_safe(cmd: list[str]) -> bool:
    if not shutil.which(cmd[0]):
        return False
    try:
        subprocess.run(cmd, check=False, shell=False, timeout=5)
        return True
    except Exception:
        return False


def execute_action(action: str, payload: dict) -> tuple[bool, str]:
    sys_name = platform.system().lower()

    if action == "ping":
        return True, f"AINE PC Bridge online ({platform.system()})"

    if action == "volume_up":
        if sys_name == "linux":
            ok = run_safe(["pactl", "set-sink-volume", "@DEFAULT_SINK@", "+8%"]) or run_safe(
                ["amixer", "-q", "sset", "Master", "8%+"]
            )
            return ok, "Volume +8%" if ok else "Instale pactl ou amixer"
        if sys_name == "darwin":
            ok = run_safe(["osascript", "-e", "set volume output volume ((output volume of (get volume settings)) + 8)"])
            return ok, "Volume +8%"
        if sys_name == "windows":
            ok = run_safe(["powershell", "-NoProfile", "-Command", "(New-Object -ComObject WScript.Shell).SendKeys([char]175)"])
            return ok, "Volume +"
        return False, "OS não suportado"

    if action == "volume_down":
        if sys_name == "linux":
            ok = run_safe(["pactl", "set-sink-volume", "@DEFAULT_SINK@", "-8%"]) or run_safe(
                ["amixer", "-q", "sset", "Master", "8%-"]
            )
            return ok, "Volume -8%" if ok else "Instale pactl ou amixer"
        if sys_name == "darwin":
            ok = run_safe(["osascript", "-e", "set volume output volume ((output volume of (get volume settings)) - 8)"])
            return ok, "Volume -8%"
        if sys_name == "windows":
            ok = run_safe(["powershell", "-NoProfile", "-Command", "(New-Object -ComObject WScript.Shell).SendKeys([char]174)"])
            return ok, "Volume -"
        return False, "OS não suportado"

    if action == "mute":
        if sys_name == "linux":
            ok = run_safe(["pactl", "set-sink-mute", "@DEFAULT_SINK@", "toggle"]) or run_safe(
                ["amixer", "-q", "sset", "Master", "toggle"]
            )
            return ok, "Mute alternado" if ok else "Instale pactl ou amixer"
        if sys_name == "darwin":
            ok = run_safe(["osascript", "-e", "set volume output muted (not (output muted of (get volume settings)))"])
            return ok, "Mute alternado"
        if sys_name == "windows":
            ok = run_safe(["powershell", "-NoProfile", "-Command", "(New-Object -ComObject WScript.Shell).SendKeys([char]173)"])
            return ok, "Mute alternado"
        return False, "OS não suportado"

    if action == "media_play_pause":
        if sys_name == "linux":
            ok = run_safe(["playerctl", "play-pause"])
            return ok, "Play/Pause mídia" if ok else "Instale playerctl"
        if sys_name == "windows":
            ok = run_safe(["powershell", "-NoProfile", "-Command", "(New-Object -ComObject WScript.Shell).SendKeys([char]179)"])
            return ok, "Play/Pause mídia"
        return False, "Mídia não suportada neste OS"

    if action == "media_next":
        if sys_name == "linux":
            ok = run_safe(["playerctl", "next"])
            return ok, "Próxima faixa" if ok else "Instale playerctl"
        if sys_name == "windows":
            ok = run_safe(["powershell", "-NoProfile", "-Command", "(New-Object -ComObject WScript.Shell).SendKeys([char]176)"])
            return ok, "Próxima faixa"
        return False, "Mídia não suportada neste OS"

    if action == "open_url":
        raw_url = str(payload.get("url") or "").strip()
        parsed = urlparse(raw_url)
        if parsed.scheme != "https" or not parsed.netloc:
            return False, "Apenas links https:// são permitidos"
        webbrowser.open(raw_url)
        return True, f"Aberto no navegador: {parsed.netloc}"

    if action == "notify":
        title = str(payload.get("title") or "AINE Assistente")[:80]
        message = str(payload.get("message") or "")[:240]
        if sys_name == "linux":
            ok = run_safe(["notify-send", title, message])
            return ok, "Notificação enviada" if ok else "Instale libnotify (notify-send)"
        return True, f"{title}: {message}"

    return False, f"Ação não permitida: {action}"


class AineBridgeHandler(BaseHTTPRequestHandler):
    def _send_cors(self) -> None:
        origin = self.headers.get("Origin", "")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Bridge-Token")

    def _json_response(self, status: int, data: dict) -> None:
        body = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self._send_cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self._send_cors()
        self.end_headers()

    def do_POST(self) -> None:
        if self.path != "/action":
            self._json_response(404, {"ok": False, "detail": "Not found"})
            return

        provided = self.headers.get("X-Bridge-Token", "")
        if not hmac.compare_digest(provided, TOKEN):
            self._json_response(401, {"ok": False, "detail": "Token inválido"})
            return

        length = min(8192, int(self.headers.get("Content-Length", "0") or 0))
        try:
            raw = self.rfile.read(length) if length > 0 else b"{}"
            data = json.loads(raw.decode("utf-8"))
        except Exception:
            self._json_response(400, {"ok": False, "detail": "JSON inválido"})
            return

        action = str(data.get("action") or "").strip()
        payload = data.get("payload") if isinstance(data.get("payload"), dict) else {}
        ok, detail = execute_action(action, payload)
        self._json_response(200 if ok else 400, {"ok": ok, "detail": detail})

    def log_message(self, fmt: str, *args: object) -> None:
        return


def main() -> None:
    server = HTTPServer((HOST, PORT), AineBridgeHandler)
    print(f"AINE PC Bridge rodando em http://{HOST}:{PORT}")
    print(f"Token (cole na aba Integracoes & PC): {TOKEN}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
