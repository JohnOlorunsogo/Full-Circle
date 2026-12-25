import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import { LookSwitch, NeedsForm, bootAssistant, look, needsWords } from "@full-circle/ui";
import { Landlords } from "./Landlords.tsx";
import { ProposalPanel } from "./Proposal.tsx";
import { RingStage } from "./Ring.tsx";
import {
  asking, broken, confirmNeeds, draft, draftCount, draftedByGuide, editing, landlordById, landlordOf, needs, prepareProposal, proposal, proposalOpen, replies,
  ring, rings, session, site, suitable, visitorHome,
} from "./search.ts";
import type { Needs } from "@full-circle/core";
import "@full-circle/ui/base.css";
import "./full-circle.css";

/** On a phone the ring is above the list of landlords, so say when it closes and neither it nor its steps are in view. */
function RingNotice() {
  const [away, setAway] = useState(false);
  useEffect(() => {
    const seen = new Set<Element>();
    const watch = new IntersectionObserver((entries) => {
      for (const e of entries) e.isIntersecting ? seen.add(e.target) : seen.delete(e.target);
      setAway(seen.size === 0);
    }, { rootMargin: "0px 0px -72px" });
    for (const part of [".stage .view", ".result"]) watch.observe(document.querySelector(part)!);
    return () => watch.disconnect();
  }, []);
  if (!away || proposalOpen.value || (!ring.value && !broken.value)) return null;
  return <a class="notice" href="#ring">{ring.value ? "Your ring is closed. See it" : "Your ring has opened. See why"}</a>;
}

function NeedsPanel() {
  const save = (next: Needs) => {
    confirmNeeds(next);
    // The form is about to fold away, so move on to the next step.
    requestAnimationFrame(() => document.querySelector<HTMLElement>("#landlords-heading")!.focus({ preventScroll: true }));
  };
  if (!editing.value && needs.value) return (
    <section class="you saved card" id="needs" aria-label="What you need">
      <p role="status">Searching for {needsWords(needs.value)}.</p>
      <button class="link" aria-label="Change what I need" onClick={() => (editing.value = true)}>Change</button>
    </section>
  );
  return (
    <section class="you card" id="needs" aria-labelledby="needs-heading">
      <div class="panel-head"><h2 id="needs-heading">What you need</h2><span class="soft">Step 1 of 3</span></div>
      {draftedByGuide.value && <p class="drafted" role="status">The guide filled this in from what you wrote. Check it, then save.</p>}
      <NeedsForm key={draftCount.value} needs={draft.value} areas={site.areas} idPrefix="you" submitLabel={needs.value ? "Update my search" : "Save what I need"} onSubmit={save} />
    </section>
  );
}

/** Who sees what. Each row is one kind of information. */
const SHARED: [what: string, browser: string, landlords: string, provider: string][] = [
  ["What you need", "Yes", "Never", "If you use the guide"],
  ["Why you need it", "Only what you type to the guide", "Never", "Only what you type to the guide"],
  ["Your home's bedrooms, floor, area and step-free access", "Yes", "Yes, once you allow it", "If you use the guide"],
  ["Which homes suit which household", "Yes", "Only for its own tenants", "If you use the guide"],
];

