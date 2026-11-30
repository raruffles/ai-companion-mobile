"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  Brain,
  Check,
  Copy,
  Desktop,
  Eye,
  EyeSlash,
  Plug,
  Plus,
  QrCode,
  Robot,
  Sliders,
  SpeakerHigh,
  SpeakerSlash,
  Sun,
  Timer,
  Trash,
  X,
} from "@phosphor-icons/react";
import type {
  CameraFraming,
  CompanionNote,
  CompanionSettings,
  CompanionTimer,
  LLMProviderId,
  MemoryFact,
  STTProviderId,
  SyncConfig,
  TTSProviderId,
  VoiceFxMode,
} from "@/types/companion";
import { CAMERA_FRAMING_OPTIONS, VOICE_FX_OPTIONS } from "@/lib/avatars";
import { EDGE_VOICES } from "@/lib/personas";
import { generateRoomCode } from "@/lib/storage";
import type { SyncStatusState } from "@/lib/sync-client";
import { UI_COPY } from "@/lib/i18n";

interface SettingsDrawerProps {
  open: boolean;
  settings: CompanionSettings;
  syncStatus: SyncStatusState;
  memories: MemoryFact[];
  notes: CompanionNote[];
  timers: CompanionTimer[];
  onClose: () => void;
  onUpdateSettings: (next: CompanionSettings) => void;
  onSelectFraming: (framing: CameraFraming) => void;
  onTestAvatarVoice: () => void;
  onOpenSync: () => void;
  onOpenAgent: () => void;
  onAddMemory: (fact: string) => void;
  onDeleteMemory: (id: string) => void;
  onAddNote: (text: string) => void;
  onToggleNote: (id: string) => void;
  onDeleteNote: (id: string) => void;
  onStartQuickTimer: (seconds: number, label: string) => void;
  onDeleteTimer: (id: string) => void;
}

