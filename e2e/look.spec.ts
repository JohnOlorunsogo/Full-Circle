import { expect, test } from "@playwright/test";
import { ask, expectRing, start, stage, tenant } from "./helpers.ts";

const look = "html";

test("opens in Night, switches to Day and back, and remembers the choice", async ({ page }) => {
  await start(page);
  await expect(page.locator(look)).toHaveAttribute("data-look", "night");
  await expect(page.locator('.sky[data-ready="true"] canvas')).toBeVisible();
  const colorOfPage = () => page.evaluate(() => getComputedStyle(document.body).color);
  const night = await colorOfPage();
  await page.getByRole("button", { name: "Switch to day" }).click();
  await expect(page.locator(look)).toHaveAttribute("data-look", "day");
  await expect.poll(colorOfPage).not.toBe(night);
  await page.reload();
  await expect(page.locator(look)).toHaveAttribute("data-look", "day");
  await page.getByRole("button", { name: "Switch to night" }).click();
  await expect(page.locator(look)).toHaveAttribute("data-look", "night");
});

test("the look follows the visitor to a landlord's site", async ({ page, context }) => {
  await start(page);
  await page.getByRole("button", { name: "Switch to day" }).click();
  const opened = context.waitForEvent("page");
  await page.getByRole("link", { name: "Ben, EAS-212" }).click();
  await expect((await opened).locator(look)).toHaveAttribute("data-look", "day");
});

test("without 3D graphics, a flat ring still closes, opens and closes again", async ({ page, context }) => {
  await context.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind.startsWith("webgl") ? null : (real as (...a: unknown[]) => unknown).call(this, kind, ...rest);
    } as typeof real;
  });
  const session = await start(page);
  for (const id of ["eastfield", "harbour"] as const) await ask(page, id);
  await expectRing(page, ["Your home", "EAS-212", "HAR-118"]);
  await expect(page.locator(".flat")).toBeVisible();
  await expect(page.locator(".flat .building")).toHaveCount(3);
  await expect(stage(page).locator(".place.placed")).toHaveCount(3);
  const [label, result] = await Promise.all([page.locator(".place.below .tag").boundingBox(), page.locator(".result").boundingBox()]);
  expect(label!.y + label!.height).toBeLessThanOrEqual(result!.y);
  const ben = await tenant(context, "eastfield", "EAS-212", session);
  await expect(ben.locator(".plain .tag")).toContainText("EAS-212");
  await ben.getByRole("button", { name: "Withdraw my home" }).click();
  await page.bringToFront();
  await expect(stage(page)).toHaveAttribute("data-state", "broken", { timeout: 15_000 });
  await ask(page, "millbrook");
  await expectRing(page, ["Your home", "MIL-031", "HAR-118"]);
});
