// Runs all five built sites on this computer. Stop with Ctrl+C.
//   node scripts/serve.mjs [site ...]
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const sites = JSON.parse(readFileSync(path.join(ROOT, "config/sites.json"), "utf8")).local;
const wanted = process.argv.slice(2);
const ids = Object.keys(sites).filter((id) => wanted.length === 0 || wanted.includes(id));
const children = ids.map((id) => {
  const port = Number(new URL(sites[id]).port);
  const child = spawn(path.join(ROOT, "node_modules/.bin/wrangler"), [
    "dev", "-c", path.join(ROOT, "dist", id, "wrangler.json"), "--port", String(port), "--inspector-port", String(port + 1000),
    "--persist-to", path.join(ROOT, ".wrangler/state", id), "--show-interactive-dev-session=false", "--log-level", "warn",
  ], { stdio: "inherit", env: { ...process.env, WRANGLER_SEND_METRICS: "false" } });
  child.on("exit", (code) => { if (code) console.error(`${id} stopped with code ${code}.`); });
  return child;
});
const stop = () => { for (const c of children) c.kill(); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
for (const id of ids) {
  const url = `${sites[id]}/agent-manifest.json`;
  for (let i = 0; ; i++) {
    if (await fetch(url).then((r) => r.ok, () => false)) break;
    if (i > 120) { console.error(`${id} did not start.`); stop(); process.exit(1); }
    await new Promise((r) => setTimeout(r, 250));
  }
  console.log(`${id}: ${sites[id]}`);
}
console.log("All sites are up.");
