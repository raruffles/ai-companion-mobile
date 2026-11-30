"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Backpack,
  Check,
  Cube,
  Eyeglasses,
  Headphones,
  Heart,
  Key,
  Moon,
  Palette,
  Pause,
  Play,
  ShieldCheck,
  Sneaker,
  Sparkle,
  SpeakerHigh,
  Sun,
  TShirt,
  UserCircle,
  Waveform,
} from "@phosphor-icons/react";
import type {
  AvatarEntry,
  CameraFraming,
  CompanionControlCommand,
  CompanionSettings,
  GarmentPattern,
  HologramConfig,
  IdleActionCommand,
  TTSProviderId,
  VoiceFxMode,
  WardrobeConfig,
} from "@/types/companion";
import { BUILTIN_AVATARS, VOICE_FX_OPTIONS } from "@/lib/avatars";
import { EDGE_VOICES, GEMINI_STUDIO_VOICES, PERSONA_LIST } from "@/lib/personas";
import { AudioLipSyncAnalyzer } from "@/lib/lip-sync";
import { TTSQueueManager } from "@/lib/tts-queue";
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
import { VrmStage, type VrmStageHandle } from "./VrmStage";

type DressSlot =
  | "avatar"
  | "looks"
  | "top"
  | "bottom"
  | "feet"
  | "hair"
  | "accessories"
  | "voice";

const STUDIO_HOLOGRAM_OFF: HologramConfig = {
  enabled: false,
  hudHidden: false,
  flipH: false,
  flipV: false,
  rotationDeg: 0,
  scale: 1,
  offsetX: 0,
  offsetY: 0,
};

interface PcDressUpStudioProps {
  settings: CompanionSettings;
  activeAvatar: AvatarEntry;
  onUpdateSettings: (next: CompanionSettings) => void;
  onDispatchControl: (cmd: CompanionControlCommand, label?: string) => void;
  onWardrobeChange: (next: WardrobeConfig) => void;
  onApplyAndTestPhoneVoice: () => void;
  onShowToast: (msg: string) => void;
}

