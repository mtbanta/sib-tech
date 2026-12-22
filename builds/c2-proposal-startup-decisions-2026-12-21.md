# REPLACED BY ENTRY 221, NOT IN FORCE: how a session reads the decisions file at the start (2026-12-21)

**Status: decided by Michael on 2026-12-21, night: yes, with his own rules (entry 221 of `builds/c2-decisions-in-force.md`), which replace this proposal.** What was built from his rules is `builds/c2-decisions-index.md`, with the reading rules in its opening text and in CLAUDE.md. Everything below is the builder's wording from before his decision, kept as the record; none of it is a rule.

**Where the parts were (replaced by entry 221; the parts named here were not used):** the index (`builds/c2-decisions-index.md`), its script (`builds/session-tools/decisions-index.mjs`) and the lines of `builds/session-tools/startup-size.mjs` that measure the index are not on `main`. They are on the branch `docs-trim-2026-12-21` at `f8e1285`, and stay there: they held an index made of whole notes, which his rules replaced. His approval of the documents trim (2026-12-21, about 9:21 PM CT; entry 220) did not cover this proposal.

## The question

`builds/c2-decisions-in-force.md` is by far the largest part of the start-up reading: about 141,000 tokens (an estimate, see below), against about 26,000 for the other three files after the trim. May a session read an index of it at the start, and then only the entries its work touches?

## The rule as proposed (never in force; replaced by entry 221)

> At the start of a session, read the opening text of `builds/c2-decisions-in-force.md` (down to "In force") and the whole index, `builds/c2-decisions-index.md`. Before planning, building, reviewing or deploying anything, read in full every entry the index shows as touching it, and search the decisions file for the names involved (the setting, the command, the file, the function). When unsure whether an entry touches the work, read it. Never act on, quote or tell a subagent an index line: only the entry. After every change to the decisions file, run `node builds/session-tools/decisions-index.mjs`; `--check` must pass before the commit.

## What it saves (an estimate)

- Now: about 140,900 tokens each session.
- With the rule: about 2,100 (opening text) plus about 46,900 (index), so about 91,900 fewer, less the entries read (about 650 each on average; 30 entries would be about 20,000).
- Method: characters divided by 2.69, the ratio in Michael's /context reading of CLAUDE.md (62,968 characters, 23.4k tokens). The figures are those of `f8e1285`, printed there by `node builds/session-tools/startup-size.mjs 6e4defe`; the decisions file has grown a little since. A /context reading after a restart would make them a measurement.

## The risk

- **Cut lines mislead, so none is cut.** The first version of the index kept about 160 characters of each note (about 15,500 tokens). Its line for entry 202 said item 1 was in force; the part cut off says that item is not built. Its line for entry 14 stopped before the open request to propose raising the loss stop retry's per-check cap. Each line now gives the builder's note whole, which costs about 31,400 tokens more.
- **A note is still the builder's summary, not the decision.** It can leave out a detail or be wrong, and a session could then miss an entry that matters. What limits it: CLAUDE.md, always read whole, holds the standing rules on safety, money code, deploys and reviews; the search by name; and the reviewers, who can be told to read the decisions file whole for money-touching pieces.

**Builder's recommendation:** approve it, with group 1 reviewers still reading the whole decisions file.

No decision in `builds/c2-decisions-in-force.md` is changed by this proposal. Paper trading only.
