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
  fx: "anime-bright",
  rate: 1.03,
  pitch: "+4Hz",
  webSpeechPitch: 1.08,
  styleLabel: {
    "pt-BR": "Voz Anime Clara",
    "en-US": "Clear Anime Voice",
  },
  greeting: {
    "pt-BR": "Avatar customizado carregado e pronto para conversar!",
    "en-US": "Custom avatar loaded and ready to talk!",
  },
};

export const BUILTIN_AVATARS: AvatarEntry[] = [
  {
    id: "nova",
    name: "Nova",
    subtitle: {
      "pt-BR": "VRM 1.0 • Voz Anime Expressiva",
      "en-US": "VRM 1.0 • Expressive Anime Voice",
    },
    url: "/models/nova.vrm",
    license: "MIT / VRM 1.0 Permissive",
    vrmVersion: "1.0",
    sizeLabel: "10.3 MB",
    defaultVoicePt: "pt-BR-ThalitaMultilingualNeural",
    defaultVoiceEn: "en-US-AvaNeural",
    accentHint: "#22D3EE",
    voiceProfile: {
      fx: "anime-bright",
      rate: 1.05,
      pitch: "+5Hz",
      webSpeechPitch: 1.12,
      styleLabel: { "pt-BR": "Anime Expressiva", "en-US": "Bright Anime" },
      greeting: {
        "pt-BR": "Oi! Eu sou a Nova. Pode falar comigo quando quiser!",
        "en-US": "Hey! I'm Nova, ready whenever you need me!",
      },
    },
  },
  {
    id: "botbunny",
    name: "BotBunny",
    subtitle: {
      "pt-BR": "Robô Cyber CC0 • Voz de Robô Sintetizada",
      "en-US": "Cyber Robot CC0 • Synthesized Robot Voice",
    },
    url: "/models/botbunny.vrm",
    license: "CC0 Public Domain",
    vrmVersion: "0.x",
    sizeLabel: "4.3 MB",
    defaultVoicePt: "pt-BR-AntonioNeural",
    defaultVoiceEn: "en-US-AndrewNeural",
    accentHint: "#2DD4BF",
    voiceProfile: {
      fx: "robot",
      rate: 1.08,
      pitch: "+12Hz",
      webSpeechPitch: 0.72,
      styleLabel: { "pt-BR": "Voz de Robô", "en-US": "Robot Vocoder" },
      greeting: {
        "pt-BR": "Bip bop! BotBunny online em modo robô. Sistemas prontos!",
        "en-US": "Beep boop! BotBunny online in robot voice mode. All systems ready!",
      },
    },
  },
  {
    id: "orion",
    name: "Orion",
    subtitle: {
      "pt-BR": "Android Sci-Fi • Voz Cyber IA (Razer)",
      "en-US": "Sci-Fi Android • Cyber AI Voice",
    },
    url: "/models/orion.vrm",
    license: "CC0 / Permissive Sample",
    vrmVersion: "0.x",
    sizeLabel: "5.9 MB",
    defaultVoicePt: "pt-BR-AntonioNeural",
    defaultVoiceEn: "en-US-AndrewNeural",
    accentHint: "#10B981",
    voiceProfile: {
      fx: "cyber-ai",
      rate: 1.02,
      pitch: "-8Hz",
      webSpeechPitch: 0.84,
      styleLabel: { "pt-BR": "Cyber IA Android", "en-US": "Cyber AI Android" },
      greeting: {
        "pt-BR": "Orion online. Protocolo tático cyber ativado.",
        "en-US": "Orion online. Tactical cyber AI protocol engaged.",
      },
    },
  },
  {
    id: "kael",
    name: "Kael",
    subtitle: {
      "pt-BR": "Techwear Gamer • Voz Tática Grave",
      "en-US": "Techwear Gamer • Deep Tactical Voice",
    },
    url: "/models/kael.vrm",
    license: "VRoid CC0 Sample",
    vrmVersion: "0.x",
    sizeLabel: "12.5 MB",
    defaultVoicePt: "pt-BR-AntonioNeural",
    defaultVoiceEn: "en-US-AndrewNeural",
    accentHint: "#38BDF8",
    voiceProfile: {
      fx: "deep-tactical",
      rate: 1.04,
      pitch: "-4Hz",
      webSpeechPitch: 0.9,
      styleLabel: { "pt-BR": "Gamer Tático", "en-US": "Deep Tactical" },
      greeting: {
        "pt-BR": "Kael na área! Bora dominar o jogo e organizar o dia.",
        "en-US": "Kael online! Ready to crush your matches and daily goals.",
      },
    },
  },
  {
    id: "seedsan",
    name: "Seed-san",
    subtitle: {
      "pt-BR": "Mascote VRM • Voz Anime Energética",
      "en-US": "VRM Mascot • Energetic Anime Voice",
    },
    url: "/models/seedsan.vrm",
    license: "VRM Public License 1.0",
    vrmVersion: "0.x",
    sizeLabel: "10.2 MB",
    defaultVoicePt: "pt-BR-FranciscaNeural",
    defaultVoiceEn: "en-US-EmmaNeural",
    accentHint: "#A855F7",
    voiceProfile: {
      fx: "anime-bright",
      rate: 1.09,
      pitch: "+14Hz",
      webSpeechPitch: 1.24,
      styleLabel: { "pt-BR": "Anime Energética", "en-US": "Energetic Anime" },
      greeting: {
        "pt-BR": "Oii! Seed-san aqui! Vamos deixar o seu dia incrível!",
        "en-US": "Hiii! Seed-san here! Let's make today awesome!",
      },
    },
  },
  {
    id: "hikari",
    name: "Hikari",
    subtitle: {
      "pt-BR": "Anime Clássica • Voz Suave & Acolhedora",
      "en-US": "Classic Anime • Warm Gentle Voice",
    },
    url: "/models/hikari.vrm",
    license: "CC0 Public Domain",
    vrmVersion: "0.x",
    sizeLabel: "17.2 MB",
    defaultVoicePt: "pt-BR-FranciscaNeural",
    defaultVoiceEn: "en-US-EmmaNeural",
    accentHint: "#F43F5E",
    voiceProfile: {
      fx: "none",
      rate: 0.99,
      pitch: "+6Hz",
      webSpeechPitch: 1.08,
      styleLabel: { "pt-BR": "Anime Suave", "en-US": "Gentle Anime" },
      greeting: {
        "pt-BR": "Olá! Eu sou a Hikari. Estou aqui com você o dia inteiro.",
        "en-US": "Hello! I'm Hikari. Right here with you all day.",
      },
    },
  },
];

