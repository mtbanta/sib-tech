**Header of split 36, added 2026-12-24, about 7:35 AM CT, at the session restart (Michael's standing archiving rule: at every session restart; the live log holds only open work and recent entries).** This file is the running C2 log; new entries go at its end.

- **Michael's decisions in force are in `builds/c2-decisions-in-force.md`,** each once, word for word, with its date and the archive and heading it came from, followed by the superseded and the spent ones. This log carries no copies of older decisions of his.
- **The archives.** The whole log as committed at `5a4b748` is in `builds/build-c2-log-archive-36.md`, byte for byte after an index of its headings; every archive and what it holds is listed in `builds/build-c2-log-index.md`. "The C2 log" means this file and all its archives.
- **Kept here, as copies (byte for byte apart from the "(copy from archive 36) " prefix on each heading; originals stay in archive 36):** the database outage fix's record (its review result goes to Michael today), Michael's yes to the resume fix, and the handoff of 7:12 AM CT Thursday 2026-12-24.
- **Not kept here, in archive 36:** Tuesday evening's and Wednesday's builds and reviews, Wednesday 2026-12-23's three trading reviews, the earlier handoffs, and Michael's decisions of entries 234 to 240.

## (copy from archive 36) The database outage fix: group 1 PASS in round 2 (night of Wednesday 2026-12-23 to Thursday 2026-12-24)

Paper only. Nothing merged, nothing deployed. Branch `db-outage-2026-12-23`, `54d0e15`, built on the next release's code (`6b26971`), under Michael's yes of entry 240.

- **What it does:** (1) at the two pauses and after the afternoon window, the close-out waits at most 2 s for the database, then sells through the usual checked path; new entries are refused by the clock until the pause and its flat mark are saved. (2) In `syncOrders` a failed or hanging save no longer holds up protection; the save goes to memory at once and is tried again. (3) The outage alert says what is really running and names stocks with no working stop.
- **Time without a stop, simulator, stop lost at 10:30:10:** database down 10:28 to 10:31, 72 s before and 0 now; to 10:33, 192 s and 0; all day, about 4 h and 0. No sale above the holding in any run.
- **Group 1:** round 1 (`cb8d5b1`) CHANGES REQUIRED, four findings: a slow database made the worker forget the last `stop` or `resume` it had read; the flat mark could stay unwritten, so `go` was refused; alerts untrue in some states; four uncaught breaks. **Round 2 (`54d0e15`) PASS.** Suite 3,381 of 3,381 in the author's run and the review; the throwaway merge with pick 1's fix 3,421 of 3,421. Breaks in round 2: 18 of 19 caught; the survivor cannot change behaviour today.
- **On normal days too:** the order sync's saves, the `closeout_result` row and the timed-out stops' save are not waited on; the clock's entry block runs from a pause's time until its flat mark (no entry allowed today was found refused for more than seconds); the stop flag is read once a sweep, not twice.
- **New alert:** order records that cannot be saved, at most every 10 minutes (it replaces `Step "risk" failed`).
- **What bounds the retries:** pause saves follow the close-out's own tries (20 s growing to 60 s, until the regular close-out); order saves wait 2 s doubling to 30 s (the existing loop).
- **A cost the review measured:** with a very slow database (15 to 29 s an answer), shares from a late fill after the account was flat took 54 to 164 s to be sold, against 53 to 101 s in the base. Such a fill normally has its own stop.
- **Not covered:** a worker restarted during an outage has no day record, so no mid-day sale until the database answers; `stop` and `flatten` are not read during an outage.
- **Size:** about 390 lines changed in the worker, not the 60 to 100 the proposal guessed. Its test file adds about 2 to 3 minutes to a run of the suite.
- **Optional later (tests only):** a test for the surviving break. A rare wording case: `whatRuns` says the loss stop is running on any approved day in session, untrue if arming had failed too.

**Two proposals for Michael, not built (new money behavior, group 1, each needs a yes):**
1. **The regular close-out when the database hangs.** Its exact-time timer is not set from memory while a pass hangs, so that close-out can start late. Measured with first sales accepted: the same as today; with first sales refused and a 10 to 30 s hang: from 65 s earlier to 20 s later than today's code. The change would set that timer from memory too.
2. **`resume` after a loss stop, then a database failure.** The worker forgets the `resume` and sells whatever is held (after 7 s in the review's case; today's code does the same after 12 s). The change would remember the `resume`, so the loss stop would sell again only if the loss reached the limit again.

**Guard refusals:** none. **Slips:** long outputs saved by the harness outside the project (none opened), reads without the time-limit script, a process list of the whole Mac by the reviewer, one hung test process of the author's (stopped by its id).

## (copy from archive 36) Michael's yes to the resume fix; the regular close-out gap stays as it is; wrap up for a restart (Thursday 2026-12-24, morning; received about 7:10 AM CT by `date` 08:10 Eastern), saved verbatim

```
Yes: build the fix that makes the worker remember my resume after a daily loss stop, even if the database then fails. Its own branch, group 1, unmerged until after today's switch-back. Leave the regular close-out gap as it is. Record both in the decisions file.

Then wrap up for a restart now: log, update the handoff and PROJECT_STATE.md (today's waits at the top with exact commands, then the after-close plan, with this new fix last in the merge order), push (fetch first), stop every process including today's waits, then send "safe to restart". The next session builds the resume fix.
```

What it answers, as the builder put it:

```
Two older gaps remain. I recommend fixing only the second:
1. Regular close-out when the database hangs: leave it as is. It ran on time in the simulator unless Alpaca also refused the first sales. Even then it ranged from 65 seconds earlier to 20 seconds later than today's code.
2. `resume` forgotten after a loss stop: if the daily loss stop fires, you send `resume`, and the database then fails, the worker forgets your `resume` and sells everything held. The fix would make it remember, so it would sell again only if the loss reached your limit again. It would get its own branch and a group 1 review, and stay unmerged until after the switch-back.

Do you approve building the fix that makes the worker remember your `resume` after a daily loss stop, even if the database then fails?
```

**Builder's reading (not Michael's words):** the fix is proposal 2 at the end of "The database outage fix: group 1 PASS in round 2" above; proposal 1 there (the regular close-out's timer set from memory) is not built. Anything the build turns out to need beyond proposal 2 comes back to Michael first. "Today's switch-back" is the one after the 12:00 PM CT close of Thursday 2026-12-24.

## (copy from archive 36) Handoff for the next session (written 7:12 AM CT Thursday 2026-12-24, by `date` 08:12 Eastern)

It replaces the 3:14 PM handoff of Wednesday. Paper trading only. Items 2 to 4 are copied from it, with only item 4's list brought up to date.

**1. FIRST, BEFORE 10:25 AM CT: START TODAY'S TWO WAITS. None is running; Michael had them stopped for the restart.** Today is a half day (close 12:00 PM CT, close-out 11:30 AM CT, last entry 11:00 AM CT, no 12:30 pause). Copy `builds/session-tools/phase-wait.mjs` into the session's own scratch folder, then start each as its own background command, no trailing `&`, with that folder's full path in place of SCRATCH (times are UTC):
- `node SCRATCH/phase-wait.mjs thu-midday 2026-12-24 midday 2026-12-24T16:30:30Z 30 300 2026-12-24T17:50:00Z 2026-12-24T17:52:00Z` (first look 10:30:30 AM CT; then `builds/midday-review-brief.md`);
- `node SCRATCH/phase-wait.mjs thu-eod 2026-12-24 summary 2026-12-24T18:05:30Z 30 300 2026-12-25T00:00:00Z 2026-12-25T00:02:00Z` (first look 12:05:30 PM CT; then `builds/daily-review-brief.md`).

Check `SCRATCH/<name>.result` after any compaction and at least every 30 minutes. If a wait's time has passed when the session starts, start it anyway: it looks at once. After the 10:30 pause, entries need `go` or an approved deploy before 11:00 AM CT.

**THE PLAN AFTER TODAY'S CLOSE (Michael, entries 238 and 241), in this order:**
1. Deploy the switch-back (`main`, close-out at 15; item 2) after the 12:00 PM CT close and the 12:05 summary, and verify its `worker_started` row first.
2. Then merge the waiting branches one at a time, in item 4's order, the full suite after each; the resume fix is last.
3. Deploy them as the next release through the off-hours checker, before 8:00 AM CT Monday 2026-12-28. Its rollback marker points to the switch-back release.

Before any deploy, read every full decisions entry for the areas "deploys" (5 parts) and "money code" (14 parts).

**2. FIRST OF THE RELEASE WORK, THE SWITCH-BACK TO 15 (must not be missed).** After Thursday 2026-12-24's 12:00 PM CT close and the 12:05 summary, and before 8:00 AM CT Monday 2026-12-28, deploy `main` (close-out at 15) through `offhours-deploy.mjs` from a clean clone. No deploy of any kind before it, and none of item 4 is merged before it.
- Before: push; a full suite on `main`; `git diff 33d4afa main -- stacks/cyrus scripts .githooks` must be empty (it is tonight), or hold only changes reviewed later.
- After: `worker_started` must show `closeoutMinutesBeforeClose` 15, no `setting_invalid`, and still `firstEntriesGapSeconds` 3, `liveListTime` 25, `firstEntryMinutesAfterOpen` 30, `liveListSize` 30, `maxOpenPositions` 20, `listCheck` on, `trendPreset` aggressive and `shadowWatch` on (entry 215). The release gets a rollback marker once it has run well.
- **Live until then:** v80 = `closeout-230-2026-12-22` `6bad7a2`, never a rollback target. Rollback order: `rollback-v79` (`0b89767`; none of v80's new pieces), `rollback-v78`, `rollback-v77`, `rollback-v74`. In market hours any deploy needs Michael's written yes.

**3. THURSDAY AFTER THE CLOSE, THE 2:30 COMPARISON.** After the 12:05 PM summary, run `closeout-compare.mjs` from a worktree of `origin/closeout-compare-2026-12-22`. The exact steps are at the top of that file (`git show origin/closeout-compare-2026-12-22:builds/session-tools/closeout-compare.mjs`). It needs one order file a day for the seven days, about 30 seconds each, read with the market closed. Send Michael the comparison with its cautions. It does not have to wait for the switch-back, and the switch-back does not wait for it.

**4. ONLY ONCE THE SWITCH-BACK IS DEPLOYED AND VERIFIED, merge in this order, with the full suite after each merge:**
1. The clock check, with the 2-second cap: `close-clock-check-2026-12-22`, `96824a1` (group 1 PASS).
2. The loss stop with its wording fixes: `loss-stop-stays-2026-12-22`, `e9fa441` (group 1 PASS at `6ba95cf`, group 2 PASS at `e9fa441`).
3. The record-only additions: `sale-records-2026-12-22`, `1a43931` (group 2 PASS).
4. P1 at the 8:55 list: `list-last-good-2026-12-22`, `6749a94` (group 1 PASS).
5. The pauses' never-started read (entry 236): `pause-never-started-2026-12-22`, `915a5c9` (group 1 PASS at `5fde96d`; the 12:30 pause's test added at `915a5c9`, group 1 PASS). It is built on item 4's branch, so it must come after it.
6. The comparison script: `closeout-compare-2026-12-22`, `e8bed5e` (group 2 PASS).
7. `builds/live-readiness.md`: `live-readiness-2026-12-22`, `3c88aab` (every row checked on 2026-12-23, 16 changed, then entry 239's changes; group 2 PASS both times). Update its rows 1 to 3 and 5 when their code goes live, and row 8 (the fix is approved and built, entry 240).
8. (Added Wednesday 2026-12-23, 2:37 PM CT.) The message look (entry 237): `message-look-2026-12-23`, `6b26971` (group 2 PASS at `7f4070f`). Michael approved the look (entry 238). It is built on items 1 to 5, so it comes after them.
9. (Added Wednesday evening.) The paper-test script, not to be run (entry 239): `paper-tests-2026-12-23`, `e6a060e` (group 1 PASS at `ad05968`; only the proposal's wording changed since). Tools, tests and a document; no worker code.
10. (Added Wednesday evening.) Pick 1's fix (entry 240): `leftover-watch-2026-12-23`, `1b5e477` (group 1 PASS in round 2). Built on number 8. It changes the worker and ships in the same release.
11. (Added Wednesday evening.) The database outage fix (entry 240): `db-outage-2026-12-23`, `54d0e15` (group 1 PASS in round 2). Built on number 8. **It conflicts with number 10 in one line of `syncOrders` in `risk.ts`; keep both sides:** `if (!stillBuying) await save(s.clientOrderId, { closedAt: d.now().toISOString() });` (the reviewer's throwaway merge of the two passed 3,421 of 3,421). Taking either side whole loses the other fix. When it goes live, update the failure steps (`builds/runbook-failure-with-positions-open.md`), which describe the worker before it.
12. **LAST: the resume fix (entry 241), NOT BUILT YET** (item 5 below). Its own branch from `54d0e15`, so it comes after number 11. It merges only if it has its group 1 PASS by then; the others do not wait for it.

Items 1 to 5, 8, 10, 11 and 12 change the worker and ship in the next release after the switch-back. Items 1 to 3 change some of the same sale code or its records, so read each merge by eye.

**5. TO BUILD, APPROVED (entry 241): the resume fix.** After the waits are started, on its own branch from `54d0e15` (suggested name `resume-remembered-2026-12-24`), group 1, up to three rounds, stopping at a pass, unmerged until the switch-back is deployed and verified. Today's reviews come first when a wait fires.
- **What is wrong:** the daily loss stop fires, Michael sends `resume`, then the database fails. `enforceDailyLoss` in `stacks/cyrus/src/risk.ts` cannot read the stop flag, falls back on this process's memory that the loss stop fired today (`lossMemory.firedDate`), and sells whatever is held (7 s in the review's case, 12 s in the live code).
- **What was approved:** the worker remembers the `resume`, so the loss stop sells again only if the loss reaches the limit again. Nothing else.
- **Where to look:** `lossStopFromCopy` in `stacks/cyrus/src/worker.ts` already decides from the last copy of the flag (`lastSeenControl`), for the missing-exit check. The alert wording in `whatRuns` (`worker.ts`) describes today's behaviour ("it fired earlier today, so while the database fails it sells whatever is still held") and must be made true again. Entries 227 and 231 (the loss stop fires again while the loss is still past the limit) and the branch `loss-stop-stays-2026-12-22` bear on it.
- The regular close-out gap (proposal 1) stays as it is: do not build it.

**6. Answered:** neither paper test runs; Test B comes back to Michael once Alpaca has answered (entry 239). Rows 7, 6, 29, 27 and 28, 4 and 24 of the ranked list stay as they are (entry 238). The worker's own close-out report is dropped (entry 237). **Waiting for Michael:** today's limits, on Discord (all four were waiting when last looked at, 3:10 PM CT Wednesday; not looked at since); sending the questions to Alpaca and Anthropic (`builds/questions-to-alpaca-and-anthropic.md`).

**7. Guard refusals since the last handoff: none.** Slips: those logged with each piece above.

**8. Disk and processes:** 75 GB free. No worktree but the main checkout; every waiting branch is on GitHub. No process of this session is running. This log is under 1,200 lines; the restart's archiving split of it and of PROJECT_STATE.md is the next session's, after the waits are started.

## New session: Michael's instructions (Thursday 2026-12-24, morning; received about 7:18 AM CT by `date` 08:18 Eastern), saved verbatim

```
New session, Thursday 2026-12-24 (half day: close 12:00 PM CT). Paper trading only. Live is v80 (close-out at 30, so 11:30 AM CT today; one pause at 10:30; last entry 11:00). Rollback-v79 has none of v80's new pieces.

Start: read CLAUDE.md, PROJECT_STATE.md's resume note, the handoff at the end of builds/build-c2-log.md and the decisions-file index (full entries for the areas you touch). Use this session's own scratch folder. The strategy chat has its own clone: fetch before every push, and leave strategy/ alone.

1. Before 10:25 AM CT: start Thursday's waits from the top of the handoff. Confirm they're running.
2. Run the 10:30 and end-of-day reviews as the briefs say (no 12:30 pause today).
3. After the 12:00 PM CT close and the daily summary, follow the plan at the top of the handoff: run the 2:30 comparison script; deploy the switch-back (main, close-out at 15) through the off-hours checker from a clean copy and verify its start row; then merge the waiting branches one at a time with the full suite after each, and deploy them as the next release before 8:00 AM CT Monday 2026-12-28, with its rollback marker pointing to the switch-back release.
4. Open items for me: the database outage fix's review result (anything beyond what I approved comes to me before it stays), the regular close-out proposal, and the 2:30 comparison. Bring them in one short message after the close. the resume-after-loss-stop fix: build it today, group 1, on its own branch.

No deploys during market hours. No new behavior in money code without my yes.

When you stop: log, update the handoff and PROJECT_STATE.md, push (fetch first), disk hygiene, stop every process you started, then send "safe to restart". Subagents get the folder rule word for word.
```

**Builder's reading (not Michael's words):** no new standing decision. It restates entries 238 and 241 and sets today's work. "The regular close-out proposal" was answered at 7:10 AM CT (entry 241: left as it is), so the message after the close only confirms that.

## Session start: both waits running, split 36 and split 30, the resume fix built and in review (written 7:36 AM CT Thursday 2026-12-24, by `date` 08:32 Eastern and the work since)

- **Both waits run in this session** (started 7:19 AM CT, confirmed by their start lines and process ids): `thu-midday` (first look 10:30:30 AM CT) and `thu-eod` (first look 12:05:30 PM CT). A restart ends them; the commands are in the 7:12 AM handoff above.
- **Splits:** this log at `5a4b748` is in archive 36, PROJECT_STATE.md's three Tuesday resume notes are in its archive 30. Both proofs pass (`check-split36.mjs 5a4b748`, `check-ps-split30.mjs 5a4b748`), and `check-decisions-in-force.mjs` passes with entries 234 to 241 now naming archive 36.
- **The resume fix (entry 241): `resume-remembered-2026-12-24`, `85cd0ef`, built on `54d0e15`, pushed, unmerged.** Full suite 3,396 of 3,396 (3,381 before, 15 new) and the type check. Eight deliberate breaks of the changed lines were all caught, one of them the old code. Group 1 round 1 is under way.
  - **What changed:** in `enforceDailyLoss` (`risk.ts`), when the stop flag cannot be read and the loss stop fired in this process today, the last copy of the flag decides. If the copy shows the `resume`, only the loss itself is checked, so it sells again only at or past the limit. If the copy still shows the loss stop, or there is no copy, nothing changed. The outage alert's words (`whatRuns`, `worker.ts`) are true again.
  - **To name to Michael with the result:** (1) the same copy is used for the first check after a restart, so a dip in the account from before the `resume` does not fire the stop when the flag cannot be read; (2) `resume`, then Michael's own plain `stop`, then an outage: the retry no longer sells everything, only the loss check decides; (3) a `resume` that itself could not be saved is still not remembered, as today.
- **The "deploys" area has 6 parts, not 5** as the 7:12 AM handoff says. All six, and all 14 "money code" parts, are read.
- **Slips:** early in the session, one shell loop with a variable in its paths and several commands joined with `;`, against the one-plain-command rule. **Guard refusals:** none.

## The resume fix, group 1 round 1: CHANGES REQUIRED, one missing test; added, round 2 started (written 7:46 AM CT Thursday 2026-12-24, by `date` 08:45 Eastern)

- **Round 1 on `85cd0ef`:** the code is right, no change asked for in `risk.ts` or `worker.ts`; checks 2, 7 and 10 clean. **One blocking finding (B1), in the tests:** nothing caught reading the flag's last copy before the flag instead of after its failed read. With that break, a `resume` saved while the read hangs is missed and everything held is sold (the reviewer's probe: one retry of the sale, 3.75 s without a stop).
- **Beyond Michael's approval: nothing, in the reviewer's judgment.** Using the `resume` in the look-back after a restart follows from what Michael said yes to ("would sell again only if the loss reached your limit again"); worth one line to Michael.
- **Narrow case left as it is (N1, unchanged from before the fix):** after a restart, with a plain `stop` sent after the `resume` and the flag unreadable, a dip from before the `resume` can still fire the loss stop.
- **Fixed at `b705da0`, tests only:** B1's test, and two for the look-back through the whole worker (the reviewer's optional N2). Full suite 3,399 of 3,399, the type check clean; nine deliberate breaks, all caught, B1's included. Round 2 is under way on `b705da0`.
- **Reviewer's slips:** one long output saved by the harness outside the project (not opened); decisions parts and source read without the time-limit script; a process check that also listed this session's two waits. **Guard refusals:** none.

