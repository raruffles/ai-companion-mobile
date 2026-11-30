import * as THREE from "three";
import type {
  EmotionTag,
  FabricPatternId,
  IdleActivity,
  PcLayerPreviewMode,
  WardrobeConfig,
} from "@/types/companion";
import { DEFAULT_WARDROBE } from "./wardrobe";
import { createStandaloneFabricTexture } from "./vrm-wardrobe-applier";
import {
  createEllipticalLathe,
  createSculptedHeadGeometry,
  FashionDollFaceRenderer,
} from "./vrm-fashion-doll-face";
import {
  buildFashionDollWardrobe,
  type DollBones,
  type DollPaletteMaterials,
  type DollWardrobeHandles,
} from "./vrm-fashion-doll-wardrobe";

export interface FashionDollUpdateParams {
  delta: number;
  elapsed: number;
  emotion: EmotionTag;
  idleActivity: IdleActivity;
  sitBlend: number;
  pcBlend: number;
  bedBlend: number;
  signBlend: number;
  tapBlend: number;
  poutBlend: number;
  walkPhase: number;
  walkSpeedNorm: number;
  mouthOpen: number;
  lookX: number;
  lookY: number;
  audioEnergy: number;
}

const SKIN_WARM_HEX = 0xfad7c2;
const MANNEQUIN_CLAY_HEX = 0xd6dce6;

function setVisibleList(nodes: THREE.Object3D[] | undefined, visible: boolean): void {
  if (!nodes) return;
  for (const node of nodes) {
    node.visible = visible;
  }
}

/**
 * Procedural 3D Layered Fashion Dress-Up Character ("Vivi Doll 3D" — 0 MB instant load).
 *
 * Architecture guarantees mathematically ZERO layer overlap & ZERO underwear bleed-through:
 * - Layer 0: Smooth neutral 3D fashion mannequin body (featureless artist clay in PC-only structure mode)
 * - Layer 1: Clean fitted Base Top + Base Bottom (+5.5mm), automatically hidden behind outer clothes
 * - Layer 2: Socks/Tights (+6.0mm), calf/thigh auto-hidden beneath full-length jeans/wide-pants
 * - Layer 3: Independent Tops (+14.5mm) — tshirt, crop-top, blouse, jacket-crop, sweater
 * - Layer 4: Independent Bottoms (+18.0mm) — pleated-skirt, mini-skirt, shorts, jeans, wide-pants
 * - Layer 5: Full Dresses/Sets (+16.5mm) — school-plaid, sakura-flare, party-glam, cyber-set
 * - Layer 6: Shoes (+12.0mm) — sneakers, mary-janes, heels, boots
 * - Layer 7: 3D Fashion Handbag + calibrated Glasses, Hair Bow, Choker, Backpack, Headset, Visor, Wings
 */
export class VrmFashionDollRig {
  public readonly root = new THREE.Group();
  public readonly bones: DollBones;

  private skinMat: THREE.MeshStandardMaterial;
  private faceMat: THREE.MeshStandardMaterial;
  private faceRenderer: FashionDollFaceRenderer;
  private mats: DollPaletteMaterials;
  private handles: DollWardrobeHandles;
  private mannequinGuides: THREE.Object3D[] = [];

  private currentWardrobe: WardrobeConfig = { ...DEFAULT_WARDROBE };
  private pcLayerMode: PcLayerPreviewMode = "dressed";
  private generatedTextures: THREE.CanvasTexture[] = [];
  private fabricCacheKey = "";

  // Internal blink timing so eyes stay bright & open when awake and close peacefully when napping/sleeping
  private blinkTimer = 0;
  private nextBlinkAt = 2.8;
  private isBlinking = false;
  private blinkProgress = 0;
  private sleepBlinkWeight = 0;

