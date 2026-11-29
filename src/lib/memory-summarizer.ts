import type { ChatMessage, LanguageCode, MemoryFact } from "@/types/companion";
import { upsertMemory } from "./storage";

const PT_MEMORY_PATTERNS: Array<{
  regex: RegExp;
  category: MemoryFact["category"];
  format: (match: RegExpMatchArray) => string;
}> = [
  {
    regex: /\b(?:meu nome é|me chamo|pode me chamar de)\s+([A-ZÀ-Úa-zà-ú0-9_-]{2,28})/i,
    category: "profile",
    format: (m) => `Usuário se chama ${m[1]}`,
  },
  {
    regex: /\b(?:eu moro em|estou em|sou de)\s+([A-ZÀ-Úa-zà-ú\s-]{2,32})/i,
    category: "profile",
    format: (m) => `Localização do usuário: ${m[1].trim()}`,
  },
  {
    regex: /\b(?:eu gosto muito de|eu prefiro|meu favorito é|eu amo)\s+([^.,!?\n]{3,60})/i,
    category: "preference",
    format: (m) => `Preferência do usuário: ${m[1].trim()}`,
  },
  {
    regex: /\b(?:estou trabalhando em|meu objetivo é|quero aprender)\s+([^.,!?\n]{4,70})/i,
    category: "goal",
    format: (m) => `Objetivo atual: ${m[1].trim()}`,
  },
];

const EN_MEMORY_PATTERNS: Array<{
  regex: RegExp;
  category: MemoryFact["category"];
  format: (match: RegExpMatchArray) => string;
}> = [
  {
    regex: /\b(?:my name is|call me|i am)\s+([A-Za-z0-9_-]{2,28})/i,
    category: "profile",
    format: (m) => `User's name is ${m[1]}`,
  },
  {
    regex: /\b(?:i live in|i am from|i'm in)\s+([A-Za-z\s-]{2,32})/i,
    category: "profile",
    format: (m) => `User location: ${m[1].trim()}`,
  },
  {
    regex: /\b(?:i really like|i prefer|my favorite is|i love)\s+([^.,!?\n]{3,60})/i,
    category: "preference",
    format: (m) => `User preference: ${m[1].trim()}`,
  },
  {
    regex: /\b(?:i'm working on|my goal is|i want to learn)\s+([^.,!?\n]{4,70})/i,
    category: "goal",
    format: (m) => `Current goal: ${m[1].trim()}`,
  },
];

/**
 * Lightweight zero-token long-term memory extractor that runs locally after user turns.
 */
export async function extractLocalMemories(
  userText: string,
  language: LanguageCode,
): Promise<MemoryFact[]> {
  const patterns = language === "pt-BR" ? PT_MEMORY_PATTERNS : EN_MEMORY_PATTERNS;
  const saved: MemoryFact[] = [];

  for (const rule of patterns) {
    const match = userText.match(rule.regex);
    if (match) {
      const fact = rule.format(match);
      const item = await upsertMemory(fact, rule.category);
      saved.push(item);
    }
  }

  return saved;
}

/**
 * Compacts short-term chat history into a concise sliding window plus
 * long-term memory context injected into the system prompt.
 */
export function buildPromptContext(
  messages: ChatMessage[],
  memories: MemoryFact[],
  language: LanguageCode,
  maxRecentTurns = 14,
): {
  memorySummary: string;
  recentMessages: Array<{ role: "user" | "assistant"; content: string }>;
} {
  const memoryLines = memories.slice(0, 12).map((m) => `- [${m.category}] ${m.fact}`);
  const olderMessages = messages.length > maxRecentTurns
    ? messages.slice(0, messages.length - maxRecentTurns)
    : [];

  let olderDigest = "";
  if (olderMessages.length > 0) {
    const userTopics = olderMessages
      .filter((m) => m.role === "user")
      .slice(-4)
      .map((m) => m.content.slice(0, 60))
      .join(" | ");
    if (userTopics) {
      olderDigest =
        language === "pt-BR"
          ? `\nResumo da sessão anterior: ${userTopics}`
          : `\nEarlier session summary: ${userTopics}`;
    }
  }

  const memorySummary =
    memoryLines.length > 0
      ? (language === "pt-BR"
          ? `Memória de longo prazo sobre o usuário:\n${memoryLines.join("\n")}${olderDigest}`
          : `Long-term user memory:\n${memoryLines.join("\n")}${olderDigest}`)
      : olderDigest.trim();

  const recentMessages = messages
    .slice(-maxRecentTurns)
    .filter((m): m is ChatMessage & { role: "user" | "assistant" } =>
      m.role === "user" || m.role === "assistant",
    )
    .map((m) => ({ role: m.role, content: m.content }));

  return { memorySummary, recentMessages };
}
