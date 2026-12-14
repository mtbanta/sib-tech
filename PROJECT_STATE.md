# Project State

This file is the running status of sib-tech. Read it at the start of every session.

**HOW TO READ THIS FILE.** It accretes. An entry is true as of its own date and may be superseded further down without either entry saying so. Use it for history and reasoning. **Measure the present value rather than quoting a number from here.** Cite it by its text and heading, never by line number.


**Resume note (2026-12-14, Monday, early morning; written 1:44 AM CT, between `date` readings of 1:42 and 1:44 AM; first given as 1:50 AM, a guess). Read "Handoff for the next session (written 1:43 AM CT Monday 2026-12-14, ...)" at the end of builds/build-c2-log.md first.** `main` is pushed. **Live: v69, `59eb403`** (v68 plus Michael's decisions 1 to 3 of 2026-12-14: the wording items, two test-only pins, and the shadow watch switched on, `SHADOW_WATCH = "on"`; everything else off: the start record shows `liveListTime: "off"`, `shadowWatch: "on"`, `maxOpenPositions: "off"`, so trading is unchanged); rollback `rollback-v68` (`a29a368`), then `rollback-v67`; `rollback-v69` marks `59eb403`. Each of the three items had three review rounds, all passed (v69 shipped after round 2; round 3 ran on the deployed commit). Monday's shadow watch paper test runs on its own (read only, run-log rows only). **Monday's three waits: SET at 7:27 AM CT** (see "Handoff update: Monday's three waits set (written 7:27 AM CT Monday 2026-12-14, ...)"): `mon-midday` (hard exit 1:32 PM CT), `mon-midday2` (2:32 PM CT), `mon-eod` (9:02 PM CT), each in the scratch `waits/` folder with a `.result` file as its record; a restart of the session ends them, and the next session then starts them again with the handoff's commands. v69 had no restart, stop or error through 7:27 AM (hourly Fly checks). Open for Michael: the reading of "at least 3 rounds", and the wording notes listed in the handoff. Free space 76 GB (7:27 AM). Paper trading only; research input for a human decision, never an instruction to act.

The resume note below (2026-12-14, 12:22 AM) is superseded by the one above; it moves to the next archive at the session restart.

**Resume note (2026-12-14, Monday, early morning; written 12:22 AM CT). Read "Handoff for the next session (written 12:22 AM CT Monday 2026-12-14, by `date` 12:21 AM)" at the end of builds/build-c2-log.md first.** `main` is pushed. **Live: v68, `a29a368`** (v67 plus pieces 3, 4 and 5, all switched off: `LIVE_LIST_TIME` "off"; the start record shows `liveListTime: "off"`, so trading is unchanged); rollback `rollback-v67` (`b31981f`), then `rollback-v66`; `rollback-v68` marks `a29a368`. Under Michael's decisions of 2026-12-13 (night): piece 3 PASS in both groups in round 8 (of 9); piece 4's group 1 pass stands, merge review PASS in round 6 (of 7); piece 5 PASS in both groups in round 5 (of 6), with decision 2's addition; no rule 4 case arose. Known wording and test items to fix next are listed in the C2 log (none built; each fails closed). **Monday 2026-12-14's three waits are not set** (their commands are in the handoff; start them before 10:25 AM CT). Monday's limits were "pending" at 12:17 AM (Michael's step). Test-only pins for two reviewer gaps are on branch `pins-2026-12-14` (unreviewed, not merged; see "After the handoff" in the C2 log). Position size stays 250 dollars. Free space 75 GB (12:27 AM). Paper trading only; research input for a human decision, never an instruction to act.

The resume note below (2026-12-13, night) is superseded by the one above; it moves to the next archive at the session restart.

