// Runs the organisers' Stage 1 check on every site at once and prints what needs attention.
//   node scripts/conformance.mjs [local|live]
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const target = process.argv[2] ?? "local";
const sites = Object.entries(JSON.parse(readFileSync(path.join(root, "config/sites.json"), "utf8"))[target]);
if (sites.length === 0) throw new Error(`config/sites.json has no ${target} addresses.`);
const script = path.join(root, "vendor/agentic-web/conformance/check_site.mjs");

const results = await Promise.all(sites.map(([id, url]) => new Promise((done) => {
  const args = [script, `${url}/`, ...(target === "local" ? ["--local-site"] : [])];
  execFile(process.execPath, args, { maxBuffer: 1e7 }, (error, stdout, stderr) => {
    const out = stdout + stderr;
    const notes = out.split("\n").filter((l) => /^(WARN|FAIL|ERROR|Result)/.test(l));
    done(`${error ? "FAILED" : "passed"}  ${id}  ${url}\n${notes.map((n) => `  ${n}`).join("\n")}`);
    if (error) process.exitCode = 1;
  });
})));
console.log(results.join("\n"));
