import * as THREE from "three";
import type { VRM } from "@pixiv/three-vrm";
import type { WardrobeConfig } from "@/types/companion";
import { classifyVrmMaterial, type WardrobeMaterialSlot } from "./wardrobe";

export interface MaterialSnapshot {
  slot: WardrobeMaterialSlot;
  color: THREE.Color | null;
  shadeColor: THREE.Color | null;
  emissive: THREE.Color | null;
  emissiveIntensity: number;
}

interface MToonLikeMaterial extends THREE.Material {
  color?: THREE.Color;
  shadeColorFactor?: THREE.Color;
  emissive?: THREE.Color;
  emissiveIntensity?: number;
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
      });
    }
  });

  return {
    materials,
    toggleableMeshes: Array.from(meshNames).slice(0, 12),
  };
}

export function disposeWardrobeSnapshots(snapshots: Map<THREE.Material, MaterialSnapshot>): void {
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

/**
 * Clean, overlap-free native VRM material recoloring.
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
