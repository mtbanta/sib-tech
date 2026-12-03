# Proposal: a wider universe for stack C (cyrus), 2026-12-03

Michael's request (2026-12-03, about 10:05 AM CT, item 4), word for word: "A wider universe: how a wide daily screen (all NYSE and Nasdaq stocks) feeds the live list within the free feed's 30-symbol limit; how the list could rotate during the day; what changes when we move to full market data later (a configuration change, as built); request and data costs. A design, not a build."

This is a design only. No code, no commit, no deploy, no database write. Facts are labelled: **measured** (seen on this stack's paper account or machine), **documented** (Alpaca's or Nasdaq Trader's own pages, with the address and the date read), **by reading** (what the code says, not yet seen to happen) or **guess** (with what would measure it).

Terms used: IEX is the Investors Exchange, the one exchange the free feed carries. SIP (securities information processor) is the full consolidated feed of every United States exchange. A websocket is the one always-open connection over which Alpaca pushes live prices. REST (representational state transfer) requests are ordinary one-off web requests (bars, snapshots, quotes). A snapshot is Alpaca's one-request summary of a symbol (latest trade, latest quote, latest minute bar, today's daily bar, yesterday's daily bar). A print is one reported trade. An API (application programming interface) is Alpaca's set of web addresses the worker calls; the trading API places and reads orders, the market data API serves prices. CPU (central processing unit) is the machine's processor. A 429 is Alpaca's "too many requests" refusal.

## 1. In short

- **The universe is already wide.** Every morning at 8:15 AM Central the screen reads all Nasdaq-listed and NYSE (New York Stock Exchange) listed common stocks (5,154 names on 2026-10-30, measured), filters them, ranks them and keeps the top 20 (30 on a load day). What is narrow is only the live list the price stream carries.
- **A normal day uses 20 of the free stream's 30 slots.** The 10 free slots are the cheapest room there is: they can warm up replacement names before they are needed, or keep a name streaming while a position in it is still open.
- **Protection does not depend on the price stream (by reading).** Every resting stop, take-profit, missing-exit check, stuck retry and close-out works from Alpaca's order records and the live order updates, not from prices. What the price stream feeds is new signals, the trailing stop's raises, and two logging measures. So, by reading, a name leaving the list would not leave a position unprotected, but it would stop the trailing stop from raising it.
- **Rotation is new ground.** Today the list only ever changes while the account is flat and paused (the afternoon load window). The code has no path that changes the list while the stack's own positions are open (the only held names off the list are positions carried over from an earlier day, which are sold at once), and the current switch code resets every name's warm-up, not only the new names'.
- **Moving to SIP is not just a configuration change.** `ALPACA_DATA_FEED=sip` changes the stream address and lifts the 30 cap, but the list sizes (20 and 30) are fixed in code, the strategy's 12-print window would span far less time, and the CPU load is unmeasured. It also crosses two hard stops: a paid data plan (Algo Trader Plus, 99 dollars a month, documented) and, by Michael's ruling of 2026-10-30, a live account. This proposal describes it and does not recommend it.
- **Request costs are small.** Today's screen is about 13 market data requests (arithmetic) plus 20 to 45 trading requests for the tradable check. An intraday re-rank by snapshots every 15 minutes would add a few hundred market data requests a day against a documented 200 a minute, in a bucket separate from the trading one (documented by an Alpaca forum reply; never measured by this stack).
- **Recommendation:** in this order, each behind a switch and off by default: (1) measure first (logging only); (2) store a ranked bench of spare names at 8:15; (3) a mid-day re-screen at the 10:30 pause while flat, reusing the proven afternoon switch path; (4) only after that, swaps during the session of names that are idle (no position, no working order), with the leaving name kept streaming in a spare slot until flat. SIP waits for Michael's decision on the hard stops.

## 2. What is built today

**The universe** (`universe.ts`, `fetchUniverseWithNames`). Two free files from Nasdaq Trader, `nasdaqlisted.txt` and `otherlisted.txt`, fetched with a 30 second limit each. `parseNasdaqListed` keeps plain tickers of one to five letters that are not test issues, not ETFs (exchange traded funds) and not warrants, rights, units, preferreds or notes by name; `parseOtherListed` does the same for exchange code N (NYSE) only. If fewer than 2,000 names survive, the screen refuses to run. Measured size: 5,154 names on 2026-10-30 (build C log, piece 5). Nasdaq Trader documents that the files are "updated periodically through-out each day" (source 7).

**The screen** (`screen.ts`, `screenWithSkips` and `screenLiveList`, called by `buildLiveList` in `main.ts`):
- Daily bars for the whole universe for the last 12 calendar days, ending 16 minutes ago, from the consolidated history (`AlpacaData.dailyBars`, feed `sip` for history even on the free plan, because history older than 15 minutes is free).
- Normal day (`DEFAULT_SCREEN`): last close 10 to 500 dollars, average daily dollar volume at least 100 million, at least 4 sessions; ranked by the last session's volume against the earlier sessions' average (unusual activity); list size 20.
- Load day (`LOAD_SCREEN` in `load-mode.ts`): 5 to 35 dollars, at least 25 million dollars a day, ranked by average shares traded; list size 30.
- The day's price ceiling (Michael's request of 2026-12-02): a name whose last close is above the decided largest position is skipped and the list filled in rank order.
- The tradable check (`pickTradable`): the top names plus 15 spares (`TRADABLE_SPARE`) are asked one by one whether Alpaca will trade them (`AlpacaTrading.assetTradable`, one trading API request each) until the list is full.
- `liveListSize` cuts the list to 30 when the feed is `iex` (`IEX_STREAM_CAP`); with `sip` it leaves the requested size alone.

