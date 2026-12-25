import { expect, test } from "@playwright/test";
import { newSession } from "./helpers.ts";

const SIZES = ["studio", "1 bedroom", "2 bedrooms", "3 bedrooms", "4 bedrooms", "5 bedrooms"];

// Each case is the sizes tapped, starting from the form's own 2 bedrooms, then what is picked and what the search says.
for (const [name, taps, picked, words] of [
  ["one tap picks just that size", [3], [3], "3 bedrooms"],
  ["a second tap makes a range", [1, 3], [1, 2, 3], "1 to 3 bedrooms"],
  ["a range can be tapped from its top down", [4, 2], [2, 3, 4], "2 to 4 bedrooms"],
  ["the tap after a range starts again", [1, 5, 3], [3], "3 bedrooms"],
  ["tapping the same size twice keeps it", [5, 5], [5], "5 bedrooms"],
  ["a studio is named", [0], [0], "a studio"],
  ["a range from a studio is named", [0, 2], [0, 1, 2], "studio to 2 bedrooms"],
] as const) {
  test(`bedrooms: ${name}`, async ({ page }) => {
    await page.goto(`/?demo=${newSession()}`);
    for (const n of taps) await page.getByRole("button", { name: SIZES[n]!, exact: true }).click();
    for (const [n, size] of SIZES.entries())
      await expect(page.getByRole("button", { name: size, exact: true })).toHaveAttribute("aria-pressed", String((picked as readonly number[]).includes(n)));
    await page.getByRole("button", { name: "Save what I need" }).click();
    await expect(page.getByText(`Searching for ${words}, ground floor only, in Eastfield.`)).toBeVisible();
  });
}

test("bedrooms: a need for more than 5 still shows, and typing keys works like tapping", async ({ page }) => {
  await page.goto(`/?demo=${newSession()}`);
  await page.getByRole("button", { name: "3 bedrooms" }).press("Space");
  await expect(page.getByText("Tap another for a range")).toBeVisible();
  await page.getByRole("button", { name: "4 bedrooms" }).press("Enter");
  await expect(page.getByRole("status").getByText("3 to 4 bedrooms")).toBeVisible();
  await page.evaluate(() => ((globalThis as unknown as { fullCircle: { draft(n: object): void } }).fullCircle)
    .draft({ areas: ["Eastfield"], minBedrooms: 6, maxBedrooms: 7, stepFree: false, maxFloor: null }));
  await expect(page.locator('.sizes [aria-pressed="true"]')).toHaveText(["6", "7"]);
});

for (const width of [320, 368, 375, 1280]) {
  test(`bedrooms: the sizes stay put between taps at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`/?demo=${newSession()}`);
    const top = () => page.evaluate(() => document.querySelector(".sizes")!.getBoundingClientRect().top - document.querySelector(".needs")!.getBoundingClientRect().top);
    await expect(page.locator(".sizes")).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => {}));
    const before = await top();
    for (const size of ["3 bedrooms", "5 bedrooms", "studio", "4 bedrooms"]) {
      await page.getByRole("button", { name: size }).click();
      expect(await top()).toBeCloseTo(before, 0);
    }
  });
}
