# Proposal: a trailing stop, with an uncapped mode (2026-11-30)

Research input for Michael's decision, never an instruction to act. Paper trading only. Nothing here is built.

## Michael's request, verbatim (2026-11-30, about 12:55 PM CT)

> Priority change: build a trailing stop next, to test in paper Wednesday. Proposal tonight for my approval, then build Tuesday, group 1 and group 2, deploy Tuesday night if both pass.
> Proposal must cover, with recommended defaults (all adjustable later):
> 1. Price source: fresh trades only (at most 10 s old), never a stale bid; never raise the stop to or above the latest trade minus the trail distance.
> 2. Start: only after the position gains a set amount (recommend a default).
> 3. Trail distance in percent (default the day's stop percent) and a minimum step before each raise, so requests stay low; raises draw from the shared request budget, no retry, today's protection unchanged if a raise is refused.
> 4. Take-profit: what happens as the stop nears it (Alpaca requires take-profit above stop).
> 5. Track each raise's new order id; apply to brackets and exit pairs; never interfere with close-out moves.
> 6. A daily switch like pair on (for example trail on), off each morning.
> 7. Logging: every raise (old and new stop, price used, accepted or refused).
> Also keep tomorrow's plan: the bracket setting in percent ("bracket stop 1% take 2%") and the messaging change.
> Never print any token or key.
>
> Add to the trailing-stop proposal: an "uncapped" mode, where the take-profit is placed far away (for example 20%) so it almost never fills, and the trailing stop does the exiting, with close-out moves and exit pairs still working. Compare it with a stop-only entry (OTO, no take-profit) and Alpaca's native trailing stop: what each loses (close-out moves, pairs, any time without a stop), and whether raising a stop-only order's stop is confirmed or only inferred.

## 1. What it is

Today a position's stop stays where it was placed. With `trail on`, once a position has gained enough, the stack raises the stop behind the price by **replacing** the stop already resting at Alpaca. It never cancels one and places another, so by design the shares keep a stop throughout. The stop only ever goes up. When it is hit, Alpaca sells at market, as today, so the sale can fill below the stop.

**Recommendation:** build the stepped trail on brackets and exit pairs, and build uncapped as a bracket with its take-profit 20 percent away. Do not build the stop-only entry or the native trailing stop now (section 9).

## 2. Recommended defaults

| Setting | Default | Why |
| --- | --- | --- |
| Start | gain of **0.5%** over the fill price | Early enough to act, late enough to skip noise |
| Trail distance | **the day's stop percent** (1% with `bracket stop 1% take 2%`; 0.4% with today's fixed stop) | Michael's rule |
| Minimum step | **0.25%** of the fill price, at least 1 cent | Few requests (section 4) |
| Trade age | at most **10 s** when the raise is sent | Michael's rule |
| Two-trade check | use the **lower of the last two trades**, both at most 10 s old | One odd print cannot drag the stop up for good (builder's addition) |
| Raise requests | at most **12 a minute** and **3 in 5 s**, one at a time, only with Alpaca's remaining at **100 or more** | Below the safety work and entries |
| Uncapped take-profit | **20%** above the fill reference | Michael's example |

**Example, trail 1%, bought at 100.00, stop 99.00:** at 100.50 the stop goes to 99.49. At 101.50 it goes to 100.48. If the price falls to 100.48, Alpaca sells at market.

**A trap to know:** with today's fixed bracket (take-profit 0.25%) the price never gains 0.5% before the take-profit sells, so trailing would do nothing. It needs the percent bracket setting or uncapped mode. `trail on` would say so and refuse if the take-profit is not above the start.

## 3. How a raise is decided (items 1 to 3)

On each live trade for a held stock:
1. **Price:** the lower of the last two live trades, both at most 10 s old, by the trade's own time. Never a bid or any quote. No fresh pair of trades: no raise. The stop stays.
2. **Started:** that price is at least 0.5% above the entry's average fill.
3. **New stop:** the price less the trail distance, rounded down to the cent, and one cent lower again if it would equal that figure. So it is always strictly below the latest trade less the trail distance.
4. **Step:** at least 0.25% above the current stop.
5. **Sent only if all hold:** the entry is completely filled; both legs are open and nothing has partly sold; no raise is in flight; no sale, fresh stop or pair work is running or waiting for that stock; section 6 allows it; the budget has room.

**Price at sending:** steps 1 to 4 are worked out again the moment the raise is sent, so one that waited still meets the 10 s and distance rules.

**Requests: 1 a raise, as designed; 3 if the gate makes its own reads.** Today the sell gate reads open orders and positions (2 requests) before a replace unless it is given a recent read. The worker's kept view holds positions but **not** open orders. The design gives the gate those positions (at most 10 s old) and takes the stop from the live updates. A replace adds no shares, and a held stop leg never shows in the open list anyway, but this is a narrower check than a sale gets, so group 1 must accept it. If not, a raise costs 3 and 12 a minute would be up to 36 requests; I would then lower the cap to **6 a minute**.

**No retry.** A refused raise is stored, and the old stop stays as it is. The next raise for that position needs the price a full step above the refused try and at least 10 s later. After **3 refusals** the stack stops trailing that position for the day.

**An unclear answer (no reply within 1 s):** nothing more is sent for that position until a live update or the order sync shows which stop is in force. At most one lookup of its own. Until then the stack assumes the **higher** stop when pricing a close-out move, so a move is never priced under the real stop.

**Not the same as accepted.** Alpaca's replace page says: "A success return code from a replaced order does NOT guarantee the existing open order has been replaced." So a raise counts only once the live update or the order list shows the new stop in force. If the old stop fills first, Alpaca rejects the replacement.

## 4. Requests, replayed on today

Measured from today's 8:30 to 10:30 entries and trades on IEX (the one free exchange feed the stack sees) (15 stocks, one position per stock, stop 1%). It ignores slippage, order delays and the request budget, and exits at 10:30. The entries are the placeholder's, so it says nothing about profit.

| Setting (start, step) | Positions | Raises | Most in 60 s | Most in 5 s |
| --- | --- | --- | --- | --- |
| **0.5%, 0.25%, take 2%** | 44 | 58 | 5 | 2 |
| same, with the two-trade check | 44 | 54 | 5 | 2 |
| same, uncapped 20%, two-trade check | 42 | 57 | 6 | 2 |
| 0.25%, 0.1%, take 2% | 53 | 182 | 15 | 6 |
| 1%, 0.5%, take 2% | 35 | 13 | 2 | 1 |

- **Against today:** Alpaca's remaining was never below 141 this morning, and 12 raises a minute would be a small share of 200.
- **Fewer trades:** the same replay gives 221 positions with today's 0.4% / 0.25% bracket and 31 with 1% / 2% and no trail. Wider exits hold longer, and the stack holds one position per stock. So **Wednesday will be a much quieter day**, and the percent bracket alone causes most of that.
- **Thin stocks:** the last IEX trade was over 10 s old for 0% (SNDK) to 74% (LTH) of the morning, median 49%. Trades trigger raises, so a thin stock simply trails more coarsely. The market can also move on other exchanges that IEX does not show.

**Budget (item 3):** raises draw on the shared budget with the lower-priority work, inside its share, under their own 12 a minute. A raise without room is **dropped, never left waiting**: today's lower-priority work makes entries give way while it waits, and raises must not.

## 5. The take-profit (item 4)

- **Capped (take 2%):** the stop trails 1% under the price and the price cannot rise far past the take-profit without it filling, so the stop normally stays about 1% below it. As a hard rule, **the stop never goes closer than 3 cents below the take-profit**. Alpaca requires the take-profit above the stop, and 3 cents is what a close-out move already needs. There the stack simply stops raising. It never moves the take-profit.
- **Uncapped:** the stop never gets near a take-profit 20% away.

## 6. Ids, pairs and close-outs (item 5)

**Ids:** each raise gives a new order id. The stack records old id, new id and price, and gives the new stop its own client id prefix (`cyrus-t-`). Whether Alpaca keeps a client id on a replaced **stop** is not tested; if not, it tracks by id alone. After a restart the stop is read from the order list, not from memory.

**Places today's code would misread a replaced stop** (read in the code, so group 1 has a list):
- **The missing-stop check** (`bareRemainder`): a stop shown as `replaced` is not "open", so a lagging list would look like shares without a stop, and the stack would cancel a good take-profit.
- **The broken-pair check** (`pairBroken`): the same lag would look like a broken pair, and the stack would **sell the shares at market**.
- **Lost exits** (live updates): a rejected replacement would be counted as an exit that ended.
- **Close-out move prices** (`stopsForMoves`): its comment says "The stack never moves a stop". It falls back to the stored price and skips a leg it sees as ended.
- **Leftover shares after a partial take-profit:** their new stop must use the **raised** price, never the original.
- **The summary and 5-minute lines:** a raised stop must count once, as a stop exit.

**Never interfering with a close-out:**
- No raise from **10 s before** any close-out is due until it has finished, or while `flatten`, `stop` or the loss stop is running.
- Alpaca will not replace an order that is `pending_replace`, and says an order "will reject cancel request while in this state". So a whole-account sale first waits for a raise in flight, **at most 1 s**.
- The raise goes through the same one-at-a-time sell queue and only when that queue is empty. **The cost:** a safety sale that arrives during a raise can wait up to 1 s. Planned close-outs have the 10 s quiet time, so this is for unplanned sales (the loss stop, `flatten`, a missing exit). Past raises answered in 106 to 503 ms.

**Exit pairs:** raised the same way, on the pair's stop leg, once the pair is confirmed. A pair on leftover shares starts from the stop it was placed with.

**Load days and the afternoon load window:** no trailing (their brackets are 1 and 2 cents).

## 7. Commands (item 6)

- `trail on`, with the defaults, or `trail on distance 0.8% start 0.5% step 0.25%`.
- `trail on uncapped` (20%) or `trail on uncapped 15%`.
- `trail off`: no more raises. Stops already raised stay where they are, never lowered.
- Stored in the day's record, **off every morning**, kept over a restart the same day, allowed only as `pair on` is.
- Distance, start and step apply to positions already held, if their stop can be raised. **Uncapped applies only to entries sent after it.**
- **Uncapped needs trailing.** `trail off` with uncapped positions open says so and lists them: they keep a fixed stop and a far take-profit until the close-out. New entries go back to the day's bracket.
- The limits (largest position, loss stop, orders a minute) are unchanged.

## 8. Logging (item 7)

One stored `stop_raise` row per raise: symbol, entry, bracket or pair, old and new stop, old and new id, the price used and its age, the gain, the step, sent and answer times, accepted or refused with Alpaca's answer, when the live update confirmed it, and the remaining requests. One `stop_raise_ended` row per position (raises, last stop, how it exited). Counts for raises held back, by reason. The daily and mid-day briefs get a section, in the group 2 review.

## 9. Uncapped, stop-only and native trailing compared

A stop-only entry is Alpaca's OTO order ("one triggers other": the buy, then only its stop). The stack's order code can already send one; its first day, 2026-11-02, used 14.

| | **Uncapped bracket** (recommended) | **Stop-only entry (OTO)** | **Alpaca's native trailing stop** |
| --- | --- | --- | --- |
| Take-profit | Far away (20%) | None | None |
| Stop raised by | The stack, in steps | The stack, in steps, **if allowed** | Alpaca, continuously |
| Raising confirmed? | **Accepted 6 of 6** on paper brackets (2026-11-18), and on pairs 2 of 2 (2026-11-23; a third try, to the same price, was refused as "not changed"). See the gaps below | **Only inferred, and Alpaca's page says no.** Never tried by this stack. Its OTO section says: "Like bracket orders, order replacement is not supported yet." The same page's bracket section says replacement **is** supported, and it is on paper, so the OTO line looks out of date (my inference). Only a trial would settle it | Not needed. Alpaca documents that its trail value can be changed |
| Close-out moves | **Work as now** (move from 20% away to the bid less 1 cent) | **Lost.** No take-profit to move, so every close-out cancels the stop and sells at market | **Lost**, the same way |
| Exit pairs | Work, but rarely needed: leftovers come from a partly filled take-profit | None needed (no take-profit) | Lost |
| Time without a stop, while held | None by design (a replace) | None from the entry's fill, with no gap if raising works | **A gap on every position:** Alpaca allows it only on single orders, so it is sent after the buy fills. Length not measured; this morning's fresh stops took 1.41 / 1.98 / 5.60 s (lowest, median, highest) from learned to accepted, which includes a cancel and a pause that this would not need |
| Time without a stop, at a close-out | Only for positions the move cannot sell | **Every position.** This morning's worst on that path: 6.60 s (NTSK; XP's 7.26 s was a move that failed first) | **Every position** |
| Price it follows | IEX trades only | IEX trades only | Alpaca's, reported as the whole market's tape (secondhand, not checked) |
| Requests | One per raise | One per raise | None while trailing |
| New code in the safety checks | Replaced stops (section 6) | Those, plus a position with no take-profit | The most: a new kind of protection, and placing it after every fill |

