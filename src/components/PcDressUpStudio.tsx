"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Armchair,
  Backpack,
  Bed,
  Check,
  Cube,
  Desktop,
  Dress,
  Eyeglasses,
  Handbag,
  Headphones,
  Heart,
  Key,
  LinkSimple,
  Moon,
  Palette,
  Pause,
  Play,
  Sparkle,
  SpeakerHigh,
  Stack,
  Sun,
  Trash,
  TShirt,
  UploadSimple,
  UserCircle,
  Waveform,
} from "@phosphor-icons/react";
import type {
  AvatarEntry,
  CameraFraming,
  CompanionControlCommand,
  CompanionSettings,
  HologramConfig,
  IdleActionCommand,
  PcLayerPreviewMode,
  TTSProviderId,
  VoiceFxMode,
  WardrobeConfig,
} from "@/types/companion";
import { ASSISTANT_NAME_IDEAS, VOICE_FX_OPTIONS } from "@/lib/avatars";
import { EDGE_VOICES, GEMINI_STUDIO_VOICES, PERSONA_LIST } from "@/lib/personas";
import { AudioLipSyncAnalyzer } from "@/lib/lip-sync";
import { TTSQueueManager } from "@/lib/tts-queue";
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
import { VrmStage, type VrmStageHandle } from "./VrmStage";

type StudioSlot = "avatar" | "clothes" | "hair" | "colors" | "accessories" | "voice";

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
  avatars: AvatarEntry[];
  activeAvatar: AvatarEntry;
  onUpdateSettings: (next: CompanionSettings) => void;
  onDispatchControl: (cmd: CompanionControlCommand, label?: string) => void;
  onWardrobeChange: (next: WardrobeConfig) => void;
  onUploadVrm: (file: File) => void;
  onAddRemoteVrmUrl: (name: string, url: string) => void;
  onDeleteCustomAvatar: (id: string) => void;
  onApplyAndTestPhoneVoice: () => void;
  onShowToast: (msg: string) => void;
}

