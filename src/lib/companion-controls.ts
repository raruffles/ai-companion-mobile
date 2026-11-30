import type {
  AvatarEntry,
  CompanionControlCommand,
  CompanionSettings,
  EmotionTag,
} from "@/types/companion";
import { pickRandomCombination } from "./avatars";
import { PERSONA_PRESETS } from "./personas";

export interface AppliedControlResult {
  nextSettings: CompanionSettings;
  changed: boolean;
  appearanceChanged: boolean;
  nextEmotion?: EmotionTag;
}

/**
 * Pure immutable reducer applying voice/LLM control_companion commands to settings.
 */
export function applyCompanionControlCommand(
  cur: CompanionSettings,
  cmd: CompanionControlCommand,
  avatars: AvatarEntry[],
): AppliedControlResult {
  let next: CompanionSettings = cur;
  let appearanceChanged = false;
  let nextEmotion: EmotionTag | undefined;

  if (cmd.cameraFraming) {
    next = {
      ...next,
      appearance: { ...next.appearance, cameraFraming: cmd.cameraFraming },
    };
    appearanceChanged = true;
  }

  if (cmd.studioTheme) {
    next = {
      ...next,
      appearance: { ...next.appearance, studioTheme: cmd.studioTheme },
    };
    appearanceChanged = true;
  }

  if (cmd.rimColor) {
    next = {
      ...next,
      appearance: { ...next.appearance, rimColor: cmd.rimColor },
    };
    appearanceChanged = true;
  }

  if (cmd.avatarId) {
    if (cmd.avatarId === "random") {
      const pick = pickRandomCombination(avatars, next.language, {
        avatarId: next.avatarId,
        personaId: next.personaId,
        ttsVoice: next.ttsVoice,
      });
      next = {
        ...next,
        avatarId: pick.avatarId,
        personaId: pick.personaId,
        ttsVoice: pick.ttsVoice,
        appearance: { ...next.appearance, studioTheme: pick.studioTheme },
      };
    } else {
      const target = cmd.avatarId.toLowerCase();
      const match = avatars.find(
        (a) => a.id.toLowerCase() === target || a.name.toLowerCase().includes(target),
      );
      if (match) {
        next = {
          ...next,
          avatarId: match.id,
          ttsVoice:
            next.language === "pt-BR" ? match.defaultVoicePt : match.defaultVoiceEn,
        };
      }
    }
    appearanceChanged = true;
  }

  if (cmd.personaId) {
    const p = PERSONA_PRESETS[cmd.personaId];
    next = {
      ...next,
      personaId: cmd.personaId,
      ttsVoice: next.language === "pt-BR" ? p.voicePt : p.voiceEn,
    };
    nextEmotion = p.defaultEmotion;
    appearanceChanged = true;
  }

  if (typeof cmd.alwaysOnVoice === "boolean") {
    next = {
      ...next,
      alwaysOnVoice: cmd.alwaysOnVoice,
      continuousListening: cmd.alwaysOnVoice ? true : next.continuousListening,
    };
  }

  return {
    nextSettings: next,
    changed: next !== cur,
    appearanceChanged,
    nextEmotion,
  };
}
