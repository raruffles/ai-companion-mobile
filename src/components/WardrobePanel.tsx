"use client";

import {
  ArrowCounterClockwise,
  Atom,
  Cube,
  Eyeglasses,
  Headphones,
  Sparkle,
  TShirt,
} from "@phosphor-icons/react";
import type { LanguageCode, OutfitPresetId, WardrobeConfig } from "@/types/companion";
import {
  applyWardrobePreset,
  DEFAULT_WARDROBE,
  OUTFIT_PRESETS,
  WARDROBE_COLOR_SWATCHES,
} from "@/lib/wardrobe";

interface WardrobePanelProps {
  language: LanguageCode;
  wardrobe: WardrobeConfig;
  detectedMeshes?: string[];
  onChange: (next: WardrobeConfig) => void;
}

export function WardrobePanel({
  language,
  wardrobe,
  detectedMeshes = [],
  onChange,
}: WardrobePanelProps) {
  const isPt = language === "pt-BR";

  const updateSlot = (patch: Partial<WardrobeConfig>) => {
    onChange({
      ...wardrobe,
      ...patch,
      preset: patch.preset ?? "custom",
    });
  };

  const toggleMesh = (meshName: string) => {
    const exists = wardrobe.hiddenMeshes.includes(meshName);
    const nextHidden = exists
      ? wardrobe.hiddenMeshes.filter((m) => m !== meshName)
      : [...wardrobe.hiddenMeshes, meshName];
    updateSlot({ hiddenMeshes: nextHidden });
  };

  const colorRows: Array<{
    key: "topColor" | "bottomColor" | "shoesColor" | "hairColor";
    label: string;
    value: string;
  }> = [
    { key: "topColor", label: isPt ? "Roupa Cima / Jaqueta" : "Top / Jacket", value: wardrobe.topColor },
    { key: "bottomColor", label: isPt ? "Roupa Baixo / Saia" : "Bottom / Pants", value: wardrobe.bottomColor },
    { key: "shoesColor", label: isPt ? "Sapatos / Botas" : "Shoes / Boots", value: wardrobe.shoesColor },
    { key: "hairColor", label: isPt ? "Cor do Cabelo" : "Hair Color", value: wardrobe.hairColor },
  ];

  return (
    <div className="space-y-4">
      {/* Outfit Presets */}
      <div className="space-y-2 rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.04] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-emerald-300">
            <TShirt size={15} weight="duotone" />
            <span>{isPt ? "Presets de Roupa & Estilo" : "Outfit & Style Presets"}</span>
          </span>
          <button
            type="button"
            data-testid="wardrobe-reset-btn"
            onClick={() => onChange({ ...DEFAULT_WARDROBE })}
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-zinc-400 hover:text-cyan-300"
          >
            <ArrowCounterClockwise size={13} />
            <span>Reset</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {OUTFIT_PRESETS.map((preset) => {
            const active = wardrobe.preset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`outfit-preset-${preset.id}`}
                onClick={() => onChange(applyWardrobePreset(wardrobe, preset.id as OutfitPresetId))}
                className={`flex min-h-[44px] flex-col items-start justify-center rounded-xl border px-2.5 py-1.5 text-left transition ${
                  active
                    ? "border-emerald-400/70 bg-emerald-400/15 text-emerald-100"
                    : "border-white/10 bg-black/35 text-zinc-300 hover:bg-white/5"
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/30"
                    style={{ backgroundColor: preset.swatch }}
                  />
                  <span className="text-xs font-semibold">{preset.label[language]}</span>
                </div>
                <span className="mt-0.5 line-clamp-1 text-[10px] text-zinc-400">
                  {preset.hint[language]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3D Accessories & Razer / Gatebox Capsule Effects */}
      <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
        <span className="block text-xs font-mono uppercase tracking-wider text-zinc-400">
          {isPt ? "Acessórios 3D & Cápsula Razer / Gatebox" : "3D Gear & Razer / Gatebox Capsule"}
        </span>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          <button
            type="button"
            data-testid="toggle-cat-headset"
            aria-pressed={wardrobe.catHeadset}
            onClick={() => updateSlot({ catHeadset: !wardrobe.catHeadset })}
            className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition ${
              wardrobe.catHeadset
                ? "border-emerald-400/65 bg-emerald-400/20 text-emerald-100"
                : "border-white/10 bg-black/30 text-zinc-300"
            }`}
          >
            <Headphones size={15} />
            <span>{isPt ? "Headset Gato" : "Cat Headset"}</span>
          </button>

          <button
            type="button"
            data-testid="toggle-cyber-visor"
            aria-pressed={wardrobe.cyberVisor}
            onClick={() => updateSlot({ cyberVisor: !wardrobe.cyberVisor })}
            className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition ${
              wardrobe.cyberVisor
                ? "border-cyan-400/65 bg-cyan-400/20 text-cyan-100"
                : "border-white/10 bg-black/30 text-zinc-300"
            }`}
          >
            <Eyeglasses size={15} />
            <span>Visor Cyber</span>
          </button>

          <button
            type="button"
            data-testid="toggle-holo-cubes"
            aria-pressed={wardrobe.holoCubes}
            onClick={() => updateSlot({ holoCubes: !wardrobe.holoCubes })}
            className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition ${
              wardrobe.holoCubes
                ? "border-cyan-400/65 bg-cyan-400/20 text-cyan-100"
                : "border-white/10 bg-black/30 text-zinc-300"
            }`}
          >
            <Cube size={15} />
            <span>{isPt ? "Cubos Holo" : "Holo Cubes"}</span>
          </button>

          <button
            type="button"
            data-testid="toggle-capsule-frame"
            aria-pressed={wardrobe.capsuleFrame}
            onClick={() => updateSlot({ capsuleFrame: !wardrobe.capsuleFrame })}
            className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition ${
              wardrobe.capsuleFrame
                ? "border-emerald-400/65 bg-emerald-400/20 text-emerald-100"
                : "border-white/10 bg-black/30 text-zinc-300"
            }`}
          >
            <Sparkle size={15} />
            <span>{isPt ? "Cápsula LED" : "Capsule LED"}</span>
          </button>

          <button
            type="button"
            data-testid="toggle-orb-mode"
            aria-pressed={wardrobe.orbMode}
            onClick={() => updateSlot({ orbMode: !wardrobe.orbMode })}
            className={`col-span-2 flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition sm:col-span-2 ${
              wardrobe.orbMode
                ? "border-emerald-400 bg-emerald-400 text-zinc-950"
                : "border-emerald-400/35 bg-emerald-400/10 text-emerald-200"
            }`}
          >
            <Atom size={16} weight="bold" />
            <span>{wardrobe.orbMode ? "Razer Orbe ON" : isPt ? "Modo Orbe Razer" : "Razer Energy Orb"}</span>
          </button>
        </div>
      </div>

      {/* Per-Piece Color & Neon Glow Controls */}
      <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
        <span className="block text-xs font-mono uppercase tracking-wider text-zinc-400">
          {isPt ? "Cores por Peça & Brilho Neon" : "Per-Piece Colors & Neon Glow"}
        </span>

        {colorRows.map((row) => (
          <div key={row.key} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-zinc-300">
              <span>{row.label}</span>
              <span className="font-mono text-[10px] text-zinc-400">
                {row.value || (isPt ? "Original" : "Native")}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {WARDROBE_COLOR_SWATCHES.map((sw) => {
                const selected = row.value.toLowerCase() === sw.hex.toLowerCase();
                return (
                  <button
                    key={`${row.key}-${sw.label}`}
                    type="button"
                    title={sw.label}
                    aria-label={`${row.label}: ${sw.label}`}
                    onClick={() => updateSlot({ [row.key]: sw.hex })}
                    className={`flex h-7 min-w-[28px] items-center justify-center rounded-full border text-[10px] transition ${
                      selected
                        ? "scale-110 border-white ring-2 ring-cyan-400/60"
                        : "border-white/20"
                    }`}
                    style={{
                      background: sw.hex || "linear-gradient(135deg, #334155 45%, #e2e8f0 55%)",
                    }}
                  >
                    {!sw.hex && <span className="font-mono text-[9px] font-bold text-zinc-950">0</span>}
                  </button>
                );
              })}
              <input
                type="color"
                aria-label={`${row.label} custom`}
                value={row.value || "#10B981"}
                onChange={(e) => updateSlot({ [row.key]: e.target.value })}
                className="h-7 w-7 cursor-pointer rounded-full border border-white/20 bg-transparent p-0"
              />
            </div>
          </div>
        ))}

        {/* Accent & Emissive Neon Glow */}
        <div className="space-y-1.5 border-t border-white/10 pt-2.5">
          <div className="flex items-center justify-between text-xs text-zinc-300">
            <span>{isPt ? "Brilho Neon nas Roupas" : "Clothing Neon Glow"}</span>
            <span className="font-mono text-emerald-300">
              {Math.round(wardrobe.neonGlow * 100)}%
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <input
              type="color"
              aria-label="Neon accent color"
              value={wardrobe.accentColor || "#10B981"}
              onChange={(e) => updateSlot({ accentColor: e.target.value })}
              className="h-8 w-8 shrink-0 cursor-pointer rounded-xl border border-white/20 bg-transparent"
            />
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={wardrobe.neonGlow}
              onChange={(e) => updateSlot({ neonGlow: Number(e.target.value) })}
              className="w-full accent-emerald-400"
            />
          </div>
        </div>

        {/* Optional VRM Sub-Mesh Layer Toggles */}
        {detectedMeshes.length > 0 && (
          <div className="space-y-1.5 border-t border-white/10 pt-2.5">
            <span className="block text-[11px] font-mono uppercase tracking-wider text-zinc-400">
              {isPt ? "Camadas / Peças do Modelo" : "VRM Mesh Layers"}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {detectedMeshes.map((meshName) => {
                const hidden = wardrobe.hiddenMeshes.includes(meshName);
                return (
                  <button
                    key={meshName}
                    type="button"
                    onClick={() => toggleMesh(meshName)}
                    className={`min-h-[32px] rounded-xl border px-2.5 font-mono text-[11px] transition ${
                      hidden
                        ? "border-rose-400/40 bg-rose-500/10 text-rose-300 line-through"
                        : "border-white/15 bg-black/40 text-zinc-200"
                    }`}
                  >
                    {meshName}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
