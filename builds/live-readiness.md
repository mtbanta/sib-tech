# Live readiness (stack C)

Every item on record that must be done, answered or decided before any live trade, with its status and where it is recorded. Written on Tuesday 2026-12-22 (evening) at Michael's request: "builds/live-readiness.md (document only): every item that must be done before any live trade, each with its status and where it is recorded, including builds/live-test-checklist.md and Alpaca's open questions. This is planning only; no move toward real money." (entry 235 of `builds/c2-decisions-in-force.md`).

**This is planning only.** Trading is paper only. Nothing here opens an account, buys a plan, or allows live keys or a live endpoint. Each of those is a hard stop that needs Michael's yes (CLAUDE.md, "Build override", "Hard stops"). A finished list would not be that yes. Research input for a human decision, never an instruction to act.

**How to read it.** "Entry" means an entry of `builds/c2-decisions-in-force.md`; "archive" means `builds/build-c2-log-archive-<n>.md`. The status is as of 2026-12-23; rows 1, 2, 3, 5, 8 and 12 were updated on 2026-12-24. The statuses:
- **Open:** nothing settles it yet. "Open for live" means paper has shown it and a live account has not; "Partly answered" means the row says what is left.
- **Built, not live:** reviewed code that no release carries yet.
- **Waiting for Michael:** his answer comes first.
- **Later:** can only be done once a live account or the full price feed exists.

**Where it stands:** none of the items below is finished. In section 1, rows 1 and 5 are live on paper since v81 and rows 2 and 3 since v82 (both 2026-12-24); no session has traded on either release yet. Nothing else on the list is settled for live. Row 8's known route and the small gap found on 2026-12-23 are both fixed on paper (the second since v82). Rows 11 and 15 have held in every judged paper case, but no live account has shown them. Some items appear twice, once as a check and once as a question to Alpaca, and each says so.

## 1. Code to have in place first

Rows 1 to 4 come from Michael's decisions. Row 5 is his yes to a proposal in which the builder wrote "before any live trading".

| # | Item | Status | Recorded in |
|---|---|---|---|
| 1 | A negative share count (a short position) is detected and alerted, and the close-out counts it as not covered. "They must be in place before any live trade." | Live on paper since v81 (2026-12-24, 12:11 PM CT; no session traded on it yet). Group 1 PASS (`4dfd76c`) | Entry 212; checklist item 3 |
| 2 | A close-out try that starts in the last 5 minutes checks the market clock again before each market sale, for at most 2 seconds in total a sale; after that the worker's own clock decides. "Before any live trading." | Live on paper since v82 (2026-12-24, 2:03 PM CT; no session traded on it yet). Group 1 PASS (`96824a1`) | Entries 226, 229 and 230 |
| 3 | Once fired, the daily loss stop stays in charge for the rest of the day after a `stop` or `flatten`, until `resume`, and the `stop` reply says so. "Before any live trading." | Live on paper since v82 (2026-12-24; no session traded on it yet). Group 1 PASS at `6ba95cf`, wording fixes group 2 PASS (`e9fa441`) | Entries 227, 229 and 234 |
| 4 | Capped entries wait 3 seconds to fill instead of 5, with the cushion and cap tuned to help fills ("for example signal plus 0.1%, at most 0.5%"). Paper stays at 5 | Open. Recorded with no code, as he asked. It is money code: group 1 | Entry 155, item 5 |
| 5 | The emergency close-out (used near the close when the database is down or the main loop is stuck) keeps trying, with growing waits up to a fixed number, when its first tries fail | Live on paper since v81 (2026-12-24; never needed yet). Group 1 PASS (`d2d6aba`) | Entry 225, item 1; archive 34, "The too-large refusal tests"; archive 35, "The emergency close-out's further tries" |

## 2. Design points Michael still has to decide