function App() {
  return (
    <>
      <header class="top">
        <a class="wordmark" href="./">
          <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true"><circle cx="16" cy="16" r="11" pathLength="3" /></svg>Full Circle
        </a>
        <nav aria-label="On this page"><a href="#demo">Demo guide</a><a href="#privacy">What's shared</a><a href="#assistant">Ask the guide</a></nav>
        <LookSwitch />
      </header>
      <main class={needs.value ? "started" : ""}>
        <div class="steps">
          <div class="intro">
            <h1>Home swaps no two families could make alone</h1>
            <p>You need someone's home, but they don't need yours. We ask different landlords and find a ring where everyone moves.</p>
          </div>
          <ProposalPanel />
          <NeedsPanel />
          {needs.value && <Landlords />}
        </div>
        <RingStage />
      </main>
      <RingNotice />
      <section class="demo-guide" id="demo" aria-labelledby="demo-heading">
        <div>
          <h2 id="demo-heading">Demo guide</h2>
          <p>Every person, home and landlord here is made up. You are Amara. Your demo code is {session}, and nobody else's changes reach you.</p>
        </div>
        <ol>
          <li>Save what you need, then ask Eastfield Council. A home suits you, but nobody there needs yours.</li>
          <li>Ask Harbour Housing. The ring closes.</li>
          <li>Open Ben's page and withdraw his home. Come back here, and the ring opens.</li>
          <li>Ask Millbrook Trust. A new ring closes through Dana. Propose it, then say yes as each person.</li>
        </ol>
        <div>
          <h3>Play any household</h3>
          <p>Each page opens on that landlord's own site. You can change what a household needs there and watch the ring change.</p>
          <ul class="people">
            {site.demoPeople.map((p) => (
              <li><a data-tone={p.landlord} href={`${landlordById(p.landlord).url}/?demo=${session}&as=${p.home}&look=${look.value}`} target="_blank">{p.name}, {p.home}</a></li>
            ))}
          </ul>
        </div>
      </section>
      <section class="band" id="privacy" aria-labelledby="privacy-heading">
        <h2 id="privacy-heading">Who sees what</h2>
        <table class="shared">
          <thead><tr><td /><th scope="col">This browser</th><th scope="col">Landlords you allow</th><th scope="col">Your AI provider</th></tr></thead>
          <tbody>
            {SHARED.map(([what, ...who]) => (
              <tr><th scope="row">{what}</th>{who.map((answer, i) => <td data-who={["This browser", "Landlords you allow", "Your AI provider"][i]} data-answer={answer === "Never" ? "never" : answer.startsWith("Yes") ? "yes" : "some"}><span>{answer}</span></td>)}</tr>
            ))}
          </tbody>
        </table>
        <p>Allowed landlords also see the same four facts about homes that other allowed landlords have listed. Each landlord keeps its own site and records.</p>
        <p>Full Circle never approves a swap. Each household must agree, then get written permission from its own landlord.</p>
      </section>
    </>
  );
}

render(<App />, document.querySelector("#page")!);

/** What the agents can read and prepare. They can't approve a landlord, save needs or send a proposal. */
declare global { var fullCircle: object | undefined; }
globalThis.fullCircle = {
  state: () => ({
    yourHome: visitorHome,
    needs: needs.value && { ...needs.value, savedByVisitor: true },
    landlords: site.landlords.map((l) => ({ id: l.id, name: l.name, site: `${l.url}/`, status: replies.value[l.id]!.status === "unavailable" ? "not checked, its site did not answer" : replies.value[l.id]!.status })),
    homesThatSuitYou: suitable.value,
    ring: ring.value && {
      homes: ring.value.map((h) => h.id),
      moves: ring.value.map((h, i) => {
        const to = ring.value![(i + 1) % ring.value!.length]!;
        return { from: h.id, to: to.id, why: h.id === visitorHome.id ? "matches every need the visitor saved" : `${landlordOf(h.id).name} says it fits. It doesn't say why.` };
      }),
    },
    otherRings: Math.max(0, rings.value.length - 1),
    proposal: proposal.value && { sends: proposal.value.sends, answers: proposal.value.answers },
  }),
  draft(next: typeof draft.value) {
    draft.value = next;
    draftedByGuide.value = true;
    draftCount.value++;
    editing.value = true;
    document.querySelector("#needs")!.scrollIntoView({ behavior: "smooth", block: "center" });
    return { ok: true, waitingForVisitor: "The form is filled in. Nothing is saved until the visitor checks it and presses the button." };
  },
  requestLandlord(id: string) {
    if (!needs.value) return { ok: false, reason: "The visitor must save what they need first." };
    if (["asking", "answered"].includes(replies.value[id]!.status)) return { ok: false, reason: "This landlord has already been asked." };
    asking.value = id;
    return { ok: true, waitingForVisitor: "A consent card is open on the page. Nothing is sent until the visitor approves it." };
  },
  openProposal() {
    return prepareProposal()
      ? { ok: true, waitingForVisitor: "The proposal is open on the page. The visitor sends it to each landlord there." }
      : { ok: false, reason: "There is no closed ring to propose yet." };
  },
};
void bootAssistant("Tell me what you need from your next home, in your own words. I'll fill in the form for you to check.");
