import type { Home, Needs } from "@full-circle/core";

export const AREAS = ["Eastfield", "Harbourside", "Northgate", "Westhill"];
const FLOORS = ["ground floor", "first floor", "second floor", "third floor"];

export const floorWords = (floor: number) => FLOORS[floor] ?? `floor ${floor}`;
export const bedroomWords = (n: number) => (n === 0 ? "studio" : `${n} bedroom${n === 1 ? "" : "s"}`);
export const homeWords = (h: Home) =>
  `${bedroomWords(h.bedrooms)}, ${floorWords(h.floor)}, ${h.area}${h.stepFree ? ", step-free" : ""}`;

export function needsWords(n: Needs): string {
  const beds = n.minBedrooms === n.maxBedrooms ? bedroomWords(n.minBedrooms) : `${n.minBedrooms} to ${n.maxBedrooms} bedrooms`;
  const floor = n.maxFloor === null ? "any floor" : n.maxFloor === 0 ? "ground floor only" : `up to the ${floorWords(n.maxFloor)}`;
  return `${beds}, ${floor}, in ${n.areas.join(" or ")}${n.stepFree ? ", step-free" : ""}`;
}
