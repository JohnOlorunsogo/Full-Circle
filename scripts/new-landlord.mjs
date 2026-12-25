// Adds a landlord whose site this repo builds, with two made-up households to edit.
//   npm run landlord:new -- <id> "<Name>" <PREFIX> "<#color>" "<Area>"
import { existsSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { LANDLORDS_DIR, SITES_FILE, readLandlords, readSites } from "./landlords.mjs";

const [id, name, prefix, color, area] = process.argv.slice(2);
if (!area) {
  console.error('Usage: npm run landlord:new -- <id> "<Name>" <PREFIX> "<#color>" "<Area>"\nExample: npm run landlord:new -- riverside "Riverside Homes" RIV "#7a2048" "Riverside"');
  process.exit(1);
}
const file = path.join(LANDLORDS_DIR, `${id}.json`);
if (!/^[a-z0-9]+$/.test(id)) throw new Error("The id can use only lowercase letters and digits.");
if (existsSync(file)) throw new Error(`landlords/${id}.json already exists.`);

const before = readSites();
const { areas } = readLandlords(before.local);
const sites = structuredClone(before);
const port = Math.max(...Object.values(sites.local).map((u) => Number(new URL(u).port))) + 1;
sites.local[id] = `http://localhost:${port}`;
// Same account as the other live sites, if there are any.
const live = sites.live["full-circle"]?.match(/^https:\/\/full-circle\.(.+\.workers\.dev)$/);
if (live) sites.live[id] = `https://${id}-swaps.${live[1]}`;

const elsewhere = areas.find((a) => a !== area) ?? area;
const landlord = {
  id, name, prefix, color, building: "tower", blurb: `Homes in ${area}, and the people who look after them.`,
  households: [
    { name: "Sam", home: { id: `${prefix}-101`, area, bedrooms: 2, floor: 0, stepFree: true }, needs: { areas: [elsewhere], minBedrooms: 2, maxBedrooms: 3, maxFloor: null, stepFree: false } },
    { name: "Noor", home: { id: `${prefix}-204`, area, bedrooms: 3, floor: 2, stepFree: false }, needs: { areas: [area, elsewhere], minBedrooms: 1, maxBedrooms: 2, maxFloor: 1, stepFree: false } },
  ],
};
const save = (target, data) => writeFileSync(target, `${JSON.stringify(data, null, 2)}\n`);
save(file, landlord);
save(SITES_FILE, sites);
try {
  readLandlords(sites.local);
} catch (error) {
  // Leave nothing half-added.
  rmSync(file);
  save(SITES_FILE, before);
  throw error;
}
console.log(`Added landlords/${id}.json, at ${sites.local[id]}.\nEdit its households, then run: npm run dev`);
