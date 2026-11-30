"use client";

import {
  Atom,
  Backpack,
  Cube,
  Eyeglasses,
  Eye,
  EyeSlash,
  Headphones,
  Heart,
  ShieldCheck,
  Sparkle,
  TShirt,
} from "@phosphor-icons/react";
import type { AvatarGender, LanguageCode, WardrobeConfig } from "@/types/companion";
import {
  applyWardrobePreset,
  BOTTOM_STYLE_OPTIONS,
  OUTFIT_PRESETS,
  PATTERN_OPTIONS,
  SHOES_STYLE_OPTIONS,
  SOCKS_STYLE_OPTIONS,
  TOP_STYLE_OPTIONS,
  WARDROBE_COLOR_SWATCHES,
} from "@/lib/wardrobe";

interface WardrobePanelProps {
  language: LanguageCode;
  gender?: AvatarGender;
  wardrobe: WardrobeConfig;
  detectedMeshes: string[];
  onChange: (next: WardrobeConfig) => void;
}

export function WardrobePanel({
  language,
  gender = "female",
  wardrobe,
  detectedMeshes,
  onChange,
}: WardrobePanelProps) {
  const isPt = language === "pt-BR";
  const isMale = gender === "male";

  const update = (patch: Partial<WardrobeConfig>) => {
    onChange({
      ...wardrobe,
      ...patch,
      preset: patch.preset ?? "custom",
    });
  };

  const toggleMesh = (meshName: string) => {
    const exists = wardrobe.hiddenMeshes.includes(meshName);
    const hiddenMeshes = exists
      ? wardrobe.hiddenMeshes.filter((m) => m !== meshName)
      : [...wardrobe.hiddenMeshes, meshName];
    update({ hiddenMeshes });
  };

  return (
    <div className="space-y-4">
      {/* Modesty Notice */}
      <div className="flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-3 py-2 text-[11px] text-emerald-200">
        <ShieldCheck size={16} weight="duotone" className="shrink-0" />
        <span>
          {isPt
            ? isMale
              ? "Troca de roupa segura: cueca boxer base sempre vestida (nunca sem roupa)."
              : "Troca de roupa segura: sutiã e calcinha base sempre vestidos (nunca sem roupa)."
            : isMale
              ? "Safe dress-up: boxer briefs always worn underneath (never nude)."
              : "Safe dress-up: bra & panties always worn underneath (never nude)."}
        </span>
      </div>

      {/* Outfit Presets */}
      <div>
        <div className="mb-2 flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-zinc-400">
          <TShirt size={14} className="text-pink-400" />
          <span>{isPt ? "Looks Prontos" : "Outfit Looks"}</span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {OUTFIT_PRESETS.map((p) => {
            const active = wardrobe.preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                data-testid={`wardrobe-preset-${p.id}`}
                onClick={() => onChange(applyWardrobePreset(wardrobe, p.id))}
                className={`flex min-h-[48px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition active:scale-[0.98] ${
                  active
                    ? "border-pink-400/70 bg-pink-500/15 text-pink-100"
                    : "border-white/10 bg-white/[0.03] text-zinc-200"
                }`}
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: p.swatch }} />
                  {p.label[language]}
                </span>
                <span className="line-clamp-1 text-[10px] text-zinc-400">{p.hint[language]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Top Garment Style */}
      <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.025] p-3">
        <span className="block text-xs font-mono uppercase tracking-wider text-pink-300">
          {isPt ? "Blusa / Parte de Cima" : "Top Garment"}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {TOP_STYLE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              data-testid={`top-style-${opt.id}`}
              onClick={() => update({ topStyle: opt.id })}
              className={`min-h-[36px] rounded-xl border px-2.5 text-xs font-medium ${
                wardrobe.topStyle === opt.id
                  ? "border-pink-400/70 bg-pink-500/20 text-pink-100"
                  : "border-white/10 bg-black/30 text-zinc-300"
              }`}
            >
              {isMale && opt.maleLabel ? opt.maleLabel[language] : opt.label[language]}
            </button>
          ))}
        </div>
      </div>

      {/* Bottom Garment Style */}
      <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.025] p-3">
        <span className="block text-xs font-mono uppercase tracking-wider text-cyan-300">
          {isPt ? "Calça / Saia / Short" : "Bottom Garment"}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {BOTTOM_STYLE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              data-testid={`bottom-style-${opt.id}`}
              onClick={() => update({ bottomStyle: opt.id })}
              className={`min-h-[36px] rounded-xl border px-2.5 text-xs font-medium ${
                wardrobe.bottomStyle === opt.id
                  ? "border-cyan-400/70 bg-cyan-500/20 text-cyan-100"
                  : "border-white/10 bg-black/30 text-zinc-300"
              }`}
            >
              {isMale && opt.maleLabel ? opt.maleLabel[language] : opt.label[language]}
            </button>
          ))}
        </div>
      </div>

      {/* Socks, Shoes & Fabric Pattern */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.025] p-3">
          <span className="block text-xs font-mono uppercase tracking-wider text-zinc-400">
            {isPt ? "Meias & Sapatos" : "Socks & Shoes"}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {SOCKS_STYLE_OPTIONS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => update({ socksStyle: s.id })}
                className={`min-h-[32px] rounded-lg border px-2 text-[11px] ${
                  wardrobe.socksStyle === s.id
                    ? "border-violet-400/70 bg-violet-500/20 text-violet-100"
                    : "border-white/10 bg-black/30 text-zinc-300"
                }`}
              >
                {s.label[language]}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {SHOES_STYLE_OPTIONS.map((sh) => (
              <button
                key={sh.id}
                type="button"
                onClick={() => update({ shoesStyle: sh.id })}
                className={`min-h-[32px] rounded-lg border px-2.5 text-[11px] ${
                  wardrobe.shoesStyle === sh.id
                    ? "border-amber-400/70 bg-amber-500/20 text-amber-100"
                    : "border-white/10 bg-black/30 text-zinc-300"
                }`}
              >
                {sh.label[language]}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.025] p-3">
          <span className="block text-xs font-mono uppercase tracking-wider text-zinc-400">
            {isPt ? "Estampa / Tecido" : "Fabric Pattern"}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {PATTERN_OPTIONS.map((pat) => (
              <button
                key={pat.id}
                type="button"
                onClick={() => update({ pattern: pat.id })}
                className={`min-h-[34px] rounded-lg border px-2.5 text-xs ${
                  wardrobe.pattern === pat.id
                    ? "border-pink-400/70 bg-pink-500/20 text-pink-100"
                    : "border-white/10 bg-black/30 text-zinc-300"
                }`}
              >
                {pat.label[language]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Per-Garment Color Controls */}
      <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.025] p-3">
        <span className="block text-xs font-mono uppercase tracking-wider text-zinc-400">
          {isPt ? "Cores por Peça" : "Colors per Piece"}
        </span>
        {(
          [
            { key: "topColor", label: isPt ? "Blusa / Top" : "Top" },
            { key: "bottomColor", label: isPt ? "Saia / Calça / Short" : "Bottom" },
            { key: "underwearColor", label: isPt ? (isMale ? "Cueca Base" : "Sutiã & Calcinha") : "Basewear" },
            { key: "shoesColor", label: isPt ? "Sapatos" : "Shoes" },
            { key: "hairColor", label: isPt ? "Cabelo" : "Hair" },
            { key: "accentColor", label: isPt ? "Acessórios / Aura" : "Accessories / Aura" },
          ] as const
        ).map((row) => (
          <div key={row.key} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-300">{row.label}</span>
              <input
                type="color"
                aria-label={row.label}
                value={wardrobe[row.key] || "#EC4899"}
                onChange={(e) => update({ [row.key]: e.target.value })}
                className="h-6 w-8 cursor-pointer rounded border border-white/20 bg-transparent"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {WARDROBE_COLOR_SWATCHES.map((sw) => {
                const selected = wardrobe[row.key] === sw.hex;
                return (
                  <button
                    key={`${row.key}-${sw.label}`}
                    type="button"
                    onClick={() => update({ [row.key]: sw.hex })}
                    className={`flex min-h-[30px] items-center gap-1 rounded-lg border px-2 text-[11px] ${
                      selected
                        ? "border-pink-400 bg-pink-400/20 text-pink-100"
                        : "border-white/10 bg-black/30 text-zinc-300"
                    }`}
                  >
                    {sw.hex && (
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-white/25"
                        style={{ backgroundColor: sw.hex }}
                      />
                    )}
                    <span>{sw.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* 3D Dress-Up Accessories */}
      <div className="space-y-2 rounded-2xl border border-pink-400/20 bg-pink-400/[0.04] p-3">
        <span className="block text-xs font-mono uppercase tracking-wider text-pink-300">
          {isPt ? "Acessórios 3D & Palco" : "3D Accessories & Stage"}
        </span>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="wardrobe-hairbow-toggle"
            onClick={() => update({ hairBow: !wardrobe.hairBow })}
            className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-3 text-xs font-medium ${
              wardrobe.hairBow
                ? "border-pink-400/60 bg-pink-400/20 text-pink-100"
                : "border-white/10 bg-black/30 text-zinc-300"
            }`}
          >
            <Heart size={16} />
            <span>{isPt ? "Laço / Tiara" : "Hair Bow"}</span>
          </button>

          <button
            type="button"
            data-testid="wardrobe-glasses-toggle"
            onClick={() => update({ glasses: !wardrobe.glasses })}
            className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-3 text-xs font-medium ${
              wardrobe.glasses
                ? "border-cyan-400/60 bg-cyan-400/20 text-cyan-100"
                : "border-white/10 bg-black/30 text-zinc-300"
            }`}
          >
            <Eyeglasses size={16} />
            <span>{isPt ? "Óculos Fashion" : "Glasses"}</span>
          </button>

          <button
            type="button"
            data-testid="wardrobe-choker-toggle"
            onClick={() => update({ choker: !wardrobe.choker })}
            className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-3 text-xs font-medium ${
              wardrobe.choker
                ? "border-violet-400/60 bg-violet-400/20 text-violet-100"
                : "border-white/10 bg-black/30 text-zinc-300"
            }`}
          >
            <Sparkle size={16} />
            <span>{isPt ? "Choker / Colar" : "Choker"}</span>
          </button>

          <button
            type="button"
            data-testid="wardrobe-backpack-toggle"
            onClick={() => update({ backpack: !wardrobe.backpack })}
            className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-3 text-xs font-medium ${
              wardrobe.backpack
                ? "border-amber-400/60 bg-amber-400/20 text-amber-100"
                : "border-white/10 bg-black/30 text-zinc-300"
            }`}
          >
            <Backpack size={16} />
            <span>{isPt ? "Mochila 3D" : "3D Backpack"}</span>
          </button>

          <button
            type="button"
            data-testid="wardrobe-headset-toggle"
            onClick={() => update({ catHeadset: !wardrobe.catHeadset })}
            className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-3 text-xs font-medium ${
              wardrobe.catHeadset
                ? "border-emerald-400/60 bg-emerald-400/20 text-emerald-100"
                : "border-white/10 bg-black/30 text-zinc-300"
            }`}
          >
            <Headphones size={16} />
            <span>{isPt ? "Headset Gato" : "Cat Headset"}</span>
          </button>

          <button
            type="button"
            data-testid="wardrobe-visor-toggle"
            onClick={() => update({ cyberVisor: !wardrobe.cyberVisor })}
            className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-3 text-xs font-medium ${
              wardrobe.cyberVisor
                ? "border-cyan-400/60 bg-cyan-400/20 text-cyan-100"
                : "border-white/10 bg-black/30 text-zinc-300"
            }`}
          >
            <Sparkle size={16} />
            <span>{isPt ? "Visor Cyber" : "Cyber Visor"}</span>
          </button>

          <button
            type="button"
            onClick={() => update({ holoWings: !wardrobe.holoWings })}
            className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-3 text-xs font-medium ${
              wardrobe.holoWings
                ? "border-pink-400/60 bg-pink-400/20 text-pink-100"
                : "border-white/10 bg-black/30 text-zinc-300"
            }`}
          >
            <Sparkle size={16} />
            <span>{isPt ? "Asas Holo 3D" : "Holo Wings"}</span>
          </button>

          <button
            type="button"
            data-testid="wardrobe-cubes-toggle"
            onClick={() => update({ holoCubes: !wardrobe.holoCubes })}
            className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-3 text-xs font-medium ${
              wardrobe.holoCubes
                ? "border-cyan-400/60 bg-cyan-400/20 text-cyan-100"
                : "border-white/10 bg-black/30 text-zinc-300"
            }`}
          >
            <Cube size={16} />
            <span>{isPt ? "Cubos Holo" : "Holo Cubes"}</span>
          </button>

          <button
            type="button"
            data-testid="wardrobe-capsule-toggle"
            onClick={() => update({ capsuleFrame: !wardrobe.capsuleFrame })}
            className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-3 text-xs font-medium ${
              wardrobe.capsuleFrame
                ? "border-emerald-400/60 bg-emerald-400/20 text-emerald-100"
                : "border-white/10 bg-black/30 text-zinc-300"
            }`}
          >
            <Sparkle size={16} />
            <span>{isPt ? "Cápsula LED" : "Capsule LED"}</span>
          </button>

          <button
            type="button"
            data-testid="wardrobe-orb-toggle"
            onClick={() => update({ orbMode: !wardrobe.orbMode })}
            className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-3 text-xs font-medium ${
              wardrobe.orbMode
                ? "border-pink-400 bg-pink-400/25 text-pink-100"
                : "border-white/10 bg-black/30 text-zinc-300"
            }`}
          >
            <Atom size={16} />
            <span>{wardrobe.orbMode ? "Orbe ON" : isPt ? "Orbe Energia" : "Energy Orb"}</span>
          </button>
        </div>
      </div>

      {detectedMeshes.length > 0 && (
        <div className="space-y-1.5">
          <span className="block text-xs font-mono uppercase tracking-wider text-zinc-400">
            {isPt ? "Camadas Extras do VRM" : "Extra VRM Layers"}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {detectedMeshes.map((meshName) => {
              const hidden = wardrobe.hiddenMeshes.includes(meshName);
              return (
                <button
                  key={meshName}
                  type="button"
                  onClick={() => toggleMesh(meshName)}
                  className={`flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 text-xs ${
                    hidden
                      ? "border-rose-400/40 bg-rose-400/10 text-rose-200 line-through"
                      : "border-white/15 bg-white/5 text-zinc-200"
                  }`}
                >
                  {hidden ? <EyeSlash size={13} /> : <Eye size={13} />}
                  <span>{meshName}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
