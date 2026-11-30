"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AgendaEvent,
  AvatarEntry,
  CameraFraming,
  ChatMessage,
  CompanionControlCommand,
  CompanionNote,
  CompanionSettings,
  CompanionState,
  CompanionTask,
  CompanionTimer,
  IdleActivity,
  MemoryFact,
  SyncRemoteCommand,
  SyncSnapshotPayload,
} from "@/types/companion";
import { buildCharacterTtsOptions } from "@/lib/chat-runner";
import { PERSONA_PRESETS } from "@/lib/personas";
import {
  listAgendaEvents,
  listMemories,
  listMessages,
  listNotes,
  listTasks,
  listTimers,
  mergeAgendaEvents,
  mergeMemories,
  mergeMessages,
  mergeNotes,
  mergeTasks,
  mergeTimers,
} from "@/lib/storage";
import { CompanionSyncClient, type SyncStatusState } from "@/lib/sync-client";
import type { TTSQueueManager } from "@/lib/tts-queue";

export interface LiveCompanionStatus {
  state: CompanionState;
  idleActivity: IdleActivity;
  trackingSource?: string;
  detectedMeshes?: string[];
}

interface UseCompanionSyncParams {
  hydrated: boolean;
  settings: CompanionSettings;
  settingsRef: React.RefObject<CompanionSettings>;
  avatarsRef: React.RefObject<AvatarEntry[]>;
  ttsRef?: React.RefObject<TTSQueueManager | null>;
  liveStatusRef?: React.RefObject<LiveCompanionStatus>;
  updateSettings: (next: CompanionSettings) => void;
  setMessages?: (msgs: ChatMessage[]) => void;
  setMemories?: (mems: MemoryFact[]) => void;
  setNotes?: (notes: CompanionNote[]) => void;
  setTasks?: (tasks: CompanionTask[]) => void;
  setAgendaEvents?: (events: AgendaEvent[]) => void;
  setTimers?: (timers: CompanionTimer[]) => void;
  setSubtitle?: (text: string) => void;
  showToast?: (msg: string) => void;
  onControlCommand: (cmd: CompanionControlCommand) => void;
  onRemotePrompt?: (text: string) => void;
  onRemoteLiveStatus?: (status: LiveCompanionStatus) => void;
}

