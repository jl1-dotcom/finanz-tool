import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/e2e",
  webServer: { command: "pnpm build && pnpm start -p 3112", port: 3112, reuseExistingServer: true, timeout: 180_000 },
  use: { baseURL: "http://localhost:3112", locale: "de-DE", launchOptions: { executablePath: process.env.PW_CHROMIUM ?? "/opt/pw-browsers/chromium", args: ["--no-sandbox"] } },
  projects: [{ name: "desktop", use: { viewport: { width: 1280, height: 800 } } }, { name: "mobile", use: { viewport: { width: 390, height: 844 }, hasTouch: true } }],
});
