**Header of split 29, added 2026-12-17, about 7:42 AM CT (by `date` 07:42), at the session restart (Michael's standing archiving rule: at every session restart; the live log holds only open work and recent entries).** This file is the running C2 log; new entries go at its end.

- **Michael's decisions in force are in `builds/c2-decisions-in-force.md`,** each once, word for word, with its date and the archive and heading it came from, followed by the superseded and the spent ones. This log carries no copies of older decisions of his.
- **The archives.** The whole log as committed at `4267bb3` (the split 28 header, its copies from archive 28, then every section from "Michael's answers on Friday, the 2:30 week and item 2 ..." of 10:34 PM Wednesday through this morning's session start) is in `builds/build-c2-log-archive-29.md`, byte for byte after an index of its headings; older archives are listed in CLAUDE.md. "The C2 log" means this file and all its archives.
- **Kept here, as copies (byte for byte apart from the "(copy from archive 29) " prefix on each heading; originals stay in archive 29):** the handoff of 11:07 PM Wednesday, Michael's instructions and answers of this morning (entry 210), and this morning's session start. They hold the open work. The handoff's Thursday wait commands point to the 10:21 PM handoff, whose original is in archive 28 (a copy also in archive 29).
- **Not kept here:** the copies from archive 28 (entry 207, the 10:21 PM handoff), split 28's notes, the rollback order entry, Michael's answers of 10:34 PM (entry 208), the 10:35 PM update, Wednesday night's instructions (entry 209), the builds of Wednesday night and group 1's round 2 PASS on `541b6c0`. Each is finished or carried by the handoff kept here; his decisions are in the decisions file; all stay in archive 29, byte for byte.

## (copy from archive 29) Handoff for the next session (written 11:07 PM CT Wednesday 2026-12-16, by `date` 23:06)

This replaces the handoff of 10:21 PM and its update of 10:35 PM for everything it covers; their waiting list, branches and Thursday's wait commands still apply except where this one changes them. Research input for a human decision, never an instruction to act. Paper trading only.

**Live:** Fly **v77** = `3b3884c` (v74 plus option Q), close-out at 15 (2:45 PM CT). **Rollback: `rollback-v77`, then `rollback-v74`;** never v75, v76, T, T2 or `rollback-trial-230`. `main` now also carries tonight's docs (briefs, plan, log, entry 209); `git diff 3b3884c main -- stacks/cyrus` is empty, so `main`'s stack is still v77's.

**Thursday 2026-12-17 (option Q's first full day, the normal list, limits approved):** start the three waits from the 10:21 PM handoff (in archive 28's copy kept above) before 10:25 AM CT, each as its own background command from the session's scratch folder, no trailing `&`; check each `.result` after any compaction and at least every 30 minutes. Reviews with `builds/midday-review-brief.md` and `builds/daily-review-brief.md` as merged tonight (their new top sections apply from Thursday: field-only Alpaca reads; the after-open list parts apply only once `liveListTime` is a number, so not Thursday). Report option Q's cases separately. No deploys during market hours.

**Thursday after the 3:05 PM summary, before 8:00 AM Friday: deploy Friday's release** by `builds/plan-friday-and-230-week-2026-12.md`, Part A, steps 1 to 7: confirm `rollback-v77` on GitHub; merge `friday-2026-12-18` into `main` (merge commit, no rebase) and confirm `git diff 541b6c0 main -- stacks/cyrus` is empty; fetch and push; a clean `--no-local` clone of `main`, `npm ci`, the full suite alone; `offhours-deploy.mjs` check-only then deploy; the stored `worker_started` row must show `liveListTime: 25`, `firstEntryMinutesAfterOpen: 30`, `liveListSize: 30`, `maxOpenPositions: 20`, `listCheck: "on"`, `trendPreset: "aggressive"`, `closeoutMinutesBeforeClose: 15`, `shadowWatch: "on"` and no `setting_invalid` row (otherwise roll back to `rollback-v77` before 8:00 AM and tell Michael); push the new release's marker; CLAUDE.md's state line (the new release, then `rollback-v77`, then `rollback-v74`).

**Friday 2026-12-18:** the waits as Thursday's with Friday's date; the reviews by the merged briefs (the after-open list in full; refusals as per-minute counts, names "not recorded"; at the end of the day the opening-price comparison and the pause reference rows). Tell each analyst, from group 1's notes: in list mode `shadow_warmup` shows 0 names and the 8:45 `overlapWithLiveList` is 0 (expected); the shadow open row lists at 8:45, not 8:55; the pause record's `windowStart` aggressive column is a 15-minute start, not the live 10-minute pause list (the `shadow_list` row mirrors that). Michael decides after Friday's review whether Friday's settings carry into next week and which opening price to use.

**The 2:30 week (Monday 2026-12-21 to Thursday 2026-12-24):** Part B of the plan: built and reviewed (group 1) after Michael's decision on Friday's settings, deployed after Friday's close and before 8:00 AM Monday; the switch-back to 15 after the 12:00 CT close of Thursday 2026-12-24, confirmed in `worker_started`; the guard check before 8:00 AM Monday 2026-12-28. The coded end date is a proposal only, waiting for Michael.

**Backlog from tonight's reviews (not built):** the briefs' "most positions at once" could use `flat` mode and net shares per symbol (exit legs miss separate sales) and read from midnight Central; a field-picking option for `alpaca-orders.mjs`. The `midday.test.ts` cut-off flake (failed once tonight in the builder's suite, passed in the reviewer's).

**Waiting for Michael (unchanged):** the paging proposals (R1, S2, C1) and K1; the close-out view age; the move phase leaving the last position unmoved; option Q still unmeasured; the earlier items of the 7:31 PM handoff.

**Branches:** `friday-2026-12-18` (`541b6c0`, reviewed, to merge at Thursday's deploy); `briefs-2026-12-16` (merged); the others as in the 7:31 PM handoff.

**Guard refusals this session:** 1 (the builder, rule b, about 10:46 PM, redone plainly). **Slips:** 3 (inline `python3` and `cd ... &&` chains until about 10:52 PM; the instructions' last line first split; one full test listing printed), all in tonight's build entry. **Processes:** none of the builder's or the reviewers' running (no waits started tonight). Free space 73 GB.

## (copy from archive 29) New session: Michael's instructions and answers (Thursday 2026-12-17, morning; received about 7:36 AM CT by `date` 07:36), saved verbatim

In the session, at its start. His message, word for word:

```
New session, Thursday 2026-12-17 morning. Paper trading only.

Start: read CLAUDE.md, PROJECT_STATE.md's resume note, the handoff at the end of builds/build-c2-log.md, builds/c2-decisions-in-force.md and builds/plan-friday-and-230-week-2026-12.md. Use this session's own scratch folder. Live is v77 (main, close-out at 15, option Q); rollback-v77, then rollback-v74. The strategy chat has its own clone: fetch before every push, and leave strategy/ alone.

First: record my answers to last night's three questions, word for word in the log and in the decisions file (its check must pass):
1. Account fields: yes. Analysts may read equity, cash and buying power, and no other account field.
2. Cap refusals counted per minute, with no names: accepted.
3. Coded end date for the 2:30 week: no. The procedural guard in Part B stands. The thin second session on the half day, Dec 24, is intended.

Then, before 10:25 AM CT: set today's three waits from the handoff (the 10:30 and 12:30 pauses, and the end of day).

Reviews (10:30, 12:30, end of day), using the briefs as merged last night:
- Report option Q's cases separately: each trigger, what Q did, and its timing. If Q never triggers, say so.
- For every close-out, report time to last sale (the speed measure) and time to confirmed flat.
- Before the open, equity was 15294.08 against a day start of 15321.70 with no positions. Explain the difference from activity types and amounts only (never descriptions or other account fields).

Evening, after the 3:05 PM summary and before 8:00 AM Friday: deploy Friday's release exactly as in Part A of the plan (steps 1 to 8). That means the rollback check first, a merge without rebase, a clean --no-local copy, the off-hours checker, a worker_started row showing all six settings and no setting_invalid row, and the rollback-v78 marker (or the release's real number). If anything differs, roll back to rollback-v77 before 8:00 AM and tell me. Set Friday's three waits only if this session will still be open Friday morning; otherwise put them at the top of the handoff.

Reviews: up to 3 rounds per group, stopping at a pass. No change to money code beyond what's asked. No deploys during market hours.

When you stop: log, update the handoff and PROJECT_STATE.md, push (fetch first), disk hygiene, stop every process except any waits, then send "safe to restart". Subagents get the folder rule word for word.
```

**Builder's notes (not Michael's words):** "Last night's three questions" were asked in the builder's closing reply of Wednesday night, not saved in this log; his answers stand on their own. Answer 1 widens the briefs' field-only rule (entry 207 item 4: "read only the fields needed") to name the three account fields an analyst may read; answer 2 accepts the briefs' wording (refusals as per-minute counts, names "not recorded"); answer 3 settles Part B's proposal 3 of `builds/plan-friday-and-230-week-2026-12.md` (no coded end date; guards 1 and 2 stand) and confirms the half day's short second session (10:30 close-out, entries until 11:00, close-out at 11:30). The briefs are not edited this morning: answer 1 is given to each analyst in its instructions until a reviewed brief change carries it.

## (copy from archive 29) Session start: the answers recorded, the waits, the morning's equity difference measured (written 7:40 AM CT Thursday 2026-12-17, by `date` 07:39)

Research input for a human decision, never an instruction to act. Paper trading only.

- **Michael's three answers** saved above and as entry 210 of `builds/c2-decisions-in-force.md` (with his review and evening-deploy instructions as a second block); `check-decisions-in-force.mjs` PASS; pushed as `f83de13` (the push scan's "SECRET SCAN (push): clean").
- **The three waits** (the handoff's commands, unchanged), `phase-wait.mjs` copied into the session's scratch folder, each its own background command, no trailing `&`, started about 7:37 AM CT: `thu-midday` **process id 84852**, `thu-midday2` **84856**, `thu-eod` **84859**, all running (M, `ps`).
- **The morning's equity difference (Michael's item), measured, activity types and amounts only** (scratch scripts `activities-types.mjs` and `fills-and-history.mjs`, which print only the account's equity, cash and buying power, activity types and sub-types, dates, amounts and fill side, quantity, price and time): equity, cash and buying power 15294.08, no positions. The gap of 27.62 is **Wednesday 2026-12-16's trading result:** its 597 fills (294 buys, 303 sells, the last at 20:30:05Z, the 2:30 trial close-out) net **-26.92** in cash, and Wednesday's fees **-0.70** (FEE/REG -0.69, FEE/CAT -0.01): -26.92 - 0.70 = -27.62 = 15294.08 - 15321.70. Alpaca's daily equity history agrees (15321.70, then 15294.08). **Why the day start still showed Tuesday's close:** Thursday's day row was created at Wednesday's 3:10 PM evening post (`ensureDay` in `stacks/cyrus/src/morning.ts`), when Alpaca's previous-close equity was still Tuesday's 15321.70 (the stored day start of Wednesday 2026-12-16 is the same figure); arming at 8:25 AM CT (`armDay`) re-reads it and replaces the day start. Thursday is not armed yet at 7:39 (the stored `armed` phase is empty). A one-time read at 8:26:30 AM CT (background, bounded) checks the stored day start after arming. No account field other than equity, cash and buying power was read; no description was printed.
- **Slips of the builder's (counted):** (1) the session's first commands used `cd ... &&` chains and compound one-liners (`git -C ...; ...`), against Michael's command-style rules of 2026-12-03; plain calls since. (2) One `grep -o` on `stacks/cyrus/.env.local` listed its key names (names only, no value printed), where the rule says to read the key file only through a Node reader; not repeated. (3) One `Read` of a harness output file under the home folder was refused by the guard (rule a) before anything was read; the log was read in place instead.
- **Guard refusals:** 2. (a) the Read above, rule a, about 7:37 AM; (b) a `Write` to the scratch folder's parent (the path missing its last folder), rule f, between 7:37 and 7:39 AM (by the `date` calls around it): rewritten to the right scratch path, not worked around.
- Free space 73 GB (M, `df`).

## Split 29 of this log and split 23 of PROJECT_STATE.md (written 7:44 AM CT Thursday 2026-12-17, by `date` 07:43)

Research input for a human decision, never an instruction to act. Paper trading only.

- **Why now:** the standing archiving rules (at every session restart); split 28 was made at the stop before Wednesday night's restart, and that night's session (10:39 PM) stopped without one, so this restart is the first since.
- **The log:** archive 29 holds the whole log at `4267bb3` (216 lines, 12 headings indexed); this log keeps copies of the 11:07 PM handoff, this morning's instructions and answers, and the session start (made by the scratch script `make-split29.mjs`). Proof `builds/session-tools/check-split29.mjs 4267bb3`: ALL CHECKS PASSED (written apart from the maker; a copy of split 28's proof with the numbers changed).
- **PROJECT_STATE.md:** the resume note of 10:21 PM Wednesday moved to `PROJECT_STATE-archive-23.md`, a pointer in its place. Proof `builds/session-tools/check-ps-split23.mjs 4267bb3`: ALL CHECKS PASSED.
- **The decisions file:** entries 208, 209 and 210 relabelled from "live log" to "archive 29"; `check-decisions-in-force.mjs` PASS.
- **CLAUDE.md** names archive 29 and the live log's start at split 29 (thirty files).

## Thursday 2026-12-17 10:30 review (analyst thu-1030, read only), saved in full (written 10:37 AM CT Thursday 2026-12-17, by `date` 10:36)

The wait `thu-midday` fired at 16:30:30.509Z (day phase `midday` 16:30:08.790Z, `middayFlat` yes); the analyst started about 10:31 AM CT with Michael's folder rules word for word, `builds/session-tools/common-rules.txt`, the mid-day brief and `analyst-items-2026-12-17.txt` (his three review items and his answer on account fields). Research input for a human decision, never an instruction to act. Paper trading only.

**Builder's notes (not the analyst's words):**
- The text below the notes is the analyst's own saved file (`thu-1030/report.md` in the session's scratch folder), byte for byte.
- **Option Q triggered for the first time live:** KMX, a capped entry 2 of 4 filled; Alpaca cancelled its exits at 08:46:24.636 and the exit pair was accepted 1.47 s later (Alpaca's cancel to the pair accepted), against 5.33 to 7.63 s before Q (proposal section 1) and the proposal's guess of 2.7 to 4.3 s. One case only, so a first measure, not a settled figure.
- **The 10:30 close-out:** 24 positions, every move sold whole, no market sale, no leftover; time to last sale 6.885 s, time to confirmed flat 8.746 s (two clocks each, the gap not measured); worst time without a stop AG 2.12 s.
- **The day start:** the stored 15294.08 after arming confirms the morning's explanation (the builder's own read of 8:27 AM agrees: armed 14:25:04Z, day start 15321.70 to 15294.08).
- **The builder's guard refusal 3** (rule d, about 8:27 AM): a `cat` of the day-start check's background output file was refused ("folder-guard: refused by rule d (claude temporary folders: only this project's; task outputs only this session's own, never from a subagent)"); not worked around: the read was run again in the foreground.
- Not read by the analyst: Fly's metrics and Discord (marked in its report).

