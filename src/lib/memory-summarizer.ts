import type {
  AgendaEvent,
  ChatMessage,
  CompanionNote,
  CompanionTask,
  LanguageCode,
  MemoryFact,
} from "@/types/companion";
import { getTodayIsoDate, upsertMemory } from "./storage";

const NAME_BLOCKLIST = new Set([
  "cansado",
  "cansada",
  "feliz",
  "triste",
  "bem",
  "mal",
  "novo",
  "nova",
  "aqui",
  "online",
  "busy",
  "tired",
  "happy",
  "sad",
  "here",
  "good",
  "fine",
]);

const PT_MEMORY_PATTERNS: Array<{
  regex: RegExp;
  category: MemoryFact["category"];
  format: (match: RegExpMatchArray) => string | null;
}> = [
  {
    regex: /\b(?:meu nome [ée]|me chamo|pode me chamar de)\s+([A-ZÀ-Úa-zà-ú0-9_-]{2,28})/i,
    category: "profile",
    format: (m) => {
      const name = m[1].trim();
      return NAME_BLOCKLIST.has(name.toLowerCase()) ? null : `Usuário se chama ${name}`;
    },
  },
  {
    regex:
      /\b(?:lembra|lembre|grava|grave|guarda|guarde|memoriza|memorize|n[ãa]o esquece|n[ãa]o esque[çc]a|salva na mem[óo]ria)\s+(?:que|de que|isso:?|a[íi]:?)\s+([^.!?\n]{4,110})/i,
    category: "context",
    format: (m) => m[1].trim(),
  },
  {
    regex: /\b(?:eu\s+)?trabalho\s+(?:com|como|na|no|em)\s+([^.,!?\n]{2,70})/i,
    category: "profile",
    format: (m) => `Trabalho do usuário: ${m[1].trim()}`,
  },
  {
    regex: /\b(?:eu\s+)?(?:moro em|moro no|moro na|vivo em|sou de)\s+([A-ZÀ-Úa-zà-ú\s-]{2,36})/i,
    category: "profile",
    format: (m) => `Localização do usuário: ${m[1].trim()}`,
  },
  {
    regex:
      /(?<!n[ãa]o\s+)\b(?:eu\s+)?(?:gosto muito de|gosto de|curto|prefiro|meu favorito [ée]|minha favorita [ée]|eu amo|eu adoro)\s+([^.,!?\n]{2,70})/i,
    category: "preference",
    format: (m) => `Preferência do usuário: gosta de ${m[1].trim()}`,
  },
  {
    regex: /\b(?:eu\s+)?(?:n[ãa]o gosto de|odeio|detesto)\s+([^.,!?\n]{2,70})/i,
    category: "preference",
    format: (m) => `Preferência do usuário: não gosta de ${m[1].trim()}`,
  },
  {
    regex: /\b(?:meu anivers[áa]rio [ée]|fa[çc]o anivers[áa]rio\s+(?:em|dia))\s+([^.,!?\n]{2,40})/i,
    category: "profile",
    format: (m) => `Aniversário do usuário: ${m[1].trim()}`,
  },
  {
    regex:
      /\b(?:meu|minha)\s+(cachorro|gato|pet|filho|filha|esposa|marido|namorada|namorado|projeto|empresa)\s+(?:se chama|[ée])\s+([^.,!?\n]{2,60})/i,
    category: "profile",
    format: (m) => `${m[1]} do usuário: ${m[2].trim()}`,
  },
  {
    regex: /\b(?:estou trabalhando em|meu objetivo [ée]|quero aprender|estou estudando)\s+([^.,!?\n]{3,80})/i,
    category: "goal",
    format: (m) => `Objetivo atual: ${m[1].trim()}`,
  },
];

