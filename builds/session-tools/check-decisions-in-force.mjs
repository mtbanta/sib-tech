// Proof for builds/c2-decisions-in-force.md (Michael's decision of 2026-12-14: one decisions-in-force file,
// each decision word for word, with its date and the archive and heading it came from).
//
// Checks, and prints PASS or FAIL for each:
//  1. Every in-force entry names a source file and a heading; that heading occurs exactly once in that file as an
//     original heading (one not starting "(copy from"), outside code fences.
//  2. Every copy block of the entry (between "<!-- copy begins -->" and "<!-- copy ends -->") is, byte for byte,
//     a run of whole lines inside that heading's lead (the lines after the heading line, before the next heading of
//     any level), and occurs there exactly once.
//  3. No source (file and heading) is an in-force entry twice; no two copy blocks are identical.
//  4. Every superseded or spent line names a source file and heading that exist as an original there, and every
//     superseded line says what replaced it ("replaced by"). No source is listed in two places.
//  5. Optional, with a log file argument: every "(copy from archive K) HEADING" section in that file whose original
//     is one of Michael's decisions must appear in the decisions file; the copies that do not appear are listed so
//     a reviewer can confirm each is a record, not a decision.
//
// Usage: node builds/session-tools/check-decisions-in-force.mjs [--file DRAFT.md] [path/to/an-old-live-log.md]
// Reads only files under builds/. Prints no file contents except headings.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const builds = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// --file PATH checks another copy of the decisions file (a draft); the default is builds/c2-decisions-in-force.md.
const argv = process.argv.slice(2);
const fi = argv.indexOf("--file");
const DIF = fi >= 0 ? path.resolve(argv.splice(fi, 2)[1]) : path.join(builds, "c2-decisions-in-force.md");

function sourceFile(label) {
  const m = /^archive (\d+)$/.exec(label);
  if (m) return `build-c2-log-archive-${m[1]}.md`;
  if (label === "live log") return "build-c2-log.md";
  throw new Error(`unknown source label: ${label}`);
}

