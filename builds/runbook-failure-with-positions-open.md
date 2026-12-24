# When something fails with positions open

Paper trading only. Research input for a human decision, never an instruction to act. All times are Central. "Half day" means a day the market closes at 12:00 PM.

## Do this first

1. **Open Alpaca** (website or app, the paper account). Look at Positions and open Orders. If both are empty, nothing is at risk now: do steps 2 to 4, then tell the builder.
2. **Type `status`** in the Discord channel `commands`. Wait about a minute.
3. **If it answers, the worker is alive.** Any reply counts, even "That command failed". To get out now, type `flatten` and wait up to 2 minutes for its result (see "If the worker answers"). Otherwise let it run. Do not type `stop`: it turns off the daily loss stop.
4. **If it does not answer,** check the table. If the table says the worker is alive or may be alive, do not type `stop`. Otherwise treat it as dead: type `stop` (it is read when the worker returns, before it can buy), and cancel open **buy** orders by hand at Alpaca. **If the worker answers later, your `stop` has turned off the daily loss stop, unless it had already fired today.** Type `flatten` to get out. Type `resume` only if `status` shows "Stop flag: ON" followed by "owner command": it turns the loss stop back on, and also allows buying.
5. **Sell unprotected positions first** (see "Is a position protected?"). `status` not answered: now. Answered: refresh for about a minute first, because the worker normally fixes them itself. **If the alert "I cannot read today's record from the database" came in the last 15 minutes and `status` still does not answer,** the worker is probably alive but cannot read you: follow section 3 instead. If `status` answers, the outage is over.
6. **Worker dead or not sure:** sell everything by hand, starting **no later than 2:30 PM (half day 11:30 AM)**.
7. **Worker alive:** let its close-out run. Check Alpaca at **2:50 PM (half day 11:50 AM)** and sell what is left by hand.
8. **Everything must be sold before 3:00 PM (half day 12:00 PM).** The protective orders end at the close.

Before any sale by hand, look for an open **market** sale on that stock. If there is one, leave it alone. Do not restart anything at Fly. Do not give anyone a key or password.

| What you see | What it means | What to do |
|---|---|---|
| Healthchecks "down", no answer to `status`, no worker alert for 15 minutes | Worker dead, frozen, or unable to start | Section 1 |
| "my main loop is stuck" (posted once) | Worker partly alive | Section 1, "Stuck" |
| "The worker has started N times in the last hour" | It keeps crashing | Section 1 |
| "I cannot read today's record from the database" | Database down, worker alive | Section 3 |
| "I have not been able to read your commands for 2 minutes" (posted once) | Alive, but not reading you; no new buying | Section 3 |
| "I could not check the daily loss stop", or Alpaca will not load | Alpaca trouble. The worker may be alive but slow to answer | Do not type `stop`. Section 4. If Healthchecks is also "down" and no worker alert has come for 15 minutes, treat it as dead: step 4 |
| Discord will not load, or is silent in market hours | Discord or the worker is down | Section 5 |
| "the mid-day close-out is NOT FLAT yet" (or "the second mid-day close-out") | The worker is still selling and keeps trying | Wait and watch Alpaca. If it also says the database did not answer: section 3, step 2 |
| "NOT FLAT N minutes into the close-out" | Its sales are sent, not filled yet | Wait and watch Alpaca |
| "NOT FLAT after the close-out" | Shares are still held near the close | Look at Alpaca. Market sale open: wait. None open: sell by hand now |
| "NOT FLAT and the market is closed", or "positions are held outside the session" | Held with no protection | "If you miss the close" |
| Claude or your Mac is gone, Discord looks normal | Trading is not affected | Section 6 |

**Words used here.** *Worker*: our trading program, which runs on a computer at Fly (the hosting company). *Stop*: an order at Alpaca that sells if the price falls to a set level. *Take-profit*: an order at Alpaca that sells if the price rises to a set level. *Close-out*: the worker selling everything before the close. *Loss stop*: the worker ending the day when the day's loss reaches your limit. *Flat*: no positions.

**When the close-out runs.** 2:45 PM, or 11:45 AM on a half day (since v81, 2026-12-24).

## Is a position protected?

