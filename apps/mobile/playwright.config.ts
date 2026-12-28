import { defineConfig } from "@playwright/test";

const executablePath = process.env.CHROMIUM_PATH ?? (process.env.CI ? undefined : "/opt/pw-browsers/chromium");
const screen = (name: string, width: number, height: number, touch = true) => ({ name, use: { viewport: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 } });

/** The app as it runs in a browser, with a made-up portal in it. What only a phone can do is tried on a phone. */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  workers: 3,
  timeout: 30_000,
  reporter: [["list"]],
  use: { actionTimeout: 8_000, baseURL: "http://127.0.0.1:3310", locale: "sv-SE", timezoneId: "Europe/Stockholm", launchOptions: { executablePath } },
  projects: [screen("small-phone", 360, 640), screen("large-phone", 430, 932), screen("tablet", 820, 1180), screen("desktop", 1440, 900, false)],
  webServer: { command: "node e2e/start.mjs", url: "http://127.0.0.1:3310/portal.js", reuseExistingServer: true, timeout: 120_000 },
});
