# PROJECT_STATE archive 20 (moved out of PROJECT_STATE.md on 2026-12-15, about 4:58 PM CT, by Michael's archiving rule of 2026-12-03, at the session's stop before a restart)

Word for word from PROJECT_STATE.md as committed at the split's base. This entry is history: it was superseded by the resume note of 4:48 PM. Michael's decisions in it still stand unless a later entry, the C2 log or CLAUDE.md changes them.

## Index (one line per line of the moved block)

- **Resume note, 2026-12-15 (Tuesday, 4:20 PM CT, by `date` 16:15): stop before a restart.** Read the C2 log's "Handoff fo
- - **Live:** **v73** (`5b0891e`, Michael's narrowing of the "position gone" record, deployed alone at 3:12 PM CT after a 
- - **Wednesday 2026-12-16:**
-   - the limits were posted at 3:10 PM and await Michael's approval;
-   - the three wait commands (10:30, 12:30, end of day) are in the handoff;
-   - the reviews report both opening prices and the qualification changes (day 2 of 3 to 5), the presets' counts at the p
- - **Paging fix:**
-   - **Part 1** (the shared helper, the analysts' kept script, both briefs) is merged (`083abf1`). It is not used by the 
-   - **Part 2** is paused on `paging-worker-2026-12-15` (`41e55ea`): work in progress, unreviewed, not merged, not deploy
-     - a design so a sale reads open orders less often, to Michael before building; the end rule stays and the symbol fil
-     - the loss stop's re-sell reservation from 15 to 17, with the cause of its 2 extra requests recorded when found;
-     - the close-out retry's cause, with a size brought to Michael, building nothing;
-     - the remaining tests;
-     - the timed-out check, timed-out try and stuck retry sizes, measured again.
-   - Part 2 is not deployed on the morning of 2026-12-16.
- - **Tonight's work** (Michael's decisions of the evening, entry 202):
-   1. a design for the close-out's move phase to take a fresh read past 4 s and keep moving (then group 1);
-   2. a design for option Q this week (then group 1);
-   3. a one-day 2:30 close-out trial this week (`CLOSEOUT_MINUTES_BEFORE_CLOSE` 30, the day and measures to Michael first
-   4. the shadow pause windows watched two more days;
-   5. group 2: the recount paragraph removed from the daily brief, the `worker_stopping` row stored, and the overnight st
-   Plus the paging designs above.
- - **Michael's decisions** of 2026-12-15 are entries 191 to 202 in `builds/c2-decisions-in-force.md`.
- - Free space 74 GB before the stop's cleanup. Paper trading only; research input for a human decision, never an instruct

## Block, byte for byte

**Resume note, 2026-12-15 (Tuesday, 4:20 PM CT, by `date` 16:15): stop before a restart.** Read the C2 log's "Handoff for the next session (written 4:20 PM CT Tuesday 2026-12-15, by `date` 16:15): stop before a restart" first.
- **Live:** **v73** (`5b0891e`, Michael's narrowing of the "position gone" record, deployed alone at 3:12 PM CT after a full suite of 2,981 of 2,981). Rollback: `rollback-v72` (`74fce68`), then `rollback-v71` (`6eed04e`); `rollback-v73` marks `5b0891e`.
- **Wednesday 2026-12-16:**
  - the limits were posted at 3:10 PM and await Michael's approval;
  - the three wait commands (10:30, 12:30, end of day) are in the handoff;
  - the reviews report both opening prices and the qualification changes (day 2 of 3 to 5), the presets' counts at the pauses (day 1 of 2), and any stall rows.
- **Paging fix:**
  - **Part 1** (the shared helper, the analysts' kept script, both briefs) is merged (`083abf1`). It is not used by the worker.
  - **Part 2** is paused on `paging-worker-2026-12-15` (`41e55ea`): work in progress, unreviewed, not merged, not deployed. What is left (entries 198 to 201):
    - a design so a sale reads open orders less often, to Michael before building; the end rule stays and the symbol filter is dropped;
    - the loss stop's re-sell reservation from 15 to 17, with the cause of its 2 extra requests recorded when found;
    - the close-out retry's cause, with a size brought to Michael, building nothing;
    - the remaining tests;
    - the timed-out check, timed-out try and stuck retry sizes, measured again.
  - Part 2 is not deployed on the morning of 2026-12-16.
- **Tonight's work** (Michael's decisions of the evening, entry 202):
  1. a design for the close-out's move phase to take a fresh read past 4 s and keep moving (then group 1);
  2. a design for option Q this week (then group 1);
  3. a one-day 2:30 close-out trial this week (`CLOSEOUT_MINUTES_BEFORE_CLOSE` 30, the day and measures to Michael first), with "L1" kept in the backlog (its definition is to be asked for);
  4. the shadow pause windows watched two more days;
  5. group 2: the recount paragraph removed from the daily brief, the `worker_stopping` row stored, and the overnight stall row written at the open too; BSP no action.
  Plus the paging designs above.
- **Michael's decisions** of 2026-12-15 are entries 191 to 202 in `builds/c2-decisions-in-force.md`.
- Free space 74 GB before the stop's cleanup. Paper trading only; research input for a human decision, never an instruction to act.

