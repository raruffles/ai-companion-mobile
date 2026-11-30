"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BatteryCharging,
  CornersOut,
  Microphone,
  MicrophoneSlash,
  X,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import type {
  AgendaEvent,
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
  IdleActivity,
  IdleLifeConfig,
  MemoryFact,
  PersonaId,
  PresenceTrackingMode,
  SyncConfig,
  VoiceFxMode,
  WardrobeConfig,
} from "@/types/companion";
import {
  BUILTIN_AVATARS,
  pickRandomCombination,
  resolveEffectiveVoiceFx,
} from "@/lib/avatars";
import { buildCharacterTtsOptions, runCompanionChatPipeline } from "@/lib/chat-runner";
import { applyCompanionControlCommand } from "@/lib/companion-controls";
import { runSafeDeviceAction } from "@/lib/device-actions";
import { UI_COPY } from "@/lib/i18n";
import { AudioLipSyncAnalyzer } from "@/lib/lip-sync";
import { buildPromptContext, extractLocalMemories } from "@/lib/memory-summarizer";
import { PERSONA_PRESETS } from "@/lib/personas";
import { sanitizeTextForSpeech } from "@/lib/sentence-splitter";
import { SpeechInputController } from "@/lib/speech-input";
import {
  addAgendaEvent,
  addNote,
  addTask,
  addTimer,
  clearMessages,
  DEFAULT_SETTINGS,
  deleteAgendaEvent,
  deleteMemory,
  deleteNote,
  deleteTask,
  deleteTimer,
  getTodayIsoDate,
  listAgendaEvents,
  listCustomAvatars,
  listMemories,
  listMessages,
  listNotes,
  listTasks,
  listTimers,
  loadSettings,
  markAgendaReminded,
  markTimerTriggered,
  saveMessage,
  saveSettings,
  toggleNote,
  toggleTask,
  upsertMemory,
} from "@/lib/storage";
import { TTSQueueManager } from "@/lib/tts-queue";
import { extractWakeWordCommand } from "@/lib/wake-word";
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

const OVERLAY_AUTO_HIDE_MS = 18000;

