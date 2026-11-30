"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import type {
  AvatarAppearanceConfig,
  CameraFraming,
  CompanionState,
  EmotionTag,
  HologramConfig,
  VrmaClipId,
} from "@/types/companion";
import { STUDIO_THEMES } from "@/lib/avatars";
import type { AudioLipSyncAnalyzer } from "@/lib/lip-sync";
import { VrmCompanionController } from "@/lib/vrm-controller";

export interface VrmStageHandle {
  setState: (state: CompanionState) => void;
  setEmotion: (emotion: EmotionTag) => void;
  triggerAction: (clip: VrmaClipId) => void;
  setUserMicEnergy: (energy: number) => void;
  setFraming: (framing: CameraFraming, instant?: boolean) => void;
  resetCamera: () => void;
  getHeadRotationDeg: () => { x: number; y: number; z: number };
}

interface VrmStageProps {
  avatarUrl: string;
  analyzer: AudioLipSyncAnalyzer;
  state: CompanionState;
  appearance: AvatarAppearanceConfig;
  lowPowerGraphics: boolean;
  musicReactive: boolean;
  hologram: HologramConfig;
  onSingleTap: () => void;
  onDoubleTap: () => void;
  onAvatarError: (message: string) => void;
  onAvatarReady: (meta: { title: string; vrmVersion: string; expressions: string[] }) => void;
}