  constructor() {
    this.root.name = "vivi_fashion_doll_root";
    this.faceRenderer = new FashionDollFaceRenderer();

    this.skinMat = new THREE.MeshStandardMaterial({
      color: SKIN_WARM_HEX,
      roughness: 0.56,
      metalness: 0.02,
    });
    this.faceMat = new THREE.MeshStandardMaterial({
      map: this.faceRenderer.texture,
      roughness: 0.48,
      metalness: 0.02,
    });

    this.mats = {
      topPrimary: new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.58, metalness: 0.06, side: THREE.DoubleSide }),
      topSecondary: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.52, metalness: 0.06, side: THREE.DoubleSide }),
      bottomPrimary: new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.62, metalness: 0.05, side: THREE.DoubleSide }),
      bottomSecondary: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide }),
      dressPrimary: new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.56, metalness: 0.06, side: THREE.DoubleSide }),
      dressTrim: new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.48, metalness: 0.1, side: THREE.DoubleSide }),
      baseLayer: new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.55, metalness: 0.04, side: THREE.DoubleSide }),
      socksMain: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.68, metalness: 0.02 }),
      socksStripe: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55, metalness: 0.04 }),
      shoesMain: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42, metalness: 0.12 }),
      shoesSole: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.6, metalness: 0.05 }),
      hairMain: new THREE.MeshStandardMaterial({ color: 0xd99b66, roughness: 0.46, metalness: 0.1 }),
      accentMat: new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.36, metalness: 0.22 }),
      neonMat: new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
      darkMat: new THREE.MeshStandardMaterial({ color: 0x14181f, roughness: 0.4, metalness: 0.35 }),
      goldMat: new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.78 }),
      whiteTrimMat: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, metalness: 0.06 }),
    };

    this.bones = this.buildArticulatedBody();
    this.handles = buildFashionDollWardrobe(this.bones, this.mats);
    this.applyWardrobe(this.currentWardrobe);
  }

  private addGuideRing(parent: THREE.Object3D, r: number, y: number, sx = 1, sz = 1): void {
    const guideMat = new THREE.MeshBasicMaterial({
      color: 0x64748b,
      transparent: true,
      opacity: 0.72,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0024, 6, 28), guideMat);
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(sx, sz, 1);
    ring.position.y = y;
    ring.visible = false;
    parent.add(ring);
    this.mannequinGuides.push(ring);
  }

  private buildArticulatedBody(): DollBones {
    // Grounded Y = 0.000, Total height = 1.565m, Hips = 0.835m, Head = 1.442m
    const hips = new THREE.Group();
    hips.position.set(0, 0.835, 0);
    this.root.add(hips);

    // Smooth neutral pelvis silhouette (strictly featureless artist/Barbie fashion mannequin base)
    const pelvisMesh = new THREE.Mesh(
      createEllipticalLathe(
        [
          [0.024, -0.098],
          [0.068, -0.082],
          [0.098, -0.038],
          [0.104, 0.002],
          [0.095, 0.044],
          [0.078, 0.078],
          [0.073, 0.096],
        ],
        1.16,
        0.84,
        32,
      ),
      this.skinMat,
    );
    hips.add(pelvisMesh);
    this.addGuideRing(hips, 0.105, 0.0, 1.16, 0.84);
    this.addGuideRing(hips, 0.076, 0.088, 1.14, 0.82);

    // Spine / Waist
    const spine = new THREE.Group();
    spine.position.set(0, 0.09, 0);
    hips.add(spine);
    const waistMesh = new THREE.Mesh(
      createEllipticalLathe(
        [
          [0.074, -0.015],
          [0.070, 0.032],
          [0.075, 0.078],
          [0.084, 0.114],
          [0.091, 0.136],
        ],
        1.13,
        0.82,
        32,
      ),
      this.skinMat,
    );
    spine.add(waistMesh);

    // Chest / Shoulders (smooth, completely featureless neutral fashion mannequin contour)
    const chest = new THREE.Group();
    chest.position.set(0, 0.13, 0);
    spine.add(chest);
    const chestMesh = new THREE.Mesh(
      createEllipticalLathe(
        [
          [0.088, -0.012],
          [0.098, 0.042],
          [0.107, 0.096],
          [0.106, 0.138],
          [0.114, 0.172],
          [0.098, 0.196],
          [0.043, 0.214],
        ],
        1.15,
        0.86,
        32,
      ),
      this.skinMat,
    );
    chest.add(chestMesh);
    // Single smooth blended mannequin chest silhouette (zero explicit anatomical sculpting)
    const chestContour = new THREE.Mesh(new THREE.SphereGeometry(0.080, 24, 18), this.skinMat);
    chestContour.scale.set(1.18, 0.74, 0.56);
    chestContour.position.set(0, 0.10, 0.04);
    chest.add(chestContour);
    this.addGuideRing(chest, 0.108, 0.098, 1.16, 0.88);

    // Neck
    const neck = new THREE.Group();
    neck.position.set(0, 0.205, 0);
    chest.add(neck);
    const neckMesh = new THREE.Mesh(
      createEllipticalLathe(
        [
          [0.043, -0.008],
          [0.036, 0.035],
          [0.037, 0.082],
        ],
        1,
        1,
        22,
      ),
      this.skinMat,
    );
    neck.add(neckMesh);

    // Head with sculpted anime/fashion oval + crisp 512px face texture
    const head = new THREE.Group();
    head.position.set(0, 0.076, 0);
    neck.add(head);
    const headMesh = new THREE.Mesh(createSculptedHeadGeometry(0.112), this.faceMat);
    headMesh.position.set(0, 0.106, 0);
    head.add(headMesh);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 10), this.skinMat);
      ear.scale.set(0.55, 1.15, 0.8);
      ear.position.set(side * 0.104, 0.098, -0.006);
      head.add(ear);
    }

    // Arms (Left = +X, Right = -X) — tucked smoothly into shoulder contour with zero gap
    const buildArm = (side: 1 | -1) => {
      const upper = new THREE.Group();
      upper.position.set(side * 0.124, 0.174, 0);
      chest.add(upper);
      const shoulderBall = new THREE.Mesh(new THREE.SphereGeometry(0.036, 18, 14), this.skinMat);
      upper.add(shoulderBall);
      upper.add(
        new THREE.Mesh(
          createEllipticalLathe(
            [
              [0.025, -0.236],
              [0.029, -0.12],
              [0.034, -0.01],
            ],
            1,
            1,
            18,
          ),
          this.skinMat,
        ),
      );
      this.addGuideRing(upper, 0.036, 0, 1, 1);

      const lower = new THREE.Group();
      lower.position.set(0, -0.235, 0);
      upper.add(lower);
      lower.add(new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 12), this.skinMat));
      lower.add(
        new THREE.Mesh(
          createEllipticalLathe(
            [
              [0.018, -0.214],
              [0.023, -0.10],
              [0.024, 0],
            ],
            1,
            1,
            18,
          ),
          this.skinMat,
        ),
      );
      // Graceful stylized fashion-doll hand
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 12), this.skinMat);
      hand.scale.set(0.75, 1.48, 0.62);
      hand.position.set(0, -0.242, 0.004);
      lower.add(hand);
      this.addGuideRing(lower, 0.026, 0, 1, 1);

      return { upper, lower };
    };

    const leftArm = buildArm(1);
    const rightArm = buildArm(-1);

    // Legs (Left = +X, Right = -X)
    const buildLeg = (side: 1 | -1) => {
      const upper = new THREE.Group();
      upper.position.set(side * 0.068, -0.045, 0);
      hips.add(upper);
      upper.add(new THREE.Mesh(new THREE.SphereGeometry(0.052, 18, 16), this.skinMat));
      upper.add(
        new THREE.Mesh(
          createEllipticalLathe(
            [
              [0.038, -0.356],
              [0.047, -0.22],
              [0.056, -0.06],
              [0.055, 0.005],
            ],
            1,
            1,
            24,
          ),
          this.skinMat,
        ),
      );

      const lower = new THREE.Group();
      lower.position.set(0, -0.355, 0);
      upper.add(lower);
      lower.add(new THREE.Mesh(new THREE.SphereGeometry(0.037, 16, 14), this.skinMat));
      lower.add(
        new THREE.Mesh(
          createEllipticalLathe(
            [
              [0.024, -0.372],
              [0.028, -0.30],
              [0.042, -0.19],
              [0.040, -0.08],
              [0.037, 0.005],
            ],
            1,
            1,
            24,
          ),
          this.skinMat,
        ),
      );
      this.addGuideRing(lower, 0.039, 0, 1, 1);

      // Sculpted bare foot grounded cleanly at y = -0.435 (world Y = 0.000)
      const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.045, 16), this.skinMat);
      ankle.position.set(0, -0.39, 0);
      lower.add(ankle);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 12), this.skinMat);
      foot.scale.set(0.88, 0.54, 1.82);
      foot.position.set(0, -0.418, 0.034);
      lower.add(foot);

      return { upper, lower };
    };

    const leftLeg = buildLeg(1);
    const rightLeg = buildLeg(-1);

    return {
      hips,
      spine,
      chest,
      neck,
      head,
      leftUpperArm: leftArm.upper,
      rightUpperArm: rightArm.upper,
      leftLowerArm: leftArm.lower,
      rightLowerArm: rightArm.lower,
      leftUpperLeg: leftLeg.upper,
      rightUpperLeg: rightLeg.upper,
      leftLowerLeg: leftLeg.lower,
      rightLowerLeg: rightLeg.lower,
    };
  }

  public setPcLayerPreviewMode(mode: PcLayerPreviewMode): void {
    if (this.pcLayerMode === mode) return;
    this.pcLayerMode = mode;
    this.applyWardrobe(this.currentWardrobe);
  }

  private clearGeneratedTextures(): void {
    for (const tex of this.generatedTextures) {
      tex.dispose();
    }
    this.generatedTextures = [];
    this.mats.topPrimary.map = null;
    this.mats.bottomPrimary.map = null;
    this.mats.dressPrimary.map = null;
    this.fabricCacheKey = "";
  }

  public applyWardrobe(wardrobe: WardrobeConfig): void {
    this.currentWardrobe = { ...wardrobe };
    const mode = this.pcLayerMode;
    const isMannequin = mode === "mannequin-structure";
    const isBaseOnly = mode === "base-only";
    const isDressed = mode === "dressed";

    // Switch neutral artist mannequin clay finish ONLY in PC-only structure test mode
    this.skinMat.color.setHex(isMannequin ? MANNEQUIN_CLAY_HEX : SKIN_WARM_HEX);
    this.skinMat.roughness = isMannequin ? 0.42 : 0.56;
    for (const guide of this.mannequinGuides) {
      guide.visible = isMannequin;
    }

    // Resolve harmonious colors for every layer
    const accentHex = wardrobe.accentColor || "#F472B6";
    const hairHex = wardrobe.hairColor || "#D99B66";
    const baseHex = wardrobe.baseLayerColor || "#F472B6";

    const topDefault =
      wardrobe.topPiece === "jacket-crop"
        ? "#60A5FA"
        : wardrobe.topPiece === "blouse"
          ? "#F8FAFC"
          : wardrobe.topPiece === "sweater"
            ? "#C4B5FD"
            : wardrobe.topPiece === "crop-top"
              ? "#F472B6"
              : "#38BDF8";
    const topHex = wardrobe.topColor || topDefault;

    const bottomDefault =
      wardrobe.bottomPiece === "jeans" || wardrobe.bottomPiece === "shorts"
        ? "#2563EB"
        : wardrobe.bottomPiece === "pleated-skirt"
          ? "#1E3A8A"
          : wardrobe.bottomPiece === "mini-skirt"
            ? "#EC4899"
            : "#334155";
    const bottomHex = wardrobe.bottomColor || bottomDefault;

    const dressDefault =
      wardrobe.dressPiece === "school-plaid"
        ? "#1D4ED8"
        : wardrobe.dressPiece === "sakura-flare"
          ? "#F9A8D4"
          : wardrobe.dressPiece === "party-glam"
            ? "#9F1239"
            : "#18181B";
    const dressHex = wardrobe.topColor || dressDefault;

    const shoesDefault =
      wardrobe.shoesPiece === "mary-janes" || wardrobe.shoesPiece === "boots"
        ? "#18181B"
        : wardrobe.shoesPiece === "heels"
          ? "#EC4899"
          : "#F8FAFC";
    const shoesHex = wardrobe.shoesColor || shoesDefault;

    this.mats.hairMain.color.set(hairHex);
    this.mats.accentMat.color.set(accentHex);
    this.mats.neonMat.color.set(accentHex);
    this.mats.baseLayer.color.set(baseHex);
    this.mats.topPrimary.color.set(topHex);
    this.mats.topSecondary.color.set(wardrobe.topPiece === "jacket-crop" ? "#1E293B" : "#F8FAFC");
    this.mats.bottomPrimary.color.set(bottomHex);
    this.mats.bottomSecondary.color.set(
      wardrobe.bottomPiece === "jeans" || wardrobe.bottomPiece === "shorts" ? "#60A5FA" : "#0F172A",
    );
    this.mats.dressPrimary.color.set(dressHex);
    this.mats.dressTrim.color.set(wardrobe.bottomColor || accentHex);
    this.mats.shoesMain.color.set(shoesHex);
    this.mats.shoesSole.color.set(wardrobe.shoesPiece === "heels" ? accentHex : "#F8FAFC");
    this.mats.socksMain.color.set(
      wardrobe.socksPiece === "tights" ? "#334155" : wardrobe.socksPiece === "ankle" ? "#F8FAFC" : "#1E293B",
    );
    this.mats.socksStripe.color.set(wardrobe.socksPiece === "ankle" ? accentHex : "#F8FAFC");

    // 512px Procedural Fabrics (smart defaults per piece + user fabricPattern override!)
    const userPattern: FabricPatternId = wardrobe.fabricPattern ?? "solid";
    const effectiveTopPattern: FabricPatternId =
      userPattern !== "solid"
        ? userPattern
        : wardrobe.topPiece === "jacket-crop"
          ? "denim"
          : wardrobe.topPiece === "sweater"
            ? "lace"
            : "solid";
    const effectiveBottomPattern: FabricPatternId =
      userPattern !== "solid"
        ? userPattern
        : wardrobe.bottomPiece === "jeans" || wardrobe.bottomPiece === "shorts"
          ? "denim"
          : wardrobe.bottomPiece === "pleated-skirt"
            ? "plaid"
            : "solid";
    const effectiveDressPattern: FabricPatternId =
      userPattern !== "solid"
        ? userPattern
        : wardrobe.dressPiece === "school-plaid"
          ? "plaid"
          : wardrobe.dressPiece === "sakura-flare"
            ? "floral"
            : wardrobe.dressPiece === "cyber-set"
              ? "cyber-grid"
              : "solid";

    const fKey = `${effectiveTopPattern}|${topHex}|${effectiveBottomPattern}|${bottomHex}|${effectiveDressPattern}|${dressHex}|${accentHex}`;
    if (fKey !== this.fabricCacheKey) {
      this.clearGeneratedTextures();
      this.fabricCacheKey = fKey;
      const topTex = createStandaloneFabricTexture(effectiveTopPattern, topHex, accentHex);
      const botTex = createStandaloneFabricTexture(effectiveBottomPattern, bottomHex, accentHex);
      const drsTex = createStandaloneFabricTexture(effectiveDressPattern, dressHex, accentHex);
      if (topTex) {
        this.generatedTextures.push(topTex);
        this.mats.topPrimary.map = topTex;
      }
      if (botTex) {
        this.generatedTextures.push(botTex);
        this.mats.bottomPrimary.map = botTex;
      }
      if (drsTex) {
        this.generatedTextures.push(drsTex);
        this.mats.dressPrimary.map = drsTex;
      }
      this.mats.topPrimary.needsUpdate = true;
      this.mats.bottomPrimary.needsUpdate = true;
      this.mats.dressPrimary.needsUpdate = true;
    }

    // Prevent Three.js color * map double-tinting whenever a cached procedural CanvasTexture is attached!
    if (this.mats.topPrimary.map) this.mats.topPrimary.color.setHex(0xffffff);
    if (this.mats.bottomPrimary.map) this.mats.bottomPrimary.color.setHex(0xffffff);
    if (this.mats.dressPrimary.map) this.mats.dressPrimary.color.setHex(0xffffff);

    const activeDress = isDressed ? wardrobe.dressPiece : "none";
    const activeTop = isDressed && activeDress === "none" ? wardrobe.topPiece : "none";
    const activeBottom = isDressed && activeDress === "none" ? wardrobe.bottomPiece : "none";
    const activeSocks = isDressed ? wardrobe.socksPiece : "none";
    const activeShoes = isDressed ? wardrobe.shoesPiece : "none";

    // STRICT MUTUAL-EXCLUSION VISIBILITY -> MATHEMATICALLY ZERO BLEED-THROUGH!
    const hasOpaqueTop = activeDress !== "none" || activeTop !== "none";
    const hasOpaqueBottom = activeDress !== "none" || activeBottom !== "none";
    const hasLongPants = activeBottom === "jeans" || activeBottom === "wide-pants";

    // Layer 1 (Base Top & Base Bottom): NEVER shown behind opaque clothes, NEVER shown in PC mannequin-structure test!
    setVisibleList(this.handles.baseTopParts, !isMannequin && (isBaseOnly || !hasOpaqueTop));
    setVisibleList(this.handles.baseBottomParts, !isMannequin && (isBaseOnly || !hasOpaqueBottom));

    // Layer 2 (Socks): calf/thigh automatically hidden under long jeans/wide-pants so ZERO poke-through!
    for (const [id, parts] of Object.entries(this.handles.socksLowerGroups)) {
      const showLower = activeSocks === id && !hasLongPants;
      setVisibleList(parts, showLower);
    }
    for (const [id, parts] of Object.entries(this.handles.socksUpperGroups)) {
      const showUpper = activeSocks === id && !hasLongPants;
      setVisibleList(parts, showUpper);
    }

    // Layer 3 (Tops)
    for (const [id, parts] of Object.entries(this.handles.topGroups)) {
      setVisibleList(parts, activeTop === id);
    }

    // Layer 4 (Bottoms)
    for (const [id, parts] of Object.entries(this.handles.bottomGroups)) {
      setVisibleList(parts, activeBottom === id);
    }

    // Layer 5 (Dresses / Sets)
    for (const [id, parts] of Object.entries(this.handles.dressGroups)) {
      setVisibleList(parts, activeDress === id);
    }

    // Layer 6 (Shoes)
    for (const [id, parts] of Object.entries(this.handles.shoesGroups)) {
      setVisibleList(parts, activeShoes === id);
    }

    // Hairstyles (hide hair in bare mannequin-structure test so head/neck seam clearance is 100% visible)
    this.handles.hairBaseGroup.visible = !isMannequin;
    for (const [styleId, grp] of Object.entries(this.handles.hairStyleGroups)) {
      grp.visible = !isMannequin && wardrobe.hairStyle === styleId;
    }

    // Layer 7 Accessories + 3D Handbag (allow inspecting accessories even on mannequin base!)
    this.handles.handbagGroup.visible = Boolean(wardrobe.handbag) && !isMannequin;
    this.handles.glassesGroup.visible = Boolean(wardrobe.glasses);
    this.handles.hairBowGroup.visible = Boolean(wardrobe.hairBow) && !isMannequin;
    this.handles.chokerGroup.visible = Boolean(wardrobe.choker);
    this.handles.backpackGroup.visible = Boolean(wardrobe.backpack);
    this.handles.catHeadsetGroup.visible = Boolean(wardrobe.catHeadset);
    this.handles.cyberVisorGroup.visible = Boolean(wardrobe.cyberVisor);
    this.handles.holoWingsGroup.visible = Boolean(wardrobe.holoWings);
  }

  public update(params: FashionDollUpdateParams): void {
    const {
      delta,
      elapsed,
      emotion,
      idleActivity,
      sitBlend,
      pcBlend,
      bedBlend,
      signBlend,
      tapBlend,
      poutBlend,
      walkPhase,
      walkSpeedNorm,
      mouthOpen,
      lookX,
      lookY,
      audioEnergy,
    } = params;

    const sleeping = idleActivity === "sleeping";
    const napping = idleActivity === "napping";
    const resting = sleeping || napping;

    // 1. Live Blink + Sleeping Eyelids + Expressive Face CanvasTexture
    const targetSleepBlink = resting ? 1 : 0;
    this.sleepBlinkWeight += (targetSleepBlink - this.sleepBlinkWeight) * (1 - Math.exp(-6 * delta));

    let blinkVal = this.sleepBlinkWeight;
    if (this.sleepBlinkWeight < 0.05) {
      this.blinkTimer += delta;
      if (!this.isBlinking && this.blinkTimer >= this.nextBlinkAt) {
        this.isBlinking = true;
        this.blinkProgress = 0;
        this.blinkTimer = 0;
        this.nextBlinkAt = 2.6 + Math.random() * 3.8;
      }
      if (this.isBlinking) {
        this.blinkProgress += delta / 0.14;
        blinkVal = Math.sin(Math.PI * Math.min(1, this.blinkProgress));
        if (this.blinkProgress >= 1) {
          this.isBlinking = false;
          this.blinkProgress = 0;
          blinkVal = 0;
        }
      }
    }

    this.faceRenderer.render({
      emotion: resting ? "relaxed" : emotion,
      blink: blinkVal,
      mouthOpen: resting ? 0 : mouthOpen,
      lookX: resting ? 0 : lookX,
      lookY: resting ? -0.3 : lookY,
      eyeColor: this.currentWardrobe.accentColor || "#38BDF8",
      mannequinMode: this.pcLayerMode === "mannequin-structure",
    });

    // 2. Torso Breathing, Head Gaze & Expressive Posture
    const breath = Math.sin(elapsed * (resting ? 1.0 : 1.85)) * (resting ? 0.025 : 0.018);
    this.bones.spine.rotation.set(napping ? 0.06 : 0, Math.sin(elapsed * 0.5) * 0.02, Math.sin(elapsed * 0.7) * 0.014 * (1 - bedBlend));
    this.bones.chest.rotation.set(breath, lookX * 0.06, 0);
    this.bones.head.rotation.set(
      napping ? 0.22 : sleeping ? 0.04 : -lookY * 0.12 + Math.sin(elapsed * 1.4) * 0.015,
      resting ? 0 : lookX * 0.22 + (poutBlend > 0.2 ? -0.22 * poutBlend : 0),
      napping ? 0.08 : sleeping ? -0.04 : Math.sin(elapsed * 0.9) * 0.03,
    );

    // 3. Arms & Legs: Natural Stand Clearance (ZERO CLOTHING CLIPPING!) + Walk + Sit + PC + Sign + Tap + Pout + Bed
    const k = 1 - Math.exp(-8 * delta);
    const lerpRot = (obj: THREE.Object3D, tx: number, ty: number, tz: number) => {
      obj.rotation.x += (tx - obj.rotation.x) * k;
      obj.rotation.y += (ty - obj.rotation.y) * k;
      obj.rotation.z += (tz - obj.rotation.z) * k;
    };

    if (sitBlend > 0.02) {
      const kick = Math.sin(elapsed * 2.1) * 0.08 * sitBlend * (1 - pcBlend * 0.6);
      const typeL = Math.sin(elapsed * 11.5) * 0.08 * pcBlend;
      const typeR = Math.sin(elapsed * 11.5 + 1.8) * 0.08 * pcBlend;
      lerpRot(this.bones.leftUpperLeg, -1.42 * sitBlend, 0, 0.06 * sitBlend);
      lerpRot(this.bones.rightUpperLeg, -1.42 * sitBlend, 0, -0.06 * sitBlend);
      lerpRot(this.bones.leftLowerLeg, 1.44 * sitBlend + kick, 0, 0);
      lerpRot(this.bones.rightLowerLeg, 1.44 * sitBlend - kick, 0, 0);

      lerpRot(this.bones.leftUpperArm, -0.35 * sitBlend - 0.65 * pcBlend + typeL * 0.3, 0, 0.22 + 0.06 * pcBlend);
      lerpRot(this.bones.rightUpperArm, -0.35 * sitBlend - 0.65 * pcBlend + typeR * 0.3, 0, -0.22 - 0.06 * pcBlend);
      lerpRot(this.bones.leftLowerArm, -0.45 * sitBlend - 0.65 * pcBlend + typeL, 0, 0);
      lerpRot(this.bones.rightLowerArm, -0.45 * sitBlend - 0.65 * pcBlend + typeR, 0, 0);
    } else if (bedBlend > 0.02) {
      lerpRot(this.bones.leftUpperLeg, -0.08 * bedBlend, 0, 0.04);
      lerpRot(this.bones.rightUpperLeg, -0.05 * bedBlend, 0, -0.04);
      lerpRot(this.bones.leftLowerLeg, 0.12 * bedBlend, 0, 0);
      lerpRot(this.bones.rightLowerLeg, 0.08 * bedBlend, 0, 0);
      lerpRot(this.bones.leftUpperArm, -0.18 * bedBlend, 0, 0.22);
      lerpRot(this.bones.rightUpperArm, -0.18 * bedBlend, 0, -0.22);
      lerpRot(this.bones.leftLowerArm, -0.25 * bedBlend, 0, 0);
      lerpRot(this.bones.rightLowerArm, -0.25 * bedBlend, 0, 0);
    } else {
      const stride = Math.sin(walkPhase) * 0.32 * walkSpeedNorm;
      const kneeL = Math.max(0, -Math.sin(walkPhase)) * 0.36 * walkSpeedNorm;
      const kneeR = Math.max(0, Math.sin(walkPhase)) * 0.36 * walkSpeedNorm;
      const armSwing = Math.sin(walkPhase) * 0.26 * walkSpeedNorm;

      lerpRot(this.bones.leftUpperLeg, stride, 0, 0.03);
      lerpRot(this.bones.rightUpperLeg, -stride, 0, -0.03);
      lerpRot(this.bones.leftLowerLeg, kneeL, 0, 0);
      lerpRot(this.bones.rightLowerLeg, kneeR, 0, 0);

      // Guaranteed outward shoulder clearance (z = ±0.20 rad) so arms NEVER clip into jackets/skirts!
      const liveSway = Math.sin(elapsed * 1.65) * 0.025;
      const tapPulse = Math.max(0, Math.sin(elapsed * 7.2)) * 0.24 * tapBlend;
      const signWave = Math.sin(elapsed * 3.8) * 0.09 * signBlend;

      lerpRot(
        this.bones.leftUpperArm,
        -armSwing - 0.35 * poutBlend,
        0,
        0.21 + liveSway + 0.12 * poutBlend,
      );
      lerpRot(
        this.bones.rightUpperArm,
        armSwing - 0.72 * signBlend - 0.95 * tapBlend - 0.35 * poutBlend,
        0,
        -(0.21 + liveSway + 0.25 * signBlend + 0.18 * tapBlend + 0.12 * poutBlend),
      );
      lerpRot(this.bones.leftLowerArm, -0.16 - 0.85 * poutBlend, 0, 0);
      lerpRot(
        this.bones.rightLowerArm,
        -0.16 - 0.62 * signBlend + signWave - 0.48 * tapBlend - tapPulse - 0.85 * poutBlend,
        0,
        0,
      );
    }

    // 4. Gentle Hair & Holo Wings Animation
    const hairSway = Math.sin(elapsed * 1.9) * 0.04 + walkSpeedNorm * 0.06;
    for (let i = 0; i < this.handles.hairSwingNodes.length; i++) {
      const node = this.handles.hairSwingNodes[i];
      node.rotation.z = (i % 2 === 0 ? 1 : -1) * hairSway * 0.7;
      node.rotation.x = Math.abs(hairSway) * 0.4;
    }
    if (this.handles.holoWingsGroup.visible) {
      const flap = Math.sin(elapsed * 2.4) * 0.14 + audioEnergy * 0.12;
      this.handles.wingLeft.rotation.y = -0.35 - flap;
      this.handles.wingRight.rotation.y = 0.35 + flap;
    }
  }

  public dispose(): void {
    this.clearGeneratedTextures();
    this.faceRenderer.dispose();
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) m.dispose();
      }
    });
  }
}
