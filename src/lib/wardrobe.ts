import type {
  HairStyleId,
  IdleLifeConfig,
  IntegrationsConfig,
  OutfitPresetId,
  WardrobeConfig,
} from "@/types/companion";

export type WardrobeMaterialSlot =
  | "protected"
  | "hair"
  | "top"
  | "bottom"
  | "shoes"
  | "accessory";

export const DEFAULT_WARDROBE: WardrobeConfig = {
  preset: "original",
  hairStyle: "original",
  topColor: "",
  bottomColor: "",
  shoesColor: "",
  hairColor: "",
  accentColor: "#38BDF8",
  neonGlow: 0,
  hairBow: false,
  glasses: false,
  choker: false,
  backpack: false,
  catHeadset: false,
  cyberVisor: false,
  holoWings: false,
  holoCubes: true,
  capsuleFrame: true,
  hiddenMeshes: [],
};

export const DEFAULT_IDLE_LIFE: IdleLifeConfig = {
  enabled: true,
  napAfterSec: 32,
  sleepAfterSec: 90, // 1.5 min -> pulls out 3D bed for deep sleep!
  trackingMode: "sensors",
  trackingStrength: 1,
};

export const DEFAULT_INTEGRATIONS: IntegrationsConfig = {
  icalUrl: "",
  crmEnabled: false,
  crmProvider: "webhook",
  crmWebhookUrl: "",
  crmApiToken: "",
  pcBridgeEnabled: false,
  pcBridgeUrl: "http://127.0.0.1:8765",
  pcBridgeToken: "",
};

export const HAIR_STYLE_OPTIONS: Array<{
  id: HairStyleId;
  label: { "pt-BR": string; "en-US": string };
  hint: { "pt-BR": string; "en-US": string };
}> = [
  {
    id: "original",
    label: { "pt-BR": "Original do Avatar", "en-US": "Native Hair" },
    hint: { "pt-BR": "Penteado original da personagem", "en-US": "Default avatar hairstyle" },
  },
  {
    id: "twintails",
    label: { "pt-BR": "Maria-Chiquinha 3D", "en-US": "Long Twintails 3D" },
    hint: { "pt-BR": "Chiquinhas longas estilizadas com movimento", "en-US": "Stylized animated twintails" },
  },
  {
    id: "ponytail",
    label: { "pt-BR": "Rabo de Cavalo Alto", "en-US": "High Ponytail" },
    hint: { "pt-BR": "Rabo de cavalo longo com laço", "en-US": "High ponytail with ribbon" },
  },
  {
    id: "odango",
    label: { "pt-BR": "Coque Duplo (Buns)", "en-US": "Double Space Buns" },
    hint: { "pt-BR": "Coques laterais anime fofos", "en-US": "Cute twin anime buns" },
  },
  {
    id: "crown-braid",
    label: { "pt-BR": "Coroa & Mechas Neon", "en-US": "Halo Crown & Strands" },
    hint: { "pt-BR": "Aro luminoso + mechas laterais", "en-US": "Luminous crown + side accents" },
  },
];

export interface OutfitPresetMeta {
  id: Exclude<OutfitPresetId, "custom">;
  label: { "pt-BR": string; "en-US": string };
  hint: { "pt-BR": string; "en-US": string };
  swatch: string;
  patch: Partial<WardrobeConfig>;
}

/**
 * Clean native-texture color & accessory presets (zero crude painted overlaps).
 * Preserves each avatar's gorgeous native VRM dress/outfit geometry cleanly.
 */
