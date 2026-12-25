import { Street } from "@full-circle/ui";
import { approve, asking, decline, landlordOf, needs, replies, site, stopAsking, visitorHome, type Landlord } from "./search.ts";

export function Landlords() {
  return (
    <section class="landlords" aria-labelledby="landlords-heading">
      <h2 id="landlords-heading" tabIndex={-1}>Ask landlords</h2>
      {!needs.value && <p>Save what you need first.</p>}
      <ul>{site.landlords.map((l) => <Row key={l.id} landlord={l} />)}</ul>
    </section>
  );
}

function Row({ landlord: l }: { landlord: Landlord }) {
  const reply = replies.value[l.id]!;
  const card = asking.value === l.id;
  const n = reply.homes.length;
  const words = {
    idle: landlordOf(visitorHome.id).id === l.id ? "Your landlord. Not asked yet" : "Not asked yet",
    asking: "Asking…",
    answered: n === 0 ? "No homes open to swaps" : `${n} home${n === 1 ? "" : "s"} open to swaps`,
    declined: "You chose not to ask",
    unavailable: "Not checked. The site didn't answer",
  }[reply.status];
  return (
    <li data-tone={l.id} data-status={reply.status}>
      <div class="landlord">
        <Street homes={reply.homes} kind={l.building} tone={l.id} />
        <div class="landlord-words"><h3>{l.name}</h3><p role="status">{words}</p></div>
        {(reply.status === "idle" || reply.status === "declined") && !card && (
          <button class="quiet" disabled={!needs.value} aria-label={`Ask ${l.name}`} onClick={() => (asking.value = l.id)}>Ask</button>
        )}
        {(reply.status === "answered" || reply.status === "unavailable") && (
          <button class="link" aria-label={`Stop asking ${l.name}`} onClick={() => stopAsking(l.id)}>Stop asking</button>
        )}
      </div>
      {card && (
        <div class="consent" role="group" aria-label={`Permission to contact ${l.name}`}>
          <p><strong>Contact {l.name} at {new URL(l.url).host}?</strong></p>
          <p>It gets the bedrooms, floor, area and step-free access of your home, and of homes from other landlords you approve. It doesn't get what you need, or why.</p>
          <p>We'll check again for changes while this page is open.</p>
          <div class="actions">
            <button ref={(b) => b?.focus()} onClick={() => approve(l.id)}>Ask {l.name}</button>
            <button class="quiet" onClick={() => decline(l.id)}>Don't ask</button>
          </div>
        </div>
      )}
    </li>
  );
}
