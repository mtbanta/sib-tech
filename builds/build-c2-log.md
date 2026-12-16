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
