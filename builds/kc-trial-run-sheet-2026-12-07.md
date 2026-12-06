# KC trial run sheet, Monday 2026-12-07 (the option C trial at the first mid-day pause)

Written by the builder of piece B on Sunday 2026-12-06. The plan is `builds/c2-proposal-2026-12-03-option-c-trial.md`. The tool is the reviewed trial tool, `stacks/cyrus/tools/trail-trials.mjs`, with its new choice `--trials KC`.

Michael's request (2026-12-06, about 12:30 PM CT), word for word: "B. The option C trial step (buy 10 shares, cancel the rest at the first partial fill, read what Alpaca does with the stop and take-profit) in the reviewed trial tool, for Monday's first pause with my stop. Group 1 and group 2."

## What it does, in plain words

Each try buys 10 shares of one stock the stack already traded today (priced 5 to 60 dollars) as one market order with a take-profit and a stop attached (a bracket), priced the way the worker prices its own entries. It watches the buy 4 times a second for up to 3 seconds. The first time the buy shows some shares bought but not all 10, it sends one cancel for the rest. Then for up to 10 seconds it reads what Alpaca did with the take-profit and the stop, and then it sells whatever was bought, so the account is flat again before the next try.

Each try is judged by the rules written before the run:

- **Outcome 1:** the take-profit and the stop were resized to the shares bought and stay working.
- **Outcome 2:** the take-profit and the stop were cancelled along with the rest, so the bought shares had no exits.
- **Outcome 3:** the take-profit and the stop stayed held for all 10 shares and never started, so the shares looked protected and were not.
- **Crossed:** the buy filled all 10 before the cancel landed. Counted, not useful.
- **No partial caught:** the buy filled all at once, bought nothing, or was cancelled by the worker's own sweep before any share was bought. Counted, not useful.
- **Not settled:** anything unclear.

**The answer:** an outcome seen in at least 2 tries, with no other outcome seen. Anything else reads NOT SETTLED, never a pass. Michael's rule: fewer than 2 useful tries reads not settled.

## The commit to use

The reviewed commit: **`<COMMIT: CC fills this in once both groups have passed>`**, on branch `kc-trial-2026-12-06`.

Make a fresh clean clone of that commit in the session's scratch folder, outside the repo, with no `node_modules` link. In the commands below:

- `<CLONE>` is that clone's folder.
- `<SCRATCH>` is the session's scratch folder (outside the repo).

The tool refuses if any of these is not so:

- the clone is not at that commit, or is not clean;
- the record file is inside the repo, is a link, or already holds a run;
- the clone holds a key file.

## 1. Before 10:30 AM Central: the check only (nothing is sent)

Run this once, from the clean clone:

```
node <CLONE>/stacks/cyrus/tools/trail-trials.mjs --dir <CLONE>/stacks/cyrus --reviewed <COMMIT> --date 2026-12-07 --out <SCRATCH>/kc-check-2026-12-07.jsonl --trials KC --check-only
```

**What to expect before 10:30.** It prints the tool's own blob hashes, then refuses, because the account is still trading. The refusals expected at that time are:

- "the mid-day close-out has not finished flat"
- "the stop flag is not on"
- "Alpaca is not flat (N position(s))" or "Alpaca has N open order(s)", whichever is so at the time

Any other refusal is something to fix before the pause. For example:

- "no symbol entered by the stack today in the price range" (nothing traded yet at 5 to 60 dollars);
- "the day's largest position could not be read";
- "checkout not clean".

The check-only record file is separate from the run's record file, because the tool refuses a record file that already holds anything.

## 2. After Michael's `stop`, once the 10:30 close-out is flat: the run

**Conditions.** Every one must hold. The tool checks each itself and refuses otherwise.

- The mid-day close-out has finished flat.
- Michael has sent `stop` (or `flatten`) in Discord `commands`.
- Alpaca shows no positions and no open orders.
- The time is before 11:15 AM Central.

**The command,** from the same clean clone:

```
node <CLONE>/stacks/cyrus/tools/trail-trials.mjs --dir <CLONE>/stacks/cyrus --reviewed <COMMIT> --date 2026-12-07 --out <SCRATCH>/kc-run-2026-12-07.jsonl --trials KC
```

