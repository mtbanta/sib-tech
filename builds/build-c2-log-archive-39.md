**Header of split 39, added 2026-12-29, about 6:54 PM CT, at the wrap-up for a restart (Michael's standing archiving rule).** This archive holds the whole C2 log as committed at `946d3f8` (the split 38 header and its copies from archive 38, then every section from "After the handoff: the wrap-up's push was refused; the documents are committed on this Mac only (written 5:52 PM CT Tuesday 2026-12-29, from the clock)" through "Handoff for the next session (written 6:53 PM CT Tuesday 2026-12-29, by `date` 19:53 Eastern)"), byte for byte after the index of its headings below. History; Michael's decisions still in force are in `builds/c2-decisions-in-force.md`. Proof: `node builds/session-tools/check-split39.mjs 946d3f8`.

- (copy from archive 38) New session: Michael's instructions (Tuesday 2026-12-29, evening; received about 5:23 PM CT by `date` 18:23 Eastern), saved verbatim
- (copy from archive 38) The summary batch (entry 243, item 1): group 2 PASS in round 1, merged (written 5:50 PM CT Tuesday 2026-12-29, from the clock)
- (copy from archive 38) The next release is live: v83 (written 5:50 PM CT Tuesday 2026-12-29, from the clock)
- (copy from archive 38) The fill-wait replay: a proposal, nothing built (written 5:50 PM CT Tuesday 2026-12-29, from the clock)
- (copy from archive 38) The "137" question: closed (Michael, entry 243, item 4)
- (copy from archive 38) Handoff for the next session (written 5:50 PM CT Tuesday 2026-12-29, by `date` 18:50 Eastern)
- After the handoff: the wrap-up's push was refused; the documents are committed on this Mac only (written 5:52 PM CT Tuesday 2026-12-29, from the clock)
- Michael's yes to the push and to the fill wait's extra time (Tuesday 2026-12-29, evening; received about 6:08 PM CT by `date` 19:08 Eastern), saved verbatim
- The fill wait's extra time (entry 244): built, both groups PASS in round 2, merged (written 6:53 PM CT Tuesday 2026-12-29, from the clock)
- The next release is live: v84 (written 6:53 PM CT Tuesday 2026-12-29, from the clock)
- Handoff for the next session (written 6:53 PM CT Tuesday 2026-12-29, by `date` 19:53 Eastern)

**Header of split 38, added 2026-12-29, about 5:51 PM CT, at the wrap-up for a restart (Michael's standing archiving rule; the live log holds only open work and recent entries).** This file is the running C2 log; new entries go at its end.

- **Michael's decisions in force are in `builds/c2-decisions-in-force.md`,** each once, word for word, with its date and the archive and heading it came from, followed by the superseded and the spent ones. This log carries no copies of older decisions of Michael's.
- **The archives.** The whole log as committed at `9dd01d9` is in `builds/build-c2-log-archive-38.md`, byte for byte after an index of its headings; every archive and what it holds is listed in `builds/build-c2-log-index.md`. "The C2 log" means this file and all its archives.
- **Kept here, as copies (byte for byte apart from the "(copy from archive 38) " prefix on each heading; originals stay in archive 38):** Tuesday 2026-12-29 evening: Michael's instructions, the summary batch, the release of v83, the fill-wait proposal, the closed "137" question and the last handoff, which lists every open proposal.
- **Not kept here, in archive 38:** Tuesday 2026-12-29's end-of-day review, Michael's instructions for that day's reviews and the handoff of 4:38 PM CT.

## (copy from archive 38) New session: Michael's instructions (Tuesday 2026-12-29, evening; received about 5:23 PM CT by `date` 18:23 Eastern), saved verbatim

> New session, Tuesday 2026-12-29, evening. Paper trading only. Live is v82. The market is closed, and Wednesday's limits and settings have been sent in Discord.
>
> Read CLAUDE.md, PROJECT_STATE.md's resume note, builds/c2-decisions-index.md, and in builds/build-c2-log.md the last handoff and Tuesday's end-of-day review. Before building, reviewing or deploying, read the full decisions entries for the areas the work touches. Save this message word for word and record its decisions in the decisions file.
>
> 1. Build one batch on its own branch: group 2, records and wording only, no change to trading behavior.
> a. The daily summary's "lowest budget" shows the lowest figure from that day's trading session only, never a leftover from the previous evening's summary. It must stay correct if the worker restarts during the day.
> b. After the listed refusal reasons, the summary gives the number refused for other reasons, so the counts add up to the total.
> c. The summary's "Closed trades" line counts positions, not closing sales.
> d. The emergency close-out's record (emergency_closeout) is stored in the database.
> e. The part-fill alert has a bold headline with the detail below it in normal text, its content unchanged. The pause summary's "Next" line includes "(by 1:30 PM CT)", or the correct deadline if the day's differs.
> Up to three review rounds, stopping at a pass. The reviewer confirms that nothing in trading, orders or protection changes.
>
> 2. Deploy the batch if it passes: merge, run the full suite, push, then deploy through the off-hours checker from a clean copy before 8:00 AM CT Wednesday. First create the rollback-v82 marker at v82's deployed commit; it becomes the first rollback target. Check that Wednesday's stored limits and settings are the same before and after the deploy, and that the start row matches v82's settings. If the batch doesn't pass in time, don't deploy; v82 stays live.
>
> 3. While the reviews run, prepare a read-only proposal on the close-out's 3-second fill wait. Don't build it. Replay every close-out since 2026-12-14 from the stored rows and Alpaca's order history, including the 34 positions where the backup path started. Compare:
> - today's rule
> - the mid-day review's option: a sale that sold a piece in the last 1.6 s gets up to 2 more seconds in total before the cancel
> - the end-of-day review's option: a piece in the last 1 s, up to 1 more second
> - any simpler or better option you find
> For each, report:
> - how many sales our cancel would still cut off
> - worst and median time without a stop, time to last sale and time to confirmed flat
> - how many stuck sales would wait longer, and by how much
> - the effect on other positions waiting in the same close-out
> List the 9 positions that needed another sale one by one. Where it can't be known whether a sale would have finished, give the best and worst case, and mark what is measured and what is a guess. Also say which other sales use the same wait (flatten, the loss stop, the carried-position sale, the emergency close-out) and whether they should change, what limits the wait, the rough size of the build, and your recommendation. It is money code (group 1), so I decide before anything is built.
>
> 4. Close the "137" question. No further test is needed.
>
> 5. Wrap up for a restart: log, update the handoff and PROJECT_STATE.md, push (fetch first), disk hygiene, and stop every process you started. Don't start Wednesday's waits. Put their three exact commands at the top of the handoff (2026-12-30, a regular day), to be started before 10:25 AM CT by the next session. Note there that the close-out line in the copied review script leaves out shares sold by the backup path, so it must not be reused.
>
> Then send me one message: the deploy result with the release number, the replay's results in one table with your recommendation, anything that needs my decision, and "safe to clear".

**Builder's reading (not Michael's words):** the decisions are entry 243 of the decisions file. Items 1 and 2 answer the open group 2 proposals of the 4:38 PM CT handoff; item 3 asks for a proposal only, nothing is built from it before Michael decides; item 4 closes the "137" question; item 5 is one-time. The marker `rollback-v82` will point at `ea2b5ae`, v82's deployed commit.

## (copy from archive 38) The summary batch (entry 243, item 1): group 2 PASS in round 1, merged (written 5:50 PM CT Tuesday 2026-12-29, from the clock)

Paper trading only; research input for a human decision, never an instruction to act.

- **Built** on `summary-batch-2026-12-29` (`a98d998`), records and wording only: (a) the summary's "lowest budget in the session", kept apart from the worker's running figure and saved under `session_low:<date>`, so a restart does not lose it (a figure not yet saved is lost); (b) "other reasons: N" after the listed refusals; (c) "Closed trades" counts positions; (d) `emergency_closeout` is stored, tried at most 12 times, 30 s doubling to 5 minutes; (e) the part-fill alert's bold headline, and the deadline in the pause summary's "Next" line.
- **Checked on Tuesday's real data:** 67 positions (22 won, 44 lost, 1 even), profit unchanged, 6,298 refusals of which 171 for other reasons.
- **Review, round 1 (`build-reviewer`, on `a98d998` against `ae7f374`): PASS, no blocking finding.** No trading rule changes: entry admission, the request budget, sells, stops, close-outs, limits, arming and the stop flag are untouched, and no Alpaca request is added. 3,505 of 3,505 in its own run; 19 deliberate breaks, 17 caught at once.
- **Indirect effects it named, all bounded and none awaited:** a failed or slow save of the session figure counts as database trouble, like any other timed database call, so safety work already due may start from memory, or the missing-exit check may keep watching; the retried `emergency_closeout` rows can hold one database connection each during an outage.
- **Its notes, applied after the pass (`5ec568f`, a test and two briefs, no source change):** a test for a worker started more than 10 minutes after the close with the summary not posted (it fails without the code it guards); both review briefs now say what `lowestBudget` holds, that closed trades are positions, and how to count `emergency_closeout` rows. Not changed: if a write lands but its answer is lost, that row can be stored twice (same `date`, `try` and `loggedAt`).
- **Merged** into `main` at `d2a665c`; type check clean, full suite 3,506 of 3,506.

## (copy from archive 38) The next release is live: v83 (written 5:50 PM CT Tuesday 2026-12-29, from the clock)

- **Deployed as v83** (entry 243, item 2): `main` at `d2a665c` (on GitHub first; "SECRET SCAN (push): clean"), exit 0 at 23:49:01.908Z (5:49 PM CT), through `offhours-deploy.mjs` (blob `4fbd02c12f64`) from a fresh clean clone, after its `--check-only` run passed: flat, no open orders, stop flag off, Wednesday approved. Image `deployment-01MB2385NPPJ8DWF7TPCXSMCZ6`; Fly shows v83 complete and the machine started.
- **`rollback-v82`** was made and pushed first, at `ea2b5ae`. **Rollback order: `rollback-v82`, then `rollback-v81`, `rollback-v79`, `rollback-v78`, `rollback-v77`, `rollback-v74`.**
- **Wednesday 2026-12-30's stored record is the same before and after** (hash `8974f8faa94f4fb3`): approved, position 250, loss 500, cap 1, trades 100; bracket 1/2, pair on, capped 0.20, trail uncapped.
- **`worker_started` (23:48:55.092Z) equals v82's settings,** all 16 compared; no `setting_invalid` row. Of the stored control values, only the Discord cursor and the start history changed, as at any start. The first read after the deploy timed out on the builder's side; the second worked.

## (copy from archive 38) The fill-wait replay: a proposal, nothing built (written 5:50 PM CT Tuesday 2026-12-29, from the clock)

- Entry 243, item 3: `builds/c2-proposal-fill-wait-2026-12-29.md` (30 close-outs, 519 moves, 2026-12-14 to 2026-12-29). The replay of today's rule matches the stored record: 34 positions on the backup path, 25 finished on their own, 9 needed another sale (8 cut off by our cancel; RLAY's move got no answer).
- **Recommendation:** the mid-day review's option (a piece in the last 1.6 s, up to 2 more seconds in total), for the scheduled close-outs and the load window's only. It replaces the builder's earlier advice to count through Thursday. It needs Michael's yes, which would also cover raising the wake-up cap of entry 147 for those close-outs (600 plus 20 a move, to 1,000 plus 20).

