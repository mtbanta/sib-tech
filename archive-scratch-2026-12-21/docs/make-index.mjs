// One-time: builds the first index from my summaries (sum-1..7.txt) and the fixes below.
import { readFileSync, writeFileSync } from "node:fs";
import { splitEntries, AREAS, ALL } from "../wt-docs/builds/session-tools/decisions-index-common.mjs";
const W = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-docs/builds/";
const S = "/private/tmp/claude-501/s/586247586514/scratchpad/docs/";
const CODE = { M: AREAS[0], G: AREAS[1], R: AREAS[2], D: AREAS[3], A: AREAS[4] };
const sums = new Map();
for (let i = 1; i <= 7; i++) for (const l of readFileSync(`${S}sum-${i}.txt`, "utf8").split("\n").filter(Boolean)) {
  const [n, a, ...r] = l.split("|");
  if (sums.has(+n)) throw new Error(`twice ${n}`);
  sums.set(+n, { a, t: r.join("|") });
}
const fix = (n, a, t) => { const s = sums.get(n); if (a) s.a = a; if (t) s.t = t; };
const rep = (n, from, to) => { const s = sums.get(n); if (!s.t.includes(from)) throw new Error(`fix ${n}: no "${from}"`); s.t = s.t.replace(from, to); };
rep(8, "one close-out a day", "one regular close-out a day");
rep(12, "on load days only", "on load days only, until the mid-day pause");
rep(46, "see the change 1 entries", "entry 214");
rep(57, "entries 62 and the 2026-12-08 ones", "entries 62, 142 and 143");
fix(43, "MGRDA");
fix(167, "MGRD");
fix(174, "MG");
fix(181, "MGR");
fix(95, "MR");
fix(209, "MRDA", "Friday 2026-12-18's release and reviews, carried out, and the 2:30 week plan (`builds/plan-friday-and-230-week-2026-12.md`); still standing: analysts read only the Alpaca fields needed and never print activity descriptions or account fields. Its after-open settings and the week's dates are now those of entries 214 and 215.");
fix(212, "MRDA");
rep(217, "Tuesday's market hours", "the market hours of Tuesday 2026-12-22");
rep(220, "was approved for merging once its proof passed on `main`", "was approved, to be merged once its proof passed on `main`, with the tokens saved reported");
for (const [n, a] of Object.entries({"6":"R","21":"G","22":"MG","28":"M","33":"MG","39":"R","47":"M","48":"MR","56":"R","60":"R","61":"R","66":"RD","70":"R","95":"R","106":"R","109":"G","121":"R","136":"G","146":"R","151":"R","152":"R","154":"R","157":"R","158":"R","167":"MRD","171":"RD","172":"MGR","174":"G","181":"R","182":"R","189":"R","190":"MR","198":"D","203":"R","204":"MD","205":"R","206":"RD","208":"MD","209":"RDA","211":"RA","212":"MRA","213":"G","219":"MGD","220":"G","222":"MA"})) fix(+n, a);
for (const l of readFileSync(`${S}sum-r2.txt`, "utf8").split("\n").filter(Boolean)) { const [n, a, ...t] = l.split("|"); if (!sums.has(+n)) throw new Error(`r2 ${n}`); fix(+n, a, t.join("|")); }
const entries = splitEntries(readFileSync(`${W}c2-decisions-in-force.md`, "utf8"));
const rows = [];
for (const e of entries) {
  const s = sums.get(e.n);
  if (!s) { console.log(`no summary ${e.n}`); continue; }
  sums.delete(e.n);
  let t = s.t.trim();
  if (e.partReplaced && !/part replaced/i.test(t)) t += " Part replaced.";
  const areas = [..."MGRDA"].filter((c) => s.a.includes(c)).map((c) => CODE[c]);
  if (t.includes("|")) console.log(`bar in ${e.n}`);
  rows.push(`- ${e.n} | ${e.date} | ${areas.length === 5 ? ALL : areas.join(", ")} | ${e.hash} | ${t}`);
}
console.log(`left over: ${[...sums.keys()].join(",") || "none"}; rows ${rows.length}`);
writeFileSync(`${W}c2-decisions-index.md`, readFileSync(`${S}index-head.md`, "utf8").trimEnd() + "\n\n## Entries in force\n\n" + rows.join("\n") + "\n");
