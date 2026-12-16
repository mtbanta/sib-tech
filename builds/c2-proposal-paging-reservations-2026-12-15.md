# Document 1: Paging part 2, the reservations and the stuck retries' overdraft (design, 2026-12-15 night)

Read only; nothing in the repo was changed. Experiments ran on throwaway clones of `bfda0bd` in the analyst's scratch folder (deleted after). Research input for a human decision, never an instruction to act. Paper trading only. M = measured in the simulator or the repo's tests (not at Alpaca); G = guess, with what would measure it.

## Why changing a number cannot work

- **The 5-second window:** a protective retry (P1) is granted only if what was sent in the last 5 s, plus room reserved and not yet sent, plus its own size, is at most 15. A size above 15 is never granted, so the retry would stop for good.
- **The re-sell's constant is also its own count limit:** raising it to 20 also raises where its count stops, so it could then send about 25.
- **The 60 ceiling (Michael, 2026-11-09):** a close-out retry above 60 never fits, so it would go out only when forced, from 2:58 PM.
- **Correction (M, scratch `measure-closeout.ts`):** the logged 74 includes 4 clock reads, a separate Alpaca bucket never charged to a reservation. The charged worst is 70 at 30 positions, 60 at 20 and 50 at 10.

## 1. The loss stop's re-sell (15 reserved; up to 20 sent)

**Cause (M):** its own count treats each open-orders read as 1 page. With paging each read costs 2, and a check makes up to 5 such reads, so 15 + 5 = 20.

