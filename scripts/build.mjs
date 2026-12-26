// Builds Full Circle and every landlord in /landlords that has no site of its own.
//   node scripts/build.mjs [local|live]   (local goes to dist/, live to dist-live/)
// Each site gets public files, a network checked by the organisers' build script, headers,
// and its own Worker settings. Addresses come from config/sites.json.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { build } from "vite";
import { litColor, readLandlords, readSites } from "./landlords.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const at = (...parts) => path.join(ROOT, ...parts);
const target = process.argv[2] ?? "local";
/** Live builds stay apart, so a local build is never deployed by mistake. */
const DIST = target === "local" ? "dist" : `dist-${target}`;
const SKILL = at("vendor/agentic-web/skills/agentify-website");
const MODEL_ROUTER = "https://api.otari.ai/api/v1";

const write = (file, text) => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, typeof text === "string" ? text : `${JSON.stringify(text, null, 2)}\n`);
};
const fill = (text, values) =>
  text.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (!(key in values)) throw new Error(`No value for {{${key}}}.`);
    return values[key];
  });

if (!existsSync(SKILL)) throw new Error("The organisers' runtime is missing. Run: node scripts/fetch-runtime.mjs");
const sites = readSites()[target];
if (!sites?.["full-circle"]) throw new Error(`config/sites.json has no "${target}" address for full-circle.`);
const { landlords, areas } = readLandlords(sites);
const built = landlords.filter((l) => l.households);

function manifest({ brand, network, front, description, queries, tools, peers, color }) {
  return {
    brand,
    networks: [{ name: network, front_man: front, hocon: `./${network}.network.json`, description, tags: ["home-swaps", "housing"], sample_queries: queries }],
    llm_router: { base_url: MODEL_ROUTER, mock: false, byok_router: MODEL_ROUTER },
    allowed_peers: peers,
    peer_policy: {
      mode: "closed", deny_origins: [],
      note: peers.length ? "Calls only the landlords in allowed_peers, after the visitor agrees, plus page-local actions." : "Local agents and page-local actions only.",
    },
    agent_mcp: { protocol: "nsdeploy-agent-mcp/v1", network, front_man: front, available: false, reason: "This is a static bundle; a public MCP facade requires an application host." },
    theme: { primary: color },
    linking: { protocol: "nsdeploy-link/v1", exports: [{ network, front_man: front, aliases: [...new Set([network, front])], url: network }], imports: [], link_updates: { mode: "browser-local" } },
    deployment: { mode: "static", self_contained_runtime: true, browser_mock: false, direct_byok: true, direct_mcp_requires_cors: true, public_mcp_facade: false },
    actions: { version: 1, module: "./site-actions.js", bridge: "./bridge/action-bridge.html", agentTools: tools },
  };
}

/** What a landlord's bridge page imports. Listing it lets the browser fetch everything at once, not one import at a time. */
const BRIDGE_MODULES = [
  ...["action-bridge", "action-transport", "form-actions", "discovered-actions", "actions", "web-crypto", "trusted-types"].map((m) => `/runtime/${m}.js`),
  "/bridge/bridge-actions.js", "/bridge/propose-window.js", "/api.js", "/schemas.js", "/config.js", "/swap-rules.js",
];

/**
 * Every module the chat needs, found by following its imports. Listing them in the page lets the
 * browser fetch them at once. The page also names the first one as a script, so it doesn't count
 * as loaded until they are all here. The organisers' check starts soon after the page has loaded,
 * and on a slow connection it used to start before the chat's key field was there. Low priority
 * keeps the needs form first.
 */