| # | Item | Status | Recorded in |
|---|---|---|---|
| 6 | Whether to build the close-out's view age change (a fresh read when the first one is over 4 seconds old). His words: "it goes to the backlog, to revisit before live sizes" | Waiting for Michael when live sizes come up. Not built | Entry 204, decision 4 |
| 7 | An unexpected position carried from an earlier day: today the stack sells everything, today's own positions included. Since the moved take-profits (kept for this sale on 2026-12-08), a position whose exits are both whole keeps its stop until its sale starts to fill; the others, and any move that does not fill, still have their exits cancelled first. He may want only the unexpected one sold. "To revisit before any real money" | Waiting for Michael. Stays as it is for now, by his choice of 2026-12-23 | `builds/build-c-log.md`, "Michael's decisions after review round 3"; PROJECT_STATE.md, "Open Issues"; entry 143, item 4; entry 238; `stacks/cyrus/src/worker.ts`, `carriedPhase`, and `moved-take-profit.ts`, first lines |
| 8 | Once a newer entry opens in a stock, an older leftover's unprotected shares in it could stop being watched. The route found on 2026-12-15 was closed by a narrower rule: a record counts as "position gone" only when the positions read started at least 10 seconds after the fill | Both known gaps are fixed on paper. The narrower rule: group 1 PASS, live since v73 (2026-12-15). A trace on 2026-12-23 found a small gap left: if an exit sells while its entry is still filling, the record could close before the entry's last shares arrive (never seen). Its fix, approved in entry 240, is group 1 PASS (`1b5e477`) and live since v82 (2026-12-24; no session traded on it yet). The other ways left need wrong or missing Alpaca data, a worker clock at least 10 seconds ahead, or a buy by hand; all are pinned by tests, reviewed with the fix. The watch-by-entry-id change stays dropped. Not marked "before live" on record; the builder lists it because it is about shares without a stop | Entries 191, 192, 238 (pick 1) and 240; entries 73 and 190 (the dropped change); archive 25, "The narrowing, group 1 round 2"; `builds/claude-md-archive-1.md`, the state of 2026-12-15 (3:15 PM); `stacks/cyrus/src/risk.ts`, `syncOrders` |
| 9 | A short position is closed by Michael by hand; the stack has no order that buys to cover. Whether that is still right with real money | Decided: by hand only, no buy-back script (2026-12-23). The builder suggests asking once more before live | Entries 212 and 239 |

## 3. The live test checklist

All four items of `builds/live-test-checklist.md`, which stays the place where their status is kept.

| # | Item | Status | Recorded in |
|---|---|---|---|
| 10 | Shorting is off on the live account, read again once it is set up | Later (there is no live account). The paper account was read on 2026-12-17: shorting off, no borrowing | Checklist item 1; entry 212; archive 30, "The short-position check, part 3" |
| 11 | Moving a take-profit or raising a stop keeps the two exit orders linked at Alpaca, so one cancels the other | Open for live. On paper it has held in every judged case. Moved take-profits: 12 of 12 trial moves sold (2026-11-17 and 18), and Alpaca then cancelled the stop itself in 11 (in the twelfth a partial fill had already ended the stop before the move); 57 of 57 close-out moves on 2026-12-23, the stop cancelled by Alpaca each time. Raised stops: 282 sales passed and none failed on the eight December days with a count in the log; 11 more were left "not settled" (8 of them because the sale or trigger came late), and 27 on 2026-12-02 were counted under an older reading. An exit pair's moved limit has held in at least nine cases (UMC on 2026-11-23, KMX twice on 2026-12-17, DAL on 2026-12-18, BSX, CMG, DXCM and RIVN on 2026-12-21, BP on 2026-12-22). Thin or missing on paper: an exit pair's moved stop (one trial, APG on 2026-11-23, held), and a cancel sent while a raise is on its way (never run, he dropped that trial on 2026-12-02; none seen on the days watched). Exit pairs' stops are never raised, by his rule. By his decision no further paper test is run; it is checked again at the first live trade | Checklist item 2; entries 86, 212, 238 (pick 2) and 239; archive 1, "The one-position paper tests", "The take-profit and raise-the-stop paper trials" and "Exit pair paper trials"; archive 2, "The trailing-stop trial, run"; archive 4, "Extra item 2: K7 watch"; archive 30, "The rest of the close-out"; archives 31, 32 and 35, the 10:30 close-outs; the daily reviews' "live K1" counts |
| 12 | The two short-position fixes are in place | Live on paper since v81, 2026-12-24 (item 1 above) | Checklist item 3 |
| 13 | Alpaca refuses a sell larger than the holding on an account with shorting off | Open, on paper and live: no real case of a sell above the holding is on record. The simulator refuses it. The nearest real case is a refusal on paper on 2026-11-17 (403, "insufficient qty available") because open exit orders held the share, not because the sale was too large. A paper test script is written (group 1 PASS) but on hold, not scheduled: he decides on it after Alpaca answers (item 16) | Checklist item 4; entries 222, 238 (pick 2) and 239; archive 1, "The one-position paper tests" |

