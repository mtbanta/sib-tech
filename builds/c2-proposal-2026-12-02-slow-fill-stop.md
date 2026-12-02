# Proposal: the stop while an entry is still filling (2026-12-02)

Research input for a human decision, never an instruction to act. Paper trading only. No code was written or changed, no order was placed, and the worker was not touched: this is read only (Alpaca's documentation, the stored rows, and Alpaca's paper records). Nothing is built until Michael approves.

**Michael's request (2026-12-01, answer 5, word for word):** "Stops during slow fills: keep measuring read only in every review. After the trail, write a proposal (no code): what Alpaca does with a bracket's stop while its entry is partly filled (from Alpaca's documentation and our records), the options (for example cancelling an entry's unfilled rest after a few seconds), what each costs in fills and requests, and how to test each on paper. Nothing is built until I approve." Moved to now by his message of 2026-12-02, about 11:25 AM CT.

"Measured" means read from a record or a counter. "Inferred" means worked out from those. "Guess" means neither, and each guess says what would turn it into a measurement.

## In short

- **Alpaca's documentation:** a bracket's take-profit and stop "won't be active until the first order is completely filled." It does not say what happens to them if the rest of a partly filled entry is cancelled. Its one rule for cancels points the wrong way: "If any one of the orders is canceled, any remaining open order in the group is canceled."
- **Our records agree with the documentation, and strongly** (measured). 46 entries over 8 normal days took more than 10 s from their first piece to their last. In 13 of them the market traded below the stop while the entry was still filling. **In none of the 13 did the stop trigger before the last piece**: 12 count as strong evidence and 1 as weak, by the reviews' rule. So while an entry is filling, the shares already bought have no working stop.
- **Long fills come almost only at the open:** 45 of the 46 began between 8:35 and 8:40 AM (the first five minutes the stack may enter), on 5 of the 8 days. After 8:40, one entry in eight days took more than 10 s, and none more than 30 s.
- **The cost so far is small** (inferred, rough): about 10 dollars over the 13 cases in 8 days, against selling each at its stop price.
- **Recommendation:** option B, no entries in the first 10 minutes instead of 5. It is the cheapest option (no extra requests, about 23 fewer entries a day) and would have avoided 45 of the 46 long fills. Option C (cancel the unfilled rest) needs a paper test first, because the documentation suggests that cancelling the rest cancels the exits too.

## 1. What Alpaca's documentation says (read 2026-12-02)

Sources: https://docs.alpaca.markets/docs/orders-at-alpaca (Bracket Orders, OCO, OTO, Order Lifecycle, Order Handling Standards) and https://docs.alpaca.markets/docs/paper-trading, both read on 2026-12-02.

