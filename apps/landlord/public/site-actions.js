// What this landlord's own assistant can read on this page.
import { SHARED_SESSION, api } from "./api.js";
import { object, proposal } from "./schemas.js";
import { SWAP_RULES } from "./swap-rules.js";

const session = () => globalThis.landlordSession ?? SHARED_SESSION;

export function registerActions(actions) {
  actions.register({
    name: "list_homes",
    description: "List this landlord's homes open to swaps now: reference, area, bedrooms, floor (0 is ground) and step-free access. Call it before answering about homes.",
    effect: "read",
    inputSchema: object({}),
    execute: () => api("list_homes", { session: session() }),
  });
  actions.register({
    name: "get_swap_rules",
    description: "Read how home swaps work here: agreement, written permission, timing and refusals. Call it before answering about the process.",
    effect: "read",
    inputSchema: object({}),
    execute: () => ({ rules: SWAP_RULES }),
  });
  actions.register({
    name: "get_proposal_status",
    description: "Read each household's answer to a swap proposal. Needs the proposal id the visitor gives.",
    effect: "read",
    inputSchema: object({ proposal }),
    execute: (args) => api("proposal_status", { session: session(), proposal: args.proposal }),
  });
}
