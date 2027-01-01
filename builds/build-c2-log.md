**Header of split 41, added 2027-01-01, about 12:53 AM CT, at the end of Thursday 2026-12-31's reviews (Michael's standing archiving rule; the live log holds only open work and recent entries).** This file is the running C2 log; new entries go at its end.

- **Michael's decisions in force are in `builds/c2-decisions-in-force.md`,** each once, word for word, with its date and the archive and heading it came from, followed by the superseded and the spent ones. This log carries no copies of older decisions of Michael's.
- **The archives.** The whole log as committed at `33e9b6b` is in `builds/build-c2-log-archive-41.md`, byte for byte after an index of its headings; every archive and what it holds is listed in `builds/build-c2-log-index.md`. "The C2 log" means this file and all its archives.
- **Kept here, as copies (byte for byte apart from the "(copy from archive 41) " prefix on each heading; originals stay in archive 41):** Thursday 2026-12-31's end-of-day review, the trade costs addition and the last handoff, which lists every open proposal.
- **Not kept here, in archive 41:** Wednesday evening's copies (v85), the trade costs analysis, Michael's instructions of 2027-01-01, and Thursday's 10:30 and 12:30 reviews.

## (copy from archive 41) Thursday 2026-12-31 end-of-day review, v85's first day (written about 12:50 AM CT Friday 2027-01-01, by `date` 1:47 Eastern)

Same method and limits. This covers session 3, the 2:45 close-out and the whole day.

### Verdict: PASS for the whole day. The 2:45 close-out tested the extra time for the first time, and it worked.

| The pass rule | Thu 31 (v85, 500) | Wed 30 (v84) | Tue 29 (v82) | Mon 28 (v82) |
|---|---|---|---|---|
| Highest accepted orders, clock minute / 60 s (limit 100) | 8 / **9** | 12 / 16 | 11 / 17 | 12 / 18 |
| Rate-limit errors | **0** | 0 | 0 | 0 |
| Lowest requests remaining (reserve 80) | **169** | 163 | 157 (138 in a stored minute row) | 181 |
| Safety sale delayed by the stack over 5 s | none | none | none | none |
| Close-outs flat | all three | all three | all | all |

### A. The 2:45 close-out

**Not directly comparable:** Wednesday held nothing at 2:45, and its size was 250 dollars.

| | Thu 31 (500) | Wed 30 (250) |
|---|---|---|
| Positions / shares | 14 / 50 | 0 / 0 |
| 1. Without a stop: worst / median / total | **MP 1.722 s / 0 / 4.47** | does not apply |
| 2. Leftovers | **none** | does not apply |
| 3. Market sales below the stop | **none** | does not apply |
| 4. Time to last sale | **4.168 s (MP)** | does not apply |
| 5. Time to confirmed flat | **4.691 s** | 0.42 |
| Moves sent / refused / on the backup path | 14 / 0 / 0 | 0 |

TER was 1.447 s without a stop, NTAP 0.662, P 0.639; the other 10, 0 s. Fill time 0.88 s fastest, 1.60 median, 3.47 slowest.

