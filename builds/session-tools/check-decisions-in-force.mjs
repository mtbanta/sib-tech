// Proof for builds/c2-decisions-in-force.md (Michael's decision of 2026-12-14: one decisions-in-force file,
// each decision word for word, with its date and the archive and heading it came from).
//
// Checks, and prints PASS or FAIL for each:
//  1. Every in-force entry names a source file and a heading; that heading occurs exactly once in that file as an
//     original heading (one not starting "(copy from"), outside code fences.
//  2. Every copy block of the entry (between a labelled "<!-- copy begins: ... -->" and "<!-- copy ends -->") is, byte for byte,
//     a run of whole lines inside that heading's lead (the lines after the heading line, before the next heading of
//     any level), and occurs there exactly once.
//  3. No source (file and heading) is an in-force entry twice; no two copy blocks are identical.
//  4. Every superseded or spent line names a source file and heading that exist as an original there, and every
//     superseded line says what replaced it ("replaced by"). No source is listed in two places.
//  5. Optional, with a log file argument: every "(copy from archive K) HEADING" section in that file whose original
//     is one of Michael's decisions must appear in the decisions file; the copies that do not appear are listed so
//     a reviewer can confirm each is a record, not a decision.
//  6. Every date given for a source (entries and list lines) is one of the dates its heading names, when it names any.
//  7. Nothing is silently dropped: every entry heading, list line and copy marker parses (else FAIL); entries are numbered 1, 2, 3 ...,
//     skipping only the retired numbers (RETIRED below); every "Superseded in part" line names an entry by its number, archive and
//     heading, and what replaced part of it.
//  8. Every "Recorded only in CLAUDE.md" line names a paragraph label that CLAUDE.md holds.
//  9. Every copy block is labelled, "<!-- copy begins: Michael's words -->" or "<!-- copy begins: the builder's record
//     (not Michael's words) -->" (Michael's decision of 2026-12-14, evening); a block labelled as his words fails if any
//     line shows a mark of the builder's writing (BUILDER_SIGNS below). Whether every such line is truly his is left to review.
// 10. Every quoted string outside the copy blocks (header, notes, lists) is text the C2 log, its archives or CLAUDE.md hold.
// 11. The index, builds/c2-decisions-index.md, and this file agree (Michael's decision of 2026-12-21, night; entry 221): every entry in
//     force has exactly one index line, in order, with the entry's date, one or more known areas, a summary, and the hash of the entry's
//     text and of its "Superseded in part" lines as they read now (so a changed entry, or a later replacement, forces a fresh look); an entry replaced in part says so in its summary.
// Not checked by script (left to review): whether a block holds the whole of an item, whether each judgment is right, and whether an
// index summary is true or its areas complete.
//
// Usage: node builds/session-tools/check-decisions-in-force.mjs [--file DRAFT.md] [--index DRAFT-INDEX.md] [path/to/an-old-live-log.md]
// A draft given with --file is compared with an index only when --index names one; otherwise check 11 is not run, and the result says so.
// Reads only files under builds/. Prints no file contents except headings.
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compareIndex } from "./decisions-index-common.mjs";