export function useCompanionSync({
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
  onControlCommand,
  onRemotePrompt,
  onRemoteLiveStatus,
}: UseCompanionSyncParams) {
  const syncRef = useRef<CompanionSyncClient | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatusState>({
    connected: false,
    lastSyncedAt: 0,
    devices: [],
    error: null,
  });

  // Store latest callback identities in a ref so CompanionSyncClient is instantiated ONCE
  // and never torn down/unconfigured on routine React re-renders.
  const callbacksRef = useRef({
    updateSettings,
    setMessages,
    setMemories,
    setNotes,
    setTasks,
    setAgendaEvents,
    setTimers,
    setSubtitle,
    showToast,
    onControlCommand,
    onRemotePrompt,
    onRemoteLiveStatus,
  });

  useEffect(() => {
    callbacksRef.current = {
      updateSettings,
      setMessages,
      setMemories,
      setNotes,
      setTasks,
      setAgendaEvents,
      setTimers,
      setSubtitle,
      showToast,
      onControlCommand,
      onRemotePrompt,
      onRemoteLiveStatus,
    };
  }, [
    updateSettings,
    setMessages,
    setMemories,
    setNotes,
    setTasks,
    setAgendaEvents,
    setTimers,
    setSubtitle,
    showToast,
    onControlCommand,
    onRemotePrompt,
    onRemoteLiveStatus,
  ]);

  useEffect(() => {
    const client = new CompanionSyncClient({
      getLocalSnapshot: async (): Promise<SyncSnapshotPayload> => {
        const [msgs, mems, nts, tks, ags, tms] = await Promise.all([
          listMessages(80),
          listMemories(),
          listNotes(),
          listTasks(),
          listAgendaEvents(),
          listTimers(),
        ]);
        const cur = settingsRef.current;
        return {
          messages: msgs,
          memories: mems,
          notes: nts,
          tasks: tks,
          agendaEvents: ags,
          timers: tms,
          appearance: cur.sync.syncAppearance
            ? {
                companionName: cur.companionName,
                avatarId: cur.avatarId,
                personaId: cur.personaId,
                llmProvider: cur.llmProvider,
                llmModel: cur.llmModel,
                ttsVoice: cur.ttsVoice,
                ttsProvider: cur.ttsProvider,
                geminiVoice: cur.geminiVoice,
                voiceFx: cur.voiceFx,
                masterVolume: cur.masterVolume,
                muted: cur.muted,
                screenBrightness: cur.screenBrightness,
                ambientSound: cur.ambientSound,
                gamingMode: cur.gamingMode,
                showAmbientClock: cur.showAmbientClock,
                batterySaverMode: cur.batterySaverMode,
                wakeWordEnabled: cur.wakeWordEnabled,
                appearance: cur.appearance,
                wardrobe: cur.wardrobe,
                idleLife: cur.idleLife,
              }
            : undefined,
          liveStatus: liveStatusRef?.current,
          updatedAt: Date.now(),
        };
      },
      onRemoteSnapshot: async (remote) => {
        const cb = callbacksRef.current;
        const [msgs, mems, nts, tks, ags, tms] = await Promise.all([
          mergeMessages(remote.messages ?? []),
          mergeMemories(remote.memories ?? []),
          mergeNotes(remote.notes ?? []),
          mergeTasks(remote.tasks ?? []),
          mergeAgendaEvents(remote.agendaEvents ?? []),
          mergeTimers(remote.timers ?? []),
        ]);
        cb.setMessages?.(msgs);
        cb.setMemories?.(mems);
        cb.setNotes?.(nts);
        cb.setTasks?.(tks);
        cb.setAgendaEvents?.(ags);
        cb.setTimers?.(tms);

        if (remote.liveStatus) {
          cb.onRemoteLiveStatus?.(remote.liveStatus);
        }

        const cur = settingsRef.current;
        if (cur.sync.syncAppearance && remote.appearance) {
          const validAvatar = avatarsRef.current.some(
            (a) => a.id === remote.appearance?.avatarId,
          );
          const remoteProv = remote.appearance.llmProvider;
          const isValidProv =
            remoteProv === "demo" ||
            remoteProv === "groq" ||
            remoteProv === "openrouter" ||
            remoteProv === "gemini" ||
            remoteProv === "ollama";
          const nextLlmProvider =
            isValidProv && (remoteProv !== "demo" || cur.llmProvider === "demo")
              ? remoteProv
              : cur.llmProvider;
          const nextLlmModel =
            typeof remote.appearance.llmModel === "string" && remote.appearance.llmModel.trim()
              ? remote.appearance.llmModel.trim().slice(0, 80)
              : cur.llmModel;

          cb.updateSettings({
            ...cur,
            companionName: remote.appearance.companionName ?? cur.companionName,
            avatarId: validAvatar ? remote.appearance.avatarId : cur.avatarId,
            personaId: remote.appearance.personaId ?? cur.personaId,
            llmProvider: nextLlmProvider,
            llmModel: nextLlmModel,
            ttsVoice: remote.appearance.ttsVoice ?? cur.ttsVoice,
            ttsProvider: remote.appearance.ttsProvider ?? cur.ttsProvider,
            geminiVoice: remote.appearance.geminiVoice ?? cur.geminiVoice,
            voiceFx: remote.appearance.voiceFx ?? cur.voiceFx,
            masterVolume:
              typeof remote.appearance.masterVolume === "number" &&
              Number.isFinite(remote.appearance.masterVolume)
                ? remote.appearance.masterVolume
                : cur.masterVolume,
            muted:
              typeof remote.appearance.muted === "boolean"
                ? remote.appearance.muted
                : cur.muted,
            screenBrightness:
              typeof remote.appearance.screenBrightness === "number" &&
              Number.isFinite(remote.appearance.screenBrightness)
                ? remote.appearance.screenBrightness
                : cur.screenBrightness,
            // Never auto-enable rain audio from passive remote snapshot sync (only explicit off or live command)
            ambientSound:
              remote.appearance.ambientSound === "off" ? "off" : cur.ambientSound,
            gamingMode:
              typeof remote.appearance.gamingMode === "boolean"
                ? remote.appearance.gamingMode
                : cur.gamingMode,
            showAmbientClock:
              typeof remote.appearance.showAmbientClock === "boolean"
                ? remote.appearance.showAmbientClock
                : cur.showAmbientClock,
            batterySaverMode:
              typeof remote.appearance.batterySaverMode === "boolean"
                ? remote.appearance.batterySaverMode
                : cur.batterySaverMode,
            wakeWordEnabled:
              typeof remote.appearance.wakeWordEnabled === "boolean"
                ? remote.appearance.wakeWordEnabled
                : cur.wakeWordEnabled,
            appearance: {
              ...cur.appearance,
              ...remote.appearance.appearance,
            },
            wardrobe: remote.appearance.wardrobe
              ? { ...cur.wardrobe, ...remote.appearance.wardrobe }
              : cur.wardrobe,
            idleLife: remote.appearance.idleLife
              ? { ...cur.idleLife, ...remote.appearance.idleLife }
              : cur.idleLife,
          });
        }
      },
      onRemoteCommand: (cmd: SyncRemoteCommand) => {
        const cb = callbacksRef.current;
        if (cmd.kind === "speak" && ttsRef?.current) {
          const cur = settingsRef.current;
          const persona = PERSONA_PRESETS[cur.personaId] ?? PERSONA_PRESETS.openbot;
          const av = avatarsRef.current.find((a) => a.id === cur.avatarId);
          cb.setSubtitle?.(cmd.payload);
          ttsRef.current.enqueue(cmd.payload, buildCharacterTtsOptions(cur, av, persona));
        } else if (cmd.kind === "prompt" && cb.onRemotePrompt) {
          cb.showToast?.(`${cmd.fromLabel}: ${cmd.payload.slice(0, 42)}`);
          cb.onRemotePrompt(cmd.payload);
        } else if (cmd.kind === "set-framing") {
          cb.onControlCommand({ cameraFraming: cmd.payload as CameraFraming });
        } else if (cmd.kind === "set-avatar") {
          cb.onControlCommand({ avatarId: cmd.payload });
        } else if (cmd.kind === "control") {
          try {
            const parsed = JSON.parse(cmd.payload) as CompanionControlCommand;
            cb.onControlCommand(parsed);
          } catch {
            // ignore malformed remote control payload
          }
        }
      },
      onStatusChange: setSyncStatus,
    });
    syncRef.current = client;
    return () => client.stop();
  }, [avatarsRef, liveStatusRef, settingsRef, ttsRef]);

  useEffect(() => {
    if (!hydrated) return;
    syncRef.current?.setPollInterval(settings.batterySaverMode ? 12000 : 3000);
    syncRef.current?.configure(settings.sync);
  }, [hydrated, settings.sync, settings.batterySaverMode]);

  const pushNow = useCallback((): Promise<void> => {
    if (settingsRef.current.sync.enabled && syncRef.current) {
      return syncRef.current.pushNow();
    }
    return Promise.resolve();
  }, [settingsRef]);

  const syncNow = useCallback((): Promise<void> => {
    if (!syncRef.current) return Promise.resolve();
    return syncRef.current.pushNow().then(() => syncRef.current?.pullNow());
  }, []);

  const sendRemotePrompt = useCallback(
    (text: string): Promise<boolean> =>
      syncRef.current?.sendRemoteCommand("prompt", text) ?? Promise.resolve(false),
    [],
  );

  const sendRemoteSpeak = useCallback(
    (text: string): Promise<boolean> =>
      syncRef.current?.sendRemoteCommand("speak", text) ?? Promise.resolve(false),
    [],
  );

  const sendRemoteControl = useCallback(
    (cmd: CompanionControlCommand): Promise<boolean> =>
      syncRef.current?.sendRemoteCommand("control", JSON.stringify(cmd)) ?? Promise.resolve(false),
    [],
  );

  return {
    syncStatus,
    pushNow,
    syncNow,
    sendRemotePrompt,
    sendRemoteSpeak,
    sendRemoteControl,
  };
}
