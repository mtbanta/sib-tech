**Header of split 29, added 2026-12-17, about 7:42 AM CT (by `date` 07:42), at the session restart (Michael's standing archiving rule: at every session restart).** This archive holds the whole C2 log as committed at `4267bb3` (the split 28 header and its copies from archive 28, then every section from "Michael's answers on Friday, the 2:30 week and item 2 (Wednesday 2026-12-16, received about 10:34 PM CT by `date` 22:34), saved verbatim" through "Session start: the answers recorded, the waits, the morning's equity difference measured (written 7:40 AM CT Thursday 2026-12-17, by `date` 07:39)"), byte for byte after this header and the index of its headings below.

- (copy from archive 28) Michael's decisions of 2026-12-16 evening (Wednesday, received about 10:18 PM CT by `date` 22:18), saved verbatim
- (copy from archive 28) Handoff for the next session (written 10:21 PM CT Wednesday 2026-12-16, by `date` 22:20): stop before a restart
- Split 28, cleanup and the stop before a restart (written 10:23 PM CT Wednesday 2026-12-16, by `date` 22:22)
- The rollback order recorded as in force (written 10:24 PM CT Wednesday 2026-12-16, by `date` 22:23; first written as 10:26, a guess, corrected in the next commit)
- Michael's answers on Friday, the 2:30 week and item 2 (Wednesday 2026-12-16, received about 10:34 PM CT by `date` 22:34), saved verbatim
- Update to the handoff of 10:21 PM (written 10:35 PM CT Wednesday 2026-12-16, by `date` 22:34)
- New session: Michael's instructions (Wednesday 2026-12-16, night; received about 10:39 PM CT by `date` 22:39), saved verbatim
- Tonight's builds: the Friday release, the briefs and the 2:30 week plan (written 10:56 PM CT Wednesday 2026-12-16, by `date` 22:55)
- Group 1 round 2: PASS on the Friday release (written 11:07 PM CT Wednesday 2026-12-16, by `date` 23:06)
- Handoff for the next session (written 11:07 PM CT Wednesday 2026-12-16, by `date` 23:06)
- New session: Michael's instructions and answers (Thursday 2026-12-17, morning; received about 7:36 AM CT by `date` 07:36), saved verbatim
- Session start: the answers recorded, the waits, the morning's equity difference measured (written 7:40 AM CT Thursday 2026-12-17, by `date` 07:39)

**Header of split 28, added 2026-12-16, about 10:22 PM CT (by `date` 22:21), at the session's stop before a restart (Michael's standing archiving rule: at every session restart; the live log holds only open work and recent entries).** This file is the running C2 log; new entries go at its end.

