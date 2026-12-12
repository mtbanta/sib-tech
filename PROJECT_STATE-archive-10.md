# PROJECT_STATE archive 10 (moved out of PROJECT_STATE.md on 2026-12-11, evening, by Michael's archiving rule of 2026-12-03, at the session restart)

Word for word from PROJECT_STATE.md. These entries are history: each was superseded by a later one. Michael's decisions in them still stand unless a later entry, the C2 log or CLAUDE.md changes them.

## Index (one line per paragraph of the moved blocks)

Block 1:
- Earlier resume note, superseded by the note above. **Resume note (2026-12-11, Friday; written 11:31 AM CT by `date`). Re
- Earlier resume note, superseded by the note above. **Resume note (2026-12-10, night, Thursday; written 9:08 PM CT by `da

Block 2:
- Earlier entry, superseded by the paragraph above: **Update, 2026-12-11 (Friday; 11:31 AM CT by `date`): live v63; mid-da
- Earlier entry, superseded by the paragraph above: **Update, 2026-12-10 (night, Thursday; 9:08 PM CT by `date`): Michael'

## Blocks, byte for byte

<!-- block 1 start -->
Earlier resume note, superseded by the note above. **Resume note (2026-12-11, Friday; written 11:31 AM CT by `date`). Read the end of builds/build-c2-log.md first (from "New session: Michael's instructions (Friday 2026-12-11, about 11:15 AM CT), saved verbatim").** `main` is pushed after this commit. Live: **`4d2635b`, v63** (measured with the approved Fly script at 11:18 AM CT); rollback `rollback-v62` (`100eda9`), then `rollback-v61` (`f54bda9`). Today: the 10:30 mid-day review (run late, read only) is in the C2 log; Michael sent `go` at 11:17 AM. Waits running as background commands of the session: `fri-midday2` (node pid 78647) and `fri-eod` (node pid 78649), from `.../scratchpad/waits/`. Archiving done: C2 log split 13 (`builds/build-c2-log-archive-13.md`), PROJECT_STATE.md split 9, both proven byte for byte. Free space 78 GB.

Earlier resume note, superseded by the note above. **Resume note (2026-12-10, night, Thursday; written 9:08 PM CT by `date`). Read "Handoff for the new session, updated (Friday 2026-12-11; written 9:08 PM CT Thursday by `date`)" and the session close-out after it, at the end of builds/build-c2-log.md, first.** `main` is pushed. Live: **`4d2635b`, v63** (B1, `sync_lookups`; measured with the approved Fly script); rollback `rollback-v62` (`100eda9`), then `rollback-v61` (`f54bda9`); `rollback-v63` marks `4d2635b`. Since v63 only documents, the log and one test changed (nothing to deploy). Michael's answers of the night are done: his piece d confirmation in both briefs (measure (1) decides; measure (2) never fails a session on its own); his pull-before-push addition in CLAUDE.md with the builder's note, which he confirmed as written the same night; the retry-wait test (round 4 PASS); his live-trading decision on capped entries recorded (3 s wait to fill for live; paper stays 5 s). The new session sets Friday's three waits (as background commands of the session, from a copy of `builds/session-tools/phase-wait.mjs` in its scratch folder): `node phase-wait.mjs fri-midday 2026-12-11 midday 2026-12-11T16:30:30Z 30 300 2026-12-11T19:30:00Z 2026-12-11T19:32:00Z`; `node phase-wait.mjs fri-midday2 2026-12-11 midday2 2026-12-11T18:30:30Z 30 300 2026-12-11T20:30:00Z 2026-12-11T20:32:00Z`; `node phase-wait.mjs fri-eod 2026-12-11 summary 2026-12-11T21:05:30Z 30 300 2026-12-12T03:00:00Z 2026-12-12T03:02:00Z`. Free space 78 GB. Scratch folder: the session's own harness scratch folder.
<!-- block 1 end -->
<!-- block 2 start -->
Earlier entry, superseded by the paragraph above: **Update, 2026-12-11 (Friday; 11:31 AM CT by `date`): live v63; mid-day review done late; C2 log split 13.** The 10:30 review held the pass rule on everything counted; one piece d case (ORA-4, 5.33 s, in the 9:00 slow-sync cluster) is over 5 s as the brief scores it, for Michael's ruling. Time to last sale 7.90 s, to confirmed flat 11.86 s. Paper trading only; research input for a human decision, never an instruction to act.

Earlier entry, superseded by the paragraph above: **Update, 2026-12-10 (night, Thursday; 9:08 PM CT by `date`): Michael's answers of the night applied; live still v63.** Briefs carry his piece d confirmation; CLAUDE.md carries his pull-before-push addition (with a builder's note for him to confirm); the retry-wait test added (tests only, group 2 PASS in his extra round 4); his live-trading decision on capped entries recorded in the C2 log. Each documents change passed group 2 in round 3. Paper trading only; research input for a human decision, never an instruction to act.
<!-- block 2 end -->
