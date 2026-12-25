import { expect, test } from "@playwright/test";
import { ask, expectRing, newSession, row, sendProposal, stage, start, tenant, landlordTraffic, URLS } from "./helpers.ts";

test("Amara's story: a ring closes, breaks, closes again and is agreed", async ({ page, context }) => {
  test.setTimeout(90_000);
  const session = await start(page);
  await ask(page, "eastfield");
  await expect(stage(page)).toContainText("EAS-212 suits you.");
  await expect(stage(page)).toHaveAttribute("data-state", "open");
  await ask(page, "harbour");
  await expectRing(page, ["Your home", "EAS-212", "HAR-118"]);

  const ben = await tenant(context, "eastfield", "EAS-212", session);
  await ben.getByRole("button", { name: "Withdraw my home" }).click();
  await expect(ben.getByRole("heading", { name: "You're not open to swaps" })).toBeVisible();
  await page.bringToFront();
  await expect(stage(page)).toHaveAttribute("data-state", "broken", { timeout: 15_000 });
  await expect(stage(page)).toContainText("EAS-212 is no longer open to swaps");

  await ask(page, "millbrook");
  await expectRing(page, ["Your home", "MIL-031", "HAR-118"]);

  await page.getByRole("button", { name: "Propose this swap" }).click();
  await sendProposal(page, "northgate", /Yes, put my home forward/);
  await sendProposal(page, "millbrook", /Send to our tenants/);
  await sendProposal(page, "harbour", /Send to our tenants/);
  await expect(page.locator(".proposal")).toContainText("You: Said yes");
  await expect(page.locator(".proposal")).toContainText("MIL-031: Waiting for an answer");
  await expect(page.locator(".proposal").getByText(/^Reference (NOR|MIL|HAR)-SWAP-/)).toHaveCount(3);

  for (const [id, home] of [["millbrook", "MIL-031"], ["harbour", "HAR-118"]] as const) {
    const person = await tenant(context, id, home, session);
    await person.getByRole("button", { name: "Yes, I'd move there" }).click();
    await expect(person.getByText("You said yes")).toBeVisible();
  }
  await page.bringToFront();
  await expect(page.getByRole("heading", { name: "Ready to apply" })).toBeVisible({ timeout: 15_000 });
});

test("a no opens the ring, and the search goes on without that home", async ({ page, context }) => {
  const session = await start(page);
  for (const id of ["eastfield", "harbour", "millbrook"] as const) await ask(page, id);
  await expectRing(page, ["Your home", "EAS-212", "HAR-118"]);
  await page.getByRole("button", { name: "Propose this swap" }).click();
  await sendProposal(page, "eastfield", /Send to our tenants/);
  const ben = await tenant(context, "eastfield", "EAS-212", session);
  await ben.getByRole("button", { name: "No, thanks" }).click();
  await expect(ben.getByText("You said no")).toBeVisible();
  await page.bringToFront();
  await expectRing(page, ["Your home", "MIL-031", "HAR-118"]);
});

test("a proposal nobody answers expires", async ({ page, context }) => {
  const session = await start(page);
  for (const id of ["eastfield", "harbour"] as const) await ask(page, id);
  await expectRing(page, ["Your home", "EAS-212", "HAR-118"]);
  await page.getByRole("button", { name: "Propose this swap" }).click();
  await sendProposal(page, "eastfield", /Send to our tenants/);
  const ben = await tenant(context, "eastfield", "EAS-212", session);
  await ben.getByRole("button", { name: "Demo: skip 7 days" }).click();
  await expect(ben.getByText("Expired with no agreement")).toBeVisible();
  await page.bringToFront();
  await expect(stage(page)).toContainText("EAS-212 didn't answer in time", { timeout: 15_000 });
});

