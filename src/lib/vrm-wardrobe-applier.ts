import * as THREE from "three";
import type { VRM } from "@pixiv/three-vrm";
import type { FabricPatternId, WardrobeConfig } from "@/types/companion";
import { classifyVrmMaterial, type WardrobeMaterialSlot } from "./wardrobe";

export interface MaterialSnapshot {
  slot: WardrobeMaterialSlot;
  color: THREE.Color | null;
  shadeColor: THREE.Color | null;
  emissive: THREE.Color | null;
  emissiveIntensity: number;
  originalMap: THREE.Texture | null;
  originalShadeMap: THREE.Texture | null;
  generatedMap: THREE.CanvasTexture | null;
  generatedKey: string;
}

interface MToonLikeMaterial extends THREE.Material {
  color?: THREE.Color;
  shadeColorFactor?: THREE.Color;
  emissive?: THREE.Color;
  emissiveIntensity?: number;
  map?: THREE.Texture | null;
  shadeMultiplyTexture?: THREE.Texture | null;
}

const PROTECTED_MESH_RE = /face|head|eye|mouth|body/i;

export function snapshotVrmWardrobe(vrm: VRM): {
  materials: Map<THREE.Material, MaterialSnapshot>;
  toggleableMeshes: string[];
} {
  const materials = new Map<THREE.Material, MaterialSnapshot>();
  const meshNames = new Set<string>();

  vrm.scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.name && !PROTECTED_MESH_RE.test(obj.name)) {
      meshNames.add(obj.name);
    }
    const list = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const rawMat of list) {
      if (!rawMat || materials.has(rawMat)) continue;
      const mat = rawMat as MToonLikeMaterial;
      const matName = mat.name || obj.name || "";
      const slot = classifyVrmMaterial(matName);
      materials.set(rawMat, {
        slot,
        color: mat.color ? mat.color.clone() : null,
        shadeColor: mat.shadeColorFactor ? mat.shadeColorFactor.clone() : null,
        emissive: mat.emissive ? mat.emissive.clone() : null,
        emissiveIntensity: typeof mat.emissiveIntensity === "number" ? mat.emissiveIntensity : 0,
        originalMap: mat.map ?? null,
        originalShadeMap: mat.shadeMultiplyTexture ?? null,
        generatedMap: null,
        generatedKey: "",
      });
    }
  });

  return {
    materials,
    toggleableMeshes: Array.from(meshNames).slice(0, 12),
  };
}

export function disposeWardrobeSnapshots(snapshots: Map<THREE.Material, MaterialSnapshot>): void {
  for (const snap of snapshots.values()) {
    if (snap.generatedMap) {
      snap.generatedMap.dispose();
      snap.generatedMap = null;
      snap.generatedKey = "";
    }
  }
  snapshots.clear();
}

function getSlotHex(slot: WardrobeMaterialSlot, wardrobe: WardrobeConfig): string {
  switch (slot) {
    case "top":
      return wardrobe.topColor;
    case "bottom":
      return wardrobe.bottomColor;
    case "shoes":
      return wardrobe.shoesColor;
    case "hair":
      return wardrobe.hairColor;
    case "accessory":
      return wardrobe.preset === "original" ? "" : wardrobe.accentColor;
    default:
      return "";
  }
}

