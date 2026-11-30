"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import type {
  AvatarAppearanceConfig,
  CameraFraming,
  CompanionState,
  EmotionTag,
  HologramConfig,
  IdleActionCommand,
  IdleActivity,
  IdleLifeConfig,
  LanguageCode,
  PcLayerPreviewMode,
  VrmaClipId,
  WardrobeConfig,
} from "@/types/companion";
import { STUDIO_THEMES } from "@/lib/avatars";
import type { AudioLipSyncAnalyzer } from "@/lib/lip-sync";
import { PresenceTracker } from "@/lib/presence-tracker";
import { VrmCompanionController, type ProactiveCalloutEvent } from "@/lib/vrm-controller";

export interface VrmStageHandle {
  setState: (state: CompanionState) => void;
  setEmotion: (emotion: EmotionTag) => void;
  triggerAction: (clip: VrmaClipId) => void;
  triggerIdleAction: (action: IdleActionCommand) => void;
  notifyInteraction: () => void;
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
  wardrobe: WardrobeConfig;
  idleLife: IdleLifeConfig;
  lowPowerGraphics: boolean;
  batterySaverMode?: boolean;
  uiOccluded?: boolean;
  language?: LanguageCode;
  transparentBackground?: boolean;
  compactOverlay?: boolean;
  /**
   * PC-ONLY local layer-overlap testing preview mode (NEVER synced or passed on mobile!).
   */
  pcLayerPreviewMode?: PcLayerPreviewMode;
  musicReactive: boolean;
  hologram: HologramConfig;
  onSingleTap: () => void;
  onDoubleTap: () => void;
  onAvatarError: (message: string) => void;
  onAvatarReady: (meta: {
    title: string;
    vrmVersion: string;
    expressions: string[];
    detectedMeshes: string[];
  }) => void;
  onIdleActivityChange?: (activity: IdleActivity) => void;
  onProactiveCallout?: (callout: ProactiveCalloutEvent) => void;
  onTrackingSourceChange?: (source: string) => void;
}

