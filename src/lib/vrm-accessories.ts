import * as THREE from "three";
import type { VRM } from "@pixiv/three-vrm";
import type { WardrobeConfig } from "@/types/companion";

/**
 * Procedural 3D holographic stage props & wearable accessories inspired by
 * Razer Project Ava (capsule LED ring, neon cat-ear headset, energy orb)
 * and Gatebox Azuma Hikari (floating neon wireframe cubes).
 */
export class VrmAccessoriesRig {
  private scene: THREE.Scene;
  private capsuleGroup = new THREE.Group();
  private cubesGroup = new THREE.Group();
  private orbGroup = new THREE.Group();
  private headsetGroup: THREE.Group | null = null;
  private visorGroup: THREE.Group | null = null;

  private cubes: Array<{ mesh: THREE.LineSegments; basePos: THREE.Vector3; speed: number; phase: number }> = [];
  private accentMaterials: Array<THREE.MeshStandardMaterial | THREE.MeshBasicMaterial | THREE.LineBasicMaterial> = [];
  private orbCore: THREE.Mesh | null = null;
  private orbWireOuter: THREE.LineSegments | null = null;
  private orbWireInner: THREE.LineSegments | null = null;
  private attachedHeadNode: THREE.Object3D | null = null;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.buildCapsuleRig();
    this.buildHoloCubesRig();
    this.buildRazerOrbRig();

    this.scene.add(this.capsuleGroup);
    this.scene.add(this.cubesGroup);
    this.scene.add(this.orbGroup);

