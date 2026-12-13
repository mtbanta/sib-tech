# PROJECT_STATE archive 13 (moved out of PROJECT_STATE.md on 2026-12-13, about 11:20 AM CT, by Michael's archiving rule of 2026-12-03, at the session restart)

Word for word from PROJECT_STATE.md. These entries are history: each was superseded by a later one. Michael's decisions in them still stand unless a later entry, the C2 log or CLAUDE.md changes them.

## Index (one line per paragraph of the moved blocks)

Block 1:
- The earlier resume note of 2026-12-12 (evening, Saturday, 6:57 PM CT), word for word:
- > **Resume note (2026-12-12, evening, Saturday; written 6:03 PM CT by `date`, updated 6:57 PM CT). Read "Handoff for the

Block 2:
- **Update, 2026-12-12 (evening, Saturday; 6:57 PM CT by `date`): the Fly log reader.** By Michael's answers on the wrap-u
- **Update, 2026-12-12 (evening, Saturday; 6:03 PM CT by `date`): v65 live.** Saturday's outage of the not-flat check outs

## Blocks, byte for byte

<!-- block 1 start -->
The earlier resume note of 2026-12-12 (evening, Saturday, 6:57 PM CT), word for word:

> **Resume note (2026-12-12, evening, Saturday; written 6:03 PM CT by `date`, updated 6:57 PM CT). Read "Handoff for the new session (Monday 2026-12-14; written 6:03 PM CT Saturday by `date`)", then "Handoff for the new session, updated (Monday 2026-12-14; written 6:57 PM CT Saturday by `date`; ...)" and the updated session close-out, at the end of builds/build-c2-log.md, first.** Update of 6:57 PM: the read-only Fly log reader `stacks/cyrus/tools/fly-logs.mjs` (Michael's approval of 2026-12-12; group 2 PASS in round 3; no deploy, live still v65); the 7:25 AM alert keeps its mention. `main` is pushed. Live: **`6533283`, v65** (measured with the approved Fly script, deployed 6:02 PM CT Saturday) = v64 plus the not-flat check fix of 2026-12-12 (outside market hours: retries after 5 s, 30 s, 2 min, 10 min, then every 30 min, on a trading day also at 7:25 AM CT and then at most 5 minutes apart until the open; failure alerts at the start, when it works again, at most every 6 hours, and one with a mention if still failing 60 minutes before Armed; market hours unchanged); rollback `rollback-v64` (`370b4b3`), then `rollback-v63` (`4d2635b`); `rollback-v65` marks `6533283`. Saturday's outage (1:10 to 3:26 PM CT, Alpaca 503 then timeouts) was over by 5:02 PM. Waiting for Michael: the screen-after-open proposal's eight questions (`builds/c2-proposal-2026-12-11-screen-after-open.md`, section 13); the review notes in the handoff. Backlog as before. Position size stays 250 dollars. Monday's three wait commands are in the handoff (start them as background commands of the session, from a copy of `builds/session-tools/phase-wait.mjs` in the session's scratch folder). Free space 77 GB. Scratch folder: the session's own harness scratch folder.

<!-- block 1 end -->
<!-- block 2 start -->
**Update, 2026-12-12 (evening, Saturday; 6:57 PM CT by `date`): the Fly log reader.** By Michael's answers on the wrap-up: the 7:25 AM alert keeps its mention; a read-only Fly log reader (`stacks/cyrus/tools/fly-logs.mjs`, sibling of the Fly script) reads the worker's recent log lines with the token in the key file, bounded retries and paging; tested on the 6:02 PM start-up lines; CLAUDE.md's Fly exception covers it. Group 2, three rounds, PASS in rounds 2 and 3. No worker deploy; live still v65. Paper trading only; research input for a human decision, never an instruction to act.

**Update, 2026-12-12 (evening, Saturday; 6:03 PM CT by `date`): v65 live.** Saturday's outage of the not-flat check outside market hours (1:10 to 3:26 PM CT; Alpaca 503, then timeouts; retried on every pass, alert every 30 minutes) is logged; the fix (Michael's instructions of 2026-12-12 and his answers "All outside hours" and "Same as no-session days") is built, reviewed (groups 1 and 2, three rounds, PASS in rounds 2 and 3) and deployed as v65 (`6533283`). Restart archiving: C2 log split 15, PROJECT_STATE.md split 11. Paper trading only; research input for a human decision, never an instruction to act.

<!-- block 2 end -->
