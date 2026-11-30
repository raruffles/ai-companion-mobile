import * as THREE from "three";
import type { LanguageCode } from "@/types/companion";

/**
 * Sliding 3D interactive furniture & props for AINE's autonomous mini-life:
 * 1. Modern Lounge Chair (sitting & gaming_pc): slides in smoothly from right.
 * 2. Cozy Side-Profile Sculpted Bed (sleeping): horizontal along X (headboard left, duvet right),
 *    rounded plush mattress, tufted velvet headboard, puffy organic pillow & quilted duvet!
 * 3. Streamer / Cyber Gaming PC Desk (gaming_pc): angled sleek desk with glowing monitor,
 *    RGB keyboard & mouse positioned so her face, typing hands, and game screen stay 100% visible.
 * 4. Glowing "Fale comigo!" Handheld Sign (sign_talk): crisp CanvasTexture paddle waving playfully!
 */
export class VrmFurnitureRig {
  private scene: THREE.Scene;
  private chairGroup = new THREE.Group();
  private bedGroup = new THREE.Group();
  private pcDeskGroup = new THREE.Group();
  private signGroup = new THREE.Group();

  private accentMaterials: Array<THREE.MeshBasicMaterial | THREE.MeshStandardMaterial> = [];
  private signTexture: THREE.CanvasTexture | null = null;
  private signMeshMat: THREE.MeshBasicMaterial | null = null;
  private monitorTexture: THREE.CanvasTexture | null = null;
  private signLanguage: LanguageCode = "pt-BR";

  private chairSlide = 0;
  private bedSlide = 0;
  private pcSlide = 0;
  private signSlide = 0;

  private seatHeight = 0.44;
  private bedSurfaceY = 0.25;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.buildChair();
    this.buildBed();
    this.buildPcDesk();
    this.buildSign("pt-BR");

    this.chairGroup.visible = false;
    this.bedGroup.visible = false;
    this.pcDeskGroup.visible = false;
    this.signGroup.visible = false;

