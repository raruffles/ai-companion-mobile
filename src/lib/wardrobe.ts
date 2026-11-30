import type {
  BottomPieceId,
  DressPieceId,
  FabricPatternId,
  HairStyleId,
  IdleLifeConfig,
  IntegrationsConfig,
  OutfitPresetId,
  OutfitStyleId,
  ShoesPieceId,
  SocksPieceId,
  TopPieceId,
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
  topPiece: "jacket-crop",
  bottomPiece: "pleated-skirt",
  dressPiece: "none",
  socksPiece: "knee-high",
  shoesPiece: "sneakers",
  baseLayerColor: "#F472B6",
  topColor: "",
  bottomColor: "",
  shoesColor: "",
  hairColor: "",
  accentColor: "#38BDF8",
  neonGlow: 0,
  handbag: false,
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

export const TOP_PIECE_OPTIONS: Array<{
  id: TopPieceId;
  label: { "pt-BR": string; "en-US": string };
  hint: { "pt-BR": string; "en-US": string };
}> = [
  {
    id: "none",
    label: { "pt-BR": "Sem Camiseta (Base)", "en-US": "No Top (Base)" },
    hint: { "pt-BR": "Remove a parte de cima", "en-US": "Shows fitted base top" },
  },
  {
    id: "tshirt",
    label: { "pt-BR": "Camiseta", "en-US": "T-Shirt" },
    hint: { "pt-BR": "Camiseta fashion básica", "en-US": "Clean fitted tee" },
  },
  {
    id: "crop-top",
    label: { "pt-BR": "Cropped", "en-US": "Crop Top" },
    hint: { "pt-BR": "Top cropped estiloso", "en-US": "Trendy ribbed crop" },
  },
  {
    id: "blouse",
    label: { "pt-BR": "Blusa Social", "en-US": "Collared Blouse" },
    hint: { "pt-BR": "Manga longa com gola e laço", "en-US": "Long sleeve + bow collar" },
  },
  {
    id: "jacket-crop",
    label: { "pt-BR": "Jaqueta + Top", "en-US": "Jacket + Top" },
    hint: { "pt-BR": "Jaqueta aberta estilosa", "en-US": "Open fashion jacket" },
  },
  {
    id: "sweater",
    label: { "pt-BR": "Suéter Cozy", "en-US": "Cozy Sweater" },
    hint: { "pt-BR": "Tricô manga longa", "en-US": "Warm knit sweater" },
  },
];

export const BOTTOM_PIECE_OPTIONS: Array<{
  id: BottomPieceId;
  label: { "pt-BR": string; "en-US": string };
  hint: { "pt-BR": string; "en-US": string };
}> = [
  {
    id: "none",
    label: { "pt-BR": "Sem Baixo (Base)", "en-US": "No Bottom (Base)" },
    hint: { "pt-BR": "Remove a parte de baixo", "en-US": "Shows fitted base bottom" },
  },
  {
    id: "pleated-skirt",
    label: { "pt-BR": "Saia Pregueada", "en-US": "Pleated Skirt" },
    hint: { "pt-BR": "Saia colegial 3D com pregas", "en-US": "Fluted 3D pleated skirt" },
  },
  {
    id: "mini-skirt",
    label: { "pt-BR": "Mini Saia", "en-US": "Mini Skirt" },
    hint: { "pt-BR": "Saia rodada fashion", "en-US": "Flared fashion mini skirt" },
  },
  {
    id: "shorts",
    label: { "pt-BR": "Shorts Jeans", "en-US": "Denim Shorts" },
    hint: { "pt-BR": "Shorts cintura alta com cinto", "en-US": "High-waist cuffed shorts" },
  },
  {
    id: "jeans",
    label: { "pt-BR": "Calça Jeans", "en-US": "Skinny Jeans" },
    hint: { "pt-BR": "Calça jeans comprida", "en-US": "Full-length fitted jeans" },
  },
  {
    id: "wide-pants",
    label: { "pt-BR": "Calça Pantalona", "en-US": "Wide Pants" },
    hint: { "pt-BR": "Calça social larga elegante", "en-US": "Tailored wide-leg pants" },
  },
];

export const DRESS_PIECE_OPTIONS: Array<{
  id: DressPieceId;
  label: { "pt-BR": string; "en-US": string };
  hint: { "pt-BR": string; "en-US": string };
}> = [
  {
    id: "none",
    label: { "pt-BR": "Usar Peças Separadas", "en-US": "Separate Pieces" },
    hint: { "pt-BR": "Combina Cima + Baixo", "en-US": "Mix Top + Bottom" },
  },
  {
    id: "school-plaid",
    label: { "pt-BR": "Vestido Xadrez", "en-US": "School Plaid Dress" },
    hint: { "pt-BR": "Xadrez colegial + gola + laço", "en-US": "Tartan collar dress + bow" },
  },
  {
    id: "sakura-flare",
    label: { "pt-BR": "Vestido Sakura", "en-US": "Sakura Flare Dress" },
    hint: { "pt-BR": "Vestido evasê pastel c/ faixa", "en-US": "Pastel floral flare dress" },
  },
  {
    id: "party-glam",
    label: { "pt-BR": "Vestido Festa", "en-US": "Party Glam Dress" },
    hint: { "pt-BR": "Vestido de festa elegante", "en-US": "Evening ruffle dress" },
  },
  {
    id: "cyber-set",
    label: { "pt-BR": "Conjunto Cyber", "en-US": "Cyber Idol Set" },
    hint: { "pt-BR": "Vestido tech c/ linhas neon", "en-US": "Futuristic neon set" },
  },
];

export const SOCKS_PIECE_OPTIONS: Array<{
  id: SocksPieceId;
  label: { "pt-BR": string; "en-US": string };
}> = [
  { id: "none", label: { "pt-BR": "Sem Meia", "en-US": "Bare Legs" } },
  { id: "ankle", label: { "pt-BR": "Meia Curta", "en-US": "Ankle Socks" } },
  { id: "knee-high", label: { "pt-BR": "Meia 3/4", "en-US": "Knee-High" } },
  { id: "thigh-high", label: { "pt-BR": "Meia Longa", "en-US": "Thigh-High" } },
  { id: "tights", label: { "pt-BR": "Meia-Calça", "en-US": "Tights" } },
];

export const SHOES_PIECE_OPTIONS: Array<{
  id: ShoesPieceId;
  label: { "pt-BR": string; "en-US": string };
}> = [
  { id: "none", label: { "pt-BR": "Descalça", "en-US": "Barefoot" } },
  { id: "sneakers", label: { "pt-BR": "Tênis", "en-US": "Sneakers" } },
  { id: "mary-janes", label: { "pt-BR": "Sapatilha", "en-US": "Mary Janes" } },
  { id: "heels", label: { "pt-BR": "Salto", "en-US": "Heels" } },
  { id: "boots", label: { "pt-BR": "Bota", "en-US": "Boots" } },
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
 * Independently updates any single garment slot on the layered 3D Fashion Doll:
 * - Picking a Dress clears separate Top & Bottom (zero overlap!).
 * - Picking any separate Top or Bottom clears Dress WITHOUT ever mutating the other slot!
 * - Unchecking Top to "none" preserves Bottom completely untouched (and vice-versa!).
 */
export function setWardrobePiece(
  current: WardrobeConfig,
  patch: Partial<
    Pick<
      WardrobeConfig,
      | "topPiece"
      | "bottomPiece"
      | "dressPiece"
      | "socksPiece"
      | "shoesPiece"
      | "baseLayerColor"
      | "handbag"
    >
  >,
): WardrobeConfig {
  let next: WardrobeConfig = {
    ...current,
    ...patch,
    preset: "custom",
  };

  if (patch.dressPiece && patch.dressPiece !== "none") {
    next = {
      ...next,
      dressPiece: patch.dressPiece,
      topPiece: "none",
      bottomPiece: "none",
    };
  } else if (patch.topPiece !== undefined || patch.bottomPiece !== undefined) {
    next = {
      ...next,
      dressPiece: "none",
    };
  }

  return next;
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