**What uncapped gives up:** a winner no longer banks 2%. It exits on a fall of about 1% from its highest raise point, at market, or at the close-out.
**What it removes:** almost all leftovers. This morning 49 exit pairs were placed for them and 15 of those had to be sold at market.
**Not tested:** whether Alpaca accepts a take-profit 20% away. Its page states no maximum distance. If it refuses, entries fail, so it needs the trial below.

## 10. What is measured and what is not

**Measured (paper):** 6 of 6 raises of a 1-share bracket stop accepted, two in a row per position, each with a new id; the take-profit kept its id and price; Alpaca's own records (read today) show the current stop in the entry's legs with `replaces` naming the old one. On pairs, APG's stop was raised from 42.38 to 44.68 and then **sold at 44.68, and Alpaca cancelled the take-profit itself** (the raise put it close to the market, so this says nothing about a gradual trail).

**Not measured, and the design depends on it:**
1. A **bracket's** raised stop selling, with the take-profit cancelled by Alpaca. On 2026-11-18 every raised stop was cancelled by the trial's clean-up, so none ever filled.
2. A close-out move, or any take-profit fill, **after** a raise: Alpaca cancels the raised stop.
3. A move sent just after a raise.
4. A partly filled take-profit after a raise.
5. The client id on a replaced stop. More than 1 share.
6. A take-profit 20% away, then moved.
7. Cancelling while a raise is in flight.

