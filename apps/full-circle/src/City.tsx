import { box } from "@full-circle/ui";
import { CENTER, RADIUS } from "./track.ts";

const GAP = 62;
/** The rest of the city, unlit, around and inside the ring. Always the same city. */
const blocks = Array.from({ length: 17 * 17 }, (_, i) => ({ gx: (i % 17) - 8, gy: Math.floor(i / 17) - 8 }))
  .map(({ gx, gy }) => {
    const seed = Math.abs(Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453) % 1;
    const x = (gx - gy) * GAP;
    const y = ((gx + gy) * GAP) / 2;
    const away = Math.hypot(x, y * 2) / RADIUS;
    return { x, y, away, seed, height: away < 1 ? 8 + seed * 22 : 14 + seed * 62 };
  })
  // Leave room for the track, the homes on it, and some open ground.
  .filter((b) => (b.away < 0.6 || b.away > 1.42) && b.away < 2.1 && b.seed > 0.2);

export const City = () => (
  <g class="city" transform={`translate(${CENTER.x} ${CENTER.y})`} mask="url(#dusk)">
    {blocks.map((b) => {
      const size = 14 + b.seed * 9;
      const side = box(-size, size, -size, size, 0, b.height);
      return (
        <g transform={`translate(${b.x} ${b.y})`}>
          <polygon class="city-left" points={side.left} /><polygon class="city-right" points={side.right} /><polygon class="city-top" points={side.top} />
        </g>
      );
    })}
  </g>
);
