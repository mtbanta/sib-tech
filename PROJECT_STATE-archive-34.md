# PROJECT_STATE archive 34 (moved out of PROJECT_STATE.md on 2026-12-30, about 5:32 PM CT, by Michael's archiving rule of 2026-12-03)

Word for word from PROJECT_STATE.md as committed at the split's base (`c637756`). These entries are history: the resume notes of Wednesday 2026-12-30 (3:12 PM CT) and Tuesday 2026-12-29 (6:53 PM CT) were superseded by later ones. Michael's decisions in them still stand unless a later entry, the C2 log or CLAUDE.md changes them. Proof: `node builds/session-tools/check-ps-split34.mjs c637756`.

## Index (one line per line of the moved block)

- **Resume note, 2026-12-30 (Wednesday, about 3:12 PM CT, from the clock).** Read the C2 log's "Handoff for the next s
- - **Thursday 2026-12-31, before 10:25 AM CT: start three waits.** None is running. The commands are at the top of th
- - **Live:** v84 (`main` at `3503d3b`). Its first day passed: all close-outs flat, no rate-limit errors, worst time w
- - **Session 3 did not trade:** `go` came at 12:25 PM CT, after the 12:30 list's price window opened at 12:20, so no 
- - **Waiting for Michael:** whether to start those price reads during the first pause (list code, group 1); whether t
- - Nothing waits to be merged or deployed.
- - Paper trading only; research input for a human decision, never an instruction to act.
- Earlier entry, superseded by the paragraph above:
- **Resume note, 2026-12-29 (Tuesday, 6:53 PM CT, from the clock).** Read the C2 log's "Handoff for the next session (
- - **Wednesday 2026-12-30, before 10:25 AM CT: start three waits.** None is running. The commands are at the top of t
- - **Live:** v84 (`main` at `3503d3b`), v83 plus the fill wait's extra time at the scheduled close-outs; close-out at
- - **Waiting for Michael:** whether the loss stop should end a close-out's first 3 seconds (today it waits behind it)
- - Nothing waits to be merged or deployed. All of the evening's earlier commits are on GitHub.
- - Paper trading only; research input for a human decision, never an instruction to act.

## Block, byte for byte

**Resume note, 2026-12-30 (Wednesday, about 3:12 PM CT, from the clock).** Read the C2 log's "Handoff for the next session (written about 3:12 PM CT Wednesday 2026-12-30 ...)" first; it replaces every older resume note.
- **Thursday 2026-12-31, before 10:25 AM CT: start three waits.** None is running. The commands are at the top of the handoff. Thursday was not approved yet at 3:10 PM CT Wednesday.
- **Live:** v84 (`main` at `3503d3b`). Its first day passed: all close-outs flat, no rate-limit errors, worst time without a stop at a close-out 2.61 s. The fill wait's extra time was used once (0.45 s, IONQ) and ended with everything sold. Rollback goes to `rollback-v83`, then `rollback-v82`, then `rollback-v81`.
- **Session 3 did not trade:** `go` came at 12:25 PM CT, after the 12:30 list's price window opened at 12:20, so no list could be built. Until that changes, `go` must be sent before 12:20 PM CT.
- **Waiting for Michael:** whether to start those price reads during the first pause (list code, group 1); whether the loss stop should end a close-out's first 3 seconds; sending the questions to Alpaca and Anthropic.
- Nothing waits to be merged or deployed.
- Paper trading only; research input for a human decision, never an instruction to act.

Earlier entry, superseded by the paragraph above:

**Resume note, 2026-12-29 (Tuesday, 6:53 PM CT, from the clock).** Read the C2 log's "Handoff for the next session (written 6:53 PM CT Tuesday 2026-12-29 ...)" first; it replaces every older resume note.
- **Wednesday 2026-12-30, before 10:25 AM CT: start three waits.** None is running. The commands are at the top of the handoff. Wednesday is approved.
- **Live:** v84 (`main` at `3503d3b`), v83 plus the fill wait's extra time at the scheduled close-outs; close-out at 2:45 PM CT. Neither has traded yet. Rollback goes to `rollback-v83`, then `rollback-v82`, then `rollback-v81`.
- **Waiting for Michael:** whether the loss stop should end a close-out's first 3 seconds (today it waits behind it), and sending the questions to Alpaca and Anthropic.
- Nothing waits to be merged or deployed. All of the evening's earlier commits are on GitHub.
- Paper trading only; research input for a human decision, never an instruction to act.