const cache = new Map();
function parse(file) {
  if (cache.has(file)) return cache.get(file);
  const text = readFileSync(path.join(builds, file), "utf8");
  const lines = text.split("\n");
  const heads = [];
  let fence = false;
  lines.forEach((l, i) => {
    if (l.startsWith("```")) fence = !fence;
    if (fence) return;
    const m = /^(#{1,6}) (.*)$/.exec(l);
    if (m) heads.push({ idx: i, level: m[1].length, text: m[2] });
  });
  const out = { lines, heads };
  cache.set(file, out);
  return out;
}
function lead(file, heading) {
  const { lines, heads } = parse(file);
  const hits = heads.filter((h) => h.text === heading && !h.text.startsWith("(copy from"));
  if (hits.length !== 1) return { error: `heading found ${hits.length} times as an original in ${file}` };
  const k = heads.indexOf(hits[0]);
  const end = k + 1 < heads.length ? heads[k + 1].idx : lines.length;
  return { lines: lines.slice(hits[0].idx + 1, end) };
}

const dif = readFileSync(DIF, "utf8").split("\n");
const fails = [];
const entries = [];
const listed = new Map(); // source key -> where
let section = "";
let cur = null;
let inCopy = null;
const ENTRY = /^### (\d+)\. ([^,]+), (archive \d+|live log): "(.*)"$/;
// A listed line: - DATE, SOURCE: "HEADING" (spent), or - DATE, SOURCE: "HEADING" | replaced by ... (superseded).
const LISTED_HEAD = /^- ([^,]+), (archive \d+|live log): "/;
function listedLine(l) {
  const m = LISTED_HEAD.exec(l);
  if (!m) return null;
  const rest = l.slice(m[0].length);
  const bar = rest.indexOf('" | ');
  if (bar >= 0) return [l, m[1], m[2], rest.slice(0, bar), rest.slice(bar + 4)];
  if (rest.endsWith('"')) return [l, m[1], m[2], rest.slice(0, -1), ""];
  return null;
}
dif.forEach((l, i) => {
  if (inCopy) {
    if (l === "<!-- copy ends -->") { cur.copies.push(inCopy); inCopy = null; } else inCopy.push(l);
    return;
  }
  if (l.startsWith("## ")) { section = l.slice(3); cur = null; return; }
  const e = ENTRY.exec(l);
  if (e) {
    cur = { n: Number(e[1]), date: e[2], label: e[3], heading: e[4], line: i + 1, copies: [] };
    entries.push(cur);
    return;
  }
  if (l === "<!-- copy begins -->") {
    if (!cur) fails.push(`line ${i + 1}: copy block outside an entry`);
    inCopy = [];
    return;
  }
  const s = listedLine(l);
  if (s && (section.startsWith("Superseded") || section.startsWith("Spent"))) {
    const key = `${s[2]}|${s[3]}`;
    if (listed.has(key)) fails.push(`check 4: listed twice: ${s[2]} "${s[3]}"`);
    listed.set(key, section);
    let file;
    try { file = sourceFile(s[2]); } catch (err) { fails.push(`check 4: ${err.message}`); return; }
    const L = lead(file, s[3]);
    if (L.error) fails.push(`check 4: ${s[2]} "${s[3]}": ${L.error}`);
    if (section.startsWith("Superseded") && !/^replaced by \S/.test(s[4])) fails.push(`check 4: no "replaced by": ${s[2]} "${s[3]}"`);
  }
});
if (inCopy) fails.push("a copy block is not closed");

const seenSrc = new Set();
const seenCopy = new Set();
let copies = 0, bytes = 0;
for (const e of entries) {
  const key = `${e.label}|${e.heading}`;
  if (seenSrc.has(key)) fails.push(`check 3: entry ${e.n} repeats a source: ${e.label} "${e.heading}"`);
  seenSrc.add(key);
  if (listed.has(key)) fails.push(`check 4: entry ${e.n} is also listed under ${listed.get(key)}`);
  if (e.copies.length === 0) fails.push(`check 2: entry ${e.n} has no copy block`);
  let file;
  try { file = sourceFile(e.label); } catch (err) { fails.push(`check 1: entry ${e.n}: ${err.message}`); continue; }
  const L = lead(file, e.heading);
  if (L.error) { fails.push(`check 1: entry ${e.n}: ${L.error}`); continue; }
  for (const c of e.copies) {
    copies++;
    const block = c.join("\n");
    bytes += Buffer.byteLength(block, "utf8");
    if (seenCopy.has(block)) fails.push(`check 3: entry ${e.n} repeats a copy block`);
    seenCopy.add(block);
    let found = 0;
    for (let i = 0; i + c.length <= L.lines.length; i++) {
      let ok = true;
      for (let j = 0; j < c.length; j++) if (L.lines[i + j] !== c[j]) { ok = false; break; }
      if (ok) found++;
    }
    if (found !== 1) fails.push(`check 2: entry ${e.n}: a copy block occurs ${found} times in its source's lead (must be 1)`);
  }
}
console.log(`entries in force: ${entries.length}; copy blocks: ${copies} (${bytes} bytes); superseded or spent listed: ${listed.size}`);

const logArg = argv[0];
if (logArg) {
  const rel = path.relative(builds, path.resolve(logArg));
  const { heads } = parse(rel);
  const missing = [];
  let n = 0;
  for (const h of heads) {
    const m = /^\(copy from archive (\d+)\) (.*)$/.exec(h.text);
    if (!m) continue;
    n++;
    const key = `archive ${m[1]}|${m[2]}`;
    if (!seenSrc.has(key) && !listed.has(key)) missing.push(`archive ${m[1]}: ${m[2]}`);
  }
  console.log(`check 5: ${n} copies in ${rel}; ${n - missing.length} accounted for in the decisions file; ${missing.length} not (each must be a record, not a decision):`);
  for (const x of missing) console.log(`  - ${x}`);
}

if (fails.length) { for (const f of fails) console.log(`FAIL ${f}`); console.log("RESULT: FAIL"); process.exit(1); }
console.log("RESULT: PASS (checks 1 to 4)");
