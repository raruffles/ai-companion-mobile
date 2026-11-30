import type { LanguageCode, PersonaId, ToolInvocationRecord } from "@/types/companion";

interface DemoDecision {
  text?: string;
  toolCall?: {
    id: string;
    name: string;
    arguments: Record<string, unknown>;
  };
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

function extractTaskContent(text: string): { title: string; dueTime?: string; priority: "low" | "medium" | "high" } {
  const timeMatch = text.match(/\b(\d{1,2}[:h]\d{0,2})\b/i);
  const dueTime = timeMatch ? timeMatch[1].replace("h", ":").replace(/:$/, ":00") : undefined;
  const priority = /(urgente|importante|alta prioridade|urgent|high priority)/i.test(text)
    ? "high"
    : "medium";
  const title = text
    .replace(
      /^(cria|criar|adiciona|adicionar|nova|novo|add|create|new)\s*(uma\s*)?(tarefa|task|compromisso|rotina)\s*(de|para|:)?\s*/i,
      "",
    )
    .trim();
  return { title: title || text.trim(), dueTime, priority };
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

  return {
    seconds,
    label: text.slice(0, 36),
  };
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
    if (applied.cameraFraming === "full-body") {
      return lang === "pt-BR"
        ? "[emotion:happy] Pronto! Enquadramento ajustado para corpo inteiro (Full Body)."
        : "[emotion:happy] Done! Camera framing switched to Full Body.";
    }
    if (applied.cameraFraming === "medium") {
      return lang === "pt-BR"
        ? "[emotion:happy] Feito! Ajustei a câmera para plano médio (Medium)."
        : "[emotion:happy] Done! Camera framing switched to Medium.";
    }
    if (applied.cameraFraming === "closeup") {
      return lang === "pt-BR"
        ? "[emotion:happy] Enquadramento em Close-up ativado."
        : "[emotion:happy] Close-up portrait framing enabled.";
    }
    if (applied.openPanel && applied.openPanel !== "none") {
      const panelNames: Record<string, { pt: string; en: string }> = {
        settings: { pt: "as configurações", en: "Settings" },
        avatars: { pt: "o estúdio de avatares", en: "Avatar Studio" },
        sync: { pt: "a sincronização com o PC", en: "PC Sync" },
        agent: { pt: "a central Open Bot do dia a dia", en: "Open Bot Daily Hub" },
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
        ? `[emotion:happy] [action:clapping] Avatar alterado para ${String(applied.avatarId)}!`
        : `[emotion:happy] [action:clapping] Switched avatar to ${String(applied.avatarId)}!`;
    }
    if (applied.hideOverlay) {
      return lang === "pt-BR"
        ? "[emotion:relaxed] Interface oculta. Continuo em tela cheia ouvindo você."
        : "[emotion:relaxed] Interface hidden. Staying full-screen and listening.";
    }
    if (typeof applied.alwaysOnVoice === "boolean") {
      return lang === "pt-BR"
        ? applied.alwaysOnVoice
          ? "[emotion:happy] Microfone contínuo ativado. Pode conversar comigo a qualquer hora."
          : "[emotion:relaxed] Microfone contínuo pausado."
        : applied.alwaysOnVoice
          ? "[emotion:happy] Always-on voice active. Talk anytime."
          : "[emotion:relaxed] Continuous microphone paused.";
    }
    return lang === "pt-BR"
      ? "[emotion:happy] Visual atualizado com sucesso."
      : "[emotion:happy] Companion updated.";
  }

  if (toolName === "manage_tasks") {
    if (data.added) {
      const added = data.added as { title?: string; dueTime?: string };
      const when = added.dueTime ? ` (${added.dueTime})` : "";
      return lang === "pt-BR"
        ? `[emotion:happy] Tarefa adicionada à sua rotina: "${added.title ?? ""}"${when}.`
        : `[emotion:happy] Added daily task: "${added.title ?? ""}"${when}.`;
    }
    const tasks = (data.tasks as Array<{ title: string; done: boolean; dueTime?: string }>) ?? [];
    if (tasks.length === 0) {
      return lang === "pt-BR"
        ? "[emotion:relaxed] Nenhuma tarefa pendente por enquanto. Quer que eu adicione alguma?"
        : "[emotion:relaxed] Your daily task list is empty. Want me to add one?";
    }
    const pending = tasks.filter((t) => !t.done);
    const preview = pending
      .slice(0, 4)
      .map((t) => `${t.dueTime ? `[${t.dueTime}] ` : ""}${t.title}`)
      .join("; ");
    return lang === "pt-BR"
      ? `[emotion:neutral] Você tem ${pending.length} tarefa(s) pendente(s): ${preview || "todas concluídas!"}.`
      : `[emotion:neutral] You have ${pending.length} pending task(s): ${preview || "all done!"}.`;
  }

  if (toolName === "daily_briefing") {
    const tasksCount = Number(data.pendingTasksCount ?? 0);
    const notesCount = Number(data.pendingNotesCount ?? 0);
    const timersCount = Number(data.activeTimersCount ?? 0);
    const time = String(data.time ?? "");
    const date = String(data.date ?? "");
    const tasks = (data.pendingTasks as Array<{ title: string; dueTime?: string }>) ?? [];
    const topTask = tasks[0] ? ` Primeira prioridade: ${tasks[0].title}.` : "";
    if (lang === "pt-BR") {
      return `[emotion:happy] Resumo do dia (${date}, ${time}): ${tasksCount} tarefa(s) pendente(s), ${notesCount} nota(s) e ${timersCount} alarme(s) ativo(s).${topTask}`;
    }
    return `[emotion:happy] Daily briefing (${date}, ${time}): ${tasksCount} pending task(s), ${notesCount} note(s), and ${timersCount} active timer(s).`;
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
    const detail = String(data.detail ?? "ok");
    return lang === "pt-BR"
      ? `[emotion:happy] Ação executada (${String(data.action)}): ${detail}.`
      : `[emotion:happy] Action triggered (${String(data.action)}): ${detail}.`;
  }

  if (toolName === "get_weather") {
    if (!data.found) {
      return lang === "pt-BR"
        ? "[emotion:thinking] Não encontrei essa cidade no radar do Open-Meteo. Tenta passar o nome completo?"
        : "[emotion:thinking] Couldn't locate that city on Open-Meteo. Try the full city name?";
    }
    const city = String(data.city ?? "");
    const temp = data.temperatureC;
    const feels = data.feelsLikeC;
    const cond = String(data.condition ?? "");
    if (lang === "pt-BR") {
      if (persona === "sarcastic") {
        return `[emotion:sarcastic] Em ${city} está fazendo ${temp}°C (sensação de ${feels}°C) com ${cond}. Já dá pra decidir se sai de casa ou continua no setup.`;
      }
      if (persona === "jarvis") {
        return `[emotion:neutral] Telemetria climática de ${city}: ${temp}°C, sensação térmica de ${feels}°C, condição de ${cond}.`;
      }
      return `[emotion:relaxed] Agora em ${city} faz ${temp}°C, com sensação de ${feels}°C e ${cond}.`;
    }
    return `[emotion:happy] In ${city} it's currently ${temp}°C (feels like ${feels}°C) with ${cond}.`;
  }

  if (toolName === "get_datetime") {
    const date = String(data.formattedDate ?? "");
    const time = String(data.formattedTime ?? "");
    if (lang === "pt-BR") {
      return persona === "sarcastic"
        ? `[emotion:sarcastic] São exatamente ${time} de ${date}. O relógio não para nem pra quem esquece de olhar a barra de status.`
        : `[emotion:neutral] Agora são ${time}, ${date}.`;
    }
    return `[emotion:neutral] It is currently ${time} on ${date}.`;
  }

  if (toolName === "manage_notes") {
    if (data.added) {
      const added = data.added as { text?: string };
      return lang === "pt-BR"
        ? `[emotion:happy] Anotado na memória local: "${added.text ?? ""}".`
        : `[emotion:happy] Saved to your local notes: "${added.text ?? ""}".`;
    }
    const notes = (data.notes as Array<{ text: string; done: boolean }>) ?? [];
    if (notes.length === 0) {
      return lang === "pt-BR"
        ? "[emotion:relaxed] Sua lista de notas locais está limpa por enquanto."
        : "[emotion:relaxed] Your local notes list is completely clear.";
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
        ? `[emotion:happy] [action:clapping] Cronômetro iniciado por ${timer.durationSeconds} segundos para "${timer.label}".`
        : `[emotion:happy] [action:clapping] Timer armed for ${timer.durationSeconds} seconds for "${timer.label}".`;
    }
    const timers = (data.timers as Array<{ label: string; triggered: boolean }>) ?? [];
    return lang === "pt-BR"
      ? `[emotion:neutral] Você tem ${timers.length} cronômetro(s) registrado(s) localmente.`
      : `[emotion:neutral] You have ${timers.length} local timer(s) registered.`;
  }

  if (toolName === "save_memory") {
    const memory = data.memory as { fact?: string } | undefined;
    return lang === "pt-BR"
      ? `[emotion:happy] Boa! Guardei isso no meu banco de memória local: ${memory?.fact ?? "ok"}.`
      : `[emotion:happy] Got it! Saved to long-term local memory: ${memory?.fact ?? "ok"}.`;
  }

  if (toolName === "web_search") {
    const summary = String(data.summary ?? "");
    if (!summary) {
      return lang === "pt-BR"
        ? "[emotion:thinking] Não achei um resumo direto na busca gratuita para esse termo."
        : "[emotion:thinking] No instant free-web summary turned up for that query.";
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
  if (/(sincroniz|parear|conectar.*pc|sync.*pc|pair.*pc)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "control_companion",
        arguments: { openPanel: "sync" },
      },
    };
  }
  if (/(abrir|abre|mostrar|open).*(open\s*bot|agenda|rotina|hub)/i.test(lower)) {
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
    const named = lower.match(/\b(nova|orion|kael|seedsan|seed-san|hikari|botbunny|aleat[oó]rio|random)\b/i);
    if (named) {
      const picked = named[1].toLowerCase().replace("seed-san", "seedsan").replace(/aleat[oó]rio/, "random");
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

  // Daily briefing & tasks (Open Bot daily agent)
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
  if (/(tarefa|task|compromisso)/i.test(lower) && /(cria|adiciona|nova|novo|add|create|new)/i.test(lower)) {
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
  const curMatch = userText.match(/(\d+(?:[.,]\d+)?)\s*(usd|brl|eur|gbp|jpy|dólar|dólares|dolar|reais|euros?)\s*(?:em|para|to|in)\s*(usd|brl|eur|gbp|jpy|dólar|dólares|dolar|reais|euros?)/i);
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
  const mathMatch = userText.match(/(?:calcula|calcule|quanto é|quanto e|calculate|compute)\s+([0-9+\-*/().,\s^x×÷]+)/i);
  if (mathMatch) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "calculate_and_convert",
        arguments: { mode: "math", expression: mathMatch[1].trim() },
      },
    };
  }

  // Open Bot mobile/PC device actions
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
    const q = userText.replace(/^.*?(?:maps|mapa|rota para|como chegar\s*(?:em|a|no|na)?)\s*/i, "").trim();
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

  if (/(timer|cronômetro|cronometro|alarme|despertador|daqui a \d+)/i.test(lower)) {
    const { seconds, label } = extractTimerSeconds(userText);
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "manage_timer",
        arguments: { action: "start", seconds, label },
      },
    };
  }

  if (/(pesquis|busca|quem é|o que é|search|who is|what is)/i.test(lower)) {
    return {
      toolCall: {
        id: `demo_tool_${Date.now()}`,
        name: "web_search",
        arguments: {
          query:
            userText.replace(/^(pesquise|busque|search|who is|what is|quem é|o que é)\s*/i, "").trim() ||
            userText,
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

  if (/(parabéns|consegui|muito bom|incrível|awesome|nailed it|gg)/i.test(lower)) {
    return {
      text:
        lang === "pt-BR"
          ? "[emotion:happy] [action:clapping] Mandou bem demais! Se quiser ativar o cérebro completo grátis, basta dizer 'abrir configurações' e colar uma chave do Groq ou Gemini."
          : "[emotion:happy] [action:clapping] Awesome job! Just say 'open settings' anytime to plug in a free Groq, OpenRouter, Gemini, or Ollama model.",
    };
  }

  if (lang === "pt-BR") {
    if (persona === "openbot") {
      return {
        text: "[emotion:happy] KORA Open Bot pronta em tela cheia! Pode falar comigo naturalmente: criar tarefas, resumo do dia, clima, cálculos, trocar para Full Body ou Medium, mudar avatar ou sincronizar com seu PC — e se tocar na tela ou pedir 'abrir configurações', eu mostro os controles.",
      };
    }
    if (persona === "sarcastic") {
      return {
        text: "[emotion:sarcastic] Online em tela cheia no modo Demo Local. Posso mudar para Full Body, trocar avatar, controlar tarefas, clima, cálculos e sincronizar com seu PC — e basta dizer 'abrir configurações' para plugar Groq ou Gemini grátis.",
      };
    }
    if (persona === "jarvis") {
      return {
        text: "[emotion:neutral] Sistemas Open Bot ativos em tela cheia. Comandos de rotina diária, enquadramento Full Body/Medium, clima, tarefas e sincronização PC estão operacionais.",
      };
    }
    return {
      text: "[emotion:relaxed] Oi! Estou aqui em tela cheia ouvindo você. Pode pedir tarefas do dia, resumo, clima, trocar o avatar ou dizer 'abrir configurações' quando precisar.",
    };
  }

  return {
    text: "[emotion:happy] KORA Open Bot is live in full-screen voice mode. Ask for daily tasks, briefing, weather, Full Body or Medium framing, avatar swaps, PC sync, or say 'open settings' anytime.",
  };
}
