import type {
  BottomGarmentStyle,
  GarmentPattern,
  IdleLifeConfig,
  OutfitPresetId,
  ShoesStyle,
  SocksStyle,
  TopGarmentStyle,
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
  topStyle: "original",
  bottomStyle: "original",
  socksStyle: "none",
  shoesStyle: "original",
  pattern: "solid",
  topColor: "",
  bottomColor: "",
  shoesColor: "",
  socksColor: "#18181B",
  underwearColor: "#18181B",
  hairColor: "",
  accentColor: "#EC4899",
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
    hint: { "pt-BR": "Roupa padrão do personagem", "en-US": "Default avatar outfit" },
    swatch: "#E2E8F0",
    patch: {
      preset: "original",
      topStyle: "original",
      bottomStyle: "original",
      socksStyle: "none",
      shoesStyle: "original",
      pattern: "solid",
      topColor: "",
      bottomColor: "",
      shoesColor: "",
      socksColor: "#18181B",
      underwearColor: "#18181B",
      hairColor: "",
      accentColor: "#22D3EE",
      neonGlow: 0,
      hairBow: false,
      glasses: false,
      choker: false,
      backpack: false,
      catHeadset: false,
      cyberVisor: false,
      holoWings: false,
      orbMode: false,
    },
  },
  {
    id: "casual-jeans",
    label: { "pt-BR": "Casual Jeans", "en-US": "Casual Denim" },
    hint: { "pt-BR": "Cropped lilás + short jeans + óculos", "en-US": "Lilac cropped + denim shorts + glasses" },
    swatch: "#60A5FA",
    patch: {
      preset: "casual-jeans",
      topStyle: "cropped",
      bottomStyle: "shorts",
      socksStyle: "ankle",
      shoesStyle: "original",
      pattern: "denim",
      topColor: "#A855F7",
      bottomColor: "#2563EB",
      shoesColor: "#F8FAFC",
      socksColor: "#F8FAFC",
      underwearColor: "#EC4899",
      accentColor: "#A855F7",
      neonGlow: 0.08,
      hairBow: false,
      glasses: true,
      choker: true,
      backpack: true,
      catHeadset: false,
      cyberVisor: false,
      holoWings: false,
      orbMode: false,
    },
  },
  {
    id: "colegial-xadrez",
    label: { "pt-BR": "Colegial Xadrez", "en-US": "Plaid Academy" },
    hint: { "pt-BR": "Blusa branca + saia xadrez 3D + meia 3/4", "en-US": "White blouse + 3D plaid skirt + knee socks" },
    swatch: "#3B82F6",
    patch: {
      preset: "colegial-xadrez",
      topStyle: "tshirt",
      bottomStyle: "pleated-skirt",
      socksStyle: "knee",
      shoesStyle: "original",
      pattern: "plaid",
      topColor: "#F8FAFC",
      bottomColor: "#1D4ED8",
      shoesColor: "#18181B",
      socksColor: "#0F172A",
      underwearColor: "#18181B",
      accentColor: "#38BDF8",
      neonGlow: 0.05,
      hairBow: true,
      glasses: false,
      choker: true,
      backpack: true,
      catHeadset: false,
      cyberVisor: false,
      holoWings: false,
      orbMode: false,
    },
  },
  {
    id: "sakura-pop",
    label: { "pt-BR": "Sakura Pop", "en-US": "Sakura Pop" },
    hint: { "pt-BR": "Cropped rosa + saia pregueada + laço", "en-US": "Pink cropped + pleated skirt + hair bow" },
    swatch: "#F472B6",
    patch: {
      preset: "sakura-pop",
      topStyle: "cropped",
      bottomStyle: "pleated-skirt",
      socksStyle: "thigh",
      shoesStyle: "original",
      pattern: "polka",
      topColor: "#F472B6",
      bottomColor: "#831843",
      shoesColor: "#F472B6",
      socksColor: "#FFF1F2",
      underwearColor: "#F472B6",
      hairColor: "#F9A8D4",
      accentColor: "#F43F5E",
      neonGlow: 0.16,
      hairBow: true,
      glasses: false,
      choker: true,
      backpack: false,
      catHeadset: false,
      cyberVisor: false,
      holoWings: false,
      orbMode: false,
    },
  },
  {
    id: "cyber-neon",
    label: { "pt-BR": "Cyber Neon", "en-US": "Cyber Neon" },
    hint: { "pt-BR": "Preto tech + esmeralda + headset gato", "en-US": "Tech black + emerald + cat headset" },
    swatch: "#10B981",
    patch: {
      preset: "cyber-neon",
      topStyle: "cropped",
      bottomStyle: "leggings",
      socksStyle: "none",
      shoesStyle: "original",
      pattern: "cyber",
      topColor: "#0F172A",
      bottomColor: "#090D16",
      shoesColor: "#10B981",
      underwearColor: "#10B981",
      accentColor: "#10B981",
      neonGlow: 0.36,
      hairBow: false,
      glasses: false,
      choker: true,
      backpack: false,
      catHeadset: true,
      cyberVisor: false,
      holoWings: true,
      holoCubes: true,
      capsuleFrame: true,
      orbMode: false,
    },
  },
  {
    id: "street-violet",
    label: { "pt-BR": "Street Violet", "en-US": "Street Violet" },
    hint: { "pt-BR": "Blusa manga longa + legging + visor", "en-US": "Long sleeve + leggings + cyber visor" },
    swatch: "#A855F7",
    patch: {
      preset: "street-violet",
      topStyle: "longsleeve",
      bottomStyle: "leggings",
      socksStyle: "none",
      shoesStyle: "original",
      pattern: "stripes",
      topColor: "#4C1D95",
      bottomColor: "#18181B",
      shoesColor: "#A855F7",
      underwearColor: "#7C3AED",
      accentColor: "#A855F7",
      neonGlow: 0.28,
      hairBow: false,
      glasses: false,
      choker: false,
      backpack: true,
      catHeadset: false,
      cyberVisor: true,
      holoWings: false,
      orbMode: false,
    },
  },
  {
    id: "esportivo",
    label: { "pt-BR": "Fitness / Sport", "en-US": "Sport / Fitness" },
    hint: { "pt-BR": "Regata esportiva + shortinho + tênis", "en-US": "Sport tank + shorts + sneakers" },
    swatch: "#22D3EE",
    patch: {
      preset: "esportivo",
      topStyle: "tank",
      bottomStyle: "shorts",
      socksStyle: "ankle",
      shoesStyle: "original",
      pattern: "solid",
      topColor: "#0EA5E9",
      bottomColor: "#0F172A",
      shoesColor: "#22D3EE",
      socksColor: "#F8FAFC",
      underwearColor: "#0284C7",
      accentColor: "#22D3EE",
      neonGlow: 0.1,
      hairBow: false,
      glasses: false,
      choker: false,
      backpack: false,
      catHeadset: true,
      cyberVisor: false,
      holoWings: false,
      orbMode: false,
    },
  },
  {
    id: "intimo-casa",
    label: { "pt-BR": "Íntimo / Praia", "en-US": "Basewear / Lounge" },
    hint: { "pt-BR": "Sutiã + calcinha (ou cueca) — nunca sem roupa", "en-US": "Bra & panties (or boxers) — always modest" },
    swatch: "#FB7185",
    patch: {
      preset: "intimo-casa",
      topStyle: "underwear",
      bottomStyle: "underwear",
      socksStyle: "none",
      shoesStyle: "barefoot",
      pattern: "solid",
      underwearColor: "#18181B",
      accentColor: "#FB7185",
      neonGlow: 0,
      hairBow: false,
      glasses: false,
      choker: false,
      backpack: false,
      catHeadset: false,
      cyberVisor: false,
      holoWings: false,
      orbMode: false,
    },
  },
];

