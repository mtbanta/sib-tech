# Entry slippage on normal days: what the records show, and the options (read only, 2026-12-02 evening)

Research input for a human decision, never an instruction to act. Paper trading only. Nothing was built, changed, sent or ordered. This is a read of the stored rows, Alpaca's paper order records (GET only) and Alpaca's historical market data, by one read-only agent of the 2026-12-02 evening session (Michael's item 2 of that evening). Nothing is built until Michael chooses.

"Measured" means read from a record. "Inferred" means worked out from records. "Sample estimate" means weighted from a sample back to all entries. "Guess" means neither, and says what would measure it.

"Slip" means the fill price against the price seen, as a percent of the price seen. The price seen is the IEX print that made the signal, stored as `reference_price`. Positive slip means the fill cost more. A basis point (bp) is a hundredth of a percent.

## In short

- **The stop and take-profit come from the price seen, not the fill** (measured in code and in all 4,326 stored entries). They must: a bracket's two exits go to Alpaca inside the buy order, before any fill exists.
- **A fill that slips up widens the real stop by the slip.** JEM-64: price seen 23.82, stop 23.58 (1% below), fill 24.90. The stop sat 5.3% below the fill, and the position lost 15.70.
- **How often (measured, 12 normal days, 4,326 filled entries):** median slip +0.07%, 90th percentile +0.27%, 99th +0.88%, worst +4.53%; over 1% above: 33 entries (0.8%), 18 of them on 2026-12-02, all in one name; over 0.5% above: 125 (2.9%); over 0.5% below: 6, none below 1%.
- **The everyday slip costs far more than the tail.** The 33 fills over 1% cost 104.75 dollars more than their price seen. All entries together cost 1,427.76 more, about 9 basis points of the money traded on a typical day.
- **The cause is not a stale IEX print** (measured). Every slipped signal print was fresh (0.13 s old at the decision, median) and sat inside the consolidated best bid and offer for 122 of 125, at about the mid. Paper fills land on the consolidated ask. So a slip is about half the spread plus any market move between the signal and the fill. The spread part is the larger in 74 of 125 slipped entries, the move in 50.
- **JEM-64 was a buying sweep.** Consolidated trades ran from 22.99 to 24.89 in about 60 ms; the IEX print of 23.82 came from the middle of it.
- **The base_price refusals are mostly the same direction as the slips.** Of the 53 on normal days, 39 are on the take-profit side and 14 on the stop side. Alpaca's base price best matches the consolidated last sale without odd lots (it explains 45 of the 53).
- **Which stocks slip (hints from paper fills):** wide consolidated spreads above all; names of lower usual dollar volume having an unusually busy, wide-ranging day; the first 10 minutes after the open.
- **Recommendation (labelled, section 6):** nothing on the placeholder now. For the strategy phase, (c) a capped entry, after the slow-fill paper test. If Michael wants a guard now, (b), which costs no requests. Not (a) alone.

## 1. Signal price or fill price?

**From the code (measured):**

- `src/strategy.ts` makes each normal-day signal with `stopPrice = min(price x (1 - stop%), price - 0.02)` and `takeProfitPrice = max(price x (1 + take%), price + 0.02)`, where `price` is the IEX trade that fired the signal.
- `src/gate.ts` stores that price as `referencePrice` and sizes the order as floor(largest position / price seen), per `src/limits.ts`.
- `src/alpaca-trading.ts` (`submitEntry`) sends one order in one request: a market buy, `order_class` "bracket", with the signal's `stop_loss.stop_price` and `take_profit.limit_price`.

**From the stored rows (measured):** every filled entry's stop sits the day's percent below `reference_price`, within rounding. The fill plays no part in the legs.

| Days | Median stop distance | Take-profit |
| :--- | ---: | :--- |
| 2026-11-02 | 1.50% | none (stop only) |
| 2026-11-03 to 11-30 | 0.40% | 0.25% |
| 2026-12-01 and 12-02 | 1.00% | 2% (20% after 11:06 on 12-02, the trail) |

**Why:** the exits are part of the buy order. Alpaca holds them until the buy is completely filled. The only way to price them from the fill is to replace them after the fill (option a).

## 2. What a slip does to the stop and the take-profit

Take the stop distance s and take-profit distance t as fractions of the price seen P, and the fill f = P x (1 + slip).

- **Real stop distance below the fill** = 1 - (1 - s)/(1 + slip), about s + slip.
- **Real take-profit distance above the fill** = (1 + t)/(1 + slip) - 1, about t - slip. When the slip reaches t, the take-profit is at or below the fill.
- **Loss if the stop sells** = (f - P) x shares (the slip) + (P - stop) x shares (the intended loss) + the stop's own slippage.

**JEM-64 (measured):** 10 shares, price seen 23.82, stop 23.58, take-profit 28.58 (20%, the trail afternoon), fill 24.90 (+4.53%). The real stop distance was 5.30% instead of 1%. It sold by its stop at 23.33 for -15.70 dollars: 10.80 the slip, 2.40 the intended stop distance, 2.50 the stop's own slippage.

**Over 1% (33 entries, measured):** real stop distance from the fill median 2.04%, highest 5.30%. Of the 125 over 0.5%, 59 left by their first stop leg. They lost 321.25 dollars, against 144.10 at stops priced from the price seen (inferred: some 12-02 afternoon legs were raised stops).

**Take-profit side under the old 0.25% (measured):** 415 of 4,051 fills (10.2%) were at or above their own take-profit. For 193 the take-profit filled, but only 4 within 1 s of the entry's last piece and 16 within 3 s (median 44 s); those 193 made +277.42 against the price seen and -5.13 against the fill. The other 222 left by the stop or a close-out sale.

**The other tail, fills below the price seen (measured):** 410 entries filled below the price seen and 311 exactly at it. Only 6 were more than 0.5% below (lowest -0.98%); 5 of those 6 came in the first 7 minutes of a day, with long waits at Alpaca while the market fell. 11 entries filled at or below their own stop (9 sent 8:35:09 to 8:36:29, one at 8:40:07, one at 9:23:43); their stops sold 1.8 to 108 s after the last piece. A fill below the price seen narrows the real stop, sometimes to nothing. The 8:40 first entry (v47) removes most of these minutes (inferred).

## 3. How often, over all normal days

**Which entries were counted:** the normal days 2026-11-02, 03, 10, 13, 19, 20, 23, 24, 25, 30, 2026-12-01 and 12-02, market entries only. The load windows were left out (11-13 from 11:24 to 11:55 AM CT, 11-19 from 1:04 to 1:35 PM, 11-20 from 11:58 AM to 12:29 PM); no 1-share cheap entry remains. The entries table holds no trial, sale, pair or move ids. Alpaca's records confirm all 4,326 kept entries are market orders.

| Day | Bracket (stop / take) | Filled | Over 0.5% | Over 1% | Over 2% | Below by over 0.5% | Refused, take side | Refused, stop side | Worst | Slip cost, over 1% ($) | Slip cost, all ($) | Money traded ($) |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 11-02 | 1.5% / none | 14 | 1 | 0 | 0 | 1 | 0 | 0 | 0.75% | 0 | 28.64 | 27,356 |
| 11-03 | 0.4 / 0.25 | 91 | 6 | 0 | 0 | 0 | 5 | 2 | 0.94% | 0 | 274.11 | 146,135 |
| 11-10 | 0.4 / 0.25 | 708 | 14 | 2 | 0 | 1 | 5 | 0 | 1.03% | 9.85 | 302.26 | 332,415 |
| 11-13 | 0.4 / 0.25 | 522 | 10 | 0 | 0 | 0 | 10 | 3 | 0.94% | 0 | 106.86 | 117,075 |
| 11-19 | 0.4 / 0.25 | 343 | 1 | 0 | 0 | 0 | 2 | 0 | 0.58% | 0 | 71.07 | 74,021 |
| 11-20 | 0.4 / 0.25 | 490 | 8 | 0 | 0 | 0 | 4 | 1 | 0.66% | 0 | 102.53 | 112,216 |
| 11-23 | 0.4 / 0.25 | 212 | 5 | 0 | 0 | 1 | 0 | 0 | 0.78% | 0 | 42.89 | 46,662 |
| 11-24 | 0.4 / 0.25 | 753 | 14 | 6 | 0 | 1 | 7 | 4 | 1.76% | 15.26 | 142.98 | 155,533 |
| 11-25 | 0.4 / 0.25 | 597 | 13 | 7 | 0 | 1 | 5 | 0 | 1.59% | 18.16 | 151.83 | 127,581 |
| 11-30 | 0.4 / 0.25 | 335 | 3 | 0 | 0 | 0 | 1 | 0 | 0.94% | 0 | 32.86 | 70,123 |
| 12-01 | 1 / 2 | 72 | 3 | 0 | 0 | 0 | 0 | 0 | 0.89% | 0 | 21.77 | 16,591 |
| 12-02 | 1 / 2, then 20 | 189 | 47 | 18 | 2 | 1 | 0 | 4 | 4.53% | 61.48 | 149.96 | 42,229 |
| **All** | | **4,326** | **125 (2.9%)** | **33 (0.8%)** | **2** | **6** | **39** | **14** | | **104.75** | **1,427.76** | |

- **Distribution (measured):** median +0.069%, 90th percentile +0.27%, 95th +0.39%, 99th +0.88%, worst +4.53%. Lowest -0.98% (1st percentile -0.20%).
- **Slip cost as a share of money traded:** 9.1 to 11.9 bp on most days, 4.7 on 11-30, 18.8 on 11-03 and 35.5 on 12-02. The largest position was 2,000 dollars on 11-02 and 11-03, 500 on 11-10 and 250 from 11-13, so compare days by share, not dollars.
- **2026-12-02 (measured):** morning 112 entries, 32 over 0.5%, 11 over 1%, slip cost 87.58; afternoon 77, 15, 7, 62.38. All 18 over 1% were one name, with 42 entries in the morning and 33 in the afternoon.
- **A screen that changed with the bracket (inferred from the sample).** Under the 0.25% take-profit, Alpaca refused an entry whenever its own price was more than about the take distance above the IEX print. With a 2% or 20% take-profit that screen is gone. On 12-01 and 12-02, the old check would have refused 16 of the 44 slipped fills (over 0.5%) whose last sale is known, and 7 of the 13 over 1%. So the days before 12-01 somewhat undercount the upward tail.
- **The downward tail is cut on every day:** an entry whose Alpaca price was below its stop was refused (14). So "nothing below -1%" is partly by construction.

## 4. Cause, per slipped entry

**Method (measured):** every fill over 0.5% (125), every fill more than 0.5% below (6), a seeded random control sample of 307 matched by day, and all 53 normal-day refusals. For each: IEX trades in the 120 s before the decision, consolidated trades, and the consolidated best bid and offer at the signal print, at the decision, and at the entry's last fill (Alpaca's `filled_at`). The signal print is matched as the last IEX trade at the price seen before the decision (all 491 matched). Each slip is split into three parts using the consolidated mid (halfway between bid and offer): print minus mid, the move in the mid from the print to the fill, and fill minus mid at the fill.

