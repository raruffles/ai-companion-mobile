import type {
  AvatarAppearanceConfig,
  AvatarEntry,
  AvatarVoiceProfile,
  CameraFraming,
  LanguageCode,
  PersonaId,
  StudioThemeId,
  VoiceFxMode,
  VrmaClipId,
} from "@/types/companion";
import { EDGE_VOICES, PERSONA_LIST } from "./personas";

export const DEFAULT_CUSTOM_VOICE_PROFILE: AvatarVoiceProfile = {
  fx: "none",
  rate: 1.0,
  pitch: "+0Hz",
  webSpeechPitch: 1.04,
  styleLabel: {
    "pt-BR": "Voz Natural Limpa",
    "en-US": "Clean Natural Voice",
  },
  greeting: {
    "pt-BR": "Oi! Avatar customizado carregado e pronto para conversar!",
    "en-US": "Hi! Custom avatar loaded and ready to talk!",
  },
};

export const BUILTIN_AVATARS: AvatarEntry[] = [
  {
    id: "nova",
    name: "Lyra",
    gender: "female",
    subtitle: {
      "pt-BR": "VRM 1.0 • Dress-Up Completo • Voz Thalita",
      "en-US": "VRM 1.0 • Full Dress-Up • Thalita Voice",
    },
    url: "/models/nova.vrm",
    license: "MIT / VRM 1.0 Permissive",
    vrmVersion: "1.0",
    sizeLabel: "10.3 MB",
    defaultVoicePt: "pt-BR-ThalitaMultilingualNeural",
    defaultVoiceEn: "en-US-AvaMultilingualNeural",
    accentHint: "#EC4899",
    voiceProfile: {
      fx: "none",
      rate: 1.0,
      pitch: "+0Hz",
      webSpeechPitch: 1.04,
      styleLabel: { "pt-BR": "Thalita (Doce BR)", "en-US": "Thalita Natural" },
      greeting: {
        "pt-BR": "Oi! Eu sou a Lyra. Pode escolher minhas roupas e conversar comigo quando quiser!",
        "en-US": "Hey! I'm Lyra. Pick my outfits and chat with me anytime!",
      },
    },
  },
  {
    id: "hikari",
    name: "Hikari",
    gender: "female",
    subtitle: {
      "pt-BR": "Anime Clássica • Dress-Up Completo • Voz Francisca",
      "en-US": "Classic Anime • Full Dress-Up • Francisca Voice",
    },
    url: "/models/hikari.vrm",
    license: "CC0 Public Domain",
    vrmVersion: "0.x",
    sizeLabel: "17.2 MB",
    defaultVoicePt: "pt-BR-FranciscaNeural",
    defaultVoiceEn: "en-US-EmmaMultilingualNeural",
    accentHint: "#F43F5E",
    voiceProfile: {
      fx: "none",
      rate: 0.99,
      pitch: "+0Hz",
      webSpeechPitch: 1.04,
      styleLabel: { "pt-BR": "Francisca (Suave BR)", "en-US": "Francisca Gentle" },
      greeting: {
        "pt-BR": "Olá! Eu sou a Hikari. Vamos escolher um look incrível hoje?",
        "en-US": "Hello! I'm Hikari. Ready to pick an awesome outfit today?",
      },
    },
  },
  {
    id: "kael",
    name: "Kael",
    gender: "male",
    subtitle: {
      "pt-BR": "Masculino • Dress-Up (Cueca Base) • Voz Antonio",
      "en-US": "Male • Dress-Up (Boxer Base) • Antonio Voice",
    },
    url: "/models/kael.vrm",
    license: "VRoid CC0 Sample",
    vrmVersion: "0.x",
    sizeLabel: "12.5 MB",
    defaultVoicePt: "pt-BR-AntonioNeural",
    defaultVoiceEn: "en-US-AndrewMultilingualNeural",
    accentHint: "#38BDF8",
    voiceProfile: {
      fx: "none",
      rate: 1.0,
      pitch: "+0Hz",
      webSpeechPitch: 0.95,
      styleLabel: { "pt-BR": "Antonio (Natural BR)", "en-US": "Andrew Natural" },
      greeting: {
        "pt-BR": "Fala! Kael na área, pronto para o seu dia e suas partidas.",
        "en-US": "Hey! Kael here, ready for your day and your matches.",
      },
    },
  },
  {
    id: "seedsan",
    name: "Seed-san",
    gender: "female",
    subtitle: {
      "pt-BR": "Mascote Anime • Acessórios 3D • Voz Ava",
      "en-US": "Anime Mascot • 3D Accessories • Ava Voice",
    },
    url: "/models/seedsan.vrm",
    license: "VRM Public License 1.0",
    vrmVersion: "0.x",
    sizeLabel: "10.2 MB",
    defaultVoicePt: "en-US-AvaMultilingualNeural",
    defaultVoiceEn: "en-US-AvaMultilingualNeural",
    accentHint: "#A855F7",
    voiceProfile: {
      fx: "none",
      rate: 1.0,
      pitch: "+0Hz",
      webSpeechPitch: 1.06,
      styleLabel: { "pt-BR": "Ava (Expressiva)", "en-US": "Ava Expressive" },
      greeting: {
        "pt-BR": "Oii! Seed-san aqui! Vamos deixar o seu dia incrível!",
        "en-US": "Hiii! Seed-san here! Let's make today awesome!",
      },
    },
  },
  {
    id: "botbunny",
    name: "BotBunny",
    gender: "female",
    subtitle: {
      "pt-BR": "Cyber Ultra-Leve (4.3MB) • Voz Emma",
      "en-US": "Ultra-Light Cyber (4.3MB) • Emma Voice",
    },
    url: "/models/botbunny.vrm",
    license: "CC0 Public Domain",
    vrmVersion: "0.x",
    sizeLabel: "4.3 MB",
    defaultVoicePt: "en-US-EmmaMultilingualNeural",
    defaultVoiceEn: "en-US-EmmaMultilingualNeural",
    accentHint: "#2DD4BF",
    voiceProfile: {
      fx: "none",
      rate: 1.02,
      pitch: "+0Hz",
      webSpeechPitch: 1.08,
      styleLabel: { "pt-BR": "Emma (Jovem & Leve)", "en-US": "Emma Bright" },
      greeting: {
        "pt-BR": "Oi! BotBunny online e super leve para o seu celular!",
        "en-US": "Hi! BotBunny online and lightweight for your phone!",
      },
    },
  },
  {
    id: "orion",
    name: "Orion",
    gender: "female",
    subtitle: {
      "pt-BR": "Android Leve (5.9MB) • Voz Vivienne",
      "en-US": "Light Android (5.9MB) • Vivienne Voice",
    },
    url: "/models/orion.vrm",
    license: "CC0 / Permissive Sample",
    vrmVersion: "0.x",
    sizeLabel: "5.9 MB",
    defaultVoicePt: "fr-FR-VivienneMultilingualNeural",
    defaultVoiceEn: "fr-FR-VivienneMultilingualNeural",
    accentHint: "#10B981",
    voiceProfile: {
      fx: "none",
      rate: 1.0,
      pitch: "+0Hz",
      webSpeechPitch: 1.02,
      styleLabel: { "pt-BR": "Vivienne (Elegante)", "en-US": "Vivienne Calm" },
      greeting: {
        "pt-BR": "Olá! Orion online e pronta para acompanhar o seu dia.",
        "en-US": "Hello! Orion online and ready for your day.",
      },
    },
  },
];