export const VrmStage = forwardRef<VrmStageHandle, VrmStageProps>(function VrmStage(
  {
    avatarUrl,
    analyzer,
    state,
    appearance,
    wardrobe,
    idleLife,
    lowPowerGraphics,
    batterySaverMode = false,
    uiOccluded = false,
    language = "pt-BR",
    transparentBackground = false,
    compactOverlay = false,
    pcLayerPreviewMode = "dressed",
    musicReactive,
    hologram,
    onSingleTap,
    onDoubleTap,
    onAvatarError,
    onAvatarReady,
    onIdleActivityChange,
    onProactiveCallout,
    onTrackingSourceChange,
  },
  ref,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controllerRef = useRef<VrmCompanionController | null>(null);
  const trackerRef = useRef<PresenceTracker | null>(null);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [idleActivity, setIdleActivity] = useState<IdleActivity>("entering");
  const lastTapAtRef = useRef(0);
  const downPosRef = useRef<{ x: number; y: number; at: number } | null>(null);
  const callbacksRef = useRef({
    onAvatarError,
    onAvatarReady,
    onIdleActivityChange,
    onProactiveCallout,
    onTrackingSourceChange,
  });
  const activeUrlRef = useRef(avatarUrl);
  const initialLowPowerRef = useRef(lowPowerGraphics);
  const initialOptionsRef = useRef({
    transparent: transparentBackground,
    batterySaver: batterySaverMode,
    compactOverlay,
  });

  useEffect(() => {
    callbacksRef.current = {
      onAvatarError,
      onAvatarReady,
      onIdleActivityChange,
      onProactiveCallout,
      onTrackingSourceChange,
    };
  }, [
    onAvatarError,
    onAvatarReady,
    onIdleActivityChange,
    onProactiveCallout,
    onTrackingSourceChange,
  ]);

  useEffect(() => {
    activeUrlRef.current = avatarUrl;
  }, [avatarUrl]);

  useImperativeHandle(ref, () => ({
    setState: (s) => controllerRef.current?.setState(s),
    setEmotion: (e) => controllerRef.current?.setEmotion(e),
    triggerAction: (c) => controllerRef.current?.triggerAction(c),
    triggerIdleAction: (act) => controllerRef.current?.triggerIdleAction(act),
    notifyInteraction: () => controllerRef.current?.notifyInteraction(),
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

    const ctrl = new VrmCompanionController(
      canvas,
      analyzer,
      initialLowPowerRef.current,
      {
        onLoaded: (meta) => {
          setLoadedUrl(activeUrlRef.current);
          callbacksRef.current.onAvatarReady(meta);
        },
        onError: (msg) => {
          setLoadedUrl(activeUrlRef.current);
          callbacksRef.current.onAvatarError(msg);
        },
        onIdleActivityChange: (act) => {
          setIdleActivity(act);
          callbacksRef.current.onIdleActivityChange?.(act);
        },
        onProactiveCallout: (ev) => {
          callbacksRef.current.onProactiveCallout?.(ev);
        },
      },
      initialOptionsRef.current,
    );
    controllerRef.current = ctrl;

    const tracker = new PresenceTracker({
      onSample: (sample) => {
        ctrl.setUserPosition(sample.x, sample.y, sample.detected);
      },
      onSourceChange: (src) => {
        callbacksRef.current.onTrackingSourceChange?.(src);
      },
    });
    trackerRef.current = tracker;

    // Expose non-reactive telemetry attributes for automated stability & tracking verification
    const telemetryId = window.setInterval(() => {
      const tel = ctrl.getTelemetry();
      container.dataset.headDeg = `${tel.headDeg.x},${tel.headDeg.y},${tel.headDeg.z}`;
      container.dataset.rootX = String(tel.rootX);
      container.dataset.rootYaw = String(tel.rootYawDeg);
      container.dataset.idleActivity = tel.idleActivity;
      container.dataset.pixelRatio = String(tel.pixelRatio);
      container.dataset.batterySaver = tel.batterySaver ? "on" : "off";
    }, 200);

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
      tracker.stop();
      trackerRef.current = null;
      ctrl.dispose();
      controllerRef.current = null;
    };
  }, [analyzer]);

  useEffect(() => {
    controllerRef.current?.setLowPower(lowPowerGraphics);
  }, [lowPowerGraphics]);

  useEffect(() => {
    controllerRef.current?.setBatterySaver(batterySaverMode);
  }, [batterySaverMode]);

  useEffect(() => {
    controllerRef.current?.setUiOccluded(uiOccluded);
  }, [uiOccluded]);

  useEffect(() => {
    controllerRef.current?.setLanguage(language);
  }, [language]);

  useEffect(() => {
    controllerRef.current?.setMusicReactive(musicReactive);
  }, [musicReactive]);

  useEffect(() => {
    controllerRef.current?.applyAppearance(appearance);
  }, [appearance]);

  useEffect(() => {
    controllerRef.current?.applyWardrobe(wardrobe);
  }, [wardrobe]);

  useEffect(() => {
    controllerRef.current?.setPcLayerPreviewMode(pcLayerPreviewMode);
  }, [pcLayerPreviewMode]);

  useEffect(() => {
    controllerRef.current?.applyIdleLife(idleLife);
    void trackerRef.current?.setMode(idleLife.trackingMode);
  }, [idleLife]);

  useEffect(() => {
    controllerRef.current?.applyHologram(hologram);
  }, [hologram]);

  useEffect(() => {
    if (!avatarUrl || !controllerRef.current) return;
    void controllerRef.current.loadAvatar(avatarUrl);
  }, [avatarUrl]);

  const loading = loadedUrl !== avatarUrl;
  const isOrb = avatarUrl === "procedural://orb";
  const isFashionDoll = avatarUrl === "procedural://fashion-doll";
  const theme = STUDIO_THEMES[appearance.studioTheme] ?? STUDIO_THEMES.obsidian;
  const capsuleAccent = wardrobe.accentColor || appearance.rimColor || "#38BDF8";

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
      data-wardrobe-preset={wardrobe.preset}
      data-orb-mode={isOrb ? "on" : "off"}
      data-doll-mode={isFashionDoll ? "on" : "off"}
      data-layer-preview={pcLayerPreviewMode}
      data-tracking-mode={idleLife.trackingMode}
      data-battery-saver={batterySaverMode ? "on" : "off"}
      style={{
        backgroundColor: transparentBackground
          ? "transparent"
          : hologram.enabled || batterySaverMode
            ? "#000000"
            : theme.cssBg,
      }}
      className="relative h-full w-full overflow-hidden select-none touch-none"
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
        if (dist > 12 || duration > 700) {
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

        controllerRef.current?.notifyInteraction();
        onSingleTap();
      }}
    >
      {!transparentBackground && !hologram.enabled && !batterySaverMode && theme.glowGradient !== "none" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-500"
          style={{ background: theme.glowGradient }}
        />
      )}

      {/* Subtle bottom base ambient LED glow ONLY (top edge removed for clean max headroom) */}
      {!transparentBackground && !hologram.enabled && wardrobe.capsuleFrame && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10">
          <div
            className="absolute inset-x-10 bottom-0 h-[3px] rounded-full opacity-75 blur-[1px]"
            style={{
              backgroundColor: capsuleAccent,
              boxShadow: `0 0 28px 4px ${capsuleAccent}`,
            }}
          />
        </div>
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

      {/* Glass Tap ("Toc toc!") ripple when she gently knocks on the screen */}
      {idleActivity === "tapping_glass" && !isOrb && (
        <div
          data-testid="glass-tap-ripple"
          aria-hidden="true"
          className="pointer-events-none absolute left-[54%] top-[44%] z-20 -translate-x-1/2 -translate-y-1/2"
        >
          <span
            className="pulse-ring block h-14 w-14 rounded-full border-2 opacity-80"
            style={{ borderColor: capsuleAccent, boxShadow: `0 0 18px ${capsuleAccent}` }}
          />
        </div>
      )}

      {/* Floating Zzz particles for quick nap (soft z) or deep 3D bed sleep (full Z z z) */}
      {(idleActivity === "sleeping" || idleActivity === "napping") && !isOrb && (
        <div
          data-testid="sleep-zzz"
          aria-label={idleActivity === "sleeping" ? "Avatar sleeping in bed" : "Avatar napping"}
          className={`pointer-events-none absolute z-20 h-16 w-24 select-none ${
            idleActivity === "sleeping"
              ? "left-1/2 top-[22%] -translate-x-1/2"
              : "left-1/2 top-[16%] -translate-x-1/2"
          }`}
        >
          <span
            className="zzz-float absolute left-2 bottom-1 font-mono text-2xl font-bold drop-shadow-[0_0_12px_rgba(34,211,238,0.85)]"
            style={{ color: capsuleAccent, animationDelay: "0s" }}
          >
            {idleActivity === "sleeping" ? "Z" : "z"}
          </span>
          <span
            className="zzz-float absolute left-10 bottom-5 font-mono text-lg font-bold opacity-85 drop-shadow-[0_0_10px_rgba(34,211,238,0.8)]"
            style={{ color: capsuleAccent, animationDelay: "0.7s" }}
          >
            z
          </span>
          {idleActivity === "sleeping" && (
            <span
              className="zzz-float absolute left-16 bottom-9 font-mono text-sm font-semibold opacity-70"
              style={{ color: capsuleAccent, animationDelay: "1.4s" }}
            >
              z
            </span>
          )}
        </div>
      )}

      {loading && !isOrb && !isFashionDoll && (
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
