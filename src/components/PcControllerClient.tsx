"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  ArrowsClockwise,
  Atom,
  Brain,
  CalendarPlus,
  Camera,
  ChatCircleText,
  Check,
  CloudRain,
  Compass,
  Copy,
  Desktop,
  DeviceMobile,
  DownloadSimple,
  GameController,
  HandWaving,
  Moon,
  PaperPlaneTilt,
  PersonSimpleWalk,
  Plug,
  Plus,
  QrCode,
  Sliders,
  SpeakerHigh,
  SpeakerLow,
  SpeakerSlash,
  Sun,
  Trash,
  TShirt,
} from "@phosphor-icons/react";
import type {
  AgendaEvent,
  AmbientSoundId,
  AvatarEntry,
  CameraFraming,
  ChatMessage,
  CompanionControlCommand,
  CompanionNote,
  CompanionSettings,
  CompanionTask,
  CompanionTimer,
  MemoryFact,
  PersonaId,
  PresenceTrackingMode,
  VoiceFxMode,
  WardrobeConfig,
} from "@/types/companion";
import {
  BUILTIN_AVATARS,
  CAMERA_FRAMING_OPTIONS,
  VOICE_FX_OPTIONS,
} from "@/lib/avatars";
import { applyCompanionControlCommand } from "@/lib/companion-controls";
import { EDGE_VOICES, PERSONA_LIST } from "@/lib/personas";
import {
  addAgendaEvent,
  addNote,
  addTask,
  clearMessages,
  DEFAULT_SETTINGS,
  deleteAgendaEvent,
  deleteMemory,
  deleteNote,
  deleteTask,
  exportAgendaToIcs,
  generateRoomCode,
  getTodayIsoDate,
  listAgendaEvents,
  listMemories,
  listMessages,
  listNotes,
  listTasks,
  listTimers,
  loadSettings,
  saveSettings,
  toggleNote,
  toggleTask,
  upsertMemory,
} from "@/lib/storage";
import { useCompanionSync, type LiveCompanionStatus } from "@/hooks/useCompanionSync";
import { WardrobePanel } from "./WardrobePanel";

type PcTab = "live" | "wardrobe" | "history" | "memory" | "pair";

