"use client";

import {
  Backpack,
  Cube,
  Dress,
  Eyeglasses,
  Eye,
  EyeSlash,
  Handbag,
  Headphones,
  Heart,
  Sparkle,
  TShirt,
} from "@phosphor-icons/react";
import type { LanguageCode, WardrobeConfig } from "@/types/companion";
import {
  applyOutfitStyle,
  applyWardrobePreset,
  BOTTOM_PIECE_OPTIONS,
  DRESS_PIECE_OPTIONS,
  FABRIC_PATTERN_OPTIONS,
  HAIR_STYLE_OPTIONS,
  OUTFIT_PRESETS,
  OUTFIT_STYLE_OPTIONS,
  setWardrobePiece,
  SHOES_PIECE_OPTIONS,
  SOCKS_PIECE_OPTIONS,
  TOP_PIECE_OPTIONS,
  WARDROBE_COLOR_SWATCHES,
} from "@/lib/wardrobe";

interface WardrobePanelProps {
  language: LanguageCode;
  wardrobe: WardrobeConfig;
  detectedMeshes: string[];
  onChange: (next: WardrobeConfig) => void;
}

export function WardrobePanel({
  language,
  wardrobe,
  detectedMeshes,
  onChange,
}: WardrobePanelProps) {
  const isPt = language === "pt-BR";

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
      {/* Piece-by-Piece 3D Dress-Up Slots (Vivi Doll 3D — Safe Base Always Enforced on Mobile) */}
      <div className="space-y-2.5 rounded-2xl border border-fuchsia-400/25 bg-fuchsia-500/[0.04] p-3">
        <div className="flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-fuchsia-300">
          <Dress size={14} weight="duotone" />
          <span>{isPt ? "Peças Independentes (Vivi Doll 3D)" : "Mix & Match Pieces (Vivi Doll 3D)"}</span>
        </div>
        <div className="space-y-2">
          <div>
            <span className="mb-1 block text-[10px] font-mono uppercase text-zinc-400">
              {isPt ? "Parte de Cima" : "Top"}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {TOP_PIECE_OPTIONS.map((item) => {
                const active = wardrobe.dressPiece === "none" && wardrobe.topPiece === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`mobile-top-piece-${item.id}`}
                    onClick={() => onChange(setWardrobePiece(wardrobe, { topPiece: item.id }))}
                    className={`min-h-[32px] rounded-lg border px-2 text-[11px] font-medium ${
                      active
                        ? "border-pink-400 bg-pink-500/20 text-pink-100"
                        : "border-white/10 bg-black/35 text-zinc-300"
                    }`}
                  >
                    {item.label[language]}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="mb-1 block text-[10px] font-mono uppercase text-zinc-400">
              {isPt ? "Parte de Baixo" : "Bottom"}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {BOTTOM_PIECE_OPTIONS.map((item) => {
                const active = wardrobe.dressPiece === "none" && wardrobe.bottomPiece === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`mobile-bottom-piece-${item.id}`}
                    onClick={() => onChange(setWardrobePiece(wardrobe, { bottomPiece: item.id }))}
                    className={`min-h-[32px] rounded-lg border px-2 text-[11px] font-medium ${
                      active
                        ? "border-cyan-400 bg-cyan-500/20 text-cyan-100"
                        : "border-white/10 bg-black/35 text-zinc-300"
                    }`}
                  >
                    {item.label[language]}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="mb-1 block text-[10px] font-mono uppercase text-zinc-400">
              {isPt ? "Conjunto / Vestido" : "Dress / Set"}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {DRESS_PIECE_OPTIONS.map((item) => {
                const active = wardrobe.dressPiece === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`mobile-dress-piece-${item.id}`}
                    onClick={() => onChange(setWardrobePiece(wardrobe, { dressPiece: item.id }))}
                    className={`min-h-[32px] rounded-lg border px-2 text-[11px] font-medium ${
                      active
                        ? "border-fuchsia-400 bg-fuchsia-500/20 text-fuchsia-100"
                        : "border-white/10 bg-black/35 text-zinc-300"
                    }`}
                  >
                    {item.label[language]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="mb-1 block text-[10px] font-mono uppercase text-zinc-400">
                {isPt ? "Meias" : "Socks"}
              </span>
              <div className="flex flex-wrap gap-1">
                {SOCKS_PIECE_OPTIONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChange(setWardrobePiece(wardrobe, { socksPiece: item.id }))}
                    className={`min-h-[30px] rounded-lg border px-2 text-[10px] font-medium ${
                      wardrobe.socksPiece === item.id
                        ? "border-cyan-400 bg-cyan-500/20 text-cyan-100"
                        : "border-white/10 bg-black/35 text-zinc-300"
                    }`}
                  >
                    {item.label[language]}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="mb-1 block text-[10px] font-mono uppercase text-zinc-400">
                {isPt ? "Calçados" : "Shoes"}
              </span>
              <div className="flex flex-wrap gap-1">
                {SHOES_PIECE_OPTIONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChange(setWardrobePiece(wardrobe, { shoesPiece: item.id }))}
                    className={`min-h-[30px] rounded-lg border px-2 text-[10px] font-medium ${
                      wardrobe.shoesPiece === item.id
                        ? "border-pink-400 bg-pink-500/20 text-pink-100"
                        : "border-white/10 bg-black/35 text-zinc-300"
                    }`}
                  >
                    {item.label[language]}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Curated Zero-Overlap Boutique Outfits & Fabric Patterns */}
      <div className="space-y-2.5 rounded-2xl border border-pink-400/20 bg-pink-500/[0.04] p-3">
        <div className="flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-pink-300">
          <TShirt size={14} weight="duotone" />
          <span>{isPt ? "Roupas & Estilos (Sem Sobreposição)" : "Outfits & Styles"}</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {OUTFIT_STYLE_OPTIONS.map((style) => {
            const active = (wardrobe.outfitStyle ?? "original") === style.id;
            return (
              <button
                key={style.id}
                type="button"
                data-testid={`outfit-style-${style.id}`}
                onClick={() => onChange(applyOutfitStyle(wardrobe, style.id))}
                className={`flex min-h-[44px] flex-col items-start justify-center rounded-xl border px-2.5 py-1.5 text-left transition active:scale-[0.98] ${
                  active
                    ? "border-pink-400/75 bg-pink-500/20 text-pink-100"
                    : "border-white/10 bg-black/35 text-zinc-200"
                }`}
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/25"
                    style={{ backgroundColor: style.swatch }}
                  />
                  <span className="truncate">{style.label[language]}</span>
                </span>
                <span className="line-clamp-1 text-[10px] text-zinc-400">
                  {style.hint[language]}
                </span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-1.5 pt-1">
          {FABRIC_PATTERN_OPTIONS.map((pat) => {
            const active = (wardrobe.fabricPattern ?? "solid") === pat.id;
            return (
              <button
                key={pat.id}
                type="button"
                data-testid={`fabric-pattern-${pat.id}`}
                onClick={() => update({ fabricPattern: pat.id })}
                className={`min-h-[30px] rounded-lg border px-2.5 text-[11px] font-medium ${
                  active
                    ? "border-cyan-400/70 bg-cyan-400/20 text-cyan-100"
                    : "border-white/10 bg-black/30 text-zinc-300"
                }`}
              >
                {pat.label[language]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Native-Outfit Color Presets */}
      <div>
        <div className="mb-2 flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-zinc-400">
          <TShirt size={14} className="text-cyan-400" />
          <span>{isPt ? "Temas de Visual (1 Clique)" : "Visual Themes"}</span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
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
                    ? "border-cyan-400/70 bg-cyan-500/15 text-cyan-100"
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

      {/* 3D Hairstyles */}
      <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.025] p-3">
        <span className="block text-xs font-mono uppercase tracking-wider text-pink-300">
          {isPt ? "Estilos de Cabelo 3D" : "3D Hairstyles"}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {HAIR_STYLE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              data-testid={`hair-style-${opt.id}`}
              onClick={() => update({ hairStyle: opt.id })}
              className={`min-h-[36px] rounded-xl border px-2.5 text-xs font-medium ${
                wardrobe.hairStyle === opt.id
                  ? "border-pink-400/70 bg-pink-500/20 text-pink-100"
                  : "border-white/10 bg-black/30 text-zinc-300"
              }`}
            >
              {opt.label[language]}
            </button>
          ))}
        </div>
      </div>

      {/* Independent Per-Slot Color Controls */}
      <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.025] p-3">
        <span className="block text-xs font-mono uppercase tracking-wider text-zinc-400">
          {isPt ? "Cores Independentes" : "Independent Colors"}
        </span>
        {(
          [
            { key: "hairColor", label: isPt ? "Cabelo" : "Hair" },
            { key: "topColor", label: isPt ? "Parte de Cima" : "Top" },
            { key: "bottomColor", label: isPt ? "Parte de Baixo" : "Bottom" },
            { key: "shoesColor", label: isPt ? "Calçados" : "Shoes" },
            { key: "accentColor", label: isPt ? "Acessórios & Base LED" : "Accessories & LED" },
          ] as const
        ).map((row) => (
          <div key={row.key} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-300">{row.label}</span>
              <input
                type="color"
                aria-label={row.label}
                value={wardrobe[row.key] || "#38BDF8"}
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
                        ? "border-cyan-400 bg-cyan-400/20 text-cyan-100"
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

      {/* Precision 3D Accessories */}
      <div className="space-y-2 rounded-2xl border border-cyan-400/20 bg-cyan-400/[0.04] p-3">
        <span className="block text-xs font-mono uppercase tracking-wider text-cyan-300">
          {isPt ? "Acessórios 3D & Base" : "3D Accessories & Stage"}
        </span>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="wardrobe-handbag-toggle"
            onClick={() => update({ handbag: !wardrobe.handbag })}
            className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-3 text-xs font-medium ${
              wardrobe.handbag
                ? "border-pink-400/60 bg-pink-400/20 text-pink-100"
                : "border-white/10 bg-black/30 text-zinc-300"
            }`}
          >
            <Handbag size={16} />
            <span>{isPt ? "Bolsa 3D" : "3D Handbag"}</span>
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
            <span>{isPt ? "Óculos" : "Glasses"}</span>
          </button>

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
            className={`col-span-2 flex min-h-[42px] items-center justify-center gap-2 rounded-xl border px-3 text-xs font-medium ${
              wardrobe.capsuleFrame
                ? "border-emerald-400/60 bg-emerald-400/20 text-emerald-100"
                : "border-white/10 bg-black/30 text-zinc-300"
            }`}
          >
            <Sparkle size={16} />
            <span>{isPt ? "Base Circular Luminosa" : "Glowing Floor Ring"}</span>
          </button>
        </div>
      </div>

      {detectedMeshes.length > 0 && (
        <div className="space-y-1.5">
          <span className="block text-xs font-mono uppercase tracking-wider text-zinc-400">
            {isPt ? "Camadas do VRM" : "VRM Layers"}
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
