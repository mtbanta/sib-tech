Design proposal (a): the close-out move phase's view age. Read only, nothing built. Research input for a human decision, never an instruction to act. Paper trading only.

M = measured (source named). G = guess (what would measure it named).

1. WHAT HAPPENS TODAY

The sale (`Liquidator` in src/sells.ts), round 1:
- stamps `positionsReadAt`, then reads positions, then open orders (whole-account sale: direct Alpaca reads, not the cached look; `cheapOk` needs a one-symbol sale, M from code).
- calls `movePhase(positions, open, positionsReadAt)` once. `movePhaseInner` finds the take-profits to move (`structuralCandidates`), looks up stop prices from memory (300 ms limit), reads quotes (records only under P-all), then sets `t0` and runs up to 4 lanes (`MOVE_PARALLEL`).
- each move goes through `SellGate.replaceInLane`. That function checks the sale's own read (shares named no more than held; the order a sell of that symbol for those shares, `replaceWhyNot`). The lane never reads Alpaca itself. If the read is 4,000 ms old or more (`MOVE_VIEW_MAX_AGE_MS` in src/moved-take-profit.ts), the move is "held": nothing sent, and `halt` stops every lane. Then `whyNot` checks the 3 s send window from `t0` (`MOVE_SEND_WINDOW_MS`), the request room (`urgentRoom`), a 429 or an unclear answer.
- then a 3 s fill wait after the last send, a fresh read, the cancel of every order, and market sales one at a time for whatever is left.

