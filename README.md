<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/images/banner-day.webp">
  <img src="docs/images/banner-night.webp" alt="Full Circle: home swaps no two families could make alone. Three homes from three landlords stand on one ring, and everyone is on their way to the next home.">
</picture>

# Full Circle

**Three families, three landlords, no direct swap. Full Circle finds the ring that moves all three.**

[**Open the live demo**](https://full-circle.olorunsogojohn6.workers.dev) (no AI key needed) &nbsp; [Try the story](#try-it) &nbsp; [How it works](#how-it-works) &nbsp; [Add a landlord](kit/README.md)

A social housing tenant can swap homes with another tenant, but only if each wants the other's home. In a ring, A moves to B's home, B to C's, and C to A's. Full Circle finds those rings across landlords that share no system. Each landlord keeps its own site, its own records and its own agent. The visitor's browser asks them and works out the ring.

Built for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/). Every person, home and landlord here is made up. No real landlord has been asked to take part.

## Why it matters

In England, [365,000 social renting households are overcrowded, while 389,000 have bedrooms to spare](https://www.gov.uk/government/statistics/chapters-for-english-housing-survey-2024-to-2025-headline-findings-on-housing-quality-and-energy-efficiency/chapter-1-housing-quality) (2024-25). Swapping is one way to move without waiting for an empty home, and social landlords [must offer a free service that shows tenants as many matches as practicable](https://assets.publishing.service.gov.uk/media/660c0ad967958c0011365a58/April_2024_-_Tenancy_Standard_FINAL.pdf).

A direct swap needs a perfect pair. A ring doesn't, and councils such as [Swindon](https://www.swindon.gov.uk/download/downloads/id/12138/housing_policy_-_mutual_exchange_policy_-_march_2026.pdf) already accept swaps between three or more tenants. The hard part is finding one when every landlord keeps its own records.

## Try it

![A short film. Amara's home and one that suits her stand on the ring, with no way back. A third landlord answers and the ring closes. One home drops out, its lights go off and the ring opens. A fourth landlord answers, and a new ring closes.](docs/images/story.webp)

You are Amara, who can't manage stairs any more.

1. Open [Full Circle](https://full-circle.olorunsogojohn6.workers.dev) and save what you need. The form is already filled in for Amara.
2. Ask Eastfield Council. A home suits you, but nobody there needs yours.
3. Ask Harbour Housing. **The ring closes.**
4. In the demo guide, open Ben's page and withdraw his home. Go back, and the ring opens.
5. Ask Millbrook Trust. A new ring closes through Dana.
6. Propose the swap, confirm in each landlord's window, then open Dana's and the Chens' pages and say yes. The page shows "Ready to apply".

Your changes stay in your own copy of the demo. You can also edit what any household needs and watch the ring change. The round button at the top turns the city from night to day.

To use the chat, add a key for an AI provider in **AI model settings**. Then try: "I can't manage stairs any more. I need a two-bed on the ground floor in Eastfield, near my daughter."

## Five separate sites

Each landlord has its own address, its own server and its own agent.

| [Northgate Homes](https://northgate-swaps.olorunsogojohn6.workers.dev) | [Eastfield Council](https://eastfield-swaps.olorunsogojohn6.workers.dev) | [Harbour Housing](https://harbour-swaps.olorunsogojohn6.workers.dev) | [Millbrook Trust](https://millbrook-swaps.olorunsogojohn6.workers.dev) |
| --- | --- | --- | --- |
| [![Northgate's homes: two blue towers](docs/images/site-northgate.webp)](https://northgate-swaps.olorunsogojohn6.workers.dev) | [![Eastfield's homes: two green terraces with solar roofs](docs/images/site-eastfield.webp)](https://eastfield-swaps.olorunsogojohn6.workers.dev) | [![Harbour's homes: three orange wharf buildings](docs/images/site-harbour.webp)](https://harbour-swaps.olorunsogojohn6.workers.dev) | [![Millbrook's homes: two pink stepped courts](docs/images/site-millbrook.webp)](https://millbrook-swaps.olorunsogojohn6.workers.dev) |

The fifth is [Full Circle](https://full-circle.olorunsogojohn6.workers.dev) itself. Every building is drawn from its home's own facts: the lit windows are on its floor, one for each bedroom, and a step-free home has a ramp.

## How it works

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/images/how-it-works-day.webp">
  <img src="docs/images/how-it-works-night.webp" alt="Your browser sends basic facts about homes to each of four landlords. Each one sends back its homes and which ones fit. No landlord gets what you need or why, tested code finds the ring, and nobody sits in the middle.">
</picture>

- **Code finds the rings, not the model.** Each landlord says which homes would suit its own tenants. Full Circle links them up and looks for closed loops of two to four homes that include the visitor. A landlord's text can't add a home or a match.
- **Three agents help on Full Circle.** The guide talks to the visitor, the needs reader fills in the form, and the explainer describes a ring. They can prepare a step but not take it: the visitor saves the form, allows contact with each landlord, and sends each proposal.
- **Each landlord has its own agent,** the swap desk. The guide can ask it how swaps work there, after the visitor agrees.
- **Agents run in the browser** on the [organisers' runtime](https://github.com/cognizant-ai-labs/agentic-web), copied unchanged. The visitor's key goes to their AI provider and nowhere else.

| Who | Gets | Doesn't get |
| --- | --- | --- |
| A landlord you allow | Bedrooms, floor, area and step-free access of your home, and of homes other allowed landlords list | What you need, or why |
| Full Circle's page | The same facts about each home, and "fits" | Names, addresses, or what other households need |
| Your AI provider, if you chat | What you type, and what the agents read from the page | |

## Bring your own landlord

The [landlord kit](kit/README.md) has two paths: build a new demo landlord from this repo, or connect a site you already run by sharing four actions. A checker tells you if a site is ready to join.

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
| `node scripts/pictures.mjs` | Retakes every picture on this page |
| `npm run deploy` | Publishes every site to Cloudflare. See the [kit](kit/README.md) for the first time |
| `npm run guide:try -- --model google/gemma-4-12b` | The guide with a real model running on your computer, such as one in LM Studio. No key needed |
| `npm run conformance:live`, `npm run e2e:live` | The same checks on the published sites |

Run `npm run dev` in another terminal before `npm run e2e`, `npm run guide:try` or `npm run conformance`.

## Where things are

| Folder | Holds |
| --- | --- |
| `packages/core` | Matching rules, the ring finder and the shared schemas |
| `packages/ui` | Parts both kinds of site use |
| `apps/full-circle` | The Full Circle site and its agents |
| `apps/landlord` | The landlord site, its bridge, its agent and its server |
| `landlords` | One file for each landlord |
| `kit` | How another landlord joins |
| `scripts` | Building, publishing, checking, and taking the pictures |
| `e2e` | Browser tests |

The sites use Preact, TypeScript and three.js. Each landlord's server is a Cloudflare Worker with its own storage, separate for every landlord and every demo visitor.

## Limits

- **This is not permission to move.** Every household must agree, then get written permission from its own landlord.
- **Repeated questions can leak.** Someone who asks a landlord about many different homes could work out what a household needs. Rate limits slow this down but don't stop it.
- **The demo has no sign-in.** Anyone can play any household, on purpose. A real landlord would use its own sign-in.
- **Multi-way swaps already exist.** [HomeSwapper](https://www.mrisoftware.com/uk/products/homeswapper/) offers them on its own platform. What's different here is that the landlords stay independent, with no central platform holding everyone's data. That can matter: when the House Exchange platform [closed in July 2026](https://www.myclarionhousing.com/my-community/community-life/news-stories-and-guides/2026/06/18/house-exchange-is-closing-on-31-july-2026), its users had to make new accounts elsewhere.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). To report a security or privacy problem, see [SECURITY.md](SECURITY.md).

## Licence

[Apache License 2.0](LICENSE). Third-party software is listed in [NOTICE](NOTICE).
