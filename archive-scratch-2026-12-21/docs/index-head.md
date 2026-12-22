# Index of Michael's decisions in force (build C2)

**A line here is the builder's summary, never the decision.** The decision is the full entry of the same number in `builds/c2-decisions-in-force.md`. Never act on a line, quote it as Michael's or pass it on as a rule: open the entry.

**Michael's rules for this index (2026-12-21, night; entry 221, word for word):** "The index lists every entry in force with a one-line summary and its area (money code, messaging, reviews, deploys, accounts). At start-up a session reads the index only. Before any build, review or deploy, it reads every full entry for the areas that work touches. Reviewers in group 1 always read the full money-code entries. A script check proves the index lists every entry in force, and the decisions file's own check fails if they ever differ."

The rest of this text is the builder's.

- **To read an area's full entries:** `node builds/session-tools/decisions-index.mjs --area "money code"` lists the parts; add `--part 1`, then every part to the last. `--entry 34,57` prints single entries.
- **A line:** number, date, areas ("all five" means every area), a short hash of the entry's text and of its lines in the decisions file's "Superseded in part" list, the summary. "Part replaced" means a later decision replaced some of that entry; the entry says what. An entry has an area when something in force in it must be followed or known by whoever plans, builds or reviews that kind of work; a working rule that fits no single area has all five. Retired numbers (188, 218) have no line.
- **When a decision is added or an entry changes:** `--need` prints each entry that needs a line. Read the whole entry, write or correct its line, and commit both files together. `node builds/session-tools/check-decisions-in-force.mjs` must pass; it cannot tell whether a summary is true, so review reads the summaries.

Paper trading only. Research input for a human decision, never an instruction to act.
