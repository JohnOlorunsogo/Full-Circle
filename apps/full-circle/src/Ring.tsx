import type { Home } from "@full-circle/core";
import { Tag } from "@full-circle/ui";
import { broken, landlordOf, needs, ring, rings, suitable, visitorHome } from "./search.ts";

const R = 36; // percent of the stage width
const point = (i: number, n: number) => {
  const angle = (i / n) * 2 * Math.PI - Math.PI / 2;
  return { x: 50 + R * Math.cos(angle), y: 42 + R * Math.sin(angle) };
};

export function RingStage() {
  const closed = ring.value;
  const snapped = broken.value;
  // Before a ring closes, show how far the search has got: your home, then one that suits you.
  const partial = [visitorHome, ...suitable.value.slice(0, 1)];
  const shown: Home[] = closed ?? snapped?.homes ?? partial;
  const slots = closed || snapped ? shown.length : 3;
  // Two or four homes put a tag at the very bottom, which hangs below the wire.
  const height = slots === 3 ? 90 : 104;
  const state = closed ? "closed" : snapped ? "broken" : "open";
  return (
    <figure class="stage" data-state={state}>
      <svg viewBox={`0 0 100 ${height}`} aria-hidden="true">
        <g class="wire">
          <circle class="wire-dark" cx="50" cy="42" r={R} pathLength={100} />
          <circle class="wire-light" cx="50" cy="42" r={R} pathLength={100} />
        </g>
        {closed && shown.map((_, i) => {
          const a = ((i + 0.5) / shown.length) * 360;
          return <path class="way" d="M-0.9 -1.5 L0.9 0 L-0.9 1.5" transform={`translate(50 42) rotate(${a}) translate(0 ${-R}) `} />;
        })}
      </svg>
      <ol style={{ aspectRatio: `100 / ${height}` }} aria-label={closed ? "Homes in this ring, in order" : snapped ? "Homes in the ring that opened" : "Homes so far"}>
        {shown.map((home, i) => {
          const { x, y } = point(i, slots);
          const you = home.id === visitorHome.id;
          const lost = snapped && !closed && snapped.lost.includes(home.id);
          return (
            <li key={home.id} class={lost ? "hung lost" : "hung"} style={{ left: `${x}%`, top: `${(y / height) * 100}%`, "--i": i }}>
              <Tag home={home} tone={you ? "you" : landlordOf(home.id).id} title={you ? "Your home" : home.id} />
            </li>
          );
        })}
      </ol>
      <figcaption><p role="status">{caption(closed, snapped)}</p></figcaption>
    </figure>
  );
}

function caption(closed: Home[] | null, snapped: typeof broken.value) {
  if (closed) {
    const landlords = new Set(closed.map((h) => landlordOf(h.id).id)).size;
    return <><strong>The ring closes.</strong> {closed.length} homes, {landlords} landlord{landlords === 1 ? "" : "s"}. {closed.length === 2 ? "This is a direct swap." : rings.value.some((r) => r.length === 2) ? "Together everyone moves." : "No direct swap works for you, but together everyone moves."}</>;
  }
  if (snapped) return <><strong>The ring has opened.</strong> {snapped.lost.join(" and ")} {snapped.why}. Ask another landlord to look for a new way round.</>;
  if (!needs.value) return <>Your home is on the ring. Save what you need, then ask a landlord.</>;
  if (suitable.value.length > 0) return <><strong>{suitable.value.length === 1 ? `${suitable.value[0]!.id} suits you.` : `${suitable.value.length} homes suit you.`}</strong> No ring leads back to your home yet. Ask another landlord.</>;
  return <>No home here suits you yet. Ask a landlord which homes are open to swaps.</>;
}
