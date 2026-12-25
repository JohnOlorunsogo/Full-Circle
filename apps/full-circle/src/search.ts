import { batch, computed, signal } from "@preact/signals";
import { z } from "zod";
import {
  MAX_HOMES_PER_CHECK, checkFitsReply, findRings, fits, homeSchema, listHomesReply, newSessionCode, proposalStatusReply, relax,
  sessionCode, type Answer, type Home, type Move, type Needs,
} from "@full-circle/core";
import { BUILDINGS } from "@full-circle/ui";
import { LandlordBridge, WindowBlocked } from "./bridge.ts";

const siteSchema = z.object({
  areas: z.array(z.string()),
  landlords: z.array(z.object({ id: z.string(), name: z.string(), prefix: z.string(), color: z.string(), building: z.enum(BUILDINGS), url: z.url() })),
  visitor: z.object({ landlord: z.string(), home: homeSchema }),
  demoPeople: z.array(z.object({ name: z.string(), home: z.string(), landlord: z.string() })),
});
export const site = siteSchema.parse(await fetch("./site.json").then((r) => r.json()));
export type Landlord = (typeof site.landlords)[number];
export const visitorHome = site.visitor.home;

const given = sessionCode.safeParse(new URLSearchParams(location.search).get("demo") ?? localStorage.getItem("demo"));
export const session = given.success ? given.data : newSessionCode();
localStorage.setItem("demo", session);

/** `unavailable` means "not checked". It never means "no match". */
export type Status = "idle" | "asking" | "answered" | "declined" | "unavailable";
type Reply = { status: Status; homes: Home[]; fits: Map<string, Set<string>> };
const empty = (status: Status): Reply => ({ status, homes: [], fits: new Map() });

const bridges = new Map(site.landlords.map((l) => [l.id, new LandlordBridge(l.url, l.name)]));
export const landlordById = (id: string) => site.landlords.find((l) => l.id === id)!;
export const landlordOf = (home: string) => site.landlords.find((l) => home.startsWith(`${l.prefix}-`))!;

export const START: Needs = { areas: ["Eastfield"], minBedrooms: 2, maxBedrooms: 2, maxFloor: 0, stepFree: false };
/** What the form shows. The search uses `needs`, which the visitor has confirmed. */
export const draft = signal<Needs>(START);
export const draftedByGuide = signal(false);
/** Counts the guide's drafts, so a repeated draft still replaces what the visitor typed since. */
export const draftCount = signal(0);
export const needs = signal<Needs | null>(null);
/** The form folds away once saved, so the landlords and the ring fit on one screen. */
export const editing = signal(true);
export const replies = signal<Record<string, Reply>>(Object.fromEntries(site.landlords.map((l) => [l.id, empty("idle")])));
/** The landlord whose consent card is open. */
export const asking = signal<string | null>(null);
/** Homes left out of this search because someone there said no. */
const excluded = signal<ReadonlySet<string>>(new Set());

const homes = computed(() => {
  const known = new Map([[visitorHome.id, visitorHome]]);
  for (const reply of Object.values(replies.value)) for (const h of reply.homes) if (!excluded.value.has(h.id)) known.set(h.id, h);
  return known;
});
const others = computed(() => [...homes.value.values()].filter((h) => h.id !== visitorHome.id));
export const suitable = computed(() => (needs.value ? others.value.filter((h) => fits(h, needs.value!)) : []));
export const suggestions = computed(() => (needs.value ? relax(needs.value, others.value) : []));

/** Built only from checked fields, so nothing a landlord writes as text can add a match. */
export const rings = computed<Home[][]>(() => {
  const known = homes.value;
  const edges = new Map<string, Set<string>>([[visitorHome.id, new Set(suitable.value.map((h) => h.id))]]);
  for (const reply of Object.values(replies.value)) {
    for (const [home, to] of reply.fits) if (known.has(home)) edges.set(home, new Set([...to].filter((id) => known.has(id))));
  }
  return findRings(edges, visitorHome.id).map((ring) => ring.map((id) => known.get(id)!));
});

export const ring = signal<Home[] | null>(null);
export const broken = signal<{ homes: Home[]; lost: string[]; why: string } | null>(null);
const key = (r: Home[]) => r.map((h) => h.id).join();
const OPEN_FOR = 2200;
let settle: ReturnType<typeof setTimeout> | undefined;

