# PROJECT_STATE archive 19 (moved out of PROJECT_STATE.md on 2026-12-15, about 4:20 PM CT, by Michael's archiving rule of 2026-12-03, at the session's stop before a restart)

Word for word from PROJECT_STATE.md. These entries are history: each was superseded by a later one. Michael's decisions in them still stand unless a later entry, the C2 log or CLAUDE.md changes them.

## Index (one line per paragraph of the moved blocks)

Block 1:
- **Resume note, 2026-12-15 (Tuesday, 1:05 PM CT, by `date`): the paging work stopped by Michael at a clean point.** **Upd
- - The end-of-day review is saved in full in the C2 log. Its one-time recount is done, so the recount paragraph is to be 
- - **Part 2, by entries 200 and 201:**
-   - his end rule stays, and the symbol filter is dropped;
-   - next is a design so a sale reads open orders less often, brought to him with measurements before anything is built;
-   - the loss stop's re-sell reservation goes from 15 to 17 within part 2, and the cause of its 2 extra requests is recor
-   - for the close-out retry (49 against 70), the cause is found first and a size brought to him, building nothing;
-   - part 2 is not deployed on the morning of 2026-12-16.
- - The C2 log's "Part 2 of the paging fix: the options' measurements" corrects the flatten headroom: 20 of 72 runs fall b
- **Update, 3:15 PM CT (by `date`): step 1 below is done.** Live: **v73** (`5b0891e`, the reviewed narrowing merge: v72 pl
- **In order, after the close:**
- 1. Deploy the narrowing alone (Michael's answer, entry 198).
-    - Check that `rollback-v72` is on GitHub first.
-    - Run the off-hours checker from a clean clone of `main`, after a full suite.
-    - `main` also holds part 1 of the paging fix, which the worker does not import.
-    - Expect v73, then push a `rollback-v73` marker and update the state line in CLAUDE.md.
- 2. The end-of-day review. The wait `tue-eod` fires at 3:05:30 PM CT. Its analyst follows the daily brief, with the kept 
- 3. Part 2 of the paging fix, tonight.
-    - The options, including symbol-filtered open-order reads for the protective steps, and the measured sizes go to Mich
-    - Then group 1, up to 3 rounds.
-    - Deploy before 8:00 AM only if it passes.
- **The paging fix:**
- - **Done:** part 1, the shared helper `src/order-pages.ts`, the analysts' kept script and both review briefs. Group 2 PA
- - **Left:** part 2, the worker's readers.
-   - Branch `paging-worker-2026-12-15` (`41e55ea`): work in progress, unreviewed, not merged, not deployed.
-   - 70 tests differ.
-   - Reservation sizes still to measure.
-   - A protective sale is 18 s slower in one test (60.05 s against 42.05 s).
-   - A flatten keeps 7 requests of headroom against the 10 required.
- - **Later pieces:**
-   - the trial tools onto the helper (not run until then);
-   - the deploy checkers onto the helper (group 1, after tonight).
- **Michael's decisions today:** entries 192 to 199 in `builds/c2-decisions-in-force.md`.
- **Open for Michael from today's reviews:**
- - the 10:30 review: SLS-7 piece d (5.58 s);
- - the close-out's 4 s view age (no move held back at 12:30, against 5 at 10:30);
- - BSP at 12:30;
- - the opening-price choice (day 1 of 3 to 5).
- Free space: 75 GB. Paper trading only; research input for a human decision, never an instruction to act.
- The resume note of 2026-12-14 (Monday, 10:00 PM CT) follows, superseded by the note above; it is moved to the next archi
- **Resume note, 2026-12-14 (Monday, 10:00 PM CT, by `date` 9:59 PM): stop before a restart.** Live: **v72** (`74fce68`), 
- - item 1, his correction of answer 6 (the watch-by-entry-id change stays dropped): entry 190 in the decisions file, entr
- - item 2, the shadow watch's three test gaps (N8 to N10): tests only; group 2 PASS in round 1, merged, no worker deploy;
- - item 3: the smaller non-blocking notes wait for a later commit (listed in the handoff).
- For Michael: confirm whether the Open Issues item of 2026-11-24 on an older remainder's unprotected shares is closed by 

Block 2:
- **As of 2026-12-14 (10:00 PM CT, stop before a restart):** see the C2 log's "Handoff for the next session (written 10:00

## Blocks, byte for byte

**Resume note, 2026-12-15 (Tuesday, 1:05 PM CT, by `date`): the paging work stopped by Michael at a clean point.** **Update, 3:45 PM CT (by `date` 15:41): steps 1 and 2 below are done, and step 3 is replaced by Michael's answers (entries 200 and 201).**
- The end-of-day review is saved in full in the C2 log. Its one-time recount is done, so the recount paragraph is to be removed from the daily brief, a group 2 text change.
- **Part 2, by entries 200 and 201:**
  - his end rule stays, and the symbol filter is dropped;
  - next is a design so a sale reads open orders less often, brought to him with measurements before anything is built;
  - the loss stop's re-sell reservation goes from 15 to 17 within part 2, and the cause of its 2 extra requests is recorded in the C2 log when found;
  - for the close-out retry (49 against 70), the cause is found first and a size brought to him, building nothing;
  - part 2 is not deployed on the morning of 2026-12-16.
- The C2 log's "Part 2 of the paging fix: the options' measurements" corrects the flatten headroom: 20 of 72 runs fall below 10 on the branch, with 235 simulated rate-limit answers.

**Update, 3:15 PM CT (by `date`): step 1 below is done.** Live: **v73** (`5b0891e`, the reviewed narrowing merge: v72 plus the narrowing alone; part 1 of the paging fix is not in it), deployed at 3:12 PM CT after a full suite (2,981 of 2,981); rollback branches `rollback-v72` (`74fce68`), `rollback-v71` (`6eed04e`), and `rollback-v73` marks `5b0891e`. The end-of-day review's analyst is running. See the C2 log's "Release 5b0891e deployed (v73)". Read the C2 log's "Handoff for the next session (written 1:03 PM CT Tuesday 2026-12-15, by `date` 13:02)" and "The paging fix: state at the stop" first.

**In order, after the close:**
1. Deploy the narrowing alone (Michael's answer, entry 198).
   - Check that `rollback-v72` is on GitHub first.
   - Run the off-hours checker from a clean clone of `main`, after a full suite.
   - `main` also holds part 1 of the paging fix, which the worker does not import.
   - Expect v73, then push a `rollback-v73` marker and update the state line in CLAUDE.md.
2. The end-of-day review. The wait `tue-eod` fires at 3:05:30 PM CT. Its analyst follows the daily brief, with the kept order-list script and the one-time recount of the reviews of 2026-12-08 to 2026-12-14.
3. Part 2 of the paging fix, tonight.
   - The options, including symbol-filtered open-order reads for the protective steps, and the measured sizes go to Michael before anything is built.
   - Then group 1, up to 3 rounds.
   - Deploy before 8:00 AM only if it passes.

**The paging fix:**
- **Done:** part 1, the shared helper `src/order-pages.ts`, the analysts' kept script and both review briefs. Group 2 PASS in round 3, merged as `083abf1`.
- **Left:** part 2, the worker's readers.
  - Branch `paging-worker-2026-12-15` (`41e55ea`): work in progress, unreviewed, not merged, not deployed.
  - 70 tests differ.
  - Reservation sizes still to measure.
  - A protective sale is 18 s slower in one test (60.05 s against 42.05 s).
  - A flatten keeps 7 requests of headroom against the 10 required.
- **Later pieces:**
  - the trial tools onto the helper (not run until then);
  - the deploy checkers onto the helper (group 1, after tonight).

**Michael's decisions today:** entries 192 to 199 in `builds/c2-decisions-in-force.md`.

**Open for Michael from today's reviews:**
- the 10:30 review: SLS-7 piece d (5.58 s);
- the close-out's 4 s view age (no move held back at 12:30, against 5 at 10:30);
- BSP at 12:30;
- the opening-price choice (day 1 of 3 to 5).

Free space: 75 GB. Paper trading only; research input for a human decision, never an instruction to act.

The resume note of 2026-12-14 (Monday, 10:00 PM CT) follows, superseded by the note above; it is moved to the next archive at the next split.

**Resume note, 2026-12-14 (Monday, 10:00 PM CT, by `date` 9:59 PM): stop before a restart.** Live: **v72** (`74fce68`), unchanged tonight; rollback `rollback-v71` (`6eed04e`). Read the C2 log's "Handoff for the next session (written 10:00 PM CT Monday 2026-12-14, by `date` 9:59 PM)" first (Tuesday's three wait commands are in the 5:34 PM handoff). Tonight, from Michael's message of 9:41 PM:
- item 1, his correction of answer 6 (the watch-by-entry-id change stays dropped): entry 190 in the decisions file, entry 188 back under "Superseded" with its number retired; group 2 PASS in round 1, merged;
- item 2, the shadow watch's three test gaps (N8 to N10): tests only; group 2 PASS in round 1, merged, no worker deploy;
- item 3: the smaller non-blocking notes wait for a later commit (listed in the handoff).

For Michael: confirm whether the Open Issues item of 2026-11-24 on an older remainder's unprotected shares is closed by his ruling; his opening-price choice stays open. Tuesday 2026-12-15: the morning session sets the three waits before 10:25 AM CT; the reviews report the `shadow_open_compare` row; Michael decides on the shadow list after the two pauses. Limits are approved; pieces 3 to 5 stay off. Paper trading only; research input for a human decision, never an instruction to act.

**As of 2026-12-14 (10:00 PM CT, stop before a restart):** see the C2 log's "Handoff for the next session (written 10:00 PM CT Monday 2026-12-14, by `date` 9:59 PM)": v72 is live, unchanged; answer 6 is corrected (entry 190); the three test gaps are closed; Michael decides the opening price, the shadow list, and whether the 2026-11-24 open item is closed; Tuesday's three waits (commands in the 5:34 PM handoff) before 10:25 AM CT; the smaller notes go in a later commit.
