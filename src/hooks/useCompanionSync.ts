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
  CompanionTask,
  CompanionTimer,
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

interface UseCompanionSyncParams {
  hydrated: boolean;
  settings: CompanionSettings;
  settingsRef: React.RefObject<CompanionSettings>;
  avatarsRef: React.RefObject<AvatarEntry[]>;
  ttsRef: React.RefObject<TTSQueueManager | null>;
  updateSettings: (next: CompanionSettings) => void;
  setMessages: (msgs: ChatMessage[]) => void;
  setMemories: (mems: MemoryFact[]) => void;
  setNotes: (notes: CompanionNote[]) => void;
  setTasks: (tasks: CompanionTask[]) => void;
  setAgendaEvents: (events: AgendaEvent[]) => void;
  setTimers: (timers: CompanionTimer[]) => void;
  setSubtitle: (text: string) => void;
  showToast: (msg: string) => void;
  onControlCommand: (cmd: CompanionControlCommand) => void;
  onRemotePrompt: (text: string) => void;
}

export function useCompanionSync({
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
  setAgendaEvents,
  setTimers,
  setSubtitle,
  showToast,
  onControlCommand,
  onRemotePrompt,
}: UseCompanionSyncParams) {
  const syncRef = useRef<CompanionSyncClient | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatusState>({
    connected: false,
    lastSyncedAt: 0,
    devices: [],
    error: null,
  });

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
                avatarId: cur.avatarId,
                personaId: cur.personaId,
                appearance: cur.appearance,
              }
            : undefined,
          updatedAt: Date.now(),
        };
      },
      onRemoteSnapshot: async (remote) => {
        const [msgs, mems, nts, tks, ags, tms] = await Promise.all([
          mergeMessages(remote.messages ?? []),
          mergeMemories(remote.memories ?? []),
          mergeNotes(remote.notes ?? []),
          mergeTasks(remote.tasks ?? []),
          mergeAgendaEvents(remote.agendaEvents ?? []),
          mergeTimers(remote.timers ?? []),
        ]);
        setMessages(msgs);
        setMemories(mems);
        setNotes(nts);
        setTasks(tks);
        setAgendaEvents(ags);
        setTimers(tms);

        const cur = settingsRef.current;
        if (cur.sync.syncAppearance && remote.appearance) {
          const validAvatar = avatarsRef.current.some(
            (a) => a.id === remote.appearance?.avatarId,
          );
          updateSettings({
            ...cur,
            avatarId: validAvatar ? remote.appearance.avatarId : cur.avatarId,
            personaId: remote.appearance.personaId ?? cur.personaId,
            appearance: {
              ...cur.appearance,
              ...remote.appearance.appearance,
            },
          });
        }
      },
      onRemoteCommand: (cmd: SyncRemoteCommand) => {
        if (cmd.kind === "speak") {
          const cur = settingsRef.current;
          const persona = PERSONA_PRESETS[cur.personaId] ?? PERSONA_PRESETS.openbot;
          const av = avatarsRef.current.find((a) => a.id === cur.avatarId);
          setSubtitle(cmd.payload);
          ttsRef.current?.enqueue(cmd.payload, buildCharacterTtsOptions(cur, av, persona));
        } else if (cmd.kind === "prompt") {
          showToast(`PC (${cmd.fromLabel}): ${cmd.payload.slice(0, 42)}`);
          onRemotePrompt(cmd.payload);
        } else if (cmd.kind === "set-framing") {
          onControlCommand({ cameraFraming: cmd.payload as CameraFraming });
        } else if (cmd.kind === "set-avatar") {
          onControlCommand({ avatarId: cmd.payload });
        }
      },
      onStatusChange: setSyncStatus,
    });
    syncRef.current = client;
    return () => client.stop();
  }, [
    avatarsRef,
    onControlCommand,
    onRemotePrompt,
    setAgendaEvents,
    setMemories,
    setMessages,
    setNotes,
    setSubtitle,
    setTasks,
    setTimers,
    settingsRef,
    showToast,
    ttsRef,
    updateSettings,
  ]);

  useEffect(() => {
    if (!hydrated) return;
    syncRef.current?.configure(settings.sync);
  }, [hydrated, settings.sync]);

  const pushNow = useCallback(() => {
    if (settingsRef.current.sync.enabled) {
      void syncRef.current?.pushNow();
    }
  }, [settingsRef]);

  const syncNow = useCallback(() => {
    void syncRef.current?.pushNow().then(() => syncRef.current?.pullNow());
  }, []);

  const sendRemotePrompt = useCallback(
    (text: string): Promise<boolean> =>
      syncRef.current?.sendRemoteCommand("prompt", text) ?? Promise.resolve(false),
    [],
  );

  return { syncStatus, pushNow, syncNow, sendRemotePrompt };
}
