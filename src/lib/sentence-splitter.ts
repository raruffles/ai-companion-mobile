const ABBREVIATIONS = [
  "sr.",
  "sra.",
  "dr.",
  "dra.",
  "prof.",
  "mr.",
  "mrs.",
  "ms.",
  "vs.",
  "etc.",
  "ex.",
  "e.g.",
  "i.e.",
];

const SENTENCE_END_REGEX = /([.!?。！？]+|\n+)(?=\s|$)/g;

/**
 * Strips markdown formatting and symbols so TTS engines read natural prose
 * instead of pronouncing asterisks, backticks, or raw URLs.
 */
export function sanitizeTextForSpeech(text: string): string {
  return text
    .replace(/\[emotion:[^\]]+\]/gi, "")
    .replace(/\[action:[^\]]+\]/gi, "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[*_~#>]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function endsWithAbbreviation(segment: string): boolean {
  const lower = segment.trim().toLowerCase();
  return ABBREVIATIONS.some((abbr) => lower.endsWith(abbr));
}

/**
 * Incremental sentence splitter inspired by Open-LLM-VTuber's pipeline:
 * emits complete sentences during token streaming so TTS begins immediately.
 */
export class StreamingSentenceSplitter {
  private buffer = "";
  private minChars: number;

  constructor(minChars = 16) {
    this.minChars = minChars;
  }

  public push(chunk: string): string[] {
    this.buffer += chunk;
    const completed: string[] = [];

    let match: RegExpExecArray | null;
    SENTENCE_END_REGEX.lastIndex = 0;

    while ((match = SENTENCE_END_REGEX.exec(this.buffer)) !== null) {
      const endIndex = match.index + match[0].length;
      const candidate = this.buffer.slice(0, endIndex).trim();

      if (candidate.length < this.minChars && !candidate.includes("\n")) {
        continue;
      }
      if (endsWithAbbreviation(candidate)) {
        continue;
      }

      const clean = sanitizeTextForSpeech(candidate);
      if (clean.length > 0) {
        completed.push(clean);
      }

      this.buffer = this.buffer.slice(endIndex);
      SENTENCE_END_REGEX.lastIndex = 0;
    }

    return completed;
  }

  public flush(): string | null {
    const clean = sanitizeTextForSpeech(this.buffer);
    this.buffer = "";
    return clean.length > 0 ? clean : null;
  }

  public reset(): void {
    this.buffer = "";
  }
}