## (copy from archive 38) The "137" question: closed (Michael, entry 243, item 4)

The figure was the lowest since the previous daily summary, so an evening's leftover could stand in the next day's line. v83's summary prints the session's own figure. No further test; the one listed in the 4:38 PM CT handoff is dropped.

## (copy from archive 38) Handoff for the next session (written 5:50 PM CT Tuesday 2026-12-29, by `date` 18:50 Eastern)

It replaces the handoff of 4:38 PM CT today. Paper trading only; research input for a human decision, never an instruction to act.

**1. WEDNESDAY 2026-12-30'S THREE WAITS: NOT STARTED. Start them before 10:25 AM CT Wednesday** (Michael's instruction). A regular day (8:30 AM to 3:00 PM CT, close-out 2:45 PM). Copy `builds/session-tools/phase-wait.mjs` into the session's own scratch folder, then start each as its own background command, no trailing `&`, with that folder's full path in place of SCRATCH (times are UTC):
- `node SCRATCH/phase-wait.mjs wed-midday 2026-12-30 midday 2026-12-30T16:30:30Z 30 300 2026-12-30T19:30:00Z 2026-12-30T19:32:00Z` (first look 10:30:30 AM CT; then `builds/midday-review-brief.md`);
- `node SCRATCH/phase-wait.mjs wed-midday2 2026-12-30 midday2 2026-12-30T18:30:30Z 30 300 2026-12-30T20:30:00Z 2026-12-30T20:32:00Z` (first look 12:30:30 PM CT; the same brief);
- `node SCRATCH/phase-wait.mjs wed-eod 2026-12-30 summary 2026-12-30T21:05:30Z 30 300 2026-12-31T03:00:00Z 2026-12-31T03:02:00Z` (first look 3:05:30 PM CT; then `builds/daily-review-brief.md`).