## 4. Alpaca's open questions

What only Alpaca, or a test at Alpaca, can settle. No question has been sent for this list. Drafts are written (`builds/questions-to-alpaca-and-anthropic.md`; entry 238, pick 4); Michael sends them.

| # | Question | Status | Recorded in |
|---|---|---|---|
| 14 | In a very fast market both exits of one entry may fill before the cancel lands (Alpaca support, 2026-12-17). Does the account's no-shorting setting stop the second fill? | Open, not asked yet | Archive 30, "The short-position check, part 3" |
| 15 | Do the two exits stay linked after one of them is replaced? (item 11) | Open for live, not asked yet. On paper they stayed linked in every judged case (item 11) | Checklist item 2; entries 238 (picks 2 and 4) and 239 |
| 16 | Is a sell larger than the holding always refused with shorting off, for limit and market orders, and what does the refusal say? (item 13) | Open, not asked yet; the draft asks all of it. The paper test waits for the answer (item 13) | Checklist item 4; entries 238 (picks 2 and 4) and 239 |
| 17 | How does Alpaca report a short: as a negative share count, or only by its `side` field? The fixes of item 1 assume a negative count | Open, not asked yet; a recorded real case would settle it too. Whether to add it to the checklist is waiting for Michael | Archive 30, the review notes on `e6bc0b4`; archive 35, "Item 7(d) of the handoff above" |
| 18 | When a take-profit fills in part, does a live account cancel the stop, as paper did about 2 ms later on 2026-11-04 (655 times) and still does, or resize it and keep it live, as Alpaca documents? The stack protects the rest either way | Open for live. On paper it is settled: also 38 close-out moves on 2026-12-16 and 32 on 2026-12-17 | Archive 1, "Checks before fix 1"; archives 28 and 30, the close-outs' "Time without a stop" lines |
| 19 | Do Alpaca's terms, and the exchanges', let his own program use real-time prices with no person watching, and does that count as "non-display use" with its own price? | Open, not found either way | PROJECT_STATE.md, "Open Issues" (runs 1 and 3) |
| 20 | Why does Alpaca hold market sales for several seconds near the close, and does a live account do the same? Measured on paper only | Open. No documentation was found. The wait was 11.5 to 16.3 seconds at 2:55 (38 sales) and a median of about 3 seconds, at most 6.25, at 2:45 (33 sales, 2026-11-17 to 20). It is not only near the close: orders were also held 2 to 7 seconds around 9:00 on some days, and one entry 13.9 seconds at about 8:36 on 2026-11-25. Close-outs now rarely need a market sale, because they move the take-profits | `builds/c2-proposal-close-position.md`, sections 4 (F8) and 9; archive 1, "Alpaca's hold at 2:30 against last week's 2:45" and "Priority: the fresh-stop pause and the fresh-stop times"; archive 32, "Anything not as designed" |
| 21 | Can he get a key that trades but cannot change the account's borrowing cap? The stack's own key can change it, so the cap "stops accidents, not software that changes it on purpose" | Partly answered: Alpaca's sign-in for outside programs (OAuth) has separate permissions for trading and for changing account settings. Open: whether he can use it for his own account. The code never raises it past the approved cap | `runs/run-3-deliverable.md`, sections 3.2 and 13 (item 8); `runs/run-3-notes-brokers.md`, BK-16 |
| 22 | Does a new account under 25,000 dollars get the 4 times intraday class by default? | Open. It matters only if the live account may borrow | `runs/run-3-deliverable.md`, section 13 (item 8) |
| 23 | Does "commission free" apply to margin accounts as it is written for cash accounts? | Open. It matters: Alpaca's account page says every account opens as a margin account | The same, section 13 (item 8); `runs/run-3-notes-brokers.md`, BK-42 |
| 24 | Does Alpaca accept fractional shares with a bracket order? Its documentation suggests not. Whole shares only until settled | Open. Not needed while the stack trades whole shares; one paper test, with his approval, would settle it | PROJECT_STATE.md, "Open Issues" |
| 25 | How many price streams may run at once on one login? This matters only when stack D exists | Partly answered: on 2026-12-13 a second stream on the same paper key was refused (error 406, "connection limit exceeded"), and Alpaca's page says most users can have only one. Open: two keys of two accounts under one login, and the paid plan. Nothing to do now | `builds/build-c-log.md`, Alpaca support's reply, "What it settles and what it leaves open"; archive 18, "The off-hours second-stream test, step 0"; `runs/run-3-notes-brokers.md`, BK-16 |

