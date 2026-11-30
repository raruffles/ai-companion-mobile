import * as THREE from "three";
import type { AvatarGender, GarmentPattern, WardrobeConfig } from "@/types/companion";

/**
 * Procedural fabric pattern generator (Solid, Plaid/Xadrez, Denim/Jeans, Stripes, Polka, Cyber)
 * and VRoid Body_00_SKIN UV Dress-Up Composer.
 *
 * STRICT MODESTY GUARANTEE:
 * Whenever outer top/bottom VRM meshes are removed or swapped, mandatory basewear
 * (female bra + panties, male boxer briefs) is ALWAYS painted unconditionally on the
 * body texture first and can NEVER be removed.
 */

function parseHexToRgb(hex: string, fallback: [number, number, number]): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbStr(r: number, g: number, b: number, a = 1): string {
  const cr = Math.max(0, Math.min(255, Math.round(r)));
  const cg = Math.max(0, Math.min(255, Math.round(g)));
  const cb = Math.max(0, Math.min(255, Math.round(b)));
  return a < 1 ? `rgba(${cr},${cg},${cb},${a})` : `rgb(${cr},${cg},${cb})`;
}

export function drawFabricPattern(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  baseHex: string,
  pattern: GarmentPattern,
  accentHex = "#F8FAFC",
): void {
  const [r, g, b] = parseHexToRgb(baseHex || "#3B82F6", [59, 130, 246]);
  const [ar, ag, ab] = parseHexToRgb(accentHex || "#F8FAFC", [248, 250, 252]);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // Base fill
  ctx.fillStyle = rgbStr(r, g, b);
  ctx.fillRect(x, y, w, h);

  const step = Math.max(8, Math.round(Math.min(w, h) * 0.14));

  if (pattern === "plaid") {
    // Classic anime school tartan / plaid
    ctx.fillStyle = rgbStr(r * 0.45, g * 0.45, b * 0.45, 0.55);
    for (let px = x; px < x + w; px += step * 2) {
      ctx.fillRect(px, y, step * 0.72, h);
    }
    for (let py = y; py < y + h; py += step * 2) {
      ctx.fillRect(x, py, w, step * 0.72);
    }
    ctx.fillStyle = rgbStr(ar, ag, ab, 0.62);
    for (let px = x + step; px < x + w; px += step * 2) {
      ctx.fillRect(px, y, Math.max(1.5, step * 0.14), h);
    }
    for (let py = y + step; py < y + h; py += step * 2) {
      ctx.fillRect(x, py, w, Math.max(1.5, step * 0.14));
    }
  } else if (pattern === "denim") {
    // Diagonal woven denim twill + subtle faded wash
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, rgbStr(r + 18, g + 22, b + 28, 0.35));
    grad.addColorStop(0.5, rgbStr(r, g, b, 0));
    grad.addColorStop(1, rgbStr(r * 0.7, g * 0.7, b * 0.75, 0.4));
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = rgbStr(255, 255, 255, 0.14);
    ctx.lineWidth = 1;
    for (let i = -h; i < w + h; i += 6) {
      ctx.beginPath();
      ctx.moveTo(x + i, y);
      ctx.lineTo(x + i + h * 0.5, y + h);
      ctx.stroke();
    }
  } else if (pattern === "stripes") {
    ctx.fillStyle = rgbStr(ar, ag, ab, 0.42);
    for (let py = y; py < y + h; py += step) {
      ctx.fillRect(x, py, w, Math.max(2, step * 0.34));
    }
  } else if (pattern === "polka") {
    ctx.fillStyle = rgbStr(ar, ag, ab, 0.65);
    const rad = Math.max(2, step * 0.22);
    let row = 0;
    for (let py = y + rad; py < y + h; py += step) {
      const offset = row % 2 === 0 ? 0 : step * 0.5;
      for (let px = x + rad + offset; px < x + w; px += step) {
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      row++;
    }
  } else if (pattern === "cyber") {
    ctx.strokeStyle = rgbStr(ar, ag, ab, 0.7);
    ctx.lineWidth = Math.max(1.5, step * 0.1);
    for (let py = y + step * 0.5; py < y + h; py += step * 1.4) {
      ctx.beginPath();
      ctx.moveTo(x, py);
      ctx.lineTo(x + w, py);
      ctx.stroke();
    }
    ctx.strokeStyle = rgbStr(ar, ag, ab, 0.32);
    for (let px = x + step; px < x + w; px += step * 2.2) {
      ctx.beginPath();
      ctx.moveTo(px, y);
      ctx.lineTo(px, y + h);
      ctx.stroke();
    }
  }

  // Subtle fabric shading for 3D depth
  const shade = ctx.createLinearGradient(x, y, x + w, y);
  shade.addColorStop(0, "rgba(0,0,0,0.16)");
  shade.addColorStop(0.5, "rgba(255,255,255,0.06)");
  shade.addColorStop(1, "rgba(0,0,0,0.16)");
  ctx.fillStyle = shade;
  ctx.fillRect(x, y, w, h);

  ctx.restore();
}

