"use client";

import { useEffect, useRef } from "react";
import { ChatCircleText, Trash, Wrench, X } from "@phosphor-icons/react";
import type { ChatMessage, LanguageCode } from "@/types/companion";
import { UI_COPY } from "@/lib/i18n";

interface ChatDrawerProps {
  open: boolean;
  language: LanguageCode;
  messages: ChatMessage[];
  onClose: () => void;
  onClear: () => void;
  onQuickPrompt: (prompt: string) => void;
}

export function ChatDrawer({
  open,
  language,
  messages,
  onClose,
  onClear,
  onQuickPrompt,
}: ChatDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [open, messages.length]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="chat-drawer-title"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = "";
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="m-auto w-[calc(100vw-1.5rem)] max-w-lg rounded-3xl border border-white/10 bg-[#0C0F16] p-0 text-zinc-100 shadow-2xl"
    >
      <div className="flex max-h-[80dvh] flex-col">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ChatCircleText size={18} className="text-cyan-400" />
            <h1 id="chat-drawer-title" className="text-base font-semibold">
              {t.chatHistory}
            </h1>
          </div>
          <div className="flex items-center gap-1.5">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={onClear}
                className="flex min-h-[44px] items-center gap-1 rounded-full border border-white/10 bg-white/5 px-3 text-xs text-zinc-300 hover:text-rose-300"
              >
                <Trash size={14} />
                <span>{t.clearChat}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t.labels.close}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-white/10 bg-white/5 text-zinc-300"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4 thin-scroll">
          {messages.length === 0 ? (
            <div className="space-y-3 py-4 text-center">
              <p className="text-sm text-zinc-400">{t.labels.emptyChat}</p>
              <div className="flex flex-wrap justify-center gap-2">
                {t.quickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => {
                      onClose();
                      onQuickPrompt(prompt);
                    }}
                    className="min-h-[40px] rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-left text-xs text-zinc-200 transition hover:border-cyan-400/50 active:scale-[0.98]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    msg.role === "user"
                      ? "bg-cyan-400/18 text-zinc-100 border border-cyan-400/30"
                      : "bg-white/[0.05] text-zinc-200 border border-white/10"
                  }`}
                >
                  {msg.toolsUsed && msg.toolsUsed.length > 0 && (
                    <div className="mb-1.5 flex flex-wrap gap-1">
                      {msg.toolsUsed.map((tool, i) => (
                        <span
                          key={`${tool.name}-${i}`}
                          className="inline-flex items-center gap-1 rounded-md bg-cyan-400/15 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300"
                        >
                          <Wrench size={10} />
                          {tool.name}
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                </div>
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>
      </div>
    </dialog>
  );
}
