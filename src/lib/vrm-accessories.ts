import * as THREE from "three";
import type { VRM } from "@pixiv/three-vrm";
import type { HairStyleId, WardrobeConfig } from "@/types/companion";

/**
 * Precision geometry-measured 3D accessories, 3D hairstyles, glowing base floor,
 * floating holo cubes, and dedicated ORBX wireframe energy orb character.
 *
 * Key upgrades:
 * - NO top ring (gives maximum vertical screen space for the avatar!)
 * - Measures real EyeIris/Face/Head/Torso bounding boxes per VRM so glasses, visor,
 *   hair bow, headset, hairstyles, choker, and backpack fit accurately on EVERY avatar.
 * - World-aligned bone mounts ensure +Z = forward & -Z = back on both VRM 0.x and VRM 1.0.
 */
export class VrmAccessoriesRig {
  private scene: THREE.Scene;
  private baseFloorGroup = new THREE.Group();
  private cubesGroup = new THREE.Group();
  private orbGroup = new THREE.Group();

  private vrmMounts: THREE.Group[] = [];
  private headsetGroup: THREE.Group | null = null;
  private visorGroup: THREE.Group | null = null;
  private hairBowGroup: THREE.Group | null = null;
  private glassesGroup: THREE.Group | null = null;
  private chokerGroup: THREE.Group | null = null;
  private backpackGroup: THREE.Group | null = null;
  private wingsGroup: THREE.Group | null = null;

  private hairGroups = new Map<Exclude<HairStyleId, "original">, THREE.Group>();
  private hairMaterials: THREE.MeshStandardMaterial[] = [];
  private nativeHairHex = "#C4B5FD";
  private twintailLeft: THREE.Object3D | null = null;
  private twintailRight: THREE.Object3D | null = null;
  private ponytailTail: THREE.Object3D | null = null;
  private wingLeft: THREE.Mesh | null = null;
  private wingRight: THREE.Mesh | null = null;

  private cubes: Array<{ mesh: THREE.LineSegments; basePos: THREE.Vector3; speed: number; phase: number }> = [];
  private persistentAccentMaterials: Array<THREE.MeshStandardMaterial | THREE.MeshBasicMaterial | THREE.LineBasicMaterial> = [];
  private vrmAccentMaterials: Array<THREE.MeshStandardMaterial | THREE.MeshBasicMaterial | THREE.LineBasicMaterial> = [];
  private orbCore: THREE.Mesh | null = null;
  private orbWireOuter: THREE.LineSegments | null = null;
  private orbWireInner: THREE.LineSegments | null = null;
  private orbCharacterActive = false;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.buildBaseFloorRig();
    this.buildHoloCubesRig();
    this.buildEnergyOrbRig();

    this.scene.add(this.baseFloorGroup);
    this.scene.add(this.cubesGroup);
    this.scene.add(this.orbGroup);

