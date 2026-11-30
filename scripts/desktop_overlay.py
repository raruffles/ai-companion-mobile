#!/usr/bin/env python3
"""AINE Native Transparent Always-On-Top Desktop Overlay Launcher (Linux & Windows).

Opens AINE (/overlay?transparent=1) floating cleanly with 100% transparent backdrop
over all windows, IDE, browser, or games — draggable and always-on-top.

Backends tried automatically in priority order:
  1. Native GTK3 + WebKit2 4.1/4.0 (Linux — zero pip install, 100% RGBA transparent!)
  2. pywebview (Windows/macOS/Linux — frameless, transparent, always-on-top)
  3. PySide6 / PyQt6 QtWebEngine (frameless, translucent, always-on-top)
  4. Chrome / Edge / Brave / Chromium native --app compact window fallback

Usage:
  python3 scripts/desktop_overlay.py
  python3 scripts/desktop_overlay.py --pair AINE-XXXXXX
  python3 scripts/desktop_overlay.py --url http://127.0.0.1:3000/overlay --width 300 --height 420
  npm run overlay
"""

from __future__ import annotations

import argparse
import os
import re
import shutil
import subprocess
import sys
import urllib.parse
import webbrowser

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


def launch_gtk_webkit(
    url: str,
    width: int,
    height: int,
    opaque: bool = False,
    pos_x: int | None = None,
    pos_y: int | None = None,
    all_workspaces: bool = True,
) -> bool:
    """Native Linux RGBA transparent always-on-top overlay using system GTK3 + WebKit2."""
    if not sys.platform.startswith("linux"):
        return False

    try:
        import gi  # type: ignore[import-not-found]

        gi.require_version("Gtk", "3.0")
        gi.require_version("Gdk", "3.0")
        try:
            gi.require_version("WebKit2", "4.1")
        except ValueError:
            gi.require_version("WebKit2", "4.0")

        from gi.repository import Gdk, Gtk, WebKit2  # type: ignore[import-not-found]
    except Exception:
        return False

    print(f"[AINE Overlay] Iniciando sobreposicao 100% transparente (GTK3 + WebKit2): {url}")
    print("[AINE Overlay] Arraste pela barra superior ou Alt+Arrastar | Esc ou Ctrl+Q fecha.")

    win = Gtk.Window(type=Gtk.WindowType.TOPLEVEL)
    win.set_title("AINE Overlay")
    win.set_default_size(width, height)
    win.set_decorated(False)
    win.set_keep_above(True)
    win.set_app_paintable(True)
    if all_workspaces:
        win.stick()

    screen = win.get_screen()
    visual = screen.get_rgba_visual()
    if visual is not None and not opaque:
        win.set_visual(visual)

    # Smart default position: bottom-right corner of primary monitor
    try:
        display = Gdk.Display.get_default()
        monitor = display.get_primary_monitor() or display.get_monitor(0) if display else None
        if monitor is not None:
            geo = monitor.get_geometry()
            target_x = pos_x if pos_x is not None else max(0, geo.x + geo.width - width - 24)
            target_y = pos_y if pos_y is not None else max(0, geo.y + geo.height - height - 56)
            win.move(target_x, target_y)
    except Exception:
        pass

    # Paint completely clear alpha channel behind the WebView
    def on_draw(_widget: object, cr: object) -> bool:
        if not opaque:
            cr.set_source_rgba(0.0, 0.0, 0.0, 0.0)  # type: ignore[attr-defined]
            cr.set_operator(1)  # CAIRO_OPERATOR_SOURCE  # type: ignore[attr-defined]
            cr.paint()  # type: ignore[attr-defined]
        return False

    win.connect("draw", on_draw)

    settings = WebKit2.Settings()
    settings.set_enable_webgl(True)
    settings.set_enable_accelerated_2d_canvas(True)
    settings.set_enable_media_stream(True)
    settings.set_media_playback_requires_user_gesture(False)
    try:
        settings.set_hardware_acceleration_policy(WebKit2.HardwareAccelerationPolicy.ALWAYS)
    except Exception:
        pass

    webview = WebKit2.WebView.new_with_settings(settings)
    if not opaque:
        rgba = Gdk.RGBA()
        rgba.red = 0.0
        rgba.green = 0.0
        rgba.blue = 0.0
        rgba.alpha = 0.0
        webview.set_background_color(rgba)

    expected = urllib.parse.urlparse(url)
    expected_origin = (expected.scheme.lower(), expected.netloc.lower())

    def is_trusted_origin(uri: str | None) -> bool:
        if not uri:
            return False
        parsed_uri = urllib.parse.urlparse(uri)
        return (parsed_uri.scheme.lower(), parsed_uri.netloc.lower()) == expected_origin

    def quit_app(*_args: object) -> None:
        if Gtk.main_level() > 0:
            Gtk.main_quit()

    # Lock WebView navigation to the trusted overlay origin; open external https links in system browser
    def on_decide_policy(
        _view: object, decision: object, decision_type: object
    ) -> bool:
        nav_types = (
            WebKit2.PolicyDecisionType.NAVIGATION_ACTION,
            WebKit2.PolicyDecisionType.NEW_WINDOW_ACTION,
        )
        if decision_type not in nav_types:
            return False
        try:
            action = decision.get_navigation_action()  # type: ignore[attr-defined]
            req = action.get_request()
            target_uri = req.get_uri() if req else ""
        except Exception:
            return False
        if not target_uri or is_trusted_origin(target_uri):
            return False
        decision.ignore()  # type: ignore[attr-defined]
        parsed_target = urllib.parse.urlparse(target_uri)
        if parsed_target.scheme == "https" and parsed_target.hostname:
            webbrowser.open(target_uri)
        return True

    # Auto-grant AUDIO-ONLY microphone permission strictly for the trusted overlay origin (never camera!)
    def on_permission(view: object, request: object) -> bool:
        if isinstance(request, WebKit2.UserMediaPermissionRequest):
            current_uri = view.get_uri() if hasattr(view, "get_uri") else ""  # type: ignore[attr-defined]
            is_audio = bool(request.is_for_audio_device()) if hasattr(request, "is_for_audio_device") else True
            is_video = bool(request.is_for_video_device()) if hasattr(request, "is_for_video_device") else False
            if is_trusted_origin(current_uri) and is_audio and not is_video:
                request.allow()
            else:
                request.deny()
            return True
        return False

    webview.connect("decide-policy", on_decide_policy)
    webview.connect("permission-request", on_permission)
    webview.connect("close", lambda _v: win.destroy())

    # Allow dragging the frameless window from top 46px drag zone or Alt+LeftClick anywhere
    def on_button_press(_widget: object, event: object) -> bool:
        btn = getattr(event, "button", 0)
        state = getattr(event, "state", 0)
        y_pos = getattr(event, "y", 999)
        x_pos = getattr(event, "x", 0)
        alt_pressed = bool(state & Gdk.ModifierType.MOD1_MASK)
        cur_width = max(width, int(win.get_allocated_width()))
        if btn == 1 and (alt_pressed or (y_pos <= 46 and x_pos <= cur_width - 78)):
            win.begin_move_drag(
                btn,
                int(getattr(event, "x_root", 0)),
                int(getattr(event, "y_root", 0)),
                getattr(event, "time", 0),
            )
            return True
        return False

    def on_key_press(_widget: object, event: object) -> bool:
        keyval = getattr(event, "keyval", 0)
        state = getattr(event, "state", 0)
        ctrl = bool(state & Gdk.ModifierType.CONTROL_MASK)
        if keyval == Gdk.KEY_Escape or (ctrl and keyval in (Gdk.KEY_q, Gdk.KEY_Q, Gdk.KEY_w, Gdk.KEY_W)):
            win.destroy()
            return True
        return False

    webview.connect("button-press-event", on_button_press)
    win.connect("key-press-event", on_key_press)
    win.connect("destroy", quit_app)

    win.add(webview)
    webview.load_uri(url)
    win.show_all()
    Gtk.main()
    return True


