import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findRings, fits, homeSchema, needsSchema, relax, type Home, type Needs } from "../src/index.ts";

type Household = { name: string; visitor?: boolean; home: Home; needs: Needs | null };
const load = (id: string): Household[] =>
  JSON.parse(readFileSync(new URL(`../../../landlords/${id}.json`, import.meta.url), "utf8")).households;
const amaraNeeds: Needs = { areas: ["Eastfield"], minBedrooms: 2, maxBedrooms: 2, maxFloor: 0, stepFree: false };
const amara = { ...load("northgate").find((h) => h.visitor)!, needs: amaraNeeds };

function rings(landlords: string[], without: string[] = []) {
  const people = [amara, ...landlords.flatMap(load).filter((h) => !h.visitor && !without.includes(h.name))];
  const edges = new Map(
    people.map((p) => [p.home.id, new Set(people.filter((q) => q !== p && fits(q.home, p.needs!)).map((q) => q.home.id))]),
  );
  const names = new Map(people.map((p) => [p.home.id, p.name]));
  return { edges, people, found: findRings(edges, amara.home.id).map((r) => r.map((id) => names.get(id))) };
}
const all = ["northgate", "eastfield", "harbour", "millbrook"];

describe("the demo story", () => {
  it("uses valid homes and needs with unique ids", () => {
    const people = all.flatMap(load);
    for (const p of people) {
      homeSchema.parse(p.home);
      if (p.needs) needsSchema.parse(p.needs);
    }
    expect(new Set(people.map((p) => p.home.id)).size).toBe(people.length);
  });
  it("has no direct swap between any two households", () => {
    const { edges } = rings(all);
    for (const [a, to] of edges) for (const b of to) expect(edges.get(b)!.has(a), `${a} and ${b}`).toBe(false);
  });
  it("finds nothing with Eastfield alone", () => expect(rings(["eastfield"]).found).toEqual([]));
  it("closes through Ben once Harbour joins, with a longer ring as the next best", () =>
    expect(rings(["eastfield", "harbour"]).found).toEqual([
      ["Amara", "Ben", "The Chens"],
      ["Amara", "Ben", "Grace", "Eli"],
    ]));
  it("breaks when Ben withdraws", () => expect(rings(["eastfield", "harbour"], ["Ben"]).found).toEqual([]));
  it("closes again through Dana", () =>
    expect(rings(["eastfield", "harbour", "millbrook"], ["Ben"]).found).toEqual([["Amara", "Dana", "The Chens"]]));
  it("names the need that rules out the most homes", () => {
    const homes = load("harbour").map((h) => h.home);
    expect(relax({ ...amaraNeeds, areas: ["Harbourside"] }, homes)).toEqual([
      { need: "bedrooms", adds: 1 },
      { need: "floor", adds: 1 },
    ]);
  });
});