**2. Do not reuse the close-out line of the copied review script** (Monday's `analyze.mjs`): it leaves out shares sold by the backup path.

**3. Live: v83** (`main` at `d2a665c`), deployed 5:49 PM CT Tuesday; it has not traded yet. Rollback goes to `rollback-v82` (`ea2b5ae`, two days traded, the pass rule held on both), then `rollback-v81`, `rollback-v79`. In market hours any deploy or rollback needs Michael's written yes. Nothing waits to be merged or deployed.

**4. Wednesday is approved:** position 250, loss 500, cap 1, trades 100; bracket 1/2, pair on, capped 0.20, trail uncapped. Friday 2027-01-01 has no session.

**5. Waiting for Michael, nothing built:**
- **The close-out's fill wait** (money code, group 1): build the recommended option with the wake-up cap raised, or leave it at 3 s. The proposal is `builds/c2-proposal-fill-wait-2026-12-29.md`; its replay scripts were only in Tuesday evening's scratch folder.
- **Earlier, group 2:** Thursday 2026-12-24's half-day proposals (a line when the resume window ends; the summary saying when no entries were left after a `go`; pricing shadow outcomes on half days); the seven notes of the runbook's round 3.
- **Michael's own steps:** sending the questions to Alpaca and Anthropic (`builds/questions-to-alpaca-and-anthropic.md`). Test B is on hold until Alpaca answers.

**6. For Wednesday's reviews:** v83's first session. Check the summary's new lines against the rows: the session's lowest budget (saved under `session_low:2026-12-30`) against the lowest `reserveThisMinute.lowestRemaining` in the session; the refusals adding up; closed trades by position. Keep counting every position still filling when the 3-second wait ends, and whether the cancel stopped it.

**7. Guard refusals: 2,** neither worked around: a wrong path in the home folder (`/Users/mtbanta/builds/*.md`; rule b), and a background task's own output file (rule d; the builder's own scratch files were used instead). **Slips:** several compound one-line commands early in the session; one foreground `sleep 60`; the reviewer chained one `cd` command and ran a few short probes without the time-limit script.

