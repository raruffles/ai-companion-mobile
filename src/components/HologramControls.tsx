"use client";

import {
  ArrowsClockwise,
  EyeSlash,
  FlipHorizontal,
  FlipVertical,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
  X,
} from "@phosphor-icons/react";
import type { HologramConfig, LanguageCode } from "@/types/companion";
import { UI_COPY } from "@/lib/i18n";

interface HologramControlsProps {
  config: HologramConfig;
  language: LanguageCode;
  onChange: (next: HologramConfig) => void;
  onExit: () => void;
}

export function HologramControls({
  config,
  language,
  onChange,
  onExit,
}: HologramControlsProps) {
  const t = UI_COPY[language];
  if (!config.enabled || config.hudHidden) return null;

  const rotateNext = () => {
    const next = ((config.rotationDeg + 90) % 360) as HologramConfig["rotationDeg"];
    onChange({ ...config, rotationDeg: next });
  };

  const adjustScale = (delta: number) => {
    const next = Math.min(2, Math.max(0.5, Number((config.scale + delta).toFixed(2))));
    onChange({ ...config, scale: next });
  };

  return (
    <div
      data-testid="hologram-controls"
      className="pointer-events-auto fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+1rem)] z-30 mx-auto max-w-md rounded-2xl border border-white/15 bg-black/90 p-3 shadow-2xl"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-cyan-400">
            Pepper&apos;s Ghost 45°
          </p>
          <p className="text-[11px] text-zinc-400">{t.hologramHint}</p>
        </div>
        <button
          type="button"
          onClick={onExit}
          aria-label={t.labels.close}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/15 bg-zinc-900 text-zinc-200 transition active:scale-[0.97]"
        >
          <X size={18} weight="bold" />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        <button
          type="button"
          data-testid="holo-flip-h"
          aria-pressed={config.flipH}
          onClick={() => onChange({ ...config, flipH: !config.flipH })}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl border px-2 text-[11px] font-medium transition active:scale-[0.97] ${
            config.flipH
              ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-200"
              : "border-white/10 bg-zinc-900/90 text-zinc-300"
          }`}
        >
          <FlipHorizontal size={18} />
          <span>Flip H</span>
        </button>

        <button
          type="button"
          data-testid="holo-flip-v"
          aria-pressed={config.flipV}
          onClick={() => onChange({ ...config, flipV: !config.flipV })}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl border px-2 text-[11px] font-medium transition active:scale-[0.97] ${
            config.flipV
              ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-200"
              : "border-white/10 bg-zinc-900/90 text-zinc-300"
          }`}
        >
          <FlipVertical size={18} />
          <span>Flip V</span>
        </button>

        <button
          type="button"
          data-testid="holo-rotate"
          onClick={rotateNext}
          className="flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl border border-white/10 bg-zinc-900/90 px-2 text-[11px] font-medium text-zinc-300 transition active:scale-[0.97]"
        >
          <ArrowsClockwise size={18} />
          <span>{config.rotationDeg}°</span>
        </button>

        <button
          type="button"
          data-testid="holo-scale-down"
          aria-label="Scale down"
          onClick={() => adjustScale(-0.1)}
          className="flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl border border-white/10 bg-zinc-900/90 px-2 text-[11px] font-medium text-zinc-300 transition active:scale-[0.97]"
        >
          <MagnifyingGlassMinus size={18} />
          <span>-</span>
        </button>

        <button
          type="button"
          data-testid="holo-scale-up"
          aria-label="Scale up"
          onClick={() => adjustScale(0.1)}
          className="flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl border border-white/10 bg-zinc-900/90 px-2 text-[11px] font-medium text-zinc-300 transition active:scale-[0.97]"
        >
          <MagnifyingGlassPlus size={18} />
          <span>{config.scale.toFixed(1)}x</span>
        </button>

        <button
          type="button"
          data-testid="holo-hide-hud"
          onClick={() => onChange({ ...config, hudHidden: true })}
          className="flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl border border-cyan-400/40 bg-cyan-400/15 px-2 text-[11px] font-medium text-cyan-200 transition active:scale-[0.97]"
        >
          <EyeSlash size={18} />
          <span>HUD</span>
        </button>
      </div>
    </div>
  );
}