Why 4 s: it is defined as the send window plus 1 s, so it was meant never to bind before the window. A replace sends no quantity (Alpaca keeps the order's own), so a stale read cannot oversell. What the age protects is the check itself: after the read, a position's stop or take-profit may have filled, or another sale may have cancelled its legs. A fresh read shows that ("0 held", or the order gone or a different size), and the move is refused before anything is sent (M, from the comments on `MOVE_VIEW_MAX_AGE_MS` and `replaceInLane`; archive 8, option A flag 1).

10:30, Tuesday 2026-12-15 (M, 10:30 review, archive 25):
- 25 positions. Positions read began 00.572 (361 ms); open orders 00.933 (593 ms). Move phase 01.527; first replace 01.822 (so `t0` was about 01.82).
- 20 replaces from 01.822 to 04.563, at most 4 in flight, answers 105 to 1,378 ms. `stoppedBy` "the sale's read is over 4000 ms old".
- Held: RPRX 3, RYTM 1, SLS 20, UNM 3, VIK 2. Their stops lasted until the cancel-all (sent 09.133; Alpaca cancelled them 09.456 to 09.482), then they were sold whole at market one at a time (each sale's gate reads 220 to 930 ms).
- Time without a stop: UNM 11.68 s, VIK 11.49, SLS 9.83, RPRX 9.35, RYTM 8.62. These 5 are about 51 of the day's 74.05 s total. All 5 market sales filled above their stops.

12:30 (M, 12:30 review): positions read 168 ms, open orders 267 ms; 25 replaces from 00.883 to 03.266, `stoppedBy` null, no skips. The read was younger and the answers faster (215 to 824 ms), so all 25 went out before the age reached 4 s.

KEY FINDING. At 10:30 the age bound about 250 ms before the send window would have. The read was 1.25 s old at `t0`, over the 1 s margin. The window would have closed at about 04.82. A fresh read at 10:30's speed (about 0.95 s, M) would finish at about 05.5, after the window. So a fresh read with the window unchanged would have moved 0 of the 5 at 10:30. They would be held for "send window" instead (G: replay test below measures it). Doing what you asked ("continue moving the remaining positions") also needs a change to the send window. That window is your own backstop from option A (2026-12-07: "the 3 s window and 30-move cap stay as backstops"). Under the 2026-11-03 rule I put it to you as a question, not folded into an option.

2. OPTIONS

All options: the fresh read is the sale's own direct read (positions, then open orders; `atMs` stamped before positions, as today). It goes through the existing `timedRead` and `openOrders` paging (at most 5 pages), not the gate's kept view, and touches neither the lane's in-flight memory nor the sell queue. It is wrapped in its own time limit with `Promise.race`, as the stop lookup is: 1,500 ms proposed (G, from 10:30's 954 ms total). The client's own limit is 10 s (M, alpaca-trading.ts), far too long here. One lane does the read; the others wait on the same promise. The remaining moves are re-planned from it: a symbol no longer held, or whose take-profit is gone or changed size, is skipped as today. On a failed or late read, the unsent moves take today's path (cancel-all, then market), exactly as now. A failed read is never retried, so there is no loop and no backoff is needed (limit 1). Loss-stop priority (`yieldNow`) is checked before and after the read. The 30-move cap (`MOVE_MAX_PER_SALE`) still counts the whole sale. Records: `move_phase_sends` gains `freshReads`, `freshReadMs` and `freshReadOutcome`.

Request cost: 1 positions read plus 1 open-orders page per fresh read (G: 1 page at 25 positions; the read's `pages` field in `timing.reads` would measure it). Each move still asks `urgentRoom(1 + unanswered)` (keeps 20 of Alpaca's 200 a minute spare). The first close-out try appears to run under no reservation or `CLOSEOUT_MINUTE_CAP` (G: no `requestScope` or reservation in closeout.ts or midday.ts by grep; design c's measured sizes will settle it). So 2 more requests cannot push it over a cap it is not under, and room is still asked before each send. Nothing here depends on paging part 2.

Option A: one fresh read, window unchanged (the literal reading)
- Change: `replaceInLane` returns a distinct "too old" result; `movePhaseInner`'s worker does one fresh read instead of halting, then continues.
- Extra requests: 0 typical (12:30), 2 worst (G for pages). Time added: 0 (the window ends the phase as now).
- 10:30 result: about 0 more moved (G). Benefit only when the read is 1 to about 1.9 s old at `t0` and the reads are fast.
- Risk: low; also little use.

Option B (needs your yes on the window): one fresh read, plus one second send window for the remainder
- Change: as A, plus once the fresh read lands, a second window of 3 s (the same `MOVE_SEND_WINDOW_MS`) for the unsent moves only. At most 1 fresh read and 1 second window per sale.
- Extra requests: 2 for the read (G), plus up to 5 replaces at 10:30 that are today's market sales instead. Net about equal, since each market sale also does 2 gate reads (M, 10:30). Worst case 2 more than today.
- Time added: the fresh read (about 0.4 to 1.0 s M; at most 1.5 s by its limit) plus the extra sends. 10:30 replay: read about 04.57 to 05.53, 5 sends by about 06.5, fill wait to about 09.5, cancel-all about 10.1 instead of 09.13 (G). Anything still unmoved or partly filled waits about 1 s longer for the cancel-all. The 5 would likely fill by their moves: 18 of 20 did within the fill wait at 10:30 (M). Their time without a stop would drop from 8.6 to 11.7 s to about 0 to 4 s (G).
- Risk: the cancel-all comes up to about 2.5 s later in the worst case (1.5 s read limit plus last send). That is bounded by the read limit and the second window, never open-ended.

Option C: start the fresh read early, in the background, when the view reaches 2.5 s
- Change: as B, but the read starts while the lanes are still sending, so it is usually ready by 4 s and adds little or no wait.
- Extra requests: 2 on every close-out whose read reaches 2.5 s, even when the 4 s is never reached (G: likely most 25-position close-outs; 12:30's sends ended at about 3.05 s of age, so it would have read for nothing).
- Time: about 0.5 to 1 s less than B at 10:30 (G).
- Risk: more moving parts (a read racing the sends, two views live at once). Harder to review.

Rejected: a fresh read before each move (up to 2 x 30 = 60 more requests a sale, M from the cap).

R1: under P-all it does not fire (M, code comment). If it ever does, it should judge moves sent after the fresh read against the fresh view, with its own 9 s age.

3. RECOMMENDATION

Option B, if you say yes to the second send window. It is the only option that would have moved the 5 held positions at 10:30. It costs at most 2 requests and about 1 to 2.5 s before the cancel-all. If you keep the 3 s window as is, Option A is safe but would not have helped at 10:30 (G). I would then suggest leaving the code alone. Group 1 review either way.

4. TEST PLAN (in test/closeout-pa-2026-12-07.test.ts, beside "A1: the lane holds a replace ... too old" and the A2 window tests)
- T1, 10:30 replay: 25 positions, reads 361/593 ms, answers taken from the 10:30 per-move table. Today: 20 sent, 5 held. Option A: 5 still unmoved ("send window"). Option B: 25 sent, 1 fresh read, 2 extra requests, cancel-all time asserted.
- T2, 12:30 case: reads 168/267 ms; 25 sent, 0 fresh reads, 0 extra requests, timings as today.
- T3: a held position's stop fills between the reads. Fresh read shows 0 held: refused, nothing sent, sold or skipped as today.
- T4: the take-profit partly filled between reads: "covers N shares, not M", nothing sent.
- T5: the fresh read throws: remaining take today's path, no second read, no retry.
- T6: the fresh read runs past 1,500 ms: same as T5, its late answer ignored.
- T7: the fresh view itself ages past 4 s: held, no second read.
- T8: a loss-stop priority sale is asked during the read: no new replace.
- T9: 30-move cap across both windows; room runs out after the read (B1 style).
- T10: 4 lanes hit the age at once: exactly 1 read.
- Deliberate breaks (changed money code only): allow a second fresh read; pair the old `atMs` with the new data; remove the read's time limit; skip the age check on the fresh view; let the second window restart a third time; re-plan from the old open orders. Each must fail a test.
- Group 1 should check: the fresh read is direct and stamped before positions; nothing new can oversell (a replace still sends no quantity); every bound (1 read, 1.5 s limit, 1 second window, 30 cap, room per send); the cancel-all's worst delay; today's path on every failure; the records; and that the window change matches exactly what you approved.

5. FIGURES: marked inline. Main guesses to measure: open-orders pages per fresh read; the moved count and cancel-all time in each replay (T1); whether the first close-out try is under any reservation (design c).
