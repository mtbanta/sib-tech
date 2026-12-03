# Proposal: capped (limit) entries on normal days (2026-12-03)

Michael's item 3 of 2026-12-03 (about 10:05 AM CT, verbatim in the C2 log): "Capped (limit) entries: how a limit entry works with today's brackets, the uncapped trail and exit pairs; the cushion above the signal price (options, and what our 12 normal days of fills say about each); what happens to an entry that doesn't fill (time limit, cancel); requests per entry; how a fill is protected the moment it happens; a switch to turn it on per day. Recommend defaults." This is a proposal only, with no code. Tonight's build (his item 6) follows his answers.

## In short

- **What changes:** a normal-day entry becomes a limit buy. Its limit price is the signal price plus a small cushion. Today's entries are market buys.
  - The bracket itself does not change: the take-profit and the stop are still held at Alpaca and still priced from the signal price.
  - Entries that do not fill within a few seconds are cancelled.
- **What it buys:** a ceiling on how far above the signal an entry can fill. Over the 11 normal days measured:
  - the median market entry filled 4 cents (0.07%) above its signal price;
  - 1 in 10 filled 0.28% or more above it, 1 in 100 filled 0.92% or more above it, and the worst filled 4.53% above it.
  - On a 1% stop and 2% take-profit bracket priced from the signal, a fill 0.5% high leaves only 1.5% of take-profit above the fill.
- **What it costs:** entries that would have filled high are not bought.
  - At a 0.2% cushion, 82% of the measured entries would still have filled at once.
  - Of the other 18%, some would fill within the time limit. How many is not known until it runs on paper.
- **Recommended defaults:**
  - cushion 0.2% of the signal price (at least 1 cent, rounded up to the cent);
  - cancel after 5 s if no fill has arrived;
  - only on days with a `bracket` set;
  - a `capped on` / `capped off` switch, normal days only, off each morning, like `pair on`.
- **One question decides the partial-fill rule:** what Alpaca does with a bracket's exits when the unfilled rest of a partly filled entry is cancelled. That is option C's paper test (proposal 5, for Friday). Until it has run, a capped entry that is partly filled at its time limit is **not** cancelled; it keeps working and is counted.

## 1. How a capped entry works with what is built

Today (measured from the code: `Strategy` in `strategy.ts`, `submitEntry` in `alpaca-trading.ts`, the gate in `gate.ts`):
- A normal-day entry is a **market** bracket. Its exits are priced from the signal price (the last trade print that made the signal):
  - with a `bracket` set, stop 1% below and take-profit 2% above;
  - without one, the defaults, stop 0.4% below and take-profit 0.25% above.
- Load-window entries are already **limit** brackets: 1 share at the price seen plus 1 cent, cancelled after 5 s by `EntryExpiry` (`entry-expiry.ts`).

A capped entry would be the same bracket with `type: "limit"` and a `limit_price`:

- **Brackets.** The exits stay priced from the signal price, exactly as today. Alpaca requires the take-profit above the limit and the stop below it.
  - A 1%/2% bracket meets that with any cushion up to 1%.
  - The default bracket (take-profit only 0.25% above) leaves almost no room for a 0.2% cushion. That is why the recommendation is capped entries only on days with a `bracket` set, the same condition `trail on uncapped` already has.
  - Pricing the exits from the limit price instead is possible, but it changes every bracket's distances. Not recommended now.
- **The uncapped trail** (`trail.ts`). It acts on positions after they fill (its take-profit 20% away is set with the buy; the stop raises follow the fill). A capped entry's take-profit is still the far one, and the 20% clears any cushion. No change to the trail.
- **Exit pairs** (`exit-pair.ts`). These protect the rest of a position after a partial take-profit. Entry type does not touch them. No change.
- **The moved take-profit and the close-outs** (`moved-take-profit.ts`, `closeout.ts`) act on filled brackets and are unchanged.
  - A capped entry still working at a close-out would be an open buy. Today's market entries fill at once, so the close-out has never needed to cancel one. Only the stop sweep (`sweepEntriesNow` in `risk.ts`) cancels unfilled buys, and only while the stop flag is on.
  - New entries stop before each close-out, and with a 5 s limit none should still be working. To be sure, the build either confirms that the close-out cancels a working entry (and a partly filled one) before it sells, or adds that step, with a test. That makes it money code.
- **Sizing.** The gate sizes against the limit price, the worst price the entry can fill at, rather than the signal price, so the day's largest position still holds at any fill. That is a small, deliberate change to the gate (money code).

## 2. The cushion: options and what the fills say