Already answered: a paper-only login gets the IEX feed only, and the full feed needs a live account and the paid plan (Alpaca support; CLAUDE.md, "Rulings after piece 0").

## 5. The full price feed

A forum reply under an Alpaca staff name says the free feed "should generally not be used for live trading decisions" (`builds/build-c-log.md`, source A16), and the C2 brief says "Algo Trader Plus comes with real money".

| # | Item | Status | Recorded in |
|---|---|---|---|
| 26 | The paid plan (Algo Trader Plus, 99 dollars a month when read on 2026-12-03) on a login with a live account | Later. Two hard stops: a new paid plan, and a live account | CLAUDE.md, "Rulings after piece 0"; `builds/c2-proposal-2026-12-03-wider-universe.md`, section 5 |
| 27 | The strategy's 12-price window covers far less time on the full feed, so its signal means something else. The builder's proposal says it "needs its own review before live" | Open | `builds/c2-proposal-2026-12-13-screen-after-open-revised.md`, item 9.2 |
| 28 | Settings shaped by the free feed: the load screen's ranking, the summary's labels, and the live lists built after the open and at the pauses, which rank by the free feed's dollar volume. The after-open list's opening price: his design says the official open on live (entry 166). Paper uses the free feed's day-bar open, kept for now (entry 214); that the full feed's day-bar open is the official open is a guess. The 30-second quote age is no longer used, and the trade-price fallbacks only label the records: since 2026-12-08 every close-out move is priced at the stop plus 2 cents | Open. Stays as it is for now, by his choice of 2026-12-23 | `builds/c2-proposal-2026-12-03-wider-universe.md`, section 5; `builds/c2-proposal-2026-12-13-screen-after-open-revised.md`, section 3.2; entries 142, 143 (item 3), 166, 168, 214, 215 and 238; `stacks/cyrus/src/moved-take-profit.ts`, `MOVE_PRICE_ALL_AT_FLOOR` |
| 29 | Whether the Fly machine keeps up, and the stream's two unhandled errors (405, 407). Not measured: on the free feed it uses 1 to 2 percent of a core | Later (needs the feed, or a replay) | The same section; the 2026-12-13 proposal, item 9.1 |

## 6. Rules and terms outside the code

| # | Item | Status | Recorded in |
|---|---|---|---|
| 30 | Anthropic's terms. Do they allow a personal trading agent on this plan? May the account owner be the "qualified person" who reviews? The orders are chosen by fixed code with no language model, but Claude builds and reviews the stack. Twelve yes or no questions are written, updated on 2026-12-23, and no answer is on record | Open: the draft is written and not sent; Michael sends it. An answer in writing is needed | `builds/questions-to-alpaca-and-anthropic.md`; PROJECT_STATE.md, "Open Issues"; `runs/run-3-deliverable.md`, section 11.3 (the older twelve); entry 238 (pick 4) |

## 7. The step to live itself

These follow from the hard stops in CLAUDE.md. None may start without Michael's yes, and none is planned or scheduled.

| # | Item | Status | Recorded in |
|---|---|---|---|
| 31 | A live account, opened and funded by Michael | Later. A hard stop | CLAUDE.md, "Hard stops" |
| 32 | Code that can reach a live account. The paper address is fixed in the code on purpose, with no setting to change it, so going live needs a code change with its own group 1 review | Later. A hard stop | `stacks/cyrus/src/config.ts` and `alpaca-trading.ts`, first lines; CLAUDE.md, "Paper only, with no exceptions" |
| 33 | Limits for real money: position size, the daily loss limit, orders a minute, the borrowing cap, the most positions at once. Every value approved so far is for paper | Waiting for Michael. Raising any beyond what he approved is a hard stop | CLAUDE.md, "Hard stops" |