/** Keeps the ring on screen while it holds. When a home drops out, shows the break before any new ring. */
function updateRing(why = "is no longer open to swaps") {
  const current = ring.value;
  const same = current && rings.value.find((r) => key(r) === key(current));
  if (same) return void (ring.value = same);
  const lost = current?.filter((h) => !homes.value.has(h.id)).map((h) => h.id) ?? [];
  if (current && lost.length > 0) {
    batch(() => { broken.value = { homes: current, lost, why }; ring.value = null; });
    clearTimeout(settle);
    settle = setTimeout(() => { settle = undefined; showBest(); }, OPEN_FOR);
  } else if (!settle) showBest();
}
function showBest() {
  const best = rings.value[0] ?? null;
  batch(() => { ring.value = best; if (best) broken.value = null; });
}
export function chooseRing(next: Home[]) {
  if (!proposal.value) ring.value = next;
}

export function confirmNeeds(next: Needs) {
  batch(() => { draft.value = next; needs.value = next; editing.value = false; draftedByGuide.value = false; broken.value = null; proposal.value = null; excluded.value = new Set(); });
  updateRing();
}

export function decline(id: string) {
  batch(() => { asking.value = null; replies.value = { ...replies.value, [id]: empty("declined") }; });
}
export function approve(id: string) {
  batch(() => { asking.value = null; replies.value = { ...replies.value, [id]: empty("asking") }; });
  return refresh();
}
export function stopAsking(id: string) {
  replies.value = { ...replies.value, [id]: empty("idle") };
  updateRing("is from a landlord you stopped asking");
}

const approved = () => site.landlords.filter((l) => ["asking", "answered", "unavailable"].includes(replies.value[l.id]!.status));

async function listHomes(l: Landlord): Promise<Home[]> {
  const reply = listHomesReply.parse(await bridges.get(l.id)!.read("list_homes", { session }));
  // A landlord can only speak for its own homes, and never for the visitor's.
  return reply.homes.filter((h) => h.id.startsWith(`${l.prefix}-`) && h.id !== visitorHome.id);
}

/** A landlord answers for every home still open. One it leaves out has withdrawn since it was listed, so it goes from the answers too. */
async function checkFits(l: Landlord, own: Home[], candidates: Home[]) {
  const answers = new Map(own.map((h) => [h.id, new Set<string>()]));
  const asked = new Set(candidates.map((h) => h.id));
  for (let i = 0; i < candidates.length; i += MAX_HOMES_PER_CHECK) {
    const part = candidates.slice(i, i + MAX_HOMES_PER_CHECK);
    const reply = checkFitsReply.parse(await bridges.get(l.id)!.read("check_fits", { session, homes: part }));
    const open = new Set(reply.answers.map((a) => a.home));
    for (const id of answers.keys()) if (!open.has(id)) answers.delete(id);
    for (const a of reply.answers) for (const id of a.fits) if (asked.has(id)) answers.get(a.home)?.add(id);
  }
  return answers;
}

let running: Promise<void> | null = null;
let again = false;
/** Asks every approved landlord again. A home that joins or leaves changes what the others must be asked. */
export function refresh(): Promise<void> {
  if (running) { again = true; return running; }
  running = (async () => {
    do { again = false; await round(); } while (again);
  })().finally(() => { running = null; });
  return running;
}

async function round() {
  const asked = approved();
  if (asked.length === 0) return;
  const lists = await Promise.all(asked.map((l) => listHomes(l).catch(() => null)));
  const candidates = [visitorHome, ...lists.flatMap((homes) => homes ?? [])];
  const results = await Promise.all(asked.map(async (l, i): Promise<Reply> => {
    const own = lists[i];
    if (!own) return empty("unavailable");
    try {
      const fits = await checkFits(l, own, candidates);
      return { status: "answered", homes: own.filter((h) => fits.has(h.id)), fits };
    } catch {
      return empty("unavailable");
    }
  }));
  const next = { ...replies.value };
  asked.forEach((l, i) => {
    // The visitor may have stopped asking this landlord while it was answering.
    if (["asking", "answered", "unavailable"].includes(next[l.id]!.status)) next[l.id] = results[i]!;
  });
  replies.value = next;
  await readAnswers();
  updateRing();
}

// Proposals

