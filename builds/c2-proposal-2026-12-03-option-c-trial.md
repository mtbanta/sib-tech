# Proposal: option C's paper test (cancel an entry's unfilled rest), Friday 2026-12-04 (2026-12-03)

Michael's item 5 of 2026-12-03 (about 10:05 AM CT, verbatim in the C2 log): "Option C's paper test plan (cancel an entry's unfilled rest), using the reviewed trial tool, for Friday's mid-day pause with my stop." A plan only, no code.

## In short

- **The question:** when the stack cancels the unfilled rest of a partly filled bracket entry, what happens to the bracket's take-profit and stop?
  - Outcome 1: they are resized to the shares bought and become active (the good case).
  - Outcome 2: they are cancelled with the rest, and the shares are left with no exits.
  - Outcome 3: they stay held for the full quantity and never activate.
  - Alpaca's documentation does not say. Its group rule ("If any one of the orders is canceled, any remaining open order in the group is canceled") suggests outcome 2. Source: https://docs.alpaca.markets/docs/orders-at-alpaca, read 2026-12-02.
- **Why it matters now:** the capped-entry proposal (proposal 3) keeps a partly filled capped entry working at its time limit until this is known. The answer decides that rule, and whether option C itself is worth building.
- **The tool:** the reviewed trail trial tool (`stacks/cyrus/tools/trail-trials.mjs`, its core and judge, merged as piece f), which brings its guards, request cap, final look, clean-up, record file and written verdict rules. It needs **one new step, KC**. That is new money-touching code (it sends orders and cancels), so KC needs a group 1 and a group 2 review before Friday's run. Michael's reviewed-tool condition holds only once KC itself has passed.
- **When:** Friday after the 10:30 close-out is flat and Michael has sent `stop`, from about 10:35 AM, for at most 15 minutes, at most 80 requests a minute.
- **Expected yield:** paper gives partial fills at random about 10% of the time (documented, https://docs.alpaca.markets/docs/paper-trading, read 2026-12-02), and most finish within about a second. So only a few tries catch a partial in time.
  - The plan runs up to 40 tries and stops early once 3 tries have each caught a partial and been read through.
  - **A guess:** 2 to 6 informative tries. Fewer than 2 means "not settled", which is never read as a pass.

## 1. What KC does, one try

1. **Pick a name.** It must already pass the tool's guards: traded by the stack today, priced 5 to 60 dollars, and 10 shares within the day's approved largest position.
2. **Buy 10 shares as a bracket, exactly as the worker would** (`submitEntry`):
   - a market bracket, with the day's `bracket` distances, stop below and take-profit above;
   - client id `trial-...`, so the worker never takes it for its own.
   - The entry is marketable on purpose. While Michael's stop is on, the worker's sweep (`sweepEntriesWhileStopped` in `risk.ts`, run with each order sync, every 10 s) cancels any buy that has not started to fill. It leaves alone a buy that has started to fill, which is the case being tested.
3. **Watch the entry by its id**, 4 reads a second for up to 3 s after Alpaca accepts it.
   - At the first read showing `partially_filled` (some shares bought, the rest open), send one cancel to the entry.
   - If the entry reads `filled` first, the try is "no partial caught". It goes straight to the clean-up and is counted, but tells nothing about option C.
4. **After a cancel,** read the entry and both exits by their own ids every 0.5 s for up to 10 s. Record for each:
   - status, quantity, filled quantity, and Alpaca's own times (`canceled_at`, `filled_at`, `updated_at`);
   - the position's quantity;
   - whether the exits' quantity changed to the shares bought, and whether their status left `held`.
5. **Classify the try** by rules written before the run (section 3), then clean up:
   - cancel anything left open;
   - sell what is held to flat through the tool's own sale path;
   - check flat (at most 3 rounds, 1 s then 2 s apart, as built).

**Requests per try:** 1 entry, up to 12 reads while watching, 1 cancel, up to 20 reads after it, then the clean-up (1 or 2 sales, about 4 reads). That is about 40 for an informative try and about 18 for a try with no partial caught. At the tool's 80 a minute that is about 2 to 4 tries a minute, so 40 tries fit in 15 minutes only if most catch no partial. The run stops at 15 minutes whatever the count.

## 2. Guards (reused from the reviewed tool, plus two)

**Reused, each checked before every try** (the runner stops at the first failure and cleans up):
- today's New York date equals `--date`, and the time is before 11:15 AM Central;
- the mid-day close-out finished flat (day phase `midday` with `middayFlat: yes`);
- the stop flag is on from Michael's own `stop` or `flatten`, never the daily loss stop;
- Alpaca's clock is open, and Alpaca is flat (no position, no open order) before each try and after its clean-up;
- the day's approved largest position and loss stop are respected, and the tool refuses after any loss stop that day;
- at most 80 requests a rolling minute;
- every wait is bounded, with growing gaps;
- the tool runs from a clean clone of the reviewed commit (`self-check.mjs`), and its record file is outside the repo.

**New for KC:**
- (a) at most 40 tries and 15 minutes;
- (b) the run ends early after 3 informative tries, or after any try where an exit cannot be read or the clean-up cannot show flat.

**Retry rule:** none of KC's steps retries a refused order. The cancel is sent once. Only the reads repeat, on the fixed schedule above. That is a bounded count with fixed gaps, which meets the standing rule that every retry loop has a limit and a backoff.

## 3. How each try is judged (written before the run)

- **Outcome 1, exits resized and active:** within 10 s of the cancel, both exits read live (`new` or `accepted`) for a quantity equal to the shares bought. The position equals that quantity.
- **Outcome 2, exits cancelled:** both exits read `canceled` with a `canceled_at` at or after the entry's, allowing the tool's usual 10 ms. The position is above zero.
- **Outcome 3, exits held:** after 10 s both exits still read `held` for the original 10 shares. The position is above zero.
- **Crossed:** the entry read `filled` (all 10) despite the cancel. Same as a cancel that crosses a fill on load days. Counted, not informative.
- **Not settled:** anything else. That covers a missing time, a read that failed, an order still settling, a mixed answer (one exit cancelled, one live), or a time limit.

**The overall answer:**
- an outcome seen in at least 2 tries, with no other outcome seen, is the answer;
- anything else is "not settled" and is reported as such, with every try listed.

## 4. What Michael gets, and what follows

- A short line in `trading` when the run ends, then a full write-up in the C2 log: the record file's summary, each try with its outcome and times, and the verdict.
- **If outcome 1:** option C works as hoped. Capped entries can cancel a partly filled rest at their time limit, and the protection is Alpaca's. Option C for market entries becomes a cheap build.
- **If outcome 2:** cancelling the rest leaves bare shares. The stack's missing-exit path would protect or sell them, with a gap of 1.4 to 5.6 s (paper fresh stops, measured).
  - The recommendation then: do not cancel partly filled entries, or cancel and immediately protect, as a build of its own.
- **If outcome 3:** the stack would think the shares protected when they are not. Partly filled entries must never be cancelled, and the build checks that the stack would notice.

## 5. What has to happen before Friday

1. Michael's yes to this plan, with any changes.
2. Build KC in the trail trial tool:
   - the step, its judge rules, `--trials KC`, the 40 and 15 minute limits, and tests against a simulated Alpaca for each outcome and for the sweep's interference;
   - group 1 and group 2 reviews, up to 3 rounds each.
   - This runs alongside tonight's capped-entry build (item 6). If both cannot pass in time, Michael chooses which goes first. The builder recommends capped entries first and KC on Friday morning, as long as KC passes before 10:30.
3. On Friday: the tool's `--check-only` before 10:30, then the run after Michael's `stop` once the close-out is flat. After the run, Michael's `resume` or `go` as usual. The tool never resumes trading.

## What is measured and what is not

- **Measured:**
  - most paper partial fills finish within about a second (2026-12-02, slow-fill proposal);
  - a cancel that crosses a fill makes Alpaca cancel both exits (24 of 24 on 2026-11-11);
  - paper fresh stops take 1.4 to 5.6 s;
  - the worker's sweep of unfilled buys while stopped (code).
- **Documented:**
  - exits activate only after a complete fill;
  - the group cancel rule;
  - random partial fills about 10% of the time on paper.
- **Guess, and what measures it:** how many tries catch a partial (this run); which outcome Alpaca gives (this run).

Paper only. Research input for a human decision, never an instruction to act.