| | Over 1% (33) | 0.5 to 1% (92) | Controls (307) | Below by over 0.5% (6) |
| :--- | :--- | :--- | :--- | :--- |
| Print's age at the decision, median | 0.12 s | 0.13 s | 0.13 s | 0.10 s |
| Print inside the consolidated quote | 33 of 33 | 89 (3 above the offer) | 304 (3 above) | 6 of 6 |
| Print an odd lot (under 100 shares) | 24 | 53 | 144 | 2 |
| Consolidated spread, median | 107 bp | 63 bp | 13 bp | 24 bp |
| Mean part: print minus mid | -0.05% | -0.03% | -0.03% | -0.07% |
| Mean part: market move | +0.76% | +0.30% | 0.00% | -1.05% |
| Mean part: fill minus mid (half the spread or more) | +0.63% | +0.40% | +0.14% | +0.38% |
| Largest part: print / move / spread | 0 / 17 / 16 | 1 / 33 / 58 | 7 / 42 / 258 | 0 / 0 / 6 |
| Waited over 5 s for the last fill | 8 | 30 | 31 | 5 |

- **A stale or off-market print: essentially never.** Prints were fresh, inside the quote, at about the mid.
- **Paper fills land on the consolidated ask** (controls: median 0.000%, 10th to 90th percentile -0.004% to +0.006%).
- **Spread paid** is the main part when the fill came within 5 s: 87 of 125, median spread 107 bp, median move 0.14%.
- **Market move** is the main part when Alpaca took over 5 s: 38 of 125, 31 of them sent before 8:40, median move 0.57%. These are the slow-fill mornings already measured.
- **Some of the move is built into the signal** (inferred): the rule fires on an uptick at or above the 12-print average, so it tends to fire as a move starts.
- **The IEX feed is not "behind" in time.** It is one exchange's prints, often odd lots, inside spreads that can be several percent wide on these names. The 2026-12-02 end-of-day review's line "the IEX feed's print was behind the market" is not supported.
- **JEM-64 (measured):** consolidated trades swept from 22.99 to 24.89 between 18:41:50.29 and 18:41:50.35 UTC; the IEX print of 23.82 came at 50.311; the consolidated quote was 24.89 by 24.90 at 50.345; the decision was stored at 50.357, about 12 ms later (the worker's clock against the exchange's; their offset is not measured); Alpaca received the order at 50.411 and filled it at 24.90.

