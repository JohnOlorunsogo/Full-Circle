// Fetches the organisers' repository, pinned, into vendor/ (not committed).
//   node scripts/fetch-runtime.mjs [commit]
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";

const COMMIT = process.argv[2] ?? "2775370b561495317472a1edaf879d1dbf28f353";
const dir = path.resolve(import.meta.dirname, "../vendor/agentic-web");
mkdirSync(dir, { recursive: true });
const git = (...args) => execFileSync("git", ["-C", dir, ...args], { stdio: "inherit" });
git("init", "-q");
git("fetch", "-q", "--depth", "1", "https://github.com/cognizant-ai-labs/agentic-web.git", COMMIT);
git("checkout", "-q", "FETCH_HEAD");
