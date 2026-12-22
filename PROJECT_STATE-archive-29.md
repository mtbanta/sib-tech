# PROJECT_STATE archive 29 (moved out of PROJECT_STATE.md on 2026-12-22, about 3:40 PM CT, by Michael's archiving rule of 2026-12-03, at the session restart)

Word for word from PROJECT_STATE.md as committed at the split's base (`6894095`). These entries are history: the resume notes of 11:58 PM and 10:50 PM Monday 2026-12-21 were superseded by the resume note of 3:18 PM Tuesday 2026-12-22. Michael's decisions in them still stand unless a later entry, the C2 log or CLAUDE.md changes them. Proof: `node builds/session-tools/check-ps-split29.mjs 6894095`.

## Index (one line per line of the moved block)

- **Resume note, 2026-12-21 (Monday, 11:58 PM CT, by `date` 00:56 Eastern, Tuesday).** Read the C2 log's "Handoff for the 
- - **Merged tonight, reviewed, not deployed (both ride the switch-back):** the emergency close-out's further tries (group
- - **Tuesday 2026-12-22's three waits were started again at 7:50 AM CT in the session of that morning** (the night sessio
- - **Must not be missed: the switch-back to 15** (deploy `main`) after Thursday 2026-12-24's 12:00 PM CT close and before
- - **Being built on 2026-12-22 (entry 229), each on its own branch:** (1) the `status` items (group 2 PASS in round 2, me
- - Paper trading only; research input for a human decision, never an instruction to act.
- **Resume note, 2026-12-21 (Monday, 10:50 PM CT, by `date` 23:50 Eastern).** Read the C2 log's "Handoff for the next sess
- - **First: Tuesday 2026-12-22's three waits are NOT set.** Start them before 10:25 AM CT; the commands are at the top of
- - **Must not be missed: the switch-back to 15** (deploy `main`) after Thursday 2026-12-24's 12:00 PM CT close and before
- - **Live:** v80 (`6bad7a2`), close-out at 2:30 PM CT, Tuesday to Thursday. Rollback: `rollback-v79`, `rollback-v78`, `ro
- - **Merged into `main` tonight, reviewed, not deployed (it rides the switch-back):** short-position fixes 1 and 2, the m
- - **Start-up reading:** `builds/c2-decisions-index.md` instead of the whole decisions file; full entries of an area befo
- - **Waiting for Michael:** three proposals (the emergency close-out's tries, the quick sale's wait, three alert wordings
- - Paper trading only; research input for a human decision, never an instruction to act.

## Block, byte for byte

**Resume note, 2026-12-21 (Monday, 11:58 PM CT, by `date` 00:56 Eastern, Tuesday).** Read the C2 log's "Handoff for the next session (written 11:58 PM CT Monday 2026-12-21, by `date` 00:56 Eastern, Tuesday)" first, then the 10:50 PM one above it; it replaces the notes below for what it covers.
- **Merged tonight, reviewed, not deployed (both ride the switch-back):** the emergency close-out's further tries (group 1) and the three alert wordings (group 2). Suite 3,232 of 3,232.
- **Tuesday 2026-12-22's three waits were started again at 7:50 AM CT in the session of that morning** (the night session was cleared; none of its waits was left running). After another restart they must be started again (the commands are in the 10:50 PM handoff).
- **Must not be missed: the switch-back to 15** (deploy `main`) after Thursday 2026-12-24's 12:00 PM CT close and before 8:00 AM CT Monday 2026-12-28. No deploy before it.
- **Being built on 2026-12-22 (entry 229), each on its own branch:** (1) the `status` items (group 2 PASS in round 2, merged into `main` at `33d4afa`, riding the switch-back, whose first check is now `git diff 33d4afa main -- stacks/cyrus scripts .githooks`); (2) the clock check before close-out sales in the last 5 minutes (entries 226 and 230, the 2-second cap included; `close-clock-check-2026-12-22` at `96824a1`, group 1 PASS, not merged); (3) the loss stop staying in charge after `stop` or `flatten`, until `resume`, with the corrected `stop` reply (entry 227; `loss-stop-stays-2026-12-22` at `6ba95cf`, group 1 PASS in round 4, entry 231, not merged). **Pieces 2 and 3 are merged only after the switch-back is deployed and verified.** **After the end-of-day review of 2026-12-22 (entry 232):** bring Michael one list, the approved but held `stop` help-line fix plus the day's review findings, each with a recommendation and review group; build nothing on it before Michael decides (the list so far is in the C2 log). The 10:30 and 12:30 reviews are logged: the day's pass rule fails on one case only (BP at 9:00, 7.56 s without a stop); the 12:30 session holds and adds no code change to the list. Two items of it are decided and built on `sale-records-2026-12-22` at `1a43931` (entry 233: record-only, group 2 PASS in round 2, unmerged until after the switch-back).
- Paper trading only; research input for a human decision, never an instruction to act.

**Resume note, 2026-12-21 (Monday, 10:50 PM CT, by `date` 23:50 Eastern).** Read the C2 log's "Handoff for the next session (written 10:50 PM CT Monday 2026-12-21, by `date` 23:50 Eastern)" first; it replaces the notes below for everything it covers.
- **First: Tuesday 2026-12-22's three waits are NOT set.** Start them before 10:25 AM CT; the commands are at the top of the handoff.
- **Must not be missed: the switch-back to 15** (deploy `main`) after Thursday 2026-12-24's 12:00 PM CT close and before 8:00 AM CT Monday 2026-12-28. No deploy before it.
- **Live:** v80 (`6bad7a2`), close-out at 2:30 PM CT, Tuesday to Thursday. Rollback: `rollback-v79`, `rollback-v78`, `rollback-v77`, `rollback-v74`. Never v80.
- **Merged into `main` tonight, reviewed, not deployed (it rides the switch-back):** short-position fixes 1 and 2, the messaging cleanups, the open-orders guard and its notes. Also merged: the documents trim, the decisions index, the refusal tests (suite 3,214 of 3,214).
- **Start-up reading:** `builds/c2-decisions-index.md` instead of the whole decisions file; full entries of an area before any build, review or deploy in it (Michael, entry 221).
- **Waiting for Michael:** three proposals (the emergency close-out's tries, the quick sale's wait, three alert wordings), in the log entry just before the handoff.
- Paper trading only; research input for a human decision, never an instruction to act.

