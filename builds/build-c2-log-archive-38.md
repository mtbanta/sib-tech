**Header of split 38, added 2026-12-29, about 5:51 PM CT, at the wrap-up for a restart (Michael's standing archiving rule).** This archive holds the whole C2 log as committed at `9dd01d9` (the split 37 header and its copies from archive 37, then every section from "New session: Michael's instructions (Tuesday 2026-12-29, evening; received about 5:23 PM CT by `date` 18:23 Eastern), saved verbatim" through "Handoff for the next session (written 5:50 PM CT Tuesday 2026-12-29, by `date` 18:50 Eastern)"), byte for byte after the index of its headings below. History; Michael's decisions still in force are in `builds/c2-decisions-in-force.md`. Proof: `node builds/session-tools/check-split38.mjs 9dd01d9`.

- (copy from archive 37) Tuesday 2026-12-29 end-of-day review, v82 (logged 4:38 PM CT, from the clock)
  - Tuesday 2026-12-29, end-of-day review: session 3, the 2:45 close-out and the whole day (v82's second day)
  - Verdict
  - The three close-outs beside Monday's
  - Positions still filling when the 3 second fill wait ended
  - Entries, fills and results
  - Option Q (a capped entry partly bought at its 5 second limit)
  - Was the new v82 code used?
  - The "137" question
  - v82's two days against v80's three
  - Other counts the daily brief asks for
  - Errors, records and machine
  - Wednesday 2026-12-30: what Michael has to send tonight
  - Proposals (none built)
  - Method, gaps, refusals and slips
- (copy from archive 37) Michael's instructions for Tuesday's reviews (Tuesday 2026-12-29, after the close), saved verbatim
- (copy from archive 37) Handoff for the next session (written 4:38 PM CT Tuesday 2026-12-29, by `date` 17:38 Eastern)
- New session: Michael's instructions (Tuesday 2026-12-29, evening; received about 5:23 PM CT by `date` 18:23 Eastern), saved verbatim
- The summary batch (entry 243, item 1): group 2 PASS in round 1, merged (written 5:50 PM CT Tuesday 2026-12-29, from the clock)
- The next release is live: v83 (written 5:50 PM CT Tuesday 2026-12-29, from the clock)
- The fill-wait replay: a proposal, nothing built (written 5:50 PM CT Tuesday 2026-12-29, from the clock)
- The "137" question: closed (Michael, entry 243, item 4)
- Handoff for the next session (written 5:50 PM CT Tuesday 2026-12-29, by `date` 18:50 Eastern)

**Header of split 37, added 2026-12-29, about 4:40 PM CT, at the end of the day's reviews (Michael's standing archiving rule; the live log holds only open work and recent entries).** This file is the running C2 log; new entries go at its end.

- **Michael's decisions in force are in `builds/c2-decisions-in-force.md`,** each once, word for word, with its date and the archive and heading it came from, followed by the superseded and the spent ones. This log carries no copies of older decisions of Michael's.
- **The archives.** The whole log as committed at `d3b3d41` is in `builds/build-c2-log-archive-37.md`, byte for byte after an index of its headings; every archive and what it holds is listed in `builds/build-c2-log-index.md`. "The C2 log" means this file and all its archives.
- **Kept here, as copies (byte for byte apart from the "(copy from archive 37) " prefix on each heading; originals stay in archive 37):** Tuesday 2026-12-29's end-of-day review, Michael's instructions of that day, and the handoff of 4:38 PM CT, which lists every open proposal.
- **Not kept here, in archive 37:** Thursday 2026-12-24's builds, reviews and releases (v81, v82), Monday 2026-12-28's three reviews, Tuesday's 10:30 and 12:30 reviews, the earlier handoffs, and Michael's decisions of entries 241 and 242.

## (copy from archive 37) Tuesday 2026-12-29 end-of-day review, v82 (logged 4:38 PM CT, from the clock)

Paper trading only; research input for a human decision, never an instruction to act. Read only: no code or setting was changed. The daily summary was stored at 3:05:10 PM CT.

**The builder's check: every figure checked matches, with one correction.** The end-of-day analyst worked apart from the mid-day one, and the two agree on every session's entries, fills, results and close-out times.
- **Correction:** the table below says "none" for Monday's 12:30 leftovers. IONQ had 1 share left when the wait ended and sold it 0.06 s later, before the backup path began (the 12:30 review above). So over Monday and Tuesday 6 of 68 moved orders were unfinished when the wait ended, and the backup path was started for 5.
- **v82 against v80, read again from the stored rows of every close-out since 2026-12-14:** backup path 5 of 68 on v82 and 0 of 116 on v80; 34 cases since 12-14; 5 of the 6 close-outs at 2:45 that held positions, 0 of 3 at 2:30. The code of the 3-second wait is the same in v80 (`6bad7a2`) and v82 (`ea2b5ae`).
- **Why today, measured:** Alpaca answered a move in 71 to 74 ms today; the median was 277 ms or more at every other close-out since 12-14. The backup cancel went out 4.23 and 3.99 s after the due time today; the earliest before was 5.39 s (12-21). That faster answers leave a slow sale less time is the likely cause, still inferred.
- **The 137 question:** 154 for the day and 138 for the minute in the first row (8:30:02 AM CT), no restart since 12-24, and Monday's last row still at 181. Monday's prediction of 130 to 140 was wrong; the cause behind it is supported, not proved.
- **Option Q:** the two reviews give Alpaca's part of RBLX's time as 1.37 and 1.33 s (NKE 4.16 and 4.12), because one also counts the update's arrival.
- **Not rechecked by the builder:** the figures read from Alpaca's fills, Discord, Fly and Healthchecks, the five-morning table of expected refills, and "9 needed a further sale".

**The two reviews' proposals on the fill wait differ; the builder's recommendation:** no change now; count it at the rest of this week's close-outs and decide after Thursday's close. If it is built, use the mid-day review's window: a piece sold within the last 1.6 s (the longest gap seen between pieces was 1.55 s, the median 1.08 s, so a 1-second window would miss about half), and at most 2 s more in all. Money code: Michael's yes first, then group 1.

(The analyst's report, word for word:)

### Tuesday 2026-12-29, end-of-day review: session 3, the 2:45 close-out and the whole day (v82's second day)

Paper trading only. Research input for a human decision, never an instruction to act. All times Central. Live release: v82 (`ea2b5ae`), no restart since Thursday 2026-12-24 at 2:03 PM.

Words used here:
- **Move**: at a close-out the stack lowers each position's take-profit to 2 cents above its stop, so it sells at once at the market's price.
- **Fill wait**: the 3 seconds the stack gives the moves to sell, counted from the last move sent.
- **Backup path**: what follows for anything still held: cancel what is left, check, sell at market.
- **Time without a stop**: from Alpaca's cancel of a position's stop to its last share sold (0 when it sells in one piece).
- **Reserve**: the last 80 of Alpaca's 200 requests a minute, kept for safety work.

### Verdict

**The pass rule holds for session 3 and for the whole day.**

| Test | Today | Monday |
|---|---|---|
| Highest accepted orders a minute (approved: 100) | 17 in any 60 s, 11 in a clock minute | 18 and 12 |
| Rate-limit errors | 0 | 0 |
| Lowest requests left in trading (reserve 80) | **157**, 77 above the reserve (10:30 close-out minute) | 181 |
| Safety sale delayed by the stack | none | none |
| Close-outs flat | 10:30:07, 12:30:07, 2:45:02 | all flat |

**Needs attention, though it does not fail the rule: two positions were over 5 seconds without a stop.** DVN was 5.05 s at 10:30 and WULF 5.47 s at 12:30. The stack's own part was about 0.5 s of each. The rest was the 3 second wait we designed and Alpaca's own time. These are the longest at a close-out since U's 10.12 s on Friday 2026-12-18.

### The three close-outs beside Monday's

| | 10:30 Tue | 10:30 Mon | 12:30 Tue | 12:30 Mon | 2:45 Tue | 2:45 Mon |
|---|---|---|---|---|---|---|
| Positions | 20 | 20 | 10 | 10 | 2 | 6 |
| 1. Time without a stop, worst | **DVN 5.052 s** | CMCSA 1.745 | **WULF 5.470 s** | IONQ 2.814 | 0 | RIVN 4.399 |
| median / total | 0 / 11.87 s | 0 / 8.36 | 1.159 / 13.63 s | 0.534 / 9.31 | 0 / 0 | 0.971 / 7.89 |
| 2. Leftovers when the wait ended | DVN 1 of 5, INTC 1 of 4 | none | WULF 5 of 23 | none | none | U 1 of 4, RIVN 2 of 19 |
| 3. Market sales below the stop | none | none | none | none | none | none |
| 4. Time to last sale | 7.177 s | 5.493 | 6.793 s | 4.734 | 1.273 s | 6.273 |
| 5. Time to confirmed flat | 7.442 s | 8.393 | 6.913 s | 6.138 | 1.853 s | 12.681 |

- The two market sales were above their stops: DVN 1 share at 43.88 (stop 43.45), WULF 5 shares at 10.69 (stop 10.61). The backup path cost no money.
- Lines 4 and 5 start on the worker's clock. Line 4 ends on Alpaca's, and the gap between the clocks is not measured.
- Line 5 uses the `closeout_result` row at 10:30 and 12:30, because the sale's own row there said "not flat" while the last market sale was still filling. At 2:45 it uses the sale's own flat row.
- The 2:45 close-out had only two positions, FISV and OKTA, each sold in one piece. Its speed does not show an improvement.
- Every move was accepted (32 of 32). No sale waited in the stack's own queue.

### Positions still filling when the 3 second fill wait ended

Seconds after the close-out's due time.

| | DVN (10:30) | INTC (10:30) | WULF (12:30) | U (Mon 2:45) | RIVN (Mon 2:45) |
|---|---|---|---|---|---|
| Fill wait ended | 3.985 | 3.985 | 3.753 | 4.155 | 4.155 |
| Shares left then | 1 of 5 | 1 of 4 | 5 of 23 | 1 of 4 | 2 of 19 |
| Last piece sold by the move | 3.440 | 4.263 | 3.126 | 4.431 | 6.273 |
| Backup path ran | yes | yes | yes | yes | yes |
| Its cancel went out | 4.225 | 4.225 | 3.991 | 5.773 | 5.773 |
| Alpaca cancelled the move | 4.502 | no, already sold | 4.034 | no, already sold | no, already sold |
| Did the cancel stop a sale still filling? | **Yes**, 1 share left | No | **Yes**, 5 shares left | No | No |
| Last share sold | 7.177, market sale | 4.263, by the move | 6.793, market sale | 4.431, by the move | 6.273, by the move |

"Yes" means the cancel ended a partly sold order. Whether another piece was about to sell cannot be known. DVN's last piece was 0.79 s before the cancel went out and WULF's 0.87 s. Earlier gaps between their pieces ran 0.2 to 1.1 s.

**Where the time went**

| | DVN | WULF |
|---|---|---|
| Rest of the designed fill wait after the first piece | 1.86 s | 2.43 s |
| Alpaca answering the cancel, the checks and the sale request | about 1.03 s | about 1.17 s |
| The stack's own pause between two looks | about 0.50 s | about 0.50 s |
| Alpaca filling the market sale | 1.67 s | 1.37 s |
| Total | 5.05 s | 5.47 s |

**Why now (inferred, not proven).** The fill wait's code is identical in v80 and v82. What changed today is Alpaca's speed:
- It answered each move in about 0.07 s, against 0.3 to 0.6 s on the earlier days.
- All moves therefore went out sooner, and the 3 seconds, counted from the last one, ended sooner. At 10:30 the last move went out at 0.99 s today and at 3.50 s on Monday, so the wait could run to 3.99 s today and to about 6.50 s on Monday (it ended at 5.53 s then, because everything had sold).
- The cancel then followed 0.24 s after the wait ended, against 1.62 s on Monday at 2:45. On Monday, Alpaca's slow answers gave RIVN and U the extra time to finish.

So faster answers leave a slow-filling position less time. This explains today's three cases, not Monday's two, when Alpaca was slow. Since 2026-12-14 the backup path was started for 34 positions; 25 finished selling by themselves around the time of the cancel, and 9 needed a further sale.

### Entries, fills and results

| | Session 1 | Session 2 | Session 3 | Day | Monday |
|---|---|---|---|---|---|
| Names qualified / listed | 81 / 30 | 10 / 10 | 3 / 3 | | 99 / 30, then 10, then 7 |
| Entries sent / filled | 48 / 47 | 17 / 17 | 3 / 3 | **68 / 67** | 56 / 55 |
| Sold by a stop | 27 | 7 | 1 | 35 | |
| Sold at the close-out | 20 | 10 | 2 | 32 | 36 |
| Result, dollars | -27.31 | -7.48 | -1.34 | **-36.13** | +5.61 |

- Equity went from 15,303.12 to 15,266.99, which matches the fills to the cent. That is about 7 percent of the 500 dollar loss stop.
- The strategy is a deliberately meaningless placeholder, so the loss says nothing about the stack.
- Session 3 had 3 names because only 3 qualified (288 were not up enough, 9 had no trade in the window). MP sold at its stop, -2.20. FISV made +0.48 and OKTA +0.38 at the close-out.
- One entry did not fill: MSTR at 9:00:16, cancelled at its 5 second limit. One was partly filled: RBLX, below.
- The 9:00 minute had 11 entries, the shortest gap 3.29 s (Monday 12, 3.33 s).
- Raised stops: 63 raises, all in force (Monday 74). 13 raised stops sold their whole position correctly, 0 failed (Monday 12 and 0).
- No fill took over 10 s from first to last piece (longest 3.8 s).

### Option Q (a capped entry partly bought at its 5 second limit)

One case, as on Monday.

| | RBLX, today 9:00 | NKE, Monday 9:01 |
|---|---|---|
| Bought | 2 of 3 | 5 of 7 |
| Time without a stop (decides the 5 second rule) | **1.49 s** | 4.57 s |
| of which Alpaca's answers | about 1.33 s | about 4.12 s |
| From the first bought share (never fails a day by itself) | 2.65 s | 8.30 s |

- Alpaca's part is the order lookup (0.15 s), the sale's reads (0.79 s), the last safety check's reads (0.31 s) and placing the exit pair (0.08 s). Monday's quoted 2.57 s covered only the sale's reads; the table counts all four for both days.
- The pair was accepted at the entry's own prices. Its stop sold both shares at 10:14 (78.29 and 78.28, against a 78.29 stop).

### Was the new v82 code used?

| Question | Answer |
|---|---|
| Outage fix's four rows (`pause_not_saved`, `closeout_flat_without_database`, `order_saves_failing`, `safety_work_from_memory_failed`) | None appeared. The database never failed, so the fix is **not exercised**, not proven |
| Two stocks sold side by side | No case, and no sale waited for another |
| P1 (the second try for a failed list read) | Not used. All reads worked: 101 of 101, 39 of 39, 39 of 39 |
| Entry refused for a pause after `go` | None. The last pause refusals came at 10:40:06 and 12:41:21, before each `go` took effect (10:40:12 and 12:41:27) |
| Entry refused by the clock block after `go` | None |

First entries after `go`: 10:40:14.9 and 12:41:44.3. Michael's `Go` at 12:41:06 went to `trading`, where commands are not read; the one at 12:41:24 in `commands` worked.

### The "137" question

**Plain answer: today's figure was 154, so Monday's predicted range (130 to 140) was wrong. The explanation behind it still stands, and is now stronger. The 198 that would have disproved it did not appear.**

- **Measured.** The first stored row today (8:30:02 AM) shows 154 for the day and 138 for the minute, with no restart since Thursday.
- **What 138 is.** The low point of Monday evening's own summary, which sends about 90 requests in a burst. The day's figure still read 181 when that summary began and never went below 154 after it was cleared, so 138 can only have happened during the summary.
- **What 154 is.** The first answer from Alpaca after the summary cleared the day's figure. By then Alpaca's allowance had refilled for a few seconds (3.3 requests a second). The figure keeps the lowest value, so 154 then stood all of Tuesday.
- **Why not 130 to 140.** Monday's prediction assumed the next request comes almost at once. The worker asks about every 5 seconds, so the wait can be 0 to 5 s, which adds 0 to 17. Working out that wait from each evening's stored times gives a good match on all five such mornings:

| Summary of | Refill expected | Difference seen next morning |
|---|---|---|
| Fri 2026-12-04 | 3.5 | 3 (130 and 127) |
| Fri 2026-12-18 | 6.1 | 8 (138 and 130) |
| Tue 2026-12-22 | 5.4 | 5 (137 and 132) |
| Wed 2026-12-23 | 5.5 | 4 (137 and 133) |
| Mon 2026-12-28 | 15.5 | 16 (154 and 138) |

- **Still inferred.** No row stores the moment 154 was seen. The evidence is strong, not direct.
- **Next test, Wednesday's first row, if there is no restart:** the day's figure should be about 8 or 9 above the minute's, whatever the minute's figure is. About 198 would disprove it.
- **What today's summary printed:** "lowest budget 154 of 200". That is Monday evening's leftover, not today's trading. **The true lowest in trading today was 157**, in the 10:30 close-out minute.

### v82's two days against v80's three

| | v80 Tue 22 | v80 Wed 23 | v80 Thu 24 (half day) | v82 Mon 28 | v82 Tue 29 |
|---|---|---|---|---|---|
| Entries | 70 | 82 | 30 | 56 | 68 |
| Result, dollars | -18.10 | -8.50 | +29.83 | +5.61 | -36.13 |
| Lowest requests left in trading | 186 | 175 | 182 | 181 | **157** |
| Busiest minute, requests | 101 | 94 | 99 | 89 | **118** |
| Rate-limit errors | 0 | 0 | 0 | 0 | 0 |
| Typical time to accept an order | 242 ms | 245 | 311 | 343 | **217** |
| Slow order checks (longest) | 48 (9.9 s) | 44 (8.7) | 34 (9.7) | 48 (6.5) | **1 (3.3)** |
| Worst time without a stop at a close-out | 2.56 s | 2.14 | 1.70 | 4.40 | **5.47** |
| Positions sent to the backup path | 0 | 0 | 0 | 2 | 3 |

**Is anything getting worse? One thing looks worse: slow-filling positions at the close-outs.** The backup path was started for 5 of 68 positions on v82's two days, and for none of 116 on v80's three. The worst time without a stop rose with it.
- The fill wait, its length and the move code are the same in both releases. **One setting did change: v80's last close-out ran at 2:30, v82's runs at 2:45.**
- Since 2026-12-14, 5 of 6 close-outs at 2:45 used the backup path (today's, with two positions, did not) and 0 of 3 at 2:30. A move typically took 2.8 to 3.8 s to fill at 2:45 on those five days, against 1.6 to 2.4 s at 2:30.
- So Monday's two cases fit the return to 2:45, and today's three (at 10:30 and 12:30) fit Alpaca's faster answers. Both readings are inferred from small samples.
- It is not new either. Before v80, on 2026-12-14 to 2026-12-21, most close-outs sent positions to the backup path.
- Two days are too few to call it a trend. It needs watching.

The low of 157 and the 118 requests come from the 10:30 close-out. The backup path added requests, and faster answers packed them into fewer seconds. It is the lowest in trading since 2026-12-08 (152), still far above the reserve.

One more to watch: lowest free memory was 247 MB today against 272 on Monday, with no restart between. Two readings are not a trend.

**Better today, but not because of v82:** order acceptance and slow checks. Alpaca's list of open orders came back in 0.08 s against about 0.2 s on every day since 2026-12-21, Monday included, and Monday ran the same release.

### Other counts the daily brief asks for

| | Session 1 | Session 2 | Session 3 |
|---|---|---|---|
| Raises held back by the trail's own request limit | 0 | 0 | 0 |
| Raises held back: last trade too old | 2,300 | 1,273 | 370 |
| Raises held back: another raise under way | 42 | 7 | 0 |
| Slow order checks | 0 | 0 | 1 (3.3 s, 2:15:12 PM) |
| Order lookups (none retried, none unknown) | 1,879 | 1,300 | 365 |

- One raise was dropped because the price or position had changed (AKAM). K7 cases: 0. Quick sales refused as too large: 0.
- Position-limit refusals ran from 9:01:37 to 10:30:37, with at most 20 held.
- No entry filled after a close-out began, and no share was bought or sold after any flat record.
- **What the pause lists' names did next (records only, mean change after 60 and 90 minutes):** first pause +0.48 and +0.27 percent (11 names), second pause -0.70 and -0.30 percent (6 names). These use the comparison's own later prices, so the names differ slightly from the live lists.

### Errors, records and machine

- **The two error rows were both failed reads of Discord's commands:** 7:07:02 AM (Discord answered 503, "unavailable") and 8:48:01 AM (no answer in time). Each was a single miss, and no command was sent near either. v80's days had 12.
- One warning, at 8:25:03, is the order stream signing in. It is normal.
- **Nothing failed quietly that I could find.** All 68 entries match Alpaca, no order is unfinished, and shares bought equal shares sold (460 each). There are no positions.
- **Refused entries: 6,298** (Monday 6,744): already holding the stock 3,729, list not built yet 1,263, position limit reached 796, first minutes of the session 211, first pause 128, too close to the close 103, second pause 45, spacing 22, entry still working 1.
- **Fees:** Monday's actual charge was 0.25 dollars, equal to the estimate. Today's estimate is 0.31, not charged yet.
- **Peak exposure:** the summary says 4,698 dollars; my own count of shares held, at cost, peaks at 4,044. I did not trace the difference.
- **The summary's profit and equity match the account.** One wording point: "22 won, 46 lost, 1 broke even" counts 69 closing sales, not 67 positions, because DVN and WULF each sold in two orders. By position it is 22, 44 and 1.
- **Machine:** processor at most 2.6 percent, no slowdown by Fly, lowest free memory 247 MB (Monday 272).
- **Healthchecks:** up, no interruption today. Discord: 1 alert (RBLX), none mentioning Michael.
- **Opening-price comparison (records only):** all 300 found, 156 differ, 0.018 percent at the median. One listed name would change (SMCI in, WMT out).

### Wednesday 2026-12-30: what Michael has to send tonight

**Nothing is approved yet.** The stored row was read at 4:33 PM: status pending, nothing decided, no bracket, pair, capped or trail setting. The suggested figures are the same as today's (250, 500, 100, cap 1), but a suggestion is not an approval.

To run the same setup, send these in `commands` before 8:25 AM Wednesday:

```
approve
bracket stop 1% take 2%
pair on
capped on
trail on uncapped
```

With no approval by the open there is no trading. With only `approve`, the day runs on the default bracket with pairs, capped entries and the trail off. Friday 2027-01-01 has no session.

### Proposals (none built)

1. **The fill wait (updates Monday's proposal 3, "watch, no change").** There is new evidence: three more cases, two over 5 s. **I still recommend no change now:** no money was lost, and two days are few. Count it at every close-out this week. If it continues, the option to test is: a move that sold a piece within the last second gets up to 1 more second before the cancel. The cost is a longer wait for a position that has truly stopped filling. This is money code: group 1, and only with Michael's yes.
2. **The summary's "lowest budget" (repeats Monday's proposal 1, now stronger).** Print the lowest of that day's session. Today's line showed Monday evening's leftover. Group 2. Recommended.
3. **New: the summary's "Closed trades" line.** Count positions, or call them "closing sales". Group 2, wording only. Optional.

Monday's "and N for other reasons" proposal applies again: today's summary lists reasons for 6,127 of its 6,298 refusals, so 171 are not explained there. Monday's others (the stored `emergency_closeout` row, the part-fill and pause wordings) are unchanged by today.

**Needs Michael's decision:** Wednesday's five lines, and proposals 1 to 3 together with Monday's.

### Method, gaps, refusals and slips

- **Method.** Fresh reads after the close: the stack's database (read only), Alpaca's orders through the kept script (complete, 303 rows), its fills (230), account and fees, Discord, Healthchecks, Fly's releases, log lines and machine figures. Monday's scripts were copied and re-dated. The two times over 5 s agree between Alpaca's fills and the worker's own `withoutStopMs` (5,052 and 5,470).
- **A fault in the copied script, corrected here.** Its close-out line leaves out shares sold by the backup path, and showed DVN as 1.3 s and WULF as 1.8 s. Later reviews should not reuse that line. Monday's figures are not affected: no share was sold by the backup path that day.
- **Not obtained:**
  - the gap between the worker's and Alpaca's clocks;
  - the moment the 154 was seen;
  - whether DVN and WULF would have finished by themselves;
  - today's actual fee, which posts later;
  - lowest requests left between 2:59 PM and the summary, as no row is stored then.
- **Not compared with the 10:30 and 12:30 reviews.** The per-session figures here are my own.
- **Guard refusals:** none.
- **Slips:** many long reads and searches used plain commands without the time-limit script; one folder listing showed the name, not the contents, of the other analyst's folder; three small scripts first stopped on an error and were fixed (an unfilled entry, a module path, a search pattern). No project file, setting or order was touched.

(End of the analyst's report.)

## (copy from archive 37) Michael's instructions for Tuesday's reviews (Tuesday 2026-12-29, after the close), saved verbatim

> Tuesday 2026-12-29, after the close. Paper trading only. Live is v82. All three sessions traded today, but no waits were set, so none of today's reviews has been done. No waits are needed now.
> If this is a new session, first read CLAUDE.md, PROJECT_STATE.md's resume note, builds/c2-decisions-index.md, and in builds/build-c2-log.md the last handoff and everything after it (Monday's three reviews). Before the reviews, read the full decisions entries for "reviews".
> 1. Confirm from the stored records that both pauses and the 2:45 close-out finished flat and that the 3:05 PM summary was stored. If anything shows a position or an open order still held, stop and tell me at once.
> 2. Run today's three reviews, in this order: 10:30 (session 1 and its close-out), per builds/midday-review-brief.md; 12:30 (session 2 and its close-out), same brief; End of day (session 3, the 2:45 close-out and the whole day), per builds/daily-review-brief.md
> 3. In each review, also report: The close-out's time without a stop (worst and median), leftovers, market sales below the stop, time to last sale and time to confirmed flat, beside Monday's. Every position still filling when the 3-second fill wait ended: the stock, shares left, when its last share sold, whether the backup path ran, when its cancel went out, and whether that cancel stopped a sale that was still filling. Every option Q case, with its time without a stop and how much of that was Alpaca's answers (Monday: NKE, 4.57 s). Whether the outage fix's four rows appeared, whether two stocks sold side by side, whether P1 was used, and whether any entry was refused for a pause or by the clock block after `go`. Names qualified and listed, and entries sent.
> 4. In the end-of-day review, also: Settle the "137" question: give today's first stored "lowest" figure (about 130 to 140 supports Monday's explanation, near 198 without a restart disproves it) and what today's summary printed. Compare v82's two days with v80's days, and say plainly whether anything is getting worse.
> 5. Log each review, then commit and push (fetch first). Send me one message: a verdict line for each review, one table of the three close-outs beside Monday's, anything that needs my decision, and your proposals.
> 6. After that message is sent, do the archiving split of the C2 log and PROJECT_STATE.md that is still open from Monday, and push it. Then wait for my reply. I have decisions on Monday's proposals to send together with anything from today.
> Reviews are read only. Don't build, deploy, restart the worker or change any setting. Proposals only.

**Builder's reading (not Michael's words):** one day's work, no new standing decision, so nothing is added to the decisions file. Items 1 to 5 are done; item 6 is the split made right after this entry. (Line breaks inside the items are the builder's; the words are Michael's.)

## (copy from archive 37) Handoff for the next session (written 4:38 PM CT Tuesday 2026-12-29, by `date` 17:38 Eastern)

It replaces the handoff of 2:04 PM CT Thursday 2026-12-24. Paper trading only; research input for a human decision, never an instruction to act.

**1. Next: Michael's reply.** Michael said they have decisions on Monday's proposals to send together with anything from today. Build nothing before it.

**2. WEDNESDAY 2026-12-30'S THREE WAITS: NOT SET.** Michael was asked whether to set them. A regular day (8:30 AM to 3:00 PM CT, close-out 2:45 PM). If Michael says yes, copy `builds/session-tools/phase-wait.mjs` into the session's own scratch folder, then start each as its own background command, no trailing `&`, with that folder's full path in place of SCRATCH (times are UTC):
- `node SCRATCH/phase-wait.mjs wed-midday 2026-12-30 midday 2026-12-30T16:30:30Z 30 300 2026-12-30T19:30:00Z 2026-12-30T19:32:00Z` (first look 10:30:30 AM CT);
- `node SCRATCH/phase-wait.mjs wed-midday2 2026-12-30 midday2 2026-12-30T18:30:30Z 30 300 2026-12-30T20:30:00Z 2026-12-30T20:32:00Z` (first look 12:30:30 PM CT);
- `node SCRATCH/phase-wait.mjs wed-eod 2026-12-30 summary 2026-12-30T21:05:30Z 30 300 2026-12-31T03:00:00Z 2026-12-31T03:02:00Z` (first look 3:05:30 PM CT).

**3. Wednesday is not approved** (stored row read at 4:37 PM CT: pending, nothing decided). For the same setup Michael sends, in `commands` before 8:25 AM CT: `approve`, `bracket stop 1% take 2%`, `pair on`, `capped on`, `trail on uncapped`. Friday 2027-01-01 has no session.

**4. Live: v82** (`ea2b5ae`), two days traded, the pass rule held on both. Flat after Tuesday's close: no positions, no open orders (Alpaca, 4:23 PM CT). Rollback goes to `rollback-v81`, then `rollback-v79`. In market hours any deploy or rollback needs Michael's written yes. Nothing waits to be merged or deployed.

**5. Waiting for Michael, nothing built:**
- **The fill wait at a close-out** (money code, group 1). On Tuesday the backup cancel stopped two sales still filling (DVN 5.05 s and WULF 5.47 s without a stop). The builder recommends no change yet: count it through Thursday's close, then decide. The option: up to 2 s more for a sale that sold a piece in the last 1.6 s.
- **The daily summary** (group 2): the lowest budget from that day's trading only (recommended; Tuesday's line printed 154, Monday evening's leftover, against a true 157); how many refusals had other reasons (optional); "Closed trades" counted by position (optional).
- **Earlier, group 2:** store the `emergency_closeout` row; "(by 1:30 PM CT)" in the pause's "Next" line; the headline-then-detail layout for the part-fill alert; Thursday 2026-12-24's half-day proposals (a line when the resume window ends; the summary saying when no entries were left after a `go`; pricing shadow outcomes on half days); the seven notes of the runbook's round 3.
- **Michael's own steps:** sending the questions to Alpaca and Anthropic (`builds/questions-to-alpaca-and-anthropic.md`). Test B is on hold until Alpaca answers.

**6. For the next reviews:** count every position still filling when the 3-second wait ends, and whether the cancel stopped it. Do not reuse the close-out line of Monday's `analyze.mjs`: it leaves out shares sold by the backup path. The "137" test: with no restart, Wednesday's first row should show the day's figure about 8 or 9 above the minute's; about 198 would disprove the explanation.

**7. Guard refusals:** none on Monday or Tuesday. **Slips:** short reads without the time-limit script; the analysts' slips are in their reports.

**8. Disk and processes:** 72 GB free. No worktree, clone or process of this session is left.

## New session: Michael's instructions (Tuesday 2026-12-29, evening; received about 5:23 PM CT by `date` 18:23 Eastern), saved verbatim

> New session, Tuesday 2026-12-29, evening. Paper trading only. Live is v82. The market is closed, and Wednesday's limits and settings have been sent in Discord.
>
> Read CLAUDE.md, PROJECT_STATE.md's resume note, builds/c2-decisions-index.md, and in builds/build-c2-log.md the last handoff and Tuesday's end-of-day review. Before building, reviewing or deploying, read the full decisions entries for the areas the work touches. Save this message word for word and record its decisions in the decisions file.
>
> 1. Build one batch on its own branch: group 2, records and wording only, no change to trading behavior.
> a. The daily summary's "lowest budget" shows the lowest figure from that day's trading session only, never a leftover from the previous evening's summary. It must stay correct if the worker restarts during the day.
> b. After the listed refusal reasons, the summary gives the number refused for other reasons, so the counts add up to the total.
> c. The summary's "Closed trades" line counts positions, not closing sales.
> d. The emergency close-out's record (emergency_closeout) is stored in the database.
> e. The part-fill alert has a bold headline with the detail below it in normal text, its content unchanged. The pause summary's "Next" line includes "(by 1:30 PM CT)", or the correct deadline if the day's differs.
> Up to three review rounds, stopping at a pass. The reviewer confirms that nothing in trading, orders or protection changes.
>
> 2. Deploy the batch if it passes: merge, run the full suite, push, then deploy through the off-hours checker from a clean copy before 8:00 AM CT Wednesday. First create the rollback-v82 marker at v82's deployed commit; it becomes the first rollback target. Check that Wednesday's stored limits and settings are the same before and after the deploy, and that the start row matches v82's settings. If the batch doesn't pass in time, don't deploy; v82 stays live.
>
> 3. While the reviews run, prepare a read-only proposal on the close-out's 3-second fill wait. Don't build it. Replay every close-out since 2026-12-14 from the stored rows and Alpaca's order history, including the 34 positions where the backup path started. Compare:
> - today's rule
> - the mid-day review's option: a sale that sold a piece in the last 1.6 s gets up to 2 more seconds in total before the cancel
> - the end-of-day review's option: a piece in the last 1 s, up to 1 more second
> - any simpler or better option you find
> For each, report:
> - how many sales our cancel would still cut off
> - worst and median time without a stop, time to last sale and time to confirmed flat
> - how many stuck sales would wait longer, and by how much
> - the effect on other positions waiting in the same close-out
> List the 9 positions that needed another sale one by one. Where it can't be known whether a sale would have finished, give the best and worst case, and mark what is measured and what is a guess. Also say which other sales use the same wait (flatten, the loss stop, the carried-position sale, the emergency close-out) and whether they should change, what limits the wait, the rough size of the build, and your recommendation. It is money code (group 1), so I decide before anything is built.
>
> 4. Close the "137" question. No further test is needed.
>
> 5. Wrap up for a restart: log, update the handoff and PROJECT_STATE.md, push (fetch first), disk hygiene, and stop every process you started. Don't start Wednesday's waits. Put their three exact commands at the top of the handoff (2026-12-30, a regular day), to be started before 10:25 AM CT by the next session. Note there that the close-out line in the copied review script leaves out shares sold by the backup path, so it must not be reused.
>
> Then send me one message: the deploy result with the release number, the replay's results in one table with your recommendation, anything that needs my decision, and "safe to clear".

**Builder's reading (not Michael's words):** the decisions are entry 243 of the decisions file. Items 1 and 2 answer the open group 2 proposals of the 4:38 PM CT handoff; item 3 asks for a proposal only, nothing is built from it before Michael decides; item 4 closes the "137" question; item 5 is one-time. The marker `rollback-v82` will point at `ea2b5ae`, v82's deployed commit.