const builds = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// --file PATH checks another copy of the decisions file (a draft); the default is builds/c2-decisions-in-force.md.
const argv = process.argv.slice(2);
const fi = argv.indexOf("--file");
const DIF = fi >= 0 ? path.resolve(argv.splice(fi, 2)[1]) : path.join(builds, "c2-decisions-in-force.md");
const xi = argv.indexOf("--index");
const INDEX = xi >= 0 ? path.resolve(argv.splice(xi, 2)[1]) : fi >= 0 ? null : path.join(builds, "c2-decisions-index.md");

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
const BEGIN_M = "<!-- copy begins: Michael's words -->";
const BEGIN_B = "<!-- copy begins: the builder's record (not Michael's words) -->";
// Marks of the builder's writing; none may appear in a block labelled as Michael's words (check 9). A message Michael sent can
// name himself or "the builder" in the third person (some were drafted with his planning chat), so those words alone are not marks.
const BUILDER_SIGNS = [/\bhis answer\b/i, /\bhe chose\b/i, /\bhis choice\b/i, /\bMichael's (?:answers?|choice|reply)\b/, /\bAsked\b/, /\(Recommended\)/, /^\s*(?:[-*] |> )?So[ ,]/, /\bBuilder's (?:note|reading|record)\b/, /\bword for word:\*\*/i, /\bverbatim:\*\*/i];
const ENTRY = /^### (\d+)\. ([^,]+), (archive \d+|live log): "(.*)"$/;
// Retired entry numbers: an entry that left "In force" keeps its number unused, so the logs' citations of later entries keep their
// meaning. 188: Michael's correction of his answer 6 (2026-12-14, night; entry 190) sent it back to "Superseded". 218: his answer on paging
// part 2, replaced minutes later when he shelved it (2026-12-21, night; entry 219).
const RETIRED = new Set([188, 218]);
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
// A "Superseded in part" line: - Entry N, DATE, SOURCE: "HEADING" | replaced in part by ...
const PARTIAL_HEAD = /^- Entry (\d+), ([^,]+), (archive \d+|live log): "/;
const partials = [];
// A "Recorded only in CLAUDE.md" line: - DATE: CLAUDE.md, "LABEL" (...)
const CLAUDE_ONLY = /^- ([^:]+): CLAUDE\.md, "([^"]+)"/;
const claudeMd = readFileSync(path.join(builds, "..", "CLAUDE.md"), "utf8");
// Check 6: a date given for a source must be one of the dates in its heading, when the heading names any.
function dateCheck(where, date, heading) {
  const inHead = heading.match(/\d{4}-\d{2}-\d{2}/g);
  const given = date.match(/\d{4}-\d{2}-\d{2}/g);
  if (!given || !/^\d{4}-\d{2}-\d{2}/.test(date)) { fails.push(`check 6: ${where}: the date "${date}" does not start with a date`); return; }
  if (inHead && !given.some((d) => inHead.includes(d))) fails.push(`check 6: ${where}: no date given (${given.join(", ")}) is among its heading's dates (${inHead.join(", ")})`);
}
// Check 7 (strict, group 2 round 2 of 2026-12-14): the file has exactly these sections, in this order, after its opening text;
// inside them every non-blank line must be of a known kind, or the check fails. Nothing is silently dropped.
const SECTIONS = ["In force", "Superseded", "Spent (one-time, carried out)", "Recorded only in CLAUDE.md"];
const INTROS = {
  "Superseded": "Not copied. Each is listed by its date",
  "Superseded/Superseded in part": "Entries above whose original also holds",
  "Spent (one-time, carried out)": "Not copied: one-time instructions and approvals",
  "Recorded only in CLAUDE.md": "These standing rules of Michael's have no saved original",
};
const seenSections = [];
const counts = { superseded: 0, partial: 0, spent: 0, claudeOnly: 0 };
let sub = "";
dif.forEach((l, i) => {
  if (inCopy) {
    if (l === "<!-- copy ends -->") { if (cur) cur.copies.push(inCopy); inCopy = null; } else inCopy.push(l);
    return;
  }
  const bad = (what) => fails.push(`check 7: line ${i + 1}: ${what}`);
  if (/^#{1,2} /.test(l)) {
    if (l.startsWith("# ")) { if (seenSections.length || i !== 0) bad("a title that is not the first line"); return; }
    section = l.slice(3); sub = ""; cur = null;
    if (!SECTIONS.includes(section)) { bad(`an unknown section "${section}"`); return; }
    seenSections.push(section);
    return;
  }
  if (seenSections.length === 0) return; // the opening text
  if (l.trim() === "") return;
  if (!SECTIONS.includes(section)) return; // already failed at its heading
  // Michael's decision of 2026-12-14 (evening): every copied block is labelled, his own words or the builder's record.
  if (l === BEGIN_M || l === BEGIN_B) {
    if (section !== "In force" || !cur) bad("a copy block outside an entry");
    inCopy = [];
    inCopy.kind = l === BEGIN_M ? "M" : "B";
    return;
  }
  if (l.startsWith("<!-- copy")) { bad("a copy marker without a known label"); return; }
  if (section === "In force") {
    if (l.startsWith("### ")) {
      const e = ENTRY.exec(l);
      if (!e) { bad("an entry heading that does not parse"); return; }
      cur = { n: Number(e[1]), date: e[2], label: e[3], heading: e[4], line: i + 1, copies: [] };
      entries.push(cur);
      dateCheck(`entry ${cur.n}`, cur.date, cur.heading);
      return;
    }
    if (l.startsWith("Builder's note (not Michael's words): ") && cur) return;
    bad("a line in \"In force\" that is not an entry heading, a builder's note or a copy block");
    return;
  }
  if (l.startsWith("### ")) {
    if (section === "Superseded" && l === "### Superseded in part" && sub === "") { sub = "Superseded in part"; return; }
    bad(`an unexpected subheading "${l}"`);
    return;
  }
  const introKey = sub ? `${section}/${sub}` : section;
  if (INTROS[introKey] && l.startsWith(INTROS[introKey])) return;
  if (!l.startsWith("- ")) { bad("a line that is not a list line"); return; }
  if (section === "Recorded only in CLAUDE.md") {
    const m = CLAUDE_ONLY.exec(l);
    if (!m) { bad("a CLAUDE.md line that does not parse"); return; }
    counts.claudeOnly++;
    if (!claudeMd.includes(m[2])) fails.push(`check 8: line ${i + 1}: CLAUDE.md has no paragraph "${m[2]}"`);
    return;
  }
  {
    if (sub === "Superseded in part") {
      const m = PARTIAL_HEAD.exec(l);
      const rest = m ? l.slice(m[0].length) : "";
      const bar = rest.indexOf('" | replaced in part by ');
      if (!m || bar < 0 || rest.length - bar < 26) { fails.push(`check 7: line ${i + 1}: a "Superseded in part" line that does not parse`); return; }
      partials.push({ n: Number(m[1]), date: m[2], label: m[3], heading: rest.slice(0, bar), line: i + 1 });
      counts.partial++;
      return;
    }
    const s = listedLine(l);
    if (!s) { fails.push(`check 7: line ${i + 1}: a list line that does not parse`); return; }
    if (section === "Superseded") counts.superseded++; else counts.spent++;
    const key = `${s[2]}|${s[3]}`;
    if (listed.has(key)) fails.push(`check 4: listed twice: ${s[2]} "${s[3]}"`);
    listed.set(key, section);
    dateCheck(`${s[2]} "${s[3].slice(0, 60)}"`, s[1], s[3]);
    let file;
    try { file = sourceFile(s[2]); } catch (err) { fails.push(`check 4: ${err.message}`); return; }
    const L = lead(file, s[3]);
    if (L.error) fails.push(`check 4: ${s[2]} "${s[3]}": ${L.error}`);
    if (section.startsWith("Superseded") && !/^replaced by \S/.test(s[4])) fails.push(`check 4: no "replaced by": ${s[2]} "${s[3]}"`);
    if (section.startsWith("Spent") && s[4] === "" && l.includes('" | ')) fails.push(`check 7: line ${i + 1}: an empty note`);
  }
});
if (inCopy) fails.push("check 7: a copy block is not closed");
if (seenSections.join("|") !== SECTIONS.join("|")) fails.push(`check 7: the sections are not exactly ${SECTIONS.map((s) => `"${s}"`).join(", ")} in that order (found: ${seenSections.join(", ") || "none"})`);
console.log(`lists: superseded ${counts.superseded}, superseded in part ${counts.partial}, spent ${counts.spent}, recorded only in CLAUDE.md ${counts.claudeOnly}`);
{
  let want = 1;
  entries.forEach((e, k) => {
    while (RETIRED.has(want)) want++;
    if (e.n !== want) fails.push(`check 7: entry numbers are not 1, 2, 3 ... in order, skipping only the retired ${[...RETIRED].join(", ")} (entry ${e.n} at place ${k + 1}, expected ${want})`);
    want = e.n + 1;
  });
}
for (const p of partials) {
  const e = RETIRED.has(p.n) ? undefined : entries.find((x) => x.n === p.n);
  if (!e || e.heading !== p.heading || e.label !== p.label) fails.push(`check 4: "Superseded in part" line ${p.line} does not match entry ${p.n}`);
}