| Sent | Stock | Shares | Old take-profit | Limit | Stop | Bid | Quote age ms | Price basis | Fill time ms | Pieces | Average fill |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 0.553 | CIEN | 1 | 303.91 | 252.81 | 252.79 | 238.81 | 124 | trade | 991 | 1 | 253.88 |
| 0.552 | ALAB | 2 | 228.07 | 190.84 | 190.82 | 182.97 | 97 | trade | 1258 | 1 | 191.47 |
| 0.553 | CBRS | 4 | 130.81 | 108.91 | 108.89 | 109.73 | 2351 | fresh bid | 881 | 1 | 109.73 |
| 0.553 | COHR | 2 | 286.67 | 238.64 | 238.62 | 226.99 | 445 | trade | 1029 | 1 | 239.73 |
| 0.626 | CRDO | 5 | 103.76 | 86.81 | 86.79 | 86.43 | 97 | under floor | 1613 | 1 | 87.35 |
| 0.627 | DELL | 1 | 426.31 | 354.72 | 354.7 | 356.46 | 455 | fresh bid | 1486 | 1 | 356.71 |
| 0.628 | FLEX | 5 | 102.55 | 85.44 | 85.42 | 85.9 | 111 | fresh bid | 1523 | 1 | 86.09 |
| 0.647 | INTC | 9 | 65.96 | 54.86 | 54.84 | 55.18 | 64 | fresh bid | 1907 | 1 | 55.18 |
| 0.695 | MP | 11 | 50.62 | 42.29 | 42.27 | 42.34 | 146 | fresh bid | 3473 | 3 | 42.335455 |
| 0.704 | MRNA | 1 | 300.12 | 252.17 | 252.15 | 242.2 | 538 | under floor | 1577 | 1 | 254.31 |
| 0.717 | MTSI | 2 | 268.72 | 223.01 | 222.99 | 213.57 | 506 | under floor | 1848 | 1 | 224.18 |
| 0.777 | NTAP | 2 | 241.12 | 200.22 | 200.2 | 196 | 11328 | stale quote | 2350 | 2 | 201.67 |
| 0.787 | P | 3 | 162.67 | 135.51 | 135.49 | 128.77 | 158 | under floor | 2620 | 2 | 136.41 |
| 0.792 | TER | 2 | 255.61 | 212.28 | 212.26 | 212 | 485 | trade | 2819 | 2 | 214.285 |

### B. The fill wait's extra time: used once, by MP, and it worked as designed

- **Used for 0.411 s, by MP alone.** When the 3 seconds ended, 9 of its 11 shares had sold, the latest at 3.792 s. The last 2 sold at 4.168 s, and the wait ended "all sold".
- **Our cancel stopped nothing,** because none was sent. Nothing stalled.
- **What it saved (inferred):** before v84 the stack would have cancelled there and sold the 2 shares at market.
- This is its second live use (IONQ on Wednesday, 0.453 s) and the first at 2:45. The longest gap between two pieces was 1.448 s (TER), inside the 1.6 s allowed. That margin is small: a slower gap would end the extra time early.

### C. Session 3 and the whole day

| | Session 1 | Session 2 | Session 3 | Day | Wednesday |
|---|---|---|---|---|---|
| Qualified / listed | 23 / 23 | 2 / 2 | 15 / 15 | | 55/30, 26/26, no list |
| Entries sent / filled | 46 / 44 | 3 / 3 | 15 / 15 | **64 / 62** | 63 / 63 |
| Sold by a stop | 28 | 1 | 1 | 30 | 27 |
| Sold at a close-out | 16 | 2 | 14 | 32 | 36 |
| Won / lost | 3 / 41 | 0 / 3 | 14 / 1 | **17 / 45** | 19 / 44 |
| Result before fees, dollars | -137.21 | -9.63 | +27.88 | **-118.96** | -23.13 |

**The 500-dollar items**

| | Session 1 | Session 2 | Session 3 | Day |
|---|---|---|---|---|
| Shares a position: median (smallest to largest) | 2 (1 to 34) | 46 (15 to 47) | 2 (1 to 11) | 2 (1 to 47) |
| Positions of one share | 14 of 44 | 0 of 3 | 3 of 15 | **17 of 62** |
| Entries filled in pieces | 21 | 2 | 8 | **31 of 62** |
| Sales filled in pieces | 20 | 3 | 5 | **28 of 62** |
| Most money in positions, at cost | 8,467.69 | 987.74 | 6,087.43 | **8,467.69** |

Wednesday's most at cost was 4,000 dollars. Nothing was borrowed.

- **Option Q:** no case all day. **Outage fix's four rows:** 0. **Side by side:** no. **P1:** not used. **Blocked sales, late notices, failed sales, lost exits:** 0.
- **Raises:** 50 in force over the day, 0 refused, 0 unclear, 2 dropped (ANT, MRNA). **Held back by the trail's own request limit: 9 (0, 0 and 9 by session);** see part D.
- **Raised stops that sold (K1):** 9 of 9 clean. **Stops that sold below their price:** 19 of 30, 4.46 dollars in all, the largest DDOG 0.46.
- **Refused in session 3:** already holding 861, too close to the close 735, the second pause 270.

### D. One finding: the trail had almost no room to raise a stop in the last minutes before 2:45