export const VrmStage = forwardRef<VrmStageHandle, VrmStageProps>(function VrmStage(
  {
    avatarUrl,
    analyzer,
    state,
    appearance,
    lowPowerGraphics,
    musicReactive,
    hologram,
    onSingleTap,
    onDoubleTap,
    onAvatarError,
    onAvatarReady,
  },
  ref,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controllerRef = useRef<VrmCompanionController | null>(null);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const lastTapAtRef = useRef(0);
  const downPosRef = useRef<{ x: number; y: number; at: number } | null>(null);
  const callbacksRef = useRef({ onAvatarError, onAvatarReady });
  const activeUrlRef = useRef(avatarUrl);

  useEffect(() => {
    callbacksRef.current = { onAvatarError, onAvatarReady };
  }, [onAvatarError, onAvatarReady]);

  useEffect(() => {
    activeUrlRef.current = avatarUrl;
  }, [avatarUrl]);

  useImperativeHandle(ref, () => ({
    setState: (s) => controllerRef.current?.setState(s),
    setEmotion: (e) => controllerRef.current?.setEmotion(e),
    triggerAction: (c) => controllerRef.current?.triggerAction(c),
    setUserMicEnergy: (v) => controllerRef.current?.setUserMicEnergy(v),
    setFraming: (f, instant) => controllerRef.current?.applyFraming(f, instant),
    resetCamera: () => controllerRef.current?.resetCamera(),
    getHeadRotationDeg: () =>
      controllerRef.current?.getHeadRotationDeg() ?? { x: 0, y: 0, z: 0 },
  }));

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctrl = new VrmCompanionController(canvas, analyzer, false, {
      onLoaded: (meta) => {
        setLoadedUrl(activeUrlRef.current);
        callbacksRef.current.onAvatarReady(meta);
      },
      onError: (msg) => {
        setLoadedUrl(activeUrlRef.current);
        callbacksRef.current.onAvatarError(msg);
      },
    });
    controllerRef.current = ctrl;

    // Expose non-reactive telemetry attribute for automated head-stability verification
    const telemetryId = window.setInterval(() => {
      const deg = ctrl.getHeadRotationDeg();
      container.dataset.headDeg = `${deg.x},${deg.y},${deg.z}`;
    }, 250);

    const handleVisibility = () => {
      ctrl.setPaused(document.visibilityState === "hidden");
    };
    const handleContentVisibility = (ev: Event) => {
      const skipped = (ev as unknown as { skipped?: boolean }).skipped;
      if (typeof skipped === "boolean") {
        ctrl.setPaused(skipped);
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    container.addEventListener("contentvisibilityautostatechange", handleContentVisibility);

    return () => {
      window.clearInterval(telemetryId);
      document.removeEventListener("visibilitychange", handleVisibility);
      container.removeEventListener("contentvisibilityautostatechange", handleContentVisibility);
      ctrl.dispose();
      controllerRef.current = null;
    };
  }, [analyzer]);

  useEffect(() => {
    controllerRef.current?.setLowPower(lowPowerGraphics);
  }, [lowPowerGraphics]);

  useEffect(() => {
    controllerRef.current?.setMusicReactive(musicReactive);
  }, [musicReactive]);

  useEffect(() => {
    controllerRef.current?.applyAppearance(appearance);
  }, [appearance]);

  useEffect(() => {
    controllerRef.current?.applyHologram(hologram);
  }, [hologram]);

  useEffect(() => {
    if (!avatarUrl || !controllerRef.current) return;
    void controllerRef.current.loadAvatar(avatarUrl);
  }, [avatarUrl]);

  const loading = loadedUrl !== avatarUrl;
  const theme = STUDIO_THEMES[appearance.studioTheme] ?? STUDIO_THEMES.obsidian;

  const hologramTransform = hologram.enabled
    ? `translate3d(${hologram.offsetX}px, ${hologram.offsetY}px, 0) scale(${hologram.scale}) rotate(${hologram.rotationDeg}deg) scaleX(${hologram.flipH ? -1 : 1}) scaleY(${hologram.flipV ? -1 : 1})`
    : "none";

  const ambientEdgeShadow =
    hologram.enabled || state === "idle"
      ? "none"
      : state === "listening"
        ? "inset 0 0 34px rgba(52, 211, 153, 0.22)"
        : state === "thinking"
          ? "inset 0 0 34px rgba(251, 191, 36, 0.2)"
          : "inset 0 0 38px rgba(34, 211, 238, 0.24)";

  return (
    <div
      ref={containerRef}
      data-testid="vrm-stage"
      data-companion-state={state}
      data-framing={appearance.cameraFraming}
      style={{
        backgroundColor: hologram.enabled ? "#000000" : theme.cssBg,
      }}
      className="relative h-[100dvh] w-full overflow-hidden select-none touch-none"
      onPointerDown={(e) => {
        downPosRef.current = { x: e.clientX, y: e.clientY, at: performance.now() };
      }}
      onPointerUp={(e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        const down = downPosRef.current;
        downPosRef.current = null;
        if (!down) return;
        const dist = Math.hypot(e.clientX - down.x, e.clientY - down.y);
        const duration = performance.now() - down.at;
        if (dist > 10 || duration > 450) {
          return;
        }

        const now = performance.now();
        if (hologram.enabled) {
          if (now - lastTapAtRef.current < 360) {
            lastTapAtRef.current = 0;
            onDoubleTap();
          } else {
            lastTapAtRef.current = now;
          }
          return;
        }

        onSingleTap();
      }}
    >
      {!hologram.enabled && theme.glowGradient !== "none" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-500"
          style={{ background: theme.glowGradient }}
        />
      )}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 transition-shadow duration-300"
        style={{ boxShadow: ambientEdgeShadow }}
      />

      <div
        className="h-full w-full will-change-transform"
        style={{ transform: hologramTransform }}
      >
        <canvas
          ref={canvasRef}
          data-testid="vrm-canvas"
          className="block h-full w-full outline-none"
        />
      </div>

      {loading && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
        >
          <div className="glass-surface flex items-center gap-3 rounded-full px-5 py-2.5 text-xs font-mono tracking-wider text-zinc-200">
            <span className="h-2 w-2 rounded-full bg-cyan-400 pulse-ring" />
            <span>LOADING VRM</span>
          </div>
        </div>
      )}
    </div>
  );
});