export function CompanionClient() {
  const stageRef = useRef<VrmStageHandle>(null);
  const analyzer = useMemo(() => new AudioLipSyncAnalyzer(), []);
  const ttsRef = useRef<TTSQueueManager | null>(null);
  const sttRef = useRef<SpeechInputController | null>(null);
  const musicStreamRef = useRef<MediaStream | null>(null);
  const overlayTimerRef = useRef<number | null>(null);
  const subtitleTimerRef = useRef<number | null>(null);
  const voiceUnlockedRef = useRef(false);
  const sttStartedRef = useRef(false);
  const wakeActiveUntilRef = useRef(0);
  const chatAbortRef = useRef<AbortController | null>(null);
  const turnSeqRef = useRef(0);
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
  const [agendaEvents, setAgendaEvents] = useState<AgendaEvent[]>([]);
  const [timers, setTimers] = useState<CompanionTimer[]>([]);

  const [state, setState] = useState<CompanionState>("idle");
  const [idleActivity, setIdleActivity] = useState<IdleActivity>("entering");
  const [trackingSource, setTrackingSource] = useState("sensors");
  const [detectedMeshes, setDetectedMeshes] = useState<string[]>([]);
  const [emotion, setEmotion] = useState<EmotionTag>("neutral");
  const [subtitle, setSubtitle] = useState("");
  const [interimText, setInterimText] = useState("");
  const [inputText, setInputText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isStandalonePwa, setIsStandalonePwa] = useState(false);
  const [fsPromptDismissed, setFsPromptDismissed] = useState(false);
  const [clockDisplay, setClockDisplay] = useState<{ time: string; date: string } | null>(null);
  const [batteryInfo, setBatteryInfo] = useState<{
    levelPct: number;
    charging: boolean;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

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
  const agendaEventsRef = useRef(agendaEvents);
  const tasksRef = useRef(tasks);
  const notesRef = useRef(notes);
  const avatarsRef = useRef(avatars);
  const isListeningRef = useRef(isListening);
  const lastSpokenRef = useRef<{ text: string; at: number }>({ text: "", at: 0 });
  const liveStatusRef = useRef({
    state,
    idleActivity,
    trackingSource,
    detectedMeshes,
  });
  const anyModalOpen = sheetOpen || settingsOpen || chatOpen || agentOpen || syncOpen;

  useEffect(() => {
    settingsRef.current = settings;
    messagesRef.current = messages;
    memoriesRef.current = memories;
    agendaEventsRef.current = agendaEvents;
    tasksRef.current = tasks;
    notesRef.current = notes;
    avatarsRef.current = avatars;
    isListeningRef.current = isListening;
    liveStatusRef.current = { state, idleActivity, trackingSource, detectedMeshes };
  }, [
    settings,
    messages,
    memories,
    agendaEvents,
    tasks,
    notes,
    avatars,
    isListening,
    state,
    idleActivity,
    trackingSource,
    detectedMeshes,
  ]);

  // In Battery Saver Mode, release Screen Wake Lock during passive idle/sleep so the phone saves power
  const { active: wakeLockActive } = useWakeLock(
    !settings.batterySaverMode || state === "talking" || state === "thinking",
  );
  const t = UI_COPY[settings.language];
  const showToast = useCallback((msg: string) => setToast(msg), []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2400);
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
    settingsRef.current = next;
    setSettings(next);
    saveSettings(next);
  }, []);

  const refreshLocalData = useCallback(async (pushToSync = true) => {
    const [mems, nts, tks, ags, tms] = await Promise.all([
      listMemories(),
      listNotes(),
      listTasks(),
      listAgendaEvents(),
      listTimers(),
    ]);
    setMemories(mems);
    setNotes(nts);
    setTasks(tks);
    setAgendaEvents(ags);
    setTimers(tms);
    if (pushToSync) syncPushRef.current();
  }, []);

  const speakCharacterPhrase = useCallback(
    (
      text: string,
      customSettings?: CompanionSettings,
      customAvatar?: AvatarEntry,
      interrupt = true,
    ) => {
      const activeSettings = customSettings ?? settingsRef.current;
      const av =
        customAvatar ??
        avatarsRef.current.find((a) => a.id === activeSettings.avatarId) ??
        avatarsRef.current[0];
      const persona = PERSONA_PRESETS[activeSettings.personaId] ?? PERSONA_PRESETS.openbot;
      const fx = resolveEffectiveVoiceFx(activeSettings.voiceFx, av);
      const cleanSpeech = sanitizeTextForSpeech(text);
      const willSpeak =
        Boolean(cleanSpeech) && !activeSettings.muted && activeSettings.masterVolume > 0.01;
      voiceUnlockedRef.current = true;
      analyzer.ensureContext();
      analyzer.setVoiceFx(fx);
      analyzer.setVolume(activeSettings.masterVolume, activeSettings.muted);
      if (fx === "robot" || fx === "cyber-ai") {
        analyzer.playCharacterCue(fx);
      }
      setSubtitle(text);
      if (interrupt) ttsRef.current?.stop();
      if (willSpeak) {
        sttRef.current?.pauseForTts();
        lastSpokenRef.current = { text, at: Date.now() };
        ttsRef.current?.enqueue(text, buildCharacterTtsOptions(activeSettings, av, persona));
      }
    },
    [analyzer],
  );

  // Keep Web Audio DSP, master volume, and ambient soundscape synced to settings
  useEffect(() => {
    const av = avatars.find((a) => a.id === settings.avatarId);
    const fx = resolveEffectiveVoiceFx(settings.voiceFx, av);
    analyzer.setVoiceFx(fx);
    analyzer.setVolume(settings.masterVolume, settings.muted);
    if (voiceUnlockedRef.current || settings.ambientSound === "off") {
      analyzer.setAmbientSound(settings.ambientSound);
    }
  }, [
    analyzer,
    avatars,
    settings.avatarId,
    settings.voiceFx,
    settings.masterVolume,
    settings.muted,
    settings.ambientSound,
  ]);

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
    if (typeof window === "undefined") return;
    const updateClock = () => {
      const now = new Date();
      const loc = settingsRef.current.language === "pt-BR" ? "pt-BR" : "en-US";
      setClockDisplay({
        time: new Intl.DateTimeFormat(loc, { hour: "2-digit", minute: "2-digit" }).format(now),
        date: new Intl.DateTimeFormat(loc, { weekday: "short", day: "2-digit", month: "short" }).format(now),
      });
    };
    const rafId = window.requestAnimationFrame(() => {
      const standalone =
        window.matchMedia?.("(display-mode: standalone)").matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true;
      setIsStandalonePwa(standalone);
      setIsFullscreen(Boolean(document.fullscreenElement));
      updateClock();
    });
    const clockId = window.setInterval(updateClock, 15000);

    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && overlayVisible && !anyModalOpen) {
        setOverlayVisible(false);
      }
    };
    const unlockAudio = () => {
      voiceUnlockedRef.current = true;
      analyzer.ensureContext();
    };
    document.addEventListener("fullscreenchange", onFsChange);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", unlockAudio, { passive: true });

    // Real Battery Status API monitor for the flush top-edge status bar
    interface BatteryManagerLike extends EventTarget {
      level: number;
      charging: boolean;
    }
    let batteryMgr: BatteryManagerLike | null = null;
    const syncBattery = () => {
      if (!batteryMgr) return;
      const pct = Math.round(Math.min(1, Math.max(0, batteryMgr.level)) * 100);
      setBatteryInfo({ levelPct: pct, charging: Boolean(batteryMgr.charging) });
    };
    const navBat = navigator as unknown as {
      getBattery?: () => Promise<BatteryManagerLike>;
    };
    let alive = true;
    if (typeof navBat.getBattery === "function") {
      void navBat
        .getBattery()
        .then((bm) => {
          if (!alive) return;
          batteryMgr = bm;
          syncBattery();
          bm.addEventListener("levelchange", syncBattery);
          bm.addEventListener("chargingchange", syncBattery);
        })
        .catch(() => {});
    }

    return () => {
      alive = false;
      if (batteryMgr) {
        batteryMgr.removeEventListener("levelchange", syncBattery);
        batteryMgr.removeEventListener("chargingchange", syncBattery);
      }
      window.cancelAnimationFrame(rafId);
      window.clearInterval(clockId);
      document.removeEventListener("fullscreenchange", onFsChange);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", unlockAudio);
    };
  }, [overlayVisible, anyModalOpen, analyzer]);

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
        // Keep STT paused while an LLM chat turn is still thinking; handleSendMessage finally resumes it.
        if (liveStatusRef.current.state !== "thinking") {
          sttRef.current?.resumeAfterTts();
        }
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
      chatAbortRef.current?.abort();
      musicStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      musicStreamRef.current = null;
      manager.stop();
      analyzer.dispose();
    };
  }, [analyzer]);

  // Countdown timers + Alexa-style spoken Agenda reminders
  useEffect(() => {
    if (timers.length === 0 && agendaEvents.length === 0) return;
    const interval = window.setInterval(() => {
      const now = Date.now();
      for (const tm of timers) {
        if (!tm.triggered && tm.targetAt <= now) {
          void markTimerTriggered(tm.id).then(() => refreshLocalData());
          showToast(`⏰ ${tm.label}`);
          stageRef.current?.triggerAction("clapping");
          speakCharacterPhrase(
            settingsRef.current.language === "pt-BR"
              ? `Tempo esgotado para ${tm.label}!`
              : `Timer finished for ${tm.label}!`,
            undefined,
            undefined,
            false,
          );
        }
      }

      const today = getTodayIsoDate();
      const d = new Date();
      const hhmm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
      for (const ev of agendaEvents) {
        if (!ev.reminded && ev.date === today && ev.time === hhmm) {
          void markAgendaReminded(ev.id).then(() => refreshLocalData());
          showToast(`📅 ${ev.time} — ${ev.title}`);
          stageRef.current?.triggerAction("surprised");
          speakCharacterPhrase(
            settingsRef.current.language === "pt-BR"
              ? `Lembrete da agenda agora às ${ev.time}: ${ev.title}.`
              : `Calendar reminder now at ${ev.time}: ${ev.title}.`,
            undefined,
            undefined,
            false,
          );
        }
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [timers, agendaEvents, refreshLocalData, showToast, speakCharacterPhrase]);

  const handleControlCommand = useCallback(
    (cmd: CompanionControlCommand) => {
      const applied = applyCompanionControlCommand(
        settingsRef.current,
        cmd,
        avatarsRef.current,
      );
      if (applied.changed) {
        if (cmd.ambientSound && cmd.ambientSound !== "off") {
          voiceUnlockedRef.current = true;
        }
        updateSettings(applied.nextSettings);
        if (applied.appearanceChanged) syncPushRef.current();
      }
      if (applied.hudFeedback) showToast(applied.hudFeedback);
      if (applied.nextEmotion) setEmotion(applied.nextEmotion);
      if (applied.idleAction) stageRef.current?.triggerIdleAction(applied.idleAction);
      if (applied.avatarChanged) {
        const av = applied.avatarChanged;
        const greeting = av.voiceProfile?.greeting[applied.nextSettings.language];
        if (greeting) {
          speakCharacterPhrase(greeting, applied.nextSettings, av);
        }
      }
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
    [showToast, speakCharacterPhrase, toggleFullscreen, updateSettings],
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

      chatAbortRef.current?.abort();
      const controller = new AbortController();
      chatAbortRef.current = controller;
      const myTurnId = ++turnSeqRef.current;

      // Stop any previous TTS first, THEN pause STT so stop()'s speaking=false never undoes pauseForTts()
      ttsRef.current?.stop();
      sttRef.current?.pauseForTts();
      voiceUnlockedRef.current = true;
      stageRef.current?.notifyInteraction();
      analyzer.ensureContext();
      setInterimText("");

      const activeSettings = settingsRef.current;
      const persona = PERSONA_PRESETS[activeSettings.personaId] ?? PERSONA_PRESETS.openbot;
      const activeAv =
        avatarsRef.current.find((a) => a.id === activeSettings.avatarId) ??
        avatarsRef.current[0];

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

      setState("thinking");
      setEmotion("thinking");
      setSubtitle("");

      // Extract & persist local memories BEFORE building context so she remembers immediately on the same turn!
      let currentMemories = memoriesRef.current;
      try {
        const extracted = await extractLocalMemories(text, activeSettings.language);
        if (extracted.length > 0) {
          currentMemories = await listMemories();
          memoriesRef.current = currentMemories;
          setMemories(currentMemories);
          syncPushRef.current();
        }
      } catch {
        // continue gracefully if IndexedDB unavailable
      }

      if (turnSeqRef.current !== myTurnId || controller.signal.aborted) return;

      const { memorySummary, recentMessages } = buildPromptContext(
        nextHistory,
        currentMemories,
        activeSettings.language,
        14,
        {
          agendaEvents: agendaEventsRef.current,
          tasks: tasksRef.current,
          notes: notesRef.current,
        },
      );

      try {
        const result = await runCompanionChatPipeline({
          settings: activeSettings,
          avatar: activeAv,
          persona,
          memorySummary,
          recentMessages,
          tts: ttsRef.current,
          signal: controller.signal,
          onSubtitle: (s) => {
            if (turnSeqRef.current === myTurnId) setSubtitle(s);
          },
          onEmotion: (em) => {
            if (turnSeqRef.current === myTurnId) setEmotion(em);
          },
          onAction: (act) => {
            if (turnSeqRef.current === myTurnId) stageRef.current?.triggerAction(act);
          },
          onDataChanged: () => void refreshLocalData(),
          onControlCommand: handleControlCommand,
          onDeviceAction: handleDeviceAction,
        });

        if (turnSeqRef.current !== myTurnId || controller.signal.aborted) return;

        if (result.text) {
          lastSpokenRef.current = { text: result.text, at: Date.now() };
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
        if (turnSeqRef.current !== myTurnId) return;
        lastSpokenRef.current = { text: lastSpokenRef.current.text, at: Date.now() };
        setState((prev) =>
          prev === "talking" || prev === "thinking"
            ? isListeningRef.current
              ? "listening"
              : "idle"
            : prev,
        );
      } catch (err) {
        if (controller.signal.aborted || turnSeqRef.current !== myTurnId) return;
        showToast(err instanceof Error ? err.message : "Erro ao processar resposta");
        setState(isListeningRef.current ? "listening" : "idle");
        setEmotion("sad");
      } finally {
        if (turnSeqRef.current === myTurnId) {
          sttRef.current?.resumeAfterTts();
        }
      }
    },
    [analyzer, handleControlCommand, handleDeviceAction, refreshLocalData, showToast],
  );

  const handleRemotePrompt = useCallback(
    (text: string) => {
      void handleSendMessage(text);
    },
    [handleSendMessage],
  );

  const { syncStatus, pushNow, syncNow, sendRemotePrompt } = useCompanionSync({
    hydrated,
    settings,
    settingsRef,
    avatarsRef,
    ttsRef,
    liveStatusRef,
    updateSettings,
    setMessages,
    setMemories,
    setNotes,
    setTasks,
    setAgendaEvents,
    setTimers,
    setSubtitle,
    showToast,
    onControlCommand: handleControlCommand,
    onRemotePrompt: handleRemotePrompt,
  });

  useEffect(() => {
    syncPushRef.current = pushNow;
    syncSendPromptRef.current = sendRemotePrompt;
  }, [pushNow, sendRemotePrompt]);

  useEffect(() => {
    const isLikelySelfEcho = (heard: string): boolean => {
      const spoken = lastSpokenRef.current;
      if (!spoken.text || Date.now() - spoken.at > 4500) return false;
      const norm = (s: string) =>
        s
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/[^a-z0-9\s]/g, " ")
          .replace(/\s+/g, " ")
          .trim();
      const h = norm(heard);
      const s = norm(spoken.text);
      if (h.length < 4 || !s) return false;
      if (h.length >= 10 && s.includes(h)) return true;
      const hWords = h.split(" ").filter((w) => w.length > 2);
      if (hWords.length < 3) return false;
      const sSet = new Set(s.split(" "));
      const hits = hWords.filter((w) => sSet.has(w)).length;
      return hits / hWords.length >= 0.72;
    };

    const stt = new SpeechInputController({
      onInterim: (text) => setInterimText(text),
      onFinal: (text) => {
        setInterimText("");
        if (isLikelySelfEcho(text)) return;
        const cur = settingsRef.current;
        if (cur.wakeWordEnabled && Date.now() > wakeActiveUntilRef.current) {
          const av =
            avatarsRef.current.find((a) => a.id === cur.avatarId) ?? avatarsRef.current[0];
          const activeName =
            av.id === "hikari" ? cur.companionName || av.name : av.name;
          const wake = extractWakeWordCommand(text, activeName);
          if (!wake.matched) {
            return;
          }
          wakeActiveUntilRef.current = Date.now() + 18_000;
          if (!wake.command) {
            stageRef.current?.notifyInteraction();
            speakCharacterPhrase(
              cur.language === "pt-BR"
                ? "Oi! Pode falar, tô te ouvindo!"
                : "Hey! Go ahead, I'm listening!",
            );
            return;
          }
          void handleSendMessage(wake.command);
          return;
        }
        if (cur.wakeWordEnabled) {
          wakeActiveUntilRef.current = Date.now() + 18_000;
        }
        void handleSendMessage(text);
      },
      onVoiceActivity: (level) => stageRef.current?.setUserMicEnergy(level),
      onBargeIn: () => {
        if (liveStatusRef.current.state === "talking") {
          ttsRef.current?.stop();
        }
      },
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
  }, [handleSendMessage, showToast, speakCharacterPhrase]);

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

  useEffect(() => {
    if (!hydrated || !settings.alwaysOnVoice) return;
    // Separate sttStartedRef from voiceUnlockedRef so first tap NEVER skips starting voice recognition!
    const unlockAlwaysOn = () => {
      if (sttStartedRef.current || !settingsRef.current.alwaysOnVoice) return;
      sttStartedRef.current = true;
      voiceUnlockedRef.current = true;
      try {
        analyzer.ensureContext();
        if (settingsRef.current.ambientSound !== "off") {
          analyzer.setAmbientSound(settingsRef.current.ambientSound);
        }
      } catch {
        // ignore
      }
      if (!sttRef.current?.isActive()) {
        void sttRef.current?.start({ silentError: true }).then((started) => {
          if (!started) sttStartedRef.current = false;
        });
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
      sttStartedRef.current = false;
      sttRef.current?.stop();
      if (settings.alwaysOnVoice) updateSettings({ ...settings, alwaysOnVoice: false });
      showToast(settings.language === "pt-BR" ? "🎤 Microfone pausado" : "🎤 Microphone paused");
    } else {
      ttsRef.current?.stop();
      sttStartedRef.current = true;
      if (!settings.alwaysOnVoice) {
        updateSettings({ ...settings, alwaysOnVoice: true, continuousListening: true });
      }
      void sttRef.current?.start().then((ok) => {
        if (ok) {
          showToast(
            settingsRef.current.wakeWordEnabled
              ? `🎤 Ouvindo! Diga "Ei ${settingsRef.current.companionName}"`
              : "🎤 Escuta automática ativa — pode falar!",
          );
        } else {
          sttStartedRef.current = false;
        }
      });
    }
  };

  const toggleMusicReactive = async () => {
    const next = !settingsRef.current.musicReactive;
    updateSettings({ ...settingsRef.current, musicReactive: next });
    if (next && typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!settingsRef.current.musicReactive) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        musicStreamRef.current?.getTracks().forEach((tr) => tr.stop());
        musicStreamRef.current = stream;
        analyzer.connectMicrophone(stream);
      } catch {
        showToast(
          settingsRef.current.language === "pt-BR"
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
    voiceUnlockedRef.current = true;
    const ctx = analyzer.ensureContext();
    if (!settingsRef.current.musicReactive) {
      updateSettings({ ...settingsRef.current, musicReactive: true });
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
      // Route exclusively through analyzer -> masterGain so mute & master volume are obeyed
      analyzer.connectNode(gain);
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
    const next: CompanionSettings = {
      ...settings,
      avatarId: pick.avatarId,
      personaId: pick.personaId,
      ttsVoice: pick.ttsVoice,
      appearance: { ...settings.appearance, studioTheme: pick.studioTheme },
    };
    updateSettings(next);
    const av = avatars.find((a) => a.id === pick.avatarId);
    const per = PERSONA_PRESETS[pick.personaId];
    setEmotion(per.defaultEmotion);
    showToast(`${av?.name ?? "VRM"} • ${per.name}`);
    if (av?.voiceProfile) {
      speakCharacterPhrase(av.voiceProfile.greeting[next.language], next, av);
    }
  };

  const activeAvatar = avatars.find((a) => a.id === settings.avatarId) ?? avatars[0];
  const activePersona = PERSONA_PRESETS[settings.personaId] ?? PERSONA_PRESETS.openbot;
  const pendingCount =
    tasks.filter((tk) => !tk.done).length +
    agendaEvents.filter((e) => e.date >= getTodayIsoDate()).length;
  const dimmerOpacity = Math.max(0, Math.min(0.65, 1 - settings.screenBrightness));

  return (
    <main className="relative h-[100dvh] w-full overflow-hidden bg-[#06070A]">
      {hydrated ? (
        <VrmStage
          ref={stageRef}
          avatarUrl={activeAvatar.url}
          analyzer={analyzer}
          state={state}
          appearance={settings.appearance}
          wardrobe={settings.wardrobe}
          idleLife={settings.idleLife}
          lowPowerGraphics={settings.lowPowerGraphics}
          batterySaverMode={settings.batterySaverMode}
          uiOccluded={anyModalOpen}
          language={settings.language}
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
          onAvatarReady={(meta) => {
            setEmotion(activePersona.defaultEmotion);
            setDetectedMeshes(meta.detectedMeshes);
          }}
          onIdleActivityChange={(act) => {
            setIdleActivity(act);
          }}
          onProactiveCallout={(callout) => {
            setEmotion(callout.emotion);
            setSubtitle(callout.text);
            if (
              voiceUnlockedRef.current &&
              !settingsRef.current.muted &&
              settingsRef.current.idleLife.idlePersonality === "proactive"
            ) {
              speakCharacterPhrase(callout.text, undefined, undefined, false);
            }
          }}
          onTrackingSourceChange={setTrackingSource}
        />
      ) : (
        <div className="h-full w-full bg-[#06070A]" />
      )}

      {/* Flush Top-Edge Native-Style Status Bar (Clock + Real Battery Bar + Live Voice Indicator) */}
      {hydrated &&
        !hologram.enabled &&
        !overlayVisible &&
        !anyModalOpen && (
          <div
            data-testid="top-status-bar"
            className="pointer-events-none fixed inset-x-0 top-[max(env(safe-area-inset-top),2px)] z-20 flex items-center justify-between px-3 py-1 select-none"
          >
            {/* Left edge: subtle notch-aligned time & date */}
            {settings.showAmbientClock && clockDisplay ? (
              <div
                data-testid="ambient-clock"
                className="flex items-baseline gap-1.5 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]"
              >
                <span className="font-mono text-[13px] font-semibold leading-none tracking-tight text-zinc-100/95">
                  {clockDisplay.time}
                </span>
                <span className="text-[10px] capitalize text-zinc-400/90">
                  {clockDisplay.date}
                </span>
              </div>
            ) : (
              <span />
            )}

            {/* Right edge: 1-tap Mic indicator + ECO badge + Real Battery Meter */}
            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                type="button"
                data-testid="top-mic-pill"
                onClick={toggleVoiceInput}
                aria-label={isListening ? "Microfone ativo" : "Ativar microfone"}
                className={`flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] backdrop-blur-sm transition ${
                  isListening
                    ? "border-emerald-400/45 bg-black/55 text-emerald-300"
                    : "border-white/15 bg-black/45 text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {isListening ? (
                  <>
                    <Microphone size={11} weight="fill" className="text-emerald-400" />
                    <span>
                      {settings.wakeWordEnabled
                        ? `Ei ${settings.companionName}`
                        : "Ouvindo"}
                    </span>
                  </>
                ) : (
                  <>
                    <MicrophoneSlash size={11} />
                    <span>Voz</span>
                  </>
                )}
              </button>

              {settings.batterySaverMode && (
                <button
                  type="button"
                  data-testid="eco-ambient-badge"
                  onClick={() => setOverlayVisible(true)}
                  aria-label="Modo economia de bateria ativo"
                  className="flex items-center gap-1 rounded-full border border-emerald-400/40 bg-black/65 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300"
                >
                  <BatteryCharging size={11} weight="fill" />
                  <span>ECO</span>
                </button>
              )}

              {/* Real Battery Bar aligned at the very top-right edge */}
              <div
                data-testid="top-battery-bar"
                title={
                  batteryInfo
                    ? `Bateria: ${batteryInfo.levelPct}%${batteryInfo.charging ? " (Carregando)" : ""}`
                    : "Energia do dispositivo"
                }
                className="flex items-center gap-1.5 rounded-full bg-black/45 px-2 py-0.5 font-mono text-[10px] text-zinc-200 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]"
              >
                {batteryInfo ? (
                  <>
                    <span
                      className={
                        batteryInfo.charging
                          ? "text-emerald-300"
                          : batteryInfo.levelPct <= 20
                            ? "text-rose-400"
                            : "text-zinc-200"
                      }
                    >
                      {batteryInfo.charging ? "⚡" : ""}
                      {batteryInfo.levelPct}%
                    </span>
                    <span className="relative flex h-2.5 w-5 items-center rounded-[3px] border border-zinc-300/70 p-[1px]">
                      <span
                        className={`block h-full rounded-[1.5px] transition-all ${
                          batteryInfo.charging
                            ? "bg-emerald-400"
                            : batteryInfo.levelPct <= 20
                              ? "bg-rose-400"
                              : batteryInfo.levelPct <= 45
                                ? "bg-amber-400"
                                : "bg-zinc-100"
                        }`}
                        style={{ width: `${Math.max(8, batteryInfo.levelPct)}%` }}
                      />
                      <span className="absolute -right-[3px] top-1/2 h-1 w-[2px] -translate-y-1/2 rounded-r bg-zinc-300/70" />
                    </span>
                  </>
                ) : (
                  <span className="flex items-center gap-1 text-zinc-300">
                    <span className="relative flex h-2.5 w-5 items-center rounded-[3px] border border-zinc-400/60 p-[1px]">
                      <span className="block h-full w-full rounded-[1.5px] bg-emerald-400/80" />
                      <span className="absolute -right-[3px] top-1/2 h-1 w-[2px] -translate-y-1/2 rounded-r bg-zinc-400/60" />
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

      {/* 1-Tap True Fullscreen Prompt Pill (auto-hides once in Fullscreen or installed PWA) */}
      {hydrated &&
        settings.autoFullscreen &&
        !isFullscreen &&
        !isStandalonePwa &&
        !fsPromptDismissed &&
        !overlayVisible &&
        !anyModalOpen &&
        !hologram.enabled && (
          <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+1.1rem)] z-30 flex justify-center px-4">
            <div className="flex items-center gap-1 rounded-full border border-cyan-400/35 bg-black/80 p-1 pl-3.5 shadow-2xl backdrop-blur-xl">
              <button
                type="button"
                data-testid="enter-fullscreen-pill"
                onClick={() => {
                  voiceUnlockedRef.current = true;
                  analyzer.ensureContext();
                  void toggleFullscreen(true);
                  setFsPromptDismissed(true);
                }}
                className="flex min-h-[36px] items-center gap-1.5 pr-1 text-xs font-semibold text-cyan-100 active:scale-[0.98]"
              >
                <CornersOut size={15} className="text-cyan-400" weight="bold" />
                <span>
                  {settings.language === "pt-BR"
                    ? "Tocar para Tela Cheia"
                    : "Tap for Fullscreen"}
                </span>
              </button>
              <button
                type="button"
                aria-label="Fechar aviso tela cheia"
                onClick={() => setFsPromptDismissed(true)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 hover:bg-white/10 hover:text-zinc-200"
              >
                <X size={13} />
              </button>
            </div>
          </div>
        )}

      {/* Alexa/Google Hardware-Safe Screen Dimmer Layer */}
      {dimmerOpacity > 0.01 && (
        <div
          aria-hidden="true"
          data-testid="brightness-dimmer"
          className="pointer-events-none fixed inset-0 z-10 bg-black transition-opacity duration-300"
          style={{ opacity: dimmerOpacity }}
        />
      )}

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
        idleActivity={idleActivity}
        isListening={isListening}
        isFullscreen={isFullscreen}
        wakeLockActive={wakeLockActive}
        messagesCount={messages.length}
        pendingCount={pendingCount}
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
        onUpdateSettings={(next) => {
          updateSettings(next);
          void pushNow();
        }}
        onSelectFraming={handleSelectFraming}
        onVolumeDelta={(delta) => handleControlCommand({ volumeDelta: delta })}
        onToggleMute={() => handleControlCommand({ muted: !settings.muted })}
        onToggleGamingMode={() => handleControlCommand({ gamingMode: !settings.gamingMode })}
        onToggleBatterySaver={() =>
          handleControlCommand({ batterySaverMode: !settings.batterySaverMode })
        }
        onCycleTracking={() => {
          const order: PresenceTrackingMode[] = ["camera", "sensors", "off"];
          const curIdx = order.indexOf(settings.idleLife.trackingMode);
          const nextMode = order[(curIdx + 1) % order.length];
          handleControlCommand({ trackingMode: nextMode });
        }}
        onToggleSleep={() =>
          handleControlCommand({
            idleAction: idleActivity === "sleeping" ? "wake" : "sleep",
          })
        }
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

      {sheetOpen && (
        <AvatarPersonaSheet
          open={sheetOpen}
          language={settings.language}
          avatars={avatars}
          activeAvatarId={settings.avatarId}
          activePersonaId={settings.personaId}
          appearance={settings.appearance}
          wardrobe={settings.wardrobe}
          idleLife={settings.idleLife}
          detectedMeshes={detectedMeshes}
          voiceFx={settings.voiceFx}
          musicReactive={settings.musicReactive}
          onClose={() => setSheetOpen(false)}
          onSelectAvatar={(avatarId) => {
            const av = avatars.find((a) => a.id === avatarId);
            const next: CompanionSettings = {
              ...settings,
              avatarId,
              ttsVoice: av
                ? settings.language === "pt-BR"
                  ? av.defaultVoicePt
                  : av.defaultVoiceEn
                : settings.ttsVoice,
            };
            updateSettings(next);
            pushNow();
            if (av?.voiceProfile) {
              speakCharacterPhrase(av.voiceProfile.greeting[next.language], next, av);
            }
          }}
          onSelectPersona={(personaId: PersonaId) => {
            const p = PERSONA_PRESETS[personaId];
            const cur = settingsRef.current;
            updateSettings({
              ...cur,
              personaId,
              gamingMode: personaId === "gamer",
              ttsVoice: cur.language === "pt-BR" ? p.voicePt : p.voiceEn,
            });
            void pushNow();
            setEmotion(p.defaultEmotion);
          }}
          onUpdateAppearance={handleUpdateAppearance}
          onUpdateWardrobe={(nextWardrobe: WardrobeConfig) => {
            updateSettings({
              ...settingsRef.current,
              wardrobe: nextWardrobe,
              appearance: {
                ...settingsRef.current.appearance,
                rimColor: nextWardrobe.accentColor || settingsRef.current.appearance.rimColor,
              },
            });
            pushNow();
          }}
          onUpdateIdleLife={(nextIdle: IdleLifeConfig) => {
            updateSettings({ ...settingsRef.current, idleLife: nextIdle });
            pushNow();
          }}
          onTriggerIdleAction={(act) => handleControlCommand({ idleAction: act })}
          onSelectVoiceFx={(fx: VoiceFxMode) => {
            const next = { ...settingsRef.current, voiceFx: fx };
            updateSettings(next);
            void pushNow();
            speakCharacterPhrase(activeAvatar.voiceProfile.greeting[next.language], next, activeAvatar);
          }}
          onTestAvatarVoice={() =>
            speakCharacterPhrase(activeAvatar.voiceProfile.greeting[settings.language])
          }
          onPreviewEmotion={setEmotion}
          onPreviewAction={(clip) => stageRef.current?.triggerAction(clip)}
          onRandomize={handleRandomize}
          onToggleMusicReactive={() => void toggleMusicReactive()}
          onTriggerDemoBeat={playDemoBeat}
        />
      )}

      {agentOpen && (
        <OpenBotHubSheet
          open={agentOpen}
          language={settings.language}
          settings={settings}
          tasks={tasks}
          agendaEvents={agendaEvents}
          onClose={() => setAgentOpen(false)}
          onUpdateSettings={(next) => {
            if (next.ambientSound !== "off") voiceUnlockedRef.current = true;
            updateSettings(next);
            void pushNow();
          }}
          onToggleGamingMode={() => handleControlCommand({ gamingMode: !settings.gamingMode })}
          onAddTask={(input) => void addTask(input).then(() => refreshLocalData())}
          onToggleTask={(id) => void toggleTask(id).then(() => refreshLocalData())}
          onDeleteTask={(id) => void deleteTask(id).then(() => refreshLocalData())}
          onAddAgendaEvent={(input) => void addAgendaEvent(input).then(() => refreshLocalData())}
          onDeleteAgendaEvent={(id) => void deleteAgendaEvent(id).then(() => refreshLocalData())}
          onStartQuickTimer={(seconds, label) => {
            void addTimer(label, seconds).then(() => refreshLocalData());
            showToast(`⏱️ ${label}`);
          }}
          onRunAgentPrompt={(prompt) => void handleSendMessage(prompt)}
          onOpenSync={() => setSyncOpen(true)}
        />
      )}

      {syncOpen && (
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
      )}

      {settingsOpen && (
        <SettingsDrawer
          open={settingsOpen}
          settings={settings}
          syncStatus={syncStatus}
          memories={memories}
          notes={notes}
          timers={timers}
          onClose={() => setSettingsOpen(false)}
          onUpdateSettings={(next) => {
          updateSettings(next);
          void pushNow();
        }}
          onSelectFraming={handleSelectFraming}
          onTestAvatarVoice={() =>
            speakCharacterPhrase(activeAvatar.voiceProfile.greeting[settings.language])
          }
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
      )}

      {chatOpen && (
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
      )}
    </main>
  );
}
