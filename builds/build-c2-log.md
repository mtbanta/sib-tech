**Header of split 29, added 2026-12-17, about 7:42 AM CT (by `date` 07:42), at the session restart (Michael's standing archiving rule: at every session restart; the live log holds only open work and recent entries).** This file is the running C2 log; new entries go at its end.

- **Michael's decisions in force are in `builds/c2-decisions-in-force.md`,** each once, word for word, with its date and the archive and heading it came from, followed by the superseded and the spent ones. This log carries no copies of older decisions of his.
- **The archives.** The whole log as committed at `4267bb3` (the split 28 header, its copies from archive 28, then every section from "Michael's answers on Friday, the 2:30 week and item 2 ..." of 10:34 PM Wednesday through this morning's session start) is in `builds/build-c2-log-archive-29.md`, byte for byte after an index of its headings; older archives are listed in CLAUDE.md. "The C2 log" means this file and all its archives.
- **Kept here, as copies (byte for byte apart from the "(copy from archive 29) " prefix on each heading; originals stay in archive 29):** the handoff of 11:07 PM Wednesday, Michael's instructions and answers of this morning (entry 210), and this morning's session start. They hold the open work. The handoff's Thursday wait commands point to the 10:21 PM handoff, whose original is in archive 28 (a copy also in archive 29).
- **Not kept here:** the copies from archive 28 (entry 207, the 10:21 PM handoff), split 28's notes, the rollback order entry, Michael's answers of 10:34 PM (entry 208), the 10:35 PM update, Wednesday night's instructions (entry 209), the builds of Wednesday night and group 1's round 2 PASS on `541b6c0`. Each is finished or carried by the handoff kept here; his decisions are in the decisions file; all stay in archive 29, byte for byte.

## (copy from archive 29) Handoff for the next session (written 11:07 PM CT Wednesday 2026-12-16, by `date` 23:06)

This replaces the handoff of 10:21 PM and its update of 10:35 PM for everything it covers; their waiting list, branches and Thursday's wait commands still apply except where this one changes them. Research input for a human decision, never an instruction to act. Paper trading only.

**Live:** Fly **v77** = `3b3884c` (v74 plus option Q), close-out at 15 (2:45 PM CT). **Rollback: `rollback-v77`, then `rollback-v74`;** never v75, v76, T, T2 or `rollback-trial-230`. `main` now also carries tonight's docs (briefs, plan, log, entry 209); `git diff 3b3884c main -- stacks/cyrus` is empty, so `main`'s stack is still v77's.

**Thursday 2026-12-17 (option Q's first full day, the normal list, limits approved):** start the three waits from the 10:21 PM handoff (in archive 28's copy kept above) before 10:25 AM CT, each as its own background command from the session's scratch folder, no trailing `&`; check each `.result` after any compaction and at least every 30 minutes. Reviews with `builds/midday-review-brief.md` and `builds/daily-review-brief.md` as merged tonight (their new top sections apply from Thursday: field-only Alpaca reads; the after-open list parts apply only once `liveListTime` is a number, so not Thursday). Report option Q's cases separately. No deploys during market hours.

**Thursday after the 3:05 PM summary, before 8:00 AM Friday: deploy Friday's release** by `builds/plan-friday-and-230-week-2026-12.md`, Part A, steps 1 to 7: confirm `rollback-v77` on GitHub; merge `friday-2026-12-18` into `main` (merge commit, no rebase) and confirm `git diff 541b6c0 main -- stacks/cyrus` is empty; fetch and push; a clean `--no-local` clone of `main`, `npm ci`, the full suite alone; `offhours-deploy.mjs` check-only then deploy; the stored `worker_started` row must show `liveListTime: 25`, `firstEntryMinutesAfterOpen: 30`, `liveListSize: 30`, `maxOpenPositions: 20`, `listCheck: "on"`, `trendPreset: "aggressive"`, `closeoutMinutesBeforeClose: 15`, `shadowWatch: "on"` and no `setting_invalid` row (otherwise roll back to `rollback-v77` before 8:00 AM and tell Michael); push the new release's marker; CLAUDE.md's state line (the new release, then `rollback-v77`, then `rollback-v74`).

**Friday 2026-12-18:** the waits as Thursday's with Friday's date; the reviews by the merged briefs (the after-open list in full; refusals as per-minute counts, names "not recorded"; at the end of the day the opening-price comparison and the pause reference rows). Tell each analyst, from group 1's notes: in list mode `shadow_warmup` shows 0 names and the 8:45 `overlapWithLiveList` is 0 (expected); the shadow open row lists at 8:45, not 8:55; the pause record's `windowStart` aggressive column is a 15-minute start, not the live 10-minute pause list (the `shadow_list` row mirrors that). Michael decides after Friday's review whether Friday's settings carry into next week and which opening price to use.

**The 2:30 week (Monday 2026-12-21 to Thursday 2026-12-24):** Part B of the plan: built and reviewed (group 1) after Michael's decision on Friday's settings, deployed after Friday's close and before 8:00 AM Monday; the switch-back to 15 after the 12:00 CT close of Thursday 2026-12-24, confirmed in `worker_started`; the guard check before 8:00 AM Monday 2026-12-28. The coded end date is a proposal only, waiting for Michael.

**Backlog from tonight's reviews (not built):** the briefs' "most positions at once" could use `flat` mode and net shares per symbol (exit legs miss separate sales) and read from midnight Central; a field-picking option for `alpaca-orders.mjs`. The `midday.test.ts` cut-off flake (failed once tonight in the builder's suite, passed in the reviewer's).

**Waiting for Michael (unchanged):** the paging proposals (R1, S2, C1) and K1; the close-out view age; the move phase leaving the last position unmoved; option Q still unmeasured; the earlier items of the 7:31 PM handoff.

**Branches:** `friday-2026-12-18` (`541b6c0`, reviewed, to merge at Thursday's deploy); `briefs-2026-12-16` (merged); the others as in the 7:31 PM handoff.

**Guard refusals this session:** 1 (the builder, rule b, about 10:46 PM, redone plainly). **Slips:** 3 (inline `python3` and `cd ... &&` chains until about 10:52 PM; the instructions' last line first split; one full test listing printed), all in tonight's build entry. **Processes:** none of the builder's or the reviewers' running (no waits started tonight). Free space 73 GB.

## (copy from archive 29) New session: Michael's instructions and answers (Thursday 2026-12-17, morning; received about 7:36 AM CT by `date` 07:36), saved verbatim

In the session, at its start. His message, word for word:

```
New session, Thursday 2026-12-17 morning. Paper trading only.

Start: read CLAUDE.md, PROJECT_STATE.md's resume note, the handoff at the end of builds/build-c2-log.md, builds/c2-decisions-in-force.md and builds/plan-friday-and-230-week-2026-12.md. Use this session's own scratch folder. Live is v77 (main, close-out at 15, option Q); rollback-v77, then rollback-v74. The strategy chat has its own clone: fetch before every push, and leave strategy/ alone.

First: record my answers to last night's three questions, word for word in the log and in the decisions file (its check must pass):
1. Account fields: yes. Analysts may read equity, cash and buying power, and no other account field.
2. Cap refusals counted per minute, with no names: accepted.
3. Coded end date for the 2:30 week: no. The procedural guard in Part B stands. The thin second session on the half day, Dec 24, is intended.

Then, before 10:25 AM CT: set today's three waits from the handoff (the 10:30 and 12:30 pauses, and the end of day).

Reviews (10:30, 12:30, end of day), using the briefs as merged last night:
- Report option Q's cases separately: each trigger, what Q did, and its timing. If Q never triggers, say so.
- For every close-out, report time to last sale (the speed measure) and time to confirmed flat.
- Before the open, equity was 15294.08 against a day start of 15321.70 with no positions. Explain the difference from activity types and amounts only (never descriptions or other account fields).

Evening, after the 3:05 PM summary and before 8:00 AM Friday: deploy Friday's release exactly as in Part A of the plan (steps 1 to 8). That means the rollback check first, a merge without rebase, a clean --no-local copy, the off-hours checker, a worker_started row showing all six settings and no setting_invalid row, and the rollback-v78 marker (or the release's real number). If anything differs, roll back to rollback-v77 before 8:00 AM and tell me. Set Friday's three waits only if this session will still be open Friday morning; otherwise put them at the top of the handoff.

Reviews: up to 3 rounds per group, stopping at a pass. No change to money code beyond what's asked. No deploys during market hours.

When you stop: log, update the handoff and PROJECT_STATE.md, push (fetch first), disk hygiene, stop every process except any waits, then send "safe to restart". Subagents get the folder rule word for word.
```

**Builder's notes (not Michael's words):** "Last night's three questions" were asked in the builder's closing reply of Wednesday night, not saved in this log; his answers stand on their own. Answer 1 widens the briefs' field-only rule (entry 207 item 4: "read only the fields needed") to name the three account fields an analyst may read; answer 2 accepts the briefs' wording (refusals as per-minute counts, names "not recorded"); answer 3 settles Part B's proposal 3 of `builds/plan-friday-and-230-week-2026-12.md` (no coded end date; guards 1 and 2 stand) and confirms the half day's short second session (10:30 close-out, entries until 11:00, close-out at 11:30). The briefs are not edited this morning: answer 1 is given to each analyst in its instructions until a reviewed brief change carries it.

## (copy from archive 29) Session start: the answers recorded, the waits, the morning's equity difference measured (written 7:40 AM CT Thursday 2026-12-17, by `date` 07:39)

Research input for a human decision, never an instruction to act. Paper trading only.

- **Michael's three answers** saved above and as entry 210 of `builds/c2-decisions-in-force.md` (with his review and evening-deploy instructions as a second block); `check-decisions-in-force.mjs` PASS; pushed as `f83de13` (the push scan's "SECRET SCAN (push): clean").
- **The three waits** (the handoff's commands, unchanged), `phase-wait.mjs` copied into the session's scratch folder, each its own background command, no trailing `&`, started about 7:37 AM CT: `thu-midday` **process id 84852**, `thu-midday2` **84856**, `thu-eod` **84859**, all running (M, `ps`).
- **The morning's equity difference (Michael's item), measured, activity types and amounts only** (scratch scripts `activities-types.mjs` and `fills-and-history.mjs`, which print only the account's equity, cash and buying power, activity types and sub-types, dates, amounts and fill side, quantity, price and time): equity, cash and buying power 15294.08, no positions. The gap of 27.62 is **Wednesday 2026-12-16's trading result:** its 597 fills (294 buys, 303 sells, the last at 20:30:05Z, the 2:30 trial close-out) net **-26.92** in cash, and Wednesday's fees **-0.70** (FEE/REG -0.69, FEE/CAT -0.01): -26.92 - 0.70 = -27.62 = 15294.08 - 15321.70. Alpaca's daily equity history agrees (15321.70, then 15294.08). **Why the day start still showed Tuesday's close:** Thursday's day row was created at Wednesday's 3:10 PM evening post (`ensureDay` in `stacks/cyrus/src/morning.ts`), when Alpaca's previous-close equity was still Tuesday's 15321.70 (the stored day start of Wednesday 2026-12-16 is the same figure); arming at 8:25 AM CT (`armDay`) re-reads it and replaces the day start. Thursday is not armed yet at 7:39 (the stored `armed` phase is empty). A one-time read at 8:26:30 AM CT (background, bounded) checks the stored day start after arming. No account field other than equity, cash and buying power was read; no description was printed.
- **Slips of the builder's (counted):** (1) the session's first commands used `cd ... &&` chains and compound one-liners (`git -C ...; ...`), against Michael's command-style rules of 2026-12-03; plain calls since. (2) One `grep -o` on `stacks/cyrus/.env.local` listed its key names (names only, no value printed), where the rule says to read the key file only through a Node reader; not repeated. (3) One `Read` of a harness output file under the home folder was refused by the guard (rule a) before anything was read; the log was read in place instead.
- **Guard refusals:** 2. (a) the Read above, rule a, about 7:37 AM; (b) a `Write` to the scratch folder's parent (the path missing its last folder), rule f, between 7:37 and 7:39 AM (by the `date` calls around it): rewritten to the right scratch path, not worked around.
- Free space 73 GB (M, `df`).

## Split 29 of this log and split 23 of PROJECT_STATE.md (written 7:44 AM CT Thursday 2026-12-17, by `date` 07:43)

Research input for a human decision, never an instruction to act. Paper trading only.

- **Why now:** the standing archiving rules (at every session restart); split 28 was made at the stop before Wednesday night's restart, and that night's session (10:39 PM) stopped without one, so this restart is the first since.
- **The log:** archive 29 holds the whole log at `4267bb3` (216 lines, 12 headings indexed); this log keeps copies of the 11:07 PM handoff, this morning's instructions and answers, and the session start (made by the scratch script `make-split29.mjs`). Proof `builds/session-tools/check-split29.mjs 4267bb3`: ALL CHECKS PASSED (written apart from the maker; a copy of split 28's proof with the numbers changed).
- **PROJECT_STATE.md:** the resume note of 10:21 PM Wednesday moved to `PROJECT_STATE-archive-23.md`, a pointer in its place. Proof `builds/session-tools/check-ps-split23.mjs 4267bb3`: ALL CHECKS PASSED.
- **The decisions file:** entries 208, 209 and 210 relabelled from "live log" to "archive 29"; `check-decisions-in-force.mjs` PASS.
- **CLAUDE.md** names archive 29 and the live log's start at split 29 (thirty files).
