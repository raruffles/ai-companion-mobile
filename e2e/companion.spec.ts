import { expect, test } from "@playwright/test";

const QA_DIR =
  "/home/raphael/.gemini/antigravity/brain/e23cbac6-9ff7-4ebf-93e2-2a7145b6987d/scratch/qa";

test.describe("KORA Open Bot Full-Screen 3D Companion E2E", () => {
  test("verifies zero-chrome full-screen default, tap-to-reveal UI, Full Body/Medium framing, 6 VRMs, Open Bot tools, PC sync, and Hologram Mode", async ({
    page,
  }) => {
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

    // 3. Single tap on screen reveals on-demand floating overlay
    await page.getByTestId("vrm-stage").click({ position: { x: 195, y: 380 } });
    await expect(page.getByTestId("assistant-overlay")).toBeVisible();
    await expect(page.getByTestId("chat-input")).toBeVisible();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${QA_DIR}/mobile-overlay-revealed.png` });

    // 4. Camera Framing: switch Medium -> Full Body -> Close-up -> Medium
    await page.getByTestId("framing-full-body").click();
    await expect(page.getByTestId("vrm-stage")).toHaveAttribute("data-framing", "full-body");
    await expect(page.getByTestId("framing-full-body")).toHaveAttribute("aria-pressed", "true");
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${QA_DIR}/mobile-fullbody.png` });

    await page.getByTestId("framing-closeup").click();
    await expect(page.getByTestId("vrm-stage")).toHaveAttribute("data-framing", "closeup");

    await page.getByTestId("framing-medium").click();
    await expect(page.getByTestId("vrm-stage")).toHaveAttribute("data-framing", "medium");

    // 5. Voice/text command controls framing, math tool & opens settings on demand
    await page.getByTestId("chat-input").fill("Coloca em modo full body");
    await page.getByTestId("send-btn").click();
    await expect(page.getByTestId("vrm-stage")).toHaveAttribute("data-framing", "full-body", {
      timeout: 15_000,
    });

    await page.getByTestId("chat-input").fill("Calcula 25 * 4 + 10");
    await page.getByTestId("send-btn").click();
    await page.getByTestId("open-chat-drawer").click();
    await expect(page.locator("dialog[open]").getByText("110")).toBeVisible({ timeout: 15_000 });
    await closeOpenDialog();

    await page.getByTestId("chat-input").fill("Abrir configurações");
    await page.getByTestId("send-btn").click();
    await expect(
      page.locator("dialog[open]").getByRole("heading", { name: "Ajustes" }),
    ).toBeVisible({
      timeout: 15_000,
    });
    await page.locator("dialog[open]").getByRole("button", { name: /Voz & Tela/i }).click();
    await expect(page.getByTestId("always-on-voice-toggle")).toBeChecked();
    await closeOpenDialog();

    // 6. Test Open Bot Daily Hub (add task & verify persistence)
    await page.getByTestId("open-agent-hub").click();
    const agentDialog = page.locator("dialog[open]");
    await expect(agentDialog.getByRole("heading", { name: /Open Bot/i })).toBeVisible();
    await page.getByTestId("new-task-input").fill("Sincronizar PC com celular");
    await page.getByTestId("add-task-btn").click();
    await expect(agentDialog.getByText("Sincronizar PC com celular")).toBeVisible();
    await page.screenshot({ path: `${QA_DIR}/mobile-openbot.png` });
    await closeOpenDialog();

    // 7. Test PC <-> Mobile Sync Bridge (create encrypted room & QR code)
    await page.getByTestId("open-sync-sheet").click();
    const syncDialog = page.locator("dialog[open]");
    await expect(syncDialog.getByRole("heading", { name: /Sync PC/i })).toBeVisible();
    await page.getByTestId("create-sync-room-btn").click();
    await expect(syncDialog.locator('img[alt^="QR Code KORA-"]')).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: `${QA_DIR}/mobile-sync-qr.png` });
    await closeOpenDialog();

    // 8. Test Avatar Studio: load new bundled VRM avatars (Orion + Kael) + theme
    await page.getByTestId("open-avatar-sheet").click();
    const studioDialog = page.locator("dialog[open]");
    await expect(studioDialog.getByTestId("select-avatar-orion")).toBeVisible();
    await expect(studioDialog.getByTestId("select-avatar-kael")).toBeVisible();
    await expect(studioDialog.getByTestId("select-avatar-seedsan")).toBeVisible();
    await studioDialog.getByTestId("studio-theme-emerald").click();
    await page.screenshot({ path: `${QA_DIR}/mobile-avatar-studio.png` });

    await studioDialog.getByTestId("select-avatar-orion").click();
    await closeOpenDialog();
    await expect
      .poll(async () => page.getByText("LOADING VRM").isVisible(), {
        timeout: 25_000,
      })
      .toBe(false);

    await page.getByTestId("open-avatar-sheet").click();
    await page.getByTestId("select-avatar-kael").click();
    await closeOpenDialog();
    await expect
      .poll(async () => page.getByText("LOADING VRM").isVisible(), {
        timeout: 25_000,
      })
      .toBe(false);

    // 9. Hide overlay back to 100% clean full-screen
    await page.getByTestId("hide-overlay-btn").click();
    await expect(page.getByTestId("assistant-overlay")).toBeHidden();

    // 10. Test Hologram Mode (#000000 OLED + double-tap controls)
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

    // 11. Desktop viewport check (1440x900) — full-screen clean & zero horizontal overflow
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
});