**When it runs** (`worker.ts`). `screenPhase` runs once at 8:15 AM Central (`SCREEN_MINUTES_BEFORE_OPEN`, 15 minutes before the open), stores the list in the day record (`liveList`) and the names, and posts the list. The price stream starts at "Armed", 5 minutes before the open, from the stored list (`startStream`), and after a restart during the session it starts again from the stored list once the start-up checks have passed. The regular close-out stops the stream (`closeoutPhase` calls `endStream`); the mid-day close-out does not.

**The one in-session list change built today:** `load afternoon` on a normal day (`afternoonLoadList`). It runs the cheap-name screen while the account is flat and the mid-day pause is on, writes the new list to the day record, checks again that the pause and stop still allow it, then replaces the strategy (`makeStrategy`, a new `BusyPlaceholder`) and calls `TradeStream.setSymbols`, which unsubscribes the names that left and subscribes the new list on the same connection. On any failure it writes the old list back.

**The price stream** (`stream.ts`, `TradeStream`): one websocket to `wss://stream.data.alpaca.markets/v2/<feed>`, trades only. It refuses more than 30 names on `iex`. Reconnects back off 2, 4, 8, 16, then 30 seconds.

**What depends on the price stream** (by reading):
- `BusyPlaceholder.onTrade` (`strategy.ts`): keeps the last 12 prices per name (`WINDOW`); a normal-day signal needs a full window of 12, an uptick, a price at or above the window's average, and 15 seconds since that name's last signal. A load window signals on any new print after 1 second.
- The trailing stop (`trail.ts`, `onTrade`): a raise needs the last two prints of that name, each at most 10 seconds old (`TRAIL_TRADE_MAX_AGE_MS`). No prints, no raise; the stop already resting at Alpaca stays where it is.
- `stopGap.onPrint` (the gap measure after a sale, logging only) and the shadow loss estimate (`shadowLedger.estimate`, shadow only; it falls back to the fill price for a name without prints).

**Positions in a name that is not on the live list today** (by reading): the only such case built is a position carried over from an earlier day. `scanForCarried` in `worker.ts` finds held names the worker did not enter today, alerts Michael, refuses entries until flat and sells them through the carried-position sale; none of that reads the price stream. The stack's own entries are always in names on the list, since only the strategy's signals reach the gate.

