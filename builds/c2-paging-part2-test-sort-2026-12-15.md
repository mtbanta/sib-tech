# Paging fix part 2, option B: the sorted list of tests (2026-12-15)

Builder's record for the branch `paging-worker-2026-12-15`, as the directive asks: every test that fails on the branch but passes on `main`, sorted into four groups. No test was edited to fit without a written reason, both in the test and here. Paper trading only; research input for a human decision, never an instruction to act.

Baseline: the branch before option B (part 1 of the paging fix and Michael's paging rule, merged with `main`) had 61 failing tests, all passing on `main`. Option B, before the test work, added 3 more (two in `closeout-looks-2026-12-03`, the control in `wake-fix`). So 64 in all.

"Measured" means run in the simulator on this branch. Where a count is pinned, the value when written, the value with the paging rule alone (the baseline) and the value with option B are given.

## 1. Fixed by option B (4)

| File | Test | Note |
|---|---|---|
| release-11.test.ts | decision 7: a full flatten of 1 to 30 positions | baseline: 1 position, cancels 7,000 ms, 3 left at the lowest; with B at least 10 left in every case |
| wake-fix.test.ts | wake-up limits: a full flatten of 1 to 30 positions (the 90-run sweep) | baseline: 7 left (5 positions, seed 7); with B at least 10 left in every run |
| night-cancel-once.test.ts (2) | night build, item 1, remaining 0 and 2 | QAA sold no later than on v24 (42,050 and 28,300 ms); baseline 60,050 and 29,300. Their control is re-pinned, see group 2 |


## 2. Changed by decision 2 (the look record, the pinned controls) (4 tests, plus the control inside the 2 tests of group 1)

| File | Test | Reason (also in the test) |
|---|---|---|
| closeout-looks-2026-12-03.test.ts (2) | the close-out stores closeout_result.checks; group 2, round 1 | skipped looks are recorded as "open list not read" (the blind look with `positionsNotRead`), their open-list fields null; holding is read from the free count |
| pause-2026-11-24.test.ts | item 2, renamed "changed by option B" | Michael's decision 2 replaces his 2026-11-24 "close-outs unchanged" for the look before the plain half second. The old timeline is kept as the record of `bd24705`; the new one is measured (29 and 28 requests); each sale no later than before (990 against 1,130) |
| night-cancel-once.test.ts | the control inside both item 1 tests | the control (lookup made) now sells at 42,050 and 28,300, the same as v24: it no longer shows the lookup making the sale later. Re-pinned with the note; reported for Michael |
| wake-fix.test.ts | the control | with the wake limits off, 0 rate-limit answers in every case probed (12, 20 and 30 positions, three paths, three cancel times, five seeds); the limits keep 1 to 4 more requests in hand. Reworked to assert that (more in hand with them, 0 rate-limit answers either way). It no longer proves the limits are needed: for Michael |

## 3. Changed by the paging rule itself (46)

Each list read pages to its end: a list with orders costs its page plus the page that brings nothing new; an empty list is one page.

| File | Tests | What changed, and why |
|---|---|---|
| release-2026-11-12-night.test.ts | 23 (group 1 rounds 2, 3, 5; group 2 rounds 3 to 7; round 4 note; weekend build round 2; item 2 second point) | test harness: `hideAndFail` hooked `listOrders` only; the paged reader is answered without it, so its failures and hiding never reached the code. Hooked on `listOrdersPaged` too |
| release-2026-11-12-night.test.ts | 1 (the recheck's real cost) | 3 and 3 (2 and 3 when written): the recent entry's list has orders (2 pages) plus positions; the older entry's list is empty (1 page) plus positions plus its lookup. Each recheck still runs within the cost it asked |
| closeout-pa-2026-12-07.test.ts | 3 (A1) | harness: the test simulator hid orders mid-replace in `listOrders` only; now also in `listOrdersPaged` |
| reads-2026-11-21.test.ts | 3 (item 1) | harness: pages were counted from `listOrders` calls; now from the paged reader's own page count. The close-out's open-orders read is 2 pages (1 when written) |
| wait-cap-2026-12-08.test.ts | 1 (the hot loop) | harness: the wait's end was marked from `listOrders`; now also from `listOrdersPaged("open")` |
| r1-recancel-2026-12-08.test.ts | 2 (fix 1 armed by an unanswered R1; by an unclear R1) | harness: the lagging list was made in `listOrders` only; now also in the paged reader. They pass |
| moved-take-profit-2026-11-18.test.ts | 1 (the request math) | plus 3 (plus 2 when written): round 1's fresh reads are positions and a 2-page open-orders read. Baseline 21 against 18, with B 18 against 15 |
| r1-2026-12-07.test.ts | 3 (R1-8 off) | 30 requests (28 when written; 34 with the paging rule alone; B removes 4). Title updated. Moments unchanged |
| r1-2026-12-07.test.ts | 2 (R1-2/3 on) | 9 (8 when written; 9 at baseline too) |
| r1-2026-12-07.test.ts | 1 (R1-5) | 38 and 32 (34 and 30 when written; 41 and 36 at baseline) |
| release-2026-11-12.test.ts | 3 (A5 cost, PA, PB2) | each bound is now the bound written plus one per order-list read (counted in the test by `countListReads`), nothing more |
| release-r1.test.ts | 1 (the IONQ case) | 12 (11 when written): one order-list read with orders gains its end page |
| trail-2026-11-30.test.ts | 1 | a raise is counted as 4 under its own tag (Michael's answer, entry 195) |
| trail-r5-2026-11-30.test.ts | 1 | the "full minute of raises" is filled to the trail's limit (48 since entry 195; 36 when written), so the test still checks a full minute |

## 4. Needs a decision (10)

| File | Test | Measured | Why it is not edited |
|---|---|---|---|
| rulings-2026-11-14.test.ts (2) | 60 of 75: a timed-out position's try still gets room (due 40 and 45 s) | the budget's overdraft is 12 (0 required) | the stuck retries send more than their reservation of 10 (most 38 in the suite), so the shared minute is overspent. The reservation cannot be raised above 15 with the 5-second window; a design question for Michael |
| rulings-2026-11-14.test.ts | 60 of 75: an unclear fresh stop's lookup still gets room | after the harness fix (the hidden fresh stop is hidden from the paged readers too), the lookup runs but the minute's peak is 53, not above 60 | same family: the stuck retries' spending no longer matches what the test sets up |
| rulings-2026-11-14.test.ts | rechecks leave room | overdraft 36 (0 required) | same: stuck retries over their reservation |
| release-2026-11-12-night.test.ts | rulings round 2 (B3 shape) | the stuck retries never reach their most of the minute | same family |
| release-2026-11-12-night.test.ts | the list-clearing lag lies between its bounds | lag 29,000 ms against bounds 23,500 to 33,500 ms "within one recheck (at most 2 s apart)": the rechecks are further apart | a protection timing (each recheck now costs 3), not a cost |
| release-2026-11-12-night.test.ts | no quick recheck from 30 s; every one before asks within 2 s | 14 quick rechecks inside the window (15 or more required) | same |
| r1-recancel-2026-12-08.test.ts | fix 1: R1's order pending new, working from 2,800 | the one re-cancel goes out at 8,200, not 2,800 | caused by option B (A1): the looks whose free count holds do not read the open list, so fix 1 sees R1's order working only at the next full read. It still runs on a fresh list only (proposal item 6). A guard that reads the open list while a re-cancel is armed was tried and removed (beyond option B, rule of 2026-11-03); for Michael |
| r1-recancel-2026-12-08.test.ts | fix 1 never extends the wait | the re-cancel at 8,400, not 4,400 (the wait still ends at 8,400 on its 6 s bound) | same |
| trail-r8-2026-12-01.test.ts | every sell and stop refused: as many tries with trailing on as off | 12 positions: 39 tries on, 38 off; Alpaca's tokens reach 0, 15 and 14 rate-limit answers | the same at baseline; under paging the 12-position stress run reaches Alpaca's limit |

Counts: 4 + 4 + 46 + 10 = 64 (61 at baseline and 3 added by option B). 54 now pass; the 10 in group 4 still fail, their failing asserts not edited (three of them had only their test hooks extended to the paged readers, as in group 3).

## 5. Reservations: measured, not changed

Measured over the full suite (a preload logging each reservation's size and use, budget unit tests excluded) and by the new worst-case tests in `test/paging-b-2026-12-15.test.ts`. None was changed: none can reach its measured maximum by changing a number alone (rule of 2026-11-03), so each is a question for Michael, pinned by a measurement test marked "A MEASUREMENT FOR MICHAEL, NOT A SETTING".

| Reservation | Size | Most measured | Bound of its loop |
|---|---|---|---|
| Loss stop re-sell | 15 (`LOSS_STOP_RETRY_PER_CHECK`) | 17 in the suite (16 of 239 tries over); 20 in the worst-case test (FakeBroker, which charges 2 pages for every open-orders read, so with the real client 20 only when every read in the check has orders in it) | the inner count stops the check at 15 by its own count, up to 5 open-orders reads that each cost one more: at most 20 a check, one check every 5 s. A P1 reservation with the 5-second window cannot exceed 15; the same constant is also the inner count |
| Stuck retry | 10 (`STUCK_TRY_REQUESTS`) | 38 (297 of 1,234 tries over; SimBroker, most in `release-2026-11-12.test.ts`) | one short round a try, retried under the stuck backoff and the 60 of 75 cap; a reservation above 15 is never granted with the 5-second window. The overdrafts in group 4 come from here |
| Close-out retry | min(60, the last try's cost) (`CLOSEOUT_RETRY_MOST`) | real retries in the suite: mid-day 45, second mid-day 37, carried 46, afternoon 11; worst case 74 at 30 positions (7 s cancels, 16 s fills), 34 to 64 at 20, 39 to 69 at 25 | each retry is one close-out round under its own timers; above 60 it is granted only when forced (from 2:58 PM) |
| Timed-out stop try | 13 | 12 | within its size |
| Timed-out stop check | 2 | 2 | within its size |
| Trailing-stop raise | 4 | 4 | within its size (entry 195) |
| Fresh stop lookup (outside scope) | 1 | 3 | reported only |
| 15 second limit lookup (outside scope) | 2 | 3 | reported only |

## 6. Deliberate breaks of the changed money code (sells.ts)

Each break was applied by `mutate.mjs` in the builder's scratch folder, the tests run (paging-b, closeout-looks, pause), and sells.ts restored byte for byte (checked).

| Break | Caught | By |
|---|---|---|
| Remove the after-loop re-read (proposal test plan item 3) | yes, 1 failing | the clock-break test: step 3 never acts on a skipped look's list |
| Remove the blind-look skip | yes, 4 failing | the blind-skip test, the closeout-looks record, the pause timeline, the close-out retry measurement |
| Invert A1's free-count check | yes, 6 failing | A1, the clock-break test, closeout-looks (2), pause, the close-out retry measurement |
| Drop the free count from the wait's holding test | yes, 3 failing | closeout-looks (bounded record; group 2 rounds 1 and 2) |
| Apply option B to every sale (scope) | first run: NOT caught (0 failing). The one-entry test was strengthened (no positions-only look: 2 measured, 7 under the break); then caught, 1 failing | the one-entry test |
