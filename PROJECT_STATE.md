# Project State

This file is the running status of sib-tech. Read it at the start of every session.

**HOW TO READ THIS FILE.** It accretes. An entry is true as of its own date and may be superseded further down without either entry saying so. Use it for history and reasoning. **Measure the present value rather than quoting a number from here.** Cite it by its text and heading, never by line number.


## Current Stage

**Resume note, 2026-12-24 (Thursday, 7:15 AM CT, from the clock).** Read the C2 log's "Handoff for the next session (written 7:15 AM CT Thursday 2026-12-24 ...)" first; it replaces the notes below for what it covers.
- **First, before 10:25 AM CT: start today's two waits (half day). None is running.** Copy `builds/session-tools/phase-wait.mjs` into the session's scratch folder, then start each as its own background command, with that folder's full path in place of SCRATCH:
  - `node SCRATCH/phase-wait.mjs thu-midday 2026-12-24 midday 2026-12-24T16:30:30Z 30 300 2026-12-24T17:50:00Z 2026-12-24T17:52:00Z`
  - `node SCRATCH/phase-wait.mjs thu-eod 2026-12-24 summary 2026-12-24T18:05:30Z 30 300 2026-12-25T00:00:00Z 2026-12-25T00:02:00Z`
- **After today's 12:00 PM CT close and the 12:05 summary, must not be missed: the switch-back to 15** (deploy `main`), its start row verified first. Then the waiting branches merge one at a time in the handoff's order, full suite after each, and ship as the next release before 8:00 AM CT Monday 2026-12-28. No deploy before the switch-back. The 2:30 comparison script also runs after the close.
- **To build (entry 241, approved, not started): the resume fix,** its own branch from `54d0e15`, group 1, last in the merge order. The regular close-out gap stays as it is.
- **Live:** v80 (`6bad7a2`), close-out at 11:30 AM CT today. Never a rollback target; rollback goes to `rollback-v79`.
- **Waiting for Michael:** today's limits on Discord (not looked at since 3:10 PM CT Wednesday), and sending the questions to Alpaca and Anthropic.
- Paper trading only; research input for a human decision, never an instruction to act.

**Resume note, 2026-12-23 (Wednesday, 3:14 PM CT, from the clock).** Read the C2 log's "Handoff for the next session (written 3:14 PM CT Wednesday 2026-12-23 ...)" first; it replaces the notes below for what it covers.
- **Thursday 2026-12-24 (half day): two waits run in Wednesday's session; a restart ends them.** If restarted, start them again before 10:25 AM CT; the commands are in the handoff.
- **Must not be missed: the switch-back to 15** (deploy `main`) after Thursday's 12:00 PM CT close and the 12:05 summary, and before 8:00 AM CT Monday 2026-12-28. No deploy before it. The 2:30 comparison script runs Thursday after the close.
- **Live:** v80 (`6bad7a2`), close-out at 2:30 PM CT, to Thursday. Never a rollback target; rollback goes to `rollback-v79`.
- **Wednesday's reviews are all logged:** 82 entries, minus 8.50 dollars before fees, flat overnight; the pass rule holds for the day (no position needed a protection sale).
- **The message look (entry 237)** passed group 2, on `message-look-2026-12-23`, `6b26971`; it is the eighth in the handoff's merge order. Michael approved the look at about 4:25 PM CT (entry 238); that entry also holds the plan after Thursday's close (item 0 of the handoff) and four picks.
- **The picks (entries 238 to 240):** the failure steps and the question drafts are in `main` (Michael sends the questions). Pick 1's fix (`leftover-watch-2026-12-23`, `1b5e477`) and the database outage fix (`db-outage-2026-12-23`, `54d0e15`) both passed group 1 and are unmerged; they come last in the handoff's merge order, with one known conflict. Neither paper test runs (entry 239). Two proposals wait for Michael, at the end of the C2 log's section on the outage fix.
- Paper trading only; research input for a human decision, never an instruction to act.

