import { expect, test, type Page } from "@playwright/test";
import { ask, expectRing, start, tenant } from "./helpers.ts";

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`nothing runs off the side at ${width}px`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 800 });
    const session = await start(page);
    for (const id of ["eastfield", "harbour"] as const) await ask(page, id);
    await expectRing(page, ["Your home", "EAS-212", "HAR-118"]);
    expect(await overflow(page)).toBe(0);
    const ben = await tenant(context, "eastfield", "EAS-212", session);
    await ben.setViewportSize({ width, height: 800 });
    await expect(ben.getByRole("heading", { name: "Ben's swap page" })).toBeVisible();
    expect(await overflow(ben)).toBe(0);
  });
}