export const VOICE_FX_OPTIONS: Array<{
  id: VoiceFxMode;
  label: { "pt-BR": string; "en-US": string };
}> = [
  { id: "none", label: { "pt-BR": "Natural Estúdio (Limpa)", "en-US": "Clean Studio Natural" } },
  { id: "anime-bright", label: { "pt-BR": "Doce Brilhante", "en-US": "Bright Sweet" } },
  { id: "deep-tactical", label: { "pt-BR": "Grave Encorpada", "en-US": "Warm Deep" } },
  { id: "cyber-ai", label: { "pt-BR": "Holograma IA (Opcional)", "en-US": "Holo AI (Optional)" } },
  { id: "robot", label: { "pt-BR": "Robô / Vocoder (Opcional)", "en-US": "Robot / Vocoder (Opt.)" } },
  { id: "auto", label: { "pt-BR": "Automático", "en-US": "Auto" } },
];

export interface StudioThemePreset {
  id: StudioThemeId;
  label: { "pt-BR": string; "en-US": string };
  bgHex: number;
  cssBg: string;
  glowGradient: string;
  keyColor: number;
  fillSky: number;
  fillGround: number;
  defaultRim: string;
}

export const STUDIO_THEMES: Record<StudioThemeId, StudioThemePreset> = {
  obsidian: {
    id: "obsidian",
    label: { "pt-BR": "Obsidian", "en-US": "Obsidian" },
    bgHex: 0x06070a,
    cssBg: "#06070A",
    glowGradient: "radial-gradient(circle at 50% 28%, rgba(236,72,153,0.12), transparent 58%)",
    keyColor: 0xffffff,
    fillSky: 0xdbeafe,
    fillGround: 0x0b0f19,
    defaultRim: "#EC4899",
  },
  void: {
    id: "void",
    label: { "pt-BR": "Preto OLED", "en-US": "OLED Void" },
    bgHex: 0x000000,
    cssBg: "#000000",
    glowGradient: "none",
    keyColor: 0xf8fafc,
    fillSky: 0xcbd5e1,
    fillGround: 0x020617,
    defaultRim: "#38BDF8",
  },
  cyber: {
    id: "cyber",
    label: { "pt-BR": "Cyber Violet", "en-US": "Cyber Violet" },
    bgHex: 0x0a0718,
    cssBg: "#0A0718",
    glowGradient:
      "radial-gradient(circle at 50% 24%, rgba(168,85,247,0.20), rgba(236,72,153,0.10) 45%, transparent 70%)",
    keyColor: 0xf5f3ff,
    fillSky: 0xd8b4fe,
    fillGround: 0x0d0a1f,
    defaultRim: "#A855F7",
  },
  emerald: {
    id: "emerald",
    label: { "pt-BR": "Esmeralda Neon", "en-US": "Emerald Neon" },
    bgHex: 0x040b08,
    cssBg: "#040B08",
    glowGradient: "radial-gradient(circle at 50% 30%, rgba(16,185,129,0.18), transparent 60%)",
    keyColor: 0xecfdf5,
    fillSky: 0xa7f3d0,
    fillGround: 0x02120b,
    defaultRim: "#10B981",
  },
  sunset: {
    id: "sunset",
    label: { "pt-BR": "Rosa Sunset", "en-US": "Rose Sunset" },
    bgHex: 0x12080d,
    cssBg: "#12080D",
    glowGradient:
      "radial-gradient(circle at 50% 26%, rgba(244,114,182,0.18), rgba(245,158,11,0.08) 48%, transparent 72%)",
    keyColor: 0xfff1f2,
    fillSky: 0xfbcfe8,
    fillGround: 0x1c0d14,
    defaultRim: "#F472B6",
  },
  studio: {
    id: "studio",
    label: { "pt-BR": "Estúdio Clean", "en-US": "Clean Studio" },
    bgHex: 0x11151d,
    cssBg: "#11151D",
    glowGradient: "radial-gradient(circle at 50% 20%, rgba(226,232,240,0.12), transparent 62%)",
    keyColor: 0xffffff,
    fillSky: 0xf1f5f9,
    fillGround: 0x1e293b,
    defaultRim: "#E2E8F0",
  },
};

