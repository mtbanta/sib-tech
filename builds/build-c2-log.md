**Header of split 35, added 2026-12-22, about 3:40 PM CT, at the session restart (Michael's standing archiving rule: at every session restart; the live log holds only open work and recent entries).** This file is the running C2 log; new entries go at its end.

- **Michael's decisions in force are in `builds/c2-decisions-in-force.md`,** each once, word for word, with its date and the archive and heading it came from, followed by the superseded and the spent ones. This log carries no copies of older decisions of his.
- **The archives.** The whole log as committed at `6894095` is in `builds/build-c2-log-archive-35.md`, byte for byte after an index of its headings; every archive and what it holds is listed in `builds/build-c2-log-index.md`. "The C2 log" means this file and all its archives.
- **Kept here, as copies (byte for byte apart from the "(copy from archive 35) " prefix on each heading; originals stay in archive 35):** the evening list of Tuesday 2026-12-22 (answered since, entry 234) and the handoff of 3:18 PM that day (replaced by a later handoff below once that is written).
- **Not kept here, in archive 35:** the 10:50 PM and 11:58 PM handoffs of Monday 2026-12-21, Tuesday 2026-12-22's builds (the `status` items, the clock check, the loss stop change, the record-only additions) with their reviews, that day's three trading reviews, and Michael's decisions of entries 225 to 233.

## (copy from archive 35) The evening list for Michael (entry 232; written 3:18 PM CT Tuesday 2026-12-22, from the clock): nothing on it is built

Builder's recommendations. The causes of 1 to 3 were read in the code, not run.

| | Item | Recommendation | Group |
|---|---|---|---|
| 1 | The `stop` help line says positions keep their stops until the close-out; not true once the daily loss stop has fired (piece 3) | build (already approved, held) | 2 |
| 2 | The evening limits post says "from your approval on" a date that is the day the limits were FOR (`morning.ts`, `carried` holds the trade date); the help text and one test carry the same words | build | 2 |
| 3 | The 5-minute count in `trading` cuts off the seconds of its end time, so entries of 9:00:00 to 9:00:48 sat under "8:55 to 9:00"; the count is right, and any line can read this way (`flushDigest`, label only) | build | 2 |
| 4 | BP at 9:00, 7.56 s without a stop, 6.3 s of it reads | watch; the record that splits the reads is built (entry 233) | 1 if the reads change |
| 5 | The 9:00 split: one case against five and four | keep as it is, watch | 1 |
| 6 | Change 1 and P1 not exercised live | watch | 1 |
| 7 | Slow order syncs after 5-minute marks (48, up to 9.9 s, no harm found) | watch only (ruling of 2026-12-11) | 1 |
| 8 | The trailing stop reaches its own 36 requests a minute with 20 positions; 28 raises held back | nothing; the design | 1 |
| 9 | The summary's peak exposure (4,568) is above held cost (4,001) | nothing; the gate's cautious view (inferred) | 2 |

If Michael says yes to 1 to 3: all three on piece 3's branch in one group 2 review, unmerged until after the switch-back.

## (copy from archive 35) Handoff for the next session (written 3:18 PM CT Tuesday 2026-12-22, from the clock)

This replaces the earlier handoffs' items on waits, the switch-back's first check and what waits for Michael; the rest of the 10:50 PM handoff of 2026-12-21 still holds. Research input for a human decision, never an instruction to act. Paper trading only.

**1. WEDNESDAY 2026-12-23'S THREE WAITS: NOT SET. Start them before 10:25 AM CT Wednesday.** Copy `builds/session-tools/phase-wait.mjs` into the session's own scratch folder, then start each as its own background command, no trailing `&`, with that folder's full path in place of SCRATCH (times are UTC):
- `node SCRATCH/phase-wait.mjs wed-midday 2026-12-23 midday 2026-12-23T16:30:30Z 30 300 2026-12-23T19:30:00Z 2026-12-23T19:32:00Z` (then `builds/midday-review-brief.md`);
- `node SCRATCH/phase-wait.mjs wed-midday2 2026-12-23 midday2 2026-12-23T18:30:30Z 30 300 2026-12-23T20:30:00Z 2026-12-23T20:32:00Z` (the same brief);
- `node SCRATCH/phase-wait.mjs wed-eod 2026-12-23 summary 2026-12-23T21:05:30Z 30 300 2026-12-24T03:00:00Z 2026-12-24T03:02:00Z` (then `builds/daily-review-brief.md`).

Check `SCRATCH/<name>.result` after any compaction and at least every 30 minutes. The close-out is at 2:30 PM CT. Thursday is a half day (close 12:00 PM CT, close-out 11:30 AM CT): its waits need other times, from Part B of `builds/plan-friday-and-230-week-2026-12.md`.

**2. THE SWITCH-BACK TO 15 (must not be missed):** as in item 2 of the 10:50 PM handoff of 2026-12-21, but the first check is `git diff 33d4afa main -- stacks/cyrus scripts .githooks`: empty, or only changes reviewed later. `main` also holds the `status` items (group 2 PASS). No deploy before it.

**3. Then, only once the switch-back is deployed and verified, merge** `close-clock-check-2026-12-22` (`96824a1`, group 1), `loss-stop-stays-2026-12-22` (`6ba95cf`, group 1, or its later commit if the wording fixes are built there) and `sale-records-2026-12-22` (`1a43931`, group 2). They change some of the same sale code or its records: check each merge by eye and run the full suite. They ship in the next release.

**4. Waiting for Michael:** the evening list above; items 7(b) and 7(c) of the 10:50 PM handoff.

**5. Slip (builder, this evening):** a search with backticks inside double quotes made the shell try to run `stop` as a command; no such command exists, nothing ran. No guard refusal since the last tally.

**6. Disk and processes:** 75 GB free. All three waits fired and ended; no process of this session is running. The three branches' working copies are removed (all on GitHub); recreate one with `git worktree add`.

## New session: Michael's instructions and his answer to the evening list (Tuesday 2026-12-22, evening; received about 3:33 PM CT by `date` 16:33 Eastern), saved verbatim

New session, Tuesday 2026-12-22 evening. Paper trading only. Live is v80 (main plus the 2:30 close-out setting, through Thursday); rollback-v79 has none of v80's new pieces. Thursday after the 12:00 PM CT close, the switch-back deploys main with the close-out at 15.

Start: read CLAUDE.md, PROJECT_STATE.md's resume note, the handoff at the end of builds/build-c2-log.md and the decisions-file index (full entries for the areas you touch). Use this session's own scratch folder. The strategy chat has its own clone: fetch before every push, and leave strategy/ alone.

First, record my answer to the end-of-day list word for word in the log and the decisions file:
"Yes: build wording fixes 1, 2 and 3 together on piece 3's branch, one group 2 review, unmerged until after Thursday's switch-back. Watch items 4 to 7 as you recommend; 9 stays as it is. For item 8, add to the review briefs: count the stop raises held back by the trail's request limit, per session. No change to the trail itself."

Tonight:
1. Build wording fixes 1 to 3 on piece 3's branch (the loss stop branch), one group 2 review, up to 3 rounds, stopping at a pass. Unmerged until after Thursday's switch-back.
2. Add the item 8 count to the review briefs (group 2, merged now).
3. Check the handoff lists everything that merges after Thursday's switch-back, in order: the clock check (with the 2-second cap), the loss stop with its wording fixes, and the record-only additions. Each merge gets the full suite. Plus the switch-back itself, first.

Wednesday: start the three waits from the top of the handoff before 10:25 AM CT (close-out at 2:30), and run the 10:30, 12:30 and end-of-day reviews with the briefs as they stand, if this session is still open. No deploys during market hours. No new behavior in money code without my yes.

When you stop: log, update the handoff and PROJECT_STATE.md, push (fetch first), disk hygiene, stop every process you started except waits still needed, then send "safe to restart". Subagents get the folder rule word for word.

(End of Michael's message. In the decisions file: entry 234.)

## Split 35 of this log and split 29 of PROJECT_STATE.md; Wednesday's waits started (written 3:37 PM CT Tuesday 2026-12-22, by `date` 16:37 Eastern)

- **Splits:** this log at `6894095` is in archive 35, PROJECT_STATE.md's two Monday night resume notes are in its archive 29. Both proofs pass (`check-split35.mjs 6894095`, `check-ps-split29.mjs 6894095`). The decisions file's labels for entries 225 to 233 now name archive 35.
- **Wednesday 2026-12-23's three waits run in this session** (started about 3:34 PM CT Tuesday, the commands of the 3:18 PM handoff). A restart ends them; the commands stay in the handoff.
