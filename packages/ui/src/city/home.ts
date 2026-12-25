import type { Home } from "@full-circle/core";
import {
  BoxGeometry, type BufferGeometry, Color, CylinderGeometry, ExtrudeGeometry, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial,
  MeshStandardMaterial, Shape, TorusGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { BuildingKind } from "../kinds.ts";
import type { Look } from "./looks.ts";

const FLOOR = 1.02;
const WIDTH = 3.3;
const MOST_FLOORS = 8;
/** The size of the round plot a home stands on. */
export const PLOT = 3.05;
/** Windows light from the corner that faces you, one for each bedroom. */
const ORDER = ["z,1", "x,1", "z,0", "x,0", "z,-1", "x,-1"];

/** A landlord's color, as bright as painted walls in the sun. Works for any color a new landlord picks. */
export function paint(color: string) {
  const c = new Color(color).multiplyScalar(1.6);
  return c.setRGB(Math.min(1, c.r), Math.min(1, c.g), Math.min(1, c.b));
}

function roof(width: number, height: number, depth: number, teeth: number) {
  const s = new Shape();
  s.moveTo(-width / 2, 0);
  if (teeth === 1) s.lineTo(0, height);
  else for (let i = 0; i < teeth; i++) { const a = -width / 2 + (i * width) / teeth; s.lineTo(a, height); s.lineTo(a + width / teeth, 0); }
  s.lineTo(width / 2, 0);
  s.closePath();
  return new ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 }).translate(0, 0, -depth / 2);
}

type Part = "walls" | "trim" | "glass" | "light" | "leaf";
export type HomeModel = ReturnType<typeof buildHome>;

/**
 * A home's building, drawn from the facts its landlord shares: the lit windows are on the home's own floor,
 * one for each bedroom, and a step-free home has a ramp to its door.
 */
