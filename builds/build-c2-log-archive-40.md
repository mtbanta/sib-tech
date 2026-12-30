**Header of split 40, added 2026-12-30, about 5:32 PM CT, at the wrap-up for a restart (Michael's standing archiving rule).** This archive holds the whole C2 log as committed at `c637756` (the split 39 header and its copies from archive 39, then every section from "New session: Michael's instructions (Wednesday 2026-12-30, about 2:15 PM CT), saved as far as they were received" through "Handoff for the next session (written 5:31 PM CT Wednesday 2026-12-30, from the clock)"), byte for byte after the index of its headings below. History; Michael's decisions still in force are in `builds/c2-decisions-in-force.md`. Proof: `node builds/session-tools/check-split40.mjs c637756`.

- (copy from archive 39) Michael's yes to the push and to the fill wait's extra time (Tuesday 2026-12-29, evening; received about 6:08 PM CT by `date` 19:08 Eastern), saved verbatim
- (copy from archive 39) The fill wait's extra time (entry 244): built, both groups PASS in round 2, merged (written 6:53 PM CT Tuesday 2026-12-29, from the clock)
- (copy from archive 39) The next release is live: v84 (written 6:53 PM CT Tuesday 2026-12-29, from the clock)
- (copy from archive 39) Handoff for the next session (written 6:53 PM CT Tuesday 2026-12-29, by `date` 19:53 Eastern)
- New session: Michael's instructions (Wednesday 2026-12-30, about 2:15 PM CT), saved as far as they were received
- Wednesday 2026-12-30 10:30 review, v84 (written about 2:30 PM CT, from the clock)
  - Verdict: PASS. The pass rule holds for session 1 and the 10:30 close-out.
  - A. The 10:30 close-out: the quickest of the three days
  - B. The fill wait's extra time (entry 244, item 6)
  - C. Option Q: two cases, 2.41 s and 2.34 s without a stop
  - D. The outage fix, side by side, P1
  - E. Names, entries and refusals
  - F. Also counted
  - Findings and proposal
- Wednesday 2026-12-30 12:30 review, v84, and the missing list (written about 2:30 PM CT, from the clock)
  - Verdict: PASS for session 2 and the 12:30 close-out. No list for session 3, because `go` came after the price window had opened.
  - A. The 12:30 close-out
  - B. The fill wait's extra time: its first live use, and it worked as designed
  - C. Option Q, the outage fix, side by side, P1
  - D. Names, entries and refusals
  - E. Why there was no 12:30 list
  - Proposal (not built)
  - Method, gaps and slips (both reviews)
- Wednesday 2026-12-30 end-of-day review, v84's first day (written about 3:12 PM CT, from the clock)
  - Verdict: PASS for the whole day. Session 3 did not trade, because it had no list.
  - The afternoon and the 2:45 close-out
  - The whole day
  - The daily summary against the account: it matches to the cent
  - Other counts
  - Thursday 2026-12-31: not approved yet
  - Proposals (none built)
  - Method, gaps and slips
  - Addendum to the end-of-day review, with one correction (Wednesday 2026-12-30, after the first commit)
- Handoff for the next session (written about 3:12 PM CT Wednesday 2026-12-30, from the clock)
- New session: Michael's instructions (Wednesday 2026-12-30, evening; received about 4:25 PM CT by `date` 17:25 Eastern), saved verbatim
  - The builder's reading of it (not Michael's words; written 4:31 PM CT, by `date` 17:31 Eastern)
- The 12:30 list with a late `go`, and the missing-list alert (entry 245, items 1 to 3): built on `list-reads-during-pause-2026-12-30` (written 4:49 PM CT Wednesday 2026-12-30, by `date` 17:49 Eastern)
- The 500-dollar check (entry 245, item 6): nothing assumes 250 (read only; written 4:49 PM CT Wednesday 2026-12-30, by `date` 17:49 Eastern)
- Entry 245's build: group 1 PASS in round 1, group 2 PASS in round 2, merged on this Mac; the push was refused, so not deployed (written 5:12 PM CT Wednesday 2026-12-30, by `date` 18:12 Eastern)
- Handoff for the next session (written 5:12 PM CT Wednesday 2026-12-30, by `date` 18:12 Eastern)
- Michael's yes to the pushes and the deploy, and his two decisions (Wednesday 2026-12-30, evening; received about 5:27 PM CT by `date` 18:27 Eastern), saved verbatim
- The next release is live: v85 (written 5:31 PM CT Wednesday 2026-12-30, from the clock)
- Handoff for the next session (written 5:31 PM CT Wednesday 2026-12-30, from the clock)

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

## New session: Michael's instructions (Wednesday 2026-12-30, about 2:15 PM CT), saved as far as they were received

The message was cut off in its last line. Items 1, 2, 4 and 5 are his words. Item 3's sub-questions reached this entry only in shortened form (the session was summarized before it was saved), so they are the builder's summary, marked so.

> Wednesday 2026-12-30. Paper trading only. Live is v84, in its first session (v83 never traded). Sessions 1 and 2 traded. Session 3 did not, because no live list was built at the 12:30 pause. No waits were set today, so the 10:30 and 12:30 reviews are not done.
>
> Read CLAUDE.md, PROJECT_STATE.md's resume note, builds/c2-decisions-index.md and the last handoff in builds/build-c2-log.md. Before the reviews, read the full decisions entries for "reviews", and entries 168, 169 and 244.
>
> 1. First, set the end-of-day wait. The two mid-day waits are not needed. Copy builds/session-tools/phase-wait.mjs into your scratch folder, then start this as its own background command, no trailing `&`, with that folder's full path in place of SCRATCH: node SCRATCH/phase-wait.mjs wed-eod 2026-12-30 summary 2026-12-30T21:05:30Z 30 300 2026-12-31T03:00:00Z 2026-12-31T03:02:00Z. Confirm it is running, and check its log or .result file after any compaction and at least every 30 minutes.
>
> 2. Check that the 10:30 and 12:30 close-outs both finished flat and that nothing is held or open now. If anything is, tell me at once.
>
> 3. Next, find out why there was no list at 12:30, and send me the answer in a short message before the reviews:

(Builder's summary of item 3's sub-questions: none qualified or a failure, with the stored reason; if none qualified, the skip counts, the market's move and the near names; if a read failed, which one, how many reads were good, the age of the last good one, and whether P1 was used or why not; what Discord said, what happened to any `go`, and whether that was as designed; whether anything in v83 or v84 could have caused it.)

> 4. Run the two mid-day reviews, in this order, per builds/midday-review-brief.md: 10:30 (session 1 and its close-out); 12:30 (session 2 and its close-out, plus the missing list).
>
> 5. In both, also report:
> - The close-out's time without a stop (worst and median), leftovers, market sales below the stop, time to last sale and time to confirmed flat, beside Monday's and Tuesday's.
> - The fill wait's extra time, per item 6 of entry 244: whether it was used, how long, which stocks held it and how it ended, whether our cancel still stopped a sale that was filling, and any sale that stalled, with its time without a stop. If it was not used, say whether any sale was still filling at 3 seconds.
> - Every option Q case, with its time without a stop and how much was Alpaca's answers.
> - Whether the outage fix's four rows appeared, whether two stocks sold side by side, and whether P1 was used.
> - Names qualified and listed, entries sent and

(Cut off there. The reviews cover the usual rest: entries sent and filled, refusals, rate limits.)

**Builder's reading:** one-time instructions; no new decision, so nothing is added to the decisions file. **Done before the reviews (about 2:20 PM CT):** both close-outs finished flat (stored 10:30:04.118 and 12:30:04.863 CT); Alpaca showed 0 positions and 0 open orders; the answer on the missing list was sent.

## Wednesday 2026-12-30 10:30 review, v84 (written about 2:30 PM CT, from the clock)

Paper trading only; research input for a human decision, never an instruction to act. Computed by the session itself, not by a separate analyst, from the stored rows, Alpaca's orders and fills, Discord and Fly's figures. Read only: no code or setting was changed. Figures are measured unless marked "inferred" or "estimate". All times are Central.

### Verdict: PASS. The pass rule holds for session 1 and the 10:30 close-out.

| The rule | Session 1 and its close-out | Tuesday | Monday |
|---|---|---|---|
| Highest accepted orders | 12 in a clock minute (9:00), **16 in the busiest 60 s** (limit 100) | 11 / 17 | 12 / 18 |
| Rate-limit errors (429s) | **0** | 0 | 0 |
| Lowest requests remaining (reserve 80) | **163**, at 9:00 and again in the close-out's minute | 186 trading, 157 close-out | 185 / 181 |
| Safety sale delayed by the stack's own steps over 5 s | none | none | none |
| Flat | yes, 10:30:04.1 | yes, 10:30:07.4 | yes, 10:30:08.4 |

Result before fees: -21.80 dollars (Tuesday -27.31, Monday -3.54). The strategy is a placeholder, so this says nothing about the release.

### A. The 10:30 close-out: the quickest of the three days

| | Wed 30 | Tue 29 | Mon 28 |
|---|---|---|---|
| Positions / shares | 20 / 70 | 20 / 43 | 20 / 67 |
| 1. Without a stop: worst / median / total | **AAL 1.898 s / 0 / 6.59 s** | DVN 5.052 / 0 / 11.87 | CMCSA 1.745 / 0 / 8.36 |
| 2. Leftovers at the end of the fill wait | **none** | 2 (DVN 1, INTC 1) | none |
| 3. Market sales below the stop | **none (0 shares, 0 dollars)** | none | none |
| 4. Time to last sale | **3.548 s (NTSK)** | 7.177 (DVN) | 5.493 (SNDK) |
| 5. Time to confirmed flat | **4.101 s** | 7.442 | 8.393 |
| Moves sent / refused / on the backup path | 20 / 0 / 0 | 20 / 0 / 2 | 20 / 0 / 0 |

Lines 4 and 5 start on the worker's clock; line 4 ends on Alpaca's. The gap between the clocks is not measured.

- **Without a stop, each position:** AAL 1.898, DAL 1.434, UAL 1.359, NTSK 1.341, HPE 0.560 s. The other 15 sold in one piece (0 s). Alpaca cancelled the stop on all 20, 1 to 2 ms after the first piece.
- **Moves:** all sent within 0.44 s, at most 4 at once, none refused. Fill time 0.40 s fastest, 0.92 median, 2.62 slowest. No fill below its limit. Each stock's fills net to zero.
- **ABT's exit pair was moved here** (the case entry 99 keeps in the reviews): accepted, sold whole in 1.143 s, its stop cancelled by Alpaca 2 ms later.
- **Wait for a sale already under way:** none. **Entries filled after the close-out read the positions:** 0.

**Every move** ("Sent" is seconds after 10:30:00; every move is priced at the stop plus 2 cents, the price basis is a record only)

| Sent | Stock | Shares | Old take-profit | Limit | Stop | Bid | Quote age ms | Price basis | Fill time ms | Pieces | Average fill |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 0.639 | AAL | 20 | 14.90 | 12.38 | 12.36 | 12.47 | 202 | fresh bid | 2615 | 3 | 12.47 |
| 0.640 | ABT (pair) | 1 | 133.79 | 110.40 | 110.38 | 111.17 | 848 | fresh bid | 1143 | 1 | 111.17 |
| 0.640 | ADBE | 1 | 243.98 | 201.31 | 201.29 | 202.00 | 167 | fresh bid | 547 | 1 | 202.33 |
| 0.640 | AKAM | 1 | 154.16 | 127.97 | 127.95 | 128.01 | 334 | fresh bid | 929 | 1 | 128.01 |
| 0.716 | ANET | 1 | 283.92 | 234.25 | 234.23 | 232.50 | 750 | under floor | 478 | 1 | 235.00 |
| 0.717 | BB | 17 | 17.32 | 14.39 | 14.37 | 14.49 | 311 | fresh bid | 817 | 1 | 14.49 |
| 0.719 | BE | 1 | 250.99 | 207.09 | 207.07 | 202.00 | 581 | trade | 919 | 1 | 209.74 |
| 0.786 | CSCO | 1 | 165.47 | 137.62 | 137.60 | 136.51 | 127 | under floor | 511 | 1 | 138.82 |
| 0.793 | DAL | 2 | 102.40 | 84.50 | 84.48 | 85.22 | 423 | fresh bid | 2018 | 2 | 85.22 |
| 0.818 | FLEX | 2 | 105.11 | 86.73 | 86.71 | 87.23 | 2291 | fresh bid | 855 | 1 | 87.38 |
| 0.849 | FTNT | 1 | 258.49 | 216.44 | 216.42 | 218.31 | 1572 | fresh bid | 758 | 1 | 218.31 |
| 0.857 | HPE | 4 | 60.17 | 49.66 | 49.64 | 49.79 | 585 | fresh bid | 1206 | 2 | 49.793 |
| 0.887 | LSCC | 1 | 221.76 | 182.97 | 182.95 | 183.49 | 4830 | stale quote | 550 | 1 | 183.50 |
| 0.930 | NTSK | 5 | 52.40 | 43.98 | 43.96 | 44.32 | 269 | fresh bid | 2618 | 2 | 44.33 |
| 0.939 | PLTR | 1 | 255.37 | 210.70 | 210.68 | 209.00 | 581 | under floor | 471 | 1 | 212.58 |
| 0.943 | RBRK | 1 | 197.32 | 164.36 | 164.34 | 165.19 | 493 | fresh bid | 398 | 1 | 165.65 |
| 1.005 | S | 6 | 47.47 | 40.67 | 40.65 | 41.02 | 65 | fresh bid | 1278 | 1 | 41.02 |
| 1.007 | SHOP | 1 | 213.42 | 176.09 | 176.07 | 177.70 | 4461 | stale quote | 1374 | 1 | 177.84 |
| 1.016 | TWLO | 1 | 218.74 | 180.48 | 180.46 | 173.28 | 4453 | stale quote | 1031 | 1 | 181.21 |
| 1.082 | UAL | 2 | 133.12 | 109.84 | 109.82 | 106.75 | 248 | under floor | 2376 | 2 | 111.05 |

### B. The fill wait's extra time (entry 244, item 6)

**Not used, and not needed.** The 3 seconds ran to 4.082 s after 10:30. The last share had sold at 3.548 s, so no sale was still filling. No cancel was sent, so our cancel stopped nothing. No sale stalled.

### C. Option Q: two cases, 2.41 s and 2.34 s without a stop

An option Q case is a buy that filled only in part before it was cancelled, which also ends its protective orders, so the bought shares get new ones at once. Both buys were in the first minute, and each bought 1 of 2 shares.

| Seconds | ABT | UAL | Tuesday's RBLX | Monday's NKE |
|---|---|---|---|---|
| **Without a stop (this decides the 5-second rule)** | **2.409** | **2.343** | 1.493 | 4.573 |
| Alpaca's answers | 1.32 (55 percent) | 1.26 (54 percent) | 1.37 | 4.16 |
| The stack's 1-second pause between two looks | 1.00 | 1.00 | none | none |
| The stack's other steps | 0.09 | 0.08 | 0.12 | 0.41 |
| From the first bought share to covered (never a fail alone) | 3.80 | **5.04, over 5** | 2.65 | 8.30 |

- **Why the extra second:** Alpaca had cancelled the old protective orders, but about 0.2 s before the sale's step its list of open orders still showed both as holding the shares (rows `sale_blocked`). The step took them at their word, paused 1 second and looked again. The second look was clean and the exit pair went in.
- **It is new in the records:** of the 15 option Q cases since 2026-12-17 that ended with an exit pair, these two are the first to need a second look. The code on this path did not change between v82 and v84. Alpaca's answers were quick today, so the stack probably looked before Alpaca's list had caught up (inferred, from one comparison: RBLX's step came 1.03 s after the cancel, these 0.57 and 0.55 s).
- ABT's pair was sold by the close-out's move. UAL's stop sold its share at 9:34:12 at 110.90, 8 cents below its stop.

### D. The outage fix, side by side, P1

- **The outage fix's four rows** (`pause_not_saved`, `closeout_flat_without_database`, `order_saves_failing`, `safety_work_from_memory_failed`): 0 each. **Not exercised, which does not mean it works.** The once-a-minute rows had no hole (largest gap 65 s).
- **Two stocks sold side by side:** yes, but only just. UAL's protective step began at 9:00:22.028 while ABT's was still making its last read, which ended at 22.107: about 0.08 s of overlap, after ABT was already covered. UAL did not wait for its turn (`sale_turn_waited` and `sale_line_waited` 0). It is little evidence either way.
- **P1 (the list built from the last good price read):** not used. 101 of 101 reads were good at 8:55 and 39 of 39 at 10:30.

### E. Names, entries and refusals

| | Wed | Tue | Mon |
|---|---|---|---|
| 8:55 list: qualified / listed | **55 / 30** | 81 / 30 | 99 / 30 |
| Entries sent / bought shares | **47 / 47** | 48 / 47 | 37 / 36 |
| 10:30 list: qualified / listed | **26 / 26** | 10 / 10 | 10 / 10 |

- 45 entries filled whole, 2 in part (ABT, UAL). None filled above its limit; every one was on the list and at the right size. First entry 9:00:00.35. The shortest gap in the first minute was 3.11 s, so the 3-second setting held.
- **Refused:** already holding the stock 2,231; the 20-position cap 496 (20 held from 9:01:15); first minutes of the session 228; no list yet 1,365 (before 8:55); first-minute spacing 29; the pause 2,794, from 10:30:03.6 to 12:25:31.5, the normal hold until `go`. After `go` was recorded: 0 for the first pause. The clock block refused nothing.

### F. Also counted

- **Exits before the pause:** 27, all stops, 5 won, -32.30 dollars; the close-out +10.50. 21 sold below the stop price, 2.46 dollars in all, the largest RVMD 0.28. Best S +8.70, worst MSTR -4.04.
- **Raises held back by the trail's own request limit: 0.** Beside it: another raise in flight 53, "3 in 5 s" 1, "12 a minute" 0, trades too old 2,237.
- **Raises:** 57 in force, 0 refused, 0 unclear, 4 dropped (BB 1, S 3: the price moved meanwhile). All 57 link correctly at Alpaca.
- **Raised stops that sold (K1):** 10 of 10 clean. The brief's test for a sale of ours before the take-profit's cancel was read from the stored rows, which show none. **Cancel landing during a raise (K7):** 0.
- **Quick sales, quick sales refused as too large, lost exits:** 0 each. **Slow fills:** longest 2.91 s (BB); none over 10 s, so nothing to say on stops during a slow fill.
- **Entry acceptance:** median 217 ms. **Order checks:** 324, the slowest 0.85 s (over 2 s: 0). **Busiest minute:** 97 requests at 9:00.
- **Loss stop (500 dollars):** never near. Lowest per-minute high of equity 15,242.19, against 15,266.68 at the start.
- **Opening price (shadow record only):** the two methods differ on 145 of 300 names. Using the first trade would qualify 65 names instead of 54 and swap two on the would-be list (MRK and CHTR in, CMG and ACN out).
- **Machine:** CPU at most 2.4 percent, burst balance full, no throttling. **Discord:** the 5-minute lines add up to 47 entries and 27 stops, as at Alpaca. One warning row, the live order updates reading "authenticating" at 8:25:03, as on earlier days.

### Findings and proposal

1. Session 1 and its close-out pass. The close-out was the quickest of the three days because every sale finished on its own order; the new extra time played no part.
2. **The extra second in option Q: leave it and keep counting (recommended).** The fix would let a one-stock sale trust Alpaca's live report that an order has ended, as whole-account sales have done since 2026-12-03. It would save about 1 second on a case already well under 5 s. It is money code, so it would need Michael's yes and group 1. Not built.

## Wednesday 2026-12-30 12:30 review, v84, and the missing list (written about 2:30 PM CT, from the clock)

Paper trading only; research input for a human decision, never an instruction to act. Same method as the 10:30 review above. Read only.

### Verdict: PASS for session 2 and the 12:30 close-out. No list for session 3, because `go` came after the price window had opened.

**Session 2 was under 5 minutes long** (`go` recorded at 12:25:31, the pause at 12:30), so beside Monday's and Tuesday's full sessions only the close-out compares well.

| The rule | Session 2 and its close-out | Tuesday | Monday |
|---|---|---|---|
| Highest accepted orders | 12 in a clock minute (12:25), **15 in the busiest 60 s** (limit 100) | 6 / 6 | 4 / 7 |
| Rate-limit errors (429s) | **0** | 0 | 0 |
| Lowest requests remaining (reserve 80) | 195 in trading, **169** in the close-out's minute | 189 / 167 | 189 / 190 |
| Safety sale delayed by the stack's own steps over 5 s | none | none | none |
| Flat | yes, 12:30:04.9 | yes, 12:30:06.9 | yes, 12:30:06.1 |

Result before fees: -1.33 dollars (Tuesday -7.48, Monday +6.17). The day so far: -23.13.

### A. The 12:30 close-out

| | Wed 30 | Tue 29 | Mon 28 |
|---|---|---|---|
| Positions / shares | 16 / 65 | 10 / 84 | 10 / 73 |
| 1. Without a stop: worst / median / total | **IONQ 2.614 s / 0.271 / 10.88 s** | WULF 5.470 / 1.159 / 13.63 | IONQ 2.814 / 0.534 / 9.31 |
| 2. Leftovers at the end of the fill wait | **none** (IONQ had 2 shares left at 3 s, sold in the extra time) | 1 (WULF 5 shares) | 1 (IONQ 1, sold on its own order) |
| 3. Market sales below the stop | **none (0 shares, 0 dollars)** | none | none |
| 4. Time to last sale | **4.381 s (IONQ)** | 6.793 (WULF) | 4.734 (IONQ) |
| 5. Time to confirmed flat | **4.860 s** | 6.913 | 6.138 |
| Moves sent / refused / on the backup path | 16 / 0 / 0 | 10 / 0 / 1 | 10 / 0 / 0 |

- **Without a stop, each position:** IONQ 2.614, S 1.685, NBIS 1.411, CBRS 1.392, AXTI 1.340, CRCL 1.334, NTSK 0.562, BB 0.541 s. The other 8 sold in one piece (0 s). Alpaca cancelled the stop on all 16, 1 to 3 ms after the first piece.
- **Moves:** all sent within 0.30 s, at most 4 at once, none refused. Fill time 0.35 s fastest, 1.26 median, 3.55 slowest. No fill below its limit; each stock's fills net to zero.
- **Wait for a sale already under way:** none. **Entries filled after the close-out read the positions:** 0 (last entry 12:27:06).

| Sent | Stock | Shares | Old take-profit | Limit | Stop | Bid | Quote age ms | Price basis | Fill time ms | Pieces | Average fill |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 0.673 | ALAB | 1 | 234.22 | 193.25 | 193.23 | 187.00 | 7982 | stale quote | 990 | 1 | 195.01 |
| 0.673 | ANT | 1 | 182.15 | 150.29 | 150.27 | 151.87 | 6966 | stale quote | 780 | 1 | 152.04 |
| 0.674 | AXTI | 7 | 37.99 | 31.36 | 31.34 | 31.64 | 257 | fresh bid | 1937 | 2 | 31.64 |
| 0.674 | BB | 17 | 17.42 | 14.39 | 14.37 | 14.53 | 1867 | fresh bid | 1521 | 2 | 14.53 |
| 0.747 | CBRS | 2 | 137.50 | 113.45 | 113.43 | 110.00 | 18017 | stale quote | 2195 | 2 | 114.50 |
| 0.749 | CRCL | 5 | 52.21 | 43.09 | 43.07 | 43.21 | 1050 | fresh bid | 1941 | 2 | 43.50 |
| 0.752 | CSCO | 1 | 165.59 | 136.64 | 136.62 | 137.96 | 2581 | fresh bid | 500 | 1 | 137.99 |
| 0.818 | FTNT | 1 | 259.92 | 214.45 | 214.43 | 216.21 | 328 | fresh bid | 648 | 1 | 216.21 |
| 0.830 | IONQ | 7 | 40.75 | 33.64 | 33.62 | 33.99 | 80 | fresh bid | 3551 | 4 | 34.011 |
| 0.842 | MP | 5 | 50.20 | 41.43 | 41.41 | 41.96 | 1026 | fresh bid | 571 | 1 | 41.96 |
| 0.898 | NBIS | 2 | 106.30 | 87.71 | 87.69 | 88.46 | 80 | fresh bid | 2073 | 2 | 88.48 |
| 0.900 | NTSK | 5 | 54.14 | 44.69 | 44.67 | 45.30 | 266 | fresh bid | 1522 | 2 | 45.30 |
| 0.901 | RBRK | 1 | 199.07 | 164.25 | 164.23 | 165.50 | 2999 | fresh bid | 474 | 1 | 165.62 |
| 0.934 | S | 6 | 48.61 | 40.12 | 40.10 | 40.40 | 633 | fresh bid | 2673 | 3 | 40.40 |
| 0.971 | SPCX | 1 | 180.01 | 148.52 | 148.50 | 149.56 | 616 | fresh bid | 352 | 1 | 149.83 |
| 0.971 | TEM | 3 | 77.74 | 64.15 | 64.13 | 62.22 | 927 | under floor | 654 | 1 | 64.60 |

### B. The fill wait's extra time: its first live use, and it worked as designed

- **Used for 0.453 s.** IONQ alone held it: 5 of its 7 shares had sold when the 3 seconds ended (at 3.97 s after 12:30), the latest piece 0.51 s earlier. The last 2 sold at 4.381 s, and the wait ended at once with "all sold".
- **Our cancel stopped nothing:** none was sent, and no market sale was needed. **No sale stalled.**
- **What the old rule would probably have done (an estimate):** on Tuesday the cancel went out about 0.24 s after the wait ended, which here is about 4.2 s, before IONQ's last piece. So it would probably have cut IONQ off, as it did DVN and WULF.
- **Limits held:** 47 wake-ups against a cap of 1,320; 3.45 s after the last move against the limit of 5. The gaps between pieces at today's two close-outs: 17, the longest 1.43 s, so none passed the rule's 1.6 s.

### C. Option Q, the outage fix, side by side, P1

- **Option Q:** no case. All 16 entries filled whole.
- **The outage fix's four rows:** 0 each, not exercised. **Two stocks sold side by side:** no.
- **P1:** not used, and it could not have helped: it replaces only a missing last read, and here the first was missing.

### D. Names, entries and refusals

- **Session 2's list** (built at 10:30): 26 qualified, 26 listed, 17 of them not on the 8:55 list. **Entries sent / filled: 16 / 16** (Tuesday 17 / 17, Monday 12 / 12), all at the right price and size, none above its limit. Most held: 16, so the cap of 20 was not reached.
- **12:30 list: none built.** Tuesday 3 names, Monday 7.
- **Refused:** already holding the stock 75; the second pause 4 (12:30:02 to 12:30:06).
- **Raises:** none wanted in under 5 minutes; held back by the trail's own request limit: 0 (session 1: 0). **Raised stops that sold, cancels during a raise, quick sales, lost exits:** 0 each. **Entry acceptance:** median 190 ms.

### E. Why there was no 12:30 list

- **A failure, not a quiet market.** The stored reason (`pause_list_failed`, 12:30:07.833): "the window's first price read failed or is missing (a restart or a late start), so there are no start prices".
- **Cause:** the list compares each name's price at 12:20 with its price just before 12:30. The worker does not start those reads while the first pause is still on. `go` was sent at 12:25:28, so there was no 12:20 price to compare with.
- **Nothing broke.** No restart, no failed read, no Alpaca stall. The records do not store how many reads were good after `go`, or the age of the last one.
- **Names were there to list:** the shadow watch, which reads through the pause, had 59 of 59 good reads and 16 names under the live preset (MSTR, NTSK, WULF, IREN, BMNR, BB, NBIS, MP, OKLO, HL, CBRS, CRCL, APLD, QNT, ELF, TWST). It uses the same rule but is a separate record, so the real list could have differed slightly; at 10:30 the two matched, 26 of 26.
- **Discord** posted "No live list for session 3" at 12:30:08 with the reason. `go` at 12:39:19 was refused with the reason and the offer of `load afternoon` until 1:30 PM. All as designed.
- **v83 and v84 did not cause it.** That step is identical in v82, v83 and v84; the rule dates from 2026-12-13.
- **The gap:** nothing told Michael that a `go` after 12:20 costs session 3 its list. Neither the 10:30 pause message nor the reply to `go` says so.

### Proposal (not built)

1. **Start the 12:30 list's price reads at 12:20 even while the first pause is still on (recommended).** Then a `go` at any time before 12:30 still gets session 3 its list. It adds up to 39 price reads in those 10 minutes, on the separate market-data limit, and places no order. It changes the list step, so it needs Michael's yes, then group 1. Until then, `go` must be sent before 12:20 PM CT.
2. The other choice is wording only: the 10:30 pause message and the `go` reply name the 12:20 deadline (group 2). It warns, but a late `go` still loses the list.

### Method, gaps and slips (both reviews)

- **Sources:** the stored rows, Alpaca's order list through the shared helper, its fills, 44 single order reads for the raises' links, Discord posts, Fly's machine figures.
- **Not obtained:** the gap between the worker's and Alpaca's clocks; whether the old rule would really have cut IONQ off. Not read: Healthchecks, Fly's log lines, and database write times (only the absence of holes in the minute rows was checked).
- **Corrected before writing:** a first pass gave session 2 the 10:30 close-out's request figures, and tested order checks on the wrong field. Both were recomputed.
- **Guard refusals: 1, of a normal command:** reading the end-of-day wait's own output file after the session was summarized. It was not worked around; the wait's result file and the harness's notice are used instead.
- **Slips:** some commands chained with `;` or a pipe instead of one plain command a call.

## Wednesday 2026-12-30 end-of-day review, v84's first day (written about 3:12 PM CT, from the clock)

Paper trading only; research input for a human decision, never an instruction to act. Computed by the session itself, read only: no code or setting was changed. All times are Central. The daily summary was stored at 3:05:11 PM. Sessions 1 and 2 have their own reviews above; this one covers the afternoon and the whole day.

### Verdict: PASS for the whole day. Session 3 did not trade, because it had no list.

| The pass rule | Wed 30 (v84) | Tue 29 (v82) | Mon 28 (v82) |
|---|---|---|---|
| Highest accepted orders (limit 100) | 12 in a clock minute, **16 in the busiest 60 s** | 11 / 17 | 12 / 18 |
| Rate-limit errors | **0** | 0 | 0 |
| Lowest requests remaining in the session (reserve 80) | **163** | 157 | 181 |
| Safety sale delayed by the stack over 5 s | none | none | none |
| Close-outs flat | 10:30:04, 12:30:05, 2:45:00 | all flat | all flat |

### The afternoon and the 2:45 close-out

- **Session 3:** no entry was sent and nothing was bought or sold after 12:30. Alpaca shows no order and no fill after that close-out. The reason is in the 12:30 review, part E.
- **1:30 PM post:** it said nothing was deployed, the pause stays on, and a `go` would be refused because there is no list. True, and as designed.
- **2:45 close-out:** started 2 ms after its time, found nothing to sell, and confirmed flat at 0.42 s. Its other four figures do not apply (no position). **It is no test of v84's extra time or of the 2:45 fill speed,** the time of day where slow fills were most common.

### The whole day

| | Session 1 | Session 2 | Session 3 | Day | Tuesday | Monday |
|---|---|---|---|---|---|---|
| Qualified / listed | 55 / 30 | 26 / 26 | no list | | 81/30, 10/10, 3/3 | 99/30, 10/10, 7/7 |
| Entries sent / bought shares | 47 / 47 | 16 / 16 | 0 | **63 / 63** | 68 / 67 | 56 / 55 |
| Sold by a stop | 27 | 0 | 0 | 27 | 35 | |
| Sold at a close-out | 20 | 16 | 0 | 36 | 32 | 36 |
| Result before fees, dollars | -21.80 | -1.33 | 0 | **-23.13** | -36.13 | +5.61 |

- **Is anything worse than before? Nothing seen.** The worst time without a stop at a close-out was 2.61 s (Tuesday 5.47, Monday 4.40), and no position went to the backup path (Tuesday 3, Monday 2). It is one day with two close-outs that held shares, so it is encouraging, not proof.
- **The worst time without a stop anywhere today** was 2.61 s (IONQ, 12:30). The two option Q cases were 2.41 and 2.34 s.

### The daily summary against the account: it matches to the cent

- **Equity** 15,266.68 to 15,243.55, a change of -23.13, the same as the fills' cash flow and Alpaca's account.
- **Entries, sales, closed trades:** 63 sent and filled, 63 sales, 63 positions (19 won, 44 lost), all recounted from the fills.
- **v83's new summary lines, first use, all correct:** the session's lowest budget 163 equals the lowest stored minute; closed trades count positions, not sales; the refusals add up (2,794 + 2,306 + 1,365 + 496 + 228 + 33 = 7,222).
- **Speed:** typical 215 ms, slowest 374 ms, as stored.
- **Fees:** today's estimate 0.27 dollars, not charged yet. Tuesday's actual charge was 0.31, equal to its estimate.
- **Peak exposure:** the summary says 4,960 dollars; shares held, at cost, peaked at 4,000. Tuesday showed the same kind of difference (4,698 against 4,044). Still not traced.

### Other counts

- **Raises held back by the trail's own request limit:** 0 in every session.
- **Outage fix's four rows:** 0 all day, so still not exercised. **Blocked sales:** 2, both the option Q looks described in the 10:30 review. **NOT FLAT alerts, late notices, failed sales, lost exits:** 0.
- **The "137" question:** no test today. It needed a day with no restart, and the worker restarted twice on Tuesday evening (v83, v84). The first row read 196 for both the day and the minute.
- **What the pause lists' names did next (records only, mean change after 60 and 90 minutes):** after 10:30, -0.22 and -0.80 percent (22 names); after 12:30, the shadow list's names -0.99 and -0.65 percent (15 names). So the names session 3 would have had fell on average. It says nothing about what the stack's entries and stops would have made.
- **Loss-stop shadow book:** largest gap against the account check 1.38 dollars. The stop was never near.
- **Machine:** processor at most 2.4 percent, burst balance full, no throttling, lowest free memory 303 MB (Tuesday 247, before the restarts). **Healthchecks:** up, no interruption. **Errors:** none; one warning, the order updates signing in at 8:25:03.

### Thursday 2026-12-31: not approved yet

The limits request was posted at 3:10:03 PM (250, 500, 100, cap 1). Read at 3:10:43 PM: pending, nothing decided, and no bracket, pair, capped or trail setting stored. A regular day to 3:00 PM; Friday 2027-01-01 has no session. For the same setup as today, Michael sends these in `commands` before 8:25 AM Thursday:

```
approve
bracket stop 1% take 2%
pair on
capped on
trail on uncapped
```

With no approval by the open there is no trading.

### Proposals (none built)

1. **The 12:30 list's price reads start at 12:20 even while the first pause is on** (the 12:30 review, proposal 1). Michael's yes, then group 1. Recommended. Until then, a `go` after 12:20 PM costs session 3 its list.
2. **The fill wait's extra time (entry 244): no change.** One use, ended well. Keep counting; the 2:45 close-out has not tested it yet.
3. **Option Q's extra second:** leave it and count (the 10:30 review).

### Method, gaps and slips

- **Sources:** the stored rows read again after the close, Alpaca's account, positions, orders, fills and fee amounts, Discord, Healthchecks, Fly's machine figures.
- **Not obtained:** today's actual fee; the cause of the peak-exposure difference. Fly's log lines were not read. The estimated fee was not recomputed from the formula.
- **Guard refusals:** none since the one in the 12:30 review. **Slips:** one command that joined two steps, and one search that ran out of memory and was replaced by a script.

### Addendum to the end-of-day review, with one correction (Wednesday 2026-12-30, after the first commit)

**Why:** the review above was first written from shortened lines of the brief. The brief was then read in full, and the items it asks for that were missing are here. The verdict does not change.

**Correction to the missing 12:30 list (the 12:30 review, part E, "Cause", and its proposal 1).** It said the worker does not start the 12:20 price reads while the first pause is still on. That is too broad:
- **The reads are skipped** when the first pause has its list and is only waiting for `go` (today's case).
- **They already run during the pause** when the first pause's own list was empty or failed (Michael's answer 4 of 2026-12-13; `worker.ts`, the pause windows' pass).
- So the proposal is smaller than it sounded: extend that existing path to the waiting-for-`go` case. It still needs Michael's yes, then group 1.

**How many names session 3 might have had:** the shadow watch's own list had 16. The `shadow_pause_refs` record, written at 12:31, counts 38 by the same kind of comparison (from the window's start). The two were not reconciled, so read "16" as one record's figure.

**Alerts that mentioned Michael: 1, and it was needed.** "No live list for session 3" at 12:30:08 PM: true (`pause_list_failed`), and `load afternoon` was still open to Michael until 1:30 PM. Its wording is unhelpful: it blames "a restart or a late start" and does not say the late `go` was the cause.
- **Alerts without a mention: 2,** both true: ABT and UAL, each bought 1 of 2 shares and kept with an exit pair.

**Blocked sales: 2, with their logged quantities**

| | ABT, 9:00:20.368 | UAL, 9:00:22.546 |
|---|---|---|
| Which sale, round | the one-stock sale after a part fill, 1 | the same, 1 |
| Shares to protect / Alpaca said free | 1 / 1 | 1 / 1 |
| Open sells still listed | 2 (take-profit and stop, 2 shares each, both "held") | the same |
| Shares they counted for (one pair) | 2 | 2 |
| Age of the order list / hidden hold | 253 ms / no | 213 ms / no |
| Exit pair in place | 9:00:22.0 | 9:00:24.2 |

Alpaca's own free count already said the share was free; only its order list was behind. **Late notices:** 0.

**The summary, remaining lines:** fees recomputed from the formula, 0.27 (12,210.73 dollars sold gives SEC 0.26; 420 shares traded gives CAT 0.01). All eight per-symbol figures match the fills, and 38 symbols traded (8 named "and 30 more"). "Fresh stops after a partial take-profit: none" is right. The refusal reasons were counted again from the stored refusals table (3,228 rows, some holding a count for a minute): 7,222, reason by reason the same as the summary. No restart in the session, and no note of one.

**Busiest 15 minutes:** from 9:00:00, 25 entries (12 in the 9:00 minute, 8 in 9:01). The figures against the limits are in the 10:30 review.

**Discord:** `trading` 25 posts, `commands` 9 (7 from the stack, 2 from Michael), `alerts` 3. After 10:30: 7, 7 and 1.

**The regular close-out:** the borrowing cap was 1 all day, so there was nothing to put back. No retry, no early NOT FLAT alert.

**Loss-stop shadow book:** the largest gap, 1.38 dollars, was at 9:37:07 AM. Neither it nor the real check came near firing.

**Pause reference records (names that would qualify, aggressive preset):**

| Compared with | 10:30 | Median change after 60 / 90 min | 12:30 | Median change after 60 / 90 min |
|---|---|---|---|---|
| The window's start | 23 | -0.25 / -0.84 percent | 38 | -0.67 / -0.46 |
| The day's opening price | 32 | -0.05 / -0.44 | 20 | -0.75 / -0.59 |
| The first trade | 32 | -0.05 / -0.40 | 23 | -0.58 / -0.42 |
| The previous list | 21 | -0.05 / -0.30 | 15 | -0.41 / -0.06 |

**Opening price:** in the 10:30 review, part F. **Thursday's limits are Michael's decision:** today cost about 0.37 dollars an entry before fees (23.13 over 63); the suggested limits are today's.

**Still not covered:** the machine figures were not compared with 2026-11-11 or listed every 10 minutes (the highest was 2.4 percent), and the time per entry decision was not split out.

## Handoff for the next session (written about 3:12 PM CT Wednesday 2026-12-30, from the clock)

It replaces the handoff of 6:53 PM CT Tuesday. Paper trading only; research input for a human decision, never an instruction to act.

**1. THURSDAY 2026-12-31'S THREE WAITS: NOT STARTED. Start them before 10:25 AM CT Thursday.** A regular day (close-out 2:45 PM). Copy `builds/session-tools/phase-wait.mjs` into the session's own scratch folder, then start each as its own background command, no trailing `&`, with that folder's full path in place of SCRATCH (times are UTC):
- `node SCRATCH/phase-wait.mjs thu-midday 2026-12-31 midday 2026-12-31T16:30:30Z 30 300 2026-12-31T19:30:00Z 2026-12-31T19:32:00Z` (then `builds/midday-review-brief.md`);
- `node SCRATCH/phase-wait.mjs thu-midday2 2026-12-31 midday2 2026-12-31T18:30:30Z 30 300 2026-12-31T20:30:00Z 2026-12-31T20:32:00Z` (the same brief);
- `node SCRATCH/phase-wait.mjs thu-eod 2026-12-31 summary 2026-12-31T21:05:30Z 30 300 2027-01-01T03:00:00Z 2027-01-01T03:02:00Z` (then `builds/daily-review-brief.md`).

**2. Thursday is not approved yet** (read at 3:10 PM CT); the five lines are in the end-of-day review above. **Tell Michael before 12:20 PM CT if the first pause is still on:** a `go` after 12:20 costs session 3 its list.

**3. Live: v84** (`main` at `3503d3b`), one day traded, the pass rule held. Rollback goes to `rollback-v83` (never traded), then `rollback-v82`, then `rollback-v81`. In market hours any deploy or rollback needs Michael's written yes. Nothing waits to be merged or deployed.

**4. Waiting for Michael, nothing built:** the 12:30 list's reads during the first pause (asked today); the loss stop during a close-out's first 3 s (money code); the group 2 items and his own steps, as listed in Tuesday's handoff, item 5.

**5. For Thursday's reviews:** entry 244's item 6 at every close-out, above all 2:45 if it holds positions; option Q cases that needed a second look (2 of 2 today); do not reuse the close-out line of Monday's `analyze.mjs`.

**6. Disk and processes:** 73 GB free. The end-of-day wait fired and ended; nothing else is running. No worktree, clone or review copy was made today. The live log and PROJECT_STATE.md are to be split at the next restart, as the rule says.

## New session: Michael's instructions (Wednesday 2026-12-30, evening; received about 4:25 PM CT by `date` 17:25 Eastern), saved verbatim

> New session, Wednesday 2026-12-30, evening. Paper trading only. Live is v84. The market is closed. Thursday's limits and settings have been sent in Discord, with the largest position raised to 500 dollars.
>
> Read CLAUDE.md, PROJECT_STATE.md's resume note, builds/c2-decisions-index.md, and in builds/build-c2-log.md the last handoff, Wednesday's 12:30 review (parts D and E) and the end-of-day review's addendum. Before building, reviewing or deploying, read every full decisions entry for "money code", "messaging", "reviews" and "deploys". Save this message word for word and record its decisions in the decisions file.
>
> 1. The 12:30 list (group 1): yes, build it tonight on its own branch.
> - The 12:20 price reads for the 12:30 list also run while the first pause has its list and is waiting for my `go`. Reuse the existing path that already does this when the first pause's list was empty or failed.
> - They only read prices. They place no order, never end the pause, and never change or delay the 10:30 list that is waiting.
> - A `go` at any time between 12:20 and 12:30 still leaves session 3 with its list.
> - The list rules, the preset, the number of reads, the 20-second limit on the last good read (P1), and the retry limits and waits stay as they are.
> - If I send no `go` before 12:30, keep today's behavior, and tell me what that is. If you think it should change, propose it, don't build it.
> - Nothing else new. Fixes to review findings within this scope don't need my yes; anything beyond it does.
>
> 2. The missing-list alert (group 2), same release: when a late `go` or a pause still on is the cause, it says so instead of blaming "a restart or a late start". Any other cause keeps a true reason. Correct any other message this change makes untrue.
>
> 3. Tests on the simulator must include at least:
> - `go` before 12:20, at 12:25, and just before 12:30
> - no `go` by 12:30
> - `hold` sent during the first pause
> - a worker restart between 12:20 and 12:30
> - a failed first read, and a failed last read (P1)
> - the first pause's list empty or failed (the existing path, unchanged)
> - `load afternoon` during the first pause
> - a half day, with no second pause
> - the waiting 10:30 list unchanged after the new reads start
> Also rebuild Wednesday's case (`go` at 12:25:28) and show that session 3 gets a list.
>
> 4. Review: up to three rounds per group, stopping at a pass.
>
> 5. Deploy tonight if both groups pass: merge, full suite and type check, push (fetch first, "SECRET SCAN (push): clean"), then deploy through the off-hours checker from a clean copy before 8:00 AM CT Thursday. First create rollback-v84 at v84's deployed commit (3503d3b); it becomes the first rollback target. Before the deploy, confirm Thursday's stored record: approved, largest position 500, loss stop 500, 100 orders a minute, borrowing cap 1, bracket 1/2, exit pairs on, capped entries on, trail uncapped. It must be the same after the deploy, and the start row must match v84's settings. If it doesn't pass in time, don't deploy: v84 trades Thursday.
>
> 6. Position size: 500 dollars from Thursday is a stress test (my plan in entry 148). Before Thursday, check read only that nothing in the code, the alerts or the review briefs assumes 250. Tell me what you find; don't change money code for it. Thursday's reviews also report:
> - shares per position, and how many positions held one share
> - the number of sales and entries that filled in pieces
> - option Q cases
> - the most money in positions
> - close-out times, marked as not directly comparable with the 250-dollar days
>
> 7. Wrap up for a restart: log, update the handoff and PROJECT_STATE.md, push, disk hygiene, and stop every process you started. Don't start Thursday's waits. Keep their three exact commands at the top of the handoff, to be started before 10:25 AM CT by the next session. State there whether I still need to send `go` before 12:20 PM CT.
>
> Then send me one message: each group's verdict, the deploy result with the release number, Thursday's stored limits, what happens if I send no `go` before 12:30, what you found on the 500-dollar check, anything that needs my decision, and "safe to clear".

### The builder's reading of it (not Michael's words; written 4:31 PM CT, by `date` 17:31 Eastern)

- **"Has its list and is waiting for my `go`"** is read as: the first pause is on, its close-out finished flat, and its own list is in place (the stored outcome is "done", or the list is written and its hold cleared). A first pause whose list is not in place when the window starts (a very late close-out or list) gets no early reads; the alert then says so.
- **No `go` by 12:30** stays as it is today: the second pause is recorded as not run, no 12:30 list is built, the first pause stays on, and a later `go` (until the 2:00 PM last entry) trades the 10:30 list.
- **The reads can really run during the pause:** the list's watch waits on the same "not now" check as the shadow watch, which made 59 of 59 good reads from 12:20 on Wednesday while the pause was on.
- Decisions recorded as entry 245, which moves the first rollback target to `rollback-v84` and entry 159's position size to 500.

## The 12:30 list with a late `go`, and the missing-list alert (entry 245, items 1 to 3): built on `list-reads-during-pause-2026-12-30` (written 4:49 PM CT Wednesday 2026-12-30, by `date` 17:49 Eastern)

Paper trading only; research input for a human decision, never an instruction to act.

**What changed (three commits, `f9bdee8`, `3d2b413`, `d655112`).**
- **The reads (group 1):** the second pause's price reads now also run from 12:20 PM CT while the first pause is on, flat, and its list would not stop a `go`. The test is `go`'s own rule (`goRefusalWhy`), so the two cannot disagree. Only the condition in `pauseWindowPass` changed; how the reads are made, their number, the list rules, the 20-second limit and the retry limits are untouched, and no new loop was added.
- A little wider than "done" in the builder's reading above: any first-pause outcome for which `go` would be accepted counts, for example a list that was built but not switched to.
- **The alert (group 2):** the bracketed cause is now worked out: the read was tried and failed; the worker restarted after the read was due (with the time); the pause was still on without its own list in place (with the time of a late `go`); otherwise a sale, a nearby close-out, a slow database or a late worker held it back. The stored reason and the `go` refusal repeat the same words.
- **The review briefs (group 2):** Thursday's 500-dollar items and a note on the 12:30 list, at the top of both.
- One existing test said "paused after a written first list, never resumed: no reads", the behaviour Michael asked to change; it now expects the reads. No test was deleted.

**Tests.** `test/list-reads-during-pause-2026-12-30.test.ts`, 18 tests on the simulator with the real price watches: every case of item 3, and the alert's causes. **Wednesday's case** (`go` at 12:25:28): on v84's code no list; on the branch 39 reads from 12:20:00 to 12:29:30 and session 3 gets its list. The first 12 were also run on v84's code: 8 fail there, as they should; the 4 that pass are the cases that do not change. Deliberate breaks of the changed condition: 4 of 5 caught (one only after a test was added for a failed read of the pause record); the fifth changes nothing that can happen (the "skipped" mark is written at 12:30, after the last read). Full suite 3,556 of 3,556, type check clean, on `d655112`.

**What happens with no `go` before 12:30 (unchanged):** the second pause is recorded as not run, no 12:30 list is built, no alert is sent, and the first pause stays on. A later `go`, until the 2:00 PM last entry, trades the 10:30 list, with no second pause, until the 2:45 PM close-out. A restart between 12:20 and 12:30 still loses the reads made before it: no list for session 3, one alert.

## The 500-dollar check (entry 245, item 6): nothing assumes 250 (read only; written 4:49 PM CT Wednesday 2026-12-30, by `date` 17:49 Eastern)

- **Code that trades:** no limit, order or list rule holds a fixed 250. Shares are the approved position (or the room left under the borrowing cap, if less) divided by the price, rounded down. Every 250 in the running code is a wait in milliseconds or example text.
- **Example text only (left as is):** the undecided-limits reminder's "(for example `position 250`)" and the sample figures behind the help texts.
- **Tools not deployed:** `trail-trials-core.mjs` has a highest price of 249 and `step0-measure.mjs` a default ceiling of 250; neither runs in the worker or the reviews. To be looked at if either is used again.
- **Review briefs:** none states a 250-dollar position. Comparison figures in them come from 250-dollar days; the new items say so for close-out times.
- **What will be different on Thursday:** the lists' price ceiling is the approved position, so names from 250 to 500 dollars can be listed for the first time and each holds 1 share. Twenty positions of 500 are at most about 10,000 dollars, against equity of about 15,265 with no borrowing, so the cap does not bind (Wednesday's most was 4,960).
- **Thursday evening's post will suggest 500, not 250**, for the next session: each limit is suggested at the value last approved. To go back, Michael sends `position 250` that evening.
- **Thursday's stored record** (read about 4:48 PM CT, read only): approved; position 500, loss stop 500, 100 orders a minute, borrowing cap 1, all four decided; bracket stop 1.00 take 2.00; exit pairs on; capped entries on (0.20); trail on, uncapped. It is what Michael listed.

## Entry 245's build: group 1 PASS in round 1, group 2 PASS in round 2, merged on this Mac; the push was refused, so not deployed (written 5:12 PM CT Wednesday 2026-12-30, by `date` 18:12 Eastern)

- **Group 1, round 1 (on `d655112`): PASS,** nothing blocking. The full suite and type check clean; 8 deliberate breaks, 7 caught, the eighth cannot change anything. Its points: (1) **a `go` in about the last 5 seconds before 12:30 can still be too late** (sent 12:29:56, handled at 12:30:00: no 12:30 list, no alert, trading resumes on the 10:30 list), because commands are read once per 5-second pass; the same as before this build; closing it would be new behaviour and needs Michael's yes; 12:29:50 worked on the simulator. (2) A restart or deploy after about 12:20:15 still loses the 12:30 list, as before.
- **Group 2, round 1 (on `d655112`): CHANGES REQUIRED.** A restart was blamed when the pause without its list was the cause; "no price reads ran" was untrue after a late restart; `status` and `resume` cut the reason at 100 characters. Fixed in `66cc60f`: the cause comes from the stored records and names the pause first; "there are no price reads from the window"; the cut is 240. The in-memory mark of the first version is gone.
- **Group 2, round 2 (on `66cc60f`): PASS.** It confirmed that the read condition group 1 passed is unchanged and that everything else in the source since is words only.
- **Known and left as it is:** if the first pause's list lands between 12:20:00 and 12:20:15 and the worker restarts after that, the alert names the pause where the restart was the last straw (it needs a close-out stuck for almost two hours); the sentence itself is still true.
- **Merged into `main` as `b68ecf4`, on this Mac only.** Full suite and type check on it: 3,559 of 3,559, clean.
- **The push was refused** by the auto-mode check at about 4:44 PM CT (`git push origin list-reads-during-pause-2026-12-30 rollback-v84`; its words: "Permission for this action was denied by the Claude Code auto mode classifier. Reason: [Sensitive Information Leakage]."). Not worked around. A deploy needs its commit on GitHub first, so **v84 stays live** until Michael allows the push.
- **Slips:** the builder's first commands of the evening joined several with `;` or pipes; two headings of this log were first written with the clock's output in place of a word and corrected before the commit. The reviewers' own: some `cd` lines and shell variables, a few runs without the time-limit script, outputs saved by the harness and not opened. **Guard refusals: 1,** group 1's, on a relative path (`../../builds`); it read the same through literal paths inside the project.

## Handoff for the next session (written 5:12 PM CT Wednesday 2026-12-30, by `date` 18:12 Eastern)

It replaces the handoff of 3:12 PM CT. Paper trading only; research input for a human decision, never an instruction to act.

**1. THURSDAY 2026-12-31'S THREE WAITS: NOT STARTED. Start them before 10:25 AM CT Thursday.** A regular day (close-out 2:45 PM). Copy `builds/session-tools/phase-wait.mjs` into the session's own scratch folder, then start each as its own background command, no trailing `&`, with that folder's full path in place of SCRATCH (times are UTC):
- `node SCRATCH/phase-wait.mjs thu-midday 2026-12-31 midday 2026-12-31T16:30:30Z 30 300 2026-12-31T19:30:00Z 2026-12-31T19:32:00Z` (then `builds/midday-review-brief.md`);
- `node SCRATCH/phase-wait.mjs thu-midday2 2026-12-31 midday2 2026-12-31T18:30:30Z 30 300 2026-12-31T20:30:00Z 2026-12-31T20:32:00Z` (the same brief);
- `node SCRATCH/phase-wait.mjs thu-eod 2026-12-31 summary 2026-12-31T21:05:30Z 30 300 2027-01-01T03:00:00Z 2027-01-01T03:02:00Z` (then `builds/daily-review-brief.md`).

**2. Does Michael still need to send `go` before 12:20 PM CT Thursday? YES, while v84 is live.** Tell Michael before 12:20 if the first pause is still on. Only once the new release is live (a later entry says so) is any time up to about 12:29:50 early enough, as long as the 10:30 list was in place by 12:20 and the worker does not restart after 12:20.

**3. Live: v84** (`main` at `3503d3b`). **The new release is ready and waits only for the push:** `b68ecf4`, both groups passed. To ship it: `git fetch`; push `rollback-v84`, `list-reads-during-pause-2026-12-30` and `main` (each needs "SECRET SCAN (push): clean"); then `offhours-deploy.mjs --check-only`, then the deploy, from a fresh clean clone at `b68ecf4`, before 8:00 AM CT Thursday or after Thursday's close; compare Thursday's stored record and the start row with v84's. Rollback order once it is live: `rollback-v84` (`3503d3b`), then `rollback-v83`, `rollback-v82`, `rollback-v81`. Until then: `rollback-v83` first.

**4. Thursday is approved** (read about 4:48 PM CT): position 500, loss stop 500, 100 orders a minute, borrowing cap 1; bracket 1/2, exit pairs on, capped 0.20, trail uncapped. The evening post after it will suggest 500 again. Friday 2027-01-01 has no session.

**5. For Thursday's reviews:** the 500-dollar items at the top of both briefs (entry 245, item 6); entry 244's item 6 at every close-out; option Q cases that needed a second look; do not reuse the close-out line of Monday's `analyze.mjs`.

**6. Waiting for Michael, nothing built:** the push; the loss stop during a close-out's first 3 s (money code); a `go` in the last 5 seconds before 12:30 (a proposal only if Michael wants it); Thursday 2026-12-24's half-day proposals and the runbook's seven notes (group 2); sending the questions to Alpaca and Anthropic.

**7. Disk and processes:** 72 GB free. The review copies and worktrees are deleted; no process or wait of this session is running. The live log and PROJECT_STATE.md were not split tonight, because the deploy is still open; split both (40 and 34) at the next restart.

## Michael's yes to the pushes and the deploy, and his two decisions (Wednesday 2026-12-30, evening; received about 5:27 PM CT by `date` 18:27 Eastern), saved verbatim

> Yes, I approve these pushes to GitHub: the branches list-reads-during-pause-2026-12-30 (66cc60f) and rollback-v84 (3503d3b), then main (935ac24), plus tonight's wrap-up commits on main after it. They hold the reviewed 12:30 list change, its tests, the review briefs and the log. They were also checked separately for keys, tokens, passwords, emails and account numbers, and none were found.
>
> 1. Push them now: fetch first, and require "SECRET SCAN (push): clean" on each. If a push is refused again, don't work around it: stop and send me the exact refusal.
>
> 2. Then finish the deploy as already approved: b68ecf4 through the off-hours checker from a fresh clean copy, before 8:00 AM CT Thursday. Thursday's stored limits and settings must be the same before and after (largest position 500), and the start row must match v84's settings.
>
> 3. My two decisions, for the decisions file:
> - A `go` in the last 5 seconds before 12:30: leave it as it is.
> - The loss stop during a close-out's first 3 seconds: leave it as it is. Close both questions.
>
> 4. Wrap up: log, update the handoff and PROJECT_STATE.md (including that a `go` after 12:20 now works, until about 12:29:50), do the archiving split you held back, push, and stop every process you started. Don't start Thursday's waits.
>
> Then send me the release number, the stored-limits check, and "safe to clear".

**Builder's reading (not Michael's words):** item 3 is entry 246 of the decisions file. Both questions are closed: nothing is built, and neither is listed as open any more. Items 1, 2 and 4 are one-time.

