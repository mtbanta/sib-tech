# Proposal: run the screen after the open and build the live list from it, stack C (cyrus), 2026-12-11

Michael's request (Friday 2026-12-11, evening, item 3), word for word:

"3. Read-only design proposal, no code: run the screen after the open and build the live list from it. Requirements:
- A setting for when the live list is sent: track names and prices from the open, then build and send the list at a set time. Say what range of times makes sense and what each costs in trading time; first entries are 8:40 today.
- A setting for the live list's size (for example 15, 30 or 50 names). On paper the free IEX stream allows 30 symbols: say how sizes over 30 would work on paper (polling, several streams, or not at all) and what changes with full market data live.
- The price ceiling, checked against live prices (MOD's case).
- The effect on the 10:30 and 12:30 re-screens and on load days; request and data budget; how the settings are changed (deploy-time or a Discord command, and until when).
- A paper test plan.
Options with costs; I decide."

This is a design only. No code, no commit of code, no deploy, no database write, no network call was made to write it. Every claim about Alpaca, IEX or data limits is labelled **measured** (seen on this stack's paper account, with where it is recorded) or **guess** (with what would measure it). A guess that Alpaca documents says so, with the source the earlier proposal read on 2026-12-03 (`builds/c2-proposal-2026-12-03-wider-universe.md`, "Sources"); documented is still not measured here. Claims about what the code does are "by reading".

**Where this sits.** Michael's decision of 2026-11-17: after that release the stack is frozen except for bug fixes and what the day's paper tests show is needed; the next phase is the trading strategy. This proposal belongs to that phase. Any build from it is money-touching (it changes which names are traded and when, and the price ceiling decides entries), so under the standing rule of 2026-11-03 nothing here is built until Michael approves it, and each piece goes through a group 1 review (money code), with group 2 for the Discord wording, at least three rounds.

## 1. In plain words

Terms used. **IEX** is the Investors Exchange, the one exchange the free data feed carries. **SIP** (securities information processor) is the full consolidated feed of every United States exchange. **REST** requests are ordinary one-off web requests (bars, snapshots). A **snapshot** is Alpaca's one-request summary of a stock (latest trade, latest quote, today's bar so far, yesterday's bar). A **print** is one reported trade. **API** (application programming interface) means Alpaca's web addresses: the trading API places and reads orders, the market data API serves prices. **CT** is Central time. **The bench** is a ranked list of spare names kept behind the live list. A **websocket** is a single always-open connection over which Alpaca pushes each trade as it happens (the price stream). Alpaca's error numbers used below: **403** means "forbidden" (the request is not allowed, for example data too recent for the free plan); **406** on the stream means "connection limit exceeded" (a second connection refused); **429** means "too many requests" (a rate limit was hit).

- **Today** the screen runs at 8:15 AM CT, before the market opens, on yesterday's daily bars. It ranks names by yesterday's unusual volume, keeps 25 (a setting, `LIVE_LIST_SIZE`), posts the list to Discord, and the price stream starts at 8:25 ("Armed"). First entries are at 8:40.
- **What goes wrong.** The screen judges price by yesterday's close. On Wednesday 2026-12-09 MOD closed the day before at 204.57 dollars, gapped up about 24 percent overnight, and traded at 251.00 to 253.25 in the regular session (251.52 to 253.25 from 8:30 to 10:30), above the 250 dollar largest position. It sat on the list all morning, could never be bought, and drew 211 refusals until the 10:30 re-screen dropped it (measured; the C2 log, "Investigation 2: MOD above the cap").
- **The big limit on paper.** After the open, the free plan sees consolidated (SIP) prices only about 15 minutes late. What is measured is narrower: the code asks for data ending 16 minutes ago and that works every day, and one request whose end time was in the future, inside the recent window, was refused with a 403 (Alpaca's "forbidden" answer; same investigation). No past end time inside the 15-minute window has been tried, so the exact 15-minute window is a guess (documented by Alpaca's plan page; a read at an end time 14 minutes back would measure it). The only live data after the open is IEX, a small slice of all trading (guess: Alpaca documents about 2.5 percent of volume). So a list built at 8:35 can see live prices but very little about how actively a name is trading today.
- **The fork.** If the list is sent after 8:40, either entries wait for it (lost trading time) or entries start on the 8:15 list and names are swapped while positions are open. The second is new, unproven ground (no code path for it today). This proposal recommends against it.
- **My recommendation** (Michael decides): keep the 8:15 screen as a ranked bench, tradable-checked before the open; stream the top of it from Armed as today; at a set time after the open (default 8:35, range 8:33 to 9:15) build the final list from the bench using live prices for the ceiling, swap only while still flat, behind a new hold the gate honours until the list is written (new group 1 code, since today's switch checks need a mid-day pause), and post it. First entries stay 8:40 unless the list time is later. Keep the list size at 30 or less on paper. Measure first, for a few days, in a logging-only form, before anything changes which names are traded.

## 2. How it works today (by reading, with measurements where marked)

- **The screen** (`screen.ts`: `screenWithSkips`, `screenLiveList`; called by `buildLiveList` in `main.ts`). It downloads the universe (all Nasdaq and NYSE common stocks, `fetchUniverseWithNames` in `universe.ts`), reads 12 days of daily bars ending 16 minutes ago from the consolidated history (`AlpacaData.dailyBars` in `alpaca-data.ts`, feed `sip`), keeps names priced 10 to 500 dollars with at least 100 million dollars a day traded (`DEFAULT_SCREEN`), ranks them by the last session's volume against the earlier sessions' average, skips names whose last close is above the price ceiling, and asks Alpaca whether each name is tradable (`pickTradable`, one trading API request per name, up to the list size plus 15 spares, `TRADABLE_SPARE`).
- **The price ceiling** (`priceCeilingFor` in `screen.ts`, `screenOptions` in `worker.ts`): the day's decided largest position. Undecided at screen time means no ceiling (Michael accepted that parked case: "a limit decided after the 8:15 screen leaves that day's list unfiltered", the C2 log, "Michael's decisions and handoff request (2026-12-02, about 9:05 PM CT), saved verbatim").
- **When** (`worker.ts`, the pass): `screenPhase` runs once at `SCREEN_MINUTES_BEFORE_OPEN` (15, so 8:15 AM CT, in `load-mode.ts`), writes `liveList` to the day record, stores the names and posts "Today's live list (N)" to Discord `trading`. Arming is at 5 minutes before the open; the price stream starts then from the stored list (`startStream`), only if the list is not empty.
- **The stream** (`TradeStream` in `stream.ts`): one websocket (a single always-open connection over which Alpaca pushes each trade as it happens), trades only. It refuses more than 30 names on IEX (`IEX_STREAM_CAP`). `setSymbols` changes the list on the same connection.
- **The size** (`LIVE_LIST_SIZE` in `config.ts`, default 25, 1 to 30, fixed at deploy time); `liveListSize` in `screen.ts` cuts to 30 on IEX. Load days use `LOAD_SCREEN` (30 names, 5 to 35 dollars, ranked by shares traded).
- **First entries** (`first-entry.ts`, `firstEntryMinutes`): `FIRST_ENTRY_MINUTES_AFTER_OPEN`, default 10 (8:40 AM CT), deploy-time; load days keep the gate's 5 minute floor and their load window starts at 8:45 (`LOAD_WINDOW_START_MIN`).
- **The strategy** (`BusyPlaceholder` in `strategy.ts`) needs 12 prints of a name (`WINDOW`) before that name can signal. A list switch builds a new strategy (`makeStrategy` in `worker.ts`), which empties every name's 12 prints, the names that stay included.
- **The re-screens** (`rescreen.ts`; `rescreenStep` and `rescreenPhase` in `worker.ts`): at each mid-day pause, once flat, the same `buildLiveList` runs again and the list is switched while flat and paused. Normal days only. Measured: the 10:30 re-screen on 2026-12-09 read today's partial daily bar (`newestBarDate` 2026-12-09) and its skip prices matched the 15-minute closes of that moment (MOD 252.28 at 10:30, 251.995 at 12:30), so a mid-day read of daily bars carries a nearly current, 15-minute-old price (the skip prices: the C2 log, "Investigation 2: MOD above the cap"; the `newestBarDate` of the `rescreen_done` rows: "Wednesday 2026-12-09 mid-day session review (f54bda9, inferred v61; normal day; capped entries on at 0.2%; exit pairs on; trail on, uncapped; bracket stop 1%, take-profit 2%; R1 OFF)" and the end-of-day review of that day). This upgrades a guess in the 2026-12-03 wider-universe proposal to a measurement.
- **The afternoon load window** (`afternoonLoadList` in `worker.ts`): already a screen after the open, at the pause, through the same switch-while-flat steps.
- **The gate** (`gate.ts`, `limits.ts` `checkEntry`): sizes each entry as the whole shares that fit in the largest position at the entry's price (the capped limit price when capped entries are on, else the signal price), and refuses "position limit smaller than one share" when not even one fits. Measured on 2026-12-09: those refusals send no order and take no trades-a-minute slot.

**Measured timings:** the 8:15 screen took 4.1 s on 2026-12-09; re-screens took 8.7 s and 9.3 s (2026-12-09), 9.8 s and 7.5 s (2026-12-11) (the C2 log, "Investigation 2: MOD above the cap", and "Friday 2026-12-11 session 2 and second mid-day close-out review"; "the C2 log" means the log and all its archives, which were split again while this was written). Entry rate: on 2026-12-09 the 24 names other than MOD sent 124 entries from 8:40 to 10:30, 124 / 110 = 1.127 a minute (same investigation). Every lost-entry figure below is minutes times 1.127, rounded. One day only; the rate right after the open may differ (guess; the stored entries by minute would measure it).

## 3. What paper can see after the open

| Data | Delay | Covers | Label |
| :--- | :--- | :--- | :--- |
| SIP daily bars (the only bars the code reads) | 16 minutes (the code's rule) | all exchanges | measured that the 16-minute rule works (the screen reads them daily); one request with a future end time inside the recent window got a 403 on 2026-12-09; no past end time inside the window tried |
| SIP minute bars of today's session | first readable at about 8:47 (8:30 bar plus 16 minutes), growing one a minute | all exchanges | guess for today's minute bars (daily bars on the 16-minute rule are measured); one read during a session at about 8:50 (in step 1's shadow mode) would measure it |
| IEX snapshot (latest trade, latest quote, today's IEX bar so far) | live | IEX only | measured for 20 names in one request, 54 to 82 ms (2026-11-19; the comment on `latestQuotes` in `alpaca-data.ts`, and the C2 log, "Michael's request of 2026-11-19 (about 11:15 AM CT), saved verbatim") |
| IEX stream | live | IEX only | live prints measured (the stack's own stream, every day); the 30-name cap is a guess: documented by Alpaca and enforced by the stack's own code, never tested with 31 (one off-hours subscribe of 31 names would measure it) |
| `delayed_sip` snapshot (consolidated, 15 minutes late) | 15 minutes | all exchanges | guess: Alpaca lists the feed; whether the free plan may use it is unknown; one request would measure it |

What IEX alone can tell after the open (guess): a live price good enough for the ceiling on liquid names (the data of 2026-11-05 measured an IEX price change about every 1.5 seconds, but on that load day's cheap names, `gate.ts`, the refusal backoff note; that liquid normal-day names print as often is a guess, which the latest trade times in shadow mode would measure), but a thin, noisy read of today's volume, because IEX is a small share of trading (guess, about 2.5 percent documented). Ranking names by IEX opening volume in the first 5 to 10 minutes would be a weak signal. Consolidated activity of the session is readable only from about 8:47 and is 16 minutes behind.

**With full market data live (SIP).** SIP prices and bars would be live, so a list built at 8:35 could rank on the session's real consolidated activity, and the stream would have no 30 cap (guess: documented as unlimited on Algo Trader Plus). That is the case where an after-open screen pays most. It needs a paid data plan and a live account (Alpaca confirmed that a paper-only login gets IEX data only, even with the paid plan, and that full SIP needs a live account; recorded in Michael's ruling of 2026-10-30, CLAUDE.md, "Rulings after piece 0"): both are hard stops. This proposal describes it and does not recommend it.

## 4. Requirement 1: when the live list is sent

### 4.1 The fork, decided once for every option below

- **Fork A (recommended): no entries until the list is sent.** The account stays flat until then, and the list switches by steps modelled on the existing switch (write the new list first, check again, then switch the strategy and the feed, put the old list back on any failure). The first entry time becomes the later of `FIRST_ENTRY_MINUTES_AFTER_OPEN` and the list time. Cost: the minutes after 8:40, plus warm-up.
  - **A new guard is needed (new group 1 code).** The existing steps check "flat and paused": the re-screen's `rescreenBlocked` (`worker.ts`) refuses unless `readPause` shows that pause still on, and `afternoonLoadList` refuses through `switchAllowed` and `notSwitchedWhy` unless the mid-day pause (or, on its other route, the stop flag) is on (verified by reading). At 8:35 no pause and no stop is on; the only thing holding entries is the first-entry clock in the gate (`firstEntryMinutes`, checked in `checkEntry`). So the after-open switch cannot reuse those checks as they are. Two choices:
    - **G1, the first-entry clock with a margin:** the switch runs only if the list time is at least a set margin (for example 2 minutes) before the first entry time, and the first entry time is held back while the switch is unfinished. Smaller, but it rests on clock arithmetic, and a slow switch (re-screens took 7.5 to 9.8 s, measured) must never run past it.
    - **G2, a pause-like hold the gate honours until the list is written:** a day phase set at Armed (for example "list pending"), only on a normal day with the list-time setting not "off" (a load day is never held, so its 8:45 window is unchanged), that the gate refuses on. Only the list step clears it: after the new list is written and the strategy and feed are switched, or, on a failure, only after its last retry has failed and the provisional list is confirmed final until 10:30 (the hold stays on through both retries, so the list never switches with positions open; worst case at the 8:35 default about 8:37, and a later list time pushes the first entry past 8:40 by the same amount). Michael's `go`, `resume` and other commands do not clear it. Recommended: it does not depend on timing and is the same shape as the existing pause.
  - Either way the gate rule becomes: the first entry is the later of the setting and the list time, and never before the list step has finished (this is what lets L2 work).
- **Fork B: entries start at 8:40 on the 8:15 list, and the list changes later with positions open.** No lost time, but it is mid-session rotation: no code path exists, `makeStrategy` resets every name, and dropping a held name from the stream silences its trailing stop's raises (the 2026-12-03 wider-universe proposal, "Rotating the list during the day"). Large, group 1, risky. Not recommended in this piece.
- **Comparing them.** Fork A is no longer "reuse only": it needs the new guard (G1 or G2) plus the switch steps, a medium group 1 piece. Fork B is still larger and riskier (rotation with held positions, per-name strategy changes, drain rules), so the recommendation stands, with the build size of A stated as medium, not small.

### 4.2 Warm-up

After the list is sent, a new name needs 12 IEX prints before it can signal. Measured once: MOD drew 26 "first minutes of the session" refusals from 8:31 to 8:39:46 on 2026-12-09, so it had 12 prints and an uptick by 8:31, about 6 minutes after its stream started at 8:25. How many of those 12 prints came before the open is not known, so this does not show that a name swapped in after the open warms in a minute. For other names, and for any name swapped in at the list time, warm-up is a guess; to measure it, read the first "first minutes" refusal per listed name per day (it exists today), or log the time of each name's twelfth print. A build can avoid most warm-up by keeping the 12 prints of names that stay on the list when it switches (a small strategy change; group 1).

### 4.3 Options for the list time

Session 1 runs from 8:40 to the 10:30 pause, 110 minutes. Costs use the measured 1.1 entries a minute of 2026-12-09 (one day; a guess for other days).

| Option | List sent | What it can see | Trading time lost (Fork A) | Entries lost (guess) |
| :--- | :--- | :--- | :--- | :--- |
| Today (the baseline, not an option) | 8:15 | yesterday's bars, no live price | none | none |
| L1, just after the open | 8:33 to 8:38 | the opening print on IEX, live IEX prices; no SIP of the session | none for names that stay from the provisional stream (T3, section 5) if their 12 prints are kept; a name swapped in at 8:35 has about 5 minutes to warm (guess) | 0 to 2 |
| L2, first entry time or a little after | 8:40 to 8:55 | as L1, plus SIP minute bars up to 8:39 at most | 0 to 15 minutes plus warm-up, up to 14 percent of session 1; the gate holds the first entry to the later of 8:40 and the list time (section 4.1) | 0 to about 17 |
| L3, first SIP quarter hour | 9:01 to 9:15 | SIP minute bars of 8:30 to 8:44 (to 8:59 at 9:15) | 21 to 35 minutes plus warm-up, 19 to 32 percent of session 1 | about 24 (9:01) to 39 (9:15) |

Why the range stops at 9:15: later times give only more delayed SIP, cost over 35 minutes (a third of session 1 and more) and close in on the 10:30 pause, where the re-screen already builds a list on the session's data.

A smaller step that keeps the 8:15 time (no lost trading time): add a pre-market price to today's 8:15 screen (a SIP 15-minute bar 16 minutes old, or an IEX snapshot). It is the MOD investigation's option 2 and belongs to the price ceiling (section 6, P1 at 8:15); it catches overnight gaps like MOD's but not moves between 8:00 and the open.

Costs common to all after-open options: the list post moves to the list time; the price stream either starts at Armed on a provisional list (below) or starts at the list time (more warm-up); a restart between Armed and the list time must still finish the list (the day phase `screen` must not be set until the after-open list is written, so the step runs once and a restart repeats nothing done).

**Recommended range for the setting:** 3 to 45 minutes after the open (8:33 to 9:15 AM CT), counted from Alpaca's open like `FIRST_ENTRY_MINUTES_AFTER_OPEN`, plus "off" meaning today's 8:15 behaviour. Default 5 (8:35). Under 3 minutes the opening print may not have reached IEX for every name (guess; the snapshot's latest trade time would measure it). 45 minutes (9:15) already costs 35 of session 1's 110 minutes, about 32 percent; 40 percent is reached at about 9:24.

**Recommendation:** L1 at 8:35 with Fork A and a provisional stream (section 5, T3). It gives live prices for the ceiling and final limits (see section 6) at no measured cost in trading time. If Michael wants the list ranked on the session's consolidated activity, L3 (about 9:01) is the earliest time that data exists on paper; its cost is about a fifth to a third of session 1.

## 5. Requirement 1, continued: tracking names and prices from the open

Michael asked to "track names and prices from the open". On paper the stream carries only 30 names, so tracking more needs REST reads.

- **T1, one snapshot read at the list time.** At 8:15 the screen keeps a ranked, tradable-checked bench (for example the top 60). At the list time one snapshot read of the bench gives each name's live IEX price and IEX bar so far. Cost: about 1 market data request for 60 names (guess: a request of 20 names is measured; the most names one request takes is not, one request of 100 and of 200 would measure it). Simple. Sees one moment.
- **T2, snapshot polling from the open.** As T1, but read the bench every 30 to 60 seconds from 8:30 to the list time, keeping each name's opening price, high, low and IEX volume. Cost: at 30 s polling to 8:35, about 10 requests; to 9:15, about 90 (guess on batch size). Lets the list use the opening move (for example skip names that gapped hard or stopped trading). More code; IEX volume stays thin. Bounds (Michael's rule: every retry loop has a limit and a backoff): a failed poll is not retried at once; the next poll waits twice as long after each failure, starting from the polling interval (with 30 s polling: 30, 60, then 120 seconds at most; never more than 120), and after 3 failures in a row polling stops for the day and the list falls back to T1's single read at the list time.
- **T3, a provisional stream (recommended with T1).** The top 30 or fewer bench names stream from Armed, as today, so they are warm. At the list time names that fail the live checks are swapped for the next bench names while still flat. This is option 3 of the MOD investigation ("A re-check at the open, while flat"), generalised to any list time. Cost: the switch steps exist only for a paused account, so this needs the new guard of section 4.1 (G1 or G2, new group 1 code); keeping warm windows for names that stay needs the small strategy change in section 4.2.
- **T4, SIP delayed minute bars of the bench** (from about 8:47). Adds consolidated activity, 16 minutes late. Cost: 1 to a few requests per read (guess). Only useful with L3 or later.

**How the final list is ranked** (a strategy choice for Michael, listed so the setting is not mistaken for it):
- **R1 (recommended first):** the 8:15 rank unchanged; the after-open step only removes names that fail the live price ceiling or have no recent IEX trade, and fills from the bench in rank order. Smallest change; easy to compare with today.
- **R2:** re-rank the bench on IEX opening activity (T2). Weak data on paper (guess).
- **R3:** re-rank on SIP activity of the first quarter hour (T4, L3 or later). Real data, but delayed and costly in time.

## 6. Requirement 3: the price ceiling against live prices (MOD's case)

The ceiling is the day's decided largest position (250 dollars now; decision 5 in the C2 log, "Michael's decisions of 2026-12-11 (evening), saved verbatim", keeps it). A list time after Armed has one more benefit: after Armed the limits can only be tightened, so the ceiling at the list time is final unless lowered, and the parked case "a limit decided after the 8:15 screen leaves that day's list unfiltered" goes away (an undecided limit at the open means no trading that day).

Today (the baseline, not an option): last daily close only. Missed MOD (measured).
- **P1, the higher of the last close and the live IEX price at the list time** (from T1 or the stream). A name is skipped if either is above the ceiling. Would have skipped MOD (measured: it traded 251.52 to 253.25 from 8:30 to 10:30). Cost: the snapshot read already in T1; a few lines in the screen. A name with no IEX trade in, say, the last 5 minutes falls back to the latest SIP 15-minute or minute bar, or is skipped (Michael's choice; guess how often that happens, the snapshot's latest trade time would measure it).
- **P2, P1 plus headroom for capped entries.** With capped entries on, the gate sizes at the limit price, up to 1 percent above the signal (`capped.ts`). A name at 248 dollars passes P1 but a capped entry at 248.50 still buys one share; at 249.80 with a 0.2 percent cushion the limit is about 250.30 and the gate refuses "position limit smaller than one share". So the ceiling for the list would be the largest position divided by (1 plus the day's cushion), about 249.50 at 0.2 percent. Cost: names in that thin band are dropped. Recommended together with P1 when capped entries are on.
- **P3, P1 plus a drift margin** (for example skip above 95 percent of the ceiling, 237.50 at 250). Guards against names that rise past the ceiling later in the session. Cost: drops names that could be bought; how many would be measured by replaying the list prices against the ceiling for a few days. The re-screens at 10:30 and 12:30 already catch drifters at each pause.
- **P4, a strategy guard during the session:** no signal for a name whose live price is above what one share can cost (the MOD investigation's option 4). Saves refusal rows; the slot stays idle. Group 1.

**Recommendation:** P1 with P2 (the cushion), at the list time and at each re-screen. P3 and P4 only if the paper test shows drifters.

## 7. Requirement 2: the live list's size

Today: `LIVE_LIST_SIZE`, 1 to 30, default 25, deploy-time. The code stops anything over 30 in three places on IEX: `MAX_LIVE_LIST_SIZE` (`config.ts`), `liveListSize` (`screen.ts`) and the `TradeStream` constructor and `setSymbols` (`stream.ts`), which throw.

Options for sizes over 30 on paper:

- **N1, not at all on paper (recommended).** Sizes 1 to 30 on IEX. 15, 25 or 30 are all possible as today. Cost: none.
- **N2, names 31 and up by polling.** Snapshot reads every few seconds feed polled latest trades into the strategy for the extra names. Cost: at one read a second for 20 extra names, about 60 market data requests a minute (guess: under the documented 200 a minute of the free plan, which this stack has never measured and does not read headers for). What it changes: the strategy would see sampled prices, not prints; repeated reads of the same trade must be removed by trade time; signals arrive up to a polling interval late; the trailing stop needs two prints each at most 10 seconds old (`trail.ts`), so polled names would raise less often. Two kinds of names on one list, judged by different data. A failed poll would need its own bounds (a limit and a growing wait, for example 1, 2, 4 then 8 seconds, and after 5 failures in a row the polled names stop signalling until the next pause). Large, group 1. Not recommended.
- **N3, several streams.** A second IEX stream connection on the same account. Guess that it is refused: Alpaca documents that many subscriptions allow one connection and a second gets error 406 (build C log, source A5, and the forum reports A17); Alpaca's support reply did not give a number (build C log, piece 0). The code assumes one (`stream.ts`, `setSymbols` comment). Never measured. A second Alpaca login with its own paper account is an account only Michael can create, and stack D's resources are off limits. Not recommended.
- **N4, rotation through the 30 slots.** Time-share 30 slots among more names. Every swap restarts that name's 12 prints; rotation with open positions is the unbuilt Fork B. Not recommended.

**With full market data live (SIP):** the stream would carry any number of names (guess: documented unlimited on Algo Trader Plus). Still needed: raise `MAX_LIVE_LIST_SIZE` with its own ceiling; a CPU measure on the Fly machine (measured on IEX at about 1 to 2 percent of one core for 20 names; SIP unmeasured); a second look at the 12-print window (SIP prints far more often, guess tens of times); the governor's fixed reserve of 80 (`SAFETY_RESERVE`, `governor.ts`, with scaling off, `RESERVE_SCALING` false) was sized with at most 30 names open, so a 50-name list could mean up to 50 positions to sell in a close-out and would need the reserve and the close-out timings reviewed; the trades-a-minute ceiling of 100 (a hard stop to raise) would bind sooner. And the hard stops above.

**The size setting itself:** see section 10 for how it is changed.

## 8. Requirement 4: effects on the re-screens, load days and the afternoon window

**The 10:30 and 12:30 re-screens.**
- E1, unchanged: they keep reading daily bars; the ceiling uses today's partial bar close, about 15 minutes old (measured). Cost: none; a name that crossed the ceiling in the last 15 minutes slips through until the gate refuses it.
- E2 (recommended): the re-screens use the same after-open builder: the same ranking as the morning (R1 for now), the bench refreshed from the latest bars, and the P1 and P2 live-price ceiling from one snapshot read. Cost: about 1 more market data request and a few lines; one rule for all three lists. They run while flat, so warm-up there costs nothing (session 2 starts on Michael's `go`; on Friday 2026-12-11 the `go` came at 11:17, about 47 minutes after the 10:30 pause, measured, one day).
- Either way the re-screens stay normal days only, as now.

**Load days** (`load on` until 8:15; cheap-name screen of 30 at 8:15; load window 8:45 to 10:30; 75 dollar cap; 150 a minute).
- D1 (recommended): unchanged. The cheap-name screen stays at 8:15 and its list streams from Armed. The price ceiling hardly matters there (the band is 5 to 35 dollars against a 75 dollar cap). Optionally add only P1's live-price check at the open, which costs nothing in load-window time if done by 8:40.
- D2: load days use the after-open list too, with the list time forced to at most 8:40 so the window keeps its 8:45 start and the 30 names warm. Any later list time eats load-window minutes one for one.
- Note for a build: `LOAD_SWITCH_DEADLINE_MIN` equals `SCREEN_MINUTES_BEFORE_OPEN` in `load-mode.ts`. Moving the normal screen must not move the `load on` deadline by accident; the two constants must be separated on purpose.

**The afternoon load window** (`load afternoon`): its screen already runs after the open, at the pause, while flat. E2's live-price check could be added; the 75 dollar cap against a 35 dollar band makes it of little use. Recommend no change.

**First entries.** Normal days: the first entry becomes the later of 8:40 and the list time (Fork A). Load days: unchanged.

**The Discord live list post** (`screenPhase` in `worker.ts`, channel `trading`, footer "Paper trading only." under Michael's decision 6 of 2026-11-05).
- At 8:15: either nothing, or a short line "Bench ready (N names); the live list follows at 8:35." (recommended, so a failed bench is seen before the open).
- At the list time: today's post, plus a line for names skipped at the live price (for example "Skipped for price at the live price (above 249.50 dollars): MOD 252.90."), and the names swapped from the provisional list. Group 2 for the wording.
- If the after-open step fails: alert once, keep the provisional list (the 8:15 list with today's rule), retry at most twice with growing waits (30 s, 60 s, as the re-screens do), under the standing rule that every retry loop has a limit and a backoff.

## 9. Requirement 4, continued: request and data budget

| Step | Market data requests | Trading requests (bucket of 200 a minute) | When |
| :--- | :--- | :--- | :--- |
| Today's 8:15 screen | about 13 daily-bar reads (arithmetic: about 5,150 names in chunks of 400) | 25 to 40 tradable checks | 8:15, budget idle |
| Bench of 60 at 8:15 | same 13 | about 60 to 75 tradable checks | 8:15, budget idle |
| T1 at the list time | about 1 (guess on batch size) | none if every bench name was checked at 8:15 | list time |
| T2 polling to 8:35 / to 9:15 | about 10 / about 90 (30 s polling) | none | from 8:30 |
| T4 SIP minute bars | 1 to a few a read | none | from about 8:47 |
| Re-screen with E2 | about 13 plus 1 | 25 to 40, as now | at each pause, flat |
| N2 polling, 20 extra names | about 60 a minute | none directly; more entries | all session |

- **The trading bucket.** Measured: 200 a minute on account, order and position calls, one shared counter (the C2 log, "1. Alpaca's trading interface rate limit"). The tradable checks are trading requests (by reading, `assetTradable`; that they draw on the same 200 is a guess: the 2026-11-02 measurement covered account, orders, positions and configurations, not the assets call; reading the rate headers on one assets call would measure it). Doing them at 8:15 keeps them away from entries. Doing 60 of them at 8:35 would take the bucket from about 200 toward 140, above the reserve of 80, but in the minutes the first entries start (measured on 2026-12-09: 40 to 57 requests a minute at 8:40 to 8:42, lowest remaining 180). Recommend: all tradable checks at 8:15; none after the open except for a bench name added late. The governor's reserve is not changed by any option here.
- **The market data bucket.** Guess: 200 a minute on the free plan and separate from the trading bucket (documented by Alpaca's plan page and an Alpaca forum reply; never measured: `AlpacaData.get` reads no rate headers and has no 429 handling). Every option above except N2 uses a few requests a minute at most. To measure: read the market data rate headers on every response (logging only).
- **Supabase.** One day-record write at the list time and one run-log row (for example the list, the skips and the read's timing); a poll does not need rows. Guess: a few rows a day.
- **Money.** All free on IEX.

## 10. Requirement 4, continued: how the settings are changed

Two settings: the list time (`LIVE_LIST_MINUTES_AFTER_OPEN`, a name for the build to confirm, "off" or 3 to 45) and the size (`LIVE_LIST_SIZE`, 1 to 30 on IEX).

- **C1, deploy-time only (as today's size and first-entry settings).** Changed by a Fly setting and a worker restart, so only off hours (or by the mid-day routes with Michael's written yes). Cost: none to build beyond the setting; a change takes a deploy. Safest.
- **C2 (recommended once the paper test has passed), a deploy-time default plus a Discord command for the next or current day,** like `pair on` and `capped on`: for example `list at 8:50` and `list size 20`. Sent after the close, stored for the next trading day and named in the reply and in `status`; sent before the list is built, it applies today. **Until when:** any change either way until "Armed" (5 minutes before the open), as with the limits; after "Armed", only the cautious direction (a later list time, a smaller size) until the list is sent; after the list is sent, no change that day (the re-screens use the size in force). Cost: command parsing, the day record and `status` lines; group 1 (it changes what is traded) and group 2 (wording).
- **C3, also shown in the evening limits post** with the day's other choices, approved with them. Cost: more to build in the limits flow; most visible. Could follow C2 later.

## 11. Paper test plan

Each step has its pass criteria written here, before any test. Every step keeps the standing pass rule: rate-limit answers 0, lowest remaining above the reserve of 80, flat at every close-out, no deploy or restart in market hours.

**Step 0: measurements before any build (a few read-only reads, off hours; read-only analysts, nothing changed).**
- One snapshot request each for 60, 100 and 200 names on IEX, and one with `delayed_sip`. Pass: record whether each is answered, how long it took and which names came back. These turn the batch-size and `delayed_sip` guesses into measurements.
- (Whether today's SIP minute bars are readable from about 8:47 cannot be measured off hours, since every past bar is already older than 16 minutes; step 1's shadow mode makes that read at about 8:50.)
- A second IEX stream connection, only off hours and only while the worker's stream is off (it runs only from Armed to the close), from a scratch script with the stack's paper key read through the Node parser. Pass: record whether the second is refused with 406 and whether the first is dropped. Risk: if a test ran during the day it could cut the worker's own price stream, so never then.
- From stored records: the first "first minutes of the session" refusal per listed name for the last 10 normal days (the warm-up proxy), and entries by minute from 8:40 to 9:15 (to replace the 1.1 a minute guess for the first minutes).

**Step 1: shadow mode, logging only, group 2 (at least 3 normal days and 1 load day).** The worker computes the after-open list at the set time (T1, P1, P2, R1) and logs it with the 8:15 list, the live-price skips, each bench name's latest IEX trade time and price, the snapshot's time and the market data rate headers. It changes nothing traded. Pass:
- the shadow row is written within 10 s of the set time on every day;
- its failure or slowness cannot delay the worker's pass or any entry: it runs in the background with its errors caught, as the 8:15 screen does (`background` in `worker.ts`); checked on the paper days by the pass timings and the gate's decision times around the set time (no change against the days before), and off hours by a test where the shadow read hangs and fails;
- 0 market data refusals (429) and the trading pass rule held;
- every name the shadow list skipped for price was above the ceiling at the list time by its own logged price, and no name it kept drew a "position limit smaller than one share" refusal before 10:30 (checked against the real refusals of names on both lists);
- on a gap day like 2026-12-09 the shadow list leaves the gapped name out.

**Step 2: the after-open list live at 8:35, Fork A, group 1 and group 2 (at least 3 normal days).** Pass:
- the list post at 8:35 within 15 s, with the skip line when any;
- no entry before 8:40, and no entry before the list is written;
- no entry is ever sent on the old list while the switch is under way: every entry's time is after the list step finished, and every entry's name is on the new list;
- every listed name had 12 prints and could signal by 8:41 (from the stored records; a slower name is reported, not a failure, for the first days);
- 0 "position limit smaller than one share" refusals for names listed at 8:35 that were under the ceiling at the list time, except names that rose later (reported with their price path);
- the 10:30 and 12:30 re-screens ran and switched as before;
- trading pass rule held; flat at all three close-outs.

**Step 3: a later list time (only if Michael wants it), for example 8:50 or 9:01, on 2 normal days.** Pass as step 2 with "8:40" read as the list time, and the measured lost entries reported against step 2's days.

**Step 4: a load day (D1).** Pass: the load day's list at 8:15 as today, its window opens at 8:45 with 30 warm names, and nothing of the after-open step runs (or, with D1's optional check, only the price check by 8:40).

**Not testable on paper in market hours:** a restart between Armed and the list time (a restart in market hours is not allowed). Covered by tests that start the worker at 8:31 and at 8:36 on a clock that is set, off hours: the list is built once, nothing is repeated, no entry goes out before it. The same clock-set tests include a list step that runs past the first entry time (a slow screen, a slow write, a failed first try and its retry): a signal on an old-list name during the switch is refused by the new guard (G1 or G2), and no entry goes through until the new list is written and switched, or the old list is confirmed after a failure.

## 12. Recommendations in one place (Michael decides each)

1. Fork A: no entries until the list is sent; no list change with positions open in this piece. It needs a new guard (G2, a hold the gate honours until the list is written, recommended over G1, the first-entry clock with a margin), new group 1 code.
2. List time setting, "off" or 3 to 45 minutes after the open; default 5 (8:35).
3. Tracking: T1 plus T3 (one snapshot read of a bench at the list time, the top of the bench streamed and warm from Armed; keep warm windows of names that stay).
4. Rank: R1 (the 8:15 rank) first; a new rank is a separate strategy decision.
5. Ceiling: P1 with P2 (the higher of yesterday's close and the live price, against the largest position less the capped cushion), at the list time and at each re-screen (E2).
6. Size: 1 to 30 on IEX (N1); over 30 waits for full market data, which is a hard stop.
7. Load days: D1, unchanged at 8:15; afternoon window unchanged.
8. Settings: C1 deploy-time first; C2 commands, until "Armed" either way and after it only the cautious way until the list is sent, once the paper test has passed.
9. Order: step 0 measurements, then step 1 shadow (group 2), then the live build (group 1 and group 2), then step 2.

## 13. Open questions for Michael

1. Fork A (wait for the list) or Fork B (trade the 8:15 list from 8:40 and swap later, with open positions)?
2. The list time default: 8:35 (live prices, little else), or about 9:01 (the first quarter hour of consolidated data, about 24 fewer entries in session 1 at 1.127 a minute (21 minutes), about 39 at 9:15 (35 minutes), one day's rate)?
3. Is the goal of the move only the price ceiling (MOD), or also a different rank built on the session's activity? The second needs R2 or R3 and is a strategy change.
4. A name with no recent IEX trade at the list time: keep it on yesterday's close, check it against a SIP bar, or skip it?
5. Bench size (60 proposed) and whether its tradable checks may all run at 8:15.
6. Settings by deploy only at first (C1), or Discord commands from the start (C2)?
7. Load days: unchanged (D1), or the after-open list by 8:40 (D2)?
8. May step 0's off-hours second-connection test run (it opens a second stream with the stack's paper key while the worker's stream is off)?

## 14. Every guess in this proposal, and what would measure it

- The free plan's market data limit (200 a minute) and that it is separate from the trading bucket: read the market data rate headers on every response (logging only).
- That the tradable check (`assetTradable`) draws on the trading bucket of 200: read the rate headers on one assets call.
- How many names one snapshot request takes: one request each of 60, 100 and 200 names.
- Whether the free plan may read `delayed_sip` snapshots: one request.
- That SIP minute bars of today's session are readable 16 minutes late from about 8:47: one read at about 8:50 in step 1's shadow mode (daily bars on that rule are measured).
- That the free plan's SIP window is exactly 15 minutes: one read at an end time 14 minutes back (a 403 is measured only for one future end time inside the window; no past end time inside it has been tried).
- That the free IEX stream refuses a 31st name: one off-hours subscribe of 31 names (the cap is documented and enforced by the stack's own code).
- IEX as about 2.5 percent of volume, and how thin an IEX opening read is: compare IEX and SIP volume of the bench for the first 15 minutes, read after the 16 minute delay.
- Under 3 minutes after the open some names have no IEX trade yet: the snapshot's latest trade time at 8:33 in shadow mode.
- Warm-up after the open (MOD's 12 prints by 8:31 included pre-market prints, so even MOD's case does not measure it), and for a name swapped in at 8:35 (about 5 minutes to warm): the first "first minutes" refusal per name per day, or a logged twelfth-print time, in shadow mode.
- The entry rate in the first minutes after 8:40 (1.1 a minute is one day's session average): stored entries by minute, 10 days.
- That a second IEX stream connection is refused (406): the off-hours test in step 0.
- That the stream is unlimited and SIP prints far more often on a paid plan: documented only; a hard stop to test.
- That polling at 60 requests a minute stays inside the market data limit: the header reads above.
- Supabase rows (a few a day): count them in shadow mode.

Paper trading only. Research input for a human decision, never an instruction to act.