- **When the exits become active:** "The second and third orders won't be active until the first order is completely filled." (Bracket Orders.)
- **A partly filled entry:** nothing beyond that sentence. The documentation does not say whether a stop can trigger before the entry is complete.
- **The status "held":** not documented. The Order Lifecycle table does not list it. (Alpaca shows a bracket's waiting exits as "held" in our records.)
- **Cancelling the rest of a partly filled entry:** not covered. The only rule for cancels is "If any one of the orders is canceled, any remaining open order in the group is canceled." Read literally, cancelling the entry's rest would cancel both exits and leave the bought shares with none. It is not stated whether the exits are resized to the filled quantity instead. The only resizing rule is about the take-profit: "If the take-profit order is partially filled, the stop-loss order will be adjusted to the remaining quantity."
- **Time in force:** "`time_in_force` must be `day` or `gtc`" for brackets, and OTO follows the same rules. So "immediate or cancel" (fill what is there now and drop the rest) is not available for a bracket.
- **Replacing the exits:** a bracket's `limit_price` and `stop_price` can be replaced. Nothing says whether they can be replaced while the entry is still filling.
- **Paper fills:** "When orders are eligible to be filled, they will receive partial fills for a random size 10% of the time." Then: "If the order price is still marketable, the remaining quantity would be re-evaluated for a subsequent fill." Also: "Your order quantity is not checked against the NBBO quantities." (NBBO is the best bid and offer across all exchanges.)
- **What triggers a stop:** "Stop orders and trailing stops are elected on the consolidated print." This is on the general orders page. The paper page does not say whether paper stops work the same way.

## 2. What our records show (measured, unless marked)

**How entries are sent** (read in the code, `src/alpaca-trading.ts`): every normal-day entry is a market buy with `order_class` "bracket", time in force "day". The stack leaves a partly filled entry alone, and its own checks count the "held" exits as live (a known note).

**The sample:** Alpaca's fill records (its account activities, type FILL) for the eight lower-volume normal days, 2026-11-19, 20, 23, 24, 25, 30, 2026-12-01 and today's morning, joined to the stored entry rows. That is 121 read requests, 3 s apart, with the lowest remaining 189. Load days were left out: their thousands of 1-share entries cannot fill in pieces.

**How often entries fill in pieces:**

- 2,251 entries of more than 1 share filled. **1,479 of them (65.7%) filled in two or more pieces**, far more often than the documentation's "10% of the time". (Inferred: each later piece may itself be split again; the documentation does not say.)
- Time from the first piece to the last, for entries filled in pieces: median **1.25 s**, 90th percentile 3.2 s, 99th percentile 64 s, longest **174.1 s** (XP, 2026-11-30, 13 of 14 shares held before the last piece).
- **Longer than 10 s: 46 entries.** By day:

| Day | Entries of more than 1 share | In pieces | Over 2 s | Over 10 s | Over 30 s | Longest |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| 2026-11-19 | 236 | 149 | 37 | 0 | 0 | 6.1 s |
| 2026-11-20 | 433 | 304 | 59 | 0 | 0 | 6.7 s |
| 2026-11-23 | 191 | 126 | 37 | 11 | 9 | 104.8 s |
| 2026-11-24 | 443 | 277 | 54 | 10 | 3 | 46.4 s |
| 2026-11-25 | 463 | 315 | 93 | 5 | 2 | 61.8 s |
| 2026-11-30 | 297 | 187 | 46 | 10 | 7 | 174.1 s |
| 2026-12-01 | 69 | 43 | 27 | 10 | 7 | 94.6 s |
| 2026-12-02 (morning) | 119 | 78 | 13 | 0 | 0 | 4.5 s |

**When the long fills happen:**

| Minutes after the open (first piece) | Entries | Over 10 s | Over 30 s | Share-seconds before the last piece |
| :--- | ---: | ---: | ---: | ---: |
| 5 to 10 (8:35 to 8:40 AM) | 183 | **45** | **28** | 11,519 |
| 10 to 30 | 452 | 1 | 0 | 1,894 |
| 30 to 60 | 384 | 0 | 0 | 1,628 |
| 60 to 120 | 539 | 0 | 0 | 2,031 |
| 120 and later | 693 | 0 | 0 | 7,757 |

A share-second is one share held for one second before its entry's last piece, which per the documentation is time without a working stop. Across all entries the total is 24,829 share-seconds. The open's five minutes hold 46% of it, mostly in a few long fills; the rest is spread thinly over many fills of about a second.

On the days with long fills, Alpaca was also slow to fill anything at the open: the longest-held entries waited **23 to 102 s** from being sent to their first piece. Those shares were not yet bought, so that wait is not exposure.

**Does the stop work while the entry is filling?** All 46 long fills were checked the way the reviews do (Michael's answer 3 of 2026-12-01). For each: the bracket's exits (one order read each, 46 reads 3 s apart, lowest remaining 191), and every IEX trade from the first piece to the last at or below the stop (market data). IEX is one exchange.

- **33: none.** No IEX trade at or below the stop during the fill, so these say nothing either way.
- **12: strong against.** More than one print beyond a cent below the stop during the fill, and the stop did not trigger until after the last piece. For example HPE (2026-11-24): 92 prints, down to 40.56 against a 41.01 stop, starting 41.9 s before the last piece. SNDK (2026-11-23): 66 prints, down to 93.65 against 93.93, starting 63.1 s before. B (2026-11-30): 50 prints, starting 74.1 s before.
- **1: weak.** HDB (2026-11-23): its lowest print was exactly 1 cent below the stop.
- **0: strong for.**
- **When the stops did trigger,** it was 0.03 to 39.9 s after the last piece (Alpaca's `submitted_at`). SNDK 2026-11-23's stop never triggered (it was cancelled later).
- The prints below the stop include many round lots of 100 shares or more, and IEX trades are reported to the consolidated tape. So, inferred, the consolidated prints that elect stops (per the documentation) were there too. Alpaca's own trigger source on paper is not documented.
- SMMT-1 (2026-12-01) is one of the 12. The end-of-day review of 2026-12-01 already counted it in the running tally (strong against 1, none 9). This read covers the earlier days as well, and it was not added to that tally.

**What it cost (inferred, rough):** for the 13 entries that saw prints below their stop, the actual exits sold for **about 10.32 dollars less in all** than selling every share at its stop price would have. That figure includes the normal slippage of any stop sale, so the part due to the slow fill is smaller. The real comparison, the price a working stop would have sold at, cannot be read from the records. That is a guess about size only.

**What the stack already knew:** the build C log ("Piece 6 review, round 1 (2026-10-30)" and "Decision 2: the reviewer's non-blocking notes", the note "Stop leaves partly filled entries alone") recorded "before changing it, test on paper what happens to the stop of a parent cancelled after a partial fill." That test was never run.

## 3. The options

Costs are scaled from the 8 days measured above. "Requests" means Alpaca trading requests from the shared budget of 200 a minute.

### A. Leave it as it is, and keep measuring

- **Fills:** none lost. **Requests:** none.
- **Exposure:** as measured, about 46 long fills in 8 days, nearly all at the open.
- **Test:** none needed. The reviews keep the read-only measurement.

### B. No entries in the first 10 minutes (from 8:40 AM instead of 8:35)

- **What changes:** one setting, `MIN_MINUTES_AFTER_OPEN` in `src/limits.ts`, from 5 to 10. It is in the order gate, so it is money code and needs a group 1 review. It is one line.
- **Fills:** the entries now made from 8:35 to 8:40 would not be made then: 183 in 8 days, about **23 a day** (8% of entries of more than 1 share). Some would be made a few minutes later instead. That is not measured.
- **Requests:** none extra, and a few fewer at the open.
- **Exposure removed** (measured on the 8 days): 45 of the 46 long fills, and 11,519 of the 24,829 share-seconds.
- **Uncertainty (guess):** the slowness may follow the open rather than the clock, so it could move to 8:40 on some days. The first reviews after the change would measure exactly that.
- **Test on paper:** no trial needed. After it ships, the reviews compare long fills from 8:40 to 8:45 with the 8:35 to 8:40 figures above.
- **Load days and the afternoon window are not affected:** load entries start at 8:45 and are 1 share.

### C. Cancel an entry's unfilled rest a few seconds after its first piece (Michael's example)

- **Fills lost** (measured on the 8 days, counted from the first piece):

| Cancel after | Entries cancelled | Shares not bought | Share of all shares bought |
| ---: | ---: | ---: | ---: |
| 2 s | 366 | 1,014 | 5.44% |
| 5 s | 64 | 179 | 0.96% |
| 10 s | 46 | 134 | 0.72% |
| 20 s | 30 | 98 | 0.53% |

- **Requests:** 1 cancel per entry cancelled, so about 6 to 8 a day at 5 to 10 s. More if the exits do not survive (see below).
- **What is not known, and decides the cost:** what Alpaca does with the exits when the rest is cancelled. There are three possible outcomes:
  1. The exits are resized to the filled shares and become active. This is the best case: 1 request per entry.
  2. The exits are cancelled with the rest, as the documentation's group rule suggests. The bought shares then have no exits. The stack's missing-exit path would then protect them (a fresh stop or an exit pair) or sell them: 1 to 3 more requests each. Without a stop again for about as long as fresh stops take on paper (1.41 to 5.60 s measured in the trail's figures), and a sale gives up the position.
  3. The exits stay "held" for the full quantity and never activate. This is the worst case: the stack would have to recognise it and replace them.
- **Code:** a timer per entry, a cancel through the shared request budget, and handling of each outcome above. It is money code: group 1 and group 2 reviews, and limits and backoffs on any retry.
- **Test on paper (needed before any build):** a trial after the 10:30 close-out with Michael's `stop` on, as for the earlier trials. Send small entries of several shares in one cheap name. 65.7% fill in pieces, but most finish within about a second, so cancel the rest as soon as the live updates report the first piece. Then read the exits by their ids for status, quantity and whether they turn active. Finally sell to flat through the sell path. Each try costs about 5 requests (the entry, the cancel, two reads, the sale), so 20 tries is about 100 requests over a few minutes. Some cancels will arrive after the rest has filled; those tries say nothing and count as such. The trial runner needs new code, and that code needs review.

### D. Protect each piece with the stack's own order as it fills

- **Not possible while the bracket's exits are held for the full quantity:** a second stop on the same shares could sell them twice once the exits turn active (an oversell, which the sell gate exists to prevent).
- **The only way:** send entries without a bracket (a plain market buy), then send an exit pair (one-cancels-other) for whatever has filled, and resize it after each piece.
- **Cost:** every entry, not only the slow ones, gets 1 to 3 more requests and a time without a stop after each fill (paper fresh stops take 1.41 to 5.60 s). That is a gap on all 2,251 entries in the sample to fix 46. It means rewriting how entries and exits work.
- **Test on paper:** a full trial of the new entry flow. **Not recommended.**

### E. Limit entries instead of market entries

- **No evidence it helps:** per the documentation, paper partial fills are random and do not depend on order size or type. It would also leave some entries unfilled.
- **Not recommended** without data. A paper trial would measure piece counts and spans for limit entries at the ask against market entries.

## 4. Recommendation

1. **Option B** (no entries before 8:40 AM). It costs no requests and about 23 entries a day, and it would have avoided 45 of the 46 long fills measured. It is one line of money code with a group 1 review, measured by the reviews afterwards. Option A stays in force until Michael decides.
2. **Option C only after its paper test,** and only if the long fills persist after option B or the real strategy needs entries at the open. The test answers the build C question that is still open (what Alpaca does with the exits when the rest is cancelled). It is worth running before the strategy phase depends on it.
3. Options D and E are not recommended.

The strategy phase is next, and the busy placeholder is not the real strategy. If the real strategy enters fewer, larger positions, or enters at the open on purpose, the cost of each option changes. This proposal is best read again then.

## What is measured and what is not

- **Measured:** the documentation's text; the fill pieces and their times for 8 days; the 46 long fills' exits and IEX trades; the minutes after the open; the request counts of this read.
- **Inferred:** the cost of about 10.32 dollars (includes normal slippage); that the consolidated tape had the prints IEX had; the per-day request estimates for option C.
- **Guess, and what would measure it:** whether the slowness follows the clock or the open (option B's first reviews); what Alpaca does with the exits after a cancel (option C's paper test); whether limit entries fill in fewer pieces (option E's trial).
- **Not read:** load days; days before 2026-11-19; the consolidated tape (the end-of-day review of 2026-12-01 read it for SMMT-1 and it agreed with IEX).

Research input for a human decision, never an instruction to act. Paper trading only.

---

## Addendum: by minute, by day, cutoffs and kind of stock (2026-12-02, 12:25 PM CT; Michael's item 1 of about 12:15 PM)

Michael chose option B, built as a setting. This addendum gives the figures he asked for, so he can choose the default. It is read only, from the same kinds of data as the proposal:
- Alpaca's fill records, now for all **12 normal days**: 2026-11-02, 03, 10, 13, 19, 20, 23, 24, 25, 30, 2026-12-01 and today's morning. The four earlier days took 70 more read requests, 3 s apart, with the lowest remaining 192.
- The stored entry rows.
- Market data, which is not the trading budget: consolidated daily bars, and the consolidated best bid and offer at each entry's send time.

Minutes here are **the minute the entry was sent** (the gate's decision), since the cutoff applies to sending. The proposal used the first piece's time, so a few entries fall in a different minute. The rule `MIN_MINUTES_AFTER_OPEN` = 5 has not changed since build C (2026-10-30), so no entry was sent before 8:35 on any of these days. Paper fills are not realistic, so every pattern below is a hint, not a law.

### By minute, 8:30 to 9:00 AM CT (all 12 days together; entries of more than 1 share that filled)

| Sent | Entries sent (all) | Multi-share filled | In pieces | First piece to last: median | Slowest | Over 10 s | Wait from sending to first piece: median |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 8:30 to 8:34 | 0 | 0 | - | - | - | 0 | - |
| 8:35 | 130 | 100 | 62% | 22.83 s | 174.1 s | **41** | 18.4 s |
| 8:36 | 72 | 58 | 69% | 3.65 | 104.8 | **10** | 4.4 |
| 8:37 | 61 | 48 | 52% | 2.26 | 59.7 | **3** | 1.5 |
| 8:38 | 54 | 44 | 61% | 1.33 | 20.8 | **2** | 1.3 |
| 8:39 | 79 | 62 | 68% | 1.78 | 14.9 | **2** | 1.3 |
| 8:40 | 59 | 45 | 56% | 2.63 | 12.4 | **1** | 2.9 |
| 8:41 | 78 | 60 | 68% | 1.75 | 8.1 | 0 | 1.2 |
| 8:42 | 56 | 43 | 60% | 1.40 | 4.2 | 0 | 1.0 |
| 8:43 | 50 | 40 | 60% | 1.43 | 5.6 | 0 | 1.0 |
| 8:44 | 47 | 32 | 81% | 1.06 | 5.4 | 0 | 0.9 |
| 8:45 | 64 | 51 | 59% | 1.76 | 5.7 | 0 | 3.7 |
| 8:46 | 60 | 47 | 64% | 1.67 | 6.2 | 0 | 1.2 |
| 8:47 | 53 | 41 | 63% | 1.33 | 4.0 | 0 | 1.0 |
| 8:48 | 40 | 31 | 74% | 1.27 | 7.8 | 0 | 0.9 |
| 8:49 | 52 | 43 | 67% | 1.22 | 3.7 | 0 | 1.0 |
| 8:50 | 54 | 40 | 73% | 1.64 | 4.9 | 0 | 1.3 |
| 8:51 | 55 | 45 | 67% | 1.46 | 5.1 | 0 | 1.0 |
| 8:52 | 32 | 26 | 58% | 1.92 | 4.9 | 0 | 1.1 |
| 8:53 | 40 | 31 | 68% | 1.69 | 3.8 | 0 | 1.1 |
| 8:54 | 47 | 35 | 66% | 1.36 | 4.7 | 0 | 1.1 |
| 8:55 | 44 | 35 | 69% | 1.23 | 6.9 | 0 | 1.4 |
| 8:56 | 37 | 34 | 79% | 1.74 | 3.8 | 0 | 1.0 |
| 8:57 | 35 | 24 | 67% | 1.78 | 3.8 | 0 | 0.9 |
| 8:58 | 35 | 26 | 58% | 1.34 | 5.5 | 0 | 1.0 |
| 8:59 | 33 | 25 | 76% | 1.10 | 5.2 | 0 | 0.9 |

**59 long fills in 12 days, all from entries sent 8:35 to 8:40.** 41 were sent in the first minute. The share of entries filling in pieces hardly changes with the minute (52 to 81%). What changes is how long the pieces take, and how long Alpaca waits before the first piece (median 18.4 s at 8:35 against about 1 s from 8:41).

### Do the long fills cluster on particular days? Yes.

| Day | Entries sent 8:35 to 8:40 that filled | Slowest wait to the first piece in 8:35 to 8:40 | Median wait | Long fills | Minutes sent |
| :--- | ---: | ---: | ---: | ---: | :--- |
| 2026-11-02 | 0 (the first day; no entries at the open) | - | - | 0 | - |
| 2026-11-03 | 33 | 36.7 s | 1.6 s | 7 | 8:35 (6), 8:36 |
| 2026-11-10 | 62 | 27.0 | 1.9 | 6 | 8:35 (5), 8:36 |
| 2026-11-13 | 44 | 15.1 | 1.6 | 0 | |
| 2026-11-19 | 34 | 18.9 | 1.7 | 0 | |
| 2026-11-20 | 31 | 16.2 | 2.4 | 0 | |
| 2026-11-23 | 19 | 96.9 | 60.8 | 11 | 8:35 (7), 8:36, 8:37, 8:38 (2) |
| 2026-11-24 | 60 | 43.3 | 2.8 | 10 | 8:35 (8), 8:36 (2) |
| 2026-11-25 | 37 | 45.5 | 7.9 | 5 | 8:35 (4), 8:36 |
| 2026-11-30 | 21 | 102.4 | 58.8 | 10 | 8:35 (6), 8:36, 8:39 (2), 8:40 |
| 2026-12-01 | 21 | 67.0 | 24.0 | 10 | 8:35 (5), 8:36 (3), 8:37 (2) |
| 2026-12-02 | 19 | 10.9 | 1.1 | 0 | |

- **Long fills came on 7 of the 11 days with entries at the open.** On those 7 days Alpaca's slowest wait before a first piece was 27 to 102 s. On the 4 days without long fills it was at most 19 s. The split is exact in these 12 days.
- **The long fills sent at 8:38 or later (5 of 59) all came on the two slowest days:** 2026-11-23 and 2026-11-30, with slowest waits of 97 and 102 s.
- The hint is that the long fills follow a slow start at Alpaca's paper venue on some days, not the stocks. A slow start lasted longer into the morning on the slowest days. Whether real fills behave this way is not known.

### Cutoffs

| First entry at | Entries dropped per day (12 days, in order from 2026-11-02) | Mean per day (12 days / 11 days with entries at the open) | Long fills avoided |
| :--- | :--- | ---: | ---: |
| 8:35 (now) | 0 on every day | 0 | 0 of 59 |
| 8:38 | 0/26/34/30/20/25/14/38/28/13/20/15 | 21.9 / 23.9 | 54 of 59 |
| 8:40 | 0/36/63/47/34/34/19/62/39/21/21/20 | 33.0 / 36.0 | **58 of 59** |
| 8:42 | 0/51/84/58/49/41/35/81/60/31/22/21 | 44.4 / 48.5 | 59 of 59 |
| 8:45 | 0/64/111/77/61/51/47/102/83/45/23/22 | 57.2 / 62.4 | 59 of 59 |

"Dropped" counts every entry sent before the cutoff, of any size, filled or not. They would not be sent then. How many would be sent a few minutes later instead is not measured.

**Correction to the proposal:** its "about 23 a day" for option B counted only multi-share entries that filled, timed by their first piece. Counted as above, every entry by its send time, an 8:40 start drops about 33 entries a day over the 12 days, or 36 over the 11 with entries at the open.

### Kind of stock: long fills against quick ones

Entries of more than 1 share sent 8:35 to 8:45, long (over 10 s) against quick (2 s or less). Daily volume is the 20-day average before the day, all exchanges. The spread is the consolidated best offer minus best bid at the send time; every entry had a quote, with a median age of 68 to 86 ms. Figures are medians, with quartiles in brackets.

| | Long, 59 | Quick, 356 |
| :--- | :--- | :--- |
| Share price | 44.44 dollars (20.93 to 79.87) | 48.84 (29.46 to 91.45) |
| Daily volume | 5.22 M shares (2.93 to 14.53) | 5.80 M (2.80 to 13.78) |
| Daily dollar volume | 209 M dollars (160 to 302) | 249 M (125 to 493) |
| Spread at send | 8.0 cents (3 to 18); 21.2 basis points (10.6 to 42.4) | 9.0 cents (3 to 24); 20.2 basis points (10.5 to 39.6) |
| Shares ordered | 7 (3 to 14) | 6 (3 to 13) |

A basis point is a hundredth of a percent of the price. The same comparison held to the 7 slow days and 8:35 to 8:37, to take out the day and the minute: 51 long against 55 not long. Price 44.50 against 54.99, daily volume 5.22 against 5.22 M, spread 20.9 against 21.8 basis points. The rate of long fills by band, in that group:

- **By spread:** 40 to 53% in every band, from under 5 basis points to over 40.
- **By daily volume:** 45%, 43% and 58% for 1 to 3 M, 3 to 10 M and over 10 M.
- **By price:** 71% under 20 dollars (12 of 17), then 45%, 45% and 36% for 20 to 50, 50 to 100 and over 100 dollars.

**What this says:** spread, daily volume and order size do not separate long fills from quick ones. A lower share price is a weak hint at most (17 entries under 20 dollars). On the evidence here, the kind of stock matters much less than the day and the minute. For the real strategy's universe, that suggests the cutoff, not the stock list, is the lever. That is a hint from paper fills only.

### Recommendation: 8:40 AM (10 minutes after the open)

- **8:40 would have avoided 58 of the 59 long fills** at a cost of about 33 entries a day.
- 8:38 avoids 54 of 59 for about 22 a day. The 4 more that 8:40 avoids were all on the two slowest days, but those are exactly the days the cutoff is for.
- 8:42 avoids the last one (sent at 8:40 on 2026-11-30) for about 11 more entries a day. 8:45 avoids nothing more than 8:42.
- The open is 8:30, so as a setting this is 10 minutes after the open. That keeps it right on a late open, the same way `CLOSEOUT_MINUTES_BEFORE_CLOSE` counts from the close.

Option A keeps running: the reviews keep counting long fills and whether a stop could have worked during them, after the cutoff too. Option C stays for later (Michael's items 3 and 4).

## Michael's choice (2026-12-02, about 12:35 PM CT)

The default is **10 minutes after the open** (8:40 AM CT on a regular day), counted from Alpaca's open. It is a deploy-time setting, not a Discord command, and is built after today's end-of-day review. **A paper finding, to revisit with live data:** the long fills look like the paper fill engine at the open (Alpaca's wait before the first piece on slow days), not the stocks. The cutoff answers a paper behaviour, and live fills may differ. The reviews keep counting long fills, and whether a stop could have worked during them, after the cutoff too.