    this.capsuleGroup.visible = true;
    this.cubesGroup.visible = true;
    this.orbGroup.visible = false;
  }

  private buildCapsuleRig(): void {
    // Razer Project Ava glowing LED base ring & subtle holographic floor disc
    const ringGeo = new THREE.TorusGeometry(0.56, 0.012, 12, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.85,
    });
    this.accentMaterials.push(ringMat);
    const baseRing = new THREE.Mesh(ringGeo, ringMat);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.012;
    this.capsuleGroup.add(baseRing);

    const outerRingGeo = new THREE.TorusGeometry(0.64, 0.005, 8, 64);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.32,
    });
    this.accentMaterials.push(outerRingMat);
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.y = 0.006;
    this.capsuleGroup.add(outerRing);

    const floorGeo = new THREE.CircleGeometry(0.56, 48);
    const floorMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
    });
    this.accentMaterials.push(floorMat);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.004;
    this.capsuleGroup.add(floor);

    // Subtle top spotlight ring (like the ceiling LEDs inside the Razer Ava tube)
    const topRingGeo = new THREE.TorusGeometry(0.46, 0.006, 8, 48);
    const topRingMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.25,
    });
    this.accentMaterials.push(topRingMat);
    const topRing = new THREE.Mesh(topRingGeo, topRingMat);
    topRing.rotation.x = Math.PI / 2;
    topRing.position.y = 1.88;
    this.capsuleGroup.add(topRing);
  }

  private buildHoloCubesRig(): void {
    // Gatebox-inspired floating glowing wireframe cubes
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
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.72,
      });
      this.accentMaterials.push(lineMat);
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

  private buildRazerOrbRig(): void {
    // Razer Project Ava glowing geometric holographic energy orb
    const innerGeo = new THREE.IcosahedronGeometry(0.22, 2);
    const innerEdges = new THREE.EdgesGeometry(innerGeo);
    innerGeo.dispose();
    const innerMat = new THREE.LineBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.92,
    });
    this.accentMaterials.push(innerMat);
    this.orbWireInner = new THREE.LineSegments(innerEdges, innerMat);

    const outerGeo = new THREE.IcosahedronGeometry(0.32, 1);
    const outerEdges = new THREE.EdgesGeometry(outerGeo);
    outerGeo.dispose();
    const outerMat = new THREE.LineBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.55,
    });
    this.accentMaterials.push(outerMat);
    this.orbWireOuter = new THREE.LineSegments(outerEdges, outerMat);

    const coreGeo = new THREE.SphereGeometry(0.13, 24, 24);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.38,
    });
    this.accentMaterials.push(coreMat);
    this.orbCore = new THREE.Mesh(coreGeo, coreMat);

    this.orbGroup.add(this.orbCore, this.orbWireInner, this.orbWireOuter);
    this.orbGroup.position.set(0, 1.18, 0);
  }

  public attachToVrm(vrm: VRM, headY: number): void {
    this.detachHeadGear();
    this.orbGroup.position.set(0, Math.max(0.85, headY * 0.76), 0);

    const headNode =
      vrm.humanoid?.getNormalizedBoneNode("head") ??
      vrm.humanoid?.getRawBoneNode("head");
    if (!headNode) return;
    this.attachedHeadNode = headNode;

    // 1. Razer Kraken Kitty / Project Ava Cat-Ear Cyber Headset
    const headset = new THREE.Group();
    headset.name = "kora_cat_headset";

    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x111419,
      roughness: 0.35,
      metalness: 0.65,
    });
    const neonMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    this.accentMaterials.push(neonMat);

    // Headband arch
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.011, 10, 32, Math.PI), darkMat);
    band.position.set(0, 0.095, 0.0);
    headset.add(band);

    // Left & right glowing earcups
    for (const side of [-1, 1]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.022, 18), darkMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(side * 0.115, 0.075, 0.0);
      headset.add(cup);

      const cupRing = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.004, 8, 24), neonMat);
      cupRing.rotation.y = Math.PI / 2;
      cupRing.position.set(side * 0.127, 0.075, 0.0);
      headset.add(cupRing);

      // Cat ears on headband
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
    visor.name = "kora_cyber_visor";
    const visorMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    });
    this.accentMaterials.push(visorMat);
    const visorMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.118, 0.116, 0.036, 28, 1, true, -0.78, 1.56),
      visorMat,
    );
    visorMesh.position.set(0, 0.088, 0.014);
    visor.add(visorMesh);
    visor.visible = false;
    headNode.add(visor);
    this.visorGroup = visor;
  }

  public applyConfig(wardrobe: WardrobeConfig, hologramEnabled: boolean): void {
    const color = new THREE.Color(wardrobe.accentColor || "#10B981");
    for (const mat of this.accentMaterials) {
      if ("color" in mat && mat.color) {
        mat.color.copy(color);
      }
    }

    this.capsuleGroup.visible = wardrobe.capsuleFrame && !hologramEnabled;
    this.cubesGroup.visible = wardrobe.holoCubes;
    this.orbGroup.visible = wardrobe.orbMode;
    if (this.headsetGroup) this.headsetGroup.visible = wardrobe.catHeadset && !wardrobe.orbMode;
    if (this.visorGroup) this.visorGroup.visible = wardrobe.cyberVisor && !wardrobe.orbMode;
  }

  public update(elapsed: number, audioEnergy: number, rootOffsetX: number): void {
    // Gently float & spin Gatebox holographic cubes
    if (this.cubesGroup.visible) {
      for (const cube of this.cubes) {
        cube.mesh.position.x = cube.basePos.x + rootOffsetX * 0.35 + Math.sin(elapsed * 0.5 + cube.phase) * 0.04;
        cube.mesh.position.y = cube.basePos.y + Math.sin(elapsed * cube.speed + cube.phase) * 0.045;
        cube.mesh.rotation.x = elapsed * 0.55 * cube.speed;
        cube.mesh.rotation.y = elapsed * 0.72 * cube.speed;
      }
    }

    // Animate Razer Energy Orb with voice energy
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

  private detachHeadGear(): void {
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
    disposeGroup(this.headsetGroup);
    disposeGroup(this.visorGroup);
    this.headsetGroup = null;
    this.visorGroup = null;
    this.attachedHeadNode = null;
    // Keep only persistent scene materials (capsule/cubes/orb)
    this.accentMaterials = this.accentMaterials.filter((m) => {
      // Scene props remain attached
      return this.capsuleGroup.children.some((c) => (c as THREE.Mesh).material === m) ||
        this.cubes.some((c) => c.mesh.material === m) ||
        this.orbCore?.material === m ||
        this.orbWireInner?.material === m ||
        this.orbWireOuter?.material === m;
    });
  }

  public dispose(): void {
    this.detachHeadGear();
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
    this.accentMaterials = [];
    this.cubes = [];
  }
}
