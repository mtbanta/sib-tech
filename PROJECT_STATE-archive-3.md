# PROJECT_STATE archive 3 (moved out of PROJECT_STATE.md on 2026-12-06, by Michael's archiving rule of 2026-12-03, at the session restart)

Word for word from PROJECT_STATE.md. These entries are history: each was superseded by a later one or marked done. Michael's decisions in them still stand unless a later entry, the C2 log or CLAUDE.md changes them; the open items found here are carried into PROJECT_STATE.md's "Open Issues".

## Index (one line per paragraph of each moved block)

Part 1, Current Stage, 2026-12-04 (11:05 AM CT) back to 2026-12-03 (3:20 PM CT):
- Earlier entry, superseded by the paragraph above: **Update, 2026-12-04 (11:05 AM CT, Friday): Michael's Friday items are
- Earlier entry, superseded by the paragraph above: **Update, 2026-12-03 (11:30 PM CT, Thursday): the close-out fix is liv
- Earlier entry, superseded by the paragraph above: **Update, 2026-12-03 (10:05 PM CT, Thursday): new session.** Michael's
- Earlier entry, superseded by the paragraph above: **Update, 2026-12-03 (about 9:50 PM CT, Thursday): HANDOFF for the new
- **Update, 2026-12-03 (9:15 PM CT, Thursday): v53 is live (capped entries, off by default).** `3744478`, merged to `main`
- **Update, 2026-12-03 (3:20 PM CT, Thursday): v51 and v52 are live.** v51 (`71272aa`, merged `9e2655a`; status ", exit pa

Part 2, Next Steps items 00000 to 0 (each marked done):
- 00000. Done 2026-11-07 (the wake-up fix deployed as v12; the scaled reserve dropped). **Before 7:30 AM Monday 2026-11-09
- 0000. Done 2026-11-06 (release 11, see 00000). **After Friday 2026-11-06's review (Michael decides; nothing built):** (a
- 000. Done 2026-11-06 (reviewed, see 0000). **Friday 2026-11-06:** Michael approves the limits and decides `load on` befo
- 00. Done 2026-11-05 (the speed release, v10). Earlier text: **Michael decides on the speed release** (`builds/build-c2-l
- 0. **Done 2026-11-04 (releases A and B deployed, v8 and v9). Thursday: review the second load day against the same pass/

Part 3, Next Steps, the paragraph marked "Done, superseded by item 0 above":
- Done, superseded by item 0 above: **Wednesday 2026-11-04:** Michael types `resume`, decides `load on` (before 7:45 AM) a

## Blocks, byte for byte

<!-- block 1 start -->
Earlier entry, superseded by the paragraph above: **Update, 2026-12-04 (11:05 AM CT, Friday): Michael's Friday items are live, deployed at mid-day.** `aca04d3`, merged to `main`; start record release label HES2JBVH (inferred v55; the Fly number not read).
- **What it adds to the close-out fix:**
  - a reported order stops counting once its position is gone, with no sale's size changed (item 2);
  - the sell gate refuses a sell when Alpaca's free count is not a valid number, with a row and an alert, and the selling step and the loss stop retry record where the sale stops (item 3);
  - the gate refuses a sell quantity, and its plain order change a quantity, that is not a valid number (8:50 AM item 4, 9:40 AM item 3; the order-change alert kept by Michael at 10:25 AM);
  - those alerts at most one per stock every 10 minutes, counted from a successful post; a failed post retried after 30 s, doubling to a 2 minute cap.
- **Review:** group 1 and group 2 PASS in round 2; 37 of 37 deliberate breaks caught.
- **Deploy:** at about 11:00 AM CT by the mid-day pause route with Michael's written yes, after the 10:30 close-out finished flat and the mid-day review held (logged). Full suite 2,202 of 2,202 in the clean clone. Clean start at 11:00:55; the worker stays paused under Michael's `hold` until he sends `go`. Rollback: the close-out fix by `rollback-v54`.
- **The mid-day review:** held on all four criteria. The close-out fix's first real test ran without harm but did not decide the wait (0 looks used a report).
- **Still owed:** the wording commit (the briefs and the `runReplace` comment still call the order-change alert the builder's reading), group 2 review, after the close; the end-of-day review (wait fires 3:05:30 PM CT). Free space: 77 GB.

Earlier entry, superseded by the paragraph above: **Update, 2026-12-03 (11:30 PM CT, Thursday): the close-out fix is live.** `f72e6a6`, merged to `main` as `1004d3b`.
- **What it does:** a whole-account sale (every close-out except a retry of named symbols, `flatten`, the loss stop's first sale) no longer counts as holding shares an order that Alpaca's live updates reported cancelled or filled, by its exact id. It applies only where the position is in the read with a finite free count from Alpaca, and only for a report that arrived before that read began. Every sell is still kept under Alpaca's free count, and no request was added.
- **Review:** group 1 PASS in rounds 1 to 3; group 2 PASS in round 3, after changes in rounds 1 and 2.
- **Deploy:** at about 11:23 PM CT through the off-hours checker, from a clean clone, after a full suite (2,165 of 2,165). Clean start. The release number was not read back (the guard refused the Fly program's path); it should be v54. Rollback is v53 by `rollback-v53`.
- **Open for Michael:**
  - confirm the builder's reading of his clause 2 (no separate rule);
  - group 1's question: should a reported-ended order also stop counting when its position is already gone, so a flat account's second wait round cannot run out on the stale list?
  - the gate's older handling of a NaN free count (passes any size; only Alpaca refuses), which needs his yes to change;
  - two existing behaviours from group 1's round 1 note 4.
- Friday's waits are running (50626 mid-day, 50629 end of day). Free space: 42 GB.

Earlier entry, superseded by the paragraph above: **Update, 2026-12-03 (10:05 PM CT, Thursday): new session.** Michael's night instructions are in the C2 log ("New session: Michael's instructions (Thursday 2026-12-03, night), saved verbatim"). Done: the C2 log split a fifth time (`builds/build-c2-log-archive-5.md`) and this file a second time (`PROJECT_STATE-archive-2.md`), both proven byte for byte; Friday's waits running (50626 mid-day, 50629 end of day); `.claude/settings.json` checked (`1eaa409` already pushed); his ruling recorded: Thursday's 2:45 close-out fails criterion B as written (Alpaca's stale `pending_cancel` list). Tonight's one piece: the close-out fix (whole-account sales stop counting an order reported cancelled or filled by exact id), groups 1 and 2, deploy before 8:00 AM CT only if both pass. Deferred to next week: the option C trial, the permission and guard proposals, the wider universe, the capped-entry wording.

Earlier entry, superseded by the paragraph above: **Update, 2026-12-03 (about 9:50 PM CT, Thursday): HANDOFF for the new session (Michael restarts next).** Read the C2 log's last section first ("Handoff before Michael's restart (Thursday 2026-12-03, ...)"). Nothing of this session is running. v53 is live (capped entries, off by default). The shared builder and reviewer rules and the session tools (`timelimit.pl`, `post-commands.mjs`, `check-start.mjs`) are now in `builds/session-tools/`. The new session owes the restart archiving of the C2 log and this file, and Friday's two waits.

**Update, 2026-12-03 (9:15 PM CT, Thursday): v53 is live (capped entries, off by default).** `3744478`, merged to `main`; group 1 and group 2 PASS in round 3 after CHANGES REQUIRED in rounds 1 and 2; Michael's choices of about 5:45 PM (read before the cancel, the gate's cushion check, really off for the day, a too-small bracket switches it off) and 6:55 PM (a cancelled entry with shares bought and held exits is sold) are in it. Deployed at about 9:14 PM CT through the off-hours checker from a clean clone after a full suite (2,148 of 2,148); clean start (`worker_started` 03:14:16 UTC). Rollback v52 by `rollback-v52`. Both briefs fixed after the merge (document only) per group 2's round 3 notes. Nothing changes in trading until Michael sends `capped on`. Still open for Michael: his ruling on the 2:45 close-out and the close-out fix (after tonight's restart); removing `blockReadsOutsideWorkingDirectories` from `.claude/settings.json` by hand (steps given; he commits it). Friday: the option C trial step (KC), both groups before 10:30. Later: the wider universe.

**Update, 2026-12-03 (3:20 PM CT, Thursday): v51 and v52 are live.** v51 (`71272aa`, merged `9e2655a`; status ", exit pairs on" and `npm test` running the type check) deployed at 3:11 PM; v52 (`1102d5e`, merged `3525608`; Michael's decision 2 of about 12:30 PM, logging only: each close-out stores what each look of its wait saw in `closeout_result.checks`; both review briefs carry his item 1, close-out scoring by (b) with raw time without a stop per position beside the score) deployed at 3:16 PM, group 1 and group 2 PASS in round 3. Both through the off-hours checker from clean clones after the daily summary; clean starts. Rollback v51 by `rollback-v51`, then v50 by `rollback-v50`. Today's mid-day review (run late at Michael's request; the wait fired but its notice was lost after a compaction, hence his new standing rule on waits) held on split (b); the 10:30 close-out's sales came 7.0 to 7.6 s after Alpaca's cancels, which v52's record will now explain. The end-of-day review is running. Still tonight: folder safety stage 1 (apply `1879209`, after the hook-timeout test), then the capped-entries build (Michael's 11:05 AM answers); Friday morning, the option C trial step (KC). Michael's 2:05 PM rule on test runs (totals and failures only, changed files while iterating, full suite per round and before commits and deploys) is in the C2 log and every builder and reviewer prompt.

<!-- block 1 end -->

<!-- block 2 start -->
00000. Done 2026-11-07 (the wake-up fix deployed as v12; the scaled reserve dropped). **Before 7:30 AM Monday 2026-11-09:** the early wake-up fix (Michael's "Both"): early wake-ups in the sell path and the close-out skip their extra look when Alpaca's budget is near the reserve, fewer wakes per wait, a flatten test with spread update timing at 1 to 30 positions; a third group 1 review; deploy only if it passes (and the scaled reserve only if that test shows it holds). Then Monday's review at 3:15 PM per `builds/monday-review-brief.md`.

0000. Done 2026-11-06 (release 11, see 00000). **After Friday 2026-11-06's review (Michael decides; nothing built):** (a) a fix for finding 5.1 before the next load day (recommended: sell at once when the live updates show a filled entry's take-profit and stop both cancelled, not by the stack; or market entries on load days; or keep v10 as is); (b) the summary's lookups (every missing entry, no 50 cap, plus missing sells, or figures from Alpaca's fills); (c) hand each stop-gap sale to the meter when it is sent (a small change in `risk.ts` and `sells.ts`, money-touching files); (d) the shadow estimate's positions from the same moment as the cash, then another shadow day; the 5 second account read stays. Michael's open questions (2) and (3) below: the backoff was not exercised Friday, and the shadow estimate is not ready. Monday 2026-11-09's limits wait for Michael (normal day unless `load on` before 7:45 AM). Details: C2 log, "Friday 2026-11-06 session review".

000. Done 2026-11-06 (reviewed, see 0000). **Friday 2026-11-06:** Michael approves the limits and decides `load on` before 7:45 AM (consider `trades 80`: the replay estimates about 193 requests a minute at 100, 163 at 80). After the session, review it, measuring what the C2 log's deploy section lists (limit brackets accepted, fill and cancel times, the entry wait, the 3 second remainder sales and their stop-gap line, the shadow loss-stop difference, database close times, requests a minute, Discord volume). **Michael's questions from the speed release:** (1) answered 2026-11-05 evening: a load day passes on **accepted orders a minute**; filled entries a minute are reported alongside with a separate note and do not decide the verdict (rule in the C2 log, "Michael's ruling on the load-day pass rule"); (2) extend the 3 second refusal backoff to normal days; (3) after a shadow day, let the loss-stop estimate trigger and move the account read to 15 seconds (item 5's second half). Logged non-blocking review notes are in the C2 log's three round sections and the group 2 section.

00. Done 2026-11-05 (the speed release, v10). Earlier text: **Michael decides on the speed release** (`builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, "Thursday 2026-11-05 session review", section 5): items 1 to 10, the time limit (remove, recommended, or 1 cent above the stop, untested), the remainder grace (5 seconds, recommended, or 3), the window's take-profit (1 or 2 cents), and whether the next load day waits for it. All money-touching except the logging: no code until he approves. Friday 2026-11-06's limits wait for him; Friday is a normal day unless he types `load on` before 7:45 AM.

0. **Done 2026-11-04 (releases A and B deployed, v8 and v9). Thursday: review the second load day against the same pass/fail rule, including the stream's frees, the time limit's outcomes and Fly's CPU in the window. Review notes for Michael's decision (money-touching, no code without approval): release B notes 1 (time limit under `stop`) and 2 (time limit after `load off`); release A note 3 is in the proposals below.** Earlier text: Michael decides on the five proposed fixes in `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, "Wednesday 2026-11-04 session review", "Proposed fixes":
   1. sell the shares left without a stop after a partial take-profit;
   2. no NOT FLAT while the close-out's own sells are working;
   3. one close-out per day;
   4. check Alpaca's order listing against the stored entries;
   5. logging and wording.
   Items 1 to 4 are money-touching: nothing is built until he approves. A read-only check of Tuesday's brackets for the missing-stop gap is offered first. Also his call: whether and how to retest 100 entries a minute (the placeholder topped out at about 45). Thursday's limits wait for his approval, items 1 to 3 below still stand, and item 4 (the load day) ran on 2026-11-04.

<!-- block 2 end -->

<!-- block 3 start -->
Done, superseded by item 0 above: **Wednesday 2026-11-04:** Michael types `resume`, decides `load on` (before 7:45 AM) and approves the limits. After the session, review it, and the load window separately if it was a load day. Judge the request budget by the pass/fail rule in the log ("Load mode proposal", item 8). Also pending from the load mode review: Michael to confirm that a `load off` on the trading-day morning **before** the 7:45 AM screen should give a normal day (the builder's reading); and the logged message-text notes (the Armed message on an `ended` day, a repeated part after a failed split post).


<!-- block 3 end -->
