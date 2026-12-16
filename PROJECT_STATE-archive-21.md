# PROJECT_STATE archive 21 (moved out of PROJECT_STATE.md on 2026-12-16, about 10:33 AM CT (by `date` 10:33), by Michael's archiving rule of 2026-12-03, at the session restart)

Word for word from PROJECT_STATE.md as committed at the split's base (`f7d822f`). These entries are history: the 7:31 PM and 4:48 PM resume notes of 2026-12-15 were superseded by the resume note of 8:08 PM. Michael's decisions in them still stand unless a later entry, the C2 log or CLAUDE.md changes them.

## Index (one line per line of the moved block)

- The resume note of 2026-12-15 (Tuesday, 7:31 PM CT), word for word:
- **Resume note, 2026-12-15 (Tuesday, 7:31 PM CT, by `date` 19:31).** Read the C2 log's "Handoff for the next session (wri
- - **Live:** **v75**, the one-day 2:30 PM CT close-out trial for Wednesday 2026-12-16 (trial commit T `ecd21cf` = v74 plu
- - **`main` (`87468df`):** v74 plus option Q pieces 1 and 2 (the exit pair and the lost-exit sale from Alpaca's live canc
- - **Wednesday evening, after the 3:05 PM summary:** the switch-back deploys `main` (close-out back at 15, checked in the
- - **Paging part 2** is paused on `paging-worker-2026-12-15` (`bfda0bd`, option B built, 10 tests pending), waiting for M
- - Paper trading only; research input for a human decision, never an instruction to act.
- The resume note of 2026-12-15 (Tuesday, 4:48 PM CT), word for word:
- **Resume note, 2026-12-15 (Tuesday, 4:48 PM CT, by `date` 16:48): stop before a restart.** Read the C2 log's "Handoff fo
- - **Live:** **v74** (`849eb26`, deployed at 4:47 PM CT): v73 plus the two records items (the `worker_stopping` row store
- - **Done tonight:** the daily brief's one-time recount paragraph removed (group 2 PASS in round 1); Michael's instructio
- - **Wednesday 2026-12-16:** limits approved; the three waits as in the handoff, before 10:25 AM CT; the usual reviews; n
- - Paging part 2 stays paused on `paging-worker-2026-12-15` (`41e55ea`), unreviewed, not merged, not deployed.
- - Paper trading only; research input for a human decision, never an instruction to act.

## Block, byte for byte

The resume note of 2026-12-15 (Tuesday, 7:31 PM CT), word for word:

**Resume note, 2026-12-15 (Tuesday, 7:31 PM CT, by `date` 19:31).** Read the C2 log's "Handoff for the next session (written 7:31 PM CT Tuesday 2026-12-15, by `date` 19:31)" first. It replaces the 4:48 PM note (kept below, word for word) for everything it covers.
- **Live:** **v75**, the one-day 2:30 PM CT close-out trial for Wednesday 2026-12-16 (trial commit T `ecd21cf` = v74 plus `CLOSEOUT_MINUTES_BEFORE_CLOSE` 30; never merged into `main`; group 1 PASS in round 1; the `worker_started` row shows 30). Rollback during the trial: `rollback-v74` (`849eb26`).
- **`main` (`87468df`):** v74 plus option Q pieces 1 and 2 (the exit pair and the lost-exit sale from Alpaca's live cancel update), each group 1 PASS in round 1; `fly.toml` at 15; not deployed.
- **Wednesday evening, after the 3:05 PM summary:** the switch-back deploys `main` (close-out back at 15, checked in the `worker_started` row); afterwards the rollback is `rollback-v74`, never v75 or T. The guard against a second 2:30 day is in the handoff.
- **Paging part 2** is paused on `paging-worker-2026-12-15` (`bfda0bd`, option B built, 10 tests pending), waiting for Michael's answers on `builds/c2-proposal-paging-reservations-2026-12-15.md` and `builds/c2-proposal-wake-limits-2026-12-15.md` (entry 205).
- Paper trading only; research input for a human decision, never an instruction to act.

The resume note of 2026-12-15 (Tuesday, 4:48 PM CT), word for word:

**Resume note, 2026-12-15 (Tuesday, 4:48 PM CT, by `date` 16:48): stop before a restart.** Read the C2 log's "Handoff for the next session (written 4:48 PM CT Tuesday 2026-12-15, by `date` 16:48)" first. It replaces the 4:20 PM note (now in `PROJECT_STATE-archive-20.md`) for everything it covers.
- **Live:** **v74** (`849eb26`, deployed at 4:47 PM CT): v73 plus the two records items (the `worker_stopping` row stored before the exit; the overnight `alpaca_stall_ridden` row also written at the open), group 2 PASS in round 1, full suite 3,005 of 3,005. Rollback: `rollback-v73` (`5b0891e`), then `rollback-v72`; `rollback-v74` marks `849eb26`.
- **Done tonight:** the daily brief's one-time recount paragraph removed (group 2 PASS in round 1); Michael's instructions saved (entry 203); four proposals written for him, nothing built: (a) the close-out's view age, (b) option Q, (c) paging part 2 (with the re-sell's 2 extra requests explained, entry 201), and the 2:30 trial plan for Thursday 2026-12-17 (files `builds/c2-proposal-*-2026-12-15.md` and `builds/c2-proposal-closeout-230-trial-2026-12-17.md`).
- **Wednesday 2026-12-16:** limits approved; the three waits as in the handoff, before 10:25 AM CT; the usual reviews; no deploys during market hours. If Michael approves the trial and its review, the 2:30 switch is deployed Wednesday after the close.
- Paging part 2 stays paused on `paging-worker-2026-12-15` (`41e55ea`), unreviewed, not merged, not deployed.
- Paper trading only; research input for a human decision, never an instruction to act.

