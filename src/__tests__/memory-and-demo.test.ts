import { describe, expect, it, vi } from "vitest";
import { BUILTIN_AVATARS, pickRandomCombination } from "@/lib/avatars";
import { decideDemoResponse } from "@/lib/demo-brain";
import { buildPromptContext } from "@/lib/memory-summarizer";
import { DEFAULT_SETTINGS, loadSettings } from "@/lib/storage";
import { TTSQueueManager } from "@/lib/tts-queue";
import type { AudioLipSyncAnalyzer } from "@/lib/lip-sync";
import type { AgendaEvent, ChatMessage, CompanionTask, MemoryFact } from "@/types/companion";

describe("decideDemoResponse", () => {
  it("triggers weather tool for weather questions", () => {
    const res = decideDemoResponse("Como está o clima em Curitiba?", "sarcastic", "pt-BR");
    expect(res.toolCall?.name).toBe("get_weather");
    expect(res.toolCall?.arguments.city).toContain("Curitiba");
  });

  it("triggers timer tool with parsed seconds", () => {
    const res = decideDemoResponse("Inicia um timer de 2 minutos", "jarvis", "pt-BR");
    expect(res.toolCall?.name).toBe("manage_timer");
    expect(res.toolCall?.arguments.seconds).toBe(120);
  });

  it("formats weather tool output with emotion tag", () => {
    const res = decideDemoResponse("clima", "sarcastic", "pt-BR", [
      {
        name: "get_weather",
        args: { city: "São Paulo" },
        result: JSON.stringify({
          found: true,
          city: "São Paulo",
          temperatureC: 24,
          feelsLikeC: 25,
          condition: "céu limpo",
        }),
      },
    ]);
    expect(res.text).toContain("[emotion:sarcastic]");
    expect(res.text).toContain("24°C");
  });
});

describe("buildPromptContext", () => {
  it("injects long-term memories and compacts older turns", () => {
    const memories: MemoryFact[] = [
      {
        id: "1",
        fact: "Usuário prefere respostas curtas",
        category: "preference",
        createdAt: 1,
        updatedAt: 1,
      },
    ];
    const msgs: ChatMessage[] = Array.from({ length: 18 }, (_, i) => ({
      id: String(i),
      role: i % 2 === 0 ? "user" : "assistant",
      content: `Mensagem ${i}`,
      createdAt: i,
    }));

    const ctx = buildPromptContext(msgs, memories, "pt-BR", 10);
    expect(ctx.recentMessages).toHaveLength(10);
    expect(ctx.memorySummary).toContain("Usuário prefere respostas curtas");
    expect(ctx.memorySummary).toContain("Resumo da sessão anterior");
  });
});

describe("pickRandomCombination", () => {
  it("rotates away from current avatar and persona when alternatives exist", () => {
    const pick = pickRandomCombination(BUILTIN_AVATARS, "pt-BR", {
      avatarId: "nova",
      personaId: "sarcastic",
      ttsVoice: "pt-BR-FranciscaNeural",
    });
    expect(pick.avatarId).not.toBe("nova");
    expect(pick.personaId).not.toBe("sarcastic");
    expect(pick.ttsVoice).toMatch(/(^pt-BR-|MultilingualNeural$)/);
  });
});

