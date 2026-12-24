# The new look of the routine Discord messages: before and after (2026-12-23)

Michael's request of 2026-12-23 (entry 237, item 3). Every message below is made by the code itself, old and new, from the same made-up day (names, prices and results are not real). Paper trading only. Unmerged until after Thursday's switch-back and until Michael approves the look.

## Evening limits post (`commands`)

Before (1670 characters):

````text
**Suggested limits for Monday 2026-11-02 (market opens at 8:30 AM CT).** Nothing is approved until you reply.
1. position: largest single position 1000 dollars (waiting for you) [new suggestion: no earlier approved value]
2. loss: daily loss stop 200 dollars (waiting for you) [new suggestion: no earlier approved value]
3. trades: at most 20 orders a minute, no daily total; the ceiling is 100 (150 on a load day) (waiting for you) [new suggestion: no earlier approved value]
4. cap: borrowing cap 1, where 1 means no borrowing (waiting for you) [new suggestion: no earlier approved value]
5. mode: normal (`load on` makes it a load day)

**Checklist**
- Stop flag: off.
- Account: flat, no open positions.
- Borrowing cap at Alpaca right now: 1, long only. The approved cap is set at Alpaca 5 minutes before the open, not before.
- Price feed: iex (one exchange only, so prices are rough; the strategy is a placeholder to test the plumbing).

Reply here: `approve` accepts every limit as shown, `approve cap` accepts one, or change one with `position 1500`, `loss 150`, `trades 20`, `cap 2` (that also counts as your decision). You can send several commands in one message, one per line.
Until the `Armed` message 5 minutes before the open you can change any limit. After it, a limit can only be lowered (tightened), until the next evening post. Loosening is locked.
`trades` is the most orders I will send in any 60 seconds to open positions; there is no daily total. The loss stop is the main safety net.
**If any limit is still undecided at the open, I will not trade that day.**
Paper trading only. Research input for a human decision, never an instruction to act.
````

After (926 characters):

````text
**Suggested limits for Monday 2026-11-02** (opens 8:30 AM CT)
Nothing is approved until you reply.
- Position: at most $1000 (waiting)
- Loss stop: $200 (waiting)
- Orders a minute: 20 (waiting)
- Borrowing cap: 1, no borrowing (waiting)
- Suggested: new suggestion (no earlier approved value)
- Mode: normal
**Checklist**
- Stop flag: off.
- Account: flat, no open positions.
- Borrowing cap at Alpaca right now: 1, long only. The approved cap is set at Alpaca 5 minutes before the open, not before.
- Price feed: iex (one exchange only, so prices are rough; the strategy is a placeholder to test the plumbing).
Reply `approve` for all, or change one: `position 1500`, `loss 150`, `trades 20`, `cap 2`.
**If any limit is still undecided at the open, I will not trade that day.**
`help approve` explains the limits and when they can change.
Paper trading only. Research input for a human decision, never an instruction to act.
````

## Reply to `limits` (`commands`)

Before (599 characters):

````text
Monday 2026-11-02 (approved):
1. position: largest single position 250 dollars (decided) [new suggestion: no earlier approved value]
2. loss: daily loss stop 200 dollars (decided) [new suggestion: no earlier approved value]
3. trades: at most 20 orders a minute, no daily total; the ceiling is 100 (150 on a load day) (decided) [new suggestion: no earlier approved value]
4. cap: borrowing cap 1, where 1 means no borrowing (decided) [new suggestion: no earlier approved value]
5. mode: normal (`load on` makes it a load day)
6. bracket: stop 1%, take-profit 2%, that day only (not in a load window)
````

After (263 characters):

````text
**Monday 2026-11-02 (approved)**
- Limits: position $250, loss stop $200, 20 orders a minute, borrowing cap 1 (no borrowing)
- Bracket: stop 1%, take-profit 2%
- Exit pairs: off
- Capped entries: off
- Trail: off
- Mode: normal
`help approve` explains the limits.
````

## Morning review (`commands`)

Before (414 characters):

````text
**Good morning: Monday 2026-11-02**, all four limits decided (largest position 250 dollars, daily loss stop 200 dollars, at most 20 orders a minute (no daily total), borrowing cap 1); mode: normal (`load on` makes it a load day); bracket: stop 1%, take-profit 2%. Armed at 8:25 AM CT, market opens 8:30 AM CT, first entry 8:45 AM CT, after the live list. Change a limit before Armed, or type `limits` for the list.
````

After (407 characters):

