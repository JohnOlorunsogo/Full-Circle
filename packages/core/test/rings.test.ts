import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { findRings, fits, isClosedRing, misses, proposeRequest, type Home, type Needs } from "../src/index.ts";

const ids = ["A", "B", "C", "D", "E", "F"];
const graph = fc
  .array(fc.tuple(fc.constantFrom(...ids), fc.constantFrom(...ids)), { maxLength: 30 })
  .map((pairs) => new Map(ids.map((id) => [id, new Set(pairs.filter(([a, b]) => a === id && b !== id).map(([, b]) => b))])));

describe("findRings", () => {
  it("returns only closed rings of 2 to 4 distinct homes through the visitor", () =>
    fc.assert(
      fc.property(graph, (edges) => {
        for (const ring of findRings(edges, "A")) {
          expect(ring[0]).toBe("A");
          expect(ring.length).toBeGreaterThanOrEqual(2);
          expect(ring.length).toBeLessThanOrEqual(4);
          expect(new Set(ring).size).toBe(ring.length);
          ring.forEach((id, i) => expect(edges.get(id)!.has(ring[(i + 1) % ring.length]!)).toBe(true));
        }
      }),
    ));
  it("misses no ring, compared with trying every order", () =>
    fc.assert(
      fc.property(graph, (edges) => {
        const orders = (n: number, path: string[]): string[][] =>
          path.length === n ? [path] : ids.filter((i) => !path.includes(i)).flatMap((i) => orders(n, [...path, i]));
        const brute = [2, 3, 4].flatMap((n) =>
          orders(n, ["A"]).filter((r) => r.every((id, i) => edges.get(id)!.has(r[(i + 1) % n]!))),
        );
        expect(findRings(edges, "A").map((r) => r.join()).sort()).toEqual(brute.map((r) => r.join()).sort());
      }),
    ));
  it("puts shorter rings first", () => {
    const lengths = findRings(new Map([["A", new Set(["B"])], ["B", new Set(["C", "A"])], ["C", new Set(["A"])]]), "A");
    expect(lengths.map((r) => r.length)).toEqual([2, 3]);
  });
});

const home: Home = { id: "EAS-212", area: "Eastfield", bedrooms: 2, floor: 0, stepFree: false };
const needs: Needs = { areas: ["Eastfield"], minBedrooms: 2, maxBedrooms: 2, maxFloor: 0, stepFree: false };
describe("fits", () => {
  it("accepts a home at every limit", () => expect(fits(home, needs)).toBe(true));
  it.each([
    [{ area: "Northgate" }, "area"],
    [{ bedrooms: 1 }, "bedrooms"],
    [{ bedrooms: 3 }, "bedrooms"],
    [{ floor: 1 }, "floor"],
  ])("rejects %o", (change, need) => expect(misses({ ...home, ...change }, needs)).toEqual([need]));
  it("checks step-free only when it is needed", () => {
    expect(misses(home, { ...needs, stepFree: true })).toEqual(["stepFree"]);
    expect(fits({ ...home, stepFree: true }, { ...needs, stepFree: true })).toBe(true);
  });
});

describe("proposals", () => {
  const b = { ...home, id: "HAR-118" };
  it("needs a closed ring", () => {
    expect(isClosedRing([{ from: "EAS-212", to: b }, { from: "HAR-118", to: home }])).toBe(true);
    expect(isClosedRing([{ from: "EAS-212", to: b }, { from: "HAR-118", to: b }])).toBe(false);
  });
  it("refuses extra fields, so nothing private can ride along", () => {
    const ok = { session: "ABCDEFGHJK", proposal: crypto.randomUUID(), moves: [{ from: "EAS-212", to: b }, { from: "HAR-118", to: home }] };
    expect(proposeRequest.safeParse(ok).success).toBe(true);
    expect(proposeRequest.safeParse({ ...ok, reason: "stairs" }).success).toBe(false);
  });
});
