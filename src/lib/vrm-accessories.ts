import * as THREE from "three";
import type { VRM } from "@pixiv/three-vrm";
import type { WardrobeConfig } from "@/types/companion";
import { createFabricPatternTexture } from "./vrm-body-composer";

/**
 * Procedural 3D Dress-Up garments, fashion accessories, and holographic stage props
 * attached directly to VRM normalized humanoid bones so they follow movement naturally:
 * - 3D Pleated Skirt (hips) with live color + plaid/denim/stripes/polka/cyber patterns
 * - Anime Hair Bow / Ribbon, Fashion Glasses, Cat-Ear Headset, Cyber Visor (head)
 * - Choker Necklace (neck)
 * - Stylized Backpack & Holo Wings (chest/upperChest)
 * - Luminous Capsule Ring, Floating Holo Cubes, Energy Orb (stage)
 */
export class VrmAccessoriesRig {
  private scene: THREE.Scene;
  private capsuleGroup = new THREE.Group();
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
  private skirtGroup: THREE.Group | null = null;

  private skirtMeshMat: THREE.MeshStandardMaterial | null = null;
  private skirtTexture: THREE.CanvasTexture | null = null;
  private skirtSignature = "";
  private wingLeft: THREE.Mesh | null = null;
  private wingRight: THREE.Mesh | null = null;

  private cubes: Array<{ mesh: THREE.LineSegments; basePos: THREE.Vector3; speed: number; phase: number }> = [];
  private persistentAccentMaterials: Array<THREE.MeshStandardMaterial | THREE.MeshBasicMaterial | THREE.LineBasicMaterial> = [];
  private vrmAccentMaterials: Array<THREE.MeshStandardMaterial | THREE.MeshBasicMaterial | THREE.LineBasicMaterial> = [];
  private orbCore: THREE.Mesh | null = null;
  private orbWireOuter: THREE.LineSegments | null = null;
  private orbWireInner: THREE.LineSegments | null = null;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.buildCapsuleRig();
    this.buildHoloCubesRig();
    this.buildEnergyOrbRig();

    this.scene.add(this.capsuleGroup);
    this.scene.add(this.cubesGroup);
    this.scene.add(this.orbGroup);