export const VOICE_FX_OPTIONS: Array<{
  id: VoiceFxMode;
  label: { "pt-BR": string; "en-US": string };
}> = [
  { id: "auto", label: { "pt-BR": "Automático (do Avatar)", "en-US": "Auto (Per Avatar)" } },
  { id: "robot", label: { "pt-BR": "Robô / Vocoder", "en-US": "Robot / Vocoder" } },
  { id: "cyber-ai", label: { "pt-BR": "Cyber IA (Razer)", "en-US": "Cyber AI (Razer)" } },
  { id: "anime-bright", label: { "pt-BR": "Anime Brilhante", "en-US": "Bright Anime" } },
  { id: "deep-tactical", label: { "pt-BR": "Grave Tático", "en-US": "Deep Tactical" } },
  { id: "none", label: { "pt-BR": "Natural Limpa", "en-US": "Clean Natural" } },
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
    glowGradient: "radial-gradient(circle at 50% 28%, rgba(34,211,238,0.12), transparent 58%)",
    keyColor: 0xffffff,
    fillSky: 0xdbeafe,
    fillGround: 0x0b0f19,
    defaultRim: "#22D3EE",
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
    label: { "pt-BR": "Cyber Neon", "en-US": "Cyber Neon" },
    bgHex: 0x070816,
    cssBg: "#070816",
    glowGradient:
      "radial-gradient(circle at 50% 24%, rgba(168,85,247,0.18), rgba(34,211,238,0.08) 45%, transparent 70%)",
    keyColor: 0xe0f2fe,
    fillSky: 0xc084fc,
    fillGround: 0x090a1a,
    defaultRim: "#A855F7",
  },
  emerald: {
    id: "emerald",
    label: { "pt-BR": "Razer Matrix", "en-US": "Razer Emerald" },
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
    label: { "pt-BR": "Âmbar Cinema", "en-US": "Amber Sunset" },
    bgHex: 0x10080a,
    cssBg: "#10080A",
    glowGradient:
      "radial-gradient(circle at 50% 26%, rgba(245,158,11,0.16), rgba(244,63,94,0.08) 48%, transparent 72%)",
    keyColor: 0xffedd5,
    fillSky: 0xfde68a,
    fillGround: 0x1c0d12,
    defaultRim: "#F59E0B",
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
  { id: "cyan", hex: "#22D3EE", label: "Cyan" },
  { id: "emerald", hex: "#10B981", label: "Emerald" },
  { id: "violet", hex: "#A855F7", label: "Violet" },
  { id: "rose", hex: "#F43F5E", label: "Rose" },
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
  cameraFraming: "medium",
  studioTheme: "obsidian",
  rimColor: "#22D3EE",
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
