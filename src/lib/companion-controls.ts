import type {
  AvatarEntry,
  CompanionControlCommand,
  CompanionSettings,
  EmotionTag,
  IdleActionCommand,
} from "@/types/companion";
import { pickRandomCombination } from "./avatars";
import { PERSONA_PRESETS } from "./personas";
import { applyOutfitStyle, applyWardrobePreset, setWardrobePiece } from "./wardrobe";

export interface AppliedControlResult {
  nextSettings: CompanionSettings;
  changed: boolean;
  appearanceChanged: boolean;
  avatarChanged?: AvatarEntry;
  nextEmotion?: EmotionTag;
  idleAction?: IdleActionCommand;
  hudFeedback?: string;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/**
 * Pure immutable reducer applying voice, PC Studio, and LLM control_companion commands.
 */
export function applyCompanionControlCommand(
  cur: CompanionSettings,
  cmd: CompanionControlCommand,
  avatars: AvatarEntry[],
): AppliedControlResult {
  let next: CompanionSettings = cur;
  let appearanceChanged = false;
  let avatarChanged: AvatarEntry | undefined;
  let nextEmotion: EmotionTag | undefined;
  let hudFeedback: string | undefined;

  if (typeof cmd.companionName === "string" && cmd.companionName.trim()) {
    next = { ...next, companionName: cmd.companionName.trim().slice(0, 28) };
    appearanceChanged = true;
  }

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
      const pickedAvatar = avatars.find((a) => a.id === pick.avatarId);
      next = {
        ...next,
        avatarId: pick.avatarId,
        personaId: pick.personaId,
        ttsVoice: pick.ttsVoice,
        appearance: { ...next.appearance, studioTheme: pick.studioTheme },
      };
      avatarChanged = pickedAvatar;
      appearanceChanged = true;
    } else {
      const target = cmd.avatarId.toLowerCase();
      const match = avatars.find(
        (a) => a.id.toLowerCase() === target || a.name.toLowerCase().includes(target),
      );
      if (match && match.id !== next.avatarId) {
        next = {
          ...next,
          avatarId: match.id,
          ttsVoice:
            cmd.ttsVoice ??
            (next.language === "pt-BR" ? match.defaultVoicePt : match.defaultVoiceEn),
        };
        avatarChanged = match;
        appearanceChanged = true;
      }
    }
  }

  if (cmd.personaId && PERSONA_PRESETS[cmd.personaId] && cmd.personaId !== next.personaId) {
    const p = PERSONA_PRESETS[cmd.personaId];
    next = {
      ...next,
      personaId: cmd.personaId,
      ttsVoice: cmd.ttsVoice ?? (next.language === "pt-BR" ? p.voicePt : p.voiceEn),
    };
    nextEmotion = p.defaultEmotion;
    appearanceChanged = true;
  }

  if (typeof cmd.volumeSet === "number" && Number.isFinite(cmd.volumeSet)) {
    const vol = Number(clamp(cmd.volumeSet, 0, 1).toFixed(2));
    next = { ...next, masterVolume: vol, muted: vol <= 0.01 };
    hudFeedback = `🔊 Volume ${Math.round(vol * 100)}%`;
  } else if (typeof cmd.volumeDelta === "number" && Number.isFinite(cmd.volumeDelta)) {
    const base = next.muted ? 0 : next.masterVolume;
    const vol = Number(clamp(base + cmd.volumeDelta, 0, 1).toFixed(2));
    next = { ...next, masterVolume: vol, muted: vol <= 0.01 };
    hudFeedback = `🔊 Volume ${Math.round(vol * 100)}%`;
  }

  if (typeof cmd.muted === "boolean") {
    next = { ...next, muted: cmd.muted };
    hudFeedback = cmd.muted
      ? next.language === "pt-BR"
        ? "🔇 Som silenciado"
        : "🔇 Muted"
      : `🔊 Volume ${Math.round(next.masterVolume * 100)}%`;
  }

  if (typeof cmd.brightnessSet === "number" && Number.isFinite(cmd.brightnessSet)) {
    const br = Number(clamp(cmd.brightnessSet, 0.35, 1).toFixed(2));
    next = { ...next, screenBrightness: br };
    hudFeedback = `☀️ ${next.language === "pt-BR" ? "Brilho" : "Brightness"} ${Math.round(br * 100)}%`;
  } else if (typeof cmd.brightnessDelta === "number" && Number.isFinite(cmd.brightnessDelta)) {
    const br = Number(clamp(next.screenBrightness + cmd.brightnessDelta, 0.35, 1).toFixed(2));
    next = { ...next, screenBrightness: br };
    hudFeedback = `☀️ ${next.language === "pt-BR" ? "Brilho" : "Brightness"} ${Math.round(br * 100)}%`;
  }

  if (cmd.voiceFx) {
    next = { ...next, voiceFx: cmd.voiceFx };
    appearanceChanged = true;
    hudFeedback = `🎙️ Voice FX: ${cmd.voiceFx}`;
  }

  if (cmd.ttsVoice) {
    next = { ...next, ttsVoice: cmd.ttsVoice };
    appearanceChanged = true;
    hudFeedback = `🎙️ Voz alterada`;
  }

  if (cmd.ttsProvider) {
    next = { ...next, ttsProvider: cmd.ttsProvider };
    appearanceChanged = true;
  }

  if (cmd.geminiVoice) {
    next = { ...next, geminiVoice: cmd.geminiVoice };
    appearanceChanged = true;
  }

  if (cmd.ambientSound) {
    next = { ...next, ambientSound: cmd.ambientSound };
    hudFeedback =
      cmd.ambientSound === "off"
        ? next.language === "pt-BR"
          ? "⏹️ Som ambiente parado"
          : "⏹️ Ambient audio stopped"
        : cmd.ambientSound === "rain"
          ? next.language === "pt-BR"
            ? "🌧️ Som de chuva ativo"
            : "🌧️ Rain soundscape on"
          : next.language === "pt-BR"
            ? "🎧 Som Foco ativo"
            : "🎧 Focus pad on";
  }

  if (typeof cmd.gamingMode === "boolean" && cmd.gamingMode !== cur.gamingMode) {
    next = {
      ...next,
      gamingMode: cmd.gamingMode,
      personaId:
        cmd.personaId ??
        (cmd.gamingMode ? "gamer" : next.personaId === "gamer" ? "openbot" : next.personaId),
      alwaysOnVoice: cmd.gamingMode ? true : next.alwaysOnVoice,
      continuousListening: cmd.gamingMode ? true : next.continuousListening,
      appearance: {
        ...next.appearance,
        studioTheme: cmd.studioTheme ?? (cmd.gamingMode ? "emerald" : "obsidian"),
        rimColor: cmd.rimColor ?? (cmd.gamingMode ? "#10B981" : "#EC4899"),
      },
    };
    appearanceChanged = true;
    hudFeedback = cmd.gamingMode ? "🎮 Modo Gamer Pro ON" : "🎮 Modo Gamer Pro OFF";
  }

  if (cmd.wardrobePreset) {
    const nextWardrobe = applyWardrobePreset(next.wardrobe, cmd.wardrobePreset);
    next = {
      ...next,
      wardrobe: nextWardrobe,
      appearance: {
        ...next.appearance,
        rimColor: nextWardrobe.accentColor || next.appearance.rimColor,
      },
    };
    appearanceChanged = true;
    hudFeedback = `👗 Look: ${cmd.wardrobePreset}`;
  }

  if (cmd.outfitStyle) {
    const nextWardrobe = applyOutfitStyle(next.wardrobe, cmd.outfitStyle);
    next = {
      ...next,
      wardrobe: nextWardrobe,
    };
    appearanceChanged = true;
    hudFeedback = `👗 Roupa trocada: ${cmd.outfitStyle}`;
  }

  if (cmd.wardrobePatch) {
    const safeHidden = Array.isArray(cmd.wardrobePatch.hiddenMeshes)
      ? cmd.wardrobePatch.hiddenMeshes.filter((item): item is string => typeof item === "string")
      : next.wardrobe.hiddenMeshes;
    const baseMerged = {
      ...next.wardrobe,
      ...cmd.wardrobePatch,
      hiddenMeshes: safeHidden,
      preset: cmd.wardrobePatch.preset ?? "custom",
    };
    const hasPiecePatch =
      cmd.wardrobePatch.topPiece !== undefined ||
      cmd.wardrobePatch.bottomPiece !== undefined ||
      cmd.wardrobePatch.dressPiece !== undefined ||
      cmd.wardrobePatch.socksPiece !== undefined ||
      cmd.wardrobePatch.shoesPiece !== undefined;
    const nextWardrobe = hasPiecePatch
      ? setWardrobePiece(baseMerged, {
          ...(cmd.wardrobePatch.topPiece !== undefined ? { topPiece: cmd.wardrobePatch.topPiece } : {}),
          ...(cmd.wardrobePatch.bottomPiece !== undefined
            ? { bottomPiece: cmd.wardrobePatch.bottomPiece }
            : {}),
          ...(cmd.wardrobePatch.dressPiece !== undefined
            ? { dressPiece: cmd.wardrobePatch.dressPiece }
            : {}),
          ...(cmd.wardrobePatch.socksPiece !== undefined
            ? { socksPiece: cmd.wardrobePatch.socksPiece }
            : {}),
          ...(cmd.wardrobePatch.shoesPiece !== undefined
            ? { shoesPiece: cmd.wardrobePatch.shoesPiece }
            : {}),
        })
      : baseMerged;

    next = {
      ...next,
      wardrobe: nextWardrobe,
    };
    appearanceChanged = true;
    if (cmd.wardrobePatch.hairStyle) {
      hudFeedback = `💇 Estilo de cabelo: ${cmd.wardrobePatch.hairStyle}`;
    } else if (cmd.wardrobePatch.dressPiece && cmd.wardrobePatch.dressPiece !== "none") {
      hudFeedback = `👗 Vestido: ${cmd.wardrobePatch.dressPiece}`;
    } else if (cmd.wardrobePatch.topPiece) {
      hudFeedback = `👕 Cima: ${cmd.wardrobePatch.topPiece}`;
    } else if (cmd.wardrobePatch.bottomPiece) {
      hudFeedback = `👖 Baixo: ${cmd.wardrobePatch.bottomPiece}`;
    } else if (cmd.wardrobePatch.socksPiece) {
      hudFeedback = `🧦 Meias: ${cmd.wardrobePatch.socksPiece}`;
    } else if (cmd.wardrobePatch.shoesPiece) {
      hudFeedback = `👟 Calçado: ${cmd.wardrobePatch.shoesPiece}`;
    } else if (typeof cmd.wardrobePatch.handbag === "boolean") {
      hudFeedback = cmd.wardrobePatch.handbag ? "👜 Bolsa 3D ON" : "👜 Bolsa OFF";
    } else if (typeof cmd.wardrobePatch.catHeadset === "boolean") {
      hudFeedback = cmd.wardrobePatch.catHeadset ? "🎧 Headset Gato ON" : "🎧 Headset OFF";
    } else if (typeof cmd.wardrobePatch.glasses === "boolean") {
      hudFeedback = cmd.wardrobePatch.glasses ? "👓 Óculos ON" : "👓 Óculos OFF";
    } else if (typeof cmd.wardrobePatch.capsuleFrame === "boolean") {
      hudFeedback = cmd.wardrobePatch.capsuleFrame ? "💎 Base Luminosa ON" : "Base OFF";
    }
  }

  if (typeof cmd.showAmbientClock === "boolean") {
    next = { ...next, showAmbientClock: cmd.showAmbientClock };
    appearanceChanged = true;
  }

  if (typeof cmd.batterySaverMode === "boolean") {
    next = {
      ...next,
      batterySaverMode: cmd.batterySaverMode,
      idleLife: {
        ...next.idleLife,
        trackingMode: cmd.batterySaverMode ? "off" : next.idleLife.trackingMode,
      },
      appearance: {
        ...next.appearance,
        studioTheme: cmd.batterySaverMode ? "void" : next.appearance.studioTheme,
      },
    };
    appearanceChanged = true;
    hudFeedback = cmd.batterySaverMode
      ? "🔋 Economia de Bateria ON (FPS adaptativo + OLED)"
      : "⚡ Economia de Bateria OFF (Máxima Fluidez)";
  }

  if (cmd.trackingMode) {
    next = {
      ...next,
      idleLife: { ...next.idleLife, trackingMode: cmd.trackingMode },
    };
    appearanceChanged = true;
    hudFeedback =
      cmd.trackingMode === "camera"
        ? "👁️ Rastreamento Câmera ON"
        : cmd.trackingMode === "sensors"
          ? "🧭 Rastreamento Sensores ON"
          : "⏹️ Rastreamento OFF";
  }

  if (typeof cmd.idleLifeEnabled === "boolean") {
    next = {
      ...next,
      idleLife: { ...next.idleLife, enabled: cmd.idleLifeEnabled },
    };
    appearanceChanged = true;
  }

  if (typeof cmd.sleepAfterSec === "number" && Number.isFinite(cmd.sleepAfterSec)) {
    next = {
      ...next,
      idleLife: {
        ...next.idleLife,
        sleepAfterSec: Math.round(clamp(cmd.sleepAfterSec, 0, 600)),
      },
    };
    appearanceChanged = true;
  }

  if (cmd.idlePersonality) {
    next = {
      ...next,
      idleLife: { ...next.idleLife, idlePersonality: cmd.idlePersonality },
    };
    appearanceChanged = true;
    hudFeedback =
      cmd.idlePersonality === "proactive"
        ? "💬 Modo Ativo: ela chama para conversar"
        : "😌 Modo Ocioso: rotina silenciosa e calma";
  }

  const idleAction: IdleActionCommand | undefined = cmd.idleAction;
  if (cmd.idleAction === "sleep") {
    hudFeedback = "🛏️ Puxando cama... Boa noite! (Zzz)";
  } else if (cmd.idleAction === "nap") {
    hudFeedback = "💤 Cochilo rápido...";
  } else if (cmd.idleAction === "sit") {
    hudFeedback = "🪑 Puxando cadeira para sentar";
  } else if (cmd.idleAction === "gaming_pc") {
    hudFeedback = "🖥️ Puxando PC Gamer para jogar!";
  } else if (cmd.idleAction === "sign") {
    hudFeedback = "💬 Segurando plaquinha: Fale comigo!";
  } else if (cmd.idleAction === "tap_glass") {
    hudFeedback = "👆 Toc, toc na tela!";
  } else if (cmd.idleAction === "pout") {
    hudFeedback = "😤 Fazendo bico esperando você falar...";
  } else if (cmd.idleAction === "wake") {
    hudFeedback = "☀️ Acordada!";
  } else if (cmd.idleAction === "roam") {
    hudFeedback = "🚶 Passeando na tela";
  }

  if (typeof cmd.alwaysOnVoice === "boolean") {
    next = {
      ...next,
      alwaysOnVoice: cmd.alwaysOnVoice,
      continuousListening: cmd.alwaysOnVoice ? true : next.continuousListening,
    };
  }

  if (typeof cmd.wakeWordEnabled === "boolean") {
    next = {
      ...next,
      wakeWordEnabled: cmd.wakeWordEnabled,
      alwaysOnVoice: cmd.wakeWordEnabled ? true : next.alwaysOnVoice,
      continuousListening: cmd.wakeWordEnabled ? true : next.continuousListening,
    };
    appearanceChanged = true;
    hudFeedback = cmd.wakeWordEnabled
      ? `🎙️ Comando de ativação ON: diga "Ei ${next.companionName}"`
      : "🎙️ Escuta livre automática ativada";
  }

  return {
    nextSettings: next,
    changed: next !== cur,
    appearanceChanged,
    avatarChanged,
    nextEmotion,
    idleAction,
    hudFeedback,
  };
}
