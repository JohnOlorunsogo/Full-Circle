import { defineConfig } from "@playwright/test";
import { TARGET, URLS } from "./e2e/helpers.ts";

export default defineConfig({
  testDir: "e2e",
  timeout: 45_000,
  globalTimeout: 150_000,
  fullyParallel: true,
  workers: 4,
  expect: { timeout: TARGET === "live" ? 15_000 : 5_000 },
  use: { baseURL: URLS["full-circle"], channel: "chrome", trace: "retain-on-failure" },
  webServer: TARGET === "live" ? undefined : { command: "node scripts/serve.mjs", url: "http://localhost:8084/site.json", reuseExistingServer: true, timeout: 60_000 },
});