- **What happened:** once a stop has been raised, Alpaca's order list hides it, so the stack keeps asking for it by its id. Those checks share the trail's own limit of 36 requests a minute and go first, by Michael's rule of 2026-11-30. With 14 raised stops the checks alone grew from 4 a minute at 2:24 PM to 34 at 2:38 PM. A raise needs 3, so there was almost never room for one from about 2:37 PM until the close-out, and none went in.
- **Who was affected (inferred from one-minute prices):** one stock, CBRS. Its price rose enough at 2:38 to 2:39 PM for a stop near 109.30; its stop stayed at 108.89. It is the only one of the 14 that wanted a raise then. The count of 9 is the same wish counted again and again, not 9 raises.
- **Cost: none.** CBRS kept its older stop throughout and was sold at 109.73. In a sudden fall it would have been sold about 0.4% lower than intended.
- **Not new, and not about size or v85:** this limit also held raises back on eight earlier days since 2026-12-04 (28 times on 2026-12-22). It comes from holding many winners at once for a long time.

### E. What changed at 500 dollars

| | Thursday (500) | The 250-dollar days | Reading |
|---|---|---|---|
| Entries in pieces, positions of 2 shares or more | 31 of 45, 69% | 190 of 290, 66% | no real change |
| Sales in pieces, the same | 28 of 45, 62% | 189 of 290, 65% | no real change |
| Close-out time to last sale | 11.3, 2.9, 4.2 s | 3.5 and 4.4 s (Wed) | the 11.3 is BB alone |
| Worst time without a stop at a close-out | 7.03 s | 2.61 (Wed), 5.47 (Tue), 4.40 (Mon) | the longest this week; 24 s is the longest since 12-18 |
| Positions on the backup path | 1 | 0, 3, 2 (Wed, Tue, Mon) | inside the range |
| Requests in the busiest minute | 123 | 97, 118, 89 (Wed, Tue, Mon) | slightly higher, see below |

- **The pieces:** counted over all positions the shares look higher on Thursday (50% against 39% for entries), but only because fewer positions held a single share, which cannot split.
- **The requests are not about size.** The 2:45 minute had 14 positions to sell and 31 checks of raised stops (part D). Session 3 made 889 of those checks because it held about 15 rising stocks for nearly two hours; Monday's session 3 held 7 and made 260.
- **A side effect of 500: dearer stocks.** The list's price ceiling follows the position size, so it rose from 250 to 500 dollars. **All 17 one-share positions were stocks over 250 dollars** that could not have been listed before (AMGN, DELL, FFIV, WDC and others). They cost more to trade; see the trade costs report.

### F. Is anything getting worse, and should 500 stay for Monday?

