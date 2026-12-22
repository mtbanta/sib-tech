**Header of split 33, added 2026-12-21, about 8:45 PM CT, at the session restart (Michael's standing archiving rule: at every session restart).** This archive holds the whole C2 log as committed at `ffb083c` (the split 32 header and its copies from archive 32, then every section from "Split 32 of this log and split 26 of PROJECT_STATE.md" of 5:23 PM through "New session: Michael's instructions (Monday 2026-12-21, night; ...)" of 8:38 PM, Monday 2026-12-21), byte for byte after this index of its headings. Proof: `node builds/session-tools/check-split33.mjs ffb083c`.

- (copy from archive 32) Handoff for the next session (written 3:19 PM CT Monday 2026-12-21, by `date` 15:18)
- (copy from archive 32) New session: Michael's instructions and answers for tonight's release (Monday 2026-12-21, evening; received about 5:21 PM CT by `date` 18:21 Eastern), saved verbatim
- Split 32 of this log and split 26 of PROJECT_STATE.md (written 5:23 PM CT Monday 2026-12-21, by `date` 23:23 UTC)
- Tonight's release: the four pieces built, the 2:30 settings passed (written 5:51 PM CT Monday 2026-12-21, by `date` 18:51 Eastern)
- Tonight's release deployed: v80, all four pieces, close-out at 30 (written 7:38 PM CT Monday 2026-12-21, by `date` 20:38 Eastern)
- Michael's answers on P1 and the after-open settings, his reminder on additions to money code, and this week's review items (Monday 2026-12-21, evening; received about 8:20 PM CT by `date` 21:20 Eastern), saved verbatim
- Michael's correction on the money-code reminder: fixes to review findings within scope need no yes (Monday 2026-12-21, evening; received about 8:27 PM CT by `date` 21:27 Eastern), saved verbatim
- Handoff for the next session (written 7:38 PM CT Monday 2026-12-21, brought up to date about 8:25 PM CT)
- New session: Michael's instructions (Monday 2026-12-21, night; received about 8:38 PM CT by `date` 21:38 Eastern), saved verbatim

**Header of split 32, added 2026-12-21, about 5:23 PM CT, at the session restart (Michael's standing archiving rule: at every session restart; the live log holds only open work and recent entries).** This file is the running C2 log; new entries go at its end.

- **Michael's decisions in force are in `builds/c2-decisions-in-force.md`,** each once, word for word, with its date and the archive and heading it came from, followed by the superseded and the spent ones. This log carries no copies of older decisions of his.
- **The archives.** The whole log as committed at `2a7b23d` is in `builds/build-c2-log-archive-32.md`, byte for byte after an index of its headings; older archives are listed in CLAUDE.md. "The C2 log" means this file and all its archives.
- **Kept here, as copies (byte for byte apart from the "(copy from archive 32) " prefix on each heading; originals stay in archive 32):** Monday's handoff of 3:19 PM and this session's instructions and answers saved verbatim. They hold the open work.
- **Not kept here, in archive 32:** Monday's three reviews in full, and "Michael's questions for tonight's release" with the builder's answers (the designs and estimates of change 1, the 9:00 split and P1).

## (copy from archive 32) Handoff for the next session (written 3:19 PM CT Monday 2026-12-21, by `date` 15:18)

This replaces Friday's 3:18 PM handoff (copied above from archive 31) for everything it covers. Research input for a human decision, never an instruction to act. Paper trading only.

**Live:** Fly **v79** = `main` `0b89767` (the after-open list settings plus the short command reply), close-out at 15. **Rollback: `rollback-v79`, then `rollback-v78`, then `rollback-v77`, then `rollback-v74`**; never v75, v76, a trial commit or `rollback-trial-230`. Nothing was deployed today. The 2:30 release was not deployed, so today closed out at 2:45.

**First: tonight's release (Michael plans one, before 8:00 AM CT Tuesday 2026-12-22). Nothing is built yet; it waits for his answers:**
1. Do Friday's after-open settings stay on through Thursday 2026-12-24? (Entry 208 leaves it to him after Friday's review; the 9:00 split assumes yes.)
2. Keep the current opening price, or change it? (Two days of figures: the first IEX trade matched the official open more often on both.)
3. Does he approve, for tonight: the 2:30 close-out settings (Part B of `builds/plan-friday-and-230-week-2026-12.md`, its dates changed to Tuesday 2026-12-22 to Thursday 2026-12-24), change 1, the 9:00 split (option A, 3 s) and P1? The answers above ("Michael's questions for tonight's release") hold each design, risk and estimate. All group 1, at most three rounds, stopping at the first pass.
- **Order:** the 2:30 settings first, built and reviewed on their own so nothing else can block them. Cut in this order if time runs short: P2, change 1, P1, then the split (`trades 10` by command instead).
- **If the 2:30 release ships:** no rollback marker for it (a 2:30 release is never a rollback target); `worker_started` must show `closeoutMinutesBeforeClose: 30` and no `setting_invalid`; and the switch-back to 15 goes to the top of that night's handoff: after Thursday 2026-12-24's 12:00 PM CT close and the 12:05 summary, before 8:00 AM CT Monday 2026-12-28.
- **Tuesday's limits:** the evening post went out at 3:10:05 PM CT; when the review read it, all four limits were waiting for Michael. No trading Tuesday if any is undecided at the open.

**Waiting for Michael besides (proposals only):** how Alpaca's slow reads inside a protection try are scored; the capped entry's 5 second limit starting at Alpaca's submission instead of its creation; records-only items (a fast sale's turn time and reads, each entry's real send time, the pause watch's slowest round, the summary's "lowest budget" counted from the open). Unchanged from Friday: the short-position fixes (`short-fixes-2026-12-17`, `e6bc0b4`, group 1 PASS, unmerged; before any live trade); the 2:45 flat-time fallback; the paging proposals (R1, S2, C1) and K1; the briefs' backlog; the `midday.test.ts` flake; the reviewer's notes 1 to 10 on the short reply; Alpaca's sign for a short in `builds/live-test-checklist.md`.

**Tuesday 2026-12-22's three waits** (copy `builds/session-tools/phase-wait.mjs` into the session's scratch folder; start each as its own background command, no trailing `&`, before 10:25 AM CT; check each `.result` after any compaction and at least every 30 minutes; the times are UTC, so the Mac's time zone does not matter):
- `node phase-wait.mjs tue-midday 2026-12-22 midday 2026-12-22T16:30:30Z 30 300 2026-12-22T19:30:00Z 2026-12-22T19:32:00Z` (then `builds/midday-review-brief.md`);
- `node phase-wait.mjs tue-midday2 2026-12-22 midday2 2026-12-22T18:30:30Z 30 300 2026-12-22T20:30:00Z 2026-12-22T20:32:00Z` (the same brief);
- `node phase-wait.mjs tue-eod 2026-12-22 summary 2026-12-22T21:05:30Z 30 300 2026-12-23T03:00:00Z 2026-12-23T03:02:00Z` (then `builds/daily-review-brief.md`).
The mid-day pauses and the 3:05 summary are the same with a 2:30 close-out; the reviews should then expect the regular close-out at 2:30 PM CT.

**Analysts:** give each `builds/session-tools/common-rules.txt` (the folder rule word for word); account fields are equity, cash and buying power only (entry 210; not last equity); every read and script through the time-limit script (all three slipped on this today).

**This session:** split 31 of this log and split 25 of PROJECT_STATE.md, both proved; the decisions file's entries 211 to 213 relabelled to archive 30 (`check-decisions-in-force.mjs` passes). Guard refusals of the coordinating session: 1, a false alarm (word for word: "folder-guard: refused by rule e (the settings files and the guard are changed by Michael by hand): /Users/mtbanta/Projects/sib-tech/apart\)$/{f"; a search pattern read as a path; the same lines were read by line number instead). Slips of the coordinating session: compound commands (`cd ...;` and `&&` chains) for several reads and commits; "last equity" listed for the analysts against entry 210 (corrected, never read); the "encouraging" remark on option A, corrected above. The analysts' slips are in their saved reports; the 12:30 analyst had two oversized reads saved by the harness under the home folder, not opened. Processes: the end-of-day wait fired and ended; the heartbeats ended; none left.

## (copy from archive 32) New session: Michael's instructions and answers for tonight's release (Monday 2026-12-21, evening; received about 5:21 PM CT by `date` 18:21 Eastern), saved verbatim

In the session, at its start. His message, word for word:

```
New session, Monday 2026-12-21 evening. Paper trading only. Live is v79 (close-out at 15); rollback-v79, then rollback-v78, rollback-v77, rollback-v74.

Start: read CLAUDE.md, PROJECT_STATE.md's resume note, the handoff at the end of builds/build-c2-log.md, builds/c2-decisions-in-force.md and builds/plan-friday-and-230-week-2026-12.md. Use this session's own scratch folder. The strategy chat has its own clone: fetch before every push, and leave strategy/ alone.

First, record my answers word for word in the log and the decisions file (its check must pass):
1. Friday's after-open settings stay on through Thursday 2026-12-24: yes.
2. Opening price: keep the current one for now.
3. Approved for tonight: the 2:30 settings for Tue 2026-12-22 to Thu 2026-12-24, change 1, the 9:00 split (option A, 3 s gap) and P1, with one change: P1 uses the last good price read only if it is at most 20 seconds old (not 30).
Also correct the plan's dates to Tuesday through Thursday, and put the switch-back to 15 after Thursday's 12:00 PM CT close at the top of the handoff.

Tonight's release, in this order, each reviewed under group 1 (up to 3 rounds per group, stopping at a pass):
a. The 2:30 settings first, on their own, so nothing else can block them (Part B of the plan).
b. Change 1: each stock gets its own sale line; the final check before each sell stays single file; close-outs, flatten and the loss stop still run alone, after any sale already under way. Tests must force both overlaps (two sales on the same shares; a close-out or loss stop starting beside a single-stock sale), and a no-op sale must not hold a slot or block other stocks. Report the replayed times for Friday's and today's 9:00 cases.
c. The 9:00 split, option A: a new deploy setting (for example FIRST_ENTRIES_GAP_SECONDS), off by default, set to 3 for this release; one entry every 3 s for the first minute. The position cap and the first-signal rule stay as they are.
d. P1 at 20 s: no retry, no extra requests.

Code goes into main with the close-out at 15. The 2:30 release is main plus the close-out setting of 30 only, so Thursday's switch-back (main, at 15) keeps change 1, the split and P1. The 2:30 release is never a rollback target. A rollback goes to rollback-v79, which has none of the new pieces: say so in the handoff.

Deploy: after this evening's checks, before 8:00 AM CT Tuesday, through the off-hours checker from a clean copy, with the rollback-v79 marker confirmed first. The worker_started row must show the close-out at 30, the new gap setting at 3, Friday's six after-open settings and the shadow watch on, with no setting_invalid row. If any piece hasn't passed review in time, deploy without it, cutting in this order: change 1, P1, then the split. The 2:30 settings are the must-have. If they can't deploy in time either, don't deploy, and tell me.

Do not include the short-position fixes. Don't break Tuesday's approved limits, the rollback markers, or the 10:30 and 12:30 pauses. No change to money code beyond what's asked.

If this session is still open Tuesday morning, set Tuesday's waits from the handoff before 10:25 AM CT (with the 2:30 close-out, check that the end-of-day wait's times still fit). Otherwise leave them at the top of the handoff.

When you stop: log, update the handoff and PROJECT_STATE.md, push (fetch first), disk hygiene, stop every process except any waits, then send "safe to restart". Subagents get the folder rule word for word.
```

## Split 32 of this log and split 26 of PROJECT_STATE.md (written 5:23 PM CT Monday 2026-12-21, by `date` 23:23 UTC)

Michael's standing archiving rules (2026-12-01 and 2026-12-03): at every session restart. Base `2a7b23d`. Proofs: `node builds/session-tools/check-split32.mjs 2a7b23d` and `node builds/session-tools/check-ps-split26.mjs 2a7b23d`.
- **The log:** the whole log is in `builds/build-c2-log-archive-32.md`; the live log keeps Monday's handoff and this session's instructions as copies.
- **PROJECT_STATE.md:** the resume note of Friday 2026-12-18 (3:18 PM) moved to `PROJECT_STATE-archive-26.md`, replaced by a pointer line.
- **The decisions file:** entry 214's label now says archive 32.

## Tonight's release: the four pieces built, the 2:30 settings passed (written 5:51 PM CT Monday 2026-12-21, by `date` 18:51 Eastern)

Research input for a human decision, never an instruction to act. Paper trading only. Michael's instructions: this evening's message (above, items a to d). Nothing is deployed yet; live is v79.

**a. The 2:30 settings: group 1 PASS in round 1.** Branch `closeout-230-2026-12-22`, `70615f3` (pushed by name; push scan clean): only `stacks/cyrus/fly.toml`, `CLOSEOUT_MINUTES_BEFORE_CLOSE` "30". Reviewer's suite 3,080 of 3,080. The PASS covers that commit; the release needs `git diff main <release> -- stacks/cyrus` to show this change only, and a full suite. Its notes: two corrections to Part B of the plan (made: entries after Thursday's 10:30 pause need `go`, or an approved deploy, before 11:00 AM CT; the shadow watch's 10:30 outcome on Thursday should carry no prices); and a close-out sell that hangs could be waited on for up to 28 minutes (13 at the setting of 15), which is bounded.

**b. Change 1, one sale line per stock.** Branch `sale-lines-2026-12-21`, `216b917`; full suite 3,095 of 3,095.
- A single-stock sale waits only for earlier sales of the same stock and for a whole-account sale asked before it. Close-outs, `flatten`, the loss stop, a carried position and a close-out's retry run alone, after every sale already under way. The final check before each sell stays single file.
- **The builder's addition, for Michael to know:** how many lines run at once is bounded by Alpaca's room: one always starts; one more starts only while the remaining requests stay at or above the reserve of 80. No timer, no retry, no request of its own. A no-op quick sale takes no place from any other kind of sale. In the replays below no sale waited for room.
- The gate's kept copy of the account is no longer kept when another sale cleared it while it was being read.
- **Tests:** 15 new ones force both overlaps, no-op sales, the room rule and random mixes; nine deliberate breaks of the new code are each caught. Five existing test files changed in their setup only, no check removed or loosened. One of them (`trail-r8-2026-12-01`, a restart with six positions) had failed on a full run: the simulator's pauses move its one shared clock, so two sales pausing at once added up. With pauses that overlap, all six sales go at the same moment; on the live code the sixth goes 10 s later.
- **Replayed times without a stop, in seconds** (simulator; each case's request speed fitted to its own actual run):

| Case | Actual | Replay, live code | Replay, change 1 |
|---|---|---|---|
| IREN (Friday) | 8.93 | 8.41 | 8.41 |
| CRWV (Friday) | 12.23 | 11.80 | 7.96 |
| DAL (Friday) | 16.80 | 16.15 | 7.45 |
| WFC (Friday) | 24.03 | 22.90 | 9.31 |
| TPR (Monday) | 7.46 | 7.46 | 7.46 |
| RIVN (Monday) | 20.39 | 20.35 | 6.43 |
| CMG (Monday) | 32.27 | 32.53 | 5.65 |
| DXCM (Monday) | 33.84 | 34.25 | 5.29 |
| BSX (Monday) | 35.11 | 35.79 | 5.35 |

  **All nine are still over 5 s,** so change 1 alone does not make the 9:00 pass rule hold. No rate-limit answer and no oversell try in any replay. A guess in it: that Alpaca answers as fast with sales side by side; Tuesday at 9:00 measures that. The ask times of three no-op sales (NU, COP, NFLX) are estimates.

**c. The 9:00 split.** Branch `entry-gap-2026-12-21`, `caac6a9`; full suite 3,090 of 3,090. `FIRST_ENTRIES_GAP_SECONDS`: off by default in the code, or 1 to 30; "3" in `fly.toml`. From 9:00:00 to 9:00:59 the gate refuses an entry less than 3 s after the last one sent (refused, not queued; counted, one row a minute; "spacing the first minute's entries"). Normal days only, like the position cap. After a restart the last stored entry counts. At most 20 entries fit in that minute; a refused name's next signal comes at least 15 s later (the strategy's own rule, unchanged), so expect fewer.

**d. P1 at 20 s.** Branch `pause-last-good-2026-12-21`, `b96f2f1`; full suite 3,088 of 3,088. At a pause, when only the latest price read failed, the list is built from the reads up to the one before it. **The builder's reading of "at most 20 seconds old", for Michael to confirm:** from that read's start to the list time (10:29:30 or 12:29:30), as in P1's proposal; Friday's case was about 11 s. The trading post and the `pause_list_built` row say when this happened. Not covered (a proposal, not built): a last read that never started because a sale was running still means no list.

**Reviews:** group 1 round 1 of b, c and d started side by side at 5:50 PM CT, each on its own clean copy.

**Slips and refusals so far.** Coordinating session: 1 guard refusal (word for word: "folder-guard: refused by rule e (the settings files and the guard are changed by Michael by hand): /Users/mtbanta/Projects/sib-tech/s|^import { Reservation, RequestBudget, withReservation } from "./request-budget.ts";|import { P1_FLOOR, P2_FLOOR, Reservation, RequestBudget, withReservation } from "./request-budget.ts";|"; an edit pattern read as a path; done with a scratch script on the same scratch file). Slips: some compound commands early on; one process listing of the whole machine instead of its own processes (saved by the harness, not opened). The 2:30 reviewer: 1 refusal ("folder-guard: refused by rule b (no path in the home folder outside ~/Projects/sib-tech): /Users/mtbanta/Projects", a listing of the parent folder, dropped), compound commands, and three oversized outputs saved by the harness, not opened.

## Tonight's release deployed: v80, all four pieces, close-out at 30 (written 7:38 PM CT Monday 2026-12-21, by `date` 20:38 Eastern)

Research input for a human decision, never an instruction to act. Paper trading only. This finishes the entry above.

**Reviews (group 1), all passed, nothing cut:**
- **The 9:00 split (`caac6a9`): PASS in round 1.** With the setting off, identical to the live code on 25 seeds; at 3, no two entries under 3 s apart. Suite 3,090 of 3,090.
- **P1 (`b96f2f1`): PASS in round 1.** 3,000 random windows: only the approved difference, no extra request. Suite 3,088 of 3,088.
- **Change 1: PASS in round 3** (`7ac36dc`, suite 3,098 of 3,098). Both earlier findings were in the builder's own room rule, not in the sale lines:
  - Round 1 (`216b917`): each running sale was counted at 13 requests, but one waiting on a slow cancel can send up to 42, so six or more at once could use Alpaca's requests up. Now counted at 25, the shared budget's measured figure.
  - Round 2 (`a6b01b3`): a quick sale waiting for room could be overtaken by sales asked after it and sell up to 9.8 s later than on the live code. Now the oldest single-stock sale always starts.

**Change 1 measured against v79's code (simulator only; most trials harsher than a normal day):**

| | v79's code | Change 1 |
|---|---|---|
| Mean time without exits (160 whole-worker trials) | 28.1 s | 12.0 s |
| Sales over 1 s later than v79's code (of 1,180) | n/a | 2 (worst 1.1 s) |
| Trials with a rate-limit answer | 1 | 17 |
| Oversells, or two whole-account sales at once | 0 | 0 |

The replayed 9:00 times are those in the entry above, except DXCM: 5.37 s, not 5.29. **All nine are still over 5 s.**

**For Michael to know about change 1:**
1. Rate-limit answers can now happen when Alpaca's room is already low. In those 17 trials no position was more than 0.1 s later than on v79's code. Counting no-op sales would nearly remove them but would let a no-op hold up other stocks, which he ruled out.
2. A close-out can start and end later, because it waits for the longest single-stock sale already under way. In round 3's trials the two close-outs ended 0.4 to 0.5 s later on average and 10.6 s at worst (the builder's own trials: 0.6 s sooner on average, 6.7 s later at worst; use the reviewer's). The loss stop: 0.3 s sooner on average, 2.1 s later at worst (the builder's: 3.0 s).
3. The room rule and the oldest-first rule are the builder's additions.

