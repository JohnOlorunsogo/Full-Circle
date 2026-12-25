// Checks that a landlord's site can join Full Circle, by asking it questions in a real browser.
//   npm run landlord:check -- <landlord address> [--from <Full Circle address>]
// It never confirms a swap, so it changes nothing. It needs Google Chrome.
import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { z } from "zod";
import { answer, homeId, homeSchema, newSessionCode } from "../packages/core/src/index.ts";
import { readSites } from "./landlords.mjs";

const args = process.argv.slice(2);
const at = args.indexOf("--from");
const given = at === -1 ? null : args.splice(at, 2)[1];
if (!args[0] || !URL.canParse(args[0])) {
  console.error("Usage: npm run landlord:check -- <landlord address> [--from <Full Circle address>]");
  process.exit(1);
}
const site = new URL(args[0]).origin;
const sites = readSites();
const from = new URL(given ?? (site.startsWith("https:") ? sites.live["full-circle"] : sites.local["full-circle"])).origin;
const STRANGER = "https://stranger.example";
const runtime = path.resolve(import.meta.dirname, "../vendor/agentic-web/skills/agentify-website/runtime");

let failed = false;
async function check(what, run) {
  try {
    const note = await run();
    console.log(`PASS  ${what}${note ? `: ${note}` : ""}`);
    return true;
  } catch (error) {
    failed = true;
    const why = error instanceof z.ZodError ? error.issues.map((i) => `${i.path.join(".") || "reply"}: ${i.message}`).join("; ") : error.message.split("\n")[0].replace(/^page\.evaluate: (Error: )?/, "");
    console.log(`FAIL  ${what}: ${why}`);
    return false;
  }
}
const must = (ok, why) => { if (!ok) throw new Error(why); };

// Chrome stops the stand-in pages below from reaching a site on this computer, so lift that rule for local sites only.
const local = new URL(site).hostname === "localhost";
const browser = await chromium.launch({ channel: "chrome", args: local ? ["--disable-features=LocalNetworkAccessChecks"] : [] });
/** A blank page that the browser treats as `origin`, holding the runtime's own bridge client. */
async function pageAt(origin) {
  const page = await browser.newPage();
  await page.route(`${origin}/**`, (route) => {
    const file = new URL(route.request().url()).pathname.match(/^\/kit-check\/([\w-]+\.js)$/)?.[1];
    return file
      ? route.fulfill({ contentType: "text/javascript", body: readFileSync(path.join(runtime, file)) })
      : route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Landlord check</title>" });
  });
  await page.goto(`${origin}/kit-check/`);
  return page;
}
/** Opens the hidden bridge and sends one message, as Full Circle does. */
const ask = (page, type, payload = {}) => page.evaluate(async ({ url, type, payload }) => {
  const { ActionBridgeClient } = await import("/kit-check/action-transport.js");
  const client = new ActionBridgeClient(url, "Landlord check");
  try {
    await client.connect();
    return await client.request(type, payload);
  } finally {
    client.dispose();
  }
}, { url: bridge, type, payload });
const execute = (page, name, input) => ask(page, "execute", { name, args: input, requestId: crypto.randomUUID(), slyData: {} });