**The base_price refusals (53 on normal days, measured).** The stored notes give 39 "take_profit.limit_price must be >= base_price + 0.01" and 14 "stop_loss.stop_price must be <= base_price - 0.01". Load days have many more (149 on the take side on 11-05 alone).

What base_price is (inferred, checked against prices at the decision time; Alpaca's check is about 0.2 s later):

| Candidate | Stop-side refusals explained | Take-side refusals explained | Accepted entries consistent |
| :--- | ---: | ---: | ---: |
| Consolidated last sale, odd lots left out | 11 / 14 | 34 / 39 | 427 / 428 |
| Consolidated last trade, odd lots included | 6 / 14 | 22 / 39 | 432 / 438 |
| Consolidated bid | 13 / 14 | 4 / 39 | 385 / 438 |
| Consolidated offer | 0 / 14 | 38 / 39 | 374 / 438 |
| Consolidated mid | 4 / 14 | 18 / 39 | 431 / 438 |
| The IEX print (price seen) | 0 / 14 | 0 / 39 | 438 / 438 |

The last sale without odd lots explains 45 of the 53 refusals and fits the accepted entries too. Nearly every candidate fits the accepted ones, so the refusals are the real test. Odd lots do not update the official last sale. **So Alpaca checks the legs against the official last sale, while the stack prices them from an IEX print that is often an odd lot.**

- **Michael's test, the stop side:** was the consolidated price more than the stop distance below the IEX print? Yes for 11 of 14 by the last sale, and 13 of 14 by the bid. Their spreads were wide: median 104 bp against stops of 40 to 100 bp; the four from 12-02 were 161 to 361 bp. Half the spread was more than the stop distance, with the print near the mid and the last sale near the bid.
- **The take side (39):** the last sale was more than the take distance above the IEX print, the same direction as the slips.
- **So the builder's belief was half right.** The stop side is the same thing in the other direction; most refusals are the same direction as the slips; neither comes from a stale print.

## 5. Which kinds of stocks slip (hints from paper fills; no names)

Price and usual volume use the 10 consolidated daily bars before each day, for all 4,326 entries. Spread and IEX print rate are sample estimates, weighted back to all entries by day; their high bands rest on few controls (33 at 50 to 100 bp, 9 at 100 to 200, 2 over 200).

**The slips are concentrated (measured):** the 33 fills over 1% come from 9 name-days on 4 days (one name-day holds 18 and another 6); the 125 over 0.5% come from 55 name-days (one holds 41). So name-days are the fair unit.

| Trait | Share of entries that filled over 0.5% above, by band |
| :--- | :--- |
| **Consolidated spread at the signal** (sample estimate) | under 10 bp: 0.3% (half of all entries are here); 10 to 25: 1.7%; 25 to 50: 2.9%; 50 to 100: 8.6%; **100 to 200: about 51%; over 200: about 83%**. Over 1%: 0%, 0.3%, 0.6%, 2.3%, about 12%, about 53% |
| Usual dollar volume (10-day average) | 50 to 100 M$: **26%**; 100 to 250: 3.3%; 250 to 500: 1.5%; 500 to 1,000: 0.4%; over 1,000: 0.3% |
| Usual share volume | under 1 M: 6.6%; 1 to 3 M: 4.2%; 3 to 10 M: 1.7%; 10 to 30 M: 4.0%; over 30 M: 0% |
| Share price | under 10 $: 0%; 10 to 20: 1.1%; 20 to 50: 4.7%; 50 to 100: 2.1%; 100 to 250: 2.9%; over 250: 8.8% (34 entries) |
| Minutes after the open | **first 10: 11.1%**; 10 to 30: 3.2%; 30 to 60: 1.8%; 60 to 120: 1.8%; later: 1.0% to 3.7% |
| IEX prints a minute before the signal (sample estimate) | under 5: 8.0%; 5 to 10: 3.9%; 10 to 20: 2.3%; 20 to 50: 2.4%; over 50: 1.3% |
| Signal print an odd lot (sample estimate) | odd lot 4.2%; round lot 1.9% |

**Name-days with any fill over 1% (9) against the rest (291), medians:**

| | Over-1% name-days | The rest |
| :--- | ---: | ---: |
| Usual dollar volume | 157 M$ | 299 M$ |
| Usual share volume | 2.9 M | 7.3 M |
| **That day's volume, against its usual** | **2.8 times** | **1.2 times** |
| **That day's high-to-low range, against its usual** | **1.9 times (9.8%)** | **1.1 times (5.3%)** |
| Entries that day | 36 | 7 |
| Price | 42 $ | 39 $ |

**Hints:** slippage comes with a wide consolidated spread. It goes with names of moderate usual liquidity on an unusually busy, wide-ranging day, which the placeholder then re-enters many times. Thin IEX printing and odd-lot signal prints are weaker signs pointing the same way. Price does not matter. The first 10 minutes add a separate effect (Alpaca's slow fills, already handled by the 8:40 start). That day's volume and range are known fully only at the close; whether an early reading separates as well is not measured.

## 6. Options, with their costs (no code)

**Request figures from 2026-12-02's trail (measured):** 117 raises through the sell gate cost 351 requests (3 each), plus 98 lookups (about 0.84 a raise), plus 2,052 freshness asks of raised stops that Alpaca's order list did not show by id (mostly from holding raised stops for a long time; inferred).

### (a) Re-set the stop, and maybe the take-profit, from the fill, after the fill

**What changes:** after the entry's last piece, one replace moves the stop to fill x (1 - stop%); a second could move the take-profit to fill x (1 + take%). It can only come after the last piece, because the exits are held until then.

**Entries touched (measured, re-set only when the slip is over X):**

| X | Per day (12 days) | Mean a day | On 2026-12-02 |
| :--- | :--- | ---: | ---: |
| any slip up | 11 to 635 | 300 | 181 |
| 0.25% | 3 to 82 | 41 | 82 |
| 0.5% | 1 to 47 | 10 | 47 |
| 1% | 0 to 18 | 3 | 18 |

**Requests (inferred):** about 4 per stop re-set, or about 8 with the take-profit too, plus freshness asks if tracked like the trail: at 0.5% about 40 to 80 a day (190 to 380 on a day like 12-02); at 0.25% about 160 to 330 a day.

**The problem:** a slipped fill is usually a wide-spread fill. The re-set stop would be at or above the bid when the spread at the fill is at least the stop distance: 26 of the 33 over 1% and 88 of the 125 over 0.5% (measured); about 593 across all entries (sample estimate, from 36 controls). Stops already at or above the bid at the signal fired sooner but not at once (measured on the sample's original stops): of 51, 30 left by their stop, 4 within 5 s, 16 within 30 s, median 28 s; the other 387 had a median of 108 s. So a re-set inside the spread would raise the chance of a quick stop-out at about the spread's cost (inferred). Whether Alpaca accepts a replace that puts a sell stop at or above the last sale is not measured.

**Fill already beyond the take-profit:** 415 of 4,051 under the 0.25% take-profit; only 4 of the 193 take-profit fills came within 1 s, so a re-set would usually arrive in time (inferred). With 2% or 20% take-profits it almost never happens (1 on 12-02).

**The two tails:** the upward tail gets its intended distance back; on the downward tail a re-set would loosen the stop, which an "only ever raise" rule avoids. Replaces leave no gap (on 2026-12-02's 117 raises, the old stop's replaced time equals the new stop's creation time; measured).

**Test on paper:** switch it on with a threshold X for one normal day; count re-sets, requests, re-set stops firing within 5 s, and the loss per entry against unchanged entries. Money code: group 1 and group 2, limits and backoffs on any retry.

### (b) Skip names that slip

**By count (measured, replayed over the 12 days):**

| Rule | Entries removed | Of them over 1% | Over 1% still taken |
| :--- | :--- | ---: | ---: |
| After 1 fill over 1%, skip the name for the day | 382 (0 on 8 days; 64, 135, 109 and 74 on the 4 days it fires) | 24 | 9 |
| After 2 fills over 0.5% | 498 | 23 | 10 |
| After 3 fills over 0.5% | 289 | 20 | 13 |

**By a trait the IEX feed can see:** skipping odd-lot signal prints would remove about 42% of entries to catch 77 of 125 and 24 of 33 (sample estimate): too blunt. The strongest trait, the consolidated spread, cannot be read in real time on paper.

**Requests:** none (a per-day count in the gate; money code, group 1). **Tails:** removes most of the upward tail after the first slip of a name-day (the first slip still happens, 9 of 33); the downward tail is not affected. **Test on paper:** a week of normal days, counting skipped entries and fills over 1%.

### (c) Cap the entry price: a limit buy at the price seen plus X%

**What changes:** a marketable limit at P x (1 + X), with any unfilled rest cancelled after a few seconds (load days use 5 s). The worst slip becomes X by construction.

**What the code allows today:** the gate sends limit entries only in the load window, for 1 share, at most 1 cent above the price seen (Michael's ruling 3 of 2026-11-16); `submitEntry` needs the take-profit above the limit price, so a cap must sit below the take-profit distance (under the default 0.25% take-profit, caps of 0.3% or more cannot go out; they need a day bracket such as 1% / 2%). Changing these rules is Michael's decision.

**Entries that would not fill at once (sample estimate, from the consolidated offer at the decision):**

| X | Not filled at once | Over 0.5% caught | Over 1% caught | Offer under the cap but filled above it (would be unfilled or part filled) |
| :--- | :--- | ---: | ---: | ---: |
| 0.2% | about 720 (16.6%, 60 a day) | 103 of 125 | 30 of 33 | about 139 |
| 0.3% | about 371 (8.6%, 31 a day) | 84 | 24 | about 46 |
| 0.5% | about 125 (2.9%, 10 a day) | 72 | 17 | about 53 |
| 1% | about 14 (0.3%, about 1 a day) | 14 | 12 | about 21 |

Whether the price came back under the cap within the cancel time is not measured.

**Requests:** the entry itself still 1; plus 1 cancel per entry left working (roughly 10 to 30 a day at 0.5%; inferred); plus 1 to 3 when a cancel meets a fill (the known risk; load days handle it by selling a fill that lands after its 5 s cancel, A5).

**The open question:** what Alpaca does with the exits when a partly filled entry's rest is cancelled (the slow-fill proposal's option C test; the documentation suggests both exits are cancelled). So (c) should wait for that test. A limit entry would not remove the base_price refusals (load-day limit entries still drew them; inferred).

**Tails:** caps the upward tail at X; a fill below the price seen is still possible; fewer fills overall. **Test on paper:** a normal day with a day bracket and X = 1%, then 0.5%; count unfilled, partly filled and cancel-meets-fill cases, and the slip distribution.

### (d) Skip a signal whose IEX print is stale or far from a fresh quote

- A staleness check would catch almost nothing (measured: prints 0.13 s old and inside the consolidated quote).
- On paper the only real-time quote is IEX's own, much wider than the consolidated quote (median 11 times, middle half 2 to 32 times).
- An IEX-spread filter is too blunt (sample estimate): at 100 bp it skips about 44% of entries (160 a day) to catch 109 of 125 and 32 of 33; at 200 bp it still skips 35%.
- A consolidated-spread filter is sharp (sample estimate: at 100 bp it skips 2.2% and catches 53 of 125 and 18 of 33; at 50 bp it skips 9.2% and catches 79 and 25; JEM-64 would have been caught), but needs a live account or the paid feed, which Michael ruled out for the paper test.
- Requests: none against the trading limit (market data only).

### Recommendation (for Michael to decide)

1. **Nothing on the busy placeholder now.** The tail is concentrated (33 fills over 1% in 12 days, 9 name-days, 104.75 dollars); the everyday half-spread (1,427.76 dollars in all) is the larger cost, and none of the options moves it much; the stack is frozen except for bug fixes.
2. **For the strategy phase: (c), a capped entry with the cap set from the stop distance** (for example half of it), with the rule changes it needs (limit entries on normal days, the cap below the take-profit), and only after the slow-fill option C paper test, which unblocks both. Add a consolidated spread filter (d) when live data exists.
3. **If a guard is wanted now: (b),** skip a name for the rest of the day after its first fill more than 1% above the price seen. 0 requests; needs a group 1 review. It would have removed 24 of the 33, at about 32 entries a day on average.
4. **(a) only together with a cap,** not alone.

## How it was read

- **Code (read only):** `src/strategy.ts`, `src/gate.ts`, `src/limits.ts`, `src/alpaca-trading.ts` (`submitEntry`), `src/bracket.ts`, `src/stream.ts` (no filter on trade conditions, so odd-lot prints become signals), `db/001-initial.sql`, `db/002-c2.sql`.
- **Documents:** `builds/c2-proposal-2026-12-02-slow-fill-stop.md` with its addendum; in `builds/build-c2-log.md` the "Wednesday 2026-12-02 end-of-day review" (item "Fills far above the price seen (IEX)", and the trail section) and "Tonight's plan, and item 3b's stop rounding checked against the records".
- **Supabase:** about 12 read-only queries (transactions rolled back) on `orders` and `trading_days`.
- **Alpaca paper trading API, GET only:** 128 requests, at least 1.2 s apart, lowest remaining 198 (the closed-order lists with legs for the 12 days, plus 44 single-order reads for 12-02 entries the nested list left out, their stops replaced by the trail).
- **Alpaca market data:** 2,915 requests, at least 0.4 s apart (12 consolidated daily bars, 2,402 for the 491 sampled entries, 491 for IEX's own quote at each signal, 10 for tests and the JEM-64 trades).
- The agent's scripts and data are in that session's scratch folder (not in the repo).

## Not measured

- The fill time is Alpaca's `filled_at`, the last piece; for the 38 slipped entries that waited over 5 s, the first piece's time was not used.
- Alpaca's own time for its base_price check (the decision time was used).
- Whether a capped entry would have filled within its cancel time.
- Whether Alpaca accepts a replace that puts a sell stop at or above the last sale.
- What Alpaca does with the exits when a partly filled entry's rest is cancelled (the slow-fill option C test).
- Early-day readings of volume and range, as a filter.
- Profit and loss including close-out sales (only the bracket legs were used).
- Load days and load windows (left out by design).
- Whether live fills land on the consolidated ask the same way.

Research input for a human decision, never an instruction to act. Paper trading only.
