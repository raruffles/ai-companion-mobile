"use client";

import { useEffect, useRef, useState } from "react";
import {
  CalendarPlus,
  Check,
  CloudRain,
  Desktop,
  DownloadSimple,
  GameController,
  MapPin,
  Plus,
  Robot,
  SpeakerHigh,
  SpeakerSlash,
  Sun,
  SunHorizon,
  Timer,
  Trash,
  WhatsappLogo,
  X,
  YoutubeLogo,
} from "@phosphor-icons/react";
import type {
  AgendaEvent,
  AmbientSoundId,
  CompanionSettings,
  CompanionTask,
  LanguageCode,
} from "@/types/companion";
import { exportAgendaToIcs, getTodayIsoDate } from "@/lib/storage";
import { UI_COPY } from "@/lib/i18n";

interface OpenBotHubSheetProps {
  open: boolean;
  language: LanguageCode;
  settings: CompanionSettings;
  tasks: CompanionTask[];
  agendaEvents: AgendaEvent[];
  onClose: () => void;
  onUpdateSettings: (next: CompanionSettings) => void;
  onToggleGamingMode: () => void;
  onAddTask: (input: {
    title: string;
    priority: CompanionTask["priority"];
    dueTime?: string;
  }) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onAddAgendaEvent: (input: { title: string; date: string; time: string }) => void;
  onDeleteAgendaEvent: (id: string) => void;
  onStartQuickTimer: (seconds: number, label: string) => void;
  onRunAgentPrompt: (prompt: string) => void;
  onOpenSync: () => void;
}

