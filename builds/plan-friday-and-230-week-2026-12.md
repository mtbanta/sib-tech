# Plan: Friday 2026-12-18's release and the 2:30 close-out days (2026-12-22 to 2026-12-24)

Written by the builder on Wednesday 2026-12-16, night, at Michael's request (his instructions of 2026-12-16 night, items 1 and 3, saved verbatim in `builds/build-c2-log.md`; his decisions are entries 207 and 208 of `builds/c2-decisions-in-force.md`). A plan only: nothing here is deployed tonight. Research input for a human decision, never an instruction to act. Paper trading only.

**Dates corrected on Monday 2026-12-21 (evening), at Michael's instruction (entry 214 of `builds/c2-decisions-in-force.md`):** the 2:30 release was not deployed for Monday, so the 2:30 close-out runs Tuesday 2026-12-22 to Thursday 2026-12-24, three trading days. The end date and the switch-back are unchanged. Friday's six settings stay on through Thursday, and after it too (Michael, later that evening, entry 215): the switch-back changes only the close-out, and the first-minute gap and P1 also stay on. The release also carries three code pieces, each only if it passes group 1 in time: one sale line per stock (change 1), the first-minute gap at 3 seconds, and P1 (the last good price read, at most 20 seconds old).

## Part A. Friday 2026-12-18's release

### What changes, exactly

Six lines in the `[env]` section of `stacks/cyrus/fly.toml`, and nothing else for item 1 (no money code changes):

| Setting | Live now (v77) | Friday | What it does |
|---|---|---|---|
| `LIVE_LIST_TIME` | `off` | `25` | the after-open list: watch rounds from the open (8:30 AM CT), the list built and sent at 8:55 |
| `FIRST_ENTRY_MINUTES_AFTER_OPEN` | `10` | `30` | no entry before 9:00 AM CT |
| `LIVE_LIST_SIZE` | `25` | `30` | the list's size |
| `MAX_OPEN_POSITIONS` | `off` | `20` | the position cap: at most 20 symbols held or with an entry working (normal days) |
| `LIST_CHECK` | `off` | `on` | the gate refuses any name not on the current list |
| `TREND_PRESET` | `conservative` | `aggressive` | up more than 0.3 percent, no hold; 10-minute pause windows |

"All three sessions": with `LIVE_LIST_TIME` on, the 8:55 list runs the morning, and each mid-day pause (10:30, 12:30) builds its own list from its window (the pause lists, piece 5). The pause settings `MIDDAY_PAUSE_1` 10:30 and `MIDDAY_PAUSE_2` 12:30 stay as they are. `CLOSEOUT_MINUTES_BEFORE_CLOSE` stays 15 (2:45 PM CT). `SHADOW_WATCH` stays on.

