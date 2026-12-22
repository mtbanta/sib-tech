// One-time: round 1's fixes. Exact-once replacements in the builder's notes, the tools and the generator.
import { readFileSync, writeFileSync } from "node:fs";
const W = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-docs/builds/", S = "/private/tmp/claude-501/s/586247586514/scratchpad/docs/";
const DIF = W + "c2-decisions-in-force.md", COMMON = W + "session-tools/decisions-index-common.mjs", CHECK = W + "session-tools/check-decisions-in-force.mjs", TOOL = W + "session-tools/decisions-index.mjs";
const blocks = (t) => t.match(/^<!-- copy begins[\s\S]*?^<!-- copy ends -->$/gm).join("\n");
const texts = new Map();
const get = (f) => texts.get(f) ?? (texts.set(f, readFileSync(f, "utf8")), texts.get(f));
function rep(f, from, to, times = 1) {
  const parts = get(f).split(from);
  if (parts.length !== times + 1) throw new Error(`${parts.length - 1} times, not ${times}: ${from.slice(0, 70)}`);
  texts.set(f, parts.join(to));
}
const before = blocks(get(DIF));
// Entry 73: option B was shelved unbuilt, so nothing of it is replaced any more: the note, and its line in the "in part" list.
rep(DIF, `Replaced in part (entry 204, decision 2, 2026-12-15 evening): item 2's "close-outs unchanged" no longer holds for the look before the plain half second in whole-account sales (option B skips it).`,
  `Item 2 stands whole, "close-outs unchanged" included: option B (entry 204, decision 2), which would have skipped one look in whole-account sales, was shelved before it was built (entry 219, 2026-12-21 night).`);
const line73 = get(DIF).split("\n").filter((l) => l.startsWith("- Entry 73, "));
if (line73.length !== 1) throw new Error("entry 73's list line");
rep(DIF, line73[0] + "\n", "");
rep(DIF, `entries filled after the close-out read the positions, and option Q, to the backlog;`, `entries filled after the close-out read the positions, to the backlog; option Q went there too, but left it on 2026-12-15 (entry 202) and is live since v77;`);
rep(DIF, `4 piece d, slow syncs and lookups monitor only;`, `(part of it built since, see entry 160); 4 piece d, slow syncs and lookups monitor only;`);
rep(DIF, `The backlog he asked to record (builder's wording): option Q; missing-exit cases to the fast sale; a short entry cutoff before each pause; the B1 test note (optional tighter bounds).`,
  `The backlog he asked to record (builder's wording), as it stands on 2026-12-21: still backlog are a short entry cutoff before each pause and the B1 test note (optional tighter bounds). Option Q left it on 2026-12-15 (entry 202) and is live since v77. Of missing-exit cases to the fast sale, option Q's piece 2 built the part its trigger covers, Alpaca's live cancel update (entry 204); the rest is still backlog.`);
rep(DIF, `(Fork A, list time 8:45, upswing-only`, `(Fork A, list time 8:45, 8:55 since entry 207, upswing-only`);
rep(DIF, `Built as switched-off pieces; still the design.`, `Built as switched-off pieces, switched on since Friday 2026-12-18 (v78) and staying on with no end date (entries 207, 214 and 215); still the design.`);
rep(DIF, `and asked that night for a records-only build that records both prices and whether the other would change each name's qualification.`, `and asked that night for a records-only build that records both prices and whether the other would change each name's qualification; on 2026-12-21 he kept the current one for now (entry 214).`);
rep(DIF, `for the shadow watch and the switched-off list step), 3 (`, `for the shadow watch and the list step, switched off then and on since 2026-12-18), 3 (`);
rep(DIF, `HIMS-type cases: no action, watch the next days' data before option Q leaves the backlog;`, `HIMS-type cases: no action, and the watch on whether option Q leaves the backlog is over (it left on 2026-12-15, entry 202, and is live since v77);`);
rep(DIF, `3 (the switched-off list step reads every 15 s), built in v70.`, `3 (the list step, switched off then and on since 2026-12-18, reads every 15 s), built in v70.`);
rep(DIF, `the proposal's paper test), everything else off.`, `the proposal's paper test), everything else off at that time (the after-open list is on since 2026-12-18, entry 207).`);
rep(DIF, `build-c2-log-archive-17.md and -18.md, switched off now per CLAUDE.md;`, `build-c2-log-archive-17.md and -18.md, switched on since 2026-12-18 (entries 207 and 215);`, 2);
rep(DIF, `the hash of the entry's text as it reads now (whether`, `the hash of the entry's text and of its lines in the "Superseded in part" list, as they read now (whether`);
if (blocks(get(DIF)) !== before) throw new Error("a copy block changed");
// The hash also covers the entry's "Superseded in part" lines.
rep(COMMON, `  // Entries the file's own "Superseded in part" list names.
  const listed = new Set([...difText.matchAll(/^- Entry (\\d+), /gm)].map((m) => Number(m[1])));
`, `  const listed = new Map(); // the lines of the file's own "Superseded in part" list, by entry number
`);
rep(COMMON, `    if (l.startsWith("## ")) {`, `    const part = /^- Entry (\\d+), /.exec(l);
    if (part) listed.set(Number(part[1]), [...(listed.get(Number(part[1])) ?? []), l]);
    if (l.startsWith("## ")) {`);
