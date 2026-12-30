# Michael's decisions in force (build C2)

This file holds every decision of Michael's still in force from the C2 log (`builds/build-c2-log.md` and its archives `builds/build-c2-log-archive-1.md` to `builds/build-c2-log-archive-26.md`), each once, copied word for word from the log, with every copied block labelled as his own words or as the builder's record. It was made under his decision of 2026-12-14 (evening), which is itself an entry below ("New session: Michael's instructions (Monday 2026-12-14, evening; ...)"). The archives keep the originals untouched; the live C2 log no longer carries copies of his decisions and points here instead.

**How to read an entry.**

- The entry's heading gives the date, the archive and the heading of the original, in the builder's words.
- The "Builder's note" line says which items of that original are still in force. It is the builder's reading, not Michael's words.
- Each copied block is the log's original text, byte for byte, as whole lines under the named heading, and carries a label (Michael's decision of 2026-12-14, evening: "Every line presented as my words must be my words. Anything of yours (questions, summaries, notes) is labelled as yours."). A block opened by `<!-- copy begins: Michael's words -->` holds only lines that are wholly his own words. A block opened by `<!-- copy begins: the builder's record (not Michael's words) -->` holds the builder's lines: its questions, options, summaries, readings and notes, and any line that mixes the builder's words with his; there his words are only those in quotation marks. Everything in this file outside the blocks labelled as his words (headings, notes, lists and this text) is the builder's.
- A block can hold an item that is spent or superseded, on a line of its own or sharing a line with one in force; the note names it.
- Where two entries differ, the later decision by date rules. Entries are numbered in date order up to 184; entries 185 to 189 were added on 2026-12-14 (night) under Michael's answers of that night (entry 187): 185, 186 and 189 are his older words that only the proposal files held, copied into the live log by his answer 3; 188 was an older answer that his answer 6 returned to force, and it went back to the superseded list when he corrected answer 6 later that night (entry 190). The number 188 is retired, never reused, so the logs' citations of entries 189 and 190 keep their meaning; the proof skips it. Entries from 190 on are again in date order, each added when he makes the decision. Each heading gives its own date.

**Lists follow the entries; none copies text.**

- "Superseded" lists, by date, archive and heading, decisions that a later one replaced, with what replaced them.
- Under it, "Superseded in part" lists the entries whose original also holds an item that a later decision replaced.
- "Spent" lists one-time instructions and approvals that were carried out.
- "Recorded only in CLAUDE.md" lists standing rules of his that have no saved original in the C2 log. CLAUDE.md holds them in his words and stays their record.

**Scope.** This file covers the decisions saved in the C2 log. The rules listed under "Recorded only in CLAUDE.md" are the exception.

**CLAUDE.md** also quotes many of these rules in its build override. CLAUDE.md is what every session reads first; this file is the record of where each decision came from and what it says.

**Adding a decision.** Each new decision of Michael's is added here when he makes it: it is saved word for word in the live log first, then its in-force lines are copied here under a heading that names "live log" as the source. At the next split of the log, that label becomes the archive the original moved to. A decision that replaces an entry moves that entry to "Superseded". In the same commit its line in the index, `builds/c2-decisions-index.md`, is written, corrected or taken out (entry 221); `node builds/session-tools/decisions-index.mjs --need` prints the entries that need one.

**The proof.** `node builds/session-tools/check-decisions-in-force.mjs` checks that every copied block is byte for byte a run of whole lines under the named heading in the named file, that the heading is an original there (not a copy), that no source or block appears twice, that every superseded line names what replaced it, that every date is one its heading names when its heading names one (the 8 entries whose headings name no date were checked by hand by the group 2 review of 2026-12-14), that every block is labelled and that no block labelled as his words shows a mark of the builder's writing (such as "his answer", "Asked" or "(Recommended)"; a message he sent can name himself or "the builder", so those words alone are not marks; plain builder's wording, or his words, under the wrong label pass this check, so the labels rest on review: the group 2 review of 2026-12-14 read every block labelled as his words against its source), that every quotation outside the copied blocks (in this header, the notes and the lists) in straight quotation marks and of 8 characters or more is text that the C2 log, its archives or CLAUDE.md hold (whoever wrote it there: the check finds a paraphrase that no log holds, but not a builder's sentence from a log quoted as his, nor curly or short quotations, nor single-quoted text that holds an apostrophe; it ignores case and spacing, and checks a quotation with an ellipsis (three dots) part by part, each part found anywhere; so who said a quoted line rests on review), and that nothing in the file's sections is malformed or outside them (the opening text, this header, is not parsed for structure) (a line that does not parse fails the check), and that the index lists every entry in force once, in order, with its date, a known area, a summary and the hash of the entry's text and of its lines in the "Superseded in part" list, as they read now (whether a summary is true rests on review). Whether each judgment is right (in force, superseded, spent) is the builder's reading and the reviewers'.

Paper trading only. Research input for a human decision, never an instruction to act.

## In force

### 1. 2026-11-02 night, archive 1: "Michael's decision after the round 3 stop (2026-11-02, night)"

Builder's note (not Michael's words): Only the standing instruction never to print any token or key, even partly, and to redact anything that would (its earliest and fullest wording; later repeats in other sections are spent copies); the round 4 approval, its deploy plan and the heartbeat confirmation were one-time and are spent.

<!-- copy begins: the builder's record (not Michael's words) -->
- Never print any token or key, even partly; redact anything that would.
<!-- copy ends -->

### 2. 2026-11-02 night, archive 1: "Michael's decision after round 5 (2026-11-02, night)"

Builder's note (not Michael's words): Design items (1) to (5) for the worker loop and the loss stop (database query time limit, keep-alive and pass watchdog; day read falls back to the last day held in memory; the loss stop checks equity even when the stop flag cannot be read and sells without waiting on the flag write, alert or event; an unsaved stop is re-saved every pass and survives a restart or is re-derived from equity), built and shipped through rounds 6 to 9; kept as in force because no later decision reversing them was found; the round 6 review and the Tuesday deploy plan in the same line were one-time and are spent.

<!-- copy begins: the builder's record (not Michael's words) -->
Michael asked for the round 5 starting list to be built tonight: (1) a client-side database query time limit and keep-alive, plus a watchdog for a pass that runs too long; (2) the day read falls back to the last day record held in memory; (3) the loss stop checks equity even when the stop flag cannot be read; (4) the loss stop sells without waiting on the stop-flag write, the alert or the event; (5) an unsaved stop's write is retried on every loss-stop pass, and an unsaved stop survives a restart or is re-derived from equity at startup. Each with a test that fails without the fix, then one build-reviewer round (round 6) scoped to these fixes and checked against the round 5 audit table; a finding outside that scope is logged, not blocking, unless it can lose money today. Deploy outside market hours, no later than 7:30 AM Central Tuesday: this version if round 6 passes by then, otherwise the round 5 version (`ac4a576`); then confirm Tuesday's new-format limits repost in Discord with his approved values carried forward. Never print any token or key.
<!-- copy ends -->

### 3. 2026-11-03 morning, archive 1: "Michael's decisions after round 7 (2026-11-03, morning)"

Builder's note (not Michael's words): Items 2 to 4: the loss stop checks every 5 seconds; after a failed sale only the failed sales are retried every 5 seconds inside a shared request budget under Alpaca's limit; commands unreadable for 2 minutes block new entries with one alert while stops, the loss stop and the close-out continue; "Back off only on a rate-limit error" is superseded; item 1 (review round 8) and item 5 (the one-time fee wording fix) are spent. Superseded in part (listed under "Superseded in part"): "Michael's decisions of 2026-11-13 (morning, after v21), saved verbatim" item 3 ("The retry rule: confirmed, a maximum number of tries or a maximum rate, always with backoff. Bring the older loops you found (the close-out retry, the database retries) into line in tonight's build."): "Back off only on a rate-limit error from Alpaca" (refused sales now back off from 5 s, doubling to 30 s, in risk.ts)

<!-- copy begins: the builder's record (not Michael's words) -->
2. The loss stop checks every 5 seconds, not 10.
3. After a failed sale, retry only the sales that failed, every 5 seconds. The loss stop and its retries share a request budget under Alpaca's limit, set and justified by the builder, leaving room for protective stops, cancels and the close-out. Back off only on a rate-limit error from Alpaca. Test with 40 open positions and repeated refusals: total requests stay under Alpaca's limit and the close-out still gets through.
4. Discord: if his commands cannot be read for 2 minutes, block new entries and alert once. Stops, the loss stop and the close-out continue. Entries resume when a read succeeds. Also in v5's gap the reviewer found.
<!-- copy ends -->

### 4. 2026-11-03 late morning, archive 1: "Michael's decision after round 8 (2026-11-03, late morning)"

Builder's note (not Michael's words): The new standing rule (no change to money-touching code beyond what Michael asked unless the builder asks first, now in CLAUDE.md) and the design ruling that the pause on the unprotected-position check is tied to the stop flag so resume ends it; the round 9 approval and deploy plan in the same line are spent.

<!-- copy begins: the builder's record (not Michael's words) -->
Approved: review round 9, scoped only to round 8's blocking finding. Tie the pause on the unprotected-position check to the stop flag itself, so `resume` ends it. One test for exactly that sequence (loss stop fires, a sale fails, `resume`, the unprotected position is sold with an alert), failing without the fix. No other changes. **New standing rule, added to CLAUDE.md:** no change to money-touching code beyond what Michael asked unless the builder asks him first. Deploy only after 3:00 PM Central and only if round 9 passes; if it fails, deploy nothing, leave v5 running, log the findings and stop.
<!-- copy ends -->

### 5. 2026-11-03, archive 1: "Next steps for after Wednesday 2026-11-04's session (Michael, 2026-11-03); no code changes for these today"

Builder's note (not Michael's words): Item 2 (propose a fix for the request load when a plain stop follows the loss stop, or resume while sales are refused) is kept as an open backlog request because no later decision closing it was found (the 2026-11-09 stuck-retry allowance may cover it; unverified); items 1, 3 and 4 were requests for proposals or wording that were carried out (load mode proposal, speed release decision 6) and are spent.

<!-- copy begins: the builder's record (not Michael's words) -->
2. **The round 9 reviewer's note.** A plain `stop` after the loss stop, or `resume` while sales are refused, brings back v5's request load (the missing-exit check, one liquidation per position). Propose a fix.
<!-- copy ends -->

### 6. 2026-11-03 afternoon, archive 1: "Michael's approval of load mode (2026-11-03, afternoon)"

Builder's note (not Michael's words): Decision 2, statistics every minute during the load window; decision 1 (10 second sync on load days only, normal days 30) and decision 3 (75 dollar cap all day after 9:00) are superseded; the approval of the proposal as such and the build and deploy instructions are spent or reshaped by later load-day decisions. Superseded in part (listed under "Superseded in part"): Decision 3: build-c2-log-archive-1.md, "Release of 2026-11-10: fixes A, B, C and the load-day changes", Michael's approval of 2026-11-10 evening item 3 (the cap and 150 ceiling end at the mid-day pause; it says it replaces the rule that kept the 75 dollar cap all day); also its item 2 (window to 10:30, not 9:00). Decision 1: "Michael's decisions for the speed release (2026-11-05, evening)" item 1 (live order updates first, timers only as backstops, all days) and "Michael's decisions of 2026-11-13 (morning, after v21), saved verbatim" item 2 (with live updates down, check every 10 seconds, not 30)

<!-- copy begins: the builder's record (not Michael's words) -->
2. **Statistics every minute during the window:** approved.
<!-- copy ends -->

### 7. 2026-11-03 afternoon, archive 1: "Michael's decision after the load mode review (2026-11-03, afternoon)"

Builder's note (not Michael's words): Item 1: a post over 2,000 characters is sent as consecutive messages, never trimmed (its footer detail later narrowed by the footer rule, Michael's decision 6 of 2026-11-05 in CLAUDE.md); item 2 (75 dollar cap all day even after load off) is superseded; the review round and deploy plan are spent. Superseded in part (listed under "Superseded in part"): Item 2: build-c2-log-archive-1.md, "Release of 2026-11-10: fixes A, B, C and the load-day changes", Michael's approval of 2026-11-10 evening item 3 (after the mid-day pause a load day turns normal; replaces the all-day 75 dollar cap)

<!-- copy begins: the builder's record (not Michael's words) -->
1. A post that would pass 2,000 characters is sent as consecutive messages instead of being trimmed, so nothing is lost; the last message ends with "Paper trading only." and any no-trade warning. Drop the redundant `load on` instruction line. Test: a long normal-day post (stop flag on, 10 positions held) arrives complete with both lines.
<!-- copy ends -->

### 8. 2026-11-04 evening, archive 1: "Michael's decisions after the Wednesday review (2026-11-04, evening)"

Builder's note (not Michael's words): Item A: approval of release A fixes 2 to 5 of "Proposed fixes" in the Wednesday 2026-11-04 review (no NOT FLAT while the close-out's own sells work, one close-out per day, the listing checked against stored entries, the logging and wording) as design still in force; fix 1 (sell remainders after two syncs without a stop) is superseded; item B (Thursday a load day) and the deploy plan are spent. Superseded in part (listed under "Superseded in part"): Fix 1 only: "Michael's decisions for the speed release (2026-11-05, evening)" item 3 (sell 3 seconds after the stop is cancelled), itself replaced by A4 in "Release of 2026-11-12 (built 2026-11-11, night)" (a fresh stop at once, BARE_GRACE_MS 0), both in build-c2-log-archive-1.md

<!-- copy begins: the builder's record (not Michael's words) -->
- **A. Approved: fixes 1 to 5 as release A.** Before fix 1: check Alpaca's documentation first hand, run the read-only check of Tuesday's full-size trades, and make fix 1 work even while a partly filled take-profit still holds the remaining shares (cancel it first if needed), with the gap as short as possible. Each fix gets a test that fails without it; then the secret scan, the full suite and one build-reviewer round.
<!-- copy ends -->

### 9. 2026-11-04 evening, archive 1: "Release B (built 2026-11-04, evening; code only, not deployed)"

Builder's note (not Michael's words): Release B items 1 to 4 for load days (1 free a symbol the moment its exit fills, from live order updates; 2 enter on any new print at least 1 second after the last entry; 3 exits 1 cent above and 2 cents below the signal price; 4 one share per entry) and the required no-oversell and never-without-a-stop test; item 5, the 60 second time limit, is superseded; item 3 is partly reshaped by later decisions. Superseded in part (listed under "Superseded in part"): Item 5: build-c2-log-archive-1.md, "Michael's decisions for the speed release (2026-11-05, evening)" item 2 (remove the load-day 60 second time limit). Item 3 partly: the same decision's item 4 (load-day limit entries, take-profit width chosen by replay) and "Michael's approval of the speed release (2026-11-16, about 1 PM), saved verbatim" item 3a (entries at the price seen plus 1 cent, load days); live updates later made the first source on all days (speed release item 1)

<!-- copy begins: the builder's record (not Michael's words) -->
Michael's approval (2026-11-04, evening):
- items 1 to 4, load days only, normal days unchanged;
<!-- copy ends -->

<!-- copy begins: the builder's record (not Michael's words) -->
- a test that the change can never oversell or leave a position without a stop.
<!-- copy ends -->

### 10. 2026-11-05 evening, archive 1: "Michael's decisions for the speed release (2026-11-05, evening)"

Builder's note (not Michael's words): Items 1, 2, 4, 5 and 6 (events first with timers as sized backstops; no load-day 60 second limit; load-day limit entries with take-profit from the price seen; short refusal backoff with the 100 ceiling counting refused orders; quieter Discord and the footer rule, which CLAUDE.md cites as decision 6) and the daily stop-gap measurement half of item 3; the 3 second stop-gap wait of item 3 is superseded; the review and deploy plan are spent. The 100 a minute ceiling of item 5 holds on normal days; on a load day, while its window is on, the ceiling is 150. Superseded in part (listed under "Superseded in part"): Item 3, the 3 second wait: build-c2-log-archive-1.md, "Release of 2026-11-12 (built 2026-11-11, night)", A4 (BARE_GRACE_MS 0, a fresh stop at once; the deploy post says the 3 second wait is gone). Item 4 partly: "Michael's approval of the speed release (2026-11-16, about 1 PM), saved verbatim" item 3a (load-day entries at the price seen plus 1 cent, not at or below it); "Michael's decisions after the Friday review (2026-11-06, after the close)" item 5 ("Load days only: raise the orders-a-minute ceiling to 150 (Michael's ruling). Normal days stay at 100."): item 5's 100 a minute ceiling on load days

<!-- copy begins: the builder's record (not Michael's words) -->
1. Scope: all 10 items of "Thursday 2026-11-05 session review", section 5, plus the Discord changes in point 6. Events first (live order updates, the price stream); timers only as backstops sized by the request budget; every interval set from Thursday's measurements.
2. Remove the load-day 60 second time limit.
3. Stop-gap wait: sell shares left without a stop 3 seconds after Alpaca cancels the stop. Measure and report daily how many of those sold shares would have filled at their take-profit within the next 5 seconds, and the dollars gained or lost versus waiting.
4. Load-day entries become limit orders at or below the price seen, with the take-profit set from that price. Replay Thursday's prints to choose the take-profit width (1 to 5 cents, at least 1, 2, 3 and 5 tested) and how long an unfilled entry waits before it is cancelled (1 to 5 seconds). Record the replay table. Both become load-day settings.
5. Cut the 60 second wait after a refused entry to a short backoff justified from the data (seconds, not a minute). The 100 a minute ceiling stays and still counts refused orders.
6. Discord, quieter: one limits post; one consolidated reply per message (one short line per command, then the full list once); routine confirmations on one line; alerts kept full and loud; the footer only where it applies. Fold in the wording backlog (resume while over the loss limit, no "sold everything" when already flat, Armed text after a load off, the duplicate part of split posts, fewer "Research input" lines). Before and after of the main messages in this log.
<!-- copy ends -->

### 11. 2026-11-05 evening, archive 1: "Michael's ruling on the load-day pass rule (2026-11-05, evening; no code changes)"

Builder's note (not Michael's words): The definitions: a load day is judged on orders Alpaca accepted a minute, filled entries reported alongside with a note and not deciding the verdict, and refused orders not accepted but still counted against the ceiling; the thresholds (about 90 accepted for 10 of 15 minutes, inconclusive below) are superseded. Superseded in part (listed under "Superseded in part"): The threshold lines only: build-c2-log-archive-1.md, "Michael's decisions after the Friday review (2026-11-06, after the close)" (pass rule: highest accepted orders a minute reported; holds if no rate-limit errors, remaining never below the reserve in force, no safety sale delayed, close-out flat), quoted by builds/daily-review-brief.md; "Michael's decisions after the Friday review (2026-11-06, after the close)" item 5 ("Load days only: raise the orders-a-minute ceiling to 150 (Michael's ruling). Normal days stay at 100."): "the 100 a minute ceiling" against which refused orders count, on load days (150 there)

<!-- copy begins: the builder's record (not Michael's words) -->
Asked after the speed release, because limit entries split "entries" into two numbers: orders Alpaca accepts, and entries that then fill (the replay: accepted orders reach the 100 ceiling every minute; filled entries about 54 a minute at best). Michael's answer: **a load day passes on accepted orders a minute, the stack's capacity against Alpaca's limit. Filled entries a minute are reported alongside, with a separate note, but they do not decide the verdict.**
<!-- copy ends -->

<!-- copy begins: the builder's record (not Michael's words) -->
- **Reported alongside, not part of the verdict:** filled entries a minute (per minute and the busiest 60 seconds), with a separate note on why they differ from accepted orders (unfilled limit entries cancelled after 5 seconds, paper's fill delay). Orders Alpaca refused do not count as accepted, but they still count against the 100 a minute ceiling.
<!-- copy ends -->

### 12. 2026-11-06 after the close, archive 1: "Michael's decisions after the Friday review (2026-11-06, after the close)"

Builder's note (not Michael's words): Items 1, 2, 4 and 5 (lost exits sold at once; the summary looks up every missing order; the loss-stop estimate stays shadow with the 5 second check as the main loss stop; the 150 ceiling on load days only) and the pass rule, still quoted in builds/daily-review-brief.md; item 6 (check paid plans) is spent; item 7 (scaled reserve) is superseded; the review and deploy plan are spent. A separate later rule for simulations and reviews exists ("Michael's pass rule for the simulations and reviews (2026-11-16, about 6:20 PM...)"); both review briefs still quote the 2026-11-06 rule for session reviews, so it is not a supersession. Item 1's "target 1 to 2 seconds" is a target: the fast sale waits up to 2.5 s (risk.ts FAST_LOST_EXIT_WAIT_MS = 2_500), a figure not in his words; item 3 (the 3 second sale measurement, started when the sale is sent) is dropped whole by his answer 8 of 2026-12-14, night (entry 187); the fast sale's 2.5 s against his "target 1 to 2 seconds" is still listed for him. Superseded in part (listed under "Superseded in part"): Item 7: build-c2-log-archive-1.md, "Michael's decisions after the scaled reserve's round 4 (2026-11-07, early morning)" ("Drop the scaling", reserve fixed at 80 for good); build-c2-log-archive-1.md, "Release of 2026-11-10: fixes A, B, C and the load-day changes", Michael's approval of 2026-11-10 evening item 3 (after the mid-day pause a load day turns normal: the 75 dollar cap and the 150 a minute ceiling end): item 5's 150 ceiling now lasts only until the mid-day pause; archive 24, entry 187 item 8 ("Drop the 3 s sale measurement."): item 3 whole (the 3 second sale measurement)

<!-- copy begins: the builder's record (not Michael's words) -->
1. Lost exits: when the live updates show a filled buy with both exits cancelled, sell at once (target 1 to 2 seconds).
2. The summary looks up every missing order, buys and sells, with no cap, and drops the false "carried" note.
3. The 3 second sale measurement starts when the sale is sent.
4. Fix the loss-stop estimate's timing. It stays in shadow; the 5 second check stays the main loss stop.
5. Load days only: raise the orders-a-minute ceiling to 150 (Michael's ruling). Normal days stay at 100.
<!-- copy ends -->

<!-- copy begins: the builder's record (not Michael's words) -->
**Load-day pass rule for this test:** report the highest accepted orders a minute; it holds if there are no rate-limit errors, remaining requests never drop below the reserve in force, no safety sale is delayed, and the close-out is flat.
<!-- copy ends -->

### 13. 2026-11-06 evening, archive 1: "Michael's decisions after group 1 round 2 (2026-11-06, evening)"

Builder's note (not Michael's words): The ruling on dips (Allow safety-work dips: only new entries must never spend below the reserve), still applied by the review briefs, and the early wake-up fix design (built, v12); the release 11 deploy with the reserve at 80 is spent.

<!-- copy begins: the builder's record (not Michael's words) -->
- **Release 11: "Both."** Deploy release 11 now with the reserve fixed at 80 as in v10 (item 7's scaling not shipped; items 1 to 5 go live; flatten exposure the same as v10's). Also build the wake-up fix (early wake-ups in the sell path and the close-out skip their extra look when Alpaca's budget is near the reserve, and fewer wakes per wait; a flatten test with spread-out update timing at 1 to 30 positions) with a third group 1 review, deployed before 7:30 AM Monday only if it passes.
- **Monday's pass rule, how a dip below the reserve counts: "Allow safety-work dips."** It holds if new entries never spend below the reserve. A dip caused only by cancels, syncs, loss-stop reads or sales is reported with its size but does not fail the day, as long as there are no rate-limit errors and no safety sale is delayed (and the close-out is flat).
<!-- copy ends -->

### 14. 2026-11-07 early morning, archive 1: "Michael's decisions after the scaled reserve's round 4 (2026-11-07, early morning)"

Builder's note (not Michael's words): Drop the scaling (reserve fixed at 80 for good, in CLAUDE.md); the request for a proposal on lighter polling of the flatten command's slow-cancel corner is kept as backlog (the 2026-11-16 release's lighter flatten polling may close it; unverified), and so is the request to propose raising the loss stop retry's per-check cap of 15; the request to propose raising its budget above 60 a minute is superseded. Superseded in part (listed under "Superseded in part"): "Michael's decisions (2026-11-17, about 9:10 AM), saved verbatim", his answer "Free to 75" (the loss stop's re-sells use the whole shared 75): the request to propose raising the retry's budget above 60 a minute

<!-- copy begins: the builder's record (not Michael's words) -->
- **Item 7: "Drop the scaling."** The reserve stays fixed at 80 for good (v12 as deployed). The open-symbol count and the per-minute reserve statistics stay; the scaled formula stays switched off (`RESERVE_SCALING = false`). The branch `reserve-scale` is left unmerged, as the record. No more rounds this weekend.
- **The flatten command's slow-cancel corner: "Propose next week."** After Monday, a short proposal for lighter polling in the flatten command (fewer looks while cancels are pending, sized by the request budget), with the simulator numbers. No code until Michael approves.
- **Added to the same proposal (Michael, 2026-11-07): the loss stop's retry budget.** After the daily loss stop fires, entries are blocked, so propose raising the retry's request budget above 60 a minute (`LOSS_STOP_REQUESTS_PER_MINUTE` in `risk.ts`), sized to what routine work leaves after the stop, and never below the reserve of 80. The proposal must show, in the simulator, how much this shortens the time positions sit without exits (30 open symbols, slow cancels), and how much of that time is Alpaca's own cancel time, which the stack cannot shorten. Context: on 2026-11-07 the simulator showed the loss stop's first sale is one round (13 to 42 requests, lowest remaining 30 from a start 8 below the reserve, no rate-limit answer, so it does not share the flatten command's thin margin), but with 7 second cancels it left 7 to 30 of 30 positions unsold. Those go to the retry, which may wait for room because the first sale's requests count against the 60. The retry also has a per-check cap of 15 requests every 5 seconds (`LOSS_STOP_RETRY_PER_CHECK`), which would bind if only the 60 were raised, so the proposal covers both caps. No code until Michael approves.
<!-- copy ends -->

### 15. 2026-11-09 evening, archive 1: "Michael's decisions after the Monday review (2026-11-09, evening)"

Builder's note (not Michael's words): Item 1 (log why a sale is blocked) and item 3 (the mid-day cycle design: trade to 10:30, mid-day close-out, deploys only while flat and paused, resume under the same limits, go or hold, paused from 1:30 PM, a start-up with no positions does not sell everything); item 2 (write the proposal) and the round approval are spent. The "2:55 close-out code" in item 3 names the regular close-out's code; the close-out itself has been at 2:45 PM since his decisions of 2026-11-24 (item 3).

<!-- copy begins: the builder's record (not Michael's words) -->
1. **Approved: a logging-only change** recording why a sale is blocked (Alpaca's held and available quantities, the open orders counted, the order list's age). Review and deploy before 7:30 AM Tuesday.
<!-- copy ends -->

<!-- copy begins: the builder's record (not Michael's words) -->
3. **New, in the same document: a mid-day cycle** (trade from the open to 10:30 AM, a mid-day close-out with the 2:55 close-out code, deploys allowed only while flat and paused, resume under the same day's limits, a resume or keep-paused command, paused from 1:30 PM if nothing was deployed, a start-up with no positions not selling everything, a mid-day review brief).
<!-- copy ends -->

### 16. 2026-11-09 evening, archive 1: "Michael's decisions on the proposal (2026-11-09, evening)"

Builder's note (not Michael's words): Item 1 (release 1 as A steps 1, 2 and 4, B and C of builds/c2-proposal-2026-11-09.md, with A step 3 held) and item 3, the answers on part D (a plain restart in the pause stays paused; go and hold; automatic resume after a deploy unless hold; the mid-day pass rule; the deploy script pauses Healthchecks); his request of that day, saved only in builds/c2-proposal-2026-11-09.md, is now copied into the live log and is entry 185; the change-of-plan line, item 2 and item 4 were one-night instructions, spent. Refined later (not replaced): Partly refined, not replaced: the mid-day pause deploy route also needs Michael's written yes in market hours from "Michael's decisions of 2026-11-13 (about 12:50 AM, on the stopped night release), saved verbatim" item 5; the hand-cycle fallback deploys only through the own-stop route (CLAUDE.md).

<!-- copy begins: the builder's record (not Michael's words) -->
1. **Release 1:** A steps 1, 2 and 4, B and C (A step 3 held until Tuesday's logs). Group 1 and group 2 reviews, up to two rounds each. Deploy as soon as group 1 passes.
<!-- copy ends -->

<!-- copy begins: the builder's record (not Michael's words) -->
3. **D's answers:** a plain restart during the pause stays paused; the commands are `go` and `hold`; automatic resume after a deploy unless `hold` is set; the pass rule is the daily rule with "the mid-day close-out is flat by about 10:35" in place of the close-out; the deploy script pauses the Healthchecks check during a mid-day deploy. The CLAUDE.md deploy-rule exception written as proposed (done); `builds/midday-review-brief.md` updated with the pass rule.
<!-- copy ends -->

### 17. 2026-11-09 evening, archive 1: "Release 1, group 1 review round 1 (2026-11-09, evening): CHANGES REQUIRED. Group 2 round 1: CHANGES REQUIRED. Fixed."

Builder's note (not Michael's words): Michael's choice "Fixed allowance": a position's first sale is never limited; a retry of a stuck entry that does not fit waits for room; each retry is counted at 10 requests (still so: his decision 1 of 2026-11-17, about 9:10 AM, "admits on today's 10, sends 3, gives back 7"; risk.ts STUCK_TRY_REQUESTS = 10). The allowance's own 40 a minute is superseded, and its 15 in any 5 seconds no longer belongs to stuck retries alone: 15 in any 5 seconds is now the whole shared budget's (request-budget.ts BUDGET_PER_5S = 15). The quoted answers are the option labels he picked; the option texts are the builder's wording, and only his choice is his. Superseded in part (listed under "Superseded in part"): "Michael's approval of the redesign (2026-11-14, about 5:00 PM), saved verbatim" (decision 1, a shared request budget of 60 a minute and 15 in any 5 seconds, and change A), then "Michael's decisions (2026-11-17, about 8:25 AM), saved verbatim", decision 2 (stuck sales at 60 a minute within a shared budget of 75): the stuck-retry allowance of its own (40 a minute; its 15 in 5 seconds now the shared budget's)

<!-- copy begins: the builder's record (not Michael's words) -->
**Michael's choice (asked, 2026-11-09, evening): "Fixed allowance".** Short retries of stuck entries share at most 40 Alpaca requests a minute and 15 in any 5 seconds, like the loss stop's retry; each retry counted at 10 requests (at most 8 measured in the simulator); a retry that does not fit waits for room. A position's first sale is never limited, nor a retry held by visible orders (one full attempt per sync, as before). (`risk.ts`: `STUCK_RETRY_PER_MINUTE`, `STUCK_RETRY_PER_5S`, `STUCK_RETRY_COST`, `takeRetryRoom`, `retryDue`.)
<!-- copy ends -->

### 18. 2026-11-09 evening, archive 1: "Michael's decision after release 1's STOP AND FLAG (2026-11-09, evening), and the fix"

Builder's note (not Michael's words): The design in "Fix + one more round": room for stuck retries goes to the stuck position waiting longest, taking turns, and the 5 minute alert is sent by the clock; the extra review round is spent. Of the figures it repeats, 40 a minute is superseded, and 15 in 5 seconds no longer belongs to stuck retries alone: it is now the whole shared budget's (as entry 17 says). The quoted answers are the option labels he picked; the option texts are the builder's wording, and only his choice is his. Superseded in part (listed under "Superseded in part"): "Michael's approval of the redesign (2026-11-14, about 5:00 PM), saved verbatim" (decision 1, a shared request budget of 60 a minute and 15 in any 5 seconds, and change A), then "Michael's decisions (2026-11-17, about 8:25 AM), saved verbatim", decision 2 (stuck sales at 60 a minute within a shared budget of 75): the figures "still 40 a minute and 15 in 5 seconds"

<!-- copy begins: the builder's record (not Michael's words) -->
Asked with the finding: **"Fix + one more round"**: give the allowance's room to the stuck position that has waited longest (taking turns, still 40 a minute and 15 in 5 seconds), send the 5 minute alert by the clock, a test where 5 to 8 are stuck and a late one is freed; one more group 1 round (round 3); deploy before 7:30 AM only if it passes.
<!-- copy ends -->

### 19. 2026-11-09 night, archive 1: "Release 2, review round 1 fixes (2026-11-09, night; branch `midday-cycle`)"

Builder's note (not Michael's words): Michael's answers (a) mid-day close-out retries within 60 Alpaca requests a minute, starting 20 seconds apart (now with backoff), one alert when a try ends not flat and the 5 minute alert, and (b) early-close days run the cycle at 10:30. "Never below the reserve of 80" and the fixed 20 second pace are superseded. Superseded in part (listed under "Superseded in part"): "Michael's approval of the redesign (2026-11-14, about 5:00 PM), saved verbatim" (decision 1, a shared request budget of 60 a minute and 15 in any 5 seconds, and change A): change A lets close-out retries (P1 tries) go below the reserve of 80, down to a floor of 20, replacing "never below the reserve of 80"; "Michael's decisions of 2026-11-13 (morning, after v21), saved verbatim" item 3 ("The retry rule: confirmed, a maximum number of tries or a maximum rate, always with backoff. Bring the older loops you found (the close-out retry, the database retries) into line in tonight's build."): the fixed "every 20 seconds" (20 s is now the first wait; the mid-day retries wait longer while nothing sells, at most 60 s)

<!-- copy begins: the builder's record (not Michael's words) -->
Group 1 round 1: CHANGES REQUIRED (3 blocking). Group 2 round 1: CHANGES REQUIRED (2 blocking). Michael's answers, asked tonight, word for word: (a) on retries when a try ends not flat: "Request budget: Keep trying every 20 seconds, but only within 60 Alpaca requests a minute (like the loss stop's retry), never below the reserve of 80", "plus one alert when a try ends not flat and the 5 minute alert if still not flat"; (b) early-close days: "Run it at 10:30" (no half-day skip). Nothing deployed. Paper only.
<!-- copy ends -->

### 20. 2026-11-09 night, archive 1: "Michael's decisions on the round 1 fixes (2026-11-09, night) and the rebase onto v14"

Builder's note (not Michael's words): Keep it (the missing-exit check stands aside from 10:30 until the mid-day close-out is flat) and Accept 10 (at most 10 positions per mid-day retry, in turn).

<!-- copy begins: the builder's record (not Michael's words) -->
- **The missing-exit check off from 10:30 until the mid-day close-out is flat (commit `38f5114`): "Keep it".** Asked because it was outside the listed fixes and money-touching.
- **At most 10 positions per mid-day retry, in turn (`MIDDAY_RETRY_SYMBOLS`): "Accept 10".** The first try at 10:30 is not capped.
<!-- copy ends -->

### 21. 2026-11-09 night, archive 1: "Michael's decision on the alerts at 10:30: "Mid-day owns it""

Builder's note (not Michael's words): Mid-day owns it: while the mid-day close-out is selling, the stuck-entry 5 minute alert stands aside.

<!-- copy begins: the builder's record (not Michael's words) -->
While the mid-day close-out is selling (10:30 until flat), release 1's stuck-entry 5 minute alert stands aside; the close-out's own two alerts cover those positions (3 alerts instead of 4). Messaging only: `SyncOptions.middayOwnsSelling` in `risk.ts` (it gates only `escalateIfDue`), passed by the worker from `middayOwnsSelling`. Tests: a unit test (no 5 minute alert while it owns selling, once afterwards) and a full-day test (stuck from 10:27, freed at 10:39: the stuck alert, the mid-day close-out's alert, no stuck-entry 5 minute alert, sold once freed). 494 tests pass, type check clean; both pieces caught when taken out.
<!-- copy ends -->

### 22. 2026-11-10 evening, archive 1: "Release of 2026-11-10: fixes A, B, C and the load-day changes (built 2026-11-10, evening; branch `release-2026-11-10`)"

Builder's note (not Michael's words): Items 1 to 3: fixes A, B and C, more logging for a sale noticed late, the loss stop going about 4 dollars over accepted as a known limit, the load window from 8:45 to the 10:30 pause, and the load day turning normal after the pause (in CLAUDE.md); the build, review, deploy and brief-writing instructions are spent.

<!-- copy begins: the builder's record (not Michael's words) -->
**Michael's approval (2026-11-10, evening), word for word:** "Approved for tonight, one release, before 7:30 AM Wednesday: 1. Fixes A, B and C as proposed. Yes to more logging when a sale is noticed late. The loss stop going about 4 dollars over is accepted. 2. Load days: the load window runs from 8:45 AM until the 10:30 mid-day pause (not 9:00), so the mid-day close-out runs with about 30 positions open. This tests the uncapped first close-out try under load. 3. After the mid-day pause on a load day, the day turns normal: the $75 cap and the 150 a minute ceiling end, and the afternoon uses the day's approved normal limits (largest position and 100 a minute). This replaces the rule that kept the $75 cap all day once load was on. Tests that fail without each change, secret scan, full suite, group 1 and group 2 reviews, up to two rounds each pre-approved. Deploy only if group 1 passes; post the "live" line. Write builds/midday-review-brief.md for a load-day morning (including the first close-out try's request count against the limit, and any blocked sale with its logged quantities)."
<!-- copy ends -->

### 23. 2026-11-10 evening, archive 1: "The guard on the recount (commit `b0009ff`) and Michael's answers (2026-11-10, evening)"

Builder's note (not Michael's words): His three answers: the recount from the holding only when the entry holds the whole symbol, keep the narrow-case lookup, keep the 75 dollar cap until the pause.

<!-- copy begins: the builder's record (not Michael's words) -->
- **Michael's answers** (asked under the standing rule, since these go beyond "as proposed"), word for word: recount source "Yes, as built (Recommended)" (from the holding the wait already reads, only when the entry holds the whole symbol, no extra request; the proposal's "cancel answer" has no body at Alpaca); the narrow-case lookup "Keep the lookup (Recommended)"; the cap between 10:30:00 and the pause "Keep 75 until the pause (Recommended)". These were builder's choices above; they are now his decisions.
<!-- copy ends -->

### 24. 2026-11-11, archive 1: "Wednesday 2026-11-11 slowdown investigation: simulation and Fly metrics (written at about 12:40 PM; local and read only)"

Builder's note (not Michael's words): Michael's standing requirement of 2026-11-11: an afternoon load window on any day, set by a command while flat and paused at mid-day, with load-day limits. Refined later (not replaced) by his answers of 2026-11-11 (the 150 ceiling for that window, the command resuming trading, accepted until 1:30 PM), his rulings of 2026-11-12 (at most 30 minutes, then a close-out to flat) and his decision E of 2026-11-13; CLAUDE.md carries it as a standing requirement.

<!-- copy begins: the builder's record (not Michael's words) -->
**Michael's standing requirement (2026-11-11), recorded in CLAUDE.md:** an afternoon load window on any day, set by a command (proposed `load afternoon`) while flat and paused at mid-day, with load-day limits, the cheap-symbol screen at the pause if the morning was not a load day, ending at the 2:00 PM last entry. Not buildable, reviewable and deployable before 1:30 PM today; the first item in tonight's build.
<!-- copy ends -->

### 25. 2026-11-11 about 12:30 PM, archive 1: "Release of 2026-11-11: `load afternoon`, self-monitoring, the no-copy fix (built 2026-11-11, early afternoon; branch `release-2026-11-11`)"

Builder's note (not Michael's words): Items 1 to 3: the no-copy fix to the gate, the per-minute self-monitoring with FLY_METRICS_TOKEN kept on the Mac only, and the load afternoon answers (up to 150 a minute in that window, the command resumes trading, accepted until 1:30 PM, feed switch to the cheap names at the pause while flat), all reflected in CLAUDE.md; items 4 and 5 (build order, Thursday plan) are spent.

<!-- copy begins: the builder's record (not Michael's words) -->
**Michael's approval (2026-11-11, about 12:30 PM), word for word:** "1. Approved: the no-copy fix to the order gate. Group 1 review. 2. Approved: the per-minute self-monitoring (CPU, memory, event-loop delay, time per entry decision, stored in the database). Add to the daily and mid-day review briefs: read Fly's CPU allowance and throttling with FLY_METRICS_TOKEN from my Mac. Keep that token on my Mac only; never put it on Fly. 3. Load afternoon, my answers: Yes: during the afternoon load window, orders a minute may go up to 150, above the day's approved limit (my ruling; only for that window). The command resumes trading itself. Latest time it is accepted: 1:30 PM Central. Agreed: on a normal morning, switch the price feed to the 30 cheap names at the pause, while flat. 4. Build order tonight: load afternoon, then the self-monitoring, then the fix. Tests that fail without each change, secret scan, full suite, group 1 and group 2 reviews, up to two rounds each pre-approved. Deploy after the close and before 7:30 AM Thursday, only if group 1 passes. Post the "live" line. 5. Thursday: a load day in the morning (8:45 to 10:30), which checks the fix past 7,000 orders. The mid-day review should compare Fly's CPU allowance and the time per decision against today's. Set a mid-day wait the same way as today (start at 10:31, run builds/midday-review-brief.md once flat, post a line when done)." His standing requirement of the same morning is in CLAUDE.md ("Standing requirement (Michael, 2026-11-11): an afternoon load window on any day").
<!-- copy ends -->

### 26. 2026-11-11 about 9:40 PM, archive 1: "Summary fix release (2026-11-11, night; Fly release v18)"

Builder's note (not Michael's words): The summary design (sliced or paged Alpaca reads, partial lists handled, 10 second limit) and, from his correction, a goal time is not a stop and the time until the deadline (then 7:30 AM; 8:00 AM CT since his answer 9 of 2026-12-14, night, entry 187) is used when 3 or more hours remain; never fewer than 3 review rounds is superseded; the 11 PM goal and the resume reply fix are spent. Superseded in part (listed under "Superseded in part"): The round count only: CLAUDE.md, "Change (Michael, 2026-12-14, about 8:30 AM CT; word for word)": each group runs until its first PASS, at most three rounds, replacing never fewer than 3 review rounds; archive 24, entry 187 item 9 ("Change the build and review deadline in the docs from 7:30 AM to 8:00 AM CT, matching the off-hours checker."): the 7:30 AM time

<!-- copy begins: the builder's record (not Michael's words) -->
Michael's request (about 9:40 PM Central), word for word: "1. Summary fix first, its own release: slice the summary's Alpaca reads (5-minute windows or paged), handle partial lists, keep the 10 second limit. Group 2 review, up to two rounds. Deploy before 11 PM if it passes, so today's summary posts. Also fix the wrong resume reply." His correction later that night: "every group gets up to 3 review rounds, not 2. The 11 PM time for the summary fix is a goal ... Standing rule from now on: never fewer than 3 review rounds, and use all available time before 7:30 AM when 3 or more hours remain." (recorded in CLAUDE.md).
<!-- copy ends -->

### 27. 2026-11-11 about 10:15 PM, archive 1: "Release of 2026-11-12 (built 2026-11-11, night)"

Builder's note (not Michael's words): A4 (a remainder after a partial take-profit ends at its fresh stop or the next close-out), A5 (the fast sale), A3 set aside, the screen running when load afternoon is sent, the resend reply, part D (the stack's own part fails past 5 seconds of any wait the design does not list) and step 3 on hold; his full answers, saved only at the end of builds/c2-proposal-2026-11-12.md, are now copied into the live log and are entry 186; the split and the review and deploy line are spent. Checked against the exit pair approval and the fresh-stop pause. The builder's question in that release's record ("Asked Michael at about 11:25 PM: if part A fails its last group 1 round, deploy part C alone on v18, or nothing?") was closed as spent by his answer 1 of 2026-12-14, night (entry 187). Superseded in part (listed under "Superseded in part"): Partly, A4 for remainders: build-c2-log-archive-1.md, "Michael's approval of the exit pair (2026-11-21, Saturday afternoon), saved verbatim" item 1 ((a) the original take-profit price, which updates his November 12 ruling for remainders, when exit pairs are on); the remainder rechecks were changed by "Michael's change to the remainder rechecks (2026-11-13, evening), saved verbatim"

<!-- copy begins: the builder's record (not Michael's words) -->
Michael's approval (about 10:15 PM Central): his answers at the end of `builds/c2-proposal-2026-11-12.md` (A4 fallback approved, remainder ends at its fresh stop or the next close-out; A5 fast sale approved; A3 set aside; split pre-approved: "if the last round fails on part C alone, deploy A and A5 with C off"; screen runs when `load afternoon` is sent; resend reply; part D approved with "The stack's own part fails past 5 seconds of any wait the design does not list"; step 3 on hold), and "Group 1 and group 2, up to 3 rounds each, using all the time until 7:30 AM. Deploy only if group 1 passes. Post the "live" line saying whether load afternoon is on."
<!-- copy ends -->

### 28. 2026-11-12 about 12:30 PM, archive 1: "Release of 2026-11-12, afternoon (Michael's request of about 12:30 PM; built 12:30 to about 1:10 PM, not deployed during market hours)"

Builder's note (not Michael's words): Items 1 to 3 (fast-sale and fresh-stop events stored; tradability check at every screen; the afternoon window at most 30 minutes then a close-out to flat with no automatic return) and the ruling that load afternoon is accepted when flat with the stop flag on before 1:30 PM; the deploy ruling for this afternoon was made permanent by ruling D. Superseded in part (listed under "Superseded in part"): The deploy ruling only: build-c2-log-archive-1.md, "Michael's rulings of 2026-11-12, afternoon (on tonight's proposals), saved verbatim", D (flat with the stop flag on kept permanently, no time-of-day conditions, a written yes in market hours)

<!-- copy begins: the builder's record (not Michael's words) -->
Michael's request, verbatim (the parts that are build instructions): "Build now, one release: 1. Store the fast-sale and fresh-stop events in the database (logging only). 2. Tradability check: every screen (morning and load afternoon) asks Alpaca whether each symbol is tradable and drops any that is not, so OMH cannot happen again. Log what was dropped. 3. A short afternoon load window: load afternoon runs for at most 30 minutes, then a close-out to flat (the mid-day close-out code). No automatic return to normal after it; entries end at 2:00 anyway." His two rulings for the afternoon: "A deploy is allowed while the account is flat and the stop flag is on (as safe as the mid-day pause)" and "In this release, load afternoon is also accepted when the account is flat and the stop flag is on, before 1:30 PM; it clears the stop and starts the window." Target: live by 1:20 PM, or a "not ready" by 1:15.
<!-- copy ends -->

### 29. 2026-11-12 afternoon, archive 1: "Michael's rulings of 2026-11-12, afternoon (on tonight's proposals), saved verbatim"

Builder's note (not Michael's words): Rulings A to E and the addition to D (take-profit cancels counted as stop exits; ruling B, the 15 second limit on an unclear fresh stop, shipped ON in the weekend release; CPU index; deploy check routes and the explicit market-hours yes; load afternoon on a normal morning after go then stop or flatten), in CLAUDE.md; the opening deploy line and the review-round line are spent or restate standing rules. Checked against the exit pair approval and the fresh-stop pause: fresh stops and ruling B were not removed there.

<!-- copy begins: Michael's words -->
A. Take-profit cancels: no order change. Review scripts count "take-profit cancelled, then stop filled" as a stop exit.

B. Approved with changes: time limit 15 seconds, not 60. A fresh stop still unclear 15 s after it was sent: cancel it by client id, wait for Alpaca's cancel, sell the remainder through the checked sell path, post the alert mentioning Michael at once, and one line when it resolves. Look up unclear fresh stops every 5 seconds, not 30. Store time-to-confirm for every fresh stop, so the share confirmed after 15 s can be reported. Group 1 review.

C. Approved: CPU proposals 1, 2 and 3 (gate reads unsorted; index in the cache updated on insert and update; account view and sync use the same active set). Group 1 review.

D. Deploys: keep "flat with the stop flag on" in the deploy check permanently, and drop its time-of-day conditions (after the mid-day close-out, before 1:30 PM). During market hours a deploy also needs Michael's explicit go-ahead for that deploy. Every other condition stays: flat at Alpaca, no open orders, Michael's own stop (stop or flatten, never the daily loss stop), reviewed commit, clean checkout. Update the CLAUDE.md market-hours rule to say this. Group 1 review.

E. load afternoon on a normal morning: allow it after go and then stop or flatten, under the same conditions as the load-day route (flat at Alpaca, no open orders, not-flat flag off, Michael's own stop, never the daily loss stop, before 1:30 PM). It clears the stop, runs the screen with the tradable check to switch to the load list, and starts the 30 minute window. Group 1 for the logic, group 2 for the messages, including the stop-refusal wording that now says the window cannot start today.
<!-- copy ends -->

<!-- copy begins: the builder's record (not Michael's words) -->
Michael's addition to D (2026-11-12, afternoon), verbatim: "On D: set the market-hours go-ahead flag only after I have written an explicit yes for that specific deploy in this session or in Discord commands. Never infer it from stop, flatten, an earlier approval or a standing rule. Record that in CLAUDE.md with the rule."
<!-- copy ends -->

### 30. 2026-11-13 about 12:50 AM, archive 1: "Michael's decisions of 2026-11-13 (about 12:50 AM, on the stopped night release), saved verbatim"

Builder's note (not Michael's words): Items 4 to 6: the reading of B's 15 seconds (B only for fresh stops on remainders), the mid-day pause route also needing his written yes in market hours, and the standing rule that every retry loop has a limit and a backoff (both in CLAUDE.md); items 1 to 3 (fix round, split, deploy) are spent. Superseded in part (listed under "Superseded in part"): Partly, the reason in item 4 (remainders have no take-profit by design): build-c2-log-archive-1.md, "Michael's approval of the exit pair (2026-11-21, Saturday afternoon), saved verbatim" item 1 (remainders get the original take-profit price when exit pairs are on); the 15 second reading itself stands

<!-- copy begins: Michael's words -->
> 4. Your reading of B's 15 seconds is right. B applies only to fresh stops on remainders, which have no take-profit by design (my ruling of 2026-11-11).
> 5. The November 9 mid-day pause route: also needs my written yes during market hours. My written approval of a mid-day fix counts as that yes.
> 6. New standing design rule for CLAUDE.md: every retry loop has a limit and a backoff; no loop may retry without bound.
<!-- copy ends -->

### 31. 2026-11-13 morning, archive 1: "Michael's decisions of 2026-11-13 (morning, after v21), saved verbatim"

Builder's note (not Michael's words): Item 2's leftovers (with live updates down, the order check every 10 seconds, not 30, which the code still does; timed-out stop state stored with a start-up protection check; timed-out cancel retries under the request limit), item 3 (his confirmation of the retry rule: a maximum number of tries or a maximum rate, always with backoff, which answers the reading CLAUDE.md still marks for him to confirm) and item 4 (load on accepted until 8:15 AM, the screen at 8:15, Armed at 8:25) are in force; item 1 (the B fix round and its deploy) and item 5 (that day's plan) are spent. The speed release's 6 s and 2 s order check (2026-11-16) never shipped, so it does not replace the first leftover.

<!-- copy begins: Michael's words -->
> 2. Leftovers:
>    - With live updates down, check every 10 seconds, not 30.
>    - Store timed-out stop state in the database. At start-up, check every open position's protection at Alpaca, and treat any fresh stop not confirmed working as unprotected (the B path).
>    - Put timed-out stop cancel retries under the stuck-retry request allowance, so total requests can never exceed Alpaca's limit.
> 3. The retry rule: confirmed, a maximum number of tries or a maximum rate, always with backoff. Bring the older loops you found (the close-out retry, the database retries) into line in tonight's build.
> 4. Load-day deadline: load on accepted until 8:15 AM Central; the screen runs at 8:15; Armed stays at 8:25. Confirm the screen reliably finishes in 10 minutes; if not, propose moving Armed to 8:28.
<!-- copy ends -->

### 32. 2026-11-13 about 10:15 AM, archive 1: "Michael's decisions of 2026-11-13 (about 10:15 AM, after ruling B's round 9), saved verbatim"

Builder's note (not Michael's words): Item 1 (B switched on, which shipped in the weekend release) and item 2 (the no protective stop alert says only what the stack knows); item 3, the weekend standing approval, is spent.

<!-- copy begins: Michael's words -->
> 1. Yes: tonight's build carries B's last fix with B switched on, together with items 2 to 4.
> 2. Fix the alert wording at its root: the "no protective stop" alert (with B on and on v21) says only what the stack knows, e.g. "I can't confirm a protective stop for X; checking, and I will sell if still unconfirmed." It must be true whether or not a stop rests at Alpaca. This covers round 9's case and the v21 false alert (13 of 1,500 runs).
<!-- copy ends -->

### 33. 2026-11-13 afternoon, archive 1: "Michael's additions to the weekend build (2026-11-13, afternoon), saved verbatim"

Builder's note (not Michael's words): items 1 to 4 (act on the live report of the stop cancel with list-lag rechecks as backup; a refused fresh stop logged once; refused entries shown apart in the morning line; per-step sync times and sync_slow); the deploy and frozen-commit lines were one-time, spent. Superseded in part (listed under "Superseded in part"): item 1's recheck steps changed by "Michael's change to the remainder rechecks (2026-11-13, evening)" (then every 2 s up to 30 s), and its backup follow-up syncs were replaced by the redesign's list-lag looks: build-c2-log-archive-1.md, "Michael's approval of the redesign (2026-11-14, about 5:00 PM), saved verbatim" (one shared request budget and one protection loop replace the per-feature allowances and timers; design builds/c2-redesign-2026-11-14.md sections 1 and 6.1)

<!-- copy begins: Michael's words -->
> 1. The 11 to 16 second remainder misses: first log the stop's state as the quick check sees it. Then act when Alpaca's live update reports the stop's cancel as complete (not pending), and keep quick rechecks at about 0.5, 1 and 2 seconds as a backup, as lost exits already have. Test with the pending-cancel timing seen today. Report the expected time without a stop.
> 2. A refused fresh stop is logged once, not also as a failed sale.
> 3. The morning line's entry count shows refused entries separately.
> 4. Log the time of each step inside a sync, so a slow sync like today's 11 seconds can be diagnosed.
<!-- copy ends -->

### 34. 2026-11-13 evening, archive 1: "Michael's change to the remainder rechecks (2026-11-13, evening), saved verbatim"

Builder's note (not Michael's words): the recheck steps (0.5, 1, 2, then every 2 s, up to 30 s), kept unchanged by the redesign as the list-lag look steps; the charge to the stuck-retry allowance is superseded and the frozen-commit and review lines were one-time. Superseded in part (listed under "Superseded in part"): the stuck-retry allowance it charged was removed by the shared budget (list-lag looks became P2 work inside it): build-c2-log-archive-1.md, "Michael's approval of the redesign (2026-11-14, about 5:00 PM), saved verbatim" (one shared request budget and one protection loop replace the per-feature allowances and timers; design builds/c2-redesign-2026-11-14.md sections 1 and 6.1)

<!-- copy begins: Michael's words -->
> Change: the remainder rechecks run at 0.5, 1, 2, then every 2 seconds (not 4), still for up to 30 seconds. They count against the stuck-retry request allowance, so many remainders at once can never exceed it. Do not change frozen commit e163089 while round 5 runs; make this change after round 5 reports, on top of its result, with its own review round. Update the expected-time table.
<!-- copy ends -->

### 35. 2026-11-13 evening, archive 1: "Michael's decisions after the fix (a) round 7 STOP AND FLAG (2026-11-13, evening), saved verbatim"

Builder's note (not Michael's words): item 2 (a finding about the build log or a test label only does not block a deploy; record it and fix it after); items 1, 3 and 4 were one-time round and deploy instructions for b1bd65c, spent.

<!-- copy begins: Michael's words -->
> 2. From here, a finding about the build log or a test's label only (no code fault, no wrong behavior) does not block the deploy: record it and fix it after the deploy. A finding about code, behavior or a test that fails to test what it claims still blocks.
<!-- copy ends -->

### 36. 2026-11-14 about 5:00 PM, archive 1: "Michael's approval of the redesign (2026-11-14, about 5:00 PM), saved verbatim"

Builder's note (not Michael's words): A (P1 tries may go down to a floor of 20, P2 stops at 80), B (the end-of-day close-out retry budgeted, never refused from 2:58 PM CT) and decisions 2 to 6, 8 and 9; decision 7 and the build and deploy line were one-time. Decision 2's "20 kept for P1": the code keeps 35 of the shared 75 for P1 tries (request-budget.ts P1_KEEP = 35), the builder's arithmetic in the release he approved on 2026-11-17; his words say 20; he accepted the code's 35 on 2026-12-14, night (entry 187 item 7). Superseded in part (listed under "Superseded in part"): decision 1 (60 a minute) raised to a shared 75 with stuck retries at 60 by build-c2-log-archive-1.md, "Michael's answer on the stuck retries' ceiling (2026-11-17, about 7:35 AM)" and "Michael's decisions (2026-11-17, about 8:25 AM)" decision 2 (stuck retries 60 of a shared 75); the deploy timing replaced by "Michael's decision of 2026-11-15 (Sunday night): deploy the redesign tonight"; "Michael's decisions from Monday's end-of-day review and Tuesday's mid-day review (2026-11-24, about 11:50 AM CT), saved verbatim" item 3 ("Close-out time: set it back to 2:45 PM permanently."): B's 2:55 (the end-of-day close-out is at 2:45 PM; "from 2:58 PM Central it is never refused" stands)

<!-- copy begins: Michael's words -->
> A. The reserve exists for safety work. P1 tries (sales of shares without a confirmed stop, close-out retries, loss-stop re-sells) may go below the reserve of 80, down to a floor of 20. P2 tries (rechecks, lookups) stop at 80. This changes behaviour items 7 and 10 and decision 5.
> B. The 2:55 close-out retry is budgeted, but from 2:58 PM Central it is never refused, so the account always gets flat before the close.
> Decisions: 1) 60 a minute and 15 in any 5 seconds; 2) P1 before P2 with 20 kept for P1; 3) confirmed, no give-back; 4) first tries counted, never refused; 5) as in A; 6) all retries join, with B; 7) go live, v22 as the fallback; 8) budget first, loop second; 9) behaviour items 1 to 9 and 11 approved, with 7 and 10 changed by A and B.
<!-- copy ends -->

### 37. 2026-11-14 Saturday night, archive 1: "Michael's rulings on the four open items (2026-11-14, Saturday night), saved verbatim"

Builder's note (not Michael's words): rulings 1 to 4 (one round per stuck retry, the next as soon as the budget has room and at least 2 s later; unclear stop lookups urgent at floor 20; retry room and the loop's reads as built) and the answer that a remainder whose take-profit our cleanup cancelled still gets its fresh stop; the CPU measurement and the rounds and deploy line were one-time.

<!-- copy begins: Michael's words -->
1. The overdraft: option (a), one round per retry, and the next retry is scheduled as soon as the budget has room, at least 2 seconds later, not a fixed longer backoff. Test that a stuck sale still retries within a few seconds when room exists.
2. Blocked stop lookups: option (ii), make them urgent work (floor of 20).
3. Retry room: keep as built; revisit with live data.
4. The loop's reads: keep as routine work.
The extra requests: explained and accepted.
<!-- copy ends -->

<!-- copy begins: the builder's record (not Michael's words) -->
**Michael's answer (2026-11-14, night) to the builder's question on ruling 1's side effect** (a remainder whose take-profit cancel lands between one-round retries would be seen with no exits and sold at market instead of getting its A4 fresh stop): "Fresh stop still (Recommended)": a remainder whose take-profit our own cleanup cancelled still gets its fresh stop when it is next seen with no exits, not a market sale.
<!-- copy ends -->

### 38. 2026-11-14 night, archive 1: "Michael's rulings, round 2 (a5e4b86): group 1 CHANGES REQUIRED, Michael's answer, and fixes"

Builder's note (not Michael's words): Michael's answer "Rechecks leave room": while a stuck retry waits for room, list-lag rechecks may draw only if they leave room for it; the 35 figure moved with the budget change. The quoted answers are the option labels he picked; the option texts are the builder's wording, and only his choice is his. Superseded in part (listed under "Superseded in part"): the figures (45, 35) changed with build-c2-log-archive-1.md, "Michael's answer on the stuck retries' ceiling (2026-11-17, about 7:35 AM)" and "Michael's decisions (2026-11-17, about 8:25 AM)" decision 2 (stuck retries 60 of a shared 75); the hold itself was kept (P2 held while a stuck retry waits, per the 60 of 75 build notes)

<!-- copy begins: the builder's record (not Michael's words) -->
**Michael's answer (2026-11-14, night) to the builder's question** (the 45 counts list-lag rechecks too; while the order list keeps lagging they hold the total near 38 and a stuck sale was not retried for 204 s): "Rechecks leave room (Recommended)": while a stuck retry waits for room, list-lag rechecks may draw only if they leave room for it (their share is in effect 35 while one waits).
<!-- copy ends -->

### 39. 2026-11-15 about 9 PM, archive 1: "Michael's approval of 2026-11-15 (Sunday, about 9 PM), saved verbatim"

Builder's note (not Michael's words): the hold counter (logging only, group 2 review), built and live since v23; the two speed proposal items were a one-time request, carried into the speed proposal. Superseded in part (listed under "Superseded in part"): its deploy timing (with the redesign at Monday's mid-day pause) replaced by "Michael's decision of 2026-11-15 (Sunday night): deploy the redesign tonight"

<!-- copy begins: Michael's words -->
> Approved: the counter for when the low-priority hold is in force (logging only), group 2 review. Deploy it with the redesign at Monday's mid-day pause, not before.
<!-- copy ends -->

### 40. 2026-11-16 about 10:45 AM, archive 1: "Michael's mid-day build request (2026-11-16, about 10:45 AM), saved verbatim"

Builder's note (not Michael's words): items 1, 3 and 4 (an order check right after the live-update connection reconnects; record the missing fast-sale outcome; fix the morning line's count), built in v24; the deploy and proposal lines were one-time. Superseded in part (listed under "Superseded in part"): item 2 (side-by-side missing-exit sales) replaced by "Michael's ruling on item 2 and the afternoon plan (2026-11-16, about 11:50 AM)" and then dropped by build-c2-log-archive-1.md, "Michael's change of direction (2026-11-16, about 6:15 PM, in the session), saved verbatim" (tonight's release ships without side-by-side sales; selling stays one at a time)

<!-- copy begins: Michael's words -->
> 1. Run an order check immediately after the live-update connection reconnects.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
> 3. Record the missing fast-sale outcome.
> 4. Fix the morning line's count.
<!-- copy ends -->

### 41. 2026-11-16 about 12:55 PM, archive 1: "Michael's messaging fix for tonight's release (2026-11-16, about 12:55 PM), saved verbatim"

Builder's note (not Michael's words): the bot recognizes "Yes, deploy <commit> now." in commands and only acknowledges it, never acting itself (built in v30).

<!-- copy begins: Michael's words -->
> Messaging fix for tonight's release: the bot should recognize a deploy approval line in commands ("Yes, deploy <commit> now.") and reply "Deploy approval for <commit> noted; the builder will deploy it if every check passes." instead of "I did not understand". The bot must not act on it itself; it only acknowledges. Group 2 review.
<!-- copy ends -->

### 42. 2026-11-16 about 1 PM, archive 1: "Michael's approval of the speed release (2026-11-16, about 1 PM), saved verbatim"

Builder's note (not Michael's words): ruling 2 (the reserve stays 80 since none of 40, 50, 60 passed) and ruling 3 (load entries at the price seen plus 1 cent, shipped as v28); ruling 7 (the deploy-approval acknowledgement) is carried by "Michael's messaging fix for tonight's release (2026-11-16, about 12:55 PM)", so not excerpted here. Superseded in part (listed under "Superseded in part"): rulings 1, 4 and 5 (the 1-second pass and 6 s order check, the 20 s view, the four stuck-retry items) and the answer never shipped: build-c2-log-archive-1.md, "Tonight's release without side-by-side (`speed-nosbs`)" (Michael's answer of about 7:15 PM: if worse than v24, no deploy, Tuesday runs on v24), "Michael's night build request (2026-11-16, about 8:50 PM, in the session), saved verbatim" (new branch on v24, none of the speed code) and "Michael's decisions (2026-11-17, about 9:10 AM)" decision 2 (stack frozen except bug fixes); only ruling 3 was ported (v28); ruling 6 (side-by-side) dropped by build-c2-log-archive-1.md, "Michael's change of direction (2026-11-16, about 6:15 PM, in the session), saved verbatim" (tonight's release ships without side-by-side sales; selling stays one at a time)

<!-- copy begins: Michael's words -->
> 2. Item 2, the reserve: pre-approved, use the lowest of 40, 50 or 60 that never gets a rate-limit answer in the 30-position flatten simulation. If none passes, keep 80 and tell me.
> 3. Item 3a, option A: entries priced at the price seen plus 1 cent, load days only for now. Confirm in Alpaca's documentation that "immediate or cancel" is not allowed on brackets. Also measure, read only, how many of this morning's unfilled entries would have filled between 5 and 10 s, for option B later.
<!-- copy ends -->

### 43. 2026-11-16 afternoon, archive 1: "Michael's answers on the speed release questions (2026-11-16, afternoon), saved verbatim"

Builder's note (not Michael's words): answer 7 (the gate left alone, its own 15 s refresh) and the working rule to keep building without waiting and send questions together with a recommendation unless one blocks all progress (kept as in force since nothing later replaced it). Superseded in part (listed under "Superseded in part"): answers 3 and 5 concern speed-branch code that never shipped: build-c2-log-archive-1.md, "Tonight's release without side-by-side (`speed-nosbs`)" (Michael's answer of about 7:15 PM: if worse than v24, no deploy, Tuesday runs on v24), "Michael's night build request (2026-11-16, about 8:50 PM, in the session), saved verbatim" (new branch on v24, none of the speed code) and "Michael's decisions (2026-11-17, about 9:10 AM)" decision 2 (stack frozen except bug fixes); only ruling 3 was ported (v28); answer 4 (close-out retries stay at 60) restated under the 75 budget by "Michael's instruction (2026-11-17, about 9:50 AM)"

<!-- copy begins: Michael's words -->
> 7. Option (b): leave the gate alone; about 15 s with entries flowing is fine.
> From here, keep building and reviewing without waiting on me. If new questions come up, collect them and send them together, with your recommendation for each, unless one blocks all progress. Never print any token or key.
<!-- copy ends -->

### 44. 2026-11-16 afternoon, archive 1: "12. Recommended fixes, as a proposal only (no code)"

Builder's note (not Michael's words): Michael's answer to question 6: plus 1 cent entries apply in every load window, the afternoon load window on a normal day included.

<!-- copy begins: the builder's record (not Michael's words) -->
**Michael's answer to question 6 (2026-11-16, afternoon), saved verbatim:** "Question 6: yes, plus 1 cent applies in the afternoon load window too, as built." So ruling 3's entry price (the price seen plus 1 cent) applies in every load window, the afternoon load window on a normal day included; no change.
<!-- copy ends -->

### 45. 2026-11-16 evening, archive 1: "Michael's answers on the end-of-day questions (2026-11-16, evening), saved verbatim"

Builder's note (not Michael's words): answer 1 (accept Alpaca's close-out waits and measure them daily) and answer 2 (the largest position stays checked at the price seen); the close-position research, answer 3 and the Tuesday load morning were one-time.

<!-- copy begins: Michael's words -->
> Answers: 1) Accept and measure daily; also research, read only, whether Alpaca's close-position call (cancelling the exits and selling in one step on Alpaca's side) would shorten the 2:55 gap, as a proposal for later. 2) Keep the limit as the price seen. 3) Revisit after tonight's release. Tuesday will be a load morning to test the plus-1-cent entries; make sure the mid-day brief measures fill rate, requests per entry and lost exits against today.
<!-- copy ends -->

### 46. 2026-11-16 about 6:15 PM, archive 1: "Michael's change of direction (2026-11-16, about 6:15 PM, in the session), saved verbatim"

Builder's note (not Michael's words): item 1's rule that selling stays one at a time (no side-by-side sales) and Michael's pass rule for simulations and reviews (still the reviews' verdict); item 2's simulation, the pre-approved fallbacks and "clearly better" were for that night, spent.

<!-- copy begins: Michael's words -->
> Change of direction:1. Tonight's release ships without side-by-side sales: selling stays one at a time as on v24. Everything else approved goes in (plus 1 cent entries, the 1-second pass, fewer reads, the four stuck-retry items, lighter flatten polling, the deploy-approval reply). Review both groups; deploy by 7:30 AM only if both pass.2. In parallel, simulate one simple rule instead of side-by-side sales: while any position lacks a confirmed stop, new entries stop and low-priority work gives way, until every position is protected or sold. Compare against v24 and against the side-by-side build, for 10 lost exits in a busy load window and for a close-out shortly after: time from lost exits to each sale, rate-limit answers, entries lost. If it is clearly better with 0 rate-limit answers, add it to tonight's release with its own review; otherwise bring me the results tomorrow.Never print any token or key.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
> Pass rule for the simulations and reviews: no rate-limit answer may hit a sale, cancel or close-out step, and none may delay any position's sale. Up to 2 isolated rate-limit answers per scenario are acceptable on low-priority requests (entries, rechecks, reads), each recovered within a second and never two in a row. Design for zero.
<!-- copy ends -->

### 47. 2026-11-16 about 8:50 PM, archive 1: "Michael's night build request (2026-11-16, about 8:50 PM, in the session), saved verbatim"

Builder's note (not Michael's words): item 1 (cancel fix, live since v26), item 2 (protect-first, built and shipped switched off, never switched on), item 4 (the close-out time as a setting) and item 5 (the logging gap fix; close-out retries ahead of stuck retries, shipped switched off); the bar and deploy lines were for that night. Superseded in part (listed under "Superseded in part"): item 3 (first tries paced) dropped by "Michael's morning decisions (2026-11-17, about 5:05 AM, in the session), saved verbatim" decision 3; item 4's 2:45 test value later confirmed for good by "Michael's decisions from Monday's end-of-day review and Tuesday's mid-day review (2026-11-24, about 11:50 AM CT)" item 3

<!-- copy begins: Michael's words -->
> 1. Cancel fix first: a flatten or close-out sends each cancel once and then waits for its result (live update or one lookup) instead of re-sending every round.
> 2. Protect-first, designed properly: while any position lacks a confirmed stop, new entries stop and low-priority work gives way, with a time limit of about 30 s, after which entries resume at a reduced rate.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
> 4. The close-out time becomes a setting; set it to 2:45 PM Central for the test.
> 5. Fix the 15-in-5-seconds logging gap; close-out retries go ahead of stuck retries; measure flatten's request use after the cancel fix.
<!-- copy ends -->

### 48. 2026-11-16 about 10:30 PM, archive 1: "Night build, round 1 (1622f8c): group 1 CHANGES REQUIRED"

Builder's note (not Michael's words): overnight instruction 1 (priority for any judgment call: fastest protection first, then fewest rate-limit answers on sale, cancel or close-out steps, then entries a minute), kept as in force because nothing later replaced it; the item 3 rework, the bar and instructions 2 to 6 were for that night (6 is also a CLAUDE.md standing rule). Michael confirmed on 2026-12-14, night, that it stays a standing rule (entry 187 item 5).

<!-- copy begins: Michael's words -->
> 1. Priority for any judgment call: fastest protection of positions without a stop first, then fewest rate-limit answers on sale, cancel or close-out steps, then entries a minute.
<!-- copy ends -->

### 49. 2026-11-17 about 5:05 AM, archive 1: "Michael's morning decisions (2026-11-17, about 5:05 AM, in the session), saved verbatim"

Builder's note (not Michael's words): decision 1's accepted trade-off of the cancel fix (the 7 rare small losses, slower sale after repeated cancel failures), decision 2's question 5 (the 2:45 NOT FLAT alert after 3 minutes, built in v27) and decision 3 (no first-try pacing; close-out first tries unpaced); fix (a) measured worse and stayed out, (b) was not built, the deploy was one-time.

<!-- copy begins: Michael's words -->
> 1. Cancel fix: I accept the trade-off (the 7 rare small losses and the slower sale after repeated cancel failures). Deploy 95fc178 now, before the open, while flat, under the outside-market-hours rules. Post the "live" line.
> 2. Then build now, on top of it: protect-first fix (a) first (a running lost-exit sale gives way to a close-out at its next round), measured on its own; then (b) (the stuck-sale backoff counts from the first refusal); and question 5 (the 2:45 close-out's NOT FLAT alert after 3 minutes while it keeps waiting).
> 3. Agreed: drop first-try pacing; keep close-out first tries unpaced; decide Alpaca's 2:55 hold after today's figures.
<!-- copy ends -->

### 50. 2026-11-17 about 7:50 AM, archive 1: "Michael's message of 2026-11-17 (about 7:50 AM), saved verbatim"

Builder's note (not Michael's words): item 2: while a stuck sale waits for room, new entries give way (the governor holds them back); item 1 was a one-time status question.

<!-- copy begins: Michael's words -->
> 2. On the stuck sale: your own trace said it waits for room under Alpaca's 200 a minute, which entries fill in a busy window. My ruling means: while a stuck sale is waiting for room, new entries give way (the governor holds entries back) so Alpaca's room goes to the sale. Build and measure that against the bar. The budget at 75 is pre-approved too if it passes, but treat entries giving way as the main fix. Target the mid-day pause for my written yes.
<!-- copy ends -->

### 51. 2026-11-17 about 8:25 AM, archive 1: "Michael's decisions (2026-11-17, about 8:25 AM), saved verbatim"

Builder's note (not Michael's words): decision 2 (stuck sales at 60 of a shared budget of 75, urgent work keeps its 15), decision 3 (the 15 second limit's sale counts as a stuck sale) and decision 4 (no time cap on the entries hold); decision 1 and requests a to c were one-time.

<!-- copy begins: Michael's words -->
> 2. Yes: raise stuck sales to 60 a minute, accepting 1 to 3 extra rate-limit answers in those 2 cases, but only in the version where urgent work keeps its 15 (shared budget 75) and the three behaviour tests (timed-out stop, unclear stop) pass. Build it on top of entries-give-way, measure together, both groups; mid-day if ready, otherwise tonight.
> 3. Yes, the wider reading.
> 4. Agreed, no time cap.
<!-- copy ends -->

### 52. 2026-11-17 about 9:10 AM, archive 1: "Michael's decisions (2026-11-17, about 9:10 AM), saved verbatim"

Builder's note (not Michael's words): decision 1 (the cheap stuck retry, version C, live since v29), decision 2 (after that release the stack is frozen except bug fixes and what paper tests show; next phase the strategy; also in CLAUDE.md) and his answer "Free to 75" for the loss stop's re-sells (quoted inside the builder's record block below); decision 3 was that day's plan.

<!-- copy begins: Michael's words -->
> 1. Cheap retry: build version C for real (admits on today's 10, sends 3, gives back 7). Judge it on the cases where Alpaca accepts sales, per my item (c). Report the refused-for-30-s cases, but they do not block. Do not chase the cause of the scenario 2 rows now; log it. Both groups review; ship tonight with the 60/75 build if both pass.
> 2. After tonight's release, the stack is frozen except for bug fixes and what today's paper tests show is needed. The next phase is the trading strategy.
<!-- copy ends -->

<!-- copy begins: the builder's record (not Michael's words) -->
**Michael's answer (2026-11-17, about 9:30 AM), saved verbatim.** Asked: "With the shared budget at 75, how should the daily loss stop's re-sells be limited? ... Held to 60 (as built and reviewed) ... Free to 75 ...". His answer: "Free to 75". So the loss stop's re-sell no longer takes `RULED_MINUTE_CAP` (the `ruledCap` option is removed); it may use the whole shared 75 and shares the urgent 15. Close-out retries keep their 60 (the mid-day test's 104 otherwise). The round 8 test's bound is the shared 75 again, and the loss-stop test now pins the answer: with 55 in the minute a re-sell check of 15 goes (70, above 60, within 75), with 61 it sends nothing; passing `closeOut: true` for the loss stop makes it fail (checked). Comments and both brief bullets updated. Being reviewed afresh by group 1 (this change only) and by group 2 in its round 3.
<!-- copy ends -->

### 53. 2026-11-17 about 9:50 AM, archive 1: "Michael's instruction (2026-11-17, about 9:50 AM), saved verbatim"

Builder's note (not Michael's words): close-out retries held to 60 inside the 75; the deploy proposal, the v28 rollback and the no-more-deploys line were for that day.

<!-- copy begins: Michael's words -->
> At the mid-day pause, propose dd104f7 (the full release) instead of fdb9fc3 alone, since it has passed both groups. Name the commit in commands; I will write my yes. Agreed on close-out retries held to 60 inside the 75. v28 is the rollback. After the close, nothing more deploys today unless the paper tests or the reviews find a bug.
<!-- copy ends -->

### 54. 2026-11-17 about 11:00 AM, archive 1: "Michael's request for tonight's list (2026-11-17, about 11:00 AM), saved verbatim"

Builder's note (not Michael's words): load afternoon may start again the same day after his own stop or flatten ended the window early, only while flat and before 1:30 PM (also in CLAUDE.md).

<!-- copy begins: Michael's words -->
> For tonight's list: allow load afternoon to start again the same day if the earlier window ended early by my stop or flatten (still only while flat, before 1:30 PM). Group 1 review.
<!-- copy ends -->

### 55. 2026-11-17 about 11:45 AM, archive 1: "`load afternoon` again after an early end (branch `fix-load-again`, from `main` at v29's code)"

Builder's note (not Michael's words): Michael's answer: further restarts allowed, each needing his own stop or flatten inside the window, flat, the earlier close-out finished, before 1:30 PM.

<!-- copy begins: the builder's record (not Michael's words) -->
**Michael's answer (2026-11-17, about 11:45 AM), saved verbatim:** "Yes: further restarts allowed (each needs my own stop or flatten inside the window, flat, the earlier close-out finished, before 1:30 PM). Keep it as built."
<!-- copy ends -->

### 56. 2026-11-17 about 4:15 PM, archive 1: "Michael's decisions after the end-of-day review (2026-11-17, about 4:15 PM), saved verbatim"

Builder's note (not Michael's words): adjustment 3 (if the moved take-profit is built, log every move in live trading: accepted, stop cancelled by Alpaca, time to fill), built as take_profit_moved rows; decisions 1 to 4, the other adjustments and the addition (raise-stop trial, trailing research) were one-time.

<!-- copy begins: Michael's words -->
> 3. If it is built later, log every moved take-profit in live trading (accepted, stop cancelled by Alpaca, time to fill), so live trading gives the larger sample.
<!-- copy ends -->

### 57. 2026-11-18 about 11:00 AM, archive 1: "Michael's decision on the moved take-profit (2026-11-18, about 11:00 AM CT), saved verbatim"

Builder's note (not Michael's words): the moved take-profit's scope and design answers (all whole-account sales and named close-out retries, one bracket covering the whole holding, through the sell gate and budget, no retry, fallback to cancel-and-sell, one row per move, a reusable replace call) and his answers "Moves first" and "One bracket only"; the build timing and the client-id test were one-time. The quoted answers are the option labels he picked; the option texts are the builder's wording, and only his choice is his. Superseded in part (listed under "Superseded in part"): the 3 cent margin replaced by "Michael's decisions from the Thursday 2026-11-19 end-of-day review" A (2 cents); the price (bid minus 1 cent) replaced by build-c2-log-archive-10.md, "New session: Michael's instructions (Tuesday 2026-12-08, about 4:05 PM CT), saved verbatim", item 1 (P-all: every close-out move priced at the stop plus 2 cents whatever the quote's age), with its reach kept by "Michael's answers to the \"Waiting on you\" list (Tuesday 2026-12-08, received by 7:14 PM CT by `date`), saved verbatim" answers 3 and 4; the older pricing stays in the code, dormant behind the switch MOVE_PRICE_ALL_AT_FLOOR (on); build-c2-log-archive-10.md, "Michael's answers to the "Waiting on you" list (Tuesday 2026-12-08, received by 7:14 PM CT by `date`), saved verbatim" item 2 ("Fill wait: change it from 2 s to 3 s."): the 2 s fill wait ("no fill within 2 s", "wait up to 2 s", sales "up to about 2 s later"), now 3 s (moved-take-profit.ts MOVE_FILL_WAIT_MS = 3_000) Replaced in part (entry 244, 2026-12-29 evening): the fill wait gets extra time at the scheduled close-outs' and the afternoon load window's first tries.

<!-- copy begins: Michael's words -->
> Scope: all whole-account sales (both close-outs, flatten, the loss stop, the carried-position sale) and close-out retries of named symbols, on any day, load days included, for any position whose bracket has both legs open, is not partly filled, and whose selling limit (bid minus 1 cent) is at least 3 cents above its stop. Every other position keeps today's path.
> Design answers: the replace goes through the sell gate, the structure test and the shared request budget, with no retry (a refusal or no fill within 2 s falls back to today's cancel-and-sell for that symbol); set the stack's own client id on the replacement if Alpaca allows it, otherwise track the new id so it is never cancelled as someone else's order; partly filled legs keep today's path; check every cached id after a replace; make sure the live updates and the summary do not double count a replaced leg's fills; model the replace in the simulator before group 1 reviews it; store one row per move (accepted or refused with Alpaca's answer, stop cancelled by Alpaca, time to fill, fallback used).
> Build the replace call so the stepped stop raise can use it later in the strategy phase. Group 1 and group 2, up to 8 rounds each. Never print any token or key.
<!-- copy ends -->

<!-- copy begins: the builder's record (not Michael's words) -->
- **Order:** "Moves first". Send the replaces, wait up to 2 s (ending early when they fill), then today's path unchanged for everything left, including moves that did not fill. Other positions keep their stops during the wait, but their sales start up to about 2 s later, the loss stop's included. When nothing qualifies, there is no delay and no change.
- **Scope:** "One bracket only". Move only when a single bracket's take-profit covers the symbol's whole holding and no other sell is open on it; anything else takes today's path.
<!-- copy ends -->

### 58. 2026-11-18 about 12:45 PM, archive 1: "The moved take-profit build (2026-11-18, afternoon), branch `moved-tp-2026-11-18`"

Builder's note (not Michael's words): Michael's confirmation: every whole-account sale, the afternoon window's and the emergency close-outs included, uses the moves; the later flat accepted (about 2 s then, 3 s since 2026-12-08); load positions qualify by the same rule with no separate change. Superseded in part (listed under "Superseded in part"): build-c2-log-archive-10.md, "Michael's answers to the "Waiting on you" list (Tuesday 2026-12-08, received by 7:14 PM CT by `date`), saved verbatim" item 2 ("Fill wait: change it from 2 s to 3 s."): "flat about 2 s later" (now up to about 3 s) Replaced in part (entry 244, 2026-12-29 evening): the fill wait gets extra time at the scheduled close-outs' and the afternoon load window's first tries.

<!-- copy begins: the builder's record (not Michael's words) -->
**Michael's confirmation (2026-11-18, about 12:45 PM), saved verbatim:** "Confirmed: all whole-account sales, including the afternoon load window's close-out and the emergency close-out, use the moves. I accept the trade-off (flat about 2 s later, far less time without a stop). If I later widen the load-day stop, the same qualifying rule should let load positions use the moves without a separate change; confirm that holds. Never print any token or key."
<!-- copy ends -->

### 59. 2026-11-18 about 1:25 PM and 1:30 PM, archive 1: "Michael's request for 2026-11-19 (2026-11-18, about 1:25 PM CT), saved verbatim"

Builder's note (not Michael's words): the load afternoon stop and take-profit setting ("load afternoon stop N take M", ranges and defaults, that window only; also in CLAUDE.md) and the reviews reporting per-move rows; the normal-morning plan and deploy target were one-time.

<!-- copy begins: Michael's words -->
> For tomorrow: a normal morning (the 10:30 close-out tests the moved take-profit). Tonight, after 8a165fa is live, build a separate small change: the load window's stop distance becomes a setting (default 2 cents as today), which I can set for an afternoon load window, for example 5 cents, so load positions qualify for the moves. Group 1 and group 2. Target the mid-day pause for my written yes. Make sure the mid-day and end-of-day briefs report the per-move rows (accepted, stop cancelled by Alpaca, time to fill, fallback used) for every close-out and for a deliberate flatten I will send in the afternoon.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
> Add the take-profit to the same setting: "load afternoon stop 5 take 3" (stop 2 to 10 cents, take-profit 1 to 10 cents; each defaults to today's value if left out; that window only, then back to the defaults). The bot's reply shows both values in force. Same review and the mid-day pause deploy with my written yes. Tell me tonight exactly what to send for a normal morning.
<!-- copy ends -->

### 60. 2026-11-18 evening, archive 1: "Michael's ruling of 2026-11-18 (evening), verbatim"

Builder's note (not Michael's words): in a whole-account close-out, waits in the stack's own one-at-a-time sale queue do not fail the 5-second rule, reported apart with each position's time without a stop (also in CLAUDE.md); the one comparison was one-time.

<!-- copy begins: Michael's words -->
> Ruling: in a whole-account close-out, waits in our own one-at-a-time sale queue do not fail the 5-second rule. Report them separately with each position's time without a stop, and compare tomorrow's 10:30 close-out on v31 against today's.
<!-- copy ends -->

### 61. 2026-11-19 about 11:15 AM, archive 1: "Michael's request of 2026-11-19 (about 11:15 AM CT), saved verbatim"

Builder's note (not Michael's words): store why each position was skipped and whether the backup step actually sold (still recorded; the logging part of the answer repeats it with the one multi-symbol snapshot request); the OCO proposal became the exit pair, and the deploy yes was used. Superseded in part (listed under "Superseded in part"): the 5 s and 2 s stale limits were replaced in this same section by Michael's answer (option 4: quotes up to 30 s), and that quote-age rule by build-c2-log-archive-10.md, "New session: Michael's instructions (Tuesday 2026-12-08, about 4:05 PM CT), saved verbatim", item 1 (P-all: every close-out move priced at the stop plus 2 cents whatever the quote's age), with its reach kept by "Michael's answers to the \"Waiting on you\" list (Tuesday 2026-12-08, received by 7:14 PM CT by `date`), saved verbatim" answers 3 and 4; the older pricing stays in the code, dormant behind the switch MOVE_PRICE_ALL_AT_FLOOR (on)

<!-- copy begins: Michael's words -->
> Start now, alongside the load afternoon: when the stream's quote is older than 5 s, fetch a fresh quote from Alpaca's market-data API (separate from the trading request budget) before deciding whether a position qualifies for the move. Also store why each position was skipped, and whether the backup step actually sold. Group 1 and group 2, as many rounds as fit. Target: deploy by the flat-with-stop route after my afternoon flatten and before 2:40 PM, with my written yes, so the 2:45 close-out tests it. If not ready, deploy tonight.
<!-- copy ends -->

### 62. 2026-11-19 about 3:30 PM, archive 1: "Michael's decisions from the Thursday 2026-11-19 end-of-day review (about 3:30 PM CT), saved verbatim"

Builder's note (not Michael's words): A (the move's 2 cent margin above the stop, now the floor price of P-all; its "keep recording skip reasons" repeats the request of 2026-11-19 about 11:15 AM and shares the line), B (record each close-out's start and move-step start) and D (label the false late record); C (a 2:30 test) was done on 2026-11-23.

<!-- copy begins: Michael's words -->
> A. Approved: lower the move's margin from 3 cents to 2 cents above the stop. Keep recording skip reasons. Group 1 review.
> B. Approved: record when each close-out starts and when its move step starts.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
> D. Approved: label the false "late" record.
<!-- copy ends -->

### 63. 2026-11-19 evening, archive 1: "Michael's request of 2026-11-19 (evening), saved verbatim: a small fix for later"

Builder's note (not Michael's words): Michael's answer "Option 1: no change": the quote-check skip stays as worded (take-profit less than the margin plus 1 cent above the stop).

<!-- copy begins: the builder's record (not Michael's words) -->
- **Michael's answer, verbatim:** "Option 1: no change." So nothing is built; the rule as worded stays as it is in v34 (skip before the quote read when the take-profit is less than the margin plus 1 cent, now 3 cents, above the stop), and default load brackets keep reaching the quote read.
<!-- copy ends -->

### 64. 2026-11-20 after the mid-day review, archive 1: "Michael's decision after the Friday 2026-11-20 mid-day review, saved verbatim"

Builder's note (not Michael's words): every close-out starts on a timer at its due time (live since v35); the deploy, the 2 cent watch and item C were one-time.

<!-- copy begins: Michael's words -->
"Approved for tonight: start every close-out on a timer at its due time, instead of on the next 5-second pass. Group 1 and group 2; deploy after the close, before 7:30 AM Monday, only if both pass. Keep watching for a move exactly 2 cents above its stop in this afternoon's load window and my flatten. Item C (a 2:30 close-out to test Alpaca's hold) stays for a later day.
<!-- copy ends -->

### 65. 2026-11-20 afternoon, archive 1: "Michael's message of 2026-11-20 (afternoon), saved verbatim"

Builder's note (not Michael's words): near-term item: the carried-position sale gives way to any running close-out, so only one sale path runs at a time (not built; no later decision found); the flatten watch, deploy and review were one-time.

<!-- copy begins: Michael's words -->
Carried-position overlap: add to the near-term list, not tonight: the carried-position sale gives way to any running close-out, so only one sale path runs at a time.
<!-- copy ends -->

### 66. 2026-11-21 Saturday morning, archive 1: "Michael's weekend requests (2026-11-21, Saturday morning), saved verbatim"

Builder's note (not Michael's words): item 1 (record each Alpaca read time in the close-out's sale) and item 2 (the deploy-check tool lives in the repo and is the one used for every deploy; also in CLAUDE.md); item 3 (the exit pair proposal, switch off by default, trials) was carried out and its design is governed by "Michael's approval of the exit pair (2026-11-21, Saturday afternoon)".

<!-- copy begins: Michael's words -->
> 1. Approved: record the time of each read from Alpaca in the close-out's sale (logging only). Group 1 and group 2; deploy before 7:30 AM Monday only if both pass.
> 2. The deploy-check tool must live in the repo (for example tools/), committed and reviewed, not only in a temporary folder. Confirm the version in the repo is the one used for every deploy.
<!-- copy ends -->

### 67. 2026-11-21 Saturday afternoon, archive 1: "Michael's approval of the exit pair (2026-11-21, Saturday afternoon), saved verbatim"

Builder's note (not Michael's words): answers 1 to 4 (pair take-profit at the original price, refusal falls back to a plain stop then a market sale, a partly filled pair take-profit sells the rest with no second pair, pair on or off for that day only) and the off-hours checker refusing from 8:00 AM CT plus rollbacks through the reviewed checker (also in CLAUDE.md); answers 5 and 6, Monday's limits and the deploy line were one-time.

<!-- copy begins: Michael's words -->
> 1. (a) the original take-profit price (updates my November 12 ruling for remainders).
> 2. As recommended: plain stop at once if the pair is refused, then a market sale if that is refused too; an unanswered pair is looked up by id within 15 s.
> 3. As recommended: if the pair's take-profit fills only partly, cancel the rest and sell at market; no second pair.
> 4. As described: pair on / pair off, that day only, off each morning, survives a same-day restart.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
> Also: the off-hours checker refuses from 8:00 AM Central until the open on trading days (not 7:30). Rollback route: the prepared branch, through the reviewed checker. Monday's limits are approved (no load window).
<!-- copy ends -->

### 68. 2026-11-21 Saturday afternoon, archive 1: "Michael's answer on pair retries and Monday's waits (2026-11-21, Saturday afternoon), saved verbatim"

Builder's note (not Michael's words): at most one pair try per position; after a refusal later retries go straight to the plain stop then the market sale; Monday's waits were one-time.

<!-- copy begins: Michael's words -->
> Answer: at most one pair try per position. If the pair is refused once, later retries skip it and go straight to the plain stop, then the market sale. Build it, group 1 and group 2, deploy before 8:00 AM Monday only if both pass; otherwise keep as built.
<!-- copy ends -->

### 69. 2026-11-23 about 12:45 PM, archive 1: "Michael's trial and mid-day decisions (2026-11-23, about 12:45 PM CT), saved verbatim"

Builder's note (not Michael's words): items 2 (record when each fresh stop's old stop was known gone, sent and accepted) and 3 (the trial tool waits for T3's final status and takes symbols as an option); item 1 was that day's report. Superseded in part (listed under "Superseded in part"): item 4 (exclude ptest- orders from the 5-minute lines) restated and widened by "Michael's decisions from Monday's end-of-day review and Tuesday's mid-day review (2026-11-24, about 11:50 AM CT)" item 7

<!-- copy begins: Michael's words -->
2. Tonight, logging only: record for every fresh stop when the stack learned the old stop was gone, when it sent the new one, and when Alpaca accepted it, so cases like SNDK's 5.9 s can be judged against the 5-second rule.
3. Tonight: the trial tool waits for the stop's final status in T3, and takes the symbols as an option.
<!-- copy ends -->

### 70. 2026-11-23 about 1:20 PM, archive 1: "Michael's answer on the cancel times and the close-out time (2026-11-23, about 1:20 PM CT), saved verbatim"

Builder's note (not Michael's words): keep the two cancel times in the fresh-stop times; the close-out time part was decided later (2:45 for good) and the 3:07 wait was one-time. Superseded in part (listed under "Superseded in part"): the close-out time fallback superseded by "Michael's decisions from Monday's end-of-day review and Tuesday's mid-day review (2026-11-24, about 11:50 AM CT)" item 3

<!-- copy begins: Michael's words -->
"Yes, keep the two cancel times. I will choose the close-out time after today's end-of-day review; if I have not answered by 7:00 PM Central, set it back to 2:45 PM as planned. Keep the 3:07 wait."
<!-- copy ends -->

### 71. 2026-11-24 about 11:50 AM and 12:05 PM, archive 1: "Michael's decisions from Monday's end-of-day review and Tuesday's mid-day review (2026-11-24, about 11:50 AM CT), saved verbatim"

Builder's note (not Michael's words): items 1 (match leftovers by the entry's own id, skip fully protected positions), 3 (close-out at 2:45 PM permanently; also in CLAUDE.md), 4 (log why a partly filled pair waits; forget a stale pair record), 5 (failed overnight check alerts), 6 (the brief's correction), 7 (messaging backlog), and the answers "Not-flat, no mention" and "Fix it tonight"; "Yes, split" and the build line were one-time. The quoted answers are the option labels he picked; the option texts are the builder's wording, and only his choice is his. Superseded in part (listed under "Superseded in part"): item 2 and its 10 s trade-age answer (move priced from the latest trade) replaced by build-c2-log-archive-10.md, "New session: Michael's instructions (Tuesday 2026-12-08, about 4:05 PM CT), saved verbatim", item 1 (P-all: every close-out move priced at the stop plus 2 cents whatever the quote's age), with its reach kept by "Michael's answers to the \"Waiting on you\" list (Tuesday 2026-12-08, received by 7:14 PM CT by `date`), saved verbatim" answers 3 and 4; the older pricing stays in the code, dormant behind the switch MOVE_PRICE_ALL_AT_FLOOR (on); the answer "Not-flat, no mention" (at most once per 30 minutes, no mention) replaced for days with no session by build-c2-log-archive-15.md, "New session: Michael's instructions (Saturday 2026-12-12, evening), saved verbatim" items 1 to 3 (growing retry waits; one alert when failures start and one when they clear, a reminder at most every 6 hours), then for trading days outside market hours too by build-c2-log-archive-16.md, "Michael's answers on scope and alerts (Saturday 2026-12-12, evening), saved verbatim" ("All outside hours", "Same as no-session days", and on the alert cadence "Option 2. This covers only alerts about the check failing."), and its "no mention" for the 7:25 AM alert by "Michael's answers on the wrap-up (Saturday 2026-12-12, evening), saved verbatim" item 1 ("The 7:25 AM alert's @-mention: accepted, keep it.")

<!-- copy begins: Michael's words -->
1. Fix the SUNB false alert: the leftover-share step matches positions by the entry's own id, never by symbol alone, and skips any position that is fully protected. Group 1 review.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
3. Close-out time: set it back to 2:45 PM permanently.
4. Logging: record why a partly filled pair waits before its cancel and sale (GAP, UMC, MOS on Monday), and check whether the worker holds a stale pair record (Monday's UMC named today).
5. Any failed overnight check posts an alert (Monday's 2:11 AM timeout posted none).
6. Correct the brief's claim that a moved position is never without a stop: a take-profit that fills in pieces makes Alpaca cancel the stop at the first piece.
7. Messaging backlog, not tonight: clearer wording for the partly filled pair's market-sale alert; exclude test orders (ptest-) from the 5-minute lines and the daily summary.
<!-- copy ends -->

<!-- copy begins: the builder's record (not Michael's words) -->
- Item 5, which checks and whether to mention: "Not-flat, no mention" (only the not-flat check outside the session, posted in `alerts` without a mention, at most once per 30 minutes).
<!-- copy ends -->

<!-- copy begins: the builder's record (not Michael's words) -->
- Item 4, a stale broken-pair record: "Fix it tonight" (if confirmed: forget a remembered broken pair once Alpaca shows it ended, and at each new trading day; group 1 and group 2).
<!-- copy ends -->

### 72. 2026-11-24 about 12:35 PM, archive 1: "Tonight's build of 2026-11-24 (Michael's decisions 1 to 6): what was built"

Builder's note (not Michael's words): Michael's answer "Fix it tonight": a live partial-fill update of an exit pair marks that position for a lookup in its look. The quoted answers are the option labels he picked; the option texts are the builder's wording, and only his choice is his.

<!-- copy begins: the builder's record (not Michael's words) -->
**Michael's answer (2026-11-24, about 12:35 PM CT), to the builder's question on group 2's finding 1:** "Fix it tonight" (the live partial-fill update of an exit pair marks that position for a lookup in its look, as the live update of a bracket's ended exit already does; tested and reviewed with the rest).
<!-- copy ends -->

### 73. 2026-11-24 about 6:45 PM, archive 1: "Michael's decisions on the evening report (2026-11-24, about 6:45 PM CT), saved verbatim"

Builder's note (not Michael's words): item 1 (no change: the existing entry check keeps one position per stock; its "Drop the entry-id version." dropped the change his answers of that evening asked for, watching every position by its own entry id, which was never built) and item 2 (the fresh-stop pause proposal as recommended, single-position sales only, close-outs unchanged). His correction of answer 6 on 2026-12-14 (night; entry 190) confirms item 1 whole: the watch-by-entry-id change stays dropped, and nothing is built for it. Item 2 stands whole, "close-outs unchanged" included: option B (entry 204, decision 2), which would have skipped one look in whole-account sales, was built on `paging-worker-2026-12-15` (`bcf6c9d`), never reviewed or merged, and is shelved (entry 219, 2026-12-21 night).

<!-- copy begins: Michael's words -->
"1. No change: the existing entry check covers it. Drop the entry-id version.
2. The fresh-stop pause proposal is approved as recommended (drop the discarded reads; end the pause on Alpaca's live cancel confirmation; single-position sales only, close-outs unchanged). Group 1 and group 2; deploy after the close, before 8:00 AM, only if both pass.
<!-- copy ends -->

### 74. 2026-11-25 about 11:30 AM, archive 1: "Michael's decisions from Wednesday's mid-day review (2026-11-25, about 11:30 AM CT), saved verbatim"

Builder's note (not Michael's words): items 1 (no change to what follows an early end of the pause) and 2 (the missing-exit sale records its checks); the holiday check was one-time. Superseded in part (listed under "Superseded in part"): item 3 held by build-c2-log-archive-1.md, "Michael's answers of 2026-11-27 (afternoon), saved verbatim" (item 3 held, option (d); also CLAUDE.md standing rulings); item 4 (move priced from the latest trade when the quote is over 30 s old) replaced by build-c2-log-archive-10.md, "New session: Michael's instructions (Tuesday 2026-12-08, about 4:05 PM CT), saved verbatim", item 1 (P-all: every close-out move priced at the stop plus 2 cents whatever the quote's age), with its reach kept by "Michael's answers to the \"Waiting on you\" list (Tuesday 2026-12-08, received by 7:14 PM CT by `date`), saved verbatim" answers 3 and 4; the older pricing stays in the code, dormant behind the switch MOVE_PRICE_ALL_AT_FLOOR (on)

<!-- copy begins: Michael's words -->
1. No change to what follows an early end of the pause.
2. Yes: the missing-exit sale records its checks (logging only), so cases like AMBA-57 can be split.
<!-- copy ends -->

### 75. 2026-11-25 about 2:45 PM and 3:15 PM, archive 1: "Item 3: built, Michael's answers, in review (2026-11-25, afternoon)"

Builder's note (not Michael's words): Michael's answers on item 3 (held counts as not working; done_for_day and replaced treated like a cancel; switching item 3 off also turns off the instant wake; add the instant wake), kept as in force because they define the held item 3 branch for its revisit; the deploy lines (item 3 before Friday, items 2 and 4 as v42) were one-time. Superseded in part (listed under "Superseded in part"): item 3's deploy replaced by the hold in build-c2-log-archive-1.md, "Michael's answers of 2026-11-27 (afternoon), saved verbatim" (item 3 held, option (d); also CLAUDE.md standing rulings)

<!-- copy begins: Michael's words -->
- "Question 2: held does not count as working, as built. The extra end states (done_for_day, replaced) treated like a cancel: approved. Group 2's note: make switching item 3 off also turn off the instant wake, so off fully restores today's behaviour. Deploy item 3 before 8:00 AM Friday only if both groups pass."
<!-- copy ends -->

<!-- copy begins: the builder's record (not Michael's words) -->
- Earlier (about 2:45 PM CT), verbatim: "Item 2 and 4 deploy plan: approved (about 3:45 PM as v42). ... Question 1: add the instant wake, if it means the stack reacts at once to Alpaca's live report that the stop leg filled."
<!-- copy ends -->

### 76. 2026-11-25 about 3:30 PM, archive 1: "Michael's answers on Friday's half day (2026-11-25, about 3:30 PM CT), saved verbatim"

Builder's note (not Michael's words): one schedule tied to the actual close: mid-day cycle at 10:30 on half days, market hours for the deploy rule end at the actual close (also in CLAUDE.md), close-out 15 minutes and last entry relative to the actual close, reviews when the close-out is flat and when the summary posts, and the messaging backlog item naming an upcoming holiday or early close.

<!-- copy begins: Michael's words -->
"Friday: one consistent schedule, tied to the market's actual close, no special review schedule for short days.
1. Mid-day cycle at 10:30: yes.
2. Market hours for the deploy rule end at the actual close (12:00 Friday, per Alpaca's clock).
3. Confirm the close-out runs 15 minutes before the actual close (11:45 Friday) and the last entry is relative to the close too. If either is fixed to 2:45 or 2:00, fix it before Friday with group 1 and group 2.
4. Waits: the mid-day review once the 10:30 close-out is flat; the end-of-day review once the daily summary posts, whatever time that is.
5. Messaging backlog: the limits post names an upcoming holiday or early close.
<!-- copy ends -->

### 77. 2026-11-27 afternoon, archive 1: "Michael's answers of 2026-11-27 (afternoon), saved verbatim"

Builder's note (not Michael's words): item 3 held (option (d), revisit in the strategy phase; also in CLAUDE.md) and the undecided-limits mentions at 7:45 and 8:15 AM CT (live since v43).

<!-- copy begins: Michael's words -->
> Item 3: option (d), hold it; revisit in the strategy phase if live data shows the need.
> New, small: if the day's limits are still undecided at 7:45 AM Central, the bot posts a mention in commands asking me to approve; again at 8:15 AM if still undecided. Messaging only, group 2 review; deploy before 8:00 AM Monday if it passes.
<!-- copy ends -->

### 78. 2026-11-30 about 12:55 PM CT, archive 2: "Michael's trailing-stop request (2026-11-30, about 12:55 PM CT), saved verbatim"

Builder's note (not Michael's words): The trailing-stop design requirements 1 to 7 (fresh trades only, start after a gain, trail distance and minimum step, take-profit spacing, track raise ids on brackets and pairs without touching close-out moves, a daily trail switch off each morning, log every raise) and the uncapped mode are in force as built; the request for a proposal and "keep tomorrow's plan" are spent. Refined later (not replaced): Item 6 (switch off each morning) is extended, not reversed, by build-c2-log-archive-14.md "New session: Michael's instructions (Friday 2026-12-11, evening), saved verbatim" item 1 (trail on uncapped sent after the close is stored for the next trading day).

<!-- copy begins: Michael's words -->
> Proposal must cover, with recommended defaults (all adjustable later):
> 1. Price source: fresh trades only (at most 10 s old), never a stale bid; never raise the stop to or above the latest trade minus the trail distance.
> 2. Start: only after the position gains a set amount (recommend a default).
> 3. Trail distance in percent (default the day's stop percent) and a minimum step before each raise, so requests stay low; raises draw from the shared request budget, no retry, today's protection unchanged if a raise is refused.
> 4. Take-profit: what happens as the stop nears it (Alpaca requires take-profit above stop).
> 5. Track each raise's new order id; apply to brackets and exit pairs; never interfere with close-out moves.
> 6. A daily switch like pair on (for example trail on), off each morning.
> 7. Logging: every raise (old and new stop, price used, accepted or refused).
<!-- copy ends -->

<!-- copy begins: Michael's words -->
> Add to the trailing-stop proposal: an "uncapped" mode, where the take-profit is placed far away (for example 20%) so it almost never fills, and the trailing stop does the exiting, with close-out moves and exit pairs still working. Compare it with a stop-only entry (OTO, no take-profit) and Alpaca's native trailing stop: what each loses (close-out moves, pairs, any time without a stop), and whether raising a stop-only order's stop is confirmed or only inferred.
<!-- copy ends -->

### 79. 2026-11-30 about 3:10 PM CT, archive 2: "Michael's answers to the trailing-stop proposal (2026-11-30, about 3:10 PM CT), saved verbatim"

Builder's note (not Michael's words): Items 1 (design approved; stop never closer to the take-profit than the larger of 10 cents or 0.5%), 2 (up to 1 s wait for a safety sale during a raise, every wait logged), 4 (bracket stop X% take Y% command, ranges, daily reset, normal days only) and 5 (partly filled pair sales counted in the trading line, alerts keep only the unexpected); item 3 (Tuesday trial), the build order and the waits are spent.

<!-- copy begins: Michael's words -->
> 1. Approved: the design and defaults, including the two-trade check, with one change: the stop never goes closer to the take-profit than the larger of 10 cents or 0.5% of the price (not 3 cents).
> 2. Approved: the up-to-1 s wait for a safety sale during a raise. Log every such wait so we can see whether 1 s is enough.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
> 4. Bracket setting: a new command, "bracket stop X% take Y%", set with the limits. Tomorrow I will send "bracket stop 1% take 2%". The command accepts a stop from 1% to 2% and a take-profit from 1% to 20%, and refuses anything outside those ranges. It resets to the defaults each morning, and applies on normal days only for now (not load days or load windows; load days later).
> 5. Messaging change: partly filled pair sales leave alerts and are counted in the 5-minute trading line instead; alerts keep only the unexpected (refused sales, stops unconfirmed for any other reason, anything that mentions me).
<!-- copy ends -->

### 80. 2026-11-30 about 3:25 PM CT, archive 2: "Michael's folder rule (2026-11-30, about 3:25 PM CT), saved verbatim"

Builder's note (not Michael's words): The folder rule (work only inside ~/Projects/sib-tech and the scratch folder) is in force and is in CLAUDE.md; the one-line answer asked for is spent.

<!-- copy begins: Michael's words -->
> macOS just asked me to give you access to Downloads, Apple Music and other folders; I denied them all. Standing rule, add it to CLAUDE.md: work only inside ~/Projects/sib-tech and your own scratch folder. Never search, list or read anything elsewhere in my home folder. If you need something outside, ask me first. Tell me in one line which command triggered those prompts.
<!-- copy ends -->

### 81. 2026-11-30, archive 2: "Michael's exceptions to the folder rule (2026-11-30), saved verbatim"

Builder's note (not Michael's words): The two folder-rule exceptions (flyctl with ~/.fly; git settings and sign-in) are in force and are in CLAUDE.md.

<!-- copy begins: Michael's words -->
> Yes to both. Exceptions to the folder rule, add them to CLAUDE.md: (1) flyctl may use ~/.fly, for deploys and Fly checks only; (2) git may use its normal settings and saved sign-in, for commits and pushes. Never print, copy or log anything from ~/.fly or the git sign-in. Everything else outside ~/Projects/sib-tech and your scratch folder still needs my yes first. Still waiting on the one line about which command triggered the Downloads/Music prompts.
<!-- copy ends -->

### 82. 2026-11-30, archive 2: "Michael's subagent and search rule, and a backlog item (2026-11-30), saved verbatim"

Builder's note (not Michael's words): The subagent and search rule is in force (in CLAUDE.md); the backlog item (stop with extra words adds "Did you mean bracket stop...?") was built in v49 and stands as a design ruling.

<!-- copy begins: Michael's words -->
> Thanks. That find / broke the folder rule. Add to CLAUDE.md: every subagent gets the folder rule in its instructions, word for word, and searches only inside ~/Projects/sib-tech or your scratch folder. Never search from / or from my home folder. If a file can't be found there, stop and ask me. Also add to the backlog (not tonight): when "stop" gets extra words, it still stops, but the reply adds "Did you mean bracket stop ...?" Carry on with tonight's plan.
<!-- copy ends -->

### 83. 2026-11-30 about 4:00 PM CT, archive 2: "Michael's decisions on the trial, the second pair and git hooks (2026-11-30, about 4:00 PM CT), saved verbatim"

Builder's note (not Michael's words): Item 1 (the live trail keeps no retry), item 2 (partial-fill guard: once a take-profit has partly filled the trail stops raising that position; capped trailing waits for a real partial fill), item 3 (one exit pair per position, tried once) and item 4 (never switch off git hooks or change the hooks path) are in force; the trial-only retry and tonight's deploy plan are spent.

<!-- copy begins: Michael's words -->
> 1. Trial tool: yes to one more try at a different price, for the trial only. The live trail keeps no retry.
> 2. If the partial-fill step ends "not settled", the trail may still ship for Wednesday's uncapped test, provided the other key steps and both groups pass. Add a guard: once a position's take-profit has filled partly, the trail stops raising that position and the existing remainder handling takes over. Capped trailing waits for a real partial fill to be seen.
> 3. Yes, fix the second exit pair (one pair per position, tried once, even with a delayed order list). Put it in Tuesday's trail build with group 1 review, not tonight's deploy. Tonight, confirm in one line that a second pair can never sell more shares than are held.
> 4. Add to CLAUDE.md and every reviewer's instructions: never switch off git hooks or change the hooks path, even in a scratch copy.
<!-- copy ends -->

### 84. 2026-11-30 about 4:15 PM CT, archive 2: "Michael's answers to the planning chat's questions (2026-11-30, about 4:15 PM CT), saved verbatim"

Builder's note (not Michael's words): Item 1 (bracket undo left as is; the bracket default backlog item, built in v49), item 2 (every raise through the full sell gate asking Alpaca, 3 requests; cap 12 raises a minute, 3 in 5 s) and item 6 (the messaging backlog from v44's reviews; section 12 was done on 2026-12-02, the rest not confirmed done) are in force; items 3 to 5 are spent; the standing-rules recap duplicates CLAUDE.md and its "never fewer than 3 review rounds" is superseded. Refined later (not replaced): Item 2's budget wording is refined by "Michael's answers on raise counting, pairs, the trial steps and the tests (2026-11-30, about 5:50 PM CT)" item 1 (raises counted apart); the recap's review-round rule is replaced by build-c2-log-archive-21.md "Michael's decisions of 2026-12-14 (about 8:30 AM CT), saved verbatim" item 1 (stop at a group's first PASS, at most three rounds).

<!-- copy begins: Michael's words -->
> 1. Bracket undo: leave it as is for now (no way back to 0.4% / 0.25% once a bracket is set that day). Add to the backlog: a "bracket default" command that returns the day to the default bracket before Armed.
>
> 2. Trail raise requests: every raise goes through the full sell gate, which asks Alpaca for open orders and positions (3 requests per raise). Do not hand the gate the cached positions view as a shortcut. Keep the cap at 12 raises a minute, 3 in 5 s; the drop to 6 a minute is NOT approved. Michael's reasoning: there is plenty of request budget, and asking Alpaca is more accurate. Group 1 checks that the 36-a-minute worst case still respects the reserve and the shared budget's priorities, and that a raise without room is dropped, never left waiting.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
> 6. Add to the messaging backlog, not tonight: the notes not taken from v44's reviews (the briefs' "Not counted ... a close-out's sale" wording should read "when no pair sale was already waiting"; the mark set when a pair fills whole; the status wording; tests for the mutations left: the isExitPair guard and three of the four clears; the narrow window where a pair adopted on a stale read posts the old alert; group 2 round 1 findings 7, 12 (partly), 13, 14, 15 and 18), and the review-wording items from Monday's end-of-day review, section 12.
<!-- copy ends -->

### 85. 2026-11-30 about 4:25 PM CT, archive 2: "Michael's answers on the trail settings and the trial tool (2026-11-30, about 4:25 PM CT), saved verbatim"

Builder's note (not Michael's words): Items 1 to 4 (uncapped take-profit fixed at 20%; trail distance, start and step ranges and defaults; trail on refused without a bracket set, normal days only, only uncapped until a real partial fill is seen; raises through the full sell gate with the cap) are in force; items 5 and 6 (the trial tool criteria and the build copy) are spent.

<!-- copy begins: Michael's words -->
> 1. Uncapped take-profit: fixed at 20%, no setting. "trail on uncapped" takes no percent; any percent after it is refused. Drop the 5% to 20% range you gave the builder.
>
> 2. Trail setting ranges (anything outside is refused, and the reply names the range):
>    - distance 0.5% to 2% (default: the day's bracket stop percent)
>    - start 0.25% to 2% (default 0.5%)
>    - step 0.1% to 1% (default 0.25%)
>    The stop never goes closer to the take-profit than the larger of 10 cents or 0.5% of the price (unchanged).
>
> 3. "trail on" is refused on a day with no "bracket stop X% take Y%" set, and the reply says why. Trailing stays normal days only; only uncapped can be switched on until a real partial fill has been seen.
>
> 4. Each raise goes through the full sell gate asking Alpaca (3 requests), cap 12 a minute and 3 in 5 s, as in my earlier message.
<!-- copy ends -->

### 86. 2026-11-30 about 5:50 PM CT, archive 2: "Michael's answers on raise counting, pairs, the trial steps and the tests (2026-11-30, about 5:50 PM CT), saved verbatim"

Builder's note (not Michael's words): Item 1 (raises counted apart from the safety budget, their own limits, only at 100 or more remaining, dropped never left waiting) and item 2 (exit pairs are never raised for now; revisit when capped trailing is switched on) are in force; items 3 to 6 (trial and test instructions) are spent.

<!-- copy begins: Michael's words -->
> 1. Raises in the budget: count them APART from the shared safety budget. A raise does not reserve from P1 or P2 and never takes room from any safety work. It is bounded by its own limits only: at most 12 raises a minute and 3 in 5 s, one at a time in the account, only when the sell queue is empty, and only while Alpaca's remaining requests are 100 or more (checked before the raise's first request). Each raise still goes through the full sell gate asking Alpaca (3 requests). Without room it is dropped, never left waiting, never retried, and entries never give way for it. The raise's own lookup after an unclear answer follows the same rules. Group 1 checks that a raise can never push Alpaca's remaining below the 80 reserve or delay any P1 or P2 try. Tell me in one line what changed from the plain version.
>
> 2. Exit pairs are never raised for now (brackets only), as the partial-fill guard already gives. Revisit when capped trailing is switched on. Confirm the tests cover a pair never being raised.
<!-- copy ends -->

### 87. 2026-11-30 about 6:00 PM CT, archive 2: "Michael's answers to the three trail questions (2026-11-30, about 6:00 PM CT), saved verbatim"

Builder's note (not Michael's words): Items 1 to 3 (leftover shares of a partly filled pair sold at market at once; no raises while any stop flag is on; a later trail on uncapped trails earlier uncapped positions again, never down) and item 6 (the 1 s cap on a safety sale's total wait; every wait stored) are in force; items 4, 5, 7 and 8 (trial readings, the pair fix ship, the deadline) are spent.

<!-- copy begins: Michael's words -->
> 1. Plain stop with a late list: B. After a partly filled exit pair has ended, the leftover shares are sold at market at once (no plain stop, no second pair), even if Alpaca's list still shows the old bracket. Same ending as my answer 3 for a partly filled pair.
> 2. Stop: A. No raises while any stop flag is on (my stop, flatten or the loss stop). Stops stay where they are until resume; resume brings trailing back.
> 3. Trail off, then on again: B. A later "trail on uncapped" the same day trails the earlier uncapped positions again, from where their stop stands, never down, under the same rules as any raise.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
> 6. The 1 s cap on a safety sale's total wait (however many waits stack) is within what I approved. Every wait is stored.
<!-- copy ends -->

### 88. 2026-11-30 about 8:00 PM CT, archive 2: "Michael's answers on A1 and A2 (2026-11-30, about 8:00 PM CT), saved verbatim"

Builder's note (not Michael's words): A1 option B (one more cancel by name when a held raise settles during a sale) and A2 (the floor stays at 100 remaining; raises never draw on the safety budget) are in force as built; the trial measurement and the one-line question in them are spent.

<!-- copy begins: Michael's words -->
> A1: Option B. When a raise Alpaca was holding settles during a running sale, the sale sends one more cancel of that stop by name. One cancel only, bounded and logged, through the existing sale path's limits; nothing else in the sale path changes. Tuesday's trial records how long Alpaca holds each raise. If B has not passed both groups by the deadline but the rest of the trail has, the trail ships without B (switched out, not half built) and B follows in a later release.
>
> A2: Option A. The floor stays at 100 remaining. Write the rule plainly in the log as: "Raises never draw on the stack's safety budget. At Alpaca's shared 200 a minute they can delay a safety try only on a day already running near that limit." Then in one line: why "raises pause while any P1 or P2 try is waiting or was just refused for room" was not among the options (no change needed if it adds nothing).
<!-- copy ends -->

### 89. 2026-11-30 about 8:50 PM CT, archive 2: "Michael's recovery instructions after the usage limit (2026-11-30, about 8:50 PM CT), saved verbatim"

Builder's note (not Michael's words): Kept as in force because stated as general practice (unsure, so in force): every review round starts fresh on a named commit and a review that ends without a full verdict does not count as a round (item 7); if a usage limit is likely, commit each subagent's work at every sound step and do not lower review rounds to save usage (item 8); the rest of the recovery steps were a one-time job, spent.

<!-- copy begins: Michael's words -->
> 7. Then resume without waiting for me, unless step 3 or 4 found something uncertain: a. Pair fix: finish its tests and brief lines, round 3 with both groups. Deploy before 8:00 AM CT only if both pass, through the checker from a clean clone. b. Trial tool: round 6 fixes, then both groups on the same commit, in time for the 10:15 AM post. c. Trail: option B behind its constant switch (off must leave the code unchanged, proven), group 1's measurement of the "raises pause while a safety try waits" option, then round 3 with both groups. It ships Tuesday night only under my existing conditions. Every review round starts fresh on a named commit. A review that ends without a full verdict does not count as a round.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
> 8. If another limit is likely: commit each subagent's work to its branch at every sound step, so a cut-off loses minutes, not rounds. Do not lower review rounds to save usage. Do not restart this session (it ends Tuesday's waits); the update can wait until after Tuesday's end-of-day review.
<!-- copy ends -->

### 90. 2026-11-30 about 9:50 PM CT, archive 2: "Michael's answers on the pause option, 5a and the lookups (2026-11-30, about 9:50 PM CT), saved verbatim"

Builder's note (not Michael's words): Items 1 (no pause-raises option; raises already hold while protection work runs) and 2 (case 5a option B: ask again every 20 s while a list hides a raised stop) are in force; item 3 (lookups stay in the safety budget) was reversed. Superseded in part (listed under "Superseded in part"): Item 3: "Michael's answers on the wider 20 s rule and the lookups' class (2026-11-30, about 9:55 PM CT)" item 2 (neither kind of lookup reserves from the 75); item 2 widened by the same section's item 1

<!-- copy begins: Michael's words -->
> 1. The pause-raises option: agreed, no change, since raises already hold while any protection work runs or waits.
>
> 2. Case 5a: option B. The trail asks again every 20 s instead of 30 to 60 s while a list hides a raised stop and live updates are silent or down. Both groups check it in round 4.
<!-- copy ends -->

### 91. 2026-11-30 about 9:55 PM CT, archive 2: "Michael's answers on the wider 20 s rule and the lookups' class (2026-11-30, about 9:55 PM CT), saved verbatim"

Builder's note (not Michael's words): Item 1 (the 20 s pace whenever the list hides a raised stop, counted with the raises inside 36 a minute) and item 2 (neither kind of lookup reserves from the 75; a cap only if figures show a sale delayed) are in force. His condition for a cap was later met: whole-order lookups were limited by his answers of 2026-12-01 (about 9:40 PM CT), decision 1 (a), lookups allowed down to 83 remaining (risk.ts WHOLE_LOOKUP_MIN_REMAINING = 83).

<!-- copy begins: Michael's words -->
> 1. Yes to the wider rule: the 20 s pace applies whenever the list hides a raised stop, connected or not. The repeated asks stay counted with the raises, inside the trail's own 36 a minute, and raises give up room to them.
>
> 2. No: neither kind of lookup starts reserving from the 75. Your reading and group 1's correction stand; my earlier "stay in the safety budget" rested on the 76 being inside the 75, which they are not. Measure both kinds separately at 1, 6 and 12 hidden positions as planned. Add a cap only if the numbers show a sale delayed or refused, and bring me what it costs in detection time.
<!-- copy ends -->

### 92. 2026-11-30 about 10:40 PM CT, archive 2: "Michael's overnight instructions (2026-11-30, about 10:40 PM CT), saved verbatim"

Builder's note (not Michael's words): Kept as in force because stated generally (unsure, so in force): do not turn on usage credits; when Michael cannot answer, take the safer option, park the question with a recommendation and ship nothing that carries an open question; the accepted limit that raises stop from 11 hidden positions (noted, no change). The overnight usage plan, the 8 extra rounds and the morning summary are spent. Superseded in part (listed under "Superseded in part"): Item 4's first two bullets (20 s pace after a partial take-profit; the fallback accepted) were replaced by "Michael's answers to the six trail questions (2026-12-01, about 5:10 AM CT)" items 3 (leave it at up to 60 s) and 2 (fallback Infinity); its fourth bullet (no cap above 150 a minute) is restated there as item 5

<!-- copy begins: Michael's words -->
>    - Do not turn on usage credits.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
> 3. Overnight I will not answer. Take the safer option (sends less, protects sooner, or ships nothing), park the question with your recommendation, ship nothing that carries an open question.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
>    - Raises stopping from 11 hidden positions: noted, no change.
<!-- copy ends -->

### 93. 2026-12-01 about 5:10 AM CT, archive 2: "Michael's answers to the six trail questions (2026-12-01, about 5:10 AM CT), saved verbatim"

Builder's note (not Michael's words): Items 2 to 6 (fallback Infinity, never cancel a bracket because lookups go unanswered; pace after a partial take-profit up to 60 s; store the raised price; no cap on outside traffic above 150 a minute; no change for 30 positions partly filled) are in force; item 1 (the 1 s limit on the hanging lookup) is superseded; the round count and session plan are spent. Refined later (not replaced): Item 2 has one exception added by "Michael's answer on the partly filled take-profit, and the restart plan (2026-12-01, about 7:05 AM CT)" item 1. Superseded in part (listed under "Superseded in part"): build-c2-log-archive-3.md, "Michael's answers on the sale line, the additions and the end-of-day review (2026-12-01, about 4:25 PM CT), saved verbatim" item 1 ("Sale line: (c). Once a loss is shown, do not ask Alpaca about the raised stop; protect at once from the stored raised price."): item 1's 1 s limit (the lookup and its timer are gone)

<!-- copy begins: Michael's words -->
> 1. The hang: limit that lookup to 1 s (your recommendation).
> 2. The fallback: Infinity. Never cancel a bracket because lookups go unanswered. Reason: during an outage, a cancel could take down a live stop with no way to place the replacement.
> 3. The pace after a partial take-profit: leave it at up to 60 s.
> 4. Store the raised price, so a restart never places a fresh stop below the raised stop in force. Money-touching: group 1.
> 5. Outside traffic above 150 a minute: no cap.
> 6. 30 positions partly filled at once: no change.
<!-- copy ends -->

### 94. 2026-12-01 about 7:05 AM CT, archive 2: "Michael's answer on the partly filled take-profit, and the restart plan (2026-12-01, about 7:05 AM CT), saved verbatim"

Builder's note (not Michael's words): Item 1 (a partly filled take-profit with lookups unanswered is treated as a loss and protected at once, the one exception to never cancelling on unanswered lookups) is in force; item 2 (the restart plan) is spent.

<!-- copy begins: Michael's words -->
> 1. Partly filled take-profit with lookups unanswered: B, keep it as built. Once a take-profit has partly filled, the position is treated as a loss and protected at once, because Alpaca cancels the stop at the first piece. This is the one exception to answer 2's "never cancel on unanswered lookups".
<!-- copy ends -->

### 95. 2026-12-01 about noon CT, archive 3: "Michael's answers on the trail, the trial rerun, the reviews and the waits (2026-12-01, about noon CT), saved verbatim"

Builder's note (not Michael's words): Item 3 (reviews measure, read only, whether a stop can trigger while its entry is still filling, with evidence strength) and item 5 (reviews count live K1 cases from the stored raise rows with Alpaca's times; still done in the 2026-12-14 review) are in force; item 2 (the 1 s lookup limit's remainder accepted) is superseded, the limit having been removed; items 1, 6, 7, 8 and 9 are spent. Superseded in part (listed under "Superseded in part"): Item 4 (rerun K7, K9 and K8's sale) was replaced by build-c2-log-archive-4.md "Michael's decisions on the trial rerun and the next proposal (2026-12-02, about 11:20 AM CT)" item 1 (trial rerun shelved); build-c2-log-archive-3.md, "Michael's answers on the sale line, the additions and the end-of-day review (2026-12-01, about 4:25 PM CT), saved verbatim" item 1 ("Sale line: (c). Once a loss is shown, do not ask Alpaca about the raised stop; protect at once from the stored raised price."): item 2 (the 1 s limit whose remainder it accepts was removed)

<!-- copy begins: Michael's words -->
> 2. Yes, I accept the 1 s limit's remainder.
> 3. Yes: the mid-day and end-of-day reviews measure, read only, whether a stop can trigger while its entry is still filling (IEX trades below the stop during the fill, and whether it fired), with the evidence strength stated.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
> 5. If the trail ships, the reviews count live K1 cases: every raised stop that sells under trail on uncapped, from the stored raise rows, with Alpaca's times.
<!-- copy ends -->

### 96. 2026-12-01 about 12:30 PM CT, archive 3: "Michael's message on the merge scan, the old scratch folders and the idle sessions (2026-12-01, about 12:30 PM CT), saved verbatim"

Builder's note (not Michael's words): Item 1 (a pre-push secret scan of every commit pushed, merges included, never replacing or bypassing the pre-commit hook; built and in CLAUDE.md) and item 2 (stay out of old scratch folders, names included, unless he says so) are in force; item 3 (the idle sessions) is spent.

<!-- copy begins: Michael's words -->
> 1. Merge-commit scan gap: yes, add a pre-push check that runs the same secret scan on every commit about to be pushed, merges included, and refuses the push if it finds a key. It adds a check; it must not switch off, replace or bypass the existing pre-commit hook, and must not change the hooks path. Group 2 reviews it (on its own commit, separate from the trail). Until it is live, scan by hand before every merge push, as you said. Never skip either.
> 2. Old scratch folders: stay out of them, names included, unless I say so.
<!-- copy ends -->

### 97. 2026-12-01 about 1:15 PM CT, archive 3: "Michael's message on the history scan, the commit scan follow-up and archiving the log (2026-12-01, about 1:15 PM CT), saved verbatim"

Builder's note (not Michael's words): Item 2 (the pre-commit scan tightened: file names, never print a key-holding path, quoted values compared without quotes, refuse an unreadable file; stricter only; built in v49) and item 3 (the C2 log archiving rule, in CLAUDE.md) are in force; item 1 (the one-time history scan) is spent.

<!-- copy begins: Michael's words -->
> 2. Yes to the follow-up, after the trail: tighten the existing pre-commit scan so it scans file names, never prints a path or name that holds a key, compares quoted .env.local values without their quotes, and refuses (does not skip) a file it cannot read. Stricter only: it must not switch off, loosen or bypass anything, and must not change the hooks path. Group 2 reviews it on its own commit.
>
> 3. Add to CLAUDE.md as a standing rule, saved word for word: "Archive older sections of builds/build-c2-log.md at every session restart, or when it passes about 2,500 lines, whichever comes first. Keep in the live log the open work and every decision of Michael's still in force; move the rest to the next numbered archive file with a heading index; prove with a script that the archive's body plus the log's body equal the old file byte for byte."
<!-- copy ends -->

### 98. 2026-12-01 about 2:25 PM CT, archive 3: "Michael's answers on the trail's four questions and the scans (2026-12-01, about 2:25 PM CT), saved verbatim"

Builder's note (not Michael's words): Items 2 (a loss told by a live update after a restart is acted on even when the list hides it), 3 (a lookup in progress is dropped when a loss becomes known), 4 (up to 60 s on a refused raise's higher price after a restart) and 6 (commit and push scans identical in reading.env.local, each with a time limit that refuses) are in force; item 5 was a one-time instruction to group 1. Superseded in part (listed under "Superseded in part"): Item 1 (sale line decided later, code kept as is) was replaced by "Michael's answers on the sale line, the additions and the end-of-day review (2026-12-01, about 4:25 PM CT)" item 1 (choice (c))

<!-- copy begins: Michael's words -->
> 2. Yes: a loss told by a live update after a restart is acted on even when the list hides it and lookups go unanswered.
> 3. Yes, keep the builder's extra: a lookup in progress is dropped when a loss becomes known, and the position is looked at again at once.
> 4. Yes, accept up to 60 s on a refused raise's higher price after a restart.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
> 6. The after-trail scan follow-up covers both the commit scan and the push scan, kept identical in how they read .env.local, plus the two leftovers. Add a time limit to each scan: past it, the scan refuses (never skips) and says so. Stricter only; never switch off, loosen or bypass a hook or change the hooks path. Group 2 reviews it on its own commit.
<!-- copy ends -->

### 99. 2026-12-01 about 4:25 PM CT, archive 3: "Michael's answers on the sale line, the additions and the end-of-day review (2026-12-01, about 4:25 PM CT), saved verbatim"

Builder's note (not Michael's words): Item 1 (sale line (c): once a loss is shown, protect at once from the stored raised price), item 2 (unclear reports kept and judged again, at most 4 an entry and 200 in all; a raise confirmed after a restart becomes the stored price), item 4 (the 2:45 5-second findings a pass under the 2026-11-11 and 2026-11-18 rulings; keep measuring Alpaca's 2:45 hold), item 5's keep measuring stops during slow fills, and item 6 (the exit pair's close-out move stays in the reviews) are in force; item 3, item 5's proposal (delivered 2026-12-02) and item 7 are spent.

<!-- copy begins: Michael's words -->
> 1. Sale line: (c). Once a loss is shown, do not ask Alpaca about the raised stop; protect at once from the stored raised price. If the replacement stop is refused, today's market sale follows. In round 9, both groups measure, with figures: the stuck-sale table (1, 6, 12 positions, shown by the list and told after a restart) under (c) against trailing off; rate-limit answers and close-out retry times at 12 positions; and how long a position is without a stop when Alpaca had kept the stop, including during an outage. If (c) leaves any safety step later than trailing off, say how much.
> 2. Yes to both additions for my answer 2: an unclear report is kept and judged again (at most 4 an entry, 200 in all), and a raise Alpaca confirms after a restart becomes the stored price. Group 1 judges both.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
> 4. The 5-second findings at 2:45 (5.36 to 5.91 s, about 3 s of it Alpaca's cancel hold): your reading of my November 11 and 18 rulings is right, a pass. No build. Keep measuring Alpaca's 2:45 hold in the reviews.
> 5. Stops during slow fills: keep measuring read only in every review. After the trail, write a proposal (no code): what Alpaca does with a bracket's stop while its entry is partly filled (from Alpaca's documentation and our records), the options (for example cancelling an entry's unfilled rest after a few seconds), what each costs in fills and requests, and how to test each on paper. Nothing is built until I approve.
> 6. The exit pair's move at a close-out stays untested live; keep it in the reviews.
<!-- copy ends -->

### 100. 2026-12-01 about 7:30 PM CT, archive 3: "Michael's answers on round 9 (2026-12-01, about 7:30 PM CT), saved verbatim"

Builder's note (not Michael's words): Items 1 to 3 (only take-profit states meaning going or gone count as a loss, never one caused by the stack's own replace or cancel; a limit and backoff on whole-order lookups after a restart, trail on only; Michael's summary must state every case where trailing on protects later than off) are in force; the round 10 instruction is spent.

<!-- copy begins: Michael's words -->
1. The passing take-profit states: (a). Only states that mean the take-profit is going or gone count as a loss. Include in the fix and its tests: a take-profit in a state caused by the stack's own replace or cancel (above all a close-out's moved take-profit, "pending_replace" or "replaced") never counts as a loss, so the trail never cancels a stop during a close-out move. Group 1 confirms with figures that no healthy bracket is replaced in any of the seven states, and that close-out moves behave as with trailing off.
2. Yes to your own-reading fix: a limit and a backoff on the trail's whole-order lookups after a restart, applying only with the trail on. If it would touch anything trailing-off code uses, stop and ask me.
3. Group 2's B5: my summary must be accurate. State plainly every case where trailing on protects later than trailing off, with the figures, the rate-limit answers, the close-out retry times, and the false alert until it is fixed.
<!-- copy ends -->

### 101. 2026-12-01 about 9:40 PM CT, archive 3: "Michael's answers on round 10 and the review standard (2026-12-01, about 9:40 PM CT), saved verbatim"

Builder's note (not Michael's words): Items 1 to 4 are in force: decision 1 (a), lookups allowed down to 83 remaining; the accepted costs and close-out cases; the trail review standard (rare stacked-failure timing gaps recorded, not blocking; the listed blocking classes), kept as in force for trail reviews (unsure, so in force); no more rare-scenario test campaigns unless live paper data shows a need. Item 5 (Thursday's trial rerun still goes ahead) is superseded. The ship line is spent. Refined later (not replaced): Item 4 is narrowed (not widened) by "Michael's clarification of the review standard (2026-12-01, about 10:05 PM CT)". Superseded in part (listed under "Superseded in part"): build-c2-log-archive-4.md, "Michael's decisions on the trial rerun and the next proposal (2026-12-02, about 11:20 AM CT), saved verbatim" item 1 ("Trial rerun: shelved. K8 (stop-only raise) and K9 (exit pair raise) are dropped, since neither design is in use."): item 5

<!-- copy begins: Michael's words -->
1. Decision 1: (a), group 1's setting (lookups allowed down to 83 remaining, more lookups a minute for positions tracked since the last restart).
2. Decision 2: yes, I accept those costs.
3. The close-out with sales refused and a 60 s late list: accepted as listed. The reworded alert's true share count: fine.

4. Review standard for the trail from round 11 on. A timing gap against trailing off that needs several rare failures at once (outages, restarts, late lists, refusals together) is recorded with its figures in the known-cases list, and is NOT a blocking finding. These remain blocking: any oversell or wrong trade; a position left without a stop with no bounded end; any change to trailing-off behaviour; a retry or wait without a limit and backoff; anything under paper-only, secrets or hard stops (checks 2, 7, 10); an untrue statement in my summary. Reviewers say in each verdict which findings they classed as recorded rather than blocking, and why.

5. After the trail ships, no more rare-scenario test campaigns unless live paper data shows a need. Thursday's trial rerun (K7, K9, K8's sale) still goes ahead.
<!-- copy ends -->

### 102. 2026-12-01 about 10:05 PM CT, archive 3: "Michael's clarification of the review standard (2026-12-01, about 10:05 PM CT), saved verbatim"

Builder's note (not Michael's words): The whole clarification is in force: only rare stacked-failure timing gaps may be recorded instead of blocking; everything else keeps the normal bar; when unsure, it is blocking.

<!-- copy begins: Michael's words -->
Michael (2026-12-01, about 10:05 PM CT). Save verbatim in the C2 log and pass word for word to the trail builder and both trail reviewers. This clarifies my 9:40 PM item 4; it narrows it, it does not widen anything.

The only findings that may be recorded instead of blocking are timing gaps against trailing off that need several rare failures at once (outages, restarts, late lists, refusals together). Everything else keeps the normal review bar, including, and not limited to:
- deliberate code breaks the tests do not catch in money-touching code (each must be caught, or the reviewer explains why the break cannot change behaviour);
- any untrue or misleading text in an alert, a Discord line, a log line or my summary;
- missing or wrong review notes that a review needs to judge a case (such as telling a kept stop from a lost one with live updates down);
- everything I listed as blocking at 9:40 PM.
If a reviewer is unsure whether a finding is a rare stacked-failure timing gap, it is blocking.
<!-- copy ends -->

### 103. 2026-12-01 about 10:30 PM CT, archive 3: "Michael's overnight and morning instructions (2026-12-01, about 10:30 PM CT), saved verbatim"

Builder's note (not Michael's words): Kept as in force because stated as general practice (unsure, so in force): item 2 (choices inside what he approved; beyond that take the safer option, park with recommendation and figures) and item 4 (on a usage limit commit at every sound step, set a time-limited resume wait, run the recovery steps; do not turn on usage credits). Items 1, 3, 5, 6 and 7 were for that night and morning, spent.

<!-- copy begins: Michael's words -->
2. Keep making the kinds of decisions you have been making: choices inside what I have already approved. Where a choice would go beyond that (a money-touching change I have not asked for, a reversal of one of my answers, anything near a hard stop), take the safer option (sends less, protects sooner, or ships nothing), park it with your recommendation and the figures, and keep going on everything else.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
4. If a usage limit cuts in: commit each agent's work at every sound step, set a time-limited wait to resume after the reset, and run the recovery steps from Monday night before resuming. Do not turn on usage credits.
<!-- copy ends -->

### 104. 2026-12-02 about 7:10 AM CT, archive 3: "New session: Michael's instructions (Wednesday 2026-12-02, about 7:10 AM CT), saved verbatim"

Builder's note (not Michael's words): Item 3 (case 18 accepted as a known case "for as long as remaining stays under 83"; the 80 reserve is not lowered) is in force; items 2, 4, 5 and 6 and the review round are spent. Superseded in part (listed under "Superseded in part"): Item 1 (state the model, effort and Advisor) was dropped by "Michael's answer on round 18 (2026-12-02, about 7:45 AM CT)" item 4

<!-- copy begins: Michael's words -->
> 3. Case 18: (a). Accept it as a known case with the words "for as long as remaining stays under 83". The 80 reserve is not lowered. Yes to the one short review round (text change only), both groups on one commit, under my 9:40 PM standard as clarified at 10:05 PM.
<!-- copy ends -->

### 105. 2026-12-02 about 7:45 AM CT, archive 3: "Michael's answer on round 18 (2026-12-02, about 7:45 AM CT), saved verbatim"

Builder's note (not Michael's words): Item 4 (no need to confirm the model, effort or Advisor in a new session) is in force; items 1 to 3 are spent.

<!-- copy begins: Michael's words -->
> 4. From now on, no need to confirm the model, effort or Advisor in a new session.
<!-- copy ends -->

### 106. 2026-12-02 about 11:20 AM CT, archive 4: "Michael's decisions on the trial rerun and the next proposal (2026-12-02, about 11:20 AM CT), saved verbatim"

Builder's note (not Michael's words): Item 1 (trial rerun shelved; K8 and K9 dropped; K1 counted live in the reviews; reviews watch for a cancel during a raise, K7's case, rerun only if live data shows one) is in force; item 2 (the slow-fill proposal, changed at 11:25 AM and delivered) is spent.

<!-- copy begins: Michael's words -->
> 1. Trial rerun: shelved. K8 (stop-only raise) and K9 (exit pair raise) are dropped, since neither design is in use. K1 is counted live from trailed positions in the reviews. The mid-day and end-of-day reviews watch for any cancel that lands while a raise is still in progress (K7's case), with Alpaca's times; rerun K7 only if live data shows one. The trial-tool reorder is not built.
<!-- copy ends -->

### 107. 2026-12-02 about 12:15 PM CT, archive 4: "Michael's decision on slow-fill stops (2026-12-02, about 12:15 PM CT), saved verbatim"

Builder's note (not Michael's words): Option B as a setting (first entry time on normal days, stored at start-up, shown in the morning and Armed lines and status; load days and windows unchanged) and item 3 (reviews keep counting long fills and whether a stop could have worked, after the cutoff too) are in force; item 1 (the one-time measurement) is spent; item 4 (option C stays for later, after its paper test) is superseded and not copied. Superseded in part (listed under "Superseded in part"): Item 4's option C paper test was dropped by build-c2-log-archive-8.md "New session: Michael's instructions (Monday 2026-12-07, about 7:55 PM CT)" item 2 (piece B dropped; live answer accepted), and capped partials now cancel the unfilled rest (same section, item 2d)

<!-- copy begins: Michael's words -->
> Slow-fill stops: option B, built as a setting.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
> 2. Then, after the end-of-day review and my choice of default: build the first entry time on normal days as one setting, stored at start-up like CLOSEOUT_MINUTES_BEFORE_CLOSE, shown in the morning and Armed lines and in status. Load days and load windows unchanged. Group 1 reviews (money code), group 2 the wording. Deploy after the close through the checker if both pass.
>
> 3. Keep option A running: the reviews keep counting long fills, and whether a stop could have worked during them, after the cutoff too.
<!-- copy ends -->

### 108. 2026-12-02 about 12:35 PM CT, archive 4: "Michael's choice of default for the first entry setting (2026-12-02, about 12:35 PM CT), saved verbatim"

Builder's note (not Michael's words): Items 1 to 3 are in force: default 10 minutes after the open (8:40 AM CT), counted from Alpaca's open; a deploy-time setting, not a Discord command; the cutoff is a paper finding to revisit with live data, and reviews keep counting long fills. The build timing in item 2 is spent.

<!-- copy begins: Michael's words -->
> 1. Default for the first entry setting on normal days: 10 minutes after the open (8:40 AM CT on a regular day), counted from Alpaca's open like CLOSEOUT_MINUTES_BEFORE_CLOSE counts from the close.
> 2. Build it after today's end-of-day review, as planned: one setting stored at start-up, shown in the morning and Armed lines and in status; load days and load windows unchanged. Group 1 and group 2. Deploy after the close through the checker if both pass. It is a deploy-time setting for now, not a Discord command.
> 3. Note in the proposal and the log that the long fills look like the paper fill engine at the open (Alpaca's wait before the first piece), so the cutoff is a paper finding to revisit with live data. Keep counting long fills in the reviews.
<!-- copy ends -->

### 109. 2026-12-02 about 2:00 PM CT, archive 4: "Michael's decision after the round 3 stop (2026-12-02, about 2:00 PM CT), saved verbatim"

Builder's note (not Michael's words): Item 1 (on a load day with its window on, before 8:45, the arming replies end "...; entries start at 8:45 AM CT.") is in force as a wording ruling; items 2 and 3 (rounds and deploy) are spent.

<!-- copy begins: Michael's words -->
1. Yes to your fix, wording and tests only: on a load day with its window on, before 8:45, the two arming replies end with "...; entries start at 8:45 AM CT."; a test for that case (closing group 1's point 1); a status test at a setting of 15 (closing point 3). This adds missing information to the replies; load-day behaviour is unchanged.
<!-- copy ends -->

### 110. 2026-12-02 about 4:00 PM CT, archive 4: "Michael's end-of-day decisions and handoff request (2026-12-02, about 4:00 PM CT), saved verbatim"

Builder's note (not Michael's words): Item 3 (no limit changes or load windows to provoke K1 or K7) is in force; items 1, 2, 4 and the handoff are spent (one-day judgments and tasks).

<!-- copy begins: Michael's words -->
3. No limit changes or load windows to provoke K1 or K7.
<!-- copy ends -->

### 111. 2026-12-02 evening, archive 5: "New session: Michael's instructions (Wednesday 2026-12-02, evening), saved verbatim"

Builder's note (not Michael's words): The design rulings in item 3a (status shows whether exit pairs are on; the pair on reply names its trading day; the limits post names an upcoming holiday or early close; rest cancels counted from cancelsSentAt or Alpaca's records; a live raised-stop sale counts as a K1 pass when Alpaca's records show it cleanly) and item 3b's screen rule (skip names priced above the day's largest position, v48) are in force; item 2 (slippage analysis), the record fixes, the deploy line and items 1 and 4 are spent. Superseded in part (listed under "Superseded in part"): Item 3b's cheap-stock stop rounding was settled as "no change" by "Michael's decisions and handoff request (2026-12-02, about 9:05 PM CT)" item 3; the "never fewer than 3 review rounds" line is replaced by build-c2-log-archive-21.md "Michael's decisions of 2026-12-14 (about 8:30 AM CT), saved verbatim" item 1

<!-- copy begins: Michael's words -->
>    a. Group 2 (wording, logs, review briefs): the end-of-day review's three record findings (raised stops at 2:45 labelled as cancelled by the stack when Alpaca cancelled them; the trail's end-of-position record showing the old 20 percent take-profit for positions sold by the moved take-profit; the 2:45 close-out's sold list missing RBRK and XYZ); status shows whether exit pairs are on; the pair on reply names the trading day it applies to; the limits post names an upcoming holiday or early close; section 12 of Monday 2026-11-30's review (count rest cancels from cancelsSentAt or Alpaca's records); the reviews count a live raised-stop sale as a K1 pass when Alpaca's records show it cleanly.
>    b. Group 1 (money code), and group 2 for wording: the screen skips names priced above the day's largest position; on cheap stocks a percent stop is rounded down to a full cent below Alpaca's price, or the name is skipped when that is not possible. Show which you recommend and why.
<!-- copy ends -->

### 112. 2026-12-02 about 9:05 PM CT, archive 5: "Michael's decisions and handoff request (2026-12-02, about 9:05 PM CT), saved verbatim"

Builder's note (not Michael's words): Item 2's parked option (the skip-after-a-slip guard stays an option), item 3 (cheap-stock rounding no change; a limit decided after the 8:15 screen leaves that day's list unfiltered; pair on after the close stored for the next session; live K1 counting rules; "who cancelled" during close-outs stays "not known"), item 4 (hooks exception, in CLAUDE.md) and item 5 (results by message only, in CLAUDE.md) are in force; item 1 and the handoff are spent. Superseded in part (listed under "Superseded in part"): capped entries, built on 2026-12-03 ("Michael's decisions and today's priority (2026-12-03, about 10:05 AM CT)" item 6 and "Michael's answers on capped entries, option C and the wider universe (2026-12-03, about 11:05 AM CT)"): item 2's "Entry slippage: no change now. For the strategy phase, a capped (limit) entry after the slow-fill paper test"

<!-- copy begins: Michael's words -->
2. Entry slippage: no change now. For the strategy phase, a capped (limit) entry after the slow-fill paper test; the skip-after-a-slip guard stays an option.
3. Parked items, your recommendations accepted: cheap-stock stop rounding, no change; a limit decided after the 8:15 screen leaves that day's list unfiltered; pair on sent after the close is stored for the next session (build it in the new session, group 2); live K1: a clean one-raise sale counts as a pass, the 1 s trigger bound and "not settled (item 2)" kept; "who cancelled" during close-outs stays "not known".
4. Hooks rule, a narrow exception, added to CLAUDE.md word for word: "A test may set the hooks path only inside a temporary repository it creates itself, and only to switch the secret scan on; never in the project repository, its clones or any working copy."
5. Folder rule: reviewers and builders get their results back by message only; they never read harness output files or anything outside ~/Projects/sib-tech and your scratch folder. Add that sentence to every subagent's instructions.
<!-- copy ends -->

### 113. 2026-12-02 night, archive 5: "New session: Michael's instructions (Wednesday 2026-12-02, night), saved verbatim"

Builder's note (not Michael's words): The design rulings of items 2b (pair on sent after the close is stored for the next trading day, reply says so), 2c (commit and push scans: file names, never print a key-holding path, quotes stripped, refuse an unreadable file, refuse past a time limit; stricter only) and 2d (bracket default before Armed; the stop hint) are in force as built in v49; items 1, 2a, 2e, 2f, 3 and 4 are spent. Superseded in part (listed under "Superseded in part"): The order line's "never fewer than 3 review rounds" is replaced by build-c2-log-archive-21.md "Michael's decisions of 2026-12-14 (about 8:30 AM CT), saved verbatim" item 1

<!-- copy begins: Michael's words -->
>    b. pair on sent after the close is stored for the next trading day, and its reply says so. Group 2.
>    c. The secret-scan follow-up: the commit and push scans both scan file names, never print a path or name holding a key, compare quoted .env.local values without their quotes, refuse (never skip) a file they cannot read, and refuse past a time limit; the two leftovers fixed. Stricter only, under the hooks rule and its new exception. Group 2.
>    d. "bracket default" (returns the day to the default bracket before Armed) and the stop hint (stop with extra words still stops, and the reply adds "Did you mean bracket stop ...?"). Group 1 for bracket default, group 2 for both.
<!-- copy ends -->

### 114. 2026-12-03 about 5:00 AM CT, archive 5: "Michael's instructions (Thursday 2026-12-03, about 5:00 AM CT), saved verbatim"

Builder's note (not Michael's words): Item 1's logging row (store exit_pair_not_stored), item 2 (may read output of background commands he started, in this session's own temporary folder; in CLAUDE.md) and item 4b (PROJECT_STATE.md archive rule, in CLAUDE.md in the builder's approved wording) are in force; items 3 and 4a and the deploy are spent.

<!-- copy begins: Michael's words -->
1. Piece b: yes, store the exit_pair_not_stored row (logging only) and re-review with both groups. Deploy after today's close through the checker if both pass.

2. Folder rule, a clarification added to CLAUDE.md word for word: "You may read the output of background commands you started yourself, inside this session's own temporary folder. Nothing else outside ~/Projects/sib-tech and your scratch folder." Reading those is not a slip; everything else still is.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
   b. Give PROJECT_STATE.md the same archive rule as the C2 log (at each restart or past about 2,500 lines), keeping the current stage and everything still in force.
<!-- copy ends -->

### 115. 2026-12-03 about 7:15 AM CT, archive 5: "Michael's approvals (Thursday 2026-12-03, about 7:15 AM CT), saved verbatim"

Builder's note (not Michael's words): Item 2's condition (stage 2 waits until stage 1 has run a day and the keychain, profile and network tests pass), item 3 (the test command also runs the type check) and item 4 (status shows ", exit pairs on" for the next session) are in force; item 1, stage 1's build and item 5 are spent.

<!-- copy begins: Michael's words -->
2. Folder safety, stage 1 (rules 1 to 3, the settings file and the guard): approved. Build now, group 2 reviews, apply and test after today's close as your proposal says (/status, /permissions, claude doctor). If anything fails, remove the file and tell me. Stage 2 waits until stage 1 has run a day and the keychain, profile and network tests pass.
3. Yes to the guard that makes the test command also run the type check.
4. Yes to showing ", exit pairs on" in status for the next session. Group 2; deploy after the close with stage 1 if both pass.
<!-- copy ends -->

### 116. 2026-12-03 about 8:50 AM CT, archive 5: "Michael's disk hygiene rule (2026-12-03, about 8:50 AM CT), saved verbatim"

Builder's note (not Michael's words): The disk hygiene rule is in force (in CLAUDE.md); the r2-on-r1 archive push was a one-time task, spent.

<!-- copy begins: Michael's words -->
"Disk hygiene. (1) When a review round ends and its verdict is recorded, delete that round's review copies unless the next round reuses them. (2) At every session handoff or restart, delete this session's clean, fully pushed scratch copies and finished worktrees; keep only what an active branch, a pending review, a pending deploy, or the rollback to the current and previous release needs. Work that is not on GitHub is pushed to an archive/ branch labelled 'archived, never reviewed, never merge' before its copy is deleted. (3) Check free space on the startup disk before a build night and before starting a batch of review copies: under 25 GB, clean finished copies first; under 15 GB, stop and tell Michael. (4) Report free space in every handoff and morning summary. All of this applies only inside ~/Projects/sib-tech and your own scratch folder."
<!-- copy ends -->

### 117. 2026-12-03 about 9:15 AM CT, archive 5: "Michael's decisions on folder safety stage 1 and v51 (2026-12-03, about 9:15 AM CT), saved verbatim"

Builder's note (not Michael's words): Item 3 (count the guard's refusals and report them in each handoff, calling out false refusals) and item 4 (stage 2, the sandbox, designed after stage 1 has run a day) are in force; item 2 (v51) is spent. Superseded in part (listed under "Superseded in part"): Item 1 (apply 8f267f3 with one group 2 round on the time-limit fix) was replaced by "Michael's decisions and today's priority (2026-12-03, about 10:05 AM CT)" item 1 (apply 1879209, no more rounds)

<!-- copy begins: Michael's words -->
3. After stage 1 is applied: count the guard's refusals and report them in each handoff, with any refusal of a normal, allowed command called out so we can fix false refusals quickly.
4. Stage 2 (the sandbox): design after stage 1 has run a day, as planned.
<!-- copy ends -->

### 118. 2026-12-03 about 10:05 AM CT, archive 5: "Michael's decisions and today's priority (2026-12-03, about 10:05 AM CT), saved verbatim"

Builder's note (not Michael's words): The priority (the technology work that does not depend on the strategy spec, as fast as the rules allow), kept as in force since nothing later replaces it (unsure, so in force), and item 1's known limits as tested that day: a crafted command that keeps the guard busy past 10 s is refused, not let through (archive 5, "Folder guard stage 1: how Claude Code treats a hook past its time limit, tested (3:20 PM CT by `date`)"); the two-thread fix goes with stage 2. The apply, v51, the three proposals and the capped build are spent.

<!-- copy begins: Michael's words -->
1. (b): apply 1879209 tonight as a slip-catcher. After the close, test how Claude Code treats a hook that runs past its time limit, and record the result. If it blocks: the slow crafted cases are refused at 10 s; record that. If it lets them through: apply anyway, since honest slips run fast and are caught; record plainly in the known limits that crafted slow commands can outlast the guard. No more review rounds on stage 1. The two-thread fix goes to the known limits for later, with stage 2. Then delete stage 1's review copies under the disk-hygiene rule.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
PRIORITY FROM TODAY: the technology work that does not depend on the strategy spec, as fast as the rules allow.
<!-- copy ends -->

### 119. 2026-12-03 about 11:05 AM CT, archive 5: "Michael's answers on capped entries, option C and the wider universe (2026-12-03, about 11:05 AM CT), saved verbatim"

Builder's note (not Michael's words): Capped entries items 1, 2, 4, 5 and 6 (cushion 0.2% at least 1 cent, settable 0.05% to 1%; 5 s then cancel; exits priced from the signal; only on days with a bracket; a daily switch stored for the next session if sent after the close) and the wider-universe rulings (no spares, no swaps during a session; live list size a setting, default 25 on normal days, load days 30; re-screen at the pause while flat with the 8:15 ranking) are in force; the option C test and build timing are spent. Superseded in part (listed under "Superseded in part"): Capped item 3 (partly filled at the time limit keeps working) was replaced by build-c2-log-archive-8.md "New session: Michael's instructions (Monday 2026-12-07, about 7:55 PM CT)" item 2d ("This replaces my Dec 3 answer 3"); the wider-universe re-screen is restated and extended to every pause by build-c2-log-archive-7.md "New session: Michael's instructions (Sunday 2026-12-06, about 12:30 PM CT)" item 2A; for live trading the wait and cushion are to change (build-c2-log-archive-13.md "Michael's decision for live trading: capped entries"), paper unchanged; the list size setting gained a maximum (50, 30 on paper) in build-c2-log-archive-17.md "New session: Michael's instructions (Sunday 2026-12-13, morning), saved verbatim" item 5, default still 25 per CLAUDE.md

<!-- copy begins: Michael's words -->
1. Cushion 0.2 percent above the signal, at least 1 cent; "capped on N%" can set it from 0.05 to 1 percent.
2. Time limit 5 seconds, then cancel.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
4. Stop and take-profit priced from the signal price, as today.
5. Only on days with a bracket set.
6. The switch: today only, off each morning, any time that day, and stored for the next session if sent after the close, like pair on.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
WIDER UNIVERSE, simplified (replaces the five steps): no spares, no swaps during a session.
1. The live list size becomes a setting, default 25 on normal days (load days stay 30), so it can be raised later with a live account.
2. A re-screen at the 10:30 pause while flat gives the afternoon its own 25 names, using the same ranking as the 8:15 screen, reusing the load afternoon route.
<!-- copy ends -->

### 120. 2026-12-03 about 11:20 AM CT, archive 5: "Michael's rule on waits after a compaction (2026-12-03, about 11:20 AM CT), saved verbatim"

Builder's note (not Michael's words): The rule on checking waits after a compaction is in force (in CLAUDE.md).

<!-- copy begins: Michael's words -->
Michael (2026-12-03, about 11:20 AM CT). Add to CLAUDE.md as a standing rule, word for word, and save in the C2 log: "After every compaction, and at least every 30 minutes while any wait is running, check each running wait's own log or marker file and act on any that has fired. A wait's completion notice can be lost in a compaction; its log is the record."
<!-- copy ends -->

### 121. 2026-12-03 about 12:30 PM CT, archive 5: "Michael's decisions on close-out scoring and the close-out's checks (2026-12-03, about 12:30 PM CT), saved verbatim"

Builder's note (not Michael's words): Item 1 (close-out scoring (b), consistent with the 2026-11-11 and 2026-11-18 rulings; every review reports each close-out's raw time without a stop per position, worst and median) and item 2 (the close-out stores what each of its checks saw, logging only; a fix only by his choice) are in force.

<!-- copy begins: Michael's words -->
1. Close-out scoring: (b), consistent with my rulings of 2026-11-11 and 2026-11-18. In addition, every review reports each close-out's raw time without a stop per position (worst and median), whoever caused it, beside the score.
2. Yes: the close-out stores what each of its checks saw (open orders, free shares, positions, with times), logging only, like missing-exit sales. Group 2, and group 1 if it touches the sale path's timing. Deploy after the close if both pass. If the figures show the lag is in Alpaca's open-orders list, propose a fix (for example acting on Alpaca's live cancel reports, as the fresh-stop step does); no fix is built until I choose.
<!-- copy ends -->

### 122. 2026-12-03 about 2:05 PM CT, archive 5: "Michael's rule on test runs and usage (2026-12-03, about 2:05 PM CT), saved verbatim"

Builder's note (not Michael's words): The rule on test runs and usage is in force (carried in every builder and reviewer brief).

<!-- copy begins: Michael's words -->
Michael (2026-12-03, about 2:05 PM CT). Save verbatim in the C2 log and pass to every builder and reviewer. To save usage, without removing any test: (1) test runs print only the totals and any failures, never the full list of passing tests; (2) while iterating, run only the tests for the files being changed; run the full suite once per review round and before every commit and deploy; (3) deliberate-break (mutation) checks target only the changed money-touching code, not the whole codebase. No test is deleted or skipped to save usage.
<!-- copy ends -->

### 123. 2026-12-03 about 3:55 PM CT, archive 5: "Michael's rule on command style under stage 1 (2026-12-03, about 3:55 PM CT), saved verbatim"

Builder's note (not Michael's words): The command-style rule (one plain command per call, scripts for anything complex; report commands that still prompt) is in force.

<!-- copy begins: Michael's words -->
Michael (2026-12-03, about 3:55 PM CT), pass to every builder and reviewer: to avoid permission prompts under stage 1, run commands from the project folder without "cd ... &&" chains or compound one-liners where you can: one plain command per call, scripts in your scratch folder for anything complex. Tell me if a needed command still prompts every time, so we can allow it properly.
<!-- copy ends -->

### 124. 2026-12-03 about 5:20 PM CT, archive 5: "Michael's answers on the capped-entries points (2026-12-03, about 5:20 PM CT), saved verbatim"

Builder's note (not Michael's words): Item 2 (bracket default after capped on turns capped entries off for the day, reply says so) and item 3 (capped on with a cushion at or above the take-profit distance is refused with the largest cushion that would work) are in force; item 1 is spent. Item 3: The code refuses when the cushion is within 0.05 points of the take-profit distance (capped.ts, CAPPED_TAKE_MARGIN_PCT = 0.05), a margin the code marks as the builder's choice for Michael to confirm; he accepted it as the code has it on 2026-12-14, night (entry 187 item 7). Superseded in part (listed under "Superseded in part"): Item 4 (a partly filled capped entry after stop keeps working) was replaced by build-c2-log-archive-8.md "New session: Michael's instructions (Monday 2026-12-07, about 7:55 PM CT)" item 2d (cancel the unfilled rest, protect the bought shares)

<!-- copy begins: Michael's words -->
2. bracket default after capped on: keep it turning capped entries off for the day, and its reply says so in words ("capped entries are off for today; they need a bracket").
3. capped on with a cushion at or above the day's take-profit distance: refuse it, with the reason and the largest cushion that would work. Do not accept a setting that refuses every entry.
<!-- copy ends -->

### 125. 2026-12-03 about 5:45 PM CT, archive 5: "Capped entries: round 1 verdicts and Michael's choices (written 5:38 PM CT by `date`)"

Builder's note (not Michael's words): Michael's choices 2 to 4 (the gate refuses a capped entry whose cushion is not the day's stored one; bracket default and load on really switch capped entries off for the day, back only by capped on; a bracket too small for the cushion is accepted and capped entries switched off with the reason) are in force; choice 1's single read before the 5 s cancel (no retry; a failed read means no cancel) is kept as in force (unsure, so in force). The option texts are the builder's wording of the options he chose; only his choice is his. Choice 4 ("too small for the cushion"): The code refuses when the cushion is within 0.05 points of the take-profit distance (capped.ts, CAPPED_TAKE_MARGIN_PCT = 0.05), a margin the code marks as the builder's choice for Michael to confirm; he accepted it as the code has it on 2026-12-14, night (entry 187 item 7). Superseded in part (listed under "Superseded in part"): Only choice 1's handling of a partly filled entry ("do not cancel; keep it working") was replaced, by build-c2-log-archive-8.md "New session: Michael's instructions (Monday 2026-12-07, about 7:55 PM CT)" item 2d (cancel the unfilled rest and protect the bought shares)

<!-- copy begins: the builder's record (not Michael's words) -->
  1. The partial fix: "Yes, build it (Recommended)". Before the 5 s cancel, read that one order from Alpaca once, with no retry. If any shares have filled, or the read fails, do not cancel; keep it working and log it. Load entries are unchanged.
  2. The cushion check: "Yes, add the check (Recommended)". The gate refuses a capped entry whose cushion is not the day's stored one.
  3. Off for the day: "Really off, both (Recommended)". `bracket default` and `load on` both set the switch off for that day, and the reply says so, naming the day when sent outside its session. Capped entries come back only by `capped on`.
  4. The reverse order: "Bracket set, capped off (Recommended)". A bracket whose take-profit is too small for the cushion is accepted, and capped entries are switched off for that day. The reply says why and names the largest cushion that would work.
<!-- copy ends -->

### 126. 2026-12-03 about 5:45 PM CT, archive 5: "Michael's rule on guard refusals of normal commands (2026-12-03, about 5:45 PM CT), saved verbatim"

Builder's note (not Michael's words): The guard-refusal script route (for commands reading nothing outside the allowed folders, counted in the tally) is in force; the one-time rerun of two tests in the same line is spent.

<!-- copy begins: Michael's words -->
Michael (2026-12-03, about 5:45 PM CT), pass to both round 2 reviewers: when the guard refuses a normal command because text in it looks like a path (a regular expression starting with "/", for example), put the command or test in a script file in your scratch folder and run that instead, so no test is skipped. This is for commands that read nothing outside ~/Projects/sib-tech and the scratch folder; never use it to reach anything outside them. Count each such case in the guard tally. Re-run the two partial-fill timing tests that were refused in round 1.
<!-- copy ends -->

### 127. 2026-12-03 evening, archive 5: "Michael extends the 5:45 PM guard rule to every builder and reviewer (2026-12-03, evening), saved verbatim"

Builder's note (not Michael's words): The extension of the 5:45 PM rule to every builder and reviewer is in force.

<!-- copy begins: Michael's words -->
Yes, pass the 5:45 PM rule to the builder too, and to every builder and reviewer from now on, with the same limits and tally.
<!-- copy ends -->

### 128. 2026-12-03 about 5:50 PM CT, archive 5: "Michael's rule: no inline code in shell commands (2026-12-03, about 5:50 PM CT), saved verbatim"

Builder's note (not Michael's words): The no-inline-code rule, and stopping to tell CC about any command that would still prompt, are in force.

<!-- copy begins: Michael's words -->
Michael (2026-12-03, about 5:50 PM CT). Pass to every builder and reviewer now, word for word, and save in the C2 log: "No inline code in shell commands: never node -e, perl -e, python -c or similar, never shell variables or $( ) in a path, never cd ... && chains. Write the code to a script file in your scratch folder and run it as one plain command (for example: node /full/path/to/script.mjs). Every command must be one plain call with literal paths." Any command that would still prompt me: stop and tell CC instead of running it.
<!-- copy ends -->

### 129. 2026-12-03 about 5:55 PM CT, archive 5: "Michael's answers on scripts, the memory folder and the read block (2026-12-03, about 5:55 PM CT), saved verbatim"

Builder's note (not Michael's words): Item 1 (reviewers write a script with one write-only command, then run it; builders use the write tool) and item 2 (project rules live only in CLAUDE.md; never write to Claude Code's memory folder) are in force; item 3 (steps to remove the read block, done by Michael) is spent.

<!-- copy begins: Michael's words -->
1. Your reading is right: reviewers create a script file with one command that only writes it, then run it as a separate plain command; builders use their file-writing tool.
2. Project rules live only in the repo (CLAUDE.md). Do not write to Claude Code's memory folder again; leave the files already there as they are. The guard's refusal was correct.
<!-- copy ends -->

### 130. 2026-12-03 about 6:55 PM CT, archive 5: "Capped entries: round 2 verdicts and Michael's race-fix choice (written 7:24 PM CT by `date`)"

Builder's note (not Michael's words): Michael's race-fix choice ("Treat as unprotected, sell"): the missing-exit check counts the held exits of a cancelled entry as no protection and sells exactly those shares; kept as in force outside the partly-filled-at-5-s case (unsure, so in force). The option text is the builder's wording of the option he chose; only his choice is his. Superseded in part (listed under "Superseded in part"): Partly replaced by build-c2-log-archive-8.md "New session: Michael's instructions (Monday 2026-12-07, about 7:55 PM CT)" item 2d, which "replaces the race fix's sale for that case" (a capped entry partly filled at the 5 s limit is kept and protected with a fresh stop)

<!-- copy begins: the builder's record (not Michael's words) -->
- **Michael's choice (answer to the builder's question, about 6:55 PM CT), the option word for word:** "Treat as unprotected, sell (Recommended)". The missing-exit check counts the held exits of a cancelled entry as no protection and sells exactly those shares through the checked sell path, with a log row and an alert. It acts on the next order sync, whose timing is not yet measured.
<!-- copy ends -->

### 131. 2026-12-03 night, archive 6: "New session: Michael's instructions (Thursday 2026-12-03, night), saved verbatim"

Builder's note (not Michael's words): Item 3 (the end-of-day ruling: the 2:45 close-out of 2026-12-03 fails criterion B because its waits ran out the 6 s limit instead of ending on a check that found the shares free), kept as a precedent for judging criterion B (unsure, so in force), and item 4's design (in whole-account sales an order stops counting as holding shares once live updates report it cancelled or filled, or positions show the shares free and the only holding orders are reported ended; no extra requests) are in force; items 1, 2, 5 and 6 and the deploy are spent.

<!-- copy begins: Michael's words -->
3. END-OF-DAY RULING (2026-12-03): the 2:45 close-out fails criterion B as written; its waits ran out the 6-second limit instead of ending on a check that found the shares free. Record it as a fail, with the cause measured (Alpaca's open-orders list showing pending_cancel for 15+ seconds while its positions showed the shares free). In one line: did any code in the close-out or sale path change between Wednesday's release and Thursday's? (Thursday 32 to 37 s without a stop, Wednesday about 5 s, Tuesday 12.5 to 15.9 s.)
<!-- copy ends -->

<!-- copy begins: Michael's words -->
4. TONIGHT'S ONE PIECE, the close-out fix, approved: in whole-account sales, an order no longer counts as holding shares when Alpaca's live updates have reported that exact order cancelled or filled, or when Alpaca's positions show the shares free and the only orders the list says hold them are already reported cancelled or filled. No extra requests. Group 1 must show, with tests and probes, that this can never let a sale exceed the shares actually held (the sell gate and Alpaca's own refusal stay as the last guards). Group 2 for wording and logs. Up to 3 rounds per group. Deploy before 8:00 AM CT through the checker only if both pass.
<!-- copy ends -->

### 132. 2026-12-04 about 7:20 AM CT, archive 6: "Michael's instructions (Friday 2026-12-04, about 7:20 AM CT), saved verbatim"

Builder's note (not Michael's words): Item 1 (the builder's reading of clause 2 accepted), item 2 (a reported-cancelled or filled order also stops counting when its position is gone, never changing a sale's size) and item 3 (the sell gate refuses any sell when Alpaca's free count is not a valid number, with a row and an alert) are in force; items 4 to 6 are spent.

<!-- copy begins: Michael's words -->
1. Clause 2: your reading is accepted.
2. Build now: a reported-cancelled or filled order also stops counting when its position is already gone. It must not change how any sale is sized.
3. Build now: the sell gate refuses any sell when Alpaca's free count is not a valid number (no fall-through to Alpaca's refusal), with a log row and an alert.
<!-- copy ends -->

### 133. 2026-12-04 about 7:35 AM CT, archive 6: "Friday's piece: round 1 verdicts, Michael's choice, round 2 (written 8:18 AM CT by `date`)"

Builder's note (not Michael's words): Michael's choice "Add where the sale stops": keep the gate refusal and also record the bad value and alert where the sale actually stops (the selling step and the loss stop's retry), no change to sells or sizes; "one alert per symbol per sale" is superseded. The option text is the builder's wording of the option he chose; only his choice is his. Superseded in part (listed under "Superseded in part"): build-c2-log-archive-6.md, "Michael's instructions (Friday 2026-12-04, about 8:50 AM CT), saved verbatim" item 1 ("At most one alert per stock every 10 minutes: OK."): "one alert per symbol per sale" (sells.ts INVALID_FREE_COUNT_ALERT_GAP_MS = 10 minutes)

<!-- copy begins: the builder's record (not Michael's words) -->
**Michael's choice (about 7:35 AM CT), asked under his 2026-11-03 rule:** "Add where the sale stops (Recommended)". The option read: "Keep the gate refusal as built. Also record the bad value and alert you where the sale actually stops: the close-out/flatten/loss-stop/one-entry selling step and the loss stop's retry. One alert per symbol per sale. No change to which sells are sent or their size."
<!-- copy ends -->

### 134. 2026-12-04 about 8:50 AM CT, archive 6: "Michael's instructions (Friday 2026-12-04, about 8:50 AM CT), saved verbatim"

Builder's note (not Michael's words): Items 1 to 4 are in force: at most one alert per stock every 10 minutes; a held position missing from three reads in a row ending a close-out flat is acceptable and reviews report shares that turn up after a flat close-out; a missing free count keeps today's check; the gate refuses a sell quantity that is not a valid number and the 10-minute alert limit starts only after a Discord post succeeds (trail raise not covered). Item 5 (the mid-day deploy plan) is spent. Superseded in part (listed under "Superseded in part"): Item 4's alert backoff is capped by "Michael's instructions (Friday 2026-12-04, about 9:40 AM CT)" item 1

<!-- copy begins: Michael's words -->
1. At most one alert per stock every 10 minutes: OK.
2. A held position missing from three positions reads in a row ending the close-out "flat": acceptable. The reviews report any case where shares turn up after a close-out ended flat.
3. A missing free count keeps today's check: confirmed.
4. Build now, on top of de945ac: the sell gate refuses a sell quantity that is not a valid number (same row and alert as item 3), and the 10-minute alert limit starts only after a Discord post succeeds. The trailing stop's raise is not covered. Group 1 and group 2; extra rounds beyond 3 are approved for this piece.
<!-- copy ends -->

### 135. 2026-12-04 about 9:40 AM CT, archive 6: "Michael's instructions (Friday 2026-12-04, about 9:40 AM CT), saved verbatim"

Builder's note (not Michael's words): Items 1 to 3 are in force: the wait after a failed Discord post backs off from 30 s doubling, capped at 2 minutes; one post waiting at a time per stock; the plain order change (replace) also refuses a quantity that is not a valid number, no held-shares check on the trailing raise. The build and deploy line is spent.

<!-- copy begins: Michael's words -->
1. The wait after a failed Discord post: keep the backoff (my retry rule), starting at 30 seconds and doubling, but capped at 2 minutes instead of 10.
2. One post waiting at a time per stock: fine.
3. Yes: the gate's plain order change (replace) also refuses a quantity that isn't a valid number. Only that check; no held-shares check on the trailing raise.
<!-- copy ends -->

### 136. 2026-12-04 about 10:25 AM CT, archive 6: "Michael's 9:40 items built (`3a2a54a`, branch `extras2-2026-12-04`), round 1 started (written 9:53 AM CT by `date`)"

Builder's note (not Michael's words): Michael's 10:25 AM words inside this builder section: keep the alert for an order change refused for an invalid quantity, as built (in force); naming aca04d3 as the mid-day commit was spent.

<!-- copy begins: the builder's record (not Michael's words) -->
**Michael (2026-12-04, about 10:25 AM CT), word for word:** "keep the alert for an order change refused for an invalid quantity, as built. aca04d3 is the mid-day commit; ask me for my written yes after the 10:30 close-out is flat and the mid-day review is done."
<!-- copy ends -->

### 137. 2026-12-04 about 3:35 PM CT, archive 6: "Michael's message (Friday 2026-12-04, about 3:35 PM CT), saved verbatim"

Builder's note (not Michael's words): Item 1 ("not a valid number" means not finite, NaN or infinity) is in force; the confirmation asked for and item 2 (the weekend handoff) are spent.

<!-- copy begins: Michael's words -->
"1. Your reading is right: "not a valid number" means not finite (NaN or infinity). Confirm in one line whether zero and negative quantities are already refused; if not, note it for next week, no build now.
<!-- copy ends -->

### 138. 2026-12-06 about 12:30 PM CT, archive 7: "New session: Michael's instructions (Sunday 2026-12-06, about 12:30 PM CT), saved verbatim"

Builder's note (not Michael's words): Item 2A (three sessions a day: a second mid-day pause, default 12:30 PM CT, run like the 10:30 one; both pause times are settings; live list size a setting, default 25 on normal days, load days 30; the screen re-runs at each pause while flat with the 8:15 ranking) is in force as built (v57); the week's priority line, items 1, 2B to 2E, 3 and 4 are spent. Superseded in part (listed under "Superseded in part"): Piece B (2B, the option C trial) was dropped by build-c2-log-archive-8.md "New session: Michael's instructions (Monday 2026-12-07, about 7:55 PM CT)" item 2; the pause re-screens have later optional modes (list time, trend list) decided in build-c2-log-archive-17.md and -18.md, switched on since 2026-12-18 (entries 207 and 215); the list size gained a maximum (50, 30 on paper) in build-c2-log-archive-17.md "New session: Michael's instructions (Sunday 2026-12-13, morning), saved verbatim" item 5

<!-- copy begins: Michael's words -->
   A. Three sessions a day: a second mid-day pause, default 12:30 PM CT, run exactly like the 10:30 one (close-out to flat, review, deploy window by the mid-day route with my written yes, resume on my go). Both pause times become settings. In the same piece: the live list size becomes a setting, default 25 on normal days (load days stay 30), and the screen re-runs at each pause while flat, using the 8:15 ranking, so each session gets its own list. Group 1 and group 2.
<!-- copy ends -->

### 139. 2026-12-07 about 7:55 PM CT, archive 8: "New session: Michael's instructions (Monday 2026-12-07, about 7:55 PM CT), saved verbatim"

Builder's note (not Michael's words): Items 2a (close-out speed P plus A: price at the stop plus 2 cents where today's move fails; up to 4 replaces at once in a bounded lane; backstops kept; no more after an unclear or 429 answer), 2b (R1 behind a switch, off by default, one replace per position per close-out), 2c (the quick sale re-checks the held count before selling), 2d (capped entries partly filled at 5 s: cancel the rest, protect the bought shares with a fresh stop or exit pair, keep the position, never trailed; replaces his Dec 3 answer 3), the drop of piece B with the live answer accepted and reviews counting cases, and item 3 (single-position queue waits scored like whole-account sales under the Nov 18 ruling) are in force; 2e, 2f, 2g, 4 and 5 are spent. Refined later (not replaced): Not replaced; item 2b (R1) is amended by build-c2-log-archive-9.md "New session: Michael's instructions (Tuesday 2026-12-08, about 7:28 AM CT)" item b (fix 1, cancel R1's order again when Alpaca finishes its change) and "Michael's answers on the R1 one-line change, the extra cancel and the plan (Tuesday 2026-12-08, about 9:45 AM CT)" items 1 and 2, and by build-c2-log-archive-10.md "New session: Michael's instructions (Tuesday 2026-12-08, about 4:05 PM CT)" items 2 and 3. Superseded in part (listed under "Superseded in part"): build-c2-log-archive-9.md, "New session: Michael's instructions (Tuesday 2026-12-08, about 7:28 AM CT), saved verbatim" item c ("Piece a (close-out speed): "a few seconds" becomes 3 seconds."), then build-c2-log-archive-10.md, "New session: Michael's instructions (Tuesday 2026-12-08, about 4:05 PM CT), saved verbatim" item 1 ("P-all: every close-out move is priced at the stop plus 2 cents, whatever the quote's age"): item 2a's quote age of "a few seconds" and its "a fresh bid keeps the bid less 1 cent" (dormant behind the P-all switch)

<!-- copy begins: Michael's words -->
   a. Close-out speed, P + A together (proposal E, builds/c2-proposal-2026-12-06-closeout-speed.md): P-where-today-fails (where today's move would price from the latest trade, use a quote over a few seconds old, or skip for price, price it at the stop plus 2 cents; a fresh bid keeps the bid less 1 cent; record every refused replace with Alpaca's exact text). A: up to 4 replaces at once in a bounded lane that never gets in the way of a sell's check; the 3 s window and 30-move cap stay as backstops; after an unclear or 429 answer, send no more. Group 1 and group 2.
   b. R1, behind a setting or day switch, off by default: when a move is partly filled and no further piece comes within a short grace (set from the gaps between pieces in Alpaca's fill records, Friday and today), replace its limit once at the stop plus 2 cents; one per position per close-out, no loop; any refusal or unclear answer leaves today's path. Group 1 and group 2. I switch it on for a close-out as the live test.
   c. The quick sale re-checks the held count right before it sells, for every single-position sale that waited its turn. Group 1.
   d. Capped entries partly filled at the 5-second limit: cancel the unfilled rest, and protect the bought shares at once with a fresh stop at the entry's stop price (an exit pair if pair on is set), keeping the position. Today Alpaca cancels both exits when it cancels a partly filled entry (3 of 3 live), so this path replaces the race fix's sale for that case. Never sell more than held; the partial position is not trailed. This replaces my Dec 3 answer 3. Group 1 and group 2.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
   Piece B (option C trial) is dropped: the live answer (both exits cancelled, 3 of 3) is accepted. Keep its branch; the reviews keep counting cases.

3. Scoring: single-position sales that wait in our own queue are scored like whole-account sales under my Nov 18 ruling: report each position's raw time without a stop, but our own queue wait does not fail the 5-second rule.
<!-- copy ends -->

### 140. 2026-12-08 about 7:28 AM CT, archive 9: "New session: Michael's instructions (Tuesday 2026-12-08, about 7:28 AM CT), saved verbatim"

Builder's note (not Michael's words): Items 2a (piece d: flag 2, the 2-second settle wait, and flag 4, no fast sale at the first piece of an exit filling in pieces, accepted; the evening reply as two posts), 2b (R1 fix 1: cancel R1's order again as soon as Alpaca finishes its change), 2c (piece a: 'a few seconds' is 3 seconds; P-all later) and 2d (piece c: one request over the reserved share accepted as a known limit). Items 1, 2e (logging quirk fixed), 3 (guard steps), 4 (extra rounds; deploys at a pause with his yes, also CLAUDE.md) and the deploy parts were one-time and are spent. 2b and 2c are inert while P-all is on (archive 10, 4:05 PM item 1) but remain the path when it is off. Superseded in part (listed under "Superseded in part"): Partly: 2c's quote-age rule does not apply while the P-all switch is on (build-c2-log-archive-10.md, 'New session: Michael's instructions (Tuesday 2026-12-08, about 4:05 PM CT), saved verbatim', item 1); option P is unchanged when the switch is off, so it is not replaced

<!-- copy begins: Michael's words -->
   a. Piece d (capped partials): accept flag 2 (the 2-second settle wait), flag 4 (no fast sale at the first piece of an exit filling in pieces), and the evening reply as two posts. It passed both groups: deploy it at the 10:30 pause by the mid-day route, after the close-out is flat and the review is done, with my written yes (ask me here with the commit and release number; I'll send hold first).
   b. R1: build fix 1 only: cancel R1's order again as soon as Alpaca finishes its change, like the trail's option B. Group 1 and group 2. Deploy at the next pause it is ready for, with my written yes.
   c. Piece a (close-out speed): "a few seconds" becomes 3 seconds. Group 1 and group 2; deploy at a pause with my written yes. P-all comes later, once a close-out shows floor-priced moves are accepted without refusals.
   d. Piece c: one request over the reserved share is accepted. Record it as a known limit; no fix.
<!-- copy ends -->

### 141. 2026-12-08 about 9:45 AM CT, archive 9: "Michael's answers on the R1 one-line change, the extra cancel and the plan (Tuesday 2026-12-08, about 9:45 AM CT), saved verbatim"

Builder's note (not Michael's words): Item 1 (R1 fix 1 also switches on when R1's answer was 'unclear'; built and deployed) and item 2 (the piece c acceptance covers R1's one extra cancel request, a known limit). Item 3 (the day's deploy plan) was spent.

<!-- copy begins: Michael's words -->
1. The one-line R1 change (fix 1 also switches on when R1's answer was "unclear"): yes, build it tonight after the close, both groups, deploy before 8:00 AM Wednesday if both pass. Not during the day.
2. Yes: my piece c acceptance also covers R1's one extra cancel request. Record it as a known limit.
<!-- copy ends -->

### 142. 2026-12-08 about 4:05 PM CT, archive 10: "New session: Michael's instructions (Tuesday 2026-12-08, about 4:05 PM CT), saved verbatim"

Builder's note (not Michael's words): Items 1 (P-all: every close-out move priced at the stop plus 2 cents whatever the quote's age, the snapshot kept for records; refused replaces recorded with Alpaca's exact text), 2 (R1 fix 1 on an 'unclear' answer; not excerpted, as it restates item 1 of 'Michael's answers on the R1 one-line change, the extra cancel and the plan' in archive 9) and 3 (R1 records a fill after the fill wait; the 1.3-second margin stays). The Fly-script question, items 4 to 6 (log rows, sells count, the fill-wait analysis), the extra rounds, the deploy and the handoff were one-time and are spent.

<!-- copy begins: Michael's words -->
1. P-all: every close-out move is priced at the stop plus 2 cents, whatever the quote's age (keep reading the snapshot, for the records only). Today's evidence: 28 of 28 floor-priced moves accepted across three close-outs. Keep recording any refused replace with Alpaca's exact text. Group 1 and group 2.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
3. R1 records a fill that arrives after the fill wait ends (records only). The 1.3-second margin stays as is. Group 2.
<!-- copy ends -->

### 143. 2026-12-08 by 7:14 PM CT, archive 10: "Michael's answers to the "Waiting on you" list (Tuesday 2026-12-08, received by 7:14 PM CT by `date`), saved verbatim"

Builder's note (not Michael's words): Items 2 (fill wait 3 s), 3 (a position with no quote gets its P-all move at the stop plus 2 cents; the missing quote is recorded), 4 (P-all's reach kept: flatten, the loss stop's sale, the carried-position sale) and 5 (Fly script approved as a Fly check; also restated in CLAUDE.md). Item 1 (push now) and the build, review and deploy instructions were one-time and are spent. Superseded in part (listed under "Superseded in part"): Item 1's fallback (Michael running the push with '!') is replaced by 'Michael's correction on the push (Tuesday 2026-12-08, evening), saved verbatim' (build-c2-log-archive-10.md) and CLAUDE.md 'Pushes (Michael, 2026-12-09)': CC does every push; 'at least 3 rounds each' by build-c2-log-archive-21.md, 'Michael's decisions of 2026-12-14 (about 8:30 AM CT), saved verbatim' (2026-12-14), item 1, and CLAUDE.md's standing rule: up to three rounds per group, stopping at the first pass Replaced in part (entry 244, 2026-12-29 evening): item 2's 3 s, at the scheduled close-outs' and the afternoon load window's first tries only: extra time up to 5 s.

<!-- copy begins: Michael's words -->
2. Fill wait: change it from 2 s to 3 s.
3. Quote-less positions: change this. A position with no quote at all should get its P-all move at the stop plus 2 cents like every other position, since the floor price needs no quote. Keep recording that the quote was missing. If this turns out to be more than a small change, stop and tell me before building it.
4. P-all's reach: keep it as built (flatten, the loss stop's sale, the carried-position sale).
5. Fly script: approved. It counts as a Fly check under the exception. Keep it read-only, never print, copy or log the token, and use it only for deploys and Fly checks.
<!-- copy ends -->

### 144. 2026-12-08 evening, archive 10: "Michael's answer on the wake-up cap and the push (Tuesday 2026-12-08, evening), saved verbatim"

Builder's note (not Michael's words): Keep a limit on the fill wait's wake-up count, sized with headroom above the 3 s wait; the three smaller review notes accepted as they are (no change). The size was then set by his decision on the cap (600 plus 20 per move). Superseded in part (listed under "Superseded in part"): The push paragraph (switching auto mode off for the push) is replaced by 'Michael's correction on the push (Tuesday 2026-12-08, evening), saved verbatim' (build-c2-log-archive-10.md): auto mode stays on, always; the raise itself is settled by 'Michael's decision on the cap (Tuesday 2026-12-08, evening), saved verbatim' (same archive)

<!-- copy begins: Michael's words -->
Yes, raise the fill wait's wake-up cap so a burst of updates can't end the 3 s wait early. Keep a cap (a limit still applies), sized with headroom above 3 s at a burst pace. Fold it into the group 1 review rounds before the deploy. The three smaller notes are fine as they are; no changes.
<!-- copy ends -->

### 145. 2026-12-08 evening, archive 10: "Michael's correction on the push (Tuesday 2026-12-08, evening), saved verbatim"

Builder's note (not Michael's words): Auto mode stays on, always; never ask Michael to switch it off (restated in CLAUDE.md 'Pushes (Michael, 2026-12-09)'). The one-attempt push plan for that night was spent.

<!-- copy begins: Michael's words -->
Correction to my last message: auto mode stays on, always; don't ask me to switch it off. Push plan instead:
<!-- copy ends -->

### 146. 2026-12-08 evening, archive 10: "Michael's answer on the cap's log row and a check (Tuesday 2026-12-08, evening), saved verbatim"

Builder's note (not Michael's words): The move_wait_cap_reached log row: one row when the cap, not the clock, ends a fill wait, records only, bounded, stored in events. The check before the deploy was one-time and is spent.

<!-- copy begins: Michael's words -->
Yes to the log row: one row when the cap, not the clock, ends a fill wait, with the wake-up count, the cap, the number of moves watched and the time waited. Records only, bounded, added to the stored list so it actually lands in events (tonight's missing-rows lesson). Group 1 checks its lines in the wait, group 2 the row and the briefs.
<!-- copy ends -->

### 147. 2026-12-08 evening, archive 10: "Michael's decision on the cap (Tuesday 2026-12-08, evening), saved verbatim"

Builder's note (not Michael's words): The wake-up cap stays at 600 plus 20 per move (only order updates wake the wait). The rest of the message (carry on, rounds, deploy) was spent. With R1 switched on, the code's cap adds 2 per move (moved-take-profit.ts moveWaitCap), a term in the build summary he answered but not in his words; R1 is off by default. He accepted the term as the code has it on 2026-12-14, night (entry 187 item 7). Replaced in part (entry 244, 2026-12-29 evening): the cap is 1,000 plus 20 a move at the scheduled close-outs' and the afternoon load window's first tries only.

<!-- copy begins: Michael's words -->
Keep the cap at 600 plus 20 per move. Only order updates wake the wait, so a full close-out needs about 150 to 300 wake-ups, well under 1,200, and the new log row will show it if the cap ever ends a wait. Carry on: the log row and the comment fixes, round 3 of both groups, the full suite, then the deploy before 8:00 AM CT.
<!-- copy ends -->

### 148. 2026-12-09 evening; before 6:34 PM CT, archive 11: "Michael's handoff instructions and decisions (Wednesday 2026-12-09, evening; received before 6:34 PM CT by `date`), saved verbatim"

Builder's note (not Michael's words): Item 2, his decisions of 2026-12-09 evening: slow syncs, option F only, otherwise no change and keep measuring; MOD over the cap, no change (his plan to move the screen after the open was later taken up as the screen-after-open proposal); every close-out reports time to last sale and time to confirmed flat; position size 250 for now, then 500 as a stress test (the 500 step is still listed as his open choice in later handoffs). The same words repeat (the builder's echo); excerpted here once. Items 1 and 3 to 6 were one-time and are spent. Refined later (not replaced): Partly restated, not replaced: 'Position size stays 250 dollars' in 'Michael's decisions of 2026-12-11 (evening), saved verbatim' (build-c2-log-archive-14.md), item 5. Carried out (entry 245, 2026-12-30 evening): the step to 500 dollars, from Thursday 2026-12-31.

<!-- copy begins: Michael's words -->
"Slow syncs: option F (time each lookup, flag records written from a stale view; records only, group 2); otherwise no change, keep measuring. MOD over the cap: no change; I plan to move the screen and the live list build to after the open. Review briefs: every close-out reports both time to last sale (the speed measure) and time to confirmed flat (secondary). Position size: keep 250 dollars for one or two more days, then switch to 500 as a stress test."
<!-- copy ends -->

### 149. 2026-12-09 evening; about 6:50 PM CT, archive 12: "New session: Michael's instructions (Wednesday 2026-12-09, evening, about 6:50 PM CT), saved verbatim"

Builder's note (not Michael's words): D's Pushes text (CC does every commit and push; auto mode always on; the same point as step 1, excerpted once here), A (option F design: time each lookup, flag records written from a stale view, no change to what the sync decides or when it runs), B (the briefs' close-out times and lead order), C's secret-scan rule (also load strategy/.env.local; never open the real key files; tests with made-up keys; stop on any prompt or refusal) (both now in CLAUDE.md). D's Fly script text is not excerpted: it quotes item 5 of 'Michael's answers to the "Waiting on you" list' (archive 10). E, F, the scratch folder, the deploy and the handoff were one-time and are spent; 'Position size stays 250 dollars for now' is restated later. Superseded in part (listed under "Superseded in part"): C's 'git pull --rebase before every push' is replaced by 'Michael's pull-before-push rule (Wednesday 2026-12-09, night), saved verbatim' (build-c2-log-archive-12.md); 'Every group gets at least 3 review rounds' by build-c2-log-archive-21.md, 'Michael's decisions of 2026-12-14 (about 8:30 AM CT), saved verbatim' (2026-12-14), item 1, and CLAUDE.md's standing rule: up to three rounds per group, stopping at the first pass

<!-- copy begins: Michael's words -->
A. Option F, records only, group 2: time each lookup in the order sync, and flag any record written from a stale view (like ASO's at 10:30). No change to what the sync decides or when it runs.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
B. Review briefs (midday-review-brief.md, daily-review-brief.md), group 2: every close-out reports time to last sale (the speed measure) and time to confirmed flat (secondary). Lead with time without a stop, leftovers and market sales below the stop (shares and dollars), then the two times. State which measure the Dec 2 2:45 close-out's 5.4 s used.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
- The secret scan also loads strategy/.env.local when present (stricter only), for both the commit and push scans, kept identical.
- Never open or print the real strategy/.env.local or stacks/cyrus/.env.local. Test only with made-up keys in a temporary repository you create (the hooks exception).
- If any step brings up an approval prompt or an auto-mode refusal, stop and tell me; don't retry or work around it.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
- **Pushes (Michael, 2026-12-09):** CC does every commit and push; Michael never pushes, and CC never asks him to or suggests "!". Auto mode always stays on. If the auto-mode check refuses a push, stop and tell Michael. (Replaces last session's memory note claude-does-all-pushes.md.)
<!-- copy ends -->

### 150. 2026-12-09 night, archive 12: "Michael's pull-before-push rule (Wednesday 2026-12-09, night), saved verbatim"

Builder's note (not Michael's words): The pull-before-push rule (fetch; pull --rebase=merges only if origin/main is ahead; never rewrite a deployed, pushed or cited commit) and keeping the correction entry as it is; restated in CLAUDE.md's Credentials paragraph. The CLAUDE.md edit itself was spent. Refined later (not replaced): Extended, not replaced, by 'Michael's answers to tonight's three decisions and the test gap (Thursday 2026-12-10, night), saved verbatim', item 3, and 'Michael's confirmation of the builder's note under his pull-before-push rule (Thursday 2026-12-10, night), saved verbatim' (both build-c2-log-archive-13.md).

<!-- copy begins: Michael's words -->
Switch the rule. Before every push: git fetch; if origin/main has commits main lacks, git pull --rebase=merges; otherwise push without pulling. Never rewrite a commit that is deployed, on GitHub or cited in the log; if a pull would, stop and tell me. Update the CLAUDE.md line to say exactly this (text only, group 2 review in the next session is fine), commit and push. Keep the correction entry for tonight's rewritten IDs as it is.
<!-- copy ends -->

### 151. 2026-12-10 about 12:05 PM CT, archive 12: "Michael's answers to the mid-day review and the after-close investigation (Thursday 2026-12-10, about 12:05 PM CT), saved verbatim"

Builder's note (not Michael's words): Item 3 (LULU's labelling quirk: no change unless it recurs). Items 1 and 2 and the after-close investigation were one-time. Refined later (not replaced): Items 1 and 2 were settled by 'Michael's decisions of 2026-12-10 (evening), saved verbatim' (build-c2-log-archive-12.md): RXO and DNTH outliers, no fix; lookups, no further digging.

<!-- copy begins: Michael's words -->
3. LULU's labelling quirk: no change unless it recurs.
<!-- copy ends -->

### 152. 2026-12-10 afternoon, archive 12: "Michael's notes on the 12:30 review (Thursday 2026-12-10, afternoon), saved verbatim"

Builder's note (not Michael's words): Note 1: count any entry filled after the close-out read the positions as its own line in this and future reviews, with its time-to-last-sale impact; no change unless it recurs. Note 2 went into that night's investigation (spent).

<!-- copy begins: Michael's words -->
1. BHF (an entry filled after the close-out read the positions): count any repeat at the 2:45 close-out and in future reviews as its own line, with its time to last sale impact. No change unless it recurs.
<!-- copy ends -->

### 153. 2026-12-10 evening, archive 12: "Michael's decisions of 2026-12-10 (evening), saved verbatim"

Builder's note (not Michael's words): RXO and DNTH outliers, no fix; lookups: Alpaca is slow, no further digging; SAIL, VRNS, AVAV no action; entries filled after the close-out read the positions, to the backlog; option Q went there too, but left it on 2026-12-15 (entry 202) and is live since v77; reviews score piece d time from each entry's first bought share; capped entries stay. B1 and the fill measurement were built or run (spent); 'Position size stays 250 dollars on Friday' was for that Friday. The handoff instruction's backlog item (the summary's two wording points) was built in v64 (spent). Refined later (not replaced): The piece d scoring was settled further by 'Michael's answers to tonight's three decisions and the test gap (Thursday 2026-12-10, night), saved verbatim' (build-c2-log-archive-13.md), item 1: the current measure decides, the from-first-share time is scored beside it.

<!-- copy begins: Michael's words -->
RXO and DNTH: outliers, no fix. Lookups: Alpaca is slow to answer; no further digging. SAIL, VRNS, AVAV: no action. Entries filled after the close-out read the positions: backlog (the fix would be a short entry cutoff before each pause). Option Q: backlog. Build B1 now (lookup times for every order check, records only, group 2). Reviews score piece d time from each entry's first bought share. Measure, read only, how many capped entries filled whole within 2, 3 and 5 s. Capped entries stay. Position size stays 250 dollars on Friday.
<!-- copy ends -->

### 154. 2026-12-10 evening, archive 13: "New session: Michael's instructions (Thursday 2026-12-10, evening), saved verbatim"

Builder's note (not Michael's words): Items 1 (B1 design: record lookup times for every order check and whether the client retried; no extra requests; no change to what the sync decides or when it runs) and 2 (both briefs score each piece d case from the entry's first bought share, beside the current measure). Item 3 (measurement), the deploy and the handoff were one-time and are spent. Superseded in part (listed under "Superseded in part"): 'Every group gets at least 3 review rounds' is replaced by build-c2-log-archive-21.md, 'Michael's decisions of 2026-12-14 (about 8:30 AM CT), saved verbatim' (2026-12-14), item 1, and CLAUDE.md's standing rule: up to three rounds per group, stopping at the first pass

<!-- copy begins: Michael's words -->
1. B1, records only, group 2: record lookup times for every order check, not only the slow ones, plus whether the client retried. No extra requests, and no change to what the sync decides or when it runs.

2. Review briefs, group 2: score each piece d case (a capped entry partly filled, kept with an exit pair) from the entry's first bought share, alongside the current measure, in both the mid-day and daily briefs.
<!-- copy ends -->

### 155. 2026-12-10 night, archive 13: "Michael's answers to tonight's three decisions and the test gap (Thursday 2026-12-10, night), saved verbatim"

Builder's note (not Michael's words): Items 1 (the current piece d measure decides the 5-second rule; the from-first-share time never fails a session on its own), 2 (B1 scope: every order sync and protection look; money-path lookups unrecorded), 3 (the pull-before-push addition, now in CLAUDE.md) and 5 (for live trading capped entries use a 3 s wait with tuned cushion and cap; paper stays at 5 s). Item 4 (the B1 test and its extra round) and the handoff were spent.

<!-- copy begins: Michael's words -->
1. Piece d measure: confirmed. The current measure decides the 5-second rule; the from-first-share time is scored beside it and never fails a session on its own. Remove the "for Michael to confirm" mark in both briefs.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
2. B1 scope: confirmed. Every order sync and protection look; the money-path lookups stay unrecorded.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
3. CLAUDE.md, add to my pull-before-push rule, word for word:
"Push before every deploy, so a deployed commit is always on GitHub. If a pull is needed while the branch holds unpushed commits that are deployed or cited in the log, merge (git pull --no-rebase) instead of rebasing. The same applies to any branch pushed by name."
<!-- copy ends -->

<!-- copy begins: Michael's words -->
5. Record in the C2 log, no code: "For live trading, capped entries will use a 3 s wait to fill instead of 5 s, with the cushion and cap tuned to help fills (for example signal plus 0.1%, at most 0.5%). Paper stays at 5 s for now."
<!-- copy ends -->

### 156. 2026-12-10 night, archive 13: "Michael's confirmation of the builder's note under his pull-before-push rule (Thursday 2026-12-10, night), saved verbatim"

Builder's note (not Michael's words): The builder's reading under the pull-before-push rule is confirmed as written (check unpushed commits against deployed releases and cited IDs; merge if any match, else pull --rebase=merges; a branch pushed by name checked against its own GitHub copy); restated in CLAUDE.md. The edit and push were spent.

<!-- copy begins: Michael's words -->
Your note under my pull-before-push rule in CLAUDE.md is confirmed as written: before any pull, check each unpushed commit against every deployed release and the commit IDs cited in the log; if any matches, merge (git pull --no-rebase), otherwise git pull --rebase=merges; a branch pushed by name is checked against its own GitHub copy the same way. Replace the "for you to confirm" mark with my confirmation (2026-12-10), commit and push (fetch first), then send "safe to restart".
<!-- copy ends -->

### 157. 2026-12-11 late morning, archive 14: "Michael's answers to the mid-day review (Friday 2026-12-11, late morning), saved verbatim"

Builder's note (not Michael's words): Item 3: no investigation of lookup counts; the slowdown after 5-minute marks is the known Alpaca pattern; B1 stays as a record. Items 1 and 2 (ORA-4 an outlier, RH-5 no action) were rulings on that morning's cases; the archive note was one-time.

<!-- copy begins: Michael's words -->
3. No investigation. The 6 was the sync's maximum (every 10 s); 4 a minute only means some syncs had nothing to look up. The slowdown after 5-minute marks is the known Alpaca pattern, now measured (117 ms against 73 ms). B1 stays as a record.
<!-- copy ends -->

### 158. 2026-12-11 afternoon, archive 14: "Michael's answers to the 12:30 review (Friday 2026-12-11, afternoon), saved verbatim"

Builder's note (not Michael's words): Item 1: future reviews note which route each lost-exit case takes (fast sale or missing-exit) and its time. Item 2 (BHF's stale-view flag, no action) was a ruling on that case.

<!-- copy begins: Michael's words -->
1. VKTX-14: record only. Note in future reviews which route each lost-exit case takes (fast sale or missing-exit) and its time, so a pattern would show.
<!-- copy ends -->

### 159. 2026-12-11 evening, archive 14: "Michael's decisions of 2026-12-11 (evening), saved verbatim"

Builder's note (not Michael's words): 1 keep the 2:45 close-out and keep measuring it; 2 lost-exit cases no change now, backlog: send missing-exit cases to the fast sale; (part of it built since, see entry 160); 4 piece d, slow syncs and lookups monitor only; 5 position size stays 250 dollars. 3 (the 8:25 warning) was a ruling on that morning; 6 (that night's work) was built (v64) and the proposal written (spent). Replaced in part (entry 245, 2026-12-30 evening): item 5, the position size (500 dollars from Thursday 2026-12-31).

<!-- copy begins: Michael's words -->
1. Keep the 2:45 close-out and keep measuring it. 2. Lost-exit cases: no change now; backlog: send missing-exit cases to the fast sale. 3. The 8:25 'authenticating' warning: not a concern; all messages came through on time. 4. Piece d, slow syncs and lookups: monitor only. 5. Position size stays 250 dollars. 6. Tonight's work: trail on uncapped stored the day before; the daily summary's two wording fixes; a read-only design proposal for running the screen after the open.
<!-- copy ends -->

### 160. 2026-12-11 evening, archive 14: "Backlog (recorded at Michael's request, Friday 2026-12-11, evening)"

Builder's note (not Michael's words): The backlog he asked to record (builder's wording), as it stands on 2026-12-21: still backlog are a short entry cutoff before each pause and the B1 test note (optional tighter bounds). Option Q left it on 2026-12-15 (entry 202) and is live since v77. Of missing-exit cases to the fast sale, option Q's piece 2 built the part its trigger covers, Alpaca's live cancel update (entry 204); the rest is still backlog.

<!-- copy begins: the builder's record (not Michael's words) -->
- **Option Q** (carried; see the Wednesday and Thursday handoffs in the archives).
- **Missing-exit cases to the fast sale** (Michael's decision 2 of tonight): today both missing-exit cases (RH-5 2.77 s, VKTX-14 5.20 s) ended in a market sale by the slower route; the fast sale (RH-8 3.77 s) is the shorter route.
- **The entry cutoff before each pause** (carried): entries filled after a close-out read the positions (Thursday's BHF); a short entry cutoff before each pause. None recurred on Friday.
- **The B1 test note** (carried): optional tighter upper bounds in the retry-wait test of B1 (`b1-wait-test`, merged `0a89f4e`).
<!-- copy ends -->

### 161. 2026-12-11 evening, archive 15: "New session: Michael's instructions (Friday 2026-12-11, evening), saved verbatim"

Builder's note (not Michael's words): Items 1 (trail on uncapped stored the day before, like pair on, bracket and capped on; its rules carry over; trail off after the close clears it; in session unchanged) and 2 (the summary's refusal list includes 'market is closed'; the fresh stops line says what it counts). Item 3 (the proposal), the deploy and the handoff were spent. The same section also appears in build-c2-log-archive-14.md; this record uses archive 15, as the live log's copy heading names. Superseded in part (listed under "Superseded in part"): 'Every group gets at least 3 review rounds' is replaced by build-c2-log-archive-21.md, 'Michael's decisions of 2026-12-14 (about 8:30 AM CT), saved verbatim' (2026-12-14), item 1, and CLAUDE.md's standing rule: up to three rounds per group, stopping at the first pass

<!-- copy begins: Michael's words -->
1. trail on uncapped stored the day before, groups 1 and 2. Sent after the close, it's stored for the next trading day, exactly like pair on, bracket and capped on: same day-finding, same reply naming the day, shown in status. Its existing rules carry over to the stored day: refused without a bracket set for that day (a stored bracket counts), normal days only, takes no percent. trail off after the close clears the stored setting. Sent during a session, it behaves exactly as today.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
2. Daily summary wording, group 2: the refusal list includes "market is closed" refusals, and the "fresh stops" line says what it counts (piece d cases apart from other new stops).
<!-- copy ends -->

### 162. 2026-12-11 evening, archive 15: "Michael's answer on the group 2 round 3 finding (Friday 2026-12-11, evening), saved verbatim"

Builder's note (not Michael's words): His choice 'Fix, 3 new rounds (Recommended)', whose option text is the behaviour still built: outside the open session the trail replies name the day, and trail off on a day trailing has not run clears the setting; in session behaviour unchanged. The three rounds and the deploy were spent.

<!-- copy begins: the builder's record (not Michael's words) -->
The builder asked (one question, three options): "Item 1 (`trail on uncapped` stored the day before) stopped in group 2's last review round. ... What should I do?", with the options "Fix, 3 new rounds (Recommended)" ("Outside the open session, the replies name the day (as `pair on` does), and `trail off` on a day trailing has not run yet clears the setting instead of writing "off". Then 3 fresh rounds for groups 1 and 2, and deploy tonight or this weekend if all pass. In session, behaviour stays exactly as today."), "Deploy as reviewed" and "Hold all of it". His answer, word for word:
<!-- copy ends -->

<!-- copy begins: the builder's record (not Michael's words) -->
Fix, 3 new rounds (Recommended)
<!-- copy ends -->

### 163. 2026-12-12 evening, archive 16: "New session: Michael's instructions (Saturday 2026-12-12, evening), saved verbatim"

Builder's note (not Michael's words): Items 1 to 4 of the not-flat check design: retries with a limit and growing waits; on no-session days one alert at the start, one when it clears, at most one reminder every 6 hours; one alert if still failing 60 minutes before Armed; market hours unchanged. The deploy, the 'not tonight' note and the logging were spent. The same section also appears in build-c2-log-archive-15.md; this record uses archive 16, as the live log's copy heading names. Refined later (not replaced): Item 4 ('Trading days and market hours: unchanged') was refined by 'Michael's answers on scope and alerts (Saturday 2026-12-12, evening), saved verbatim' (same archive): the growing wait and the alert pattern apply outside market hours on any day.

<!-- copy begins: Michael's words -->
1. Its retries follow the standing rule: a limit and a growing wait (for example 5 s, 30 s, 2 min, 10 min, then every 30 min while failures continue). Say what bounds it.
2. On days with no session (weekends, holidays): one alert when failures start, one when they clear, and at most one reminder every 6 hours in between.
3. If it is still failing 60 minutes before Armed on a trading day, one clear alert saying so.
4. Trading days and market hours: unchanged.
<!-- copy ends -->

### 164. 2026-12-12 evening, archive 16: "Michael's answers on scope and alerts (Saturday 2026-12-12, evening), saved verbatim"

Builder's note (not Michael's words): His chosen options, whose option text holds the design: 'All outside hours (Recommended)' (the growing wait applies every time outside market hours, with a try at 60 minutes before Armed) and 'Same as no-session days' (the failure-alert pattern on trading days outside hours), plus his note that this covers only alerts about the check failing; the positions-held alert stays as it was. The builder's question line is included because its option text is what he chose. The same section also appears in build-c2-log-archive-15.md; this record uses archive 16.

<!-- copy begins: the builder's record (not Michael's words) -->
The builder asked two questions. First: "Not-flat check fix: your item 4 says trading days are unchanged, but today on a trading day before the open or after the close the check retries on every pass with no growing wait (each failed try blocks the worker's pass for about 31 s), which breaks the standing retry rule your item 1 asks for. Where should the growing wait (5 s, 30 s, 2 min, 10 min, then every 30 min) apply?", options "All outside hours (Recommended)" ("Every time outside market hours, on any day. On a trading day a try is always made at 60 minutes before Armed (for item 3) and the waits after that stay short enough that the check runs before Armed. Market hours unchanged.") and "No-session days only". Second: "Not-flat check alerts on a trading day outside market hours (after the close, and before the open, which starts at 11 PM CT the evening before, e.g. Sunday 11 PM for Monday): which pattern?", options "Unchanged, every 30 min" and "Same as no-session days" ("One alert when failures start, one when they clear, at most one reminder every 6 hours, plus item 3's alert 60 minutes before Armed."). His answers, word for word:
<!-- copy ends -->

<!-- copy begins: the builder's record (not Michael's words) -->
All outside hours (Recommended)
Same as no-session days
<!-- copy ends -->

<!-- copy begins: Michael's words -->
regarding the alert cadence question: Option 2. This covers only alerts about the check failing. An alert that the account is not flat (positions held outside market hours) stays as today.
<!-- copy ends -->

### 165. 2026-12-12 evening, archive 16: "Michael's answers on the wrap-up (Saturday 2026-12-12, evening), saved verbatim"

Builder's note (not Michael's words): 1 the 7:25 AM alert keeps its mention; 2 Fly logs read without his sign-in, read only, same rules as the Fly script (restated in CLAUDE.md's Fly logs exception). Building the reader and the docs update were spent. Superseded in part (listed under "Superseded in part"): build-c2-log-archive-21.md, "Michael's decisions of 2026-12-14 (about 8:30 AM CT), saved verbatim" item 1, and CLAUDE.md's standing rule: up to three rounds per group, stopping at the first pass: "Group 2 review, at least 3 rounds"

<!-- copy begins: Michael's words -->
1. The 7:25 AM alert's @-mention: accepted, keep it.

2. Fly logs without my sign-in: approved. Extend the approved Fly script (stacks/cyrus/tools/fly-releases.mjs, or a sibling script in the same folder) to also read the worker's recent log lines from Fly's API, using FLY_API_TOKEN from stacks/cyrus/.env.local through a Node parser. Rules unchanged: read only, never print, copy or log the token, never source the key file, use it only for deploys and Fly checks; it changes nothing at Fly. Bound any retry or paging with a limit and a growing wait. Test it once by reading tonight's start-up lines (6:02 PM CT). Update the CLAUDE.md Fly script exception to say it covers release and machine status and log lines, recording my approval of 2026-12-12 word for word: "Fly logs without my sign-in: approved, read only, same rules as the Fly script." Group 2 review, at least 3 rounds; no worker deploy needed.
<!-- copy ends -->

### 166. 2026-12-12 and 2026-12-13 (morning), archive 17: "New session: Michael's instructions (Sunday 2026-12-13, morning), saved verbatim"

Builder's note (not Michael's words): His answers to the original proposal's 8 questions and the screen-after-open design of 2026-12-13 (Fork A, list time 8:45, 8:55 since entry 207, upswing-only trend with presets, skip names with no trades, watching from 8:30, list size setting, settings by deploy until the paper test passes, the 8:15 pre-filter, opening price, ranking, re-screens, short and empty lists, the fixed list and turn-down, the double price ceiling, the open-position cap). Built as switched-off pieces, switched on since Friday 2026-12-18 (v78) and staying on with no end date (entries 207, 214 and 215); still the design. Answer 8 (the second-stream test) was run on 2026-12-13 (spent). The revision instructions were spent. The shadow watch's opening price is the IEX day bar's open (shadow-watch.ts, the revised proposal's section 3.2), not his "first trade at or after 8:30 on paper"; step 0 found the two equal for 11 of 20 names. Michael left the choice open until he decides (2026-12-14, night, entry 187 item 7), and asked that night for a records-only build that records both prices and whether the other would change each name's qualification; on 2026-12-21 he kept the current one for now (entry 214). Refined later (not replaced): Refined, not replaced, by 'Michael's answers to the revised proposal's 14 questions (Sunday 2026-12-13), saved verbatim' (build-c2-log-archive-18.md), e.g. answers 8 and 14 on load periods, 10 and 11 on the cap and list size. Superseded in part (listed under "Superseded in part"): build-c2-log-archive-18.md, "Michael's answers to the revised proposal's 14 questions (Sunday 2026-12-13), saved verbatim" answers 10 and 11 ("10. Position cap 20. 11. On paper, a list of 30 with a cap of 20."): the 50-name list with a cap of 25, later 10

<!-- copy begins: Michael's words -->
My answers to the 8 questions (2026-12-12 and 2026-12-13):
1. Fork A: no entries until the list is sent.
2. List time 8:45.
3. Not only the price ceiling. The first ~10 minutes are volatile, so the stack watches a wide set of names from the open until the list time and publishes only names on an upswing from the opening price, ignoring flat and down trends. Down, flat and up are settings (more conservative early, more risk some days).
4. Skip a name with no trades since the open.
5. Watching starts at 8:30. List size is a setting, maximum 50 (30 on paper).
6. Settings by deploy until the paper test passes, then Discord commands.
7. Load days unchanged for now; they follow normal days once this is built.
8. Yes: run the off-hours second-stream test (limited tries, growing waits, the worker's stream untouched, read only).

The design (2026-12-13):
- 8:15 pre-filter: tradable, under the price ceiling on yesterday's close, a minimum average daily volume (you propose it; liquidity matters). The strategy chat will also narrow the universe by size and liquidity later.
- Watching: IEX snapshots on paper, within the market data limit; built so full market data drops in live.
- Opening price: the first trade at or after 8:30 on paper, the official open live.
- Trend: percent change from the open (up above X%, down below -Y%, flat between), plus an optional "held above the open for the last N minutes". X, Y and N are settings with a conservative and an aggressive preset; you propose the conservative values.
- Rank the qualifying names by volume; you propose how volume is measured.
- Re-screens at 10:30 and 12:30: the trend over the last N minutes before the pause, list sent at the pause, no delay. You propose N for the pauses.
- Fewer names qualify than the list size: trade the short list, no filling.
- No names qualify: no entries that session, plus a Discord line saying so.
- The list stays fixed until the next pause. A listed name that turns down gets no new entries; you propose the definition of "turns down".
- Price ceiling checked twice: at 8:15 on yesterday's close and at list time on the live price.
- Design A: a maximum-open-positions setting, separate from list size (for example a 50-name list with a cap of 25, later 10). When the cap is full, the first signal gets the slot.
- The stack builds the capability with conservative values; the strategy chat refines them later.
<!-- copy ends -->

### 167. 2026-12-13 about 11:15 AM CT, archive 18: "New session: Michael's instructions (Sunday 2026-12-13, about 11:15 AM CT), saved verbatim"

Builder's note (not Michael's words): Item 3's standing build rules: every piece ships switched off until Michael turns it on (list time 'off' means the 8:15 behaviour; the position cap off until he says); no change to money code beyond the proposal and his answers, ask first. Item 1's answers are excerpted once under 'Michael's answers to the revised proposal's 14 questions (Sunday 2026-12-13), saved verbatim'. Items 2 and 4, the deploy line (CLAUDE.md's rule) and the handoff were spent. Superseded in part (listed under "Superseded in part"): 'Each piece gets its group 1 or group 2 reviews, at least 3 rounds each' is replaced by build-c2-log-archive-21.md, 'Michael's decisions of 2026-12-14 (about 8:30 AM CT), saved verbatim' (2026-12-14), item 1, and CLAUDE.md's standing rule: up to three rounds per group, stopping at the first pass

<!-- copy begins: Michael's words -->
- Every piece ships switched off, so a deploy changes nothing about trading until I turn it on (the list-time setting "off" means today's 8:15 behaviour; the position cap off until I say).
<!-- copy ends -->

<!-- copy begins: Michael's words -->
- No change to money code beyond the proposal and these answers; ask me first.
<!-- copy ends -->

### 168. 2026-12-13, archive 18: "Michael's answers to the revised proposal's 14 questions (Sunday 2026-12-13), saved verbatim"

Builder's note (not Michael's words): Answers 1 to 8 and 10 to 14 (G2, no entries until the first pause after a failed 8:45 list, streaming the top 30 from 8:25, the 300 watch set with the 100 million dollar floor by dollar volume, IEX dollar volume ranking, blocked until the next list, load periods follow normal rules, position cap 20, list of 30 with cap 20 on paper, go refused after an empty pause list, the gate check for names not on the list, a re-screen after a load window) and the volume floor and watch set size staying settings. Answer 9 (run the second-stream test that evening) was spent. Refined later (not replaced): Answer 12 is refined by 'Michael's answers to the five decisions (Sunday 2026-12-13, evening), saved verbatim' (build-c2-log-archive-19.md), answer 4 (the 12:30 pause builds its own list after an empty 10:30 list and waits for his go).

<!-- copy begins: Michael's words -->
"1. G2. 2. If the 8:45 list fails, no entries until the first pause. 3. Your recommendation (stream the top 30 from 8:25). 4. Yes, a watch set of 300 with the 100 million dollar floor, by dollar volume, not share count. 5. Yes, rank by IEX dollar volume on paper. 6. No. 7. Blocked until the next list. 8. Load trading periods follow the rules of normal trading periods. 9. Run the second-stream test this evening. 10. Position cap 20. 11. On paper, a list of 30 with a cap of 20. 12. A go after an empty pause list is refused, with a Discord line saying why. 13. Add the gate check that refuses any name not on the current list. 14. A re-screen still occurs after a load window, and the load period follows the same parameters (for example a list of 50, a cap of 20)."
Also: the volume floor (WATCH_MIN_DOLLAR_VOLUME) and the watch set size (300) stay as settings; keep 300 until the paper test measures how many names qualify.
<!-- copy ends -->

### 169. 2026-12-13 evening, archive 19: "Michael's answers to the five decisions (Sunday 2026-12-13, evening), saved verbatim"

Builder's note (not Michael's words): Answers 2 (piece 3 fixes; resume and status never say entries are on while the hold refuses them), 3 (piece 4 fix (c) plus keeping the turned names), 4 (after an empty or failed 10:30 list the 12:30 pause builds its own list and waits for his go; a go before a pause list is written is refused with a Discord line) and 5 (finishing a written list after a restart accepted for pieces 3 and 5; ask first next time). Answer 1 (piece 1 accepted as passed) was spent. Refined later (not replaced): entry 245 (2026-12-30 evening), the second pause's price reads also run while the first pause has its list and waits for `go`; with no `go` by the second pause's time still no list is built then.

<!-- copy begins: Michael's words -->
2. Piece 3: yes to fixes (a), (b) and (c). resume and status must never say entries are on while the hold refuses them.
3. Piece 4: yes, fix (c) plus keeping the turned names.
4. Piece 5: after an empty or failed 10:30 list, the 12:30 pause builds its own list, but it never ends the pause by itself: post the list and wait for my go, as every pause does today. A go sent before a pause list is written is refused, with a Discord line saying the list isn't ready yet.
5. Piece 5's point (d), finishing a written list after a restart instead of rebuilding it: accepted, for piece 3 too. Building it before asking broke my rule of 2026-11-03; log that, and ask first next time.
<!-- copy ends -->

### 170. 2026-12-13 night, archive 20: "New session: Michael's instructions (Sunday 2026-12-13, night), saved verbatim"

Builder's note (not Michael's words): Decision 2's addition (a mid-day deploy after an empty or failed pause list keeps the pause on, since a go is refused then) and decision 5 (the other readings in that handoff stay readings, accepted as they are). Decisions 1 and 3 (round approvals), 4 (the wording rule, 'for tonight' only), the deploy and the handoff were spent.

<!-- copy begins: Michael's words -->
2. Piece 5: approved, up to 3 more rounds per group on its fix (from piece5-r4-fix-unreviewed-2026-12-13), plus one addition: a mid-day deploy after an empty or failed pause list keeps the pause on, consistent with my answer 4 (a go is refused then, so a deploy must not end the pause either). Group 1.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
5. The other readings in the handoff stay readings.
<!-- copy ends -->

### 171. 2026-12-14 about 12:30 AM CT, archive 21: "Michael's decisions of 2026-12-14 (about 12:30 AM CT), saved verbatim"

Builder's note (not Michael's words): Decision 3: the shadow watch switched on (read only, no effect on trading; the proposal's paper test), everything else off at that time (the after-open list is on since 2026-12-18, entry 207). Decisions 1 (the wording fixes) and 2 (the pins), the deploy and the handoff were spent. Superseded in part (listed under "Superseded in part"): 'At least 3 rounds each' is replaced by build-c2-log-archive-21.md, 'Michael's decisions of 2026-12-14 (about 8:30 AM CT), saved verbatim' (2026-12-14), item 1, and CLAUDE.md's standing rule: up to three rounds per group, stopping at the first pass

<!-- copy begins: Michael's words -->
3. Switch on the shadow watch (SHADOW_WATCH) in this deploy. Read only, no effect on trading; it starts the proposal's paper test. Everything else stays off.
<!-- copy ends -->

### 172. 2026-12-14 about 8:30 AM CT, archive 21: "Michael's decisions of 2026-12-14 (about 8:30 AM CT), saved verbatim"

Builder's note (not Michael's words): Decision 1 (rounds: up to three per group, a group that passes stops there; restated in CLAUDE.md) and decision 2 (the leftover wording notes held until the after-open list is switched on). Decision 3 (the 10:30 review items) and the status build were spent.

<!-- copy begins: Michael's words -->
"1. Rounds: up to three per group. A group that passes stops there; don't run further rounds after a pass. Record this.
2. The leftover wording notes: hold them until the after-open list is switched on.
<!-- copy ends -->

### 173. 2026-12-14 before 8:47 AM CT, archive 21: "Michael's answer on room in `status` (2026-12-14, received before 8:47 AM CT by `date`; first given as about 9:05 AM, a guess), saved verbatim"

Builder's note (not Michael's words): Status shows the after-open settings in a short line; the capped, trail and bracket lines are trimmed, every line kept true; status stays one post; words only. Refined later (not replaced): Partly refined: the 200-characters-free target applies to ordinary states only ('A correction to Michael, and his answer on the 200 free', same archive), and, as the builder applied his answers of 'Michael's two answers on round 3' (same archive), the rarest stacked states may be two posts while a step is failing (the builder's application, not his words).

<!-- copy begins: Michael's words -->
"Option 1, plus: trim the other long explanatory lines in status too (capped, trail, bracket) so the longest state leaves at least 200 characters free, keeping every line true. Words only, group 2. Status stays one post."
<!-- copy ends -->

### 174. 2026-12-14 before 9:03 AM CT, archive 21: "Michael's answer on the further trims (2026-12-14, received before 9:03 AM CT by `date`), saved verbatim"

Builder's note (not Michael's words): The further status trims: the short pending view still shows each limit as decided or waiting; the R1 line one short phrase (R1 inert under P-all); status only, the evening post unchanged.

<!-- copy begins: Michael's words -->
"Option 1, with two conditions: (a) in the short pending view, each limit still shows whether it is decided or waiting (for example "position 250 (waiting)"), since an undecided limit at the open means no trading; (b) the R1 line can be one short phrase, since R1 is inert under P-all. Words only, group 2, status only; the evening post unchanged."
<!-- copy ends -->

### 175. 2026-12-14 before 9:24 AM CT, archive 21: "A correction to Michael, and his answer on the 200 free (2026-12-14, received before 9:24 AM CT by `date`), saved verbatim"

Builder's note (not Michael's words): 'Ordinary states only' (option 2 of the question above it): the 200-characters-free target in status applies to ordinary states; rare stacked states need only stay one post; no further trims. Refined later (not replaced): Partly refined by 'Michael's two answers on round 3 (2026-12-14, received before 9:56 AM CT by `date`), saved verbatim' (same archive): hold and an overtaken close-out count as rare; the builder applied his answers there so that rare states may be two posts while a step is failing.

<!-- copy begins: the builder's record (not Michael's words) -->
**His answer, word for word:** "Ordinary states only".
<!-- copy ends -->

### 176. 2026-12-14 before 9:56 AM CT, archive 21: "Michael's two answers on round 3 (2026-12-14, received before 9:56 AM CT by `date`), saved verbatim"

Builder's note (not Michael's words): Answer 1, Option 2 (hold and an overtaken close-out count as rare; Last problem cut to 80 characters in status with a pointer to the full text, the full text still posted or stored) and answer 2, Option 1 (the pointer reads '(full text in the run log)', with the full text stored in the run log once per distinct problem). The two option lines he chose are included as context. That the rarest stacked states may be two posts while a step is failing is the builder's application, not his words. Superseded in part (listed under "Superseded in part"): Answer 1's example pointer '... full text in alerts' is replaced within the section by answer 2 ('Option 1': the full text goes to the run log)

<!-- copy begins: the builder's record (not Michael's words) -->
2. count `hold` and an overtaken close-out as rare, and cut "Last problem" to 80 characters.
<!-- copy ends -->

<!-- copy begins: the builder's record (not Michael's words) -->
**His answer, word for word:** "Option 2. When "Last problem" is cut to 80 characters in status, end it with a pointer to where the full text is (for example "... full text in alerts"), and make sure the full text is still posted or stored there."
<!-- copy ends -->

<!-- copy begins: the builder's record (not Michael's words) -->
1. "Full text in alerts" is not true for every problem: arming, lapse, mid-day, re-screen and command-read problems never alert, and alerts are rate-limited. The builder proposed ending the cut line with "... (full text in the run log)", with `status` writing the full text to the run log.
<!-- copy ends -->

<!-- copy begins: the builder's record (not Michael's words) -->
**His answer, word for word:** "Option 1. Store the full text in the run log once per distinct problem, not on every status call."
<!-- copy ends -->

### 177. 2026-12-14 before 11:18 AM CT, archive 21: "Michael's decisions on the mid-day review (2026-12-14, received before 11:18 AM CT by `date`), saved verbatim"

Builder's note (not Michael's words): Decisions 2 (the hold rule judges only the reads that exist: a missing read is not a failure while at least 80% are present; for the shadow watch and the list step, switched off then and on since 2026-12-18), 3 (the shadow watch reads every 15 s) and 4 (keep both presets in the shadow records; no change to the conservative values yet). Decision 1 (BLLN-7, no action) was a ruling on that case; the build and deploy were spent.

<!-- copy begins: Michael's words -->
2. A skipped round must not empty the list. Change the hold rule to judge only the reads that exist: a missing read is not a failure, as long as at least 80% of the reads in the window are present (otherwise the name fails). Applies to the shadow watch and the switched-off list step alike.
3. Shadow watch reads every 15 seconds instead of 30 (the market-data budget is barely used). Say what that does to the request count.
4. Keep both presets in the shadow records; no change to the conservative values yet.
<!-- copy ends -->

### 178. 2026-12-14 before 1:23 PM CT, archive 21: "Michael's decisions after the 12:30 review (2026-12-14, received before 1:23 PM CT by `date`), saved verbatim"

Builder's note (not Michael's words): HIMS-type cases: no action, and the watch on whether option Q leaves the backlog is over (it left on 2026-12-15, entry 202, and is live since v77); conservative preset no change, keep tracking both; items 1 (a bounded records-only alpaca_stall row), 2 (each pause window's last read ends before the quiet time; the 80% rule stays for random misses) and 3 (the list step, switched off then and on since 2026-12-18, reads every 15 s), built in v70. Item 4 (the held wording and tests) and the deploy were spent.

<!-- copy begins: Michael's words -->
- HIMS-type cases (an entry's last share filling as the stack cancels, then a late notice): no action today; watch the next days' data to decide whether option Q leaves the backlog.
- Conservative preset: no change yet; keep tracking both presets.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
1. A run-log row for Alpaca stalls like the 11:34 one: start, length, decisions delayed and signals refused as stale. Records only, bounded, group 2.

2. Pause-window timing: the shadow watch's (and the switched-off list step's) last read in each pause window ends before the quiet time before the close-out, so a round is never cut off there. The 80% rule stays for random misses. Group 1 for the list step, group 2 for the shadow records.

3. The switched-off list step reads every 15 seconds, like the shadow watch, so the shadow shows what the real step would do. At 15 s the 5-minute hold has 20 reads, and the 20% allowance covers 4 misses, which settles the held "failed reads" case. Say what it does to the request count. Group 1.
<!-- copy ends -->

### 179. 2026-12-14 between 1:23 and 1:42 PM CT, archive 21: "The builder's question on item 3, and Michael's answer (2026-12-14, received between 1:23 and 1:42 PM CT by `date`; first given as about 1:46 PM, a guess), saved verbatim"

Builder's note (not Michael's words): After a failed read both watches wait 15 s, then 30 s for every further retry (never above 30 s), and stop after 3 failures in a row.

<!-- copy begins: the builder's record (not Michael's words) -->
**Michael's answer, word for word:** "After a failed read: wait 15 s, then 30 s for every further retry (never above 30 s), and stop after 3 failures in a row as today. Same for both watches. Group 1."
<!-- copy ends -->

### 180. 2026-12-14 before 2:20 PM CT, archive 22: "Michael's answers on group 1's notes and the readings (2026-12-14, received before 2:20 PM CT by `date`), saved verbatim"

Builder's note (not Michael's words): Items 1 (the first read within 15 s of the window opening accepted), 2 (the hold-rule readings confirmed), 3 (the stall-row readings confirmed) and 5 (the pause cut-off of about 1 s accepted as a missing read); item 4 (after the v70 deploy, one tests-and-comments commit, group 1, no worker deploy) was carried out (group 1 PASS in round 1, merged as 1a4b6dc on 2026-12-14; spent).

<!-- copy begins: Michael's words -->
> 1. The first read within 15 s of the window opening: accepted (fails toward no list).
> 2. Your hold-rule readings: confirmed (slots, 80% rounded up, a failed or abandoned round is a missing read, the list-time round must be good).
> 3. Your stall-row readings: confirmed (a stall from the last good read to the next; delayed means over 1 s; the 25-second gap and the 30-second last read).
> 4. After tonight's deploy: one tests-and-comments commit with the four timing-guard tests, N-B, N-C, O3 and the two comment wordings. Group 1, up to 3 rounds, stopping at a pass. No worker deploy needed for tests and comments.
> 5. The pause cut-off of about 1 s: accepted as a missing read.
<!-- copy ends -->

### 181. 2026-12-14 before 2:37 PM CT, archive 22: "Michael's answers on the round 3 flag (2026-12-14, received before 2:37 PM CT by `date`), saved verbatim"

Builder's note (not Michael's words): Answer 2, 'Words now, hook later': the words were fixed then; the records-only hook on the client's ridden-through stalls was built later as its own piece, group 2 PASS, live in v71 from 2026-12-14 at 5:31 PM CT (his item 3 of that evening). Answer 1 (fix the words, one extra round, deploy) was carried out (spent).

<!-- copy begins: the builder's record (not Michael's words) -->
2. **"A stall that the client's own retries ride through (about 20 to 30 s, answered on a 3rd try) leaves no row today. Should the stall row also catch these?"** He chose: "Words now, hook later". The option read: "Say so in the description now. A records-only hook on the client's failed tries is built later as its own piece, reviewed by group 2."
<!-- copy ends -->

### 182. 2026-12-14 before 4:07 PM CT, archive 23: "Michael's instructions before the restart (2026-12-14, received before 4:07 PM CT by `date`), saved verbatim"

Builder's note (not Michael's words): Item 2 (his plan to decide on the shadow list after Tuesday 2026-12-15's two mid-day pauses), open at the end of 2026-12-14. Item 3's work list is not excerpted: its items restate answer 4 of 'Michael's answers on group 1's notes and the readings' and answer 2 of 'Michael's answers on the round 3 flag' (archive 22) and the documentation decision of the evening instructions. Items 1 and 4 were spent.

<!-- copy begins: Michael's words -->
2. Save in the C2 log: my plan to decide on the shadow list after tomorrow's two mid-day pauses.
<!-- copy ends -->

### 183. 2026-12-14 evening; before 4:14 PM CT, archive 23: "New session: Michael's instructions (Monday 2026-12-14, evening; received before 4:14 PM CT by `date`), saved verbatim"

Builder's note (not Michael's words): His decision of 2026-12-14 on the decisions-in-force file (one file, each decision once, word for word, with date and source; the live log stops carrying copies; archives untouched; superseded decisions listed briefly), the CLAUDE.md update that future decisions are added there (and the key-file wording check), and leaving guard-tests-2026-12-09 as it is. Items 2 and 3 (tests-and-comments commit; short-stall hook) restate archive 22's answers and are not excerpted again; the rest of the session steps are one-time. All open at the time of this classification.

<!-- copy begins: Michael's words -->
"Create one decisions-in-force file, builds/c2-decisions-in-force.md, holding every one of my decisions still in force exactly once, word for word, each with its date and the archive and heading it came from. The live C2 log stops carrying copies of my decisions; its header points to this file instead. Archives keep the originals untouched. Superseded decisions are not copied; list them by heading and date in a short 'superseded' section with what replaced them."
<!-- copy ends -->

<!-- copy begins: Michael's words -->
- Update CLAUDE.md's C2 log archiving rule to say decisions in force live in that file, and that each future decision is added there when I make it. Also check that the CLAUDE.md wording on reading the key file matches practice (a Node reader; names only, never values).
<!-- copy ends -->

<!-- copy begins: Michael's words -->
Leave guard-tests-2026-12-09 as it is.
<!-- copy ends -->

### 184. 2026-12-14 before 6:30 PM CT, archive 24: "Michael's decision on the documentation hygiene piece (Monday 2026-12-14, received before 6:30 PM CT by `date`), saved verbatim"

Builder's note (not Michael's words): Addition 1 (every line presented as his words is his words; anything of the builder's is labelled as the builder's) stands for this file; the rest (up to 3 more group 2 rounds on the fixes branch, the number audit, the list of smaller open questions, documentation only, the stop steps, Tuesday's waits left for the morning session) is that night's plan.

<!-- copy begins: Michael's words -->
> Yes: run up to 3 more group 2 rounds on docs-r3-fixes-2026-12-14, stopping at a pass, then merge it into main and push. Two additions before the first round:
> 1. Every line presented as my words must be my words. Anything of yours (questions, summaries, notes) is labelled as yours.
> 2. Cross-check every number and limit in the decisions file against my later decisions and the current code, not only the three found. List any you correct.
> Then send me the smaller open questions about my older decisions as one short list, each with your recommendation, so I can decide them. Documentation only; no worker change, no deploy. When done: log, handoff, push, disk hygiene, stop every process, then "safe to restart". Tuesday's waits stay for the morning session.
<!-- copy ends -->

### 185. 2026-11-09, archive 24: "Michael's request of 2026-11-09 (the mid-day cycle), saved only in `builds/c2-proposal-2026-11-09.md`, copied word for word (Monday 2026-12-14, night, by his answer 3)"

Builder's note (not Michael's words): The mid-day cycle as he asked for it on 2026-11-09: trade from the open until the mid-day pause, block entries and run the mid-day close-out until flat, deploys in market hours only while flat and paused, resume after a deploy under the same day's approved limits with the loss stop counting from the open, his command to resume or keep paused, and stay paused if nothing is deployed by 1:30 PM. In force as built; his later answers refine it (entry 16: go and hold, a plain restart stays paused, automatic resume after a deploy unless hold). Copied into the live log on 2026-12-14 (night) from the proposal file, by his answer 3 of that night (entry 187). Refined later (not replaced): a deploy by this route also needs his written yes in market hours ("Michael's decisions of 2026-11-13 (about 12:50 AM, on the stopped night release), saved verbatim" item 5; CLAUDE.md).

<!-- copy begins: Michael's words -->
> Trade from the open until 10:30 AM Central. At 10:30, block entries and run a mid-day close-out (the 2:55 close-out code, not flatten) until flat. Deploys are allowed during market hours only while the account is flat and entries are paused; this replaces the no-deploy-during-market-hours rule for that state only. After a deploy, resume trading under the same day's approved limits, with the loss stop still counting from the open. A command for me to resume or keep paused. If nothing is deployed by 1:30 PM, stay paused unless I resume.
<!-- copy ends -->

### 186. 2026-11-11 about 10:15 PM, archive 24: "Michael's answers of 2026-11-11 (about 10:15 PM Central), saved only in `builds/c2-proposal-2026-11-12.md`, copied word for word (Monday 2026-12-14, night, by his answer 3)"

Builder's note (not Michael's words): Answers 1 (A4: a remainder ends at its fresh stop or the next close-out), 2 (A5, the fast sale for lost exits), 3 (A3 set aside unless the fallback's measured times disappoint), 5 (on a normal morning the cheap-symbol screen runs when load afternoon is sent), 6 (reply and ask him to send again), 7 (the pass-rule wording of part D: the stack's own part fails past 5 seconds of any wait the design does not list) and 8 (step 3 stays on hold) are in force, as entry 27 records them; answer 4 (the split) and the closing lines' rounds, deploy and the line saying whether load afternoon is on were for that night; "Never print any token or key" is also a standing rule in CLAUDE.md. Copied into the live log on 2026-12-14 (night) from the proposal file, by his answer 3 of that night (entry 187). Superseded in part (listed under "Superseded in part"): as in entry 27, build-c2-log-archive-1.md, "Michael's approval of the exit pair (2026-11-21, Saturday afternoon), saved verbatim" item 1 ((a) the original take-profit price, when exit pairs are on); "Michael's change to the remainder rechecks (2026-11-13, evening), saved verbatim": answer 1's remainder (A4), in part

<!-- copy begins: Michael's words -->
> 1. Approved: the fallback (A4). A remainder ends at its fresh stop or the next close-out (option a).
> 2. Approved: the fast sale for lost exits (A5), in this release.
> 3. Option 1 (A3): set aside; revisit only if the fallback's measured times disappoint.
> 4. The split: pre-approved. I expect the afternoon load window to pass within 3 rounds; if the last round fails on part C alone, deploy A and A5 with C off.
> 5. Confirmed: on a normal morning the cheap-symbol screen runs when load afternoon is sent.
> 6. Reply and ask me to send again.
> 7. Approved: the new pass-rule wording in part D. The stack's own part fails past 5 seconds of any wait the design does not list.
> 8. Agreed: step 3 stays on hold.
>
> Group 1 and group 2, up to 3 rounds each, using all the time until 7:30 AM. Deploy only if group 1 passes. Post the "live" line saying whether load afternoon is on. Never print any token or key.
<!-- copy ends -->

### 187. 2026-12-14 before 8:27 PM CT, archive 24: "Michael's answers to the open questions, the shadow watch build and the disk report (Monday 2026-12-14, received before 8:27 PM CT by `date`), saved verbatim"

Builder's note (not Michael's words): Items 2 to 5 and 7 to 9 are in force: a remainder's fresh stop counts as a safety step in future reviews; his words saved only in proposal files are recorded in the C2 log and here (entries 185 and 186); the Spent list keeps its grouping; entry 48's overnight priority stays a standing rule; the code's 35 kept for P1 (entry 36), the capped 0.05 margin (entries 124 and 125) and R1's extra 2 per move (entry 147) are accepted as the code has them, while the shadow watch's opening price stays open until he decides (entry 166); the 3 s sale measurement is dropped (entry 12); CLAUDE.md's two builder's readings (the retry rule's maximum rate; the spare time before the deadline never goes to review rounds after a pass) are confirmed, and the build and review deadline is 8:00 AM CT in the docs. The build line's standing part: the shadow watch records both opening prices for every watched name, and whether the other would change each name's qualification, and the reviews report the difference daily. Item 1 closed as spent the builder's open question in archive 1's "Release of 2026-11-12 (built 2026-11-11, night)" (entry 27): "Asked Michael at about 11:25 PM: if part A fails its last group 1 round, deploy part C alone on v18, or nothing?" The rest (the minor notes, the build's review and deploy, the disk report and the stop steps) is that night's plan. Superseded in part (listed under "Superseded in part"): item 6 (keep watching by entry id in force), given on the builder's wrong framing, was corrected by him later that night (entry 190): the watch-by-entry-id change stays dropped, as entry 73 ruled.

<!-- copy begins: Michael's words -->
2. A remainder's fresh stop counts as a safety step in future reviews.
3. Answers saved only in proposal files are recorded in the C2 log and in the decisions file too.
4. The Spent list: keep your grouping.
5. Entry 48's overnight priority stays a standing rule.
6. Keep the "watch by entry id" part in force.
7. Accepted as the code has them: 35 kept for P1, the capped 0.05 margin, R1's extra 2 per move. The shadow watch's opening price stays open until I decide (see the build below).
8. Drop the 3 s sale measurement.
9. Your two CLAUDE.md readings: confirmed. Change the build and review deadline in the docs from 7:30 AM to 8:00 AM CT, matching the off-hours checker.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
Build, records only, group 2 (up to 3 rounds, stopping at a pass): the shadow watch stores both opening prices for every watched name, the IEX day bar's open and the first trade at or after 8:30, and records whether using the other one would have changed each name's qualification. The reviews report the difference daily. Deploy through the off-hours checker from a clean copy, rollback branch for v71 first, before 8:00 AM CT.
<!-- copy ends -->

### 189. 2026-11-11 night, archive 24: "Michael's request of 2026-11-11 (night), saved only at the head of `builds/c2-proposal-2026-11-12.md`, copied word for word (Monday 2026-12-14, night, by his answer 3)"

Builder's note (not Michael's words): Item 2d (the pass rule judges the stack's own steps; the review reports total time without a stop, Alpaca's waits included, as a separate line, per position and the day's worst) is in force; both review briefs quote it, and his answer 7 of that night (entry 186) set the stack's own part's limit at 5 seconds. Items 2a to 2c (the proposal on positions without a stop, the blocked-sales question, the afternoon window's fix in that release) and the opening line's rounds, 7:30 AM deploy and load-day morning were for that night, answered by entry 186. Copied into the live log on 2026-12-14 (night) by his answer 3 (entry 187); found by that night's group 2 round 1.

<!-- copy begins: Michael's words -->
> 2. Proposal, then build after my approval (group 1, up to two rounds; deploy before 7:30 AM only if it passes; load-day morning goes ahead either way):
>    a. Positions without a stop. Using this week's 13+ cases and the five from this morning, confirm the cause (the take-profit and stop sitting together at Alpaca, so a partial fill or a cancel race cancels the stop). Propose entries that carry only the stop at Alpaca, with the stack selling at the take-profit price from live prices. Fallback: after a partial take-profit, cancel it and place a fresh stop on the remainder at once. Show the expected time without a stop for each.
>    b. Blocked sales: using PCG at 2:55, say whether the held step 3 (selling against Alpaca's free count) would have helped, and propose it if so.
>    c. The afternoon load window: the round 3 fix, included in this release.
>    d. Waits inside Alpaca: the pass rule judges our own steps; the review reports total time without a stop (Alpaca's waits included) as a separate line, per position and the day's worst.
<!-- copy ends -->

### 190. 2026-12-14 night, archive 24: "New session: Michael's instructions (Monday 2026-12-14, night), saved verbatim"

Builder's note (not Michael's words): Item 1's quoted answer is in force. It corrects his answer 6 of that night (entry 187, item 6): the watch-by-entry-id change stays dropped, as entry 73 (2026-11-24, about 6:45 PM) ruled, and nothing is built for it. So his answers of 2026-11-24 (evening), which answer 6 had listed in force as entry 188, are back under "Superseded", and the number 188 is retired. Item 3, as the builder reads it, holds two lines in force until their condition is met: the smaller non-blocking review notes wait for a later commit, and about 75 GB free is fine until he moves the strategy data (the disk hygiene rule's own thresholds are unchanged). The rest (item 2's tests and their reviews, Tuesday's waits, the stop steps and the folder rule for subagents, already standing) is that night's plan.

<!-- copy begins: Michael's words -->
1. Correct my answer 6 (save word for word in the C2 log and fix the decisions-in-force file): "Answer 6: the watch-by-entry-id change stays dropped, as I ruled on 2026-11-24. Nothing is built for it." Group 2, up to 3 rounds, stopping at a pass.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
3. Leave the smaller non-blocking review notes for a later commit. Disk: about 75 GB is fine until I move the strategy data.
<!-- copy ends -->

### 191. 2026-12-15 morning, archive 24: "New session: Michael's instructions (Tuesday 2026-12-15, morning), saved verbatim"

Builder's note (not Michael's words): Item 2's two answers are in force. Question 1: every held share must stay watched and protected (a standing requirement); the Open Issues item of 2026-11-24 ("once a newer entry opens on a symbol, an older remainder's unprotected shares stop being watched") is closed only if the builder shows from the code, with a test, that a new entry cannot open on a stock while an older leftover of it is held; if it can, the builder reports how the leftover's shares are protected then and changes nothing without asking him. Question 2: the opening-price choice (entry 187, item 7) stays open until he has 3 to 5 trading days of both prices, counted from 2026-12-15, and each day's reviews report how often the choice would have changed a name's qualification. The rest (the waits, the question 1 test's review, the split if due, the day's reviews, no deploys in market hours, the push and the folder rule for subagents, already standing) is that morning's plan.

<!-- copy begins: Michael's words -->
- Question 1: "Every held share must stay watched and protected. Close the 2026-11-24 question only if you show from the code, with a test, that a new entry can't open on a stock while an older leftover of it is held. If it can, report how the leftover's shares are protected then, and change nothing without asking me."
- Question 2: "The opening-price choice stays open until I have 3 to 5 trading days of both prices, starting today. The reviews report, each day, how often the choice would have changed a name's qualification."
<!-- copy ends -->

### 192. 2026-12-15 about 7:01 AM CT, archive 24: "Michael's answer on the open route (Tuesday 2026-12-15, received about 7:01 AM CT by `date`), saved verbatim"

Builder's note (not Michael's words): In force: the order sync closes a record as "position gone" only when its positions read started at least 10 seconds after the entry's fill. The rest (the group 1 rounds, no deploy in market hours, the deploy after the close through the off-hours checker, the v72 rollback branch first) is that day's plan under standing rules.

<!-- copy begins: Michael's words -->
Build the narrowing: close a record as "position gone" only when the positions read started at least 10 seconds after the fill. Group 1, up to 3 rounds, stopping at a pass. No deploy during market hours; deploy after the close through the off-hours checker, rollback branch for v72 first.
<!-- copy ends -->

### 193. 2026-12-15 about 9:22 AM CT, archive 25: "Michael's instruction on the missing fill time (Tuesday 2026-12-15, received about 9:22 AM CT by `date`), saved verbatim"

Builder's note (not Michael's words): The check was one-time and is done: all 33 partly filled, cancelled capped entries from 2026-12-09 to the morning of 2026-12-15 carry `filled_at` (archive 25, "The missing fill time: every partly filled, cancelled capped entry since 2026-12-09 carries `filled_at`; the question is closed"). What stays in force is its outcome: the 60 s fallback in `goneForGood` is recorded as not reachable in practice, and the question is closed; it is a measurement over those cases, not a guarantee. His rule "If any don't, list them and tell me before changing anything" would apply again should a later case without `filled_at` be seen.

<!-- copy begins: Michael's words -->
On "when Alpaca gives no fill time": don't wait for a new case. Read only, from Alpaca's records: take every partly filled, cancelled capped entry since 2026-12-09 (the piece d cases) and report whether each carries a fill time (filled_at). If all do, record the fallback as not reachable in practice and close the question. If any don't, list them and tell me before changing anything. Do it before the 10:30 review fires, or after it if time is short.
<!-- copy ends -->

### 194. 2026-12-15 about 10:36 AM CT, archive 25: "Michael's paging fix decision (Tuesday 2026-12-15, received about 10:36 AM CT by `date`), saved verbatim"

Builder's note (not Michael's words): In force: every reader of Alpaca's order list pages until a page comes back empty (never stopping because a page is under 500), through one shared helper; every such loop has a page limit and a backoff (and a time limit). The builds (part 1, group 2; part 2, group 1), today's one-time recompute in the end-of-day review, and the deploy after the close are that day's plan. Replaced in part (entry 219, 2026-12-21 night): the worker's readers of open orders (item 2 of his message) stay as they are on `main`; the shared helper stays in use where it is built.

<!-- copy begins: Michael's words -->
Paging fix (my decision, save word for word): "Every reader of Alpaca's order list keeps paging until a page comes back empty, never stopping because a page is under 500. One shared helper, used everywhere."
1. Now, for today's reviews (group 2, up to 3 rounds, stopping at a pass): give the review analysts that helper as a kept script, and update both review briefs to use it for every Alpaca order count. In today's end-of-day review, recompute the last few days' Alpaca order counts with it and say whether any earlier review figure was cut.
2. Build the same fix into the worker's readers: the order sync, the close-out, sell path and missing-exit reads, and the daily summary (group 1, up to 3 rounds, stopping at a pass). Every loop keeps a limit and a backoff (for example at most 50 pages and a time limit). Deploy after the close with the narrowing, through the off-hours checker, rollback branch for v72 first.
3. The trial tools: same helper or a note that they're single-page tools for off-hours only.
No deploy during market hours.
<!-- copy ends -->

### 195. 2026-12-15 about 11:00 to 11:23 AM CT, archive 25: "Michael's answers on the paging fix (Tuesday 2026-12-15, about 11:00 to 11:23 AM CT, in the session), saved verbatim"

Builder's note (not Michael's words): In force: (1) a trailing-stop raise is counted as 4 requests (its open-orders read gets a second page), and the trail's own budget is 48 requests a minute (12 in 5 s), keeping 12 raises a minute; the 100-remaining floor for raises is unchanged; (2) the end of Alpaca's order list is a page that brings no order not already read (an empty page too), his reading of entry 194's "until a page comes back empty"; (3) the trial tools read the order list through the shared helper, like every other reader (entry 194, part 3). The question tool's wording of each option is quoted after each answer. Replaced in part (entry 219, 2026-12-21 night): answer 1, a raise counted as 4 requests and the trail's budget of 48 (part of the shelved build; `main` keeps 3 and 36).

<!-- copy begins: Michael's words -->
Q: Paging fix, the trailing-stop raise: each raise reads Alpaca's open orders in one page and is budgeted as exactly 3 requests (open orders, positions, the replace), within the trail's own 36 requests a minute (12 raises a minute). Under your rule, one page can never show the list's end, so the raise needs a second page: 4 requests per raise. How should the raise be counted?
A: 4 requests, raise to 48 ("A raise is counted as 4 and the trail's own budget goes from 36 to 48 a minute (12 in 5 s), keeping 12 raises a minute. More of Alpaca's shared 200 a minute can go to raises; the 100-remaining floor for raises is unchanged.")

Q: Alpaca never sends a literally empty page: asked for orders after the last order's time, it sends that last order again. So the helper ends at 'a page that brings no order not already read' (an empty page ends it too). Is that your 'until a page comes back empty'?
A: Yes, that counts ("A page with nothing new is the end. Measured: paged this way, nested reads missed no order on a 6,083-entry load hour and on three normal days (only 'replaced' leg history is not shown, by Alpaca's design).")

Q: Paging fix part 3 (the trial tools): the review found that neither trial tool is off-hours only. The exit pair trials and the trailing-stop trials both run during market hours, at the mid-day pause, flat, with your own stop on. So 'a note that they're single-page tools for off-hours only' would be untrue. Which do you want?
A: Use the helper ("Both trial tools read Alpaca's order list through the shared helper, paging until a page brings nothing new, like every other reader. Their tests are updated; no note needed.")
<!-- copy ends -->

### 196. 2026-12-15 about 11:50 AM CT, archive 25: "Michael's answer on the trial tools (Tuesday 2026-12-15, about 11:50 AM CT, in the session), saved verbatim"

Builder's note (not Michael's words): In force: part 3 of the paging fix (entry 195's "Use the helper") is built as a piece of its own after tonight's deploy (the trial tools' pacing re-tuned, a look defined, a group 2 review); until then both trial tools stay as on `main`. The question's words off hours were the builder's error (the trial tools run at the mid-day pause, flat, with Michael's own stop on), reported to him; this entry stands unless he changes it.

<!-- copy begins: Michael's words -->
Q: Paging fix, part 3 (the trial tools): you chose "Use the helper". I built it, and 9 of the trial tools' tests failed. 1 is a test stub. 2 show that a look now reads 2 or more pages moments apart and keeps the later copy, which changes what the tools measure (how fast Alpaca's list shows a change). 6 are their own pacing and time limits. Fixing it properly means re-designing their pacing and what a 'look' means, then a review. The trial tools run only from the Mac, off hours, and are not deployed. What should I do?
A: Own piece, later ("Leave both trial tools exactly as on main today; build the helper into them as a piece of its own after tonight's deploy (re-tuned pacing, a 'look' defined, group 2 review). Group 2 round 2 judges parts 1 only.")
<!-- copy ends -->

### 197. 2026-12-15 about 12:00 PM CT, archive 25: "Michael's answers on the trial tools correction and the deploy checkers (Tuesday 2026-12-15, about 12:00 PM CT, in the session), saved verbatim"

Builder's note (not Michael's words): In force: entry 196 stands after the builder's correction, and nobody runs the trial tools until their own piece passes; tonight's deploy uses both deploy checkers as they are, and after it both move onto the shared helper as a small group 1 piece.

<!-- copy begins: Michael's words -->
Q: Correction to my last question: I wrote that the trial tools run 'only from the Mac, off hours'. That was wrong. Both run during market hours at the mid-day pause, flat, with your own stop on (they do run only from the Mac and are not deployed). Until the helper is built into them, they read open orders in one page, and I will not run them. Does your answer 'Own piece, later' stand?
A: Stands ("Trial tools stay as on main; nobody runs them until their own piece (helper, re-tuned pacing, a defined look, group 2 review) passes, after tonight's deploy.")

Q: The deploy checkers (offhours-deploy.mjs and midday-deploy.mjs) each read Alpaca's open orders in one page and refuse a deploy if any is there. A cut page still holds at least one order, so neither can wrongly say 'none'; only the count it prints could be low. Your rule says 'one shared helper, used everywhere', but neither part 2 nor part 3 names them. What do you want?
A: Helper, after tonight ("Tonight's deploy uses the checkers as they are (safe: they can't miss 'not flat'). Then move both onto the helper as a small group 1 piece, since they gate deploys.")
<!-- copy ends -->

### 198. 2026-12-15 about 12:40 to 12:55 PM CT, archive 25: "Michael's answers on part 2's reservations and tonight's deploy (Tuesday 2026-12-15, about 12:40 to 12:55 PM CT, in the session), saved verbatim"

Builder's note (not Michael's words): In force: in part 2 of the paging fix, each fixed request reservation of a try grows by one request for each open-orders read in it, measured in the tests by what the try really sends, the per-minute limits unchanged; tonight the narrowing is deployed alone after the close, and part 2 is deployed before 8:00 AM only if it passes group 1, otherwise another evening (spent once deployed). Replaced in part (entry 219, 2026-12-21 night): the growth of the reservations with part 2 (not built).

<!-- copy begins: Michael's words -->
Q: Paging fix part 2: three money-touching steps reserve a fixed number of Alpaca requests before they start: the timed-out stop's check (2), its sale try (13) and a stuck entry's retry (10). Each includes single-page reads of open orders that now need at least one more page. A timed-out stop's try lets its own retries go only while its reservation has room, so if the extra pages use that room, a protective sale's retry could be refused. How should the reservations change?
A: Raise by the extra pages ("Each fixed reservation grows by one request for each open-orders read in it (counted in the tests by the requests a try really sends; for example the check 2 to 3). The budget's per-minute limits stay as they are; only what each try sets aside grows.")

Q: Paging fix part 2 (the worker's readers) is bigger than expected. I made the tests' fake brokers page like the real client, and 70 tests now differ. Many are measured timings on money paths: with Alpaca's remaining requests nearly used up, one protective sale finished 18 s later (60.05 s vs 42.05 s); a 5-position flatten kept 7 requests of headroom where the test requires 10. Each has to be examined, and several reservations resized (I will bring you the measured sizes). It will not be ready by the close. Tonight's deploy?
A: Narrowing alone tonight ("After the close, deploy only the narrowing (group 1 PASS this morning) through the off-hours checker, rollback branch for v72 first. Part 2 continues tonight; deployed before 8:00 AM only if it passes group 1, otherwise another evening.")
<!-- copy ends -->

### 199. 2026-12-15 about 1:00 PM CT, archive 25: "Michael's stop of the paging work (Tuesday 2026-12-15, received about 1:00 PM CT by `date` 13:01), saved verbatim"

Builder's note (not Michael's words): In force: the paging work stopped at a clean point on 2026-12-15; for part 2, the options (the symbol-filtered reads for the protective steps among them) and the measured sizes go to Michael before anything is built. One-time and spent once done: the work-in-progress branch, the state entry, the handoff and PROJECT_STATE.md, the two reviews sent; no paging questions until after the close of 2026-12-15.

<!-- copy begins: Michael's words -->
Stop the paging work at the next clean point, and write it up so tonight's session can pick it up with no ambiguity:

1. Commit the part 2 work in progress to its own branch and push it (fetch first). It's unreviewed and not merged; say so in the commit message.

2. In the C2 log, one entry for the paging fix's state:
- my decisions so far, word for word: the shared helper and the end-of-list rule ("a page with nothing new ends it"); a raise counts as 4 requests and the trail budget goes from 36 to 48 a minute; trial tools stay as they are, unrun, until their own later piece; deploy checkers move onto the helper after tonight (group 1); reservations grow by the pages each try really sends; the narrowing deploys alone after today's close;
- what's done (part 1, the review helper and briefs, with its review state);
- what's left in part 2: the 70 differing tests, the reservation sizes still to measure, the 18 s slower protective sale (60.05 s against 42.05 s) and the flatten's headroom (7 against the 10 required);
- the open idea for tonight: protective steps reading open orders filtered to their own symbol, so they stay one page, while the sync and summary page fully. Options and measured sizes come to me tonight before anything is built.

3. Update the handoff and PROJECT_STATE.md with the same, plus: the narrowing deploys after the close (rollback branch for v72 first), then the end-of-day review.

4. Send me the 10:30 and 12:30 reviews now. No more paging questions until after the close.
<!-- copy ends -->

### 200. 2026-12-15 about 3:35 PM CT, archive 25: "Michael's answers on part 2's options (Tuesday 2026-12-15, about 3:35 PM CT, in the session), saved verbatim"

Builder's note (not Michael's words): In force: his end rule (entries 194 and 195) stays for every reader of the order list; in part 2, a sale is to read open orders less often, by a design brought to him with its measurements before anything is built, and part 2 is not deployed on the morning of 2026-12-16; the loss stop's re-sell reservation is raised from 15 to 17 within part 2 and its review; for the close-out retry the builder finds the cause of the extra requests and brings him a size, building nothing (the question's 49 is not what the code has: CLOSEOUT_RETRY_MOST in midday.ts is 60, the most a retry reserves; it reserves the last try's cost up to that). Replaced in part (entry 204, decision 2, 2026-12-15 evening): the re-sell's 17 becomes the final build's measured real maximum, as do the close-out retry's and the stuck retry's reservations. Replaced in part (entry 219, 2026-12-21 night): the fewer-reads design (option B, built on `paging-worker-2026-12-15` (`bcf6c9d`), never reviewed or merged) and the re-sell's larger reservation (not built).

<!-- copy begins: Michael's words -->
Q: Paging fix part 2: on the branch, every read of Alpaca's open orders costs 2 requests (the page, then your 'nothing new' end page). In simulated flattens that leaves fewer than your 10 spare requests in 20 of 72 runs up to 20 positions, and brings 235 rate-limit answers (today's code: none). Your symbol-filter idea doesn't help: a filtered read still costs 2. Which way for the open-order reads that protect positions (sales, stop checks)?
A: Fewer reads per sale (Your end rule stays. I design a change so a sale reads open orders less often (one step made 360 of 398 reads in a flatten run), and bring you the design and its measurements before building. Touches money. Part 2 is not deployed tomorrow morning.)

Q: The loss stop's re-sell reserves 15 requests but sends up to 17 in the tests (16 of 239 tries go over). This is already true of today's live code, not new. A reservation never blocks a request; going over only makes the budget think more room is left than there is. What should happen?
A: Raise it to 17 (Set the reservation to the measured most, as part of part 2's review.)

Q: The close-out retry reserves 49 requests (CLOSEOUT_RETRY_MOST) but sends up to 70 in the tests (2 of 35 tries go over). This is also already true of today's live code. What should happen?
A: Find the cause first (I find what the extra requests are and bring you a size, building nothing.)
<!-- copy ends -->

### 201. 2026-12-15 about 3:41 PM CT, archive 25: "Michael's note on the re-sell question (Tuesday 2026-12-15, about 3:41 PM CT, in the session), saved verbatim"

Builder's note (not Michael's words): In force: with entry 200's raise of the loss stop's re-sell reservation to 17, the builder finds the cause of its 2 extra requests and records it in the C2 log when found. Replaced in part (entry 219, 2026-12-21 night): the cause of the re-sell's 2 extra requests (it goes with part 2 to the backlog).

<!-- copy begins: Michael's words -->
for the re-sell question, record the cause of the 2 extra requests when you find it
<!-- copy ends -->

### 202. 2026-12-15 evening about 4:10 PM CT, archive 25: "Michael's decisions of 2026-12-15 evening (Tuesday, received about 4:10 PM CT by `date` 16:13), saved verbatim"

Builder's note (not Michael's words): In force: (1) the close-out's move phase takes a fresh read when its read passes 4 s and keeps moving the remaining positions, by a design proposal to him first, then group 1; (2) option Q (the exit pair started from Alpaca's live update for a partly filled capped entry) leaves the backlog, a design proposal this week, then group 1; (3) one trading day this week runs the close-out at 2:30 (CLOSEOUT_MINUTES_BEFORE_CLOSE 30, a deploy-time setting) as a trial against the 2:45 days, the 2:45 ruling of 2026-11-24 otherwise unchanged; the reuse-fresh-reads option (L1) stays in the backlog; (4) the shadow watch's pause windows are watched two more days, and get their own smaller up and down values if the conservative preset stays near zero at the pauses; (5) BSP no action; the one-time recount paragraph is removed from the daily brief (group 2); the worker_stopping row is stored and the overnight stall row is written at the open too (group 2). Replaced in part (entry 204, 2026-12-15 evening): item 1 is not built (decision 4, backlog until before live sizes); item 3's day is Wednesday 2026-12-16 (decision 1).

<!-- copy begins: Michael's words -->
1. Close-out view age: when the move phase's read ages past 4 s, take a fresh read and continue moving the remaining positions instead of stopping. Design proposal first, then group 1.
2. Option Q leaves the backlog: design proposal this week, then group 1.
3. Run the 2:30 close-out for one trading day this week as a trial (deploy-time setting), compared against the 2:45 days. Keep the reuse-fresh-reads option (L1) in the backlog.
4. Shadow watch pause windows: watch two more days; if conservative stays near zero at the pauses, they get their own smaller up and down values.
5. BSP: no action. Remove the one-time recount paragraph from the daily brief (group 2). Build the two records-only items: store the worker_stopping row, and write the overnight stall row at the open too (group 2).
<!-- copy ends -->

### 203. 2026-12-15 evening about 4:20 PM CT, archive 26: "New session: Michael's instructions (Tuesday 2026-12-15, evening; received about 4:20 PM CT by `date` 16:20), saved verbatim"

Builder's note (not Michael's words): In force until carried out: each design proposal of item 2 (the close-out view age, option Q, paging part 2's fewer reads per sale and the close-out retry's cause, with measured sizes) comes to him read only, with options, costs, a test plan and every guess marked, before any code; the 2:30 close-out trial is planned for one trading day this week and not deployed on the night of 2026-12-15. The rest (the group 2 builds and their deploy, Wednesday's waits and reviews, no deploys in market hours, the stop steps and the folder rule for subagents, already standing) is that night's plan. Replaced in part (entry 204, decision 4, 2026-12-15 evening): item 2a's change is not built; the proposals of items 2 and 3 were delivered that night.

<!-- copy begins: Michael's words -->
2. Design proposals, read only, no code (each comes to me with options, costs, test plan and every guess marked):
a. Close-out view age: when the move phase's read ages past 4 s, take a fresh read and continue moving the remaining positions instead of stopping. Use today's 10:30 (5 held) and 12:30 (0 held) as the cases.
b. Option Q: start the exit pair (and the lost-exit sale) from Alpaca's live cancel update instead of waiting for the order sync. Use RXO, DNTH, ORA-4, SLS-7 and HIMS as the cases, and say how it avoids deciding the same entry twice.
c. Paging part 2: the "fewer reads per sale" design for open-order reads on the protective paths, and the cause of the close-out retry's extra requests (49 reserved, up to 70 sent). Measured sizes for each reservation.

3. The 2:30 close-out trial: plan it for one trading day this week (I suggest Thursday 2026-12-17). Say exactly what changes (the close-out time, the last-entry time if it moves, the reviews' comparison against the 2:45 days), how it's switched on the evening before and back the evening after, and the review group. Don't deploy it tonight.
<!-- copy ends -->

### 204. 2026-12-15 evening about 6:05 PM CT, archive 27: "New session: Michael's instructions and decisions (Tuesday 2026-12-15, evening; received about 6:05 PM CT by `date` 18:06), saved verbatim"

Builder's note (not Michael's words): In force: (1) the 2:30 close-out trial runs on Wednesday 2026-12-16 (trial commit T, v74 plus the one fly.toml line, on its own branch, never merged into main; group 1; deployed before 8:00 AM CT or Wednesday runs at 2:45), and the switch-back on Wednesday evening is main with whatever has passed, close-out back at 15, checked in the worker_started row, with the guard against a second 2:30 day; (2) paging part 2 is option B (A1 plus skipping, in whole-account sales, the look before the plain half second), replacing for that look his 2026-11-24 "close-outs unchanged" (entry 73 item 2), skipped looks recorded as "open list not read", every reservation (the re-sell, the close-out retry, the stuck retry) set to the final build's measured real maximum, replacing entry 200's "Raise it to 17"; group 1, not deployed on the night of 2026-12-15; (3) option Q is Q1 (one-entry try from the live cancel update with one lookup, in the one-action-per-entry claim, with a re-check before the order sync acts), the one-owner design changed, built as piece 1 (the exit pair) then piece 2 (the lost-exit sale, which brings the 2026-12-11 backlog item in for this trigger), each group 1, not deployed that night; (4) the close-out view age change is not built (backlog, to revisit before live sizes), replacing entry 202 item 1 and entry 203 item 2a. The rest (the order of the night, Wednesday's waits, no deploys in market hours, the stop steps, the folder rule) is that night's plan. Replaced in part (entry 205, 2026-12-15 about 7:12 PM): instruction 2's group 1 review of paging B tonight is paused; paging B resumes only after he answers the reservation and overdraft design and the wake-limit proposal, and Q is done. Replaced in part (entry 206, 2026-12-15 about 7:51 PM): the trial commit for Wednesday is main with option Q plus the one fly.toml line, not v74 plus the line. Replaced in part (entry 219, 2026-12-21 night): instruction 2, paging part 2 as option B (built on `paging-worker-2026-12-15` (`bcf6c9d`), never reviewed or merged), and its reservations (not built).

<!-- copy begins: Michael's words -->
"1. The 2:30 close-out trial runs tomorrow, Wednesday 2026-12-16, not Thursday.
2. Paging part 2: option B (A1 plus skipping, in whole-account sales, the look before the plain half second whose answer is never acted on). This changes close-outs, replacing my 2026-11-24 'close-outs unchanged' for that look; the look record marks skipped looks honestly as 'open list not read'. Reservations are set to the final build's measured real maximums.
3. Option Q: Q1, Alpaca's live cancel update starts a one-entry try with one lookup, using the one-action-per-entry claim plus a re-check before the order sync acts. I accept the change to the one-owner design. The lost-exit sale is included, as a second piece after the exit-pair piece.
4. Skip the close-out view age change; it goes to the backlog, to revisit before live sizes."
<!-- copy ends -->

<!-- copy begins: Michael's words -->
1. The 2:30 trial, per builds/c2-proposal-closeout-230-trial-2026-12-17.md, moved to Wednesday:
- trial commit T = v74 plus the one fly.toml line (close-out 30 minutes before the close; last entry stays 2:00 PM), on its own branch, never merged into main;
- group 1, up to 3 rounds, stopping at a pass;
- rollback branch for v74 confirmed first, push T by name, deploy from a clean clone of T through the off-hours checker after a full suite, before 8:00 AM CT;
- check the worker_started row shows closeoutMinutesBeforeClose 30, and tell me.
If it can't be deployed by 8:00 AM, Wednesday runs at 2:45 and say so.

2. Paging part 2, option B, on the paging branch: group 1, up to 3 rounds, stopping at a pass. Measure and set the reservations (the re-sell, the close-out retry, the stuck retry) to the real maximums. Not deployed tonight.

3. Option Q, piece 1 (the exit pair from the live cancel update), then piece 2 (the lost-exit sale), each group 1, up to 3 rounds, stopping at a pass. Not deployed tonight.

Wednesday evening, after the 3:05 PM summary: the switch-back deploy is main with whatever has passed (paging B, Q), with the close-out back at 15 minutes; check the worker_started row shows 15. Plan it in the handoff with the guard against a second 2:30 day.
<!-- copy ends -->

### 205. 2026-12-15 about 7:12 PM CT, archive 27: "Michael's answers on paging B and his reprioritisation (Tuesday 2026-12-15, answers received about 7:12 PM CT by `date` 19:12, the message just after), saved verbatim"

Builder's note (not Michael's words): In force: option Q comes first (pieces 1 and 2, group 1, for Wednesday evening's switch-back if they pass); the 2:30 trial deploy before 8:00 AM stays first priority (carried out at 6:18 PM, v75); paging part 2 pauses after the builder writes, as documents only to him, a design for the reservations (the re-sell, the stuck retry, the close-out retry) with the stuck retries' overdraft as part of it, and a proposal on whether the wake limits are still needed; paging B resumes only after he answers them and Q is done; when it resumes, the re-cancel guard (read the open list while a re-cancel is armed) is built with a test pinning the re-cancel at about 2.8 s as before. Replaced in part (entry 219, 2026-12-21 night): paging B's resumption and its re-cancel guard (not built).

<!-- copy begins: the builder's record (not Michael's words) -->
A: Design first (Recommended)
<!-- copy ends -->

<!-- copy begins: the builder's record (not Michael's words) -->
A: Part of the design (Recommended)
<!-- copy ends -->

<!-- copy begins: the builder's record (not Michael's words) -->
A: Add the guard, with a test pinning the re-cancel at about 2.8 s as before.
<!-- copy ends -->

<!-- copy begins: the builder's record (not Michael's words) -->
A: Review wake limits
<!-- copy ends -->

<!-- copy begins: Michael's words -->
Reprioritise: option Q comes first. Build and review Q piece 1, then piece 2, tonight (group 1, up to 3 rounds each, stopping at a pass), for Wednesday evening's switch-back deploy if they pass. Paging part 2 pauses after you write the reservation and overdraft design and the wake-limit proposal (documents only, to me). Paging B resumes only after I answer them and Q is done. The 2:30 trial deploy before 8:00 AM stays first priority.
<!-- copy ends -->

### 206. 2026-12-15 about 7:51 PM CT, archive 27: "Michael's change of plan: test option Q on the trial day too (Tuesday 2026-12-15, received about 7:51 PM CT by `date` 19:51), saved verbatim"

Builder's note (not Michael's words): In force: Wednesday 2026-12-16's trial runs main with option Q plus the 2:30 close-out (a new trial commit on the trial branch, never merged into main, group 1, deployed before 8:00 AM CT replacing v75, the worker_started row showing 30); the rollback stays rollback-v74; the switch-back on Wednesday evening is unchanged (main at 15, confirmed); Wednesday's reviews report option Q's cases (each try from the live cancel update, its time without a stop, any case left to the order sync) separately from the 2:30 comparison. Replaced in part (entry 207, 2026-12-16 evening): the rollback target rollback-v74 (the order now is in entry 207's note).

<!-- copy begins: Michael's words -->
Change of plan: test option Q tomorrow too. Build a new trial commit = main (87468df, with Q) plus the one fly.toml line (close-out 30 minutes before the close), on the trial branch, never merged into main. Group 1 checks the trial commit (up to 3 rounds, stopping at a pass), full suite alone first, then deploy through the off-hours checker from a clean clone before 8:00 AM CT, replacing v75. Confirm the worker_started row shows closeoutMinutesBeforeClose 30. Rollback stays rollback-v74. Wednesday evening's switch-back is unchanged: deploy main with the close-out at 15 and confirm 15. Update the handoff, push, and send "safe to restart". Tomorrow's reviews report Q's cases (each try from the live cancel update, its time without a stop, and any case left to the order sync) separately from the 2:30 comparison.
<!-- copy ends -->

### 207. 2026-12-16 evening about 10:18 PM CT, archive 28: "Michael's decisions of 2026-12-16 evening (Wednesday, received about 10:18 PM CT by `date` 22:18), saved verbatim"

Builder's note (not Michael's words): In force: (1) Friday 2026-12-18 tests the after-open list (watch from 8:30, list at 8:55, first entries 9:00, list size 30, position cap 20, list check on, aggressive preset, all three sessions), as deploy-time settings, group 1, deployed before 8:00 AM Friday; Thursday 2026-12-17 stays on the normal list; (2) the shadow watch records, at each pause, the four reference prices side by side, the names each would qualify and each qualified name's change 60 and 90 minutes later (records only, group 2); (3) a 2:30 close-out week next week as the normal setting, with an explicit end date and the switch-back in the handoff, setting aside for that week only the standing 2:45 ruling of 2026-11-24, with the half day of Thursday 2026-12-24 checked; (4) review briefs: analysts never print Alpaca activity descriptions or account fields, reading only the fields needed (group 2); (5) Friday's end-of-day review compares both paper opening prices against the official open from delayed full-market data, and Michael decides the opening price after Friday's close; the strategy chat's own clone: fetch before every push, leave strategy/ alone. The rollback order of that night was rollback-v77, then rollback-v74 (replacing entry 206's "Rollback stays rollback-v74"). The rest of the message (the handoff, the split, the push, the restart) was that night's one-time instruction. Replaced in part (entry 214, 2026-12-21 evening): the rollback order, now rollback-v79 first, then rollback-v78, rollback-v77 and rollback-v74 (the order after rollback-v79 is from CLAUDE.md's state line for v80).

<!-- copy begins: Michael's words -->
"1. Friday 2026-12-18 test: switch on the after-open list: watch from 8:30, list sent at 8:55 (25 minutes after the open), first entries 9:00 (30 minutes), list size 30, position cap 20, list check on, aggressive preset, all three sessions. Deploy-time settings, group 1, deployed before 8:00 AM Friday. Thursday stays on the normal list (option Q's first full day).
2. Shadow watch, records only (group 2): at each pause, record several reference prices side by side (the window's start 15 minutes before the pause, the day's opening price, the price when the previous list was sent, and the price at the pause), which names each would qualify, and each qualified name's price change 60 and 90 minutes later.
3. A 2:30 close-out week next week as the normal setting, with an explicit end date and the switch-back in the handoff. Check how the 30-minute setting applies on Thursday 2026-12-24 (half day, closing 12:00 CT); Friday 2026-12-25 is closed.
4. Review briefs (group 2): analysts never print Alpaca activity descriptions or account fields; read only the fields needed.
5. Friday's end-of-day review compares both paper opening prices against the official open from delayed full-market data. I decide the opening price after Friday's close."

Note: the strategy chat is setting up its own clone at ~/Projects/sib-tech-strategy tonight. Fetch before every push as the rule says, and leave strategy/ alone.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
Then the handoff and PROJECT_STATE.md: live v77 (main, close-out 15, option Q; rollback-v77, then rollback-v74); tonight's work for the new session (items 1 to 4 above); and Thursday 2026-12-17's three wait commands. Split the C2 log if it's due. Push (fetch first), disk hygiene, stop every process, then send "safe to restart".
<!-- copy ends -->

### 208. 2026-12-16 about 10:34 PM CT, archive 29: "Michael's answers on Friday, the 2:30 week and item 2 (Wednesday 2026-12-16, received about 10:34 PM CT by `date` 22:34), saved verbatim"

Builder's note (not Michael's words): In force: (1) after Friday 2026-12-18, Friday's settings carry into the next week if Friday's end-of-day review is clean, otherwise the normal list comes back, and he decides after that review; (2) the 2:30 close-out week runs Monday 2026-12-21 to Thursday 2026-12-24, switching back to 15 after the half day's close, giving entry 207 item 3 its end date; (3) entry 207 item 2 ships in Friday's release under one combined group 1 review. The note on Thursday's limits is a status, not a decision. Replaced in part (entry 214, 2026-12-21 evening): item 2's Monday start (the 2:30 days are Tuesday 2026-12-22 to Thursday 2026-12-24), and item 1's open decision, made there (Friday's settings stay on; entry 215 takes away their end date).

<!-- copy begins: Michael's words -->
1. After Friday: if Friday's end-of-day review is clean, Friday's settings (the after-open list at 8:55, first entries 9:00, list size 30, position cap 20, list check on, aggressive preset) carry into next week. If the review shows problems, the normal list comes back. I decide after Friday's review.
2. The 2:30 week: Monday 2026-12-21 to Thursday 2026-12-24, switching back to 15 after the half day's close.
3. Yes: item 2 (the shadow watch's reference prices, with 60 and 90 minute outcomes) ships with Friday's release, under the combined group 1 review.
<!-- copy ends -->

### 209. 2026-12-16 night about 10:39 PM CT, archive 29: "New session: Michael's instructions (Wednesday 2026-12-16, night; received about 10:39 PM CT by `date` 22:39), saved verbatim"

Builder's note (not Michael's words): In force until carried out: Friday's release (the after-open list and the shadow watch's pause records, group 1 combined) built and reviewed that night and NOT deployed that night, deployed on Thursday 2026-12-17 after the 3:05 PM summary and before 8:00 AM Friday through the off-hours checker from a clean copy, with a rollback branch first, the `worker_started` row showing the new settings; the review briefs (group 2) merged that night (done: group 2 PASS in round 3, merged); the 2:30 week plan as a document only that night (`builds/plan-friday-and-230-week-2026-12.md`), deployed after Friday's close; if the session was still open Thursday morning, Thursday's three waits before 10:25 AM CT and the reviews, option Q's cases reported separately, no deploys during market hours. The rest (the start, the stop) was that night's one-time instruction.

<!-- copy begins: Michael's words -->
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
<!-- copy ends -->

### 210. 2026-12-17 morning about 7:36 AM CT, archive 29: "New session: Michael's instructions and answers (Thursday 2026-12-17, morning; received about 7:36 AM CT by `date` 07:36), saved verbatim"

Builder's note (not Michael's words): In force: (1) analysts may read the Alpaca account's equity, cash and buying power, and no other account field (narrowing entry 207 item 4's "read only the fields needed" for the account to those three); (2) cap refusals are reported as per-minute counts with no names (the briefs' wording, accepted); (3) no coded end date for the 2:30 week: the procedural guard of Part B of `builds/plan-friday-and-230-week-2026-12.md` stands, and the thin second session on the half day of Thursday 2026-12-24 is intended. In force until carried out: Thursday 2026-12-17's reviews (option Q's cases apart, each trigger, what Q did and its timing, or that Q never triggered; for every close-out the time to last sale and the time to confirmed flat; the morning's equity difference explained from activity types and amounts only); Friday's release deployed that evening exactly by Part A, steps 1 to 8, with the rollback to `rollback-v77` before 8:00 AM if anything differs; Friday's waits set, or put at the top of the handoff. The rest (the start, the stop) is the session's one-time instruction.

<!-- copy begins: Michael's words -->
1. Account fields: yes. Analysts may read equity, cash and buying power, and no other account field.
2. Cap refusals counted per minute, with no names: accepted.
3. Coded end date for the 2:30 week: no. The procedural guard in Part B stands. The thin second session on the half day, Dec 24, is intended.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
Reviews (10:30, 12:30, end of day), using the briefs as merged last night:
- Report option Q's cases separately: each trigger, what Q did, and its timing. If Q never triggers, say so.
- For every close-out, report time to last sale (the speed measure) and time to confirmed flat.
- Before the open, equity was 15294.08 against a day start of 15321.70 with no positions. Explain the difference from activity types and amounts only (never descriptions or other account fields).

Evening, after the 3:05 PM summary and before 8:00 AM Friday: deploy Friday's release exactly as in Part A of the plan (steps 1 to 8). That means the rollback check first, a merge without rebase, a clean --no-local copy, the off-hours checker, a worker_started row showing all six settings and no setting_invalid row, and the rollback-v78 marker (or the release's real number). If anything differs, roll back to rollback-v77 before 8:00 AM and tell me. Set Friday's three waits only if this session will still be open Friday morning; otherwise put them at the top of the handoff.
<!-- copy ends -->

### 211. 2026-12-17 about 1:04 PM CT, archive 30: "Michael's request: can both exits fill and leave a short position (Thursday 2026-12-17, received about 1:04 PM CT by `date` 13:04), saved verbatim"

Builder's note (not Michael's words): In force until carried out: a read-only check, no code change and no deploy, of whether both exits of a bracket or an exit pair can fill and leave a short position and whether the stack would catch it (the code traced, the database history, and after the 3:05 PM summary a handful of Alpaca reads of the account configuration fields about shorting and margin only, never an account number or id); a fix only as a proposal (money code, group 1 if he approves it); the check must not delay or change that night's Friday deploy and makes no Alpaca read during the pauses or close-outs. Replaced in part (entry 212, 2026-12-17 about 2:27 PM): the fix as a proposal only, for fixes 1 and 2, which he told the builder to build (fix 3 is held).

<!-- copy begins: Michael's words -->
Read-only check, no code changes, no deploy: can both exits of a bracket (or an exit pair) fill and leave a short position, and would the stack catch it?

Alpaca support confirmed (Dec 17): in very fast markets both exit orders of a bracket may fill before the cancel lands. My account doesn't use leverage, shorting or options.
<!-- copy ends -->

<!-- copy begins: Michael's words -->
Report in plain words: can it happen on this account, would the stack catch it, and, if there's a gap, a proposed fix (proposal only, money code, group 1 if I approve it). This must not delay or change tonight's Friday deploy, and keeps the request budget: no Alpaca reads during the pauses or close-outs.
<!-- copy ends -->

### 212. 2026-12-17 about 2:27 PM CT, archive 30: "Michael's answers on the short-position check (Thursday 2026-12-17, received about 2:27 PM CT by `date` 14:27), saved verbatim"

Builder's note (not Michael's words): In force: no check of net shares from Alpaca's fills; part 3 of entry 211 runs after the 3:05 PM summary as planned; the live account will have shorting off, re-checked when it is set up (live test checklist item 1); fixes 1 and 2 of the short-position code trace (detect and alert a negative share count; the close-out counts a negative holding as not covered, with truthful wording) are built on their own branch under group 1, started only after that night's Friday deploy is done and its `worker_started` row checks out, not deployed that night, and in place before any live trade; fix 3 (a buy to cover) is held, Michael closing any short by hand; the live test checklist (`builds/live-test-checklist.md`, started for this) carries whether a moved take-profit or a raised stop keeps the two orders linked at Alpaca.

<!-- copy begins: Michael's words -->
- Fills check: no.
- Part 3: run it after the 3:05 PM summary as planned. The live account will have shorting off; re-check this setting on the live account when it is set up.
- Fixes 1 and 2: build them, group 1, on their own branch. Start only after tonight's Friday deploy is done and its worker_started row checks out. Not deployed tonight. They must be in place before any live trade.
- Fix 3 (buy to cover): hold. I'll close a short by hand if one ever happens.
- Add to the live test checklist: whether moving a take-profit or raising a stop keeps the two orders linked at Alpaca.
<!-- copy ends -->

### 213. 2026-12-17 about 10:19 PM CT, archive 30: "Michael's messaging fix: one short reply to a block of commands (Thursday 2026-12-17, received about 10:19 PM CT by `date` 22:19), saved verbatim"

Builder's note (not Michael's words): In force: a message with several commands gets one reply in one Discord message, well under 2,000 characters, with the day's summary folded in (no second summary message); one short line per command; every limit listed; any refusal, unclear command or warning kept in full on its own clearly marked line; the long explanations moved word for word to `help <command>`; a single command alone gets the same style; wording only, no change to what any command does (group 2). Deployed that night only if it passes group 2 in time, through the off-hours checker from a clean copy before 8:00 AM CT Friday, with a rollback marker at v78 first, `worker_started` showing Friday's six settings, close-out 15, shadow watch on and no `setting_invalid` row, and status checked after to confirm Friday's stored settings and approval unchanged; otherwise it ships after Friday's close.

<!-- copy begins: Michael's words -->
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
<!-- copy ends -->

### 214. 2026-12-21 evening about 5:21 PM CT, archive 32: "New session: Michael's instructions and answers for tonight's release (Monday 2026-12-21, evening; received about 5:21 PM CT by `date` 18:21 Eastern), saved verbatim"

Builder's note (not Michael's words): In force: (1) Friday 2026-12-18's six after-open settings stay on through Thursday 2026-12-24; (2) the current opening price is kept for now; (3) the 2:30 close-out runs Tuesday 2026-12-22 to Thursday 2026-12-24 (replacing entry 208's Monday start), change 1 (one sale line per stock, whole-account sales alone), the first-minute gap (a deploy setting, off by default, 3 seconds in this release) and P1 (the last good price read, at most 20 seconds old, no retry) are approved, each under group 1; main keeps the close-out at 15 and the 2:30 release is main plus that one setting, never a rollback target; a rollback goes to rollback-v79; the short-position fixes stay out. The build order, the cut order and the deploy before 8:00 AM CT Tuesday are in force until carried out; the switch-back after Thursday's close stays open work at the top of the handoff. Replaced in part (entry 215, 2026-12-21 about 8:20 PM): item 1's end date (the after-open settings stay on after Thursday 2026-12-24).

<!-- copy begins: Michael's words -->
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
<!-- copy ends -->

### 215. 2026-12-21 evening about 8:20 PM CT, archive 33: "Michael's answers on P1 and the after-open settings, his reminder on additions to money code, and this week's review items (Monday 2026-12-21, evening; received about 8:20 PM CT by `date` 21:20 Eastern), saved verbatim"

Builder's note (not Michael's words): In force: (1) P1's 20 seconds run from the start of the price read to the list time, as built; (2) the six after-open settings, the 9:00 split and P1 stay on after Thursday 2026-12-24 with no end date, and Thursday's switch-back changes only the close-out, to 15; the reminder that every addition to money code beyond his request is proposed first and built only after his yes (entry 216 says what it covers: new behavior, not fixes to review findings within scope); and three more items in the reviews of the week of 2026-12-21. The handoff update and Tuesday's waits, in the message's last paragraph, are one-time and not copied.

<!-- copy begins: Michael's words -->
1. P1: yes. "At most 20 seconds old" is measured from the start of the price read to the list time (10:29:30 or 12:29:30).
2. Friday's after-open settings (list at 8:55, first entries 9:00, list size 30, position cap 20, list check on, aggressive preset) stay on after Thursday. Thursday's switch-back changes only the close-out back to 15. The 9:00 split (3 s gap) and P1 stay on too.

A reminder for future work: the two rules you added to change 1 (the limit on side-by-side sales and oldest-first) were sensible and passed review, but any addition to money code beyond what I ask needs my yes first. Propose it, then build it.

For this week's reviews, also report:
- any rate-limit errors (429s) and the lowest remaining requests, with the time;
- for each close-out, any wait for a sale already under way, and how much it added to time to last sale;
- for the 9:00 split, each option Q case's time without a stop, compared with Friday's and Monday's.
<!-- copy ends -->

### 216. 2026-12-21 evening about 8:27 PM CT, archive 33: "Michael's correction on the money-code reminder: fixes to review findings within scope need no yes (Monday 2026-12-21, evening; received about 8:27 PM CT by `date` 21:27 Eastern), saved verbatim"

Builder's note (not Michael's words): In force: fixes to review findings within the scope of his request are made in the review rounds without asking; new behavior in money code beyond his request needs his yes first; when unsure whether a fix adds new behavior, ask. It says what entry 215's reminder covers. The instruction to update the files and push, at the end of the same line, is one-time.

<!-- copy begins: Michael's words -->
A correction to how you recorded my money-code reminder in CLAUDE.md: fixes to review findings within the scope of what I asked for do NOT need my yes. Make them in the review rounds as usual. What needs my yes first is new behavior in money code beyond what I asked, such as last night's two added rules (the side-by-side limit and oldest-first). If you are unsure whether a fix adds new behavior, ask. Update CLAUDE.md and the decisions file to say this, then push.
<!-- copy ends -->

### 217. 2026-12-21 night about 8:38 PM CT, archive 33: "New session: Michael's instructions (Monday 2026-12-21, night; received about 8:38 PM CT by `date` 21:38 Eastern), saved verbatim"

Builder's note (not Michael's words): In force until carried out: nothing deploys before the switch-back after Thursday 2026-12-24's 12:00 PM CT close, which carries whatever has passed review and been merged into main by that close; each piece is on its own branch; the documents trim stays on its branch until he approves it; the short-position fixes are brought onto main with change 1 and reviewed again under group 1; paging part 2 resumes under group 1, and stops with a question to him if a decision is missing or main's changes alter the design; the messaging cleanups if time allows; no deploys and no Alpaca reads beyond the reviews' own in Tuesday's market hours. "keep both wake limits" answers the wake-limit proposal (`builds/c2-proposal-wake-limits-2026-12-15.md`), option K1. The builder found no recorded answer of his to the other design document (`builds/c2-proposal-paging-reservations-2026-12-15.md`: the re-sell, the stuck retry, the close-out retry and the two tests to re-shape); "reservations 1, overdraft 1, controls 2" match the numbers of the options he chose on 2026-12-15 (entry 205), before that document was written. Replaced in part (entry 219, 2026-12-21 night): item 3, paging part 2, option B (shelved).

<!-- copy begins: Michael's words -->
Tonight is build and review only. Nothing deploys before Thursday's switch-back: v80 gets clean test days. Each piece goes on its own branch. Merge into main only after it passes review, so whatever passes rides Thursday's switch-back. If a piece doesn't pass by Thursday's close, it stays on its branch and the switch-back goes out without it. Reviews: up to 3 rounds per group, stopping at a pass. No new behavior in money code beyond what's asked without my yes (fixes to review findings within scope are fine).

In this order:
1. Trim what every session loads (group 2, docs only). Move CLAUDE.md's dated release history ("State on ..." lines) and obsolete sections to an archive file, and do the same for PROJECT_STATE.md. Keep every standing rule word for word, with a script proof that nothing in force was dropped. Point the start-up reading at the current parts only. Keep it on its branch until I approve it from your wrap-up (say how many tokens a new session saves).
2. Short-position fixes 1 and 2 (branch short-fixes-2026-12-17): rebase onto main, which now has change 1's per-stock sale lines, resolve conflicts, and re-review under group 1. Required before any live trade.
3. Paging part 2, option B (branch paging-worker-2026-12-15): resume with my decisions already in the decisions file (reservations 1, overdraft 1, controls 2, keep both wake limits, and the rest recorded there). Bring it onto main with change 1 and review under group 1. If a decision is missing or main's changes alter the design, stop that piece and bring me the question.
4. If time allows, the messaging cleanups (group 2): the heading must not say "set" when every line was refused, and go, hold and load afternoon refusals get the Refused label.

Tuesday: set Tuesday's three waits from the handoff before 10:25 AM CT (close-out at 2:30). Builds and reviews may continue during market hours, but no deploys and no Alpaca reads beyond the reviews' own.
<!-- copy ends -->

### 219. 2026-12-21 night about 9:18 PM CT, archive 34: "Michael's decision: paging part 2 shelved to the backlog, a full-page guard instead (Monday 2026-12-21, night; received about 9:18 PM CT by `date` 22:18 Eastern), saved verbatim"

Builder's note (not Michael's words): In force: paging part 2 is shelved to the backlog, with X, R1, S2 and C1 refused and its branch (`paging-worker-2026-12-15`, `bfda0bd`) left as it is; instead a guard, group 2, records and one alert a day only, with no change to any sell decision, merged after its review for the switch-back of Thursday 2026-12-24. The documents trim and the short-position fixes go on as in entry 217, then the messaging cleanups if time allows. The position cap applies on normal days only, not on load days or in the afternoon load window. Replaced in part (entry 220, 2026-12-21 night): the guard's 500 legs are 400 counted legs. Replaced in part (entry 223, 2026-12-21 night): one alert a day holds for the early warning at 400 to 499 only; every read of 500 or more posts its own alert.

<!-- copy begins: Michael's words -->
No to X, R1, S2 and C1. Shelve paging part 2: the position cap of 20 keeps open orders far below a 500-leg page, so its risk no longer justifies its cost. Record this word for word in the log and the decisions file, and move paging part 2 to the backlog with tonight's measurements. Leave its branch as it is.

Instead, build a guard (group 2, records and alert only, no change to any sell decision): whenever any open-orders read returns a full page (500 legs), store a row and post one alert per day naming the read and the count. Merge it after review so it rides Thursday's switch-back.

Continue with the trim and the short-position fixes as planned, then the messaging cleanups if time allows.
<!-- copy ends -->

### 220. 2026-12-21 night about 9:21 PM CT, archive 34: "Michael's two decisions: the guard alerts at 400 counted legs, and the documents trim is approved (Monday 2026-12-21, night; received about 9:21 PM CT by `date` 22:21 Eastern), saved verbatim"

Builder's note (not Michael's words): In force: item 1, the guard of entry 219 alerts at 400 counted legs (parents plus the exits returned with them), with the count stored on every alert. Item 2 is one-time: the documents trim is merged once its proof passes on `main`, and the tokens saved are reported to him.

<!-- copy begins: Michael's words -->
1. The guard alerts at 400 counted legs (parents plus the exits returned with them), not 500, to leave room for exits Alpaca may count but not return. Store the count on every alert. Record this in the decisions file.
2. The documents trim: approved. Merge it once the proof that every standing rule is kept word for word passes on main, and report how many tokens a new session's start-up reading saves.
<!-- copy ends -->

### 221. 2026-12-21 night about 9:22 PM CT, archive 34: "Michael's decision: the decisions-file index, yes, with rules (Monday 2026-12-21, night; received about 9:22 PM CT by `date` 22:22 Eastern), saved verbatim"

Builder's note (not Michael's words): In force: an index of this file, one line and the areas for each entry in force; a session reads only the index at start-up, and before any build, review or deploy every full entry of the areas that work touches; group 1 reviewers always read the full money-code entries; a script check proves the index lists every entry in force, and this file's own check fails when the two differ. Until the index is built, reviewed and merged, a session reads this file whole.

<!-- copy begins: Michael's words -->
The decisions-file index: yes, with these rules. The index lists every entry in force with a one-line summary and its area (money code, messaging, reviews, deploys, accounts). At start-up a session reads the index only. Before any build, review or deploy, it reads every full entry for the areas that work touches. Reviewers in group 1 always read the full money-code entries. A script check proves the index lists every entry in force, and the decisions file's own check fails if they ever differ. Record this in the decisions file.
<!-- copy ends -->

### 222. 2026-12-21 night about 9:30 PM CT, archive 34: "Michael's decision: no per-sale fresh check; a live check and a test of the refusal path instead (Monday 2026-12-21, night; received about 9:30 PM CT by `date` 22:30 Eastern), saved verbatim"

Builder's note (not Michael's words): In force: a one-stock sale does not get its own fresh check of the account before its sell (the gate may go on using another sale's copy, by the code up to just under 1 s old); before live trading, confirm that Alpaca refuses a sell larger than the holding on a no-shorting account (live test checklist item 4); a test only, with no new behavior, of how the stack recovers when Alpaca refuses a sale as too large, and if it does not recover correctly, a proposal to him and nothing built.

<!-- copy begins: Michael's words -->
No to the per-sale fresh check: the gap predates change 1, shorting is off on this account and will be off live, the short-position fixes catch any negative count, and the repair adds requests where they are already tight. Record this in the decisions file.

Instead:
1. Add to builds/live-test-checklist.md: confirm Alpaca refuses a sell larger than the holding on a no-shorting account.
2. Test only, no new behavior: confirm that when Alpaca refuses a sale as too large, the stack's existing path recovers correctly (re-reads the holding and sells what is actually held, or leaves it protected). If it doesn't, report it as a proposal; don't build.
<!-- copy ends -->

### 223. 2026-12-21 night about 9:33 PM CT, archive 34: "Michael's two adjustments to the guard: a group 1 review of the merged close-out lines, and every read of 500 or more alerts (Monday 2026-12-21, night; received about 9:33 PM CT by `date` 22:33 Eastern), saved verbatim"

Builder's note (not Michael's words): In force: the guard posts at most one early warning a day for reads of 400 to 499 counted legs, and an alert for every read of 500 or more, also after that day's warning; the merged close-out lines of the guard's branch are reviewed under group 1 and the rest of the guard under group 2 (one-time, spent once both reviews are done). Replaced in part (entry 224, 2026-12-21 night): reads of 500 or more post at most one alert per kind of read every 5 minutes, not one each.

<!-- copy begins: Michael's words -->
1. The merged close-out lines (where the guard met the short-position fixes) get a group 1 review; the rest of the guard stays group 2.
2. Alerts: at most one early warning a day at 400 to 499, but any read of 500 or more always posts its own alert, even after that day's warning. Record this in the decisions file.
<!-- copy ends -->

### 224. 2026-12-21 night about 9:34 PM CT, archive 34: "Michael's change to the guard's alerts at 500 or more: at most one per kind of read every 5 minutes (Monday 2026-12-21, night; received about 9:34 PM CT by `date` 22:34 Eastern), saved verbatim"

Builder's note (not Michael's words): In force: the guard's reads of 500 or more counted legs post at most one alert per kind of read (its name) every 5 minutes, giving the count and how many reads of 500 or more were stored since the last alert; every read of 400 or more is still stored; the early warning at 400 to 499 stays at most once a day (entry 223).

<!-- copy begins: Michael's words -->
Change it: a read of 500 or more posts at most one alert per kind of read every 5 minutes, naming the count and how many reads of 500 or more were stored since the last alert. Every read is still stored. The once-a-day early warning at 400 to 499 stays as it is. Record this in the decisions file.
<!-- copy ends -->

### 225. 2026-12-21 night about 11:12 PM CT, archive 35: "New session: Michael's instructions and answers to the three proposals (Monday 2026-12-21, night; received about 11:12 PM CT by `date` 00:12 Eastern, Tuesday), saved verbatim"

Builder's note (not Michael's words): In force: the emergency close-out gets more tries with growing waits, a fixed maximum number, none after the close (group 1); a quick sale refused as too large stays as it is, and the reviews of Tuesday 2026-12-22 to Thursday 2026-12-24 count how often it happens and its time without a stop; the three alert wordings proposed on 2026-12-21 are to be made true (group 2). Each on its own branch, merged only after a pass; no deploy before the switch-back after Thursday 2026-12-24's close. The proposals he answers are in archive 34, "The too-large refusal tests: group 2 PASS in round 2, merged into main; three proposals for Michael (written 10:50 PM CT Monday 2026-12-21, by `date` 23:50 Eastern)".

<!-- copy begins: Michael's words -->
My answers to the three handoff decisions, to record word for word in the log and the decisions file:
1. Emergency close-out: yes. More tries with growing waits, up to a fixed number and ending at the close. Group 1.
2. Quick sale after a too-large refusal: leave it as it is. This week's reviews count how often it happens and its time without a stop.
3. The three alert wordings: yes, fix all three. Group 2.

Build 1 and 3 tonight, each on its own branch. Reviews: up to 3 rounds per group, stopping at a pass. Merge into main only after it passes, so it rides Thursday's switch-back. No deploys before then. No new behavior in money code beyond this without my yes. If something needs my decision, park that piece and note the question.
<!-- copy ends -->

### 226. 2026-12-22 morning about 7:28 AM CT, archive 35: "Michael's answers on the clock check and the loss stop's retries (Tuesday 2026-12-22, morning; received about 7:28 AM CT by `date` 08:28 Eastern), saved verbatim"

Builder's note (not Michael's words): In force: item 1, a close-out try that starts within the last 5 minutes before the close checks the market clock again before its sells; tries that start earlier do not (group 1, its own branch, built after the switch-back of Thursday 2026-12-24 and before any live trading). Item 2, what happens to the daily loss stop's own retries after his `stop` or `flatten` is run in the simulator and reported to him; no code change until he decides. Replaced in part (entry 227, 2026-12-22 morning): item 2 is done and he decided. The questions he answers are in archive 35, "The consolidated message for about 7:00 AM CT Tuesday 2026-12-22 (written 11:58 PM CT Monday 2026-12-21)". Replaced in part (entry 229, 2026-12-22 morning): item 1's build time ("after Thursday's switch-back"): built today on its own branch, merged only after the switch-back is deployed and verified.

<!-- copy begins: Michael's words -->
My answers:
1. Clock check before close-out sales: yes, but only for tries that start within the last 5 minutes before the close, so regular close-outs aren't slowed. Group 1, its own branch, after Thursday's switch-back, before any live trading.
2. Loss stop retries after stop or flatten: run the simulator test first and report what actually happens. Then I'll decide. No code change yet.
Record both in the decisions file. Keep the waits and reviews running today.
<!-- copy ends -->

### 227. 2026-12-22 morning about 7:35 AM CT, archive 35: "Michael's yes to the loss stop change, and his rule on the key file (Tuesday 2026-12-22, morning; received about 7:35 AM CT by `date` 08:35 Eastern), saved verbatim"

Builder's note (not Michael's words): In force: after the switch-back of Thursday 2026-12-24 and before any live trading, the daily loss stop, once fired, stays in charge for the rest of the day after his later `stop` or `flatten`, until his `resume`, and the `stop` reply is made true (group 1, its own branch). Copies of code for tests never hold the key file or any `.env` file (the rule and the tool are in CLAUDE.md, "Copies for tests"). The confirmation he asks for is one-time; it is in archive 35, "The key-file slip closed". The proposal he accepts is in archive 35, "Correction to the entry above: with 15 and 26 positions, and a changed recommendation". Replaced in part (entry 229, 2026-12-22 morning): the build time ("after Thursday's switch-back"): built today on its own branch, merged only after the switch-back is deployed and verified.

<!-- copy begins: Michael's words -->
Yes: after Thursday's switch-back, build the loss stop change (it stays in charge for the rest of the day after stop or flatten, until resume) and correct the stop reply, group 1, on its own branch, before any live trading. Record it in the decisions file.

On the key-file slip: change how you copy code for tests so the key file (and any .env file) is never copied, and add that rule to CLAUDE.md. Confirm the copy is gone from every scratch and backup location, and that nothing with it was committed or pushed.
<!-- copy ends -->

### 228. 2026-12-22 morning about 7:50 AM CT, archive 35: "New session: Michael's instructions (Tuesday 2026-12-22, morning; received about 7:50 AM CT by `date` 08:50 Eastern), saved verbatim"

Builder's note (not Michael's words): In force: item 3, a messaging backlog item built after the switch-back of Thursday 2026-12-24, not before (group 2). The rest of the message is that day's work or repeats entries 215, 225, 226 and 227. Replaced in part (entry 229, 2026-12-22 morning): the build time ("build after Thursday's switch-back, no build now"): built today and merged after a pass, so it rides the switch-back.

<!-- copy begins: Michael's words -->
3. Record in the messaging backlog (group 2, build after Thursday's switch-back, no build now): status should show today's close-out time, the first-entries gap setting and the trend preset; on a day already approved, the "Next session ... limits request not posted yet" line should not contradict "Today: approved".
<!-- copy ends -->

### 229. 2026-12-22 morning about 8:25 AM CT, archive 35: "Michael's instruction to build the three pieces today (Tuesday 2026-12-22, morning; received about 8:25 AM CT by `date` 09:25 Eastern), saved verbatim"

Builder's note (not Michael's words): In force until carried out: the three pieces are built on 2026-12-22 in market hours, each on its own branch, with the simulator only; today's waits and reviews come first. Piece 1 (group 2) is merged after its pass and rides the switch-back of Thursday 2026-12-24. Pieces 2 and 3 (group 1; what they do is in entries 226 and 227) stay on their branches after a pass, are merged only after that switch-back is deployed and verified, and ship in the next release. No deploy on 2026-12-22.

<!-- copy begins: Michael's words -->
Build now while the market is open, each on its own branch, using the simulator only (no Alpaca reads beyond the reviews' own). Reviews: up to 3 rounds per group, stopping at a pass. Today's waits and reviews come first: when a wait fires, run its review before continuing.
1. The status items (group 2): today's close-out time, the first-entries gap setting, the trend preset, and fix the contradictory "Next session" line. Merge after it passes, so it rides Thursday's switch-back.
2. The clock check for close-out tries in the last 5 minutes before the close (group 1).
3. The loss stop staying in charge after stop or flatten until resume, with the corrected stop reply (group 1).
Pieces 2 and 3 stay on their branches after passing. Merge them only after Thursday's switch-back is deployed and verified; they ship in the next release. No deploys today. No new behavior in money code beyond these without my yes.
<!-- copy ends -->

### 230. 2026-12-22 morning about 9:18 AM CT, archive 35: "Michael's yes to the 2-second cap on the clock checks (Tuesday 2026-12-22, morning; received about 9:18 AM CT by `date` 10:18 Eastern), saved verbatim"

Builder's note (not Michael's words): In force, an addition to the clock check of entry 226 (piece 2 of entry 229): the time one sale spends waiting on its checks of the market clock right before its sells is added up; once it reaches 2 seconds, that sale asks no more and the worker's own clock decides against the close for the rest of it. Group 1 review of the cap before piece 2 is merged (which is still only after the switch-back of Thursday 2026-12-24 is deployed and verified).

<!-- copy begins: Michael's words -->
Yes: add the 2-second cap to piece 2. Once a sale has spent 2 seconds in total on clock checks, it uses the worker's own clock. Review the cap under group 1 before piece 2 is merged, and record it in the decisions file.
<!-- copy ends -->

### 231. 2026-12-22 morning about 10:18 AM CT, archive 35: "Michael's yes to the one-word fix of piece 3 and up to three more review rounds (Tuesday 2026-12-22, morning; received about 10:18 AM CT by `date` 11:18 Eastern), saved verbatim"

Builder's note (not Michael's words): In force for piece 3 of entry 229 (the loss stop change of entry 227), after its third review round found one blocking case: the one-word fix in `storeDecided` (`caching-store.ts`), a test for that order of events, a test that the loss stop fires again while the loss is still past the limit, a full suite, then up to three more group 1 rounds (rounds 4 to 6), stopping at a pass. A new problem in the design, not in this fix, stops the work and goes to Michael. For this piece only; the standing limit of three rounds is unchanged elsewhere. Merged only after the switch-back of Thursday 2026-12-24 is deployed and verified.

<!-- copy begins: Michael's words -->
Yes: make the one-word fix to piece 3 on its own branch, add the test for that order of events, run the full suite, and allow up to three more group 1 review rounds, stopping at a pass. If a round finds a new problem in the design (not in this fix), stop and bring it to me. Also add a test that the loss stop fires again when the loss is still past the limit, since the reviewer only expected that from reading the code. Record this in the decisions file. Piece 3 stays unmerged until after Thursday's switch-back.
<!-- copy ends -->

### 232. 2026-12-22 morning about 10:46 AM CT, archive 35: "Michael's decision on the help-line fix and the batch after today's reviews (Tuesday 2026-12-22, morning; received about 10:46 AM CT), saved verbatim"

Builder's note (not Michael's words): In force until carried out: the `stop` help-line fix is approved (wording only, group 2, on piece 3's branch `loss-stop-stays-2026-12-22`) but held. After the end-of-day review of 2026-12-22 the builder brings Michael one list: that fix and every finding of the day's three reviews that needs addressing, each with a recommendation and its review group. Michael decides which are built; none is built before that. Carried out since (entry 234, 2026-12-22 evening): the list was brought and he decided it, this fix included.

<!-- copy begins: Michael's words -->
Hold the stop help-line fix for now. After today's end-of-day review, batch it with any findings from today's three reviews that need addressing: bring me the list first, each with your recommendation and its review group, and I'll decide which to build. The help-line fix itself is approved: wording only, group 2, on piece 3's branch.
<!-- copy ends -->

### 233. 2026-12-22 morning about 10:52 AM CT, archive 35: "Michael's yes to the two record-only additions (Tuesday 2026-12-22, morning; received about 10:52 AM CT by `date` 11:52 Eastern), saved verbatim"

Builder's note (not Michael's words): In force until carried out: two record-only additions on their own branch (`sale-records-2026-12-22`), group 2, the reviewer confirming that no trading behavior changes: each read's time during a protective sale, and each wait between sales. Merged only after the switch-back of Thursday 2026-12-24. These two are thereby decided and leave the evening list of entry 232; he decided the rest of that list in entry 234.

<!-- copy begins: Michael's words -->
Yes: build both record-only additions (each read's time during a protective sale, and each wait between sales) on their own branch, group 2, with the reviewer confirming no trading behavior changes. Leave it unmerged until after Thursday's switch-back. Record this in the decisions file.
<!-- copy ends -->

### 234. 2026-12-22 evening about 3:33 PM CT, archive 36: "New session: Michael's instructions and his answer to the evening list (Tuesday 2026-12-22, evening; received about 3:33 PM CT by `date` 16:33 Eastern), saved verbatim"

Builder's note (not Michael's words): In force: his answer to the evening list of entry 232 (archive 35, "The evening list for Michael (entry 232; written 3:18 PM CT Tuesday 2026-12-22, from the clock): nothing on it is built"). Items 1 to 3, wording only, are built together on `loss-stop-stays-2026-12-22` under one group 2 review and merged only after the switch-back of Thursday 2026-12-24: (1) the `stop` help line, untrue once the daily loss stop has fired; (2) the evening limits post's "from your approval on" a date the limits were for; (3) the `trading` count's label, which cuts off its times' seconds. Watched, nothing built: (4) BP at 9:00, 7.56 s without a stop, mostly reads; (5) the 9:00 split, kept as it is; (6) change 1 and P1, not yet used live; (7) slow order syncs after 5-minute marks. (8) The trailing stop reaching its own limit of 36 requests a minute: the trail is not changed; both review briefs count, per session, the raises that limit held back. (9) The daily summary's peak exposure stays as it is. The rest of the message is that session's work or repeats rules already here.

<!-- copy begins: Michael's words -->
"Yes: build wording fixes 1, 2 and 3 together on piece 3's branch, one group 2 review, unmerged until after Thursday's switch-back. Watch items 4 to 7 as you recommend; 9 stays as it is. For item 8, add to the review briefs: count the stop raises held back by the trail's request limit, per session. No change to the trail itself."
<!-- copy ends -->

### 235. 2026-12-22 evening about 4:33 PM CT, archive 36: "Michael's three more pieces for tonight: P1 at the 8:55 list, a 2:30 comparison script, builds/live-readiness.md (Tuesday 2026-12-22, evening; received about 4:33 PM CT by `date` 17:33 Eastern), saved verbatim"

Builder's note (not Michael's words): In force: three pieces, each on its own branch, none merged until the switch-back of Thursday 2026-12-24 is deployed and verified. (1) P1 (the pause list from the last good price read, at most 20 s old) also for the after-open list read at 8:55 AM CT, group 1. It answers item 7(b) of the 10:50 PM handoff of 2026-12-21 (archive 35): a last read that could not start because a sale was running meant no list. That is settled for the 8:55 list only: at the 10:30 and 12:30 pauses P1 covers a read that failed, not one that never started, which Michael decided in entry 236. Item 7(c), whether dips seen only in a cut-short read count under the "conservative" preset, is deferred until Michael switches presets. (2) A script that compares the close-outs of the 2:30 days with those of the 2:45 days, 2026-12-16 to 2026-12-24; it only reads, and is run on Thursday after the close. (3) `builds/live-readiness.md`, a document for planning only; it moves nothing toward real money, and the hard stop on that stands.

<!-- copy begins: Michael's words -->
Three more pieces tonight, each on its own branch, unmerged until after Thursday's switch-back:
1. P1 at the 8:55 list (group 1): if the last price read before the after-open list can't start or fails, build the list from the last good read if it is at most 20 seconds old, as P1 does at the pauses. This answers your first carried-over question. The second (cut-short reads under the conservative preset) is deferred until I switch presets.
2. A comparison script for the 2:30 trial (reviews only, no trading code): for each close-out from Dec 16 to Dec 24, time to last sale, time to confirmed flat, worst time without a stop, leftovers, market sales, and the session's result, with 2:30 days against 2:45 days. Ready to run Thursday after the close.
3. builds/live-readiness.md (document only): every item that must be done before any live trade, each with its status and where it is recorded, including builds/live-test-checklist.md and Alpaca's open questions. This is planning only; no move toward real money.
Record all of this in the decisions file. Wednesday's waits and reviews come first.
<!-- copy ends -->

### 236. 2026-12-22 evening about 5:36 PM CT, archive 36: "Michael's yes: at the pauses, a last price read that never starts is handled like one that fails (Tuesday 2026-12-22, evening; received about 5:36 PM CT by `date` 18:36 Eastern), saved verbatim"

Builder's note (not Michael's words): In force: P1 at the 10:30 and 12:30 pauses also covers a last read that never started (the worker was busy, or its pass came too late), with the same limit of 20 seconds before the list time, no retry and no extra request. Until this is live, such a read still means no list at a pause. Group 1, on its own branch (`pause-never-started-2026-12-22`, built on `list-last-good-2026-12-22` of entry 235, so merged after it), and merged only once the switch-back of Thursday 2026-12-24 is deployed and verified.

<!-- copy begins: Michael's words -->
Yes: at the 10:30 and 12:30 pauses, a last price read that never starts is handled like one that fails: use the last good read if it is at most 20 seconds old. Group 1, on its own branch, unmerged until after Thursday's switch-back. Record it in the decisions file.
<!-- copy ends -->

### 237. 2026-12-23 afternoon about 1:48 PM CT, archive 36: "Michael: the routine Discord messages reformatted, the close-out report dropped, a ranked list asked for (Wednesday 2026-12-23, afternoon; received about 1:48 PM CT by `date` 14:48 Eastern), saved verbatim"

Builder's note (not Michael's words): In force: item 1, the worker's own close-out report is not built and is dropped. Item 2 is one-time work: a ranked list in the reply, nothing built from it until he picks. Item 3, the new look of every routine Discord message (group 2, messaging only, its own branch): merged only once the switch-back of Thursday 2026-12-24 is deployed and verified, and only after Michael has approved the look from the before and after of each message type. Safety alerts and refusals keep their full content and wording; only their layout may change.

<!-- copy begins: Michael's words -->
Item 1 (the worker's own close-out report): not building it. Drop it.

Item 2: from builds/live-readiness.md, list the items buildable now on paper with no move toward real money, ranked by value, each with its review group and rough size. Don't build; I'll pick.

Item 3 (group 2, messaging only, on its own branch, unmerged until after Thursday's switch-back): reformat every routine Discord message to the style of the approval reply: a bold headline, one fact per line, short lines, details moved to `help <topic>`. Targets:

Live list posts:
**Session 3 list (12:30 PM CT): 30 names**
ANT +0.73  MRVL +0.44  HOOD +0.43  FLEX +0.56  MRNA +0.78
INTC +0.55  TWLO +0.32  SNDK +0.48  BE +0.43  KLAC +0.42
...
27 in, 9 out · skipped: 260 not up enough, 6 no trade
(tickers with percent change in compact rows, no company names)

Pause and session summaries:
**Session 2 done (10:45 AM to 12:30 PM CT)**
- 20 entries, 20 filled · 429s: 0
- Day P and L: -$25.61 (equity 15,269.72)
- Next: send `go` once the list posts (by 1:30 PM CT); last entry 2:00 PM CT
`help pause` explains holds and deploys during the pause.

Also: the 5-minute trading lines stay short and add up to entries sent (say "still working" where needed), and any other routine message in trading or commands over three lines gets the same treatment. Safety alerts and refusals keep their full content and wording; only their layout may change (bold headline, then the detail). Every message stays well under 2,000 characters. In your wrap-up, show a before and after for each message type so I can approve the look before the merge.

Today's reviews come first when a wait fires. Record all of this in the decisions file.
<!-- copy ends -->

### 238. 2026-12-23 afternoon about 4:25 PM CT, archive 36: "Michael's picks from the ranked list, the message look approved, and the plan after Thursday's close (Wednesday 2026-12-23, afternoon; received about 4:25 PM CT by `date` 17:25 Eastern), saved verbatim"

Builder's note (not Michael's words): In force: his four picks from the ranked list (pick 1 group 1, its own branch, unmerged until after the switch-back of Thursday 2026-12-24; pick 2 a script under group 1 that is not run, each run needing his own yes; picks 3 and 4 documents under group 2, the questions sent by him); the list's items 5 to 10 stay as they are; the message look of entry 237 is approved, so its branch may merge after the switch-back. The plan after Thursday's close: the switch-back deployed and its start row verified first, then the waiting branches merged one at a time with the full suite after each and deployed as the next release through the off-hours checker before 8:00 AM CT Monday 2026-12-28, its rollback marker pointing to the switch-back release.

<!-- copy begins: Michael's words -->
Item 2 picks: build 1 to 4.
1. Keep watching an older leftover's unprotected shares after a newer entry opens in the same stock (row 8): group 1, on its own branch, unmerged until after Thursday's switch-back.
2. The two paper tests at Alpaca (linked exits after a change; a sale larger than the holding is refused): write the script and review it under group 1, but don't run it. Propose when and how to run it safely (market open, flat account, worker paused or stopped so it never treats the test orders as its own or as a carried position), and I'll give a yes for each run.
3. Written steps for when the worker, Fly or the database fails with positions open: group 2, document only.
4. Drafts of the open questions to Alpaca and Anthropic: group 2, document only; I'll send them.
Items 5 to 10 stay as they are.

The message look: approved.

After Thursday's close: deploy the switch-back and verify its start row first. Then merge the waiting branches one at a time with the full suite after each, and deploy them as the next release through the off-hours checker before 8:00 AM CT Monday 2026-12-28. Its rollback marker points to the switch-back release. Put this plan at the top of the handoff. Record all of this in the decisions file.
<!-- copy ends -->

### 239. 2026-12-23 evening about 8:31 PM CT, archive 36: "Michael's answers on the paper-test proposal (Wednesday 2026-12-23, evening; received about 8:31 PM CT by `date` 21:31 Eastern), saved verbatim"

Builder's note (not Michael's words): In force, on pick 2 of entry 238: Test A (linked exits) is not run, and item 2 of `builds/live-test-checklist.md` is marked in Michael's wording; Test B (a sell larger than the holding) is on hold and not scheduled, and Michael decides on it after Alpaca answers the question added to the draft (a run would still need Michael's own yes, entry 238); a short is closed by hand only, with no buy-back script (entry 212 holds fix 3, a buy to cover).

<!-- copy begins: Michael's words -->
On the paper-test proposal:
1. Test A: don't run it. Mark item 2 of builds/live-test-checklist.md "shown on paper (the counts in the proposal), check again at the first live trade".
2. Test B: hold it, not scheduled. Add to the Alpaca question draft (pick 4): on an account with shorting off, is a sell larger than the shares held always refused, for both limit and market orders, and what does the refusal say? I'll decide on running Test B after Alpaca answers.
3. A short, if one ever happens: closed by hand only. No buy-back script.
Record all of this in the decisions file.
<!-- copy ends -->

### 240. 2026-12-23 evening about 8:34 PM CT, archive 36: "Michael's yes to the pick 1 fix and the database outage fix (Wednesday 2026-12-23, evening; received about 8:34 PM CT by `date` 21:34 Eastern), saved verbatim"

Builder's note (not Michael's words): In force: two builds approved, each on its own branch, group 1, unmerged until after the switch-back of Thursday 2026-12-24. Fix 1 (pick 1 of entry 238, row 8 of `builds/live-readiness.md`): a stock's record closes on its exits' sales only after its entry has finished buying. Fix 2, the database outage: sell at the pauses even without the database (new entries held in memory until the pause is saved), keep protecting stocks when a save fails, and correct the alert. The full proposals are in archive 36, "Entry 238's picks so far, and the row check" and "The database outage gap: confirmed in the simulator; a proposal, not built"; anything beyond them needs Michael's yes first.

<!-- copy begins: Michael's words -->
Yes to 1 and 2: build the pick 1 fix and the three-part database outage fix, each on its own branch, group 1, unmerged until after Thursday's switch-back. Record it in the decisions file.
<!-- copy ends -->

### 241. 2026-12-24 morning about 7:10 AM CT, archive 36: "Michael's yes to the resume fix; the regular close-out gap stays as it is; wrap up for a restart (Thursday 2026-12-24, morning; received about 7:10 AM CT by `date` 08:10 Eastern), saved verbatim"

Builder's note (not Michael's words): In force: (1) the resume fix is approved: after the daily loss stop has fired and Michael has sent `resume`, the worker remembers that `resume` even if the database then fails, so the loss stop sells again only if the loss reaches the limit again. Its own branch, group 1, unmerged until after the switch-back of Thursday 2026-12-24, last in the merge order; built by the next session. (2) The regular close-out gap (its exact-time timer is not set from memory while the database hangs) stays as it is; do not build a change. Both are described in archive 36, "The database outage fix: group 1 PASS in round 2 (night of Wednesday 2026-12-23 to Thursday 2026-12-24)", proposals 2 and 1. The second paragraph is a one-time wrap-up instruction.

<!-- copy begins: Michael's words -->
Yes: build the fix that makes the worker remember my resume after a daily loss stop, even if the database then fails. Its own branch, group 1, unmerged until after today's switch-back. Leave the regular close-out gap as it is. Record both in the decisions file.

Then wrap up for a restart now: log, update the handoff and PROJECT_STATE.md (today's waits at the top with exact commands, then the after-close plan, with this new fix last in the merge order), push (fetch first), stop every process including today's waits, then send "safe to restart". The next session builds the resume fix.
<!-- copy ends -->

### 242. 2026-12-24 afternoon about 1:57 PM CT, archive 37: "Michael's yes to the outage fix's extra effects and to the next release; the close-out stays at 2:45 (Thursday 2026-12-24, afternoon; received about 1:57 PM CT by `date` 14:57 Eastern), saved verbatim"

Builder's note (not Michael's words): In force: (1) the database outage fix of entry 240 stays with the effects its review found beyond the proposal: on normal days too, the worker does not wait for the database to save order updates, close-out results or timed-out stops; new entries are refused by the clock from a pause's time until the account is recorded flat; an alert, at most every 10 minutes, when order records cannot be saved; and, with a very slow database, a later sale of shares that fill after the account is flat. (2) The regular close-out stays at 2:45 PM CT (15 minutes before the close), Michael's answer after the 2:30 comparison of entry 235. In force until carried out: all twelve merged branches deployed as the next release through the off-hours checker from a clean copy before 8:00 AM CT Monday 2026-12-28, its rollback marker pointing to v81, the start row verified and the result sent to Michael. Monday's waits at the top of the handoff are one-time.

<!-- copy begins: Michael's words -->
Yes: I accept the outage fix's extra effects in item 1. Deploy all twelve branches as the next release through the off-hours checker from a clean copy before 8:00 AM CT Monday 2026-12-28, with its rollback marker pointing to v81. Verify the start row and send me the result. Keep the close-out at 2:45. Put Monday's waits at the top of the handoff. Record all of this in the decisions file.
<!-- copy ends -->

### 243. 2026-12-29 evening about 5:23 PM CT, archive 38: "New session: Michael's instructions (Tuesday 2026-12-29, evening; received about 5:23 PM CT by `date` 18:23 Eastern), saved verbatim"

Builder's note (not Michael's words): Items 1 and 2 were carried out on 2026-12-29 (group 2 PASS in round 1, live as v83), and item 3's proposal is `builds/c2-proposal-fill-wait-2026-12-29.md`, waiting for Michael's answer. As given: items 1 and 2, one group 2 batch (records and wording only, no change to trading, orders or protection) on its own branch, up to three rounds, stopping at a pass, then merged, pushed and deployed through the off-hours checker from a clean copy before 8:00 AM CT Wednesday 2026-12-30, or not deployed at all; `rollback-v82` is made first, at v82's deployed commit, and is the first rollback target from then on. What the batch sets stays in force as wording and records rules: the summary's lowest budget is that day's trading session's only, also after a restart; the refusals not listed are counted as other reasons; the closed trades line counts positions; `emergency_closeout` is stored; the part-fill alert has a bold headline with its content unchanged; the pause summary's next step gives the day's own deadline. Item 3 is a read-only proposal on the close-out's 3-second fill wait, money code, group 1, nothing built before Michael decides. Item 4: the 137 question (the summary's leftover lowest figure) is closed, with no further test. Item 5, the wrap-up, is one-time and not copied. Replaced in part (entry 244, 2026-12-29 evening): the first rollback target is now `rollback-v83`, then `rollback-v82`; item 3's proposal is answered.

<!-- copy begins: Michael's words -->
> 1. Build one batch on its own branch: group 2, records and wording only, no change to trading behavior.
> a. The daily summary's "lowest budget" shows the lowest figure from that day's trading session only, never a leftover from the previous evening's summary. It must stay correct if the worker restarts during the day.
> b. After the listed refusal reasons, the summary gives the number refused for other reasons, so the counts add up to the total.
> c. The summary's "Closed trades" line counts positions, not closing sales.
> d. The emergency close-out's record (emergency_closeout) is stored in the database.
> e. The part-fill alert has a bold headline with the detail below it in normal text, its content unchanged. The pause summary's "Next" line includes "(by 1:30 PM CT)", or the correct deadline if the day's differs.
> Up to three review rounds, stopping at a pass. The reviewer confirms that nothing in trading, orders or protection changes.
>
> 2. Deploy the batch if it passes: merge, run the full suite, push, then deploy through the off-hours checker from a clean copy before 8:00 AM CT Wednesday. First create the rollback-v82 marker at v82's deployed commit; it becomes the first rollback target. Check that Wednesday's stored limits and settings are the same before and after the deploy, and that the start row matches v82's settings. If the batch doesn't pass in time, don't deploy; v82 stays live.
>
> 3. While the reviews run, prepare a read-only proposal on the close-out's 3-second fill wait. Don't build it. Replay every close-out since 2026-12-14 from the stored rows and Alpaca's order history, including the 34 positions where the backup path started. Compare:
> - today's rule
> - the mid-day review's option: a sale that sold a piece in the last 1.6 s gets up to 2 more seconds in total before the cancel
> - the end-of-day review's option: a piece in the last 1 s, up to 1 more second
> - any simpler or better option you find
> For each, report:
> - how many sales our cancel would still cut off
> - worst and median time without a stop, time to last sale and time to confirmed flat
> - how many stuck sales would wait longer, and by how much
> - the effect on other positions waiting in the same close-out
> List the 9 positions that needed another sale one by one. Where it can't be known whether a sale would have finished, give the best and worst case, and mark what is measured and what is a guess. Also say which other sales use the same wait (flatten, the loss stop, the carried-position sale, the emergency close-out) and whether they should change, what limits the wait, the rough size of the build, and your recommendation. It is money code (group 1), so I decide before anything is built.
>
> 4. Close the "137" question. No further test is needed.
<!-- copy ends -->

### 244. 2026-12-29 evening about 6:08 PM CT, archive 39: "Michael's yes to the push and to the fill wait's extra time (Tuesday 2026-12-29, evening; received about 6:08 PM CT by `date` 19:08 Eastern), saved verbatim"

Builder's note (not Michael's words): Carried out on 2026-12-29 (both groups PASS in round 2, live as v84). In force: the close-out's fill wait gets extra time, only at the scheduled close-outs (the two pauses and the regular one, half days included) and the afternoon load window's: past the 3 seconds it goes on only while an unfinished sale has sold a piece in the last 1.6 seconds, at most 5 seconds after the last move was sent; the wake-up cap of entry 147 is 1,000 plus 20 a move for those close-outs only; `flatten`, the daily loss stop, the emergency close-out, the carried-position sale and a scheduled close-out's retries keep 3 seconds and the old cap; one stored row for each use. Money code group 1, the row and the briefs group 2. Item 5: deployed before 8:00 AM CT Wednesday 2026-12-30 only if both groups pass, otherwise after Wednesday's close; `rollback-v83` (at `d2a665c`) is the first rollback target from then on, then `rollback-v82`. Item 6: every close-out's review from Wednesday reports the extra time. Items 1 (the push, done) and 7 (the wrap-up) are one-time and not copied. The proposal is `builds/c2-proposal-fill-wait-2026-12-29.md`. Replaced in part (entry 245, 2026-12-30 evening): the first rollback target is now `rollback-v84`, then `rollback-v83`, then `rollback-v82`.

<!-- copy begins: Michael's words -->
> 2. Fill wait: yes, build your recommended option tonight, on its own branch. Group 1 for the code, group 2 for the new row and the review briefs.
> - The rule: when the 3-second fill wait ends, keep waiting only while at least one unfinished sale has sold a piece in the last 1.6 seconds. Never wait more than 5 seconds after the last move was sent. End at once when everything has sold, or when no unfinished sale has sold a piece in the last 1.6 seconds.
> - Where: only the scheduled close-outs (10:30, 12:30 and the regular one, half days included) and the afternoon load window's close-out. `flatten`, the daily loss stop, the emergency close-out and the carried-position sale keep today's 3 seconds. If a scheduled close-out's retries use the same wait, they also keep today's 3 seconds.
> - The wake-up cap for those close-outs only goes from 600 plus 20 a move to 1,000 plus 20 a move. Everywhere else it stays as it is.
> - Unchanged: the loss stop still ends the wait at once, no request is sent during the wait, and without live updates today's rule applies.
> - Leave the shared 3-second constant and everything calculated from it as they are (R1's limits included), unless the review shows one must follow the longer wait. If so, tell me what changed and why.
> - One stored row says when extra time was used: which close-out, how long, which stocks held it, and how it ended (all sold, no recent piece, the 5-second limit, the wake-up cap, or a sale that goes first).
> - Nothing else new in money code. Fixes to review findings within this scope don't need my yes; anything beyond it does.
>
> 3. Tests on the simulator must include at least:
> - a sale that finishes in the extra time, so no cancel goes out
> - a sale that sells a piece and then stalls
> - one slow sale beside stocks that have not started selling, whose stops stay on
> - pieces just inside and just outside 1.6 seconds
> - the 5-second limit with pieces still arriving
> - the loss stop firing during the extra time
> - live updates lost before and during the extra time
> - a burst of updates against the new cap
> - each excluded sale still using 3 seconds
> Also rebuild the DVN and WULF cases from Tuesday and show what the new rule does with each.
>
> 4. Review: up to three rounds per group, stopping at a pass. Use the time you have tonight, but don't rush a pass.
>
> 5. Deploy if both groups pass: merge, full suite and type check, push, then deploy through the off-hours checker from a clean copy before 8:00 AM CT Wednesday. First create rollback-v83 at v83's deployed commit (d2a665c); it becomes the first rollback target, then rollback-v82. Wednesday's stored limits and settings must be the same before and after, and the start row must match v83's settings apart from anything this build adds. If it doesn't pass in time, don't deploy: v83 trades Wednesday, and this ships Wednesday after the close.
>
> 6. Reviews from Wednesday: for every close-out, report whether extra time was used, how much, which stocks held it and how it ended, and whether our cancel still stopped a sale that was filling. List any sale that stalled during the extra time, with its time without a stop.
<!-- copy ends -->

### 245. 2026-12-30 evening about 4:25 PM CT, archive 40: "New session: Michael's instructions (Wednesday 2026-12-30, evening; received about 4:25 PM CT by `date` 17:25 Eastern), saved verbatim"

Builder's note (not Michael's words): Carried out on 2026-12-30 (group 1 PASS in round 1, group 2 in round 2, live as v85). In force: (1) the price reads for the 12:30 list also run while the first pause has its list and waits for `go` (group 1); they only read prices, the list rules, the preset, the number of reads, P1's 20 seconds (entries 235 and 236) and the retry limits are unchanged, and with no `go` before 12:30 today's behavior stays (a change there is a proposal only). It widens entry 169's answer 4, whose reads ran only after an empty or failed first list. (2) The missing-list alert names its true cause, a late `go` or a pause still on included (group 2), and any message the change makes untrue is corrected. (3) The tests named must exist. (5) Deployed before 8:00 AM CT Thursday 2026-12-31 only if both groups pass; `rollback-v84` (at `3503d3b`) is made first and is the first rollback target from then on. (6) The largest position is 500 dollars from Thursday 2026-12-31, as a stress test (the plan of entry 148, replacing entry 159's item 5); a read-only check that nothing assumes 250, no money code changed for it; Thursday's reviews report the five extra items. The start (reading, saving) and item 7 (the wrap-up) are one-time and not copied.

<!-- copy begins: Michael's words -->
> 1. The 12:30 list (group 1): yes, build it tonight on its own branch.
> - The 12:20 price reads for the 12:30 list also run while the first pause has its list and is waiting for my `go`. Reuse the existing path that already does this when the first pause's list was empty or failed.
> - They only read prices. They place no order, never end the pause, and never change or delay the 10:30 list that is waiting.
> - A `go` at any time between 12:20 and 12:30 still leaves session 3 with its list.
> - The list rules, the preset, the number of reads, the 20-second limit on the last good read (P1), and the retry limits and waits stay as they are.
> - If I send no `go` before 12:30, keep today's behavior, and tell me what that is. If you think it should change, propose it, don't build it.
> - Nothing else new. Fixes to review findings within this scope don't need my yes; anything beyond it does.
>
> 2. The missing-list alert (group 2), same release: when a late `go` or a pause still on is the cause, it says so instead of blaming "a restart or a late start". Any other cause keeps a true reason. Correct any other message this change makes untrue.
>
> 3. Tests on the simulator must include at least:
> - `go` before 12:20, at 12:25, and just before 12:30
> - no `go` by 12:30
> - `hold` sent during the first pause
> - a worker restart between 12:20 and 12:30
> - a failed first read, and a failed last read (P1)
> - the first pause's list empty or failed (the existing path, unchanged)
> - `load afternoon` during the first pause
> - a half day, with no second pause
> - the waiting 10:30 list unchanged after the new reads start
> Also rebuild Wednesday's case (`go` at 12:25:28) and show that session 3 gets a list.
>
> 4. Review: up to three rounds per group, stopping at a pass.
>
> 5. Deploy tonight if both groups pass: merge, full suite and type check, push (fetch first, "SECRET SCAN (push): clean"), then deploy through the off-hours checker from a clean copy before 8:00 AM CT Thursday. First create rollback-v84 at v84's deployed commit (3503d3b); it becomes the first rollback target. Before the deploy, confirm Thursday's stored record: approved, largest position 500, loss stop 500, 100 orders a minute, borrowing cap 1, bracket 1/2, exit pairs on, capped entries on, trail uncapped. It must be the same after the deploy, and the start row must match v84's settings. If it doesn't pass in time, don't deploy: v84 trades Thursday.
>
> 6. Position size: 500 dollars from Thursday is a stress test (my plan in entry 148). Before Thursday, check read only that nothing in the code, the alerts or the review briefs assumes 250. Tell me what you find; don't change money code for it. Thursday's reviews also report:
> - shares per position, and how many positions held one share
> - the number of sales and entries that filled in pieces
> - option Q cases
> - the most money in positions
> - close-out times, marked as not directly comparable with the 250-dollar days
<!-- copy ends -->

### 246. 2026-12-30 evening about 5:27 PM CT, archive 40: "Michael's yes to the pushes and the deploy, and his two decisions (Wednesday 2026-12-30, evening; received about 5:27 PM CT by `date` 18:27 Eastern), saved verbatim"

Builder's note (not Michael's words): In force: two open questions closed with no change. A `go` sent in about the last 5 seconds before 12:30 PM CT can be handled too late (commands are read once per 5-second pass) and then counts as no `go` by 12:30. The daily loss stop, when it fires in the first 3 seconds of a close-out, waits behind that close-out, as before; it ends only the extra time of entry 244. Both are off the list of open questions. Items 1, 2 and 4 (the pushes, the deploy of v85, the wrap-up) are one-time and not copied.

<!-- copy begins: Michael's words -->
> 3. My two decisions, for the decisions file:
> - A `go` in the last 5 seconds before 12:30: leave it as it is.
> - The loss stop during a close-out's first 3 seconds: leave it as it is. Close both questions.
<!-- copy ends -->

## Superseded

Not copied. Each is listed by its date, archive and heading, with what replaced it (the builder's wording).

- 2026-11-03 evening, archive 1: "Michael's confirmations (2026-11-03, evening)" | replaced by build-c2-log-archive-1.md, "Michael's decisions of 2026-11-13 (morning, after v21), saved verbatim" item 4 (load on accepted until 8:15 AM, the screen at 8:15); "Release of 2026-11-10: fixes A, B, C and the load-day changes", 2026-11-10 approval item 3 (the 75 dollar cap ends at the mid-day pause); the one-line-per-command wording restated in "Michael's decisions for the speed release (2026-11-05, evening)" item 6.
- 2026-11-13, archive 1: "Michael's decisions after the round 8 STOP AND FLAG (2026-11-13), saved verbatim" | replaced by build-c2-log-archive-1.md, "Michael's approval of the redesign (2026-11-14, about 5:00 PM), saved verbatim" (one shared request budget and one protection loop replace the per-feature allowances and timers; design builds/c2-redesign-2026-11-14.md sections 1 and 6.1): decision 2 replaced by its decision 2 (P1 before P2), decision 3 by its decision 3 (no give-back, nothing charged ahead), and fix (a)'s recheck timer cancel removed with the timers by part 2 (the loop); decisions 4 to 6 and the budget proposal request were one-time and spent
- 2026-11-14 night, archive 1: "Michael's rulings built on part 2 (2026-11-14, night)" | replaced by archive 1, "Michael's decisions (2026-11-17, about 8:25 AM), saved verbatim", decision 2 (stuck sales may use 60 of a shared 75, urgent work keeps its 15), which replaced the answer recorded here that ordinary stuck retries stop at 45 of the 60
- 2026-11-16 about 11:50 AM, archive 1: "Michael's ruling on item 2 and the afternoon plan (2026-11-16, about 11:50 AM), saved verbatim" | replaced by build-c2-log-archive-1.md, "Michael's change of direction (2026-11-16, about 6:15 PM, in the session), saved verbatim" (tonight's release ships without side-by-side sales; selling stays one at a time); the proposal request was one-time and became the speed proposal
- 2026-11-16 about 4:55 PM, archive 1: "Michael's answers on the round 4 blocker (2026-11-16, about 4:55 PM), saved verbatim" | replaced by build-c2-log-archive-1.md, "Michael's change of direction (2026-11-16, about 6:15 PM, in the session), saved verbatim" (tonight's release ships without side-by-side sales; selling stays one at a time)
- 2026-11-16 about 5:15 PM, archive 1: "Speed release, round 4 fixes on `speed-r4` (`4c8e688`, `249cad9`): headroom 120 brings the 30-position storms back to v24's level" | replaced by archive 1, "Michael's change of direction (2026-11-16, about 6:15 PM, in the session), saved verbatim" (side-by-side sales dropped, so the answer recorded here on a lone side-by-side sale's waits no longer applies)
- 2026-11-17 about 7:35 AM, archive 1: "Michael's answer on the stuck retries' ceiling (2026-11-17, about 7:35 AM), saved verbatim" | replaced by archive 1, "Michael's decisions (2026-11-17, about 8:25 AM), saved verbatim", decision 2 (stuck sales at 60 only within a shared 75, where urgent work keeps its 15)
- 2026-11-24 evening, archive 1: "Michael's answers of Tuesday 2026-11-24 (evening), saved verbatim" | replaced by archive 1, "Michael's decisions on the evening report (2026-11-24, about 6:45 PM CT), saved verbatim", item 1 (no change: the existing entry check covers it; the entry-id version dropped); item 2 here was a request for a proposal, answered there; his answer 6 of 2026-12-14 (night) listed its item 1 in force (as entry 188, a number now retired) and was corrected later that night by archive 24, entry 190 (the watch-by-entry-id change stays dropped)
- 2026-12-21 night about 9:15 PM CT, archive 34: "Michael's answer on paging part 2: R1, S2, C1 and the two tests, with a stop condition (Monday 2026-12-21, night; received about 9:15 PM CT by `date` 22:15 Eastern), saved verbatim" | replaced by archive 34, entry 219, "Michael's decision: paging part 2 shelved to the backlog, a full-page guard instead (Monday 2026-12-21, night; received about 9:18 PM CT by `date` 22:18 Eastern), saved verbatim" ("No to X, R1, S2 and C1. Shelve paging part 2"); it was entry 218

### Superseded in part

Entries above whose original also holds an item or clause that a later decision replaced. The replaced part is named in the entry's note; where it shares a line with an item in force, that line is copied whole.

- Entry 3, 2026-11-03 morning, archive 1: "Michael's decisions after round 7 (2026-11-03, morning)" | replaced in part by "Michael's decisions of 2026-11-13 (morning, after v21), saved verbatim" item 3 ("The retry rule: confirmed, a maximum number of tries or a maximum rate, always with backoff. Bring the older loops you found (the close-out retry, the database retries) into line in tonight's build."): "Back off only on a rate-limit error from Alpaca" (refused sales now back off from 5 s, doubling to 30 s, in risk.ts)
- Entry 6, 2026-11-03 afternoon, archive 1: "Michael's approval of load mode (2026-11-03, afternoon)" | replaced in part by Decision 3: build-c2-log-archive-1.md, "Release of 2026-11-10: fixes A, B, C and the load-day changes", Michael's approval of 2026-11-10 evening item 3 (the cap and 150 ceiling end at the mid-day pause; it says it replaces the rule that kept the 75 dollar cap all day); also its item 2 (window to 10:30, not 9:00). Decision 1: "Michael's decisions for the speed release (2026-11-05, evening)" item 1 (live order updates first, timers only as backstops, all days) and "Michael's decisions of 2026-11-13 (morning, after v21), saved verbatim" item 2 (with live updates down, check every 10 seconds, not 30)
- Entry 7, 2026-11-03 afternoon, archive 1: "Michael's decision after the load mode review (2026-11-03, afternoon)" | replaced in part by Item 2: build-c2-log-archive-1.md, "Release of 2026-11-10: fixes A, B, C and the load-day changes", Michael's approval of 2026-11-10 evening item 3 (after the mid-day pause a load day turns normal; replaces the all-day 75 dollar cap)
- Entry 8, 2026-11-04 evening, archive 1: "Michael's decisions after the Wednesday review (2026-11-04, evening)" | replaced in part by Fix 1 only: "Michael's decisions for the speed release (2026-11-05, evening)" item 3 (sell 3 seconds after the stop is cancelled), itself replaced by A4 in "Release of 2026-11-12 (built 2026-11-11, night)" (a fresh stop at once, BARE_GRACE_MS 0), both in build-c2-log-archive-1.md
- Entry 9, 2026-11-04 evening, archive 1: "Release B (built 2026-11-04, evening; code only, not deployed)" | replaced in part by Item 5: build-c2-log-archive-1.md, "Michael's decisions for the speed release (2026-11-05, evening)" item 2 (remove the load-day 60 second time limit). Item 3 partly: the same decision's item 4 (load-day limit entries, take-profit width chosen by replay) and "Michael's approval of the speed release (2026-11-16, about 1 PM), saved verbatim" item 3a (entries at the price seen plus 1 cent, load days); live updates later made the first source on all days (speed release item 1)
- Entry 10, 2026-11-05 evening, archive 1: "Michael's decisions for the speed release (2026-11-05, evening)" | replaced in part by Item 3, the 3 second wait: build-c2-log-archive-1.md, "Release of 2026-11-12 (built 2026-11-11, night)", A4 (BARE_GRACE_MS 0, a fresh stop at once; the deploy post says the 3 second wait is gone). Item 4 partly: "Michael's approval of the speed release (2026-11-16, about 1 PM), saved verbatim" item 3a (load-day entries at the price seen plus 1 cent, not at or below it); "Michael's decisions after the Friday review (2026-11-06, after the close)" item 5 ("Load days only: raise the orders-a-minute ceiling to 150 (Michael's ruling). Normal days stay at 100."): item 5's 100 a minute ceiling on load days
- Entry 11, 2026-11-05 evening, archive 1: "Michael's ruling on the load-day pass rule (2026-11-05, evening; no code changes)" | replaced in part by The threshold lines only: build-c2-log-archive-1.md, "Michael's decisions after the Friday review (2026-11-06, after the close)" (pass rule: highest accepted orders a minute reported; holds if no rate-limit errors, remaining never below the reserve in force, no safety sale delayed, close-out flat), quoted by builds/daily-review-brief.md; "Michael's decisions after the Friday review (2026-11-06, after the close)" item 5 ("Load days only: raise the orders-a-minute ceiling to 150 (Michael's ruling). Normal days stay at 100."): "the 100 a minute ceiling" against which refused orders count, on load days (150 there)
- Entry 12, 2026-11-06 after the close, archive 1: "Michael's decisions after the Friday review (2026-11-06, after the close)" | replaced in part by Item 7: build-c2-log-archive-1.md, "Michael's decisions after the scaled reserve's round 4 (2026-11-07, early morning)" ("Drop the scaling", reserve fixed at 80 for good); build-c2-log-archive-1.md, "Release of 2026-11-10: fixes A, B, C and the load-day changes", Michael's approval of 2026-11-10 evening item 3 (after the mid-day pause a load day turns normal: the 75 dollar cap and the 150 a minute ceiling end): item 5's 150 ceiling now lasts only until the mid-day pause; archive 24, entry 187 item 8 ("Drop the 3 s sale measurement."): item 3 whole (the 3 second sale measurement)
- Entry 14, 2026-11-07 early morning, archive 1: "Michael's decisions after the scaled reserve's round 4 (2026-11-07, early morning)" | replaced in part by "Michael's decisions (2026-11-17, about 9:10 AM), saved verbatim", his answer "Free to 75" (the loss stop's re-sells use the whole shared 75): the request to propose raising the retry's budget above 60 a minute
- Entry 17, 2026-11-09 evening, archive 1: "Release 1, group 1 review round 1 (2026-11-09, evening): CHANGES REQUIRED. Group 2 round 1: CHANGES REQUIRED. Fixed." | replaced in part by "Michael's approval of the redesign (2026-11-14, about 5:00 PM), saved verbatim" (decision 1, a shared request budget of 60 a minute and 15 in any 5 seconds, and change A), then "Michael's decisions (2026-11-17, about 8:25 AM), saved verbatim", decision 2 (stuck sales at 60 a minute within a shared budget of 75): the stuck-retry allowance of its own (40 a minute; its 15 in 5 seconds now the shared budget's)
- Entry 18, 2026-11-09 evening, archive 1: "Michael's decision after release 1's STOP AND FLAG (2026-11-09, evening), and the fix" | replaced in part by "Michael's approval of the redesign (2026-11-14, about 5:00 PM), saved verbatim" (decision 1, a shared request budget of 60 a minute and 15 in any 5 seconds, and change A), then "Michael's decisions (2026-11-17, about 8:25 AM), saved verbatim", decision 2 (stuck sales at 60 a minute within a shared budget of 75): the figures "still 40 a minute and 15 in 5 seconds"
- Entry 19, 2026-11-09 night, archive 1: "Release 2, review round 1 fixes (2026-11-09, night; branch `midday-cycle`)" | replaced in part by "Michael's approval of the redesign (2026-11-14, about 5:00 PM), saved verbatim" (decision 1, a shared request budget of 60 a minute and 15 in any 5 seconds, and change A): change A lets close-out retries (P1 tries) go below the reserve of 80, down to a floor of 20, replacing "never below the reserve of 80"; "Michael's decisions of 2026-11-13 (morning, after v21), saved verbatim" item 3 ("The retry rule: confirmed, a maximum number of tries or a maximum rate, always with backoff. Bring the older loops you found (the close-out retry, the database retries) into line in tonight's build."): the fixed "every 20 seconds" (20 s is now the first wait; the mid-day retries wait longer while nothing sells, at most 60 s)
- Entry 26, 2026-11-11 about 9:40 PM, archive 1: "Summary fix release (2026-11-11, night; Fly release v18)" | replaced in part by The round count only: CLAUDE.md, "Change (Michael, 2026-12-14, about 8:30 AM CT; word for word)": each group runs until its first PASS, at most three rounds, replacing never fewer than 3 review rounds; archive 24, entry 187 item 9 ("Change the build and review deadline in the docs from 7:30 AM to 8:00 AM CT, matching the off-hours checker."): the 7:30 AM time
- Entry 27, 2026-11-11 about 10:15 PM, archive 1: "Release of 2026-11-12 (built 2026-11-11, night)" | replaced in part by Partly, A4 for remainders: build-c2-log-archive-1.md, "Michael's approval of the exit pair (2026-11-21, Saturday afternoon), saved verbatim" item 1 ((a) the original take-profit price, which updates his November 12 ruling for remainders, when exit pairs are on); the remainder rechecks were changed by "Michael's change to the remainder rechecks (2026-11-13, evening), saved verbatim"
- Entry 28, 2026-11-12 about 12:30 PM, archive 1: "Release of 2026-11-12, afternoon (Michael's request of about 12:30 PM; built 12:30 to about 1:10 PM, not deployed during market hours)" | replaced in part by The deploy ruling only: build-c2-log-archive-1.md, "Michael's rulings of 2026-11-12, afternoon (on tonight's proposals), saved verbatim", D (flat with the stop flag on kept permanently, no time-of-day conditions, a written yes in market hours)
- Entry 30, 2026-11-13 about 12:50 AM, archive 1: "Michael's decisions of 2026-11-13 (about 12:50 AM, on the stopped night release), saved verbatim" | replaced in part by Partly, the reason in item 4 (remainders have no take-profit by design): build-c2-log-archive-1.md, "Michael's approval of the exit pair (2026-11-21, Saturday afternoon), saved verbatim" item 1 (remainders get the original take-profit price when exit pairs are on); the 15 second reading itself stands
- Entry 33, 2026-11-13 afternoon, archive 1: "Michael's additions to the weekend build (2026-11-13, afternoon), saved verbatim" | replaced in part by item 1's recheck steps changed by "Michael's change to the remainder rechecks (2026-11-13, evening)" (then every 2 s up to 30 s), and its backup follow-up syncs were replaced by the redesign's list-lag looks: build-c2-log-archive-1.md, "Michael's approval of the redesign (2026-11-14, about 5:00 PM), saved verbatim" (one shared request budget and one protection loop replace the per-feature allowances and timers; design builds/c2-redesign-2026-11-14.md sections 1 and 6.1)
- Entry 34, 2026-11-13 evening, archive 1: "Michael's change to the remainder rechecks (2026-11-13, evening), saved verbatim" | replaced in part by the stuck-retry allowance it charged was removed by the shared budget (list-lag looks became P2 work inside it): build-c2-log-archive-1.md, "Michael's approval of the redesign (2026-11-14, about 5:00 PM), saved verbatim" (one shared request budget and one protection loop replace the per-feature allowances and timers; design builds/c2-redesign-2026-11-14.md sections 1 and 6.1)
- Entry 36, 2026-11-14 about 5:00 PM, archive 1: "Michael's approval of the redesign (2026-11-14, about 5:00 PM), saved verbatim" | replaced in part by decision 1 (60 a minute) raised to a shared 75 with stuck retries at 60 by build-c2-log-archive-1.md, "Michael's answer on the stuck retries' ceiling (2026-11-17, about 7:35 AM)" and "Michael's decisions (2026-11-17, about 8:25 AM)" decision 2 (stuck retries 60 of a shared 75); the deploy timing replaced by "Michael's decision of 2026-11-15 (Sunday night): deploy the redesign tonight"; "Michael's decisions from Monday's end-of-day review and Tuesday's mid-day review (2026-11-24, about 11:50 AM CT), saved verbatim" item 3 ("Close-out time: set it back to 2:45 PM permanently."): B's 2:55 (the end-of-day close-out is at 2:45 PM; "from 2:58 PM Central it is never refused" stands)
- Entry 38, 2026-11-14 night, archive 1: "Michael's rulings, round 2 (a5e4b86): group 1 CHANGES REQUIRED, Michael's answer, and fixes" | replaced in part by the figures (45, 35) changed with build-c2-log-archive-1.md, "Michael's answer on the stuck retries' ceiling (2026-11-17, about 7:35 AM)" and "Michael's decisions (2026-11-17, about 8:25 AM)" decision 2 (stuck retries 60 of a shared 75); the hold itself was kept (P2 held while a stuck retry waits, per the 60 of 75 build notes)
- Entry 39, 2026-11-15 about 9 PM, archive 1: "Michael's approval of 2026-11-15 (Sunday, about 9 PM), saved verbatim" | replaced in part by its deploy timing (with the redesign at Monday's mid-day pause) replaced by "Michael's decision of 2026-11-15 (Sunday night): deploy the redesign tonight"
- Entry 40, 2026-11-16 about 10:45 AM, archive 1: "Michael's mid-day build request (2026-11-16, about 10:45 AM), saved verbatim" | replaced in part by item 2 (side-by-side missing-exit sales) replaced by "Michael's ruling on item 2 and the afternoon plan (2026-11-16, about 11:50 AM)" and then dropped by build-c2-log-archive-1.md, "Michael's change of direction (2026-11-16, about 6:15 PM, in the session), saved verbatim" (tonight's release ships without side-by-side sales; selling stays one at a time)
- Entry 42, 2026-11-16 about 1 PM, archive 1: "Michael's approval of the speed release (2026-11-16, about 1 PM), saved verbatim" | replaced in part by rulings 1, 4 and 5 (the 1-second pass and 6 s order check, the 20 s view, the four stuck-retry items) and the answer never shipped: build-c2-log-archive-1.md, "Tonight's release without side-by-side (`speed-nosbs`)" (Michael's answer of about 7:15 PM: if worse than v24, no deploy, Tuesday runs on v24), "Michael's night build request (2026-11-16, about 8:50 PM, in the session), saved verbatim" (new branch on v24, none of the speed code) and "Michael's decisions (2026-11-17, about 9:10 AM)" decision 2 (stack frozen except bug fixes); only ruling 3 was ported (v28); ruling 6 (side-by-side) dropped by build-c2-log-archive-1.md, "Michael's change of direction (2026-11-16, about 6:15 PM, in the session), saved verbatim" (tonight's release ships without side-by-side sales; selling stays one at a time)
- Entry 43, 2026-11-16 afternoon, archive 1: "Michael's answers on the speed release questions (2026-11-16, afternoon), saved verbatim" | replaced in part by answers 3 and 5 concern speed-branch code that never shipped: build-c2-log-archive-1.md, "Tonight's release without side-by-side (`speed-nosbs`)" (Michael's answer of about 7:15 PM: if worse than v24, no deploy, Tuesday runs on v24), "Michael's night build request (2026-11-16, about 8:50 PM, in the session), saved verbatim" (new branch on v24, none of the speed code) and "Michael's decisions (2026-11-17, about 9:10 AM)" decision 2 (stack frozen except bug fixes); only ruling 3 was ported (v28); answer 4 (close-out retries stay at 60) restated under the 75 budget by "Michael's instruction (2026-11-17, about 9:50 AM)"
- Entry 47, 2026-11-16 about 8:50 PM, archive 1: "Michael's night build request (2026-11-16, about 8:50 PM, in the session), saved verbatim" | replaced in part by item 3 (first tries paced) dropped by "Michael's morning decisions (2026-11-17, about 5:05 AM, in the session), saved verbatim" decision 3; item 4's 2:45 test value later confirmed for good by "Michael's decisions from Monday's end-of-day review and Tuesday's mid-day review (2026-11-24, about 11:50 AM CT)" item 3
- Entry 57, 2026-11-18 about 11:00 AM, archive 1: "Michael's decision on the moved take-profit (2026-11-18, about 11:00 AM CT), saved verbatim" | replaced in part by the 3 cent margin replaced by "Michael's decisions from the Thursday 2026-11-19 end-of-day review" A (2 cents); the price (bid minus 1 cent) replaced by build-c2-log-archive-10.md, "New session: Michael's instructions (Tuesday 2026-12-08, about 4:05 PM CT), saved verbatim", item 1 (P-all: every close-out move priced at the stop plus 2 cents whatever the quote's age), with its reach kept by "Michael's answers to the \"Waiting on you\" list (Tuesday 2026-12-08, received by 7:14 PM CT by `date`), saved verbatim" answers 3 and 4; the older pricing stays in the code, dormant behind the switch MOVE_PRICE_ALL_AT_FLOOR (on); build-c2-log-archive-10.md, "Michael's answers to the "Waiting on you" list (Tuesday 2026-12-08, received by 7:14 PM CT by `date`), saved verbatim" item 2 ("Fill wait: change it from 2 s to 3 s."): the 2 s fill wait ("no fill within 2 s", "wait up to 2 s", sales "up to about 2 s later"), now 3 s (moved-take-profit.ts MOVE_FILL_WAIT_MS = 3_000)
- Entry 57, 2026-11-18 about 11:00 AM, archive 1: "Michael's decision on the moved take-profit (2026-11-18, about 11:00 AM CT), saved verbatim" | replaced in part by archive 39, entry 244, "Michael's yes to the push and to the fill wait's extra time (Tuesday 2026-12-29, evening; received about 6:08 PM CT by `date` 19:08 Eastern), saved verbatim" (item 2): the fill wait's end at 3 s, for the scheduled close-outs' and the afternoon load window's first tries only (extra time while an unfinished sale sold a piece in the last 1.6 s, at most 5 s after the last move was sent)
- Entry 58, 2026-11-18 about 12:45 PM, archive 1: "The moved take-profit build (2026-11-18, afternoon), branch `moved-tp-2026-11-18`" | replaced in part by build-c2-log-archive-10.md, "Michael's answers to the "Waiting on you" list (Tuesday 2026-12-08, received by 7:14 PM CT by `date`), saved verbatim" item 2 ("Fill wait: change it from 2 s to 3 s."): "flat about 2 s later" (now up to about 3 s)
- Entry 58, 2026-11-18 about 12:45 PM, archive 1: "The moved take-profit build (2026-11-18, afternoon), branch `moved-tp-2026-11-18`" | replaced in part by archive 39, entry 244, "Michael's yes to the push and to the fill wait's extra time (Tuesday 2026-12-29, evening; received about 6:08 PM CT by `date` 19:08 Eastern), saved verbatim" (item 2): "flat about 2 s later" (then up to about 3 s), for the scheduled close-outs' and the afternoon load window's first tries only (now up to about 5 s)
- Entry 61, 2026-11-19 about 11:15 AM, archive 1: "Michael's request of 2026-11-19 (about 11:15 AM CT), saved verbatim" | replaced in part by the 5 s and 2 s stale limits were replaced in this same section by Michael's answer (option 4: quotes up to 30 s), and that quote-age rule by build-c2-log-archive-10.md, "New session: Michael's instructions (Tuesday 2026-12-08, about 4:05 PM CT), saved verbatim", item 1 (P-all: every close-out move priced at the stop plus 2 cents whatever the quote's age), with its reach kept by "Michael's answers to the \"Waiting on you\" list (Tuesday 2026-12-08, received by 7:14 PM CT by `date`), saved verbatim" answers 3 and 4; the older pricing stays in the code, dormant behind the switch MOVE_PRICE_ALL_AT_FLOOR (on)
- Entry 69, 2026-11-23 about 12:45 PM, archive 1: "Michael's trial and mid-day decisions (2026-11-23, about 12:45 PM CT), saved verbatim" | replaced in part by item 4 (exclude ptest- orders from the 5-minute lines) restated and widened by "Michael's decisions from Monday's end-of-day review and Tuesday's mid-day review (2026-11-24, about 11:50 AM CT)" item 7
- Entry 70, 2026-11-23 about 1:20 PM, archive 1: "Michael's answer on the cancel times and the close-out time (2026-11-23, about 1:20 PM CT), saved verbatim" | replaced in part by the close-out time fallback superseded by "Michael's decisions from Monday's end-of-day review and Tuesday's mid-day review (2026-11-24, about 11:50 AM CT)" item 3
- Entry 71, 2026-11-24 about 11:50 AM and 12:05 PM, archive 1: "Michael's decisions from Monday's end-of-day review and Tuesday's mid-day review (2026-11-24, about 11:50 AM CT), saved verbatim" | replaced in part by item 2 and its 10 s trade-age answer (move priced from the latest trade) replaced by build-c2-log-archive-10.md, "New session: Michael's instructions (Tuesday 2026-12-08, about 4:05 PM CT), saved verbatim", item 1 (P-all: every close-out move priced at the stop plus 2 cents whatever the quote's age), with its reach kept by "Michael's answers to the \"Waiting on you\" list (Tuesday 2026-12-08, received by 7:14 PM CT by `date`), saved verbatim" answers 3 and 4; the older pricing stays in the code, dormant behind the switch MOVE_PRICE_ALL_AT_FLOOR (on); the answer "Not-flat, no mention" (at most once per 30 minutes, no mention) replaced for days with no session by build-c2-log-archive-15.md, "New session: Michael's instructions (Saturday 2026-12-12, evening), saved verbatim" items 1 to 3 (growing retry waits; one alert when failures start and one when they clear, a reminder at most every 6 hours), then for trading days outside market hours too by build-c2-log-archive-16.md, "Michael's answers on scope and alerts (Saturday 2026-12-12, evening), saved verbatim" ("All outside hours", "Same as no-session days", and on the alert cadence "Option 2. This covers only alerts about the check failing."), and its "no mention" for the 7:25 AM alert by "Michael's answers on the wrap-up (Saturday 2026-12-12, evening), saved verbatim" item 1 ("The 7:25 AM alert's @-mention: accepted, keep it.")
- Entry 74, 2026-11-25 about 11:30 AM, archive 1: "Michael's decisions from Wednesday's mid-day review (2026-11-25, about 11:30 AM CT), saved verbatim" | replaced in part by item 3 held by build-c2-log-archive-1.md, "Michael's answers of 2026-11-27 (afternoon), saved verbatim" (item 3 held, option (d); also CLAUDE.md standing rulings); item 4 (move priced from the latest trade when the quote is over 30 s old) replaced by build-c2-log-archive-10.md, "New session: Michael's instructions (Tuesday 2026-12-08, about 4:05 PM CT), saved verbatim", item 1 (P-all: every close-out move priced at the stop plus 2 cents whatever the quote's age), with its reach kept by "Michael's answers to the \"Waiting on you\" list (Tuesday 2026-12-08, received by 7:14 PM CT by `date`), saved verbatim" answers 3 and 4; the older pricing stays in the code, dormant behind the switch MOVE_PRICE_ALL_AT_FLOOR (on)
- Entry 75, 2026-11-25 about 2:45 PM and 3:15 PM, archive 1: "Item 3: built, Michael's answers, in review (2026-11-25, afternoon)" | replaced in part by item 3's deploy replaced by the hold in build-c2-log-archive-1.md, "Michael's answers of 2026-11-27 (afternoon), saved verbatim" (item 3 held, option (d); also CLAUDE.md standing rulings)
- Entry 90, 2026-11-30 about 9:50 PM CT, archive 2: "Michael's answers on the pause option, 5a and the lookups (2026-11-30, about 9:50 PM CT), saved verbatim" | replaced in part by Item 3: "Michael's answers on the wider 20 s rule and the lookups' class (2026-11-30, about 9:55 PM CT)" item 2 (neither kind of lookup reserves from the 75); item 2 widened by the same section's item 1
- Entry 92, 2026-11-30 about 10:40 PM CT, archive 2: "Michael's overnight instructions (2026-11-30, about 10:40 PM CT), saved verbatim" | replaced in part by Item 4's first two bullets (20 s pace after a partial take-profit; the fallback accepted) were replaced by "Michael's answers to the six trail questions (2026-12-01, about 5:10 AM CT)" items 3 (leave it at up to 60 s) and 2 (fallback Infinity); its fourth bullet (no cap above 150 a minute) is restated there as item 5
- Entry 93, 2026-12-01 about 5:10 AM CT, archive 2: "Michael's answers to the six trail questions (2026-12-01, about 5:10 AM CT), saved verbatim" | replaced in part by build-c2-log-archive-3.md, "Michael's answers on the sale line, the additions and the end-of-day review (2026-12-01, about 4:25 PM CT), saved verbatim" item 1 ("Sale line: (c). Once a loss is shown, do not ask Alpaca about the raised stop; protect at once from the stored raised price."): item 1's 1 s limit (the lookup and its timer are gone)
- Entry 95, 2026-12-01 about noon CT, archive 3: "Michael's answers on the trail, the trial rerun, the reviews and the waits (2026-12-01, about noon CT), saved verbatim" | replaced in part by Item 4 (rerun K7, K9 and K8's sale) was replaced by build-c2-log-archive-4.md "Michael's decisions on the trial rerun and the next proposal (2026-12-02, about 11:20 AM CT)" item 1 (trial rerun shelved); build-c2-log-archive-3.md, "Michael's answers on the sale line, the additions and the end-of-day review (2026-12-01, about 4:25 PM CT), saved verbatim" item 1 ("Sale line: (c). Once a loss is shown, do not ask Alpaca about the raised stop; protect at once from the stored raised price."): item 2 (the 1 s limit whose remainder it accepts was removed)
- Entry 98, 2026-12-01 about 2:25 PM CT, archive 3: "Michael's answers on the trail's four questions and the scans (2026-12-01, about 2:25 PM CT), saved verbatim" | replaced in part by Item 1 (sale line decided later, code kept as is) was replaced by "Michael's answers on the sale line, the additions and the end-of-day review (2026-12-01, about 4:25 PM CT)" item 1 (choice (c))
- Entry 101, 2026-12-01 about 9:40 PM CT, archive 3: "Michael's answers on round 10 and the review standard (2026-12-01, about 9:40 PM CT), saved verbatim" | replaced in part by build-c2-log-archive-4.md, "Michael's decisions on the trial rerun and the next proposal (2026-12-02, about 11:20 AM CT), saved verbatim" item 1 ("Trial rerun: shelved. K8 (stop-only raise) and K9 (exit pair raise) are dropped, since neither design is in use."): item 5
- Entry 104, 2026-12-02 about 7:10 AM CT, archive 3: "New session: Michael's instructions (Wednesday 2026-12-02, about 7:10 AM CT), saved verbatim" | replaced in part by Item 1 (state the model, effort and Advisor) was dropped by "Michael's answer on round 18 (2026-12-02, about 7:45 AM CT)" item 4
- Entry 107, 2026-12-02 about 12:15 PM CT, archive 4: "Michael's decision on slow-fill stops (2026-12-02, about 12:15 PM CT), saved verbatim" | replaced in part by Item 4's option C paper test was dropped by build-c2-log-archive-8.md "New session: Michael's instructions (Monday 2026-12-07, about 7:55 PM CT)" item 2 (piece B dropped; live answer accepted), and capped partials now cancel the unfilled rest (same section, item 2d)
- Entry 111, 2026-12-02 evening, archive 5: "New session: Michael's instructions (Wednesday 2026-12-02, evening), saved verbatim" | replaced in part by Item 3b's cheap-stock stop rounding was settled as "no change" by "Michael's decisions and handoff request (2026-12-02, about 9:05 PM CT)" item 3; the "never fewer than 3 review rounds" line is replaced by build-c2-log-archive-21.md "Michael's decisions of 2026-12-14 (about 8:30 AM CT), saved verbatim" item 1
- Entry 112, 2026-12-02 about 9:05 PM CT, archive 5: "Michael's decisions and handoff request (2026-12-02, about 9:05 PM CT), saved verbatim" | replaced in part by capped entries, built on 2026-12-03 ("Michael's decisions and today's priority (2026-12-03, about 10:05 AM CT)" item 6 and "Michael's answers on capped entries, option C and the wider universe (2026-12-03, about 11:05 AM CT)"): item 2's "Entry slippage: no change now. For the strategy phase, a capped (limit) entry after the slow-fill paper test"
- Entry 113, 2026-12-02 night, archive 5: "New session: Michael's instructions (Wednesday 2026-12-02, night), saved verbatim" | replaced in part by The order line's "never fewer than 3 review rounds" is replaced by build-c2-log-archive-21.md "Michael's decisions of 2026-12-14 (about 8:30 AM CT), saved verbatim" item 1
- Entry 117, 2026-12-03 about 9:15 AM CT, archive 5: "Michael's decisions on folder safety stage 1 and v51 (2026-12-03, about 9:15 AM CT), saved verbatim" | replaced in part by Item 1 (apply 8f267f3 with one group 2 round on the time-limit fix) was replaced by "Michael's decisions and today's priority (2026-12-03, about 10:05 AM CT)" item 1 (apply 1879209, no more rounds)
- Entry 119, 2026-12-03 about 11:05 AM CT, archive 5: "Michael's answers on capped entries, option C and the wider universe (2026-12-03, about 11:05 AM CT), saved verbatim" | replaced in part by Capped item 3 (partly filled at the time limit keeps working) was replaced by build-c2-log-archive-8.md "New session: Michael's instructions (Monday 2026-12-07, about 7:55 PM CT)" item 2d ("This replaces my Dec 3 answer 3"); the wider-universe re-screen is restated and extended to every pause by build-c2-log-archive-7.md "New session: Michael's instructions (Sunday 2026-12-06, about 12:30 PM CT)" item 2A; for live trading the wait and cushion are to change (build-c2-log-archive-13.md "Michael's decision for live trading: capped entries"), paper unchanged; the list size setting gained a maximum (50, 30 on paper) in build-c2-log-archive-17.md "New session: Michael's instructions (Sunday 2026-12-13, morning), saved verbatim" item 5, default still 25 per CLAUDE.md
- Entry 124, 2026-12-03 about 5:20 PM CT, archive 5: "Michael's answers on the capped-entries points (2026-12-03, about 5:20 PM CT), saved verbatim" | replaced in part by Item 4 (a partly filled capped entry after stop keeps working) was replaced by build-c2-log-archive-8.md "New session: Michael's instructions (Monday 2026-12-07, about 7:55 PM CT)" item 2d (cancel the unfilled rest, protect the bought shares)
- Entry 125, 2026-12-03 about 5:45 PM CT, archive 5: "Capped entries: round 1 verdicts and Michael's choices (written 5:38 PM CT by `date`)" | replaced in part by Only choice 1's handling of a partly filled entry ("do not cancel; keep it working") was replaced, by build-c2-log-archive-8.md "New session: Michael's instructions (Monday 2026-12-07, about 7:55 PM CT)" item 2d (cancel the unfilled rest and protect the bought shares)
- Entry 130, 2026-12-03 about 6:55 PM CT, archive 5: "Capped entries: round 2 verdicts and Michael's race-fix choice (written 7:24 PM CT by `date`)" | replaced in part by Partly replaced by build-c2-log-archive-8.md "New session: Michael's instructions (Monday 2026-12-07, about 7:55 PM CT)" item 2d, which "replaces the race fix's sale for that case" (a capped entry partly filled at the 5 s limit is kept and protected with a fresh stop)
- Entry 133, 2026-12-04 about 7:35 AM CT, archive 6: "Friday's piece: round 1 verdicts, Michael's choice, round 2 (written 8:18 AM CT by `date`)" | replaced in part by build-c2-log-archive-6.md, "Michael's instructions (Friday 2026-12-04, about 8:50 AM CT), saved verbatim" item 1 ("At most one alert per stock every 10 minutes: OK."): "one alert per symbol per sale" (sells.ts INVALID_FREE_COUNT_ALERT_GAP_MS = 10 minutes)
- Entry 134, 2026-12-04 about 8:50 AM CT, archive 6: "Michael's instructions (Friday 2026-12-04, about 8:50 AM CT), saved verbatim" | replaced in part by Item 4's alert backoff is capped by "Michael's instructions (Friday 2026-12-04, about 9:40 AM CT)" item 1
- Entry 138, 2026-12-06 about 12:30 PM CT, archive 7: "New session: Michael's instructions (Sunday 2026-12-06, about 12:30 PM CT), saved verbatim" | replaced in part by Piece B (2B, the option C trial) was dropped by build-c2-log-archive-8.md "New session: Michael's instructions (Monday 2026-12-07, about 7:55 PM CT)" item 2; the pause re-screens have later optional modes (list time, trend list) decided in build-c2-log-archive-17.md and -18.md, switched on since 2026-12-18 (entries 207 and 215); the list size gained a maximum (50, 30 on paper) in build-c2-log-archive-17.md "New session: Michael's instructions (Sunday 2026-12-13, morning), saved verbatim" item 5
- Entry 139, 2026-12-07 about 7:55 PM CT, archive 8: "New session: Michael's instructions (Monday 2026-12-07, about 7:55 PM CT), saved verbatim" | replaced in part by build-c2-log-archive-9.md, "New session: Michael's instructions (Tuesday 2026-12-08, about 7:28 AM CT), saved verbatim" item c ("Piece a (close-out speed): "a few seconds" becomes 3 seconds."), then build-c2-log-archive-10.md, "New session: Michael's instructions (Tuesday 2026-12-08, about 4:05 PM CT), saved verbatim" item 1 ("P-all: every close-out move is priced at the stop plus 2 cents, whatever the quote's age"): item 2a's quote age of "a few seconds" and its "a fresh bid keeps the bid less 1 cent" (dormant behind the P-all switch)
- Entry 140, 2026-12-08 about 7:28 AM CT, archive 9: "New session: Michael's instructions (Tuesday 2026-12-08, about 7:28 AM CT), saved verbatim" | replaced in part by Partly: 2c's quote-age rule does not apply while the P-all switch is on (build-c2-log-archive-10.md, 'New session: Michael's instructions (Tuesday 2026-12-08, about 4:05 PM CT), saved verbatim', item 1); option P is unchanged when the switch is off, so it is not replaced
- Entry 143, 2026-12-08 by 7:14 PM CT, archive 10: "Michael's answers to the "Waiting on you" list (Tuesday 2026-12-08, received by 7:14 PM CT by `date`), saved verbatim" | replaced in part by Item 1's fallback (Michael running the push with '!') is replaced by 'Michael's correction on the push (Tuesday 2026-12-08, evening), saved verbatim' (build-c2-log-archive-10.md) and CLAUDE.md 'Pushes (Michael, 2026-12-09)': CC does every push; 'at least 3 rounds each' by build-c2-log-archive-21.md, 'Michael's decisions of 2026-12-14 (about 8:30 AM CT), saved verbatim' (2026-12-14), item 1, and CLAUDE.md's standing rule: up to three rounds per group, stopping at the first pass
- Entry 143, 2026-12-08 by 7:14 PM CT, archive 10: "Michael's answers to the "Waiting on you" list (Tuesday 2026-12-08, received by 7:14 PM CT by `date`), saved verbatim" | replaced in part by archive 39, entry 244, "Michael's yes to the push and to the fill wait's extra time (Tuesday 2026-12-29, evening; received about 6:08 PM CT by `date` 19:08 Eastern), saved verbatim" (item 2): item 2's 3 s fill wait, for the scheduled close-outs' and the afternoon load window's first tries only (extra time up to 5 s; the shared 3-second constant stays)
- Entry 144, 2026-12-08 evening, archive 10: "Michael's answer on the wake-up cap and the push (Tuesday 2026-12-08, evening), saved verbatim" | replaced in part by The push paragraph (switching auto mode off for the push) is replaced by 'Michael's correction on the push (Tuesday 2026-12-08, evening), saved verbatim' (build-c2-log-archive-10.md): auto mode stays on, always; the raise itself is settled by 'Michael's decision on the cap (Tuesday 2026-12-08, evening), saved verbatim' (same archive)
- Entry 147, 2026-12-08 evening, archive 10: "Michael's decision on the cap (Tuesday 2026-12-08, evening), saved verbatim" | replaced in part by archive 39, entry 244, "Michael's yes to the push and to the fill wait's extra time (Tuesday 2026-12-29, evening; received about 6:08 PM CT by `date` 19:08 Eastern), saved verbatim" (item 2): the cap of 600 plus 20 a move, for the scheduled close-outs' and the afternoon load window's first tries only (now 1,000 plus 20 a move)
- Entry 149, 2026-12-09 evening; about 6:50 PM CT, archive 12: "New session: Michael's instructions (Wednesday 2026-12-09, evening, about 6:50 PM CT), saved verbatim" | replaced in part by C's 'git pull --rebase before every push' is replaced by 'Michael's pull-before-push rule (Wednesday 2026-12-09, night), saved verbatim' (build-c2-log-archive-12.md); 'Every group gets at least 3 review rounds' by build-c2-log-archive-21.md, 'Michael's decisions of 2026-12-14 (about 8:30 AM CT), saved verbatim' (2026-12-14), item 1, and CLAUDE.md's standing rule: up to three rounds per group, stopping at the first pass
- Entry 154, 2026-12-10 evening, archive 13: "New session: Michael's instructions (Thursday 2026-12-10, evening), saved verbatim" | replaced in part by 'Every group gets at least 3 review rounds' is replaced by build-c2-log-archive-21.md, 'Michael's decisions of 2026-12-14 (about 8:30 AM CT), saved verbatim' (2026-12-14), item 1, and CLAUDE.md's standing rule: up to three rounds per group, stopping at the first pass
- Entry 161, 2026-12-11 evening, archive 15: "New session: Michael's instructions (Friday 2026-12-11, evening), saved verbatim" | replaced in part by 'Every group gets at least 3 review rounds' is replaced by build-c2-log-archive-21.md, 'Michael's decisions of 2026-12-14 (about 8:30 AM CT), saved verbatim' (2026-12-14), item 1, and CLAUDE.md's standing rule: up to three rounds per group, stopping at the first pass
- Entry 165, 2026-12-12 evening, archive 16: "Michael's answers on the wrap-up (Saturday 2026-12-12, evening), saved verbatim" | replaced in part by build-c2-log-archive-21.md, "Michael's decisions of 2026-12-14 (about 8:30 AM CT), saved verbatim" item 1, and CLAUDE.md's standing rule: up to three rounds per group, stopping at the first pass: "Group 2 review, at least 3 rounds"
- Entry 166, 2026-12-12 and 2026-12-13 (morning), archive 17: "New session: Michael's instructions (Sunday 2026-12-13, morning), saved verbatim" | replaced in part by build-c2-log-archive-18.md, "Michael's answers to the revised proposal's 14 questions (Sunday 2026-12-13), saved verbatim" answers 10 and 11 ("10. Position cap 20. 11. On paper, a list of 30 with a cap of 20."): the 50-name list with a cap of 25, later 10
- Entry 167, 2026-12-13 about 11:15 AM CT, archive 18: "New session: Michael's instructions (Sunday 2026-12-13, about 11:15 AM CT), saved verbatim" | replaced in part by 'Each piece gets its group 1 or group 2 reviews, at least 3 rounds each' is replaced by build-c2-log-archive-21.md, 'Michael's decisions of 2026-12-14 (about 8:30 AM CT), saved verbatim' (2026-12-14), item 1, and CLAUDE.md's standing rule: up to three rounds per group, stopping at the first pass
- Entry 171, 2026-12-14 about 12:30 AM CT, archive 21: "Michael's decisions of 2026-12-14 (about 12:30 AM CT), saved verbatim" | replaced in part by 'At least 3 rounds each' is replaced by build-c2-log-archive-21.md, 'Michael's decisions of 2026-12-14 (about 8:30 AM CT), saved verbatim' (2026-12-14), item 1, and CLAUDE.md's standing rule: up to three rounds per group, stopping at the first pass
- Entry 176, 2026-12-14 before 9:56 AM CT, archive 21: "Michael's two answers on round 3 (2026-12-14, received before 9:56 AM CT by `date`), saved verbatim" | replaced in part by Answer 1's example pointer '... full text in alerts' is replaced within the section by answer 2 ('Option 1': the full text goes to the run log)
- Entry 186, 2026-11-11 about 10:15 PM, archive 24: "Michael's answers of 2026-11-11 (about 10:15 PM Central), saved only in `builds/c2-proposal-2026-11-12.md`, copied word for word (Monday 2026-12-14, night, by his answer 3)" | replaced in part by as in entry 27, build-c2-log-archive-1.md, "Michael's approval of the exit pair (2026-11-21, Saturday afternoon), saved verbatim" item 1 ((a) the original take-profit price, when exit pairs are on), and "Michael's change to the remainder rechecks (2026-11-13, evening), saved verbatim": answer 1's remainder (A4), in part
- Entry 187, 2026-12-14 before 8:27 PM CT, archive 24: "Michael's answers to the open questions, the shadow watch build and the disk report (Monday 2026-12-14, received before 8:27 PM CT by `date`), saved verbatim" | replaced in part by archive 24, entry 190, "New session: Michael's instructions (Monday 2026-12-14, night), saved verbatim", item 1 (the watch-by-entry-id change stays dropped, as entry 73 ruled; nothing is built for it): item 6 here (keep watching by entry id in force)
- Entry 200, 2026-12-15 about 3:35 PM CT, archive 25: "Michael's answers on part 2's options (Tuesday 2026-12-15, about 3:35 PM CT, in the session), saved verbatim" | replaced in part by archive 27, entry 204, decision 2 ("Reservations are set to the final build's measured real maximums."): the re-sell answer "Raise it to 17", and the close-out retry's "bring you a size" (spent: the size was brought, and is now the measured real maximum)
- Entry 202, 2026-12-15 evening about 4:10 PM CT, archive 25: "Michael's decisions of 2026-12-15 evening (Tuesday, received about 4:10 PM CT by `date` 16:13), saved verbatim" | replaced in part by archive 27, entry 204, decision 4 ("Skip the close-out view age change; it goes to the backlog, to revisit before live sizes."): item 1 (the close-out view age); and decision 1: item 3's trial day is Wednesday 2026-12-16
- Entry 203, 2026-12-15 evening about 4:20 PM CT, archive 26: "New session: Michael's instructions (Tuesday 2026-12-15, evening; received about 4:20 PM CT by `date` 16:20), saved verbatim" | replaced in part by archive 27, entry 204, decision 4: item 2a (the close-out view age proposal, delivered; the change is not built); items 2b, 2c and 3 were carried out (the proposals and the plan were delivered)
- Entry 204, 2026-12-15 evening about 6:05 PM CT, archive 27: "New session: Michael's instructions and decisions (Tuesday 2026-12-15, evening; received about 6:05 PM CT by `date` 18:06), saved verbatim" | replaced in part by archive 27, entry 205, "Michael's answers on paging B and his reprioritisation (Tuesday 2026-12-15, answers received about 7:12 PM CT by `date` 19:12, the message just after), saved verbatim" ("Paging part 2 pauses after you write the reservation and overdraft design and the wake-limit proposal (documents only, to me)."): instruction 2's group 1 review of paging B on the night of 2026-12-15; and archive 27, entry 206, "Michael's change of plan: test option Q on the trial day too (Tuesday 2026-12-15, received about 7:51 PM CT by `date` 19:51), saved verbatim" ("Build a new trial commit = main (87468df, with Q) plus the one fly.toml line"): instruction 1's trial commit of v74 plus the one line
- Entry 206, 2026-12-15 about 7:51 PM CT, archive 27: "Michael's change of plan: test option Q on the trial day too (Tuesday 2026-12-15, received about 7:51 PM CT by `date` 19:51), saved verbatim" | replaced in part by archive 28, entry 207, "Michael's decisions of 2026-12-16 evening (Wednesday, received about 10:18 PM CT by `date` 22:18), saved verbatim" ("rollback-v77, then rollback-v74"): "Rollback stays rollback-v74"
- Entry 207, 2026-12-16 evening about 10:18 PM CT, archive 28: "Michael's decisions of 2026-12-16 evening (Wednesday, received about 10:18 PM CT by `date` 22:18), saved verbatim" | replaced in part by archive 32, entry 214, "New session: Michael's instructions and answers for tonight's release (Monday 2026-12-21, evening; received about 5:21 PM CT by `date` 18:21 Eastern), saved verbatim" ("A rollback goes to rollback-v79"): the rollback order "rollback-v77, then rollback-v74"
- Entry 208, 2026-12-16 about 10:34 PM CT, archive 29: "Michael's answers on Friday, the 2:30 week and item 2 (Wednesday 2026-12-16, received about 10:34 PM CT by `date` 22:34), saved verbatim" | replaced in part by archive 32, entry 214, "New session: Michael's instructions and answers for tonight's release (Monday 2026-12-21, evening; received about 5:21 PM CT by `date` 18:21 Eastern), saved verbatim" (item 3): item 2's Monday 2026-12-21 start (the 2:30 days are Tuesday 2026-12-22 to Thursday 2026-12-24); and item 1's open decision, now made (the settings stay on through Thursday)
- Entry 211, 2026-12-17 about 1:04 PM CT, archive 30: "Michael's request: can both exits fill and leave a short position (Thursday 2026-12-17, received about 1:04 PM CT by `date` 13:04), saved verbatim" | replaced in part by archive 30, entry 212, "Michael's answers on the short-position check (Thursday 2026-12-17, received about 2:27 PM CT by `date` 14:27), saved verbatim" ("Fixes 1 and 2: build them, group 1, on their own branch."): the fix as a proposal only, for fixes 1 and 2 (fix 3 held)
- Entry 214, 2026-12-21 evening about 5:21 PM CT, archive 32: "New session: Michael's instructions and answers for tonight's release (Monday 2026-12-21, evening; received about 5:21 PM CT by `date` 18:21 Eastern), saved verbatim" | replaced in part by archive 33, entry 215, "Michael's answers on P1 and the after-open settings, his reminder on additions to money code, and this week's review items (Monday 2026-12-21, evening; received about 8:20 PM CT by `date` 21:20 Eastern), saved verbatim" (item 2): item 1's end date (the after-open settings stay on after Thursday 2026-12-24)
- Entry 194, 2026-12-15 about 10:36 AM CT, archive 25: "Michael's paging fix decision (Tuesday 2026-12-15, received about 10:36 AM CT by `date`), saved verbatim" | replaced in part by archive 34, entry 219, "Michael's decision: paging part 2 shelved to the backlog, a full-page guard instead (Monday 2026-12-21, night; received about 9:18 PM CT by `date` 22:18 Eastern), saved verbatim" ("Shelve paging part 2"): the worker's readers of open orders (item 2 of his message) stay as they are on `main`; the shared helper stays in use where it is built
- Entry 195, 2026-12-15 about 11:00 to 11:23 AM CT, archive 25: "Michael's answers on the paging fix (Tuesday 2026-12-15, about 11:00 to 11:23 AM CT, in the session), saved verbatim" | replaced in part by archive 34, entry 219, "Michael's decision: paging part 2 shelved to the backlog, a full-page guard instead (Monday 2026-12-21, night; received about 9:18 PM CT by `date` 22:18 Eastern), saved verbatim" ("Shelve paging part 2"): answer 1, a raise counted as 4 requests and the trail's budget of 48 (part of the shelved build; `main` keeps 3 and 36)
- Entry 198, 2026-12-15 about 12:40 to 12:55 PM CT, archive 25: "Michael's answers on part 2's reservations and tonight's deploy (Tuesday 2026-12-15, about 12:40 to 12:55 PM CT, in the session), saved verbatim" | replaced in part by archive 34, entry 219, "Michael's decision: paging part 2 shelved to the backlog, a full-page guard instead (Monday 2026-12-21, night; received about 9:18 PM CT by `date` 22:18 Eastern), saved verbatim" ("Shelve paging part 2"): the growth of the reservations with part 2 (not built)
- Entry 200, 2026-12-15 about 3:35 PM CT, archive 25: "Michael's answers on part 2's options (Tuesday 2026-12-15, about 3:35 PM CT, in the session), saved verbatim" | replaced in part by archive 34, entry 219, "Michael's decision: paging part 2 shelved to the backlog, a full-page guard instead (Monday 2026-12-21, night; received about 9:18 PM CT by `date` 22:18 Eastern), saved verbatim" ("Shelve paging part 2"): the fewer-reads design (option B, built on `paging-worker-2026-12-15` (`bcf6c9d`), never reviewed or merged) and the re-sell's larger reservation (not built)
- Entry 201, 2026-12-15 about 3:41 PM CT, archive 25: "Michael's note on the re-sell question (Tuesday 2026-12-15, about 3:41 PM CT, in the session), saved verbatim" | replaced in part by archive 34, entry 219, "Michael's decision: paging part 2 shelved to the backlog, a full-page guard instead (Monday 2026-12-21, night; received about 9:18 PM CT by `date` 22:18 Eastern), saved verbatim" ("Shelve paging part 2"): the cause of the re-sell's 2 extra requests (it goes with part 2 to the backlog)
- Entry 204, 2026-12-15 evening about 6:05 PM CT, archive 27: "New session: Michael's instructions and decisions (Tuesday 2026-12-15, evening; received about 6:05 PM CT by `date` 18:06), saved verbatim" | replaced in part by archive 34, entry 219, "Michael's decision: paging part 2 shelved to the backlog, a full-page guard instead (Monday 2026-12-21, night; received about 9:18 PM CT by `date` 22:18 Eastern), saved verbatim" ("Shelve paging part 2"): instruction 2, paging part 2 as option B (built on `paging-worker-2026-12-15` (`bcf6c9d`), never reviewed or merged), and its reservations (not built)
- Entry 205, 2026-12-15 about 7:12 PM CT, archive 27: "Michael's answers on paging B and his reprioritisation (Tuesday 2026-12-15, answers received about 7:12 PM CT by `date` 19:12, the message just after), saved verbatim" | replaced in part by archive 34, entry 219, "Michael's decision: paging part 2 shelved to the backlog, a full-page guard instead (Monday 2026-12-21, night; received about 9:18 PM CT by `date` 22:18 Eastern), saved verbatim" ("Shelve paging part 2"): paging B's resumption and its re-cancel guard (not built)
- Entry 217, 2026-12-21 night about 8:38 PM CT, archive 33: "New session: Michael's instructions (Monday 2026-12-21, night; received about 8:38 PM CT by `date` 21:38 Eastern), saved verbatim" | replaced in part by archive 34, entry 219, "Michael's decision: paging part 2 shelved to the backlog, a full-page guard instead (Monday 2026-12-21, night; received about 9:18 PM CT by `date` 22:18 Eastern), saved verbatim" ("Shelve paging part 2"): item 3, paging part 2, option B (shelved)
- Entry 219, 2026-12-21 night about 9:18 PM CT, archive 34: "Michael's decision: paging part 2 shelved to the backlog, a full-page guard instead (Monday 2026-12-21, night; received about 9:18 PM CT by `date` 22:18 Eastern), saved verbatim" | replaced in part by archive 34, entry 220, "Michael's two decisions: the guard alerts at 400 counted legs, and the documents trim is approved (Monday 2026-12-21, night; received about 9:21 PM CT by `date` 22:21 Eastern), saved verbatim" (item 1): the guard's threshold of 500 legs, now 400 counted legs
- Entry 219, 2026-12-21 night about 9:18 PM CT, archive 34: "Michael's decision: paging part 2 shelved to the backlog, a full-page guard instead (Monday 2026-12-21, night; received about 9:18 PM CT by `date` 22:18 Eastern), saved verbatim" | replaced in part by archive 34, entry 223, "Michael's two adjustments to the guard: a group 1 review of the merged close-out lines, and every read of 500 or more alerts (Monday 2026-12-21, night; received about 9:33 PM CT by `date` 22:33 Eastern), saved verbatim" (item 2): the guard's one alert a day, now for the early warning at 400 to 499 only
- Entry 223, 2026-12-21 night about 9:33 PM CT, archive 34: "Michael's two adjustments to the guard: a group 1 review of the merged close-out lines, and every read of 500 or more alerts (Monday 2026-12-21, night; received about 9:33 PM CT by `date` 22:33 Eastern), saved verbatim" | replaced in part by archive 34, entry 224, "Michael's change to the guard's alerts at 500 or more: at most one per kind of read every 5 minutes (Monday 2026-12-21, night; received about 9:34 PM CT by `date` 22:34 Eastern), saved verbatim": an alert of its own for every read of 500 or more
- Entry 226, 2026-12-22 morning about 7:28 AM CT, archive 35: "Michael's answers on the clock check and the loss stop's retries (Tuesday 2026-12-22, morning; received about 7:28 AM CT by `date` 08:28 Eastern), saved verbatim" | replaced in part by archive 35, entry 227, "Michael's yes to the loss stop change, and his rule on the key file (Tuesday 2026-12-22, morning; received about 7:35 AM CT by `date` 08:35 Eastern), saved verbatim": item 2, the test first and no code change until he decides (tested; the change is approved)
- Entry 226, 2026-12-22 morning about 7:28 AM CT, archive 35: "Michael's answers on the clock check and the loss stop's retries (Tuesday 2026-12-22, morning; received about 7:28 AM CT by `date` 08:28 Eastern), saved verbatim" | replaced in part by archive 35, entry 229, "Michael's instruction to build the three pieces today (Tuesday 2026-12-22, morning; received about 8:25 AM CT by `date` 09:25 Eastern), saved verbatim": item 1's build time ("after Thursday's switch-back"): built today on its own branch, merged only after the switch-back is deployed and verified
- Entry 227, 2026-12-22 morning about 7:35 AM CT, archive 35: "Michael's yes to the loss stop change, and his rule on the key file (Tuesday 2026-12-22, morning; received about 7:35 AM CT by `date` 08:35 Eastern), saved verbatim" | replaced in part by archive 35, entry 229, "Michael's instruction to build the three pieces today (Tuesday 2026-12-22, morning; received about 8:25 AM CT by `date` 09:25 Eastern), saved verbatim": the build time ("after Thursday's switch-back"): built today on its own branch, merged only after the switch-back is deployed and verified
- Entry 228, 2026-12-22 morning about 7:50 AM CT, archive 35: "New session: Michael's instructions (Tuesday 2026-12-22, morning; received about 7:50 AM CT by `date` 08:50 Eastern), saved verbatim" | replaced in part by archive 35, entry 229, "Michael's instruction to build the three pieces today (Tuesday 2026-12-22, morning; received about 8:25 AM CT by `date` 09:25 Eastern), saved verbatim": the build time ("build after Thursday's switch-back, no build now"): built today and merged after a pass, so it rides the switch-back
- Entry 243, 2026-12-29 evening about 5:23 PM CT, archive 38: "New session: Michael's instructions (Tuesday 2026-12-29, evening; received about 5:23 PM CT by `date` 18:23 Eastern), saved verbatim" | replaced in part by archive 39, entry 244, "Michael's yes to the push and to the fill wait's extra time (Tuesday 2026-12-29, evening; received about 6:08 PM CT by `date` 19:08 Eastern), saved verbatim" (item 5): item 2's first rollback target `rollback-v82` (now `rollback-v83` first, then `rollback-v82`)
- Entry 244, 2026-12-29 evening about 6:08 PM CT, archive 39: "Michael's yes to the push and to the fill wait's extra time (Tuesday 2026-12-29, evening; received about 6:08 PM CT by `date` 19:08 Eastern), saved verbatim" | replaced in part by archive 40, entry 245, "New session: Michael's instructions (Wednesday 2026-12-30, evening; received about 4:25 PM CT by `date` 17:25 Eastern), saved verbatim" (item 5): the first rollback target `rollback-v83` (now `rollback-v84` first, then `rollback-v83`, then `rollback-v82`)
- Entry 159, 2026-12-11 evening, archive 14: "Michael's decisions of 2026-12-11 (evening), saved verbatim" | replaced in part by archive 40, entry 245, "New session: Michael's instructions (Wednesday 2026-12-30, evening; received about 4:25 PM CT by `date` 17:25 Eastern), saved verbatim" (item 6): item 5, "Position size stays 250 dollars" (500 from Thursday 2026-12-31)

## Spent (one-time, carried out)

Not copied: one-time instructions and approvals that were carried out (the builder's reading; Michael kept this grouping on 2026-12-14, night, entry 187 item 4). Each is listed by its date, archive and heading; a note after " | " is the builder's.

- 2026-11-02 late night, archive 1: "Michael's decision after round 4 (2026-11-02, late night)"
- 2026-11-03 morning, archive 1: "Round 7 changes (built 2026-11-03, during market hours; code only, nothing deployed)"
- 2026-11-05 evening, archive 1: "Michael's decision after round 2 (2026-11-05, evening)"
- 2026-11-11 about 12:30 PM, archive 1: "Michael's decisions of 2026-11-11 (about 12:30 PM)" | the builder's restatement of his decisions of that day, whose words and in-force items are carried by the entry "Release of 2026-11-11: `load afternoon`, self-monitoring, the no-copy fix (built 2026-11-11, early afternoon; branch `release-2026-11-11`)"; its item 6 (the Fly token kept) was one-time
- 2026-11-11 about 1:45 PM, archive 1: "Michael's decision after round 2 (2026-11-11, about 1:45 PM), word for word"
- 2026-11-12 about 5 AM, archive 1: "Michael's requests of 2026-11-12 (about 5 AM Central), no code now"
- 2026-11-14 about 4:30 PM, archive 1: "Michael's request of 2026-11-14 (Saturday, about 4:30 PM): the redesign, saved verbatim"
- 2026-11-15 Sunday night, archive 1: "Michael's decision of 2026-11-15 (Sunday night): deploy the redesign tonight, saved verbatim"
- 2026-11-15 night, archive 1: "Monday's mid-day review wait (Michael, 2026-11-15, night), saved verbatim"
- 2026-11-16 12:46 PM, archive 1: "Deploy (2026-11-16, 12:46 PM Central, market hours, flat and paused): Fly release v24, the mid-day release (items 1, 3, 4)"
- 2026-11-16 about 7:15 PM, archive 1: "Tonight's release without side-by-side (`speed-nosbs`): the pass rule is not met; stopping to ask, as Michael said"
- 2026-11-17 about 7:05 AM, archive 1: "Michael's answers and morning request (2026-11-17, about 7:05 AM), saved verbatim" | its answer 3 (a stuck sale gets room ahead of new entries) is carried, restated in the form that rules, by the entry "Michael's message of 2026-11-17 (about 7:50 AM), saved verbatim", item 2; the rest of it was one-time
- 2026-11-17 about 8:50 AM, archive 1: "Michael's approval of the one-position paper tests (2026-11-17, about 8:50 AM), saved verbatim"
- 2026-11-17 10:43 AM, archive 1: "Deployed: Fly release v29 (`dd104f7`), 10:43 AM CT, by the mid-day pause route"
- 2026-11-17 about 10:45 AM, archive 1: "Michael's request for the end-of-day review (2026-11-17, about 10:45 AM), saved verbatim"
- 2026-11-17 about 10:50 AM, archive 1: "Michael's request (2026-11-17, about 10:50 AM), saved verbatim"
- 2026-11-17 about 11:46 AM, archive 1: "Release v30 deployed at 11:47 AM CT by the own-stop route (2026-11-17)"
- 2026-11-19 11:17 AM, archive 1: "Deploy (2026-11-19, 11:17 AM Central, market hours, flat and paused): Fly release v32 (`d06921c`)"
- 2026-11-19 12:03 PM, archive 1: "Deploy (2026-11-19, 12:03 PM Central, market hours, flat and paused): Fly release v33 (`ba91f3b`)"
- 2026-11-20 afternoon, archive 1: "Michael's request of 2026-11-20 (afternoon), saved verbatim: item C on Monday"
- 2026-11-24 about 10:00 AM, archive 1: "Michael's instructions of Tuesday 2026-11-24 (about 10:00 AM CT), saved verbatim"
- 2026-11-24 about 11:00 AM, archive 1: "Release v39 deployed at 11:44 AM CT (Tuesday 2026-11-24), at the mid-day pause with Michael's written yes"
- 2026-11-30 about 11:45 AM, archive 1: "Builder's checks and corrections (2026-11-30, 11:45 AM CT)"
- 2026-11-30 about 9:00 PM CT, archive 2: "Michael's two additions to the recovery plan (2026-11-30, about 9:00 PM CT), saved verbatim"
- 2026-12-02 about 10:55 AM CT, archive 4: "Michael's written yes for the v46 deploy (2026-12-02, about 10:55 AM CT), saved verbatim"
- 2026-12-02 about 11:25 AM CT, archive 4: "Michael's change to item 2 (2026-12-02, about 11:25 AM CT), saved verbatim"
- 2026-12-02 about 12:40 PM CT, archive 4: "Michael's request to start the first-entry build now (2026-12-02, about 12:40 PM CT), saved verbatim"
- 2026-12-02 about 2:55 PM CT, archive 4: "Michael's instructions for the close (2026-12-02, about 2:55 PM CT), saved verbatim; group 2 round 4 PASS"
- 2026-12-03 about 7:00 AM CT, archive 5: "Michael's deploy instruction (Thursday 2026-12-03, about 7:00 AM CT), saved verbatim"
- 2026-12-03 about 7:37 AM CT, archive 5: "Michael's choice on the documents job (2026-12-03, about 7:37 AM CT), saved verbatim"
- 2026-12-03 about 7:44 AM CT, archive 5: "Michael's choice on the documents job after round 4 (2026-12-03, about 7:44 AM CT), saved verbatim"
- 2026-12-03 about 8:00 AM CT, archive 5: "Michael's /context figure for CLAUDE.md (2026-12-03, about 8:00 AM CT), saved verbatim"
- 2026-12-03 about 8:00 AM CT, archive 5: "Michael's disk-space request (2026-12-03, about 8:00 AM CT; received 8:01 AM CT), saved verbatim"
- 2026-12-03 about 8:10 AM CT, archive 5: "Michael's cleanup approval (2026-12-03, about 8:10 AM CT), saved verbatim"
- 2026-12-03 about 11:15 AM CT, archive 5: "Michael's request about the mid-day review (2026-12-03, about 11:15 AM CT), saved verbatim, and what was done (11:13 AM CT by `date`)"
- 2026-12-04 about 11:00 AM CT, archive 6: "The Friday items deployed at mid-day (written 11:03 AM CT by `date`)"
- 2026-12-08 about 10:52 AM CT, archive 9: "Release 3e17ce8 deployed at 10:54 AM CT by the mid-day route (piece d; inferred v58)"
- 2026-12-08 about 12:44 PM CT, archive 9: "Release 078b1d7 deployed at 12:45 PM CT by the mid-day route (piece a 3 s, R1 fix 1, item e; v59)"
- 2026-12-08 before 5:42 PM CT, archive 10: "Michael's root-cause request on the Fly release script (written before 5:42 PM CT by `date`; first written as "about 8:05 PM CT", a guess ahead of the clock, corrected)"
- 2026-12-09 about 8:15 AM CT (answer about 8:25 AM CT), archive 11: "New session: Michael's instructions (Wednesday 2026-12-09, about 8:15 AM CT), saved verbatim"
- 2026-12-09 11:24 AM CT, archive 11: "Michael's request for two investigations (Wednesday 2026-12-09, received 11:24 AM CT by `date`), saved verbatim"
- 2026-12-09 about 7:35 PM CT, archive 12: "Option F (item A): reviews and Michael's extra round (written 7:58 PM CT by `date`)"
- 2026-12-09 about 7:50 PM CT, archive 12: "The group 2 bundle (items B, C, D, F): reviews and Michael's extra round (written 7:58 PM CT by `date`)"
- 2026-12-09 evening, archive 12: "Piece g (item E): built, reviewed, merged; the one line for Michael (written by CC after the round 3 verdict)"
- 2026-12-09 about 8:50 PM CT, archive 12: "Michael's report and instructions after applying the guard (Wednesday 2026-12-09, about 8:50 PM CT), saved verbatim"
- 2026-12-10 about 10:50 AM CT, archive 12: "Michael's instructions (Thursday 2026-12-10, about 10:50 AM CT), saved verbatim"
- 2026-12-10 afternoon, archive 12: "Michael's addition to tonight's investigation (Thursday 2026-12-10, afternoon), saved verbatim"
- 2026-12-11 about 11:15 AM CT, archive 14: "New session: Michael's instructions (Friday 2026-12-11, about 11:15 AM CT), saved verbatim"
- 2026-12-12 about 6:32 PM CT, archive 16: "The Fly log reader built and tested once (written 6:31 PM CT by `date`)"
- 2026-12-13 evening, archive 19: "New session: Michael's instructions (Sunday 2026-12-13, evening), saved verbatim"
- 2026-12-15 about 9:28 AM CT, archive 25: "Michael's request on the paging finding (Tuesday 2026-12-15, received about 9:28 AM CT; the last `date` before it read 9:27 AM), saved verbatim" | a read-only report, done the same morning (archive 25, "The paging finding: who reads Alpaca's order list in nested mode, and whether a page can be cut short")

## Recorded only in CLAUDE.md

These standing rules of Michael's have no saved original in the C2 log or in the PROJECT_STATE files. CLAUDE.md's build override holds them in his words and stays their record; they are not copied here. Each is listed by its date and the CLAUDE.md paragraph that holds it. They were found by the group 2 review of 2026-12-14; any other found later is added here.

- 2026-11-09: CLAUDE.md, "Credentials." (the sentence that the secret scan is never skipped, bypassed or disabled for any commit, for any reason)
- 2026-11-13 (night): CLAUDE.md, "Standing rule (Michael, 2026-11-13, night): background waits and leftover processes."
