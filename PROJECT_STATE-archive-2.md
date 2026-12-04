# PROJECT_STATE archive 2 (moved out of PROJECT_STATE.md on 2026-12-03, night, by Michael's archiving rule of 2026-12-03, at the session restart)

Word for word from PROJECT_STATE.md. These entries are history: each was superseded by a later one. Michael's decisions in them still stand unless a later entry, the C2 log or CLAUDE.md changes them; the one open item found here is carried into PROJECT_STATE.md's "Open Issues".

## Index (one line per paragraph of each moved block)

Part 1, Current Stage, 2026-12-03 (7:46 AM) back to 2026-12-02 (9:30 PM):
- Update, 2026-12-03 (7:46 AM CT, Thursday): the documents job is merged
- Update, 2026-12-03 (7:05 AM CT, Thursday): v50 is live (piece b),
- Update, 2026-12-03 (5:45 AM CT, Thursday): v49 is live; piece b is ready for tonight.
- Update, 2026-12-03 (1:05 AM CT, Thursday, night session): v49 is live
- Update, 2026-12-02 (9:30 PM CT, Wednesday), HANDOFF for the new session (Michael restarts next). Read the C2 log's last 

Part 2, Next Steps, from 2026-11-02 (night) back to the start (the "Earlier entry, superseded by the list above:" lines are not indexed):
- As of 2026-11-02 (night), after build C2 round 6 and the deploy of release v5 (superseded by the block above):
- 1. Done (close-out, about 10 PM Central): Tuesday's limits are approved (position 2000, loss 500, trades 100 a minute, c
- As of 2026-11-02 (late night), after build C2 round 5:
- 1. Tuesday 2026-11-03 runs on release v4 (old-format limits request, old strategy, close-out that relies on the order sy
- As of 2026-11-02 (late night), after build C2 round 4:
- Michael decides:
- As of 2026-11-02 (night), after build C2 review round 3:
- Michael decides
- As of 2026-10-30 (late night), release v4 deployed:
- 1. Michael: approve or overrule Monday's limits in `commands` over the weekend (`approve`, or `position 1500`, `loss 150
- As of 2026-10-30 (late night), after review round 3:
- Michael decides:
- As of 2026-10-30 (night), at the final review stop point:
- Michael decides, before Monday's open (8:30 AM Central):
- As of 2026-10-30 (late evening), at the review stop point:
- Michael decides
- As of 2026-10-30 (evening), after build C piece 9 was prepared:
- 1. Michael: replace `SUPABASE_DB_URL` in `stacks/cyrus/.env.local` with the Postgres connection string from the Supabase
- As of 2026-10-30, after build C piece 1:
- 1. Michael runs two logins (`npx supabase login` from `stacks/cyrus`, and `~/.fly/bin/fly auth login`), clicks "Connect 
- As of 2026-10-29, after build C piece 0:
- 1. Michael creates the accounts and the key file following the checklist in `builds/build-c-log.md` (section "Michael's 
- As of 2026-10-28, after run 5:
- 1. The owner reads the run 5 deliverable (or the Messaging tab) and decides the messaging app. Run 3's designs already a
- As of 2026-10-28, after run 4:
- 1. The owner reads the run 4 deliverable (or the Messaging tab) and decides the messaging app. Run 3's designs now assum
- As of 2026-10-28, after the run 3 correction:
- 1. The owner reads the correction block at the top of the run 3 deliverable, then either decides the stack or scopes run
- As of 2026-10-13, after run 3:
- 1. The owner reads the run 3 deliverable and trajectory and either decides the stack or scopes run 4.
- As of 2026-10-09, after run 2:
- 1. The owner reads the run 2 deliverable and trajectory and either decides the stack or scopes run 3 by changing one lev
- As of 2026-10-08, after run 1:
- 1. The owner reads the run 1 deliverable and trajectory and either decides the stack or scopes run 2 by changing one lev
- Earlier entry, now done as far as research goes: scope the stack and the connector strategy, and record the decision her

## Part 1: Current Stage entries, 2026-12-03 (7:46 AM) back to 2026-12-02 (9:30 PM)

**Update, 2026-12-03 (7:46 AM CT, Thursday): the documents job is merged** (Michael's item 1 of about 7:15 AM; group 2 PASS in round 5 at `8798e00`, rounds 4 and 5 by his choices (a); merge `819eaa7`). CLAUDE.md went from 62,968 to 30,882 characters: the State lines v10 to v49 and the "Research runs" section moved word for word to `builds/claude-md-archive-1.md`, with the rulings still in force carried in a block; the PROJECT_STATE archive rule added. This file's Current Stage entries from 2026-12-02 (6:25 PM) back to 2026-10-07 moved to `PROJECT_STATE-archive-1.md` (index: one line per paragraph), with two open items carried into Open Issues. The scripts and their byte-for-byte proofs are in `builds/docs-job-2026-12-03/` (the drafts folder named in older entries was removed). CLAUDE.md before: 23.4k tokens by Michael's `/context` of 2026-12-02, 10:09 PM; after: owed, Michael sends it at the next restart. The documents proposal no longer waits; the 5:45 AM entry's "waits for Michael's yes" is superseded. Also today: items 3 and 4 (status line, type check in `npm test`) passed group 2 in round 3 and deploy after the close as v51; folder safety stage 1 is built (`b01997a`, branch `folder-guard-2026-12-03`) and in group 2 round 1, to be applied after the close.

**Update, 2026-12-03 (7:05 AM CT, Thursday): v50 is live (piece b),** deployed at 7:02 AM CT at Michael's instruction of about 7:00 AM, through the off-hours checker from a clean clone of `49b5ca9` (merged as `d137d49`); clean start; today's record still shows exit pairs on and trailing on (uncapped). Rollback v49 by `rollback-v49`. The documents proposal and the folder-safety stage 1 wait for Michael's yes. Waits 15442 and 15444 still running.

Earlier entry, superseded by the paragraph above: **Update, 2026-12-03 (5:45 AM CT, Thursday): v49 is live; piece b is ready for tonight.** Michael's items of 5:00 AM (verbatim in the C2 log): (1) piece b with `exit_pair_not_stored` stored is on `release-2026-12-03-b` at `49b5ca9`, group 1 and group 2 PASS in rounds 1 to 3, to deploy after today's close through the checker (wake set for 3:10 PM CT; rollback v49 by `rollback-v49` at `98f1f16`); (2) the background-output clarification is in CLAUDE.md; (3) the folder-safety proposal is updated and still waits for his yes to stage 1; (4) the documents proposal `builds/c2-proposal-2026-12-03-documents.md` (CLAUDE.md about 23k to about 11.6k tokens, estimate; PROJECT_STATE archive rule and first split) passed group 2 in round 3; drafts in `builds/drafts-2026-12-03-documents/`; nothing applied until he approves the list. Waits: 15442 (`thu-midday`) and 15444 (`thu-eod`) still running.

Earlier entry, superseded by the paragraph above: **Update, 2026-12-03 (1:05 AM CT, Thursday, night session): v49 is live** (`98f1f16`, merged to `main` as `1092268`), deployed at 12:53 AM CT through the off-hours checker (blob `4fbd02c12f64`) from a clean clone; clean start (`worker_started` 12:53:39 AM, `firstEntryMinutesAfterOpen` 10, `closeoutMinutesBeforeClose` 15). v49 = v48 plus pieces a (a stop's cancel report reads `cancelledBy` "Alpaca" only on its first arrival; logging and briefs, live K1 per Michael's item 3), d (`bracket default` before Armed; the stop hint), e (a load-day test) and f (the trail trial tool merged); each passed its groups and the merged release passed three confirmation rounds with both groups. **STOP AND FLAG MICHAEL: piece b** (`pair on` after the close stored for the next trading day, branch `pair-next-2026-12-02`, `d4c9ae9`) passed its own groups but stopped the first merged release at its round 3 (both briefs promise an `exit_pair_not_stored` row the run log never stores); it is out of v49 until he rules (recommended: store the row, a one-line logging change, then re-review). Piece c (the secret-scan follow-up) passed group 2 in round 3 and is the live commit and push scan (`main` `4f61162`). Rollback: v48 by `rollback-v48`. Thursday's record: approved, bracket stop 1% take 2%, no exit pairs, no trailing. Parked for Michael (safer option kept): `pair` refusing a message written before the close; status showing an evening `pair on`; `bracket default` refused while trailing is on, and on load days; the hint after STOP DID NOT COMPLETE; the help trim; the 10-minute push-scan limit; the folder-safety proposal `builds/c2-proposal-2026-12-02-folder-safety.md`. Rule slips tonight, all recorded in the log: a builder read a harness output file under the home folder; a reviewer's throwaway script held a `--no-verify` commit (refused by the permission system before it ran). See the C2 log from "Release round 3: STOP AND FLAG MICHAEL (group 2), piece b out" and "Release v49 deployed at 12:53 AM CT". **Added 1:25 AM:** piece c's test left `tsc` failing on `main`; fixed by `0c95405` (types only, group 2 PASS in round 3), merged; `main` type-clean (guard proposed for Michael: `npm test` runs `tsc` first). Healthchecks up; run log clean since the start; the v48 rollback passes the checker in check-only mode. `trail on uncapped` and `pair on` are accepted any time today before the close (not only before Armed); to cover every entry, before 8:40 AM CT. **Waits running (this session, recorded by process id):** 15442 (`thu-midday`, Thursday's mid-day phase flat, gives up 1:30 PM CT) and 15444 (`thu-eod`, Thursday's summary, gives up 9:00 PM CT); result files in the session scratch folder `waits/`. A restarted session re-creates them per the standing rule.

Earlier entry, superseded by the paragraph above: **Update, 2026-12-02 (9:30 PM CT, Wednesday), HANDOFF for the new session (Michael restarts next). Read the C2 log's last section first ("Handoff before Michael's restart (Wednesday 2026-12-02, about 9:30 PM CT)"). Nothing of this session is running.** v48 is live (the screen's price ceiling; rollback v47 by `rollback-v47`). Michael's decisions of 9:05 PM: piece a gets rounds 4 and 5 in the new session (branch `night-2026-12-02-a` at `b38585e`: a replayed or held cancel report reads "not known", logging only; the untrue sentence corrected; his ruling that a clean one-raise sale counts as a live K1 pass); `pair on` sent after the close is to be stored for the next session (new session, group 2); entry slippage no change now (a capped limit entry in the strategy phase after the slow-fill paper test); stop rounding no change; the hooks exception and the subagent results sentence added to CLAUDE.md word for word. The C2 log was split a fourth time (`builds/build-c2-log-archive-4.md`, byte-for-byte proof). The new session must set Thursday's two waits (mid-day review after the 10:30 close-out, end-of-day review after the 3:05 PM summary); commands, extra items, the round 3 probe's source and the parked list in the handoff. The builder broke the folder rule once tonight: a whole-disk search from `/`, which walks the home folder, ran by accident from an inline shell command (cause not found; macOS may have shown folder prompts; recorded in the C2 log, "A folder-rule break by the builder").

## Part 2: Next Steps entries, from 2026-11-02 (night) back to the start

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