- **Michael's decisions in force are in `builds/c2-decisions-in-force.md`,** each once, word for word, with its date and the archive and heading it came from, followed by the superseded and the spent ones. This log carries no copies of older decisions of his.
- **The archives.** The whole log as committed at `2f19f26` (the split 27 header, its copies from archive 27, then every section from "New session: Michael's instructions (Wednesday 2026-12-16, received about 10:31 AM CT ...)" through the handoff of 10:21 PM CT) is in `builds/build-c2-log-archive-28.md`, byte for byte after an index of its headings; older archives are listed in CLAUDE.md. "The C2 log" means this file and all its archives.
- **Kept here, as copies (byte for byte apart from the "(copy from archive 28) " prefix on each heading; originals stay in archive 28):** Michael's decisions of 2026-12-16 evening (entry 207) and the handoff of 10:21 PM CT. They hold the open work.
- **Not kept here:** the copies from archive 27 (Tuesday's paging design, the 7:31 PM and 8:08 PM handoffs, entry 206, the v76 deploy), Wednesday's instructions, the three reviews, the 12:30 slip and the v77 switch-back. Each is finished or carried by the handoff kept here; all stay in archives 27 and 28, byte for byte.

## (copy from archive 28) Michael's decisions of 2026-12-16 evening (Wednesday, received about 10:18 PM CT by `date` 22:18), saved verbatim

In the session, after the end-of-day review was sent. His message, word for word:

```
Prepare for a restart (I'm installing the Claude Code update). Save my decisions of 2026-12-16 evening word for word in the C2 log and the decisions-in-force file:
"1. Friday 2026-12-18 test: switch on the after-open list: watch from 8:30, list sent at 8:55 (25 minutes after the open), first entries 9:00 (30 minutes), list size 30, position cap 20, list check on, aggressive preset, all three sessions. Deploy-time settings, group 1, deployed before 8:00 AM Friday. Thursday stays on the normal list (option Q's first full day).
2. Shadow watch, records only (group 2): at each pause, record several reference prices side by side (the window's start 15 minutes before the pause, the day's opening price, the price when the previous list was sent, and the price at the pause), which names each would qualify, and each qualified name's price change 60 and 90 minutes later.
3. A 2:30 close-out week next week as the normal setting, with an explicit end date and the switch-back in the handoff. Check how the 30-minute setting applies on Thursday 2026-12-24 (half day, closing 12:00 CT); Friday 2026-12-25 is closed.
4. Review briefs (group 2): analysts never print Alpaca activity descriptions or account fields; read only the fields needed.
5. Friday's end-of-day review compares both paper opening prices against the official open from delayed full-market data. I decide the opening price after Friday's close."

Note: the strategy chat is setting up its own clone at ~/Projects/sib-tech-strategy tonight. Fetch before every push as the rule says, and leave strategy/ alone.

Then the handoff and PROJECT_STATE.md: live v77 (main, close-out 15, option Q; rollback-v77, then rollback-v74); tonight's work for the new session (items 1 to 4 above); and Thursday 2026-12-17's three wait commands. Split the C2 log if it's due. Push (fetch first), disk hygiene, stop every process, then send "safe to restart".
```

**Builder's notes (not Michael's words; to be checked against the code by the new session before anything is built):**
- Item 1, the builder's reading of the settings in `stacks/cyrus/fly.toml`: `LIVE_LIST_TIME` "25" (8:55 AM CT), `FIRST_ENTRY_MINUTES_AFTER_OPEN` "30" (9:00), `LIVE_LIST_SIZE` "30", `MAX_OPEN_POSITIONS` "20", `LIST_CHECK` "on", `TREND_PRESET` "aggressive"; `SHADOW_WATCH` is already "on". "Watch from 8:30" and "all three sessions" are to be checked against how the watch rounds and the 10:30 and 12:30 re-screens behave with the after-open list on. Thursday 2026-12-17 runs v77 unchanged, so the Friday release is deployed after Thursday's close and before 8:00 AM Friday.
- Not said, so the new session asks Michael before deploying: which settings run after Friday (the normal list again, or the Friday settings kept into the 2:30 week); the 2:30 week's dates (the builder's proposal: Monday 2026-12-21 to Thursday 2026-12-24, the week's last trading day, with the switch-back to 15 after its close); whether item 2 rides in the Friday release (then the combined release gets group 1).
- Item 3 sets aside, for that week only, the standing ruling "the regular close-out at 2:45 PM CT for good" (CLAUDE.md, from the state of 2026-11-24); the switch-back restores it.

## (copy from archive 28) Handoff for the next session (written 10:21 PM CT Wednesday 2026-12-16, by `date` 22:20): stop before a restart

This replaces the handoffs of 8:08 PM and 7:31 PM Tuesday 2026-12-15 (in archive 27) for everything it covers; their waiting list and branches still apply except where this one changes them. Research input for a human decision, never an instruction to act. Paper trading only.

**Live:** Fly **v77** = `main` `3b3884c` (v74 plus option Q pieces 1 and 2), close-out at 15 (2:45 PM CT); the stored `worker_started` row (21:09:53Z) shows `closeoutMinutesBeforeClose: 15`. **Rollback (Michael, tonight): `rollback-v77` (`3b3884c`, the current release), then `rollback-v74` (`849eb26`, 15 minutes, no Q); never v75, v76, T, T2 or `rollback-trial-230`.** Both markers checked on GitHub tonight (`git ls-remote`). Fly's previous release is v76, the 2:30 trial: never roll back to "the previous release".