## The next release is live: v85 (written 5:31 PM CT Wednesday 2026-12-30, from the clock)

- **Pushed first,** each "SECRET SCAN (push): clean": `list-reads-during-pause-2026-12-30` (`66cc60f`) and `rollback-v84` (`3503d3b`), then `main` (`111f957..935ac24`). Nothing on GitHub was ahead.
- **Deployed as v85** (entry 245, item 5): `main` at `b68ecf4`, exit 0 at 2026-12-30T23:29:42.737Z (5:29 PM CT Wednesday), through `offhours-deploy.mjs` (blob `4fbd02c12f64`) from a fresh clean clone, after its `--check-only` run passed: flat, no open orders, stop flag off, Thursday approved. Full suite 3,559 of 3,559 and type check clean on that commit. Image `deployment-01MB4MHQWDZSDEKRGP394BC6HH`; Fly shows v85 complete and the machine started.
- **Thursday 2026-12-31's stored record is the same before and after** (hash `0e03e23718082515`): approved, position 500, loss stop 500, 100 orders a minute, borrowing cap 1; bracket stop 1.00 take 2.00, exit pairs on, capped 0.20, trail on, uncapped.
- **`worker_started` (23:29:34.982Z) equals v84's settings,** all 16 compared; no `setting_invalid`, warning or error row since the deploy.
- **Rollback order: `rollback-v84`, then `rollback-v83`, `rollback-v82`, `rollback-v81`, `rollback-v79`, `rollback-v78`, `rollback-v77`, `rollback-v74`.** v84 traded one day; v83 never did.
- **Guard refusals since the last entry: 1** (word for word: "folder-guard: refused by rule g (a zsh glob group or qualifier is not read by the guard)"), on the builder's `git for-each-ref` with a format in parentheses; the plain `git show-ref` gave the answer.