Measured from the `orders` table, read-only (signal price is `reference_price`, fill is `filled_avg_price`). The sample:
- **Days:** the 11 normal days with entries from 2026-11-10 to 2026-12-03. 2026-11-04 was left out because it was a load day (`load on`).
- **Entries:** 3,807 filled market entries in 167 names, excluding entries made after an afternoon load window began (2026-11-13, 11-19, 11-20).
- **Prices and sizes:** median price 66.53 dollars (1 in 10 under 17.63, 1 in 10 over 170.30); median 4 shares.

How far above the signal price the market entries filled:

| | 10th | 25th | median | 75th | 90th | 95th | 99th | worst |
| :-- | --: | --: | --: | --: | --: | --: | --: | --: |
| cents | 0.00 | 1.00 | 4.00 | 13.00 | 27.50 | 41.00 | 83.50 | 436.00 |
| percent | 0.00 | 0.03 | 0.07 | 0.16 | 0.28 | 0.42 | 0.92 | 4.53 |

The mean was 10 cents (0.12%) a share, about 29 cents an entry. 10% filled below the signal price.

The share of those entries whose fill was at or under each limit. That is, the entry would have filled at once as a limit order, since a limit at or above the price paid is marketable:

| Cushion | Would fill at once | | Cushion | Would fill at once |
| :-- | --: | :-- | :-- | --: |
| 0 (at the signal) | 15.4% | | 0.05% | 39.5% |
| 1 cent | 30.7% | | 0.1% | 60.9% |
| 2 cents | 39.8% | | **0.2%** | **82.3%** |
| 5 cents | 56.4% | | 0.3% | 91.0% |
| 10 cents | 69.8% | | 0.5% | 96.8% |
| | | | 1% | 99.1% |

What the table shows:
- A cushion in cents suits cheap names only, because a cent is a large part of their price. The load days show it: on the load list of cheap, very active names, a 1 cent cushion filled about 91% of entries within 5 s (2026-11-17 and 11-18), against about 45% at the price seen (2026-11-11 and 11-12).
- On normal days, prices are higher, so a percentage fits better.
- The "fill at once" figure is a floor. Some of the rest would fill within the time limit if the price came back. How many is not in our records. Only a paper run with the switch on measures it.

**Options:**
- (a) 0.1%: keeps about 61% at once and caps the price paid hardest. It loses the most entries.
- **(b) 0.2%, recommended:** about 82% at once, and caps the worst 18% of fills at 0.2% above the signal.
- (c) 0.3%: about 91% at once, a looser cap.
- (d) 0.5%: almost every entry fills; it removes only the worst few percent of fills.

Each is a percentage of the signal price, at least 1 cent, rounded up to the cent. The code would refuse any cushion over 1%, a hard ceiling. The switch could carry Michael's choice for the day (`capped on 0.3%`, from 0.05% to 1%).

## 3. An entry that does not fill

- **Time limit:** cancel after 5 s from Alpaca's acceptance if no fill has arrived on the live order updates. This reuses `EntryExpiry`, the load window's mechanism.
  - The symbol is freed for the next signal only when Alpaca's cancel arrives (or the order sync sees it), never by the timer. That is as built.
  - Options: 2, 5 or 10 s. Recommended 5 s, as measured and built for load entries.
- **The cancel that crosses a fill:** when the cancel reaches Alpaca as the entry fills, Alpaca fills the entry and then cancels both exits. This was measured 24 of 24 times on 2026-11-11, out of about 7,855 load entries, 0.05 to 1.06 s after the fill.
  - The stack already handles it (A5 of 2026-11-12). A fill arriving after the cancel was sent starts the fast sale at once (`fastLostExitSale` in `risk.ts`).
  - For a capped entry of several shares the same sale sells the whole filled quantity through the sell gate. The build adds a test for more than 1 share.
- **Partly filled at the time limit:** not cancelled until option C's test says what Alpaca does with the exits. The entry keeps working; it is logged and counted (`capped_partial_at_limit`).
  - **The risk:** while a bracket's entry is incomplete, its exits are held and not active. Alpaca's documentation says "The second and third orders won't be active until the first order is completely filled."
  - So the filled shares have no active stop until the rest fills, or until the close-out deals with it (section 1). That is the same exposure as today's slow market fills, but a limit can stall for longer if the price runs away.
  - Paper gives partial fills at random about 10% of the time (documented). Most finish within about a second when still marketable (measured on 2026-12-02).
  - After Friday's test, Michael chooses one of two rules: cancel the rest (if Alpaca resizes the exits), or keep waiting.
