**Header of split 31, added 2026-12-21, about 12:55 PM CT, at the session restart (Michael's standing archiving rule: at every session restart; the live log holds only open work and recent entries).** This file is the running C2 log; new entries go at its end.

- **Michael's decisions in force are in `builds/c2-decisions-in-force.md`,** each once, word for word, with its date and the archive and heading it came from, followed by the superseded and the spent ones. This log carries no copies of older decisions of his.
- **The archives.** The whole log as committed at `b7353c5` is in `builds/build-c2-log-archive-31.md`, byte for byte after an index of its headings; older archives are listed in CLAUDE.md. "The C2 log" means this file and all its archives.
- **Kept here, as copies (byte for byte apart from the "(copy from archive 31) " prefix on each heading; originals stay in archive 31):** Friday's handoff of 3:18 PM, this session's instructions saved verbatim and the session start. They hold the open work.
- **Not kept here, in archive 31:** Friday's three reviews in full, and the item 3 diagnosis of Friday's failed 12:30 list with the text of proposals P1 and P2 ("Item 3: why there was no live list for session 3"), which still wait for Michael and are summarized in the handoff kept here; Thursday's handoff, the short command reply (v79) and split 30's notes.

## (copy from archive 31) Handoff for the next session (written 3:18 PM CT Friday 2026-12-18, by `date` 15:17)

This replaces the 3:38 PM Thursday handoff and its 11:12 PM addendum (copied above from archive 30) for everything it covers. Research input for a human decision, never an instruction to act. Paper trading only.

**Live:** Fly **v79** = `main` `0b89767` (v78's after-open list settings plus the short command reply), close-out at 15. **Rollback: `rollback-v79`, then `rollback-v78`, then `rollback-v77`, then `rollback-v74`**; never v75, v76, a trial commit or `rollback-trial-230`. Nothing was deployed today.

**Waiting for Michael (decisions from today's reviews, all proposals only):**
1. **Whether Friday's after-open settings carry into the 2:30 week, and which opening price to use** (entry 208; the end-of-day review's facts above). Part B of `builds/plan-friday-and-230-week-2026-12.md` is built and reviewed (group 1) only after this decision, deployed after today's close and before 8:00 AM Monday 2026-12-21; until then Monday would run v79 as it stands (after-open list on, close-out 15).
2. **The failed pause list (item 3):** P1 (build from the last good round when only the latest failed, within 30 s of the list time) and P2 (3 tries with growing waits inside a round). Money code: his yes, then group 1. Until fixed, one timed-out read can again cost a session.
3. **The 9:00 burst:** four option Q steps waited in turn in the one sale queue (7.1 to 8.9 s each after the queue wait; WFC a real 24 s gap); 21 entries took 1.3 to 5.4 s to acceptance. Options for him: protection tries for different symbols not waiting behind each other; a pair instead of a sale when an entry fills whole across our cancel; spreading the first-entry minute. Money code, group 1. Suggested first: watch the next after-open day's 9:00 minute.
4. Unchanged from Thursday: the short-position fixes (`short-fixes-2026-12-17`, `e6bc0b4`, group 1 PASS, unmerged; before any live trade); the 2:45 flat-time fallback; the paging proposals (R1, S2, C1) and K1; the briefs' backlog; the `midday.test.ts` flake; the reviewer's notes 1 to 10 on the short reply; whether to add Alpaca's sign for a short to `builds/live-test-checklist.md`.

**Monday 2026-12-21's three waits** (if this session is not open Monday morning; copy `builds/session-tools/phase-wait.mjs` into the session's scratch folder, start each as its own background command, no trailing `&`, before 10:25 AM CT; check each `.result` after any compaction and at least every 30 minutes):
- `node phase-wait.mjs mon-midday 2026-12-21 midday 2026-12-21T16:30:30Z 30 300 2026-12-21T19:30:00Z 2026-12-21T19:32:00Z` (then `builds/midday-review-brief.md`);
- `node phase-wait.mjs mon-midday2 2026-12-21 midday2 2026-12-21T18:30:30Z 30 300 2026-12-21T20:30:00Z 2026-12-21T20:32:00Z` (the same brief);
- `node phase-wait.mjs mon-eod 2026-12-21 summary 2026-12-21T21:05:30Z 30 300 2026-12-22T03:00:00Z 2026-12-22T03:02:00Z` (then `builds/daily-review-brief.md`).
If Part B ships for Monday, check the plan for the close-out time the reviews should expect (30, 2:30 PM CT); the mid-day pauses and the 3:05 summary are unchanged.

**Analysts:** give each `builds/session-tools/common-rules.txt` (the folder rule word for word), Michael's answer 1 of 2026-12-17 on account fields, and today's lesson: every large output through the time-limit script (today two analysts had a harness-saved file under the home folder, not opened).

**This session:** splits 30 (log) and 24 (PROJECT_STATE.md) at the start, both proved. Guard refusals of the coordinating session: 0. Slips of the coordinating session: compound commands at the start (`cd ... &&`, `;` chains) before re-reading the command-style rule; one heading phrase in the 12:30 notes was a guess ("the after-open design"), replaced by the stored fact before the commit. The analysts' slips are in their saved reports. Processes: the end-of-day wait fired and ended; the heartbeats ended or were stopped; none of the agents' processes left.

## (copy from archive 31) New session: Michael's instructions (Monday 2026-12-21, received about 12:52 PM CT by `date` 13:52 Eastern), saved verbatim

In the session, at its start. His message, word for word:

```
New session, Monday 2026-12-21, about 12:50 PM CT. Paper trading only. Live is v79 (close-out at 15); rollback-v79, then rollback-v78, rollback-v77, rollback-v74. The 2:30 week release was NOT deployed.

Start: read CLAUDE.md, PROJECT_STATE.md's resume note, the handoff at the end of builds/build-c2-log.md and builds/c2-decisions-in-force.md. Use this session's own scratch folder. The strategy chat has its own clone: fetch before every push, and leave strategy/ alone.

Today's waits were never set because I was traveling.
1. First: set the end-of-day wait from the handoff (today's date) so the end-of-day review runs after the 3:05 PM summary.
2. Then run today's 10:30 and 12:30 reviews now, one after the other, with the briefs as merged. For each: the pass rule; each close-out's time to last sale and time to confirmed flat; worst time without a stop; leftovers or market sales; the 8:55 list and the pause lists (built or failed, how many qualified); the position cap (refusals per minute); and option Q's cases separately, with each one's time without a stop and any queue wait. Say whether the 12:30 list built today, since it failed on Friday.

Keep Alpaca reads light: the market is open. No deploys during market hours. No change to money code.

When you stop (after the end-of-day review, unless I say otherwise): log, update the handoff and PROJECT_STATE.md, push (fetch first), disk hygiene, stop every process, then send "safe to restart". Subagents get the folder rule word for word.
```

## (copy from archive 31) Session start: the end-of-day wait set, the 10:30 review started (written 12:53 PM CT Monday 2026-12-21, by `date` 12:53)

Research input for a human decision, never an instruction to act. Paper trading only.

- **The Mac's clock is on Eastern time today (Michael is traveling).** Times here are Central, read with `TZ=America/Chicago date`. The wait's times are in UTC, so the zone does not affect it.
- **Item 1:** `node phase-wait.mjs mon-eod 2026-12-21 summary 2026-12-21T21:05:30Z 30 300 2026-12-22T03:00:00Z 2026-12-22T03:02:00Z` started as its own background command from this session's scratch folder. The two mid-day waits were not set: both moments have passed.
- **Item 2:** analyst `mon-1030` started with the folder rules word for word, `builds/session-tools/common-rules.txt`, the mid-day brief as merged and `analyst-items-2026-12-21.txt` (Michael's item 2 word for word, the clock warning, light Alpaca reads). The 12:30 analyst follows it.
- Stored day record read once at the start (M, Supabase, read only): both pauses flat; the 12:30 pause list was built today (`pauseList2`, 9 names); the 10:30 pause list has 15 names and the 8:55 list 30.
- Free space 78 GB (M, `df -h /`).

## Split 31 of this log and split 25 of PROJECT_STATE.md (written 12:55 PM CT Monday 2026-12-21)

Michael's standing archiving rules (2026-12-01 and 2026-12-03): at every session restart. Base `b7353c5`. Proofs: `node builds/session-tools/check-split31.mjs b7353c5` and `node builds/session-tools/check-ps-split25.mjs b7353c5`.
- **The log:** the whole log is in `builds/build-c2-log-archive-31.md`; the live log keeps Friday's handoff and this session's two entries as copies.
- **PROJECT_STATE.md:** the two resume notes of Thursday 2026-12-17 (11:12 PM and 3:38 PM) moved to `PROJECT_STATE-archive-25.md`, replaced by a pointer line.
- **A miss of split 30, fixed here:** entries 211, 212 and 213 of `builds/c2-decisions-in-force.md` still named "live log" as their source after split 30 moved their originals to archive 30, so `check-decisions-in-force.mjs` failed at this session's start (3 failures, M). Their labels now say archive 30; no word of Michael's changed.

## Monday 2026-12-21 10:30 review (analyst mon-1030, read only), saved in full (written 1:03 PM CT Monday 2026-12-21, by `date` 13:02)

Run late: Michael was traveling, so no wait was set; the analyst started about 12:53 PM CT with Michael's folder rules word for word, `builds/session-tools/common-rules.txt`, the mid-day brief as merged and `analyst-items-2026-12-21.txt`. Research input for a human decision, never an instruction to act. Paper trading only.

**Builder's notes (not the analyst's words):**
- The text below the notes is the analyst's own saved file (`mon-1030/report.md` in the session's scratch folder), unchanged.
- **Pass rule: DOES NOT HOLD** on the same criterion as Friday, "no safety sale is delayed": four of five option Q pairs in the 9:00 burst took over 5 s after the queue wait (TPR 7.46 s the clear case; RIVN 5.46, BSX 5.35, CMG 5.26 near the line).
- **Second after-open day, same place:** raw times without a stop were longer than Friday's (worst BSX 35.11 s against 24.03 s), mostly the one sale queue; three fast sales that sold nothing (NU, COP, NFLX) held it about 30 s in all (inferred by the analyst from end times).
- **The 10:30 close-out:** 20 positions, all moves accepted, no leftover, no market sale; last sale 7.016 s, confirmed flat 8.236 s; worst time without a stop 2.58 s (RBLX).
- **Lists:** 8:55 built on its second try (85 qualified, 30 listed); 10:30 pause list built (15 qualified, 15 listed). Cap refusals 1,049.
- **The builder's slip:** `analyst-items-2026-12-21.txt` listed "last equity" among the readable account fields; entry 210 allows only equity, cash and buying power. The analyst followed entry 210 and did not read it; the file is corrected and the 12:30 analyst told.