**Resume note, 2026-12-22 (Tuesday, 5:19 PM CT, from the clock).** Read the C2 log's "Handoff for the next session (written 5:19 PM CT Tuesday 2026-12-22 ...)" first; it replaces the notes below for what it covers.
- **Wednesday 2026-12-23's three waits run in Tuesday evening's session; a restart ends them.** If restarted, start them again before 10:25 AM CT. The commands, and Thursday's half-day ones, are in the handoff.
- **Must not be missed: the switch-back to 15** (deploy `main`) after Thursday 2026-12-24's 12:00 PM CT close and before 8:00 AM CT Monday 2026-12-28. No deploy before it.
- **Live:** v80 (`6bad7a2`), close-out at 2:30 PM CT, to Thursday. Never a rollback target; rollback goes to `rollback-v79`.
- **Michael's three more pieces (entry 235) have all passed review, unmerged:** P1 at the 8:55 list (`list-last-good-2026-12-22`, `6749a94`), the 2:30 comparison script (`closeout-compare-2026-12-22`, `e8bed5e`; run it Thursday after the close) and `builds/live-readiness.md` (`live-readiness-2026-12-22`, `53f7624`).
- **Added at 5:48 PM CT (entry 236): the pauses' never-started read**, `pause-never-started-2026-12-22`, `915a5c9` (with the 12:30 pause's test), group 1 PASS, unmerged; it merges right after P1 at the 8:55 list.
- **Once the switch-back is deployed and verified, seven branches merge in the handoff's order, full suite after each.** A throwaway merge of all seven had no conflict and passed 3,320 of 3,320 tests.
- Paper trading only; research input for a human decision, never an instruction to act.

**Resume note, 2026-12-22 (Tuesday, 3:49 PM CT, from the clock).** Read the C2 log's "Handoff for the next session (written 3:49 PM CT Tuesday 2026-12-22 ...)" first; it replaces the notes below for what it covers.
- **Wednesday 2026-12-23's three waits run in Tuesday evening's session; a restart ends them.** If restarted, start them again before 10:25 AM CT. The commands, and Thursday's half-day ones, are in the handoff.
- **Must not be missed: the switch-back to 15** (deploy `main`) after Thursday 2026-12-24's 12:00 PM CT close and before 8:00 AM CT Monday 2026-12-28. No deploy before it.
- **Live:** v80 (`6bad7a2`), close-out at 2:30 PM CT, to Thursday. Never a rollback target; rollback goes to `rollback-v79`.
- **Then, once the switch-back is deployed and verified, merge in this order, full suite after each:** `close-clock-check-2026-12-22` (`96824a1`), `loss-stop-stays-2026-12-22` (`e9fa441`, now with the three wording fixes), `sale-records-2026-12-22` (`1a43931`). All have passed review.
- **Michael's answer to the evening list (entry 234) is done:** the wording fixes passed group 2 in round 1; the per-session count of raises held back by the trail's request limit is in both review briefs, on `main`.
- **Tuesday's reviews are all logged:** 70 entries, minus 18.10 dollars before fees, flat overnight; the pass rule fails on one case, BP at 9:00 (7.56 s without a stop).
- Paper trading only; research input for a human decision, never an instruction to act.

