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
    "pt-BR": "Voz Natural Estúdio",
    "en-US": "Clean Studio Voice",
  },
  greeting: {
    "pt-BR": "Oi! Avatar customizado carregado e pronto para conversar!",
    "en-US": "Hi! Custom avatar loaded and ready to talk!",
  },
};

export const ASSISTANT_NAME_IDEAS = [
  { name: "AINE", hint: "AI + Neural Entity (brilho/luz)" },
  { name: "HEAI", hint: "Heart + AI (assistente calorosa)" },
  { name: "NYX", hint: "Noite + Cyber Inteligência" },
  { name: "KAIRO", hint: "Tempo + Controle Geral" },
  { name: "SCRW", hint: "Scare + Crow (estilo único)" },
];

export const BUILTIN_AVATARS: AvatarEntry[] = [
  {
    id: "hikari",
    name: "Hikari",
    gender: "female",
    subtitle: {
      "pt-BR": "Principal • Anime Clássica (CC0) • Voz Thalita",
      "en-US": "Main • Classic Anime (CC0) • Thalita Voice",
    },
    url: "/models/hikari.vrm",
    license: "CC0 Public Domain",
    vrmVersion: "0.x",
    sizeLabel: "17.2 MB",
    defaultVoicePt: "pt-BR-ThalitaMultilingualNeural",
    defaultVoiceEn: "en-US-AvaMultilingualNeural",
    accentHint: "#38BDF8",
    voiceProfile: {
      fx: "none",
      rate: 1.0,
      pitch: "+0Hz",
      webSpeechPitch: 1.04,
      styleLabel: { "pt-BR": "Thalita (Doce BR)", "en-US": "Thalita Natural" },
      greeting: {
        "pt-BR": "Oi! Eu sou a AINE. Estou pronta para organizar seu dia e seu computador!",
        "en-US": "Hey! I'm AINE, ready to organize your day and your PC!",
      },
    },
  },
  {
    id: "vivi-doll",
    name: "Vivi Doll 3D",
    gender: "female",
    isFashionDoll: true,
    subtitle: {
      "pt-BR": "Dress-Up 3D • Camadas Reais Independentes (0 MB)",
      "en-US": "3D Fashion Doll • True Layered Wardrobe (0 MB)",
    },
    url: "procedural://fashion-doll",
    license: "MIT Procedural 3D",
    vrmVersion: "procedural",
    sizeLabel: "0 MB",
    defaultVoicePt: "pt-BR-ThalitaMultilingualNeural",
    defaultVoiceEn: "en-US-AvaMultilingualNeural",
    accentHint: "#F472B6",
    voiceProfile: {
      fx: "none",
      rate: 1.02,
      pitch: "+0Hz",
      webSpeechPitch: 1.07,
      styleLabel: { "pt-BR": "Thalita Fashion (BR)", "en-US": "Ava Fashion" },
      greeting: {
        "pt-BR": "Oii! Eu sou a Vivi! Pode trocar cada peça do meu guarda-roupa sem sobreposição!",
        "en-US": "Hi! I'm Vivi! Mix and match every piece of my layered 3D wardrobe!",
      },
    },
  },
  {
    id: "vita",
    name: "Vita",
    gender: "female",
    subtitle: {
      "pt-BR": "Anime VRoid (CC0) • Visual Detalhado • Voz Ava",
      "en-US": "VRoid Anime (CC0) • Detailed Outfit • Ava Voice",
    },
    url: "/models/vita.vrm",
    license: "CC0 Public Domain",
    vrmVersion: "0.x",
    sizeLabel: "13.7 MB",
    defaultVoicePt: "en-US-AvaMultilingualNeural",
    defaultVoiceEn: "en-US-AvaMultilingualNeural",
    accentHint: "#F472B6",
    voiceProfile: {
      fx: "none",
      rate: 1.01,
      pitch: "+0Hz",
      webSpeechPitch: 1.06,
      styleLabel: { "pt-BR": "Ava (Expressiva)", "en-US": "Ava Expressive" },
      greeting: {
        "pt-BR": "Oii! Vita na área! Vamos deixar tudo organizado e divertido hoje!",
        "en-US": "Hiii! Vita here! Let's make today super productive and fun!",
      },
    },
  },
  {
    id: "victoria",
    name: "Victoria",
    gender: "female",
    subtitle: {
      "pt-BR": "Anime Elegante (CC0) • Vestido Rubi • Voz Vivienne",
      "en-US": "Elegant Anime (CC0) • Ruby Dress • Vivienne Voice",
    },
    url: "/models/victoria.vrm",
    license: "CC0 Public Domain",
    vrmVersion: "0.x",
    sizeLabel: "14.8 MB",
    defaultVoicePt: "fr-FR-VivienneMultilingualNeural",
    defaultVoiceEn: "fr-FR-VivienneMultilingualNeural",
    accentHint: "#F43F5E",
    voiceProfile: {
      fx: "none",
      rate: 0.99,
      pitch: "+0Hz",
      webSpeechPitch: 1.02,
      styleLabel: { "pt-BR": "Vivienne (Elegante)", "en-US": "Vivienne Calm" },
      greeting: {
        "pt-BR": "Olá! Victoria online. Pode deixar sua agenda e tarefas comigo.",
        "en-US": "Hello! Victoria online. Leave your agenda and tasks to me.",
      },
    },
  },
  {
    id: "shino",
    name: "Shino",
    gender: "female",
    subtitle: {
      "pt-BR": "Anime Moderna (CC0) • Estilo Street • Voz Francisca",
      "en-US": "Modern Anime (CC0) • Street Style • Francisca Voice",
    },
    url: "/models/shino.vrm",
    license: "CC0 Public Domain",
    vrmVersion: "0.x",
    sizeLabel: "14.4 MB",
    defaultVoicePt: "pt-BR-FranciscaNeural",
    defaultVoiceEn: "en-US-EmmaMultilingualNeural",
    accentHint: "#A855F7",
    voiceProfile: {
      fx: "none",
      rate: 1.0,
      pitch: "+0Hz",
      webSpeechPitch: 1.05,
      styleLabel: { "pt-BR": "Francisca (Suave BR)", "en-US": "Emma Bright" },
      greeting: {
        "pt-BR": "Oi! Eu sou a Shino. O que vamos resolver juntos agora?",
        "en-US": "Hi! I'm Shino. What are we tackling together today?",
      },
    },
  },
  {
    id: "nova",
    name: "Lyra",
    gender: "female",
    subtitle: {
      "pt-BR": "VRM 1.0 • Casual Leve (10.3MB) • Voz Emma",
      "en-US": "VRM 1.0 • Light Casual (10.3MB) • Emma Voice",
    },
    url: "/models/nova.vrm",
    license: "MIT / VRM 1.0 Permissive",
    vrmVersion: "1.0",
    sizeLabel: "10.3 MB",
    defaultVoicePt: "en-US-EmmaMultilingualNeural",
    defaultVoiceEn: "en-US-EmmaMultilingualNeural",
    accentHint: "#EC4899",
    voiceProfile: {
      fx: "none",
      rate: 1.01,
      pitch: "+0Hz",
      webSpeechPitch: 1.06,
      styleLabel: { "pt-BR": "Emma (Jovem)", "en-US": "Emma Bright" },
      greeting: {
        "pt-BR": "Oi! Lyra online e pronta para conversar com você!",
        "en-US": "Hey! Lyra online and ready to talk!",
      },
    },
  },
  {
    id: "kael",
    name: "Kael",
    gender: "male",
    subtitle: {
      "pt-BR": "Masculino • Techwear (CC0) • Voz Antonio",
      "en-US": "Male • Techwear (CC0) • Antonio Voice",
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
        "en-US": "Hey! Kael here, ready for your day and matches.",
      },
    },
  },
  {
    id: "seedsan",
    name: "Seed-san",
    gender: "female",
    subtitle: {
      "pt-BR": "Mascote Anime (10.2MB) • Voz Ava",
      "en-US": "Anime Mascot (10.2MB) • Ava Voice",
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
    id: "orion",
    name: "Orion",
    gender: "female",
    subtitle: {
      "pt-BR": "Ultra-Leve (5.9MB) • Ideal Celular Antigo",
      "en-US": "Ultra-Light (5.9MB) • Low-Power Phones",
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
      styleLabel: { "pt-BR": "Vivienne (Suave)", "en-US": "Vivienne Calm" },
      greeting: {
        "pt-BR": "Olá! Orion online e super leve no seu celular.",
        "en-US": "Hello! Orion online and super lightweight on your phone.",
      },
    },
  },
  {
    id: "orbx",
    name: "ORBX",
    gender: "orb",
    isOrb: true,
    subtitle: {
      "pt-BR": "Núcleo Holo (0 MB) • Esfera IA Pulsante Ultra-Leve",
      "en-US": "Holo Core (0 MB) • Ultra-Light Pulsing AI Orb",
    },
    url: "procedural://orb",
    license: "MIT Procedural",
    vrmVersion: "procedural",
    sizeLabel: "0 MB",
    defaultVoicePt: "pt-BR-ThalitaMultilingualNeural",
    defaultVoiceEn: "en-US-AvaMultilingualNeural",
    accentHint: "#22D3EE",
    voiceProfile: {
      fx: "none",
      rate: 1.0,
      pitch: "+0Hz",
      webSpeechPitch: 1.04,
      styleLabel: { "pt-BR": "Núcleo Estúdio", "en-US": "Core Studio" },
      greeting: {
        "pt-BR": "Núcleo ORBX ativo! Consumo mínimo de bateria e pronto para seus comandos.",
        "en-US": "ORBX core active! Ultra-low battery draw and ready for commands.",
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
    bgHex: 0x05080d,
    cssBg: "#05080D",
    glowGradient: "radial-gradient(circle at 50% 35%, rgba(56,189,248,0.12), transparent 58%)",
    keyColor: 0xffffff,
    fillSky: 0xdbeafe,
    fillGround: 0x0b0f19,
    defaultRim: "#38BDF8",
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
      "radial-gradient(circle at 50% 28%, rgba(168,85,247,0.20), rgba(56,189,248,0.08) 48%, transparent 72%)",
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
    glowGradient: "radial-gradient(circle at 50% 32%, rgba(16,185,129,0.18), transparent 60%)",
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
      "radial-gradient(circle at 50% 28%, rgba(244,114,182,0.18), rgba(245,158,11,0.08) 48%, transparent 72%)",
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
    glowGradient: "radial-gradient(circle at 50% 25%, rgba(226,232,240,0.12), transparent 62%)",
    keyColor: 0xffffff,
    fillSky: 0xf1f5f9,
    fillGround: 0x1e293b,
    defaultRim: "#E2E8F0",
  },
};

export const STUDIO_THEME_LIST: StudioThemePreset[] = Object.values(STUDIO_THEMES);

export const RIM_COLOR_PRESETS = [
  { id: "cyan", hex: "#38BDF8", label: "Cyan" },
  { id: "pink", hex: "#EC4899", label: "Pink" },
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
    hint: { "pt-BR": "Corpo inteiro aproveitando 100% da tela", "en-US": "Maximized head-to-toe view" },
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
  rimColor: "#38BDF8",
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
