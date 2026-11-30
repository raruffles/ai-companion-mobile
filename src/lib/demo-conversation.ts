import type { LanguageCode, PersonaId } from "@/types/companion";

function formatLocalIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return formatLocalIsoDate(d);
}

const PT_WEEKDAYS: Record<string, number> = {
  domingo: 0,
  segunda: 1,
  terca: 2,
  terça: 2,
  quarta: 3,
  quinta: 4,
  sexta: 5,
  sabado: 6,
  sábado: 6,
};

const EN_WEEKDAYS: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

function getNextWeekdayIso(targetDow: number): string {
  const now = new Date();
  const current = now.getDay();
  let diff = (targetDow - current + 7) % 7;
  if (diff === 0) diff = 7;
  return getDateOffset(diff);
}

function parseSpokenTime(text: string): string | null {
  if (/\bmeio[\s-]?dia\b|\bnoon\b/i.test(text)) return "12:00";
  if (/\bmeia[\s-]?noite\b|\bmidnight\b/i.test(text)) return "00:00";

  // 14:30, 14h30, 15h, 10 horas, 3pm, 9am
  const ampm = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (ampm) {
    let h = Number(ampm[1]);
    const min = ampm[2] ?? "00";
    const meridiem = ampm[3].toLowerCase();
    if (meridiem === "pm" && h < 12) h += 12;
    if (meridiem === "am" && h === 12) h = 0;
    if (h >= 0 && h <= 23) return `${String(h).padStart(2, "0")}:${min}`;
  }

  const pt = text.match(/\b(\d{1,2})\s*(?::(\d{2})|h(\d{2})?|\s+horas?(?:\s+e\s+(\d{1,2}))?)\b/i);
  if (pt) {
    const h = Number(pt[1]);
    const min = pt[2] ?? pt[3] ?? (pt[4] ? pt[4].padStart(2, "0") : "00");
    if (h >= 0 && h <= 23) return `${String(h).padStart(2, "0")}:${min}`;
  }

  const bareAt = text.match(/(?:às|as|at)\s+(\d{1,2})\b/i);
  if (bareAt) {
    const h = Number(bareAt[1]);
    if (h >= 0 && h <= 23) return `${String(h).padStart(2, "0")}:00`;
  }

  return null;
}

function parseSpokenDate(text: string): { date: string; matchedDate: boolean } {
  const lower = text.toLowerCase();
  if (/(depois de amanh[ãa]|day after tomorrow)/i.test(lower)) {
    return { date: getDateOffset(2), matchedDate: true };
  }
  if (/(amanh[ãa]|tomorrow)/i.test(lower)) {
    return { date: getDateOffset(1), matchedDate: true };
  }
  if (/\b(hoje|today)\b/i.test(lower)) {
    return { date: getDateOffset(0), matchedDate: true };
  }

  for (const [word, dow] of Object.entries(PT_WEEKDAYS)) {
    if (new RegExp(`(?:^|\\s)${word}(?:-feira)?(?=\\s|$|[.,!?])`, "i").test(lower)) {
      return { date: getNextWeekdayIso(dow), matchedDate: true };
    }
  }
  for (const [word, dow] of Object.entries(EN_WEEKDAYS)) {
    if (new RegExp(`\\b${word}\\b`, "i").test(lower)) {
      return { date: getNextWeekdayIso(dow), matchedDate: true };
    }
  }

  const dayOfMonth = lower.match(/\bdia\s+(\d{1,2})(?:\/(\d{1,2}))?\b/i);
  if (dayOfMonth) {
    const now = new Date();
    const day = Math.min(31, Math.max(1, Number(dayOfMonth[1])));
    const month = dayOfMonth[2] ? Math.min(12, Math.max(1, Number(dayOfMonth[2]))) - 1 : now.getMonth();
    const candidate = new Date(now.getFullYear(), month, day);
    if (!dayOfMonth[2] && candidate.getTime() < new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) {
      candidate.setMonth(candidate.getMonth() + 1);
    }
    return { date: formatLocalIsoDate(candidate), matchedDate: true };
  }

  return { date: getDateOffset(0), matchedDate: false };
}