**What does not depend on it** (by reading): the order gate (it only acts on signals the strategy produces and does not check the list); the missing-exit check, stuck retries and fresh stops (`risk.ts`; its `streamLive` is the live **order** updates, and a fresh stop's price comes from the bracket's stored stop); the close-outs and every sale (`sells.ts`, `closeout.ts`); the moved take-profit, which reads its quote with one snapshot request (`AlpacaData.latestQuotes`), not from the stream; the daily loss stop (account reads).

**What it costs now:**
- Nasdaq Trader: 2 file downloads a screen (not Alpaca).
- Market data: about 13 daily-bar requests a screen. Arithmetic, not measured: 5,154 names in chunks of 400 is 13 chunks, and 400 names times about 8 sessions is about 3,200 bars, under the 10,000 bars a page counted across all symbols (source 9), so one page each. One measured screen took 4,544 ms (a load morning, `screen_done`).
- Trading API: 20 to 45 tradable checks a screen (more when names are dropped), at 8:15, before the session.
- Snapshots: one request each time a whole-account sale moves take-profits (a few a day).
- On a day with `load afternoon`, the screen and its checks run a second time at the pause.

## 3. Feeding the live list from the wide screen within 30 symbols

The wide screen already does the hard part. The question is what happens to names 21 and below, and whether the ranking can be refreshed during the day.

**Option A: a ranked bench of spares (stored, no swaps).** At 8:15 the screen keeps the list (20) plus a bench of the next names in rank order, for example 20 more, all tradable-checked at the same time. Stored in the day record next to `liveList`, shown in `status`. On its own it changes no trading; it is the source every later option draws from.
- Needs: `screenLiveList` to return the bench (it already ranks `size + TRADABLE_SPARE`); a day-record field; up to 20 more tradable checks at 8:15.
- Cost: about 20 more trading requests before the open. Nothing during the session.

**Option B: a two-stage screen with an intraday re-rank from snapshots.** Stage 1 stays the 8:15 daily screen, but keeps every name that passes the price and liquidity filters (the "eligible set"), not only the top 20. Stage 2, during the session, re-ranks the eligible set from snapshots: today's volume so far against the same time on earlier days, the minute bar's activity, or the spread from the latest quote.
- Needs: a multi-symbol snapshot read in chunks; a re-rank rule; a decision on which feed's volume to rank by. On the free plan an `iex` snapshot carries IEX's own volume only, which Alpaca documents as about 2.5 percent of the market (source 4); `delayed_sip` (consolidated, 15 minutes late) is listed as a snapshot feed (source 5), but whether the free plan may use it is not documented on the pages read: one request would measure it.
- Not the daily bars: run during the session, `dailyBars` may return today's partial bar (guess; one request would show it), which would make the unusual-volume rank meaningless at mid-day. An intraday rank must say exactly which bar it compares.
- Cost: the eligible set's size is not stored anywhere today. Guess: a few hundred names pass the normal filters (100 million dollars a day is strict). At an assumed 100 to 200 names per snapshot request (Alpaca documents no maximum; the address length is the practical limit; measure by trying), that is 2 to 8 requests a re-rank.

**Option C: replace names that go quiet or are refused.** A name on the list that prints nothing on IEX for, say, 10 minutes, or that Alpaca refuses repeatedly (for example "not tradable" or a halt), is replaced by the next bench name.
- Needs: Option A's bench; a per-name count of prints and of refusals by reason (the gate already logs refusals; prints per name are not counted today); the rotation rules in section 4.
- Cost: one tradable check per replacement if the bench was not checked at 8:15; nothing else.