## The summary batch (entry 243, item 1): group 2 PASS in round 1, merged (written 5:50 PM CT Tuesday 2026-12-29, from the clock)

Paper trading only; research input for a human decision, never an instruction to act.

- **Built** on `summary-batch-2026-12-29` (`a98d998`), records and wording only: (a) the summary's "lowest budget in the session", kept apart from the worker's running figure and saved under `session_low:<date>`, so a restart does not lose it (a figure not yet saved is lost); (b) "other reasons: N" after the listed refusals; (c) "Closed trades" counts positions; (d) `emergency_closeout` is stored, tried at most 12 times, 30 s doubling to 5 minutes; (e) the part-fill alert's bold headline, and the deadline in the pause summary's "Next" line.
- **Checked on Tuesday's real data:** 67 positions (22 won, 44 lost, 1 even), profit unchanged, 6,298 refusals of which 171 for other reasons.
- **Review, round 1 (`build-reviewer`, on `a98d998` against `ae7f374`): PASS, no blocking finding.** No trading rule changes: entry admission, the request budget, sells, stops, close-outs, limits, arming and the stop flag are untouched, and no Alpaca request is added. 3,505 of 3,505 in its own run; 19 deliberate breaks, 17 caught at once.
- **Indirect effects it named, all bounded and none awaited:** a failed or slow save of the session figure counts as database trouble, like any other timed database call, so safety work already due may start from memory, or the missing-exit check may keep watching; the retried `emergency_closeout` rows can hold one database connection each during an outage.
- **Its notes, applied after the pass (`5ec568f`, a test and two briefs, no source change):** a test for a worker started more than 10 minutes after the close with the summary not posted (it fails without the code it guards); both review briefs now say what `lowestBudget` holds, that closed trades are positions, and how to count `emergency_closeout` rows. Not changed: if a write lands but its answer is lost, that row can be stored twice (same `date`, `try` and `loggedAt`).
- **Merged** into `main` at `d2a665c`; type check clean, full suite 3,506 of 3,506.

