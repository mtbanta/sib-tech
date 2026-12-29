# PROJECT_STATE archive 31 (moved out of PROJECT_STATE.md on 2026-12-29, about 4:40 PM CT, by Michael's archiving rule of 2026-12-03)

Word for word from PROJECT_STATE.md as committed at the split's base (`d3b3d41`). These entries are history: the resume notes of Thursday 2026-12-24 (2:04 PM, 12:50 PM and 7:12 AM CT) and Wednesday 2026-12-23 (3:14 PM CT) were superseded by that of Tuesday 2026-12-29. Michael's decisions in them still stand unless a later entry, the C2 log or CLAUDE.md changes them. Proof: `node builds/session-tools/check-ps-split31.mjs d3b3d41`.

## Index (one line per line of the moved block)

- **Resume note, 2026-12-24 (Thursday, 2:04 PM CT, from the clock).** Read the C2 log's last handoff first; it replaces 
- - **Monday 2026-12-28, before 10:25 AM CT: start three waits.** None is running. The commands are at the top of the ha
- - **Live:** v82 (`main` at `ea2b5ae`), all twelve branches, close-out at 2:45 PM CT. Its start row equals v81's. Its f
- - **Monday is approved,** all four limits and the day settings (bracket 1/2, pair, capped 0.20, trail uncapped) stored
- - **Nothing waits to be merged or deployed.** Waiting for Michael: sending the questions to Alpaca and Anthropic. Test
- - Paper trading only; research input for a human decision, never an instruction to act.
- **Resume note, 2026-12-24 (Thursday, 12:50 PM CT, from the clock).** It replaces the notes below for what it covers; d
- - **Live:** v81 (`main` at `a43b02b`), close-out back at 2:45 PM CT. It has not traded yet. Today's waits have fired a
- - **Merged, not deployed:** all twelve waiting branches (`main` at `ce7c8bb`, 3,496 of 3,496). **The next release wait
- - **Waiting for Michael:** that answer; sending the questions to Alpaca and Anthropic.
- - Paper trading only; research input for a human decision, never an instruction to act.
- **Resume note, 2026-12-24 (Thursday, 7:12 AM CT, from the clock).** Read the C2 log's "Handoff for the next session (w
- - **(Updated 7:36 AM CT.) Today's two waits (half day) run in Thursday morning's session; a restart ends them.** If re
- - `node SCRATCH/phase-wait.mjs thu-midday 2026-12-24 midday 2026-12-24T16:30:30Z 30 300 2026-12-24T17:50:00Z 2026-12-2
- - `node SCRATCH/phase-wait.mjs thu-eod 2026-12-24 summary 2026-12-24T18:05:30Z 30 300 2026-12-25T00:00:00Z 2026-12-25T
- - **After today's 12:00 PM CT close and the 12:05 summary, must not be missed: the switch-back to 15** (deploy `main`)
- - **The resume fix (entry 241) is built:** `resume-remembered-2026-12-24`, `b705da0`, from `54d0e15`; group 1 PASS in 
- - **Live:** v80 (`6bad7a2`), close-out at 11:30 AM CT today. Never a rollback target; rollback goes to `rollback-v79`.
- - **Waiting for Michael:** today's limits on Discord (not looked at since 3:10 PM CT Wednesday), and sending the quest
- - Paper trading only; research input for a human decision, never an instruction to act.
- **Resume note, 2026-12-23 (Wednesday, 3:14 PM CT, from the clock).** Read the C2 log's "Handoff for the next session (
- - **Thursday 2026-12-24 (half day): two waits run in Wednesday's session; a restart ends them.** If restarted, start t
- - **Must not be missed: the switch-back to 15** (deploy `main`) after Thursday's 12:00 PM CT close and the 12:05 summa
- - **Live:** v80 (`6bad7a2`), close-out at 2:30 PM CT, to Thursday. Never a rollback target; rollback goes to `rollback
- - **Wednesday's reviews are all logged:** 82 entries, minus 8.50 dollars before fees, flat overnight; the pass rule ho
- - **The message look (entry 237)** passed group 2, on `message-look-2026-12-23`, `6b26971`; it is the eighth in the ha
- - **The picks (entries 238 to 240):** the failure steps and the question drafts are in `main` (Michael sends the quest
- - Paper trading only; research input for a human decision, never an instruction to act.

## Block, byte for byte

**Resume note, 2026-12-24 (Thursday, 2:04 PM CT, from the clock).** Read the C2 log's last handoff first; it replaces the notes below for what it covers.
- **Monday 2026-12-28, before 10:25 AM CT: start three waits.** None is running. The commands are at the top of the handoff.
- **Live:** v82 (`main` at `ea2b5ae`), all twelve branches, close-out at 2:45 PM CT. Its start row equals v81's. Its first session is Monday; v81 never traded. Rollback goes to `rollback-v81`, then `rollback-v79`.
- **Monday is approved,** all four limits and the day settings (bracket 1/2, pair, capped 0.20, trail uncapped) stored; the record was the same before and after the deploy.
- **Nothing waits to be merged or deployed.** Waiting for Michael: sending the questions to Alpaca and Anthropic. Test B stays on hold until Alpaca answers.
- Paper trading only; research input for a human decision, never an instruction to act.

**Resume note, 2026-12-24 (Thursday, 12:50 PM CT, from the clock).** It replaces the notes below for what it covers; details are in the C2 log, from "The switch-back is live: v81".
- **Live:** v81 (`main` at `a43b02b`), close-out back at 2:45 PM CT. It has not traded yet. Today's waits have fired and both reviews are logged: +29.83 dollars before fees, flat overnight, no second session. Monday 2026-12-28 is approved, all four limits decided and the day settings sent (read at about 12:51 PM CT).
- **Merged, not deployed:** all twelve waiting branches (`main` at `ce7c8bb`, 3,496 of 3,496). **The next release waits for Michael's answer on the outage fix's effects on normal days** (the log's section "The next release is held for one answer"); if yes, deploy before 8:00 AM CT Monday 2026-12-28, rollback marker `rollback-v81`.
- **Waiting for Michael:** that answer; sending the questions to Alpaca and Anthropic.
- Paper trading only; research input for a human decision, never an instruction to act.

**Resume note, 2026-12-24 (Thursday, 7:12 AM CT, from the clock).** Read the C2 log's "Handoff for the next session (written 7:12 AM CT Thursday 2026-12-24 ...)" first; it replaces the notes below for what it covers.
- **(Updated 7:36 AM CT.) Today's two waits (half day) run in Thursday morning's session; a restart ends them.** If restarted, start them again before 10:25 AM CT: copy `builds/session-tools/phase-wait.mjs` into the session's scratch folder, then start each as its own background command, with that folder's full path in place of SCRATCH:
  - `node SCRATCH/phase-wait.mjs thu-midday 2026-12-24 midday 2026-12-24T16:30:30Z 30 300 2026-12-24T17:50:00Z 2026-12-24T17:52:00Z`
  - `node SCRATCH/phase-wait.mjs thu-eod 2026-12-24 summary 2026-12-24T18:05:30Z 30 300 2026-12-25T00:00:00Z 2026-12-25T00:02:00Z`
- **After today's 12:00 PM CT close and the 12:05 summary, must not be missed: the switch-back to 15** (deploy `main`), its start row verified first. Then the waiting branches merge one at a time in the handoff's order, full suite after each, and ship as the next release before 8:00 AM CT Monday 2026-12-28. No deploy before the switch-back. The 2:30 comparison script also runs after the close.
- **The resume fix (entry 241) is built:** `resume-remembered-2026-12-24`, `b705da0`, from `54d0e15`; group 1 PASS in round 2, unmerged, last in the merge order. The regular close-out gap stays as it is.
- **Live:** v80 (`6bad7a2`), close-out at 11:30 AM CT today. Never a rollback target; rollback goes to `rollback-v79`.
- **Waiting for Michael:** today's limits on Discord (not looked at since 3:10 PM CT Wednesday), and sending the questions to Alpaca and Anthropic.
- Paper trading only; research input for a human decision, never an instruction to act.

**Resume note, 2026-12-23 (Wednesday, 3:14 PM CT, from the clock).** Read the C2 log's "Handoff for the next session (written 3:14 PM CT Wednesday 2026-12-23 ...)" first; it replaces the notes below for what it covers.
- **Thursday 2026-12-24 (half day): two waits run in Wednesday's session; a restart ends them.** If restarted, start them again before 10:25 AM CT; the commands are in the handoff.
- **Must not be missed: the switch-back to 15** (deploy `main`) after Thursday's 12:00 PM CT close and the 12:05 summary, and before 8:00 AM CT Monday 2026-12-28. No deploy before it. The 2:30 comparison script runs Thursday after the close.
- **Live:** v80 (`6bad7a2`), close-out at 2:30 PM CT, to Thursday. Never a rollback target; rollback goes to `rollback-v79`.
- **Wednesday's reviews are all logged:** 82 entries, minus 8.50 dollars before fees, flat overnight; the pass rule holds for the day (no position needed a protection sale).
- **The message look (entry 237)** passed group 2, on `message-look-2026-12-23`, `6b26971`; it is the eighth in the handoff's merge order. Michael approved the look at about 4:25 PM CT (entry 238); that entry also holds the plan after Thursday's close (item 0 of the handoff) and four picks.
- **The picks (entries 238 to 240):** the failure steps and the question drafts are in `main` (Michael sends the questions). Pick 1's fix (`leftover-watch-2026-12-23`, `1b5e477`) and the database outage fix (`db-outage-2026-12-23`, `54d0e15`) both passed group 1 and are unmerged; they come last in the handoff's merge order, with one known conflict. Neither paper test runs (entry 239). Two proposals wait for Michael, at the end of the C2 log's section on the outage fix.
- Paper trading only; research input for a human decision, never an instruction to act.

