# PROJECT_STATE archive 16 (moved out of PROJECT_STATE.md on 2026-12-14, about 5:35 PM CT, by Michael's archiving rule of 2026-12-03, at the session's stop before a restart)

Word for word from PROJECT_STATE.md. These entries are history: each was superseded by a later one. Michael's decisions in them still stand unless a later entry, the C2 log or CLAUDE.md changes them.

## Index (one line per paragraph of the moved blocks)

Block 1:
- **Resume note (2026-12-14, Monday, early morning; written 1:44 AM CT, between `date` readings of 1:42 and 1:44 AM; first
- The resume note below (2026-12-14, 12:22 AM) is superseded by the one above; it moves to the next archive at the session
- **Resume note (2026-12-14, Monday, early morning; written 12:22 AM CT). Read "Handoff for the next session (written 12:2
- The resume note below (2026-12-13, night) is superseded by the one above; it moves to the next archive at the session re
- **Resume note (2026-12-13, night, Sunday; written 10:10 PM CT, `date` 10:03 PM). Read "Handoff for the next session (wri

Block 2:
- **Resume note, 2026-12-14 (Monday, 4:09 PM CT, by `date` 4:07 PM): restart before tonight's builds.** Live: **v70** (`8f
- - (a) the tests-and-comments commit and its group 1 review (not started; round 0 of 3; no worker deploy);
- - (b) documentation hygiene (ask Michael for its scope; the open question on dropping older copies from the live C2 log 
- - (c) the records-only short-stall hook (group 2).
- Tuesday 2026-12-15: Michael decides on the shadow list after the two mid-day pauses; the three wait commands are in the 
- **Update, 2026-12-14 (Monday, 3:12 PM CT, by `date` 3:11 PM): v70 (`8ff28be`) live, deployed at 3:10 PM CT after the dai
- - the `status` length trims (Michael's decisions of 8:30 AM and his answers after them): group 2 PASS in round 3;
- - the hold rule judging only the reads that exist, the shadow watch every 15 s, slot counts recorded (decisions 2 to 4 o
- - Michael's items 1 to 4 after the 12:30 review (the `alpaca_stall` row, pause windows ending 30 s before the pause, the
- Trading is unchanged (the list time, the trend list, the open-position cap and the list check stay off; the shadow watch
- The entry below (2026-12-14, 1:44 AM) is superseded by the one above; it moves to the next archive at the session restar
- **Update, 2026-12-14 (Monday, 1:44 AM CT; first given as 1:50 AM, a guess): v69 (`59eb403`) live with the shadow watch o
- - decision 1, the wording items (words and messages only): PASS in both groups in round 2 and round 3 (of 3);
- - decision 2, two test-only pins: PASS in group 1 in rounds 1, 2 and 3;
- - decision 3, `SHADOW_WATCH = "on"`: reviewed with decision 2; a whole simulated day trades identically with it on and o
- The shadow watch's paper test starts Monday 2026-12-14. Pieces 3 to 5 stay off (`LIVE_LIST_TIME` "off"); switching them 
- The entry below (2026-12-14, 12:22 AM) is superseded by the one above; it moves to the next archive at the session resta
- **Update, 2026-12-14 (Monday, 12:22 AM CT): pieces 3, 4 and 5 passed and deployed switched off (v68, `a29a368`).** By Mi
- - piece 1, the shadow watch: deployed off since v67;
- - piece 3, the after-open list: PASS in both groups in round 8 (of 9);
- - piece 4, turns down: group 1 PASS stands; merge review PASS in round 6 (of 7);
- - piece 5, the pause lists (answers 4 and 5, plus decision 2: a mid-day deploy after an empty or failed pause list keeps
- All ship off (`LIVE_LIST_TIME` "off"). Known wording and test items to fix next (each fails closed) are in the C2 log un
- The entry below (2026-12-13, night) is superseded by the one above; it moves to the next archive at the session restart.
- **Update, 2026-12-13 (night, Sunday; 10:10 PM CT): piece 1 deployed off (v67); pieces 3 and 5 stopped at their last appr
- - piece 1, the shadow watch: accepted with the reviewers' tests, merged, deployed as v67, switched off;
- - piece 3, the after-open list: group 1 PASS; group 2 round 6 STOP AND FLAG on two wording findings (fail closed); unrev
- - piece 4, turns down: group 1 PASS; blocked behind piece 3;
- - piece 5, the pause lists (built to answers 4 and 5): group 1 PASS in round 3; group 2 round 3 STOP AND FLAG on one wor
- Every stop is for Michael's decision; the questions are in the handoff. Paper trading only; research input for a human d

## Blocks, byte for byte

<!-- block 1 start -->
**Resume note (2026-12-14, Monday, early morning; written 1:44 AM CT, between `date` readings of 1:42 and 1:44 AM; first given as 1:50 AM, a guess). Read "Handoff for the next session (written 1:43 AM CT Monday 2026-12-14, ...)" at the end of builds/build-c2-log.md first.** `main` is pushed. **Live: v69, `59eb403`** (v68 plus Michael's decisions 1 to 3 of 2026-12-14: the wording items, two test-only pins, and the shadow watch switched on, `SHADOW_WATCH = "on"`; everything else off: the start record shows `liveListTime: "off"`, `shadowWatch: "on"`, `maxOpenPositions: "off"`, so trading is unchanged); rollback `rollback-v68` (`a29a368`), then `rollback-v67`; `rollback-v69` marks `59eb403`. Each of the three items had three review rounds, all passed (v69 shipped after round 2; round 3 ran on the deployed commit). Monday's shadow watch paper test runs on its own (read only, run-log rows only). **Monday's three waits: SET at 7:27 AM CT** (see "Handoff update: Monday's three waits set (written 7:27 AM CT Monday 2026-12-14, ...)"): `mon-midday` (hard exit 1:32 PM CT), `mon-midday2` (2:32 PM CT), `mon-eod` (9:02 PM CT), each in the scratch `waits/` folder with a `.result` file as its record; a restart of the session ends them, and the next session then starts them again with the handoff's commands. v69 had no restart, stop or error through 7:27 AM (hourly Fly checks). Open for Michael: the reading of "at least 3 rounds", and the wording notes listed in the handoff. Free space 76 GB (7:27 AM). Paper trading only; research input for a human decision, never an instruction to act.

The resume note below (2026-12-14, 12:22 AM) is superseded by the one above; it moves to the next archive at the session restart.

**Resume note (2026-12-14, Monday, early morning; written 12:22 AM CT). Read "Handoff for the next session (written 12:22 AM CT Monday 2026-12-14, by `date` 12:21 AM)" at the end of builds/build-c2-log.md first.** `main` is pushed. **Live: v68, `a29a368`** (v67 plus pieces 3, 4 and 5, all switched off: `LIVE_LIST_TIME` "off"; the start record shows `liveListTime: "off"`, so trading is unchanged); rollback `rollback-v67` (`b31981f`), then `rollback-v66`; `rollback-v68` marks `a29a368`. Under Michael's decisions of 2026-12-13 (night): piece 3 PASS in both groups in round 8 (of 9); piece 4's group 1 pass stands, merge review PASS in round 6 (of 7); piece 5 PASS in both groups in round 5 (of 6), with decision 2's addition; no rule 4 case arose. Known wording and test items to fix next are listed in the C2 log (none built; each fails closed). **Monday 2026-12-14's three waits are not set** (their commands are in the handoff; start them before 10:25 AM CT). Monday's limits were "pending" at 12:17 AM (Michael's step). Test-only pins for two reviewer gaps are on branch `pins-2026-12-14` (unreviewed, not merged; see "After the handoff" in the C2 log). Position size stays 250 dollars. Free space 75 GB (12:27 AM). Paper trading only; research input for a human decision, never an instruction to act.

The resume note below (2026-12-13, night) is superseded by the one above; it moves to the next archive at the session restart.

**Resume note (2026-12-13, night, Sunday; written 10:10 PM CT, `date` 10:03 PM). Read "Handoff for the next session (written 10:10 PM CT Sunday 2026-12-13, by `date` 10:03 PM)" at the end of builds/build-c2-log.md first.** `main` is pushed. **Live: v67, `b31981f`** (v66 plus piece 1, the shadow watch, accepted by Michael's answer 1; deployed 8:23 PM CT, switched off: the start record shows `shadowWatch: "off"`, `maxOpenPositions: "off"`, `listCheck: "off"`, so trading is unchanged); rollback `rollback-v66` (`cbd5102`), then `rollback-v65`; `rollback-v67` marks `b31981f`. By Michael's answers of this evening: piece 3 stopped at its last approved round (group 2 round 6, STOP AND FLAG, two wording findings; unreviewed fixes on `piece3-r7-fixes-unreviewed-2026-12-13`); piece 4 (group 1 PASS) is blocked behind piece 3; piece 5 ran rounds 1 to 3: group 1 PASS, group 2 round 3 STOP AND FLAG on one wording finding (unreviewed fix on `piece5-r4-fix-unreviewed-2026-12-13`), and is blocked behind piece 3. **Waiting for Michael:** a round 7 for piece 3, a round 4 for piece 5, and the readings listed in the handoff. **Monday 2026-12-14's three waits are not set** (their commands are in the handoff). Position size stays 250 dollars. Free space 74 GB. Paper trading only; research input for a human decision, never an instruction to act.

<!-- block 1 end -->
<!-- block 2 start -->
**Resume note, 2026-12-14 (Monday, 4:09 PM CT, by `date` 4:07 PM): restart before tonight's builds.** Live: **v70** (`8ff28be`), rollback `rollback-v69` (`59eb403`). Read the C2 log's "Handoff for the restart (written 4:09 PM CT Monday 2026-12-14 ...)" first. Tonight, in Michael's order:
- (a) the tests-and-comments commit and its group 1 review (not started; round 0 of 3; no worker deploy);
- (b) documentation hygiene (ask Michael for its scope; the open question on dropping older copies from the live C2 log is in the handoff);
- (c) the records-only short-stall hook (group 2).

Tuesday 2026-12-15: Michael decides on the shadow list after the two mid-day pauses; the three wait commands are in the handoff, to start before 10:25 AM CT. Tuesday's limits await Michael's decision. Paper trading only; research input for a human decision, never an instruction to act.

**Update, 2026-12-14 (Monday, 3:12 PM CT, by `date` 3:11 PM): v70 (`8ff28be`) live, deployed at 3:10 PM CT after the daily summary and Tuesday's evening record.** Three pieces of Monday, each reviewed:
- the `status` length trims (Michael's decisions of 8:30 AM and his answers after them): group 2 PASS in round 3;
- the hold rule judging only the reads that exist, the shadow watch every 15 s, slot counts recorded (decisions 2 to 4 of 11:18 AM): group 1 PASS in round 2, group 2 PASS in round 3;
- Michael's items 1 to 4 after the 12:30 review (the `alpaca_stall` row, pause windows ending 30 s before the pause, the list step every 15 s, waits after a failed read 15 s then 30 s, the pause skip wording, the held tests): group 1 PASS in round 1; group 2 STOP AND FLAG in round 3 on the stall row's timing words, then PASS in the extra round 4 Michael approved.

Trading is unchanged (the list time, the trend list, the open-position cap and the list check stay off; the shadow watch is on, read only). Next: the end-of-day review of Monday (running); then the tests-and-comments commit Michael approved (his answer 4 of 2026-12-14: the four timing-guard tests, N-B, N-C, O3 and the comment wordings, group 1, no worker deploy), with round 4's wording notes; later, the records-only hook for stalls the client's retries ride through (his "words now, hook later"). Rollback: `rollback-v69`. See the C2 log, from "Release 8ff28be deployed". Paper trading only; research input for a human decision, never an instruction to act.

The entry below (2026-12-14, 1:44 AM) is superseded by the one above; it moves to the next archive at the session restart.

**Update, 2026-12-14 (Monday, 1:44 AM CT; first given as 1:50 AM, a guess): v69 (`59eb403`) live with the shadow watch on, everything else off.** By Michael's decisions of 2026-12-14 (about 12:30 AM CT):
- decision 1, the wording items (words and messages only): PASS in both groups in round 2 and round 3 (of 3);
- decision 2, two test-only pins: PASS in group 1 in rounds 1, 2 and 3;
- decision 3, `SHADOW_WATCH = "on"`: reviewed with decision 2; a whole simulated day trades identically with it on and off, and matches v68.

The shadow watch's paper test starts Monday 2026-12-14. Pieces 3 to 5 stay off (`LIVE_LIST_TIME` "off"); switching them on is Michael's call. Paper trading only; research input for a human decision, never an instruction to act.

The entry below (2026-12-14, 12:22 AM) is superseded by the one above; it moves to the next archive at the session restart.

**Update, 2026-12-14 (Monday, 12:22 AM CT): pieces 3, 4 and 5 passed and deployed switched off (v68, `a29a368`).** By Michael's decisions of 2026-12-13 (night):
- piece 1, the shadow watch: deployed off since v67;
- piece 3, the after-open list: PASS in both groups in round 8 (of 9);
- piece 4, turns down: group 1 PASS stands; merge review PASS in round 6 (of 7);
- piece 5, the pause lists (answers 4 and 5, plus decision 2: a mid-day deploy after an empty or failed pause list keeps the pause on): PASS in both groups in round 5 (of 6).

All ship off (`LIVE_LIST_TIME` "off"). Known wording and test items to fix next (each fails closed) are in the C2 log under "Piece 5 group 2 round 5 (of 6): PASS". Switching any piece on is Michael's call. Paper trading only; research input for a human decision, never an instruction to act.

The entry below (2026-12-13, night) is superseded by the one above; it moves to the next archive at the session restart.

**Update, 2026-12-13 (night, Sunday; 10:10 PM CT): piece 1 deployed off (v67); pieces 3 and 5 stopped at their last approved rounds.** By Michael's answers to the five decisions (2026-12-13, evening):
- piece 1, the shadow watch: accepted with the reviewers' tests, merged, deployed as v67, switched off;
- piece 3, the after-open list: group 1 PASS; group 2 round 6 STOP AND FLAG on two wording findings (fail closed); unreviewed fixes ready;
- piece 4, turns down: group 1 PASS; blocked behind piece 3;
- piece 5, the pause lists (built to answers 4 and 5): group 1 PASS in round 3; group 2 round 3 STOP AND FLAG on one wording finding (fails closed); unreviewed fix ready; blocked behind piece 3.

Every stop is for Michael's decision; the questions are in the handoff. Paper trading only; research input for a human decision, never an instruction to act.

<!-- block 2 end -->