## The next release is live: v83 (written 5:50 PM CT Tuesday 2026-12-29, from the clock)

- **Deployed as v83** (entry 243, item 2): `main` at `d2a665c` (on GitHub first; "SECRET SCAN (push): clean"), exit 0 at 23:49:01.908Z (5:49 PM CT), through `offhours-deploy.mjs` (blob `4fbd02c12f64`) from a fresh clean clone, after its `--check-only` run passed: flat, no open orders, stop flag off, Wednesday approved. Image `deployment-01MB2385NPPJ8DWF7TPCXSMCZ6`; Fly shows v83 complete and the machine started.
- **`rollback-v82`** was made and pushed first, at `ea2b5ae`. **Rollback order: `rollback-v82`, then `rollback-v81`, `rollback-v79`, `rollback-v78`, `rollback-v77`, `rollback-v74`.**
- **Wednesday 2026-12-30's stored record is the same before and after** (hash `8974f8faa94f4fb3`): approved, position 250, loss 500, cap 1, trades 100; bracket 1/2, pair on, capped 0.20, trail uncapped.
- **`worker_started` (23:48:55.092Z) equals v82's settings,** all 16 compared; no `setting_invalid` row. Of the stored control values, only the Discord cursor and the start history changed, as at any start. The first read after the deploy timed out on the builder's side; the second worked.

