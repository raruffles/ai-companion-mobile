"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  Armchair,
  ArrowsClockwise,
  BatteryCharging,
  Bed,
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
  PictureInPicture,
  Plug,
  PlugsConnected,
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
  ChatMessage,
  CompanionControlCommand,
  CompanionNote,
  CompanionSettings,
  CompanionTask,
  CompanionTimer,
  MemoryFact,
  PresenceTrackingMode,
  WardrobeConfig,
} from "@/types/companion";
import { BUILTIN_AVATARS } from "@/lib/avatars";
import { applyCompanionControlCommand } from "@/lib/companion-controls";
import {
  addAgendaEvent,
  addNote,
  addTask,
  clearMessages,
  DEFAULT_SETTINGS,
  deleteAgendaEvent,
  deleteCustomAvatar,
  deleteMemory,
  deleteNote,
  deleteTask,
  exportAgendaToIcs,
  generateRoomCode,
  getTodayIsoDate,
  listAgendaEvents,
  listCustomAvatars,
  listMemories,
  listMessages,
  listNotes,
  listTasks,
  listTimers,
  loadSettings,
  saveCustomAvatar,
  saveRemoteAvatarUrl,
  saveSettings,
  toggleNote,
  toggleTask,
  upsertMemory,
} from "@/lib/storage";
import { useCompanionSync, type LiveCompanionStatus } from "@/hooks/useCompanionSync";
import { FloatingMiniPetWidget } from "./FloatingMiniPetWidget";
import { PcDressUpStudio } from "./PcDressUpStudio";
import { PcIntegrationsPanel } from "./PcIntegrationsPanel";

interface DocumentPiPWindowApi {
  requestWindow: (opts?: { width?: number; height?: number }) => Promise<Window>;
}

type PcTab = "wardrobe" | "integrations" | "live" | "history" | "memory" | "pair";

