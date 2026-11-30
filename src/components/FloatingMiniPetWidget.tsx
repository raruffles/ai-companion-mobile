"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Armchair,
  ArrowSquareOut,
  Bed,
  DotsSixVertical,
  PersonSimpleWalk,
  Sun,
  X,
} from "@phosphor-icons/react";
import type {
  AvatarEntry,
  CompanionSettings,
  HologramConfig,
  IdleActionCommand,
} from "@/types/companion";
import { AudioLipSyncAnalyzer } from "@/lib/lip-sync";
import { VrmStage, type VrmStageHandle } from "./VrmStage";

type MiniPetSize = "sm" | "md" | "lg";

const SIZE_MAP: Record<MiniPetSize, { w: number; h: number }> = {
  sm: { w: 205, h: 285 },
  md: { w: 255, h: 355 },
  lg: { w: 315, h: 430 },
};

const HOLOGRAM_OFF: HologramConfig = {
  enabled: false,
  hudHidden: false,
  flipH: false,
  flipV: false,
  rotationDeg: 0,
  scale: 1,
  offsetX: 0,
  offsetY: 0,
};

interface FloatingMiniPetWidgetProps {
  settings: CompanionSettings;
  activeAvatar: AvatarEntry;
  displayName: string;
  onPopOutPip: () => void;
  onClose: () => void;
}

export function FloatingMiniPetWidget({
  settings,
  activeAvatar,
  displayName,
  onPopOutPip,
  onClose,
}: FloatingMiniPetWidgetProps) {
  const stageRef = useRef<VrmStageHandle | null>(null);
  const analyzer = useMemo(() => new AudioLipSyncAnalyzer(), []);
  const [size, setSize] = useState<MiniPetSize>("md");
  const [pos, setPos] = useState<{ x: number; y: number }>(() => ({
    x: typeof window !== "undefined" ? Math.max(16, window.innerWidth - 285) : 24,
    y: typeof window !== "undefined" ? Math.max(88, window.innerHeight - 385) : 100,
  }));
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null,
  );

  useEffect(() => {
    return () => {
      analyzer.dispose();
    };
  }, [analyzer]);

  const dims = SIZE_MAP[size];

  const clampedX =
    typeof window !== "undefined"
      ? Math.max(8, Math.min(window.innerWidth - dims.w - 8, pos.x))
      : pos.x;
  const clampedY =
    typeof window !== "undefined"
      ? Math.max(8, Math.min(window.innerHeight - dims.h - 8, pos.y))
      : pos.y;

  const petWardrobe = useMemo(
    () => ({
      ...settings.wardrobe,
      capsuleFrame: false,
      holoCubes: false,
    }),
    [settings.wardrobe],
  );

  const petAppearance = useMemo(
    () => ({
      ...settings.appearance,
      cameraFraming: "full-body" as const,
    }),
    [settings.appearance],
  );

  const petIdleLife = useMemo(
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
    <aside
      data-testid="floating-mini-pet"
      aria-label={`${displayName} mini pet flutuante`}
      style={{
        left: `${clampedX}px`,
        top: `${clampedY}px`,
        width: `${dims.w}px`,
        height: `${dims.h}px`,
      }}
      className="fixed z-50 flex flex-col overflow-hidden rounded-3xl border border-cyan-400/35 bg-[#06070A]/90 shadow-[0_24px_60px_rgba(0,0,0,0.75)] backdrop-blur-xl"
    >
      {/* Draggable Header Bar */}
      <div
        data-testid="mini-pet-drag-handle"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          dragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origX: clampedX,
            origY: clampedY,
          };
        }}
        onPointerMove={(e) => {
          const d = dragRef.current;
          if (!d) return;
          setPos({
            x: d.origX + (e.clientX - d.startX),
            y: d.origY + (e.clientY - d.startY),
          });
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        className="flex cursor-grab items-center justify-between gap-1 border-b border-white/10 bg-black/50 px-2.5 py-1.5 select-none active:cursor-grabbing"
      >
        <div className="flex min-w-0 items-center gap-1">
          <DotsSixVertical size={14} className="shrink-0 text-cyan-400" />
          <span className="truncate text-[11px] font-semibold text-white">{displayName}</span>
        </div>

        <div className="flex items-center gap-0.5">
          {(["sm", "md", "lg"] as MiniPetSize[]).map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => setSize(sz)}
              className={`rounded px-1.5 py-0.5 font-mono text-[9px] uppercase ${
                size === sz ? "bg-cyan-400 font-bold text-zinc-950" : "text-zinc-400 hover:text-white"
              }`}
            >
              {sz === "sm" ? "P" : sz === "md" ? "M" : "G"}
            </button>
          ))}
          <button
            type="button"
            title="Soltar na tela do PC (Sempre no Topo)"
            aria-label="Soltar na tela do PC"
            onClick={onPopOutPip}
            className="ml-0.5 flex h-6 w-6 items-center justify-center rounded-lg text-cyan-300 hover:bg-white/10"
          >
            <ArrowSquareOut size={13} />
          </button>
          <button
            type="button"
            aria-label="Fechar mini pet"
            onClick={onClose}
            className="flex h-6 w-6 items-center justify-center rounded-lg text-zinc-400 hover:bg-rose-500/20 hover:text-rose-300"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* 3D Mini Stage */}
      <div className="relative min-h-0 flex-1">
        <VrmStage
          ref={stageRef}
          avatarUrl={activeAvatar.url}
          analyzer={analyzer}
          state="idle"
          appearance={petAppearance}
          wardrobe={petWardrobe}
          idleLife={petIdleLife}
          lowPowerGraphics={false}
          batterySaverMode={settings.batterySaverMode}
          transparentBackground={true}
          compactOverlay={true}
          musicReactive={false}
          hologram={HOLOGRAM_OFF}
          onSingleTap={() => triggerAction("wave")}
          onDoubleTap={() => triggerAction("roam")}
          onAvatarError={() => {}}
          onAvatarReady={() => {}}
        />
      </div>

      {/* Quick Action Footer */}
      <div className="flex items-center justify-around border-t border-white/10 bg-black/55 px-1.5 py-1">
        <button
          type="button"
          title="Andar"
          onClick={() => triggerAction("roam")}
          className="flex h-7 w-8 items-center justify-center rounded-lg text-cyan-200 hover:bg-white/10"
        >
          <PersonSimpleWalk size={14} />
        </button>
        <button
          type="button"
          title="Sentar"
          onClick={() => triggerAction("sit")}
          className="flex h-7 w-8 items-center justify-center rounded-lg text-pink-200 hover:bg-white/10"
        >
          <Armchair size={14} />
        </button>
        <button
          type="button"
          title="Dormir"
          onClick={() => triggerAction("sleep")}
          className="flex h-7 w-8 items-center justify-center rounded-lg text-indigo-200 hover:bg-white/10"
        >
          <Bed size={14} />
        </button>
        <button
          type="button"
          title="Acordar"
          onClick={() => triggerAction("wake")}
          className="flex h-7 w-8 items-center justify-center rounded-lg text-amber-200 hover:bg-white/10"
        >
          <Sun size={14} />
        </button>
      </div>
    </aside>
  );
}
