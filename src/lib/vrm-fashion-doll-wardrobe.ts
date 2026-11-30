import * as THREE from "three";
import type {
  BottomPieceId,
  DressPieceId,
  HairStyleId,
  ShoesPieceId,
  SocksPieceId,
  TopPieceId,
} from "@/types/companion";
import { createEllipticalLathe } from "./vrm-fashion-doll-face";
import { buildDollBottoms } from "./vrm-fashion-doll-bottoms";
import { buildDollDressesAndShoes } from "./vrm-fashion-doll-dresses";
import { buildDollHairAndAccessories } from "./vrm-fashion-doll-hair-acc";

export interface DollBones {
  hips: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  leftUpperArm: THREE.Group;
  rightUpperArm: THREE.Group;
  leftLowerArm: THREE.Group;
  rightLowerArm: THREE.Group;
  leftUpperLeg: THREE.Group;
  rightUpperLeg: THREE.Group;
  leftLowerLeg: THREE.Group;
  rightLowerLeg: THREE.Group;
}

export interface DollPaletteMaterials {
  topPrimary: THREE.MeshStandardMaterial;
  topSecondary: THREE.MeshStandardMaterial;
  bottomPrimary: THREE.MeshStandardMaterial;
  bottomSecondary: THREE.MeshStandardMaterial;
  dressPrimary: THREE.MeshStandardMaterial;
  dressTrim: THREE.MeshStandardMaterial;
  baseLayer: THREE.MeshStandardMaterial;
  socksMain: THREE.MeshStandardMaterial;
  socksStripe: THREE.MeshStandardMaterial;
  shoesMain: THREE.MeshStandardMaterial;
  shoesSole: THREE.MeshStandardMaterial;
  hairMain: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  neonMat: THREE.MeshBasicMaterial;
  darkMat: THREE.MeshStandardMaterial;
  goldMat: THREE.MeshStandardMaterial;
  whiteTrimMat: THREE.MeshStandardMaterial;
}

export interface DollWardrobeHandles {
  baseTopParts: THREE.Object3D[];
  baseBottomParts: THREE.Object3D[];
  topGroups: Record<Exclude<TopPieceId, "none">, THREE.Object3D[]>;
  bottomGroups: Record<Exclude<BottomPieceId, "none">, THREE.Object3D[]>;
  dressGroups: Record<Exclude<DressPieceId, "none">, THREE.Object3D[]>;
  socksLowerGroups: Record<Exclude<SocksPieceId, "none">, THREE.Object3D[]>;
  socksUpperGroups: Partial<Record<Exclude<SocksPieceId, "none">, THREE.Object3D[]>>;
  shoesGroups: Record<Exclude<ShoesPieceId, "none">, THREE.Object3D[]>;
  hairStyleGroups: Record<HairStyleId, THREE.Group>;
  hairBaseGroup: THREE.Group;
  handbagGroup: THREE.Group;
  glassesGroup: THREE.Group;
  hairBowGroup: THREE.Group;
  chokerGroup: THREE.Group;
  backpackGroup: THREE.Group;
  catHeadsetGroup: THREE.Group;
  cyberVisorGroup: THREE.Group;
  holoWingsGroup: THREE.Group;
  wingLeft: THREE.Mesh;
  wingRight: THREE.Mesh;
  hairSwingNodes: THREE.Object3D[];
}

function addPart(parent: THREE.Object3D, child: THREE.Object3D, bucket: THREE.Object3D[]): void {
  parent.add(child);
  bucket.push(child);
}

/**
 * Constructs all mathematically separated concentric 3D clothing layers,
 * 5 hairstyles, 3D handbag, and precision-calibrated accessories on the doll's bones.
 *
 * Radial clearances from Layer 0 body skin:
 * - Layer 1 (Base Top/Bottom):  +0.0055m (auto-hidden under opaque tops/bottoms/dresses!)
 * - Layer 2 (Socks/Tights):     +0.0060m (calf/thigh auto-hidden under long pants!)
 * - Layer 3 (Tops):             +0.0145m
 * - Layer 4 (Bottoms):          +0.0180m
 * - Layer 5 (Dresses):          +0.0165m (replaces separate top + bottom cleanly)
 * - Layer 6 (Shoes):            +0.0120m
 */