export function createStandaloneFabricTexture(
  pattern: FabricPatternId,
  baseHex: string,
  accentHex: string,
): THREE.CanvasTexture | null {
  if (typeof document === "undefined" || pattern === "solid") return null;
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = baseHex || "#f8fafc";
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  if (pattern === "plaid") {
    ctx.fillStyle = "rgba(15, 23, 42, 0.36)";
    for (let i = 0; i < size; i += 64) {
      ctx.fillRect(i, 0, 22, size);
      ctx.fillRect(0, i, size, 22);
    }
    ctx.fillStyle = accentHex || "#38bdf8";
    ctx.globalAlpha = 0.42;
    for (let i = 34; i < size; i += 64) {
      ctx.fillRect(i, 0, 6, size);
      ctx.fillRect(0, i, size, 6);
    }
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = "#ffffff";
    for (let i = 26; i < size; i += 64) {
      ctx.fillRect(i, 0, 2, size);
      ctx.fillRect(0, i, size, 2);
    }
  } else if (pattern === "denim") {
    ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
    ctx.lineWidth = 2;
    for (let i = -size; i < size * 2; i += 7) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(15, 23, 42, 0.18)";
    for (let i = -size; i < size * 2; i += 14) {
      ctx.beginPath();
      ctx.moveTo(i + 3, 0);
      ctx.lineTo(i + size + 3, size);
      ctx.stroke();
    }
  } else if (pattern === "floral") {
    for (let y = 32; y < size; y += 72) {
      for (let x = 32; x < size; x += 72) {
        const ox = x + ((Math.floor(y / 72) % 2) * 32);
        ctx.fillStyle = "rgba(244, 114, 182, 0.48)";
        for (let p = 0; p < 5; p++) {
          const a = (p * Math.PI * 2) / 5;
          ctx.beginPath();
          ctx.ellipse(ox + Math.cos(a) * 10, y + Math.sin(a) * 10, 7, 4.5, a, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "rgba(254, 240, 138, 0.85)";
        ctx.beginPath();
        ctx.arc(ox, y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (pattern === "lace") {
    ctx.strokeStyle = "rgba(255, 255, 255, 0.32)";
    ctx.lineWidth = 2;
    for (let y = 20; y < size; y += 40) {
      for (let x = 20; x < size; x += 40) {
        ctx.beginPath();
        ctx.arc(x, y, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  } else if (pattern === "cyber-grid") {
    ctx.strokeStyle = accentHex || "#22d3ee";
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2;
    for (let i = 0; i < size; i += 44) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a high-resolution 512x512 fashion fabric texture composited softly onto
 * the VRM's original diffuse texture so baked folds & shading stay rich with ZERO mesh overlap!
 */
function buildFabricTexture(
  baseTex: THREE.Texture | null,
  pattern: FabricPatternId,
  accentHex: string,
): THREE.CanvasTexture | null {
  if (typeof document === "undefined" || pattern === "solid") return null;

  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Start from the avatar's original dress texture so baked seams/folds/shading survive cleanly!
  const img = baseTex?.image as CanvasImageSource | undefined;
  let drewBase = false;
  if (img) {
    try {
      ctx.drawImage(img, 0, 0, size, size);
      drewBase = true;
    } catch {
      drewBase = false;
    }
  }
  if (!drewBase) {
    ctx.fillStyle = "#f1f5f9";
    ctx.fillRect(0, 0, size, size);
  }

  ctx.save();
  if (pattern === "plaid") {
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = "rgba(30, 58, 138, 0.24)";
    for (let i = 0; i < size; i += 48) {
      ctx.fillRect(i, 0, 14, size);
      ctx.fillRect(0, i, size, 14);
    }
    ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
    ctx.globalCompositeOperation = "screen";
    for (let i = 20; i < size; i += 48) {
      ctx.fillRect(i, 0, 3, size);
      ctx.fillRect(0, i, size, 3);
    }
  } else if (pattern === "denim") {
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = "rgba(37, 99, 235, 0.22)";
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(15, 23, 42, 0.16)";
    ctx.lineWidth = 2;
    for (let i = -size; i < size * 2; i += 8) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
    }
  } else if (pattern === "floral") {
    ctx.globalCompositeOperation = "source-over";
    for (let y = 24; y < size; y += 64) {
      for (let x = 24; x < size; x += 64) {
        const ox = x + ((y / 64) % 2) * 28;
        ctx.fillStyle = "rgba(244, 114, 182, 0.34)";
        for (let p = 0; p < 5; p++) {
          const a = (p * Math.PI * 2) / 5;
          ctx.beginPath();
          ctx.ellipse(ox + Math.cos(a) * 8, y + Math.sin(a) * 8, 6, 4, a, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "rgba(254, 240, 138, 0.5)";
        ctx.beginPath();
        ctx.arc(ox, y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (pattern === "lace") {
    ctx.globalCompositeOperation = "multiply";
    ctx.strokeStyle = "rgba(24, 24, 27, 0.24)";
    ctx.lineWidth = 2;
    for (let y = 16; y < size; y += 32) {
      for (let x = 16; x < size; x += 32) {
        ctx.beginPath();
        ctx.arc(x, y, 11, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  } else if (pattern === "cyber-grid") {
    ctx.globalCompositeOperation = "screen";
    ctx.strokeStyle = accentHex || "#22D3EE";
    ctx.globalAlpha = 0.32;
    ctx.lineWidth = 2;
    for (let i = 0; i < size; i += 44) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = baseTex ? baseTex.flipY : false;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Clean, overlap-free native VRM material styling with high-res procedural fashion fabrics.
 * Preserves each avatar's native clothing meshes and protects skin/eyes/face completely.
 */
export function applyWardrobeToVrm(
  vrm: VRM,
  snapshots: Map<THREE.Material, MaterialSnapshot>,
  wardrobe: WardrobeConfig,
): void {
  vrm.scene.visible = true;

  const hidden = new Set(Array.isArray(wardrobe.hiddenMeshes) ? wardrobe.hiddenMeshes : []);
  vrm.scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const list = Array.isArray(obj.material) ? obj.material : [obj.material];
    const primaryMat = list[0];
    const snap = primaryMat ? snapshots.get(primaryMat) : undefined;
    if (snap?.slot === "protected") {
      obj.visible = true;
      return;
    }
    if (obj.name && !PROTECTED_MESH_RE.test(obj.name)) {
      obj.visible = !hidden.has(obj.name);
    }
  });

  const accent = new THREE.Color(wardrobe.accentColor || "#38BDF8");
  const glow = Math.min(1, Math.max(0, Number.isFinite(wardrobe.neonGlow) ? wardrobe.neonGlow : 0));
  const pattern: FabricPatternId = wardrobe.fabricPattern ?? "solid";

  for (const [rawMat, snap] of snapshots.entries()) {
    if (snap.slot === "protected") continue;
    const mat = rawMat as MToonLikeMaterial;
    const targetHex = getSlotHex(snap.slot, wardrobe);

    if (targetHex) {
      const targetColor = new THREE.Color(targetHex);
      if (mat.color) mat.color.copy(targetColor);
      if (mat.shadeColorFactor) mat.shadeColorFactor.copy(targetColor).multiplyScalar(0.62);
    } else {
      if (mat.color && snap.color) mat.color.copy(snap.color);
      if (mat.shadeColorFactor && snap.shadeColor) mat.shadeColorFactor.copy(snap.shadeColor);
    }

    // Apply fashion fabric pattern cleanly onto clothing meshes (top/bottom) without any overlay geometry!
    if ((snap.slot === "top" || snap.slot === "bottom") && "map" in mat) {
      const cacheKey = `${pattern}|${wardrobe.accentColor || ""}`;
      if (pattern === "solid") {
        if (snap.generatedMap) {
          mat.map = snap.originalMap;
          if ("shadeMultiplyTexture" in mat) {
            mat.shadeMultiplyTexture = snap.originalShadeMap;
          }
          snap.generatedMap.dispose();
          snap.generatedMap = null;
          snap.generatedKey = "";
        }
      } else if (snap.generatedKey !== cacheKey) {
        const nextTex = buildFabricTexture(snap.originalMap, pattern, wardrobe.accentColor);
        if (nextTex) {
          snap.generatedMap?.dispose();
          snap.generatedMap = nextTex;
          snap.generatedKey = cacheKey;
          mat.map = nextTex;
          if ("shadeMultiplyTexture" in mat) {
            mat.shadeMultiplyTexture = nextTex;
          }
        }
      }
    }

    if (mat.emissive) {
      if (glow > 0.02 && snap.slot !== "hair") {
        const mult = snap.slot === "accessory" ? 0.75 : snap.slot === "shoes" ? 0.45 : 0.25;
        mat.emissive.copy(accent);
        mat.emissiveIntensity = glow * mult;
      } else if (snap.emissive) {
        mat.emissive.copy(snap.emissive);
        mat.emissiveIntensity = snap.emissiveIntensity;
      }
    }

    mat.needsUpdate = true;
  }
}
