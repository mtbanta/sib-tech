// The size of the start-up reading before (a commit) and after (the files on disk). Tokens are an ESTIMATE, not a measurement:
// characters divided by 2.69, the ratio in Michael's one /context reading of CLAUDE.md (62,968 characters, 23.4k tokens; C2 log archive 5,
// "Michael's /context figure for CLAUDE.md"). His next /context figure after a restart would turn it into a measurement.
// Usage: node builds/session-tools/startup-size.mjs <base commit>
// Since entry 221 (2026-12-21) a session reads the index of the decisions file at the start, not the file; it also prints each area's entries.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { AREAS, compareIndex } from "./decisions-index-common.mjs";
const root = path.resolve(import.meta.dirname, "..", "..");
const PER_TOKEN = 62968 / 23400;
const size = (s) => ({ bytes: Buffer.byteLength(s), tokens: Math.round(s.length / PER_TOKEN) });
const old = (f) => execFileSync("git", ["-C", root, "show", `${process.argv[2]}:${f}`], { encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "ignore"] });
const now = (f) => readFileSync(path.join(root, f), "utf8");
const DIF = "builds/c2-decisions-in-force.md", INDEX = "builds/c2-decisions-index.md";
const had = (f) => { try { return old(f); } catch { return null; } };
const indexBefore = had(INDEX);
let saved = 0, was = 0;
for (const f of ["CLAUDE.md", "PROJECT_STATE.md", "builds/build-c2-log.md", INDEX]) {
  // Before the index existed, the whole decisions file stood in its place.
  const a = size(f === INDEX ? indexBefore ?? old(DIF) : old(f)), b = size(now(f));
  saved += a.tokens - b.tokens; was += a.tokens;
  console.log(`${f}${f === INDEX && indexBefore === null ? " (before: the whole decisions file)" : ""}: ${a.bytes} bytes (about ${a.tokens} tokens) before, ${b.bytes} (about ${b.tokens}) after`);
}
console.log(`total: about ${was} tokens before, ${was - saved} after; saved: about ${saved} a session`);
const { entries, rows, problems } = compareIndex(now(DIF), now(INDEX));
if (problems.length) console.log(`the index and the decisions file differ (${problems.length}); the area figures below may miss entries`);
for (const area of AREAS) {
  const text = entries.filter((e) => rows.some((r) => r.n === e.n && r.areas.includes(area))).map((e) => e.text);
  console.log(`full entries, ${area}: ${text.length} entries, about ${size(text.join("\n\n")).tokens} tokens`);
}
console.log(`the whole decisions file: ${entries.length} entries, about ${size(now(DIF)).tokens} tokens`);
