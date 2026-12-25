// What Full Circle's agents can do on this page. They read the search and prepare the next
// step. The visitor saves needs, approves landlords and sends proposals on the page itself.
const object = (properties, required = Object.keys(properties)) => ({ type: "object", additionalProperties: false, required, properties });
const page = () => {
  if (!globalThis.fullCircle) throw new Error("The page is still loading.");
  return globalThis.fullCircle;
};
const LANDLORDS = await fetch(new URL("./site.json", import.meta.url)).then((r) => r.json()).then((s) => s.landlords.map((l) => l.id));

export function registerActions(actions) {
  actions.register({
    name: "get_search_state",
    description: "Read the visitor's home, saved needs, each landlord's status, homes that suit them, the current ring with why each move fits, and any proposal answers. Call it before answering about any of these.",
    effect: "read",
    inputSchema: object({}),
    execute: () => page().state(),
  });
  actions.register({
    name: "draft_needs",
    description: "Fill in the needs form from what the visitor wrote. The visitor checks and saves it. Never include reasons, health or family details.",
    effect: "write",
    inputSchema: object({
      areas: { type: "array", minItems: 1, maxItems: 4, items: { type: "string", enum: ["Eastfield", "Harbourside", "Northgate", "Westhill"] } },
      minBedrooms: { type: "integer", minimum: 0, maximum: 5, description: "Fewest bedrooms. A studio is 0. 'Two-bed' means 2 for both fewest and most." },
      maxBedrooms: { type: "integer", minimum: 0, maximum: 5, description: "Most bedrooms." },
      highestFloor: { type: "string", enum: ["ground", "first", "second", "third", "any"], description: "The highest floor that works. Use ground when they can't manage stairs. Use any when they don't say." },
      stepFree: { type: "boolean", description: "True only if they say step-free, wheelchair or no steps. Trouble with stairs or wanting the ground floor is false." },
    }),
    execute: ({ highestFloor, ...needs }) => {
      if (needs.minBedrooms > needs.maxBedrooms) return { ok: false, reason: "The fewest bedrooms can't be more than the most." };
      const floor = ["ground", "first", "second", "third"].indexOf(highestFloor);
      return page().draft({ ...needs, maxFloor: floor === -1 ? null : floor });
    },
  });
  actions.register({
    name: "open_landlord_request",
    description: "Open the consent card for one landlord, so the visitor can choose to ask it for homes. Contacts nobody by itself.",
    effect: "write",
    inputSchema: object({ landlord: { type: "string", enum: LANDLORDS } }),
    execute: ({ landlord }) => page().requestLandlord(landlord),
  });
  actions.register({
    name: "open_proposal",
    description: "Open the proposal for the closed ring, so the visitor can send it to each landlord. Sends nothing by itself.",
    effect: "write",
    inputSchema: object({}),
    execute: () => page().openProposal(),
  });
}