**Option D: warm spares in the free slots (normal days only).** Subscribe the top bench names in the 10 slots a normal day leaves unused, but do not let the strategy signal on them. Their 12-print windows fill in the background, so a swap is instant. Load days use all 30 slots and have no room.
- Needs: the strategy to keep windows for names it does not trade (today its watch set is fixed when it is built).
- Cost: no requests; a few more prints a second on the machine (IEX, small).

**Option E: the wildcard.** Alpaca documents subscribing to every symbol with `*` (source 3). On the free plan's 30-symbol limit this would be refused (error 405 expected, guess), and on SIP it would carry the whole market's prints to one small machine. Not proposed.

## 4. Rotating the list during the day

**When a swap is safe.** Because protection works from orders, not prices (section 2), dropping a held name from the stream would not, by reading, strand a position without its stop. It does have real costs: the trailing stop stops raising that position, the gap measure and the shadow estimate lose it, and if a fresh entry was already queued for it the gate still decides it on the old price (it refuses signals older than its queue limit). So the proposed rule is:
- A name may leave only when it is **idle**: no position in the broker view, no working order in the order index (entry, take-profit, stop, exit pair, raised stop, fresh stop). The same checks the gate and the sync already read.
- A name chosen to leave that is not idle becomes **draining**: the strategy stops proposing entries for it at once, but it keeps its stream slot until it is flat, then leaves. On a normal day the drain uses one of the 10 free slots; if none is free, the swap waits.
- Load days: no swaps during the load window (all 30 slots are used and the churn depends on them). The mid-day pause is the natural point, as `load afternoon` already does.

**The safest first step: a mid-day re-screen at the pause.** At 10:30 the mid-day close-out already takes the account flat and pauses entries. A re-screen there swaps the list with no position open, through the same steps `afternoonLoadList` uses today (check flat and paused, write the list, check again, switch, write the old list back on any failure). It is the one case already proven in production. It does not need draining at all.

**How often, after that.** Proposed limits, to be tuned from the measurements: a re-rank at most every 15 minutes; at most 3 swaps a re-rank; a name that left may not return for 30 minutes; no swaps from 5 minutes before the mid-day pause until it ends, after the last entry (2:00 PM on a full day), or while any close-out, `flatten` or the loss stop is running; none while Michael's `stop` or `hold` is on.

**Warm-up.** A new name cannot signal until 12 prints have arrived (`WINDOW`). How long that takes on IEX for these names is **not measured**: the only print data on file is an evenly spaced sample (6,265 prints for 20 names in an hour, `test/fixtures/iex-2026-11-02-sample.json`), not a rate. Guess: seconds to a minute for names trading 100 million dollars a day. To measure: log the time from subscribe to the twelfth print for each name, for a few days. Two ways to remove the wait: warm it in a free slot first (Option D), or seed its window from its last 12 trades with one market data request per name (the trades history endpoint; free history is 15 minutes old, so the seed would be stale and the first live uptick would compare against old prices, which argues for warming instead).

**A code fact that matters (by reading).** Today's switch builds a whole new strategy (`makeStrategy`), which empties every name's window and cooldown, the names that stay included. A flat pause makes that harmless; during the session it would silence all 20 names for their warm-up. Rotation needs the strategy to add and remove single names and keep the rest.

**Subscribe and unsubscribe on the IEX websocket.** Documented (source 3): one connection per endpoint on most subscriptions (a second gets error 406); a `subscribe` message adds names to the live connection and an `unsubscribe` removes them; after either, Alpaca sends the full current subscription list; a request that would exceed the plan's limit gets error 405 and the subscriptions stay as they were. By reading, `TradeStream.setSymbols` sends the unsubscribe first, then the whole new list, which is the right order, but it never checks Alpaca's confirmed list, and a 405 is only reported as "reconnecting" without closing. A rotation must compare the confirmed list with what it asked for, and on a mismatch put the strategy back to the confirmed list. Whether the unsubscribe frees its slot before the next subscribe is read is a guess; sending them in one message order on one connection makes it very likely, and a 405 test on paper would show it.

