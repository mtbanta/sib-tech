**Header of split 32, added 2026-12-21, about 5:23 PM CT, at the session restart (Michael's standing archiving rule: at every session restart; the live log holds only open work and recent entries).** This file is the running C2 log; new entries go at its end.

- **Michael's decisions in force are in `builds/c2-decisions-in-force.md`,** each once, word for word, with its date and the archive and heading it came from, followed by the superseded and the spent ones. This log carries no copies of older decisions of his.
- **The archives.** The whole log as committed at `2a7b23d` is in `builds/build-c2-log-archive-32.md`, byte for byte after an index of its headings; older archives are listed in CLAUDE.md. "The C2 log" means this file and all its archives.
- **Kept here, as copies (byte for byte apart from the "(copy from archive 32) " prefix on each heading; originals stay in archive 32):** Monday's handoff of 3:19 PM and this session's instructions and answers saved verbatim. They hold the open work.
- **Not kept here, in archive 32:** Monday's three reviews in full, and "Michael's questions for tonight's release" with the builder's answers (the designs and estimates of change 1, the 9:00 split and P1).

## (copy from archive 32) Handoff for the next session (written 3:19 PM CT Monday 2026-12-21, by `date` 15:18)

This replaces Friday's 3:18 PM handoff (copied above from archive 31) for everything it covers. Research input for a human decision, never an instruction to act. Paper trading only.

**Live:** Fly **v79** = `main` `0b89767` (the after-open list settings plus the short command reply), close-out at 15. **Rollback: `rollback-v79`, then `rollback-v78`, then `rollback-v77`, then `rollback-v74`**; never v75, v76, a trial commit or `rollback-trial-230`. Nothing was deployed today. The 2:30 release was not deployed, so today closed out at 2:45.

**First: tonight's release (Michael plans one, before 8:00 AM CT Tuesday 2026-12-22). Nothing is built yet; it waits for his answers:**
1. Do Friday's after-open settings stay on through Thursday 2026-12-24? (Entry 208 leaves it to him after Friday's review; the 9:00 split assumes yes.)
2. Keep the current opening price, or change it? (Two days of figures: the first IEX trade matched the official open more often on both.)
3. Does he approve, for tonight: the 2:30 close-out settings (Part B of `builds/plan-friday-and-230-week-2026-12.md`, its dates changed to Tuesday 2026-12-22 to Thursday 2026-12-24), change 1, the 9:00 split (option A, 3 s) and P1? The answers above ("Michael's questions for tonight's release") hold each design, risk and estimate. All group 1, at most three rounds, stopping at the first pass.
- **Order:** the 2:30 settings first, built and reviewed on their own so nothing else can block them. Cut in this order if time runs short: P2, change 1, P1, then the split (`trades 10` by command instead).
- **If the 2:30 release ships:** no rollback marker for it (a 2:30 release is never a rollback target); `worker_started` must show `closeoutMinutesBeforeClose: 30` and no `setting_invalid`; and the switch-back to 15 goes to the top of that night's handoff: after Thursday 2026-12-24's 12:00 PM CT close and the 12:05 summary, before 8:00 AM CT Monday 2026-12-28.
- **Tuesday's limits:** the evening post went out at 3:10:05 PM CT; when the review read it, all four limits were waiting for Michael. No trading Tuesday if any is undecided at the open.

**Waiting for Michael besides (proposals only):** how Alpaca's slow reads inside a protection try are scored; the capped entry's 5 second limit starting at Alpaca's submission instead of its creation; records-only items (a fast sale's turn time and reads, each entry's real send time, the pause watch's slowest round, the summary's "lowest budget" counted from the open). Unchanged from Friday: the short-position fixes (`short-fixes-2026-12-17`, `e6bc0b4`, group 1 PASS, unmerged; before any live trade); the 2:45 flat-time fallback; the paging proposals (R1, S2, C1) and K1; the briefs' backlog; the `midday.test.ts` flake; the reviewer's notes 1 to 10 on the short reply; Alpaca's sign for a short in `builds/live-test-checklist.md`.

**Tuesday 2026-12-22's three waits** (copy `builds/session-tools/phase-wait.mjs` into the session's scratch folder; start each as its own background command, no trailing `&`, before 10:25 AM CT; check each `.result` after any compaction and at least every 30 minutes; the times are UTC, so the Mac's time zone does not matter):
- `node phase-wait.mjs tue-midday 2026-12-22 midday 2026-12-22T16:30:30Z 30 300 2026-12-22T19:30:00Z 2026-12-22T19:32:00Z` (then `builds/midday-review-brief.md`);
- `node phase-wait.mjs tue-midday2 2026-12-22 midday2 2026-12-22T18:30:30Z 30 300 2026-12-22T20:30:00Z 2026-12-22T20:32:00Z` (the same brief);
- `node phase-wait.mjs tue-eod 2026-12-22 summary 2026-12-22T21:05:30Z 30 300 2026-12-23T03:00:00Z 2026-12-23T03:02:00Z` (then `builds/daily-review-brief.md`).
The mid-day pauses and the 3:05 summary are the same with a 2:30 close-out; the reviews should then expect the regular close-out at 2:30 PM CT.

