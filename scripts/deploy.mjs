// Builds and publishes every built site to your Cloudflare account. Run "npx wrangler login" first.
//   node scripts/deploy.mjs <account-subdomain>
// The subdomain is the part before .workers.dev. It is saved in config/sites.json, so later runs need no argument.
import { execFile, execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const file = path.join(root, "config/sites.json");
const config = JSON.parse(readFileSync(file, "utf8"));
const subdomain = process.argv[2];
if (subdomain) {
  if (!/^[a-z0-9-]+$/.test(subdomain)) throw new Error("Give only the subdomain, such as my-account.");
  // Same names as in each site's wrangler.json.
  const worker = (id) => (id === "full-circle" ? id : `${id}-swaps`);
  config.live = Object.fromEntries(Object.keys(config.local).map((id) => [id, `https://${worker(id)}.${subdomain}.workers.dev`]));
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
}
const ids = Object.keys(config.live);
if (ids.length === 0) throw new Error("Give your workers.dev subdomain the first time: node scripts/deploy.mjs <subdomain>");

execFileSync(process.execPath, [path.join(root, "scripts/build.mjs"), "live"], { stdio: "inherit" });
// Landlords first, so Full Circle never points at a site that isn't there yet.
const publish = (id) => new Promise((done, fail) => {
  execFile("npx", ["wrangler", "deploy", "--config", `dist-live/${id}/wrangler.json`], { cwd: root, maxBuffer: 1e7 }, (error, stdout, stderr) => {
    if (error) return fail(new Error(`${id} was not published.\n${stdout}${stderr}`));
    console.log(`Published ${id}`);
    done();
  });
});
await Promise.all(ids.filter((id) => id !== "full-circle").map(publish));
await publish("full-circle");
console.log(`\nLive:\n${ids.map((id) => `  ${config.live[id]}/`).join("\n")}\n\nNow run: npm run conformance:live`);
