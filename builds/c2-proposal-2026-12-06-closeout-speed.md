# Close-out speed: Friday 2026-12-04's close-outs and how to get back toward Wednesday's 5.4 s (proposal E, 2026-12-06)

Research input for a human decision, never an instruction to act. Paper trading only.

**Michael's request (2026-12-06, about 12:30 PM CT), word for word:** "E. Read only: analyze Friday's close-out check records (10:30 and 2:45) and propose how to get close-outs back toward Wednesday's 5.4 s worst: more positions sold by the move (stale-quote skips), and a shorter queue for the market sales still needed. Options with figures; I decide Monday morning."

**How this was made (read only):** the stored run-log rows of both Friday close-outs (`take_profit_moved`, `move_phase_skips`, `closeout_result` with its timing, steps and `checks`, `stop_raise_ended` with `withoutStopMs`, `hidden_stop_end_seen`, `trail_stop_cancelled_at_partial_take_profit`, `governor_stats`) from one read-only Supabase transaction; Alpaca's own order records (25 GET requests to the paper account); the reviews in the C2 log (Friday in `builds/build-c2-log-archive-6.md`, Wednesday in `builds/build-c2-log-archive-4.md`, Thursday in `builds/build-c2-log-archive-5.md`); and the code on `main` (`src/sells.ts`, `src/moved-take-profit.ts`, `src/request-budget.ts`, `src/alpaca-data.ts`, the worker's wiring in `src/worker.ts`). Nothing was changed, sent, cancelled or posted.