- **Nothing shows a worsening trend.** One figure was the week's worst, BB's 7.03 s. Most of it was Alpaca's, and the cause was a price one cent under the limit.
- **Yes, keep 500 for Monday (the builder's recommendation).** No rate-limit error, a wide request margin, every close-out flat, and the stack's own steps well inside 5 s. Monday gives a second day to compare.
- **The larger loss is not evidence against the size.** Doubling the position roughly doubles a loss. Thursday's price movement was also against us, -0.37% of the money traded, the worst day since 12-18.
- **The loss stop was not near:** at the lowest per-minute reading equity was about 156 dollars down, against 500.

### G. Did v85 behave differently from v84?

**No difference was seen.** Its one change was not used, because `go` came early. To test it, a first `go` must come between 12:20 and 12:29:50, which gives up session 2.

### H. The daily summary and the other records

- **The summary matches the account to the cent:** -118.96 dollars, 62 sales, 17 won, 45 lost; refusals 5,431, the same as the stored ones. It gives peak exposure as 8,463 dollars against 8,467.69 at cost.
- **Fees:** Thursday's estimate 0.55 dollars, not charged yet. Wednesday's charge was 0.27, equal to its estimate.
- **Discord:** `alerts` 0 posts, `trading` 29, `commands` 13 (4 from Michael). Nothing mentioned Michael. The 5-minute lines add up to 64 entries and 30 stops.
- **Machine:** processor at most 2.2%, no throttling, lowest free memory about 261 MB. Healthchecks up. One warning, the order updates signing in at 8:25:03, as on other days.
- **Loss-stop shadow book:** largest gap 3.57 dollars.
- **What the pause lists' names did next (records only, mean change after 60 and 90 minutes):** after 10:30, -0.24 and +0.21% (2 names); after 12:30, +0.12 and +0.36% (18 names).

### I. Monday 2027-01-04: approved, nothing missing

Read from the stored record; Discord agrees. A regular day, 8:30 to 3:00.

| Setting | Value |
|---|---|
| Borrowing cap | 1 (no borrowing) |
| Largest position | 500 dollars |
| Loss stop | 500 dollars |
| Orders a minute | 100 |
| Bracket | stop 1%, take-profit 2% |
| Exit pairs | on |
| Capped entries | on, 0.20%, cancelled after 5 s |
| Trail | on, uncapped: distance 1%, starts at +0.5%, steps of 0.25%, take-profit placed at 20% |

Limits approved 12:36:58 AM CT Friday; the settings were set at 12:39 AM. What Monday still needs from Michael is `go` in each pause.

### Proposals (none built)

1. **Keep 500 dollars for Monday.** It is already approved, so nothing needs sending.
2. **BB's case, the extra time and the three near option Q cases: no change, keep counting.**
3. **The trail's request limit (part D): count it, no change now (recommended).** Michael decided "no change to the trail itself" on 2026-12-22. Thursday's record shows that the checks alone can use nearly the whole limit; whether they did on the earlier days was not looked at. If it keeps happening, the choices are a slower check when many stops are raised, or a larger limit; both are money code and need Michael's yes and group 1.
4. **Optional, any day:** one first `go` between 12:20 and 12:29:50, to test v85's change live.

### Method, gaps and slips (all three reviews)

- **Sources:** the stored rows, Alpaca's account, orders, fills and fee amounts, Discord, Healthchecks and Fly's machine figures, all read after the day.
- **Not obtained:** Thursday's actual fee. Fly's log lines were not read.
- **Guard refusals: 1,** the builder reading its own background command's output file after the conversation was compacted (rule d). Not worked around; the command's completion notice and its data file show it finished.
- **Slips:** some early commands used `cd` with chained commands, and two used inline `awk`, against the one-plain-command rule. The trade-cost tables were first made before the read had finished and were made again afterwards.

## (copy from archive 41) Thursday added to the trade costs report (written 12:52 AM CT Friday 2027-01-01, by `date` 1:50 Eastern)

- **Round-trip cost at 500 dollars: 0.086% of the money traded (22.54 dollars on 62 trades), beside 0.073% for the eight 250-dollar days.** Thursday's fee part is estimated. It is in `builds/c2-analysis-2026-12-30-trade-costs.md`, section "Thursday 2026-12-31: 500 dollars a position", with its own tables at the end.
- **One day cannot show a difference:** the older days ran from 0.053% to 0.095%. The 17 trades in stocks over 250 dollars cost 0.117%; the other 45 cost 0.077%.
- The older days' kept data was gone, so Thursday was read alone. Every trade matched and priced; the total ties to the account to the cent. The addition had no separate review.

## (copy from archive 41) Handoff for the next session (written 12:52 AM CT Friday 2027-01-01, by `date` 1:50 Eastern)

It replaces the handoff of 6:30 PM CT Wednesday. Paper trading only; research input for a human decision, never an instruction to act.

**1. MONDAY 2027-01-04'S THREE WAITS: NOT STARTED. Start them before 10:25 AM CT Monday.** A regular day (close-out 2:45 PM). Copy `builds/session-tools/phase-wait.mjs` into the session's own scratch folder, then start each as its own background command, no trailing `&`, with that folder's full path in place of SCRATCH (times are UTC):
- `node SCRATCH/phase-wait.mjs mon-midday 2027-01-04 midday 2027-01-04T16:30:30Z 30 300 2027-01-04T19:30:00Z 2027-01-04T19:32:00Z` (then `builds/midday-review-brief.md`);
- `node SCRATCH/phase-wait.mjs mon-midday2 2027-01-04 midday2 2027-01-04T18:30:30Z 30 300 2027-01-04T20:30:00Z 2027-01-04T20:32:00Z` (the same brief);
- `node SCRATCH/phase-wait.mjs mon-eod 2027-01-04 summary 2027-01-04T21:05:30Z 30 300 2027-01-05T03:00:00Z 2027-01-05T03:02:00Z` (then `builds/daily-review-brief.md`).

**2. Monday is approved, nothing missing:** borrowing cap 1, largest position 500, loss stop 500, 100 orders a minute; bracket stop 1% take 2%, exit pairs on, capped 0.20% (5 s), trail on uncapped. Michael still sends `go` in each pause; the first works until about 12:29:50 PM CT.

**3. Live: v85** (`main` at `b68ecf4`). It traded on Thursday 2026-12-31 and all three reviews passed. Its own change, the 12:30 list with a late `go`, has not been used live yet. Rollback goes to `rollback-v84` (`3503d3b`), then `rollback-v83`, `rollback-v82`, `rollback-v81`. In market hours any deploy or rollback needs Michael's written yes. Nothing waits to be merged or deployed.

**4. For Monday's reviews:**
- The same extra items as Thursday (entries 244 and 245): the extra time at every close-out, the 500-dollar items, option Q, the 12:30 list. Monday is the second day at 500, so compare it with Thursday.
- The trail's request limit: give the checks a minute (`stopRaises.asks`) beside the raises held back. On Thursday the checks alone took up to 34 of the 36 a minute (end-of-day review, part D).
- Count stocks over 250 dollars apart; they could not be listed before 2026-12-31.
- Do not reuse the close-out line of Monday 2026-12-28's `analyze.mjs`: it leaves out shares sold by the backup path.
- Thursday's fee is estimated at 0.55 dollars; check what Alpaca charged.

**5. Waiting for Michael, nothing built:** Thursday 2026-12-24's half-day proposals and the runbook's seven notes (group 2); sending the questions to Alpaca and Anthropic (test B is on hold until Alpaca answers). New, both optional: one late first `go` to test v85's change; the trail's request limit, recommended to count only.

**6. Disk, processes, refusals:** 72 GB free. No process or wait of this session is running. Guard refusals: 1 (in the end-of-day review's gaps). Thursday's kept trade-cost data is only in this session's scratch folder.

## Addendum to Thursday 2026-12-31's reviews: two corrections and the items left out (written 12:54 AM CT Friday 2027-01-01, by `date` 1:53 Eastern)

The verdicts do not change. Measured unless marked.

**Corrections**
- **The loss stop (end-of-day review, part F).** It said equity was "about 156 dollars down" at the lowest. That figure is the lowest of each minute's highest readings, so the true low was somewhat lower. It was still far from 500.
- **Times.** The handoff and the trade costs section say 12:52 AM CT; `date` read 1:50 Eastern, which is 12:50 AM CT. Split 41 says about 12:53; it was 12:51.

**The trail's request limit (part D), one more point (inferred from the code's settings).** Each raised stop is meant to be checked every 20 seconds (entry 91). 14 of them need 42 checks a minute, more than the limit of 36. So besides holding raises back, the limit stretched the checks themselves to about 25 seconds a stop. The stops stayed in place at Alpaca throughout. It begins with about 12 raised stops held at once. The recommendation stays: count it, no change now.

**Items the brief asks for**
- **Busiest 15 minutes:** 23 entries, from 9:00:02.
- **Thursday's fee estimate, split:** SEC 0.54 and CAT 0.01 dollars.
- **Opening price (shadow record only):** the two methods differ on 171 of 300 names. At 8:45, using the first trade would qualify 18 names instead of 13 (8 in: UNH, CVS, CPRT, ACN, AMT, CME, EW, NTRA; 3 out: RBRK, ABBV, FFIV).
- **Pause reference records (names that would qualify, aggressive preset):**

| Compared with | 10:30 | Median change after 60 / 90 min | 12:30 | Median change after 60 / 90 min |
|---|---|---|---|---|
| The window's start | 2 | -0.24 / +0.21 percent | 18 | +0.09 / +0.14 |
| The day's opening price | 3 | -0.34 / -0.94 | 3 | -0.54 / -0.18 |
| The first trade | 3 | -0.34 / -0.94 | 4 | -0.12 / +0.12 |
| The previous list | 5 | -0.34 / -0.79 | 32 | +0.26 / +0.42 |