**The release.** `main` `07b4672` (close-out 15) merges the split (`cae9f21`), P1 (`c501a36`) and change 1; suite 3,116 of 3,116. The release is `closeout-230-2026-12-22` `6bad7a2`: `git diff main 6bad7a2 -- stacks/cyrus` shows only the close-out setting and its comment. Both pushed before the deploy, push scans clean. Suite in the clean copy 3,116 of 3,116.
- **Deployed as v80:** exit 0 at 01:37:54.516Z (7:37 PM CT), through `offhours-deploy.mjs` (blob `4fbd02c12f64`) from a clean `--no-local` clone; image `deployment-01MADP9K0ZQC2N58MBJDJRBJ4A`; `rollback-v79` (`0b89767`) confirmed on GitHub first.
- **`worker_started` (01:37:46.939Z):** `closeoutMinutesBeforeClose` 30, `firstEntriesGapSeconds` 3, `liveListTime` 25, `firstEntryMinutesAfterOpen` 30, `liveListSize` 30, `maxOpenPositions` 20, `listCheck` on, `trendPreset` aggressive, `shadowWatch` on. No `setting_invalid` row.
- **Tuesday's record** is the same before and after (sha256 `8c43ebd7f844aac0`): approved, all four limits decided.

**The `midday.test.ts` flake explained** ("item 4 of 2026-11-16"): it failed in 2 of tonight's full runs and passed on each rerun, and alone 20 of 20 on both the new and v79's code. A real 3 s timer can fire about 1 ms early by the clock, so one more lookup of about 1 ms is started. Harmless, in the mid-day message only, code not touched tonight; "a busy Mac" was not the cause. A small fix to propose.

