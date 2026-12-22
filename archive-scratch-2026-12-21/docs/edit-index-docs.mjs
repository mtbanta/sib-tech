// One-time: the text edits of the index piece. Each old text must occur exactly once.
import { readFileSync, writeFileSync } from "node:fs";
const W = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-docs/";
const edit = (f, pairs) => {
  let t = readFileSync(W + f, "utf8");
  for (const [a, b] of pairs) {
    if (t.split(a).length !== 2) throw new Error(`${f}: found ${t.split(a).length - 1} times: ${a.slice(0, 70)}`);
    t = t.replace(a, () => b);
  }
  writeFileSync(W + f, t);
};
edit("CLAUDE.md", [
  ["the live C2 log's last handoff (`builds/build-c2-log.md`); `builds/c2-decisions-in-force.md`. The archives (",
   "the live C2 log's last handoff (`builds/build-c2-log.md`); `builds/c2-decisions-index.md`, the index of Michael's decisions in force. Michael's rules for it (2026-12-21, night, word for word): \"At start-up a session reads the index only. Before any build, review or deploy, it reads every full entry for the areas that work touches. Reviewers in group 1 always read the full money-code entries.\" The full entries are in `builds/c2-decisions-in-force.md`; `node builds/session-tools/decisions-index.mjs --area \"money code\"` lists the parts to read for an area. An index line is the builder's summary, never the decision. The archives ("],
  ["`node builds/session-tools/check-decisions-in-force.mjs` must pass (each copied block byte for byte under its heading in its source).",
   "`node builds/session-tools/check-decisions-in-force.mjs` must pass (each copied block byte for byte under its heading in its source). (Builder's line, not Michael's words, under his decision of 2026-12-21, night, entry 221: the entry's line in `builds/c2-decisions-index.md` is written or corrected in the same commit, from the whole entry; that check fails if the index and the file differ.)"],
]);
edit("builds/c2-decisions-in-force.md", [
  ["A decision that replaces an entry moves that entry to \"Superseded\".\n",
   "A decision that replaces an entry moves that entry to \"Superseded\". In the same commit its line in the index, `builds/c2-decisions-index.md`, is written, corrected or taken out (entry 221); `node builds/session-tools/decisions-index.mjs --need` prints the entries that need one.\n"],
  ["(a line that does not parse fails the check). Whether each judgment",
   "(a line that does not parse fails the check), and that the index lists every entry in force once, in order, with its date, a known area, a summary and the hash of the entry's text as it reads now (whether a summary is true rests on review). Whether each judgment"],
]);
edit("builds/session-tools/common-rules.txt", [
  ["- Tests and usage (Michael, 2026-12-03",
   "- Decisions in force (Michael, 2026-12-21, night, word for word): \"Before any build, review or deploy, it reads every full entry for the areas that work touches. Reviewers in group 1 always read the full money-code entries.\" (\"It\" is a session. How, the builder's wording: node builds/session-tools/decisions-index.mjs --area \"money code\" lists the parts; add --part 1, then every part to the last, each through the time-limit script or read whole. An index line is a summary, never the decision.)\n- Tests and usage (Michael, 2026-12-03"],
]);
edit("builds/c2-proposal-startup-decisions-2026-12-21.md", [
  ["# PROPOSAL, NOT IN FORCE: how", "# REPLACED BY ENTRY 221, NOT IN FORCE: how"],
  ["which replace this proposal wherever they differ.** The index is a piece of its own, not yet built; until it is built, reviewed and merged, every session reads `builds/c2-decisions-in-force.md` whole, as now. Everything below is the builder's wording from before his decision.",
   "which replace this proposal.** What was built from his rules is `builds/c2-decisions-index.md`, with the reading rules in its opening text and in CLAUDE.md. Everything below is the builder's wording from before his decision, kept as the record; none of it is a rule."],
  ["**Where the parts are:** the index", "**Where the parts were (replaced by entry 221; the parts named here were not used):** the index"],
  ["and come in only with his yes; the index is then made again from the decisions file of that day.", "and stay there: they held an index made of whole notes, which his rules replaced."],
  ["does not cover this proposal.", "did not cover this proposal."],
  ["## The rule, if approved (it would go into CLAUDE.md under \"Start-of-session rule\")", "## The rule as proposed (never in force; replaced by entry 221)"],
]);
edit("builds/session-tools/check-docs-trim.mjs", [
  ["//                                                                 name the commit that merged the trim into main)\n",
   "//                                                                 name the commit that merged the trim into main)\n// From now on run it as: node builds/session-tools/check-docs-trim.mjs 1a7e4b0 (the trim's merge into main, 2026-12-21). Without a commit it\n// fails since the decisions-file index changed CLAUDE.md, by design: the proof is of the trim, not of later edits.\n"],
]);
edit("builds/session-tools/startup-size.mjs", [
  ["// Usage: node builds/session-tools/startup-size.mjs <base commit>\n",
   "// Usage: node builds/session-tools/startup-size.mjs <base commit>\n// Since entry 221 (2026-12-21) a session reads the index of the decisions file at the start, not the file; it also prints each area's entries.\n"],
  ["import path from \"node:path\";\n", "import path from \"node:path\";\nimport { AREAS, compareIndex } from \"./decisions-index-common.mjs\";\n"],
  ["let saved = 0, was = 0;\nfor (const f of [\"CLAUDE.md\", \"PROJECT_STATE.md\", \"builds/build-c2-log.md\", \"builds/c2-decisions-in-force.md\"]) {\n  const a = size(old(f)), b = size(now(f));",
   "const DIF = \"builds/c2-decisions-in-force.md\", INDEX = \"builds/c2-decisions-index.md\";\nconst had = (f) => { try { return old(f); } catch { return null; } };\nconst indexBefore = had(INDEX);\nlet saved = 0, was = 0;\nfor (const f of [\"CLAUDE.md\", \"PROJECT_STATE.md\", \"builds/build-c2-log.md\", INDEX]) {\n  // Before the index existed, the whole decisions file stood in its place.\n  const a = size(f === INDEX ? indexBefore ?? old(DIF) : old(f)), b = size(now(f));"],
  ["console.log(`${f}: ${a.bytes}", "console.log(`${f}${f === INDEX && indexBefore === null ? \" (before: the whole decisions file)\" : \"\"}: ${a.bytes}"],
  ["saved by the trim: about ${saved} a session`);",
   "saved: about ${saved} a session`);\nconst { entries, rows, problems } = compareIndex(now(DIF), now(INDEX));\nif (problems.length) console.log(`the index and the decisions file differ (${problems.length}); the area figures below may miss entries`);\nfor (const area of AREAS) {\n  const text = entries.filter((e) => rows.some((r) => r.n === e.n && r.areas.includes(area))).map((e) => e.text);\n  console.log(`full entries, ${area}: ${text.length} entries, about ${size(text.join(\"\\n\\n\")).tokens} tokens`);\n}\nconsole.log(`the whole decisions file: ${entries.length} entries, about ${size(now(DIF)).tokens} tokens`);"],
]);
edit("builds/session-tools/decisions-index-common.mjs", [
  ["export function splitEntries(difText) {\n", "export function splitEntries(difText) {\n  // Entries the file's own \"Superseded in part\" list names.\n  const listed = new Set([...difText.matchAll(/^- Entry (\\d+), /gm)].map((m) => Number(m[1])));\n"],
  ["e.partReplaced = /", "e.partReplaced = listed.has(e.n) || /"],
]);
edit("builds/session-tools/check-decisions-in-force.mjs", [
  ["// Not checked by script (left to review): whether a block holds the whole of an item, and whether each judgment is right.\n//\n// Usage: node builds/session-tools/check-decisions-in-force.mjs [--file DRAFT.md] [path/to/an-old-live-log.md]\n",
   "// 11. The index, builds/c2-decisions-index.md, and this file agree (Michael's decision of 2026-12-21, night; entry 221): every entry in\n//     force has exactly one index line, in order, with the entry's date, one or more known areas, a summary, and the hash of the entry's\n//     text as it reads now (so a changed entry forces a fresh look at its line); an entry replaced in part says so in its summary.\n// Not checked by script (left to review): whether a block holds the whole of an item, whether each judgment is right, and whether an\n// index summary is true or its areas complete.\n//\n// Usage: node builds/session-tools/check-decisions-in-force.mjs [--file DRAFT.md] [--index DRAFT-INDEX.md] [path/to/an-old-live-log.md]\n// A draft given with --file is compared with an index only when --index names one; otherwise check 11 is not run, and the result says so.\n"],
  ["import { fileURLToPath } from \"node:url\";\n", "import { fileURLToPath } from \"node:url\";\nimport { compareIndex } from \"./decisions-index-common.mjs\";\n"],
  ["path.join(builds, \"c2-decisions-in-force.md\");\n",
   "path.join(builds, \"c2-decisions-in-force.md\");\nconst xi = argv.indexOf(\"--index\");\nconst INDEX = xi >= 0 ? path.resolve(argv.splice(xi, 2)[1]) : fi >= 0 ? null : path.join(builds, \"c2-decisions-index.md\");\n"],
  ["if (fails.length) { for",
   "// Check 11: the index and the file agree. A missing index file is a failure, never a skip.\nif (INDEX) {\n  let indexText = null;\n  try { indexText = readFileSync(INDEX, \"utf8\"); } catch { fails.push(`check 11: the index cannot be read: ${INDEX}`); }\n  if (indexText !== null) {\n    const c = compareIndex(dif.join(\"\\n\"), indexText);\n    for (const p of c.problems) fails.push(`check 11: ${p}`);\n    if (c.entries.map((e) => e.n).join() !== entries.map((e) => e.n).join()) fails.push(\"check 11: the entries compared with the index are not the entries this check read\");\n    console.log(`index lines: ${c.rows.length}, for ${entries.length} entries in force`);\n  }\n}\n\nif (fails.length) { for"],
  ["console.log(\"RESULT: PASS (checks 1 to 4 and 6 to 10)\");",
   "console.log(INDEX ? \"RESULT: PASS (checks 1 to 4 and 6 to 11)\" : \"RESULT: PASS (checks 1 to 4 and 6 to 10; check 11 NOT RUN: a draft without --index)\");"],
]);
