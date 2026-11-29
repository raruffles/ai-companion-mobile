"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { CompanionState, EmotionTag, HologramConfig, VrmaClipId } from "@/types/companion";
import type { AudioLipSyncAnalyzer } from "@/lib/lip-sync";
import { VrmCompanionController } from "@/lib/vrm-controller";

export interface VrmStageHandle {
  setState: (state: CompanionState) => void;
  setEmotion: (emotion: EmotionTag) => void;
  triggerAction: (clip: VrmaClipId) => void;
  setUserMicEnergy: (energy: number) => void;
  resetCamera: () => void;
}

interface VrmStageProps {
  avatarUrl: string;
  analyzer: AudioLipSyncAnalyzer;
  lowPowerGraphics: boolean;
  musicReactive: boolean;
  hologram: HologramConfig;
  onDoubleTap: () => void;
  onAvatarError: (message: string) => void;
  onAvatarReady: (meta: { title: string; vrmVersion: string; expressions: string[] }) => void;
}

export const VrmStage = forwardRef<VrmStageHandle, VrmStageProps>(function VrmStage(
  {
    avatarUrl,
    analyzer,
    lowPowerGraphics,
    musicReactive,
    hologram,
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
  const downPosRef = useRef<{ x: number; y: number } | null>(null);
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
    resetCamera: () => controllerRef.current?.resetCamera(),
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
    controllerRef.current?.applyHologram(hologram);
  }, [hologram]);

  useEffect(() => {
    if (!avatarUrl || !controllerRef.current) return;
    void controllerRef.current.loadAvatar(avatarUrl);
  }, [avatarUrl]);

  const loading = loadedUrl !== avatarUrl;

  const hologramTransform = hologram.enabled
    ? `translate3d(${hologram.offsetX}px, ${hologram.offsetY}px, 0) scale(${hologram.scale}) rotate(${hologram.rotationDeg}deg) scaleX(${hologram.flipH ? -1 : 1}) scaleY(${hologram.flipV ? -1 : 1})`
    : "none";

  return (
    <div
      ref={containerRef}
      data-testid="vrm-stage"
      className={`relative h-[100dvh] w-full overflow-hidden select-none touch-none ${
        hologram.enabled ? "bg-black" : "bg-[#06070A]"
      }`}
      onPointerDown={(e) => {
        downPosRef.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={(e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        const down = downPosRef.current;
        if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12) {
          return;
        }
        const now = performance.now();
        if (now - lastTapAtRef.current < 340) {
          lastTapAtRef.current = 0;
          onDoubleTap();
        } else {
          lastTapAtRef.current = now;
        }
      }}
    >
      {!hologram.enabled && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_28%,rgba(34,211,238,0.11),transparent_58%)]"
        />
      )}

      <div
        className="h-full w-full transition-transform duration-200 ease-out will-change-transform"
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
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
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
