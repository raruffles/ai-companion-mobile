"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type {
  AvatarAppearanceConfig,
  AvatarEntry,
  CameraFraming,
  ChatMessage,
  CompanionControlCommand,
  CompanionNote,
  CompanionSettings,
  CompanionState,
  CompanionTask,
  CompanionTimer,
  DeviceActionRequest,
  EmotionTag,
  HologramConfig,
  MemoryFact,
  PersonaId,
  SyncConfig,
} from "@/types/companion";
import { BUILTIN_AVATARS, pickRandomCombination } from "@/lib/avatars";
import { runCompanionChatPipeline } from "@/lib/chat-runner";
import { applyCompanionControlCommand } from "@/lib/companion-controls";
import { runSafeDeviceAction } from "@/lib/device-actions";
import { UI_COPY } from "@/lib/i18n";
import { AudioLipSyncAnalyzer } from "@/lib/lip-sync";
import { buildPromptContext, extractLocalMemories } from "@/lib/memory-summarizer";
import { PERSONA_PRESETS } from "@/lib/personas";
import { SpeechInputController } from "@/lib/speech-input";
import {
  addNote,
  addTask,
  addTimer,
  clearMessages,
  DEFAULT_SETTINGS,
  deleteCustomAvatar,
  deleteMemory,
  deleteNote,
  deleteTask,
  deleteTimer,
  listCustomAvatars,
  listMemories,
  listMessages,
  listNotes,
  listTasks,
  listTimers,
  loadSettings,
  markTimerTriggered,
  saveCustomAvatar,
  saveMessage,
  saveRemoteAvatarUrl,
  saveSettings,
  toggleNote,
  toggleTask,
  upsertMemory,
} from "@/lib/storage";
import { TTSQueueManager } from "@/lib/tts-queue";
import { useCompanionSync } from "@/hooks/useCompanionSync";
import { useWakeLock } from "@/hooks/useWakeLock";
import { AssistantOverlay } from "./AssistantOverlay";
import { AvatarPersonaSheet } from "./AvatarPersonaSheet";
import { ChatDrawer } from "./ChatDrawer";
import { HologramControls } from "./HologramControls";
import { OpenBotHubSheet } from "./OpenBotHubSheet";
import { SettingsDrawer } from "./SettingsDrawer";
import { SyncBridgeSheet } from "./SyncBridgeSheet";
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

const OVERLAY_AUTO_HIDE_MS = 9500;