export const OUTFIT_PRESETS: OutfitPresetMeta[] = [
  {
    id: "original",
    label: { "pt-BR": "Original", "en-US": "Original" },
    hint: { "pt-BR": "Visual nativo da personagem", "en-US": "Native character look" },
    swatch: "#E2E8F0",
    patch: {
      preset: "original",
      hairStyle: "original",
      topColor: "",
      bottomColor: "",
      shoesColor: "",
      hairColor: "",
      accentColor: "#38BDF8",
      neonGlow: 0,
      hairBow: false,
      glasses: false,
      choker: false,
      backpack: false,
      catHeadset: false,
      cyberVisor: false,
      holoWings: false,
    },
  },
  {
    id: "midnight-cyan",
    label: { "pt-BR": "Ciano Estelar", "en-US": "Starlight Cyan" },
    hint: { "pt-BR": "Tons azul/ciano + cubos + choker", "en-US": "Cyan accents + cubes + choker" },
    swatch: "#38BDF8",
    patch: {
      preset: "midnight-cyan",
      topColor: "",
      bottomColor: "",
      shoesColor: "",
      hairColor: "",
      accentColor: "#38BDF8",
      neonGlow: 0.14,
      choker: true,
      holoCubes: true,
      capsuleFrame: true,
    },
  },
  {
    id: "sakura-dream",
    label: { "pt-BR": "Sakura Pop", "en-US": "Sakura Pop" },
    hint: { "pt-BR": "Rosa suave + cabelo rosado + laço", "en-US": "Soft rose tint + pink hair + bow" },
    swatch: "#F472B6",
    patch: {
      preset: "sakura-dream",
      topColor: "#FCE7F3",
      bottomColor: "#9D174D",
      shoesColor: "#F472B6",
      hairColor: "#F9A8D4",
      accentColor: "#F472B6",
      neonGlow: 0.12,
      hairBow: true,
      choker: true,
    },
  },
  {
    id: "violet-star",
    label: { "pt-BR": "Violeta Holo", "en-US": "Violet Holo" },
    hint: { "pt-BR": "Lavanda + asas holográficas + óculos", "en-US": "Lavender + holo wings + glasses" },
    swatch: "#A855F7",
    patch: {
      preset: "violet-star",
      topColor: "#EDE9FE",
      bottomColor: "#4C1D95",
      shoesColor: "#7C3AED",
      hairColor: "#C4B5FD",
      accentColor: "#A855F7",
      neonGlow: 0.22,
      glasses: true,
      holoWings: true,
    },
  },
  {
    id: "emerald-pulse",
    label: { "pt-BR": "Cyber Esmeralda", "en-US": "Emerald Cyber" },
    hint: { "pt-BR": "Escuro tech + headset gato + visor", "en-US": "Dark tech + cat headset + visor" },
    swatch: "#10B981",
    patch: {
      preset: "emerald-pulse",
      topColor: "#D1FAE5",
      bottomColor: "#064E3B",
      shoesColor: "#10B981",
      hairColor: "",
      accentColor: "#10B981",
      neonGlow: 0.28,
      catHeadset: true,
      cyberVisor: false,
    },
  },
  {
    id: "sunset-gold",
    label: { "pt-BR": "Âmbar & Ouro", "en-US": "Amber Gold" },
    hint: { "pt-BR": "Dourado quente + óculos + mochila", "en-US": "Warm gold + glasses + backpack" },
    swatch: "#F59E0B",
    patch: {
      preset: "sunset-gold",
      topColor: "#FEF3C7",
      bottomColor: "#78350F",
      shoesColor: "#D97706",
      hairColor: "#FDE68A",
      accentColor: "#F59E0B",
      neonGlow: 0.14,
      glasses: true,
      backpack: true,
    },
  },
];

export const WARDROBE_COLOR_SWATCHES = [
  { label: "Original", hex: "" },
  { label: "Preto", hex: "#14181F" },
  { label: "Branco", hex: "#F8FAFC" },
  { label: "Rosa", hex: "#F472B6" },
  { label: "Pink", hex: "#EC4899" },
  { label: "Vinho", hex: "#9F1239" },
  { label: "Lilás", hex: "#C084FC" },
  { label: "Roxo", hex: "#7C3AED" },
  { label: "Azul", hex: "#38BDF8" },
  { label: "Marinho", hex: "#1D4ED8" },
  { label: "Esmeralda", hex: "#10B981" },
  { label: "Dourado", hex: "#F59E0B" },
  { label: "Loiro", hex: "#FDE68A" },
  { label: "Castanho", hex: "#78350F" },
];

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
  if (/top|shirt|jacket|coat|dress|hoodie|huku|wear|upper|chest|torso|orion_body/.test(n)) {
    return "top";
  }
  if (
    /cloth|acc|backpack|gear|ribbon|bow|hat|wireframe|emit|logo|armor|cape|scarf|tie|glove|arm_/.test(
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