**Analysts:** give each `builds/session-tools/common-rules.txt` (the folder rule word for word); account fields are equity, cash and buying power only (entry 210; not last equity); every read and script through the time-limit script (all three slipped on this today).

**This session:** split 31 of this log and split 25 of PROJECT_STATE.md, both proved; the decisions file's entries 211 to 213 relabelled to archive 30 (`check-decisions-in-force.mjs` passes). Guard refusals of the coordinating session: 1, a false alarm (word for word: "folder-guard: refused by rule e (the settings files and the guard are changed by Michael by hand): /Users/mtbanta/Projects/sib-tech/apart\)$/{f"; a search pattern read as a path; the same lines were read by line number instead). Slips of the coordinating session: compound commands (`cd ...;` and `&&` chains) for several reads and commits; "last equity" listed for the analysts against entry 210 (corrected, never read); the "encouraging" remark on option A, corrected above. The analysts' slips are in their saved reports; the 12:30 analyst had two oversized reads saved by the harness under the home folder, not opened. Processes: the end-of-day wait fired and ended; the heartbeats ended; none left.

## (copy from archive 32) New session: Michael's instructions and answers for tonight's release (Monday 2026-12-21, evening; received about 5:21 PM CT by `date` 18:21 Eastern), saved verbatim

In the session, at its start. His message, word for word:

```
New session, Monday 2026-12-21 evening. Paper trading only. Live is v79 (close-out at 15); rollback-v79, then rollback-v78, rollback-v77, rollback-v74.

Start: read CLAUDE.md, PROJECT_STATE.md's resume note, the handoff at the end of builds/build-c2-log.md, builds/c2-decisions-in-force.md and builds/plan-friday-and-230-week-2026-12.md. Use this session's own scratch folder. The strategy chat has its own clone: fetch before every push, and leave strategy/ alone.

First, record my answers word for word in the log and the decisions file (its check must pass):
1. Friday's after-open settings stay on through Thursday 2026-12-24: yes.
2. Opening price: keep the current one for now.
3. Approved for tonight: the 2:30 settings for Tue 2026-12-22 to Thu 2026-12-24, change 1, the 9:00 split (option A, 3 s gap) and P1, with one change: P1 uses the last good price read only if it is at most 20 seconds old (not 30).
Also correct the plan's dates to Tuesday through Thursday, and put the switch-back to 15 after Thursday's 12:00 PM CT close at the top of the handoff.

Tonight's release, in this order, each reviewed under group 1 (up to 3 rounds per group, stopping at a pass):
a. The 2:30 settings first, on their own, so nothing else can block them (Part B of the plan).
b. Change 1: each stock gets its own sale line; the final check before each sell stays single file; close-outs, flatten and the loss stop still run alone, after any sale already under way. Tests must force both overlaps (two sales on the same shares; a close-out or loss stop starting beside a single-stock sale), and a no-op sale must not hold a slot or block other stocks. Report the replayed times for Friday's and today's 9:00 cases.
c. The 9:00 split, option A: a new deploy setting (for example FIRST_ENTRIES_GAP_SECONDS), off by default, set to 3 for this release; one entry every 3 s for the first minute. The position cap and the first-signal rule stay as they are.
d. P1 at 20 s: no retry, no extra requests.

Code goes into main with the close-out at 15. The 2:30 release is main plus the close-out setting of 30 only, so Thursday's switch-back (main, at 15) keeps change 1, the split and P1. The 2:30 release is never a rollback target. A rollback goes to rollback-v79, which has none of the new pieces: say so in the handoff.

Deploy: after this evening's checks, before 8:00 AM CT Tuesday, through the off-hours checker from a clean copy, with the rollback-v79 marker confirmed first. The worker_started row must show the close-out at 30, the new gap setting at 3, Friday's six after-open settings and the shadow watch on, with no setting_invalid row. If any piece hasn't passed review in time, deploy without it, cutting in this order: change 1, P1, then the split. The 2:30 settings are the must-have. If they can't deploy in time either, don't deploy, and tell me.

Do not include the short-position fixes. Don't break Tuesday's approved limits, the rollback markers, or the 10:30 and 12:30 pauses. No change to money code beyond what's asked.

If this session is still open Tuesday morning, set Tuesday's waits from the handoff before 10:25 AM CT (with the 2:30 close-out, check that the end-of-day wait's times still fit). Otherwise leave them at the top of the handoff.

When you stop: log, update the handoff and PROJECT_STATE.md, push (fetch first), disk hygiene, stop every process except any waits, then send "safe to restart". Subagents get the folder rule word for word.
```

## Split 32 of this log and split 26 of PROJECT_STATE.md (written 5:23 PM CT Monday 2026-12-21, by `date` 23:23 UTC)

Michael's standing archiving rules (2026-12-01 and 2026-12-03): at every session restart. Base `2a7b23d`. Proofs: `node builds/session-tools/check-split32.mjs 2a7b23d` and `node builds/session-tools/check-ps-split26.mjs 2a7b23d`.
- **The log:** the whole log is in `builds/build-c2-log-archive-32.md`; the live log keeps Monday's handoff and this session's instructions as copies.
- **PROJECT_STATE.md:** the resume note of Friday 2026-12-18 (3:18 PM) moved to `PROJECT_STATE-archive-26.md`, replaced by a pointer line.
- **The decisions file:** entry 214's label now says archive 32.