describe("Phase 16: Rain Default OFF, Smart Memory/Agenda & Non-Stuttering TTS Turn Lock", () => {
  it("keeps rain ambient sound OFF by default and resets persisted rain on fresh load", () => {
    expect(DEFAULT_SETTINGS.ambientSound).toBe("off");

    const store = new Map<string, string>();
    const prevWindow = globalThis.window;
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        innerWidth: 1440,
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => {
            store.set(k, v);
          },
        },
      },
    });
    try {
      store.set(
        "kora_companion_settings_v1",
        JSON.stringify({ ...DEFAULT_SETTINGS, ambientSound: "rain", settingsVersion: 6 }),
      );
      const loaded = loadSettings();
      expect(loaded.ambientSound).toBe("off");
    } finally {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: prevWindow,
      });
    }
  });

  it("saves & recalls long-term memory, schedules natural agenda, avoids weather false positives, and varies fallback", () => {
    const saveMem = decideDemoResponse(
      "Lembra que eu trabalho com desenvolvimento web",
      "openbot",
      "pt-BR",
    );
    expect(saveMem.toolCall?.name).toBe("save_memory");
    expect(String(saveMem.toolCall?.arguments.fact)).toContain("trabalho com desenvolvimento web");

    const memorySummary =
      "Memória de longo prazo sobre o usuário:\n- [profile] Usuário se chama Raphael\n- [preference] Preferência do usuário: gosta de café";

    const recallName = decideDemoResponse(
      "Qual é o meu nome?",
      "openbot",
      "pt-BR",
      undefined,
      memorySummary,
    );
    expect(recallName.toolCall).toBeUndefined();
    expect(recallName.text).toContain("Raphael");

    const recallAll = decideDemoResponse(
      "O que você lembra de mim?",
      "openbot",
      "pt-BR",
      undefined,
      memorySummary,
    );
    expect(recallAll.toolCall).toBeUndefined();
    expect(recallAll.text).toContain("Raphael");
    expect(recallAll.text).toContain("café");

    const naturalAgenda = decideDemoResponse(
      "Tenho médico quarta às 10 horas",
      "openbot",
      "pt-BR",
    );
    expect(naturalAgenda.toolCall?.name).toBe("manage_agenda");
    expect(naturalAgenda.toolCall?.arguments.action).toBe("add");
    expect(naturalAgenda.toolCall?.arguments.time).toBe("10:00");
    expect(String(naturalAgenda.toolCall?.arguments.title).toLowerCase()).toContain("médico");

    // Must NOT hijack everyday "tempo" phrases as weather OR bogus agenda events
    const noWeather = decideDemoResponse("Não tenho tempo livre hoje", "openbot", "pt-BR");
    expect(noWeather.toolCall).toBeUndefined();

    // Must NOT hijack "Abrir agenda" or "Marca um timer de 5 minutos" as agenda creation
    const openAgenda = decideDemoResponse("Abrir agenda", "openbot", "pt-BR");
    expect(openAgenda.toolCall?.name).toBe("control_companion");
    expect(openAgenda.toolCall?.arguments.openPanel).toBe("agent");

    const markTimer = decideDemoResponse("Marca um timer de 5 minutos", "openbot", "pt-BR");
    expect(markTimer.toolCall?.name).toBe("manage_timer");
    expect(markTimer.toolCall?.arguments.seconds).toBe(300);

    // Must NOT save questions like "Qual é o meu aniversário?" as memory facts
    const questionNotSaved = decideDemoResponse("Qual é o meu aniversário?", "openbot", "pt-BR");
    expect(questionNotSaved.toolCall).toBeUndefined();

    // Fallback replies must NOT repeat the same static canned string across turns
    const replyA = decideDemoResponse(
      "Que legal esse projeto novo",
      "openbot",
      "pt-BR",
      undefined,
      memorySummary,
      [{ role: "user", content: "a" }],
    );
    const replyB = decideDemoResponse(
      "Que legal esse projeto novo",
      "openbot",
      "pt-BR",
      undefined,
      memorySummary,
      [
        { role: "user", content: "a" },
        { role: "assistant", content: "b" },
      ],
    );
    expect(replyA.text).not.toBe(replyB.text);
    expect(replyA.text).toContain("Raphael");
  });

  it("injects saved agenda events and pending tasks into prompt context", () => {
    const agendaEvents: AgendaEvent[] = [
      {
        id: "ag-1",
        title: "Dentista",
        date: "2026-12-01",
        time: "15:00",
        reminded: false,
        createdAt: 1,
        updatedAt: 1,
      },
    ];
    const tasks: CompanionTask[] = [
      {
        id: "tk-1",
        title: "Pagar internet",
        priority: "high",
        category: "personal",
        dueTime: "18:00",
        done: false,
        createdAt: 1,
        updatedAt: 1,
      },
    ];
    const ctx = buildPromptContext([], [], "pt-BR", 10, { agendaEvents, tasks });
    expect(ctx.memorySummary).toContain("Dentista");
    expect(ctx.memorySummary).toContain("Pagar internet");
  });

  it("holds TTS speaking state smoothly across multi-chunk beginTurn/endTurn without mid-reply drop", async () => {
    const speakingEvents: boolean[] = [];
    const fakeAnalyzer = {
      isMuted: () => false,
      setSyntheticSpeech: vi.fn(),
      getVolume: () => 0.9,
      playCharacterCue: vi.fn(),
    } as unknown as AudioLipSyncAnalyzer;

    const tts = new TTSQueueManager(fakeAnalyzer, (speaking) => {
      speakingEvents.push(speaking);
    });

    const opts = {
      provider: "webspeech" as const,
      voice: "pt-BR-ThalitaMultilingualNeural",
      language: "pt-BR" as const,
      rate: 1,
      pitch: "+0Hz",
      volume: 0.9,
      muted: false,
    };

    tts.beginTurn();
    tts.enqueue("Primeira frase da resposta.", opts);
    // Simulate a brief LLM streaming gap before the second sentence arrives
    await new Promise((r) => setTimeout(r, 40));
    tts.enqueue("Segunda frase da resposta.", opts);
    tts.endTurn();
    await tts.waitUntilIdle();

    // Must emit exactly ONE speaking=true at start and ONE speaking=false at end (no mid-reply drop!)
    expect(speakingEvents).toEqual([true, false]);
  });
});
