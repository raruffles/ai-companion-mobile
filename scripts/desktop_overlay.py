#!/usr/bin/env python3
"""AINE Native Desktop Overlay Pet Launcher (Linux & Windows).

Opens AINE (/overlay?transparent=1) as a compact, always-on-top, draggable pet
on top of your desktop, IDE, browser, or games.

Backends tried automatically in priority order:
  1. pywebview (frameless, transparent, always-on-top) -> pip install pywebview
  2. PySide6 / PyQt6 QtWebEngine (frameless, translucent, always-on-top)
  3. Chrome / Edge / Brave / Chromium native --app compact window fallback

Usage:
  python3 scripts/desktop_overlay.py
  python3 scripts/desktop_overlay.py --pair AINE-XXXXXX
  python3 scripts/desktop_overlay.py --url http://127.0.0.1:3000/overlay --width 290 --height 400
"""

from __future__ import annotations

import argparse
import os
import re
import shutil
import subprocess
import sys
import urllib.parse

DEFAULT_OVERLAY_URL = os.environ.get(
    "AINE_OVERLAY_URL",
    "https://ai-companion-mobile.vercel.app/overlay",
)


def build_safe_url(base_url: str, transparent: bool, pair_code: str | None) -> str:
    parsed = urllib.parse.urlparse(base_url.strip())
    is_local = parsed.scheme == "http" and parsed.hostname in ("127.0.0.1", "localhost")
    is_https = parsed.scheme == "https" and bool(parsed.hostname)
    if not (is_https or is_local):
        raise ValueError(
            "URL invalida: use apenas https:// ou http://127.0.0.1 / http://localhost."
        )

    query = dict(urllib.parse.parse_qsl(parsed.query, keep_blank_values=False))
    if transparent:
        query["transparent"] = "1"
    if pair_code:
        clean = pair_code.strip().upper()
        if re.fullmatch(r"[A-Z0-9-]{6,32}", clean):
            query["pair"] = clean

    return urllib.parse.urlunparse(
        (
            parsed.scheme,
            parsed.netloc,
            parsed.path or "/overlay",
            parsed.params,
            urllib.parse.urlencode(query),
            "",
        )
    )


def launch_pywebview(url: str, width: int, height: int) -> bool:
    try:
        import webview  # type: ignore[import-not-found]
    except ImportError:
        return False

    print(f"[AINE Overlay] Iniciando janela transparente via pywebview: {url}")
    webview.create_window(
        "AINE Pet",
        url=url,
        width=width,
        height=height,
        frameless=True,
        easy_drag=True,
        on_top=True,
        transparent=True,
        resizable=True,
        background_color="#000000",
    )
    webview.start(debug=False)
    return True


def launch_qt(url: str, width: int, height: int) -> bool:
    qt_core = None
    qt_widgets = None
    qt_web = None

    for pkg in ("PySide6", "PyQt6"):
        try:
            qt_core = __import__(f"{pkg}.QtCore", fromlist=["Qt", "QUrl"])
            qt_widgets = __import__(f"{pkg}.QtWidgets", fromlist=["QApplication"])
            qt_web = __import__(f"{pkg}.QtWebEngineWidgets", fromlist=["QWebEngineView"])
            break
        except ImportError:
            continue

    if not (qt_core and qt_widgets and qt_web):
        return False

    print(f"[AINE Overlay] Iniciando janela transparente via QtWebEngine: {url}")
    app = qt_widgets.QApplication(sys.argv)
    view = qt_web.QWebEngineView()
    qt_ns = qt_core.Qt
    flags = (
        qt_ns.WindowType.FramelessWindowHint
        | qt_ns.WindowType.WindowStaysOnTopHint
        | qt_ns.WindowType.Tool
    )
    view.setWindowFlags(flags)
    view.setAttribute(qt_ns.WidgetAttribute.WA_TranslucentBackground, True)
    view.page().setBackgroundColor(qt_ns.GlobalColor.transparent)
    view.resize(width, height)
    view.setUrl(qt_core.QUrl(url))
    view.show()
    app.exec()
    return True


def launch_browser_app_fallback(url: str, width: int, height: int) -> bool:
    candidates = [
        "google-chrome",
        "google-chrome-stable",
        "chromium",
        "chromium-browser",
        "brave-browser",
        "microsoft-edge",
        "msedge",
        "chrome",
    ]
    browser_bin = None
    for name in candidates:
        found = shutil.which(name)
        if found:
            browser_bin = found
            break

    if not browser_bin:
        return False

    print(
        "[AINE Overlay] pywebview/Qt nao encontrado — abrindo janela compacta do navegador.\n"
        "Dica: para fundo 100% transparente sem bordas, instale: pip install pywebview"
    )
    subprocess.Popen(
        [
            browser_bin,
            f"--app={url}",
            f"--window-size={width},{height}",
            "--new-window",
        ],
        shell=False,
    )
    return True


def main() -> int:
    parser = argparse.ArgumentParser(description="AINE Desktop Overlay Pet Launcher")
    parser.add_argument("--url", default=DEFAULT_OVERLAY_URL, help="Overlay URL")
    parser.add_argument("--pair", default=None, help="Sync room code (e.g. AINE-XXXXXX)")
    parser.add_argument("--width", type=int, default=285, help="Window width in px")
    parser.add_argument("--height", type=int, default=395, help="Window height in px")
    parser.add_argument(
        "--opaque",
        action="store_true",
        help="Disable transparent backdrop (solid dark window)",
    )
    args = parser.parse_args()

    width = max(180, min(900, args.width))
    height = max(240, min(1200, args.height))

    try:
        transparent_url = build_safe_url(args.url, not args.opaque, args.pair)
        opaque_url = build_safe_url(args.url, False, args.pair)
    except ValueError as exc:
        print(f"Erro: {exc}", file=sys.stderr)
        return 2

    if launch_pywebview(transparent_url, width, height):
        return 0
    if launch_qt(transparent_url, width, height):
        return 0
    if launch_browser_app_fallback(opaque_url, width, height):
        return 0

    print(
        "Nenhum runtime grafico encontrado. Instale 'pip install pywebview' ou abra:\n"
        f"  {opaque_url}",
        file=sys.stderr,
    )
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