export function PcDressUpStudio({
  settings,
  activeAvatar,
  onUpdateSettings,
  onDispatchControl,
  onWardrobeChange,
  onApplyAndTestPhoneVoice,
  onShowToast,
}: PcDressUpStudioProps) {
  const [slot, setSlot] = useState<DressSlot>("looks");
  const [preview3dOn, setPreview3dOn] = useState(true);
  const [auditioning, setAuditioning] = useState(false);

  const stageRef = useRef<VrmStageHandle | null>(null);
  const analyzer = useMemo(() => new AudioLipSyncAnalyzer(), []);
  const pcTtsRef = useRef<TTSQueueManager | null>(null);

  useEffect(() => {
    return () => {
      pcTtsRef.current?.stop();
      analyzer.dispose();
    };
  }, [analyzer]);

  const isMale = activeAvatar.gender === "male";
  const displayName =
    activeAvatar.id === "nova" ? settings.companionName || activeAvatar.name : activeAvatar.name;

  const updateWardrobe = (patch: Partial<WardrobeConfig>) => {
    onWardrobeChange({
      ...settings.wardrobe,
      ...patch,
      preset: patch.preset ?? "custom",
    });
  };

  const auditionVoiceOnPc = (customVoice?: string, customProvider?: TTSProviderId, customGeminiVoice?: string) => {
    const provider = customProvider ?? settings.ttsProvider;
    const voice = customVoice ?? settings.ttsVoice;
    const geminiVoice = customGeminiVoice ?? settings.geminiVoice;

    analyzer.ensureContext();
    analyzer.setVoiceFx(settings.voiceFx === "auto" ? "none" : settings.voiceFx);
    analyzer.setVolume(settings.masterVolume, false);

    if (!pcTtsRef.current) {
      pcTtsRef.current = new TTSQueueManager(analyzer, (speaking) => {
        setAuditioning(speaking);
        stageRef.current?.setState(speaking ? "talking" : "idle");
      });
    }
    pcTtsRef.current.stop();
    const phrase =
      isMale
        ? `Fala! Eu sou o ${displayName}. Essa é a minha voz natural em alta definição.`
        : `Oi! Eu sou a ${displayName}. Gostou da minha voz e desse look que você escolheu?`;

    pcTtsRef.current.enqueue(phrase, {
      provider,
      voice,
      geminiVoice,
      geminiApiKey: settings.apiKeys.gemini,
      language: settings.language,
      rate: activeAvatar.voiceProfile.rate,
      pitch: "+0Hz",
      voiceFx: settings.voiceFx === "auto" ? "none" : settings.voiceFx,
      volume: settings.masterVolume,
      muted: false,
      kokoroUrl: settings.kokoroUrl,
    });
    onShowToast("🔊 Tocando prévia da voz no PC...");
  };

  const triggerStageAction = (act: IdleActionCommand) => {
    stageRef.current?.triggerIdleAction(act);
    onDispatchControl({ idleAction: act });
  };

  const slotButtons: Array<{
    id: DressSlot;
    label: string;
    icon: React.ReactNode;
    accent: string;
  }> = [
    { id: "avatar", label: "Avatar", icon: <UserCircle size={22} weight="duotone" />, accent: "from-fuchsia-500 to-pink-500" },
    { id: "looks", label: "Looks", icon: <Sparkle size={22} weight="duotone" />, accent: "from-pink-500 to-rose-500" },
    { id: "top", label: "Blusa", icon: <TShirt size={22} weight="duotone" />, accent: "from-violet-500 to-purple-600" },
    { id: "bottom", label: "Baixo", icon: <Palette size={22} weight="duotone" />, accent: "from-blue-500 to-cyan-500" },
    { id: "feet", label: "Meia/Pé", icon: <Sneaker size={22} weight="duotone" />, accent: "from-cyan-500 to-teal-500" },
    { id: "hair", label: "Cabelo", icon: <Heart size={22} weight="duotone" />, accent: "from-amber-500 to-pink-500" },
    { id: "accessories", label: "Acessór.", icon: <Eyeglasses size={22} weight="duotone" />, accent: "from-emerald-500 to-cyan-500" },
    { id: "voice", label: "Voz HD", icon: <Waveform size={22} weight="duotone" />, accent: "from-indigo-500 to-cyan-400" },
  ];

  const renderColorRow = (
    title: string,
    selectedHex: string,
    onSelect: (hex: string) => void,
    allowOriginal = true,
  ) => (
    <div className="space-y-2 rounded-2xl border border-white/10 bg-black/30 p-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">{title}</span>
        <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-300">
          <span>Cor livre</span>
          <input
            type="color"
            aria-label={title}
            value={selectedHex || "#EC4899"}
            onChange={(e) => onSelect(e.target.value)}
            className="h-6 w-7 cursor-pointer rounded border border-white/25 bg-transparent"
          />
        </label>
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {WARDROBE_COLOR_SWATCHES.filter((s) => allowOriginal || s.hex !== "").map((sw) => {
          const active = selectedHex === sw.hex;
          return (
            <button
              key={`${title}-${sw.label}`}
              type="button"
              title={sw.label}
              onClick={() => onSelect(sw.hex)}
              className={`group relative flex h-9 items-center justify-center rounded-xl border transition active:scale-95 ${
                active
                  ? "border-white ring-2 ring-pink-400/70"
                  : "border-white/15 hover:border-white/40"
              }`}
              style={{
                background: sw.hex
                  ? sw.hex
                  : "linear-gradient(135deg, #334155 25%, #0f172a 75%)",
              }}
            >
              {!sw.hex && <span className="text-[9px] font-bold text-white">ORIG</span>}
              {active && sw.hex && (
                <Check
                  size={14}
                  weight="bold"
                  className={sw.hex === "#F8FAFC" || sw.hex === "#FDE047" ? "text-zinc-950" : "text-white"}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderPatternRow = () => (
    <div className="space-y-2 rounded-2xl border border-white/10 bg-black/30 p-3">
      <span className="block text-[11px] font-mono uppercase tracking-wider text-zinc-400">
        Estampa / Tecido
      </span>
      <div className="grid grid-cols-3 gap-1.5">
        {PATTERN_OPTIONS.map((pat) => {
          const active = settings.wardrobe.pattern === pat.id;
          return (
            <button
              key={pat.id}
              type="button"
              data-testid={`pc-pattern-${pat.id}`}
              onClick={() => updateWardrobe({ pattern: pat.id as GarmentPattern })}
              className={`min-h-[36px] rounded-xl border px-2 text-xs font-medium transition ${
                active
                  ? "border-pink-400 bg-pink-500/25 text-pink-100"
                  : "border-white/10 bg-white/[0.04] text-zinc-300 hover:border-white/25"
              }`}
            >
              {pat.label["pt-BR"]}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div
      data-testid="pc-dressup-studio"
      className="grid grid-cols-1 gap-4 lg:grid-cols-[94px_minmax(340px,1.15fr)_minmax(340px,1fr)]"
    >
      {/* LEFT VERTICAL DRESS-UP ICON RAIL (Dress-Up Game Style) */}
      <aside className="flex gap-2 overflow-x-auto rounded-3xl border border-white/10 bg-gradient-to-b from-[#131126] via-[#0E111A] to-[#131126] p-2.5 lg:flex-col lg:overflow-x-visible">
        {slotButtons.map((btn) => {
          const active = slot === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              data-testid={`dress-slot-${btn.id}`}
              onClick={() => setSlot(btn.id)}
              className={`flex min-w-[72px] flex-col items-center justify-center gap-1 rounded-2xl border p-2 text-center transition active:scale-95 lg:min-w-0 ${
                active
                  ? `border-white/50 bg-gradient-to-br ${btn.accent} text-white shadow-lg shadow-pink-500/20`
                  : "border-white/10 bg-white/[0.04] text-zinc-300 hover:border-white/25 hover:bg-white/[0.08]"
              }`}
            >
              {btn.icon}
              <span className="text-[10px] font-semibold tracking-tight">{btn.label}</span>
            </button>
          );
        })}
      </aside>

      {/* CENTER LIVE 3D CHARACTER MANNEQUIN STAGE (Right next to clothes & colors!) */}
      <section className="relative flex min-h-[540px] flex-col overflow-hidden rounded-3xl border border-pink-400/25 bg-[#070811] shadow-2xl lg:min-h-[650px]">
        {/* Stage Header Pills */}
        <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-wrap items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/15 bg-black/70 px-3 py-1.5 backdrop-blur-md">
            <span className="h-2.5 w-2.5 rounded-full bg-pink-400" />
            <span data-testid="studio-avatar-name" className="text-xs font-semibold text-white">
              {displayName}
            </span>
            <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-[10px] text-zinc-300">
              {isMale ? "Masculino" : "Feminino"}
            </span>
          </div>

          <button
            type="button"
            data-testid="pc-toggle-3d-btn"
            onClick={() => setPreview3dOn((v) => !v)}
            className="pointer-events-auto flex min-h-[34px] items-center gap-1.5 rounded-full border border-white/15 bg-black/70 px-3 text-[11px] font-medium text-zinc-200 backdrop-blur-md hover:border-pink-400/50"
          >
            {preview3dOn ? <Pause size={13} /> : <Play size={13} />}
            <span>{preview3dOn ? "Pausar 3D no PC" : "Mostrar 3D no PC"}</span>
          </button>
        </div>

        {/* Live 3D Stage */}
        <div className="relative flex-1">
          {preview3dOn ? (
            <VrmStage
              ref={stageRef}
              avatarUrl={activeAvatar.url}
              analyzer={analyzer}
              state={auditioning ? "talking" : "idle"}
              appearance={settings.appearance}
              wardrobe={settings.wardrobe}
              idleLife={{ ...settings.idleLife, trackingMode: "off" }}
              lowPowerGraphics={false}
              musicReactive={false}
              hologram={STUDIO_HOLOGRAM_OFF}
              onSingleTap={() => {}}
              onDoubleTap={() => {}}
              onAvatarError={(msg) => onShowToast(msg)}
              onAvatarReady={() => {
                stageRef.current?.setEmotion("neutral");
              }}
            />
          ) : (
            <div className="flex h-full min-h-[520px] flex-col items-center justify-center gap-3 p-6 text-center text-zinc-400">
              <Sparkle size={36} className="text-pink-400" weight="duotone" />
              <p className="text-sm font-medium text-zinc-200">Prévia 3D pausada (modo economia GPU)</p>
              <p className="max-w-xs text-xs">
                Todas as mudanças de roupa, cor e voz continuam sendo enviadas ao celular normalmente.
              </p>
              <button
                type="button"
                onClick={() => setPreview3dOn(true)}
                className="rounded-xl bg-pink-500 px-4 py-2 text-xs font-semibold text-white"
              >
                Reativar Prévia 3D
              </button>
            </div>
          )}
        </div>

        {/* Stage Bottom Quick Framing & Pose Bar */}
        <div className="z-20 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#0B0D16]/95 px-3 py-2.5">
          <div className="flex items-center gap-1">
            {(
              [
                { id: "full-body", label: "Corpo Inteiro" },
                { id: "medium", label: "Blusa / Cintura" },
                { id: "closeup", label: "Rosto" },
              ] as Array<{ id: CameraFraming; label: string }>
            ).map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => onDispatchControl({ cameraFraming: cam.id })}
                className={`min-h-[32px] rounded-lg px-2.5 text-[11px] font-medium transition ${
                  settings.appearance.cameraFraming === cam.id
                    ? "bg-pink-500 text-white"
                    : "bg-white/5 text-zinc-300 hover:bg-white/10"
                }`}
              >
                {cam.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => triggerStageAction("wave")}
              className="min-h-[32px] rounded-lg border border-white/10 bg-white/5 px-2.5 text-[11px] text-zinc-200 hover:border-pink-400/40"
            >
              Acenar
            </button>
            <button
              type="button"
              onClick={() => triggerStageAction("roam")}
              className="min-h-[32px] rounded-lg border border-white/10 bg-white/5 px-2.5 text-[11px] text-zinc-200 hover:border-cyan-400/40"
            >
              Andar
            </button>
            <button
              type="button"
              onClick={() => triggerStageAction("sleep")}
              className="flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 text-[11px] text-indigo-200"
            >
              <Moon size={12} /> Zzz
            </button>
            <button
              type="button"
              onClick={() => triggerStageAction("wake")}
              className="flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 text-[11px] text-emerald-200"
            >
              <Sun size={12} /> Acordar
            </button>
          </div>
        </div>
      </section>

      {/* RIGHT CATEGORY GARMENT, COLOR & VOICE PANEL */}
      <section className="flex max-h-[680px] flex-col gap-3 overflow-y-auto rounded-3xl border border-white/10 bg-[#0D1019] p-4 thin-scroll">
        {/* Always-Visible Modesty Protection Badge */}
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-200">
          <ShieldCheck size={16} weight="duotone" className="shrink-0" />
          <span>
            {isMale
              ? "Regra de vestuário ativa: Kael pode ficar de cueca boxer, mas nunca sem roupa."
              : "Regra de vestuário ativa: pode tirar peças até sutiã e calcinha, mas nunca sem roupa."}
          </span>
        </div>

        {/* SLOT: AVATAR & CUSTOM NAME */}
        {slot === "avatar" && (
          <div className="space-y-4">
            <div className="space-y-2 rounded-2xl border border-pink-400/25 bg-pink-500/[0.05] p-3">
              <label htmlFor="companion-name-input" className="block text-xs font-semibold text-pink-200">
                Nome da sua Avatar Principal
              </label>
              <div className="flex gap-2">
                <input
                  id="companion-name-input"
                  data-testid="pc-companion-name-input"
                  type="text"
                  maxLength={28}
                  value={settings.companionName}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, companionName: e.target.value })
                  }
                  placeholder="Ex.: Lyra, Luna, Yuki..."
                  className="min-h-[40px] flex-1 rounded-xl border border-white/15 bg-black/50 px-3 text-sm text-white outline-none focus:border-pink-400"
                />
                <button
                  type="button"
                  onClick={() =>
                    onDispatchControl(
                      { companionName: settings.companionName || "Lyra" },
                      `Nome → ${settings.companionName || "Lyra"}`,
                    )
                  }
                  className="rounded-xl bg-pink-500 px-3 text-xs font-semibold text-white"
                >
                  Salvar
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-mono uppercase tracking-wider text-zinc-400">
                Personagens Disponíveis (6 VRM)
              </span>
              <div className="grid grid-cols-2 gap-2">
                {BUILTIN_AVATARS.map((av) => {
                  const selected = settings.avatarId === av.id;
                  return (
                    <button
                      key={av.id}
                      type="button"
                      data-testid={`pc-avatar-${av.id}`}
                      onClick={() => onDispatchControl({ avatarId: av.id }, `Personagem → ${av.name}`)}
                      className={`rounded-2xl border p-3 text-left transition ${
                        selected
                          ? "border-pink-400 bg-pink-500/20 text-white"
                          : "border-white/10 bg-white/[0.03] text-zinc-200 hover:border-white/25"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold">
                          {av.id === "nova" ? settings.companionName || av.name : av.name}
                        </span>
                        <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px]">
                          {av.gender === "male" ? "M" : "F"} • {av.sizeLabel}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[10px] text-zinc-400">
                        {av.subtitle["pt-BR"]}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-mono uppercase tracking-wider text-zinc-400">
                Personalidade
              </span>
              <div className="grid grid-cols-1 gap-1.5">
                {PERSONA_LIST.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onDispatchControl({ personaId: p.id }, `Persona → ${p.name}`)}
                    className={`flex min-h-[40px] items-center justify-between rounded-xl border px-3 text-xs font-medium ${
                      settings.personaId === p.id
                        ? "border-cyan-400 bg-cyan-500/20 text-cyan-100"
                        : "border-white/10 bg-black/30 text-zinc-300"
                    }`}
                  >
                    <span>{p.name}</span>
                    <span className="text-[10px] text-zinc-400">{p.archetype["pt-BR"]}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* SLOT: LOOKS PRONTOS */}
        {slot === "looks" && (
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-white">Looks Prontos (1 Clique)</h2>
            <div className="grid grid-cols-2 gap-2">
              {OUTFIT_PRESETS.map((p) => {
                const active = settings.wardrobe.preset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    data-testid={`wardrobe-preset-${p.id}`}
                    onClick={() => onWardrobeChange(applyWardrobePreset(settings.wardrobe, p.id))}
                    className={`flex min-h-[64px] flex-col justify-between rounded-2xl border p-3 text-left transition active:scale-[0.98] ${
                      active
                        ? "border-pink-400 bg-pink-500/20 text-white shadow-md shadow-pink-500/15"
                        : "border-white/10 bg-white/[0.03] text-zinc-200 hover:border-white/25"
                    }`}
                  >
                    <span className="flex items-center gap-2 text-xs font-semibold">
                      <span
                        className="h-3 w-3 rounded-full border border-white/30"
                        style={{ backgroundColor: p.swatch }}
                      />
                      {p.label["pt-BR"]}
                    </span>
                    <span className="line-clamp-2 text-[10px] text-zinc-400">
                      {p.hint["pt-BR"]}
                    </span>
                  </button>
                );
              })}
            </div>
            {renderPatternRow()}
          </div>
        )}

        {/* SLOT: BLUSA / TOP */}
        {slot === "top" && (
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-white">Blusa / Parte de Cima</h2>
            <div className="grid grid-cols-2 gap-2">
              {TOP_STYLE_OPTIONS.map((opt) => {
                const active = settings.wardrobe.topStyle === opt.id;
                const label = isMale && opt.maleLabel ? opt.maleLabel["pt-BR"] : opt.label["pt-BR"];
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`pc-top-${opt.id}`}
                    onClick={() => updateWardrobe({ topStyle: opt.id })}
                    className={`flex min-h-[48px] flex-col items-start justify-center rounded-2xl border px-3 py-2 text-left text-xs font-semibold transition ${
                      active
                        ? "border-pink-400 bg-pink-500/25 text-white"
                        : opt.id === "underwear"
                          ? "border-rose-400/30 bg-rose-500/10 text-rose-200 hover:border-rose-400/60"
                          : "border-white/10 bg-white/[0.03] text-zinc-200 hover:border-white/25"
                    }`}
                  >
                    <span>{label}</span>
                    {opt.badge && (
                      <span className="mt-0.5 text-[10px] font-normal text-rose-300">
                        {opt.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {renderColorRow("Cor da Blusa / Top", settings.wardrobe.topColor, (hex) =>
              updateWardrobe({ topColor: hex }),
            )}
            {renderPatternRow()}
          </div>
        )}

        {/* SLOT: CALÇA / SAIA / SHORT */}
        {slot === "bottom" && (
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-white">Saia, Calça & Short</h2>
            <div className="grid grid-cols-2 gap-2">
              {BOTTOM_STYLE_OPTIONS.map((opt) => {
                const active = settings.wardrobe.bottomStyle === opt.id;
                const label = isMale && opt.maleLabel ? opt.maleLabel["pt-BR"] : opt.label["pt-BR"];
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`pc-bottom-${opt.id}`}
                    onClick={() => updateWardrobe({ bottomStyle: opt.id })}
                    className={`flex min-h-[48px] flex-col items-start justify-center rounded-2xl border px-3 py-2 text-left text-xs font-semibold transition ${
                      active
                        ? "border-cyan-400 bg-cyan-500/25 text-white"
                        : opt.id === "underwear"
                          ? "border-rose-400/30 bg-rose-500/10 text-rose-200 hover:border-rose-400/60"
                          : "border-white/10 bg-white/[0.03] text-zinc-200 hover:border-white/25"
                    }`}
                  >
                    <span>{label}</span>
                    {opt.badge && (
                      <span className="mt-0.5 text-[10px] font-normal text-cyan-200">
                        {opt.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {renderColorRow("Cor da Saia / Calça / Short", settings.wardrobe.bottomColor, (hex) =>
              updateWardrobe({ bottomColor: hex }),
            )}
            {renderPatternRow()}
          </div>
        )}

        {/* SLOT: MEIAS & SAPATOS */}
        {slot === "feet" && (
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-white">Meias & Calçados</h2>
            <div className="space-y-2 rounded-2xl border border-white/10 bg-black/30 p-3">
              <span className="block text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                Meias / Meia-Calça
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {SOCKS_STYLE_OPTIONS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    data-testid={`pc-socks-${s.id}`}
                    onClick={() => updateWardrobe({ socksStyle: s.id })}
                    className={`min-h-[38px] rounded-xl border px-2.5 text-xs font-medium ${
                      settings.wardrobe.socksStyle === s.id
                        ? "border-violet-400 bg-violet-500/25 text-white"
                        : "border-white/10 bg-white/[0.04] text-zinc-300"
                    }`}
                  >
                    {s.label["pt-BR"]}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 rounded-2xl border border-white/10 bg-black/30 p-3">
              <span className="block text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                Calçados (Colocar ou Tirar)
              </span>
              <div className="grid grid-cols-2 gap-2">
                {SHOES_STYLE_OPTIONS.map((sh) => (
                  <button
                    key={sh.id}
                    type="button"
                    data-testid={`pc-shoes-${sh.id}`}
                    onClick={() => updateWardrobe({ shoesStyle: sh.id })}
                    className={`min-h-[42px] rounded-xl border px-3 text-xs font-semibold ${
                      settings.wardrobe.shoesStyle === sh.id
                        ? "border-amber-400 bg-amber-500/25 text-white"
                        : "border-white/10 bg-white/[0.04] text-zinc-300"
                    }`}
                  >
                    {sh.label["pt-BR"]}
                  </button>
                ))}
              </div>
            </div>

            {renderColorRow("Cor das Meias", settings.wardrobe.socksColor, (hex) =>
              updateWardrobe({ socksColor: hex || "#0F172A" }),
              false,
            )}
            {renderColorRow("Cor dos Sapatos", settings.wardrobe.shoesColor, (hex) =>
              updateWardrobe({ shoesColor: hex }),
            )}
          </div>
        )}

        {/* SLOT: CABELO & ROUPA ÍNTIMA BASE */}
        {slot === "hair" && (
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-white">Cabelo & Conjunto Íntimo Base</h2>
            {renderColorRow("Cor do Cabelo", settings.wardrobe.hairColor, (hex) =>
              updateWardrobe({ hairColor: hex }),
            )}
            {renderColorRow(
              isMale ? "Cor da Cueca Boxer (Fixa)" : "Cor do Sutiã & Calcinha (Fixo)",
              settings.wardrobe.underwearColor,
              (hex) => updateWardrobe({ underwearColor: hex || "#18181B" }),
              false,
            )}
            {renderColorRow("Cor da Aura / Acessórios", settings.wardrobe.accentColor, (hex) =>
              updateWardrobe({ accentColor: hex || "#EC4899" }),
              false,
            )}
          </div>
        )}

        {/* SLOT: ACESSÓRIOS 3D */}
        {slot === "accessories" && (
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-white">Acessórios 3D & Cenário</h2>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { key: "hairBow", label: "Laço / Tiara", icon: <Heart size={16} /> },
                  { key: "glasses", label: "Óculos Fashion", icon: <Eyeglasses size={16} /> },
                  { key: "choker", label: "Choker / Colar", icon: <Sparkle size={16} /> },
                  { key: "backpack", label: "Mochila 3D", icon: <Backpack size={16} /> },
                  { key: "catHeadset", label: "Headset Gato", icon: <Headphones size={16} /> },
                  { key: "cyberVisor", label: "Visor Cyber", icon: <Sparkle size={16} /> },
                  { key: "holoWings", label: "Asas Holo 3D", icon: <Sparkle size={16} /> },
                  { key: "holoCubes", label: "Cubos Holo", icon: <Cube size={16} /> },
                  { key: "capsuleFrame", label: "Cápsula LED", icon: <Sparkle size={16} /> },
                  { key: "orbMode", label: "Orbe Energia", icon: <Sparkle size={16} /> },
                ] as const
              ).map((acc) => {
                const on = Boolean(settings.wardrobe[acc.key]);
                return (
                  <button
                    key={acc.key}
                    type="button"
                    data-testid={`pc-acc-${acc.key}`}
                    onClick={() => updateWardrobe({ [acc.key]: !on })}
                    className={`flex min-h-[46px] items-center gap-2 rounded-2xl border px-3 text-xs font-semibold transition ${
                      on
                        ? "border-pink-400 bg-pink-500/25 text-white"
                        : "border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/25"
                    }`}
                  >
                    {acc.icon}
                    <span>{acc.label}</span>
                  </button>
                );
              })}
            </div>
            {renderColorRow("Cor dos Acessórios", settings.wardrobe.accentColor, (hex) =>
              updateWardrobe({ accentColor: hex || "#EC4899" }),
              false,
            )}
          </div>
        )}

        {/* SLOT: VOZES HD (STUDIO QUALITY!) */}
        {slot === "voice" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">Vozes HD Naturais</h2>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  data-testid="pc-audition-voice-btn"
                  onClick={() => auditionVoiceOnPc()}
                  className="flex min-h-[34px] items-center gap-1 rounded-xl bg-pink-500 px-3 text-[11px] font-semibold text-white"
                >
                  <SpeakerHigh size={14} weight="bold" />
                  <span>Ouvir no PC</span>
                </button>
                <button
                  type="button"
                  data-testid="pc-test-voice-btn"
                  onClick={onApplyAndTestPhoneVoice}
                  className="flex min-h-[34px] items-center gap-1 rounded-xl bg-cyan-400 px-3 text-[11px] font-semibold text-zinc-950"
                >
                  <SpeakerHigh size={14} weight="bold" />
                  <span>Testar Celular</span>
                </button>
              </div>
            </div>

            {/* Motor TTS */}
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: "edge", label: "Neural HD 96k", sub: "Grátis • Sem chave" },
                  { id: "gemini", label: "Gemini Studio", sub: "Ultra-Humana • Grátis" },
                  { id: "kokoro", label: "OmniVoice PC", sub: "Local :8880" },
                ] as Array<{ id: TTSProviderId; label: string; sub: string }>
              ).map((eng) => (
                <button
                  key={eng.id}
                  type="button"
                  data-testid={`pc-tts-engine-${eng.id}`}
                  onClick={() =>
                    onDispatchControl({ ttsProvider: eng.id, voiceFx: "none" }, `Motor → ${eng.label}`)
                  }
                  className={`flex flex-col items-start rounded-xl border p-2 text-left transition ${
                    settings.ttsProvider === eng.id
                      ? "border-emerald-400 bg-emerald-500/20 text-emerald-100"
                      : "border-white/10 bg-black/30 text-zinc-300"
                  }`}
                >
                  <span className="text-[11px] font-semibold">{eng.label}</span>
                  <span className="text-[9px] text-zinc-400">{eng.sub}</span>
                </button>
              ))}
            </div>

            {/* Gemini Studio Voices + Free Key input */}
            {settings.ttsProvider === "gemini" && (
              <div className="space-y-2 rounded-2xl border border-emerald-400/30 bg-emerald-500/[0.06] p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-200">
                  <Key size={14} />
                  <span>Chave Grátis Google AI Studio (Gemini 2.5 Studio Voice)</span>
                </div>
                <input
                  type="password"
                  value={settings.apiKeys.gemini}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      apiKeys: { ...settings.apiKeys, gemini: e.target.value },
                    })
                  }
                  placeholder="Cole sua Gemini API Key grátis (aistudio.google.com/apikey)"
                  className="min-h-[38px] w-full rounded-xl border border-white/15 bg-black/50 px-3 text-xs text-white outline-none focus:border-emerald-400"
                />
                <div className="grid grid-cols-1 gap-1.5">
                  {GEMINI_STUDIO_VOICES.map((gv) => (
                    <button
                      key={gv.id}
                      type="button"
                      onClick={() => {
                        onDispatchControl({ geminiVoice: gv.id, ttsProvider: "gemini", voiceFx: "none" }, `Voz Studio → ${gv.id}`);
                        auditionVoiceOnPc(undefined, "gemini", gv.id);
                      }}
                      className={`flex min-h-[40px] items-center justify-between rounded-xl border px-3 text-left text-xs ${
                        settings.geminiVoice === gv.id
                          ? "border-emerald-400 bg-emerald-500/20 text-white"
                          : "border-white/10 bg-black/30 text-zinc-300"
                      }`}
                    >
                      <span>{gv.label}</span>
                      <span className="font-mono text-[10px] text-zinc-400">{gv.gender}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Neural HD 96k Voices */}
            <div className="space-y-1.5">
              <span className="block text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                Vozes Neurais 96kbps (Clique para aplicar e ouvir)
              </span>
              {EDGE_VOICES["pt-BR"].map((v) => {
                const selected = settings.ttsVoice === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    data-testid={`pc-voice-${v.id}`}
                    onClick={() => {
                      onDispatchControl({ ttsVoice: v.id, voiceFx: "none" }, `Voz → ${v.label}`);
                      auditionVoiceOnPc(v.id);
                    }}
                    className={`flex min-h-[46px] w-full items-center justify-between rounded-xl border px-3 py-1.5 text-left transition ${
                      selected
                        ? "border-cyan-400 bg-cyan-500/20 text-white"
                        : "border-white/10 bg-black/35 text-zinc-300 hover:border-white/25"
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="block truncate text-xs font-semibold">{v.label}</span>
                      <span className="block truncate text-[10px] text-zinc-400">{v.hint}</span>
                    </div>
                    <span className="ml-2 shrink-0 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px]">
                      {v.gender}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Optional Voice Filter (Default: Natural Clean) */}
            <div className="space-y-1.5 rounded-2xl border border-white/10 bg-black/30 p-3">
              <span className="block text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                Filtro de Voz (Padrão: Natural Estúdio)
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {VOICE_FX_OPTIONS.slice(0, 4).map((fx) => (
                  <button
                    key={fx.id}
                    type="button"
                    onClick={() => onDispatchControl({ voiceFx: fx.id as VoiceFxMode })}
                    className={`min-h-[34px] rounded-xl border px-2 text-[11px] font-medium ${
                      settings.voiceFx === fx.id
                        ? "border-pink-400 bg-pink-500/20 text-pink-100"
                        : "border-white/10 bg-white/[0.04] text-zinc-300"
                    }`}
                  >
                    {fx.label["pt-BR"]}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