**8. Disk and processes:** 73 GB free. This session's worktree, clone and review copy are deleted, and no process of it is left running. The logs were archived at this wrap-up (split 38 and PROJECT_STATE split 32), so the next session need not split them at its start.

## After the handoff: the wrap-up's push was refused; the documents are committed on this Mac only (written 5:52 PM CT Tuesday 2026-12-29, from the clock)

Paper trading only; research input for a human decision, never an instruction to act.

- **NOT PUSHED.** The auto-mode check refused `git push origin main` for the wrap-up's documents (its reason: "Sensitive Information Leakage"). The builder stopped, as CLAUDE.md says, and told Michael. Everything after `d2a665c` on `main` is on this Mac only: this session's log, handoff, state line, entry 243's note and the archive split, documents and two check scripts, no worker code. v83's commit `d2a665c` and `rollback-v82` are on GitHub.
- **Looked at before stopping:** the commit secret scans were clean, and the builder found no key, email address or account number in the changes. What the check objected to is not known.
- **Next session:** push only after Michael has answered on it; fetch first, and require "SECRET SCAN (push): clean".
- **Guard refusals: 3, not 2** (this corrects point 7 of the handoff above): the third was a read-only `find` with `-exec` in the scratch folder (rule e). It was not worked around.
- **One more slip:** a listing of every running process on the Mac was printed, to look for leftovers; a narrower search then found none of this session's.

## Michael's yes to the push and to the fill wait's extra time (Tuesday 2026-12-29, evening; received about 6:08 PM CT by `date` 19:08 Eastern), saved verbatim

