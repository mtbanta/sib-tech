# Where the money goes on every trade, 2026-12-18 to 2026-12-30, with 2026-12-31 as its own group

Research input for a human decision, never an instruction to act. Paper trading only. Read only: nothing was built into the worker, changed, sent or ordered. Written on Wednesday 2026-12-30, evening, for the strategy chat. It is not for tuning the placeholder strategy.

**Added on Friday 2027-01-01: Thursday 2026-12-31, the first day at 500 dollars a position,** in the section "Thursday 2026-12-31: 500 dollars a position" below and as a second set of tables at the end. Everything else in this hand-written part is about the eight 250-dollar days and is unchanged. Wednesday's fee, marked estimated below, has since been charged: 0.27 dollars, the same as the estimate.

**Every figure in this file is measured unless it is marked otherwise, here or beside it.** Measured means read from a record or worked out exactly from records. Estimated means it rests on a formula or an assumption. Guess means neither. Always estimated: every "middle 95%" range, every number of trades needed to show an edge, and any fee marked so. The three findings are the builder's reading of measured figures; where one goes past them it says so.

## In short

- **488 trades on 8 days, 99,360.55 dollars bought, -45.86 dollars before fees** (measured). Every trade was matched and priced, and every day equals Alpaca's fills and that day's review to the cent.
- **The average round trip cost 0.073% of the money traded** (measured; today's fee estimated), 14.8 cents on an average trade of 204 dollars. **So an average trade must move about 0.073% in our favor just to break even.**
- **The trades moved 0.025% in our favor on average**, about a third of that. Given the scatter, 0.025% cannot be told apart from zero.
- **Almost all of the cost is the spread** (the gap between the bid and the ask). Fees were 0.002%.
- **These are paper costs.** Paper filled 95% of bought shares exactly at the ask and 96% of sold shares exactly at the bid. Live could cost more (fast stops, larger orders) or less (fills inside the spread). Which one wins is a guess until live fills exist.

| Part (all measured, except part of the fees) | Dollars | Cents a trade, average | Cents a trade, median | Percent of the money traded | Percent, median trade |
|---|---:|---:|---:|---:|---:|
| Buying spread | -38.94 | -8.0 | -6.5 | -0.039% | -0.032% |
| Price movement | +24.395 | +5.0 | -2.0 | +0.025% | -0.010% |
| Selling spread (sales other than stops) | -18.635 | -3.8 | -2.0 | -0.019% | -0.011% |
| Stop slippage (stop sales) | -12.68 | -2.6 | 0.0 | -0.013% | 0.000% |
| **Result before fees** | **-45.86** | **-9.4** | **-17.0** | **-0.046%** | **-0.081%** |
| Fees | -2.17 | -0.4 | -0.5 | -0.002% | -0.002% |
| **Round-trip cost** (both spreads, stop slippage, fees) | **-72.43** | **-14.8** | **-11.5** | **-0.073%** | **-0.056%** |

A minus sign means the part took money away. The first four rows add up to the result before fees exactly, in total and in every trade (two are shown to a tenth of a cent for that; the script's tables below round them to 24.39 and -18.64). Medians do not add up; that is normal. "Money traded" is what was paid for the shares, counted once a trade.

## The three findings that matter most for a real strategy

1. **The cost is small but real, and far easier to measure than an edge.** Break-even is about 0.07%. It was between 0.053% and 0.095% on every one of the 8 days. The price movement ran from -0.184% to +0.537% on those same days. One trade's result varies by about 0.81%, so an average edge of 0.10% after costs would need roughly 265 independent trades to show, and 0.05% roughly 1,060 (estimated). Even that many would show the edge only about half the time, and these trades are not independent (the 8 days suggest roughly 2.5 times as many trades), so plan for far more (estimated).
2. **The spread of the stock bought matters most for the cost; the session hardly does.** With a spread under 0.10% the round trip cost 0.050%; from 0.10 to 0.25%, 0.123%; at 0.25% and over, 0.288% (only 16 trades). Shares over 100 dollars cost 0.099%, about double the 20 to 100 dollar bands. The 9:00 and 9:01 minutes together cost no more than the rest of session 1 (0.076% against 0.077%), though 9:01 alone was 0.090% and 9:00 alone 0.070%. Two limits: part of the link is automatic, because the spread at the buy is itself part of the cost, and nothing before 9:00 AM CT was traded.
3. **Costs turned a small gain into a loss, and the first-stop trades lost more than all the others made.** The price movement made 24.39 dollars and the costs took 72.43. By outcome, the 106 trades sold by the first stop lost 232.03 and the other 382 made 186.17. Of the 264 losers, 148 were never up even 0.25%. Of the 106 first stops, 71 were never up 0.25% and 35 were. This is a split by how trades ended, which nobody knows when buying, so it does not show that those losses could be avoided. That better entries would help more than cheaper fills is a guess; this data does not test it.

## Break-even

- **Your definition: 0.073%.** Both spreads, stop slippage and fees. On an average 204 dollar trade that is 14.8 cents. At 500 dollars it would be about 36 cents, if the percent stays the same (estimated).
- **A second figure, the builder's: 0.076%.** Your definition measures a stop sale from the stop price. A stop usually triggers when the middle price is still slightly above it, so part of the half spread lands in "price movement". Measured from middle to middle for every sale, the cost is 75.06 dollars. The two differ by 2.63 dollars and lead to the same conclusion.
- **How sure:** the middle 95% runs from 0.066% to 0.080% when whole days are drawn again, and from 0.067% to 0.079% when a day's trades in one stock are.

## Stop slippage

- **190 trades sold 1,096 shares by a stop, 12.68 dollars below the stop price in all**, 0.032% of what those shares cost (measured).
- **The spread is more than all of it:** -15.31 dollars of spread, +2.63 of price movement in our favor. At the trigger, the middle price was still above the stop by 2.85 dollars in all; from the trigger to the fill it fell by 0.22.
- **The worst single case was 0.67 dollars** (LSCC, 2026-12-22). No stop gapped badly in these 8 days, and that is the least safe thing here to carry over to live trading.

## The buy price against the signal price (outside the sum)

- **The buy was 0.036% above the signal price on average, 35.77 dollars** (measured; median 0.025%, worst 0.226%).
- **Spread: +38.94 dollars. Movement of the middle price from the signal to the buy: +4.19.** The remaining -7.36 is a third piece: the print that fired the signal sat slightly below the middle.
- The first share was bought 1.13 seconds after the signal print (median).

## Up, and still lost

| Up at some point by at least | Trades | Of them lost | What those lost, before fees |
|---|---:|---:|---:|
| 0.5% | 226 | 52 | -36.56 dollars |
| 1% | 116 | 12 | -6.56 dollars |

- **Most of the 52 follow from the settings:** 40 left by a raised stop. Trailing starts at a 0.50% gain and sits 1% below the price, so the first raise puts the stop about 0.5% below the buy price.
- **The 13 partly bought entries never had their stop raised;** they kept their first exits. Three of them are in the 1% row: CRWV on 12-18 (-2.04), TPR on 12-21 (-1.39) and DXCM on 12-21 (-0.08), together 3.51 of its 6.56 dollars.
- **This is not what tighter trailing would gain.** It leaves out what tighter stops would have cut from the winners.
- "Up" means the highest consolidated trade price against the buy price (measured). It is not a price we could surely have sold at; the bid was about half a spread lower.

## Time without a stop

- **368 shares in 113 trades were sold while no stop was in place, nearly all in close-outs** (measured). The median time was 1.33 seconds and the longest 24 seconds.
- **It cost nothing against the old stop price: no share was sold below it.** The shares sold for 111.77 dollars more in all than their old stops would have given. That is because prices were well above the stops, not because the gap is safe.
- **A closer test:** the middle price moved by -0.36 dollars in all between the stops ending and the sales. That is close to nothing.
- This covers only shares sold in the gap, as asked. Gaps that ended with a new stop in place are not in it.
- The worst fall in the middle price between a stop ending and its sale was 0.088% (measured at the two ends, not in between). The case that matters is a sharp fall inside those seconds, and this data does not test it.

## Capped entries against the market orders of 2026-12-02

**Yes, they were cheaper, but mostly because the stocks were different** (the builder's reading of the figures below). The market orders in the table are those of 2026-12-01 and 12-02 from 9:00 AM CT on, read again with the same method.

| | Entries | Buy above signal, of the money | Median | Worst | Over 0.5% |
|---|---:|---:|---:|---:|---:|
| Capped, 2026-12-18 to 12-30 | 488 | 0.036% | 0.025% | 0.226% | 0 |
| Market, 2026-12-01 and 12-02 | 191 | 0.312% | 0.133% | 4.337% | 39 |
| Market, without JEM (72 of the 191) | 119 | 0.094% | 0.061% | 0.782% | 1 |

- **Against the 2026-12-02 report itself** (4,326 market entries on 12 days, all session): its median was 0.069% above the signal, against 0.025% capped; 2.9% of them were over 0.5%, against none; its worst was 4.53%, against 0.226%.
- **Where the spreads were alike, a typical capped entry cost about the same:** in the 0.10 to 0.25% band the median was 0.059% capped and 0.064% market. Below 0.10% it was 0.020% and 0.036%, but the capped entries' quoted spreads were also tighter there (0.046% against 0.071%). At 0.25% and over the medians were 0.133% capped (16 entries) and 0.391% market (101 entries), but that is not like for like: the median quoted spreads there were 0.297% and 0.912%. Overall the capped days traded tighter stocks (median spread 0.064% against 0.282%).
- **What the cap itself does is stop the rare bad fill,** by design: the limit was at most 0.28% above the signal (0.20%, rounded to the cent). No capped entry was over 0.5%; 39 of the 191 market orders were, but 38 of those were one stock, JEM.
- **What it costs:** 6 of 494 entries bought nothing and 13 were bought only in part. What those would have earned is not measured.
- The earlier report's 12 days cost 0.047% to 0.355% a day on the same measure, 0.09% to 0.12% on most.

## How sure, and what paper cannot show

- **The cost figures are firm for these stocks on paper.** The daily cost ran from 0.053% to 0.095%, far steadier than the price movement. Eight days is few for the ranges given, so they are probably too narrow.
- **The movement and the result are not firm.** 488 trades is really 8 days and 341 pairs of a day and a stock. The result's middle 95% runs from -0.145% to +0.085%, so it cannot be told apart from zero.
- **The small groups are weak:** 16 wide-spread trades, 66 in session 3, 5 trades sold by a market sale or in more than one way.
- **These are the stocks one list rule picked, in one stretch around Christmas, with positions of at most 250 dollars.** Another strategy's stocks will have other spreads.
- **Fills:** by Alpaca's own description ([its blog](https://alpaca.markets/blog/paper-trading-and-live-portfolio-monitoring-now-available-in-chatgpt-with-alpaca/) and its forum, [on slippage](https://forum.alpaca.markets/t/slippage-paper-trading-vs-real-trading/2801) and [on partial fills](https://forum.alpaca.markets/t/alpaca-paper-trading-partial-order-fill/2683), seen as web search summaries on 2026-12-30, not measured here), paper takes no account of an order's effect on the price, its place in line, price slips from delay, or how much is on offer. These orders were small: in a sample checked in review round 1, not by the script, none of 172 fills was larger than the size shown. So the data says nothing about larger orders or thin quotes. Live, a stop in a fast market can sell well below the bid shown. How much worse is a guess until live fills exist; it is the first thing to measure.
- **Partial fills:** by the same description, paper cuts some orders into random pieces (190 of the 488 buys and 189 of the sales came in pieces). That says little about live. On positions of a few shares, live fills are often whole (guess).
- **Spread:** the quotes are the real consolidated ones, so the spread is the most trustworthy part here. Live orders sometimes fill inside it, which would lower the cost (guess).
- **Fees:** Alpaca's own description says paper does not model regulatory fees, but this paper account is charged them: the posted amounts are what is used here. The FINRA fee is paused until 2026-12-31. From 2027-01-01 it would have added 0.43 dollars, 0.0004% (estimated).
- **Position size:** at 500 dollars from 2026-12-31, the percent costs should stay about the same on paper (guess; the script reports that day as its own group).

## Method

- **Trades:** Alpaca's fills, each stock from no shares back to no shares. 1,545 fills. One stored quantity is wrong in the database (RBLX, 2026-12-29: 1 stored, 2 bought), so quantities come from the fills only.
- **Middle price:** the last consolidated bid and ask at or before each fill's own time, weighted by shares. Free on Alpaca's Basic plan once 15 minutes old; nothing was bought.
- **The parts:** buying spread is the buy price less the middle. Movement is the middle at the buy to the middle at the sale, or to the stop order's own price for a stop sale. Selling spread is the middle less the sale price. Stop slippage is the stop price less the sale price; its spread part is the middle less the sale price, the rest is movement.
- **Fees:** Alpaca's posted amounts, shared by sale value. Wednesday 2026-12-30's 0.27 dollars is estimated from the worker's own formula, because Alpaca had not posted it yet.
- **Peak:** consolidated one-minute highs for whole minutes, single trades for the first and last minute.
- **Bands** were fixed before the results, from the 2026-12-02 report's own edges. "bp" is a hundredth of a percent.
- **Settings** were the same on all 8 days: stop 1%, take-profit out of reach (uncapped trail), trail from +0.50% at 1% distance, capped 0.20%. The 13 partly bought entries were not trailed.
- **Scripts:** `builds/session-tools/trade-costs-fetch.mjs` (reads, with its limits and how to add a day), `trade-costs.mjs` (the tables, no network) and `trade-costs-core.mjs` (the arithmetic, which stops if any trade's parts do not add up).

## Thursday 2026-12-31: 500 dollars a position

Added on Friday 2027-01-01 by the builder with the same scripts and method; not separately reviewed. Measured unless marked. The older days were not read again.

**The round trip cost 0.086% of the money traded, against 0.073% for the 250-dollar days.** One day cannot show that the size made the difference.

| | 500 dollars (1 day) | 250 dollars (8 days) |
|---|---:|---:|
| Trades / dollars bought | 62 / 26,122.30 | 488 / 99,360.55 |
| Buying spread | -0.052% | -0.039% |
| Price movement | -0.371% | +0.025% |
| Selling spread | -0.020% | -0.019% |
| Stop slippage | -0.012% | -0.013% |
| **Result before fees** | **-0.455% (-118.96 dollars)** | -0.046% (-45.86 dollars) |
| Fees (Thursday's 0.55 dollars estimated) | -0.002% | -0.002% |
| **Round-trip cost** | **-0.086% (-22.54 dollars)** | **-0.073%** (-72.43 dollars) |
| Cents on an average trade | 36.3 (421 dollars) | 14.8 (204 dollars) |

- **It is inside the normal spread of days.** The eight 250-dollar days ran from 0.053% to 0.095% each.
- **The likely reason is dearer stocks, not larger orders** (inferred). The list's price ceiling follows the position size, so it rose from 250 to 500 dollars. The 17 trades in stocks over 250 dollars, which could not have been listed before, cost 0.117%. The other 45 cost 0.077%, close to 0.073%.
- **Almost all of the day's loss was price movement:** -96.97 of -118.96 dollars. That is the market and the placeholder's entries, not cost.
- **Stops:** 30 trades sold 219 shares by a stop, 3.06 dollars below the stop price in all. The worst was 0.46 (DDOG).
- **Up, and still lost:** 25 trades were up at least 0.5%; 9 of them lost, 14.72 dollars. Of the 8 up at least 1%, none lost.
- **Time without a stop:** 90 shares in 11 trades were sold in such a gap, none below the old stop.

**How little one day can show:** the middle 95% for Thursday's cost, drawing stocks again, is 0.063% to 0.112% (estimated), which includes 0.073%. It leaves out how much days differ, so the true range is wider. Nothing here shows what 500 dollars costs live: paper does not model an order's effect on the price. Several more days at 500 would be needed before comparing the two sizes.

The rest of this file is the script's own output: every breakdown, then every trade, first for the 250-dollar days and then for Thursday.

---

# Group: 250 dollars a position (2026-12-18, 2026-12-21, 2026-12-22, 2026-12-23, 2026-12-24, 2026-12-28, 2026-12-29, 2026-12-30)

## Check: each day's trades against the fills

| Day | Fills | Entries sent | Trades | Bought ($) | Result from the trades ($) | Fills' cash flow ($) | Fees ($) |
|---|---:|---:|---:|---:|---:|---:|---:|
| 2026-12-18 | 199 | 67 | 64 | 13456.42 | 18.7800 | 18.7800 | 0.29 |
| 2026-12-21 | 201 | 58 | 57 | 11448.46 | -14.2200 | -14.2200 | 0.25 |
| 2026-12-22 | 207 | 70 | 70 | 13740.25 | -18.1000 | -18.1000 | 0.30 |
| 2026-12-23 | 241 | 82 | 82 | 16558.93 | -8.5000 | -8.5000 | 0.36 |
| 2026-12-24 | 92 | 30 | 30 | 6139.63 | 29.8300 | 29.8300 | 0.14 |
| 2026-12-28 | 189 | 56 | 55 | 11369.96 | 5.6100 | 5.6100 | 0.25 |
| 2026-12-29 | 230 | 68 | 67 | 14413.04 | -36.1300 | -36.1300 | 0.31 |
| 2026-12-30 | 186 | 63 | 63 | 12233.86 | -23.1300 | -23.1300 | 0.27 (estimated) |
| **All** | 1545 | 494 | 488 | 99360.55 | -45.8600 | -45.8600 | 2.17 |

## The parts, all trades

| Part | Dollars | Cents a trade, average | Cents a trade, median | Percent of the money traded | Percent, median trade |
|---|---:|---:|---:|---:|---:|
| Buying spread | -38.94 | -8.0 | -6.5 | -0.039% | -0.032% |
| Price movement | 24.39 | 5.0 | -2.0 | 0.025% | -0.010% |
| Selling spread | -18.64 | -3.8 | -2.0 | -0.019% | -0.011% |
| Stop slippage | -12.68 | -2.6 | 0.0 | -0.013% | 0.000% |
| Result before fees | -45.86 | -9.4 | -17.0 | -0.046% | -0.081% |
| Fees | -2.17 | -0.4 | -0.5 | -0.002% | -0.002% |
| Result after fees | -48.03 | -9.8 | -17.5 | -0.048% | -0.083% |
| Round-trip cost (both spreads, stop slippage, fees) | -72.43 | -14.8 | -11.5 | -0.073% | -0.056% |
| The same cost, middle to middle (see the note) | -75.06 | -15.4 | -13.2 | -0.076% | -0.066% |

Won 221, lost 264, even 3. Median trade: 213.53 dollars, 2 shares; 198 trades of 1 share. Bought in pieces 190, sold in pieces 189. Median spread at the buy 6.4 bp.

Stop slippage: 190 trades, 1096 shares. Total -12.68; spread -15.31; the price moving 2.63. As a percent of those shares' buy value (39182): -0.032%, -0.039%, 0.007%. Median a trade, cents: -4.5, -7.5, 1.0.
Of the price moving, stop to middle at the trigger 2.85, and trigger to fill -0.22 (190 trades with both).
Worst five: 12-22 LSCC -0.67; 12-29 RGTI -0.49; 12-23 LSCC -0.40; 12-23 CBRS -0.37; 12-24 SMCI -0.32.

## How sure: the middle 95% when whole days, or a day's trades in one stock, are drawn again

| Figure, percent of the money traded | Measured | Days drawn again | Day and stock drawn again | Lowest day | Highest day |
|---|---:|---|---|---:|---:|
| Buying spread | -0.039% | -0.042% to -0.036% | -0.043% to -0.036% | -0.046% | -0.030% |
| Price movement | 0.025% | -0.074% to 0.154% | -0.048% to 0.098% | -0.184% | 0.537% |
| Selling spread | -0.019% | -0.022% to -0.016% | -0.021% to -0.016% | -0.027% | -0.014% |
| Stop slippage | -0.013% | -0.015% to -0.010% | -0.016% to -0.010% | -0.020% | -0.006% |
| Result before fees | -0.046% | -0.145% to 0.085% | -0.120% to 0.028% | -0.251% | 0.486% |
| Fees | -0.002% | -0.002% to -0.002% | -0.002% to -0.002% | -0.002% | -0.002% |
| Result after fees | -0.048% | -0.148% to 0.082% | -0.122% to 0.026% | -0.253% | 0.484% |
| Round-trip cost | -0.073% | -0.080% to -0.066% | -0.079% to -0.067% | -0.095% | -0.053% |
| Round-trip cost, middle to middle | -0.076% | -0.082% to -0.068% | -0.082% to -0.070% | -0.095% | -0.055% |

8 days, 341 pairs of a day and a stock, 155 stocks.
One trade's result varies by 0.81% (standard deviation). If trades were independent, an average edge of 0.05% would take about 1058 trades to stand 2 standard errors from zero, 0.10% about 265, 0.20% about 67 (estimated).
Shares sold: 2193. The FINRA fee, back from 2027-01-01 at 0.000195 dollars a share, would have added 0.43 dollars (0.0004%; estimated).

## Breakdowns

Each cell: dollars, and in brackets the percent of that row's money traded.

### By day

| | Trades | Money traded ($) | Buying spread | Price movement | Selling spread | Stop slippage | Result before fees | Fees | Round-trip cost |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 2026-12-18 | 64 | 13456 | -5.74 (-0.043%) | 28.20 (0.210%) | -2.30 (-0.017%) | -1.38 (-0.010%) | 18.78 (0.140%) | -0.29 (-0.002%) | -9.71 (-0.072%) |
| 2026-12-21 | 57 | 11448 | -4.24 (-0.037%) | -7.12 (-0.062%) | -1.79 (-0.016%) | -1.08 (-0.009%) | -14.22 (-0.124%) | -0.25 (-0.002%) | -7.35 (-0.064%) |
| 2026-12-22 | 70 | 13740 | -5.43 (-0.040%) | -8.36 (-0.061%) | -2.22 (-0.016%) | -2.09 (-0.015%) | -18.10 (-0.132%) | -0.30 (-0.002%) | -10.04 (-0.073%) |
| 2026-12-23 | 82 | 16559 | -6.56 (-0.040%) | 4.48 (0.027%) | -4.13 (-0.025%) | -2.29 (-0.014%) | -8.50 (-0.051%) | -0.36 (-0.002%) | -13.34 (-0.081%) |
| 2026-12-24 | 30 | 6140 | -1.82 (-0.030%) | 32.97 (0.537%) | -0.96 (-0.016%) | -0.35 (-0.006%) | 29.83 (0.486%) | -0.14 (-0.002%) | -3.28 (-0.053%) |
| 2026-12-28 | 55 | 11370 | -3.83 (-0.034%) | 12.45 (0.109%) | -1.97 (-0.017%) | -1.03 (-0.009%) | 5.61 (0.049%) | -0.25 (-0.002%) | -7.09 (-0.062%) |
| 2026-12-29 | 67 | 14413 | -5.63 (-0.039%) | -26.50 (-0.184%) | -1.98 (-0.014%) | -2.01 (-0.014%) | -36.13 (-0.251%) | -0.31 (-0.002%) | -9.93 (-0.069%) |
| 2026-12-30 | 63 | 12234 | -5.68 (-0.046%) | -11.72 (-0.096%) | -3.28 (-0.027%) | -2.45 (-0.020%) | -23.13 (-0.189%) | -0.27 (-0.002%) | -11.68 (-0.095%) |

### By session (by the time of the signal)

| | Trades | Money traded ($) | Buying spread | Price movement | Selling spread | Stop slippage | Result before fees | Fees | Round-trip cost |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| session 1 | 286 | 56647 | -23.41 (-0.041%) | 36.92 (0.065%) | -8.86 (-0.016%) | -9.77 (-0.017%) | -5.11 (-0.009%) | -1.24 (-0.002%) | -43.27 (-0.076%) |
| session 2 | 136 | 28867 | -10.06 (-0.035%) | -15.60 (-0.054%) | -7.04 (-0.024%) | -2.06 (-0.007%) | -34.76 (-0.120%) | -0.63 (-0.002%) | -19.79 (-0.069%) |
| session 3 | 66 | 13846 | -5.47 (-0.040%) | 3.08 (0.022%) | -2.74 (-0.020%) | -0.85 (-0.006%) | -5.99 (-0.043%) | -0.30 (-0.002%) | -9.37 (-0.068%) |

### By day and session

| | Trades | Money traded ($) | Buying spread | Price movement | Selling spread | Stop slippage | Result before fees | Fees | Round-trip cost |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 2026-12-18, session 1 | 33 | 6739 | -3.48 (-0.052%) | 43.05 (0.639%) | -1.10 (-0.016%) | -1.10 (-0.016%) | 37.37 (0.555%) | -0.15 (-0.002%) | -5.83 (-0.087%) |
| 2026-12-18, session 2 | 31 | 6718 | -2.25 (-0.034%) | -14.86 (-0.221%) | -1.20 (-0.018%) | -0.28 (-0.004%) | -18.59 (-0.277%) | -0.14 (-0.002%) | -3.87 (-0.058%) |
| 2026-12-21, session 1 | 28 | 5461 | -2.01 (-0.037%) | 8.01 (0.147%) | -0.87 (-0.016%) | -0.57 (-0.010%) | 4.56 (0.084%) | -0.12 (-0.002%) | -3.57 (-0.065%) |
| 2026-12-21, session 2 | 15 | 2841 | -1.09 (-0.039%) | 2.27 (0.080%) | -0.65 (-0.023%) | -0.14 (-0.005%) | 0.39 (0.014%) | -0.06 (-0.002%) | -1.95 (-0.069%) |
| 2026-12-21, session 3 | 14 | 3146 | -1.13 (-0.036%) | -17.40 (-0.553%) | -0.27 (-0.009%) | -0.37 (-0.012%) | -19.17 (-0.609%) | -0.07 (-0.002%) | -1.84 (-0.058%) |
| 2026-12-22, session 1 | 28 | 5306 | -2.19 (-0.041%) | -3.79 (-0.072%) | -0.86 (-0.016%) | -1.12 (-0.021%) | -7.96 (-0.150%) | -0.12 (-0.002%) | -4.28 (-0.081%) |
| 2026-12-22, session 2 | 20 | 3956 | -1.53 (-0.039%) | -14.88 (-0.376%) | -0.59 (-0.015%) | -0.64 (-0.016%) | -17.65 (-0.446%) | -0.09 (-0.002%) | -2.86 (-0.072%) |
| 2026-12-22, session 3 | 22 | 4477 | -1.72 (-0.038%) | 10.32 (0.230%) | -0.77 (-0.017%) | -0.33 (-0.007%) | 7.51 (0.168%) | -0.10 (-0.002%) | -2.91 (-0.065%) |
| 2026-12-23, session 1 | 37 | 6857 | -2.96 (-0.043%) | -10.40 (-0.152%) | -1.18 (-0.017%) | -1.71 (-0.025%) | -16.26 (-0.237%) | -0.15 (-0.002%) | -6.00 (-0.088%) |
| 2026-12-23, session 2 | 25 | 5578 | -1.77 (-0.032%) | 7.59 (0.136%) | -1.68 (-0.030%) | -0.41 (-0.007%) | 3.73 (0.067%) | -0.12 (-0.002%) | -3.98 (-0.071%) |
| 2026-12-23, session 3 | 20 | 4124 | -1.82 (-0.044%) | 7.29 (0.177%) | -1.27 (-0.031%) | -0.17 (-0.004%) | 4.03 (0.098%) | -0.09 (-0.002%) | -3.35 (-0.081%) |
| 2026-12-24, session 1 | 30 | 6140 | -1.82 (-0.030%) | 32.97 (0.537%) | -0.96 (-0.016%) | -0.35 (-0.006%) | 29.83 (0.486%) | -0.14 (-0.002%) | -3.28 (-0.053%) |
| 2026-12-28, session 1 | 36 | 7200 | -2.35 (-0.033%) | 0.54 (0.008%) | -0.86 (-0.012%) | -0.87 (-0.012%) | -3.54 (-0.049%) | -0.16 (-0.002%) | -4.24 (-0.059%) |
| 2026-12-28, session 2 | 12 | 2728 | -0.99 (-0.036%) | 8.09 (0.297%) | -0.80 (-0.029%) | -0.13 (-0.005%) | 6.17 (0.226%) | -0.06 (-0.002%) | -1.98 (-0.073%) |
| 2026-12-28, session 3 | 7 | 1442 | -0.50 (-0.035%) | 3.81 (0.265%) | -0.30 (-0.021%) | -0.03 (-0.002%) | 2.98 (0.207%) | -0.03 (-0.002%) | -0.87 (-0.060%) |
| 2026-12-29, session 1 | 47 | 9931 | -4.01 (-0.040%) | -20.45 (-0.206%) | -1.25 (-0.013%) | -1.60 (-0.016%) | -27.31 (-0.275%) | -0.21 (-0.002%) | -7.07 (-0.071%) |
| 2026-12-29, session 2 | 17 | 3825 | -1.31 (-0.034%) | -5.09 (-0.133%) | -0.61 (-0.016%) | -0.46 (-0.012%) | -7.48 (-0.196%) | -0.08 (-0.002%) | -2.47 (-0.065%) |
| 2026-12-29, session 3 | 3 | 657 | -0.31 (-0.047%) | -0.95 (-0.145%) | -0.13 (-0.019%) | 0.05 (0.008%) | -1.34 (-0.204%) | -0.01 (-0.002%) | -0.40 (-0.061%) |
| 2026-12-30, session 1 | 47 | 9013 | -4.58 (-0.051%) | -13.00 (-0.144%) | -1.76 (-0.020%) | -2.45 (-0.027%) | -21.80 (-0.242%) | -0.20 (-0.002%) | -9.00 (-0.100%) |
| 2026-12-30, session 2 | 16 | 3221 | -1.09 (-0.034%) | 1.28 (0.040%) | -1.51 (-0.047%) | 0.00 (0.000%) | -1.33 (-0.041%) | -0.07 (-0.002%) | -2.68 (-0.083%) |

### By how it was sold

| | Trades | Money traded ($) | Buying spread | Price movement | Selling spread | Stop slippage | Result before fees | Fees | Round-trip cost |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| first stop | 106 | 21626 | -9.36 (-0.043%) | -215.18 (-0.995%) | 0.00 (0.000%) | -7.50 (-0.035%) | -232.03 (-1.073%) | -0.47 (-0.002%) | -17.32 (-0.080%) |
| raised stop | 84 | 17557 | -7.05 (-0.040%) | 58.70 (0.334%) | 0.00 (0.000%) | -5.18 (-0.030%) | 46.47 (0.265%) | -0.39 (-0.002%) | -12.62 (-0.072%) |
| close-out | 293 | 58993 | -22.18 (-0.038%) | 181.91 (0.308%) | -18.30 (-0.031%) | 0.00 (0.000%) | 141.43 (0.240%) | -1.29 (-0.002%) | -41.77 (-0.071%) |
| market sale | 2 | 472 | -0.14 (-0.029%) | -0.29 (-0.061%) | -0.15 (-0.033%) | 0.00 (0.000%) | -0.58 (-0.123%) | -0.01 (-0.002%) | -0.30 (-0.064%) |
| more than one way | 3 | 714 | -0.21 (-0.030%) | -0.75 (-0.105%) | -0.18 (-0.026%) | 0.00 (0.000%) | -1.15 (-0.161%) | -0.02 (-0.002%) | -0.42 (-0.058%) |

### Session 1: the 9:00 and 9:01 minutes against the rest

| | Trades | Money traded ($) | Buying spread | Price movement | Selling spread | Stop slippage | Result before fees | Fees | Round-trip cost |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 9:00 and 9:01 | 163 | 31356 | -13.36 (-0.043%) | 32.14 (0.102%) | -3.58 (-0.011%) | -6.19 (-0.020%) | 9.02 (0.029%) | -0.69 (-0.002%) | -23.81 (-0.076%) |
| 9:00 alone | 114 | 21700 | -8.96 (-0.041%) | 36.38 (0.168%) | -2.15 (-0.010%) | -3.52 (-0.016%) | 21.74 (0.100%) | -0.48 (-0.002%) | -15.12 (-0.070%) |
| 9:01 alone | 49 | 9656 | -4.39 (-0.045%) | -4.24 (-0.044%) | -1.42 (-0.015%) | -2.67 (-0.028%) | -12.72 (-0.132%) | -0.21 (-0.002%) | -8.69 (-0.090%) |
| the rest of session 1 | 123 | 25291 | -10.05 (-0.040%) | 4.78 (0.019%) | -5.28 (-0.021%) | -3.58 (-0.014%) | -14.13 (-0.056%) | -0.55 (-0.002%) | -19.46 (-0.077%) |

### By the consolidated spread at the buy

| | Trades | Money traded ($) | Buying spread | Price movement | Selling spread | Stop slippage | Result before fees | Fees | Round-trip cost |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| narrow, under 10 bp | 366 | 75215 | -18.62 (-0.025%) | -17.77 (-0.024%) | -10.74 (-0.014%) | -6.60 (-0.009%) | -53.74 (-0.071%) | -1.64 (-0.002%) | -37.61 (-0.050%) |
| medium, 10 to 25 bp | 106 | 20988 | -15.09 (-0.072%) | 30.36 (0.145%) | -6.32 (-0.030%) | -3.87 (-0.018%) | 5.09 (0.024%) | -0.46 (-0.002%) | -25.73 (-0.123%) |
| wide, 25 bp and over | 16 | 3158 | -5.23 (-0.166%) | 11.80 (0.374%) | -1.57 (-0.050%) | -2.21 (-0.070%) | 2.79 (0.088%) | -0.07 (-0.002%) | -9.08 (-0.288%) |

### By share price

| | Trades | Money traded ($) | Buying spread | Price movement | Selling spread | Stop slippage | Result before fees | Fees | Round-trip cost |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| under 20 dollars | 53 | 12726 | -5.10 (-0.040%) | -12.74 (-0.100%) | -1.79 (-0.014%) | -0.92 (-0.007%) | -20.56 (-0.162%) | -0.28 (-0.002%) | -8.09 (-0.064%) |
| 20 to 50 | 95 | 21540 | -5.92 (-0.027%) | 20.87 (0.097%) | -2.46 (-0.011%) | -2.27 (-0.011%) | 10.23 (0.047%) | -0.47 (-0.002%) | -11.11 (-0.052%) |
| 50 to 100 | 114 | 23270 | -5.67 (-0.024%) | 3.35 (0.014%) | -2.98 (-0.013%) | -2.52 (-0.011%) | -7.83 (-0.034%) | -0.51 (-0.002%) | -11.68 (-0.050%) |
| 100 and over | 226 | 41825 | -22.25 (-0.053%) | 12.93 (0.031%) | -11.40 (-0.027%) | -6.97 (-0.017%) | -27.70 (-0.066%) | -0.91 (-0.002%) | -41.54 (-0.099%) |

### By shares bought

| | Trades | Money traded ($) | Buying spread | Price movement | Selling spread | Stop slippage | Result before fees | Fees | Round-trip cost |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 share | 198 | 35310 | -18.84 (-0.053%) | 14.51 (0.041%) | -9.53 (-0.027%) | -6.80 (-0.019%) | -20.66 (-0.059%) | -0.77 (-0.002%) | -35.94 (-0.102%) |
| 2 to 4 | 145 | 30126 | -9.15 (-0.030%) | 2.75 (0.009%) | -4.89 (-0.016%) | -2.69 (-0.009%) | -13.98 (-0.046%) | -0.66 (-0.002%) | -17.39 (-0.058%) |
| 5 and over | 145 | 33924 | -10.96 (-0.032%) | 7.13 (0.021%) | -4.21 (-0.012%) | -3.19 (-0.009%) | -11.22 (-0.033%) | -0.74 (-0.002%) | -19.09 (-0.056%) |

## The buy price against the signal price (outside the sum)

| | Dollars | Cents a trade, average | Percent of the money traded | Percent, median trade |
|---|---:|---:|---:|---:|
| Buy price above the signal price | 35.77 | 7.3 | 0.036% | 0.025% |
| of it, the buying spread | 38.94 | 8.0 | 0.039% | 0.032% |
| of it, the middle price moving from the signal to the buy | 4.19 | 0.9 | 0.004% | 0.000% |
| of it, where the signal's print sat against the middle | -7.36 | -1.5 | -0.007% | 0.000% |

488 of 488 trades have a matched signal print. Slip: 90th percentile 0.097%, worst 0.226%, lowest -0.077%; 0 over 0.5%.

## Up, and still lost

| Up at least | Trades up that much | Of them lost | Their result before fees ($) | Their average loss ($) | Median loss (percent) | How they were sold |
|---|---:|---:|---:|---:|---:|---|
| 0.25% | 327 | 116 | -129.40 | -1.12 | -0.454% | first stop 35, raised stop 40, close-out 39, more than one way 2 |
| 0.50% | 226 | 52 | -36.56 | -0.70 | -0.333% | raised stop 40, first stop 2, close-out 10 |
| 1.00% | 116 | 12 | -6.56 | -0.55 | -0.158% | first stop 2, close-out 1, raised stop 9 |
| 2.00% | 28 | 0 | 0.00 |  |  |  |

Trades with no peak read: 0. Trades whose stop was raised: 206; of them with a peak under 0.4% above the buy price: 0.
Median peak above the buy price: 0.452%. Losing trades that were never up 0.25%: 148 of 264.

## Shares sold while no stop was in place

| | Trades | Shares | Median time without a stop (s) | Longest (s) | Sale against the old stop, net ($) | Only shares sold below it ($) | Shares below it | Middle price, from the stop's end to the sale ($) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| All | 113 | 368 | 1.33 | 24.03 | 111.77 | 0.00 | 0 | -0.36 |
| Close-out moves | 111 | 341 | 1.31 | 4.51 | 106.15 | 0.00 | 0 | -0.10 |
| Market sales | 5 | 27 | 5.05 | 24.03 | 5.62 | 0.00 | 0 | -0.27 |
| Without a stop for 1 s or more | 82 | 240 | 1.52 | 24.03 | 75.66 | 0.00 | 0 | -0.21 |

Sold below the old stop: none.
Fills without a stop whose middle price could not be read at the stop's end: 0.

## Do paper fills sit on the quote?

Shares bought exactly at the consolidated ask at that moment: 95%. Shares sold exactly at the bid: 96%. Trades whose buy was at or below the middle: 11 of 488. Buying spread as a share of half the quoted spread: 99%.
Signal print to first share bought: median 1.13 s, 90th percentile 2.58 s.
Stored filled quantity differs from Alpaca's fills: 1 (20261229-RBLX-1 stored 1, bought 2).
Entries sent 494, no share bought 6 (12-18 LSCC 09:00:03; 12-18 SHOP 09:00:05; 12-18 CCL 09:00:07; 12-21 TWLO 09:00:21; 12-28 VIK 09:45:06; 12-29 MSTR 09:00:16); partly bought and the rest cancelled 13.

## Capped entries against market orders (2026-12-01, 2026-12-02, entries from 9:00 AM CT on)

| | Entries | Buy above signal, percent of money | Median | 90th percentile | Worst | Over 0.5% | Buying spread, percent of money | Median | Median quoted spread (bp) | Middle moving, signal to buy, percent of money |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Capped, all | 488 | 0.036% | 0.025% | 0.097% | 0.226% | 0 | 0.039% | 0.032% | 6.4 | 0.004% |
| Market, from 9:00 | 191 | 0.312% | 0.133% | 0.793% | 4.337% | 39 | 0.310% | 0.141% | 28.2 | 0.043% |
| Market, from 9:00, without JEM | 119 | 0.094% | 0.061% | 0.260% | 0.782% | 1 | 0.095% | 0.064% | 13.5 | 0.011% |
| Capped, narrow, under 10 bp | 366 | 0.026% | 0.020% | 0.068% | 0.226% | 0 | 0.025% | 0.023% | 4.6 | 0.007% |
| Market, narrow, under 10 bp | 49 | 0.142% | 0.036% | 0.076% | 4.337% | 1 | 0.031% | 0.036% | 7.1 | 0.116% |
| Capped, medium, 10 to 25 bp | 106 | 0.057% | 0.059% | 0.110% | 0.159% | 0 | 0.072% | 0.070% | 14.1 | -0.001% |
| Market, medium, 10 to 25 bp | 41 | 0.065% | 0.064% | 0.138% | 0.869% | 1 | 0.108% | 0.076% | 15.2 | -0.035% |
| Capped, wide, 25 bp and over | 16 | 0.133% | 0.133% | 0.193% | 0.201% | 0 | 0.166% | 0.148% | 29.7 | -0.017% |
| Market, wide, 25 bp and over | 101 | 0.495% | 0.391% | 1.068% | 2.353% | 37 | 0.528% | 0.454% | 91.2 | 0.039% |

Market orders by day: 2026-12-01 40, 2026-12-02 151; JEM is 72 of 191.

## Every part for every group: dollars, cents a trade (average, median), percent (total, median)


### By day

| Group | Part | Dollars | Cents, average | Cents, median | Percent | Percent, median |
|---|---|---:|---:|---:|---:|---:|
| 2026-12-18 (64) | Buying spread | -5.74 | -9.0 | -6.8 | -0.043% | -0.034% |
| 2026-12-18 (64) | Price movement | 28.20 | 44.1 | 24.0 | 0.210% | 0.104% |
| 2026-12-18 (64) | Selling spread | -2.30 | -3.6 | -2.0 | -0.017% | -0.010% |
| 2026-12-18 (64) | Stop slippage | -1.38 | -2.2 | 0.0 | -0.010% | 0.000% |
| 2026-12-18 (64) | Result before fees | 18.78 | 29.3 | 18.0 | 0.140% | 0.080% |
| 2026-12-18 (64) | Fees | -0.29 | -0.5 | -0.5 | -0.002% | -0.002% |
| 2026-12-18 (64) | Round-trip cost | -9.71 | -15.2 | -12.2 | -0.072% | -0.055% |
| 2026-12-21 (57) | Buying spread | -4.24 | -7.4 | -7.0 | -0.037% | -0.032% |
| 2026-12-21 (57) | Price movement | -7.12 | -12.5 | 10.5 | -0.062% | 0.050% |
| 2026-12-21 (57) | Selling spread | -1.79 | -3.1 | -2.0 | -0.016% | -0.011% |
| 2026-12-21 (57) | Stop slippage | -1.08 | -1.9 | 0.0 | -0.009% | 0.000% |
| 2026-12-21 (57) | Result before fees | -14.22 | -24.9 | -8.0 | -0.124% | -0.050% |
| 2026-12-21 (57) | Fees | -0.25 | -0.4 | -0.4 | -0.002% | -0.002% |
| 2026-12-21 (57) | Round-trip cost | -7.35 | -12.9 | -11.5 | -0.064% | -0.048% |
| 2026-12-22 (70) | Buying spread | -5.43 | -7.8 | -6.0 | -0.040% | -0.029% |
| 2026-12-22 (70) | Price movement | -8.36 | -11.9 | -9.8 | -0.061% | -0.041% |
| 2026-12-22 (70) | Selling spread | -2.22 | -3.2 | -1.8 | -0.016% | -0.011% |
| 2026-12-22 (70) | Stop slippage | -2.09 | -3.0 | 0.0 | -0.015% | 0.000% |
| 2026-12-22 (70) | Result before fees | -18.10 | -25.9 | -22.0 | -0.132% | -0.113% |
| 2026-12-22 (70) | Fees | -0.30 | -0.4 | -0.4 | -0.002% | -0.002% |
| 2026-12-22 (70) | Round-trip cost | -10.04 | -14.3 | -10.7 | -0.073% | -0.052% |
| 2026-12-23 (82) | Buying spread | -6.56 | -8.0 | -6.5 | -0.040% | -0.034% |
| 2026-12-23 (82) | Price movement | 4.48 | 5.5 | 19.8 | 0.027% | 0.106% |
| 2026-12-23 (82) | Selling spread | -4.13 | -5.0 | -3.0 | -0.025% | -0.013% |
| 2026-12-23 (82) | Stop slippage | -2.29 | -2.8 | 0.0 | -0.014% | 0.000% |
| 2026-12-23 (82) | Result before fees | -8.50 | -10.4 | 12.0 | -0.051% | 0.060% |
| 2026-12-23 (82) | Fees | -0.36 | -0.4 | -0.5 | -0.002% | -0.002% |
| 2026-12-23 (82) | Round-trip cost | -13.34 | -16.3 | -12.7 | -0.081% | -0.060% |
| 2026-12-24 (30) | Buying spread | -1.82 | -6.1 | -4.0 | -0.030% | -0.019% |
| 2026-12-24 (30) | Price movement | 32.97 | 109.9 | 60.0 | 0.537% | 0.354% |
| 2026-12-24 (30) | Selling spread | -0.96 | -3.2 | -2.0 | -0.016% | -0.009% |
| 2026-12-24 (30) | Stop slippage | -0.35 | -1.2 | 0.0 | -0.006% | 0.000% |
| 2026-12-24 (30) | Result before fees | 29.83 | 99.4 | 45.5 | 0.486% | 0.251% |
| 2026-12-24 (30) | Fees | -0.14 | -0.5 | -0.5 | -0.002% | -0.002% |
| 2026-12-24 (30) | Round-trip cost | -3.28 | -10.9 | -9.6 | -0.053% | -0.042% |
| 2026-12-28 (55) | Buying spread | -3.83 | -7.0 | -6.0 | -0.034% | -0.030% |
| 2026-12-28 (55) | Price movement | 12.45 | 22.6 | -14.0 | 0.109% | -0.077% |
| 2026-12-28 (55) | Selling spread | -1.97 | -3.6 | -3.0 | -0.017% | -0.013% |
| 2026-12-28 (55) | Stop slippage | -1.03 | -1.9 | 0.0 | -0.009% | 0.000% |
| 2026-12-28 (55) | Result before fees | 5.61 | 10.2 | -18.0 | 0.049% | -0.097% |
| 2026-12-28 (55) | Fees | -0.25 | -0.5 | -0.5 | -0.002% | -0.002% |
| 2026-12-28 (55) | Round-trip cost | -7.09 | -12.9 | -11.0 | -0.062% | -0.047% |
| 2026-12-29 (67) | Buying spread | -5.63 | -8.4 | -7.0 | -0.039% | -0.035% |
| 2026-12-29 (67) | Price movement | -26.50 | -39.6 | -29.0 | -0.184% | -0.178% |
| 2026-12-29 (67) | Selling spread | -1.98 | -3.0 | 0.0 | -0.014% | 0.000% |
| 2026-12-29 (67) | Stop slippage | -2.01 | -3.0 | 0.0 | -0.014% | 0.000% |
| 2026-12-29 (67) | Result before fees | -36.13 | -53.9 | -42.0 | -0.251% | -0.244% |
| 2026-12-29 (67) | Fees | -0.31 | -0.5 | -0.5 | -0.002% | -0.002% |
| 2026-12-29 (67) | Round-trip cost | -9.93 | -14.8 | -10.5 | -0.069% | -0.047% |
| 2026-12-30 (63) | Buying spread | -5.68 | -9.0 | -7.0 | -0.046% | -0.035% |
| 2026-12-30 (63) | Price movement | -11.72 | -18.6 | -24.5 | -0.096% | -0.117% |
| 2026-12-30 (63) | Selling spread | -3.28 | -5.2 | -2.0 | -0.027% | -0.013% |
| 2026-12-30 (63) | Stop slippage | -2.45 | -3.9 | 0.0 | -0.020% | 0.000% |
| 2026-12-30 (63) | Result before fees | -23.13 | -36.7 | -42.0 | -0.189% | -0.203% |
| 2026-12-30 (63) | Fees | -0.27 | -0.4 | -0.4 | -0.002% | -0.002% |
| 2026-12-30 (63) | Round-trip cost | -11.68 | -18.5 | -17.5 | -0.095% | -0.083% |

### By session (by the time of the signal)

| Group | Part | Dollars | Cents, average | Cents, median | Percent | Percent, median |
|---|---|---:|---:|---:|---:|---:|
| session 1 (286) | Buying spread | -23.41 | -8.2 | -6.5 | -0.041% | -0.031% |
| session 1 (286) | Price movement | 36.92 | 12.9 | -10.8 | 0.065% | -0.052% |
| session 1 (286) | Selling spread | -8.86 | -3.1 | -1.0 | -0.016% | -0.007% |
| session 1 (286) | Stop slippage | -9.77 | -3.4 | 0.0 | -0.017% | 0.000% |
| session 1 (286) | Result before fees | -5.11 | -1.8 | -21.5 | -0.009% | -0.107% |
| session 1 (286) | Fees | -1.24 | -0.4 | -0.5 | -0.002% | -0.002% |
| session 1 (286) | Round-trip cost | -43.27 | -15.1 | -11.4 | -0.076% | -0.053% |
| session 2 (136) | Buying spread | -10.06 | -7.4 | -6.5 | -0.035% | -0.032% |
| session 2 (136) | Price movement | -15.60 | -11.5 | 1.5 | -0.054% | 0.007% |
| session 2 (136) | Selling spread | -7.04 | -5.2 | -3.5 | -0.024% | -0.016% |
| session 2 (136) | Stop slippage | -2.06 | -1.5 | 0.0 | -0.007% | 0.000% |
| session 2 (136) | Result before fees | -34.76 | -25.6 | -17.0 | -0.120% | -0.071% |
| session 2 (136) | Fees | -0.63 | -0.5 | -0.5 | -0.002% | -0.002% |
| session 2 (136) | Round-trip cost | -19.79 | -14.5 | -11.5 | -0.069% | -0.058% |
| session 3 (66) | Buying spread | -5.47 | -8.3 | -7.8 | -0.040% | -0.036% |
| session 3 (66) | Price movement | 3.08 | 4.7 | 22.5 | 0.022% | 0.124% |
| session 3 (66) | Selling spread | -2.74 | -4.2 | -3.0 | -0.020% | -0.014% |
| session 3 (66) | Stop slippage | -0.85 | -1.3 | 0.0 | -0.006% | 0.000% |
| session 3 (66) | Result before fees | -5.99 | -9.1 | 13.5 | -0.043% | 0.070% |
| session 3 (66) | Fees | -0.30 | -0.5 | -0.5 | -0.002% | -0.002% |
| session 3 (66) | Round-trip cost | -9.37 | -14.2 | -12.2 | -0.068% | -0.062% |

### By day and session

| Group | Part | Dollars | Cents, average | Cents, median | Percent | Percent, median |
|---|---|---:|---:|---:|---:|---:|
| 2026-12-18, session 1 (33) | Buying spread | -3.48 | -10.5 | -7.0 | -0.052% | -0.037% |
| 2026-12-18, session 1 (33) | Price movement | 43.05 | 130.5 | 102.5 | 0.639% | 0.775% |
| 2026-12-18, session 1 (33) | Selling spread | -1.10 | -3.3 | -1.5 | -0.016% | -0.010% |
| 2026-12-18, session 1 (33) | Stop slippage | -1.10 | -3.3 | 0.0 | -0.016% | 0.000% |
| 2026-12-18, session 1 (33) | Result before fees | 37.37 | 113.2 | 87.0 | 0.555% | 0.672% |
| 2026-12-18, session 1 (33) | Fees | -0.15 | -0.4 | -0.5 | -0.002% | -0.002% |
| 2026-12-18, session 1 (33) | Round-trip cost | -5.83 | -17.7 | -13.0 | -0.087% | -0.066% |
| 2026-12-18, session 2 (31) | Buying spread | -2.25 | -7.3 | -6.5 | -0.034% | -0.028% |
| 2026-12-18, session 2 (31) | Price movement | -14.86 | -47.9 | -88.5 | -0.221% | -0.411% |
| 2026-12-18, session 2 (31) | Selling spread | -1.20 | -3.9 | -2.5 | -0.018% | -0.011% |
| 2026-12-18, session 2 (31) | Stop slippage | -0.28 | -0.9 | 0.0 | -0.004% | 0.000% |
| 2026-12-18, session 2 (31) | Result before fees | -18.59 | -60.0 | -91.0 | -0.277% | -0.423% |
| 2026-12-18, session 2 (31) | Fees | -0.14 | -0.5 | -0.5 | -0.002% | -0.002% |
| 2026-12-18, session 2 (31) | Round-trip cost | -3.87 | -12.5 | -9.9 | -0.058% | -0.048% |
| 2026-12-21, session 1 (28) | Buying spread | -2.01 | -7.2 | -6.8 | -0.037% | -0.030% |
| 2026-12-21, session 1 (28) | Price movement | 8.01 | 28.6 | 22.0 | 0.147% | 0.106% |
| 2026-12-21, session 1 (28) | Selling spread | -0.87 | -3.1 | -2.5 | -0.016% | -0.013% |
| 2026-12-21, session 1 (28) | Stop slippage | -0.57 | -2.0 | 0.0 | -0.010% | 0.000% |
| 2026-12-21, session 1 (28) | Result before fees | 4.56 | 16.3 | 13.5 | 0.084% | 0.059% |
| 2026-12-21, session 1 (28) | Fees | -0.12 | -0.4 | -0.4 | -0.002% | -0.002% |
| 2026-12-21, session 1 (28) | Round-trip cost | -3.57 | -12.7 | -11.7 | -0.065% | -0.053% |
| 2026-12-21, session 2 (15) | Buying spread | -1.09 | -7.3 | -4.0 | -0.039% | -0.024% |
| 2026-12-21, session 2 (15) | Price movement | 2.27 | 15.2 | 23.0 | 0.080% | 0.103% |
| 2026-12-21, session 2 (15) | Selling spread | -0.65 | -4.3 | -3.0 | -0.023% | -0.016% |
| 2026-12-21, session 2 (15) | Stop slippage | -0.14 | -0.9 | 0.0 | -0.005% | 0.000% |
| 2026-12-21, session 2 (15) | Result before fees | 0.39 | 2.6 | 18.0 | 0.014% | 0.074% |
| 2026-12-21, session 2 (15) | Fees | -0.06 | -0.4 | -0.4 | -0.002% | -0.002% |
| 2026-12-21, session 2 (15) | Round-trip cost | -1.95 | -13.0 | -6.9 | -0.069% | -0.040% |
| 2026-12-21, session 3 (14) | Buying spread | -1.13 | -8.1 | -8.5 | -0.036% | -0.036% |
| 2026-12-21, session 3 (14) | Price movement | -17.40 | -124.3 | -232.0 | -0.553% | -0.975% |
| 2026-12-21, session 3 (14) | Selling spread | -0.27 | -1.9 | 0.0 | -0.009% | 0.000% |
| 2026-12-21, session 3 (14) | Stop slippage | -0.37 | -2.6 | 0.0 | -0.012% | 0.000% |
| 2026-12-21, session 3 (14) | Result before fees | -19.17 | -136.9 | -230.5 | -0.609% | -0.974% |
| 2026-12-21, session 3 (14) | Fees | -0.07 | -0.5 | -0.5 | -0.002% | -0.002% |
| 2026-12-21, session 3 (14) | Round-trip cost | -1.84 | -13.1 | -13.8 | -0.058% | -0.058% |
| 2026-12-22, session 1 (28) | Buying spread | -2.19 | -7.8 | -4.8 | -0.041% | -0.022% |
| 2026-12-22, session 1 (28) | Price movement | -3.79 | -13.6 | -9.8 | -0.072% | -0.041% |
| 2026-12-22, session 1 (28) | Selling spread | -0.86 | -3.1 | -2.3 | -0.016% | -0.011% |
| 2026-12-22, session 1 (28) | Stop slippage | -1.12 | -4.0 | 0.0 | -0.021% | 0.000% |
| 2026-12-22, session 1 (28) | Result before fees | -7.96 | -28.4 | -17.0 | -0.150% | -0.078% |
| 2026-12-22, session 1 (28) | Fees | -0.12 | -0.4 | -0.4 | -0.002% | -0.002% |
| 2026-12-22, session 1 (28) | Round-trip cost | -4.28 | -15.3 | -10.5 | -0.081% | -0.047% |
| 2026-12-22, session 2 (20) | Buying spread | -1.53 | -7.7 | -6.0 | -0.039% | -0.032% |
| 2026-12-22, session 2 (20) | Price movement | -14.88 | -74.4 | -120.0 | -0.376% | -0.871% |
| 2026-12-22, session 2 (20) | Selling spread | -0.59 | -3.0 | 0.0 | -0.015% | 0.000% |
| 2026-12-22, session 2 (20) | Stop slippage | -0.64 | -3.2 | 0.0 | -0.016% | 0.000% |
| 2026-12-22, session 2 (20) | Result before fees | -17.65 | -88.3 | -140.5 | -0.446% | -0.946% |
| 2026-12-22, session 2 (20) | Fees | -0.09 | -0.4 | -0.4 | -0.002% | -0.002% |
| 2026-12-22, session 2 (20) | Round-trip cost | -2.86 | -14.3 | -11.9 | -0.072% | -0.059% |
| 2026-12-22, session 3 (22) | Buying spread | -1.72 | -7.8 | -6.3 | -0.038% | -0.031% |
| 2026-12-22, session 3 (22) | Price movement | 10.32 | 46.9 | 67.0 | 0.230% | 0.313% |
| 2026-12-22, session 3 (22) | Selling spread | -0.77 | -3.5 | -1.5 | -0.017% | -0.009% |
| 2026-12-22, session 3 (22) | Stop slippage | -0.33 | -1.5 | 0.0 | -0.007% | 0.000% |
| 2026-12-22, session 3 (22) | Result before fees | 7.51 | 34.1 | 59.0 | 0.168% | 0.292% |
| 2026-12-22, session 3 (22) | Fees | -0.10 | -0.4 | -0.5 | -0.002% | -0.002% |
| 2026-12-22, session 3 (22) | Round-trip cost | -2.91 | -13.2 | -11.3 | -0.065% | -0.051% |
| 2026-12-23, session 1 (37) | Buying spread | -2.96 | -8.0 | -4.5 | -0.043% | -0.024% |
| 2026-12-23, session 1 (37) | Price movement | -10.40 | -28.1 | -21.0 | -0.152% | -0.154% |
| 2026-12-23, session 1 (37) | Selling spread | -1.18 | -3.2 | -0.5 | -0.017% | -0.003% |
| 2026-12-23, session 1 (37) | Stop slippage | -1.71 | -4.6 | 0.0 | -0.025% | 0.000% |
| 2026-12-23, session 1 (37) | Result before fees | -16.26 | -43.9 | -27.0 | -0.237% | -0.176% |
| 2026-12-23, session 1 (37) | Fees | -0.15 | -0.4 | -0.4 | -0.002% | -0.002% |
| 2026-12-23, session 1 (37) | Round-trip cost | -6.00 | -16.2 | -10.0 | -0.088% | -0.052% |
| 2026-12-23, session 2 (25) | Buying spread | -1.77 | -7.1 | -7.0 | -0.032% | -0.034% |
| 2026-12-23, session 2 (25) | Price movement | 7.59 | 30.4 | 61.0 | 0.136% | 0.264% |
| 2026-12-23, session 2 (25) | Selling spread | -1.68 | -6.7 | -5.5 | -0.030% | -0.024% |
| 2026-12-23, session 2 (25) | Stop slippage | -0.41 | -1.6 | 0.0 | -0.007% | 0.000% |
| 2026-12-23, session 2 (25) | Result before fees | 3.73 | 14.9 | 36.0 | 0.067% | 0.151% |
| 2026-12-23, session 2 (25) | Fees | -0.12 | -0.5 | -0.5 | -0.002% | -0.002% |
| 2026-12-23, session 2 (25) | Round-trip cost | -3.98 | -15.9 | -13.4 | -0.071% | -0.065% |
| 2026-12-23, session 3 (20) | Buying spread | -1.82 | -9.1 | -8.5 | -0.044% | -0.044% |
| 2026-12-23, session 3 (20) | Price movement | 7.29 | 36.5 | 44.5 | 0.177% | 0.273% |
| 2026-12-23, session 3 (20) | Selling spread | -1.27 | -6.4 | -5.5 | -0.031% | -0.028% |
| 2026-12-23, session 3 (20) | Stop slippage | -0.17 | -0.9 | 0.0 | -0.004% | 0.000% |
| 2026-12-23, session 3 (20) | Result before fees | 4.03 | 20.2 | 31.0 | 0.098% | 0.188% |
| 2026-12-23, session 3 (20) | Fees | -0.09 | -0.4 | -0.5 | -0.002% | -0.002% |
| 2026-12-23, session 3 (20) | Round-trip cost | -3.35 | -16.8 | -16.4 | -0.081% | -0.084% |
| 2026-12-24, session 1 (30) | Buying spread | -1.82 | -6.1 | -4.0 | -0.030% | -0.019% |
| 2026-12-24, session 1 (30) | Price movement | 32.97 | 109.9 | 60.0 | 0.537% | 0.354% |
| 2026-12-24, session 1 (30) | Selling spread | -0.96 | -3.2 | -2.0 | -0.016% | -0.009% |
| 2026-12-24, session 1 (30) | Stop slippage | -0.35 | -1.2 | 0.0 | -0.006% | 0.000% |
| 2026-12-24, session 1 (30) | Result before fees | 29.83 | 99.4 | 45.5 | 0.486% | 0.251% |
| 2026-12-24, session 1 (30) | Fees | -0.14 | -0.5 | -0.5 | -0.002% | -0.002% |
| 2026-12-24, session 1 (30) | Round-trip cost | -3.28 | -10.9 | -9.6 | -0.053% | -0.042% |
| 2026-12-28, session 1 (36) | Buying spread | -2.35 | -6.5 | -5.8 | -0.033% | -0.027% |
| 2026-12-28, session 1 (36) | Price movement | 0.54 | 1.5 | -19.0 | 0.008% | -0.107% |
| 2026-12-28, session 1 (36) | Selling spread | -0.86 | -2.4 | -1.0 | -0.012% | -0.006% |
| 2026-12-28, session 1 (36) | Stop slippage | -0.87 | -2.4 | 0.0 | -0.012% | 0.000% |
| 2026-12-28, session 1 (36) | Result before fees | -3.54 | -9.8 | -32.0 | -0.049% | -0.181% |
| 2026-12-28, session 1 (36) | Fees | -0.16 | -0.4 | -0.5 | -0.002% | -0.002% |
| 2026-12-28, session 1 (36) | Round-trip cost | -4.24 | -11.8 | -9.5 | -0.059% | -0.040% |
| 2026-12-28, session 2 (12) | Buying spread | -0.99 | -8.3 | -7.0 | -0.036% | -0.032% |
| 2026-12-28, session 2 (12) | Price movement | 8.09 | 67.4 | 76.8 | 0.297% | 0.341% |
| 2026-12-28, session 2 (12) | Selling spread | -0.80 | -6.7 | -5.0 | -0.029% | -0.023% |
| 2026-12-28, session 2 (12) | Stop slippage | -0.13 | -1.1 | 0.0 | -0.005% | 0.000% |
| 2026-12-28, session 2 (12) | Result before fees | 6.17 | 51.4 | 68.5 | 0.226% | 0.293% |
| 2026-12-28, session 2 (12) | Fees | -0.06 | -0.5 | -0.5 | -0.002% | -0.002% |
| 2026-12-28, session 2 (12) | Round-trip cost | -1.98 | -16.5 | -14.7 | -0.073% | -0.069% |
| 2026-12-28, session 3 (7) | Buying spread | -0.50 | -7.1 | -6.0 | -0.035% | -0.040% |
| 2026-12-28, session 3 (7) | Price movement | 3.81 | 54.5 | 82.0 | 0.265% | 0.354% |
| 2026-12-28, session 3 (7) | Selling spread | -0.30 | -4.4 | -3.0 | -0.021% | -0.022% |
| 2026-12-28, session 3 (7) | Stop slippage | -0.03 | -0.4 | 0.0 | -0.002% | 0.000% |
| 2026-12-28, session 3 (7) | Result before fees | 2.98 | 42.6 | 65.0 | 0.207% | 0.280% |
| 2026-12-28, session 3 (7) | Fees | -0.03 | -0.5 | -0.5 | -0.002% | -0.002% |
| 2026-12-28, session 3 (7) | Round-trip cost | -0.87 | -12.4 | -11.0 | -0.060% | -0.072% |
| 2026-12-29, session 1 (47) | Buying spread | -4.01 | -8.5 | -6.5 | -0.040% | -0.033% |
| 2026-12-29, session 1 (47) | Price movement | -20.45 | -43.5 | -39.5 | -0.206% | -0.283% |
| 2026-12-29, session 1 (47) | Selling spread | -1.25 | -2.6 | 0.0 | -0.013% | 0.000% |
| 2026-12-29, session 1 (47) | Stop slippage | -1.60 | -3.4 | 0.0 | -0.016% | 0.000% |
| 2026-12-29, session 1 (47) | Result before fees | -27.31 | -58.1 | -56.0 | -0.275% | -0.308% |
| 2026-12-29, session 1 (47) | Fees | -0.21 | -0.5 | -0.5 | -0.002% | -0.002% |
| 2026-12-29, session 1 (47) | Round-trip cost | -7.07 | -15.0 | -11.0 | -0.071% | -0.047% |
| 2026-12-29, session 2 (17) | Buying spread | -1.31 | -7.7 | -8.5 | -0.034% | -0.036% |
| 2026-12-29, session 2 (17) | Price movement | -5.09 | -30.0 | -8.5 | -0.133% | -0.035% |
| 2026-12-29, session 2 (17) | Selling spread | -0.61 | -3.6 | -2.5 | -0.016% | -0.011% |
| 2026-12-29, session 2 (17) | Stop slippage | -0.46 | -2.7 | 0.0 | -0.012% | 0.000% |
| 2026-12-29, session 2 (17) | Result before fees | -7.48 | -44.0 | -17.0 | -0.196% | -0.071% |
| 2026-12-29, session 2 (17) | Fees | -0.08 | -0.5 | -0.5 | -0.002% | -0.002% |
| 2026-12-29, session 2 (17) | Round-trip cost | -2.47 | -14.5 | -10.5 | -0.065% | -0.063% |
| 2026-12-29, session 3 (3) | Buying spread | -0.31 | -10.3 | -7.5 | -0.047% | -0.035% |
| 2026-12-29, session 3 (3) | Price movement | -0.95 | -31.8 | 54.0 | -0.145% | 0.269% |
| 2026-12-29, session 3 (3) | Selling spread | -0.13 | -4.2 | -2.0 | -0.019% | -0.010% |
| 2026-12-29, session 3 (3) | Stop slippage | 0.05 | 1.7 | 0.0 | 0.008% | 0.000% |
| 2026-12-29, session 3 (3) | Result before fees | -1.34 | -44.7 | 38.0 | -0.204% | 0.157% |
| 2026-12-29, session 3 (3) | Fees | -0.01 | -0.5 | -0.5 | -0.002% | -0.002% |
| 2026-12-29, session 3 (3) | Round-trip cost | -0.40 | -13.3 | -6.4 | -0.061% | -0.032% |
| 2026-12-30, session 1 (47) | Buying spread | -4.58 | -9.8 | -8.5 | -0.051% | -0.035% |
| 2026-12-30, session 1 (47) | Price movement | -13.00 | -27.7 | -90.0 | -0.144% | -0.410% |
| 2026-12-30, session 1 (47) | Selling spread | -1.76 | -3.8 | 0.0 | -0.020% | 0.000% |
| 2026-12-30, session 1 (47) | Stop slippage | -2.45 | -5.2 | 0.0 | -0.027% | 0.000% |
| 2026-12-30, session 1 (47) | Result before fees | -21.80 | -46.4 | -102.0 | -0.242% | -0.508% |
| 2026-12-30, session 1 (47) | Fees | -0.20 | -0.4 | -0.4 | -0.002% | -0.002% |
| 2026-12-30, session 1 (47) | Round-trip cost | -9.00 | -19.1 | -18.0 | -0.100% | -0.088% |
| 2026-12-30, session 2 (16) | Buying spread | -1.09 | -6.8 | -5.3 | -0.034% | -0.024% |
| 2026-12-30, session 2 (16) | Price movement | 1.28 | 8.0 | 2.8 | 0.040% | 0.011% |
| 2026-12-30, session 2 (16) | Selling spread | -1.51 | -9.5 | -7.2 | -0.047% | -0.034% |
| 2026-12-30, session 2 (16) | Stop slippage | 0.00 | 0.0 | 0.0 | 0.000% | 0.000% |
| 2026-12-30, session 2 (16) | Result before fees | -1.33 | -8.3 | -15.5 | -0.041% | -0.088% |
| 2026-12-30, session 2 (16) | Fees | -0.07 | -0.4 | -0.5 | -0.002% | -0.002% |
| 2026-12-30, session 2 (16) | Round-trip cost | -2.68 | -16.8 | -14.0 | -0.083% | -0.065% |

### By how it was sold

| Group | Part | Dollars | Cents, average | Cents, median | Percent | Percent, median |
|---|---|---:|---:|---:|---:|---:|
| first stop (106) | Buying spread | -9.36 | -8.8 | -7.5 | -0.043% | -0.035% |
| first stop (106) | Price movement | -215.18 | -203.0 | -216.3 | -0.995% | -0.995% |
| first stop (106) | Selling spread | 0.00 | 0.0 | 0.0 | 0.000% | 0.000% |
| first stop (106) | Stop slippage | -7.50 | -7.1 | -5.0 | -0.035% | -0.024% |
| first stop (106) | Result before fees | -232.03 | -218.9 | -229.0 | -1.073% | -1.058% |
| first stop (106) | Fees | -0.47 | -0.4 | -0.5 | -0.002% | -0.002% |
| first stop (106) | Round-trip cost | -17.32 | -16.3 | -11.7 | -0.080% | -0.057% |
| raised stop (84) | Buying spread | -7.05 | -8.4 | -8.5 | -0.040% | -0.036% |
| raised stop (84) | Price movement | 58.70 | 69.9 | 12.0 | 0.334% | 0.074% |
| raised stop (84) | Selling spread | 0.00 | 0.0 | 0.0 | 0.000% | 0.000% |
| raised stop (84) | Stop slippage | -5.18 | -6.2 | -4.0 | -0.030% | -0.019% |
| raised stop (84) | Result before fees | 46.47 | 55.3 | 1.5 | 0.265% | 0.009% |
| raised stop (84) | Fees | -0.39 | -0.5 | -0.5 | -0.002% | -0.002% |
| raised stop (84) | Round-trip cost | -12.62 | -15.0 | -11.8 | -0.072% | -0.055% |
| close-out (293) | Buying spread | -22.18 | -7.6 | -5.5 | -0.038% | -0.027% |
| close-out (293) | Price movement | 181.91 | 62.1 | 38.0 | 0.308% | 0.204% |
| close-out (293) | Selling spread | -18.30 | -6.2 | -5.0 | -0.031% | -0.022% |
| close-out (293) | Stop slippage | 0.00 | 0.0 | 0.0 | 0.000% | 0.000% |
| close-out (293) | Result before fees | 141.43 | 48.3 | 27.0 | 0.240% | 0.142% |
| close-out (293) | Fees | -1.29 | -0.4 | -0.5 | -0.002% | -0.002% |
| close-out (293) | Round-trip cost | -41.77 | -14.3 | -10.9 | -0.071% | -0.055% |
| market sale (2) | Buying spread | -0.14 | -6.8 | -6.8 | -0.029% | -0.029% |
| market sale (2) | Price movement | -0.29 | -14.5 | -14.5 | -0.061% | -0.061% |
| market sale (2) | Selling spread | -0.15 | -7.8 | -7.8 | -0.033% | -0.033% |
| market sale (2) | Stop slippage | 0.00 | 0.0 | 0.0 | 0.000% | 0.000% |
| market sale (2) | Result before fees | -0.58 | -29.0 | -29.0 | -0.123% | -0.123% |
| market sale (2) | Fees | -0.01 | -0.5 | -0.5 | -0.002% | -0.002% |
| market sale (2) | Round-trip cost | -0.30 | -15.0 | -15.0 | -0.064% | -0.064% |
| more than one way (3) | Buying spread | -0.21 | -7.2 | -7.5 | -0.030% | -0.030% |
| more than one way (3) | Price movement | -0.75 | -25.0 | -24.0 | -0.105% | -0.097% |
| more than one way (3) | Selling spread | -0.18 | -6.2 | -5.5 | -0.026% | -0.022% |
| more than one way (3) | Stop slippage | 0.00 | 0.0 | 0.0 | 0.000% | 0.000% |
| more than one way (3) | Result before fees | -1.15 | -38.3 | -37.0 | -0.161% | -0.149% |
| more than one way (3) | Fees | -0.02 | -0.5 | -0.5 | -0.002% | -0.002% |
| more than one way (3) | Round-trip cost | -0.42 | -13.8 | -13.5 | -0.058% | -0.055% |

### Session 1: the 9:00 and 9:01 minutes against the rest

| Group | Part | Dollars | Cents, average | Cents, median | Percent | Percent, median |
|---|---|---:|---:|---:|---:|---:|
| 9:00 and 9:01 (163) | Buying spread | -13.36 | -8.2 | -6.5 | -0.043% | -0.031% |
| 9:00 and 9:01 (163) | Price movement | 32.14 | 19.7 | -3.0 | 0.102% | -0.017% |
| 9:00 and 9:01 (163) | Selling spread | -3.58 | -2.2 | -1.0 | -0.011% | -0.005% |
| 9:00 and 9:01 (163) | Stop slippage | -6.19 | -3.8 | 0.0 | -0.020% | 0.000% |
| 9:00 and 9:01 (163) | Result before fees | 9.02 | 5.5 | -15.0 | 0.029% | -0.062% |
| 9:00 and 9:01 (163) | Fees | -0.69 | -0.4 | -0.4 | -0.002% | -0.002% |
| 9:00 and 9:01 (163) | Round-trip cost | -23.81 | -14.6 | -10.5 | -0.076% | -0.050% |
| 9:00 alone (114) | Buying spread | -8.96 | -7.9 | -6.5 | -0.041% | -0.031% |
| 9:00 alone (114) | Price movement | 36.38 | 31.9 | 14.8 | 0.168% | 0.085% |
| 9:00 alone (114) | Selling spread | -2.15 | -1.9 | 0.0 | -0.010% | 0.000% |
| 9:00 alone (114) | Stop slippage | -3.52 | -3.1 | 0.0 | -0.016% | 0.000% |
| 9:00 alone (114) | Result before fees | 21.74 | 19.1 | 3.0 | 0.100% | 0.014% |
| 9:00 alone (114) | Fees | -0.48 | -0.4 | -0.4 | -0.002% | -0.002% |
| 9:00 alone (114) | Round-trip cost | -15.12 | -13.3 | -10.4 | -0.070% | -0.050% |
| 9:01 alone (49) | Buying spread | -4.39 | -9.0 | -5.0 | -0.045% | -0.027% |
| 9:01 alone (49) | Price movement | -4.24 | -8.7 | -21.0 | -0.044% | -0.114% |
| 9:01 alone (49) | Selling spread | -1.42 | -2.9 | -1.5 | -0.015% | -0.009% |
| 9:01 alone (49) | Stop slippage | -2.67 | -5.4 | 0.0 | -0.028% | 0.000% |
| 9:01 alone (49) | Result before fees | -12.72 | -26.0 | -40.0 | -0.132% | -0.209% |
| 9:01 alone (49) | Fees | -0.21 | -0.4 | -0.5 | -0.002% | -0.002% |
| 9:01 alone (49) | Round-trip cost | -8.69 | -17.7 | -10.5 | -0.090% | -0.048% |
| the rest of session 1 (123) | Buying spread | -10.05 | -8.2 | -6.5 | -0.040% | -0.030% |
| the rest of session 1 (123) | Price movement | 4.78 | 3.9 | -16.0 | 0.019% | -0.077% |
| the rest of session 1 (123) | Selling spread | -5.28 | -4.3 | -2.0 | -0.021% | -0.010% |
| the rest of session 1 (123) | Stop slippage | -3.58 | -2.9 | 0.0 | -0.014% | 0.000% |
| the rest of session 1 (123) | Result before fees | -14.13 | -11.5 | -26.0 | -0.056% | -0.143% |
| the rest of session 1 (123) | Fees | -0.55 | -0.4 | -0.5 | -0.002% | -0.002% |
| the rest of session 1 (123) | Round-trip cost | -19.46 | -15.8 | -12.0 | -0.077% | -0.060% |

### By the consolidated spread at the buy

| Group | Part | Dollars | Cents, average | Cents, median | Percent | Percent, median |
|---|---|---:|---:|---:|---:|---:|
| narrow, under 10 bp (366) | Buying spread | -18.62 | -5.1 | -4.5 | -0.025% | -0.023% |
| narrow, under 10 bp (366) | Price movement | -17.77 | -4.9 | -4.8 | -0.024% | -0.022% |
| narrow, under 10 bp (366) | Selling spread | -10.74 | -2.9 | -1.5 | -0.014% | -0.010% |
| narrow, under 10 bp (366) | Stop slippage | -6.60 | -1.8 | 0.0 | -0.009% | 0.000% |
| narrow, under 10 bp (366) | Result before fees | -53.74 | -14.7 | -17.0 | -0.071% | -0.077% |
| narrow, under 10 bp (366) | Fees | -1.64 | -0.4 | -0.5 | -0.002% | -0.002% |
| narrow, under 10 bp (366) | Round-trip cost | -37.61 | -10.3 | -9.0 | -0.050% | -0.042% |
| medium, 10 to 25 bp (106) | Buying spread | -15.09 | -14.2 | -13.5 | -0.072% | -0.070% |
| medium, 10 to 25 bp (106) | Price movement | 30.36 | 28.6 | 11.0 | 0.145% | 0.055% |
| medium, 10 to 25 bp (106) | Selling spread | -6.32 | -6.0 | -5.0 | -0.030% | -0.026% |
| medium, 10 to 25 bp (106) | Stop slippage | -3.87 | -3.7 | 0.0 | -0.018% | 0.000% |
| medium, 10 to 25 bp (106) | Result before fees | 5.09 | 4.8 | -18.0 | 0.024% | -0.087% |
| medium, 10 to 25 bp (106) | Fees | -0.46 | -0.4 | -0.4 | -0.002% | -0.002% |
| medium, 10 to 25 bp (106) | Round-trip cost | -25.73 | -24.3 | -23.2 | -0.123% | -0.116% |
| wide, 25 bp and over (16) | Buying spread | -5.23 | -32.7 | -30.0 | -0.166% | -0.148% |
| wide, 25 bp and over (16) | Price movement | 11.80 | 73.8 | 13.0 | 0.374% | 0.082% |
| wide, 25 bp and over (16) | Selling spread | -1.57 | -9.8 | -4.5 | -0.050% | -0.025% |
| wide, 25 bp and over (16) | Stop slippage | -2.21 | -13.8 | -2.0 | -0.070% | -0.009% |
| wide, 25 bp and over (16) | Result before fees | 2.79 | 17.4 | -29.0 | 0.088% | -0.185% |
| wide, 25 bp and over (16) | Fees | -0.07 | -0.4 | -0.4 | -0.002% | -0.002% |
| wide, 25 bp and over (16) | Round-trip cost | -9.08 | -56.8 | -53.7 | -0.288% | -0.278% |

### By share price

| Group | Part | Dollars | Cents, average | Cents, median | Percent | Percent, median |
|---|---|---:|---:|---:|---:|---:|
| under 20 dollars (53) | Buying spread | -5.10 | -9.6 | -9.5 | -0.040% | -0.039% |
| under 20 dollars (53) | Price movement | -12.74 | -24.0 | -46.0 | -0.100% | -0.187% |
| under 20 dollars (53) | Selling spread | -1.79 | -3.4 | 0.0 | -0.014% | 0.000% |
| under 20 dollars (53) | Stop slippage | -0.92 | -1.7 | 0.0 | -0.007% | 0.000% |
| under 20 dollars (53) | Result before fees | -20.56 | -38.8 | -71.0 | -0.162% | -0.286% |
| under 20 dollars (53) | Fees | -0.28 | -0.5 | -0.5 | -0.002% | -0.002% |
| under 20 dollars (53) | Round-trip cost | -8.09 | -15.3 | -13.4 | -0.064% | -0.071% |
| 20 to 50 (95) | Buying spread | -5.92 | -6.2 | -5.0 | -0.027% | -0.023% |
| 20 to 50 (95) | Price movement | 20.87 | 22.0 | 7.0 | 0.097% | 0.032% |
| 20 to 50 (95) | Selling spread | -2.46 | -2.6 | -2.5 | -0.011% | -0.011% |
| 20 to 50 (95) | Stop slippage | -2.27 | -2.4 | 0.0 | -0.011% | 0.000% |
| 20 to 50 (95) | Result before fees | 10.23 | 10.8 | 0.0 | 0.047% | 0.000% |
| 20 to 50 (95) | Fees | -0.47 | -0.5 | -0.5 | -0.002% | -0.002% |
| 20 to 50 (95) | Round-trip cost | -11.11 | -11.7 | -10.5 | -0.052% | -0.044% |
| 50 to 100 (114) | Buying spread | -5.67 | -5.0 | -4.0 | -0.024% | -0.020% |
| 50 to 100 (114) | Price movement | 3.35 | 2.9 | -6.0 | 0.014% | -0.027% |
| 50 to 100 (114) | Selling spread | -2.98 | -2.6 | -2.0 | -0.013% | -0.009% |
| 50 to 100 (114) | Stop slippage | -2.52 | -2.2 | 0.0 | -0.011% | 0.000% |
| 50 to 100 (114) | Result before fees | -7.83 | -6.9 | -18.0 | -0.034% | -0.099% |
| 50 to 100 (114) | Fees | -0.51 | -0.4 | -0.4 | -0.002% | -0.002% |
| 50 to 100 (114) | Round-trip cost | -11.68 | -10.2 | -8.0 | -0.050% | -0.038% |
| 100 and over (226) | Buying spread | -22.25 | -9.8 | -7.5 | -0.053% | -0.043% |
| 100 and over (226) | Price movement | 12.93 | 5.7 | -0.3 | 0.031% | -0.002% |
| 100 and over (226) | Selling spread | -11.40 | -5.0 | -2.0 | -0.027% | -0.013% |
| 100 and over (226) | Stop slippage | -6.97 | -3.1 | 0.0 | -0.017% | 0.000% |
| 100 and over (226) | Result before fees | -27.70 | -12.3 | -18.0 | -0.066% | -0.094% |
| 100 and over (226) | Fees | -0.91 | -0.4 | -0.4 | -0.002% | -0.002% |
| 100 and over (226) | Round-trip cost | -41.54 | -18.4 | -14.9 | -0.099% | -0.084% |

### By shares bought

| Group | Part | Dollars | Cents, average | Cents, median | Percent | Percent, median |
|---|---|---:|---:|---:|---:|---:|
| 1 share (198) | Buying spread | -18.84 | -9.5 | -7.0 | -0.053% | -0.043% |
| 1 share (198) | Price movement | 14.51 | 7.3 | -0.3 | 0.041% | -0.002% |
| 1 share (198) | Selling spread | -9.53 | -4.8 | -2.0 | -0.027% | -0.012% |
| 1 share (198) | Stop slippage | -6.80 | -3.4 | 0.0 | -0.019% | 0.000% |
| 1 share (198) | Result before fees | -20.66 | -10.4 | -16.0 | -0.059% | -0.094% |
| 1 share (198) | Fees | -0.77 | -0.4 | -0.4 | -0.002% | -0.002% |
| 1 share (198) | Round-trip cost | -35.94 | -18.1 | -14.6 | -0.102% | -0.084% |
| 2 to 4 (145) | Buying spread | -9.15 | -6.3 | -4.0 | -0.030% | -0.021% |
| 2 to 4 (145) | Price movement | 2.75 | 1.9 | 3.0 | 0.009% | 0.013% |
| 2 to 4 (145) | Selling spread | -4.89 | -3.4 | -2.0 | -0.016% | -0.010% |
| 2 to 4 (145) | Stop slippage | -2.69 | -1.9 | 0.0 | -0.009% | 0.000% |
| 2 to 4 (145) | Result before fees | -13.98 | -9.6 | -18.0 | -0.046% | -0.080% |
| 2 to 4 (145) | Fees | -0.66 | -0.5 | -0.5 | -0.002% | -0.002% |
| 2 to 4 (145) | Round-trip cost | -17.39 | -12.0 | -8.4 | -0.058% | -0.039% |
| 5 and over (145) | Buying spread | -10.96 | -7.6 | -8.5 | -0.032% | -0.035% |
| 5 and over (145) | Price movement | 7.13 | 4.9 | -9.5 | 0.021% | -0.041% |
| 5 and over (145) | Selling spread | -4.21 | -2.9 | 0.0 | -0.012% | 0.000% |
| 5 and over (145) | Stop slippage | -3.19 | -2.2 | 0.0 | -0.009% | 0.000% |
| 5 and over (145) | Result before fees | -11.22 | -7.7 | -17.0 | -0.033% | -0.071% |
| 5 and over (145) | Fees | -0.74 | -0.5 | -0.5 | -0.002% | -0.002% |
| 5 and over (145) | Round-trip cost | -19.09 | -13.2 | -11.0 | -0.056% | -0.047% |

## Every trade

Dollars; the four parts add up to the result before fees (rounded here to a hundredth of a cent, exact in the script). Time: the signal, CT. How sold: F first stop, R raised stop, C close-out, M market sale, + more than one way.

| Day | Time | Stock | Shares | Buy price | Buying spread | Movement | Selling spread | Stop slippage | Result | How | Spread bp | Peak |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---|---:|---:|
| 12-18 | 09:00:00 | AKAM | 2 | 116.6700 | -0.2500 | -0.1500 | 0.0000 | -0.1200 | -0.5200 | R | 21.5 | 0.98% |
| 12-18 | 09:00:00 | CMG | 7 | 35.0686 | -0.0900 | 4.8250 | -0.0350 | 0.0000 | 4.7000 | C | 7.3 | 2.09% |
| 12-18 | 09:00:01 | RDDT | 2 | 105.9800 | -0.4100 | -2.1100 | 0.0000 | -0.0400 | -2.5600 | F | 38.8 | 0.00% |
| 12-18 | 09:00:01 | PLTR | 1 | 204.6700 | -0.0300 | -0.5800 | 0.0000 | -0.0600 | -0.6700 | R | 2.9 | 0.81% |
| 12-18 | 09:00:01 | BAC | 5 | 46.3300 | -0.0250 | 2.2100 | -0.0250 | 0.0000 | 2.1600 | C | 2.2 | 1.01% |
| 12-18 | 09:00:02 | APH | 3 | 77.7000 | -0.1200 | -1.4100 | -0.0300 | 0.0000 | -1.5600 | C | 10.3 | 0.26% |
| 12-18 | 09:00:03 | BE | 1 | 211.6500 | -0.1750 | -1.7850 | 0.0000 | -0.0600 | -2.0200 | F | 16.6 | 0.49% |
| 12-18 | 09:00:04 | ANT | 1 | 139.8000 | -0.0900 | 2.9600 | 0.0000 | -0.0100 | 2.8600 | R | 12.9 | 3.18% |
| 12-18 | 09:00:07 | FTNT | 1 | 189.2900 | -0.2450 | 5.3850 | 0.0000 | 0.0100 | 5.1500 | R | 10.1 | 3.85% |
| 12-18 | 09:00:09 | IREN | 13 | 13.4500 | -0.0650 | -1.6250 | 0.0000 | -0.1100 | -1.8000 | F | 7.4 | 0.22% |
| 12-18 | 09:00:11 | PEP | 1 | 138.7200 | -0.0600 | 1.9500 | -0.0100 | 0.0000 | 1.8800 | C | 8.7 | 1.41% |
| 12-18 | 09:00:11 | GM | 2 | 85.3700 | -0.0400 | -0.2850 | -0.0150 | 0.0000 | -0.3400 | C | 4.7 | 0.26% |
| 12-18 | 09:00:13 | CRWV | 3 | 53.1900 | -0.0600 | -1.8000 | 0.0000 | -0.1800 | -2.0400 | F | 7.5 | 1.73% |
| 12-18 | 09:00:14 | OKTA | 1 | 223.0000 | -0.4000 | 3.3500 | -0.1900 | 0.0000 | 2.7600 | C | 35.9 | 1.76% |
| 12-18 | 09:00:15 | WFC | 3 | 78.1933 | -0.0500 | -0.1400 | -0.0700 | 0.0000 | -0.2600 | M | 4.3 | 0.01% |
| 12-18 | 09:00:16 | DAL | 1 | 80.8000 | -0.0250 | 0.7150 | -0.0100 | 0.0000 | 0.6800 | C | 6.2 | 0.95% |
| 12-18 | 09:00:16 | FCX | 4 | 50.1700 | -0.0600 | 2.1100 | -0.0200 | 0.0000 | 2.0300 | C | 6.0 | 1.06% |
| 12-18 | 09:00:17 | ANET | 1 | 223.5000 | -0.1850 | -0.8850 | 0.0000 | -0.1300 | -1.2000 | R | 16.6 | 0.80% |
| 12-18 | 09:00:17 | CSCO | 1 | 129.0700 | -0.0650 | 2.7250 | -0.0200 | 0.0000 | 2.6400 | C | 10.1 | 2.11% |
| 12-18 | 09:00:19 | C | 2 | 109.8250 | -0.1000 | 2.1350 | -0.0150 | 0.0000 | 2.0200 | C | 8.2 | 1.02% |
| 12-18 | 09:00:53 | MSTR | 4 | 57.0075 | -0.0700 | -2.2800 | 0.0000 | -0.1600 | -2.5100 | F | 6.1 | 0.06% |
| 12-18 | 09:01:43 | CMCSA | 9 | 26.0000 | -0.0450 | 6.3000 | -0.0450 | 0.0000 | 6.2100 | C | 3.8 | 2.75% |
| 12-18 | 09:04:36 | CCL | 8 | 30.8600 | -0.0400 | 4.1200 | 0.0000 | -0.2400 | 3.8400 | R | 3.2 | 2.88% |
| 12-18 | 09:06:02 | LSCC | 1 | 184.0300 | -0.2000 | 4.0400 | -0.2000 | 0.0000 | 3.6400 | C | 21.8 | 2.49% |
| 12-18 | 09:18:46 | VZ | 5 | 49.3600 | -0.0250 | 0.9000 | -0.0250 | 0.0000 | 0.8500 | C | 2.0 | 0.55% |
| 12-18 | 09:32:38 | IREN | 18 | 13.3000 | -0.0900 | 3.3300 | 0.0000 | 0.0000 | 3.2400 | R | 7.5 | 2.41% |
| 12-18 | 09:33:23 | RBLX | 3 | 71.4200 | -0.0300 | 2.6400 | -0.0300 | 0.0000 | 2.5800 | C | 2.8 | 1.25% |
| 12-18 | 09:34:49 | NOW | 3 | 78.9733 | -0.0850 | 0.7800 | -0.0450 | 0.0000 | 0.6500 | C | 7.2 | 0.70% |
| 12-18 | 09:35:09 | RDDT | 2 | 105.7100 | -0.1450 | 1.6950 | -0.1300 | 0.0000 | 1.4200 | C | 9.0 | 0.83% |
| 12-18 | 09:57:38 | AKAM | 2 | 117.2300 | -0.0700 | 1.0250 | -0.0850 | 0.0000 | 0.8700 | C | 6.0 | 1.00% |
| 12-18 | 10:06:55 | WFC | 3 | 78.6300 | -0.0150 | 0.1800 | -0.0150 | 0.0000 | 0.1500 | C | 1.3 | 0.15% |
| 12-18 | 10:18:57 | MSTR | 4 | 56.9700 | -0.0400 | 1.7650 | -0.0350 | 0.0000 | 1.6900 | C | 3.5 | 0.97% |
| 12-18 | 10:20:15 | ANT | 1 | 142.7800 | -0.0800 | 0.9650 | -0.0550 | 0.0000 | 0.8300 | C | 11.2 | 0.79% |
| 12-18 | 11:01:30 | MRNA | 1 | 245.4000 | -0.1400 | -2.3200 | 0.0000 | -0.2600 | -2.7200 | F | 11.4 | 0.13% |
| 12-18 | 11:01:30 | AAL | 20 | 12.3400 | -0.1000 | 0.2000 | -0.1000 | 0.0000 | 0.0000 | C | 8.1 | 0.73% |
| 12-18 | 11:01:30 | MNST | 5 | 45.0500 | -0.0250 | -0.7000 | -0.0250 | 0.0000 | -0.7500 | C | 2.2 | 0.17% |
| 12-18 | 11:01:31 | CSCO | 1 | 132.2000 | -0.0050 | -1.3150 | 0.0000 | -0.0200 | -1.3400 | F | 0.8 | 0.09% |
| 12-18 | 11:01:32 | PEP | 1 | 141.3300 | -0.0200 | -1.3900 | 0.0000 | 0.0000 | -1.4100 | F | 2.8 | 0.08% |
| 12-18 | 11:01:33 | ORCL | 2 | 121.0800 | -0.1100 | -2.4500 | 0.0000 | 0.0800 | -2.4800 | F | 9.1 | 0.03% |
| 12-18 | 11:01:33 | CVS | 3 | 78.7700 | -0.0150 | -1.2600 | -0.0150 | 0.0000 | -1.2900 | C | 1.3 | 0.05% |
| 12-18 | 11:01:34 | CCL | 7 | 31.4100 | -0.0350 | 0.2800 | -0.0350 | 0.0000 | 0.2100 | C | 3.2 | 0.32% |
| 12-18 | 11:01:34 | U | 5 | 49.6300 | -0.0750 | -0.2400 | -0.0550 | 0.0000 | -0.3700 | + | 6.0 | 0.30% |
| 12-18 | 11:01:35 | APO | 2 | 115.4400 | -0.1500 | -1.9400 | -0.0900 | 0.0000 | -2.1800 | C | 13.0 | 0.05% |
| 12-18 | 11:01:40 | ANT | 1 | 143.8500 | -0.0100 | 1.1950 | -0.0150 | 0.0000 | 1.1700 | C | 1.4 | 0.94% |
| 12-18 | 11:01:40 | HON | 1 | 227.9700 | -0.1250 | -0.9400 | -0.0650 | 0.0000 | -1.1300 | C | 11.0 | 0.05% |
| 12-18 | 11:01:41 | UBER | 4 | 60.1100 | -0.0200 | -1.5200 | -0.0200 | 0.0000 | -1.5600 | C | 1.7 | 0.07% |
| 12-18 | 11:01:44 | NTSK | 6 | 39.5717 | -0.0250 | -2.5050 | 0.0000 | 0.0600 | -2.4700 | F | 3.8 | 0.16% |
| 12-18 | 11:01:45 | BKNG | 1 | 152.4700 | -0.0300 | 0.3700 | -0.0400 | 0.0000 | 0.3000 | C | 3.9 | 0.55% |
| 12-18 | 11:01:47 | MSTR | 4 | 58.1100 | -0.0400 | -2.2800 | 0.0000 | 0.0500 | -2.2700 | F | 3.4 | 0.24% |
| 12-18 | 11:01:47 | ECHO | 2 | 101.2100 | -0.1400 | -2.0200 | 0.0000 | 0.0000 | -2.1600 | F | 13.8 | 0.00% |
| 12-18 | 11:01:49 | IONQ | 7 | 35.5486 | -0.0700 | 2.8800 | 0.0000 | -0.1400 | 2.6700 | R | 5.6 | 2.24% |
| 12-18 | 11:01:51 | PNC | 1 | 200.4200 | -0.0650 | -1.2500 | -0.0550 | 0.0000 | -1.3700 | C | 6.5 | 0.20% |
| 12-18 | 11:01:53 | ALAB | 1 | 242.9700 | -0.1800 | -2.4300 | 0.0000 | -0.0400 | -2.6500 | F | 14.8 | 0.42% |
| 12-18 | 11:18:11 | NKE | 7 | 32.7343 | -0.0350 | -2.2350 | 0.0000 | -0.0700 | -2.3400 | F | 3.1 | 0.14% |
| 12-18 | 11:19:26 | HOOD | 3 | 73.6600 | -0.0450 | -0.9750 | -0.0300 | 0.0000 | -1.0500 | C | 4.1 | 0.01% |
| 12-18 | 11:21:13 | CDE | 19 | 12.5800 | -0.0950 | 1.9000 | -0.0950 | 0.0000 | 1.7100 | C | 8.0 | 0.87% |
| 12-18 | 11:34:51 | AEM | 1 | 168.0500 | -0.0700 | 0.5750 | -0.0550 | 0.0000 | 0.4500 | C | 8.3 | 0.35% |
| 12-18 | 11:37:04 | CPRT | 7 | 32.9357 | -0.0350 | -0.6700 | -0.0350 | 0.0000 | -0.7400 | C | 3.0 | 0.00% |
| 12-18 | 11:42:01 | IONQ | 6 | 35.8917 | -0.0850 | -0.8850 | 0.0000 | 0.0600 | -0.9100 | R | 7.9 | 0.66% |
| 12-18 | 11:52:48 | MSTR | 4 | 57.8925 | 0.0100 | 1.5200 | -0.0200 | 0.0000 | 1.5100 | C | 1.7 | 0.77% |
| 12-18 | 11:53:06 | MRNA | 1 | 244.4100 | -0.2700 | 1.8150 | -0.1550 | 0.0000 | 1.3900 | C | 22.1 | 1.42% |
| 12-18 | 11:56:02 | ASTS | 9 | 26.3044 | -0.0900 | 2.3900 | -0.0900 | 0.0000 | 2.2100 | C | 7.6 | 1.03% |
| 12-18 | 11:56:10 | PLTR | 1 | 203.5000 | -0.0400 | 0.3650 | -0.0550 | 0.0000 | 0.2700 | C | 3.9 | 0.23% |
| 12-18 | 12:09:58 | ECHO | 2 | 100.3300 | -0.1200 | 0.9750 | -0.1450 | 0.0000 | 0.7100 | C | 12.0 | 0.45% |
| 12-21 | 09:00:00 | CVX | 1 | 202.3000 | -0.0100 | 0.8150 | -0.0150 | 0.0000 | 0.7900 | C | 1.0 | 0.46% |
| 12-21 | 09:00:00 | XOM | 1 | 154.9900 | -0.0100 | 0.6600 | -0.0100 | 0.0000 | 0.6400 | C | 1.3 | 0.69% |
| 12-21 | 09:00:01 | ASTS | 7 | 33.5871 | -0.1950 | 0.8450 | 0.0000 | -0.0700 | 0.5800 | R | 14.0 | 1.42% |
| 12-21 | 09:00:01 | NKE | 7 | 31.6600 | 0.1250 | -0.4750 | 0.0000 | -0.1400 | -0.4900 | R | 3.2 | 0.98% |
| 12-21 | 09:00:02 | RBLX | 3 | 76.9800 | -0.1100 | 2.8000 | -0.0500 | 0.0000 | 2.6400 | C | 9.5 | 1.35% |
| 12-21 | 09:00:03 | RKT | 15 | 15.8613 | -0.0750 | -2.3450 | 0.0000 | 0.0000 | -2.4200 | F | 6.3 | 0.34% |
| 12-21 | 09:00:04 | HAL | 8 | 29.9875 | -0.0700 | 0.4500 | -0.0400 | 0.0000 | 0.3400 | C | 4.2 | 0.89% |
| 12-21 | 09:00:05 | GM | 2 | 87.8400 | -0.0400 | 2.4450 | -0.0350 | 0.0000 | 2.3700 | C | 4.6 | 1.38% |
| 12-21 | 09:00:08 | TPR | 1 | 124.7900 | -0.1200 | -1.1700 | 0.0000 | -0.1000 | -1.3900 | F | 19.3 | 1.10% |
| 12-21 | 09:00:09 | NU | 19 | 13.0000 | -0.0950 | -2.1850 | 0.0000 | 0.0000 | -2.2800 | F | 7.7 | 0.31% |
| 12-21 | 09:00:10 | RIVN | 13 | 13.3000 | -0.0650 | 3.5100 | -0.0650 | 0.0000 | 3.3800 | C | 7.5 | 2.18% |
| 12-21 | 09:00:11 | ABT | 2 | 105.4600 | -0.0500 | 0.1050 | -0.0250 | 0.0000 | 0.0300 | C | 4.7 | 0.40% |
| 12-21 | 09:00:12 | CMG | 2 | 36.2500 | -0.0100 | 0.5400 | -0.0100 | 0.0000 | 0.5200 | C | 2.8 | 1.39% |
| 12-21 | 09:00:13 | COP | 1 | 131.4500 | -0.0100 | 0.5850 | -0.0150 | 0.0000 | 0.5600 | C | 1.5 | 0.66% |
| 12-21 | 09:00:14 | DXCM | 2 | 80.7100 | -0.1900 | 0.1400 | -0.0300 | 0.0000 | -0.0800 | C | 23.6 | 1.15% |
| 12-21 | 09:00:18 | PLTR | 1 | 207.7500 | -0.0450 | -2.4050 | 0.0000 | -0.0700 | -2.5200 | F | 4.3 | 0.18% |
| 12-21 | 09:00:19 | VRT | 1 | 195.2900 | -0.1600 | 1.4900 | 0.0000 | -0.1200 | 1.2100 | R | 16.4 | 1.79% |
| 12-21 | 09:00:20 | NFLX | 3 | 62.9800 | -0.0150 | -0.3450 | -0.0300 | 0.0000 | -0.3900 | C | 1.6 | 0.48% |
| 12-21 | 09:00:22 | TMUS | 1 | 166.9600 | -0.0850 | 2.2500 | -0.0450 | 0.0000 | 2.1200 | C | 10.2 | 1.48% |
| 12-21 | 09:00:29 | BSX | 4 | 45.3800 | -0.0400 | 0.3000 | -0.0200 | 0.0000 | 0.2400 | C | 4.4 | 1.00% |
| 12-21 | 09:01:49 | BA | 1 | 157.9700 | -0.0750 | 2.0450 | -0.0400 | 0.0000 | 1.9300 | C | 9.5 | 1.58% |
| 12-21 | 09:11:44 | CSX | 5 | 47.9400 | -0.0250 | 0.3000 | -0.0250 | 0.0000 | 0.2500 | C | 2.1 | 0.32% |
| 12-21 | 09:39:50 | ASTS | 7 | 34.8414 | -0.1050 | -1.1650 | 0.0000 | -0.0700 | -1.3400 | R | 8.6 | 0.71% |
| 12-21 | 09:47:33 | PLTR | 1 | 205.8000 | -0.0500 | -0.3700 | -0.0700 | 0.0000 | -0.4900 | C | 4.9 | 0.42% |
| 12-21 | 10:22:21 | NKE | 7 | 31.6100 | -0.0350 | 0.0700 | -0.0350 | 0.0000 | 0.0000 | C | 3.2 | 0.05% |
| 12-21 | 10:24:15 | ASTS | 7 | 33.7786 | -0.1600 | -0.7750 | -0.1050 | 0.0000 | -1.0400 | C | 8.5 | 0.36% |
| 12-21 | 10:27:17 | VST | 1 | 148.8300 | -0.1150 | 0.1300 | -0.1150 | 0.0000 | -0.1000 | C | 15.5 | 0.11% |
| 12-21 | 10:28:50 | TPR | 2 | 123.5800 | -0.1750 | -0.2350 | -0.0900 | 0.0000 | -0.5000 | C | 14.2 | 0.00% |
| 12-21 | 11:07:45 | ANT | 1 | 142.5800 | -0.0150 | 2.3450 | -0.0100 | 0.0000 | 2.3200 | C | 2.1 | 1.87% |
| 12-21 | 11:07:55 | UPS | 2 | 111.3300 | -0.0300 | 0.2300 | -0.0200 | 0.0000 | 0.1800 | C | 2.7 | 0.50% |
| 12-21 | 11:07:57 | CSCO | 1 | 131.2600 | -0.0100 | 0.4150 | -0.0150 | 0.0000 | 0.3900 | C | 1.5 | 0.74% |
| 12-21 | 11:08:00 | RIVN | 18 | 13.5900 | -0.0900 | 0.3600 | -0.0900 | 0.0000 | 0.1800 | C | 7.4 | 0.77% |
| 12-21 | 11:08:02 | FSLR | 1 | 150.8500 | -0.1400 | 1.8200 | -0.0900 | 0.0000 | 1.5900 | C | 18.6 | 1.29% |
| 12-21 | 11:08:06 | COF | 1 | 170.1600 | -0.0350 | 0.6550 | -0.0300 | 0.0000 | 0.5900 | C | 4.1 | 0.66% |
| 12-21 | 11:08:14 | DASH | 1 | 176.0900 | -0.1350 | -0.8200 | -0.0650 | 0.0000 | -1.0200 | C | 15.3 | 0.21% |
| 12-21 | 11:08:44 | ORCL | 2 | 121.5600 | -0.0100 | -0.3300 | -0.0400 | 0.0000 | -0.3800 | C | 0.8 | 0.70% |
| 12-21 | 11:08:45 | RVMD | 1 | 179.6600 | -0.1900 | -1.8800 | 0.0000 | -0.1400 | -2.2100 | F | 21.2 | -0.13% |
| 12-21 | 11:08:48 | VYLR | 3 | 67.5100 | -0.1850 | 1.1600 | -0.0750 | 0.0000 | 0.9000 | C | 18.3 | 0.59% |
| 12-21 | 11:08:51 | TMUS | 1 | 168.7700 | -0.0400 | 0.1250 | -0.0150 | 0.0000 | 0.0700 | C | 4.7 | 0.28% |
| 12-21 | 11:09:19 | ADBE | 1 | 204.6000 | -0.0400 | -1.1700 | -0.0200 | 0.0000 | -1.2300 | C | 3.9 | -0.02% |
| 12-21 | 11:09:32 | HZN | 3 | 76.3600 | -0.0750 | 0.0300 | -0.0750 | 0.0000 | -0.1200 | C | 6.6 | 0.04% |
| 12-21 | 11:10:54 | BMNR | 19 | 12.8100 | -0.0950 | -0.9500 | -0.0950 | 0.0000 | -1.1400 | C | 7.8 | 0.31% |
| 12-21 | 11:11:08 | COP | 1 | 131.7900 | -0.0050 | 0.2850 | -0.0100 | 0.0000 | 0.2700 | C | 0.8 | 0.22% |
| 12-21 | 12:46:11 | CDE | 19 | 12.7000 | -0.0950 | -2.3750 | 0.0000 | 0.0000 | -2.4700 | F | 7.9 | 0.00% |
| 12-21 | 12:46:19 | IREN | 17 | 13.9400 | -0.0850 | -0.1500 | -0.0850 | 0.0000 | -0.3200 | M | 7.2 | -0.03% |
| 12-21 | 12:46:24 | RBLX | 3 | 78.8400 | -0.0300 | -2.4000 | 0.0000 | -0.1500 | -2.5800 | F | 2.5 | 0.09% |
| 12-21 | 12:46:24 | ASTS | 7 | 33.0600 | -0.0350 | -2.3450 | 0.0000 | 0.0700 | -2.3100 | F | 3.0 | 0.03% |
| 12-21 | 12:46:26 | ANT | 1 | 144.4800 | -0.0200 | 1.7800 | 0.0000 | -0.0200 | 1.7400 | R | 1.4 | 2.44% |
| 12-21 | 12:47:08 | CL | 2 | 94.6900 | -0.0500 | 0.1900 | -0.0200 | 0.0000 | 0.1200 | C | 5.3 | 0.23% |
| 12-21 | 12:48:14 | IREN | 17 | 13.9200 | -0.0850 | -2.2950 | 0.0000 | 0.0000 | -2.3800 | F | 7.2 | 0.36% |
| 12-21 | 12:50:16 | BMNR | 19 | 12.7500 | -0.0950 | -2.3750 | 0.0000 | 0.1700 | -2.3000 | F | 7.8 | 0.20% |
| 12-21 | 12:50:53 | VSAT | 3 | 63.4700 | -0.2100 | 1.6050 | -0.1650 | 0.0000 | 1.2300 | C | 22.1 | 1.62% |
| 12-21 | 12:51:38 | RBLX | 3 | 78.1533 | -0.0650 | -2.6450 | 0.0000 | -0.1200 | -2.8300 | F | 5.5 | 0.09% |
| 12-21 | 12:52:04 | HL | 21 | 11.6700 | -0.1050 | -2.4150 | 0.0000 | -0.2100 | -2.7300 | F | 8.6 | -0.01% |
| 12-21 | 13:03:29 | ASTS | 7 | 32.8314 | -0.0700 | -0.4300 | 0.0000 | -0.2800 | -0.7800 | R | 6.1 | 0.82% |
| 12-21 | 13:24:31 | CDE | 19 | 12.5800 | -0.0950 | -2.3750 | 0.0000 | -0.1900 | -2.6600 | F | 8.0 | 0.48% |
| 12-21 | 13:25:25 | IREN | 18 | 13.8100 | -0.0900 | -1.1700 | 0.0000 | 0.3600 | -0.9000 | R | 7.2 | 0.54% |
| 12-22 | 09:00:00 | PLTR | 1 | 204.5800 | -0.0450 | -0.0450 | -0.0600 | 0.0000 | -0.1500 | C | 4.4 | 0.81% |
| 12-22 | 09:00:05 | FCX | 4 | 51.0825 | -0.0600 | 0.1700 | 0.0000 | -0.0800 | 0.0300 | R | 4.9 | 1.10% |
| 12-22 | 09:00:08 | BP | 2 | 43.4650 | -0.0100 | 0.1500 | -0.0100 | 0.0000 | 0.1300 | C | 2.3 | 0.63% |
| 12-22 | 09:00:12 | SLB | 5 | 46.1780 | -0.0700 | -0.0950 | -0.0250 | 0.0000 | -0.1900 | C | 6.1 | 0.71% |
| 12-22 | 09:00:19 | MCHP | 3 | 63.6600 | 0.0150 | 2.1750 | -0.0600 | 0.0000 | 2.1300 | C | 4.7 | 1.81% |
| 12-22 | 09:00:22 | NU | 19 | 12.9500 | -0.0950 | 0.9500 | -0.0950 | 0.0000 | 0.7600 | C | 7.7 | 1.00% |
| 12-22 | 09:00:27 | TGT | 1 | 161.0900 | -0.2500 | -1.3800 | 0.0000 | -0.0500 | -1.6800 | F | 31.1 | -0.04% |
| 12-22 | 09:00:32 | HPQ | 7 | 31.6300 | -0.1050 | -0.3150 | 0.0000 | 0.0000 | -0.4200 | R | 9.5 | 1.04% |
| 12-22 | 09:00:38 | XOM | 1 | 158.7700 | -0.0150 | 0.1100 | -0.0150 | 0.0000 | 0.0800 | C | 1.9 | 0.48% |
| 12-22 | 09:00:45 | GILD | 1 | 161.9900 | -0.0800 | -1.6200 | 0.0000 | -0.0900 | -1.7900 | F | 9.9 | 0.13% |
| 12-22 | 09:00:49 | CVX | 1 | 208.2300 | -0.0450 | 0.1800 | -0.0250 | 0.0000 | 0.1100 | C | 4.3 | 0.33% |
| 12-22 | 09:01:01 | NVDA | 1 | 135.9800 | -0.0200 | -0.5400 | -0.0100 | 0.0000 | -0.5700 | C | 1.5 | 0.26% |
| 12-22 | 09:01:06 | COP | 1 | 135.7300 | -0.0300 | 0.6250 | -0.0150 | 0.0000 | 0.5800 | C | 4.4 | 0.93% |
| 12-22 | 09:01:06 | ANET | 1 | 223.6100 | -0.2800 | 0.6000 | -0.1100 | 0.0000 | 0.2100 | C | 25.1 | 0.85% |
| 12-22 | 09:01:11 | LSCC | 1 | 184.3900 | -0.4700 | -1.7400 | 0.0000 | -0.6700 | -2.8800 | F | 51.1 | 0.05% |
| 12-22 | 09:01:14 | CSX | 5 | 48.3500 | -0.0250 | -0.1000 | -0.0250 | 0.0000 | -0.1500 | C | 2.1 | 0.39% |
| 12-22 | 09:01:16 | CL | 2 | 95.8400 | -0.0300 | -0.3900 | -0.0400 | 0.0000 | -0.4600 | C | 3.1 | 0.03% |
| 12-22 | 09:01:27 | EOG | 1 | 146.9900 | -0.0350 | 0.4450 | -0.0400 | 0.0000 | 0.3700 | C | 4.8 | 0.74% |
| 12-22 | 09:01:32 | BKNG | 1 | 152.1900 | -0.0650 | 0.0750 | -0.0700 | 0.0000 | -0.0600 | C | 8.5 | 0.90% |
| 12-22 | 09:01:32 | EQT | 5 | 47.8600 | -0.0500 | 1.1500 | -0.0500 | 0.0000 | 1.0500 | C | 4.2 | 1.48% |
| 12-22 | 09:08:28 | ADBE | 1 | 206.0000 | -0.1000 | -0.8900 | 0.0000 | -0.0100 | -1.0000 | R | 9.7 | 0.73% |
| 12-22 | 09:26:18 | SHOP | 1 | 176.3900 | -0.0100 | -1.7600 | 0.0000 | -0.0900 | -1.8600 | F | 3.4 | 0.48% |
| 12-22 | 09:29:53 | BE | 1 | 202.6100 | -0.1350 | 0.1550 | 0.0000 | -0.1300 | -0.1100 | R | 13.3 | 1.09% |
| 12-22 | 09:52:17 | OXY | 4 | 52.3000 | -0.0200 | -0.2800 | -0.0200 | 0.0000 | -0.3200 | C | 1.9 | 0.34% |
| 12-22 | 09:56:16 | NEE | 2 | 83.2400 | -0.0100 | -0.2600 | -0.0200 | 0.0000 | -0.2900 | C | 1.2 | 0.05% |
| 12-22 | 09:59:48 | FCX | 4 | 51.0600 | -0.0200 | -0.5600 | -0.0500 | 0.0000 | -0.6300 | C | 2.0 | 0.10% |
| 12-22 | 10:09:19 | KHC | 10 | 23.9800 | -0.0500 | -0.5000 | -0.0500 | 0.0000 | -0.6000 | C | 4.2 | 0.19% |
| 12-22 | 10:14:13 | SHOP | 1 | 174.8300 | -0.0750 | -0.1050 | -0.0700 | 0.0000 | -0.2500 | C | 8.6 | 0.17% |
| 12-22 | 10:45:38 | ANT | 1 | 139.4900 | -0.0050 | -1.3950 | 0.0000 | 0.0000 | -1.4000 | F | 0.7 | 0.20% |
| 12-22 | 10:45:41 | ON | 3 | 67.8700 | -0.0300 | -2.0100 | 0.0000 | -0.0800 | -2.1200 | F | 2.9 | 0.06% |
| 12-22 | 10:45:55 | TPR | 1 | 124.9400 | -0.0600 | -1.2100 | 0.0000 | -0.1400 | -1.4100 | F | 9.6 | 0.16% |
| 12-22 | 10:45:59 | PAYX | 2 | 110.3400 | -0.1400 | -0.9400 | 0.0000 | -0.0400 | -1.1200 | R | 12.7 | 0.79% |
| 12-22 | 10:46:00 | RIVN | 18 | 13.6000 | -0.0900 | -2.4300 | 0.0000 | 0.0000 | -2.5200 | F | 7.4 | 0.07% |
| 12-22 | 10:46:11 | FSLR | 1 | 153.0900 | -0.2900 | 0.1400 | 0.0000 | -0.2500 | -0.4000 | R | 38.0 | 1.06% |
| 12-22 | 10:46:20 | CMG | 6 | 36.8000 | 0.0300 | 0.0600 | -0.0300 | 0.0000 | 0.0600 | C | 2.7 | 0.63% |
| 12-22 | 10:46:51 | NBIS | 2 | 93.7300 | -0.0600 | -1.8800 | 0.0000 | -0.0200 | -1.9600 | F | 6.4 | 0.00% |
| 12-22 | 10:46:54 | RKLB | 4 | 56.6650 | -0.0400 | -2.1800 | 0.0000 | -0.0400 | -2.2600 | F | 3.5 | 0.33% |
| 12-22 | 10:47:09 | EL | 2 | 103.2900 | -0.0800 | -0.4100 | -0.1300 | 0.0000 | -0.6200 | C | 7.7 | 0.10% |
| 12-22 | 10:48:48 | ARE | 6 | 38.8950 | -0.0450 | -0.2750 | -0.0300 | 0.0000 | -0.3500 | C | 3.9 | 0.27% |
| 12-22 | 10:49:22 | BE | 1 | 202.4200 | -0.1100 | -1.9800 | 0.0000 | -0.1000 | -2.1900 | F | 10.9 | 0.02% |
| 12-22 | 10:59:30 | NBIS | 2 | 92.8100 | -0.0600 | -1.8000 | 0.0000 | -0.0400 | -1.9000 | F | 6.5 | 0.03% |
| 12-22 | 10:59:30 | ANT | 1 | 138.0600 | -0.0300 | -1.3700 | 0.0000 | -0.1100 | -1.5100 | F | 2.9 | 0.00% |
| 12-22 | 11:05:05 | RIVN | 18 | 13.4500 | -0.0900 | -2.4300 | 0.0000 | 0.1800 | -2.3400 | F | 7.4 | 0.37% |
| 12-22 | 11:06:16 | RKLB | 4 | 56.2000 | -0.0600 | 1.1850 | -0.0850 | 0.0000 | 1.0400 | C | 5.3 | 0.88% |
| 12-22 | 11:07:43 | BE | 1 | 200.4800 | -0.0650 | 1.9500 | -0.0550 | 0.0000 | 1.8300 | C | 6.5 | 0.96% |
| 12-22 | 11:24:59 | FSLR | 1 | 152.4400 | -0.1150 | -1.1900 | -0.1050 | 0.0000 | -1.4100 | C | 15.1 | 0.40% |
| 12-22 | 11:29:14 | ON | 3 | 67.1400 | -0.0450 | 1.9650 | -0.0300 | 0.0000 | 1.8900 | C | 4.5 | 1.01% |
| 12-22 | 11:31:35 | TPR | 2 | 123.8100 | -0.1500 | 1.3200 | -0.1300 | 0.0000 | 1.0400 | C | 12.1 | 0.64% |
| 12-22 | 12:35:53 | MRNA | 1 | 248.2200 | -0.1550 | -0.9050 | 0.0000 | 0.0500 | -1.0100 | R | 12.5 | 0.64% |
| 12-22 | 12:35:54 | WULF | 25 | 9.8704 | -0.1250 | 2.8650 | 0.0000 | 0.0000 | 2.7400 | R | 10.1 | 2.22% |
| 12-22 | 12:35:55 | FLEX | 2 | 83.9900 | -0.0900 | 0.1800 | -0.0300 | 0.0000 | 0.0600 | C | 10.7 | 0.73% |
| 12-22 | 12:35:56 | ANT | 1 | 136.4500 | -0.0150 | -0.3150 | 0.0000 | -0.0400 | -0.3700 | R | 2.2 | 0.86% |
| 12-22 | 12:36:00 | TER | 1 | 223.9800 | -0.0750 | -0.2850 | 0.0000 | -0.0100 | -0.3700 | R | 6.7 | 0.90% |
| 12-22 | 12:36:04 | CLS | 1 | 227.3900 | -0.0800 | -2.2700 | 0.0000 | -0.0300 | -2.3800 | F | 7.0 | 0.30% |
| 12-22 | 12:36:07 | LRCX | 1 | 177.9800 | -0.0200 | 0.7150 | -0.0650 | 0.0000 | 0.6300 | C | 2.2 | 1.40% |
| 12-22 | 12:36:09 | QCOM | 1 | 160.7600 | -0.1300 | 0.9600 | -0.0300 | 0.0000 | 0.8000 | C | 16.2 | 0.98% |
| 12-22 | 12:36:11 | ASTS | 8 | 30.2100 | -0.0400 | 1.0000 | 0.0000 | -0.0800 | 0.8800 | R | 3.3 | 1.46% |
| 12-22 | 12:36:16 | KLAC | 1 | 137.1500 | -0.0350 | 0.9300 | -0.0650 | 0.0000 | 0.8300 | C | 5.1 | 1.33% |
| 12-22 | 12:36:21 | INTC | 4 | 56.0600 | -0.0200 | 0.8200 | 0.0000 | 0.0000 | 0.8000 | R | 1.8 | 1.47% |
| 12-22 | 12:36:22 | SNDK | 2 | 85.4200 | -0.0100 | 0.0700 | 0.0000 | 0.0000 | 0.0600 | R | 1.2 | 1.23% |
| 12-22 | 12:36:24 | NBIS | 2 | 93.2000 | -0.0500 | -0.8500 | 0.0000 | 0.0000 | -0.9000 | R | 5.4 | 0.64% |
| 12-22 | 12:36:27 | AAOI | 7 | 31.3600 | -0.1750 | 2.8350 | 0.0000 | -0.1400 | 2.5200 | R | 16.0 | 2.30% |
| 12-22 | 12:36:30 | MCHP | 3 | 65.2433 | -0.0150 | 1.3350 | -0.0400 | 0.0000 | 1.2800 | C | 1.5 | 0.98% |
| 12-22 | 12:36:32 | TWLO | 1 | 172.3300 | -0.1100 | 1.2500 | -0.0800 | 0.0000 | 1.0600 | C | 12.8 | 0.85% |
| 12-22 | 12:36:33 | HOOD | 3 | 73.9400 | -0.0300 | 2.6300 | -0.0400 | 0.0000 | 2.5600 | C | 2.7 | 1.22% |
| 12-22 | 12:36:37 | MRVL | 1 | 160.1000 | -0.0450 | 0.0100 | -0.0950 | 0.0000 | -0.1300 | C | 5.6 | 0.57% |
| 12-22 | 12:36:37 | HPE | 5 | 48.0100 | -0.0250 | 0.6250 | -0.0500 | 0.0000 | 0.5500 | C | 2.1 | 0.66% |
| 12-22 | 12:36:46 | CDE | 20 | 12.1000 | -0.1000 | 2.8000 | -0.1000 | 0.0000 | 2.6000 | C | 8.3 | 1.24% |
| 12-22 | 13:16:27 | ILMN | 1 | 233.2900 | -0.2900 | -1.7600 | -0.1700 | 0.0000 | -2.2200 | C | 24.9 | 0.12% |
| 12-22 | 13:48:00 | ASTS | 8 | 30.3400 | -0.0800 | -2.3200 | 0.0000 | -0.0800 | -2.4800 | F | 6.6 | -0.03% |
| 12-23 | 09:00:00 | MRK | 1 | 137.7900 | -0.0500 | -0.2200 | -0.0300 | 0.0000 | -0.3000 | C | 7.3 | 0.24% |
| 12-23 | 09:00:03 | RBLX | 3 | 76.4867 | -0.1050 | 1.0450 | -0.0600 | 0.0000 | 0.8800 | C | 9.2 | 1.12% |
| 12-23 | 09:00:06 | NFLX | 3 | 64.0900 | -0.0150 | 1.0500 | -0.0150 | 0.0000 | 1.0200 | C | 1.6 | 1.28% |
| 12-23 | 09:00:09 | CRWV | 4 | 53.1500 | -0.0400 | -0.1600 | 0.0000 | -0.0700 | -0.2700 | R | 7.5 | 1.03% |
| 12-23 | 09:00:13 | DIS | 1 | 134.2800 | -0.0200 | 0.6450 | -0.0150 | 0.0000 | 0.6100 | C | 3.0 | 0.74% |
| 12-23 | 09:00:16 | ORCL | 2 | 118.0250 | -0.0650 | -2.3450 | 0.0000 | -0.0500 | -2.4600 | F | 5.5 | 0.37% |
| 12-23 | 09:00:23 | FLEX | 2 | 83.9600 | -0.1600 | -0.7000 | 0.0000 | -0.1800 | -1.0400 | R | 19.1 | 0.72% |
| 12-23 | 09:00:27 | SPCX | 1 | 157.4100 | -0.0150 | 0.0950 | 0.0000 | -0.0700 | 0.0100 | R | 1.9 | 1.13% |
| 12-23 | 09:00:31 | NVDA | 1 | 136.0500 | -0.0200 | -0.2100 | -0.0100 | 0.0000 | -0.2400 | C | 1.5 | 0.36% |
| 12-23 | 09:00:35 | XOM | 1 | 158.8600 | -0.0150 | 0.6200 | -0.0050 | 0.0000 | 0.6000 | C | 1.9 | 0.48% |
| 12-23 | 09:00:40 | ANT | 1 | 148.8000 | -0.0100 | 1.1200 | 0.0000 | 0.0100 | 1.1200 | R | 1.3 | 2.02% |
| 12-23 | 09:00:46 | QCOM | 1 | 163.3800 | -0.0800 | -1.6200 | 0.0000 | -0.1700 | -1.8700 | F | 9.8 | 0.43% |
| 12-23 | 09:00:53 | VZ | 4 | 51.0400 | -0.0200 | -0.7200 | -0.0200 | 0.0000 | -0.7600 | C | 2.0 | -0.02% |
| 12-23 | 09:00:57 | CBRS | 1 | 130.8900 | -0.1850 | -1.3350 | 0.0000 | -0.3700 | -1.8900 | F | 28.3 | 0.34% |
| 12-23 | 09:01:00 | BE | 1 | 209.9800 | -0.1000 | -2.0000 | 0.0000 | 0.0800 | -2.0200 | F | 9.5 | 0.46% |
| 12-23 | 09:01:01 | MP | 5 | 44.0600 | -0.0750 | -2.2750 | 0.0000 | -0.0500 | -2.4000 | F | 6.8 | 0.25% |
| 12-23 | 09:01:03 | LSCC | 1 | 189.6000 | -0.2400 | -1.8900 | 0.0000 | -0.4000 | -2.5300 | F | 25.3 | 0.21% |
| 12-23 | 09:01:05 | CVX | 1 | 208.7000 | -0.0250 | 0.2950 | -0.0200 | 0.0000 | 0.2500 | C | 2.4 | 0.23% |
| 12-23 | 09:01:11 | PLTR | 1 | 207.3700 | -0.0450 | -2.0850 | 0.0000 | -0.0200 | -2.1500 | F | 4.3 | 0.03% |
| 12-23 | 09:01:11 | BP | 5 | 43.1600 | -0.0250 | -0.2000 | -0.0250 | 0.0000 | -0.2500 | C | 2.3 | 0.00% |
| 12-23 | 09:05:55 | KLAC | 1 | 136.8700 | -0.0350 | -1.3050 | 0.0000 | -0.1200 | -1.4600 | F | 5.1 | 0.43% |
| 12-23 | 09:07:25 | INTC | 4 | 56.3700 | -0.0200 | -2.1800 | 0.0000 | -0.0200 | -2.2200 | F | 1.8 | 0.35% |
| 12-23 | 09:18:24 | MCHP | 3 | 65.5300 | -0.0150 | -1.2300 | -0.0150 | 0.0000 | -1.2600 | C | 1.5 | 0.00% |
| 12-23 | 09:19:27 | FLEX | 2 | 83.5400 | -0.2100 | 0.1200 | -0.0900 | 0.0000 | -0.1800 | C | 25.2 | 0.19% |
| 12-23 | 09:19:28 | ON | 3 | 67.9400 | -0.0300 | 0.1350 | -0.0150 | 0.0000 | 0.0900 | C | 2.9 | 0.31% |
| 12-23 | 09:19:34 | MP | 5 | 43.0100 | -0.1500 | -2.2500 | 0.0000 | -0.0700 | -2.4700 | F | 14.0 | 0.05% |
| 12-23 | 09:19:45 | ANT | 1 | 149.9000 | -0.0150 | 0.6650 | 0.0000 | -0.0100 | 0.6400 | R | 4.7 | 1.67% |
| 12-23 | 09:19:46 | PLTR | 1 | 205.5000 | -0.0900 | 2.3150 | -0.0050 | 0.0000 | 2.2200 | C | 8.8 | 1.09% |
| 12-23 | 09:20:17 | SN | 1 | 237.8300 | -0.4150 | 4.2100 | -0.3650 | 0.0000 | 3.4300 | C | 35.0 | 1.60% |
| 12-23 | 09:20:42 | QCOM | 1 | 161.9000 | -0.0900 | 0.5350 | -0.0550 | 0.0000 | 0.3900 | C | 11.1 | 0.45% |
| 12-23 | 09:24:24 | CRWV | 4 | 52.8000 | -0.0500 | 1.8350 | -0.0550 | 0.0000 | 1.7300 | C | 2.8 | 1.38% |
| 12-23 | 09:35:29 | ANT | 1 | 150.7000 | -0.0100 | -1.5500 | 0.0000 | -0.0600 | -1.6200 | F | 1.3 | 0.48% |
| 12-23 | 09:36:19 | KLAC | 1 | 135.6500 | -0.1350 | 1.1200 | -0.0750 | 0.0000 | 0.9100 | C | 18.4 | 0.96% |
| 12-23 | 09:36:21 | SPCX | 1 | 158.8400 | -0.0250 | -0.7750 | 0.0000 | -0.1400 | -0.9400 | R | 3.1 | 0.67% |
| 12-23 | 09:57:17 | WMB | 3 | 73.7500 | -0.0450 | 0.1350 | -0.0300 | 0.0000 | 0.0600 | C | 4.1 | 0.22% |
| 12-23 | 09:58:32 | ANET | 1 | 229.9800 | -0.1200 | -0.6250 | -0.1750 | 0.0000 | -0.9200 | C | 10.4 | 0.14% |
| 12-23 | 10:03:03 | LSCC | 1 | 187.9700 | -0.2000 | -0.6700 | -0.1000 | 0.0000 | -0.9700 | C | 21.3 | 0.23% |
| 12-23 | 10:42:54 | WDAY | 1 | 164.4100 | -0.0650 | -0.2300 | -0.0650 | 0.0000 | -0.3600 | C | 7.9 | 0.23% |
| 12-23 | 10:42:57 | NTSK | 6 | 39.4600 | -0.0900 | -2.3700 | 0.0000 | -0.0600 | -2.5200 | F | 7.6 | 0.03% |
| 12-23 | 10:43:09 | HPQ | 7 | 31.8200 | -0.0350 | 1.4700 | -0.0350 | 0.0000 | 1.4000 | C | 3.1 | 0.66% |
| 12-23 | 10:43:22 | MP | 5 | 44.6200 | -0.0400 | -0.4100 | 0.0000 | -0.1000 | -0.5500 | R | 3.6 | 1.08% |
| 12-23 | 10:43:27 | LULU | 2 | 93.6900 | -0.0500 | 0.8600 | -0.0700 | 0.0000 | 0.7400 | C | 5.3 | 0.69% |
| 12-23 | 10:43:30 | SN | 1 | 241.2200 | -0.1250 | 0.8250 | -0.3800 | 0.0000 | 0.3200 | C | 10.4 | 0.52% |
| 12-23 | 10:43:31 | TPR | 2 | 122.9700 | -0.0500 | -0.7100 | -0.0600 | 0.0000 | -0.8200 | C | 4.1 | 0.19% |
| 12-23 | 10:43:35 | MRNA | 1 | 242.8500 | -0.1750 | 4.9500 | -0.0750 | 0.0000 | 4.7000 | C | 14.4 | 2.08% |
| 12-23 | 10:43:55 | OKTA | 1 | 228.6300 | -0.3100 | 2.7950 | -0.2150 | 0.0000 | 2.2700 | C | 27.2 | 1.19% |
| 12-23 | 10:44:04 | ATI | 1 | 218.5900 | -0.0750 | 0.4900 | -0.0950 | 0.0000 | 0.3200 | C | 6.9 | 0.31% |
| 12-23 | 10:44:08 | NU | 18 | 13.2600 | -0.0900 | 0.5400 | -0.0900 | 0.0000 | 0.3600 | C | 7.5 | 0.23% |
| 12-23 | 10:44:16 | NEM | 2 | 106.6000 | -0.0400 | 0.9000 | -0.0200 | 0.0000 | 0.8400 | C | 3.8 | 0.68% |
| 12-23 | 10:44:22 | UAL | 2 | 105.8500 | -0.0900 | 1.3800 | -0.1300 | 0.0000 | 1.1600 | C | 8.5 | 0.61% |
| 12-23 | 10:44:26 | CCL | 8 | 30.4100 | -0.0400 | 0.7200 | -0.0400 | 0.0000 | 0.6400 | C | 3.3 | 0.30% |
| 12-23 | 10:45:10 | FTNT | 1 | 199.5700 | -0.0550 | -0.8050 | -0.0800 | 0.0000 | -0.9400 | C | 5.5 | 0.23% |
| 12-23 | 10:45:28 | AEM | 1 | 168.7500 | -0.1150 | 0.7200 | -0.0550 | 0.0000 | 0.5500 | C | 13.6 | 0.45% |
| 12-23 | 10:45:50 | S | 7 | 34.4114 | -0.0400 | -2.3500 | 0.0000 | -0.0700 | -2.4600 | F | 3.3 | 0.07% |
| 12-23 | 10:46:06 | BB | 18 | 13.4000 | -0.0900 | -0.8100 | 0.0000 | 0.0000 | -0.9000 | R | 7.5 | 0.67% |
| 12-23 | 10:46:19 | CTSH | 4 | 59.7300 | -0.0600 | 0.3800 | -0.0400 | 0.0000 | 0.2800 | C | 5.0 | 0.15% |
| 12-23 | 10:48:18 | ROST | 1 | 194.8700 | 0.1850 | 0.6100 | -0.0850 | 0.0000 | 0.7100 | C | 19.0 | 0.54% |
| 12-23 | 10:48:30 | MP | 5 | 44.5400 | -0.0750 | 1.9250 | -0.0500 | 0.0000 | 1.8000 | C | 6.7 | 1.67% |
| 12-23 | 11:10:53 | BB | 18 | 13.3800 | -0.0900 | -2.4300 | 0.0000 | -0.1800 | -2.7000 | F | 7.5 | 0.07% |
| 12-23 | 11:25:16 | BB | 18 | 13.2800 | -0.0900 | -2.4300 | 0.0000 | 0.0000 | -2.5200 | F | 7.5 | 0.00% |
| 12-23 | 11:41:33 | NTSK | 6 | 38.9800 | 0.0000 | 0.9400 | -0.0200 | 0.0000 | 0.9200 | C | 5.1 | 0.56% |
| 12-23 | 12:06:16 | S | 7 | 34.0800 | -0.0700 | 0.6300 | -0.0700 | 0.0000 | 0.4900 | C | 5.9 | 0.38% |
| 12-23 | 13:26:03 | OKTA | 1 | 230.9300 | -0.2150 | 0.0350 | -0.2000 | 0.0000 | -0.3800 | C | 18.6 | 0.19% |
| 12-23 | 13:26:03 | APLD | 21 | 11.3800 | -0.1050 | -1.2200 | -0.1050 | 0.0000 | -1.4300 | C | 8.8 | 0.48% |
| 12-23 | 13:26:05 | MSTR | 4 | 60.9800 | -0.0200 | 1.1000 | -0.0200 | 0.0000 | 1.0600 | C | 1.6 | 0.95% |
| 12-23 | 13:26:05 | FISV | 4 | 50.5000 | -0.0400 | 0.9650 | -0.0350 | 0.0000 | 0.8900 | C | 4.0 | 0.58% |
| 12-23 | 13:26:06 | CLS | 1 | 225.8700 | -0.1300 | 1.2850 | -0.0550 | 0.0000 | 1.1000 | C | 11.5 | 1.04% |
| 12-23 | 13:26:07 | CRWV | 4 | 55.9175 | -0.0350 | -1.1150 | 0.0000 | -0.1700 | -1.3200 | R | 3.1 | 0.61% |
| 12-23 | 13:26:07 | TWLO | 1 | 174.7500 | -0.1500 | -0.2550 | -0.0850 | 0.0000 | -0.4900 | C | 17.2 | 0.18% |
| 12-23 | 13:26:08 | ZM | 2 | 88.0500 | -0.0600 | 0.2600 | -0.0400 | 0.0000 | 0.1600 | C | 6.8 | 0.35% |
| 12-23 | 13:26:17 | ADSK | 1 | 215.9400 | -0.0700 | -0.1750 | -0.1050 | 0.0000 | -0.3500 | C | 6.5 | 0.15% |
| 12-23 | 13:26:19 | VIK | 2 | 96.0100 | -0.0300 | 0.8100 | -0.0600 | 0.0000 | 0.7200 | C | 3.1 | 0.51% |
| 12-23 | 13:26:34 | BE | 1 | 213.3100 | -0.0350 | 2.1550 | -0.0800 | 0.0000 | 2.0400 | C | 5.2 | 1.12% |
| 12-23 | 13:26:34 | KLAC | 1 | 139.0600 | -0.0600 | 0.4550 | -0.0150 | 0.0000 | 0.3800 | C | 8.6 | 0.56% |
| 12-23 | 13:26:37 | IREN | 19 | 12.5100 | -0.0950 | -2.5650 | 0.0000 | 0.0000 | -2.6600 | F | 8.0 | 0.16% |
| 12-23 | 13:26:48 | RBRK | 1 | 141.3500 | -0.0800 | 0.5850 | -0.0950 | 0.0000 | 0.4100 | C | 17.0 | 0.53% |
| 12-23 | 13:26:54 | NTSK | 6 | 39.0600 | -0.0600 | 0.3300 | -0.0300 | 0.0000 | 0.2400 | C | 5.1 | 0.45% |
| 12-23 | 13:27:08 | TGTX | 3 | 66.0000 | -0.1500 | 0.4350 | -0.1350 | 0.0000 | 0.1500 | C | 15.2 | 0.39% |
| 12-23 | 13:27:10 | ALAB | 1 | 206.9900 | -0.1550 | 2.1600 | -0.0450 | 0.0000 | 1.9600 | C | 15.0 | 1.29% |
| 12-23 | 13:27:12 | PAYX | 2 | 110.2600 | -0.1200 | 1.0300 | -0.0900 | 0.0000 | 0.8200 | C | 5.4 | 0.56% |
| 12-23 | 13:27:21 | CRCL | 5 | 46.3800 | -0.1200 | 0.8950 | -0.0250 | 0.0000 | 0.7500 | C | 10.4 | 0.60% |
| 12-23 | 13:28:17 | WSM | 1 | 176.6000 | -0.0900 | 0.1250 | -0.0550 | 0.0000 | -0.0200 | C | 10.2 | 0.16% |
| 12-24 | 09:00:00 | IREN | 18 | 13.3100 | -0.0900 | 3.1500 | 0.0000 | 0.0000 | 3.0600 | R | 7.5 | 2.48% |
| 12-24 | 09:00:04 | NVDA | 1 | 142.8600 | -0.0100 | 0.3350 | -0.0050 | 0.0000 | 0.3200 | C | 1.4 | 0.30% |
| 12-24 | 09:00:07 | CSCO | 1 | 132.6200 | -0.0450 | 0.4850 | -0.0100 | 0.0000 | 0.4300 | C | 6.8 | 1.02% |
| 12-24 | 09:00:11 | WMB | 3 | 74.2100 | -0.0750 | 1.6800 | -0.0450 | 0.0000 | 1.5600 | C | 6.7 | 0.82% |
| 12-24 | 09:00:14 | EQT | 5 | 48.3500 | -0.0500 | 1.7500 | -0.0500 | 0.0000 | 1.6500 | C | 4.1 | 1.04% |
| 12-24 | 09:00:22 | FANG | 1 | 174.2000 | -0.1000 | 1.2300 | -0.0900 | 0.0000 | 1.0400 | C | 11.5 | 0.74% |
| 12-24 | 09:00:27 | MCHP | 3 | 67.2200 | -0.0300 | 2.1600 | -0.0300 | 0.0000 | 2.1000 | C | 3.0 | 1.29% |
| 12-24 | 09:00:34 | MSTR | 3 | 64.5067 | 0.0000 | 2.6200 | 0.0000 | -0.0200 | 2.6000 | R | 4.1 | 2.66% |
| 12-24 | 09:00:39 | ANT | 1 | 157.8000 | 0.0500 | 1.3100 | 0.0000 | -0.0200 | 1.3400 | R | 3.8 | 1.94% |
| 12-24 | 09:00:42 | SNDK | 2 | 90.5900 | -0.0100 | -1.7700 | 0.0000 | 0.0800 | -1.7000 | F | 1.1 | 0.17% |
| 12-24 | 09:00:47 | ADBE | 1 | 208.9900 | -0.0850 | 0.7150 | -0.0500 | 0.0000 | 0.5800 | C | 8.1 | 0.47% |
| 12-24 | 09:00:50 | MP | 6 | 38.6017 | -0.0850 | -1.0050 | 0.0000 | 0.1400 | -0.9500 | R | 7.3 | 0.54% |
| 12-24 | 09:00:55 | LSCC | 1 | 186.2600 | -0.3700 | 1.2150 | -0.2050 | 0.0000 | 0.6400 | C | 39.8 | 1.07% |
| 12-24 | 09:00:58 | SHOP | 1 | 182.3000 | -0.1400 | -0.2000 | -0.0500 | 0.0000 | -0.3900 | C | 15.4 | 0.43% |
| 12-24 | 09:01:01 | VZ | 4 | 51.2700 | -0.0200 | -0.0400 | -0.0200 | 0.0000 | -0.0800 | C | 2.0 | 0.25% |
| 12-24 | 09:01:02 | SMCI | 8 | 27.8800 | -0.0400 | 0.8400 | 0.0000 | -0.3200 | 0.4800 | R | 3.6 | 1.51% |
| 12-24 | 09:01:02 | ORCL | 2 | 120.2900 | -0.0700 | -0.5100 | -0.0400 | 0.0000 | -0.6200 | C | 5.8 | 0.13% |
| 12-24 | 09:01:06 | INTC | 4 | 57.9900 | -0.0300 | -0.7100 | -0.0200 | 0.0000 | -0.7600 | C | 2.6 | 0.24% |
| 12-24 | 09:01:08 | ANET | 1 | 235.3300 | -0.1350 | -0.0150 | -0.1000 | 0.0000 | -0.2500 | C | 11.5 | 0.38% |
| 12-24 | 09:01:08 | NOW | 3 | 79.0333 | -0.0250 | 3.4650 | -0.0300 | 0.0000 | 3.4100 | C | 3.8 | 1.54% |
| 12-24 | 09:03:06 | MP | 6 | 38.4800 | -0.1200 | 8.7000 | 0.0000 | 0.0000 | 8.5800 | R | 10.4 | 5.04% |
| 12-24 | 09:15:44 | PLTR | 1 | 208.6700 | -0.0450 | -0.4950 | -0.0700 | 0.0000 | -0.6100 | C | 4.3 | 0.10% |
| 12-24 | 09:15:49 | CRWV | 4 | 56.7300 | -0.0400 | -0.0800 | 0.0000 | -0.1100 | -0.2300 | R | 3.5 | 0.97% |
| 12-24 | 09:16:12 | MSTR | 3 | 64.8000 | -0.0300 | 0.1800 | 0.0000 | -0.1000 | 0.0500 | R | 3.1 | 1.20% |
| 12-24 | 09:41:07 | ANT | 1 | 159.3500 | -0.0250 | 1.0150 | -0.0200 | 0.0000 | 0.9700 | C | 3.1 | 1.58% |
| 12-24 | 09:41:08 | IREN | 18 | 13.5100 | -0.0900 | 4.7700 | 0.0000 | 0.0000 | 4.6800 | R | 7.4 | 3.03% |
| 12-24 | 09:41:08 | MRVL | 1 | 162.1100 | -0.0350 | 0.3800 | -0.0650 | 0.0000 | 0.2800 | C | 4.3 | 0.51% |
| 12-24 | 09:45:40 | C | 2 | 112.2400 | -0.0100 | 0.2800 | -0.0100 | 0.0000 | 0.2600 | C | 0.9 | 0.12% |
| 12-24 | 09:57:02 | MSTR | 3 | 64.9567 | -0.0300 | 2.7150 | -0.0150 | 0.0000 | 2.6700 | C | 3.1 | 1.88% |
| 12-24 | 10:21:24 | SMCI | 8 | 28.0900 | -0.0400 | -1.2000 | -0.0400 | 0.0000 | -1.2800 | C | 3.6 | 0.00% |
| 12-28 | 09:00:00 | KO | 2 | 94.6900 | -0.0100 | 0.8400 | -0.0100 | 0.0000 | 0.8200 | C | 1.1 | 0.49% |
| 12-28 | 09:00:05 | SNDK | 2 | 85.1050 | 0.0100 | 3.5000 | 0.0000 | 0.0100 | 3.5200 | R | 1.2 | 3.21% |
| 12-28 | 09:00:09 | IREN | 18 | 13.6100 | -0.0900 | 4.9500 | 0.0000 | 0.0000 | 4.8600 | R | 7.4 | 3.42% |
| 12-28 | 09:00:12 | HOOD | 3 | 74.9900 | -0.0600 | -2.2800 | 0.0000 | 0.0000 | -2.3400 | F | 5.3 | 0.47% |
| 12-28 | 09:00:17 | CCL | 8 | 29.7700 | -0.0400 | 0.8000 | -0.0400 | 0.0000 | 0.7200 | C | 3.4 | 0.74% |
| 12-28 | 09:00:21 | VRT | 1 | 185.9900 | -0.1150 | -1.1800 | -0.0550 | 0.0000 | -1.3500 | C | 12.4 | 0.51% |
| 12-28 | 09:00:25 | INTC | 4 | 56.5200 | -0.0300 | 0.7900 | 0.0000 | -0.0300 | 0.7300 | R | 2.7 | 1.57% |
| 12-28 | 09:00:34 | CRWV | 4 | 55.8975 | -0.0850 | 4.4150 | 0.0000 | -0.1100 | 4.2200 | R | 6.7 | 3.14% |
| 12-28 | 09:00:39 | MRVL | 1 | 158.9800 | -0.0800 | 0.1600 | 0.0000 | -0.0600 | 0.0200 | R | 10.1 | 1.19% |
| 12-28 | 09:00:47 | BE | 1 | 207.9100 | -0.1550 | 0.3250 | 0.0000 | -0.0800 | 0.0900 | R | 14.9 | 1.14% |
| 12-28 | 09:00:53 | ANET | 1 | 234.3800 | -0.1650 | -1.3000 | -0.1150 | 0.0000 | -1.5800 | C | 14.1 | 0.45% |
| 12-28 | 09:00:57 | LRCX | 1 | 181.0500 | -0.0500 | 0.3500 | 0.0000 | -0.0200 | 0.2800 | R | 5.5 | 1.38% |
| 12-28 | 09:01:01 | NKE | 5 | 33.6000 | -0.0250 | -1.1000 | -0.0250 | 0.0000 | -1.1500 | C | 3.0 | 0.25% |
| 12-28 | 09:01:01 | PM | 1 | 186.0700 | -0.1150 | -0.3700 | -0.0850 | 0.0000 | -0.5700 | C | 12.4 | 0.01% |
| 12-28 | 09:01:02 | NBIS | 2 | 92.2500 | -0.1300 | -0.2100 | 0.0000 | -0.0600 | -0.4000 | R | 14.1 | 0.98% |
| 12-28 | 09:01:02 | KLAC | 1 | 138.9700 | -0.0900 | -0.1400 | 0.0000 | -0.0600 | -0.2900 | R | 13.0 | 0.89% |
| 12-28 | 09:01:03 | B | 7 | 35.5100 | -0.0350 | -0.3500 | -0.0350 | 0.0000 | -0.4200 | C | 2.8 | 0.42% |
| 12-28 | 09:01:06 | CMCSA | 9 | 27.4800 | -0.0450 | 1.1700 | -0.0450 | 0.0000 | 1.0800 | C | 3.6 | 0.56% |
| 12-28 | 09:01:07 | NVDA | 1 | 139.5300 | -0.0100 | 0.4700 | -0.0100 | 0.0000 | 0.4500 | C | 1.4 | 0.55% |
| 12-28 | 09:01:08 | TJX | 1 | 141.7300 | -0.0850 | -1.0750 | -0.0500 | 0.0000 | -1.2100 | C | 12.0 | 0.01% |
| 12-28 | 09:18:03 | CRWV | 4 | 57.0400 | -0.0800 | -2.2400 | 0.0000 | -0.1800 | -2.5000 | F | 7.0 | 0.04% |
| 12-28 | 09:18:09 | NOW | 3 | 79.8400 | -0.0400 | -1.4400 | -0.0200 | 0.0000 | -1.5000 | C | 3.3 | 0.31% |
| 12-28 | 09:19:47 | RBLX | 3 | 78.0200 | -0.1500 | -0.4350 | -0.0750 | 0.0000 | -0.6600 | C | 12.8 | 0.17% |
| 12-28 | 09:24:18 | VZ | 4 | 51.5200 | -0.0200 | -0.1600 | -0.0200 | 0.0000 | -0.2000 | C | 1.9 | 0.04% |
| 12-28 | 09:24:24 | SNDK | 2 | 86.8950 | -0.0100 | -0.1400 | 0.0000 | -0.0300 | -0.1800 | R | 1.2 | 1.13% |
| 12-28 | 09:24:24 | NVO | 6 | 40.2700 | -0.0300 | 0.4800 | -0.0300 | 0.0000 | 0.4200 | C | 2.5 | 0.52% |
| 12-28 | 09:42:18 | IREN | 18 | 13.6289 | -0.1800 | -2.5000 | 0.0000 | 0.0000 | -2.6800 | F | 7.3 | 0.15% |
| 12-28 | 09:45:07 | INTC | 4 | 56.7500 | -0.0600 | 0.3200 | -0.0300 | 0.0000 | 0.2300 | C | 1.8 | 0.21% |
| 12-28 | 09:45:13 | KLAC | 1 | 138.6700 | -0.0750 | -0.3450 | -0.0800 | 0.0000 | -0.5000 | C | 10.8 | 0.27% |
| 12-28 | 09:48:36 | CRWV | 4 | 55.3900 | -0.0700 | -0.1700 | 0.0000 | 0.0000 | -0.2400 | R | 6.3 | 1.05% |
| 12-28 | 09:50:46 | SNDK | 2 | 86.9100 | -0.0100 | -1.7300 | 0.0000 | -0.1000 | -1.8400 | F | 1.2 | 0.19% |
| 12-28 | 10:00:17 | TPR | 1 | 132.5000 | -0.0700 | -1.3300 | 0.0000 | -0.1500 | -1.5500 | F | 16.6 | -0.06% |
| 12-28 | 10:04:15 | SNDK | 2 | 86.0050 | -0.0100 | -0.3300 | -0.0100 | 0.0000 | -0.3500 | C | 1.2 | 0.06% |
| 12-28 | 10:05:32 | HOOD | 3 | 74.0800 | -0.0450 | -0.6150 | -0.0300 | 0.0000 | -0.6900 | C | 4.1 | 0.16% |
| 12-28 | 10:06:32 | CRWV | 4 | 55.3475 | -0.0350 | 1.6450 | -0.0400 | 0.0000 | 1.5700 | C | 3.2 | 0.76% |
| 12-28 | 10:16:16 | LRCX | 1 | 181.7500 | -0.0550 | -0.2350 | -0.0600 | 0.0000 | -0.3500 | C | 6.1 | 0.03% |
| 12-28 | 10:59:53 | CBRS | 2 | 121.9700 | -0.1900 | -0.7050 | -0.1050 | 0.0000 | -1.0000 | C | 15.6 | 0.10% |
| 12-28 | 10:59:55 | IONQ | 8 | 29.2737 | -0.0550 | 0.7950 | -0.0500 | 0.0000 | 0.6900 | C | 4.7 | 0.53% |
| 12-28 | 10:59:57 | MP | 5 | 42.2440 | -0.0650 | 1.4950 | 0.0000 | -0.0300 | 1.4000 | R | 4.3 | 1.86% |
| 12-28 | 10:59:59 | APLD | 21 | 11.3600 | -0.1050 | 0.4200 | -0.1050 | 0.0000 | 0.2100 | C | 8.8 | 0.66% |
| 12-28 | 11:00:04 | CRWV | 4 | 56.3600 | -0.0600 | 1.7400 | -0.0400 | 0.0000 | 1.6400 | C | 1.8 | 0.81% |
| 12-28 | 11:00:04 | ASTS | 9 | 26.3378 | -0.1250 | -0.3950 | -0.0900 | 0.0000 | -0.6100 | C | 10.6 | 0.17% |
| 12-28 | 11:00:40 | ORCL | 2 | 116.7200 | -0.0300 | 0.7400 | -0.0300 | 0.0000 | 0.6800 | C | 2.6 | 0.32% |
| 12-28 | 11:00:58 | RIVN | 20 | 12.4200 | -0.1000 | 2.8000 | -0.1000 | 0.0000 | 2.6000 | C | 8.1 | 1.25% |
| 12-28 | 11:03:09 | ATI | 1 | 222.5900 | -0.0750 | 1.0350 | -0.2000 | 0.0000 | 0.7600 | C | 6.7 | 0.43% |
| 12-28 | 11:03:49 | BE | 1 | 209.8900 | -0.0600 | 0.7200 | -0.0500 | 0.0000 | 0.6100 | C | 5.7 | 0.34% |
| 12-28 | 11:33:37 | MP | 5 | 42.5700 | -0.0750 | -2.1250 | 0.0000 | -0.1000 | -2.3000 | F | 7.0 | 0.45% |
| 12-28 | 11:50:04 | MP | 5 | 42.1500 | -0.0500 | 1.5700 | -0.0300 | 0.0000 | 1.4900 | C | 4.7 | 0.74% |
| 12-28 | 12:55:40 | S | 7 | 34.8200 | -0.0350 | -0.8050 | -0.0700 | 0.0000 | -0.9100 | C | 2.9 | 0.23% |
| 12-28 | 12:55:40 | RIVN | 19 | 12.5600 | -0.0950 | 2.1000 | -0.0950 | 0.0000 | 1.9100 | C | 8.0 | 1.04% |
| 12-28 | 12:55:41 | ON | 3 | 68.4200 | -0.0150 | 1.0850 | -0.0300 | 0.0000 | 1.0400 | C | 1.5 | 0.90% |
| 12-28 | 12:55:47 | U | 4 | 53.5400 | -0.0400 | 2.7000 | -0.0300 | 0.0000 | 2.6300 | C | 3.7 | 1.83% |
| 12-28 | 12:55:57 | LSCC | 1 | 179.9900 | -0.1350 | -1.7250 | 0.0000 | -0.0300 | -1.8900 | F | 15.0 | 0.17% |
| 12-28 | 12:57:02 | TEAM | 1 | 128.0900 | -0.0600 | -0.3600 | -0.0300 | 0.0000 | -0.4500 | C | 9.4 | 0.15% |
| 12-28 | 12:57:07 | EXPE | 1 | 231.9100 | -0.1200 | 0.8200 | -0.0500 | 0.0000 | 0.6500 | C | 10.4 | 0.51% |
| 12-29 | 09:00:00 | MMM | 1 | 190.2300 | -0.1200 | 0.1450 | -0.0550 | 0.0000 | -0.0300 | C | 12.6 | 0.14% |
| 12-29 | 09:00:04 | COP | 1 | 139.5500 | -0.0200 | -0.3950 | -0.0150 | 0.0000 | -0.4300 | C | 2.9 | 0.32% |
| 12-29 | 09:00:08 | RBLX | 2 | 79.0600 | -0.0300 | -1.5100 | 0.0000 | -0.0100 | -1.5500 | F | 3.8 | 0.15% |
| 12-29 | 09:00:21 | INTC | 4 | 58.0600 | -0.0050 | -2.2750 | 0.0000 | -0.1000 | -2.3800 | F | 3.0 | 0.24% |
| 12-29 | 09:00:26 | MP | 5 | 43.7000 | -0.1300 | 2.7800 | 0.0000 | 0.0000 | 2.6500 | R | 11.9 | 2.36% |
| 12-29 | 09:00:33 | CRWV | 4 | 58.9775 | -0.0650 | -2.3650 | 0.0000 | 0.0000 | -2.4300 | F | 5.5 | 0.41% |
| 12-29 | 09:00:36 | MSTR | 3 | 63.7900 | -0.0400 | -1.8500 | 0.0000 | 0.0000 | -1.8900 | F | 4.2 | 0.11% |
| 12-29 | 09:00:44 | XOM | 1 | 163.0400 | 0.0000 | -0.2900 | -0.0100 | 0.0000 | -0.3000 | C | 2.5 | 0.37% |
| 12-29 | 09:00:48 | IREN | 17 | 14.5200 | -0.0850 | -2.6350 | 0.0000 | 0.0000 | -2.7200 | F | 6.9 | 0.48% |
| 12-29 | 09:00:57 | RGTI | 22 | 11.2600 | -0.1100 | 0.5500 | 0.0000 | 0.0000 | 0.4400 | R | 8.9 | 1.38% |
| 12-29 | 09:01:02 | NKE | 7 | 33.9700 | -0.0350 | -2.4850 | 0.0000 | 0.0000 | -2.5200 | F | 2.9 | 0.00% |
| 12-29 | 09:01:06 | IONQ | 7 | 34.1400 | -0.0650 | -0.8450 | 0.0000 | -0.0500 | -0.9600 | R | 6.3 | 0.91% |
| 12-29 | 09:01:07 | SHOP | 1 | 177.1700 | -0.0800 | -0.0300 | -0.0800 | 0.0000 | -0.1900 | C | 9.0 | 0.43% |
| 12-29 | 09:01:13 | ANT | 1 | 157.0200 | -0.0400 | 0.5300 | 0.0000 | 0.0100 | 0.5000 | R | 5.1 | 1.60% |
| 12-29 | 09:01:15 | CVX | 1 | 215.3000 | -0.0200 | -0.6700 | -0.0100 | 0.0000 | -0.7000 | C | 1.9 | 0.34% |
| 12-29 | 09:01:18 | DVN | 5 | 44.2860 | 0.0150 | -2.2450 | 0.0000 | 0.0000 | -2.2300 | F | 2.3 | 0.26% |
| 12-29 | 09:01:18 | CSCO | 1 | 134.3500 | -0.0450 | 0.6500 | -0.0150 | 0.0000 | 0.5900 | C | 5.2 | 0.57% |
| 12-29 | 09:01:19 | LRCX | 1 | 183.5900 | -0.0600 | -1.8200 | 0.0000 | -0.2000 | -2.0800 | F | 6.5 | 0.10% |
| 12-29 | 09:01:19 | OKTA | 1 | 236.5600 | -0.6000 | 5.6400 | -0.2000 | 0.0000 | 4.8400 | C | 50.9 | 2.93% |
| 12-29 | 09:01:20 | BE | 1 | 218.0000 | -0.1100 | -0.9000 | 0.0000 | -0.1700 | -1.1800 | R | 10.1 | 0.66% |
| 12-29 | 09:04:40 | IONQ | 7 | 34.0700 | -0.0700 | -0.9800 | 0.0000 | -0.0700 | -1.1200 | R | 5.9 | 0.65% |
| 12-29 | 09:05:01 | RGTI | 22 | 11.3000 | -0.1100 | -0.1100 | 0.0000 | -0.4900 | -0.7100 | R | 8.9 | 1.02% |
| 12-29 | 09:08:57 | WULF | 22 | 10.9100 | -0.1100 | -2.5300 | 0.0000 | -0.2200 | -2.8600 | F | 9.2 | 0.18% |
| 12-29 | 09:08:57 | DIS | 1 | 135.6100 | -0.0100 | -0.5300 | -0.0200 | 0.0000 | -0.5600 | C | 1.5 | 0.00% |
| 12-29 | 09:09:18 | ASTS | 8 | 27.8900 | -0.0800 | -2.2400 | 0.0000 | 0.0800 | -2.2400 | F | 7.2 | 0.16% |
| 12-29 | 09:10:06 | MRNA | 1 | 242.8100 | -0.3200 | 5.8400 | -0.2000 | 0.0000 | 5.3200 | C | 26.4 | 2.88% |
| 12-29 | 09:10:08 | AKAM | 2 | 120.0100 | -0.2300 | 1.8200 | -0.1100 | 0.0000 | 1.4800 | C | 19.2 | 1.47% |
| 12-29 | 09:10:10 | FTNT | 1 | 206.2400 | -0.1450 | 2.5100 | -0.0850 | 0.0000 | 2.2800 | C | 14.1 | 1.67% |
| 12-29 | 09:11:23 | WMT | 2 | 124.3900 | -0.0200 | -0.1700 | -0.0100 | 0.0000 | -0.2000 | C | 1.6 | 0.06% |
| 12-29 | 09:12:16 | BE | 1 | 215.6100 | -0.0300 | 0.2400 | 0.0000 | -0.1400 | 0.0700 | R | 2.8 | 1.15% |
| 12-29 | 09:24:13 | MP | 5 | 44.1800 | -0.1250 | 0.4250 | 0.0000 | -0.1000 | 0.2000 | R | 11.3 | 1.18% |
| 12-29 | 09:40:12 | MP | 5 | 44.2420 | -0.1050 | -1.9550 | 0.0000 | 0.0300 | -2.0300 | F | 7.7 | -0.07% |
| 12-29 | 09:41:10 | TPR | 1 | 132.1600 | -0.0550 | 0.4500 | -0.0950 | 0.0000 | 0.3000 | C | 8.3 | 0.60% |
| 12-29 | 09:51:26 | MP | 5 | 43.5600 | -0.1250 | -2.2250 | 0.0000 | -0.1500 | -2.5000 | F | 11.5 | 0.32% |
| 12-29 | 09:54:43 | IONQ | 7 | 33.1600 | -0.1050 | -2.3450 | 0.0000 | 0.0700 | -2.3800 | F | 9.1 | 0.36% |
| 12-29 | 09:56:14 | ANT | 1 | 157.5600 | -0.0300 | -1.5700 | 0.0000 | 0.0400 | -1.5600 | F | 3.8 | 0.33% |
| 12-29 | 10:00:44 | IONQ | 7 | 32.8600 | -0.0700 | -1.0500 | 0.0000 | -0.0300 | -1.1500 | R | 6.1 | 0.62% |
| 12-29 | 10:01:17 | RGTI | 22 | 10.8900 | -0.1100 | -2.5300 | 0.0000 | 0.0000 | -2.6400 | F | 9.2 | 0.18% |
| 12-29 | 10:06:02 | DVN | 5 | 43.8900 | -0.0250 | -0.0500 | -0.0150 | 0.0000 | -0.0900 | + | 2.3 | 0.10% |
| 12-29 | 10:10:09 | MP | 5 | 43.2300 | -0.1000 | -2.1500 | 0.0000 | -0.1000 | -2.3500 | F | 9.3 | 0.20% |
| 12-29 | 10:10:30 | BE | 1 | 214.7500 | -0.0650 | -0.1300 | -0.1050 | 0.0000 | -0.3000 | C | 6.1 | 0.10% |
| 12-29 | 10:10:52 | INTC | 4 | 57.4700 | -0.0200 | 0.5600 | -0.0200 | 0.0000 | 0.5200 | C | 1.7 | 0.40% |
| 12-29 | 10:14:51 | DASH | 1 | 174.9600 | -0.0650 | 0.0050 | -0.0700 | 0.0000 | -0.1300 | C | 7.4 | 0.03% |
| 12-29 | 10:17:25 | NKE | 7 | 33.5600 | -0.0350 | 0.2800 | -0.0350 | 0.0000 | 0.2100 | C | 3.0 | 0.15% |
| 12-29 | 10:18:32 | RGTI | 23 | 10.6500 | -0.1150 | -2.4150 | 0.0000 | 0.0000 | -2.5300 | F | 9.4 | -0.05% |
| 12-29 | 10:22:02 | IONQ | 7 | 32.4000 | -0.0350 | 0.3600 | -0.0650 | 0.0000 | 0.2600 | C | 3.1 | 0.49% |
| 12-29 | 10:24:51 | RBLX | 3 | 78.3100 | -0.0550 | 0.0550 | -0.0300 | 0.0000 | -0.0300 | C | 4.7 | 0.03% |
| 12-29 | 10:40:14 | TEVA | 6 | 39.9800 | -0.0300 | 0.3300 | -0.0600 | 0.0000 | 0.2400 | C | 2.5 | 0.26% |
| 12-29 | 10:40:15 | IREN | 17 | 14.1500 | -0.0850 | -0.0850 | 0.0000 | 0.0000 | -0.1700 | R | 7.1 | 1.20% |
| 12-29 | 10:40:21 | KLAC | 1 | 139.6300 | -0.0600 | 0.3700 | -0.0300 | 0.0000 | 0.2800 | C | 8.6 | 0.53% |
| 12-29 | 10:40:28 | SNDK | 2 | 86.2400 | -0.0100 | -0.4000 | -0.0100 | 0.0000 | -0.4200 | C | 1.2 | 0.43% |
| 12-29 | 10:40:31 | WULF | 23 | 10.7000 | -0.1150 | 0.8050 | 0.0000 | -0.2300 | 0.4600 | R | 9.4 | 1.54% |
| 12-29 | 10:40:34 | EQT | 5 | 46.7100 | -0.0250 | 1.6500 | -0.0250 | 0.0000 | 1.6000 | C | 2.1 | 0.96% |
| 12-29 | 10:41:42 | APLD | 20 | 11.9100 | -0.1000 | 0.1000 | 0.0000 | 0.0000 | 0.0000 | R | 8.4 | 1.18% |
| 12-29 | 10:42:03 | BE | 1 | 214.9500 | -0.0500 | -2.1500 | 0.0000 | -0.1100 | -2.3100 | F | 4.7 | 0.41% |
| 12-29 | 10:42:15 | NTSK | 6 | 41.3600 | -0.0900 | -2.4300 | 0.0000 | -0.1200 | -2.6400 | F | 7.3 | 0.10% |
| 12-29 | 10:43:13 | DINO | 2 | 90.0600 | -0.0400 | 0.6100 | -0.0700 | 0.0000 | 0.5000 | C | 4.4 | 0.43% |
| 12-29 | 11:01:02 | NTSK | 6 | 40.9900 | -0.1950 | 2.7350 | -0.0400 | 0.0000 | 2.5000 | C | 15.9 | 1.10% |
| 12-29 | 11:39:11 | APLD | 20 | 11.9400 | -0.1000 | -2.5000 | 0.0000 | 0.0000 | -2.6000 | F | 8.4 | -0.04% |
| 12-29 | 11:51:26 | IREN | 17 | 14.1800 | -0.0850 | -2.4650 | 0.0000 | 0.0000 | -2.5500 | F | 7.1 | 0.42% |
| 12-29 | 12:02:27 | WULF | 23 | 10.7200 | -0.1150 | -0.4600 | -0.1150 | 0.0000 | -0.6900 | + | 9.3 | 0.28% |
| 12-29 | 12:03:18 | IREN | 17 | 14.0500 | -0.0850 | 0.0000 | -0.0850 | 0.0000 | -0.1700 | C | 7.1 | 0.57% |
| 12-29 | 12:04:34 | APLD | 21 | 11.7900 | -0.1050 | -0.6300 | -0.1050 | 0.0000 | -0.8400 | C | 8.5 | 0.30% |
| 12-29 | 12:06:28 | BE | 1 | 212.7700 | -0.0250 | -0.5750 | -0.0700 | 0.0000 | -0.6700 | C | 2.4 | 0.10% |
| 12-29 | 12:41:44 | FISV | 4 | 50.1700 | -0.0400 | 0.5400 | -0.0200 | 0.0000 | 0.4800 | C | 4.0 | 0.29% |
| 12-29 | 12:41:57 | MP | 5 | 42.7500 | -0.0750 | -2.1750 | 0.0000 | 0.0500 | -2.2000 | F | 7.0 | 0.00% |
| 12-29 | 12:45:34 | OKTA | 1 | 242.2700 | -0.1950 | 0.6800 | -0.1050 | 0.0000 | 0.3800 | C | 16.1 | 0.32% |
| 12-30 | 09:00:00 | ADBE | 1 | 205.6900 | -0.0700 | -2.0700 | 0.0000 | -0.0400 | -2.1800 | F | 6.8 | -0.06% |
| 12-30 | 09:00:03 | S | 6 | 39.5700 | -0.1150 | 8.8450 | -0.0300 | 0.0000 | 8.7000 | C | 9.7 | 3.79% |
| 12-30 | 09:00:10 | ABT | 1 | 111.5900 | -0.0250 | -0.3800 | -0.0150 | 0.0000 | -0.4200 | C | 4.5 | 0.56% |
| 12-30 | 09:00:14 | UAL | 1 | 112.0300 | -0.0650 | -0.9850 | 0.0000 | -0.0800 | -1.1300 | F | 11.6 | 0.07% |
| 12-30 | 09:00:17 | DDOG | 1 | 206.9900 | -0.2600 | -2.0700 | 0.0000 | -0.1500 | -2.4800 | F | 25.2 | 0.00% |
| 12-30 | 09:00:22 | CRM | 1 | 158.3100 | -0.0400 | -1.5800 | 0.0000 | -0.0100 | -1.6300 | F | 3.8 | 0.09% |
| 12-30 | 09:00:28 | PLTR | 1 | 215.1200 | -0.0650 | -2.2050 | 0.0000 | -0.1500 | -2.4200 | F | 6.0 | 0.29% |
| 12-30 | 09:00:31 | AKAM | 1 | 129.4900 | -0.1200 | -1.3600 | 0.0000 | -0.1900 | -1.6700 | F | 18.6 | 0.07% |
| 12-30 | 09:00:35 | MSTR | 3 | 64.4200 | -0.0600 | -1.8300 | 0.0000 | -0.1700 | -2.0600 | F | 3.1 | 0.45% |
| 12-30 | 09:00:46 | BB | 17 | 14.1400 | -0.0850 | 3.3150 | 0.0000 | 0.0000 | 3.2300 | R | 7.1 | 2.76% |
| 12-30 | 09:00:50 | ANT | 1 | 154.1000 | -0.0300 | -1.5500 | 0.0000 | 0.0100 | -1.5700 | F | 3.9 | 0.18% |
| 12-30 | 09:00:56 | HPE | 4 | 50.0525 | -0.0700 | 0.1800 | 0.0000 | -0.0400 | 0.0700 | R | 6.0 | 1.20% |
| 12-30 | 09:01:01 | FTNT | 1 | 215.6200 | -0.2100 | 3.0650 | -0.1650 | 0.0000 | 2.6900 | C | 19.5 | 1.57% |
| 12-30 | 09:01:04 | LSCC | 1 | 185.8300 | -0.1350 | -1.7650 | 0.0000 | -0.2600 | -2.1600 | F | 14.5 | 0.36% |
| 12-30 | 09:01:04 | SHOP | 1 | 179.1800 | -0.0950 | -0.7350 | 0.0000 | -0.0800 | -0.9100 | R | 10.6 | 0.70% |
| 12-30 | 09:01:05 | SNDK | 2 | 88.2800 | -0.0150 | -1.7250 | 0.0000 | -0.0400 | -1.7800 | F | 1.7 | 0.40% |
| 12-30 | 09:01:06 | NTSK | 5 | 43.4740 | -0.0750 | -2.1950 | 0.0000 | -0.1000 | -2.3700 | F | 6.9 | 0.13% |
| 12-30 | 09:01:12 | CSCO | 1 | 138.2100 | -0.0200 | 0.1000 | 0.0000 | -0.0100 | 0.0700 | R | 2.9 | 1.31% |
| 12-30 | 09:01:13 | RBRK | 1 | 163.5000 | -0.1400 | 0.4200 | 0.0000 | 0.0000 | 0.2800 | R | 17.1 | 1.32% |
| 12-30 | 09:01:14 | ANET | 1 | 236.8600 | -0.1700 | -0.9700 | 0.0000 | -0.2700 | -1.4100 | R | 14.4 | 0.60% |
| 12-30 | 09:05:50 | AAL | 20 | 12.4205 | -0.1000 | 1.1900 | -0.1000 | 0.0000 | 0.9900 | C | 8.1 | 0.64% |
| 12-30 | 09:05:59 | NOW | 3 | 81.9333 | -0.0550 | -0.4650 | 0.0000 | 0.0000 | -0.5200 | R | 4.5 | 0.90% |
| 12-30 | 09:08:51 | DAL | 2 | 85.3500 | -0.0400 | -0.2000 | -0.0200 | 0.0000 | -0.2600 | C | 4.7 | 0.26% |
| 12-30 | 09:09:13 | DDOG | 1 | 204.8900 | -0.1850 | 2.5050 | 0.0000 | -0.1000 | 2.2200 | R | 18.1 | 2.37% |
| 12-30 | 09:13:37 | MSTR | 3 | 63.7400 | -0.0150 | -1.8750 | 0.0000 | -0.0900 | -1.9800 | F | 4.7 | 0.16% |
| 12-30 | 09:16:31 | SNDK | 2 | 87.4250 | -0.0100 | -1.7200 | 0.0000 | 0.0000 | -1.7300 | F | 1.1 | 0.01% |
| 12-30 | 09:19:06 | NTSK | 5 | 43.6960 | -0.2150 | 3.4350 | -0.0500 | 0.0000 | 3.1700 | C | 19.7 | 1.70% |
| 12-30 | 09:23:13 | CRDO | 2 | 90.5600 | -0.1400 | -1.8000 | 0.0000 | -0.1600 | -2.1000 | F | 15.5 | 0.21% |
| 12-30 | 09:25:41 | CLS | 1 | 232.6400 | -0.2200 | -2.2700 | 0.0000 | -0.1400 | -2.6300 | F | 18.9 | 0.12% |
| 12-30 | 09:34:34 | RVMD | 1 | 173.8500 | -0.2200 | -1.5800 | 0.0000 | -0.2800 | -2.0800 | F | 25.3 | 0.34% |
| 12-30 | 09:36:20 | TWLO | 1 | 182.3500 | -0.1400 | -0.9000 | -0.1000 | 0.0000 | -1.1400 | C | 15.4 | 0.36% |
| 12-30 | 09:37:07 | UAL | 2 | 110.9700 | -0.1250 | 0.4200 | -0.1350 | 0.0000 | 0.1600 | C | 11.3 | 0.50% |
| 12-30 | 09:37:23 | BE | 1 | 209.2100 | -0.1750 | -0.1550 | 0.0000 | -0.0800 | -0.4100 | R | 16.7 | 0.99% |
| 12-30 | 09:37:24 | RBRK | 1 | 164.5700 | -0.1100 | 1.2900 | -0.1000 | 0.0000 | 1.0800 | C | 13.4 | 1.14% |
| 12-30 | 09:37:33 | AKAM | 1 | 128.4900 | -0.0450 | -0.2750 | -0.1600 | 0.0000 | -0.4800 | C | 7.0 | 0.59% |
| 12-30 | 09:43:59 | CRM | 1 | 156.5000 | -0.0500 | -1.5200 | 0.0000 | -0.0200 | -1.5900 | F | 6.4 | 0.32% |
| 12-30 | 09:59:01 | HPE | 4 | 50.1500 | -0.0400 | -1.3500 | -0.0400 | 0.0000 | -1.4300 | C | 4.0 | 0.20% |
| 12-30 | 10:00:16 | ANET | 1 | 236.4400 | -0.1500 | -1.2300 | -0.0600 | 0.0000 | -1.4400 | C | 12.7 | 0.05% |
| 12-30 | 10:05:32 | LSCC | 1 | 184.9500 | -0.1900 | -1.1150 | -0.1450 | 0.0000 | -1.4500 | C | 20.6 | -0.10% |
| 12-30 | 10:09:14 | BB | 17 | 14.5000 | -0.0850 | -1.2750 | 0.0000 | 0.0000 | -1.3600 | R | 6.9 | 0.57% |
| 12-30 | 10:09:38 | CSCO | 1 | 137.9000 | -0.0150 | 0.9450 | -0.0100 | 0.0000 | 0.9200 | C | 0.7 | 0.81% |
| 12-30 | 10:10:02 | FLEX | 2 | 87.6000 | -0.0400 | -0.3100 | -0.0900 | 0.0000 | -0.4400 | C | 4.6 | 0.01% |
| 12-30 | 10:12:28 | BE | 1 | 209.2500 | -0.1000 | 0.7500 | -0.1600 | 0.0000 | 0.4900 | C | 9.6 | 0.49% |
| 12-30 | 10:19:40 | ADBE | 1 | 203.3500 | -0.0300 | -0.9450 | -0.0450 | 0.0000 | -1.0200 | C | 3.0 | 0.00% |
| 12-30 | 10:20:11 | PLTR | 1 | 212.9500 | -0.0500 | -0.1900 | -0.1300 | 0.0000 | -0.3700 | C | 4.7 | 0.07% |
| 12-30 | 10:21:14 | BB | 17 | 14.4400 | -0.0850 | 1.0200 | -0.0850 | 0.0000 | 0.8500 | C | 6.9 | 0.90% |
| 12-30 | 10:23:16 | SHOP | 1 | 177.9400 | -0.0900 | 0.1150 | -0.1250 | 0.0000 | -0.1000 | C | 10.1 | 0.07% |
| 12-30 | 12:25:36 | FTNT | 1 | 216.6500 | -0.0500 | -0.2450 | -0.1450 | 0.0000 | -0.4400 | C | 4.6 | 0.03% |
| 12-30 | 12:25:37 | ANT | 1 | 151.7800 | -0.0250 | 0.3100 | -0.0250 | 0.0000 | 0.2600 | C | 3.3 | 0.36% |
| 12-30 | 12:25:41 | CSCO | 1 | 138.0200 | -0.0150 | -0.0100 | -0.0050 | 0.0000 | -0.0300 | C | 2.2 | 0.17% |
| 12-30 | 12:25:44 | SPCX | 1 | 150.0000 | -0.0100 | -0.1400 | -0.0200 | 0.0000 | -0.1700 | C | 1.3 | 0.23% |
| 12-30 | 12:25:44 | NTSK | 5 | 45.1500 | -0.0550 | 0.8550 | -0.0500 | 0.0000 | 0.7500 | C | 4.9 | 0.43% |
| 12-30 | 12:25:44 | AXTI | 7 | 31.6600 | -0.0700 | 0.1050 | -0.1750 | 0.0000 | -0.1400 | C | 6.3 | 0.20% |
| 12-30 | 12:25:44 | CRCL | 5 | 43.5200 | -0.0650 | 0.0650 | -0.1000 | 0.0000 | -0.1000 | C | 6.0 | 0.08% |
| 12-30 | 12:25:44 | S | 6 | 40.5300 | -0.0300 | -0.7000 | -0.0500 | 0.0000 | -0.7800 | C | 2.5 | 0.02% |
| 12-30 | 12:25:49 | MP | 5 | 41.8400 | -0.0500 | 0.7000 | -0.0500 | 0.0000 | 0.6000 | C | 4.8 | 0.41% |
| 12-30 | 12:25:49 | IONQ | 7 | 33.9500 | -0.0350 | 0.5000 | -0.0350 | 0.0000 | 0.4300 | C | 2.9 | 0.31% |
| 12-30 | 12:25:50 | NBIS | 2 | 88.6000 | -0.0400 | -0.1400 | -0.0600 | 0.0000 | -0.2400 | C | 4.5 | 0.17% |
| 12-30 | 12:25:55 | CBRS | 2 | 114.7050 | -0.2750 | 0.1050 | -0.2400 | 0.0000 | -0.4100 | C | 24.0 | 0.03% |
| 12-30 | 12:26:01 | TEM | 3 | 64.8300 | -0.1350 | -0.3750 | -0.1800 | 0.0000 | -0.6900 | C | 13.9 | -0.03% |
| 12-30 | 12:26:05 | ALAB | 1 | 195.2800 | -0.0950 | -0.0250 | -0.1500 | 0.0000 | -0.2700 | C | 9.7 | 0.09% |
| 12-30 | 12:26:21 | RBRK | 1 | 165.8900 | -0.0600 | -0.0650 | -0.1450 | 0.0000 | -0.2700 | C | 7.2 | 0.02% |
| 12-30 | 12:27:05 | BB | 17 | 14.5200 | -0.0850 | 0.3400 | -0.0850 | 0.0000 | 0.1700 | C | 6.9 | 0.21% |

## Trades that could not be matched or priced, and other notes

- None.

# Group: 500 dollars a position (2026-12-31)

## Check: each day's trades against the fills

| Day | Fills | Entries sent | Trades | Bought ($) | Result from the trades ($) | Fills' cash flow ($) | Fees ($) |
|---|---:|---:|---:|---:|---:|---:|---:|
| 2026-12-31 | 217 | 64 | 62 | 26122.30 | -118.9600 | -118.9600 | 0.55 (estimated) |
| **All** | 217 | 64 | 62 | 26122.30 | -118.9600 | -118.9600 | 0.55 |

## The parts, all trades

| Part | Dollars | Cents a trade, average | Cents a trade, median | Percent of the money traded | Percent, median trade |
|---|---:|---:|---:|---:|---:|
| Buying spread | -13.61 | -22.0 | -17.5 | -0.052% | -0.047% |
| Price movement | -96.97 | -156.4 | -227.8 | -0.371% | -0.577% |
| Selling spread | -5.32 | -8.6 | -2.8 | -0.020% | -0.006% |
| Stop slippage | -3.06 | -4.9 | 0.0 | -0.012% | 0.000% |
| Result before fees | -118.96 | -191.9 | -235.0 | -0.455% | -0.639% |
| Fees | -0.55 | -0.9 | -0.9 | -0.002% | -0.002% |
| Result after fees | -119.51 | -192.8 | -235.9 | -0.458% | -0.641% |
| Round-trip cost (both spreads, stop slippage, fees) | -22.54 | -36.3 | -29.1 | -0.086% | -0.081% |
| The same cost, middle to middle (see the note) | -25.26 | -40.7 | -34.4 | -0.097% | -0.085% |

Won 17, lost 45, even 0. Median trade: 434.68 dollars, 2 shares; 17 trades of 1 share. Bought in pieces 31, sold in pieces 28. Median spread at the buy 8.9 bp.

Stop slippage: 30 trades, 219 shares. Total -3.06; spread -5.79; the price moving 2.73. As a percent of those shares' buy value (12644): -0.024%, -0.046%, 0.022%. Median a trade, cents: -9.5, -15.3, 4.3.
Of the price moving, stop to middle at the trigger 2.79, and trigger to fill -0.06 (30 trades with both).
Worst five: 12-31 DDOG -0.46; 12-31 DDOG -0.42; 12-31 FTNT -0.42; 12-31 ACN -0.40; 12-31 RBRK -0.37.

## How sure: the middle 95% when whole days, or a day's trades in one stock, are drawn again

| Figure, percent of the money traded | Measured | Days drawn again | Day and stock drawn again | Lowest day | Highest day |
|---|---:|---|---|---:|---:|
| Buying spread | -0.052% | one day only | -0.064% to -0.041% | -0.052% | -0.052% |
| Price movement | -0.371% | one day only | -0.515% to -0.195% | -0.371% | -0.371% |
| Selling spread | -0.020% | one day only | -0.028% to -0.014% | -0.020% | -0.020% |
| Stop slippage | -0.012% | one day only | -0.025% to 0.001% | -0.012% | -0.012% |
| Result before fees | -0.455% | one day only | -0.601% to -0.280% | -0.455% | -0.455% |
| Fees | -0.002% | one day only | -0.002% to -0.002% | -0.002% | -0.002% |
| Result after fees | -0.458% | one day only | -0.604% to -0.283% | -0.458% | -0.458% |
| Round-trip cost | -0.086% | one day only | -0.112% to -0.063% | -0.086% | -0.086% |
| Round-trip cost, middle to middle | -0.097% | one day only | -0.119% to -0.075% | -0.097% | -0.097% |

1 days, 37 pairs of a day and a stock, 37 stocks.
One trade's result varies by 0.67% (standard deviation). If trades were independent, an average edge of 0.05% would take about 718 trades to stand 2 standard errors from zero, 0.10% about 180, 0.20% about 45 (estimated).
Shares sold: 412. The FINRA fee, back from 2027-01-01 at 0.000195 dollars a share, would have added 0.08 dollars (0.0003%; estimated).

## Breakdowns

Each cell: dollars, and in brackets the percent of that row's money traded.

### By day

| | Trades | Money traded ($) | Buying spread | Price movement | Selling spread | Stop slippage | Result before fees | Fees | Round-trip cost |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 2026-12-31 | 62 | 26122 | -13.61 (-0.052%) | -96.97 (-0.371%) | -5.32 (-0.020%) | -3.06 (-0.012%) | -118.96 (-0.455%) | -0.55 (-0.002%) | -22.54 (-0.086%) |

### By session (by the time of the signal)

| | Trades | Money traded ($) | Buying spread | Price movement | Selling spread | Stop slippage | Result before fees | Fees | Round-trip cost |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| session 1 | 44 | 18556 | -10.04 (-0.054%) | -121.29 (-0.654%) | -2.81 (-0.015%) | -3.06 (-0.016%) | -137.21 (-0.739%) | -0.39 (-0.002%) | -16.31 (-0.088%) |
| session 2 | 3 | 1479 | -0.60 (-0.041%) | -8.70 (-0.588%) | -0.33 (-0.022%) | 0.00 (0.000%) | -9.63 (-0.651%) | -0.03 (-0.002%) | -0.96 (-0.065%) |
| session 3 | 15 | 6087 | -2.96 (-0.049%) | 33.02 (0.542%) | -2.17 (-0.036%) | 0.00 (0.000%) | 27.88 (0.458%) | -0.13 (-0.002%) | -5.26 (-0.086%) |

### By day and session

| | Trades | Money traded ($) | Buying spread | Price movement | Selling spread | Stop slippage | Result before fees | Fees | Round-trip cost |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 2026-12-31, session 1 | 44 | 18556 | -10.04 (-0.054%) | -121.29 (-0.654%) | -2.81 (-0.015%) | -3.06 (-0.016%) | -137.21 (-0.739%) | -0.39 (-0.002%) | -16.31 (-0.088%) |
| 2026-12-31, session 2 | 3 | 1479 | -0.60 (-0.041%) | -8.70 (-0.588%) | -0.33 (-0.022%) | 0.00 (0.000%) | -9.63 (-0.651%) | -0.03 (-0.002%) | -0.96 (-0.065%) |
| 2026-12-31, session 3 | 15 | 6087 | -2.96 (-0.049%) | 33.02 (0.542%) | -2.17 (-0.036%) | 0.00 (0.000%) | 27.88 (0.458%) | -0.13 (-0.002%) | -5.26 (-0.086%) |

### By how it was sold

| | Trades | Money traded ($) | Buying spread | Price movement | Selling spread | Stop slippage | Result before fees | Fees | Round-trip cost |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| first stop | 21 | 8779 | -5.07 (-0.058%) | -85.72 (-0.976%) | 0.00 (0.000%) | -2.53 (-0.029%) | -93.31 (-1.063%) | -0.18 (-0.002%) | -7.78 (-0.089%) |
| raised stop | 9 | 3866 | -1.74 (-0.045%) | -6.52 (-0.169%) | 0.00 (0.000%) | -0.53 (-0.014%) | -8.79 (-0.227%) | -0.08 (-0.002%) | -2.35 (-0.061%) |
| close-out | 31 | 12993 | -6.64 (-0.051%) | -0.78 (-0.006%) | -5.10 (-0.039%) | 0.00 (0.000%) | -12.52 (-0.096%) | -0.27 (-0.002%) | -12.01 (-0.092%) |
| market sale | 1 | 485 | -0.17 (-0.034%) | -3.96 (-0.816%) | -0.21 (-0.044%) | 0.00 (0.000%) | -4.34 (-0.895%) | -0.01 (-0.002%) | -0.39 (-0.080%) |

### Session 1: the 9:00 and 9:01 minutes against the rest

| | Trades | Money traded ($) | Buying spread | Price movement | Selling spread | Stop slippage | Result before fees | Fees | Round-trip cost |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 9:00 and 9:01 | 15 | 6438 | -2.88 (-0.045%) | -43.83 (-0.681%) | -0.43 (-0.007%) | -0.50 (-0.008%) | -47.64 (-0.740%) | -0.14 (-0.002%) | -3.95 (-0.061%) |
| 9:00 alone | 8 | 3728 | -1.24 (-0.033%) | -20.93 (-0.562%) | -0.03 (-0.001%) | -0.14 (-0.004%) | -22.34 (-0.599%) | -0.08 (-0.002%) | -1.48 (-0.040%) |
| 9:01 alone | 7 | 2710 | -1.65 (-0.061%) | -22.89 (-0.845%) | -0.40 (-0.015%) | -0.36 (-0.013%) | -25.30 (-0.934%) | -0.06 (-0.002%) | -2.47 (-0.091%) |
| the rest of session 1 | 29 | 12118 | -7.16 (-0.059%) | -77.47 (-0.639%) | -2.38 (-0.020%) | -2.56 (-0.021%) | -89.57 (-0.739%) | -0.25 (-0.002%) | -12.36 (-0.102%) |

### By the consolidated spread at the buy

| | Trades | Money traded ($) | Buying spread | Price movement | Selling spread | Stop slippage | Result before fees | Fees | Round-trip cost |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| narrow, under 10 bp | 35 | 15518 | -4.66 (-0.030%) | -61.81 (-0.398%) | -2.02 (-0.013%) | 0.70 (0.005%) | -67.79 (-0.437%) | -0.33 (-0.002%) | -6.31 (-0.041%) |
| medium, 10 to 25 bp | 26 | 10267 | -8.32 (-0.081%) | -34.13 (-0.332%) | -3.29 (-0.032%) | -3.42 (-0.033%) | -49.17 (-0.479%) | -0.22 (-0.002%) | -15.25 (-0.149%) |
| wide, 25 bp and over | 1 | 337 | -0.63 (-0.187%) | -1.03 (-0.305%) | 0.00 (0.000%) | -0.34 (-0.101%) | -2.00 (-0.593%) | -0.01 (-0.002%) | -0.98 (-0.290%) |

### By share price

| | Trades | Money traded ($) | Buying spread | Price movement | Selling spread | Stop slippage | Result before fees | Fees | Round-trip cost |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| under 20 dollars | 5 | 2459 | -0.96 (-0.039%) | -16.79 (-0.682%) | -0.45 (-0.018%) | 0.66 (0.027%) | -17.54 (-0.713%) | -0.05 (-0.002%) | -0.81 (-0.033%) |
| 20 to 50 | 4 | 1906 | -0.64 (-0.033%) | -8.00 (-0.420%) | -0.19 (-0.010%) | -0.03 (-0.002%) | -8.85 (-0.464%) | -0.04 (-0.002%) | -0.90 (-0.047%) |
| 50 to 100 | 18 | 8276 | -2.40 (-0.029%) | -28.40 (-0.343%) | -0.76 (-0.009%) | 0.36 (0.004%) | -31.20 (-0.377%) | -0.17 (-0.002%) | -2.97 (-0.036%) |
| 100 and over | 35 | 13481 | -9.61 (-0.071%) | -43.80 (-0.325%) | -3.92 (-0.029%) | -4.05 (-0.030%) | -61.37 (-0.455%) | -0.28 (-0.002%) | -17.86 (-0.132%) |

### By shares bought

| | Trades | Money traded ($) | Buying spread | Price movement | Selling spread | Stop slippage | Result before fees | Fees | Round-trip cost |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 share | 17 | 5979 | -3.99 (-0.067%) | -29.89 (-0.500%) | -1.50 (-0.025%) | -1.40 (-0.023%) | -36.77 (-0.615%) | -0.13 (-0.002%) | -7.01 (-0.117%) |
| 2 to 4 | 18 | 7502 | -5.62 (-0.075%) | -13.91 (-0.185%) | -2.42 (-0.032%) | -2.65 (-0.035%) | -24.60 (-0.328%) | -0.16 (-0.002%) | -10.85 (-0.145%) |
| 5 and over | 27 | 12641 | -4.00 (-0.032%) | -53.18 (-0.421%) | -1.40 (-0.011%) | 0.99 (0.008%) | -57.59 (-0.456%) | -0.27 (-0.002%) | -4.68 (-0.037%) |

## The buy price against the signal price (outside the sum)

| | Dollars | Cents a trade, average | Percent of the money traded | Percent, median trade |
|---|---:|---:|---:|---:|
| Buy price above the signal price | 10.83 | 17.5 | 0.041% | 0.047% |
| of it, the buying spread | 13.61 | 22.0 | 0.052% | 0.047% |
| of it, the middle price moving from the signal to the buy | -0.20 | -0.3 | -0.001% | 0.000% |
| of it, where the signal's print sat against the middle | -2.58 | -4.2 | -0.010% | 0.000% |

62 of 62 trades have a matched signal print. Slip: 90th percentile 0.102%, worst 0.182%, lowest -0.278%; 0 over 0.5%.

## Up, and still lost

| Up at least | Trades up that much | Of them lost | Their result before fees ($) | Their average loss ($) | Median loss (percent) | How they were sold |
|---|---:|---:|---:|---:|---:|---|
| 0.25% | 35 | 18 | -50.32 | -2.80 | -0.674% | raised stop 7, first stop 6, close-out 4, market sale 1 |
| 0.50% | 25 | 9 | -14.72 | -1.64 | -0.286% | raised stop 7, first stop 1, close-out 1 |
| 1.00% | 8 | 0 | 0.00 |  |  |  |
| 2.00% | 1 | 0 | 0.00 |  |  |  |

Trades with no peak read: 0. Trades whose stop was raised: 24; of them with a peak under 0.4% above the buy price: 0.
Median peak above the buy price: 0.321%. Losing trades that were never up 0.25%: 27 of 45.

## Shares sold while no stop was in place

| | Trades | Shares | Median time without a stop (s) | Longest (s) | Sale against the old stop, net ($) | Only shares sold below it ($) | Shares below it | Middle price, from the stop's end to the sale ($) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| All | 11 | 90 | 1.30 | 7.03 | 11.86 | 0.00 | 0 | 0.27 |
| Close-out moves | 10 | 57 | 1.20 | 1.99 | 11.25 | 0.00 | 0 | -0.06 |
| Market sales | 1 | 33 | 4.69 | 7.03 | 0.61 | 0.00 | 0 | 0.33 |
| Without a stop for 1 s or more | 8 | 82 | 1.72 | 7.03 | 6.83 | 0.00 | 0 | 0.30 |

Sold below the old stop: none.
Fills without a stop whose middle price could not be read at the stop's end: 0.

## Do paper fills sit on the quote?

Shares bought exactly at the consolidated ask at that moment: 94%. Shares sold exactly at the bid: 95%. Trades whose buy was at or below the middle: 0 of 62. Buying spread as a share of half the quoted spread: 103%.
Signal print to first share bought: median 0.92 s, 90th percentile 1.34 s.
Stored filled quantity differs from Alpaca's fills: 0 ().
Entries sent 64, no share bought 2 (12-31 BB 09:32:31; 12-31 FFIV 10:11:26); partly bought and the rest cancelled 0.

## Every part for every group: dollars, cents a trade (average, median), percent (total, median)


### By day

| Group | Part | Dollars | Cents, average | Cents, median | Percent | Percent, median |
|---|---|---:|---:|---:|---:|---:|
| 2026-12-31 (62) | Buying spread | -13.61 | -22.0 | -17.5 | -0.052% | -0.047% |
| 2026-12-31 (62) | Price movement | -96.97 | -156.4 | -227.8 | -0.371% | -0.577% |
| 2026-12-31 (62) | Selling spread | -5.32 | -8.6 | -2.8 | -0.020% | -0.006% |
| 2026-12-31 (62) | Stop slippage | -3.06 | -4.9 | 0.0 | -0.012% | 0.000% |
| 2026-12-31 (62) | Result before fees | -118.96 | -191.9 | -235.0 | -0.455% | -0.639% |
| 2026-12-31 (62) | Fees | -0.55 | -0.9 | -0.9 | -0.002% | -0.002% |
| 2026-12-31 (62) | Round-trip cost | -22.54 | -36.3 | -29.1 | -0.086% | -0.081% |

### By session (by the time of the signal)

| Group | Part | Dollars | Cents, average | Cents, median | Percent | Percent, median |
|---|---|---:|---:|---:|---:|---:|
| session 1 (44) | Buying spread | -10.04 | -22.8 | -18.5 | -0.054% | -0.050% |
| session 1 (44) | Price movement | -121.29 | -275.7 | -323.3 | -0.654% | -0.789% |
| session 1 (44) | Selling spread | -2.81 | -6.4 | 0.0 | -0.015% | 0.000% |
| session 1 (44) | Stop slippage | -3.06 | -7.0 | 0.0 | -0.016% | 0.000% |
| session 1 (44) | Result before fees | -137.21 | -311.8 | -362.0 | -0.739% | -0.867% |
| session 1 (44) | Fees | -0.39 | -0.9 | -1.0 | -0.002% | -0.002% |
| session 1 (44) | Round-trip cost | -16.31 | -37.1 | -30.7 | -0.088% | -0.081% |
| session 2 (3) | Buying spread | -0.60 | -20.2 | -23.0 | -0.041% | -0.047% |
| session 2 (3) | Price movement | -8.70 | -290.0 | -376.0 | -0.588% | -0.756% |
| session 2 (3) | Selling spread | -0.33 | -10.8 | -9.0 | -0.022% | -0.018% |
| session 2 (3) | Stop slippage | 0.00 | 0.0 | 0.0 | 0.000% | 0.000% |
| session 2 (3) | Result before fees | -9.63 | -321.0 | -423.0 | -0.651% | -0.851% |
| session 2 (3) | Fees | -0.03 | -1.0 | -1.0 | -0.002% | -0.002% |
| session 2 (3) | Round-trip cost | -0.96 | -32.0 | -24.0 | -0.065% | -0.049% |
| session 3 (15) | Buying spread | -2.96 | -19.7 | -16.5 | -0.049% | -0.042% |
| session 3 (15) | Price movement | 33.02 | 220.1 | 189.0 | 0.542% | 0.425% |
| session 3 (15) | Selling spread | -2.17 | -14.5 | -12.5 | -0.036% | -0.035% |
| session 3 (15) | Stop slippage | 0.00 | 0.0 | 0.0 | 0.000% | 0.000% |
| session 3 (15) | Result before fees | 27.88 | 185.9 | 181.0 | 0.458% | 0.366% |
| session 3 (15) | Fees | -0.13 | -0.9 | -0.9 | -0.002% | -0.002% |
| session 3 (15) | Round-trip cost | -5.26 | -35.1 | -28.3 | -0.086% | -0.093% |

### By day and session

| Group | Part | Dollars | Cents, average | Cents, median | Percent | Percent, median |
|---|---|---:|---:|---:|---:|---:|
| 2026-12-31, session 1 (44) | Buying spread | -10.04 | -22.8 | -18.5 | -0.054% | -0.050% |
| 2026-12-31, session 1 (44) | Price movement | -121.29 | -275.7 | -323.3 | -0.654% | -0.789% |
| 2026-12-31, session 1 (44) | Selling spread | -2.81 | -6.4 | 0.0 | -0.015% | 0.000% |
| 2026-12-31, session 1 (44) | Stop slippage | -3.06 | -7.0 | 0.0 | -0.016% | 0.000% |
| 2026-12-31, session 1 (44) | Result before fees | -137.21 | -311.8 | -362.0 | -0.739% | -0.867% |
| 2026-12-31, session 1 (44) | Fees | -0.39 | -0.9 | -1.0 | -0.002% | -0.002% |
| 2026-12-31, session 1 (44) | Round-trip cost | -16.31 | -37.1 | -30.7 | -0.088% | -0.081% |
| 2026-12-31, session 2 (3) | Buying spread | -0.60 | -20.2 | -23.0 | -0.041% | -0.047% |
| 2026-12-31, session 2 (3) | Price movement | -8.70 | -290.0 | -376.0 | -0.588% | -0.756% |
| 2026-12-31, session 2 (3) | Selling spread | -0.33 | -10.8 | -9.0 | -0.022% | -0.018% |
| 2026-12-31, session 2 (3) | Stop slippage | 0.00 | 0.0 | 0.0 | 0.000% | 0.000% |
| 2026-12-31, session 2 (3) | Result before fees | -9.63 | -321.0 | -423.0 | -0.651% | -0.851% |
| 2026-12-31, session 2 (3) | Fees | -0.03 | -1.0 | -1.0 | -0.002% | -0.002% |
| 2026-12-31, session 2 (3) | Round-trip cost | -0.96 | -32.0 | -24.0 | -0.065% | -0.049% |
| 2026-12-31, session 3 (15) | Buying spread | -2.96 | -19.7 | -16.5 | -0.049% | -0.042% |
| 2026-12-31, session 3 (15) | Price movement | 33.02 | 220.1 | 189.0 | 0.542% | 0.425% |
| 2026-12-31, session 3 (15) | Selling spread | -2.17 | -14.5 | -12.5 | -0.036% | -0.035% |
| 2026-12-31, session 3 (15) | Stop slippage | 0.00 | 0.0 | 0.0 | 0.000% | 0.000% |
| 2026-12-31, session 3 (15) | Result before fees | 27.88 | 185.9 | 181.0 | 0.458% | 0.366% |
| 2026-12-31, session 3 (15) | Fees | -0.13 | -0.9 | -0.9 | -0.002% | -0.002% |
| 2026-12-31, session 3 (15) | Round-trip cost | -5.26 | -35.1 | -28.3 | -0.086% | -0.093% |

### By how it was sold

| Group | Part | Dollars | Cents, average | Cents, median | Percent | Percent, median |
|---|---|---:|---:|---:|---:|---:|
| first stop (21) | Buying spread | -5.07 | -24.1 | -23.0 | -0.058% | -0.058% |
| first stop (21) | Price movement | -85.72 | -408.2 | -430.0 | -0.976% | -0.993% |
| first stop (21) | Selling spread | 0.00 | 0.0 | 0.0 | 0.000% | 0.000% |
| first stop (21) | Stop slippage | -2.53 | -12.0 | -11.0 | -0.029% | -0.034% |
| first stop (21) | Result before fees | -93.31 | -444.3 | -464.0 | -1.063% | -1.073% |
| first stop (21) | Fees | -0.18 | -0.9 | -1.0 | -0.002% | -0.002% |
| first stop (21) | Round-trip cost | -7.78 | -37.0 | -30.0 | -0.089% | -0.087% |
| raised stop (9) | Buying spread | -1.74 | -19.3 | -17.0 | -0.045% | -0.036% |
| raised stop (9) | Price movement | -6.52 | -72.4 | -102.0 | -0.169% | -0.237% |
| raised stop (9) | Selling spread | 0.00 | 0.0 | 0.0 | 0.000% | 0.000% |
| raised stop (9) | Stop slippage | -0.53 | -5.9 | -8.0 | -0.014% | -0.018% |
| raised stop (9) | Result before fees | -8.79 | -97.7 | -105.0 | -0.227% | -0.244% |
| raised stop (9) | Fees | -0.08 | -0.9 | -0.9 | -0.002% | -0.002% |
| raised stop (9) | Round-trip cost | -2.35 | -26.1 | -18.1 | -0.061% | -0.037% |
| close-out (31) | Buying spread | -6.64 | -21.4 | -19.0 | -0.051% | -0.047% |
| close-out (31) | Price movement | -0.78 | -2.5 | -6.0 | -0.006% | -0.013% |
| close-out (31) | Selling spread | -5.10 | -16.5 | -12.5 | -0.039% | -0.035% |
| close-out (31) | Stop slippage | 0.00 | 0.0 | 0.0 | 0.000% | 0.000% |
| close-out (31) | Result before fees | -12.52 | -40.4 | -12.0 | -0.096% | -0.025% |
| close-out (31) | Fees | -0.27 | -0.9 | -0.9 | -0.002% | -0.002% |
| close-out (31) | Round-trip cost | -12.01 | -38.8 | -31.5 | -0.092% | -0.091% |
| market sale (1) | Buying spread | -0.17 | -16.5 | -16.5 | -0.034% | -0.034% |
| market sale (1) | Price movement | -3.96 | -396.0 | -396.0 | -0.816% | -0.816% |
| market sale (1) | Selling spread | -0.21 | -21.5 | -21.5 | -0.044% | -0.044% |
| market sale (1) | Stop slippage | 0.00 | 0.0 | 0.0 | 0.000% | 0.000% |
| market sale (1) | Result before fees | -4.34 | -434.0 | -434.0 | -0.895% | -0.895% |
| market sale (1) | Fees | -0.01 | -1.0 | -1.0 | -0.002% | -0.002% |
| market sale (1) | Round-trip cost | -0.39 | -39.0 | -39.0 | -0.080% | -0.080% |

### Session 1: the 9:00 and 9:01 minutes against the rest

| Group | Part | Dollars | Cents, average | Cents, median | Percent | Percent, median |
|---|---|---:|---:|---:|---:|---:|
| 9:00 and 9:01 (15) | Buying spread | -2.88 | -19.2 | -16.5 | -0.045% | -0.038% |
| 9:00 and 9:01 (15) | Price movement | -43.83 | -292.2 | -354.0 | -0.681% | -0.738% |
| 9:00 and 9:01 (15) | Selling spread | -0.43 | -2.9 | 0.0 | -0.007% | 0.000% |
| 9:00 and 9:01 (15) | Stop slippage | -0.50 | -3.3 | 0.0 | -0.008% | 0.000% |
| 9:00 and 9:01 (15) | Result before fees | -47.64 | -317.6 | -366.0 | -0.740% | -0.839% |
| 9:00 and 9:01 (15) | Fees | -0.14 | -0.9 | -1.0 | -0.002% | -0.002% |
| 9:00 and 9:01 (15) | Round-trip cost | -3.95 | -26.3 | -24.1 | -0.061% | -0.059% |
| 9:00 alone (8) | Buying spread | -1.24 | -15.4 | -13.0 | -0.033% | -0.027% |
| 9:00 alone (8) | Price movement | -20.93 | -261.7 | -280.3 | -0.562% | -0.590% |
| 9:00 alone (8) | Selling spread | -0.03 | -0.4 | 0.0 | -0.001% | 0.000% |
| 9:00 alone (8) | Stop slippage | -0.14 | -1.8 | 0.0 | -0.004% | 0.000% |
| 9:00 alone (8) | Result before fees | -22.34 | -279.3 | -291.5 | -0.599% | -0.614% |
| 9:00 alone (8) | Fees | -0.08 | -1.0 | -1.0 | -0.002% | -0.002% |
| 9:00 alone (8) | Round-trip cost | -1.48 | -18.5 | -14.5 | -0.040% | -0.030% |
| 9:01 alone (7) | Buying spread | -1.65 | -23.6 | -16.5 | -0.061% | -0.045% |
| 9:01 alone (7) | Price movement | -22.89 | -327.0 | -357.5 | -0.845% | -1.010% |
| 9:01 alone (7) | Selling spread | -0.40 | -5.7 | 0.0 | -0.015% | 0.000% |
| 9:01 alone (7) | Stop slippage | -0.36 | -5.1 | -11.0 | -0.013% | -0.040% |
| 9:01 alone (7) | Result before fees | -25.30 | -361.4 | -410.0 | -0.934% | -0.948% |
| 9:01 alone (7) | Fees | -0.06 | -0.8 | -0.8 | -0.002% | -0.002% |
| 9:01 alone (7) | Round-trip cost | -2.47 | -35.2 | -31.8 | -0.091% | -0.088% |
| the rest of session 1 (29) | Buying spread | -7.16 | -24.7 | -22.5 | -0.059% | -0.061% |
| the rest of session 1 (29) | Price movement | -77.47 | -267.1 | -319.5 | -0.639% | -0.805% |
| the rest of session 1 (29) | Selling spread | -2.38 | -8.2 | 0.0 | -0.020% | 0.000% |
| the rest of session 1 (29) | Stop slippage | -2.56 | -8.8 | 0.0 | -0.021% | 0.000% |
| the rest of session 1 (29) | Result before fees | -89.57 | -308.9 | -360.0 | -0.739% | -0.895% |
| the rest of session 1 (29) | Fees | -0.25 | -0.9 | -0.9 | -0.002% | -0.002% |
| the rest of session 1 (29) | Round-trip cost | -12.36 | -42.6 | -36.5 | -0.102% | -0.088% |

### By the consolidated spread at the buy

| Group | Part | Dollars | Cents, average | Cents, median | Percent | Percent, median |
|---|---|---:|---:|---:|---:|---:|
| narrow, under 10 bp (35) | Buying spread | -4.66 | -13.3 | -13.0 | -0.030% | -0.032% |
| narrow, under 10 bp (35) | Price movement | -61.81 | -176.6 | -206.5 | -0.398% | -0.568% |
| narrow, under 10 bp (35) | Selling spread | -2.02 | -5.8 | -2.5 | -0.013% | -0.006% |
| narrow, under 10 bp (35) | Stop slippage | 0.70 | 2.0 | 0.0 | 0.005% | 0.000% |
| narrow, under 10 bp (35) | Result before fees | -67.79 | -193.7 | -217.0 | -0.437% | -0.596% |
| narrow, under 10 bp (35) | Fees | -0.33 | -0.9 | -1.0 | -0.002% | -0.002% |
| narrow, under 10 bp (35) | Round-trip cost | -6.31 | -18.0 | -24.0 | -0.041% | -0.049% |
| medium, 10 to 25 bp (26) | Buying spread | -8.32 | -32.0 | -31.0 | -0.081% | -0.077% |
| medium, 10 to 25 bp (26) | Price movement | -34.13 | -131.3 | -291.8 | -0.332% | -0.768% |
| medium, 10 to 25 bp (26) | Selling spread | -3.29 | -12.7 | -8.0 | -0.032% | -0.022% |
| medium, 10 to 25 bp (26) | Stop slippage | -3.42 | -13.2 | 0.0 | -0.033% | 0.000% |
| medium, 10 to 25 bp (26) | Result before fees | -49.17 | -189.1 | -320.5 | -0.479% | -0.919% |
| medium, 10 to 25 bp (26) | Fees | -0.22 | -0.8 | -0.9 | -0.002% | -0.002% |
| medium, 10 to 25 bp (26) | Round-trip cost | -15.25 | -58.7 | -57.5 | -0.149% | -0.149% |
| wide, 25 bp and over (1) | Buying spread | -0.63 | -63.0 | -63.0 | -0.187% | -0.187% |
| wide, 25 bp and over (1) | Price movement | -1.03 | -103.0 | -103.0 | -0.305% | -0.305% |
| wide, 25 bp and over (1) | Selling spread | 0.00 | 0.0 | 0.0 | 0.000% | 0.000% |
| wide, 25 bp and over (1) | Stop slippage | -0.34 | -34.0 | -34.0 | -0.101% | -0.101% |
| wide, 25 bp and over (1) | Result before fees | -2.00 | -200.0 | -200.0 | -0.593% | -0.593% |
| wide, 25 bp and over (1) | Fees | -0.01 | -0.7 | -0.7 | -0.002% | -0.002% |
| wide, 25 bp and over (1) | Round-trip cost | -0.98 | -97.7 | -97.7 | -0.290% | -0.290% |

### By share price

| Group | Part | Dollars | Cents, average | Cents, median | Percent | Percent, median |
|---|---|---:|---:|---:|---:|---:|
| under 20 dollars (5) | Buying spread | -0.96 | -19.3 | -17.0 | -0.039% | -0.034% |
| under 20 dollars (5) | Price movement | -16.79 | -335.7 | -396.0 | -0.682% | -0.816% |
| under 20 dollars (5) | Selling spread | -0.45 | -9.0 | 0.0 | -0.018% | 0.000% |
| under 20 dollars (5) | Stop slippage | 0.66 | 13.2 | 0.0 | 0.027% | 0.000% |
| under 20 dollars (5) | Result before fees | -17.54 | -350.8 | -434.0 | -0.713% | -0.895% |
| under 20 dollars (5) | Fees | -0.05 | -1.0 | -1.0 | -0.002% | -0.002% |
| under 20 dollars (5) | Round-trip cost | -0.81 | -16.1 | -24.0 | -0.033% | -0.049% |
| 20 to 50 (4) | Buying spread | -0.64 | -15.9 | -15.8 | -0.033% | -0.034% |
| 20 to 50 (4) | Price movement | -8.00 | -199.9 | -242.5 | -0.420% | -0.507% |
| 20 to 50 (4) | Selling spread | -0.19 | -4.8 | -4.5 | -0.010% | -0.009% |
| 20 to 50 (4) | Stop slippage | -0.03 | -0.8 | 0.0 | -0.002% | 0.000% |
| 20 to 50 (4) | Result before fees | -8.85 | -221.3 | -261.5 | -0.464% | -0.547% |
| 20 to 50 (4) | Fees | -0.04 | -1.0 | -1.0 | -0.002% | -0.002% |
| 20 to 50 (4) | Round-trip cost | -0.90 | -22.4 | -23.0 | -0.047% | -0.048% |
| 50 to 100 (18) | Buying spread | -2.40 | -13.3 | -10.0 | -0.029% | -0.021% |
| 50 to 100 (18) | Price movement | -28.40 | -157.8 | -227.8 | -0.343% | -0.514% |
| 50 to 100 (18) | Selling spread | -0.76 | -4.2 | -1.3 | -0.009% | -0.003% |
| 50 to 100 (18) | Stop slippage | 0.36 | 2.0 | 0.0 | 0.004% | 0.000% |
| 50 to 100 (18) | Result before fees | -31.20 | -173.3 | -235.0 | -0.377% | -0.530% |
| 50 to 100 (18) | Fees | -0.17 | -1.0 | -1.0 | -0.002% | -0.002% |
| 50 to 100 (18) | Round-trip cost | -2.97 | -16.5 | -14.2 | -0.036% | -0.031% |
| 100 and over (35) | Buying spread | -9.61 | -27.5 | -27.5 | -0.071% | -0.067% |
| 100 and over (35) | Price movement | -43.80 | -125.1 | -169.5 | -0.325% | -0.545% |
| 100 and over (35) | Selling spread | -3.92 | -11.2 | -9.0 | -0.029% | -0.021% |
| 100 and over (35) | Stop slippage | -4.05 | -11.6 | 0.0 | -0.030% | 0.000% |
| 100 and over (35) | Result before fees | -61.37 | -175.3 | -200.0 | -0.455% | -0.633% |
| 100 and over (35) | Fees | -0.28 | -0.8 | -0.9 | -0.002% | -0.002% |
| 100 and over (35) | Round-trip cost | -17.86 | -51.0 | -49.3 | -0.132% | -0.124% |

### By shares bought

| Group | Part | Dollars | Cents, average | Cents, median | Percent | Percent, median |
|---|---|---:|---:|---:|---:|---:|
| 1 share (17) | Buying spread | -3.99 | -23.5 | -19.0 | -0.067% | -0.058% |
| 1 share (17) | Price movement | -29.89 | -175.8 | -272.0 | -0.500% | -0.772% |
| 1 share (17) | Selling spread | -1.50 | -8.8 | -8.5 | -0.025% | -0.021% |
| 1 share (17) | Stop slippage | -1.40 | -8.2 | 0.0 | -0.023% | 0.000% |
| 1 share (17) | Result before fees | -36.77 | -216.3 | -294.0 | -0.615% | -0.837% |
| 1 share (17) | Fees | -0.13 | -0.7 | -0.7 | -0.002% | -0.002% |
| 1 share (17) | Round-trip cost | -7.01 | -41.2 | -31.5 | -0.117% | -0.093% |
| 2 to 4 (18) | Buying spread | -5.62 | -31.2 | -31.0 | -0.075% | -0.076% |
| 2 to 4 (18) | Price movement | -13.91 | -77.3 | -85.0 | -0.185% | -0.201% |
| 2 to 4 (18) | Selling spread | -2.42 | -13.4 | -11.0 | -0.032% | -0.025% |
| 2 to 4 (18) | Stop slippage | -2.65 | -14.7 | 0.0 | -0.035% | 0.000% |
| 2 to 4 (18) | Result before fees | -24.60 | -136.7 | -111.5 | -0.328% | -0.265% |
| 2 to 4 (18) | Fees | -0.16 | -0.9 | -0.9 | -0.002% | -0.002% |
| 2 to 4 (18) | Round-trip cost | -10.85 | -60.3 | -62.9 | -0.145% | -0.150% |
| 5 and over (27) | Buying spread | -4.00 | -14.8 | -15.0 | -0.032% | -0.032% |
| 5 and over (27) | Price movement | -53.18 | -197.0 | -310.5 | -0.421% | -0.659% |
| 5 and over (27) | Selling spread | -1.40 | -5.2 | 0.0 | -0.011% | 0.000% |
| 5 and over (27) | Stop slippage | 0.99 | 3.7 | 0.0 | 0.008% | 0.000% |
| 5 and over (27) | Result before fees | -57.59 | -213.3 | -334.0 | -0.456% | -0.708% |
| 5 and over (27) | Fees | -0.27 | -1.0 | -1.0 | -0.002% | -0.002% |
| 5 and over (27) | Round-trip cost | -4.68 | -17.3 | -18.1 | -0.037% | -0.037% |

## Every trade

Dollars; the four parts add up to the result before fees (rounded here to a hundredth of a cent, exact in the script). Time: the signal, CT. How sold: F first stop, R raised stop, C close-out, M market sale, + more than one way.

| Day | Time | Stock | Shares | Buy price | Buying spread | Movement | Selling spread | Stop slippage | Result | How | Spread bp | Peak |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---|---:|---:|
| 12-31 | 09:00:02 | ACN | 2 | 234.3500 | -0.3900 | -4.7500 | 0.0000 | -0.4000 | -5.5400 | F | 16.7 | -0.08% |
| 12-31 | 09:00:12 | MSTR | 7 | 66.7800 | -0.2450 | -2.0650 | 0.0000 | 0.1400 | -2.1700 | R | 4.5 | 0.67% |
| 12-31 | 09:00:17 | CVS | 6 | 79.9500 | -0.0900 | -3.5400 | -0.0300 | 0.0000 | -3.6600 | C | 3.8 | 0.16% |
| 12-31 | 09:00:23 | SNDK | 5 | 85.8100 | -0.0250 | -1.0250 | 0.0000 | 0.2700 | -0.7800 | R | 1.2 | 0.89% |
| 12-31 | 09:00:31 | RBLX | 6 | 79.4000 | -0.1700 | -0.6100 | 0.0000 | -0.1000 | -0.8800 | R | 7.1 | 0.90% |
| 12-31 | 09:00:39 | XEL | 6 | 79.4367 | -0.0550 | -4.8450 | 0.0000 | 0.0000 | -4.9000 | F | 2.3 | 0.09% |
| 12-31 | 09:00:50 | S | 12 | 39.8000 | -0.1800 | -4.7400 | 0.0000 | 0.0300 | -4.8900 | F | 7.5 | -0.01% |
| 12-31 | 09:00:59 | FCX | 8 | 56.5500 | -0.0800 | 0.6400 | 0.0000 | -0.0800 | 0.4800 | R | 3.5 | 1.25% |
| 12-31 | 09:01:00 | CRWD | 1 | 276.7500 | -0.1250 | -2.7950 | 0.0000 | -0.1100 | -3.0300 | F | 9.0 | -0.06% |
| 12-31 | 09:01:13 | BB | 33 | 14.7700 | -0.1650 | -5.1150 | 0.0000 | 0.6600 | -4.6200 | F | 6.8 | 0.34% |
| 12-31 | 09:01:18 | LULU | 5 | 97.7500 | -0.2500 | -3.5750 | -0.2750 | 0.0000 | -4.1000 | C | 10.2 | 0.26% |
| 12-31 | 09:01:27 | CME | 1 | 325.8300 | -0.1250 | -1.8500 | -0.1250 | 0.0000 | -2.1000 | C | 7.7 | -0.01% |
| 12-31 | 09:01:38 | DDOG | 2 | 209.2050 | -0.4450 | -4.3650 | 0.0000 | -0.4200 | -5.2300 | F | 21.3 | -0.05% |
| 12-31 | 09:01:51 | DELL | 1 | 361.5200 | -0.1300 | -1.6100 | 0.0000 | -0.1800 | -1.9200 | R | 7.2 | 0.66% |
| 12-31 | 09:01:54 | WDC | 1 | 351.3800 | -0.4100 | -3.5800 | 0.0000 | -0.3100 | -4.3000 | F | 23.4 | 0.05% |
| 12-31 | 09:02:26 | SNOW | 1 | 313.9600 | -0.2350 | -3.3050 | 0.0000 | -0.2600 | -3.8000 | F | 15.0 | 0.31% |
| 12-31 | 09:02:32 | RBRK | 2 | 168.7000 | -0.6300 | -1.0300 | 0.0000 | -0.3400 | -2.0000 | R | 37.4 | 0.66% |
| 12-31 | 09:02:44 | FTNT | 2 | 216.5200 | -0.2900 | -4.2300 | 0.0000 | -0.4200 | -4.9400 | F | 13.4 | 0.06% |
| 12-31 | 09:02:47 | AMGN | 1 | 473.3000 | -0.2050 | -3.6550 | -0.1000 | 0.0000 | -3.9600 | C | 8.7 | -0.03% |
| 12-31 | 09:03:21 | FFIV | 1 | 471.5900 | -0.3950 | -4.1850 | 0.0000 | -0.2800 | -4.8600 | F | 16.8 | 0.00% |
| 12-31 | 09:06:58 | S | 12 | 39.4500 | -0.1500 | -5.0100 | 0.0000 | -0.0600 | -5.2200 | F | 6.3 | 0.38% |
| 12-31 | 09:07:24 | ADP | 1 | 321.4900 | -0.1650 | -3.1950 | 0.0000 | -0.1100 | -3.4700 | F | 10.3 | 0.00% |
| 12-31 | 09:09:37 | MSTR | 7 | 66.5071 | -0.1100 | -4.5600 | 0.0000 | 0.2700 | -4.4000 | F | 6.0 | 0.58% |
| 12-31 | 09:16:25 | RBLX | 6 | 79.1300 | -0.1200 | -3.3000 | 0.0000 | -0.1700 | -3.5900 | F | 5.1 | 0.32% |
| 12-31 | 09:23:32 | SNDK | 5 | 85.6500 | -0.0350 | -4.3150 | 0.0000 | 0.0300 | -4.3200 | F | 1.2 | 0.02% |
| 12-31 | 09:24:03 | DDOG | 2 | 205.9400 | -0.2600 | -0.6800 | 0.0000 | -0.2400 | -1.1800 | R | 12.6 | 0.87% |
| 12-31 | 09:24:25 | CRWD | 1 | 273.9400 | -0.1600 | -2.7200 | 0.0000 | -0.0600 | -2.9400 | F | 11.7 | 0.20% |
| 12-31 | 09:31:59 | RBRK | 2 | 167.5500 | -0.3200 | -3.1200 | 0.0000 | -0.3700 | -3.8100 | F | 19.1 | -0.01% |
| 12-31 | 09:33:04 | BB | 34 | 14.6591 | -0.1700 | 0.8800 | 0.0000 | 0.0000 | 0.7100 | R | 6.8 | 1.37% |
| 12-31 | 09:33:23 | FFIV | 1 | 466.6200 | -0.3650 | -4.5150 | 0.0000 | -0.0900 | -4.9700 | F | 15.7 | 0.20% |
| 12-31 | 09:36:21 | NTAP | 2 | 203.1400 | -0.5000 | -3.2700 | -0.6100 | 0.0000 | -4.3800 | C | 24.6 | 0.01% |
| 12-31 | 09:36:45 | DELL | 1 | 360.1700 | -0.2750 | -3.1150 | -0.2100 | 0.0000 | -3.6000 | C | 15.3 | 0.01% |
| 12-31 | 09:38:25 | ACN | 2 | 231.9100 | -0.2250 | -3.2850 | -0.1300 | 0.0000 | -3.6400 | C | 9.7 | 0.10% |
| 12-31 | 09:39:45 | RBLX | 6 | 78.5767 | -0.1450 | -3.1050 | -0.0900 | 0.0000 | -3.3400 | C | 4.0 | 0.02% |
| 12-31 | 09:40:13 | DDOG | 2 | 205.5400 | -0.3800 | -3.9400 | 0.0000 | -0.4600 | -4.7800 | F | 18.5 | 0.19% |
| 12-31 | 09:40:17 | FCX | 8 | 56.6300 | -0.0800 | -0.9150 | -0.0650 | 0.0000 | -1.0600 | C | 3.5 | 0.43% |
| 12-31 | 09:42:33 | MSTR | 7 | 65.9529 | -0.3400 | -4.3000 | 0.0000 | 0.0000 | -4.6400 | F | 4.8 | 0.38% |
| 12-31 | 09:46:51 | SNDK | 5 | 84.8460 | -0.0150 | -2.4900 | -0.0250 | 0.0000 | -2.5300 | C | 1.2 | 0.20% |
| 12-31 | 10:02:04 | WDC | 1 | 347.3500 | -0.2950 | 0.5550 | -0.2400 | 0.0000 | 0.0200 | C | 17.0 | 0.32% |
| 12-31 | 10:08:10 | SNOW | 1 | 311.0000 | -0.1900 | -1.6950 | -0.0850 | 0.0000 | -1.9700 | C | 12.2 | -0.04% |
| 12-31 | 10:12:09 | FFIV | 1 | 465.3400 | -0.5500 | -0.8250 | -0.3450 | 0.0000 | -1.7200 | C | 23.7 | -0.04% |
| 12-31 | 10:12:10 | BB | 33 | 14.7000 | -0.1650 | -3.9600 | -0.2150 | 0.0000 | -4.3400 | M | 6.8 | 0.31% |
| 12-31 | 10:29:02 | DDOG | 2 | 203.5100 | -0.3600 | -0.1200 | -0.2400 | 0.0000 | -0.7200 | C | 17.7 | -0.01% |
| 12-31 | 10:29:48 | XEL | 6 | 78.6000 | -0.0300 | -0.0600 | -0.0300 | 0.0000 | -0.1200 | C | 1.3 | -0.01% |
| 12-31 | 10:35:06 | APLD | 46 | 10.6800 | -0.2300 | -4.8300 | 0.0000 | 0.0000 | -5.0600 | F | 9.4 | 0.09% |
| 12-31 | 10:35:12 | IONQ | 15 | 32.6987 | -0.1400 | -0.1100 | -0.0900 | 0.0000 | -0.3400 | C | 5.7 | 0.81% |
| 12-31 | 11:33:06 | APLD | 47 | 10.5800 | -0.2350 | -3.7600 | -0.2350 | 0.0000 | -4.2300 | C | 9.5 | 0.43% |
| 12-31 | 12:55:57 | INTC | 9 | 54.9789 | -0.0350 | 1.8900 | -0.0450 | 0.0000 | 1.8100 | C | 1.8 | 0.98% |
| 12-31 | 12:56:00 | CIEN | 1 | 253.3400 | -0.0800 | 0.7700 | -0.1500 | 0.0000 | 0.5400 | C | 6.3 | 0.96% |
| 12-31 | 12:56:06 | TER | 2 | 213.1300 | -0.1700 | 2.5700 | -0.0900 | 0.0000 | 2.3100 | C | 8.0 | 0.90% |
| 12-31 | 12:56:15 | FLEX | 5 | 85.5100 | -0.2500 | 3.2250 | -0.0750 | 0.0000 | 2.9000 | C | 11.7 | 1.20% |
| 12-31 | 12:56:40 | ANT | 3 | 143.7100 | -0.0300 | -1.0200 | 0.0000 | 0.0000 | -1.0500 | R | 1.4 | 0.81% |
| 12-31 | 12:57:21 | CBRS | 4 | 109.0800 | -0.3000 | 3.2400 | -0.3400 | 0.0000 | 2.6000 | C | 13.8 | 1.46% |
| 12-31 | 12:57:29 | MP | 11 | 42.1900 | -0.1650 | 1.8650 | -0.1000 | 0.0000 | 1.6000 | C | 7.1 | 1.21% |
| 12-31 | 12:57:46 | ALAB | 2 | 190.0600 | -0.1200 | 3.1700 | -0.2300 | 0.0000 | 2.8200 | C | 6.3 | 1.72% |
| 12-31 | 12:57:49 | DELL | 1 | 355.4800 | -0.1500 | 1.5050 | -0.1250 | 0.0000 | 1.2300 | C | 8.4 | 0.93% |
| 12-31 | 12:57:50 | NTAP | 2 | 201.1400 | -0.4100 | 1.7100 | -0.2400 | 0.0000 | 1.0600 | C | 20.4 | 0.66% |
| 12-31 | 12:58:09 | CRDO | 5 | 86.5300 | -0.3250 | 4.5500 | -0.1250 | 0.0000 | 4.1000 | C | 15.0 | 1.41% |
| 12-31 | 12:59:30 | MRNA | 1 | 250.2300 | -0.1350 | 4.3300 | -0.1150 | 0.0000 | 4.0800 | C | 10.8 | 2.10% |
| 12-31 | 12:59:47 | MTSI | 2 | 224.0700 | -0.2800 | 0.6800 | -0.1800 | 0.0000 | 0.2200 | C | 12.5 | 0.61% |
| 12-31 | 12:59:57 | P | 3 | 135.6900 | -0.3900 | 2.7600 | -0.2100 | 0.0000 | 2.1600 | C | 19.2 | 0.91% |
| 12-31 | 13:00:51 | COHR | 2 | 238.9800 | -0.1200 | 1.7700 | -0.1500 | 0.0000 | 1.5000 | C | 5.0 | 0.97% |

## Trades that could not be matched or priced, and other notes

- None.
