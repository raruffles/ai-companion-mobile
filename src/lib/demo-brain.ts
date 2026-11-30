import type { LanguageCode, PersonaId, ToolInvocationRecord } from "@/types/companion";

interface DemoDecision {
  text?: string;
  toolCall?: {
    id: string;
    name: string;
    arguments: Record<string, unknown>;
  };
}

function getIsoDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function extractCity(text: string): string {
  const match = text.match(/(?:em|de|para|in|for|at)\s+([A-ZÀ-Úa-zà-ú\s-]{2,30})/i);
  if (match) {
    return match[1].replace(/\b(hoje|agora|today|now|por favor|please)\b/gi, "").trim();
  }
  return "São Paulo";
}

function extractNoteContent(text: string): string {
  const stripped = text
    .replace(
      /^(anota|anote|lembra|lembrar|salva|salve|nota|lembrete|note|remember|save|remind me to)\s*(que|de|para|to|that|:)?\s*/i,
      "",
    )
    .trim();
  return stripped || text.trim();
}

function extractTaskContent(text: string): {
  title: string;
  dueTime?: string;
  priority: "low" | "medium" | "high";
} {
  const timeMatch = text.match(/\b(\d{1,2})[:h](\d{2})?\b/i);
  const dueTime = timeMatch
    ? `${timeMatch[1].padStart(2, "0")}:${timeMatch[2] ?? "00"}`
    : undefined;
  const priority = /(urgente|importante|alta prioridade|urgent|high priority)/i.test(text)
    ? "high"
    : "medium";
  const title = text
    .replace(
      /^(cria|criar|adiciona|adicionar|nova|novo|add|create|new)\s*(uma\s*)?(tarefa|task|rotina)\s*(de|para|:)?\s*/i,
      "",
    )
    .trim();
  return { title: title || text.trim(), dueTime, priority };
}

