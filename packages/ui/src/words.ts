import type { Home, Needs } from "@full-circle/core";

const FLOORS = ["ground floor", "first floor", "second floor", "third floor"];

export const floorWords = (floor: number) => FLOORS[floor] ?? `floor ${floor}`;
export const bedroomWords = (n: number) => (n === 0 ? "studio" : `${n} bedroom${n === 1 ? "" : "s"}`);
export const homeWords = (h: Home) =>
  `${bedroomWords(h.bedrooms)}, ${floorWords(h.floor)}, ${h.area}${h.stepFree ? ", step-free" : ""}`;

/** One size, or a range such as "1 to 3 bedrooms". */
export const sizeWords = ({ minBedrooms: min, maxBedrooms: max }: Pick<Needs, "minBedrooms" | "maxBedrooms">) =>
  min === max ? (min === 0 ? "a studio" : bedroomWords(min)) : `${min === 0 ? "studio" : min} to ${bedroomWords(max)}`;

export function needsWords(n: Needs): string {
  const floor = n.maxFloor === null ? "any floor" : n.maxFloor === 0 ? "ground floor only" : `up to the ${floorWords(n.maxFloor)}`;
  return `${sizeWords(n)}, ${floor}, in ${n.areas.join(" or ")}${n.stepFree ? ", step-free" : ""}`;
}
