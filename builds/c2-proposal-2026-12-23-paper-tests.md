# Proposal: the two paper tests at Alpaca (written 2026-12-23)

For Michael to decide. The builder's words. The script is written and has **not been run**; it is tested only against a made-up Alpaca. Paper only. Research input for a human decision, never an instruction to act.

Your request (entry 238 of `builds/c2-decisions-in-force.md`): "write the script and review it under group 1, but don't run it. Propose when and how to run it safely ... and I'll give a yes for each run."

## In short

| | Test A, `linked-exits` | Test B, `oversize-sell` |
|---|---|---|
| Question | After a take-profit or stop is changed, does Alpaca still cancel the other exit when one sells? | Does Alpaca refuse a sell for 2 when 1 share is held and shorting is off? |
| Already shown on paper? | **Yes, many times, both ways** (below) | **No.** The one refusal on record was with the share held by other orders |
| Recommendation | **Do not run it** | **Run it once** |
| When | | Tuesday 2026-12-29, in the 12:30 PM CT pause (Monday 2026-12-28 at the earliest) |
| Worker | | **Stopped**, not just paused |

## Test A: what the records already show

Read in the C2 log's archives. "Moved" means the take-profit's price was changed; "raised" means the stop's was.

| When | What happened | Count |
|---|---|---|
| 2026-11-17 | moved take-profit sold, Alpaca cancelled the stop itself | 1 of 1 |
| 2026-11-18 | the same. 11 of 11 moves sold. In the 11th, a part had already sold and Alpaca had cancelled the stop before the move, so 10 show the link after a change | 10 of 10 |
| 2026-11-23 | exit pairs: one moved take-profit sold and the stop was cancelled; one moved stop sold and the take-profit was cancelled | 2 of 2 |
| 2026-12-01 | stop raised, then the take-profit moved and sold; the raised stop was cancelled (K2: both exits changed) | 2 of 2 |
| 2026-12-01 | raised stop sold, take-profit cancelled (K1) | 1 pass; in the 2 others the price never reached the stop |
| 2026-12-01 | raised stop cancelled when a moved take-profit sold in part (K4) | 1 of 1 |
| Live paper trading | raised stops that sold, with the take-profit cancelled by Alpaca: 27 clean on 12-02 (not judged passes then), then 29 (12-03), 7 (12-21), 15 (12-22), 9 (12-23), all passes | 60 passes, 0 fails, on the four judged days counted here |

**So the link is well shown on paper, in both directions.** Test A would add one more case of the kind K2 already passed. The only small difference is the order of the changes: take-profit, stop, take-profit. What stays open is whether the **live** exchange behaves as paper does, and no paper test can answer that.

**Proposed instead of running A:** mark item 2 of `builds/live-test-checklist.md` "shown on paper, check again at the first live trade". That is your decision; nothing was changed there.

## Test B: what it does

It buys 1 share of Bank of America (BAC, about 50 dollars in November) and sends three sells for 2:

1. A limit sell 5 percent above the price, so it cannot fill if Alpaca takes it.
2. The same again while an open sell for 1 holds the share. That sell for 1 must be taken first; it proves the refusal is about the number of shares.
3. A market sell for 2, the stack's own kind. It goes only if the first two were refused for their quantity.

Each answer is recorded word for word. If any sell for 2 is taken, it is cancelled at once and no other is sent. Then the 1 share is sold and the account is checked flat.

## Paused or stopped

**Only a stopped worker is safe.** From the code (`stacks/cyrus/src/worker.ts`):

| What a running worker does | Does the mid-day pause or `stop` prevent it? |
|---|---|
| Every 30 seconds it looks for shares it did not enter today, alerts you and **sells everything** (`scanForCarried`, `carriedPhase`) | No |
| While your `stop` is on, it cancels any unfilled buy, whoever sent it (`sweepEntriesWhileStopped`) | No, `stop` causes it |
| The daily loss stop and the close-outs sell the whole account | No |

The earlier trials ran beside a paused worker without trouble. That worked because they used stocks traded that same day (the first check then stays quiet), or held the share about 2 seconds after the close-out. Test B holds a share longer and could, at worst, leave a short, so I propose stopping.

**How the script proves it:** it asks Fly (read only) and goes on only if at least one machine is listed and every one reads exactly "stopped": twice, 5 seconds apart, and again just before the buy. It never stops or starts the worker itself.