## 8. The builder's suggestions (not on record as required; for Michael to accept or refuse)

- **S1.** Have a real trading strategy first. The current one is a deliberately meaningless placeholder that proves the plumbing (CLAUDE.md, "Tech stack"). On record the strategy is the next phase (ruling of 2026-11-17), but not a condition for live.
- **S2.** Finish and judge the paper comparison of the two stacks first. On record stack D comes after stack C passes, but not that it must come before real money.
- **S3.** Measure again on live the figures the 5-second rule and the close-out design rest on. Paper fills are a simulation: Alpaca says they leave out market impact, delays and queue position (archive 1, the paper trading notes).
- **S4.** If Michael ever approves live trading, make the first day very small (one share, few stocks), with Michael watching, and check items 10, 11, 13, 17 and 18 on it.
- **S5.** Write down what is done if the worker, Fly or the database fails while real positions are open, including closing them by hand at Alpaca. Accepted by Michael on 2026-12-23 (entry 238, pick 3). Written and in `main` (group 2 PASS, round 3): `builds/runbook-failure-with-positions-open.md`. Selling by hand has not been rehearsed.
- **S6.** Send Alpaca the questions of section 4 in writing. Accepted by Michael on 2026-12-23 (entry 238, pick 4), together with the questions to Anthropic. Drafted and in `main` (group 2 PASS, round 2): `builds/questions-to-alpaca-and-anthropic.md`; not sent, Michael sends them. Rows 14 to 21 and 23 are in the main Alpaca message; rows 22, 24 and 25 are in an optional second one.

## Keeping this file current

Each item's own record is the authority; this file points to it. When an item changes, its record is updated first, then its line here. A new decision with the words "before live" adds a line. A row is checked against later decisions and today's code, not only against the record it cites.

## Changed on 2026-12-23

Michael asked for every row to be checked against the decisions file and the code. These changed (old status, then new):

- **2:** built, not live, unchanged; the 2-second limit on the clock checks is added.
- **7:** "cancels their stops" for all positions; now only where the take-profit cannot be moved or does not fill. Still waiting for Michael.
- **8:** waiting for Michael, narrower rule not built; now approved, built and live since 2026-12-15, with a one-line fix proposed for a small gap that is left.
- **9:** decided for now; now decided as by hand only, with no buy-back script (entry 239, that evening).
- **11:** open, "nothing proves it"; now held in every judged paper case, open for live. That evening Michael decided against a further paper test (entry 239).
- **13:** open, a guess; still open, with the nearest real case named. The paper test is written but on hold until Alpaca answers (entry 239).
- **15:** open, not asked; now held on paper, open for live, the question drafted and not sent.
- **16:** open, not asked; still open, the question drafted and not sent; it now also asks about limit and market orders and the refusal's words (entry 239).
- **18:** open, paper seen on one day; now settled on paper, open for live.
- **20:** near the close only; now also seen near the open and around 9:00, with the measured times. Still open.
- **21:** open; now partly answered (separate permissions exist, whether he can use them is not known).
- **23:** "if the live account is a margin account"; now it matters, since every account opens as one. Still open.
- **25:** open; now partly answered (a second stream on the same key was refused).
- **28:** the quote age and trade-price fallbacks counted as settings that matter; now the first is unused and the second only labels records; the lists built after the open, and his design's official opening price on live, are added. Still open.
- **30:** no record of sending; now an updated draft is written, not sent.
- **S5:** a suggestion; now accepted by Michael, written and in `main`.
- **S6:** a suggestion; now accepted by Michael, the questions drafted for him to send.

The introduction to section 4, the status date, the meaning of the statuses, "Where it stands" and "Keeping this file current" were brought up to date with them, and items 2 and 4 of `builds/live-test-checklist.md` were corrected. Every other row was checked and stands. By Michael's choice of 2026-12-23 (entry 238), rows 4, 6, 7, 24, 27, 28 and 29 stay as they are for now: nothing is built for them.