export const STUDIO_THEME_LIST: StudioThemePreset[] = Object.values(STUDIO_THEMES);

export const RIM_COLOR_PRESETS = [
  { id: "pink", hex: "#EC4899", label: "Pink" },
  { id: "cyan", hex: "#22D3EE", label: "Cyan" },
  { id: "violet", hex: "#A855F7", label: "Violet" },
  { id: "emerald", hex: "#10B981", label: "Emerald" },
  { id: "amber", hex: "#F59E0B", label: "Amber" },
  { id: "ice", hex: "#E2E8F0", label: "Ice" },
];

export const CAMERA_FRAMING_OPTIONS: Array<{
  id: CameraFraming;
  label: { "pt-BR": string; "en-US": string };
  hint: { "pt-BR": string; "en-US": string };
}> = [
  {
    id: "full-body",
    label: { "pt-BR": "Full Body", "en-US": "Full Body" },
    hint: { "pt-BR": "Corpo inteiro dos pés à cabeça", "en-US": "Head to toe standing view" },
  },
  {
    id: "medium",
    label: { "pt-BR": "Medium", "en-US": "Medium" },
    hint: { "pt-BR": "Plano médio da cintura para cima", "en-US": "Waist-up companion shot" },
  },
  {
    id: "closeup",
    label: { "pt-BR": "Close-up", "en-US": "Close-up" },
    hint: { "pt-BR": "Foco no rosto e expressões", "en-US": "Portrait face & lip-sync" },
  },
];

