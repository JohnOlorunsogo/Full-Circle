import { z } from "zod";

/** Limits shared by every landlord, so a caller knows them before it asks. */
export const MAX_HOMES_PER_CHECK = 40;
export const MAX_RING = 4;

export const homeId = z.string().regex(/^[A-Z]{3}-\d{3}$/);
export const sessionCode = z.string().regex(/^[A-HJ-NP-Z2-9]{10}$/);
export const proposalId = z.uuid();
export const area = z.string().regex(/^[A-Za-z][A-Za-z ]{0,29}$/);

/** The only facts a landlord shares about a home. No names and no addresses. */
export const homeSchema = z.strictObject({
  id: homeId,
  area,
  bedrooms: z.int().min(0).max(9),
  /** 0 is the ground floor. */
  floor: z.int().min(0).max(50),
  stepFree: z.boolean(),
});
export type Home = z.infer<typeof homeSchema>;

export const needsSchema = z
  .strictObject({
    areas: z.array(area).min(1).max(20),
    minBedrooms: z.int().min(0).max(9),
    maxBedrooms: z.int().min(0).max(9),
    /** The highest floor that works, or null for any floor. */
    maxFloor: z.int().min(0).max(50).nullable(),
    stepFree: z.boolean(),
  })
  .refine((n) => n.minBedrooms <= n.maxBedrooms, "The fewest bedrooms can't be more than the most.");
export type Needs = z.infer<typeof needsSchema>;

const uniqueIds = (homes: Home[]) => new Set(homes.map((h) => h.id)).size === homes.length;

export const listHomesReply = z.object({ homes: z.array(homeSchema).max(MAX_HOMES_PER_CHECK) });
export const checkFitsRequest = z.strictObject({
  session: sessionCode,
  homes: z.array(homeSchema).min(1).max(MAX_HOMES_PER_CHECK).refine(uniqueIds, "Each home can appear once."),
});
export const checkFitsReply = z.object({
  answers: z.array(z.object({ home: homeId, fits: z.array(homeId).max(MAX_HOMES_PER_CHECK) })).max(MAX_HOMES_PER_CHECK),
});

/** One household's part of a ring: it leaves `from` and moves to `to`. */
export const moveSchema = z.strictObject({ from: homeId, to: homeSchema });
export type Move = z.infer<typeof moveSchema>;

/** A closed ring: each home is left once and moved into once, in order. */
export function isClosedRing(moves: Move[]): boolean {
  return (
    new Set(moves.map((m) => m.from)).size === moves.length &&
    moves.every((move, i) => move.to.id === moves[(i + 1) % moves.length]!.from)
  );
}

export const proposeRequest = z.strictObject({
  session: sessionCode,
  proposal: proposalId,
  moves: z.array(moveSchema).min(2).max(MAX_RING).refine(isClosedRing, "The moves don't form a closed ring."),
});
export type ProposeRequest = z.infer<typeof proposeRequest>;

export const answer = z.enum(["waiting", "yes", "no", "expired"]);
export type Answer = z.infer<typeof answer>;
export const proposalStatusReply = z.object({
  known: z.boolean(),
  households: z.array(z.object({ home: homeId, answer })).max(MAX_RING),
  expiresAt: z.string().nullable(),
});
export type ProposalStatus = z.infer<typeof proposalStatusReply>;

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** A new code for one visitor's private copy of the demo data. */
export function newSessionCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(bytes, (b) => CODE_ALPHABET[b % 32]).join("");
}