export function buildFashionDollWardrobe(
  bones: DollBones,
  mats: DollPaletteMaterials,
): DollWardrobeHandles {
  const baseTopParts: THREE.Object3D[] = [];
  const baseBottomParts: THREE.Object3D[] = [];

  // =========================================================================
  // LAYER 1 — CLEAN FITTED BASE TOP & BASE BOTTOM (SAFE FLOOR ON MOBILE)
  // =========================================================================
  const baseTopGrp = new THREE.Group();
  const bandeauGeo = createEllipticalLathe(
    [
      [0.095, 0.042],
      [0.114, 0.078],
      [0.117, 0.116],
      [0.103, 0.146],
    ],
    1.15,
    0.88,
    32,
  );
  baseTopGrp.add(new THREE.Mesh(bandeauGeo, mats.baseLayer));
  // Subtle fitted bust cups blended cleanly with bandeau
  for (const side of [-1, 1]) {
    const cup = new THREE.Mesh(new THREE.SphereGeometry(0.049, 20, 16), mats.baseLayer);
    cup.scale.set(1.05, 0.88, 0.72);
    cup.position.set(side * 0.044, 0.098, 0.068);
    baseTopGrp.add(cup);

    const strap = new THREE.Mesh(
      new THREE.TorusGeometry(0.056, 0.0042, 8, 22, Math.PI * 0.92),
      mats.baseLayer,
    );
    strap.rotation.y = Math.PI / 2;
    strap.rotation.z = -0.1;
    strap.position.set(side * 0.058, 0.158, 0.005);
    baseTopGrp.add(strap);
  }
  addPart(bones.chest, baseTopGrp, baseTopParts);

  const baseBottomGrp = new THREE.Group();
  const briefsGeo = createEllipticalLathe(
    [
      [0.032, -0.104],
      [0.075, -0.088],
      [0.106, -0.042],
      [0.111, 0.004],
      [0.103, 0.036],
    ],
    1.17,
    0.86,
    32,
  );
  baseBottomGrp.add(new THREE.Mesh(briefsGeo, mats.baseLayer));
  const briefsBand = new THREE.Mesh(new THREE.TorusGeometry(0.104, 0.0055, 8, 32), mats.whiteTrimMat);
  briefsBand.rotation.x = Math.PI / 2;
  briefsBand.scale.set(1.16, 0.86, 1);
  briefsBand.position.y = 0.034;
  baseBottomGrp.add(briefsBand);
  addPart(bones.hips, baseBottomGrp, baseBottomParts);

  // =========================================================================
  // LAYER 2 — MEIAS / SOCKS (ankle, knee-high w/ double stripes, thigh-high, tights)
  // =========================================================================
  const socksLowerGroups: Record<Exclude<SocksPieceId, "none">, THREE.Object3D[]> = {
    ankle: [],
    "knee-high": [],
    "thigh-high": [],
    tights: [],
  };
  const socksUpperGroups: Partial<Record<Exclude<SocksPieceId, "none">, THREE.Object3D[]>> = {
    "thigh-high": [],
    tights: [],
  };

  for (const leg of [bones.leftLowerLeg, bones.rightLowerLeg]) {
    // Ankle sock
    const ankleGrp = new THREE.Group();
    ankleGrp.add(
      new THREE.Mesh(
        createEllipticalLathe(
          [
            [0.028, -0.372],
            [0.029, -0.33],
            [0.033, -0.285],
          ],
          1,
          1,
          20,
        ),
        mats.socksMain,
      ),
    );
    const ankleCuff = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.0045, 8, 20), mats.socksStripe);
    ankleCuff.rotation.x = Math.PI / 2;
    ankleCuff.position.y = -0.286;
    ankleGrp.add(ankleCuff);
    addPart(leg, ankleGrp, socksLowerGroups.ankle);

    // Knee-high iconic school sock with crisp double white stripes at top cuff!
    const kneeGrp = new THREE.Group();
    kneeGrp.add(
      new THREE.Mesh(
        createEllipticalLathe(
          [
            [0.028, -0.375],
            [0.031, -0.30],
            [0.047, -0.19],
            [0.045, -0.09],
            [0.043, -0.042],
          ],
          1,
          1,
          24,
        ),
        mats.socksMain,
      ),
    );
    for (const sy of [-0.052, -0.068]) {
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.0438, 0.0038, 8, 24), mats.socksStripe);
      stripe.rotation.x = Math.PI / 2;
      stripe.position.y = sy;
      kneeGrp.add(stripe);
    }
    addPart(leg, kneeGrp, socksLowerGroups["knee-high"]);

    // Thigh-high lower half (calf + knee)
    const thighLower = new THREE.Mesh(
      createEllipticalLathe(
        [
          [0.028, -0.375],
          [0.031, -0.30],
          [0.047, -0.19],
          [0.045, -0.08],
          [0.043, 0.015],
        ],
        1,
        1,
        24,
      ),
      mats.socksMain,
    );
    addPart(leg, thighLower, socksLowerGroups["thigh-high"]);

    // Tights lower half
    const tightsLower = new THREE.Mesh(
      createEllipticalLathe(
        [
          [0.0275, -0.375],
          [0.0305, -0.30],
          [0.0465, -0.19],
          [0.0445, -0.08],
          [0.0425, 0.015],
        ],
        1,
        1,
        24,
      ),
      mats.socksMain,
    );
    addPart(leg, tightsLower, socksLowerGroups.tights);
  }

  for (const upperLeg of [bones.leftUpperLeg, bones.rightUpperLeg]) {
    // Thigh-high upper half + accent cuff band
    const thUp = new THREE.Group();
    thUp.add(
      new THREE.Mesh(
        createEllipticalLathe(
          [
            [0.043, -0.36],
            [0.051, -0.25],
            [0.057, -0.165],
          ],
          1,
          1,
          24,
        ),
        mats.socksMain,
      ),
    );
    const thBand = new THREE.Mesh(new THREE.TorusGeometry(0.0575, 0.0042, 8, 24), mats.socksStripe);
    thBand.rotation.x = Math.PI / 2;
    thBand.position.y = -0.172;
    thUp.add(thBand);
    addPart(upperLeg, thUp, socksUpperGroups["thigh-high"]!);

    // Full tights upper thigh
    const tiUp = new THREE.Mesh(
      createEllipticalLathe(
        [
          [0.0425, -0.36],
          [0.051, -0.24],
          [0.061, -0.08],
          [0.062, -0.01],
        ],
        1,
        1,
        24,
      ),
      mats.socksMain,
    );
    addPart(upperLeg, tiUp, socksUpperGroups.tights!);
  }

  // =========================================================================
  // LAYER 3 — PARTE DE CIMA / TOPS (tshirt, crop-top, blouse, jacket-crop, sweater)
  // =========================================================================
  const topGroups: Record<Exclude<TopPieceId, "none">, THREE.Object3D[]> = {
    tshirt: [],
    "crop-top": [],
    blouse: [],
    "jacket-crop": [],
    sweater: [],
  };

  // 3A. T-Shirt (fitted torso + crisp crew collar + cap sleeves)
  {
    const chestTee = new THREE.Group();
    chestTee.add(
      new THREE.Mesh(
        createEllipticalLathe(
          [
            [0.104, -0.015],
            [0.118, 0.05],
            [0.125, 0.10],
            [0.123, 0.148],
            [0.126, 0.184],
            [0.056, 0.208],
          ],
          1.17,
          0.94,
          32,
        ),
        mats.topPrimary,
      ),
    );
    const crewCollar = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.007, 8, 26), mats.whiteTrimMat);
    crewCollar.rotation.x = Math.PI / 2;
    crewCollar.position.y = 0.202;
    chestTee.add(crewCollar);
    addPart(bones.chest, chestTee, topGroups.tshirt);

    const waistTee = new THREE.Mesh(
      createEllipticalLathe(
        [
          [0.094, -0.01],
          [0.090, 0.045],
          [0.098, 0.105],
          [0.105, 0.135],
        ],
        1.16,
        0.92,
        32,
      ),
      mats.topPrimary,
    );
    addPart(bones.spine, waistTee, topGroups.tshirt);

    for (const arm of [bones.leftUpperArm, bones.rightUpperArm]) {
      const capGrp = new THREE.Group();
      capGrp.add(new THREE.Mesh(new THREE.SphereGeometry(0.043, 18, 14), mats.topPrimary));
      capGrp.add(
        new THREE.Mesh(
          createEllipticalLathe(
            [
              [0.039, -0.105],
              [0.043, -0.04],
              [0.042, 0.005],
            ],
            1,
            1,
            20,
          ),
          mats.topPrimary,
        ),
      );
      addPart(arm, capGrp, topGroups.tshirt);
    }
  }

  // 3B. Crop Top (trendy criss-cross halter/strap fashion crop top — shows clean waist!)
  {
    const cropGrp = new THREE.Group();
    cropGrp.add(
      new THREE.Mesh(
        createEllipticalLathe(
          [
            [0.102, 0.018],
            [0.121, 0.075],
            [0.124, 0.124],
            [0.112, 0.155],
          ],
          1.17,
          0.94,
          32,
        ),
        mats.topPrimary,
      ),
    );
    const cropHem = new THREE.Mesh(new THREE.TorusGeometry(0.103, 0.006, 8, 32), mats.topSecondary);
    cropHem.rotation.x = Math.PI / 2;
    cropHem.scale.set(1.16, 0.94, 1);
    cropHem.position.y = 0.02;
    cropGrp.add(cropHem);
    for (const side of [-1, 1]) {
      const strap = new THREE.Mesh(
        new THREE.TorusGeometry(0.056, 0.0055, 8, 20, Math.PI * 0.95),
        mats.topSecondary,
      );
      strap.rotation.y = Math.PI / 2;
      strap.position.set(side * 0.056, 0.16, 0.005);
      cropGrp.add(strap);
    }
    addPart(bones.chest, cropGrp, topGroups["crop-top"]);
  }

  // 3C. Collared Blouse (long sleeves + crisp white collar + cute ribbon bow tie!)
  {
    const blouseChest = new THREE.Group();
    blouseChest.add(
      new THREE.Mesh(
        createEllipticalLathe(
          [
            [0.104, -0.015],
            [0.119, 0.05],
            [0.125, 0.105],
            [0.124, 0.152],
            [0.128, 0.186],
            [0.054, 0.212],
          ],
          1.17,
          0.94,
          32,
        ),
        mats.topPrimary,
      ),
    );
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.088, 0.028, 24, 1, true),
      mats.whiteTrimMat,
    );
    collar.position.set(0, 0.20, 0.006);
    blouseChest.add(collar);

    // Cute bow tie positioned cleanly proud of front blouse surface (z = 0.122)
    const bowCenter = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 10), mats.accentMat);
    bowCenter.position.set(0, 0.172, 0.124);
    blouseChest.add(bowCenter);
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.044, 10), mats.accentMat);
      wing.position.set(side * 0.025, 0.172, 0.121);
      wing.rotation.z = side * 1.45;
      wing.scale.set(1, 1, 0.45);
      blouseChest.add(wing);
    }
    addPart(bones.chest, blouseChest, topGroups.blouse);

    const blouseWaist = new THREE.Mesh(
      createEllipticalLathe(
        [
          [0.094, -0.01],
          [0.090, 0.045],
          [0.098, 0.105],
          [0.106, 0.135],
        ],
        1.16,
        0.92,
        32,
      ),
      mats.topPrimary,
    );
    addPart(bones.spine, blouseWaist, topGroups.blouse);

    for (const arm of [bones.leftUpperArm, bones.rightUpperArm]) {
      addPart(
        arm,
        new THREE.Mesh(
          createEllipticalLathe(
            [
              [0.036, -0.238],
              [0.040, -0.11],
              [0.045, 0.022],
            ],
            1,
            1,
            20,
          ),
          mats.topPrimary,
        ),
        topGroups.blouse,
      );
    }
    for (const fore of [bones.leftLowerArm, bones.rightLowerArm]) {
      const fGrp = new THREE.Group();
      fGrp.add(
        new THREE.Mesh(
          createEllipticalLathe(
            [
              [0.028, -0.195],
              [0.032, -0.10],
              [0.036, 0.012],
            ],
            1,
            1,
            20,
          ),
          mats.topPrimary,
        ),
      );
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, 0.024, 18), mats.whiteTrimMat);
      cuff.position.y = -0.192;
      fGrp.add(cuff);
      addPart(fore, fGrp, topGroups.blouse);
    }
  }

  // 3D. Open Fashion Cropped Jacket + Sleek Inner Top (Signature Reference Image 1 Look!)
  {
    const jChest = new THREE.Group();
    // Fitted dark/contrast inner crop top
    jChest.add(
      new THREE.Mesh(
        createEllipticalLathe(
          [
            [0.100, 0.008],
            [0.119, 0.07],
            [0.123, 0.122],
            [0.114, 0.165],
            [0.056, 0.204],
          ],
          1.16,
          0.93,
          32,
        ),
        mats.topSecondary,
      ),
    );
    // Open front jacket wrap (split front panel arc so inner top gleams cleanly!)
    const jacketShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.132, 0.115, 0.21, 28, 1, true, 0.42, Math.PI * 2 - 0.84),
      mats.topPrimary,
    );
    jacketShell.scale.set(1.18, 1, 0.96);
    jacketShell.position.y = 0.096;
    jChest.add(jacketShell);

    // Tailored lapels & jacket collar
    const jCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.068, 0.012, 8, 24, Math.PI * 1.45),
      mats.topPrimary,
    );
    jCollar.rotation.x = Math.PI / 2;
    jCollar.rotation.z = Math.PI * 0.78;
    jCollar.position.set(0, 0.20, -0.005);
    jChest.add(jCollar);

    for (const side of [-1, 1]) {
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.185, 0.016), mats.topPrimary);
      lapel.position.set(side * 0.058, 0.095, 0.102);
      lapel.rotation.y = side * 0.28;
      jChest.add(lapel);

      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.008, 12), mats.goldMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(side * 0.058, 0.055, 0.112);
      jChest.add(btn);
    }
    addPart(bones.chest, jChest, topGroups["jacket-crop"]);

    for (const arm of [bones.leftUpperArm, bones.rightUpperArm]) {
      addPart(
        arm,
        new THREE.Mesh(
          createEllipticalLathe(
            [
              [0.041, -0.238],
              [0.045, -0.11],
              [0.050, 0.024],
            ],
            1,
            1,
            20,
          ),
          mats.topPrimary,
        ),
        topGroups["jacket-crop"],
      );
    }
    for (const fore of [bones.leftLowerArm, bones.rightLowerArm]) {
      const jFore = new THREE.Group();
      jFore.add(
        new THREE.Mesh(
          createEllipticalLathe(
            [
              [0.036, -0.145],
              [0.038, -0.06],
              [0.041, 0.014],
            ],
            1,
            1,
            20,
          ),
          mats.topPrimary,
        ),
      );
      const rolledCuff = new THREE.Mesh(new THREE.TorusGeometry(0.037, 0.007, 8, 20), mats.whiteTrimMat);
      rolledCuff.rotation.x = Math.PI / 2;
      rolledCuff.position.y = -0.142;
      jFore.add(rolledCuff);
      addPart(fore, jFore, topGroups["jacket-crop"]);
    }
  }

  // 3E. Cozy Knit Sweater (warm turtleneck + full ribbed cuffs)
  {
    const swChest = new THREE.Group();
    swChest.add(
      new THREE.Mesh(
        createEllipticalLathe(
          [
            [0.109, -0.018],
            [0.125, 0.05],
            [0.130, 0.105],
            [0.129, 0.155],
            [0.132, 0.188],
            [0.056, 0.215],
          ],
          1.18,
          0.96,
          32,
        ),
        mats.topPrimary,
      ),
    );
    const turtleneck = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.054, 0.052, 24), mats.topPrimary);
    turtleneck.position.y = 0.225;
    swChest.add(turtleneck);
    addPart(bones.chest, swChest, topGroups.sweater);

    const swWaist = new THREE.Group();
    swWaist.add(
      new THREE.Mesh(
        createEllipticalLathe(
          [
            [0.100, -0.015],
            [0.097, 0.045],
            [0.104, 0.105],
            [0.110, 0.136],
          ],
          1.18,
          0.95,
          32,
        ),
        mats.topPrimary,
      ),
    );
    const ribHem = new THREE.Mesh(new THREE.TorusGeometry(0.101, 0.009, 8, 30), mats.topSecondary);
    ribHem.rotation.x = Math.PI / 2;
    ribHem.scale.set(1.18, 0.95, 1);
    ribHem.position.y = -0.012;
    swWaist.add(ribHem);
    addPart(bones.spine, swWaist, topGroups.sweater);

    for (const arm of [bones.leftUpperArm, bones.rightUpperArm]) {
      addPart(
        arm,
        new THREE.Mesh(
          createEllipticalLathe(
            [
              [0.041, -0.238],
              [0.044, -0.11],
              [0.050, 0.024],
            ],
            1,
            1,
            20,
          ),
          mats.topPrimary,
        ),
        topGroups.sweater,
      );
    }
    for (const fore of [bones.leftLowerArm, bones.rightLowerArm]) {
      addPart(
        fore,
        new THREE.Mesh(
          createEllipticalLathe(
            [
              [0.032, -0.20],
              [0.036, -0.10],
              [0.041, 0.014],
            ],
            1,
            1,
            20,
          ),
          mats.topPrimary,
        ),
        topGroups.sweater,
      );
    }
  }


  const bottomGroups = buildDollBottoms(bones, mats);
  const { dressGroups, shoesGroups } = buildDollDressesAndShoes(bones, mats);
  const hairAndAcc = buildDollHairAndAccessories(bones, mats);

  return {
    baseTopParts,
    baseBottomParts,
    topGroups,
    bottomGroups,
    dressGroups,
    socksLowerGroups,
    socksUpperGroups,
    shoesGroups,
    ...hairAndAcc,
  };
}
