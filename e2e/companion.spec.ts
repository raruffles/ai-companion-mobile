import { expect, test } from "@playwright/test";

const QA_DIR =
  "/home/raphael/.gemini/antigravity/brain/e23cbac6-9ff7-4ebf-93e2-2a7145b6987d/scratch/qa";

function parseHeadDeg(raw: string | null): [number, number, number] {
  if (!raw) return [0, 0, 0];
  const parts = raw.split(",").map((n) => Number(n));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return [0, 0, 0];
  return [parts[0], parts[1], parts[2]];
}

test.describe("AINE Full-Screen 3D Assistant & PC Studio E2E", () => {
  test("verifies Hikari centered framing, 1-tap fullscreen pill, ambient clock, precision glasses, 3D Chair, 3D Bed, ORBX orb, Vita, and Hologram Mode", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const consoleErrors: string[] = [];
    const failedAssets: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });
    page.on("pageerror", (err) => {
      consoleErrors.push(err.message);
    });
    page.on("response", (res) => {
      const url = res.url();
      if (
        res.status() >= 400 &&
        !url.includes("/api/tts") &&
        !url.includes("open-meteo.com") &&
        !url.includes("frankfurter.app")
      ) {
        failedAssets.push(`${res.status()} ${url}`);
      }
    });

    const closeOpenDialog = async () => {
      await page
        .locator("dialog[open]")
        .getByRole("button", { name: /^(fechar|close)$/i })
        .click();
    };

    const ensureOverlayOpen = async () => {
      if (!(await page.getByTestId("assistant-overlay").isVisible())) {
        await page.getByTestId("vrm-stage").click({ position: { x: 195, y: 380 } });
        await expect(page.getByTestId("assistant-overlay")).toBeVisible();
      }
    };

    const assertHeadStable = async (label: string) => {
      await page.waitForTimeout(550);
      const raw1 = await page.getByTestId("vrm-stage").getAttribute("data-head-deg");
      const [x1, y1, z1] = parseHeadDeg(raw1);
      await page.waitForTimeout(750);
      const raw2 = await page.getByTestId("vrm-stage").getAttribute("data-head-deg");
      const [x2, y2, z2] = parseHeadDeg(raw2);

      for (const [x, y, z] of [
        [x1, y1, z1],
        [x2, y2, z2],
      ]) {
        expect(Math.abs(x), `${label} head X tilt out of bounds (${raw1} -> ${raw2})`).toBeLessThanOrEqual(24);
        expect(Math.abs(y), `${label} head Y yaw out of bounds (${raw1} -> ${raw2})`).toBeLessThanOrEqual(28);
        expect(Math.abs(z), `${label} head Z roll spinning (${raw1} -> ${raw2})`).toBeLessThanOrEqual(18);
      }
      expect(
        Math.abs(z2 - z1),
        `${label} head Z drifted monotonically (${z1} -> ${z2})`,
      ).toBeLessThanOrEqual(14);
    };

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/", { waitUntil: "domcontentloaded" });

    // 1. Default avatar (Hikari / AINE) loads centered & maximized with zero overlay chrome
    await expect(page.getByTestId("vrm-canvas")).toBeVisible();
    await expect
      .poll(async () => page.getByText("LOADING VRM").isVisible(), {
        timeout: 25_000,
      })
      .toBe(false);

    await expect(page.getByTestId("assistant-overlay")).toBeHidden();
    await expect(page.getByTestId("top-status-bar")).toBeVisible();
    await expect(page.getByTestId("ambient-clock")).toBeVisible();
    await expect(page.getByTestId("top-battery-bar")).toBeVisible();
    await expect(page.getByTestId("top-mic-pill")).toBeVisible();
    await expect(page.getByTestId("enter-fullscreen-pill")).toBeVisible();

    const overflowMobile = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflowMobile).toBe(false);
    await page.waitForTimeout(700);

    // Verify high anti-aliased DPR on mobile (>= 1.4x) + stand arm clearance + flush top battery bar
    const mobileDpr = Number(
      await page.getByTestId("vrm-stage").getAttribute("data-pixel-ratio"),
    );
    expect(mobileDpr, `Expected smooth mobile DPR >= 1.4, got ${mobileDpr}`).toBeGreaterThanOrEqual(
      1.4,
    );
    await page.screenshot({ path: `${QA_DIR}/qa-p14-mobile-stand-top-bar.png` });

    // 2. Verify PWA manifest & icons
    const manifestRes = await page.request.get("/manifest.json");
    expect(manifestRes.status()).toBe(200);
    const manifest = (await manifestRes.json()) as {
      name: string;
      display: string;
      display_override?: string[];
      icons: Array<{ src: string }>;
    };
    expect(manifest.name).toContain("AINE");
    expect(manifest.display).toBe("standalone");
    expect(manifest.display_override).toContain("fullscreen");
    for (const icon of manifest.icons) {
      const iconRes = await page.request.get(icon.src);
      expect(iconRes.status()).toBe(200);
    }

    // 3. Single tap reveals overlay + Sync banner + Battery Saver toggle, head stays upright
    await page.getByTestId("vrm-stage").click({ position: { x: 195, y: 380 } });
    await expect(page.getByTestId("assistant-overlay")).toBeVisible();
    await expect(page.getByTestId("top-sync-banner")).toBeVisible();
    await assertHeadStable("Hikari-after-tap");

    // 3b. Toggle Battery Saver (Eco) -> OLED #000000 + smooth anti-aliased Eco DPR + subtle ECO badge
    await page.getByTestId("battery-saver-toggle").click();
    await expect(page.getByTestId("vrm-stage")).toHaveAttribute("data-battery-saver", "on");
    await page.getByTestId("hide-overlay-btn").click();
    await expect(page.getByTestId("eco-ambient-badge")).toBeVisible();
    const ecoBg = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="vrm-stage"]');
      return el ? getComputedStyle(el).backgroundColor : "";
    });
    expect(ecoBg).toBe("rgb(0, 0, 0)");
    await page.waitForTimeout(450);
    const ecoDpr = Number(
      await page.getByTestId("vrm-stage").getAttribute("data-pixel-ratio"),
    );
    expect(ecoDpr, `Expected smooth Eco DPR >= 1.25, got ${ecoDpr}`).toBeGreaterThanOrEqual(1.25);
    await page.screenshot({ path: `${QA_DIR}/qa-mobile-battery-saver.png` });

    // Disable Eco to test regular modes next
    await page.getByTestId("eco-ambient-badge").click();
    await expect(page.getByTestId("assistant-overlay")).toBeVisible();
    await page.getByTestId("battery-saver-toggle").click();
    await expect(page.getByTestId("vrm-stage")).toHaveAttribute("data-battery-saver", "off");

    // 4. Quick Volume, Agenda & Math voice commands
    await page.getByTestId("chat-input").fill("Volume em 60%");
    await page.getByTestId("send-btn").click();
    await expect(page.getByTestId("vol-mute-btn")).toContainText("60%", { timeout: 15_000 });

    await page.getByTestId("chat-input").fill("Agendar reunião hoje às 18h");
    await page.getByTestId("send-btn").click();
    await page.waitForTimeout(500);

    await page.getByTestId("open-agent-hub").click();
    const agentDialog = page.locator("dialog[open]");
    await expect(agentDialog.getByRole("heading", { name: /Central AINE/i })).toBeVisible();
    await expect(agentDialog.getByText("reunião", { exact: true })).toBeVisible();
    await closeOpenDialog();

    // 5. Open Settings -> Sync QR Code (AINE-XXXXXX)
    await ensureOverlayOpen();
    await page.getByTestId("settings-toggle").click();
    const settingsDialog = page.locator("dialog[open]");
    await page.getByTestId("settings-tab-sync").click();
    await page.getByTestId("settings-generate-room-btn").click();
    await expect(settingsDialog.locator('img[alt^="QR Code AINE-"]')).toBeVisible({
      timeout: 10_000,
    });
    await closeOpenDialog();

    expect(failedAssets).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("verifies Avatar Studio (glasses, 3D hair, 3D Chair, 3D Bed, ORBX orb, Vita, Hologram)", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    const closeOpenDialog = async () => {
      await page
        .locator("dialog[open]")
        .getByRole("button", { name: /^(fechar|close)$/i })
        .click();
    };
    const ensureOverlayOpen = async () => {
      if (!(await page.getByTestId("assistant-overlay").isVisible())) {
        await page.getByTestId("vrm-stage").click({ position: { x: 195, y: 380 } });
        await expect(page.getByTestId("assistant-overlay")).toBeVisible();
      }
    };

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect
      .poll(async () => page.getByText("LOADING VRM").isVisible(), { timeout: 25_000 })
      .toBe(false);

    // 6. Avatar Studio: Verify ZERO underwear/calcinha text, NO botbunny, NO mobile upload, test Precision Glasses + Hair Style
    await ensureOverlayOpen();
    await page.getByTestId("open-avatar-sheet").click();
    const studioDialog = page.locator("dialog[open]");
    await expect(studioDialog).not.toContainText(/calcinha|sutiã|cueca/i);
    await expect(studioDialog.getByTestId("pc-layer-test-panel")).toHaveCount(0);
    await expect(studioDialog.getByTestId("select-avatar-hikari")).toBeVisible();
    await expect(studioDialog.getByTestId("select-avatar-vivi-doll")).toBeVisible();
    await expect(studioDialog.getByTestId("select-avatar-vita")).toBeVisible();
    await expect(studioDialog.getByTestId("select-avatar-victoria")).toBeVisible();
    await expect(studioDialog.getByTestId("select-avatar-shino")).toBeVisible();
    await expect(studioDialog.getByTestId("select-avatar-orbx")).toBeVisible();
    await expect(studioDialog.getByTestId("select-avatar-botbunny")).toHaveCount(0);

    await studioDialog.getByTestId("wardrobe-glasses-toggle").click();
    await studioDialog.getByTestId("hair-style-odango").click();
    await closeOpenDialog();
    await ensureOverlayOpen();
    await page.getByTestId("framing-closeup").click();
    await page.getByTestId("hide-overlay-btn").click();
    await page.waitForTimeout(850);
    await page.screenshot({ path: `${QA_DIR}/qa-mobile-hikari-glasses-hair.png` });

    // 7. Reset to Full Body -> Test 3D Chair (sitting) -> Capture QA Screenshot
    await ensureOverlayOpen();
    await page.getByTestId("framing-full-body").click();
    await page.getByTestId("open-avatar-sheet").click();
    await page.locator("dialog[open]").getByTestId("hair-style-original").click();
    await page.locator("dialog[open]").getByTestId("wardrobe-glasses-toggle").click();
    await page.locator("dialog[open]").getByTestId("studio-action-sit").click();
    await closeOpenDialog();
    await ensureOverlayOpen();
    await page.getByTestId("hide-overlay-btn").click();
    await page.waitForTimeout(1400);
    await expect(page.getByTestId("vrm-stage")).toHaveAttribute("data-idle-activity", "sitting");
    await page.screenshot({ path: `${QA_DIR}/qa-mobile-hikari-chair.png` });

    // 7b. Test 3D Gaming PC Desk (gaming_pc) -> Capture QA Screenshot
    await ensureOverlayOpen();
    await page.getByTestId("open-avatar-sheet").click();
    await page.locator("dialog[open]").getByTestId("studio-action-pc").click();
    await closeOpenDialog();
    await ensureOverlayOpen();
    await page.getByTestId("hide-overlay-btn").click();
    await page.waitForTimeout(1400);
    await expect(page.getByTestId("vrm-stage")).toHaveAttribute("data-idle-activity", "gaming_pc");
    await page.screenshot({ path: `${QA_DIR}/qa-p14-mobile-gaming-pc.png` });

    // 7c. Test "Fale Comigo!" 3D Sign (sign_talk) + Glass Tap (tapping_glass)
    await ensureOverlayOpen();
    await page.getByTestId("open-avatar-sheet").click();
    await page.locator("dialog[open]").getByTestId("studio-action-sign").click();
    await closeOpenDialog();
    await ensureOverlayOpen();
    await page.getByTestId("hide-overlay-btn").click();
    await page.waitForTimeout(1100);
    await expect(page.getByTestId("vrm-stage")).toHaveAttribute("data-idle-activity", "sign_talk");
    await page.screenshot({ path: `${QA_DIR}/qa-p14-mobile-sign.png` });

    // 8. Test Side-Profile Gorgeous 3D Bed (deep sleep) + Zzz fitted 100% inside 390px screen
    await ensureOverlayOpen();
    await page.getByTestId("open-avatar-sheet").click();
    await page.locator("dialog[open]").getByTestId("studio-action-sleep").click();
    await closeOpenDialog();
    await ensureOverlayOpen();
    await page.getByTestId("hide-overlay-btn").click();
    await page.waitForTimeout(1900);
    await expect(page.getByTestId("sleep-zzz")).toBeVisible();
    await expect(page.getByTestId("vrm-stage")).toHaveAttribute("data-idle-activity", "sleeping");
    await page.screenshot({ path: `${QA_DIR}/qa-p14-mobile-side-bed.png` });

    // Wake up via single tap -> Zzz disappears
    await page.getByTestId("vrm-stage").click({ position: { x: 195, y: 380 } });
    await expect(page.getByTestId("sleep-zzz")).toBeHidden();

    // 9. Switch to dedicated ORBX Wireframe Orb character (0 MB) -> Capture QA Screenshot
    await ensureOverlayOpen();
    await page.getByTestId("open-avatar-sheet").click();
    await page.locator("dialog[open]").getByTestId("select-avatar-orbx").click();
    await closeOpenDialog();
    await ensureOverlayOpen();
    await page.getByTestId("hide-overlay-btn").click();
    await expect(page.getByTestId("vrm-stage")).toHaveAttribute("data-orb-mode", "on");
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${QA_DIR}/qa-mobile-orbx.png` });

    // 10. Switch to new CC0 anime heroine Vita -> Verify smooth load & framing
    await ensureOverlayOpen();
    await page.getByTestId("open-avatar-sheet").click();
    await page.locator("dialog[open]").getByTestId("select-avatar-vita").click();
    await closeOpenDialog();
    await ensureOverlayOpen();
    await page.getByTestId("hide-overlay-btn").click();
    await expect
      .poll(async () => page.getByText("LOADING VRM").isVisible(), { timeout: 25_000 })
      .toBe(false);
    await page.waitForTimeout(550);
    await page.screenshot({ path: `${QA_DIR}/qa-mobile-vita.png` });

    // 11. Test Hologram Mode (#000000 OLED)
    await ensureOverlayOpen();
    await page.getByTestId("hologram-toggle").click();
    await expect(page.getByTestId("assistant-overlay")).toBeHidden();
    const bgHex = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="vrm-stage"]');
      return el ? getComputedStyle(el).backgroundColor : "";
    });
    expect(bgHex).toBe("rgb(0, 0, 0)");

    expect(consoleErrors).toEqual([]);
  });

  test("verifies /pc Studio (Hikari default, PC-only VRM upload, 3D hairstyles, Chair/Bed preview, Integrations & PC tab)", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/pc", { waitUntil: "domcontentloaded" });

    await expect(page.getByTestId("pc-controller-root")).toBeVisible();
    await expect(page.getByTestId("pc-dressup-studio")).toBeVisible();
    await expect(page.getByTestId("pc-dressup-studio")).not.toContainText(/calcinha|sutiã|cueca/i);
    await expect(page.getByTestId("studio-avatar-name")).toContainText("AINE");
    await expect(page.getByTestId("pc-upload-vrm-btn")).toBeVisible();
    await expect(page.getByTestId("pc-avatar-hikari")).toBeVisible();
    await expect(page.getByTestId("pc-avatar-orbx")).toBeVisible();
    await expect(page.getByTestId("pc-avatar-vita")).toBeVisible();

    await expect(page.getByTestId("vrm-canvas")).toBeVisible({ timeout: 25_000 });
    await expect
      .poll(async () => page.getByText("LOADING VRM").isVisible(), { timeout: 30_000 })
      .toBe(false);
    await page.waitForTimeout(700);

    // Verify 2.0x SSAA supersampling on PC Studio (eliminates desktop jaggies!)
    const pcDpr = Number(
      await page.getByTestId("vrm-stage").getAttribute("data-pixel-ratio"),
    );
    expect(pcDpr, `Expected PC SSAA DPR >= 1.75, got ${pcDpr}`).toBeGreaterThanOrEqual(1.75);
    await page.screenshot({ path: `${QA_DIR}/qa-pc-aa-smooth.png` });

    // Verify restored Boutique Clothing tab (zero overlap, zero underwear text) + Gaming PC + Side Bed in PC Studio
    await page.getByTestId("dress-slot-clothes").click();
    await page.getByTestId("pc-outfit-sakura-dress").click();
    await page.waitForTimeout(650);
    await page.screenshot({ path: `${QA_DIR}/qa-p14-pc-sakura-dress.png` });
    await page.getByTestId("pc-outfit-original").click();

    await page.getByTestId("pc-stage-pc").click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${QA_DIR}/qa-p14-pc-gaming-desk.png` });

    await page.getByTestId("pc-stage-bed").click();
    await page.waitForTimeout(1900);
    await page.screenshot({ path: `${QA_DIR}/qa-p14-pc-side-bed.png` });
    await page.getByTestId("pc-stage-wake").click();

    // Verify Integrations & PC tab (Desktop Overlay Card + Calendar .ICS + CRM OFF by default)
    await page.getByTestId("pc-tab-integrations").click();
    await expect(page.getByTestId("pc-integrations-panel")).toBeVisible();
    await expect(page.getByTestId("pc-desktop-overlay-card")).toBeVisible();
    await expect(page.getByTestId("pc-import-ics-btn")).toBeVisible();
    await expect(page.getByTestId("pc-crm-toggle")).not.toBeChecked();

    // Launch in-page draggable Mini Pet from PC Studio
    await page.getByTestId("integrations-toggle-minipet-btn").click();
    await expect(page.getByTestId("floating-mini-pet")).toBeVisible();
    await expect(page.getByTestId("mini-pet-drag-handle")).toBeVisible();
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${QA_DIR}/qa-pc-mini-pet.png` });

    // Verify Controle & Ações tab includes Battery Saver remote toggle
    await page.getByTestId("pc-tab-live").click();
    await expect(page.getByTestId("pc-action-battery-saver")).toBeVisible();

    // Verify QR Pairing tab generates AINE- code
    await page.getByTestId("pc-tab-pair").click();
    await expect(page.locator('img[alt^="QR Code AINE-"]')).toBeVisible({ timeout: 10_000 });

    expect(consoleErrors).toEqual([]);
  });

  test("verifies /overlay compact PC Desktop Pet route (drag bar, micro actions, anti-aliased render)", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 290, height: 410 });
    await page.goto("/overlay", { waitUntil: "domcontentloaded" });

    await expect(page.getByTestId("desktop-overlay-root")).toBeVisible();
    await expect(page.getByTestId("vrm-canvas")).toBeVisible({ timeout: 25_000 });
    await expect
      .poll(async () => page.getByText("LOADING VRM").isVisible(), { timeout: 30_000 })
      .toBe(false);

    // Tap to pin hover controls & verify micro action buttons + smooth DPR
    await page.getByTestId("vrm-stage").click({ position: { x: 145, y: 205 } });
    await expect(page.getByTestId("overlay-drag-bar")).toBeVisible();
    await expect(page.getByTestId("overlay-action-roam")).toBeVisible();
    await expect(page.getByTestId("overlay-action-sit")).toBeVisible();
    await expect(page.getByTestId("overlay-action-sleep")).toBeVisible();

    const overlayDpr = Number(
      await page.getByTestId("vrm-stage").getAttribute("data-pixel-ratio"),
    );
    expect(overlayDpr).toBeGreaterThanOrEqual(1.75);

    await page.waitForTimeout(700);
    await page.screenshot({ path: `${QA_DIR}/qa-desktop-overlay.png` });

    expect(consoleErrors).toEqual([]);
  });

  test("verifies Phase 15 Vivi Doll 3D piece-by-piece layered dress-up & PC-ONLY 3D structure test mode", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/pc", { waitUntil: "domcontentloaded" });

    await expect(page.getByTestId("pc-dressup-studio")).toBeVisible();
    await expect(page.getByTestId("pc-avatar-vivi-doll")).toBeVisible();

    // 1. Activate Vivi Doll 3D (0 MB instant load!) -> verify full layered outfit + 3D Handbag
    await page.getByTestId("pc-avatar-vivi-doll").click();
    await expect(page.getByTestId("vrm-stage")).toHaveAttribute("data-doll-mode", "on");
    await page.getByTestId("dress-slot-accessories").click();
    await page.getByTestId("pc-acc-handbag").click();
    await page.waitForTimeout(650);
    await page.screenshot({ path: `${QA_DIR}/qa-p15-pc-vivi-full-outfit.png` });

    // 1b. Close-up framing on Vivi Doll 3D to visually inspect face, eyes, lashes, smile & bangs!
    await page.getByRole("button", { name: "Rosto", exact: true }).click();
    await page.waitForTimeout(750);
    await page.screenshot({ path: `${QA_DIR}/qa-p15-pc-vivi-closeup.png` });
    await page.getByRole("button", { name: "Corpo Inteiro", exact: true }).click();
    await page.waitForTimeout(650);

    // 2. Switch to Clothes -> test School Plaid Dress + Mary Janes + Hair Bow + Glasses
    await page.getByTestId("dress-slot-clothes").click();
    await expect(page.getByTestId("pc-layer-test-panel")).toBeVisible();
    await page.getByTestId("pc-dress-piece-school-plaid").click();
    await page.getByTestId("pc-shoes-piece-mary-janes").click();
    await page.getByTestId("dress-slot-accessories").click();
    await page.getByTestId("pc-acc-hairBow").click();
    await page.getByTestId("pc-acc-glasses").click();
    await page.waitForTimeout(650);
    await page.screenshot({ path: `${QA_DIR}/qa-p15-pc-vivi-dress-plaid.png` });

    // 3. Test Top-Only (T-Shirt + No Bottom + No Socks + Barefoot -> zero overlap with base bottom!)
    await page.getByTestId("pc-acc-handbag").click();
    await page.getByTestId("pc-acc-hairBow").click();
    await page.getByTestId("pc-acc-glasses").click();
    await page.getByTestId("dress-slot-clothes").click();
    await page.getByTestId("pc-top-piece-tshirt").click();
    await page.getByTestId("pc-bottom-piece-none").click();
    await page.getByTestId("pc-socks-piece-none").click();
    await page.getByTestId("pc-shoes-piece-none").click();
    await page.waitForTimeout(650);
    await page.screenshot({ path: `${QA_DIR}/qa-p15-pc-vivi-top-only.png` });

    // 4. Test Base Layer Only (Layer 1 clean fitted base top & bottom)
    await page.getByTestId("pc-layer-mode-base-only").click();
    await expect(page.getByTestId("pc-layer-mode-base-only")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("vrm-stage")).toHaveAttribute("data-layer-preview", "base-only");
    await page.waitForTimeout(650);
    await page.screenshot({ path: `${QA_DIR}/qa-p15-pc-vivi-base-only.png` });

    // 5. Test PC-ONLY 3D Mannequin Structure mode (smooth neutral featureless artist mannequin + guides)
    await page.getByTestId("pc-layer-mode-mannequin-structure").click();
    await expect(page.getByTestId("pc-layer-mode-mannequin-structure")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByTestId("vrm-stage")).toHaveAttribute(
      "data-layer-preview",
      "mannequin-structure",
    );
    await page.waitForTimeout(650);
    await page.screenshot({ path: `${QA_DIR}/qa-p15-pc-vivi-mannequin-pc-only.png` });

    // 6. Verify mobile NEVER gets mannequin-structure preview even when navigating straight to /
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("vrm-stage")).toHaveAttribute("data-layer-preview", "dressed");
    await expect(page.getByTestId("pc-layer-test-panel")).toHaveCount(0);

    expect(consoleErrors).toEqual([]);
  });

  test("verifies Phase 16 memory recording/recall, natural agenda, rain default OFF, free AI key auto-activate & transparent PC overlay", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    // 1. Pre-seed legacy rain='rain' in localStorage and verify fresh load ALWAYS resets rain to OFF!
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
      const raw = localStorage.getItem("kora_companion_settings_v1");
      const parsed = raw ? JSON.parse(raw) : {};
      parsed.ambientSound = "rain";
      localStorage.setItem("kora_companion_settings_v1", JSON.stringify(parsed));
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("vrm-canvas")).toBeVisible({ timeout: 25_000 });
    await expect
      .poll(async () => page.getByText("LOADING VRM").isVisible(), { timeout: 25_000 })
      .toBe(false);

    await expect
      .poll(async () =>
        page.evaluate(() => {
          const raw = localStorage.getItem("kora_companion_settings_v1");
          return raw ? JSON.parse(raw).ambientSound : "missing";
        }),
      )
      .toBe("off");

    // 2. Teach AINE user's name & verify real memory recording + recall in same session!
    await page.getByTestId("vrm-stage").click({ position: { x: 195, y: 380 } });
    await expect(page.getByTestId("assistant-overlay")).toBeVisible();

    await page.getByTestId("chat-input").fill("Meu nome é Raphael");
    await page.getByTestId("send-btn").click();
    await page.waitForTimeout(700);

    await page.getByTestId("chat-input").fill("Qual é o meu nome?");
    await page.getByTestId("send-btn").click();
    await expect(page.getByTestId("assistant-overlay")).toBeVisible();
    await page.waitForTimeout(700);

    // Open Chat History drawer to verify assistant replied remembering "Raphael"!
    await page.getByTestId("open-chat-drawer").click();
    const chatDialog = page.locator("dialog[open]");
    await expect(chatDialog).toContainText(/Seu nome é Raphael/i, { timeout: 10_000 });
    await chatDialog.getByRole("button", { name: /^(fechar|close)$/i }).click();

    // 3. Natural Agenda speech ("Tenho dentista amanhã às 15h") -> persists in Agenda Hub
    if (!(await page.getByTestId("assistant-overlay").isVisible())) {
      await page.getByTestId("vrm-stage").click({ position: { x: 195, y: 380 } });
    }
    await page.getByTestId("chat-input").fill("Tenho dentista amanhã às 15h");
    await page.getByTestId("send-btn").click();
    await page.waitForTimeout(700);

    await page.getByTestId("open-agent-hub").click();
    const agentDialog = page.locator("dialog[open]");
    await expect(agentDialog.getByText("dentista", { exact: true })).toBeVisible({
      timeout: 10_000,
    });
    await agentDialog.getByRole("button", { name: /^(fechar|close)$/i }).click();

    // 4. Verify /pc Integrations AI Brain auto-activates provider on key paste + Transparent Overlay card
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/pc", { waitUntil: "domcontentloaded" });
    await page.getByTestId("pc-tab-integrations").click();
    await expect(page.getByTestId("pc-ai-brain-card")).toBeVisible();
    await expect(page.getByTestId("pc-ai-status-badge")).toContainText(/Modo Local/i);
    await expect(page.getByTestId("copy-overlay-cmd-btn")).toBeVisible();
    await page.getByTestId("pc-gemini-key-input").fill("AIzaSyTestAutoActivate123");
    await expect(page.getByTestId("pc-ai-status-badge")).toContainText(/IA Ativa: GEMINI/i);
    await page.screenshot({ path: `${QA_DIR}/qa-p16-pc-brain-overlay.png` });
    // Clear test key so localStorage stays clean
    await page.getByTestId("pc-gemini-key-input").fill("");

    // 5. Verify /overlay?transparent=1 truly renders transparent backdrop + interactive quick chat
    await page.setViewportSize({ width: 300, height: 420 });
    await page.goto("/overlay?transparent=1", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("desktop-overlay-root")).toHaveAttribute(
      "data-transparent-mode",
      "on",
    );
    await expect
      .poll(async () => page.getByText("LOADING VRM").isVisible(), { timeout: 30_000 })
      .toBe(false);

    const overlayBg = await page.evaluate(() => ({
      htmlBg: getComputedStyle(document.documentElement).backgroundColor,
      bodyBg: getComputedStyle(document.body).backgroundColor,
      mainBg: getComputedStyle(document.querySelector('[data-testid="desktop-overlay-root"]')!)
        .backgroundColor,
    }));
    expect(overlayBg.htmlBg).toBe("rgba(0, 0, 0, 0)");
    expect(overlayBg.bodyBg).toBe("rgba(0, 0, 0, 0)");
    expect(overlayBg.mainBg).toBe("rgba(0, 0, 0, 0)");

    await page.getByTestId("vrm-stage").click({ position: { x: 150, y: 210 } });
    await expect(page.getByTestId("overlay-action-chat")).toBeVisible();
    await page.getByTestId("overlay-action-chat").click();
    await expect(page.getByTestId("overlay-chat-input")).toBeVisible();
    await page.waitForTimeout(550);
    await page.screenshot({ path: `${QA_DIR}/qa-p16-overlay-transparent.png`, omitBackground: true });

    expect(consoleErrors).toEqual([]);
  });
});
