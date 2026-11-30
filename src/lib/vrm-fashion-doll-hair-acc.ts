import * as THREE from "three";
import type { HairStyleId } from "@/types/companion";
import { createEllipticalLathe } from "./vrm-fashion-doll-face";
import type { DollBones, DollPaletteMaterials } from "./vrm-fashion-doll-wardrobe";

export interface DollHairAndAccessoriesHandles {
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

/**
 * Builds 5 sculpted 3D fashion hairstyles (with 100%-clear open face & parted forehead bangs)
 * plus Layer 7 3D Handbag and precision-calibrated head/neck/chest accessories.
 */
export function buildDollHairAndAccessories(
  bones: DollBones,
  mats: DollPaletteMaterials,
): DollHairAndAccessoriesHandles {
  const hairSwingNodes: THREE.Object3D[] = [];
  const hairBaseGroup = new THREE.Group();

  // 1. Top Crown Hair Dome snugly covering hairline ABOVE eyebrows (theta <= 0.41*PI -> seamless hairline, 0% eye occlusion!)
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.119, 32, 22, 0, Math.PI * 2, 0, Math.PI * 0.41),
    mats.hairMain,
  );
  hairCap.scale.set(1.01, 1.07, 1.04);
  hairCap.position.set(0, 0.112, -0.008);
  hairBaseGroup.add(hairCap);

  // 2. Back-of-head hair shell ONLY on rear hemisphere (-Z, phi = 0.94*PI..2.06*PI)
  const backShell = new THREE.Mesh(
    new THREE.SphereGeometry(0.120, 28, 22, Math.PI * 0.94, Math.PI * 1.12, Math.PI * 0.24, Math.PI * 0.66),
    mats.hairMain,
  );
  backShell.scale.set(1.02, 1.06, 1.04);
  backShell.position.set(0, 0.108, -0.006);
  hairBaseGroup.add(backShell);

  // 3. Soft center-parted sweeping bangs tucked flush along hairline + cheek-framing locks
  for (const side of [-1, 1]) {
    const sweep = new THREE.Mesh(
      new THREE.TorusGeometry(0.066, 0.015, 10, 18, Math.PI * 0.56),
      mats.hairMain,
    );
    sweep.scale.set(1.08, 0.82, 0.68);
    sweep.position.set(side * 0.042, 0.152, 0.068);
    sweep.rotation.z = side === 1 ? 0.12 : Math.PI - 0.12 - Math.PI * 0.56;
    sweep.rotation.y = side * -0.36;
    hairBaseGroup.add(sweep);

    const sideLock = new THREE.Mesh(
      createEllipticalLathe(
        [
          [0.007, -0.22],
          [0.022, -0.11],
          [0.024, 0.0],
        ],
        0.9,
        0.78,
        12,
      ),
      mats.hairMain,
    );
    sideLock.position.set(side * 0.106, 0.148, 0.024);
    sideLock.rotation.z = side * 0.09;
    hairBaseGroup.add(sideLock);
  }
  bones.head.add(hairBaseGroup);

  const hairStyleGroups: Record<HairStyleId, THREE.Group> = {
    original: new THREE.Group(),
    ponytail: new THREE.Group(),
    twintails: new THREE.Group(),
    odango: new THREE.Group(),
    "crown-braid": new THREE.Group(),
  };

  // Style 1 ("original"): Lush Long Wavy Fashion Hair
  {
    const pivot = new THREE.Group();
    pivot.position.set(0, 0.09, -0.062);
    const waveSpecs = [
      { x: 0, z: -0.036, r: 0.072, h: 0.46, rz: 0 },
      { x: -0.068, z: -0.018, r: 0.056, h: 0.44, rz: -0.14 },
      { x: 0.068, z: -0.018, r: 0.056, h: 0.44, rz: 0.14 },
      { x: -0.112, z: 0.022, r: 0.044, h: 0.36, rz: -0.22 },
      { x: 0.112, z: 0.022, r: 0.044, h: 0.36, rz: 0.22 },
    ];
    for (const w of waveSpecs) {
      const wave = new THREE.Mesh(
        createEllipticalLathe(
          [
            [0.012, -w.h],
            [w.r * 0.78, -w.h * 0.72],
            [w.r * 0.98, -w.h * 0.42],
            [w.r * 0.84, -w.h * 0.15],
            [w.r * 0.62, 0.02],
          ],
          1,
          0.72,
          16,
        ),
        mats.hairMain,
      );
      wave.position.set(w.x, 0.0, w.z);
      wave.rotation.z = w.rz;
      pivot.add(wave);
    }
    hairStyleGroups.original.add(pivot);
    hairSwingNodes.push(pivot);
  }

  // Style 2 ("ponytail"): High Arched Wavy Ponytail + Ribbon
  {
    const ponyPivot = new THREE.Group();
    ponyPivot.position.set(0, 0.195, -0.095);
    ponyPivot.add(new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.010, 8, 18), mats.accentMat));
    const arch = new THREE.Mesh(new THREE.SphereGeometry(0.058, 16, 14), mats.hairMain);
    arch.position.set(0, 0.01, -0.042);
    ponyPivot.add(arch);
    const tail = new THREE.Mesh(
      createEllipticalLathe(
        [
          [0.012, -0.44],
          [0.064, -0.28],
          [0.072, -0.12],
          [0.048, 0.02],
        ],
        1.05,
        0.82,
        18,
      ),
      mats.hairMain,
    );
    tail.position.set(0, -0.02, -0.068);
    tail.rotation.x = 0.22;
    ponyPivot.add(tail);
    hairStyleGroups.ponytail.add(ponyPivot);
    hairSwingNodes.push(ponyPivot);
  }

  // Style 3 ("twintails"): Bouncy Long Twintails + Ribbons
  {
    for (const side of [-1, 1]) {
      const twPivot = new THREE.Group();
      twPivot.position.set(side * 0.122, 0.165, -0.032);
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.008, 8, 16), mats.accentMat);
      tie.rotation.y = Math.PI / 2;
      twPivot.add(tie);
      const cascade = new THREE.Mesh(
        createEllipticalLathe(
          [
            [0.012, -0.44],
            [0.048, -0.29],
            [0.054, -0.14],
            [0.034, 0.01],
          ],
          1,
          0.9,
          16,
        ),
        mats.hairMain,
      );
      cascade.position.set(side * 0.042, -0.01, -0.015);
      cascade.rotation.z = side * 0.18;
      twPivot.add(cascade);
      hairStyleGroups.twintails.add(twPivot);
      hairSwingNodes.push(twPivot);
    }
  }

  // Style 4 ("odango"): Twin Space Buns
  {
    for (const side of [-1, 1]) {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.058, 18, 16), mats.hairMain);
      bun.position.set(side * 0.098, 0.215, -0.012);
      hairStyleGroups.odango.add(bun);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.008, 8, 22), mats.accentMat);
      ring.position.set(side * 0.092, 0.198, -0.012);
      ring.rotation.x = Math.PI / 2;
      ring.rotation.y = side * 0.42;
      hairStyleGroups.odango.add(ring);
    }
  }

  // Style 5 ("crown-braid"): Braided Crown + Side Flowing Braid
  {
    const braidArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.118, 0.016, 10, 32, Math.PI),
      mats.hairMain,
    );
    braidArc.position.set(0, 0.128, 0.014);
    braidArc.rotation.x = -0.22;
    hairStyleGroups["crown-braid"].add(braidArc);
    const haloAccent = new THREE.Mesh(
      new THREE.TorusGeometry(0.126, 0.006, 8, 32, Math.PI),
      mats.accentMat,
    );
    haloAccent.position.set(0, 0.132, 0.022);
    haloAccent.rotation.x = -0.22;
    hairStyleGroups["crown-braid"].add(haloAccent);

    const sideBraid = new THREE.Group();
    sideBraid.position.set(0.096, 0.08, -0.015);
    for (let i = 0; i < 6; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.028 - i * 0.0022, 12, 10), mats.hairMain);
      puff.position.set((i % 2 === 0 ? 1 : -1) * 0.006, -i * 0.044, i * 0.008);
      sideBraid.add(puff);
    }
    const endTie = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.005, 8, 14), mats.accentMat);
    endTie.rotation.x = Math.PI / 2;
    endTie.position.set(0, -0.255, 0.048);
    sideBraid.add(endTie);
    hairStyleGroups["crown-braid"].add(sideBraid);
    hairSwingNodes.push(sideBraid);
  }

  for (const grp of Object.values(hairStyleGroups)) {
    bones.head.add(grp);
  }

  // LAYER 7 — 3D FASHION HANDBAG + PRECISION CALIBRATED ACCESSORIES
  const handbagGroup = new THREE.Group();
  const bagBody = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.11, 0.054), mats.accentMat);
  bagBody.position.set(-0.028, -0.295, 0.012);
  handbagGroup.add(bagBody);
  const bagFlap = new THREE.Mesh(new THREE.BoxGeometry(0.138, 0.042, 0.058), mats.darkMat);
  bagFlap.position.set(-0.028, -0.258, 0.013);
  handbagGroup.add(bagFlap);
  const bagClasp = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.018, 0.012), mats.goldMat);
  bagClasp.position.set(-0.028, -0.278, 0.044);
  handbagGroup.add(bagClasp);
  const bagHandle = new THREE.Mesh(
    new THREE.TorusGeometry(0.044, 0.0055, 8, 20, Math.PI),
    mats.goldMat,
  );
  bagHandle.position.set(-0.028, -0.242, 0.012);
  handbagGroup.add(bagHandle);
  handbagGroup.visible = false;
  bones.rightLowerArm.add(handbagGroup);

  const glassesGroup = new THREE.Group();
  const lensMat = new THREE.MeshBasicMaterial({
    color: 0x0f172a,
    transparent: true,
    opacity: 0.2,
  });
  for (const side of [-1, 1]) {
    const frame = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.003, 8, 24), mats.accentMat);
    frame.position.set(side * 0.035, 0.105, 0.120);
    glassesGroup.add(frame);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.023, 18), lensMat);
    lens.position.set(side * 0.035, 0.105, 0.119);
    glassesGroup.add(lens);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.0036, 0.004, 0.105), mats.accentMat);
    arm.position.set(side * 0.060, 0.107, 0.068);
    glassesGroup.add(arm);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.0038, 0.0038), mats.accentMat);
  bridge.position.set(0, 0.109, 0.121);
  glassesGroup.add(bridge);
  glassesGroup.visible = false;
  bones.head.add(glassesGroup);

  const hairBowGroup = new THREE.Group();
  const hBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.123, 0.010, 8, 28, Math.PI),
    mats.whiteTrimMat,
  );
  hBand.position.set(0, 0.122, 0.012);
  hBand.rotation.x = -0.18;
  hairBowGroup.add(hBand);
  const bowKnot = new THREE.Mesh(new THREE.SphereGeometry(0.020, 12, 12), mats.accentMat);
  bowKnot.position.set(0.024, 0.244, 0.034);
  hairBowGroup.add(bowKnot);
  for (const side of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.082, 12), mats.accentMat);
    loop.position.set(0.024 + side * 0.048, 0.252, 0.030);
    loop.rotation.z = side * 1.38;
    loop.scale.set(1, 1, 0.45);
    hairBowGroup.add(loop);
  }
  hairBowGroup.visible = false;
  bones.head.add(hairBowGroup);

  const chokerGroup = new THREE.Group();
  const chStrap = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.0065, 8, 24), mats.darkMat);
  chStrap.rotation.x = Math.PI / 2;
  chStrap.position.y = 0.028;
  chokerGroup.add(chStrap);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.012, 0), mats.neonMat);
  gem.position.set(0, 0.016, 0.050);
  chokerGroup.add(gem);
  chokerGroup.visible = false;
  bones.neck.add(chokerGroup);

  const backpackGroup = new THREE.Group();
  const bpBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.088), mats.accentMat);
  bpBody.position.set(0, 0.06, -0.145);
  backpackGroup.add(bpBody);
  const bpPocket = new THREE.Mesh(new THREE.BoxGeometry(0.138, 0.088, 0.026), mats.darkMat);
  bpPocket.position.set(0, 0.012, -0.195);
  backpackGroup.add(bpPocket);
  const bpClasp = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.016, 0.014), mats.goldMat);
  bpClasp.position.set(0, 0.062, -0.205);
  backpackGroup.add(bpClasp);
  backpackGroup.visible = false;
  bones.chest.add(backpackGroup);

  const catHeadsetGroup = new THREE.Group();
  const hsBand = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.011, 10, 28, Math.PI), mats.darkMat);
  hsBand.position.set(0, 0.118, 0);
  catHeadsetGroup.add(hsBand);
  for (const side of [-1, 1]) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.022, 16), mats.darkMat);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(side * 0.132, 0.106, 0);
    catHeadsetGroup.add(cup);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.004, 8, 20), mats.neonMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(side * 0.144, 0.106, 0);
    catHeadsetGroup.add(ring);
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.058, 4), mats.darkMat);
    ear.position.set(side * 0.074, 0.264, 0.005);
    ear.rotation.z = -side * 0.24;
    catHeadsetGroup.add(ear);
    const glow = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.038, 4), mats.neonMat);
    glow.position.set(side * 0.074, 0.262, 0.014);
    glow.rotation.z = -side * 0.24;
    catHeadsetGroup.add(glow);
  }
  catHeadsetGroup.visible = false;
  bones.head.add(catHeadsetGroup);

  const cyberVisorGroup = new THREE.Group();
  const visorMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.18,
    side: THREE.DoubleSide,
  });
  const visorMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.132, 0.130, 0.030, 28, 1, true, -0.68, 1.36),
    visorMat,
  );
  visorMesh.position.set(0, 0.108, 0);
  cyberVisorGroup.add(visorMesh);
  for (const ey of [-0.015, 0.015]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.0024, 6, 24, 1.36), mats.neonMat);
    rim.rotation.x = Math.PI / 2;
    rim.rotation.z = Math.PI / 2 - 0.68;
    rim.position.set(0, 0.108 + ey, 0);
    cyberVisorGroup.add(rim);
  }
  cyberVisorGroup.visible = false;
  bones.head.add(cyberVisorGroup);

  const holoWingsGroup = new THREE.Group();
  const wingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.4,
    side: THREE.DoubleSide,
  });
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.quadraticCurveTo(0.24, 0.24, 0.42, 0.14);
  wingShape.quadraticCurveTo(0.3, -0.06, 0.24, -0.2);
  wingShape.quadraticCurveTo(0.1, -0.14, 0, -0.06);
  wingShape.closePath();
  const wingGeo = new THREE.ShapeGeometry(wingShape);
  const wingLeft = new THREE.Mesh(wingGeo, wingMat);
  wingLeft.position.set(0.055, 0.10, -0.112);
  wingLeft.rotation.y = -0.35;
  holoWingsGroup.add(wingLeft);
  const wingRight = new THREE.Mesh(wingGeo, wingMat);
  wingRight.position.set(-0.055, 0.10, -0.112);
  wingRight.scale.x = -1;
  wingRight.rotation.y = 0.35;
  holoWingsGroup.add(wingRight);
  holoWingsGroup.visible = false;
  bones.chest.add(holoWingsGroup);

  return {
    hairStyleGroups,
    hairBaseGroup,
    handbagGroup,
    glassesGroup,
    hairBowGroup,
    chokerGroup,
    backpackGroup,
    catHeadsetGroup,
    cyberVisorGroup,
    holoWingsGroup,
    wingLeft,
    wingRight,
    hairSwingNodes,
  };
}
