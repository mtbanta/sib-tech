# Proposal, revised: the live list built after the open from a watched wide set, stack C (cyrus), 2026-12-13

This revises `builds/c2-proposal-2026-12-11-screen-after-open.md` (the original, unchanged) with Michael's answers to its eight questions and his design of 2026-12-13, both saved word for word in the C2 log under "New session: Michael's instructions (Sunday 2026-12-13, morning), saved verbatim". It is a design only: no code, no deploy, no database write and no request to Alpaca was made to write it. Labels as in the original: **measured** (seen on this stack's paper account, with where it is recorded), **guess** (with what would measure it), **by reading** (what the code does, read today at `0d9a508`, whose `stacks/cyrus/src` equals the live v65, `6533283`). Where Alpaca or Fly documents something, it still counts as a guess until measured here.

**Where this sits.** Michael's decision of 2026-11-17 freezes the stack except for bug fixes and what the paper tests show is needed; this belongs to the strategy phase. Every piece that changes which names are traded, when, or how many positions may be open is money-touching: under the standing rule of 2026-11-03 nothing is built until Michael approves it, and each such piece gets a group 1 review (Discord wording group 2), at least three rounds.

## Final decisions (Michael, Sunday 2026-12-13)

Michael answered the 14 questions of section 14 on 2026-12-13; his answers are saved word for word in the C2 log under "Michael's answers to the revised proposal's 14 questions (Sunday 2026-12-13), saved verbatim". They are this proposal's final decisions and rule wherever the body below says otherwise. Each answer, word for word, then what it settles:

1. "G2." The stored "list pending" hold (section 4.1, step 1).
2. "If the 8:45 list fails, no entries until the first pause." No fallback list (section 4.3).
3. "Your recommendation (stream the top 30 from 8:25)." S1 (section 4.2).
4. "Yes, a watch set of 300 with the 100 million dollar floor, by dollar volume, not share count." `WATCH_SET_SIZE` 300, `WATCH_MIN_DOLLAR_VOLUME` 100 million dollars, ranked by average daily dollar volume (sections 2 and 3.1). His addition: "the volume floor (WATCH_MIN_DOLLAR_VOLUME) and the watch set size (300) stay as settings; keep 300 until the paper test measures how many names qualify."
5. "Yes, rank by IEX dollar volume on paper." The rank of section 2.
6. "No." No upper limit on the upswing.
7. "Blocked until the next list." "Turns down" is sticky (section 4.4).
8. "Load trading periods follow the rules of normal trading periods." Piece 7 is in scope (section 8); see reading R1 below.
9. "Run the second-stream test this evening." Step 0's second-stream test runs the evening of Sunday 2026-12-13, after 5 PM CT.
10. "Position cap 20." `MAX_OPEN_POSITIONS` 20 when Michael switches it on (section 5); see reading R3.
11. "On paper, a list of 30 with a cap of 20." `LIVE_LIST_SIZE` 30 and the cap 20 once the after-open list is switched on.
12. "A go after an empty pause list is refused, with a Discord line saying why." Replaces section 4.3's "ends the pause but nothing is entered": the `go` is refused, the pause stays on, and the reply says there is no list and nothing can be entered until the next one (piece 5; group 1, since `go` resumes trading).
13. "Add the gate check that refuses any name not on the current list." A new gate refusal, "not on the current list", against the day record's list (`liveList`), built with piece 2 as piece 2b, behind its own switch (`LIST_CHECK`), group 1. Section 4.3's "a second guard (an option, not proposed in a piece)" is replaced by this.
14. "A re-screen still occurs after a load window, and the load period follows the same parameters (for example a list of 50, a cap of 20)." After a `load afternoon` window at the 10:30 pause, the 12:30 pause builds its list from its window as on a normal day (this replaces section 4.3's "today's re-screen stands aside for the rest of the day" and section 8's "unchanged" for the afternoon window); load periods use the same list size and cap as normal periods. Piece 7; see readings R1 and R2.

**Michael's build rules for this proposal (2026-12-13, saved in the C2 log with his instructions):** every piece ships switched off, so a deploy changes nothing about trading until he turns it on; each piece gets its group 1 or group 2 reviews, at least three rounds each; deploys only through the off-hours checker from a clean copy, with a rollback branch first, outside market hours and never after 8:00 AM CT on a trading day; no change to money code beyond this proposal and these answers without asking him first.

**What "ships switched off" means for each setting (the builder's reading):**
- `LIVE_LIST_TIME` ships "off" in the code default and in `fly.toml`: today's 8:15 list, today's re-screens, no hold, no watch.
- `LIVE_LIST_SIZE` stays 25 in `fly.toml` until Michael switches the after-open list on, because today's 8:15 list uses it; answer 11's 30 is set with that switch.
- `MAX_OPEN_POSITIONS` gets an "off" value, the shipped default; 20 is Michael's value for when he switches it on.
- `LIST_CHECK` (answer 13) ships "off".
- The shadow watch of piece 1 gets its own switch, `SHADOW_WATCH`, shipped "off", because its snapshot reads from 8:40 overlap live entries and its pause windows share the endpoint the close-out reads.

**Readings for Michael to confirm (they do not block pieces 0 to 2):**
- **R1.** Answers 8 and 14 ("follow the rules of normal trading periods", "the same parameters"): the builder reads them as the list rules only (watch set, trend, list at the list time, position cap, re-screens, turn-down). Michael's standing load-day money rulings (the 75 dollar cap, the 150 a minute ceiling until the pause, the load window's start, the 1-share load entries and their exits) stay as they are unless he says otherwise. This blocks piece 7 and the after-window part of answer 14.
- **R2.** Answer 14's "a list of 50": the free IEX stream carries at most 30 names, so on paper the list is 30; 50 needs SIP (piece 8, a hard stop).
- **R3.** Answer 10: the cap's range stays 1 to 28 until a reserve review (section 9.3).
- **R4.** Answer 7: "sticky" is the rule in both presets; the "while below" mode is not built and `TURN_DOWN_MODE` is not a setting.
- **R5.** Answer 12 applies only with `LIVE_LIST_TIME` not "off"; with "off", `go` works as today.
- **Still open from the review record:** the builder's choice that a `load afternoon` list clears the hold also after an 8:15 failure (section 4.3).

**Build order with the answers:** piece 0 (measurements and the second-stream test), then piece 1 (shadow watch) and piece 2 with 2b (the position cap and the list check) side by side, then 3, 4, 5 (with answer 12), the paper test, then 6 and 7 (after R1).

## What changed from the original

1. **Fork A, decided** (answer 1): no entries until the list is sent. The new gate hold (G2 in the original) stays the recommendation; G1 against G2 is still open (question 1).
2. **List time 8:45** (answer 2), 15 minutes after the open. First entries move from 8:40 to 8:45 plus warm-up. The list size on paper is proposed at 30 (today 25; question 11).
3. **A new list rule** (answer 3 and the design): no more "8:15 rank, live-price check only" (the original's R1). The stack watches a wide, pre-filtered set from 8:30 by IEX snapshots, and lists only names on an upswing from their opening price, ranked by volume. Trend thresholds X, Y and N, with a conservative and an aggressive preset (section 3).
4. **No trade since the open: skip** (answer 4).
5. **Watching starts at 8:30; list size up to 50 live, 30 on paper** (answer 5).
6. **A maximum-open-positions setting** (Design A), separate from the list size; when full, the first signal gets the slot (section 5).
7. **Re-screens at 10:30 and 12:30** use the trend over the last minutes before the pause (the window, `RESCREEN_WINDOW_MINUTES`); the list is sent at the pause with no delay (section 6). This replaces the original's E2.
8. **Short list, no filling; no names, no entries that session** with a Discord line (design). What holds entries when there is no list, at 8:45 and at each pause, is now spelled out (section 4.3).
9. **"Turns down"**: a listed name that turns down gets no new entries; definition proposed (section 4.4).
10. **Price ceiling twice**: at 8:15 on yesterday's close and at the list time on the live price (the original's P1 and P2, kept).
11. **Settings by deploy** until the paper test passes, then Discord commands (answer 6; the original's C1 then C2).
12. **Load days unchanged for now** (answer 7); they follow normal days once this is built (my reading in section 8, question 8).
13. **The off-hours second-stream test is approved** (answer 8) with Michael's bounds; this session is read only, so it has not run (question 9).
14. **New sections**: every setting with default and range (section 2); the four review items at 50 names live against what paper can test at 30 (section 9); the request budget at the position cap (section 10); the build in pieces (section 11). The original's bench of 60, T1, T2 and T4, R1 to R3, N2 to N4, the 8:35 default and the `delayed_sip` question are dropped; its T3 (a provisional stream from Armed) returns as S1 (section 4.2).

## 1. In plain words

Terms (as in the original): **IEX**, the one exchange the free data feed carries; **SIP**, the full consolidated feed of all United States exchanges (needs a live account and a paid plan: hard stops); a **snapshot**, Alpaca's one-request summary of a stock (latest trade, latest quote, the latest minute bar, today's bar so far, yesterday's bar); a **print**, one reported trade; **the stream**, the one always-open connection over which Alpaca pushes each trade of the listed names; **CT**, Central time. New here: the **watch set**, the names that pass the 8:15 pre-filter and are watched by snapshot; the **position cap**, the most positions open at once; **CPU**, the machine's processor; **MB**, megabytes of memory. Alpaca's error numbers: **406** on the stream means "connection limit exceeded"; **429** means "too many requests".

A normal day under this design:

- **8:15 pre-filter.** From the whole universe, keep names that are tradable, priced from 10 dollars up to the price ceiling on yesterday's close, and liquid enough (section 2, the volume floor), ranked by average daily dollar volume, top W kept (default 300). Post one short line to Discord `trading` (for example "Watch set ready: 300 names; the live list follows at 8:45.").
- **8:25 Armed** as today. No entries are possible: the new hold is on until the list is written.
- **8:30 to 8:45 watch.** Every 30 seconds one round of snapshot reads covers the watch set. For each name the stack keeps its opening price (the first IEX trade at or after 8:30), its latest price and time, its prices at each read, and its IEX volume since the open.
- **8:45 list.** Keep names with a trade since the open, an upswing of more than X percent above the opening price (and, with the hold rule on, at or above the opening price at every read of the last N minutes, with the latest minute bar's low at or above it too), and a live price under the ceiling less the capped-entry cushion. Rank by IEX dollar volume since the open, take up to the list size. Fewer qualify: trade the short list. None qualify: no entries until the next list (the first mid-day pause), and a Discord line says so.
- **After 8:45.** The stream carries the list; each name needs 12 prints before it can signal (warm-up). Entries go through the gate as today, plus one new refusal, the position cap; and one new strategy rule: a listed name that has turned down gives no signal (section 4.4).
- **10:30 and 12:30** (the `MIDDAY_PAUSE_1` and `MIDDAY_PAUSE_2` settings). In the window before each pause (`RESCREEN_WINDOW_MINUTES`) the watch runs again on the same watch set, ending before the close-out starts; at the pause, once flat, the new list is written from that window and sent at once. Trading resumes on Michael's `go` as today.

This is research input for a human decision, never an instruction to act.

## 2. Every setting, with its proposed default and range

All are deploy-time Fly settings (in `fly.toml`, changed only with a worker restart, so off hours) until the paper test passes; then the ones marked "command later" become Discord commands (section 7). Each bad value falls back to its default with a warning in the run log, as the existing settings do (`config.ts`, by reading). Names are working names for the build to confirm.

| Setting | What it does | Default (conservative) | Aggressive preset | Range | Command later | Shipped (switched off) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `LIVE_LIST_TIME` | when the list is built and sent, minutes after the open | 15 (8:45) | the same | "off" (today's 8:15 behaviour) or 5 to 45 (8:35 to 9:15) | yes | off (on: 15, Michael's answer of 2026-12-12) |
| `LIVE_LIST_SIZE` | most names on the list | 30 on paper with the list time on (answer 11); 25 today | the same | 1 to 30 on IEX; 1 to 50 with SIP (a code ceiling of 50, added in piece 8) | yes | 25, as today (30 when the list time is switched on, answer 11) |
| `MAX_OPEN_POSITIONS` | the position cap (held names plus entries still working) | 20 (answer 10; 25 before the answers) | the same | "off", or 1 to 28 (section 9.3 says why 28; reading R3); a cap at or above the list size changes nothing | yes | off, a new value (20 when switched on, answers 10 and 11) |
| `WATCH_MIN_DOLLAR_VOLUME` | the 8:15 volume floor: average daily dollar volume over the sessions in today's read (12 calendar days, about 8 sessions; at least 4 needed) | 100 million dollars | the same | 20 million to 1 billion | no (deploy) | 100 million dollars (answer 4) |
| `WATCH_MIN_PRICE` | lowest price on yesterday's close | 10 dollars | the same | 1 to 50 | no | 10 dollars |
| `WATCH_SET_SIZE` | W, most names watched (top by average dollar volume) | 300 | the same | 30 to 600 (upper end set by step 0's batch measurement) | no | 300 (answer 4) |
| `WATCH_POLL_SECONDS` | time between snapshot rounds | 30 | the same | 15 to 60 | no | 30 |
| `TREND_UP_PCT` (preset) | X: up means the latest price is more than X percent above the reference | 1.0 | 0.3 | 0.1 to 5 | yes | 1.0 |
| `TREND_DOWN_PCT` (preset) | Y: down means more than Y percent below the reference; flat is between | 0.5 | 1.0 | 0.1 to 5 | yes | 0.5 |
| `TREND_HOLD_MINUTES` (preset) | N: the price was at or above the reference at every read of the last N minutes; 0 is off | 5 | 0 (off) | 0 to 44; used as the smaller of N and the minutes from the open to the list time less 1 (14 at an 8:45 list, 4 at 8:35), and at a pause the smaller of N and the window less 1 | yes | 5 |
| `RESCREEN_WINDOW_MINUTES` (preset) | the window before each pause whose trend builds the pause list | 15 | 10 | 5 to 30 | yes | 15 |
| `TURN_DOWN_MODE` (preset) | "sticky": a name that turned down stays blocked until the next list; "while below": blocked only while in the down band | sticky | while below | sticky or while below | yes | sticky; not a setting (answer 7, reading R4) |
| `TREND_PRESET` | sets the five values marked (preset) at once; a single setting overrides it (Michael named X, Y and N; the window and the turn-down mode in the presets are my proposal) | conservative | aggressive | conservative or aggressive | yes | conservative |
| `LIST_CHECK` | answer 13: the gate refuses an entry for a name not on the day record's current list (`liveList`) | on | the same | on or off | no | off |
| `SHADOW_WATCH` | piece 1: the shadow watch (logging only) runs | on | the same | on or off | no | off |

**Fixed rules, not settings** (Michael's answers or his design): watching starts at the open (8:30 on a regular day); a name with no trade since the open is skipped (at a pause, a name with no trade in the window is skipped too: my extension of answer 4, a proposal); the list stays fixed until the next pause; the price ceiling is checked at 8:15 on yesterday's close and at the list time on the live price; short list, no filling; no qualifying name, no entries that session; when the cap is full, the first signal gets the slot.

**Why these conservative values (guesses, for the strategy chat to refine).**
- X 1.0 and N 5: only a clear move up that has held for 5 minutes qualifies, which keeps out names that only flickered above the open in a volatile first 15 minutes. The aggressive 0.3 with no hold lets more names in. How many names each passes is a guess; shadow mode measures it (section 12).
- Y 0.5: a name 0.5 percent below its reference has turned down; with "sticky" it stays out until the next list. The aggressive 1.0 with "while below" tolerates more noise.
- The volume floor of 100 million dollars a day is today's rule (`DEFAULT_SCREEN` in `screen.ts`, by reading: averaged over whatever sessions the 12-calendar-day read of `buildLiveList` in `main.ts` returns, about 8, with at least 4 needed), which the 8:15 screen applies every day without trouble (measured: the screen ran daily, 4.1 s on 2026-12-09). It already implies at least 400,000 shares a day at the 250 dollar ceiling and 10 million shares at 10 dollars. How many names pass it is not stored anywhere (guess: a few hundred); step 0 measures it off hours from the last session's daily bars. A separate share-count floor is not proposed: dollar volume is what liquidity means for a fixed-dollar position.
- W 300: bounds both the snapshot reads (section 10) and the 8:15 tradable check. If fewer than 300 pass the floor, the watch set is simply smaller.
- Volume measure for the rank: **IEX dollar volume since the open** (the snapshot's IEX day bar volume times its volume-weighted price) on paper, and SIP dollar volume since the open live, by the same code with the feed setting. Dollar volume, not shares, so a 15 dollar name and a 200 dollar name compare fairly. IEX is a small, uneven slice of each name's trading (guess: Alpaca documents about 2.5 percent of volume overall); so on paper the rank is a weak signal, which paper accepts because its job is to prove the plumbing (Michael's ruling of 2026-10-30). Relative volume (today's against the name's average) is a strategy option for later, not proposed now.

## 3. The watch and the trend (Michael's design, filled in)

### 3.1 The 8:15 pre-filter

- Today's screen already downloads the universe, reads 12 days of SIP daily bars ending 16 minutes ago (about 13 requests for about 5,150 names), and filters by price and dollar volume (by reading, `main.ts`, `screen.ts`, `alpaca-data.ts`). The pre-filter reuses that read, ranks by average dollar volume instead of yesterday's unusual volume, cuts at the ceiling on yesterday's close and keeps the top W.
- **Tradable check.** Today it is one trading request per name (`assetTradable` in `alpaca-trading.ts`, by reading), for up to the list size plus 15. For 300 names that is 300 requests; if they draw on the trading bucket of 200 a minute (measured bucket size, 2026-11-02; that asset calls count in it is a guess, section 13), more than one minute of it. Two choices: **(a, recommended)** one bulk request for the whole asset list (Alpaca's assets list filtered to active United States stocks; guess: one request of a few megabytes; step 0 measures its size, time and rate headers off hours); **(b)** per-name checks paced through the governor at 8:15, about 2.5 minutes at 120 a minute (nothing else trades then). (a) is simpler and costs one request.
- **Bounds and failure:** the 8:15 step (the bars read and the tradable list) is tried again at most twice, after 30 s and then 60 s. If it still fails there is no watch set: no list at 8:45 and none at the pauses (they reuse the 8:15 set), so no entries that day, one alert to `alerts`, and the hold stays on all day (section 4.3), unless Michael sends `load afternoon`, whose own list clears it (section 4.3).
- The ceiling at 8:15 is the decided largest position; undecided at 8:15 means no ceiling at 8:15 (the parked case Michael accepted on 2026-12-02), but the list-time check always has a decided limit, because an undecided limit at the open means no trading that day.

### 3.2 Watching from 8:30

- **Source on paper:** IEX snapshots of the watch set, in rounds every `WATCH_POLL_SECONDS`, the first round at 8:30:00 and the last at the list time. One request carries many names (measured: 20 names in 54 to 82 ms, 2026-11-19; the most one request takes is a guess, measured in step 0).
- **Built so full market data drops in live:** the watch reads through one interface ("give me, for these names, latest trade, opening price, volume since the open, price now"); on paper it is IEX snapshots; live it is SIP snapshots by the feed setting (`ALPACA_DATA_FEED`), and with SIP the stream could carry the whole watch set instead (guess: unlimited symbols on the paid plan, documented only; a hard stop to test).
- **Opening price on paper, "the first trade at or after 8:30".** Getting each name's first trade exactly would take a trades read per name (300 requests), too costly. Proposed: the snapshot's IEX day bar open. If Alpaca's IEX day bar covers the regular session only, its open is exactly the first IEX trade at or after 8:30 (guess; Alpaca's documentation is not explicit). Step 0 measures it off hours: for a past session, compare the IEX day bar's open with the first IEX trade at or after 9:30 Eastern from the trades history, for about 20 names. If they differ, the fallback is the open of the first IEX minute bar timed at or after 8:30 seen by a snapshot round (the snapshot's latest minute bar; a bar timed before the open, from pre-market trading, is ignored), which is the first trade of that minute. If a round failed or was skipped so the 8:30 bar was never seen, that name has no opening price and is skipped (fails closed); a build using the fallback adds this guard.
- **Opening price live:** the official open (SIP day bar open, the opening auction; guess that Alpaca's SIP day bar open is the official open, documented only).
- **Bounds on the watch (the standing retry rule):** a failed round is not retried at once; the next round waits twice the interval after each failure (with 30 s: 60 s, then 120 s, never more), and after 3 failed rounds in a row the watch stops for that window. A list time with no usable watch data means no list (section 4.3). A round that is still running when the next is due is skipped, not stacked.
- **Away from the close-out:** each pause window's last round ends at least 10 s before the mid-day close-out starts (the close-out's quiet period, `CLOSEOUT_QUIET_MS`, 10 s, in `trail.ts`), and no round starts while any close-out that moves take-profits runs (the mid-day and 2:45 close-outs, `flatten`, the loss stop and the afternoon load window's close-out). A round already in flight when an unplanned close-out starts sends none of its remaining requests; the one in flight may finish, bounded by the request's 10 s time limit (as `AlpacaData.get` sets today, by reading). A whole round has its own time limit of 15 s; past it, the round is abandoned and counts as failed. The close-out reads `/v2/stocks/snapshots` itself for its moved take-profits (`AlpacaData.latestQuotes`, 1 s time limit, by reading, `alpaca-data.ts` and `worker.ts`), on the same endpoint and the same market-data limit, so the watch must never compete with it. The windows follow the pause settings `MIDDAY_PAUSE_1` and `MIDDAY_PAUSE_2`; with the second "off" there is no second window.

### 3.3 The trend

- **Reference price:** the opening price for the 8:45 list; at a pause, the price at the start of the window (the first round of the window).
- **Up / flat / down:** percent change of the latest trade from the reference: up above X, down below minus Y, flat between.
- **Hold rule (optional, N minutes):** every snapshot round in the last N minutes showed a latest trade at or above the reference, and the latest minute bar's low is at or above it. With 30 s rounds, N = 5 is 11 reads counting both ends. A round that failed or was skipped inside the last N minutes counts as not held, so the name does not pass the hold rule (it fails closed). A dip between two rounds can be missed (guess how often; reading IEX minute bars of the window afterwards in shadow mode would measure it).
- **Only "up" names are listed.** Flat and down are ignored (answer 3).

## 4. The list at the list time (Fork A)

### 4.1 The steps

1. At Armed (8:25) on a normal day with `LIVE_LIST_TIME` not "off", write a "list pending" hold to the day record, before the stream starts (G2, recommended; question 1). The gate refuses every entry while it is on, and refuses if it cannot read it (fails closed, like today's gate when the broker cannot be read; the build must make this so). It survives a restart. Only a written list clears it. Michael's `go`, `resume` and other commands do not.
2. At the list time: from the watch data, apply in order: a trade since the open (skip otherwise); up by more than X (and the hold rule if on); the live price under the ceiling, which is the largest position divided by one plus the day's capped-entry cushion (about 249.50 dollars at 250 and 0.2 percent; the original's P1 and P2); then rank by dollar volume since the open and cut to the list size.
3. Write the list to the day record, switch the strategy and the stream to it, then clear the hold. Post the list. (My reading of answer 1, "until the list is sent": the hold clears when the list is written and in force, and the post follows at once; Discord is never waited on in the order path, a standing design rule of build C2.)
4. First entries: the later of `FIRST_ENTRY_MINUTES_AFTER_OPEN` (10) and the end of the list step, plus each name's warm-up (section 9.2).

A restart between Armed and the list time must still build the list once (the day phase is set only when the list is written). A restart during market hours is not allowed, so this is covered by clock-set tests off hours, as in the original's section 11.

### 4.2 The stream before the list

Two choices (question 3):
- **S1 (recommended):** at Armed the stream starts on the top 30 of the watch set by average dollar volume, so the connection is proven before the open and those names are warm; at the list time the stream switches to the list, keeping the 12 prints of names on both (a small strategy change, group 1). How many listed names were already streaming is a guess (shadow mode counts the overlap).
- **S0:** the stream starts at the list time. Simpler; every listed name warms from zero after 8:45; the stream's login is first tested at 8:45, after the open.

### 4.3 When there is no list (none qualify, or it cannot be built)

The list step retries at most twice (after 30 s and 60 s, as the re-screens do). The same rules apply at 8:45 and at each pause, for both cases:

- **What holds entries:** the stored "list pending" hold. At 8:45 it is still on from Armed. At each pause it is written again when the pause starts (before the window's list is built), so a pause list that is empty or fails also leaves it on. **Where it applies:** only on a normal day with `LIVE_LIST_TIME` not "off", at Armed and at each pause alike. With "off", the pauses keep today's daily-bar re-screen unchanged and no hold is written. On a load day it is never written. If Michael sends `load afternoon` at a pause, its own list (`afternoonLoadList` in `worker.ts`, which today's re-screen already stands aside for, `rescreen.ts`, by reading) is a written list and clears the hold, so the afternoon load window works as today (section 8). By reading, the gate does not check that a signal's name is on the day's list (`gate.ts`), so the hold is the guard.
- **What the stream does:** it is emptied or ended (S1's provisional names, or the old list at a pause, are dropped), so no strategy signals come from names that are not listed. Today the stream starts only with a non-empty list; the build confirms whether `TradeStream.setSymbols` (`stream.ts`) accepts an empty list, or ends the stream instead.
- **What clears the hold:** only the next written list (the next pause's), never `go` or `resume`. A `go` after an empty or failed pause list ends the pause as today but the reply says there is no list and nothing will be entered until the next one (question 12). After the last pause, no list means no more entries that day.
- **Messages:** "none qualify" posts one line to `trading` (Michael's design); "cannot build" posts one alert to `alerts`.
- **A change from today:** today a failed re-screen keeps the current list ("A failed screen keeps the current list", `rescreen.ts`, by reading). Under this design that would trade a stale list for a whole session, so piece 5 replaces it with the hold (money code, group 1).
- **The other choice** at 8:45 is to fall back to the top names of the watch set checked only for price (question 2). Recommended: no fallback; it would trade an unchecked list.
- **`load afternoon` by its stop route** (after Michael's `stop` or `flatten`, `afternoonLoadList` in `worker.ts`): its list is a written list and clears the hold, as at a pause; it is Michael's own command, so it also clears it after an 8:15 failure. After an afternoon load window today's re-screen stands aside for the rest of the day (`rescreen.ts`, by reading); the pause hold is then not written at the later pause, so the day ends as today's afternoon load window does (question 14).
- **A restart before a pause list is written:** the window's start prices and volumes live only in memory, so a restart (a mid-day deploy) before the pause list is written loses them; the hold stays on for that session (fails closed). Each written list stores its reference prices with it, so the turn-down rule survives a restart.
- **A second guard (an option, not proposed in a piece):** a gate rule refusing any name not on the current list. It is a money-code change for Michael to approve (question 13).

### 4.4 "Turns down" (my proposal)

A listed name **turns down** when its live price, from the stream, falls more than Y percent below its reference price (the opening price for the 8:45 list; the window's start price for a pause list). Conservative ("sticky"): once turned down, it gets no new entries until the next list, even if it recovers. Aggressive ("while below"): blocked only while it is in the down band. A position already held in that name is not touched: its stop, take-profit, trail and close-out work as today. Data: the stream already carries every listed name, so this costs no request. Where: in the strategy, decided here (no signal for that name; not a gate refusal), with one run-log row when a name turns down (and, in "while below", one when it recovers), rather than a refusal row on every later uptick (MOD drew 211 refusal rows in one morning, measured 2026-12-09). Group 1.

## 5. The position cap (Design A)

- **Count:** symbols held plus symbols with an entry still working, not counting the signal's own symbol. The gate already makes a similar count for the governor (`gate.ts`, `setOpenSymbols`, by reading), but that one adds the signal's own symbol, so reused as it is a cap of 25 would act as 24; the build counts without it. "Working" must include an entry the gate has just sent before its cached view refreshes; the review checks this. A partly filled entry holds its slot; an entry cancelled with nothing filled frees it.
- **Rule:** a new entry is refused "open positions cap reached" while the count is at the cap. When a slot frees, the first signal that reaches the gate gets it (Michael's rule). The gate already handles its calls one at a time (`gate.ts`, by reading), so two signals cannot both take the last slot; a review must confirm this for the cap.
- **Refusal rows:** with the cap full, every uptick on the other names would refuse. Proposed: count these refusals and write one summary row a minute, not one row each.
- **Range 1 to 28:** a cap at or above the list size is allowed and simply does nothing, because one position per symbol is already a gate rule ("already holding this symbol", `limits.ts`, by reading); it is not a bad value. 28 is the most open symbols the fixed reserve of 80 covers (section 9.3).
- **Default 25:** the same largest exposure as today's 25-name list (25 times 250 dollars, 6,250 dollars at most at entry prices; measured peak exposure 5,805 dollars on Friday 2026-12-11 with 25 names, archive 14, "Friday 2026-12-11 end-of-day review (v63, 4d2635b; normal day; capped on 0.2%; exit pairs on; trail on uncapped; bracket stop 1% take 2%; R1 off; three sessions)"). With today's 25-name list a cap of 25 changes nothing until set lower. Michael's later step of 10 is a setting change.
- **Load days and the afternoon load window:** the cap does not apply there for now (load days unchanged, answer 7); question 8 covers whether it follows.
- Group 1. It can be built and paper-tested before the after-open list, on today's 25-name list with a smaller cap (section 11, piece 2).

## 6. Re-screens at 10:30 and 12:30

- **Window:** the last `RESCREEN_WINDOW_MINUTES` before each pause (default 15: 10:15 to 10:30 and 12:15 to 12:30 at today's pause settings), ending at least 10 s before the close-out starts (section 3.2), watched by the same snapshot rounds on the same watch set, while trading goes on. These are market-data requests, not trading requests (guess that the two buckets are separate; section 10).
- **Rule:** as at 8:45 with the window's start price as the reference: a trade in the window, up more than X over the window (and the hold rule within the window if on), the live price under the ceiling, ranked by IEX dollar volume within the window (the day bar's volume at the window's end less at its start, times the window's average price, the mean of its rounds' latest trades).
- **No delay:** the list is computed at the pause from data already in memory; it is written as soon as the account is flat and paused, by today's switch-while-flat steps (`rescreen.ts`, by reading), and posted at once. Today's re-screen reads daily bars at the pause and took 7.5 to 9.8 s (measured, 2026-12-09 and 2026-12-11); the new one needs no read at the pause.
- **The watch set is not rebuilt** at the pauses (it was tradable-checked at 8:15); a name that becomes untradable during the day is caught by the gate's order refusal, as today.
- **Why 15 minutes (guess):** long enough for a trend to show with 30 rounds of 30 s, short enough to describe the moment of the pause. The aggressive 10 reacts faster. Shadow mode compares how many names each window passes.
- Normal days only, as now.

## 7. How the settings are changed (answer 6)

- **Until the paper test passes:** deploy-time only, in `fly.toml`; a change needs a worker restart, so off hours (or by the mid-day routes with Michael's written yes).
- **After it passes (its own piece, group 1 and group 2):** Discord commands for the settings marked "command later" in section 2, for example `list at 8:50`, `list size 20`, `cap 10`, `trend aggressive`, `trend up 0.8`. As in the original's C2: any change either way until "Armed"; after "Armed", only the cautious direction until the list is sent (a later list time, a smaller list or cap, a higher X, a lower Y, a longer N, "sticky"); after the list is sent, no change that day except a lower cap. Each named in the reply and in `status`.

## 8. Load days and the afternoon load window (answer 7)

- **Now:** unchanged. A load day keeps the cheap-name screen at 8:15, its 30 names stream from Armed, the window opens at 8:45, no hold, no watch, no position cap. The after-open list never runs on a load day; tests will prove it.
- **"They follow normal days once this is built" (my reading, question 8):** after the normal-day paper test passes, a separate piece moves load days to the same watch-and-trend list, with their own watch set (the cheap-name band, 5 to 35 dollars) and the load window's start moved to the list time or the list time set no later than the window's start. With an 8:45 list and an 8:45 window start, the window's first minutes would go to warm-up.
- **Build note kept from the original:** `LOAD_SWITCH_DEADLINE_MIN` equals `SCREEN_MINUTES_BEFORE_OPEN` in `load-mode.ts` (by reading); the build must not move the `load on` deadline by accident.
- **The afternoon load window:** unchanged; whether it follows too is part of question 8.

## 9. How it works at 50 names live, against what paper can test at 30

The four review items each depend on a different setting. List size and the feed drive the stream's load (CPU, warm-up); the **position cap** drives the close-out and the reserve; signals and freed slots drive the trades-a-minute ceiling.

| Item | Driven by | Live at 50 names (SIP), cap 25 | What paper tests at 30 names (IEX) | Not testable on paper; what would measure it |
| :--- | :--- | :--- | :--- | :--- |
| 9.1 Fly CPU | stream prints a second (list size times print rate) and the watch's parsing | prints far more often on SIP (guess, tens of times IEX); CPU could pass the shared machine's baseline | CPU per print at 30 IEX names and the watch's cost (self-monitor rows, with prints counted a minute) | SIP print rates (a hard stop); an off-hours replay of a synthetic SIP-rate print stream through the worker's stream handler on the Mac gives a relative cost only |
| 9.2 The 12-print warm-up | print rate of each listed name after the list time | 12 SIP prints in seconds (guess), but 12 prints then cover much less time, so the strategy's signal means something else | time to the twelfth print per listed name after 8:45 on IEX | the SIP rate; the 12-print window needs its own review before live |
| 9.3 Close-out timing and the reserve of 80 | the position cap | at cap 25, the same as today (up to 25 positions) | close-outs at cap 25 and below; today's 25-position close-outs are measured | a cap above 28: in the existing close-out simulator, off hours, before any cap above 28 |
| 9.4 The 100-a-minute ceiling | signals times free slots | at cap 25, at most 25 entries at the list-time burst, then only as slots free | the burst after 8:45 and the steady rate at cap 25 and below | nothing at cap 25 or below; a higher cap would need the same simulator |

### 9.1 Fly CPU

- **By reading:** the machine is `shared-cpu-1x`, 512 MB (`fly.toml`).
- **Measured:** on IEX with about 20 names the worker used about 1 to 2 percent of one core (the original's section 7). On 2026-11-11 (a load day) Fly's CPU burst balance ran out at 10:22 and the machine was throttled 83 to 91 percent of the time until 10:30 (`self-monitor.ts` header, measured). Friday 2026-12-11: CPU steal (time taken away by Fly) at most 1.4 percent all day (archive 14, "Friday 2026-12-11 end-of-day review (v63, 4d2635b; normal day; capped on 0.2%; exit pairs on; trail on uncapped; bracket stop 1% take 2%; R1 off; three sessions)").
- **Guess:** a shared machine has a small guaranteed share of a core and runs above it on a burst balance (Fly documents this); SIP at 50 names could spend that balance in the first busy minutes, as on 2026-11-11.
- **What the watch adds on paper:** parsing about 300 snapshots every 30 s (guess: well under a percent of a core; the self-monitor rows in shadow mode measure it).
- **Live answer, if needed:** a larger machine size costs more each month; that is a money decision for Michael, not a new plan, and is not proposed now.

### 9.2 The 12-print warm-up

- **Measured once:** MOD had 12 prints and an uptick about 6 minutes after its stream started (2026-12-09), with some of those prints before the open; it says little about a name added at 8:45.
- **With an 8:45 list:** a new name's stream starts at 8:45 (S0) or earlier (S1), and the stream gives only prints after it subscribes. Liquid names may print on IEX every second or two (guess; an IEX price change about every 1.5 s was measured on 2026-11-05, on that load day's cheap names), so 12 prints could take 15 to 30 s; thin names longer. Shadow mode logs each name's twelfth-print time.
- **If warm-up is long (median over 2 minutes):** seed each new name's last 12 prints from one multi-symbol trades read at the list time (guess: one or two requests for 30 names; step 0 measures it). Group 1. Not proposed until shadow mode shows the need.

### 9.3 Close-out timing and the reserve of 80

- **Measured (Friday 2026-12-11):** the 12:30 close-out sold 25 positions, worst time without a stop 2.21 s, last sale at 6.25 s, confirmed flat at 10.75 s; the 10:30 close-out last sale 7.90 s, flat 11.86 s; the 2:45 close-out (12 positions) last sale 16.88 s (a leftover held by Alpaca 3.59 s). Pass rule held: 0 rate-limit answers, lowest remaining 169 against 80. Sources in archive 14: "Friday 2026-12-11 session 2 and second mid-day close-out review (12:30 PM CT; v63, 4d2635b; capped on 0.2%; exit pairs on; trail on uncapped; bracket stop 1% take 2%; R1 off)" and the end-of-day review named above.
- **By reading:** the reserve is a fixed 80 (`SAFETY_RESERVE`, `RESERVE_SCALING` false, `governor.ts`). Its comment records the simulator result that a full flatten draws about 34 plus 1 per open symbol below where the bucket started; with 8 for sustained load and 10 at the bottom, 80 covers 28 open symbols. That is why the cap's range stops at 28.
- **At 50 positions live** the same sum gives a reserve need of 34 + 50 + 8 + 10 = 102, against 80 (at 28: 34 + 28 + 18 = 80): a cap above 28 needs a reserve review (and the simulator run) first. The cap, not the list size, is what matters: a 50-name list with a cap of 25 sells at most 25.

### 9.4 The 100-a-minute ceiling

- **By reading:** the gate refuses past the day's approved trades a minute, never above 100 (`limits.ts`); entries also stop at the reserve (`governor.ts`).
- **With the cap:** in any minute, entries are at most the free slots plus the slots freed in that minute. At cap 25 the largest burst is 25 entries, right after the warm-up at 8:45; after that, entries follow exits. Measured: the highest accepted on Friday 2026-12-11 was 18 a minute with 25 names and no cap (the end-of-day review named above). So at cap 25 or below the 100 ceiling does not bind (guess for a busier day; the stored entries by minute measure it). Raising 100 stays a hard stop.

## 10. The request budget at the position cap

Two buckets. **Trading:** 200 a minute for account, order and position calls (measured 2026-11-02); entries may use it down to the reserve of 80. **Market data:** guess 200 a minute and separate (documented only; the code reads no market-data rate headers today, by reading). Snapshot batch size B: 20 measured; 100 a guess.

| Step | Market data requests | Trading requests | When |
| :--- | :--- | :--- | :--- |
| 8:15 bars | about 13 (today's read) | none | 8:15 |
| 8:15 tradable check, W = 300 | none | 1 (bulk list; guess) or 300 paced over about 2.5 minutes | 8:15, nothing trading |
| Watch 8:30 to 8:45, 31 rounds | W/B a round: 3 at B = 100, 15 at B = 20; so 93 to 465 in 15 minutes (6 to 31 a minute) | none | before entries once piece 3 is in; in shadow mode (piece 1, today's 8:40 first entries) it overlaps 5 minutes of live entries |
| Each pause window, 15 minutes | the same, 6 to 31 a minute | none | while trading, ending 10 s before the close-out |
| Close-out moved take-profits (today's code) | snapshot reads at each close-out (`latestQuotes`, by reading; count per close-out a guess, the market-data headers in step 1 measure it) | none | each close-out; no watch round runs then |
| Turn-down check | none (the stream) | none | all session |
| Entry burst after 8:45, cap C | none | up to C entries, each 1 order and with capped entries on at most 1 cancel of an unfilled rest: 2C by reading (50 at C = 25, 20 at C = 10), plus protective orders after partial fills (a fresh stop or an exit pair; guess, a few) | first minutes after warm-up |
| Steady state, cap C | none | entries as slots free (about 2 each); the periodic sync's order-list reads and lookups (guess: about 10 a minute; Friday's stored sync rows measure it); trail raises at most 36 a minute whatever C is (12 raises of 3 requests, `trail.ts`, by reading) | all session |
| Close-out, C open | none | about 34 + C below the starting point (the simulator figure above): 59 at C = 25, 44 at C = 10 | each pause and 2:45 |

- **At cap 25:** the measured anchor is 2026-12-09, with 25 names: the first minutes used 40 to 57 requests a minute and the lowest remaining was 180 (the C2 log, "Investigation 2: MOD above the cap"). A cap of 25 does not raise that; the estimate above (about 50 for the burst plus the sync and background reads) is consistent with it. Trail raises are near zero in the first minute (a position must gain first). If a burst ever reached the reserve, the governor holds entries there by design, so the cost is a delayed entry, never the reserve.
- **At cap 10:** about half of that.
- **A 50-name list with cap 25** costs the same trading requests as a 30-name list with cap 25: list size adds market-data and CPU cost, not trading requests.
- **Market data:** the watch is the main user, 6 to 31 a minute depending on B, beside the close-out's quote reads, which it never overlaps; under the guessed 200 either way. Step 1 logs the market-data rate headers to measure it.
- **Supabase:** one row per snapshot round would be 31 a window; proposed instead: one row per window with the summary and one with the list (guess: under 20 rows a day).

## 11. The build, in pieces (each with its review group; at least three rounds each)

| Piece | What | Group | Depends on |
| :--- | :--- | :--- | :--- |
| 0 | Step 0 measurements, off hours, read-only scripts (no worker change): snapshot batch sizes (60, 100, 200, 300 names); the bulk asset list (size, time, rate headers); market-data rate headers; the IEX day bar open against the first trade at or after the open for about 20 names of a past session; a multi-symbol trades read for 30 names; how many names pass the volume floor; the second-stream test (Michael's answer 8, with his bounds) | group 2 (tools that read with the paper key) | nothing |
| 1 | Shadow watch, logging only: the 8:15 pre-filter (bulk tradable check), snapshot rounds 8:30 to 8:45 and in each pause window (ending before the close-out), the would-be list with every skip and its reason, twelfth-print times of today's listed names, overlap with a provisional 30, market-data rate headers, self-monitor CPU. Changes nothing traded; runs in the background with its errors caught, so it cannot delay the pass, an entry or a close-out | group 2, and group 1 for the pause windows' timing (they share the endpoint the close-out reads) and for the morning rounds from 8:40 (they overlap live entries in shadow mode) | 0 |
| 2 | The position cap: the setting (default 25, which changes nothing on today's 25-name list), the gate refusal, the one-row-a-minute count | group 1 | nothing (can run beside 1) |
| 3 | The after-open list live: the "list pending" hold (G2), the list step at the list time (Fork A), the stream start (S1 or S0), the switch, the no-list paths of section 4.3, first entries after the list step, "off" returns today's behaviour, load days untouched; Discord: the 8:15 watch-set line, the list post with skips, the "no names qualify" line, the failure alert | group 1 and group 2 | 1 (its measurements), 2 |
| 4 | "Turns down": the strategy rule, both modes, its run-log rows | group 1 | 3 |
| 5 | Re-screens from the pause windows: the window watch while trading, the hold written again at each pause, the list at the pause from memory, posted at once; a failed or empty pause list keeps the hold (replacing today's "keeps the current list"); only on a normal day with `LIVE_LIST_TIME` not "off" (with "off", today's re-screen unchanged); a `load afternoon` list clears the hold | group 1 and group 2 | 3 |
| 6 | Discord commands for the settings, after the paper test passes (answer 6) | group 1 and group 2 | paper test of 3 to 5 |
| 7 | Load days follow normal days, after Michael's go (question 8) | group 1 and group 2 | 6 |
| 8 | Live readiness at 50 names (not built; all hard stops or money decisions): a reserve review for caps above 28, CPU at the SIP rate, the 12-print window's review, `MAX_LIVE_LIST_SIZE` in `config.ts` raised to the 50 ceiling for SIP only (the stream's own 30-name limit applies only on IEX) | group 1 when built | Michael |

Order: 0, then 1 and 2 side by side, then 3, 4, 5, the paper test, then 6 and later 7. Pieces 3 to 5 could be one release if their reviews pass together; smaller pieces are easier to review.

## 12. Paper test plan

Every step keeps the standing pass rule: 0 rate-limit answers, lowest remaining above the reserve of 80, flat at every close-out, no deploy or restart in market hours. Pass criteria are written before the test.

**Step 0 (off hours, piece 0).** Pass: each measurement recorded (answered or refused, time, names returned). Every script's tries are bounded: at most 3 tries a request, waits 2 s then 8 s, a hard exit at 3 minutes. The second-stream test as Michael bounded it (limited tries, growing waits, the worker's stream untouched, read only): at most 3 connection tries in all, waits 5 s then 15 s, each connection held at most 30 s, subscribing to 1 name; run only on a day with no session (a weekend or holiday, checked by the script against Alpaca's calendar and clock), when the worker's streams are off (both the price stream and the trading-updates stream run only from Armed to the close, by reading, `worker.ts`); the script cannot see the worker's connections, so it relies on that schedule, and the Fly log reader shows the worker's log lines before and after (a Fly check under CLAUDE.md's Fly exception, read only). Pass: whether a second connection is refused (guess: error 406) and whether the first is dropped, recorded.

**Step 1, shadow (piece 1, at least 3 normal days and 1 load day).** Pass:
- the watch-set row at 8:15 and the would-be list row within 10 s of 8:45 and of each pause on every normal day; nothing on the load day;
- no change in the worker's pass timings or the gate's decision times around 8:30 to 8:45 against the days before; an off-hours test where the watch hangs and fails shows the pass going on;
- the mid-day close-outs unchanged against earlier days: time to last sale, time to confirmed flat, worst time without a stop, and no failed or timed-out quote read of the moved take-profit; no watch round during a close-out (by the rows' times);
- 0 market-data refusals (429); market-data rate headers logged;
- the measurements filled in: names passing the floor, names passing X and N at each window (both presets computed), twelfth-print times, overlap with the provisional 30, CPU per print and for the watch;
- on a gap day like MOD's, the would-be list leaves the gapped name out.

**Step 2, the position cap (piece 2, at least 2 normal days, on today's list).** Pass: the count of held plus working symbols never above the cap (stored orders and positions); refusals counted once a minute; close-outs flat; cap at 15 on day 1, 20 on day 2 (values below the 25-name list, so the cap is exercised).

**Step 3, the after-open list (pieces 3 and 4, at least 3 normal days).** Pass:
- the list post within 15 s of 8:45, with skips; no entry before the list step finished; every entry's name on the new list;
- no new entry in a name after it turned down (by its logged price and the "sticky" rule); held positions in it managed as before;
- the cap held; the "no names qualify" line on any such session, with no entries;
- every listed name's twelfth-print time reported (a slow name is reported, not a failure, for the first days);
- 0 "position limit smaller than one share" refusals for names under the ceiling at 8:45, except names that rose later (reported with their price path);
- the 10:30 and 12:30 re-screens as before (piece 5 not yet in).

**Step 4, re-screens from the windows (piece 5, at least 2 normal days).** Pass: the pause list written within 15 s of flat and posted at once; built from the window's data only (its row shows the window's first and last round, the last at least 10 s before the close-out); the close-outs unchanged against earlier days (as in step 1); trading resumes only on `go`; an empty pause list (by an off-hours clock-set test if no day has one) keeps entries held.

**Step 5, aggressive preset (2 normal days).** Pass as step 3, with the number of names listed and entries compared against the conservative days.

**Step 6, a load day.** Pass: today's load-day behaviour exactly; no hold, no watch, no cap.

**Clock-set tests off hours (pieces 3 and 5), one for each case:** with `LIVE_LIST_TIME` "off", no hold is written at Armed or at a pause and today's re-screen runs unchanged; on a load day, no hold at all; `load afternoon` at a pause on a normal day writes its list, clears the hold and its window trades as today; an empty and a failed pause list keep the hold through `go`.

**Not testable on paper in market hours:** a restart between Armed and the list time; a list step that runs past the first entry time. Both by clock-set tests off hours (as in the original's section 11).

## 13. Every guess, and what would measure it

- How many names pass the 100 million dollar floor: count them from the last session's daily bars, off hours (step 0).
- The most names one snapshot request takes (20 measured): one request each of 60, 100, 200, 300 names (step 0).
- The market-data limit of 200 a minute and that it is separate from the trading bucket: market-data rate headers on every response (step 1).
- That the bulk asset list is one request of a few megabytes, and which bucket it draws on: one read off hours with its rate headers (step 0).
- That the IEX day bar's open is the first IEX trade at or after the open: compare for about 20 names of a past session (step 0).
- That the SIP day bar's open is the official open: documented only; testable only with SIP (a hard stop).
- IEX as about 2.5 percent of volume, and how weak an IEX dollar-volume rank is: compare IEX and SIP volume of the watch set for a past session, off hours.
- How many names pass X and N with each preset, at 8:45 and in each window: shadow mode.
- How often a dip between two 30 s rounds is missed by the hold rule: compare with IEX minute bars of the window afterwards, in shadow mode.
- Warm-up after 8:45 (15 to 30 s for liquid names): twelfth-print times in shadow mode.
- That a multi-symbol trades read can seed 30 names in one or two requests: step 0.
- Overlap between the provisional 30 (S1) and the final list: shadow mode.
- The protective orders after partial fills in an entry burst ("a few"): stored orders in step 3.
- Fly's burst behaviour (a small guaranteed share of a core plus a burst balance; documented by Fly): the metrics token's burst balance readings in the reviews, against the self-monitor rows.
- The watch's CPU (well under a percent) and CPU per print: self-monitor rows with prints counted, in shadow mode.
- SIP print rates, tens of times IEX, and the stream unlimited on the paid plan: documented only; a hard stop to test.
- That the cap does not let two signals take the last slot: the group 1 review and a test with two signals in the same moment.
- That 100 a minute does not bind at cap 25 on a busy day: stored entries by minute in step 3.
- The periodic sync's requests a minute (about 10): Friday's stored sync rows.
- How many snapshot reads each close-out makes: market-data headers in step 1.
- That a second IEX stream connection is refused (406): the step 0 test.
- That the hold rule's 5 minutes and X of 1.0 are "conservative" in practice: the strategy chat's call, with shadow mode's counts.
- Supabase rows (under 20 a day): count in shadow mode.

## 14. Questions for Michael (one list)

1. The hold before the list: G2, a "list pending" hold the gate honours until the list is written (recommended), or G1, the first-entry clock with a margin?
2. If the list cannot be built at 8:45 (after two retries): no entries until the first mid-day pause (recommended), or fall back to the top of the watch set checked only for price?
3. The stream before the list: S1, the top 30 of the watch set from Armed, kept warm (recommended), or S0, the stream starts at 8:45?
4. The watch set: the top 300 by average dollar volume, floor 100 million dollars a day averaged over the sessions in today's 12-calendar-day read (about 8): agreed, or other values?
5. The rank: IEX dollar volume since the open (at a pause, within the window): agreed, or another measure?
6. An upper limit on the upswing (for example skip names more than 5 percent above the open, often news or halts)? Not in your design; not proposed unless you want it.
7. "Turns down": more than Y percent below the reference, sticky until the next list (conservative), or blocked only while below (aggressive)?
8. Load days "follow normal days once this is built": does that mean the same watch-and-trend list on the load day's cheap-name band, with the load window starting at the list time (or the list time no later than 8:45)? And the afternoon load window: unchanged, or the same?
9. The step 0 reads, including the approved second-stream test: in which off-hours session should they run (they need a short read-only script, group 2)?
10. The position cap's range stops at 28 until a reserve review: agreed?
11. Defaults on paper: list size 30 with cap 25 (proposed, so the cap is exercised), or keep today's 25 names?
12. A `go` after an empty or failed pause list: it ends the pause but nothing is entered until the next list (proposed), or should `go` be refused with a reply?
13. A second guard in the gate (refuse any name not on the current list): wanted? It is a money-code change; not in any piece unless you say so.
14. After a `load afternoon` window at the 10:30 pause, the 12:30 pause: as today (the re-screen stands aside for the rest of the day), or should the window-based list resume at 12:30?

Paper trading only. Research input for a human decision, never an instruction to act.