## Handoff for the next session (written 5:31 PM CT Wednesday 2026-12-30, from the clock)

It replaces the handoff of 5:12 PM CT. Paper trading only; research input for a human decision, never an instruction to act.

**1. THURSDAY 2026-12-31'S THREE WAITS: NOT STARTED. Start them before 10:25 AM CT Thursday.** A regular day (close-out 2:45 PM). Copy `builds/session-tools/phase-wait.mjs` into the session's own scratch folder, then start each as its own background command, no trailing `&`, with that folder's full path in place of SCRATCH (times are UTC):
- `node SCRATCH/phase-wait.mjs thu-midday 2026-12-31 midday 2026-12-31T16:30:30Z 30 300 2026-12-31T19:30:00Z 2026-12-31T19:32:00Z` (then `builds/midday-review-brief.md`);
- `node SCRATCH/phase-wait.mjs thu-midday2 2026-12-31 midday2 2026-12-31T18:30:30Z 30 300 2026-12-31T20:30:00Z 2026-12-31T20:32:00Z` (the same brief);
- `node SCRATCH/phase-wait.mjs thu-eod 2026-12-31 summary 2026-12-31T21:05:30Z 30 300 2027-01-01T03:00:00Z 2027-01-01T03:02:00Z` (then `builds/daily-review-brief.md`).

