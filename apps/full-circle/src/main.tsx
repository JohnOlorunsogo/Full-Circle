import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import { NeedsForm, bootAssistant, homeWords, needsWords } from "@full-circle/ui";
import { BrowserArt, GuideArt, LandlordArt } from "./art.tsx";
import { Landlords } from "./Landlords.tsx";
import { ProposalPanel } from "./Proposal.tsx";
import { RingStage } from "./Ring.tsx";
import {
  broken, chooseRing, confirmNeeds, draft, draftCount, draftedByGuide, editing, landlordById, landlordOf, needs, proposal, prepareProposal, proposalOpen, replies,
  ring, rings, asking, session, site, suggestions, suitable, visitorHome,
} from "./search.ts";
import type { Home, NeedName, Needs } from "@full-circle/core";
import "@full-circle/ui/base.css";
import "./full-circle.css";

const RELAXED: Record<NeedName, string> = {
  area: "If you could live in other areas",
  bedrooms: "If a different number of bedrooms worked",
  floor: "If a higher floor worked",
  stepFree: "If it didn't have to be step-free",
};

function Steps({ homes }: { homes: Home[] }) {
  return (
    <ol class="steps">
      {homes.map((h, i) => {
        const to = homes[(i + 1) % homes.length]!;
        return h.id === visitorHome.id
          ? <li><strong>You move to {to.id}.</strong> It has {homeWords(to)}, which matches everything you asked for.</li>
          : <li><strong>{h.id} moves to {to.id === visitorHome.id ? "your home" : to.id}.</strong> {landlordOf(h.id).name} says it fits.</li>;
      })}
    </ol>
  );
}

function Result() {
  const current = ring.value;
  const unchecked = site.landlords.filter((l) => replies.value[l.id]!.status === "unavailable");
  const others = rings.value.filter((r) => r !== current);
  return (
    <section class="result" aria-label="What this means">
      {current && <Steps homes={current} />}
      {current && !proposal.value && <button onClick={prepareProposal}>Propose this swap</button>}
      <ProposalPanel />
      {current && others.length > 0 && !proposal.value && (
        <details>
          <summary>{others.length === 1 ? "See another ring" : `See ${others.length} other rings`}</summary>
          {others.slice(0, 3).map((r) => (
            <p class="other">{r.length} homes: {r.map((h) => (h.id === visitorHome.id ? "you" : h.id)).join(", then ")}. <button class="link" onClick={() => chooseRing(r)}>Show this ring</button></p>
          ))}
        </details>
      )}
      {!current && needs.value && suitable.value.length === 0 && suggestions.value[0] && (
        <p>{RELAXED[suggestions.value[0].need]}, {suggestions.value[0].adds} more home{suggestions.value[0].adds === 1 ? "" : "s"} would suit you. You can change this in the form.</p>
      )}
      {unchecked.length > 0 && <p class="error">Not checked: {unchecked.map((l) => l.name).join(", ")}. The site didn't answer, so there may be homes we can't see. We'll keep trying.</p>}
    </section>
  );
}

/** On a phone the ring is above the list of landlords, so say when it closes and neither it nor its steps are in view. */
function RingNotice() {
  const [away, setAway] = useState(false);
  useEffect(() => {
    const seen = new Set<Element>();
    const watch = new IntersectionObserver((entries) => {
      for (const e of entries) e.isIntersecting ? seen.add(e.target) : seen.delete(e.target);
      setAway(seen.size === 0);
    }, { rootMargin: "0px 0px -72px" });
    for (const part of ["#ring", ".result"]) watch.observe(document.querySelector(part)!);
    return () => watch.disconnect();
  }, []);
  if (!away || proposalOpen.value || (!ring.value && !broken.value)) return null;
  return <a class="notice" href="#ring">{ring.value ? "Your ring is closed. See it" : "Your ring has opened. See why"}</a>;
}

function NeedsPanel() {
  const save = (next: Needs) => {
    confirmNeeds(next);
    // The form is about to fold away, so move on to the next step.
    requestAnimationFrame(() => document.querySelector<HTMLElement>("#landlords-heading")!.focus());
  };
  return (
    <section class="you" id="needs" aria-labelledby="needs-heading">
      <h2 id="needs-heading">What you need</h2>
      {editing.value ? (
        <>
          <p>You live in {visitorHome.id}: {homeWords(visitorHome)}. Your landlord is {landlordById(site.visitor.landlord).name}.</p>
          {draftedByGuide.value && <p class="drafted" role="status">The guide filled this in from what you wrote. Check it, then save.</p>}
          <NeedsForm key={draftCount.value} needs={draft.value} areas={site.areas} idPrefix="you" submitLabel={needs.value ? "Update my search" : "Save what I need"} onSubmit={save} />
        </>
      ) : needs.value && (
        <div class="saved">
          <p role="status">Searching for {needsWords(needs.value)}.</p>
          <button class="link" onClick={() => (editing.value = true)}>Change what I need</button>
        </div>
      )}
    </section>
  );
}

function App() {
  return (
    <>
      <header class="top">
        <a class="wordmark" href="./"><img src="./icon.svg" alt="" width="36" height="36" />Full Circle</a>
        <nav aria-label="On this page"><a href="#demo">Demo guide</a><a href="#privacy">What's shared</a><a href="#assistant">Ask the guide</a></nav>
      </header>
      <main>
        <div class="intro">
          <h1>Home swaps no two families could make alone</h1>
          <p>You need someone's home, but they don't need yours. Full Circle asks different landlords and finds a ring where everyone moves.</p>
        </div>
        <NeedsPanel />
        <Landlords />
        <div class="ring-side"><RingStage /><Result /></div>
      </main>
      <RingNotice />
      <section class="band demo-guide" id="demo" aria-labelledby="demo-heading">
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
              <li><a data-tone={p.landlord} href={`${landlordById(p.landlord).url}/?demo=${session}&as=${p.home}`} target="_blank">{p.name}, {p.home}</a></li>
            ))}
          </ul>
        </div>
      </section>
      <section class="band" id="privacy" aria-labelledby="privacy-heading">
        <h2 id="privacy-heading">What's shared, and with whom</h2>
        <div class="shared">
          <article>
            <BrowserArt />
            <h3>This browser</h3>
            <p>Keeps what you need, and why. It works out the rings here, from facts about homes and answers of "fits" or "doesn't fit".</p>
          </article>
          <article>
            <LandlordArt />
            <h3>Landlords you allow</h3>
            <p>Get the bedrooms, floor, area and step-free access of your home, and of homes other allowed landlords have listed. They never get what you need. Each keeps its own site and records.</p>
          </article>
          <article>
            <GuideArt />
            <h3>Your AI provider</h3>
            <p>Sees what you type to the guide, and what the guide reads from this page. If you don't use the guide, it sees nothing.</p>
          </article>
        </div>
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
