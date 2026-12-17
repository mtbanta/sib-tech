# PROJECT_STATE archive 22 (moved out of PROJECT_STATE.md on 2026-12-16, about 10:22 PM CT (by `date` 22:21), by Michael's archiving rule of 2026-12-03, at the session's stop before a restart)

Word for word from PROJECT_STATE.md as committed at the split's base (`2f19f26`). These entries are history: the resume notes of 3:12 PM Wednesday 2026-12-16 and 8:08 PM Tuesday 2026-12-15 were superseded by the resume note of 10:21 PM Wednesday. Michael's decisions in them still stand unless a later entry, the C2 log or CLAUDE.md changes them.

## Index (one line per line of the moved block)

- **Resume note, 2026-12-16 (Wednesday, 3:12 PM CT, by `date` 15:11).** Read the C2 log's "The switch-back deployed (v77)"
- - **Live:** **v77** = `main` `3b3884c` (v74 plus option Q pieces 1 and 2), close-out back at 15 (2:45 PM CT), confirmed 
- - **Rollback:** `rollback-v74` (`849eb26`), never v75, v76 or a trial commit.
- - Wednesday's 10:30 and 12:30 reviews are saved in the C2 log; option Q had no case all day through 12:30; the move phas
- - Paper trading only; research input for a human decision, never an instruction to act.
- **Resume note, 2026-12-15 (Tuesday, 8:08 PM CT, by `date` 20:07).** Read the C2 log's "Handoff for the next session (wri
- - **Live:** **v76** = T2 `f9f6d10`: `main`'s code (v74 plus option Q pieces 1 and 2) plus the 2:30 PM CT close-out, for 
- - **Rollback:** `rollback-v74` (`849eb26`), never v75, v76 or a trial commit. **Wednesday evening:** the switch-back dep
- - **Wednesday's reviews** report option Q's cases (each live-update try, its time without a stop, every case left to the
- - Paper trading only; research input for a human decision, never an instruction to act.

## Block, byte for byte

**Resume note, 2026-12-16 (Wednesday, 3:12 PM CT, by `date` 15:11).** Read the C2 log's "The switch-back deployed (v77)" first; it updates the 8:08 PM note below.
- **Live:** **v77** = `main` `3b3884c` (v74 plus option Q pieces 1 and 2), close-out back at 15 (2:45 PM CT), confirmed in the stored `worker_started` row. The 2:30 trial (v76) ran Wednesday only.
- **Rollback:** `rollback-v74` (`849eb26`), never v75, v76 or a trial commit.
- Wednesday's 10:30 and 12:30 reviews are saved in the C2 log; option Q had no case all day through 12:30; the move phase left the last position unmoved in both mid-day close-outs (for Michael's eye). The end-of-day review (the 2:30 comparison) is under way.
- Paper trading only; research input for a human decision, never an instruction to act.

**Resume note, 2026-12-15 (Tuesday, 8:08 PM CT, by `date` 20:07).** Read the C2 log's "Handoff for the next session (written 8:08 PM CT Tuesday 2026-12-15, by `date` 20:07)" first; it updates the 7:31 PM note below.
- **Live:** **v76** = T2 `f9f6d10`: `main`'s code (v74 plus option Q pieces 1 and 2) plus the 2:30 PM CT close-out, for Wednesday 2026-12-16 only (Michael's change of plan, entry 206); never merged into `main`; group 1 PASS in round 1; the `worker_started` row shows 30.
- **Rollback:** `rollback-v74` (`849eb26`), never v75, v76 or a trial commit. **Wednesday evening:** the switch-back deploys `main` (15), confirmed in the `worker_started` row.
- **Wednesday's reviews** report option Q's cases (each live-update try, its time without a stop, every case left to the order sync) separately from the 2:30 comparison.
- Paper trading only; research input for a human decision, never an instruction to act.

