**Header of split 40, added 2026-12-30, about 5:32 PM CT, at the wrap-up for a restart (Michael's standing archiving rule; the live log holds only open work and recent entries).** This file is the running C2 log; new entries go at its end.

- **Michael's decisions in force are in `builds/c2-decisions-in-force.md`,** each once, word for word, with its date and the archive and heading it came from, followed by the superseded and the spent ones. This log carries no copies of older decisions of Michael's.
- **The archives.** The whole log as committed at `c637756` is in `builds/build-c2-log-archive-40.md`, byte for byte after an index of its headings; every archive and what it holds is listed in `builds/build-c2-log-index.md`. "The C2 log" means this file and all its archives.
- **Kept here, as copies (byte for byte apart from the "(copy from archive 40) " prefix on each heading; originals stay in archive 40):** Wednesday 2026-12-30 evening: Michael's instructions, the 12:30 list's build and reviews, the 500-dollar check, his yes and two decisions, the release of v85 and the last handoff (5:31 PM CT), which lists every open proposal and replaces the one of 5:12 PM.
- **Not kept here, in archive 40:** Tuesday evening's copies (the fill wait's extra time, v84) and Wednesday's 10:30, 12:30 and end-of-day reviews with the handoff of 3:12 PM CT.

## (copy from archive 40) New session: Michael's instructions (Wednesday 2026-12-30, evening; received about 4:25 PM CT by `date` 17:25 Eastern), saved verbatim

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

## (copy from archive 40) The 12:30 list with a late `go`, and the missing-list alert (entry 245, items 1 to 3): built on `list-reads-during-pause-2026-12-30` (written 4:49 PM CT Wednesday 2026-12-30, by `date` 17:49 Eastern)

Paper trading only; research input for a human decision, never an instruction to act.

**What changed (three commits, `f9bdee8`, `3d2b413`, `d655112`).**
- **The reads (group 1):** the second pause's price reads now also run from 12:20 PM CT while the first pause is on, flat, and its list would not stop a `go`. The test is `go`'s own rule (`goRefusalWhy`), so the two cannot disagree. Only the condition in `pauseWindowPass` changed; how the reads are made, their number, the list rules, the 20-second limit and the retry limits are untouched, and no new loop was added.
- A little wider than "done" in the builder's reading above: any first-pause outcome for which `go` would be accepted counts, for example a list that was built but not switched to.
- **The alert (group 2):** the bracketed cause is now worked out: the read was tried and failed; the worker restarted after the read was due (with the time); the pause was still on without its own list in place (with the time of a late `go`); otherwise a sale, a nearby close-out, a slow database or a late worker held it back. The stored reason and the `go` refusal repeat the same words.
- **The review briefs (group 2):** Thursday's 500-dollar items and a note on the 12:30 list, at the top of both.
- One existing test said "paused after a written first list, never resumed: no reads", the behaviour Michael asked to change; it now expects the reads. No test was deleted.

**Tests.** `test/list-reads-during-pause-2026-12-30.test.ts`, 18 tests on the simulator with the real price watches: every case of item 3, and the alert's causes. **Wednesday's case** (`go` at 12:25:28): on v84's code no list; on the branch 39 reads from 12:20:00 to 12:29:30 and session 3 gets its list. The first 12 were also run on v84's code: 8 fail there, as they should; the 4 that pass are the cases that do not change. Deliberate breaks of the changed condition: 4 of 5 caught (one only after a test was added for a failed read of the pause record); the fifth changes nothing that can happen (the "skipped" mark is written at 12:30, after the last read). Full suite 3,556 of 3,556, type check clean, on `d655112`.

**What happens with no `go` before 12:30 (unchanged):** the second pause is recorded as not run, no 12:30 list is built, no alert is sent, and the first pause stays on. A later `go`, until the 2:00 PM last entry, trades the 10:30 list, with no second pause, until the 2:45 PM close-out. A restart between 12:20 and 12:30 still loses the reads made before it: no list for session 3, one alert.