export function CompanionClient() {
  const stageRef = useRef<VrmStageHandle>(null);
  const analyzer = useMemo(() => new AudioLipSyncAnalyzer(), []);
  const ttsRef = useRef<TTSQueueManager | null>(null);
  const sttRef = useRef<SpeechInputController | null>(null);
  const musicStreamRef = useRef<MediaStream | null>(null);
  const overlayTimerRef = useRef<number | null>(null);
  const subtitleTimerRef = useRef<number | null>(null);
  const voiceUnlockedRef = useRef(false);
  const syncPushRef = useRef<() => void>(() => {});
  const syncSendPromptRef = useRef<(text: string) => Promise<boolean>>(() =>
    Promise.resolve(false),
  );

  const [settings, setSettings] = useState<CompanionSettings>(DEFAULT_SETTINGS);
  const [hydrated, setHydrated] = useState(false);
  const [avatars, setAvatars] = useState<AvatarEntry[]>(BUILTIN_AVATARS);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [memories, setMemories] = useState<MemoryFact[]>([]);
  const [notes, setNotes] = useState<CompanionNote[]>([]);
  const [tasks, setTasks] = useState<CompanionTask[]>([]);
  const [timers, setTimers] = useState<CompanionTimer[]>([]);

  const [state, setState] = useState<CompanionState>("idle");
  const [emotion, setEmotion] = useState<EmotionTag>("neutral");
  const [subtitle, setSubtitle] = useState("");
  const [interimText, setInterimText] = useState("");
  const [inputText, setInputText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Zero-chrome full-screen default: nothing visible until user taps or requests by voice
  const [overlayVisible, setOverlayVisible] = useState(false);
  const [hologram, setHologram] = useState<HologramConfig>(DEFAULT_HOLOGRAM);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [agentOpen, setAgentOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const settingsRef = useRef(settings);
  const messagesRef = useRef(messages);
  const memoriesRef = useRef(memories);
  const avatarsRef = useRef(avatars);
  const isListeningRef = useRef(isListening);
  const anyModalOpen = sheetOpen || settingsOpen || chatOpen || agentOpen || syncOpen;

  useEffect(() => {
    settingsRef.current = settings;
    messagesRef.current = messages;
    memoriesRef.current = memories;
    avatarsRef.current = avatars;
    isListeningRef.current = isListening;
  }, [settings, messages, memories, avatars, isListening]);

  const { active: wakeLockActive } = useWakeLock(true);
  const t = UI_COPY[settings.language];
  const showToast = useCallback((msg: string) => setToast(msg), []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  const scheduleOverlayAutoHide = useCallback(() => {
    if (overlayTimerRef.current !== null) {
      window.clearTimeout(overlayTimerRef.current);
      overlayTimerRef.current = null;
    }
    if (!overlayVisible || anyModalOpen || inputText.trim().length > 0) return;
    overlayTimerRef.current = window.setTimeout(() => {
      setOverlayVisible(false);
    }, OVERLAY_AUTO_HIDE_MS);
  }, [overlayVisible, anyModalOpen, inputText]);

  useEffect(() => {
    scheduleOverlayAutoHide();
    return () => {
      if (overlayTimerRef.current !== null) window.clearTimeout(overlayTimerRef.current);
    };
  }, [scheduleOverlayAutoHide]);

  useEffect(() => {
    if (subtitleTimerRef.current !== null) {
      window.clearTimeout(subtitleTimerRef.current);
      subtitleTimerRef.current = null;
    }
    if (!subtitle || state === "talking" || state === "thinking") return;
    subtitleTimerRef.current = window.setTimeout(() => setSubtitle(""), 3500);
    return () => {
      if (subtitleTimerRef.current !== null) window.clearTimeout(subtitleTimerRef.current);
    };
  }, [subtitle, state]);

  const updateSettings = useCallback((next: CompanionSettings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  const refreshLocalData = useCallback(async (pushToSync = true) => {
    const [mems, nts, tks, tms] = await Promise.all([
      listMemories(),
      listNotes(),
      listTasks(),
      listTimers(),
    ]);
    setMemories(mems);
    setNotes(nts);
    setTasks(tks);
    setTimers(tms);
    if (pushToSync) syncPushRef.current();
  }, []);

  const toggleFullscreen = useCallback(async (force?: boolean) => {
    if (typeof document === "undefined") return;
    try {
      const active = Boolean(document.fullscreenElement);
      const want = force !== undefined ? force : !active;
      if (want && !active && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      } else if (!want && active && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // ignore fullscreen gesture restriction
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && overlayVisible && !anyModalOpen) {
        setOverlayVisible(false);
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [overlayVisible, anyModalOpen]);

  useEffect(() => {
    void (async () => {
      try {
        let loaded = loadSettings();
        if (typeof window !== "undefined") {
          const params = new URLSearchParams(window.location.search);
          const pairCode = params.get("pair")?.trim().toUpperCase();
          if (pairCode && /^[A-Z0-9-]{6,32}$/.test(pairCode)) {
            loaded = { ...loaded, sync: { ...loaded.sync, enabled: true, roomCode: pairCode } };
            saveSettings(loaded);
            window.history.replaceState({}, "", window.location.pathname);
          }
        }
        setSettings(loaded);
        setHydrated(true);

        const [msgs, customAvs] = await Promise.all([listMessages(80), listCustomAvatars()]);
        setMessages(msgs);
        if (customAvs.length > 0) setAvatars([...BUILTIN_AVATARS, ...customAvs]);
        await refreshLocalData(false);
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
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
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
        sttRef.current?.pauseForTts();
        setState("talking");
      } else {
        sttRef.current?.resumeAfterTts();
        setState((prev) =>
          prev === "talking"
            ? isListeningRef.current || settingsRef.current.alwaysOnVoice
              ? "listening"
              : "idle"
            : prev,
        );
      }
    });
    ttsRef.current = manager;
    return () => {
      manager.stop();
      analyzer.dispose();
    };
  }, [analyzer]);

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

  const handleControlCommand = useCallback(
    (cmd: CompanionControlCommand) => {
      const applied = applyCompanionControlCommand(
        settingsRef.current,
        cmd,
        avatarsRef.current,
      );
      if (applied.changed) {
        updateSettings(applied.nextSettings);
        if (applied.appearanceChanged) syncPushRef.current();
      }
      if (applied.nextEmotion) setEmotion(applied.nextEmotion);
      if (typeof cmd.alwaysOnVoice === "boolean") {
        if (cmd.alwaysOnVoice) void sttRef.current?.start({ silentError: true });
        else sttRef.current?.stop();
      }
      if (cmd.triggerAction) stageRef.current?.triggerAction(cmd.triggerAction);
      if (typeof cmd.fullscreen === "boolean") void toggleFullscreen(cmd.fullscreen);
      if (cmd.hideOverlay) setOverlayVisible(false);
      if (cmd.openPanel) {
        setSheetOpen(cmd.openPanel === "avatars");
        setSettingsOpen(cmd.openPanel === "settings");
        setChatOpen(cmd.openPanel === "chat");
        setAgentOpen(cmd.openPanel === "agent");
        setSyncOpen(cmd.openPanel === "sync");
        if (cmd.openPanel === "hologram") {
          setOverlayVisible(false);
          setHologram((prev) => ({ ...prev, enabled: true, hudHidden: true }));
        } else if (cmd.openPanel === "none") {
          setOverlayVisible(false);
        }
      }
    },
    [toggleFullscreen, updateSettings],
  );

  const handleDeviceAction = useCallback(
    async (req: DeviceActionRequest) =>
      runSafeDeviceAction(req, {
        sendToPc: (text) => syncSendPromptRef.current(text),
        openBotWebhookUrl: settingsRef.current.sync.openBotWebhookUrl,
      }),
    [],
  );

  const handleSendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text) return;

      ttsRef.current?.stop();
      analyzer.ensureContext();
      setInterimText("");

      const activeSettings = settingsRef.current;
      const persona = PERSONA_PRESETS[activeSettings.personaId] ?? PERSONA_PRESETS.openbot;

      const userMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content: text,
        originDevice: activeSettings.sync.deviceLabel,
        createdAt: Date.now(),
      };

      const nextHistory = [...messagesRef.current, userMsg];
      setMessages(nextHistory);
      void saveMessage(userMsg);
      syncPushRef.current();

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
          onControlCommand: handleControlCommand,
          onDeviceAction: handleDeviceAction,
        });

        if (result.text) {
          const assistantMsg: ChatMessage = {
            id: crypto.randomUUID(),
            role: "assistant",
            content: result.text,
            emotion: result.emotion,
            action: result.action,
            toolsUsed: result.toolsUsed.length > 0 ? result.toolsUsed : undefined,
            originDevice: activeSettings.sync.deviceLabel,
            createdAt: Date.now(),
          };
          setMessages((prev) => [...prev, assistantMsg]);
          void saveMessage(assistantMsg);
          syncPushRef.current();
        }

        await ttsRef.current?.waitUntilIdle();
        setState((prev) =>
          prev === "talking" || prev === "thinking"
            ? isListeningRef.current
              ? "listening"
              : "idle"
            : prev,
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Erro ao processar resposta");
        setState(isListeningRef.current ? "listening" : "idle");
        setEmotion("sad");
      }
    },
    [analyzer, handleControlCommand, handleDeviceAction, refreshLocalData, showToast],
  );

  const { syncStatus, pushNow, syncNow, sendRemotePrompt } = useCompanionSync({
    hydrated,
    settings,
    settingsRef,
    avatarsRef,
    ttsRef,
    updateSettings,
    setMessages,
    setMemories,
    setNotes,
    setTasks,
    setTimers,
    setSubtitle,
    showToast,
    onControlCommand: handleControlCommand,
    onRemotePrompt: (text) => void handleSendMessage(text),
  });

  useEffect(() => {
    syncPushRef.current = pushNow;
    syncSendPromptRef.current = sendRemotePrompt;
  }, [pushNow, sendRemotePrompt]);

  useEffect(() => {
    const stt = new SpeechInputController({
      onInterim: (text) => setInterimText(text),
      onFinal: (text) => {
        setInterimText("");
        void handleSendMessage(text);
      },
      onVoiceActivity: (level) => stageRef.current?.setUserMicEnergy(level),
      onBargeIn: () => ttsRef.current?.stop(),
      onStateChange: (listening) => {
        setIsListening(listening);
        setState((prev) =>
          prev === "talking" || prev === "thinking" ? prev : listening ? "listening" : "idle",
        );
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
      continuous: settings.alwaysOnVoice || settings.continuousListening,
      groqApiKey: settings.apiKeys.groq,
    });
  }, [
    settings.language,
    settings.sttProvider,
    settings.alwaysOnVoice,
    settings.continuousListening,
    settings.apiKeys.groq,
  ]);

  // Silent Always-On Voice auto-unlock on first user gesture (zero blocking banner)
  useEffect(() => {
    if (!hydrated || !settings.alwaysOnVoice) return;
    const unlockAlwaysOn = () => {
      if (voiceUnlockedRef.current || !settingsRef.current.alwaysOnVoice) return;
      voiceUnlockedRef.current = true;
      try {
        analyzer.ensureContext();
      } catch {
        // ignore
      }
      if (!sttRef.current?.isActive()) {
        void sttRef.current?.start({ silentError: true });
      }
    };
    window.addEventListener("pointerdown", unlockAlwaysOn, { once: true, passive: true });
    window.addEventListener("keydown", unlockAlwaysOn, { once: true, passive: true });
    return () => {
      window.removeEventListener("pointerdown", unlockAlwaysOn);
      window.removeEventListener("keydown", unlockAlwaysOn);
    };
  }, [hydrated, settings.alwaysOnVoice, analyzer]);

  const toggleVoiceInput = () => {
    analyzer.ensureContext();
    voiceUnlockedRef.current = true;
    if (isListening) {
      sttRef.current?.stop();
      if (settings.alwaysOnVoice) updateSettings({ ...settings, alwaysOnVoice: false });
    } else {
      ttsRef.current?.stop();
      if (!settings.alwaysOnVoice) {
        updateSettings({ ...settings, alwaysOnVoice: true, continuousListening: true });
      }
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
    if (!settings.musicReactive) updateSettings({ ...settings, musicReactive: true });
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

  const handleSelectFraming = (framing: CameraFraming) => {
    updateSettings({
      ...settings,
      appearance: { ...settings.appearance, cameraFraming: framing },
    });
    pushNow();
  };

  const handleUpdateAppearance = (appearance: AvatarAppearanceConfig) => {
    updateSettings({ ...settings, appearance });
    pushNow();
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
      appearance: { ...settings.appearance, studioTheme: pick.studioTheme },
    });
    const av = avatars.find((a) => a.id === pick.avatarId);
    const per = PERSONA_PRESETS[pick.personaId];
    setEmotion(per.defaultEmotion);
    showToast(`${av?.name ?? "VRM"} • ${per.name}`);
  };

  const activeAvatar = avatars.find((a) => a.id === settings.avatarId) ?? avatars[0];
  const activePersona = PERSONA_PRESETS[settings.personaId] ?? PERSONA_PRESETS.openbot;
  const pendingTasksCount = tasks.filter((tk) => !tk.done).length;

  return (
    <main className="relative h-[100dvh] w-full overflow-hidden bg-[#06070A]">
      <VrmStage
        ref={stageRef}
        avatarUrl={activeAvatar.url}
        analyzer={analyzer}
        state={state}
        appearance={settings.appearance}
        lowPowerGraphics={settings.lowPowerGraphics}
        musicReactive={settings.musicReactive}
        hologram={hologram}
        onSingleTap={() => {
          if (hologram.enabled) return;
          if (settings.autoFullscreen && !isFullscreen) void toggleFullscreen(true);
          setOverlayVisible((prev) => !prev);
        }}
        onDoubleTap={() => {
          if (hologram.enabled) {
            setHologram((prev) => ({ ...prev, hudHidden: !prev.hudHidden }));
          }
        }}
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

      <AnimatePresence>
        {!hologram.enabled && settings.showSubtitles && (subtitle || interimText) && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.2 }}
            className={`pointer-events-none fixed inset-x-4 z-20 mx-auto max-w-lg ${
              overlayVisible
                ? "bottom-[calc(env(safe-area-inset-bottom)+12.5rem)]"
                : "bottom-[calc(env(safe-area-inset-bottom)+1.5rem)]"
            }`}
          >
            <div className="glass-surface rounded-2xl px-4 py-2.5 text-sm leading-relaxed text-zinc-100 shadow-xl">
              {interimText ? (
                <span className="italic text-cyan-300">{interimText}</span>
              ) : (
                <p className="line-clamp-4">{subtitle}</p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AssistantOverlay
        visible={overlayVisible && !hologram.enabled}
        hydrated={hydrated}
        settings={settings}
        activeAvatar={activeAvatar}
        activePersona={activePersona}
        state={state}
        isListening={isListening}
        isFullscreen={isFullscreen}
        wakeLockActive={wakeLockActive}
        messagesCount={messages.length}
        pendingTasksCount={pendingTasksCount}
        syncStatus={syncStatus}
        inputText={inputText}
        hasInstallPrompt={Boolean(installPrompt)}
        onInputChange={setInputText}
        onSubmitInput={() => {
          if (!inputText.trim()) return;
          const toSend = inputText;
          setInputText("");
          void handleSendMessage(toSend);
        }}
        onHideOverlay={() => setOverlayVisible(false)}
        onResetActivity={scheduleOverlayAutoHide}
        onUpdateSettings={updateSettings}
        onSelectFraming={handleSelectFraming}
        onToggleMic={toggleVoiceInput}
        onToggleFullscreen={() => void toggleFullscreen()}
        onToggleHologram={() => {
          if (!hologram.enabled) {
            setOverlayVisible(false);
            setHologram((prev) => ({ ...prev, enabled: true, hudHidden: true }));
            showToast(t.hologramHint);
          } else {
            setHologram((prev) => ({ ...prev, enabled: false, hudHidden: false }));
          }
        }}
        onToggleMusic={() => void toggleMusicReactive()}
        onRandomize={handleRandomize}
        onOpenAvatars={() => setSheetOpen(true)}
        onOpenAgent={() => setAgentOpen(true)}
        onOpenSync={() => setSyncOpen(true)}
        onOpenChat={() => setChatOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onTriggerInstall={() => {
          if (!installPrompt) return;
          void installPrompt.prompt();
          setInstallPrompt(null);
        }}
      />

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
        appearance={settings.appearance}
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
          pushNow();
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
        onUpdateAppearance={handleUpdateAppearance}
        onPreviewEmotion={setEmotion}
        onPreviewAction={(clip) => stageRef.current?.triggerAction(clip)}
        onRandomize={handleRandomize}
        onUploadVrm={(file) => {
          void saveCustomAvatar(file).then((entry) => {
            setAvatars((prev) => [...prev, entry]);
            updateSettings({ ...settings, avatarId: entry.id });
            showToast(`${entry.name} loaded`);
          });
        }}
        onAddRemoteVrmUrl={(name, url) => {
          void saveRemoteAvatarUrl(name, url)
            .then((entry) => {
              setAvatars((prev) => [...prev, entry]);
              updateSettings({ ...settings, avatarId: entry.id });
              showToast(`${entry.name} loaded`);
            })
            .catch((err) => {
              showToast(err instanceof Error ? err.message : "Invalid VRM URL");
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

      <OpenBotHubSheet
        open={agentOpen}
        language={settings.language}
        tasks={tasks}
        onClose={() => setAgentOpen(false)}
        onAddTask={(input) => void addTask(input).then(() => refreshLocalData())}
        onToggleTask={(id) => void toggleTask(id).then(() => refreshLocalData())}
        onDeleteTask={(id) => void deleteTask(id).then(() => refreshLocalData())}
        onRunAgentPrompt={(prompt) => void handleSendMessage(prompt)}
        onOpenSync={() => setSyncOpen(true)}
      />

      <SyncBridgeSheet
        open={syncOpen}
        language={settings.language}
        sync={settings.sync}
        status={syncStatus}
        onClose={() => setSyncOpen(false)}
        onUpdateSync={(nextSync: SyncConfig) => updateSettings({ ...settings, sync: nextSync })}
        onSyncNow={() => {
          syncNow();
          showToast(settings.language === "pt-BR" ? "Sincronizando..." : "Syncing...");
        }}
        onSendRemoteSpeak={(text) => {
          void sendRemotePrompt(text).then((ok) => {
            showToast(
              ok
                ? settings.language === "pt-BR"
                  ? "Enviado ao dispositivo pareado!"
                  : "Sent to paired device!"
                : settings.language === "pt-BR"
                  ? "Falha ao enviar — verifique a sala Sync"
                  : "Send failed — check Sync room",
            );
          });
        }}
      />

      <SettingsDrawer
        open={settingsOpen}
        settings={settings}
        memories={memories}
        notes={notes}
        timers={timers}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={updateSettings}
        onSelectFraming={handleSelectFraming}
        onOpenSync={() => setSyncOpen(true)}
        onOpenAgent={() => setAgentOpen(true)}
        onAddMemory={(fact) => void upsertMemory(fact, "profile").then(() => refreshLocalData())}
        onDeleteMemory={(id) => void deleteMemory(id).then(() => refreshLocalData())}
        onAddNote={(txt) => void addNote(txt).then(() => refreshLocalData())}
        onToggleNote={(id) => void toggleNote(id).then(() => refreshLocalData())}
        onDeleteNote={(id) => void deleteNote(id).then(() => refreshLocalData())}
        onStartQuickTimer={(seconds, label) =>
          void addTimer(label, seconds).then(() => refreshLocalData())
        }
        onDeleteTimer={(id) => void deleteTimer(id).then(() => refreshLocalData())}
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
