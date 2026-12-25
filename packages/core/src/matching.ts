import type { Home, Needs } from "./schemas.ts";

/** Each need, tested on its own, so the page can say which one rules a home out. */
export type NeedName = "area" | "bedrooms" | "floor" | "stepFree";
const tests: Record<NeedName, (home: Home, needs: Needs) => boolean> = {
  area: (home, needs) => needs.areas.includes(home.area),
  bedrooms: (home, needs) => home.bedrooms >= needs.minBedrooms && home.bedrooms <= needs.maxBedrooms,
  floor: (home, needs) => needs.maxFloor === null || home.floor <= needs.maxFloor,
  stepFree: (home, needs) => !needs.stepFree || home.stepFree,
};
export const needNames = Object.keys(tests) as NeedName[];

/** The needs this home does not meet. */
export function misses(home: Home, needs: Needs): NeedName[] {
  return needNames.filter((name) => !tests[name](home, needs));
}

export function fits(home: Home, needs: Needs): boolean {
  return misses(home, needs).length === 0;
}

/**
 * For each need, how many homes would fit if only that need were dropped. Most first,
 * and only needs that would add a home.
 */
export function relax(needs: Needs, homes: Home[]): { need: NeedName; adds: number }[] {
  const only = homes.map((home) => misses(home, needs)).filter((missed) => missed.length === 1);
  return needNames
    .map((need) => ({ need, adds: only.filter(([missed]) => missed === need).length }))
    .filter((r) => r.adds > 0)
    .sort((a, b) => b.adds - a.adds);
}