const session = newSessionCode();
const READS = ["list_homes", "check_fits", "get_proposal_status"];
let bridge, homes = [];
try {
  console.log(`Checking ${site}, called from ${from}\n`);
  let ok = await check("Publishes agent-manifest.json that other sites can read", async () => {
    const reply = await fetch(`${site}/agent-manifest.json`, { headers: { Origin: from }, signal: AbortSignal.timeout(15_000) });
    must(reply.ok, `it answered ${reply.status}`);
    must(["*", from].includes(reply.headers.get("access-control-allow-origin")), "Access-Control-Allow-Origin is missing");
    const manifest = await reply.json();
    must(manifest.actions?.bridge, "it has no actions.bridge");
    bridge = new URL("bridge/action-bridge.html", `${site}/`).href;
    must(new URL(manifest.actions.bridge, `${site}/`).href === bridge, "actions.bridge must be ./bridge/action-bridge.html");
    return `network ${manifest.networks?.[0]?.name}`;
  });
  const friend = await pageAt(from);
  const stranger = await pageAt(STRANGER);
  // Without a working bridge, every "refuses" check below would pass for the wrong reason.
  ok &&= await check("Offers the four shared actions to Full Circle", async () => {
      const catalog = await ask(friend, "catalog");
      const effects = new Map(catalog.map((a) => [a.name, a.effect]));
      for (const name of READS) must(effects.get(name) === "read", `${name} is missing, or isn't a read`);
      must(effects.get("propose_ring") === "irreversible", "propose_ring is missing, or isn't marked irreversible");
  });
  if (ok) {
    await check("Offers nothing to an unknown site", async () => {
      const catalog = await ask(stranger, "catalog").catch(() => []);
      must(catalog.length === 0, `it offered ${catalog.map((a) => a.name).join(", ")}`);
      must(!(await execute(stranger, "list_homes", { session }).then(() => true, () => false)), "it answered list_homes");
    });
    await check("list_homes shares only the five agreed facts", async () => {
      const reply = z.strictObject({ homes: z.array(homeSchema).max(40) }).parse(await execute(friend, "list_homes", { session }));
      homes = reply.homes;
      must(new Set(homes.map((h) => h.id)).size === homes.length, "a home appears twice");
      must(new Set(homes.map((h) => h.id.slice(0, 3))).size <= 1, "its homes use more than one prefix");
      return homes.length === 0 ? "no homes open at the moment" : `${homes.length} homes, prefix ${homes[0].id.slice(0, 3)}`;
    });
    await check("check_fits answers only for its own homes, and never says why", async () => {
      const own = new Set(homes.map((h) => h.id));
      const probes = [...new Set(homes.map((h) => h.area)), "Eastfield"].slice(0, 5)
        .flatMap((area, a) => [0, 1, 2, 3, 4].map((bedrooms) => ({ id: `ZZZ-${a}${bedrooms}0`, area, bedrooms, floor: 0, stepFree: true })));
      const sent = new Set(probes.map((p) => p.id));
      const reply = z.strictObject({ answers: z.array(z.strictObject({ home: homeId, fits: z.array(homeId) })) })
        .parse(await execute(friend, "check_fits", { session, homes: probes }));
      must(reply.answers.every((a) => own.has(a.home)), "it answered for a home it doesn't list");
      must(reply.answers.length === own.size, "it must answer once for each home it lists, even when nothing fits");
      must(reply.answers.every((a) => a.fits.every((id) => sent.has(id))), "it named a home that wasn't in the question");
    });
    await check("get_proposal_status says when it doesn't know a proposal", async () => {
      const reply = z.strictObject({ known: z.boolean(), households: z.array(z.strictObject({ home: homeId, answer })), expiresAt: z.string().nullable() })
        .parse(await execute(friend, "get_proposal_status", { session, proposal: crypto.randomUUID() }));
      must(!reply.known && reply.households.length === 0, "it claimed to know a proposal nobody sent");
    });
    await check("Refuses more than 40 homes in one question", async () => {
      const many = Array.from({ length: 41 }, (_, i) => ({ id: `ZZZ-${100 + i}`, area: "Eastfield", bedrooms: 2, floor: 0, stepFree: true }));
      must(!(await execute(friend, "check_fits", { session, homes: many }).then(() => true, () => false)), "it answered");
    });
    await check("Refuses a proposal that isn't confirmed in its own window", async () => {
      const to = homes[0] ?? { id: "ZZZ-100", area: "Eastfield", bedrooms: 2, floor: 0, stepFree: true };
      const other = { ...to, id: "ZZZ-200" };
      const moves = [{ from: to.id, to: other }, { from: other.id, to }];
      const taken = await execute(friend, "propose_ring", { session, proposal: crypto.randomUUID(), moves }).then((r) => r?.ok === true, () => false);
      must(!taken, "it accepted a proposal in a hidden frame");
    });
  }
} finally {
  await browser.close();
}
console.log(failed ? "\nNot ready to join yet. Fix each FAIL line above." : "\nReady to join Full Circle.");
process.exitCode = failed ? 1 : 0;