**Thursday 2026-12-17: the normal list, option Q's first full day at 2:45.** Limits were posted to `commands` at 3:10 PM Wednesday and await Michael's approval (no trading if any limit is undecided at the open). No deploys during market hours. The three waits: copy `builds/session-tools/phase-wait.mjs` into the session's own scratch folder; start each as its own background command from that folder (run in the background by the harness, **with no trailing `&`**: a detached wait's notice came at once on Wednesday and the 12:30 firing went unseen, see "Slip: the 12:30 review was not started when its wait fired"), before 10:25 AM CT; confirm each with its process id; after any compaction and at least every 30 minutes, check its `.result` file:
- `node phase-wait.mjs thu-midday 2026-12-17 midday 2026-12-17T16:30:30Z 30 300 2026-12-17T19:30:00Z 2026-12-17T19:32:00Z` (then `builds/midday-review-brief.md`);
- `node phase-wait.mjs thu-midday2 2026-12-17 midday2 2026-12-17T18:30:30Z 30 300 2026-12-17T20:30:00Z 2026-12-17T20:32:00Z` (fires on `midday2Flat` yes or `midday2Skipped`; the same brief);
- `node phase-wait.mjs thu-eod 2026-12-17 summary 2026-12-17T21:05:30Z 30 300 2026-12-18T03:00:00Z 2026-12-18T03:02:00Z` (then `builds/daily-review-brief.md`).

Each review reports option Q's cases apart (each try from the live cancel update, its time without a stop, every case left to the order sync), the shadow watch (day 3 of 3 to 5: its windows and both opening prices) and any stall rows. **Until item 4's brief change is in, give every analyst Michael's item 4 in its instructions** ("analysts never print Alpaca activity descriptions or account fields; read only the fields needed"); Wednesday's end-of-day analyst printed an account number to a scratch file that way.

