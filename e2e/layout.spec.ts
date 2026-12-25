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

for (const width of [360, 1440]) {
  test(`a ring of four shows every home at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await start(page);
    for (const id of ["eastfield", "harbour"] as const) await ask(page, id);
    await expectRing(page, ["Your home", "EAS-212", "HAR-118"]);
    await page.getByText("See another ring").click();
    await page.getByRole("button", { name: "Show this ring" }).click();
    await expectRing(page, ["Your home", "EAS-212", "HAR-205", "EAS-307"]);
    await page.locator(".stage").scrollIntoViewIfNeeded();
    await page.waitForTimeout(3000);
    const covered = await page.evaluate(() => {
      const plates = [...document.querySelectorAll(".stage .tag")].map((e) => e.getBoundingClientRect());
      const yours = document.querySelector(".places .place")!.getBoundingClientRect();
      const meets = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
      return plates.filter((p, i) => plates.some((q, j) => j > i && meets(p, q)) || (i > 0 && meets(p, yours))).length;
    });
    expect(covered).toBe(0);
    expect(await overflow(page)).toBe(0);
  });
}
