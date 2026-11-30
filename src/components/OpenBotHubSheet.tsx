"use client";

import { useEffect, useRef, useState } from "react";
import {
  Calculator,
  Check,
  CloudSun,
  Desktop,
  MapPin,
  Plus,
  Robot,
  SunHorizon,
  Timer,
  Trash,
  WhatsappLogo,
  X,
  YoutubeLogo,
} from "@phosphor-icons/react";
import type { CompanionTask, LanguageCode } from "@/types/companion";
import { UI_COPY } from "@/lib/i18n";

interface OpenBotHubSheetProps {
  open: boolean;
  language: LanguageCode;
  tasks: CompanionTask[];
  onClose: () => void;
  onAddTask: (input: {
    title: string;
    priority: CompanionTask["priority"];
    dueTime?: string;
  }) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onRunAgentPrompt: (prompt: string) => void;
  onOpenSync: () => void;
}

export function OpenBotHubSheet({
  open,
  language,
  tasks,
  onClose,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onRunAgentPrompt,
  onOpenSync,
}: OpenBotHubSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [priority, setPriority] = useState<CompanionTask["priority"]>("medium");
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

  const routines =
    language === "pt-BR"
      ? [
          {
            id: "briefing",
            icon: SunHorizon,
            label: "Resumo do Dia",
            prompt: "Resumo do meu dia",
          },
          {
            id: "weather",
            icon: CloudSun,
            label: "Clima Agora",
            prompt: "Como está o clima em São Paulo?",
          },
          {
            id: "focus",
            icon: Timer,
            label: "Foco 25 min",
            prompt: "Inicia um timer de 25 minutos para foco",
          },
          {
            id: "calc",
            icon: Calculator,
            label: "Dólar Hoje",
            prompt: "Quanto é 100 dólares em reais?",
          },
        ]
      : [
          {
            id: "briefing",
            icon: SunHorizon,
            label: "Daily Briefing",
            prompt: "Give me my daily briefing",
          },
          {
            id: "weather",
            icon: CloudSun,
            label: "Live Weather",
            prompt: "What's the weather in São Paulo?",
          },
          {
            id: "focus",
            icon: Timer,
            label: "25m Focus",
            prompt: "Start a 25 minute focus timer",
          },
          {
            id: "calc",
            icon: Calculator,
            label: "USD → BRL",
            prompt: "Convert 100 USD to BRL",
          },
        ];

  const pendingCount = tasks.filter((item) => !item.done).length;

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
              {t.openBotTitle}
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

        {/* Daily Routines */}
        <div className="mb-5">
          <span className="mb-2 block text-xs font-mono uppercase tracking-wider text-zinc-400">
            {language === "pt-BR" ? "Rotinas 1-Toque" : "1-Tap Daily Routines"}
          </span>
          <div className="grid grid-cols-2 gap-2">
            {routines.map((r) => {
              const Icon = r.icon;
              return (
                <button
                  key={r.id}
                  type="button"
                  data-testid={`routine-${r.id}`}
                  onClick={() => {
                    onClose();
                    onRunAgentPrompt(r.prompt);
                  }}
                  className="flex min-h-[48px] items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.03] px-3 text-left text-xs font-medium text-zinc-100 transition hover:border-emerald-400/50 active:scale-[0.98]"
                >
                  <Icon size={18} className="shrink-0 text-emerald-400" weight="duotone" />
                  <span>{r.label}</span>
                </button>
              );
            })}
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
            className="mb-3 space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3"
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
              className="min-h-[42px] w-full rounded-xl border border-white/15 bg-zinc-900 px-3 text-sm text-zinc-100 outline-none focus:border-emerald-400"
            />
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="time"
                aria-label="Due time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className="min-h-[40px] rounded-xl border border-white/15 bg-zinc-900 px-2.5 text-xs text-zinc-200 outline-none focus:border-emerald-400"
              />
              <select
                aria-label="Priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as CompanionTask["priority"])}
                className="min-h-[40px] rounded-xl border border-white/15 bg-zinc-900 px-2.5 text-xs text-zinc-200 outline-none"
              >
                <option value="low">{language === "pt-BR" ? "Baixa" : "Low"}</option>
                <option value="medium">{language === "pt-BR" ? "Média" : "Medium"}</option>
                <option value="high">{language === "pt-BR" ? "Alta" : "High"}</option>
              </select>
              <button
                type="submit"
                data-testid="add-task-btn"
                className="ml-auto flex min-h-[40px] items-center gap-1 rounded-xl bg-emerald-400 px-3.5 text-xs font-semibold text-zinc-950"
              >
                <Plus size={15} weight="bold" />
                <span>{language === "pt-BR" ? "Adicionar" : "Add"}</span>
              </button>
            </div>
          </form>

          <div className="space-y-1.5">
            {tasks.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 py-4 text-center text-xs text-zinc-500">
                {language === "pt-BR"
                  ? "Sem tarefas ainda — adicione acima ou peça por voz."
                  : "No tasks yet — add one above or speak naturally."}
              </p>
            ) : (
              tasks.map((task) => (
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
                    <div className="min-w-0">
                      <span
                        className={`block truncate ${
                          task.done ? "text-zinc-500 line-through" : "text-zinc-100"
                        }`}
                      >
                        {task.title}
                      </span>
                      <div className="flex items-center gap-1.5 text-[10px] font-mono text-zinc-400">
                        {task.dueTime && <span>{task.dueTime}</span>}
                        <span
                          className={
                            task.priority === "high"
                              ? "text-rose-400"
                              : task.priority === "medium"
                                ? "text-amber-300"
                                : "text-zinc-500"
                          }
                        >
                          {task.priority.toUpperCase()}
                        </span>
                      </div>
                    </div>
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
              ))
            )}
          </div>
        </div>

        {/* Mobile Open Bot Quick App Actions */}
        <div>
          <span className="mb-2 block text-xs font-mono uppercase tracking-wider text-zinc-400">
            {language === "pt-BR" ? "Ações Rápidas Celular & PC" : "Mobile & PC Quick Launchers"}
          </span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => {
                onClose();
                onRunAgentPrompt(
                  language === "pt-BR"
                    ? "Abrir WhatsApp dizendo oi"
                    : "Open WhatsApp saying hello",
                );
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
                onRunAgentPrompt(
                  language === "pt-BR"
                    ? "Abrir no Maps cafeteria perto"
                    : "Open Maps coffee nearby",
                );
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
                onRunAgentPrompt(
                  language === "pt-BR"
                    ? "Abrir YouTube lo-fi focus"
                    : "Open YouTube lo-fi focus",
                );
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
              className="flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-2xl border border-white/10 bg-white/[0.03] p-2 text-[11px] text-zinc-200 hover:border-cyan-400/50"
            >
              <Desktop size={18} className="text-cyan-300" />
              <span>PC Bridge</span>
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