Item 2 rides in the same release (Michael's answer 3 of 2026-12-16): the shadow watch's pause reference record (records only), and the fix that lets the shadow watch start when the after-open list is on.

Branch: `friday-2026-12-18`. It is not merged into `main` before Thursday's close, so that any Thursday fix deploy would still carry v77's settings.

### The deploy (Thursday 2026-12-17, after the 3:05 PM summary, before 8:00 AM Friday)

1. **Check first:** Thursday's end-of-day review is done or under way; the release's group 1 review passed (the C2 log names the reviewed commit); `git fetch`, then the pull check of CLAUDE.md's push rule.
2. **Rollback branch first:** confirm `rollback-v77` on GitHub at `3b3884c` (`git ls-remote origin`); it is the first rollback target for Friday's release, then `rollback-v74` (`849eb26`). Never v75, v76, a trial commit or `rollback-trial-230`.
3. **Merge:** `friday-2026-12-18` into `main` with a merge commit (no rebase); confirm `git diff <reviewed commit> main -- stacks/cyrus` is empty; push `main` (fetch first; the push scan's "SECRET SCAN (push): clean").
4. **Clean copy:** `git clone --no-local` of `main` at the merge commit into the session's scratch folder; `npm ci`; the full suite run alone; remove `node_modules`; `git status --porcelain --ignored` empty.
5. **The off-hours checker** from that copy: `offhours-deploy.mjs` (record its blob hash), check-only first (clock closed, no positions, no open orders, Friday's limits status and the stop flag noted), then the deploy.
6. **After:** read the release with the approved Fly script; the stored `worker_started` row (the `events` table) must show `liveListTime: 25`, `firstEntryMinutesAfterOpen: 30`, `liveListSize: 30`, `maxOpenPositions: 20`, `listCheck: "on"`, `trendPreset: "aggressive"`, `closeoutMinutesBeforeClose: 15`, `shadowWatch: "on"`, and no `setting_invalid` row. If any differs, roll back to `rollback-v77` through the reviewed checker before 8:00 AM and tell Michael.
7. **Marker:** push `rollback-v78` (or the release's number) at the merge commit; CLAUDE.md's state line names the new release and its rollback order: the new release, then `rollback-v77`, then `rollback-v74`.
8. **Friday's waits and reviews:** as Thursday's three waits (the handoff's commands with Friday's date), the reviews using the briefs as merged tonight (the after-open list in full, the position cap, the opening-price comparison at the end of the day, the pause reference rows).

## Part B. The 2:30 close-out days, Tuesday 2026-12-22 to Thursday 2026-12-24

### What it is

`CLOSEOUT_MINUTES_BEFORE_CLOSE` "30" as the normal setting for three trading days, Tuesday 2026-12-22 to Thursday 2026-12-24, then back to "15" after Thursday's close. It sets aside, for those days only, the standing ruling "the regular close-out at 2:45 PM CT for good" (CLAUDE.md, from the state of 2026-11-24); the switch-back restores it. Friday 2026-12-25 is a market holiday.

**Which other settings it carries (Michael's answer 1 of 2026-12-16):** if Friday's end-of-day review is clean, Friday's six settings (Part A) carry into the week; if it shows problems, the normal list comes back (v77's values). Michael decided on 2026-12-21 (entry 214): the six settings stay on through Thursday 2026-12-24. The 2:30 release is `main` plus the 30 in `fly.toml` only; the code pieces go into `main` with the close-out at 15.

### How the 30 applies on each day (from the code: `stacks/cyrus/src/midday.ts` `middayTimes` and `secondPauseAt`, `stacks/cyrus/src/limits.ts` `MIN_MINUTES_BEFORE_CLOSE`, the close-out at the close minus the setting)

| Day | Close | Regular close-out | Last entry (close minus 60) | 10:30 pause | 12:30 pause |
|---|---|---|---|---|---|
| Tue 2026-12-22 and Wed 2026-12-23 | 3:00 PM CT | 2:30 PM CT | 2:00 PM CT | yes | yes |
| Thu 2026-12-24 (half day) | 12:00 PM CT | 11:30 AM CT | 11:00 AM CT | yes (before the last entry) | no (12:30 is after the close) |

On the half day: the morning session to the 10:30 pause (from 8:40, or from 9:00 with Friday's settings), the 10:30 close-out, then entries again only if Michael sends `go` (or an approved mid-day deploy resumes trading) before the last entry at 11:00, and the regular close-out at 11:30 AM CT, 30 minutes before the 12:00 close (11:45 at the setting of 15). With the after-open list on, the 10:30 pause list gives the half day's second session its list. The shadow watch's outcome for the 10:30 pause (its 60 and 90 minute marks) comes from one read due at 12:02 PM CT; from just before the 11:30 close-out the watch counts as busy, so that row should carry no prices ("not read: busy until its deadline"). Records only, and the same at the setting of 15. (Both points corrected on 2026-12-21, evening, from the group 1 review of the 2:30 settings.)

### When it is deployed

After Monday 2026-12-21's close and before 8:00 AM CT Tuesday 2026-12-22, through `offhours-deploy.mjs` from a clean `--no-local` copy of the reviewed commit, as in Part A steps 1 to 7. Its rollback order: `rollback-v79` (which has none of the new pieces and closes out at 15), then `rollback-v78`, `rollback-v77`, `rollback-v74`. A 2:30 release is never itself a rollback target (no rollback marker for it, as on Wednesday 2026-12-16).

### The explicit end date and the switch-back

**End date: Thursday 2026-12-24, after its 12:00 PM CT close.** The switch-back is `main` with `CLOSEOUT_MINUTES_BEFORE_CLOSE` back at "15" and the other settings unchanged, deployed through the off-hours checker after the half day's close (the checker reads Alpaca's clock, so it allows a deploy once the market has closed at 12:00) and after the 12:05 PM daily summary, before 8:00 AM CT Monday 2026-12-28 (the next trading day). The handoff written on the night the week's release is deployed carries the switch-back as its first item, as Wednesday 2026-12-16's did.

### The guard against it carrying on

1. **Procedural, in the switch-back deploy:** the stored `worker_started` row after the switch-back must show `closeoutMinutesBeforeClose: 15`; until it does, the switch-back is open work at the top of every handoff.
2. **A check before Monday 2026-12-28's open:** the session that runs Monday's waits (or, failing that, the first session after Thursday 2026-12-24's close) reads the latest stored `worker_started` row before 8:00 AM CT Monday 2026-12-28. If it shows 30, it deploys the switch-back through the off-hours checker before 8:00 AM, or, if that cannot be done in time, tells Michael at once (no deploy in market hours without his explicit yes).
3. **Proposal for Michael (not built; it would touch the close-out timing, which is money code, so it needs his yes and a group 1 review):** a dated end in the code, for example a setting `CLOSEOUT_30_UNTIL = "2026-12-24"` with which the worker uses 15 on any later trading day and stores a warning, so a missed switch-back could not give a 2:30 day after the end date. The builder's recommendation: the procedural guard (1 and 2) is enough for one week; the coded guard is worth building only if 2:30 weeks become a pattern.
