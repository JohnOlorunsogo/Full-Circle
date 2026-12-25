import { signal } from "@preact/signals";
import type { Home, NeedName } from "@full-circle/core";
import { broken, chooseRing, landlordOf, needs, prepareProposal, proposal, replies, ring, rings, site, suggestions, suitable, visitorHome } from "./search.ts";

/** Counts requests to see everyone move again. */
export const replay = signal(0);

const RELAXED: Record<NeedName, string> = {
  area: "If you could live in other areas",
  bedrooms: "If a different number of bedrooms worked",
  floor: "If a higher floor worked",
  stepFree: "If it didn't have to be step-free",
};

const Moves = ({ homes }: { homes: Home[] }) => (
  <ol class="moves">
    {homes.map((h, i) => {
      const to = homes[(i + 1) % homes.length]!;
      return (
        <li key={h.id} data-tone={landlordOf(h.id).id}>
          {h.id === visitorHome.id
            ? <><strong>You move to {to.id}</strong><span>Matches all you asked for</span></>
            : <><strong>{h.id} {to.id === visitorHome.id ? "takes your home" : `moves to ${to.id}`}</strong><span>{landlordOf(h.id).name} says it fits</span></>}
        </li>
      );
    })}
  </ol>
);

/** What the ring means, under it. */
export function Result() {
  const current = ring.value;
  const snapped = broken.value;
  const unchecked = site.landlords.filter((l) => replies.value[l.id]!.status === "unavailable");
  const others = rings.value.filter((r) => r !== current);
  const hint = !current && needs.value && suitable.value.length === 0 && suggestions.value[0];
  const [title, words] = caption(current, snapped);
  return (
    <figcaption class="result card">
      <div class="result-top">
        <p role="status"><strong>{title}</strong> {words}</p>
        {current && (
          <div class="actions">
            <button class="quiet watch" onClick={() => replay.value++}>Watch everyone move</button>
            {!proposal.value && <button onClick={prepareProposal}>Propose this swap</button>}
          </div>
        )}
      </div>
      {current && <Moves homes={current} />}
      {hint && <p>{RELAXED[hint.need]}, {hint.adds} more home{hint.adds === 1 ? "" : "s"} would suit you. You can change this in the form.</p>}
      {unchecked.length > 0 && <p class="error">Not checked: {unchecked.map((l) => l.name).join(", ")}. The site didn't answer, so there may be homes we can't see. We'll keep trying.</p>}
      {current && others.length > 0 && !proposal.value && (
        <details>
          <summary>{others.length === 1 ? "See another ring" : `See ${others.length} other rings`}</summary>
          {others.slice(0, 3).map((r) => (
            <p>{r.length} homes: {r.map((h) => (h.id === visitorHome.id ? "you" : h.id)).join(", then ")}. <button class="link" onClick={() => chooseRing(r)}>Show this ring</button></p>
          ))}
        </details>
      )}
    </figcaption>
  );
}

function caption(closed: Home[] | null, snapped: typeof broken.value): [string, string] {
  if (closed) {
    const landlords = new Set(closed.map((h) => landlordOf(h.id).id)).size;
    return ["The ring closes.", closed.length === 2 ? "This is a direct swap." : `${landlords} landlord${landlords === 1 ? "" : "s"}, and everyone moves.`];
  }
  if (snapped) return ["The ring has opened.", `${snapped.lost.join(" and ")} ${snapped.why}. Ask another landlord to look for a new way round.`];
  if (!needs.value) return ["Your home is on the ring.", "Save what you need, then ask a landlord."];
  if (suitable.value.length > 0) return [suitable.value.length === 1 ? `${suitable.value[0]!.id} suits you.` : `${suitable.value.length} homes suit you.`, "No ring leads back to your home yet. Ask another landlord."];
  return ["No home here suits you yet.", "Ask a landlord which homes are open to swaps."];
}
