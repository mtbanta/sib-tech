# PROJECT_STATE archive 4 (moved out of PROJECT_STATE.md on 2026-12-07, night, by Michael's archiving rule of 2026-12-03, at the session restart)

Word for word from PROJECT_STATE.md. These entries are history: each was superseded by a later one. Michael's decisions in them still stand unless a later entry, the C2 log or CLAUDE.md changes them.

## Index (one line per paragraph of the moved block)

Part 1, Current Stage, 2026-12-06 (about 3:15 PM CT) back to 2026-12-04 (3:55 PM CT):
- **Earlier entry, superseded by the handoff above. Update, 2026-12-06 (about 3:15 PM CT, Sunday): PAUSED for Michael's us
- **Earlier entry, superseded by the pause above. Update, 2026-12-06 (12:40 PM CT, Sunday): new session, build week.** Mic
- Earlier entry, superseded by the paragraph above: **Update, 2026-12-04 (3:55 PM CT, Friday): WEEKEND HANDOFF, safe to re

## Blocks, byte for byte

<!-- block 1 start -->
**Earlier entry, superseded by the handoff above. Update, 2026-12-06 (about 3:15 PM CT, Sunday): PAUSED for Michael's usage limit (resets 6 PM CT).** Nothing deployed; Fly still runs v55 (`aca04d3`). Details and every open finding: the C2 log, "Paused for Michael's usage limit (Sunday 2026-12-06, about 3:15 PM CT)".
- **A** (three sessions a day): built; round 1 CHANGES REQUIRED from both groups; round 2 work in progress at `5ccb328` (`pauses-2026-12-06`, not reviewed, suite not run). Next: finish the fix list, full suite, both groups round 2. Unfixed until then: the stop route of `load afternoon` at the second pause (false NOT FLAT alert shown), no trailing-stop quiet window before the second pause, untested guards, the briefs, three message texts.
- **B** (KC trial step): built; round 1 CHANGES REQUIRED from both groups; round 2 work in progress at `a329f3c` (`kc-trial-2026-12-06`, not reviewed). Unfixed: a short-lived outcome 1 can be judged outcome 1 (dangerous direction), the price read before the room wait, the run sheet's labels, recovery and three statements. No KC run Monday unless B passes both groups and Michael confirms readings 1 and 2.
- **C** (wording backlog): group 2 PASS, merged into `main`; not deployed.
- **D** (guard): group 2 round 1 CHANGES REQUIRED; round 2 fixes at `c0bab91` (`guard-2026-12-06`), tests unconfirmed; then group 2 round 2. Guard steps not yet ready for Michael.
- **E** (close-out speed): done, `builds/c2-proposal-2026-12-06-closeout-speed.md`, for Michael's Monday decision.
- Free space 74 GB. No process left running.

**Earlier entry, superseded by the pause above. Update, 2026-12-06 (12:40 PM CT, Sunday): new session, build week.** Michael's instructions are in the C2 log ("New session: Michael's instructions (Sunday 2026-12-06, about 12:30 PM CT), saved verbatim"). Done: the restart archiving (C2 log split 6, `builds/build-c2-log-archive-6.md`; this file split 3, `PROJECT_STATE-archive-3.md`; both proven byte for byte). Building in parallel, each on its own branch: A (a second mid-day pause, both pause times and the live list size as settings, a re-screen at each pause), B (the option C trial step KC), C (wording backlog), D (the guard's false refusals, prepared for Michael to apply by hand), E (close-out speed options, read only). Deploy before 8:00 AM Monday through the checker for what passes both groups. v55 stays live meanwhile. Free space: 78 GB.

Earlier entry, superseded by the paragraph above: **Update, 2026-12-04 (3:55 PM CT, Friday): WEEKEND HANDOFF, safe to restart.** Read the C2 log's "Weekend handoff (Friday 2026-12-04, ...)" first.
- **Live:** v55 by Michael's count (`aca04d3`, start record label HES2JBVH), deployed at mid-day. `main` matches it except one comment (`4146faa`, the wording for Michael's 10:25 AM decision, group 2 PASS). Rollback `rollback-v54` (the close-out fix), then `rollback-v53`.
- **Today:** the mid-day and end-of-day reviews both held on all four criteria. 234 entries, all filled; -173.22; 0 rate-limit answers; lowest remaining 154. Both close-outs were flat (10:30:15.6, 14:45:21.4); worst time without a stop 9.93 s and 18.27 s. The Friday items' rows were all 0. Account flat; Monday's limits wait for Michael.
- **Michael, 3:35 PM:** "not a valid number" means not finite (confirmed). Zero and negative quantities were already refused (sell gate and replace), so nothing to build.
- **Next week (Michael's list):** (1) the `capped on` test; (2) close-out speed; (3) the guard's false refusals, the `~/.fly` path first; (4) the option C trial. Carried items are in the handoff and "Next Steps".
- **Waits:** none over the weekend; Monday's session sets Monday's waits and owes the restart archiving (not due by size). No process running. Free space: 78 GB.
<!-- block 1 end -->
