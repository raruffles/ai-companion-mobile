"use client";

import { useEffect, useRef, useState } from "react";
import {
  Brain,
  Check,
  Desktop,
  Eye,
  EyeSlash,
  Plus,
  Robot,
  Sliders,
  SpeakerHigh,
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
  TTSProviderId,
} from "@/types/companion";
import { CAMERA_FRAMING_OPTIONS } from "@/lib/avatars";
import { EDGE_VOICES } from "@/lib/personas";
import { UI_COPY } from "@/lib/i18n";

interface SettingsDrawerProps {
  open: boolean;
  settings: CompanionSettings;
  memories: MemoryFact[];
  notes: CompanionNote[];
  timers: CompanionTimer[];
  onClose: () => void;
  onUpdateSettings: (next: CompanionSettings) => void;
  onSelectFraming: (framing: CameraFraming) => void;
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
  memories,
  notes,
  timers,
  onClose,
  onUpdateSettings,
  onSelectFraming,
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
  const [tab, setTab] = useState<"brain" | "voice" | "memory">("brain");
  const [showKey, setShowKey] = useState(false);
  const [newMemory, setNewMemory] = useState("");
  const [newNote, setNewNote] = useState("");
  const [nowMs, setNowMs] = useState(0);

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

  const activeKeyValue =
    settings.llmProvider === "groq"
      ? settings.apiKeys.groq
      : settings.llmProvider === "openrouter"
        ? settings.apiKeys.openrouter
        : settings.llmProvider === "gemini"
          ? settings.apiKeys.gemini
          : "";

  const setActiveApiKey = (val: string) => {
    if (settings.llmProvider === "groq") {
      onUpdateSettings({ ...settings, apiKeys: { ...settings.apiKeys, groq: val } });
    } else if (settings.llmProvider === "openrouter") {
      onUpdateSettings({ ...settings, apiKeys: { ...settings.apiKeys, openrouter: val } });
    } else if (settings.llmProvider === "gemini") {
      onUpdateSettings({ ...settings, apiKeys: { ...settings.apiKeys, gemini: val } });
    }
  };

  const voices = EDGE_VOICES[settings.language];

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="settings-title"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = "";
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

        {/* Tabs */}
        <div className="grid grid-cols-3 gap-1.5 border-b border-white/10 px-5 py-2.5">
          <button
            type="button"
            onClick={() => setTab("brain")}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-xs font-medium transition ${
              tab === "brain"
                ? "border border-cyan-400/40 bg-cyan-400/15 text-cyan-200"
                : "text-zinc-400 hover:bg-white/5"
            }`}
          >
            <Brain size={16} />
            <span>{t.tabs.brain}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("voice")}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-xs font-medium transition ${
              tab === "voice"
                ? "border border-cyan-400/40 bg-cyan-400/15 text-cyan-200"
                : "text-zinc-400 hover:bg-white/5"
            }`}
          >
            <SpeakerHigh size={16} />
            <span>{t.tabs.voice}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("memory")}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-xs font-medium transition ${
              tab === "memory"
                ? "border border-cyan-400/40 bg-cyan-400/15 text-cyan-200"
                : "text-zinc-400 hover:bg-white/5"
            }`}
          >
            <Timer size={16} />
            <span>{t.tabs.memory}</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 thin-scroll">
          {/* Quick Links to PC Sync & Open Bot */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSync();
              }}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-cyan-400/30 bg-cyan-400/10 text-xs font-medium text-cyan-200"
            >
              <Desktop size={16} />
              <span>{t.syncTitle}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAgent();
              }}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-emerald-400/30 bg-emerald-400/10 text-xs font-medium text-emerald-200"
            >
              <Robot size={16} />
              <span>Open Bot Hub</span>
            </button>
          </div>

          {tab === "brain" && (
            <>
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
                  <option value="demo">Demo Local (Zero API Key)</option>
                  <option value="groq">Groq Free (Llama 3.3 70B)</option>
                  <option value="openrouter">OpenRouter Free</option>
                  <option value="gemini">Google Gemini Free (OpenAI Compat)</option>
                  <option value="ollama">Ollama Local (127.0.0.1)</option>
                </select>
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
                      className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-zinc-900 px-3 text-base text-zinc-100 outline-none focus:border-cyan-400"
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

              <label className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-2">
                <span className="text-sm text-zinc-200">{t.labels.lowPower}</span>
                <input
                  type="checkbox"
                  checked={settings.lowPowerGraphics}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      lowPowerGraphics: e.target.checked,
                    })
                  }
                  className="h-5 w-5 accent-cyan-400"
                />
              </label>
            </>
          )}

          {tab === "voice" && (
            <>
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
                      continuousListening: e.target.checked
                        ? true
                        : settings.continuousListening,
                    })
                  }
                  className="h-5 w-5 accent-emerald-400"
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
                  <option value="edge">Edge-TTS Neural (Free Online)</option>
                  <option value="webspeech">Web Speech API (Offline Fallback)</option>
                  <option value="kokoro">Kokoro / Piper Local</option>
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

              {settings.ttsProvider === "kokoro" && (
                <div>
                  <label
                    htmlFor="kokoro-url-input"
                    className="mb-1.5 block text-xs font-medium text-zinc-300"
                  >
                    {t.labels.kokoroUrl}
                  </label>
                  <input
                    id="kokoro-url-input"
                    type="url"
                    value={settings.kokoroUrl}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, kokoroUrl: e.target.value })
                    }
                    placeholder="http://127.0.0.1:8880/v1/audio/speech"
                    className="min-h-[44px] w-full rounded-xl border border-white/15 bg-zinc-900 px-3 text-base text-zinc-100 outline-none focus:border-cyan-400"
                  />
                </div>
              )}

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
                <span className="text-sm text-zinc-200">{t.labels.continuousMode}</span>
                <input
                  type="checkbox"
                  checked={settings.continuousListening}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      continuousListening: e.target.checked,
                    })
                  }
                  className="h-5 w-5 accent-cyan-400"
                />
              </label>

              <label className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-2">
                <span className="text-sm text-zinc-200">{t.labels.subtitles}</span>
                <input
                  type="checkbox"
                  checked={settings.showSubtitles}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      showSubtitles: e.target.checked,
                    })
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
                    onUpdateSettings({
                      ...settings,
                      autoFullscreen: e.target.checked,
                    })
                  }
                  className="h-5 w-5 accent-cyan-400"
                />
              </label>
            </>
          )}

          {tab === "memory" && (
            <>
              {/* Long-Term Memories */}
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
                    className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-zinc-900 px-3 text-base text-zinc-100 outline-none focus:border-cyan-400"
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

              {/* Notes */}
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
                    className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-zinc-900 px-3 text-base text-zinc-100 outline-none focus:border-cyan-400"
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

              {/* Timers */}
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