/**
 * Detects both explicit ("agendar dentista amanhã às 14:30") and natural conversational
 * appointment phrasing ("tenho médico quarta às 10h", "marca reunião dia 15 às 16 horas").
 */
export function extractNaturalAgendaEvent(
  text: string,
): { title: string; date: string; time: string } | null {
  const lower = text.toLowerCase();

  // Do NOT hijack agenda listing, panel opening, timers, or negations like "não tenho tempo livre hoje"
  if (
    /(o que tenho|quais|listar|ver agenda|qual minha agenda|what do i have|(?:abrir|abre|mostrar|mostra|open|show).*(?:agenda|calend[áa]rio)|(?:timer|cron[ôo]metro|alarme|despertador)|n[ãa]o tenho|nao tenho|sem tempo)/i.test(
      lower,
    )
  ) {
    return null;
  }

  const explicit =
    /(?:^|\s)(?:agendar|marcar|marca|colocar na agenda|coloca na agenda|novo compromisso|schedule|add.*calendar|book\s+an?\s+appointment)(?=\s|$|[.,!?])/i.test(
      lower,
    );
  const { date, matchedDate } = parseSpokenDate(text);
  const spokenTime = parseSpokenTime(text);

  // Natural speech requires a concrete appointment noun paired with date or time
  const naturalCue =
    /(?:^|\s)(?:consulta|m[ée]dico|dentista|reuni[ãa]o|entrevista|aula|prova|academia|encontro|compromisso|call|meeting|appointment)(?=\s|$|[.,!?])/i.test(
      lower,
    );

  if (!explicit && !(naturalCue && (spokenTime !== null || matchedDate))) {
    return null;
  }

  const time = spokenTime ?? "10:00";
  const title = text
    .replace(
      /^(?:por favor\s+)?(?:pode\s+)?(?:agendar|agenda|marcar|marca|colocar|coloca|schedule|add|tenho|eu tenho|vou ter)\s+(?:na\s+agenda\s+)?(?:um\s+|uma\s+)?(?:compromisso\s*(?:de)?|evento\s*(?:de)?|event|to\s+calendar)?\s*/i,
      "",
    )
    .replace(
      /(?:^|\s)(?:depois de amanh[ãa]|amanh[ãa]|hoje|today|tomorrow|day after tomorrow)(?=\s|$|[.,!?])/gi,
      " ",
    )
    .replace(
      /(?:^|\s)(?:na\s+|no\s+)?(?:segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado|domingo)(?:-feira)?(?=\s|$|[.,!?])/gi,
      " ",
    )
    .replace(/\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi, " ")
    .replace(/(?:^|\s)(?:no\s+)?dia\s+\d{1,2}(?:\/\d{1,2})?(?=\s|$|[.,!?])/gi, " ")
    .replace(
      /(?:^|\s)(?:[àa]s|at|ao)\s*(?:\d{1,2}(?::\d{2}|h\d{0,2}|\s+horas?(?:\s+e\s+\d{1,2})?|\s*(?:am|pm))?|meio[\s-]?dia|meia[\s-]?noite)(?=\s|$|[.,!?])/gi,
      " ",
    )
    .replace(/(?:^|\s)\d{1,2}(?::\d{2}|h\d{0,2}|\s+horas?|\s*(?:am|pm))(?=\s|$|[.,!?])/gi, " ")
    .replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  return { title: title || text.trim().slice(0, 60), date, time };
}

export function isMemoryRecallQuery(lower: string): boolean {
  return /(qual [ée] o meu nome|como eu me chamo|sabe meu nome|lembra do meu nome|o que voc[êe] lembra|o que vc lembra|o que voc[êe] sabe sobre mim|o que eu te falei|minhas mem[óo]rias|listar mem[óo]rias|voc[êe] lembra de mim|what is my name|do you remember|what do you know about me|my memories)/i.test(
    lower,
  );
}