## The resume fix (entry 241): group 1 PASS in round 2, unmerged (written 7:56 AM CT Thursday 2026-12-24, by `date` 08:55 Eastern)

- **`resume-remembered-2026-12-24`, `b705da0`: group 1 PASS, no blocking finding.** Number 12, the last, in the 7:12 AM handoff's merge order; merged only after the switch-back is deployed and verified. Full suite 3,399 of 3,399 by the builder and by the reviewer; round 1's finding confirmed closed; the reviewer's ten deliberate breaks all caught.
- **The main risk checked:** with the loss stop's retry gone after a `resume`, does anything still protect a position it had failed to sell? In 16 cases (no outage, refuse, hang, late) the missing-exit check sold it 5 to 10 s after sales worked again, with the time without a stop the same as before the fix.
- **To name to Michael (nothing needs a new yes, in both reviewers' judgment):** when the flag cannot be read, the first check after a start counts today's account value from any saved "off" flag: a `resume` after the loss stop, a `resume` after a plain `stop`, or `load afternoon`. That is what already happens when the database answers.
- **Left as they are, older than this fix:** (1) loss stop, `resume`, plain `stop`, a restart, then the flag unreadable at the first check: a dip from before the `resume` can still fire the loss stop; (2) the outage alert says "I keep running the daily loss stop" even where Michael's plain `stop` can be read and so the loss is not being checked.
- **When it goes live:** check `builds/runbook-failure-with-positions-open.md` against it, with number 11's update.
- **Reviewer's slips:** long reads run without the time-limit script; `cp` used once for a single probe file. **Guard refusals:** none. Both review copies are deleted; 75 GB free.
