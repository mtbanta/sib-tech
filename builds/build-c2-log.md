**Header of split 30, added 2026-12-18, about 12:50 PM CT (by `date` 12:49), at the session restart (Michael's standing archiving rule: at every session restart; the live log holds only open work and recent entries).** This file is the running C2 log; new entries go at its end.

- **Michael's decisions in force are in `builds/c2-decisions-in-force.md`,** each once, word for word, with its date and the archive and heading it came from, followed by the superseded and the spent ones. This log carries no copies of older decisions of his.
- **The archives.** The whole log as committed at `ccbbfe2` (the split 29 header, its copies from archive 29, then every section from "Split 29 of this log and split 23 of PROJECT_STATE.md" of 7:44 AM Thursday through this session's item 3 diagnosis) is in `builds/build-c2-log-archive-30.md`, byte for byte after an index of its headings; older archives are listed in CLAUDE.md. "The C2 log" means this file and all its archives.
- **Kept here, as copies (byte for byte apart from the "(copy from archive 30) " prefix on each heading; originals stay in archive 30):** everything from Thursday's handoff of 3:38 PM to the end of the log at the split: the handoff and its Friday wait commands, Michael's messaging fix (entry 213), its build, review and deploy (v79), the handoff addendum, this session's instructions saved verbatim, the session start and the item 3 diagnosis. They hold the open work.
- **Not kept here:** the copies from archive 29 (the 11:07 PM Wednesday handoff, entry 210, Thursday's session start), split 29's notes, Thursday's three reviews, the short-position check parts 1 to 3, entries 211 and 212, the v78 deploy and the short-position fixes' build and review. Each is finished or carried by the handoff kept here; his decisions are in the decisions file; all stay in archive 30, byte for byte.

## (copy from archive 30) Handoff for the next session (written 3:38 PM CT Thursday 2026-12-17, by `date` 15:37)

This replaces the handoff of 11:07 PM Wednesday (copied above from archive 29) for everything it covers. Research input for a human decision, never an instruction to act. Paper trading only.

**First, Friday 2026-12-18's three waits** (Michael's instruction: "otherwise put them at the top of the handoff"; this session is not expected to be open Friday morning). Copy `builds/session-tools/phase-wait.mjs` into the session's own scratch folder; start each as its own background command from there, **no trailing `&`**, before 10:25 AM CT; confirm each with its process id; after any compaction and at least every 30 minutes, check its `.result` file (a bounded background `sleep 1740` heartbeat worked today):
- `node phase-wait.mjs fri-midday 2026-12-18 midday 2026-12-18T16:30:30Z 30 300 2026-12-18T19:30:00Z 2026-12-18T19:32:00Z` (then `builds/midday-review-brief.md`);
- `node phase-wait.mjs fri-midday2 2026-12-18 midday2 2026-12-18T18:30:30Z 30 300 2026-12-18T20:30:00Z 2026-12-18T20:32:00Z` (the same brief);
- `node phase-wait.mjs fri-eod 2026-12-18 summary 2026-12-18T21:05:30Z 30 300 2026-12-19T03:00:00Z 2026-12-19T03:02:00Z` (then `builds/daily-review-brief.md`; note the give-up and hard exit fall on 2026-12-19 in UTC).

**Live:** Fly **v78** = `main` `6664ebe` (v77 plus Friday's six settings and the shadow watch's pause reference record), close-out at 15; the stored `worker_started` row (21:09:52.999Z) shows all eight planned values and no `setting_invalid` row. **Rollback: `rollback-v78`, then `rollback-v77` (`3b3884c`), then `rollback-v74` (`849eb26`)**; never v75, v76, a trial commit or `rollback-trial-230`. `6664ebe` is deployed and on GitHub: never rewrite it; a pull while `main` holds unpushed commits that are deployed or cited uses `git pull --no-rebase`.

**Friday 2026-12-18 (the after-open list's first day):** limits are posted by the evening post and need Michael's approval (no trading if any limit is undecided at the open). Reviews by the merged briefs: the after-open list in full (the 8:55 list, the pause lists, the qualified counts, the cap's refusals as per-minute counts with names "not recorded", the close-outs at 20 or fewer), option Q's cases apart, every close-out's time to last sale and time to confirmed flat; at the end of the day the opening-price comparison (both paper opens against the official open from delayed full-market data, for every watched name) and the pause reference rows with their 60 and 90 minute outcomes. Give every analyst `builds/session-tools/common-rules.txt` (the folder rule word for word) and Michael's answer 1 of 2026-12-17 ("Analysts may read equity, cash and buying power, and no other account field.") until a reviewed brief change carries it; tell each, from group 1's notes on v78: in list mode `shadow_warmup` shows 0 names and the 8:45 `overlapWithLiveList` is 0 (expected); the shadow open row lists at 8:45, not 8:55; the pause record's `windowStart` aggressive column is a 15-minute start, not the live 10-minute pause list. Michael decides after Friday's review whether Friday's settings carry into next week and which opening price to use.

**The 2:30 week (Monday 2026-12-21 to Thursday 2026-12-24):** Part B of `builds/plan-friday-and-230-week-2026-12.md`; built and reviewed (group 1) after Michael's decision on Friday's settings, deployed after Friday's close and before 8:00 AM Monday; the switch-back to 15 after the 12:00 CT close of the half day, confirmed in `worker_started`; the guard check before 8:00 AM Monday 2026-12-28. **No coded end date** (Michael's answer 3 of 2026-12-17: "The procedural guard in Part B stands. The thin second session on the half day, Dec 24, is intended.").

**Short-position fixes 1 and 2:** branch `short-fixes-2026-12-17` (`e6bc0b4`), **group 1 PASS in round 1**, not merged, not deployed; in place before any live trade (entry 212). Fix 3 (buy to cover) held. `builds/live-test-checklist.md` holds the live checks (shorting off on the live account; whether a moved take-profit or a raised stop keeps the two orders linked; the fixes in place). For Michael: whether to add the reviewer's note 1 (Alpaca's sign for a short) to that checklist.

**For Michael's eye from today's reviews (proposals only, nothing built):** the 2:45 close-out's time to confirmed flat (12.3 s) ran long because three moves were still filling at the 3 s fill wait's end and the fallback confirmed a flat account (about 5.8 s after every share was sold); the end-of-day analyst's option (time the wait from the last acceptance, or lengthen it) touches money code (his yes, then group 1). Option Q: two live cases (1.47 s and 1.24 s, against 5.3 to 7.6 s before Q).

**Waiting for Michael (unchanged):** the paging proposals (R1, S2, C1) and K1; the close-out view age (backlog until before live sizes); the move phase leaving the last position unmoved; the briefs' backlog (`flat` mode for "most positions at once", a field-picking option for `alpaca-orders.mjs`); the `midday.test.ts` cut-off flake (failed once in today's reviewer's suite, passed on the rerun).

**Branches:** `short-fixes-2026-12-17` (reviewed, unmerged); `friday-2026-12-18` (merged at `6664ebe`); `rollback-v78`, `rollback-v77`, `rollback-v74` markers; the rest as in the 7:31 PM handoff of 2026-12-15.

**This session's guard refusals: 3** (all the builder's: a `Read` of a harness file, rule a; a `Write` with a wrong scratch path, rule f; a `cat` of a background output file, rule d; none worked around). **Slips:** `cd ... &&` chains and compound one-liners at the start; one `grep -o` listing the key file's names; the build entry's time first written 3:35 (a guess; `date` 15:26), corrected. The analysts' and builders' own slips are in their saved reports. **Processes:** no wait running (all three fired); none of the builder's or the agents' processes left (M, `ps`). Free space 70 GB.

## (copy from archive 30) Michael's messaging fix: one short reply to a block of commands (Thursday 2026-12-17, received about 10:19 PM CT by `date` 22:19), saved verbatim

In the session. His message, word for word:

```
Messaging fix tonight (group 2, wording only; no change to what any command does):

The reply to a block of commands is far too long. Tonight's reply to approve / bracket / pair on / capped on / trail on uncapped took two Discord messages. I want to confirm what each command did at a glance, every day.

New rule for the reply:
1. A message with several commands gets ONE reply, in ONE Discord message, well under the 2,000-character limit. Fold the day's summary into it; no second "Friday (approved)" message repeating the same settings.
2. One short line per command, no explanations. Target shape:

**Friday 2026-12-18: set (approved)**
- Limits: position $250, loss stop $500, 100 orders a minute, borrowing cap 1 (no borrowing)
- Bracket: stop 1%, take-profit 2%
- Exit pairs: on
- Capped entries: on, cushion 0.2%, 5 s
- Trail: on, uncapped (take-profit 20%), distance 1%, start 0.5%, step 0.25%
- Mode: normal
Change any of these until Armed (8:25 AM CT). `help <command>` explains one.

3. Keep every limit listed explicitly.
4. Anything refused, unclear or carrying a warning still gets its full reason, on its own line under the summary and marked clearly. Never shorten a refusal.
5. The long explanations move to `help <command>` (for example `help capped`), word for word, so nothing is lost.
6. A single command sent alone gets the same one-line style.

Tests for the combined reply: its length, one message, every refusal kept, and the limits lines present.

Deploy tonight only if it passes group 2 (up to 3 rounds, stopping at a pass) in time: through the off-hours checker from a clean copy, before 8:00 AM CT Friday, with a rollback marker at v78 first. The worker_started row must still show Friday's six settings, close-out 15 and shadow watch on, with no setting_invalid row. If it isn't ready by then, don't deploy; Friday runs on v78 and it ships after Friday's close. Friday's stored settings and approval must stay as they are: check status after the deploy.

When you stop: log, handoff, PROJECT_STATE.md, push (fetch first), disk hygiene, stop every process, then "safe to restart". Subagents get the folder rule word for word.
```

## (copy from archive 30) The messaging fix built (`8ce459e`), group 2 round 1 started (written 10:53 PM CT Thursday 2026-12-17, by `date` 22:53)

Michael's request of about 10:19 PM (entry 213). Research input for a human decision, never an instruction to act. Paper trading only.

- **Branch `msg-reply-2026-12-17`, commit `8ce459e`**, parent `6664ebe` (exactly v78; not based on `short-fixes-2026-12-17`, and the `status` text untouched, so the two branches do not collide there). Built by builder `thu-msgfix` (it used three forks, each given the folder rule word for word) in the scratch worktree `wt-msg`, left uncommitted; committed by the coordinating session ("SECRET SCAN: clean (27 files ...)") and pushed by name from the main checkout ("SECRET SCAN (push): clean").
- **What it does (the builder's report, summarised):** a block of commands now gets one reply: a summary of each touched day read back from the stored day record (heading `**Friday 2026-12-18: set (approved)**`, then Limits with all four named, Bracket, Exit pairs, Capped entries, Trail, Mode, and a closing line taken from the code's arming time: before Armed "Change any of these until Armed (8:25 AM CT). `help <command>` explains one."; armed, pending, lapsed and load days have their own closing), then each refusal, warning, note or "not understood" word for word with a label (**Refused**, **Warning**, **Note**, **No change**, **Error**, **Not understood**) on its own line. A successful setting writes no line of its own (the summary is its confirmation). The long explanations are reachable by `help <command>` (approve, limits, position, loss, trades, cap, bracket, pair, capped, trail, r1, load); plain `help` byte for byte as before. The 1,800-character chunker is gone: one post whenever it fits in 2,000; only beyond that, split between whole items, never inside one (a refusal always arrives whole). Commands that set nothing (status, stop, flatten and the rest) sent alone reply as on v78; `flatten`'s later "account is flat" message stays separate by design.
- **Tonight's block:** one post of 391 characters (v78: two posts of 1,706 and 1,783), exactly Michael's target shape.
- **No change to what any command does:** a differential test runs 20 scenario blocks and compares store writes, broker calls, log rows, day records and the stop flag against a fixture recorded from the unchanged v78 code: no difference. A parse corpus: every command string parses as on v78 except `help <topic>`.
- **Tests:** a new `test/msg-reply-2026-12-17.test.ts` (Michael's four: length, one post, every refusal kept, every limit named; plus nothing lost, closings, `packReply`); 21 existing test files had expected text only changed. **Builder's full suite run alone: 3,080 of 3,080.**
- **Left out or for Michael (the builder's list):** (1) a repeated setting no longer says "(they were already on)" or "the cushion was N%": the summary shows only the state after; (2) two old checks of the order of successful settings' lines became "one summary"; (3) pair's weekend or holiday reason wording is not in `help pair`; (4) `help capped` is 2,221 characters, so it arrives as two messages (nothing cut); (5) one capped test passes the take-profit straight to the reply function; (6) the help texts are the same reply functions made general with placeholders, not literal copies of each reply.
- **Before any deploy:** Friday's stored day record snapshotted read only at about 10:40 PM (scratch `day-snapshot.mjs`, all 14 columns, saved as sorted JSON: status approved, phases bracket, c2, capped, exitPair, loadNote, request, trail, trailUncapped; sha256 prefix `d0544912f98edaf9`), to compare after a deploy in place of `status` (only Michael can send commands). `rollback-v78` confirmed on GitHub at `6664ebe`. The builder's cutoff for a deploy: a PASS by about 7:30 AM CT; otherwise Friday runs on v78.
- **The coordinating session's slip:** entry 213 was inserted into the decisions file with an inline `node -e` command, against the no-inline-code rule (the check passed after).
- **Group 2 round 1 (of up to 3, stopping at a pass)** started at about 10:52 PM CT on a clean clone (`review-msg-r1`, `8ce459e`).

## (copy from archive 30) Group 2 round 1: PASS on the messaging fix (written 11:10 PM CT Thursday 2026-12-17, by `date` 23:10)

Research input for a human decision, never an instruction to act. Paper trading only.

- **Verdict: PASS in round 1** on `8ce459e`, no blocking finding; no further round (a group that passes stops there). The reviewer re-recorded the builder's 20 scenarios from v78's own source (`git archive` of `6664ebe`) and matched the fixture exactly, added six scenarios of its own (trail after the last entry, r1 after the close-out, a cap change after Armed with its re-arm, `load on` with capped stored, `load off` lowering trades, `bracket default` after `capped on`, repeated sends, the morning before the open): **identical store writes, broker calls, log rows, worker copies, day records and stop flag on all 26**. Every replaced reply was the last step of its branch; no await order or early return changed; no money-touching code touched. It read every removed reply function for conditional warnings: each is kept whole and marked. Tonight's block through the whole worker test rig: one post, 391 characters, no second "(approved)" message. Parser: 84 strings parse as on v78 except `help <topic>`. **The reviewer's full suite: run 1, 3,079 of 3,080 (the known `midday.test.ts` "cut off after 3 s" flake); run 2, 3,080 of 3,080.** Slips 0, guard refusals 0.
- **Its non-blocking notes, for Michael:** (1) a block of many refusals (12 in a test) passing 2,000 characters still goes out as 2 posts, split only between whole items: rule 1 (one message) gives way to rule 4 (never shorten a refusal); (2) the heading says "set" even when every line was refused (as v78 showed the list then); (3) "No change" is labelled only for `bracket default` and `trail off` when already so; other repeats show only the summary (the builder's item 1: the "already on" and "the cushion was N%" words are gone, prior state, not a refusal); (4) `go`, `hold` and `load afternoon` "already running" refusal-like replies keep v78's plain form, named by their line but without a **Refused** label; (5) between 8:25 and 8:30 AM on a pending day the closing still names "until Armed (8:25 AM CT)"; (6) the 5 minute arming offset is written in three places; (7) a throw in the second day's summary would replace the items with "That command failed" (very unlikely: a pure function); (8) the help texts are built from the reply functions with placeholders, a few read tersely; (9) `help capped` is 2 posts; (10) R1 shows only when on.
- **Review copy and notes** deleted after the verdict (disk hygiene).

## (copy from archive 30) The short command reply deployed (v79): `main` at `0b89767` (written 11:12 PM CT Thursday 2026-12-17, by `date` 23:10)

Michael's instruction (entry 213): "Deploy tonight only if it passes group 2 (up to 3 rounds, stopping at a pass) in time: through the off-hours checker from a clean copy, before 8:00 AM CT Friday, with a rollback marker at v78 first." Research input for a human decision, never an instruction to act. Paper trading only.

- **Rollback marker first:** `rollback-v78` on GitHub at `6664ebe` (M, `git ls-remote`, about 10:40 PM and again before the merge).
- **Before:** Friday's stored day record read read-only at about 10:40 PM and again at 11:08 PM (`day-snapshot.mjs`, all 14 columns as sorted JSON): identical (sha256 prefix `d0544912f98edaf9`, status approved, phases bracket, c2, capped, exitPair, loadNote, request, trail, trailUncapped).
- **Merge:** `git fetch` (nothing on GitHub that `main` lacked); `origin/msg-reply-2026-12-17` merged into `main` with a merge commit, no rebase: **`0b89767`**; `git diff --stat 8ce459e main -- stacks/cyrus` empty (M); `main` pushed ("SECRET SCAN (push): clean").
- **Clean copy:** `git clone --no-local` (`deploy-0b89767`, HEAD `0b89767`); `npm ci`; **the full suite run alone: 3,080 of 3,080, 0 failed, 0 skipped** (M); `node_modules` removed; `git status --porcelain --ignored` empty (M).
- **The checker:** `offhours-deploy.mjs`, **blob `4fbd02c12f64`**, `--reviewed 0b89767`. Check-only: clock closed (next open 2026-12-18 9:30 AM New York), 0 positions, 0 open orders, Friday approved, stop flag off; "all checks passed (outside market hours)". Deploy: **exit 0 at 05:09:57.063Z (11:09 PM CT)**.
- **After:** Fly **v79** complete at 05:09:39Z, image `deployment-01MA3RVRRXJY7W8HM7HT1RBKPM`, machine `847319a2d79518` started in sjc (M, the approved Fly script). **The stored `worker_started` row at 05:09:49.057Z (`deploy: true`) shows `liveListTime: 25`, `firstEntryMinutesAfterOpen: 30`, `liveListSize: 30`, `maxOpenPositions: 20`, `listCheck: "on"`, `trendPreset: "aggressive"`, `closeoutMinutesBeforeClose: 15`, `shadowWatch: "on"`; no `setting_invalid` row since 05:08Z** (M, `started-check.mjs`). **Friday's stored day record after the deploy: byte for byte the same as before** (M, `day-snapshot.mjs`: "SAME"). This read stands in for "check status after the deploy": `status` is a Discord command only Michael can send; the stored record is what `status` reads its settings and approval from. Nothing differs, so no rollback.
- **Marker:** **`rollback-v79`** pushed at `0b89767`; GitHub shows `rollback-v79` `0b89767`, `rollback-v78` `6664ebe`, `rollback-v77` `3b3884c`. **Rollback order now: `rollback-v79`, then `rollback-v78`, then `rollback-v77`, then `rollback-v74`.** CLAUDE.md's state line names v79 (the v78 line moved word for word to `builds/claude-md-archive-1.md`, after the 2026-12-16 3:12 PM line; the release-history range now reads to v78). The state line was first written with a guessed 11:15 PM, corrected to 11:10 PM by `date` before the commit.
- **For Michael:** his next command block in Discord is the first real use; if anything in the reply looks wrong, the fix is wording only and v78 stays a one-step rollback after Friday's close.

## (copy from archive 30) Handoff addendum (written 11:12 PM CT Thursday 2026-12-17, by `date` 23:10)

This updates the handoff of 3:38 PM above; everything else there stands, including **Friday's three wait commands at its top**.
- **Live is now v79** = `main` `0b89767` (v78 plus the short command reply). **Rollback: `rollback-v79`, then `rollback-v78`, then `rollback-v77`, then `rollback-v74`.**
- **Branches:** `msg-reply-2026-12-17` (merged at `0b89767`); `short-fixes-2026-12-17` (`e6bc0b4`, group 1 PASS, unmerged, not deployed; based on `1fc7565`, so it will need a merge with `main` before it ships; it changes the `status` line, which the messaging fix left alone).
- **For Michael:** the reviewer's notes 1 to 10 on the reply (above), especially the 2-post case for very many refusals and the dropped "already on" words.
- Disk: the messaging worktree, review copy, deploy clone and the builder's and reviewer's scratch folders deleted after this entry; free space in the final report.

## (copy from archive 30) New session: Michael's instructions (Friday 2026-12-18, received about 12:44 PM CT by `date` 12:44), saved verbatim

In the session, at its start. His message, word for word:

```
New session, Friday 2026-12-18, 12:45 PM CT. Paper trading only. Live is v79 (v78's after-open list settings plus the short command reply); rollback-v79, then rollback-v78, rollback-v77, rollback-v74.

Start: read CLAUDE.md, PROJECT_STATE.md's resume note, the handoff at the end of builds/build-c2-log.md and builds/c2-decisions-in-force.md. Use this session's own scratch folder. The strategy chat has its own clone: fetch before every push, and leave strategy/ alone.

My Mac was closed this morning, so the 10:30 and 12:30 waits never ran and neither review was done.

1. Now: set the end-of-day wait from the handoff (today's date) so the end-of-day review runs after the 3:05 PM summary.

2. Run the 10:30 and 12:30 reviews now, one after the other, with the briefs as merged (today is the after-open list's first day). Report each close-out's time to last sale and time to confirmed flat, the 8:55 list and the pause lists, how many names qualified, the position cap in action (refusals counted per minute), and option Q's cases separately. At 9:00, IREN, CRWV and DAL were partly filled capped entries kept with exit pairs: give each one's time without a stop.
Also: at 9:00 WFC alerted "I could not confirm a live protective stop" and was sold. Say why, and whether it was a real gap or a slow read.

3. Read-only diagnosis: at 12:30 the alert said "No live list for session 3: the latest price read failed", so the stack took no entries for the rest of the day. Find which read failed, why, and whether it retried. Say whether one failed read should cost a whole session, and propose a fix (proposal only, group 1 or 2 as it falls; no code today). Keep Alpaca reads light: the market is open.

No deploys during market hours. No change to money code.

When you stop (after the end-of-day review, unless I say otherwise): log, update the handoff and PROJECT_STATE.md, push (fetch first), disk hygiene, stop every process, then send "safe to restart". Subagents get the folder rule word for word.
```

## (copy from archive 30) Session start: the end-of-day wait set, the 10:30 review started (written 12:45 PM CT Friday 2026-12-18, by `date` 12:45)

Research input for a human decision, never an instruction to act. Paper trading only.

- **Item 1:** `phase-wait.mjs` copied to this session's scratch folder; `node phase-wait.mjs fri-eod 2026-12-18 summary 2026-12-18T21:05:30Z 30 300 2026-12-19T03:00:00Z 2026-12-19T03:02:00Z` started as its own background command (no trailing `&`), process id 42403 (M, `ps`). The two mid-day waits were not set: both moments have passed.
- **Item 2:** analyst `fri-1030` started about 12:45 PM CT with the folder rules word for word, `builds/session-tools/common-rules.txt`, the mid-day brief as merged and `analyst-items-2026-12-18.txt` (Michael's item 2 word for word, his answer 1 of 2026-12-17 on account fields, group 1's notes on v78, light Alpaca reads while the market is open). The 12:30 analyst follows it.
- **Item 3:** the coordinating session reads the code and the run log for the 12:30 "No live list for session 3" alert itself, in the meantime (no Alpaca read).
- Free space 72 GB (M, `df -h /`).

## (copy from archive 30) Item 3: why there was no live list for session 3 (read-only diagnosis, written 12:47 PM CT Friday 2026-12-18, by `date` 12:47)

Research input for a human decision, never an instruction to act. Paper trading only. Sources: the run log (`events`, read only, through a scratch script that prints counts only), the code on `main` `0b89767` (`stacks/cyrus/src/after-open.ts`, `shadow-watch.ts`, `alpaca-data.ts`, `worker.ts`, `main.ts`). No Alpaca read, no Fly read. (M) marks a measurement from the stored rows; the rest is from reading the code.

**Which read failed.** The pause 2 window's last price read: one IEX snapshot request (`/v2/stocks/snapshots`, 100 names a request, 300 names in three requests a round) in the round that started at about 12:29:34.5 CT (the shadow watch's own round of the same window started at 18:29:34.468Z; the live pause watch runs on the same 5 s pass). It hit the request's 10 s time limit: `list_watch_error` "The operation was aborted due to timeout" at 18:29:44.828Z, and the shadow watch's `shadow_error` with the same text at 18:29:44.753Z (M). The shadow watch's row gives the scale: 59 rounds in the window, 58 good, **median round 426 ms, this one 10,274 ms** (`maxRoundMs`) (M).

**Why.** Both watches' requests, sent separately, stalled for the full 10 s at the same moment, so the cause was shared: Alpaca's market-data service or the network path from San Jose, not the stack's own code (inferred; Fly keeps only its last 100 log lines, so the request's own timing is not stored). It is the only failed snapshot read today: the open watch 101 of 101 rounds good, the pause 1 watch 39 of 39, the shadow watch 60 of 60 (open) and 59 of 59 (pause 1) (M); and the run log holds no other `list_watch_error` or `shadow_error` since Saturday 2026-12-12 (M; the after-open list ran live only from today).

**Did it retry? No, at no level:**
1. The request: `snapshotsRaw` has no retry (one fetch with a time limit).
2. The round: the first failed request ends the round, marked failed (`after-open.ts`, `round()`).
3. The watch: after a failed round the next may start 15 s later (12:29:49.5), but no pause-window round may start later than 25 s before the pause (`WATCH_PAUSE_GAP_MS`, so the close-out's 10 s quiet time is clear), and the pass stops starting rounds 5 s after the list time (12:29:35). So the window's last round has no second chance by design.
4. The list step: `result()` answers "failed: the latest price read failed" whenever the last round failed, however many good rounds came before; the pause list step takes that as final (`noList` at once, `tries: 1`, at 18:30:14.546Z, 0.6 s after `list_hold_on`) (M). Its 3 tries cover only thrown errors (a failed store write), and the pause watch has no fresh round (the open list's retry, `freshRound`, is not given to the pause watches), since the window's prices are from before the pause.

**Consequence.** The "list pending" hold stayed, `go` was refused for that pause, the stream ended and the live list was emptied, so no entries from 12:30 to the close (only `load afternoon` was still open, until 1:30 PM). The day's earlier lists were built: the 8:55 list (30 names, hold cleared 14:55:15.624Z) and the 10:30 pause list (30 names, 39 of 39 rounds, hold cleared 16:30:22.071Z) (M).

**Should one failed read cost a whole session? In my view no.** The rule "the latest round must be good" comes from the open list, where a failed round can be retried (fresh rounds 30 s and 60 s later). At a pause no retry is possible, so the rule turns one 10 s stall into a lost session even with 38 good rounds in the window, the last good one started at about 12:29:19, 15 s before the failed one. The hold rule already tolerates missing reads (Michael's decision 2 of 2026-12-14: at least 80% present). Failing closed was the safe direction (no entry on stale data), but the cost is out of scale with the risk of a 15 s older price.

**Proposal (proposal only; no code today). Group 1:** the pause list decides which names the gate lets in, so it can block orders (money-touching under CLAUDE.md).
- **P1 (recommended): build the pause list from the last good round when only the latest failed.** At a pause, if the latest round failed and a good round started within 30 s of the list time (at most two poll intervals; on this day 12:29:19), build the list from the rounds up to that good one (the window ends there), keeping every other check (the window's first read, the 80% hold rule, the ceiling, the turn-down). Store the failed round's cause and the window's actual end in `pause_list_built`, and say it in the trading post ("built from reads to 12:29:19; the 12:29:34 read failed: timeout"). No new request and no new loop. Today it would have given a list from 38 good rounds. The cost: prices up to 15 s older than the list time (the turn-down still guards each listed name).
- **P2 (optional, with P1 or alone): one bounded retry inside a round.** Shorten each snapshot request's time limit from 10 s to 3 s (median whole round today 426 ms) and allow a second try of that request after 0.5 s, then a third after 1 s, inside the round's own 15 s limit (Michael's retry rule: a limit, 3 tries, and a growing wait). This helps the open watch and the shadow watch too. On its own it would have saved today only if the stall lasted under about 10 s (not known: the stalled request was cut at 10 s).
- **Not proposed, for Michael to weigh:** letting `go` resume on the previous session's list after a failed pause list (a policy change, not a fix).
- **A note, not the cause:** the shadow watch and the live pause watch read the same 300 names every 15 s with separate requests (two snapshot rounds at each step); one shared read would halve those requests. Records-only side, group 2 if wanted.

## Split 30 of this log and split 24 of PROJECT_STATE.md (written 12:50 PM CT Friday 2026-12-18, by `date` 12:49)

Michael's standing archiving rules (2026-12-01 and 2026-12-03): at every session restart. Base `ccbbfe2`.
- **The log:** the whole log at `ccbbfe2` (893 lines, 78 headings) is in `builds/build-c2-log-archive-30.md` after its header and index; the live log keeps, as copies with the "(copy from archive 30) " prefix, everything from Thursday's 3:38 PM handoff on (157 lines, 9 sections). Proof: `node builds/session-tools/check-split30.mjs ccbbfe2`: ALL CHECKS PASSED (M).
- **PROJECT_STATE.md:** the resume note of 11:07 PM Wednesday 2026-12-16 (superseded) moved to `PROJECT_STATE-archive-24.md`, replaced by a pointer line. Proof: `node builds/session-tools/check-ps-split24.mjs ccbbfe2`: ALL CHECKS PASSED (M).
- CLAUDE.md's list of the C2 log's files now starts with archive 30 and reads "all thirty-one files".
