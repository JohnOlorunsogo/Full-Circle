/** The ring, seen from the same height as the buildings: a circle drawn half as tall as it is wide. */
export const VIEW = { width: 1000, height: 610 };
export const CENTER = { x: 500, y: 372 };
export const RADIUS = 330;

const radians = (i: number, n: number) => Math.PI / 2 + (i / n) * 2 * Math.PI;
/** Your home stands at the front. The others follow clockwise, the way people move. */
export const place = (i: number, n: number) => ({
  x: CENTER.x + RADIUS * Math.cos(radians(i, n)),
  y: CENTER.y + (RADIUS / 2) * Math.sin(radians(i, n)),
});
/** One move, flat on the ground, inside a group that is squashed to half height. */
export const arc = (i: number, n: number) => {
  const [a, b] = [radians(i, n), radians(i + 1, n)];
  const at = (t: number) => `${(RADIUS * Math.cos(t)).toFixed(1)} ${(RADIUS * Math.sin(t)).toFixed(1)}`;
  return `M ${at(a)} A ${RADIUS} ${RADIUS} 0 0 1 ${at(b)}`;
};
/** The same move as seen, for something that travels along it standing up. */
export const route = (i: number, n: number) => {
  const [a, b] = [place(i, n), place(i + 1, n)];
  return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} A ${RADIUS} ${RADIUS / 2} 0 0 1 ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
};
export const halfway = (i: number, n: number) => (radians(i + 0.5, n) * 180) / Math.PI;
