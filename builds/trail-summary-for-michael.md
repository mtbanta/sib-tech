# The trailing stop: summary for Michael (round 17, texts only, on `66aaba9`)

Research input for a human decision, never an instruction to act. Paper trading only. The full record, with every figure and its source, is the release text `builds/trail-release-text-round17.md` (the 18 known cases) and both review briefs. Every figure below is from the simulator unless it says paper, and is copied from that release text.

## What ships, and how it starts

- With `trail on uncapped` (normal days only; refused on a day with no `bracket stop X% take Y%`), a bracket's take-profit is placed 20 percent away and its stop is raised as the price rises, through the full sell gate, at most 12 raises a minute and 3 in 5 s, only while Alpaca's remaining requests are 100 or more. Exit pairs are never raised.
- It ships switched off. Until you send `trail on uncapped`, the stack behaves as v45: the same requests and orders in every seeded comparison (80 and 60 seeds, and 112 runs of a stop replaced by hand in both leg orders); the posts are the same except one alert line, which now gives the true share count (you accepted it on 2026-12-01, 9:40 PM, item 3).

## Every case where trailing on protects later than trailing off

A position "without a stop longer than with trailing off" in these cases (the numbers are the release text's):

1. **Case 2, a stop lost alone, the list hiding it, lookups unanswered, live updates silent or down** (settled, your answer 2 of 5:10 AM, Infinity): unfound for as long as both last; median 30, 71.5 and 310.5 s in outages of 15, 60 and 300 s, against 6 off.
2. **Case 3, a stop lost alone, the list hiding it, lookups answered** (accepted): median / worst 14.5 / 21 s at 1 position and 13.5 / 25.5 at 12, against 6 / 14.5 and 9.5 / 12 off (group 1's round 8 runs: worst 38 to 41 s); after a restart with 20 hidden positions up to 71.0 s (the builder's) or 89.0 s (group 2's), against 10.9 and 14.9 off.
3. **Case 4, the same after one failed ask with remaining under 100:** 19.5 s (no ruling of its own).
4. **Case 7, a take-profit part filled and Alpaca KEPT the stop** (settled, your choice (c) and 7:05 AM B): the stack replaces the kept stop at the raised price; off does nothing (0 s). Without a stop: 0.33 to 0.86 s when the replacement is accepted or refused; up to 100.9 to 117.3 s at 6 or 12 positions if every stop and sale is refused for 60 s; up to 62.8 to 79.3 s if no send is answered for 60 s. Alpaca has been seen to cancel the stop at the first piece (655 of 655 on 2026-11-04, paper), so a kept stop is not expected often.
5. **Case 8, a loss while a raise is in flight** (approved): at most 1 s.
6. **Case 9, a raise Alpaca holds 12 s or more** (A1, option B on): another stock in the same whole-account sale about 6 s more. Tuesday's paper trial saw no raise held (18 accepted).
7. **Case 10, 30 hidden positions all part filled** (settled, answer 6): a loss-stop re-sell up to 4.25 s more.
8. **Case 11, outside traffic over 130 requests a minute** (settled, answer 5): a stuck retry's longest wait 34 s at 130, 45 s and one still waiting at 150, 55.5 s against 20.5 at 160. The worker cannot make that traffic.
9. **Case 12, not proven:** a list 4 s late with both exits lost, 12.0 / 16.25 s against 10.5 / 14.75 off.
10. **Case 14, a lookup answered that does not tell which stop is in force:** asked once more half a second later, then today's handling.
11. **Case 16, Alpaca's shared requests used before a loss** (accepted, decision 2 of 9:40 PM): 20 of 21 positions lost at once with lookups failing (503), about 15 s (worst 24.5; with 100 a minute of other traffic about 19 to 20, worst 31.5) against 12.06 off; at one moment of the sync, with 100 a minute of other traffic and no outage or restart, 13.85 to 15.32 s against 12.06, with 42 to 72 rate-limit answers against 0. Stuck sales at 12 positions: within noise of off. **Close-out retries** at 12 positions: 30.6 s against 29.5 at 503, 404 and answered lookups (+1.9 s and +5.0 s at two of six lengths; 546 rate-limit answers against 480); at 6 positions the same as off. The loss stop's sale: the same as off.
12. **Case 17, a whole-account sale whose sells are refused, ending with updates down, lookups hanging and the list 60 s late** (accepted, answer 3 of 9:40 PM): the last position protected 41.0 s after at 1 position against 3.8 and 0.8 off, 58.5 s at 6 against 19.1 and 8.3.
13. **Case 18, the lookups' floor** (accepted: at about 90 remaining your decision 2 of 9:40 PM; below 83 your item 3 of 2026-12-02, "for as long as remaining stays under 83"; the 80 reserve is not lowered): a stop lost alone and not told, the list hiding it, 6 positions: at about 90 remaining 19.6 / 37.6 s after a restart and 20.7 / 28.7 tracked, against 9.5 / 12.6 and 8.7 / 10.7 off; below 83 remaining it stays unfound for as long as remaining stays under 83 (held near 75 for 180 s: 187.6 / 197.6 and 188.7 / 198.6, against 4.6 / 12.5 and 0.6 / 8.6 off). Paper lows of remaining were 141 to 169 on normal days; getting under 83 needs about 110 or more outside requests a minute, sustained (group 1's estimate, not a measurement).
14. **Case 5's leftovers** (otherwise as off or sooner): a report while the worker was down, before its first sync, or to a worker that died before its next look; one about a raise in flight at the restart that nothing tells of.

Cases 1, 6, 13 and 15 are ended (as off). After a restart the stored raised price has three short windows where a fresh stop can go in at the copy's price instead (the briefs, "The price after a restart"), and a refused raise's higher price can be used for up to 60 s (your answer 4 of 2:25 PM).

## The false alert

While a hidden raised stop is itself selling, the stack can post "I can't confirm a protective stop for X's N shares ..., and I could not sell them yet", which mentions you: 1 of 100 at 0.5 to 2 s into the stop's own sale, 6 of 20 at 8 s, 14 of 20 at 12 s (the only live raised-stop sale took 1.94 s, paper). It sends no second sale and causes no oversell. Its reason line reads "its take-profit is no longer open and its raised stop is not shown, so I cannot tell whether that stop is working or selling", with the shares held.
