# When something fails with positions open

Paper trading only. Research input for a human decision, never an instruction to act.

All times are Central. "Half day" means a day the market closes at 12:00 PM.

## Do this first

1. **Open Alpaca** (website or app, the paper account). Look at Positions and open Orders. No positions and no open orders: nothing is at risk now. Do step 2, then tell the builder.
2. **Type `stop` in the Discord channel `commands`**, even if nothing answers. It blocks new buying. If the worker is down, it reads your `stop` when it comes back, before it can buy; until then, **cancel any open buy orders by hand at Alpaca**.
3. **Type `status`.** An answer means the worker is alive and reading you. No answer means "not sure": treat it as dead, unless an alert from the last 10 minutes says otherwise (see the table).
4. **Look for positions with no protection** (see "Is a position protected?"). Sell those first, now.
5. **If the worker answers and you want out,** type `flatten`. It sells everything. Do not also sell by hand.
6. **If the worker is dead or you are not sure,** start selling by hand **no later than 2:30 PM (half day 11:30 AM)**.
7. **If the worker is alive,** let its close-out run, then check Alpaca at **2:50 PM (half day 11:50 AM)** and sell what is left by hand.
8. **Everything must be sold before 3:00 PM (half day 12:00 PM).** This one cannot move: the protective orders end at the close.

Do not restart anything at Fly. Do not give anyone a key or password.

| What you see | What it means | What to do |
|---|---|---|
| Healthchecks says "down" in `alerts`, `status` gets no answer, and no alert from the worker in the last 10 minutes | Worker dead, frozen, or unable to start | Section 1 (with a database alert too: Section 3) |
| Alert: "my main loop is stuck" | Worker partly alive; loss stop and close-out still run | Section 1, "Stuck" |
| Alert: "The worker has started N times in the last hour" | It keeps crashing | Section 1 |
| Alert: "I cannot read today's record from the database" | Database down, worker alive | Section 3 |
| Alert: "I have not been able to read your commands for 2 minutes" | Your commands are not being read; new buying is blocked | Section 3 |
| Alert: "I could not check the daily loss stop", or Alpaca will not load | Alpaca trouble | Section 4 |
| Discord will not load, or goes quiet in market hours | Discord down, or the worker is | Section 5 |
| Alert: "NOT FLAT after the close-out" | Shares are still held near the close | Sell by hand now |
| Alert: "NOT FLAT and the market is closed" | Shares are held overnight, unprotected | "If you miss the close" |
| Claude or your Mac is gone, Discord looks normal | Trading is not affected | Section 6 |

**Words used here.** *Worker*: our trading program, which runs on a computer at Fly (the hosting company). *Stop*: an order at Alpaca that sells if the price falls to a set level. *Take-profit*: an order at Alpaca that sells if the price rises to a set level. *Close-out*: the worker selling everything before the close. *Loss stop*: the worker ending the day when the day's loss reaches your limit. *Flat*: no positions.

**When the close-out runs.** 2:30 PM through Wednesday 2026-12-23, and 11:30 AM on Thursday 2026-12-24. After the switch-back planned for after Thursday's close: 2:45 PM, or 11:45 AM on a half day.

## Is a position protected?

- Each purchase is sent with a take-profit and a stop that rest **at Alpaca**. They work without the worker, Fly, the database or Discord.
- They are **day orders. They end at the close.** Nothing protects a position overnight.
- Alpaca may show only the take-profit, because it keeps the stop as "held" until needed. So "I see no stop" alone is not a reason to panic. Check on the page: open the order and look for its linked stop.
- **Treat a position as unprotected if** it has no open sell order at all; or its sell orders cover fewer shares than you hold; or its purchase is only partly filled and still open (its stop is not active yet); or its take-profit is **partly filled** (Alpaca then cancels the stop, and only a live worker replaces it).

## Selling by hand at Alpaca

Use this when the worker is dead, or for shares it left behind. How Alpaca's buttons are named is not in our records: **check on the page**.

**One stock at a time** (the usual way, so the others keep their stops):

1. Cancel **all** the stock's open orders, buys included. Cancelling one of a take-profit and stop pair normally cancels the other.
2. Refresh until **none** is open. This usually takes under a second, sometimes 5 to 7 seconds.
3. Read the share count again. If a new **market** sale is open, the worker is selling: wait, do not send another. If a new stop or take-profit is open, the worker has protected the shares again: leave them, or go back to 1 if you still want out.
4. Sell the full number of shares shown now, at **market**.
5. Refresh until the position is gone. Near the close a sale can take 10 to 20 seconds to fill. Do not send a second one while the first is open.
6. Go on to the next stock. Unprotected ones first, then the biggest.

**If time is short** (my suggestion: under 10 minutes left): cancel **all** open orders, refresh until none is left, then sell every position. Every stock is unprotected in between, so do not pause.

**The "close all positions" button.** On 2026-11-02 our program used Alpaca's version of this. It cancelled the stops, then failed to sell all five positions, twice. The likely reason (not proven) is that the cancels had not finished, so the shares were still tied up. Selling them one by one then worked. What the website's button does is not in our records. If you use it: cancel all orders first, see that none is left, press it, then check every position and sell what remains one by one.