````text
**Good morning: Monday 2026-11-02, all four limits decided**
- Limits: position $250, loss stop $200, 20 orders a minute, borrowing cap 1 (no borrowing)
- Bracket: stop 1%, take-profit 2%
- Exit pairs: off
- Capped entries: off
- Trail: off
- Mode: normal
- Armed at 8:25 AM CT, market opens 8:30 AM CT
- First entry 8:45 AM CT, after the live list
Change a limit before Armed. `help approve` explains them.
````

## Watch set (`trading`)

Before (224 characters):

````text
Today's watch set: 12 names (heavily traded, under the price ceiling). The live list is built at 8:45 AM CT from how they trade; no entries until then. Streaming the top 12 from 5 minutes before the open.
Paper trading only.
````

After (219 characters):

````text
**Today's watch set: 12 names**
- Heavily traded, under the price ceiling
- The live list is built from them at 8:45 AM CT; no entries until then
- Streaming the top 12 from 5 minutes before the open
Paper trading only.
````

## Armed (`commands`)

Before (161 characters):

````text
Armed for Monday 2026-11-02: cap 1, long only, the day starts at 20000.00 dollars; bracket: stop 1%, take-profit 2%; first entry 8:45 AM CT, after the live list.
````

After (172 characters):

````text
**Armed for Monday 2026-11-02**
- Borrowing cap 1, long only
- The day starts at $20,000.00
- Bracket: stop 1%, take-profit 2%
- First entry 8:45 AM CT, after the live list
````

## Session 1 list, after the open (`trading`)

Before (447 characters):

````text
Today's live list (10), built at 8:45 AM CT: up more than 1% from the open, held 5 minutes, under the price ceiling, ranked by IEX dollar volume since the open:
ANT (Antero Example Inc) +1.2%, MRVL (Marvell Technology) +1.3%, HOOD (Robinhood Markets) +1.4%, FLEX (Flex) +1.5%, MRNA (Moderna) +1.6%, INTC (Intel) +1.7%, TWLO (Twilio) +1.8%, SNDK (Sandisk) +1.9%, BE (Bloom Energy) +2%, KLAC (KLA) +2.1%
Skipped: not up enough 2.
Paper trading only.
````

After (246 characters):

````text
**Session 1 list (8:45 AM CT): 10 names**
ANT +1.20  MRVL +1.30  HOOD +1.40  FLEX +1.50  MRNA +1.60
INTC +1.70  TWLO +1.80  SNDK +1.90  BE +2.00  KLAC +2.10
skipped: 2 not up enough
`help list` explains the rule and the skips.
Paper trading only.
````

## Session 1 summary, at the 10:30 pause (`commands`)

Before (600 characters):

````text
Morning (open to 10:30 AM CT): 0 entries sent (0 filled); P and L +0.00 dollars (equity 20000.00 to 20000.00); rate-limit answers from Alpaca: 0. Next: this pause's own live list is built from the minutes before it; once it is posted in trading, send `go` to resume; from 1:30 PM CT I stay paused unless you send `go` (last entry 2:00 PM CT). A deploy before 1:30 PM CT ends the pause on its own, unless you send `hold` or the list ends empty or cannot be built (then `go` is refused and a deploy keeps the pause on); a deploy before the list is in force ends the pause with no list for this session.
````

After (235 characters):

````text
**Session 1 done (8:30 AM to 10:30 AM CT)**
- 0 entries, 0 filled · 429s: 0
- Day P and L: +$0.00 (equity 20,000.00)
- Next: send `go` once the list posts; last entry 2:00 PM CT
`help pause` explains holds and deploys during the pause.
````

## Session 2 list, at the 10:30 pause (`trading`)

Before (469 characters):

````text
Live list for session 2 (8), built at the mid-day pause (10:30 AM CT) from the last 15 minutes: up more than 1% over the last 15 minutes, held 5 minutes, under the price ceiling, ranked by IEX dollar volume in the window:
RIVN (Rivian Automotive) +1.9%, MU (Micron Technology) +1.8%, KLAC (KLA) +1.7%, BE (Bloom Energy) +1.6%, SNDK (Sandisk) +1.5%, TWLO (Twilio) +1.4%, INTC (Intel) +1.3%, MRNA (Moderna) +1.2%
2 in, 4 out.
Skipped: not up enough 4.
Paper trading only.
````

After (235 characters):

````text
**Session 2 list (10:30 AM CT): 8 names**
RIVN +1.90  MU +1.80  KLAC +1.70  BE +1.60  SNDK +1.50
TWLO +1.40  INTC +1.30  MRNA +1.20
2 in, 4 out · skipped: 4 not up enough
`help list` explains the rule and the skips.
Paper trading only.
````