> Tuesday 2026-12-29, evening. Paper trading only. Live is v83, which has not traded yet. The market is closed and Wednesday is approved.
>
> If this is a new session, read CLAUDE.md, PROJECT_STATE.md's resume note, builds/c2-decisions-index.md, and in builds/build-c2-log.md the last handoff and the section after it. In any case, read builds/c2-proposal-fill-wait-2026-12-29.md in full and every full decisions entry for "money code", "reviews" and "deploys" before building. Save this message word for word and record its decisions in the decisions file.
>
> 1. Push: yes, push the three document commits on main (9dd01d9, a3a9964, 27a51e0) to GitHub. Fetch first and require "SECRET SCAN (push): clean". If the push is refused again, don't work around it: tell me the exact refusal and carry on with the build. Don't deploy until the commit you would deploy is on GitHub.
>
> 2. Fill wait: yes, build your recommended option tonight, on its own branch. Group 1 for the code, group 2 for the new row and the review briefs.
> - The rule: when the 3-second fill wait ends, keep waiting only while at least one unfinished sale has sold a piece in the last 1.6 seconds. Never wait more than 5 seconds after the last move was sent. End at once when everything has sold, or when no unfinished sale has sold a piece in the last 1.6 seconds.
> - Where: only the scheduled close-outs (10:30, 12:30 and the regular one, half days included) and the afternoon load window's close-out. `flatten`, the daily loss stop, the emergency close-out and the carried-position sale keep today's 3 seconds. If a scheduled close-out's retries use the same wait, they also keep today's 3 seconds.
> - The wake-up cap for those close-outs only goes from 600 plus 20 a move to 1,000 plus 20 a move. Everywhere else it stays as it is.
> - Unchanged: the loss stop still ends the wait at once, no request is sent during the wait, and without live updates today's rule applies.
> - Leave the shared 3-second constant and everything calculated from it as they are (R1's limits included), unless the review shows one must follow the longer wait. If so, tell me what changed and why.
> - One stored row says when extra time was used: which close-out, how long, which stocks held it, and how it ended (all sold, no recent piece, the 5-second limit, the wake-up cap, or a sale that goes first).
> - Nothing else new in money code. Fixes to review findings within this scope don't need my yes; anything beyond it does.
>
> 3. Tests on the simulator must include at least:
> - a sale that finishes in the extra time, so no cancel goes out
> - a sale that sells a piece and then stalls
> - one slow sale beside stocks that have not started selling, whose stops stay on
> - pieces just inside and just outside 1.6 seconds
> - the 5-second limit with pieces still arriving
> - the loss stop firing during the extra time
> - live updates lost before and during the extra time
> - a burst of updates against the new cap
> - each excluded sale still using 3 seconds
> Also rebuild the DVN and WULF cases from Tuesday and show what the new rule does with each.
>
> 4. Review: up to three rounds per group, stopping at a pass. Use the time you have tonight, but don't rush a pass.
>
> 5. Deploy if both groups pass: merge, full suite and type check, push, then deploy through the off-hours checker from a clean copy before 8:00 AM CT Wednesday. First create rollback-v83 at v83's deployed commit (d2a665c); it becomes the first rollback target, then rollback-v82. Wednesday's stored limits and settings must be the same before and after, and the start row must match v83's settings apart from anything this build adds. If it doesn't pass in time, don't deploy: v83 trades Wednesday, and this ships Wednesday after the close.
>
> 6. Reviews from Wednesday: for every close-out, report whether extra time was used, how much, which stocks held it and how it ended, and whether our cancel still stopped a sale that was filling. List any sale that stalled during the extra time, with its time without a stop.
>
> 7. Wrap up for a restart: log, update the handoff and PROJECT_STATE.md, push (fetch first), disk hygiene, and stop every process you started. Don't start Wednesday's waits. Keep their three exact commands at the top of the handoff, to be started before 10:25 AM CT by the next session.
>
> Then send me one message: whether the push worked, each group's verdict, the deploy result with the release number, what the new rule did with DVN and WULF, anything that needs my decision, and "safe to clear".

**Builder's reading (not Michael's words):** the decisions are entry 244 of the decisions file. Item 1 was done at once: the three commits are on GitHub (`d2a665c..27a51e0`, "SECRET SCAN (push): clean (3 commits, 19 file versions, 16 local secret values checked)"), so the "NOT PUSHED" section above no longer holds. Items 5 and 7 are one-time; the rest stays in force.

