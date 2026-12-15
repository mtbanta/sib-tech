DESIGN PROPOSAL b: OPTION Q (read only; no code). Research input for a human decision, never an instruction to act. Paper trading only.
M = measured (source named). G = guess (what would measure it). Times CT; "A" Alpaca's clock, "W" the worker's.

1. WHAT HAPPENS TODAY

The live update already arrives and already wakes the stack. The delay is in what that wake does.

Capped entry partly filled, rest cancelled (item d):
- entry-expiry.ts sends the 5 s cancel; worker.ts `cappedPartialLook` marks the entry and wakes the protection loop (protection.ts). A crossing fill does the same through `onEntryFill`.
- When Alpaca cancels both exit legs, order-stream.ts `checkLostExits` sees both legs ended with nothing sold and the entry's bought shares known, and calls `onExitsLost`; worker.ts wakes the loop again (M, code).
- The wake runs `look()` in worker.ts. It needs the one shared "risk" slot; while a regular order sync holds it, the look is put off in 250 ms steps (M, code; part A of 2026-12-10).
- The look calls risk.ts `syncOrders(only)`: a read of the whole 10 minute order list plus positions, then the walk.
- `protectEntry` decides from that copy (capped-partial.ts `cappedPartialFinal`: entry cancelled, some shares bought, both exits cancelled, nothing sold), then `loop.act` runs `cleanupSale` ("bare", with the entry's stop price): the try's own reads, the sell gate's reads, the exit pair sent.

Lost exit of an entry filled whole (HIMS type, last share filling as the cancel lands):
- Same wake from `onExitsLost`; the fast sale (`fastLostExit`) starts only on the entry's FIRST fill after the cancel, so here it does not (M, code). The walk's missing-exit check sells at market.

Measured timelines (the live update's arrival is NOT stored: `exits_lost` goes only to Fly's short log, not to run-log.ts (M, code). The one stored arrival is DNTH's `capped_partial_crossed`. Stream delivery median 47 ms in November (M, archive 1), used below as a G proxy.)

| Case | Alpaca cancelled exits | Update arrived | Stack decided | Pair or sale sent | Accepted | Without a stop |
|---|---|---|---|---|---|---|
| RXO-2, Thu 12-10 9:00 | 25.075 A | about 25.12 (G) | 29.894 (waited 2.80 s for sync A, own list read 1.99 s) | 32.053 | 32.201 | 7.13 s (M) |
| DNTH-12, Thu 12-10 9:00 | 27.606 A | crossed fill stored 27.385 db (M) | 32.353 (2.29 s slot, 2.43 s read) | 34.893 | 35.233 | 7.63 s (M) |
| ORA-4, Fri 12-11 9:00 | 19.818 A | about 19.87 (G) | 21.700 (sync list read 2.14 s) | 24.936 (unexplained 2.04 s gap inside the try) | 25.145 | 5.33 s (M) |
| SLS-7, Tue 12-15 9:00 | 33.495 A | about 33.54 (G) | 36.254 (list read 2.68 s) | 38.785 | 39.340 | 5.845 s raw, 5.58 less queue bound (M) |
| HIMS-3, Mon 12-14 12:00 (market sale) | 01.432 A | about 01.48 (G) | 09.039 (list 1.92 s, then 7 older lookups 5.56 s) | sell created 14.222 A | 14.446 | 17.25 s to last share sold 18.686 (M) |

Sources: archive 13 part A table; archive 14 morning safety cases; archive 25 SLS-7 split; archive 21 HIMS-3.
Note: HIMS's `streamReportedCancel: null` covers only the partial take-profit stop route; it is not evidence the update was late.

2. OPTIONS

All three let the live update only TRIGGER. Every option except Q2 decides from Alpaca's own copy, as item d requires.

Q1. Stream-started try with one lookup (recommended)
- What changes: worker.ts, at `onExitsLost` (both legs ended, nothing sold, bought shares known), starts a one-entry try at once, outside the "risk" slot, as the fast sale already does:
  - one lookup of the entry by client id (`findOrderByClientId`, 1 request);
  - if the stack sent the 5 s capped cancel (`cappedCancelSent`, stop flag read off) and `cappedPartialFinal` is ok: the same `cleanupSale` pair route the walk uses today;
  - if the entry is filled whole: today's fast sale route (`fastLostExitSale`, missing-exit market sale);
  - anything else (entry still pending cancel, an exit still held, lookup failed or unanswered): no action; hand back to today's wake. No new retry loop: the existing item d settle (at most 4 looks within 2 s), the 0.5, 1, 2 s follow-ups (at most 3 within 10 s) and the 10 s sync stay the backstop, so every held share stays watched.
- Same guards as the fast sale: not during any close-out, mid-day selling or carried sale, not from the close-out time, not with the loss stop in force, only the newest entry of the symbol.
- Avoiding a double decision:
  - The claim is the existing per-entry claim, `loop.act(entryId)` (the protection loop's `running` set). Q1 runs its try inside it. While it runs, `protectEntry` returns at `loop.busy(id)` and keeps its wake; if the walk already holds it, Q1 stands aside and records a row.
  - Owner and release: the protection loop owns it; it is released in `act`'s finally when the try ends. The outcome then lives in the existing records: `freshStops` (pair placed), `cappedPartialDone` (route spent), `stuck` (shares not free). A later walk reads those and leaves the entry alone.
  - Once per entry: a bounded "Q started" set by entry client id (at most 2,000 a day). Duplicate updates do nothing; `checkLostExits` already reports once per group.
  - One claim covers both triggers: a crossed whole fill's fast sale and a later `onExitsLost` are both keyed by the entry's client id. Today `fastLostExit` does not use `loop.act` (it relies on "a sale of ours already covers it"); Q1 runs only its own new trigger inside the claim and leaves A5 as it is.
  - The await window: a walk that read its copy before Q1's pair was placed could reach `loop.act` after Q1 ended (across its awaits). Its action re-checks, at start, whether a Q try started after that walk's read began, or a fresh stop is now recorded. If so it skips and wakes again. Without this the sell gate still refuses a second pair (no sell above held counting open sells), but noisily.
  - Out of order: legs cancelled before the entry's fill update, or a fill after: the handler checks again when the fill arrives, and Q1 decides only from the lookup, never from the stream's counts. A later fill is caught by the gate sizing from positions and the `fresh.qty >= held` coverage check.
  - Reconnect: missed updates are not replayed (G: Alpaca's `trade_updates` replay behaviour, check in their docs). Q1 simply does not fire; `reconnectSyncOwed` and today's path cover it.
  - Restart: the claim is in memory, so updates from before a restart never arm Q1. The startup protection check and the sync cover them, as today. A placed pair is seen in the list.
- Alpaca request cost: +1 lookup per case. The try's own and gate's reads are unchanged. The later look still reads (it stays the backstop).
  - Cases a day: 7 piece d on 12-15, 9 on 12-10, 8 on 12-11, plus 0 to 2 lost exits (M, reviews). So about 8 to 12 extra GETs a day, 2 or 3 within seconds at 9:00 (G).
  - Charged as the fast sale's first try (P1, `budget.first`), never refused (G until the builder confirms the class).
- Expected result (G; removes slot wait, list read and walk; adds a lookup, median 326 ms, p90 706 on 12-10 (M), up to about 1 s at the marks (G, from SLS-7's 967 ms cancel answer)):
  - RXO about 2.7 to 3.1 s.
  - DNTH about 3.3 to 3.7 s (G: its sale would no longer queue behind RXO's).
  - ORA-4 about 3.8 to 4.3 s (its 2.04 s gap inside the try stays).
  - SLS-7 about 3.5 to 4.2 s.
  - HIMS: about 7.5 s earlier, sell created about 4.5 to 5.5 s after the cancel. Its time to the last share sold still depends on Alpaca's fills (1.1 to 4.5 s that day), so likely still over 5 s.
  - Under 5 s by Q1 alone: RXO, DNTH, ORA-4, SLS-7 (G). Not HIMS.
- Failure modes: update lost or stream down: no Q1, today's times. Duplicates: once per entry. Lookup slow: no worse than today unless the slot was free (then it adds about 0.3 to 1 s against a free look: G, small).
- Loops: none new. Bounds already in force: settle at most 4 looks in 2 s; follow-ups at most 3 in 10 s; the sell path's own waits.

Q2. Stream-decided, no lookup
- Decides from the stream's own reports (entry cancelled with its final count, both legs cancelled with 0 sold). Saves Q1's lookup, about 0.3 to 1 s more (G).
- Costs: whether `trade_updates` carry `legs` is not known (G: check a stored raw update or the test fixtures; `parseOrder` reads them if present). Out-of-order reports and a count that is not final become the decision's problem. It departs from item d's "decide from Alpaca's own copy" (the builder's design text, not Michael's words). Highest review cost. 0 extra requests.

Q3. A light look, still in the slot
- The wake's look skips the 10 minute list and does one lookup plus positions, but still waits for the "risk" slot. Smallest change to the walk.
- Gain: the list read only (1.9 to 2.7 s at the marks). RXO still waits 2.80 s behind sync A; HIMS still waits behind its 7.5 s sync.
- This is part A's option P; it is not really "start from the update".

Separate options, not folded in (the 2026-11-03 rule):
- T, trim the try's reads: about 0.7 to 1.0 s at the marks (G, part A). It weakens the gate's fresh read.
- P, as in Q3.

3. RECOMMENDATION

Q1, both routes (pair and lost-exit sale), inside the existing per-entry claim, with the await-window re-check. Plus a records-only row (`q_start`) storing Alpaca's time, the update's arrival, the lookup's ms and the route. That turns the arrival guesses into measurements.

Flags for Michael:
- (a) Q1's lost-exit route is the in-force backlog item "send missing-exit cases to the fast sale" (2026-12-11, "no change now"), for this one trigger. Does Q include it, as decision b's "(and the lost-exit sale)" reads?
- (b) capped-partial.ts says the walk is the "one owner". That is the builder's text, not your words, but Q1 changes it.
- (c) HIMS likely stays over 5 s without T.

4. TEST PLAN (simulator, fake broker)

Replays:
- T1 RXO-2: sync A holds the slot for 3.5 s; expect exactly one pair, asked before sync A ends.
- T2 DNTH-12: crossed fill while RXO's try runs; expect two separate claims and two pairs.
- T3 ORA-4: entry pending cancel 5.8 s. T3b: the lookup shows pending cancel; expect a hand-off, the settle decides, Q1 does not retry.
- T4 SLS-7: list read 2.7 s; expect the decision from the lookup.
- T5 HIMS-3: 20 of 21, then 21st as the cancel lands; expect the fast sale route on `onExitsLost`; the slow sync later records "covered", no second sale.

Edge cases:
- T6 duplicates: the same leg cancel twice, and a reconnect; expect one start.
- T7 race: the walk acts first; expect Q1 to skip with a row.
- T8 race: Q1 places the pair inside the walk's await window; expect the walk's re-check to skip; one pair; never above held.
- T9 out of order: legs before the fill update.
- T10 stream down: no Q1; today's times unchanged.
- T11 lookup fails or is unanswered: hand-off, no retry.
- T12 exclusions: close-out, mid-day, loss stop, stop flag on at cancel, newer entry, after close-out time; expect no Q1.
- T13 restart after the pair is placed: no second pair.
- T14 a trail-replaced stop cancel: expect no Q1.

Deliberate-break checks (changed money code only):
- drop the claim check (T7, T8 must fail);
- drop the `cappedPartialFinal` check on the lookup (T3b);
- drop each exclusion (T12);
- drop the once-per-entry set (T6);
- swap the route choice (T1, T5).

Group 1 should check:
- one claim per entry, covering both triggers;
- no new unbounded loop;
- the sell gate and structure test untouched;
- item d's conditions identical (`cappedCancelSent`, stop flag);
- the budget class;
- A5 left unchanged;
- the full suite.
