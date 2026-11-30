"use client";

import { AnimatePresence, motion } from "motion/react";
import {
  ArrowsIn,
  ArrowsOut,
  BatteryCharging,
  Camera,
  ChatCircleText,
  CubeFocus,
  Desktop,
  DownloadSimple,
  EyeSlash,
  GameController,
  Microphone,
  MicrophoneSlash,
  Moon,
  MusicNotes,
  PaperPlaneTilt,
  QrCode,
  Robot,
  Shuffle,
  Sliders,
  SpeakerHigh,
  SpeakerLow,
  SpeakerSlash,
  Sun,
  Translate,
  TShirt,
} from "@phosphor-icons/react";
import type {
  AvatarEntry,
  CameraFraming,
  CompanionSettings,
  CompanionState,
  IdleActivity,
  PersonaPreset,
} from "@/types/companion";
import { CAMERA_FRAMING_OPTIONS } from "@/lib/avatars";
import { UI_COPY } from "@/lib/i18n";
import { EDGE_VOICES } from "@/lib/personas";
import type { SyncStatusState } from "@/lib/sync-client";

interface AssistantOverlayProps {
  visible: boolean;
  hydrated: boolean;
  settings: CompanionSettings;
  activeAvatar: AvatarEntry;
  activePersona: PersonaPreset;
  state: CompanionState;
  idleActivity: IdleActivity;
  isListening: boolean;
  isFullscreen: boolean;
  wakeLockActive: boolean;
  messagesCount: number;
  pendingCount: number;
  syncStatus: SyncStatusState;
  inputText: string;
  hasInstallPrompt: boolean;
  onInputChange: (val: string) => void;
  onSubmitInput: () => void;
  onHideOverlay: () => void;
  onResetActivity: () => void;
  onUpdateSettings: (next: CompanionSettings) => void;
  onSelectFraming: (framing: CameraFraming) => void;
  onVolumeDelta: (delta: number) => void;
  onToggleMute: () => void;
  onToggleGamingMode: () => void;
  onToggleBatterySaver: () => void;
  onCycleTracking: () => void;
  onToggleSleep: () => void;
  onToggleMic: () => void;
  onToggleFullscreen: () => void;
  onToggleHologram: () => void;
  onToggleMusic: () => void;
  onRandomize: () => void;
  onOpenAvatars: () => void;
  onOpenAgent: () => void;
  onOpenSync: () => void;
  onOpenChat: () => void;
  onOpenSettings: () => void;
  onTriggerInstall: () => void;
}