**The rule:** stopping the worker in market hours is not allowed without your explicit yes. The two deploy exceptions do not cover this.

## When, and what it costs the day

**The 12:30 PM CT pause, once the close-out is flat.** Trading is already paused then. If a share were left over, the restarted worker would sell it (the carried-share check, or the 2:45 close-out), and there are hours to fix a short by hand.

- **Tuesday 2026-12-29 rather than Monday:** Monday is the new release's first day, and a stop in the middle would muddle its review.
- **Not Thursday 2026-12-24:** half day, with release work after the close.
- **Not after the 2:45 close-out:** once it is done, the worker no longer sells a leftover share that day, and only minutes are left. The script refuses with less than 30 minutes to the close.

**Lost:** about 10 to 15 minutes of the afternoon (a guess). A plain restart stays paused, so **trading resumes only when you send `go`** (before the 2:00 PM last entry). Money: about 1 to 5 cents on one share, unless the price jumps (a guess). No new plan or fee.

## Step by step

Before:

1. The 12:30 close-out reads flat **and** the afternoon's stock list is written (without it `go` is refused). Your `stop` is not needed.
2. You pause the check on the Healthchecks website, or accept its alarm (it came after about 4 minutes in the test of 2026-11-02).
3. The builder reads the machine's id, then stops it:
   `flyctl machine list -a sib-tech-cyrus`
   `flyctl machine stop MACHINE_ID -a sib-tech-cyrus`

The run, from a clean clone of the reviewed commit (CLONE, COMMIT and RECORD are filled in on the day):

    node CLONE/stacks/cyrus/tools/paper-tests.mjs --plan --test oversize-sell

    node CLONE/stacks/cyrus/tools/paper-tests.mjs --test oversize-sell --michael-yes "WHERE AND WHEN YOU WROTE IT" --date 2026-12-29 --dir CLONE/stacks/cyrus --reviewed COMMIT --out RECORD

(The first only prints the plan and calls nothing. For Test A the name is `linked-exits`.) Expected time: under a minute (a guess). Its own limits are 2.5 minutes for the test and about 2.5 for the clean-up.

After:

4. The script says "The account is flat". If not, see the next section first.
5. `flyctl machine start MACHINE_ID -a sib-tech-cyrus`. The first ping switches the Healthchecks check on again.
6. The worker posts its start message and an alert that it restarted without a new release and stays paused. You send `go`.
7. The day's review leaves out the orders whose names start with `ptest-`. The account's result will be off by the test's few cents.

## What could go wrong

| What | What happens |
|---|---|
| Alpaca takes a sell for 2 and the account goes **short 1 share** | The script says so loudly, exits with code 3 and **does not buy back**: closing a short is yours by entry 212. By hand: Alpaca's website, the **paper** account, Orders: cancel anything open; Positions, the stock with a minus number: Close Position. Do this before the worker is started, because it cannot close a short |
| The Mac sleeps, loses its connection or the script is killed | One share may stay with no stop. Close it by hand the same way, or start the worker, which sells it |
| Ctrl-C, an error or a time-out | The clean-up still runs: it cancels, waits, and sells at most what Alpaca says is held |
| An answer never comes | The order is looked up by its own name and never sent twice. If a buy cannot be found, the script says "not shown flat" |
| The machine starts by itself | It stayed stopped in both earlier tests (about 5 and 7 minutes). Longer is not measured. The check before the buy covers a start until then, not later |
| The worker or `go` fails after the start | The afternoon's trading is lost; the account is flat |

## The yes needed

One for each run. For Test B, for example:

> Yes, run the oversize-sell paper test once on 2026-12-29 in the 12:30 pause. For it you may stop and start the worker during market hours with flyctl, and the script may read the Fly token to check that the worker is stopped. If it ends short, I close it by hand.

The yes has to name the stop and the token, because today's rules allow flyctl and the token only for deploys and Fly checks. If you also want Test A, it needs its own yes with `linked-exits` in it; it can run in the same stop. The script uses one yes for one run a day and refuses the second.

## Questions for you

1. Test A: leave it unrun and mark item 2 "shown on paper"?
2. Test B: Tuesday 2026-12-29 in the 12:30 pause?
3. If a short happened: by hand only, as proposed, or may the script buy back the 1 share? That is not built, and would need its own review.
