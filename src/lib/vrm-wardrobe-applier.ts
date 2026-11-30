import * as THREE from "three";
import type { VRM } from "@pixiv/three-vrm";
import type { AvatarGender, WardrobeConfig } from "@/types/companion";
import { classifyVrmMaterial, type WardrobeMaterialSlot } from "./wardrobe";
import {
  composeVroidBodyCanvas,
  composeVroidTopCutoutCanvas,
  createFabricPatternTexture,
  inferGenderFromBodyMaterial,
  isVroidBodySkinMaterial,
} from "./vrm-body-composer";

export interface MaterialSnapshot {
  slot: WardrobeMaterialSlot;
  isBodySkin: boolean;
  isCutoutTop: boolean;
  gender: AvatarGender;
  color: THREE.Color | null;
  shadeColor: THREE.Color | null;
  emissive: THREE.Color | null;
  emissiveIntensity: number;
  originalAlphaTest: number;
  originalMap: THREE.Texture | null;
  originalShadeMap: THREE.Texture | null;
  composedTexture: THREE.CanvasTexture | null;
  composedSignature: string;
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
      const isBodySkin = isVroidBodySkinMaterial(matName);
      // Standard female VRM 1.0 Tops_01_CLOTH (e.g. nova.vrm) has VRoid-masked chest skin underneath,
      // so we style & alpha-cutout Tops_01_CLOTH directly instead of hiding it (zero chest hole!)
      const isCutoutTop = /^tops_01_cloth$/i.test(matName);
      materials.set(rawMat, {
        slot,
        isBodySkin,
        isCutoutTop,
        gender: inferGenderFromBodyMaterial(matName),
        color: mat.color ? mat.color.clone() : null,
        shadeColor: mat.shadeColorFactor ? mat.shadeColorFactor.clone() : null,
        emissive: mat.emissive ? mat.emissive.clone() : null,
        emissiveIntensity: typeof mat.emissiveIntensity === "number" ? mat.emissiveIntensity : 0,
        originalAlphaTest: mat.alphaTest ?? 0,
        originalMap: mat.map ?? null,
        originalShadeMap: mat.shadeMultiplyTexture ?? null,
        composedTexture: null,
        composedSignature: "",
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
    if (snap.composedTexture) {
      snap.composedTexture.dispose();
      snap.composedTexture = null;
      snap.composedSignature = "";
    }
  }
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

export function applyWardrobeToVrm(
  vrm: VRM,
  snapshots: Map<THREE.Material, MaterialSnapshot>,
  wardrobe: WardrobeConfig,
  lowPower = false,
): void {
  vrm.scene.visible = !wardrobe.orbMode;

  let hasBodySkinComposer = false;
  for (const snap of snapshots.values()) {
    if (snap.isBodySkin && snap.originalMap?.image) {
      hasBodySkinComposer = true;
      break;
    }
  }

  const hidden = new Set(Array.isArray(wardrobe.hiddenMeshes) ? wardrobe.hiddenMeshes : []);

  // 1. Mesh visibility control (garment swapping + strict modesty protection!)
  vrm.scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const list = Array.isArray(obj.material) ? obj.material : [obj.material];
    const primaryMat = list[0];
    const snap = primaryMat ? snapshots.get(primaryMat) : undefined;

    // STRICT INVARIANT: Protected body/face/eye meshes are NEVER hidden
    if (snap?.slot === "protected") {
      obj.visible = true;
      return;
    }

    if (hasBodySkinComposer && snap) {
      if (snap.slot === "top") {
        // Keep alpha-cutout Tops_01_CLOTH visible (zero chest hole on nova.vrm); hide on full-body models (Kael/Hikari)
        obj.visible = snap.isCutoutTop
          ? !hidden.has(obj.name)
          : wardrobe.topStyle === "original" && !hidden.has(obj.name);
        return;
      }
      if (snap.slot === "bottom") {
        obj.visible = wardrobe.bottomStyle === "original" && !hidden.has(obj.name);
        return;
      }
      if (snap.slot === "shoes") {
        obj.visible = wardrobe.shoesStyle !== "barefoot" && !hidden.has(obj.name);
        return;
      }
    }

    if (obj.name && !PROTECTED_MESH_RE.test(obj.name)) {
      obj.visible = !hidden.has(obj.name);
    }
  });

  const accent = new THREE.Color(wardrobe.accentColor || "#EC4899");
  const glow = Math.min(1, Math.max(0, Number.isFinite(wardrobe.neonGlow) ? wardrobe.neonGlow : 0));

  const needsBodyComposition =
    wardrobe.topStyle !== "original" ||
    wardrobe.bottomStyle !== "original" ||
    wardrobe.socksStyle !== "none" ||
    (wardrobe.underwearColor && wardrobe.underwearColor !== "#18181B");

  const bodySig = [
    wardrobe.topStyle,
    wardrobe.bottomStyle,
    wardrobe.socksStyle,
    wardrobe.pattern,
    wardrobe.topColor,
    wardrobe.bottomColor,
    wardrobe.socksColor,
    wardrobe.underwearColor,
    wardrobe.accentColor,
    lowPower ? "lp" : "hq",
  ].join("|");

