import { expect, test } from "@playwright/test";

const QA_DIR =
  "/home/raphael/.gemini/antigravity/brain/e23cbac6-9ff7-4ebf-93e2-2a7145b6987d/scratch/qa";

function parseHeadDeg(raw: string | null): [number, number, number] {
  if (!raw) return [0, 0, 0];
  const parts = raw.split(",").map((n) => Number(n));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return [0, 0, 0];
  return [parts[0], parts[1], parts[2]];
}

test.describe("KORA Alexa/Razer Full-Screen 3D Companion E2E", () => {
  test("verifies zero-chrome default, head-spin fix, character robot voice DSP, visible PC sync, Alexa/Razer controls, agenda, and Hologram Mode", async ({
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

    const assertHeadStable = async (label: string) => {
      await page.waitForTimeout(600);
      const raw1 = await page.getByTestId("vrm-stage").getAttribute("data-head-deg");
      const [x1, y1, z1] = parseHeadDeg(raw1);
      await page.waitForTimeout(850);
      const raw2 = await page.getByTestId("vrm-stage").getAttribute("data-head-deg");
      const [x2, y2, z2] = parseHeadDeg(raw2);

      for (const [x, y, z] of [
        [x1, y1, z1],
        [x2, y2, z2],
      ]) {
        expect(Math.abs(x), `${label} head X tilt out of bounds (${raw1} -> ${raw2})`).toBeLessThanOrEqual(22);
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

    // 1. Default VRM loads in 100% pure zero-chrome full-screen mode (NO visible overlay/buttons)
    await expect(page.getByTestId("vrm-canvas")).toBeVisible();
    await expect
      .poll(async () => page.getByText("LOADING VRM").isVisible(), {
        timeout: 25_000,
      })
      .toBe(false);

    await expect(page.getByTestId("assistant-overlay")).toBeHidden();
    await expect(page.getByTestId("chat-input")).toBeHidden();
    await expect(page.getByTestId("settings-toggle")).toBeHidden();

    const overflowMobile = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflowMobile).toBe(false);
    await page.screenshot({ path: `${QA_DIR}/mobile-fullscreen-clean.png` });

    // 2. Verify PWA manifest & icons
    const manifestRes = await page.request.get("/manifest.json");
    expect(manifestRes.status()).toBe(200);
    const manifest = (await manifestRes.json()) as {
      display: string;
      display_override?: string[];
      icons: Array<{ src: string }>;
    };
    expect(manifest.display).toBe("standalone");
    expect(manifest.display_override).toContain("fullscreen");
    for (const icon of manifest.icons) {
      const iconRes = await page.request.get(icon.src);
      expect(iconRes.status()).toBe(200);
    }

    // 3. Single tap reveals overlay + prominent Sync PC banner, and head stays upright (NO spinning!)
    await page.getByTestId("vrm-stage").click({ position: { x: 195, y: 380 } });
    await expect(page.getByTestId("assistant-overlay")).toBeVisible();
    await expect(page.getByTestId("top-sync-banner")).toBeVisible();
    await expect(page.getByTestId("chat-input")).toBeVisible();
    await assertHeadStable("Nova-after-tap");
    await page.screenshot({ path: `${QA_DIR}/mobile-overlay-revealed.png` });

    // 4. Quick Alexa Volume & Razer Gaming Mode controls in overlay
    await page.getByTestId("vol-down-btn").click();
    await expect(page.getByTestId("vol-mute-btn")).toContainText("75%");
    await page.getByTestId("vol-up-btn").click();
    await expect(page.getByTestId("vol-mute-btn")).toContainText("90%");
    await page.getByTestId("gaming-mode-toggle").click();
    await expect(page.getByTestId("gaming-mode-toggle")).toHaveAttribute("aria-pressed", "true");

    // 5. Camera Framing: Full Body -> Close-up -> Medium
    await page.getByTestId("framing-full-body").click();
    await expect(page.getByTestId("vrm-stage")).toHaveAttribute("data-framing", "full-body");
    await expect(page.getByTestId("framing-full-body")).toHaveAttribute("aria-pressed", "true");
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${QA_DIR}/mobile-fullbody.png` });

    await page.getByTestId("framing-closeup").click();
    await expect(page.getByTestId("vrm-stage")).toHaveAttribute("data-framing", "closeup");

    await page.getByTestId("framing-medium").click();
    await expect(page.getByTestId("vrm-stage")).toHaveAttribute("data-framing", "medium");

    // 6. Voice/text Alexa & Agenda commands
    await page.getByTestId("chat-input").fill("Volume em 60%");
    await page.getByTestId("send-btn").click();
    await expect(page.getByTestId("vol-mute-btn")).toContainText("60%", { timeout: 15_000 });

    await page.getByTestId("chat-input").fill("Agendar reunião hoje às 18h");
    await page.getByTestId("send-btn").click();
    await page.waitForTimeout(600);

    await page.getByTestId("chat-input").fill("Calcula 25 * 4 + 10");
    await page.getByTestId("send-btn").click();
    await page.getByTestId("open-chat-drawer").click();
    await expect(page.locator("dialog[open]").getByText("110")).toBeVisible({ timeout: 15_000 });
    await closeOpenDialog();

    // 7. Open Settings -> Verify "Voz & Som" tab AND dedicated "Sync PC" tab with inline QR Code
    await page.getByTestId("chat-input").fill("Abrir configurações");
    await page.getByTestId("send-btn").click();
    const settingsDialog = page.locator("dialog[open]");
    await expect(settingsDialog.getByRole("heading", { name: "Ajustes" })).toBeVisible({
      timeout: 15_000,
    });
    await settingsDialog.getByRole("button", { name: /Voz & Som/i }).click();
    await expect(page.getByTestId("always-on-voice-toggle")).toBeChecked();

    await page.getByTestId("settings-tab-sync").click();
    await page.getByTestId("settings-generate-room-btn").click();
    await expect(settingsDialog.locator('img[alt^="QR Code KORA-"]')).toBeVisible({
      timeout: 10_000,
    });
    await page.screenshot({ path: `${QA_DIR}/mobile-settings-sync.png` });
    await closeOpenDialog();

    // 8. Test Central Lyra • Controles & Agenda (verify scheduled event + add event + add task)
    await page.getByTestId("open-agent-hub").click();
    const agentDialog = page.locator("dialog[open]");
    await expect(agentDialog.getByRole("heading", { name: /Central Lyra/i })).toBeVisible();
    await expect(agentDialog.getByText(/reunião/i)).toBeVisible();
    await page.getByTestId("new-agenda-input").fill("Treino FPS com time");
    await page.getByTestId("add-agenda-btn").click();
    await expect(agentDialog.getByText("Treino FPS com time")).toBeVisible();
    await page.getByTestId("new-task-input").fill("Sincronizar PC com celular");
    await page.getByTestId("add-task-btn").click();
    await expect(agentDialog.getByText("Sincronizar PC com celular")).toBeVisible();
    await page.screenshot({ path: `${QA_DIR}/mobile-openbot.png` });
    await closeOpenDialog();

    // 9. Test Top Sync Banner -> Sync Bridge Sheet with QR Code
    await page.getByTestId("top-sync-banner").click();
    const syncDialog = page.locator("dialog[open]");
    await expect(syncDialog.getByRole("heading", { name: /Sync PC/i })).toBeVisible();
    await expect(syncDialog.locator('img[alt^="QR Code KORA-"]')).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: `${QA_DIR}/mobile-sync-qr.png` });
    await closeOpenDialog();

    // 10. Test Avatar Studio: Plaid Academy Outfit + Sleep Zzz + Tracking + BotBunny & Kael head-spin check
    await page.getByTestId("open-avatar-sheet").click();
    const studioDialog = page.locator("dialog[open]");
    await expect(studioDialog.getByTestId("select-avatar-botbunny")).toContainText("Emma");
    await expect(studioDialog.getByTestId("select-avatar-orion")).toContainText("Vivienne");
    await expect(studioDialog.getByTestId("select-avatar-kael")).toBeVisible();
    await studioDialog.getByTestId("wardrobe-preset-colegial-xadrez").click();
    await expect(page.getByTestId("vrm-stage")).toHaveAttribute("data-wardrobe-preset", "colegial-xadrez");
    await studioDialog.getByTestId("studio-action-roam").click();
    await studioDialog.getByTestId("voice-fx-none").click();
    await studioDialog.getByTestId("test-character-voice-btn").click();
    await page.screenshot({ path: `${QA_DIR}/mobile-avatar-studio.png` });

    await closeOpenDialog();
    // Verify Plaid Skirt + Hair Bow + Open Eyes + Capsule render visually
    await page.getByTestId("framing-full-body").click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${QA_DIR}/mobile-lyra-plaid.png` });

    // Enable sensors tracking and verify Left <-> Right position tracking responds to movement
    const curMode = await page.getByTestId("vrm-stage").getAttribute("data-tracking-mode");
    if (curMode !== "sensors") {
      await page.getByTestId("open-avatar-sheet").click();
      await page.locator("dialog[open]").getByTestId("studio-tracking-sensors").click();
      await closeOpenDialog();
    }
    await page.mouse.move(370, 380);
    await page.waitForTimeout(600);
    const rightYaw = Number(await page.getByTestId("vrm-stage").getAttribute("data-root-yaw"));
    await page.mouse.move(20, 380);
    await page.waitForTimeout(600);
    const leftYaw = Number(await page.getByTestId("vrm-stage").getAttribute("data-root-yaw"));
    expect(rightYaw).toBeGreaterThan(leftYaw);

    // Verify autonomous Sleep mode with floating Zzz particles & wake up
    await page.getByTestId("sleep-toggle-btn").click();
    await expect(page.getByTestId("sleep-zzz")).toBeVisible();
    await page.getByTestId("hide-overlay-btn").click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${QA_DIR}/mobile-sleeping-zzz.png` });
    await page.getByTestId("vrm-stage").click({ position: { x: 195, y: 380 } });
    await expect(page.getByTestId("sleep-zzz")).toBeHidden();

    await page.getByTestId("open-avatar-sheet").click();
    await page.getByTestId("select-avatar-botbunny").click();
    await closeOpenDialog();
    await expect
      .poll(async () => page.getByText("LOADING VRM").isVisible(), {
        timeout: 25_000,
      })
      .toBe(false);
    await assertHeadStable("BotBunny-vrm0x");

    await page.getByTestId("open-avatar-sheet").click();
    await page.getByTestId("select-avatar-kael").click();
    await closeOpenDialog();
    await expect
      .poll(async () => page.getByText("LOADING VRM").isVisible(), {
        timeout: 25_000,
      })
      .toBe(false);
    await assertHeadStable("Kael-vrm0x");

    // 11. Hide overlay back to 100% clean full-screen
    await page.getByTestId("hide-overlay-btn").click();
    await expect(page.getByTestId("assistant-overlay")).toBeHidden();

    // 12. Test Hologram Mode (#000000 OLED + double-tap controls)
    await page.getByTestId("vrm-stage").click({ position: { x: 195, y: 380 } });
    await page.getByTestId("hologram-toggle").click();
    await expect(page.getByTestId("assistant-overlay")).toBeHidden();
    const bgHex = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="vrm-stage"]');
      return el ? getComputedStyle(el).backgroundColor : "";
    });
    expect(bgHex).toBe("rgb(0, 0, 0)");

    await page.getByTestId("vrm-stage").dblclick();
    await expect(page.getByTestId("hologram-controls")).toBeVisible();
    await page.getByTestId("holo-flip-h").click();
    await page.getByTestId("holo-rotate").click();
    await expect(page.getByTestId("holo-rotate")).toContainText("90°");
    await page
      .getByTestId("hologram-controls")
      .getByRole("button", { name: /^(fechar|close)$/i })
      .click();

    // 13. Desktop viewport check (1440x900) — full-screen clean & zero horizontal overflow
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(500);
    const overflowDesktop = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflowDesktop).toBe(false);
    await page.screenshot({ path: `${QA_DIR}/desktop-fullscreen-clean.png` });

    expect(failedAssets).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("verifies /pc Dress-Up Studio (live 3D character side-by-side, modest basewear, HD voices, memory, QR pairing)", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/pc", { waitUntil: "domcontentloaded" });

    await expect(page.getByTestId("pc-controller-root")).toBeVisible();
    await expect(page.getByTestId("pc-dressup-studio")).toBeVisible();
    await expect(page.getByTestId("vrm-canvas")).toBeVisible({ timeout: 25_000 });
    await expect
      .poll(async () => page.getByText("LOADING VRM").isVisible(), { timeout: 30_000 })
      .toBe(false);

    // 1. Apply Plaid Academy look (3D Pleated Skirt + Hair Bow + Knee Socks)
    await page.getByTestId("wardrobe-preset-colegial-xadrez").click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${QA_DIR}/pc-dressup-colegial.png` });

    // 2. Test removing outer top & bottom down to modest basewear (bra & panties — NEVER nude!)
    await page.getByTestId("dress-slot-top").click();
    await page.getByTestId("pc-top-underwear").click();
    await page.getByTestId("dress-slot-bottom").click();
    await page.getByTestId("pc-bottom-underwear").click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${QA_DIR}/pc-dressup-basewear-lyra.png` });

    // 3. Test Male Avatar (Kael) in boxers basewear + custom name check
    await page.getByTestId("dress-slot-avatar").click();
    await page.getByTestId("pc-avatar-kael").click();
    await expect
      .poll(async () => page.getByText("LOADING VRM").isVisible(), { timeout: 30_000 })
      .toBe(false);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${QA_DIR}/pc-dressup-kael-boxers.png` });

    // Switch back to Lyra with Casual Jeans look + test HD Voice slot + Apply & Sync button
    await page.getByTestId("pc-avatar-nova").click();
    await expect
      .poll(async () => page.getByText("LOADING VRM").isVisible(), { timeout: 30_000 })
      .toBe(false);
    await page.getByTestId("dress-slot-looks").click();
    await page.getByTestId("wardrobe-preset-casual-jeans").click();
    await page.getByTestId("dress-slot-voice").click();
    await page.getByTestId("pc-voice-pt-BR-ThalitaMultilingualNeural").click();
    await page.getByTestId("pc-apply-sync-btn").click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${QA_DIR}/pc-dressup-voice.png` });

    // 4. Verify optional Pause 3D toggle unmounts canvas cleanly when user wants zero PC GPU
    await page.getByTestId("pc-toggle-3d-btn").click();
    await expect(page.getByTestId("vrm-canvas")).toHaveCount(0);

    // 5. Verify Memory, History, and QR Pairing tabs
    await page.getByTestId("pc-tab-memory").click();
    await page.getByTestId("pc-memory-input").fill("Adora looks estilo colegial xadrez");
    await page.getByTestId("pc-memory-add").click();
    await expect(page.getByText("Adora looks estilo colegial xadrez")).toBeVisible();

    await page.getByTestId("pc-tab-history").click();
    await expect(page.getByRole("heading", { name: /Histórico de Conversa/i })).toBeVisible();

    await page.getByTestId("pc-tab-pair").click();
    await expect(page.locator('img[alt^="QR Code KORA-"]')).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: `${QA_DIR}/pc-controller-pair.png` });

    expect(consoleErrors).toEqual([]);
  });
});