**Restarts.** After a restart the stream starts from the stored `liveList` with empty windows. Every swap must write the new list (and any draining names) to the day record before the switch, as the afternoon switch already does, or a restart would drop a draining name.

**Risks.**
- The trailing stop going quiet on a held name that left (avoided by draining).
- Signal gaps while a new name warms up (Option D removes them on normal days).
- A refused or half-applied subscription leaving the strategy and the stream out of step (needs the confirmation check above).
- More Discord noise (one batched line per re-rank, not one per name).
- More trading requests if the bench is checked lazily (about one per swap).
- Every retry (a refused subscribe, a failed snapshot read) needs a limit and a backoff under Michael's standing rule of 2026-11-13.

## 5. Moving to full market data (SIP) later

**What `ALPACA_DATA_FEED=sip` changes as built** (by reading `config.ts`, `alpaca-data.ts`, `stream.ts`, `screen.ts`):
- The stream connects to `/v2/sip` instead of `/v2/iex`, and the 30-name check in `TradeStream` is skipped.
- `liveListSize` stops cutting to 30.
- The moved take-profit's snapshot and the latest-trade read ask for `sip`.
- The screen's daily bars already use `sip` history; no change.

**What it does not change, and so is not a configuration change:**
- **The list sizes.** `DEFAULT_SCREEN.listSize` is 20 and `LOAD_SCREEN.listSize` is 30, fixed in code. With `sip` the list stays 20 and 30; a wider list needs a code change (or a new setting with its own ceiling).
- **The strategy's meaning.** SIP carries every exchange's prints. IEX is about 2.5 percent of market volume (documented, source 4); how many times more prints SIP gives per name is a guess (tens of times). The 12-print window would then cover a fraction of a second on busy names, and a load window's "any new print" rule would likely fire on every name every second (guess), so far more signals would be refused by the trades-a-minute limit and the gate's queue limit.
- **IEX-shaped settings.** The 30-second quote age for the moved take-profit (`MOVE_QUOTE_MAX_AGE_MS`) and its trade-price fallbacks were set because IEX quotes go stale; the load screen ranks by shares because "the most shares traded gives the most prints on the free feed"; the gap measure's summary labels its prints as the free feed's. Each would want a second look.
- **Load on the machine.** Fly runs one `shared-cpu-1x` machine with 512 MB (`fly.toml`). Measured on Wednesday 2026-12-02, a normal day of 20 IEX names: about 1 to 2 percent of one core, event-loop delay at most 89 ms, no throttling (C2 log, `builds/build-c2-log-archive-4.md`, "Wednesday 2026-12-02 mid-day session review", section "6. The Fly machine", and "Wednesday 2026-12-02 end-of-day review", section "10. The Fly machine"). SIP on the same names is unmeasured; Alpaca documents that a slow client whose buffer fills may be disconnected (error 407, source 3). To measure: replay a recorded SIP session through the worker's stream handler on the machine, or a short paid trial (a hard stop, see below).
- **The stream's error handling.** 405 and 407 are not handled by name in `stream.ts` today.

**Alpaca's documented limits by plan** (source 1, read 2026-12-03):

| | Basic (free) | Algo Trader Plus |
| :--- | :--- | :--- |
| Stock websocket symbols | 30 | Unlimited |
| Historical (REST) market data requests | 200 a minute | 10,000 a minute |
| Stock data sources | IEX only | All United States exchanges |
| Latest 15 minutes of history | Restricted | No restriction |
| Price | Free | 99 dollars a month |

Connections: source 3 says the number of connections to one endpoint is set by the subscription, and that many subscriptions, or none, allow only one; the plan table does not give a figure for either plan.

**The hard stops.** Alpaca's plan page says Algo Trader Plus gives all exchanges. Michael's ruling after piece 0 (2026-10-30, CLAUDE.md) records that Alpaca confirmed a paper-only login gets IEX data only, even with Algo Trader Plus, and that full SIP needs a live account. The two differ in substance (whether the paid plan alone gives a paper login SIP), so both are stated. Either way, SIP means a new paid plan, and by the ruling a live account: both are hard stops under the build override. This proposal does not recommend either; it only lists what the code would need first.

