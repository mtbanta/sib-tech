**Header of split 32, added 2026-12-21, about 5:23 PM CT, at the session restart (Michael's standing archiving rule: at every session restart).** This archive holds the whole C2 log as committed at `2a7b23d` (the split 31 header and its copies from archive 31, then every section from "Split 31 of this log and split 25 of PROJECT_STATE.md" of 12:55 PM through "New session: Michael's instructions and answers for tonight's release" of 5:21 PM, Monday 2026-12-21), byte for byte after this index of its headings. Proof: `node builds/session-tools/check-split32.mjs 2a7b23d`.

- (copy from archive 31) Handoff for the next session (written 3:18 PM CT Friday 2026-12-18, by `date` 15:17)
- (copy from archive 31) New session: Michael's instructions (Monday 2026-12-21, received about 12:52 PM CT by `date` 13:52 Eastern), saved verbatim
- (copy from archive 31) Session start: the end-of-day wait set, the 10:30 review started (written 12:53 PM CT Monday 2026-12-21, by `date` 12:53)
- Split 31 of this log and split 25 of PROJECT_STATE.md (written 12:55 PM CT Monday 2026-12-21)
- Monday 2026-12-21 10:30 review (analyst mon-1030, read only), saved in full (written 1:03 PM CT Monday 2026-12-21, by `date` 13:02)
- Settings in force
- Pass rule verdict: DOES NOT HOLD (one criterion: "no safety sale is delayed")
- The 10:30 close-out: the five lines
- The after-open list
- The position cap
- Option Q (reported apart)
  - Why the queue waits were 15 to 30 s: three fast sales that sold nothing held the queue for about 30 s
  - The 9:00 minute against Friday
- Worst time without a stop, the morning
- Entries, safety work, the rest
- Anything not as designed
- Recommended next steps (proposals only, for Michael to decide; 1, 2 and 4 are money code)
- My own slips and guard refusals
- Monday 2026-12-21 12:30 review (analyst mon-1230, read only), saved in full (written 1:09 PM CT Monday 2026-12-21, by `date` 13:08)
- Settings in force
- Pass rule verdict for session 2: HOLDS
- The 12:30 close-out: the five lines
  - The row seen in passing (bid 195.23 against 202.54): ADBE, as designed
- The lists
- The position cap
- Option Q (reported apart)
- Other records in session 2
- Against Friday's 12:30
- Anything not as designed
- Recommended next steps (proposals only, for Michael to decide)
- My own slips and guard refusals
- Michael's questions for tonight's release (Monday 2026-12-21, received about 1:41 PM CT by `date` 13:41), saved verbatim, with the builder's answers in short
- Monday 2026-12-21 end-of-day review (analyst mon-eod, read only), saved in full (written 3:19 PM CT Monday 2026-12-21, by `date` 15:18)
- Pass rule verdict
- The 2:45 close-out: the five lines
- The day's three close-outs, and Friday's
- Session 3
- Option Q (reported apart), the whole day
- The after-open list's second day in full
  - The day by session
  - The two after-open days
- The opening-price comparison, second day
- The shadow watch's pause reference rows (records only)
- Extra measurement: the 9:00 minute's entries, both days
- Equity, loss stop, shadow book, the summary against the account
- Discord volume and alerts
- The Fly machine (stored rows)
- Stall rows and warnings
- Anything not as designed
- Recommended next steps (proposals only, for Michael to decide)
- My own slips and guard refusals
- Handoff for the next session (written 3:19 PM CT Monday 2026-12-21, by `date` 15:18)
- New session: Michael's instructions and answers for tonight's release (Monday 2026-12-21, evening; received about 5:21 PM CT by `date` 18:21 Eastern), saved verbatim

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

## Michael's questions for tonight's release (Monday 2026-12-21, received about 1:41 PM CT by `date` 13:41), saved verbatim, with the builder's answers in short

In the session. His message, word for word:

```
Questions only, read-only, no Alpaca reads (session 3 is trading). Answer briefly, in plain words, before the end-of-day review starts. Tonight I plan one release: the 2:30 close-out settings for Tue Dec 22 to Thu Dec 24 (Part B of builds/plan-friday-and-230-week-2026-12.md), change 1 and the 9:00 split, group 1, deployed after today's close and before 8:00 AM Tuesday.

1. P1 and P2 (the failed list read): what each does, what it touches (money code or not, which review group), its retry limit and backoff, and which you recommend. Would it also have covered the 8:55 list's second try today?
2. Change 1 (protection steps for different stocks stop waiting behind each other in the one sale queue): the design in a few lines, what it touches, and the main risk. Replay Friday's and today's 9:00 cases (IREN, CRWV, DAL, WFC; TPR, RIVN, CMG, DXCM, BSX) and estimate each one's time without a stop with it. Does it also stop no-op sales (like NU, COP, NFLX today) from holding the queue?
3. The 9:00 split (spreading the first entries over the first minute): the options, how it works with the position cap of 20 and the first-signal rule, and your recommendation. If it can be a setting, say how it would be set.
4. Timing: can all three (plus P1 or P2 if I choose one) be built, pass group 1 and deploy through the off-hours checker before 8:00 AM Tuesday? If not, what order would you cut in, keeping the 2:30 settings deploy as the must-have?
5. Friday's end-of-day review: the opening-price comparison result (which paper price matched the official open more often), and its recommended next steps, in a few lines.
6. Anything else open from last week's handoff that tonight's release should include or must not break.
```

The builder's answers (read from the code on `main` and Friday's records; estimates marked; proposals only, nothing built):
- **1.** P1: when only the latest pause-window read failed, build the list from the last good round at most 30 s old; no retry, no new request. P2: a failed snapshot request tried at most 3 times inside its round (3 s each, waits 0.5 s then 1 s). Both group 1 (they decide which names may be bought). Recommended: P1 only. Neither covers today's 8:55 second try: no read had failed, the step ran before its 8:55 read had started.
- **2.** Change 1: one sale line per stock in place of the Liquidator's single chain (`sells.ts`); the sell gate's own check-and-send stays one at a time; whole-account sales (close-outs, `flatten`, the loss stop) run alone, after any sale already running. Main risk: two sales overlapping on the same shares, or a whole-account sale beside a one-stock sale. No-op sales stop holding up other stocks (a cap on lines must not count their waiting). Estimated time without a stop (the queue wait removed, a line's wait at the shared sell gate added; same Alpaca speeds assumed): IREN 8.9 s (8.9 actual), CRWV about 8 (12.2), DAL about 7 (16.8), WFC about 8.5 (24.0), TPR 7.5 (7.5), RIVN about 6.5 (20.4), CMG about 6 (32.3), DXCM about 6 (33.8), BSX about 5.5 (35.1). **All nine stay over 5 s**, and the pass rule already leaves the queue wait out, so change 1 alone probably does not make the 9:00 rule hold.
- **3.** Options: A, a gap of 3 s between entries in the first minute as a deploy setting (for example `FIRST_ENTRIES_GAP_SECONDS`, off by default), group 1; B, half the list a minute later; C, no code, `trades 10` for the day. Cap and first-signal rule unchanged (a signal inside the gap is refused, not queued). Recommended: A.
- **4.** Expected to fit; option Q's two pieces took about 70 minutes from his decision to PASS. The 2:30 settings built and reviewed first and on their own. Cut order: P2, change 1, P1, then the split (C instead).
- **5.** First IEX trade exact on 46 of 300 against 37 for the IEX day bar; within 0.05 percent 95 against 79.
- **6.** Include: the plan's dates changed to Tuesday to Thursday, the switch-back at the top of the handoff. Do not break: Tuesday's approved limits, the rollback markers, the mid-day pauses. Leave out: the short-position fixes.

**Correction after the end-of-day review's measurement (below):** the builder called the spread-out entries between the pauses "encouraging" for option A. The two 9:00 minutes do not support that yet: only 3 of 45 entries came 3 s or more after the one before, too few to judge; PLTR, 4 s after the one before it, was still held 2.73 s by Alpaca; and the gate already sends entries one at a time (about 1 s apart), so the long acceptance times are partly the stack's own queue. A is a reasonable paper test, not a shown fix.

**Asked of Michael, no answer yet:** (1) do Friday's after-open settings stay on through Thursday; (2) keep the current opening price or change it; (3) does he approve the 2:30 settings, change 1, split A at 3 s and P1 for tonight's build.

## Monday 2026-12-21 end-of-day review (analyst mon-eod, read only), saved in full (written 3:19 PM CT Monday 2026-12-21, by `date` 15:18)

The wait fired at 3:05:30 PM CT. Research input for a human decision, never an instruction to act. Paper trading only.

**Builder's notes (not the analyst's words):**
- The text below the notes is the analyst's own saved file (`mon-eod/report.md` in the session's scratch folder), unchanged.
- **Pass rule:** session 3 HOLDS; the whole day DOES NOT HOLD, only on the four option Q pairs at 9:00 (worst TPR, 7.46 s after the queue wait), as on Friday.
- **Close-outs, last sale / confirmed flat:** 10:30 7.016 / 8.236 s; 12:30 7.627 / 10.392 s; 2:45 4.846 / 10.785 s. No leftover and no market sale in any.
- **The day:** -14.22 (+4.56, +0.39, -19.17 by session), equal to Alpaca's fills to the cent. All three lists built (85, 15 and 9 qualified).
- **Opening price, second day:** the first IEX trade again matched more often (exact 45 against 36; within 0.05 percent 111 against 94).