- Each purchase is sent with a take-profit and a stop that rest **at Alpaca**. They work without the worker, Fly, the database or Discord.
- They are **day orders. They end at the close.** Nothing protects a position overnight.
- Alpaca may show only the take-profit, because it keeps the stop as "held" until needed. So "I see no stop" alone is not a reason to panic. Check on the page: open the order and look for its linked stop.
- **Treat a position as unprotected if** it has no open sell order at all; or its sell orders cover fewer shares than you hold; or its purchase is only partly filled and still open (its stop is not active yet); or its take-profit is **partly filled** (Alpaca then cancels the stop, and only a live worker replaces it).

## If the worker answers: `flatten`, `stop`, `resume`

- **`flatten`** stops new buying and sells everything, in **one attempt**. Wait for its result in `commands`, up to about 2 minutes (my suggestion). "the account is flat" or "Sold everything": check Alpaca, done. "the account is not flat yet", or no result: sell what is left by hand. Its stops may be gone.
- **`stop`** blocks new buying and cancels unfilled purchases. Positions keep their stops at Alpaca and are sold at the close-out. **If the loss stop has not fired yet, it no longer runs after your `stop`.** Use it with positions open only if you will watch the loss yourself.
- **If the loss stop has already fired** ("Daily loss stop reached"), buying is already off and you do not need `stop`. Since v82 (2026-12-24) a `stop` or `flatten` typed then no longer ends its retries: it stays in charge and keeps selling what is left, until you type `resume`. After a rollback to an older release, a `stop` would end them again.
- **If a dead or slow worker reads your `stop`,** type `status` and read the words after "Stop flag: ON":
  - **"owner command":** the loss stop is off. Type `flatten` to get out, or `resume` to turn it back on. `resume` also allows buying again. If the day's loss is already past your limit, the loss stop will then sell everything.
  - **"daily loss stop":** it fired today and is still selling. **Do not type `resume`:** that ends its selling and allows buying. Let it sell, or type `flatten`.

## Selling by hand at Alpaca

Use this when the worker is dead, or for shares it left behind. How Alpaca's buttons are named is not in our records: **check on the page**.

**One stock at a time** (the usual way, so the others keep their stops):

1. **Is a market sale already open for it?** Leave it, cancel nothing, wait 20 seconds and refresh. Go on only if it is gone and shares remain.
2. Cancel all the stock's other open orders, buys included. Cancelling one of a take-profit and stop pair normally cancels the other.
3. Refresh until none is open: usually under a second, sometimes 5 to 7. If a new market sale appears, go back to 1. If a new stop or take-profit appears **for all the shares you hold**, the worker has protected them: leave them, or repeat step 2 if you still want out. If it covers fewer, treat the position as unprotected and repeat step 2.
4. Sell the full number of shares shown now, at **market**.
5. Refresh until the position is gone. Near the close this can take 10 to 20 seconds. Never send a second sale while one is open.
6. Next stock. Unprotected ones first, then the biggest.

**If time is short** (my suggestion: under 10 minutes left): cancel every open order **except open market sales**, refresh until the rest are gone, then sell every position that has no market sale open. Nothing is protected in between, so do not pause.

**The "close all positions" button.** On 2026-11-02 our program used Alpaca's version of this. It cancelled the stops, then failed for all five positions, then again for two. The likely reason (not proven) is that the cancels had not finished, so the shares were still tied up. Selling them one by one worked. What the website's button does is not in our records. If you use it: cancel all orders first, see that none is left, press it, then check every position and sell what remains one by one.

**A live worker can cancel your sale.** Each time it sells the whole account, it first cancels **every** open order, yours included, then sells the shares itself. That covers `flatten`, the close-out and its backup, the mid-day sales, the loss stop's first sale, and the sale of shares it did not buy that day. So refresh after each sale. If yours is gone and a new market sale is there, leave it.

**Afterwards** the worker notes the shares as no longer held. The daily summary may say some "could not be matched to a buy". That is expected.

**Never sell more shares than you hold.** Shorting is switched off, so Alpaca should refuse it, but that has not been tested.

### If you miss the close

- **Do not sell by hand after the close,** even though the alerts say "or close by hand in Alpaca now" and "You can also close by hand in Alpaca". A market order sent then waits for the next open.
- A live worker sells at the next open (8:30 AM). A sale of yours waiting there could collide with it.
- Nothing protects the shares until then. Tell the builder at once.
- **If the worker is dead, plan to sell by hand at 8:30 AM.** The deploy tool refuses while any position or open order exists, so the builder probably cannot bring it back while shares are held.