function extractAgendaEvent(text: string): { title: string; date: string; time: string } {
  const isTomorrow = /(amanhã|amanha|tomorrow)/i.test(text);
  const date = getIsoDateOffset(isTomorrow ? 1 : 0);
  const timeMatch = text.match(/\b(\d{1,2})(?:[:h](\d{2})|h)\b/i);
  const time = timeMatch
    ? `${timeMatch[1].padStart(2, "0")}:${timeMatch[2] ?? "00"}`
    : "10:00";
  const title = text
    .replace(
      /^(agendar|agenda|marcar|marca|colocar|coloca|schedule|add)\s+(?:na\s+agenda|um\s+compromisso|compromisso|evento|event|to\s+calendar)?\s*/i,
      "",
    )
    .replace(/(?:^|\s)(?:hoje|amanhã|amanha|today|tomorrow)(?=\s|$|[.,!?])/gi, " ")
    .replace(/(?:^|\s)(?:às|as|at)\s*\d{1,2}(?:[:h]\d{2}|h)(?=\s|$|[.,!?])/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return { title: title || text.trim(), date, time };
}

function extractTimerSeconds(text: string): { seconds: number; label: string } {
  const minMatch = text.match(/(\d+)\s*(?:min|minuto|minutos|minute|minutes)/i);
  const secMatch = text.match(/(\d+)\s*(?:s|seg|segundo|segundos|sec|second|seconds)/i);
  const hourMatch = text.match(/(\d+)\s*(?:h|hora|horas|hour|hours)/i);

  let seconds = 0;
  if (hourMatch) seconds += Number(hourMatch[1]) * 3600;
  if (minMatch) seconds += Number(minMatch[1]) * 60;
  if (secMatch) seconds += Number(secMatch[1]);
  if (seconds <= 0) seconds = 60;

  return { seconds, label: text.slice(0, 36) };
}

function formatToolSummary(
  toolName: string,
  rawResult: string,
  persona: PersonaId,
  lang: LanguageCode,
): string {
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(rawResult) as Record<string, unknown>;
  } catch {
    return `[emotion:neutral] ${rawResult}`;
  }

  if (toolName === "control_companion") {
    const applied = (data.applied as Record<string, unknown>) ?? {};
    if (typeof applied.volumeSet === "number") {
      const pct = Math.round(applied.volumeSet * 100);
      return lang === "pt-BR"
        ? `[emotion:happy] Volume ajustado para ${pct}%.`
        : `[emotion:happy] Volume set to ${pct}%.`;
    }
    if (typeof applied.volumeDelta === "number") {
      return lang === "pt-BR"
        ? applied.volumeDelta > 0
          ? "[emotion:happy] Aumentei o volume."
          : "[emotion:relaxed] Abaixei o volume."
        : applied.volumeDelta > 0
          ? "[emotion:happy] Turned the volume up."
          : "[emotion:relaxed] Turned the volume down.";
    }
    if (typeof applied.muted === "boolean") {
      return lang === "pt-BR"
        ? applied.muted
          ? "[emotion:relaxed] Som silenciado."
          : "[emotion:happy] Som reativado."
        : applied.muted
          ? "[emotion:relaxed] Audio muted."
          : "[emotion:happy] Audio unmuted.";
    }
    if (typeof applied.brightnessSet === "number" || typeof applied.brightnessDelta === "number") {
      return lang === "pt-BR"
        ? "[emotion:happy] Brilho da tela ajustado."
        : "[emotion:happy] Screen brightness adjusted.";
    }
    if (applied.voiceFx) {
      return lang === "pt-BR"
        ? `[emotion:happy] Efeito de voz alterado para ${String(applied.voiceFx)}!`
        : `[emotion:happy] Voice style switched to ${String(applied.voiceFx)}!`;
    }
    if (applied.ambientSound) {
      return lang === "pt-BR"
        ? applied.ambientSound === "off"
          ? "[emotion:relaxed] Som ambiente desligado."
          : `[emotion:relaxed] Som ambiente ${String(applied.ambientSound)} ativado.`
        : applied.ambientSound === "off"
          ? "[emotion:relaxed] Ambient audio stopped."
          : `[emotion:relaxed] Ambient sound ${String(applied.ambientSound)} enabled.`;
    }
    if (typeof applied.batterySaverMode === "boolean") {
      return lang === "pt-BR"
        ? applied.batterySaverMode
          ? "[emotion:relaxed] Modo economia de bateria ativado! FPS adaptativo e fundo preto puro para durar muito mais."
          : "[emotion:happy] Modo economia de bateria desativado! Fluidez máxima restaurada."
        : applied.batterySaverMode
          ? "[emotion:relaxed] Battery saver mode enabled! Adaptive FPS and OLED black active."
          : "[emotion:happy] Battery saver mode disabled! Full performance restored.";
    }
    if (typeof applied.gamingMode === "boolean") {
      return lang === "pt-BR"
        ? applied.gamingMode
          ? "[emotion:happy] [action:clapping] Modo Gamer Pro ativado! Voz contínua ligada e pronta para callouts."
          : "[emotion:relaxed] Modo Gamer Pro desativado."
        : applied.gamingMode
          ? "[emotion:happy] [action:clapping] Gamer Pro Mode engaged! Always-on voice active."
          : "[emotion:relaxed] Gamer Pro Mode disabled.";
    }
    if (applied.wardrobePreset) {
      return lang === "pt-BR"
        ? `[emotion:happy] [action:clapping] Troquei o look para ${String(applied.wardrobePreset)}!`
        : `[emotion:happy] [action:clapping] Switched outfit preset to ${String(applied.wardrobePreset)}!`;
    }
    if (applied.wardrobePatch && typeof applied.wardrobePatch === "object") {
      const patch = applied.wardrobePatch as Record<string, unknown>;
      if (typeof patch.hairStyle === "string") {
        return lang === "pt-BR"
          ? `[emotion:happy] Penteado trocado para ${patch.hairStyle}!`
          : `[emotion:happy] Hairstyle switched to ${patch.hairStyle}!`;
      }
      if (typeof patch.catHeadset === "boolean") {
        return lang === "pt-BR"
          ? patch.catHeadset
            ? "[emotion:happy] Headset Orelha de Gato equipado!"
            : "[emotion:relaxed] Headset guardado."
          : patch.catHeadset
            ? "[emotion:happy] Cat-Ear Headset equipped!"
            : "[emotion:relaxed] Headset removed.";
      }
      return lang === "pt-BR"
        ? "[emotion:happy] Visual atualizado!"
        : "[emotion:happy] Look updated!";
    }
    if (applied.idleAction) {
      if (applied.idleAction === "sleep") {
        return lang === "pt-BR"
          ? "[emotion:relaxed] Puxando minha cama... Boa noite! Zzz."
          : "[emotion:relaxed] Pulling out my bed... Good night! Zzz.";
      }
      if (applied.idleAction === "nap") {
        return lang === "pt-BR"
          ? "[emotion:relaxed] Vou tirar um cochilo rápido e já volto..."
          : "[emotion:relaxed] Taking a quick power nap...";
      }
      if (applied.idleAction === "sit") {
        return lang === "pt-BR"
          ? "[emotion:happy] Puxando uma cadeira para sentar!"
          : "[emotion:happy] Pulling up a chair to sit down!";
      }
      if (applied.idleAction === "gaming_pc") {
        return lang === "pt-BR"
          ? "[emotion:happy] Puxando meu PC gamer! Vou jogar um pouco enquanto conversamos!"
          : "[emotion:happy] Pulling up my gaming PC desk!";
      }
      if (applied.idleAction === "sign") {
        return lang === "pt-BR"
          ? "[emotion:happy] Oi! Estou aqui, vamos conversar!"
          : "[emotion:happy] Hey! I'm right here, let's talk!";
      }
      if (applied.idleAction === "tap_glass") {
        return lang === "pt-BR"
          ? "[emotion:surprised] Toc, toc! Ei, tô aqui na tela!"
          : "[emotion:surprised] Knock knock! Hey, I'm right here!";
      }
      if (applied.idleAction === "pout") {
        return lang === "pt-BR"
          ? "[emotion:angry] Hmph! Não me deixa aqui falando sozinha não!"
          : "[emotion:angry] Hmph! Don't leave me hanging!";
      }
      if (applied.idleAction === "wake") {
        return lang === "pt-BR"
          ? "[emotion:happy] Acordei! Tô de olho em você de novo!"
          : "[emotion:happy] I'm awake and ready!";
      }
      if (applied.idleAction === "roam") {
        return lang === "pt-BR"
          ? "[emotion:happy] Dando uma voltinha por aqui!"
          : "[emotion:happy] Taking a stroll around!";
      }
    }
    if (applied.trackingMode) {
      return lang === "pt-BR"
        ? applied.trackingMode === "camera"
          ? "[emotion:happy] Rastreamento de câmera ativado! Quando você se mover para esquerda ou direita eu te acompanho."
          : applied.trackingMode === "sensors"
            ? "[emotion:happy] Rastreamento por sensores/cursor ativado!"
            : "[emotion:relaxed] Rastreamento de posição pausado."
        : `[emotion:happy] Presence tracking set to ${String(applied.trackingMode)}.`;
    }
    if (applied.cameraFraming === "full-body") {
      return lang === "pt-BR"
        ? "[emotion:happy] Pronto! Câmera em corpo inteiro (Full Body)."
        : "[emotion:happy] Done! Switched to Full Body.";
    }
    if (applied.cameraFraming === "medium") {
      return lang === "pt-BR"
        ? "[emotion:happy] Câmera ajustada para plano médio (Medium)."
        : "[emotion:happy] Switched to Medium framing.";
    }
    if (applied.cameraFraming === "closeup") {
      return lang === "pt-BR"
        ? "[emotion:happy] Enquadramento em Close-up ativado."
        : "[emotion:happy] Close-up framing enabled.";
    }
    if (applied.openPanel && applied.openPanel !== "none") {
      const panelNames: Record<string, { pt: string; en: string }> = {
        settings: { pt: "as configurações", en: "Settings" },
        avatars: { pt: "o estúdio de avatares e vozes", en: "Avatar & Voice Studio" },
        sync: { pt: "a sincronização PC ↔ Celular", en: "PC ↔ Mobile Sync" },
        agent: { pt: "a central de Assistente & Agenda", en: "Assistant & Agenda Hub" },
        chat: { pt: "o histórico da conversa", en: "Chat History" },
        hologram: { pt: "o modo Holograma", en: "Hologram Mode" },
      };
      const label =
        panelNames[String(applied.openPanel)]?.[lang === "pt-BR" ? "pt" : "en"] ??
        String(applied.openPanel);
      return lang === "pt-BR"
        ? `[emotion:happy] Abrindo ${label} agora.`
        : `[emotion:happy] Opening ${label} right now.`;
    }
    if (applied.avatarId) {
      return lang === "pt-BR"
        ? `[emotion:happy] [action:clapping] Avatar e voz trocados para ${String(applied.avatarId)}!`
        : `[emotion:happy] [action:clapping] Switched avatar and voice to ${String(applied.avatarId)}!`;
    }
    if (applied.hideOverlay) {
      return lang === "pt-BR"
        ? "[emotion:relaxed] Interface oculta. Continuo em tela cheia ouvindo você."
        : "[emotion:relaxed] Interface hidden. Staying full-screen and listening.";
    }
    return lang === "pt-BR"
      ? "[emotion:happy] Comando executado com sucesso."
      : "[emotion:happy] Command applied.";
  }

  if (toolName === "manage_agenda") {
    if (data.added) {
      const ev = data.added as { title?: string; date?: string; time?: string };
      return lang === "pt-BR"
        ? `[emotion:happy] Agendado: "${ev.title ?? ""}" em ${ev.date ?? ""} às ${ev.time ?? ""}. Vou te avisar por voz na hora!`
        : `[emotion:happy] Scheduled: "${ev.title ?? ""}" on ${ev.date ?? ""} at ${ev.time ?? ""}. I'll alert you by voice!`;
    }
    const events = (data.events as Array<{ title: string; date: string; time: string }>) ?? [];
    if (events.length === 0) {
      return lang === "pt-BR"
        ? "[emotion:relaxed] Sua agenda está livre por enquanto. Quer marcar algum compromisso?"
        : "[emotion:relaxed] Your agenda is clear. Want me to schedule something?";
    }
    const preview = events
      .slice(0, 4)
      .map((e) => `${e.date} ${e.time} — ${e.title}`)
      .join("; ");
    return lang === "pt-BR"
      ? `[emotion:neutral] Seus compromissos na agenda: ${preview}.`
      : `[emotion:neutral] Your scheduled events: ${preview}.`;
  }

  if (toolName === "manage_tasks") {
    if (data.added) {
      const added = data.added as { title?: string; dueTime?: string };
      const when = added.dueTime ? ` (${added.dueTime})` : "";
      return lang === "pt-BR"
        ? `[emotion:happy] Tarefa adicionada: "${added.title ?? ""}"${when}.`
        : `[emotion:happy] Added task: "${added.title ?? ""}"${when}.`;
    }
    const tasks = (data.tasks as Array<{ title: string; done: boolean; dueTime?: string }>) ?? [];
    const pending = tasks.filter((t) => !t.done);
    if (pending.length === 0) {
      return lang === "pt-BR"
        ? "[emotion:relaxed] Nenhuma tarefa pendente por enquanto."
        : "[emotion:relaxed] No pending tasks right now.";
    }
    const preview = pending
      .slice(0, 4)
      .map((t) => `${t.dueTime ? `[${t.dueTime}] ` : ""}${t.title}`)
      .join("; ");
    return lang === "pt-BR"
      ? `[emotion:neutral] Você tem ${pending.length} tarefa(s) pendente(s): ${preview}.`
      : `[emotion:neutral] You have ${pending.length} pending task(s): ${preview}.`;
  }

  if (toolName === "daily_briefing") {
    const agendaCount = Number(data.todayAgendaCount ?? 0);
    const tasksCount = Number(data.pendingTasksCount ?? 0);
    const notesCount = Number(data.pendingNotesCount ?? 0);
    const timersCount = Number(data.activeTimersCount ?? 0);
    const time = String(data.time ?? "");
    const date = String(data.date ?? "");
    const events = (data.todayAgenda as Array<{ title: string; time: string }>) ?? [];
    const nextEv = events[0] ? ` Próximo compromisso: ${events[0].title} às ${events[0].time}.` : "";
    if (lang === "pt-BR") {
      return `[emotion:happy] Resumo do dia (${date}, ${time}): ${agendaCount} compromisso(s) na agenda, ${tasksCount} tarefa(s), ${notesCount} nota(s) e ${timersCount} timer(s).${nextEv}`;
    }
    return `[emotion:happy] Daily briefing (${date}, ${time}): ${agendaCount} agenda event(s), ${tasksCount} task(s), ${notesCount} note(s), and ${timersCount} timer(s).`;
  }

  if (toolName === "calculate_and_convert") {
    if (!data.ok) {
      return lang === "pt-BR"
        ? `[emotion:thinking] Não consegui calcular isso: ${String(data.error ?? "formato inválido")}.`
        : `[emotion:thinking] Could not compute that: ${String(data.error ?? "invalid format")}.`;
    }
    if (data.mode === "math") {
      return lang === "pt-BR"
        ? `[emotion:happy] ${String(data.expression)} é igual a ${String(data.result)}.`
        : `[emotion:happy] ${String(data.expression)} equals ${String(data.result)}.`;
    }
    return lang === "pt-BR"
      ? `[emotion:happy] ${String(data.amount)} ${String(data.from)} equivale a ${String(data.result)} ${String(data.to)}.`
      : `[emotion:happy] ${String(data.amount)} ${String(data.from)} equals ${String(data.result)} ${String(data.to)}.`;
  }

  if (toolName === "open_device_action") {
    return lang === "pt-BR"
      ? `[emotion:happy] Ação executada (${String(data.action)}): ${String(data.detail ?? "ok")}.`
      : `[emotion:happy] Action triggered (${String(data.action)}): ${String(data.detail ?? "ok")}.`;
  }

  if (toolName === "get_weather") {
    if (!data.found) {
      return lang === "pt-BR"
        ? "[emotion:thinking] Não encontrei essa cidade no radar do Open-Meteo."
        : "[emotion:thinking] Couldn't locate that city on Open-Meteo.";
    }
    const city = String(data.city ?? "");
    const temp = data.temperatureC;
    const feels = data.feelsLikeC;
    const cond = String(data.condition ?? "");
    if (lang === "pt-BR") {
      if (persona === "sarcastic") {
        return `[emotion:sarcastic] Em ${city} está fazendo ${temp}°C (sensação de ${feels}°C) com ${cond}.`;
      }
      return `[emotion:happy] Agora em ${city} faz ${temp}°C (sensação de ${feels}°C) com ${cond}.`;
    }
    return `[emotion:happy] In ${city} it's ${temp}°C (feels like ${feels}°C) with ${cond}.`;
  }

  if (toolName === "get_datetime") {
    const date = String(data.formattedDate ?? "");
    const time = String(data.formattedTime ?? "");
    return lang === "pt-BR"
      ? `[emotion:neutral] Agora são ${time}, ${date}.`
      : `[emotion:neutral] It is currently ${time} on ${date}.`;
  }

  if (toolName === "manage_notes") {
    if (data.added) {
      const added = data.added as { text?: string };
      return lang === "pt-BR"
        ? `[emotion:happy] Anotado: "${added.text ?? ""}".`
        : `[emotion:happy] Saved note: "${added.text ?? ""}".`;
    }
    const notes = (data.notes as Array<{ text: string; done: boolean }>) ?? [];
    if (notes.length === 0) {
      return lang === "pt-BR"
        ? "[emotion:relaxed] Sua lista de notas está limpa."
        : "[emotion:relaxed] Your notes list is clear.";
    }
    const preview = notes
      .slice(0, 4)
      .map((n) => `${n.done ? "✓" : "•"} ${n.text}`)
      .join("; ");
    return lang === "pt-BR"
      ? `[emotion:neutral] Suas notas salvas: ${preview}.`
      : `[emotion:neutral] Your saved notes: ${preview}.`;
  }

  if (toolName === "manage_timer") {
    if (data.timer) {
      const timer = data.timer as { durationSeconds: number; label: string };
      return lang === "pt-BR"
        ? `[emotion:happy] [action:clapping] Timer armado por ${timer.durationSeconds} segundos para "${timer.label}".`
        : `[emotion:happy] [action:clapping] Timer armed for ${timer.durationSeconds} seconds for "${timer.label}".`;
    }
    const timers = (data.timers as Array<{ label: string }>) ?? [];
    return lang === "pt-BR"
      ? `[emotion:neutral] Você tem ${timers.length} timer(s) ativo(s).`
      : `[emotion:neutral] You have ${timers.length} active timer(s).`;
  }

  if (toolName === "save_memory") {
    const memory = data.memory as { fact?: string } | undefined;
    return lang === "pt-BR"
      ? `[emotion:happy] Guardei na memória de longo prazo: ${memory?.fact ?? "ok"}.`
      : `[emotion:happy] Saved to long-term memory: ${memory?.fact ?? "ok"}.`;
  }

  if (toolName === "web_search") {
    const summary = String(data.summary ?? "");
    if (!summary) {
      return lang === "pt-BR"
        ? "[emotion:thinking] Não achei resumo direto na busca gratuita para esse termo."
        : "[emotion:thinking] No instant summary turned up for that query.";
    }
    return `[emotion:thinking] ${summary.slice(0, 340)}`;
  }

  return `[emotion:neutral] ${rawResult}`;
}