export function AssistantOverlay({
  visible,
  hydrated,
  settings,
  activeAvatar,
  activePersona,
  state,
  idleActivity,
  isListening,
  isFullscreen,
  wakeLockActive,
  messagesCount,
  pendingCount,
  syncStatus,
  inputText,
  hasInstallPrompt,
  onInputChange,
  onSubmitInput,
  onHideOverlay,
  onResetActivity,
  onUpdateSettings,
  onSelectFraming,
  onVolumeDelta,
  onToggleMute,
  onToggleGamingMode,
  onToggleBatterySaver,
  onCycleTracking,
  onToggleSleep,
  onToggleMic,
  onToggleFullscreen,
  onToggleHologram,
  onToggleMusic,
  onRandomize,
  onOpenAvatars,
  onOpenAgent,
  onOpenSync,
  onOpenChat,
  onOpenSettings,
  onTriggerInstall,
}: AssistantOverlayProps) {
  const t = UI_COPY[settings.language];
  const volPct = settings.muted ? 0 : Math.round(settings.masterVolume * 100);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="assistant-overlay"
          data-testid="assistant-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
          onPointerDown={onResetActivity}
          className="pointer-events-none fixed inset-0 z-20"
        >
          {/* Top Bar */}
          <header className="pointer-events-none fixed inset-x-3 top-[calc(env(safe-area-inset-top)+0.75rem)] mx-auto flex max-w-2xl items-center justify-between gap-2">
            <button
              type="button"
              onClick={onOpenAvatars}
              className="glass-surface pointer-events-auto flex min-h-[44px] min-w-0 max-w-[60%] items-center gap-2.5 rounded-full px-3.5 py-1.5 text-left transition active:scale-[0.98]"
            >
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                  state === "talking"
                    ? "bg-cyan-400 pulse-ring"
                    : state === "listening"
                      ? "bg-emerald-400 pulse-ring"
                      : state === "thinking"
                        ? "bg-amber-400 pulse-ring"
                        : "bg-cyan-400/75"
                }`}
              />
              <div className="min-w-0 leading-tight">
                <div className="flex items-center gap-1.5 whitespace-nowrap">
                  <span className="truncate text-xs font-semibold text-zinc-100">
                    {activeAvatar.id === "hikari"
                      ? settings.companionName || activeAvatar.name
                      : activeAvatar.name}
                  </span>
                  <span
                    data-testid="state-badge"
                    className="font-mono text-[10px] text-cyan-300"
                  >
                    {t.states[state]}
                  </span>
                </div>
                <p
                  title={wakeLockActive ? t.wakeLockActive : undefined}
                  className="truncate whitespace-nowrap text-[11px] text-zinc-400"
                >
                  {activePersona.archetype[settings.language]}
                </p>
              </div>
            </button>

            <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                data-testid="hologram-toggle"
                aria-label={t.hologramOn}
                title={t.hologramOn}
                onClick={onToggleHologram}
                className="glass-surface flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-cyan-300 active:scale-[0.97]"
              >
                <CubeFocus size={19} weight="duotone" />
              </button>

              <button
                type="button"
                data-testid="settings-toggle"
                aria-label={t.settings}
                title={t.settings}
                onClick={onOpenSettings}
                className="glass-surface flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-zinc-200 active:scale-[0.97]"
              >
                <Sliders size={19} />
              </button>

              <button
                type="button"
                data-testid="hide-overlay-btn"
                aria-label={t.hideHud}
                title={t.hideHud}
                onClick={onHideOverlay}
                className="glass-surface flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-zinc-400 hover:text-zinc-100 active:scale-[0.97]"
              >
                <EyeSlash size={18} />
              </button>
            </div>
          </header>

          {/* Prominent Sync PC ↔ Celular Quick Banner when overlay is tapped */}
          {hydrated && (
            <div className="pointer-events-none fixed inset-x-3 top-[calc(env(safe-area-inset-top)+4.1rem)] mx-auto flex max-w-xl items-center justify-center gap-2">
              <button
                type="button"
                data-testid="top-sync-banner"
                onClick={onOpenSync}
                className={`pointer-events-auto flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 text-xs font-medium backdrop-blur-md transition active:scale-[0.97] ${
                  syncStatus.connected
                    ? "border-emerald-400/50 bg-emerald-950/75 text-emerald-200"
                    : "border-cyan-400/40 bg-black/75 text-cyan-200 hover:border-cyan-300"
                }`}
              >
                <QrCode size={15} weight="bold" />
                <span>
                  {syncStatus.connected
                    ? `Sync PC: ${settings.sync.roomCode}`
                    : settings.sync.roomCode
                      ? `Código Sync: ${settings.sync.roomCode}`
                      : settings.language === "pt-BR"
                        ? "Sincronizar PC ↔ Celular (Código/QR)"
                        : "Sync PC ↔ Mobile (Code/QR)"}
                </span>
              </button>

              {settings.llmProvider === "demo" && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="pointer-events-auto hidden min-h-[36px] items-center rounded-full border border-white/10 bg-black/65 px-3 font-mono text-[10px] text-zinc-300 backdrop-blur-md sm:inline-flex"
                >
                  {t.providerDemoBanner}
                </button>
              )}
            </div>
          )}

          {/* Bottom Floating Thumb-Zone Command Dock */}
          <section
            aria-label="Companion controls"
            className="pointer-events-none fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] mx-auto flex max-w-xl flex-col gap-2"
          >
            {/* Row 1: Camera Framing (Full Body / Medium / Close-up) + Quick Alexa Volume */}
            <div className="pointer-events-auto flex items-center justify-between gap-2 overflow-x-auto pb-0.5 thin-scroll">
              <div className="glass-surface flex shrink-0 items-center gap-1 rounded-full p-1">
                {CAMERA_FRAMING_OPTIONS.map((opt) => {
                  const active = settings.appearance.cameraFraming === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`framing-${opt.id}`}
                      aria-pressed={active}
                      onClick={() => onSelectFraming(opt.id)}
                      className={`min-h-[36px] whitespace-nowrap rounded-full px-3 text-xs font-medium active:scale-[0.97] ${
                        active
                          ? "bg-cyan-400 text-zinc-950"
                          : "text-zinc-300 hover:text-white"
                      }`}
                    >
                      {opt.label[settings.language]}
                    </button>
                  );
                })}
              </div>

              <div className="glass-surface flex shrink-0 items-center gap-0.5 rounded-full p-1">
                <button
                  type="button"
                  data-testid="vol-down-btn"
                  aria-label="Abaixar volume"
                  onClick={() => onVolumeDelta(-0.15)}
                  className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full text-zinc-300 hover:text-white active:scale-[0.95]"
                >
                  <SpeakerLow size={16} />
                </button>
                <button
                  type="button"
                  data-testid="vol-mute-btn"
                  aria-label="Silenciar som"
                  onClick={onToggleMute}
                  className={`min-h-[36px] rounded-full px-2 font-mono text-[11px] font-medium ${
                    settings.muted ? "text-rose-400" : "text-cyan-200"
                  }`}
                >
                  {settings.muted ? <SpeakerSlash size={15} /> : `${volPct}%`}
                </button>
                <button
                  type="button"
                  data-testid="vol-up-btn"
                  aria-label="Aumentar volume"
                  onClick={() => onVolumeDelta(0.15)}
                  className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full text-zinc-300 hover:text-white active:scale-[0.95]"
                >
                  <SpeakerHigh size={16} />
                </button>
              </div>
            </div>

            {/* Row 2: Single clean horizontal flex rail */}
            <div className="pointer-events-auto flex items-center gap-1.5 overflow-x-auto pb-0.5 thin-scroll">
              <button
                type="button"
                data-testid="open-avatar-sheet"
                onClick={onOpenAvatars}
                className="glass-surface flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-zinc-200 active:scale-[0.97]"
              >
                <TShirt size={16} className="text-cyan-400" weight="duotone" />
                <span>{activeAvatar.name} / Roupas</span>
              </button>

              <button
                type="button"
                data-testid="battery-saver-toggle"
                aria-pressed={settings.batterySaverMode}
                onClick={onToggleBatterySaver}
                className={`glass-surface flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium active:scale-[0.97] ${
                  settings.batterySaverMode
                    ? "border-emerald-400/70 bg-emerald-500/25 text-emerald-200"
                    : "text-zinc-200"
                }`}
              >
                <BatteryCharging
                  size={16}
                  className={settings.batterySaverMode ? "text-emerald-300" : "text-emerald-400/80"}
                  weight={settings.batterySaverMode ? "fill" : "duotone"}
                />
                <span>{settings.batterySaverMode ? "Eco ON" : "Eco Bateria"}</span>
              </button>

              <button
                type="button"
                data-testid="tracking-toggle-btn"
                onClick={onCycleTracking}
                className={`glass-surface flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium active:scale-[0.97] ${
                  settings.idleLife.trackingMode === "camera"
                    ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
                    : settings.idleLife.trackingMode === "sensors"
                      ? "border-cyan-400/50 text-cyan-200"
                      : "text-zinc-400"
                }`}
              >
                <Camera size={16} weight="duotone" />
                <span>
                  {settings.idleLife.trackingMode === "camera"
                    ? "Câmera ON"
                    : settings.idleLife.trackingMode === "sensors"
                      ? "Track ON"
                      : "Track OFF"}
                </span>
              </button>

              <button
                type="button"
                data-testid="sleep-toggle-btn"
                onClick={onToggleSleep}
                className={`glass-surface flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium active:scale-[0.97] ${
                  idleActivity === "sleeping" || idleActivity === "napping"
                    ? "border-indigo-400/60 bg-indigo-500/20 text-indigo-200"
                    : "text-zinc-200"
                }`}
              >
                {idleActivity === "sleeping" || idleActivity === "napping" ? (
                  <Sun size={15} className="text-amber-300" />
                ) : (
                  <Moon size={15} className="text-indigo-300" />
                )}
                <span>{idleActivity === "sleeping" || idleActivity === "napping" ? "Acordar" : "Cama Zzz"}</span>
              </button>

              <button
                type="button"
                data-testid="open-agent-hub"
                onClick={onOpenAgent}
                className="glass-surface flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-zinc-200 active:scale-[0.97]"
              >
                <Robot size={16} className="text-emerald-400" weight="duotone" />
                <span>Alexa / Agenda</span>
                {pendingCount > 0 && (
                  <span className="rounded-full bg-emerald-400/20 px-1.5 py-0.5 font-mono text-[10px] text-emerald-200">
                    {pendingCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                data-testid="open-sync-sheet"
                onClick={onOpenSync}
                className={`glass-surface flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium active:scale-[0.97] ${
                  syncStatus.connected
                    ? "border-emerald-400/50 text-emerald-300"
                    : "text-cyan-200"
                }`}
              >
                <Desktop size={16} weight="duotone" />
                <span>Sync PC</span>
              </button>

              <button
                type="button"
                data-testid="gaming-mode-toggle"
                aria-pressed={settings.gamingMode}
                onClick={onToggleGamingMode}
                className={`glass-surface flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium active:scale-[0.97] ${
                  settings.gamingMode
                    ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
                    : "text-zinc-200"
                }`}
              >
                <GameController size={16} className="text-emerald-400" weight="duotone" />
                <span>Gamer</span>
              </button>

              <button
                type="button"
                data-testid="open-chat-drawer"
                onClick={onOpenChat}
                className="glass-surface flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-zinc-200 active:scale-[0.97]"
              >
                <ChatCircleText size={16} className="text-cyan-400" />
                <span>{t.chatHistory}</span>
                {messagesCount > 0 && (
                  <span className="rounded-full bg-cyan-400/20 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200">
                    {messagesCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                data-testid="quick-randomize"
                aria-label={t.randomMode}
                title={t.randomMode}
                onClick={onRandomize}
                className="glass-surface flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-zinc-200 active:scale-[0.97]"
              >
                <Shuffle size={17} />
              </button>

              <button
                type="button"
                data-testid="music-toggle"
                aria-label={t.musicMode}
                aria-pressed={settings.musicReactive}
                onClick={onToggleMusic}
                className={`glass-surface flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full active:scale-[0.97] ${
                  settings.musicReactive ? "border-cyan-400/50 text-cyan-300" : "text-zinc-300"
                }`}
              >
                <MusicNotes size={17} weight={settings.musicReactive ? "duotone" : "regular"} />
              </button>

              <button
                type="button"
                data-testid="fullscreen-toggle"
                aria-label={t.fullscreenLabel}
                title={t.fullscreenLabel}
                onClick={onToggleFullscreen}
                className="glass-surface flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-zinc-200 active:scale-[0.97]"
              >
                {isFullscreen ? <ArrowsIn size={17} /> : <ArrowsOut size={17} />}
              </button>

              <button
                type="button"
                data-testid="lang-toggle"
                aria-label={t.labels.language}
                onClick={() => {
                  const nextLang = settings.language === "pt-BR" ? "en-US" : "pt-BR";
                  onUpdateSettings({
                    ...settings,
                    language: nextLang,
                    ttsVoice: EDGE_VOICES[nextLang][0].id,
                  });
                }}
                className="glass-surface flex min-h-[44px] shrink-0 items-center gap-1 rounded-full px-3 text-xs font-mono font-medium text-zinc-200 active:scale-[0.97]"
              >
                <Translate size={15} className="text-cyan-400" />
                <span>{settings.language === "pt-BR" ? "PT" : "EN"}</span>
              </button>

              {hasInstallPrompt && (
                <button
                  type="button"
                  onClick={onTriggerInstall}
                  className="glass-surface flex min-h-[44px] shrink-0 items-center gap-1 rounded-full border-cyan-400/40 px-3 text-xs font-medium text-cyan-200"
                >
                  <DownloadSimple size={15} />
                  <span>PWA</span>
                </button>
              )}
            </div>

            {/* Row 3: Text & Always-On Voice Input Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSubmitInput();
              }}
              className="glass-surface pointer-events-auto flex items-center gap-2 rounded-3xl p-1.5 pl-4"
            >
              <input
                type="text"
                data-testid="chat-input"
                value={inputText}
                onChange={(e) => {
                  onResetActivity();
                  onInputChange(e.target.value);
                }}
                placeholder={
                  isListening
                    ? t.listeningHint
                    : state === "thinking"
                      ? t.thinkingHint
                      : t.inputPlaceholder
                }
                className="min-h-[44px] flex-1 bg-transparent text-base text-zinc-100 placeholder:text-zinc-500 outline-none"
              />

              {inputText.trim().length > 0 && (
                <button
                  type="submit"
                  data-testid="send-btn"
                  aria-label="Send message"
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-2xl bg-zinc-800 text-cyan-300 transition hover:bg-zinc-700 active:scale-[0.96]"
                >
                  <PaperPlaneTilt size={20} weight="fill" />
                </button>
              )}

              <button
                type="button"
                data-testid="mic-btn"
                aria-label={isListening ? t.holdToTalk : t.tapToTalk}
                aria-pressed={isListening}
                onClick={onToggleMic}
                className={`relative flex min-h-[48px] min-w-[48px] items-center justify-center rounded-2xl font-medium active:scale-[0.96] ${
                  isListening
                    ? "bg-emerald-400 text-zinc-950 shadow-[0_0_24px_rgba(52,211,153,0.45)]"
                    : "bg-cyan-400 text-zinc-950 shadow-[0_0_20px_rgba(34,211,238,0.3)]"
                }`}
              >
                {isListening ? (
                  <MicrophoneSlash size={22} weight="bold" />
                ) : (
                  <Microphone size={22} weight="bold" />
                )}
              </button>
            </form>
          </section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