def launch_pywebview(url: str, width: int, height: int, opaque: bool = False) -> bool:
    try:
        import webview  # type: ignore[import-not-found]
    except ImportError:
        return False

    print(f"[AINE Overlay] Iniciando janela transparente via pywebview: {url}")
    webview.create_window(
        "AINE Overlay",
        url=url,
        width=width,
        height=height,
        frameless=True,
        easy_drag=True,
        on_top=True,
        transparent=not opaque,
        resizable=True,
        background_color="#000000",
    )
    webview.start(debug=False)
    return True


def launch_qt(url: str, width: int, height: int, opaque: bool = False) -> bool:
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
    if not opaque:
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
        "[AINE Overlay] GTK/WebKit2, pywebview e Qt nao encontrados — abrindo janela compacta do navegador.\n"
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
    parser = argparse.ArgumentParser(description="AINE Transparent Desktop Overlay Launcher")
    parser.add_argument("--url", default=DEFAULT_OVERLAY_URL, help="Overlay URL")
    parser.add_argument("--pair", default=None, help="Sync room code (e.g. AINE-XXXXXX)")
    parser.add_argument("--width", type=int, default=300, help="Window width in px")
    parser.add_argument("--height", type=int, default=420, help="Window height in px")
    parser.add_argument("--x", type=int, default=None, help="Initial window X position")
    parser.add_argument("--y", type=int, default=None, help="Initial window Y position")
    parser.add_argument(
        "--opaque",
        action="store_true",
        help="Disable transparent backdrop (solid dark window)",
    )
    parser.add_argument(
        "--single-workspace",
        action="store_true",
        help="Keep overlay on current desktop workspace only (Linux)",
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

    if launch_gtk_webkit(
        transparent_url,
        width,
        height,
        opaque=args.opaque,
        pos_x=args.x,
        pos_y=args.y,
        all_workspaces=not args.single_workspace,
    ):
        return 0
    if launch_pywebview(transparent_url, width, height, opaque=args.opaque):
        return 0
    if launch_qt(transparent_url, width, height, opaque=args.opaque):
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
