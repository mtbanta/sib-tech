**Header of split 28, added 2026-12-16, about 10:22 PM CT (by `date` 22:21), at the session's stop before a restart (Michael's standing archiving rule: at every session restart).** This archive holds the whole C2 log as committed at `2f19f26`, byte for byte, after this header and the index of its headings (levels 2 to 4, outside code fences). Paper trading only; research input for a human decision, never an instruction to act.

- (copy from archive 27) Paging part 2: the reservation and overdraft design and the wake-limit proposal, written for Michael (written 7:31 PM CT Tuesday 2026-12-15, by `date` 19:31)
- (copy from archive 27) Handoff for the next session (written 7:31 PM CT Tuesday 2026-12-15, by `date` 19:31)
- (copy from archive 27) Michael's change of plan: test option Q on the trial day too (Tuesday 2026-12-15, received about 7:51 PM CT by `date` 19:51), saved verbatim
- (copy from archive 27) Trial commit T2 deployed (v76): option Q plus the 2:30 close-out for Wednesday 2026-12-16 (written 8:08 PM CT Tuesday 2026-12-15, by `date` 20:07)
- (copy from archive 27) Handoff for the next session (written 8:08 PM CT Tuesday 2026-12-15, by `date` 20:07)
- New session: Michael's instructions (Wednesday 2026-12-16, received about 10:31 AM CT by `date` 10:31), saved verbatim
- Session start: the waits, the 10:30 review started, split 27 (written 10:34 AM CT Wednesday 2026-12-16, by `date` 10:33)
- Wednesday 2026-12-16 10:30 review (analyst wed-1030, read only), saved in full (written 10:44 AM CT Wednesday 2026-12-16, by `date` 10:43)
  - Wednesday 2026-12-16 mid-day session review (v76, `f9f6d10`: v74 plus option Q pieces 1 and 2, close-out at 30 minutes for today only; normal day; capped entries on at 0.2%; exit pairs on; trail on, uncapped; bracket stop 1%, take-profit 2%; shadow watch on)
    - Lead lines
    - Michael's item 1: option Q's cases
    - Michael's item 2: the shadow watch (day 2 of 3 to 5; records only)
    - Michael's item 3: stall rows
    - Michael's item 4: the close-out setting in the start record
    - The mid-day close-out (10:30, 24 positions)
    - The morning, 8:30 to 10:30 (pass rule)
    - Safety work in the morning
    - The loss stop and the shadow book
    - The Fly machine (8:30 to 10:40; M, Fly's managed Prometheus, 6 queries)
    - Discord volume (8:00 to 10:31; M, 4 reads)
    - Anything that did not behave as designed
    - Reads, refusals, slips
- Slip: the 12:30 review was not started when its wait fired (written 1:37 PM CT Wednesday 2026-12-16, by `date` 13:35)
- Wednesday 2026-12-16 12:30 review (analyst wed-1230, read only), saved in full (written 1:44 PM CT Wednesday 2026-12-16, by `date` 13:42)
  - Wednesday 2026-12-16: second mid-day review (session 2, 11:12 AM to 12:30 PM CT, and the 12:30 close-out)
    - Lead lines
    - Michael's item 1: option Q's cases
    - Michael's item 2: the shadow watch since 10:30 (day 2 of 3 to 5; records only)
    - Michael's item 3: stall rows
    - Michael's item 4: start record
    - The 12:30 close-out (25 positions)
    - Session 2 (11:12:15 to 12:30, pass rule)
    - The two 10:30 items, at 12:30
    - Anything that did not behave as designed
    - Reads, refusals, slips
- The switch-back deployed (v77): `main` with the close-out back at 15 (written 3:12 PM CT Wednesday 2026-12-16, by `date` 15:11)
- Wednesday 2026-12-16 end-of-day review (analyst wed-eod, read only), saved in full (written 3:19 PM CT Wednesday 2026-12-16, by `date` 15:19; first written as 3:30, a guess, corrected before the commit)
  - End-of-day review, Wednesday 2026-12-16 (v76, `f9f6d10`: v74 plus option Q pieces 1 and 2; close-out at 30 minutes, 2:30 PM CT, today only; last entry 2:00 PM): session 3, the 2:30 close-out and the whole day
    - Verdict and lead lines
    - A. The 2:30 close-out against the 2:45 days (trial plan, section 5)
    - The 2:30 regular close-out in full
    - B. Option Q's cases (reported apart from A)
    - C. The shadow watch (day 2 of 3 to 5) and stall rows
    - D. The close-out setting from the stored start rows
    - Session 3 (12:45:50 to 2:30, pass rule)
    - The day's totals (M unless marked)
    - The 3:05 PM summary against Alpaca, to the cent (M)
    - Discord, Healthchecks and the Fly machine (M)
    - Anything that did not behave as designed
    - Reads, refusals, slips
- Michael's decisions of 2026-12-16 evening (Wednesday, received about 10:18 PM CT by `date` 22:18), saved verbatim
- Handoff for the next session (written 10:21 PM CT Wednesday 2026-12-16, by `date` 22:20): stop before a restart

**Header of split 27, added 2026-12-16, about 10:33 AM CT (by `date` 10:33), at the session restart (Michael's standing archiving rule: at every session restart; the live log holds only open work and recent entries).** This file is the running C2 log; new entries go at its end.

- **Michael's decisions in force are in `builds/c2-decisions-in-force.md`,** each once, word for word, with its date and the archive and heading it came from, followed by the superseded and the spent ones. This log carries no copies of older decisions of his.
- **The archives.** The whole log as committed at `f7d822f` (the split 26 header, its copies from archive 26, then every section from "New session: Michael's instructions and decisions (Tuesday 2026-12-15, evening; received about 6:05 PM CT ...)" through the handoff of 8:08 PM CT) is in `builds/build-c2-log-archive-27.md`, byte for byte after an index of its headings; older archives are listed in CLAUDE.md. "The C2 log" means this file and all its archives.
- **Kept here, as copies (byte for byte apart from the "(copy from archive 27) " prefix on each heading; originals stay in archive 27):** every entry from "Paging part 2: the reservation and overdraft design and the wake-limit proposal, written for Michael" (7:31 PM CT Tuesday) to the end: the paging design for Michael, the 7:31 PM handoff (Wednesday's switch-back steps 1 to 8, the waiting list, branches), Michael's change of plan (entry 206), the T2 deploy (v76) and the 8:08 PM handoff. They hold the open work.
- **Not kept here:** the copies from archive 26, Michael's instructions and decisions of 6:05 PM (entry 203), the v75 deploy, option Q pieces 1 and 2 and their reviews, paging B's questions and Michael's answers (entry 205). Each is finished or superseded by the entries kept here; his decisions are in the decisions file; all stay in archives 26 and 27, byte for byte.

## (copy from archive 27) Paging part 2: the reservation and overdraft design and the wake-limit proposal, written for Michael (written 7:31 PM CT Tuesday 2026-12-15, by `date` 19:31)

Michael's answers and message of about 7:12 PM (entry 205). Read only; nothing built. Research input for a human decision, never an instruction to act. Paper trading only. Written by a read-only analyst on throwaway clones of `bfda0bd` (deleted); saved as sent:
- `builds/c2-proposal-paging-reservations-2026-12-15.md` (document 1);
- `builds/c2-proposal-wake-limits-2026-12-15.md` (document 2).

**Key points (the analyst's measurements, M in the simulator or tests; G guesses):**
- **Correction:** the logged "74 at 30 positions" for the close-out retry includes 4 clock reads (a separate Alpaca bucket, never charged to a reservation); the charged worst is 70 at 30, 60 at 20, 50 at 10 (M).
- **The re-sell:** recommended R1, the check counts what its reservation really sent and estimates 3 per gate read and 4 per sale after a refusal; the size stays 15 and becomes the real most (M, prototype: at most 13 with every sale refused, 15 with sales accepted; 2 to 3 refused attempts a check instead of 4).
- **The stuck retry and the overdraft:** a full-path try costs 13, not 10 (one end page per open-orders read); the 38s are tries that cancel and then wait up to 6 s inside the try. Recommended S2: size 13, and a stuck retry that cancels makes one look and ends (the timed-out stop try's existing shape: 1,728 tries, most 12 of 13, M); the sale comes at the next try, about 1.5 to 3 s later (G). Size 13 resolves 3 of the 10 failing tests (M); 2 more (B3 shape, the unclear fresh stop's lookup) need their scenario re-shaped (his yes). A prototype of S2 failed 2 other tests (cause not traced; must be resolved in the build).
- **The close-out retry:** recommended C1, the regular close-out's retry runs one round, whole account, without waiting for its own sales; every close-out retry reserves its form's fixed measured most (about 50) instead of "last cost" (which can be too low: after a cheap try of 11 the next can send 49), under the 60 ceiling; nothing forced before 2:58. C3 (lift the ceiling to 75) would change his ruling of 2026-11-09.
- **The 10 failing tests mapped:** 3 by size 13; 2 by re-shaping after the size decision; 2 (r1-recancel) by the re-cancel guard he approved (entry 205); 2 list-lag and 1 trail-r8 outside these reservations (trail-r8 the same before option B).
- **The wake limits:** the branch's "off" control switched off only the headroom check, leaving the cap of 5, so it did not show the limits can go. A wider probe (576 cases, M) brings rate-limit answers back without them: at Alpaca's refill of 125 a minute, 1 run with rate-limit answers with the headroom check on, 44 runs (3,590 answers) with both off; sale time 20.7 s with them, 33.0 s without. The headroom check does the work; the cap made no difference with it on. Recommended K1: keep both, rewrite the control (no change to trading code).
- The analyst's guard refusal (1), handled under Michael's path-text rule, word for word: "PreToolUse:Bash hook error: [command hook]: folder-guard: refused by rule e (the settings files and the guard are changed by Michael by hand): /Users/mtbanta/Projects/sib-tech/{}" (the `{}` of a `find -exec` looked like a path); it ran a script in its scratch folder that reads only that folder instead. Slips: compound commands, heredoc writes, `sed -i` and `find -delete` on scratch copies, one mixed prototype run (results taken from separate runs).

**Paging part 2 is paused** (entry 205) until Michael answers these two documents and Q is done. The branch stays at `bfda0bd` on GitHub, unreviewed, not merged, not deployed.

## (copy from archive 27) Handoff for the next session (written 7:31 PM CT Tuesday 2026-12-15, by `date` 19:31)

This replaces the handoff of 4:48 PM (copied above from archive 26). Research input for a human decision, never an instruction to act. Paper trading only.

**Live:** Fly **v75**, the **2:30 close-out trial** for Wednesday 2026-12-16: trial commit T `ecd21cf` (v74 `849eb26` plus `CLOSEOUT_MINUTES_BEFORE_CLOSE` 30), branch `closeout-230-trial-2026-12-16`, marker `rollback-trial-230`, **never merged into `main`**. The stored `worker_started` row shows `closeoutMinutesBeforeClose: 30` (M, 00:18:35Z). Rollback during Wednesday if needed: `rollback-v74` (`849eb26`, 15 minutes).

**`main` at `87468df`:** v74's code plus option Q pieces 1 and 2 (merged from `q2-lost-exit-2026-12-15` at `c90e99a`, each piece group 1 PASS in round 1; `git diff c90e99a 87468df -- stacks/cyrus` empty); `fly.toml` reads 15. Not deployed.

**Wednesday 2026-12-16 (the trial day):**
- Limits approved (largest position 250 dollars, loss stop 500, 100 orders a minute, cap 1). The close-out starts at **2:30 PM CT**; the last entry stays 2:00 PM.
- The three waits, from the 4:48 PM handoff (word for word there): copy `builds/session-tools/phase-wait.mjs` into the session's own scratch folder; start each as its own background command from that folder before 10:25 AM CT, confirm each with its process id; after any compaction and at least every 30 minutes, check its `.result` file:
  - `node phase-wait.mjs wed-midday 2026-12-16 midday 2026-12-16T16:30:30Z 30 300 2026-12-16T19:30:00Z 2026-12-16T19:32:00Z` (then `builds/midday-review-brief.md`);
  - `node phase-wait.mjs wed-midday2 2026-12-16 midday2 2026-12-16T18:30:30Z 30 300 2026-12-16T20:30:00Z 2026-12-16T20:32:00Z` (fires on `midday2Flat` yes or `midday2Skipped`);
  - `node phase-wait.mjs wed-eod 2026-12-16 summary 2026-12-16T21:05:30Z 30 300 2026-12-17T03:00:00Z 2026-12-17T03:02:00Z` (then `builds/daily-review-brief.md`).
- **The end-of-day review compares the 2:30 close-out against the 2:45 days** by section 5 of `builds/c2-proposal-closeout-230-trial-2026-12-17.md` (the daily brief does not know the trial; give the analyst that section). The 2:45 comparison days: Monday 2026-12-14 and Tuesday 2026-12-15. It states the setting of the latest stored `worker_started` row. It also watches `governor_stats` for the first close-out try's longer wait on its own sales (up to 2:58 instead of about 13 minutes; group 1's note). One day is one sample; say so beside every comparison.
- No deploys during market hours.

**Wednesday evening, after the 3:05 PM summary: the switch-back deploy** (Michael's instruction: "the switch-back deploy is main with whatever has passed (paging B, Q), with the close-out back at 15 minutes"):
1. The release is `main` (at least `87468df`: v74 plus option Q). Paging B is not in it (paused; entry 205). If anything else is merged into `main` before then, it must have passed its own review, and the combined code reviewed.
2. Before: `rollback-v74` on GitHub at `849eb26` (`git ls-remote origin`); `main`'s `fly.toml` reads `CLOSEOUT_MINUTES_BEFORE_CLOSE = "15"`; fetch, push `main`.
3. A clean clone `--no-local` of `main`'s commit; `npm ci`; the **full suite run alone** (not beside a reviewer's suite: `midday.test.ts`'s 3 s wall-clock check failed once under parallel load tonight); `node_modules` removed; `git status --porcelain --ignored` empty.
4. `offhours-deploy.mjs` check-only, then the deploy, from the clone; log its blob hash.
5. After: the stored `worker_started` row must show **`closeoutMinutesBeforeClose: 15`**; tell Michael. Push the new release's marker `rollback-v76` (or the release number Fly gives).
6. **Rollback after the switch-back: `rollback-v74` (`849eb26`, 15 minutes), never v75, T or `rollback-trial-230`.** Fly's "previous release" will be v75, the 2:30 trial: a habitual rollback to the previous release would bring back a second 2:30 day.
7. **The guard against a second 2:30 day** (2026-11-24's slip): the handoff for Thursday names the switch-back as open until the stored row shows 15; if it is not deployed by 8:00 AM Thursday, Thursday runs at 2:30 and Michael is told at once (no market-hours deploy without his written yes under one of the two exceptions).
8. If the switch-back cannot use `main` (for example a failed suite), deploy `849eb26` (v74) from a clean clone instead, so that 15 is back; Q waits.

**Waiting for Michael's answers (nothing built):**
1. `builds/c2-proposal-paging-reservations-2026-12-15.md` (R1, S2, C1 recommended; the 2 re-shaped tests need his yes).
2. `builds/c2-proposal-wake-limits-2026-12-15.md` (K1 recommended).
3. Paging B resumes only after he answers them (Q is done); then the re-cancel guard is built with a test pinning the re-cancel at about 2.8 s (entry 205), then group 1.
4. For his information: option Q piece 1's try acts only when the symbol has no other open entry (the builder's stricter stand-aside, judged within the design by group 1); otherwise it leaves the entry to today's order sync.
5. Unchanged from earlier: the close-out view age is in the backlog until before live sizes (entry 204 decision 4); the 2026-11-24 Open Issues item on an older remainder's unprotected shares; the K1 tally; the three 2:45 leftovers in five days; "L1" (its definition); the trial tools' paging piece and the deploy checkers onto the helper (entries 196, 197).

**Branches:** `paging-worker-2026-12-15` at `bfda0bd` (paused, unreviewed); `q1-exit-pair-2026-12-15` and `q2-lost-exit-2026-12-15` (merged; kept on GitHub); `closeout-230-trial-2026-12-16` and `rollback-trial-230` (trial only, never merge).

**Guard refusals tonight:** the builder 1 (rule b: a memory file read, about 6:15 PM, word for word: "PreToolUse:Bash hook error: [command hook]: folder-guard: refused by rule b (no path in the home folder outside ~/Projects/sib-tech): /Users/mtbanta/.claude/projects/-Users-mtbanta-Projects-sib-tech/memory/test-runs-save-usage.md"; not worked around); the paging builder 1 (rule a, a background output file; not worked around); the analyst 1 (rule e, `{}` taken for a path; handled under the path-text rule). Slips: the builder's briefs to the first reviewer and the two first builders left out `common-rules.txt` (sent at once after); the builder's own inline `python3` heredocs early in the session (before it read the rule); the piece 2 builder's change to piece 1's route (undone before review).

**Processes and disk:** free space 73 GB at 7:31 PM; the rest in the reply that says "safe to restart".

## (copy from archive 27) Michael's change of plan: test option Q on the trial day too (Tuesday 2026-12-15, received about 7:51 PM CT by `date` 19:51), saved verbatim

In the session, after "safe to restart". His message, word for word:

```
Change of plan: test option Q tomorrow too. Build a new trial commit = main (87468df, with Q) plus the one fly.toml line (close-out 30 minutes before the close), on the trial branch, never merged into main. Group 1 checks the trial commit (up to 3 rounds, stopping at a pass), full suite alone first, then deploy through the off-hours checker from a clean clone before 8:00 AM CT, replacing v75. Confirm the worker_started row shows closeoutMinutesBeforeClose 30. Rollback stays rollback-v74. Wednesday evening's switch-back is unchanged: deploy main with the close-out at 15 and confirm 15. Update the handoff, push, and send "safe to restart". Tomorrow's reviews report Q's cases (each try from the live cancel update, its time without a stop, and any case left to the order sync) separately from the 2:30 comparison.
```

**Builder's notes (not Michael's words):** "on the trial branch": the new trial commit T2 is made on `closeout-230-trial-2026-12-16` by merging `main` into it (no rebase; `ecd21cf` is deployed and cited), so its tree is `main` plus the one `fly.toml` line; it is never merged into `main`. If the merge fails or T2 cannot be deployed by 8:00 AM, v75 (2:30 without Q) stays for Wednesday.

## (copy from archive 27) Trial commit T2 deployed (v76): option Q plus the 2:30 close-out for Wednesday 2026-12-16 (written 8:08 PM CT Tuesday 2026-12-15, by `date` 20:07)

Michael's change of plan of about 7:51 PM CT (entry 206). Research input for a human decision, never an instruction to act. Paper trading only.

- **T2 = `f9f6d10`** on `closeout-230-trial-2026-12-16`: `main` (`808bc57`, whose `stacks/cyrus` equals `87468df`) merged into the trial branch (no rebase; `ecd21cf` is deployed and cited). `git diff 808bc57 f9f6d10` is only `stacks/cyrus/fly.toml` (the 30 and its comment). **Never merged into `main`.** Pushed by name; the marker `rollback-trial-230` moved to `f9f6d10` (a fast-forward). No `rollback-v76` marker is made, on purpose: a 2:30 release must never be a rollback target.
- **The first full suite on the clean clone (run alone): 3,049 of 3,050.** One failure: `midday.test.ts`, "item 4 of 2026-11-16: at most 20 lookups, and a stalled lookup is cut off after 3 s in all" (expected 1 lookup, got 2; 3,015 ms). Alone, `midday.test.ts` passed 8 of 8 (M). The same test failed once in the piece 2 builder's run.
- **Group 1 round 1 (of up to 3) on T2: PASS,** no blocking findings. The reviewer confirmed: the diffs are exactly the setting (against `87468df`) and exactly option Q (against `ecd21cf`; byte for byte the same as `849eb26..87468df`); every Q stand-aside timed from the close-out goes through `protectNow` and `closeoutAt`, so Q stands aside from 2:30 PM CT; no 15 assumed in Q; the earlier trial review holds. **The `midday.test.ts` failure:** a timing flake in messaging-only code that predates Q. In `middayMorningLine` the cut-off is a `setTimeout(left)` scheduled from the event loop's cached clock, which can lag the real clock under load, so the timer can fire before `lookDeadline` and the loop starts a second lookup with time left; option Q cannot make that call (it runs only for a capped entry whose 5 s cancel the worker sent; the test's entries are plain brackets). Not blocking. Backlog, for Michael: re-check the deadline with a small margin (for example `left <= 5`), or loosen the assertion. The reviewer's own full suite: 3,050 of 3,050. Notes: no Q test runs at 30 (coverage only); Wednesday's reviews should check that `q_start` rows after 2:30 PM show a hand-back for the close-out time, never a route. No guard refusals, no slips; the clone left untouched.
- **The deploy suite rerun alone** on the same clone: 3,050 of 3,050, 0 failed; `node_modules` removed; `git status --porcelain --ignored` empty.
- **The checker:** `offhours-deploy.mjs`, blob `4fbd02c12f64`. Check-only: clock closed (next open 2026-12-16 9:30 AM New York), 0 positions, 0 open orders, Wednesday approved with all four limits decided, stop flag off. Deploy: exit 0 at 02:07:44Z (8:07 PM CT).
- **After:** Fly **v76** complete at 02:07:20Z, image `deployment-01M9Y9D6DNJATP1N2T2NFASX0F`. The stored `worker_stopping` row (v75's stop) at 02:07:28Z; the stored **`worker_started` row at 02:07:34Z shows `closeoutMinutesBeforeClose: 30`**, `deploy: true`, the other settings unchanged.
- **Rollback stays `rollback-v74`** (`849eb26`, 15 minutes, no Q). The switch-back on Wednesday evening is unchanged: `main` at 15.

## (copy from archive 27) Handoff for the next session (written 8:08 PM CT Tuesday 2026-12-15, by `date` 20:07)

This replaces the handoff of 7:31 PM above for everything it covers; that handoff's switch-back steps, waiting list, branches and guard tally still apply except where this one changes them. Research input for a human decision, never an instruction to act. Paper trading only.

**Live:** Fly **v76** = T2 `f9f6d10`: `main`'s code (v74 plus option Q pieces 1 and 2) plus the 2:30 close-out, for Wednesday 2026-12-16 only. Branch `closeout-230-trial-2026-12-16`, marker `rollback-trial-230`, never merged into `main`. The stored `worker_started` row shows 30. **Rollback, during Wednesday or after the switch-back: `rollback-v74` (`849eb26`), never v75, v76, T, T2 or `rollback-trial-230`.**

**Wednesday's waits and reviews:** as in the 7:31 PM handoff (the three `phase-wait.mjs` commands, before 10:25 AM CT), plus, by Michael's change of plan: **the reviews report option Q's cases separately from the 2:30 comparison:** each try from the live cancel update (the `q_start` rows: Alpaca's time or the arrival, the lookup's ms, the route, the outcome; `q_walk_skipped` rows), each such case's time without a stop (from Alpaca's cancel of the exits to the pair or sale accepted), and every case left to the order sync (a hand-back, and why). Every `q_start` row after 2:30 PM CT should show a hand-back for the close-out time, never a route (the T2 reviewer's note). Give the analyst option Q's proposal, section 1, for the earlier cases' times (`builds/c2-proposal-option-q-2026-12-15.md`) as the before.

**Wednesday evening, the switch-back** (unchanged by Michael): after the 3:05 PM summary, deploy `main` (at least `87468df`'s code; `fly.toml` at 15) by the 7:31 PM handoff's steps 1 to 8, the full suite run alone; confirm the stored `worker_started` row shows 15 and tell Michael. Since Wednesday already runs Q, the switch-back's only trading change is the close-out back to 15. If `main` cannot be deployed, deploy `849eb26` (v74) instead so that 15 is back.

**New backlog item, for Michael:** the `midday.test.ts` cut-off flake (the morning line's lookup loop; a margin on the deadline or a looser assertion). Messaging only; nothing changed.

**Processes and disk:** in the reply that says "safe to restart".

## New session: Michael's instructions (Wednesday 2026-12-16, received about 10:31 AM CT by `date` 10:31), saved verbatim

His message, word for word:

```
New session, Wednesday 2026-12-16, about 10:31 AM CT. Paper trading only.

Start: read CLAUDE.md, PROJECT_STATE.md's resume note and the handoff at the end of builds/build-c2-log.md (written 8:08 PM CT Tuesday). Use this session's own scratch folder. Live is v76 (f9f6d10): option Q plus the 2:30 close-out trial.

1. The 10:30 close-out has already run. Run the mid-day review now, read only, per builds/midday-review-brief.md, without a wait. Include:
- option Q's cases reported separately (each try started from the live cancel update, its time without a stop, and any case left to the order sync);
- the shadow watch's windows and both opening prices (day 2 of 3 to 5);
- any stall rows;
- a confirmation from the start record that the close-out is set to 30 minutes.

2. Set the two remaining waits from the handoff's commands, as background commands of the session, from a copy of builds/session-tools/phase-wait.mjs in your scratch folder: the 12:30 review and the end-of-day review. The end-of-day review compares the 2:30 close-out against the 2:45 days per the trial plan. Confirm both with process ids. Skip the 30-minute checks (I'm at the Mac); check each wait's log after any compaction.

3. After the 3:05 PM summary: the switch-back per the handoff (deploy main with the close-out at 15 through the off-hours checker; confirm 15 in the worker_started row; rollback stays rollback-v74).

No deploys during market hours. Log everything, push (fetch first). Subagents get the folder rule word for word. Send me the 10:30 review when it's done.
```

## Session start: the waits, the 10:30 review started, split 27 (written 10:34 AM CT Wednesday 2026-12-16, by `date` 10:33)

Research input for a human decision, never an instruction to act. Paper trading only.

- **The waits** (Michael's item 2), copied from `builds/session-tools/phase-wait.mjs` into the session's scratch folder (`waits/phase-wait.mjs`), each its own background command, the handoff's arguments unchanged:
  - `wed-midday2` (the 12:30 close-out; fires on `midday2Flat` yes or `midday2Skipped`; gives up 2:30 PM CT, hard exit 2:32 PM): **process id 65691**, running (M, `ps`).
  - `wed-eod` (the 3:05 PM summary; gives up 9:00 PM CT, hard exit 9:02 PM): **process id 65694**, running (M, `ps`).
  - The 10:30 wait was not set: the close-out had already run (Michael's item 1). The 30-minute checks are skipped by his instruction; each wait's log and `.result` file are checked after any compaction.
- **The 10:30 review** (Michael's item 1): analyst `wed-1030` (read only) started at about 10:32 AM CT with `builds/session-tools/common-rules.txt` (the folder rule word for word), the mid-day brief and his four items (option Q's cases apart, the shadow watch, stall rows, the `worker_started` row's 30).
- **Split 27 of this log and split 21 of PROJECT_STATE.md** (the standing archiving rules, at every session restart): archive 27 holds the whole log at `f7d822f`; the live log keeps copies from the 7:31 PM paging design through the 8:08 PM handoff; PROJECT_STATE's 7:31 PM and 4:48 PM resume notes moved to `PROJECT_STATE-archive-21.md`. Proofs: `check-split27.mjs f7d822f` and `check-ps-split21.mjs f7d822f` ALL CHECKS PASSED; entries 204 to 206 of `builds/c2-decisions-in-force.md` relabelled from "live log" to "archive 27", `check-decisions-in-force.mjs` PASS. CLAUDE.md's archive list now names archive 27 (twenty-eight files).
- **Slip:** the split headers were first written "about 10:50 AM CT", a guess; corrected to 10:33 by `date` before the commit.
- Free space: 75 GB (M, `df`).

## Wednesday 2026-12-16 10:30 review (analyst wed-1030, read only), saved in full (written 10:44 AM CT Wednesday 2026-12-16, by `date` 10:43)

Per Michael's item 1 of 2026-12-16. No wait: the close-out had already run. The analyst's prompt: `common-rules.txt` (the folder rule word for word), the mid-day brief and Michael's four items.

**Builder's notes (not the analyst's words):**
- The text below is the analyst's own saved file (`wed-1030/report.md` in the session's scratch folder), byte for byte. Its message to the builder carried the same sections and figures, laid out in shorter lines.
- **Option Q: no case today.** No capped entry was partly filled and cancelled (0 of 41 cancelled buys had any fill), so Q had nothing to act on; its "after" is still unmeasured.
- **Two items for Michael's eye** (not faults by the design): RLAY's move timed out at 2.0 s, and the move phase's 3,000 ms window ran out before SLS (the brief expects 0 such skips); those two had the worst times without a stop (13.17 s and 10.78 s).
- The analyst's slips (compound commands; reads without the time-limit script; one output the harness saved under the home folder, not opened) and its 0 guard refusals are in its own words at the end.
- **The builder's guard refusal** at about 10:44 AM: a shell command writing this entry was refused, word for word: "PreToolUse:Bash hook error: [node "${CLAUDE_PROJECT_DIR}/.claude/hooks/folder-guard.mjs"]: folder-guard: refused by rule e (the settings files and the guard are changed by Michael by hand): /Users/mtbanta/Projects/sib-tech/items.\n\n**Builder". The text was taken for a path; under the path-text rule the entry was written by this script in the scratch folder instead (`save-1030.mjs`). Count: 1.

### Wednesday 2026-12-16 mid-day session review (v76, `f9f6d10`: v74 plus option Q pieces 1 and 2, close-out at 30 minutes for today only; normal day; capped entries on at 0.2%; exit pairs on; trail on, uncapped; bracket stop 1%, take-profit 2%; shadow watch on)

Analyst wed-1030, read only, about 10:32 to 10:43 AM CT (`date` 10:32:42 at the start, 10:38:12 before writing, 10:42:11 at the last edit). All times CT. Close-out seconds count from 10:30:00 and are on the worker's clock unless marked "Alpaca" or "database"; the gap between the clocks was not measured. M = measured (source given), G = guess (with what would measure it), I = inferred from measured figures. Every comparison with another day is one sample against one sample. Research input for a human decision, never an instruction to act. Paper trading only.

#### Lead lines

- **The 10:30 close-out finished flat** (M: day phase `midday` 10:30:22.954, `middayFlat: yes`; `closeout_result` `flat: true` at 10:30:22.913 database; Alpaca shows 0 positions at about 10:37). 24 positions; last share sold 10:30:22.652 (Alpaca).
- **Pass rule: holds** (M): no rate-limit answers all morning, lowest remaining 179 (reserve 80), no governor refusals, no safety sale needed or delayed, flat at about 10:30:23 (well before 10:35).
- **Option Q: no cases today.** No `q_start`, `q_start_failed` or `q_walk_skipped` row (M). The reason is simple: no capped entry partly filled and was cancelled, so no entry lost its exits, and there was nothing for Q or the order sync to do (details below).
- **Close-out time setting: 30 minutes confirmed** in the latest stored `worker_started` row (02:07:34 UTC Wednesday = 8:07:34 PM CT Tuesday; M).
- **No stall rows** (`alpaca_stall`, `alpaca_stall_ridden`, or any name containing "stall"; M).
- **Shadow watch (day 2 of 3 to 5):** both windows ran clean (61 of 61 and 59 of 59 rounds); both opening prices found for 300 of 300 names; 161 differ, median gap 0.015%, largest JBL 1.752%.
- **Morning:** 116 entries sent, 75 filled, 41 expired unfilled; P and L for the morning -63.18 dollars (M, Alpaca).

#### Michael's item 1: option Q's cases

**No case today (M).** How this was checked:
- **Run log:** today's events hold 28 kinds of row; none is `q_start`, `q_start_failed` or `q_walk_skipped`, and a search for any event name starting with "q" or containing "stall" since midnight returned 0 (M, Supabase, read-only). Both `q_start` and `q_walk_skipped` are in the run log's stored list (`STORED_INFO_EVENTS` in `stacks/cyrus/src/run-log.ts`), and `q_start_failed` is a warn row, so they would have been stored had they fired (M, code).
- **What Q waits for (M, code read):**
  - Q's try (`liveCancelPair`) starts only from `onExitsLost` in `stacks/cyrus/src/worker.ts`, and only when `entryExpiry.cappedCancelSent` is true for that entry.
  - `onExitsLost` is called only from `checkLostExits` in `stacks/cyrus/src/order-stream.ts`. That needs the entry's `filledQty > 0`, both exit legs ended, and nothing filled by any exit.
  - So a capped entry cancelled with 0 shares bought never reaches Q, and writes no `q_start` row, not even a hand-back. Zero rows on a day with no partly filled or late-filled capped entry means "no case", not "Q never ran when it should have".
- **Today's capped entries** (M, `capped_entry` rows and Alpaca's records through `alpaca-orders.mjs`, flat read from midnight to 10:40, `complete: true`, 464 rows, 14 requests):
  - 116 capped entries: 60 filled at once, 15 filled within the limit (all in full), 41 expired with 0 shares filled.
  - Alpaca: 116 buys; 75 filled in full, 41 cancelled; **0 cancelled buys with any shares filled**; **0 buys filled more than 5 s after they were sent** (slowest 4.28 s, median 1.25 s).
  - **The legs reconcile exactly (M, Alpaca):**
    - stop legs cancelled: 65 = 41 (the unfilled entries, all before 10:29:59) + 24 (the close-out);
    - take-profit legs cancelled: 95 = 41 (unfilled entries) + 51 (cancelled when their stop filled) + 3 (ERAS, RLAY, SLS at the close-out);
    - no take-profit filled in the morning.
- **So no entry lost its exits this morning:** no lost exits, no `lost_exit_fast*`, no `capped_partial*`, no `missing_exit*`, no `remainder*`, no `late_notice`, no `sale_*` or `sell_*` rows (M). Nothing was left to the order sync either.
- **The "before"** (option Q's proposal, section 1, `builds/c2-proposal-option-q-2026-12-15.md`): times without a stop 5.33 to 7.63 s for exit pairs (RXO-2, DNTH-12, ORA-4, SLS-7) and 17.25 s for the HIMS-3 market sale. **Today gives no "after" to set against them.** A day with partly filled capped entries is needed to measure Q.
- **After 2:30 PM** (the T2 reviewer's note): any `q_start` row then should show a hand-back for the close-out time. That is for the end-of-day review.

#### Michael's item 2: the shadow watch (day 2 of 3 to 5; records only)

- **`shadow_watch_set`**, stored 8:16:03.347 (database). Universe 5,122. 732 passed the floor and were tradable (13,531 tradable at Alpaca). Size 300, floor 100,000,000 dollars, `maxPrice` 250, smallest average dollar volume 279,308,443, newest bar 2026-12-15, 1 try, 3,125 ms (M).
- **Window "open"** (`shadow_list`, stored 8:45:05.437):
  - Rounds from 8:30:05.221 to 8:45:04.883: 61 of 61 good, none skipped busy, no failed rounds; median 452 ms, longest 815 ms; `minRateRemaining` 197 (M).
  - **Aggressive:** 109 qualified, 30 listed (skips: "not up enough" 191). The list: NVDA SNDK ORCL SHOP LRCX CBRS NFLX WMT BKNG CRWV GM PG UBER VRT RKT LSCC STM VZ PLD TJX CRDO F MDLN NVO BSX NKE SMCI VST T NTSK.
  - **Conservative:** 35 qualified, 30 listed (skips: "not up enough" 264, "not held above the reference" 1). Hold slots 21 of 21 good, 17 needed, `holdGap` false. The list: SNDK ORCL LRCX CBRS WMT PG VRT TJX F MDLN NKE SMCI T NTSK TGT MO EBAY ABNB HWM RBRK CDE KR CPRT DHR GIS GH TWST DECK CHWY AVAV.
  - Overlap with the live list 1; with the provisional 30, 4.
- **`shadow_warmup`**, stored 8:55:04.996: all 25 names reached 12 prints, median 82 s (longest J 563 s, BBIO 314 s, ICLR 300 s) (M).
- **Window "pause1"** (`shadow_list`, stored 10:29:30.462):
  - Rounds from 10:15:04.916 to 10:29:30.022: 59 of 59 good, none skipped busy; median 441 ms, longest 528 ms; `minRateRemaining` 197 (M).
  - **Aggressive:** 26 qualified and listed ("not up enough" 273, "no trade in the window" 1): CRWD AMT VRT IREN PGR F NBIS KHC WMB HPE CLS APLD FTNT CTAS VSAT S GH OKTA VRSK KR SAIL LULU NTSK RIVN BTSG RBRK.
  - **Conservative:** 4 qualified and listed ("not up enough" 296): IREN APLD OKTA NTSK. Hold slots 21 of 21 good.
  - Overlap with the live list 0.
- **Both opening prices** (`shadow_open_compare`, stored 8:45:07.246, 1.8 s after the open window's row; M):
  - **Coverage:** `found` 300 of 300; `unknown` and `none` empty.
  - **Time of the first trade after the open:** 0 to 10 s: 272 names; 10 to 60 s: 16 of 28; 60 to 905 s: 12 of 12 (all spans complete, one page each).
  - **Differences:** `differ` 161 of 300; `medianAbsDiffPct` 0.015; `maxAbsDiffPct` 1.752.
  - **Largest gaps**, as [IEX day bar open, first trade, its seconds after the open]: JBL [292.73, 287.6, 7.3 s] 1.75%; RKLB [55.56, 56.3, 0.3 s] 1.33%; BURL [219.3, 221.73, 2.2 s] 1.11%; AWK [153.02, 154.62, 0.8 s] 1.05%; HWM [234.305, 236.64, 0.9 s] 1.00%; FTNT [176.315, 174.6, 0.1 s] 0.97%; CNP [39, 39.335, 1.1 s] 0.86%; DDOG [190.9, 189.425, 0.5 s] 0.77% (my ranking of `opens`).
  - **Aggressive:** 109 qualified on the day bar, 107 on the first trade; 14 names change. 6 qualify only on the first trade (CEG, IONQ, ABT, CL, RDDT, AFL); 8 only on the day bar (WCN, WMB, NDAQ, D, CNC, CTSH, CMS, BURL). **The 30-name list would not change** (`listAdded` and `listRemoved` empty).
  - **Conservative:** 35 qualified on the day bar, 36 on the first trade; 9 names change. NFLX, DASH, TEAM, SYY and NTAP qualify only on the first trade (NFLX's day bar result was "not held above the reference"); WMT, PG, HWM and BTSG only on the day bar. **The 30-name list would differ by 4 swaps:** NFLX, DASH, NTAP and SYY in; WMT, PG, HWM and AVAV out. AVAV still qualified, so the 30-name cap pushed it out (I).
  - **Cost:** 3 requests, `minRateRemaining` 197, 1,804 ms.
  - **Against day 1** (Tuesday, from the log; one sample each): 167 differ then and 161 now; median 0.019% then and 0.015% now; largest 1.893% then and 1.752% now; aggressive list unchanged now (one swap Tuesday); conservative list 4 swaps on both days.
  - Which price the after-open design uses is Michael's decision, still open. No recommendation.

#### Michael's item 3: stall rows

**None** (M): no `alpaca_stall` or `alpaca_stall_ridden` row, and no event name containing "stall" since midnight. The only warn row today is `order_stream` "authenticating" at 8:25:06.066 at Armed; it was live 0.13 s later (M).

Alpaca was slow at times, though below the stall rows' threshold (M, `sync_slow` rows): 41 order syncs over their time limit; median 3.3 s, longest 10.76 s at 10:00:16 (of which 8.6 s were "older lookups", one by one). The list-and-positions read was up to 5.4 s (8:50 and 9:00). In the close-out, one open-orders read took 2.24 s and one move request timed out at 2.0 s (below). The cause is on Alpaca's side (G: Alpaca's answer times are measured; the cause behind them is not known).

#### Michael's item 4: the close-out setting in the start record

The latest stored `worker_started` row: id 35507, **02:07:34.532 UTC Wednesday (8:07:34 PM CT Tuesday)**, the v76 deploy (M). **`closeoutMinutesBeforeClose: 30`**, so the regular close-out starts at 2:30 PM CT today.

The row's other settings: `deploy` true; `feed` iex; `firstEntryMinutesAfterOpen` 10; `middayPause1` "10:30 AM CT"; `middayPause2` "12:30 PM CT"; `liveListSize` 25; `liveListTime` off; `listCheck` off; `maxOpenPositions` off; `trendPreset` conservative; `shadowWatch` on; `watchSetSize` 300; `watchMinDollarVolume` 100,000,000; `recentStarts` 1.

No later start: Fly shows v76 (complete 02:07:20Z) live on machine `847319a2d79518` (sjc, started), from the approved Fly script (M). Fly's log buffer now starts at 10:34:34, so it cannot show the morning.

#### The mid-day close-out (10:30, 24 positions)

1. **Time without a stop.** Worst SLS 13.17 s, median 0.33 s, total 41.40 s (M). Each runs from Alpaca's cancel of the stop to the last share sold, both on Alpaca's clock (Alpaca's records).
   - **Over the 5.4 s benchmark: 3 positions,** the three sold at market: SLS 13.17, RLAY 10.78, ERAS 7.21. Their stops lasted until the cancel-all (Alpaca 10:30:09.483). Then they waited for the shares to show free, and for their market sales one after another.
   - **10 moves filled in pieces.** Alpaca cancelled the stop at the first piece (10 `trail_stop_cancelled_at_partial_take_profit` rows): PRM 1.82, DT 1.67, FTI 1.65, DTM 1.41, BBIO 1.09, ORCL 0.75, PNR 0.72, PPL 0.46, ARCC 0.36, KMX 0.31 s.
   - **11 moves filled in one piece** and kept their stop to the fill: 0 s (AXS, BP, BSP, CM, HUBS, ICLR, J, KOD, MOH, PFE, RYTM).
   - Against Tuesday's 10:30 (25 positions; worst UNM 11.68 s, median 0.97 s, total 74.05 s; from the log; one sample each): worst higher, median and total lower.
2. **Leftovers: 3** (M):
   - **SLS, 22 shares:** never moved. It was skipped because the move phase's 3,000 ms send window ran out (`move_phase_skips`). Sold at market: sent 10:30:19.989 Alpaca, filled 22.652 at 10.82.
   - **RLAY, 11 shares:** its move was sent at 03.834, but the request timed out after 2,002 ms ("unclear: The operation was aborted due to timeout", `accepted: false`). Alpaca still listed the old take-profit (`de2b1230`) as "new" at the blind look, and the cancel-all cancelled it. Sold at market: sent 18.124 Alpaca, filled 20.260 at 22.35.
   - **ERAS, 13 shares:** moved and accepted at the floor of 18.08, with the bid at 18.06 (`floorWhy` "under_floor"). It did not fill, so the fallback sold it at market: sent 16.200 Alpaca, filled 16.693 at 18.06.
3. **Market sales below the stop: none** (M). SLS 10.82 against its stop of 10.77; RLAY 22.35 against 22.14; ERAS 18.06 against 18.06 (equal, not below).
4. **Time to last sale: 22.65 s** (due 10:30:00.000, worker's clock, to SLS's fill at 10:30:22.652, Alpaca's clock; the gap between the clocks was not measured).
5. **Time to confirmed flat: 22.91 s.** This uses the `closeout_result` row (`flat: true`, stored 10:30:22.913, database clock) because no `liquidation_result` with `flat: true` was stored: the one at 10:30:21.031 says `flat: false` with SLS still working. The gap between the database clock and the worker's was not measured.

**Sequence** (worker's clock unless marked; M, `closeout_result`):
- Triggered 00.002; sale started 00.301.
- Move phase from 00.899: 23 sends from 01.151 to 04.145, 4 at a time, stopped by the 3,000 ms window.
- Re-reads at 07.146 to 08.874 (positions 710 ms, open orders 861 ms). Cancel-all sent 08.874, answered 09.524.
- Blind look 09.524: the 3 old take-profits were listed "new", so Alpaca's open list was lagging.
- Look at 11.394 found the shares free (`holding: false`, both halves false). Its open-orders read took 2,240 ms.
- Selling step look 14.020. Market sales recorded at 16.265, 18.257 and 20.183 (each sale's own open-orders and positions reads come between them: 767 plus 732 ms, then 1,279 plus 220 ms).
- No `sale_blocked`, `sell_refused`, `sell_failed`, `sale_recheck` or `invalid_free_count` row. No look used a live-update report (`openListAsListed` equal to `openList` on every look).
- `remaining` [], `goneWithoutOwnSale` [], `errors` [] (M).

**Scoring (Michael's rulings of 2026-11-11, 2026-11-18 and split (b) of 2026-12-03):**
- From the cancel-all's answer (09.524) to the end of the look that found the shares free is Alpaca's part (M): the open list lagging, then a slow read. That look's open-orders read ran 11.394 plus 2,240 ms, then its positions read ran from 13.634 for 386 ms, so it ended at 14.020.
- The stack's own part for the first sale (ERAS): 14.020 to 16.265 = **2.25 s, within 5 s** (M, worker's clock). This includes Alpaca's answer times for the selling step's reads (470, 348 and 1,107 ms).
- **Queue waits** (from the selling step at 14.020 to each sale recorded; worker's clock): ERAS 2.25 s, RLAY 4.24 s, **SLS 6.16 s (over 5 s)**. Under the ruling of 2026-11-18 these do not fail the 5-second rule (M; lowest 2.25, median 4.24, highest 6.16).
- **Verdict: no fail.**

**The per-move rows** (M, `take_profit_moved`, 23 rows, reason "mid-day close-out"; Alpaca's records):

| Moves | Accepted | Stop cancelled by Alpaca | Time to fill | Fallback |
|---|---|---|---|---|
| 21 that filled: ARCC, AXS, BBIO, BP, BSP, CM, DT, DTM, FTI, HUBS, ICLR, J, KMX, KOD, MOH, ORCL, PFE, PNR, PPL, PRM, RYTM | yes, all | true for all 21 (10 at a first piece, 11 at the one fill) | 434 to 3,048 ms, median 1,456 ms | none |
| ERAS | yes (answer 580 ms) | false (the cancel-all took it at 09.483) | did not fill | yes, 13 shares at market |
| RLAY | no: "unclear: The operation was aborted due to timeout" after 2,002 ms | null, not known (the cancel-all took the stop at 09.483, by Alpaca's record) | not applicable | yes, 11 shares at market |

- **Not moved:** SLS ("send window of 3000 ms over" in `move_phase_skips`). **The brief expects 0 such skips now**, so this is one.
- **How the moves were priced:** all 23 at the floor (the stop plus 2 cents). By `floorWhy`: 9 "fresh_bid", 7 "stale_quote", 6 "under_floor", 1 "trade".
  - "fresh_bid": ARCC, BP, CM, DT, FTI, ORCL, PPL, PRM, RLAY.
  - "stale_quote": AXS, BSP, HUBS, J, KMX, KOD, MOH.
  - "under_floor": BBIO, DTM, ERAS, ICLR, PFE, RYTM.
  - "trade": PNR.
- **No `move_replace_refused` row.** Every moved fill was at or above its limit (M, Alpaca).
- **Sends** (`move_phase_sends`): first 01.151, last 04.145, span 2,994 ms, 23 requests, at most 4 in flight; stopped by "send window of 3000 ms over".
- **Against Friday 2026-12-04 and proposal E** (one sample each):
  - Moves that sold the whole position: 21 of 24, the same as the Wednesday that proposal E cites.
  - Market sales: 3 (Friday's 10:30 had 12).
  - Cancel-all sent at 08.874 after the trigger (Friday's 10:30: 06.249).
  - Lowest remaining in the close-out minute 179 (Friday: 154 and 172).
- **Timing B:** due to triggered 2 ms; triggered to started 64 ms; started to sale 235 ms; sale to move phase 598 ms (worker's clock).

**The first try's requests** (M, `governor_stats`):
- Row 10:30:20 (covers 10:29:20 to 10:30:20): **122 requests** against Alpaca's 200. Split: `first` 43 (the close-out: 23 moves, the cancel-all, 3 sales and their reads), `routine` 77, `clock` 7; `entry` 0. Lowest remaining 179 against the reserve of 80.
- Row 10:31:20: 68 requests (`first` 5).
- No rate-limit answers, no governor refusals. No retries were needed.

**The pause:**
- Triggered 10:30:00.002. The first "paused for the mid-day cycle" refusal was at 10:30:01.685 (81 such refusals to 10:33:29). The last entry was at 10:26:09, so none was accepted after the pause (M, `orders` and Alpaca).
- Re-screen done 10:30:33.660: 25 names, 23 in and 23 out.
- No deploy, and none is planned. Still paused at 10:36:18 (Fly log: "paused for the mid-day cycle"), as designed: resume only on Michael's `go`.

#### The morning, 8:30 to 10:30 (pass rule)

- **Entries:** 116 sent, from 8:40:03 (first-entry rule at 10 minutes; 229 "first minutes of the session" refusals before it) to 10:26:09. 75 filled, 41 expired unfilled at the 5 s cap (M, Alpaca and `orders`). Highest orders a minute: 12, in the minute to 8:41:19 (`tradesLastMinute`; M).
- **Requests:**
  - Highest in a minute: 122 (the 10:30 row); 91 at most before it (the row at 10:20:04).
  - Rows from 8:31 to 10:31 (M):
    - `requestsLastMinute` sums to **7,900**.
    - The `requestBudget.sent` tags sum to **8,552**, or 8,099 without the clock. By tag: routine 6,504; raise (the trail's stop raises) 1,348; clock 453; entry 198; first 49; P1 and P2 0.
    - **The two do not match.** A likely cause (G): the rows come 59 to 66 s apart, so each row's `sent` counts cover the whole gap since the row before, while `requestsLastMinute` covers only the last 60 s. Checking the code that resets `sent`, or a row-by-row sum against the time gaps, would measure it.
  - Lowest remaining all morning 179 (10:30 row); otherwise 186 at the lowest (M).
- **Refusals** (M, `refusals`):
  - "first minutes of the session" 229.
  - "position limit smaller than one share" 121, all JBL (about 267 dollars against the 250-dollar limit; the price ceiling screens on the last close, and JBL opened at about 293).
  - "already holding this symbol" 105; "paused for the mid-day cycle" 81; "market is closed" 4.
- **Decision times** (M, `self_monitor`): per-minute medians 76 to 154 ms. The longest was 1,295 ms, with a 802 ms queue, in the minute to 8:40:20 (the first entries); stored orders reached 116.
- **Rate-limit errors 0; governor refusals 0; safety sales none needed.**
- **Verdict: holds.**

#### Safety work in the morning

- **Lost exits: 0.** No remainder sales, no blocked sale (no `sale_blocked` row), no `late_notice`, no `sale_recheck` (M).
- **Stops filled: 51.** No position was left without exits after a capped cancel (M, Alpaca).
- **Trail:**
  - 91 stop raises recorded; 75 `stop_raise_ended` rows.
  - 8 `stop_raise_dropped`, "the price or the position changed meanwhile" (for example SLS-6 at 8:54:19 and ICLR-2 at 8:58:50; each after a 10 s wait and 2 requests).
- **Alerts:** the `alerts` channel had 0 posts, so none mentioned Michael (M, Discord).
- **Can a stop trigger while its entry is still filling?** No case to measure: no entry's fills spanned more than 10 s (the slowest whole fill took 4.28 s from sending; M, Alpaca).
- **First entry time:** 8:40:03 (stored order), against the setting of 10 minutes (8:40) from the `worker_started` row (M).
- **Names skipped for price at the screen:** 4 (SAIA, AJG, HUM, RACE) at the 250-dollar ceiling (`screen_price_ceiling`, 8:15:10; M). JBL passed on its last close and was then refused 121 times (above).
- **Held exits of a cancelled entry:** no `held_exits_of_cancelled_entry` row (M).
- **K1 (raised stops that sold):** 51 stops sold before 10:30, and 24 of them were raised stops (Alpaca's `replaces` set; M). **The nine-point check of each was not done** in this review (time).

#### The loss stop and the shadow book

- **Equity:** starting 15,321.70; lowest 15,258.52 at 10:31, after the close-out. Morning P and L -63.18 dollars, against the 500-dollar loss stop: 12.6% of it (M, Alpaca's 1-minute portfolio history and account).
- **Loss-stop shadow:** largest gap 3.26 dollars (row 10:09:50); latest mean difference -0.40 dollars (M, `lossStopShadow`).

#### The Fly machine (8:30 to 10:40; M, Fly's managed Prometheus, 6 queries)

- **CPU burst balance:** full all morning (50,000; lowest 49,999.995 at 10:20). Throttling 0 in every minute.
- **CPU in use:** about 0.9 to 1.9 every 10 minutes, highest 3.45 at 10:31 (G: Fly's units for this metric, hundredths of a CPU second per second, so about 1 to 3.5% of one CPU; the worker's own figure agrees: process CPU 1.3 to 2.5%).
- **Steal:** at most 0.083 (same units). Load average at most 0.3 (8:48). Memory available 306 to 332 MB.
- **Worker's self-monitoring:** event-loop delay longest 123 ms in the minute to 10:31:20 (the close-out); otherwise at most 16.5 ms. Memory used (RSS) at most 185 MB.
- Far from 2026-11-11 (balance 0 at 10:22, throttled 83 to 91%).

#### Discord volume (8:00 to 10:31; M, 4 reads)

- `trading` 23 posts (8 AM hour 5, 9 AM hour 11, 10 AM hour 7), all from the bot.
- `commands` 4: Michael's `status` at 8:14 and the bot's 3 posts.
- `alerts` 0.

#### Anything that did not behave as designed

- **Nothing failed.**
- **Two things to look at (not faults by the design):**
  1. RLAY's move request timed out at 2.0 s, during a slow spell at Alpaca.
  2. The move phase's 3,000 ms window ran out before SLS was sent. The brief expects 0 "send window" skips now, so this is one to note.

  Together they left 2 more positions to market sales, the worst times without a stop today (SLS 13.17 s, RLAY 10.78 s). ERAS's move went to its floor above the bid and did not fill.
- The `midday.test.ts` flake and other backlog items are unchanged.

**Recommended next steps** (for Michael's decision):
- Keep watching for partly filled capped entries, which are what option Q acts on; today had none, so Q is still unmeasured.
- At the end of the day, check that any `q_start` row after 2:30 PM shows a hand-back.
- Compare the 2:30 close-out with the 2:45 days per the trial plan.

#### Reads, refusals, slips

- **Reads:**
  - Supabase: 4 read-only runs (`begin read only` ... `rollback`).
  - Alpaca paper:
    - `alpaca-orders.mjs` once (flat, midnight to 10:40, 14 requests, `complete: true`);
    - 3 GETs: account, positions, 1-minute portfolio history.
  - Discord: 4 GETs (the channel list, then one page per text channel).
  - Fly:
    - `fly-releases.mjs` once;
    - `fly-logs.mjs` once (3 pages);
    - 6 GETs to Fly's managed Prometheus with `FLY_METRICS_TOKEN`.
  - Healthchecks: not read.
  - Keys were read only through Node readers. One script printed key names only, never values.
  - Nothing was posted, sent, changed or restarted.
- **Guard refusals: none.**
- **Errors (not guard refusals):** one `grep` failed with "exceeds complexity limits" (a search of archive 25 for Discord wording). I used a simpler search instead.
- **Slips:**
  1. **Compound commands** where the rules ask for one plain command per call:
     - the first call (`date; cat ...; wc ...; ls ...`);
     - several `grep ... | head` and `head ... | grep` calls;
     - `show.mjs` runs chained with `;` and `echo`;
     - `cat` plus `head` in one call;
     - a `grep` with `cut` and `head`.
  2. **Reads of possibly large output without `timelimit.pl`:** `head -c 15000` of a result file, `cat` of short output files, `sed ... | tail -c | head -c` of a result file.
  3. **That last read's output was too large.** The harness saved it to a file under the home folder (`.claude/projects/.../tool-results/`). I did not open that file; I read the data again through a script in my scratch folder.
  4. **This review's figures went into a draft first:** `/private/tmp/claude-501/s/287672967643/scratchpad/wed-1030/report.md` (scratch only, nothing in the repo).
- **Processes:** the background Alpaca read (task `b10ees1ce`) finished with exit 0; nothing I started is still running.
- **Not done:**
  - the K1 nine-point check of the 24 raised stops that sold;
  - Healthchecks status;
  - per-minute entries filled (only totals given);
  - the morning's decision-to-acceptance time per entry.

## Slip: the 12:30 review was not started when its wait fired (written 1:37 PM CT Wednesday 2026-12-16, by `date` 13:35)

Research input for a human decision, never an instruction to act. Paper trading only.

- **What happened (M, the wait's log and result file):** `wed-midday2` (process id 65691) fired at 12:30:30 PM CT on its first look: `midday2` 18:30:18.167Z, `midday2Flat` yes. The builder did not see it until Michael asked at about 1:35 PM ("why did the 12:30 review not occur?").
- **The cause, the builder's:** each wait was started with a trailing `&` inside its background command, which detached it, so the session's completion notice came at once (when the launching shell exited) and none came when the wait itself ended. With Michael's 30-minute checks skipped, nothing else would have caught it. The wait itself worked as designed.
- **The fix:** the 12:30 review (analyst `wed-1230`, read only) started at about 1:36 PM CT. For the end-of-day wait (`wed-eod`, process id 65694, still running), a watcher runs as a true background command of the session (`waits/watch-eod.mjs`): it checks only the result file every 30 s and ends on its own when the file appears or at 9:05 PM CT, so its completion notice wakes the builder. From now on a wait is started without `&`, so its own end is the notice.
- **Guard refusal (count 1):** the builder's first watcher, a shell `until` loop, was refused word for word: "PreToolUse:Bash hook error: [node "${CLAUDE_PROJECT_DIR}/.claude/hooks/folder-guard.mjs"]: folder-guard: refused by rule b (a word that starts with a variable or command output the guard cannot know): *". Not worked around in the shell; written as the script above (no path outside the scratch folder involved).

## Wednesday 2026-12-16 12:30 review (analyst wed-1230, read only), saved in full (written 1:44 PM CT Wednesday 2026-12-16, by `date` 13:42)

Started late (about 1:36 PM CT; see "Slip: the 12:30 review was not started when its wait fired" above). The analyst's prompt: `common-rules.txt` (the folder rule word for word), the mid-day brief, Michael's four items and the two 10:30 items.

**Builder's notes (not the analyst's words):**
- The analyst saved no report file; the text below is its message to the builder, with its heading levels lowered by one so it sits under this entry. Otherwise unchanged.
- **Option Q: no case again** (0 partly filled cancelled capped entries in session 2).
- **For Michael's eye:** in 2 of 2 close-outs today the move phase ran out of time before the last position (SLS at 10:30, VYLR at 12:30); that position went to a market sale and had the close-out's worst time without a stop. The analyst's reading (inferred from two samples): 4 requests at a time at about 0.5 s each fit about 23 or 24 moves in the 3 s window. Money-touching; nothing is changed without Michael's request.

### Wednesday 2026-12-16: second mid-day review (session 2, 11:12 AM to 12:30 PM CT, and the 12:30 close-out)

Analyst wed-1230, read only. I worked from about 1:35 to 1:42 PM CT (`date` 13:35:35 at the start, 13:41:47 before writing). The review started late, after the second pause had already ended at 12:45:50, so session 3 was trading while I read. Live is v76 `f9f6d10`.

Labels: M = measured (source given), G = guess (with what would measure it), I = inferred from measured figures. All times are CT. Close-out seconds count from 12:30:00 on the worker's clock unless marked "Alpaca" or "database"; the gap between the clocks was not measured. One day is one sample. Research input for a human decision, never an instruction to act. Paper trading only.

#### Lead lines
- **The 12:30 close-out finished flat in about 18 s, and faster than 10:30.** Day phase `midday2` 12:30:18.167 with `midday2Flat` yes, and one `midday2_closeout` row (first try, flat, 0 left) (M).
  - Worst time without a stop: VYLR 5.90 s (10:30: SLS 13.17 s). Median 0.89 s, total 28.17 s across 25 positions (10:30: 0.33 s and 41.40 s across 24) (M, Alpaca).
- **Pass rule for session 2: holds** (M).
  - No rate-limit answers and no governor refusals.
  - Lowest remaining requests 176 against the reserve of 80.
  - No safety sale was needed. The stack's own part of the close-out's one market sale was 1.37 s.
- **Option Q: no case again.** There is no `q_start`, `q_start_failed` or `q_walk_skipped` row since 10:30 (M). No entry lost its exits, so Q had nothing to act on.
- **Shadow watch:** window "pause2" ran clean, 59 of 59 rounds.
- **Stall rows: none.**
- **No `worker_started` row since 10:30.** The latest is still 02:07:34Z (the v76 deploy), so the close-out setting stays 30 (M).
- **The two 10:30 items:**
  - No move request timed out. The slowest answer was 947 ms (M).
  - The move phase again ran out of time before the last position. The skip had a different label this time: VYLR was held with "the sale's read is over 4000 ms old", not "send window of 3000 ms over". The effect was the same: one position went to a market sale, and it had the day's worst time without a stop at 12:30.
- **Session 2 trading:** 44 entries sent, 41 filled, 3 expired unfilled. P and L for the session -14.40 dollars; for the day -77.58 at 12:31 (M, Alpaca).

#### Michael's item 1: option Q's cases
**No case since 10:30 (M).** How I checked:
- **Run log, 10:30 to now (about 1:36 PM):** 18 kinds of row, and none is `q_start`, `q_start_failed` or `q_walk_skipped`.
  - None is `exits_lost`, `capped_partial*`, `lost_exit*`, `missing_exit*`, `remainder*`, `late_notice`, `sale_*`, `sell_*`, `fresh_stop*`, `exit_pair*` or `held_exits*` (a search of all of those returned 0 rows).
  - No row of any level other than info.
- **Why there could be no case (M, code):** Q's try (`liveCancelPair`) starts only from `onExitsLost` in `stacks/cyrus/src/worker.ts`, and only when `entryExpiry.cappedCancelSent` is true for that entry. The partly filled route is `capped_partial_crossed`, also 0 rows.
- **Alpaca's records** (`alpaca-orders.mjs`, flat, midnight to 12:45, `complete: true`, 678 rows, 18 requests; M):
  - Session 2: 44 capped (limit) buys. 41 were filled in full, 3 were cancelled with 0 shares.
  - **No order since 11:12 ended cancelled with any shares filled.** No leg ended part filled.
  - Slowest buy fill 2.96 s after sending, median 0.88 s; none over 5 s.
- **The legs reconcile:**
  - Stops: 28 cancelled (3 unfilled entries plus the 25 at the close-out) and 16 filled.
  - Take-profits: 24 filled (the close-out moves) and 20 cancelled (3 unfilled entries, 16 whose stop filled, and VYLR at the close-out).
- **Nothing was left to the order sync.**
- **"Before" and "after":** the "before" is section 1 of `builds/c2-proposal-option-q-2026-12-15.md` (5.3 to 7.6 s for exit pairs, 17.25 s for the HIMS market sale). Today still gives no "after". A day with partly filled capped entries is needed to measure Q.

#### Michael's item 2: the shadow watch since 10:30 (day 2 of 3 to 5; records only)
- **One window since 10:30:** `shadow_list` "pause2", stored 12:29:30.556 (M).
  - Rounds from 12:15:04.909 to 12:29:30.100: 59 of 59 good, none skipped busy, no failed rounds. Median 432 ms, longest 564 ms. `minRateRemaining` 197. Ceiling 250 dollars, watch set 300.
  - **Aggressive:** 20 qualified, all 20 listed. Skips: "not up enough" 275, "no trade in the window" 4, "above the ceiling" 1.
    - The list: ANT ABT INTC LSCC CHRW VSAT RKLB MRVL NKE STM ANET ON SMCI TER IREN CRDO BMNR LULU IONQ RIVN.
  - **Conservative:** 0 qualified, 0 listed. Skips: "not up enough" 299, "no trade in the window" 1. Hold slots 21 of 21 good, 17 needed, `holdGap` false.
  - Overlap with the live list 0. `overlapWithProvisional30` null.
- **Opening prices:** the one `shadow_open_compare` row of the day is the 8:45 one, already in the 10:30 review. There is no new one.

#### Michael's item 3: stall rows
- **None** (M): no `alpaca_stall`, `alpaca_stall_ridden` or other event name containing "stall" since 10:30.
- Alpaca was slower than the sync's limit at times, below the stall threshold. Session 2 had 14 `sync_slow` rows, at :00, :05 and so on.
  - The longest was 5.30 s at 12:00:15, of which 4.35 s was older lookups; the next was 5.26 s at 11:30:16.
  - The morning had 41 such rows, the longest 10.76 s.
  - One more was 3.36 s at 12:30:07, inside the close-out.

#### Michael's item 4: start record
- No `worker_started` row since 10:30. The latest is id 35507 at 02:07:34.532Z (M).
- Fly (approved script): v76 complete 02:07:20Z, image `deployment-01M9Y9D6DNJATP1N2T2NFASX0F`, machine `847319a2d79518` started in sjc (M).
- The close-out setting stays 30, so the regular close-out is at 2:30 PM today.

#### The 12:30 close-out (25 positions)
1. **Time without a stop:** worst VYLR 5.90 s, median 0.89 s, total 28.17 s (M). Each is measured on Alpaca's clock, from Alpaca's cancel of the stop to the last share sold.
   - **9 moves filled in one piece**, so 0 s: ACN, ANT, AXSM, BE, CRM, DIS, FSLR, HSBC, KOD.
   - **15 moves filled in pieces.** Alpaca cancelled the stop at the first piece (15 `trail_stop_cancelled_at_partial_take_profit` rows): TRMB 3.08, ARCC 2.79, CRWV 2.60, AXTI 2.43, RKLB 1.66, LIND 1.33, STM 1.25, BMNR 1.16, CBRS 1.13, MSTR 1.07, ORKA 1.07, FLEX 0.89, ALKS 0.69, AG 0.68, BCS 0.43 s.
   - **One position over the 5.4 s benchmark:** VYLR, which was never moved.
2. **Leftovers: 2** (M).
   - **VYLR, 3 shares:** held before any move request ("the sale's read is over 4000 ms old", `move_phase_skips`).
     - Its stop was cancelled by the cancel-all at 08.965 (Alpaca).
     - Sold at market: sent at 12.524 (Alpaca), 2 of 3 filled by the look at 14.487, all filled 14.863 at 66.97.
   - **TRMB, 4 shares:** its move was accepted (answer 858 ms) and was part filled when the 3 s fill wait ended.
     - The row is marked `fallback: true` with `fallbackSoldQty` 0.
     - The move itself finished at 08.364 (Alpaca), before the cancel-all at 08.503, so the close-out lists it under `goneWithoutOwnSale`.
3. **Market sales below the stop: none** (M). VYLR filled at 66.97 against its stop of 66.81.
4. **Time to last sale: 14.86 s** (M). From the due time 12:30:00.000 (worker's clock) to VYLR's fill at 12:30:14.863 (Alpaca's clock). The clock gap was not measured. 10:30: 22.65 s.
5. **Time to confirmed flat: 18.12 s** (M). This uses the `liquidation_result` row with `flat: true`, stored 12:30:18.117 (database clock); the clock gap was not measured. 10:30: 22.91 s.

**Sequence** (M, worker's clock, `closeout_result` `timing` and `steps`):
- Due 00.000, triggered 00.001 by the timer, started 00.082, sale 00.317.
- Sale reads: positions at 00.400 (446 ms), open orders at 00.846 (283 ms).
- Move phase 01.129. 24 requests from 01.359 to 04.356 (span 2,997 ms), at most 4 in flight, stopped by "the sale's read is over 4000 ms old".
- Re-reads at 07.356 to 08.502. Cancel-all sent 08.503 and answered 09.153 (10:30: 08.874; Friday 2026-12-04: 06.249).
- Blind look at 09.153: VYLR's old take-profit was still listed "new" (reported cancelled), and only VYLR was still held. The look at 10.300 found the shares free.
- Selling step 11.197. The gate's reads took 422 and 345 ms. VYLR's sale was recorded at 12.566.
- Round 2 looks: partly filled at 14.487, nothing held at 15.388. Round 3 read positions at 17.513.
- `remaining` [], `errors` []. No `sale_blocked`, `sell_refused`, `sale_recheck` or `move_replace_refused` row.

**Scoring** (rulings of 2026-11-11 and 2026-11-18, and split (b) of 2026-12-03):
- Alpaca's part: the cancel-all's answer (09.153) to the end of the look that found the shares free (10.300 plus 685 plus 211 ms = 11.196).
- The stack's own part: 11.196 to 12.566 = **1.37 s, within 5 s**. This includes Alpaca's answer times for the reads.
- Queue wait: one sale, 1.37 s.
- The market sale was slow to fill: 2.34 s from sent to filled, Alpaca's part.
- **Verdict: no fail.**

**The per-move rows** (M, 24 `take_profit_moved` rows with reason "mid-day close-out" at 12:30, and Alpaca's records):
- **All 24 were accepted** and priced at the floor. By `floorWhy`:
  - "fresh_bid" 12: AG, ANT, ARCC, BCS, BMNR, CBRS, CRWV, DIS, HSBC, LIND, ORKA, STM.
  - "stale_quote" 7: ALKS, AXSM, BE, CRM, FSLR, RKLB, TRMB.
  - "under_floor" 3: AXTI, KOD, MSTR.
  - "trade" 2: ACN, FLEX.
  - None is a "fresh_bid" at or above its old limit.
- **Answer times:** 247 to 947 ms, median 558 ms. 0 unclear, 0 refused, 0 timeouts.
- **Fills:** `stopCancelledByAlpaca` true for all 24. Time to fill 390 to 4,092 ms, median 1,871 ms. Every fill was at or above its limit.
- **Moves that sold the whole position: 24 of 25 positions.** That counts TRMB, which finished by its own move before the cancel-all. Market sales: 1 (10:30: 3; Friday's 10:30: 12).

**The first try's requests** (M, `governor_stats`):
- Row 12:30:20: **129 requests** against Alpaca's 200. Split: `first` 46, `routine` 73, `raise` 13, `clock` 8, `entry` 1. Lowest remaining 176.
- Row 12:31:24: 43 requests.
- Rate-limit answers 0, governor refusals 0, no retry.

**The pause and the re-screens:**
- Pause from 12:30:00.056. The last buy was sent at 12:29:31.845 (Alpaca), so no entry was accepted after the pause (M).
- 380 refusals "paused for the second mid-day pause", 12:30:07 to 12:44:55.
- No deploy (`deployedAt` null). Resumed by Michael's `go` at 12:45:50 (M, `midday_pause2`).
- No 5-minute alert: `alerts` was empty.
- `rescreen1`: done at 10:30:33.
  - 25 names, 23 in and 23 out, `newestBarDate` 2026-12-16, ceiling 250.
  - Skipped for price: PRAX, JBL, HEI, TYL, GD, BAP.
- `rescreen2`: done at 12:30:29.161 (screen at 12:30:20.546, 8,604 ms, 1 try), 25 names.
  - In: FRVO, BBIO, LYB, GM, ALC, QXO, WFC. Out: CRWV, BE, MSTR, LIND, BMNR, FSLR, ANT.
  - `newestBarDate` 2026-12-16 (today's partial daily bar), ceiling 250.
  - Skipped for price: PRAX, JBL, HEI, TYL, GD.
  - The stored `live_names` holds these 25 (M).
- **Session 2 traded only its own list.** It traded 25 symbols: rescreen1's 23 names in, plus ARCC and KOD, the 2 morning names it kept (I, from the size of 25 and the in and out lists).

#### Session 2 (11:12:15 to 12:30, pass rule)
- **Pause 1 and the resume:** pause 1 was resumed by `go` at 11:12:14.991 (M, `midday_pause`). Refusals "paused for the mid-day cycle": 1,233, from 10:30:01 to 11:12:14.
- **Entries:**
  - 44 sent, 11:12:18 to 12:29:31. 41 filled, 3 expired with 0 shares (M, Alpaca and `capped_entry`).
  - `capped_entry` rows: 38 "filled at once", 3 "filled within the limit", 3 "expired". Cushion 0.2%, no limit below its signal price, time to fill median 686 ms and longest 1,151 ms.
  - Highest orders a minute: `tradesLastMinute` 11 (row 11:13:25). By Alpaca's sent times, 12 in the calendar minute 11:12.
- **Requests:** highest 129 (the close-out row). Lowest remaining 176, so at least 177 before the close-out. Rate-limit answers 0, governor refusals 0.
  - Tag sums over the rows from 11:10 to 12:32: routine 4,797, raise 841, clock 308, entry 50, first 46.
- **Other refusals since 10:30:** 75 "already holding this symbol".
- **Safety work:** 16 stops filled. No lost exits, remainder sales, blocked sales, late notices or held exits (M).
  - Trail: 5 `stop_raise_dropped`, "the price or the position changed meanwhile" (KOD 3, ANT 2; each 2 requests).
  - The K1 check of raised stops was not done.
- **Loss stop and the shadow book:**
  - Equity 15,258.52 at 11:12, lowest 15,238.44 at 11:36, 15,244.12 at 12:31 (M, Alpaca's 1-minute history).
  - The day stands at -77.58 dollars, 15.5% of the 500-dollar loss stop.
  - Session 2's P and L is -14.40, matching the sum of its fills (M).
  - Loss-stop shadow: largest gap 3.10 dollars over the rows, 0 at 12:31.
- **Fly machine, 11:10 to 12:40** (M, Fly's managed Prometheus, 6 queries):
  - CPU burst balance full (50,000). Throttling 0 in every minute.
  - CPU in use 0.97 to 2.90 (highest at 12:31). Steal at most 0.45. Load at most 0.34. Memory available 300 to 312 MB.
  - The worker's own figures: event-loop delay at most 75 ms (the close-out minute), longest decision 487 ms (row 11:59:35), RSS at most 188 MB.
- **Discord, 10:31 to 12:45** (M):
  - `trading` 15 posts, all from the bot.
  - `commands` 3: Michael's `go` at 11:12:13, the "Resumed" reply, and the "Session 2" summary at 12:30:19.
  - `alerts` 0.

#### The two 10:30 items, at 12:30
1. **Move request timing out at 2.0 s: did not happen again.** All 24 were answered within 947 ms (M).
2. **The move phase running out before every position was moved: happened again, under another label.**
   - VYLR, the 25th position, was held by the read-age limit. That limit is set in code to the send window plus 1 s (`MOVE_VIEW_MAX_AGE_MS = MOVE_SEND_WINDOW_MS + 1_000` in `stacks/cyrus/src/moved-take-profit.ts`; M, code).
   - The sale's positions read was at 00.400, so that limit ran out at about 04.400. The last request went at 04.356, and the 3,000 ms send window from 01.359 also ended at about 04.359. So both limits ran out at nearly the same moment (I).
   - Probable cause (I, from today's two samples): 4 requests at a time with answers of about 0.5 s fit only about 23 or 24 moves in 3 s. At 10:30 there were 23 of 24, at 12:30 24 of 25.
   - (G) This would recur whenever more than about 24 positions are open. Counting the positions and move answer times over several close-outs would measure it.
   - The position left out became the worst time without a stop in that close-out (SLS 13.17 s at 10:30, VYLR 5.90 s at 12:30).

#### Anything that did not behave as designed
- **Nothing failed.**
- **For Michael's eye:** the move phase left the last position unmoved in 2 of 2 close-outs today, as described above. It is not a fault by the design.

#### Reads, refusals, slips
- **Reads:**
  - Supabase: 2 read-only runs (`begin read only` then `rollback`), 15 statements.
  - Alpaca paper: `alpaca-orders.mjs` once (flat, 06:00Z to 18:45Z, 18 requests, `complete: true`), plus 1 GET of portfolio history.
  - Discord: GETs of the channel list and one page per text channel.
  - Fly: `fly-releases.mjs` once, and 6 GETs to the managed Prometheus with `FLY_METRICS_TOKEN`. Fly logs and Healthchecks were not read.
  - Keys were read only by Node readers, and no value was printed. Nothing was posted, sent, changed or restarted.
- **Guard refusal (1), word for word:** "PreToolUse:Bash hook error: [node "${CLAUDE_PROJECT_DIR}/.claude/hooks/folder-guard.mjs"]: folder-guard: refused by rule g (a zsh glob group or qualifier is not read by the guard)".
  - Cause: a `show.mjs` call with a regular expression argument containing parentheses and `|`.
  - I did not run it another way. I ran a narrower SQL query instead (`s2.sql`, statement 0).
- **Slips:**
  1. One early `grep -n -o` of the brief was not run through `timelimit.pl`. Its output was too large, and the harness saved it under the home folder (`.claude/projects/.../tool-results/`). I did not open that file; I re-ran the command through `timelimit.pl` into my scratch folder.
  2. A few short `cat` reads of my own small output files, and one `head -30` of a repo script, were run without the time-limit script.
  3. One `sed` call failed with a syntax error, and I used Read instead.
  4. No compound commands.
- **Not done:** the K1 nine-point check, the comparison of "fresh_bid" fill prices with the bid less 1 cent, Healthchecks, and per-minute fills.
- **Processes:** none started in the background; nothing of mine is running. Files are in `/private/tmp/claude-501/s/287672967643/scratchpad/wed-1230/` (scratch only, nothing in the repo).

## The switch-back deployed (v77): `main` with the close-out back at 15 (written 3:12 PM CT Wednesday 2026-12-16, by `date` 15:11)

Michael's item 3 of 2026-12-16 and the 7:31 PM handoff's steps 1 to 8. Research input for a human decision, never an instruction to act. Paper trading only.

- **The wait:** `wed-eod` (process id 65694) fired at 3:05:30 PM CT: `summary` 21:05:14.163Z (M, its log; its watcher's notice reached the builder at 3:05:42). The end-of-day analyst `wed-eod` (read only) started at about 3:07 PM with `common-rules.txt`, the daily brief, section 5 of the trial plan, and Michael's items (the 2:30 comparison, option Q's cases apart, the shadow watch and stall rows, the setting).
- **Before (step 2):** `rollback-v74` on GitHub at `849eb26` (`git ls-remote origin`); `main`'s `fly.toml` reads `CLOSEOUT_MINUTES_BEFORE_CLOSE = "15"`; `git diff 87468df main -- stacks/cyrus` empty, so the release is v74 plus option Q and nothing else (step 1; paging B not in it). `main` pushed at `3b3884c`.
- **The clone (step 3):** `git clone --no-local` of `main` (`3b3884c`) into the session's scratch folder; `npm ci`; **the full suite run alone: 3,050 of 3,050, 0 failed** (M); `node_modules` removed; `git status --porcelain --ignored` empty.
- **The checker (step 4):** `offhours-deploy.mjs`, blob `4fbd02c12f64`, `--reviewed 3b3884c`. Check-only at 3:09 PM: clock closed (next open 2026-12-17 9:30 AM New York), 0 positions, 0 open orders, Wednesday approved, stop flag off; "all checks passed (outside market hours)". Deploy: exit 0 at 21:10:00.941Z (3:10 PM CT).
- **After (step 5):** Fly **v77** complete at 21:09:45Z, image `deployment-01MA0B03WQMA06FP13ABVMBGQK`, machine `847319a2d79518` started in sjc (M, the approved Fly script). The stored `worker_stopping` row (v76's stop) at 21:09:48Z; **the stored `worker_started` row at 21:09:53.382Z shows `closeoutMinutesBeforeClose: 15`**, `deploy: true`, the other settings unchanged from v76's row. Thursday 2026-12-17's day record shows the limits request sent at 21:10:04Z (status pending, Michael's approval). Marker `rollback-v77` pushed at `3b3884c`.
- **Rollback (step 6): `rollback-v74` (`849eb26`, 15 minutes, no Q), never v75, v76, T, T2 or `rollback-trial-230`.** Fly's previous release is v76, the 2:30 trial.
- **The guard against a second 2:30 day (step 7): closed.** The stored row shows 15, so Thursday's regular close-out is at 2:45 PM CT.
- CLAUDE.md's state line now names v77 (the 8:08 PM line moved to `builds/claude-md-archive-1.md`); PROJECT_STATE has a resume note.

## Wednesday 2026-12-16 end-of-day review (analyst wed-eod, read only), saved in full (written 3:19 PM CT Wednesday 2026-12-16, by `date` 15:19; first written as 3:30, a guess, corrected before the commit)

Started at about 3:07 PM CT after the `wed-eod` wait fired (3:05:30 PM). The analyst's prompt: `common-rules.txt` (the folder rule word for word), the daily brief, sections 1 to 5 of the trial plan, and Michael's items (A: the 2:30 close-out against the 2:45 days; B: option Q's cases apart; C: the shadow watch and stall rows; D: the setting), plus the move phase's last position.

**Builder's notes (not the analyst's words):**
- The text below is the analyst's own saved file (`wed-eod/report.md` in the session's scratch folder), byte for byte; its message to the builder said the same text was saved there.
- **The 2:30 trial (A):** 22 positions, all sold by their moves; last sale 5.99 s, flat 8.53 s, worst time without a stop 3.92 s (Monday 2:45: 7.78, 12.92, 3.88 s; Tuesday 2:45: 19.04, 19.46, 13.93 s). One day against two; the analyst infers the speed came from every move filling, not from the 2:30 time itself. The 15 minutes from 2:30 to 2:45 were worth a few dollars either way on the three days (G, bar closes, not fills). The first try's longer wait on its own sales was not exercised.
- **Option Q (B): no case all day;** no partly filled cancelled entry.
- **The 3:05 summary matched Alpaca to the cent;** the day -26.92.
- **The analyst's slip 1, checked by the builder:** an Alpaca account number reached one of its scratch files and its own tool output (a fee description); it overwrote the file at once. The builder's check (`acct-check.mjs` in the session's scratch folder: reads the number from Alpaca's account through a Node reader and prints only file names and counts) found it in **0 of 927 files** in the scratch folder and `builds/` (M). It is in no repo file, no commit and not in this report.

### End-of-day review, Wednesday 2026-12-16 (v76, `f9f6d10`: v74 plus option Q pieces 1 and 2; close-out at 30 minutes, 2:30 PM CT, today only; last entry 2:00 PM): session 3, the 2:30 close-out and the whole day

Analyst wed-eod, read only. `date` read 3:06:04 PM CT at the start and 3:14:56 PM before writing. All times are Central. Close-out seconds count from 2:30:00 on the worker's clock unless marked "Alpaca" or "database"; the gap between the clocks was not measured. M = measured (source given), G = guess (with what would measure it), I = inferred from measured figures. The morning and session 2 are in the C2 log under "Wednesday 2026-12-16 10:30 review (analyst wed-1030, read only), saved in full" and "Wednesday 2026-12-16 12:30 review (analyst wed-1230, read only), saved in full"; they are cited, not redone. **One day is one sample:** every comparison below is one sample against one sample. Research input for a human decision, never an instruction to act. Paper trading only.

#### Verdict and lead lines

- **The 2:30 close-out was the cleanest close-out of the last three regular ones (M, one sample).** 22 positions, all 22 sold by their moved take-profits, no market sale, no leftover, no cancel of every order needed. Last share sold 5.99 s after 2:30 (Alpaca); confirmed flat at 8.53 s (database). Worst time without a stop BCS 3.92 s, median 0.71 s.
- **Pass rule for session 3 and the close-out: holds (M).** Rate-limit answers 0 all day, governor refusals 0, lowest remaining 178 against the reserve of 80, no safety sale needed, flat.
- **Option Q: no case all day (M).** No `q_start`, `q_start_failed` or `q_walk_skipped` row since midnight, and no buy at Alpaca ended cancelled with any shares filled. Q is still unmeasured.
- **Shadow watch:** three windows today (open, pause1, pause2), all clean; there is no window in the afternoon by design. No stall rows all day.
- **Close-out setting:** today was governed by the stored `worker_started` row of 02:07:34Z (8:07 PM Tuesday), setting 30. **The switch-back is done:** the latest stored row, 3:09:53.382 PM today (id 38222, `deploy: true`), shows 15.
- **The move phase did not leave a position unmoved at 2:30** (it did at 10:30 and 12:30): 22 positions, 22 moves sent in 2.28 s, `stoppedBy` null, no skip row.
- **The 3:05 summary matches Alpaca to the cent on every line checked (M).** Day P and L -26.92 (session 3 +50.66). Equity 15,321.70 to 15,294.78.
- **No alert all day, none mentioned Michael (M).**
- **Michael's action tonight:** the limits post for Thursday 2026-12-17 went to `commands` at 3:10:04 PM, every limit "waiting for you". If any limit is undecided at the open, there is no trading that day.

#### A. The 2:30 close-out against the 2:45 days (trial plan, section 5)

Comparison days: Monday 2026-12-14 and Tuesday 2026-12-15 at 2:45 (their end-of-day reviews in archives 22 and 25; I re-read Alpaca's orders for both afternoons for the 2:30 to 2:45 rows). **Each column is one day: one sample. No permanent change should be read from this.**

| Measure | Wed 2:30 (today) | Mon 2:45 | Tue 2:45 |
|---|---|---|---|
| Positions at the close-out's start | 22 (M) | 17 (M) | 15 (M) |
| Positions held at 2:30 on that day | 22 | 18 (FTI sold by its stop at 2:34:20) (M, Alpaca) | 15 (M, Alpaca) |
| Time to last sale | 5.99 s (M) | 7.78 s | 19.04 s |
| Time to confirmed flat | 8.53 s (M, `liquidation_result` flat true, 14:30:08.529 database) | 12.92 s | 19.46 s |
| Time without a stop: worst / median / total | BCS 3.92 / 0.71 / 21.04 s (M) | DKNG 3.88 / 1.02 / 23.95 s | DKNG 13.93 / 1.40 / 31.24 s |
| Positions with 0 s (moved and filled in one piece) | 9 of 22 | 5 of 17 | 5 of 15 |
| Moves sent / accepted / sold the whole position | 22 / 22 / 22 | 17 / 17 / 17 | 15 / 15 / 14 |
| Moves skipped or held | 0 | 0 | 0 |
| Market sales; leftovers | 0; 0 | 0; 0 | 1 (DKNG 5 shares); 1 |
| Market sales below the stop | none | none | none |
| Alpaca's hold on market sales | no market sale | no market sale | DKNG 0.71 s |
| Move send span (requests, most in flight) | 2,281 ms (22, 4) | 2,742 ms (17, 4) | 1,250 ms (15, 4) |
| Cancel of every order | not sent (nothing left) | sent 08.303 | sent 06.875 |
| Requests in the close-out minute; lowest remaining | 90; 178 (M) | 65; 180 | 94; 187 |
| Rate-limit answers; budget refusals | 0; 0 (M) | 0; 0 | 0; 0 |
| Entries after 2:00 PM | 0 (M, Alpaca: last buy 1:59:38.923) | 0 (last 1:57:36) | 0 (last 1:59:33) |
| Exits filled in the 15 minutes before 2:45 | not applicable (sold at 2:30) | 1 (FTI stop) | 0 |
| "Too close to the close" refusals | 878 (2:00:35 to 2:30:06) | 1,331 | 1,253 |

Monday and Tuesday figures are M, taken from their saved end-of-day reviews (archives 22 and 25), except the rows "Positions held at 2:30" and "Exits filled in the 15 minutes before 2:45", which I measured again from Alpaca's orders (kept script, both reads `complete: true`).

- **The money from 2:30 to 2:45 (G for all three days: IEX one-minute bar closes, not fills; a position whose stop would have triggered is not modelled).** I read Alpaca's IEX one-minute bars for every position held at 2:30 on each day (3 requests):
  - Monday: those 18 positions were worth 3,870.65 at the 2:29 bar closes; holding to 2:45 brought 3,872.55 (FTI's stop and the 2:45 moves): **+1.90 for waiting**.
  - Tuesday: 15 positions, 3,389.03 at 2:30; 3,393.97 at 2:45: **+4.94 for waiting**.
  - Today: the 22 positions sold for 4,706.05 at 2:30 (M, Alpaca fills; 0.94 below the 2:29 bar closes of 4,706.99). At the 2:44 bar closes they would have been worth 4,698.98: **selling at 2:30 was about 7.07 better** today. Most of it is QXO (-2.16), ALKS (-1.86), ORKA (-1.75), ACN (-1.63) and KOD (-1.28; its 2:45 price 135.43 was below its stop of 135.72, so its stop would likely have sold it first) (I, from the bars and fills).
  - So on these three samples the 15 minutes were worth a few dollars either way (I). What would measure it properly: the same reading over many days, with each position's stop simulated against the trades.
- **Why today was faster (I):** every move filled inside the fill wait (last fill 05.993 Alpaca, last send 03.123), so there was nothing left to cancel or sell at market. On Tuesday one partly filled move (DKNG) needed the cancel, the looks and a market sale. Today's speed is about which moves filled, not about 2:30 itself; one day cannot separate the two.
- **The first try's longer wait on its own sales (up to 2:58; group 1's note): not exercised (M).** The close-out sent no sale of its own (`steps.sells` [], no cancel of every order), `waitedMs` 0, one round, no retry; `governor_stats` rows from 2:29 to 2:32 show `closeOutHolds` 0 and `closeOutHeldRetries` 0. So today gives no reading of that wait.

#### The 2:30 regular close-out in full

1. **Time without a stop (M, Alpaca's cancel of the stop to the last share sold, both Alpaca's clock):** worst **BCS 3.92 s**, median 0.71 s, total 21.04 s. In pieces (Alpaca cancelled the stop at the first piece; 13 `trail_stop_cancelled_at_partial_take_profit` rows): BCS 3.92, AG 2.48, ARCC 2.21, ALKS 2.20, AXTI 1.75, QXO 1.74, ALC 1.44, VYLR 1.09, ORKA 1.07, HSBC 1.06, LYB 0.71, STM 0.70, GM 0.67. In one piece, 0 s: ACN, AXSM, BBIO, CBRS, CRM, DIS, FLEX, KOD, WFC. None over the 5.4 s benchmark.
2. **Leftovers: none (M).**
3. **Market sales below the stop: none.** There was no market sale.
4. **Time to last sale: 5.99 s** (due 14:30:00.000 worker's clock to BCS's last fill 14:30:05.993 Alpaca; two clocks).
5. **Time to confirmed flat: 8.53 s** (`liquidation_result` flat true, stored 14:30:08.529 database; two clocks).

- No `sell_refused`, `sell_failed`, `sale_blocked`, `sale_recheck`, `move_replace_refused`, `move_phase_skips`, `move_wait_cap_reached` or `r1_*` row; no warn or error row after 12:45 (M).
- **Sequence (M, `closeout_result`):** due 00.000; triggered by the timer 00.001; started 00.002; sale 00.219 (clock 67 ms, positions 103 ms, open orders 215 ms); move phase 00.604; first replace 00.842, last 03.123 (22 requests, at most 4 in flight, `stoppedBy` null); fills 01.867 to 05.993 (Alpaca); after the wait: clock 06.037, positions 06.106 (1,230 ms), open orders 07.336 (996 ms); `liquidation_result` flat 08.529 and `closeout_result` 08.535 (database); day phase `closeout` 14:30:10.786; Discord "Close-out done: the account is flat." 14:30:10.422.
- The fill wait ended at about 06.03, before its 3 s from the last send (06.12), because every move had filled (I).
- **Per-move rows (M, 22 `take_profit_moved`, reason "close-out"):** all accepted, all priced at the floor (the stop plus 2 cents). `floorWhy`: fresh_bid 13 (ACN AG ARCC BCS DIS FLEX GM HSBC LYB QXO STM VYLR WFC), stale_quote 6 (ALC ALKS AXSM CBRS CRM ORKA), under_floor 3 (AXTI BBIO KOD), trade 0, no_quote 0; none set apart for a bid at or above its old limit. Answer times 158 to 1,436 ms (LYB), median 513 ms; 0 unclear, 0 refused, 0 timed out. `stopCancelledByAlpaca` true for all 22; live updates on. Time to fill 795 to 4,594 ms, median 2,104.5 (two clocks). `fallback` false and backup sold 0 on all 22. Every fill at or above its limit. Fresh_bid fills against the bid less 1 cent: 12 of 13 at or above; GM's average 82.7433 was just under 82.75 (about 2 cents on 3 shares, filled in pieces).
- **Scoring:** no sale of the stack's own, no queue wait; the whole sale was the 22 moves. **No fail.**
- **The move phase and the last position (Michael's question, M):** at 2:30 it did **not** happen. 22 positions, 22 sent, the span from first to last send 2,281 ms, inside the 3,000 ms window; the sale's positions read was at 00.286, so its 4,000 ms read age ran to about 04.29, after the last send at 03.123 (I). At 10:30 (24 positions) and 12:30 (25) it ran out on the last one. With answers of about 0.5 s and 4 at a time, about 23 or 24 moves fit (the 12:30 analyst's inference, I); 22 fit today, which agrees with it but does not prove it (one more sample).

#### B. Option Q's cases (reported apart from A)

**No case all day (M).** How I checked:
- Run log: 0 rows named `q_start`, `q_start_failed`, `q_walk_skipped` (or any name starting "q_") from midnight to 3:07 PM (one query over the whole day).
- Alpaca (kept script, flat, midnight to 3:15 PM, `complete: true`, 935 rows, 23 requests): 201 buys, 156 filled in full, 45 cancelled with 0 shares; **0 buys and 0 sell orders ended cancelled or expired with any shares filled.** No buy took more than 5 s to fill (slowest 4.28 s in the morning; session 3 slowest 3.34 s).
- Session 3: 41 capped entries, 40 filled (34 at once, 6 within the limit), 1 expired with 0 shares (ALKS-5); no `capped_partial*`, `lost_exit*`, `missing_exit*`, `remainder*`, `late_notice` or `exit_pair*` row.
- **After 2:30 PM:** no `q_start` row at all, so none could show a route; the check that each would show a hand-back for the close-out time has nothing to check today (M).
- Nothing was left to the order sync.
- The "before" (section 1 of `builds/c2-proposal-option-q-2026-12-15.md`): 5.33 to 7.63 s without a stop for exit pairs, 17.25 s for the HIMS-3 market sale. Today gives no "after". A day with a partly filled capped entry is needed.

#### C. The shadow watch (day 2 of 3 to 5) and stall rows

- **Windows today: 3, all already reported (M).** `shadow_list` "open" 8:45:05 (61 of 61 rounds), "pause1" 10:29:30 (59 of 59), "pause2" 12:29:30 (59 of 59); `shadow_watch_set` 8:16:03; `shadow_open_compare` 8:45:07 (found 300 of 300, 161 differ, median 0.015%, largest JBL 1.752%); `shadow_warmup` 8:55:05. Details in the 10:30 and 12:30 reviews.
- **The afternoon: no window, by design.** The watch has windows only at the open and before the two pauses (`shadow-watch.ts`, keys "open", "pause1", "pause2"); 0 shadow rows after 12:29:30 (M).
- **Stall rows: none all day (M):** 0 rows named with "stall". Alpaca was slower than the sync's limit at times: 29 `sync_slow` rows in session 3 and the close-out; the longest 6,783 ms at 2:30:08 (older lookups 5,991 ms, 7 lookups), then 6,484 at 2:00:11, 5,853 at 1:30:11, 5,199 at 1:00:12, each just after a half hour (M).

#### D. The close-out setting from the stored start rows

- **Today was governed by** id 35507, 02:07:34.532Z (8:07:34 PM Tuesday), `closeoutMinutesBeforeClose` 30 (M). No start row between it and the close.
- **Latest stored row:** id 38222, **21:09:53.382Z (3:09:53 PM CT today)**, `deploy: true`, **`closeoutMinutesBeforeClose` 15**, other settings as before (M). A `worker_stopping` row (SIGINT) is stored at 3:09:48.111 PM.
- Fly (approved script): **v77 complete 21:09:45Z**, deployment ending `ABVMBGQK`, machine `847319a2d79518` started in sjc (M). Discord `commands`: "Worker started at 3:09 PM CT (paper): new release ABVMBGQK (was 2NFASX0F): a deploy." Fly's log shows the same start line with 15 (M).
- The deploy came after the 3:05 summary and the close; it changes none of the day's records. Healthchecks flipped down at 3:09:10 and up at 3:09:15 (M), matching the deploy (I).

#### Session 3 (12:45:50 to 2:30, pass rule)

- **Resume:** Michael's "Go" at 12:45:46.866 (Discord), stored `command` go 12:45:50.436, reply "Resumed: the second mid-day pause is over." (M). 412 refusals "paused for the second mid-day pause" in all (12:30:07 to 12:45:50).
- **Entries (M, Alpaca):** 41, 12:45:53.712 to 1:59:38.923; 40 filled, 1 cancelled with 0 shares; all limit brackets. Busiest calendar minute 12:46 with 18; `tradesLastMinute` highest 18 (row 12:46:59). 25 symbols. Submit to fill median 1.22 s, highest 3.34 s; the stored `msToFill` median 639 ms, highest 1,602 ms; cushion 0.2%, no limit below its signal price.
- **Requests (M, `governor_stats`):** highest 98 a minute (13:04:45) before the close-out; lowest remaining 184 (13:15:09); close-out minute 90 and 178. Rate-limit answers 0; governor refusals 0; budget refusals 0. Tag sums for session 3: routine 6,357, raise 1,967, clock 397, entry 43.
- **Exits before 2:30 (M):** 18 stops filled (14 raised stops, 4 first stops, per `stop_raise_ended`), 0 take-profits; 22 went to the close-out. From 2:00 to 2:30, 3 stops filled.
- **Trail:** 112 `stop_raise` rows; 8 `stop_raise_dropped`, all "the price or the position changed meanwhile" (ALKS 3, ORKA 2, CBRS, LYB, KOD; each 2 requests) (M). The K1 nine-point check of raised stops was not done.
- **Safety:** no lost exits, blocked sales, fresh stops, late notices or held exits; no row other than info after 12:45 (M).
- **P and L (M, fills):** session 3 **+50.66**; the day **-26.92** (morning -63.18, session 2 -14.40). Equity in session 3 lowest 15,243.61 at 12:47, highest 15,296.29 at 2:30 (Alpaca 1-minute history). The day's lowest 15,238.44 at 11:36 (12:30 review), -83.26, 16.7% of the 500-dollar loss stop. Loss-stop shadow largest gap 2.45 dollars in session 3.
- **Verdict: holds.**

#### The day's totals (M unless marked)

- Entries 201 (116 / 44 / 41 by session), 156 filled, 45 cancelled unfilled. Sells filled 156: bracket stops 85, take-profit legs 67 (all close-out moves), market sales 4 (ERAS, RLAY, SLS at 10:30; VYLR at 12:30).
- Close-outs: 10:30 24 positions (last sale 22.65 s, flat 22.91 s, worst SLS 13.17 s); 12:30 25 positions (14.86 s, 18.12 s, worst VYLR 5.90 s); 2:30 22 positions (5.99 s, 8.53 s, worst BCS 3.92 s). All flat.
- Refusals 8,799 (summed `count`): already holding 5,922; paused for the mid-day cycle 1,233; too close to the close 878; second pause 412; first minutes 229; position limit smaller than one share 121 (all JBL); market closed 4.
- Rate-limit answers 0 all day; lowest budget 176; highest requests 129 (12:30 close-out minute); governor holds 0.

#### The 3:05 PM summary against Alpaca, to the cent (M)

| Summary line | Alpaca or stored records | Match |
|---|---|---|
| 201 entry orders sent, 156 filled | 201 buys, 156 filled (kept script, complete) | yes |
| 156 sells filled | 85 + 67 + 4 = 156 sell orders with fills | yes |
| 65 won, 90 lost, 1 even | recomputed first in, first out by symbol over the fills (each filled sell one trade): 65, 90, 1; no lot left unmatched | yes |
| 8 symbol lines (ORCL -14.22 ... DT -5.15) and 45 more | all 8 match the fills; 53 symbols, each bought and sold the same shares | yes |
| -26.92 from closed trades | fills' cash flow -26.92 | yes |
| Equity 15,321.70 to 15,294.78 | Alpaca `last_equity` 15,321.70, `equity` 15,294.78; 0 positions, 0 open orders | yes |
| Speed 225 / 482 / 2,097 ms over 201 | stored `accept_ms` median 225, 95th percentile 482, max 2,097 | yes |
| Fees 0.70 (SEC 0.69, CAT 0.01) | sells 33,471.75 x 0.0000206 = 0.6895, up to 0.69; CAT up to 0.01 | yes |
| Peak exposure 5,364, 0.35 | control 5,364.11, ratio 0.351 (set 2:00:35 PM) | yes |
| Fresh stops none; capped kept none | no such rows | yes |
| Lowest budget 176; busiest minute 19; held 0; rate-limit 0 | `governor_stats` min `lowestBudget` 176, max `peakTradesPerMinute` 19 | yes |
| Refused 8,799 by reason | sums match; the summary's list leaves out "position limit smaller than one share" (121), as on Monday | yes |
| Pauses, resumes, re-screens; stop flag off; flat | day row phases and Alpaca | yes |

- Tuesday's posted fees: 0.66 plus 0.01 = 0.67, equal to Tuesday's estimate (M). Today's post comes about 7 PM.

#### Discord, Healthchecks and the Fly machine (M)

- Discord, whole day: `alerts` 0; `trading` 58 (20 after 12:45); `commands` 12 (after 12:45: "Go", the resume reply, the 3:09 PM start line and the 3:10 PM limits post). No message mentioned Michael.
- Healthchecks: the worker check is up, last ping 3:13:14 PM; today's only flips are down 3:09:10 and up 3:09:15 (the deploy). "My First Check" is new and unused.
- Fly's managed Prometheus, 12:40 to 3:15 PM (6 queries): burst balance full while trading (lowest 49,999.0 at 1:46); throttling 0 in every minute; CPU in use 0.6 to 2.3 (Fly's units) and steal at most 1.27 (1:22) before the deploy; load at most 0.16; memory available at least 298 MB. **After the 3:09 PM deploy the balance fell to 4,939 at 3:10 and was refilling (5,941 at 3:14)**, the known restart pattern (I); it matters only for a deploy just before trading.
- Worker's own figures in session 3: event-loop delay at most 68.1 ms (1:31:24), slowest decision 494 ms (1:42:45), queue at most 404 ms (2:25:35), RSS at most 190.9 MB.

#### Anything that did not behave as designed

- **Nothing failed.**
- For Michael's eye: none new. The two 10:30 and 12:30 items (the move phase running out on the last position) did not recur at 2:30, with 22 positions.

**Recommended next steps (for Michael's decision; nothing built):** keep comparing the 2:30 result with later 2:45 days before any permanent change (one sample); keep watching for a partly filled capped entry, which option Q needs to be measured.

#### Reads, refusals, slips

- **Reads:** Supabase 4 read-only runs (`begin read only` ... `rollback`), 28 statements. Alpaca paper: `alpaca-orders.mjs` 4 times (today flat, 23 requests; Monday and Tuesday afternoons flat, 6 each; open orders now, 1; all `complete: true`); GETs of the account, positions, FEE activities and 1-minute portfolio history; 3 GETs of IEX one-minute bars from Alpaca's data API. Discord: GETs of the channel list and the three text channels. Fly: `fly-releases.mjs` once, `fly-logs.mjs` once (2 pages), 6 GETs to the managed Prometheus with `FLY_METRICS_TOKEN`. Healthchecks: 1 checks read, 2 flips reads. Keys read only by Node readers; one script printed key names only. Nothing posted, sent, changed or restarted.
- **Guard refusals: none.**
- **Slips:**
  1. **An Alpaca account number reached a scratch file.** My first FEE read printed Alpaca's fee descriptions, which carry the account number; my filter for it was wrong. The line went to `out-alpx.txt` in my scratch folder (and into my own tool output). I overwrote that file without it at once and changed the script to print no description. It is in no repo file and not in this report; a search of my scratch folder for the fee description text then found no file (M).
  2. Three script runs failed on my own bugs (`cmp.mjs` twice, `hc.mjs` once) and were fixed and rerun.
  3. A few short `cat`, `head`, `tail` and `grep -c` reads of my own small output files, `head -40` and `head -30` of two repo scripts, and several `grep -n` searches of repo files were run without the time-limit script.
- **Not done:** the K1 nine-point check of raised stops, per-minute fills.
- **Processes:** none started in the background; nothing of mine is running. Files in `/private/tmp/claude-501/s/287672967643/scratchpad/wed-eod/` (scratch only, nothing in the repo).

## Michael's decisions of 2026-12-16 evening (Wednesday, received about 10:18 PM CT by `date` 22:18), saved verbatim

In the session, after the end-of-day review was sent. His message, word for word:

```
Prepare for a restart (I'm installing the Claude Code update). Save my decisions of 2026-12-16 evening word for word in the C2 log and the decisions-in-force file:
"1. Friday 2026-12-18 test: switch on the after-open list: watch from 8:30, list sent at 8:55 (25 minutes after the open), first entries 9:00 (30 minutes), list size 30, position cap 20, list check on, aggressive preset, all three sessions. Deploy-time settings, group 1, deployed before 8:00 AM Friday. Thursday stays on the normal list (option Q's first full day).
2. Shadow watch, records only (group 2): at each pause, record several reference prices side by side (the window's start 15 minutes before the pause, the day's opening price, the price when the previous list was sent, and the price at the pause), which names each would qualify, and each qualified name's price change 60 and 90 minutes later.
3. A 2:30 close-out week next week as the normal setting, with an explicit end date and the switch-back in the handoff. Check how the 30-minute setting applies on Thursday 2026-12-24 (half day, closing 12:00 CT); Friday 2026-12-25 is closed.
4. Review briefs (group 2): analysts never print Alpaca activity descriptions or account fields; read only the fields needed.
5. Friday's end-of-day review compares both paper opening prices against the official open from delayed full-market data. I decide the opening price after Friday's close."

Note: the strategy chat is setting up its own clone at ~/Projects/sib-tech-strategy tonight. Fetch before every push as the rule says, and leave strategy/ alone.

Then the handoff and PROJECT_STATE.md: live v77 (main, close-out 15, option Q; rollback-v77, then rollback-v74); tonight's work for the new session (items 1 to 4 above); and Thursday 2026-12-17's three wait commands. Split the C2 log if it's due. Push (fetch first), disk hygiene, stop every process, then send "safe to restart".
```

**Builder's notes (not Michael's words; to be checked against the code by the new session before anything is built):**
- Item 1, the builder's reading of the settings in `stacks/cyrus/fly.toml`: `LIVE_LIST_TIME` "25" (8:55 AM CT), `FIRST_ENTRY_MINUTES_AFTER_OPEN` "30" (9:00), `LIVE_LIST_SIZE` "30", `MAX_OPEN_POSITIONS` "20", `LIST_CHECK` "on", `TREND_PRESET` "aggressive"; `SHADOW_WATCH` is already "on". "Watch from 8:30" and "all three sessions" are to be checked against how the watch rounds and the 10:30 and 12:30 re-screens behave with the after-open list on. Thursday 2026-12-17 runs v77 unchanged, so the Friday release is deployed after Thursday's close and before 8:00 AM Friday.
- Not said, so the new session asks Michael before deploying: which settings run after Friday (the normal list again, or the Friday settings kept into the 2:30 week); the 2:30 week's dates (the builder's proposal: Monday 2026-12-21 to Thursday 2026-12-24, the week's last trading day, with the switch-back to 15 after its close); whether item 2 rides in the Friday release (then the combined release gets group 1).
- Item 3 sets aside, for that week only, the standing ruling "the regular close-out at 2:45 PM CT for good" (CLAUDE.md, from the state of 2026-11-24); the switch-back restores it.

## Handoff for the next session (written 10:21 PM CT Wednesday 2026-12-16, by `date` 22:20): stop before a restart

This replaces the handoffs of 8:08 PM and 7:31 PM Tuesday 2026-12-15 (in archive 27) for everything it covers; their waiting list and branches still apply except where this one changes them. Research input for a human decision, never an instruction to act. Paper trading only.

**Live:** Fly **v77** = `main` `3b3884c` (v74 plus option Q pieces 1 and 2), close-out at 15 (2:45 PM CT); the stored `worker_started` row (21:09:53Z) shows `closeoutMinutesBeforeClose: 15`. **Rollback (Michael, tonight): `rollback-v77` (`3b3884c`, the current release), then `rollback-v74` (`849eb26`, 15 minutes, no Q); never v75, v76, T, T2 or `rollback-trial-230`.** Both markers checked on GitHub tonight (`git ls-remote`). Fly's previous release is v76, the 2:30 trial: never roll back to "the previous release".

**Thursday 2026-12-17: the normal list, option Q's first full day at 2:45.** Limits were posted to `commands` at 3:10 PM Wednesday and await Michael's approval (no trading if any limit is undecided at the open). No deploys during market hours. The three waits: copy `builds/session-tools/phase-wait.mjs` into the session's own scratch folder; start each as its own background command from that folder (run in the background by the harness, **with no trailing `&`**: a detached wait's notice came at once on Wednesday and the 12:30 firing went unseen, see "Slip: the 12:30 review was not started when its wait fired"), before 10:25 AM CT; confirm each with its process id; after any compaction and at least every 30 minutes, check its `.result` file:
- `node phase-wait.mjs thu-midday 2026-12-17 midday 2026-12-17T16:30:30Z 30 300 2026-12-17T19:30:00Z 2026-12-17T19:32:00Z` (then `builds/midday-review-brief.md`);
- `node phase-wait.mjs thu-midday2 2026-12-17 midday2 2026-12-17T18:30:30Z 30 300 2026-12-17T20:30:00Z 2026-12-17T20:32:00Z` (fires on `midday2Flat` yes or `midday2Skipped`; the same brief);
- `node phase-wait.mjs thu-eod 2026-12-17 summary 2026-12-17T21:05:30Z 30 300 2026-12-18T03:00:00Z 2026-12-18T03:02:00Z` (then `builds/daily-review-brief.md`).

Each review reports option Q's cases apart (each try from the live cancel update, its time without a stop, every case left to the order sync), the shadow watch (day 3 of 3 to 5: its windows and both opening prices) and any stall rows. **Until item 4's brief change is in, give every analyst Michael's item 4 in its instructions** ("analysts never print Alpaca activity descriptions or account fields; read only the fields needed"); Wednesday's end-of-day analyst printed an account number to a scratch file that way.

**Tonight's work for the new session (Michael's decisions of 2026-12-16 evening, items 1 to 4; entry 207 of `builds/c2-decisions-in-force.md`):**
1. **The Friday 2026-12-18 release (group 1):** `main` with the after-open list switched on in `stacks/cyrus/fly.toml` (the builder's reading, to check against the code first: `LIVE_LIST_TIME` "25", `FIRST_ENTRY_MINUTES_AFTER_OPEN` "30", `LIVE_LIST_SIZE` "30", `MAX_OPEN_POSITIONS` "20", `LIST_CHECK` "on", `TREND_PRESET` "aggressive"; confirm the bounds take 30 and that "watch from 8:30" and "all three sessions" hold). Up to three rounds, stopping at a pass; the full suite alone; deployed **after Thursday's close and before 8:00 AM Friday** through `offhours-deploy.mjs` from a clean `--no-local` clone; confirm each setting in the stored `worker_started` row; push a marker for the new release. Thursday must stay on v77.
2. **The shadow watch's reference prices (group 2, records only):** at each pause, the four reference prices side by side (the window's start 15 minutes before the pause, the day's opening price, the price at the previous list, the price at the pause), the names each would qualify, and each qualified name's change 60 and 90 minutes later. If it rides in the Friday release, the combined release gets group 1.
3. **The 2:30 close-out week next week:** a release with `CLOSEOUT_MINUTES_BEFORE_CLOSE` "30" as the normal setting, with an explicit end date and the switch-back written into that night's handoff (as Wednesday's: confirm 30, then 15, in the `worker_started` row; a guard against a stray 2:30 day after the end date). Check how 30 applies on the half day, Thursday 2026-12-24 (close 12:00 CT, so 11:30 by the setting's design; check the code and the two mid-day pauses on a half day); Friday 2026-12-25 is closed.
4. **The review briefs (group 2):** analysts never print Alpaca activity descriptions or account fields; read only the fields needed (the daily, mid-day and any other brief that reads Alpaca activities or the account).

**Questions for Michael before the Friday and 2:30-week deploys (the builder's, not answered):** which settings run after Friday (the normal list again, or the Friday settings kept into the 2:30 week); the 2:30 week's dates (the builder's proposal: Monday 2026-12-21 to Thursday 2026-12-24, switch-back to 15 after the half day's close); whether item 2 rides in the Friday release.

**Friday's end-of-day review (item 5):** compares both paper opening prices against the official open from delayed full-market data (check first what Alpaca's free plan gives: its full-market bars are delayed); Michael decides the opening price after Friday's close.

**The strategy chat** sets up its own clone at `~/Projects/sib-tech-strategy` tonight: fetch before every push as the rule says (it may push to the same GitHub repo), and leave `strategy/` alone. That folder is outside the builder's folders; never read it.

**Waiting for Michael (unchanged, nothing built):** the paging proposals (R1, S2, C1; the 2 re-shaped tests need his yes) and the wake-limit proposal (K1); paging B resumes only after he answers; the close-out view age in the backlog until before live sizes; the `midday.test.ts` cut-off flake; for his eye, the move phase leaving the last position unmoved at 10:30 (SLS) and 12:30 (VYLR) on Wednesday, not at 2:30 (22 positions); option Q still unmeasured (no partly filled capped entry yet); the earlier items of the 7:31 PM handoff.

**Branches:** as in the 7:31 PM handoff; `closeout-230-trial-2026-12-16` and `rollback-trial-230` stay trial only, never merged.

**Guard refusals this session:** the builder 2 (rule e, printf text taken for a path, about 10:44 AM, handled through a script; rule b, `$(...)` in a watcher loop, replaced by a Node script); the analysts none reported but the account-number slip above. Slips: the split headers' guessed 10:50 (fixed), the 12:30 review started late (detached wait), the end-of-day heading's guessed 3:30 (fixed). All in the log.

**Processes and disk:** free space 73 GB at 10:20 PM; the rest in the reply that says "safe to restart".
