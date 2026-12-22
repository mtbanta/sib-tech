// Proof of the documents trim (2026-12-21). Shares no code with docs-trim.mjs: it starts from the ARCHIVES, not from that script's rules.
// Usage: node builds/session-tools/check-docs-trim.mjs            the files on disk
//        node builds/session-tools/check-docs-trim.mjs <commit>   the files as committed there (use this once the live files have moved on:
//                                                                 name the commit that merged the trim into main)
// From now on run it as: node builds/session-tools/check-docs-trim.mjs 1a7e4b0 (the trim's merge into main, 2026-12-21). Without a commit it
// fails since the decisions-file index changed CLAUDE.md, by design: the proof is of the trim, not of later edits.
// The old files are read at the base commit in builds/docs-trim-manifest.json ("base"): the main commit the trim was made from. If main's
// CLAUDE.md or PROJECT_STATE.md changes before the merge, run docs-trim.mjs <that main commit> again first, or this proof does not cover it. What it cannot prove, so review must read them:
// that a reason in the manifest is true, that a passage it calls done or superseded is, or that the words inside a labelled pointer or added
// line are true. A false reason or a false pointer passes every check here (the first review round found a false reason that did).
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..", "..");
const at = process.argv[2];
const show = (rev, f) => execFileSync("git", ["-C", root, "show", `${rev}:${f}`], { encoding: "utf8", maxBuffer: 1 << 26 });
const now = (f) => (at ? show(at, f) : readFileSync(path.join(root, f), "utf8"));
let failed = 0;
const check = (name, ok, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` (${detail})` : ""}`); if (!ok) failed++; };

const manifest = JSON.parse(now("builds/docs-trim-manifest.json"));
const FILES = ["CLAUDE.md", "PROJECT_STATE.md"];
const ARCHIVES = ["builds/build-c2-log-index.md", "PROJECT_STATE-archive-trim-1.md"];
const before = Object.fromEntries(FILES.map((f) => [f, show(manifest.base, f)]));
const live = Object.fromEntries(FILES.map((f) => [f, now(f)]));

// The passages, read out of the archives.
const passages = [];
for (const a of ARCHIVES) {
  for (const m of now(a).matchAll(/<!-- passage (\w+) begins -->\n([\s\S]*?)<!-- passage \1 ends -->\n/g)) passages.push({ id: m[1], archive: a, body: m[2] });
}
// (b) The manifest and the archives name the same passages, each with a reason, a size and a hash.
const ids = passages.map((p) => p.id);
check("(b) the manifest lists exactly the passages the archives hold, each once", new Set(ids).size === ids.length
  && JSON.stringify([...ids].sort()) === JSON.stringify(manifest.moved.map((m) => m.id).sort()), `${ids.length} passages`);
let sound = true;
for (const p of passages) {
  const m = manifest.moved.find((x) => x.id === p.id);
  if (!m) { sound = false; continue; }
  // A passage cut from inside a line, or at the end of a file, was given a line break in the archive; the hash says which.
  p.text = [p.body, p.body.slice(0, -1)].find((t) => createHash("sha256").update(t).digest("hex") === m.sha256);
  p.file = m.file; p.pointer = m.pointer;
  if (p.text === undefined || Buffer.byteLength(p.text) !== m.bytes || m.to !== p.archive || !(m.reason?.length > 15) || !now(p.archive).includes(m.reason)) { sound = false; console.log(`      passage ${p.id} is not sound`); }
}
check("(b) every moved passage has its reason, and its archived text matches its hash and size", sound);
if (!sound) { console.log("RESULT: FAIL"); process.exit(1); }

// (a) Cut the archived passages out of the old file, put in the listed pointers and added lines: that must be the live file, byte for byte.
for (const f of FILES) {
  const cuts = [];
  let once = true;
  for (const p of passages.filter((x) => x.file === f)) {
    const i = before[f].indexOf(p.text);
    if (i < 0 || before[f].indexOf(p.text, i + 1) >= 0) { once = false; console.log(`      passage ${p.id} is not in the old ${f} exactly once`); }
    cuts.push([i, i + p.text.length, p.pointer]);
  }
  for (const x of manifest.added.filter((y) => y.file === f)) { const i = before[f].indexOf(`\n${x.before}\n`) + 1; cuts.push([i, i, x.text]); }
  cuts.sort((x, y) => x[0] - y[0]);
  const kept = [];
  let from = 0, apart = true;
  for (const [s, e] of cuts) { if (s < from) apart = false; kept.push(before[f].slice(from, s)); from = e; }
  kept.push(before[f].slice(from));
  check(`(a) ${f}: each moved passage is in the old file exactly once, none overlapping`, once && apart);
  check(`(a) ${f}: what is kept plus the listed pointers is the live file, byte for byte`, kept.map((k, i) => k + (cuts[i]?.[2] ?? "")).join("") === live[f]);
  const moved = passages.filter((x) => x.file === f).reduce((n, p) => n + Buffer.byteLength(p.text), 0);
  check(`(a) ${f}: bytes kept plus bytes moved are the old file's bytes`, kept.reduce((n, k) => n + Buffer.byteLength(k), 0) + moved === Buffer.byteLength(before[f]), `${Buffer.byteLength(before[f])} = ${Buffer.byteLength(before[f]) - moved} kept + ${moved} moved`);
  // The same again by line, a second way: every old line is a line of the live file or of a passage; only a line cut inside may differ.
  const lines = new Set([...live[f].split("\n"), ...passages.filter((x) => x.file === f).flatMap((p) => p.text.split("\n"))]);
  const odd = before[f].split("\n").filter((l) => !lines.has(l));
  check(`(a) ${f}: every old line is whole in the live file or the archive`, odd.length === (f === "CLAUDE.md" ? 1 : 0) && odd.every((l) => l.startsWith("**Build C2 (owner, 2026-11-02)")), f === "CLAUDE.md" ? "but the one line the list of archives was cut from" : "");
}
const pointers = [...manifest.moved.map((m) => m.pointer).filter(Boolean), ...manifest.added.map((x) => x.text)];
check("every pointer and added line is labelled as the builder's", pointers.every((p) => /^(- )?\([Bb]uilder's pointer/.test(p)), `${pointers.length} lines`);

// (c) Standing rules. The one passage that left CLAUDE.md must be nothing but the list of archives, and every quotation outside it must still be live.
const fromClaude = passages.filter((p) => p.file === "CLAUDE.md");
check("(c) one passage left CLAUDE.md", fromClaude.length === 1);
const list = fromClaude[0].text;
const items = list.split(/(?:, | and )(?=`builds\/build-c2-log-archive-\d+\.md` \()/);
const numbers = items.map((t) => Number(/^`builds\/build-c2-log-archive-(\d+)\.md` \((?:the whole log at|from) [\s\S]*split 2026-\d\d-\d\d[^)]*\)$/.exec(t)?.[1]));
check("(c) it is only the list of the log's archives, newest to 1, each \"(the whole log at ... or from ...; split DATE)\"", numbers.length > 30 && numbers.every((n, i) => n === numbers.length - i), `${numbers.length} archives`);
const squash = (s) => s.replace(/\s+/g, " ");
const logs = squash(numbers.map((n) => now(`builds/build-c2-log-archive-${n}.md`)).join("\n"));
const headingsOnly = [...list.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
check("(c) every quotation in it is a heading of the log, not a rule", headingsOnly.every((q) => q.split("...").every((part) => new RegExp(`#+ [^\\n]*${squash(part).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(logs))), `${headingsOnly.length} quotations`);
const rest = before["CLAUDE.md"].replace(list, () => "\n");
const quotes = rest.split("\n").flatMap((l) => [...l.matchAll(/"([^"]+)"/g)].map((m) => m[0]));
check("(c) every other quotation of the old CLAUDE.md is in the live CLAUDE.md, byte for byte", quotes.length > 50 && quotes.every((q) => live["CLAUDE.md"].includes(q)), `${quotes.length} quotations`);
const rules = before["CLAUDE.md"].split("\n").filter((l) => /standing|michael|owner|never|must|hard stop/i.test(l) && !l.startsWith("**Build C2 (owner, 2026-11-02)"));
check("(c) every other line of the old CLAUDE.md that names a rule, Michael or the owner is a line of the live CLAUDE.md", rules.every((l) => live["CLAUDE.md"].split("\n").includes(l)), `${rules.length} lines`);

console.log("\nFor the reviewer: moved lines of PROJECT_STATE.md that name Michael (each must be done, answered or superseded):");
for (const p of passages.filter((x) => x.file === "PROJECT_STATE.md")) for (const l of p.text.split("\n")) if (/Michael/.test(l)) console.log(`  ${p.id}: ${l.slice(0, 130)}`);
console.log(failed ? `RESULT: FAIL (${failed})` : "RESULT: ALL CHECKS PASSED");
process.exit(failed ? 1 : 0);
