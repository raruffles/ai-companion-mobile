"use client";

import { useEffect, useRef } from "react";
import {
  Check,
  MusicNotes,
  Shuffle,
  Trash,
  UploadSimple,
  X,
} from "@phosphor-icons/react";
import type { AvatarEntry, LanguageCode, PersonaId } from "@/types/companion";
import { PERSONA_LIST } from "@/lib/personas";
import { UI_COPY } from "@/lib/i18n";

interface AvatarPersonaSheetProps {
  open: boolean;
  language: LanguageCode;
  avatars: AvatarEntry[];
  activeAvatarId: string;
  activePersonaId: PersonaId;
  musicReactive: boolean;
  onClose: () => void;
  onSelectAvatar: (avatarId: string) => void;
  onSelectPersona: (personaId: PersonaId) => void;
  onRandomize: () => void;
  onUploadVrm: (file: File) => void;
  onDeleteCustomAvatar: (id: string) => void;
  onToggleMusicReactive: () => void;
  onTriggerDemoBeat: () => void;
}

export function AvatarPersonaSheet({
  open,
  language,
  avatars,
  activeAvatarId,
  activePersonaId,
  musicReactive,
  onClose,
  onSelectAvatar,
  onSelectPersona,
  onRandomize,
  onUploadVrm,
  onDeleteCustomAvatar,
  onToggleMusicReactive,
  onTriggerDemoBeat,
}: AvatarPersonaSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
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

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="avatar-sheet-title"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = "";
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="m-auto w-[calc(100vw-1.5rem)] max-w-lg rounded-3xl border border-white/10 bg-[#0C0F16] p-0 text-zinc-100 shadow-2xl"
    >
      <div className="max-h-[82dvh] overflow-y-auto p-5 thin-scroll">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h1 id="avatar-sheet-title" className="text-sm font-semibold tracking-tight sm:text-base">
            {t.avatarAndPersona}
          </h1>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              data-testid="randomize-btn"
              onClick={onRandomize}
              className="flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-cyan-400/40 bg-cyan-400/15 px-3 text-xs font-medium text-cyan-200 transition active:scale-[0.97]"
            >
              <Shuffle size={15} weight="bold" />
              <span>{t.randomMode}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.labels.close}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-white/10 bg-white/5 text-zinc-300 transition active:scale-[0.97]"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Avatars */}
        <div className="mb-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-mono uppercase tracking-wider text-zinc-400">
              VRM Avatars
            </span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-medium text-zinc-200 transition hover:bg-white/10 active:scale-[0.97]"
            >
              <UploadSimple size={16} />
              <span>{t.uploadVrm}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".vrm,model/gltf-binary"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadVrm(file);
                e.currentTarget.value = "";
              }}
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {avatars.map((avatar) => {
              const selected = avatar.id === activeAvatarId;
              return (
                <div
                  key={avatar.id}
                  className={`flex items-center justify-between rounded-2xl border p-3 transition ${
                    selected
                      ? "border-cyan-400/60 bg-cyan-400/10"
                      : "border-white/10 bg-white/[0.03]"
                  }`}
                >
                  <button
                    type="button"
                    data-testid={`select-avatar-${avatar.id}`}
                    onClick={() => onSelectAvatar(avatar.id)}
                    className="flex min-h-[44px] flex-1 flex-col items-start justify-center text-left"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-zinc-100">
                        {avatar.name}
                      </span>
                      <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-mono text-zinc-300">
                        {avatar.sizeLabel}
                      </span>
                    </div>
                    <span className="text-xs text-zinc-400">
                      {avatar.subtitle[language]}
                    </span>
                  </button>

                  <div className="flex items-center gap-1">
                    {selected && <Check size={18} className="text-cyan-400" weight="bold" />}
                    {avatar.isCustom && (
                      <button
                        type="button"
                        aria-label={`Remove ${avatar.name}`}
                        onClick={() => onDeleteCustomAvatar(avatar.id)}
                        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-zinc-400 hover:text-rose-400"
                      >
                        <Trash size={16} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Personas */}
        <div className="mb-5">
          <span className="mb-2 block text-xs font-mono uppercase tracking-wider text-zinc-400">
            Personality Presets
          </span>
          <div className="grid grid-cols-1 gap-2">
            {PERSONA_LIST.map((p) => {
              const selected = p.id === activePersonaId;
              return (
                <button
                  key={p.id}
                  type="button"
                  data-testid={`select-persona-${p.id}`}
                  onClick={() => onSelectPersona(p.id)}
                  className={`flex min-h-[52px] items-center justify-between rounded-2xl border p-3 text-left transition active:scale-[0.99] ${
                    selected
                      ? "border-cyan-400/60 bg-cyan-400/10"
                      : "border-white/10 bg-white/[0.03]"
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-zinc-100">{p.name}</span>
                      <span className="text-[11px] font-mono text-cyan-300">
                        {p.archetype[language]}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-400">{p.tagline[language]}</p>
                  </div>
                  {selected && <Check size={18} className="shrink-0 text-cyan-400" weight="bold" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Music Reactive Bonus */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
          <div className="flex items-center gap-2.5">
            <MusicNotes size={20} className={musicReactive ? "text-cyan-400" : "text-zinc-400"} />
            <div>
              <p className="text-sm font-medium text-zinc-100">{t.musicMode}</p>
              <p className="text-xs text-zinc-400">
                {language === "pt-BR"
                  ? "Sincroniza cabeça e tronco ao compasso"
                  : "Syncs head and torso to bass beat"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onTriggerDemoBeat}
              className="min-h-[44px] rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-medium text-zinc-200 transition active:scale-[0.97]"
            >
              {t.musicDemo}
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={musicReactive}
              onClick={onToggleMusicReactive}
              className={`min-h-[44px] rounded-xl px-3.5 text-xs font-semibold transition active:scale-[0.97] ${
                musicReactive
                  ? "bg-cyan-400 text-zinc-950"
                  : "border border-white/15 bg-zinc-900 text-zinc-300"
              }`}
            >
              {musicReactive ? "ON" : "OFF"}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
