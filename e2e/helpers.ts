import { readFileSync } from "node:fs";
import { expect, type BrowserContext, type Page } from "@playwright/test";

const CODE = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** A fresh copy of the demo data for each test. */
export const newSession = () => Array.from({ length: 10 }, () => CODE[Math.floor(Math.random() * 32)]).join("");
/** SITES=live tests the published sites. */
export const TARGET = process.env.SITES === "live" ? "live" : "local";
export const URLS: Record<"full-circle" | Id, string> = JSON.parse(readFileSync("config/sites.json", "utf8"))[TARGET];
export const isLandlord = (url: string) => (Object.keys(NAMES) as Id[]).some((id) => url.startsWith(`${URLS[id]}/`));
export const NAMES = { northgate: "Northgate Homes", eastfield: "Eastfield Council", harbour: "Harbour Housing", millbrook: "Millbrook Trust" };
export type Id = keyof typeof NAMES;

export async function start(page: Page, session = newSession()) {
  await page.goto(`/?demo=${session}`);
  await page.getByRole("button", { name: "Save what I need" }).click();
  return session;
}
export const row = (page: Page, id: Id) => page.locator(`.landlords li[data-tone="${id}"]`);
export async function ask(page: Page, id: Id) {
  await row(page, id).getByRole("button", { name: `Ask ${NAMES[id]}` }).click();
  await page.getByRole("group", { name: `Permission to contact ${NAMES[id]}` }).getByRole("button", { name: `Ask ${NAMES[id]}` }).click();
}
export const stage = (page: Page) => page.locator(".stage");
export async function expectRing(page: Page, homes: string[]) {
  await expect(stage(page)).toHaveAttribute("data-state", "closed", { timeout: 25_000 });
  // A change takes up to one 5 s check to notice, then the open ring shows for 2.2 s.
  await expect(stage(page).locator(".tag strong")).toHaveText(homes, { timeout: 15_000 });
}
export async function tenant(context: BrowserContext, id: Id, home: string, session: string) {
  const page = await context.newPage();
  await page.goto(`${URLS[id]}/?demo=${session}&as=${home}`);
  return page;
}
/** Every request a page makes to a landlord, from any frame or window. */
export function landlordTraffic(context: BrowserContext) {
  const seen: { url: string; body: string }[] = [];
  context.on("request", (r) => { if (isLandlord(r.url())) seen.push({ url: r.url(), body: r.postData() ?? "" }); });
  return seen;
}
export async function sendProposal(page: Page, id: Id, button: RegExp) {
  const popup = page.waitForEvent("popup");
  await page.locator(".proposal").getByRole("button", { name: `Open ${NAMES[id]}` }).click();
  const w = await popup;
  await w.getByRole("button", { name: button }).click();
}
