# Paging part 2: fewer open-order reads per sale, the close-out retry, the loss stop's re-sell, and the reservation sizes (design proposal, 2026-12-15 evening)

Read only; nothing in the repo was changed by the analyst. Its throwaway copies were under the session's scratch folder (`design-c`) and were deleted; its scripts and outputs stayed there until the session's cleanup. Research input for a human decision, never an instruction to act. Paper trading only. M = measured in the simulator or the repo's tests (not at Alpaca); G = guess. Saved by the builder from the analyst's message, as sent.

## 0. Two corrections to the log

- **`CLOSEOUT_RETRY_MOST` is 60, not 49,** on both `main` and the branch (`midday.ts`; M, read). A close-out retry reserves min(60, the last try's measured cost). The "49" in the log is a size that the tests' earlier tries happened to cost.
- **Main's "17" and "70" are partly made by the test double.** On `main`, the fake broker (`test/helpers.ts`, `listOrdersPaged`) charges 2 requests for every open-orders read; main's real client sends only 1 when the list is shorter than 500. So on `main` the overruns are test artifacts. On the branch they are real.

## 1. Fewer open-order reads per sale

Where a whole-account sale (flatten, close-out, loss stop) reads open orders today. M: counted by call site over the same 90-run flatten sweep as the baseline (5 sizes x 3 paths x 2 cancel speeds x 3 seeds), on the branch.

| Call site (sells.ts `run`) | When and why | Reads | Pages |
|---|---|---|---|
| Wait loop, poll looks (polls > 0) | Every 250 to 800 ms, or on an early live update, while waiting for cancels and its own sells to fill; decides "still holding?" | 957 | 1,877 |
| Wait loop, first acted look | After the half second | 164 | 282 |
| Wait loop, look before the plain half second | Its answer is never acted on; logging only | 90 | 180 |
| Cancel step, once a round | To find what to cancel | 194 | 388 |
| Sell gate's own read (`SellGate.read`) | Before sells; reused for 1 s | 124 | 191 |

The sweep reproduced the logged baseline exactly (M): `main` 0 of 72 runs below 10 spare requests and 0 rate-limit answers; the branch 20 of 72 and 235.

**Option A, "check the free count first"** (prototyped, M):
- In a whole-account sale only (not one-entry sales, not the cheap retry), a poll look reads positions first. If Alpaca's free count (`qty_available`) already shows shares held and the wait has time left, the wait goes on without reading open orders. Any look that could end the wait reads open orders. After the loop, step 3 never acts on a skipped look's list: if the last look skipped, it reads again.
- Why it is safe: the wait's rule today is "open list shows a sell" OR "free count below held". The read is skipped only when the second half is already true, so every wait decision is the same by construction. No new decision uses an old list; step 3 still reads positions fresh, and the gate still reads open orders first, then positions.
- **Variant A1 (recommended):** on a look that reads open orders, read positions again afterwards, keeping today's order (open orders, then positions). About one request per wait end; keeps the time-limit look record test passing.

**Option B = A1 plus skipping the look before the plain half second** in whole-account sales (prototyped, M). That look's answer is never acted on, but Michael's approval of 2026-11-24 ("single-position sales only, close-outs unchanged") kept it for close-outs, so this needs his yes. It also changes the close-out look record (his decision 2 of 2026-12-03).

**Option C, hand the gate the wait's last look** instead of the gate reading again (not prototyped). Saving at most the gate's 124 reads / 191 pages across 90 runs, about 2 requests a run (M upper bound; the real saving G). It weakens the hard oversell check's freshness. Not recommended.

Sweep results (fewest spare requests; rate-limit answers summed; all M):

| Row | main | branch | A | A1 | B (A + skip) |
|---|---|---|---|---|---|
| 5 flatten | 27 | 0 | 39 | 35 | 42 |
| 12 close-out | 35 | 9 | 41 | 39 | 44 |
| 12 flatten | 18 | 0 | 34 | 31 | 37 |
| 20 close-out | 27 | 1 | 33 | 31 | 36 |
| 20 flatten | 11 | 0 | 24 | 20 | 27 |
| 30 close-out | 17 | 0 | 23 | 21 | 26 |
| 30 flatten | 0 | 0 | 14 | 10 | 17 |
| Runs up to 20 positions below 10 | 0/72 | 20/72 | 0/72 | 0/72 | 0/72 |
| Rate-limit answers | 0 | 235 | 0 | 0 | 0 |
| Oversells, not flat | 0, 0 | 0, 0 | 0, 0 | 0, 0 | 0, 0 |

Every row of A, A1 and B is at or above `main`. Open-order reads fell from 1,548 (branch) to about 589 (A).

**The 18 s slower protective sale** (night-cancel-once, QAA), M: A and A1 do not fix it (60,050 ms against v24's 42,050, and 29,300 against 28,300). B fixes it (42,050 and 28,300); the test's control, pinned to "as measured before" (60,050 and 29,300), then reads 42,050 and 28,300.

**Full suite on throwaway copies** (M; outside the repo, 190 tests fail on main's copy for location reasons such as the secret scan, guard and brief tests, so only differences count): the branch fails 61 tests that `main` passes. Option A fixes 2 of them (the two "10 or more left" flatten tests: wake-fix, release-11 decision 7) and adds 3: closeout-looks "a look held only by the free count" (the record no longer shows a fresh open list on skipped looks); "found free on the look that reached the limit" (fixed by A1, M); and wake-fix's control "without them ... hits rate limits", which no longer reproduces (0 answers), so it no longer proves the wake limits are needed. None should be edited to fit; each needs a decision.

**Risks:** if Alpaca's free count lags and shows shares held when they are free, the wait goes on; today's code waits in that case too (G that Alpaca behaves this way; same decision either way). If `qty_available` is missing, the code reads in full as today. The look record (decision 2 of 2026-12-03) must mark skipped looks honestly, as "open list not read", never with an old list.

## 2. The close-out retry ("49 reserved, up to 70 sent")

- M: all 37 tries with that label were listed by test and by every call charged. The 2 over-size tries are synthetic tests of the budget itself, not close-outs: redesign-part1 "a forced try is granted whatever the room" sends 70 by hand (`sendN(r, 70)`) into a reservation of 60, to test overdraft counting; and alpaca-trading.test.ts reserves 1 and checks that the client's 6 tries are all counted.
- Every real worker-driven retry stayed within its size (close-out, mid-day, second mid-day, afternoon and carried-position, on `main` and on the branch). The most any real one used was 49, against a reservation of 49 (the last try's cost); mid-day at most 45, second mid-day 37.
- **Proposed size:** keep 60 and the "last cost" rule; no real overrun was measured. A retry over 30 positions could exceed 60 (G: unmeasured, the sweep runs first tries only); a sweep of retries at 20 and 30 positions would measure it.

## 3. The loss stop's re-sell (15 reserved, 17 sent)

- M: all 16 over-size tries are in round8.test.ts. Each sends 1 positions look; `gate.look()` = 2 open-orders pages + positions; 3 gate re-reads after refused sells, each 2 pages + positions; 4 sells.
- **Cause:** `retryLossStopCheck` keeps its own count. It counts a gate read as 2 (open orders + positions) and a sell after a refusal as 3, assuming a one-page open-orders read. With the end page, each of its open-orders reads costs one more: its count says 13, the real count is 17. On main's real client these 17 would be 13; on the branch they are a real 17.
- **Finding:** the inner counter stops the check at 15 by its own count, so the true limit is 15 plus one per open-orders read in the check, up to 5 reads, which makes 20 (G, derived from the code). Raising only the reservation to 17 matches the measured most but not that limit. Two ways to close the gap, for Michael: reserve 20; or make the inner count charge 3 per gate read, so the check stays within 15 by sending fewer re-sells per check.

## 4. Measured sizes (M, full suite)

| Reservation | Size | main most | branch most | Option A |
|---|---|---|---|---|
| Timed-out stop check | 2 | 1 | 2 | 2 |
| Timed-out stop try | 13 | 10 | 12 | 12 |
| Stuck retry | 10 | 27 (202 of 1,289 over) | 38 (297 of 1,234) | 38 |
| Loss stop re-sell | 15 | 17 (includes the fake's extra page) | 17 | 17 |
| Close-out retry, real | min(60, last) | 49 | 49 | 49 |
| Close-out retry, incl. budget unit tests | | 70 | 70 | 70 |
| Trailing-stop raise | 3 (main) / 4 (branch) | 3 (4,133 raises) | 4 (4,176) | 4 |

Try counts differ between `main` and the branch for the timed-out stop check (4,347 against 156) because the branch's failing tests stop early, so those rows are not like for like. The stuck retry and the timed-out stop runs go through one-entry sales, which option A does not touch.

## 5. Test plan and what group 1 should check

1. The sweep above as a kept test: 0 of 72 below 10, 0 rate-limit answers, 0 oversells, flat in every run.
2. A property test that every poll look's "goes on" verdict is identical with and without the skip, run on recorded looks.
3. Step 3 and the gate never act on a skipped look's list (a mutation check: remove the after-loop re-read, and a test must fail).
4. The read order: A1 keeps open orders before positions on every look that can end the wait; the step's positions read comes after the last open-orders read; the gate reads again with open orders first.
5. The option is limited to whole-account sales: one-entry, cheap and own sales are byte for byte unchanged.
6. The R1 re-cancel runs only on fresh lists.
7. The look records mark skipped looks honestly.
8. For Michael, not edited to fit: the QAA timing (only option B passes); the two pinned controls; the wake-fix control.
9. Each fixed reservation's bound stated, under the retry rule: the loss stop's inner count against its reservation.

**Recommendation (G, for Michael):** option A1, plus B only if he lifts his 2026-11-24 "close-outs unchanged" for the discarded look. A1 alone does not recover the QAA timing.

## Builder's notes (not the analyst's)

- The stuck retry's reservation (10) is exceeded already on `main` (most 27, 202 of 1,289 tries over in the tests). Part of that may be the fake's extra page (the analyst's correction 0); the share that is real on main's client is not separated here (G). It is reported, not changed (Michael's rule of 2026-11-03).
- Entry 201 asks that the cause of the re-sell's 2 extra requests be recorded when found; it is recorded in the C2 log from section 3 above.
