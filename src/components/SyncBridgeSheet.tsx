"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  ArrowsClockwise,
  Check,
  Copy,
  Desktop,
  DeviceMobile,
  PaperPlaneTilt,
  Plug,
  QrCode,
  ShieldCheck,
  X,
} from "@phosphor-icons/react";
import type { LanguageCode, SyncConfig } from "@/types/companion";
import { generateRoomCode } from "@/lib/storage";
import type { SyncStatusState } from "@/lib/sync-client";
import { UI_COPY } from "@/lib/i18n";

interface SyncBridgeSheetProps {
  open: boolean;
  language: LanguageCode;
  sync: SyncConfig;
  status: SyncStatusState;
  onClose: () => void;
  onUpdateSync: (next: SyncConfig) => void;
  onSyncNow: () => void;
  onSendRemoteSpeak: (text: string) => void;
}

export function SyncBridgeSheet({
  open,
  language,
  sync,
  status,
  onClose,
  onUpdateSync,
  onSyncNow,
  onSendRemoteSpeak,
}: SyncBridgeSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [draftCode, setDraftCode] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [remoteText, setRemoteText] = useState("");
  const joinCode = draftCode ?? sync.roomCode;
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

  const pairUrl =
    typeof window !== "undefined" && sync.roomCode
      ? `${window.location.origin}/?pair=${encodeURIComponent(sync.roomCode)}`
      : "";

  useEffect(() => {
    if (!open || !pairUrl) return;
    let active = true;
    void QRCode.toDataURL(pairUrl, {
      width: 184,
      margin: 1,
      color: { dark: "#06070A", light: "#FFFFFF" },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [open, pairUrl]);

  const handleCreateRoom = () => {
    const code = generateRoomCode();
    setDraftCode(null);
    onUpdateSync({ ...sync, enabled: true, roomCode: code });
  };

  const handleJoinRoom = () => {
    const clean = joinCode.trim().toUpperCase();
    if (clean.length < 6) return;
    setDraftCode(null);
    onUpdateSync({ ...sync, enabled: true, roomCode: clean });
  };

  const handleCopyLink = async () => {
    if (!pairUrl) return;
    try {
      await navigator.clipboard.writeText(pairUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="sync-sheet-title"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = "";
        setDraftCode(null);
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
            <Desktop size={20} className="text-cyan-400" weight="duotone" />
            <h1 id="sync-sheet-title" className="text-base font-semibold">
              {t.syncTitle}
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

        {/* Dedicated PC Controller (No 3D Avatar) Shortcut */}
        <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-emerald-400/30 bg-emerald-400/[0.06] p-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-emerald-200">
              {language === "pt-BR"
                ? "Painel Controle PC (sem abrir o 3D)"
                : "PC Control Center (No 3D Avatar)"}
            </p>
            <p className="text-[11px] text-zinc-400">
              {language === "pt-BR"
                ? "Abra /pc no computador para controlar roupas, memória, histórico e ações."
                : "Open /pc on desktop to control clothes, memory, history & actions."}
            </p>
          </div>
          <Link
            href="/pc"
            data-testid="open-pc-controller-link"
            className="flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-400 px-3 text-xs font-semibold text-zinc-950"
          >
            <Desktop size={15} weight="bold" />
            <span>Abrir /pc</span>
          </Link>
        </div>

        {/* Status banner */}
        <div className="mb-4 flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] p-3">
          <div className="flex items-center gap-2.5">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                status.connected ? "bg-emerald-400 pulse-ring" : "bg-zinc-500"
              }`}
            />
            <div>
              <p className="text-sm font-medium text-zinc-100">
                {status.connected
                  ? language === "pt-BR"
                    ? `Sincronizado (${sync.roomCode})`
                    : `Synced (${sync.roomCode})`
                  : language === "pt-BR"
                    ? "Desconectado"
                    : "Not paired yet"}
              </p>
              <p className="flex items-center gap-1 text-[11px] text-zinc-400">
                <ShieldCheck size={12} className="text-emerald-400" />
                {language === "pt-BR"
                  ? "Criptografia ponta-a-ponta AES-256 (chaves API nunca saem do aparelho)"
                  : "End-to-end AES-256 encrypted (API keys stay local)"}
              </p>
            </div>
          </div>
          {sync.enabled && (
            <button
              type="button"
              data-testid="sync-now-btn"
              onClick={onSyncNow}
              aria-label="Sync now"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-white/10 bg-white/5 text-cyan-300"
            >
              <ArrowsClockwise size={17} />
            </button>
          )}
        </div>

        {/* Create or Join Room */}
        <div className="mb-4 space-y-2.5 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-mono uppercase tracking-wider text-zinc-400">
              {language === "pt-BR" ? "Código da Sala PC ↔ Celular" : "PC ↔ Mobile Room Code"}
            </span>
            <button
              type="button"
              data-testid="create-sync-room-btn"
              onClick={handleCreateRoom}
              className="flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-cyan-400 px-3 text-xs font-semibold text-zinc-950 transition active:scale-[0.97]"
            >
              <QrCode size={15} weight="bold" />
              <span>{language === "pt-BR" ? "Gerar Sala" : "New Room"}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              data-testid="sync-room-input"
              value={joinCode}
              onChange={(e) => setDraftCode(e.target.value.toUpperCase())}
              placeholder="KORA-XXXX-XXXX"
              className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-white/15 bg-zinc-900 px-3 font-mono text-sm uppercase tracking-wider text-zinc-100 outline-none focus:border-cyan-400"
            />
            <button
              type="button"
              data-testid="join-sync-room-btn"
              onClick={handleJoinRoom}
              className="flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-cyan-400/50 bg-cyan-400/15 px-3 text-xs font-medium text-cyan-200"
            >
              <Plug size={15} />
              <span>{language === "pt-BR" ? "Conectar" : "Connect"}</span>
            </button>
          </div>

          {sync.enabled && sync.roomCode && qrDataUrl && (
            <div className="mt-3 flex flex-col items-center gap-2.5 rounded-2xl border border-white/10 bg-black/50 p-3.5 sm:flex-row">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrDataUrl}
                alt={`QR Code ${sync.roomCode}`}
                width={140}
                height={140}
                className="rounded-xl bg-white p-1.5"
              />
              <div className="flex-1 space-y-2 text-center sm:text-left">
                <p className="text-xs font-medium text-zinc-200">
                  {language === "pt-BR"
                    ? "Aponte a câmera do celular para este QR Code no PC (ou copie o link) para sincronizar conversas, tarefas e avatar em tempo real."
                    : "Scan this QR code from your phone camera (or copy the link) to sync conversations, tasks, and avatar live."}
                </p>
                <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs text-cyan-200"
                  >
                    {copied ? <Check size={14} /> : <Copy size={14} />}
                    <span>
                      {copied
                        ? language === "pt-BR"
                          ? "Link copiado!"
                          : "Copied!"
                        : language === "pt-BR"
                          ? "Copiar link pareado"
                          : "Copy pairing link"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateSync({ ...sync, enabled: false })}
                    className="min-h-[38px] rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 text-xs text-rose-300"
                  >
                    {language === "pt-BR" ? "Desconectar" : "Disconnect"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Connected Devices */}
        {status.devices.length > 0 && (
          <div className="mb-4 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
            <span className="mb-2 block text-xs font-mono uppercase tracking-wider text-zinc-400">
              {language === "pt-BR" ? "Dispositivos na Sala" : "Paired Devices"}
            </span>
            <div className="flex flex-wrap gap-2">
              {status.devices.map((dev) => (
                <div
                  key={dev.deviceId}
                  className="flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs text-emerald-200"
                >
                  {dev.deviceType === "pc" ? <Desktop size={14} /> : <DeviceMobile size={14} />}
                  <span>{dev.label}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Remote PC <-> Mobile Speak / Command */}
        {sync.enabled && (
          <div className="mb-4 space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
            <span className="block text-xs font-mono uppercase tracking-wider text-zinc-400">
              {language === "pt-BR"
                ? "Enviar comando/fala para o outro dispositivo"
                : "Send prompt/speech to paired device"}
            </span>
            <div className="flex gap-2">
              <input
                type="text"
                value={remoteText}
                onChange={(e) => setRemoteText(e.target.value)}
                placeholder={
                  language === "pt-BR"
                    ? "Ex.: Me lembre da reunião em 10 min"
                    : "e.g., Remind me of the call in 10 min"
                }
                className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-zinc-900 px-3 text-sm text-zinc-100 outline-none focus:border-cyan-400"
              />
              <button
                type="button"
                onClick={() => {
                  if (!remoteText.trim()) return;
                  onSendRemoteSpeak(remoteText.trim());
                  setRemoteText("");
                }}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-cyan-400 text-zinc-950"
              >
                <PaperPlaneTilt size={18} weight="fill" />
              </button>
            </div>
          </div>
        )}

        {/* Options: Device Label, Sync Appearance, Custom LAN / Open Bot Webhook */}
        <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
          <label className="flex min-h-[40px] cursor-pointer items-center justify-between text-xs text-zinc-200">
            <span>
              {language === "pt-BR"
                ? "Sincronizar avatar e câmera (Full Body/Medium)"
                : "Sync avatar & camera framing"}
            </span>
            <input
              type="checkbox"
              checked={sync.syncAppearance}
              onChange={(e) =>
                onUpdateSync({ ...sync, syncAppearance: e.target.checked })
              }
              className="h-5 w-5 accent-cyan-400"
            />
          </label>

          <div>
            <label className="mb-1 block text-xs text-zinc-400">
              {language === "pt-BR" ? "Nome deste dispositivo" : "This device label"}
            </label>
            <input
              type="text"
              value={sync.deviceLabel}
              onChange={(e) => onUpdateSync({ ...sync, deviceLabel: e.target.value })}
              className="min-h-[40px] w-full rounded-xl border border-white/15 bg-zinc-900 px-3 text-sm text-zinc-100 outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-zinc-400">
              {language === "pt-BR"
                ? "URL Sync Customizada / PC LAN (opcional)"
                : "Custom / PC LAN Sync URL (optional)"}
            </label>
            <input
              type="url"
              value={sync.customSyncUrl}
              onChange={(e) => onUpdateSync({ ...sync, customSyncUrl: e.target.value })}
              placeholder="http://192.168.1.10:3000/api/sync"
              className="min-h-[40px] w-full rounded-xl border border-white/15 bg-zinc-900 px-3 text-sm text-zinc-100 outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-zinc-400">
              {language === "pt-BR"
                ? "Webhook Open Bot / PC Bridge (opcional)"
                : "Open Bot / PC Webhook URL (optional)"}
            </label>
            <input
              type="url"
              value={sync.openBotWebhookUrl}
              onChange={(e) =>
                onUpdateSync({ ...sync, openBotWebhookUrl: e.target.value })
              }
              placeholder="http://127.0.0.1:8787/hook"
              className="min-h-[40px] w-full rounded-xl border border-white/15 bg-zinc-900 px-3 text-sm text-zinc-100 outline-none focus:border-cyan-400"
            />
          </div>
        </div>
      </div>
    </dialog>
  );
}