export const TOP_STYLE_OPTIONS: Array<{
  id: TopGarmentStyle;
  label: { "pt-BR": string; "en-US": string };
  maleLabel?: { "pt-BR": string; "en-US": string };
  badge?: string;
}> = [
  { id: "original", label: { "pt-BR": "Blusa Original", "en-US": "Original Top" } },
  { id: "cropped", label: { "pt-BR": "Cropped", "en-US": "Cropped Top" }, maleLabel: { "pt-BR": "Regata Curta", "en-US": "Short Tank" } },
  { id: "tank", label: { "pt-BR": "Regata", "en-US": "Tank Top" } },
  { id: "tshirt", label: { "pt-BR": "Camiseta", "en-US": "T-Shirt" } },
  { id: "longsleeve", label: { "pt-BR": "Manga Longa", "en-US": "Long Sleeve" } },
  { id: "dress", label: { "pt-BR": "Vestido Colado", "en-US": "Fitted Dress" }, maleLabel: { "pt-BR": "Camisa Social", "en-US": "Long Tunic" } },
  {
    id: "underwear",
    label: { "pt-BR": "Tirar Blusa (Só Sutiã)", "en-US": "Remove Top (Bra Only)" },
    maleLabel: { "pt-BR": "Sem Camisa", "en-US": "Shirtless" },
    badge: "Base Segura",
  },
];

