// Proof of split 30 of the C2 log (Michael's archiving rule of 2026-12-01: "prove with a script that the archive's body plus the log's body
// equal the old file byte for byte"). Written apart from the script that made the split; it shares no code with it.
// Usage: node builds/session-tools/check-split30.mjs <base commit> [<commit holding the split>]
// With one argument it reads the working files; with two, it reads both files as committed at the second commit (the live log is then
// compared only up to its length at that commit, so later entries do not matter).
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const REPO = new URL("../..", import.meta.url).pathname.replace(/\/$/, "");
const [base, at] = process.argv.slice(2);
if (!base) throw new Error("usage: check-split30.mjs <base commit> [<commit holding the split>]");
const show = (rev, file) => execFileSync("git", ["-C", REPO, "show", `${rev}:${file}`], { encoding: "utf8", maxBuffer: 64 << 20 });
const read = (file) => (at ? show(at, file) : readFileSync(`${REPO}/${file}`, "utf8"));
const old = show(base, "builds/build-c2-log.md");
const archive = read("builds/build-c2-log-archive-30.md");
const live = read("builds/build-c2-log.md");
const fails = [];
const ok = (cond, what) => { if (!cond) fails.push(what); else console.log("ok  " + what); };

// 1. The archive: a header line, a blank line, the index, a blank line, then the old log byte for byte.
const oldLines = old.split("\n");
const heads = [];
let fence = false;
for (const l of oldLines) {
  if (l.startsWith("```")) fence = !fence;
  if (fence) continue;
  if (l.startsWith("## ")) heads.push("- " + l.slice(3));
  else if (l.startsWith("### ")) heads.push("  - " + l.slice(4));
  else if (l.startsWith("#### ")) heads.push("    - " + l.slice(5)); // group 2 round 1, finding 2: level 4 too, as archive 23
}
const a = archive.split("\n");
ok(a[0].startsWith("**Header of split 30,"), "archive: line 1 is the split 30 header");
ok(a[1] === "", "archive: line 2 is blank");
ok(JSON.stringify(a.slice(2, 2 + heads.length)) === JSON.stringify(heads), `archive: the index lists all ${heads.length} headings of the old log at levels 2 to 4 (## to ####, outside code fences), in order`);
ok(a[2 + heads.length] === "", "archive: a blank line follows the index");
const body = a.slice(3 + heads.length).join("\n");
ok(body === old, `archive: its body equals the log at ${base} byte for byte (${Buffer.byteLength(old)} bytes, ${oldLines.length - 1} lines)`);

// 2. The live log: its header, a blank line, then the old log's tail from its first kept heading, each "## " heading line given the
// prefix "(copy from archive 30) " and nothing else changed; entries written after the split may follow.
const PREFIX = "## (copy from archive 30) ";
const start = live.indexOf("\n\n" + PREFIX);
ok(start > 0 && live.slice(0, start).startsWith("**Header of split 30,"), "live log: the split 30 header, then the copies");
const copies = live.slice(start + 2);
const firstKept = copies.split("\n")[0].slice(PREFIX.length);
const fromAt = oldLines.findIndex((l) => l === "## " + firstKept);
ok(fromAt > 0 && oldLines.filter((l) => l === "## " + firstKept).length === 1, `live log: the first copy's heading is found once in the old log ("${firstKept.slice(0, 60)}...")`);
const tail = oldLines.slice(fromAt).join("\n");
const unprefixed = copies.split("\n").map((l) => (l.startsWith(PREFIX) ? "## " + l.slice(PREFIX.length) : l)).join("\n");
ok(unprefixed.startsWith(tail), `live log: its copies equal the old log's last ${oldLines.length - 1 - fromAt} lines byte for byte apart from the heading prefix`);
const tailHeads = oldLines.slice(fromAt).filter((l) => l.startsWith("## ")).length;
const prefixed = copies.slice(0, tail.length).split("\n").filter((l) => l.startsWith(PREFIX)).length;
ok(prefixed === tailHeads, `live log: every one of the ${tailHeads} copied sections carries the prefix`);
const after = unprefixed.slice(tail.length);
ok(after === "" || after.startsWith("\n## "), "live log: anything after the copies starts with a new section");
const liveLines = live.split("\n").length - 1;
ok(liveLines < 2500, `live log: ${liveLines} lines, under 2,500`);

console.log(fails.length ? "FAIL:\n- " + fails.join("\n- ") : "ALL CHECKS PASSED");
process.exitCode = fails.length ? 1 : 0;
