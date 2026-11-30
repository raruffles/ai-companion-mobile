import * as THREE from "three";

/**
 * Sliding 3D interactive furniture props for AINE's autonomous mini-life:
 * - Modern Lounge Chair: slides in from offscreen right when she decides to sit down.
 * - Cozy Minimalist Bed: slides in from offscreen left after 1.5 min inactivity (deep sleep)
 *   or when triggered manually, then slides smoothly offscreen when she wakes up.
 */
export class VrmFurnitureRig {
  private scene: THREE.Scene;
  private chairGroup = new THREE.Group();
  private bedGroup = new THREE.Group();
  private accentMaterials: Array<THREE.MeshBasicMaterial | THREE.MeshStandardMaterial> = [];

  private chairSlide = 0; // 0 = offscreen right, 1 = centered
  private bedSlide = 0;   // 0 = offscreen left, 1 = centered
  private seatHeight = 0.44;
  private bedSurfaceY = 0.24;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.buildChair();
    this.buildBed();

    this.chairGroup.visible = false;
    this.bedGroup.visible = false;
    this.scene.add(this.chairGroup);
    this.scene.add(this.bedGroup);
  }

  private buildChair(): void {
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x151923,
      roughness: 0.4,
      metalness: 0.5,
    });
    const cushionMat = new THREE.MeshStandardMaterial({
      color: 0x1e2433,
      roughness: 0.72,
      metalness: 0.1,
    });
    const accentMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
    });
    this.accentMaterials.push(accentMat);

    // Seat cushion
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 0.40), cushionMat);
    seat.position.set(0, 0.41, -0.02);
    this.chairGroup.add(seat);

    // Glowing trim under seat
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.012, 0.41), accentMat);
    trim.position.set(0, 0.376, -0.02);
    this.chairGroup.add(trim);

    // Ergonomic backrest
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.055), cushionMat);
    back.position.set(0, 0.69, -0.20);
    back.rotation.x = -0.08;
    this.chairGroup.add(back);

    const backTrim = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.015, 0.06), accentMat);
    backTrim.position.set(0, 0.94, -0.22);
    this.chairGroup.add(backTrim);

    // Sleek angled legs
    const legGeo = new THREE.CylinderGeometry(0.016, 0.014, 0.40, 10);
    for (const [lx, lz] of [
      [-0.18, 0.14],
      [0.18, 0.14],
      [-0.18, -0.18],
      [0.18, -0.18],
    ]) {
      const leg = new THREE.Mesh(legGeo, frameMat);
      leg.position.set(lx, 0.20, lz);
      this.chairGroup.add(leg);
    }

    // Armrests
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.32), frameMat);
      arm.position.set(side * 0.23, 0.56, -0.04);
      this.chairGroup.add(arm);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.15, 0.03), frameMat);
      post.position.set(side * 0.23, 0.48, -0.14);
      this.chairGroup.add(post);
    }
  }

  private buildBed(): void {
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x131722,
      roughness: 0.45,
      metalness: 0.45,
    });
    const mattressMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.85,
      metalness: 0.02,
    });
    const pillowMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.9,
      metalness: 0.0,
    });
    const blanketMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.78,
      metalness: 0.05,
    });
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.75,
    });
    this.accentMaterials.push(blanketMat, glowMat);

    // Portrait-friendly minimalist bed oriented along Z (width 0.72m x length 1.44m)
    // Fits 100% inside narrow 390px mobile screens AND desktop studio without clipping!
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 1.48), frameMat);
    base.position.set(0, 0.07, 0);
    this.bedGroup.add(base);

    // Subtle underglow strip
    const glow = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.015, 1.50), glowMat);
    glow.position.set(0, 0.018, 0);
    this.bedGroup.add(glow);

    // Sleek headboard at the back (-Z)
    const headboard = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.48, 0.07), frameMat);
    headboard.position.set(0, 0.25, -0.72);
    this.bedGroup.add(headboard);

    const headboardGlow = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.016, 0.075), glowMat);
    headboardGlow.position.set(0, 0.47, -0.715);
    this.bedGroup.add(headboardGlow);

    // Soft mattress
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.11, 1.40), mattressMat);
    mattress.position.set(0, 0.18, 0.01);
    this.bedGroup.add(mattress);

    // Plump pillow at the back (-Z) propping up her head nicely
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.13, 0.32), pillowMat);
    pillow.position.set(0, 0.29, -0.50);
    pillow.rotation.x = 0.28;
    this.bedGroup.add(pillow);

    // Cozy thick duvet blanket tucking her warmly from waist to toes (+Z)
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.18, 0.92), blanketMat);
    blanket.position.set(0, 0.315, 0.26);
    this.bedGroup.add(blanket);

    // Folded white top cuff of duvet at waist level
    const fold = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.185, 0.12), pillowMat);
    fold.position.set(0, 0.318, -0.18);
    this.bedGroup.add(fold);
  }

  public calibrateForAvatar(hipsY: number, height: number): void {
    const chairScale = Math.max(0.75, Math.min(1.12, hipsY / 0.80));
    this.chairGroup.scale.setScalar(chairScale);
    this.seatHeight = 0.44 * chairScale;

    const bedScale = Math.max(0.8, Math.min(1.15, height / 1.42));
    this.bedGroup.scale.setScalar(bedScale);
    this.bedSurfaceY = 0.24 * bedScale;
  }

  public getSeatHeight(): number {
    return this.seatHeight;
  }

  public getBedSurfaceY(): number {
    return this.bedSurfaceY;
  }

  public setAccentColor(hex: string): void {
    const color = new THREE.Color(hex || "#38BDF8");
    for (const mat of this.accentMaterials) {
      mat.color.copy(color);
    }
  }

  public update(
    delta: number,
    wantChair: boolean,
    wantBed: boolean,
    hologramEnabled: boolean,
  ): { chairSlide: number; bedSlide: number } {
    const dt = Math.min(0.05, delta);
    const k = 1 - Math.exp(-4.5 * dt);

    const chairTarget = wantChair && !hologramEnabled ? 1 : 0;
    const bedTarget = wantBed && !hologramEnabled ? 1 : 0;

    this.chairSlide += (chairTarget - this.chairSlide) * k;
    this.bedSlide += (bedTarget - this.bedSlide) * k;

    if (this.chairSlide < 0.005 && chairTarget === 0) this.chairSlide = 0;
    if (this.bedSlide < 0.005 && bedTarget === 0) this.bedSlide = 0;

    this.chairGroup.visible = this.chairSlide > 0.01;
    if (this.chairGroup.visible) {
      const eased = 1 - Math.pow(1 - this.chairSlide, 3);
      this.chairGroup.position.set((1 - eased) * 1.75, 0, -0.06);
    }

    this.bedGroup.visible = this.bedSlide > 0.01;
    if (this.bedGroup.visible) {
      const eased = 1 - Math.pow(1 - this.bedSlide, 3);
      this.bedGroup.position.set(-(1 - eased) * 2.15, 0, -0.04);
    }

    return { chairSlide: this.chairSlide, bedSlide: this.bedSlide };
  }

  public dispose(): void {
    for (const grp of [this.chairGroup, this.bedGroup]) {
      this.scene.remove(grp);
      grp.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mat = obj.material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat.dispose();
        }
      });
    }
    this.accentMaterials = [];
  }
}