Options:
- **R1, count what was really sent (recommended).** The check reads its reservation's own count of requests sent (`used`, counted at sending). It estimates the next step at 3 for a gate read and 4 for a sale after a refusal. The size stays 15, and 15 becomes the real most.
  - Measured (M, scratch prototype, the branch's worst-case test reworked):
    - at most 13 a check with every sale refused, 15 with sales accepted;
    - 2 to 3 refused sale attempts a check (4 today);
    - 11 accepted sales a check (12 today); 30 positions still take 3 checks, 5 s apart.
  - Risk: a list over 500 open orders takes a third page, so a check could go over by about 1 per extra page (G; the reader stops at 5 pages).
  - Files: `risk.ts` (`retryLossStopCheck`).
- **R2, keep its own count but at 3 and 4.** It measured the same, but it drifts again whenever a read's page count changes.
- **R3, reserve 20 against the minute only.** Up to 20 requests could then land in one 5-second window, crowding out urgent work. Not recommended.

Tests (R1):
- the worst case (1 to 30 positions, reads of 0 to 1.1 s, sales refused or accepted) stays at or under 15;
- an empty open list (1 page) leaves room for one more sale;
- a deliberate break that restores the old count is caught.

Bounds kept: 15 a check, a check every 5 s, the backoffs of 5 to 30 s and 10 to 60 s.

**Of the 10 failing tests:** none. It fixes the pinned 20 and round8's 16 over-size tries.

## 2. The stuck retry (10 reserved; up to 38) and the overdraft (12 and 36)

**Measured (M, a recording preload over the full suite):**
- The usual full-path try sends **13**: a lookup, 5 positions reads, 3 open-orders reads of 2 pages each, and the sale. That is the 10 it was written for plus one end page per open-orders read, as entry 198 says.
- The outliers are tries that cancel and then wait inside the try (up to 6 s, a look every 250 to 800 ms, 3 requests a look): 38 (`release-2026-11-12`), 37 (`release-r1`, `trail-random`), then 26, 25 and 18.
- The overdrafts are 13 against 10 (G arithmetic: 12 = 4 tries x 3, 36 = 12 x 3).

Options:
- **S1, size 13 alone.** Measured (M, full suite):
  - it fixes the 3 overdraft tests;
  - 87 of 1,075 tries still go over, all of them cancel-and-wait tries;
  - a refused position gets 5 tries a minute instead of 6;
  - 3 tests that pin 10 then fail.
- **S2, size 13, and a stuck retry that cancels makes one look and ends (recommended).** It uses the timed-out stop try's existing shape (a 500 ms wait after the cancel); the sale comes at the next try, at least 2 s later.
  - That shape is already bounded: 1,728 tries, most 12 of 13, none over (M).
  - Cost: a sale that needs a cancel comes about 1.5 to 3 s later (G; to be measured by the stuck-sale timing tests).
  - A scratch prototype also failed 2 tests (rulings round 1, finding 2). Cause not traced; it must be resolved in the build.
  - Files: `risk.ts`.
- **S3, size 13 plus top-ups.** Each look beyond the reservation asks the budget for 3 more and waits if refused. Overdraft 0 by construction, but it needs a new shared-budget method, and looks thin out in busy windows.
- **S4, reserve 40 against the minute only.** It drops the 5-second protection and lets only one try start at a time. Not recommended.

Every option keeps the limit (60 of 75 a minute, 15 in 5 s) and the backoff (2 s gap, then room waits of 0.5, 1, 2 and 4 s).

Tests:
- a sweep of stuck tries (with and without a cancel, cancels of 0.2 to 7 s, multi-page lists): worst equals the size, no overdraft;
- the time to sale is pinned;
- a deliberate break that restores the 6 s wait is caught.

**Of the 10:** 3 are resolved by size 13 (M): the two "60 of 75 ... timed-out try (due 40 and 45 s)" and "rechecks leave room". Two still fail with 13 (M):
- "B3 shape";
- "an unclear fresh stop's lookup" (minute peak 53, the test needs over 60).

Their set-ups assume tries of 10 to fill the 60, so with 13 the lookup never needs the urgent room they check. Re-shaping them needs Michael's yes.

## 3. The close-out retry (min(60, last cost))

**Measured (M, scratch `measure-closeout.ts`; charged requests, worst of 9 timing cases, no live updates):**

| Retry form | 10 | 20 | 30 positions |
|---|---|---|---|
| Regular (whole account, up to 4 rounds, then a wait for its own sales) | 50 | 60 | 70 |
| Mid-day, second, afternoon (one round, 10 symbols) | 47 | 49 | 49 |
| Whole account, one round, no wait | | 38 | 48 |
| Batches of 15 symbols | | 64 | 64 |

Why the forms differ:
- The regular retry costs about 40 + n.
- A batch costs more per symbol, because it cancels each order by its id where a whole-account sale sends one "cancel all".

**A second gap:** "last cost" can be too low. After a cheap try (11) the next retry reserves 11 but can send 49.

Options:
- **C1 (recommended).** The regular close-out's retry runs one round, whole account, without waiting for its own sales; the next retry, 20 s later, checks whether the account is flat.
  - Real most 48 (M).
  - Every close-out retry reserves its form's fixed measured most (about 50) instead of "last cost", under the 60. Nothing is forced before 2:58, and the first try is unchanged.
  - Cost: a cancel slower than the round's 6 s wait sells at the next retry, 20 s later (G; the sweep's time to flat measures it).
  - Files: `worker.ts`, `midday.ts`.
- **C2, batches of 5.** Most 47 (M), but 6 retries at 30 positions, about 100 s. Not recommended.
- **C3, reserve 40 + n and lift the regular retry's ceiling to 75.** That changes Michael's 2026-11-09 ruling, so it is his call. It leaves 5 for urgent work while it runs.

Tests:
- every form at 10 to 30 positions with 3 cancel and 3 fill times: charged requests within the reservation;
- flat in every case;
- time to flat against today's;
- the 2:58 forced path still works;
- the pinned 74 re-pinned on charged requests.

**Of the 10:** none.

## The 10 failing tests, mapped

| Test | Resolved by |
|---|---|
| "60 of 75 ... due 40 s", "due 45 s", "rechecks leave room" | stuck size 13 (M) |
| B3 shape; "unclear fresh stop's lookup" | re-shaping the scenario after the size decision (Michael's yes) |
| r1-recancel x 2 | the re-cancel guard he approved (entry 205) |
| list-lag x 2 | outside these reservations: each recheck now costs 3 |
| trail-r8 | outside these reservations; the same before option B |
