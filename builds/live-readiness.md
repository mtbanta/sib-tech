# Live readiness (stack C)

Every item on record that must be done, answered or decided before any live trade, with its status and where it is recorded. Written on Tuesday 2026-12-22 (evening) at Michael's request: "builds/live-readiness.md (document only): every item that must be done before any live trade, each with its status and where it is recorded, including builds/live-test-checklist.md and Alpaca's open questions. This is planning only; no move toward real money." (entry 235 of `builds/c2-decisions-in-force.md`).

**This is planning only.** Trading is paper only. Nothing here opens an account, buys a plan, or allows live keys or a live endpoint. Each of those is a hard stop that needs Michael's yes (CLAUDE.md, "Build override", "Hard stops"). A finished list would not be that yes. Research input for a human decision, never an instruction to act.

**How to read it.** "Entry" means an entry of `builds/c2-decisions-in-force.md`; "archive" means `builds/build-c2-log-archive-<n>.md`. The status is as of 2026-12-22. The statuses:
- **Open:** nothing settles it yet.
- **Built, not live:** reviewed code that no release carries yet.
- **Waiting for Michael**, **Alpaca** or **Anthropic:** that answer comes first.
- **Later:** can only be done once a live account or the full price feed exists.

**Where it stands:** none of the items below is finished. Four pieces of code are built and reviewed but not live (section 1). The rest is open.

## 1. Code Michael has said must be in place first

| # | Item | Status | Recorded in |
|---|---|---|---|
| 1 | A negative share count (a short position) is detected and alerted, and the close-out counts it as not covered. "They must be in place before any live trade." | Built, not live. Group 1 PASS, in `main` (`4dfd76c`); it goes live with the switch-back after Thursday 2026-12-24's close | Entry 212; checklist item 3 |
| 2 | A close-out try that starts in the last 5 minutes checks the market clock again before it sells. "Before any live trading." | Built, not live. Group 1 PASS (`close-clock-check-2026-12-22`, `96824a1`); merged after the switch-back | Entries 226 and 229 |
| 3 | Once fired, the daily loss stop stays in charge for the rest of the day after a `stop` or `flatten`, until `resume`, and the `stop` reply says so. "Before any live trading." | Built, not live. Group 1 PASS at `6ba95cf`, wording fixes group 2 PASS (`loss-stop-stays-2026-12-22`, `e9fa441`); merged after the switch-back | Entries 227, 229 and 234 |
| 4 | Capped entries wait 3 seconds to fill instead of 5, with the cushion and cap tuned to help fills ("for example signal plus 0.1%, at most 0.5%"). Paper stays at 5 | Open. Recorded with no code, as he asked. It is money code: group 1 | Entry 155, item 5 |
| 5 | The close-out's view age change (a fresh read when the first one is over 4 seconds old). "To revisit before live sizes" | Open. In the backlog, not built | Entry 204, decision 4 |

## 2. Design points Michael still has to decide

| # | Item | Status | Recorded in |
|---|---|---|---|
| 6 | An unexpected position carried from an earlier day: today the stack sells everything, today's own positions included, and cancels their stops. He may want only the unexpected one sold. "To revisit before any real money" | Waiting for Michael | `builds/build-c-log.md`, "Michael's decisions after review round 3"; PROJECT_STATE.md, "Open Issues" |
| 7 | Once a newer entry opens in a stock, an older leftover's unprotected shares in it stop being watched. A route to this was found and is pinned by a test; a narrower rule is proposed and not built | Waiting for Michael. Not marked "before live" on record; the builder lists it because it is about shares without a stop | PROJECT_STATE.md, "Open Issues"; archive 24, "Question 1, group 1 round 3" |
| 8 | A short position is closed by Michael by hand; the stack has no order that buys to cover. Whether that is still right with real money | Decided for now (fix 3 is held). The builder suggests asking again before live | Entry 212 |

## 3. The live test checklist

All four items of `builds/live-test-checklist.md`, which stays the place where their status is kept.

| # | Item | Status | Recorded in |
|---|---|---|---|
| 9 | Shorting is off on the live account, read again once it is set up | Later (there is no live account). The paper account was read on 2026-12-17: shorting off, no borrowing | Checklist item 1; entry 212; archive 30, "The short-position check, part 3" |
| 10 | Moving a take-profit or raising a stop keeps the two exit orders linked at Alpaca, so one cancels the other | Open. The code assumes it; nothing proves it | Checklist item 2; entry 212 |
| 11 | The two short-position fixes are in place | Built, not live (item 1 above) | Checklist item 3 |
| 12 | Alpaca refuses a sell larger than the holding on an account with shorting off | Open. The simulator refuses it; that Alpaca does is a guess | Checklist item 4; entry 222 |

## 4. Alpaca's open questions

What only Alpaca, or a test at Alpaca, can settle. No question has been sent for this list.

