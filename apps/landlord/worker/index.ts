import { Hono, type Context } from "hono";
import { z } from "zod";
import { checkFitsRequest, homeId, needsSchema, proposalId, proposeRequest, sessionCode } from "@full-circle/core";
import type { LandlordSession } from "./store.ts";

export { LandlordSession } from "./store.ts";

type Env = { Bindings: { SESSIONS: DurableObjectNamespace<LandlordSession>; LIMITER: RateLimit; ASSETS: Fetcher } };
const app = new Hono<Env>();
const MAX_BODY = 20_000;
/** The code used when a caller gives none, such as another site's assistant. Nobody can change it. */
const SHARED_SESSION = "SHAREDDEMX";

const GETS = new Set(["/api/list_homes", "/api/proposal_status"]);

/**
 * Only this site's own pages call the API: the public page, and the bridge page that
 * partner sites load. A browser on another site is refused. A script can still call it,
 * so the limits here hold without trusting the caller.
 */
app.use("/api/*", async (c, next) => {
  const read = c.req.method === "GET" && GETS.has(c.req.path);
  if (!read && c.req.method !== "POST") return c.json({ error: "Use POST." }, 405);
  // Browsers send no Origin with a same-site GET, so those are checked by Sec-Fetch-Site.
  const ownSite = read ? c.req.header("Sec-Fetch-Site") === "same-origin" : c.req.header("Origin") === new URL(c.req.url).origin;
  if (!ownSite) return c.json({ error: "Call this from the landlord's own site." }, 403);
  if (!read && !c.req.header("Content-Type")?.startsWith("application/json")) return c.json({ error: "Send JSON." }, 415);
  const { success } = await c.env.LIMITER.limit({ key: c.req.header("CF-Connecting-IP") ?? "local" });
  if (!success) return c.json({ error: "Too many questions. Wait a minute and try again." }, 429);
  await next();
  c.header("Cache-Control", "no-store");
});

const READS = new Set(["/api/list_homes", "/api/check_fits", "/api/proposal_status", "/api/review"]);

function route<S extends z.ZodType<{ session: string }>>(
  path: string,
  schema: S,
  run: (store: DurableObjectStub<LandlordSession>, body: z.output<S>, c: Context<Env>) => Promise<Response>,
) {
  app.on(GETS.has(path) ? "GET" : "POST", path, async (c) => {
    let json: unknown = c.req.query();
    if (c.req.method === "POST") {
      const text = await c.req.text();
      if (text.length > MAX_BODY) return c.json({ error: "The request is too large." }, 413);
      try {
        json = JSON.parse(text);
      } catch {
        return c.json({ error: "The request isn't valid JSON." }, 400);
      }
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, 400);
    if (parsed.data.session === SHARED_SESSION && !READS.has(path)) {
      return c.json({ error: "The shared demo can't be changed. Open this site with your own demo code." }, 403);
    }
    const store = c.env.SESSIONS.get(c.env.SESSIONS.idFromName(parsed.data.session));
    return run(store, parsed.data, c);
  });
}

const session = z.strictObject({ session: sessionCode });

route("/api/list_homes", session, async (store, _, c) => c.json({ homes: await store.listHomes() }));
route("/api/check_fits", checkFitsRequest, async (store, body, c) => {
  const answers = await store.checkFits(body.homes);
  return answers ? c.json({ answers }) : c.json({ error: "Too many checks. Wait a minute and try again." }, 429);
});
route("/api/proposal_status", session.extend({ proposal: proposalId }), async (store, body, c) =>
  c.json(await store.proposalStatus(body.proposal)));
route("/api/review", proposeRequest, async (store, body, c) => c.json(await store.review(body.moves)));
route("/api/propose", proposeRequest, async (store, body, c) => c.json(await store.propose(body.proposal, body.moves)));

route("/api/demo/households", session, async (store, _, c) => c.json({ households: await store.demoHouseholds() }));
route("/api/demo/needs", session.extend({ home: homeId, needs: needsSchema }), async (store, body, c) =>
  c.json({ ok: await store.demoSetNeeds(body.home, body.needs) }));
route("/api/demo/withdraw", session.extend({ home: homeId, withdrawn: z.boolean() }), async (store, body, c) =>
  c.json({ ok: await store.demoSetWithdrawn(body.home, body.withdrawn) }));
route("/api/demo/answer", session.extend({ proposal: proposalId, home: homeId, answer: z.enum(["yes", "no"]) }), async (store, body, c) =>
  c.json(await store.demoAnswer(body.proposal, body.home, body.answer)));
route("/api/demo/expire", session.extend({ proposal: proposalId }), async (store, body, c) =>
  c.json({ ok: await store.demoExpire(body.proposal) }));
route("/api/demo/reset", session, async (store, _, c) => {
  await store.demoReset();
  return c.json({ ok: true });
});

app.notFound((c) => c.json({ error: "Not found." }, 404));
app.onError((error, c) => {
  console.error(error);
  return c.json({ error: "Something went wrong here. Nothing was confirmed." }, 500);
});

export default app;
