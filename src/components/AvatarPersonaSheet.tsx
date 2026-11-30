"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowCounterClockwise,
  Camera,
  Check,
  Compass,
  LinkSimple,
  Moon,
  MusicNotes,
  PersonSimpleWalk,
  Shuffle,
  SpeakerHigh,
  Sun,
  Trash,
  UploadSimple,
  X,
} from "@phosphor-icons/react";
import type {
  AvatarAppearanceConfig,
  AvatarEntry,
  EmotionTag,
  IdleActionCommand,
  IdleLifeConfig,
  LanguageCode,
  PersonaId,
  PresenceTrackingMode,
  VoiceFxMode,
  VrmaClipId,
  WardrobeConfig,
} from "@/types/companion";
import {
  CAMERA_FRAMING_OPTIONS,
  DEFAULT_APPEARANCE,
  RIM_COLOR_PRESETS,
  STUDIO_THEME_LIST,
  VOICE_FX_OPTIONS,
} from "@/lib/avatars";
import { PERSONA_LIST } from "@/lib/personas";
import { UI_COPY } from "@/lib/i18n";
import { WardrobePanel } from "./WardrobePanel";

interface AvatarPersonaSheetProps {
  open: boolean;
  language: LanguageCode;
  avatars: AvatarEntry[];
  activeAvatarId: string;
  activePersonaId: PersonaId;
  appearance: AvatarAppearanceConfig;
  wardrobe: WardrobeConfig;
  idleLife: IdleLifeConfig;
  detectedMeshes: string[];
  voiceFx: VoiceFxMode;
  musicReactive: boolean;
  onClose: () => void;
  onSelectAvatar: (avatarId: string) => void;
  onSelectPersona: (personaId: PersonaId) => void;
  onUpdateAppearance: (next: AvatarAppearanceConfig) => void;
  onUpdateWardrobe: (next: WardrobeConfig) => void;
  onUpdateIdleLife: (next: IdleLifeConfig) => void;
  onTriggerIdleAction: (action: IdleActionCommand) => void;
  onSelectVoiceFx: (fx: VoiceFxMode) => void;
  onTestAvatarVoice: () => void;
  onPreviewEmotion: (emotion: EmotionTag) => void;
  onPreviewAction: (clip: VrmaClipId) => void;
  onRandomize: () => void;
  onUploadVrm: (file: File) => void;
  onAddRemoteVrmUrl: (name: string, url: string) => void;
  onDeleteCustomAvatar: (id: string) => void;
  onToggleMusicReactive: () => void;
  onTriggerDemoBeat: () => void;
}

const MOOD_PREVIEW_BUTTONS: Array<{
  emotion: EmotionTag;
  clip?: VrmaClipId;
  label: { "pt-BR": string; "en-US": string };
}> = [
  { emotion: "happy", clip: "clapping", label: { "pt-BR": "Feliz", "en-US": "Happy" } },
  { emotion: "sarcastic", clip: "talking", label: { "pt-BR": "Sarcástico", "en-US": "Witty" } },
  { emotion: "relaxed", clip: "relax", label: { "pt-BR": "Zen", "en-US": "Relaxed" } },
  { emotion: "surprised", clip: "surprised", label: { "pt-BR": "Surpreso", "en-US": "Surprised" } },
  { emotion: "thinking", clip: "thinking", label: { "pt-BR": "Pensando", "en-US": "Thinking" } },
];