## 6. Request and data costs

**Two separate request buckets.**
- Trading API: 200 requests a minute per account (documented, source 6; measured on paper and governed by the stack's governor and shared request budget, `governor.ts`, `request-budget.ts`). The tradable check spends from this bucket.
- Market data REST: 200 a minute on the free plan, 10,000 on Algo Trader Plus (documented, source 1). An Alpaca forum reply (source 8, the poster's name suggests Alpaca staff; the page does not label it) says the trading limit "is independent, and completely separate from, the Market Data APIs" and that a paid data subscription raises only the market data limit. Not measured by this stack: `AlpacaData.get` reads no rate headers and has no handling for a 429 refusal. The websocket does not count against either bucket (documented by omission only; guess).

**Per option, per day (arithmetic from the figures above; the eligible set's size is a guess until measured):**

| Option | Market data requests | Trading requests | Notes |
| :--- | :--- | :--- | :--- |
| Today | about 13 at 8:15 (plus about 13 at the pause on a `load afternoon` day), plus a few snapshots | 20 to 45 at 8:15 | |
| A, bench of 20 | no change | about 20 more at 8:15 | before the open |
| B, re-rank every 15 minutes over 6.5 hours | about 26 re-ranks times 2 to 8 requests, so about 50 to 210 a day, at most 8 in a burst | none, if the eligible set was checked at 8:15 or the bench covers swaps | a burst of 8 against 200 a minute |
| Mid-day re-screen at the pause | about 13 | 20 to 45 | same as `load afternoon` today |
| C, quiet or refused swaps | none | about 1 per swap if checked lazily | |
| D, warm spares | none | none | uses free slots only |

Each is well inside 200 a minute; the trading cost lands before the open or at the pause, when the budget is idle. Guess, not measured.

**Supabase.** One day-record write per list change and one run-log row per re-rank (for example `universe_rerank` with the names in and out). Signals are not stored (`run-log.ts`), so more prints do not add rows; entries are stored in the orders table and stay bounded by the trades-a-minute limit. Guess: a few dozen rows a day.

**Fly.** On IEX, at most 30 names however they rotate, so the measured 1 to 2 percent of one core should hold (guess, since rotation adds little work). The snapshot reads are small. SIP is the unknown (section 5).

**Money.** Everything above is free on IEX. SIP is 99 dollars a month plus, by the ruling, a live account: hard stops.

## 7. Recommendation and a possible build order

Recommended order, each piece behind its own switch, off by default, measured before the next:

1. **U1, measure (logging only).** Per name and per minute: IEX prints, the time from subscribe (or Armed) to the twelfth print, minutes with no print; at 8:15 the size of the eligible set and the next 30 ranked names (`screen_bench` row); the market data rate headers on every data response; one test read each of an `iex` and a `delayed_sip` snapshot for 100 and 200 names, and one mid-day daily-bar read to see whether it includes today's partial bar. Review: group 2.
2. **U2, the stored bench (Option A).** The bench in the day record and in `status`, tradable-checked at 8:15. No trading change. Review: group 1 and group 2 (the screen decides which names can be traded, and its last change, the price ceiling, went through both).
3. **U3, the mid-day re-screen at the pause.** At the 10:30 pause, once flat, re-rank and switch through the same steps as `load afternoon`, with the list written first and put back on any failure. Normal days only at first. Review: group 1 and group 2 (it touches the pause, the list and the strategy).
4. **U4, the stream and strategy groundwork.** Add and remove single names without resetting the others; check Alpaca's confirmed subscription list; handle 405 and 407 by name; store draining names so a restart keeps them. No rotation yet. Review: group 1 and group 2.
5. **U5, swaps during the session (Options C and D).** Idle names only, draining in free slots, the limits in section 4, normal days only. Review: group 1 and group 2, with a paper trial at a mid-day pause first.
6. **Later, only on Michael's decision on the hard stops: SIP readiness.** The list size as a setting with its own ceiling, the IEX-shaped settings reviewed, a CPU measurement on the machine.

Under the standing rule of 2026-11-03, none of U2 to U5 is built until Michael approves it, since each changes which names the gate can be asked to trade.

**Questions for Michael.**
1. Is the first goal more names over the day (rotation) or a better-chosen 20 at the open (a better rank)? The first needs U4 and U5; the second needs only U1 to U3.
2. For the mid-day re-screen: the same unusual-volume rank (on today's partial data), or a different rank for the afternoon?
3. Swaps on normal days only, or also load days at the pause (as `load afternoon` already does)?
4. The bench size (20 proposed) and the swap limits (every 15 minutes, 3 a re-rank, 30 minutes before a name may return).

## 8. What is measured and what is not

**Measured (this stack):** the universe's size (5,154 names on 2026-10-30); one screen's time (4,544 ms, a load morning); the trading API's 200 a minute on paper; the machine's CPU on 20 IEX names (about 1 to 2 percent of one core, no throttling); the moved take-profit's snapshot time for 20 names (54 to 82 ms, 316 ms on the first call, 2026-11-19).

**Documented, not measured here:** the 30-symbol free stream and the unlimited paid one; 200 and 10,000 market data requests a minute; the one-connection rule and the 405, 406 and 407 errors; subscribe and unsubscribe on a live connection; IEX at about 2.5 percent of market volume; the snapshot feeds including `delayed_sip`; 10,000 bars a page counted across all symbols (source 9); the market data bucket being separate from the trading one (a forum reply).

**By reading only:** that protection, close-outs, the carried-position sale and the moved take-profit do not need the price stream; that the trailing stop needs two recent prints; that today's switch resets every name's window; that `setSymbols` does not check Alpaca's confirmation; that a restart streams the stored list only.

**Not measured, with what would measure it:** how many names pass the filters (log it at 8:15); IEX print rates and warm-up time (log prints per name); whether the free plan may read `delayed_sip` snapshots and how many symbols a snapshot request takes (one test request each); whether a mid-day daily-bar read includes today's partial bar (one request); the market data bucket's real use (read its rate headers); SIP's load on the machine (a replay or a trial, the latter a hard stop); one of the stack's own held names leaving the list mid-session (no code path does this today; a paper trial would show it).

## Sources (all read 2026-12-03)

1. Alpaca, About Market Data API (plans table): https://docs.alpaca.markets/docs/about-market-data-api
2. Alpaca, Real-time stock pricing data (stream addresses): https://docs.alpaca.markets/docs/real-time-stock-pricing-data
3. Alpaca, Streaming market data (connections, subscribe and unsubscribe, error codes, wildcard, slow clients): https://docs.alpaca.markets/docs/streaming-market-data
4. Alpaca, Historical stock data (feeds; IEX about 2.5 percent of volume): https://docs.alpaca.markets/docs/historical-stock-data-1
5. Alpaca, API reference, stock snapshots (feeds including `delayed_sip`; snapshot contents): https://docs.alpaca.markets/reference/stocksnapshots-1
6. Alpaca support, usage limit of API calls (200 a minute per account): https://alpaca.markets/support/usage-limit-api-calls
7. Nasdaq Trader, symbol directory definitions (file fields, updated through the day): https://www.nasdaqtrader.com/trader.aspx?id=symboldirdefs
8. Alpaca forum, "429 Rate Limit Exceeded when creating orders" (reply of 2024-05-02 on separate buckets): https://forum.alpaca.markets/t/429-rate-limit-exceeded-when-creating-orders/14120
9. Alpaca, API reference, stock bars (10,000 a page across all symbols; feeds): https://docs.alpaca.markets/reference/stockbars

Paper only. Research input for a human decision, never an instruction to act.
