# Full Circle

**Three families, three landlords, no direct swap. Full Circle finds the ring that moves all three.**

A social housing tenant can swap homes with another tenant, but a direct swap needs two families who each want the other's home. In a ring, A moves to B's home, B to C's, and C to A's. Full Circle finds those rings across landlords that share no system. Each landlord keeps its own site, its own records and its own agent. The visitor's browser asks them and works out the ring.

Built for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/). Every person, home and landlord here is made up. No real landlord has been asked to take part.

| Live site | |
| --- | --- |
| Full Circle | https://full-circle.olorunsogojohn6.workers.dev |
| Northgate Homes | https://northgate-swaps.olorunsogojohn6.workers.dev |
| Eastfield Council | https://eastfield-swaps.olorunsogojohn6.workers.dev |
| Harbour Housing | https://harbour-swaps.olorunsogojohn6.workers.dev |
| Millbrook Trust | https://millbrook-swaps.olorunsogojohn6.workers.dev |

## Try it

You need no AI key for this. You are Amara, who can't manage stairs any more.

1. Open [Full Circle](https://full-circle.olorunsogojohn6.workers.dev) and save what you need. The form is already filled in for Amara.
2. Ask Eastfield Council. A home suits you, but nobody there needs yours.
3. Ask Harbour Housing. **The ring closes.**
4. In the demo guide, open Ben's page and withdraw his home. Go back, and the ring breaks.
5. Ask Millbrook Trust. A new ring closes through Dana.
6. Propose the swap, confirm in each landlord's window, then open Dana's and the Chens' pages and say yes. The page shows "Ready to apply".

Your changes stay in your own copy of the demo. You can also edit what any household needs and watch the ring change.

To use the chat, add a key for an AI provider in **AI model settings**. Then try: "I can't manage stairs any more. I need a two-bed on the ground floor in Eastfield, near my daughter."

## How it works

- **Code finds the rings, not the model.** Each landlord says which homes would suit its own tenants. Full Circle links them up and looks for closed loops of two to four homes that include the visitor. A landlord's text can't add a home or a match.
- **Three agents help on Full Circle.** The guide talks to the visitor, the needs reader fills in the form, and the explainer describes a ring. They can prepare a step but not take it: the visitor saves the form, allows contact with each landlord, and sends each proposal.
- **Each landlord has its own agent,** the swap desk. The guide can ask it how swaps work there, after the visitor agrees.
- **Agents run in the browser** on the [organisers' runtime](https://github.com/cognizant-ai-labs/agentic-web), copied unchanged. The visitor's key goes to their AI provider and nowhere else.

| Who | Gets | Doesn't get |
| --- | --- | --- |
| A landlord you allow | Bedrooms, floor, area and step-free access of your home, and of homes other allowed landlords list | What you need, or why |
| Full Circle's page | The same facts about each home, and "fits" | Names, addresses, or what other households need |
| Your AI provider, if you chat | What you type, and what the agents read from the page | |

## Run it on your computer

You need Node 22.18 or later, Git and Google Chrome.

```bash
npm install
npm run setup
npm run dev
```

`setup` downloads the organisers' runtime at a fixed version. `dev` builds every site and runs them at http://localhost:8080 to 8084.

| Command | What it does |
| --- | --- |
| `npm test` | Matching and ring rules |
| `npm run e2e` | The whole story in a browser, plus privacy, failures and layout |
| `npm run conformance` | The organisers' Stage 1 check on every local site |
| `npm run types` | Type checks |
| `node scripts/preview-image.mjs` | Retakes the picture shown when someone shares the link |
| `npm run deploy` | Publishes every site to Cloudflare. See the [kit](kit/README.md) for the first time |
| `npm run conformance:live`, `npm run e2e:live` | The same checks on the published sites |

Run `npm run dev` in another terminal before `npm run e2e` or `npm run conformance`.

## Add a landlord

The [landlord kit](kit/README.md) has two paths: build a new demo landlord from this repo, or connect a site you already run. A checker tells you if a site is ready to join.

## Where things are

| Folder | Holds |
| --- | --- |
| `packages/core` | Matching rules, the ring finder and the shared schemas |
| `packages/ui` | Parts both kinds of site use |
| `apps/full-circle` | The Full Circle site and its agents |
| `apps/landlord` | The landlord site, its bridge, its agent and its server |
| `landlords` | One file for each landlord |
| `kit` | How another landlord joins |
| `e2e` | Browser tests |

The sites use Preact and TypeScript. The buildings, city and ring are drawn in code from each home's own facts: the lit windows are on its floor, one for each bedroom, and a step-free home has a ramp. Each landlord's server is a Cloudflare Worker with its own storage, separate for every landlord and every demo visitor.

## Limits

- **This is not permission to move.** Every household must agree, then get written permission from its own landlord.
- **Repeated questions can leak.** Someone who asks a landlord about many different homes could work out what a household needs. Rate limits slow this down but don't stop it.
- **The demo has no sign-in.** Anyone can play any household, on purpose. A real landlord would use its own sign-in.
- **Multi-way swaps already exist.** [HomeSwapper](https://www.mrisoftware.com/uk/products/homeswapper/) offers them on its own platform. What's different here is that the landlords stay independent, with no central platform holding everyone's data. That can matter: when the House Exchange platform [closed in July 2026](https://www.myclarionhousing.com/my-community/community-life/news-stories-and-guides/2026/06/18/house-exchange-is-closing-on-31-july-2026), its users had to make new accounts elsewhere.

## Licence

[Apache License 2.0](LICENSE). Third-party software is listed in [NOTICE](NOTICE).
