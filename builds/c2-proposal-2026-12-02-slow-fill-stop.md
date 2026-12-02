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