const CHAT_MODULES = (() => {
  const found = new Set();
  const follow = (file) => {
    if (found.has(file)) return;
    found.add(file);
    for (const [, next] of readFileSync(path.join(SKILL, "runtime", file), "utf8").matchAll(/^\s*(?:import|export)\b[^;"']*["'](\.[^"']+\.m?js)["']/gm)) follow(path.posix.join(path.posix.dirname(file), next));
  };
  follow("index.js");
  return [...found].map((file) => `./runtime/${file}`).concat("./site-actions.js");
})();

function headers(network, frames, preload = []) {
  const local = target === "local" ? " http://localhost:*" : "";
  const csp = [
    "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data:", "font-src 'self' data:",
    // Visitors choose their own model provider, so any https address is allowed here.
    `connect-src 'self' https:${local}`, `frame-src 'self'${frames.map((f) => ` ${f}`).join("")}`, "worker-src 'self' blob:",
    "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
  ].join("; ");
  const open = ["agent-manifest.json", `${network}.network.json`, "links.json", "agent-mcp.json", ".well-known/nsdeploy.json", ".well-known/nsdeploy-agent.json"];
  return [
    ...["/", "/index.html"].map((p) => `${p}\n  Content-Security-Policy: ${csp}\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff`),
    ...open.map((f) => `/${f}\n  Access-Control-Allow-Origin: *`),
    ...(preload.length ? [`/bridge/action-bridge\n  Link: ${preload.map((m) => `<${m}>; rel=modulepreload`).join(", ")}`] : []),
    "/runtime/sandbox-worker.js\n  Content-Security-Policy: default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'",
  ].join("\n") + "\n";
}

/** Adds the parts every site shares, then runs the organisers' network build and checks. */
function finish(out, network, site) {
  cpSync(path.join(SKILL, "runtime"), path.join(out, "runtime"), { recursive: true });
  // Sets night or day before anything is drawn, so it can't wait for the bundle.
  cpSync(at("packages/ui/look.js"), path.join(out, "look.js"));
  const page = path.join(out, "index.html");
  write(page, readFileSync(page, "utf8")
    .replace("<title>", '<script src="./look.js"></script>\n    <title>')
    .replace("</head>", `${CHAT_MODULES.map((m) => `  <link rel="modulepreload" fetchpriority="low" href="${m}">\n`).join("")}    <script type="module" fetchpriority="low" src="${CHAT_MODULES[0]}"></script>\n  </head>`));
  write(path.join(out, "agent-manifest.json"), site.manifest);
  write(path.join(out, "links.json"), { version: 1, networks: { [network]: {} } });
  write(path.join(out, "_headers"), headers(network, site.frames, site.preload));
  write(path.join(out, `${network}.hocon`), site.hocon);
  const args = [path.join(SKILL, "scripts/build_network.mjs"), path.join(out, `${network}.hocon`), "--manifest", path.join(out, "agent-manifest.json")];
  let report;
  try {
    report = execFileSync(process.execPath, args, { encoding: "utf8", stdio: "pipe" }) ;
  } catch (error) {
    throw new Error(`${network}: ${error.stdout}${error.stderr}`);
  }
  for (const line of report.split("\n")) if (/WARNING|ERROR/.test(line)) console.log(`${network}: ${line}`);
}

const bundle = (app) => build({
  root: at("apps", app), base: "./", logLevel: "warn", configFile: false,
  build: { outDir: at(DIST, ".base", app), emptyOutDir: true, target: "es2022", modulePreload: { polyfill: false }, chunkSizeWarningLimit: 700 },
});

// Only the public files: a running "wrangler dev" keeps its own files next to them.
for (const id of Object.keys(sites)) rmSync(at(DIST, id, "public"), { recursive: true, force: true });
await Promise.all([bundle("full-circle"), bundle("landlord")]);

const FONTS = {
  text: "funnel-sans/files/funnel-sans-latin-wght-normal.woff2",
  display: "funnel-display/files/funnel-display-latin-wght-normal.woff2",
};
/** A small building in the landlord's color, with its lights on. */
const icon = (tone, lit) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path fill="${lit}" d="M32 4l22 11-22 11L10 15z"/><path fill="${tone}" d="M10 15l22 11v35L10 50z"/><path fill="${tone}" d="M54 15L32 26v35l22-11z"/><path fill="#04202b" opacity=".4" d="M54 15L32 26v35l22-11z"/><path fill="#ffc95c" d="M14 28l6 3v9l-6-3zM23 32.500l6 3v9l-6-3zM35 35.500l6-3v9l-6 3z"/></svg>\n`;

for (const l of built) {
  const out = at(DIST, l.id, "public");
  const { network } = l;
  cpSync(at(DIST, ".base/landlord"), out, { recursive: true });
  const values = { NAME: l.name, BLURB: l.blurb, NETWORK: network };
  write(path.join(out, "index.html"), fill(readFileSync(path.join(out, "index.html"), "utf8"), values));
  // Public facts only. Households and their needs go in the Worker, never in these files.
  write(path.join(out, "site.json"), { id: l.id, name: l.name, blurb: l.blurb, color: l.color, building: l.building, fullCircle: sites["full-circle"], areas });
  write(path.join(out, "config.js"), `export const NAME = ${JSON.stringify(l.name)};\nexport const CALLERS = ${JSON.stringify([sites["full-circle"]])};\n`);
  write(path.join(out, "theme.css"), `html:root { --brand: ${l.color}; --brand-lit: ${litColor(l.color)}; }\n[data-tone="${l.id}"] { --tone: ${l.color}; --lit: ${litColor(l.color)}; }\n`);
  write(path.join(out, "icon.svg"), icon(l.color, litColor(l.color)));
  // The confirmation window has no bundle, so its fonts need fixed names.
  for (const [name, file] of Object.entries(FONTS)) cpSync(at("node_modules/@fontsource-variable", file), path.join(out, "fonts", `${name}.woff2`));
  finish(out, network, {
    hocon: fill(readFileSync(at("apps/landlord/network.hocon"), "utf8"), values),
    frames: [],
    preload: BRIDGE_MODULES,
    manifest: manifest({
      brand: `${l.name} swap desk`, network, front: "swap_desk", color: l.color, peers: [],
      description: `Ask ${l.name} which homes are open to swaps and how a swap works.`,
      queries: ["Which homes are open to swaps?", "Do you have anything on the ground floor?", "How long does permission take?", "Can you approve my swap?"],
      tools: ["list_homes", "get_swap_rules", "get_proposal_status"],
    }),
  });
  write(at(DIST, l.id, "wrangler.json"), {
    name: `${l.id}-swaps`, main: "../../apps/landlord/worker/index.ts", compatibility_date: "2026-12-01", workers_dev: true,
    alias: { "landlord-config": `../../landlords/${l.id}.json` },
    assets: { directory: "./public", binding: "ASSETS", run_worker_first: ["/api/*"] },
    durable_objects: { bindings: [{ name: "SESSIONS", class_name: "LandlordSession" }] },
    migrations: [{ tag: "v1", new_sqlite_classes: ["LandlordSession"] }],
    ratelimits: [{ name: "LIMITER", namespace_id: String(1001 + built.indexOf(l)), simple: { limit: 300, period: 60 } }],
    observability: { enabled: true },
  });
}

const out = at(DIST, "full-circle/public");
cpSync(at(DIST, ".base/full-circle"), out, { recursive: true });
write(path.join(out, "index.html"), fill(readFileSync(path.join(out, "index.html"), "utf8"), { URL: sites["full-circle"] }));
const visitor = built.flatMap((l) => l.households.map((h) => ({ ...h, landlord: l.id }))).find((h) => h.visitor);
write(path.join(out, "site.json"), {
  areas,
  landlords: landlords.map((l) => ({ id: l.id, name: l.name, prefix: l.prefix, color: l.color, building: l.building, url: l.url })),
  visitor: { landlord: visitor.landlord, home: visitor.home },
  // For the labelled demo guide only. The search never uses names.
  demoPeople: built.flatMap((l) => l.households.map((h) => ({ name: h.name, home: h.home.id, landlord: l.id }))),
});
write(path.join(out, "theme.css"), `${landlords.map((l) => `[data-tone="${l.id}"] { --tone: ${l.color}; --lit: ${litColor(l.color)}; }`).join("\n")}\n`);
const partners = landlords.map((l) => ({ ...l, networkUrl: `${l.url}/${l.network}` }));
finish(out, "full_circle", {
  hocon: fill(readFileSync(at("apps/full-circle/network.hocon"), "utf8"), {
    AREAS: areas.join(", "),
    LANDLORD_IDS: landlords.map((l) => l.id).join(", "),
    LINK_LABELS: partners.map((l) => `"${l.networkUrl}": "${l.name}"`).join(",\n        "),
    PARTNER_URLS: partners.map((l) => `"${l.networkUrl}"`).join(", "),
    PARTNER_LINES: partners.map((l) => `- ${l.network} is ${l.name}: ${l.url}/`).join("\n"),
  }),
  frames: landlords.map((l) => l.url),
  manifest: manifest({
    brand: "Full Circle guide", network: "full_circle", front: "guide", color: "#1b3bff", peers: landlords.map((l) => l.url),
    description: "Tell me what you need from your next home, and I'll help you find a ring of swaps across landlords.",
    queries: [
      "I can't manage stairs any more. I need a two-bed on the ground floor in Eastfield, near my daughter.",
      "Which landlords have we asked so far?",
      "Why does this ring work for me?",
      "How do swaps work at Harbour Housing?",
      "Can you approve my swap?",
    ],
    tools: ["get_search_state", "draft_needs", "open_landlord_request", "open_proposal"],
  }),
});
write(at(DIST, "full-circle/wrangler.json"), {
  name: "full-circle", compatibility_date: "2026-12-01", workers_dev: true, assets: { directory: "./public" },
});
rmSync(at(DIST, ".base"), { recursive: true });
console.log(`Built ${built.length + 1} sites for ${target}.`);