**How long it runs.** At most 15 minutes from its first buy, and it never starts a try that could run past 11:15 AM Central. It stops sooner when any of these happens:

- 3 useful tries are in;
- 40 tries are done;
- a try's take-profit or stop could not be read;
- a clean-up could not show the account flat;
- 2 tries in a row could not be run;
- any guard fails before a try (for example, the stop flag went off).

**How many tries, a guess.** Before each try the tool waits until the last minute's requests leave room for that whole try at its longest (about 53 requests, within its own 64 a minute). In the simulated runs that meant about one try a minute, so expect about 10 to 15 tries in the 15 minutes, not 40. This is a guess from the simulation, not a measurement; the run's record measures it. If partial fills are rare, the answer may read NOT SETTLED for want of tries.

**What it prints:**

- the tool's blob hashes;
- the chosen stocks;
- one line a try, for example: "KC try 3 on ABC: outcome 2, the exits cancelled with the rest (...)";
- "the tries ended: ..." with the reason;
- the summary:
  - "OPTION C TRIAL (KC)";
  - the counts;
  - every try;
  - the clean-ups;
  - "THE ANSWER: outcome N ..." or "THE ANSWER: NOT SETTLED (...)";
  - the footer line;
- "done; records in <file>".

The exit code is 0 for a run that ended flat, or 3 if anything was not flat or was a surprise.

**Where the record goes.** `<SCRATCH>/kc-run-2026-12-07.jsonl`, outside the repo. It holds one line for each step and one row for each try, with every read. To judge it again later, with no network and no key:

```
node <CLONE>/stacks/cyrus/tools/trail-trials.mjs --criteria --out <SCRATCH>/kc-run-2026-12-07.jsonl
```

**What Michael may see in Discord while it runs.** The worker's sweep line in `commands`, if the worker cancels a trial buy that had bought nothing yet. That is expected and harmless: the try reads "no partial caught" and the tool goes on. The tool itself never posts anything, never writes to the database, and never resumes trading.

**If it prints NOT FLAT.** Send `flatten` in `commands`. It cancels every open order and sells every position, the trial's included. Wait for its reply that the account is flat, then tell CC. Do not send `resume` or `go` until the account is flat.

- If the tool's list says a stop "reads held ... under the cancelled entry ... these shares have NO working stop", those shares are unprotected until `flatten` sells them.
- This can happen in outcome 3 if Alpaca refuses to cancel the held exits. The tool's clean-up sells only once none of the trial's own orders is open, so it stops there and says so plainly; it does not force a sale.
- `flatten` asks Alpaca to cancel every order in the account in one call, which is not the same request as the tool's own cancel, and then sells.
- If Alpaca keeps the shares tied up even so, `flatten` cannot sell them either. Its reply then says the account is not flat yet, names the stock, and says to close positions by hand. In that case close that position by hand on Alpaca's paper dashboard, then tell CC. Still no `resume` or `go` until the account is flat.

Nothing in the worker acts on the trial's shares by itself while the stop is on:

- **The carried-position check** looks only for a stock with no order from today. The trial's stock always has one, because KC picks only stocks the stack entered today.
- **The missing-exit check** walks only the worker's own entries.

So `flatten` is the recovery.

## 3. Afterwards: what Michael sends

Once the tool has printed "done" and the account is flat with no open orders, Michael sends his usual `resume`, then `go`, in Discord `commands`. Trading resumes only by Michael's own commands. The tool never sends `go` or `resume`.

The plan's section 4 also asks for a short line in `trading` when the run ends, and a full write-up in the C2 log (the record file's summary, each try with its outcome and times, and the verdict). The tool does neither; CC writes both after the run.

## Before the run: check that 10 shares fit

The day's largest position must cover 10 shares of a chosen stock, plus half a percent. For example, 10 shares at 60 dollars needs about 603 dollars. The tool keeps only the stocks that fit. If none fits, it refuses at the start with "no symbol entered today at 5 to 60 dollars has a live narrow quote and fits 10 shares in the day's largest position".

Paper only. Research input for a human decision, never an instruction to act.
