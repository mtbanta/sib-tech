# Document 2: The early wake-up limits, are they still needed? (proposal, 2026-12-15 night)

Read only. Research input for a human decision, never an instruction to act. Paper trading only. M and G as above.

## What they are and why they exist

A whole-account sale, or a close-out waiting for its own sales, normally looks at Alpaca on a timer. A live order update for one of its symbols can end the wait early, so the next look comes at once. Each look costs requests. There are two limits (`src/early-wake.ts`):

- **The headroom check:** an update ends a wait early only while Alpaca's remaining requests (the governor's estimate) are at least 20 above the reserve, that is 100 or more.
- **The cap:** at most 5 early wake-ups in one wait (20 before).

**Origin** (C2 log archive 1, "Group 1 review, round 2 (2026-11-06, evening)", then "Michael's decisions after group 1 round 2": "Release 11: Both").
- With updates spread out in time, early wake-ups pushed a flatten into rate-limit answers from 5 positions, and the close-out from 12. With early wake-ups off there were none.
- Michael asked for the fix; it was built on `wake-fix` and passed group 1 in round 3 (v12, 2026-11-06, 11:57 PM).
- That reviewer noted two things: the 90-case test starts at 72, below the 100 where early wakes are allowed, so it tests timed looks only; and its control turns off only the headroom check, not the cap of 5.

## What the branch measured, and its gap

- **The branch's claim:** "0 rate-limit answers with them off, 1 to 4 more requests in hand with them" (12, 20 and 30 positions, 3 paths, cancels of 0.2 to 7 s, 5 seeds).
- **Its gap:** "off" there switches off only the headroom check. The cap stays at 5 (the control's `limit: false`).
- So the claim is "headroom check off, cap 5". It does not show that the limits can go.

## A wider probe (M, scratch copy of `bfda0bd`, the wake-fix harness)

The probe ran 576 cases: 5, 12, 20 and 30 positions; 1 or 3 entries a symbol; close-out, loss stop and flatten; cancels of 0.2, 7 and 15 s; starts of 72 and 150; Alpaca refilling 125 a minute (the wake-fix setting) or 50 (a stress case); 2 seeds. Every run ended flat, with no oversell.

**At a refill of 125 (288 cases), runs with rate-limit answers (and the answers in all):**

| Setting | Runs with rate-limit answers | Answers in all |
|---|---|---|
| Headroom check on (cap 5, 20 or none, identical) | 1 | 1 |
| Check off, cap 5 (the branch's "off") | 2 | 6 |
| Check off, cap 20 (v11) | 9 | 285 |
| Both off | 44 | 3,590 |

- **The new cases bring the problem back:** 3 entries a symbol, 7 s cancels, both limits off gives 17 runs with rate-limit answers (1,555 answers), against 0 with the check on.
- **Sale time in the same cases:** 33.0 s on average without the limits, 20.7 s with them (rate-limit pauses).
- **Below 10 left, up to 20 positions** (both refills): 24 runs with the check on; 31 with the check off and cap 5; 48 with cap 20; 79 with both off.

**At a refill of 50, every setting gets rate-limit answers:**
- 774 answers with the check on; 1,002 off with cap 5; 2,675 with cap 20; 7,587 with both off.
- The limits reduce it but cannot prevent it. These are the sale's own timed looks in a starved bucket.

**Findings:**
- The headroom check does the work. With it on, the cap made no difference in any case.
- Removing both would undo much of what option B saves, in cases the branch did not probe.

## Not probed

- Alpaca's real update timing (the probe spreads updates at random, uniformly; G; a recorded live update timeline would measure it).
- Requests that take time.
- A flatten while entries are still working at 150 a minute on a load day; refill 50 only stands in for it (G).
- The worker's real `waitEvent` (the harness copies its rule).
- More than 30 positions (the live list holds at most 30).

## Options

- **K1. Keep both and rewrite the control (recommended).**
  - The control compares on (today) with v11 (check off, cap 20) and with both off, on 12 to 30 positions, 3 entries a symbol, 7 s cancels, refill 125.
  - Asserted (M today): 0 rate-limit answers with the limits; rate-limit answers without them; at least as many requests in hand with them.
  - Cost: none in trading.
- **K2. Keep the headroom check and drop the cap.** It measured the same here. The cap is a cheap backstop if the governor's estimate is wrong or stale (G), so dropping it saves nothing measurable.
- **K3. Loosen the headroom check (for example to 10 above the reserve).** Not measured; it needs the same probe first.
- **K4. Remove both.** Not recommended: 44 of 288 runs with rate-limit answers at the normal refill, and slower sales.

## Test plan (K1)

1. The rewritten control as above.
2. Keep the 90-run sweep, and add a variant that starts at 150 so early wake-ups actually occur with the check on.
3. The refill-50 cases are reported, not asserted: neither setting prevents them.
4. Deliberate breaks: drop the headroom check, and a test must fail; raise the cap to 20 with the check off, and the control must fail.

**Recommendation (G, for Michael): K1.** It needs no change to trading code, and the control again proves what it was written to prove.
