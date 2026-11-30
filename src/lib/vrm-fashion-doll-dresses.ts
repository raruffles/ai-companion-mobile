import * as THREE from "three";
import type { DressPieceId, ShoesPieceId } from "@/types/companion";
import { createEllipticalLathe, createPleatedSkirtGeometry } from "./vrm-fashion-doll-face";
import type { DollBones, DollPaletteMaterials } from "./vrm-fashion-doll-wardrobe";

function addPart(parent: THREE.Object3D, child: THREE.Object3D, bucket: THREE.Object3D[]): void {
  parent.add(child);
  bucket.push(child);
}

/**
 * Builds Layer 5 (Full Dresses / Sets) and Layer 6 (Calçados / Shoes)
 * with mathematically separated concentric clearances (+16.5mm dresses, +12mm shoes).
 */
export function buildDollDressesAndShoes(
  bones: DollBones,
  mats: DollPaletteMaterials,
): {
  dressGroups: Record<Exclude<DressPieceId, "none">, THREE.Object3D[]>;
  shoesGroups: Record<Exclude<ShoesPieceId, "none">, THREE.Object3D[]>;
} {
  const dressGroups: Record<Exclude<DressPieceId, "none">, THREE.Object3D[]> = {
    "school-plaid": [],
    "sakura-flare": [],
    "party-glam": [],
    "cyber-set": [],
  };

  // 5A. School Plaid Dress (tartan bodice + white Peter Pan collar + crisp bow tie + belt + pleated skirt)
  {
    const spChest = new THREE.Group();
    spChest.add(
      new THREE.Mesh(
        createEllipticalLathe(
          [
            [0.104, -0.015],
            [0.120, 0.05],
            [0.126, 0.105],
            [0.125, 0.152],
            [0.128, 0.186],
            [0.055, 0.212],
          ],
          1.17,
          0.94,
          32,
        ),
        mats.dressPrimary,
      ),
    );
    const spCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.053, 0.088, 0.028, 24, 1, true),
      mats.whiteTrimMat,
    );
    spCollar.position.set(0, 0.20, 0.006);
    spChest.add(spCollar);

    // Bow tie positioned cleanly proud of front chest surface (z = 0.122)
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.013, 12, 10), mats.darkMat);
    knot.position.set(0, 0.172, 0.124);
    spChest.add(knot);
    for (const side of [-1, 1]) {
      const bWing = new THREE.Mesh(new THREE.ConeGeometry(0.019, 0.046, 10), mats.darkMat);
      bWing.position.set(side * 0.026, 0.172, 0.121);
      bWing.rotation.z = side * 1.45;
      bWing.scale.set(1, 1, 0.45);
      spChest.add(bWing);
    }
    addPart(bones.chest, spChest, dressGroups["school-plaid"]);

    addPart(
      bones.spine,
      new THREE.Mesh(
        createEllipticalLathe(
          [
            [0.094, -0.01],
            [0.091, 0.048],
            [0.099, 0.108],
            [0.106, 0.136],
          ],
          1.16,
          0.92,
          32,
        ),
        mats.dressPrimary,
      ),
      dressGroups["school-plaid"],
    );

    const spSkirt = new THREE.Group();
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.096, 0.009, 8, 32), mats.darkMat);
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1.16, 0.92, 1);
    belt.position.y = 0.08;
    spSkirt.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.022, 0.014), mats.goldMat);
    buckle.position.set(0, 0.08, 0.094);
    spSkirt.add(buckle);
    const pleats = new THREE.Mesh(
      createPleatedSkirtGeometry(0.104, 0.195, 0.34, 18, 0.014, 1.15, 0.92),
      mats.dressPrimary,
    );
    pleats.position.y = -0.095;
    spSkirt.add(pleats);
    addPart(bones.hips, spSkirt, dressGroups["school-plaid"]);

    for (const arm of [bones.leftUpperArm, bones.rightUpperArm]) {
      const spArm = new THREE.Group();
      spArm.add(new THREE.Mesh(new THREE.SphereGeometry(0.043, 18, 14), mats.dressPrimary));
      spArm.add(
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
          mats.dressPrimary,
        ),
      );
      addPart(arm, spArm, dressGroups["school-plaid"]);
    }
  }

  // 5B. Sakura Flare Pastel Dress
  {
    const sfChest = new THREE.Group();
    sfChest.add(
      new THREE.Mesh(
        createEllipticalLathe(
          [
            [0.103, -0.015],
            [0.120, 0.05],
            [0.126, 0.108],
            [0.118, 0.156],
          ],
          1.17,
          0.94,
          32,
        ),
        mats.dressPrimary,
      ),
    );
    const neckRuffle = new THREE.Mesh(new THREE.TorusGeometry(0.114, 0.009, 8, 30), mats.whiteTrimMat);
    neckRuffle.rotation.x = Math.PI / 2;
    neckRuffle.scale.set(1.15, 0.92, 1);
    neckRuffle.position.y = 0.155;
    sfChest.add(neckRuffle);
    addPart(bones.chest, sfChest, dressGroups["sakura-flare"]);

    addPart(
      bones.spine,
      new THREE.Mesh(
        createEllipticalLathe(
          [
            [0.093, -0.01],
            [0.091, 0.05],
            [0.099, 0.11],
            [0.105, 0.136],
          ],
          1.16,
          0.92,
          32,
        ),
        mats.dressPrimary,
      ),
      dressGroups["sakura-flare"],
    );

    const sfSkirt = new THREE.Group();
    const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.097, 0.011, 8, 32), mats.dressTrim);
    ribbon.rotation.x = Math.PI / 2;
    ribbon.scale.set(1.16, 0.92, 1);
    ribbon.position.y = 0.08;
    sfSkirt.add(ribbon);
    const flareSkirt = new THREE.Mesh(
      createPleatedSkirtGeometry(0.104, 0.228, 0.37, 14, 0.016, 1.15, 0.94),
      mats.dressPrimary,
    );
    flareSkirt.position.y = -0.108;
    sfSkirt.add(flareSkirt);
    const hemLace = new THREE.Mesh(new THREE.TorusGeometry(0.244, 0.008, 8, 36), mats.whiteTrimMat);
    hemLace.rotation.x = Math.PI / 2;
    hemLace.scale.set(1.14, 0.93, 1);
    hemLace.position.y = -0.292;
    sfSkirt.add(hemLace);
    addPart(bones.hips, sfSkirt, dressGroups["sakura-flare"]);

    for (const arm of [bones.leftUpperArm, bones.rightUpperArm]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.056, 18, 16), mats.dressPrimary);
      puff.position.y = -0.032;
      addPart(arm, puff, dressGroups["sakura-flare"]);
    }
  }

  // 5C. Party Glam Cocktail Dress (double-tier ruffle hem + sparkle sash)
  {
    addPart(
      bones.chest,
      new THREE.Mesh(
        createEllipticalLathe(
          [
            [0.102, -0.015],
            [0.121, 0.055],
            [0.126, 0.115],
            [0.116, 0.148],
          ],
          1.17,
          0.94,
          32,
        ),
        mats.dressPrimary,
      ),
      dressGroups["party-glam"],
    );

    addPart(
      bones.spine,
      new THREE.Mesh(
        createEllipticalLathe(
          [
            [0.093, -0.01],
            [0.090, 0.048],
            [0.098, 0.108],
            [0.104, 0.136],
          ],
          1.16,
          0.92,
          32,
        ),
        mats.dressPrimary,
      ),
      dressGroups["party-glam"],
    );

    const pgSkirt = new THREE.Group();
    const goldBelt = new THREE.Mesh(new THREE.TorusGeometry(0.097, 0.009, 8, 32), mats.goldMat);
    goldBelt.rotation.x = Math.PI / 2;
    goldBelt.scale.set(1.16, 0.92, 1);
    goldBelt.position.y = 0.078;
    pgSkirt.add(goldBelt);
    const tier1 = new THREE.Mesh(
      createPleatedSkirtGeometry(0.104, 0.198, 0.22, 20, 0.015, 1.15, 0.94),
      mats.dressPrimary,
    );
    tier1.position.y = -0.036;
    pgSkirt.add(tier1);
    const tier2 = new THREE.Mesh(
      createPleatedSkirtGeometry(0.145, 0.238, 0.21, 24, 0.018, 1.15, 0.94),
      mats.dressTrim,
    );
    tier2.position.y = -0.18;
    pgSkirt.add(tier2);
    addPart(bones.hips, pgSkirt, dressGroups["party-glam"]);
  }

  // 5D. Cyber Idol Futuristic Set
  {
    const cyChest = new THREE.Group();
    cyChest.add(
      new THREE.Mesh(
        createEllipticalLathe(
          [
            [0.104, -0.015],
            [0.120, 0.05],
            [0.126, 0.105],
            [0.125, 0.155],
            [0.062, 0.206],
          ],
          1.17,
          0.94,
          32,
        ),
        mats.dressPrimary,
      ),
    );
    const glowCollar = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.007, 8, 28), mats.neonMat);
    glowCollar.rotation.x = Math.PI / 2;
    glowCollar.position.y = 0.204;
    cyChest.add(glowCollar);
    addPart(bones.chest, cyChest, dressGroups["cyber-set"]);

    addPart(
      bones.spine,
      new THREE.Mesh(
        createEllipticalLathe(
          [
            [0.094, -0.01],
            [0.091, 0.05],
            [0.099, 0.11],
            [0.106, 0.136],
          ],
          1.16,
          0.92,
          32,
        ),
        mats.dressPrimary,
      ),
      dressGroups["cyber-set"],
    );

    const cySkirt = new THREE.Group();
    const cyBelt = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.0085, 8, 32), mats.neonMat);
    cyBelt.rotation.x = Math.PI / 2;
    cyBelt.scale.set(1.16, 0.92, 1);
    cyBelt.position.y = 0.08;
    cySkirt.add(cyBelt);
    const cyPleats = new THREE.Mesh(
      createPleatedSkirtGeometry(0.104, 0.198, 0.30, 16, 0.016, 1.15, 0.92),
      mats.dressPrimary,
    );
    cyPleats.position.y = -0.092;
    cySkirt.add(cyPleats);
    const cyHem = new THREE.Mesh(new THREE.TorusGeometry(0.212, 0.0055, 8, 36), mats.neonMat);
    cyHem.rotation.x = Math.PI / 2;
    cyHem.scale.set(1.14, 0.92, 1);
    cyHem.position.y = -0.242;
    cySkirt.add(cyHem);
    addPart(bones.hips, cySkirt, dressGroups["cyber-set"]);
  }

  // LAYER 6 — CALÇADOS / SHOES (sneakers, mary-janes, heels, boots)
  const shoesGroups: Record<Exclude<ShoesPieceId, "none">, THREE.Object3D[]> = {
    sneakers: [],
    "mary-janes": [],
    heels: [],
    boots: [],
  };

  for (const leg of [bones.leftLowerLeg, bones.rightLowerLeg]) {
    const snk = new THREE.Group();
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.022, 0.158), mats.shoesSole);
    sole.position.set(0, -0.424, 0.036);
    snk.add(sole);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.056, 0.132), mats.shoesMain);
    upper.position.set(0, -0.388, 0.028);
    snk.add(upper);
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.035, 14, 12), mats.shoesSole);
    toe.scale.set(1.0, 0.65, 1.05);
    toe.position.set(0, -0.402, 0.088);
    snk.add(toe);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.037, 0.044, 18), mats.shoesMain);
    collar.position.set(0, -0.352, 0.002);
    snk.add(collar);
    addPart(leg, snk, shoesGroups.sneakers);

    const mj = new THREE.Group();
    const mjSole = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.016, 0.152), mats.darkMat);
    mjSole.position.set(0, -0.427, 0.034);
    mj.add(mjSole);
    const mjToe = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), mats.shoesMain);
    mjToe.scale.set(0.98, 0.62, 1.38);
    mjToe.position.set(0, -0.406, 0.058);
    mj.add(mjToe);
    const mjHeelCup = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.038, 16), mats.shoesMain);
    mjHeelCup.position.set(0, -0.404, -0.016);
    mj.add(mjHeelCup);
    const mjStrap = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.0055, 8, 18), mats.shoesMain);
    mjStrap.rotation.x = Math.PI / 2;
    mjStrap.position.set(0, -0.384, 0.016);
    mj.add(mjStrap);
    addPart(leg, mj, shoesGroups["mary-janes"]);

    const hl = new THREE.Group();
    const frontPlat = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.024, 0.072), mats.shoesSole);
    frontPlat.position.set(0, -0.422, 0.064);
    hl.add(frontPlat);
    const blockHeel = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.052, 0.042), mats.shoesSole);
    blockHeel.position.set(0, -0.408, -0.022);
    hl.add(blockHeel);
    const vamp = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0085, 8, 16, Math.PI), mats.shoesMain);
    vamp.position.set(0, -0.404, 0.066);
    hl.add(vamp);
    const aStrap = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.006, 8, 18), mats.shoesMain);
    aStrap.rotation.x = Math.PI / 2;
    aStrap.position.set(0, -0.355, 0.002);
    hl.add(aStrap);
    addPart(leg, hl, shoesGroups.heels);

    const bt = new THREE.Group();
    const btSole = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.024, 0.16), mats.darkMat);
    btSole.position.set(0, -0.422, 0.036);
    bt.add(btSole);
    const btFoot = new THREE.Mesh(new THREE.SphereGeometry(0.038, 16, 12), mats.shoesMain);
    btFoot.scale.set(0.98, 0.72, 1.55);
    btFoot.position.set(0, -0.400, 0.052);
    bt.add(btFoot);
    bt.add(
      new THREE.Mesh(
        createEllipticalLathe(
          [
            [0.038, -0.395],
            [0.044, -0.30],
            [0.053, -0.20],
          ],
          1,
          1,
          22,
        ),
        mats.shoesMain,
      ),
    );
    const btRim = new THREE.Mesh(new THREE.TorusGeometry(0.053, 0.005, 8, 22), mats.goldMat);
    btRim.rotation.x = Math.PI / 2;
    btRim.position.y = -0.204;
    bt.add(btRim);
    addPart(leg, bt, shoesGroups.boots);
  }

  return { dressGroups, shoesGroups };
}