## (copy from archive 40) The 500-dollar check (entry 245, item 6): nothing assumes 250 (read only; written 4:49 PM CT Wednesday 2026-12-30, by `date` 17:49 Eastern)

- **Code that trades:** no limit, order or list rule holds a fixed 250. Shares are the approved position (or the room left under the borrowing cap, if less) divided by the price, rounded down. Every 250 in the running code is a wait in milliseconds or example text.
- **Example text only (left as is):** the undecided-limits reminder's "(for example `position 250`)" and the sample figures behind the help texts.
- **Tools not deployed:** `trail-trials-core.mjs` has a highest price of 249 and `step0-measure.mjs` a default ceiling of 250; neither runs in the worker or the reviews. To be looked at if either is used again.
- **Review briefs:** none states a 250-dollar position. Comparison figures in them come from 250-dollar days; the new items say so for close-out times.
- **What will be different on Thursday:** the lists' price ceiling is the approved position, so names from 250 to 500 dollars can be listed for the first time and each holds 1 share. Twenty positions of 500 are at most about 10,000 dollars, against equity of about 15,265 with no borrowing, so the cap does not bind (Wednesday's most was 4,960).
- **Thursday evening's post will suggest 500, not 250**, for the next session: each limit is suggested at the value last approved. To go back, Michael sends `position 250` that evening.
- **Thursday's stored record** (read about 4:48 PM CT, read only): approved; position 500, loss stop 500, 100 orders a minute, borrowing cap 1, all four decided; bracket stop 1.00 take 2.00; exit pairs on; capped entries on (0.20); trail on, uncapped. It is what Michael listed.

## (copy from archive 40) Entry 245's build: group 1 PASS in round 1, group 2 PASS in round 2, merged on this Mac; the push was refused, so not deployed (written 5:12 PM CT Wednesday 2026-12-30, by `date` 18:12 Eastern)

- **Group 1, round 1 (on `d655112`): PASS,** nothing blocking. The full suite and type check clean; 8 deliberate breaks, 7 caught, the eighth cannot change anything. Its points: (1) **a `go` in about the last 5 seconds before 12:30 can still be too late** (sent 12:29:56, handled at 12:30:00: no 12:30 list, no alert, trading resumes on the 10:30 list), because commands are read once per 5-second pass; the same as before this build; closing it would be new behaviour and needs Michael's yes; 12:29:50 worked on the simulator. (2) A restart or deploy after about 12:20:15 still loses the 12:30 list, as before.
- **Group 2, round 1 (on `d655112`): CHANGES REQUIRED.** A restart was blamed when the pause without its list was the cause; "no price reads ran" was untrue after a late restart; `status` and `resume` cut the reason at 100 characters. Fixed in `66cc60f`: the cause comes from the stored records and names the pause first; "there are no price reads from the window"; the cut is 240. The in-memory mark of the first version is gone.
- **Group 2, round 2 (on `66cc60f`): PASS.** It confirmed that the read condition group 1 passed is unchanged and that everything else in the source since is words only.
- **Known and left as it is:** if the first pause's list lands between 12:20:00 and 12:20:15 and the worker restarts after that, the alert names the pause where the restart was the last straw (it needs a close-out stuck for almost two hours); the sentence itself is still true.
- **Merged into `main` as `b68ecf4`, on this Mac only.** Full suite and type check on it: 3,559 of 3,559, clean.
- **The push was refused** by the auto-mode check at about 4:44 PM CT (`git push origin list-reads-during-pause-2026-12-30 rollback-v84`; its words: "Permission for this action was denied by the Claude Code auto mode classifier. Reason: [Sensitive Information Leakage]."). Not worked around. A deploy needs its commit on GitHub first, so **v84 stays live** until Michael allows the push.
- **Slips:** the builder's first commands of the evening joined several with `;` or pipes; two headings of this log were first written with the clock's output in place of a word and corrected before the commit. The reviewers' own: some `cd` lines and shell variables, a few runs without the time-limit script, outputs saved by the harness and not opened. **Guard refusals: 1,** group 1's, on a relative path (`../../builds`); it read the same through literal paths inside the project.