- **Requests:** 1 cancel per expired entry. It is a request, not an order, so it does not count against the trades-a-minute limit. Cancels go through the shared request budget, as load cancels do.

## 4. Requests per entry

- **Filled:** 1 request (the bracket), as today.
- **Expired:** 2 (the bracket and the cancel), with no lookup. The live update or the order sync frees the symbol.
- **Cancel crossing a fill:** 2, plus the fast sale (1 sale and 1 to 3 reads). Measured at about 0.3% of load entries.
- **Estimate (a guess, until paper measures it):**
  - Up to 18% of entries do not fill at once at 0.2%. If all of those expired, that is at most 18 extra requests a minute at the 100-a-minute order ceiling.
  - Normal days have had 72 to 764 entries, so 13 to 137 cancels a day.
  - The shared budget (75 a minute for stuck sales inside Alpaca's 200) has room. Cancels wait their turn behind protection work, as built.

## 5. Protection the moment it fills

- **The same as today:** the take-profit and stop are part of the bracket at Alpaca and become active when the entry is completely filled. There is no gap a stack-side step must close.
  - A limit at or above the ask fills like a market order.
  - A limit below the ask fills only when the price comes down to it.
- **The live order updates** mark the fill, as for market entries. Everything after the fill is unchanged: the missing-exit check, the trail and the close-outs.
- **An expired entry that filled at the last moment:** its exits may be cancelled by Alpaca (above). The fast sale already covers that.

## 6. The switch

- **`capped on` / `capped off`:** today only, normal days only, stored in that day's record and off each morning, like `pair on`.
  - An optional cushion: `capped on 0.3%`, from 0.05% to 1%; default 0.2%.
  - Refused on a load day, and on a day with no `bracket` set.
- **When it can be sent:** any time that day; it applies to new entries from then on.
  - Turning it on cannot raise any limit. It only makes entries stricter. So it is not limited to before `Armed`.
  - Sent after the close or on a day with no session, it is stored for the next trading day, exactly as v50 does for `pair on`.
- **Shown in:** `status`, the morning and Armed lines, and help. Each switch is one `capped_switch` row in the run log.
- **Logging:** each capped entry's limit price, cushion and outcome (filled at once, filled within the limit, expired, crossed, partial at limit) is stored. So the reviews can compare fill rates and prices with the market days above.

## 7. What the build touches (for tonight, after Michael's answers)

- **Money code (group 1 and group 2):**
  - the gate: a capped limit allowed on normal days within the cushion, sizing at the limit price, the hard 1% ceiling;
  - `submitEntry`'s checks;
  - `EntryExpiry` for entries of more than 1 share, without cancelling a partly filled one;
  - the close-out's handling of a capped entry still working (section 1);
  - the strategy's signal carrying the limit.
- **Messaging (group 2):** the `capped` commands, status, help and the morning lines.
- **Off by default.** With it off, every entry is sent exactly as today. A test pins that.
- **Retry loops:** none new. The cancel is sent once, as load cancels are (no retry), and a failed cancel leaves the entry to the order sync and the close-out, as built.

## 8. Questions for Michael (recommendation first)

1. Cushion: **0.2%** (or 0.1%, 0.3%, 0.5%), at least 1 cent, with `capped on N%` able to set it from 0.05% to 1%?
2. Time limit: **5 s** (or 2 s, 10 s)?
3. Partly filled at the time limit: **keep working until option C's test** (recommended), or cancel the rest now and rely on the missing-exit path?
4. Exits priced from **the signal price** (recommended, unchanged), or from the limit price?
5. Only on days with a `bracket` set (**recommended**), or also with the default bracket (which needs a smaller cushion)?
6. The switch: **today only, off each morning, any time that day, stored for the next session after the close** (recommended, like `pair on`)?

## What is measured and what is not

- **Measured:**
  - the slippage table and the "would fill at once" shares (orders table, read-only, 2026-12-03);
  - the load-day fill rates at 1 cent and at the price seen;
  - the cancel that crosses a fill (24 of 24 on 2026-11-11);
  - the code paths named above.
- **Documented** (Alpaca's orders and paper-trading pages, read 2026-12-02 for the slow-fill proposal):
  - exits active only after a complete fill;
  - paper partial fills at random about 10% of the time;
  - day or good-till-cancelled only for brackets.
- **Guess, and what would measure it:**
  - how many of the 18% fill within 5 s (a paper day with `capped on`);
  - how long a partly filled limit can stall on paper (the same, counted by `capped_partial_at_limit`);
  - what Alpaca does with the exits after cancelling a partly filled entry's rest (option C's test, proposal 5).

Paper only. Research input for a human decision, never an instruction to act.