  // 2. Material colors, patterns & composed VRoid body canvas
  for (const [rawMat, snap] of snapshots.entries()) {
    const mat = rawMat as MToonLikeMaterial;

    if (snap.isBodySkin && snap.originalMap?.image) {
      if (needsBodyComposition) {
        if (snap.composedSignature !== bodySig || !snap.composedTexture) {
          snap.composedTexture?.dispose();
          const canvas = composeVroidBodyCanvas(
            snap.originalMap.image as CanvasImageSource,
            wardrobe,
            snap.gender,
            lowPower,
          );
          const tex = new THREE.CanvasTexture(canvas);
          tex.flipY = false;
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.needsUpdate = true;
          snap.composedTexture = tex;
          snap.composedSignature = bodySig;
        }
        mat.map = snap.composedTexture;
        if ("shadeMultiplyTexture" in mat) {
          mat.shadeMultiplyTexture = snap.composedTexture;
        }
        mat.needsUpdate = true;
      } else if (mat.map !== snap.originalMap) {
        mat.map = snap.originalMap;
        if ("shadeMultiplyTexture" in mat) {
          mat.shadeMultiplyTexture = snap.originalShadeMap;
        }
        mat.needsUpdate = true;
      }
      continue;
    }

    if (snap.slot === "protected") continue;

    // Alpha-cutout skinned top composition (nova.vrm / Lyra): zero chest holes for Cropped, Tank, Bra, Plaid!
    if (snap.isCutoutTop && snap.originalMap?.image) {
      if (wardrobe.topStyle !== "original") {
        const cutoutSig = `cutout:${wardrobe.topStyle}:${wardrobe.pattern}:${wardrobe.topColor}:${wardrobe.underwearColor}:${wardrobe.accentColor}:${lowPower ? "lp" : "hq"}`;
        if (snap.composedSignature !== cutoutSig || !snap.composedTexture) {
          snap.composedTexture?.dispose();
          const canvas = composeVroidTopCutoutCanvas(
            snap.originalMap.image as CanvasImageSource,
            wardrobe,
            lowPower,
          );
          const tex = new THREE.CanvasTexture(canvas);
          tex.flipY = false;
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.needsUpdate = true;
          snap.composedTexture = tex;
          snap.composedSignature = cutoutSig;
        }
        mat.map = snap.composedTexture;
        if ("shadeMultiplyTexture" in mat) {
          mat.shadeMultiplyTexture = snap.composedTexture;
        }
        mat.alphaTest = 0.45;
        mat.transparent = false;
        if (mat.color) mat.color.setHex(0xffffff);
        if (mat.shadeColorFactor) mat.shadeColorFactor.setHex(0xd4d4dc);
        mat.needsUpdate = true;
        continue;
      } else {
        mat.alphaTest = snap.originalAlphaTest;
      }
    }

    const targetHex = getSlotHex(snap.slot, wardrobe);

    // Apply procedural fabric pattern on native cloth slots when user chooses a pattern
    const wantsPattern =
      (snap.slot === "top" || snap.slot === "bottom") && wardrobe.pattern !== "solid";
    if (wantsPattern) {
      const patColor =
        targetHex || (snap.color ? `#${snap.color.getHexString()}` : "#3B82F6");
      const patSig = `pat:${wardrobe.pattern}:${patColor}:${wardrobe.accentColor}`;
      if (snap.composedSignature !== patSig || !snap.composedTexture) {
        snap.composedTexture?.dispose();
        snap.composedTexture = createFabricPatternTexture(
          wardrobe.pattern,
          patColor,
          wardrobe.accentColor || "#F8FAFC",
        );
        snap.composedSignature = patSig;
      }
      mat.map = snap.composedTexture;
      if ("shadeMultiplyTexture" in mat) {
        mat.shadeMultiplyTexture = snap.composedTexture;
      }
      if (mat.color) mat.color.setHex(0xffffff);
      if (mat.shadeColorFactor) mat.shadeColorFactor.setHex(0xb8b8c4);
    } else {
      if (mat.map !== snap.originalMap) {
        mat.map = snap.originalMap;
        if ("shadeMultiplyTexture" in mat) {
          mat.shadeMultiplyTexture = snap.originalShadeMap;
        }
      }
      if (targetHex) {
        const targetColor = new THREE.Color(targetHex);
        if (mat.color) mat.color.copy(targetColor);
        if (mat.shadeColorFactor) {
          mat.shadeColorFactor.copy(targetColor).multiplyScalar(0.58);
        }
      } else {
        if (mat.color && snap.color) mat.color.copy(snap.color);
        if (mat.shadeColorFactor && snap.shadeColor) {
          mat.shadeColorFactor.copy(snap.shadeColor);
        }
      }
    }

    if (mat.emissive) {
      if (glow > 0.02 && snap.slot !== "hair") {
        const mult = snap.slot === "accessory" ? 0.85 : snap.slot === "shoes" ? 0.55 : 0.35;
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
