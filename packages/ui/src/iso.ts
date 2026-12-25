/** Everything is drawn from the same height, twice as wide as it is deep. The ground's center is at 0,0. */
export type Point = readonly [x: number, y: number];
export const iso = (x: number, y: number, z = 0): Point => [x - y, (x + y) / 2 - z];
export const points = (list: Point[]) => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

/** A box, from its near corner. Only the three sides you can see. */
export function box(x0: number, x1: number, y0: number, y1: number, z: number, height: number) {
  const top = z + height;
  return {
    left: points([iso(x0, y1, z), iso(x1, y1, z), iso(x1, y1, top), iso(x0, y1, top)]),
    right: points([iso(x1, y1, z), iso(x1, y0, z), iso(x1, y0, top), iso(x1, y1, top)]),
    top: points([iso(x0, y0, top), iso(x1, y0, top), iso(x1, y1, top), iso(x0, y1, top)]),
  };
}
