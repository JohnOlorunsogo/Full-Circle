import { render } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { sessionCode, newSessionCode, type Home, type Needs } from "@full-circle/core";
import { CityView, LookSwitch, NeedsForm, Tag, type BuildingKind, type Place, bootAssistant, homeWords, look, needsWords, setPlace } from "@full-circle/ui";
import type { Household, HouseholdProposal } from "../worker/types.ts";
import "@full-circle/ui/base.css";
import "./landlord.css";

type Site = { id: string; name: string; blurb: string; color: string; building: BuildingKind; fullCircle: string; areas: string[] };
type Person = Household & { proposals: HouseholdProposal[] };
type Rule = { title: string; text: string };
declare global { var landlordSession: string | undefined; }

const params = new URLSearchParams(location.search);
const stored = sessionCode.safeParse(params.get("demo") ?? localStorage.getItem("demo"));
const session = stored.success ? stored.data : newSessionCode();
localStorage.setItem("demo", session);
globalThis.landlordSession = session;

async function post<T>(name: string, body: object = {}): Promise<T> {
  const response = await fetch(`./api/${name}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ session, ...body }),
  });
  const reply = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(reply.error ?? "This site's server didn't answer. Try again in a moment.");
  return reply as T;
}

function Page({ site, rules }: { site: Site; rules: Rule[] }) {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [as, setAs] = useState(params.get("as") ?? "");
  const [error, setError] = useState("");
  const load = () => post<{ households: Person[] }>("demo/households").then(
    (r) => { setPeople(r.households); setError(""); },
    (e: Error) => setError(e.message),
  );
  useEffect(() => {
    void load();
    const timer = setInterval(() => { if (!document.hidden) void load(); }, 5000);
    return () => clearInterval(timer);
  }, []);
  const act = (name: string, body: object) =>
    post<{ ok: boolean; reason?: string }>(name, body).then(
      async (r) => { await load(); if (!r.ok) setError(r.reason ?? "That change wasn't saved."); },
      (e: Error) => setError(e.message),
    );
  const person = people?.find((p) => p.home.id === as);
  const open: Home[] = (people ?? []).filter((p) => !p.withdrawn && p.needs).map((p) => p.home);

  const shown = person ? [person.home] : open;
  const intro = person
    ? { title: `${person.name}'s swap page`, text: `Your home is ${person.home.id}: ${homeWords(person.home)}.` }
    : { title: "Homes open to swaps", text: site.blurb };

  return (
    <>
      <aside class="demo" aria-label="Demo controls">
        <p><strong>Demo.</strong> This landlord and its tenants are made up. View the site as:</p>
        <div class="people">
          <button aria-pressed={as === ""} onClick={() => setAs("")}>Anyone</button>
          {people?.map((p) => <button aria-pressed={as === p.home.id} onClick={() => setAs(p.home.id)}>{p.name}</button>)}
        </div>
      </aside>
      <main>
        <section class="hero">
          <header class="top">
            <strong>{site.name}</strong>
            <a href={`${site.fullCircle}/?demo=${session}&look=${look.value}`}>Find a swap across landlords</a>
            <LookSwitch />
          </header>
          <div class="intro">
            <h1>{intro.title}</h1>
            <p>{intro.text}</p>
            {people && !person && open.length === 0 && <p>No homes are open to swaps at the moment.</p>}
            {error && <p class="error card" role="alert">{error}</p>}
          </div>
          <Homes site={site} homes={shown} dark={!!person?.withdrawn} />
        </section>
        {person && <Tenant person={person} act={act} site={site} />}
        <section class="rules">
          <h2>How a swap works</h2>
          <dl>{rules.map((r) => <div><dt>{r.title}</dt><dd>{r.text}</dd></div>)}</dl>
        </section>
        <section class="rules">
          <h2>What we share with other sites</h2>
          <p>We share bedrooms, floor, area and step-free access. When another site asks if a home would suit a tenant, we answer only that it fits or doesn't. We never share names, addresses, or what a tenant needs.</p>
        </section>
      </main>
    </>
  );
}

/** As many as fit side by side. The rest are listed under them. */
const ON_STREET = innerWidth < 370 ? 2 : 3;

/** The landlord's homes, standing on their own street. */
function Homes({ site, homes, dark }: { site: Site; homes: Home[]; dark: boolean }) {
  const view = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [flat, setFlat] = useState(false);
  const street = homes.slice(0, ON_STREET);
  const rest = homes.slice(ON_STREET);
  const put = (places: Map<string, Place>) => {
    for (const li of list.current!.children as Iterable<HTMLElement>) setPlace(li, places.get(li.dataset.home!), view.current!.clientWidth);
  };
  const label = (h: Home) => <Tag home={h} tone={site.id}>{h.stepFree && <span>step-free</span>}</Tag>;
  return (
    <>
      {!flat && <CityView view={view} onPlaces={put} onFlat={() => setFlat(true)}
        state={{ homes: street.map((h, i) => ({ home: h, kind: site.building, color: site.color, spot: { on: "row", i, n: street.length }, dark })) }} />}
      <div class={flat ? "view plain" : "view"} ref={view}>
        <ul class="places" ref={list}>{street.map((h) => <li key={h.id} data-home={h.id} class="place">{label(h)}</li>)}</ul>
      </div>
      {rest.length > 0 && <ul class="rest">{rest.map((h) => <li key={h.id}>{label(h)}</li>)}</ul>}
    </>
  );
}

const ANSWERS = { waiting: "Waiting for your answer", yes: "You said yes", no: "You said no", expired: "Expired with no agreement" };

function Tenant({ person, act, site }: { person: Person; act: (name: string, body: object) => void; site: Site }) {
  const { name: landlord, areas } = site;
  const [saved, setSaved] = useState(false);
  const home = person.home.id;
  return (
    <>
      <section class="proposals">
      <h2>Swap proposals</h2>
      {person.proposals.length === 0 && <p>No one has proposed a swap yet. New proposals show up here.</p>}
      {person.proposals.map((p) => (
        <article class="proposal card" key={p.proposal}>
          <h3>Move to {p.to.id}</h3>
          <p>{homeWords(p.to)}. This is a ring of {p.ringSize} homes, so everyone has to agree.</p>
          <p><strong>{ANSWERS[p.answer]}</strong>{p.answer === "waiting" && `, by ${new Date(p.expiresAt).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}`}</p>
          {(p.answer === "waiting" || p.answer === "yes") && (
            <div class="actions">
              {p.answer === "waiting" && <button onClick={() => act("demo/answer", { proposal: p.proposal, home, answer: "yes" })}>Yes, I'd move there</button>}
              <button class="quiet" onClick={() => act("demo/answer", { proposal: p.proposal, home, answer: "no" })}>{p.answer === "yes" ? "Change to no" : "No, thanks"}</button>
              <button class="quiet" onClick={() => act("demo/expire", { proposal: p.proposal })}>Demo: skip 7 days</button>
            </div>
          )}
        </article>
      ))}
      </section>
      {person.needs ? (
        <div class="columns">
          <section class="card">
          <h2>What you need</h2>
          <p class="needs-now">{needsWords(person.needs)}. Only {landlord} can see this.</p>
          <NeedsForm needs={person.needs} areas={areas} idPrefix="tenant" submitLabel="Save what I need" onChange={() => setSaved(false)}
            onSubmit={(needs: Needs) => { act("demo/needs", { home, needs }); setSaved(true); }} />
          <p role="status">{saved ? "Saved." : ""}</p>
          </section>
          <section class="card">
          <h2>{person.withdrawn ? "You're not open to swaps" : "Leave swaps"}</h2>
          <p>{person.withdrawn ? "Other sites can't see your home." : "Your home stops showing on other sites, and open proposals are turned down."}</p>
          <button class={person.withdrawn ? "" : "quiet"} onClick={() => act("demo/withdraw", { home, withdrawn: !person.withdrawn })}>
            {person.withdrawn ? "Open my home to swaps again" : "Withdraw my home"}
          </button>
          </section>
        </div>
      ) : <p class="searching">{person.name} is searching on Full Circle. What they need stays in their browser, so {landlord} doesn't have it.</p>}
    </>
  );
}

const at = (path: string) => new URL(path, document.baseURI).href;
const [site, { SWAP_RULES }] = await Promise.all([
  fetch("./site.json").then((r) => r.json() as Promise<Site>),
  import(/* @vite-ignore */ at("swap-rules.js")) as Promise<{ SWAP_RULES: Rule[] }>,
]);
render(<Page site={site} rules={SWAP_RULES} />, document.querySelector("#page")!);
void bootAssistant("Ask me which homes are open to swaps, or how a swap works here.");
