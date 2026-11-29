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
    .replace(/^(anota|anote|lembra|lembrar|salva|salve|nota|lembrete|note|remember|save|remind me to)\s*(que|de|para|to|that|:)?\s*/i, "")
    .trim();
  return stripped || text.trim();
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
        arguments: { query: userText.replace(/^(pesquise|busque|search|who is|what is|quem é|o que é)\s*/i, "").trim() || userText },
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
          ? "[emotion:happy] [action:clapping] Mandou muito bem! E lembre: em Ajustes você pode conectar sua chave gratuita do Groq, OpenRouter, Gemini ou Ollama local para liberar o modo LLM completo."
          : "[emotion:happy] [action:clapping] Nice work! Whenever you want full LLM reasoning, drop a free Groq, OpenRouter, Gemini key or local Ollama endpoint in Settings.",
    };
  }

  if (lang === "pt-BR") {
    if (persona === "sarcastic") {
      return {
        text: "[emotion:sarcastic] Estou online no modo Demo Local. Posso checar o clima, ver a hora, salvar notas, rodar cronômetros e reagir por voz — e quando você colar uma chave gratuita do Groq ou Gemini em Ajustes, eu destravo o modo cérebro ilimitado.",
      };
    }
    if (persona === "jarvis") {
      return {
        text: "[emotion:neutral] Sistemas operacionais em modo Demo Local. Ferramentas de clima, horário, notas locais, cronômetro e pesquisa rápida já estão ativas; conecte Groq, OpenRouter, Gemini ou Ollama em Ajustes para raciocínio completo.",
      };
    }
    return {
      text: "[emotion:relaxed] Oi! Estou aqui no modo Demo Local com voz, expressões e ferramentas locais prontas. Se quiser conversar com um modelo completo grátis, é só adicionar Groq, Gemini ou Ollama em Ajustes.",
    };
  }

  if (persona === "sarcastic") {
    return {
      text: "[emotion:sarcastic] Running in Local Demo mode right now. Weather, time, notes, timers, and voice lip-sync already work — add a free Groq or Gemini key in Settings to unlock my full brain.",
    };
  }
  if (persona === "jarvis") {
    return {
      text: "[emotion:neutral] Core systems active in Local Demo mode. Weather, time, local notes, timers, and web lookup are ready; configure Groq, OpenRouter, Gemini, or Ollama in Settings for full inference.",
    };
  }
  return {
    text: "[emotion:relaxed] Hi there! I'm running in Local Demo mode with live voice, animations, and local tools. Add a free Groq, Gemini, or Ollama endpoint in Settings whenever you're ready.",
  };
}
