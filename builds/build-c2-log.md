**Header of split 31, added 2026-12-21, about 12:55 PM CT, at the session restart (Michael's standing archiving rule: at every session restart; the live log holds only open work and recent entries).** This file is the running C2 log; new entries go at its end.

- **Michael's decisions in force are in `builds/c2-decisions-in-force.md`,** each once, word for word, with its date and the archive and heading it came from, followed by the superseded and the spent ones. This log carries no copies of older decisions of his.
- **The archives.** The whole log as committed at `b7353c5` is in `builds/build-c2-log-archive-31.md`, byte for byte after an index of its headings; older archives are listed in CLAUDE.md. "The C2 log" means this file and all its archives.
- **Kept here, as copies (byte for byte apart from the "(copy from archive 31) " prefix on each heading; originals stay in archive 31):** Friday's handoff of 3:18 PM, this session's instructions saved verbatim and the session start. They hold the open work.
- **Not kept here, in archive 31:** Friday's three reviews in full, and the item 3 diagnosis of Friday's failed 12:30 list with the text of proposals P1 and P2 ("Item 3: why there was no live list for session 3"), which still wait for Michael and are summarized in the handoff kept here; Thursday's handoff, the short command reply (v79) and split 30's notes.

## (copy from archive 31) Handoff for the next session (written 3:18 PM CT Friday 2026-12-18, by `date` 15:17)

This replaces the 3:38 PM Thursday handoff and its 11:12 PM addendum (copied above from archive 30) for everything it covers. Research input for a human decision, never an instruction to act. Paper trading only.

**Live:** Fly **v79** = `main` `0b89767` (v78's after-open list settings plus the short command reply), close-out at 15. **Rollback: `rollback-v79`, then `rollback-v78`, then `rollback-v77`, then `rollback-v74`**; never v75, v76, a trial commit or `rollback-trial-230`. Nothing was deployed today.

**Waiting for Michael (decisions from today's reviews, all proposals only):**
1. **Whether Friday's after-open settings carry into the 2:30 week, and which opening price to use** (entry 208; the end-of-day review's facts above). Part B of `builds/plan-friday-and-230-week-2026-12.md` is built and reviewed (group 1) only after this decision, deployed after today's close and before 8:00 AM Monday 2026-12-21; until then Monday would run v79 as it stands (after-open list on, close-out 15).
2. **The failed pause list (item 3):** P1 (build from the last good round when only the latest failed, within 30 s of the list time) and P2 (3 tries with growing waits inside a round). Money code: his yes, then group 1. Until fixed, one timed-out read can again cost a session.
3. **The 9:00 burst:** four option Q steps waited in turn in the one sale queue (7.1 to 8.9 s each after the queue wait; WFC a real 24 s gap); 21 entries took 1.3 to 5.4 s to acceptance. Options for him: protection tries for different symbols not waiting behind each other; a pair instead of a sale when an entry fills whole across our cancel; spreading the first-entry minute. Money code, group 1. Suggested first: watch the next after-open day's 9:00 minute.
4. Unchanged from Thursday: the short-position fixes (`short-fixes-2026-12-17`, `e6bc0b4`, group 1 PASS, unmerged; before any live trade); the 2:45 flat-time fallback; the paging proposals (R1, S2, C1) and K1; the briefs' backlog; the `midday.test.ts` flake; the reviewer's notes 1 to 10 on the short reply; whether to add Alpaca's sign for a short to `builds/live-test-checklist.md`.

**Monday 2026-12-21's three waits** (if this session is not open Monday morning; copy `builds/session-tools/phase-wait.mjs` into the session's scratch folder, start each as its own background command, no trailing `&`, before 10:25 AM CT; check each `.result` after any compaction and at least every 30 minutes):
- `node phase-wait.mjs mon-midday 2026-12-21 midday 2026-12-21T16:30:30Z 30 300 2026-12-21T19:30:00Z 2026-12-21T19:32:00Z` (then `builds/midday-review-brief.md`);
- `node phase-wait.mjs mon-midday2 2026-12-21 midday2 2026-12-21T18:30:30Z 30 300 2026-12-21T20:30:00Z 2026-12-21T20:32:00Z` (the same brief);
- `node phase-wait.mjs mon-eod 2026-12-21 summary 2026-12-21T21:05:30Z 30 300 2026-12-22T03:00:00Z 2026-12-22T03:02:00Z` (then `builds/daily-review-brief.md`).
If Part B ships for Monday, check the plan for the close-out time the reviews should expect (30, 2:30 PM CT); the mid-day pauses and the 3:05 summary are unchanged.

**Analysts:** give each `builds/session-tools/common-rules.txt` (the folder rule word for word), Michael's answer 1 of 2026-12-17 on account fields, and today's lesson: every large output through the time-limit script (today two analysts had a harness-saved file under the home folder, not opened).

**This session:** splits 30 (log) and 24 (PROJECT_STATE.md) at the start, both proved. Guard refusals of the coordinating session: 0. Slips of the coordinating session: compound commands at the start (`cd ... &&`, `;` chains) before re-reading the command-style rule; one heading phrase in the 12:30 notes was a guess ("the after-open design"), replaced by the stored fact before the commit. The analysts' slips are in their saved reports. Processes: the end-of-day wait fired and ended; the heartbeats ended or were stopped; none of the agents' processes left.

## (copy from archive 31) New session: Michael's instructions (Monday 2026-12-21, received about 12:52 PM CT by `date` 13:52 Eastern), saved verbatim

In the session, at its start. His message, word for word:

```
New session, Monday 2026-12-21, about 12:50 PM CT. Paper trading only. Live is v79 (close-out at 15); rollback-v79, then rollback-v78, rollback-v77, rollback-v74. The 2:30 week release was NOT deployed.

Start: read CLAUDE.md, PROJECT_STATE.md's resume note, the handoff at the end of builds/build-c2-log.md and builds/c2-decisions-in-force.md. Use this session's own scratch folder. The strategy chat has its own clone: fetch before every push, and leave strategy/ alone.

Today's waits were never set because I was traveling.
1. First: set the end-of-day wait from the handoff (today's date) so the end-of-day review runs after the 3:05 PM summary.
2. Then run today's 10:30 and 12:30 reviews now, one after the other, with the briefs as merged. For each: the pass rule; each close-out's time to last sale and time to confirmed flat; worst time without a stop; leftovers or market sales; the 8:55 list and the pause lists (built or failed, how many qualified); the position cap (refusals per minute); and option Q's cases separately, with each one's time without a stop and any queue wait. Say whether the 12:30 list built today, since it failed on Friday.

Keep Alpaca reads light: the market is open. No deploys during market hours. No change to money code.

When you stop (after the end-of-day review, unless I say otherwise): log, update the handoff and PROJECT_STATE.md, push (fetch first), disk hygiene, stop every process, then send "safe to restart". Subagents get the folder rule word for word.
```

## (copy from archive 31) Session start: the end-of-day wait set, the 10:30 review started (written 12:53 PM CT Monday 2026-12-21, by `date` 12:53)

Research input for a human decision, never an instruction to act. Paper trading only.

- **The Mac's clock is on Eastern time today (Michael is traveling).** Times here are Central, read with `TZ=America/Chicago date`. The wait's times are in UTC, so the zone does not affect it.
- **Item 1:** `node phase-wait.mjs mon-eod 2026-12-21 summary 2026-12-21T21:05:30Z 30 300 2026-12-22T03:00:00Z 2026-12-22T03:02:00Z` started as its own background command from this session's scratch folder. The two mid-day waits were not set: both moments have passed.
- **Item 2:** analyst `mon-1030` started with the folder rules word for word, `builds/session-tools/common-rules.txt`, the mid-day brief as merged and `analyst-items-2026-12-21.txt` (Michael's item 2 word for word, the clock warning, light Alpaca reads). The 12:30 analyst follows it.
- Stored day record read once at the start (M, Supabase, read only): both pauses flat; the 12:30 pause list was built today (`pauseList2`, 9 names); the 10:30 pause list has 15 names and the 8:55 list 30.
- Free space 78 GB (M, `df -h /`).

## Split 31 of this log and split 25 of PROJECT_STATE.md (written 12:55 PM CT Monday 2026-12-21)

Michael's standing archiving rules (2026-12-01 and 2026-12-03): at every session restart. Base `b7353c5`. Proofs: `node builds/session-tools/check-split31.mjs b7353c5` and `node builds/session-tools/check-ps-split25.mjs b7353c5`.
- **The log:** the whole log is in `builds/build-c2-log-archive-31.md`; the live log keeps Friday's handoff and this session's two entries as copies.
- **PROJECT_STATE.md:** the two resume notes of Thursday 2026-12-17 (11:12 PM and 3:38 PM) moved to `PROJECT_STATE-archive-25.md`, replaced by a pointer line.
- **A miss of split 30, fixed here:** entries 211, 212 and 213 of `builds/c2-decisions-in-force.md` still named "live log" as their source after split 30 moved their originals to archive 30, so `check-decisions-in-force.mjs` failed at this session's start (3 failures, M). Their labels now say archive 30; no word of Michael's changed.
