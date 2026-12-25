/** The flat drawing of the ring: a circle drawn half as tall as it is wide. */
export const VIEW = { width: 1000, height: 720 };
export const CENTER = { x: 500, y: 430 };
export const RADIUS = 330;

const radians = (i: number, n: number) => Math.PI / 2 + (i / n) * 2 * Math.PI;
/** Your home stands at the front. The others follow clockwise, the way people move. */
export const place = (i: number, n: number) => ({
  x: CENTER.x + RADIUS * Math.cos(radians(i, n)),
  y: CENTER.y + (RADIUS / 2) * Math.sin(radians(i, n)),
});
/** One move, flat on the ground, inside a group that is squashed to half height. */
export const arc = (i: number, n: number) => {
  const at = (a: number) => `${(RADIUS * Math.cos(a)).toFixed(1)} ${(RADIUS * Math.sin(a)).toFixed(1)}`;
  return `M ${at(radians(i, n))} A ${RADIUS} ${RADIUS} 0 0 1 ${at(radians(i + 1, n))}`;
};