## Session 2 summary, at the 12:30 pause (`commands`)

Before (641 characters):

````text
Session 2 (10:32 AM CT to 12:30 PM CT): 0 entries sent (0 filled); the day's P and L so far +0.00 dollars (equity 20000.00 at day start, 20000.00 now); rate-limit answers from Alpaca: 0. Next: this pause's own live list is built from the minutes before it; once it is posted in trading, send `go` to resume; from 1:30 PM CT I stay paused unless you send `go` (last entry 2:00 PM CT). A deploy before 1:30 PM CT ends the pause on its own, unless you send `hold` or the list ends empty or cannot be built (then `go` is refused and a deploy keeps the pause on); a deploy before the list is in force ends the pause with no list for this session.
````

After (236 characters):

````text
**Session 2 done (10:32 AM to 12:30 PM CT)**
- 0 entries, 0 filled · 429s: 0
- Day P and L: +$0.00 (equity 20,000.00)
- Next: send `go` once the list posts; last entry 2:00 PM CT
`help pause` explains holds and deploys during the pause.
````

## Session 3 list, at the 12:30 pause (`trading`)

Before (465 characters):

````text
Live list for session 3 (7), built at the second mid-day pause (12:30 PM CT) from the last 15 minutes: up more than 1% over the last 15 minutes, held 5 minutes, under the price ceiling, ranked by IEX dollar volume in the window:
TWLO (Twilio) +1.8%, INTC (Intel) +1.7%, MRNA (Moderna) +1.6%, FLEX (Flex) +1.5%, HOOD (Robinhood Markets) +1.4%, MRVL (Marvell Technology) +1.3%, ANT (Antero Example Inc) +1.2%
4 in, 5 out.
Skipped: not up enough 5.
Paper trading only.
````

After (226 characters):

````text
**Session 3 list (12:30 PM CT): 7 names**
TWLO +1.80  INTC +1.70  MRNA +1.60  FLEX +1.50  HOOD +1.40
MRVL +1.30  ANT +1.20
4 in, 5 out · skipped: 5 not up enough
`help list` explains the rule and the skips.
Paper trading only.
````

## Reply when `load afternoon` starts the window (`commands`)

Before (681 characters):

````text
Afternoon load window on until 1:03 PM CT: 1 share a trade on any new print, a limit buy at the price seen plus 1 cent, cancelled if not filled in 5 seconds, take-profit 1 cent up and stop 2 cents down from the limit price; at most 75 dollars a position and up to 150 orders a minute (your ruling, this window only). The live list is now 12 cheap names (posted in trading). Resumed: the second mid-day pause is over. At 1:03 PM CT entries pause and a close-out sells to flat; trading does not resume on its own after it. The loss stop counts from the open; the regular close-out runs at 2:55 PM CT. In force for this window only: stop 2 cents and take-profit 1 cent (the defaults).
````

After (692 characters):

````text
**Afternoon load window on until 1:03 PM CT**
- 1 share a trade on any new print, a limit buy at the price seen plus 1 cent, cancelled if not filled in 5 seconds, take-profit 1 cent up and stop 2 cents down from the limit price
- At most 75 dollars a position and up to 150 orders a minute (your ruling, this window only)
- The live list is now 12 cheap names (posted in trading)
- Resumed: the second mid-day pause is over.
- At 1:03 PM CT entries pause and a close-out sells to flat; trading does not resume on its own after it
- The loss stop counts from the open; the regular close-out runs at 2:55 PM CT
- In force for this window only: stop 2 cents and take-profit 1 cent (the defaults)
````

## The window's list (`trading`)

Before (551 characters):

````text
Live list switched to 12 cheap, heavily traded names for the afternoon load window. The window starts only after I check again that the account is flat and paused; a `stop`, `flatten` or `go` before then cancels it, and these names stay live under today's normal limits:
1. Antero Example Inc (ANT)
2. Marvell Technology (MRVL)
3. Robinhood Markets (HOOD)
4. Flex (FLEX)
5. Moderna (MRNA)
6. Intel (INTC)
7. Twilio (TWLO)
8. Sandisk (SNDK)
9. Bloom Energy (BE)
10. KLA (KLAC)
11. Micron Technology (MU)
12. Rivian Automotive (RIVN)
Paper trading only.
````

After (383 characters):

````text
**Afternoon load window list (cheap, heavily traded): 12 names**
ANT  MRVL  HOOD  FLEX  MRNA  INTC  TWLO  SNDK  BE  KLAC
MU  RIVN
- The window starts only after I check again that the account is flat and paused
- A `stop`, `flatten` or `go` before then cancels it, and these names stay live under today's normal limits
`help list` explains the rule and the skips.
Paper trading only.
````

