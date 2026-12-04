# Project State

This file is the running status of sib-tech. Read it at the start of every session.

**HOW TO READ THIS FILE.** It accretes. An entry is true as of its own date and may be superseded further down without either entry saying so. Use it for history and reasoning. **Measure the present value rather than quoting a number from here.** Cite it by its text and heading, never by line number.

## Current Stage

**Update, 2026-12-03 (about 9:50 PM CT, Thursday): HANDOFF for the new session (Michael restarts next).** Read the C2 log's last section first ("Handoff before Michael's restart (Thursday 2026-12-03, ...)"). Nothing of this session is running. v53 is live (capped entries, off by default). The shared builder and reviewer rules and the session tools (`timelimit.pl`, `post-commands.mjs`, `check-start.mjs`) are now in `builds/session-tools/`. The new session owes the restart archiving of the C2 log and this file, and Friday's two waits.

**Update, 2026-12-03 (9:15 PM CT, Thursday): v53 is live (capped entries, off by default).** `3744478`, merged to `main`; group 1 and group 2 PASS in round 3 after CHANGES REQUIRED in rounds 1 and 2; Michael's choices of about 5:45 PM (read before the cancel, the gate's cushion check, really off for the day, a too-small bracket switches it off) and 6:55 PM (a cancelled entry with shares bought and held exits is sold) are in it. Deployed at about 9:14 PM CT through the off-hours checker from a clean clone after a full suite (2,148 of 2,148); clean start (`worker_started` 03:14:16 UTC). Rollback v52 by `rollback-v52`. Both briefs fixed after the merge (document only) per group 2's round 3 notes. Nothing changes in trading until Michael sends `capped on`. Still open for Michael: his ruling on the 2:45 close-out and the close-out fix (after tonight's restart); removing `blockReadsOutsideWorkingDirectories` from `.claude/settings.json` by hand (steps given; he commits it). Friday: the option C trial step (KC), both groups before 10:30. Later: the wider universe.

