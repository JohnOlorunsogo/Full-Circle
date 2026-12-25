// Takes every picture used in the README, on GitHub and in shared links. Run "npm run dev" first.
//   node scripts/pictures.mjs                 all of them
//   node scripts/pictures.mjs banner film     only these
// The film also needs img2webp, from Google's WebP tools.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "@playwright/test";
import { newSessionCode } from "../packages/core/src/index.ts";
import { litColor, readLandlords, readSites } from "./landlords.mjs";

const root = path.resolve(import.meta.dirname, "..");
const docs = path.join(root, "docs/images");
const urls = readSites().local;
const LOOKS = ["night", "day"];
const EASTFIELD = "Eastfield Council", HARBOUR = "Harbour Housing", MILLBROOK = "Millbrook Trust";

/** Leaves only the name, the headline and the ring. */
const poster = ({ height, margin, headline, top, column, stage, name }) => `
  .top nav, .top button, .steps > :not(.intro), .result, .notice, .demo-guide, .band, .assistant { display: none !important; }
  body { height: ${height}px; overflow: hidden; }
  .top { padding: ${margin} ${margin} 0; } .wordmark { font-size: ${name}; } .wordmark svg { width: 1.25em; height: 1.25em; }
  main { grid-template-columns: ${column} 1fr; padding: 0 1.5rem 0 ${margin}; gap: 0; }
  .sky::before { content: ""; position: absolute; z-index: 1; inset: 0 42% 0 0; background: linear-gradient(90deg, var(--veil), color-mix(in srgb, var(--veil) 78%, transparent) 45%, transparent); }
  .steps { padding-top: ${top}; } .intro h1 { font-size: ${headline} !important; }
  .stage { height: ${height}px; min-height: 0; padding: ${stage}; }`;

const ask = async (page, name) => {
  await page.evaluate((n) => document.querySelector(`button[aria-label="Ask ${n}"]`).click(), name);
  await page.evaluate(() => document.querySelector(".consent .actions button").click());
  await page.locator(".landlords li", { hasText: name }).filter({ hasText: "open to swaps" }).waitFor({ state: "attached" });
};
const state = (page, is) => page.locator(`.stage[data-state="${is}"]`).waitFor({ timeout: 20_000 });

async function open(browser, look, size, scale = 1) {
  const page = await browser.newPage({ viewport: size, deviceScaleFactor: scale });
  const session = newSessionCode();
  await page.goto(`${urls["full-circle"]}/?demo=${session}&look=${look}`);
  await page.getByRole("button", { name: "Save what I need" }).click();
  return { page, session };
}

/** A PNG picture, or a much smaller WebP one. Chrome does the converting. */
async function save(page, file, options = {}) {
  mkdirSync(path.dirname(file), { recursive: true });
  const png = await page.screenshot(options);
  if (file.endsWith(".png")) return writeFileSync(file, png);
  const blank = await page.context().browser().newPage();
  const webp = await blank.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
    canvas.getContext("2d").drawImage(image, 0, 0);
    return canvas.toDataURL("image/webp", 0.9).split(",")[1];
  }, png.toString("base64"));
  await blank.close();
  writeFileSync(file, Buffer.from(webp, "base64"));
}

/** The closed ring, with everyone part of the way round. */
async function ringPoster(browser, file, look, size, scale, css) {
  const { page } = await open(browser, look, size, scale);
  for (const name of [EASTFIELD, HARBOUR]) await ask(page, name);
  await state(page, "closed");
  await page.addStyleTag({ content: poster({ height: size.height, ...css }) });
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(3500);
  await page.evaluate(() => document.querySelector(".watch").click());
  await page.waitForTimeout(1500);
  await save(page, file);
  await page.close();
}

