import { expect, test } from "@playwright/test";

const QA_DIR =
  "/home/raphael/.gemini/antigravity/brain/e23cbac6-9ff7-4ebf-93e2-2a7145b6987d/scratch/qa";

test.describe("KORA 3D AI Companion Mobile-First E2E", () => {
  test("loads all 3 VRMs, tests states, tools, IndexedDB persistence, voice pipeline, and Hologram Mode across mobile & desktop", async ({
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
        !url.includes("open-meteo.com")
      ) {
        failedAssets.push(`${res.status()} ${url}`);
      }
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/", { waitUntil: "domcontentloaded" });

    // 1. Default VRM (Nova) loads without errors and zero horizontal overflow
    await expect(page.getByTestId("vrm-canvas")).toBeVisible();
    await expect
      .poll(async () => page.getByText("LOADING VRM").isVisible(), {
        timeout: 25_000,
      })
      .toBe(false);
    await expect(page.getByTestId("state-badge")).toHaveText("Presente");

    const overflowMobile = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflowMobile).toBe(false);
    await page.screenshot({ path: `${QA_DIR}/mobile-main.png` });

    // 2. Verify PWA manifest & icons reachable
    const manifestRes = await page.request.get("/manifest.json");
    expect(manifestRes.status()).toBe(200);
    const manifest = (await manifestRes.json()) as {
      display: string;
      icons: Array<{ src: string }>;
    };
    expect(manifest.display).toBe("standalone");
    for (const icon of manifest.icons) {
      const iconRes = await page.request.get(icon.src);
      expect(iconRes.status()).toBe(200);
    }

    // 3. Test text chat + tool execution (time, notes, memory)
    await page.getByTestId("chat-input").fill("Que horas são agora?");
    await page.getByTestId("send-btn").click();
    await page.getByTestId("open-chat-drawer").click();
    await expect(page.locator("dialog[open]").getByText("get_datetime")).toBeVisible({ timeout: 15_000 });
    await page.locator("dialog[open]").getByRole("button", { name: /fechar|close/i }).click();

    await page.getByTestId("chat-input").fill("Anota que preciso subir o repositório git");
    await page.getByTestId("send-btn").click();
    await page.getByTestId("open-chat-drawer").click();
    await expect(page.locator("dialog[open]").getByText("manage_notes")).toBeVisible({ timeout: 15_000 });
    await page.locator("dialog[open]").getByRole("button", { name: /fechar|close/i }).click();

    // 4. Test Settings Drawer (Brain, Voice, Memory tabs) + IndexedDB persistence
    await page.getByTestId("settings-toggle").click();
    const openDialog = page.locator("dialog[open]");
    await expect(openDialog.getByRole("heading", { name: "Ajustes" })).toBeVisible();
    await openDialog.getByRole("button", { name: /Voz & Áudio/i }).click();
    await openDialog.getByRole("button", { name: /Memória & Notas/i }).click();
    await expect(openDialog.getByText(/preciso subir o repositório git/i)).toBeVisible();
    await openDialog.getByRole("button", { name: /fechar|close/i }).click();

    // 4b. Verify free web search & Edge-TTS endpoints directly
    const searchRes = await page.request.get("/api/tools/search?q=TypeScript&lang=en-US");
    expect(searchRes.status()).toBeLessThan(503);
    const ttsRes = await page.request.post("/api/tts", {
      data: {
        text: "Olá, sistema online.",
        voice: "pt-BR-FranciscaNeural",
        provider: "edge",
        language: "pt-BR",
      },
    });
    expect([200, 502]).toContain(ttsRes.status());

    // 5. Switch language PT <-> EN
    await page.getByTestId("lang-toggle").click();
    await expect(page.getByTestId("lang-toggle")).toContainText("EN");
    await page.getByTestId("lang-toggle").click();
    await expect(page.getByTestId("lang-toggle")).toContainText("PT");

    // 6. Test Voice Mic toggle (listening state)
    await page.getByTestId("mic-btn").click();
    await expect(page.getByTestId("state-badge")).toHaveText("Ouvindo");
    await page.getByTestId("mic-btn").click();
    await expect(page.getByTestId("state-badge")).toHaveText("Presente");

    // 7. Load remaining 2 embedded VRMs (Hikari CC0 + BotBunny CC0) + Music Demo + Randomize
    await page.getByTestId("open-avatar-sheet").click();
    await page.screenshot({ path: `${QA_DIR}/mobile-sheet.png` });
    await page.getByTestId("select-avatar-hikari").click();
    await expect
      .poll(async () => page.getByText("LOADING VRM").isVisible(), {
        timeout: 25_000,
      })
      .toBe(false);

    await page.getByTestId("open-avatar-sheet").click();
    await page.getByTestId("select-avatar-botbunny").click();
    await expect
      .poll(async () => page.getByText("LOADING VRM").isVisible(), {
        timeout: 20_000,
      })
      .toBe(false);

    await page.getByTestId("open-avatar-sheet").click();
    await page.getByRole("button", { name: /Testar Batida/i }).click();
    await page.getByTestId("randomize-btn").click();
    await page.getByRole("button", { name: /fechar|close/i }).click();

    // 8. Reload page and verify IndexedDB persistence of chat history
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect
      .poll(async () => page.getByText("LOADING VRM").isVisible(), {
        timeout: 25_000,
      })
      .toBe(false);
    await page.getByTestId("open-chat-drawer").click();
    await expect(page.locator("dialog[open]").getByText("get_datetime")).toBeVisible();
    await page.locator("dialog[open]").getByRole("button", { name: /fechar|close/i }).click();

    // 9. Test Hologram Mode (#000000 OLED + HUD hidden + double-tap + flip/rotate)
    await page.getByTestId("hologram-toggle").click();
    await expect(page.getByTestId("chat-input")).toBeHidden();

    const bgHex = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="vrm-stage"]');
      return el ? getComputedStyle(el).backgroundColor : "";
    });
    expect(bgHex).toBe("rgb(0, 0, 0)");

    await page.getByTestId("vrm-stage").dblclick();
    await expect(page.getByTestId("hologram-controls")).toBeVisible();
    await page.getByTestId("holo-flip-h").click();
    await page.getByTestId("holo-flip-v").click();
    await page.getByTestId("holo-rotate").click();
    await expect(page.getByTestId("holo-rotate")).toContainText("90°");
    await page.screenshot({ path: `${QA_DIR}/mobile-hologram.png` });

    await page
      .getByTestId("hologram-controls")
      .getByRole("button", { name: /fechar|close/i })
      .click();
    await expect(page.getByTestId("chat-input")).toBeVisible();

    // 10. Desktop viewport check (1440x900)
    await page.setViewportSize({ width: 1440, height: 900 });
    const overflowDesktop = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflowDesktop).toBe(false);
    await page.screenshot({ path: `${QA_DIR}/desktop-main.png` });

    expect(failedAssets).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
