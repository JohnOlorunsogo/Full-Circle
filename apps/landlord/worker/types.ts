import type { Answer, Home, Needs } from "@full-circle/core";

export type LandlordConfig = {
  id: string;
  name: string;
  prefix: string;
  color: string;
  blurb: string;
  households: { name: string; visitor?: boolean; home: Home; needs: Needs | null }[];
};

export type Household = { name: string; visitor: boolean; home: Home; needs: Needs | null; withdrawn: boolean };
export type HouseholdProposal = { proposal: string; to: Home; ringSize: number; answer: Answer; expiresAt: string };
export type Refusal = { ok: false; reason: string };
/** `self` marks the visitor's own home, whose yes is given in the landlord's window. */
export type OwnMove = { from: string; to: Home; self: boolean };
export type ProposeResult = { ok: true; reference: string; moves: OwnMove[]; expiresAt: string } | Refusal;