const seenSrc = new Set();
const seenCopy = new Set();
let copies = 0, bytes = 0;
const kinds = { M: 0, B: 0 };
for (const e of entries) {
  for (const c of e.copies) {
    kinds[c.kind]++;
    // Check 9: a block labelled as Michael's words must show none of the builder's usual marks.
    if (c.kind === "M") c.forEach((t, j) => { for (const re of BUILDER_SIGNS) if (re.test(t)) fails.push(`check 9: entry ${e.n}: a block labelled as Michael's words has a builder's mark (${re}) in its line ${j + 1}`); });
  }
}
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
console.log(`copy blocks labelled as Michael's words: ${kinds.M}; as the builder's record: ${kinds.B}`);
console.log(`entries in force: ${entries.length}; copy blocks: ${copies} (${bytes} bytes); superseded or spent listed: ${listed.size}; superseded in part: ${partials.length}`);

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

// Check 10 (extra group 2 round 2 of 2026-12-14): every quoted string of 8 or more characters outside the copy blocks
// (in the header, the notes and the lists) must be text that the C2 log, its archives or CLAUDE.md hold (case and spacing
// folded; a "..." in a quote splits it into parts, each of which must be found). So a note cannot put the builder's
// paraphrase in quotation marks as if it were Michael's words, or misquote a heading.
{
  const fold = (s) => s.replace(/\s+/g, " ").toLowerCase();
  const corpus = fold(readdirSync(builds).filter((f) => /^build-c2-log(?:-archive-\d+)?\.md$/.test(f)).sort().map((f) => readFileSync(path.join(builds, f), "utf8")).join("\n") + "\n" + claudeMd);
  let quoted = 0, inBlock = false;
  dif.forEach((l, i) => {
    if (l === BEGIN_M || l === BEGIN_B) { inBlock = true; return; }
    if (l === "<!-- copy ends -->") { inBlock = false; return; }
    if (inBlock) return;
    const t = l.replace(/\\"/g, "\u0001");
    const found = [];
    for (const m of t.matchAll(/(?:^|[\s(])'([^']{8,}?)'(?=[\s).,;:]|$)/g)) found.push(m[1]);
    for (const m of t.matchAll(/"([^"]{8,}?)"/g)) found.push(m[1]);
    for (const q0 of found) {
      quoted++;
      const q = q0.replace(/\u0001/g, '"');
      const parts = q.split(/ ?\.\.\. ?/).filter((p) => p.trim());
      if (!parts.every((p) => corpus.includes(fold(p)))) fails.push(`check 10: line ${i + 1}: a quotation the logs and CLAUDE.md do not hold: "${q.slice(0, 120)}"`);
    }
  });
  console.log(`quoted strings outside the copy blocks: ${quoted}`);
}

// Check 11: the index and the file agree. A missing index file is a failure, never a skip.
if (INDEX) {
  let indexText = null;
  try { indexText = readFileSync(INDEX, "utf8"); } catch { fails.push(`check 11: the index cannot be read: ${INDEX}`); }
  if (indexText !== null) {
    const c = compareIndex(dif.join("\n"), indexText);
    for (const p of c.problems) fails.push(`check 11: ${p}`);
    if (c.entries.map((e) => e.n).join() !== entries.map((e) => e.n).join()) fails.push("check 11: the entries compared with the index are not the entries this check read");
    console.log(`index lines: ${c.rows.length}, for ${entries.length} entries in force`);
  }
}

if (fails.length) { for (const f of fails) console.log(`FAIL ${f}`); console.log("RESULT: FAIL"); process.exit(1); }
console.log(INDEX ? "RESULT: PASS (checks 1 to 4 and 6 to 11)" : "RESULT: PASS (checks 1 to 4 and 6 to 10; check 11 NOT RUN: a draft without --index)");