**Words used here:**
- **The move:** in a close-out, a position's resting take-profit (its limit sell order) is replaced with a selling price, today the bid less 1 cent (or the latest trade less 1 cent when the bid cannot be used). The stop stays live until the move fills; Alpaca then cancels the stop itself.
- **A piece / partly filled:** Alpaca's paper simulator sometimes fills only part of an order. **Alpaca cancels the whole stop at the first piece** (measured on 2026-11-04 and 2026-11-18, and again on Friday), so the shares not yet sold have no stop from that moment.
- **The fallback:** what is still held after the move phase: one "cancel every order" (the cancel-all), a wait until Alpaca shows the shares free, then market sales one at a time through the sell gate (the stack's one checked path for every sell).
- **Time without a stop:** per position, from the moment its stop was cancelled to the moment its last share sold (Michael's item 1 of 2026-12-03). Stored as `withoutStopMs`; the reviews checked it against Alpaca's records for all 26 positions.
- **Alpaca's hold:** the time between Alpaca creating an order and submitting it (`created_at` to `submitted_at` in its record).
- **IEX:** the Investors Exchange, the single exchange whose prices the free paper data feed carries. Its quotes on thin names can be old or far from the real market.
- Times are Central, written as seconds after the close-out's minute (so "06.438" at 10:30 means 10:30:06.438). Alpaca's clock and the worker's clock are not compared (their difference is not measured), so a span mixing them is marked "two clocks".

## 1. In short

- **Compare like with like.** Wednesday's 5.36 s worst was its **10:30** close-out; Wednesday's 2:45 worst was 10.81 s. So Friday's 10:30 worst of **9.93 s** is the one to set against 5.36 s, and Friday's 2:45 worst of **18.27 s** against Wednesday's 10.81 s (measured, stored rows matching Alpaca).
- **Both Friday worsts were the leftover shares of a partly filled move, not skipped names.** ASST (10:30) and HRL (2:45) were moved, filled in part, and Alpaca cancelled their stops at the first piece (01.966 and 02.532). The last 1 and 3 shares then waited for the fallback's market sale. At 10:30, 4 of the 14 moves ended this way (ASST, IOT, MSTR, QBTS: 6.74 to 9.93 s); at 2:45, 1 of 6 (HRL). Wednesday had none at either close-out. Over the six close-outs checked here (Tuesday 2:45, Wednesday both, Thursday 2:45, Friday both; Thursday's 10:30 with 13 moves not counted) it is **10 of 66 moves, about 15%** (measured, with Tuesday and Thursday cited from the reviews).
- **At 10:30, 5 positions that had passed every pricing check were never moved:** the 3 second send window ran out (RGTI, RKT, RMBS, VRNS, VSXY). The 14 replaces are sent one at a time and Alpaca's answers took 3.16 s in all (71 to 354 ms each, median 265 ms). Those 5 then waited for the cancel-all and sold at market, 6.90 to 7.80 s without a stop. Wednesday's 13 replaces fit in 2.67 s.
- **There were no stale-quote skips on Friday.** The one skip was TENB at 10:30 ("price within 2 cents of the stop": the IEX bid 48.87 sat 7.35 dollars under its 56.22 stop; its last IEX trade was 85 s old; the market sale later filled at 56.73). DOCU at 10:30 was moved from a 27.8 s old quote and did not fill.
- **Moves priced from the latest trade still never fill whole within the wait:** 0 of the 10 counted (Wednesday's review counted 7; Friday added COIN at 10:30, not filled, MSTR, 2 of 3, and DOCU at 2:45, not filled; Thursday's 10:30 was not checked). Of the 6 moves on Wednesday and Friday that did not fill at all, the market sale that followed filled 1 to 10 cents **below** the move's limit for 5, and well **above** the stop for all 6 (DOCU at 10:30 by only 3 cents).
- **The market-sale queue is not the main cost.** At 10:30 the 12 sales were created over 2.11 s (08.907 to 11.019, about 0.65 s of it two re-reads by the sell gate); at 2:45 the second sale came 0.17 s after the first. **Alpaca's part dominates:** at 10:30 its fill took 2.01 to 3.74 s after submitting each sale (median 2.64 s); at 2:45 it **held both sales about 4.9 s** (4.90 and 4.95 s) and then took 2.33 and 6.95 s to fill. Alpaca also took 2.41 s to cancel the moved limits at 2:45, against 0.65 to 0.72 s at 10:30.
- **What would most likely help:** price moves so that more of them fill (a limit just above the stop; Alpaca filled every Friday move that sold at or above its limit), and send the moves several at a time instead of one at a time. Faster market sales help only the later names in a long queue.
- **The gap, plainly:** those two together would likely remove the unfilled and cut-off names from the worst list, but by the estimates in section 5 they leave Friday's worst at about 6 to 8 s at 10:30 and about 17 s at 2:45, because the worst cases were leftovers of partly filled moves. Only option R reaches those: its first variant (a fresh order for the leftover) is a guess until tested, and its second (selling the leftover by itself at once) would still be about 10.5 to 15 s at 2:45, where Alpaca's own delays dominate. Details in sections 4 and 5.

## 2. Per position

**Sources:** move rows (`take_profit_moved`, sent time on the worker's clock), Alpaca's records (created, submitted, filled, cancelled, Alpaca's clock), `stop_raise_ended` (`withoutStopMs` and exits), the stops' cancel times from `trail_stop_cancelled_at_partial_take_profit` and `hidden_stop_end_seen` rows (Alpaca's clock). "Stop gone" marked (i) is inferred as the last fill less `withoutStopMs`; it agrees within about 3 ms with the 06.438 cancel-all stamps Alpaca gave the stops of COIN, DOCU, RMBS and TENB.

### 10:30 (20 positions; close-out triggered 00.002; flat 15.597)

| Symbol | Shares | How it sold | Move sent (worker) | Move limit / stop / priced from | Move at Alpaca: filled, or cancelled | Stop gone (Alpaca) | Market sale created / submitted / filled (Alpaca) | Alpaca's hold / fill after submit | Time without a stop |
| :--- | ---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | ---: |
| BAH | 2 | move, whole | 01.145 | 98.97 / 98.54 / bid | filled 02.411 at 98.98 | at the fill | none | | 0 |
| CRM | 1 | move, whole | 01.421 | 186.17 / 184.63 / bid | filled 03.915 at 186.36 | at the fill | none | | 0 |
| HRL | 12 | move, whole | 02.147 | 20.08 / 19.88 / bid | filled 03.449 at 20.09 | at the fill | none | | 0 |
| IONQ | 7 | move, whole | 02.501 | 35.04 / 34.79 / bid | filled 03.944 at 35.06 | at the fill | none | | 0 |
| LSCC | 1 | move, whole | 02.890 | 147.66 / 146.32 / bid | filled 04.923 at 147.67 | at the fill | none | | 0 |
| NTSK | 7 | move, whole | 03.279 | 35.97 / 35.88 / bid | filled 04.569 at 36.11 | at the fill | none | | 0 |
| QNT | 4 | move, whole | 03.869 | 58.82 / 58.52 / bid | filled 04.401 at 58.83 | at the fill | none | | 0 |
| DXCM | 3 | move, whole in 2 pieces | 01.853 | 71.61 / 71.52 / bid | filled 04.744 at 72.02 | 03.574 (first piece) | none | | 1.17 |
| ASST | 22 | move 21 in 4 pieces, then market 1 | 00.876 | 10.86 / 10.79 / bid | 21 filled by 05.884; rest cancelled 07.247 | 01.966 (first piece) | 08.907 / 09.099 / 11.898 at 10.89 | 0.19 / 2.80 s | **9.93** |
| IOT | 6 | move 5, then market 1 | 02.572 | 41.64 / 41.35 / bid | 5 filled by 06.041; rest cancelled 07.213 | 04.524 (first piece) | 09.290 / 09.330 / 11.916 at 41.71 | 0.04 / 2.59 s | 7.39 |
| MSTR | 3 | move 2, then market 1 | 03.151 | 66.68 / 66.22 / **trade** (bid 66.07 under the stop) | 2 filled by 06.366; rest cancelled 07.233 | 04.808 (first piece) | 09.481 / 09.486 / 11.657 at 66.77 | 0.01 / 2.17 s | 6.85 |
| QBTS | 23 | move 22, then market 1 | 03.549 | 10.64 / 10.55 / bid | 22 filled by 06.776; rest cancelled 07.262 | 05.205 (first piece) | 09.668 / 09.677 / 11.942 at 10.68 | 0.01 / 2.27 s | 6.74 |
| COIN | 2 | move not filled, market 2 | 01.251 | 93.49 / 92.69 / **trade** (bid 92.00) | cancelled 07.259, nothing filled | 06.438 (cancel-all) | 09.055 / 09.158 / 11.215 at 93.55 | 0.10 / 2.06 s | 4.78 |
| DOCU | 2 | move not filled, market 2 | 01.690 | 89.73 / 89.64 / bid, quote **27.8 s old** | cancelled 07.217, nothing filled | 06.438 (cancel-all) | 09.145 / 09.232 / 11.246 at 89.67 | 0.09 / 2.01 s | 4.81 |
| TENB | 4 | skipped (price within 2 cents of the stop), market 4 | | IEX bid 48.87, stop 56.22, trade 56.855 (85 s old) | | 06.438 (cancel-all) | 10.551 / 10.560 / 13.236 at 56.73 | 0.01 / 2.68 s | 6.80 |
| RGTI | 21 | **cut off by the 3 s send window**, market 21 | | not stored | | 06.44 (i) | 10.286 / 10.290 / 13.340 at 11.85 | 0.00 / 3.05 s | 6.90 |
| RKT | 16 | cut off, market 16 | | not stored | | 06.44 (i) | 10.391 / 10.401 / 14.070 at 15.07 | 0.01 / 3.67 s | 7.63 |
| RMBS | 3 | cut off, market 3 | | not stored | | 06.438 (cancel-all) | 10.465 / 10.504 / 14.240 at 78.32 | 0.04 / 3.74 s | 7.80 |
| VRNS | 5 | cut off, market 5 | | not stored | | 06.44 (i) | 10.787 / 10.796 / 13.755 at 49.97 | 0.01 / 2.96 s | 7.32 |
| VSXY | 3 | cut off, market 3 | | not stored | | 06.44 (i) | 11.019 / 11.024 / 13.381 at 76.43 | 0.01 / 2.36 s | 6.94 |

Cancel-all sent 06.249 and answered 06.546 (worker's clock). "Market sale created" is Alpaca's time. Worst 9.93 s, median 5.78 s, 85.1 s in all (the review's figures, reproduced).

### 2:45 (6 positions; close-out triggered 00.001; flat 21.354)

| Symbol | Shares | How it sold | Move sent (worker) | Move limit / stop / priced from | Move at Alpaca: created / submitted; filled, or cancelled | Stop gone (Alpaca) | Market sale created / submitted / filled (Alpaca) | Alpaca's hold / fill after submit | Time without a stop |
| :--- | ---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | ---: |
| TENB | 4 | move, whole | 01.403 | 56.06 / 55.52 / bid | 01.554 / 02.736; filled 04.131 at 56.11 | at the fill | none | | 0 |
| BAH | 2 | move, whole in 2 pieces | 00.513 | 102.33 / 101.89 / bid | 00.571 / 00.954; filled 03.812 at 102.35 | 02.234 (first piece) | none | | 1.58 |
| NTSK | 7 | move, whole in 2 pieces | 01.084 | 36.53 / 36.37 / bid | 01.284 / 02.194; filled 06.099 at 36.54 | 04.169 (first piece) | none | | 1.93 |
| VRNS | 4 | move, whole in 2 pieces | 01.606 | 49.89 / 49.54 / bid | 01.697 / 02.859; filled 06.317 at 49.90 | 04.352 (first piece) | none | | 1.97 |
| DOCU | 2 | move not filled, market 2 | 00.610 | 87.83 / 87.14 / **trade** (IEX bid 82.97, 4.17 under the stop) | 00.788 / 01.362; cancelled 07.039, nothing filled | about 04.48 (i), cancel-all | 08.730 / 13.629 / 15.956 at 87.79 | **4.90** / 2.33 s | 11.48 |
| HRL | 12 | move 9 in 3 pieces, then market 3 | 00.832 | 20.11 / 19.88 / bid | 00.965 / 01.606; 9 filled by 06.088; rest cancelled 07.028 | 02.532 (first piece) | 08.898 / 13.849 / 20.801 at 20.15 (3 pieces) | **4.95** / 6.95 s | **18.27** |

Cancel-all sent 04.186 and answered 04.618 (worker's clock). "Market sale created" is Alpaca's time; the worker stored its own answer times 08.771 and 08.953. Worst 18.27 s, median 1.95 s, 35.2 s in all (the review's figures, reproduced).

## 3. Where the time went

### 3.1 The two worst cases, span by span (measured; spans that cross the two clocks are marked)

| Span | ASST, 10:30 | HRL, 2:45 |
| :--- | ---: | ---: |
| First piece (stop gone) to the last move sent | 1.90 s (two clocks) | 0 (HRL's first piece came after the last send) |
| ... to the end of the move phase's fill wait (2 s after the last send) | 2.00 s | 1.07 s (from the first piece) |
| ... to the cancel-all's answer (fresh reads, then the cancel-all) | 0.68 s | 1.01 s |
| ... to Alpaca cancelling the leftover limit | 0.70 s (two clocks) | **2.41 s** (two clocks) |
| ... to the look that found the shares free | 0.81 s (two clocks) | 1.05 s (two clocks) |
| ... to the market sale created at Alpaca (step read, gate reads, queue) | 0.85 s (two clocks; first in the queue) | 0.83 s (two clocks; 0.17 s behind DOCU) |
| Alpaca's hold | 0.19 s | **4.95 s** |
| Alpaca's fill after submitting | **2.80 s** | **6.95 s** (3 pieces) |
| **Total** | **9.93 s** | **18.27 s** |

- **ASST:** about 3.9 s was the rest of the move phase after its first piece; about 2.2 s was the fallback's cancel and wait for free shares; 0.85 s the stack's step; about 3.0 s Alpaca's hold and fill. A longer send window would have added to the first part one for one; a faster queue would not have helped (ASST was first in it).
- **HRL:** about 14.3 s (2.41 + 4.95 + 6.95) was Alpaca's slowness at 2:45, plus part of the 1.05 s while its list caught up. The stack's own spans were about 2.9 s.

### 3.2 The move phase

**10:30** (stored timing and steps):
- Triggered 00.002; the sale's turn 00.130; first reads (clock, positions, open orders) to 00.631; move phase from 00.632; stop prices and the one quote snapshot by 00.876.
- 14 replaces sent one after the other, 00.876 to 03.869, the last answered 04.039. Each waits for Alpaca's answer to the one before (answers 71 to 354 ms, 3.16 s in all). The window (`MOVE_SEND_WINDOW_MS`, 3,000 ms from the first send) stopped the 15th at about 03.9: RGTI, RKT, RMBS, VRNS and VSXY were never sent. Their prices are not stored, so whether they would have filled is an estimate (section 4).
- The fill wait (`MOVE_FILL_WAIT_MS`, 2,000 ms after the last send) ran to 05.869; it ends early only when every move has filled whole, which partly filled moves never do.
- Outcomes: 8 whole (0.53 to 2.89 s from send), 4 partly (ASST 21 of 22, IOT 5 of 6, MSTR 2 of 3, QBTS 22 of 23), 2 not filled (COIN priced from a trade; DOCU from a 27.8 s quote). Note that IOT, MSTR and QBTS each took another piece after the wait ended (06.041 to 06.776), before Alpaca's cancel.
- **Every filled move sold at or above its limit** (DXCM 72.02 against 71.61, CRM 186.36 against 186.17, NTSK 36.11 against 35.97, the others 0 to 5 cents above). Alpaca's paper simulator fills a limit sell at the market's price when the market is above the limit.

**2:45:**
- 6 replaces sent 00.513 to 01.606 (answers 97 to 319 ms), all inside the window. Alpaca held them 0.38 to 1.18 s before submitting (midpoint of the six about 0.78 s), against 0.005 to 0.23 s at 10:30.
- The fill wait ran to 03.606. Outcomes: 4 whole (3 of them in pieces; all 4 finished after the wait had ended, 03.812 to 06.317, before Alpaca's cancel), HRL 9 of 12, DOCU nothing (priced from a trade 87.84; the market sale later got 87.79).
- The cancel-all at 04.186 caught NTSK, VRNS and HRL still filling; Alpaca kept filling them until it cancelled at 07.03 (NTSK and VRNS finished at 06.099 and 06.317).

**Stale quotes (what the request named):** none on Friday. The quote read is already one fresh snapshot request at the move (`latestQuotes` in `src/alpaca-data.ts`, `/v2/stocks/snapshots`); the "age" is how long ago IEX's own quote last changed. So reading it again a moment later would almost always return the same quote (inferred from the code). Wednesday's three stale-quote skips (KNTK 102 s, SIG 38 s, USFD 64 s, trades also old) were real IEX gaps.

**Moves that did not fill, against the market sale that followed (measured, Alpaca's records):**

| Close-out | Symbol | Priced from | Move limit | Stop | Market sale filled at | Limit less market | Market less stop |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: | ---: |
| Wed 10:30 | GTLB | trade, quote 30.5 s old | 52.58 | 51.73 | 52.55 | +3 c | +82 c |
| Wed 10:30 | JCI | trade (bid 136.10) | 142.78 | 142.17 | 142.68 | +10 c | +51 c |
| Wed 2:45 | SR | trade (bid 72.78) | 86.09 | 85.56 | 86.08 | +1 c | +52 c |
| Fri 10:30 | COIN | trade (bid 92.00) | 93.49 | 92.69 | 93.55 | -6 c | +86 c |
| Fri 10:30 | DOCU | bid, quote 27.8 s old | 89.73 | 89.64 | 89.67 | +6 c | +3 c |
| Fri 2:45 | DOCU | trade (bid 82.97) | 87.83 | 87.14 | 87.79 | +4 c | +65 c |

The market sales came 2 to 10 s after the moves, so the market at the moment of the move is not known; the pattern (limits a few cents too high, the market well above the stop) is a strong hint, not proof.

### 3.3 The fallback and the queue for market sales

**10:30:** fresh reads 05.871 to 06.248; cancel-all sent 06.249, answered 06.546; Alpaca stamped the stops cancelled at 06.438 and the moved limits at 07.197 to 07.263.
- Looks: 06.547 (made before the plain half second, not acted on); 07.287, where Alpaca's positions already showed every share free but 5 orders not yet reported cancelled were still listed (ASST, COIN, QBTS, RGTI, VSXY); 08.055, free; the step's read 08.536.
- The wait waits until **every** symbol is free, so the 7 symbols already free at 07.287 (DOCU, IOT, MSTR, RKT, RMBS, TENB, VRNS) waited too (about 0.8 s).
- 12 sales created 08.907 to 11.019. Gate reads 08.628 to 08.783, then the gate read again at 09.711 (0.49 s) and 10.831 (0.15 s), because its view may be at most 1 s old (`VIEW_MAX_AGE_MS`). The rest is one order request after another, about 0.08 to 0.19 s each.
- Alpaca's hold 0.00 to 0.19 s; its fill 2.01 to 3.74 s after submitting (median 2.64). On Wednesday at 10:30 the sales filled about 0.9 to 2.2 s after creation.

**2:45:** fresh reads 03.606 to 04.186; cancel-all sent 04.186, answered 04.618; Alpaca cancelled DOCU's and HRL's moved limits at 07.028 and 07.039 (2.41 s after the answer; Wednesday 2:45 2.18 s).
- Looks: 04.618 (before the half second); 05.405 and 06.134 (both halves held: the limits listed and the shares not free); 07.057, where positions showed the shares free but DOCU's and HRL's orders, cancelled at Alpaca 18 to 29 ms before the ask, were still listed and not yet reported; 08.073, free; step 08.442.
- Sales created 08.730 and 08.898; **Alpaca held them 4.90 and 4.95 s**; the holds overlapped (submitted 0.22 s apart), so the hold is per order and does not stack.

**Alpaca's hold by time of day (Friday, orders the stack created, Alpaca's records):**

| When | Kind | Orders | Median hold | Highest |
| :--- | :--- | ---: | ---: | ---: |
| 8:30 to 9:00 | entries | 55 | 0.017 s | 4.67 s (the 8:40 first-entry burst) |
| 9:00 to 10:00 | entries | 53 | 0.02 to 0.04 s | 1.79 s |
| 10:30 | moves / market sales | 14 / 12 | 0.045 / 0.010 s | 0.23 / 0.19 s |
| 11:00 to 2:00 | entries, every half hour | 102 | 0.006 to 0.010 s | 0.13 s |
| 2:45 | moves / market sales | 6 / 2 | 0.78 / 4.93 s (midpoints) | 1.18 / 4.95 s |

The morning listing returned 108 entries against the review's 132 (none after about 10:00), so the morning rows are partial; the afternoon is complete (102 of 102). Stop raises are left out: a resting stop's record does not give a hold in this sense.

So on Friday Alpaca was quick all afternoon until at least 2:00 and slow at 2:45. Nothing was sent between 2:00 and 2:45, so whether its slowness starts earlier is **not measured**. Wednesday's review counted Alpaca's slowness at 2:45 on 6 of 6 days with a market sale at 2:45; Friday is another (Thursday's hold was not read here). Its cause is not known.

**Requests:** 10:30's first try used 53 requests (the row ending 10:31:08: first tries 39, routine 65, clock 4); lowest remaining 154 of Alpaca's 200 a minute. 2:45's minute held 96 requests; lowest remaining 172. Rate-limit answers 0 at both.

## 4. Options

Every option here touches money (it changes when or at what price shares are sold), so each needs a group 1 and a group 2 review, up to three rounds each. In every option every new sell still goes through the sell gate, which refuses any sell above the shares held less the sells open and the sells it just sent, and above Alpaca's own free count; a replace never sends a quantity (Alpaca keeps the order's own), so it cannot add shares to what is being sold. Alpaca's own refusal stays the last guard (the paper account cannot sell short; the live C2 log records that it refused an oversized sell on 2026-11-17).

Figures marked **measured** come from Friday's or Wednesday's records; **estimate** means worked from them under a stated assumption; **guess** means no record supports the number yet, with what would measure it.

### Option N: change nothing

- **Expected:** the worst depends on how many positions are held, how many moves fill in part (about 15% of moves on record) or not at all (7 of 66; the 6 checked, on Wednesday and Friday, were all priced from a trade or an old quote), and Alpaca's speed at 2:45. Recent worsts (measured): 10:30 Wednesday 5.36 s, Thursday 13.82 s (before the close-out fix), Friday 9.93 s; 2:45 Tuesday 15.94 s, Wednesday 10.81 s, Thursday 36.88 s (before the fix), Friday 18.27 s. Expect Monday to fall in that range, about 5 to 10 s at 10:30 and 10 to 18 s at 2:45 (estimate).
- **Cost, risk, build:** none.

### Option P: price the move so that it fills (a limit just above the stop)

- **Why not simply "the bid":** Alpaca refuses a take-profit limit at or below the stop (its 422 answer), so when the bid is under the stop the bid cannot be used; today the move then prices from the latest trade, or skips. The lowest price Alpaca accepts is just above the stop.
- **What changes:** the move's limit becomes the stop plus 2 cents (today's smallest allowed gap, Michael's decision A of 2026-11-19), instead of the bid (or the latest trade) less 1 cent. Variants:
  - **P-all, every move at the floor.** No quote is needed to qualify (the snapshot can still be read, for the record), so no position is skipped for an old quote, for a bid under the stop, or for a "price within 2 cents of the stop".
  - **P-where-today-fails, the floor only where today prices from a trade, uses a quote over a few seconds old, or would skip for price;** a fresh bid keeps the bid less 1 cent.
  - **P-step, a smaller step:** the bid (or trade) less a few cents, never below the floor.
  - Code: `pricedMoves` and its constants in `src/moved-take-profit.ts`, and its tests. The rest of the move (the 2 s fallback, the cancel-all, the market sales) is unchanged.
- **Why it can fill without selling cheaper:** measured: all 17 moves that sold shares on Friday sold at or above their limits (up to 41 cents above), so Alpaca's paper simulator fills a sell limit at the market's price when the market is above it. Those limits sat 1 cent under the bid; that a limit far under the bid also fills at the market price is an extrapolation, not a measurement. A limit below the market would then be a market sale with a floor just above the stop. When the market is under the floor, the limit rests unfilled, the stop stays live, and today's fallback runs, as now.
- **Expected effect (estimate):**
  - The 6 unfilled moves in the table in 3.2 all later sold 3 to 86 cents above their stop, so at the floor all 6 would likely have been marketable (DOCU at 10:30 by only 1 cent).
  - Friday 10:30: COIN, DOCU and TENB moved. DOCU and TENB likely filled; COIN is less sure (see the first risk). Where they filled, their times without a stop (4.78, 4.81, 6.80 s) would fall to 0, or to about 1 to 2 s if filled in pieces.
  - Friday 2:45: DOCU likely fills at the move and needs no market sale, so it escapes Alpaca's 4.9 s hold: 11.48 s to about 0.
  - Wednesday 10:30: the three stale-quote skips (KNTK, SIG, USFD, the 5.36 s worst) and GTLB and JCI would have been moved. GTLB and JCI later sold 51 to 82 cents above their stops; KNTK's, SIG's and USFD's sale prices were not checked against their stops here. If they too were above, Wednesday's 10:30 worst would likely have been about 1 to 2 s.
  - P does **not** cure partly filled moves (those filled at prices above their limits anyway, so price was not the reason).
  - P-where-today-fails gets most of this; P-all also covers quotes that pass the 30 s limit but are old, like DOCU's 27.8 s at 10:30.
- **Requests:** no change to trading requests. Under P-all the quote snapshot (a market-data request, outside Alpaca's 200 a minute for trading) could be skipped, saving about 0.1 to 0.2 s before the first send (guess: the stop lookup and the snapshot together took 0.24 s at 10:30 and 0.22 s at 2:45).
- **Risks:**
  - **"Marketable" did not always mean "filled" on Friday.** Six orders sat unfilled with their limits at or below the price the later market sale got: COIN (93.49 against 93.55) and the five leftovers of partly filled moves (option R). So a floor-priced move can still rest unfilled for a few seconds; then today's fallback runs, and the stop stays live meanwhile (for a move with nothing filled).
  - Alpaca may refuse a limit far below the market ("fat finger protection" is mentioned by Alpaca staff; `builds/c2-research-close-replace-2026-11-17.md`). A refusal costs one request and that position takes today's path. Not measured; the first close-out after a build would measure it.
  - On a real exchange a limit far below the bid would sweep the order book down toward the floor on a large order. At 1 to 23 shares that is small, but it is not measured on paper.
  - The worst price becomes the floor (stop plus 2 cents). Today's fallback (a market sale) has no floor at all, and the stop itself sells at market when triggered (Wednesday's first stops slipped -36 to +4 cents), so the floor is no worse than either. This is the analyst's reading, for Michael to judge.
  - It changes Michael's pricing decisions (bid less 1 cent, 2026-11-18; the trade, decisions 2 and 4 of 2026-11-24 and 2026-11-25). It keeps "moves first" and "one bracket only".
  - No oversell path is added (a replace sends no quantity).
- **Size:** small (one function, its constants and tests); group 1 and group 2.

### Option A: send the moves several at a time (in place of one after another)

- **What changes:** the move phase sends up to, say, 4 replaces at once instead of awaiting each answer before the next. The 3 s window and the 30-move cap stay as backstops. Code: `movePhaseInner` in `src/sells.ts`, and the sell gate's `replace` path, which today shares the gate's one-at-a-time queue with every sell. Replaces could get their own bounded lane, since a replace sends no quantity and is checked against the sale's own read.
- **Expected effect (estimate):** at Friday's median answer of 265 ms, 19 replaces in waves of 4 take about 1.3 to 1.5 s instead of 4.2 s.
  - **10:30:** all 19 that passed pricing would have been sent by about 02.2, and none cut off. The fill wait would end about 1.7 s sooner (about 04.2 instead of 05.869), and so would the cancel-all and every market sale after it. With Friday's rates for moves priced from a fresh bid (12 of 17 whole, 4 partly, 1 not filled), about 3 or 4 of RGTI, RKT, RMBS, VRNS and VSXY would have sold whole by the move (0 to about 2 s) instead of 6.90 to 7.80 s, and about 1 would fill in part. The leftovers (ASST and the like) would be about 1.7 s shorter (ASST 9.93 to about 8.2 s).
  - **2:45:** 6 moves sent by about 00.9 instead of 01.606, so everything after about 0.7 s sooner (HRL 18.27 to about 17.6 s).
- **Requests:** the same count (one replace per move), packed into about 1.5 s. Friday's 10:30 minute would rise from 53 first-try requests to about 58 (the 5 cut-off replaces), with lowest remaining about 149 of 200 (estimate; the governor's reserve is 80). Close-out first tries are counted, not refused, by the stack's budget; each move still checks `urgentRoom(1)` before it is sent. Up to 4 requests in flight at once.
- **Risks:**
  - No oversell path (replaces send no quantity), but the gate's queue is the heart of the sell checks, so the lane must keep every replace out of the way of a sell's check.
  - An unclear answer, or Alpaca's "too many requests" answer (429), today stops further replaces; with several in flight, the ones already sent cannot be recalled, so the rule becomes "send no more".
  - More moves sent means more partly filled moves (about 15%), whose leftovers then depend on option R.
  - No retry loop is added; the waves are bounded by the move count and the window.
- **Size:** medium; group 1 and group 2.

### Option W: a longer or adaptive send window (the cheap alternative to A)

- **What changes:** `MOVE_SEND_WINDOW_MS` from 3,000 to, say, 5,000 ms, or 3,000 ms plus 250 ms for each move over 12 (and `MOVE_VIEW_MAX_AGE_MS`, the age the move's own read may be used, to match). Code: two constants in `src/moved-take-profit.ts`, and tests.
- **Expected effect (estimate):** at Friday's 0.226 s average a send, the 19th replace is sent at about 04.9 instead of the 14th at 03.869.
  - **10:30:** the 5 cut-off names are moved (about 3 or 4 sold whole, as in A). But the fill wait, the cancel-all and every market sale come **about 1.1 s later**, so ASST rises from 9.93 to about 11.0 s, and COIN, DOCU and TENB keep their times with flat later.
  - **2:45:** no change (6 moves fitted).
  - Wednesday 10:30 (2.67 s of sends): no change.
- **Requests:** the same as A. **Risks:** the leftovers of partly filled moves wait longer without a stop; the move's own read is used for longer (a replace cannot oversell, so this is about the check's freshness only). **Size:** tiny; group 1 and group 2.
- **Reading:** it trades a longer worst case for more names moved. A is better on both counts if its build is acceptable.

### Option R: the leftover shares of a partly filled move (the worst case on both Friday close-outs)

The stop is gone from the first piece, so every second until the leftover sells is time without a stop. Today the leftover waits for the end of the fill wait, then for the whole-account cancel-all and the wait for every symbol to come free. Two variants:

- **R1, give the leftover a fresh order at once:** when the live updates report a move partly filled and no further piece comes within a short grace (say 300 ms), replace its limit again: to the floor (stop plus 2 cents) if it is not already there, or to a few cents lower. Bounded: one such replace per position per close-out; no loop. Code: `MoveWatch` and the fill wait in `src/sells.ts` and `src/moved-take-profit.ts`.
  - **Why it might work (guess):** in 5 of 5 partly filled moves on Friday, the leftover's limit was below the price the later market sale got (ASST 10.86 against 10.89, IOT 41.64 against 41.71, MSTR 66.68 against 66.77, QBTS 10.64 against 10.68, HRL 20.11 against 20.15). So the leftover sat unfilled for reasons other than price, which matches Alpaca's paper simulator filling part of an order at random (its documentation, cited in the 2026-11-17 research note, says about 10% of fillable orders). Whether a replace (a new order at Alpaca) fills at once is **not measured**.
  - **Unknowns:** whether Alpaca accepts a replace of a partly filled bracket take-profit whose stop it has already cancelled, and with what quantity. A refusal or unclear answer leaves today's path.
  - **If it works (guess):** at 10:30 a leftover would sell about 0.5 to 3 s after its first piece (Alpaca held 10:30 replaces under 0.25 s and filled moves in 0.4 to 2.9 s), against 6.74 to 9.93 s. At 2:45 about 2 to 6 s (replaces held 0.4 to 1.2 s), against HRL's 18.27 s.
  - **What would measure it:** one paper test with Michael's yes, or the first close-outs after a build.
  - **Requests:** one more replace per leftover (Friday: 4 at 10:30, 1 at 2:45); if it fills, the leftover's later market sale is not needed, so about the same in all.
- **R2, sell the leftover by itself at once:** after the grace, cancel only that order and sell the leftover at market, without waiting for the other moves or the cancel-all. Code: `src/sells.ts` (a per-symbol cancel and sale inside the move phase; the later cancel-all is already skipped while a sale of ours is open, which then uses single cancels).
  - **Expected (estimate):** at 10:30 ASST's leftover would be cancelled at about 02.3, free about 0.7 to 1.5 s later, sold at about 03.8 and filled 2 to 3.7 s after, so about 4 to 5.5 s without a stop instead of 9.93 s. At 2:45, Alpaca's 2.4 s cancel, 4.9 s hold and 2.3 to 7 s fill remain, so HRL would be about 10.5 to 15 s instead of 18.27 s.
  - **Requests:** one cancel and one sale per leftover, the same as today's fallback for it (Friday: 4 at 10:30, 1 at 2:45). Single cancels replace part of the cancel-all's work, so a little more (estimate: up to one extra cancel per symbol still held).
  - **Risks:** it changes "moves first" for these shares; a leftover still filling in pieces (HRL took 3 pieces over 3.5 s) could be cut short and sold at market instead; it runs sales while other moves are working, which the gate allows (its check is per symbol) but which is new.
  - **Size:** medium to large.
- **The trigger is the hard part, for both.** At its first piece, a leftover looks the same as a move that will go on to fill whole in pieces. On Friday 9 of the 20 moves filled in pieces (DXCM, ASST, IOT, MSTR and QBTS at 10:30; BAH, NTSK, VRNS and HRL at 2:45), and only 5 of them were left with shares. The gaps between pieces were not read here, so the 300 ms grace is a guess; Alpaca's fill records for each piece (its fill activities, read only) would measure the gaps and set the grace. Too short a grace would act on moves that were about to finish (more requests, and under R2 market sales for shares a limit was about to sell).
- **R1 or R2 both:** money-touching, group 1 and group 2. R1 is smaller and keeps the shares on a limit order; R2 is surer in effect at 10:30 but cannot beat Alpaca at 2:45.

### Option S: sell each symbol as soon as its own shares are free

- **What changes:** today the fallback's wait goes on until **no** symbol is held; S sells each symbol at the first look that finds that symbol free (by the same two halves and the same report rule), and keeps waiting only for the rest. Code: the wait loop and step 3 in `src/sells.ts` (the `stillHolding` test and the step's loop).
- **Expected effect (measured look, estimated sale times):**
  - **10:30:** 7 symbols were free at the 07.287 look (DOCU, IOT, MSTR, RKT, RMBS, TENB, VRNS). Their sales would have started at about 07.9 and finished by about 08.9, instead of 09.145 to 10.787. That saves about 1.1 to 1.9 s each (RMBS 7.80 to about 5.9 s, RKT 7.63 to about 5.7 s). The other 5 would come about 0 to 0.5 s later than on Friday, so ASST's 9.93 s would not improve.
  - **2:45:** no change (both symbols came free at the same look).
- **Requests:** about the same (the gate's reads may repeat once more). **Risks:** none new to the count (the gate checks each sell against a fresh read); the order of sales matters, and the leftovers of partly filled moves should go first. **Size:** medium; group 1 and group 2.

### Option Q: send market sales several at a time

- **What changes:** the fallback sends up to, say, 4 market sales at once instead of one at a time. Code: step 3 in `src/sells.ts` and the sell gate's queue (`SellGate.sell`), the one-at-a-time queue whose memory of sells just sent is what keeps two sells of the same symbol from both passing. It would need a lane per symbol and a shared memory.
- **Expected effect (measured queue, estimated savings):**
  - **10:30:** the 12 sales took 2.11 s to create; in waves of 4 about 0.5 to 0.7 s. That saves up to about 1.5 s for the later names (RMBS, TENB, VRNS, VSXY) but nothing for the worst (ASST was first).
  - **2:45:** 0.17 s for HRL.
  - **Alpaca's hold is per order and the holds overlap** (2:45: submitted 0.22 s apart), so sending in parallel neither adds to it nor shortens it.
- **Requests:** the same count, sooner. **Risks:** the highest of any option: the gate's one-at-a-time queue is the core of the never-oversell check, and Alpaca's refusal would be the only guard left if the new lane were wrong. **Size:** large; group 1 and group 2.

### Option V: let the sell gate use its view a little longer inside a close-out

- **What changes:** inside a whole-account sale, the gate's read may serve sells for up to, say, 3 s instead of 1 s (it already subtracts every sell it sent since the read and caps each at Alpaca's free count). Code: `VIEW_MAX_AGE_MS` use in `SellGate` (`src/sells.ts`).
- **Expected:** saves the two re-reads at 10:30 (0.49 s and 0.15 s), so the last 6 names about 0.5 to 0.65 s sooner; nothing at 2:45. **Requests:** 4 fewer. **Risks:** a read 3 s old could miss a moved limit's late piece (at 10:30, pieces came as late as 06.776, after the cancel-all), so the stale count would be caught only by the free-count cap or Alpaca's refusal. **Size:** small; group 1 and group 2. Not recommended for the gain.

### Option F: read a stale quote again instead of skipping

- **What changes:** one more snapshot request for symbols whose quote is over the age limit.
- **Expected:** none measurable. The quote is already one fresh snapshot read at the move; its age is how long ago IEX last changed the quote, so a second read a moment later returns the same quote (inferred from `src/alpaca-data.ts` and `pricedMoves`). Friday had no stale-quote skip. Option P-all removes the need for a fresh quote altogether. **Requests:** 1 market-data request (outside Alpaca's 200 a minute for trading). **Not recommended.**

### Option C: start market sales for names that cannot be moved at the same time as the moves

- **What changes:** names that fail the move's checks are cancelled one by one and sold at market while the moves are still being sent, instead of after. Code: `src/sells.ts` (single cancels and sales inside the move phase; the cancel-all is then skipped while a sale of ours is open).
- **Expected (estimate):** such a name's time without a stop runs from its own cancel to its fill either way, so starting sooner shortens it only by the queue and gate time it would have waited. At 10:30 Friday TENB would be about 3.7 to 4.5 s instead of 6.80 s. At 2:45 Alpaca's 2.4 s cancel lag, 4.9 s hold and slow fills remain, so the gain is small. With P-all almost no name is unmovable (Friday: none at either close-out; Wednesday: 5 that P-all would have moved).
- **Requests:** one cancel per such name instead of a share of the one cancel-all. **Risks:** it changes "moves first"; new concurrency inside the gate's queue. **Size:** medium to large. **Not recommended if P is built.**

### Option E: run the regular close-out earlier than 2:45

- Alpaca was quick (holds of 0.13 s or less) on every entry from 11:00 to 2:00 on Friday and slow at 2:45, but nothing measures 2:00 to 2:45. Michael fixed 2:45 "for good" (`CLOSEOUT_MINUTES_BEFORE_CLOSE` 15, his decision of 2026-11-24). **Recorded for information only; no change proposed.** What would measure it: Alpaca's hold on any stack order between 2:00 and 2:45 on a future day (for example a raise's replace or a late order, if any is sent), or a coordinated 1-share test with his yes.

## 5. Recommendation and order of build

**Recommended, in this order** (each through group 1 and group 2, up to three rounds each; Michael's yes first, since each changes one of his earlier decisions):

Monday's close-outs will run today's code (nothing here is built before Michael decides and the reviews pass), so each item below names first a check Monday's unchanged close-outs can answer from the stored rows and Alpaca's records, then the check for the first close-outs after a build.

1. **P-where-today-fails, then P-all if the first close-outs after the build show no refusals** (smallest build, largest likely effect, and the only option that removes market sales, and with them Alpaca's 2:45 hold, from the unfilled names).
   - **On Monday (today's code):** for each move that does not fill and each "price within 2 cents" or stale-quote skip, set the stop plus 2 cents beside the price its market sale later got. If the market sale is above the floor in most cases (as in 6 of 6 on Wednesday and Friday), P is supported; if often below, refuted.
   - **After a build:** count of moves that sell the whole position, within the wait or before Alpaca's cancel (Friday 12 of 20, 60%; Wednesday 21 of 24); count of market sales (Friday 12 and 2); every moved fill price against its limit (expect at or above); any refused replace and Alpaca's exact text (a "fat finger" refusal would show here); time without a stop for positions priced at the floor.
2. **A** (several replaces at once), so no qualifying name is cut off and the fallback starts about 1.7 s sooner on a 20-position close-out.
   - **On Monday:** the sum of the replace answers (`answerMs`, Friday 3.16 s for 14) and the count of "send window" skips (Friday 5). Several cut off again supports A.
   - **After a build:** the span from first to last replace sent (Friday 2.99 s for 14); "send window" skips (expect 0); the cancel-all's time after the trigger (Friday 06.249 and 04.186); lowest remaining requests in the close-out minute (Friday 154 and 172).
3. **R1, after a short paper test with Michael's yes** (or R2 if the test shows Alpaca refuses a replace of a partly filled take-profit). This is the only option aimed at the worst case of both Friday close-outs.
   - **On Monday:** for each leftover, its limit against the price its market sale later got (Friday 5 of 5 limits below), and the gaps between the pieces of every move filled in pieces (from Alpaca's fill records), to set the grace.
   - **After a build:** time without a stop for each leftover (Friday 6.74 to 9.93 s at 10:30, 18.27 s at 2:45); the replace's answer; moves acted on that would have finished anyway.
4. **S**, only if long queues remain after 1 to 3. It shortens later names by about 1 to 2 s on a busy 10:30 and does nothing for the worst case or at 2:45.
   - **On Monday:** per symbol, the first look that found it free (the looks' `openSells` with their report marks, and `notFree`) against its sale's creation time.
   - **After a build:** the same, expecting the gap to shrink to the step and gate time.

**Not recommended now:** W (A does the same without lengthening the worst case), Q (large and touches the core of the never-oversell check for at most about 1.5 s on later names), V (0.65 s), F (no effect), C (moot after P), E (Michael's 2:45 is fixed; record only).

**Estimate of where P-where-today-fails plus A would have put Friday (estimate, not a measurement):**
- **10:30:** COIN, DOCU and TENB likely sold by their moves, and the 5 cut-off names mostly so. About 4 or 5 partly filled leftovers would remain (about 20 moves at about 15 to 25%); without R they would wait about 6 to 8 s. Worst about 6 to 8 s; with R1 working, about 3 to 5 s.
- **2:45:** DOCU sold by its move (about 0 to 2 s); HRL's leftover still pays Alpaca's 2:45 slowness unless R1 works. Worst about 17 s without R, about 3 to 6 s with R1 working (guess).

A day with no partly filled move (like Wednesday) would likely have its worst at about 1 to 2 s under P (estimate).

## 6. What is measured and what is not

**Measured (stored rows and Alpaca's records, read on 2026-12-06):**
- Every time in the two per-position tables except those marked (i).
- The replace answer times, the window cut-offs, the fill wait's end, the cancel-all times, the looks and polls.
- The market sales' creation, hold and fill times; Alpaca's hold by time of day on Friday.
- The fill prices against limits and stops, and the requests and remaining counts.

**Inferred from records:** the stop cancel times marked (i) (last fill less `withoutStopMs`); that the leftovers did not fill for reasons other than price (their limits were below the later market price, 5 of 5); that a quote read again returns the same quote (from the code).

**Estimates (worked from the records, with stated assumptions):**
- The effects of A, W, S, Q, V and C.
- P's fill outcomes: the market price at the moment of each move is not known, only at the later market sale 2 to 10 s after.
- The fill outcomes of the 5 cut-off names: their prices were never stored.
- The partly filled rate going forward (10 of 66 on record).

**Guesses, with what would measure them:**
- R1's effect: a paper test of a replace on a partly filled take-profit, or the first close-outs after a build.
- R's 300 ms grace: the gaps between pieces in Alpaca's fill records.
- Alpaca's response to a limit far below the market ("fat finger"): the first close-out under P.
- Whether Alpaca is slow before 2:45: any order between 2:00 and 2:45.
- The snapshot's share of the move phase's start: a stored time for the snapshot alone.

**Not read:** Fly's log; the difference between the two clocks; when each live report arrived; the 5 cut-off names' quotes; Thursday's 10:30 move outcomes (only its 2:45 is used, from the review).

Paper only. Research input for a human decision, never an instruction to act.