## The fill wait's extra time (entry 244): built, both groups PASS in round 2, merged (written 6:53 PM CT Tuesday 2026-12-29, from the clock)

Paper trading only; research input for a human decision, never an instruction to act.

- **Built** on `fill-wait-extra-2026-12-29` (`691c8c4`, then `d0b4a61`). In `sells.ts` a second loop, `extraFillWait`, after the untouched 3 s loop; the worker gives it only to the first try of the regular close-out, both mid-day ones and the afternoon load window's. A move holds the wait only while it is open, partly sold, and its latest piece was heard under 1.6 s ago on the worker's clock. **What bounds it:** 5 s after the last move was sent, and one count of turns over both loops (1,000 plus 20 a move, plus 2 a move with R1). It looks at least every 100 ms and sends no request. One stored row a use, `fill_wait_extra`.
- **The shared 3 s constant and R1's limits did not change,** and the review found nothing that must follow the longer wait. R1 is not asked in the extra time.
- **Correction to the proposal, for Michael:** its line that the loss stop ends the wait "as today" is wrong. A close-out never gives way to the loss stop (`yieldToPriority` is set only for one-position sales), so a loss stop that fires in the first 3 s waits behind the close-out, before this build and after it. The extra time does end for it, within about 100 ms. Changing the first 3 s is new money-code behavior: his yes first. Group 1 confirmed the finding.
- **A sixth ending was added,** "live updates lost": none of his five would be true then.
- **DVN and WULF rebuilt** from Tuesday's fill times (in the test file). DVN (10:30, 1 of 5 left; 5.05 s without a stop that day): best case all sold with no cancel, 2.38 s; worst case the cancel goes 1.06 s later, about 6.11 s. WULF (12:30, 5 of 23 left; 5.47 s): 2.71 s, or 0.97 s later, about 6.45 s. Best means the rest sells as that day's cancel took effect; worst means no further piece. Which would have happened cannot be known.
- **Review, round 1 (on `691c8c4`): CHANGES REQUIRED from both.** Group 1: no wrong order behavior; two deliberate breaks no test caught (a move cancelled in the extra time; the afternoon close-out's retry). Group 2: the briefs' rule for a stalled sale missed one that stopped early and named one still selling. Fixed: two tests, the wording, and the failure note's log call guarded.
- **Review, round 2 (on `d0b4a61`): PASS from both.** Group 1: 3,538 of 3,538; 49 breaks, 42 caught, none of the other 7 can change an order or the wait's end; 400 random sales identical to the old code with the option off, 400 of 400 matching its own calculation of the rule with it on (round 1's code; the source change since is the one guard).
- **After the pass** (this commit; no source change): the test of a log that throws now fails every such log call, as group 1 proposed; two brief wordings group 2 proposed.
- **Known and left as it is:** the first try after a worker restart counts as a first try and gets the extra time again; a regular first try that starts in the last seconds before the close can sell up to 2 s later.

## The next release is live: v84 (written 6:53 PM CT Tuesday 2026-12-29, from the clock)

- **Deployed as v84** (entry 244, item 5): `main` at `3503d3b` (on GitHub first; "SECRET SCAN (push): clean"), exit 0 at 2026-12-30T00:49:14.244Z (6:49 PM CT Tuesday), through `offhours-deploy.mjs` (blob `4fbd02c12f64`) from a fresh clean clone, after its `--check-only` run passed: flat, no open orders, stop flag off, Wednesday approved. Type check clean, full suite 3,538 of 3,538 on that commit. Image `deployment-01MB26Q5C0SPAFTE22TQAN18N1`; Fly shows v84 complete and the machine started.
- **`rollback-v83`** was made and pushed first, at `d2a665c`. **Rollback order: `rollback-v83`, then `rollback-v82`, `rollback-v81`, `rollback-v79`, `rollback-v78`, `rollback-v77`, `rollback-v74`.** v83 never traded; `rollback-v82` is the newest that has.
- **Wednesday 2026-12-30's stored record is the same before and after** (hash `8974f8faa94f4fb3`): approved, position 250, loss 500, cap 1, trades 100; bracket 1/2, pair on, capped 0.20, trail uncapped.
- **`worker_started` (00:49:07.242Z) equals v83's settings,** all 16 compared (this build adds none); no `setting_invalid` row. Of the stored control values, only the Discord cursor and the start history changed, as at any start.

