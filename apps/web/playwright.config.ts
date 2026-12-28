import { defineConfig } from "@playwright/test";

const executablePath = process.env.CHROMIUM_PATH ?? (process.env.CI ? undefined : "/opt/pw-browsers/chromium");
const screen = (name: string, width: number, height: number, touch: boolean) => ({
  name,
  use: { viewport: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 },
});

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/member.ts",
  fullyParallel: true,
  workers: 3,
  timeout: 30_000,
  reporter: [["list"]],
  use: {
    actionTimeout: 8_000,
    baseURL: process.env.BASE_URL ?? "http://localhost:3100",
    launchOptions: { executablePath, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] },
  },
  projects: [screen("small-phone", 360, 640, true), screen("large-phone", 430, 932, true), screen("tablet", 820, 1180, true), screen("desktop", 1440, 900, false)],
  webServer: process.env.BASE_URL ? undefined : { command: "pnpm build && pnpm start -p 3100", url: "http://localhost:3100", reuseExistingServer: true, timeout: 120_000 },
});