export function isMemorySaveRequest(lower: string): boolean {
  if (isMemoryRecallQuery(lower)) return false;
  // Never save questions ("Qual é o meu aniversário?", "Onde eu moro?") as memory facts
  if (
    /\?/.test(lower) ||
    /^(?:qual|quais|quando|onde|quem|como|o que|por que|voc[êe]\s+sabe|voc[êe]\s+lembra|what|when|where|who|do you)\b/i.test(
      lower.trim(),
    )
  ) {
    return false;
  }
  return (
    /\b(?:lembra|lembre|grava|grave|guarda|guarde|memoriza|memorize|n[ãa]o esquece|n[ãa]o esque[çc]a|salva na mem[óo]ria)\s+(?:que|de que|isso|a[íi])\b/i.test(
      lower,
    ) ||
    /\b(?:meu nome [ée]|me chamo|pode me chamar de|eu trabalho|trabalho com|trabalho como|eu moro em|eu gosto de|eu gosto muito de|eu n[ãa]o gosto de|eu amo|eu prefiro|meu anivers[áa]rio [ée]|meu objetivo [ée]|my name is|call me|remember that|i work as|i live in|i like|i love)\b/i.test(
      lower,
    )
  );
}

export function extractMemoryFactToSave(userText: string): {
  fact: string;
  category: "profile" | "preference" | "goal" | "context";
} {
  const lower = userText.toLowerCase();

  // Align name format with extractLocalMemories() so IndexedDB upsertMemory deduplicates cleanly
  const ptName = userText.match(/\b(?:meu nome [ée]|me chamo|pode me chamar de)\s+([A-ZÀ-Úa-zà-ú0-9_-]{2,28})/i);
  if (ptName) {
    return { fact: `Usuário se chama ${ptName[1].trim()}`, category: "profile" };
  }
  const enName = userText.match(/\b(?:my name is|call me)\s+([A-Za-z0-9_-]{2,28})/i);
  if (enName) {
    return { fact: `User's name is ${enName[1].trim()}`, category: "profile" };
  }

  const cleaned = userText
    .replace(
      /^(?:por favor\s+)?(?:aine\s*,?\s*)?(?:lembra|lembre|grava|grave|guarda|guarde|memoriza|memorize|n[ãa]o esquece|n[ãa]o esque[çc]a|salva na mem[óo]ria|remember)\s+(?:que|de que|that|isso:?|a[íi]:?)?\s*/i,
      "",
    )
    .trim();

  let category: "profile" | "preference" | "goal" | "context" = "context";
  if (/(meu nome|me chamo|chamar de|trabalho|moro em|anivers[áa]rio|my name|live in|work as)/i.test(lower)) {
    category = "profile";
  } else if (/(gosto|amo|prefiro|adoro|favorit|odeio|like|love|prefer)/i.test(lower)) {
    category = "preference";
  } else if (/(objetivo|quero aprender|estudando|projeto|goal|working on)/i.test(lower)) {
    category = "goal";
  }

  return { fact: cleaned || userText.trim(), category };
}

function parseSavedMemoriesFromSummary(memorySummary: string): {
  userName: string | null;
  facts: string[];
  agendaItems: string[];
} {
  const lines = memorySummary
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  let userName: string | null = null;
  const facts: string[] = [];
  const agendaItems: string[] = [];
  let section: "none" | "memory" | "agenda" | "other" = "none";

  for (const line of lines) {
    if (/^(?:Mem[óo]ria de longo prazo|Long-term user memory)/i.test(line)) {
      section = "memory";
      continue;
    }
    if (/^(?:Agenda salva|User saved agenda)/i.test(line)) {
      section = "agenda";
      continue;
    }
    if (/^(?:Tarefas pendentes|Pending tasks|Notas salvas|Saved notes|Resumo da sess|Earlier session)/i.test(line)) {
      section = "other";
      continue;
    }

    if (line.startsWith("- [")) {
      const clean = line.replace(/^-\s*\[[^\]]+\]\s*/, "").trim();
      if (clean) facts.push(clean);
      const nameMatch =
        clean.match(/Usu[áa]rio se chama\s+([A-ZÀ-Úa-zà-ú0-9_-]{2,28})/i) ||
        clean.match(/User's name is\s+([A-Za-z0-9_-]{2,28})/i) ||
        clean.match(/(?:meu nome [ée]|me chamo|my name is)\s+([A-ZÀ-Úa-zà-ú0-9_-]{2,28})/i);
      if (nameMatch && !userName) {
        userName = nameMatch[1];
      }
    } else if (section === "agenda" && (line.startsWith("• ") || line.startsWith("- 20"))) {
      agendaItems.push(line.replace(/^[•-]\s*/, "").trim());
    }
  }

  return { userName, facts, agendaItems };
}