rep(COMMON, `    e.hash = createHash("sha256").update(e.text.replace(/^(### \\d+\\. [^,]+), (?:archive \\d+|live log): /, "$1: ")).digest("hex").slice(0, 8);
`, `    // The entry's "Superseded in part" lines are in the hash, so that a later replacement forces a fresh look at the summary. There every
    // source label is replaced by one word, for the same reason; so a label that alone is changed there does not show (check 7 reads them).
    e.partLines = listed.get(e.n) ?? [];
    const parts = e.partLines.map((l) => l.replace(/\\b(?:build-c2-log(?:-archive-\\d+)?\\.md|archive \\d+|live log)/g, "SOURCE"));
    e.hash = createHash("sha256").update([e.text.replace(/^(### \\d+\\. [^,]+), (?:archive \\d+|live log): /, "$1: "), ...parts].join("\\n")).digest("hex").slice(0, 8);
`);
rep(CHECK, `the hash of the entry's
//     text as it reads now (so a changed entry forces a fresh look at its line)`, `the hash of the entry's
//     text and of its "Superseded in part" lines as they read now (so a changed entry, or a later replacement, forces a fresh look)`);
rep(TOOL, "SUMMARY\\n\\n${e.text}\\n`);", "SUMMARY\\n\\n${[e.text, ...e.partLines].join(\"\\n\\n\")}\\n`);");
rep(COMMON, "its text changed since its line was written", "its text changed, or its \"Superseded in part\" lines, since its line was written");
// The generator, its header source and the damages.
const GEN = S + "make-index.mjs", MUT = S + "mutate-index.mjs", HEAD = S + "index-head.md";
rep(HEAD, "a short hash of the entry's text, the summary.", "a short hash of the entry's text and of its lines in the decisions file's \"Superseded in part\" list, the summary.");
rep(GEN, `const entries = splitEntries(`, `for (const l of readFileSync(\`\${S}sum-r2.txt\`, "utf8").split("\\n").filter(Boolean)) { const [n, a, ...t] = l.split("|"); if (!sums.has(+n)) throw new Error(\`r2 \${n}\`); fix(+n, a, t.join("|")); }
const entries = splitEntries(`);
rep(MUT, `  ["an entry added to the file only", F,`, `  ["a new Superseded in part line for a whole entry", F, (s) => s.replace("\\n- Entry 3, ", "\\n- Entry 60, 2026-11-18, archive 1: \\"X\\" | replaced in part by entry 224: x\\n- Entry 3, "), /entry 60: its text changed/],
  ["a second Superseded in part line for an entry", F, (s) => s.replace("\\n- Entry 3, ", "\\n- Entry 3, 2026-11-03, archive 1: \\"X\\" | replaced in part by entry 224: x\\n- Entry 3, "), /entry 3: its text changed/],
  ["a Superseded in part line reworded", F, (s) => s.replace("(refused sales now back off from 5 s", "(refused sales now back off from 6 s"), /entry 3: its text changed/],
  ["an entry added to the file only", F,`);
const AD = S + "areas-diff.mjs";
rep(AD, "56fcc7b", "d2e071d");
for (const [f, t] of texts) writeFileSync(f, t);
console.log(`written: ${texts.size} files; copy blocks unchanged`);
