import * as THREE from "three";
import type { EmotionTag } from "@/types/companion";

/**
 * Generates an elliptical LatheGeometry with crisp normals so torso, hips,
 * legs, arms, tops, and skirts have smooth sculpted curves instead of boxy primitives.
 */
export function createEllipticalLathe(
  profile: Array<[number, number]>,
  scaleX = 1,
  scaleZ = 1,
  segments = 32,
): THREE.LatheGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
  const geo = new THREE.LatheGeometry(pts, segments);
  if (scaleX !== 1 || scaleZ !== 1) {
    geo.scale(scaleX, 1, scaleZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a real 3D fluted pleated skirt geometry with radial waves around the hem
 * so school pleated skirts and dresses look authentic from every camera angle.
 */
export function createPleatedSkirtGeometry(
  topRadius: number,
  bottomRadius: number,
  height: number,
  pleatCount = 18,
  pleatDepth = 0.014,
  scaleX = 1.12,
  scaleZ = 0.9,
): THREE.BufferGeometry {
  const radialSegs = pleatCount * 4;
  const heightSegs = 12;
  const geo = new THREE.CylinderGeometry(
    topRadius,
    bottomRadius,
    height,
    radialSegs,
    heightSegs,
    true,
  );
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = THREE.MathUtils.clamp((height * 0.5 - y) / Math.max(0.01, height), 0, 1);
    const angle = Math.atan2(z, x);
    const r = Math.hypot(x, z);
    const flare = t * t * 0.022;
    const pleat = Math.sin(angle * pleatCount) * pleatDepth * Math.pow(t, 0.85);
    const nextR = Math.max(0.02, r + flare + pleat);
    pos.setXYZ(i, Math.cos(angle) * nextR * scaleX, y, Math.sin(angle) * nextR * scaleZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted anime/fashion-doll head sphere where UV (0.5, 0.5) faces +Z directly
 * with soft chin taper, gentle cheek contour, and zero front seams.
 */
export function createSculptedHeadGeometry(radius = 0.112): THREE.SphereGeometry {
  const geo = new THREE.SphereGeometry(radius, 40, 30, -Math.PI * 0.5, Math.PI * 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const ny = y / radius;
    const nz = z / radius;

    // Gentle vertical oval proportion & soft anime/fashion chin taper
    y *= 1.07;
    if (ny < -0.12) {
      const chinT = THREE.MathUtils.clamp((-ny - 0.12) / 0.88, 0, 1);
      x *= 1 - chinT * 0.24;
      z *= 1 - chinT * 0.14;
      if (nz > 0.15) {
        z += chinT * 0.008;
      }
    } else {
      x *= 0.96;
    }

    // Subtle delicate nose bridge prominence on front center
    const noseDist = Math.hypot(x / 0.018, (y + 0.014) / 0.024);
    if (nz > 0.72 && noseDist < 1) {
      z += Math.cos(noseDist * Math.PI * 0.5) * 0.0085;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

export interface FashionDollFaceState {
  emotion: EmotionTag;
  blink: number;
  mouthOpen: number;
  lookX: number;
  lookY: number;
  eyeColor: string;
  mannequinMode: boolean;
}

/**
 * Renders a crisp 512x512 stylized fashion-doll face onto an offscreen canvas
 * with expressive eyes, specular highlights, arched lashes, rosy cheeks, and live lip-sync.
 */
export class FashionDollFaceRenderer {
  public readonly texture: THREE.CanvasTexture;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private lastKey = "";

  constructor() {
    if (typeof document !== "undefined") {
      this.canvas = document.createElement("canvas");
      this.canvas.width = 512;
      this.canvas.height = 512;
      this.ctx = this.canvas.getContext("2d");
      this.texture = new THREE.CanvasTexture(this.canvas);
    } else {
      const dummy = new Uint8Array([255, 224, 206, 255]);
      this.texture = new THREE.DataTexture(dummy, 1, 1) as unknown as THREE.CanvasTexture;
    }
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = true;
    this.render({
      emotion: "neutral",
      blink: 0,
      mouthOpen: 0,
      lookX: 0,
      lookY: 0,
      eyeColor: "#38BDF8",
      mannequinMode: false,
    });
  }

  public render(state: FashionDollFaceState): void {
    if (!this.ctx || !this.canvas) return;
    const blinkStep = Math.round(THREE.MathUtils.clamp(state.blink, 0, 1) * 10);
    const mouthStep = Math.round(THREE.MathUtils.clamp(state.mouthOpen, 0, 1) * 8);
    const lookXStep = Math.round(THREE.MathUtils.clamp(state.lookX, -1, 1) * 5);
    const lookYStep = Math.round(THREE.MathUtils.clamp(state.lookY, -1, 1) * 4);
    const key = `${state.mannequinMode ? "m" : "f"}|${state.emotion}|${blinkStep}|${mouthStep}|${lookXStep}|${lookYStep}|${state.eyeColor}`;
    if (key === this.lastKey) return;
    this.lastKey = key;

    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    if (state.mannequinMode) {
      // Clean neutral 3D artist mannequin head guide (zero face features, soft studio clay)
      ctx.fillStyle = "#D6DCE6";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "rgba(71, 85, 105, 0.35)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, 0);
      ctx.lineTo(w * 0.5, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, h * 0.5);
      ctx.lineTo(w, h * 0.5);
      ctx.stroke();
      this.texture.needsUpdate = true;
      return;
    }

    // Smooth warm porcelain-peach fashion-doll skin tone with gentle cheekbone & chin shading
    const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.46, 30, w * 0.5, h * 0.5, 290);
    bgGrad.addColorStop(0, "#FFE7D9");
    bgGrad.addColorStop(0.68, "#FAD5C0");
    bgGrad.addColorStop(1, "#EBB8A0");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Soft rosy fashion blush on both cheeks
    const blushAlpha = state.emotion === "happy" ? 0.36 : 0.26;
    for (const side of [-1, 1]) {
      const bx = w * 0.5 + side * 38;
      const by = h * 0.548;
      const blush = ctx.createRadialGradient(bx, by, 3, bx, by, 22);
      blush.addColorStop(0, `rgba(244, 114, 152, ${blushAlpha})`);
      blush.addColorStop(1, "rgba(244, 114, 152, 0)");
      ctx.fillStyle = blush;
      ctx.beginPath();
      ctx.arc(bx, by, 22, 0, Math.PI * 2);
      ctx.fill();
    }

    // Expressive Glossy Eyes (centered cleanly on front face ±20deg: x = 256 ± 28, y = 252)
    const blink = blinkStep / 10;
    const irisShiftX = (lookXStep / 5) * 3.8;
    const irisShiftY = -(lookYStep / 4) * 2.5;
    const eyeY = h * 0.492;
    const eyeHalfSpan = 27.5;

    for (const side of [-1, 1]) {
      const cx = w * 0.5 + side * eyeHalfSpan;
      this.drawEye(ctx, cx, eyeY, side, blink, irisShiftX, irisShiftY, state.emotion, state.eyeColor);
      this.drawEyebrow(ctx, cx, eyeY - 24, side, state.emotion);
    }

    // Delicate cute nose highlight & soft shadow dot
    ctx.fillStyle = "rgba(180, 110, 92, 0.36)";
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.544, 2.8, 1.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
    ctx.beginPath();
    ctx.ellipse(w * 0.5 - 1, h * 0.538, 2.0, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glossy Expressive Lips (animated with emotion + lip-sync mouthOpen)
    this.drawMouth(ctx, w * 0.5, h * 0.594, state.emotion, mouthStep / 8);

    this.texture.needsUpdate = true;
  }

  private drawEye(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    side: number,
    blink: number,
    shiftX: number,
    shiftY: number,
    emotion: EmotionTag,
    eyeColor: string,
  ): void {
    const rx = 17.5;
    const ry = 16;

    if (blink > 0.72) {
      // Closed peaceful / blinking lash arc
      ctx.strokeStyle = "#2A1B24";
      ctx.lineWidth = 4.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.9, cy + 2);
      ctx.quadraticCurveTo(cx, cy + (emotion === "happy" ? -7 : 8), cx + rx * 0.9, cy + 2);
      ctx.stroke();
      // Cute corner wing lashes
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx + side * (rx * 0.78), cy + 1);
      ctx.lineTo(cx + side * (rx * 1.06), cy - 3);
      ctx.stroke();
      return;
    }

    const openRatio = Math.max(0.18, 1 - blink * 0.92);
    const curRy = ry * openRatio;

    ctx.save();
    // Sclera clip shape
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, curRy, side * -0.05, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFDFD";
    ctx.fill();
    ctx.clip();

    // Layered luminous iris (guarded against invalid CSS colors from tampered storage/sync)
    const safeEyeColor = /^#[0-9a-f]{3,8}$/i.test(eyeColor) ? eyeColor : "#38BDF8";
    const ix = cx + shiftX;
    const iy = cy + shiftY + 1;
    const irisR = 12.2;
    const irisGrad = ctx.createRadialGradient(ix, iy - 3, 2, ix, iy + 2, irisR);
    irisGrad.addColorStop(0, "#1E1B4B");
    irisGrad.addColorStop(0.42, safeEyeColor);
    irisGrad.addColorStop(0.82, "#6366F1");
    irisGrad.addColorStop(1, "#1E1B4B");
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(ix, iy, irisR * 0.92, irisR * 1.06, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft bright lower crescent reflection inside iris
    ctx.fillStyle = "rgba(224, 242, 254, 0.55)";
    ctx.beginPath();
    ctx.ellipse(ix, iy + 6, 7.5, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Deep glossy pupil
    ctx.fillStyle = "#0F172A";
    ctx.beginPath();
    ctx.ellipse(ix, iy - 0.5, 5.2, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp twin anime/fashion catchlights
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.arc(ix - 4.5, iy - 5, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ix + 4.8, iy + 3.5, 2.0, 0, Math.PI * 2);
    ctx.fill();

    // Soft upper eyelid shadow
    ctx.fillStyle = "rgba(30, 27, 75, 0.2)";
    ctx.fillRect(cx - rx - 2, cy - curRy - 2, rx * 2 + 4, curRy * 0.45);
    ctx.restore();

    // Crisp dark upper winged eyeliner & lashes
    ctx.strokeStyle = "#23141E";
    ctx.lineWidth = 4.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.ellipse(cx, cy - 1, rx + 1, curRy + 0.5, side * -0.05, Math.PI * 1.06, Math.PI * 1.94);
    ctx.stroke();

    // Winged outer lash flick
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(cx + side * (rx - 1), cy - 3);
    ctx.lineTo(cx + side * (rx + 7), cy - 8);
    ctx.stroke();

    // Delicate double-lid crease
    ctx.strokeStyle = "rgba(148, 86, 72, 0.42)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 5, rx * 0.85, curRy * 0.9, side * -0.05, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    // Subtle soft lower lash accent
    ctx.strokeStyle = "rgba(58, 34, 46, 0.45)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 1, rx * 0.72, curRy * 0.88, 0, Math.PI * 0.18, Math.PI * 0.82);
    ctx.stroke();
  }

  private drawEyebrow(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    side: number,
    emotion: EmotionTag,
  ): void {
    ctx.strokeStyle = "#5B3A2E";
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    if (emotion === "angry") {
      ctx.moveTo(cx - side * 14, cy + 6);
      ctx.quadraticCurveTo(cx, cy, cx + side * 16, cy - 4);
    } else if (emotion === "sad") {
      ctx.moveTo(cx - side * 14, cy - 4);
      ctx.quadraticCurveTo(cx, cy - 2, cx + side * 16, cy + 5);
    } else if (emotion === "surprised") {
      ctx.moveTo(cx - side * 14, cy - 5);
      ctx.quadraticCurveTo(cx, cy - 12, cx + side * 16, cy - 3);
    } else {
      ctx.moveTo(cx - side * 14, cy + 1);
      ctx.quadraticCurveTo(cx, cy - 6, cx + side * 16, cy + 1);
    }
    ctx.stroke();
  }

  private drawMouth(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    emotion: EmotionTag,
    mouthOpen: number,
  ): void {
    if (mouthOpen > 0.12) {
      // Live speaking / smiling open mouth
      const openH = 4 + mouthOpen * 13;
      const openW = 11 + mouthOpen * 4;
      ctx.fillStyle = "#9F1239";
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, openW, openH, 0, 0, Math.PI * 2);
      ctx.fill();

      // Cute pink tongue hint
      ctx.fillStyle = "#FB7185";
      ctx.beginPath();
      ctx.ellipse(cx, cy + openH * 0.45 + 2, openW * 0.65, openH * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();

      // Crisp glossy lip rim
      ctx.strokeStyle = "#E11D48";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, openW, openH, 0, 0, Math.PI * 2);
      ctx.stroke();
      return;
    }

    if (emotion === "surprised") {
      ctx.fillStyle = "#E11D48";
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, 6.5, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#9F1239";
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, 4.2, 5.8, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (emotion === "angry" || emotion === "sad") {
      // Cute pouty frown lips
      ctx.strokeStyle = "#BE123C";
      ctx.lineWidth = 3.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx - 11, cy + 5);
      ctx.quadraticCurveTo(cx, cy - 2, cx + 11, cy + 5);
      ctx.stroke();
      return;
    }

    // Glossy coral-rose smile lips
    const smileDip = emotion === "happy" ? 7.5 : 4.2;
    const lipW = emotion === "happy" ? 15.5 : 13;

    // Soft full lower lip gloss
    ctx.fillStyle = "#F43F5E";
    ctx.beginPath();
    ctx.moveTo(cx - lipW, cy);
    ctx.quadraticCurveTo(cx, cy + smileDip + 6.5, cx + lipW, cy);
    ctx.quadraticCurveTo(cx, cy + smileDip - 1.5, cx - lipW, cy);
    ctx.fill();

    // Upper cupid-bow lip
    ctx.fillStyle = "#E11D48";
    ctx.beginPath();
    ctx.moveTo(cx - lipW, cy);
    ctx.quadraticCurveTo(cx - lipW * 0.4, cy - 4, cx, cy - 1.5);
    ctx.quadraticCurveTo(cx + lipW * 0.4, cy - 4, cx + lipW, cy);
    ctx.quadraticCurveTo(cx, cy + smileDip - 0.5, cx - lipW, cy);
    ctx.fill();

    // Gloss specular shine on lower lip
    ctx.fillStyle = "rgba(255, 255, 255, 0.58)";
    ctx.beginPath();
    ctx.ellipse(cx - 3, cy + smileDip + 1.5, 4.5, 1.4, -0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  public dispose(): void {
    this.texture.dispose();
  }
}
