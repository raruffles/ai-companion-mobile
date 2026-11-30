"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowsClockwise,
  ArrowSquareOut,
  CalendarPlus,
  Check,
  Clock,
  Copy,
  Desktop,
  Key,
  PictureInPicture,
  Plug,
  Play,
  Sparkle,
  SpeakerHigh,
  SpeakerLow,
  SpeakerSlash,
  TerminalWindow,
  UploadSimple,
} from "@phosphor-icons/react";
import type {
  AgendaEvent,
  CompanionSettings,
  IntegrationsConfig,
  LLMProviderId,
} from "@/types/companion";
import { parseIcsEvents } from "@/lib/ics-parser";
import { mergeAgendaEvents } from "@/lib/storage";

interface PcIntegrationsPanelProps {
  settings: CompanionSettings;
  onUpdateSettings: (next: CompanionSettings) => void;
  onAgendaImported: () => Promise<void>;
  onLaunchDesktopOverlay?: () => void;
  onToggleMiniPet?: () => void;
  onShowToast: (msg: string) => void;
}

export function PcIntegrationsPanel({
  settings,
  onUpdateSettings,
  onAgendaImported,
  onLaunchDesktopOverlay,
  onToggleMiniPet,
  onShowToast,
}: PcIntegrationsPanelProps) {
  const icsFileRef = useRef<HTMLInputElement | null>(null);
  const [syncingIcal, setSyncingIcal] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [aiStatus, setAiStatus] = useState<string>("");
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [bridgeStatus, setBridgeStatus] = useState<string>("");

  const safeRoomCode = /^[A-Z0-9-]{6,32}$/.test(settings.sync.roomCode.trim().toUpperCase())
    ? settings.sync.roomCode.trim().toUpperCase()
    : "";

  const overlayCmd = `python3 scripts/desktop_overlay.py${
    safeRoomCode ? ` --pair ${safeRoomCode}` : ""
  }`;

  const activeProviderHasKey =
    settings.llmProvider === "ollama" ||
    (settings.llmProvider === "gemini" && Boolean(settings.apiKeys.gemini.trim())) ||
    (settings.llmProvider === "groq" && Boolean(settings.apiKeys.groq.trim())) ||
    (settings.llmProvider === "openrouter" && Boolean(settings.apiKeys.openrouter.trim()));

  const handleCopyOverlayCmd = async () => {
    try {
      await navigator.clipboard.writeText(overlayCmd);
      setCopiedCmd(true);
      onShowToast("Comando copiado! Cole no terminal do PC para abrir com fundo transparente.");
      window.setTimeout(() => setCopiedCmd(false), 2000);
    } catch {
      onShowToast("Copie o comando exibido na caixa.");
    }
  };

  const handleTestAiBrain = async () => {
    setTestingAi(true);
    setAiStatus("");
    const activeKey =
      settings.llmProvider === "gemini"
        ? settings.apiKeys.gemini.trim()
        : settings.llmProvider === "groq"
          ? settings.apiKeys.groq.trim()
          : settings.llmProvider === "openrouter"
            ? settings.apiKeys.openrouter.trim()
            : "";
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: settings.llmProvider,
          model: settings.llmModel,
          apiKey: activeKey,
          ollamaBaseUrl: settings.ollamaBaseUrl,
          language: settings.language,
          personaId: settings.personaId,
          messages: [{ role: "user", content: "Diga apenas: Olá! Cérebro conectado." }],
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({ error: `HTTP ${res.status}` }))) as {
          error?: string;
        };
        setAiStatus(`❌ ${err.error ?? `HTTP ${res.status}`}`);
        onShowToast(err.error ?? `Falha HTTP ${res.status}`);
        return;
      }
      const raw = await res.text();
      let errMsg = "";
      let usedProv: string = settings.llmProvider;
      let usedModel = "";
      for (const line of raw.split("\n")) {
        if (!line.startsWith("data: ")) continue;
        try {
          const ev = JSON.parse(line.slice(6).trim()) as {
            type?: string;
            message?: string;
            provider?: string;
            model?: string;
          };
          if (ev.type === "error" && ev.message) errMsg = ev.message;
          if (ev.type === "done") {
            if (ev.provider) usedProv = ev.provider;
            if (ev.model) usedModel = ev.model;
          }
        } catch {
          // ignore non-JSON SSE line
        }
      }
      if (errMsg) {
        setAiStatus(`❌ ${errMsg}`);
        onShowToast(errMsg);
        return;
      }
      setAiStatus(`✅ Online: ${usedProv.toUpperCase()} ${usedModel ? `(${usedModel})` : ""}`);
      onShowToast(`✅ Cérebro IA respondendo via ${usedProv.toUpperCase()}!`);
    } catch {
      setAiStatus("❌ Erro de rede ao testar cérebro.");
      onShowToast("Erro de rede ao testar cérebro.");
    } finally {
      setTestingAi(false);
    }
  };

  const updateIntegrations = (patch: Partial<IntegrationsConfig>) => {
    onUpdateSettings({
      ...settings,
      integrations: {
        ...settings.integrations,
        ...patch,
      },
    });
  };

  const importParsedEvents = async (
    parsed: Array<{ uid: string; title: string; date: string; time: string; notes?: string }>,
  ) => {
    const now = Date.now();
    const mapped: AgendaEvent[] = parsed.map((ev) => ({
      id: `ics-${ev.uid.replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 48) || crypto.randomUUID()}`,
      title: ev.title,
      date: ev.date,
      time: ev.time,
      notes: ev.notes,
      reminded: false,
      createdAt: now,
      updatedAt: now,
    }));
    await mergeAgendaEvents(mapped);
    await onAgendaImported();
    onShowToast(`📅 ${mapped.length} compromisso(s) importado(s) e sincronizado(s)!`);
  };

  const handleImportIcsFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseIcsEvents(text, 120);
      if (parsed.length === 0) {
        onShowToast("Nenhum evento VEVENT encontrado no arquivo .ics.");
        return;
      }
      await importParsedEvents(parsed);
    } catch {
      onShowToast("Erro ao ler arquivo .ics.");
    }
  };

  const handleSyncIcalUrl = async () => {
    const url = settings.integrations.icalUrl.trim();
    if (!url) {
      onShowToast("Cole a URL HTTPS iCal (.ics) do Google/Outlook/Apple Calendar.");
      return;
    }
    setSyncingIcal(true);
    try {
      const res = await fetch("/api/calendar/ical", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        events?: Array<{ uid: string; title: string; date: string; time: string; notes?: string }>;
      };
      if (!res.ok || !data.ok || !data.events) {
        onShowToast(data.error || "Falha ao sincronizar URL iCal.");
        return;
      }
      await importParsedEvents(data.events);
    } catch {
      onShowToast("Erro de rede ao sincronizar calendário.");
    } finally {
      setSyncingIcal(false);
    }
  };

  const handleTestCrmWebhook = async () => {
    const url = settings.integrations.crmWebhookUrl.trim();
    if (!url) {
      onShowToast("Informe a URL HTTPS do Webhook/CRM.");
      return;
    }
    setTestingWebhook(true);
    try {
      const res = await fetch("/api/integrations/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url,
          provider: settings.integrations.crmProvider,
          token: settings.integrations.crmApiToken,
          event: "aine.connection_test",
          payload: {
            assistant: settings.companionName,
            message: "Teste de conexão da assistente AINE",
          },
        }),
      });
      const data = (await res.json()) as { ok?: boolean; status?: number; error?: string };
      if (res.ok && data.ok) {
        onShowToast(`✅ Webhook/CRM respondeu HTTP ${data.status ?? 200}!`);
      } else {
        onShowToast(data.error || `Falha HTTP ${data.status ?? res.status}`);
      }
    } catch {
      onShowToast("Erro ao testar Webhook/CRM.");
    } finally {
      setTestingWebhook(false);
    }
  };

  const callLocalPcBridge = async (action: string, payload?: Record<string, unknown>) => {
    const base = settings.integrations.pcBridgeUrl.trim().replace(/\/+$/, "");
    if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/i.test(base)) {
      onShowToast("A Ponte PC aceita apenas http://127.0.0.1:PORTA local.");
      return;
    }
    try {
      const res = await fetch(`${base}/action`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Bridge-Token": settings.integrations.pcBridgeToken.trim(),
        },
        body: JSON.stringify({ action, payload: payload ?? {} }),
      });
      const data = (await res.json()) as { ok?: boolean; detail?: string };
      if (res.ok && data.ok) {
        setBridgeStatus(`✅ ${data.detail ?? "OK"}`);
        onShowToast(`💻 PC: ${data.detail ?? action}`);
      } else {
        setBridgeStatus(`❌ ${data.detail ?? `HTTP ${res.status}`}`);
        onShowToast(data.detail || "Verifique o token da ponte PC.");
      }
    } catch {
      setBridgeStatus("Offline — rode: python3 scripts/pc_bridge.py");
      onShowToast("Ponte PC offline. Rode python3 scripts/pc_bridge.py no computador.");
    }
  };

  return (
    <div data-testid="pc-integrations-panel" className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* 0. PC DESKTOP SCREEN OVERLAY / PET MODE */}
      <div
        data-testid="pc-desktop-overlay-card"
        className="space-y-3 rounded-3xl border border-cyan-400/30 bg-gradient-to-br from-cyan-500/[0.08] via-black/40 to-pink-500/[0.06] p-5 lg:col-span-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PictureInPicture size={20} className="text-cyan-400" weight="duotone" />
            <div>
              <h2 className="text-sm font-semibold text-white">
                Modo Pet / Sobreposição de Tela no Computador
              </h2>
              <p className="text-xs text-zinc-400">
                Deixe a {settings.companionName} pequena andando na tela do PC, arrastável sobre
                jogos, navegador ou trabalho.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onLaunchDesktopOverlay && (
              <button
                type="button"
                data-testid="integrations-launch-pip-btn"
                onClick={onLaunchDesktopOverlay}
                className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-cyan-400 px-3.5 text-xs font-semibold text-zinc-950 transition hover:bg-cyan-300"
              >
                <PictureInPicture size={15} weight="bold" />
                <span>Abrir Sempre no Topo (PiP)</span>
              </button>
            )}
            {onToggleMiniPet && (
              <button
                type="button"
                data-testid="integrations-toggle-minipet-btn"
                onClick={onToggleMiniPet}
                className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-pink-400/40 bg-pink-500/15 px-3 text-xs font-semibold text-pink-100"
              >
                <span>Mini Pet Arrastável</span>
              </button>
            )}
            <Link
              href="/overlay"
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-black/50 px-3 text-xs font-medium text-zinc-200 hover:border-cyan-400/40"
            >
              <ArrowSquareOut size={14} />
              <span>Abrir /overlay</span>
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-black/45 p-3">
            <p className="mb-1 text-[11px] font-semibold text-cyan-200">
              Opção 1 — Zero Instalação (Chrome / Edge)
            </p>
            <p className="text-[11px] leading-relaxed text-zinc-400">
              Clique em <strong>Abrir Sempre no Topo (PiP)</strong> acima para soltar a{" "}
              {settings.companionName} em uma janela compacta flutuante sobre todos os programas do
              PC, com movimento livre e arraste nativo.
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-black/45 p-3">
            <p className="mb-1 text-[11px] font-semibold text-pink-200">
              Opção 2 — Sobreposição 100% Transparente Sobre Tudo (Linux / Windows)
            </p>
            <div className="mb-1.5 flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/70 px-2.5 py-1.5 font-mono text-[11px] text-cyan-300">
              <TerminalWindow size={14} className="shrink-0" />
              <span className="min-w-0 flex-1 truncate">{overlayCmd}</span>
              <button
                type="button"
                data-testid="copy-overlay-cmd-btn"
                onClick={() => void handleCopyOverlayCmd()}
                aria-label="Copiar comando overlay"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/10 bg-white/5 text-zinc-200 hover:bg-cyan-400/20 hover:text-cyan-200"
              >
                {copiedCmd ? <Check size={12} weight="bold" /> : <Copy size={12} />}
              </button>
            </div>
            <p className="text-[10px] leading-relaxed text-zinc-400">
              No Linux abre <strong>nativo 100% transparente sem bordas e sempre no topo</strong>{" "}
              (GTK3/WebKit2 — zero instalação, também via <code className="text-cyan-300">npm run overlay</code>).
              No Windows use <code className="text-zinc-300">pip install pywebview</code>.
            </p>
          </div>
        </div>
      </div>

      {/* 1. CALENDAR CONNECTION (Google / Outlook / Apple .ICS + URL) */}
      <div className="space-y-3.5 rounded-3xl border border-cyan-400/25 bg-cyan-500/[0.04] p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarPlus size={20} className="text-cyan-400" />
            <h2 className="text-sm font-semibold text-white">Conectar Agenda do Computador</h2>
          </div>
          <button
            type="button"
            data-testid="pc-import-ics-btn"
            onClick={() => icsFileRef.current?.click()}
            className="flex min-h-[34px] items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-400/15 px-3 text-xs font-semibold text-cyan-100"
          >
            <UploadSimple size={14} weight="bold" />
            <span>Importar .ICS</span>
          </button>
          <input
            ref={icsFileRef}
            type="file"
            accept=".ics,text/calendar"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleImportIcsFile(file);
              e.currentTarget.value = "";
            }}
          />
        </div>

        <p className="text-xs leading-relaxed text-zinc-400">
          Importe um arquivo <code className="text-cyan-300">.ics</code> do Google Calendar, Outlook
          ou Apple Agenda — ou cole o endereço secreto iCal (HTTPS) abaixo para sincronizar todos os
          seus compromissos com a {settings.companionName}.
        </p>

        <div className="flex gap-2">
          <input
            type="url"
            data-testid="pc-ical-url-input"
            value={settings.integrations.icalUrl}
            onChange={(e) => updateIntegrations({ icalUrl: e.target.value })}
            placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
            className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-white/15 bg-black/50 px-3 text-xs text-white outline-none focus:border-cyan-400"
          />
          <button
            type="button"
            data-testid="pc-sync-ical-btn"
            disabled={syncingIcal}
            onClick={() => void handleSyncIcalUrl()}
            className="flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-cyan-400 px-3.5 text-xs font-semibold text-zinc-950 disabled:opacity-50"
          >
            <ArrowsClockwise size={15} weight="bold" />
            <span>{syncingIcal ? "Lendo..." : "Sincronizar"}</span>
          </button>
        </div>
      </div>

      {/* 2. AI BRAIN & VOICE API KEYS (100% Free Providers — Auto-Activates on Paste!) */}
      <div
        data-testid="pc-ai-brain-card"
        className="space-y-3 rounded-3xl border border-emerald-400/25 bg-emerald-500/[0.04] p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Key size={20} className="text-emerald-400" />
            <h2 className="text-sm font-semibold text-white">Cérebro Inteligente IA (Grátis)</h2>
          </div>
          <span
            data-testid="pc-ai-status-badge"
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
              activeProviderHasKey
                ? "border-emerald-400/40 bg-emerald-500/20 text-emerald-200"
                : "border-amber-400/40 bg-amber-500/15 text-amber-200"
            }`}
          >
            <Sparkle size={11} weight="fill" />
            {activeProviderHasKey
              ? `IA Ativa: ${settings.llmProvider.toUpperCase()}`
              : "Modo Local (Cole 1 chave grátis)"}
          </span>
        </div>

        <p className="text-xs leading-relaxed text-zinc-300">
          Para conversar como assistente completa com raciocínio livre + memória + agenda, cole{" "}
          <strong>apenas 1 chave gratuita</strong> abaixo (ativa na hora e fica 100% local neste
          aparelho):{" "}
          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-cyan-300 underline underline-offset-2 hover:text-cyan-200"
          >
            Gemini Grátis
          </a>{" "}
          ou{" "}
          <a
            href="https://console.groq.com/keys"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-emerald-300 underline underline-offset-2 hover:text-emerald-200"
          >
            Groq Grátis
          </a>
          .
        </p>

        <div className="grid grid-cols-5 gap-1.5">
          {(
            [
              { id: "demo", label: "Local" },
              { id: "gemini", label: "Gemini" },
              { id: "groq", label: "Groq" },
              { id: "openrouter", label: "OpenR." },
              { id: "ollama", label: "Ollama" },
            ] as Array<{ id: LLMProviderId; label: string }>
          ).map((prov) => (
            <button
              key={prov.id}
              type="button"
              onClick={() => onUpdateSettings({ ...settings, llmProvider: prov.id })}
              className={`min-h-[36px] rounded-xl border text-xs font-medium ${
                settings.llmProvider === prov.id
                  ? "border-emerald-400 bg-emerald-500/20 text-emerald-100"
                  : "border-white/10 bg-black/40 text-zinc-300"
              }`}
            >
              {prov.label}
            </button>
          ))}
        </div>

        <div className="space-y-2">
          <input
            type="password"
            data-testid="pc-gemini-key-input"
            value={settings.apiKeys.gemini}
            onChange={(e) => {
              const val = e.target.value;
              onUpdateSettings({
                ...settings,
                llmProvider: val.trim() ? "gemini" : settings.llmProvider,
                apiKeys: { ...settings.apiKeys, gemini: val },
              });
            }}
            placeholder="Cole Gemini API Key grátis (AIza...) — ativa Gemini 2.5 Flash automático"
            className="min-h-[40px] w-full rounded-xl border border-white/15 bg-black/50 px-3 text-xs text-white outline-none focus:border-emerald-400"
          />
          <input
            type="password"
            data-testid="pc-groq-key-input"
            value={settings.apiKeys.groq}
            onChange={(e) => {
              const val = e.target.value;
              onUpdateSettings({
                ...settings,
                llmProvider: val.trim() ? "groq" : settings.llmProvider,
                apiKeys: { ...settings.apiKeys, groq: val },
              });
            }}
            placeholder="Cole Groq API Key grátis (gsk_...) — ativa Llama 3.3 70B automático"
            className="min-h-[40px] w-full rounded-xl border border-white/15 bg-black/50 px-3 text-xs text-white outline-none focus:border-emerald-400"
          />
          <input
            type="password"
            value={settings.apiKeys.openrouter}
            onChange={(e) => {
              const val = e.target.value;
              onUpdateSettings({
                ...settings,
                llmProvider: val.trim() ? "openrouter" : settings.llmProvider,
                apiKeys: { ...settings.apiKeys, openrouter: val },
              });
            }}
            placeholder="OpenRouter API Key (sk-or-... modelos grátis/personalizados)"
            className="min-h-[40px] w-full rounded-xl border border-white/15 bg-black/50 px-3 text-xs text-white outline-none focus:border-emerald-400"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            data-testid="pc-test-ai-btn"
            disabled={testingAi}
            onClick={() => void handleTestAiBrain()}
            className="min-h-[36px] rounded-xl bg-emerald-400 px-3.5 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-300 disabled:opacity-50"
          >
            {testingAi ? "Testando..." : "Testar Cérebro IA"}
          </button>
          {aiStatus && <span className="font-mono text-[11px] text-zinc-200">{aiStatus}</span>}
        </div>
        <p className="text-[10px] text-zinc-500">
          Privacidade: chaves API ficam 100% locais no aparelho (nunca enviadas ao servidor de
          sync). Sem chave, o Modo Local ainda grava memórias, agenda, tarefas e controla tudo.
        </p>
      </div>

      {/* 3. OPTIONAL PC CONTROL BRIDGE (127.0.0.1:8765) */}
      <div className="space-y-3 rounded-3xl border border-white/10 bg-white/[0.025] p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Desktop size={20} className="text-pink-400" />
            <h2 className="text-sm font-semibold text-white">Controle Real do Computador (Ponte Local)</h2>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-200">
            <input
              type="checkbox"
              checked={settings.integrations.pcBridgeEnabled}
              onChange={(e) => updateIntegrations({ pcBridgeEnabled: e.target.checked })}
              className="h-4 w-4 accent-pink-400"
            />
            <span>{settings.integrations.pcBridgeEnabled ? "Ativa" : "Desligada"}</span>
          </label>
        </div>

        <p className="text-xs text-zinc-400">
          Permite que a {settings.companionName} controle volume, mídia e notificações reais do seu
          PC de forma segura (somente localhost + token). Rode no terminal:
        </p>

        <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/60 px-3 py-2 font-mono text-[11px] text-cyan-300">
          <TerminalWindow size={15} className="shrink-0" />
          <span className="truncate">python3 scripts/pc_bridge.py</span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input
            type="url"
            value={settings.integrations.pcBridgeUrl}
            onChange={(e) => updateIntegrations({ pcBridgeUrl: e.target.value })}
            placeholder="http://127.0.0.1:8765"
            className="min-h-[40px] rounded-xl border border-white/15 bg-black/50 px-3 text-xs text-white"
          />
          <input
            type="password"
            value={settings.integrations.pcBridgeToken}
            onChange={(e) => updateIntegrations({ pcBridgeToken: e.target.value })}
            placeholder="Cole o X-Bridge-Token exibido no terminal"
            className="min-h-[40px] rounded-xl border border-white/15 bg-black/50 px-3 text-xs text-white"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => void callLocalPcBridge("ping")}
            className="min-h-[36px] rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 text-xs font-medium text-cyan-100"
          >
            Testar Conexão
          </button>
          <button
            type="button"
            onClick={() => void callLocalPcBridge("volume_up")}
            className="flex min-h-[36px] items-center gap-1 rounded-xl border border-white/10 bg-black/40 px-2.5 text-xs text-zinc-200"
          >
            <SpeakerHigh size={14} /> Vol +
          </button>
          <button
            type="button"
            onClick={() => void callLocalPcBridge("volume_down")}
            className="flex min-h-[36px] items-center gap-1 rounded-xl border border-white/10 bg-black/40 px-2.5 text-xs text-zinc-200"
          >
            <SpeakerLow size={14} /> Vol -
          </button>
          <button
            type="button"
            onClick={() => void callLocalPcBridge("mute")}
            className="flex min-h-[36px] items-center gap-1 rounded-xl border border-white/10 bg-black/40 px-2.5 text-xs text-zinc-200"
          >
            <SpeakerSlash size={14} /> Mute
          </button>
          <button
            type="button"
            onClick={() => void callLocalPcBridge("media_play_pause")}
            className="flex min-h-[36px] items-center gap-1 rounded-xl border border-white/10 bg-black/40 px-2.5 text-xs text-zinc-200"
          >
            <Play size={14} /> Mídia
          </button>
        </div>
        {bridgeStatus && <p className="font-mono text-[11px] text-zinc-300">{bridgeStatus}</p>}
      </div>

      {/* 4. OPTIONAL CRM / WEBHOOK (OFF BY DEFAULT — ONLY IF USER WANTS IT!) */}
      <div className="space-y-3 rounded-3xl border border-white/10 bg-white/[0.025] p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Plug size={20} className="text-violet-400" />
            <h2 className="text-sm font-semibold text-white">CRM / Automação Webhook (Opcional)</h2>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-200">
            <input
              type="checkbox"
              data-testid="pc-crm-toggle"
              checked={settings.integrations.crmEnabled}
              onChange={(e) => updateIntegrations({ crmEnabled: e.target.checked })}
              className="h-4 w-4 accent-violet-400"
            />
            <span>{settings.integrations.crmEnabled ? "Conectado" : "Desligado"}</span>
          </label>
        </div>

        <p className="text-xs text-zinc-400">
          Opcional: deixe desligado se não usa CRM. Se ativar, conecte n8n, Make, HubSpot, Pipedrive
          ou Kommo via Webhook HTTPS seguro.
        </p>

        {settings.integrations.crmEnabled && (
          <div className="space-y-2 pt-1">
            <select
              value={settings.integrations.crmProvider}
              onChange={(e) =>
                updateIntegrations({
                  crmProvider: e.target.value as IntegrationsConfig["crmProvider"],
                })
              }
              className="min-h-[40px] w-full rounded-xl border border-white/15 bg-zinc-900 px-3 text-xs text-white"
            >
              <option value="webhook">Webhook Genérico (Make / Zapier / Próprio)</option>
              <option value="n8n">n8n Workflow Webhook</option>
              <option value="hubspot">HubSpot CRM</option>
              <option value="pipedrive">Pipedrive CRM</option>
              <option value="kommo">Kommo / amoCRM</option>
            </select>
            <input
              type="url"
              value={settings.integrations.crmWebhookUrl}
              onChange={(e) => updateIntegrations({ crmWebhookUrl: e.target.value })}
              placeholder="https://seu-webhook-ou-crm.com/endpoint"
              className="min-h-[40px] w-full rounded-xl border border-white/15 bg-black/50 px-3 text-xs text-white"
            />
            <div className="flex gap-2">
              <input
                type="password"
                value={settings.integrations.crmApiToken}
                onChange={(e) => updateIntegrations({ crmApiToken: e.target.value })}
                placeholder="Bearer Token / API Key (opcional)"
                className="min-h-[40px] flex-1 rounded-xl border border-white/15 bg-black/50 px-3 text-xs text-white"
              />
              <button
                type="button"
                disabled={testingWebhook}
                onClick={() => void handleTestCrmWebhook()}
                className="rounded-xl bg-violet-500 px-3.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {testingWebhook ? "Testando..." : "Testar"}
              </button>
            </div>
          </div>
        )}

        {/* Ambient Clock & Sleep/Nap Timers */}
        <div className="space-y-2.5 border-t border-white/10 pt-3">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 text-zinc-200">
              <Clock size={15} className="text-cyan-400" />
              Mostrar relógio/data sutil na tela do celular
            </span>
            <input
              type="checkbox"
              checked={settings.showAmbientClock}
              onChange={(e) =>
                onUpdateSettings({ ...settings, showAmbientClock: e.target.checked })
              }
              className="h-4 w-4 accent-cyan-400"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs text-zinc-400">
            <label>
              <span className="mb-1 block">Cochilo rápido (seg)</span>
              <input
                type="number"
                min={0}
                max={300}
                value={settings.idleLife.napAfterSec}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    idleLife: {
                      ...settings.idleLife,
                      napAfterSec: Math.max(0, Math.min(300, Number(e.target.value) || 0)),
                    },
                  })
                }
                className="min-h-[36px] w-full rounded-xl border border-white/15 bg-black/50 px-2.5 text-xs text-white"
              />
            </label>
            <label>
              <span className="mb-1 block">Cama / Sono (seg • 90s = 1,5m)</span>
              <input
                type="number"
                min={0}
                max={600}
                value={settings.idleLife.sleepAfterSec}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    idleLife: {
                      ...settings.idleLife,
                      sleepAfterSec: Math.max(0, Math.min(600, Number(e.target.value) || 0)),
                    },
                  })
                }
                className="min-h-[36px] w-full rounded-xl border border-white/15 bg-black/50 px-2.5 text-xs text-white"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