const EN_MEMORY_PATTERNS: Array<{
  regex: RegExp;
  category: MemoryFact["category"];
  format: (match: RegExpMatchArray) => string | null;
}> = [
  {
    regex: /\b(?:my name is|call me)\s+([A-Za-z0-9_-]{2,28})/i,
    category: "profile",
    format: (m) => {
      const name = m[1].trim();
      return NAME_BLOCKLIST.has(name.toLowerCase()) ? null : `User's name is ${name}`;
    },
  },
  {
    regex: /\b(?:remember that|don't forget that|save to memory that)\s+([^.!?\n]{4,110})/i,
    category: "context",
    format: (m) => m[1].trim(),
  },
  {
    regex: /\b(?:i work as|i work in|my job is)\s+([^.,!?\n]{2,70})/i,
    category: "profile",
    format: (m) => `User work: ${m[1].trim()}`,
  },
  {
    regex: /\b(?:i live in|i am from|i'm in)\s+([A-Za-z\s-]{2,36})/i,
    category: "profile",
    format: (m) => `User location: ${m[1].trim()}`,
  },
  {
    regex: /\b(?:i really like|i like|i prefer|my favorite is|i love)\s+([^.,!?\n]{2,70})/i,
    category: "preference",
    format: (m) => `User preference: ${m[1].trim()}`,
  },
  {
    regex: /\b(?:i'm working on|my goal is|i want to learn)\s+([^.,!?\n]{3,80})/i,
    category: "goal",
    format: (m) => `Current goal: ${m[1].trim()}`,
  },
];

/**
 * Lightweight zero-token long-term memory extractor that runs locally before/after user turns.
 */
export async function extractLocalMemories(
  userText: string,
  language: LanguageCode,
): Promise<MemoryFact[]> {
  const patterns = language === "pt-BR" ? PT_MEMORY_PATTERNS : EN_MEMORY_PATTERNS;
  const saved: MemoryFact[] = [];
  const seen = new Set<string>();

  for (const rule of patterns) {
    const match = userText.match(rule.regex);
    if (match) {
      const fact = rule.format(match);
      if (!fact) continue;
      const key = fact.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const item = await upsertMemory(fact, rule.category);
      saved.push(item);
    }
  }

  return saved;
}

export interface PromptContextExtras {
  agendaEvents?: AgendaEvent[];
  tasks?: CompanionTask[];
  notes?: CompanionNote[];
}

/**
 * Compacts short-term chat history into a concise sliding window plus
 * long-term memory, agenda, tasks, and notes context injected into the system prompt.
 */
export function buildPromptContext(
  messages: ChatMessage[],
  memories: MemoryFact[],
  language: LanguageCode,
  maxRecentTurns = 14,
  extras?: PromptContextExtras,
): {
  memorySummary: string;
  recentMessages: Array<{ role: "user" | "assistant"; content: string }>;
} {
  const sections: string[] = [];

  const memoryLines = memories.slice(0, 16).map((m) => `- [${m.category}] ${m.fact}`);
  if (memoryLines.length > 0) {
    sections.push(
      language === "pt-BR"
        ? `Memória de longo prazo sobre o usuário:\n${memoryLines.join("\n")}`
        : `Long-term user memory:\n${memoryLines.join("\n")}`,
    );
  }

  const todayIso = getTodayIsoDate();
  const allAgenda = (extras?.agendaEvents ?? [])
    .slice()
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  const futureAgenda = allAgenda.filter((ev) => ev.date >= todayIso);
  const upcomingAgenda = (futureAgenda.length > 0 ? futureAgenda : allAgenda.slice(-8)).slice(0, 8);
  if (upcomingAgenda.length > 0) {
    const agendaLines = upcomingAgenda.map((ev) => `• ${ev.date} ${ev.time} — ${ev.title}`);
    sections.push(
      language === "pt-BR"
        ? `Agenda salva do usuário:\n${agendaLines.join("\n")}`
        : `User saved agenda:\n${agendaLines.join("\n")}`,
    );
  }

  const pendingTasks = (extras?.tasks ?? []).filter((tk) => !tk.done).slice(0, 8);
  if (pendingTasks.length > 0) {
    const taskLines = pendingTasks.map(
      (tk) => `• ${tk.title}${tk.dueTime ? ` (${tk.dueTime})` : ""}`,
    );
    sections.push(
      language === "pt-BR"
        ? `Tarefas pendentes:\n${taskLines.join("\n")}`
        : `Pending tasks:\n${taskLines.join("\n")}`,
    );
  }

  const openNotes = (extras?.notes ?? []).filter((n) => !n.done).slice(0, 6);
  if (openNotes.length > 0) {
    const noteLines = openNotes.map((n) => `• ${n.text}`);
    sections.push(
      language === "pt-BR"
        ? `Notas salvas:\n${noteLines.join("\n")}`
        : `Saved notes:\n${noteLines.join("\n")}`,
    );
  }

  const olderMessages =
    messages.length > maxRecentTurns
      ? messages.slice(0, messages.length - maxRecentTurns)
      : [];

  if (olderMessages.length > 0) {
    const userTopics = olderMessages
      .filter((m) => m.role === "user")
      .slice(-4)
      .map((m) => m.content.slice(0, 60))
      .join(" | ");
    if (userTopics) {
      sections.push(
        language === "pt-BR"
          ? `Resumo da sessão anterior: ${userTopics}`
          : `Earlier session summary: ${userTopics}`,
      );
    }
  }

  const memorySummary = sections.join("\n\n");

  const recentMessages = messages
    .slice(-maxRecentTurns)
    .filter((m): m is ChatMessage & { role: "user" | "assistant" } =>
      m.role === "user" || m.role === "assistant",
    )
    .map((m) => ({ role: m.role, content: m.content }));

  return { memorySummary, recentMessages };
}