/** Amara's story, as a short silent film: a ring closes, breaks and closes again. */
async function film(browser) {
  const size = { width: 1120, height: 580 };
  const { page, session } = await open(browser, "night", size);
  await page.addStyleTag({ content: `${poster({ height: size.height, margin: "2.5rem", headline: "1rem", top: "0", column: "23rem", stage: "1rem 0 1.5rem", name: "1.6rem" })}
    .intro { visibility: hidden; }
    .result { display: block !important; position: fixed; left: 2.5rem; top: 10.5rem; width: 21.5rem; padding: 0; background: none !important; border: 0; box-shadow: none; backdrop-filter: none; }
    .result > :not(.result-top), .result .actions, .result details { display: none !important; }
    .result-top > p { font-size: 1.3rem; line-height: 1.4; color: var(--ink); } .result-top strong { font-size: 2.6rem; line-height: 1.05; margin-bottom: 0.9rem; letter-spacing: -0.03em; }` });
  await page.evaluate(() => scrollTo(0, 0));
  await ask(page, EASTFIELD);
  await page.waitForTimeout(3000);

  // The city only sends a frame when something moves, so start from a still.
  const frames = [{ data: (await page.screenshot()).toString("base64"), at: 0 }], cuts = [];
  const cdp = await page.context().newCDPSession(page);
  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    frames.push({ data, at: metadata.timestamp });
    void cdp.send("Page.screencastFrameAck", { sessionId });
  });
  const now = () => Date.now() / 1000;
  /** Keeps only what happens between here and `seconds` later. */
  const keep = async (seconds) => { const from = now(); await page.waitForTimeout(seconds * 1000); cuts.push([from, now()]); };
  await cdp.send("Page.startScreencast", { format: "png", everyNthFrame: 2 });
  await page.waitForTimeout(300);
  await keep(1.8);
  await ask(page, HARBOUR);
  await state(page, "closed");
  await keep(6.2);
  const ben = await browser.newPage();
  await ben.goto(`${urls.eastfield}/?demo=${session}&as=EAS-212`);
  await ben.getByRole("button", { name: "Withdraw my home" }).click();
  await ben.getByRole("heading", { name: "You're not open to swaps" }).waitFor();
  await ben.close();
  await page.bringToFront();
  await state(page, "broken");
  await keep(3.2);
  await ask(page, MILLBROOK);
  await state(page, "closed");
  await keep(6.8);
  await cdp.send("Page.stopScreencast");
  await page.close();

  const FPS = 14;
  const folder = mkdtempSync(path.join(tmpdir(), "full-circle-film-"));
  try {
    const files = cuts.flatMap(([from, to]) => Array.from({ length: Math.floor((to - from) * FPS) }, (_, i) => frames.findLast((f) => f.at <= from + i / FPS)))
      .map((frame, i) => { const f = path.join(folder, `${String(i).padStart(4, "0")}.png`); writeFileSync(f, Buffer.from(frame.data, "base64")); return f; });
    execFileSync("img2webp", ["-loop", "0", "-lossy", "-q", "82", "-m", "4", "-kmin", "8", "-kmax", "24", "-d", String(Math.round(1000 / FPS)), ...files, "-o", path.join(docs, "story.webp")], { stdio: "ignore" });
  } finally {
    rmSync(folder, { recursive: true });
  }
}