export function PcControllerClient() {
  const [tab, setTab] = useState<PcTab>("wardrobe");
  const [hydrated, setHydrated] = useState(false);
  const [settings, setSettings] = useState<CompanionSettings>(DEFAULT_SETTINGS);
  const [avatars, setAvatars] = useState<AvatarEntry[]>(BUILTIN_AVATARS);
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
  const [miniPetOpen, setMiniPetOpen] = useState(false);
  const pipWindowRef = useRef<Window | null>(null);

  const settingsRef = useRef(settings);
  const avatarsRef = useRef<AvatarEntry[]>(BUILTIN_AVATARS);

  useEffect(() => {
    settingsRef.current = settings;
    avatarsRef.current = avatars;
  }, [settings, avatars]);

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
          deviceLabel: "Estúdio PC",
        },
      };
      settingsRef.current = loaded;
      setSettings(loaded);
      setHydrated(true);
      try {
        const customAvs = await listCustomAvatars();
        if (customAvs.length > 0) {
          const combined = [...BUILTIN_AVATARS, ...customAvs];
          avatarsRef.current = combined;
          setAvatars(combined);
        }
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
      companionName: cur.companionName,
      avatarId: cur.avatarId,
      personaId: cur.personaId,
      cameraFraming: cur.appearance.cameraFraming,
      studioTheme: cur.appearance.studioTheme,
      rimColor: cur.wardrobe.accentColor || cur.appearance.rimColor,
      ttsVoice: cur.ttsVoice,
      ttsProvider: cur.ttsProvider,
      geminiVoice: cur.geminiVoice,
      voiceFx: cur.voiceFx,
      volumeSet: cur.masterVolume,
      muted: cur.muted,
      brightnessSet: cur.screenBrightness,
      ambientSound: cur.ambientSound,
      gamingMode: cur.gamingMode,
      batterySaverMode: cur.batterySaverMode,
      wakeWordEnabled: cur.wakeWordEnabled,
      idlePersonality: cur.idleLife.idlePersonality,
      wardrobePatch: cur.wardrobe,
      trackingMode: cur.idleLife.trackingMode,
      idleLifeEnabled: cur.idleLife.enabled,
      sleepAfterSec: cur.idleLife.sleepAfterSec,
      showAmbientClock: cur.showAmbientClock,
    };
    const ok = await sendRemoteControl(fullCmd);
    await syncNow();
    showToast(
      ok
        ? "✅ Look, voz e ajustes aplicados no celular!"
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
    a.download = "aine-historico.txt";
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
    a.download = "aine-agenda.ics";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLaunchDesktopOverlay = async () => {
    if (typeof window === "undefined") return;
    const overlayPath = settingsRef.current.sync.roomCode
      ? `/overlay?pip=1&pair=${encodeURIComponent(settingsRef.current.sync.roomCode)}`
      : "/overlay?pip=1";

    const docPip = (window as unknown as { documentPictureInPicture?: DocumentPiPWindowApi })
      .documentPictureInPicture;

    if (docPip && typeof docPip.requestWindow === "function") {
      try {
        if (pipWindowRef.current && !pipWindowRef.current.closed) {
          pipWindowRef.current.focus();
          return;
        }
        const pipWin = await docPip.requestWindow({ width: 285, height: 395 });
        pipWindowRef.current = pipWin;
        pipWin.document.title = `${displayName} • Pet na Tela`;
        pipWin.document.documentElement.style.height = "100%";
        pipWin.document.body.style.margin = "0";
        pipWin.document.body.style.height = "100%";
        pipWin.document.body.style.overflow = "hidden";
        pipWin.document.body.style.background = "#06070A";

        const iframe = pipWin.document.createElement("iframe");
        iframe.src = `${window.location.origin}${overlayPath}`;
        iframe.title = `${displayName} Desktop Pet`;
        iframe.allow = "autoplay; microphone";
        iframe.style.border = "0";
        iframe.style.width = "100%";
        iframe.style.height = "100%";
        iframe.style.display = "block";
        pipWin.document.body.appendChild(iframe);

        setMiniPetOpen(false);
        showToast(`✨ ${displayName} flutuando sempre no topo da tela!`);
        return;
      } catch {
        // Fallback to draggable mini-pet below
      }
    }

    setMiniPetOpen(true);
    showToast(`🐾 Mini Pet arrastável ativado! Para janela sobre apps, use Chrome/Edge ou scripts/desktop_overlay.py.`);
  };

  const activeAvatar =
    avatars.find((a) => a.id === settings.avatarId) ?? avatars[0];
  const displayName =
    activeAvatar.id === "hikari" ? settings.companionName || activeAvatar.name : activeAvatar.name;
  const volPct = settings.muted ? 0 : Math.round(settings.masterVolume * 100);
  const joinCode = draftRoom ?? settings.sync.roomCode;
  const filteredMessages = historyQuery.trim()
    ? messages.filter((m) =>
        m.content.toLowerCase().includes(historyQuery.trim().toLowerCase()),
      )
    : messages;

  const navItems: Array<{ id: PcTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: "wardrobe", label: "Estúdio 3D & Voz", icon: <TShirt size={17} /> },
    { id: "integrations", label: "Integrações & PC", icon: <PlugsConnected size={17} /> },
    { id: "live", label: "Controle & Ações", icon: <Sliders size={17} /> },
    { id: "history", label: "Histórico", icon: <ChatCircleText size={17} />, badge: messages.length },
    {
      id: "memory",
      label: "Memória & Agenda",
      icon: <Brain size={17} />,
      badge: memories.length + agendaEvents.length,
    },
    { id: "pair", label: "Conectar Celular", icon: <QrCode size={17} /> },
  ];

  return (
    <div data-testid="pc-controller-root" className="min-h-[100dvh] bg-[#06070A] text-zinc-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0A0C15]/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-pink-400/40 bg-pink-500/15 text-pink-300">
              <Desktop size={20} weight="duotone" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold tracking-tight text-zinc-50">
                  {displayName} • Estúdio PC
                </h1>
                <span className="rounded-full border border-pink-400/40 bg-pink-500/10 px-2 py-0.5 font-mono text-[10px] text-pink-200">
                  DRESS-UP + SYNC
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                Troque roupas, cores e voz ao vivo • Código{" "}
                <span className="font-mono font-semibold text-cyan-300">
                  {settings.sync.roomCode || "..."}
                </span>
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
                    ? "Sala ativa"
                    : "Aguardando pareamento"}
              </span>
            </div>

            <button
              type="button"
              data-testid="pc-launch-overlay-btn"
              onClick={() => void handleLaunchDesktopOverlay()}
              className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-cyan-400/45 bg-cyan-500/15 px-3 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-500/25 active:scale-[0.98]"
            >
              <PictureInPicture size={15} weight="duotone" />
              <span>Pet na Tela PC</span>
            </button>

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
              className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs text-zinc-300 hover:border-pink-400/40"
            >
              <DeviceMobile size={15} />
              <span>Tela Cheia</span>
            </Link>
          </div>
        </div>

        {/* Clean Horizontal Navigation Bar */}
        <nav className="mx-auto flex max-w-7xl items-center gap-1.5 overflow-x-auto px-4 pb-2.5 thin-scroll">
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`pc-tab-${item.id}`}
                onClick={() => setTab(item.id)}
                className={`flex min-h-[38px] shrink-0 items-center gap-2 rounded-xl border px-3.5 text-xs font-medium transition ${
                  active
                    ? "border-pink-400/60 bg-pink-500/20 text-pink-100"
                    : "border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/25"
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {typeof item.badge === "number" && item.badge > 0 && (
                  <span className="rounded-full bg-white/10 px-1.5 py-0.5 font-mono text-[10px]">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {toast && (
        <div
          role="status"
          className="fixed right-4 top-24 z-50 rounded-2xl border border-pink-400/40 bg-[#0A0D14]/95 px-4 py-2.5 text-xs font-medium text-pink-100 shadow-2xl"
        >
          {toast}
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 py-5">
        {/* TAB 1 (DEFAULT): 3D STUDIO (Avatar, Hairstyles, Colors, Accessories & HD Voices) */}
        {tab === "wardrobe" && (
          <PcDressUpStudio
            settings={settings}
            avatars={avatars}
            activeAvatar={activeAvatar}
            onUpdateSettings={updateSettings}
            onDispatchControl={dispatchRemoteControl}
            onWardrobeChange={handleWardrobeChange}
            onUploadVrm={(file) => {
              void saveCustomAvatar(file).then((entry) => {
                setAvatars((prev) => [...prev, entry]);
                updateSettings({ ...settingsRef.current, avatarId: entry.id });
                showToast(`✅ Avatar ${entry.name} carregado no Estúdio PC!`);
              });
            }}
            onAddRemoteVrmUrl={(name, url) => {
              void saveRemoteAvatarUrl(name, url)
                .then((entry) => {
                  setAvatars((prev) => [...prev, entry]);
                  updateSettings({ ...settingsRef.current, avatarId: entry.id });
                  showToast(`✅ Avatar URL ${entry.name} adicionado!`);
                })
                .catch((err) => {
                  showToast(err instanceof Error ? err.message : "URL .VRM inválida");
                });
            }}
            onDeleteCustomAvatar={(id) => {
              void deleteCustomAvatar(id).then(() => {
                setAvatars((prev) => prev.filter((a) => a.id !== id));
                if (settingsRef.current.avatarId === id) {
                  updateSettings({ ...settingsRef.current, avatarId: BUILTIN_AVATARS[0].id });
                }
                showToast("Avatar customizado removido.");
              });
            }}
            onApplyAndTestPhoneVoice={() => {
              void handleApplyAndSyncAll().then(() =>
                sendRemoteSpeak(
                  `Oi! Eu sou a ${displayName}. Minha voz e meu visual foram atualizados no seu celular!`,
                ),
              );
            }}
            onShowToast={showToast}
          />
        )}

        {/* TAB 2: INTEGRATIONS (Calendar .ICS/iCal, API Keys, Optional CRM, Local PC Control Bridge) */}
        {tab === "integrations" && (
          <PcIntegrationsPanel
            settings={settings}
            onUpdateSettings={(next) => {
              updateSettings(next);
              void pushNow();
            }}
            onAgendaImported={async () => {
              await refreshLocal();
              await pushNow();
            }}
            onLaunchDesktopOverlay={() => void handleLaunchDesktopOverlay()}
            onToggleMiniPet={() => setMiniPetOpen((v) => !v)}
            onShowToast={showToast}
          />
        )}

        {/* TAB 2: LIVE CONTROLS, SOUND, BRIGHTNESS & REMOTE COMMANDS */}
        {tab === "live" && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Capsule Life & Tracking */}
            <div className="space-y-4 rounded-3xl border border-pink-400/20 bg-white/[0.025] p-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-white">Vidinha na Cápsula</h2>
                  <p className="text-xs text-zinc-400">
                    Atividade no celular:{" "}
                    <span className="font-mono text-pink-300">{remoteStatus.idleActivity}</span>
                  </p>
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-200">
                  <input
                    type="checkbox"
                    checked={settings.idleLife.enabled}
                    onChange={(e) =>
                      dispatchRemoteControl({ idleLifeEnabled: e.target.checked })
                    }
                    className="h-4 w-4 accent-pink-400"
                  />
                  <span>Vida Ativa</span>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  data-testid="pc-action-sit"
                  onClick={() => dispatchRemoteControl({ idleAction: "sit" })}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-pink-400/35 bg-pink-400/15 text-xs font-medium text-pink-100"
                >
                  <Armchair size={16} /> Sentar (Cadeira)
                </button>
                <button
                  type="button"
                  data-testid="pc-action-gaming-pc"
                  onClick={() => dispatchRemoteControl({ idleAction: "gaming_pc" })}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-cyan-400/40 bg-cyan-400/15 text-xs font-medium text-cyan-100"
                >
                  <Desktop size={16} /> PC Gamer
                </button>
                <button
                  type="button"
                  data-testid="pc-action-sign"
                  onClick={() => dispatchRemoteControl({ idleAction: "sign" })}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-emerald-400/35 bg-emerald-400/15 text-xs font-medium text-emerald-100"
                >
                  💬 Plaquinha
                </button>
                <button
                  type="button"
                  data-testid="pc-action-tap"
                  onClick={() => dispatchRemoteControl({ idleAction: "tap_glass" })}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-amber-400/35 bg-amber-400/15 text-xs font-medium text-amber-100"
                >
                  👆 Toquinho Tela
                </button>
                <button
                  type="button"
                  data-testid="pc-action-pout"
                  onClick={() => dispatchRemoteControl({ idleAction: "pout" })}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-rose-400/35 bg-rose-400/15 text-xs font-medium text-rose-100"
                >
                  😤 Bravinha / Triste
                </button>
                <button
                  type="button"
                  data-testid="pc-action-nap"
                  onClick={() => dispatchRemoteControl({ idleAction: "nap" })}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-violet-400/35 bg-violet-400/15 text-xs font-medium text-violet-100"
                >
                  <Moon size={16} /> Cochilo
                </button>
                <button
                  type="button"
                  data-testid="pc-action-sleep"
                  onClick={() => dispatchRemoteControl({ idleAction: "sleep" })}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-indigo-400/35 bg-indigo-400/15 text-xs font-medium text-indigo-100"
                >
                  <Bed size={16} /> Cama (Dormir)
                </button>
                <button
                  type="button"
                  data-testid="pc-action-roam"
                  onClick={() => dispatchRemoteControl({ idleAction: "roam" })}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-cyan-400/35 bg-cyan-400/15 text-xs font-medium text-cyan-100"
                >
                  <PersonSimpleWalk size={16} /> Andar
                </button>
                <button
                  type="button"
                  data-testid="pc-action-wake"
                  onClick={() => dispatchRemoteControl({ idleAction: "wake" })}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-emerald-400/35 bg-emerald-400/15 text-xs font-medium text-emerald-100"
                >
                  <Sun size={16} /> Acordar
                </button>
                <button
                  type="button"
                  onClick={() => dispatchRemoteControl({ idleAction: "wave" })}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-amber-400/35 bg-amber-400/15 text-xs font-medium text-amber-100"
                >
                  <HandWaving size={16} /> Acenar
                </button>
                <button
                  type="button"
                  data-testid="pc-action-personality"
                  onClick={() =>
                    dispatchRemoteControl({
                      idlePersonality:
                        (settings.idleLife.idlePersonality ?? "proactive") === "proactive"
                          ? "chill"
                          : "proactive",
                    })
                  }
                  className={`col-span-2 flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border text-xs font-medium ${
                    (settings.idleLife.idlePersonality ?? "proactive") === "proactive"
                      ? "border-pink-400/60 bg-pink-500/20 text-pink-100"
                      : "border-white/15 bg-white/5 text-zinc-200"
                  }`}
                >
                  {(settings.idleLife.idlePersonality ?? "proactive") === "proactive"
                    ? "💬 Modo Ativo: Chama p/ Conversar"
                    : "😌 Modo Ocioso: Silenciosa"}
                </button>
                <button
                  type="button"
                  data-testid="pc-action-wakeword"
                  onClick={() =>
                    dispatchRemoteControl({ wakeWordEnabled: !settings.wakeWordEnabled })
                  }
                  className={`col-span-2 sm:col-span-3 flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border text-xs font-medium ${
                    settings.wakeWordEnabled
                      ? "border-cyan-400/60 bg-cyan-500/20 text-cyan-100"
                      : "border-white/15 bg-white/5 text-zinc-200"
                  }`}
                >
                  {settings.wakeWordEnabled
                    ? `🎙️ Voz por Comando ("Ei ${displayName}")`
                    : "🎙️ Voz Automática Livre (Sempre Ouvindo)"}
                </button>
                <button
                  type="button"
                  onClick={() => dispatchRemoteControl({ gamingMode: !settings.gamingMode })}
                  className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border text-xs font-medium ${
                    settings.gamingMode
                      ? "border-emerald-400 bg-emerald-400 text-zinc-950 font-semibold"
                      : "border-white/15 bg-white/5 text-zinc-200"
                  }`}
                >
                  <GameController size={16} /> {settings.gamingMode ? "Gamer ON" : "Modo Gamer"}
                </button>
                <button
                  type="button"
                  data-testid="pc-action-battery-saver"
                  aria-pressed={settings.batterySaverMode}
                  onClick={() =>
                    dispatchRemoteControl({ batterySaverMode: !settings.batterySaverMode })
                  }
                  className={`col-span-1 sm:col-span-2 flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border text-xs font-medium ${
                    settings.batterySaverMode
                      ? "border-emerald-400 bg-emerald-500/25 text-emerald-100 font-semibold"
                      : "border-white/15 bg-white/5 text-zinc-200"
                  }`}
                >
                  <BatteryCharging
                    size={16}
                    weight={settings.batterySaverMode ? "fill" : "duotone"}
                    className="text-emerald-300"
                  />
                  <span>
                    {settings.batterySaverMode ? "Eco Bateria ON (Celular)" : "Eco Bateria (Celular)"}
                  </span>
                </button>
              </div>

              <div className="space-y-2 border-t border-white/10 pt-3">
                <span className="block text-xs font-mono uppercase tracking-wider text-zinc-400">
                  Rastreamento Esquerda ↔ Direita (no celular)
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: "off", label: "Desligado (Leve)", icon: <Sliders size={14} /> },
                      { id: "sensors", label: "Sensores", icon: <Compass size={14} /> },
                      { id: "camera", label: "Câmera", icon: <Camera size={14} /> },
                    ] as Array<{ id: PresenceTrackingMode; label: string; icon: React.ReactNode }>
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => dispatchRemoteControl({ trackingMode: m.id })}
                      className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border text-xs font-medium ${
                        settings.idleLife.trackingMode === m.id
                          ? "border-cyan-400 bg-cyan-400/20 text-cyan-100"
                          : "border-white/10 bg-black/30 text-zinc-300"
                      }`}
                    >
                      {m.icon}
                      <span>{m.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Volume, Brightness, Ambient & Send Speech */}
            <div className="space-y-4 rounded-3xl border border-white/10 bg-white/[0.025] p-5">
              <h2 className="text-sm font-semibold text-white">Som, Brilho & Comandos ao Celular</h2>

              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => dispatchRemoteControl({ muted: !settings.muted })}
                    className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-white/10 bg-black/40 text-cyan-300"
                  >
                    {settings.muted ? <SpeakerSlash size={18} className="text-rose-400" /> : <SpeakerHigh size={18} />}
                  </button>
                  <div className="flex-1">
                    <div className="mb-1 flex justify-between text-xs text-zinc-300">
                      <span>Volume do Celular</span>
                      <span className="font-mono text-cyan-300">{volPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={volPct}
                      onChange={(e) =>
                        dispatchRemoteControl({ volumeSet: Number(e.target.value) / 100 })
                      }
                      className="w-full accent-cyan-400"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => dispatchRemoteControl({ volumeDelta: -0.15 })}
                    className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-white/10 bg-black/40 text-zinc-300"
                  >
                    <SpeakerLow size={16} />
                  </button>
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-xs text-zinc-300">
                    <span>Brilho da Tela do Celular</span>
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
                      dispatchRemoteControl({ brightnessSet: Number(e.target.value) / 100 })
                    }
                    className="w-full accent-amber-400"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: "off", label: "Ambiente OFF" },
                      { id: "rain", label: "Chuva" },
                      { id: "cyber-focus", label: "Foco" },
                    ] as Array<{ id: AmbientSoundId; label: string }>
                  ).map((amb) => (
                    <button
                      key={amb.id}
                      type="button"
                      onClick={() => dispatchRemoteControl({ ambientSound: amb.id })}
                      className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border text-xs ${
                        settings.ambientSound === amb.id
                          ? "border-cyan-400 bg-cyan-400/20 text-cyan-100"
                          : "border-white/10 bg-black/30 text-zinc-300"
                      }`}
                    >
                      {amb.id === "rain" && <CloudRain size={14} />}
                      <span>{amb.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 border-t border-white/10 pt-3">
                <div className="flex gap-2">
                  <input
                    type="text"
                    data-testid="pc-remote-prompt-input"
                    value={remoteInput}
                    onChange={(e) => setRemoteInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void handleSendPromptToPhone();
                    }}
                    placeholder={`Perguntar para a ${displayName} no celular...`}
                    className="min-h-[42px] flex-1 rounded-xl border border-white/15 bg-black/50 px-3 text-sm text-zinc-100 outline-none focus:border-pink-400"
                  />
                  <button
                    type="button"
                    data-testid="pc-remote-prompt-send"
                    onClick={() => void handleSendPromptToPhone()}
                    className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-pink-500 px-4 text-xs font-semibold text-white"
                  >
                    <PaperPlaneTilt size={15} weight="fill" /> Enviar
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={speakOnlyInput}
                    onChange={(e) => setSpeakOnlyInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void handleSpeakOnly();
                    }}
                    placeholder={`Fazer a ${displayName} falar uma frase no celular...`}
                    className="min-h-[42px] flex-1 rounded-xl border border-white/15 bg-black/50 px-3 text-sm text-zinc-100 outline-none focus:border-cyan-400"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSpeakOnly()}
                    className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-cyan-400/50 bg-cyan-400/15 px-4 text-xs font-semibold text-cyan-200"
                  >
                    Falar
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: CONVERSATION HISTORY */}
        {tab === "history" && (
          <div className="space-y-4 rounded-3xl border border-white/10 bg-white/[0.025] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-white">Histórico de Conversa Sincronizado</h2>
                <p className="text-xs text-zinc-400">{messages.length} mensagens salvas</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportHistory}
                  disabled={messages.length === 0}
                  className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs text-zinc-200 disabled:opacity-40"
                >
                  <DownloadSimple size={15} /> Exportar .TXT
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void clearMessages().then(() => {
                      setMessages([]);
                      void pushNow();
                    })
                  }
                  className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-400/10 px-3 text-xs text-rose-200"
                >
                  <Trash size={15} /> Limpar
                </button>
              </div>
            </div>

            <input
              type="search"
              value={historyQuery}
              onChange={(e) => setHistoryQuery(e.target.value)}
              placeholder="Pesquisar no histórico..."
              className="min-h-[42px] w-full rounded-xl border border-white/15 bg-black/50 px-3 text-sm text-zinc-100 outline-none focus:border-pink-400"
            />

            <div className="max-h-[60vh] space-y-2.5 overflow-y-auto pr-1 thin-scroll">
              {filteredMessages.length === 0 ? (
                <p className="py-10 text-center text-xs text-zinc-500">
                  Nenhuma conversa registrada ainda.
                </p>
              ) : (
                filteredMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-2xl border p-3 text-sm ${
                      m.role === "user"
                        ? "ml-8 border-cyan-400/25 bg-cyan-400/10 text-cyan-50"
                        : "mr-8 border-white/10 bg-white/[0.04] text-zinc-100"
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between text-[10px] font-mono text-zinc-400">
                      <span>{m.role === "user" ? "VOCÊ" : displayName.toUpperCase()}</span>
                      <span>{new Date(m.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 4: LONG-TERM MEMORY, AGENDA, TASKS & NOTES */}
        {tab === "memory" && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="space-y-3 rounded-3xl border border-white/10 bg-white/[0.025] p-5">
              <div className="flex items-center gap-2">
                <Brain size={18} className="text-pink-400" />
                <h2 className="text-sm font-semibold text-white">Memória de Longo Prazo</h2>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  data-testid="pc-memory-input"
                  value={newMemoryText}
                  onChange={(e) => setNewMemoryText(e.target.value)}
                  placeholder="Ex.: Gosto de café sem açúcar / jogo à noite"
                  className="min-h-[42px] flex-1 rounded-xl border border-white/15 bg-black/50 px-3 text-xs text-zinc-100 outline-none focus:border-pink-400"
                />
                <select
                  value={newMemoryCat}
                  onChange={(e) => setNewMemoryCat(e.target.value as MemoryFact["category"])}
                  className="min-h-[42px] rounded-xl border border-white/15 bg-zinc-900 px-2 text-xs text-zinc-200"
                >
                  <option value="preference">Preferência</option>
                  <option value="profile">Perfil</option>
                  <option value="goal">Meta</option>
                  <option value="context">Contexto</option>
                </select>
                <button
                  type="button"
                  data-testid="pc-memory-add"
                  onClick={() => {
                    if (!newMemoryText.trim()) return;
                    void upsertMemory(newMemoryText.trim(), newMemoryCat).then(() => {
                      setNewMemoryText("");
                      void refreshLocal().then(() => pushNow());
                    });
                  }}
                  className="flex min-h-[42px] items-center justify-center rounded-xl bg-pink-500 px-3.5 text-white"
                >
                  <Plus size={16} weight="bold" />
                </button>
              </div>
              <div className="max-h-72 space-y-2 overflow-y-auto thin-scroll">
                {memories.length === 0 ? (
                  <p className="text-xs text-zinc-500">Nenhuma memória salva.</p>
                ) : (
                  memories.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-start justify-between gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="block font-mono text-[10px] uppercase text-pink-300">
                          {m.category}
                        </span>
                        <span className="text-zinc-100">{m.fact}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void deleteMemory(m.id).then(() => refreshLocal().then(() => pushNow()))
                        }
                        className="text-zinc-500 hover:text-rose-400"
                      >
                        <Trash size={14} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-3 rounded-3xl border border-white/10 bg-white/[0.025] p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CalendarPlus size={18} className="text-cyan-400" />
                  <h2 className="text-sm font-semibold text-white">Agenda & Compromissos</h2>
                </div>
                <button
                  type="button"
                  onClick={handleExportIcs}
                  disabled={agendaEvents.length === 0}
                  className="flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-1 text-[11px] text-cyan-200 disabled:opacity-40"
                >
                  <DownloadSimple size={13} /> .ICS
                </button>
              </div>
              <div className="grid grid-cols-[1fr_auto_auto_auto] gap-1.5">
                <input
                  type="text"
                  value={newAgendaTitle}
                  onChange={(e) => setNewAgendaTitle(e.target.value)}
                  placeholder="Novo compromisso..."
                  className="min-h-[40px] rounded-xl border border-white/15 bg-black/50 px-3 text-xs text-zinc-100 outline-none focus:border-cyan-400"
                />
                <input
                  type="date"
                  value={newAgendaDate}
                  onChange={(e) => setNewAgendaDate(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-white/15 bg-black/50 px-2 text-xs text-zinc-100"
                />
                <input
                  type="time"
                  value={newAgendaTime}
                  onChange={(e) => setNewAgendaTime(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-white/15 bg-black/50 px-2 text-xs text-zinc-100"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newAgendaTitle.trim()) return;
                    void addAgendaEvent({
                      title: newAgendaTitle.trim(),
                      date: newAgendaDate || getTodayIsoDate(),
                      time: newAgendaTime || "15:00",
                    }).then(() => {
                      setNewAgendaTitle("");
                      void refreshLocal().then(() => pushNow());
                    });
                  }}
                  className="flex min-h-[40px] items-center justify-center rounded-xl bg-cyan-400 px-3 text-zinc-950"
                >
                  <Plus size={16} weight="bold" />
                </button>
              </div>
              <div className="max-h-72 space-y-2 overflow-y-auto thin-scroll">
                {agendaEvents.length === 0 ? (
                  <p className="text-xs text-zinc-500">Sem compromissos agendados.</p>
                ) : (
                  agendaEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-mono text-cyan-300">
                          {ev.date} {ev.time}
                        </span>
                        <span className="ml-2 text-zinc-100">{ev.title}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void deleteAgendaEvent(ev.id).then(() => refreshLocal().then(() => pushNow()))
                        }
                        className="text-zinc-500 hover:text-rose-400"
                      >
                        <Trash size={14} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Tasks */}
            <div className="space-y-3 rounded-3xl border border-white/10 bg-white/[0.025] p-5">
              <h2 className="text-sm font-semibold text-white">Tarefas ({tasks.length})</h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Nova tarefa..."
                  className="min-h-[40px] flex-1 rounded-xl border border-white/15 bg-black/50 px-3 text-xs text-zinc-100"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newTaskTitle.trim()) return;
                    void addTask({ title: newTaskTitle.trim(), priority: "medium" }).then(() => {
                      setNewTaskTitle("");
                      void refreshLocal().then(() => pushNow());
                    });
                  }}
                  className="rounded-xl bg-emerald-400 px-3 text-zinc-950"
                >
                  <Plus size={16} weight="bold" />
                </button>
              </div>
              <div className="max-h-56 space-y-1.5 overflow-y-auto thin-scroll">
                {tasks.map((tk) => (
                  <div
                    key={tk.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        void toggleTask(tk.id).then(() => refreshLocal().then(() => pushNow()))
                      }
                      className={`text-left ${tk.done ? "text-zinc-500 line-through" : "text-zinc-100"}`}
                    >
                      {tk.title}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void deleteTask(tk.id).then(() => refreshLocal().then(() => pushNow()))
                      }
                      className="text-zinc-500 hover:text-rose-400"
                    >
                      <Trash size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Notes & Timers */}
            <div className="space-y-3 rounded-3xl border border-white/10 bg-white/[0.025] p-5">
              <h2 className="text-sm font-semibold text-white">
                Notas ({notes.length}) & Timers ({timers.filter((t) => !t.triggered).length})
              </h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newNoteText}
                  onChange={(e) => setNewNoteText(e.target.value)}
                  placeholder="Nova nota rápida..."
                  className="min-h-[40px] flex-1 rounded-xl border border-white/15 bg-black/50 px-3 text-xs text-zinc-100"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newNoteText.trim()) return;
                    void addNote(newNoteText.trim()).then(() => {
                      setNewNoteText("");
                      void refreshLocal().then(() => pushNow());
                    });
                  }}
                  className="rounded-xl bg-amber-400 px-3 text-zinc-950"
                >
                  <Plus size={16} weight="bold" />
                </button>
              </div>
              <div className="max-h-56 space-y-1.5 overflow-y-auto thin-scroll">
                {notes.map((n) => (
                  <div
                    key={n.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        void toggleNote(n.id).then(() => refreshLocal().then(() => pushNow()))
                      }
                      className={`text-left ${n.done ? "text-zinc-500 line-through" : "text-zinc-100"}`}
                    >
                      {n.text}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void deleteNote(n.id).then(() => refreshLocal().then(() => pushNow()))
                      }
                      className="text-zinc-500 hover:text-rose-400"
                    >
                      <Trash size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: PAIR PHONE (QR CODE & SHORT ROOM CODE) */}
        {tab === "pair" && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="space-y-4 rounded-3xl border border-pink-400/25 bg-pink-500/[0.04] p-5">
              <div className="flex items-center gap-2">
                <QrCode size={20} className="text-pink-400" />
                <h2 className="text-sm font-semibold text-white">Parear Celular via QR Code</h2>
              </div>
              <p className="text-xs leading-relaxed text-zinc-300">
                Escaneie o QR Code com a câmera do celular (Poco M3 / Android / iPhone). O celular
                abre o avatar 3D em tela cheia ultraleve sincronizado com tudo que você editar aqui no PC.
              </p>

              {qrUrl && (
                <div className="flex flex-col items-center gap-3 rounded-2xl bg-white p-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrUrl}
                    alt={`QR Code ${settings.sync.roomCode}`}
                    className="h-52 w-52 rounded-lg"
                  />
                  <span className="font-mono text-sm font-bold text-zinc-900">
                    {settings.sync.roomCode}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!pairUrl) return;
                    void navigator.clipboard?.writeText(pairUrl);
                    setCopiedLink(true);
                    window.setTimeout(() => setCopiedLink(false), 1800);
                  }}
                  className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-pink-500 px-3 text-xs font-semibold text-white"
                >
                  {copiedLink ? <Check size={15} /> : <Copy size={15} />}
                  <span>{copiedLink ? "Link Copiado!" : "Copiar Link do Celular"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const fresh = generateRoomCode();
                    setDraftRoom(null);
                    updateSettings({
                      ...settings,
                      sync: { ...settings.sync, enabled: true, roomCode: fresh },
                    });
                  }}
                  className="min-h-[42px] rounded-xl border border-white/15 bg-white/5 px-3 text-xs text-zinc-200"
                >
                  Novo Código
                </button>
              </div>
            </div>

            <div className="space-y-4 rounded-3xl border border-white/10 bg-white/[0.025] p-5">
              <div className="flex items-center gap-2">
                <Plug size={20} className="text-cyan-400" />
                <h2 className="text-sm font-semibold text-white">Entrar no Código do Celular</h2>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setDraftRoom(e.target.value.toUpperCase())}
                  placeholder="AINE-XXXXXX"
                  className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-black/50 px-3 font-mono text-sm uppercase text-white outline-none focus:border-cyan-400"
                />
                <button
                  type="button"
                  onClick={() => {
                    const clean = joinCode.trim().toUpperCase();
                    if (!/^[A-Z0-9-]{6,32}$/.test(clean)) return;
                    setDraftRoom(null);
                    updateSettings({
                      ...settings,
                      sync: { ...settings.sync, enabled: true, roomCode: clean },
                    });
                    void syncNow();
                    showToast(`Conectado à sala ${clean}`);
                  }}
                  className="min-h-[44px] rounded-xl bg-cyan-400 px-4 text-xs font-semibold text-zinc-950"
                >
                  Conectar
                </button>
              </div>

              <div className="space-y-2 border-t border-white/10 pt-3">
                <span className="block text-xs font-mono uppercase tracking-wider text-zinc-400">
                  Dispositivos Conectados ({syncStatus.devices.length})
                </span>
                {syncStatus.devices.length === 0 ? (
                  <p className="text-xs text-zinc-500">Nenhum dispositivo listado ainda.</p>
                ) : (
                  syncStatus.devices.map((dev) => (
                    <div
                      key={dev.deviceId}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs"
                    >
                      <span className="flex items-center gap-2 text-zinc-100">
                        {dev.deviceType === "mobile" ? (
                          <DeviceMobile size={15} className="text-pink-400" />
                        ) : (
                          <Desktop size={15} className="text-cyan-400" />
                        )}
                        {dev.label}
                      </span>
                      <span className="font-mono text-[10px] text-emerald-300">online</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {miniPetOpen && (
        <FloatingMiniPetWidget
          settings={settings}
          activeAvatar={activeAvatar}
          displayName={displayName}
          onPopOutPip={() => void handleLaunchDesktopOverlay()}
          onClose={() => setMiniPetOpen(false)}
        />
      )}
    </div>
  );
}
