import type {
  FabricPatternId,
  HairStyleId,
  IdleLifeConfig,
  IntegrationsConfig,
  OutfitPresetId,
  OutfitStyleId,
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
  outfitStyle: "original",
  fabricPattern: "solid",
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
  idlePersonality: "proactive",
  napAfterSec: 32,
  sleepAfterSec: 90, // 1.5 min -> pulls out cozy side-view 3D bed, then wakes up & cycles!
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

export interface OutfitStyleMeta {
  id: OutfitStyleId;
  label: { "pt-BR": string; "en-US": string };
  hint: { "pt-BR": string; "en-US": string };
  swatch: string;
  topColor: string;
  bottomColor: string;
  shoesColor: string;
  fabricPattern: FabricPatternId;
  neonGlow: number;
}

/**
 * Curated boutique clothing looks mapped cleanly onto each VRM's native clothing mesh
 * with high-res 512x512 fabric textures (ZERO mesh overlap, ZERO underwear bleed-through!).
 * Never mutates hair, glasses, or accessories.
 */
export const OUTFIT_STYLE_OPTIONS: OutfitStyleMeta[] = [
  {
    id: "original",
    label: { "pt-BR": "Original da Personagem", "en-US": "Native Outfit" },
    hint: { "pt-BR": "Roupa e texturas originais intactas", "en-US": "Original native dress" },
    swatch: "#E2E8F0",
    topColor: "",
    bottomColor: "",
    shoesColor: "",
    fabricPattern: "solid",
    neonGlow: 0,
  },
  {
    id: "sakura-dress",
    label: { "pt-BR": "Vestido Sakura", "en-US": "Sakura Dress" },
    hint: { "pt-BR": "Estampa floral rosa pastel + tecido delicado", "en-US": "Soft pastel floral dress" },
    swatch: "#F9A8D4",
    topColor: "#FCE7F3",
    bottomColor: "#F472B6",
    shoesColor: "#EC4899",
    fabricPattern: "floral",
    neonGlow: 0.08,
  },
  {
    id: "denim-casual",
    label: { "pt-BR": "Casual Jeans & Creme", "en-US": "Casual Denim" },
    hint: { "pt-BR": "Blusa creme limpa + sarja jeans índigo", "en-US": "Clean top + indigo denim twill" },
    swatch: "#3B82F6",
    topColor: "#F8FAFC",
    bottomColor: "#2563EB",
    shoesColor: "#1E293B",
    fabricPattern: "denim",
    neonGlow: 0,
  },
  {
    id: "academy-plaid",
    label: { "pt-BR": "Colegial Xadrez", "en-US": "Academy Plaid" },
    hint: { "pt-BR": "Xadrez tartan fino + acabamento marinho", "en-US": "Crisp tartan plaid uniform" },
    swatch: "#1D4ED8",
    topColor: "#EFF6FF",
    bottomColor: "#1E3A8A",
    shoesColor: "#0F172A",
    fabricPattern: "plaid",
    neonGlow: 0,
  },
  {
    id: "street-neon",
    label: { "pt-BR": "Streetwear Neon", "en-US": "Neon Streetwear" },
    hint: { "pt-BR": "Preto urbano + malha cyber luminosa", "en-US": "Urban matte black + neon trim" },
    swatch: "#10B981",
    topColor: "#18181B",
    bottomColor: "#0F172A",
    shoesColor: "#10B981",
    fabricPattern: "cyber-grid",
    neonGlow: 0.24,
  },
  {
    id: "gothic-lace",
    label: { "pt-BR": "Gótico Elegante", "en-US": "Gothic Lace" },
    hint: { "pt-BR": "Veludo vinho/preto com detalhe rendado", "en-US": "Burgundy velvet + fine lace" },
    swatch: "#9F1239",
    topColor: "#4C0519",
    bottomColor: "#18181B",
    shoesColor: "#881337",
    fabricPattern: "lace",
    neonGlow: 0.06,
  },
  {
    id: "cyber-idol",
    label: { "pt-BR": "Idol Futurista", "en-US": "Cyber Idol" },
    hint: { "pt-BR": "Branco pérola + linhas holo ciano/violeta", "en-US": "Pearl white + holo grid" },
    swatch: "#22D3EE",
    topColor: "#ECFEFF",
    bottomColor: "#6D28D9",
    shoesColor: "#06B6D4",
    fabricPattern: "cyber-grid",
    neonGlow: 0.22,
  },
  {
    id: "cozy-knit",
    label: { "pt-BR": "Tricô Cozy Lavanda", "en-US": "Cozy Lavender Knit" },
    hint: { "pt-BR": "Lavanda aconchegante com textura suave", "en-US": "Warm soft lavender knit" },
    swatch: "#C4B5FD",
    topColor: "#EDE9FE",
    bottomColor: "#7C3AED",
    shoesColor: "#5B21B6",
    fabricPattern: "lace",
    neonGlow: 0.04,
  },
];

export const FABRIC_PATTERN_OPTIONS: Array<{
  id: FabricPatternId;
  label: { "pt-BR": string; "en-US": string };
}> = [
  { id: "solid", label: { "pt-BR": "Liso", "en-US": "Solid" } },
  { id: "plaid", label: { "pt-BR": "Xadrez", "en-US": "Plaid" } },
  { id: "denim", label: { "pt-BR": "Jeans", "en-US": "Denim" } },
  { id: "floral", label: { "pt-BR": "Floral", "en-US": "Floral" } },
  { id: "lace", label: { "pt-BR": "Renda", "en-US": "Lace" } },
  { id: "cyber-grid", label: { "pt-BR": "Cyber", "en-US": "Cyber" } },
];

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
 * Clean full-theme color & accessory presets (zero crude painted overlaps).
 */
export const OUTFIT_PRESETS: OutfitPresetMeta[] = [
  {
    id: "original",
    label: { "pt-BR": "Original", "en-US": "Original" },
    hint: { "pt-BR": "Visual nativo da personagem", "en-US": "Native character look" },
    swatch: "#E2E8F0",
    patch: {
      preset: "original",
      outfitStyle: "original",
      fabricPattern: "solid",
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
      outfitStyle: "cyber-idol",
      fabricPattern: "cyber-grid",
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
    hint: { "pt-BR": "Vestido floral rosa + cabelo rosado + laço", "en-US": "Soft floral rose + pink hair + bow" },
    swatch: "#F472B6",
    patch: {
      preset: "sakura-dream",
      outfitStyle: "sakura-dress",
      fabricPattern: "floral",
      topColor: "#FCE7F3",
      bottomColor: "#9D174D",
      shoesColor: "#F472B6",
      hairColor: "#F9A8D4",
      accentColor: "#F472B6",
      neonGlow: 0.1,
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
      outfitStyle: "cozy-knit",
      fabricPattern: "lace",
      topColor: "#EDE9FE",
      bottomColor: "#4C1D95",
      shoesColor: "#7C3AED",
      hairColor: "#C4B5FD",
      accentColor: "#A855F7",
      neonGlow: 0.2,
      glasses: true,
      holoWings: true,
    },
  },
  {
    id: "emerald-pulse",
    label: { "pt-BR": "Cyber Esmeralda", "en-US": "Emerald Cyber" },
    hint: { "pt-BR": "Streetwear cyber + headset gato", "en-US": "Dark cyber + cat headset" },
    swatch: "#10B981",
    patch: {
      preset: "emerald-pulse",
      outfitStyle: "street-neon",
      fabricPattern: "cyber-grid",
      topColor: "#D1FAE5",
      bottomColor: "#064E3B",
      shoesColor: "#10B981",
      hairColor: "",
      accentColor: "#10B981",
      neonGlow: 0.24,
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
      outfitStyle: "academy-plaid",
      fabricPattern: "plaid",
      topColor: "#FEF3C7",
      bottomColor: "#78350F",
      shoesColor: "#D97706",
      hairColor: "#FDE68A",
      accentColor: "#F59E0B",
      neonGlow: 0.12,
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

/**
 * Independently swaps clothing style without touching hair, glasses, or accessories!
 */
export function applyOutfitStyle(
  current: WardrobeConfig,
  styleId: OutfitStyleId,
): WardrobeConfig {
  const meta = OUTFIT_STYLE_OPTIONS.find((o) => o.id === styleId);
  if (!meta) return current;
  return {
    ...current,
    preset: styleId === "original" ? "original" : "custom",
    outfitStyle: meta.id,
    fabricPattern: meta.fabricPattern,
    topColor: meta.topColor,
    bottomColor: meta.bottomColor,
    shoesColor: meta.shoesColor,
    neonGlow: meta.neonGlow,
  };
}