## The fill-wait replay: a proposal, nothing built (written 5:50 PM CT Tuesday 2026-12-29, from the clock)

- Entry 243, item 3: `builds/c2-proposal-fill-wait-2026-12-29.md` (30 close-outs, 519 moves, 2026-12-14 to 2026-12-29). The replay of today's rule matches the stored record: 34 positions on the backup path, 25 finished on their own, 9 needed another sale (8 cut off by our cancel; RLAY's move got no answer).
- **Recommendation:** the mid-day review's option (a piece in the last 1.6 s, up to 2 more seconds in total), for the scheduled close-outs and the load window's only. It replaces the builder's earlier advice to count through Thursday. It needs Michael's yes, which would also cover raising the wake-up cap of entry 147 for those close-outs (600 plus 20 a move, to 1,000 plus 20).

## The "137" question: closed (Michael, entry 243, item 4)

The figure was the lowest since the previous daily summary, so an evening's leftover could stand in the next day's line. v83's summary prints the session's own figure. No further test; the one listed in the 4:38 PM CT handoff is dropped.

## Handoff for the next session (written 5:50 PM CT Tuesday 2026-12-29, by `date` 18:50 Eastern)

It replaces the handoff of 4:38 PM CT today. Paper trading only; research input for a human decision, never an instruction to act.

