import { signal } from "@preact/signals";
import type { Home } from "@full-circle/core";
import { Building, Tag } from "@full-circle/ui";
import { City } from "./City.tsx";
import { agreed, broken, landlordOf, needs, proposal, ring, rings, suitable, visitorHome } from "./search.ts";
import { CENTER, RADIUS, VIEW, arc, halfway, place, route } from "./track.ts";

/** Counts requests to see the moves again. */
const replay = signal(0);

export function RingStage() {
  const closed = ring.value;
  const snapped = broken.value;
  // Before a ring closes, show how far the search has got: your home, then one that suits you.
  const partial = [visitorHome, ...suitable.value.slice(0, 1)];
  const shown: Home[] = closed ?? snapped?.homes ?? partial;
  const n = closed || snapped ? shown.length : 3;
  const state = closed ? "closed" : snapped ? "broken" : "open";
  const lost = (h: Home | undefined) => !closed && !!h && !!snapped?.lost.includes(h.id);
  const yes = (h: Home) => proposal.value?.answers[h.id] === "yes";
  const moves = closed || snapped ? shown : shown.slice(0, -1);
  // In a ring of two or four, one home stands right behind yours. Its nameplate goes above it, clear of your building.
  const spots = shown.map((home, i) => ({ home, ...place(i, n), behind: i > 0 && i * 2 === n }));

  return (
    <figure class="stage" id="ring" data-state={state}>
      <div class={spots.some((s) => s.behind) ? "scene tall" : "scene"}>
        <svg viewBox={`0 0 ${VIEW.width} ${VIEW.height}`} aria-hidden="true">
          <defs>
            <radialGradient id="fade"><stop offset="0.72" stop-color="#fff" /><stop offset="1" stop-color="#000" /></radialGradient>
            <mask id="dusk" maskUnits="userSpaceOnUse" x={-CENTER.x} y={-CENTER.y} width={VIEW.width} height={VIEW.height + 60}>
              <ellipse cx="0" cy="0" rx={CENTER.x} ry={CENTER.y * 0.8} fill="url(#fade)" />
            </mask>
          </defs>
          <City />
          <g transform={`translate(${CENTER.x} ${CENTER.y}) scale(1 0.5)`}>
            <circle class="deck-side" r={RADIUS} cy="30" />
            <circle class="deck" r={RADIUS} />
            <circle class="rail" r={RADIUS} />
            {moves.map((h, i) => {
              const cut = lost(h) || lost(shown[(i + 1) % n]);
              return (
                <g key={`${h.id}-${i}-${n}`} class={cut ? "move cut" : "move"} style={{ "--i": i }}>
                  <path class="move-glow" d={arc(i, n)} pathLength={1} />
                  <path class="move-line" d={arc(i, n)} pathLength={1} />
                  <path class="way" d="M -13 11 L 0 -9 L 13 11" transform={`rotate(${halfway(i, n)}) translate(${RADIUS} 0) rotate(180)`} />
                </g>
              );
            })}
          </g>
          {closed && (
            <g class="travelers" key={`${closed.map((h) => h.id).join()}-${replay.value}-${agreed.value}`}>
              {closed.map((h, i) => (
                <g key={h.id} class="traveler" style={{ offsetPath: `path("${route(i, n)}")` }}>
                  <ellipse class="traveler-shade" rx="19" ry="8" /><rect x="-15" y="-29" width="30" height="27" rx="9" /><rect class="traveler-window" x="-9" y="-23" width="18" height="9" rx="4" />
                </g>
              ))}
            </g>
          )}
          {[...spots].sort((a, b) => a.y - b.y).map(({ home, x, y }) => (
            <g key={home.id} class={lost(home) ? "home lost" : "home"} data-tone={landlordOf(home.id).id} data-you={home.id === visitorHome.id} data-yes={yes(home)} style={{ transform: `translate(${x}px, ${y}px)` }}>
              <ellipse class="plaza-side" cy="9" rx="92" ry="46" /><ellipse class="plaza" rx="92" ry="46" />
              <Building kind={landlordOf(home.id).building} tone={landlordOf(home.id).id} home={home} dark={lost(home)} />
            </g>
          ))}
        </svg>
        <ol aria-label={closed ? "Homes in this ring, in order" : snapped ? "Homes in the ring that opened" : "Homes so far"}>
          {spots.map(({ home, x, y, behind }) => {
            const you = home.id === visitorHome.id;
            return (
              <li key={home.id} class={`plate${lost(home) ? " lost" : ""}${behind ? " behind" : ""}`} style={{ left: `${(x / VIEW.width) * 100}%`, top: `${((behind ? y - 205 : y + 50) / VIEW.height) * 100}%` }}>
                <Tag home={home} tone={you ? "you" : landlordOf(home.id).id} title={you ? "Your home" : home.id}>
                  {yes(home) && <span class="said-yes">Said yes</span>}
                </Tag>
              </li>
            );
          })}
        </ol>
      </div>
      <figcaption>
        <p role="status">{caption(closed, snapped)}</p>
        {closed
          ? <button class="link watch" onClick={() => replay.value++}>Watch everyone move</button>
          : <p class="soft key">Lit windows show the home's floor, one for each bedroom.</p>}
      </figcaption>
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