**Tonight's work for the new session (Michael's decisions of 2026-12-16 evening, items 1 to 4; entry 207 of `builds/c2-decisions-in-force.md`):**
1. **The Friday 2026-12-18 release (group 1):** `main` with the after-open list switched on in `stacks/cyrus/fly.toml` (the builder's reading, to check against the code first: `LIVE_LIST_TIME` "25", `FIRST_ENTRY_MINUTES_AFTER_OPEN` "30", `LIVE_LIST_SIZE` "30", `MAX_OPEN_POSITIONS` "20", `LIST_CHECK` "on", `TREND_PRESET` "aggressive"; confirm the bounds take 30 and that "watch from 8:30" and "all three sessions" hold). Up to three rounds, stopping at a pass; the full suite alone; deployed **after Thursday's close and before 8:00 AM Friday** through `offhours-deploy.mjs` from a clean `--no-local` clone; confirm each setting in the stored `worker_started` row; push a marker for the new release. Thursday must stay on v77.
2. **The shadow watch's reference prices (group 2, records only):** at each pause, the four reference prices side by side (the window's start 15 minutes before the pause, the day's opening price, the price at the previous list, the price at the pause), the names each would qualify, and each qualified name's change 60 and 90 minutes later. If it rides in the Friday release, the combined release gets group 1.
3. **The 2:30 close-out week next week:** a release with `CLOSEOUT_MINUTES_BEFORE_CLOSE` "30" as the normal setting, with an explicit end date and the switch-back written into that night's handoff (as Wednesday's: confirm 30, then 15, in the `worker_started` row; a guard against a stray 2:30 day after the end date). Check how 30 applies on the half day, Thursday 2026-12-24 (close 12:00 CT, so 11:30 by the setting's design; check the code and the two mid-day pauses on a half day); Friday 2026-12-25 is closed.
4. **The review briefs (group 2):** analysts never print Alpaca activity descriptions or account fields; read only the fields needed (the daily, mid-day and any other brief that reads Alpaca activities or the account).

**Questions for Michael before the Friday and 2:30-week deploys (the builder's, not answered):** which settings run after Friday (the normal list again, or the Friday settings kept into the 2:30 week); the 2:30 week's dates (the builder's proposal: Monday 2026-12-21 to Thursday 2026-12-24, switch-back to 15 after the half day's close); whether item 2 rides in the Friday release.

**Friday's end-of-day review (item 5):** compares both paper opening prices against the official open from delayed full-market data (check first what Alpaca's free plan gives: its full-market bars are delayed); Michael decides the opening price after Friday's close.

**The strategy chat** sets up its own clone at `~/Projects/sib-tech-strategy` tonight: fetch before every push as the rule says (it may push to the same GitHub repo), and leave `strategy/` alone. That folder is outside the builder's folders; never read it.

**Waiting for Michael (unchanged, nothing built):** the paging proposals (R1, S2, C1; the 2 re-shaped tests need his yes) and the wake-limit proposal (K1); paging B resumes only after he answers; the close-out view age in the backlog until before live sizes; the `midday.test.ts` cut-off flake; for his eye, the move phase leaving the last position unmoved at 10:30 (SLS) and 12:30 (VYLR) on Wednesday, not at 2:30 (22 positions); option Q still unmeasured (no partly filled capped entry yet); the earlier items of the 7:31 PM handoff.

**Branches:** as in the 7:31 PM handoff; `closeout-230-trial-2026-12-16` and `rollback-trial-230` stay trial only, never merged.

**Guard refusals this session:** the builder 2 (rule e, printf text taken for a path, about 10:44 AM, handled through a script; rule b, `$(...)` in a watcher loop, replaced by a Node script); the analysts none reported but the account-number slip above. Slips: the split headers' guessed 10:50 (fixed), the 12:30 review started late (detached wait), the end-of-day heading's guessed 3:30 (fixed). All in the log.

**Processes and disk:** free space 73 GB at 10:20 PM; the rest in the reply that says "safe to restart".

## Split 28, cleanup and the stop before a restart (written 10:23 PM CT Wednesday 2026-12-16, by `date` 22:22)

Research input for a human decision, never an instruction to act. Paper trading only.

- **Split 28 of this log and split 22 of PROJECT_STATE.md** (the archiving rules, at every session restart, here at the stop before one): archive 28 holds the whole log at `2f19f26`; this log keeps copies of Michael's decisions of 2026-12-16 evening and the 10:21 PM handoff; PROJECT_STATE's resume notes of 3:12 PM Wednesday and 8:08 PM Tuesday moved to `PROJECT_STATE-archive-22.md`. Proofs: `check-split28.mjs 2f19f26` and `check-ps-split22.mjs 2f19f26` ALL CHECKS PASSED; entry 207 relabelled "archive 28", `check-decisions-in-force.mjs` PASS. CLAUDE.md names archive 28 (twenty-nine files) and now gives archive 27's split time as 10:33 AM (it still said the guessed 10:50).
- **Before the split,** one sentence of the 10:21 PM handoff was changed in its own commit (`2f19f26`): "(copied above from archive 27)" became "2026-12-15 (in archive 27)", since those copies leave the live log.
- **Slip:** the split headers were first written "about 10:25 PM CT (by `date` 22:24)", a guess; `date` had said 22:21. Corrected in all four files before the commit.
- **Guard refusal 3** (rule b, about 10:22 PM): a `cd ..` inside the scratch folder was read from the repository folder as `/Users/mtbanta/Projects`. Redone with the scratch path written in full (`git -C`), not worked around.
- **Disk hygiene:** the deploy clone of `3b3884c` (clean, `git status --porcelain --ignored` empty, on GitHub as `main` and `rollback-v77`) deleted from scratch. No worktrees or review copies were made this session. Free space 74 GB (M, `df`).
- **Processes:** none of the builder's running: the waits (65691, 65694) and the watcher ended this afternoon; no test or wait process found (M, `ps`). Analysts started none in the background.

## The rollback order recorded as in force (written 10:24 PM CT Wednesday 2026-12-16, by `date` 22:23; first written as 10:26, a guess, corrected in the next commit)

Research input for a human decision, never an instruction to act. Paper trading only.

- Michael's line of tonight, "rollback-v77, then rollback-v74", was carried by the handoff and the resume note but not by CLAUDE.md's state line (it still said `rollback-v74` alone) or the decisions file. Fixed: CLAUDE.md's state line now gives `rollback-v77` (`3b3884c`), then `rollback-v74`; entry 207 gains a second block of his words (that whole line) and names the order in force; entry 206's "Rollback stays rollback-v74" is listed as replaced in part. `check-decisions-in-force.mjs` PASS.
- Process check widened to anything started from this session's scratch folder (`ps` filtered on the folder's id): see the commit's push reply.

## Michael's answers on Friday, the 2:30 week and item 2 (Wednesday 2026-12-16, received about 10:34 PM CT by `date` 22:34), saved verbatim

In the session, after "safe to restart". His message, word for word:

```
My answers (save them word for word in the C2 log and the decisions file, update the handoff, push, then send "safe to restart" again):
1. After Friday: if Friday's end-of-day review is clean, Friday's settings (the after-open list at 8:55, first entries 9:00, list size 30, position cap 20, list check on, aggressive preset) carry into next week. If the review shows problems, the normal list comes back. I decide after Friday's review.
2. The 2:30 week: Monday 2026-12-21 to Thursday 2026-12-24, switching back to 15 after the half day's close.
3. Yes: item 2 (the shadow watch's reference prices, with 60 and 90 minute outcomes) ships with Friday's release, under the combined group 1 review.
Note: Thursday's limits are approved (status at 10:33 PM).
```

