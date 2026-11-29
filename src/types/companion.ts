export type CompanionState = "idle" | "listening" | "thinking" | "talking";

export type EmotionTag =
  | "neutral"
  | "happy"
  | "sarcastic"
  | "thinking"
  | "surprised"
  | "sad"
  | "angry"
  | "relaxed";

export type VrmaClipId =
  | "idle"
  | "talking"
  | "thinking"
  | "relax"
  | "surprised"
  | "clapping";

export type LanguageCode = "pt-BR" | "en-US";

export type PersonaId = "sarcastic" | "jarvis" | "zen";

export type LLMProviderId = "demo" | "groq" | "openrouter" | "gemini" | "ollama";

export type TTSProviderId = "edge" | "webspeech" | "kokoro";

export type STTProviderId = "webspeech" | "groq-whisper";

export interface AvatarEntry {
  id: string;
  name: string;
  subtitle: {
    "pt-BR": string;
    "en-US": string;
  };
  url: string;
  license: string;
  vrmVersion: "1.0" | "0.x" | "custom";
  sizeLabel: string;
  defaultVoicePt: string;
  defaultVoiceEn: string;
  accentHint: string;
  isCustom?: boolean;
}

export interface PersonaPreset {
  id: PersonaId;
  name: string;
  archetype: {
    "pt-BR": string;
    "en-US": string;
  };
  tagline: {
    "pt-BR": string;
    "en-US": string;
  };
  defaultEmotion: EmotionTag;
  voicePt: string;
  voiceEn: string;
  speechRate: number;
  speechPitch: string;
  systemPrompt: {
    "pt-BR": string;
    "en-US": string;
  };
}

export interface HologramConfig {
  enabled: boolean;
  hudHidden: boolean;
  flipH: boolean;
  flipV: boolean;
  rotationDeg: 0 | 90 | 180 | 270;
  scale: number;
  offsetX: number;
  offsetY: number;
}

export interface CompanionSettings {
  language: LanguageCode;
  avatarId: string;
  personaId: PersonaId;
  llmProvider: LLMProviderId;
  llmModel: string;
  apiKeys: {
    groq: string;
    openrouter: string;
    gemini: string;
  };
  ollamaBaseUrl: string;
  ttsProvider: TTSProviderId;
  ttsVoice: string;
  kokoroUrl: string;
  sttProvider: STTProviderId;
  continuousListening: boolean;
  musicReactive: boolean;
  showSubtitles: boolean;
  lowPowerGraphics: boolean;
}

export interface ToolInvocationRecord {
  name: string;
  args: Record<string, unknown>;
  result: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  emotion?: EmotionTag;
  action?: VrmaClipId;
  toolsUsed?: ToolInvocationRecord[];
  createdAt: number;
}

export interface MemoryFact {
  id: string;
  fact: string;
  category: "preference" | "profile" | "goal" | "context";
  createdAt: number;
  updatedAt: number;
}

export interface CompanionNote {
  id: string;
  text: string;
  done: boolean;
  createdAt: number;
}

export interface CompanionTimer {
  id: string;
  label: string;
  targetAt: number;
  durationSeconds: number;
  triggered: boolean;
  createdAt: number;
}
