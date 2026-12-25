import { DurableObject } from "cloudflare:workers";
import config from "landlord-config";
import { fits, type Answer, type Home, type Move, type Needs, type ProposalStatus } from "@full-circle/core";
import type { Household, HouseholdProposal, OwnMove, ProposeResult, Refusal } from "./types.ts";

const DAY = 86_400_000;
export const PROPOSAL_DAYS = 7;
const SESSION_DAYS = 14;
const CHECKS_PER_MINUTE = 60;

type HouseholdRow = { id: string; name: string; visitor: number; home: string; needs: string | null; withdrawn: number };
type ProposalRow = { proposal: string; household: string; to_home: string; ring_size: number; answer: string; reference: string; expires_at: number };

/**
 * One landlord's records for one demo session. Each visitor gets their own copy, so one
 * person's changes never reach another's. A real landlord would have one store.
 */
export class LandlordSession extends DurableObject {
  #sql = this.ctx.storage.sql;
  #checks: number[] = [];

  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(async () => {
      this.#createTables();
      if ((await ctx.storage.getAlarm()) === null) await ctx.storage.setAlarm(Date.now() + SESSION_DAYS * DAY);
    });
  }

  #createTables() {
    this.#sql.exec(`
      CREATE TABLE IF NOT EXISTS households (id TEXT PRIMARY KEY, name TEXT, visitor INTEGER, home TEXT, needs TEXT, withdrawn INTEGER);
      CREATE TABLE IF NOT EXISTS proposals (proposal TEXT, household TEXT, to_home TEXT, ring_size INTEGER, answer TEXT, reference TEXT, expires_at INTEGER, PRIMARY KEY (proposal, household));
    `);
    if (this.#sql.exec("SELECT 1 FROM households LIMIT 1").toArray().length === 0) this.#seed();
  }

  #seed() {
    for (const h of config.households) {
      this.#sql.exec(
        "INSERT INTO households VALUES (?, ?, ?, ?, ?, 0)",
        h.home.id, h.name, h.visitor ? 1 : 0, JSON.stringify(h.home), h.needs && JSON.stringify(h.needs),
      );
    }
  }

  #households(): Household[] {
    return this.#sql.exec<HouseholdRow>("SELECT * FROM households ORDER BY rowid").toArray().map((r) => ({
      name: r.name,
      visitor: r.visitor === 1,
      home: JSON.parse(r.home),
      needs: r.needs === null ? null : JSON.parse(r.needs),
      withdrawn: r.withdrawn === 1,
    }));
  }

  /** Households open to swaps whose needs this landlord holds. */
  #open() {
    return this.#households().filter((h): h is Household & { needs: Needs } => !h.withdrawn && h.needs !== null);
  }

  listHomes(): Home[] {
    return this.#open().map((h) => h.home);
  }

  /** Returns only which homes fit. The needs behind each answer stay here. */
  checkFits(homes: Home[]): { home: string; fits: string[] }[] | null {
    const now = Date.now();
    this.#checks = this.#checks.filter((t) => t > now - 60_000);
    if (this.#checks.length >= CHECKS_PER_MINUTE) return null;
    this.#checks.push(now);
    return this.#open().map((h) => ({
      home: h.home.id,
      fits: homes.filter((home) => home.id !== h.home.id && fits(home, h.needs)).map((home) => home.id),
    }));
  }

  /** This landlord's moves in a ring, checked again against its own records. */
  review(moves: Move[]): { ok: true; moves: OwnMove[] } | Refusal {
    const households = new Map(this.#households().map((h) => [h.home.id, h]));
    const own = moves.filter((m) => households.has(m.from));
    if (own.length === 0) return { ok: false, reason: "None of these homes belong to this landlord." };
    const checked: OwnMove[] = [];
    for (const move of own) {
      const household = households.get(move.from)!;
      if (household.withdrawn) return { ok: false, reason: `Home ${move.from} is no longer open to swaps.` };
      // For our own homes, use our facts, not the caller's.
      const to = households.get(move.to.id)?.home ?? move.to;
      if (household.needs && !fits(to, household.needs)) {
        return { ok: false, reason: `Home ${to.id} no longer suits the household in ${move.from}.` };
      }
      checked.push({ from: move.from, to, self: household.visitor });
    }
    return { ok: true, moves: checked };
  }

  /** Safe to repeat: the same proposal keeps its first reference, answers and end date. */
  propose(proposal: string, moves: Move[]): ProposeResult {
    const saved = this.#rows(proposal);
    const households = new Map(this.#households().map((h) => [h.home.id, h]));
    if (saved.length > 0) {
      return {
        ok: true,
        reference: saved[0]!.reference,
        moves: saved.map((r) => ({ from: r.household, to: JSON.parse(r.to_home), self: households.get(r.household)!.visitor })),
        expiresAt: new Date(saved[0]!.expires_at).toISOString(),
      };
    }
    const review = this.review(moves);
    if (!review.ok) return review;
    const reference = `${config.prefix}-SWAP-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const expiresAt = Date.now() + PROPOSAL_DAYS * DAY;
    for (const move of review.moves) {
      // The visitor confirms in this landlord's window, so that is their yes.
      const answer = move.self ? "yes" : "waiting";
      this.#sql.exec(
        "INSERT INTO proposals VALUES (?, ?, ?, ?, ?, ?, ?)",
        proposal, move.from, JSON.stringify(move.to), moves.length, answer, reference, expiresAt,
      );
    }
    return { ok: true, reference, moves: review.moves, expiresAt: new Date(expiresAt).toISOString() };
  }

  #rows(proposal: string) {
    return this.#sql.exec<ProposalRow>("SELECT * FROM proposals WHERE proposal = ? ORDER BY rowid", proposal).toArray();
  }

  /** A no stays a no. Anything else is expired once its date has passed. */
  #answer(row: ProposalRow): Answer {
    return row.answer !== "no" && row.expires_at <= Date.now() ? "expired" : (row.answer as Answer);
  }

  proposalStatus(proposal: string): ProposalStatus {
    const rows = this.#rows(proposal);
    return {
      known: rows.length > 0,
      households: rows.map((r) => ({ home: r.household, answer: this.#answer(r) })),
      expiresAt: rows[0] ? new Date(rows[0].expires_at).toISOString() : null,
    };
  }

  // The rest is for the labelled demo switch on the landlord's page.

  demoHouseholds(): (Household & { proposals: HouseholdProposal[] })[] {
    const rows = this.#sql.exec<ProposalRow>("SELECT * FROM proposals ORDER BY rowid DESC").toArray();
    return this.#households().map((h) => ({
      ...h,
      proposals: rows.filter((r) => r.household === h.home.id).map((r) => ({
        proposal: r.proposal,
        to: JSON.parse(r.to_home),
        ringSize: r.ring_size,
        answer: this.#answer(r),
        expiresAt: new Date(r.expires_at).toISOString(),
      })),
    }));
  }

  demoSetNeeds(home: string, needs: Needs): boolean {
    return this.#sql.exec("UPDATE households SET needs = ? WHERE id = ? AND visitor = 0", JSON.stringify(needs), home).rowsWritten > 0;
  }

  demoSetWithdrawn(home: string, withdrawn: boolean): boolean {
    const changed = this.#sql.exec("UPDATE households SET withdrawn = ? WHERE id = ?", withdrawn ? 1 : 0, home).rowsWritten > 0;
    // Leaving swaps also turns down anything still open.
    if (withdrawn) this.#sql.exec("UPDATE proposals SET answer = 'no' WHERE household = ? AND expires_at > ?", home, Date.now());
    return changed;
  }

  demoAnswer(proposal: string, home: string, answer: "yes" | "no"): Refusal | { ok: true } {
    const row = this.#rows(proposal).find((r) => r.household === home);
    if (!row) return { ok: false, reason: "There is no such proposal for this home." };
    const current = this.#answer(row);
    if (current === "expired") return { ok: false, reason: "This proposal has expired." };
    if (current === "no") return { ok: false, reason: "This proposal was already turned down." };
    this.#sql.exec("UPDATE proposals SET answer = ? WHERE proposal = ? AND household = ?", answer, proposal, home);
    return { ok: true };
  }

  /** Skips the wait, so a judge can see a proposal expire. */
  demoExpire(proposal: string): boolean {
    return this.#sql.exec("UPDATE proposals SET expires_at = ? WHERE proposal = ?", Date.now() - 1, proposal).rowsWritten > 0;
  }

  demoReset() {
    this.#sql.exec("DELETE FROM households; DELETE FROM proposals;");
    this.#seed();
  }

  override async alarm() {
    await this.ctx.storage.deleteAll();
    // A session still in memory must work after its data is cleared.
    this.#createTables();
  }
}
