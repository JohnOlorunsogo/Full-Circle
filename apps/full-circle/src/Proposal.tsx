import { Street, homeWords } from "@full-circle/ui";
import { agreed, checkSend, dropProposal, landlordById, landlordOf, proposal, proposalOpen, sendTo, visitorHome } from "./search.ts";

const ANSWERS = { waiting: "Waiting for an answer", yes: "Said yes", no: "Said no", expired: "Didn't answer in time" };

export function ProposalPanel() {
  const p = proposal.value;
  if (!p || !proposalOpen.value) return null;
  const started = Object.values(p.sends).some((s) => s.state !== "ready");
  return (
    <section class="proposal" aria-labelledby="proposal-heading">
      <h2 id="proposal-heading">{agreed.value ? "Ready to apply" : "Send this swap to each landlord"}</h2>
      {agreed.value
        ? <p>Every household said yes. Each one now applies to its own landlord for written permission. The landlord has 42 days to reply and can refuse, so don't move until you have it in writing.</p>
        : <p>Each landlord opens its own window, where you check the details and confirm. It gets the homes in the ring, never your reasons.</p>}
      <ul>
        {Object.entries(p.sends).map(([id, send]) => {
          const l = landlordById(id);
          return (
            <li data-tone={id} key={id}>
              <div class="landlord">
                <Street homes={p.ring.filter((h) => landlordOf(h.id).id === id)} kind={l.building} tone={id} />
                <div class="landlord-words">
                  <h3>{l.name}</h3>
                  {p.ring.filter((h) => landlordOf(h.id).id === id).map((h) => (
                    <p>{h.id === visitorHome.id ? "You" : h.id}: {send.state === "sent" ? ANSWERS[p.answers[h.id] ?? "waiting"] : homeWords(h)}</p>
                  ))}
                  {send.reference && <p>Reference {send.reference}</p>}
                  {send.state === "open" && <p role="status">Waiting for you in the {l.name} window.</p>}
                  {send.state === "not-sent" && <p role="status">{send.note}</p>}
                  {send.state === "unknown" && <p class="error" role="alert">We can't tell if this was sent. Check before you try again.</p>}
                </div>
                {(send.state === "ready" || send.state === "not-sent") && <button onClick={() => void sendTo(id)}>Open {l.name}</button>}
                {send.state === "unknown" && <button onClick={() => void checkSend(id)}>Check with {l.name}</button>}
              </div>
            </li>
          );
        })}
      </ul>
      {!started && <button class="link" onClick={dropProposal}>Not now</button>}
    </section>
  );
}