test("cancelling or closing a landlord's window sends nothing, and a retry works", async ({ page, context }) => {
  await start(page);
  for (const id of ["eastfield", "harbour"] as const) await ask(page, id);
  await expectRing(page, ["Your home", "EAS-212", "HAR-118"]);
  await page.getByRole("button", { name: "Propose this swap" }).click();
  await sendProposal(page, "eastfield", /Don't send/);
  await expect(page.locator(".proposal")).toContainText("You chose not to send it. Nothing was saved.");
  const popup = page.waitForEvent("popup");
  await page.locator(".proposal").getByRole("button", { name: "Open Eastfield Council" }).click();
  const w = await popup;
  await w.getByRole("button", { name: /Send to our tenants/ }).waitFor();
  await w.close();
  await expect(page.locator(".proposal")).toContainText("Nothing was sent.", { timeout: 15_000 });
  await sendProposal(page, "eastfield", /Send to our tenants/);
  await expect(page.locator(".proposal")).toContainText("EAS-212: Waiting for an answer");
  void context;
});

test("nothing reaches a landlord before approval, or after a no", async ({ page, context }) => {
  const seen = landlordTraffic(context);
  await start(page);
  await row(page, "eastfield").getByRole("button", { name: "Ask Eastfield Council" }).click();
  await expect(page.locator(".consent")).toContainText(new URL(URLS.eastfield).host);
  await page.waitForTimeout(1000);
  expect(seen).toEqual([]);
  await page.getByRole("button", { name: "Don't ask" }).click();
  await page.waitForTimeout(6000);
  expect(seen).toEqual([]);
  await expect(row(page, "eastfield")).toContainText("You chose not to ask");
});

test("a landlord that is down shows as not checked, never as no match", async ({ page, context }) => {
  await context.route(`${URLS.harbour}/**`, (r) => r.abort());
  await start(page);
  await ask(page, "eastfield");
  await ask(page, "harbour");
  await expect(row(page, "harbour")).toContainText("Not checked", { timeout: 15_000 });
  await expect(page.locator(".result")).toContainText("Not checked: Harbour Housing");
  await expect(row(page, "eastfield")).toContainText("2 homes open to swaps");
  await context.unroute(`${URLS.harbour}/**`);
  await expectRing(page, ["Your home", "EAS-212", "HAR-118"]);
});

test("one visitor's changes never reach another", async ({ page, browser }) => {
  await start(page);
  for (const id of ["eastfield", "harbour"] as const) await ask(page, id);
  await expectRing(page, ["Your home", "EAS-212", "HAR-118"]);
  const other = await browser.newContext();
  const ben = await tenant(other, "eastfield", "EAS-212", newSession());
  await ben.getByRole("button", { name: "Withdraw my home" }).click();
  await expect(ben.getByRole("heading", { name: "You're not open to swaps" })).toBeVisible();
  await page.waitForTimeout(6000);
  await expectRing(page, ["Your home", "EAS-212", "HAR-118"]);
  await other.close();
});

test("a home withdrawn between a landlord's two answers still shows the ring opening", async ({ page, context }) => {
  const session = await start(page);
  for (const id of ["eastfield", "harbour"] as const) await ask(page, id);
  await expectRing(page, ["Your home", "EAS-212", "HAR-118"]);
  const ben = await tenant(context, "eastfield", "EAS-212", session);
  await expect(ben.getByRole("button", { name: "Withdraw my home" })).toBeVisible();
  // Hold the second question until Ben has gone. The first answer still listed his home.
  let withdrew = false;
  await page.route(`${URLS.eastfield}/api/check_fits`, async (route) => {
    if (!withdrew) {
      withdrew = true;
      await ben.getByRole("button", { name: "Withdraw my home" }).click();
      await expect(ben.getByRole("heading", { name: "You're not open to swaps" })).toBeVisible();
    }
    await route.continue();
  });
  await page.bringToFront();
  await expect(stage(page)).toHaveAttribute("data-state", "broken", { timeout: 15_000 });
  await expect(stage(page)).toContainText("EAS-212 is no longer open to swaps");
});