## (copy from archive 40) Handoff for the next session (written 5:12 PM CT Wednesday 2026-12-30, by `date` 18:12 Eastern)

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

## (copy from archive 40) Michael's yes to the pushes and the deploy, and his two decisions (Wednesday 2026-12-30, evening; received about 5:27 PM CT by `date` 18:27 Eastern), saved verbatim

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

## (copy from archive 40) The next release is live: v85 (written 5:31 PM CT Wednesday 2026-12-30, from the clock)

- **Pushed first,** each "SECRET SCAN (push): clean": `list-reads-during-pause-2026-12-30` (`66cc60f`) and `rollback-v84` (`3503d3b`), then `main` (`111f957..935ac24`). Nothing on GitHub was ahead.
- **Deployed as v85** (entry 245, item 5): `main` at `b68ecf4`, exit 0 at 2026-12-30T23:29:42.737Z (5:29 PM CT Wednesday), through `offhours-deploy.mjs` (blob `4fbd02c12f64`) from a fresh clean clone, after its `--check-only` run passed: flat, no open orders, stop flag off, Thursday approved. Full suite 3,559 of 3,559 and type check clean on that commit. Image `deployment-01MB4MHQWDZSDEKRGP394BC6HH`; Fly shows v85 complete and the machine started.
- **Thursday 2026-12-31's stored record is the same before and after** (hash `0e03e23718082515`): approved, position 500, loss stop 500, 100 orders a minute, borrowing cap 1; bracket stop 1.00 take 2.00, exit pairs on, capped 0.20, trail on, uncapped.
- **`worker_started` (23:29:34.982Z) equals v84's settings,** all 16 compared; no `setting_invalid`, warning or error row since the deploy.
- **Rollback order: `rollback-v84`, then `rollback-v83`, `rollback-v82`, `rollback-v81`, `rollback-v79`, `rollback-v78`, `rollback-v77`, `rollback-v74`.** v84 traded one day; v83 never did.
- **Guard refusals since the last entry: 1** (word for word: "folder-guard: refused by rule g (a zsh glob group or qualifier is not read by the guard)"), on the builder's `git for-each-ref` with a format in parentheses; the plain `git show-ref` gave the answer.

## (copy from archive 40) Handoff for the next session (written 5:31 PM CT Wednesday 2026-12-30, from the clock)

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

## New session: Michael's instructions, the trade costs analysis (Wednesday 2026-12-30, evening; received about 5:33 PM CT by `date` 18:33 Eastern), saved verbatim

