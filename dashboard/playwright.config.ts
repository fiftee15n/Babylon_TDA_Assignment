import { defineConfig } from "@playwright/test";

// SITE_URL lets the same tests run against the live Vercel address
const live = process.env.SITE_URL;
export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  workers: 3,
  timeout: 30_000,
  use: { baseURL: live ?? "http://localhost:3311", channel: process.env.CI ? undefined : "chrome" },
  projects: [
    { name: "desktop", use: { viewport: { width: 1280, height: 850 } } },
    { name: "phone", use: { viewport: { width: 390, height: 800 } } },
  ],
  webServer: live ? undefined : { command: "npm run start -- -p 3311", url: "http://localhost:3311", reuseExistingServer: false },
});
