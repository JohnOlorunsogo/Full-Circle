import { expect, test } from "@playwright/test";
import { newSession, start } from "./helpers.ts";

type Page = { draft(needs: object): object };

test("a draft from the guide fills the form, even after the visitor edits it, and is never saved for them", async ({ page }) => {
  await page.goto(`/?demo=${newSession()}`);
  const draft = () => page.evaluate(() =>
    ((globalThis as unknown as { fullCircle: Page }).fullCircle).draft({ areas: ["Harbourside"], minBedrooms: 1, maxBedrooms: 3, stepFree: true, maxFloor: 1 }));
  const expectDraft = async () => {
    await expect(page.getByRole("checkbox", { name: "Harbourside" })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: "Eastfield" })).not.toBeChecked();
    for (const [size, on] of [["studio", false], ["1 bedroom", true], ["2 bedrooms", true], ["3 bedrooms", true], ["4 bedrooms", false]] as const)
      await expect(page.getByRole("button", { name: size, exact: true })).toHaveAttribute("aria-pressed", String(on));
    await expect(page.getByRole("radio", { name: "Up to the 1st floor" })).toBeChecked();
    await expect(page.getByRole("switch", { name: "It must be step-free" }).or(page.getByRole("checkbox", { name: "It must be step-free" }))).toBeChecked();
  };
  await page.getByRole("checkbox", { name: "Westhill" }).check();
  await draft();
  await expectDraft();
  await page.getByRole("checkbox", { name: "Harbourside" }).uncheck();
  await page.getByRole("button", { name: "5 bedrooms" }).click();
  await draft();
  await expectDraft();
  await expect(page.locator(".drafted")).toBeVisible();
  await expect(page.getByText(/^Searching for/)).toHaveCount(0);
});

test("the form folds away once saved, and a draft from the guide opens it again without changing the search", async ({ page }) => {
  await start(page);
  await expect(page.getByText("Searching for 2 bedrooms, ground floor only, in Eastfield.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ask landlords" })).toBeFocused();
  await expect(page.getByRole("button", { name: "2 bedrooms" })).toHaveCount(0);
  const saved = () => page.evaluate(() => ((globalThis as unknown as { fullCircle: { state(): { needs: { areas: string[] } } } }).fullCircle).state().needs.areas);
  await page.evaluate(() =>
    ((globalThis as unknown as { fullCircle: Page }).fullCircle).draft({ areas: ["Harbourside"], minBedrooms: 1, maxBedrooms: 3, stepFree: true, maxFloor: 1 }));
  await expect(page.locator(".drafted")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Harbourside" })).toBeChecked();
  expect(await saved()).toEqual(["Eastfield"]);
  await page.getByRole("button", { name: "Update my search" }).click();
  expect(await saved()).toEqual(["Harbourside"]);
});

for (const [name, url] of [["Full Circle", "/"], ["a landlord", "http://localhost:8083/"]] as const)
  test(`${name}'s page counts as loaded only once the chat's files are here, so the organisers' check can't start too early`, async ({ page }) => {
    test.skip(name === "a landlord" && process.env.SITES === "live", "The live address differs");
    // Slow the last file in the chain. Before the fix, the page loaded without waiting for it.
    let arrived = 0;
    await page.route("**/runtime/provider-error.js", async (route) => {
      await new Promise((done) => setTimeout(done, 1500));
      arrived = Date.now();
      await route.continue();
    });
    await page.goto(url, { waitUntil: "load" });
    expect(arrived).toBeGreaterThan(0);
    await expect(page.locator("#ns-key")).toBeAttached();
  });
