**Header of split 39, added 2026-12-29, about 6:54 PM CT, at the wrap-up for a restart (Michael's standing archiving rule; the live log holds only open work and recent entries).** This file is the running C2 log; new entries go at its end.

- **Michael's decisions in force are in `builds/c2-decisions-in-force.md`,** each once, word for word, with its date and the archive and heading it came from, followed by the superseded and the spent ones. This log carries no copies of older decisions of Michael's.
- **The archives.** The whole log as committed at `946d3f8` is in `builds/build-c2-log-archive-39.md`, byte for byte after an index of its headings; every archive and what it holds is listed in `builds/build-c2-log-index.md`. "The C2 log" means this file and all its archives.
- **Kept here, as copies (byte for byte apart from the "(copy from archive 39) " prefix on each heading; originals stay in archive 39):** Tuesday 2026-12-29, the evening's second part: Michael's yes to the fill wait's extra time, its build and reviews, the release of v84 and the last handoff, which lists every open proposal.
- **Not kept here, in archive 39:** the evening's first part (the summary batch, v83, the fill-wait proposal, the closed "137" question, the handoff of 5:50 PM CT and the note on the refused push, since answered).

## (copy from archive 39) Michael's yes to the push and to the fill wait's extra time (Tuesday 2026-12-29, evening; received about 6:08 PM CT by `date` 19:08 Eastern), saved verbatim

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

## (copy from archive 39) The fill wait's extra time (entry 244): built, both groups PASS in round 2, merged (written 6:53 PM CT Tuesday 2026-12-29, from the clock)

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

## (copy from archive 39) The next release is live: v84 (written 6:53 PM CT Tuesday 2026-12-29, from the clock)

- **Deployed as v84** (entry 244, item 5): `main` at `3503d3b` (on GitHub first; "SECRET SCAN (push): clean"), exit 0 at 2026-12-30T00:49:14.244Z (6:49 PM CT Tuesday), through `offhours-deploy.mjs` (blob `4fbd02c12f64`) from a fresh clean clone, after its `--check-only` run passed: flat, no open orders, stop flag off, Wednesday approved. Type check clean, full suite 3,538 of 3,538 on that commit. Image `deployment-01MB26Q5C0SPAFTE22TQAN18N1`; Fly shows v84 complete and the machine started.
- **`rollback-v83`** was made and pushed first, at `d2a665c`. **Rollback order: `rollback-v83`, then `rollback-v82`, `rollback-v81`, `rollback-v79`, `rollback-v78`, `rollback-v77`, `rollback-v74`.** v83 never traded; `rollback-v82` is the newest that has.
- **Wednesday 2026-12-30's stored record is the same before and after** (hash `8974f8faa94f4fb3`): approved, position 250, loss 500, cap 1, trades 100; bracket 1/2, pair on, capped 0.20, trail uncapped.
- **`worker_started` (00:49:07.242Z) equals v83's settings,** all 16 compared (this build adds none); no `setting_invalid` row. Of the stored control values, only the Discord cursor and the start history changed, as at any start.

## (copy from archive 39) Handoff for the next session (written 6:53 PM CT Tuesday 2026-12-29, by `date` 19:53 Eastern)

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