> New session, Wednesday 2026-12-30, evening. Paper trading only. Live is v85. This is a read-only analysis: no code, setting, order or deploy changes.
>
> Read CLAUDE.md, PROJECT_STATE.md's resume note, builds/c2-decisions-index.md and the last handoff in builds/build-c2-log.md. Read the full decisions entries for "reviews", and builds/c2-analysis-2026-12-02-entry-slippage.md for its method and definitions. Save this message word for word.
>
> Goal: show where the money goes on every trade since 2026-12-18, so the strategy chat knows what a real strategy must earn to cover its costs. This is not for tuning the placeholder.
>
> 1. Trades: every position from 2026-12-18 to 2026-12-30, matched buy to sell from Alpaca's fills. Totals must match each day's result to the cent. List any trade you can't match or price.
>
> 2. Split each trade into parts that add up exactly to its result before fees, using the middle of the consolidated bid and ask at each fill's own time (weighted by shares when it filled in pieces):
> - Buying spread: the buy price against the middle price at the buy.
> - Price movement: from the middle price at the buy to the middle price at the sale. For a stop sale, to the stop price instead.
> - Selling spread: the middle price at the sale against the sale price (sales other than stops).
> - Stop slippage: the stop price against the sale price (stop sales only). Say how much of it is spread and how much is the price moving.
> Report fees apart. Also report, outside the sum, how far the buy price was from the signal price, and how much of that was spread and how much was movement.
>
> 3. Give each part in dollars, in cents a trade and as a percent of the money traded, with the median as well as the total. Break it down by:
> - day and session
> - how it was sold: first stop, raised stop, close-out
> - the 9:00 and 9:01 minutes against the rest of session 1
> - narrow, medium and wide spreads, and share price bands
>
> 4. Also answer:
> - The average round-trip cost (both spreads, stop slippage and fees) as a percent. How far must an average trade move in our favor to break even?
> - How many trades were up at least 0.5% at some point and still lost, and what did that cost? The same for 1%.
> - What did time without a stop cost: for shares sold while no stop was in place, the sale price against the stop price that had been there.
> - Are capped entries cheaper than the market orders measured on 2026-12-02?
> - Which three findings matter most for a real strategy?
>
> 5. Mark every figure measured, estimated or guessed. Say how sure the results are given the number of trades, and what paper trading can't show about live costs (fills, partial fills, spread).
>
> 6. Limits: read only, with the market closed. Stop any reads before 7:30 AM CT Thursday. Use Alpaca's historical market data through a script with pauses between requests, a limit on retries and growing waits. If the consolidated data isn't available without a paid plan, stop and tell me what is, with pricing. Never print account fields or activity descriptions.
>
> 7. Save the report as builds/c2-analysis-2026-12-30-trade-costs.md, and keep the script in builds/session-tools so later days can be added, 2026-12-31 as its own group because positions are 500 dollars from then. One group 2 review, up to three rounds: it recomputes at least 20 trades on its own and checks that the parts add up.
>
> 8. Log it, update the handoff (keep Thursday's three wait commands at the top) and commit. I approve pushing this work's commits on main to GitHub: the report, the script, the log and the handoff. Fetch first and require "SECRET SCAN (push): clean". If the push is refused, stop and send me the exact refusal.
>
> Then send me one message: a table of the parts (dollars, cents a trade, percent), the break-even figure, the three findings, how sure you are, and "safe to clear".

**Builder's reading (not Michael's words):** a one-time, read-only analysis; it adds no decision to the decisions file. The yes to pushing covers this work's commits on `main` (the report, the script, the log and the handoff), nothing else.

## The trade costs analysis: done, group 2 PASS in round 3 (written 6:30 PM CT Wednesday 2026-12-30, by `date` 19:29 Eastern)

The report is `builds/c2-analysis-2026-12-30-trade-costs.md`. Read only; no worker code, setting, order or deploy changed. Research input for a human decision, never an instruction to act.