**2. Does Michael still need to send `go` before 12:20 PM CT? NO, since v85.** A `go` after 12:20 works too, until about 12:29:50 PM CT, and session 3 still gets its list. Two conditions: the 10:30 list was in place by 12:20, and the worker does not restart after 12:20. In the last 5 seconds or so before 12:30 a `go` can be handled too late; Michael leaves that as it is (entry 246). With no `go` by 12:30: no 12:30 list, no alert, the first pause stays on, and a later `go` (until 2:00 PM) trades the 10:30 list.

**3. Live: v85** (`main` at `b68ecf4`), not traded yet; its first session is Thursday. Rollback goes to `rollback-v84` (`3503d3b`), then `rollback-v83`, `rollback-v82`, `rollback-v81`. In market hours any deploy or rollback needs Michael's written yes. Nothing waits to be merged or deployed.

**4. Thursday is approved:** position 500 (a stress test), loss stop 500, 100 orders a minute, borrowing cap 1; bracket 1/2, exit pairs on, capped 0.20, trail uncapped. Thursday evening's post will suggest 500 again. Friday 2027-01-01 has no session.

**5. For Thursday's reviews:** the 500-dollar items and the 12:30 list note at the top of both briefs (entry 245); entry 244's item 6 at every close-out; option Q cases that needed a second look; do not reuse the close-out line of Monday's `analyze.mjs`.

**6. Waiting for Michael, nothing built:** Thursday 2026-12-24's half-day proposals and the runbook's seven notes (group 2); sending the questions to Alpaca and Anthropic (test B is on hold until Alpaca answers). Closed tonight: a `go` in the last 5 seconds, and the loss stop during a close-out's first 3 seconds.

**7. Disk and processes:** 72 GB free. This session's worktrees, clones and review copies are deleted, and no process or wait of it is running. The logs were archived at this wrap-up (split 40 and PROJECT_STATE split 34), so the next session need not split them at its start.