## After the window (`commands`)

Before (228 characters):

````text
Afternoon load window over: entries paused and the account is flat. Trading does not resume on its own. `go` resumes a normal afternoon until 2:00 PM CT (the last entry). The regular close-out and the daily summary run as usual.
````

After (242 characters):

````text
**Afternoon load window over**
- Entries paused and the account is flat
- Trading does not resume on its own
- Next: `go` resumes a normal afternoon until 2:00 PM CT (the last entry).
- The regular close-out and the daily summary run as usual
````

## The list from the 8:15 screen (days without the after-open list) (`trading`)

Before (304 characters):

````text
Today's live list (12):
1. Antero Example Inc (ANT)
2. Marvell Technology (MRVL)
3. Robinhood Markets (HOOD)
4. Flex (FLEX)
5. Moderna (MRNA)
6. Intel (INTC)
7. Twilio (TWLO)
8. Sandisk (SNDK)
9. Bloom Energy (BE)
10. KLA (KLAC)
11. Micron Technology (MU)
12. Rivian Automotive (RIVN)
Paper trading only.
````

After (156 characters):

````text
**Today's list: 12 names**
ANT  MRVL  HOOD  FLEX  MRNA  INTC  TWLO  SNDK  BE  KLAC
MU  RIVN
`help list` explains the rule and the skips.
Paper trading only.
````

## 5-minute trading post (`trading`)

Before (110 characters):

````text
9:05:48 AM CT to 9:10:48 AM CT: 14 entries sent, 11 filled, 2 unfilled and cancelled, 6 take-profits, 3 stops.
````

After (164 characters):

````text
**9:05:48 AM CT to 9:10:48 AM CT**
- 14 entries sent: 10 filled, 2 unfilled and cancelled, 2 still working
- Sent earlier: 1 filled
- Exits: 6 take-profits, 3 stops
````

## Daily summary (`trading`)

Before (1717 characters):

````text
**Daily summary for 2026-11-02**
Limits: largest position 250 dollars, daily loss stop 500 dollars, at most 100 orders a minute (no daily total), borrowing cap 1
Trades: 24 entry orders sent (24 filled), 24 sells filled. Closed trades: 16 won, 8 lost, 0 broke even.
- ANT: bought 6, sold 6, -3.00
- FLEX: bought 6, sold 6, -3.00
- TWLO: bought 6, sold 6, -3.00
- KLAC: bought 6, sold 6, -3.00
- MRVL: bought 6, sold 6, +1.80
- HOOD: bought 6, sold 6, +1.80
- MRNA: bought 6, sold 6, +1.80
- INTC: bought 6, sold 6, +1.80
- ...and 4 more symbols
Profit or loss: +2.40 from closed trades; account equity 15295.33 to 15290.10 (-5.23)
Speed (decision to Alpaca accepting the order, 24 orders): typical 92 ms, 95th percentile 102 ms, slowest 103 ms
Estimated regulatory fees for the day (Alpaca charges them on this paper account too, posted that evening): 0.09 dollars (SEC 0.08, FINRA TAF 0.00 [paused by FINRA until 2027-01-01], CAT 0.01). Running total 1.42 dollars
Borrowing used: peak exposure 2480 dollars, 0.16 times equity (approved cap 1)
Fresh stops after a partial take-profit: 2 placed (5 shares); no remainder sold at market at that step. Capped entries partly filled at the 5-second limit and kept with a fresh stop or exit pair: none.
Alpaca requests: about 12 in the minute before this summary; lowest budget seen 131 of 200; busiest minute 9 orders; held back by the governor 0 times; rate-limit answers from Alpaca 0
Refused entries: 300 (already holding or entry working: 212; paused for the mid-day cycle: 88)
Mid-day cycle: paused at 10:30 AM CT, resumed at 10:45 AM CT (by `go`).
Stop flag: off. End of day: flat.
Paper trading only. Research input for a human decision, never an instruction to act.
````

After (1398 characters):