## Handoff for the next session (written 6:53 PM CT Tuesday 2026-12-29, by `date` 19:53 Eastern)

It replaces the handoff of 5:50 PM CT today. Paper trading only; research input for a human decision, never an instruction to act.

**1. WEDNESDAY 2026-12-30'S THREE WAITS: NOT STARTED. Start them before 10:25 AM CT Wednesday** (Michael's instruction). A regular day (8:30 AM to 3:00 PM CT, close-out 2:45 PM). Copy `builds/session-tools/phase-wait.mjs` into the session's own scratch folder, then start each as its own background command, no trailing `&`, with that folder's full path in place of SCRATCH (times are UTC):
- `node SCRATCH/phase-wait.mjs wed-midday 2026-12-30 midday 2026-12-30T16:30:30Z 30 300 2026-12-30T19:30:00Z 2026-12-30T19:32:00Z` (first look 10:30:30 AM CT; then `builds/midday-review-brief.md`);
- `node SCRATCH/phase-wait.mjs wed-midday2 2026-12-30 midday2 2026-12-30T18:30:30Z 30 300 2026-12-30T20:30:00Z 2026-12-30T20:32:00Z` (first look 12:30:30 PM CT; the same brief);
- `node SCRATCH/phase-wait.mjs wed-eod 2026-12-30 summary 2026-12-30T21:05:30Z 30 300 2026-12-31T03:00:00Z 2026-12-31T03:02:00Z` (first look 3:05:30 PM CT; then `builds/daily-review-brief.md`).

**2. Do not reuse the close-out line of the copied review script** (Monday's `analyze.mjs`): it leaves out shares sold by the backup path.

**3. Live: v84** (`main` at `3503d3b`), deployed 6:49 PM CT Tuesday; neither it nor v83 has traded yet. Rollback goes to `rollback-v83` (`d2a665c`), then `rollback-v82` (`ea2b5ae`, two days traded, the pass rule held on both), then `rollback-v81`. In market hours any deploy or rollback needs Michael's written yes. Nothing waits to be merged or deployed.

**4. Wednesday is approved:** position 250, loss 500, cap 1, trades 100; bracket 1/2, pair on, capped 0.20, trail uncapped. Friday 2027-01-01 has no session.

**5. Waiting for Michael, nothing built:**
- **The loss stop during a close-out's first 3 s** (money code, group 1): it waits behind the close-out today, up to 3 s and then that close-out's own sale. Leave it, or have it end the wait.
- **Earlier, group 2:** Thursday 2026-12-24's half-day proposals (a line when the resume window ends; the summary saying when no entries were left after a `go`; pricing shadow outcomes on half days); the seven notes of the runbook's round 3.
- **Michael's own steps:** sending the questions to Alpaca and Anthropic (`builds/questions-to-alpaca-and-anthropic.md`). Test B is on hold until Alpaca answers.

**6. For Wednesday's reviews (the first session of v83's and v84's changes):**
- **Entry 244, item 6, for every close-out:** whether extra time was used, how much, which stocks held it and how it ended (the `fill_wait_extra` row), whether our cancel still stopped a sale that was filling, and every sale that stalled in the extra time with its time without a stop. Both briefs say how.
- **v83's summary lines against the rows:** the session's lowest budget (`session_low:2026-12-30`) against the lowest `reserveThisMinute.lowestRemaining` in the session; the refusals adding up; closed trades by position.

**7. Guard refusals this evening: 3,** none worked around (listed in the sections above, in archive 39); none since. **Slips since the 5:52 PM CT entry:** the reviewers' own (a `cd` chain and a compound first command, some large outputs and small scripts without the time-limit script, one mistyped search; group 1 ran the full suite three times in round 1, once on a copy that could not work). No file outside the allowed folders was opened.

**8. Disk and processes:** 73 GB free. This session's worktrees, clones, review and test copies are deleted, its branch is merged and deleted, and no process of it is left running. The logs were archived at this wrap-up (split 39 and PROJECT_STATE split 33), so the next session need not split them at its start.
