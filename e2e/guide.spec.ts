import { expect, test } from "@playwright/test";
import { newSession } from "./helpers.ts";

type Page = { draft(needs: object): object };

test("a draft from the guide fills the form, even after the visitor edits it, and is never saved for them", async ({ page }) => {
  await page.goto(`/?demo=${newSession()}`);
  const draft = () => page.evaluate(() =>
    ((globalThis as unknown as { fullCircle: Page }).fullCircle).draft({ areas: ["Harbourside"], minBedrooms: 1, maxBedrooms: 3, stepFree: true, maxFloor: 1 }));
  const expectDraft = async () => {
    await expect(page.getByRole("checkbox", { name: "Harbourside" })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: "Eastfield" })).not.toBeChecked();
    await expect(page.locator("#you-min")).toHaveValue("1");
    await expect(page.locator("#you-max")).toHaveValue("3");
    await expect(page.locator("#you-floor")).toHaveValue("1");
  };
  await page.getByRole("checkbox", { name: "Westhill" }).check();
  await draft();
  await expectDraft();
  await page.getByRole("checkbox", { name: "Harbourside" }).uncheck();
  await page.locator("#you-max").selectOption("5");
  await draft();
  await expectDraft();
  await expect(page.locator(".drafted")).toBeVisible();
  await expect(page.getByText(/^Searching for/)).toHaveCount(0);
});
