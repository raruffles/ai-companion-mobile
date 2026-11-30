import type { IdleLifeConfig, OutfitPresetId, WardrobeConfig } from "@/types/companion";

export type WardrobeMaterialSlot =
  | "protected"
  | "hair"
  | "top"
  | "bottom"
  | "shoes"
  | "accessory";

export const DEFAULT_WARDROBE: WardrobeConfig = {
  preset: "original",
  topColor: "",
  bottomColor: "",
  shoesColor: "",
  hairColor: "",
  accentColor: "#10B981",
  neonGlow: 0,
  catHeadset: false,
  cyberVisor: false,
  holoCubes: true,
  capsuleFrame: true,
  orbMode: false,
  hiddenMeshes: [],
};

export const DEFAULT_IDLE_LIFE: IdleLifeConfig = {
  enabled: true,
  sleepAfterSec: 45,
  trackingMode: "sensors",
  trackingStrength: 1,
};

export interface OutfitPresetMeta {
  id: Exclude<OutfitPresetId, "custom">;
  label: { "pt-BR": string; "en-US": string };
  hint: { "pt-BR": string; "en-US": string };
  swatch: string;
  patch: Partial<WardrobeConfig>;
}

export const OUTFIT_PRESETS: OutfitPresetMeta[] = [
  {
    id: "original",
    label: { "pt-BR": "Original", "en-US": "Original" },
    hint: { "pt-BR": "Cores originais do avatar", "en-US": "Native VRM textures" },
    swatch: "#E2E8F0",
    patch: {
      preset: "original",
      topColor: "",
      bottomColor: "",
      shoesColor: "",
      hairColor: "",
      accentColor: "#22D3EE",
      neonGlow: 0,
      catHeadset: false,
      cyberVisor: false,
      orbMode: false,
    },
  },
  {
    id: "razer-cyber",
    label: { "pt-BR": "Razer Cyber", "en-US": "Razer Cyber" },
    hint: { "pt-BR": "Preto carbono + verde neon + headset", "en-US": "Carbon black + emerald neon + headset" },
    swatch: "#10B981",
    patch: {
      preset: "razer-cyber",
      topColor: "#132A1F",
      bottomColor: "#0B0F0D",
      shoesColor: "#10B981",
      hairColor: "",
      accentColor: "#10B981",
      neonGlow: 0.42,
      catHeadset: true,
      cyberVisor: false,
      holoCubes: true,
      capsuleFrame: true,
      orbMode: false,
    },
  },
  {
    id: "gatebox-neon",
    label: { "pt-BR": "Gatebox Holo", "en-US": "Gatebox Holo" },
    hint: { "pt-BR": "Branco holograma + azul ciano + cubos", "en-US": "Hologram white + cyan aura + cubes" },
    swatch: "#22D3EE",
    patch: {
      preset: "gatebox-neon",
      topColor: "#E0F7FF",
      bottomColor: "#1E3A5F",
      shoesColor: "#22D3EE",
      hairColor: "#38BDF8",
      accentColor: "#22D3EE",
      neonGlow: 0.32,
      catHeadset: false,
      cyberVisor: false,
      holoCubes: true,
      capsuleFrame: true,
      orbMode: false,
    },
  },
  {
    id: "stealth-violet",
    label: { "pt-BR": "Stealth Neon", "en-US": "Stealth Neon" },
    hint: { "pt-BR": "Techwear escuro + brilho violeta + visor", "en-US": "Dark techwear + violet visor" },
    swatch: "#A855F7",
    patch: {
      preset: "stealth-violet",
      topColor: "#1B1630",
      bottomColor: "#0F0D1A",
      shoesColor: "#7C3AED",
      hairColor: "",
      accentColor: "#A855F7",
      neonGlow: 0.38,
      catHeadset: false,
      cyberVisor: true,
      holoCubes: true,
      capsuleFrame: true,
      orbMode: false,
    },
  },
  {
    id: "sakura-gold",
    label: { "pt-BR": "Sakura Pop", "en-US": "Sakura Pop" },
    hint: { "pt-BR": "Rosa neon + detalhes escuros", "en-US": "Rose cyber outfit + warm rim" },
    swatch: "#F43F5E",
    patch: {
      preset: "sakura-gold",
      topColor: "#4A1628",
      bottomColor: "#1E1118",
      shoesColor: "#F43F5E",
      hairColor: "#F9A8D4",
      accentColor: "#F43F5E",
      neonGlow: 0.28,
      catHeadset: true,
      cyberVisor: false,
      holoCubes: true,
      capsuleFrame: true,
      orbMode: false,
    },
  },
];

export const WARDROBE_COLOR_SWATCHES = [
  { label: "Original", hex: "" },
  { label: "Carbon", hex: "#14181F" },
  { label: "Razer", hex: "#10B981" },
  { label: "Cyber", hex: "#22D3EE" },
  { label: "Violet", hex: "#A855F7" },
  { label: "Sakura", hex: "#F43F5E" },
  { label: "White", hex: "#F1F5F9" },
  { label: "Amber", hex: "#F59E0B" },
];

/**
 * Classifies any VRM material name into a semantic clothing slot while strictly
 * protecting skin, face, eyes, mouth, and brows from accidental outfit recoloring.
 */
export function classifyVrmMaterial(materialName: string): WardrobeMaterialSlot {
  const n = materialName.toLowerCase();
  if (
    /skin|face|eye|mouth|brow|lash|iris|sclera|tooth|teeth|tongue|body_bake|body_nm|robo_face|glass/.test(
      n,
    )
  ) {
    return "protected";
  }
  if (/hair|bang|ponytail|ahoge/.test(n)) {
    return "hair";
  }
  if (/bottom|pant|short|skirt|trouser|legging|tight|stocking|lower/.test(n)) {
    return "bottom";
  }
  if (/shoe|boot|sock|foot|sneaker|heel/.test(n)) {
    return "shoes";
  }
  if (/top|shirt|jacket|coat|dress|hoodie|huku|wear|upper|chest|torso|orion_body|mat_238$/.test(n)) {
    return "top";
  }
  if (
    /cloth|acc|backpack|gear|ribbon|bow|hat|wireframe|emit|logo|mat_238_op|armor|cape|scarf|tie|glove|arm_/.test(
      n,
    )
  ) {
    return "accessory";
  }
  return "protected";
}

export function applyWardrobePreset(
  current: WardrobeConfig,
  presetId: OutfitPresetId,
): WardrobeConfig {
  const preset = OUTFIT_PRESETS.find((p) => p.id === presetId);
  if (!preset) return current;
  return {
    ...current,
    ...preset.patch,
    preset: preset.id,
  };
}
