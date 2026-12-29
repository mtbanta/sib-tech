# Proposal: the close-out's 3-second fill wait (Tuesday 2026-12-29, evening)

Research input for a human decision, never an instruction to act. Paper trading only. **Nothing here is built.** It is money code (group 1), so Michael decides first (entry 243, item 3).

## In short

- **Recommendation: build the mid-day review's option, for the scheduled close-outs only.** A sale that sold a piece in the last 1.6 seconds gets up to 2 more seconds in total before our cancel.
- Since 2026-12-14 our cancel cut off 8 sales. This option would leave 2 of them cut off in the best case, and those 2 had truly stopped. In the worst case all 8 are still cut off, up to 2 seconds later.
- The strongest evidence is measured: when the wait ended, 38 sales had sold a piece in the last 2.2 seconds and were unfinished. 33 then finished on their own. Our cancel stopped the other 5. None is known to have stalled by itself.
- **This changes the builder's earlier advice** (count through Thursday, then decide). Two days looked like few cases. The full replay shows the problem is older, and was hidden by slow answers from Alpaca.

## Words used

- **Move**: at a close-out, a position's profit-taking order is changed to sell now, at 2 cents above its stop.
- **Piece**: part of a position sold. When the first piece sells, Alpaca removes the stop, so the rest has no stop.
- **Fill wait**: up to 3 seconds after the last move is sent, ending early when everything has sold.
- **Backup path**: after the wait, one cancel of every open order, then a market sale of what is left.
- **Cut off**: our cancel ended a moved sale before it had sold everything.

## What was replayed, and the check on it

All 30 close-outs that moved something, 2026-12-14 to 2026-12-29: 519 moves (518 accepted), from the stored rows, Alpaca's order history and each piece's own time. All 11 days' order files were complete.

The replay of today's rule matches the stored record: the backup path started for **34** positions, **25** finished on their own and **9** needed another sale. DVN (5.05 s) and WULF (5.47 s) come out as in the reviews.

Of the 9, 8 were cut off. The ninth, RLAY, is a different fault: Alpaca did not answer its move in time.

## Results

Times are in seconds, from the close-out's due time. "Best" means a cut-off sale would have finished at the moment Alpaca cancelled it. "Worst" means it would never have sold another share. The truth is between them and cannot be known.

| | Today: 3 s | **1.6 s, up to +2 s** (mid-day review) | 1.0 s, up to +1 s (end-of-day review) | Any sale that has started, up to +2 s | Fixed 5 s for all |
|---|---|---|---|---|---|
| Sales our cancel cuts off, best / worst | 8 | **2 / 8** | 4 / 8 | 1 / 8 | 0 / 8 |
| Longest time without a stop, best / worst | 13.93 | **13.17 / 15.70** | 14.93 / 14.93 | 13.17 / 15.93 | 13.17 / 15.93 |
| Median time without a stop, all positions | 0 | 0 | 0 | 0 | 0 |
| Median, only positions that lost their stop, best / worst | 1.38 | 1.37 / 1.38 | 1.37 / 1.38 | 1.37 / 1.38 | 1.37 / 1.38 |
| Positions over 5 s without a stop, best / worst | 17 | **11 / 17** | 13 / 17 | 10 / 17 | 9 / 17 |
| Time to last sale, median, best / worst | 6.63 | 6.25 / 6.68 | 6.25 / 6.68 | 6.25 / 6.68 | 6.25 / 6.68 |
| Time to last sale, longest, best / worst | 22.65 | 22.65 / 22.65 | 22.65 / 22.65 | 23.05 / 23.14 | 24.65 / 24.65 |
| Time to confirmed flat, median, best / worst (estimate) | 8.64 | 8.50 / 8.52 | 8.64 / 8.64 | 8.50 / 8.71 | 8.43 / 8.60 |
| Time to confirmed flat, longest, best / worst | 22.91 | 22.91 / 22.91 | 22.91 / 22.91 | 23.45 / 23.54 | 24.91 / 24.91 |
| Close-outs that need the backup path, best / worst | 15 of 30 | **9 / 12** | 14 / 15 | 8 / 11 | 7 / 10 |
| Sales that had truly stopped (ORKA, ERAS) and would wait longer | none | **none** | none | ORKA +2.00 | both, +2.00 |
| Other cut-off sales that wait longer, if they never sell again | none | 6: +0.98 to +2.00 | 6: +0.38 to +1.00 | 6: +1.89 to +2.00 | 6: +2.00 |
| Positions that could not be moved and wait longer | none | 1 of 8: VYLR +1.01 | 1: VYLR +1.00 | 6: up to +2.00 | 8: up to +2.00 |
| **If Alpaca were as fast as on Tuesday:** sales that finished on their own but would have been cut off | **26** | **2** | 9 | 2 | 0 |

- **The last row matters most.** On most of these days our cancel went out 1 to 3 seconds after the wait ended, because Alpaca was slow to answer, and that hidden extra time let slow sales finish. On Tuesday the cancel landed about 0.3 s after the wait. At that speed, today's rule would have cut off 26 more sales. This row is a calculation on measured times, not something that happened.
- The 2 left in that row, VSAT and CL on 2026-12-21, had not sold a first piece when the wait ended, so they still had their stops.
- The longest time without a stop does not fall below 13.17 s, because that one is SLS on 2026-12-16. It could not be moved, and its market sale was slow. No fill-wait rule helps it.
- A window of 2.2 s instead of 1.6 s gave the same results with longer waits, so it is not better.

