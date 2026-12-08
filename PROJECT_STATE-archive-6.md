# PROJECT_STATE archive 6 (moved out of PROJECT_STATE.md on 2026-12-08, evening, by Michael's archiving rule of 2026-12-03, at the session restart)

Word for word from PROJECT_STATE.md. These entries are history: each was superseded by a later one. Michael's decisions in them still stand unless a later entry, the C2 log or CLAUDE.md changes them.

## Index (one line per paragraph of the moved blocks)

Block 1:
- **Earlier resume note, superseded by the Current Stage entry of 2026-12-08 (7:31 AM CT). Resume note (2026-12-08, 3:00 A
- **Build night (2026-12-08, about 1:25 AM CT).** Two deploys tonight, both through the off-hours checker: 11:48 PM CT `6a

Block 2:
- **Update, 2026-12-08 (7:31 AM CT, Tuesday): new session, trading day (v57, three sessions).** Michael's instructions are

## Blocks, byte for byte

<!-- block 1 start -->
**Earlier resume note, superseded by the Current Stage entry of 2026-12-08 (7:31 AM CT). Resume note (2026-12-08, 3:00 AM CT): the build night is done and it is safe to restart; read "Handoff for the new session (Tuesday 2026-12-08, written 2:24 AM CT by `date`)" near the end of builds/build-c2-log.md first, then the entries after it (the reviewed wait script with the 12:30 pause, the gap tests, the final checks).** Live: `b780bf7` (inferred v57). Waiting for Michael: piece d's flags 2 and 4, the R1 and piece a readings, and his hand-applied guard change (steps in that handoff).

**Build night (2026-12-08, about 1:25 AM CT).** Two deploys tonight, both through the off-hours checker: 11:48 PM CT `6aa30b2` (inferred v56) = piece A (three sessions a day: second pause 12:30 PM CT, re-screen at each pause, 25-name list) + piece e (log fixes) + Sunday's piece C (wording); and 1:21 AM CT `b780bf7` (inferred v57) = v56 + piece c (quick sale re-checks the held count) + piece a (close-out speed P and A) + piece b (R1, off by default, `r1 on|off`). Rollback `rollback-v56`, then `rollback-v55`. Piece g (the guard) passed group 2 and is on main in `builds/guard-change-2026-12-06/` for Michael to apply by hand. Piece d waits for Michael's answers on its flags 2 and 4; meanwhile it was merged onto main and passed both groups within the ask (`capped-partial-2026-12-07` at `6f1cbf7`). Running record: builds/build-c2-log.md from "Resumed after the usage reset".

<!-- block 1 end -->
<!-- block 2 start -->
**Update, 2026-12-08 (7:31 AM CT, Tuesday): new session, trading day (v57, three sessions).** Michael's instructions are in the C2 log ("New session: Michael's instructions (Tuesday 2026-12-08, about 7:28 AM CT), saved verbatim"). Done: the restart archiving (C2 log split 8, `builds/build-c2-log-archive-8.md`; this file split 5, `PROJECT_STATE-archive-5.md`; both proven byte for byte); waits set for 10:30, 12:30 and the end of day. Michael accepted piece d as built (flags 2 and 4, the two-post reply): deploy at the 10:30 pause by the mid-day route with his written yes. To build today: R1 fix 1 (re-cancel R1's order once Alpaca finishes its change), piece a's quote age 3 s, the raise-wait logging quirk; each deploys at a pause with his written yes, or after the close if not ready by 12:30 PM. Piece c's one-request overdraft is a known limit, no fix. Free space: 82 GB.

<!-- block 2 end -->
