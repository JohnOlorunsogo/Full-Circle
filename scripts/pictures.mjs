// Takes the picture that shows when someone shares the link. Run "npm run dev" first.
//   node scripts/preview-image.mjs
import path from "node:path";
import { chromium } from "@playwright/test";
import { newSessionCode } from "../packages/core/src/index.ts";
import { readSites } from "./landlords.mjs";

const out = path.resolve(import.meta.dirname, "../apps/full-circle/public/preview.png");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.goto(`${readSites().local["full-circle"]}/?demo=${newSessionCode()}`);
  await page.getByRole("button", { name: "Save what I need" }).click();
  for (const name of ["Eastfield Council", "Harbour Housing"]) {
    await page.getByRole("button", { name: `Ask ${name}` }).click();
    await page.locator(".consent").getByRole("button", { name: `Ask ${name}` }).click();
    await page.locator(".landlords li", { hasText: name }).filter({ hasText: "open to swaps" }).waitFor();
  }
  await page.locator('.stage[data-state="closed"]').waitFor();
  await page.addStyleTag({ content: `
    .top nav, .top button, .steps > :not(.intro), .result, .notice, .demo-guide, .band, .assistant { display: none !important; }
    body { height: 630px; overflow: hidden; }
    .top { padding: 2.4rem 3rem 0; } .wordmark { font-size: 1.7rem; }
    main { grid-template-columns: 25rem 1fr; padding: 0 1.5rem 0 3rem; gap: 0; }
    .steps { padding-top: 10rem; } .intro h1 { font-size: 2.9rem !important; }
    .stage { height: 630px; min-height: 0; padding: 1.25rem 0; }` });
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(3500);
  // Send everyone round again, and catch them part of the way.
  await page.evaluate(() => document.querySelector(".watch").click());
  await page.waitForTimeout(1500);
  await page.screenshot({ path: out });
} finally {
  await browser.close();
}
