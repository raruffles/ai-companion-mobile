import { describe, expect, it } from "vitest";
import { sanitizeTextForSpeech, StreamingSentenceSplitter } from "@/lib/sentence-splitter";

describe("sanitizeTextForSpeech", () => {
  it("removes markdown syntax, URLs, and emotion tags", () => {
    const clean = sanitizeTextForSpeech(
      "[emotion:happy] **Olha isso**: `npm run build` em https://example.com [link](https://foo.bar)",
    );
    expect(clean).toBe("Olha isso : npm run build em link");
  });
});

describe("StreamingSentenceSplitter", () => {
  it("splits complete sentences and preserves abbreviations", () => {
    const splitter = new StreamingSentenceSplitter(10);
    const out1 = splitter.push("O Dr. Silva chegou cedo hoje. ");
    const out2 = splitter.push("Tudo pronto para testar! ");
    const rest = splitter.flush();

    expect(out1).toEqual(["O Dr. Silva chegou cedo hoje."]);
    expect(out2).toEqual(["Tudo pronto para testar!"]);
    expect(rest).toBeNull();
  });

  it("flushes trailing sentence without terminal punctuation", () => {
    const splitter = new StreamingSentenceSplitter(12);
    expect(splitter.push("Frase incompleta ainda")).toEqual([]);
    expect(splitter.flush()).toBe("Frase incompleta ainda");
  });
});