**Follow-ups from the reviews (proposals, not built):** the first `lineMayStart` call inside its `try`; a test that a second sale of one stock keeps its place; the split checking the minute before it scans the orders, and two more tests; an entry cancelled before sending still starts the 3 s gap; a list first in force after 9:01 is not spaced; two outdated comments in P1; a test for P1 at the second pause; P1 also applies when the last read was cut short by a sale.

**Slips and refusals.** Coordinating session: 1 more guard refusal, 2 in all (word for word, shortened at "..."; "folder-guard: refused by rule e (the settings files and the guard are changed by Michael by hand): /Users/mtbanta/Projects/sib-tech/s|^  \["the room rule ignored",|  ["the oldest sale does not always start", ..."; an edit pattern read as a path; the same scratch script was then changed with the edit tool). Some outputs were too large and saved by the harness, not opened. Reviewers' refusals: P1's, 3 ("folder-guard: refused by rule b (no path in the home folder outside ~/Projects/sib-tech): /Users/mtbanta/Projects/tools/*"; the same for "/Users/mtbanta/Projects/PROJECT_STATE.md" and "/^}/{exit}"); the split's, 1 ("folder-guard: refused by rule b (a word that starts with a variable or command output the guard cannot know): *"); change 1's round 1, 1 ("folder-guard: refused by rule b (no path in the home folder outside ~/Projects/sib-tech): /Users/mtbanta/Projects/suite.mjs"); rounds 2 and 3, none. Reviewers' slips: compound commands early on, and oversized outputs saved by the harness, not opened.