## Update to the handoff of 10:21 PM (written 10:35 PM CT Wednesday 2026-12-16, by `date` 22:34)

This updates "Handoff for the next session (written 10:21 PM CT Wednesday 2026-12-16, by `date` 22:20): stop before a restart" (copied above from archive 28); everything else in it stands. Research input for a human decision, never an instruction to act. Paper trading only.

- **Its three questions are answered** (Michael's answers above; entry 208 of `builds/c2-decisions-in-force.md`):
  1. **After Friday:** if Friday's end-of-day review is clean, Friday's settings carry into next week; if it shows problems, the normal list comes back. Michael decides after Friday's review, so the 2:30 week's release is built so either choice is a settings change, and is not deployed before his decision.
  2. **The 2:30 week:** Monday 2026-12-21 to Thursday 2026-12-24 at 30 (Thursday is a half day, close 12:00 CT; check what 30 does there), **switching back to 15 after the half day's close** on Thursday 2026-12-24, confirmed in the stored `worker_started` row, with the guard against a stray 2:30 day after the end date. The week's deploy comes after Friday's close and Michael's decision, before 8:00 AM Monday.
  3. **Item 2 (the shadow watch's reference prices, with 60 and 90 minute outcomes) ships in Friday's release,** so tonight's Friday release is items 1 and 2 together under one combined group 1 review (up to three rounds, stopping at a pass), deployed after Thursday's close and before 8:00 AM Friday.
- **Thursday 2026-12-17's limits are approved** (Michael's note: status at 10:33 PM). Thursday trades on v77 with the normal list.

## New session: Michael's instructions (Wednesday 2026-12-16, night; received about 10:39 PM CT by `date` 22:39), saved verbatim

In the session, after the restart. His message, word for word:

```
New session, Wednesday 2026-12-16 night. Paper trading only.

Start: read CLAUDE.md, PROJECT_STATE.md's resume note, the handoff at the end of builds/build-c2-log.md and builds/c2-decisions-in-force.md (my decisions of 2026-12-16 evening, and my three answers after them). Use this session's own scratch folder. Live is v77 (main, close-out at 15, option Q); rollback-v77, then rollback-v74. The strategy chat is setting up its own clone tonight: fetch before every push, and leave strategy/ alone.

Tonight's work. Reviews: up to 3 rounds per group, stopping at a pass. No change to money code beyond what's asked.

1. Friday's release, built and reviewed tonight, NOT deployed tonight (Thursday stays on the normal list for option Q's first full day):
- the after-open list switched on: watch from 8:30, list sent at 8:55 (25 minutes after the open), first entries 9:00 (30 minutes), list size 30, position cap 20, list check on, aggressive preset, all three sessions;
- the shadow watch records at each pause: the reference prices side by side (the window's start 15 minutes before the pause, the day's opening price, the price when the previous list was sent, the price at the pause), which names each would qualify, and each qualified name's price change 60 and 90 minutes later. Records only.
Group 1 for the combined release (group 2 for the records and wording). Say exactly which settings change and where. Plan the deploy for Thursday after the 3:05 PM summary, before 8:00 AM Friday, through the off-hours checker from a clean copy, with a rollback branch first; the worker_started row must show the new settings.

2. Review briefs, group 2, merged tonight:
- analysts never print Alpaca activity descriptions or account fields; read only the fields needed;
- Friday's end-of-day review compares both paper opening prices (the IEX day bar's open and the first trade at or after 8:30) against the official open from delayed full-market data, for every watched name, and reports how often each matches;
- Friday's reviews report the after-open list in full: the 8:55 list, the pause lists, how many names qualified, the position cap in action (any entry refused for the cap), and the close-outs at 20 positions or fewer.

3. The 2:30 week plan, document only tonight: Monday 2026-12-21 to Thursday 2026-12-24, switching back to 15 after the half day's close. Say how the 30-minute setting applies on the half day (close 12:00 CT), when it is deployed (after Friday's close), the explicit end date, and the guard against it carrying on. It carries Friday's settings if I keep them after Friday's review.

If this session is still open Thursday morning: set Thursday's three waits from the handoff before 10:25 AM CT, and run the reviews (option Q's cases reported separately). No deploys during market hours.

When you stop: log, update the handoff and PROJECT_STATE.md, push (fetch first), disk hygiene, stop every process except any waits, then send "safe to restart". Subagents get the folder rule word for word.
```

## Tonight's builds: the Friday release, the briefs and the 2:30 week plan (written 10:56 PM CT Wednesday 2026-12-16, by `date` 22:55)

Michael's instructions of 2026-12-16 night (above), items 1 to 3. Research input for a human decision, never an instruction to act. Paper trading only.

- **Item 1, the Friday 2026-12-18 release, on branch `friday-2026-12-18` (`0eac5d5`; not merged into `main` until Thursday's deploy, so a Thursday fix deploy would still carry v77's settings).** Exactly six `[env]` lines of `stacks/cyrus/fly.toml` change, nothing else for item 1: `LIVE_LIST_TIME` off to "25" (watch from the open, list at 8:55), `FIRST_ENTRY_MINUTES_AFTER_OPEN` "10" to "30" (9:00), `LIVE_LIST_SIZE` "25" to "30", `MAX_OPEN_POSITIONS` off to "20", `LIST_CHECK` off to "on", `TREND_PRESET` conservative to "aggressive". All within their parsers' bounds (`config.ts`); all six are already in the `worker_started` row (`main.ts`). "All three sessions": with `LIVE_LIST_TIME` on, the 8:55 list runs the morning and each pause builds its own list (pieces 3 and 5). Seven tests that pinned the old shipped values now pin Friday's. This is the first live switch-on of pieces 2, 2b, 3 and 5.
- **Item 2, the shadow watch's pause reference record (records only), in the same commit** (`shadow-watch.ts`; `alpaca-data.ts` `minuteBarsPageRaw`; `main.ts` the bars reader; `worker.ts` `shadowPass` only; `run-log.ts` the two rows stored). At each pause, row `shadow_pause_refs`: for every watched name, side by side, the window's first price (15 minutes before the pause), the IEX day bar's open, the first IEX trade at or after the open (from the opening-price record), the price when the previous list went live, and the price at the pause; and the names each of the four references would qualify, for both presets. 92 minutes after the pause, row `shadow_pause_outcome`: each qualified name's price and change 60 and 90 minutes after the pause, from the price at the pause, with the mean and median per reference and preset. The builder's readings (for Michael): the price at the pause is what each reference is judged against, so it is recorded but not itself a reference (against itself no name is up); the opening price is recorded both ways, as he decides it after Friday; "when the previous list was sent" is when it went live (its "written" day phase: the 8:55 list for 10:30, the 10:30 list for 12:30; with the after-open list off, the 8:15 list went out before the open, so none), priced as the close of the last one-minute IEX bar that ended at or before then, within 15 minutes. Bounds: one follow-up read at a time, never during a shadow round, never while busy (15 s waits), each at most 3 tries (30 s, then 60 s apart) with a deadline (20 minutes after the pause; 30 minutes after the 90-minute mark), each page at most 3 tries (2 s, 4 s), at most 5 pages, 60 s in all; past its deadline the row is written with what it has. In memory only: a restart loses it, as it loses the shadow windows.
- **A fix item 2 needed (records only):** the shadow watch's pre-filter started only once the stored live list was non-empty; with the after-open list on, the live list stays empty until the list time, so on Friday the shadow watch would never have started (no pause records, and no `shadow_open_compare` row for Friday's opening-price comparison). It now also starts once the 8:15 step has finished (day phase `screen`).
- **Tests:** a new file `test/shadow-pause-refs-2026-12-16.test.ts` (14 tests: the fix, the side-by-side prices and qualifiers, the outcomes, busy and deadline, the bounded retries, no previous list, no bars reader, a half day, a new day, the pure parts, the reader's request, and structure checks that the live list steps never pass the new option). **Full suite run alone: 3,064 of 3,064** (M).
- **Item 2 of tonight's list, the review briefs, on branch `briefs-2026-12-16` (`ffa165e`):** a section at the top of `builds/daily-review-brief.md` and of `builds/midday-review-brief.md` with Michael's three items: field-only reads of Alpaca (never an activity's description or the account's fields), Friday's opening-price comparison (both paper opens against the consolidated daily bar's open, for every watched name, how often each matches), and the after-open list reported in full (the 8:55 list, the pause lists, the qualified counts, the cap's refusals, the close-outs at 20 or fewer).
- **Item 3, the 2:30 week plan (document only):** `builds/plan-friday-and-230-week-2026-12.md`, with Part A, the Friday deploy plan (after Thursday's 3:05 PM summary, before 8:00 AM Friday, `rollback-v77` checked first, merge, clean copy, the checker, the `worker_started` row's eight values, the new marker).
- **Slips of the builder's (counted):** (1) from the start of the session until about 10:52 PM, files were edited through inline `python3` heredocs and commands run with `cd ... &&` chains, both against Michael's rules of 2026-12-03 ("No inline code in shell commands ... never cd ... && chains"); every edit since uses the Edit and Write tools and plain commands. Nothing outside the repository or the scratch folder was read. (2) The instructions' last line was first saved with "Subagents get the folder rule word for word." on its own line; joined back before the commit, so the saved text is his message as written.
- **Group 2 on the briefs (one reviewer, three rounds):** round 1 CHANGES REQUIRED (B1: the briefs asked for the names and times of cap and list refusals, which are never stored; the gate writes one `refusals` row a minute per reason with symbol `(many)` and a count); fixed in `205a07d` (counts by minute, "not recorded" for names, the full list-pending sentence, Michael's evening item 5 quoted word for word, the builder's readings labelled, the sip bar's start, adjustment and rounding). Round 2 CHANGES REQUIRED (B2: "most positions at once" pointed to fill times the `orders` table does not hold); fixed in `76cc595` (Alpaca's fill times through `builds/session-tools/alpaca-orders.mjs`, field by field; the `orders` table only as a labelled fallback). **Round 3: PASS.** Its non-blocking notes, for a later touch-up (not made, as a change after a pass would need review): exit-leg pairing can miss positions sold by a separate sale (sturdier: `flat` mode, net shares per symbol in time order); read from midnight Central then filter, as the tool's notes say; the tool writes whole order rows to the analyst's scratch file (no description or account field in them). **Merged into `main`** (merge commit, no rebase).
- **Group 1 round 1 on the Friday release: CHANGES REQUIRED.** B1: the pause reference judging (8 list builds over 300 names, measured 128 to 194 ms on the Mac, a guess for Fly's slower machine) could run in one block while busy: on the paths with no read (no previous list, always at 10:30 on a normal-list day), at its deadline, and right after a read, so inside the mid-day close-out or with entries live. Fixed in `541b6c0`: no follow-up step runs while busy; the judging yields between its 8 builds and stops if busy comes on (the read kept, not repeated); past its deadline the row is written with its prices and `notJudged`, and no outcome is read. Busy deferral is a fixed 15 s step bounded by the deadlines (not growing; the reviewer asked that this be said). The reviewer confirmed the six settings do what Michael asked (no entry before 9:00 through the list hold and the 30-minute first entry; list size 30 equals the stream's 30; the cap and list check in the gate; the aggressive preset at 8:55 and both pause lists; all six in `worker_started`), the market-data peak at about 24 a minute (under 40 with everything; the 200 a minute limit an assumption), the fix of the pre-filter, `worker.ts` changed only in `shadowPass`, and live `wouldBeList` callers unchanged. Notes for Friday's review: the record's windowStart is the 15-minute start, so its aggressive column will not reproduce the live 10-minute pause list (the `shadow_list` row's does); `shadow_warmup` will show 0 names and `overlapWithLiveList` 0 at 8:45 (the live list is empty until 8:55); the shadow open window still lists at 8:45. **The builder's full suite after the fix: 3,066 of 3,067;** the failure was `midday.test.ts` "item 4 of 2026-11-16 ... cut off after 3 s" (2 !== 1), the known timing flake in the backlog; the file alone 33 of 33 (M). Round 1's review copy deleted; the reviewer had left a `node_modules` symlink in it. Round 2 started on a fresh copy (`review-fri-r2`, `541b6c0`).
- **Slip 3:** one shadow test run printed every test's line (the usage rule asks for totals and failures only); later runs filter.
- **Guard refusal 1** (rule b, about 10:46 PM): a `sed -n "$(grep ...),+3p"` read was refused ("a word that starts with a variable or command output the guard cannot know"); redone as a plain `grep -A3`, not worked around.

## Group 1 round 2: PASS on the Friday release (written 11:07 PM CT Wednesday 2026-12-16, by `date` 23:06)

Research input for a human decision, never an instruction to act. Paper trading only.

- **Verdict: PASS in round 2** on `541b6c0` (branch `friday-2026-12-18`; the whole release `2e80efb..541b6c0`). B1 fixed: every follow-up step waits on busy, read or not; the judging yields before each of its 8 list builds and stops on busy (no partial result; the read kept); past the deadline nothing is judged. The longest block left is one list build (about 16 to 28 ms on the Mac; a guess for Fly). The reviewer's full suite: **3,067 of 3,067** (the `midday.test.ts` flake passed this time). Its round 1 confirmations still hold (round 2 touched only `shadow-watch.ts` and its test). Notes for Friday's analysts (carried in the handoff below, since the briefs passed and a change now would need review): `shadow_warmup` counts 0 names and the 8:45 open row's `overlapWithLiveList` is 0 in list mode (the live list is empty until 8:55); the record's `windowStart` is the 15-minute start, so its aggressive column does not match the live 10-minute pause list. The reviewer created and removed its own `node_modules` link this time; no process left. No guard refusals.
- **The reviewed commit for Thursday's deploy is `541b6c0`.** `friday-2026-12-18` is pushed and not merged into `main`.
- Round 2's review copy deleted. Free space 73 GB (M, `df`).

## Handoff for the next session (written 11:07 PM CT Wednesday 2026-12-16, by `date` 23:06)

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

## New session: Michael's instructions and answers (Thursday 2026-12-17, morning; received about 7:36 AM CT by `date` 07:36), saved verbatim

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

## Session start: the answers recorded, the waits, the morning's equity difference measured (written 7:40 AM CT Thursday 2026-12-17, by `date` 07:39)

Research input for a human decision, never an instruction to act. Paper trading only.

- **Michael's three answers** saved above and as entry 210 of `builds/c2-decisions-in-force.md` (with his review and evening-deploy instructions as a second block); `check-decisions-in-force.mjs` PASS; pushed as `f83de13` (the push scan's "SECRET SCAN (push): clean").
- **The three waits** (the handoff's commands, unchanged), `phase-wait.mjs` copied into the session's scratch folder, each its own background command, no trailing `&`, started about 7:37 AM CT: `thu-midday` **process id 84852**, `thu-midday2` **84856**, `thu-eod` **84859**, all running (M, `ps`).
- **The morning's equity difference (Michael's item), measured, activity types and amounts only** (scratch scripts `activities-types.mjs` and `fills-and-history.mjs`, which print only the account's equity, cash and buying power, activity types and sub-types, dates, amounts and fill side, quantity, price and time): equity, cash and buying power 15294.08, no positions. The gap of 27.62 is **Wednesday 2026-12-16's trading result:** its 597 fills (294 buys, 303 sells, the last at 20:30:05Z, the 2:30 trial close-out) net **-26.92** in cash, and Wednesday's fees **-0.70** (FEE/REG -0.69, FEE/CAT -0.01): -26.92 - 0.70 = -27.62 = 15294.08 - 15321.70. Alpaca's daily equity history agrees (15321.70, then 15294.08). **Why the day start still showed Tuesday's close:** Thursday's day row was created at Wednesday's 3:10 PM evening post (`ensureDay` in `stacks/cyrus/src/morning.ts`), when Alpaca's previous-close equity was still Tuesday's 15321.70 (the stored day start of Wednesday 2026-12-16 is the same figure); arming at 8:25 AM CT (`armDay`) re-reads it and replaces the day start. Thursday is not armed yet at 7:39 (the stored `armed` phase is empty). A one-time read at 8:26:30 AM CT (background, bounded) checks the stored day start after arming. No account field other than equity, cash and buying power was read; no description was printed.
- **Slips of the builder's (counted):** (1) the session's first commands used `cd ... &&` chains and compound one-liners (`git -C ...; ...`), against Michael's command-style rules of 2026-12-03; plain calls since. (2) One `grep -o` on `stacks/cyrus/.env.local` listed its key names (names only, no value printed), where the rule says to read the key file only through a Node reader; not repeated. (3) One `Read` of a harness output file under the home folder was refused by the guard (rule a) before anything was read; the log was read in place instead.
- **Guard refusals:** 2. (a) the Read above, rule a, about 7:37 AM; (b) a `Write` to the scratch folder's parent (the path missing its last folder), rule f, between 7:37 and 7:39 AM (by the `date` calls around it): rewritten to the right scratch path, not worked around.
- Free space 73 GB (M, `df`).
