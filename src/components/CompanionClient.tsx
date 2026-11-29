"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ChatCircleText,
  CubeFocus,
  DownloadSimple,
  Microphone,
  MicrophoneSlash,
  MusicNotes,
  PaperPlaneTilt,
  Shuffle,
  Sliders,
  Sparkle,
  Translate,
} from "@phosphor-icons/react";
import type {
  AvatarEntry,
  ChatMessage,
  CompanionNote,
  CompanionSettings,
  CompanionState,
  CompanionTimer,
  EmotionTag,
  HologramConfig,
  MemoryFact,
  PersonaId,
} from "@/types/companion";
import { BUILTIN_AVATARS, pickRandomCombination } from "@/lib/avatars";
import { runCompanionChatPipeline } from "@/lib/chat-runner";
import { UI_COPY } from "@/lib/i18n";
import { AudioLipSyncAnalyzer } from "@/lib/lip-sync";
import { buildPromptContext, extractLocalMemories } from "@/lib/memory-summarizer";
import { EDGE_VOICES, PERSONA_PRESETS } from "@/lib/personas";
import { SpeechInputController } from "@/lib/speech-input";
import {
  addNote,
  addTimer,
  clearMessages,
  DEFAULT_SETTINGS,
  deleteCustomAvatar,
  deleteMemory,
  deleteNote,
  deleteTimer,
  listCustomAvatars,
  listMemories,
  listMessages,
  listNotes,
  listTimers,
  loadSettings,
  markTimerTriggered,
  saveCustomAvatar,
  saveMessage,
  saveSettings,
  toggleNote,
  upsertMemory,
} from "@/lib/storage";
import { TTSQueueManager } from "@/lib/tts-queue";
import { useWakeLock } from "@/hooks/useWakeLock";
import { AvatarPersonaSheet } from "./AvatarPersonaSheet";
import { ChatDrawer } from "./ChatDrawer";
import { HologramControls } from "./HologramControls";
import { SettingsDrawer } from "./SettingsDrawer";
import { VrmStage, type VrmStageHandle } from "./VrmStage";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DEFAULT_HOLOGRAM: HologramConfig = {
  enabled: false,
  hudHidden: false,
  flipH: false,
  flipV: false,
  rotationDeg: 0,
  scale: 1,
  offsetX: 0,
  offsetY: 0,
};

