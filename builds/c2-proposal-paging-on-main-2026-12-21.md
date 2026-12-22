# Paging part 2 on today's main: what changed, measured, and what Michael decides (2026-12-21, night)

**Decided (Michael, 2026-12-21, night, entry 219 of the decisions file): "No to X, R1, S2 and C1. Shelve paging part 2".** What follows is kept as the backlog's record.

Nothing is built. An analyst merged `paging-worker-2026-12-15` (`bfda0bd`) into `main` (`6e4defe`) in a throwaway copy, since deleted. Everything is measured in the simulator, never at Alpaca, unless marked G (a guess). Research input for a human decision, never an instruction to act. Paper trading only. It follows `c2-proposal-paging-reservations-2026-12-15.md` (R1, S1, S2, C1).

**Finding: main alters the design.** Change 1 (each stock its own sale line) lets several sales run at once. With paging each needs more requests, so together they use up Alpaca's room. None of R1, S1, S2 or C1 addresses that.

## 1. Suites

- `main`: 3,115 of 3,116 (the known `midday.test.ts` timer flake; the file alone, 33 of 33).
- Merged: 3,112 of 3,124. All 10 failures the design maps remain. Two are new: `sale-lines` "ten or six sales at once" (needs 75 requests left, gets 70.8; a real effect) and `msg-reply` "differential" (the test's fake broker; bookkeeping only).

## 2. Change 1's room rule (it counts 25 requests for each running sale)

| One sale sends | main | merged |
|---|---|---|
| Plain | 9 to 15 | 12 to 20 |
| Nothing to sell | 16 | 20 to 23 |
| Cancel takes 0.2 s | 10 to 16 | 13 to 21 |
| Cancel takes 2 s | 14 to 24 | 16 to 33 |
| Cancel takes 7 s | 20 to 38 | 25 to 48 |

6 to 12 stocks selling at once, 256 cases a row; no oversell in any:

| Alpaca's refill a minute | Code | Cases with rate-limit answers | Cases under the 80 reserve | Mean end |
|---|---|---|---|---|
| 200 | main | 0 | 29 | 21.9 s |
| 200 | merged | 1 | 98 | 25.1 s |
| 200 | merged, counting 50 a sale | 1 | 69 | 31.2 s |
| 200 | merged with X | 0 | 60 | 24.7 s |
| 125 | main | 4 | 100 | 25.4 s |
| 125 | merged | 51 | 124 | 29.6 s |
| 125 | merged with X | 19 | 118 | 29.0 s |

**X (new, a prototype, not in the design):** while a one-stock sale waits for its cancel, it looks at positions first and skips the open-orders list while Alpaca's own count still shows the shares held. Option B already does this, for whole-account sales only. X fixes the `sale-lines` test and fails 10 others: 9 that pin exact requests and look records, 1 that pins one-entry sales as unchanged. With cancels of 8 and 11 s some sales ended about 5 to 9 s later than merged without X. It is not proven that X always decides the same as today.

## 3. The design's options on today's main (all four prototyped together: 17 failures)

- **R1 (the loss stop's re-sell) fits.** Most 13 of 15, none over; without it 118 of 383 checks go over, most 20. Keep the old count as a second limit: in one test the cancels bypass the reservation and 26 were sent.
- **S1 and S2 (the stuck retry) do not hold as written.** 79 of 1,080 tries went over 13, many at 17, and a size above 15 can never be granted. S2's two untraced test failures remain.

| Stuck retries | main | merged | S1 and S2 | X | X and S1 |
|---|---|---|---|---|---|
| 1 stock, 2 s cancel: protected after | 2.5 s | 2.5 s | 5.5 s | 2.5 s | 2.5 s |
| 6 stocks, 2 s cancel: the last after | 82 s | 132 s | 126 s | 87 s | 87 s |
| 3 stocks refused 90 s, then accepted: the last after | 14 s | 14 s | 51 s | 14 s | 51 s |

  X alone still overdraws the reservation of 10.
- **C1 (the close-out retry) fits the regular close-out only.** A fixed 50 for the mid-day retries takes 295 s to flat with 40 positions refused, then accepted; 125 s on main and merged (test limit 150). C1 on the regular close-out alone was not run by itself.

## 4. The three tests no option resolves

- **List lag (2 tests):** a recheck now costs 3 requests, so the quick rechecks stop at 23.5 s instead of 29.5 s. A list that lags longer than 23 s can be noticed up to about 8 s later. Choices: accept it; raise the rechecks' share to about 51 a minute, taken from urgent work; or a slower pace.
- **trail-r8 (1 test):** after a restart with six positions, one sale comes 0.8 s later than with trailing off (allowed: 0.1 s). It passes on main. Cause not traced; it is not Alpaca's room.

## 5. For Michael (the builder's recommendations)

1. Extend option B's skip to one-stock sales (X), with a proof that its decisions are unchanged: yes. New behavior in money code, so it needs his yes.
2. R1, keeping the old count as a second limit: yes.
3. C1 for the regular close-out only; the mid-day retries keep today's sizing: yes.
4. The stuck retry: not S1 or S2. Build X, measure again, and bring him the size before the review.
5. The room rule's 25 a sale: keep. Counting 50 adds about 6 s on average.
6. List lag: accept, and set the two tests to the new times. The stored `stop_cancel_list_cleared` rows would show how often a lag passes 23 s.
7. trail-r8: trace the cause first.
8. Rewrite the "B3 shape" and "unclear fresh stop's lookup" scenarios: yes, after item 4.
