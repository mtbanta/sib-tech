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
