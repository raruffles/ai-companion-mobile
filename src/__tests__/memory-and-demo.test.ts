import { describe, expect, it } from "vitest";
import { BUILTIN_AVATARS, pickRandomCombination } from "@/lib/avatars";
import { decideDemoResponse } from "@/lib/demo-brain";
import { buildPromptContext } from "@/lib/memory-summarizer";
import type { ChatMessage, MemoryFact } from "@/types/companion";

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
