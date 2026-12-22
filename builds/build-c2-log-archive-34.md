**Header of split 34, added 2026-12-21, about 11:20 PM CT, at the session restart (Michael's standing archiving rule: at every session restart).** This archive holds the whole C2 log as committed at `2a134a5` (the split 33 header and its copies from archive 33, then every section from "Split 33 of this log and split 27 of PROJECT_STATE.md" of 8:45 PM through "Handoff for the next session (written 10:50 PM CT Monday 2026-12-21)"), byte for byte after the index of its headings below. History; Michael's decisions still in force are in `builds/c2-decisions-in-force.md`. Proof: `node builds/session-tools/check-split34.mjs 2a134a5`.

- (copy from archive 33) Handoff for the next session (written 7:38 PM CT Monday 2026-12-21, brought up to date about 8:25 PM CT)
- (copy from archive 33) New session: Michael's instructions (Monday 2026-12-21, night; received about 8:38 PM CT by `date` 21:38 Eastern), saved verbatim
- Split 33 of this log and split 27 of PROJECT_STATE.md; Tuesday's waits set (written 8:45 PM CT Monday 2026-12-21, by `date` 21:45 Eastern)
- Piece 1, the documents trim: group 2 PASS in round 2; waits on its branch for Michael (written 9:07 PM CT Monday 2026-12-21, by `date` 22:06 Eastern)
- Piece 3, paging part 2: stopped, main alters the design; measurements and questions for Michael (written 9:10 PM CT Monday 2026-12-21, by `date` 22:09 Eastern)
- Michael's answer on paging part 2: R1, S2, C1 and the two tests, with a stop condition (Monday 2026-12-21, night; received about 9:15 PM CT by `date` 22:15 Eastern), saved verbatim
- Michael's decision: paging part 2 shelved to the backlog, a full-page guard instead (Monday 2026-12-21, night; received about 9:18 PM CT by `date` 22:18 Eastern), saved verbatim
- Michael's two decisions: the guard alerts at 400 counted legs, and the documents trim is approved (Monday 2026-12-21, night; received about 9:21 PM CT by `date` 22:21 Eastern), saved verbatim
- Piece 2, short-position fixes 1 and 2: group 1 PASS in round 1, merged into main (written 9:22 PM CT Monday 2026-12-21, by `date` 22:22 Eastern)
- Michael's decision: the decisions-file index, yes, with rules (Monday 2026-12-21, night; received about 9:22 PM CT by `date` 22:22 Eastern), saved verbatim
- Piece 1, the documents trim: merged into main, the proof passes there (Monday 2026-12-21, night, after 9:22 PM CT)
- Michael's decision: no per-sale fresh check; a live check and a test of the refusal path instead (Monday 2026-12-21, night; received about 9:30 PM CT by `date` 22:30 Eastern), saved verbatim
- Michael's two adjustments to the guard: a group 1 review of the merged close-out lines, and every read of 500 or more alerts (Monday 2026-12-21, night; received about 9:33 PM CT by `date` 22:33 Eastern), saved verbatim
- Michael's change to the guard's alerts at 500 or more: at most one per kind of read every 5 minutes (Monday 2026-12-21, night; received about 9:34 PM CT by `date` 22:34 Eastern), saved verbatim
- Piece 4, the messaging cleanups: group 2 PASS in round 2, merged into main (written 10:02 PM CT Monday 2026-12-21, by `date` 23:02 Eastern)
- The open-orders page guard: group 1 and group 2 PASS in round 1, merged into main; the too-large refusal test's result (written 10:08 PM CT Monday 2026-12-21, by `date` 23:07 Eastern)
- The decisions-file index: group 2 PASS in round 2, merged into main (Monday 2026-12-21, night, after 10:08 PM CT)
- The index's review notes corrected and merged; the refusal tests and the guard's notes still open (written 10:12 PM CT Monday 2026-12-21, by `date` 23:12 Eastern)
- Correction: two results of the too-large refusal test were wrong; group 2 round 1 CHANGES REQUIRED (written 10:15 PM CT Monday 2026-12-21, by `date` 23:15 Eastern)
- The guard's review notes: group 2 PASS in round 1, merged into main (written 10:22 PM CT Monday 2026-12-21, by `date` 23:22 Eastern)
- The too-large refusal tests: group 2 PASS in round 2, merged into main; three proposals for Michael (written 10:50 PM CT Monday 2026-12-21, by `date` 23:50 Eastern)
- Handoff for the next session (written 10:50 PM CT Monday 2026-12-21, by `date` 23:50 Eastern)

**Header of split 33, added 2026-12-21, about 8:45 PM CT, at the session restart (Michael's standing archiving rule: at every session restart; the live log holds only open work and recent entries).** This file is the running C2 log; new entries go at its end.

- **Michael's decisions in force are in `builds/c2-decisions-in-force.md`,** each once, word for word, with its date and the archive and heading it came from, followed by the superseded and the spent ones. This log carries no copies of older decisions of his.
- **The archives.** The whole log as committed at `ffb083c` is in `builds/build-c2-log-archive-33.md`, byte for byte after an index of its headings; older archives are listed in CLAUDE.md. "The C2 log" means this file and all its archives.
- **Kept here, as copies (byte for byte apart from the "(copy from archive 33) " prefix on each heading; originals stay in archive 33):** Monday's handoff of 7:38 PM (brought up to date about 8:25 PM) and this session's instructions saved verbatim. They hold the open work.
- **Not kept here, in archive 33:** Monday's 3:19 PM handoff, the evening release's instructions, the build and review of its four pieces and the v80 deploy, and Michael's answers of 8:20 PM and correction of 8:27 PM (entries 215 and 216).

## (copy from archive 33) Handoff for the next session (written 7:38 PM CT Monday 2026-12-21, brought up to date about 8:25 PM CT)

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

## (copy from archive 33) New session: Michael's instructions (Monday 2026-12-21, night; received about 8:38 PM CT by `date` 21:38 Eastern), saved verbatim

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

## Split 33 of this log and split 27 of PROJECT_STATE.md; Tuesday's waits set (written 8:45 PM CT Monday 2026-12-21, by `date` 21:45 Eastern)

- **Splits** (Michael's standing archiving rules): base `ffb083c`. Proofs: `node builds/session-tools/check-split33.mjs ffb083c` and `node builds/session-tools/check-ps-split27.mjs ffb083c`, both ALL CHECKS PASSED. PROJECT_STATE's 3:19 PM resume note moved to `PROJECT_STATE-archive-27.md`. Entries 215 to 217 of the decisions file now say archive 33; `check-decisions-in-force.mjs` PASS.
- **The "3:19 PM handoff above"** that item 7(e) of the handoff points to is now in archive 33. Its open list, copied word for word so it stays here: "how Alpaca's slow reads inside a protection try are scored; the capped entry's 5 second limit starting at Alpaca's submission instead of its creation; records-only items (a fast sale's turn time and reads, each entry's real send time, the pause watch's slowest round, the summary's "lowest budget" counted from the open). Unchanged from Friday: the short-position fixes (`short-fixes-2026-12-17`, `e6bc0b4`, group 1 PASS, unmerged; before any live trade); the 2:45 flat-time fallback; the paging proposals (R1, S2, C1) and K1; the briefs' backlog; the `midday.test.ts` flake; the reviewer's notes 1 to 10 on the short reply; Alpaca's sign for a short in `builds/live-test-checklist.md`."
- **Tuesday 2026-12-22's three waits are set** (`tue-midday`, `tue-midday2`, `tue-eod`, with the handoff's own times; result files in this session's scratch folder; each ends by itself).
- **Paging part 2: a decision is missing, so no build.** Entry 205 holds his answers of 2026-12-15 (design first; part of the design; add the re-cancel guard; review the wake limits). The design document written after them (`builds/c2-proposal-paging-reservations-2026-12-15.md`) was still waiting for him in every handoff since. "keep both wake limits" settles K1.
- **Guard refusals (1),** word for word: "PreToolUse:Bash hook error: [command hook]: folder-guard: refused by rule e (the settings files and the guard are changed by Michael by hand): /Users/mtbanta/Projects/sib-tech/.claude/hooks" (a directory listing; dropped). Slips: the first four commands of the session were compound (`cd ...;` chains, one with a loop variable).

## Piece 1, the documents trim: group 2 PASS in round 2; waits on its branch for Michael (written 9:07 PM CT Monday 2026-12-21, by `date` 22:06 Eastern)

- **Branch `docs-trim-2026-12-21`, `3d54799` and `f8e1285`,** base `6e4defe`, pushed by name (push scan clean). Not merged: it stays there until Michael approves it from the wrap-up.
- **What moves:** from CLAUDE.md only the list of the log's archives (to `builds/build-c2-log-index.md`); from PROJECT_STATE.md 28 passages of history (to `PROJECT_STATE-archive-trim-1.md`). Proof: `node builds/session-tools/check-docs-trim.mjs`. It proves nothing was lost or altered; that nothing in force was moved rests on the reviewers' reading of each passage.
- **Round 1 on `3d54799`: CHANGES REQUIRED,** two findings, both on PROJECT_STATE passages: one moved with a false reason (back live), and the unconfirmed fractional-share fact carried by no start-up file (now in Open Issues).
- **Round 2 on `f8e1285`: PASS,** no blocking finding; the reviewer's full suite 3,116 of 3,116.
- **Saving (an estimate, characters divided by 2.69):** about 15,900 tokens a session. The separate proposal on the same branch, not in force (`builds/c2-proposal-startup-decisions-2026-12-21.md`: read an index of the decisions file and the entries the work touches), would save about 91,900 more, less about 650 for each entry read.
- **Notes to apply when it is merged:** P19's reason should name entry 204 only; option A's line in Open Issues should say the 75 dollar cap now holds only while a load window is on; the live log's header should point to the index; the trim script is run again on the `main` of that day, then the proof and a check of the manifest.
- **Refusals:** none. **Slips (reviewers):** a `cd` chain; a shell variable with chained commands; four large outputs saved by the harness, not opened.

## Piece 3, paging part 2: stopped, main alters the design; measurements and questions for Michael (written 9:10 PM CT Monday 2026-12-21, by `date` 22:09 Eastern)

- **Nothing built, the branch untouched** (`paging-worker-2026-12-15`, `bfda0bd`). Both of his stop conditions apply: a decision was missing, and change 1 alters the design.
- **The measurements and the eight decisions, each with a recommendation:** `builds/c2-proposal-paging-on-main-2026-12-21.md`. In short: with paging, side-by-side sales use up Alpaca's room; merged as it stands, rate-limit answers appear in 51 of 256 cases at a refill of 125 a minute (main: 4), and six stuck stocks take 132 s instead of 82 s (simulator).
- **The builder's correction:** the question sent to him shortly before 8:48 PM recommended R1, S2 and C1 from the design of 2026-12-15. The measurements show S2 as written is slower on today's main, and C1 is right for the regular close-out only. That question is withdrawn and replaced by the ones in the document.
- **Guard refusals (1),** the analyst's, a sed pattern read as a path (rule e; the same scratch file was changed with the edit tool). **Slips:** compound commands before it had read the rules; one oversized output saved by the harness, not opened.

## Michael's answer on paging part 2: R1, S2, C1 and the two tests, with a stop condition (Monday 2026-12-21, night; received about 9:15 PM CT by `date` 22:15 Eastern), saved verbatim

In the session, after the builder's 9:10 PM CT measurements. His message, word for word:

```
Yes to R1, S2 and C1 for paging part 2, and yes to rewriting the two tests for the new retry size, provided they still test the same scenarios and are not loosened to pass. Record this word for word in the log and the decisions file. After paging part 2 is deployed, the reviews report the measured delays for stuck sales (S2) and close-out retries (C1) against your estimates. If the per-stock sale lines change the design, bring that to me before building further.
```

**Done with it (the builder's record):** entry 218 of `builds/c2-decisions-in-force.md`. His stop condition is already met: the per-stock sale lines do change the design (the entry above and `builds/c2-proposal-paging-on-main-2026-12-21.md`), so nothing is built on paging until he answers on the measurements. The builder's estimates for the reviews to compare against, all guesses: S2, a stuck sale about 1.5 to 3 s later; C1, a stock whose cancel takes over 6 s sells at the next retry, 20 s later.

## Michael's decision: paging part 2 shelved to the backlog, a full-page guard instead (Monday 2026-12-21, night; received about 9:18 PM CT by `date` 22:18 Eastern), saved verbatim

In the session, after the builder's question on X, R1, S2 and C1. His message, word for word:

```
No to X, R1, S2 and C1. Shelve paging part 2: the position cap of 20 keeps open orders far below a 500-leg page, so its risk no longer justifies its cost. Record this word for word in the log and the decisions file, and move paging part 2 to the backlog with tonight's measurements. Leave its branch as it is.

Instead, build a guard (group 2, records and alert only, no change to any sell decision): whenever any open-orders read returns a full page (500 legs), store a row and post one alert per day naming the read and the count. Merge it after review so it rides Thursday's switch-back.

Continue with the trim and the short-position fixes as planned, then the messaging cleanups if time allows.
```

**Done with it (the builder's record):** entry 219 of `builds/c2-decisions-in-force.md`; entry 218 moved to that file's superseded list, and entries 194, 195, 198, 200, 201, 204, 205 and 217 marked replaced in part. Paging part 2 is in PROJECT_STATE.md's Open Issues as backlog, with tonight's measurements (`builds/c2-proposal-paging-on-main-2026-12-21.md`); its branch `paging-worker-2026-12-15` stays at `bfda0bd`. The guard is built on `full-page-guard-2026-12-21`.

**Two facts for the backlog note (the builder's):** the position cap applies on normal days only (`openCapApplies` in `src/gate.ts`: not on load days, not in the afternoon load window). The most orders open at once, held legs counted, was 50 or 51 on each of 2026-12-09, 10, 11, 14 and 15 (archive 25, "The paging finding"); a load day's count was not measured.

## Michael's two decisions: the guard alerts at 400 counted legs, and the documents trim is approved (Monday 2026-12-21, night; received about 9:21 PM CT by `date` 22:21 Eastern), saved verbatim

In the session. His message, word for word:

```
Two things:
1. The guard alerts at 400 counted legs (parents plus the exits returned with them), not 500, to leave room for exits Alpaca may count but not return. Store the count on every alert. Record this in the decisions file.
2. The documents trim: approved. Merge it once the proof that every standing rule is kept word for word passes on main, and report how many tokens a new session's start-up reading saves.
```

**Done with it (the builder's record):** entry 220 of `builds/c2-decisions-in-force.md`; entry 219 marked replaced in part (its 500); the guard's builder told at 9:21 PM CT. The trim is run again on today's `main` and merged after its proof passes there. His approval names the trim only, so the separate start-up proposal for the decisions file (its index and script) is not merged and still waits for his yes or no.

## Piece 2, short-position fixes 1 and 2: group 1 PASS in round 1, merged into main (written 9:22 PM CT Monday 2026-12-21, by `date` 22:22 Eastern)

- **Branch `short-fixes-main-2026-12-21`:** `3675d66` (`e6bc0b4` cherry-picked, not rebased, because that commit is on GitHub and cited here; the only conflict was the import lines of `commands.ts`) and `4b3c7f2` (14 tests for sales that overlap; no source change). Merged at `4dfd76c`; the merged worker code is the same as the reviewed branch's (`git diff` empty for `stacks`, `scripts`, `.githooks`). Not deployed: it rides Thursday's switch-back.
- **Tests:** full suite 3,147 of 3,147, by the builder and again by the reviewer. Deliberate breaks: the builder's 11 of 11 caught; the reviewer's 16 of 20, run against the two short-position files only.
- **For Michael, found by the builder and confirmed by the reviewer; already on `main` and in v80, not from these fixes (simulator):** the gate's last check before a sell may use another sale's copy of the account, by the code up to just under 1 s old. If shares leave in that moment with no open order showing (a late exit fill, a sale by hand), a sell larger than the holding can be sent, for a stock held long too. Measured: 5 sent when 2 were held, at most 350 ms after. In the reviewer's sweep the total of such sells did not rise with change 1 (56 of 56 before, 55 or 56 after). The simulator refused every one; that Alpaca refuses is a guess.
  - A: a one-stock sale never uses a copy read before its sell was asked (at most 2 more requests for each overlapping sale; the only one that covers long positions; it returns to the window from before change 1, it does not close it). B: a noticed short clears the gate's copy (shorts only). C: a one-stock sale ends at once when its stock is short.
- **Also for him, not new:** a sale asked for a stock already short does nothing for its rounds (4.9 s at 100 ms a request, 8.7 s at 300 ms). With no room at Alpaca, other stocks then sell 1.1 to 5.7 s later. C would address it.
- **Follow-ups:** a worker-level test of the short-position wiring (three wiring breaks survived the two files); before live trading, how Alpaca reports a short (the sign) and whether it refuses a sell larger than the holding.
- **Refusals:** none. **Slips:** `cd` chains and joined commands; two oversized outputs saved by the harness, not opened; a failed checkout whose figures were discarded and rerun.

## Michael's decision: the decisions-file index, yes, with rules (Monday 2026-12-21, night; received about 9:22 PM CT by `date` 22:22 Eastern), saved verbatim

In the session. His message, word for word:

```
The decisions-file index: yes, with these rules. The index lists every entry in force with a one-line summary and its area (money code, messaging, reviews, deploys, accounts). At start-up a session reads the index only. Before any build, review or deploy, it reads every full entry for the areas that work touches. Reviewers in group 1 always read the full money-code entries. A script check proves the index lists every entry in force, and the decisions file's own check fails if they ever differ. Record this in the decisions file.
```

**Done with it (the builder's record):** entry 221 of `builds/c2-decisions-in-force.md`. His rules replace the builder's proposal (`builds/c2-proposal-startup-decisions-2026-12-21.md`) wherever they differ: a one-line summary and an area for each entry, not the whole note. The index is built on its own branch after the documents trim is merged, and reviewed under group 2. Until it is merged, a session still reads the decisions file whole.

## Piece 1, the documents trim: merged into main, the proof passes there (Monday 2026-12-21, night, after 9:22 PM CT)

- **Regenerated on `main` `5469d44`** (`4702119` on `docs-trim-2026-12-21`): the same 29 passages as in group 2's round 2, its notes applied. Merged after Michael's approval (entry 220).
- **The proof on `main`:** `node builds/session-tools/check-docs-trim.mjs`: ALL CHECKS PASSED (CLAUDE.md 47,117 bytes = 38,692 kept + 8,425 moved; PROJECT_STATE.md 55,131 = 18,567 kept + 36,564 moved). In CLAUDE.md one line changed (the list of the log's archives left it) and one pointer line was added; every other line is the same.
- **Tokens of the start-up reading (an estimate, characters divided by 2.69):** CLAUDE.md 17,509 to 14,629; PROJECT_STATE.md 20,488 to 7,487; the live log 8,431 and the decisions file 144,686 unchanged; in all 191,114 to 175,233, **about 15,900 saved a session**.
- **At the next split:** the new archive's line goes into `builds/build-c2-log-index.md`, not CLAUDE.md; the count of files and the split number in CLAUDE.md still change; the live log's header should point to that index.
- **Next:** the decisions-file index (entry 221), on `decisions-index-2026-12-21`, group 2.

## Michael's decision: no per-sale fresh check; a live check and a test of the refusal path instead (Monday 2026-12-21, night; received about 9:30 PM CT by `date` 22:30 Eastern), saved verbatim

In the session, on the builder's question about the gate's copy of the account (option A in the entry on piece 2 above). His message, word for word:

```
No to the per-sale fresh check: the gap predates change 1, shorting is off on this account and will be off live, the short-position fixes catch any negative count, and the repair adds requests where they are already tight. Record this in the decisions file.

Instead:
1. Add to builds/live-test-checklist.md: confirm Alpaca refuses a sell larger than the holding on a no-shorting account.
2. Test only, no new behavior: confirm that when Alpaca refuses a sale as too large, the stack's existing path recovers correctly (re-reads the holding and sells what is actually held, or leaves it protected). If it doesn't, report it as a proposal; don't build.
```

**Done with it (the builder's record):** entry 222 of `builds/c2-decisions-in-force.md`; item 4 of `builds/live-test-checklist.md`; the test is written on its own branch, `oversize-refusal-test-2026-12-21`, tests only. Options A, B and C of the piece 2 entry are not built. The paper account's setting was read on 2026-12-17: `no_shorting` true, `shorting_enabled` false (archive 30, "The short-position check, part 3: the account's shorting and margin settings (written 3:11 PM CT Thursday 2026-12-17, by `date` 15:10)").

## Michael's two adjustments to the guard: a group 1 review of the merged close-out lines, and every read of 500 or more alerts (Monday 2026-12-21, night; received about 9:33 PM CT by `date` 22:33 Eastern), saved verbatim

In the session. His message, word for word:

```
Two adjustments to the guard:
1. The merged close-out lines (where the guard met the short-position fixes) get a group 1 review; the rest of the guard stays group 2.
2. Alerts: at most one early warning a day at 400 to 499, but any read of 500 or more always posts its own alert, even after that day's warning. Record this in the decisions file.
```

**Done with it (the builder's record):** entry 223 of `builds/c2-decisions-in-force.md`; entry 219 marked replaced in part (its one alert a day). The guard's builder makes the alert change on `full-page-guard-2026-12-21`; then two reviews of the same commit, group 1 for the merged close-out lines and group 2 for the rest.

## Michael's change to the guard's alerts at 500 or more: at most one per kind of read every 5 minutes (Monday 2026-12-21, night; received about 9:34 PM CT by `date` 22:34 Eastern), saved verbatim

In the session, on the builder's note that an alert for every read of 500 or more could be dozens a minute. His message, word for word:

```
Change it: a read of 500 or more posts at most one alert per kind of read every 5 minutes, naming the count and how many reads of 500 or more were stored since the last alert. Every read is still stored. The once-a-day early warning at 400 to 499 stays as it is. Record this in the decisions file.
```

**Done with it (the builder's record):** entry 224 of `builds/c2-decisions-in-force.md`; entry 223 marked replaced in part (its alert for every read of 500 or more). Built on `full-page-guard-2026-12-21` before the two reviews start.

## Piece 4, the messaging cleanups: group 2 PASS in round 2, merged into main (written 10:02 PM CT Monday 2026-12-21, by `date` 23:02 Eastern)

- **Branch `messaging-cleanups-2026-12-21`:** `9860c93` and `e3e3781`, merged at `d1776a1`; the merged worker code is the same as the reviewed branch's. Wording only. Not deployed: it rides Thursday's switch-back.
- **What changes:** the heading over a day's settings is true when lines were refused ("none of these settings changed, every line refused"; "set in part, 2 lines refused"; "set, 1 line refused" when only another command was refused; "not fully done" beside an error); all accepted is unchanged. Every refusal of `go`, `hold` and `load afternoon` carries the Refused label, its reason word for word; also a `hold` that changes nothing, and the later "window not started" post.
- **Round 1: CHANGES REQUIRED,** one finding: "nothing changed" stood over messages in which `stop`, `flatten` or another command had acted. **Round 2: PASS.** Full suite 3,155 of 3,155, by the builder and by the reviewer; 79 recorded scenarios give the same store writes, broker calls and log rows as `main` before it.
- **Notes, not built:** when a refused and a failed line stand together, the heading's one count covers both; in a reply for two days, a refused line that names no day counts under both.
- **Refusals:** none. **Slips:** oversized outputs saved by the harness, not opened; a search pattern with backticks.

## The open-orders page guard: group 1 and group 2 PASS in round 1, merged into main; the too-large refusal test's result (written 10:08 PM CT Monday 2026-12-21, by `date` 23:07 Eastern)

**The guard** (entries 219, 220, 223, 224), branch `full-page-guard-2026-12-21`, reviewed at `a922823`; `main` with the messaging cleanups taken in, full suite there 3,174 of 3,174, then merged with no further change. Not deployed: it rides Thursday's switch-back.
- **What it does:** every open-orders page of 400 or more counted legs (parents plus the exits returned with them) stores a row `open_orders_large_page`; at most one early warning a New York date at 400 to 499; at 500 or more at most one alert per kind of read every 5 minutes, with the count and the reads of 500 or more stored since that kind's last alert. In the money files only a read name was added as a last argument.
- **Group 1 (the merged close-out lines of `3f370dc`): PASS,** 140 simulated close-out runs the same as `main`. Its note: no test fails when the short-position half of those lines is removed; a test is being added.
- **Group 2 (the rest): PASS.** Notes, to be fixed on a small branch of their own under group 2: a Central time beside a New York date late at night; "the sale gate's check" is jargon; the first mark lookups after a start can share the database pool of 3 for a moment (and the comment in `main.ts` says otherwise); a kind can stay silent up to 30 minutes after a very late Discord answer; two behaviours untested and the structure test's pattern too narrow.
- **What it cannot see:** exits Alpaca counts but does not return; reads of "all" orders (the order sync); the Mac's deploy checkers.

**The too-large refusal test** (entry 222, item 2), branch `oversize-refusal-test-2026-12-21`, `5d6d070`, tests only, not reviewed yet: **the stack recovers on all ten paths** (simulator, 100 ms a request, a guess). It reads the holding again and sells what is held, or rests a stop for it; nothing is sold with 0 left; accepted sells never exceed the holding. Held 5, 2 left: the next accepted order 1.9 to 8.4 s after the refusal, the longest time without a stop 2.1 to 9.9 s; the loss stop's re-sell 10.0 and 11.5 s; with positions that stay old for 10 s, 10.5 to 25.0 s and 12.0 to 26.5 s. Full suite 3,172 of 3,172.
- **Proposals to Michael, nothing built:** three alerts whose words are wrong or missing (shares sold by hand reported as sold by the stock's own exit orders; the loss stop's "every 5 seconds" while its waits grow; no all-clear seen within 90 s of going flat after "NOT FLAT" from the regular close-out and `flatten`); and the quick sale's 2 s retry, which can wait for the 10 s order sync (recommended: leave it).
- **Guard refusal (1), the test writer's:** "folder-guard: refused by rule b (no path in the home folder outside ~/Projects/sib-tech): /^(flatten|mid|regular|loss|missing|stuck)/)", a search pattern read as a path. **Slips:** `mkdir -p`, piped commands, an inline awk and sed; plain sleeps in two reviews; oversized outputs saved by the harness, not opened.

## The decisions-file index: group 2 PASS in round 2, merged into main (Monday 2026-12-21, night, after 10:08 PM CT)

- **In force from now on (entry 221):** at the start a session reads `builds/c2-decisions-index.md` and not the whole decisions file; before any build, review or deploy it reads every full entry of the areas the work touches (`node builds/session-tools/decisions-index.mjs --area "money code"` lists the parts); group 1 reviewers always read the full money-code entries. Both rules are in CLAUDE.md and `builds/session-tools/common-rules.txt`.
- **For the builder:** each new decision gets its index line in the same commit; `check-decisions-in-force.mjs` (check 11) fails if the index and the file differ, also when an entry's text or its "Superseded in part" lines change after its line was written. No script can tell whether a summary is true: that rests on review.
- **Branch `decisions-index-2026-12-21`,** reviewed at `6e4cf4d`. **Round 1: CHANGES REQUIRED** (nine lines out of date, areas missing on nine entries, a hole in the hash). **Round 2: PASS.** On `main` after the merge: 222 lines for 222 entries, all checks PASS; `check-docs-trim.mjs` is run with `1a7e4b0` from now on.
- **Start-up reading (an estimate, characters divided by 2.69):** about 58,600 tokens (CLAUDE.md 14,900, PROJECT_STATE.md 7,500, the live log 11,800, the index 24,400), against about 191,100 before tonight's trim, when the live log was 8,400. Full entries by area: money code 197 entries and about 109,200 tokens; reviews 71,200; messaging 54,200; deploys 41,200; accounts 22,900.
- **Notes to fix (the builder's words only):** entry 73's note (option B was built on the paging branch, never reviewed or merged) and the "not built" of lines 200, 204 and 205; the 49 in entry 200's note (the code has 60); the rollback order in entry 207's note (`rollback-v79` first, entry 214); the area helper should print an entry's "Superseded in part" lines too.
- **Guard refusals (2), the index builder's, by its report (not quoted word for word there):** rule e on a `sed` of its own scratch script (false; the edit tool used instead); rule d on reading its background run's output (correct; not read). **Slips:** searches and node runs without the time-limit script; oversized outputs saved by the harness, not opened.

## The index's review notes corrected and merged; the refusal tests and the guard's notes still open (written 10:12 PM CT Monday 2026-12-21, by `date` 23:12 Eastern)

- **Index notes, merged into `main`:** branch `index-notes-2026-12-21`, `ff4c17c`, group 2 PASS in round 1, no copy block changed. The builder's notes and index lines the last review named are corrected (entries 73, 172, 200, 204, 205, 206, 207, 208, 211, 214), and the area print shows "Superseded in part" lines. All checks PASS on `main`: 222 entries, 222 index lines.
- **The index builder's two earlier guard refusals, word for word:** "folder-guard: refused by rule e (the settings files and the guard are changed by Michael by hand): /Users/mtbanta/Projects/sib-tech/$/gm).join|" (false: its own scratch script) and "folder-guard: refused by rule d (claude temporary folders: only this project's; task outputs only this session's own, never from a subagent): /private/tmp/claude-501/-Users-mtbanta-Projects-sib-tech/ccd82ed2-e36a-4f54-b24d-3578512aae6c/tasks/b2joomrgt.output" (correct; not read).
- **In review (group 2, round 1): the refusal tests,** `oversize-refusal-test-2026-12-21` at `d511c50`, tests only, with four added tests that close the gaps two group 1 reviews named (the close-out wait's short half; the worker's three links that report a short). The builder's full suite 3,184 of 3,184 at `2dcd8ef`, before `main` was taken in again.
- **Being built: the guard's review notes,** branch `guard-notes-2026-12-21`, not committed yet.

## Correction: two results of the too-large refusal test were wrong; group 2 round 1 CHANGES REQUIRED (written 10:15 PM CT Monday 2026-12-21, by `date` 23:15 Eastern)

- **Recovery holds:** the reviewer measured in the simulator that the stack recovers on all ten paths, selling or protecting exactly what is held, at 20 to 400 ms a request.
- **Wrong figure 1:** the entry "The open-orders page guard: group 1 and group 2 PASS in round 1 ..." gives 1.9 to 8.4 s to the next accepted order and 2.1 to 9.9 s without a stop. For the quick sale the worst is longer: 13.85 s and 15.35 s, measured by the reviewer in the same rig (its estimate of the true worst: about 15 and 16.5 s). The next order sync can come after 15 s instead of 10. The other paths' figures are being measured again with a rig in which the command reads also take time.
- **Wrong claim 2:** "no all-clear" after "NOT FLAT" is false for the regular close-out: it posts "Close-out done: the account is flat." in `trading`, a channel the test did not collect. For `flatten` the reviewer found only "I sold it".
- **The other two alert claims are confirmed:** a sale by hand reported as "its own exit orders sold the shares" (fresh stop and exit pair), and "every 5 seconds" while the loss stop's waits grow to 35 s.
- **New, read in the code and not yet run:** `emergencyCloseoutIfNeeded` runs once a day, so positions that stay old past its four rounds would get no second emergency try. A test of it as it is comes next; nothing in the code is changed.
- **Being fixed (tests and words only)** on `oversize-refusal-test-2026-12-21`. **In review (group 2, round 1):** the guard's notes, `guard-notes-2026-12-21` at `6df8d7a`, the builder's suite 3,179 of 3,179.

## The guard's review notes: group 2 PASS in round 1, merged into main (written 10:22 PM CT Monday 2026-12-21, by `date` 23:22 Eastern)

- **Merged** at `d1e3ec0`: branch `guard-notes-2026-12-21`, reviewed at `6df8d7a`, full suite 3,179 of 3,179 (the builder's and the reviewer's runs). The worker code, scripts and hooks on `main` equal the reviewed branch, so no new run. Not deployed: it rides Thursday's switch-back.
- **Changed:** alert texts use the Central date; two read names in plainer words (label text only in `sells.ts` and `risk.ts`); rows and day marks use one database connection at a time; a late yes from Discord ends the retry wait; more tests.
- **Measured by the reviewer:** with a dead database a 500 alert posts after 10 s (30 s for the 11th kind at once; the changed test expectation, 10 s for 5 s, is justified); if Discord hangs too, up to 517 s behind 11 posts.
- **Known limits, not fixed:** (1) after a worker restart, a kind can alert again inside its 5 minutes when the database is slow (restart 60 s after 11 kinds alerted: 0 repeats at 0.2 s a call, 4 at 0.6 s, 9 at 1.5 s); (2) the list of waiting marks has no cap, grows only with a dead database, 121 after 2 hours of 11 kinds; (3) no test guards the wait between the early warning's mark retries (the code is right); (4) two early warnings around 11 PM CT can show the same Central date.
- **Guard refusals:** none. **Slips:** two scripts with backticks in a heredoc; outputs without the time-limit script.

## The too-large refusal tests: group 2 PASS in round 2, merged into main; three proposals for Michael (written 10:50 PM CT Monday 2026-12-21, by `date` 23:50 Eastern)

**Merged** at `a4ec7a1`: branch `oversize-refusal-test-2026-12-21` (`5d6d070`, `2dcd8ef`, `e60af5c`; reviewed at its tip `1b614e1`), tests only. Full suite 3,214 of 3,214 (the reviewer's run, on the same files `main` now holds). **This entry's figures replace those of the 10:08 PM entry.**

**The stack recovers on all ten paths:** it sells or protects exactly what is held (both rounds' reviewers, in the simulator). That Alpaca refuses such a sell is still a guess (live checklist, item 4). Held 5, 2 left; Alpaca and Discord 100 ms, database 25 ms (guesses); worst seconds to the next accepted order / without a stop, confirmed by the reviewer within 0.1 s:

| Path | Positions right at once | Positions old for 10 s |
|---|---|---|
| Missing exit | 1.9 / 3.4 | 11.0 / 12.5 |
| Quick sale | 14.5 / 16.0 | 14.5 / 16.0 |
| Stuck retry | 3.5 / 5.0 | 10.6 / 12.1 |
| Fresh stop | 2.1 / 2.1 | 14.9 / 14.9 |
| Exit pair | 3.4 / 4.9 | 15.2 / 15.2 |
| Loss stop | 3.6 / 5.1 | 13.6 / 15.1 |
| Loss stop's re-sell | 10.0 / 11.5 | 25.0 / 26.5 |
| `flatten` | 1.9 / 3.4 | 19.6 / 21.1 |
| Mid-day close-out | 1.9 / 3.4 | 25.3 / 26.8 |
| Regular close-out | 1.9 / 3.4 | 25.4 / 26.9 |

**Proposals to Michael, nothing built:**
1. **The emergency close-out stops after one set of four tries (money code, group 1).** Measured in the simulator: when Alpaca's positions stay old for 6 s or more (5 s recovers), its four tries end in under 8 s and it does not try again that day. It matters only when the normal close-out cannot run: the main loop hung before the close-out timer is set, or the database down with no copy of today (in practice just after a restart). The shares then stay unsold and without a stop while the trouble lasts (the test ran to 15 minutes past the close); one NOT FLAT alert is posted and the heartbeat keeps failing. Read, not run: it can begin as long before the close as the close-out itself (30 minutes on v80, 15 on `main`). The normal close-out sells once the trouble ends (within 6 s in the test). Proposed: more tries with growing waits, up to a fixed number, ending at the close. **Recommended: yes, before any live trading.**
2. **The quick sale's wait (money code, group 1).** After a too-large refusal its retry waits for the next order sync (10 to 15 s apart when live, 15 s when quiet): up to 14.5 s to the next order and 16.0 s without a stop. It could be woken after 2 s with the same requests per try. **Recommended: leave it for now** and count such refusals in this week's reviews.
3. **Three alert wordings (messages only, group 2).** Shares sold by hand reported as "its own exit orders sold the shares" (fresh stop, exit pair); the loss stop's "every 5 seconds" while its waits grow to 35 s; `flatten` promises "I will say when the account is flat" and never does. **Recommended: yes.** The regular and mid-day close-outs do post their flat line, in `trading`.

**Notes, not fixed:** two test comments are inexact ("six paths do not depend on the moment"; "old for longer" than about 8 s, the real limit is between 5 and 6 s); the tests that pin today's alert wording should be labelled "current wording, not a requirement" when proposal 3 is built; a refused fresh stop or exit pair also posts "refused a sell of 5 ...", which is true.

**Guard refusals:** none in the last two runs of this piece. The coordinating session's (1), word for word: "folder-guard: refused by rule d (claude temporary folders: only this project's; task outputs only this session's own, never from a subagent): /private/tmp/claude-501/-Users-mtbanta-Projects-sib-tech/ccd82ed2-e36a-4f54-b24d-3578512aae6c/tasks/b6anvt663.output" (its own waits' output, which Michael's rule of 2026-12-03 allows; not read, the result files were enough). **Slips:** large reads without the time-limit script; the round 2 reviewer read one of the 14 money-code parts; a process listing was too large and was saved by the harness, not opened.

**Michael's instruction on Tuesday's waits (Monday 2026-12-21, night; received about 10:30 PM CT), word for word:** "When tonight's work is done and before you send "safe to restart": stop Tuesday's waits only if it's still before 10:25 AM CT and they haven't fired, and put their exact commands at the top of the handoff so the next session starts them. If the waits are already past 10:25 or have fired, leave them running and say so in the handoff." Done: none had fired; all three stopped at 10:50 PM CT.

## Handoff for the next session (written 10:50 PM CT Monday 2026-12-21, by `date` 23:50 Eastern)

This replaces the 7:38 PM handoff (copied from archive 33 above) for everything it covers. Research input for a human decision, never an instruction to act. Paper trading only.

**1. TUESDAY 2026-12-22'S THREE WAITS: NOT SET. Start them before 10:25 AM CT Tuesday.** Copy `builds/session-tools/phase-wait.mjs` into the session's own scratch folder, then start each as its own background command, no trailing `&`, with that folder's full path in place of SCRATCH (times are UTC):
- `node SCRATCH/phase-wait.mjs tue-midday 2026-12-22 midday 2026-12-22T16:30:30Z 30 300 2026-12-22T19:30:00Z 2026-12-22T19:32:00Z` (then `builds/midday-review-brief.md`);
- `node SCRATCH/phase-wait.mjs tue-midday2 2026-12-22 midday2 2026-12-22T18:30:30Z 30 300 2026-12-22T20:30:00Z 2026-12-22T20:32:00Z` (the same brief);
- `node SCRATCH/phase-wait.mjs tue-eod 2026-12-22 summary 2026-12-22T21:05:30Z 30 300 2026-12-23T03:00:00Z 2026-12-23T03:02:00Z` (then `builds/daily-review-brief.md`).

Check `SCRATCH/<name>.result` after any compaction and at least every 30 minutes. The reviews expect the close-out at 2:30 PM CT.

**2. THE SWITCH-BACK TO 15 (must not be missed).** After Thursday 2026-12-24's 12:00 PM CT close and the 12:05 summary, and before 8:00 AM CT Monday 2026-12-28, deploy `main` (close-out at 15) through `offhours-deploy.mjs` from a clean clone, after a push and a full suite.
- **What `main` now holds beyond `07b4672` in the worker** (the old "diff is empty" check no longer applies), each reviewed: short-position fixes 1 and 2 (`4dfd76c`, group 1); the messaging cleanups (`d1776a1`, group 2); the open-orders guard (`455e169`, groups 1 and 2) and its notes (`d1e3ec0`, group 2); tests only (`a4ec7a1`, group 2). First: `git diff a4ec7a1 main -- stacks/cyrus scripts .githooks` must be empty, or hold only changes reviewed later. `fly.toml` is as at `07b4672`.
- **`worker_started` must show** `closeoutMinutesBeforeClose` 15, no `setting_invalid`, and still `firstEntriesGapSeconds` 3, `liveListTime` 25, `firstEntryMinutesAfterOpen` 30, `liveListSize` 30, `maxOpenPositions` 20, `listCheck` on, `trendPreset` aggressive and `shadowWatch` on (Michael, entry 215). The release gets a rollback marker once it has run well.
- No deploy of any kind before it (Michael, this session).

**3. Live:** Fly **v80** = `closeout-230-2026-12-22` `6bad7a2`, close-out at 2:30 PM CT (11:30 AM on Thursday's half day), Tuesday 2026-12-22 to Thursday 2026-12-24. **Never a rollback target.** A rollback goes to `rollback-v79` (`0b89767`; none of the new pieces, close-out at 2:45), then `rollback-v78`, `rollback-v77`, `rollback-v74`, through the checker; in market hours any deploy needs Michael's written yes.

**4. Start-up reading changed (Michael, entry 221):** read `builds/c2-decisions-index.md`, not the whole decisions file. Before any build, review or deploy, read every full entry of the areas it touches (`node builds/session-tools/decisions-index.mjs --area "money code"` lists the parts). A new decision gets its index line in the same commit. `node builds/session-tools/check-docs-trim.mjs 1a7e4b0` is the trim's proof.

**5. This week's reviews also report** (entry 215; in both briefs): 429s and the lowest remaining requests, with the time; for each close-out, any wait for a sale already under way and what it added; each option Q case's time without a stop at 9:00 against Friday's and Monday's. **And measure:** 9:00 entries at least 3 s apart, and how many; time without exits at 9:00 against 5 s; whether Alpaca answers as fast with sales side by side; `sale_line_waited` rows; the 10:30 and 12:30 close-outs against Monday's 7.016 / 8.236 and 7.627 / 10.392 s; whether P1 was used (`lastReadFailed` in `pause_list_built`); the 2:30 close-out.

**6. Thursday's half day:** Part B of `builds/plan-friday-and-230-week-2026-12.md`: after the 10:30 pause, entries need `go` or an approved deploy before 11:00 AM CT; the shadow watch's 10:30 outcome should carry no prices.

**7. Waiting for Michael:** (a) the three proposals of the entry above; (b) a last list read that never started because a sale was running still means no list; (c) before any switch to the "conservative" preset, whether dips seen only in a cut-short read count (against his decision 2 of 2026-12-14); (d) the open list quoted in "Split 33 of this log ..." above, less what is settled: the short-position fixes are merged, and the paging proposals (R1, S2, C1) are refused and shelved.

**8. Backlog and small notes:** paging part 2 (PROJECT_STATE.md, Open Issues); the guard's four known limits ("The guard's review notes" above); the refusal tests' notes (the entry above). At the next log split, the new archive's line goes into `builds/build-c2-log-index.md`, the split's name and the file count in CLAUDE.md change, and the live log's header points to that index.

**9. Disk and processes:** this session's review clones, worktrees and scratch copies are deleted, their work is on GitHub; the scratch scripts (the paging measurements, probes and deliberate breaks) are on `archive/scratch-scripts-2026-12-21` (`eff85e1`: archived, never reviewed, never merge). No process and no wait is running. Free space: 76 GB. One more guard refusal of the coordinating session, word for word: "folder-guard: refused by rule e (the settings files and the guard are changed by Michael by hand): /Users/mtbanta/Projects/sib-tech/*" (false: the file patterns of a copy between scratch folders; done as a plain copy without patterns).
