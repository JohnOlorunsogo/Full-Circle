import { Building, box, iso, points } from "@full-circle/ui";

const Slab = ({ lit = false }: { lit?: boolean }) => {
  const s = box(-78, 78, -78, 78, -10, 10);
  return <g class={lit ? "slab lit-slab" : "slab"}><polygon points={s.left} /><polygon points={s.right} /><polygon points={s.top} /></g>;
};
const Art = ({ children }: { children: preact.ComponentChildren }) => <svg class="art" viewBox="-170 -190 340 290" aria-hidden="true">{children}</svg>;

/** A screen standing up, with a small ring on it. */
export const BrowserArt = () => (
  <Art>
    <Slab lit />
    <polygon class="screen-side" points={points([iso(34, -62, 0), iso(34, -62, 128), iso(24, -62, 128), iso(24, -62, 0)])} />
    <polygon class="screen" points={points([iso(34, 66, 0), iso(34, -62, 0), iso(34, -62, 128), iso(34, 66, 128)])} />
    <polyline class="screen-line" points={points([iso(34, 66, 106), iso(34, -62, 106)])} />
    <polyline class="screen-ring" points={points(Array.from({ length: 41 }, (_, i) => { const a = (i / 40) * 2 * Math.PI; return iso(34, 2 + 34 * Math.cos(a), 54 + 34 * Math.sin(a)); }))} />
  </Art>
);
/** Two landlords on ground of their own, with a gap between. */
export const LandlordArt = () => (
  <Art>
    {([["eastfield", "terrace", -76, -36], ["harbour", "wharf", 76, 40]] as const).map(([tone, kind, x, y]) => (
      <g transform={`translate(${x} ${y}) scale(0.86)`}>
        <g transform="scale(0.72)"><Slab /></g>
        <Building kind={kind} tone={tone} home={{ bedrooms: 2, floor: 1, stepFree: false }} />
      </g>
    ))}
  </Art>
);
/** Speech, stacked: what you type, and the reply. */
export const GuideArt = () => (
  <Art>
    <Slab />
    {([[-30, 6, "said"], [26, 70, "reply"]] as const).map(([y, z, name]) => {
      const b = box(-56, 56, y - 8, y + 8, z, 46);
      return (
        <g class={name}>
          <polygon points={b.top} /><polygon points={b.right} /><polygon class="face" points={b.left} />
          <polyline points={points([iso(-40, y + 8, z + 30), iso(38, y + 8, z + 30)])} /><polyline points={points([iso(-40, y + 8, z + 16), iso(8, y + 8, z + 16)])} />
        </g>
      );
    })}
  </Art>
);
