# Proposal: the two paper tests at Alpaca (written 2026-12-23, changed after group 1's round 1)

For Michael to decide. The builder's words. The script is written and has **not been run**; it is tested only against a made-up Alpaca. Paper only. Research input for a human decision, never an instruction to act.

Your request (entry 238 of `builds/c2-decisions-in-force.md`): "write the script and review it under group 1, but don't run it. Propose when and how to run it safely ... and I'll give a yes for each run."

## In short

| | Test A, `linked-exits` | Test B, `oversize-sell` |
|---|---|---|
| Question | After a take-profit or stop is changed, does Alpaca still cancel the other exit when one sells? | Does Alpaca refuse a sell for 2 when 1 share is held and shorting is off? |
| Already shown on paper? | **Yes, many times, both ways** | **No.** The one refusal on record was with the share held by other orders |
| Recommendation | **Do not run it** | **Run it once, without the market sell** |
| When | | Tuesday 2026-12-29, in the 12:30 PM CT pause (Monday 2026-12-28 at the earliest) |
| Worker | | **Stopped**, not just paused |

## Test A: what the records already show

The counts are from row 11 of `builds/live-readiness.md` (branch `live-readiness-2026-12-22`) and the C2 log's archives.

| Change | What happened on paper |
|---|---|
| Take-profit moved | 12 of 12 trial moves sold (11-17 and 11-18). Alpaca cancelled the stop itself in 11; in the other, a part sale had already ended the stop. Also 57 of 57 close-out moves on 12-23 |
| Stop raised | 282 sales passed and 0 failed, over eight December days. 11 more were "not settled" |
| Both changed | 2 of 2 (12-01, trial K2) |
| Exit pair's limit moved | held in at least nine cases |

**The link is well shown on paper, in both directions.** Test A would add only a different order of changes. Whether the **live** exchange does the same stays open, and no paper test can answer that.

**Proposed instead:** mark item 2 of `builds/live-test-checklist.md` "shown on paper, check again at the first live trade". That is your decision; nothing was changed there.

## Test B: what it does

It buys 1 share of Bank of America (BAC, about 50 dollars in November), then:

1. Sends a limit sell for 2, priced 5 percent above the market, so it cannot fill if Alpaca takes it.
2. Sends the same for 1 share. This one must be taken; it proves the refusal is about the number of shares.
3. Sends the limit sell for 2 again, now with the share held by that order.
4. Cancels what is open, sells the 1 share and checks that the account is flat.

Alpaca's answers are recorded word for word. If a sell for 2 is taken, it is cancelled at once and no other is sent.

### The market sell for 2: a choice, off unless you ask for it

`--with-market-sell` adds one step: a **market** sell for 2.

- **What it adds:** it is the kind of order the stack itself sends.
- **What it risks:** if Alpaca took it, it would **fill at once and leave the account short 1 share. The cancel would come too late to prevent it.** You would have to close the short by hand.
- **Recommendation:** leave it out. The two limit sells already ask whether Alpaca checks the number of shares. That it checks a market sell the same way is then likely, but still a guess.

## Paused or stopped

**Only a stopped worker is safe.** From the code (`stacks/cyrus/src/worker.ts`), neither the mid-day pause nor your `stop` prevents these:

- Every 30 seconds it looks for shares it did not enter today, alerts you and **sells everything** (`scanForCarried`, `carriedPhase`).
- While your `stop` is on, it cancels any unfilled buy, whoever sent it (`sweepEntriesWhileStopped`).
- The close-outs and the daily loss stop sell the whole account.

Earlier trials ran beside a paused worker without trouble, because they used stocks traded that same day or held the share about 2 seconds after the close-out.

**How the script proves it:** it asks Fly (read only) and goes on only if at least one machine is listed and every one reads exactly "stopped": twice, 5 seconds apart, and again just before the buy. It never stops or starts the worker itself.

**The rule:** CLAUDE.md says never to stop the worker during market hours, and its two exceptions are for deploys only. This would be a **new, one-time exception**, and it needs your explicit yes.

## What the script does not check

It sends its orders straight to Alpaca, **not through the stack's order gate or its checked sell path**. It does not look at your stop flag, the day's loss stop, the approved limits or the largest position. The builder checks the day's record first (step 1). Its own limits: one buy of 1 share, at a price of 5 to 75 dollars.

## When, and what it costs the day

**The 12:30 PM CT pause, once the close-out is flat.** Trading is already paused, and there are hours left to put anything right by hand.