    this.baseFloorGroup.visible = true;
    this.cubesGroup.visible = true;
    this.orbGroup.visible = false;
  }

  private buildBaseFloorRig(): void {
    // Sleek glowing circular base ONLY at her feet (top ring removed for max viewport framing!)
    const ringGeo = new THREE.TorusGeometry(0.42, 0.011, 8, 36);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.88,
    });
    this.persistentAccentMaterials.push(ringMat);
    const baseRing = new THREE.Mesh(ringGeo, ringMat);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.01;
    this.baseFloorGroup.add(baseRing);

    const outerRingGeo = new THREE.TorusGeometry(0.49, 0.0045, 6, 36);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.34,
    });
    this.persistentAccentMaterials.push(outerRingMat);
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.y = 0.005;
    this.baseFloorGroup.add(outerRing);

    const floorGeo = new THREE.CircleGeometry(0.42, 28);
    const floorMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
    });
    this.persistentAccentMaterials.push(floorMat);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.003;
    this.baseFloorGroup.add(floor);
  }

  private buildHoloCubesRig(): void {
    const specs = [
      { pos: new THREE.Vector3(-0.46, 1.15, -0.25), size: 0.082, speed: 0.9, phase: 0.2 },
      { pos: new THREE.Vector3(0.48, 1.06, -0.20), size: 0.074, speed: 1.15, phase: 1.5 },
      { pos: new THREE.Vector3(-0.42, 0.68, -0.30), size: 0.068, speed: 0.8, phase: 2.8 },
      { pos: new THREE.Vector3(0.44, 0.56, -0.26), size: 0.078, speed: 1.05, phase: 4.1 },
    ];

    for (const spec of specs) {
      const boxGeo = new THREE.BoxGeometry(spec.size, spec.size, spec.size);
      const edgesGeo = new THREE.EdgesGeometry(boxGeo);
      boxGeo.dispose();
      const lineMat = new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.65,
      });
      this.persistentAccentMaterials.push(lineMat);
      const wire = new THREE.LineSegments(edgesGeo, lineMat);
      wire.position.copy(spec.pos);
      this.cubesGroup.add(wire);
      this.cubes.push({
        mesh: wire,
        basePos: spec.pos.clone(),
        speed: spec.speed,
        phase: spec.phase,
      });
    }
  }

  private buildEnergyOrbRig(): void {
    const innerGeo = new THREE.IcosahedronGeometry(0.24, 2);
    const innerEdges = new THREE.EdgesGeometry(innerGeo);
    innerGeo.dispose();
    const innerMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.95,
    });
    this.persistentAccentMaterials.push(innerMat);
    this.orbWireInner = new THREE.LineSegments(innerEdges, innerMat);

    const outerGeo = new THREE.IcosahedronGeometry(0.35, 1);
    const outerEdges = new THREE.EdgesGeometry(outerGeo);
    outerGeo.dispose();
    const outerMat = new THREE.LineBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.58,
    });
    this.persistentAccentMaterials.push(outerMat);
    this.orbWireOuter = new THREE.LineSegments(outerEdges, outerMat);

    const coreGeo = new THREE.SphereGeometry(0.15, 24, 24);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.38,
    });
    this.persistentAccentMaterials.push(coreMat);
    this.orbCore = new THREE.Mesh(coreGeo, coreMat);

    this.orbGroup.add(this.orbCore, this.orbWireInner, this.orbWireOuter);
    this.orbGroup.position.set(0, 0.92, 0);
  }

  public clearVrmAttachments(): void {
    this.detachVrmGear();
    this.orbCharacterActive = false;
    this.orbGroup.visible = false;
  }

  public setOrbCharacterMode(active: boolean): void {
    this.orbCharacterActive = active;
    if (active) {
      this.detachVrmGear();
      this.orbGroup.position.set(0, 0.85, 0);
    }
    this.orbGroup.visible = active;
  }

  /**
   * Measures exact eye, face, head-top, and torso-back geometry coordinates from the loaded VRM
   * so glasses, visor, bow, headset, hairstyles, choker, and backpack fit cleanly on every avatar.
   */
  private measureLandmarks(vrm: VRM, headWorldPos: THREE.Vector3, chestWorldPos: THREE.Vector3) {
    const eyeBox = new THREE.Box3();
    const faceBox = new THREE.Box3();
    const torsoBox = new THREE.Box3();
    let hasEyes = false;
    let hasFace = false;
    let hasTorso = false;

    vrm.scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const names = mats.map((m) => (m?.name || "").toLowerCase()).join(" ") + " " + obj.name.toLowerCase();

      if (/hair/.test(names)) {
        const mat = mats[0] as THREE.MeshStandardMaterial | undefined;
        if (mat?.color && mat.color.getHex() !== 0xffffff) {
          this.nativeHairHex = `#${mat.color.getHexString()}`;
        }
      }

      const b = new THREE.Box3().setFromObject(obj);
      if (b.isEmpty()) return;

      if (/eyeiris|eyewhite|eye_00|\beye\b/.test(names) && !/eyelash|eyeline|eyebrow/.test(names)) {
        eyeBox.union(b);
        hasEyes = true;
      }
      if (/face/.test(names)) {
        faceBox.union(b);
        hasFace = true;
      }
      if (/body|top|wear|huku/.test(names)) {
        torsoBox.union(b);
        hasTorso = true;
      }
    });

    const faceWidth = hasFace ? Math.max(0.12, Math.min(0.24, faceBox.max.x - faceBox.min.x)) : 0.16;
    const headTopRelY = hasFace
      ? Math.max(0.14, Math.min(0.26, faceBox.max.y - headWorldPos.y))
      : 0.19;

    // Exact eye vertical & forward Z offset relative to headBone origin
    const eyeRelY = hasEyes
      ? THREE.MathUtils.clamp((eyeBox.min.y + eyeBox.max.y) * 0.5 - headWorldPos.y, 0.04, 0.14)
      : headTopRelY * 0.48;
    const eyeRelZ = hasEyes
      ? THREE.MathUtils.clamp(eyeBox.max.z - headWorldPos.z, 0.05, 0.13)
      : 0.09;
    const eyeSpanX = hasEyes
      ? THREE.MathUtils.clamp((eyeBox.max.x - eyeBox.min.x) * 0.55, 0.055, 0.11)
      : faceWidth * 0.45;

    // Exact torso back depth relative to chestBone origin
    const backRelZ = hasTorso
      ? THREE.MathUtils.clamp(torsoBox.min.z - chestWorldPos.z, -0.15, -0.065)
      : -0.095;

    return { faceWidth, headTopRelY, eyeRelY, eyeRelZ, eyeSpanX, backRelZ };
  }

  public attachToVrm(vrm: VRM, headY: number): void {
    this.detachVrmGear();
    this.orbCharacterActive = false;
    this.orbGroup.visible = false;
    this.nativeHairHex = "#C4B5FD";

    vrm.scene.updateMatrixWorld(true);

    const createAlignedMount = (bone: THREE.Object3D, name: string): THREE.Group => {
      const mount = new THREE.Group();
      mount.name = name;
      const worldQuat = bone.getWorldQuaternion(new THREE.Quaternion());
      mount.quaternion.copy(worldQuat.invert());
      bone.add(mount);
      this.vrmMounts.push(mount);
      return mount;
    };

    const headBone =
      vrm.humanoid?.getNormalizedBoneNode("head") ??
      vrm.humanoid?.getRawBoneNode("head");
    const neckBone =
      vrm.humanoid?.getNormalizedBoneNode("neck") ??
      vrm.humanoid?.getRawBoneNode("neck");
    const chestBone =
      vrm.humanoid?.getNormalizedBoneNode("upperChest") ??
      vrm.humanoid?.getNormalizedBoneNode("chest") ??
      vrm.humanoid?.getRawBoneNode("chest");

    const headWorldPos = headBone
      ? headBone.getWorldPosition(new THREE.Vector3())
      : new THREE.Vector3(0, headY - 0.08, 0);
    const chestWorldPos = chestBone
      ? chestBone.getWorldPosition(new THREE.Vector3())
      : new THREE.Vector3(0, headY * 0.78, 0);

    const lm = this.measureLandmarks(vrm, headWorldPos, chestWorldPos);
    const headRadius = Math.max(0.085, Math.min(0.125, lm.faceWidth * 0.58));

    const headNode = headBone ? createAlignedMount(headBone, "aine_head_mount") : null;
    const neckNode = neckBone ? createAlignedMount(neckBone, "aine_neck_mount") : null;
    const chestNode = chestBone ? createAlignedMount(chestBone, "aine_chest_mount") : null;

    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x111419,
      roughness: 0.35,
      metalness: 0.55,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.35,
      metalness: 0.25,
    });
    const neonMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    this.vrmAccentMaterials.push(accentMat, neonMat);

    const hairMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.nativeHairHex),
      roughness: 0.55,
      metalness: 0.08,
    });
    this.hairMaterials.push(hairMat);

    if (headNode) {
      // 1. Precision-Fitted Fashion Glasses (centered directly on real measured EyeIris bounds!)
      const glasses = new THREE.Group();
      glasses.name = "aine_fashion_glasses";
      const lensRadius = Math.max(0.020, Math.min(0.030, lm.eyeSpanX * 0.36));
      const lensOffsetX = Math.max(lensRadius + 0.008, lm.eyeSpanX * 0.42);
      const glassZ = lm.eyeRelZ + 0.022;
      const lensMat = new THREE.MeshBasicMaterial({
        color: 0x0f172a,
        transparent: true,
        opacity: 0.26,
      });

      for (const side of [-1, 1]) {
        const frame = new THREE.Mesh(
          new THREE.TorusGeometry(lensRadius, 0.0028, 8, 22),
          accentMat,
        );
        frame.position.set(side * lensOffsetX, lm.eyeRelY, glassZ);
        glasses.add(frame);

        const lens = new THREE.Mesh(new THREE.CircleGeometry(lensRadius * 0.92, 18), lensMat);
        lens.position.set(side * lensOffsetX, lm.eyeRelY, glassZ - 0.001);
        glasses.add(lens);

        const templeLen = Math.max(0.075, glassZ + 0.01);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.0035, 0.004, templeLen), accentMat);
        arm.position.set(
          side * (lensOffsetX + lensRadius * 0.92),
          lm.eyeRelY + 0.002,
          glassZ - templeLen * 0.5,
        );
        glasses.add(arm);
      }

      const bridgeWidth = Math.max(0.01, (lensOffsetX - lensRadius) * 2.1);
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(bridgeWidth, 0.0038, 0.0038), accentMat);
      bridge.position.set(0, lm.eyeRelY + 0.003, glassZ + 0.001);
      glasses.add(bridge);
      glasses.visible = false;
      headNode.add(glasses);
      this.glassesGroup = glasses;

      // 2. Sleek Translucent Cyber Visor (ultra-clean curved neon rim so eyes stay crystal clear!)
      const visor = new THREE.Group();
      visor.name = "aine_cyber_visor";
      const visorMat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
      });
      this.vrmAccentMaterials.push(visorMat);
      const visorR = Math.max(0.096, lm.eyeRelZ + 0.026);
      const visorMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(visorR, visorR * 0.99, 0.026, 28, 1, true, -0.68, 1.36),
        visorMat,
      );
      visorMesh.position.set(0, lm.eyeRelY, 0.0);
      visor.add(visorMesh);

      for (const edgeY of [-0.013, 0.013]) {
        const rim = new THREE.Mesh(
          new THREE.TorusGeometry(visorR, 0.0022, 6, 24, 1.36),
          neonMat,
        );
        rim.rotation.x = Math.PI / 2;
        rim.rotation.z = Math.PI / 2 - 0.68;
        rim.position.set(0, lm.eyeRelY + edgeY, 0);
        visor.add(rim);
      }
      visor.visible = false;
      headNode.add(visor);
      this.visorGroup = visor;

      // 3. Cat-Ear Headset (scaled to real head radius & crown height)
      const headset = new THREE.Group();
      headset.name = "aine_cat_headset";
      const bandR = headRadius + 0.018;
      const bandBaseY = lm.eyeRelY + 0.01;
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(bandR, 0.01, 10, 28, Math.PI),
        darkMat,
      );
      band.position.set(0, bandBaseY, 0);
      headset.add(band);

      for (const side of [-1, 1]) {
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.02, 16), darkMat);
        cup.rotation.z = Math.PI / 2;
        cup.position.set(side * bandR, bandBaseY - 0.01, 0);
        headset.add(cup);

        const cupRing = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.0038, 8, 20), neonMat);
        cupRing.rotation.y = Math.PI / 2;
        cupRing.position.set(side * (bandR + 0.011), bandBaseY - 0.01, 0);
        headset.add(cupRing);

        const earY = bandBaseY + bandR + 0.018;
        const earShell = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.056, 4), darkMat);
        earShell.position.set(side * (bandR * 0.56), earY, 0.005);
        earShell.rotation.z = -side * 0.24;
        headset.add(earShell);

        const earGlow = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.038, 4), neonMat);
        earGlow.position.set(side * (bandR * 0.56), earY - 0.002, 0.014);
        earGlow.rotation.z = -side * 0.24;
        headset.add(earGlow);
      }
      headset.visible = false;
      headNode.add(headset);
      this.headsetGroup = headset;

      // 4. Cute Anime Hair Bow (sits cleanly on measured head crown)
      const bow = new THREE.Group();
      bow.name = "aine_hair_bow";
      const bowBand = new THREE.Mesh(
        new THREE.TorusGeometry(headRadius + 0.008, 0.0085, 8, 28, Math.PI),
        accentMat,
      );
      bowBand.position.set(0, lm.eyeRelY + 0.01, 0.01);
      bowBand.rotation.x = -0.16;
      bow.add(bowBand);

      const crownY = lm.eyeRelY + headRadius + 0.02;
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 12), accentMat);
      knot.position.set(0.018, crownY, 0.032);
      bow.add(knot);

      for (const side of [-1, 1]) {
        const loop = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.072, 12), accentMat);
        loop.position.set(0.018 + side * 0.042, crownY + 0.006, 0.028);
        loop.rotation.z = side * 1.38;
        loop.rotation.y = side * 0.22;
        loop.scale.set(1, 1, 0.45);
        bow.add(loop);
      }
      bow.visible = false;
      headNode.add(bow);
      this.hairBowGroup = bow;

      // 5. 3D Hair Style Attachments (Twintails, High Ponytail, Odango Space Buns, Crown & Strands)
      this.buildHairStyles(headNode, headRadius, lm.eyeRelY, hairMat, accentMat, neonMat);
    }

    if (neckNode) {
      // 6. Precision Choker
      const choker = new THREE.Group();
      choker.name = "aine_choker";
      const neckR = Math.max(0.042, Math.min(0.056, headRadius * 0.48));
      const strap = new THREE.Mesh(new THREE.TorusGeometry(neckR, 0.0065, 8, 24), darkMat);
      strap.rotation.x = Math.PI / 2;
      strap.position.set(0, 0.022, 0.002);
      choker.add(strap);

      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.011, 0), neonMat);
      gem.position.set(0, 0.011, neckR + 0.006);
      choker.add(gem);
      choker.visible = false;
      neckNode.add(choker);
      this.chokerGroup = choker;
    }

    if (chestNode) {
      // 7. Precision Backpack (flush against measured torso back!)
      const pack = new THREE.Group();
      pack.name = "aine_backpack";
      const packZ = lm.backRelZ - 0.048;
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.21, 0.085), accentMat);
      body.position.set(0, 0.01, packZ);
      pack.add(body);
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.085, 0.025), darkMat);
      pocket.position.set(0, -0.035, packZ - 0.048);
      pack.add(pocket);
      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.016, 0.014), neonMat);
      clasp.position.set(0, 0.015, packZ - 0.056);
      pack.add(clasp);
      pack.visible = false;
      chestNode.add(pack);
      this.backpackGroup = pack;

      // 8. Holographic Twin Wings (mounted flush behind upper back)
      const wings = new THREE.Group();
      wings.name = "aine_holo_wings";
      const wingMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.38,
        side: THREE.DoubleSide,
      });
      this.vrmAccentMaterials.push(wingMat);

      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, 0);
      wingShape.quadraticCurveTo(0.24, 0.24, 0.42, 0.14);
      wingShape.quadraticCurveTo(0.30, -0.06, 0.24, -0.20);
      wingShape.quadraticCurveTo(0.10, -0.14, 0, -0.06);
      wingShape.closePath();

      const wingZ = lm.backRelZ - 0.018;
      const leftMesh = new THREE.Mesh(new THREE.ShapeGeometry(wingShape), wingMat);
      leftMesh.position.set(0.045, 0.06, wingZ);
      leftMesh.rotation.y = -0.35;
      wings.add(leftMesh);
      this.wingLeft = leftMesh;

      const rightMesh = new THREE.Mesh(new THREE.ShapeGeometry(wingShape), wingMat);
      rightMesh.position.set(-0.045, 0.06, wingZ);
      rightMesh.scale.x = -1;
      rightMesh.rotation.y = 0.35;
      wings.add(rightMesh);
      this.wingRight = rightMesh;

      wings.visible = false;
      chestNode.add(wings);
      this.wingsGroup = wings;
    }
  }

  private buildHairStyles(
    headNode: THREE.Group,
    headRadius: number,
    eyeRelY: number,
    hairMat: THREE.MeshStandardMaterial,
    accentMat: THREE.MeshStandardMaterial,
    neonMat: THREE.MeshBasicMaterial,
  ): void {
    const crownY = eyeRelY + headRadius * 0.85;

    // A. Long Twintails 3D
    const twintails = new THREE.Group();
    twintails.name = "aine_hair_twintails";
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * (headRadius + 0.018), crownY - 0.015, -0.025);

      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.007, 8, 16), accentMat);
      tie.rotation.y = Math.PI / 2;
      pivot.add(tie);

      const upperTail = new THREE.Mesh(
        new THREE.ConeGeometry(0.044, 0.24, 12),
        hairMat,
      );
      upperTail.position.set(side * 0.032, -0.10, -0.015);
      upperTail.rotation.z = side * 0.24;
      upperTail.rotation.x = Math.PI;
      pivot.add(upperTail);

      const lowerTail = new THREE.Mesh(
        new THREE.ConeGeometry(0.036, 0.26, 12),
        hairMat,
      );
      lowerTail.position.set(side * 0.055, -0.25, -0.025);
      lowerTail.rotation.z = side * 0.1;
      lowerTail.rotation.x = Math.PI;
      pivot.add(lowerTail);

      twintails.add(pivot);
      if (side === -1) this.twintailLeft = pivot;
      else this.twintailRight = pivot;
    }
    twintails.visible = false;
    headNode.add(twintails);
    this.hairGroups.set("twintails", twintails);

    // B. High Ponytail 3D
    const ponytail = new THREE.Group();
    ponytail.name = "aine_hair_ponytail";
    const ponyPivot = new THREE.Group();
    ponyPivot.position.set(0, crownY + 0.005, -(headRadius + 0.012));

    const ponyTie = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.009, 8, 18), accentMat);
    ponyPivot.add(ponyTie);

    const ponyVolume = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 12), hairMat);
    ponyVolume.position.set(0, -0.015, -0.032);
    ponyPivot.add(ponyVolume);

    const ponyCascade = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.38, 14), hairMat);
    ponyCascade.position.set(0, -0.19, -0.068);
    ponyCascade.rotation.x = Math.PI + 0.18;
    ponyPivot.add(ponyCascade);

    ponytail.add(ponyPivot);
    this.ponytailTail = ponyPivot;
    ponytail.visible = false;
    headNode.add(ponytail);
    this.hairGroups.set("ponytail", ponytail);

    // C. Double Space Buns (Odango)
    const odango = new THREE.Group();
    odango.name = "aine_hair_odango";
    for (const side of [-1, 1]) {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.048, 16, 14), hairMat);
      bun.position.set(side * (headRadius * 0.84), crownY + 0.022, -0.01);
      odango.add(bun);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.007, 8, 20), accentMat);
      ring.position.set(side * (headRadius * 0.78), crownY + 0.008, -0.01);
      ring.rotation.x = Math.PI / 2;
      ring.rotation.y = side * 0.45;
      odango.add(ring);
    }
    odango.visible = false;
    headNode.add(odango);
    this.hairGroups.set("odango", odango);

    // D. Halo Crown & Neon Side Strands
    const crown = new THREE.Group();
    crown.name = "aine_hair_crown";
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(headRadius * 0.92, 0.007, 8, 32),
      neonMat,
    );
    halo.rotation.x = Math.PI / 2 - 0.12;
    halo.position.set(0, crownY + 0.048, -0.01);
    crown.add(halo);

    for (const side of [-1, 1]) {
      const strand = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.24, 10), neonMat);
      strand.position.set(side * (headRadius + 0.006), eyeRelY - 0.08, 0.035);
      strand.rotation.x = Math.PI;
      crown.add(strand);
    }
    crown.visible = false;
    headNode.add(crown);
    this.hairGroups.set("crown-braid", crown);
  }

  public applyConfig(wardrobe: WardrobeConfig, hologramEnabled: boolean): void {
    const color = new THREE.Color(wardrobe.accentColor || "#38BDF8");
    for (const mat of [...this.persistentAccentMaterials, ...this.vrmAccentMaterials]) {
      if ("color" in mat && mat.color) {
        mat.color.copy(color);
      }
    }

    const hairHex = wardrobe.hairColor || this.nativeHairHex;
    const hairColor = new THREE.Color(hairHex);
    for (const hm of this.hairMaterials) {
      hm.color.copy(hairColor);
    }

    this.baseFloorGroup.visible = wardrobe.capsuleFrame && !hologramEnabled;
    this.cubesGroup.visible = wardrobe.holoCubes;
    this.orbGroup.visible = this.orbCharacterActive;

    const showAvatarGear = !this.orbCharacterActive;
    if (this.headsetGroup) this.headsetGroup.visible = wardrobe.catHeadset && showAvatarGear;
    if (this.visorGroup) this.visorGroup.visible = wardrobe.cyberVisor && showAvatarGear;
    if (this.hairBowGroup) this.hairBowGroup.visible = wardrobe.hairBow && showAvatarGear;
    if (this.glassesGroup) this.glassesGroup.visible = wardrobe.glasses && showAvatarGear;
    if (this.chokerGroup) this.chokerGroup.visible = wardrobe.choker && showAvatarGear;
    if (this.backpackGroup) this.backpackGroup.visible = wardrobe.backpack && showAvatarGear;
    if (this.wingsGroup) this.wingsGroup.visible = wardrobe.holoWings && showAvatarGear;

    for (const [styleId, grp] of this.hairGroups.entries()) {
      grp.visible = showAvatarGear && wardrobe.hairStyle === styleId;
    }
  }

  public update(elapsed: number, audioEnergy: number, rootOffsetX: number): void {
    if (this.cubesGroup.visible) {
      for (const cube of this.cubes) {
        cube.mesh.position.x =
          cube.basePos.x + rootOffsetX * 0.3 + Math.sin(elapsed * 0.5 + cube.phase) * 0.035;
        cube.mesh.position.y = cube.basePos.y + Math.sin(elapsed * cube.speed + cube.phase) * 0.04;
        cube.mesh.rotation.x = elapsed * 0.55 * cube.speed;
        cube.mesh.rotation.y = elapsed * 0.72 * cube.speed;
      }
    }

    // Gentle sway on 3D hairstyles
    if (this.twintailLeft && this.twintailRight) {
      const sway = Math.sin(elapsed * 2.1) * 0.06;
      this.twintailLeft.rotation.z = sway;
      this.twintailRight.rotation.z = -sway;
    }
    if (this.ponytailTail) {
      this.ponytailTail.rotation.x = Math.sin(elapsed * 1.9) * 0.05;
    }

    if (this.wingsGroup?.visible && this.wingLeft && this.wingRight) {
      const flap = Math.sin(elapsed * 2.4) * 0.14 + audioEnergy * 0.12;
      this.wingLeft.rotation.y = -0.35 - flap;
      this.wingRight.rotation.y = 0.35 + flap;
    }

    if (this.orbGroup.visible) {
      const pulse = 1 + Math.sin(elapsed * 2.6) * 0.05 + audioEnergy * 0.32;
      this.orbGroup.position.x = rootOffsetX * 0.4;
      this.orbGroup.position.y = 0.86 + Math.sin(elapsed * 1.6) * 0.035;
      if (this.orbWireInner) {
        this.orbWireInner.rotation.y = elapsed * 0.65;
        this.orbWireInner.rotation.x = elapsed * 0.38;
        this.orbWireInner.scale.setScalar(pulse);
      }
      if (this.orbWireOuter) {
        this.orbWireOuter.rotation.y = -elapsed * 0.42;
        this.orbWireOuter.rotation.z = elapsed * 0.28;
        this.orbWireOuter.scale.setScalar(1 + audioEnergy * 0.42);
      }
      if (this.orbCore) {
        this.orbCore.scale.setScalar(0.92 + audioEnergy * 0.34);
      }
    }
  }

  private detachVrmGear(): void {
    const disposeGroup = (group: THREE.Group | null) => {
      if (!group) return;
      group.parent?.remove(group);
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
          obj.geometry.dispose();
          const mat = obj.material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat.dispose();
        }
      });
    };

    for (const grp of [
      this.headsetGroup,
      this.visorGroup,
      this.hairBowGroup,
      this.glassesGroup,
      this.chokerGroup,
      this.backpackGroup,
      this.wingsGroup,
      ...this.hairGroups.values(),
    ]) {
      disposeGroup(grp);
    }

    for (const mount of this.vrmMounts) {
      mount.parent?.remove(mount);
    }
    this.vrmMounts = [];
    this.hairGroups.clear();
    this.hairMaterials = [];
    this.headsetGroup = null;
    this.visorGroup = null;
    this.hairBowGroup = null;
    this.glassesGroup = null;
    this.chokerGroup = null;
    this.backpackGroup = null;
    this.wingsGroup = null;
    this.twintailLeft = null;
    this.twintailRight = null;
    this.ponytailTail = null;
    this.wingLeft = null;
    this.wingRight = null;
    this.vrmAccentMaterials = [];
  }

  public dispose(): void {
    this.detachVrmGear();
    for (const grp of [this.baseFloorGroup, this.cubesGroup, this.orbGroup]) {
      this.scene.remove(grp);
      grp.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
          obj.geometry.dispose();
          const mat = obj.material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat.dispose();
        }
      });
    }
    this.persistentAccentMaterials = [];
    this.cubes = [];
  }
}
