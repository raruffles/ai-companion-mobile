import type { AvatarEntry, LanguageCode, PersonaId, VrmaClipId } from "@/types/companion";
import { EDGE_VOICES, PERSONA_LIST } from "./personas";

export const BUILTIN_AVATARS: AvatarEntry[] = [
  {
    id: "nova",
    name: "Nova",
    subtitle: {
      "pt-BR": "Modelo VRM 1.0 • Expressões completas",
      "en-US": "VRM 1.0 Model • Full expressions",
    },
    url: "/models/nova.vrm",
    license: "MIT / VRM 1.0 Permissive",
    vrmVersion: "1.0",
    sizeLabel: "10.3 MB",
    defaultVoicePt: "pt-BR-ThalitaMultilingualNeural",
    defaultVoiceEn: "en-US-AvaNeural",
    accentHint: "#22D3EE",
  },
  {
    id: "hikari",
    name: "Hikari",
    subtitle: {
      "pt-BR": "Anime CC0 • VRM 0.x clássico",
      "en-US": "CC0 Anime • Classic VRM 0.x",
    },
    url: "/models/hikari.vrm",
    license: "CC0 Public Domain",
    vrmVersion: "0.x",
    sizeLabel: "17.2 MB",
    defaultVoicePt: "pt-BR-FranciscaNeural",
    defaultVoiceEn: "en-US-EmmaNeural",
    accentHint: "#38BDF8",
  },
  {
    id: "botbunny",
    name: "BotBunny",
    subtitle: {
      "pt-BR": "Cyber CC0 • Ultra-leve para 4G/5G",
      "en-US": "CC0 Cyber • Ultra-light mobile",
    },
    url: "/models/botbunny.vrm",
    license: "CC0 Public Domain",
    vrmVersion: "0.x",
    sizeLabel: "4.2 MB",
    defaultVoicePt: "pt-BR-AntonioNeural",
    defaultVoiceEn: "en-US-AndrewNeural",
    accentHint: "#2DD4BF",
  },
];

export const VRMA_CLIPS: Record<VrmaClipId, string> = {
  idle: "/animations/idle.vrma",
  talking: "/animations/talking.vrma",
  thinking: "/animations/thinking.vrma",
  relax: "/animations/relax.vrma",
  surprised: "/animations/surprised.vrma",
  clapping: "/animations/clapping.vrma",
};

/**
 * Standard Mixamo -> VRM humanoid bone map (from pixiv/three-vrm examples)
 * Ready for optional FBX-to-VRM animation retargeting.
 */
export const MIXAMO_VRM_RIG_MAP: Record<string, string> = {
  mixamorigHips: "hips",
  mixamorigSpine: "spine",
  mixamorigSpine1: "chest",
  mixamorigSpine2: "upperChest",
  mixamorigNeck: "neck",
  mixamorigHead: "head",
  mixamorigLeftShoulder: "leftShoulder",
  mixamorigLeftArm: "leftUpperArm",
  mixamorigLeftForeArm: "leftLowerArm",
  mixamorigLeftHand: "leftHand",
  mixamorigRightShoulder: "rightShoulder",
  mixamorigRightArm: "rightUpperArm",
  mixamorigRightForeArm: "rightLowerArm",
  mixamorigRightHand: "rightHand",
  mixamorigLeftUpLeg: "leftUpperLeg",
  mixamorigLeftLeg: "leftLowerLeg",
  mixamorigLeftFoot: "leftFoot",
  mixamorigRightUpLeg: "rightUpperLeg",
  mixamorigRightLeg: "rightLowerLeg",
  mixamorigRightFoot: "rightFoot",
};

export function pickRandomCombination(
  avatars: AvatarEntry[],
  language: LanguageCode,
  current?: { avatarId: string; personaId: PersonaId; ttsVoice: string },
): { avatarId: string; personaId: PersonaId; ttsVoice: string } {
  const poolAvatars = avatars.length > 1 && current
    ? avatars.filter((a) => a.id !== current.avatarId)
    : avatars;
  const avatar = poolAvatars[Math.floor(Math.random() * poolAvatars.length)] ?? avatars[0];

  const poolPersonas = PERSONA_LIST.length > 1 && current
    ? PERSONA_LIST.filter((p) => p.id !== current.personaId)
    : PERSONA_LIST;
  const persona = poolPersonas[Math.floor(Math.random() * poolPersonas.length)] ?? PERSONA_LIST[0];

  const voices = EDGE_VOICES[language];
  const voice = voices[Math.floor(Math.random() * voices.length)] ?? voices[0];

  return {
    avatarId: avatar.id,
    personaId: persona.id,
    ttsVoice: voice.id,
  };
}
