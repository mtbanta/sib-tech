# The 2:30 close-out trial: plan for Thursday 2026-12-17 (written 2026-12-15, evening)

A plan only. Nothing is built or deployed on the night of 2026-12-15 (Michael's instruction: "Don't deploy it tonight."). Research input for a human decision, never an instruction to act. Paper trading only. M = measured (source named); G = guess (what would measure it named).

Michael's decision 3 of 2026-12-15 (evening), word for word: "Run the 2:30 close-out for one trading day this week as a trial (deploy-time setting), compared against the 2:45 days. Keep the reuse-fresh-reads option (L1) in the backlog." His instruction of that night: "plan it for one trading day this week (I suggest Thursday 2026-12-17). Say exactly what changes (the close-out time, the last-entry time if it moves, the reviews' comparison against the 2:45 days), how it's switched on the evening before and back the evening after, and the review group."

## 1. The day

- **Thursday 2026-12-17**, as Michael suggests. Alpaca's calendar shows it as a full day, 9:30 AM to 4:00 PM New York (8:30 AM to 3:00 PM Central) (M: `/v2/calendar` read on 2026-12-15 between 4:23 and 4:31 PM CT, by `date`; Wednesday 12-16 and Friday 12-18 are full days too).
- A full day matters: on a half day the setting of 30 would put the close-out at 11:30 AM.

## 2. Exactly what changes

**One line, nothing else:** `CLOSEOUT_MINUTES_BEFORE_CLOSE = "15"` becomes `"30"` in the `[env]` section of `stacks/cyrus/fly.toml`, with its comment saying it is the one-day trial. No code changes. 30 is inside the allowed 5 to 30 (`src/config.ts`, `MAX_CLOSEOUT_MINUTES_BEFORE_CLOSE`) (M).

