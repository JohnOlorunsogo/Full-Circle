import { computed, signal } from "@preact/signals";
import { CityView, Tag, setPlace, type CityState, type Place } from "@full-circle/ui";
import type { Home } from "@full-circle/core";
import { useEffect, useRef } from "preact/hooks";
import { FlatRing } from "./FlatRing.tsx";
import { Result, replay } from "./Result.tsx";
import { agreed, broken, landlordOf, proposal, replies, ring, site, suitable, visitorHome } from "./search.ts";

/** Set when this computer can't draw the city. */
const flat = signal(false);

/** The homes on the ring now, and how far it has got. */
const scene = computed(() => {
  const closed = ring.value;
  const snapped = broken.value;
  // Before a ring closes, show how far the search has got: your home, then one that suits you.
  const homes: Home[] = closed ?? snapped?.homes ?? [visitorHome, ...suitable.value.slice(0, 1)];
  const n = closed || snapped ? homes.length : 3;
  const lost = (h: Home) => !closed && !!snapped?.lost.includes(h.id);
  const moves = (closed || snapped ? homes : homes.slice(0, -1)).map((from, i) => ({ from, to: homes[(i + 1) % homes.length]!, i, n }))
    .map((m) => ({ ...m, cut: lost(m.from) || lost(m.to) }));
  return { homes, n, lost, moves, state: closed ? "closed" : snapped ? "broken" : "open" };
});
const saidYes = (h: Home) => proposal.value?.answers[h.id] === "yes";
const MOST_WAITING = 4;

const city = computed<CityState>(() => {
  const { homes, n, lost, moves, state } = scene.value;
  const draw = (home: Home) => ({ home, kind: landlordOf(home.id).building, color: landlordOf(home.id).color });
  return {
    homes: [
      ...homes.map((h, i) => ({ ...draw(h), spot: { on: "ring" as const, i, n }, dark: lost(h), yes: saidYes(h) })),
      // Everything else a landlord has listed waits in its own part of the city.
      ...site.landlords.flatMap((l, d) => {
        const waiting = replies.value[l.id]!.homes.filter((h) => h.id !== visitorHome.id && !homes.some((on) => on.id === h.id)).slice(0, MOST_WAITING);
        return waiting.map((h, i) => ({ ...draw(h), spot: { on: "district" as const, d, i, n: waiting.length } }));
      }),
    ],
    moves: moves.map((m) => ({ from: landlordOf(m.from.id).color, to: landlordOf(m.to.id).color, i: m.i, n: m.n, cut: m.cut })),
    closed: state === "closed",
    asking: site.landlords.flatMap((l, d) => (replies.value[l.id]!.status === "asking" ? [{ d, color: l.color }] : [])),
  };
});

export function RingStage() {
  const { homes, n, lost, moves, state } = scene.value;
  const view = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const put = (places: Map<string, Place>) => {
    const across = homes.map((h) => places.get(h.id)?.x ?? NaN);
    list.current!.classList.toggle("close", homes.length === 4 && Math.min(across[2]! - across[1]!, across[3]! - across[2]!) < 236);
    for (const li of list.current!.children as Iterable<HTMLElement>) setPlace(li, places.get(li.dataset.home!), view.current!.clientWidth);
  };
  // When the last household says yes, everyone goes round once more.
  useEffect(() => { if (agreed.value) replay.value++; }, [agreed.value]);

  return (<>
    {!flat.value && <CityView ring state={city.value} districts={site.landlords.length} view={view} onPlaces={put} onFlat={() => (flat.value = true)} replay={replay.value} />}
    <figure class="stage" id="ring" data-state={state}>
      <div class="view" ref={view}>
        {flat.value && <FlatRing homes={homes} n={n} moves={moves} lost={lost} onPlaces={put} />}
        <ol class="places" ref={list} aria-label={state === "closed" ? "Homes in this ring, in order" : state === "broken" ? "Homes in the ring that opened" : "Homes so far"}>
          {homes.map((home, i) => (
            // Your home is at the front, so its label goes below it, clear of the homes behind.
            <li key={home.id} data-home={home.id} class={`place${i === 0 ? " below" : ""}${lost(home) ? " lost" : ""}`}>
              <Tag home={home} tone={landlordOf(home.id).id} title={home.id === visitorHome.id ? "Your home" : home.id}>
                {saidYes(home) && <span class="said-yes">Said yes</span>}
              </Tag>
            </li>
          ))}
        </ol>
      </div>
      <Result />
    </figure>
  </>);
}