- **Tuesday rather than Monday:** Monday is the new release's first day, and a stop in the middle would muddle its review.
- **Not Thursday 2026-12-24:** half day, with release work after the close.
- **Not after the 2:45 close-out:** only minutes are left. The script refuses with less than 30 minutes to the close.

**Lost:**

- About 10 to 15 minutes of the afternoon (a guess). A plain restart stays paused, so **trading resumes only when you send `go`**, before the 2:00 PM last entry.
- The shadow watch's 60 and 90 minute outcomes for the 12:30 pause, which are kept only in the worker's memory.
- About 1 to 5 cents on one share, unless the price jumps (a guess). No new plan or fee.

## Step by step

Before:

1. The builder reads the day's record. **The test is not run** if the loss stop fired today, no limits were approved, or one share costs more than the approved largest position.
2. The 12:30 close-out reads flat **and** the afternoon's stock list is written (without it `go` is refused).
3. You pause the check on the Healthchecks website, or accept its alarm (it came after about 4 minutes in the test of 2026-11-02).
4. The builder reads the machine's id, then stops it:
   `flyctl machine list -a sib-tech-cyrus`
   `flyctl machine stop MACHINE_ID -a sib-tech-cyrus`

The run, from a clean clone of the reviewed commit (CLONE, COMMIT, RECORD and your words are filled in on the day):

    node CLONE/stacks/cyrus/tools/paper-tests.mjs --plan --test oversize-sell

    node CLONE/stacks/cyrus/tools/paper-tests.mjs --test oversize-sell --michael-yes "WHERE AND WHEN YOU WROTE IT: YOUR WORDS" --date 2026-12-29 --dir CLONE/stacks/cyrus --reviewed COMMIT --out RECORD

The first only prints the plan and calls nothing. The run should take under a minute (a guess). Its limits are 2.5 minutes for the test and 2.5 for the clean-up. The clean-up can run a little over, and up to about 2 minutes more if an order is still unaccounted for.

After:

5. **Only once the account is flat:** `flyctl machine start MACHINE_ID -a sib-tech-cyrus`. The first ping switches the Healthchecks check on again.
6. The worker alerts that it restarted and stays paused. You send `go`.
7. The worker's daily summary **will count the test's buy and sale** and their few cents. The day's review names them (their order names start with `ptest-`) and leaves them out.

## What could go wrong

If the script does not say "The account is flat", **leave the worker stopped and close by hand first**: Alpaca's website, the **paper** account, Orders: cancel anything open; then Positions: Close Position on anything left. Start the worker only when both lists are empty.

| What | What happens |
|---|---|
| The account ends **short** | The script says so loudly and does not buy back: closing a short is yours by entry 212. The worker cannot close one either |
| A sell for 2 gets **no answer**, and Alpaca does not know it | It could still arrive later. The script looks again after 5, 10 and 20 more seconds. If it is still unknown, it never says all clear: it names the order and asks you to look at Orders and Positions again before the worker is started |
| Trading in the stock is **halted** | The sale of the 1 share stays open at Alpaca, and the script says "not shown flat" |
| The Mac sleeps, loses its connection or the script is killed | One share may stay, with no stop. Close it by hand |
| Ctrl-C, an error or a time-out | The clean-up still runs. It sells at most what Alpaca says is held |
| The machine starts by itself | It stayed stopped in both earlier tests (about 5 and 7 minutes). Longer is not measured. A start after the last check is not noticed |

## The yes needed

One for each run. The script refuses a yes that does not hold the run's date (as 2026-12-29) and the test's name, or that names both tests, and it uses one yes only once. For Test B, for example:

> Yes, run oversize-sell once on 2026-12-29 in the 12:30 pause. As a one-time exception you may stop and start the worker during market hours with flyctl, and the script may read the Fly token to check that the worker is stopped. I know its orders do not go through the stack's gate and that it does not check my stop, the loss stop or the approved limits; you check the day's record first. If it ends short, I close it by hand.

To include the market sell, the yes must also name it (the script looks for the words "market sell"), for example: "Include the market sell for 2; I know it would leave a short if Alpaca took it."

## Questions for you

1. Test A: leave it unrun and mark item 2 "shown on paper"?
2. Test B: Tuesday 2026-12-29 in the 12:30 pause, without the market sell?
3. If a short happened: by hand only, as proposed, or may a script buy the share back? That is not built and would need its own review.