Monday 2026-12-21, end-of-day review (analyst mon-eod, read only), v79 (`0b89767`), normal day, the after-open list's second day, close-out setting 15. Session 3 (12:30 PM CT to the close-out) and the 2:45 close-out in detail, then the whole day. Paper trading only. Research input for a human decision, never an instruction to act.

Started 3:05 PM CT. Sources: the run log (`events`, 06:00Z to 21:07Z), `trading_days`, `orders`, `refusals` (Supabase, begin read only); Alpaca's order list once through the kept script (06:00Z to 21:10Z, flat: 277 rows, 58 buys, 92 replaced rows, 16 windows, 22 requests, `complete: true`) and an open-orders read (0 rows); Friday's orders and fills for 9:00 only (2 requests, and the fills read); Alpaca fills with the allowed fields (201); equity, cash and buying power; the count of positions; fee activities (sub-type, date, net amount); Alpaca's consolidated daily bars (3 requests, end 17 minutes before the read); Discord's three channels (GET only). Every Alpaca read was after the close. Times are CT unless marked Z; "A" is Alpaca's clock, "W" the worker's; gaps between clocks are not measured. Figures are measured from those records unless marked inferred. Sessions 1 and 2 are taken from the reports mon-1030 and mon-1230 of today.

## Pass rule verdict

- **Session 3: HOLDS.**
  - Highest accepted orders a minute 5 (12:46), busiest 60 seconds 6. 14 entries, none refused by Alpaca.
  - Rate-limit answers 0; lowest remaining 183 (row of 12:47:15) against the reserve of 80; governor refusals 0.
  - No safety sale delayed: one was needed (IREN, option Q, below), 4.34 s without a stop, no queue wait, 1.11 s from hearing of the loss to the sale at Alpaca (two clocks). No `late_notice`, `unprotected_position`, `sale_blocked`, `sell_refused` or `sell_failed` row.
  - The 2:45 close-out ended flat.
- **Whole day: DOES NOT HOLD**, on one criterion only, "no safety sale is delayed": at 9:00 four of five option Q pairs took over 5 s after the sale queue's wait (TPR 7.46, RIVN 5.46, BSX 5.35, CMG 5.26; the 10:30 review). TPR settles it alone; the other three are near the line. Session 2 holds. Friday was the same: sessions 2 and 3 held, session 1 did not.
- Day figures: highest accepted orders a minute **21** (9:00); rate-limit answers **0**; lowest remaining in trading hours **179** (row of 9:01:15); governor holds 0; all three close-outs flat.

## The 2:45 close-out: the five lines

2 positions held (CL 2 shares, VSAT 3), 2 moves sent, 2 accepted. Due 14:45:00.000 W.

