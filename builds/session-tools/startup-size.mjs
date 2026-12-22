// The size of the start-up reading before (a commit) and after (the files on disk). Tokens are an ESTIMATE, not a measurement:
// characters divided by 2.69, the ratio in Michael's one /context reading of CLAUDE.md (62,968 characters, 23.4k tokens; C2 log archive 5,
// "Michael's /context figure for CLAUDE.md"). His next /context figure after a restart would turn it into a measurement.
// Usage: node builds/session-tools/startup-size.mjs <base commit>
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "..", "..");
const PER_TOKEN = 62968 / 23400;
const size = (s) => ({ bytes: Buffer.byteLength(s), tokens: Math.round(s.length / PER_TOKEN) });
const old = (f) => execFileSync("git", ["-C", root, "show", `${process.argv[2]}:${f}`], { encoding: "utf8", maxBuffer: 1 << 26 });
const now = (f) => readFileSync(path.join(root, f), "utf8");
let saved = 0, was = 0;
for (const f of ["CLAUDE.md", "PROJECT_STATE.md", "builds/build-c2-log.md", "builds/c2-decisions-in-force.md"]) {
  const a = size(old(f)), b = size(now(f));
  saved += a.tokens - b.tokens; was += a.tokens;
  console.log(`${f}: ${a.bytes} bytes (about ${a.tokens} tokens) before, ${b.bytes} (about ${b.tokens}) after`);
}
console.log(`total: about ${was} tokens before, ${was - saved} after; saved by the trim: about ${saved} a session`);