export function OpenBotHubSheet({
  open,
  language,
  settings,
  tasks,
  agendaEvents,
  onClose,
  onUpdateSettings,
  onToggleGamingMode,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onAddAgendaEvent,
  onDeleteAgendaEvent,
  onStartQuickTimer,
  onRunAgentPrompt,
  onOpenSync,
}: OpenBotHubSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [priority, setPriority] = useState<CompanionTask["priority"]>("medium");
  const [evTitle, setEvTitle] = useState("");
  const [evDate, setEvDate] = useState(getTodayIsoDate);
  const [evTime, setEvTime] = useState("15:00");
  const t = UI_COPY[language];

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  const handleExportIcs = () => {
    const ics = exportAgendaToIcs(agendaEvents);
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "kora-agenda.ics";
    a.click();
    URL.revokeObjectURL(url);
  };

  const pendingCount = tasks.filter((item) => !item.done).length;
  const volPct = settings.muted ? 0 : Math.round(settings.masterVolume * 100);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="openbot-hub-title"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = "";
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="m-auto w-[calc(100vw-1.5rem)] max-w-lg rounded-3xl border border-white/10 bg-[#0C0F16] p-0 text-zinc-100 shadow-2xl"
    >
      <div className="max-h-[85dvh] overflow-y-auto p-5 thin-scroll">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Robot size={20} className="text-emerald-400" weight="duotone" />
            <h1 id="openbot-hub-title" className="text-base font-semibold">
              {language === "pt-BR" ? "Central Alexa & Razer • Agenda" : "Alexa & Razer • Agenda"}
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

        {/* Alexa / Google / Razer Quick Hardware & Audio Controls */}
        <div className="mb-5 space-y-3 rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.04] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-mono uppercase tracking-wider text-emerald-300">
              {language === "pt-BR" ? "Controles Alexa & Razer" : "Alexa & Razer Controls"}
            </span>
            <button
              type="button"
              data-testid="hub-razer-toggle"
              onClick={onToggleGamingMode}
              className={`flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition ${
                settings.gamingMode
                  ? "bg-emerald-400 text-zinc-950"
                  : "border border-emerald-400/40 bg-emerald-400/10 text-emerald-200"
              }`}
            >
              <GameController size={15} weight="bold" />
              <span>{settings.gamingMode ? "Razer ON" : "Modo Gamer"}</span>
            </button>
          </div>

          {/* Volume Slider */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...settings, muted: !settings.muted })}
              aria-label="Toggle mute"
              className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-white/10 bg-black/40 text-cyan-300"
            >
              {settings.muted ? <SpeakerSlash size={17} className="text-rose-400" /> : <SpeakerHigh size={17} />}
            </button>
            <div className="flex-1">
              <div className="mb-0.5 flex justify-between text-[11px] text-zinc-400">
                <span>{language === "pt-BR" ? "Volume da Voz & Som" : "Master Volume"}</span>
                <span className="font-mono text-zinc-200">{volPct}%</span>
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
                className="w-full accent-emerald-400"
              />
            </div>
          </div>

          {/* Brightness Slider */}
          <div className="flex items-center gap-2.5">
            <div className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-white/10 bg-black/40 text-amber-300">
              <Sun size={17} />
            </div>
            <div className="flex-1">
              <div className="mb-0.5 flex justify-between text-[11px] text-zinc-400">
                <span>{language === "pt-BR" ? "Brilho / Dimmer Noturno" : "Screen Brightness"}</span>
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
                  onUpdateSettings({
                    ...settings,
                    screenBrightness: Number(e.target.value) / 100,
                  })
                }
                className="w-full accent-amber-400"
              />
            </div>
          </div>

          {/* Ambient Soundscape + Game Cooldown Timers */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {(
              [
                { id: "off", label: language === "pt-BR" ? "Som Off" : "Off" },
                { id: "rain", label: language === "pt-BR" ? "Chuva" : "Rain" },
                { id: "cyber-focus", label: "Cyber Focus" },
              ] as Array<{ id: AmbientSoundId; label: string }>
            ).map((amb) => (
              <button
                key={amb.id}
                type="button"
                onClick={() => onUpdateSettings({ ...settings, ambientSound: amb.id })}
                className={`flex min-h-[34px] items-center gap-1 rounded-xl border px-2.5 text-xs font-medium ${
                  settings.ambientSound === amb.id
                    ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-200"
                    : "border-white/10 bg-black/30 text-zinc-300"
                }`}
              >
                {amb.id === "rain" && <CloudRain size={14} />}
                <span>{amb.label}</span>
              </button>
            ))}

            <button
              type="button"
              onClick={() => onStartQuickTimer(90, "Respawn / Buff 90s")}
              className="ml-auto flex min-h-[34px] items-center gap-1 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-2.5 text-xs text-emerald-200"
            >
              <Timer size={14} />
              <span>+90s Game</span>
            </button>
          </div>
        </div>

        {/* Agenda / Calendar Appointments */}
        <div className="mb-5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-mono uppercase tracking-wider text-zinc-400">
              {language === "pt-BR"
                ? `Agenda & Compromissos (${agendaEvents.length})`
                : `Calendar Agenda (${agendaEvents.length})`}
            </span>
            {agendaEvents.length > 0 && (
              <button
                type="button"
                onClick={handleExportIcs}
                className="flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 text-[11px] text-cyan-300"
              >
                <DownloadSimple size={13} />
                <span>.ICS</span>
              </button>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!evTitle.trim()) return;
              onAddAgendaEvent({ title: evTitle.trim(), date: evDate, time: evTime });
              setEvTitle("");
            }}
            className="mb-2.5 space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3"
          >
            <input
              type="text"
              data-testid="new-agenda-input"
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              placeholder={
                language === "pt-BR"
                  ? "Ex.: Reunião, Dentista, Treino com o time..."
                  : "e.g., Team standup, Dentist, Ranked match..."
              }
              className="min-h-[40px] w-full rounded-xl border border-white/15 bg-zinc-900 px-3 text-sm text-zinc-100 outline-none focus:border-cyan-400"
            />
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                aria-label="Event date"
                value={evDate}
                onChange={(e) => setEvDate(e.target.value)}
                className="min-h-[38px] rounded-xl border border-white/15 bg-zinc-900 px-2 text-xs text-zinc-200 outline-none"
              />
              <input
                type="time"
                aria-label="Event time"
                value={evTime}
                onChange={(e) => setEvTime(e.target.value)}
                className="min-h-[38px] rounded-xl border border-white/15 bg-zinc-900 px-2 text-xs text-zinc-200 outline-none"
              />
              <button
                type="submit"
                data-testid="add-agenda-btn"
                className="ml-auto flex min-h-[38px] items-center gap-1 rounded-xl bg-cyan-400 px-3 text-xs font-semibold text-zinc-950"
              >
                <CalendarPlus size={15} weight="bold" />
                <span>{language === "pt-BR" ? "Agendar" : "Schedule"}</span>
              </button>
            </div>
          </form>

          <div className="space-y-1.5">
            {agendaEvents.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 py-3 text-center text-xs text-zinc-500">
                {language === "pt-BR"
                  ? "Sem compromissos — adicione acima ou diga 'agendar reunião às 18h'."
                  : "No events — add above or say 'schedule meeting at 18:00'."}
              </p>
            ) : (
              agendaEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-cyan-400/20 bg-cyan-400/[0.04] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="block truncate font-medium text-zinc-100">{ev.title}</span>
                    <span className="font-mono text-[10px] text-cyan-300">
                      {ev.date} • {ev.time}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete event"
                    onClick={() => onDeleteAgendaEvent(ev.id)}
                    className="flex min-h-[36px] min-w-[36px] items-center justify-center text-zinc-400 hover:text-rose-400"
                  >
                    <Trash size={15} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Daily Tasks */}
        <div className="mb-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-mono uppercase tracking-wider text-zinc-400">
              {language === "pt-BR"
                ? `Tarefas do Dia (${pendingCount} pendentes)`
                : `Daily Tasks (${pendingCount} pending)`}
            </span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onRunAgentPrompt(language === "pt-BR" ? "Resumo do meu dia" : "Daily briefing");
              }}
              className="flex items-center gap-1 text-xs text-emerald-300 hover:underline"
            >
              <SunHorizon size={14} />
              <span>{language === "pt-BR" ? "Ouvir Resumo" : "Speak Briefing"}</span>
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!title.trim()) return;
              onAddTask({
                title: title.trim(),
                priority,
                dueTime: dueTime.trim() || undefined,
              });
              setTitle("");
              setDueTime("");
            }}
            className="mb-2.5 space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3"
          >
            <input
              type="text"
              data-testid="new-task-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                language === "pt-BR"
                  ? "Ex.: Revisar deploy, academia, pagar conta..."
                  : "e.g., Review deploy, gym, pay bill..."
              }
              className="min-h-[40px] w-full rounded-xl border border-white/15 bg-zinc-900 px-3 text-sm text-zinc-100 outline-none focus:border-emerald-400"
            />
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="time"
                aria-label="Due time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className="min-h-[38px] rounded-xl border border-white/15 bg-zinc-900 px-2.5 text-xs text-zinc-200 outline-none"
              />
              <select
                aria-label="Priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as CompanionTask["priority"])}
                className="min-h-[38px] rounded-xl border border-white/15 bg-zinc-900 px-2.5 text-xs text-zinc-200 outline-none"
              >
                <option value="low">{language === "pt-BR" ? "Baixa" : "Low"}</option>
                <option value="medium">{language === "pt-BR" ? "Média" : "Medium"}</option>
                <option value="high">{language === "pt-BR" ? "Alta" : "High"}</option>
              </select>
              <button
                type="submit"
                data-testid="add-task-btn"
                className="ml-auto flex min-h-[38px] items-center gap-1 rounded-xl bg-emerald-400 px-3 text-xs font-semibold text-zinc-950"
              >
                <Plus size={15} weight="bold" />
                <span>{language === "pt-BR" ? "Adicionar" : "Add"}</span>
              </button>
            </div>
          </form>

          <div className="space-y-1.5">
            {tasks.map((task) => (
              <div
                key={task.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs"
              >
                <button
                  type="button"
                  onClick={() => onToggleTask(task.id)}
                  className="flex min-h-[36px] flex-1 items-center gap-2 text-left"
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      task.done
                        ? "border-emerald-400 bg-emerald-400 text-zinc-950"
                        : "border-zinc-500"
                    }`}
                  >
                    {task.done && <Check size={12} weight="bold" />}
                  </span>
                  <span
                    className={`truncate ${task.done ? "text-zinc-500 line-through" : "text-zinc-100"}`}
                  >
                    {task.title}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label="Delete task"
                  onClick={() => onDeleteTask(task.id)}
                  className="flex min-h-[36px] min-w-[36px] items-center justify-center text-zinc-400 hover:text-rose-400"
                >
                  <Trash size={15} />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Mobile & PC Quick Launchers */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => {
              onClose();
              onRunAgentPrompt(language === "pt-BR" ? "Abrir WhatsApp dizendo oi" : "Open WhatsApp");
            }}
            className="flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-2xl border border-white/10 bg-white/[0.03] p-2 text-[11px] text-zinc-200 hover:border-emerald-400/50"
          >
            <WhatsappLogo size={18} className="text-emerald-400" />
            <span>WhatsApp</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onRunAgentPrompt(language === "pt-BR" ? "Abrir no Maps cafeteria perto" : "Open Maps");
            }}
            className="flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-2xl border border-white/10 bg-white/[0.03] p-2 text-[11px] text-zinc-200 hover:border-cyan-400/50"
          >
            <MapPin size={18} className="text-cyan-400" />
            <span>Maps</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onRunAgentPrompt(language === "pt-BR" ? "Abrir YouTube lo-fi focus" : "Open YouTube");
            }}
            className="flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-2xl border border-white/10 bg-white/[0.03] p-2 text-[11px] text-zinc-200 hover:border-rose-400/50"
          >
            <YoutubeLogo size={18} className="text-rose-400" />
            <span>YouTube</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSync();
            }}
            className="flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-2xl border border-cyan-400/40 bg-cyan-400/10 p-2 text-[11px] text-cyan-200"
          >
            <Desktop size={18} className="text-cyan-300" />
            <span>Sync PC</span>
          </button>
        </div>
      </div>
    </dialog>
  );
}