| # | Question | Status | Recorded in |
|---|---|---|---|
| 13 | In a very fast market both exits of one entry may fill before the cancel lands (Alpaca support, 2026-12-17). Does the account's no-shorting setting stop the second fill? | Waiting for Alpaca | Archive 30, "The short-position check, part 3" |
| 14 | Do the two exits stay linked after one of them is replaced? (item 10) | Waiting for Alpaca, or a test | Checklist item 2 |
| 15 | Is a sell larger than the holding always refused with shorting off? (item 12) | Waiting for Alpaca, or a test | Checklist item 4 |
| 16 | How does Alpaca report a short: as a negative share count, or only by its `side` field? The fixes of item 1 assume a negative count | Waiting for Alpaca, or a recorded real case. Whether to add it to the checklist is waiting for Michael | Archive 30, the review notes on `e6bc0b4`; archive 35, "Item 7(d) of the handoff above" |
| 17 | Do Alpaca's terms, and the exchanges', let his own program use real-time prices with no person watching, and does that count as "non-display use" with its own price? | Open, not found either way | PROJECT_STATE.md, "Open Issues" (runs 1 and 3) |
| 18 | Why does Alpaca hold market sales for several seconds near the close, and does a live account do the same? Measured on paper only | Open. No documentation was found | `builds/c2-proposal-close-position.md`, sections 4 (F8) and 9 |
| 19 | Does Alpaca accept fractional shares with a bracket order? Its documentation suggests not. Whole shares only until settled | Open. Not needed while the stack trades whole shares; one paper test, with his approval, would settle it | PROJECT_STATE.md, "Open Issues" |
| 20 | How many price streams may run at once on one login? This matters only when stack D exists | Open, nothing to do now | `builds/build-c-log.md`, Alpaca support's reply, "What it settles and what it leaves open" |

Already answered: a paper-only login gets the IEX feed only, and the full feed needs a live account and the paid plan (Alpaca support; CLAUDE.md, "Rulings after piece 0").

## 5. The full price feed

A forum reply under an Alpaca staff name says the free feed "should generally not be used for live trading decisions" (`builds/build-c-log.md`, source A16), and the C2 brief says "Algo Trader Plus comes with real money".

| # | Item | Status | Recorded in |
|---|---|---|---|
| 21 | The paid plan (Algo Trader Plus, 99 dollars a month when read on 2026-12-03) on a login with a live account | Later. Two hard stops: a new paid plan, and a live account | CLAUDE.md, "Rulings after piece 0"; `builds/c2-proposal-2026-12-03-wider-universe.md`, section 5 |
| 22 | The strategy's 12-price window covers far less time on the full feed, so its signal means something else. It "needs its own review before live" | Open | `builds/c2-proposal-2026-12-13-screen-after-open-revised.md`, item 9.2 |
| 23 | Settings shaped by the free feed: the 30-second quote age, the trade-price fallbacks, the load screen's ranking, the summary's labels | Open | `builds/c2-proposal-2026-12-03-wider-universe.md`, section 5 |
| 24 | Whether the Fly machine keeps up, and the stream's two unhandled errors (405, 407). Not measured: on the free feed it uses 1 to 2 percent of a core | Later (needs the feed, or a replay) | The same section; the 2026-12-13 proposal, item 9.1 |

## 6. Rules and terms outside the code

| # | Item | Status | Recorded in |
|---|---|---|---|
| 25 | Anthropic's terms. Do they allow a personal trading agent on this plan? May the account owner be the "qualified person" who reviews? The orders are chosen by fixed code with no language model, but Claude builds and reviews the stack. Twelve yes or no questions are written, and no answer is on record | Waiting for Anthropic, in writing | PROJECT_STATE.md, "Open Issues"; `runs/run-3-deliverable.md`, section 11.3 |

## 7. The step to live itself

None of this may start without Michael's yes, and none is planned or scheduled.

| # | Item | Status | Recorded in |
|---|---|---|---|
| 26 | A trading strategy. The current one is "a deliberately meaningless busy placeholder" that proves the plumbing and has no expected profit. The strategy is the next phase | Open | CLAUDE.md, "Tech stack" and the ruling of 2026-11-17 |
| 27 | The paper evaluation ends and is judged, with stack D's part in it, before any stack is chosen for real money | Open. Stack D is not built | CLAUDE.md, "Tech stack" and "Build order" |
| 28 | A live account, opened and funded by Michael | Later. A hard stop | CLAUDE.md, "Hard stops" |
| 29 | Code that can reach a live account. The paper address is fixed in the code on purpose, with no setting to change it, so going live needs a code change with its own group 1 review | Later. A hard stop | `stacks/cyrus/src/config.ts` and `alpaca-trading.ts`, first lines; CLAUDE.md, "Paper only, with no exceptions" |
| 30 | Limits for real money: position size, the daily loss limit, orders a minute, the borrowing cap, the most positions at once. Every value approved so far is for paper | Waiting for Michael. Raising any beyond what he approved is a hard stop | CLAUDE.md, "Hard stops" |

## 8. The builder's suggestions (not on record as required; for Michael to accept or refuse)

- **S1.** Measure again on live the figures the 5-second rule and the close-out design rest on. Paper fills are a simulation: Alpaca says they leave out market impact, delays and queue position (archive 1, the paper trading notes).
- **S2.** Make the first live day very small (one share, few stocks), with Michael watching, and check items 9, 10, 12 and 16 on it.
- **S3.** Write down what is done if the worker, Fly or the database fails while real positions are open, including closing them by hand at Alpaca.
- **S4.** Send Alpaca questions 13 to 18 in one written message. The builder can draft it; Michael would send it.

## Keeping this file current

Each item's own record is the authority; this file points to it. When an item changes, its record is updated first, then its line here. A new decision with the words "before live" adds a line.
