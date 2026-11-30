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

export type PersonaId = "openbot" | "razer" | "sarcastic" | "jarvis" | "zen";

export type LLMProviderId = "demo" | "groq" | "openrouter" | "gemini" | "ollama";

export type TTSProviderId = "edge" | "webspeech" | "kokoro";

export type STTProviderId = "webspeech" | "groq-whisper";

export type CameraFraming = "full-body" | "medium" | "closeup";

export type VoiceFxMode =
  | "auto"
  | "none"
  | "anime-bright"
  | "cyber-ai"
  | "robot"
  | "deep-tactical";

export type AmbientSoundId = "off" | "rain" | "cyber-focus";

export type PresenceTrackingMode = "camera" | "sensors" | "off";

export type IdleActivity =
  | "entering"
  | "present"
  | "roaming"
  | "stretching"
  | "curious"
  | "sleeping";

export type IdleActionCommand =
  | "wake"
  | "sleep"
  | "roam"
  | "stretch"
  | "wave"
  | "orb-on"
  | "orb-off";

export type OutfitPresetId =
  | "original"
  | "razer-cyber"
  | "gatebox-neon"
  | "stealth-violet"
  | "sakura-gold"
  | "custom";

export interface WardrobeConfig {
  preset: OutfitPresetId;
  topColor: string;
  bottomColor: string;
  shoesColor: string;
  hairColor: string;
  accentColor: string;
  neonGlow: number;
  catHeadset: boolean;
  cyberVisor: boolean;
  holoCubes: boolean;
  capsuleFrame: boolean;
  orbMode: boolean;
  hiddenMeshes: string[];
}

export interface IdleLifeConfig {
  enabled: boolean;
  sleepAfterSec: number;
  trackingMode: PresenceTrackingMode;
  trackingStrength: number;
}

export type StudioThemeId =
  | "obsidian"
  | "void"
  | "cyber"
  | "sunset"
  | "emerald"
  | "studio";

export type CompanionPanelId =
  | "none"
  | "avatars"
  | "settings"
  | "chat"
  | "agent"
  | "sync"
  | "hologram";

export interface AvatarVoiceProfile {
  fx: Exclude<VoiceFxMode, "auto">;
  rate: number;
  pitch: string;
  webSpeechPitch: number;
  styleLabel: {
    "pt-BR": string;
    "en-US": string;
  };
  greeting: {
    "pt-BR": string;
    "en-US": string;
  };
}

export interface AvatarAppearanceConfig {
  cameraFraming: CameraFraming;
  studioTheme: StudioThemeId;
  rimColor: string;
  lightIntensity: number;
  avatarScale: number;
  verticalOffset: number;
  rotationYDeg: number;
}

export interface SyncConfig {
  enabled: boolean;
  roomCode: string;
  deviceId: string;
  deviceLabel: string;
  deviceType: "mobile" | "pc";
  customSyncUrl: string;
  syncAppearance: boolean;
  openBotWebhookUrl: string;
}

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
  voiceProfile: AvatarVoiceProfile;
  isCustom?: boolean;
  isRemoteUrl?: boolean;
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
  voiceFx: VoiceFxMode;
  masterVolume: number;
  muted: boolean;
  screenBrightness: number;
  ambientSound: AmbientSoundId;
  gamingMode: boolean;
  kokoroUrl: string;
  sttProvider: STTProviderId;
  alwaysOnVoice: boolean;
  continuousListening: boolean;
  musicReactive: boolean;
  showSubtitles: boolean;
  lowPowerGraphics: boolean;
  autoFullscreen: boolean;
  appearance: AvatarAppearanceConfig;
  wardrobe: WardrobeConfig;
  idleLife: IdleLifeConfig;
  sync: SyncConfig;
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
  originDevice?: string;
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

export interface CompanionTask {
  id: string;
  title: string;
  priority: "low" | "medium" | "high";
  category: "work" | "personal" | "health" | "errand";
  dueTime?: string;
  done: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface AgendaEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  notes?: string;
  reminded: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface CompanionControlCommand {
  cameraFraming?: CameraFraming;
  avatarId?: string;
  personaId?: PersonaId;
  studioTheme?: StudioThemeId;
  rimColor?: string;
  openPanel?: CompanionPanelId;
  alwaysOnVoice?: boolean;
  fullscreen?: boolean;
  hideOverlay?: boolean;
  triggerAction?: VrmaClipId;
  volumeSet?: number;
  volumeDelta?: number;
  muted?: boolean;
  brightnessSet?: number;
  brightnessDelta?: number;
  voiceFx?: VoiceFxMode;
  ttsVoice?: string;
  ttsProvider?: TTSProviderId;
  ambientSound?: AmbientSoundId;
  gamingMode?: boolean;
  wardrobePreset?: OutfitPresetId;
  wardrobePatch?: Partial<WardrobeConfig>;
  idleAction?: IdleActionCommand;
  trackingMode?: PresenceTrackingMode;
  idleLifeEnabled?: boolean;
  sleepAfterSec?: number;
}

export interface DeviceActionRequest {
  action:
    | "whatsapp"
    | "maps"
    | "youtube"
    | "spotify"
    | "email"
    | "phone"
    | "clipboard"
    | "share"
    | "send_to_pc";
  query?: string;
  target?: string;
  text?: string;
}

export interface SyncDevicePresence {
  deviceId: string;
  label: string;
  deviceType: "mobile" | "pc";
  lastSeenAt: number;
}

export interface SyncRemoteCommand {
  id: string;
  fromDeviceId: string;
  fromLabel: string;
  kind:
    | "speak"
    | "prompt"
    | "set-framing"
    | "set-avatar"
    | "control"
    | "open-url"
    | "clipboard";
  payload: string;
  createdAt: number;
}

export interface SyncSnapshotPayload {
  messages: ChatMessage[];
  memories: MemoryFact[];
  notes: CompanionNote[];
  tasks: CompanionTask[];
  agendaEvents: AgendaEvent[];
  timers: CompanionTimer[];
  appearance?: {
    avatarId: string;
    personaId: PersonaId;
    ttsVoice?: string;
    ttsProvider?: TTSProviderId;
    voiceFx?: VoiceFxMode;
    masterVolume?: number;
    muted?: boolean;
    screenBrightness?: number;
    ambientSound?: AmbientSoundId;
    gamingMode?: boolean;
    appearance: AvatarAppearanceConfig;
    wardrobe?: WardrobeConfig;
    idleLife?: IdleLifeConfig;
  };
  liveStatus?: {
    state: CompanionState;
    idleActivity: IdleActivity;
    trackingSource?: string;
    detectedMeshes?: string[];
  };
  updatedAt: number;
}