Thursday 2026-12-17, 10:30 mid-day review (analyst thu-1030), v77 (`3b3884c`), normal day, normal list, close-out setting 15. Read only. Paper trading only. Research input for a human decision, never an instruction to act.

Started by `date` at 10:30:45 CST. Sources: the run log (`events`, 08:00 to 11:00 CT), `trading_days`, `orders` and `refusals` (Supabase, begin read only); Alpaca's order list through the kept script `builds/session-tools/alpaca-orders.mjs` (06:00Z to 16:40Z, flat: 486 rows, 108 buys, 14 requests, `complete: true`); Alpaca fills (FILL activities: type, side, symbol, quantity, price, time only, joined in memory to the order list's client ids) and the account's equity, cash and buying power only. Times are CT.

## Pass rule verdict: HOLDS

- Highest accepted orders a minute: **17** (08:40 calendar minute; also the busiest 60 s, from 08:40:01.2). All 108 stored entries are in Alpaca's list (0 refused by Alpaca). `peakTradesPerMinute` 17.
- Rate-limit errors: **0** (`rateLimitAnswers` 0 in every `governor_stats` row 08:30 to 10:30:44; no 429 in the run log).
- Remaining against the reserve of 80: lowest `reserveThisMinute.lowestRemaining` **180** (08:30:04 and again in the 10:30 close-out minute). Governor holds (`refusedByGovernor`) 0. No dip toward the reserve.
- No safety sale delayed: no `sale_blocked`, `sell_refused`, `sell_failed`, `late_notice`, `unprotected_position`, lost-exit fast sale or stuck sale. The one safety step (KMX, option Q, below) was done in 1.47 s.
- Mid-day close-out flat by about 10:35: **yes, flat at 10:30:08.746** (`liquidation_result` `flat: true`); day phase `midday` 16:30:08.790Z, `middayFlat: yes`.