**Resume note (2026-12-13, night, Sunday; written 10:10 PM CT, `date` 10:03 PM). Read "Handoff for the next session (written 10:10 PM CT Sunday 2026-12-13, by `date` 10:03 PM)" at the end of builds/build-c2-log.md first.** `main` is pushed. **Live: v67, `b31981f`** (v66 plus piece 1, the shadow watch, accepted by Michael's answer 1; deployed 8:23 PM CT, switched off: the start record shows `shadowWatch: "off"`, `maxOpenPositions: "off"`, `listCheck: "off"`, so trading is unchanged); rollback `rollback-v66` (`cbd5102`), then `rollback-v65`; `rollback-v67` marks `b31981f`. By Michael's answers of this evening: piece 3 stopped at its last approved round (group 2 round 6, STOP AND FLAG, two wording findings; unreviewed fixes on `piece3-r7-fixes-unreviewed-2026-12-13`); piece 4 (group 1 PASS) is blocked behind piece 3; piece 5 ran rounds 1 to 3: group 1 PASS, group 2 round 3 STOP AND FLAG on one wording finding (unreviewed fix on `piece5-r4-fix-unreviewed-2026-12-13`), and is blocked behind piece 3. **Waiting for Michael:** a round 7 for piece 3, a round 4 for piece 5, and the readings listed in the handoff. **Monday 2026-12-14's three waits are not set** (their commands are in the handoff). Position size stays 250 dollars. Free space 74 GB. Paper trading only; research input for a human decision, never an instruction to act.

The earlier resume note of 2026-12-13 (evening, Sunday, 5:05 PM CT) and the line that introduced it are in `PROJECT_STATE-archive-15.md`, word for word (split 15, 2026-12-13, about 11:20 PM CT, at the session restart). No item in them is still open that the entries above and the C2 log do not carry.

The earlier resume note of 2026-12-13 (morning, Sunday, 9:59 AM CT) is in `PROJECT_STATE-archive-14.md`, word for word (split 14, 2026-12-13, about 7:05 PM CT, at the session restart). No item in it is still open that the entries above and the C2 log do not carry.

The earlier resume note of 2026-12-12 (evening, Saturday, 6:57 PM CT) is in `PROJECT_STATE-archive-13.md`, word for word (split 13, 2026-12-13, about 11:20 AM CT, at the session restart). No item in it is still open that the entries above and the C2 log do not carry.

The earlier resume note of 2026-12-11 (night, Friday, 7:16 PM CT) is in `PROJECT_STATE-archive-12.md`, word for word (split 12, 2026-12-13, morning, at the session restart). No item in it is still open that the entries below and the C2 log do not carry.

The earlier resume note of 2026-12-11 (evening, Friday, 5:24 PM CT) is in `PROJECT_STATE-archive-11.md`, word for word (split 11, 2026-12-12, evening, at the session restart). No item in it is still open that the entries below and the C2 log do not carry.

The earlier resume notes of 2026-12-11 (Friday, 11:31 AM CT) and 2026-12-10 (night, 9:08 PM CT) are in `PROJECT_STATE-archive-10.md`, word for word (split 10, 2026-12-11, evening, at the session restart). No item in them is still open that the entries below and the C2 log do not carry.

The earlier resume notes of 2026-12-10 (evening, 8:01 PM CT) and 2026-12-10 (evening, about 7:20 PM CT) are in `PROJECT_STATE-archive-9.md`, word for word (split 9, 2026-12-11, at the session restart). No item in them is still open that the entries below and the C2 log do not carry.

The earlier resume notes of 2026-12-09 (night, about 9:20 PM CT), 2026-12-09 (evening, 6:38 PM CT) and 2026-12-08 (night, after 8:28 PM CT) are in `PROJECT_STATE-archive-8.md`, word for word (split 8, 2026-12-10, evening, at the session restart). No item in them is still open that the entries below and the C2 log do not carry.

The earlier resume notes of 2026-12-08 (evening, from 5:46 PM CT) and of 2026-12-08 (about 3:30 PM CT) are in `PROJECT_STATE-archive-7.md`, word for word (split 7, 2026-12-09, at the session restart). No item in them is still open that the entries below and the C2 log do not carry.

The earlier resume note of 2026-12-08 (3:00 AM CT) and the build-night paragraph of 2026-12-08 (about 1:25 AM CT) are in `PROJECT_STATE-archive-6.md`, word for word (split 6, 2026-12-08, evening, at the session restart). No item in them is still open that the entries below and the C2 log do not carry.

## Current Stage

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

The Current Stage entry of 2026-12-13 (evening, Sunday, 5:05 PM CT) is in `PROJECT_STATE-archive-15.md`, word for word (split 15, 2026-12-13, about 11:20 PM CT, at the session restart). No item in it is still open that the entries above and the C2 log do not carry.

The Current Stage entry of 2026-12-13 (morning, Sunday, 9:59 AM CT) is in `PROJECT_STATE-archive-14.md`, word for word (split 14, 2026-12-13, about 7:05 PM CT, at the session restart). No item in it is still open that the entries above and the C2 log do not carry.

The Current Stage entries of 2026-12-12 (evening, Saturday, 6:57 PM CT and 6:03 PM CT) are in `PROJECT_STATE-archive-13.md`, word for word (split 13, 2026-12-13, about 11:20 AM CT, at the session restart). No item in them is still open that the entries above and the C2 log do not carry.

The Current Stage entry of 2026-12-11 (night, Friday, 7:16 PM CT) is in `PROJECT_STATE-archive-12.md`, word for word (split 12, 2026-12-13, morning, at the session restart). No item in it is still open that the entries above and the C2 log do not carry.

The Current Stage entry of 2026-12-11 (evening, Friday, 5:24 PM CT) is in `PROJECT_STATE-archive-11.md`, word for word (split 11, 2026-12-12, evening, at the session restart). No item in it is still open that the entry above and the C2 log do not carry.

The Current Stage entries of 2026-12-11 (Friday, 11:31 AM CT) and 2026-12-10 (night, 9:08 PM CT) are in `PROJECT_STATE-archive-10.md`, word for word (split 10, 2026-12-11, evening, at the session restart). No item in them is still open that the entry above and the C2 log do not carry.

The Current Stage entries of 2026-12-10 (evening, 8:01 PM CT) and 2026-12-10 (evening, about 7:20 PM CT) are in `PROJECT_STATE-archive-9.md`, word for word (split 9, 2026-12-11, at the session restart). No item in them is still open that the entry above and the C2 log do not carry.

The Current Stage entries of 2026-12-09 (night, about 9:20 PM CT), 2026-12-09 (evening, 6:38 PM CT) and 2026-12-08 (night, after 8:28 PM CT) are in `PROJECT_STATE-archive-8.md`, word for word (split 8, 2026-12-10, evening, at the session restart). No item in them is still open that the entry above and the C2 log do not carry.

The Current Stage entries of 2026-12-08 (evening, from 5:46 PM CT) and of 2026-12-08 (about 3:30 PM CT) are in `PROJECT_STATE-archive-7.md`, word for word (split 7, 2026-12-09, at the session restart). No item in them is still open that the entries above and the C2 log do not carry.

The Current Stage entry of 2026-12-08 (7:31 AM CT) is in `PROJECT_STATE-archive-6.md`, word for word (split 6, 2026-12-08, evening, at the session restart). No item in it is still open that the entry above and the C2 log do not carry.

Current Stage entries from 2026-12-07 (8:05 PM CT) back to 2026-12-07 (evening) are in `PROJECT_STATE-archive-5.md`, word for word (split 5, 2026-12-08, morning, at the session restart). No item in them is still open that the entries above and the C2 log's handoff for this session do not carry.

Current Stage entries from 2026-12-06 (about 3:15 PM CT) back to 2026-12-04 (3:55 PM CT) are in `PROJECT_STATE-archive-4.md`, word for word (split 4, 2026-12-07, night, at the session restart). No item in them is still open that the entries above do not carry.

Current Stage entries from 2026-12-04 (11:05 AM CT) back to 2026-12-03 (3:20 PM CT) are in `PROJECT_STATE-archive-3.md`, word for word (split 3, 2026-12-06, at the session restart). Two open items found in them are carried word for word into "Open Issues".

Current Stage entries from 2026-12-03 (7:46 AM CT) back to 2026-12-02 (9:30 PM CT) are in `PROJECT_STATE-archive-2.md`, word for word (split 2, 2026-12-03, night). One open item found in them is carried word for word into "Open Issues".

Older "Current Stage" entries (2026-12-02, 6:25 PM, back to the start, 2026-10-07) are in `PROJECT_STATE-archive-1.md`, word for word. Open items found in them are carried word for word into "Open Issues".


## Completed

- **2026-11-21. Strategy run 3, bull market winners revised with 1 minute detail and time of day (research, separate from the stacks).** Read `strategy/runs/strategy-run-3-deliverable.md` (source of record), its page `strategy/runs/strategy-run-3-deliverable.html` and `strategy/runs/strategy-run-3-trajectory.md`. Research input, not financial advice.
- **2026-11-20. Strategy run 2, trading costs and a cost calculator (research, separate from the stacks).** Read `strategy/runs/strategy-run-2-deliverable.md` (source of record), its page `strategy/runs/strategy-run-2-calculator.html` and `strategy/runs/strategy-run-2-trajectory.md`. Research input, not financial or tax advice.
- **2026-11-06. The early wake-up fix reviewed (group 1 round 3 PASS) and deployed as Fly release v12.** Record: `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, "The early wake-up fix" and "Deploy (2026-11-06, 11:57 PM Central".
- **2026-11-06. Release 11 built, reviewed (group 2 PASS; group 1 stopped on item 7 in round 2) and deployed as Fly release v11 with the reserve held at 80, per Michael.** Record: `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, "Michael's decisions after the Friday review" to "Deploy (2026-11-06, 11:41 PM Central".
- **2026-11-06. Friday's session (third load day, v10) reviewed, read only.** Load test holds at 100 orders a minute; six window shares lost their exits to a cancel meeting a fill (caught); the summary missed orders. Record: `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, "Friday 2026-11-06 session review".
- **2026-11-05. Strategy run 1, how past bull market winners behaved, day by day (descriptive research, separate from the stacks).** Read `strategy/runs/strategy-run-1-deliverable.md` (source of record), its page `strategy/runs/strategy-run-1-deliverable.html` and `strategy/runs/strategy-run-1-trajectory.md`. Research input, not financial advice.
- **2026-11-05. The speed release built, reviewed (group 1 PASS in round 3, group 2 PASS) and deployed as Fly release v10.** Record: `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, "Michael's decisions for the speed release" to "Deploy (2026-11-05, 6:11 PM Central".
- **2026-11-05. Thursday's session (second load day, v9) reviewed, read only, from a scheduled run.** Load test inconclusive (peak 86 accepted entries a minute); speed release proposed. Record: `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, "Thursday 2026-11-05 session review".
- **2026-11-04. Release B built, reviewed PASS, deployed as Fly release v9.** Record: `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, "Release B" and "Release B review".
- **2026-11-04. Release A built, reviewed PASS, deployed as Fly release v8.** Record: `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, "Release A" and "Release A review".
- **2026-11-04. Wednesday's session (first load day) reviewed, read only.** Load test inconclusive; close-out false alarm explained; fixes proposed. Record: `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, "Wednesday 2026-11-04 session review".
- **2026-11-03. Build C2 rounds 7 to 9 and load mode.** Tuesday's session reviewed (loss stop at 8:53 AM, flat). Round 9 code deployed as Fly release v6 and load mode as v7, both reviewed PASS. Record: `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, from "Tuesday 2026-11-03 session review" to "Deploys and close-out".
- **2026-11-02. Build C2 release v5 deployed** (the round 5 code, `ac4a576`), after review round 6 of the round 6 fixes (`b764741`) returned CHANGES REQUIRED. Record: `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, "Round 6 fixes" and "Review round 6".
- **2026-11-02. Build C closed.** First paper session run and reviewed from the database, Fly logs and Discord; heartbeat stop and recovery test passed again. Faults and fixes: `builds/build-c-log.md` (closing section) and `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md` (Job 1).
- **2026-10-08. Run 1, scope the stack.** Research and recommendation only. Read `runs/run-1-deliverable.md` (the source of record), `runs/run-1-deliverable.html` (an interactive view of the same content) and `runs/run-1-trajectory.md` (how it was reached, with a self-assessment). Five architectures were compared against seven weighted criteria, from 204 live sources accessed that day. The run's strongest pick is option D, a hybrid: a small always-on program for live prices, the settled cash ledger and orders, with Claude on top as the research layer. The lead is thin and conditional, and the deliverable's section 6 says what would overturn it. This is research input for a human decision, never an instruction to act.
- **2026-10-09. Run 2, scope the stack again with changed context.** Research and recommendation only. Read `runs/run-2-deliverable.md` (the source of record), `runs/run-2-deliverable.html` (an interactive view of the same content) and `runs/run-2-trajectory.md` (how it was reached, with a self-assessment). Five architectures were compared against eight re-derived criteria, from 281 dated sources (170 opened that day, 111 reused from run 1 with their original date). The run's strongest pick is option F: a scheduled core on the Relii stack (Supabase timer and functions, Vercel screen) that fetches prices, applies fixed rules and limits and sends orders, with Claude on top as the research layer. It ties with run 1's pick, option D, at 3.80 of 5, and is chosen on a stated tie-break. The deliverable's section 6 says what would overturn it. This is research input for a human decision, never an instruction to act.
- **2026-10-13. Run 3, describe the strongest stacks.** Research and recommendation only. Read `runs/run-3-deliverable.md` (the source of record), `runs/run-3-deliverable.html` (an interactive view of the same content) and `runs/run-3-trajectory.md` (how it was reached, with a self-assessment). Four architectures were scored under both drivers (Claude, or software Claude Code writes) against seven criteria, from 130 dated sources (96 opened that day, 34 reused). The strongest pick is option B, the scheduled web app on the Relii stack. It is tied on the arithmetic with option D (always-on worker plus Claude): each is first or within 0.10 of first in 10 of 16 rankings across weightings. B is chosen on a stated judgment (cheaper to be wrong about before a strategy exists), and section 12 says what evidence would make D or C the pick. Two brokers pass every requirement: Tradier and Alpaca. This is research input for a human decision, never an instruction to act.
- **2026-10-28. Run 3 correction.** Read the correction block at the top of `runs/run-3-deliverable.md` and `runs/run-3-correction-trajectory.md`. Option C's on-demand and flexibility scores rose from 3 to 5 under both drivers, and C's and D's Claude-driver target from 4 to 5. The pick changed from B (tied with D) to C, the always-on worker: software C 4.25, D 4.10, B 4.00; Claude C 3.60, D 3.45, B 3.35. C is first or within 0.10 of first in all 16 rankings. The deliverable and its page were corrected in place and browser-tested. `CLAUDE.md`'s Supabase line now says Micro compute in `us-west-2`. A second commit the same day applied the owner's ruling on section 12, item 6: "hosted code proves hard to manage" lowers ease of running for B, C, D and F, giving software C 4.10, D 3.95, B 3.85, F 3.70 and Claude C 3.45, D 3.45, B 3.20, F 3.05. The base pick is unchanged. This is research input for a human decision, never an instruction to act.
- **2026-10-28. Run 4, choose the messaging app.** Research and recommendation only. Read `runs/run-4-deliverable.md` (the source of record), the Messaging tab of `runs/run-3-deliverable.html`, and `runs/run-4-trajectory.md` (how it was reached, with a self-assessment). Four apps scored against eight criteria, free tier limits weighted highest (30 of 100), from 77 sources dated that day (73 opened, 4 seen only as search summaries and marked). Strongest pick: Discord on its free plan (4.53), then Telegram (4.28), Matrix (3.63), Slack (2.96); Discord first in 8 of 8 weightings. Run 3's markdown and page updated in place, with a dated "Update, run 4" block under the title. Nothing was created at any vendor. This is research input for a human decision, never an instruction to act.
- **2026-10-28. Run 5, choose the messaging app with every source read first hand.** Research and recommendation only. Read `runs/run-5-deliverable.md` (the source of record), the Messaging tab of `runs/run-3-deliverable.html`, and `runs/run-5-trajectory.md`. Six apps scored by script against nine criteria (free tier limits 28 of 100, encryption 5) from 89 sources, all opened on 2026-10-28. Strongest pick: Discord on its free plan (4.50), then Telegram (4.18). Run 3's markdown gained one line pointing to run 5; its page was rebuilt and browser-tested. Nothing was created at any vendor. This is research input for a human decision, never an instruction to act.
- **2026-10-30. Build C, piece 1: foundations.** `CLAUDE.md` override and Tech stack section, `.claude/agents/build-reviewer.md` (byte-exact from the brief), `.gitignore` re-including `.claude/agents/`, `scripts/secret-scan.mjs` with a pre-commit hook, folder layout under `stacks/cyrus/`, stack C's Healthchecks check, read-only smoke checks of Alpaca paper and Discord. Record: `builds/build-c-log.md`, section "Piece 1: foundations". Paper only.
- **2026-10-30. Build C, piece 2: worker skeleton.** Settings with a paper-only guard (the trading host is a constant, live-shaped keys refused), secret-hiding logger, Discord webhook poster, Healthchecks pinger, test setup, 16 passing tests. Record: `builds/build-c-log.md`, section "Piece 2".
- **2026-10-30. Build C, piece 4: Alpaca paper connection.** Paper-only trading client, entries always carry a protective stop at Alpaca and are safe to retry, data client with the feed as a setting, 29 passing tests. Paper check: the paper server honours borrowing cap 1 and long only (account left at cap 1, long only); one 1-share SPY round trip proved entry, held stop, duplicate-id safety and close-out. Review status: see the log, section "Piece 4". Record: `builds/build-c-log.md`.
- **2026-10-30. Build C, piece 4 review and piece 5.** Piece 4 passed review in round 2 (round 1 found that the client could re-allow shorting; fixed). Piece 5: universe from Nasdaq Trader files, placeholder daily screen on consolidated history, live trade stream with the feed as a setting. Record: `builds/build-c-log.md`, sections "Piece 4 review" and "Piece 5".
- **2026-10-30. Build C, secret scan rework.** Root cause of the piece 2 push refusal: a per-line exemption marker. Removed; rules broader than the known vendor formats (GitHub publishes no regular expressions and lists nothing for Alpaca or Healthchecks); a test runs the real hook against 15 realistic tokens. Record: `builds/build-c-log.md`, "Follow-up on the piece 2 push refusal".
- **2026-10-30. Build C, pieces 3, 6, 7, 8, 9 (prepared).** Database code and schema file, Discord bot and commands with the morning limits flow, strategy, order gate, close-out, summary, scheduler, entry point, Docker and Fly files. Record: `builds/build-c-log.md`, sections "Piece 3" to "Piece 9".
- **2026-10-09. `.gitignore` extended.** It now holds `.DS_Store`, `.claude/` and `.playwright-mcp/`.
- **2026-10-08. Git wired.** Local folder tracks `origin/main` on the private GitHub repo. `.gitignore` holds `.DS_Store`.

## Open Issues

**Known limit, accepted (Michael, 2026-12-08, about 7:28 AM CT; no fix):** piece c (the quick sale re-checks the held count, live since `b780bf7`): a stuck retry's full path or a timed-out stop's try may overdraw its reserved share of the request budget by one request (counted as `budget_overdraft`). His words: "Piece c: one request over the reserved share is accepted. Record it as a known limit; no fix."

**Known limit, accepted (Michael, 2026-12-08, about 9:45 AM CT):** R1 fix 1 (in `078b1d7`): its one re-cancel request can push a close-out retry's reservation one over its size. His words: "Yes: my piece c acceptance also covers R1's one extra cancel request. Record it as a known limit."

**Carried from the archived "Current Stage" entries (2026-12-03 documents job; each copied word for word, with the builder's note on what has been done since):**

- From "Update, 2026-12-01 (11:20 AM CT, Tuesday), HANDOFF for the new session": "6. Standing backlog, not started: `bracket default`; a reply when `stop` has extra words ("Did you mean bracket stop ...?"); the v44 review notes; the limits post naming holidays and early closes; the `pair on` after-close reply gap; merging the trial tool to `main` (it passed; `trail-trials-2026-11-30`); section 12 of Monday's end-of-day review; one test before the tool changes again (`k1Why`, "a raise did not take effect")." Builder's note (2026-12-03): done since, in v49: `bracket default`, the reply to `stop` with extra words, the limits post naming holidays and early closes (piece a), the trial tool merged; the `pair on` after-close gap is piece b (shipped in v50 at 7:02 AM CT on 2026-12-03). Still open: the v44 review notes; section 12 of Monday's end-of-day review; and the `k1Why` test, owed before the next change to the trial tool (group 1's round 7 mutation in `k1Why` and the fallback "a raise did not take effect" in `tools/trail-trials-judge.mjs` are covered by no test; the tool is not changing for now, by Michael's decisions on the trial rerun of 2026-12-02).
- From "Update, 2026-11-24 (3:10 PM CT, Tuesday)": "Open question for Michael (from group 1, older than this build): once a newer entry opens on a symbol, an older remainder's unprotected shares stop being watched." Builder's note (2026-12-03): the builder found no later ruling on it; kept open for Michael.
- From "Update, 2026-12-03 (1:05 AM CT, Thursday, night session)": "Parked for Michael (safer option kept): `pair` refusing a message written before the close; status showing an evening `pair on`; `bracket default` refused while trailing is on, and on load days; the hint after STOP DID NOT COMPLETE; the help trim; the 10-minute push-scan limit; the folder-safety proposal `builds/c2-proposal-2026-12-02-folder-safety.md`." Builder's note (2026-12-03, night): folder safety stage 1 was applied on 2026-12-03 (3:52 PM CT); Michael deferred the permission and guard proposals to next week (his item 5 of 2026-12-03, night). The rest are still parked.

**Carried from the archived "Current Stage" entries (split 3, 2026-12-06; each copied word for word, with the builder's note):**

- From "Update, 2026-12-03 (11:30 PM CT, Thursday): the close-out fix is live", under "Open for Michael": "confirm the builder's reading of his clause 2 (no separate rule);" Builder's note (2026-12-06): no later ruling found; kept open.
- From the same entry: "two existing behaviours from group 1's round 1 note 4." Builder's note (2026-12-06): no later ruling found; kept open. (The entry's other two items were built on 2026-12-04: Friday's item 2, the reported order stops counting once its position is gone, and item 3, the not-finite free count.)

Raised by build C on 2026-10-30 (owner's design point, to revisit before any real money): when a carried position is found, the stack sells everything, including today's own positions, and cancels their stops; the owner may want only the unexpected position sold. See `builds/build-c-log.md`, "Michael's decisions after review round 3".

Raised by run 1 on 2026-10-08. Each is quoted and sourced in the run 1 deliverable. None is resolved.

- **Anthropic's terms and a securities agent.** The Consumer Terms that govern a Max plan list relying on the service "to buy or sell securities" or to "receive advice about securities" among prohibited uses. Whether a personal research or trading agent is permitted on a Max plan, and whether the answer differs on the pay-as-you-go API, needs an answer from Anthropic in writing. See the deliverable, section 4.0.1 and section 7.
- **Market data licensing for a program.** Whether a personal program reading prices counts as "non-display use", and what that costs, is unsettled. See section 4.0.1.
- **Schwab's interface.** How long its sign-in lasts and whether it reports settled cash rest on community sources only. See section 4.0.2, category 8.
- **Two items left out of the run 1 commit on purpose.** `.claude/settings.local.json` (a per-machine settings file) and `.playwright-mcp/` (scratch snapshots written by the browser tool). The owner may want both added to `.gitignore`. See the trajectory, decisions D1 and D6.
- **The HTML was filled in partly by script.** Footnote numbers and source records were inserted mechanically. See the trajectory, decision D21, for the owner to rule on.

Raised by run 2 on 2026-10-09. Each is quoted and sourced in the run 2 deliverable. None is resolved.

- **Perpetual contracts for a U.S. resident.** Every onchain venue read (Hyperliquid, trade.xyz, Lighter, Ostium) bars U.S. residents in its own terms, and Liquid defers to them. The one lawful live route found is an index contract at Kalshi, a U.S. regulated exchange, with the money held at a futures broker, not in a wallet. Single stock contracts are filed and pending, the earliest dated November 2, 2026. Whether software can trade there for a retail customer is not verified. See the run 2 deliverable, sections 1.2 and 4.0.1 D.
- **Three readings of the brief that are the run's, not the owner's.** That an index contract counts as "tracking U.S. equities", that a look-alike index is acceptable, and that "futures are out" means dated futures. See section 4.0.1 D and section 7.
- **Which day trading rule a broker applies.** The rule that replaced the pattern day trader rule lets brokers keep the old one until October 20, 2027. Interactive Brokers is mixed and Tradier is unconfirmed. See section 4.0.1 B.
- **Anthropic's terms and an agent that acts alone.** Still open from run 1, now sharper: the Usage Policy effective November 12, 2026 requires review by a qualified person "before it is used to implement a decision" and excludes "applying a fixed rule". Whether a setting Claude writes is a fixed rule is not answered by the text. See section 4.0.1 F and section 7.
- **A helper sent the owner's email address to sec.gov.** Two requests by a research helper in run 2 carried it in a request header. Not asked for, not approved, cannot be undone, not repeated, and in no file. See the run 2 trajectory, section 2 step 16 and section 6.
- **Resolved from run 1:** the two items left out of the run 1 commit are now in `.gitignore`, and the owner approved filling the HTML's footnote numbers and source records by script.

Raised by run 3 on 2026-10-13. Each is quoted and sourced in the run 3 deliverable. None is resolved.

- **Anthropic's "qualified person".** The Usage Policy effective November 12, 2026 requires review by "A qualified person" before a personalized buy or sell recommendation "is used to implement a decision". No Anthropic text says whether the account owner can be that person. Twelve yes or no questions for Anthropic are listed in the deliverable, section 11.3.
- **Which terms govern the Max plan's 100 dollar monthly API credit** is not stated. It decides whether a Claude driver or research layer can run inside the credit.
- **Program use of market data.** Whether Tradier's and Alpaca's terms, and the exchanges', let the owner's own program use real-time data with no person watching is not found either way.
- **Supabase "nano".** Resolved 2026-10-28: the owner ruled in the correction brief, and `CLAUDE.md` now says Micro compute in `us-west-2` (Oregon).
- **Playwright did not connect** during run 3. Resolved 2026-10-28: it connected for the run 3 correction.
- **Helpers sent a generic browser identification string** in some requests (no personal information in it). Recorded in the run 3 trajectory, section 2, steps 14 and 16, for the owner to rule on.
- **Resolved from run 2:** which day trading rule Tradier applies (new, for all accounts, from June 4, 2026), and tastytrade (new, confirmed). Interactive Brokers is still not settled. Perpetual contracts are out of scope by the owner's ruling.

Raised by run 4 on 2026-10-28. Each is sourced in the run 4 deliverable. None is resolved.

- **Does Discord hold phone alerts while its desktop app is open?** Only community posts say so. A confirmed holdback makes Discord and Telegram a tie. A five-minute test settles it once a Discord account exists (run 4 deliverable, section 6, item 1).
- **Does Discord keep free server history forever?** No vendor page limits it, and none promises it. A cap would make Telegram the pick (item 5).
- **How many bot applications one Discord account may own** is not published. Two stacks need two.
- **Run 3's Sources tab scrolls sideways on a phone** (long web addresses). It predates run 4 and was left unchanged; a one-line style fix is available if the owner wants it.

Raised by run 5 on 2026-10-28. Each is sourced in the run 5 deliverable. None is resolved.

- **Discord desktop holdback** is still untested (no source was read for it in run 5). The five-minute test in run 5, section 5, settles it once an account exists.
- **Bot applications per Discord account** are still not published. Two stacks need two.
- **Signal's "auto-messaging" clause** may or may not cover a personal alert bot; only Signal can say.
- **Resolved from run 4:** Discord free history (kept for the account's life, no message limit named; an account idle two years may be deleted) and whether a bot can read Michael's messages (yes, by a toggle under 10,000 users, with direct messages and mentions readable regardless). Run 3's Sources tab now wraps at phone width.

## Decisions


| Date       | Decision                                      | Why                                                            |
| ---------- | --------------------------------------------- | -------------------------------------------------------------- |
| 2026-10-07 | The agent is for the owner's own trading only | Owner's statement at project setup                             |
| 2026-10-07 | Stack deliberately left unscoped              | Connector-native and web-app approaches have not been compared |
| 2026-10-08 | Work proceeds as research runs, each with an auditable trajectory | The owner's iteration method: review the output and the trail, change one lever, compare the next run to the last |
| 2026-10-08 | Run 1 is stack scoping only, public-market research, no strategy | Keeps the first run falsifiable and the stack decision clean |
| 2026-10-08 | Private GitHub repo `mtbanta/sib-tech` created, wired during run 1 | Offsite trail and run-to-run diffs |
| 2026-10-08 | Cost is banded by research, not capped in advance | A ceiling given up front silently deletes options before they are researched |
| 2026-10-09 | Run 2 changes one lever, context: the owner's answers to run 1's open questions and several changed requirements | Run 1 had to hedge across every possibility because the answers were the owner's to give |
| 2026-10-09 | Run 1 sources may be reused with their original access dates, and the HTML's footnote numbers and source records may be filled in by script | Owner's ruling in the run 2 brief |

| 2026-10-13 | Run 3 changes two levers, context and instructions, as a stated exception | The owner's answers removed scope (perpetual contracts out), and the new instruction sections are visible on their own |
| 2026-10-13 | Perpetual contracts out entirely; one broker; consolidated real-time data required; a new margin account | Owner's answers in the run 3 brief |
| 2026-10-13 | Estimates (build hours, monthly cost) may be given before a stack is chosen | Owner reversed the earlier ruling in the run 3 brief |
| 2026-10-28 | If Supabase is used, it is Micro compute in `us-west-2` (Oregon), not "nano" | Supabase bills Nano at the Micro price on paid plans (run 3 deliverable, section 13, item 6). Owner's ruling in the correction brief |
| 2026-10-29 | Build two stacks, C (cyrus, always-on worker on Fly.io, Supabase, Alpaca paper, Discord, Healthchecks.io) then D (dexter), and compare them in paper trading. Paper money only | Michael's ruling in the build C brief (`builds/build-c-brief.md`) |
| 2026-10-29 | Piece 0 recommendation: one Alpaca login and one Discord account per stack, stack C's on cyrus@sib-tech.co; sharing an Alpaca login only if two live streams are allowed and Alpaca confirms in writing | `builds/build-c-log.md`, Q4. Michael's rulings allow sharing only to avoid a second paid plan |
| 2026-10-28 | Section 12, item 6 lowers ease of running for every option that runs hosted code (B, C, D and F), not only B | The same fact gets the same score in every option. Owner's ruling after the run 3 correction |
| 2026-10-30 | Paper test runs on Alpaca's free IEX feed; the feed is a setting (`ALPACA_DATA_FEED`) so `sip` is a later configuration change. No Algo Trader Plus, no live account | Alpaca support: a paper-only login gets IEX only, even with the plan. Owner's ruling. Relaxes the brief's consolidated data requirement |
| 2026-10-30 | One Discord account (cyrus@sib-tech.co) for both stacks, a separate private server and a separate bot application per stack; stack C accepts commands only from its own server, command channel and the owner's user id | Owner's ruling. Reverses piece 0's one-account-per-stack recommendation |
| 2026-10-30 | Stack C's Supabase project is created with the Supabase command line tool in the owner's existing organization, West US (Oregon), Micro compute | Owner's ruling (option 1 of piece 0) |
| 2026-10-30 | Stack D will use its own 20,000 dollar paper account under the same Alpaca login; nothing for D now | Alpaca confirmed one plan covers every paper account under one login. Owner's ruling |
| 2026-10-30 | Passwords are kept in Google Password Manager, not Apple Passwords | Owner's ruling; repo mentions updated, the verbatim brief left as saved |
| 2026-10-30 | Stack C is written in TypeScript on Node 24 with few dependencies | Builder's choice (owner is a non-coder): current runtime, runs TypeScript directly, built-in WebSocket and test runner. System Python 3.9 is past end of life |



## Runs

Research runs, oldest first. **Lever** is the one thing changed from the previous run: context, workspace, or instructions. Run 1 has no lever because there is no previous run.

| Run | Date | Lever changed | Outcome |
| :---- | :---- | :---- | :---- |
| 1 | 2026-10-08 | n/a, first run | Deliverable, trajectory and index written. Stack scoped, not decided. Five architectures compared from 204 dated sources. Strongest by the run's weights: option D, hybrid of an always-on worker plus Claude as the research layer, 3.85 of 5, a thin and conditional lead. Standard self-assessed as met with stated weaknesses (see the trajectory, section 6). |

| 2 | 2026-10-09 | context (Michael's answers and changed requirements) | Deliverable, trajectory and index written. Stack scoped, not decided. Five architectures compared from 281 dated sources (170 new, 111 reused). Strongest by the run's weights: option F, a scheduled core on the Relii stack plus Claude as the research layer, 3.80 of 5, tied with run 1's option D and chosen on a stated tie-break. The scheduled web app alone is 3.70. Perpetual contracts: onchain venues bar U.S. residents, one lawful index contract is live, single stocks are pending. Standard self-assessed as met with stated weaknesses (see the trajectory, section 6). |

| 3 | 2026-10-13 | context and instructions | Deliverable, trajectory and index written. Stack described, not decided. Four options scored under both drivers from 130 dated sources (96 new, 34 reused). Strongest pick: option B, scheduled web app on the Relii stack, 4.00 (software driver) and 3.35 (Claude driver), tied on the arithmetic with option D (4.10 and 3.30) and chosen on a stated judgment. Brokers passing every requirement: Tradier and Alpaca. Cheapest workable B setup 145 dollars a month, 125 of it already paid. Standard self-assessed as met with stated weaknesses (see the trajectory, section 6). |

| 3 correction | 2026-10-28 | none (a correction: option C's on-demand and flexibility scoring, plus a full score audit) | Deliverable and page corrected in place and browser-tested; trajectory and index written. Pick changed from B (tied with D) to C, the always-on worker: software C 4.25, D 4.10, B 4.00, F 3.85; Claude C 3.60, D 3.45, B 3.35, F 3.20. Two inconsistencies fixed: C's on-demand and flexibility (3 to 5) and C's and D's Claude-driver target (4 to 5). Self-assessed as met, with the audit being one session's reading (see the correction trajectory, section 6). Follow-up commit, owner's ruling: item 6 applied to all four options; C first under the software driver (4.10), tied with D under the Claude driver (3.45). |

| 4 | 2026-10-28 | instructions (new question: the messaging app) | Deliverable, trajectory and index written; run 3's deliverable and page updated in place and browser-tested, with a new Messaging tab. Four apps scored by script against eight criteria (free tier limits 30 of 100) from 77 sources dated 2026-10-28 (73 opened, 4 search summaries only). Strongest pick: Discord, free plan, 4.53; Telegram 4.28; Matrix on Element 3.63; Slack free 2.96. A first scoring tie (Telegram 4.43, Discord 4.41) was audited before any conclusion: three score bases were made consistent (push, the command route behind security, Telegram's 24 hour message hold). One fact alone would make Telegram the pick: Discord capping free history or blocking bots from reading messages. Standard self-assessed as met with stated weaknesses (see the trajectory, section 6). |

| 5 | 2026-10-28 | context and instructions (Signal added, encryption preferred, every source read first hand) | Deliverable, trajectory and index written; run 3's page rebuilt (Messaging tab from run 5, Sources tab fixed at phone width) and browser-tested; run 3's markdown gained a one-line note. Six apps scored by script against nine criteria from 89 sources, all opened 2026-10-28. Strongest pick unchanged: Discord, free plan, 4.50; Telegram 4.18; Matrix on Element 3.51; Google Chat 3.38; Signal 2.97; Slack free 2.88. Two facts alone would make Telegram the pick: Discord capping history, or gating message reading for small bots with no direct message exception. Standard self-assessed as met with stated weaknesses (see the trajectory, section 6). |

The full record of each run lives in `runs/`. This table is the index you read first.

## Next Steps

**As of 2026-12-14 (4:09 PM CT, restart handoff):** see the resume note under Current Stage and the C2 log's "Handoff for the restart (written 4:09 PM CT Monday 2026-12-14 ...)": tonight (a) the tests-and-comments commit with its group 1 review, (b) documentation hygiene, (c) the records-only short-stall hook (group 2); Tuesday's three waits; Michael's shadow-list decision after Tuesday's two pauses.

**As of 2026-12-04 (3:55 PM CT, weekend handoff):** Monday's session starts by reading the C2 log's "Weekend handoff (Friday 2026-12-04, ...)", does the restart archiving of the C2 log and this file, and sets Monday's mid-day and end-of-day waits. Next week, in Michael's order: (1) the `capped on` test day and its review; (2) close-out speed (Alpaca's about 4.9 s hold on the 2:45 market sales, the 3 s move window that cut 5 positions at 10:30, trade-priced moves that did not fill); (3) the guard's false refusals, the `~/.fly/bin/fly` path first; (4) the option C trial. Carried: the wording commit for "not finite" (comments and briefs, group 2); today's group notes; K1's 8 not-settled cases. The paragraphs below stay as history.

**As of 2026-12-02 (9:30 PM CT, handoff):** (1) set the two waits for Thursday 2026-12-03 and run the mid-day and end-of-day reviews when they fire, with the extra items (C2 log, "Handoff before Michael's restart (Wednesday 2026-12-02, about 9:30 PM CT)"; the script's source is in archive 4's 4:15 PM handoff); watch the first 8:40 AM entries and the first screen with the price ceiling. (2) Piece a, rounds 4 and 5 (Michael's yes of 9:05 PM), then the `pair on` after the close stored for the next session (group 2); deploy only what passes both groups, outside market hours, through the checker from a clean clone. (3) Parked items in that handoff. The 4:15 PM paragraph below is superseded by this one.

**As of 2026-12-02 (4:15 PM CT, handoff):** (1) set the two waits for Thursday 2026-12-03 and run the mid-day and end-of-day reviews when they fire (C2 log, "Handoff before Michael's restart (Wednesday 2026-12-02, 4:15 PM CT)", which gives the commands and the script); watch the first 8:40 AM first entry and the trail's second day. (2) Parked for Michael, nothing built: the cutoff on a load day whose window was switched off (still 8:35); a worker test for break M8 (tests only); three logging findings from Wednesday's end-of-day review; slow-fill option C only after its paper test; item 3 of 2026-11-25 held; the briefs' note on the log's files. (3) The stack stays frozen except bug fixes and what the paper tests show is needed; the next phase is the trading strategy (Michael, 2026-11-17).

**Near-term list (Michael, 2026-11-20, not built yet):**
- **The carried-position sale gives way to any running close-out**, so only one sale path runs at a time (Michael's words: "the carried-position sale gives way to any running close-out, so only one sale path runs at a time"). Today the carried sale's start checks `closingOut`, which the mid-day and afternoon close-outs never set, so it can run beside them (true on v34 too; group 1's note on the close-out timer, round 2). Money-touching: built and reviewed (group 1 and group 2) when Michael schedules it, not tonight.
- C: **live in v35 (deployed 2026-11-20, 3:08 PM CT)**: the regular close-out at 2:30 PM on Monday 2026-11-23 only (Michael, 2026-11-20 afternoon; `CLOSEOUT_MINUTES_BEFORE_CLOSE` 30 in `fly.toml`), to see whether Alpaca's hold on market sales follows the clock; Monday's end-of-day review compares it with this week's 2:45 close-outs; back to 15 in an off-hours deploy after Monday's close unless Michael chooses the permanent time first (nothing in the code is tied to the date).
- The OCO replacement protection for remainders (proposal of 2026-11-19, for Michael's decision).

As of 2026-11-12 (5 AM Central): v19 runs. **Tonight's list (Michael, 2026-11-12, 5 AM):** a time limit on the held-back 5 minute "no protective stop" alert (group 2 round 3's suggestion), proposed before any code (see the C2 log, "Michael's requests of 2026-11-12"). The mid-day review reports the fast sale's count, request cost and effect on remaining requests (`builds/midday-review-brief.md`).

As of 2026-11-06 (11:45 PM Central): v11 runs.

000000. **Monday 2026-11-09 and after:** Monday's review at 3:15 PM (`builds/monday-review-brief.md`; release v12; Michael's pass rule with his dip ruling). Then a proposal (no code until approved) for lighter polling in the flatten command and a larger loss-stop retry budget after the stop fires (see the C2 log, "Michael's decisions after the scaled reserve's round 4"). The scaled reserve is dropped (reserve fixed at 80).

Next Steps items 00000 to 0 (each marked done, 2026-11-07 back to 2026-11-04) are in `PROJECT_STATE-archive-3.md`, word for word (split 3, 2026-12-06).

**Proposals for later (Michael, 2026-11-04 evening). The first two were built in the speed release (v10); the third still stands. Each is proposed to Michael first under the standing rule:**
- **Live order updates on normal days.** Use release B's `trade_updates` listener on normal days too, so release A's fix 1 reacts to a cancelled stop within about a second instead of 5 to 10 seconds plus a sync.
- **The daily loss stop goes first.** Its sale always goes ahead of a remainder sale (release A's fix 1) in the one-at-a-time sale queue. Release A's review measured a wait of up to about 20 seconds behind one.
- **No emergency NOT FLAT after 3:00 for sells sent before the close.** The emergency close-out calls the close-out without the close time, so its wait is capped at 60 seconds and can run past 3:00 (release A review, note 3).

The Next Steps paragraph marked "Done, superseded by item 0 above" (Wednesday 2026-11-04) is in `PROJECT_STATE-archive-3.md`, word for word (split 3, 2026-12-06).

**For after Wednesday 2026-11-04's session, not before (Michael, 2026-11-03). No code changes for these until then; under the standing rule, each is proposed to Michael first:**

1. **Faster order check.** Run the order sync (the missing-exit check, which sells a position left without a protective stop, plus the record update) more often than every 30 seconds, inside the request budget. Propose an interval with its request math before coding. Starting figures: each sync costs at least 2 requests (the day's order list, 1 page per 500 orders, and the positions), plus the sweep while stopped. The worker's other standing work is about 35 a minute, the loss stop and its retries at most 60, and the governor keeps 80 in reserve.
2. **The reviewer's round 9 note.** A plain `stop` sent after the loss stop has fired, or a `resume` while Alpaca still refuses sales, hands the selling back from the loss stop's budgeted retry to the missing-exit check, one liquidation per position, which brings back v5's request load when many positions cannot be sold. Propose a fix.
3. **Wording, from Michael's 10:31 AM note.** A `resume` sent while the day's loss is over the limit should reply that the stop stays on until the next trading day, not "Stop cleared". When the account is already flat, the loss stop message should not say "sold everything".
   - **Also (Michael, 2026-11-03 evening):** when one message holds several limit commands, the bot repeats the full five-line limits list after every line. Consolidate it: one short line per command (for example "position 500: noted"), then the full list once at the end, showing what is decided and what is still waiting. Wording only; proposed first under the standing rule if it touches the limits flow's code paths.
4. **A load day on Alpaca paper, proposed to Michael first (no code until he approves).** Aim: actually reach 100 entries a minute for about 15 minutes. The proposal must cover:
   - **Churn:** how the placeholder churns (hold times, which of the 30 live symbols).
   - **Position size:** small enough that spread and fees cannot trip the loss stop.
   - **Measurements:** requests a minute from the 5-minute logs, the lowest remaining stock, any rate-limit errors, decision-to-acceptance times, fees, and the close-out.
   - **Expected cost** in dollars.
   - **What result would show the 200-a-minute budget does not hold.**

   Starting estimates from Tuesday's data, to be worked through properly in the proposal:
   - The gate allows one position per symbol at a time, so 100 entries a minute across 30 symbols needs an average hold under about 18 seconds.
   - Tuesday's trading cost (spread, slippage, the stale free price) was about 0.27 percent of each round trip's value (about 397 dollars on 145,600 dollars of sales). About 1,500 entries in 15 minutes then needs positions of roughly 75 dollars or less to keep that cost near 300 dollars, under the 500 dollar loss stop.
   - SEC fee on about 110,000 dollars of sales: about 2.30 dollars.
   - **Whole shares only (added 2026-11-03).** A 75 dollar position cannot buy one share of anything priced above 75 dollars, and Alpaca does not appear to allow fractional shares with our entry order (a bracket order carrying the stop and the take-profit). Alpaca's documentation lists fractional shares only for simple market, limit, stop and stop-limit day orders, and its forum shows bracket orders with fractional shares failing (2021 to 2026) with no staff answer saying otherwise. Not confirmed by a test order; one paper probe on the load day, with Michael's approval, would settle it. Sources and the two options (a list of 30 symbols well under 75 dollars, recommended, or a larger position size with the cost math redone) are in `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, "Load day: whole shares". **Michael chose option A on 2026-11-03:** a live list of 30 symbols priced well under 75 dollars, positions at most 75 dollars, expected cost about 180 to 360 dollars (central about 225) under the 500 dollar loss stop. The full proposal (churn and hold times, the screen change, measurements, the failure criterion) still comes to him for approval after Wednesday's session, before any code.

Older "Next Steps" entries (from "As of 2026-11-02 (night), after build C2 round 6" back to the start, each marked superseded or done) are in `PROJECT_STATE-archive-2.md`, word for word (split 2, 2026-12-03, night).