````text
**Daily summary for 2026-11-02**
- Limits: position $250, loss stop $500, 100 orders a minute, borrowing cap 1 (no borrowing)
- 24 entries sent (24 filled), 24 sells filled
- Closed trades: 16 won, 8 lost, 0 broke even
- Profit or loss: +2.40 from closed trades
- Account equity: 15,295.33 to 15,290.10 (-5.23)
- Largest results: ANT -3.00  FLEX -3.00  TWLO -3.00  KLAC -3.00  MRVL +1.80  HOOD +1.80  MRNA +1.80  INTC +1.80  and 4 more symbols
- Speed: typical 92 ms, 95th percentile 102 ms, slowest 103 ms (24 orders)
- Fees (estimate): 0.09 dollars (SEC 0.08, FINRA TAF 0.00 [paused by FINRA until 2027-01-01], CAT 0.01). Running total 1.42 dollars
- Borrowing: peak exposure 2480 dollars, 0.16 times equity (approved cap 1)
- Fresh stops after a partial take-profit: 2 placed (5 shares); no remainder sold at market at that step.
- Capped entries partly filled at the 5-second limit and kept with a fresh stop or exit pair: none.
- Alpaca requests: about 12 in the minute before this summary, lowest budget 131 of 200, busiest minute 9 orders, held back 0 · 429s: 0
- Refused entries: 300 (already holding or entry working: 212; paused for the mid-day cycle: 88)
- Mid-day cycle: paused at 10:30 AM CT, resumed at 10:45 AM CT (by `go`).
- Stop flag: off. End of day: flat.
`help summary` explains the figures.
Paper trading only. Research input for a human decision, never an instruction to act.
````

## Reply to `help` (`commands`)

Before (1983 characters):

````text
**Commands** (only you, only here)
`status` what the stack is doing
`stop` no new entries, unfilled ones cancelled; positions keep their stops to the close-out, unless the daily loss stop fired
`resume` clears the stop (approved limits are still needed)
`flatten` stop, then sell everything now
`limits` today's limits
`approve` or `approve cap` accept the next trading day's limits; `position 1500`, `loss 150`, `trades 20`, `cap 2` change one (`trades` is orders a minute, 1 to 100, or up to 150 on a load day: send `load on` first, or in the same message). Until the `Armed` message 5 minutes before the open you can change any limit; after it only tighten (lower) a limit, until the evening post.
`go` end a mid-day pause (at 10:30 AM CT and 12:30 PM CT) once its close-out is flat. `hold` no automatic resume after a deploy in the current or next pause (that resume ends at 1:30 PM CT, or the last entry if earlier).
`pair on`/`pair off` exit pairs, `trail on uncapped`/`trail off`, `capped on`/`capped off` entries, `r1 on`/`r1 off`: one day.
`bracket stop 1% take 2%`/`bracket default` exits, before `Armed`.
`load on` / `load off` make the next trading day a load day or a normal day; `load on` until the morning screen, 15 minutes before the open (8:15 AM CT); after `Armed` only `load off`.
Several commands: one per line.
`load afternoon` while flat, during a mid-day pause or after `stop` or `flatten`, which it clears, before 1:30 PM CT (or the last entry, if earlier): a load window of at most 30 minutes (1 share churn, 75 dollars a position, up to 150 orders a minute even above today's approved limit), then entries pause and a close-out sells to flat. `load afternoon stop 5 take 3`: that window only (stop 2 to 10 cents, take 1 to 10; default 2, 1). On a normal morning the cheap-symbol screen runs first (a few minutes; `stop`, `flatten` or `go` meanwhile cancels it: after `stop` or `flatten` send `load afternoon` again, after a `go` first `stop` or `flatten`).
````

After (1061 characters):

````text
**Commands** (only you, only here)
`status` what the stack is doing
`stop` no new entries, unfilled ones cancelled; positions keep their stops to the close-out, unless the daily loss stop fired
`resume` clears the stop (approved limits are still needed)
`flatten` stop, then sell everything now
`limits` today's limits
`approve` or `approve cap` accept the next trading day's limits; `position 1500`, `loss 150`, `trades 20`, `cap 2` change one
`go` end a mid-day pause (at 10:30 AM CT and 12:30 PM CT) once its close-out is flat; `hold` no automatic resume after a deploy
`pair on`/`pair off` exit pairs, `trail on uncapped`/`trail off`, `capped on`/`capped off` entries, `r1 on`/`r1 off`: one day
`bracket stop 1% take 2%`/`bracket default` exits, before `Armed`
`load on`/`load off` make the next trading day a load day or a normal day
`load afternoon` a load window of at most 30 minutes (`help afternoon`)
Several commands: one per line.
`help <topic>` explains one: approve, limits, pause, list, summary, load, afternoon, bracket, pair, capped, trail, r1.
````

## Not changed

Every alert and refusal, the approval reply, `status`, the replies to `stop`, `flatten`, `resume`, `go` and `hold`, and the one-line "close-out done" posts.