## How long is it safe to wait if the worker does not answer?

If it answers, follow steps 3, 5 and 7 of "Do this first" instead. **If the alert "I cannot read today's record from the database" came in the last 15 minutes and `status` still does not answer,** the worker is probably alive but cannot read you: follow section 3 instead. If `status` answers, the outage is over. These waits are my suggestions, not tested rules.

- A position with no protection: do not wait.
- All positions protected, more than an hour to the close-out: about 15 minutes. If `status` answers by then, leave it running. If not, and no alert shows it alive, start selling by hand.
- All positions protected, less than an hour to the close-out: do not wait for a recovery. Start selling by hand.
- Worker still dead at 2:30 PM (11:30 AM): you must be selling. With 20 positions at about a minute each, you need 20 minutes or more. Aim to finish by 2:55 PM (11:55 AM).

## 1. The worker crashed, froze or is stuck

**How you notice.** Healthchecks (the service that listens for the worker's "I am alive" signal) posts "down" in `alerts`. When the worker stops dead, this took about 4 minutes when tested. If the worker is alive but failing, it can come sooner. A crash that restarts cleanly shows only as "Worker started at ..." in `commands`.

**What still protects you.** The stops and take-profits at Alpaca, until the close.

**What stops.** The loss stop; raising of stops; replacing a stop that Alpaca cancelled; the 10:30 and 12:30 pauses; the close-out.

**What it does by itself.** After a crash, Fly restarts it. It reads your waiting commands first, checks each position's protection at Alpaca, and carries on. **It may buy again that day** unless your `stop` is on. If it comes back after 10:30, 12:30 or the close-out time, it may at once sell everything that was still due to be sold. If it is frozen but not crashed, Fly does not restart it.

**What to do now.** Follow "Do this first". If "Worker started at ..." appears and `status` answers, it is back: stop selling by hand, refresh Alpaca, and if you typed `stop`, read "If a dead or slow worker reads your `stop`" above before you type `resume`. If it keeps restarting, treat it as dead.

**Stuck** ("my main loop is stuck"). The worker says it still runs the loss stop and, near the close, the close-out. Commands may not be answered. Do not count on it to replace a missing stop: check Alpaca every few minutes and sell unprotected positions by hand, without waiting for the worker, even if the database is also down. Then check at 2:50 PM (11:50 AM). Do check: the backup close-out now keeps trying until the close (up to 31 tries, at most about a minute apart), but it has never been needed for real.

**Afterwards.** See "When it is over".

## 2. Fly's computer or region is down

**How you notice.** The same as a dead worker: Healthchecks "down", no answer to `status`. Fly's own website may show an outage. **What still protects you, and what stops.** The same as section 1. There is one machine and no spare.

**What to do now.** Follow "Do this first" and treat the worker as dead. Do not press restart or stop on Fly's website.

**This replaces older advice.** The build C checklists said "Stronger still: in Fly.io, stop the machine." Do not do that with positions open. It switches off the loss stop and the close-out, and the worker cannot start again if the database or Discord is down.

**Afterwards.** The worker should start by itself when Fly recovers. This has not been tried in a real outage.

## 3. The database is unreachable

This section describes v82 (2026-12-24) and later. Its new behavior has been shown only in the simulator, never in a real outage.

**How you notice.** The alert "I cannot read today's record from the database", which also says what is still running, then Healthchecks "down". After 2 minutes: "I have not been able to read your commands". The alert "I cannot save N order records to the database" alone is milder: the day's record can still be read, and stops and sales do not wait for those saves.

**What still protects you.** The orders at Alpaca. The worker, **if it was already running when the outage began**, works from its memory: the loss stop, the replacing of missing stops, the 10:30 and 12:30 sales, and the regular close-out. New buying is refused. Away from a pause, buying starts again by itself when the database is back. If a stock stays without a working stop, an alert names it ("no working stop for ..."). Whether it keeps raising stops is not confirmed.

**What stops.** **Your commands.** `stop` and `flatten` do nothing until the database is back, even though Discord looks normal. They are read then. **A worker that restarts during the outage cannot start** until the database answers. Until then nothing runs the loss stop, the 10:30 and 12:30 sales or the close-out: treat it as dead.

**What to do now.**
1. Leave the worker alone. Do not restart it: it could not start again.
2. Check Alpaca every few minutes. If a position is unprotected, refresh for about a minute first, because the worker normally fixes it. Still unprotected: sell it by hand. Refresh after each cancel: the worker may be selling the same shares.
3. At 10:30 the worker sells everything, as on any day. At 12:30 too, but only on a full day, when trading resumed after 10:30 and no afternoon load window was started. "the database did not answer at ..., so I ran its close-out without it. The account is flat" means it worked. Buying stays blocked until the database has recorded it (a message in `trading` says the close-out is done) and you then type `go`. A `go` typed during the outage is read only afterwards and may be refused: type it again after that message.
4. If you want out early, sell by hand.
5. Check Alpaca at 2:50 PM (11:50 AM) and sell what is left. If the worker's passes fail or it is stuck, a backup close-out runs instead and keeps trying until the close.
6. If no alert has come for 15 minutes, type `status` again and wait a minute. A short outage can end with no message.
   - **It answers:** the outage is over. Follow step 3 of "Do this first".
   - **No answer, but Healthchecks is green with a signal in the last minute or two:** the worker is alive. Leave it running and keep checking Alpaca.
   - **No answer, Healthchecks "down", and no alert for 15 minutes:** treat it as dead (step 4 of "Do this first"). While an outage lasts, a live worker repeats the database alert about every 10 minutes.

**Afterwards.** Any `stop` or `flatten` you typed runs when the database returns. After a `stop`, type `status`. "owner command": the loss stop is off, so choose `flatten` or `resume`. "daily loss stop": it had already fired and is still selling, so do not type `resume`. If a 10:30 or 12:30 sale was missed, the worker may run it at once, which cancels every open order, yours included: refresh before any further sale by hand.

**If you typed `stop` before the outage,** the worker may not be able to read that during it. It then checks the day's loss anyway, and sells everything if the loss is at your limit.

**If the loss stop fired earlier and you typed `resume` before the outage,** the worker remembers it: it sells again only if the day's loss is at or past your limit.

## 4. Alpaca is unreachable

**How you notice.** Alerts such as "I could not check the daily loss stop". Alpaca's site may not load. **Healthchecks may stay green.**

**What still protects you.** The stops are at Alpaca itself. Whether they work during an Alpaca outage is not known.

**What stops.** Everything that needs Alpaca: buying, the loss stop, the close-out, and your own selling.

**What to do now.**
1. Try both the website and the app, and Alpaca's status page.
2. The worker keeps trying. Leave it running. Do not type `stop` unless you will watch the loss yourself: it turns off the loss stop.
3. The moment Alpaca answers, check positions. To get out, type `flatten` and wait for its result.
4. If it is still down near the close, contact Alpaca support, and tell the builder.

**Afterwards.** Compare what Alpaca shows with the daily summary. The one outage we recorded, Saturday 2026-12-12 from 1:10 to 3:26 PM, came with the market closed.

## 5. Discord is down

**How you notice.** Discord does not load, or nothing arrives. **Nobody will tell you:** Healthchecks alerts also go to Discord, and Healthchecks stays green if only Discord is down. An email from Healthchecks may be set up: check on the page.

**What still protects you.** The orders at Alpaca and the worker: loss stop, stops and close-out carry on. After 2 minutes without reading commands, the worker blocks new buying.

**What stops.** Your commands and every alert.

**What to do now.**
1. Look at your check on the Healthchecks website. Green, with a signal in the last minute or two, means the worker is alive. Red, or an older last signal, means treat it as dead: sell by hand, starting no later than 2:30 PM (11:30 AM).
2. If green, leave it alone. A restarted worker **cannot start** without Discord.
3. Check Alpaca every few minutes. Refresh for a minute before selling an unprotected position. At 2:50 PM (11:50 AM), sell what is left.

**Afterwards.** Alerts from the outage may never arrive. Type `status` when Discord is back.

## 6. Your Mac or the Claude session is gone

**How you notice.** Claude does not answer, or the Mac is off. **What still protects you.** Everything. The worker runs at Fly, not on your Mac. Discord commands work from your phone.

**What stops.** Reviews, scheduled waits, log reading and deploys. **What to do now.** Nothing for the positions. Check `alerts` as usual.

**Afterwards.** Start a new session in the project. It reads PROJECT_STATE.md and the last handoff. Tell it that the old session's waits have ended.

## When it is over

1. **Tell the builder:** what you saw first and when, what you typed, what you sold by hand and when, and whether Alpaca shows no positions and no open orders.
2. **Do it soon.** Fly keeps only the last 100 log lines. The database holds the orders, events and start-ups it could save; Alpaca holds every order.
3. **Once Alpaca shows no positions, leave `stop` on** until the builder confirms the records agree. Then type `resume`. It does not clear by itself. If the loss stop fired today, wait until after the close before you type `resume`, because it can allow buying again. **While positions are still open, your own `stop` means no loss stop** (unless `status` shows "daily loss stop"): watch the loss, or type `flatten`.
4. **A dead worker probably stays dead until after the close.** In market hours the deploy tools need a flat account, a readable database, and either a `stop` of your own (not the daily loss stop) that the worker has already saved or a finished mid-day pause. A dead worker cannot save your `stop`. After the close, the builder can deploy until 8:00 AM, but only with a flat account, no open orders and a readable database.

**Never:** restart, stop or deploy the worker in market hours without your written yes for that deploy; restart it while the database or Discord is down; give out or paste a key, password or account number, even to the builder in chat.

## Never tried (suggestions only)

- A rehearsal of selling by hand, with one or two paper positions, to learn Alpaca's buttons and time a sale.
- A real worker, Fly, database or Discord failure with positions open. Most of the above is read from the code and its tests.
- Whether Healthchecks email is on and reaches your phone, and whether your phone buzzes while Discord is open on the computer.
- Whether Alpaca refuses a sale larger than the holding. A test script is written but on hold: you decide after Alpaca answers (entry 239).
- What the website's "close all" button does, and how it shows a held stop.

## Where each fact comes from

- Deploy and restart rules, the close-out time, "close all" not used: `CLAUDE.md`, "Build C2 (owner, 2026-11-02): close build C, then upgrade stack C for fast trading" and "State on 2026-12-24". Checks: `stacks/cyrus/tools/midday-deploy.mjs`, `offhours-deploy.mjs`, `src/midday.ts` (`deployRefusals`).
- What `stop` turns off: `src/risk.ts` (`enforceDailyLoss`); entry 227 of `builds/c2-decisions-in-force.md`. A database outage: `src/worker.ts` (`safetyWorkFromMemory`, `whatRuns`, `flatWithoutDatabase`, `emergencyCloseoutIfNeeded`); entries 225, 240, 241 and 242. Whole-account sales cancel every order: `src/sells.ts` (`Liquidator`). The mid-day sales and the missing-exit check: `src/worker.ts` (`middayPhase`, `protectNow`), `src/risk.ts` (`syncOrders`).
- The switch-back: `builds/build-c2-log.md`, "Handoff for the next session (written 3:14 PM CT Wednesday 2026-12-23, by `date` 16:13 Eastern)".
- The failed "close all": `builds/build-c2-log-archive-1.md`, "The close-out bug: what really happened (settled from the Fly logs)"; the likely reason: `builds/c2-proposal-close-position.md`.
- Shares tied up by open exits, and linked cancels: `builds/build-c2-log-archive-1.md`, "The one-position paper tests (2026-11-17, 2:45 to 2:58 PM CT), Michael's approval of about 8:50 AM".
- The 4 minute alert: the same archive, "Heartbeat stop and recovery test (done 2026-11-02, after the close, after Tuesday's request posted)".
- The older "stop the machine" advice: `builds/build-c-log.md`, both "First paper session: checklist for Michael" sections.
- The Alpaca outage: `builds/build-c2-log-archive-15.md`, "Saturday's outage: what the logs show (written 5:25 PM CT by `date`)".
- Oversize sale not tested: `builds/live-test-checklist.md`, item 4; entries 222, 238 and 239 of `builds/c2-decisions-in-force.md`.
- Code, under `stacks/cyrus/`: day orders and linked exits, `src/alpaca-trading.ts`; start-up, crashes and restarts, `src/main.ts`, `src/start-note.ts`, `fly.toml`; stuck, database, commands and alerts, `src/worker.ts`, `src/heartbeat.ts`; close-out and after the close, `src/closeout.ts`, `src/sells.ts`; `stop`, `flatten`, `resume`, `src/commands.ts`; shorting off, `src/morning.ts`.