- **The numbers (measured unless marked):** 488 trades on 8 days (2026-12-18 to 12-30), 99,360.55 dollars bought, -45.86 before fees. Every trade matched and priced; every day ties to Alpaca's fills and that day's review to the cent. Buying spread -38.94, price movement +24.395, selling spread -18.635, stop slippage -12.68, fees -2.17 (Wednesday's 0.27 estimated). Round-trip cost 72.43 dollars, 0.073% of the money traded: the break-even move.
- **Data:** Alpaca's free plan gives consolidated ("sip") history once it is 15 minutes old. Nothing was bought.
- **Scripts, in `builds/session-tools/`:** `trade-costs-fetch.mjs` (the reads), `trade-costs.mjs` (the tables, no network), `trade-costs-core.mjs` (the arithmetic). What bounds the fetch: 4 tries a request, waits of 2, 4 and 8 s, 350 ms between market-data requests and 2 s between account requests, 50 pages a list, 45 minutes a run, and no reads from 7:30 AM to 3:30 PM CT on weekdays.
- **Review, group 2, three rounds:**
  - Round 1 on `ee36ac4`: CHANGES REQUIRED. 43 trades recomputed from the reviewer's own reads, all equal. Four claims in words went too far or lacked their marks.
  - Round 2 on `93c23c6`: CHANGES REQUIRED. All 488 trades recomputed from the kept data, all equal. Finding 3's new headline overstated.
  - Round 3 on `eeb58a1`: PASS. All 488 again equal. Three wording notes left as they are; the report was not changed after the PASS.
- **Found between rounds 2 and 3 by the builder's advisor, not by a reviewer:** the headline table's rounded parts added to -45.87, so two parts now show a tenth of a cent; and the capped-entries section now states its wide band and that 38 of the 39 market orders over 0.5% were one stock (JEM).
- **Slips:** early commands this session used `cd` with chained commands, and one used a shell loop, against the one-plain-command rule; stopped once entries 123 and 128 were read. **Guard refusals: 1**, the builder reading its own background command's output file (rule d); not worked around. The reviewers had none.

## Handoff for the next session (written 6:30 PM CT Wednesday 2026-12-30, by `date` 19:29 Eastern)

It replaces the handoff of 5:31 PM CT. Paper trading only; research input for a human decision, never an instruction to act.

**1. THURSDAY 2026-12-31'S THREE WAITS: NOT STARTED. Start them before 10:25 AM CT Thursday.** A regular day (close-out 2:45 PM). Copy `builds/session-tools/phase-wait.mjs` into the session's own scratch folder, then start each as its own background command, no trailing `&`, with that folder's full path in place of SCRATCH (times are UTC):
- `node SCRATCH/phase-wait.mjs thu-midday 2026-12-31 midday 2026-12-31T16:30:30Z 30 300 2026-12-31T19:30:00Z 2026-12-31T19:32:00Z` (then `builds/midday-review-brief.md`);
- `node SCRATCH/phase-wait.mjs thu-midday2 2026-12-31 midday2 2026-12-31T18:30:30Z 30 300 2026-12-31T20:30:00Z 2026-12-31T20:32:00Z` (the same brief);
- `node SCRATCH/phase-wait.mjs thu-eod 2026-12-31 summary 2026-12-31T21:05:30Z 30 300 2027-01-01T03:00:00Z 2027-01-01T03:02:00Z` (then `builds/daily-review-brief.md`).

**2. `go` on Thursday:** it works until about 12:29:50 PM CT since v85, if the 10:30 list was in place by 12:20 and the worker does not restart after 12:20. With no `go` by 12:30: no 12:30 list, no alert, the first pause stays on, and a later `go` (until 2:00 PM) trades the 10:30 list.

**3. Live: v85** (`main` at `b68ecf4`), not traded yet; its first session is Thursday. Rollback goes to `rollback-v84` (`3503d3b`), then `rollback-v83`, `rollback-v82`, `rollback-v81`. In market hours any deploy or rollback needs Michael's written yes. Nothing waits to be merged or deployed.

**4. Thursday is approved:** position 500 (a stress test), loss stop 500, 100 orders a minute, borrowing cap 1; bracket 1/2, exit pairs on, capped 0.20, trail uncapped. Thursday evening's post will suggest 500 again. Friday 2027-01-01 has no session.

**5. For Thursday's reviews:** the 500-dollar items and the 12:30 list note at the top of both briefs (entry 245); entry 244's item 6 at every close-out; option Q cases that needed a second look; do not reuse the close-out line of Monday's `analyze.mjs`.

**6. The trade costs report, if Michael asks to go on with it:**
- **Adding Thursday as its own group:** after about 7:30 PM CT, follow the header of `builds/session-tools/trade-costs-fetch.mjs`, then run `trade-costs.mjs` with "500 dollars a position=2026-12-31". The kept data is only in this session's scratch folder; if it is gone, the older days must be read again (about 2 minutes a day) or Thursday reported alone.
- **Wednesday's fee** is 0.27 dollars, estimated; Alpaca had not posted it at 6:25 PM CT. A later run replaces it in the tables, but the figures typed in the hand-written part (2.17, 72.43 and "estimated") must be checked by hand.

**7. Waiting for Michael, nothing built:** Thursday 2026-12-24's half-day proposals and the runbook's seven notes (group 2); sending the questions to Alpaca and Anthropic (test B is on hold until Alpaca answers).

**8. Disk and processes:** 71 GB free. The review folders are deleted; the kept data for the report stays in this session's scratch folder. No process or wait of this session is running. The logs were archived earlier this evening (split 40 and PROJECT_STATE split 34). PROJECT_STATE.md was not updated for this analysis, because Michael's yes to the push names only the report, the script, the log and the handoff.