export function AvatarPersonaSheet({
  open,
  language,
  avatars,
  activeAvatarId,
  activePersonaId,
  appearance,
  wardrobe,
  idleLife,
  detectedMeshes,
  voiceFx,
  musicReactive,
  onClose,
  onSelectAvatar,
  onSelectPersona,
  onUpdateAppearance,
  onUpdateWardrobe,
  onUpdateIdleLife,
  onTriggerIdleAction,
  onSelectVoiceFx,
  onTestAvatarVoice,
  onPreviewEmotion,
  onPreviewAction,
  onRandomize,
  onUploadVrm,
  onAddRemoteVrmUrl,
  onDeleteCustomAvatar,
  onToggleMusicReactive,
  onTriggerDemoBeat,
}: AvatarPersonaSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [urlFormOpen, setUrlFormOpen] = useState(false);
  const [remoteName, setRemoteName] = useState("");
  const [remoteUrl, setRemoteUrl] = useState("");
  const t = UI_COPY[language];

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="avatar-sheet-title"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = "";
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="m-auto w-[calc(100vw-1.5rem)] max-w-lg rounded-3xl border border-white/10 bg-[#0C0F16] p-0 text-zinc-100 shadow-2xl"
    >
      <div className="max-h-[85dvh] overflow-y-auto p-5 thin-scroll">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h1 id="avatar-sheet-title" className="text-sm font-semibold tracking-tight sm:text-base">
            {t.avatarAndPersona}
          </h1>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              data-testid="randomize-btn"
              onClick={onRandomize}
              className="flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-cyan-400/40 bg-cyan-400/15 px-3 text-xs font-medium text-cyan-200 transition active:scale-[0.97]"
            >
              <Shuffle size={15} weight="bold" />
              <span>{t.randomMode}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.labels.close}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-white/10 bg-white/5 text-zinc-300 transition active:scale-[0.97]"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Camera Framing (Full Body / Medium / Close-up) */}
        <div className="mb-5">
          <span className="mb-2 block text-xs font-mono uppercase tracking-wider text-zinc-400">
            {t.labels.framing}
          </span>
          <div className="grid grid-cols-3 gap-2">
            {CAMERA_FRAMING_OPTIONS.map((opt) => {
              const selected = appearance.cameraFraming === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`sheet-framing-${opt.id}`}
                  onClick={() =>
                    onUpdateAppearance({ ...appearance, cameraFraming: opt.id })
                  }
                  className={`flex min-h-[52px] flex-col items-center justify-center rounded-2xl border px-2 py-2 text-center transition active:scale-[0.98] ${
                    selected
                      ? "border-cyan-400/70 bg-cyan-400/15 text-cyan-200"
                      : "border-white/10 bg-white/[0.03] text-zinc-300"
                  }`}
                >
                  <span className="text-xs font-semibold">{opt.label[language]}</span>
                  <span className="mt-0.5 line-clamp-1 text-[10px] text-zinc-400">
                    {opt.hint[language]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Avatars Grid + Voice Style Badges + Upload + URL */}
        <div className="mb-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-mono uppercase tracking-wider text-zinc-400">
              VRM Avatars ({avatars.length})
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setUrlFormOpen((v) => !v)}
                className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10"
              >
                <LinkSimple size={15} />
                <span>{t.addVrmUrl}</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10 active:scale-[0.97]"
              >
                <UploadSimple size={15} />
                <span>{t.uploadVrm}</span>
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
            <div className="mb-3 space-y-2 rounded-2xl border border-cyan-400/25 bg-cyan-400/5 p-3">
              <input
                type="text"
                value={remoteName}
                onChange={(e) => setRemoteName(e.target.value)}
                placeholder={language === "pt-BR" ? "Nome do avatar" : "Avatar name"}
                className="min-h-[40px] w-full rounded-xl border border-white/15 bg-zinc-900 px-3 text-sm text-zinc-100 outline-none focus:border-cyan-400"
              />
              <div className="flex gap-2">
                <input
                  type="url"
                  value={remoteUrl}
                  onChange={(e) => setRemoteUrl(e.target.value)}
                  placeholder="https://.../avatar.vrm"
                  className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-white/15 bg-zinc-900 px-3 text-sm text-zinc-100 outline-none focus:border-cyan-400"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!remoteUrl.trim()) return;
                    onAddRemoteVrmUrl(remoteName || "Custom URL", remoteUrl.trim());
                    setRemoteName("");
                    setRemoteUrl("");
                    setUrlFormOpen(false);
                  }}
                  className="min-h-[40px] shrink-0 rounded-xl bg-cyan-400 px-3.5 text-xs font-semibold text-zinc-950"
                >
                  {t.labels.save}
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {avatars.map((avatar) => {
              const selected = avatar.id === activeAvatarId;
              const isRobot =
                avatar.voiceProfile?.fx === "robot" || avatar.voiceProfile?.fx === "cyber-ai";
              return (
                <div
                  key={avatar.id}
                  className={`flex items-center justify-between rounded-2xl border p-3 transition ${
                    selected
                      ? "border-cyan-400/60 bg-cyan-400/10"
                      : "border-white/10 bg-white/[0.03]"
                  }`}
                >
                  <button
                    type="button"
                    data-testid={`select-avatar-${avatar.id}`}
                    onClick={() => onSelectAvatar(avatar.id)}
                    className="flex min-h-[44px] min-w-0 flex-1 flex-col items-start justify-center text-left"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: avatar.accentHint }}
                      />
                      <span className="text-sm font-medium text-zinc-100">
                        {avatar.name}
                      </span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] ${
                          isRobot
                            ? "bg-emerald-400/20 text-emerald-300"
                            : "bg-white/10 text-zinc-300"
                        }`}
                      >
                        {avatar.voiceProfile?.styleLabel[language] ?? avatar.sizeLabel}
                      </span>
                    </div>
                    <span className="mt-0.5 text-xs text-zinc-400">
                      {avatar.subtitle[language]}
                    </span>
                  </button>

                  <div className="flex items-center gap-1">
                    {selected && <Check size={18} className="text-cyan-400" weight="bold" />}
                    {avatar.isCustom && (
                      <button
                        type="button"
                        aria-label={`Remove ${avatar.name}`}
                        onClick={() => onDeleteCustomAvatar(avatar.id)}
                        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-zinc-400 hover:text-rose-400"
                      >
                        <Trash size={16} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Character Voice Style & DSP Preview */}
        <div className="mb-5 space-y-2.5 rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.05] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-mono uppercase tracking-wider text-emerald-300">
              {language === "pt-BR" ? "Voz do Personagem (DSP)" : "Character Voice Style"}
            </span>
            <button
              type="button"
              data-testid="test-character-voice-btn"
              onClick={onTestAvatarVoice}
              className="flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl bg-emerald-400 px-3 text-xs font-semibold text-zinc-950 active:scale-[0.97]"
            >
              <SpeakerHigh size={15} weight="bold" />
              <span>{language === "pt-BR" ? "Testar Voz" : "Test Voice"}</span>
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {VOICE_FX_OPTIONS.map((fx) => {
              const selected = voiceFx === fx.id;
              return (
                <button
                  key={fx.id}
                  type="button"
                  data-testid={`voice-fx-${fx.id}`}
                  onClick={() => onSelectVoiceFx(fx.id)}
                  className={`min-h-[38px] rounded-xl border px-2.5 text-xs font-medium transition ${
                    selected
                      ? "border-emerald-400/70 bg-emerald-400/20 text-emerald-100"
                      : "border-white/10 bg-black/35 text-zinc-300"
                  }`}
                >
                  {fx.label[language]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Wardrobe, 3D Gear & Capsule Studio */}
        <div className="mb-5">
          <WardrobePanel
            language={language}
            gender={avatars.find((a) => a.id === activeAvatarId)?.gender ?? "female"}
            wardrobe={wardrobe}
            detectedMeshes={detectedMeshes}
            onChange={onUpdateWardrobe}
          />
        </div>

        {/* Autonomous Capsule Life + Position Tracking */}
        <div className="mb-5 space-y-3 rounded-2xl border border-cyan-400/25 bg-cyan-400/[0.04] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-mono uppercase tracking-wider text-cyan-300">
              {language === "pt-BR" ? "Vidinha Inativa & Rastreamento" : "Capsule Life & Tracking"}
            </span>
            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-zinc-200">
              <input
                type="checkbox"
                checked={idleLife.enabled}
                onChange={(e) => onUpdateIdleLife({ ...idleLife, enabled: e.target.checked })}
                className="h-4 w-4 accent-cyan-400"
              />
              <span>{language === "pt-BR" ? "Ativa" : "On"}</span>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: "camera", label: language === "pt-BR" ? "Câmera" : "Camera", icon: <Camera size={14} /> },
                { id: "sensors", label: language === "pt-BR" ? "Sensores" : "Sensors", icon: <Compass size={14} /> },
                { id: "off", label: "Off", icon: <Moon size={14} /> },
              ] as Array<{ id: PresenceTrackingMode; label: string; icon: React.ReactNode }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`studio-tracking-${opt.id}`}
                onClick={() => onUpdateIdleLife({ ...idleLife, trackingMode: opt.id })}
                className={`flex min-h-[38px] items-center justify-center gap-1 rounded-xl border text-xs font-medium ${
                  idleLife.trackingMode === opt.id
                    ? "border-cyan-400/70 bg-cyan-400/20 text-cyan-100"
                    : "border-white/10 bg-black/35 text-zinc-300"
                }`}
              >
                {opt.icon}
                <span>{opt.label}</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              data-testid="studio-action-roam"
              onClick={() => onTriggerIdleAction("roam")}
              className="flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-white/10 bg-black/40 text-xs text-cyan-200"
            >
              <PersonSimpleWalk size={15} />
              <span>{language === "pt-BR" ? "Andar" : "Walk"}</span>
            </button>
            <button
              type="button"
              data-testid="studio-action-sleep"
              onClick={() => onTriggerIdleAction("sleep")}
              className="flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-indigo-400/35 bg-indigo-500/15 text-xs text-indigo-200"
            >
              <Moon size={15} />
              <span>Dormir Zzz</span>
            </button>
            <button
              type="button"
              data-testid="studio-action-wake"
              onClick={() => onTriggerIdleAction("wake")}
              className="flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-amber-400/35 bg-amber-500/15 text-xs text-amber-200"
            >
              <Sun size={15} />
              <span>{language === "pt-BR" ? "Acordar" : "Wake"}</span>
            </button>
          </div>
        </div>

        {/* Visual Customization Studio */}
        <div className="mb-5 space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase tracking-wider text-zinc-400">
              {language === "pt-BR" ? "Personalização Visual 3D" : "3D Appearance Studio"}
            </span>
            <button
              type="button"
              onClick={() => onUpdateAppearance({ ...DEFAULT_APPEARANCE })}
              className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-zinc-400 hover:text-cyan-300"
            >
              <ArrowCounterClockwise size={13} />
              <span>Reset</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {STUDIO_THEME_LIST.map((th) => {
              const selected = appearance.studioTheme === th.id;
              return (
                <button
                  key={th.id}
                  type="button"
                  data-testid={`studio-theme-${th.id}`}
                  onClick={() =>
                    onUpdateAppearance({
                      ...appearance,
                      studioTheme: th.id,
                      rimColor: th.defaultRim,
                    })
                  }
                  className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-medium transition ${
                    selected
                      ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-200"
                      : "border-white/10 bg-black/30 text-zinc-300"
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/30"
                    style={{ backgroundColor: th.defaultRim }}
                  />
                  <span className="truncate">{th.label[language]}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-zinc-400">
              {language === "pt-BR" ? "Cor da Aura / Rim" : "Rim Glow Color"}
            </span>
            <div className="flex items-center gap-1.5">
              {RIM_COLOR_PRESETS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-label={c.label}
                  onClick={() => onUpdateAppearance({ ...appearance, rimColor: c.hex })}
                  className={`h-7 w-7 rounded-full border-2 transition ${
                    appearance.rimColor.toLowerCase() === c.hex.toLowerCase()
                      ? "scale-110 border-white"
                      : "border-transparent opacity-75 hover:opacity-100"
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <label className="block text-xs text-zinc-400">
              <div className="mb-1 flex justify-between">
                <span>{language === "pt-BR" ? "Escala" : "Scale"}</span>
                <span className="font-mono text-zinc-200">
                  {appearance.avatarScale.toFixed(2)}x
                </span>
              </div>
              <input
                type="range"
                min={0.75}
                max={1.3}
                step={0.05}
                value={appearance.avatarScale}
                onChange={(e) =>
                  onUpdateAppearance({ ...appearance, avatarScale: Number(e.target.value) })
                }
                className="w-full accent-cyan-400"
              />
            </label>

            <label className="block text-xs text-zinc-400">
              <div className="mb-1 flex justify-between">
                <span>{language === "pt-BR" ? "Altura" : "Height"}</span>
                <span className="font-mono text-zinc-200">
                  {appearance.verticalOffset.toFixed(2)}m
                </span>
              </div>
              <input
                type="range"
                min={-0.35}
                max={0.35}
                step={0.05}
                value={appearance.verticalOffset}
                onChange={(e) =>
                  onUpdateAppearance({ ...appearance, verticalOffset: Number(e.target.value) })
                }
                className="w-full accent-cyan-400"
              />
            </label>

            <label className="block text-xs text-zinc-400">
              <div className="mb-1 flex justify-between">
                <span>{language === "pt-BR" ? "Ângulo" : "Angle"}</span>
                <span className="font-mono text-zinc-200">{appearance.rotationYDeg}°</span>
              </div>
              <input
                type="range"
                min={-45}
                max={45}
                step={5}
                value={appearance.rotationYDeg}
                onChange={(e) =>
                  onUpdateAppearance({ ...appearance, rotationYDeg: Number(e.target.value) })
                }
                className="w-full accent-cyan-400"
              />
            </label>

            <label className="block text-xs text-zinc-400">
              <div className="mb-1 flex justify-between">
                <span>{language === "pt-BR" ? "Iluminação" : "Light"}</span>
                <span className="font-mono text-zinc-200">
                  {Math.round(appearance.lightIntensity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.6}
                max={1.5}
                step={0.05}
                value={appearance.lightIntensity}
                onChange={(e) =>
                  onUpdateAppearance({ ...appearance, lightIntensity: Number(e.target.value) })
                }
                className="w-full accent-cyan-400"
              />
            </label>
          </div>

          <div>
            <span className="mb-1.5 block text-[11px] text-zinc-400">
              {language === "pt-BR" ? "Testar Expressão & Pose" : "Preview Expression & Pose"}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {MOOD_PREVIEW_BUTTONS.map((m) => (
                <button
                  key={m.emotion}
                  type="button"
                  onClick={() => {
                    onPreviewEmotion(m.emotion);
                    if (m.clip) onPreviewAction(m.clip);
                  }}
                  className="min-h-[36px] rounded-xl border border-white/10 bg-black/40 px-2.5 text-xs text-zinc-200 transition hover:border-cyan-400/50 active:scale-[0.97]"
                >
                  {m.label[language]}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Personas */}
        <div className="mb-5">
          <span className="mb-2 block text-xs font-mono uppercase tracking-wider text-zinc-400">
            Personality & Gaming Presets
          </span>
          <div className="grid grid-cols-1 gap-2">
            {PERSONA_LIST.map((p) => {
              const selected = p.id === activePersonaId;
              return (
                <button
                  key={p.id}
                  type="button"
                  data-testid={`select-persona-${p.id}`}
                  onClick={() => onSelectPersona(p.id)}
                  className={`flex min-h-[52px] items-center justify-between rounded-2xl border p-3 text-left transition active:scale-[0.99] ${
                    selected
                      ? "border-cyan-400/60 bg-cyan-400/10"
                      : "border-white/10 bg-white/[0.03]"
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-zinc-100">{p.name}</span>
                      <span className="text-[11px] font-mono text-cyan-300">
                        {p.archetype[language]}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-400">{p.tagline[language]}</p>
                  </div>
                  {selected && <Check size={18} className="shrink-0 text-cyan-400" weight="bold" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Music Reactive Bonus */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
          <div className="flex items-center gap-2.5">
            <MusicNotes size={20} className={musicReactive ? "text-cyan-400" : "text-zinc-400"} />
            <div>
              <p className="text-sm font-medium text-zinc-100">{t.musicMode}</p>
              <p className="text-xs text-zinc-400">
                {language === "pt-BR"
                  ? "Sincroniza cabeça e tronco ao compasso"
                  : "Syncs head and torso to bass beat"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onTriggerDemoBeat}
              className="min-h-[44px] rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-medium text-zinc-200 transition active:scale-[0.97]"
            >
              {t.musicDemo}
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={musicReactive}
              onClick={onToggleMusicReactive}
              className={`min-h-[44px] rounded-xl px-3.5 text-xs font-semibold transition active:scale-[0.97] ${
                musicReactive
                  ? "bg-cyan-400 text-zinc-950"
                  : "border border-white/15 bg-zinc-900 text-zinc-300"
              }`}
            >
              {musicReactive ? "ON" : "OFF"}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