Monday 2026-12-21, 10:30 mid-day review (analyst mon-1030), v79 (`0b89767`), normal day, the after-open list's second day, close-out setting 15. Read only. Paper trading only. Research input for a human decision, never an instruction to act.

Run late (Michael was traveling, no wait was set): started 12:53 PM CT. Sources: the run log (`events`, 2026-12-21 04:00Z to 16:40Z), `trading_days`, `orders` and `refusals` (Supabase, begin read only); Alpaca's order list through the kept script (06:00Z to 16:40Z, flat: 146 rows, 29 buys, 13 requests, `complete: true`), read once at about 12:54 CT; Alpaca fills with the allowed fields only (92 fills) and equity, cash and buying power, read once at about 12:55 CT (3 requests in all). For the comparison, Friday's 9:00 `accept_ms` and a few run log rows (Supabase). Times are CT unless marked Z. "A" is Alpaca's clock, "W" the worker's; the gap between them is not measured. All figures are measured from those records unless marked inferred.

## Settings in force

The stored `worker_started` row of 2026-12-18 05:09:49.057Z is still the latest; no later one, no `setting_invalid`. `liveListTime` 25, `firstEntryMinutesAfterOpen` 30, `liveListSize` 30, `maxOpenPositions` 20, `listCheck` "on", `trendPreset` "aggressive", `closeoutMinutesBeforeClose` 15, pauses 10:30 and 12:30. Day record: approved; largest position 250, loss stop 500, 100 trades a minute, borrowing cap 1; `capped` on 0.20, `exitPair` on, trail on uncapped (0.50, 0.25), bracket stop 1.00 take 2.00 (commands at 07:28:25); armed 08:25:05.144.

## Pass rule verdict: DOES NOT HOLD (one criterion: "no safety sale is delayed")