export function createFabricPatternTexture(
  pattern: GarmentPattern,
  baseHex: string,
  accentHex = "#F8FAFC",
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    drawFabricPattern(ctx, 0, 0, size, size, baseHex || "#3B82F6", pattern, accentHex);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function isVroidBodySkinMaterial(materialName: string): boolean {
  return /body_00_skin/i.test(materialName);
}

export function inferGenderFromBodyMaterial(materialName: string): AvatarGender {
  return /^m00_/i.test(materialName) ? "male" : "female";
}

function sampleSafeSkinHex(
  ctx: CanvasRenderingContext2D,
  size: number,
  gender: AvatarGender,
): string {
  try {
    // Neck/chest center upper region (always bare skin on VRoid UV atlases)
    const sx = Math.round(size * 0.5);
    const sy = Math.round(size * (gender === "male" ? 0.08 : 0.39));
    const px = ctx.getImageData(sx, sy, 1, 1).data;
    if (px[3] > 200 && px[0] > 140) {
      return rgbStr(px[0], px[1], px[2]);
    }
  } catch {
    // ignore cross-origin or canvas read failure
  }
  return gender === "male" ? "#E8BC9F" : "#FCE6D8";
}

/**
 * Composes an offscreen VRoid Body_00_SKIN canvas with:
 * 1. Mandatory modest basewear (female bra + panties, male boxer briefs) — NEVER removable
 * 2. Fitted apparel styles (cropped, tank, tshirt, longsleeve, dress, shorts, leggings)
 * 3. Legwear / socks (ankle, knee-high school socks with stripes, thigh-high, sheer tights)
 */
export function composeVroidBodyCanvas(
  baseImage: CanvasImageSource,
  wardrobe: WardrobeConfig,
  gender: AvatarGender,
  lowPower: boolean,
): HTMLCanvasElement {
  const size = lowPower ? 512 : 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  // 1. Copy native Body_00_SKIN base texture
  ctx.drawImage(baseImage, 0, 0, size, size);

  const U = (v: number) => v * size;
  const V = (v: number) => v * size;
  const skinColor = sampleSafeSkinHex(ctx, size, gender);
  const underwearHex = wardrobe.underwearColor || "#18181B";
  const topHex = wardrobe.topColor || (gender === "male" ? "#1E293B" : "#A855F7");
  const bottomHex = wardrobe.bottomColor || "#2563EB";
  const socksHex = wardrobe.socksColor || "#0F172A";
  const accentHex = wardrobe.accentColor || "#F8FAFC";

  // Normalize baked-in dark torso/legs on models like Kael/Hikari when user customizes garments
  if (gender === "male" && wardrobe.topStyle !== "original") {
    // Clean upper torso & arms to natural skin before painting chosen top (or shirtless)
    ctx.fillStyle = skinColor;
    ctx.fillRect(U(0.232), V(0.09), U(0.536), V(0.365));
    ctx.fillRect(U(0.0), V(0.0), U(0.232), V(0.49));
    ctx.fillRect(U(0.768), V(0.0), U(0.232), V(0.49));
  }
  if (wardrobe.bottomStyle !== "original" || wardrobe.socksStyle !== "none") {
    // Clean leg strips to natural skin before painting chosen shorts / leggings / socks
    ctx.fillStyle = skinColor;
    ctx.fillRect(U(0.0), V(0.50), U(0.235), V(0.495));
    ctx.fillRect(U(0.765), V(0.50), U(0.235), V(0.495));
  }

  // =========================================================================
  // 2. MANDATORY MODESTY BASEWEAR (UNCONDITIONAL — NEVER REMOVABLE!)
  // =========================================================================
  if (gender === "female") {
    // Female Bra / Sport Bralette (ALWAYS covers chest v: 0.16..0.335 + straps)
    drawFabricPattern(ctx, U(0.235), V(0.165), U(0.53), V(0.17), underwearHex, "solid", accentHex);
    // Clean upper neckline contour so collarbone stays natural skin
    ctx.fillStyle = skinColor;
    ctx.beginPath();
    ctx.ellipse(U(0.5), V(0.155), U(0.095), V(0.045), 0, 0, Math.PI * 2);
    ctx.fill();
    // Shoulder straps
    ctx.fillStyle = underwearHex;
    ctx.fillRect(U(0.39), V(0.085), U(0.042), V(0.10));
    ctx.fillRect(U(0.568), V(0.085), U(0.042), V(0.10));
    // Underband elastic trim
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(U(0.235), V(0.322), U(0.53), V(0.012));

    // Female Panties (ALWAYS covers pelvis v: 0.47..0.635)
    drawFabricPattern(ctx, U(0.235), V(0.472), U(0.53), V(0.165), underwearHex, "solid", accentHex);
    ctx.fillStyle = "rgba(255,255,255,0.20)";
    ctx.fillRect(U(0.235), V(0.472), U(0.53), V(0.012));
  } else {
    // Male Boxer Briefs (ALWAYS covers pelvis v: 0.45..0.64 + upper thigh cuffs)
    drawFabricPattern(ctx, U(0.232), V(0.452), U(0.536), V(0.19), underwearHex, "solid", accentHex);
    drawFabricPattern(ctx, U(0.0), V(0.495), U(0.235), V(0.095), underwearHex, "solid", accentHex);
    drawFabricPattern(ctx, U(0.765), V(0.495), U(0.235), V(0.095), underwearHex, "solid", accentHex);
    // Contrasting waistband on boxers
    ctx.fillStyle = accentHex;
    ctx.fillRect(U(0.232), V(0.452), U(0.536), V(0.022));
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.fillRect(U(0.232), V(0.472), U(0.536), V(0.006));
  }

  // =========================================================================
  // 3. LEGWEAR / SOCKS (Ankle, School Knee-High with Stripes, Thigh-High, Tights)
  // =========================================================================
  if (wardrobe.socksStyle !== "none") {
    const legTopV =
      wardrobe.socksStyle === "ankle"
        ? 0.89
        : wardrobe.socksStyle === "knee"
          ? 0.72
          : wardrobe.socksStyle === "thigh"
            ? 0.59
            : 0.50;
    const isSheer = wardrobe.socksStyle === "tights";
    ctx.save();
    if (isSheer) ctx.globalAlpha = 0.74;
    drawFabricPattern(ctx, U(0.0), V(legTopV), U(0.235), V(1.0 - legTopV), socksHex, "solid", accentHex);
    drawFabricPattern(ctx, U(0.765), V(legTopV), U(0.235), V(1.0 - legTopV), socksHex, "solid", accentHex);
    // Narrow soles region ONLY (never touches hands/thumbs at u:0.24..0.42 or 0.58..0.76)
    ctx.fillStyle = socksHex;
    ctx.fillRect(U(0.435), V(0.67), U(0.13), V(0.10));
    ctx.restore();

    // Cute double white stripes at top of knee-high / thigh-high socks (school look)
    if (wardrobe.socksStyle === "knee" || wardrobe.socksStyle === "thigh") {
      ctx.fillStyle = "#F8FAFC";
      for (const sx of [0.0, 0.765]) {
        ctx.fillRect(U(sx), V(legTopV + 0.014), U(0.235), V(0.01));
        ctx.fillRect(U(sx), V(legTopV + 0.032), U(0.235), V(0.007));
      }
    }
  }

  // =========================================================================
  // 4. FITTED BOTTOM GARMENTS (Shorts / Leggings / Skinny Jeans)
  // =========================================================================
  if (wardrobe.bottomStyle === "shorts") {
    drawFabricPattern(ctx, U(0.232), V(0.455), U(0.536), V(0.185), bottomHex, wardrobe.pattern, accentHex);
    drawFabricPattern(ctx, U(0.0), V(0.495), U(0.235), V(0.125), bottomHex, wardrobe.pattern, accentHex);
    drawFabricPattern(ctx, U(0.765), V(0.495), U(0.235), V(0.125), bottomHex, wardrobe.pattern, accentHex);
    // Waistband + belt seam
    ctx.fillStyle = "rgba(0,0,0,0.32)";
    ctx.fillRect(U(0.232), V(0.455), U(0.536), V(0.018));
    ctx.fillStyle = "rgba(255,255,255,0.26)";
    ctx.fillRect(U(0.0), V(0.614), U(0.235), V(0.008));
    ctx.fillRect(U(0.765), V(0.614), U(0.235), V(0.008));
  } else if (wardrobe.bottomStyle === "leggings") {
    drawFabricPattern(ctx, U(0.232), V(0.452), U(0.536), V(0.19), bottomHex, wardrobe.pattern, accentHex);
    drawFabricPattern(ctx, U(0.0), V(0.495), U(0.235), V(0.47), bottomHex, wardrobe.pattern, accentHex);
    drawFabricPattern(ctx, U(0.765), V(0.495), U(0.235), V(0.47), bottomHex, wardrobe.pattern, accentHex);
    ctx.fillStyle = "rgba(0,0,0,0.30)";
    ctx.fillRect(U(0.232), V(0.452), U(0.536), V(0.02));
  }

  // =========================================================================
  // 5. FITTED TOP GARMENTS (Cropped, Tank, T-Shirt, Long Sleeve, Dress)
  // =========================================================================
  if (
    wardrobe.topStyle === "cropped" ||
    wardrobe.topStyle === "tank" ||
    wardrobe.topStyle === "tshirt" ||
    wardrobe.topStyle === "longsleeve" ||
    wardrobe.topStyle === "dress"
  ) {
    const bottomV =
      wardrobe.topStyle === "cropped"
        ? 0.345
        : wardrobe.topStyle === "dress"
          ? 0.625
          : 0.468;

    drawFabricPattern(
      ctx,
      U(0.232),
      V(0.115),
      U(0.536),
      V(bottomV - 0.115),
      topHex,
      wardrobe.pattern,
      accentHex,
    );

    // Clean rounded neckline
    ctx.fillStyle = skinColor;
    ctx.beginPath();
    ctx.ellipse(
      U(0.5),
      V(0.118),
      U(wardrobe.topStyle === "cropped" ? 0.11 : 0.088),
      V(wardrobe.topStyle === "cropped" ? 0.055 : 0.044),
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    // Hem line accent
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(U(0.232), V(bottomV - 0.01), U(0.536), V(0.01));

    // Sleeves on arms UV strips (u: 0..0.235 and 0.765..1.0, v: 0.0..0.48)
    if (wardrobe.topStyle === "tshirt" || wardrobe.topStyle === "dress") {
      drawFabricPattern(ctx, U(0.0), V(0.04), U(0.232), V(0.20), topHex, wardrobe.pattern, accentHex);
      drawFabricPattern(ctx, U(0.768), V(0.04), U(0.232), V(0.20), topHex, wardrobe.pattern, accentHex);
    } else if (wardrobe.topStyle === "longsleeve") {
      drawFabricPattern(ctx, U(0.0), V(0.04), U(0.232), V(0.41), topHex, wardrobe.pattern, accentHex);
      drawFabricPattern(ctx, U(0.768), V(0.04), U(0.232), V(0.41), topHex, wardrobe.pattern, accentHex);
    }
  }

  return canvas;
}

/**
 * Alpha-cutout VRoid Tops_01_CLOTH canvas composer for models whose Body_00_SKIN has
 * VRoid-masked chest triangles under the shirt (e.g. nova.vrm / Lyra).
 * Preserves 100% solid anatomical bust silhouette across ALL top styles:
 * - tshirt / longsleeve / dress: full patterned shirt
 * - tank: sleeveless fitted tank top (erases sleeves)
 * - cropped: stylish cropped top exposing bare midriff (erases lower hem)
 * - underwear: contoured modest bra/bralette with straps (erases sleeves & lower waist, NEVER hollow/nude!)
 */
export function composeVroidTopCutoutCanvas(
  baseImage: CanvasImageSource,
  wardrobe: WardrobeConfig,
  lowPower: boolean,
): HTMLCanvasElement {
  const w = lowPower ? 256 : 512;
  const h = lowPower ? 512 : 1024;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  const U = (v: number) => v * w;
  const V = (v: number) => v * h;
  const topHex = wardrobe.topColor || "#F8FAFC";
  const underwearHex = wardrobe.underwearColor || "#18181B";
  const accentHex = wardrobe.accentColor || "#EC4899";

  // Start with the native VRoid top texture so original seams & shading exist
  ctx.drawImage(baseImage, 0, 0, w, h);

  if (wardrobe.topStyle === "underwear") {
    // Clear whole canvas and paint a sleek, solid modest bra/bralette + straps on the skinned torso mesh
    ctx.clearRect(0, 0, w, h);

    // Subtle natural skin bridge on upper chest (covers VRoid masked chest triangles seamlessly)
    const skinTone = "#FCE7DB";
    // Front upper neckline bridge (below collarbone, above bra cups)
    ctx.fillStyle = skinTone;
    ctx.fillRect(U(0.28), V(0.085), U(0.44), V(0.115));
    // Back upper shoulder bridge
    ctx.fillRect(U(0.28), V(0.585), U(0.44), V(0.115));

    // Front contoured bra / sport bralette band (v: 0.175..0.295)
    drawFabricPattern(ctx, U(0.24), V(0.178), U(0.52), V(0.116), underwearHex, "solid", accentHex);
    // Sweetheart neckline dip in center
    ctx.fillStyle = skinTone;
    ctx.beginPath();
    ctx.ellipse(U(0.5), V(0.172), U(0.105), V(0.028), 0, 0, Math.PI * 2);
    ctx.fill();
    // Bra straps up to shoulders (front)
    ctx.fillStyle = underwearHex;
    ctx.fillRect(U(0.325), V(0.082), U(0.045), V(0.11));
    ctx.fillRect(U(0.63), V(0.082), U(0.045), V(0.11));
    // Underband trim (front)
    ctx.fillStyle = "rgba(255,255,255,0.26)";
    ctx.fillRect(U(0.24), V(0.284), U(0.52), V(0.01));

    // Back bra strap band (v: 0.685..0.775)
    drawFabricPattern(ctx, U(0.24), V(0.685), U(0.52), V(0.09), underwearHex, "solid", accentHex);
    // Back shoulder straps
    ctx.fillStyle = underwearHex;
    ctx.fillRect(U(0.325), V(0.582), U(0.045), V(0.115));
    ctx.fillRect(U(0.63), V(0.582), U(0.045), V(0.115));
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(U(0.24), V(0.766), U(0.52), V(0.009));

    return canvas;
  }

  // Paint chosen color + fabric pattern across full tee
  drawFabricPattern(ctx, 0, 0, w, h, topHex, wardrobe.pattern, accentHex);

  // Subtle collar & seam trim
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.fillRect(U(0.22), V(0.08), U(0.56), V(0.012));
  ctx.fillRect(U(0.22), V(0.58), U(0.56), V(0.012));

  if (wardrobe.topStyle === "tank") {
    // Erase left & right sleeves on both front and back panels
    ctx.clearRect(0, 0, U(0.265), h);
    ctx.clearRect(U(0.735), 0, U(0.265), h);
  } else if (wardrobe.topStyle === "cropped") {
    // Trim sleeves shorter + expose bare waist by clearing lower hem (front & back)
    ctx.clearRect(0, 0, U(0.14), h);
    ctx.clearRect(U(0.86), 0, U(0.14), h);
    ctx.clearRect(0, V(0.295), w, V(0.18)); // front lower midriff cutout
    ctx.clearRect(0, V(0.785), w, V(0.18)); // back lower midriff cutout
    // Crisp cropped hem trim
    ctx.fillStyle = "rgba(255,255,255,0.28)";
    ctx.fillRect(U(0.14), V(0.285), U(0.72), V(0.01));
    ctx.fillRect(U(0.14), V(0.775), U(0.72), V(0.01));
  }

  return canvas;
}