export type Send = { state: "ready" | "open" | "sent" | "not-sent" | "unknown"; reference?: string; note?: string };
export type Proposal = { id: string; ring: Home[]; sends: Record<string, Send>; answers: Record<string, Answer> };
export const proposal = signal<Proposal | null>(null);
export const proposalOpen = signal(false);
export const agreed = computed(() => !!proposal.value && proposal.value.ring.every((h) => proposal.value!.answers[h.id] === "yes"));

const movesOf = (r: Home[]): Move[] => r.map((h, i) => ({ from: h.id, to: r[(i + 1) % r.length]! }));

export function prepareProposal(): boolean {
  if (!ring.value) return false;
  if (!proposal.value) {
    const landlords = new Set(ring.value.map((h) => landlordOf(h.id).id));
    proposal.value = { id: crypto.randomUUID(), ring: ring.value, sends: Object.fromEntries([...landlords].map((id) => [id, { state: "ready" }])), answers: {} };
  }
  proposalOpen.value = true;
  return true;
}
export function dropProposal() {
  batch(() => { proposal.value = null; proposalOpen.value = false; });
}

const setSend = (proposalId: string, landlord: string, send: Send) => {
  const p = proposal.value;
  if (p?.id === proposalId) proposal.value = { ...p, sends: { ...p.sends, [landlord]: send } };
};
const sendReply = z.union([
  z.object({ ok: z.literal(true), reference: z.string().regex(/^[A-Z]{3}-SWAP-[A-F0-9]{6}$/) }),
  z.object({ ok: z.literal(false), reason: z.string().max(200) }),
]);

/** Call it straight from a click: it opens the landlord's window. */
export async function sendTo(landlord: string) {
  const p = proposal.value;
  if (!p) return;
  setSend(p.id, landlord, { state: "open" });
  try {
    const reply = sendReply.parse(await bridges.get(landlord)!.confirmInWindow("propose_ring", { session, proposal: p.id, moves: movesOf(p.ring) }));
    setSend(p.id, landlord, reply.ok ? { state: "sent", reference: reply.reference } : { state: "not-sent", note: reply.reason });
  } catch (error) {
    if (error instanceof WindowBlocked) return setSend(p.id, landlord, { state: "not-sent", note: error.message });
    // The window closed or timed out. It may have been sent, so ask before offering a retry.
    setSend(p.id, landlord, { state: "unknown" });
    await checkSend(landlord);
  }
  await refreshAnswers();
}

export async function checkSend(landlord: string) {
  const p = proposal.value;
  if (!p) return;
  try {
    const status = proposalStatusReply.parse(await bridges.get(landlord)!.read("get_proposal_status", { session, proposal: p.id }));
    setSend(p.id, landlord, status.known ? { state: "sent" } : { state: "not-sent", note: "The window closed before you confirmed. Nothing was sent." });
  } catch {
    setSend(p.id, landlord, { state: "unknown" });
  }
}

async function readAnswers() {
  const p = proposal.value;
  if (!p) return;
  const sent = Object.keys(p.sends).filter((id) => p.sends[id]!.state === "sent");
  const read = await Promise.all(sent.map((id) =>
    bridges.get(id)!.read("get_proposal_status", { session, proposal: p.id }).then((r) => ({ id, status: proposalStatusReply.parse(r) }), () => null)));
  if (proposal.value?.id !== p.id) return;
  const answers = { ...proposal.value.answers };
  for (const r of read) {
    for (const h of r?.status.households ?? []) if (landlordOf(h.home)?.id === r!.id && p.ring.some((x) => x.id === h.home)) answers[h.home] = h.answer;
  }
  const lost = p.ring.filter((h) => h.id !== visitorHome.id && (answers[h.id] === "no" || answers[h.id] === "expired"));
  if (lost.length > 0) {
    // Search again without the homes that said no.
    batch(() => { excluded.value = new Set([...excluded.value, ...lost.map((h) => h.id)]); dropProposal(); });
    updateRing(answers[lost[0]!.id] === "no" ? "said no to this swap" : "didn't answer in time");
  } else proposal.value = { ...proposal.value, answers };
}
async function refreshAnswers() {
  await readAnswers();
  await refresh();
}

// Follow changes only while the visitor is looking, and only at landlords they approved.
const FAST = 5000;
const SLOW = 15_000;
const since = Date.now();
function tick() {
  setTimeout(async () => {
    if (!document.hidden) await refresh();
    tick();
  }, Date.now() - since < 10 * 60_000 ? FAST : SLOW);
}
tick();
document.addEventListener("visibilitychange", () => { if (!document.hidden) void refresh(); });