export function buildMemoryRecallReply(
  userText: string,
  memorySummary: string,
  lang: LanguageCode,
): string {
  const lower = userText.toLowerCase();
  const { userName, facts, agendaItems } = parseSavedMemoriesFromSummary(memorySummary);

  if (/(meu nome|me chamo|my name)/i.test(lower)) {
    if (userName) {
      return lang === "pt-BR"
        ? `[emotion:happy] Claro que lembro! Seu nome é ${userName}.`
        : `[emotion:happy] Of course I remember! Your name is ${userName}.`;
    }
    return lang === "pt-BR"
      ? "[emotion:thinking] Você ainda não me contou seu nome. Diga 'meu nome é...' que eu gravo para sempre!"
      : "[emotion:thinking] You haven't told me your name yet. Say 'my name is...' and I'll remember it!";
  }

  if (facts.length === 0 && agendaItems.length === 0) {
    return lang === "pt-BR"
      ? "[emotion:thinking] Ainda não tenho memórias salvas sobre você. Pode dizer 'meu nome é...', 'lembra que eu gosto de...' ou marcar um compromisso na agenda que eu guardo tudo!"
      : "[emotion:thinking] I don't have saved memories about you yet. Tell me 'my name is...' or 'remember that...' and I'll store it!";
  }

  const preview = facts.slice(0, 4).join("; ");
  const agendaHint =
    agendaItems.length > 0
      ? lang === "pt-BR"
        ? ` Na agenda você tem ${agendaItems.length} compromisso(s).`
        : ` You also have ${agendaItems.length} agenda event(s).`
      : "";

  return lang === "pt-BR"
    ? `[emotion:happy] Eu lembro sim! Tenho salvo: ${preview}.${agendaHint}`
    : `[emotion:happy] I remember! Saved about you: ${preview}.${agendaHint}`;
}

