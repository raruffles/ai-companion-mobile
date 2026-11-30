import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  retries: 0,
  use: {
    baseURL: "http://127.0.0.1:3105",
    headless: true,
    launchOptions: {
      executablePath: "/usr/bin/google-chrome",
      args: [
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-webgl",
        "--ignore-gpu-blocklist",
        "--use-fake-ui-for-media-stream",
        "--use-fake-device-for-media-stream",
        "--mute-audio",
        "--no-sandbox",
      ],
    },
  },
  webServer: {
    command: "npm run start -- -p 3105 -H 127.0.0.1",
    url: "http://127.0.0.1:3105",
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