export function CompanionClient() {
  const stageRef = useRef<VrmStageHandle>(null);
  const analyzer = useMemo(() => new AudioLipSyncAnalyzer(), []);
  const ttsRef = useRef<TTSQueueManager | null>(null);
  const sttRef = useRef<SpeechInputController | null>(null);
  const musicStreamRef = useRef<MediaStream | null>(null);

  const [settings, setSettings] = useState<CompanionSettings>(DEFAULT_SETTINGS);
  const [hydrated, setHydrated] = useState(false);
  const [avatars, setAvatars] = useState<AvatarEntry[]>(BUILTIN_AVATARS);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [memories, setMemories] = useState<MemoryFact[]>([]);
  const [notes, setNotes] = useState<CompanionNote[]>([]);
  const [timers, setTimers] = useState<CompanionTimer[]>([]);

  const [state, setState] = useState<CompanionState>("idle");
  const [emotion, setEmotion] = useState<EmotionTag>("neutral");
  const [subtitle, setSubtitle] = useState("");
  const [interimText, setInterimText] = useState("");
  const [inputText, setInputText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [hologram, setHologram] = useState<HologramConfig>(DEFAULT_HOLOGRAM);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const settingsRef = useRef(settings);
  const messagesRef = useRef(messages);
  const memoriesRef = useRef(memories);
  const isListeningRef = useRef(isListening);

  useEffect(() => {
    settingsRef.current = settings;
    messagesRef.current = messages;
    memoriesRef.current = memories;
    isListeningRef.current = isListening;
  }, [settings, messages, memories, isListening]);

  const { active: wakeLockActive } = useWakeLock(true);
  const t = UI_COPY[settings.language];

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(id);
  }, [toast]);

  const refreshLocalData = useCallback(async () => {
    const [mems, nts, tms] = await Promise.all([
      listMemories(),
      listNotes(),
      listTimers(),
    ]);
    setMemories(mems);
    setNotes(nts);
    setTimers(tms);
  }, []);

  // Hydrate persisted settings, IndexedDB memory/chat/custom avatars, and register SW
  useEffect(() => {
    void (async () => {
      try {
        const loaded = loadSettings();
        setSettings(loaded);
        setHydrated(true);

        const [msgs, customAvs] = await Promise.all([
          listMessages(60),
          listCustomAvatars(),
        ]);
        setMessages(msgs);
        if (customAvs.length > 0) {
          setAvatars([...BUILTIN_AVATARS, ...customAvs]);
        }
        await refreshLocalData();
      } catch (err) {
        setHydrated(true);
        console.warn("IndexedDB hydration warning:", err);
      }
    })();

    if (
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      process.env.NODE_ENV === "production"
    ) {
      void navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
    };
  }, [refreshLocalData]);

  useEffect(() => {
    stageRef.current?.setState(state);
  }, [state]);

  useEffect(() => {
    stageRef.current?.setEmotion(emotion);
  }, [emotion]);

  useEffect(() => {
    const manager = new TTSQueueManager(analyzer, (speaking) => {
      if (speaking) {
        setState("talking");
      } else {
        setState((prev) =>
          prev === "talking" ? (isListeningRef.current ? "listening" : "idle") : prev,
        );
      }
    });
    ttsRef.current = manager;
    return () => {
      manager.stop();
      analyzer.dispose();
    };
  }, [analyzer]);

  // Countdown timer monitor + Web Audio chime when due
  useEffect(() => {
    if (timers.length === 0) return;
    const interval = window.setInterval(() => {
      const now = Date.now();
      for (const tm of timers) {
        if (!tm.triggered && tm.targetAt <= now) {
          void markTimerTriggered(tm.id).then(() => refreshLocalData());
          showToast(`⏰ ${tm.label}`);
          stageRef.current?.triggerAction("clapping");
          try {
            const ctx = analyzer.ensureContext();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(880, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(587.33, ctx.currentTime + 0.35);
            gain.gain.setValueAtTime(0.16, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.46);
          } catch {
            // ignore Web Audio autoplay restriction
          }
        }
      }
    }, 500);
    return () => window.clearInterval(interval);
  }, [timers, analyzer, refreshLocalData, showToast]);

  const updateSettings = useCallback((next: CompanionSettings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  const handleSendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text) return;

      ttsRef.current?.stop();
      analyzer.ensureContext();
      setInterimText("");

      const activeSettings = settingsRef.current;
      const persona = PERSONA_PRESETS[activeSettings.personaId];

      const userMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content: text,
        createdAt: Date.now(),
      };

      const nextHistory = [...messagesRef.current, userMsg];
      setMessages(nextHistory);
      void saveMessage(userMsg);

      void extractLocalMemories(text, activeSettings.language).then((saved) => {
        if (saved.length > 0) void refreshLocalData();
      });

      setState("thinking");
      setEmotion("thinking");
      setSubtitle("");

      const { memorySummary, recentMessages } = buildPromptContext(
        nextHistory,
        memoriesRef.current,
        activeSettings.language,
      );

      try {
        const result = await runCompanionChatPipeline({
          settings: activeSettings,
          persona,
          memorySummary,
          recentMessages,
          tts: ttsRef.current,
          onSubtitle: setSubtitle,
          onEmotion: setEmotion,
          onAction: (act) => stageRef.current?.triggerAction(act),
          onDataChanged: () => void refreshLocalData(),
        });

        if (result.text) {
          const assistantMsg: ChatMessage = {
            id: crypto.randomUUID(),
            role: "assistant",
            content: result.text,
            emotion: result.emotion,
            action: result.action,
            toolsUsed: result.toolsUsed.length > 0 ? result.toolsUsed : undefined,
            createdAt: Date.now(),
          };
          setMessages((prev) => [...prev, assistantMsg]);
          void saveMessage(assistantMsg);
        }

        await ttsRef.current?.waitUntilIdle();
        setState((prev) => (prev === "talking" || prev === "thinking" ? "idle" : prev));
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Erro ao processar resposta";
        showToast(msg);
        setState("idle");
        setEmotion("sad");
      }
    },
    [analyzer, refreshLocalData, showToast],
  );

  useEffect(() => {
    const stt = new SpeechInputController({
      onInterim: (text) => setInterimText(text),
      onFinal: (text) => {
        setInterimText("");
        void handleSendMessage(text);
      },
      onVoiceActivity: (level) => {
        stageRef.current?.setUserMicEnergy(level);
      },
      onBargeIn: () => {
        ttsRef.current?.stop();
      },
      onStateChange: (listening) => {
        setIsListening(listening);
        setState(listening ? "listening" : "idle");
      },
      onError: (msg) => showToast(msg),
    });
    sttRef.current = stt;
    return () => stt.stop();
  }, [handleSendMessage, showToast]);

  useEffect(() => {
    sttRef.current?.configure({
      language: settings.language,
      provider: settings.sttProvider,
      continuous: settings.continuousListening,
      groqApiKey: settings.apiKeys.groq,
    });
  }, [
    settings.language,
    settings.sttProvider,
    settings.continuousListening,
    settings.apiKeys.groq,
  ]);

  const toggleVoiceInput = () => {
    analyzer.ensureContext();
    if (isListening) {
      sttRef.current?.stop();
    } else {
      ttsRef.current?.stop();
      void sttRef.current?.start();
    }
  };

  const toggleMusicReactive = async () => {
    const next = !settings.musicReactive;
    updateSettings({ ...settings, musicReactive: next });
    if (next && typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        musicStreamRef.current = stream;
        analyzer.connectMicrophone(stream);
      } catch {
        showToast(
          settings.language === "pt-BR"
            ? "Sem acesso ao mic — use Testar Batida!"
            : "Mic unavailable — use Test Beat!",
        );
      }
    } else {
      analyzer.disconnectMicrophone();
      musicStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      musicStreamRef.current = null;
    }
  };

  const playDemoBeat = () => {
    const ctx = analyzer.ensureContext();
    if (!settings.musicReactive) {
      updateSettings({ ...settings, musicReactive: true });
    }
    for (let i = 0; i < 4; i++) {
      const start = ctx.currentTime + i * 0.48;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(140, start);
      osc.frequency.exponentialRampToValueAtTime(42, start + 0.16);
      gain.gain.setValueAtTime(0.65, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(gain);
      analyzer.connectNode(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.25);
    }
    stageRef.current?.triggerAction("clapping");
  };

  const handleRandomize = () => {
    const pick = pickRandomCombination(avatars, settings.language, {
      avatarId: settings.avatarId,
      personaId: settings.personaId,
      ttsVoice: settings.ttsVoice,
    });
    updateSettings({
      ...settings,
      avatarId: pick.avatarId,
      personaId: pick.personaId,
      ttsVoice: pick.ttsVoice,
    });
    const av = avatars.find((a) => a.id === pick.avatarId);
    const per = PERSONA_PRESETS[pick.personaId];
    setEmotion(per.defaultEmotion);
    showToast(`${av?.name ?? "VRM"} • ${per.name}`);
  };

  const handleToggleHologram = () => {
    if (!hologram.enabled) {
      setHologram((prev) => ({ ...prev, enabled: true, hudHidden: true }));
      showToast(t.hologramHint);
    } else {
      setHologram((prev) => ({ ...prev, enabled: false, hudHidden: false }));
    }
  };

  const handleDoubleTapStage = () => {
    if (!hologram.enabled) return;
    setHologram((prev) => ({ ...prev, hudHidden: !prev.hudHidden }));
  };

  const activeAvatar = avatars.find((a) => a.id === settings.avatarId) ?? avatars[0];
  const activePersona = PERSONA_PRESETS[settings.personaId];
  const hideStandardHud = hologram.enabled;

  return (
    <main className="relative h-[100dvh] w-full overflow-hidden bg-[#06070A]">
      <VrmStage
        ref={stageRef}
        avatarUrl={activeAvatar.url}
        analyzer={analyzer}
        lowPowerGraphics={settings.lowPowerGraphics}
        musicReactive={settings.musicReactive}
        hologram={hologram}
        onDoubleTap={handleDoubleTapStage}
        onAvatarError={(msg) => showToast(msg)}
        onAvatarReady={() => setEmotion(activePersona.defaultEmotion)}
      />

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed inset-x-4 top-[calc(env(safe-area-inset-top)+4.2rem)] z-40 mx-auto max-w-sm rounded-full border border-cyan-400/35 bg-black/85 px-4 py-2 text-center text-xs font-medium text-cyan-100 shadow-lg"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {!hideStandardHud && (
        <header className="pointer-events-none fixed inset-x-3 top-[calc(env(safe-area-inset-top)+0.75rem)] z-20 mx-auto flex max-w-2xl items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="glass-surface pointer-events-auto flex min-h-[44px] items-center gap-2.5 rounded-full px-3.5 py-1.5 text-left transition active:scale-[0.98]"
          >
            <span
              className={`h-2.5 w-2.5 rounded-full ${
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
                <span className="text-xs font-semibold text-zinc-100">
                  {activeAvatar.name}
                </span>
                <span data-testid="state-badge" className="font-mono text-[10px] text-cyan-300">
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

          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              data-testid="lang-toggle"
              aria-label={t.labels.language}
              onClick={() => {
                const nextLang = settings.language === "pt-BR" ? "en-US" : "pt-BR";
                updateSettings({
                  ...settings,
                  language: nextLang,
                  ttsVoice: EDGE_VOICES[nextLang][0].id,
                });
              }}
              className="glass-surface flex min-h-[44px] items-center gap-1 rounded-full px-3 text-xs font-mono font-medium text-zinc-200 transition active:scale-[0.97]"
            >
              <Translate size={15} className="text-cyan-400" />
              <span>{settings.language === "pt-BR" ? "PT" : "EN"}</span>
            </button>

            <button
              type="button"
              data-testid="hologram-toggle"
              aria-label={t.hologramOn}
              title={t.hologramOn}
              onClick={handleToggleHologram}
              className="glass-surface flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-cyan-300 transition active:scale-[0.97]"
            >
              <CubeFocus size={20} weight="duotone" />
            </button>

            <button
              type="button"
              data-testid="settings-toggle"
              aria-label={t.settings}
              title={t.settings}
              onClick={() => setSettingsOpen(true)}
              className="glass-surface flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-zinc-200 transition active:scale-[0.97]"
            >
              <Sliders size={20} />
            </button>
          </div>
        </header>
      )}

      {!hideStandardHud && hydrated && settings.llmProvider === "demo" && (
        <div className="pointer-events-none fixed inset-x-4 top-[calc(env(safe-area-inset-top)+4.1rem)] z-10 flex justify-center">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="pointer-events-auto rounded-full border border-white/10 bg-black/55 px-3 py-1 font-mono text-[10px] text-zinc-400 backdrop-blur-md transition hover:text-cyan-300"
          >
            {t.providerDemoBanner}
          </button>
        </div>
      )}

      {!hideStandardHud && settings.showSubtitles && (subtitle || interimText) && (
        <div className="pointer-events-none fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+9.5rem)] z-20 mx-auto max-w-lg">
          <div className="glass-surface rounded-2xl px-4 py-2.5 text-sm leading-relaxed text-zinc-100 shadow-xl">
            {interimText ? (
              <span className="italic text-cyan-300">{interimText}</span>
            ) : (
              <p className="line-clamp-4">{subtitle}</p>
            )}
          </div>
        </div>
      )}

      {!hideStandardHud && (
        <section
          aria-label="Companion controls"
          className="pointer-events-none fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-20 mx-auto flex max-w-xl flex-col gap-2"
        >
          <div className="pointer-events-auto flex items-center justify-between gap-1.5 overflow-x-auto pb-0.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="open-avatar-sheet"
                onClick={() => setSheetOpen(true)}
                className="glass-surface flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium text-zinc-200 transition active:scale-[0.97]"
              >
                <Sparkle size={16} className="text-cyan-400" weight="duotone" />
                <span>{activeAvatar.name}</span>
              </button>

              <button
                type="button"
                data-testid="quick-randomize"
                aria-label={t.randomMode}
                title={t.randomMode}
                onClick={handleRandomize}
                className="glass-surface flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-zinc-200 transition active:scale-[0.97]"
              >
                <Shuffle size={18} />
              </button>

              <button
                type="button"
                data-testid="music-toggle"
                aria-label={t.musicMode}
                aria-pressed={settings.musicReactive}
                onClick={() => void toggleMusicReactive()}
                className={`glass-surface flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full transition active:scale-[0.97] ${
                  settings.musicReactive ? "border-cyan-400/50 text-cyan-300" : "text-zinc-300"
                }`}
              >
                <MusicNotes size={18} weight={settings.musicReactive ? "duotone" : "regular"} />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {installPrompt && (
                <button
                  type="button"
                  onClick={() => {
                    void installPrompt.prompt();
                    setInstallPrompt(null);
                  }}
                  className="glass-surface flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border-cyan-400/40 px-3 text-xs font-medium text-cyan-200"
                >
                  <DownloadSimple size={15} />
                  <span>PWA</span>
                </button>
              )}

              <button
                type="button"
                data-testid="open-chat-drawer"
                onClick={() => setChatOpen(true)}
                className="glass-surface flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium text-zinc-200 transition active:scale-[0.97]"
              >
                <ChatCircleText size={17} className="text-cyan-400" />
                <span>{t.chatHistory}</span>
                {messages.length > 0 && (
                  <span className="rounded-full bg-cyan-400/20 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200">
                    {messages.length}
                  </span>
                )}
              </button>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!inputText.trim()) return;
              const toSend = inputText;
              setInputText("");
              void handleSendMessage(toSend);
            }}
            className="glass-surface pointer-events-auto flex items-center gap-2 rounded-3xl p-1.5 pl-4"
          >
            <input
              type="text"
              data-testid="chat-input"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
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
              onClick={toggleVoiceInput}
              className={`relative flex min-h-[48px] min-w-[48px] items-center justify-center rounded-2xl font-medium transition active:scale-[0.96] ${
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
      )}

      <HologramControls
        config={hologram}
        language={settings.language}
        onChange={setHologram}
        onExit={() => setHologram((prev) => ({ ...prev, enabled: false, hudHidden: false }))}
      />

      <AvatarPersonaSheet
        open={sheetOpen}
        language={settings.language}
        avatars={avatars}
        activeAvatarId={settings.avatarId}
        activePersonaId={settings.personaId}
        musicReactive={settings.musicReactive}
        onClose={() => setSheetOpen(false)}
        onSelectAvatar={(avatarId) => {
          const av = avatars.find((a) => a.id === avatarId);
          updateSettings({
            ...settings,
            avatarId,
            ttsVoice: av
              ? settings.language === "pt-BR"
                ? av.defaultVoicePt
                : av.defaultVoiceEn
              : settings.ttsVoice,
          });
          setSheetOpen(false);
        }}
        onSelectPersona={(personaId: PersonaId) => {
          const p = PERSONA_PRESETS[personaId];
          updateSettings({
            ...settings,
            personaId,
            ttsVoice: settings.language === "pt-BR" ? p.voicePt : p.voiceEn,
          });
          setEmotion(p.defaultEmotion);
        }}
        onRandomize={handleRandomize}
        onUploadVrm={(file) => {
          void saveCustomAvatar(file).then((entry) => {
            setAvatars((prev) => [...prev, entry]);
            updateSettings({ ...settings, avatarId: entry.id });
            showToast(`${entry.name} loaded`);
          });
        }}
        onDeleteCustomAvatar={(id) => {
          void deleteCustomAvatar(id).then(() => {
            setAvatars((prev) => prev.filter((a) => a.id !== id));
            if (settings.avatarId === id) {
              updateSettings({ ...settings, avatarId: BUILTIN_AVATARS[0].id });
            }
          });
        }}
        onToggleMusicReactive={() => void toggleMusicReactive()}
        onTriggerDemoBeat={playDemoBeat}
      />

      <SettingsDrawer
        open={settingsOpen}
        settings={settings}
        memories={memories}
        notes={notes}
        timers={timers}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={updateSettings}
        onAddMemory={(fact) => {
          void upsertMemory(fact, "profile").then(() => refreshLocalData());
        }}
        onDeleteMemory={(id) => {
          void deleteMemory(id).then(() => refreshLocalData());
        }}
        onAddNote={(txt) => {
          void addNote(txt).then(() => refreshLocalData());
        }}
        onToggleNote={(id) => {
          void toggleNote(id).then(() => refreshLocalData());
        }}
        onDeleteNote={(id) => {
          void deleteNote(id).then(() => refreshLocalData());
        }}
        onStartQuickTimer={(seconds, label) => {
          void addTimer(label, seconds).then(() => refreshLocalData());
        }}
        onDeleteTimer={(id) => {
          void deleteTimer(id).then(() => refreshLocalData());
        }}
      />

      <ChatDrawer
        open={chatOpen}
        language={settings.language}
        messages={messages}
        onClose={() => setChatOpen(false)}
        onClear={() => {
          void clearMessages().then(() => {
            setMessages([]);
            setSubtitle("");
          });
        }}
        onQuickPrompt={(prompt) => void handleSendMessage(prompt)}
      />
    </main>
  );
}