**1. WEDNESDAY 2026-12-30'S THREE WAITS: NOT STARTED. Start them before 10:25 AM CT Wednesday** (Michael's instruction). A regular day (8:30 AM to 3:00 PM CT, close-out 2:45 PM). Copy `builds/session-tools/phase-wait.mjs` into the session's own scratch folder, then start each as its own background command, no trailing `&`, with that folder's full path in place of SCRATCH (times are UTC):
- `node SCRATCH/phase-wait.mjs wed-midday 2026-12-30 midday 2026-12-30T16:30:30Z 30 300 2026-12-30T19:30:00Z 2026-12-30T19:32:00Z` (first look 10:30:30 AM CT; then `builds/midday-review-brief.md`);
- `node SCRATCH/phase-wait.mjs wed-midday2 2026-12-30 midday2 2026-12-30T18:30:30Z 30 300 2026-12-30T20:30:00Z 2026-12-30T20:32:00Z` (first look 12:30:30 PM CT; the same brief);
- `node SCRATCH/phase-wait.mjs wed-eod 2026-12-30 summary 2026-12-30T21:05:30Z 30 300 2026-12-31T03:00:00Z 2026-12-31T03:02:00Z` (first look 3:05:30 PM CT; then `builds/daily-review-brief.md`).

**2. Do not reuse the close-out line of the copied review script** (Monday's `analyze.mjs`): it leaves out shares sold by the backup path.

**3. Live: v83** (`main` at `d2a665c`), deployed 5:49 PM CT Tuesday; it has not traded yet. Rollback goes to `rollback-v82` (`ea2b5ae`, two days traded, the pass rule held on both), then `rollback-v81`, `rollback-v79`. In market hours any deploy or rollback needs Michael's written yes. Nothing waits to be merged or deployed.

**4. Wednesday is approved:** position 250, loss 500, cap 1, trades 100; bracket 1/2, pair on, capped 0.20, trail uncapped. Friday 2027-01-01 has no session.

**5. Waiting for Michael, nothing built:**
- **The close-out's fill wait** (money code, group 1): build the recommended option with the wake-up cap raised, or leave it at 3 s. The proposal is `builds/c2-proposal-fill-wait-2026-12-29.md`; its replay scripts were only in Tuesday evening's scratch folder.
- **Earlier, group 2:** Thursday 2026-12-24's half-day proposals (a line when the resume window ends; the summary saying when no entries were left after a `go`; pricing shadow outcomes on half days); the seven notes of the runbook's round 3.
- **Michael's own steps:** sending the questions to Alpaca and Anthropic (`builds/questions-to-alpaca-and-anthropic.md`). Test B is on hold until Alpaca answers.

**6. For Wednesday's reviews:** v83's first session. Check the summary's new lines against the rows: the session's lowest budget (saved under `session_low:2026-12-30`) against the lowest `reserveThisMinute.lowestRemaining` in the session; the refusals adding up; closed trades by position. Keep counting every position still filling when the 3-second wait ends, and whether the cancel stopped it.

**7. Guard refusals: 2,** neither worked around: a wrong path in the home folder (`/Users/mtbanta/builds/*.md`; rule b), and a background task's own output file (rule d; the builder's own scratch files were used instead). **Slips:** several compound one-line commands early in the session; one foreground `sleep 60`; the reviewer chained one `cd` command and ran a few short probes without the time-limit script.

**8. Disk and processes:** 73 GB free. This session's worktree, clone and review copy are deleted, and no process of it is left running. The logs were archived at this wrap-up (split 38 and PROJECT_STATE split 32), so the next session need not split them at its start.