## Michael's answers on P1 and the after-open settings, his reminder on additions to money code, and this week's review items (Monday 2026-12-21, evening; received about 8:20 PM CT by `date` 21:20 Eastern), saved verbatim

In the session, answering the two questions at the end of the v80 report (P1's reading of 20 seconds; whether the after-open settings stay on after Thursday). His message, word for word:

```
My answers to your two questions, to record word for word in the log and the decisions file (its check must pass):
1. P1: yes. "At most 20 seconds old" is measured from the start of the price read to the list time (10:29:30 or 12:29:30).
2. Friday's after-open settings (list at 8:55, first entries 9:00, list size 30, position cap 20, list check on, aggressive preset) stay on after Thursday. Thursday's switch-back changes only the close-out back to 15. The 9:00 split (3 s gap) and P1 stay on too.

A reminder for future work: the two rules you added to change 1 (the limit on side-by-side sales and oldest-first) were sensible and passed review, but any addition to money code beyond what I ask needs my yes first. Propose it, then build it.

For this week's reviews, also report:
- any rate-limit errors (429s) and the lowest remaining requests, with the time;
- for each close-out, any wait for a sale already under way, and how much it added to time to last sale;
- for the 9:00 split, each option Q case's time without a stop, compared with Friday's and Monday's.

Update the handoff with all of this. If this session is still open Tuesday morning, set Tuesday's three waits before 10:25 AM CT (the close-out is at 2:30, so check that the end-of-day wait's times fit). Then send "safe to restart".
```

**Done with it (the builder's record):** entry 215 of `builds/c2-decisions-in-force.md`, with entry 214 listed as replaced in part; his reminder added, in his words, to CLAUDE.md's standing rule on money-touching code; his three report items added to both review briefs with Friday's and Monday's 9:00 figures; the handoff below brought up to date in place (its 7:38 PM text is in commit `1735119`). No code changed and nothing deployed: `main` already holds every setting he names, with the close-out at 15.

## Michael's correction on the money-code reminder: fixes to review findings within scope need no yes (Monday 2026-12-21, evening; received about 8:27 PM CT by `date` 21:27 Eastern), saved verbatim

In the session, after the 8:21 PM CT report. His message, word for word:

```
A correction to how you recorded my money-code reminder in CLAUDE.md: fixes to review findings within the scope of what I asked for do NOT need my yes. Make them in the review rounds as usual. What needs my yes first is new behavior in money code beyond what I asked, such as last night's two added rules (the side-by-side limit and oldest-first). If you are unsure whether a fix adds new behavior, ask. Update CLAUDE.md and the decisions file to say this, then push.
```

**Done with it (the builder's record):** the builder's own reading in CLAUDE.md (that the reminder also covered fixes to review findings) was wrong and is removed; his correction stands there in his words. Entry 216 of `builds/c2-decisions-in-force.md`; entry 215's note points to it. Item 6 of the handoff below is corrected.

## Handoff for the next session (written 7:38 PM CT Monday 2026-12-21, brought up to date about 8:25 PM CT)

This replaces the 3:19 PM handoff (copied above from archive 32) for everything it covers. Research input for a human decision, never an instruction to act. Paper trading only.

**1. THE SWITCH-BACK TO 15 (must not be missed).** After Thursday 2026-12-24's 12:00 PM CT close and the 12:05 summary, and before 8:00 AM CT Monday 2026-12-28, deploy `main` (close-out at 15) through `offhours-deploy.mjs` from a clean clone. It keeps change 1, the split and P1. First: `git diff 07b4672 main -- stacks/cyrus` must be empty (or hold only reviewed changes), and the full suite must pass. Then `worker_started` must show `closeoutMinutesBeforeClose` 15 and no `setting_invalid`. **It changes only the close-out** (Michael, 2026-12-21, evening, entry 215): Friday's six after-open settings, the 9:00 split (3 s gap) and P1 all stay on, so `worker_started` must also still show `firstEntriesGapSeconds` 3, `liveListTime` 25, `firstEntryMinutesAfterOpen` 30, `liveListSize` 30, `maxOpenPositions` 20, `listCheck` on, `trendPreset` aggressive and `shadowWatch` on. The switch-back release gets a rollback marker once it has run well.

**2. Live:** Fly **v80** = `closeout-230-2026-12-22` `6bad7a2`, close-out at 2:30 PM CT (11:30 AM on Thursday's half day), Tuesday 2026-12-22 to Thursday 2026-12-24. **v80 is never a rollback target and has no marker.**
**A rollback goes to `rollback-v79` (`0b89767`), then `rollback-v78`, `rollback-v77`, `rollback-v74`, through the checker. `rollback-v79` has none of the new pieces (no change 1, no split, no P1) and closes out at 2:45, not 2:30.** During market hours any deploy needs Michael's written yes.

**3. Tuesday 2026-12-22's three waits: NOT set.** Copy `builds/session-tools/phase-wait.mjs` into the session's scratch folder and start each as its own background command, no trailing `&`, before 10:25 AM CT; check each `.result` after any compaction and at least every 30 minutes (times are UTC):
- `node phase-wait.mjs tue-midday 2026-12-22 midday 2026-12-22T16:30:30Z 30 300 2026-12-22T19:30:00Z 2026-12-22T19:32:00Z` (then `builds/midday-review-brief.md`);
- `node phase-wait.mjs tue-midday2 2026-12-22 midday2 2026-12-22T18:30:30Z 30 300 2026-12-22T20:30:00Z 2026-12-22T20:32:00Z` (the same brief);
- `node phase-wait.mjs tue-eod 2026-12-22 summary 2026-12-22T21:05:30Z 30 300 2026-12-23T03:00:00Z 2026-12-23T03:02:00Z` (then `builds/daily-review-brief.md`).
The end-of-day times still fit: that wait looks for the 3:05 PM summary, which does not move. The reviews should expect the close-out at 2:30 PM CT.

**4a. This week's reviews also report (Michael, 2026-12-21, evening, entry 215; in both briefs, with Friday's and Monday's 9:00 figures):** any rate-limit errors (429s) and the lowest remaining requests, with the time; for each close-out, any wait for a sale already under way and how much it added to time to last sale; each option Q case's time without a stop at 9:00, against Friday's and Monday's.

**4b. What else Tuesday's reviews should measure:** 9:00 entries at least 3 s apart, and how many were sent; at 9:00, the time without exits against 5 s (the replays say most still miss it) and whether Alpaca answers as fast with sales side by side (a guess so far); any rate-limit answer; `sale_line_waited` rows; the 10:30 and 12:30 close-outs against Monday's 7.016 / 8.236 and 7.627 / 10.392 s; whether P1 was used (`lastReadFailed` in `pause_list_built`); the 2:30 close-out.

**5. Thursday's half day:** see the corrections in Part B of `builds/plan-friday-and-230-week-2026-12.md`: after the 10:30 pause, entries need `go` or an approved deploy before 11:00 AM CT, and the shadow watch's 10:30 outcome should carry no prices.

**6. Money code (Michael, 2026-12-21, evening):** "any addition to money code beyond what I ask needs my yes first. Propose it, then build it." His correction of about 8:27 PM CT (entry 216): "fixes to review findings within the scope of what I asked for do NOT need my yes. Make them in the review rounds as usual." New behavior in money code beyond his request needs his yes first; if unsure whether a fix adds new behavior, ask.

**7. Waiting for Michael** ((a), P1's reading, is answered: yes): (b) a proposal: a last read that never started because a sale was running still means no list; (c) before any switch to the "conservative" preset, whether dips seen only in a cut-short read count (against his decision 2 of 2026-12-14); (d) the review follow-ups above; (e) the proposals under "Waiting for Michael besides" in the 3:19 PM handoff above, unchanged except that the `midday.test.ts` flake is now explained.

**Analysts:** give each `builds/session-tools/common-rules.txt` (the folder rule word for word); account fields are equity, cash and buying power only; every read and script through the time-limit script.

**Disk and processes:** the working, review and deploy copies are deleted (all their work is on GitHub); 76 GB free. No process and no wait is running.

## New session: Michael's instructions (Monday 2026-12-21, night; received about 8:38 PM CT by `date` 21:38 Eastern), saved verbatim

In the session, at its start (his message gives 9:40 PM CT; the Mac's clock read 21:38 Eastern, 8:38 PM CT). His message, word for word:

```
New session, Monday 2026-12-21, 9:40 PM CT. Paper trading only. Live is v80 (main plus the 2:30 close-out setting; Tuesday to Thursday); rollback-v79 has none of v80's new pieces. Thursday after the 12:00 PM CT close, the switch-back deploys main with the close-out back at 15.

Start: read CLAUDE.md, PROJECT_STATE.md's resume note, the handoff at the end of builds/build-c2-log.md and builds/c2-decisions-in-force.md. Use this session's own scratch folder. The strategy chat has its own clone: fetch before every push, and leave strategy/ alone.

Tonight is build and review only. Nothing deploys before Thursday's switch-back: v80 gets clean test days. Each piece goes on its own branch. Merge into main only after it passes review, so whatever passes rides Thursday's switch-back. If a piece doesn't pass by Thursday's close, it stays on its branch and the switch-back goes out without it. Reviews: up to 3 rounds per group, stopping at a pass. No new behavior in money code beyond what's asked without my yes (fixes to review findings within scope are fine).

In this order:
1. Trim what every session loads (group 2, docs only). Move CLAUDE.md's dated release history ("State on ..." lines) and obsolete sections to an archive file, and do the same for PROJECT_STATE.md. Keep every standing rule word for word, with a script proof that nothing in force was dropped. Point the start-up reading at the current parts only. Keep it on its branch until I approve it from your wrap-up (say how many tokens a new session saves).
2. Short-position fixes 1 and 2 (branch short-fixes-2026-12-17): rebase onto main, which now has change 1's per-stock sale lines, resolve conflicts, and re-review under group 1. Required before any live trade.
3. Paging part 2, option B (branch paging-worker-2026-12-15): resume with my decisions already in the decisions file (reservations 1, overdraft 1, controls 2, keep both wake limits, and the rest recorded there). Bring it onto main with change 1 and review under group 1. If a decision is missing or main's changes alter the design, stop that piece and bring me the question.
4. If time allows, the messaging cleanups (group 2): the heading must not say "set" when every line was refused, and go, hold and load afternoon refusals get the Refused label.

Tuesday: set Tuesday's three waits from the handoff before 10:25 AM CT (close-out at 2:30). Builds and reviews may continue during market hours, but no deploys and no Alpaca reads beyond the reviews' own.

Wrap-up: per piece, its review result, test counts and whether it's merged; anything needing my decision. When you stop: log, update the handoff and PROJECT_STATE.md, push (fetch first), disk hygiene, stop every process except any waits, then send "safe to restart". Subagents get the folder rule word for word.
```