    this.capsuleGroup.visible = true;
    this.cubesGroup.visible = true;
    this.orbGroup.visible = false;
  }

  private buildCapsuleRig(): void {
    const ringGeo = new THREE.TorusGeometry(0.56, 0.012, 8, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xec4899,
      transparent: true,
      opacity: 0.85,
    });
    this.persistentAccentMaterials.push(ringMat);
    const baseRing = new THREE.Mesh(ringGeo, ringMat);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.012;
    this.capsuleGroup.add(baseRing);

    const outerRingGeo = new THREE.TorusGeometry(0.64, 0.005, 6, 32);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0xec4899,
      transparent: true,
      opacity: 0.32,
    });
    this.persistentAccentMaterials.push(outerRingMat);
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.y = 0.006;
    this.capsuleGroup.add(outerRing);

    const floorGeo = new THREE.CircleGeometry(0.56, 24);
    const floorMat = new THREE.MeshBasicMaterial({
      color: 0xec4899,
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
    });
    this.persistentAccentMaterials.push(floorMat);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.004;
    this.capsuleGroup.add(floor);

    const topRingGeo = new THREE.TorusGeometry(0.46, 0.006, 6, 24);
    const topRingMat = new THREE.MeshBasicMaterial({
      color: 0xec4899,
      transparent: true,
      opacity: 0.25,
    });
    this.persistentAccentMaterials.push(topRingMat);
    const topRing = new THREE.Mesh(topRingGeo, topRingMat);
    topRing.rotation.x = Math.PI / 2;
    topRing.position.y = 1.88;
    this.capsuleGroup.add(topRing);
  }

  private buildHoloCubesRig(): void {
    const specs = [
      { pos: new THREE.Vector3(-0.52, 1.48, -0.25), size: 0.095, speed: 0.9, phase: 0.2 },
      { pos: new THREE.Vector3(0.54, 1.38, -0.18), size: 0.085, speed: 1.15, phase: 1.5 },
      { pos: new THREE.Vector3(-0.46, 0.92, -0.32), size: 0.075, speed: 0.8, phase: 2.8 },
      { pos: new THREE.Vector3(0.48, 0.74, -0.28), size: 0.09, speed: 1.05, phase: 4.1 },
      { pos: new THREE.Vector3(0.18, 1.66, -0.4), size: 0.068, speed: 1.25, phase: 5.3 },
    ];

    for (const spec of specs) {
      const boxGeo = new THREE.BoxGeometry(spec.size, spec.size, spec.size);
      const edgesGeo = new THREE.EdgesGeometry(boxGeo);
      boxGeo.dispose();
      const lineMat = new THREE.LineBasicMaterial({
        color: 0xec4899,
        transparent: true,
        opacity: 0.72,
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
    const innerGeo = new THREE.IcosahedronGeometry(0.22, 2);
    const innerEdges = new THREE.EdgesGeometry(innerGeo);
    innerGeo.dispose();
    const innerMat = new THREE.LineBasicMaterial({
      color: 0xec4899,
      transparent: true,
      opacity: 0.92,
    });
    this.persistentAccentMaterials.push(innerMat);
    this.orbWireInner = new THREE.LineSegments(innerEdges, innerMat);

    const outerGeo = new THREE.IcosahedronGeometry(0.32, 1);
    const outerEdges = new THREE.EdgesGeometry(outerGeo);
    outerGeo.dispose();
    const outerMat = new THREE.LineBasicMaterial({
      color: 0xf472b6,
      transparent: true,
      opacity: 0.55,
    });
    this.persistentAccentMaterials.push(outerMat);
    this.orbWireOuter = new THREE.LineSegments(outerEdges, outerMat);

    const coreGeo = new THREE.SphereGeometry(0.13, 20, 20);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xec4899,
      transparent: true,
      opacity: 0.38,
    });
    this.persistentAccentMaterials.push(coreMat);
    this.orbCore = new THREE.Mesh(coreGeo, coreMat);

    this.orbGroup.add(this.orbCore, this.orbWireInner, this.orbWireOuter);
    this.orbGroup.position.set(0, 1.18, 0);
  }

  public attachToVrm(vrm: VRM, headY: number): void {
    this.detachVrmGear();
    this.orbGroup.position.set(0, Math.max(0.85, headY * 0.76), 0);
    vrm.scene.updateMatrixWorld(true);

    // Align every bone mount to world-space axes at rest pose (+Z = front toward camera, -Z = back)
    // so accessories orient identically on BOTH VRM 1.0 (Lyra/Seed-san) and VRM 0.x (Kael/Hikari/BotBunny/Orion)
    const createAlignedMount = (bone: THREE.Object3D, name: string): THREE.Group => {
      const mount = new THREE.Group();
      mount.name = name;
      const worldQuat = bone.getWorldQuaternion(new THREE.Quaternion());
      mount.quaternion.copy(worldQuat.invert());
      bone.add(mount);
      this.vrmMounts.push(mount);
      return mount;
    };

    // Scale accessories gently relative to model height (1.45m reference)
    const scale = Math.max(0.76, Math.min(1.18, headY / 1.44));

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
    const hipsBone =
      vrm.humanoid?.getNormalizedBoneNode("hips") ??
      vrm.humanoid?.getRawBoneNode("hips");

    const headNode = headBone ? createAlignedMount(headBone, "lyra_head_mount") : null;
    const neckNode = neckBone ? createAlignedMount(neckBone, "lyra_neck_mount") : null;
    const chestNode = chestBone ? createAlignedMount(chestBone, "lyra_chest_mount") : null;
    const hipsNode = hipsBone ? createAlignedMount(hipsBone, "lyra_hips_mount") : null;

    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x111419,
      roughness: 0.35,
      metalness: 0.55,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0xec4899,
      roughness: 0.35,
      metalness: 0.25,
    });
    const neonMat = new THREE.MeshBasicMaterial({ color: 0xec4899 });
    this.vrmAccentMaterials.push(accentMat, neonMat);

    if (headNode) {
      // 1. Cat-Ear Headset
      const headset = new THREE.Group();
      headset.name = "lyra_cat_headset";
      headset.scale.setScalar(scale);

      const band = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.011, 10, 28, Math.PI), darkMat);
      band.position.set(0, 0.095, 0);
      headset.add(band);

      for (const side of [-1, 1]) {
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.022, 16), darkMat);
        cup.rotation.z = Math.PI / 2;
        cup.position.set(side * 0.115, 0.075, 0);
        headset.add(cup);

        const cupRing = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.004, 8, 20), neonMat);
        cupRing.rotation.y = Math.PI / 2;
        cupRing.position.set(side * 0.127, 0.075, 0);
        headset.add(cupRing);

        const earShell = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.062, 4), darkMat);
        earShell.position.set(side * 0.072, 0.215, 0.005);
        earShell.rotation.z = -side * 0.24;
        headset.add(earShell);

        const earGlow = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.044, 4), neonMat);
        earGlow.position.set(side * 0.072, 0.214, 0.014);
        earGlow.rotation.z = -side * 0.24;
        headset.add(earGlow);
      }
      headset.visible = false;
      headNode.add(headset);
      this.headsetGroup = headset;

      // 2. Cyber Holographic Visor
      const visor = new THREE.Group();
      visor.name = "lyra_cyber_visor";
      visor.scale.setScalar(scale);
      const visorMat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      });
      this.vrmAccentMaterials.push(visorMat);
      const visorMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.118, 0.116, 0.036, 24, 1, true, -0.78, 1.56),
        visorMat,
      );
      visorMesh.position.set(0, 0.088, 0.014);
      visor.add(visorMesh);
      visor.visible = false;
      headNode.add(visor);
      this.visorGroup = visor;

      // 3. Cute Anime Hair Bow / Headband Ribbon (like fashion dress-up games)
      const bow = new THREE.Group();
      bow.name = "lyra_hair_bow";
      bow.scale.setScalar(scale);
      const ribbonBand = new THREE.Mesh(
        new THREE.TorusGeometry(0.106, 0.010, 8, 28, Math.PI),
        accentMat,
      );
      ribbonBand.position.set(0, 0.095, 0.02);
      ribbonBand.rotation.x = -0.22;
      bow.add(ribbonBand);

      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.019, 12, 12), accentMat);
      knot.position.set(0.02, 0.205, 0.05);
      bow.add(knot);

      for (const side of [-1, 1]) {
        const loop = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.082, 12), accentMat);
        loop.position.set(0.02 + side * 0.048, 0.212, 0.045);
        loop.rotation.z = side * 1.38;
        loop.rotation.y = side * 0.25;
        loop.scale.set(1, 1, 0.45);
        bow.add(loop);
      }
      bow.visible = false;
      headNode.add(bow);
      this.hairBowGroup = bow;

      // 4. Fashion Glasses
      const glasses = new THREE.Group();
      glasses.name = "lyra_fashion_glasses";
      glasses.scale.setScalar(scale);
      const lensMat = new THREE.MeshBasicMaterial({
        color: 0x0f172a,
        transparent: true,
        opacity: 0.58,
      });
      for (const side of [-1, 1]) {
        const frame = new THREE.Mesh(new THREE.TorusGeometry(0.029, 0.0045, 8, 20), accentMat);
        frame.position.set(side * 0.036, 0.088, 0.108);
        glasses.add(frame);

        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.027, 16), lensMat);
        lens.position.set(side * 0.036, 0.088, 0.107);
        glasses.add(lens);

        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.005, 0.095), accentMat);
        arm.position.set(side * 0.066, 0.090, 0.06);
        glasses.add(arm);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.004, 0.004), accentMat);
      bridge.position.set(0, 0.091, 0.11);
      glasses.add(bridge);
      glasses.visible = false;
      headNode.add(glasses);
      this.glassesGroup = glasses;
    }

    if (neckNode) {
      // 5. Choker / Necklace with glowing gem charm
      const choker = new THREE.Group();
      choker.name = "lyra_choker";
      choker.scale.setScalar(scale);
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.007, 8, 24), darkMat);
      strap.rotation.x = Math.PI / 2;
      strap.position.set(0, 0.025, 0.004);
      choker.add(strap);

      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.013, 0), neonMat);
      gem.position.set(0, 0.012, 0.058);
      choker.add(gem);
      choker.visible = false;
      neckNode.add(choker);
      this.chokerGroup = choker;
    }

    if (chestNode) {
      // 6. Stylized Mini Backpack
      const pack = new THREE.Group();
      pack.name = "lyra_backpack";
      pack.scale.setScalar(scale);
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.09), accentMat);
      body.position.set(0, 0.04, -0.145);
      pack.add(body);
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.028), darkMat);
      pocket.position.set(0, -0.01, -0.195);
      pack.add(pocket);
      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.018, 0.015), neonMat);
      clasp.position.set(0, 0.04, -0.205);
      pack.add(clasp);
      pack.visible = false;
      chestNode.add(pack);
      this.backpackGroup = pack;

      // 7. Holographic Twin Wings
      const wings = new THREE.Group();
      wings.name = "lyra_holo_wings";
      wings.scale.setScalar(scale);
      const wingMat = new THREE.MeshBasicMaterial({
        color: 0xec4899,
        transparent: true,
        opacity: 0.38,
        side: THREE.DoubleSide,
      });
      this.vrmAccentMaterials.push(wingMat);

      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, 0);
      wingShape.quadraticCurveTo(0.24, 0.24, 0.44, 0.14);
      wingShape.quadraticCurveTo(0.32, -0.06, 0.26, -0.22);
      wingShape.quadraticCurveTo(0.10, -0.14, 0, -0.06);
      wingShape.closePath();

      const leftGeo = new THREE.ShapeGeometry(wingShape);
      const leftMesh = new THREE.Mesh(leftGeo, wingMat);
      leftMesh.position.set(0.05, 0.08, -0.13);
      leftMesh.rotation.y = -0.35;
      wings.add(leftMesh);
      this.wingLeft = leftMesh;

      const rightGeo = new THREE.ShapeGeometry(wingShape);
      const rightMesh = new THREE.Mesh(rightGeo, wingMat);
      rightMesh.position.set(-0.05, 0.08, -0.13);
      rightMesh.scale.x = -1;
      rightMesh.rotation.y = 0.35;
      wings.add(rightMesh);
      this.wingRight = rightMesh;

      wings.visible = false;
      chestNode.add(wings);
      this.wingsGroup = wings;
    }

    if (hipsNode) {
      // 8. Real 3D Corrugated Pleated Skirt attached to hips bone!
      const skirt = new THREE.Group();
      skirt.name = "lyra_pleated_skirt";
      skirt.scale.setScalar(scale);

      const radialSegs = 40;
      const skirtGeo = new THREE.CylinderGeometry(0.125, 0.275, 0.30, radialSegs, 3, true);
      const posAttr = skirtGeo.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const vz = posAttr.getZ(i);
        const angle = Math.atan2(vz, vx);
        const baseR = Math.hypot(vx, vz);
        // Stronger crisp pleats near bottom hem (vy < 0)
        const hemWeight = Math.max(0, (0.15 - vy) / 0.3);
        const pleat = Math.sin(angle * 16) * 0.015 * hemWeight;
        const rNext = baseR + pleat;
        // Slightly oval cross-section matching human hips (wider X, flatter Z)
        posAttr.setX(i, Math.cos(angle) * rNext * 1.12);
        posAttr.setZ(i, Math.sin(angle) * rNext * 0.90);
      }
      skirtGeo.computeVertexNormals();

      const skirtMat = new THREE.MeshStandardMaterial({
        color: 0x2563eb,
        roughness: 0.72,
        metalness: 0.05,
        side: THREE.DoubleSide,
      });
      this.skirtMeshMat = skirtMat;

      const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
      skirtMesh.position.set(0, -0.09, -0.005);
      skirt.add(skirtMesh);

      // Matching waistband belt
      const waistGeo = new THREE.TorusGeometry(0.132, 0.013, 8, 28);
      const waistMesh = new THREE.Mesh(waistGeo, skirtMat);
      waistMesh.rotation.x = Math.PI / 2;
      waistMesh.scale.set(1.12, 0.9, 1);
      waistMesh.position.set(0, 0.058, -0.005);
      skirt.add(waistMesh);

      skirt.visible = false;
      hipsNode.add(skirt);
      this.skirtGroup = skirt;
    }
  }

  public applyConfig(wardrobe: WardrobeConfig, hologramEnabled: boolean): void {
    const color = new THREE.Color(wardrobe.accentColor || "#EC4899");
    for (const mat of [...this.persistentAccentMaterials, ...this.vrmAccentMaterials]) {
      if ("color" in mat && mat.color) {
        mat.color.copy(color);
      }
    }

    this.capsuleGroup.visible = wardrobe.capsuleFrame && !hologramEnabled;
    this.cubesGroup.visible = wardrobe.holoCubes;
    this.orbGroup.visible = wardrobe.orbMode;

    const showAvatarGear = !wardrobe.orbMode;
    if (this.headsetGroup) this.headsetGroup.visible = wardrobe.catHeadset && showAvatarGear;
    if (this.visorGroup) this.visorGroup.visible = wardrobe.cyberVisor && showAvatarGear;
    if (this.hairBowGroup) this.hairBowGroup.visible = wardrobe.hairBow && showAvatarGear;
    if (this.glassesGroup) this.glassesGroup.visible = wardrobe.glasses && showAvatarGear;
    if (this.chokerGroup) this.chokerGroup.visible = wardrobe.choker && showAvatarGear;
    if (this.backpackGroup) this.backpackGroup.visible = wardrobe.backpack && showAvatarGear;
    if (this.wingsGroup) this.wingsGroup.visible = wardrobe.holoWings && showAvatarGear;

    const showSkirt = wardrobe.bottomStyle === "pleated-skirt" && showAvatarGear;
    if (this.skirtGroup) {
      this.skirtGroup.visible = showSkirt;
    }
    if (showSkirt && this.skirtMeshMat) {
      const skirtHex = wardrobe.bottomColor || "#1D4ED8";
      const sig = `${wardrobe.pattern}|${skirtHex}|${wardrobe.accentColor}`;
      if (this.skirtSignature !== sig) {
        this.skirtTexture?.dispose();
        this.skirtTexture = createFabricPatternTexture(
          wardrobe.pattern,
          skirtHex,
          wardrobe.accentColor || "#F8FAFC",
        );
        this.skirtMeshMat.map = this.skirtTexture;
        this.skirtMeshMat.color.setHex(0xffffff);
        this.skirtMeshMat.needsUpdate = true;
        this.skirtSignature = sig;
      }
    }
  }

  public update(elapsed: number, audioEnergy: number, rootOffsetX: number): void {
    if (this.cubesGroup.visible) {
      for (const cube of this.cubes) {
        cube.mesh.position.x =
          cube.basePos.x + rootOffsetX * 0.35 + Math.sin(elapsed * 0.5 + cube.phase) * 0.04;
        cube.mesh.position.y = cube.basePos.y + Math.sin(elapsed * cube.speed + cube.phase) * 0.045;
        cube.mesh.rotation.x = elapsed * 0.55 * cube.speed;
        cube.mesh.rotation.y = elapsed * 0.72 * cube.speed;
      }
    }

    if (this.wingsGroup?.visible && this.wingLeft && this.wingRight) {
      const flap = Math.sin(elapsed * 2.4) * 0.14 + audioEnergy * 0.12;
      this.wingLeft.rotation.y = -0.35 - flap;
      this.wingRight.rotation.y = 0.35 + flap;
    }

    if (this.orbGroup.visible) {
      const pulse = 1 + Math.sin(elapsed * 2.6) * 0.05 + audioEnergy * 0.28;
      this.orbGroup.position.x = rootOffsetX * 0.55;
      if (this.orbWireInner) {
        this.orbWireInner.rotation.y = elapsed * 0.65;
        this.orbWireInner.rotation.x = elapsed * 0.38;
        this.orbWireInner.scale.setScalar(pulse);
      }
      if (this.orbWireOuter) {
        this.orbWireOuter.rotation.y = -elapsed * 0.42;
        this.orbWireOuter.rotation.z = elapsed * 0.28;
        this.orbWireOuter.scale.setScalar(1 + audioEnergy * 0.38);
      }
      if (this.orbCore) {
        this.orbCore.scale.setScalar(0.92 + audioEnergy * 0.32);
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
      this.skirtGroup,
    ]) {
      disposeGroup(grp);
    }
    for (const mount of this.vrmMounts) {
      mount.parent?.remove(mount);
    }
    this.vrmMounts = [];
    this.skirtTexture?.dispose();
    this.skirtTexture = null;
    this.skirtMeshMat = null;
    this.skirtSignature = "";
    this.headsetGroup = null;
    this.visorGroup = null;
    this.hairBowGroup = null;
    this.glassesGroup = null;
    this.chokerGroup = null;
    this.backpackGroup = null;
    this.wingsGroup = null;
    this.skirtGroup = null;
    this.wingLeft = null;
    this.wingRight = null;
    this.vrmAccentMaterials = [];
  }

  public dispose(): void {
    this.detachVrmGear();
    for (const grp of [this.capsuleGroup, this.cubesGroup, this.orbGroup]) {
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