    this.scene.add(this.chairGroup);
    this.scene.add(this.bedGroup);
    this.scene.add(this.pcDeskGroup);
    this.scene.add(this.signGroup);
  }

  private buildChair(): void {
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x151923,
      roughness: 0.38,
      metalness: 0.55,
    });
    const cushionMat = new THREE.MeshStandardMaterial({
      color: 0x1f2536,
      roughness: 0.7,
      metalness: 0.08,
    });
    const accentMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.88,
    });
    this.accentMaterials.push(accentMat);

    // Sculpted seat cushion + rounded front edge
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 0.38), cushionMat);
    seat.position.set(0, 0.41, -0.02);
    this.chairGroup.add(seat);

    const seatFront = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.44, 14), cushionMat);
    seatFront.rotation.z = Math.PI / 2;
    seatFront.position.set(0, 0.41, 0.17);
    this.chairGroup.add(seatFront);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.012, 0.41), accentMat);
    trim.position.set(0, 0.376, -0.02);
    this.chairGroup.add(trim);

    // Ergonomic gamer/lounge backrest with side bolsters
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.54, 0.055), cushionMat);
    back.position.set(0, 0.70, -0.20);
    back.rotation.x = -0.08;
    this.chairGroup.add(back);

    for (const side of [-1, 1]) {
      const bolster = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.52, 12), cushionMat);
      bolster.position.set(side * 0.21, 0.70, -0.185);
      bolster.rotation.x = -0.08;
      this.chairGroup.add(bolster);
    }

    const headPillow = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 12), cushionMat);
    headPillow.scale.set(1.25, 0.58, 0.42);
    headPillow.position.set(0, 0.91, -0.18);
    this.chairGroup.add(headPillow);

    const backTrim = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.014, 0.06), accentMat);
    backTrim.position.set(0, 0.96, -0.22);
    this.chairGroup.add(backTrim);

    // Sleek angled legs
    const legGeo = new THREE.CylinderGeometry(0.016, 0.013, 0.40, 10);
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
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.028, 0.32), frameMat);
      arm.position.set(side * 0.24, 0.56, -0.03);
      this.chairGroup.add(arm);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.15, 0.028), frameMat);
      post.position.set(side * 0.24, 0.48, -0.14);
      this.chairGroup.add(post);
    }
  }

  private buildBed(): void {
    // Cozy sculpted horizontal side-profile bed oriented along X:
    // Headboard on -X (left), plush duvet on +X (right) — matches user visual reference with elevated beauty!
    const woodFrameMat = new THREE.MeshStandardMaterial({
      color: 0x211d29,
      roughness: 0.48,
      metalness: 0.28,
    });
    const velvetMat = new THREE.MeshStandardMaterial({
      color: 0x2b2538,
      roughness: 0.82,
      metalness: 0.05,
    });
    const sheetMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.88,
      metalness: 0.0,
    });
    const pillowMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0,
    });
    const plushCushionMat = new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      roughness: 0.88,
      metalness: 0.0,
    });
    const duvetMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.78,
      metalness: 0.04,
    });
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.78,
    });
    this.accentMaterials.push(duvetMat, glowMat);

    // 4 tapered bed legs lifting the platform cleanly off the floor
    const legGeo = new THREE.CylinderGeometry(0.022, 0.015, 0.10, 12);
    for (const [lx, lz] of [
      [-0.72, 0.29],
      [0.72, 0.29],
      [-0.72, -0.29],
      [0.72, -0.29],
    ]) {
      const leg = new THREE.Mesh(legGeo, woodFrameMat);
      leg.position.set(lx, 0.05, lz);
      this.bedGroup.add(leg);
    }

    // Platform base + rounded side rails + soft ambient underglow
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.10, 0.68), woodFrameMat);
    base.position.set(0, 0.13, 0);
    this.bedGroup.add(base);

    const underGlow = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.012, 0.64), glowMat);
    underGlow.position.set(0, 0.075, 0);
    this.bedGroup.add(underGlow);

    // Tufted cushioned headboard on -X (left) with rounded plush crest
    const headFrame = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.50, 0.70), woodFrameMat);
    headFrame.position.set(-0.77, 0.34, 0);
    this.bedGroup.add(headFrame);

    const headCrest = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.70, 14), velvetMat);
    headCrest.rotation.x = Math.PI / 2;
    headCrest.position.set(-0.76, 0.59, 0);
    this.bedGroup.add(headCrest);

    // 3 soft tufted velvet headboard panels facing +X
    for (const pz of [-0.21, 0, 0.21]) {
      const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), velvetMat);
      tuft.scale.set(0.32, 1.55, 0.88);
      tuft.position.set(-0.72, 0.40, pz);
      this.bedGroup.add(tuft);
    }

    const headGlow = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.016, 0.66), glowMat);
    headGlow.position.set(-0.73, 0.58, 0);
    this.bedGroup.add(headGlow);

    // Subtle low footboard on +X (right)
    const footBoard = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.20, 0.70), woodFrameMat);
    footBoard.position.set(0.77, 0.19, 0);
    this.bedGroup.add(footBoard);

    // Plush rounded mattress (body + rounded front/back bolster edges)
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.12, 0.60), sheetMat);
    mattress.position.set(0.01, 0.23, 0);
    this.bedGroup.add(mattress);

    for (const sz of [-0.30, 0.30]) {
      const mEdge = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 1.46, 14), sheetMat);
      mEdge.rotation.z = Math.PI / 2;
      mEdge.position.set(0.01, 0.23, sz);
      this.bedGroup.add(mEdge);
    }

    // Organic puffy sculpted pillow on left (-X) — soft rounded oval, zero harsh triangle edges!
    const pillow = new THREE.Mesh(new THREE.SphereGeometry(0.22, 22, 16), pillowMat);
    pillow.scale.set(0.82, 0.42, 1.15);
    pillow.position.set(-0.54, 0.34, -0.02);
    pillow.rotation.z = -0.22;
    this.bedGroup.add(pillow);

    // Cute warm pastel accent mini cushion tucked behind pillow
    const miniCushion = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), plushCushionMat);
    miniCushion.scale.set(0.65, 0.75, 0.95);
    miniCushion.position.set(-0.64, 0.40, -0.22);
    miniCushion.rotation.z = -0.35;
    this.bedGroup.add(miniCushion);

    // Quilted cozy duvet blanket covering right half (+X) with soft rounded contours
    const duvetCore = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.16, 0.62), duvetMat);
    duvetCore.position.set(0.31, 0.34, 0);
    this.bedGroup.add(duvetCore);

    // Rounded pillowy top ridge & edges on duvet so it feels soft & draped, not boxy!
    const duvetTop = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.86, 18), duvetMat);
    duvetTop.rotation.z = Math.PI / 2;
    duvetTop.scale.set(0.24, 1, 1.06);
    duvetTop.position.set(0.31, 0.415, 0);
    this.bedGroup.add(duvetTop);

    // Soft rolled white top sheet cuff at waist level (clean folded edge facing viewer, zero cylinder end-disc!)
    const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.19, 0.64), pillowMat);
    cuff.position.set(-0.11, 0.355, 0);
    this.bedGroup.add(cuff);

    const cuffTop = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.64, 14), pillowMat);
    cuffTop.rotation.x = Math.PI / 2;
    cuffTop.scale.set(1.0, 1.0, 0.42);
    cuffTop.position.set(-0.11, 0.448, 0);
    this.bedGroup.add(cuffTop);

    // Decorative quilted stitch bands across duvet
    for (const qx of [0.14, 0.38, 0.60]) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.016, 0.63), glowMat);
      seam.position.set(qx, 0.475, 0);
      this.bedGroup.add(seam);
    }
  }

  private buildMonitorTexture(): THREE.CanvasTexture | null {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 288;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const grad = ctx.createLinearGradient(0, 0, 512, 288);
    grad.addColorStop(0, "#0b1120");
    grad.addColorStop(0.5, "#172554");
    grad.addColorStop(1, "#311042");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 288);

    // Stylized cyber game HUD waves & minimap
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, 476, 252);

    ctx.fillStyle = "rgba(34, 211, 238, 0.16)";
    ctx.fillRect(34, 38, 195, 118);
    ctx.fillStyle = "rgba(244, 114, 182, 0.18)";
    ctx.fillRect(248, 38, 228, 118);

    ctx.strokeStyle = "#22d3ee";
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = 36; x <= 476; x += 14) {
      const y = 212 + Math.sin(x * 0.05) * 24;
      if (x === 36) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.fillStyle = "#e0f2fe";
    ctx.font = "bold 22px sans-serif";
    ctx.fillText("AINE OS // PLAY", 48, 92);
    ctx.fillStyle = "#f472b6";
    ctx.font = "bold 20px monospace";
    ctx.fillText("144 FPS • LIVE", 268, 92);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  private buildPcDesk(): void {
    const deskMat = new THREE.MeshStandardMaterial({
      color: 0x111521,
      roughness: 0.4,
      metalness: 0.55,
    });
    const peripheralMat = new THREE.MeshStandardMaterial({
      color: 0x1e2433,
      roughness: 0.5,
      metalness: 0.35,
    });
    const accentMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
    });
    this.accentMaterials.push(accentMat);

    // Compact streamer/gaming desk positioned cleanly in front-right so face stays 100% clear!
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.035, 0.38), deskMat);
    top.position.set(0, 0.62, 0);
    this.pcDeskGroup.add(top);

    const edgeGlow = new THREE.Mesh(new THREE.BoxGeometry(0.77, 0.012, 0.39), accentMat);
    edgeGlow.position.set(0, 0.60, 0);
    this.pcDeskGroup.add(edgeGlow);

    const legGeo = new THREE.BoxGeometry(0.032, 0.61, 0.032);
    for (const [lx, lz] of [
      [-0.34, 0.15],
      [0.34, 0.15],
      [-0.34, -0.15],
      [0.34, -0.15],
    ]) {
      const leg = new THREE.Mesh(legGeo, deskMat);
      leg.position.set(lx, 0.305, lz);
      this.pcDeskGroup.add(leg);
    }

    // Angled side-placed widescreen gaming monitor (offset +X so it never blocks Hikari's face!)
    const standPost = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.025), deskMat);
    standPost.position.set(0.22, 0.70, -0.05);
    this.pcDeskGroup.add(standPost);

    const standFoot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.012, 0.10), deskMat);
    standFoot.position.set(0.22, 0.644, -0.05);
    this.pcDeskGroup.add(standFoot);

    const monitorGroup = new THREE.Group();
    monitorGroup.position.set(0.22, 0.85, -0.04);
    monitorGroup.rotation.y = -0.58; // Angled nicely toward both her & viewer!

    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.25, 0.022), deskMat);
    monitorGroup.add(bezel);

    this.monitorTexture = this.buildMonitorTexture();
    const screenMat = new THREE.MeshBasicMaterial({
      color: this.monitorTexture ? 0xffffff : 0x38bdf8,
      map: this.monitorTexture ?? undefined,
    });
    const screenFront = new THREE.Mesh(new THREE.PlaneGeometry(0.41, 0.22), screenMat);
    screenFront.position.set(0, 0, 0.013);
    monitorGroup.add(screenFront);

    // Subtle glowing emblem on monitor rear too
    const rearGlow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.014, 0.004), accentMat);
    rearGlow.position.set(0, 0, -0.013);
    monitorGroup.add(rearGlow);
    this.pcDeskGroup.add(monitorGroup);

    // RGB Mechanical Keyboard right in front of her hands
    const kb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.018, 0.11), peripheralMat);
    kb.position.set(-0.08, 0.648, 0.06);
    this.pcDeskGroup.add(kb);

    const kbRgb = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.008, 0.09), accentMat);
    kbRgb.position.set(-0.08, 0.658, 0.06);
    this.pcDeskGroup.add(kbRgb);

    // Gaming mouse + pad
    const mouse = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), peripheralMat);
    mouse.scale.set(0.85, 0.55, 1.35);
    mouse.position.set(0.14, 0.65, 0.08);
    this.pcDeskGroup.add(mouse);
  }

  private buildSignTexture(language: LanguageCode): THREE.CanvasTexture | null {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.fillStyle = "#0b1120";
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, 484, 228);

    ctx.fillStyle = "#f8fafc";
    ctx.textAlign = "center";
    ctx.font = "bold 46px sans-serif";
    ctx.fillText(language === "pt-BR" ? "Fale comigo! 💬" : "Talk to me! 💬", 256, 118);

    ctx.fillStyle = "#38bdf8";
    ctx.font = "600 28px sans-serif";
    ctx.fillText(
      language === "pt-BR" ? "Oi! Tô aqui ✨" : "Hey! I'm right here ✨",
      256,
      178,
    );

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  private buildSign(language: LanguageCode): void {
    this.signLanguage = language;
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x161b26,
      roughness: 0.4,
      metalness: 0.45,
    });
    const accentMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
    });
    this.accentMaterials.push(accentMat);

    // Handle
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.24, 10), frameMat);
    handle.position.set(0, -0.17, 0);
    this.signGroup.add(handle);

    // Board backing + glow border (compact sleek size so it sits cleanly beside her head!)
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.20, 0.018), frameMat);
    this.signGroup.add(board);

    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.375, 0.215, 0.01), accentMat);
    rim.position.set(0, 0, -0.002);
    this.signGroup.add(rim);

    this.signTexture = this.buildSignTexture(language);
    this.signMeshMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: this.signTexture ?? undefined,
    });
    const front = new THREE.Mesh(new THREE.PlaneGeometry(0.335, 0.175), this.signMeshMat);
    front.position.set(0, 0, 0.011);
    this.signGroup.add(front);
  }

  public setLanguage(language: LanguageCode): void {
    if (this.signLanguage === language || !this.signMeshMat) return;
    this.signLanguage = language;
    const next = this.buildSignTexture(language);
    if (next) {
      this.signTexture?.dispose();
      this.signTexture = next;
      this.signMeshMat.map = next;
      this.signMeshMat.needsUpdate = true;
    }
  }

  public calibrateForAvatar(hipsY: number, height: number): void {
    const chairScale = Math.max(0.75, Math.min(1.12, hipsY / 0.80));
    this.chairGroup.scale.setScalar(chairScale);
    this.pcDeskGroup.scale.setScalar(chairScale);
    this.seatHeight = 0.44 * chairScale;

    const bedScale = Math.max(0.82, Math.min(1.14, height / 1.44));
    this.bedGroup.scale.setScalar(bedScale);
    this.bedSurfaceY = 0.30 * bedScale;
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
    elapsed: number,
    wantChair: boolean,
    wantBed: boolean,
    wantPcDesk: boolean,
    wantSign: boolean,
    hologramEnabled: boolean,
    avatarHeadY: number,
    capsulePosX: number,
  ): { chairSlide: number; bedSlide: number; pcSlide: number; signSlide: number } {
    const dt = Math.min(0.05, delta);
    const kIn = 1 - Math.exp(-5.0 * dt);
    const kOut = 1 - Math.exp(-12.5 * dt); // Retract old props briskly so props never collide!

    const chairTarget = (wantChair || wantPcDesk) && !hologramEnabled ? 1 : 0;
    const bedTarget = wantBed && !hologramEnabled ? 1 : 0;
    const pcTarget = wantPcDesk && !hologramEnabled ? 1 : 0;
    const signTarget = wantSign && !hologramEnabled ? 1 : 0;

    this.chairSlide += (chairTarget - this.chairSlide) * (chairTarget ? kIn : kOut);
    this.bedSlide += (bedTarget - this.bedSlide) * (bedTarget ? kIn : kOut);
    this.pcSlide += (pcTarget - this.pcSlide) * (pcTarget ? kIn : kOut);
    this.signSlide += (signTarget - this.signSlide) * (signTarget ? kIn : kOut);

    if (this.chairSlide < 0.01 && chairTarget === 0) this.chairSlide = 0;
    if (this.bedSlide < 0.01 && bedTarget === 0) this.bedSlide = 0;
    if (this.pcSlide < 0.01 && pcTarget === 0) this.pcSlide = 0;
    if (this.signSlide < 0.01 && signTarget === 0) this.signSlide = 0;

    this.chairGroup.visible = this.chairSlide > 0.015;
    if (this.chairGroup.visible) {
      const eased = 1 - Math.pow(1 - this.chairSlide, 3);
      this.chairGroup.position.set((1 - eased) * 1.75, 0, -0.06);
    }

    this.bedGroup.visible = this.bedSlide > 0.015;
    if (this.bedGroup.visible) {
      const eased = 1 - Math.pow(1 - this.bedSlide, 3);
      this.bedGroup.position.set(-(1 - eased) * 2.35, 0, -0.04);
    }

    this.pcDeskGroup.visible = this.pcSlide > 0.015;
    if (this.pcDeskGroup.visible) {
      const eased = 1 - Math.pow(1 - this.pcSlide, 3);
      this.pcDeskGroup.position.set(0.14 + (1 - eased) * 1.85, 0, 0.34);
    }

    this.signGroup.visible = this.signSlide > 0.015;
    if (this.signGroup.visible) {
      const eased = 1 - Math.pow(1 - this.signSlide, 3);
      const waveZ = Math.sin(elapsed * 3.8) * 0.08;
      // Positioned cleanly to the right of her shoulder/head so her face is 100% unobstructed!
      this.signGroup.position.set(
        capsulePosX + 0.42,
        Math.max(1.06, avatarHeadY - 0.10) - (1 - eased) * 0.38,
        0.14,
      );
      this.signGroup.scale.setScalar(0.35 + 0.65 * eased);
      this.signGroup.rotation.set(0, -0.18, waveZ);
    }

    return {
      chairSlide: this.chairSlide,
      bedSlide: this.bedSlide,
      pcSlide: this.pcSlide,
      signSlide: this.signSlide,
    };
  }

  public dispose(): void {
    this.signTexture?.dispose();
    this.signTexture = null;
    this.monitorTexture?.dispose();
    this.monitorTexture = null;
    for (const grp of [this.chairGroup, this.bedGroup, this.pcDeskGroup, this.signGroup]) {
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
