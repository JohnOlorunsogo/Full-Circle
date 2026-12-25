import type { Home } from "@full-circle/core";
import type { JSX } from "preact";
import { box, iso, points, type Point } from "./iso.ts";

export const BUILDINGS = ["tower", "terrace", "wharf", "court"] as const;
/** Each landlord has its own kind of building. */
export type BuildingKind = (typeof BUILDINGS)[number];

const HALF = 42;
const FLOOR = 32;
const MOST_FLOORS = 7;
/** Which window lights first: the ones by the near corner, then outward. */
const ORDER = ["left-2", "right-0", "left-1", "right-1", "left-0", "right-2"];

type Props = { kind: BuildingKind; tone: string; home?: Pick<Home, "bedrooms" | "floor" | "stepFree">; dark?: boolean };

/**
 * A home's building, for use inside an <svg>. It is drawn from the facts the landlord shares:
 * the lit windows are on the home's own floor, one for each bedroom, and a step-free home has a ramp.
 */
export function Building({ kind, tone, home, dark = false }: Props) {
  const floors = Math.min(MOST_FLOORS, Math.max(4, (home?.floor ?? 0) + 1));
  const lit = home && !dark ? Math.min(home.floor, floors - 1) : -1;
  // The door takes the first window on the ground floor.
  const order = lit === 0 ? ORDER.filter((w) => w !== "left-0") : ORDER;
  const on = new Set(order.slice(0, Math.max(1, home?.bedrooms ?? 0)));
  return (
    <g class={dark ? "building dark" : "building"} data-tone={tone}>
      {home?.stepFree && <polygon class="ramp" points={points([iso(-34, HALF), iso(-20, HALF), iso(-20, HALF + 30), iso(-34, HALF + 30)])} />}
      {Array.from({ length: floors }, (_, f) => <Floor key={f} f={f} step={kind === "court" ? f * 13 : 0} on={f === lit ? on : null} arched={kind === "wharf"} balconies={kind === "tower"} covered={f === floors - 1 && (kind === "terrace" || kind === "wharf")} />)}
      <g class="floor" style={{ "--f": floors }}><Roof kind={kind} z={floors * FLOOR} inset={kind === "court" ? (floors - 1) * 13 : 0} /></g>
    </g>
  );
}

/** `covered` means a pitched roof hides its top. */
function Floor({ f, step, on, arched, balconies, covered }: { f: number; step: number; on: Set<string> | null; arched: boolean; balconies: boolean; covered: boolean }) {
  const z = f * FLOOR;
  const edge = HALF - step;
  const size = HALF + edge;
  const walls = box(-HALF, edge, -HALF, edge, z, FLOOR);
  const onLeft = (u: number, h: number) => iso(-HALF + u * size, edge, z + h);
  const onRight = (u: number, h: number) => iso(edge, edge - u * size, z + h);
  const panes = (["left", "right"] as const).flatMap((side) => [0, 1, 2].map((i) => {
    const at = side === "left" ? onLeft : onRight;
    const middle = (i + 0.5) / 3;
    const door = f === 0 && side === "left" && i === 0;
    const [low, high] = door ? [0, 22] : [8, 24];
    const shape: Point[] = [at(middle - 0.1, low), at(middle + 0.1, low), at(middle + 0.1, high), ...(arched ? [at(middle, high + 5)] : []), at(middle - 0.1, high)];
    const name = `${side}-${i}`;
    return { name, lit: !door && !!on?.has(name), door, shape: points(shape) };
  }));
  return (
    <g class="floor" style={{ "--f": f }}>
      <polygon class="wall-left" points={walls.left} />
      <polygon class="wall-right" points={walls.right} />
      {!covered && <polygon class={step || f === 0 ? "roof planted" : "roof"} points={walls.top} />}
      {panes.filter((p) => !p.lit).map((p) => <polygon key={p.name} class={p.door ? "door" : "pane"} points={p.shape} />)}
      {balconies && f > 0 && <polyline class="balcony" points={points([iso(-HALF, edge + 5, z + 4), iso(edge + 5, edge + 5, z + 4), iso(edge + 5, -HALF, z + 4)])} />}
      {on && <g class="lit">{panes.filter((p) => p.lit).map((p) => <polygon key={p.name} points={p.shape} />)}</g>}
    </g>
  );
}

function Roof({ kind, z, inset }: { kind: BuildingKind; z: number; inset: number }): JSX.Element {
  if (kind === "terrace") {
    const ridge = z + 34;
    const slope = (u: number, v: number): Point => iso(-HALF + u * 2 * HALF, HALF * (1 - v), z + v * 34);
    return (
      <>
        <polygon class="wall-right" points={points([iso(HALF, HALF, z), iso(HALF, -HALF, z), iso(HALF, 0, ridge)])} />
        <polygon class="roof" points={points([slope(0, 0), slope(1, 0), slope(1, 1), slope(0, 1)])} />
        {[0.08, 0.38, 0.68].map((u) => <polygon class="solar" points={points([slope(u, 0.22), slope(u + 0.24, 0.22), slope(u + 0.24, 0.8), slope(u, 0.8)])} />)}
      </>
    );
  }
  if (kind === "wharf") {
    const tooth = (2 * HALF) / 3;
    return (
      <>
        {[0, 1, 2].map((i) => {
          const a = -HALF + i * tooth;
          const b = a + tooth;
          return (
            <>
              <polygon class="solar" points={points([iso(a, HALF, z + 22), iso(b, HALF, z), iso(b, -HALF, z), iso(a, -HALF, z + 22)])} />
              <polygon class="wall-left" points={points([iso(a, HALF, z), iso(a, HALF, z + 22), iso(b, HALF, z)])} />
            </>
          );
        })}
      </>
    );
  }
  const edge = HALF - inset;
  if (kind === "court") {
    const garden = box(-HALF + 6, edge - 6, -HALF + 6, edge - 6, z, 5);
    return <><polygon class="planted wall-left" points={garden.left} /><polygon class="planted wall-right" points={garden.right} /><polygon class="planted roof" points={garden.top} /></>;
  }
  const plant = box(-26, 8, -26, 8, z, 14);
  const [x, y] = iso(-9, -9, z + 14);
  return (
    <>
      <polygon class="wall-left" points={plant.left} /><polygon class="wall-right" points={plant.right} /><polygon class="roof" points={plant.top} />
      <line class="mast" x1={x} y1={y} x2={x} y2={y - 26} /><circle class="beacon" cx={x} cy={y - 28} r="3.5" />
    </>
  );
}

type StreetProps = { homes: Home[]; kind: BuildingKind; tone: string; most?: number };
/** A few of a landlord's buildings in a row. With no homes, one dark building. */
export function Street({ homes, kind, tone, most = 3 }: StreetProps) {
  const shown = homes.slice(0, most);
  const count = Math.max(1, shown.length);
  return (
    <svg class="street" viewBox={`-112 -212 ${224 + (count - 1) * 116} 276`} aria-hidden="true">
      {shown.length === 0
        ? <Building kind={kind} tone={tone} dark />
        : shown.map((h, i) => <g key={h.id} transform={`translate(${i * 116} 0)`} style={{ "--d": `${i * 120}ms` }}><Building kind={kind} tone={tone} home={h} /></g>)}
    </svg>
  );
}