1. **Time without a stop:** CL 0 s (one piece); VSAT 0.78 s (two pieces; Alpaca cancels the stop at the first). **Worst VSAT 0.78 s; median 0.39; total 0.78.**
2. **Leftovers:** none. Each move sold its whole position.
3. **Market sales below the stop:** none (no market sale at all).
4. **Time to last sale: 4.846 s** (VSAT's last piece 14:45:04.846 A; two clocks).
5. **Time to confirmed flat: 10.785 s** (the `closeout_result` row, `flat: true`, stored 14:45:10.785, the database's clock). No `liquidation_result` with `flat: true` was stored: the sale's own sells were none, both moves filled during its first reads, and both names are in `goneWithoutOwnSale`. So the `closeout_result` row is used, as the brief says.

The rest:

- On time: triggered 00.001 by "timer", started 00.002; sale started 00.272; move phase 00.810; both moves sent 01.041 (`maxInFlight` 2, `stoppedBy` null). No refusal, no skip, no retry, no error row, no NOT FLAT alert. The borrowing cap was 1 all day, so there was nothing to put back.
- **Why flat came 5.9 s after the last share:** the positions read asked at 04.108 still showed a share held (the fills came at 04.067 to 04.846), so the sale went on with its normal round: a cancel of everything (05.388), three looks, a 1 s pause, then a second round that found nothing. Most of it was waiting for Alpaca's answers (open orders 1,015, 1,000 and 688 ms; positions 479, 451 and 669 ms). Nothing was held meanwhile.
- `fallback` reads "yes" on both rows with `fallbackSoldQty` 0: the flag only means the position was still seen held at that first read. The backup path sold nothing.
- Requests in the row of 14:45:50: 42, lowest remaining 196. Orders after the close-out: none; positions 0, open orders 0.

| Sent | Sym | Sh | Old TP | Limit | Stop | Bid | Q age ms | Why | Acc | Stop canc. | TTF ms | Fallback | Pieces | Fill |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 01.041 | CL | 2 | 113.60 | 93.74 | 93.72 | 94.75 | 137 | fresh_bid | yes | yes | 3426 | flag yes, sold 0 | 1 | 94.750 |
| 01.041 | VSAT | 3 | 76.08 | 63.80 | 63.78 | 63.00 | 183 | under_floor | yes | yes | 3805 | flag yes, sold 0 | 2 | 63.880 |

VSAT's stop in the move row equals its last raised stop (63.78).

## The day's three close-outs, and Friday's

| | Today 10:30 | Today 12:30 | Today 2:45 | Friday 10:30 | Friday 12:30 | Friday 2:45 |
|---|---|---|---|---|---|---|
| Positions | 20 | 14 | 2 | 20 | 20 | 0 |
| Worst time without a stop | RBLX 2.58 s | BMNR 4.51 s | VSAT 0.78 s | VZ 2.27 s | U 10.12 s | none |
| Median / total | 0 / 11.02 | 0 / 6.97 | 0.39 / 0.78 | 1.26 / 16.17 | 0 / 20.39 | none |
| Leftovers | none | none | none | none | U, 1 share | none |
| Market sales below the stop | none | none | none | none | none | none |
| **Time to last sale** | **7.016 s** | **7.627 s** | **4.846 s** | 6.915 s | 13.319 s | nothing to sell |
| **Time to confirmed flat** | **8.236 s** | **10.392 s** | **10.785 s** (`closeout_result`) | 14.775 s | 13.798 s | 0.429 s (`closeout_result`) |

36 moves over the day: 36 accepted, 0 refused, no market sale in any close-out.

## Session 3

- **The list:** 9 names, built 12:30:15.362 (39 of 39 rounds good): ANT, RBLX, ASTS, CDE, BMNR, IREN, HL, CL, VSAT; hold cleared 12:30:16.142. Trading resumed by Michael's `go` at 12:46:09.994.
- **Entries: 14, all filled whole** (13 within the limit; IREN-1 crossed its cancel). First 12:46:11.229, last 13:25:25.380. Per minute (Alpaca): 12:46 5, 12:47 1, 12:48 1, 12:50 2, 12:51 1, 12:52 1, 13:03 1, 13:24 1, 13:25 1. All 9 names traded; IREN three times; RBLX, ASTS and CDE twice.
- **Most held at once: 9** (first 12:52:05.823), then at most 9; 5 by 2:19, 2 from 2:43 (Alpaca's fills, held symbols only).
- **Position cap refusals: 0**, so no count by minute. With 9 names the cap of 20 could not bind. "not on the current list" 0, "list pending" 0.
- Other refusals after 12:31: "already holding this symbol" 657 (12:47 to 14:00); "paused for the second mid-day pause" 159 (12:31 to 12:46); "too close to the close for a new entry" 458 (14:00 to 14:45).
- `turned_down`: RBLX 12:55:19, HL 14:37:05, CDE 14:38:22, IREN 14:44:40 (each 1.00 to 1.03 percent down from the row's reference price).
- **Result: -19.17** before fees, 3 positions up (ANT +1.74, VSAT +1.23, CL +0.12), 11 down (-0.32 to -2.83 each). Exits: 11 by stops (3 raised, 8 first stops), 1 market sale (IREN-1), 2 close-out moves.
- `accept_ms` 97 to 371, median 227. `sync_slow` 7 before the close-out (2.2 to 3.6 s, 6 led by the older lookups, 1 by the list read), 1 in it (2.3 s). Lookups 1,075: median 76 ms, 90th percentile 159, highest 1,256; unknown 0, retried 0. Raises 14, all "in force", 0 dropped.
- 1:30 PM: `midday1330` was stored and nothing was posted; trading had already resumed.

## Option Q (reported apart), the whole day

**Six cases: five exit pairs at 9:00 and one lost-exit sale at 12:46.** `q_start` has exactly 6 rows; no `q_walk_skipped`, `q_start_failed` or hand-back row. No other case in session 3.

| Case | Trigger | Route | Queue wait | Time without a stop, raw (1) | After the queue wait | From first share, raw (2) |
|---|---|---|---|---|---|---|
| TPR-1 (1 of 2) | part filled, exits cancelled with the rest | exit pair | 0 | 7.46 s | **7.46** | 11.52 |
| RIVN-1 (13 of 18) | same | exit pair | 14.93 s | 20.39 s | **5.46** | 22.84 |
| CMG-1 (2 of 6) | same | exit pair | 27.01 s | 32.27 s | **5.26** | 32.29 |
| DXCM-1 (2 of 3) | same | exit pair | 29.94 s | 33.84 s | 3.90 | 36.62 |
| BSX-1 (4 of 5) | same | exit pair | 29.76 s | **35.11 s** | **5.35** | 36.80 |
| **IREN-1 (17 of 17)** | filled whole as its cancel went out; Alpaca cancelled both exits | lost-exit sale at market | **0** (`queued: false`) | **4.34 s** | 4.34 | 8.55 |

- (The five at 9:00 are the 10:30 review's figures; IREN's the 12:30 review's, checked again here: exits cancelled 12:46:24.592 A, heard 24.636 W, sale submitted 25.744 A, 17 shares sold by 28.934 A at 13.921, above its 13.80 stop.) About 3.19 s of IREN's 4.34 s was the market sale filling at Alpaca.
- Friday: 4 cases, worst raw 24.03 s (WFC), worst after the queue wait 8.93 s (IREN).
- **Did a fast sale that sold nothing hold the sale queue in session 3? No.** All three such cases of the day (NU, COP, NFLX, "Alpaca kept the exits") are at 9:00 to 9:01. Session 3's only fast sale was IREN's, and it sold its 17 shares. No sale waited its turn in session 3.

## The after-open list's second day in full

- Settings in force (stored `worker_started` 2026-12-18 05:09:49Z, still the latest, no `setting_invalid`): `liveListTime` 25, `firstEntryMinutesAfterOpen` 30, `liveListSize` 30, `maxOpenPositions` 20, `listCheck` "on", `trendPreset` "aggressive", close-out 15. 8:15 watch set: 300 names.
- **8:55 list: built at the second try** (`list_time_retry` 08:55:05 "no price read at the list time"; built 08:55:40.401), 101 of 101 rounds good, **85 qualified**, 30 listed; hold cleared 08:55:46.764, before the 9:00 first entry.
- **10:30 list: built** 10:30:10.000, **15 qualified, 15 listed**. **12:30 list: built** 12:30:15.362, **9 qualified, 9 listed**. No `list_watch_error`, `shadow_error` or `pause_list_failed` all day.

| Refusals, cap and list (one row a minute per reason; names and times not recorded) | Session 1 | Session 2 | Session 3 | Day | Friday |
|---|---|---|---|---|---|
| open positions cap reached | 1,049 (3 to 23 a row; the 10:30 report has each minute) | 0 | 0 | **1,049** | 2,410 |
| not on the current list | 0 | 0 | 0 | 0 | 0 |
| list pending | 1,712 | 0 | 0 | 1,712 | 1,714 |

Most held at once (Alpaca's fills): 20, 15 and 9. Close-outs at 20, 14 and 2 positions: 20 or fewer each time.

### The day by session

| Session | Span | Entries sent / with a fill | P and L (fills) |
|---|---|---|---|
| 1 | 9:00 to 10:30 | 29 / 28 (5 partly) | +4.56 |
| 2 | 11:07 to 12:30 | 15 / 15 | +0.39 |
| 3 | 12:46 to 2:45 | 14 / 14 | -19.17 |
| Day | | 58 / 57 | **-14.22** |

### The two after-open days

| | Friday 12-18 | Monday 12-21 |
|---|---|---|
| Qualified at 8:55 / 10:30 / 12:30 | 182 / 57 / list failed | 85 / 15 / 9 |
| Listed | 30 / 30 / 0 | 30 / 15 / 9 |
| Entries by session | 36 / 31 / 0 | 29 / 15 / 14 |
| Entries in the 9:00 minute | 24 | 21 |
| Most held | 20 / 20 / 0 | 20 / 15 / 9 |
| Cap refusals | 2,410 | 1,049 (session 1 only) |
| Option Q cases, worst raw / after the queue wait | 4, 24.03 / 8.93 s | 6, 35.11 / 7.46 s |
| Pass rule by session | no / holds / holds (no trades) | no / holds / holds |
| P and L by session | +37.37 / -18.59 / 0.00 | +4.56 / +0.39 / -19.17 |
| P and L of the day | +18.78 | -14.22 |

Two days are a small sample; the day's result says nothing about the list rule by itself. What repeated on both days: the 9:00 minute is the only place the pass rule failed.

## The opening-price comparison, second day

The delayed full-market data was readable. As on Friday, the "official open" is **Alpaca's consolidated (sip) day bar's open**, the nearest the free plan gives to the exchange's official opening price, **not that price itself** (a guess until checked against the exchange's own figure). The paper prices are from today's `shadow_open_compare` row (08:45:08.033; `found` 300 of 300; `differ` 141). All 300 names had all three prices; none is under 1 dollar.

| Against the official open (300 names) | IEX day bar's open, Mon | First IEX trade, Mon | IEX day bar's open, Fri | First IEX trade, Fri |
|---|---|---|---|---|
| Exact (to the cent) | **36** (12.0%) | **45** (15.0%) | 37 | 46 |
| Within 0.05 percent | **94** (31.3%) | **111** (37.0%) | 79 | 95 |
| Median difference | 0.101% | 0.085% | 0.133% | 0.107% |
| Largest difference | 1.710% (ENTG) | 1.710% (ENTG) | 2.987% (AVAV) | 1.557% (KYMR) |

- Both exact 34; only the day bar 2; only the first trade 11; neither 253. The two paper prices are equal for 159 names. Of the 141 that differ, the first trade is nearer the official open for 84, the day bar for 54, 3 ties (Friday 86 and 51).
- **Second day, same direction:** the first trade matched more often on both measures on both days. Neither price is exact for more than about 1 name in 7.
- Five largest, day bar: ENTG 1.710% (official 160.51; day bar 157.765; first trade 157.765 at 154 s), BBY 1.288% (94.33; 95.545; 95.57 at 30.3 s), KDP 1.149% (33.07; 33.45; 33.445 at 1 s), ILMN 0.976% (237.30; 239.615; 238.44 at 2.5 s), CPRT 0.929% (32.30; 32.60; 32.60 at 2 s).
- Five largest, first trade: ENTG 1.710%, ATI 1.384% (213.83; 214.67; 216.79 at 0.9 s), BBY 1.315%, KDP 1.134%, CPRT 0.929%.
- First trade's seconds after the open: median 1.1, largest 168.2 (XOM); 9 names over 60 s (DG, ENTG, GLW, IR, MRK, WCN, XOM, XYZ, ZTS). No name lacked a price.

## The shadow watch's pause reference rows (records only)

`shadow_pause_refs` 10:31:05.594 and 12:31:05.379; `shadow_pause_outcome` 12:02:05.330 and 14:02:05.979 (each 1 request, complete, 174 names priced). Mean / median change in percent after the pause. The window start here is a 15-minute one, not the live 10-minute list.

| Aggressive | Pause 1 (10:30): n | 60 min | 90 min | Pause 2 (12:30): n | 60 min | 90 min |
|---|---|---|---|---|---|---|
| Window start | 15 | 0.00 / -0.19 | +0.16 / +0.07 | 13 | -0.08 / -0.14 | +0.12 / +0.38 |
| IEX day bar open | 138 | -0.17 / -0.16 | -0.02 / -0.04 | 131 | -0.01 / +0.03 | +0.10 / +0.16 |
| First trade open | 137 | -0.15 / -0.16 | 0.00 / -0.01 | 128 | -0.01 / +0.03 | +0.09 / +0.15 |
| Previous list | 149 | -0.13 / -0.16 | +0.02 / 0.00 | 83 | +0.03 / +0.11 | +0.12 / +0.20 |

| Conservative | Pause 1: n | 60 min | 90 min | Pause 2: n | 60 min | 90 min |
|---|---|---|---|---|---|---|
| Window start | 2 | -0.50 / -0.50 | -0.55 / -0.55 | 1 | -0.14 / -0.14 | +0.75 / +0.75 |
| IEX day bar open | 65 | -0.16 / -0.11 | -0.05 / -0.08 | 73 | -0.07 / +0.02 | +0.04 / +0.05 |
| First trade open | 65 | -0.19 / -0.22 | -0.09 / -0.08 | 75 | -0.06 / +0.02 | +0.04 / +0.05 |
| Previous list | 50 | -0.07 / -0.11 | +0.03 / -0.11 | 23 | -0.06 / +0.12 | -0.03 / -0.01 |

Two pauses on one day; changes are a few hundredths to a few tenths of a percent. Friday's 12:30 pause had no outcome (its last read failed).

## Extra measurement: the 9:00 minute's entries, both days

**How to read it.** The exact moment an entry leaves the worker is not stored. "Sent" is the `orders` row's `created_at` (the database's clock), written just before the send; Alpaca's times are its own clock. "Gap" is from the previous entry's row to this one's. "Hold" is Alpaca's `submitted_at` less its `created_at`. Result: "at once" and "within 5 s" are the stack's own labels for a whole fill before its cancel ("at once" = first share within 1 s of Alpaca's acceptance); "crossed" = filled whole only as or after the 5 second cancel went out; "partly"; "none". The stack's 5 seconds do not run from Alpaca's submission: on Alpaca's clock alone all six "crossed" entries were filled whole within 5 s of being submitted (today NU 4.67 s, COP 4.34, ABT 3.99, NFLX 3.18; Friday WFC 4.91, GM 4.17).

**By the gap to the previous entry:**

| Group | Entries | Whole in time (at once / within 5 s) | Whole, but crossed | Partly | None | Median sent to submitted | Median hold |
|---|---|---|---|---|---|---|---|
| 3 s or more, Friday | 1 | 1 (0 / 1) | 0 | 0 | 0 | 0.41 s | 0.01 s |
| 3 s or more, Monday | 2 | 1 (0 / 1) | 0 | 1 | 0 | 1.84 s | 1.38 s |
| **3 s or more, both** | **3 (very small)** | **2 (0 / 2)** | 0 | 1 | 0 | 0.44 s | 0.02 s |
| Under 3 s, Friday | 22 | 14 (7 / 7) | 2 | 3 | 3 | 1.08 s | 0.45 s |
| Under 3 s, Monday | 18 | 9 (4 / 5) | 4 | 4 | 1 | 3.14 s | 2.57 s |
| **Under 3 s, both** | **40** | **23 (11 / 12)** | 6 | 7 | 4 | 1.45 s | 1.01 s |
| First of the minute, both | 2 | 2 (1 / 1) | 0 | 0 | 0 | 0.47 s | 0.02 s |

- **The question cannot be settled from these two days: only 3 entries had a gap of 3 s or more** (MSTR 34.73 s, PLTR 4.08, BSX 7.46). 2 of 3 filled whole in time (67 percent) against 23 of 40 (58 percent); the difference is within chance.
- **The time inside the minute tells more than the gap.** Sent in the first 10 s: 17 of 23 whole in time, median hold 0.03 s. Sent from 10 to 25 s: 9 of 20, median hold 2.25 s. Alpaca began holding orders before submitting them for entries sent from about 9:00:07 on Friday and 9:00:06 today, and stopped by 9:00:30 today (Friday's hold was back to 0.34 s for the entry at 9:00:19). PLTR, 4 s after the one before it, was still held 2.73 s; BSX at 9:00:29.9 and MSTR at 9:00:53.8 were held 0.02 s or less. Whether the hold comes from the stack's own burst or from Alpaca at that time of day cannot be told from this (not measured).
- BSX had a clear run (gap 7.46 s, no hold, over 5 s live) and still filled only 4 of 5.
- For scale, today after 9:01: 30 entries with a gap of 3 s or more, all filled whole (29 in time, IREN-1 crossed); 7 with under 3 s, all whole in time. Sent to submitted at most 0.36 s in both groups. So outside the 9:00 burst a short gap did no visible harm (small sample).
- **The gate already sends one entry at a time.** `accept_ms` starts when the signal reaches the gate and includes its wait in that queue (`stacks/cyrus/src/gate.ts`, `enter`). So the long 9:00 values (up to 6,666 ms today, 5,377 Friday) are partly the queue, and the gaps in the tables are mostly how long each entry took. Three signals today went stale in the queue (over 5 s) and were dropped.

This is a measurement, not a recommendation.

**Friday 2026-12-18 (24 entries):**

| Sent 9:00:xx | Sym | Gap s | Submitted (A) | Hold s | accept_ms | Bought/asked | First share (A) | Last share (A) | Result |
|---|---|---|---|---|---|---|---|---|---|
| 00.022 | CMG | first | 00.367 | 0.01 | 403 | 7/7 | 00.972 | 01.716 | at once |
| 00.420 | AKAM | 0.40 | 00.833 | 0.01 | 967 | 2/2 | 01.333 | 02.327 | at once |
| 01.134 | BAC | 0.71 | 01.494 | 0.03 | 1346 | 5/5 | 02.255 | 02.255 | at once |
| 01.663 | PLTR | 0.53 | 01.909 | 0.03 | 1594 | 1/1 | 02.689 | 02.689 | at once |
| 01.942 | RDDT | 0.28 | 02.278 | 0.01 | 1858 | 2/2 | 03.185 | 03.185 | at once |
| 02.324 | APH | 0.38 | 02.924 | 0.01 | 2347 | 3/3 | 03.797 | 04.160 | at once |
| 03.141 | BE | 0.82 | 03.649 | 0.03 | 2003 | 1/1 | 04.002 | 04.002 | at once |
| 03.722 | LSCC | 0.58 | 04.459 | 0.02 | 2806 | 0/1 | - | - | none |
| 04.568 | ANT | 0.85 | 05.566 | 0.08 | 3414 | 1/1 | 06.267 | 06.267 | at once |
| 05.637 | SHOP | 1.07 | 06.407 | 0.02 | 4179 | 0/1 | - | - | none |
| 07.143 | FTNT | 1.51 | 07.797 | 0.37 | 3952 | 1/1 | 09.749 | 09.749 | within 5 s |
| 07.610 | CCL | 0.47 | 11.407 | 2.31 | 3438 | 0/8 | - | - | none |
| 09.602 | IREN | 1.99 | 13.324 | 2.63 | 4566 | 13/18 | 14.824 | 14.824 | partly |
| 11.023 | GM | 1.42 | 13.985 | 2.52 | 5125 | 2/2 | 15.071 | 18.151 | crossed |
| 11.854 | PEP | 0.83 | 14.720 | 1.91 | 4868 | 1/1 | 17.435 | 17.435 | within 5 s |
| 13.085 | CRWV | 1.23 | 15.406 | 1.66 | 4905 | 3/4 | 17.871 | 17.871 | partly |
| 14.088 | OKTA | 1.00 | 16.338 | 1.42 | 4785 | 1/1 | 18.745 | 18.745 | within 5 s |
| 15.278 | WFC | 1.19 | 17.161 | 1.17 | 4403 | 3/3 | 21.343 | 22.066 | crossed |
| 16.230 | DAL | 0.95 | 17.687 | 1.06 | 4694 | 1/3 | 20.732 | 20.732 | partly |
| 16.737 | FCX | 0.51 | 17.962 | 0.95 | 5377 | 4/4 | 19.974 | 19.974 | within 5 s |
| 17.484 | CSCO | 0.75 | 18.453 | 0.75 | 4513 | 1/1 | 20.491 | 20.491 | within 5 s |
| 17.903 | ANET | 0.42 | 19.339 | 0.52 | 5261 | 1/1 | 22.696 | 22.696 | within 5 s |
| 19.041 | C | 1.14 | 20.208 | 0.34 | 5285 | 2/2 | 22.772 | 24.453 | within 5 s |
| 53.770 | MSTR | 34.73 | 54.184 | 0.01 | 717 | 4/4 | 55.408 | 57.903 | within 5 s |

**Monday 2026-12-21 (21 entries):**

| Sent 9:00:xx | Sym | Gap s | Submitted (A) | Hold s | accept_ms | Bought/asked | First share (A) | Last share (A) | Result |
|---|---|---|---|---|---|---|---|---|---|
| 00.105 | XOM | first | 00.709 | 0.04 | 632 | 1/1 | 02.040 | 02.040 | within 5 s |
| 00.840 | CVX | 0.73 | 01.227 | 0.03 | 868 | 1/1 | 01.997 | 01.997 | at once |
| 01.320 | ASTS | 0.48 | 01.864 | 0.01 | 1326 | 7/7 | 03.190 | 04.931 | within 5 s |
| 01.923 | NKE | 0.60 | 02.187 | 0.01 | 1392 | 7/7 | 03.135 | 04.900 | at once |
| 02.437 | RBLX | 0.51 | 02.911 | 0.02 | 1978 | 3/3 | 04.039 | 04.892 | at once |
| 03.219 | RKT | 0.78 | 04.202 | 0.04 | 3206 | 15/15 | 05.082 | 08.553 | at once |
| 04.573 | HAL | 1.35 | 05.910 | 0.27 | 4250 | 8/8 | 07.002 | 10.433 | within 5 s |
| 05.885 | GM | 1.31 | 10.719 | 2.79 | 6666 | 2/2 | 11.829 | 11.829 | within 5 s |
| 08.419 | TPR | 2.53 | 13.817 | 4.58 | 5543 | 1/2 | 14.317 | 14.317 | partly |
| 09.582 | NU | 1.16 | 14.985 | 4.75 | 5457 | 19/19 | 19.652 | 19.652 | crossed |
| 10.706 | RIVN | 1.12 | 15.818 | 4.45 | 6016 | 13/18 | 17.812 | 17.812 | partly |
| 11.795 | ABT | 1.09 | 16.280 | 4.36 | 4017 | 2/2 | 18.528 | 20.267 | crossed |
| 12.005 | CMG | 0.21 | 16.963 | 3.89 | 5515 | 2/6 | 22.170 | 22.170 | partly |
| 13.622 | COP | 1.62 | 17.896 | 3.69 | 5585 | 1/1 | 22.231 | 22.231 | crossed |
| 14.557 | DXCM | 0.94 | 18.822 | 3.50 | 1556 | 2/3 | 20.360 | 20.360 | partly |
| 18.632 | PLTR | 4.08 | 21.875 | 2.73 | 874 | 1/1 | 24.261 | 24.261 | within 5 s |
| 19.555 | VRT | 0.92 | 22.700 | 2.65 | 969 | 1/1 | 24.571 | 24.571 | within 5 s |
| 20.230 | NFLX | 0.68 | 23.369 | 2.50 | 1461 | 3/3 | 26.546 | 26.546 | crossed |
| 21.157 | TWLO | 0.93 | 24.089 | 2.39 | 1497 | 0/1 | - | - | none |
| 22.455 | TMUS | 1.30 | 24.773 | 2.11 | 572 | 1/1 | 28.563 | 28.563 | within 5 s |
| 29.916 | BSX | 7.46 | 30.357 | 0.02 | 784 | 4/5 | 34.057 | 34.057 | partly |

## Equity, loss stop, shadow book, the summary against the account

- Day start 15309.80 = Friday's 15310.09 less Friday's fees posted since (REG -0.28, CAT -0.01, equal to Friday's estimate). Now, flat: **equity 15295.58, cash 15295.58, buying power 15295.58**. Change **-14.22**; the 201 fills net **-14.22** to the cent. No fee dated today is posted yet.
- Loss stop (500 dollars): never near. Shadow book: the day's largest gap 1.19 dollars (09:03:40), in session 3 0.90 (13:23:00); highest equity 15325.49. It would not have fired either.
- **The 3:05 summary** (15:05:13.296 and .767) against Alpaca:
  - "58 entry orders sent (57 filled), 57 sells filled": 58 buys (52 whole, 5 partly, 1 nothing), 57 sell orders with fills. **Matches.**
  - "27 won, 29 lost, 1 broke even": rebuilt per sell order, 27 / 29 / 1. **Matches.**
  - Per-symbol lines (CDE -5.13, ASTS -4.89, ANT +4.06, IREN -3.60, RIVN +3.56, BMNR -3.44, PLTR -3.01, RBLX -2.77, 32 more; 40 symbols): **match**, shares too.
  - "-14.22 ... 15309.80 to 15295.58": **matches** to the cent.
  - Speed 276 / 5585 / 6666 ms: **matches** the stored `accept_ms` (which include the gate's queue, above).
  - Fees 0.25 (SEC 0.24, CAT 0.01): 11,434.24 dollars sold times 0.0000206 = 0.2355, rounded up 0.24. **Matches.** The running total 62.36 is Friday's 62.11 plus 0.25.
  - Capped entries kept 5 (22 shares): 1 + 13 + 2 + 2 + 4. **Matches.** "Fresh stops after a partial take-profit: none": no such row.
  - Refused 9000 and its five reasons: **match** the `refusals` table; not shown, by design: first minutes 190, second pause 167, stale signals 3.
  - Busiest minute 21, governor 0, rate-limit answers 0: **match**.
  - **"Lowest budget seen 138 of 200": matches the stored counter, but it is not from today's trading.** The counter already stood at 138 in the first row at 08:30:08; the lowest remaining in a trading minute was 179. (The first row's per-minute field reads 130; why the two differ was not examined.)
  - Peak exposure 5,870 (0.38 times equity): the ratio is right; the figure is the gate's own view, not rechecked.
  - Mid-day lines, re-screen lines (15 and 9 names), "Stop flag: off. End of day: flat.": match.
- **Raised stops that sold (live K1): 7 today, 7 PASS**, from Alpaca's records: ASTS-1 (33.25 to 33.68, sold 33.67), ASTS-2 (34.48 to 34.66, 34.65), NKE-1 (31.34 to 31.61, 31.59), VRT-1 (193.10 to 196.62, 196.50), ASTS-5 (32.48 to 32.76, 32.72), IREN-3 (13.67 to 13.74, 13.76), ANT-2 (143.03 to 146.24, 146.22). 1 to 7 raises each, every link right, the trigger 5 to 23 ms after Alpaca's cancel of the take-profit, sold 0.78 to 2.62 s after it, whole, nothing left. 56 raises in the day, all "in force"; 3 dropped before asking (none in session 3).
- Fills lasting over 10 s from first piece to last: none (none over 5 s), so the "can a stop trigger while its entry is still filling" check has no case.

## Discord volume and alerts

- Messages to 3:10 PM (before 10:30 / 10:30 to the end of the 12:30 close-out / after): `alerts` 5 / 0 / 2 (7); `trading` 8 / 7 / 15 (30); `commands` 4 / 4 / 3 (11, of them Michael's three: the morning block, `Go` 11:07:40, `go` 12:46:09).
- **Alerts that mentioned Michael: none.** The seven without a mention are all true: five exit pair notices (9:00 to 9:01) and IREN's "I could not confirm a live protective stop ... I sent a sell for its 17 shares" (12:46:26) with its closing line (12:46:40, 11.5 s after the last share sold).
- The evening limits post for Tuesday 2026-12-22 went out at 3:10:05, all four limits waiting for Michael, with the calendar line (Thursday closes early at 12:00 PM CT, Friday no session).
- Healthchecks: not read.

## The Fly machine (stored rows)

377 per-minute rows from 8:31: process CPU at most 2.6 percent, machine busy 2.8, steal 0.3, memory available at least 224.6 MB, event-loop delay at most 31.6 ms (08:39:34); session 3 at most 1.6, 1.8, 0.3, 226 MB, 21.1 ms. Fly's own metrics and log: not read.

## Stall rows and warnings

No `alpaca_stall` row. `sync_slow` 59 (Friday 57). Two warnings all day: `order_stream` "authenticating" at 08:25:08 while connecting, and `list_time_retry` at 08:55:05. No error row, no restart, no deploy.

## Anything not as designed

1. **The 9:00 burst again:** four of five protection tries over 5 s of the stack's own time, up to 35.11 s raw. Same place as Friday.
2. **Three fast sales that sold nothing held the sale queue about 10 s each at 9:00** (the 10:30 review; inferred from end times). None later.
3. **IREN-1 at 12:46 lost its exits although filled whole.** Q covered it in 4.34 s. At 9:00 the same crossing left the exits in place three times, so both happen.
4. **The 8:55 list needed its second try**; no entry was lost.
5. **A misleading figure, not a fault:** the summary's "lowest budget seen 138" comes from before the open (above). The counters run on from Friday's summary (the first row at 08:30:08 already shows 47,270 routine requests), so the 138 is from the weekend or Monday's early morning.
6. The 2:45 close-out's flat was confirmed 5.9 s after the last share: a cost of its checks, no share was held.

## Recommended next steps (proposals only, for Michael to decide)

1. **The 9:00 minute** (money code; his yes and group 1): on both days protection tries waited for each other and Alpaca held the orders from about 6 to 25 s into the minute; today three fast sales also held the queue without selling (Friday none). The waiting is the stack's own; a spread of the entries cannot be judged from two days (3 entries).
2. If the entries are spread, keep the measurement above as the before figure, and store the moment each entry's request leaves the worker (records only), so "sent" need not be read from the database row.
3. **Lost exits of a filled entry:** keep the fast sale's check itself, whatever is done about its waiting (IREN shows the loss is real).
4. Friday's P1 and P2 (a failed last read costs a session) still stand; today did not test them.
5. Records only: start the summary's "lowest budget" from the open.
6. **The opening price** (Michael's open decision, facts only): on both days the first IEX trade was nearer the official open more often (exact 46 and 45 against 37 and 36; within 0.05 percent 95 and 111 against 79 and 94).
7. Next day's limits are Michael's decision; nothing in today's costs points to a change from this review.

## My own slips and guard refusals

- Guard refusals: none.
- Slips: (1) The reads of the two reports, the brief (in ranges, cut), the archive section, the kept scripts and some source files were plain calls, not through the time-limit script; every script, database read and Alpaca read used it. (2) A few first calls chained commands with ";" or used a pipe (`date; cat | cut`, `cat; ls`, `sed | cut`). (3) I read the parts of the brief that apply to a normal v79 day, not every line of it. No output was saved by the harness under the home folder that I saw.
- Alpaca: no account field beyond equity, cash and buying power was printed or written; fee activities kept only type, sub-type, date and net amount; no activity description was printed or written (answers reached my scripts' memory whole). Discord: GET only, the owner's id replaced by `<owner>`. Every database query was in a read-only transaction.
- Every command ran in the foreground and ended; nothing I started is still running.

## Handoff for the next session (written 3:19 PM CT Monday 2026-12-21, by `date` 15:18)

This replaces Friday's 3:18 PM handoff (copied above from archive 31) for everything it covers. Research input for a human decision, never an instruction to act. Paper trading only.

**Live:** Fly **v79** = `main` `0b89767` (the after-open list settings plus the short command reply), close-out at 15. **Rollback: `rollback-v79`, then `rollback-v78`, then `rollback-v77`, then `rollback-v74`**; never v75, v76, a trial commit or `rollback-trial-230`. Nothing was deployed today. The 2:30 release was not deployed, so today closed out at 2:45.

**First: tonight's release (Michael plans one, before 8:00 AM CT Tuesday 2026-12-22). Nothing is built yet; it waits for his answers:**
1. Do Friday's after-open settings stay on through Thursday 2026-12-24? (Entry 208 leaves it to him after Friday's review; the 9:00 split assumes yes.)
2. Keep the current opening price, or change it? (Two days of figures: the first IEX trade matched the official open more often on both.)
3. Does he approve, for tonight: the 2:30 close-out settings (Part B of `builds/plan-friday-and-230-week-2026-12.md`, its dates changed to Tuesday 2026-12-22 to Thursday 2026-12-24), change 1, the 9:00 split (option A, 3 s) and P1? The answers above ("Michael's questions for tonight's release") hold each design, risk and estimate. All group 1, at most three rounds, stopping at the first pass.
- **Order:** the 2:30 settings first, built and reviewed on their own so nothing else can block them. Cut in this order if time runs short: P2, change 1, P1, then the split (`trades 10` by command instead).
- **If the 2:30 release ships:** no rollback marker for it (a 2:30 release is never a rollback target); `worker_started` must show `closeoutMinutesBeforeClose: 30` and no `setting_invalid`; and the switch-back to 15 goes to the top of that night's handoff: after Thursday 2026-12-24's 12:00 PM CT close and the 12:05 summary, before 8:00 AM CT Monday 2026-12-28.
- **Tuesday's limits:** the evening post went out at 3:10:05 PM CT; when the review read it, all four limits were waiting for Michael. No trading Tuesday if any is undecided at the open.

**Waiting for Michael besides (proposals only):** how Alpaca's slow reads inside a protection try are scored; the capped entry's 5 second limit starting at Alpaca's submission instead of its creation; records-only items (a fast sale's turn time and reads, each entry's real send time, the pause watch's slowest round, the summary's "lowest budget" counted from the open). Unchanged from Friday: the short-position fixes (`short-fixes-2026-12-17`, `e6bc0b4`, group 1 PASS, unmerged; before any live trade); the 2:45 flat-time fallback; the paging proposals (R1, S2, C1) and K1; the briefs' backlog; the `midday.test.ts` flake; the reviewer's notes 1 to 10 on the short reply; Alpaca's sign for a short in `builds/live-test-checklist.md`.

**Tuesday 2026-12-22's three waits** (copy `builds/session-tools/phase-wait.mjs` into the session's scratch folder; start each as its own background command, no trailing `&`, before 10:25 AM CT; check each `.result` after any compaction and at least every 30 minutes; the times are UTC, so the Mac's time zone does not matter):
- `node phase-wait.mjs tue-midday 2026-12-22 midday 2026-12-22T16:30:30Z 30 300 2026-12-22T19:30:00Z 2026-12-22T19:32:00Z` (then `builds/midday-review-brief.md`);
- `node phase-wait.mjs tue-midday2 2026-12-22 midday2 2026-12-22T18:30:30Z 30 300 2026-12-22T20:30:00Z 2026-12-22T20:32:00Z` (the same brief);
- `node phase-wait.mjs tue-eod 2026-12-22 summary 2026-12-22T21:05:30Z 30 300 2026-12-23T03:00:00Z 2026-12-23T03:02:00Z` (then `builds/daily-review-brief.md`).
The mid-day pauses and the 3:05 summary are the same with a 2:30 close-out; the reviews should then expect the regular close-out at 2:30 PM CT.

**Analysts:** give each `builds/session-tools/common-rules.txt` (the folder rule word for word); account fields are equity, cash and buying power only (entry 210; not last equity); every read and script through the time-limit script (all three slipped on this today).

**This session:** split 31 of this log and split 25 of PROJECT_STATE.md, both proved; the decisions file's entries 211 to 213 relabelled to archive 30 (`check-decisions-in-force.mjs` passes). Guard refusals of the coordinating session: 1, a false alarm (word for word: "folder-guard: refused by rule e (the settings files and the guard are changed by Michael by hand): /Users/mtbanta/Projects/sib-tech/apart\)$/{f"; a search pattern read as a path; the same lines were read by line number instead). Slips of the coordinating session: compound commands (`cd ...;` and `&&` chains) for several reads and commits; "last equity" listed for the analysts against entry 210 (corrected, never read); the "encouraging" remark on option A, corrected above. The analysts' slips are in their saved reports; the 12:30 analyst had two oversized reads saved by the harness under the home folder, not opened. Processes: the end-of-day wait fired and ended; the heartbeats ended; none left.

## New session: Michael's instructions and answers for tonight's release (Monday 2026-12-21, evening; received about 5:21 PM CT by `date` 18:21 Eastern), saved verbatim

In the session, at its start. His message, word for word:

```
New session, Monday 2026-12-21 evening. Paper trading only. Live is v79 (close-out at 15); rollback-v79, then rollback-v78, rollback-v77, rollback-v74.

Start: read CLAUDE.md, PROJECT_STATE.md's resume note, the handoff at the end of builds/build-c2-log.md, builds/c2-decisions-in-force.md and builds/plan-friday-and-230-week-2026-12.md. Use this session's own scratch folder. The strategy chat has its own clone: fetch before every push, and leave strategy/ alone.

First, record my answers word for word in the log and the decisions file (its check must pass):
1. Friday's after-open settings stay on through Thursday 2026-12-24: yes.
2. Opening price: keep the current one for now.
3. Approved for tonight: the 2:30 settings for Tue 2026-12-22 to Thu 2026-12-24, change 1, the 9:00 split (option A, 3 s gap) and P1, with one change: P1 uses the last good price read only if it is at most 20 seconds old (not 30).
Also correct the plan's dates to Tuesday through Thursday, and put the switch-back to 15 after Thursday's 12:00 PM CT close at the top of the handoff.

Tonight's release, in this order, each reviewed under group 1 (up to 3 rounds per group, stopping at a pass):
a. The 2:30 settings first, on their own, so nothing else can block them (Part B of the plan).
b. Change 1: each stock gets its own sale line; the final check before each sell stays single file; close-outs, flatten and the loss stop still run alone, after any sale already under way. Tests must force both overlaps (two sales on the same shares; a close-out or loss stop starting beside a single-stock sale), and a no-op sale must not hold a slot or block other stocks. Report the replayed times for Friday's and today's 9:00 cases.
c. The 9:00 split, option A: a new deploy setting (for example FIRST_ENTRIES_GAP_SECONDS), off by default, set to 3 for this release; one entry every 3 s for the first minute. The position cap and the first-signal rule stay as they are.
d. P1 at 20 s: no retry, no extra requests.

Code goes into main with the close-out at 15. The 2:30 release is main plus the close-out setting of 30 only, so Thursday's switch-back (main, at 15) keeps change 1, the split and P1. The 2:30 release is never a rollback target. A rollback goes to rollback-v79, which has none of the new pieces: say so in the handoff.

Deploy: after this evening's checks, before 8:00 AM CT Tuesday, through the off-hours checker from a clean copy, with the rollback-v79 marker confirmed first. The worker_started row must show the close-out at 30, the new gap setting at 3, Friday's six after-open settings and the shadow watch on, with no setting_invalid row. If any piece hasn't passed review in time, deploy without it, cutting in this order: change 1, P1, then the split. The 2:30 settings are the must-have. If they can't deploy in time either, don't deploy, and tell me.

Do not include the short-position fixes. Don't break Tuesday's approved limits, the rollback markers, or the 10:30 and 12:30 pauses. No change to money code beyond what's asked.

If this session is still open Tuesday morning, set Tuesday's waits from the handoff before 10:25 AM CT (with the 2:30 close-out, check that the end-of-day wait's times still fit). Otherwise leave them at the top of the handoff.

When you stop: log, update the handoff and PROJECT_STATE.md, push (fetch first), disk hygiene, stop every process except any waits, then send "safe to restart". Subagents get the folder rule word for word.
```