export function SettingsDrawer({
  open,
  settings,
  syncStatus,
  memories,
  notes,
  timers,
  onClose,
  onUpdateSettings,
  onSelectFraming,
  onTestAvatarVoice,
  onOpenSync,
  onOpenAgent,
  onAddMemory,
  onDeleteMemory,
  onAddNote,
  onToggleNote,
  onDeleteNote,
  onStartQuickTimer,
  onDeleteTimer,
}: SettingsDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<"brain" | "voice" | "memory" | "sync">("brain");
  const [showKey, setShowKey] = useState(false);
  const [newMemory, setNewMemory] = useState("");
  const [newNote, setNewNote] = useState("");
  const [nowMs, setNowMs] = useState(0);
  const [draftJoinCode, setDraftJoinCode] = useState<string | null>(null);
  const [qrUrl, setQrUrl] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);
  const joinCode = draftJoinCode ?? settings.sync.roomCode;

  const t = UI_COPY[settings.language];

  useEffect(() => {
    if (!open || timers.length === 0) return;
    const tick = () => setNowMs(Date.now());
    const init = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(init);
      window.clearInterval(interval);
    };
  }, [open, timers.length]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  const pairUrl =
    typeof window !== "undefined" && settings.sync.roomCode
      ? `${window.location.origin}/?pair=${encodeURIComponent(settings.sync.roomCode)}`
      : "";

  useEffect(() => {
    if (!open || tab !== "sync" || !pairUrl) return;
    let alive = true;
    void QRCode.toDataURL(pairUrl, {
      width: 170,
      margin: 1,
      color: { dark: "#06070A", light: "#FFFFFF" },
    })
      .then((url) => {
        if (alive) setQrUrl(url);
      })
      .catch(() => {
        if (alive) setQrUrl("");
      });
    return () => {
      alive = false;
    };
  }, [open, tab, pairUrl]);

  const activeKeyValue =
    settings.llmProvider === "groq"
      ? settings.apiKeys.groq
      : settings.llmProvider === "openrouter"
        ? settings.apiKeys.openrouter
        : settings.llmProvider === "gemini"
          ? settings.apiKeys.gemini
          : "";

  const setActiveApiKey = (val: string) => {
    const trimmed = val.trim();
    if (settings.llmProvider === "groq") {
      onUpdateSettings({
        ...settings,
        llmProvider: trimmed ? "groq" : settings.llmProvider,
        apiKeys: { ...settings.apiKeys, groq: val },
      });
    } else if (settings.llmProvider === "openrouter") {
      onUpdateSettings({
        ...settings,
        llmProvider: trimmed ? "openrouter" : settings.llmProvider,
        apiKeys: { ...settings.apiKeys, openrouter: val },
      });
    } else if (settings.llmProvider === "gemini") {
      onUpdateSettings({
        ...settings,
        llmProvider: trimmed ? "gemini" : settings.llmProvider,
        apiKeys: { ...settings.apiKeys, gemini: val },
      });
    }
  };

  const updateSync = (patch: Partial<SyncConfig>) => {
    onUpdateSettings({ ...settings, sync: { ...settings.sync, ...patch } });
  };

  const voices = EDGE_VOICES[settings.language];
  const volPct = settings.muted ? 0 : Math.round(settings.masterVolume * 100);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="settings-title"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = "";
        setDraftJoinCode(null);
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="m-auto w-[calc(100vw-1.5rem)] max-w-lg rounded-3xl border border-white/10 bg-[#0C0F16] p-0 text-zinc-100 shadow-2xl"
    >
      <div className="flex max-h-[85dvh] flex-col">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Sliders size={18} className="text-cyan-400" />
            <h1 id="settings-title" className="text-base font-semibold">
              {t.settings}
            </h1>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.labels.close}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-white/10 bg-white/5 text-zinc-300"
          >
            <X size={18} />
          </button>
        </div>

        {/* 4 Tabs: Cérebro | Voz & Som | Notas | Sync PC */}
        <div className="grid grid-cols-4 gap-1 border-b border-white/10 px-3 py-2">
          <button
            type="button"
            onClick={() => setTab("brain")}
            className={`flex min-h-[42px] items-center justify-center gap-1 rounded-xl px-1.5 text-[11px] font-medium transition ${
              tab === "brain"
                ? "border border-cyan-400/40 bg-cyan-400/15 text-cyan-200"
                : "text-zinc-400 hover:bg-white/5"
            }`}
          >
            <Brain size={15} />
            <span>{settings.language === "pt-BR" ? "Cérebro" : "Brain"}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("voice")}
            className={`flex min-h-[42px] items-center justify-center gap-1 rounded-xl px-1.5 text-[11px] font-medium transition ${
              tab === "voice"
                ? "border border-cyan-400/40 bg-cyan-400/15 text-cyan-200"
                : "text-zinc-400 hover:bg-white/5"
            }`}
          >
            <SpeakerHigh size={15} />
            <span>{settings.language === "pt-BR" ? "Voz & Som" : "Voice"}</span>
          </button>
          <button
            type="button"
            data-testid="settings-tab-sync"
            onClick={() => setTab("sync")}
            className={`flex min-h-[42px] items-center justify-center gap-1 rounded-xl px-1.5 text-[11px] font-medium transition ${
              tab === "sync"
                ? "border border-emerald-400/50 bg-emerald-400/15 text-emerald-200"
                : "text-cyan-300 hover:bg-white/5"
            }`}
          >
            <Desktop size={15} />
            <span>Sync PC</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("memory")}
            className={`flex min-h-[42px] items-center justify-center gap-1 rounded-xl px-1.5 text-[11px] font-medium transition ${
              tab === "memory"
                ? "border border-cyan-400/40 bg-cyan-400/15 text-cyan-200"
                : "text-zinc-400 hover:bg-white/5"
            }`}
          >
            <Timer size={15} />
            <span>{settings.language === "pt-BR" ? "Notas" : "Notes"}</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 thin-scroll">
          {tab === "brain" && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTab("sync")}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-cyan-400/35 bg-cyan-400/10 text-xs font-medium text-cyan-200"
                >
                  <QrCode size={16} />
                  <span>{t.syncTitle}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAgent();
                  }}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-emerald-400/35 bg-emerald-400/10 text-xs font-medium text-emerald-200"
                >
                  <Robot size={16} />
                  <span>Alexa & Agenda</span>
                </button>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  {t.labels.language}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(["pt-BR", "en-US"] as const).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          language: lang,
                          ttsVoice: EDGE_VOICES[lang][0].id,
                        })
                      }
                      className={`min-h-[44px] rounded-xl border text-xs font-medium transition ${
                        settings.language === lang
                          ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-200"
                          : "border-white/10 bg-white/[0.03] text-zinc-300"
                      }`}
                    >
                      {lang === "pt-BR" ? "Português (BR)" : "English (US)"}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="llm-provider-select"
                  className="mb-1.5 block text-xs font-medium text-zinc-300"
                >
                  {t.labels.provider}
                </label>
                <select
                  id="llm-provider-select"
                  value={settings.llmProvider}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      llmProvider: e.target.value as LLMProviderId,
                    })
                  }
                  className="min-h-[44px] w-full rounded-xl border border-white/15 bg-zinc-900 px-3 text-base text-zinc-100 outline-none focus:border-cyan-400"
                >
                  <option value="demo">Modo Local (Memória, Agenda & Comandos)</option>
                  <option value="gemini">Google Gemini 2.5 Flash (Grátis • Recomendado)</option>
                  <option value="groq">Groq Llama 3.3 70B (Grátis • Ultrarrápido)</option>
                  <option value="openrouter">OpenRouter Free</option>
                  <option value="ollama">Ollama Local (127.0.0.1)</option>
                </select>
                {settings.llmProvider === "demo" && (
                  <p className="mt-1.5 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-100">
                    {settings.language === "pt-BR" ? (
                      <>
                        Dica: para conversa livre inteligente, escolha{" "}
                        <strong>Google Gemini</strong> ou <strong>Groq</strong> acima e cole uma
                        chave grátis (a chave fica 100% local no aparelho; memórias e agenda
                        sincronizam com o PC).
                      </>
                    ) : (
                      <>
                        Tip: pick <strong>Google Gemini</strong> or <strong>Groq</strong> above and
                        paste a free key for full open-ended AI (or set once in <code>/pc</code>).
                      </>
                    )}
                  </p>
                )}
              </div>

              {(settings.llmProvider === "groq" ||
                settings.llmProvider === "openrouter" ||
                settings.llmProvider === "gemini") && (
                <div>
                  <label
                    htmlFor="llm-apikey-input"
                    className="mb-1.5 block text-xs font-medium text-zinc-300"
                  >
                    {t.labels.apiKey}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="llm-apikey-input"
                      type={showKey ? "text" : "password"}
                      value={activeKeyValue}
                      onChange={(e) => setActiveApiKey(e.target.value)}
                      placeholder="gsk_... / sk-or-... / AIza..."
                      className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-white/15 bg-zinc-900 px-3 text-base text-zinc-100 outline-none focus:border-cyan-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      aria-label="Toggle API key visibility"
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/15 bg-zinc-900 text-zinc-300"
                    >
                      {showKey ? <EyeSlash size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>
              )}

              {settings.llmProvider === "ollama" && (
                <div>
                  <label
                    htmlFor="ollama-url-input"
                    className="mb-1.5 block text-xs font-medium text-zinc-300"
                  >
                    {t.labels.ollamaUrl}
                  </label>
                  <input
                    id="ollama-url-input"
                    type="url"
                    value={settings.ollamaBaseUrl}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, ollamaBaseUrl: e.target.value })
                    }
                    className="min-h-[44px] w-full rounded-xl border border-white/15 bg-zinc-900 px-3 text-base text-zinc-100 outline-none focus:border-cyan-400"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="llm-model-input"
                  className="mb-1.5 block text-xs font-medium text-zinc-300"
                >
                  {t.labels.model}
                </label>
                <input
                  id="llm-model-input"
                  type="text"
                  value={settings.llmModel}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, llmModel: e.target.value })
                  }
                  placeholder="llama-3.3-70b-versatile / gemini-2.5-flash / llama3.2"
                  className="min-h-[44px] w-full rounded-xl border border-white/15 bg-zinc-900 px-3 text-base text-zinc-100 outline-none focus:border-cyan-400"
                />
              </div>

              <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-2.5">
                <div className="min-w-0">
                  <span className="block text-sm font-medium text-emerald-100">
                    {settings.language === "pt-BR"
                      ? "Modo Economia de Bateria (Eco)"
                      : "Battery Saver Mode (Eco)"}
                  </span>
                  <span className="block text-[11px] text-emerald-200/75">
                    {settings.language === "pt-BR"
                      ? "FPS adaptativo (20→10→4), fundo OLED preto, sync leve e sem serrilhado"
                      : "Adaptive FPS (20→10→4), pure OLED black, slow sync, smooth AA"}
                  </span>
                </div>
                <input
                  type="checkbox"
                  data-testid="settings-battery-saver-toggle"
                  checked={settings.batterySaverMode}
                  onChange={(e) => {
                    const eco = e.target.checked;
                    onUpdateSettings({
                      ...settings,
                      batterySaverMode: eco,
                      idleLife: eco
                        ? { ...settings.idleLife, trackingMode: "off" }
                        : settings.idleLife,
                      appearance: eco
                        ? { ...settings.appearance, studioTheme: "void" }
                        : settings.appearance,
                    });
                  }}
                  className="h-5 w-5 shrink-0 accent-emerald-400"
                />
              </label>

              <label className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-2">
                <span className="text-sm text-zinc-200">{t.labels.lowPower}</span>
                <input
                  type="checkbox"
                  checked={settings.lowPowerGraphics}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, lowPowerGraphics: e.target.checked })
                  }
                  className="h-5 w-5 accent-cyan-400"
                />
              </label>
            </>
          )}

          {tab === "voice" && (
            <>
              {/* Master Volume & Brightness */}
              <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ ...settings, muted: !settings.muted })}
                    className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-white/10 bg-black/40 text-cyan-300"
                  >
                    {settings.muted ? <SpeakerSlash size={17} className="text-rose-400" /> : <SpeakerHigh size={17} />}
                  </button>
                  <div className="flex-1">
                    <div className="mb-0.5 flex justify-between text-xs text-zinc-300">
                      <span>{settings.language === "pt-BR" ? "Volume Geral" : "Master Volume"}</span>
                      <span className="font-mono text-cyan-300">{volPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={volPct}
                      onChange={(e) => {
                        const v = Number(e.target.value) / 100;
                        onUpdateSettings({ ...settings, masterVolume: v, muted: v <= 0.01 });
                      }}
                      className="w-full accent-cyan-400"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-white/10 bg-black/40 text-amber-300">
                    <Sun size={17} />
                  </div>
                  <div className="flex-1">
                    <div className="mb-0.5 flex justify-between text-xs text-zinc-300">
                      <span>{settings.language === "pt-BR" ? "Brilho da Tela" : "Brightness"}</span>
                      <span className="font-mono text-amber-300">
                        {Math.round(settings.screenBrightness * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={35}
                      max={100}
                      step={5}
                      value={Math.round(settings.screenBrightness * 100)}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...settings,
                          screenBrightness: Number(e.target.value) / 100,
                        })
                      }
                      className="w-full accent-amber-400"
                    />
                  </div>
                </div>
              </div>

              {/* Character Voice FX */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="voice-fx-select" className="text-xs font-medium text-zinc-300">
                    {settings.language === "pt-BR"
                      ? "Estilo / Efeito de Voz (Robô, Cyber, Anime)"
                      : "Character Voice DSP (Robot, Cyber, Anime)"}
                  </label>
                  <button
                    type="button"
                    onClick={onTestAvatarVoice}
                    className="rounded-lg bg-emerald-400/20 px-2.5 py-1 text-[11px] font-medium text-emerald-300"
                  >
                    {settings.language === "pt-BR" ? "Testar Voz" : "Test Voice"}
                  </button>
                </div>
                <select
                  id="voice-fx-select"
                  value={settings.voiceFx}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, voiceFx: e.target.value as VoiceFxMode })
                  }
                  className="min-h-[44px] w-full rounded-xl border border-white/15 bg-zinc-900 px-3 text-base text-zinc-100 outline-none focus:border-cyan-400"
                >
                  {VOICE_FX_OPTIONS.map((fx) => (
                    <option key={fx.id} value={fx.id}>
                      {fx.label[settings.language]}
                    </option>
                  ))}
                </select>
              </div>

              {/* Camera Framing */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  {t.labels.framing}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {CAMERA_FRAMING_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSelectFraming(opt.id)}
                      className={`min-h-[44px] rounded-xl border text-xs font-medium transition ${
                        settings.appearance.cameraFraming === opt.id
                          ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-200"
                          : "border-white/10 bg-white/[0.03] text-zinc-300"
                      }`}
                    >
                      {opt.label[settings.language]}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-2xl border border-emerald-400/30 bg-emerald-400/10 px-3.5 py-2">
                <span className="text-sm text-emerald-100">{t.labels.alwaysOnVoice}</span>
                <input
                  type="checkbox"
                  data-testid="always-on-voice-toggle"
                  checked={settings.alwaysOnVoice}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      alwaysOnVoice: e.target.checked,
                      continuousListening: e.target.checked ? true : settings.continuousListening,
                    })
                  }
                  className="h-5 w-5 accent-emerald-400"
                />
              </label>

              <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-2xl border border-cyan-400/25 bg-cyan-400/[0.06] px-3.5 py-2">
                <div className="min-w-0">
                  <span className="block text-sm text-cyan-100">
                    {settings.language === "pt-BR"
                      ? `Ativar por comando ("Ei ${settings.companionName}")`
                      : `Wake word mode ("Hey ${settings.companionName}")`}
                  </span>
                  <span className="block text-[11px] text-zinc-400">
                    {settings.language === "pt-BR"
                      ? "Desligado: responde tudo que ouvir automaticamente. Ligado: só responde quando chamar o nome dela."
                      : "Off: replies automatically. On: listens for her name first."}
                  </span>
                </div>
                <input
                  type="checkbox"
                  data-testid="wake-word-toggle"
                  checked={settings.wakeWordEnabled}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      wakeWordEnabled: e.target.checked,
                      alwaysOnVoice: e.target.checked ? true : settings.alwaysOnVoice,
                      continuousListening: e.target.checked ? true : settings.continuousListening,
                    })
                  }
                  className="h-5 w-5 shrink-0 accent-cyan-400"
                />
              </label>

              <div>
                <label
                  htmlFor="tts-provider-select"
                  className="mb-1.5 block text-xs font-medium text-zinc-300"
                >
                  {t.labels.ttsProvider}
                </label>
                <select
                  id="tts-provider-select"
                  value={settings.ttsProvider}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      ttsProvider: e.target.value as TTSProviderId,
                    })
                  }
                  className="min-h-[44px] w-full rounded-xl border border-white/15 bg-zinc-900 px-3 text-base text-zinc-100 outline-none focus:border-cyan-400"
                >
                  <option value="edge">Neural HD 96kbps (Grátis Online)</option>
                  <option value="gemini">Gemini 2.5 Studio HD (Ultra-Humana • Chave Grátis)</option>
                  <option value="kokoro">OmniVoice / Kokoro Local (PC :8880)</option>
                  <option value="webspeech">Voz do Navegador (Offline)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="tts-voice-select"
                  className="mb-1.5 block text-xs font-medium text-zinc-300"
                >
                  {t.labels.ttsVoice}
                </label>
                <select
                  id="tts-voice-select"
                  value={settings.ttsVoice}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, ttsVoice: e.target.value })
                  }
                  className="min-h-[44px] w-full rounded-xl border border-white/15 bg-zinc-900 px-3 text-base text-zinc-100 outline-none focus:border-cyan-400"
                >
                  {voices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label} ({v.gender})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="stt-provider-select"
                  className="mb-1.5 block text-xs font-medium text-zinc-300"
                >
                  {t.labels.sttProvider}
                </label>
                <select
                  id="stt-provider-select"
                  value={settings.sttProvider}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      sttProvider: e.target.value as STTProviderId,
                    })
                  }
                  className="min-h-[44px] w-full rounded-xl border border-white/15 bg-zinc-900 px-3 text-base text-zinc-100 outline-none focus:border-cyan-400"
                >
                  <option value="webspeech">Browser Web Speech API (Zero Latency)</option>
                  <option value="groq-whisper">Groq Whisper Free (whisper-large-v3-turbo)</option>
                </select>
              </div>

              <label className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-2">
                <span className="text-sm text-zinc-200">{t.labels.subtitles}</span>
                <input
                  type="checkbox"
                  checked={settings.showSubtitles}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, showSubtitles: e.target.checked })
                  }
                  className="h-5 w-5 accent-cyan-400"
                />
              </label>

              <label className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-2">
                <span className="text-sm text-zinc-200">{t.labels.autoFullscreen}</span>
                <input
                  type="checkbox"
                  checked={settings.autoFullscreen}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, autoFullscreen: e.target.checked })
                  }
                  className="h-5 w-5 accent-cyan-400"
                />
              </label>
            </>
          )}

          {tab === "sync" && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-cyan-400/30 bg-cyan-400/5 p-3.5">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-zinc-100">
                      {syncStatus.connected
                        ? `Conectado (${settings.sync.roomCode})`
                        : settings.language === "pt-BR"
                          ? "Parear PC ↔ Celular"
                          : "Pair PC ↔ Mobile"}
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      {settings.language === "pt-BR"
                        ? "1. Clique em Gerar Sala no PC • 2. Escaneie o QR no celular"
                        : "1. Click New Room on PC • 2. Scan QR on phone"}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="settings-generate-room-btn"
                    onClick={() => {
                      const code = generateRoomCode();
                      setDraftJoinCode(null);
                      updateSync({ enabled: true, roomCode: code });
                    }}
                    className="flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-cyan-400 px-3 text-xs font-semibold text-zinc-950"
                  >
                    <QrCode size={15} weight="bold" />
                    <span>{settings.language === "pt-BR" ? "Gerar Sala" : "New Room"}</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setDraftJoinCode(e.target.value.toUpperCase())}
                    placeholder="AINE-XXXXXX"
                    className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-white/15 bg-zinc-900 px-3 font-mono text-sm uppercase text-zinc-100 outline-none focus:border-cyan-400"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = joinCode.trim().toUpperCase();
                      if (clean.length >= 6) {
                        setDraftJoinCode(null);
                        updateSync({ enabled: true, roomCode: clean });
                      }
                    }}
                    className="flex min-h-[42px] shrink-0 items-center gap-1 rounded-xl border border-cyan-400/50 bg-cyan-400/15 px-3 text-xs font-medium text-cyan-200"
                  >
                    <Plug size={15} />
                    <span>{settings.language === "pt-BR" ? "Conectar" : "Connect"}</span>
                  </button>
                </div>

                {settings.sync.enabled && qrUrl && (
                  <div className="mt-3 flex flex-col items-center gap-2.5 rounded-2xl border border-white/10 bg-black/60 p-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qrUrl}
                      alt={`QR Code ${settings.sync.roomCode}`}
                      width={150}
                      height={150}
                      className="rounded-xl bg-white p-1.5"
                    />
                    <div className="flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!pairUrl) return;
                          void navigator.clipboard?.writeText(pairUrl);
                          setCopiedLink(true);
                          window.setTimeout(() => setCopiedLink(false), 1800);
                        }}
                        className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs text-cyan-200"
                      >
                        {copiedLink ? <Check size={14} /> : <Copy size={14} />}
                        <span>
                          {copiedLink
                            ? "Copiado!"
                            : settings.language === "pt-BR"
                              ? "Copiar link"
                              : "Copy link"}
                        </span>
                      </button>
                      <Link
                        href="/pc"
                        className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-400 px-3 text-xs font-semibold text-zinc-950"
                      >
                        <Desktop size={14} weight="bold" />
                        <span>{settings.language === "pt-BR" ? "Painel /pc" : "PC Panel"}</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenSync();
                        }}
                        className="min-h-[38px] rounded-xl border border-emerald-400/40 bg-emerald-400/15 px-3 text-xs text-emerald-200"
                      >
                        {settings.language === "pt-BR" ? "Painel Completo" : "Full Sync Panel"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "memory" && (
            <>
              <div>
                <p className="mb-2 text-xs font-mono uppercase tracking-wider text-zinc-400">
                  {t.labels.memories} ({memories.length})
                </p>
                <div className="mb-2 flex gap-2">
                  <input
                    type="text"
                    value={newMemory}
                    onChange={(e) => setNewMemory(e.target.value)}
                    placeholder={t.labels.addMemoryPlaceholder}
                    className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-white/15 bg-zinc-900 px-3 text-base text-zinc-100 outline-none focus:border-cyan-400"
                  />
                  <button
                    type="button"
                    aria-label="Add memory"
                    onClick={() => {
                      if (newMemory.trim()) {
                        onAddMemory(newMemory.trim());
                        setNewMemory("");
                      }
                    }}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-cyan-400 text-zinc-950"
                  >
                    <Plus size={18} weight="bold" />
                  </button>
                </div>
                <div className="space-y-1.5">
                  {memories.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs"
                    >
                      <span className="text-zinc-200">{m.fact}</span>
                      <button
                        type="button"
                        aria-label="Delete memory"
                        onClick={() => onDeleteMemory(m.id)}
                        className="flex min-h-[36px] min-w-[36px] items-center justify-center text-zinc-400 hover:text-rose-400"
                      >
                        <Trash size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-mono uppercase tracking-wider text-zinc-400">
                  {t.labels.notes} ({notes.length})
                </p>
                <div className="mb-2 flex gap-2">
                  <input
                    type="text"
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder={t.labels.addNotePlaceholder}
                    className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-white/15 bg-zinc-900 px-3 text-base text-zinc-100 outline-none focus:border-cyan-400"
                  />
                  <button
                    type="button"
                    aria-label="Add note"
                    onClick={() => {
                      if (newNote.trim()) {
                        onAddNote(newNote.trim());
                        setNewNote("");
                      }
                    }}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-cyan-400 text-zinc-950"
                  >
                    <Plus size={18} weight="bold" />
                  </button>
                </div>
                <div className="space-y-1.5">
                  {notes.map((n) => (
                    <div
                      key={n.id}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => onToggleNote(n.id)}
                        className="flex min-h-[36px] flex-1 items-center gap-2 text-left"
                      >
                        <span
                          className={`flex h-4 w-4 items-center justify-center rounded border ${
                            n.done
                              ? "border-cyan-400 bg-cyan-400 text-zinc-950"
                              : "border-zinc-500"
                          }`}
                        >
                          {n.done && <Check size={12} weight="bold" />}
                        </span>
                        <span className={n.done ? "line-through text-zinc-500" : "text-zinc-200"}>
                          {n.text}
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label="Delete note"
                        onClick={() => onDeleteNote(n.id)}
                        className="flex min-h-[36px] min-w-[36px] items-center justify-center text-zinc-400 hover:text-rose-400"
                      >
                        <Trash size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-mono uppercase tracking-wider text-zinc-400">
                    {t.labels.timers} ({timers.length})
                  </p>
                  <button
                    type="button"
                    onClick={() => onStartQuickTimer(15, "Focus 15s")}
                    className="min-h-[36px] rounded-xl border border-white/15 bg-white/5 px-3 text-xs text-cyan-300"
                  >
                    + 15s Timer
                  </button>
                </div>
                <div className="space-y-1.5">
                  {timers.map((tm) => {
                    const remainingSec =
                      nowMs > 0
                        ? Math.max(0, Math.ceil((tm.targetAt - nowMs) / 1000))
                        : tm.durationSeconds;
                    return (
                      <div
                        key={tm.id}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs"
                      >
                        <span className="text-zinc-200">
                          {tm.label} •{" "}
                          <span className="font-mono text-cyan-300">
                            {tm.triggered ? "DONE" : `${remainingSec}s`}
                          </span>
                        </span>
                        <button
                          type="button"
                          aria-label="Cancel timer"
                          onClick={() => onDeleteTimer(tm.id)}
                          className="flex min-h-[36px] min-w-[36px] items-center justify-center text-zinc-400 hover:text-rose-400"
                        >
                          <Trash size={15} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