export function PcControllerClient() {
  const [tab, setTab] = useState<PcTab>("live");
  const [hydrated, setHydrated] = useState(false);
  const [settings, setSettings] = useState<CompanionSettings>(DEFAULT_SETTINGS);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [memories, setMemories] = useState<MemoryFact[]>([]);
  const [notes, setNotes] = useState<CompanionNote[]>([]);
  const [tasks, setTasks] = useState<CompanionTask[]>([]);
  const [agendaEvents, setAgendaEvents] = useState<AgendaEvent[]>([]);
  const [timers, setTimers] = useState<CompanionTimer[]>([]);
  const [remoteStatus, setRemoteStatus] = useState<LiveCompanionStatus>({
    state: "idle",
    idleActivity: "present",
    trackingSource: "sensors",
    detectedMeshes: [],
  });
  const [toast, setToast] = useState<string | null>(null);

  // Inputs
  const [remoteInput, setRemoteInput] = useState("");
  const [speakOnlyInput, setSpeakOnlyInput] = useState("");
  const [historyQuery, setHistoryQuery] = useState("");
  const [newMemoryText, setNewMemoryText] = useState("");
  const [newMemoryCat, setNewMemoryCat] = useState<MemoryFact["category"]>("preference");
  const [newAgendaTitle, setNewAgendaTitle] = useState("");
  const [newAgendaDate, setNewAgendaDate] = useState(getTodayIsoDate);
  const [newAgendaTime, setNewAgendaTime] = useState("15:00");
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newNoteText, setNewNoteText] = useState("");
  const [draftRoom, setDraftRoom] = useState<string | null>(null);
  const [qrUrl, setQrUrl] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);

  const settingsRef = useRef(settings);
  const avatarsRef = useRef<AvatarEntry[]>(BUILTIN_AVATARS);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2400);
    return () => window.clearTimeout(id);
  }, [toast]);

  const updateSettings = useCallback((next: CompanionSettings) => {
    settingsRef.current = next;
    setSettings(next);
    // Preserve distinct PC controller deviceId only in memory/sessionStorage so opening / and /pc
    // in the same browser never collides deviceId and BroadcastChannel/API sync works across tabs.
    const baseSettings = loadSettings();
    saveSettings({
      ...next,
      sync: {
        ...next.sync,
        deviceId: baseSettings.sync.deviceId || next.sync.deviceId.replace(/-pc$/, ""),
        deviceType: baseSettings.sync.deviceType,
        deviceLabel: baseSettings.sync.deviceLabel,
      },
    });
  }, []);

  const refreshLocal = useCallback(async () => {
    const [msgs, mems, nts, tks, ags, tms] = await Promise.all([
      listMessages(80),
      listMemories(),
      listNotes(),
      listTasks(),
      listAgendaEvents(),
      listTimers(),
    ]);
    setMessages(msgs);
    setMemories(mems);
    setNotes(nts);
    setTasks(tks);
    setAgendaEvents(ags);
    setTimers(tms);
  }, []);

  useEffect(() => {
    void (async () => {
      const base = loadSettings();
      const roomCode = base.sync.roomCode || generateRoomCode();
      if (!base.sync.roomCode) {
        saveSettings({
          ...base,
          sync: { ...base.sync, enabled: true, roomCode },
        });
      }
      const pcDeviceId = `${base.sync.deviceId || crypto.randomUUID()}-pc`;
      const loaded: CompanionSettings = {
        ...base,
        sync: {
          ...base.sync,
          enabled: true,
          roomCode,
          deviceId: pcDeviceId,
          deviceType: "pc",
          deviceLabel: "PC Controller",
        },
      };
      settingsRef.current = loaded;
      setSettings(loaded);
      setHydrated(true);
      try {
        await refreshLocal();
      } catch {
        // ignore IDB init error
      }
    })();
  }, [refreshLocal]);

  const handleLocalControlMirror = useCallback(
    (cmd: CompanionControlCommand) => {
      const applied = applyCompanionControlCommand(
        settingsRef.current,
        cmd,
        avatarsRef.current,
      );
      if (applied.changed) updateSettings(applied.nextSettings);
    },
    [updateSettings],
  );

  const {
    syncStatus,
    pushNow,
    syncNow,
    sendRemotePrompt,
    sendRemoteSpeak,
    sendRemoteControl,
  } = useCompanionSync({
    hydrated,
    settings,
    settingsRef,
    avatarsRef,
    updateSettings,
    setMessages,
    setMemories,
    setNotes,
    setTasks,
    setAgendaEvents,
    setTimers,
    showToast,
    onControlCommand: handleLocalControlMirror,
    onRemoteLiveStatus: setRemoteStatus,
  });

  const pairUrl =
    typeof window !== "undefined" && settings.sync.roomCode
      ? `${window.location.origin}/?pair=${encodeURIComponent(settings.sync.roomCode)}`
      : "";

  useEffect(() => {
    if (!pairUrl) return;
    let alive = true;
    void QRCode.toDataURL(pairUrl, {
      width: 210,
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
  }, [pairUrl]);

  const dispatchRemoteControl = (cmd: CompanionControlCommand, label?: string) => {
    const applied = applyCompanionControlCommand(
      settingsRef.current,
      cmd,
      avatarsRef.current,
    );
    if (applied.changed) {
      updateSettings(applied.nextSettings);
    }
    void sendRemoteControl(cmd).then(() => pushNow());
    if (label || applied.hudFeedback) {
      showToast(label || applied.hudFeedback || "Enviado para o celular");
    }
  };

  const handleApplyAndSyncAll = async () => {
    const cur = settingsRef.current;
    const fullCmd: CompanionControlCommand = {
      avatarId: cur.avatarId,
      personaId: cur.personaId,
      cameraFraming: cur.appearance.cameraFraming,
      studioTheme: cur.appearance.studioTheme,
      rimColor: cur.wardrobe.accentColor || cur.appearance.rimColor,
      ttsVoice: cur.ttsVoice,
      ttsProvider: cur.ttsProvider,
      voiceFx: cur.voiceFx,
      volumeSet: cur.masterVolume,
      muted: cur.muted,
      brightnessSet: cur.screenBrightness,
      ambientSound: cur.ambientSound,
      gamingMode: cur.gamingMode,
      wardrobePatch: cur.wardrobe,
      trackingMode: cur.idleLife.trackingMode,
      idleLifeEnabled: cur.idleLife.enabled,
      sleepAfterSec: cur.idleLife.sleepAfterSec,
    };
    const ok = await sendRemoteControl(fullCmd);
    await syncNow();
    showToast(
      ok
        ? "✅ Aplicado e sincronizado no celular!"
        : "Sincronizado na sala — conecte o celular com o código",
    );
  };

  const handleWardrobeChange = (nextWardrobe: WardrobeConfig) => {
    const nextSettings: CompanionSettings = {
      ...settingsRef.current,
      wardrobe: nextWardrobe,
      appearance: {
        ...settingsRef.current.appearance,
        rimColor: nextWardrobe.accentColor || settingsRef.current.appearance.rimColor,
      },
    };
    updateSettings(nextSettings);
    void sendRemoteControl({ wardrobePatch: nextWardrobe, rimColor: nextWardrobe.accentColor }).then(
      () => pushNow(),
    );
  };

  const handleSendPromptToPhone = async () => {
    const text = remoteInput.trim();
    if (!text) return;
    setRemoteInput("");
    const ok = await sendRemotePrompt(text);
    showToast(ok ? "Comando enviado ao celular!" : "Sala offline — conecte o celular");
  };

  const handleSpeakOnly = async () => {
    const text = speakOnlyInput.trim();
    if (!text) return;
    setSpeakOnlyInput("");
    const ok = await sendRemoteSpeak(text);
    showToast(ok ? "Fala enviada ao celular!" : "Sala offline — conecte o celular");
  };

  const handleExportHistory = () => {
    const content = messages
      .map(
        (m) =>
          `[${new Date(m.createdAt).toLocaleString()}] (${m.originDevice ?? m.role}) ${m.role.toUpperCase()}: ${m.content}`,
      )
      .join("\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "kora-historico.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportIcs = () => {
    const blob = new Blob([exportAgendaToIcs(agendaEvents)], {
      type: "text/calendar;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "kora-agenda.ics";
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeAvatar =
    BUILTIN_AVATARS.find((a) => a.id === settings.avatarId) ?? BUILTIN_AVATARS[0];
  const volPct = settings.muted ? 0 : Math.round(settings.masterVolume * 100);
  const joinCode = draftRoom ?? settings.sync.roomCode;
  const filteredMessages = historyQuery.trim()
    ? messages.filter((m) =>
        m.content.toLowerCase().includes(historyQuery.trim().toLowerCase()),
      )
    : messages;

  const navItems: Array<{ id: PcTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: "live", label: "Controle Ao Vivo", icon: <Sliders size={18} /> },
    { id: "wardrobe", label: "Roupas & Avatar", icon: <TShirt size={18} /> },
    { id: "history", label: "Histórico", icon: <ChatCircleText size={18} />, badge: messages.length },
    {
      id: "memory",
      label: "Memória & Agenda",
      icon: <Brain size={18} />,
      badge: memories.length + agendaEvents.length,
    },
    { id: "pair", label: "Conectar Celular", icon: <QrCode size={18} /> },
  ];

  return (
    <div
      data-testid="pc-controller-root"
      className="min-h-[100dvh] bg-[#06070A] text-zinc-100"
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#0A0D13]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-emerald-400/40 bg-emerald-400/15 text-emerald-300">
              <Desktop size={20} weight="duotone" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold tracking-tight text-zinc-50">
                  KORA • Controle PC (Sem Avatar 3D)
                </h1>
                <span className="rounded-full border border-emerald-400/40 bg-emerald-400/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                  ZERO GPU
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                Controle o personagem 3D do celular ao vivo • Sala{" "}
                <span className="font-mono text-cyan-300">{settings.sync.roomCode || "..."}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs ${
                syncStatus.connected
                  ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"
                  : "border-white/15 bg-white/5 text-zinc-300"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  syncStatus.connected ? "bg-emerald-400 pulse-ring" : "bg-amber-400"
                }`}
              />
              <span>
                {syncStatus.devices.length > 1
                  ? `Celular conectado (${syncStatus.devices.length})`
                  : syncStatus.connected
                    ? "Sala ativa (escaneie no celular)"
                    : "Aguardando pareamento"}
              </span>
            </div>

            <button
              type="button"
              data-testid="pc-apply-sync-btn"
              onClick={() => void handleApplyAndSyncAll()}
              className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-400 px-3.5 text-xs font-semibold text-zinc-950 shadow-lg transition hover:bg-emerald-300 active:scale-[0.98]"
            >
              <ArrowsClockwise size={15} weight="bold" />
              <span>Aplicar & Sync no Celular</span>
            </button>

            <Link
              href="/"
              className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 text-xs text-zinc-300 hover:text-white"
            >
              <DeviceMobile size={15} />
              <span>Abrir Tela 3D</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Split Layout */}
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-5 px-4 py-5 lg:grid-cols-[240px_1fr]">
        {/* Sidebar Navigation */}
        <aside className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`pc-tab-${item.id}`}
                onClick={() => setTab(item.id)}
                className={`flex min-h-[44px] shrink-0 items-center justify-between gap-2 rounded-2xl border px-3.5 text-sm font-medium transition ${
                  active
                    ? "border-emerald-400/50 bg-emerald-400/15 text-emerald-100"
                    : "border-white/10 bg-white/[0.02] text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  <span className="whitespace-nowrap">{item.label}</span>
                </span>
                {typeof item.badge === "number" && item.badge > 0 && (
                  <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-[10px] text-cyan-200">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}

          {/* Compact Live Telemetry Card on Desktop Sidebar */}
          <div className="mt-2 hidden space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 text-xs lg:block">
            <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
              Status no Celular
            </p>
            <div className="flex justify-between">
              <span className="text-zinc-400">Avatar</span>
              <span className="font-medium text-zinc-100">{activeAvatar.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Roupa</span>
              <span className="font-mono text-emerald-300">{settings.wardrobe.preset}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Vidinha</span>
              <span className="font-mono text-cyan-300">{remoteStatus.idleActivity}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Rastreio</span>
              <span className="font-mono text-zinc-200">{settings.idleLife.trackingMode}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Timers</span>
              <span className="font-mono text-zinc-200">{timers.length}</span>
            </div>
          </div>
        </aside>

        {/* Main Tab Content */}
        <section className="space-y-5">
          {tab === "live" && (
            <>
              {/* Capsule Life Actions (Wake, Sleep Zzz, Walk, Wave, Orb) */}
              <div className="rounded-3xl border border-emerald-400/25 bg-[#0B0F17] p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-100">
                      Vidinha na Cápsula (Razer / Gatebox)
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Envie ações ao vivo para o avatar no celular sem abrir 3D no PC.
                    </p>
                  </div>
                  <span className="rounded-full border border-cyan-400/35 bg-cyan-400/10 px-3 py-1 font-mono text-xs text-cyan-200">
                    {remoteStatus.idleActivity === "sleeping"
                      ? "💤 Dormindo (Zzz)"
                      : remoteStatus.idleActivity === "roaming"
                        ? "🚶 Passeando"
                        : "✨ Ativa"}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                  <button
                    type="button"
                    data-testid="pc-action-wake"
                    onClick={() => dispatchRemoteControl({ idleAction: "wake" }, "☀️ Acordar enviado")}
                    className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-amber-400/40 bg-amber-400/10 px-3 text-xs font-medium text-amber-200 hover:bg-amber-400/20"
                  >
                    <Sun size={16} />
                    <span>Acordar</span>
                  </button>
                  <button
                    type="button"
                    data-testid="pc-action-sleep"
                    onClick={() => dispatchRemoteControl({ idleAction: "sleep" }, "💤 Modo sono Zzz enviado")}
                    className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-indigo-400/40 bg-indigo-400/10 px-3 text-xs font-medium text-indigo-200 hover:bg-indigo-400/20"
                  >
                    <Moon size={16} />
                    <span>Dormir (Zzz)</span>
                  </button>
                  <button
                    type="button"
                    data-testid="pc-action-roam"
                    onClick={() => dispatchRemoteControl({ idleAction: "roam" }, "🚶 Caminhada na cápsula")}
                    className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-cyan-400/40 bg-cyan-400/10 px-3 text-xs font-medium text-cyan-200 hover:bg-cyan-400/20"
                  >
                    <PersonSimpleWalk size={16} />
                    <span>Andar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => dispatchRemoteControl({ idleAction: "wave" }, "👋 Aceno enviado")}
                    className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/5 px-3 text-xs font-medium text-zinc-200 hover:bg-white/10"
                  >
                    <HandWaving size={16} />
                    <span>Acenar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      dispatchRemoteControl({
                        wardrobePatch: { orbMode: !settings.wardrobe.orbMode },
                      })
                    }
                    className={`flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border px-3 text-xs font-semibold ${
                      settings.wardrobe.orbMode
                        ? "border-emerald-400 bg-emerald-400 text-zinc-950"
                        : "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"
                    }`}
                  >
                    <Atom size={16} weight="bold" />
                    <span>{settings.wardrobe.orbMode ? "Orbe ON" : "Orbe Razer"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => dispatchRemoteControl({ gamingMode: !settings.gamingMode })}
                    className={`flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border px-3 text-xs font-semibold ${
                      settings.gamingMode
                        ? "border-emerald-400 bg-emerald-400 text-zinc-950"
                        : "border-white/15 bg-white/5 text-zinc-200"
                    }`}
                  >
                    <GameController size={16} weight="bold" />
                    <span>{settings.gamingMode ? "Razer ON" : "Modo Gamer"}</span>
                  </button>
                </div>
              </div>

              {/* Position Tracking + Camera Framing + Alexa Volume/Brightness */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-3 rounded-3xl border border-white/10 bg-[#0B0F17] p-5">
                  <h3 className="text-sm font-semibold text-zinc-100">
                    Rastreamento de Posição (Esquerda ↔ Direita)
                  </h3>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "camera", label: "Câmera", icon: <Camera size={15} /> },
                        { id: "sensors", label: "Sensores", icon: <Compass size={15} /> },
                        { id: "off", label: "Desligado", icon: <Moon size={15} /> },
                      ] as Array<{ id: PresenceTrackingMode; label: string; icon: React.ReactNode }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`pc-tracking-${opt.id}`}
                        onClick={() => dispatchRemoteControl({ trackingMode: opt.id })}
                        className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border text-xs font-medium ${
                          settings.idleLife.trackingMode === opt.id
                            ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-200"
                            : "border-white/10 bg-black/30 text-zinc-300"
                        }`}
                      >
                        {opt.icon}
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>

                  <div className="space-y-1.5 pt-1">
                    <div className="flex justify-between text-xs text-zinc-400">
                      <span>Dormir (Zzz) após inatividade</span>
                      <span className="font-mono text-zinc-200">
                        {settings.idleLife.sleepAfterSec === 0
                          ? "Nunca"
                          : `${settings.idleLife.sleepAfterSec}s`}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[15, 45, 90, 0].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => dispatchRemoteControl({ sleepAfterSec: sec })}
                          className={`min-h-[36px] rounded-xl border font-mono text-xs ${
                            settings.idleLife.sleepAfterSec === sec
                              ? "border-emerald-400/60 bg-emerald-400/15 text-emerald-200"
                              : "border-white/10 bg-black/30 text-zinc-400"
                          }`}
                        >
                          {sec === 0 ? "Nunca" : `${sec}s`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-1">
                    <span className="block text-xs text-zinc-400">Enquadramento da Câmera</span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {CAMERA_FRAMING_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            dispatchRemoteControl({ cameraFraming: opt.id as CameraFraming })
                          }
                          className={`min-h-[38px] rounded-xl border text-xs font-medium ${
                            settings.appearance.cameraFraming === opt.id
                              ? "border-cyan-400 bg-cyan-400 text-zinc-950"
                              : "border-white/10 bg-black/30 text-zinc-300"
                          }`}
                        >
                          {opt.label["pt-BR"]}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Volume, Brightness, Ambient Audio */}
                <div className="space-y-3.5 rounded-3xl border border-white/10 bg-[#0B0F17] p-5">
                  <h3 className="text-sm font-semibold text-zinc-100">
                    Som, Brilho & Ambiente (Alexa / Google)
                  </h3>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => dispatchRemoteControl({ volumeDelta: -0.15 })}
                      aria-label="Abaixar volume"
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-white/10 bg-black/35 text-zinc-200"
                    >
                      <SpeakerLow size={17} />
                    </button>
                    <button
                      type="button"
                      onClick={() => dispatchRemoteControl({ muted: !settings.muted })}
                      className="flex min-h-[40px] min-w-[66px] items-center justify-center gap-1 rounded-xl border border-white/10 bg-black/35 font-mono text-xs text-cyan-200"
                    >
                      {settings.muted ? <SpeakerSlash size={15} className="text-rose-400" /> : `${volPct}%`}
                    </button>
                    <button
                      type="button"
                      onClick={() => dispatchRemoteControl({ volumeDelta: 0.15 })}
                      aria-label="Aumentar volume"
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-white/10 bg-black/35 text-zinc-200"
                    >
                      <SpeakerHigh size={17} />
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={volPct}
                      onChange={(e) =>
                        dispatchRemoteControl({ volumeSet: Number(e.target.value) / 100 })
                      }
                      className="ml-1 w-full accent-emerald-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-zinc-400">
                      <span>Brilho da Tela no Celular</span>
                      <span className="font-mono text-zinc-200">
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
                        dispatchRemoteControl({ brightnessSet: Number(e.target.value) / 100 })
                      }
                      className="w-full accent-amber-400"
                    />
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(
                      [
                        { id: "off", label: "Som Off" },
                        { id: "rain", label: "Chuva" },
                        { id: "cyber-focus", label: "Cyber Focus" },
                      ] as Array<{ id: AmbientSoundId; label: string }>
                    ).map((amb) => (
                      <button
                        key={amb.id}
                        type="button"
                        onClick={() => dispatchRemoteControl({ ambientSound: amb.id })}
                        className={`flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium ${
                          settings.ambientSound === amb.id
                            ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-200"
                            : "border-white/10 bg-black/30 text-zinc-300"
                        }`}
                      >
                        {amb.id === "rain" && <CloudRain size={14} />}
                        <span>{amb.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Remote Command & Direct Speech Box */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSendPromptToPhone();
                  }}
                  className="space-y-2.5 rounded-3xl border border-white/10 bg-[#0B0F17] p-5"
                >
                  <h3 className="text-sm font-semibold text-zinc-100">
                    Enviar Comando / Pergunta ao Celular
                  </h3>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      data-testid="pc-remote-prompt-input"
                      value={remoteInput}
                      onChange={(e) => setRemoteInput(e.target.value)}
                      placeholder="Ex.: Qual minha agenda hoje? / Roupa Razer..."
                      className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-white/15 bg-zinc-900 px-3 text-sm text-zinc-100 outline-none focus:border-cyan-400"
                    />
                    <button
                      type="submit"
                      data-testid="pc-remote-prompt-send"
                      className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-cyan-400 px-4 text-xs font-semibold text-zinc-950"
                    >
                      <PaperPlaneTilt size={16} weight="fill" />
                      <span>Enviar</span>
                    </button>
                  </div>
                </form>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSpeakOnly();
                  }}
                  className="space-y-2.5 rounded-3xl border border-white/10 bg-[#0B0F17] p-5"
                >
                  <h3 className="text-sm font-semibold text-zinc-100">
                    Fazer o Avatar Falar Texto Exato
                  </h3>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={speakOnlyInput}
                      onChange={(e) => setSpeakOnlyInput(e.target.value)}
                      placeholder="Ex.: Hora de beber água e pausar 5 minutos!"
                      className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-white/15 bg-zinc-900 px-3 text-sm text-zinc-100 outline-none focus:border-emerald-400"
                    />
                    <button
                      type="submit"
                      className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-emerald-400 px-4 text-xs font-semibold text-zinc-950"
                    >
                      <SpeakerHigh size={16} weight="bold" />
                      <span>Falar</span>
                    </button>
                  </div>
                </form>
              </div>
            </>
          )}

          {tab === "wardrobe" && (
            <div className="space-y-5 rounded-3xl border border-white/10 bg-[#0B0F17] p-5">
              <div>
                <h2 className="text-base font-semibold text-zinc-100">
                  Guarda-Roupa, Acessórios 3D & Personagem
                </h2>
                <p className="text-xs text-zinc-400">
                  Altere roupas, cores por peça, headset, visor, cubos Gatebox, avatar e voz ao vivo no celular.
                </p>
              </div>

              <WardrobePanel
                language={settings.language}
                wardrobe={settings.wardrobe}
                detectedMeshes={remoteStatus.detectedMeshes}
                onChange={handleWardrobeChange}
              />

              {/* Avatar Selector */}
              <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
                <span className="block text-xs font-mono uppercase tracking-wider text-zinc-400">
                  Trocar Personagem 3D no Celular
                </span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {BUILTIN_AVATARS.map((av) => {
                    const selected = av.id === settings.avatarId;
                    return (
                      <button
                        key={av.id}
                        type="button"
                        onClick={() =>
                          dispatchRemoteControl({ avatarId: av.id }, `Avatar → ${av.name}`)
                        }
                        className={`flex min-h-[48px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left ${
                          selected
                            ? "border-cyan-400/70 bg-cyan-400/15 text-cyan-100"
                            : "border-white/10 bg-black/30 text-zinc-300"
                        }`}
                      >
                        <span className="text-sm font-medium">{av.name}</span>
                        <span className="font-mono text-[10px] text-emerald-300">
                          {av.voiceProfile.styleLabel["pt-BR"]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Natural Female Voice Selector + Local PC OmniVoice + Test on Phone */}
              <div className="space-y-3 rounded-2xl border border-cyan-400/25 bg-cyan-400/[0.04] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="block text-xs font-mono uppercase tracking-wider text-cyan-300">
                      Voz Feminina Natural (Aplica no Celular)
                    </span>
                    <p className="text-[11px] text-zinc-400">
                      Vozes neurais limpas (zero efeito robô por padrão) ou OmniVoice local do PC.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="pc-test-voice-btn"
                    onClick={() => {
                      void handleApplyAndSyncAll().then(() =>
                        sendRemoteSpeak("Oi! Voz feminina atualizada e pronta para conversar com você!"),
                      );
                    }}
                    className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-cyan-400 px-3.5 text-xs font-semibold text-zinc-950"
                  >
                    <SpeakerHigh size={15} weight="bold" />
                    <span>Testar Voz no Celular</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                  {EDGE_VOICES["pt-BR"].map((v) => {
                    const selected = settings.ttsVoice === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        data-testid={`pc-voice-${v.id}`}
                        onClick={() =>
                          dispatchRemoteControl(
                            { ttsVoice: v.id, voiceFx: "none" },
                            `Voz → ${v.label}`,
                          )
                        }
                        className={`flex min-h-[42px] items-center justify-between rounded-xl border px-3 text-left text-xs font-medium ${
                          selected
                            ? "border-cyan-400/70 bg-cyan-400/20 text-cyan-100"
                            : "border-white/10 bg-black/35 text-zinc-300"
                        }`}
                      >
                        <span className="truncate">{v.label}</span>
                        <span className="ml-2 shrink-0 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px]">
                          {v.gender}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                  <span className="text-zinc-400">Motor de Voz:</span>
                  <button
                    type="button"
                    onClick={() => dispatchRemoteControl({ ttsProvider: "edge", voiceFx: "none" }, "Motor Neural Cloud (Edge/Google)")}
                    className={`min-h-[34px] rounded-xl border px-3 ${
                      settings.ttsProvider === "edge"
                        ? "border-emerald-400/60 bg-emerald-400/15 text-emerald-200"
                        : "border-white/10 bg-black/30 text-zinc-400"
                    }`}
                  >
                    Neural Cloud Grátis
                  </button>
                  <button
                    type="button"
                    onClick={() => dispatchRemoteControl({ ttsProvider: "kokoro", voiceFx: "none" }, "Motor OmniVoice PC Local")}
                    className={`min-h-[34px] rounded-xl border px-3 ${
                      settings.ttsProvider === "kokoro"
                        ? "border-emerald-400/60 bg-emerald-400/15 text-emerald-200"
                        : "border-white/10 bg-black/30 text-zinc-400"
                    }`}
                  >
                    OmniVoice Local (PC :8880)
                  </button>
                </div>
              </div>

              {/* Voice FX & Persona */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
                  <span className="block text-xs font-mono uppercase tracking-wider text-zinc-400">
                    Estilo de Voz (DSP)
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {VOICE_FX_OPTIONS.map((fx) => (
                      <button
                        key={fx.id}
                        type="button"
                        onClick={() => dispatchRemoteControl({ voiceFx: fx.id as VoiceFxMode })}
                        className={`min-h-[38px] rounded-xl border px-2 text-xs font-medium ${
                          settings.voiceFx === fx.id
                            ? "border-emerald-400/70 bg-emerald-400/20 text-emerald-100"
                            : "border-white/10 bg-black/30 text-zinc-300"
                        }`}
                      >
                        {fx.label["pt-BR"]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
                  <span className="block text-xs font-mono uppercase tracking-wider text-zinc-400">
                    Personalidade
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {PERSONA_LIST.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => dispatchRemoteControl({ personaId: p.id as PersonaId })}
                        className={`min-h-[38px] rounded-xl border px-2.5 text-left text-xs font-medium ${
                          settings.personaId === p.id
                            ? "border-cyan-400/70 bg-cyan-400/15 text-cyan-100"
                            : "border-white/10 bg-black/30 text-zinc-300"
                        }`}
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === "history" && (
            <div className="space-y-4 rounded-3xl border border-white/10 bg-[#0B0F17] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-zinc-100">
                    Histórico de Conversa ({messages.length})
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Sincronizado em tempo real com as conversas por voz e texto do celular.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportHistory}
                    className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs text-cyan-200"
                  >
                    <DownloadSimple size={14} />
                    <span>Exportar .TXT</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void clearMessages().then(() => {
                        setMessages([]);
                        pushNow();
                        showToast("Histórico limpo");
                      });
                    }}
                    className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 text-xs text-rose-300"
                  >
                    <Trash size={14} />
                    <span>Limpar</span>
                  </button>
                </div>
              </div>

              <input
                type="search"
                value={historyQuery}
                onChange={(e) => setHistoryQuery(e.target.value)}
                placeholder="Buscar no histórico..."
                className="min-h-[42px] w-full rounded-xl border border-white/15 bg-zinc-900 px-3 text-sm text-zinc-100 outline-none focus:border-cyan-400"
              />

              <div className="max-h-[460px] space-y-2.5 overflow-y-auto pr-1 thin-scroll">
                {filteredMessages.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-white/10 py-10 text-center text-xs text-zinc-500">
                    Nenhuma mensagem ainda — converse no celular ou envie um comando abaixo.
                  </p>
                ) : (
                  filteredMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`rounded-2xl border p-3.5 text-sm ${
                        msg.role === "user"
                          ? "ml-8 border-cyan-400/30 bg-cyan-400/10 text-zinc-100"
                          : "mr-8 border-white/10 bg-white/[0.04] text-zinc-200"
                      }`}
                    >
                      <div className="mb-1 flex items-center justify-between text-[11px] font-mono text-zinc-400">
                        <span>
                          {msg.role === "user" ? "Você" : activeAvatar.name}
                          {msg.originDevice ? ` • ${msg.originDevice}` : ""}
                          {msg.emotion ? ` • [${msg.emotion}]` : ""}
                        </span>
                        <span>{new Date(msg.createdAt).toLocaleTimeString()}</span>
                      </div>
                      <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendPromptToPhone();
                }}
                className="flex gap-2 border-t border-white/10 pt-3"
              >
                <input
                  type="text"
                  value={remoteInput}
                  onChange={(e) => setRemoteInput(e.target.value)}
                  placeholder="Enviar nova mensagem para o celular responder..."
                  className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-white/15 bg-zinc-900 px-3 text-sm text-zinc-100 outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-cyan-400 px-4 text-xs font-semibold text-zinc-950"
                >
                  <PaperPlaneTilt size={16} weight="fill" />
                  <span>Enviar</span>
                </button>
              </form>
            </div>
          )}

          {tab === "memory" && (
            <div className="space-y-5">
              {/* Long-Term Memory */}
              <div className="space-y-3 rounded-3xl border border-white/10 bg-[#0B0F17] p-5">
                <div>
                  <h2 className="text-base font-semibold text-zinc-100">
                    Memória de Longo Prazo ({memories.length})
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Fatos permanentes que ela lembra sobre você em todas as conversas (sincronizados com o celular).
                  </p>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newMemoryText.trim()) return;
                    void upsertMemory(newMemoryText.trim(), newMemoryCat).then(() => {
                      setNewMemoryText("");
                      void refreshLocal().then(pushNow);
                    });
                  }}
                  className="flex flex-wrap gap-2"
                >
                  <input
                    type="text"
                    data-testid="pc-new-memory-input"
                    value={newMemoryText}
                    onChange={(e) => setNewMemoryText(e.target.value)}
                    placeholder="Ex.: Gosto de jogos FPS, meu nome é Raphael, trabalho de madrugada..."
                    className="min-h-[44px] min-w-[200px] flex-1 rounded-xl border border-white/15 bg-zinc-900 px-3 text-sm text-zinc-100 outline-none focus:border-cyan-400"
                  />
                  <select
                    value={newMemoryCat}
                    onChange={(e) => setNewMemoryCat(e.target.value as MemoryFact["category"])}
                    className="min-h-[44px] rounded-xl border border-white/15 bg-zinc-900 px-3 text-xs text-zinc-200 outline-none"
                  >
                    <option value="preference">Preferência</option>
                    <option value="profile">Perfil</option>
                    <option value="goal">Meta</option>
                    <option value="context">Contexto</option>
                  </select>
                  <button
                    type="submit"
                    data-testid="pc-add-memory-btn"
                    className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-400 px-4 text-xs font-semibold text-zinc-950"
                  >
                    <Plus size={16} weight="bold" />
                    <span>Salvar Memória</span>
                  </button>
                </form>

                <div className="space-y-1.5">
                  {memories.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-white/10 py-6 text-center text-xs text-zinc-500">
                      Nenhuma memória salva ainda.
                    </p>
                  ) : (
                    memories.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-sm"
                      >
                        <div className="min-w-0">
                          <span className="mr-2 rounded-md bg-emerald-400/15 px-1.5 py-0.5 font-mono text-[10px] uppercase text-emerald-300">
                            {m.category}
                          </span>
                          <span className="text-zinc-200">{m.fact}</span>
                        </div>
                        <button
                          type="button"
                          aria-label="Apagar memória"
                          onClick={() =>
                            void deleteMemory(m.id).then(() => void refreshLocal().then(pushNow))
                          }
                          className="flex min-h-[36px] min-w-[36px] items-center justify-center text-zinc-400 hover:text-rose-400"
                        >
                          <Trash size={16} />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Agenda + Tasks + Notes Grid */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {/* Agenda */}
                <div className="space-y-3 rounded-3xl border border-white/10 bg-[#0B0F17] p-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-zinc-100">
                      Agenda ({agendaEvents.length})
                    </h3>
                    {agendaEvents.length > 0 && (
                      <button
                        type="button"
                        onClick={handleExportIcs}
                        className="flex min-h-[32px] items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 text-xs text-cyan-300"
                      >
                        <DownloadSimple size={14} />
                        <span>.ICS</span>
                      </button>
                    )}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newAgendaTitle.trim()) return;
                      void addAgendaEvent({
                        title: newAgendaTitle.trim(),
                        date: newAgendaDate,
                        time: newAgendaTime,
                      }).then(() => {
                        setNewAgendaTitle("");
                        void refreshLocal().then(pushNow);
                      });
                    }}
                    className="space-y-2"
                  >
                    <input
                      type="text"
                      value={newAgendaTitle}
                      onChange={(e) => setNewAgendaTitle(e.target.value)}
                      placeholder="Novo compromisso..."
                      className="min-h-[40px] w-full rounded-xl border border-white/15 bg-zinc-900 px-3 text-sm text-zinc-100 outline-none"
                    />
                    <div className="flex gap-2">
                      <input
                        type="date"
                        value={newAgendaDate}
                        onChange={(e) => setNewAgendaDate(e.target.value)}
                        className="min-h-[38px] rounded-xl border border-white/15 bg-zinc-900 px-2 text-xs text-zinc-200"
                      />
                      <input
                        type="time"
                        value={newAgendaTime}
                        onChange={(e) => setNewAgendaTime(e.target.value)}
                        className="min-h-[38px] rounded-xl border border-white/15 bg-zinc-900 px-2 text-xs text-zinc-200"
                      />
                      <button
                        type="submit"
                        className="ml-auto flex min-h-[38px] items-center gap-1 rounded-xl bg-cyan-400 px-3 text-xs font-semibold text-zinc-950"
                      >
                        <CalendarPlus size={15} weight="bold" />
                        <span>Agendar</span>
                      </button>
                    </div>
                  </form>
                  <div className="space-y-1.5">
                    {agendaEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="flex items-center justify-between rounded-xl border border-cyan-400/20 bg-cyan-400/[0.04] px-3 py-2 text-xs"
                      >
                        <div>
                          <p className="font-medium text-zinc-100">{ev.title}</p>
                          <p className="font-mono text-[10px] text-cyan-300">
                            {ev.date} • {ev.time}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void deleteAgendaEvent(ev.id).then(() =>
                              void refreshLocal().then(pushNow),
                            )
                          }
                          className="p-2 text-zinc-400 hover:text-rose-400"
                        >
                          <Trash size={15} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Tasks & Notes */}
                <div className="space-y-3 rounded-3xl border border-white/10 bg-[#0B0F17] p-5">
                  <h3 className="text-sm font-semibold text-zinc-100">
                    Tarefas ({tasks.length}) & Notas ({notes.length})
                  </h3>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newTaskTitle.trim()) return;
                      void addTask({ title: newTaskTitle.trim() }).then(() => {
                        setNewTaskTitle("");
                        void refreshLocal().then(pushNow);
                      });
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      placeholder="Nova tarefa..."
                      className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-white/15 bg-zinc-900 px-3 text-sm text-zinc-100 outline-none"
                    />
                    <button
                      type="submit"
                      className="min-h-[40px] rounded-xl bg-emerald-400 px-3 text-xs font-semibold text-zinc-950"
                    >
                      + Tarefa
                    </button>
                  </form>
                  <div className="space-y-1.5">
                    {tasks.map((tk) => (
                      <div
                        key={tk.id}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            void toggleTask(tk.id).then(() => void refreshLocal().then(pushNow))
                          }
                          className="flex flex-1 items-center gap-2 text-left"
                        >
                          <span
                            className={`flex h-4 w-4 items-center justify-center rounded border ${
                              tk.done ? "border-emerald-400 bg-emerald-400 text-zinc-950" : "border-zinc-500"
                            }`}
                          >
                            {tk.done && <Check size={11} weight="bold" />}
                          </span>
                          <span className={tk.done ? "line-through text-zinc-500" : "text-zinc-200"}>
                            {tk.title}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void deleteTask(tk.id).then(() => void refreshLocal().then(pushNow))
                          }
                          className="p-1.5 text-zinc-400 hover:text-rose-400"
                        >
                          <Trash size={14} />
                        </button>
                      </div>
                    ))}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newNoteText.trim()) return;
                      void addNote(newNoteText.trim()).then(() => {
                        setNewNoteText("");
                        void refreshLocal().then(pushNow);
                      });
                    }}
                    className="flex gap-2 pt-2"
                  >
                    <input
                      type="text"
                      value={newNoteText}
                      onChange={(e) => setNewNoteText(e.target.value)}
                      placeholder="Nova nota rápida..."
                      className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-white/15 bg-zinc-900 px-3 text-sm text-zinc-100 outline-none"
                    />
                    <button
                      type="submit"
                      className="min-h-[40px] rounded-xl border border-white/15 bg-white/10 px-3 text-xs text-zinc-100"
                    >
                      + Nota
                    </button>
                  </form>
                  <div className="space-y-1">
                    {notes.map((n) => (
                      <div
                        key={n.id}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.02] px-3 py-1.5 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            void toggleNote(n.id).then(() => void refreshLocal().then(pushNow))
                          }
                          className={`flex-1 text-left ${n.done ? "line-through text-zinc-500" : "text-zinc-300"}`}
                        >
                          {n.text}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void deleteNote(n.id).then(() => void refreshLocal().then(pushNow))
                          }
                          className="p-1.5 text-zinc-400 hover:text-rose-400"
                        >
                          <Trash size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === "pair" && (
            <div className="rounded-3xl border border-cyan-400/30 bg-[#0B0F17] p-6">
              <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-[230px_1fr]">
                <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-black/60 p-4">
                  {qrUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={qrUrl}
                      alt={`QR Code ${settings.sync.roomCode}`}
                      width={200}
                      height={200}
                      className="rounded-xl bg-white p-2"
                    />
                  ) : (
                    <div className="flex h-[200px] w-[200px] items-center justify-center text-xs text-zinc-500">
                      Gerando QR...
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <h2 className="text-lg font-semibold text-zinc-100">
                    Escaneie com o Celular (Display 3D)
                  </h2>
                  <p className="text-sm text-zinc-400">
                    O celular abre o personagem 3D em tela cheia estilo Razer Project Ava, enquanto este
                    painel no PC fica leve (sem 3D) para controlar roupas, histórico, memória, agenda e
                    ações ao vivo.
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={joinCode}
                      onChange={(e) => setDraftRoom(e.target.value.toUpperCase())}
                      placeholder="KORA-XXXXXX"
                      className="min-h-[44px] min-w-[180px] flex-1 rounded-xl border border-white/15 bg-zinc-900 px-3 font-mono text-sm uppercase text-zinc-100 outline-none focus:border-cyan-400"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const clean = joinCode.trim().toUpperCase();
                        if (clean.length < 6) return;
                        setDraftRoom(null);
                        updateSettings({
                          ...settings,
                          sync: { ...settings.sync, enabled: true, roomCode: clean },
                        });
                      }}
                      className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-cyan-400/50 bg-cyan-400/15 px-4 text-xs font-medium text-cyan-200"
                    >
                      <Plug size={15} />
                      <span>Conectar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const code = generateRoomCode();
                        setDraftRoom(null);
                        updateSettings({
                          ...settings,
                          sync: { ...settings.sync, enabled: true, roomCode: code },
                        });
                      }}
                      className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-cyan-400 px-4 text-xs font-semibold text-zinc-950"
                    >
                      <QrCode size={15} weight="bold" />
                      <span>Nova Sala</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (!pairUrl) return;
                        void navigator.clipboard?.writeText(pairUrl);
                        setCopiedLink(true);
                        window.setTimeout(() => setCopiedLink(false), 1800);
                      }}
                      className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 text-xs text-cyan-200"
                    >
                      {copiedLink ? <Check size={14} /> : <Copy size={14} />}
                      <span>{copiedLink ? "Link copiado!" : "Copiar link para o celular"}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-40 rounded-full border border-emerald-400/40 bg-[#0C1219]/95 px-4 py-2 text-xs font-medium text-emerald-200 shadow-2xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
