"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import {
  Armchair,
  ArrowSquareOut,
  BatteryCharging,
  Bed,
  DotsSixVertical,
  PersonSimpleWalk,
  Sun,
  X,
} from "@phosphor-icons/react";
import type {
  AvatarEntry,
  CompanionControlCommand,
  CompanionSettings,
  HologramConfig,
  IdleActionCommand,
  IdleActivity,
} from "@/types/companion";
import { BUILTIN_AVATARS } from "@/lib/avatars";
import { applyCompanionControlCommand } from "@/lib/companion-controls";
import { AudioLipSyncAnalyzer } from "@/lib/lip-sync";
import {
  DEFAULT_SETTINGS,
  listCustomAvatars,
  loadSettings,
  saveSettings,
} from "@/lib/storage";
import { useCompanionSync } from "@/hooks/useCompanionSync";
import { VrmStage, type VrmStageHandle } from "./VrmStage";

const OVERLAY_HOLOGRAM_OFF: HologramConfig = {
  enabled: false,
  hudHidden: false,
  flipH: false,
  flipV: false,
  rotationDeg: 0,
  scale: 1,
  offsetX: 0,
  offsetY: 0,
};

const DRAG_REGION_STYLE = {
  WebkitAppRegion: "drag",
} as CSSProperties;

const NO_DRAG_STYLE = {
  WebkitAppRegion: "no-drag",
} as CSSProperties;

