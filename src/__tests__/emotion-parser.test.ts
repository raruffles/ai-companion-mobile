import { describe, expect, it } from "vitest";
import { parseEmotionOutput, StreamingEmotionParser } from "@/lib/emotion-parser";

describe("parseEmotionOutput", () => {
  it("extracts emotion and action tags and cleans spoken prose", () => {
    const res = parseEmotionOutput(
      "[emotion:happy] [action:clapping] Bom trabalho hoje!",
    );
    expect(res.emotion).toBe("happy");
    expect(res.action).toBe("clapping");
    expect(res.cleanText).toBe("Bom trabalho hoje!");
    expect(res.hasExplicitEmotion).toBe(true);
  });

  it("maps aliases like smug and excited to canonical emotions", () => {
    expect(parseEmotionOutput("[emotion:smug] Fácil.").emotion).toBe("sarcastic");
    expect(parseEmotionOutput("[emotion:excited] Bora!").emotion).toBe("happy");
  });

  it("falls back gracefully when no emotion tag exists", () => {
    const res = parseEmotionOutput("Sem tag explícita.", "relaxed");
    expect(res.emotion).toBe("relaxed");
    expect(res.hasExplicitEmotion).toBe(false);
    expect(res.cleanText).toBe("Sem tag explícita.");
  });
});

describe("StreamingEmotionParser", () => {
  it("strips split emotion tags across chunk boundaries", () => {
    const emotions: string[] = [];
    const actions: string[] = [];
    const parser = new StreamingEmotionParser("neutral", {
      onEmotion: (e) => emotions.push(e),
      onAction: (a) => actions.push(a),
    });

    const c1 = parser.push("[emo");
    const c2 = parser.push("tion:sarcastic] ");
    const c3 = parser.push("[action:surpri");
    const c4 = parser.push("sed] Uau [100%] funciona!");
    const flushed = parser.flush();

    expect(emotions).toEqual(["sarcastic"]);
    expect(actions).toEqual(["surprised"]);
    const joined = (c1 + c2 + c3 + c4 + flushed.trailingText).trim();
    expect(joined).toBe("Uau [100%] funciona!");
  });
});