## Option Q (reported apart)

**Q triggered once: KMX (`cyrus-20261217-KMX-6`), piece "exit pair", route "fresh stop or exit pair".** No `q_walk_skipped`, no `q_start_failed`, no hand-back row. No `q_start` row falls at or after 2:45 PM (none expected in this window).

- Trigger: a capped entry for 4 shares bought 2 (08:46:20.588, Alpaca's fill) and its 5 second cancel was sent; Alpaca cancelled the rest at 08:46:24.634 and cancelled both exits at 08:46:24.636 (`alpacaAt`, Alpaca's clock; stop leg gone 24.6356).
- The live update arrived 08:46:24.672 (36 ms after Alpaca's time; two clocks, gap not measured). Q started 25 ms later; its lookup took 152 ms (decided 24.849, `capped_partial_final` "started by the live cancel update"). The try's own sale step started 24.978, asked the gate 25.861 (about 0.88 s in the try's own reads), sent the pair 26.021, Alpaca accepted it 26.110 (`exit pair placed`, 2 shares, stop 51.86, take-profit 62.86; `fresh_stop` `confirmedBy: answer`, 249 ms). `msToEnd` 1,496.
- **Time without a stop, Q's measure (Alpaca's cancel of the exits to the pair accepted): 1.47 s.** Section 1 of `builds/c2-proposal-option-q-2026-12-15.md` gives before Q: RXO-2 7.13 s, DNTH-12 7.63 s, ORA-4 5.33 s, SLS-7 5.85 s raw; the proposal's guess for Q1 was about 2.7 to 4.3 s. Raw, from the first piece bought (its bracket legs were held, not live, while the entry was still working) to the pair accepted: 5.52 s.
- A `liquidation_result` for KMX at 08:46:26.204 (`flat: false`, `sold: 0`, `remaining: ["KMX"]`) is the pair route's own row: a pair was placed, nothing was to be sold. Not a failed sale.
- Left to the order sync: none. The KMX pair later sold at the 10:30 move (2 shares at 58.03).
- Why the other partial capped entries did not trigger Q: FRVO-1, AG-1 and CYTK-4 (`capped_partial_at_limit`, cancel answered) and LEN-1 (`capped_partial_crossed`) each filled whole as the cancel landed (Alpaca shows them filled 14/14, 22/22, 5/5, 3/3), so their brackets stayed; Q is only for an entry whose exits Alpaca cancelled.
- For context: 41 capped entries were cancelled at 5 s with no fill (`capped_entry`: 47 filled at once, 15 within the limit, 4 partial at the limit, 42 expired (KMX-6 among them, with its 2 shares), 1 crossed).

## The 10:30 close-out: the five lines

1. **Time without a stop:** 24 positions. 13 sold in one piece (0 s: the moved take-profit kept its stop until it filled). 11 filled in pieces (Alpaca cancelled the stop at the first piece): AG 2.12 s (worst), TRMB 2.02, STM 2.00, XENE 1.99, ALKS 1.74, HSBC 1.63, LYB 1.61, CRTO 1.33, LEN 1.09, TTC 0.73, ORKA 0.55. **Worst AG 2.12 s; median 0 s; total 16.80 s.** (Against the 5.36 s worst of 2026-12-02 at 10:30, line 1 only.) Times are first to last piece on Alpaca's clock.
2. **Leftovers:** none. Every move sold its whole position; `fallback` false and `fallbackSoldQty` 0 on all 24 rows.
3. **Market sales below the stop:** none (no market sale at all in the close-out; every fill at or above its limit and above its stop).
4. **Time to last sale: 6.885 s** (due 10:30:00.000 to TRMB's last piece at 10:30:06.885). Due time on the worker's clock, fill on Alpaca's; the gap between them is not measured.
5. **Time to confirmed flat: 8.746 s** (to the `liquidation_result` with `flat: true`, stored `at` 10:30:08.746, the database's clock; gap to the worker's clock not measured). The `closeout_result` (`flat: true`) is stored at 08.749.

No row of the gate (`sell_refused`, `sell_failed`) or of the close-out fix to name.

### The rest of the close-out

- Timing: due 00.000; `triggeredBy` "timer", triggered 00.001; started 00.065; sale's turn 00.167; move phase 00.540; first replace sent 00.844; last sent 03.771 (`move_phase_sends`: 24 requests, span 2,927 ms, `maxInFlight` 4, `stoppedBy` null). No cancel of everything was needed (`cancelsSentAt` empty): every move filled. Reads after the moves: positions 06.839, open orders 07.013 (1,519 ms). Against Friday 2026-12-04 at 10:30: 14 replaces one at a time in 2.99 s; today 24 in 2.93 s, 4 at once.
- Positions at the pause: 24. All 24 moved, all accepted, all filled within the wait, 0 fallbacks, 0 refused (`move_replace_refused` 0, no Alpaca refusal text), 0 skips (`move_phase_skips` 0), `move_wait_cap_reached` 0, `move_phase_no_room` 0. R1: no `r1_switch` row, no `r1_*` rows (off).
- `floorWhy`: fresh_bid 10, stale_quote 12, under_floor 1 (CYTK), trade 1 (RKLB), no_quote 0. No fresh_bid row had its bid less 1 cent at or above its old limit. Each fresh_bid fill was at or above its bid less 1 cent (ACN 216.72 vs 216.59; CGNX 48.59 vs 48.17; LEN 67.35 vs 67.15; the others 1 to 3 cents above).
- Time to fill (`timeToFillMs`, two clocks): lowest 502 (FRVO), median 1,774, highest 4,044 (AG). `stopCancelledByAlpaca` true on all 24; `liveUpdates` true on all 24.
- Fills against limits: all at or above; together 49.95 dollars above the limits. Several quotes were stale or below the stop (CYTK bid 43.86 against stop 50.26, filled 50.71; PLD bid 121.30, filled 127.88; ORKA 101.66, filled 118.50; TTC 88.73, filled 93.77; TRMB 54.70, filled 56.78); P-all priced them at the floor regardless, as designed.
- Per-move table (sent CT, symbol, shares, old take-profit, limit, stop, bid, quote age ms, accepted, stop cancelled by Alpaca, time to fill ms, fallback, pieces, average fill):

| Sent | Sym | Sh | Old TP | Limit | Stop | Bid | Q age | Acc | Stop canc. | TTF | Fallback | Pieces | Fill |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 00.844 | ACN | 1 | 256.91 | 215.46 | 215.44 | 216.60 | 462 | yes | yes | 1093 | no | 1 | 216.72 |
| 00.845 | AG | 22 | 13.12 | 10.90 | 10.88 | 10.95 | 281 | yes | yes | 4044 | no | 4 | 10.95 |
| 00.846 | ALKS | 3 | 81.29 | 67.86 | 67.84 | 68.43 | 2578 | yes | yes | 2976 | no | 3 | 68.44 |
| 00.846 | AXSM | 1 | 168.95 | 139.40 | 139.38 | 139.97 | 51926 | yes | yes | 1666 | no | 1 | 139.99 |
| 01.284 | CBRS | 1 | 166.19 | 137.89 | 137.87 | 138.52 | 31840 | yes | yes | 1774 | no | 1 | 138.85 |
| 01.320 | CGNX | 5 | 58.25 | 48.07 | 48.05 | 48.18 | 937 | yes | yes | 1186 | no | 1 | 48.59 |
| 01.343 | CRTO | 9 | 31.91 | 26.34 | 26.32 | 26.51 | 35385 | yes | yes | 1908 | no | 2 | 26.51 |
| 01.510 | CYTK | 4 | 60.92 | 50.28 | 50.26 | 43.86 | 1843 | yes | yes | 1007 | no | 1 | 50.71 |
| 01.517 | FRVO | 13 | 21.72 | 17.94 | 17.92 | 18.21 | 1576 | yes | yes | 502 | no | 1 | 18.22 |
| 01.637 | HSBC | 3 | 89.28 | 74.88 | 74.86 | 75.45 | 242 | yes | yes | 2936 | no | 3 | 75.45 |
| 01.726 | KMX | 2 | 62.86 | 51.88 | 51.86 | 57.35 | 19599 | yes | yes | 1783 | no | 1 | 58.03 |
| 01.804 | KOD | 1 | 163.54 | 134.94 | 134.92 | 135.54 | 22407 | yes | yes | 1525 | no | 1 | 135.64 |
| 02.094 | LEN | 3 | 79.90 | 66.70 | 66.68 | 67.16 | 2108 | yes | yes | 2083 | no | 2 | 67.35 |
| 02.284 | LYB | 5 | 54.56 | 45.96 | 45.94 | 46.29 | 233 | yes | yes | 2316 | no | 3 | 46.31 |
| 02.347 | MKTX | 1 | 200.33 | 165.30 | 165.28 | 166.93 | 6946 | yes | yes | 701 | no | 1 | 166.93 |
| 02.383 | O | 4 | 69.60 | 57.76 | 57.74 | 58.23 | 366 | yes | yes | 1565 | no | 1 | 58.24 |
| 02.504 | ORKA | 2 | 141.88 | 117.96 | 117.94 | 101.66 | 26679 | yes | yes | 2243 | no | 2 | 118.50 |
| 02.629 | PLD | 1 | 152.00 | 127.28 | 127.26 | 121.30 | 4660 | yes | yes | 1325 | no | 1 | 127.88 |
| 02.834 | RKLB | 4 | 66.88 | 56.17 | 56.15 | 55.00 | 602 | yes | yes | 1473 | no | 1 | 56.61 |
| 03.242 | SBAC | 1 | 218.78 | 182.21 | 182.19 | 183.93 | 78615 | yes | yes | 741 | no | 1 | 183.94 |
| 03.342 | STM | 5 | 55.00 | 45.39 | 45.37 | 45.98 | 54 | yes | yes | 3331 | no | 3 | 46.00 |
| 03.617 | TRMB | 4 | 66.83 | 56.46 | 56.44 | 54.70 | 4276 | yes | yes | 3268 | no | 3 | 56.78 |
| 03.692 | TTC | 2 | 111.58 | 92.92 | 92.90 | 88.73 | 41009 | yes | yes | 1747 | no | 2 | 93.77 |
| 03.771 | XENE | 4 | 64.96 | 54.26 | 54.24 | 54.67 | 10737 | yes | yes | 2834 | no | 3 | 54.67 |

- Queue waits (Nov 18 ruling): none; no market sale was queued (every position sold by its move).
- Looks: `checks.rounds` 1, no looks or polls stored (no wait for shares to come free was needed). Shares after the close-out ended flat: none found (no later sell fill or sale of these symbols in Alpaca's records to 10:40; no `not_flat` row).
- First try's requests: the `governor_stats` row at 10:30:44 shows `requestsLastMinute` 122 (of Alpaca's 200), `sent.first` 29, `routine` 87, `raise` 6, `clock` 5; lowest remaining 180. Rate-limit answers 0.
- `trail_stop_cancelled_at_partial_take_profit` 11 rows (CRTO, ALKS, AG, HSBC, LYB, LEN, ORKA, XENE, STM, TTC, TRMB): Alpaca cancelled the trailed stop 2 ms after each move's first piece; these are the 11 pieced positions of line 1. `hidden_stop_end_seen` 15 rows, all with `ownSaleRunning: true`. `stop_raise_ended` for 23 positions says "close-out move filled", worst `withoutStopMs` 2,117 (AG), matching line 1.
- Entries after the pause: none (last entry 10:20:37.7). 20 `paused for the mid-day cycle` refusals from 10:30:01.1 to 10:31:27.7. The cap left unchanged; no Discord-side alert checked (Discord not read, below).

## Section 1: the morning, 8:30 to 10:30

- Entries: first 08:40:01.165 (open plus 10 minutes, as set), last 10:20:37.7. 108 stored, 108 at Alpaca, 67 filled, 41 cancelled at 5 s with no fill. Per minute: 08:40 17, 08:41 6, 08:42 5, 08:43 3, 08:44 3, 08:45 6, 08:46 3, 08:48 4, 08:49 3; every later minute 0 to 4 (09:42 4).
- Requests a minute (`requestsLastMinute`): 15 to 26 before the first entry; 91 at 08:41:28 (highest while entering); 96 to 103 just before the pause (stop raises and routine reads); 122 in the close-out minute.
- Decision to acceptance (`accept_ms`): lowest 96, median 236, 90th percentile 429, highest 1,337 ms.
- Refusals (rows): "first minutes of the session" 271 (08:30 to 08:39), "already holding this symbol" 105 rows (one a minute with symbol `(many)`, about 13 to 42 a minute), "paused for the mid-day cycle" 20. None for the governor, the cap or the list.
- Largest filled entry cost 248.95 dollars (limit 250). Approved limits: largest position 250, loss stop 500, 100 trades a minute, cap 1.
- Shared budget: `mostBudgetedInMinute` at most 2, `mostCappedIn5s` at most 1, overdrafts 0.
- Verdict: holds (no criterion failed).

## Section 2: safety work in the morning

- KMX via option Q, above (1.47 s from Alpaca's cancel to the pair accepted; 5.52 s raw from its first piece).
- The other partial capped entries: FRVO-1 pieces 08:40:25.398 and 26.104; AG-1 08:40:30.901 to 32.245; CYTK-4 08:45:42.962 to 44.931; LEN-1 08:40:41.131 to 42.453. Each completed, so its bracket went live at the last piece; the shares of the earlier pieces waited 0.7 to 2.0 s for live exits (Alpaca holds the legs until the entry completes).
- ALKS `bare_remainder` at 08:45:28.114 (3 shares, `foundBy` listing, `listAgeMs` 7, `stopCancelledAt` 14:45:26.3307Z): this was the trail's own replace of ALKS-1's stop (old 67.35 to new 68.02, sent 08:45:26.099, answered 26.391, "in force"). The new stop was live about 60 ms after the old one's cancel; no sale or fresh stop followed and none was needed. Read as a known look of the replace, not a gap.
- Trail: 137 `stop_raise` rows (136 in force, 1 refused). The refused one: LYB at 09:00:15.7, "unclear: The operation was aborted due to timeout", then "the old stop is still held" (settled by a lookup; the old stop 45.02 stayed). 11 `stop_raise_dropped` ("the price or the position changed meanwhile"). 43 positions ended by their stop (71 stop sell fills), 23 by the close-out move; no market sell in the morning.
- No `late_notice`, `unprotected_position`, `sale_blocked`, `remainder_recount`, `held_exits_of_cancelled_entry`, `sale_recheck`, `fresh_stop_unclear`, `exit_pair_refused` or lost-exit fast sale. No position without exits for more than 10 s found.
- Total time without a stop (separate line): the morning's worst outside the close-out is KMX, 1.47 s by Q's measure (5.52 s raw from its first piece); in the close-out, AG 2.12 s.
- Alerts that mentioned Michael: not read (Discord not read, below).

## Section 3: see "The 10:30 close-out" above.

## Section 4: the pause

No deploy, no restart (no `worker_started` row today). Trading paused at 10:30; no entry after it. Resume by `go` or the 10:30 rescreen as designed: `rescreen_done` 10:30:21.9 (25 names, 16 in, 16 out).

## Section 5: loss stop, shadow book, day start equity

- **Stored `day_start_equity` for 2026-12-17 after arming (armed 08:25:04): 15294.08.** It matches 15294.08, not another figure. (The row was created at Wednesday's 3:10 PM post; its `updated_at` is 10:30:21, so the column's own write time is not separately visible.)
- Alpaca now (flat): equity 15310.73, cash 15310.73, buying power 15310.73. Today's fills net +16.65 in cash (231 fills), equal to 15310.73 less 15294.08. Today's fees, if any, were not in the FILL read.
- Loss stop (500 dollars): never near; the morning was up. Lowest intraday equity is not a stored figure. Shadow book (`lossStopShadow`): largest gap 2.64 dollars (09:03), highest equity estimate 15322.56.

## Section 6: the Fly machine

Fly's Prometheus was not read this review (not done; can be added). From the worker's own rows (117 per-minute rows): process CPU at most 3.5 percent, machine busy at most 3.7, steal at most 0.2 percent, memory available at least 288.9 MB; event-loop delay worst 159.4 ms (08:45:43.8); entry decisions median 74 to 127 ms per 10-minute sample, worst 841 ms (09:15:30), queue wait worst 717 ms. One long-window row (08:30:04, the overnight gap, event-loop max 211.5 ms).

## Section 7: Discord volume

Not read this review.

## Section 8: shadow watch (records only)

- `shadow_watch_set` 08:16:07 (300 names, floor 100 million, max price 250). `shadow_warmup` 08:55:03 (25 names, 24 reached, median 46 s). `shadow_list` open window 08:45:04 (both presets listed 30) and `pause1` 10:29:34 (aggressive 30, conservative 1). No `shadow_error`.
- `shadow_open_compare` 08:45:06: found 300 of 300 (`none` and `unknown` empty), differ 139, median absolute difference 0 percent, largest 1.752 percent; aggressive: day bar 128 qualified, first trade 133, list would add WMT and drop VZ; conservative: 52 and 52, list would add PLD and ALAB and drop KMB and STT. Cost 3 requests, 1,578 ms, lowest remaining 197. Which price to use is Michael's open decision; no recommendation.

## Stall rows, settings in force

- `alpaca_stall` 0 and `alpaca_stall_ridden` 0 in the window.
- `sync_slow` 63 rows: median 3.24 s, slowest 12.16 s at 09:00:17.9 (order list and positions 7.17 s, older lookups 4.99 s); 54 led by older lookups, 9 by the list read. `sync_lookups`: 402 rows, 2,555 lookups (all older, none missing), median 83 ms, 90th percentile 308, highest 2,711; retried 0, unknown 0, none cut.
- `worker_started` in force: 2026-12-16 21:09:53Z, `closeoutMinutesBeforeClose` 15, `liveListTime` off, `maxOpenPositions` off, `shadowWatch` on, first entry 10 minutes, pauses 10:30 and 12:30. No `setting_invalid` row.

## Section 9: anything not as designed

Nothing failed. Worth noting: the 12.16 s order sync at 09:00 (Alpaca's reads slow at the half hour; no safety step was waiting on it); the LYB trail raise that timed out (old stop kept, safe); stale or off quotes on 12 of 24 moves, all of which still filled above their limits at the floor price.

Recommended next steps (for Michael to decide): none required by this morning. Q's first live case (1.47 s) is worth watching across more cases before reading it as typical.

## My own slips and guard refusals

- Guard refusals: none.
- Slips: none known. No account field beyond equity, cash and buying power was read or printed; no activity description or activity id was printed or written (the order id was used only in memory to join fills to client ids). I read only the brief sections relevant to a normal day (the top section, the pass rule and close-out sections, and items 1 to 9); the later dated sections were scanned by heading only. Fly's Prometheus metrics and Discord were not read (sections 6 and 7 marked as such).
- Processes: every command I started ran in the foreground under the time-limit script, except one background run of `alpaca-orders.mjs`, which finished (exit 0). Nothing I started is still running.

## Thursday 2026-12-17 12:30 review (analyst thu-1230, read only), saved in full (written 12:36 PM CT Thursday 2026-12-17, by `date` 12:35)

The wait `thu-midday2` fired at 18:30:30.281Z (day phase `midday2` 18:30:08.244Z, `midday2Flat` yes); the analyst started about 12:31 PM CT with Michael's folder rules word for word, `builds/session-tools/common-rules.txt`, the mid-day brief, `analyst-items-2026-12-17.txt` and the 10:30 figures. Research input for a human decision, never an instruction to act. Paper trading only.

**Builder's notes (not the analyst's words):**
- The text below the notes is the analyst's own saved file (`thu-1230/report.md` in the session's scratch folder), byte for byte.
- **Option Q never triggered in this session** (no partly filled capped entry; 1 capped entry cancelled with no fill). The day's only case is still KMX at 8:46 (1.47 s).
- **The 12:30 close-out:** 24 positions, every move sold whole, no market sale; time to last sale 6.228 s (10:30: 6.885), time to confirmed flat 8.204 s (10:30: 8.746); worst time without a stop AXTI 2.21 s.
- **Equity** 15298.73 flat, the session -12.00, the day +4.65 against the day start 15294.08.
- The analyst's slip 2 (its `db.json` holds the `orders` table rows with Alpaca order ids, not account or activity fields) is noted; the file stays in the scratch folder and is deleted at the session's disk hygiene.

Thursday 2026-12-17, 12:30 mid-day review (analyst thu-1230), v77 (`3b3884c`), normal day, normal list, close-out setting 15. Second session: from the end of the 10:30 close-out (10:30:08.746) to the end of the 12:30 close-out (12:30:08.204). Read only. Paper trading only. Research input for a human decision, never an instruction to act.

Started by `date` at 12:30:46 CST; report written 12:33 CST. Sources: the run log (`events`, 10:30 to 12:45 CT: 970 rows), `trading_days`, `orders` and `refusals` (Supabase, begin read only); Alpaca's order list through the kept script `builds/session-tools/alpaca-orders.mjs` (16:30Z to 18:40Z, flat: 279 rows, 53 buys, 6 requests, `complete: true`); Alpaca fills (FILL activities for the day: type, side, symbol, quantity, price, time only; the order id used in memory only to join fills to the order list's client ids, never printed or written); the account's equity, cash and buying power only; the count of positions and open orders. Times are CT.

## Pass rule verdict: HOLDS

- Highest accepted orders a minute in the session: **16** (10:43 calendar minute, the burst right after `go`; also the busiest 60 s, from 10:43:14.602). 53 entries stored, all 53 at Alpaca (0 refused by Alpaca). The day's `peakTradesPerMinute` stays 17 (the morning).
- Rate-limit errors: **0** (`rateLimitAnswers` 0 in every `governor_stats` row of the session and of the 12:30 close-out minute; no 429 in the run log).
- Remaining against the reserve of 80: lowest `reserveThisMinute.lowestRemaining` **178**, in the 12:30 close-out minute (row 12:30:29); 180 in the 10:30 close-out minute (row 10:30:44); between them never below 184. Governor holds (`refusedByGovernor`) 0. No dip toward the reserve.
- No safety sale delayed: no `sale_blocked`, `sell_refused`, `sell_failed`, `late_notice`, `unprotected_position`, `bare_remainder`, fresh stop, lost-exit fast sale or stuck sale in the session. No warning or error row at all (every row in the window is level info).
- Second mid-day close-out flat by about 12:35: **yes, flat at 12:30:08.204** (`liquidation_result` `flat: true`); `midday2_closeout` 12:30:08.230 (`flat: true`, `remaining` 0); day phase `midday2` 18:30:08.244Z, `midday2Flat: yes`. Alpaca at about 12:32: 0 positions, 0 open orders.

## Option Q (reported apart)

**Q never triggered in this session.** No `q_start`, `q_walk_skipped`, `q_start_failed`, hand-back, `capped_partial_*` or `exit_pair` row from 10:30:08 to 12:45. None from 2:45 PM on is in this window (not reached).

- Why: no capped entry was partly filled with its exits cancelled. `capped_entry` in the session: 53 (49 filled at once, 3 filled within the limit, 1 expired with no fill). No partial at the limit and no crossed entry.
- For context: **1 capped entry was cancelled with no fill** (Alpaca: 52 buys filled, 1 cancelled with 0 filled).
- The day's only Q case remains KMX at 8:46 (1.47 s, in the 10:30 review).

## The 12:30 close-out: the five lines

1. **Time without a stop:** 24 positions. 13 sold in one piece (0 s: the moved take-profit kept its stop until it filled). 11 filled in pieces (Alpaca cancelled the stop at the first piece; `trail_stop_cancelled_at_partial_take_profit` 2 ms after each first piece): AXTI 2.21 s (worst), CARR 1.60, FRVO 1.58, TXG 1.36, AAOI 1.29, IREN 0.84, ECHO 0.83, NBIS 0.66, TEM 0.47, HSBC 0.25, GRAL 0.24. **Worst AXTI 2.21 s; median 0 s; total 11.34 s.** First to last piece on Alpaca's clock; `stop_raise_ended` `withoutStopMs` agrees (AXTI 2,205). Against 10:30: worst AG 2.12 s, median 0, total 16.80 s. (Against the 5.36 s worst of 2026-12-02 at 10:30, line 1 only.)
2. **Leftovers:** none. Every move sold its whole position (`fallback` false and `fallbackSoldQty` 0 on all 24 rows; Alpaca shows every moved order filled in full).
3. **Market sales below the stop:** none (no market sale at all; all 40 close-out fills were the moved limits, every fill at or above its limit and above its stop).
4. **Time to last sale: 6.228 s** (due 12:30:00.000 to TXG's last piece at 12:30:06.228). 10:30: 6.885 s, so 0.66 s faster. Due time on the worker's clock, fill on Alpaca's; the gap between the two clocks is not measured.
5. **Time to confirmed flat: 8.204 s** (to the `liquidation_result` with `flat: true`, stored `at` 12:30:08.204, the database's clock; the gap to the worker's clock is not measured). The `closeout_result` (`flat: true`) is stored at 08.205. 10:30: 8.746 s, so 0.54 s faster.

No row of the gate (`sell_refused`, `sell_failed`) or of the close-out fix to name.

### The rest of the close-out

- Timing: due 00.000; `triggeredBy` "timer", triggered 00.002; started 00.096; sale's turn 00.173; move phase 00.511; first replace sent 00.738; last sent 03.484 (`move_phase_sends`: 24 requests, span 2,746 ms, `maxInFlight` 4, `stoppedBy` null). No cancel of everything was needed (`cancelsSentAt` empty). Reads after the moves: clock 06.263, positions 06.334 (1,156 ms), open orders 07.490 (504 ms). Against 10:30: first replace 00.844, span 2,927 ms; against Friday 2026-12-04 at 10:30, 14 replaces one at a time in 2.99 s.
- Positions at the pause: 24. All 24 moved, all accepted, all filled within the wait, 0 fallbacks, 0 refused (`move_replace_refused` 0; no Alpaca refusal text), 0 skips (no `move_phase_skips`), no `move_wait_cap_reached`, no `move_phase_no_room`. R1: no `r1_*` rows (off; and never for the second mid-day close-out).
- `floorWhy`: stale_quote 14, fresh_bid 8, trade 2 (ACN, KOD), under_floor 0, no_quote 0. No fresh_bid row had its bid less 1 cent at or above its old limit. Each fresh_bid fill was at or above its bid less 1 cent (KMX 56.50 vs 56.26; the others 0 to 2 cents above). `priceFrom` "floor" and `limit` equal to `floor` on all 24.
- Time to fill (`timeToFillMs`, two clocks): lowest 752 (BE), median 1,382, highest 3,131 (AXTI). 10:30: 502, 1,774, 4,044. `stopCancelledByAlpaca` true on all 24; `liveUpdates` true on all 24.
- Fills against limits: all at or above; together 43.11 dollars above the limits. Stale or low quotes again (BE bid 202.31 against stop 211.92, filled 214.65; STLD 192.06, filled 202.24; KOD 124.64, filled 136.09; SCCO 131.10, filled 138.64; ECHO 94.80, filled 99.82; CBRS 135.00, filled 140.06); P-all priced them at the floor regardless, as designed.
- Per-move table (sent CT seconds after 12:30, symbol, shares, old take-profit, limit, stop, bid, quote age ms, floorWhy, accepted, stop cancelled by Alpaca, time to fill ms, fallback, backup sold, pieces, average fill):

| Sent | Sym | Sh | Old TP | Limit | Stop | Bid | Q age | floorWhy | Acc | Stop canc. | TTF | Fallback | Backup sold | Pieces | Fill |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 00.738 | ASTS | 9 | 30.68 | 25.54 | 25.52 | 25.73 | 680 | fresh_bid | yes | yes | 996 | no | 0 | 1 | 25.73 |
| 00.738 | ACN | 1 | 255.95 | 213.57 | 213.55 | 212.00 | 751 | trade | yes | yes | 1239 | no | 0 | 1 | 214.16 |
| 00.738 | AAOI | 6 | 43.48 | 36.35 | 36.33 | 36.71 | 3607 | stale_quote | yes | yes | 2056 | no | 0 | 2 | 36.70 |
| 00.739 | AXTI | 6 | 45.74 | 37.97 | 37.95 | 38.21 | 5726 | stale_quote | yes | yes | 3131 | no | 0 | 4 | 38.21 |
| 01.012 | BE | 1 | 255.45 | 211.94 | 211.92 | 202.31 | 5050 | stale_quote | yes | yes | 752 | no | 0 | 1 | 214.65 |
| 01.101 | CARR | 5 | 58.56 | 48.88 | 48.86 | 49.24 | 221 | fresh_bid | yes | yes | 2725 | no | 0 | 3 | 49.23 |
| 01.251 | CBRS | 1 | 165.84 | 138.40 | 138.38 | 135.00 | 3681 | stale_quote | yes | yes | 1163 | no | 0 | 1 | 140.06 |
| 01.312 | ECHO | 2 | 120.08 | 99.09 | 99.07 | 94.80 | 5453 | stale_quote | yes | yes | 2285 | no | 0 | 2 | 99.82 |
| 01.333 | FRVO | 14 | 20.92 | 18.23 | 18.21 | 18.40 | 3222 | stale_quote | yes | yes | 2546 | no | 0 | 3 | 18.41 |
| 01.649 | GRAL | 2 | 109.02 | 89.96 | 89.94 | 90.05 | 5119 | stale_quote | yes | yes | 1471 | no | 0 | 2 | 90.77 |
| 01.753 | HSBC | 3 | 90.78 | 74.91 | 74.89 | 75.78 | 1417 | fresh_bid | yes | yes | 1371 | no | 0 | 2 | 75.79 |
| 01.778 | IREN | 18 | 16.19 | 13.38 | 13.36 | 13.51 | 49 | fresh_bid | yes | yes | 1753 | no | 0 | 2 | 13.51 |
| 01.793 | KMX | 4 | 67.70 | 56.21 | 56.19 | 56.27 | 342 | fresh_bid | yes | yes | 1561 | no | 0 | 1 | 56.50 |
| 02.017 | KOD | 1 | 163.80 | 135.16 | 135.14 | 124.64 | 1129 | trade | yes | yes | 1300 | no | 0 | 1 | 136.09 |
| 02.102 | LEN | 3 | 81.42 | 67.72 | 67.70 | 68.21 | 173 | fresh_bid | yes | yes | 1328 | no | 0 | 1 | 68.21 |
| 02.168 | NBIS | 2 | 122.43 | 101.02 | 101.00 | 102.01 | 597 | fresh_bid | yes | yes | 2067 | no | 0 | 2 | 102.02 |
| 02.387 | ONTO | 1 | 229.91 | 193.53 | 193.51 | 195.06 | 20822 | stale_quote | yes | yes | 838 | no | 0 | 1 | 195.16 |
| 02.742 | SCCO | 1 | 165.83 | 137.71 | 137.69 | 131.10 | 11364 | stale_quote | yes | yes | 1431 | no | 0 | 1 | 138.64 |
| 02.846 | SSNC | 3 | 93.83 | 77.43 | 77.41 | 78.30 | 70883 | stale_quote | yes | yes | 1296 | no | 0 | 1 | 78.33 |
| 03.117 | STLD | 1 | 241.47 | 199.23 | 199.21 | 192.06 | 12691 | stale_quote | yes | yes | 1213 | no | 0 | 1 | 202.24 |
| 03.125 | SYM | 7 | 39.19 | 32.52 | 32.50 | 32.61 | 4217 | stale_quote | yes | yes | 1015 | no | 0 | 1 | 32.60 |
| 03.162 | TEM | 3 | 76.43 | 64.63 | 64.61 | 65.24 | 4182 | stale_quote | yes | yes | 1393 | no | 0 | 2 | 65.37 |
| 03.240 | TRMB | 4 | 67.02 | 55.78 | 55.76 | 56.30 | 601 | fresh_bid | yes | yes | 944 | no | 0 | 1 | 56.29 |
| 03.484 | TXG | 3 | 84.73 | 69.92 | 69.90 | 70.48 | 9462 | stale_quote | yes | yes | 2744 | no | 0 | 3 | 70.54 |

(The "Sent" column is `requestSentAtMs`, the moment each request left the lane; the `closeout_result` `steps.replaces[].at` are Alpaca's answers, 01.012 to 04.261.)

- Queue waits (Nov 18 ruling): none; no market sale was queued (every position sold by its move).
- Looks: `checks.rounds` 1, no looks or polls stored (no wait for shares to come free was needed).
- Shares after the close-out ended flat: none found (no order sent and no fill of any kind after 12:30:08.3 in Alpaca's records to 12:40; 0 positions and 0 open orders at about 12:32; no `not_flat` row).
- First try's requests: the `governor_stats` row at 12:30:29 shows `requestsLastMinute` 121 (of Alpaca's 200): `sent.first` 29, `routine` 89, `raise` 16, `clock` 6; lowest remaining 178. Rate-limit answers 0. (10:30: 122, lowest 180.)
- `hidden_stop_end_seen` 15 rows at 12:30, all `ownSaleRunning: true`. `stop_raise_ended` for all 24 positions says "close-out move filled".
- Entries after the pause: none (last entry 12:24:07.7). "paused for the second mid-day pause" refusals: 10 rows from 12:30:02.1 to 12:31:09.3 (2 of them before the close-out ended). The cap left unchanged (`maxOpenPositions` off). Discord-side alerts not checked (Discord not read, below).

## Section 1: the session, 10:30:08 to 12:30

- Trading resumed by `go` (`command` row, kind "go", 10:43:13.850); first entry 10:43:14.602, last 12:24:07.676. Before it, 296 "paused for the mid-day cycle" refusals (10:30:10.6 to 10:43:07.0).
- Entries: 53 stored, 53 at Alpaca, 52 filled, 1 cancelled at 5 s with no fill. Per minute: 10:43 16, 10:44 4, 10:45 2; every later minute 0 to 2.
- Requests a minute (`requestsLastMinute`): highest outside the close-out minutes 97 (row 12:19:14; 92 to 96 in other late rows, mostly stop raises and routine reads); 121 in the 12:30 close-out minute. Lowest remaining outside the close-out minutes 184.
- Decision to acceptance (`accept_ms`): lowest 96, median 205, 90th percentile 321, highest 980 ms.
- Refusals: "already holding this symbol" 2,262 (103 rows, one a minute with symbol `(many)`), "paused for the mid-day cycle" 296 (before `go`), "paused for the second mid-day pause" 2 before the close-out ended (10 in all to 12:31:09). None for the governor, the cap or the list.
- Largest filled entry cost 249.06 dollars (FRVO; limit 250).
- Shared budget: `mostBudgetedInMinute` 0, `mostCappedIn5s` 0, overdrafts 0.
- Verdict: holds (no criterion failed).

## Section 2: safety work in the session

- No Q case, no lost exits, no remainder, no fresh stop, no `late_notice`, `unprotected_position`, `sale_blocked`, `remainder_recount`, `held_exits_of_cancelled_entry`, `sale_recheck` or `bare_remainder`. No position without exits for more than 10 s found.
- Trail: 72 `stop_raise` rows, all "in force" (none refused or unclear). 6 `stop_raise_dropped` ("the price or the position changed meanwhile": TRMB, TEM, ASTS, FRVO 3). 28 positions ended by their stop (50 stop sell fills across 18 symbols), 24 by the 12:30 close-out move; no market sell in the session.
- Total time without a stop (separate line): outside the close-out, none found in the session; in the close-out, AXTI 2.21 s.
- Alerts that mentioned Michael: not read (Discord not read).

## Section 3: see "The 12:30 close-out" above.

## Section 4: the pause

No deploy, no restart (the latest `worker_started` row is 2026-12-16 21:09:53Z; none today). Resumed after 10:30 by `go` at 10:43:13.85. Paused at 12:30; no entry after it. `rescreen_done` 12:30:20.5 (25 names; in MRVL, CDNA; out BE, NBIS). The 10:30 rescreen (16 in, 16 out) is the 10:30 review's.

## Section 5: loss stop, shadow book, equity

- Alpaca now (flat): **equity 15298.73**, cash 15298.73, buying power 15298.73.
- **The session's change: minus 12.00 dollars** (15310.73 at 10:30 to 15298.73), equal to the session's fills net in cash (185 fills: 95 buy, 90 sell; -12.00).
- The day: plus 4.65 against the stored `day_start_equity` 15294.08 (the day's 416 fills net +4.65; no fee showed in the FILL read).
- Loss stop (500 dollars): never near. Lowest intraday equity is not a stored figure. Shadow book (`lossStopShadow`): largest gap in the session 2.30 dollars (11:22:04); the 12:29 rows show gaps 0.84 to 0.90.

## Section 6: the Fly machine

Fly's Prometheus was not read this review (not done; can be added). From the worker's own rows (116 per-minute rows in the session, no long-window row): process CPU at most 3.5 percent, machine busy at most 3.7, steal at most 0.2 percent, memory available at least 288.2 MB; event-loop delay worst 125.5 ms (row 10:30:44, the 10:30 close-out minute); entry decisions worst 980.8 ms (row 10:45:09, the post-`go` burst), queue wait worst 264.5 ms.

## Section 7: Discord volume

Not read this review.

## Section 8: shadow watch (records only)

- `shadow_list` window `pause2` at 12:29:34 (59 rounds, all ok, first 12:15:03.8, last 12:29:33.9, slowest round 570 ms): aggressive 35 qualified, 30 listed; conservative 1 qualified and listed (RIVN). No `shadow_error`. No `shadow_pause_refs` row in the window (the brief's after-open section, which asks for it, does not apply today: `liveListTime` off).
- The opening-price comparison is the end-of-day review's.

## Stall rows, settings in force

- No `alpaca_stall` or `alpaca_stall_ridden` row in the window.
- `sync_slow` 28 rows: median 3.03 s, slowest 11.25 s at 10:30:13.2 (right after the 10:30 close-out: older lookups 9.90 s, list 1.06 s); 25 led by older lookups, 3 by the list read. `sync_lookups`: 391 rows, 2,742 lookups (all older, none missing), median 78 ms, 90th percentile 179, highest 1,825; retried 0, unknown 0, none cut.
- `worker_started` in force: 2026-12-16 21:09:53Z, `closeoutMinutesBeforeClose` 15, `liveListTime` off, `maxOpenPositions` off, `shadowWatch` on, first entry 10 minutes, pauses 10:30 and 12:30. No `setting_invalid` row since 2026-12-16.

## Section 9: anything not as designed

Nothing failed. Worth noting: the 11.25 s order sync at 10:30:13 (Alpaca's lookups slow right after the 10:30 close-out; no safety step was waiting on it); 14 of 24 quotes stale at 12:30 (up from 12 at 10:30), several far below the stop, all of which still filled above their limits at the floor price.

Comparison, 12:30 against 10:30: 24 positions both times; every move sold whole both times; worst time without a stop 2.21 s (AXTI) against 2.12 s (AG); total 11.34 against 16.80 s; time to last sale 6.228 against 6.885 s; time to confirmed flat 8.204 against 8.746 s; requests in the close-out minute 121 against 122.

Recommended next steps (for Michael to decide): none required by this session. Q had no case to act on in this session.

## My own slips and guard refusals

- Guard refusals: none.
- Slips: one, not a field leak. My first `grep` of the brief's headings printed more than the tool shows, and the harness saved the whole output to a file under the home folder's `.claude/projects/...` tool-results; I did not open that file (the 10:30 review in the log gave me the structure instead). No account field beyond equity, cash and buying power was read or printed; no activity description or activity id was printed or written (Alpaca's order ids were used only in memory to join fills to client ids, and activity ids only in memory as the page token). I read only the brief sections relevant to a normal day (the top section, the pass rule and close-out sections, and items 1 to 9); the later dated sections were not read. Fly's Prometheus metrics and Discord were not read (sections 6 and 7 marked as such). The script reading the run log also wrote the `orders` rows (with their Alpaca order ids) to my scratch file `db.json`; those are order ids, not account or activity fields.
- Processes: every command ran in the foreground under the time-limit script, except one background run of `alpaca-orders.mjs` (also under the time-limit script), which finished (exit 0). Nothing I started is still running.

## Michael's request: can both exits fill and leave a short position (Thursday 2026-12-17, received about 1:04 PM CT by `date` 13:04), saved verbatim

In the session. His message, word for word:

```
Read-only check, no code changes, no deploy: can both exits of a bracket (or an exit pair) fill and leave a short position, and would the stack catch it?

Alpaca support confirmed (Dec 17): in very fast markets both exit orders of a bracket may fill before the cancel lands. My account doesn't use leverage, shorting or options.

1. Code (now): trace what the stack does if a position ever reads below zero shares: the order sync, the protection looks, the close-out (cancel-all, moves, market sales), status, the summary and alerts. Would it notice? Would it alert? Would anything buy to close? Would any path misbehave (for example, selling more)? Cite file and function.
2. History (now, from the database only): has any position, fill pair or summary ever shown a negative quantity, or both exits of one entry filled?
3. Alpaca (after the 3:05 PM summary, a handful of reads): you may read the account configuration fields about shorting and margin (for example shorting enabled, no-shorting, multiplier, account type), and no other account field. Never print an account number or ID. Say whether this account can hold a short position at all.

Report in plain words: can it happen on this account, would the stack catch it, and, if there's a gap, a proposed fix (proposal only, money code, group 1 if I approve it). This must not delay or change tonight's Friday deploy, and keeps the request budget: no Alpaca reads during the pauses or close-outs.
```

**Builder's notes (not Michael's words):** parts 1 and 2 start now (a read-only code trace by an analyst with the folder rule word for word; the database history by the builder, read only); part 3 waits until after the 3:05 PM summary and stays a handful of reads of the account configuration only. Nothing here touches tonight's deploy.
