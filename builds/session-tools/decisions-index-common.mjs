// Shared by check-decisions-in-force.mjs (check 11) and decisions-index.mjs: how the entries of builds/c2-decisions-in-force.md and the
// lines of builds/c2-decisions-index.md are read, and how the two are compared (Michael's decision of 2026-12-21, night; entry 221).
import { createHash } from "node:crypto";

export const AREAS = ["money code", "messaging", "reviews", "deploys", "accounts"];
export const ALL = "all five";
export const LIST_HEADING = "## Entries in force";

// The entries in force, each with its whole text: from its heading to the line before the next entry or section, trailing blank lines off.
// A heading inside a copied block is text, not a heading.
export function splitEntries(difText) {
  const listed = new Map(); // the lines of the file's own "Superseded in part" list, by entry number
  const out = [];
  let cur = null, inBlock = false, inForce = false;
  for (const l of difText.split("\n")) {
    if (inBlock) { if (cur) cur.lines.push(l); if (l === "<!-- copy ends -->") inBlock = false; continue; }
    const part = /^- Entry (\d+), /.exec(l);
    if (part) listed.set(Number(part[1]), [...(listed.get(Number(part[1])) ?? []), l]);
    if (l.startsWith("## ")) { inForce = l === "## In force"; cur = null; continue; }
    if (!inForce) continue;
    if (l.startsWith("### ")) {
      const m = /^### (\d+)\. ([^,]+), /.exec(l);
      cur = { n: m ? Number(m[1]) : NaN, date: /\d{4}-\d{2}-\d{2}/.exec(m?.[2] ?? "")?.[0] ?? "", lines: [] };
      out.push(cur);
    }
    if (l.startsWith("<!-- copy begins")) inBlock = true;
    if (cur) cur.lines.push(l);
  }
  for (const e of out) {
    e.text = e.lines.join("\n").trimEnd();
    // The source label ("live log", "archive 34") is left out of the hash: a split of the log changes it and nothing the entry says.
    // The entry's "Superseded in part" lines are in the hash, so that a later replacement forces a fresh look at the summary. There every
    // source label is replaced by one word, for the same reason; so a label that alone is changed there does not show (check 7 reads them).
    e.partLines = listed.get(e.n) ?? [];
    const parts = e.partLines.map((l) => l.replace(/\b(?:build-c2-log(?:-archive-\d+)?\.md|archive \d+|live log)/g, "SOURCE"));
    e.hash = createHash("sha256").update([e.text.replace(/^(### \d+\. [^,]+), (?:archive \d+|live log): /, "$1: "), ...parts].join("\n")).digest("hex").slice(0, 8);
    const note = e.lines.filter((l) => l.startsWith("Builder's note")).join("\n");
    e.partReplaced = listed.has(e.n) || /(?:Superseded|Replaced) in part \(/.test(note);
  }
  return out;
}

// The index lines: - NUMBER | DATE | AREAS | HASH | SUMMARY, after the list's heading. Every other non-blank line there is a problem.
export function parseIndex(indexText) {
  const lines = indexText.split("\n");
  const problems = [], rows = [];
  const at = lines.indexOf(LIST_HEADING);
  if (at < 0) return { rows, problems: [`the index has no line "${LIST_HEADING}"`] };
  lines.forEach((l, i) => {
    if (i < at && /^- \d+ \|/.test(l)) problems.push(`index line ${i + 1}: an entry line above "${LIST_HEADING}"`);
    if (i <= at || l.trim() === "") return;
    const m = /^- (\d+) \| ([^|]*) \| ([^|]*) \| ([^|]*) \|(.*)$/.exec(l);
    if (!m) { problems.push(`index line ${i + 1}: does not parse as "- NUMBER | DATE | AREAS | HASH | SUMMARY"`); return; }
    const names = m[3].trim() === "" ? [] : m[3].split(",").map((s) => s.trim());
    rows.push({ line: i + 1, n: Number(m[1]), date: m[2].trim(), names, areas: names.length === 1 && names[0] === ALL ? [...AREAS] : names, hash: m[4].trim(), summary: m[5].trim() });
  });
  return { rows, problems };
}

// Every way the index and the file can differ. Empty means the index lists every entry in force, once, in order, as it reads today.
export function compareIndex(difText, indexText) {
  const entries = splitEntries(difText);
  const { rows, problems } = parseIndex(indexText);
  const byN = new Map(entries.map((e) => [e.n, e]));
  const seen = new Set();
  let last = 0;
  for (const r of rows) {
    const e = byN.get(r.n);
    if (seen.has(r.n)) problems.push(`entry ${r.n} is in the index twice`);
    seen.add(r.n);
    if (r.n < last) problems.push(`entry ${r.n} is out of order in the index`);
    last = Math.max(last, r.n);
    if (r.names.length === 0) problems.push(`entry ${r.n} has no area`);
    for (const a of r.areas) if (!AREAS.includes(a)) problems.push(`entry ${r.n} has an unknown area "${a}" (known: ${AREAS.join(", ")}, or "${ALL}" alone)`);
    if (new Set(r.areas).size !== r.areas.length) problems.push(`entry ${r.n} names an area twice`);
    if (r.summary.length < 20) problems.push(`entry ${r.n} has an empty summary, or one under 20 characters`);
    if (!e) { problems.push(`entry ${r.n} is in the index but not in force in the file`); continue; }
    if (r.date !== e.date) problems.push(`entry ${r.n}: the index says ${r.date || "no date"}, the file ${e.date}`);
    if (r.hash !== e.hash) problems.push(`entry ${r.n}: its text changed, or its "Superseded in part" lines, since its line was written (hash ${r.hash || "none"}, now ${e.hash}): read the entry again, correct its summary and areas, then its hash`);
    if (e.partReplaced && !/part replaced/i.test(r.summary)) problems.push(`entry ${r.n}: its note says it is replaced in part, its summary does not say "part replaced"`);
  }
  for (const e of entries) if (!seen.has(e.n)) problems.push(`entry ${e.n} (${e.date}) has no line in the index`);
  return { entries, rows, problems };
}
