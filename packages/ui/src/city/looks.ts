import { Color, Vector3 } from "three";

export type LookName = "night" | "day";

const colors = (c: Record<string, string>) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, new Color(v)]));

/** Everything that differs between night and day. Any mix of the two can be drawn, so the city can turn from one to the other. */
const night = {
  sunAt: new Vector3(-24, 30, 14),
  color: colors({
    zenith: "#050a24", upper: "#13235f", low: "#8a5a7c", haze: "#46407a", ground: "#0d1538", block: "#2a3563", window: "#070c22", windowLit: "#a9c2ff",
    sun: "#b9c8ff", above: "#8594d6", below: "#2a2f58", ring: "#222d5f", edge: "#dfe8ff", leaf: "#2c7f78", glass: "#101a40", homeLight: "#ffb347",
  }),
  n: { near: -6, far: 40, windowAmount: 0.8, litShare: 0.12, shade: 0.45, sun: 2, fill: 1.15, reflect: 0.5, exposure: 1.12, bloom: 0.4, homeLight: 2.7, homeGlow: 0.34, track: 2.3, edge: 0.75, stars: 1, shine: 0.5 },
};
const day: typeof night = {
  sunAt: new Vector3(-22, 34, 16),
  color: colors({
    zenith: "#2f86f3", upper: "#7dbbff", low: "#d9ebff", haze: "#e8f2ff", ground: "#e6edf6", block: "#ffffff", window: "#9dbbdb", windowLit: "#ffd9a0",
    sun: "#fff3df", above: "#dcecff", below: "#c9d3df", ring: "#ffffff", edge: "#1b3bff", leaf: "#4fb874", glass: "#2b4a7c", homeLight: "#ffb14a",
  }),
  n: { near: -4, far: 40, windowAmount: 0.5, litShare: 0, shade: 0.74, sun: 3.5, fill: 1.5, reflect: 0.55, exposure: 0.95, bloom: 0, homeLight: 0.85, homeGlow: 0, track: 1, edge: 0.3, stars: 0, shine: 0.05 },
};
export const LOOKS: Record<LookName, typeof night> = { night, day };
export type Look = typeof night;

export function mixLooks(a: Look, b: Look, t: number, into: Look) {
  into.sunAt.lerpVectors(a.sunAt, b.sunAt, t);
  // The sun swings low across the city as it changes, so the shadows sweep round.
  into.sunAt.x += Math.sin(t * Math.PI) * 30;
  into.sunAt.y -= Math.sin(t * Math.PI) * 12;
  for (const k of Object.keys(into.color)) into.color[k]!.lerpColors(a.color[k]!, b.color[k]!, t);
  for (const k of Object.keys(into.n) as (keyof Look["n"])[]) into.n[k] = a.n[k] + (b.n[k] - a.n[k]) * t;
  return into;
}
export const copyLook = (l: Look): Look => ({ sunAt: l.sunAt.clone(), color: Object.fromEntries(Object.entries(l.color).map(([k, c]) => [k, c.clone()])), n: { ...l.n } });