export const BOTTOM_STYLE_OPTIONS: Array<{
  id: BottomGarmentStyle;
  label: { "pt-BR": string; "en-US": string };
  maleLabel?: { "pt-BR": string; "en-US": string };
  badge?: string;
}> = [
  { id: "original", label: { "pt-BR": "Original 3D", "en-US": "Original 3D" } },
  { id: "pleated-skirt", label: { "pt-BR": "Saia Pregueada 3D", "en-US": "3D Pleated Skirt" }, badge: "3D" },
  { id: "shorts", label: { "pt-BR": "Shortinho", "en-US": "Shorts" }, maleLabel: { "pt-BR": "Bermuda / Short", "en-US": "Shorts" } },
  { id: "leggings", label: { "pt-BR": "Calça / Legging", "en-US": "Pants / Leggings" }, maleLabel: { "pt-BR": "Calça Slim", "en-US": "Slim Pants" } },
  {
    id: "underwear",
    label: { "pt-BR": "Tirar Baixo (Calcinha)", "en-US": "Remove Bottom (Panties)" },
    maleLabel: { "pt-BR": "Só de Cueca Boxer", "en-US": "Boxers Only" },
    badge: "Base Segura",
  },
];

export const SOCKS_STYLE_OPTIONS: Array<{
  id: SocksStyle;
  label: { "pt-BR": string; "en-US": string };
}> = [
  { id: "none", label: { "pt-BR": "Sem Meia", "en-US": "No Socks" } },
  { id: "ankle", label: { "pt-BR": "Meia Curta", "en-US": "Ankle Socks" } },
  { id: "knee", label: { "pt-BR": "Meia 3/4 Escolar", "en-US": "Knee-High Socks" } },
  { id: "thigh", label: { "pt-BR": "Meia Coxa", "en-US": "Thigh-High" } },
  { id: "tights", label: { "pt-BR": "Meia-Calça", "en-US": "Sheer Tights" } },
];

export const SHOES_STYLE_OPTIONS: Array<{
  id: ShoesStyle;
  label: { "pt-BR": string; "en-US": string };
}> = [
  { id: "original", label: { "pt-BR": "Com Sapatos", "en-US": "Wearing Shoes" } },
  { id: "barefoot", label: { "pt-BR": "Descalça(o)", "en-US": "Barefoot" } },
];

export const PATTERN_OPTIONS: Array<{
  id: GarmentPattern;
  label: { "pt-BR": string; "en-US": string };
}> = [
  { id: "solid", label: { "pt-BR": "Liso", "en-US": "Solid" } },
  { id: "plaid", label: { "pt-BR": "Xadrez", "en-US": "Plaid" } },
  { id: "denim", label: { "pt-BR": "Jeans", "en-US": "Denim" } },
  { id: "stripes", label: { "pt-BR": "Listras", "en-US": "Stripes" } },
  { id: "polka", label: { "pt-BR": "Poá", "en-US": "Polka" } },
  { id: "cyber", label: { "pt-BR": "Neon", "en-US": "Cyber" } },
];

export const WARDROBE_COLOR_SWATCHES = [
  { label: "Original", hex: "" },
  { label: "Preto", hex: "#14181F" },
  { label: "Branco", hex: "#F8FAFC" },
  { label: "Rosa", hex: "#F472B6" },
  { label: "Pink", hex: "#EC4899" },
  { label: "Vinho", hex: "#9F1239" },
  { label: "Lilás", hex: "#A855F7" },
  { label: "Roxo", hex: "#6D28D9" },
  { label: "Jeans", hex: "#2563EB" },
  { label: "Ciano", hex: "#22D3EE" },
  { label: "Esmeralda", hex: "#10B981" },
  { label: "Amarelo", hex: "#F59E0B" },
  { label: "Loiro", hex: "#FDE047" },
  { label: "Castanho", hex: "#78350F" },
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
