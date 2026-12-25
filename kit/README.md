<picture>
  <source media="(prefers-color-scheme: light)" srcset="../docs/images/how-it-works-day.webp">
  <img src="../docs/images/how-it-works-night.webp" alt="Full Circle runs in the visitor's browser and asks each landlord's own site. Each landlord keeps its own site, records and agent.">
</picture>

# Landlord kit

This kit lets another landlord join Full Circle. You keep your own site, your own records and your own rules. Full Circle's page asks your site two things, in the visitor's browser, after the visitor agrees:

1. Which homes are open to swaps?
2. Would any of these other homes suit your tenants?

You answer the second one with "fits" or nothing. You never send a name, an address, or what a tenant needs.

There are two ways to join:

| | Use it when | Work |
| --- | --- | --- |
| [A. Build a site from this repo](#a-build-a-site-from-this-repo) | You want a working demo landlord | About five commands |
| [B. Connect a site you already run](#b-connect-a-site-you-already-run) | You have your own site and tenant records | Four actions on your site, backed by your server |

You need Node 22.18 or later, Git and Google Chrome. Set up once, from the top folder:

```bash
npm install
npm run setup
```

## A. Build a site from this repo

**1. Add the landlord.** Give an id, a name, a three-letter prefix for home references, a color and an area:

```bash
npm run landlord:new -- riverside "Riverside Homes" RIV "#7a2048" "Riverside"
```

This writes `landlords/riverside.json` with two made-up households, and picks an address for it in `config/sites.json`.

**2. Edit the households** in `landlords/riverside.json`. Each has a home and what that household needs:

```json
{
  "name": "Sam",
  "home": { "id": "RIV-101", "area": "Riverside", "bedrooms": 2, "floor": 0, "stepFree": true },
  "needs": { "areas": ["Eastfield"], "minBedrooms": 2, "maxBedrooms": 3, "maxFloor": null, "stepFree": false }
}
```

- Floor `0` is the ground floor. `maxFloor: null` means any floor.
- Use made-up people only. This file goes into the landlord's own server, never into its public pages, but it is still in the repo.
- `"building"` picks how your homes are drawn: `tower`, `terrace`, `wharf` or `court`.
- Leave `"visitor": true` where it is, in Northgate's file. It marks the person the demo follows.

The build checks the file and tells you what to fix.

**3. Run every site on your computer:**

```bash
npm run dev
```

The new landlord appears on Full Circle at http://localhost:8080, with its own site at the address from step 1. If the sites were already running, stop them first and start them again.

**4. Check it** from another terminal, using the address from step 1:

```bash
npm run landlord:check -- http://localhost:8085
```

**5. Publish.** You need a Cloudflare account. The free plan is enough for a demo. The first time, sign in and give your `workers.dev` subdomain:

```bash
npx wrangler login
```

```bash
npm run deploy -- your-subdomain
```

After that, `npm run deploy` is enough. Then run the organisers' check on every live site:

```bash
npm run conformance:live
```

To remove a landlord, delete its file in `landlords/` and its lines in `config/sites.json`, then build again. A site you already published stays online until you delete it from your Cloudflare account.

## B. Connect a site you already run

Your site needs an agent network and an action bridge. The organisers' [agentify-website skill](https://github.com/cognizant-ai-labs/agentic-web/tree/main/skills/agentify-website) adds both to an existing site, and its [linking guide](https://github.com/cognizant-ai-labs/agentic-web/blob/main/skills/agentify-website/references/linking.md) explains the bridge. Then:

**1. Share these four actions** in your `bridge/bridge-actions.js`. Copy ours from [`apps/landlord/public/bridge/`](../apps/landlord/public/bridge/) and point them at your server.

| Action | Kind | It gets | It returns |
| --- | --- | --- | --- |
| `list_homes` | read | `{ session }` | `{ homes: [Home] }`, 40 at most |
| `check_fits` | read | `{ session, homes: [Home] }`, 1 to 40 homes | `{ answers: [{ home, fits: [homeId] }] }` |
| `get_proposal_status` | read | `{ session, proposal }` | `{ known, households: [{ home, answer }], expiresAt }` |
| `propose_ring` | irreversible, confirmed in your window | `{ session, proposal, moves: [{ from, to: Home }] }`, 2 to 4 moves | `{ ok: true, reference }` or `{ ok: false, reason }` |

- **Home** is exactly `{ id, area, bedrooms, floor, stepFree }`. An id is your three letters, a dash and three digits, such as `RIV-101`.
- **`check_fits`** has one answer for each of *your* open homes, with an empty `fits` if nothing suits. Full Circle takes a home you leave out as withdrawn. `fits` lists which of the homes you were sent would suit the household living there. Leave out the reason.
- **`answer`** is `waiting`, `yes`, `no` or `expired`. For a proposal you don't know, return `{ known: false, households: [], expiresAt: null }`.
- **`proposal`** is a UUID. Full Circle may send the same one twice, after a dropped connection for example. Keep the first and return the same reference.
- **`reference`** looks like `RIV-SWAP-1A2B3C`: your prefix, then six characters from `0-9` and `A-F`.
- **`session`** separates demo visitors. A real landlord can ignore it.

The exact schemas are in [`packages/core/src/schemas.ts`](../packages/core/src/schemas.ts). Full Circle ignores a reply that doesn't match them, and any home that doesn't start with your prefix.

**2. Keep these rules.** They are what makes the network safe for tenants.

- Match on your server. Bridge files are public, so a tenant's needs must never reach them.
- Set `callerOrigins` to Full Circle's exact address, not `"*"`. That only limits browsers, so limit how often your server answers too. Many small questions could reveal what a household needs.
- Set `confirmsInWindow: true` on `propose_ring`, and save nothing until the visitor confirms in your window.
- Check the moves again on your server when you save them. Use your own facts for your own homes.
- Collect each tenant's yes or no on your own site, with your own sign-in. The demo's "View the site as" switch is not a sign-in.
- A proposal is not permission to move. Say so in your window.

**3. Check your site.** Give the address of the Full Circle site you allowed:

```bash
npm run landlord:check -- https://your-site.example --from https://full-circle.example
```

It reads your homes and tries things that must fail, such as an unknown site asking questions. It never confirms a swap. Fix every `FAIL` line.

**4. Ask Full Circle to add you.** Whoever runs the Full Circle site adds one file, `landlords/yourname.json`, and publishes it:

```json
{
  "id": "yourname", "name": "Your Homes", "prefix": "YOU", "color": "#7a2048", "building": "tower",
  "site": "https://your-site.example",
  "network": "your_network_name",
  "areas": ["Riverside"]
}
```

`network` is the name in your `agent-manifest.json`. `areas` are the places visitors can pick because you have homes there. Nothing about your tenants goes in this file.

## What the visitor's browser does

```text
Full Circle's page                 Your site                Your server
  visitor agrees
  list_homes      ── bridge ──>    bridge page   ──────>    homes open to swaps
  check_fits      ── bridge ──>    bridge page   ──────>    compares with private needs
  works out rings here             <── "fits" only ──
  propose_ring    ── window ──>    your window   ──────>    saved after the visitor confirms
```

Full Circle has no server of its own that sees any of this.