export function buildContextualFallbackReply(
  userText: string,
  persona: PersonaId,
  lang: LanguageCode,
  memorySummary: string,
  recentMessages?: Array<{ role: string; content?: string | null }>,
): string {
  const lower = userText.toLowerCase().trim();
  const { userName, facts } = parseSavedMemoriesFromSummary(memorySummary);
  const nameTag = userName ? `, ${userName}` : "";
  const turnCount = recentMessages ? recentMessages.length : 0;

  if (lang === "en-US") {
    if (/^(hi|hello|hey|good morning|good afternoon|good evening|yo)\b/i.test(lower)) {
      return `[emotion:happy] Hey${nameTag}! Ready to help with your agenda, reminders, memories, or PC controls.`;
    }
    if (/(who are you|what can you do|how do you work|intelligent|api key)/i.test(lower)) {
      return "[emotion:happy] I'm AINE, your 3D assistant! Right now I'm in Local Mode (agenda, memory, tasks & controls). Paste a free Gemini or Groq key in Settings or /pc to unlock full AI conversation!";
    }
    if (/(thanks|thank you|thx)/i.test(lower)) {
      return `[emotion:happy] Anytime${nameTag}! Let me know if you want me to save anything else.`;
    }
    const enVariants = [
      `[emotion:thinking] Got it${nameTag}! If you want me to remember that permanently, say "remember that..." — or paste a free Gemini/Groq API key in Settings so we can chat freely about anything.`,
      `[emotion:happy] Heard you${nameTag}! I can save that to your memory, add it to your agenda, or answer open questions once you connect a free Gemini or Groq key in /pc.`,
    ];
    return enVariants[turnCount % enVariants.length];
  }

  // PT-BR natural non-repetitive conversational responses
  if (/^(oi|ol[áa]|e a[íi]|fala|salve|bom dia|boa tarde|boa noite|tudo bem|td bem|opa)\b/i.test(lower)) {
    const greetings = [
      `[emotion:happy] Oi${nameTag}! Tudo ótimo por aqui! O que vamos organizar ou conversar hoje?`,
      `[emotion:happy] Olá${nameTag}! Tô ligada e pronta. Quer marcar algo na agenda, guardar uma memória ou só bater papo?`,
      persona === "gamer"
        ? `[emotion:happy] Fala${nameTag}! AINE Gamer Pro na área. Qual a missão agora?`
        : `[emotion:happy] E aí${nameTag}! Que bom te ouvir. Pode mandar o que precisar!`,
    ];
    return greetings[turnCount % greetings.length];
  }

  if (/(quem [ée] voc[êe]|o que voc[êe] faz|o que vc faz|como voc[êe] funciona|como configurar|ficar inteligente|api|c[ée]rebro)/i.test(lower)) {
    return `[emotion:happy] Eu sou a AINE, sua assistente 3D${nameTag}! Já salvo memórias, compromissos na agenda, tarefas e controlo seu PC. Para conversar livremente sobre qualquer assunto como uma IA completa, cole uma chave grátis do Google Gemini ou Groq em Ajustes ou no /pc!`;
  }

  if (/(obrigad[oa]|valeu|brigad[ãa]o|tmj|show|perfeito|beleza)\b/i.test(lower)) {
    const acks = [
      `[emotion:happy] Imagina${nameTag}! Sempre que precisar, é só chamar.`,
      `[emotion:happy] Tamo junto${nameTag}! Qualquer coisa, grita aqui.`,
    ];
    return acks[turnCount % acks.length];
  }

  if (/(tchau|at[ée] mais|at[ée] logo|falou|flw|boa noite vou dormir)/i.test(lower)) {
    return `[emotion:relaxed] Até mais${nameTag}! Vou ficar por aqui cuidando da sua agenda.`;
  }

  if (/(cansad[oa]|triste|desanimad[oa]|estressad[oa]|ansios[oa]|dia dif[íi]cil)/i.test(lower)) {
    return `[emotion:relaxed] Sinto muito por isso${nameTag}. Respira fundo um pouquinho — se quiser, posso anotar o que está te preocupando ou ativar um som calmo para relaxar.`;
  }

  if (/(feliz|animad[oa]|consegui|deu certo|comemorar)/i.test(lower)) {
    return `[emotion:happy] [action:clapping] Aí sim${nameTag}! Adoro ouvir isso! Quer que eu guarde essa conquista na sua memória?`;
  }

  const topicSnippet = userText.trim().slice(0, 46);
  const memoryHint =
    facts.length > 0
      ? ` Já guardo ${facts.length} memória(s) sobre você.`
      : "";

  const variants = [
    `[emotion:thinking] Entendi sobre "${topicSnippet}"${nameTag}! No Modo Local eu já salvo memórias ("lembra que..."), agenda ("tenho médico amanhã às 14h") e tarefas. Para conversa livre completa, cole uma chave grátis do Gemini ou Groq em Ajustes!`,
    `[emotion:happy] Anotei o que você disse sobre "${topicSnippet}"${nameTag}.${memoryHint} Se quiser guardar isso para sempre, diga "grava que..." ou conecte a chave grátis do Groq/Gemini no /pc para liberar meu cérebro completo!`,
    `[emotion:thinking] Interessante isso de "${topicSnippet}"${nameTag}! Quer que eu transforme em tarefa, coloque na agenda ou guarde na memória? Com a chave grátis do Gemini em Ajustes, consigo debater tudo em detalhes.`,
  ];

  return variants[turnCount % variants.length];
}