export function buildHome(home: Home, kind: BuildingKind, color: string) {
  const parts: Record<Part, BufferGeometry[]> = { walls: [], trim: [], glass: [], light: [], leaf: [] };
  const add = (part: Part, g: BufferGeometry, x = 0, y = 0, z = 0) => {
    g.translate(x, y, z);
    const flat = g.index ? g.toNonIndexed() : g;
    for (const name of Object.keys(flat.attributes)) if (!["position", "normal", "uv"].includes(name)) flat.deleteAttribute(name);
    parts[part].push(flat);
  };
  const block = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 2, r);
  const floors = Math.min(MOST_FLOORS, Math.max(kind === "tower" ? 5 : 4, home.floor + 1));
  const lit = Math.min(home.floor, floors - 1);
  const on = new Set(ORDER.slice(0, Math.max(1, home.bedrooms)));

  for (let f = 0; f < floors; f++) {
    const w = kind === "court" ? WIDTH + 0.5 - f * 0.62 * (3 / (floors - 1)) : WIDTH;
    const y = f * FLOOR;
    if (kind === "tower") {
      add("glass", block(w - 0.3, FLOOR, w - 0.3, 0.05), 0, y + FLOOR / 2);
      add("walls", block(w + 0.12, 0.3, w + 0.12, 0.12), 0, y + FLOOR - 0.02);
    } else add("walls", block(w, FLOOR + 0.02, w, 0.09), 0, y + FLOOR / 2);
    if (kind === "court") add("leaf", block(w + 0.1, 0.14, w + 0.1, 0.06), 0, y + FLOOR);
    const face = (kind === "tower" ? w - 0.3 : w) / 2 + 0.015;
    const [wide, tall] = [w * 0.22, kind === "wharf" ? 0.7 : 0.56];
    for (const axis of ["z", "x"] as const) for (const side of [1, -1]) for (const k of [-1, 0, 1]) {
      const light = f === lit && side === 1 && on.has(`${axis},${k}`);
      if (kind === "tower" && !light) continue;
      const u = k * w * 0.3;
      if (axis === "z") add(light ? "light" : "glass", block(wide, tall, 0.06, 0.02), u, y + 0.5, side * face);
      else add(light ? "light" : "glass", block(0.06, tall, wide, 0.02), side * face, y + 0.5, u);
    }
  }
  const top = floors * FLOOR;
  if (kind === "tower") {
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) add("walls", block(0.2, top, 0.2, 0.06), x * (WIDTH / 2 - 0.06), top / 2, z * (WIDTH / 2 - 0.06));
    add("trim", block(1.5, 0.6, 1.5, 0.08), -0.4, top + 0.35, -0.4);
    add("trim", new CylinderGeometry(0.03, 0.03, 1.5), -0.4, top + 1.3, -0.4);
  }
  if (kind === "terrace") {
    add("trim", roof(WIDTH + 0.3, 1.35, WIDTH + 0.2, 1), 0, top);
    for (const k of [-1, 0, 1]) add("glass", new BoxGeometry(1.35, 0.05, 0.82).rotateZ(-Math.atan2(1.35, (WIDTH + 0.3) / 2)), 0.87, top + 0.75, k);
  }
  if (kind === "wharf") add("trim", roof(WIDTH, 0.95, WIDTH, 3), 0, top);
  if (kind === "court") { add("leaf", new IcosahedronGeometry(0.55, 2), 0, top + 0.62); add("trim", new CylinderGeometry(0.06, 0.06, 0.5), 0, top + 0.2); }
  if (home.stepFree) add("trim", new BoxGeometry(0.95, 0.07, 1.25).rotateX(0.13), -0.95, 0.1, WIDTH / 2 + 0.72);

  const wall = paint(color);
  const materials = {
    walls: new MeshPhysicalMaterial({ color: wall, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.3, emissive: wall }),
    trim: new MeshPhysicalMaterial({ color: wall.clone().lerp(new Color("#fff"), 0.74), roughness: 0.45, clearcoat: 0.4 }),
    glass: new MeshPhysicalMaterial({ roughness: 0.1, metalness: 0.65, envMapIntensity: 1.6 }),
    light: new MeshStandardMaterial({ color: "#ffc56b", roughness: 0.5 }),
    leaf: new MeshStandardMaterial({ roughness: 0.9 }),
    plot: new MeshPhysicalMaterial({ roughness: 0.25, clearcoat: 1, emissive: wall, emissiveIntensity: 0 }),
    rim: new MeshBasicMaterial({ color: wall }),
  };
  const group = new Group();
  const body = new Group();
  body.rotation.y = -Math.PI / 4 + 0.12;
  body.position.y = 0.3;
  for (const [part, list] of Object.entries(parts) as [Part, BufferGeometry[]][]) {
    if (list.length === 0) continue;
    const m = new Mesh(mergeGeometries(list), materials[part]);
    m.castShadow = part !== "light";
    m.receiveShadow = true;
    body.add(m);
    for (const g of list) g.dispose();
  }
  const plot = new Mesh(new CylinderGeometry(PLOT, PLOT, 0.36, 72), materials.plot);
  plot.position.y = 0.12;
  plot.castShadow = plot.receiveShadow = true;
  const rim = new Mesh(new TorusGeometry(PLOT - 0.13, 0.06, 8, 96).rotateX(Math.PI / 2), materials.rim);
  rim.position.y = 0.31;
  group.add(body, plot, rim);

  const asleep = new Color("#59658f");
  return {
    group, body, plot, rim, wall, height: top + (kind === "terrace" ? 1.4 : kind === "tower" ? 0.7 : 1),
    /** `dark` runs from 0 to 1 as a home drops out. `yes` runs from 0 to 1 as its household agrees. */
    paint(look: Look, dark: number, yes: number) {
      const awake = 1 - dark;
      materials.walls.color.copy(wall).lerp(asleep, dark * 0.85);
      materials.walls.emissiveIntensity = look.n.homeGlow * awake;
      materials.trim.color.copy(wall).lerp(new Color("#fff"), 0.74).lerp(asleep, dark * 0.7);
      materials.glass.color.copy(look.color.glass!);
      materials.light.emissive.copy(look.color.homeLight!);
      materials.light.emissiveIntensity = look.n.homeLight * awake;
      materials.light.color.set("#ffc56b").lerp(look.color.glass!, dark);
      materials.leaf.color.copy(look.color.leaf!);
      materials.plot.color.copy(look.color.ring!);
      materials.plot.emissiveIntensity = yes * (0.35 + look.n.homeGlow);
      materials.rim.color.copy(wall).multiplyScalar(look.n.track).lerp(new Color("#ff5a5a"), dark);
    },
    dispose() {
      group.traverse((o) => { if (o instanceof Mesh) o.geometry.dispose(); });
      for (const m of Object.values(materials)) m.dispose();
    },
  };
}
