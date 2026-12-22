import { readFileSync, writeFileSync } from "node:fs";
const W = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-docs/builds/";
const edit = (f, pairs) => {
  let s = readFileSync(W + f, "utf8");
  for (const [a, b] of pairs) { if (s.split(a).length !== 2) throw new Error(`${f}: not once: ${a.slice(0, 80)}`); s = s.replace(a, () => b); }
  writeFileSync(W + f, s);
};
const trim = readFileSync(W + "session-tools/docs-trim.mjs", "utf8");
const lineOf = (start) => { const i = trim.indexOf(start); return trim.slice(i, trim.indexOf("\n", i)); };
const p20 = trim.slice(trim.indexOf('line("P20"'), trim.indexOf('line("P21"'));
edit("session-tools/docs-trim.mjs", [
  [p20, ""],
  ["at each split the new archive is added there, not here)", "at each split the new archive's entry is added there; in this paragraph only the split named above and the count of files below change)"],
  ["at: old[\"CLAUDE.md\"].indexOf(\"\\n## Project context\\n\") + 1,", "before: \"## Project context\","],
  ["are opened only when something needs them.\\n\\n\",\n}];", `are opened only when something needs them.\\n\\n",
}, {
  file: PS,
  before: "Raised by run 1 on 2026-10-08. Each is quoted and sourced in the run 1 deliverable. None is resolved.",
  text: "(Builder's pointer, not Michael's words.) Still not confirmed by a test order (note of 2026-11-03): whether Alpaca accepts fractional shares with our entry order (a bracket order); its documentation and forum suggest it does not. One paper test, with Michael's approval, would settle it. Until then, whole shares only; for load days Michael chose option A on 2026-11-03: a live list of 30 symbols priced well under 75 dollars, positions at most 75 dollars. The note is in \`PROJECT_STATE-archive-trim-1.md\`, passage P28; the sources are in \`builds/build-c2-log-archive-1.md\`, \\"Load day: whole shares\\".\\n\\n",
}];
for (const x of adds) x.at = find(x.file, \`\\n\${x.before}\\n\`) + 1;`],
  ["before: \"## Project context\", text: x.text", "before: x.before, text: x.text"],
  ["each entry pointing to its own record.", "nearly every entry naming its own record (the two git set-up entries of October name none)."],
  ["The review is done; the two proposals it names are kept as open backlog in the decisions file, entry 14, in Michael's request; the rest is a pointer.",
    "The review is done. Of the proposals it names, the lighter polling and the loss stop retry's per-check cap of 15 are kept as open backlog in entry 14 of the decisions file, and raising its budget above 60 a minute was superseded (\\\"Free to 75\\\", the same entry's note). The rest is a pointer."],
  ["the five decisions it names are entry 202 of the decisions file, and the paging work", "the five decisions it names are entry 202 of the decisions file (partly replaced by entries 204 and 205), and the paging work"],
  ["Done: the wording went into the speed release (decisions file, entry 10 item 6) and the load day was approved, built and run (entry 6). The one open item of that list, item 2, stays (also entry 5).",
    "Done: the wording went into the speed release (decisions file, entry 10 item 6), and the load day was approved (entry 6) and built. What it still carries, the unconfirmed fact about fractional shares and Michael's option A, is in a line added to Open Issues. Item 2 of the same list is still open and stays live."],
  ["passages P19 to P28.\\n\\n\");", "passages P19 and P21 to P28.\\n\\n\");"],
]);
edit("session-tools/check-docs-trim.mjs", [
  ["What it cannot prove: that a reason in the manifest is right (that is for review).",
    "What it cannot prove, so review must read them:\n// that a reason in the manifest is true, that a passage it calls done or superseded is, or that the words inside a labelled pointer or added\n// line are true. A false reason or a false pointer passes every check here (the first review round found a false reason that did)."],
]);
edit("session-tools/decisions-index.mjs", [
  ["// Writes builds/c2-decisions-index.md: one line for each entry of builds/c2-decisions-in-force.md (number, date, the start of the builder's\n// note on what is in force).", "// Writes builds/c2-decisions-index.md: one line for each entry of builds/c2-decisions-in-force.md (number, date, the whole of the builder's\n// note on what is in force, never cut: a cut note can say \"in force\" and lose \"replaced in part\")."],
  ["const MAX = 160;\n", ""],
  ["${note.length > MAX ? `${note.slice(0, note.lastIndexOf(\" \", MAX))} ...` : note}", "${note}"],
  ["its number, its date, and the start of the builder's note on what is in force (the builder's words, cut short; not Michael's words). It is a finding aid only: act on the entry itself, never on this line.", "its number, its date, and the whole of the builder's note on what is in force, superseded or spent (the builder's words, not Michael's). It is a finding aid only: act on the entry itself, which holds the decision, never on this line."],
]);
for (const f of ["daily-review-brief.md", "midday-review-brief.md"]) edit(f, [["CLAUDE.md says where each starts)", "`builds/build-c2-log-index.md`, which CLAUDE.md points to, says where each starts)"]]);
