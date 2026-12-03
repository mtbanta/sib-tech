# Proposal: the documents job (2026-12-03)

Michael's item 4 of 2026-12-03 (about 5:00 AM, verbatim in the C2 log): a proposal first, then group 2. **Nothing changes until he approves the list of what moves.** Drafts of the new files are already built in the builder's scratch folder (not the repo). On a yes, the builder copies them in, group 2 reviews the result (up to 3 rounds), then it is committed and pushed.

## a. CLAUDE.md

### Size, before and after

| | Characters | Lines | Tokens |
| :-- | --: | --: | --: |
| Now | 61,923 | 241 | about 23,000 (Michael's figure) |
| Proposed | 29,330 | 147 | about 10,900 (estimate) |

The token figure after is an **estimate**: the character count scaled by Michael's 23,000 for today's file. `/context` after the change turns it into a measurement. The cut is 53% either way, because it is the same file measured the same way.

### What moves to `builds/claude-md-archive-1.md` (word for word)

1. **39 "State on ..." lines** from the "Build C2" list, 2026-11-05 (evening) to 2026-12-02 (6:25 PM), releases v10 to v48. About 31,500 characters.
2. **The whole "## Research runs" section** (67 lines). It covers the `runs/` files table, the trajectory file, what done means for a run, the auto-mode carve-out, the Git wiring, and "one commit and one push per run".

The archive opens with an index of headings and a line saying nothing in it is in force unless CLAUDE.md says so.

### What stays in CLAUDE.md, and what is added

- **Every standing rule stays word for word, where it is:** the override's list of superseded rules, autonomy, hard stops, paper only, credentials and the secret scan, hooks and their exception, review rounds, retry loops, background waits, folders and their exceptions, this morning's background-output clarification, archiving the C2 log, no unasked change to money code, stack separation, the rulings after piece 0, the evening limits flow, Build C2 with its hard stops, the market-hours rule and both deploy exceptions, the afternoon load window, the Fly metrics token, when limits can change, sells, and the Discord footer. Tech stack, Build order, How I work and Conventions also stay.
- **The latest state line stays** (today v49; v50 if piece b ships tonight). From then on, each new state line replaces it, and the old one moves to the archive.
- **Added: "Standing rulings carried out of the release history".** Some old state lines carry a ruling that is still in force. Each such ruling is copied word for word, with the date of the line it came from:
  - the reserve fixed at 80 for good (2026-11-07);
  - the stack frozen except for bug fixes and what paper tests show, with the next phase the strategy (2026-11-17);
  - waits in the stack's own sale queue do not fail the 5-second rule (2026-11-18);
  - deploy tools run only from a clean clone of the reviewed commit, with the tool's blob hash recorded (2026-11-21);
  - the checker refuses from 8:00 AM until the open (2026-11-21);
  - rollbacks go through the reviewed checker (2026-11-21);
  - the close-out at 2:45 PM CT for good (2026-11-24);
  - item 3, the exit pair closed by its stop, held by choice (d) until the strategy phase (2026-11-27).
  
  A script confirmed that each quote is in today's file exactly.
- **Added: a two-line pointer** in place of the research-run section.

### Proof that nothing is lost

The builder's script rebuilds today's CLAUDE.md from the new CLAUDE.md and the archive. It removes the carried block, puts back the 39 lines and puts back the research section. The rebuild **equals today's file byte for byte** (checked on the drafts). The same check runs again on the files as committed.

### Questions for Michael (the safer option kept meanwhile)

1. Should the item 3 holding (choice (d)) stay in CLAUDE.md as carried? Kept as carried, the safer option.
2. Some state lines also describe how features behave: exit pairs off each morning, trailing off each morning, `pair on` day by day, the first entry at 8:40. These are code behaviour, not rules, so they move with the history. The review briefs and the code still say them. If he wants any of them kept in CLAUDE.md, name it.
3. Two lines name questions open at their date: item 2 on branch `midday-2026-11-16-b` "awaiting Michael's ruling on running sales giving way to a close-out", and the close-out time "back to 15 ... unless Michael chooses". The second was settled (2:45 PM for good, carried). The builder has not confirmed whether the first was ever ruled. It moves with the history; if Michael still wants it open, it belongs in PROJECT_STATE.md's Open Issues.

## b. PROJECT_STATE.md: an archive rule

**Proposed rule for CLAUDE.md** (the builder's wording, modelled on Michael's C2 log rule; he may change it): "Archive older sections of PROJECT_STATE.md at every session restart, or when it passes about 2,500 lines, whichever comes first. Keep in the live file the current stage and everything still in force; move the rest to the next numbered archive file (`PROJECT_STATE-archive-<n>.md`) with a heading index; prove with a script that the archive's body plus the live file's body equal the old file byte for byte."

**The first split, if approved** (PROJECT_STATE.md is 819 lines and about 194,600 characters):

- **Moves to `PROJECT_STATE-archive-1.md`:** the "Current Stage" entries from "Update, 2026-12-02 (6:25 PM CT, Wednesday, evening session)" back to "NOT STARTED. Created October 7, 2026". That is 467 lines and about 132,400 characters, every one an entry later superseded.
- **Stays:**
  - the file's header;
  - the two newest Current Stage entries: v49 live, and the 2026-12-02 9:30 PM handoff, which still lists parked items;
  - Completed, Open Issues, Decisions, the Runs table and Next Steps, unchanged.
  
  The result is 353 lines and about 62,200 characters.
- **Not in this split:** Open Issues and Next Steps (214 lines) may hold items that are done. Telling which are still in force takes a reading of each, so the first split leaves them whole. The builder can bring a list of items to move at the next restart.
- **Proof:** the moved block is one stretch of lines, so header, block and rest put back together equal today's file byte for byte (checked).

PROJECT_STATE.md is read at the start of each session, not loaded on every turn, so this saves reading time rather than per-turn tokens.

## c. Order on a yes

1. Copy in the drafts.
2. Rerun both byte-for-byte proofs on the files as written.
3. Group 2 reviews them (every standing rule still word for word; nothing in force only in an archive; links and headings resolve; the start-of-session rule and the C2 log's file list still true), up to 3 rounds.
4. Commit and push, then measure with `/context` in the next session.

Paper only. Research input for a human decision.