- Highest accepted orders a minute: **21** (09:00, Alpaca's submitted times; busiest 60 seconds also 21). All 29 entries are at Alpaca, 0 refused by it.
- Rate-limit errors: **0** in every `governor_stats` row of the session.
- Remaining against the reserve of 80: lowest **179** in the 9:00 burst (row of 09:01:15), 181 in the close-out minute. The lowest stored value is 130, in the first row at 08:30:08, still above 80; I read that row as covering the long time before the open, not a session minute (inferred from its request total of 47,270). `refusedByGovernor` 0. No dip.
- **No safety sale delayed: does not hold.** Five option Q exit pairs at 9:00. After taking out the one-at-a-time sale queue's wait, four of the five still took over 5 s: TPR 7.46, RIVN 5.46, BSX 5.35, CMG 5.26 (DXCM 3.90). **TPR is the clear case** (no sale ahead of it; 7.25 s if its 0.21 s from decision to turn is also taken out) and settles the verdict alone. The other three are only 0.26 to 0.46 s over, and each figure mixes Alpaca's clock and the worker's, whose gap is not measured, so they are near the line, not clear failures. The stored rows do not split the reads inside each try between the worker and Alpaca's slow answers, so, as on Friday, I have not used slow reads to pass the morning. Whether they count as Alpaca's part is still Michael's call.
- Mid-day close-out flat by about 10:35: **yes**, flat at 10:30:08.236; `middayFlat: yes`.

## The 10:30 close-out: the five lines

1. **Time without a stop:** 20 positions. 13 sold in one piece (0 s). 7 sold in pieces (Alpaca cancels the stop at the first piece): RBLX 2.58 s (worst), RIVN 2.30, BSX 1.99, ABT 1.56, TPR 1.31, DXCM 0.64, GM 0.64. **Worst RBLX 2.58 s; median 0 s; total 11.02 s.** (First to last piece, Alpaca's clock.) Friday: worst 2.27, median 1.26, total 16.17. Under the 5.36 s worst of 2026-12-02.
2. **Leftovers:** none. Every move sold its whole position.
3. **Market sales below the stop:** none (no market sale at all; every fill at or above its limit and its stop).
4. **Time to last sale: 7.016 s** (due 10:30:00.000 W, RIVN's last piece 10:30:07.016 A; two clocks). Friday 6.915.
5. **Time to confirmed flat: 8.236 s** (`liquidation_result` `flat: true`, stored `at` 10:30:08.236, the database's clock; gap not measured). `closeout_result` stored 08.253. Friday 14.775: today one round was enough and no cancel of everything was needed.

No gate refusal (`sell_refused`, `sell_failed`), `sale_blocked` or invalid-number row.

- Timing (W): triggered 00.001 by "timer"; started 00.070; sale's turn 00.284; move phase 01.338; first replace 01.555; last 03.709 (20 requests, span 2,154 ms, `maxInFlight` 4, `stoppedBy` null); positions re-read from 06.778. No cancel of everything sent. Reads before the moves: positions 508 ms, open orders 465 ms.
- Moves: 20 tried, 20 accepted, 0 refused (no Alpaca refusal text), 18 filled within the 3 s fill wait (to about 06.71) and 2 just after it (RBLX 06.713, RIVN 07.016), before the sale's positions read answered at 07.208, so 0 fallbacks, 0 skips, no `move_wait_cap_reached`, no `move_phase_no_room`, no R1 rows.
- `floorWhy`: fresh_bid 17, stale_quote 1 (BA, 8.1 s old), under_floor 1 (TMUS), trade 1 (XOM), no_quote 0. Fresh_bid fills against the bid less 1 cent: at or above for 16, below for CVX (203.09 against 203.11). No fresh_bid row had its bid less 1 cent at or above its old limit.
- Time to fill (two clocks): lowest 731 ms (VST), median 1,921, highest 3,987 (RIVN). Stop cancelled by Alpaca on all 20; live updates on for all 20.
- Queue waits (Nov 18 ruling): none; no market sale was queued.
- Requests: 102 in the 60 s to 10:30:09.9 (first tries 25, routine 60, raises 12, clock 7, P2 4; `lowestRemaining` 181).
- Shares after the close-out ended flat: none found (no sell fill after 10:30:07.016 up to 10:40, Alpaca's fills net to zero in every symbol).
- Entries after the pause: none (last entry 10:28:50). "paused for the mid-day cycle" refusals 184 from 10:30 to 10:39.

| Sent | Sym | Sh | Old TP | Limit | Stop | Bid | Q age ms | Why | Acc | Stop canc. | TTF ms | Fallback | Pieces | Fill |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 01.555 | BA | 1 | 189.48 | 158.53 | 158.51 | 159.90 | 8082 | stale_quote | yes | yes | 1976 | no | 1 | 159.900 |
| 01.555 | ASTS | 7 | 40.52 | 33.45 | 33.43 | 33.62 | 1142 | fresh_bid | yes | yes | 897 | no | 1 | 33.630 |
| 01.555 | ABT | 2 | 126.56 | 104.44 | 104.42 | 105.47 | 370 | fresh_bid | yes | yes | 3269 | no | 2 | 105.475 |
| 01.556 | BSX (pair) | 4 | 54.43 | 44.93 | 44.91 | 45.44 | 263 | fresh_bid | yes | yes | 3618 | no | 3 | 45.440 |
| 01.738 | CMG (pair) | 2 | 43.52 | 35.92 | 35.90 | 36.51 | 1166 | fresh_bid | yes | yes | 2012 | no | 1 | 36.510 |
| 01.818 | COP | 1 | 157.81 | 130.80 | 130.78 | 132.02 | 78 | fresh_bid | yes | yes | 1083 | no | 1 | 132.010 |
| 01.968 | CSX | 5 | 57.53 | 47.48 | 47.46 | 47.99 | 116 | fresh_bid | yes | yes | 1628 | no | 1 | 47.990 |
| 02.171 | CVX | 1 | 242.74 | 200.28 | 200.26 | 203.12 | 43 | fresh_bid | yes | yes | 821 | no | 1 | 203.090 |
| 02.183 | DXCM (pair) | 2 | 96.76 | 79.84 | 79.82 | 80.53 | 2317 | fresh_bid | yes | yes | 1866 | no | 2 | 80.670 |
| 02.196 | GM | 2 | 105.32 | 88.16 | 88.14 | 89.02 | 429 | fresh_bid | yes | yes | 2044 | no | 2 | 89.025 |
| 02.235 | HAL | 8 | 35.95 | 29.94 | 29.92 | 30.04 | 733 | fresh_bid | yes | yes | 840 | no | 1 | 30.030 |
| 02.522 | NFLX | 3 | 75.49 | 62.30 | 62.28 | 62.85 | 494 | fresh_bid | yes | yes | 2283 | no | 1 | 62.850 |
| 02.622 | NKE | 7 | 37.92 | 31.30 | 31.28 | 31.60 | 439 | fresh_bid | yes | yes | 2032 | no | 1 | 31.610 |
| 02.747 | PLTR | 1 | 246.94 | 203.74 | 203.72 | 204.00 | 606 | fresh_bid | yes | yes | 1363 | no | 1 | 205.310 |
| 02.777 | RBLX | 3 | 92.22 | 77.06 | 77.04 | 77.86 | 1502 | fresh_bid | yes | yes | 3936 | no | 3 | 77.860 |
| 03.029 | RIVN (pair) | 13 | 15.92 | 13.16 | 13.14 | 13.56 | 60 | fresh_bid | yes | yes | 3987 | no | 4 | 13.560 |
| 03.110 | TMUS | 1 | 200.03 | 167.60 | 167.58 | 159.05 | 429 | under_floor | yes | yes | 1646 | no | 1 | 169.080 |
| 03.196 | TPR | 2 | 148.24 | 122.31 | 122.29 | 123.33 | 1096 | fresh_bid | yes | yes | 2270 | no | 2 | 123.330 |
| 03.259 | VST | 1 | 178.46 | 147.25 | 147.23 | 148.29 | 1047 | fresh_bid | yes | yes | 731 | no | 1 | 148.730 |
| 03.709 | XOM | 1 | 185.98 | 154.26 | 154.24 | 148.07 | 277 | trade | yes | yes | 1663 | no | 1 | 155.630 |

## The after-open list

- **8:15 watch set:** `watch_set_done` 08:15:08.382, size 300 (pass floor 786, ceiling 250 dollars). `shadow_watch_set` 08:16:03.
- **List hold:** on at 08:25:08.132.
- **8:55 list: built, on the second try.** First try 08:55:05.082 stopped with `list_time_retry` "no price read at the list time" (warning, stage "build"): no price read had started at or after 8:55:00 yet. The step's own 30 s wait and fresh read then worked: `list_time_built` 08:55:40.401, aggressive, 101 of 101 rounds good, **85 qualified**, 30 listed, skips "not up enough" 215. Hold cleared 08:55:46.764 (Friday 08:55:15.624), so the list was in force 31 s later than Friday and well before the 9:00 first entry. No entry was lost to it. Friday had 182 qualified.
- Listed: PLTR, ASTS, NFLX, XOM, NKE, RBLX, HON, GM, VST, BA, VRT, TPR, CMG, CVX, CSX, ALNY, TWLO, NU, HONA, TTWO, RIVN, COP, DXCM, ABT, TMUS, RPRX, RDDT, RKT, HAL, BSX.
- **10:30 pause list (opens session 2): built.** `pause_list_built` 10:30:10.000, 39 of 39 rounds good, **15 qualified, 15 listed** (Friday 57 and 30): ANT, CSCO, ORCL, FSLR, ADBE, COP, UPS, RIVN, COF, DASH, TMUS, HZN, BMNR, RVMD, VYLR. Hold cleared 10:30:11.208 (by rescreen, 1 try). With 15 names, session 2 cannot reach the cap of 20.
- `list_watch_error` 0, `shadow_error` 0, `pause_list_failed` 0 up to 10:40. `shadow_pause_refs` written 10:31:05.594.
- First entry 09:00:00.105 (as set). "first minutes of the session" refusals 190 (08:55 to 08:59).

## The position cap

One row a minute per reason; minutes are the row's write time. Names and exact times of refused entries: **not recorded**.

- **"open positions cap reached": 1,049** in 87 rows (Friday 1,404 in 86), 3 to 23 a minute: 09:00 6, 09:01 12, 09:02 14, 09:03 14, 09:04 11, 09:06 19, 09:07 11, 09:08 18, 09:09 19, 09:10 12, 09:11 16, 09:12 14, 09:13 16, 09:14 15, 09:15 14, 09:16 14, 09:17 18, 09:18 13, 09:19 10, 09:20 12, 09:21 6, 09:22 23, 09:23 13, 09:24 14, 09:25 14, 09:26 11, 09:27 11, 09:28 14, 09:29 14, 09:30 14, 09:31 10, 09:32 19, 09:34 15, 09:35 17, 09:36 9, 09:37 15, 09:38 12, 09:39 17, 09:40 10, 09:41 11, 09:42 11, 09:43 13, 09:44 7, 09:45 12, 09:46 12, 09:47 12, 09:48 14, 09:49 16, 09:50 16, 09:51 12, 09:52 14, 09:53 5, 09:55 12, 09:56 13, 09:57 9, 09:58 17, 09:59 16, 10:00 12, 10:01 11, 10:02 13, 10:03 17, 10:04 13, 10:05 9, 10:06 8, 10:07 7, 10:08 13, 10:09 12, 10:10 13, 10:11 13, 10:12 14, 10:13 11, 10:14 11, 10:15 9, 10:17 9, 10:18 9, 10:19 9, 10:20 9, 10:21 6, 10:22 8, 10:23 8, 10:24 9, 10:25 6, 10:26 3, 10:27 8, 10:28 7, 10:29 11, 10:30 3. (No row in 09:05, 09:33, 09:54 and 10:16, as on Friday; the counts presumably land in the next row, inferred.)
- **"list pending": 1,712** in 26 rows, 08:30 to 08:56 (10 to 84 a minute): 08:30 39, 08:31 75, 08:32 71, 08:33 68, 08:34 66, 08:35 80, 08:36 76, 08:37 65, 08:38 60, 08:39 60, 08:40 82, 08:41 66, 08:43 72, 08:44 57, 08:45 68, 08:46 78, 08:47 84, 08:48 76, 08:49 68, 08:50 65, 08:51 74, 08:52 70, 08:53 75, 08:54 52, 08:55 55, 08:56 10.
- **"not on the current list": 0.** Others: "already holding this symbol" 2,792; "the signal waited more than 5 seconds in the queue, so it is stale" 3 (09:00; the queue's longest wait then was 5,825 ms).
- **Most symbols held at once: 20 (the cap), first at 09:00:34.057** (from Alpaca's fills; held symbols only, entries still working not counted). The account sat at 20 almost all session: eight times a position closed and the next entry refilled the place within 2 to 31 s. Only 8 entries came after 9:00:30, so the morning is mostly the 9:00 burst held to 10:30.
- Positions at the close-out: **20**.

## Option Q (reported apart)

**Q triggered five times, all at 9:00:18 to 9:00:36** (Friday 4): all five are exit pairs for partly filled capped entries (rest cancelled at the 5 second limit, both exits cancelled by Alpaca). No lost-exit sale by Q today. Every pair was accepted at the first try, at the entry's own stop and take-profit, for exactly the shares bought. No hand-back, `q_walk_skipped` or `q_start_failed`.

| Case | Bought/asked | First share (A) | Exits cancelled (A) | Q heard it (W) | Lookup | Its turn (W) | Queue wait | Accepted (W) | Without a stop, raw (1) | After the queue wait (1) | From first share, raw (2) | (2) after the queue wait |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| TPR | 1/2 | 14.317 | 18.379 | 18.419 | 276 ms | 18.908 | 0 (no `sale_recheck`; decided to turn 0.21 s) | 25.836 | 7.46 s | **7.46 s** | 11.52 s | 11.52 s |
| RIVN | 13/18 | 17.812 | 20.267 | 20.306 | 343 ms | 36.769 | 14.928 s | 40.656 | 20.39 s | **5.46 s** | 22.84 s | 7.92 s |
| CMG | 2/6 | 22.170 | 22.191 | 22.229 | 551 ms | 50.640 | 27.009 s | 54.460 | 32.27 s | **5.26 s** | 32.29 s | 5.28 s |
| DXCM | 2/3 | 20.360 | 23.139 | 23.177 | 200 ms | 54.548 | 29.940 s | 56.981 | 33.84 s | 3.90 s | 36.62 s | 6.68 s |
| BSX | 4/5 | 34.057 | 35.749 | 35.793 | 797 ms | 09:01:06.556 | 29.762 s | 09:01:10.862 | **35.11 s** | **5.35 s** | 36.80 s | 7.04 s |

(All 09:00:xx except where shown. Alpaca's own time for the pair is within 0.05 s of the accepted time, except TPR's, 0.78 s later.)

- Measure (1), decides the 5-second rule: raw worst BSX 35.11 s, median 32.27, total 129.07, all 5 over 5 s; after the queue wait worst TPR 7.46, median 5.35, total 27.43, 4 of 5 over 5 s.
- Measure (2), beside it, never fails a session on its own: raw worst BSX 36.80, median 32.29, total 140.08; after the queue wait worst TPR 11.52, median 7.04, 5 of 5 over 5 s.
- After its turn each try took 6.93 s (TPR), 3.89 (RIVN), 3.82 (CMG), 2.43 (DXCM), 4.31 (BSX): mostly the sale's reads before asking the gate (4.95, 2.82, 2.41, 1.72, 3.41 s), then the gate's reads (0.60 to 0.96 s), then Alpaca's answer (0.11 to 1.01 s). The rows do not split the reads.
- What followed: TPR's pair stop sold its share at 10:28:20 (123.40, stop 123.50); RIVN, CMG, DXCM and BSX were sold by the 10:30 moves above their stops. None was sold below its stop while it had no stop.

### Why the queue waits were 15 to 30 s: three fast sales that sold nothing held the queue for about 30 s

- NU (19 of 19), COP (1 of 1) and NFLX (3 of 3) filled whole just after their 5 second cancel went out. The older fast sale for lost exits (A5) started for each (`lost_exit_fast_start` 09:00:19.706, 22.284, 26.598), waited in the sale queue for Alpaca's cancel of the exits, and ended "Alpaca kept the exits" (09:00:36.780, 50.651, 09:01:06.566). They sold nothing, correctly: Alpaca's records show their exits stayed.
- Each held the single sale queue while it waited. From the end of the try before it to its own end (inferred from the stored end times; no row marks a fast sale's turn): **NU 10.5 s, COP 9.9 s, NFLX 9.4 s, about 29.8 s in all.** By design 2.5 s of that is its wait for Alpaca's cancel (`FAST_LOST_EXIT_WAIT_MS`, which limits only that wait, not the whole turn). The rest is not stored; slow reads are the likely cause (inferred). No row shows the code breaking a limit.
- RIVN's turn came 11 ms before NU's skip row was stored, CMG's 11 ms before COP's, BSX's 10 ms before NFLX's. So of BSX's 29.8 s wait, about 9.4 s was NFLX and 9.9 s COP; of RIVN's 14.9 s, 10.5 s was NU.
- "First" requests in the minute to 09:01:15 were 108 (Friday's 9:00 row: 47), and the minute's requests 188 against Alpaca's 200 (Friday 121). Alpaca's remaining count never fell below 179 and there was no rate-limit answer.

### The 9:00 minute against Friday

| | Today | Friday |
|---|---|---|
| Entries in the minute | 21 | 24 |
| `accept_ms` lowest / median / highest | 572 / 1,556 / 6,666 | 403 / 4,066 / 5,377 |
| Slowest sync (order list and positions) | 8,247 ms (8,220) | 12,505 ms (12,478) |
| Q cases | 5 (all pairs) | 4 (3 pairs, 1 lost-exit sale) |
| Fast sales that ended "Alpaca kept the exits" | 3 | 0 |
| Queue waits of the Q cases | 0, 14.9, 27.0, 29.9, 29.8 s | 0, 4.3, 9.7, 15.5 s |
| Worst raw time without a stop | 35.11 s (BSX) | 24.03 s (WFC) |
| Worst after the queue wait | 7.46 s (TPR) | 8.93 s (IREN) |
| Requests in the busiest reported minute | 188 | 121 |

- **Much of the 5 second limit passed while Alpaca was still holding the orders (measured).** Alpaca created each burst order within 0.1 to 2.1 s of the worker's row, but for the 13 created from 09:00:07.9 to 09:00:22.7 it took 2.1 to 4.8 s more to submit them (GM 2.8, TPR 4.6, NU 4.8, RIVN 4.5, ABT 4.4, CMG 3.9, COP 3.7, DXCM 3.5, PLTR 2.7, VRT 2.6, NFLX 2.5, TWLO 2.4, TMUS 2.1); for the other 8 it took 0.01 to 0.27 s. That hold is Alpaca's part.
- 10 of the 21 burst entries reached the limit unfinished (3 with part bought seen, 7 with nothing seen bought). Time from Alpaca's submission to the stack's cancel sent (two clocks): TPR 0.73 s, RIVN 1.17, DXCM 1.59, NU 1.68, ABT 1.74, COP 1.87, CMG 2.41, NFLX 2.90; TWLO under 4 s (its cancel's send time is not stored); only BSX had the full time, 5.24. The cancels went out 5.1 to 6.4 s after Alpaca created the orders, so the limit seems to count from there, not from the submission (inferred from the times, not checked in the code). So 9 of the 10 got well under 5 s of working time, and this is where most of the partly filled entries and crossing fills came from.
- After 9:01 the gap from the worker's row to Alpaca's submission is 0.06 to 0.21 s and no entry reached its limit.
- In plain words: Alpaca answered most requests faster than on Friday (its slowest entry answer was slower), but more fills crossed the cancel, and the three fast sales made every later protection try wait behind them.

## Worst time without a stop, the morning

BSX **35.11 s** raw (5.35 s after the queue wait); then DXCM 33.84, CMG 32.27, RIVN 20.39, TPR 7.46. In the close-out RBLX 2.58 s.

Apart from Q, the crossing fills whose exits Alpaca kept had exits held but not yet live from their first piece until their take-profit leg was submitted: ABT 4.4 s, NU 2.7, COP 2.3, NFLX 0.9, TMUS 0.4 (inferred: I take the exits as live from that moment, as Friday's review did).

## Entries, safety work, the rest

- Entries: 29, all capped, first 09:00:00.105, last 10:28:50.059; per minute 09:00 21, then 09:01, 09:11, 09:39, 09:47, 10:22, 10:24, 10:27, 10:28 one each. 23 filled whole, 5 partly (the Q cases), 1 nothing (TWLO). `entryExpiry` cancelled 7, filled first 22 (at 10:30). 3 partial at the limit (TPR, DXCM, BSX); 6 crossed the cancel (RIVN and CMG partly; ABT, NU, COP and NFLX whole). No `held_exits_of_cancelled_entry`, `capped_partial_kept`, `capped_partial_settle` or `bought_after_cancel` row.
- No `late_notice`, `unprotected_position`, `sale_blocked`, `fresh_stop_unclear`, `exit_pair_refused`, `bare_remainder` or stuck sale. `sale_recheck` 4 rows, all "same as before", `used` equal to `earlier`.
- Morning exits: 8, all by stop (7 bracket stops, 1 pair stop); no market sale. Trail: 29 raises, all "in force"; 2 dropped ("the price or the position changed meanwhile"). Raises were held back while the sale queue was busy at 9:00 ("a sale is running or waiting" 13).
- Session result: Alpaca's fills net plus 4.56 dollars before fees.
- `sync_slow` 43: median 3.08 s, slowest 8.25 s (09:00:27); 37 led by older lookups, 6 by the list read. `sync_lookups` 324 rows, 2,112 lookups, median 82 ms, 90th percentile 257, highest 1,938; retried 0, unknown 0, none cut. No `alpaca_stall` row.
- Loss stop (500): never near. `day_start_equity` 15309.80; highest equity by the shadow book 15325.49; largest shadow gap 1.19 dollars. Now (about 12:55 CT, session 3 open): equity 15307.62, cash 13356.44, buying power 13356.44.
- Worker machine (117 per-minute rows): CPU at most 2.6 percent, machine busy 2.8, steal 0.1, memory available at least 226 MB (Friday 314), event-loop delay at most 31.6 ms.
- No restart, no deploy, no error row. Warnings: `list_time_retry` (above) and one `order_stream` "authenticating" at 08:25:08.199 while the stream connected (live 125 ms later).

## Anything not as designed

1. Four of five protection tries at 9:00 over 5 s of the stack's own time, and up to 35 s raw without a stop: worse than Friday on raw time, slightly better after the queue wait.
2. Three fast sales (NU, COP, NFLX) that sold nothing held the one-at-a-time sale queue for about 10 s each, 30 s in all (inferred from the end times). 2.5 s of each is its designed wait; the rest is not stored. Friday had none; this is a main part of today's longer waits. It is a cost of the design, not a shown fault.
3. The 8:55 list needed its second try: the first ran before the list-time price read had started. The retry covered it.
4. Alpaca held 13 of the 21 burst orders 2 to 5 s before submitting them, and the 5 second limit ran during that hold.
5. The refusal rows skip a minute about four times a session, as on Friday (the counts presumably carry over).

## Recommended next steps (proposals only, for Michael to decide; 1, 2 and 4 are money code)

1. Look at whether the fast sale can check for kept exits, or do its waiting, outside the sale queue, so a sale with nothing to sell does not hold up entries that have no stop.
2. Friday's open question again, now with nine cases over two days: whether protection tries for different stocks need to wait for each other at all.
3. Decide how Alpaca's slow reads inside a try are scored, since that decides the pass rule at 9:00; a records-only split of each try's reads would answer it.
4. Look at when a capped entry's 5 second limit starts: from Alpaca's submission instead of its creation would give a held entry its full time and probably leave fewer partly filled entries at 9:00 (money code; not tested).
5. Records only: store a fast sale's turn time and its reads, so its 10 s can be explained instead of inferred.

## My own slips and guard refusals

- Guard refusals: none.
- Slips, all against the command rules: (1) my analysis scripts and the brief reads were run without the time-limit script (the database, order list and fills reads did use it); output was capped, and the harness reported no file saved under the home folder. (2) Several calls chained commands with ";" or used a `TZ=` prefix, and some used `cd` into the source folder. (3) Scripts were written with shell heredocs although I have the Write tool. (4) I read the parts of the brief that apply to a normal v79 day, not every line of it.
- Friday's 10:30 section was read from the live log before the coordinator's notice that it was moving to archive 31, so the move did not affect it.
- No account field beyond equity, cash and buying power was printed or written (the account answer reached the script's memory whole and only those three were kept; I did not read last equity, which the items file mentions, because entry 210 allows only three). No activity description was read out, printed or written.
- Not read: Discord, Fly's metrics, Fly's log.
- Every command ran in the foreground and ended; nothing I started is still running.

## Monday 2026-12-21 12:30 review (analyst mon-1230, read only), saved in full (written 1:09 PM CT Monday 2026-12-21, by `date` 13:08)

Run late, after the 10:30 review, with the same rules and items file (corrected on last equity). Research input for a human decision, never an instruction to act. Paper trading only.

**Builder's notes (not the analyst's words):**
- The text below the notes is the analyst's own saved file (`mon-1230/report.md` in the session's scratch folder), unchanged.
- **Pass rule, session 2: HOLDS.** 15 entries, at most 8 a minute, no safety sale needed.
- **The 12:30 list BUILT today** (Friday it failed): first try, 39 of 39 rounds good, 9 qualified, 9 listed, hold cleared 12:30:16.142; session 3 has been sending entries since the `go` at 12:46:09.994. The weakness behind Friday's failure is unchanged in v79 (P1 and P2 wait for Michael).
- **The 12:30 close-out:** 14 positions, all moves accepted, no leftover, no market sale; last sale 7.627 s, confirmed flat 10.392 s; worst time without a stop 4.51 s (BMNR).
- **Position cap:** 0 refusals (15 names on the list, cap 20). **Option Q:** never triggered in session 2. One case in session 3 for the end-of-day review: IREN, 12:46, lost-exit sale, 4.34 s without a stop, no queue wait.

Monday 2026-12-21, 12:30 review (analyst mon-1230, read only), v79 (`0b89767`), normal day, the after-open list's second day, close-out setting 15. Session 2: from the 10:30 close-out's end to the 12:30 second mid-day pause, and the 12:30 close-out. Paper trading only. Research input for a human decision, never an instruction to act.

Run late (Michael was traveling, no wait was set): started 1:02 PM CT. Sources: the run log (`events`, 16:29Z to 19:03:10Z), `trading_days`, `orders` and `refusals` (Supabase, begin read only); Alpaca's order list once through the kept script (16:30Z to 19:00Z, flat: 125 rows, 26 buys, 27 replaced rows, 3 windows, 6 requests, `complete: true`); Alpaca fills with the allowed fields only (107) and equity, cash and buying power (4 requests). Times are CT unless marked Z. "A" is Alpaca's clock, "W" the worker's; the gap between them is not measured. Figures are measured from those records unless marked inferred.

## Settings in force

The stored `worker_started` row of 2026-12-18 05:09:49.057Z is still the latest; no `setting_invalid`. As in the 10:30 report: list 30 names, cap 20, first entry 9:00, list check on, preset aggressive, close-out 15, pauses 10:30 and 12:30. Day record: largest position 250, loss stop 500, 100 trades a minute, borrowing cap 1.

## Pass rule verdict for session 2: HOLDS

- Highest accepted orders a minute: **8** (11:08, Alpaca's submitted times); busiest 60 seconds 10. 15 entries, all at Alpaca, none refused by it. Per minute: 11:07 3, 11:08 8, 11:09 2, 11:10 1, 11:11 1.
- Rate-limit errors: **0** in all 117 `governor_stats` rows from 10:31 to 12:31.
- Remaining against the reserve of 80: lowest **181** (row of 12:30:59, the close-out minute); 194 in the entry burst. `refusedByGovernor` 0. No dip.
- **No safety sale delayed: holds.** No safety sale was needed before 12:30 (no lost exit, remainder, missing-exit sale, `late_notice`, `unprotected_position`, `sale_blocked`, `sell_refused` or `sell_failed`). One position (RVMD) left by its own stop at Alpaca. The close-out had no queued sale and no market sale.
- Mid-day close-out flat by about 12:35: **yes**, 12:30:10.392; `midday2Flat: yes`.

## The 12:30 close-out: the five lines

14 positions at the pause; 14 moves sent, 14 accepted. Due 12:30:00.000 W.

1. **Time without a stop:** 9 positions sold in one piece (0 s). 5 filled in pieces (Alpaca cancels the stop at the first piece): **BMNR 4.51 s (worst)**, RIVN 0.74, ORCL 0.71, VYLR 0.51, UPS 0.49. **Median 0 s; total 6.97 s.** (First to last piece, Alpaca's clock.) Friday 12:30: worst U 10.12, median 0, total 20.39. Today 10:30: worst RBLX 2.58. Under the 5.36 s worst of 2026-12-02.
2. **Leftovers:** none. Every move sold its whole position. BMNR (19 shares, 5 pieces) finished 0.71 s after the 3 s fill wait ended, by its own move.
3. **Market sales below the stop:** none (no market sale at all; every fill at or above its limit and its stop).
4. **Time to last sale: 7.627 s** (BMNR's last piece 12:30:07.627 A; two clocks). Friday 13.319; today 10:30 7.016.
5. **Time to confirmed flat: 10.392 s** (`liquidation_result` `flat: true`, sold 14, no errors, stored 12:30:10.392, the database's clock; gap not measured). `closeout_result` 10.410, `midday2_closeout` 10.437 (`flat: true`, step "first", remaining 0). Friday 13.798; today 10:30 8.236. The final reads (positions 1,321 ms, then open orders 1,966 ms) ran from 06.985 to about 10.272 W, so about 2.6 of the 2.77 s after the last sale was waiting for Alpaca's answers (two clocks).

The rest:

- Timing (W): triggered 00.002 by "timer"; started 00.114; sale's turn 00.736; move phase 02.244 (reads before it: clock 165 ms, positions 351, open orders 991); first replace 02.536, last 03.918 (14 requests, span 1,382 ms, `maxInFlight` 4, `stoppedBy` null); fill wait ended 06.918. One round; no cancel of everything; the sale's wait for free shares was not needed (no looks).
- Moves: 0 refused, 0 skipped, 0 fallbacks; no `move_replace_refused`, `move_phase_skips`, `move_wait_cap_reached`, `move_phase_no_room` or `r1_*` row.
- `floorWhy`: fresh_bid 10, under_floor 3 (ADBE, DASH, TMUS), stale_quote 1 (VYLR, 3.3 s old), trade 0, no_quote 0. All 10 fresh_bid fills were at or above the bid less 1 cent (UPS exactly at it). None had its bid less 1 cent at or above its old limit.
- Time to fill (two clocks): lowest 556 ms (ADBE), median 1,725, highest 5,090 (BMNR). Stop cancelled by Alpaca on all 14; live updates on for all 14.
- Queue waits: none.
- Requests: 60 in the row of 12:30:59 (first tries 19, routine 39, clock 5, raises 3).
- Shares after the close-out ended flat: none found (no fill between 12:30:07.627 and the first session 3 entry at 12:46).
- Entries while paused: none. 167 refusals "paused for the second mid-day pause", 12:30:02 to 12:46:08.

| Sent | Sym | Sh | Old TP | Limit | Stop | Bid | Q age ms | Why | Acc | Stop canc. | TTF ms | Fallback | Pieces | Fill |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 02.536 | ADBE | 1 | 245.48 | 202.54 | 202.52 | 195.23 | 1101 | under_floor | yes | yes | 556 | no | 1 | 203.370 |
| 02.537 | BMNR | 19 | 15.36 | 12.69 | 12.67 | 12.75 | 1979 | fresh_bid | yes | yes | 5090 | no | 5 | 12.750 |
| 02.537 | ANT | 1 | 171.08 | 143.43 | 143.41 | 144.69 | 1028 | fresh_bid | yes | yes | 1254 | no | 1 | 144.900 |
| 02.537 | COF | 1 | 204.16 | 169.42 | 169.40 | 170.75 | 138 | fresh_bid | yes | yes | 775 | no | 1 | 170.750 |
| 02.809 | COP | 1 | 158.15 | 130.49 | 130.47 | 132.06 | 461 | fresh_bid | yes | yes | 2056 | no | 1 | 132.060 |
| 02.911 | CSCO | 1 | 157.50 | 130.62 | 130.60 | 131.24 | 2234 | fresh_bid | yes | yes | 1298 | no | 1 | 131.650 |
| 02.964 | DASH | 1 | 211.20 | 174.26 | 174.24 | 165.21 | 401 | under_floor | yes | yes | 1198 | no | 1 | 175.070 |
| 02.965 | FSLR | 1 | 180.84 | 151.05 | 151.03 | 152.31 | 420 | fresh_bid | yes | yes | 1600 | no | 1 | 152.440 |
| 03.116 | HZN | 3 | 91.63 | 75.62 | 75.60 | 76.32 | 150 | fresh_bid | yes | yes | 2565 | no | 1 | 76.320 |
| 03.323 | ORCL | 2 | 145.91 | 120.97 | 120.95 | 121.00 | 499 | fresh_bid | yes | yes | 2193 | no | 2 | 121.370 |
| 03.330 | RIVN | 18 | 16.31 | 13.54 | 13.52 | 13.60 | 515 | fresh_bid | yes | yes | 1850 | no | 2 | 13.600 |
| 03.378 | TMUS | 1 | 202.48 | 167.06 | 167.04 | 159.05 | 472 | under_floor | yes | yes | 1412 | no | 1 | 168.840 |
| 03.774 | UPS | 2 | 133.58 | 110.22 | 110.20 | 111.43 | 2098 | fresh_bid | yes | yes | 2471 | no | 2 | 111.420 |
| 03.918 | VYLR | 3 | 80.93 | 67.20 | 67.18 | 67.81 | 3329 | stale_quote | yes | yes | 2269 | no | 2 | 67.810 |

### The row seen in passing (bid 195.23 against 202.54): ADBE, as designed

The row stored at 18:30:10.284Z is **ADBE, 1 share**. Every close-out move is priced at the stop plus 2 cents whatever the bid (Michael's P-all decision of 2026-12-08): stop 202.52, so floor and limit 202.54. The bid is kept for the record only. It was 1.1 s old and 8.16 dollars under the last trade (203.39, 62 s old), so it was a thin quote on the free IEX feed, not the market's price (inferred from the fill). The move went out at 02.536 W and sold the share in one piece at 03.092 A at **203.37**, 0.83 above its limit, by the moved take-profit, never without a stop. The row is written at the close-out's end, which is why it is stamped 10.284. DASH (bid 165.21, sold 175.07) and TMUS (159.05, sold 168.84) are the same pattern.

## The lists

- **The 10:30 pause list (session 2 traded on it): built** 10:30:10.000, 39 of 39 rounds good, **15 qualified, 15 listed**: ANT, CSCO, ORCL, FSLR, ADBE, COP, UPS, RIVN, COF, DASH, TMUS, HZN, BMNR, RVMD, VYLR. Hold cleared 10:30:11.208.
- **Trading resumed by `go` at 11:07:44.932.** First entry 11:07:45.676. Session 2 traded only the list in force: all 15 names, one entry each, by 11:11:08; no entry after that.
- `turned_down` RVMD 11:59:37 (177.34, down 1.02 percent from 179.16), after its stop had already sold it at 11:57:48.
- **The 12:30 pause list: BUILT today** (Friday it failed). `list_hold_on` 12:30:10.491; `pause_list_built` 12:30:15.362, first try, **39 of 39 rounds good, 0 failed, 9 qualified, 9 listed**: ANT 0.74%, RBLX 0.32, ASTS 1.58, CDE 0.56, BMNR 0.39, IREN 0.32, HL 0.34, CL 0.34, VSAT 0.30. Skips: "not up enough" 289, "no trade in the window" 2. `rescreen_done` 12:30:16.143 (7 in, 13 out; ANT and BMNR stayed).
- **Hold cleared 12:30:16.142** (9 names), 16 s after the pause began.
- **Its last price reads against Friday:** no `list_watch_error` and no `shadow_error` today. The live watch does not store each round's length. The shadow watch, reading the same 300 names in the same window, does: today 59 of 59 rounds good, median 439 ms, **slowest 572 ms**, last round started 12:29:34.948. Friday: 58 of 59, median 426 ms, slowest 10,274 ms (the timed-out last read). So today passed because Alpaca answered; the weakness Friday showed (one failed last read costs the session) is unchanged in v79.
- Re-screens (day phases `rescreen1` and `rescreen2` both "done"): first, 1 try, 1,216 ms, size 15, ceiling 250, 12 in and 27 out (the 8:55 list's COP, RIVN and TMUS stayed); second, 1 try, 787 ms, size 9, ceiling 250, in RBLX, ASTS, CDE, IREN, HL, CL, VSAT, out CSCO, ORCL, FSLR, ADBE, COP, UPS, RIVN, COF, DASH, TMUS, HZN, RVMD, VYLR. `newestBarDate` and `skipped`: not recorded (both came from the price window, `source` "window"). No `midday2_skipped` row; the 5-minute not-flat alert was not due.
- The 8:55 list is in the 10:30 report.
- `shadow_pause_refs` for pause 2 was written 12:31:05.379, with references.
- **Session 3 is sending entries (yes).** `go` at 12:46:09.994; first entry 12:46:11.229; 11 entries by 12:52:04, all filled whole; 9 names held at the 1:00 PM read. With 9 names it cannot reach the cap. That session is the end-of-day review's.

## The position cap

- **"open positions cap reached": 0 in session 2** (Friday 1,006), so there is no count by minute. The last two cap rows (10:29:40, 11; 10:30:40, 3) hold session 1's minutes and are in the 10:30 report.
- "not on the current list" 0; "list pending" 0. "already holding this symbol": 1,318 from 11:08 to 12:29. "paused for the mid-day cycle" 654 from 10:30:00 to 11:07:39 (the part to 10:39 is also in the 10:30 report; do not add).
- **Most symbols held at once: 15**, first at 11:11:08.920 (Alpaca's fills, held symbols only), then 14 from 11:57:48. The list had 15 names, so the cap of 20 could not bind.
- Positions at the close-out: **14**, under 20.

## Option Q (reported apart)

**Q never triggered in session 2.** All 15 entries filled whole (12 at once, 3 within the limit), slowest first-to-last fill well inside 5 s; no `q_start`, `sale_recheck`, pair, lost-exit sale or hand-back row. No case, no time without a stop, no queue wait to report.

**Fast sales that sell nothing while holding the queue (three at 9:00): none in session 2.** No fast sale of any kind ran in it.

**One case just after the window, in session 3 (12:46), outside this verdict, for the end-of-day review:**

| Case | Trigger and route | Exits cancelled (A) | Heard (W) | Sale submitted (A) | Last share sold (A) | Queue wait | Without a stop (1) | From first share (2) |
|---|---|---|---|---|---|---|---|---|
| IREN 17 of 17 | lost exits; lost-exit sale at market | 12:46:24.592 | 24.636 | 25.744 | 28.934 | **0** (`queued: false`) | **4.34 s** | 8.55 s (first share 20.381) |

- What happened: at the 5 second limit the live updates had shown 16 of 17 shares bought. The last share filled at 24.232 A, 0.18 s before the stack's cancel went out (24.413 W, two clocks). Alpaca answered the cancel (`outcome` "answered", 216 ms); its records show the entry filled 17 of 17 and both exits cancelled at 24.592 and 24.598 A. That the cancel of a full entry took its exits with it is inferred from those times. Q's lost-exit route sold all 17.
- Sold in 4 pieces at 13.93 and 13.92 (average 13.921), **above its 13.80 stop**; bought at 13.94, so about 0.32 dollars lost.
- Under 5 s on measure (1), which decides. Of the 4.34 s, about 1.15 s was up to the sale being submitted and 3.19 s was the market sale filling at Alpaca.
- This one was a real sale. It did not wait for a turn, and the next entries (RBLX, ASTS, ANT) all filled whole in the seconds after. IREN was bought again at 12:48:14 and filled whole.
- At 9:00 the same crossing (NU, COP, NFLX filled whole as the cancel went out) ended with Alpaca keeping the exits. Here they were cancelled. By that comparison both outcomes happen, so the fast sale's check is needed (inferred).

## Other records in session 2

- Order answers: `accept_ms` lowest 101, median 227, highest 557 (9:00: up to 6,666). No held orders like 9:00's: at most 0.36 s from the worker's row to Alpaca's submission.
- `sync_slow`: 6 in session 2 before the close-out (2.0 to 5.2 s, slowest 5,188 ms at 11:30:20, all led by the older lookups), 2 in the close-out (3.1 and 3.5 s). `sync_lookups`: 1,400 lookups, median 82 ms, 90th percentile 221, highest 1,627, unknown 0, retried 0.
- Trail: 13 raises; 1 dropped (COF 11:46:45, "the price or the position changed meanwhile"), raised at 11:49:25 instead.
- RVMD: bought 179.66, its stop (177.59) sold it at 177.45 at 11:57:48.
- Session 2 result: Alpaca's fills net plus 0.39 dollars before fees.
- Loss stop (500): never near; highest equity by the shadow book 15315.69, largest shadow gap 0.22 dollars.
- Worker machine (117 rows): CPU at most 1.9 percent, busy 2.2, steal 0.1, memory available at least 225 MB, event-loop delay at most 26.7 ms.
- No restart, no deploy, no warning and no error row from 10:31 to 13:03.
- Account at 1:04 PM (session 3 open): equity 15305.52, cash 13355.73, buying power 13355.73.
- Not read: Discord, Fly's log and metrics.

## Against Friday's 12:30

| | Today | Friday |
|---|---|---|
| Pass rule, session 2 | holds | holds |
| `go` | 11:07:44 | 11:01:29 |
| Session 2 list | 15 names | 30 names |
| Entries, highest a minute | 15, 8 | 31, 20 |
| Most held, cap refusals | 15, 0 | 20, 1,006 |
| Positions at the close-out | 14 | 20 |
| Time to last sale | 7.627 s | 13.319 s |
| Time to confirmed flat | 10.392 s | 13.798 s |
| Worst, median without a stop | 4.51 (BMNR), 0 | 10.12 (U), 0 |
| Leftovers, market sales | 0, 0 | 1, 1 |
| 12:30 list | built, 9 names | failed |

## Anything not as designed

Nothing in session 2 or its close-out. To note:

1. The aggressive preset found few names at both pauses (15 and 9, against Friday's 57 at 10:30), so sessions 2 and 3 ran below the cap. After 11:11 session 2 sent no entry at all. That is the list rule working on a quieter window, not a fault.
2. The 12:30 list's safety against one failed read is unchanged; today it was not tested.
3. In session 3, an entry that was already full lost its exits right after the stack's 5 second cancel (IREN; cause inferred). The stack covered it in 4.34 s.

## Recommended next steps (proposals only, for Michael to decide)

1. Friday's proposal P1 (build the pause list from the last good round when only the latest failed) still stands; today does not remove the need for it.
2. Records only: store the live pause watch's own slowest round, so its health need not be read from the shadow watch.
3. The end-of-day review should carry the IREN case. When weighing the 10:30 analyst's idea of taking the fast sale's wait out of the sale queue, keep the check itself: IREN shows the exits can really be lost.

## My own slips and guard refusals

- Guard refusals: none. One search of the brief failed with a pattern error and was replaced by a simpler one.
- Slips: (1) Two reads of the brief were too large (31.8 KB and 34.7 KB), so the harness saved them under the home folder (`sed -n 31,52p` and a `grep -o` outline of the brief). I did not open either file; I read the first part again in smaller pieces. (2) My first call chained `cat` and `date`, another chained `cat` and `ls`, and a third `wc` and `grep`. (3) The brief, the archive and the other analyst's files were read directly, not through the time-limit script; all my own scripts and Alpaca reads used it. (4) I read the parts of the brief that apply to a normal v79 day, not every line of it.
- Last equity: not read or printed (the coordinator's correction arrived before my account read). Alpaca's account answer reached the script's memory whole; only equity, cash and buying power were kept. No activity description was printed or written.
- No Alpaca read near a close-out. Every command ran in the foreground and ended; nothing I started is still running.