**Update, 2026-12-03 (3:20 PM CT, Thursday): v51 and v52 are live.** v51 (`71272aa`, merged `9e2655a`; status ", exit pairs on" and `npm test` running the type check) deployed at 3:11 PM; v52 (`1102d5e`, merged `3525608`; Michael's decision 2 of about 12:30 PM, logging only: each close-out stores what each look of its wait saw in `closeout_result.checks`; both review briefs carry his item 1, close-out scoring by (b) with raw time without a stop per position beside the score) deployed at 3:16 PM, group 1 and group 2 PASS in round 3. Both through the off-hours checker from clean clones after the daily summary; clean starts. Rollback v51 by `rollback-v51`, then v50 by `rollback-v50`. Today's mid-day review (run late at Michael's request; the wait fired but its notice was lost after a compaction, hence his new standing rule on waits) held on split (b); the 10:30 close-out's sales came 7.0 to 7.6 s after Alpaca's cancels, which v52's record will now explain. The end-of-day review is running. Still tonight: folder safety stage 1 (apply `1879209`, after the hook-timeout test), then the capped-entries build (Michael's 11:05 AM answers); Friday morning, the option C trial step (KC). Michael's 2:05 PM rule on test runs (totals and failures only, changed files while iterating, full suite per round and before commits and deploys) is in the C2 log and every builder and reviewer prompt.

**Update, 2026-12-03 (7:46 AM CT, Thursday): the documents job is merged** (Michael's item 1 of about 7:15 AM; group 2 PASS in round 5 at `8798e00`, rounds 4 and 5 by his choices (a); merge `819eaa7`). CLAUDE.md went from 62,968 to 30,882 characters: the State lines v10 to v49 and the "Research runs" section moved word for word to `builds/claude-md-archive-1.md`, with the rulings still in force carried in a block; the PROJECT_STATE archive rule added. This file's Current Stage entries from 2026-12-02 (6:25 PM) back to 2026-10-07 moved to `PROJECT_STATE-archive-1.md` (index: one line per paragraph), with two open items carried into Open Issues. The scripts and their byte-for-byte proofs are in `builds/docs-job-2026-12-03/` (the drafts folder named in older entries was removed). CLAUDE.md before: 23.4k tokens by Michael's `/context` of 2026-12-02, 10:09 PM; after: owed, Michael sends it at the next restart. The documents proposal no longer waits; the 5:45 AM entry's "waits for Michael's yes" is superseded. Also today: items 3 and 4 (status line, type check in `npm test`) passed group 2 in round 3 and deploy after the close as v51; folder safety stage 1 is built (`b01997a`, branch `folder-guard-2026-12-03`) and in group 2 round 1, to be applied after the close.

**Update, 2026-12-03 (7:05 AM CT, Thursday): v50 is live (piece b),** deployed at 7:02 AM CT at Michael's instruction of about 7:00 AM, through the off-hours checker from a clean clone of `49b5ca9` (merged as `d137d49`); clean start; today's record still shows exit pairs on and trailing on (uncapped). Rollback v49 by `rollback-v49`. The documents proposal and the folder-safety stage 1 wait for Michael's yes. Waits 15442 and 15444 still running.

Earlier entry, superseded by the paragraph above: **Update, 2026-12-03 (5:45 AM CT, Thursday): v49 is live; piece b is ready for tonight.** Michael's items of 5:00 AM (verbatim in the C2 log): (1) piece b with `exit_pair_not_stored` stored is on `release-2026-12-03-b` at `49b5ca9`, group 1 and group 2 PASS in rounds 1 to 3, to deploy after today's close through the checker (wake set for 3:10 PM CT; rollback v49 by `rollback-v49` at `98f1f16`); (2) the background-output clarification is in CLAUDE.md; (3) the folder-safety proposal is updated and still waits for his yes to stage 1; (4) the documents proposal `builds/c2-proposal-2026-12-03-documents.md` (CLAUDE.md about 23k to about 11.6k tokens, estimate; PROJECT_STATE archive rule and first split) passed group 2 in round 3; drafts in `builds/drafts-2026-12-03-documents/`; nothing applied until he approves the list. Waits: 15442 (`thu-midday`) and 15444 (`thu-eod`) still running.

Earlier entry, superseded by the paragraph above: **Update, 2026-12-03 (1:05 AM CT, Thursday, night session): v49 is live** (`98f1f16`, merged to `main` as `1092268`), deployed at 12:53 AM CT through the off-hours checker (blob `4fbd02c12f64`) from a clean clone; clean start (`worker_started` 12:53:39 AM, `firstEntryMinutesAfterOpen` 10, `closeoutMinutesBeforeClose` 15). v49 = v48 plus pieces a (a stop's cancel report reads `cancelledBy` "Alpaca" only on its first arrival; logging and briefs, live K1 per Michael's item 3), d (`bracket default` before Armed; the stop hint), e (a load-day test) and f (the trail trial tool merged); each passed its groups and the merged release passed three confirmation rounds with both groups. **STOP AND FLAG MICHAEL: piece b** (`pair on` after the close stored for the next trading day, branch `pair-next-2026-12-02`, `d4c9ae9`) passed its own groups but stopped the first merged release at its round 3 (both briefs promise an `exit_pair_not_stored` row the run log never stores); it is out of v49 until he rules (recommended: store the row, a one-line logging change, then re-review). Piece c (the secret-scan follow-up) passed group 2 in round 3 and is the live commit and push scan (`main` `4f61162`). Rollback: v48 by `rollback-v48`. Thursday's record: approved, bracket stop 1% take 2%, no exit pairs, no trailing. Parked for Michael (safer option kept): `pair` refusing a message written before the close; status showing an evening `pair on`; `bracket default` refused while trailing is on, and on load days; the hint after STOP DID NOT COMPLETE; the help trim; the 10-minute push-scan limit; the folder-safety proposal `builds/c2-proposal-2026-12-02-folder-safety.md`. Rule slips tonight, all recorded in the log: a builder read a harness output file under the home folder; a reviewer's throwaway script held a `--no-verify` commit (refused by the permission system before it ran). See the C2 log from "Release round 3: STOP AND FLAG MICHAEL (group 2), piece b out" and "Release v49 deployed at 12:53 AM CT". **Added 1:25 AM:** piece c's test left `tsc` failing on `main`; fixed by `0c95405` (types only, group 2 PASS in round 3), merged; `main` type-clean (guard proposed for Michael: `npm test` runs `tsc` first). Healthchecks up; run log clean since the start; the v48 rollback passes the checker in check-only mode. `trail on uncapped` and `pair on` are accepted any time today before the close (not only before Armed); to cover every entry, before 8:40 AM CT. **Waits running (this session, recorded by process id):** 15442 (`thu-midday`, Thursday's mid-day phase flat, gives up 1:30 PM CT) and 15444 (`thu-eod`, Thursday's summary, gives up 9:00 PM CT); result files in the session scratch folder `waits/`. A restarted session re-creates them per the standing rule.

Earlier entry, superseded by the paragraph above: **Update, 2026-12-02 (9:30 PM CT, Wednesday), HANDOFF for the new session (Michael restarts next). Read the C2 log's last section first ("Handoff before Michael's restart (Wednesday 2026-12-02, about 9:30 PM CT)"). Nothing of this session is running.** v48 is live (the screen's price ceiling; rollback v47 by `rollback-v47`). Michael's decisions of 9:05 PM: piece a gets rounds 4 and 5 in the new session (branch `night-2026-12-02-a` at `b38585e`: a replayed or held cancel report reads "not known", logging only; the untrue sentence corrected; his ruling that a clean one-raise sale counts as a live K1 pass); `pair on` sent after the close is to be stored for the next session (new session, group 2); entry slippage no change now (a capped limit entry in the strategy phase after the slow-fill paper test); stop rounding no change; the hooks exception and the subagent results sentence added to CLAUDE.md word for word. The C2 log was split a fourth time (`builds/build-c2-log-archive-4.md`, byte-for-byte proof). The new session must set Thursday's two waits (mid-day review after the 10:30 close-out, end-of-day review after the 3:05 PM summary); commands, extra items, the round 3 probe's source and the parked list in the handoff. The builder broke the folder rule once tonight: a whole-disk search from `/`, which walks the home folder, ran by accident from an inline shell command (cause not found; macOS may have shown folder prompts; recorded in the C2 log, "A folder-rule break by the builder").

Older "Current Stage" entries (2026-12-02, 6:25 PM, back to the start, 2026-10-07) are in `PROJECT_STATE-archive-1.md`, word for word. Open items found in them are carried word for word into "Open Issues".


## Completed

- **2026-11-21. Strategy run 3, bull market winners revised with 1 minute detail and time of day (research, separate from the stacks).** Read `strategy/runs/strategy-run-3-deliverable.md` (source of record), its page `strategy/runs/strategy-run-3-deliverable.html` and `strategy/runs/strategy-run-3-trajectory.md`. Research input, not financial advice.
- **2026-11-20. Strategy run 2, trading costs and a cost calculator (research, separate from the stacks).** Read `strategy/runs/strategy-run-2-deliverable.md` (source of record), its page `strategy/runs/strategy-run-2-calculator.html` and `strategy/runs/strategy-run-2-trajectory.md`. Research input, not financial or tax advice.
- **2026-11-06. The early wake-up fix reviewed (group 1 round 3 PASS) and deployed as Fly release v12.** Record: `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, "The early wake-up fix" and "Deploy (2026-11-06, 11:57 PM Central".
- **2026-11-06. Release 11 built, reviewed (group 2 PASS; group 1 stopped on item 7 in round 2) and deployed as Fly release v11 with the reserve held at 80, per Michael.** Record: `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, "Michael's decisions after the Friday review" to "Deploy (2026-11-06, 11:41 PM Central".
- **2026-11-06. Friday's session (third load day, v10) reviewed, read only.** Load test holds at 100 orders a minute; six window shares lost their exits to a cancel meeting a fill (caught); the summary missed orders. Record: `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, "Friday 2026-11-06 session review".
- **2026-11-05. Strategy run 1, how past bull market winners behaved, day by day (descriptive research, separate from the stacks).** Read `strategy/runs/strategy-run-1-deliverable.md` (source of record), its page `strategy/runs/strategy-run-1-deliverable.html` and `strategy/runs/strategy-run-1-trajectory.md`. Research input, not financial advice.
- **2026-11-05. The speed release built, reviewed (group 1 PASS in round 3, group 2 PASS) and deployed as Fly release v10.** Record: `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, "Michael's decisions for the speed release" to "Deploy (2026-11-05, 6:11 PM Central".
- **2026-11-05. Thursday's session (second load day, v9) reviewed, read only, from a scheduled run.** Load test inconclusive (peak 86 accepted entries a minute); speed release proposed. Record: `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, "Thursday 2026-11-05 session review".
- **2026-11-04. Release B built, reviewed PASS, deployed as Fly release v9.** Record: `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, "Release B" and "Release B review".
- **2026-11-04. Release A built, reviewed PASS, deployed as Fly release v8.** Record: `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, "Release A" and "Release A review".
- **2026-11-04. Wednesday's session (first load day) reviewed, read only.** Load test inconclusive; close-out false alarm explained; fixes proposed. Record: `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, "Wednesday 2026-11-04 session review".
- **2026-11-03. Build C2 rounds 7 to 9 and load mode.** Tuesday's session reviewed (loss stop at 8:53 AM, flat). Round 9 code deployed as Fly release v6 and load mode as v7, both reviewed PASS. Record: `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, from "Tuesday 2026-11-03 session review" to "Deploys and close-out".
- **2026-11-02. Build C2 release v5 deployed** (the round 5 code, `ac4a576`), after review round 6 of the round 6 fixes (`b764741`) returned CHANGES REQUIRED. Record: `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, "Round 6 fixes" and "Review round 6".
- **2026-11-02. Build C closed.** First paper session run and reviewed from the database, Fly logs and Discord; heartbeat stop and recovery test passed again. Faults and fixes: `builds/build-c-log.md` (closing section) and `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md` (Job 1).
- **2026-10-08. Run 1, scope the stack.** Research and recommendation only. Read `runs/run-1-deliverable.md` (the source of record), `runs/run-1-deliverable.html` (an interactive view of the same content) and `runs/run-1-trajectory.md` (how it was reached, with a self-assessment). Five architectures were compared against seven weighted criteria, from 204 live sources accessed that day. The run's strongest pick is option D, a hybrid: a small always-on program for live prices, the settled cash ledger and orders, with Claude on top as the research layer. The lead is thin and conditional, and the deliverable's section 6 says what would overturn it. This is research input for a human decision, never an instruction to act.
- **2026-10-09. Run 2, scope the stack again with changed context.** Research and recommendation only. Read `runs/run-2-deliverable.md` (the source of record), `runs/run-2-deliverable.html` (an interactive view of the same content) and `runs/run-2-trajectory.md` (how it was reached, with a self-assessment). Five architectures were compared against eight re-derived criteria, from 281 dated sources (170 opened that day, 111 reused from run 1 with their original date). The run's strongest pick is option F: a scheduled core on the Relii stack (Supabase timer and functions, Vercel screen) that fetches prices, applies fixed rules and limits and sends orders, with Claude on top as the research layer. It ties with run 1's pick, option D, at 3.80 of 5, and is chosen on a stated tie-break. The deliverable's section 6 says what would overturn it. This is research input for a human decision, never an instruction to act.
- **2026-10-13. Run 3, describe the strongest stacks.** Research and recommendation only. Read `runs/run-3-deliverable.md` (the source of record), `runs/run-3-deliverable.html` (an interactive view of the same content) and `runs/run-3-trajectory.md` (how it was reached, with a self-assessment). Four architectures were scored under both drivers (Claude, or software Claude Code writes) against seven criteria, from 130 dated sources (96 opened that day, 34 reused). The strongest pick is option B, the scheduled web app on the Relii stack. It is tied on the arithmetic with option D (always-on worker plus Claude): each is first or within 0.10 of first in 10 of 16 rankings across weightings. B is chosen on a stated judgment (cheaper to be wrong about before a strategy exists), and section 12 says what evidence would make D or C the pick. Two brokers pass every requirement: Tradier and Alpaca. This is research input for a human decision, never an instruction to act.
- **2026-10-28. Run 3 correction.** Read the correction block at the top of `runs/run-3-deliverable.md` and `runs/run-3-correction-trajectory.md`. Option C's on-demand and flexibility scores rose from 3 to 5 under both drivers, and C's and D's Claude-driver target from 4 to 5. The pick changed from B (tied with D) to C, the always-on worker: software C 4.25, D 4.10, B 4.00; Claude C 3.60, D 3.45, B 3.35. C is first or within 0.10 of first in all 16 rankings. The deliverable and its page were corrected in place and browser-tested. `CLAUDE.md`'s Supabase line now says Micro compute in `us-west-2`. A second commit the same day applied the owner's ruling on section 12, item 6: "hosted code proves hard to manage" lowers ease of running for B, C, D and F, giving software C 4.10, D 3.95, B 3.85, F 3.70 and Claude C 3.45, D 3.45, B 3.20, F 3.05. The base pick is unchanged. This is research input for a human decision, never an instruction to act.
- **2026-10-28. Run 4, choose the messaging app.** Research and recommendation only. Read `runs/run-4-deliverable.md` (the source of record), the Messaging tab of `runs/run-3-deliverable.html`, and `runs/run-4-trajectory.md` (how it was reached, with a self-assessment). Four apps scored against eight criteria, free tier limits weighted highest (30 of 100), from 77 sources dated that day (73 opened, 4 seen only as search summaries and marked). Strongest pick: Discord on its free plan (4.53), then Telegram (4.28), Matrix (3.63), Slack (2.96); Discord first in 8 of 8 weightings. Run 3's markdown and page updated in place, with a dated "Update, run 4" block under the title. Nothing was created at any vendor. This is research input for a human decision, never an instruction to act.
- **2026-10-28. Run 5, choose the messaging app with every source read first hand.** Research and recommendation only. Read `runs/run-5-deliverable.md` (the source of record), the Messaging tab of `runs/run-3-deliverable.html`, and `runs/run-5-trajectory.md`. Six apps scored by script against nine criteria (free tier limits 28 of 100, encryption 5) from 89 sources, all opened on 2026-10-28. Strongest pick: Discord on its free plan (4.50), then Telegram (4.18). Run 3's markdown gained one line pointing to run 5; its page was rebuilt and browser-tested. Nothing was created at any vendor. This is research input for a human decision, never an instruction to act.
- **2026-10-30. Build C, piece 1: foundations.** `CLAUDE.md` override and Tech stack section, `.claude/agents/build-reviewer.md` (byte-exact from the brief), `.gitignore` re-including `.claude/agents/`, `scripts/secret-scan.mjs` with a pre-commit hook, folder layout under `stacks/cyrus/`, stack C's Healthchecks check, read-only smoke checks of Alpaca paper and Discord. Record: `builds/build-c-log.md`, section "Piece 1: foundations". Paper only.
- **2026-10-30. Build C, piece 2: worker skeleton.** Settings with a paper-only guard (the trading host is a constant, live-shaped keys refused), secret-hiding logger, Discord webhook poster, Healthchecks pinger, test setup, 16 passing tests. Record: `builds/build-c-log.md`, section "Piece 2".
- **2026-10-30. Build C, piece 4: Alpaca paper connection.** Paper-only trading client, entries always carry a protective stop at Alpaca and are safe to retry, data client with the feed as a setting, 29 passing tests. Paper check: the paper server honours borrowing cap 1 and long only (account left at cap 1, long only); one 1-share SPY round trip proved entry, held stop, duplicate-id safety and close-out. Review status: see the log, section "Piece 4". Record: `builds/build-c-log.md`.
- **2026-10-30. Build C, piece 4 review and piece 5.** Piece 4 passed review in round 2 (round 1 found that the client could re-allow shorting; fixed). Piece 5: universe from Nasdaq Trader files, placeholder daily screen on consolidated history, live trade stream with the feed as a setting. Record: `builds/build-c-log.md`, sections "Piece 4 review" and "Piece 5".
- **2026-10-30. Build C, secret scan rework.** Root cause of the piece 2 push refusal: a per-line exemption marker. Removed; rules broader than the known vendor formats (GitHub publishes no regular expressions and lists nothing for Alpaca or Healthchecks); a test runs the real hook against 15 realistic tokens. Record: `builds/build-c-log.md`, "Follow-up on the piece 2 push refusal".
- **2026-10-30. Build C, pieces 3, 6, 7, 8, 9 (prepared).** Database code and schema file, Discord bot and commands with the morning limits flow, strategy, order gate, close-out, summary, scheduler, entry point, Docker and Fly files. Record: `builds/build-c-log.md`, sections "Piece 3" to "Piece 9".
- **2026-10-09. `.gitignore` extended.** It now holds `.DS_Store`, `.claude/` and `.playwright-mcp/`.
- **2026-10-08. Git wired.** Local folder tracks `origin/main` on the private GitHub repo. `.gitignore` holds `.DS_Store`.

## Open Issues

**Carried from the archived "Current Stage" entries (2026-12-03 documents job; each copied word for word, with the builder's note on what has been done since):**

- From "Update, 2026-12-01 (11:20 AM CT, Tuesday), HANDOFF for the new session": "6. Standing backlog, not started: `bracket default`; a reply when `stop` has extra words ("Did you mean bracket stop ...?"); the v44 review notes; the limits post naming holidays and early closes; the `pair on` after-close reply gap; merging the trial tool to `main` (it passed; `trail-trials-2026-11-30`); section 12 of Monday's end-of-day review; one test before the tool changes again (`k1Why`, "a raise did not take effect")." Builder's note (2026-12-03): done since, in v49: `bracket default`, the reply to `stop` with extra words, the limits post naming holidays and early closes (piece a), the trial tool merged; the `pair on` after-close gap is piece b (shipped in v50 at 7:02 AM CT on 2026-12-03). Still open: the v44 review notes; section 12 of Monday's end-of-day review; and the `k1Why` test, owed before the next change to the trial tool (group 1's round 7 mutation in `k1Why` and the fallback "a raise did not take effect" in `tools/trail-trials-judge.mjs` are covered by no test; the tool is not changing for now, by Michael's decisions on the trial rerun of 2026-12-02).
- From "Update, 2026-11-24 (3:10 PM CT, Tuesday)": "Open question for Michael (from group 1, older than this build): once a newer entry opens on a symbol, an older remainder's unprotected shares stop being watched." Builder's note (2026-12-03): the builder found no later ruling on it; kept open for Michael.

Raised by build C on 2026-10-30 (owner's design point, to revisit before any real money): when a carried position is found, the stack sells everything, including today's own positions, and cancels their stops; the owner may want only the unexpected position sold. See `builds/build-c-log.md`, "Michael's decisions after review round 3".

Raised by run 1 on 2026-10-08. Each is quoted and sourced in the run 1 deliverable. None is resolved.

- **Anthropic's terms and a securities agent.** The Consumer Terms that govern a Max plan list relying on the service "to buy or sell securities" or to "receive advice about securities" among prohibited uses. Whether a personal research or trading agent is permitted on a Max plan, and whether the answer differs on the pay-as-you-go API, needs an answer from Anthropic in writing. See the deliverable, section 4.0.1 and section 7.
- **Market data licensing for a program.** Whether a personal program reading prices counts as "non-display use", and what that costs, is unsettled. See section 4.0.1.
- **Schwab's interface.** How long its sign-in lasts and whether it reports settled cash rest on community sources only. See section 4.0.2, category 8.
- **Two items left out of the run 1 commit on purpose.** `.claude/settings.local.json` (a per-machine settings file) and `.playwright-mcp/` (scratch snapshots written by the browser tool). The owner may want both added to `.gitignore`. See the trajectory, decisions D1 and D6.
- **The HTML was filled in partly by script.** Footnote numbers and source records were inserted mechanically. See the trajectory, decision D21, for the owner to rule on.

Raised by run 2 on 2026-10-09. Each is quoted and sourced in the run 2 deliverable. None is resolved.

- **Perpetual contracts for a U.S. resident.** Every onchain venue read (Hyperliquid, trade.xyz, Lighter, Ostium) bars U.S. residents in its own terms, and Liquid defers to them. The one lawful live route found is an index contract at Kalshi, a U.S. regulated exchange, with the money held at a futures broker, not in a wallet. Single stock contracts are filed and pending, the earliest dated November 2, 2026. Whether software can trade there for a retail customer is not verified. See the run 2 deliverable, sections 1.2 and 4.0.1 D.
- **Three readings of the brief that are the run's, not the owner's.** That an index contract counts as "tracking U.S. equities", that a look-alike index is acceptable, and that "futures are out" means dated futures. See section 4.0.1 D and section 7.
- **Which day trading rule a broker applies.** The rule that replaced the pattern day trader rule lets brokers keep the old one until October 20, 2027. Interactive Brokers is mixed and Tradier is unconfirmed. See section 4.0.1 B.
- **Anthropic's terms and an agent that acts alone.** Still open from run 1, now sharper: the Usage Policy effective November 12, 2026 requires review by a qualified person "before it is used to implement a decision" and excludes "applying a fixed rule". Whether a setting Claude writes is a fixed rule is not answered by the text. See section 4.0.1 F and section 7.
- **A helper sent the owner's email address to sec.gov.** Two requests by a research helper in run 2 carried it in a request header. Not asked for, not approved, cannot be undone, not repeated, and in no file. See the run 2 trajectory, section 2 step 16 and section 6.
- **Resolved from run 1:** the two items left out of the run 1 commit are now in `.gitignore`, and the owner approved filling the HTML's footnote numbers and source records by script.

Raised by run 3 on 2026-10-13. Each is quoted and sourced in the run 3 deliverable. None is resolved.

- **Anthropic's "qualified person".** The Usage Policy effective November 12, 2026 requires review by "A qualified person" before a personalized buy or sell recommendation "is used to implement a decision". No Anthropic text says whether the account owner can be that person. Twelve yes or no questions for Anthropic are listed in the deliverable, section 11.3.
- **Which terms govern the Max plan's 100 dollar monthly API credit** is not stated. It decides whether a Claude driver or research layer can run inside the credit.
- **Program use of market data.** Whether Tradier's and Alpaca's terms, and the exchanges', let the owner's own program use real-time data with no person watching is not found either way.
- **Supabase "nano".** Resolved 2026-10-28: the owner ruled in the correction brief, and `CLAUDE.md` now says Micro compute in `us-west-2` (Oregon).
- **Playwright did not connect** during run 3. Resolved 2026-10-28: it connected for the run 3 correction.
- **Helpers sent a generic browser identification string** in some requests (no personal information in it). Recorded in the run 3 trajectory, section 2, steps 14 and 16, for the owner to rule on.
- **Resolved from run 2:** which day trading rule Tradier applies (new, for all accounts, from June 4, 2026), and tastytrade (new, confirmed). Interactive Brokers is still not settled. Perpetual contracts are out of scope by the owner's ruling.

Raised by run 4 on 2026-10-28. Each is sourced in the run 4 deliverable. None is resolved.

- **Does Discord hold phone alerts while its desktop app is open?** Only community posts say so. A confirmed holdback makes Discord and Telegram a tie. A five-minute test settles it once a Discord account exists (run 4 deliverable, section 6, item 1).
- **Does Discord keep free server history forever?** No vendor page limits it, and none promises it. A cap would make Telegram the pick (item 5).
- **How many bot applications one Discord account may own** is not published. Two stacks need two.
- **Run 3's Sources tab scrolls sideways on a phone** (long web addresses). It predates run 4 and was left unchanged; a one-line style fix is available if the owner wants it.

Raised by run 5 on 2026-10-28. Each is sourced in the run 5 deliverable. None is resolved.

- **Discord desktop holdback** is still untested (no source was read for it in run 5). The five-minute test in run 5, section 5, settles it once an account exists.
- **Bot applications per Discord account** are still not published. Two stacks need two.
- **Signal's "auto-messaging" clause** may or may not cover a personal alert bot; only Signal can say.
- **Resolved from run 4:** Discord free history (kept for the account's life, no message limit named; an account idle two years may be deleted) and whether a bot can read Michael's messages (yes, by a toggle under 10,000 users, with direct messages and mentions readable regardless). Run 3's Sources tab now wraps at phone width.

## Decisions


| Date       | Decision                                      | Why                                                            |
| ---------- | --------------------------------------------- | -------------------------------------------------------------- |
| 2026-10-07 | The agent is for the owner's own trading only | Owner's statement at project setup                             |
| 2026-10-07 | Stack deliberately left unscoped              | Connector-native and web-app approaches have not been compared |
| 2026-10-08 | Work proceeds as research runs, each with an auditable trajectory | The owner's iteration method: review the output and the trail, change one lever, compare the next run to the last |
| 2026-10-08 | Run 1 is stack scoping only, public-market research, no strategy | Keeps the first run falsifiable and the stack decision clean |
| 2026-10-08 | Private GitHub repo `mtbanta/sib-tech` created, wired during run 1 | Offsite trail and run-to-run diffs |
| 2026-10-08 | Cost is banded by research, not capped in advance | A ceiling given up front silently deletes options before they are researched |
| 2026-10-09 | Run 2 changes one lever, context: the owner's answers to run 1's open questions and several changed requirements | Run 1 had to hedge across every possibility because the answers were the owner's to give |
| 2026-10-09 | Run 1 sources may be reused with their original access dates, and the HTML's footnote numbers and source records may be filled in by script | Owner's ruling in the run 2 brief |

| 2026-10-13 | Run 3 changes two levers, context and instructions, as a stated exception | The owner's answers removed scope (perpetual contracts out), and the new instruction sections are visible on their own |
| 2026-10-13 | Perpetual contracts out entirely; one broker; consolidated real-time data required; a new margin account | Owner's answers in the run 3 brief |
| 2026-10-13 | Estimates (build hours, monthly cost) may be given before a stack is chosen | Owner reversed the earlier ruling in the run 3 brief |
| 2026-10-28 | If Supabase is used, it is Micro compute in `us-west-2` (Oregon), not "nano" | Supabase bills Nano at the Micro price on paid plans (run 3 deliverable, section 13, item 6). Owner's ruling in the correction brief |
| 2026-10-29 | Build two stacks, C (cyrus, always-on worker on Fly.io, Supabase, Alpaca paper, Discord, Healthchecks.io) then D (dexter), and compare them in paper trading. Paper money only | Michael's ruling in the build C brief (`builds/build-c-brief.md`) |
| 2026-10-29 | Piece 0 recommendation: one Alpaca login and one Discord account per stack, stack C's on cyrus@sib-tech.co; sharing an Alpaca login only if two live streams are allowed and Alpaca confirms in writing | `builds/build-c-log.md`, Q4. Michael's rulings allow sharing only to avoid a second paid plan |
| 2026-10-28 | Section 12, item 6 lowers ease of running for every option that runs hosted code (B, C, D and F), not only B | The same fact gets the same score in every option. Owner's ruling after the run 3 correction |
| 2026-10-30 | Paper test runs on Alpaca's free IEX feed; the feed is a setting (`ALPACA_DATA_FEED`) so `sip` is a later configuration change. No Algo Trader Plus, no live account | Alpaca support: a paper-only login gets IEX only, even with the plan. Owner's ruling. Relaxes the brief's consolidated data requirement |
| 2026-10-30 | One Discord account (cyrus@sib-tech.co) for both stacks, a separate private server and a separate bot application per stack; stack C accepts commands only from its own server, command channel and the owner's user id | Owner's ruling. Reverses piece 0's one-account-per-stack recommendation |
| 2026-10-30 | Stack C's Supabase project is created with the Supabase command line tool in the owner's existing organization, West US (Oregon), Micro compute | Owner's ruling (option 1 of piece 0) |
| 2026-10-30 | Stack D will use its own 20,000 dollar paper account under the same Alpaca login; nothing for D now | Alpaca confirmed one plan covers every paper account under one login. Owner's ruling |
| 2026-10-30 | Passwords are kept in Google Password Manager, not Apple Passwords | Owner's ruling; repo mentions updated, the verbatim brief left as saved |
| 2026-10-30 | Stack C is written in TypeScript on Node 24 with few dependencies | Builder's choice (owner is a non-coder): current runtime, runs TypeScript directly, built-in WebSocket and test runner. System Python 3.9 is past end of life |



## Runs

Research runs, oldest first. **Lever** is the one thing changed from the previous run: context, workspace, or instructions. Run 1 has no lever because there is no previous run.

| Run | Date | Lever changed | Outcome |
| :---- | :---- | :---- | :---- |
| 1 | 2026-10-08 | n/a, first run | Deliverable, trajectory and index written. Stack scoped, not decided. Five architectures compared from 204 dated sources. Strongest by the run's weights: option D, hybrid of an always-on worker plus Claude as the research layer, 3.85 of 5, a thin and conditional lead. Standard self-assessed as met with stated weaknesses (see the trajectory, section 6). |

| 2 | 2026-10-09 | context (Michael's answers and changed requirements) | Deliverable, trajectory and index written. Stack scoped, not decided. Five architectures compared from 281 dated sources (170 new, 111 reused). Strongest by the run's weights: option F, a scheduled core on the Relii stack plus Claude as the research layer, 3.80 of 5, tied with run 1's option D and chosen on a stated tie-break. The scheduled web app alone is 3.70. Perpetual contracts: onchain venues bar U.S. residents, one lawful index contract is live, single stocks are pending. Standard self-assessed as met with stated weaknesses (see the trajectory, section 6). |

| 3 | 2026-10-13 | context and instructions | Deliverable, trajectory and index written. Stack described, not decided. Four options scored under both drivers from 130 dated sources (96 new, 34 reused). Strongest pick: option B, scheduled web app on the Relii stack, 4.00 (software driver) and 3.35 (Claude driver), tied on the arithmetic with option D (4.10 and 3.30) and chosen on a stated judgment. Brokers passing every requirement: Tradier and Alpaca. Cheapest workable B setup 145 dollars a month, 125 of it already paid. Standard self-assessed as met with stated weaknesses (see the trajectory, section 6). |

| 3 correction | 2026-10-28 | none (a correction: option C's on-demand and flexibility scoring, plus a full score audit) | Deliverable and page corrected in place and browser-tested; trajectory and index written. Pick changed from B (tied with D) to C, the always-on worker: software C 4.25, D 4.10, B 4.00, F 3.85; Claude C 3.60, D 3.45, B 3.35, F 3.20. Two inconsistencies fixed: C's on-demand and flexibility (3 to 5) and C's and D's Claude-driver target (4 to 5). Self-assessed as met, with the audit being one session's reading (see the correction trajectory, section 6). Follow-up commit, owner's ruling: item 6 applied to all four options; C first under the software driver (4.10), tied with D under the Claude driver (3.45). |

| 4 | 2026-10-28 | instructions (new question: the messaging app) | Deliverable, trajectory and index written; run 3's deliverable and page updated in place and browser-tested, with a new Messaging tab. Four apps scored by script against eight criteria (free tier limits 30 of 100) from 77 sources dated 2026-10-28 (73 opened, 4 search summaries only). Strongest pick: Discord, free plan, 4.53; Telegram 4.28; Matrix on Element 3.63; Slack free 2.96. A first scoring tie (Telegram 4.43, Discord 4.41) was audited before any conclusion: three score bases were made consistent (push, the command route behind security, Telegram's 24 hour message hold). One fact alone would make Telegram the pick: Discord capping free history or blocking bots from reading messages. Standard self-assessed as met with stated weaknesses (see the trajectory, section 6). |

| 5 | 2026-10-28 | context and instructions (Signal added, encryption preferred, every source read first hand) | Deliverable, trajectory and index written; run 3's page rebuilt (Messaging tab from run 5, Sources tab fixed at phone width) and browser-tested; run 3's markdown gained a one-line note. Six apps scored by script against nine criteria from 89 sources, all opened 2026-10-28. Strongest pick unchanged: Discord, free plan, 4.50; Telegram 4.18; Matrix on Element 3.51; Google Chat 3.38; Signal 2.97; Slack free 2.88. Two facts alone would make Telegram the pick: Discord capping history, or gating message reading for small bots with no direct message exception. Standard self-assessed as met with stated weaknesses (see the trajectory, section 6). |

The full record of each run lives in `runs/`. This table is the index you read first.

## Next Steps

**As of 2026-12-02 (9:30 PM CT, handoff):** (1) set the two waits for Thursday 2026-12-03 and run the mid-day and end-of-day reviews when they fire, with the extra items (C2 log, "Handoff before Michael's restart (Wednesday 2026-12-02, about 9:30 PM CT)"; the script's source is in archive 4's 4:15 PM handoff); watch the first 8:40 AM entries and the first screen with the price ceiling. (2) Piece a, rounds 4 and 5 (Michael's yes of 9:05 PM), then the `pair on` after the close stored for the next session (group 2); deploy only what passes both groups, outside market hours, through the checker from a clean clone. (3) Parked items in that handoff. The 4:15 PM paragraph below is superseded by this one.

**As of 2026-12-02 (4:15 PM CT, handoff):** (1) set the two waits for Thursday 2026-12-03 and run the mid-day and end-of-day reviews when they fire (C2 log, "Handoff before Michael's restart (Wednesday 2026-12-02, 4:15 PM CT)", which gives the commands and the script); watch the first 8:40 AM first entry and the trail's second day. (2) Parked for Michael, nothing built: the cutoff on a load day whose window was switched off (still 8:35); a worker test for break M8 (tests only); three logging findings from Wednesday's end-of-day review; slow-fill option C only after its paper test; item 3 of 2026-11-25 held; the briefs' note on the log's files. (3) The stack stays frozen except bug fixes and what the paper tests show is needed; the next phase is the trading strategy (Michael, 2026-11-17).

**Near-term list (Michael, 2026-11-20, not built yet):**
- **The carried-position sale gives way to any running close-out**, so only one sale path runs at a time (Michael's words: "the carried-position sale gives way to any running close-out, so only one sale path runs at a time"). Today the carried sale's start checks `closingOut`, which the mid-day and afternoon close-outs never set, so it can run beside them (true on v34 too; group 1's note on the close-out timer, round 2). Money-touching: built and reviewed (group 1 and group 2) when Michael schedules it, not tonight.
- C: **live in v35 (deployed 2026-11-20, 3:08 PM CT)**: the regular close-out at 2:30 PM on Monday 2026-11-23 only (Michael, 2026-11-20 afternoon; `CLOSEOUT_MINUTES_BEFORE_CLOSE` 30 in `fly.toml`), to see whether Alpaca's hold on market sales follows the clock; Monday's end-of-day review compares it with this week's 2:45 close-outs; back to 15 in an off-hours deploy after Monday's close unless Michael chooses the permanent time first (nothing in the code is tied to the date).
- The OCO replacement protection for remainders (proposal of 2026-11-19, for Michael's decision).

As of 2026-11-12 (5 AM Central): v19 runs. **Tonight's list (Michael, 2026-11-12, 5 AM):** a time limit on the held-back 5 minute "no protective stop" alert (group 2 round 3's suggestion), proposed before any code (see the C2 log, "Michael's requests of 2026-11-12"). The mid-day review reports the fast sale's count, request cost and effect on remaining requests (`builds/midday-review-brief.md`).

As of 2026-11-06 (11:45 PM Central): v11 runs.

000000. **Monday 2026-11-09 and after:** Monday's review at 3:15 PM (`builds/monday-review-brief.md`; release v12; Michael's pass rule with his dip ruling). Then a proposal (no code until approved) for lighter polling in the flatten command and a larger loss-stop retry budget after the stop fires (see the C2 log, "Michael's decisions after the scaled reserve's round 4"). The scaled reserve is dropped (reserve fixed at 80).

00000. Done 2026-11-07 (the wake-up fix deployed as v12; the scaled reserve dropped). **Before 7:30 AM Monday 2026-11-09:** the early wake-up fix (Michael's "Both"): early wake-ups in the sell path and the close-out skip their extra look when Alpaca's budget is near the reserve, fewer wakes per wait, a flatten test with spread update timing at 1 to 30 positions; a third group 1 review; deploy only if it passes (and the scaled reserve only if that test shows it holds). Then Monday's review at 3:15 PM per `builds/monday-review-brief.md`.

0000. Done 2026-11-06 (release 11, see 00000). **After Friday 2026-11-06's review (Michael decides; nothing built):** (a) a fix for finding 5.1 before the next load day (recommended: sell at once when the live updates show a filled entry's take-profit and stop both cancelled, not by the stack; or market entries on load days; or keep v10 as is); (b) the summary's lookups (every missing entry, no 50 cap, plus missing sells, or figures from Alpaca's fills); (c) hand each stop-gap sale to the meter when it is sent (a small change in `risk.ts` and `sells.ts`, money-touching files); (d) the shadow estimate's positions from the same moment as the cash, then another shadow day; the 5 second account read stays. Michael's open questions (2) and (3) below: the backoff was not exercised Friday, and the shadow estimate is not ready. Monday 2026-11-09's limits wait for Michael (normal day unless `load on` before 7:45 AM). Details: C2 log, "Friday 2026-11-06 session review".

000. Done 2026-11-06 (reviewed, see 0000). **Friday 2026-11-06:** Michael approves the limits and decides `load on` before 7:45 AM (consider `trades 80`: the replay estimates about 193 requests a minute at 100, 163 at 80). After the session, review it, measuring what the C2 log's deploy section lists (limit brackets accepted, fill and cancel times, the entry wait, the 3 second remainder sales and their stop-gap line, the shadow loss-stop difference, database close times, requests a minute, Discord volume). **Michael's questions from the speed release:** (1) answered 2026-11-05 evening: a load day passes on **accepted orders a minute**; filled entries a minute are reported alongside with a separate note and do not decide the verdict (rule in the C2 log, "Michael's ruling on the load-day pass rule"); (2) extend the 3 second refusal backoff to normal days; (3) after a shadow day, let the loss-stop estimate trigger and move the account read to 15 seconds (item 5's second half). Logged non-blocking review notes are in the C2 log's three round sections and the group 2 section.

00. Done 2026-11-05 (the speed release, v10). Earlier text: **Michael decides on the speed release** (`builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, "Thursday 2026-11-05 session review", section 5): items 1 to 10, the time limit (remove, recommended, or 1 cent above the stop, untested), the remainder grace (5 seconds, recommended, or 3), the window's take-profit (1 or 2 cents), and whether the next load day waits for it. All money-touching except the logging: no code until he approves. Friday 2026-11-06's limits wait for him; Friday is a normal day unless he types `load on` before 7:45 AM.

0. **Done 2026-11-04 (releases A and B deployed, v8 and v9). Thursday: review the second load day against the same pass/fail rule, including the stream's frees, the time limit's outcomes and Fly's CPU in the window. Review notes for Michael's decision (money-touching, no code without approval): release B notes 1 (time limit under `stop`) and 2 (time limit after `load off`); release A note 3 is in the proposals below.** Earlier text: Michael decides on the five proposed fixes in `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, "Wednesday 2026-11-04 session review", "Proposed fixes":
   1. sell the shares left without a stop after a partial take-profit;
   2. no NOT FLAT while the close-out's own sells are working;
   3. one close-out per day;
   4. check Alpaca's order listing against the stored entries;
   5. logging and wording.
   Items 1 to 4 are money-touching: nothing is built until he approves. A read-only check of Tuesday's brackets for the missing-stop gap is offered first. Also his call: whether and how to retest 100 entries a minute (the placeholder topped out at about 45). Thursday's limits wait for his approval, items 1 to 3 below still stand, and item 4 (the load day) ran on 2026-11-04.

**Proposals for later (Michael, 2026-11-04 evening). The first two were built in the speed release (v10); the third still stands. Each is proposed to Michael first under the standing rule:**
- **Live order updates on normal days.** Use release B's `trade_updates` listener on normal days too, so release A's fix 1 reacts to a cancelled stop within about a second instead of 5 to 10 seconds plus a sync.
- **The daily loss stop goes first.** Its sale always goes ahead of a remainder sale (release A's fix 1) in the one-at-a-time sale queue. Release A's review measured a wait of up to about 20 seconds behind one.
- **No emergency NOT FLAT after 3:00 for sells sent before the close.** The emergency close-out calls the close-out without the close time, so its wait is capped at 60 seconds and can run past 3:00 (release A review, note 3).

Done, superseded by item 0 above: **Wednesday 2026-11-04:** Michael types `resume`, decides `load on` (before 7:45 AM) and approves the limits. After the session, review it, and the load window separately if it was a load day. Judge the request budget by the pass/fail rule in the log ("Load mode proposal", item 8). Also pending from the load mode review: Michael to confirm that a `load off` on the trading-day morning **before** the 7:45 AM screen should give a normal day (the builder's reading); and the logged message-text notes (the Armed message on an `ended` day, a repeated part after a failed split post).


**For after Wednesday 2026-11-04's session, not before (Michael, 2026-11-03). No code changes for these until then; under the standing rule, each is proposed to Michael first:**

1. **Faster order check.** Run the order sync (the missing-exit check, which sells a position left without a protective stop, plus the record update) more often than every 30 seconds, inside the request budget. Propose an interval with its request math before coding. Starting figures: each sync costs at least 2 requests (the day's order list, 1 page per 500 orders, and the positions), plus the sweep while stopped. The worker's other standing work is about 35 a minute, the loss stop and its retries at most 60, and the governor keeps 80 in reserve.
2. **The reviewer's round 9 note.** A plain `stop` sent after the loss stop has fired, or a `resume` while Alpaca still refuses sales, hands the selling back from the loss stop's budgeted retry to the missing-exit check, one liquidation per position, which brings back v5's request load when many positions cannot be sold. Propose a fix.
3. **Wording, from Michael's 10:31 AM note.** A `resume` sent while the day's loss is over the limit should reply that the stop stays on until the next trading day, not "Stop cleared". When the account is already flat, the loss stop message should not say "sold everything".
   - **Also (Michael, 2026-11-03 evening):** when one message holds several limit commands, the bot repeats the full five-line limits list after every line. Consolidate it: one short line per command (for example "position 500: noted"), then the full list once at the end, showing what is decided and what is still waiting. Wording only; proposed first under the standing rule if it touches the limits flow's code paths.
4. **A load day on Alpaca paper, proposed to Michael first (no code until he approves).** Aim: actually reach 100 entries a minute for about 15 minutes. The proposal must cover:
   - **Churn:** how the placeholder churns (hold times, which of the 30 live symbols).
   - **Position size:** small enough that spread and fees cannot trip the loss stop.
   - **Measurements:** requests a minute from the 5-minute logs, the lowest remaining stock, any rate-limit errors, decision-to-acceptance times, fees, and the close-out.
   - **Expected cost** in dollars.
   - **What result would show the 200-a-minute budget does not hold.**

   Starting estimates from Tuesday's data, to be worked through properly in the proposal:
   - The gate allows one position per symbol at a time, so 100 entries a minute across 30 symbols needs an average hold under about 18 seconds.
   - Tuesday's trading cost (spread, slippage, the stale free price) was about 0.27 percent of each round trip's value (about 397 dollars on 145,600 dollars of sales). About 1,500 entries in 15 minutes then needs positions of roughly 75 dollars or less to keep that cost near 300 dollars, under the 500 dollar loss stop.
   - SEC fee on about 110,000 dollars of sales: about 2.30 dollars.
   - **Whole shares only (added 2026-11-03).** A 75 dollar position cannot buy one share of anything priced above 75 dollars, and Alpaca does not appear to allow fractional shares with our entry order (a bracket order carrying the stop and the take-profit). Alpaca's documentation lists fractional shares only for simple market, limit, stop and stop-limit day orders, and its forum shows bracket orders with fractional shares failing (2021 to 2026) with no staff answer saying otherwise. Not confirmed by a test order; one paper probe on the load day, with Michael's approval, would settle it. Sources and the two options (a list of 30 symbols well under 75 dollars, recommended, or a larger position size with the cost math redone) are in `builds/build-c2-log.md` or `builds/build-c2-log-archive-1.md`, "Load day: whole shares". **Michael chose option A on 2026-11-03:** a live list of 30 symbols priced well under 75 dollars, positions at most 75 dollars, expected cost about 180 to 360 dollars (central about 225) under the 500 dollar loss stop. The full proposal (churn and hold times, the screen change, measurements, the failure criterion) still comes to him for approval after Wednesday's session, before any code.

As of 2026-11-02 (night), after build C2 round 6 and the deploy of release v5 (superseded by the block above):

1. Done (close-out, about 10 PM Central): Tuesday's limits are approved (position 2000, loss 500, trades 100 a minute, cap 1). Michael rotated the Fly token and revoked the old one; the new one works. v5 runs Tuesday unchanged. After Tuesday's close: review the session, fix round 6's start-up finding in `b764741`, then a fresh review round before any deploy.
2. Tuesday runs on release v5 (the round 5 code, `ac4a576`): trades per minute, the busy placeholder with bracket entries, the checked sell path and rebuilt close-out, the loss stop on its own schedule, the unsaved-stop memory and the Discord-read catch. It still has the three round 5 findings (no query time limit or watchdog; the loss stop sale waits on the flag write; a failed day read switches the loss stop off).
3. **After Tuesday's close, Michael decides on the round 6 code** (`b764741`): fix the migration finding (arming and prices wait for the migration, or commands keep being read) and the cheap non-blocking notes, then a review round, then deploy. See the C2 log, "Review round 6".
4. First C2 trading day (Tuesday): read `status=open&nested=true` once while a bracket position is held and record whether Alpaca lists the filled entry with its live exits, and whether `qty_available` appears on a position. Also whether Alpaca's portfolio history shows the current minute during the session (the round 6 restart check relies on it).
5. Fly token: rotated by Michael on 2026-11-02, old one revoked (closed).
6. Hard stops stay: nothing toward real money, the 100 orders a minute ceiling, no new paid plan, nothing touching stack D.

Earlier entry, superseded by the list above:

As of 2026-11-02 (late night), after build C2 round 5:

1. Tuesday 2026-11-03 runs on release v4 (old-format limits request, old strategy, close-out that relies on the order sync; the account should end flat). Michael approves Tuesday's limits as usual.
2. **After Tuesday's close, Michael and the builder revisit the C2 design.** Starting list: add `query_timeout` and `keepAlive` to the database pool and a watchdog for a pass that runs too long; wrap `ensureDay` and fall back to the last day record in memory, and let the loss stop check equity even when the stop flag cannot be read; do not wait on the stop-flag write, the alert or the event before the loss stop sells; retry an unsaved stop's write on every loss-stop pass; then a fresh review.
3. First C2 trading day: read `status=open&nested=true` once while a bracket position is held and record whether Alpaca lists the filled entry with its live exits, and whether `qty_available` appears on a position.
4. Michael may rotate the Fly token (part of it was echoed into the builder's terminal once).
5. Hard stops stay: nothing toward real money, the 100 orders a minute ceiling, no new paid plan, nothing touching stack D.

Earlier entry, superseded by the list above:

As of 2026-11-02 (late night), after build C2 round 4:

1. **Michael decides:** (a) a further review round on the prepared fixes (round 5), then deploy C2; (b) deploy the prepared fixes unreviewed; (c) keep v4 for Tuesday and continue after. Under v4 both loss stop weaknesses remain (C2 log, last section). The builder has stopped.
2. First C2 trading day, when C2 is eventually deployed: read `status=open&nested=true` once while a bracket position is held and record whether Alpaca lists the filled entry with its live exits, and whether `qty_available` appears on a position.
3. Hard stops stay: nothing toward real money, the 100 orders a minute ceiling, no new paid plan, nothing touching stack D.

Earlier entry, superseded by the list above:

As of 2026-11-02 (night), after build C2 review round 3:

1. **Michael decides** how to handle the daily loss stop finding (C2 log, last section): (a) one more review round on the prepared fix, then deploy C2; (b) deploy the fix without review; (c) keep release v4 running for Tuesday. The standing rule stops the builder here.
2. Tuesday 2026-11-03: under v4 the limits request already posted is in the old format; Michael approves it as usual. Under C2 (if deployed by 7:30 AM Central) the new release reposts it in the new format and answers to the old post do not count.
3. On the first C2 trading day: read `GET /v2/orders?status=open&nested=true` once while a bracket position is held (does Alpaca list the filled entry with its live exits?), note whether `qty_available` appears on a position, and record both in the C2 log.
4. Hard stops stay: nothing toward real money, the 100 orders a minute ceiling, no new paid plan, nothing touching stack D.

Earlier entry, superseded by the list above:

As of 2026-10-30 (late night), release v4 deployed:

1. Michael: approve or overrule Monday's limits in `commands` over the weekend (`approve`, or `position 1500`, `loss 150`, `trades 5`, `cap 2`); he can change them again until 8:30 AM Central Monday. Test `help`, `status`, `stop` and then `resume` from his phone, and check `status` shows "Stop flag: off". Confirm in Alpaca that the paper account is flat before Monday's open.
2. Monday 2026-11-02: the rehearsal per "First paper session" (revised) in `builds/build-c-log.md`, including stopping the worker once on purpose for the heartbeat alert (Michael's ruling, 2026-10-31: only after the 2:55 PM Central close-out, and I will wait for the 3:10 PM request; the session itself runs uninterrupted). That closes build C.
3. Hard stops stay: nothing toward real money, no new paid plan without Michael, nothing touching stack D.

Earlier entry, superseded by the list above:

As of 2026-10-30 (late night), after review round 3:

1. **Michael decides:** (a) have the reviewer look at the round 3 fix (a round 4, which his standing rule does not allow without him), then deploy if it passes; (b) deploy it without another review; or (c) leave release v3 running for Monday, which means the OLD morning limits flow (request at 7:30 AM Central, answer before 8:30 AM) with none of tonight's fixes. See `builds/build-c-log.md`, "Final phase review, round 3".
2. If deployed: the worker posts Monday's evening request on its first passes; Michael approves over the weekend; then test `help`, `status`, `stop`, `resume` from the phone and confirm the stop flag is cleared.
3. Hard stops stay: nothing toward real money, no new paid plan without Michael, nothing touching stack D.

Earlier entry, superseded by the list above:

As of 2026-10-30 (night), at the final review stop point:

1. **Michael decides, before Monday's open (8:30 AM Central):** (a) deploy the committed, tested but unreviewed fixes (`fly deploy --ha=false` from `stacks/cyrus`) on the builder's say-so, or have the reviewer look once more (a third round, which the brief does not allow without Michael), or (b) leave release v3 running for Monday, which means the OLD morning limits flow (request at 7:30 AM, answer before 8:30 AM) and none of tonight's fixes. See `builds/build-c-log.md`, "Final phase review, round 2".
2. Michael: type `help` in `commands` (the bot can read the text now); confirm in Alpaca that the paper account is flat before Monday's open; follow "First paper session" in the log (the revised checklist describes the new evening flow, so it is only accurate once the new code is deployed).
3. Hard stops stay: nothing toward real money, no new paid plan without Michael, nothing touching stack D.

Earlier entry, superseded by the list above:


As of 2026-10-30 (late evening), at the review stop point:

1. **Michael decides** whether to accept the one-line duplicate-id fix (commit "duplicate-id answer stays an intent") without another review and have it deployed (`fly deploy --ha=false` from `stacks/cyrus`), or to have the reviewer look once more. Also rule on the reviewer's non-blocking notes listed in the build log, "Pieces 7 and 8 review, round 2".
2. Michael: type `help` in the `commands` channel; before 8:30 AM Central on Monday 2026-11-02 answer the morning limits request; follow "First paper session" in the build log. Then the rehearsal and the final phase review close build C.
3. Hard stops stay: nothing toward real money, no new paid plan without Michael, nothing touching stack D.

Earlier entry, superseded by the list above:

As of 2026-10-30 (evening), after build C piece 9 was prepared:

1. Michael: replace `SUPABASE_DB_URL` in `stacks/cyrus/.env.local` with the Postgres connection string from the Supabase "Connect" page (Session pooler), password filled in. Tell the builder the Discord holdback result, and type `help` in the `commands` channel.
2. Builder, then: `node src/tools/apply-schema.ts`, `node deploy/set-fly-secrets.mjs`, `fly deploy --ha=false`, check the heartbeat and the start message, final phase review.
3. The rehearsal on a real paper trading day (Monday 2026-11-02 is next): Michael answers the morning request before 8:30 AM Central, tests `stop`, and the worker is stopped on purpose once, only after the 2:55 PM close-out (Michael, 2026-10-31), to see the heartbeat alert.
4. Hard stops stay: nothing toward real money, no new paid plan without Michael, nothing touching stack D.

Earlier entry, superseded by the list above:

As of 2026-10-30, after build C piece 1:

1. Michael runs two logins (`npx supabase login` from `stacks/cyrus`, and `~/.fly/bin/fly auth login`), clicks "Connect Discord" on stack C's Healthchecks check, and runs the five-minute Discord holdback test when asked (details in the build log).
2. Then the builder creates the Supabase project, fills the three Supabase values in `stacks/cyrus/.env.local`, and continues with piece 2 (worker skeleton) per the plan in `builds/build-c-log.md`.
3. Hard stops stay: nothing toward real money, no new paid plan without Michael, nothing touching stack D.

Earlier entry, superseded by the list above:

As of 2026-10-29, after build C piece 0:

1. Michael creates the accounts and the key file following the checklist in `builds/build-c-log.md` (section "Michael's checklist for piece 0"), settles the Alpaca paper-only data-plan question (checklist, Alpaca step 3: a written answer, or buy and let me make one `feed=sip` request), and says "accounts ready". He also chooses the Supabase option.
2. Then piece 1: the sib-tech override and Tech stack text in `CLAUDE.md`, un-ignoring `.claude/agents/`, the `build-reviewer` agent file, the folder layout under `stacks/cyrus/`.
3. Tests once accounts exist: Discord desktop holdback (five minutes), the Alpaca paper cap of 1, 2 or 4, and, at stack D, whether one Alpaca login allows two live streams.
4. Hard stops stay: nothing toward real money, no new paid plan without Michael, nothing touching stack D.

Earlier entry, superseded by the list above:

As of 2026-10-28, after run 5:

1. The owner reads the run 5 deliverable (or the Messaging tab) and decides the messaging app. Run 3's designs already assume Discord, so choosing it changes nothing there; choosing Telegram means reverting the "Update, run 4" changes.
2. The stack decision is unchanged and still the owner's. The two-week do-nothing worker trial is still the measurement that matters most.
3. When accounts are created (not before the stack is decided): Discord account on a sib-tech email, passkey or authenticator sign-in, one private server and one bot per stack, the bot's role allowed to see and read the command channel, Message Content switched on, then the five-minute desktop holdback test (run 5 deliverable, section 5).
4. When the stack and the app are decided, record both here under Decisions and in `CLAUDE.md`'s Tech stack section. Until then the no-scaffolding rule stands.

Earlier entry, superseded by the list above:

As of 2026-10-28, after run 4:

1. The owner reads the run 4 deliverable (or the Messaging tab) and decides the messaging app. Run 3's designs now assume Discord; choosing Telegram instead means reverting the "Update, run 4" changes.
2. The stack decision is unchanged and still the owner's (see the run 3 list below). The two-week do-nothing worker trial is still the measurement that matters most.
3. When accounts are created (not before the stack is decided): Discord account on a sib-tech email, sign-in protection by authenticator app or passkey, one private server and one bot per stack, then the five-minute desktop holdback test (run 4 deliverable, section 5).
4. When the stack and the app are decided, record both here under Decisions and in `CLAUDE.md`'s Tech stack section. Until then the no-scaffolding rule stands.

Earlier entry, superseded by the list above:

As of 2026-10-28, after the run 3 correction:

1. The owner reads the correction block at the top of the run 3 deliverable, then either decides the stack or scopes run 4.
2. The measurement that matters most is now a two-week do-nothing worker trial (section 12, item 7). A hang the heartbeat missed, or one the owner could not resolve alone, makes B the pick.
3. The owner's questions in section 13 still stand, with two changed: the driver no longer decides the pick (C is first under both), and a must-have Claude research layer would make D tie with C. Hosted code proving hard to manage (item 6) would also make D tie with C under the Claude driver.
4. Questions to Anthropic and the chosen broker are unchanged (section 11.3 and section 13).
5. When the stack is decided, record it here under Decisions and in `CLAUDE.md`'s Tech stack section. Until then the no-scaffolding rule stands.

Earlier entry, superseded by the list above:

As of 2026-10-13, after run 3:

1. The owner reads the run 3 deliverable and trajectory and either decides the stack or scopes run 4.
2. The owner answers the questions in the deliverable's section 13 that are his to decide: which driver; whether a Claude research layer is a must (it makes option D the pick); whether the wide daily screen may use the prior day's prices; Tradier or Alpaca; the borrowing limit on day one; and the Supabase tier.
3. Questions go to others before any provider is chosen: Anthropic (the twelve in section 11.3, chiefly whether the owner can be the "qualified person" and which terms govern the Max API credit), and the chosen broker (program use of its data, symbol limits, and at Alpaca a key that cannot change the borrowing cap).
4. Two cheap measurements would settle the closest scores: a two-week do-nothing timer trial on Supabase (section 12, item 1) and, if option C or D stays in view, a two-week do-nothing worker trial (item 7).
5. When the stack is decided, record it here under Decisions and in `CLAUDE.md`'s Tech stack section. Until then the no-scaffolding rule stands.

Earlier entry, superseded by the list above:

As of 2026-10-09, after run 2:

1. The owner reads the run 2 deliverable and trajectory and either decides the stack or scopes run 3 by changing one lever.
2. The owner answers the questions in the deliverable's section 7 that are his to decide. The first four decide the most: whether index contracts count as perpetual contracts that track U.S. equities, whether "futures are out" covers a futures contract with no end date, whether money at a futures broker is acceptable now that the wallet route is closed, and who drives.
3. Three questions go to others before any provider is chosen: Anthropic (may Claude research and trade for the subscriber's own account, on the plan and on a key), Kalshi (can a retail customer get a key for its perpetuals trading interface), and the chosen broker (which margin rule it applies to a new small account, and whether its terms allow an individual's own program to place orders).
4. A dated event to watch: Kalshi's single stock perpetual filing takes effect November 2, 2026 or later.
5. When the stack is decided, record it here under Decisions and in `CLAUDE.md`'s Tech stack section. Until then the no-scaffolding rule stands.

Earlier entry, superseded by the list above:

As of 2026-10-08, after run 1:

1. The owner reads the run 1 deliverable and trajectory and either decides the stack or scopes run 2 by changing one lever.
2. The owner answers, or gets answered, the open questions in the deliverable's section 7. The first three (how fast it must react, how wide the live watch list is, and Anthropic's terms) decide the most.
3. When the stack is decided, record it here under Decisions and in `CLAUDE.md`'s Tech stack section. Until then the no-scaffolding rule stands.

Earlier entry, now done as far as research goes: scope the stack and the connector strategy, and record the decision here and in CLAUDE.md.