**Resume note, 2026-12-22 (Tuesday, 3:18 PM CT, from the clock).** Read the C2 log's "Handoff for the next session (written 3:18 PM CT Tuesday 2026-12-22, from the clock)" first; it replaces the notes below for what it covers.
- **First: Wednesday 2026-12-23's three waits are NOT set.** Start them before 10:25 AM CT; the commands are in the handoff.
- **Must not be missed: the switch-back to 15** (deploy `main`) after Thursday 2026-12-24's 12:00 PM CT close and before 8:00 AM CT Monday 2026-12-28. No deploy before it.
- **Live:** v80 (`6bad7a2`), close-out at 2:30 PM CT, to Thursday. Never a rollback target; rollback goes to `rollback-v79`.
- **Passed, on their branches, merged only after the switch-back is deployed and verified:** `close-clock-check-2026-12-22` (`96824a1`), `loss-stop-stays-2026-12-22` (`6ba95cf`), `sale-records-2026-12-22` (`1a43931`).
- **Waiting for Michael:** which items of the evening list (entry 232) to build. Three wording fixes are recommended, nothing in money code. Build none before the answer.
- **Tuesday's reviews are all logged:** 70 entries, minus 18.10 dollars before fees, flat overnight; the pass rule fails on one case, BP at 9:00 (7.56 s without a stop).
- Paper trading only; research input for a human decision, never an instruction to act.

The resume notes of 2026-12-21 (Monday, 11:58 PM and 10:50 PM CT) are in `PROJECT_STATE-archive-29.md` (split 29, 2026-12-22, about 3:40 PM CT).

The resume note of 2026-12-21 (Monday, 7:38 PM CT) is in `PROJECT_STATE-archive-28.md` (split 28, 2026-12-21, about 11:20 PM CT).

