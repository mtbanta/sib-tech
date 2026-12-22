# PROPOSAL, NOT IN FORCE: how a session reads the decisions file at the start (2026-12-21)

**Status: waiting for Michael's yes or no.** It stands apart from the rest of the documents trim: he can approve the trim and refuse this, or the other way round. Everything here is the builder's wording. Until he approves it, every session reads `builds/c2-decisions-in-force.md` whole, as now.

## The question

`builds/c2-decisions-in-force.md` is by far the largest part of the start-up reading: about 141,000 tokens of about 183,000 (an estimate, see below). May a session read an index of it at the start, and then only the entries its work touches?

## The rule, if approved (it would go into CLAUDE.md under "Start-of-session rule")

> At the start of a session, read the opening text of `builds/c2-decisions-in-force.md` (down to "In force") and the whole index, `builds/c2-decisions-index.md`. Before planning, building, reviewing or deploying anything, read in full every entry the index shows as touching it, and search the decisions file for the names involved (the setting, the command, the file, the function). When unsure whether an entry touches the work, read it. Never act on, quote or tell a subagent an index line: only the entry. After every change to the decisions file, run `node builds/session-tools/decisions-index.mjs`; `--check` must pass before the commit.

## What it saves (an estimate)

- Now: about 140,900 tokens each session.
- With the rule: about 2,100 (opening text) plus about 15,500 (index), so about 123,300 fewer, less the entries read (about 650 each on average; 30 entries would be about 20,000).
- Method: characters divided by 2.69, the ratio in Michael's /context reading of CLAUDE.md (62,968 characters, 23.4k tokens). `node builds/session-tools/startup-size.mjs <commit>` prints the figures. A /context reading after a restart would make them a measurement.

## The risk

A session could miss an entry whose index line does not show that it matters, because each line is only the first 160 characters or so of the builder's note. What limits it: CLAUDE.md, always read whole, holds the standing rules on safety, money code, deploys and reviews; the search by name; and the reviewers, who can be told to read the decisions file whole for money-touching pieces.

**Builder's recommendation:** approve it, with group 1 reviewers still reading the whole decisions file.

No decision in `builds/c2-decisions-in-force.md` is changed by this proposal. Paper trading only.
