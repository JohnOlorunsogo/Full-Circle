// Reads and checks every file in /landlords. There are two kinds:
// - built here: has "households" (made-up demo data), and this repo builds its site
// - already has a site: has "site" and "network", and runs its own systems
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { area, homeSchema, needsSchema } from "../packages/core/src/index.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
export const SITES_FILE = path.join(ROOT, "config/sites.json");
export const LANDLORDS_DIR = path.join(ROOT, "landlords");
export const readSites = () => JSON.parse(readFileSync(SITES_FILE, "utf8"));

/** White text sits on this color, so it needs a contrast of at least 4.5 to 1. */
function contrastWithWhite(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}
/** The landlord's color, lightened until it reads clearly on the dark pages. */
export function litColor(hex) {
  let mix = hex;
  for (let share = 0; share <= 1 && contrastWithWhite(mix) > 1.95; share += 0.02) {
    mix = `#${[1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16);
      // Brighten first, which keeps the hue, then add white.
      const bright = Math.min(255, c * (1 + share * 2.2));
      return Math.round(bright + (255 - bright) * share).toString(16).padStart(2, "0");
    }).join("")}`;
  }
  return mix;
}
const color = z.string().regex(/^#[0-9a-f]{6}$/i, "Use a color such as #2d6a4f.")
  .refine((c) => contrastWithWhite(c) >= 4.5, "This color is too light for white text. Pick a darker one.");
/** A bare https origin, or a local address for testing. */
const origin = z.string().refine((s) => {
  const url = URL.canParse(s) ? new URL(s) : null;
  return url !== null && url.origin === s && (url.protocol === "https:" || url.hostname === "localhost");
}, "Give only the https address, with no path or final slash.");

const shared = {
  id: z.string().regex(/^[a-z][a-z0-9]{2,19}$/, "Use 3 to 20 lowercase letters or digits, starting with a letter."),
  name: z.string().min(2).max(40).regex(/^[\p{L}\p{N} .,'’&()-]+$/u, "Use letters, digits, spaces and simple punctuation."),
  prefix: z.string().regex(/^[A-Z]{3}$/, "Use three capital letters."),
  color,
  /** What its homes look like. Drawn by packages/ui/src/Building.tsx. */
  building: z.enum(["tower", "terrace", "wharf", "court"]).default("tower"),
};
const builtHere = z.strictObject({
  ...shared,
  blurb: z.string().min(1).max(160).regex(/^[^<>"{}]*$/, "Leave out quotes, brackets and braces."),
  households: z.array(z.strictObject({
    name: z.string().min(1).max(40), visitor: z.boolean().optional(), home: homeSchema, needs: needsSchema.nullable(),
  })).min(1).max(40),
});
const ownSite = z.strictObject({
  ...shared, site: origin, network: z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/i, "Give the network's name, not its address."), areas: z.array(area).min(1),
});

export function readLandlords(sites) {
  const problems = [];
  const landlords = [];
  for (const file of readdirSync(LANDLORDS_DIR).filter((f) => f.endsWith(".json")).sort()) {
    let data;
    try {
      data = JSON.parse(readFileSync(path.join(LANDLORDS_DIR, file), "utf8"));
    } catch (error) {
      problems.push(`${file}: ${error.message}`);
      continue;
    }
    const parsed = ("site" in data ? ownSite : builtHere).safeParse(data);
    if (!parsed.success) {
      problems.push(...parsed.error.issues.map((i) => `${file}: ${i.path.join(".") || "file"}: ${i.message}`));
      continue;
    }
    const l = parsed.data;
    if (`${l.id}.json` !== file) problems.push(`${file}: the id is "${l.id}", so name the file ${l.id}.json.`);
    for (const h of l.households ?? []) {
      if (!h.home.id.startsWith(`${l.prefix}-`)) problems.push(`${file}: home ${h.home.id} must start with ${l.prefix}-.`);
      if (!h.visitor && !h.needs) problems.push(`${file}: ${h.home.id} has no needs, so nothing could match it.`);
    }
    if (l.households && !sites[l.id]) problems.push(`config/sites.json has no address for ${l.id}.`);
    landlords.push(l.site ? { ...l, url: l.site } : { ...l, url: sites[l.id], network: `${l.id}_swap_desk` });
  }
  const repeated = (what, values) => {
    const seen = new Set();
    for (const v of values) seen.has(v) ? problems.push(`Two landlords use the ${what} ${v}.`) : seen.add(v);
  };
  repeated("id", landlords.map((l) => l.id));
  repeated("prefix", landlords.map((l) => l.prefix));
  repeated("address", landlords.map((l) => l.url).filter(Boolean));
  const households = landlords.flatMap((l) => l.households ?? []);
  repeated("home", households.map((h) => h.home.id));
  if (problems.length === 0 && households.filter((h) => h.visitor).length !== 1) problems.push("Exactly one household must be the visitor.");
  if (problems.length > 0) throw new Error(`Fix the landlord files:\n${problems.map((p) => `- ${p}`).join("\n")}`);

  const order = Object.keys(sites);
  const rank = (l) => (l.site ? order.length : order.indexOf(l.id));
  landlords.sort((a, b) => rank(a) - rank(b));
  // What visitors can choose from: everywhere a landlord has a home.
  const areas = [...new Set(landlords.flatMap((l) => l.areas ?? l.households.map((h) => h.home.area)))].sort();
  return { landlords, areas };
}