**What moves to 2:30 PM Central with it** (the daily review brief's paragraph "The close-out time is a setting", checked against the code):
- the regular close-out's start (2:30:00) and its retries;
- the emergency close-out (database down);
- the missing-exit check and the fast sale standing aside for the close-out;
- the mid-day, afternoon and carried close-outs handing over to it;
- the loss stop's retry going quiet (one minute before the close-out: 2:29 PM);
- the close-out time shown in the `load afternoon` reply and the `status` line.

**What does not move:**
- **The last entry stays 2:00 PM Central.** It is timed from the market close, not from the close-out (M: same paragraph; on 2026-11-23, the last 2:30 trial, entries stopped at 2:00 PM either way, archive 1, "Monday 2026-11-23 end-of-day review"). So the trial costs no entries. It only removes 15 minutes in which open brackets can still reach their own take-profit or stop.
- The retries never refused from 2:58 PM, the first try's wait for its own sales (until 2:58), the 20-second retries in the last minute, and the 3:05 PM daily summary.
- The limits (Michael approves them each evening as usual), the mid-day pauses (10:30 and 12:30), and every other setting.

## 3. Switching it on (Wednesday 2026-12-16, evening) and back (Thursday 2026-12-17, evening)

**Releases.** Let R be whatever is live on Wednesday after the close (v73, or tonight's records release if it passes group 2 and is deployed before 8:00 AM Wednesday).
- **The trial commit T:** R plus the one `fly.toml` line, on its own branch (`closeout-230-trial-2026-12-17`), reviewed, pushed by name, and **never merged into `main`**. If T were merged, `main`'s `fly.toml` would stay at 30 and every later release built from `main` would close out at 2:30: the 2026-11-24 slip built in. T is deployed from a clean clone of its own branch (the checker needs only the reviewed commit and a clean checkout), and a marker branch `rollback-trial-230` is pushed for it. After the trial the branch stays on GitHub, labelled "trial only, never merge".
- **The way back:** R itself, deployed again (no new commit needed). If anything else is merged to `main` on Thursday, the switch-back still deploys R, not `main`, so the trial day is the only difference.

**On, Wednesday 2026-12-16 after the close:**
1. After the 3:05 PM summary (day phase `summary` set), check that `rollback-<R>` is on GitHub at R's hash.
2. Push T (fetch first), then deploy it through `stacks/cyrus/tools/offhours-deploy.mjs` from a clean clone of T, after a full suite; log the tool's blob hash.
3. Check the stored `worker_started` row: `closeoutMinutesBeforeClose: 30`, `deploy: true`. Michael is told in the session.
4. Deadline: before 8:00 AM Thursday (the checker refuses from 8:00 AM until the open). If it is not deployed by then, Thursday runs at 2:45 and the trial moves to another day.

**Back, Thursday 2026-12-17 after the close:**
1. After the 3:05 PM summary, deploy R through `offhours-deploy.mjs` from a clean clone of R (the rollback route, which goes through the same reviewed checker), after a full suite.
2. Check the stored `worker_started` row: `closeoutMinutesBeforeClose: 15`.
3. **The guard against a second 2:30 day.** On 2026-11-24 the 2:30 setting stayed live a second day by mistake, because no switch-back deploy ran (archive 1, "Tuesday 2026-11-24 end-of-day review"). So:
   - Thursday's end-of-day review states the setting of the latest stored `worker_started` row;
   - the handoff for Friday names the switch-back as open until that row shows 15;
   - if it has not been deployed by 8:00 AM Friday, Friday also runs at 2:30, and Michael is told at once (no market-hours deploy unless he gives his written yes under one of the two exceptions).

## 4. The review group

- **Recommended: group 1, up to 3 rounds, stopping at a pass,** for T (the one-line change) before Wednesday's deploy. The close-out is on the money-touching list in CLAUDE.md, and the setting decides when every position is sold.
- The switch-back deploys R, which has already passed its own review, so it needs no new review.
- Michael decides the group. Group 2 would be his call if he treats a reviewed setting inside its tested range as records-level.

## 5. The reviews' comparison against the 2:45 days

The comparison days are the 2:45 days on the same stack: Monday 2026-12-14 to Wednesday 2026-12-16, and Friday 2026-12-18. The end-of-day review of Thursday reports each measure below for Thursday, with the same measure for those days.

| Measure | Source | Why |
|---|---|---|
| Positions held at the close-out's start | `closeout_result` | 2:30 may hold more positions than 2:45 (15 fewer minutes for exits to fill) (G) |
| Time from the start to flat | `closeout_result`, Alpaca's fills | 2026-11-23: 8.3 s at 2:30 against 13 to 33 s at 2:45 (M, archive 1) |
| Moves sent, filled, held (view age), skipped; market sales | `move_phase_sends`, `move_phase_skips`, Alpaca | ties to design (a), the move phase's view age |
| Alpaca's hold on market sales (arrival to submission) | Alpaca's order records | 2026-11-23: 0.22 s on one sale at 2:30 against about 3 to 6 s on 33 at 2:45; one sample (M, archive 1) |
| Each position's time without a stop | Alpaca's cancels and fills | the safety measure |
| Leftovers sold at market after the cancel-all | Alpaca | three in five 2:45 days (VRNS, VG, DKNG) |
| Requests: lowest remaining, rate-limit answers, budget refusals | `governor_stats`, the run log | the pass rule |
| The money from 2:30 to 2:45 | Alpaca's fills | at 2:45 days, what the open positions did in those 15 minutes (exits filled, prices at 2:45 against 2:30); at 2:30, the prices the positions were sold at against their 2:45 prices (G until measured: needs the IEX bars or trades for 2:30 to 2:45) |
| Entries after 2:00 PM | `refusals` | should be 0 either way |

**Limits of one day:** one day is one sample. The review says so beside every comparison and does not recommend a permanent change on one day's data.

## 6. Open points for Michael

- The group for T (section 4).
- Whether Friday's review should also compare, or whether Thursday's alone is enough.
- "L1, the reuse-fresh-reads option" stays in the backlog as he wrote; its definition is not in the repo (to come from him or his build chat).