export function PcDressUpStudio({
  settings,
  avatars,
  activeAvatar,
  onUpdateSettings,
  onDispatchControl,
  onWardrobeChange,
  onUploadVrm,
  onAddRemoteVrmUrl,
  onDeleteCustomAvatar,
  onApplyAndTestPhoneVoice,
  onShowToast,
}: PcDressUpStudioProps) {
  const [slot, setSlot] = useState<StudioSlot>("avatar");
  const [preview3dOn, setPreview3dOn] = useState(true);
  // PC-ONLY local layer inspection mode (NEVER persisted in settings or synced to mobile!)
  const [pcLayerMode, setPcLayerMode] = useState<PcLayerPreviewMode>("dressed");
  const [auditioning, setAuditioning] = useState(false);
  const [urlFormOpen, setUrlFormOpen] = useState(false);
  const [remoteName, setRemoteName] = useState("");
  const [remoteUrl, setRemoteUrl] = useState("");

  const stageRef = useRef<VrmStageHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const analyzer = useMemo(() => new AudioLipSyncAnalyzer(), []);
  const pcTtsRef = useRef<TTSQueueManager | null>(null);

  useEffect(() => {
    return () => {
      pcTtsRef.current?.stop();
      analyzer.dispose();
    };
  }, [analyzer]);

  const isMale = activeAvatar.gender === "male";
  const isOrb = activeAvatar.gender === "orb" || Boolean(activeAvatar.isOrb);
  const isFashionDoll = Boolean(activeAvatar.isFashionDoll) || activeAvatar.url === "procedural://fashion-doll";
  const displayName =
    activeAvatar.id === "hikari" ? settings.companionName || activeAvatar.name : activeAvatar.name;

  const updateWardrobe = (patch: Partial<WardrobeConfig>) => {
    onWardrobeChange({
      ...settings.wardrobe,
      ...patch,
      preset: patch.preset ?? "custom",
    });
  };

  const updatePiece = (
    patch: Parameters<typeof setWardrobePiece>[1],
  ) => {
    if (pcLayerMode !== "dressed") {
      setPcLayerMode("dressed");
    }
    onWardrobeChange(setWardrobePiece(settings.wardrobe, patch));
  };

  const auditionVoiceOnPc = (
    customVoice?: string,
    customProvider?: TTSProviderId,
    customGeminiVoice?: string,
  ) => {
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
    const phrase = isMale
      ? `Fala! Eu sou o ${displayName}. Essa é a minha voz natural em alta definição.`
      : isOrb
        ? `Núcleo ${displayName} online em modo Orbe de Energia.`
        : `Oi! Eu sou a ${displayName}, sua assistente pessoal. Gostou da minha voz e desse visual?`;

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
    id: StudioSlot;
    label: string;
    icon: React.ReactNode;
    accent: string;
  }> = [
    {
      id: "avatar",
      label: "Avatar",
      icon: <UserCircle size={22} weight="duotone" />,
      accent: "from-cyan-500 to-blue-600",
    },
    {
      id: "clothes",
      label: "Roupas",
      icon: <TShirt size={22} weight="duotone" />,
      accent: "from-fuchsia-500 to-pink-500",
    },
    {
      id: "hair",
      label: "Cabelo",
      icon: <Heart size={22} weight="duotone" />,
      accent: "from-pink-500 to-rose-500",
    },
    {
      id: "colors",
      label: "Cores",
      icon: <Palette size={22} weight="duotone" />,
      accent: "from-violet-500 to-purple-600",
    },
    {
      id: "accessories",
      label: "Acessór.",
      icon: <Eyeglasses size={22} weight="duotone" />,
      accent: "from-emerald-500 to-cyan-500",
    },
    {
      id: "voice",
      label: "Voz HD",
      icon: <Waveform size={22} weight="duotone" />,
      accent: "from-indigo-500 to-cyan-400",
    },
  ];

  const renderColorRow = (
    title: string,
    selectedHex: string,
    onSelect: (hex: string) => void,
    allowOriginal = true,
  ) => (
    <div className="space-y-2 rounded-2xl border border-white/10 bg-black/30 p-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
          {title}
        </span>
        <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-300">
          <span>Cor livre</span>
          <input
            type="color"
            aria-label={title}
            value={selectedHex || "#38BDF8"}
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
                  ? "border-white ring-2 ring-cyan-400/70"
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
                  className={
                    sw.hex === "#F8FAFC" || sw.hex === "#FDE68A" ? "text-zinc-950" : "text-white"
                  }
                />
              )}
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
      {/* LEFT VERTICAL STUDIO ICON RAIL */}
      <aside className="flex gap-2 overflow-x-auto rounded-3xl border border-white/10 bg-gradient-to-b from-[#0E1324] via-[#0C101A] to-[#0E1324] p-2.5 lg:flex-col lg:overflow-x-visible">
        {slotButtons.map((btn) => {
          const active = slot === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              data-testid={`dress-slot-${btn.id}`}
              onClick={() => setSlot(btn.id)}
              className={`flex min-w-[74px] flex-col items-center justify-center gap-1 rounded-2xl border p-2.5 text-center transition active:scale-95 lg:min-w-0 ${
                active
                  ? `border-white/50 bg-gradient-to-br ${btn.accent} text-white shadow-lg shadow-cyan-500/20`
                  : "border-white/10 bg-white/[0.04] text-zinc-300 hover:border-white/25 hover:bg-white/[0.08]"
              }`}
            >
              {btn.icon}
              <span className="text-[10px] font-semibold tracking-tight">{btn.label}</span>
            </button>
          );
        })}
      </aside>

      {/* CENTER LIVE 3D AVATAR STAGE */}
      <section className="relative flex h-[560px] flex-col overflow-hidden rounded-3xl border border-cyan-400/25 bg-[#070911] shadow-2xl lg:h-[680px]">
        <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-wrap items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/15 bg-black/70 px-3 py-1.5 backdrop-blur-md">
            <span className="h-2.5 w-2.5 rounded-full bg-cyan-400" />
            <span data-testid="studio-avatar-name" className="text-xs font-semibold text-white">
              {displayName}
            </span>
            <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-[10px] text-zinc-300">
              {isOrb ? "Orbe 3D" : isFashionDoll ? "Dress-Up 3D" : isMale ? "Masculino" : "Feminino"}
            </span>
            {isFashionDoll && pcLayerMode !== "dressed" && (
              <span className="rounded-full border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] text-amber-200">
                {pcLayerMode === "mannequin-structure" ? "Estrutura 3D (PC)" : "Base (PC)"}
              </span>
            )}
          </div>

          <button
            type="button"
            data-testid="pc-toggle-3d-btn"
            onClick={() => setPreview3dOn((v) => !v)}
            className="pointer-events-auto flex min-h-[34px] items-center gap-1.5 rounded-full border border-white/15 bg-black/70 px-3 text-[11px] font-medium text-zinc-200 backdrop-blur-md hover:border-cyan-400/50"
          >
            {preview3dOn ? <Pause size={13} /> : <Play size={13} />}
            <span>{preview3dOn ? "Pausar 3D no PC" : "Mostrar 3D no PC"}</span>
          </button>
        </div>

        <div className="relative flex-1">
          {preview3dOn ? (
            <VrmStage
              ref={stageRef}
              avatarUrl={activeAvatar.url}
              analyzer={analyzer}
              state={auditioning ? "talking" : "idle"}
              appearance={settings.appearance}
              wardrobe={settings.wardrobe}
              idleLife={{ ...settings.idleLife, enabled: false, trackingMode: "off" }}
              lowPowerGraphics={false}
              pcLayerPreviewMode={pcLayerMode}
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
              <Sparkle size={36} className="text-cyan-400" weight="duotone" />
              <p className="text-sm font-medium text-zinc-200">Prévia 3D pausada (economia GPU)</p>
              <p className="max-w-xs text-xs">
                Todas as mudanças continuam sendo enviadas ao celular normalmente.
              </p>
              <button
                type="button"
                onClick={() => setPreview3dOn(true)}
                className="rounded-xl bg-cyan-400 px-4 py-2 text-xs font-semibold text-zinc-950"
              >
                Reativar Prévia 3D
              </button>
            </div>
          )}
        </div>

        {/* Stage Bottom Quick Framing & 3D Mini-Life Furniture Triggers */}
        <div className="z-20 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#0B0D16]/95 px-3 py-2.5">
          <div className="flex items-center gap-1">
            {(
              [
                { id: "full-body", label: "Corpo Inteiro" },
                { id: "medium", label: "Meio Corpo" },
                { id: "closeup", label: "Rosto" },
              ] as Array<{ id: CameraFraming; label: string }>
            ).map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => onDispatchControl({ cameraFraming: cam.id })}
                className={`min-h-[32px] rounded-lg px-2.5 text-[11px] font-medium transition ${
                  settings.appearance.cameraFraming === cam.id
                    ? "bg-cyan-400 text-zinc-950 font-semibold"
                    : "bg-white/5 text-zinc-300 hover:bg-white/10"
                }`}
              >
                {cam.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              data-testid="pc-stage-sit"
              onClick={() => triggerStageAction("sit")}
              className="flex min-h-[32px] items-center gap-1 rounded-lg border border-pink-400/35 bg-pink-500/15 px-2 text-[11px] text-pink-200 hover:bg-pink-500/25"
            >
              <Armchair size={13} /> Cadeira
            </button>
            <button
              type="button"
              data-testid="pc-stage-pc"
              onClick={() => triggerStageAction("gaming_pc")}
              className="flex min-h-[32px] items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-2 text-[11px] text-cyan-100 hover:bg-cyan-500/25"
            >
              <Desktop size={13} /> PC Gamer
            </button>
            <button
              type="button"
              data-testid="pc-stage-sign"
              onClick={() => triggerStageAction("sign")}
              className="min-h-[32px] rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2 text-[11px] text-emerald-100"
            >
              💬 Plaquinha
            </button>
            <button
              type="button"
              data-testid="pc-stage-tap"
              onClick={() => triggerStageAction("tap_glass")}
              className="min-h-[32px] rounded-lg border border-amber-400/35 bg-amber-500/15 px-2 text-[11px] text-amber-100"
            >
              👆 Toc
            </button>
            <button
              type="button"
              data-testid="pc-stage-pout"
              onClick={() => triggerStageAction("pout")}
              className="min-h-[32px] rounded-lg border border-rose-400/35 bg-rose-500/15 px-2 text-[11px] text-rose-100"
            >
              😤 Brava
            </button>
            <button
              type="button"
              data-testid="pc-stage-nap"
              onClick={() => triggerStageAction("nap")}
              className="flex min-h-[32px] items-center gap-1 rounded-lg border border-violet-400/35 bg-violet-500/15 px-2 text-[11px] text-violet-200"
            >
              <Moon size={12} /> Cochilo
            </button>
            <button
              type="button"
              data-testid="pc-stage-bed"
              onClick={() => triggerStageAction("sleep")}
              className="flex min-h-[32px] items-center gap-1 rounded-lg border border-indigo-400/40 bg-indigo-500/20 px-2 text-[11px] text-indigo-100"
            >
              <Bed size={13} /> Cama
            </button>
            <button
              type="button"
              data-testid="pc-stage-roam"
              onClick={() => triggerStageAction("roam")}
              className="min-h-[32px] rounded-lg border border-white/10 bg-white/5 px-2 text-[11px] text-zinc-200 hover:border-cyan-400/40"
            >
              Andar
            </button>
            <button
              type="button"
              data-testid="pc-stage-wake"
              onClick={() => triggerStageAction("wake")}
              className="flex min-h-[32px] items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2 text-[11px] text-emerald-200"
            >
              <Sun size={12} /> Acordar
            </button>
          </div>
        </div>
      </section>

      {/* RIGHT CATEGORY CUSTOMIZATION PANEL */}
      <section className="flex max-h-[680px] flex-col gap-3 overflow-y-auto rounded-3xl border border-white/10 bg-[#0D1019] p-4 thin-scroll">
        {/* SLOT 1: AVATAR, ABBREVIATED NAME & PC-ONLY VRM UPLOAD */}
        {slot === "avatar" && (
          <div className="space-y-4">
            <div className="space-y-2.5 rounded-2xl border border-cyan-400/25 bg-cyan-500/[0.05] p-3">
              <label htmlFor="companion-name-input" className="block text-xs font-semibold text-cyan-200">
                Nome / Sigla da Assistente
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
                  placeholder="Ex.: AINE, HEAI, NYX, SCRW..."
                  className="min-h-[40px] flex-1 rounded-xl border border-white/15 bg-black/50 px-3 text-sm text-white outline-none focus:border-cyan-400"
                />
                <button
                  type="button"
                  onClick={() =>
                    onDispatchControl(
                      { companionName: settings.companionName || "AINE" },
                      `Nome → ${settings.companionName || "AINE"}`,
                    )
                  }
                  className="rounded-xl bg-cyan-400 px-3.5 text-xs font-semibold text-zinc-950"
                >
                  Salvar
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ASSISTANT_NAME_IDEAS.map((idea) => (
                  <button
                    key={idea.name}
                    type="button"
                    title={idea.hint}
                    onClick={() =>
                      onDispatchControl({ companionName: idea.name }, `Nome → ${idea.name}`)
                    }
                    className={`rounded-lg border px-2 py-1 font-mono text-[10px] transition ${
                      settings.companionName.toUpperCase() === idea.name
                        ? "border-cyan-400 bg-cyan-400/20 text-cyan-100"
                        : "border-white/10 bg-black/40 text-zinc-300 hover:border-white/25"
                    }`}
                  >
                    {idea.name}
                  </button>
                ))}
              </div>
            </div>

            {/* PC-Only Avatar Upload (.VRM file or HTTPS URL) */}
            <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.025] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-mono uppercase tracking-wider text-zinc-400">
                  Avatares ({avatars.length})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="pc-upload-vrm-btn"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex min-h-[34px] items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-2.5 text-[11px] font-semibold text-cyan-100 hover:bg-cyan-500/25"
                  >
                    <UploadSimple size={14} weight="bold" />
                    <span>Upload .VRM</span>
                  </button>
                  <button
                    type="button"
                    data-testid="pc-url-vrm-btn"
                    onClick={() => setUrlFormOpen((v) => !v)}
                    className="flex min-h-[34px] items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-2.5 text-[11px] font-medium text-zinc-200 hover:bg-white/10"
                  >
                    <LinkSimple size={14} />
                    <span>URL</span>
                  </button>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".vrm,model/gltf-binary"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onUploadVrm(file);
                    e.currentTarget.value = "";
                  }}
                />
              </div>

              {urlFormOpen && (
                <div className="space-y-2 rounded-xl border border-cyan-400/25 bg-black/40 p-2.5">
                  <input
                    type="text"
                    value={remoteName}
                    onChange={(e) => setRemoteName(e.target.value)}
                    placeholder="Nome do avatar"
                    className="min-h-[36px] w-full rounded-lg border border-white/15 bg-zinc-900 px-2.5 text-xs text-white outline-none focus:border-cyan-400"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="url"
                      value={remoteUrl}
                      onChange={(e) => setRemoteUrl(e.target.value)}
                      placeholder="https://.../avatar.vrm"
                      className="min-h-[36px] min-w-0 flex-1 rounded-lg border border-white/15 bg-zinc-900 px-2.5 text-xs text-white outline-none focus:border-cyan-400"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!remoteUrl.trim()) return;
                        onAddRemoteVrmUrl(remoteName || "Custom VRM", remoteUrl.trim());
                        setRemoteName("");
                        setRemoteUrl("");
                        setUrlFormOpen(false);
                      }}
                      className="rounded-lg bg-cyan-400 px-3 text-xs font-semibold text-zinc-950"
                    >
                      Adicionar
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                {avatars.map((av) => {
                  const selected = settings.avatarId === av.id;
                  return (
                    <div
                      key={av.id}
                      className={`relative rounded-2xl border p-2.5 transition ${
                        selected
                          ? "border-cyan-400 bg-cyan-500/20 text-white"
                          : "border-white/10 bg-black/35 text-zinc-200 hover:border-white/25"
                      }`}
                    >
                      <button
                        type="button"
                        data-testid={`pc-avatar-${av.id}`}
                        onClick={() =>
                          onDispatchControl({ avatarId: av.id }, `Personagem → ${av.name}`)
                        }
                        className="w-full text-left"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-xs font-semibold">
                            {av.id === "hikari" ? settings.companionName || av.name : av.name}
                          </span>
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] ${
                              av.isFashionDoll
                                ? "bg-pink-500/25 text-pink-200"
                                : "bg-white/10"
                            }`}
                          >
                            {av.isFashionDoll
                              ? "CAMADAS 3D"
                              : `${av.gender === "orb" ? "ORBE" : av.gender === "male" ? "M" : "F"} • ${av.sizeLabel}`}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-[10px] text-zinc-400">
                          {av.subtitle["pt-BR"]}
                        </p>
                      </button>
                      {av.isCustom && (
                        <button
                          type="button"
                          aria-label={`Remover ${av.name}`}
                          onClick={() => onDeleteCustomAvatar(av.id)}
                          className="absolute right-1.5 top-1.5 rounded-md p-1 text-zinc-400 hover:text-rose-400"
                        >
                          <Trash size={12} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-mono uppercase tracking-wider text-zinc-400">
                Personalidade da Assistente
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

        {/* SLOT 2: LAYERED PIECE-BY-PIECE DRESS-UP + PC-ONLY LAYER OVERLAP TEST */}
        {slot === "clothes" && (
          <div className="space-y-4">
            {!isFashionDoll && (
              <div className="flex flex-col gap-2 rounded-2xl border border-pink-400/40 bg-gradient-to-r from-pink-500/15 to-cyan-500/10 p-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-pink-100">
                  <Dress size={16} weight="duotone" className="text-pink-300" />
                  <span>Troca Peça por Peça Real (Vivi Doll 3D)</span>
                </div>
                <p className="text-[11px] text-zinc-300">
                  Para testar camiseta, saia, calça, shorts, vestido, meias, sapato, base e estrutura
                  3D sem sobreposição, ative a personagem <strong>Vivi Doll 3D</strong>:
                </p>
                <button
                  type="button"
                  data-testid="pc-switch-vivi-doll-btn"
                  onClick={() =>
                    onDispatchControl({ avatarId: "vivi-doll" }, "Personagem → Vivi Doll 3D")
                  }
                  className="min-h-[36px] rounded-xl bg-gradient-to-r from-pink-500 to-fuchsia-500 px-3 text-xs font-semibold text-white transition hover:brightness-110"
                >
                  Ativar Vivi Doll 3D (Camadas Reais)
                </button>
              </div>
            )}

            {/* PC-ONLY LAYER OVERLAP TEST PANEL (NEVER SYNCED TO MOBILE!) */}
            {isFashionDoll && (
              <div
                data-testid="pc-layer-test-panel"
                className="space-y-2 rounded-2xl border border-amber-400/35 bg-amber-500/[0.06] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-amber-200">
                    <Stack size={14} weight="duotone" />
                    <span>Teste de Camadas (Somente PC)</span>
                  </span>
                  <span className="rounded-full bg-amber-500/20 px-2 py-0.5 font-mono text-[9px] text-amber-200">
                    NÃO ENVIA AO CELULAR
                  </span>
                </div>
                <p className="text-[11px] text-zinc-300">
                  Inspecione sobreposição de camadas localmente no PC. O celular sempre mantém roupa ou
                  base mínima.
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: "dressed", label: "Vestida" },
                      { id: "base-only", label: "Só Base" },
                      { id: "mannequin-structure", label: "Estrutura 3D" },
                    ] as Array<{ id: PcLayerPreviewMode; label: string }>
                  ).map((modeOpt) => {
                    const active = pcLayerMode === modeOpt.id;
                    return (
                      <button
                        key={modeOpt.id}
                        type="button"
                        aria-pressed={active}
                        data-testid={`pc-layer-mode-${modeOpt.id}`}
                        onClick={() => setPcLayerMode(modeOpt.id)}
                        className={`min-h-[36px] rounded-xl border px-2 text-[11px] font-semibold transition-colors ${
                          active
                            ? "border-amber-400 bg-amber-400/25 text-white"
                            : "border-white/10 bg-black/40 text-zinc-300 hover:border-white/25"
                        }`}
                      >
                        {modeOpt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* INDEPENDENT PIECE-BY-PIECE DRESS-UP SLOTS (FOR VIVI DOLL 3D) */}
            {isFashionDoll && (
              <>
                <div className="space-y-2 rounded-2xl border border-pink-400/25 bg-pink-500/[0.05] p-3">
                  <span className="block text-xs font-mono uppercase tracking-wider text-pink-200">
                    Parte de Cima (Independente)
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {TOP_PIECE_OPTIONS.map((item) => {
                      const active =
                        settings.wardrobe.dressPiece === "none" &&
                        settings.wardrobe.topPiece === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-testid={`pc-top-piece-${item.id}`}
                          onClick={() => updatePiece({ topPiece: item.id })}
                          className={`flex min-h-[46px] flex-col items-start justify-center rounded-xl border px-2.5 py-1.5 text-left transition ${
                            active
                              ? "border-pink-400 bg-pink-500/25 text-white"
                              : "border-white/10 bg-black/40 text-zinc-200 hover:border-white/25"
                          }`}
                        >
                          <span className="text-xs font-semibold">{item.label["pt-BR"]}</span>
                          <span className="line-clamp-1 text-[10px] text-zinc-400">
                            {item.hint["pt-BR"]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2 rounded-2xl border border-cyan-400/25 bg-cyan-500/[0.04] p-3">
                  <span className="block text-xs font-mono uppercase tracking-wider text-cyan-200">
                    Parte de Baixo (Independente)
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {BOTTOM_PIECE_OPTIONS.map((item) => {
                      const active =
                        settings.wardrobe.dressPiece === "none" &&
                        settings.wardrobe.bottomPiece === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-testid={`pc-bottom-piece-${item.id}`}
                          onClick={() => updatePiece({ bottomPiece: item.id })}
                          className={`flex min-h-[46px] flex-col items-start justify-center rounded-xl border px-2.5 py-1.5 text-left transition ${
                            active
                              ? "border-cyan-400 bg-cyan-500/25 text-white"
                              : "border-white/10 bg-black/40 text-zinc-200 hover:border-white/25"
                          }`}
                        >
                          <span className="text-xs font-semibold">{item.label["pt-BR"]}</span>
                          <span className="line-clamp-1 text-[10px] text-zinc-400">
                            {item.hint["pt-BR"]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2 rounded-2xl border border-fuchsia-400/25 bg-fuchsia-500/[0.04] p-3">
                  <span className="block text-xs font-mono uppercase tracking-wider text-fuchsia-200">
                    Conjunto / Vestido
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {DRESS_PIECE_OPTIONS.map((item) => {
                      const active = settings.wardrobe.dressPiece === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-testid={`pc-dress-piece-${item.id}`}
                          onClick={() => updatePiece({ dressPiece: item.id })}
                          className={`flex min-h-[46px] flex-col items-start justify-center rounded-xl border px-2.5 py-1.5 text-left transition ${
                            active
                              ? "border-fuchsia-400 bg-fuchsia-500/25 text-white"
                              : "border-white/10 bg-black/40 text-zinc-200 hover:border-white/25"
                          }`}
                        >
                          <span className="text-xs font-semibold">{item.label["pt-BR"]}</span>
                          <span className="line-clamp-1 text-[10px] text-zinc-400">
                            {item.hint["pt-BR"]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.025] p-3">
                    <span className="block text-xs font-mono uppercase tracking-wider text-zinc-300">
                      Meias
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {SOCKS_PIECE_OPTIONS.map((item) => {
                        const active = settings.wardrobe.socksPiece === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            data-testid={`pc-socks-piece-${item.id}`}
                            onClick={() => updatePiece({ socksPiece: item.id })}
                            className={`min-h-[34px] rounded-xl border px-2.5 text-[11px] font-medium transition ${
                              active
                                ? "border-cyan-400 bg-cyan-500/25 text-white"
                                : "border-white/10 bg-black/40 text-zinc-300"
                            }`}
                          >
                            {item.label["pt-BR"]}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.025] p-3">
                    <span className="block text-xs font-mono uppercase tracking-wider text-zinc-300">
                      Calçados
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {SHOES_PIECE_OPTIONS.map((item) => {
                        const active = settings.wardrobe.shoesPiece === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            data-testid={`pc-shoes-piece-${item.id}`}
                            onClick={() => updatePiece({ shoesPiece: item.id })}
                            className={`min-h-[34px] rounded-xl border px-2.5 text-[11px] font-medium transition ${
                              active
                                ? "border-pink-400 bg-pink-500/25 text-white"
                                : "border-white/10 bg-black/40 text-zinc-300"
                            }`}
                          >
                            {item.label["pt-BR"]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* BAKED VRM CURATED STYLES */}
            {!isFashionDoll && (
              <div className="space-y-2 rounded-2xl border border-pink-400/25 bg-pink-500/[0.05] p-3">
                <span className="block text-xs font-mono uppercase tracking-wider text-pink-200">
                  Roupas & Vestidos VRM (Ajuste Limpo Sem Sobreposição)
                </span>
                <p className="text-[11px] text-zinc-400">
                  Estilos aplicados diretamente sobre o caimento original da personagem, preservando
                  dobras e sem alterar cabelo ou acessórios.
                </p>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  {OUTFIT_STYLE_OPTIONS.map((style) => {
                    const active = (settings.wardrobe.outfitStyle ?? "original") === style.id;
                    return (
                      <button
                        key={style.id}
                        type="button"
                        data-testid={`pc-outfit-${style.id}`}
                        onClick={() =>
                          onWardrobeChange(applyOutfitStyle(settings.wardrobe, style.id))
                        }
                        className={`flex min-h-[54px] flex-col items-start justify-center rounded-2xl border px-3 py-2 text-left transition ${
                          active
                            ? "border-pink-400 bg-pink-500/20 text-white"
                            : "border-white/10 bg-black/40 text-zinc-200 hover:border-white/25"
                        }`}
                      >
                        <span className="flex items-center gap-1.5 text-xs font-semibold">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/25"
                            style={{ backgroundColor: style.swatch }}
                          />
                          <span className="truncate">{style.label["pt-BR"]}</span>
                        </span>
                        <span className="mt-0.5 line-clamp-1 text-[10px] text-zinc-400">
                          {style.hint["pt-BR"]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.025] p-3">
              <span className="block text-xs font-mono uppercase tracking-wider text-cyan-300">
                Estampa / Textura do Tecido (512px HD)
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {FABRIC_PATTERN_OPTIONS.map((pat) => {
                  const active = (settings.wardrobe.fabricPattern ?? "solid") === pat.id;
                  return (
                    <button
                      key={pat.id}
                      type="button"
                      data-testid={`pc-pattern-${pat.id}`}
                      onClick={() => updateWardrobe({ fabricPattern: pat.id })}
                      className={`min-h-[38px] rounded-xl border text-xs font-medium transition ${
                        active
                          ? "border-cyan-400 bg-cyan-500/20 text-cyan-100"
                          : "border-white/10 bg-black/35 text-zinc-300 hover:border-white/25"
                      }`}
                    >
                      {pat.label["pt-BR"]}
                    </button>
                  );
                })}
              </div>
            </div>

            {renderColorRow("Cor da Parte de Cima / Vestido", settings.wardrobe.topColor, (hex) =>
              updateWardrobe({ topColor: hex }),
            )}
            {renderColorRow("Cor da Parte de Baixo / Saia", settings.wardrobe.bottomColor, (hex) =>
              updateWardrobe({ bottomColor: hex }),
            )}
            {isFashionDoll &&
              renderColorRow(
                "Cor da Camada Base",
                settings.wardrobe.baseLayerColor,
                (hex) => updateWardrobe({ baseLayerColor: hex || "#F472B6" }),
                false,
              )}
          </div>
        )}

        {/* SLOT 2: 3D HAIRSTYLES & HAIR COLOR */}
        {slot === "hair" && (
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-white">Estilos de Cabelo 3D & Cor</h2>
            <div className="grid grid-cols-1 gap-2">
              {HAIR_STYLE_OPTIONS.map((opt) => {
                const active = settings.wardrobe.hairStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`pc-hair-${opt.id}`}
                    onClick={() => updateWardrobe({ hairStyle: opt.id })}
                    className={`flex min-h-[48px] flex-col items-start justify-center rounded-2xl border px-3.5 py-2 text-left transition ${
                      active
                        ? "border-pink-400 bg-pink-500/20 text-white"
                        : "border-white/10 bg-white/[0.03] text-zinc-200 hover:border-white/25"
                    }`}
                  >
                    <span className="text-xs font-semibold">{opt.label["pt-BR"]}</span>
                    <span className="text-[10px] text-zinc-400">{opt.hint["pt-BR"]}</span>
                  </button>
                );
              })}
            </div>
            {renderColorRow("Cor do Cabelo (Independente)", settings.wardrobe.hairColor, (hex) =>
              updateWardrobe({ hairColor: hex }),
            )}
          </div>
        )}

        {/* SLOT 3: CLEAN INDEPENDENT COLOR THEMES */}
        {slot === "colors" && (
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-white">Temas & Cores Independentes</h2>
            <div className="grid grid-cols-2 gap-2">
              {OUTFIT_PRESETS.map((p) => {
                const active = settings.wardrobe.preset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    data-testid={`wardrobe-preset-${p.id}`}
                    onClick={() => onWardrobeChange(applyWardrobePreset(settings.wardrobe, p.id))}
                    className={`flex min-h-[58px] flex-col justify-between rounded-2xl border p-3 text-left transition active:scale-[0.98] ${
                      active
                        ? "border-cyan-400 bg-cyan-500/20 text-white shadow-md shadow-cyan-500/15"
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
            {renderColorRow("Parte de Cima (só esta peça)", settings.wardrobe.topColor, (hex) =>
              updateWardrobe({ topColor: hex }),
            )}
            {renderColorRow("Parte de Baixo (só esta peça)", settings.wardrobe.bottomColor, (hex) =>
              updateWardrobe({ bottomColor: hex }),
            )}
            {renderColorRow("Calçados", settings.wardrobe.shoesColor, (hex) =>
              updateWardrobe({ shoesColor: hex }),
            )}
            {renderColorRow(
              "Aura, Base LED & Móveis",
              settings.wardrobe.accentColor,
              (hex) => updateWardrobe({ accentColor: hex || "#38BDF8" }),
              false,
            )}
          </div>
        )}

        {/* SLOT 4: PRECISION 3D ACCESSORIES */}
        {slot === "accessories" && (
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-white">Acessórios 3D Calibrados</h2>
            <p className="text-[11px] text-zinc-400">
              Posicionados automaticamente pelas medidas reais de olhos, cabeça e costas de cada modelo VRM.
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { key: "handbag", label: "Bolsa Fashion 3D", icon: <Handbag size={16} /> },
                  { key: "glasses", label: "Óculos Fashion", icon: <Eyeglasses size={16} /> },
                  { key: "hairBow", label: "Laço / Tiara", icon: <Heart size={16} /> },
                  { key: "choker", label: "Choker / Colar", icon: <Sparkle size={16} /> },
                  { key: "backpack", label: "Mochila 3D", icon: <Backpack size={16} /> },
                  { key: "catHeadset", label: "Headset Gato", icon: <Headphones size={16} /> },
                  { key: "cyberVisor", label: "Visor Cyber", icon: <Sparkle size={16} /> },
                  { key: "holoWings", label: "Asas Holo 3D", icon: <Sparkle size={16} /> },
                  { key: "holoCubes", label: "Cubos Holo", icon: <Cube size={16} /> },
                  { key: "capsuleFrame", label: "Base Circular LED", icon: <Sparkle size={16} /> },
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
                        ? "border-cyan-400 bg-cyan-500/20 text-white"
                        : "border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/25"
                    }`}
                  >
                    {acc.icon}
                    <span>{acc.label}</span>
                  </button>
                );
              })}
            </div>
            {renderColorRow(
              "Cor dos Acessórios & Base",
              settings.wardrobe.accentColor,
              (hex) => updateWardrobe({ accentColor: hex || "#38BDF8" }),
              false,
            )}
          </div>
        )}

        {/* SLOT 5: HD VOICES */}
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
                    onDispatchControl(
                      { ttsProvider: eng.id, voiceFx: "none" },
                      `Motor → ${eng.label}`,
                    )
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
                        onDispatchControl(
                          { geminiVoice: gv.id, ttsProvider: "gemini", voiceFx: "none" },
                          `Voz Studio → ${gv.id}`,
                        );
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
                        ? "border-cyan-400 bg-cyan-500/20 text-cyan-100"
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
