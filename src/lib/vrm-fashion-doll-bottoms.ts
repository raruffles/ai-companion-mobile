import * as THREE from "three";
import type { BottomPieceId } from "@/types/companion";
import { createEllipticalLathe, createPleatedSkirtGeometry } from "./vrm-fashion-doll-face";
import type { DollBones, DollPaletteMaterials } from "./vrm-fashion-doll-wardrobe";

function addPart(parent: THREE.Object3D, child: THREE.Object3D, bucket: THREE.Object3D[]): void {
  parent.add(child);
  bucket.push(child);
}

/**
 * Builds Layer 4 (Parte de Baixo / Bottoms: pleated-skirt, mini-skirt, shorts, jeans, wide-pants)
 * at +18mm concentric clearance from body/hips so base layer & socks never bleed through.
 */
export function buildDollBottoms(
  bones: DollBones,
  mats: DollPaletteMaterials,
): Record<Exclude<BottomPieceId, "none">, THREE.Object3D[]> {
  const bottomGroups: Record<Exclude<BottomPieceId, "none">, THREE.Object3D[]> = {
    "pleated-skirt": [],
    "mini-skirt": [],
    shorts: [],
    jeans: [],
    "wide-pants": [],
  };

  // 4A. 3D Fluted Pleated School Skirt
  {
    const skirtGrp = new THREE.Group();
    skirtGrp.add(
      new THREE.Mesh(
        createEllipticalLathe(
          [
            [0.095, 0.042],
            [0.091, 0.094],
          ],
          1.16,
          0.92,
          32,
        ),
        mats.bottomSecondary,
      ),
    );
    const pleats = new THREE.Mesh(
      createPleatedSkirtGeometry(0.105, 0.188, 0.30, 18, 0.015, 1.15, 0.92),
      mats.bottomPrimary,
    );
    pleats.position.y = -0.098;
    skirtGrp.add(pleats);
    addPart(bones.hips, skirtGrp, bottomGroups["pleated-skirt"]);
  }

  // 4B. Flared Mini Skirt with Gold Buckle Belt
  {
    const miniGrp = new THREE.Group();
    miniGrp.add(
      new THREE.Mesh(
        createEllipticalLathe(
          [
            [0.100, 0.042],
            [0.094, 0.092],
          ],
          1.16,
          0.92,
          32,
        ),
        mats.darkMat,
      ),
    );
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.026, 0.014), mats.goldMat);
    buckle.position.set(0, 0.068, 0.094);
    miniGrp.add(buckle);
    const flare = new THREE.Mesh(
      createPleatedSkirtGeometry(0.106, 0.172, 0.23, 12, 0.008, 1.15, 0.92),
      mats.bottomPrimary,
    );
    flare.position.y = -0.066;
    miniGrp.add(flare);
    addPart(bones.hips, miniGrp, bottomGroups["mini-skirt"]);
  }

  // 4C. High-Waist Denim Shorts with Belt & Cuffed Legs
  {
    const shortsHips = new THREE.Group();
    shortsHips.add(
      new THREE.Mesh(
        createEllipticalLathe(
          [
            [0.042, -0.106],
            [0.092, -0.088],
            [0.118, -0.035],
            [0.121, 0.012],
            [0.108, 0.052],
            [0.094, 0.094],
          ],
          1.17,
          0.91,
          32,
        ),
        mats.bottomPrimary,
      ),
    );
    const sBelt = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.009, 8, 32), mats.darkMat);
    sBelt.rotation.x = Math.PI / 2;
    sBelt.scale.set(1.16, 0.91, 1);
    sBelt.position.y = 0.072;
    shortsHips.add(sBelt);
    const sBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.024, 0.014), mats.goldMat);
    sBuckle.position.set(0, 0.072, 0.094);
    shortsHips.add(sBuckle);
    addPart(bones.hips, shortsHips, bottomGroups.shorts);

    for (const uLeg of [bones.leftUpperLeg, bones.rightUpperLeg]) {
      const legShort = new THREE.Group();
      legShort.add(
        new THREE.Mesh(
          createEllipticalLathe(
            [
              [0.065, -0.135],
              [0.068, -0.055],
              [0.069, 0.015],
            ],
            1,
            1,
            24,
          ),
          mats.bottomPrimary,
        ),
      );
      const hem = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.006, 8, 24), mats.bottomSecondary);
      hem.rotation.x = Math.PI / 2;
      hem.position.y = -0.132;
      legShort.add(hem);
      addPart(uLeg, legShort, bottomGroups.shorts);
    }
  }

  // 4D. Full-Length Stylish Skinny Jeans with Belt & Rolled Ankle Cuffs
  {
    const jHips = new THREE.Group();
    jHips.add(
      new THREE.Mesh(
        createEllipticalLathe(
          [
            [0.042, -0.106],
            [0.092, -0.088],
            [0.118, -0.035],
            [0.121, 0.012],
            [0.108, 0.052],
            [0.094, 0.094],
          ],
          1.17,
          0.91,
          32,
        ),
        mats.bottomPrimary,
      ),
    );
    const jBelt = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.009, 8, 32), mats.darkMat);
    jBelt.rotation.x = Math.PI / 2;
    jBelt.scale.set(1.16, 0.91, 1);
    jBelt.position.y = 0.072;
    jHips.add(jBelt);
    const jBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.025, 0.014), mats.goldMat);
    jBuckle.position.set(0, 0.072, 0.094);
    jHips.add(jBuckle);
    addPart(bones.hips, jHips, bottomGroups.jeans);

    for (const uLeg of [bones.leftUpperLeg, bones.rightUpperLeg]) {
      addPart(
        uLeg,
        new THREE.Mesh(
          createEllipticalLathe(
            [
              [0.049, -0.36],
              [0.058, -0.18],
              [0.068, 0.015],
            ],
            1,
            1,
            24,
          ),
          mats.bottomPrimary,
        ),
        bottomGroups.jeans,
      );
    }
    for (const lLeg of [bones.leftLowerLeg, bones.rightLowerLeg]) {
      const lGrp = new THREE.Group();
      lGrp.add(
        new THREE.Mesh(
          createEllipticalLathe(
            [
              [0.038, -0.345],
              [0.050, -0.18],
              [0.049, 0.018],
            ],
            1,
            1,
            24,
          ),
          mats.bottomPrimary,
        ),
      );
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.039, 0.0065, 8, 22), mats.bottomSecondary);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.342;
      lGrp.add(cuff);
      addPart(lLeg, lGrp, bottomGroups.jeans);
    }
  }

  // 4E. Wide-Leg Palazzo Trousers
  {
    const wHips = new THREE.Group();
    wHips.add(
      new THREE.Mesh(
        createEllipticalLathe(
          [
            [0.045, -0.106],
            [0.098, -0.088],
            [0.123, -0.035],
            [0.124, 0.018],
            [0.108, 0.058],
            [0.095, 0.098],
          ],
          1.17,
          0.92,
          32,
        ),
        mats.bottomPrimary,
      ),
    );
    const sash = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.010, 8, 32), mats.bottomSecondary);
    sash.rotation.x = Math.PI / 2;
    sash.scale.set(1.16, 0.92, 1);
    sash.position.y = 0.082;
    wHips.add(sash);
    addPart(bones.hips, wHips, bottomGroups["wide-pants"]);

    for (const uLeg of [bones.leftUpperLeg, bones.rightUpperLeg]) {
      addPart(
        uLeg,
        new THREE.Mesh(
          createEllipticalLathe(
            [
              [0.068, -0.36],
              [0.070, -0.18],
              [0.072, 0.015],
            ],
            1,
            1,
            24,
          ),
          mats.bottomPrimary,
        ),
        bottomGroups["wide-pants"],
      );
    }
    for (const lLeg of [bones.leftLowerLeg, bones.rightLowerLeg]) {
      addPart(
        lLeg,
        new THREE.Mesh(
          createEllipticalLathe(
            [
              [0.084, -0.355],
              [0.074, -0.17],
              [0.068, 0.018],
            ],
            1,
            1,
            24,
          ),
          mats.bottomPrimary,
        ),
        bottomGroups["wide-pants"],
      );
    }
  }

  return bottomGroups;
}