export function decideDemoResponse(
  userText: string,
  persona: PersonaId,
  lang: LanguageCode,
  toolResults?: ToolInvocationRecord[],
): DemoDecision {
  if (toolResults && toolResults.length > 0) {
    const last = toolResults[toolResults.length - 1];
    return {
      text: formatToolSummary(last.name, last.result, persona, lang),
    };
  }

  const lower = userText.toLowerCase();

  // Alexa / Google Style Volume & Audio Controls
  const volNumMatch = lower.match(/(?:volume|som)\s*(?:para|em|no|to|at)?\s*(\d{1,3})\s*%?/i);
  if (volNumMatch) {
    const pct = Math.min(100, Math.max(0, Number(volNumMatch[1])));
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { volumeSet: Number((pct / 100).toFixed(2)), muted: pct === 0 },
      },
    };
  }
  if (/(aumenta|aumentar|sobe|subir|mais alto|volume up|louder).*(som|volume|[áa]udio)?/i.test(lower) && /(som|volume|[áa]udio|alto|louder)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { volumeDelta: 0.2, muted: false },
      },
    };
  }
  if (/(abaixa|abaixar|diminui|diminuir|reduz|mais baixo|volume down|quieter)/i.test(lower) && /(som|volume|[áa]udio|baixo|quieter)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { volumeDelta: -0.2 },
      },
    };
  }
  if (/(volume m[áa]ximo|som no m[áa]ximo|max volume)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { volumeSet: 1, muted: false },
      },
    };
  }
  if (/(tirar do mudo|desmutar|ativar som|unmute)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { muted: false },
      },
    };
  }
  if (/(silenciar|mutar|ficar muda|ficar mudo|\bmudo\b|\bmute\b)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { muted: true },
      },
    };
  }

  // Screen Brightness Controls
  const brNumMatch = lower.match(/(?:brilho|brightness)\s*(?:para|em|to|at)?\s*(\d{1,3})\s*%?/i);
  if (brNumMatch) {
    const pct = Math.min(100, Math.max(35, Number(brNumMatch[1])));
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { brightnessSet: Number((pct / 100).toFixed(2)) },
      },
    };
  }
  if (/(diminui|abaixa|reduz|escurec|lower|dim).*(brilho|tela|brightness)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { brightnessDelta: -0.2 },
      },
    };
  }
  if (/(aumenta|sobe|clare|raise|increase).*(brilho|brightness)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { brightnessDelta: 0.2 },
      },
    };
  }

  // Character Voice FX commands
  if (/(voz de rob[ôo]|voz rob[óo]tica|modo rob[ôo]|robot voice)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { voiceFx: "robot" },
      },
    };
  }
  if (/(voz cyber|voz ia|voz jarvis|cyber voice)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { voiceFx: "cyber-ai" },
      },
    };
  }
  if (/(voz anime|anime voice)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { voiceFx: "anime-bright" },
      },
    };
  }
  if (/(voz normal|voz natural|voz autom[áa]tica)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { voiceFx: "auto" },
      },
    };
  }

  // Ambient Soundscape & Gamer Pro Mode
  if (/(som de chuva|tocar chuva|play rain)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { ambientSound: "rain" },
      },
    };
  }
  if (/(som de foco|som foco|cyber focus|play focus)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { ambientSound: "cyber-focus" },
      },
    };
  }
  if (/(parar som|pausar som|desligar som ambiente|stop ambient|stop rain)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { ambientSound: "off" },
      },
    };
  }
  if (/(economia de bateria|baixo consumo|modo eco|economizar bateria|poupar bateria|battery saver|low power)/i.test(lower)) {
    const turnOff = /(sair|desativ|deslig|off|disable|normal)/i.test(lower);
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { batterySaverMode: !turnOff },
      },
    };
  }
  if (/(modo gamer|modo jogo|gaming mode|gamer pro)/i.test(lower)) {
    const turnOff = /(sair|desativ|deslig|off|disable)/i.test(lower);
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { gamingMode: !turnOff },
      },
    };
  }

  // Autonomous Mini-Life (Chair sit, Gaming PC, Sign, Glass Tap, Pout, Quick Nap, 3D Bed, Wake, Roam)
  if (/(puxar pc|jogar no pc|mesa gamer|pc gamer|play pc|gaming desk)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { idleAction: "gaming_pc" },
      },
    };
  }
  if (/(plaquinha|placa fale comigo|fale comigo|hold sign|talk to me sign)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { idleAction: "sign" },
      },
    };
  }
  if (/(toquinho|bater na tela|toc toc|tap glass|knock)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { idleAction: "tap_glass" },
      },
    };
  }
  if (/(ficar brava|fazer bico|bravinha|pout)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { idleAction: "pout" },
      },
    };
  }
  if (/(modo ocioso|ficar ociosa|modo silencioso|chill mode|idle quiet)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { idlePersonality: "chill" },
      },
    };
  }
  if (/(pedir para conversar|modo proativo|me chamar|proactive mode)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { idlePersonality: "proactive" },
      },
    };
  }
  if (/(comando de ativa[çc][ãa]o|palavra de ativa[çc][ãa]o|wake word|chamar pelo nome)/i.test(lower)) {
    const off = /(desativ|deslig|livre|sem comando|off|disable)/i.test(lower);
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { wakeWordEnabled: !off },
      },
    };
  }
  if (/(vivi|boneca|fashion doll|dress[\s-]?up)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { avatarId: "vivi-doll" },
      },
    };
  }
  if (/(tirar camiseta|sem camiseta|remove top)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { topPiece: "none" },
      },
    };
  }
  if (/(colocar camiseta|s[óo] camiseta|wear t-?shirt)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { topPiece: "tshirt" },
      },
    };
  }
  if (/(colocar saia|saia pregueada|wear skirt)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { bottomPiece: "pleated-skirt" },
      },
    };
  }
  if (/(colocar shorts|shorts jeans|wear shorts)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { bottomPiece: "shorts" },
      },
    };
  }
  if (/(colocar cal[çc]a jeans|cal[çc]a jeans|wear jeans)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { bottomPiece: "jeans" },
      },
    };
  }
  if (/(vestido xadrez|school plaid)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { dressPiece: "school-plaid" },
      },
    };
  }
  if (/(meia 3\/4|meia escolar|knee high)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { socksPiece: "knee-high" },
      },
    };
  }
  if (/(bolsa|handbag|purse)/i.test(lower)) {
    const remove = /(tirar|remover|sem|remove|off)/i.test(lower);
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { handbag: !remove },
      },
    };
  }
  if (/(vestido sakura|roupa floral|sakura dress)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { outfitStyle: "sakura-dress" },
      },
    };
  }
  if (/(roupa jeans|casual jeans|denim)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { outfitStyle: "denim-casual" },
      },
    };
  }
  if (/(colegial|xadrez|plaid)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { outfitStyle: "academy-plaid" },
      },
    };
  }
  if (/(g[óo]tic|veludo|renda|gothic)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { outfitStyle: "gothic-lace" },
      },
    };
  }
  if (/(puxar cama|deitar|vai dormir|dormir na cama|modo sono|go to sleep|pull.*bed|sleep mode)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { idleAction: "sleep" },
      },
    };
  }
  if (/(cochilo|cochilar|soneca|take a nap|power nap)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { idleAction: "nap" },
      },
    };
  }
  if (/(sentar|senta|puxar cadeira|cadeira|sit down|pull.*chair)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { idleAction: "sit" },
      },
    };
  }
  if (/(acorda|acordar|levantar|wake up|stand up)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { idleAction: "wake" },
      },
    };
  }
  if (/(anda aí|anda ai|andar|caminhar|passear|walk around|roam)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { idleAction: "roam" },
      },
    };
  }

  // 3D Hairstyles & Color Presets
  if (/(maria[\s-]?chiquinha|twintails)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { hairStyle: "twintails" },
      },
    };
  }
  if (/(rabo de cavalo|ponytail)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { hairStyle: "ponytail" },
      },
    };
  }
  if (/(coque|odango|space buns)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { hairStyle: "odango" },
      },
    };
  }
  if (/(coroa|halo|mechas neon)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { hairStyle: "crown-braid" },
      },
    };
  }
  if (/(roupa cyber|outfit cyber|esmeralda|emerald)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { wardrobePreset: "emerald-pulse" },
      },
    };
  }
  if (/(roupa ciano|ciano estelar|midnight cyan)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { wardrobePreset: "midnight-cyan" },
      },
    };
  }
  if (/(roupa violeta|roupa roxa|violet holo)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { wardrobePreset: "violet-star" },
      },
    };
  }
  if (/(roupa sakura|roupa rosa|sakura)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { wardrobePreset: "sakura-dream" },
      },
    };
  }
  if (/(roupa dourada|âmbar|ambar|sunset gold)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { wardrobePreset: "sunset-gold" },
      },
    };
  }
  if (/(roupa original|roupa padrão|roupa padrao|resetar visual|original look)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { wardrobePreset: "original" },
      },
    };
  }
  if (/(headset|fone de gato|orelha de gato|cat ear)/i.test(lower)) {
    const remove = /(tirar|remover|deslig|off|remove)/i.test(lower);
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { catHeadset: !remove },
      },
    };
  }
  if (/(modo orbe|virar orbe|personagem orbe|\borbx\b|energy orb)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { avatarId: "orbx" },
      },
    };
  }
  if (/(rastreamento|me acompanhar|seguir meu rosto|seguir posi[çc][ãa]o|face track|track me)/i.test(lower)) {
    const off = /(desativ|deslig|parar|stop|off)/i.test(lower);
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { trackingMode: off ? "off" : "camera" },
      },
    };
  }

  // Calendar / Agenda commands
  if (/(qual minha agenda|ver agenda|meus compromissos|o que tenho hoje|my agenda|my calendar|my schedule)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "manage_agenda",
        arguments: { action: "list" },
      },
    };
  }
  if (/(agendar|marcar na agenda|colocar na agenda|novo compromisso|schedule|add.*calendar)/i.test(lower)) {
    const parsed = extractAgendaEvent(userText);
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "manage_agenda",
        arguments: { action: "add", title: parsed.title, date: parsed.date, time: parsed.time },
      },
    };
  }

  // Camera framing voice/text commands
  if (/(full[\s-]?body|corpo inteiro|corpo todo|de pé)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { cameraFraming: "full-body" },
      },
    };
  }
  if (/(plano médio|plano medio|meio corpo|\bmedium\b)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { cameraFraming: "medium" },
      },
    };
  }
  if (/(close[\s-]?up|perto do rosto|zoom rosto|modo rosto)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { cameraFraming: "closeup" },
      },
    };
  }

  // On-demand panels & UI voice control
  if (/(abrir|abre|mostrar|mostra|open|show).*(config|ajuste|settings)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { openPanel: "settings" },
      },
    };
  }
  if (/(sincroniz|parear|conectar.*pc|sync.*pc|pair.*pc|qr\s*code)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { openPanel: "sync" },
      },
    };
  }
  if (/(abrir|abre|mostrar|open).*(open\s*bot|agenda|rotina|hub|alexa|assistente)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { openPanel: "agent" },
      },
    };
  }
  if (/(modo holograma|ativa.*holograma|hologram mode)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { openPanel: "hologram" },
      },
    };
  }
  if (/(esconde|ocultar|sumir|hide).*(interface|menu|bot|hud|tela)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { hideOverlay: true, openPanel: "none" },
      },
    };
  }
  if (/(troca|trocar|muda|mudar|switch|change).*(avatar|personagem|modelo)/i.test(lower)) {
    const named = lower.match(/\b(hikari|vita|victoria|shino|nova|kael|seedsan|seed-san|orion|orbx|orbe|aleat[oó]rio|random)\b/i);
    if (named) {
      const picked = named[1]
        .toLowerCase()
        .replace("seed-san", "seedsan")
        .replace("orbe", "orbx")
        .replace(/aleat[oó]rio/, "random");
      return {
        toolCall: {
          id: `demo_tool_${Date.now()}`,
          name: "control_companion",
          arguments: { avatarId: picked },
        },
      };
    }
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { openPanel: "avatars" },
      },
    };
  }

  // Daily briefing & tasks
  if (/(resumo do dia|como está meu dia|como esta meu dia|meu dia|daily briefing|morning briefing)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "daily_briefing",
        arguments: {},
      },
    };
  }
  if (/(minhas tarefas|listar tarefas|ver tarefas|list tasks|my tasks|show tasks)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "manage_tasks",
        arguments: { action: "list" },
      },
    };
  }
  if (/(tarefa|task)/i.test(lower) && /(cria|adiciona|nova|novo|add|create|new)/i.test(lower)) {
    const parsed = extractTaskContent(userText);
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "manage_tasks",
        arguments: {
          action: "add",
          title: parsed.title,
          dueTime: parsed.dueTime,
          priority: parsed.priority,
        },
      },
    };
  }

  // Math & currency
  const curMatch = userText.match(
    /(\d+(?:[.,]\d+)?)\s*(usd|brl|eur|gbp|jpy|dólar|dólares|dolar|reais|euros?)\s*(?:em|para|to|in)\s*(usd|brl|eur|gbp|jpy|dólar|dólares|dolar|reais|euros?)/i,
  );
  if (curMatch) {
    const norm = (c: string) =>
      /d[oó]lar|usd/i.test(c)
        ? "USD"
        : /reai|brl/i.test(c)
          ? "BRL"
          : /euro|eur/i.test(c)
            ? "EUR"
            : c.toUpperCase().slice(0, 3);
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "calculate_and_convert",
        arguments: {
          mode: "currency",
          amount: Number(curMatch[1].replace(",", ".")),
          from: norm(curMatch[2]),
          to: norm(curMatch[3]),
        },
      },
    };
  }
  const mathMatch = userText.match(
    /(?:calcula|calcule|quanto é|quanto e|calculate|compute)\s+([0-9+\-*/().,\s^x×÷]+)/i,
  );
  if (mathMatch) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "calculate_and_convert",
        arguments: { mode: "math", expression: mathMatch[1].trim() },
      },
    };
  }

  if (/(manda.*pc|enviar.*pc|send.*pc)/i.test(lower)) {
    const payload = userText.replace(/^.*?(?:pc|computador)\s*:?\s*/i, "").trim() || userText;
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "open_device_action",
        arguments: { action: "send_to_pc", text: payload },
      },
    };
  }
  if (/(whatsapp|zap)/i.test(lower)) {
    const msg = userText.replace(/^.*?(?:whatsapp|zap)\s*(?:dizendo|com|:)?\s*/i, "").trim();
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "open_device_action",
        arguments: { action: "whatsapp", text: msg },
      },
    };
  }
  if (/(maps|mapa|rota para|como chegar)/i.test(lower)) {
    const q = userText
      .replace(/^.*?(?:maps|mapa|rota para|como chegar\s*(?:em|a|no|na)?)\s*/i, "")
      .trim();
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "open_device_action",
        arguments: { action: "maps", query: q || "São Paulo" },
      },
    };
  }
  if (/(clima|tempo|previsão|temperatura|weather|forecast)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "get_weather",
        arguments: { city: extractCity(userText) },
      },
    };
  }
  if (/(que horas|hora certa|data de hoje|que dia|what time|current time|today's date)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "get_datetime",
        arguments: {},
      },
    };
  }
  if (/(listar notas|minhas notas|ver notas|list notes|my notes|show notes)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "manage_notes",
        arguments: { action: "list" },
      },
    };
  }
  if (/(anota|anote|lembra|lembrar|salva.*nota|add note|remember to|save note)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "manage_notes",
        arguments: { action: "add", text: extractNoteContent(userText) },
      },
    };
  }
  if (/(timer|cronômetro|cronometro|alarme|despertador|respawn|drag[ãa]o|buff|daqui a \d+)/i.test(lower)) {
    const { seconds, label } = extractTimerSeconds(userText);
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "manage_timer",
        arguments: { action: "start", seconds, label },
      },
    };
  }
  if (/(pesquis|busca|quem é|o que é|build|estrat[ée]gia|search|who is|what is)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "web_search",
        arguments: {
          query:
            userText
              .replace(/^(pesquise|busque|search|who is|what is|quem é|o que é)\s*/i, "")
              .trim() || userText,
        },
      },
    };
  }
  if (/(meu nome é|me chamo|eu gosto de|my name is|i like)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "save_memory",
        arguments: { fact: userText.trim(), category: "profile" },
      },
    };
  }

  if (lang === "pt-BR") {
    if (persona === "gamer") {
      return {
        text: "[emotion:happy] AINE Gamer Pro online! Posso controlar volume, brilho, timers de jogo, som de foco, agenda, trocar cabelo ou sincronizar com seu PC.",
      };
    }
    return {
      text: "[emotion:happy] Oi! Eu sou a AINE! Experimente dizer 'sentar na cadeira', 'puxar cama', 'aumentar som', 'agendar reunião hoje às 18h', 'rabo de cavalo' ou 'sincronizar com o PC'.",
    };
  }

  return {
    text: "[emotion:happy] Hi! I'm AINE! Try 'sit down', 'pull bed', 'volume up', 'schedule meeting at 18:00', 'ponytail', or 'sync PC'.",
  };
}
