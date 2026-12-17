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
