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
    .top nav, .you, .landlords, .result, .band, .assistant, figcaption, .notice, .intro p { display: none !important; }
    body { height: 630px; overflow: hidden; }
    .top { padding: 2.5rem 3.5rem 0; } .wordmark { font-size: 1.6rem; }
    main { grid-template-columns: 27rem 1fr; padding: 0 1rem 0 3.5rem; gap: 0; }
    .intro { padding-top: 7.5rem; } h1 { font-size: 2.6rem; } .stage { width: 44rem; margin-top: -1rem; }` });
  // Start everyone off again, and catch them part of the way round.
  await page.evaluate(() => { for (const a of document.getAnimations()) { a.finish(); if (a.animationName === "travel") { a.currentTime = 1900 + 1250; a.pause(); } } });
  await page.waitForTimeout(300);
  await page.screenshot({ path: out });
} finally {
  await browser.close();
}