**So I recommend a paper trial on Tuesday, after the 10:30 close-out is flat, with your own `stop` on.** About 10 minutes, 1 to 3 shares, as on November 18 and 23. It covers 1 to 7. An optional eighth step raises the stop of a 1-share stop-only order, which would answer that question for good. The trial tool passes group 1 and group 2 first. **If 1, 2 or 4 fails, the trailing stop is not deployed Tuesday night.**

## 11. Tuesday's plan

| When (CT) | What |
| --- | --- |
| Tonight, after your approval | Tests and the trial tool; **group 1 and group 2 on the tool** (it sends paper orders) |
| Tuesday morning | The percent bracket setting first (the trail's default needs it), then the trail |
| After the 10:30 close-out | The trial, then adjust |
| Afternoon and evening | Group 1 on the bracket setting and the trail; group 2 on both and the messaging change; up to 8 rounds each |
| Tuesday night | Deploy only what passed both, before 8:00 AM Wednesday |

Three separate pieces, so each can ship without the others: the percent bracket; the trail with uncapped (switched off until `trail on`); the messaging change. **My guess is that the trail is the one at risk for Tuesday night:** it changes how several safety checks read orders, and item 3, a smaller change, did not finish in four group 1 rounds. If it has not passed, Wednesday runs the percent bracket alone.

## 12. Questions for Michael

1. **Approve** the design and the defaults in section 2 (including the two-trade check, which is my addition)?
2. **The 1 s wait:** a safety sale arriving during a raise can wait up to 1 s. Accept it? It is the cost of never cancelling a stop while it is being replaced.
3. **The trial:** will you send `stop` on Tuesday after the 10:30 close-out, and may I include the 1-share stop-only step?
4. **Tomorrow's plan:** I have no written plan for either piece; I searched the repo and the saved sessions.
   - **Bracket in percent:** I have only your example. Please give the allowed range, whether it goes back to 0.4% / 0.25% each morning, and whether it applies on load days (I would say no).
   - **Messaging change:** is it the backlog item from 2026-11-25 (the limits post names an upcoming holiday or early close), or something else? The other small wording items waiting are "the suggested values" in the limits mention and the partly filled pair's alert.

## Sources

- Alpaca, "Orders at Alpaca", https://docs.alpaca.markets/docs/orders-at-alpaca, read 2026-11-30. The sentences quoted above were read word for word. That stops follow "the consolidated tape" (the whole market's trades) is secondhand.
- Alpaca, replace order reference, https://docs.alpaca.markets/reference/patchorderbyorderid-1, read 2026-11-30.
- Alpaca paper order records for 2026-11-18 and 2026-11-23, read 2026-11-30; C2 log, "The take-profit and raise-the-stop paper trials" and "Exit pair paper trials"; `builds/c2-research-trailing-stop-2026-11-17.md`.
- The replay: today's stored entries and 64,061 IEX trades (8:30 AM to 12:30 PM CT, cut at 10:30), run on the Mac, not in the repo.

Research input for a human decision, never an instruction to act. Paper only.