**What the worker does about your sales.** It does not cancel a market sale you placed, and it notes the shares as no longer held. The daily summary may say some sold shares "could not be matched to a buy". That is expected. A live worker may also sell or protect shares whose orders you cancelled, which is why you refresh first.

**Never sell more shares than you hold.** Shorting is switched off, so Alpaca should refuse it, but that has not been tested.

### If you miss the close

- Do not send sales after the close. A market order sent then waits for the next open.
- A live worker says "NOT FLAT and the market is closed" and sells at the next open (8:30 AM). If you also queue a sale, the two can collide.
- Nothing protects the shares until then. Tell the builder at once.
- **If the worker is dead, plan to sell by hand at 8:30 AM.** The deploy tool refuses while any position or open order exists, so the builder probably cannot bring it back while shares are held.

## How long is it safe to wait?

These waits are my suggestions, not tested rules.

- A position with no protection: do not wait.
- All positions protected, more than an hour to the close-out: about 10 minutes, to see whether it recovers.
- Worker still dead at 2:30 PM (11:30 AM): start selling. With 20 positions at about a minute each, you need 20 minutes or more. Aim to finish by 2:55 PM (11:55 AM).

## 1. The worker crashed, froze or is stuck

**How you notice.** Healthchecks (the service that listens for the worker's "I am alive" signal) posts "down" in `alerts`. When the worker stops dead, this took about 4 minutes when tested. A crash that restarts cleanly shows only as "Worker started at ..." in `commands`.

**What still protects you.** The stops and take-profits at Alpaca, until the close.

**What stops.** The loss stop; raising of stops; replacing a stop that Alpaca cancelled; the 10:30 and 12:30 pauses; the close-out.

**What it does by itself.** After a crash, Fly restarts it. It reads your waiting commands first, checks each position's protection at Alpaca, and carries on. **It may buy again that day** unless your `stop` is on. If it is frozen but not crashed, Fly does not restart it.

**What to do now.** Follow "Do this first". If "Worker started at ..." appears and `status` answers, it is back: check Alpaca for unprotected positions, and let it run. If it keeps restarting, treat it as dead.

**Stuck** ("my main loop is stuck"). The worker says it still runs the loss stop and, near the close, the close-out. Commands may not be answered. Sell unprotected positions by hand, then check at 2:50 PM (11:50 AM). Do check: through Thursday 2026-12-24 its backup close-out tries only once.

**Afterwards.** See "When it is over".

## 2. Fly's computer or region is down

**How you notice.** The same as a dead worker: Healthchecks "down" after about 4 minutes, no answer to `status`. Fly's own website may show an outage.

**What still protects you, and what stops.** The same as section 1. There is one machine and no spare.

**What to do now.** Follow "Do this first" and treat the worker as dead. Do not press restart or stop on Fly's website.

**This replaces older advice.** The build C checklists said "Stronger still: in Fly.io, stop the machine." Do not do that with positions open. It switches off the loss stop and the close-out, and the worker cannot start again if the database or Discord is down.

**Afterwards.** The worker should start by itself when Fly recovers. This has not been tried in a real outage.

## 3. The database is unreachable

**How you notice.** The alert "I cannot read today's record from the database", then Healthchecks "down". After 2 minutes: "I have not been able to read your commands".

**What still protects you.** The orders at Alpaca. The worker, if it was already running, keeps the loss stop, the missing-protection check and the close-out going from its memory. New buying is refused. Whether it keeps raising stops is not confirmed.

**What stops.** **Your commands.** `stop` and `flatten` do nothing until the database is back, even though Discord looks normal. They are read then.

**What to do now.**
1. Leave the worker alone. A restarted worker **cannot start** without the database, and then nothing runs the loss stop or the close-out.
2. Sell unprotected positions by hand. Refresh after each cancel: the worker may be selling the same shares.
3. If you want out early, sell by hand.
4. Check Alpaca at 2:50 PM (11:50 AM) and sell what is left. Through Thursday 2026-12-24 the worker's backup close-out tries only once, so do check. The switch-back lets it try again.
5. If Healthchecks is "down" and alerts from the worker have stopped, treat it as dead.

**Afterwards.** Any `stop` or `flatten` you typed runs when the database returns. If you no longer want that, tell the builder.

## 4. Alpaca is unreachable

**How you notice.** Alerts such as "I could not check the daily loss stop". Alpaca's site may not load. **Healthchecks may stay green.**

**What still protects you.** The stops are at Alpaca itself. Whether they work during an Alpaca outage is not known.

**What stops.** Everything that needs Alpaca: buying, the loss stop, the close-out, and your own selling.

**What to do now.**
1. Type `stop`.
2. Try both the website and the app, and Alpaca's status page.
3. The worker keeps trying. Leave it running.
4. The moment Alpaca answers, check positions, then type `flatten` or sell by hand.
5. If it is still down near the close, contact Alpaca support, and tell the builder.

**Afterwards.** Compare what Alpaca shows with the daily summary. The one outage we recorded, Saturday 2026-12-12 from 1:10 to 3:26 PM, came with the market closed.

## 5. Discord is down

**How you notice.** Discord does not load, or nothing arrives. **Nobody will tell you:** Healthchecks alerts also go to Discord, and Healthchecks stays green if only Discord is down. An email from Healthchecks may be set up: check on the page.

**What still protects you.** The orders at Alpaca and the worker: loss stop, stops and close-out carry on. After 2 minutes without reading commands, the worker blocks new buying.

**What stops.** Your commands and every alert.

**What to do now.**
1. Look at your check on the Healthchecks website. Green, with a signal in the last minute or two, means the worker is alive. Red, or an older last signal, means treat it as dead: sell by hand, starting no later than 2:30 PM (11:30 AM).
2. If green, leave it alone. A restarted worker **cannot start** without Discord.
3. Sell unprotected positions by hand. Check Alpaca at 2:50 PM (11:50 AM) and sell what is left.

**Afterwards.** Alerts from the outage may never arrive. Type `status` when Discord is back.

## 6. Your Mac or the Claude session is gone

**How you notice.** Claude does not answer, or the Mac is off.

**What still protects you.** Everything. The worker runs at Fly, not on your Mac. Discord commands work from your phone.

**What stops.** Reviews, scheduled waits, log reading and deploys.

**What to do now.** Nothing for the positions. Check `alerts` as usual.

**Afterwards.** Start a new session in the project. It reads PROJECT_STATE.md and the last handoff. Tell it that the old session's waits have ended.

## When it is over

1. **Tell the builder:** what you saw first and when, what you typed, what you sold by hand and when, and whether Alpaca shows no positions and no open orders.
2. **Do it soon.** Fly keeps only the last 100 log lines. The database holds the orders, events and start-ups it could save; Alpaca holds every order.
3. **Leave `stop` on** until the builder confirms the account is flat and the records agree. Then type `resume`. It does not clear by itself just because the worker is back.
4. **A dead worker probably stays dead until after the close.** In market hours the deploy tools need a flat account, a readable database, and either a `stop` the worker has already saved or a finished mid-day pause. A dead worker cannot save your `stop`. After the close, the builder can deploy until 8:00 AM, but only with a flat account, no open orders and a readable database.

**Never:** restart, stop or deploy the worker in market hours without your written yes for that deploy; restart it while the database or Discord is down; give out or paste a key, password or account number, even to the builder in chat.

## Never tried (suggestions only)

- A rehearsal of selling by hand, with one or two paper positions, to learn Alpaca's buttons and time a sale.
- A real worker, Fly, database or Discord failure with positions open. Most of the above is read from the code and its tests.
- Whether Healthchecks email is on and reaches your phone, and whether your phone buzzes while Discord is open on the computer.
- Whether Alpaca refuses a sale larger than the holding. A test script is being written; each run needs your yes.
- What the website's "close all" button does, and how it shows a held stop.

## Where each fact comes from

- Deploy and restart rules, the close-out time, "close all" not used: `CLAUDE.md`, "Build C2 (owner, 2026-11-02): close build C, then upgrade stack C for fast trading" and "State on 2026-12-21". Checks: `stacks/cyrus/tools/midday-deploy.mjs`, `offhours-deploy.mjs`, `src/midday.ts` (`deployRefusals`).
- The switch-back: `builds/build-c2-log.md`, "Handoff for the next session (written 3:14 PM CT Wednesday 2026-12-23, by `date` 16:13 Eastern)".
- The failed "close all": `builds/build-c2-log-archive-1.md`, "The close-out bug: what really happened (settled from the Fly logs)"; the likely reason: `builds/c2-proposal-close-position.md`.
- Shares tied up by open exits, and linked cancels: `builds/build-c2-log-archive-1.md`, "The one-position paper tests (2026-11-17, 2:45 to 2:58 PM CT), Michael's approval of about 8:50 AM".
- The 4 minute alert: the same archive, "Heartbeat stop and recovery test (done 2026-11-02, after the close, after Tuesday's request posted)".
- The older "stop the machine" advice: `builds/build-c-log.md`, both "First paper session: checklist for Michael" sections.
- The Alpaca outage: `builds/build-c2-log-archive-15.md`, "Saturday's outage: what the logs show (written 5:25 PM CT by `date`)".
- Oversize sale not tested: `builds/live-test-checklist.md`, item 4; entries 222 and 238 of `builds/c2-decisions-in-force.md`.
- Code, under `stacks/cyrus/`: day orders and linked exits, `src/alpaca-trading.ts`; start-up, crashes and restarts, `src/main.ts`, `src/start-note.ts`, `fly.toml`; stuck, database, commands and alerts, `src/worker.ts`, `src/heartbeat.ts`; close-out and after the close, `src/closeout.ts`, `src/sells.ts`; `stop`, `flatten`, `resume`, `src/commands.ts`; shorting off, `src/morning.ts`.
