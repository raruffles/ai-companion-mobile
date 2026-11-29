import type { EmotionTag, VrmaClipId } from "@/types/companion";

const VALID_EMOTIONS = new Set<EmotionTag>([
  "neutral",
  "happy",
  "sarcastic",
  "thinking",
  "surprised",
  "sad",
  "angry",
  "relaxed",
]);

const VALID_ACTIONS = new Set<VrmaClipId>([
  "idle",
  "talking",
  "thinking",
  "relax",
  "surprised",
  "clapping",
]);

const EMOTION_ALIASES: Record<string, EmotionTag> = {
  smug: "sarcastic",
  playful: "sarcastic",
  joy: "happy",
  excited: "happy",
  calm: "relaxed",
  fun: "relaxed",
  sorrow: "sad",
};

const EMOTION_TAG_REGEX = /\[emotion:([a-zA-Z_-]+)\]/gi;
const ACTION_TAG_REGEX = /\[action:([a-zA-Z_-]+)\]/gi;

export interface ParsedCompanionOutput {
  cleanText: string;
  emotion: EmotionTag;
  action?: VrmaClipId;
  hasExplicitEmotion: boolean;
}

/**
 * Extracts `[emotion:...]` and `[action:...]` markers from LLM output
 * while returning clean spoken/display text.
 */
export function parseEmotionOutput(
  rawText: string,
  fallbackEmotion: EmotionTag = "neutral",
): ParsedCompanionOutput {
  let detectedEmotion: EmotionTag = fallbackEmotion;
  let hasExplicitEmotion = false;
  let detectedAction: VrmaClipId | undefined;

  let cleaned = rawText.replace(EMOTION_TAG_REGEX, (_, rawTag: string) => {
    const normalized = rawTag.toLowerCase().trim();
    if (VALID_EMOTIONS.has(normalized as EmotionTag)) {
      detectedEmotion = normalized as EmotionTag;
      hasExplicitEmotion = true;
    } else if (normalized in EMOTION_ALIASES) {
      detectedEmotion = EMOTION_ALIASES[normalized];
      hasExplicitEmotion = true;
    }
    return "";
  });

  cleaned = cleaned.replace(ACTION_TAG_REGEX, (_, rawAction: string) => {
    const normalized = rawAction.toLowerCase().trim() as VrmaClipId;
    if (VALID_ACTIONS.has(normalized)) {
      detectedAction = normalized;
    }
    return "";
  });

  // Clean leading punctuation or excess whitespace left after stripping tags
  cleaned = cleaned.replace(/^\s*[,.\-:;]+\s*/, "").replace(/\s{2,}/g, " ").trim();

  return {
    cleanText: cleaned,
    emotion: detectedEmotion,
    action: detectedAction,
    hasExplicitEmotion,
  };
}

/**
 * Stateful streaming parser that strips `[emotion:...]` / `[action:...]` tags
 * even if a tag is split across chunk boundaries (`[emo` + `tion:happy]`).
 */
export class StreamingEmotionParser {
  private buffer = "";
  private currentEmotion: EmotionTag;
  private currentAction?: VrmaClipId;
  private onEmotion?: (emotion: EmotionTag) => void;
  private onAction?: (action: VrmaClipId) => void;

  constructor(
    initialEmotion: EmotionTag = "neutral",
    callbacks?: {
      onEmotion?: (emotion: EmotionTag) => void;
      onAction?: (action: VrmaClipId) => void;
    },
  ) {
    this.currentEmotion = initialEmotion;
    this.onEmotion = callbacks?.onEmotion;
    this.onAction = callbacks?.onAction;
  }

  public push(chunk: string): string {
    this.buffer += chunk;
    let output = "";

    while (this.buffer.length > 0) {
      const openIdx = this.buffer.indexOf("[");
      if (openIdx === -1) {
        output += this.buffer;
        this.buffer = "";
        break;
      }

      if (openIdx > 0) {
        output += this.buffer.slice(0, openIdx);
        this.buffer = this.buffer.slice(openIdx);
      }

      const closeIdx = this.buffer.indexOf("]");
      if (closeIdx === -1) {
        // Wait for closing bracket unless buffer looks like normal prose
        if (this.buffer.length > 32) {
          output += this.buffer[0];
          this.buffer = this.buffer.slice(1);
          continue;
        }
        break;
      }

      const candidate = this.buffer.slice(0, closeIdx + 1);
      const parsed = parseEmotionOutput(candidate, this.currentEmotion);

      if (parsed.hasExplicitEmotion || parsed.action) {
        if (parsed.hasExplicitEmotion) {
          this.currentEmotion = parsed.emotion;
          this.onEmotion?.(parsed.emotion);
        }
        if (parsed.action) {
          this.currentAction = parsed.action;
          this.onAction?.(parsed.action);
        }
        this.buffer = this.buffer.slice(closeIdx + 1);
      } else {
        // Regular bracketed text, emit literally
        output += candidate;
        this.buffer = this.buffer.slice(closeIdx + 1);
      }
    }

    return output;
  }

  public flush(): {
    trailingText: string;
    emotion: EmotionTag;
    action?: VrmaClipId;
  } {
    const parsed = parseEmotionOutput(this.buffer, this.currentEmotion);
    this.buffer = "";
    if (parsed.hasExplicitEmotion) {
      this.currentEmotion = parsed.emotion;
      this.onEmotion?.(parsed.emotion);
    }
    if (parsed.action) {
      this.currentAction = parsed.action;
      this.onAction?.(parsed.action);
    }
    return {
      trailingText: parsed.cleanText,
      emotion: this.currentEmotion,
      action: this.currentAction,
    };
  }
}