export const DEFAULT_APPEARANCE: AvatarAppearanceConfig = {
  cameraFraming: "full-body",
  studioTheme: "obsidian",
  rimColor: "#EC4899",
  lightIntensity: 1,
  avatarScale: 1,
  verticalOffset: 0,
  rotationYDeg: 0,
};

export const VRMA_CLIPS: Record<VrmaClipId, string> = {
  idle: "/animations/idle.vrma",
  talking: "/animations/talking.vrma",
  thinking: "/animations/thinking.vrma",
  relax: "/animations/relax.vrma",
  surprised: "/animations/surprised.vrma",
  clapping: "/animations/clapping.vrma",
};

export function resolveEffectiveVoiceFx(
  settingFx: VoiceFxMode,
  avatar: AvatarEntry | undefined,
): Exclude<VoiceFxMode, "auto"> {
  if (settingFx !== "auto") return settingFx;
  return avatar?.voiceProfile?.fx ?? "none";
}

export function pickRandomCombination(
  avatars: AvatarEntry[],
  language: LanguageCode,
  current?: { avatarId: string; personaId: PersonaId; ttsVoice: string },
): { avatarId: string; personaId: PersonaId; ttsVoice: string; studioTheme: StudioThemeId } {
  const poolAvatars =
    avatars.length > 1 && current
      ? avatars.filter((a) => a.id !== current.avatarId)
      : avatars;
  const avatar = poolAvatars[Math.floor(Math.random() * poolAvatars.length)] ?? avatars[0];

  const poolPersonas =
    PERSONA_LIST.length > 1 && current
      ? PERSONA_LIST.filter((p) => p.id !== current.personaId)
      : PERSONA_LIST;
  const persona = poolPersonas[Math.floor(Math.random() * poolPersonas.length)] ?? PERSONA_LIST[0];

  const voices = EDGE_VOICES[language];
  const voice = voices[Math.floor(Math.random() * voices.length)] ?? voices[0];

  const themes = STUDIO_THEME_LIST.filter((th) => th.id !== "void");
  const theme = themes[Math.floor(Math.random() * themes.length)] ?? STUDIO_THEMES.obsidian;

  return {
    avatarId: avatar.id,
    personaId: persona.id,
    ttsVoice: avatar
      ? language === "pt-BR"
        ? avatar.defaultVoicePt
        : avatar.defaultVoiceEn
      : voice.id,
    studioTheme: theme.id,
  };
}
