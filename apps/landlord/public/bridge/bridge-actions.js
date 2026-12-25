// The actions this landlord shares with Full Circle, through its action bridge.
// This file is public, so it holds no tenant data and no matching rules. The landlord's
// server does the matching and returns only which homes fit.
import { CALLERS } from "../config.js";
import { SHARED_SESSION, api } from "../api.js";
import { home, object, proposal, session } from "../schemas.js";
import { SWAP_RULES } from "../swap-rules.js";
import { confirmProposal } from "./propose-window.js";

const read = { effect: "read", availability: "bridge", callerOrigins: CALLERS };

export function registerActions(actions) {
  actions.register({
    ...read,
    name: "list_homes",
    description: "List homes open to swaps: reference, area, bedrooms, floor and step-free access. No names or addresses.",
    inputSchema: object({ session }, []),
    execute: ({ session: code = SHARED_SESSION }) => api("list_homes", { session: code }),
  });
  actions.register({
    ...read,
    name: "check_fits",
    description: "For each of this landlord's homes, say which of the given homes would suit the household there. Never says why.",
    inputSchema: object({ session, homes: { type: "array", minItems: 1, maxItems: 40, items: home } }),
    execute: (args) => api("check_fits", args),
  });
  actions.register({
    ...read,
    name: "get_proposal_status",
    description: "Read each household's answer to a proposal: waiting, yes, no or expired.",
    inputSchema: object({ session, proposal }),
    execute: (args) => api("proposal_status", args),
  });
  actions.register({
    ...read,
    name: "get_swap_rules",
    description: "Read how home swaps work with this landlord: permission, timing and reasons for refusal.",
    inputSchema: object({}),
    execute: () => ({ rules: SWAP_RULES }),
  });
  actions.register({
    name: "propose_ring",
    description: "Send a swap ring to this landlord. Opens this landlord's window, where the visitor confirms it. Returns a reference.",
    effect: "irreversible",
    availability: "bridge",
    callerOrigins: CALLERS,
    confirmsInWindow: true,
    inputSchema: object({
      session,
      proposal,
      moves: { type: "array", minItems: 2, maxItems: 4, items: object({ from: { type: "string", minLength: 7, maxLength: 7 }, to: home }) },
    }),
    execute: confirmProposal,
  });
}