/** The diagram of who asks whom. */
async function howItWorks(browser, look) {
  const font = (name, file) => `@font-face { font-family: "${name}"; font-weight: 300 800; src: url(data:font/woff2;base64,${readFileSync(path.join(root, "node_modules/@fontsource-variable", file)).toString("base64")}); }`;
  const fonts = font("Display", "funnel-display/files/funnel-display-latin-wght-normal.woff2") + font("Sans", "funnel-sans/files/funnel-sans-latin-wght-normal.woff2");
  const landlords = readLandlords(urls).landlords.map((l) => ({ name: l.name, tone: l.color, hue: look === "day" ? l.color : litColor(l.color) }));
  const page = await browser.newPage({ viewport: { width: 1280, height: 400 }, deviceScaleFactor: 2 });
  await page.setContent(readFileSync(path.join(import.meta.dirname, "how-it-works.html"), "utf8").replace("/* fonts */", fonts));
  await page.evaluate(({ landlords, look }) => {
    document.documentElement.dataset.look = look;
    document.querySelector("#lords").innerHTML = landlords.map((l, n) => `<article class="lord" style="--tone:${l.tone};--hue:${l.hue}">
      <div class="block">${Array.from({ length: 12 }, (_, i) => `<i class="${[7, 4, 9, 2][n % 4] === i || [8, 5, 10, 2][n % 4] === i ? "lit" : ""}"></i>`).join("")}</div>
      <div><h3>${l.name}</h3><p>Own site, own records,<br>own agent</p></div></article>`).join("");
    document.querySelector("#links").innerHTML = landlords.map((l, n) => `<svg viewBox="0 0 370 112" preserveAspectRatio="none">
      ${n === 0 ? `<text x="185" y="26" fill="var(--ink)">Basic facts about homes</text><text x="185" y="101" fill="${l.hue}">Its homes, and which ones fit</text>` : ""}
      <g fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        <path stroke="var(--out)" d="M16 44H350M340 35l11 9-11 9"/><path stroke="${l.hue}" d="M354 70H20M30 61l-11 9 11 9"/></g></svg>`).join("");
  }, { landlords, look });
  await page.evaluate(() => document.fonts.ready);
  await save(page, path.join(docs, `how-it-works-${look}.webp`), { fullPage: true, omitBackground: true });
  await page.close();
}

/** The homes on each landlord's own site. */
async function landlordSite(browser, id) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(`${urls[id]}/?demo=${newSessionCode()}&look=night`);
  await page.waitForTimeout(4000);
  // Only the homes, so they still read as a small picture.
  await page.addStyleTag({ content: ".intro, .top { visibility: hidden; }" });
  await save(page, path.join(docs, `site-${id}.webp`), { clip: { x: 240, y: 250, width: 800, height: 470 } });
  await page.close();
}

const PICTURES = {
  /** Shows when someone shares the link. */
  preview: (b) => [ringPoster(b, path.join(root, "apps/full-circle/public/preview.png"), "night", { width: 1200, height: 630 }, 1, { margin: "3rem", headline: "2.9rem", top: "10rem", column: "25rem", stage: "1.25rem 0", name: "1.7rem" })],
  /** GitHub shows this when someone shares the repo. Upload it in the repo's settings. */
  social: (b) => [ringPoster(b, path.join(docs, "social.png"), "night", { width: 1280, height: 640 }, 1, { margin: "3.4rem", headline: "3.2rem", top: "10rem", column: "27rem", stage: "1.25rem 0", name: "1.9rem" })],
  banner: (b) => LOOKS.map((look) => ringPoster(b, path.join(docs, `banner-${look}.webp`), look, { width: 1280, height: 560 }, 2, { margin: "3.4rem", headline: "3.2rem", top: "10.6rem", column: "27rem", stage: "0.75rem 0 1.5rem", name: "1.9rem" })),
  film: (b) => [film(b)],
  diagram: (b) => LOOKS.map((look) => howItWorks(b, look)),
  landlords: (b) => ["northgate", "eastfield", "harbour", "millbrook"].map((id) => landlordSite(b, id)),
};

const wanted = process.argv.slice(2);
const unknown = wanted.filter((name) => !(name in PICTURES));
if (unknown.length > 0) throw new Error(`No picture called ${unknown.join(", ")}. Choose from ${Object.keys(PICTURES).join(", ")}.`);
const browser = await chromium.launch({ channel: "chrome" });
try {
  // One kind at a time, so the city always draws smoothly.
  for (const name of wanted.length > 0 ? wanted : Object.keys(PICTURES)) {
    await Promise.all(PICTURES[name](browser));
    console.log(`Took ${name}`);
  }
} finally {
  await browser.close();
}