(Builder's pointer.) Older resume notes and stage entries are in `PROJECT_STATE-archive-<n>.md`; which archive holds which is listed in `PROJECT_STATE-archive-trim-1.md`, passages P1 and P2.


## Completed

(Builder's pointer.) The list of completed work (2026-10-08 to 2026-11-21) is in `PROJECT_STATE-archive-trim-1.md`, passage P3; later work is in the C2 log.

## Open Issues

**Messaging backlog (Michael, 2026-12-22, about 7:50 AM CT; entry 228 of the decisions file; group 2; built and merged into `main` on 2026-12-22 by entry 229, live from the switch-back).** (a) `status` shows today's close-out time, the first-entries gap setting and the trend preset; (b) on a day already approved, the "Next session ... limits request not posted yet" line does not contradict "Today: approved". Cause of (b): the C2 log, "Today's waits started; the messaging backlog item".

**Backlog: paging part 2, shelved (Michael, 2026-12-21, night; entry 219 of the decisions file).** His words: "Shelve paging part 2: the position cap of 20 keeps open orders far below a 500-leg page, so its risk no longer justifies its cost." Builder's note: unreviewed on `paging-worker-2026-12-15` (`bfda0bd`), left as it is; tonight's measurements on `main` with the per-stock sale lines are in `builds/c2-proposal-paging-on-main-2026-12-21.md`. To reopen it: the open-orders guard's alert (merged into `main` on 2026-12-21, live from the switch-back), or open orders growing toward 500 legs. The position cap applies on normal days only; a load day's open orders were not measured.

**Known limit, accepted (Michael, 2026-12-08, about 7:28 AM CT; no fix):** piece c (the quick sale re-checks the held count, live since `b780bf7`): a stuck retry's full path or a timed-out stop's try may overdraw its reserved share of the request budget by one request (counted as `budget_overdraft`). His words: "Piece c: one request over the reserved share is accepted. Record it as a known limit; no fix."

**Known limit, accepted (Michael, 2026-12-08, about 9:45 AM CT):** R1 fix 1 (in `078b1d7`): its one re-cancel request can push a close-out retry's reservation one over its size. His words: "Yes: my piece c acceptance also covers R1's one extra cancel request. Record it as a known limit."

**Carried from the archived "Current Stage" entries (2026-12-03 documents job; each copied word for word, with the builder's note on what has been done since):**

- From "Update, 2026-12-01 (11:20 AM CT, Tuesday), HANDOFF for the new session": "6. Standing backlog, not started: `bracket default`; a reply when `stop` has extra words ("Did you mean bracket stop ...?"); the v44 review notes; the limits post naming holidays and early closes; the `pair on` after-close reply gap; merging the trial tool to `main` (it passed; `trail-trials-2026-11-30`); section 12 of Monday's end-of-day review; one test before the tool changes again (`k1Why`, "a raise did not take effect")." Builder's note (2026-12-03): done since, in v49: `bracket default`, the reply to `stop` with extra words, the limits post naming holidays and early closes (piece a), the trial tool merged; the `pair on` after-close gap is piece b (shipped in v50 at 7:02 AM CT on 2026-12-03). Still open: the v44 review notes; section 12 of Monday's end-of-day review; and the `k1Why` test, owed before the next change to the trial tool (group 1's round 7 mutation in `k1Why` and the fallback "a raise did not take effect" in `tools/trail-trials-judge.mjs` are covered by no test; the tool is not changing for now, by Michael's decisions on the trial rerun of 2026-12-02).
- From "Update, 2026-11-24 (3:10 PM CT, Tuesday)": "Open question for Michael (from group 1, older than this build): once a newer entry opens on a symbol, an older remainder's unprotected shares stop being watched." Builder's note (2026-12-03): the builder found no later ruling on it; kept open for Michael. Builder's note (2026-12-15, morning): still open. Michael's answer that morning (entry 191 of `builds/c2-decisions-in-force.md`) closes it only if a test shows a new entry can't open beside a held leftover; group 1 (PASS in round 3) found and pinned a route where it can (the order sync's 10 s fill age taken at the walk, not at the positions read), so it stays open; how the shares are protected then, and the proposed narrowing (not built, awaiting his answer), are in the C2 log, "Question 1, group 1 round 3 (the last allowed) on `3f1d0c5`: PASS; merged into main; the question stays open for Michael". Builder's note (2026-12-23): the line above is out of date. Michael answered on 2026-12-15 (entry 192), and the narrowing has been live since v73 (`5b0891e`). Whether any gap is left is being checked against today's code (entry 238, pick 1).
- From "Update, 2026-12-03 (1:05 AM CT, Thursday, night session)": "Parked for Michael (safer option kept): `pair` refusing a message written before the close; status showing an evening `pair on`; `bracket default` refused while trailing is on, and on load days; the hint after STOP DID NOT COMPLETE; the help trim; the 10-minute push-scan limit; the folder-safety proposal `builds/c2-proposal-2026-12-02-folder-safety.md`." Builder's note (2026-12-03, night): folder safety stage 1 was applied on 2026-12-03 (3:52 PM CT); Michael deferred the permission and guard proposals to next week (his item 5 of 2026-12-03, night). The rest are still parked.

**Carried from the archived "Current Stage" entries (split 3, 2026-12-06; each copied word for word, with the builder's note):**

- From "Update, 2026-12-03 (11:30 PM CT, Thursday): the close-out fix is live", under "Open for Michael": "confirm the builder's reading of his clause 2 (no separate rule);" Builder's note (2026-12-06): no later ruling found; kept open.
- From the same entry: "two existing behaviours from group 1's round 1 note 4." Builder's note (2026-12-06): no later ruling found; kept open. (The entry's other two items were built on 2026-12-04: Friday's item 2, the reported order stops counting once its position is gone, and item 3, the not-finite free count.)

Raised by build C on 2026-10-30 (owner's design point, to revisit before any real money): when a carried position is found, the stack sells everything, including today's own positions, and cancels their stops; the owner may want only the unexpected position sold. See `builds/build-c-log.md`, "Michael's decisions after review round 3".

(Builder's pointer, not Michael's words.) Still not confirmed by a test order (note of 2026-11-03): whether Alpaca accepts fractional shares with our entry order (a bracket order); its documentation and forum suggest it does not. One paper test, with Michael's approval, would settle it. Until then, whole shares only; for load days Michael chose option A on 2026-11-03: a live list of 30 symbols priced well under 75 dollars, positions at most 75 dollars (that cap now holds only while a load window is on; see CLAUDE.md, "Hard stop added"). The note is in `PROJECT_STATE-archive-trim-1.md`, passage P28; the sources are in `builds/build-c2-log-archive-1.md`, "Load day: whole shares".

Raised by run 1 on 2026-10-08. Each is quoted and sourced in the run 1 deliverable. None is resolved.

- **Anthropic's terms and a securities agent.** The Consumer Terms that govern a Max plan list relying on the service "to buy or sell securities" or to "receive advice about securities" among prohibited uses. Whether a personal research or trading agent is permitted on a Max plan, and whether the answer differs on the pay-as-you-go API, needs an answer from Anthropic in writing. See the deliverable, section 4.0.1 and section 7.
- **Market data licensing for a program.** Whether a personal program reading prices counts as "non-display use", and what that costs, is unsettled. See section 4.0.1.
- **Schwab's interface.** How long its sign-in lasts and whether it reports settled cash rest on community sources only. See section 4.0.2, category 8.
- (Builder's pointer.) Issues recorded as resolved are in `PROJECT_STATE-archive-trim-1.md`, passages P4 to P11.

Raised by run 2 on 2026-10-09. Each is quoted and sourced in the run 2 deliverable. None is resolved.

- **Three readings of the brief that are the run's, not the owner's.** That an index contract counts as "tracking U.S. equities", that a look-alike index is acceptable, and that "futures are out" means dated futures. See section 4.0.1 D and section 7.
- **Which day trading rule a broker applies.** The rule that replaced the pattern day trader rule lets brokers keep the old one until October 20, 2027. Interactive Brokers is mixed and Tradier is unconfirmed. See section 4.0.1 B.
- **Anthropic's terms and an agent that acts alone.** Still open from run 1, now sharper: the Usage Policy effective November 12, 2026 requires review by a qualified person "before it is used to implement a decision" and excludes "applying a fixed rule". Whether a setting Claude writes is a fixed rule is not answered by the text. See section 4.0.1 F and section 7.
- **A helper sent the owner's email address to sec.gov.** Two requests by a research helper in run 2 carried it in a request header. Not asked for, not approved, cannot be undone, not repeated, and in no file. See the run 2 trajectory, section 2 step 16 and section 6.

Raised by run 3 on 2026-10-13. Each is quoted and sourced in the run 3 deliverable. None is resolved.

- **Anthropic's "qualified person".** The Usage Policy effective November 12, 2026 requires review by "A qualified person" before a personalized buy or sell recommendation "is used to implement a decision". No Anthropic text says whether the account owner can be that person. Twelve yes or no questions for Anthropic are listed in the deliverable, section 11.3.
- **Which terms govern the Max plan's 100 dollar monthly API credit** is not stated. It decides whether a Claude driver or research layer can run inside the credit.
- **Program use of market data.** Whether Tradier's and Alpaca's terms, and the exchanges', let the owner's own program use real-time data with no person watching is not found either way.
- **Helpers sent a generic browser identification string** in some requests (no personal information in it). Recorded in the run 3 trajectory, section 2, steps 14 and 16, for the owner to rule on.
- **Resolved from run 2:** which day trading rule Tradier applies (new, for all accounts, from June 4, 2026), and tastytrade (new, confirmed). Interactive Brokers is still not settled. Perpetual contracts are out of scope by the owner's ruling.

Raised by run 4 on 2026-10-28. Each is sourced in the run 4 deliverable. None is resolved.

- **Does Discord hold phone alerts while its desktop app is open?** Only community posts say so. A confirmed holdback makes Discord and Telegram a tie. A five-minute test settles it once a Discord account exists (run 4 deliverable, section 6, item 1).
- **How many bot applications one Discord account may own** is not published. Two stacks need two.

Raised by run 5 on 2026-10-28. Each is sourced in the run 5 deliverable. None is resolved.

- **Discord desktop holdback** is still untested (no source was read for it in run 5). The five-minute test in run 5, section 5, settles it once an account exists.
- **Bot applications per Discord account** are still not published. Two stacks need two.
- **Signal's "auto-messaging" clause** may or may not cover a personal alert bot; only Signal can say.

## Decisions


| Date       | Decision                                      | Why                                                            |
| ---------- | --------------------------------------------- | -------------------------------------------------------------- |
| 2026-10-07 | The agent is for the owner's own trading only | Owner's statement at project setup                             |
| 2026-10-08 | Work proceeds as research runs, each with an auditable trajectory | The owner's iteration method: review the output and the trail, change one lever, compare the next run to the last |
| 2026-10-08 | Private GitHub repo `mtbanta/sib-tech` created, wired during run 1 | Offsite trail and run-to-run diffs |
| 2026-10-08 | Cost is banded by research, not capped in advance | A ceiling given up front silently deletes options before they are researched |
| 2026-10-09 | Run 1 sources may be reused with their original access dates, and the HTML's footnote numbers and source records may be filled in by script | Owner's ruling in the run 2 brief |

| 2026-10-13 | Perpetual contracts out entirely; one broker; consolidated real-time data required; a new margin account | Owner's answers in the run 3 brief |
| 2026-10-13 | Estimates (build hours, monthly cost) may be given before a stack is chosen | Owner reversed the earlier ruling in the run 3 brief |
| 2026-10-28 | If Supabase is used, it is Micro compute in `us-west-2` (Oregon), not "nano" | Supabase bills Nano at the Micro price on paid plans (run 3 deliverable, section 13, item 6). Owner's ruling in the correction brief |
| 2026-10-29 | Build two stacks, C (cyrus, always-on worker on Fly.io, Supabase, Alpaca paper, Discord, Healthchecks.io) then D (dexter), and compare them in paper trading. Paper money only | Michael's ruling in the build C brief (`builds/build-c-brief.md`) |
| 2026-10-30 | Paper test runs on Alpaca's free IEX feed; the feed is a setting (`ALPACA_DATA_FEED`) so `sip` is a later configuration change. No Algo Trader Plus, no live account | Alpaca support: a paper-only login gets IEX only, even with the plan. Owner's ruling. Relaxes the brief's consolidated data requirement |
| 2026-10-30 | One Discord account (cyrus@sib-tech.co) for both stacks, a separate private server and a separate bot application per stack; stack C accepts commands only from its own server, command channel and the owner's user id | Owner's ruling. Reverses piece 0's one-account-per-stack recommendation |
| 2026-10-30 | Stack C's Supabase project is created with the Supabase command line tool in the owner's existing organization, West US (Oregon), Micro compute | Owner's ruling (option 1 of piece 0) |
| 2026-10-30 | Stack D will use its own 20,000 dollar paper account under the same Alpaca login; nothing for D now | Alpaca confirmed one plan covers every paper account under one login. Owner's ruling |
| 2026-10-30 | Passwords are kept in Google Password Manager, not Apple Passwords | Owner's ruling; repo mentions updated, the verbatim brief left as saved |
| 2026-10-30 | Stack C is written in TypeScript on Node 24 with few dependencies | Builder's choice (owner is a non-coder): current runtime, runs TypeScript directly, built-in WebSocket and test runner. System Python 3.9 is past end of life |



## Runs

(Builder's pointer.) The index of the research runs (runs 1 to 5, 2026-10-08 to 2026-10-28) is in `PROJECT_STATE-archive-trim-1.md`, passage P18; the runs themselves are in `runs/`.

## Next Steps

(Builder's pointer.) The next steps are in the resume note above and the C2 log's last handoff. Below are only older lines that hold something not recorded as done; the rest are in `PROJECT_STATE-archive-trim-1.md`, passages P19 and P21 to P28.

**As of 2026-12-04 (3:55 PM CT, weekend handoff):** Monday's session starts by reading the C2 log's "Weekend handoff (Friday 2026-12-04, ...)", does the restart archiving of the C2 log and this file, and sets Monday's mid-day and end-of-day waits. Next week, in Michael's order: (1) the `capped on` test day and its review; (2) close-out speed (Alpaca's about 4.9 s hold on the 2:45 market sales, the 3 s move window that cut 5 positions at 10:30, trade-priced moves that did not fill); (3) the guard's false refusals, the `~/.fly/bin/fly` path first; (4) the option C trial. Carried: the wording commit for "not finite" (comments and briefs, group 2); today's group notes; K1's 8 not-settled cases. The paragraphs below stay as history.

**As of 2026-12-02 (9:30 PM CT, handoff):** (1) set the two waits for Thursday 2026-12-03 and run the mid-day and end-of-day reviews when they fire, with the extra items (C2 log, "Handoff before Michael's restart (Wednesday 2026-12-02, about 9:30 PM CT)"; the script's source is in archive 4's 4:15 PM handoff); watch the first 8:40 AM entries and the first screen with the price ceiling. (2) Piece a, rounds 4 and 5 (Michael's yes of 9:05 PM), then the `pair on` after the close stored for the next session (group 2); deploy only what passes both groups, outside market hours, through the checker from a clean clone. (3) Parked items in that handoff. The 4:15 PM paragraph below is superseded by this one.

**As of 2026-12-02 (4:15 PM CT, handoff):** (1) set the two waits for Thursday 2026-12-03 and run the mid-day and end-of-day reviews when they fire (C2 log, "Handoff before Michael's restart (Wednesday 2026-12-02, 4:15 PM CT)", which gives the commands and the script); watch the first 8:40 AM first entry and the trail's second day. (2) Parked for Michael, nothing built: the cutoff on a load day whose window was switched off (still 8:35); a worker test for break M8 (tests only); three logging findings from Wednesday's end-of-day review; slow-fill option C only after its paper test; item 3 of 2026-11-25 held; the briefs' note on the log's files. (3) The stack stays frozen except bug fixes and what the paper tests show is needed; the next phase is the trading strategy (Michael, 2026-11-17).

**Near-term list (Michael, 2026-11-20, not built yet):**
- **The carried-position sale gives way to any running close-out**, so only one sale path runs at a time (Michael's words: "the carried-position sale gives way to any running close-out, so only one sale path runs at a time"). Today the carried sale's start checks `closingOut`, which the mid-day and afternoon close-outs never set, so it can run beside them (true on v34 too; group 1's note on the close-out timer, round 2). Money-touching: built and reviewed (group 1 and group 2) when Michael schedules it, not tonight.

As of 2026-11-12 (5 AM Central): v19 runs. **Tonight's list (Michael, 2026-11-12, 5 AM):** a time limit on the held-back 5 minute "no protective stop" alert (group 2 round 3's suggestion), proposed before any code (see the C2 log, "Michael's requests of 2026-11-12"). The mid-day review reports the fast sale's count, request cost and effect on remaining requests (`builds/midday-review-brief.md`).


**Proposals for later (Michael, 2026-11-04 evening). The first two were built in the speed release (v10); the third still stands. Each is proposed to Michael first under the standing rule:**
- **No emergency NOT FLAT after 3:00 for sells sent before the close.** The emergency close-out calls the close-out without the close time, so its wait is capped at 60 seconds and can run past 3:00 (release A review, note 3).

**For after Wednesday 2026-11-04's session, not before (Michael, 2026-11-03). No code changes for these until then; under the standing rule, each is proposed to Michael first:**

2. **The reviewer's round 9 note.** A plain `stop` sent after the loss stop has fired, or a `resume` while Alpaca still refuses sales, hands the selling back from the loss stop's budgeted retry to the missing-exit check, one liquidation per position, which brings back v5's request load when many positions cannot be sold. Propose a fix.