**The gaps between pieces** (353 measured): median 0.96 s, 90 percent under 1.56 s, longest 2.14 s. 163 were over 1.0 s, so a 1-second window gives up too early. 29 were over 1.6 s, so a 1.6-second window can still give up on a live sale now and then.

## The 9 positions that needed another sale

Time without a stop, in seconds. "Same" means the rule would not have changed that close-out's wait.

| Close-out | Position | Sold by the move | Last piece, against the wait's end | Today | 1.6 s, up to +2 s | 1.0 s, up to +1 s |
|---|---|---|---|---|---|---|
| Mon 12-14, 12:30 | HIMS | 20 of 21 | 0.51 after | 10.27 | 4.81 to 12.27 | 4.81 to 11.27 |
| Tue 12-15, 10:30 | ORKA | 1 of 2 | 2.20 before | 10.73 | same: it had stopped | same |
| Tue 12-15, 12:30 | BSP | 0 of 6 | never sold a piece | 7.53 | 7.53; waits 1.75 longer with its stop on | 7.53; waits 1.00 longer with its stop on |
| Tue 12-15, 2:45 | DKNG | 10 of 15 | 2.31 after | 13.93 | 3.04 to 15.70 | 14.93: still cut off |
| Wed 12-16, 10:30 | ERAS | 0 of 13 | never sold a piece | 7.21 | same: it had stopped | same |
| Wed 12-16, 10:30 | RLAY | 0 of 11 | its move got no answer | 10.78 | same | same |
| Fri 12-18, 12:30 | U | 4 of 5 | 1.25 after | 10.12 | 4.01 to 12.12 | 10.61: still cut off |
| Tue 12-29, 10:30 | DVN | 4 of 5 | 0.54 before | 5.05 | 2.38 to 6.11 | 2.38 to 5.51 |
| Tue 12-29, 12:30 | WULF | 18 of 23 | 0.63 before | 5.47 | 2.71 to 6.45 | 2.71 to 5.85 |

For HIMS, DKNG and U, pieces were still arriving after the wait ended and before our cancel landed. That is measured: those sales were alive when we cut them off.

## The effect on other positions in the same close-out

The wait is one wait for the whole close-out, and the cancel is one request for every open order. So a longer wait for one sale delays the backup path for all of them.

- A position that has not sold a piece, or could not be moved, keeps its stop at Alpaca during the extra wait. It is sold later, but not left without a stop for longer.
- A position that has sold a piece and then stopped has no stop while it waits. This is the real cost. It happened once in 30 close-outs (ORKA), and there nothing else held the wait open.
- When every sale finishes in the extra time, the backup path is not needed, and the account is confirmed flat sooner (about 1.75 s after the wait, against 3 to 16 s with the backup path).

## Which other sales use the same wait

The same code serves every sale of the whole account. None of the sales below moved anything since 2026-12-14, so there is no evidence for them either way.

| Sale | Change it? | Why |
|---|---|---|
| The three scheduled close-outs, and the afternoon load window's | **Yes** | All the evidence is from scheduled close-outs. There is time left before the close. |
| `flatten` | No, for now | Same mechanics, but no cases. It can follow later. |
| The daily loss stop | **No** | It must sell as soon as it can, and nothing should delay it. |
| The emergency close-out | **No** | It runs near the close or during an outage, so time is short. |
| The carried-position sale | No | It runs at the open, and has no cases. |

## What limits the wait

- **Time:** never more than 5 seconds after the last move is sent (today 3). It ends at once when everything has sold, or when no unfinished sale has sold a piece in the last 1.6 s.
- **Turns:** the wake-up cap (600 plus 20 a move, entry 147) must grow with the time, to 1,000 plus 20 a move, only for these close-outs. **This changes a number Michael set, so his yes should cover it.**
- **The loss stop still goes first:** its sale ends the wait at once, as today.
- **Without live updates,** no piece can be seen, so there is no extra wait and today's rule applies.
- No request is sent during the wait, so it uses none of Alpaca's 200 a minute. It is not a retry loop.

## Size of the build (a guess)

About 40 to 60 lines in two files (`sells.ts`, `moved-take-profit.ts`), a setting passed only by the scheduled close-outs, about 12 to 15 tests on the simulator, and one stored row that says when the extra time was used and how it ended. Then group 1 review, up to three rounds, and group 2 for the row and the review briefs. It fits in one evening after a close.

## Measured, calculated or guessed

- **Measured:** the pieces, their times, the cancels, the stops' removal, today's column, the 34, 25 and 9, the gaps, and which sales finished on their own.
- **Calculated from measured times:** when each rule's wait would have ended, and the "as fast as Tuesday" row.
- **Guessed:** the best and worst cases for sales our cancel ended; time to confirmed flat where the backup path would no longer run (the median of the 15 close-outs that needed no cancel, 1.75 s, range 0.36 to 3.49).
- **Not measured:** the gap between our clock and Alpaca's. Times that cross the two can be off by that much.
- This is Alpaca's paper trading. How real orders fill in pieces may differ.

## For Michael to decide

1. Build it (1.6 s, up to 2 more seconds, scheduled close-outs only, with the wake-up cap raised to match), or leave the wait at 3 s.