export function DesktopOverlayClient() {
  const stageRef = useRef<VrmStageHandle | null>(null);
  const analyzer = useMemo(() => new AudioLipSyncAnalyzer(), []);
  const [hydrated, setHydrated] = useState(false);
  const [transparentMode, setTransparentMode] = useState(false);
  const [isPopupOrPip, setIsPopupOrPip] = useState(false);
  const [controlsPinned, setControlsPinned] = useState(false);
  const [idleActivity, setIdleActivity] = useState<IdleActivity>("present");
  const [settings, setSettings] = useState<CompanionSettings>(DEFAULT_SETTINGS);
  const [avatars, setAvatars] = useState<AvatarEntry[]>(BUILTIN_AVATARS);

  const settingsRef = useRef(settings);
  const avatarsRef = useRef(avatars);

  useEffect(() => {
    settingsRef.current = settings;
    avatarsRef.current = avatars;
  }, [settings, avatars]);

  useEffect(() => {
    return () => {
      analyzer.dispose();
    };
  }, [analyzer]);

  const updateSettings = useCallback((next: CompanionSettings) => {
    settingsRef.current = next;
    setSettings(next);
    saveSettings(next);
  }, []);

  useEffect(() => {
    void (async () => {
      let loaded = loadSettings();
      let wantTransparent = false;
      let wantPopup = false;

      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        wantTransparent = params.get("transparent") === "1";
        wantPopup = params.get("pip") === "1" || Boolean(window.opener);
        const pairCode = params.get("pair")?.trim().toUpperCase();
        if (pairCode && /^[A-Z0-9-]{6,32}$/.test(pairCode)) {
          loaded = {
            ...loaded,
            sync: { ...loaded.sync, enabled: true, roomCode: pairCode },
          };
          saveSettings(loaded);
        }
      }

      setTransparentMode(wantTransparent);
      setIsPopupOrPip(wantPopup);
      settingsRef.current = loaded;
      setSettings(loaded);
      setHydrated(true);

      try {
        const customAvs = await listCustomAvatars();
        if (customAvs.length > 0) {
          const merged = [...BUILTIN_AVATARS, ...customAvs];
          avatarsRef.current = merged;
          setAvatars(merged);
        }
      } catch {
        // ignore IDB error in constrained contexts
      }
    })();
  }, []);

  // Apply clean transparent page backdrop when launched via native transparent overlay app
  useEffect(() => {
    if (!transparentMode || typeof document === "undefined") return;
    const prevHtmlBg = document.documentElement.style.backgroundColor;
    const prevBodyBg = document.body.style.backgroundColor;
    document.documentElement.style.backgroundColor = "transparent";
    document.body.style.backgroundColor = "transparent";
    return () => {
      document.documentElement.style.backgroundColor = prevHtmlBg;
      document.body.style.backgroundColor = prevBodyBg;
    };
  }, [transparentMode]);

  // Instant same-origin live sync whenever /pc updates settings in localStorage
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onStorage = (ev: StorageEvent) => {
      if (ev.key && !ev.key.includes("settings")) return;
      const fresh = loadSettings();
      settingsRef.current = fresh;
      setSettings(fresh);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const handleControlMirror = useCallback(
    (cmd: CompanionControlCommand) => {
      const applied = applyCompanionControlCommand(
        settingsRef.current,
        cmd,
        avatarsRef.current,
      );
      if (applied.changed) updateSettings(applied.nextSettings);
      if (applied.idleAction) stageRef.current?.triggerIdleAction(applied.idleAction);
    },
    [updateSettings],
  );

  useCompanionSync({
    hydrated,
    settings,
    settingsRef,
    avatarsRef,
    updateSettings,
    onControlCommand: handleControlMirror,
  });

  const activeAvatar = avatars.find((a) => a.id === settings.avatarId) ?? avatars[0];
  const displayName =
    activeAvatar.id === "hikari" ? settings.companionName || activeAvatar.name : activeAvatar.name;

  const overlayWardrobe = useMemo(
    () => ({
      ...settings.wardrobe,
      capsuleFrame: !transparentMode,
      holoCubes: !transparentMode && settings.wardrobe.holoCubes && !settings.batterySaverMode,
    }),
    [settings.wardrobe, settings.batterySaverMode, transparentMode],
  );

  const overlayAppearance = useMemo(
    () => ({
      ...settings.appearance,
      cameraFraming: "full-body" as const,
    }),
    [settings.appearance],
  );

  const overlayIdleLife = useMemo(
    () => ({
      ...settings.idleLife,
      enabled: true,
      trackingMode: "off" as const,
    }),
    [settings.idleLife],
  );

  const triggerAction = (act: IdleActionCommand) => {
    stageRef.current?.triggerIdleAction(act);
  };

  return (
    <main
      data-testid="desktop-overlay-root"
      data-transparent-mode={transparentMode ? "on" : "off"}
      className={`group relative h-[100dvh] w-full overflow-hidden select-none ${
        transparentMode ? "bg-transparent" : "bg-[#06070A]"
      }`}
    >
      {/* Top native OS window drag bar (subtle pill when idle, full opacity on hover/tap) */}
      <div
        data-testid="overlay-drag-bar"
        style={DRAG_REGION_STYLE}
        className={`pywebview-drag-region absolute inset-x-2 top-2 z-30 flex items-center justify-between gap-1.5 rounded-full border border-white/15 bg-black/75 px-2.5 py-1 text-[11px] text-zinc-200 backdrop-blur-md transition-opacity duration-200 ${
          controlsPinned ? "opacity-100" : "opacity-55 group-hover:opacity-100"
        }`}
      >
        <div className="flex min-w-0 items-center gap-1.5 cursor-grab active:cursor-grabbing">
          <DotsSixVertical size={14} className="shrink-0 text-cyan-400" />
          <span className="truncate font-semibold text-white">{displayName}</span>
          <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9px] text-cyan-300">
            {idleActivity}
          </span>
        </div>

        <div className="flex items-center gap-1" style={NO_DRAG_STYLE}>
          <Link
            href="/pc"
            target="_blank"
            rel="noopener noreferrer"
            title="Abrir Estúdio PC"
            aria-label="Abrir Estúdio PC"
            className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-300 hover:bg-white/10 hover:text-cyan-300"
          >
            <ArrowSquareOut size={13} />
          </Link>
          {isPopupOrPip && (
            <button
              type="button"
              onClick={() => window.close()}
              aria-label="Fechar janela pet"
              className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-300 hover:bg-rose-500/20 hover:text-rose-300"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Anti-Aliased Compact 3D Pet Stage */}
      {hydrated && (
        <VrmStage
          ref={stageRef}
          avatarUrl={activeAvatar.url}
          analyzer={analyzer}
          state="idle"
          appearance={overlayAppearance}
          wardrobe={overlayWardrobe}
          idleLife={overlayIdleLife}
          lowPowerGraphics={false}
          batterySaverMode={settings.batterySaverMode}
          transparentBackground={transparentMode}
          compactOverlay={true}
          musicReactive={false}
          hologram={OVERLAY_HOLOGRAM_OFF}
          onSingleTap={() => setControlsPinned((prev) => !prev)}
          onDoubleTap={() => triggerAction("wave")}
          onAvatarError={() => {}}
          onAvatarReady={() => {}}
          onIdleActivityChange={setIdleActivity}
        />
      )}

      {/* Bottom micro actions dock (subtle when idle, full opacity on hover/tap) */}
      <div
        data-testid="overlay-actions-bar"
        style={NO_DRAG_STYLE}
        className={`absolute inset-x-2 bottom-2 z-30 flex items-center justify-center gap-1 rounded-2xl border border-white/15 bg-black/75 p-1 backdrop-blur-md transition-opacity duration-200 ${
          controlsPinned ? "opacity-100" : "opacity-50 group-hover:opacity-100"
        }`}
      >
        <button
          type="button"
          data-testid="overlay-action-roam"
          title="Andar"
          onClick={() => triggerAction("roam")}
          className="flex h-8 w-8 items-center justify-center rounded-xl text-cyan-200 hover:bg-white/10"
        >
          <PersonSimpleWalk size={15} />
        </button>
        <button
          type="button"
          data-testid="overlay-action-sit"
          title="Sentar na cadeira"
          onClick={() => triggerAction("sit")}
          className="flex h-8 w-8 items-center justify-center rounded-xl text-pink-200 hover:bg-white/10"
        >
          <Armchair size={15} />
        </button>
        <button
          type="button"
          data-testid="overlay-action-sleep"
          title="Dormir na cama"
          onClick={() => triggerAction("sleep")}
          className="flex h-8 w-8 items-center justify-center rounded-xl text-indigo-200 hover:bg-white/10"
        >
          <Bed size={15} />
        </button>
        <button
          type="button"
          data-testid="overlay-action-wake"
          title="Acordar"
          onClick={() => triggerAction("wake")}
          className="flex h-8 w-8 items-center justify-center rounded-xl text-amber-200 hover:bg-white/10"
        >
          <Sun size={15} />
        </button>
        <button
          type="button"
          data-testid="overlay-action-eco"
          title={settings.batterySaverMode ? "Desativar Eco" : "Ativar Eco"}
          onClick={() =>
            handleControlMirror({ batterySaverMode: !settings.batterySaverMode })
          }
          className={`flex h-8 w-8 items-center justify-center rounded-xl hover:bg-white/10 ${
            settings.batterySaverMode ? "bg-emerald-500/25 text-emerald-300" : "text-zinc-300"
          }`}
        >
          <BatteryCharging size={15} weight={settings.batterySaverMode ? "fill" : "regular"} />
        </button>
      </div>
    </main>
  );
}
