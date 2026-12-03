**Header of split 3, added 2026-12-02 (Michael's standing archiving rule, at the session restart; nothing was changed or left out).** This file is the running C2 log from "Wednesday 2026-12-02 mid-day session review (v45, normal day; exit pairs on; bracket stop 1%, take-profit 2%)" onward; new entries go at its end. Everything before that heading from "Handoff before Michael's restart (Tuesday 2026-12-01, about 11:20 AM CT)" (with the split 2 header and its copies) is in `builds/build-c2-log-archive-3.md`, from 2026-11-30, about 12:55 PM CT, in `builds/build-c2-log-archive-2.md`, and from 2026-11-02 in `builds/build-c2-log-archive-1.md`, each with an index of its headings. A heading cited from "the C2 log" that is not here is in an archive.

Kept in the live log under the rule ("Keep in the live log the open work and every decision of Michael's still in force"), copied verbatim below: (a) the 19 sections the split 2 header carried, still headed "(copy from archive 2)" (their originals stay in archive 2), and (b) every saved-verbatim decision of Michael's from the part now in archive 3, each headed "(copy from archive 3)" (11 sections; the originals stay there byte for byte). Where a later answer of his changes one, the later one rules; one-time approvals among them are spent. Open work from the archived part: none left open (case 18 below 83 remaining was accepted by Michael's item 3 of 2026-12-02, and the trial rerun is shelved with K8 and K9 dropped and no K7 rerun: his decisions of 11:20 AM and 4:00 PM, in this log). 30 sections.

## (copy from archive 2) Michael's trailing-stop request (2026-11-30, about 12:55 PM CT), saved verbatim

> Priority change: build a trailing stop next, to test in paper Wednesday. Proposal tonight for my approval, then build Tuesday, group 1 and group 2, deploy Tuesday night if both pass.
> Proposal must cover, with recommended defaults (all adjustable later):
> 1. Price source: fresh trades only (at most 10 s old), never a stale bid; never raise the stop to or above the latest trade minus the trail distance.
> 2. Start: only after the position gains a set amount (recommend a default).
> 3. Trail distance in percent (default the day's stop percent) and a minimum step before each raise, so requests stay low; raises draw from the shared request budget, no retry, today's protection unchanged if a raise is refused.
> 4. Take-profit: what happens as the stop nears it (Alpaca requires take-profit above stop).
> 5. Track each raise's new order id; apply to brackets and exit pairs; never interfere with close-out moves.
> 6. A daily switch like pair on (for example trail on), off each morning.
> 7. Logging: every raise (old and new stop, price used, accepted or refused).
> Also keep tomorrow's plan: the bracket setting in percent ("bracket stop 1% take 2%") and the messaging change.
> Never print any token or key.
>
> Add to the trailing-stop proposal: an "uncapped" mode, where the take-profit is placed far away (for example 20%) so it almost never fills, and the trailing stop does the exiting, with close-out moves and exit pairs still working. Compare it with a stop-only entry (OTO, no take-profit) and Alpaca's native trailing stop: what each loses (close-out moves, pairs, any time without a stop), and whether raising a stop-only order's stop is confirmed or only inferred.

- **Proposal:** `builds/c2-proposal-2026-11-30-trailing-stop.md`, awaiting his approval. Nothing built. Read only: Alpaca paper order records, stored rows, IEX trades, Alpaca's documentation.
- Trading resumed this afternoon: Michael sent `go` at 12:26 PM CT.

## (copy from archive 2) Michael's answers to the trailing-stop proposal (2026-11-30, about 3:10 PM CT), saved verbatim

> Answers to the trailing-stop proposal:
> 1. Approved: the design and defaults, including the two-trade check, with one change: the stop never goes closer to the take-profit than the larger of 10 cents or 0.5% of the price (not 3 cents).
> 2. Approved: the up-to-1 s wait for a safety sale during a raise. Log every such wait so we can see whether 1 s is enough.
> 3. Tuesday trial: I will send stop once the 10:30 close-out is flat. Run it for 15 minutes. Include the stop-only (OTO) raise test, repeated at least 3 times, not once.
> Tomorrow's two pieces:
> 4. Bracket setting: a new command, "bracket stop X% take Y%", set with the limits. Tomorrow I will send "bracket stop 1% take 2%". The command accepts a stop from 1% to 2% and a take-profit from 1% to 20%, and refuses anything outside those ranges. It resets to the defaults each morning, and applies on normal days only for now (not load days or load windows; load days later).
> 5. Messaging change: partly filled pair sales leave alerts and are counted in the 5-minute trading line instead; alerts keep only the unexpected (refused sales, stops unconfirmed for any other reason, anything that mentions me).
> Build order: bracket setting and messaging change first (deploy tonight, before 8:00 AM, if both groups pass), then the trailing stop (deploy Tuesday night only if the trial's key steps pass and both groups pass).
> Never print any token or key.
> Set Tuesday's waits: after the 10:30 close-out is flat, ask me in commands for stop, run the 15-minute trial, then the mid-day review; the end-of-day review once the daily summary posts.

## (copy from archive 2) Michael's folder rule (2026-11-30, about 3:25 PM CT), saved verbatim

> macOS just asked me to give you access to Downloads, Apple Music and other folders; I denied them all. Standing rule, add it to CLAUDE.md: work only inside ~/Projects/sib-tech and your own scratch folder. Never search, list or read anything elsewhere in my home folder. If you need something outside, ask me first. Tell me in one line which command triggered those prompts.

- Added to CLAUDE.md. Sent to the subagent running at the time.
- Outside reads the builder made earlier that day, before the rule: searches of the saved Claude session files under `~/.claude/projects` for the trailing-stop and messaging plans, and running `~/.fly/bin/flyctl`.

## (copy from archive 2) Michael's exceptions to the folder rule (2026-11-30), saved verbatim

> Yes to both. Exceptions to the folder rule, add them to CLAUDE.md: (1) flyctl may use ~/.fly, for deploys and Fly checks only; (2) git may use its normal settings and saved sign-in, for commits and pushes. Never print, copy or log anything from ~/.fly or the git sign-in. Everything else outside ~/Projects/sib-tech and your scratch folder still needs my yes first. Still waiting on the one line about which command triggered the Downloads/Music prompts.

- Added to CLAUDE.md. The line was given again (the `find /` above; it rests on the subagent's own account, not on the macOS logs).

## (copy from archive 2) Michael's subagent and search rule, and a backlog item (2026-11-30), saved verbatim

> Thanks. That find / broke the folder rule. Add to CLAUDE.md: every subagent gets the folder rule in its instructions, word for word, and searches only inside ~/Projects/sib-tech or your scratch folder. Never search from / or from my home folder. If a file can't be found there, stop and ask me. Also add to the backlog (not tonight): when "stop" gets extra words, it still stops, but the reply adds "Did you mean bracket stop ...?" Carry on with tonight's plan.

- Added to CLAUDE.md, and sent word for word to the two subagents running (the group 1 reviewer and the trial-tool builder).
- **Backlog, not tonight:** when `stop` gets extra words it still stops, and the reply adds "Did you mean bracket stop ...?"

## (copy from archive 2) Michael's decisions on the trial, the second pair and git hooks (2026-11-30, about 4:00 PM CT), saved verbatim

> Decisions:
> 1. Trial tool: yes to one more try at a different price, for the trial only. The live trail keeps no retry.
> 2. If the partial-fill step ends "not settled", the trail may still ship for Wednesday's uncapped test, provided the other key steps and both groups pass. Add a guard: once a position's take-profit has filled partly, the trail stops raising that position and the existing remainder handling takes over. Capped trailing waits for a real partial fill to be seen.
> 3. Yes, fix the second exit pair (one pair per position, tried once, even with a delayed order list). Put it in Tuesday's trail build with group 1 review, not tonight's deploy. Tonight, confirm in one line that a second pair can never sell more shares than are held.
> 4. Add to CLAUDE.md and every reviewer's instructions: never switch off git hooks or change the hooks path, even in a scratch copy.
> Tonight's deploy plan stands: ship whatever passes both groups; the bracket can ship alone.

- **The one line, and its limit (read in the code; probed on the gate alone, tonight):** a second pair goes through the sell gate, which refuses any sell above the shares held less the sells open and the sells it just sent, and above Alpaca's own free count, so by the stack's view it cannot exceed the shares held. If Alpaca's order list and its position or free count were stale together, the gate could let one through; then Alpaca's own check is the last guard (it refused an oversized sell on paper on 2026-11-17, `held_for_orders`; shorting is off). That stale case was not reproduced, and "never" is not proven for it.
- 4 is in CLAUDE.md and was sent to the two trial-tool reviewers.

## (copy from archive 2) Michael's answers to the planning chat's questions (2026-11-30, about 4:15 PM CT), saved verbatim

> Michael's answers to the planning chat's questions (2026-11-30, about 4:15 PM CT). Save them verbatim in the C2 log under a dated heading, then act on them.
>
> 1. Bracket undo: leave it as is for now (no way back to 0.4% / 0.25% once a bracket is set that day). Add to the backlog: a "bracket default" command that returns the day to the default bracket before Armed.
>
> 2. Trail raise requests: every raise goes through the full sell gate, which asks Alpaca for open orders and positions (3 requests per raise). Do not hand the gate the cached positions view as a shortcut. Keep the cap at 12 raises a minute, 3 in 5 s; the drop to 6 a minute is NOT approved. Michael's reasoning: there is plenty of request budget, and asking Alpaca is more accurate. Group 1 checks that the 36-a-minute worst case still respects the reserve and the shared budget's priorities, and that a raise without room is dropped, never left waiting.
>
> 3. Trial fallback: if the trial tool has not passed both group 1 and group 2 by Tuesday's 10:30 mid-day close-out, do not run it Tuesday. Run it at Wednesday's mid-day pause instead (same 15 minutes, same steps, stop-only test at least 3 times, after Michael's stop with the account flat). In that case the trail deploys Wednesday night at the earliest, and the uncapped test moves to Thursday. Tell Michael in commands by 10:15 AM Tuesday which way it is going.
>
> 4. Tuesday's waits: reply in one line confirming they are set (after the 10:30 close-out is flat, ask Michael in commands for stop, run the 15-minute trial, then the mid-day review; the end-of-day review once the daily summary posts), and confirm this session will stay open so they fire. If they cannot be guaranteed to fire, say so now.
>
> 5. Wednesday's test, confirmed: "bracket stop 1% take 2%" plus "trail on uncapped". New entries get a take-profit 20% away; the stop starts 1% below and trails 1% behind. The mid-day and end-of-day reviews document how the trail behaved: raises per position, refusals, unclear answers, every 1 s safety-sale wait, how each position exited, time without a stop, and close-out moves from 20% away. Add that section to both briefs in the group 2 review.
>
> 6. Add to the messaging backlog, not tonight: the notes not taken from v44's reviews (the briefs' "Not counted ... a close-out's sale" wording should read "when no pair sale was already waiting"; the mark set when a pair fills whole; the status wording; tests for the mutations left: the isExitPair guard and three of the four clears; the narrow window where a pair adopted on a stale read posts the old alert; group 2 round 1 findings 7, 12 (partly), 13, 14, 15 and 18), and the review-wording items from Monday's end-of-day review, section 12.
>
> Standing rules, unchanged:
> - Group 1 reviews money code; group 2 reviews messaging and logs. Never fewer than 3 review rounds per group; when 3 or more hours remain before the open, use all of it. The trail is money-touching: group 1 and group 2.
> - Deploys only through the repo's checker from a clean clone of the reviewed commit, before 8:00 AM CT. Any deploy during market hours needs Michael's explicit written yes for that deploy.
> - No change to money-touching code beyond what Michael asked without asking him first. The one-pair-per-position fix and the partly-filled-take-profit guard are asked for; nothing else.
> - Every retry or wait loop has a limit and a backoff; every background wait ends on its own; stop leftover processes at session end.
> - Never print, log or commit a token or key. Never skip the secret scan. Never switch off git hooks or change the hooks path, even in a scratch copy.
> - Work only inside ~/Projects/sib-tech and your scratch folder (exceptions: flyctl with ~/.fly, git's normal settings and sign-in). Every subagent gets the folder rule word for word and never searches from / or the home folder.
> - Paper only. Any move toward real money is a hard stop.

- **Acted on:** 2 and 5 sent to the trail builder word for word (item 2 replaces the proposal's one-request design and the 6-a-minute fallback). 3: a wake at 9:50 AM CT Tuesday, so the line in `commands` is posted by 10:15. 6 and 1 are in the backlog below. 4: the waits were confirmed as running processes; they need this session open and the Mac awake, so they are not guaranteed (told to Michael).
- **Backlog, not tonight:**
  - `bracket default`: returns the day to the default bracket, before Armed (item 1).
  - From v44's reviews (item 6): the briefs' "Not counted ... a close-out's sale" to read "when no pair sale was already waiting"; the mark set when a pair fills whole; the `status` wording; tests for the mutations left (the `isExitPair` guard and three of the four clears); the narrow window where a pair adopted on a stale read posts the old alert; group 2 round 1 findings 7, 12 (partly), 13, 14, 15 and 18.
  - The review-wording items of Monday 2026-11-30's end-of-day review, section 12.

## (copy from archive 2) Michael's answers on the trail settings and the trial tool (2026-11-30, about 4:25 PM CT), saved verbatim

> Michael's answers on the trail settings and the trial tool (2026-11-30, about 4:25 PM CT). Save verbatim in the C2 log, then pass them to the trail builder and both review groups.
>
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
>
> 5. Trial tool, before round 2: write the pass criteria for each key step (1, 2 and 4 decide Tuesday's deploy) into the tool's log entry, including how a stop cancelled early by Alpaca and a slow Alpaca list are each judged, so the verdict can be checked against the criteria afterward. The tool's buys must respect the day's approved limits (largest position, loss stop) and it refuses after any loss stop that day, as round 1 found.
>
> 6. The trail build's separate copy stays inside ~/Projects/sib-tech or your scratch folder, and its subagents get the folder rule word for word.
>
> Standing rules unchanged: 3 or more review rounds per group, all available time used; deploys only through the checker from a clean clone, before 8:00 AM CT; market-hours deploys need Michael's written yes; no money-touching change beyond what was asked; every loop bounded with backoff; no tokens or keys printed; never skip the secret scan or touch git hooks; paper only.

- Passed word for word to the trail builder, the trial-tool builder and both trial-tool reviewers; the trail's own reviewers get them in their instructions. The criteria (item 5) go into this log before round 2.
- Open, asked of Michael: whether raises may be counted apart in the shared budget (the builder's plain version counts them as ordinary lower-priority work), and that exit pairs are not raised under the partial-fill guard.

## (copy from archive 2) The trial tool's pass criteria, written before the run (Michael's request of 2026-11-30, about 4:25 PM CT)

These are the rules in the tool's header and in its code (`judgeRow` and `overall` in `stacks/cyrus/tools/trail-trials-judge.mjs`). After the run, `trail-trials.mjs --criteria --out <record file>` judges the record again by the same rules, with no network and no key. K1, K2 and K4, with the clean-ups, decide Tuesday's deploy. **K1 to K9 are the trial's steps 1 to 9** (step 1 is K1, step 4 is K4); only the K names are used below, except in Michael's words and the two lines printed from them.

**K3 is not run** (dropped from Tuesday's trial by Michael's answer 4 of 2026-11-30, about 5:50 PM CT; its time goes to a third K1). **A move sent straight after a raise's answer stays unmeasured on paper.**

**How any run is judged.** Each run is a list of checks. Each check is yes, no, or not seen.
- Any "no": the run is **FAIL**.
- All "yes": the run is **PASS**.
- Anything else: **NOT SETTLED**. Examples: the price never came, the buy did not fill, a time limit, a rate-limit answer (429), an unclear answer, a last look cut short. NOT SETTLED is never read as a pass.
- "Refused" means Alpaca gave a definite no (an answer in the 400s, other than 408 and 429).
- **A refused raise** is a FAIL only when the stop was then read waiting (held or accepted) with its take-profit live. One that had triggered, ended or sold, or could not be read, settles nothing by itself: the exits' own rules decide. On a stop-only entry (K8) `new` can be waiting, so there it is looked at for up to 25 s first.
- "By Alpaca" means before the tool itself had sent any cancel in that trial.

**Times.** Every time compared is Alpaca's own, from its order and fill records, except the moment of a look (this Mac's clock), which is given 1 s where it is compared with one of Alpaca's. Two linked orders can be stamped a few thousandths of a second apart, so each "not before" rule allows **10 ms**. A missing time is NOT SETTLED. Every look is stamped **before** its read (only the Mac's first sight of a part in K4 is stamped after it; that is the safe side).

**The order of the reads.** Two orders cannot be read at the same moment. So an order read still live counts against a sale only when that read was made **more than 1 s after Alpaca's own time of the sale**; otherwise NOT SETTLED. The stop is read again after a take-profit that sold (up to 3 s in K4, 8 s in the last look of the others), and the take-profit again after a stop that ended.

**What was measured first** (Alpaca's own records, read only, by the builder; 2026-11-30 unless dated):
- 148 full stop exits: the stop's `submitted_at` came 4 ms to 7.7 s after the take-profit's `canceled_at` (median 11 ms, 9 in 10 within 68 ms), never before it. Alpaca stamps it when the stop **triggers**, so it is never used as the time of a raise.
- A raise's time: the replaced order's `replaced_at` equals the new stop's `created_at` exactly (2026-11-18 and 2026-11-23). That is the time used. Missing or different: NOT SETTLED.
- Stop submitted to sold: median 2.0 s, 9 in 10 within 4.2 s, longest 83.9 s. Take-profit's cancel to the sale: over 5 s in 13 of 148; none of the 37 entries after 10:00 AM (longest 4.4 s).
- 20 one-share take-profit fills: the stop was cancelled 1 to 4 ms after, never before.
- A partial fill: 2026-11-18 only (the stop cancelled about 2 ms after the first part).

**An exit cancelled early by Alpaca is a FAIL:**
- **K1:** the take-profit's `canceled_at` is more than 10 ms before the raise that gave the stop that sold took effect (that raise's `replaced_at`, above). Also a FAIL: the take-profit is already ended in the reads after the first raise and no raised stop sold, with the stop then waiting untriggered or ended. And: nothing sold, and the stop still untriggered (`held`) 11 s or more after its take-profit was cancelled (10 s, plus 1 s because a look carries this Mac's clock).
- **K2:** the raised stop's `canceled_at` is more than 10 ms before the moved take-profit's `filled_at`.
- **K4:** the raised stop's `canceled_at` is more than 10 ms before the first part's fill time in Alpaca's fill records; or, when the whole order sold at once, more than 10 ms before that fill; or Alpaca ended the stop with nothing sold.

**A slow Alpaca list or position is never a FAIL of K1, K2 or K4.** A long lag can still fail the **clean-ups** (their waits are below), because an account that cannot be shown flat is not called flat, and then both result lines read NOT MET. After a sale the tool reads every order by its own id, the open list and the position, until all are done or **8 seconds** have passed.
- An order the open list still shows counts as left open (a FAIL) only if its own id says it is steadily live: for a stop, held or accepted; for a limit order, new, accepted, held or partly filled.
- If its own id says it has ended, or the open list or the position is still not empty or could not be read after the 8 seconds: NOT SETTLED.
- **Still settling** at that last look: pending_cancel, pending_replace, replaced, or a stop that has triggered and reads `new` while it sells. Never "left open" and never a FAIL by itself: NOT SETTLED. One exception, in K4: a stop that still reads live, `new` included, past the 5 s after a first part was not cancelled in time (below).
- If the look is cut short (a 429, Ctrl-C, a time limit), it does not count as the last look: NOT SETTLED.
- A replace Alpaca accepted and then rejected because the order before it had already filled is Alpaca working correctly. The order that filled is judged. The same for a raise still on its way when the take-profit sold (both its stops cancelled, never in force): not a broken link.
- A 404 counts as "0 shares" only when it is Alpaca's definite "position does not exist". Any other 404 is "not read".

**K1: raise the stop twice, the raised stop sells.** One run:
- **PASS:** all of these:
  - The first raise is accepted.
  - Each raise gives a new order that names the old one, and the old one reads `replaced`.
  - The first raised stop is seen in force under its new id.
  - No later raise that Alpaca accepted ends rejected or expired without ever being in force.
  - The take-profit is still live in the reads after the first raise (excused when a raised stop sold: then its time decides).
  - A second raise is accepted.
  - A raised stop sells in full.
  - The take-profit is cancelled by Alpaca, not early (above), and within 5 s of the sale, with no read showing the stop still `held` more than 1 s after that cancel.
  - No order is left, no share is left, and the clean-up sold nothing.
- **FAIL:** any of these:
  - The first raise is refused, or a second raise is refused 0.2 percent or more under the price (the stop read waiting, its take-profit live, as under "A refused raise" above).
  - The orders are not linked as above.
  - Any raise is accepted but that stop ends rejected or expired without ever taking effect (and not because the stop before it had filled; while the stop before it may still be selling, as when it reads `held` with its take-profit ended, or could not be read, it is NOT SETTLED; the new order is read first, then the old one again).
  - The raised stop ends rejected, expired or cancelled while the shares are still held.
  - Note: a raise 1 cent under the price that Alpaca accepts and then rejects is a FAIL as written (the trail itself never raises that close). Read the record before calling the trail broken.
  - The take-profit is cancelled early (above); or, when a raised stop sold, stays live (read more than 1 s after the sale), also fills, or ends rejected or expired.
  - Nothing sold and the stop stood untriggered 11 s or more after its take-profit was cancelled (as above).
  - After a raised stop sold: an order is confirmed open by its own id, or the clean-up had to sell. (When nothing sold, the clean-up cancels and sells as it should; that is no FAIL.)
- **NOT SETTLED:** anything else. Examples: the price never reached the raised stop; only one raise took effect; a second raise was refused closer than 0.2 percent to the price (that can be the price itself: the tool then tries once more, 1 s later, 0.3 percent under a fresh price, as Michael allowed for the trial only); the cancel and the sale are more than 5 s apart, or a read showed the stop still `held` more than 1 s after the cancel (the spread is recorded and printed).
- **NOT SETTLED for "no price fall"** (the case Michael's answer 3 of about 5:50 PM allows; his words of about 6:00 PM: "No price fall" means the raised stop was still waiting untriggered and nothing sold. A slow sale, a missing time or an unclear answer is not covered by that allowance.) is told apart from FAIL by the recorded facts. A **FAIL** is a raised stop that Alpaca refused, ended, dropped or did not honour, or that was still `held` 11 s after a cancelled take-profit (the list above). **No price fall** needs all of these:
  - The run ended complete, its last look was whole, and the tool had sent no cancel.
  - At least 2 raises, every one accepted, linked and seen in force, with the take-profit still live after the first.
  - At the last look, the last raised stop is `held` and unsold, its take-profit live and unsold, the share held, and the open list was read.
  - Every read of the stop while watching it said `held`.
  - After each raise made to trigger it, at least one price was read, and all of them were above that raised stop. The price is the latest trade on the free feed only when the trade's own time is more than 1 s after the raise's answer (the margin for the two clocks) and it is at most 10 s old. Else it is the bid of a quote that is at most 10 s old and narrow (at most 2 cents or 0.2 percent wide), and whose own time is after the raise's answer by the same margin, or that is the very quote the raise was priced from. Else there is no price.
  - Even one read that shows the stop settling (pending) loses the allowance, also when later reads say `held`. That errs on the safe side.
- **NOT SETTLED for any other reason** is not covered, and is printed: a slow sale, a missing time, a time limit, a 429, an unclear answer, an error, a refused second raise, orders still settling, a look cut short, the take-profit sold, the price not read, or the price reached the raised stop and no sale was seen (read the record: the free feed is one exchange).
- **Step K1:** PASS with 2 passing runs on 2 different stocks and no failed run. FAIL with any failed run. Else NOT SETTLED. "No price fall" for the step: every K1 run passed, read no price fall, or bought nothing, and at least one read no price fall. K1 has 3 tries planned, and more if time is left. **For Michael to know:** a K1 run that bought nothing is not counted when another read no price fall, so one real try can be enough for the allowance.
- **The odds:** a run settles only if the price falls 1 cent or more under a fresh price within 12 s of a raise, at most 3 times a run (then up to 25 s more for the stop to sell, inside the run's 85 s limit; no raise is sent over a stop already seen to have triggered, but one can still meet a stop that triggers as it is sent, and Alpaca then refuses or rejects it), and that on 2 different stocks. On 2026-11-23, of 3 stocks, APG's stop sold, CGNX's did not trigger in 15 s, and UMC's move was refused (the same price). So NOT SETTLED is quite possible.

**K2: raise the stop, then a close-out move.** One run:
- **PASS:** all of these:
  - The raise is accepted, linked and seen in force, as in K1.
  - The first move is accepted.
  - A take-profit that a move gave sells in full (within 5 s, or after one second move at a fresh price).
  - The final stop is one a raise gave, and is cancelled by Alpaca, not early (above).
  - No order is left, no share is left, and the clean-up sold nothing.
- **FAIL:** any of these:
  - The raise is refused (the stop read waiting, its take-profit live, as under "A refused raise" above), or the first move is refused (a refused move whose take-profit reads cancelled or being cancelled, as when its stop triggers, or sold or selling, or could not be read afterwards, is not a refusal: the exits' own rules below decide).
  - The orders are not linked, or the raised stop never took effect (as in K1).
  - After the sale the raised stop is cancelled early, still waits (held or accepted, read more than 1 s after Alpaca's time of the sale), also fills, or ends rejected or expired; or the final stop is one no raise gave.
  - The take-profit ends without selling and the stop has ended unsold too, or still waits untriggered. A cancelled take-profit can be its stop's trigger, which can read `held` for up to 7.7 s: then only when the stop is still `held` 11 s after that cancel, as in K1 (the tool looks until 12 s).
  - The raised stop is ended by Alpaca with nothing sold, whatever became of the move (also when no move could be priced).
  - After the moved take-profit sold: an order is confirmed open by its own id, or the clean-up had to sell.
- **NOT SETTLED:** anything else. Examples: the price never came to the moved limit; the take-profit was cancelled because the raised stop triggered (the stop still `new`, or sold).
- **Step K2:** as step K1. The time to fill is recorded and is not part of the verdict (the stack waits 2 s).

**K4: raise the stop on 3 shares, then a part of the take-profit sells.** One run:
- **PASS:** all of these:
  - The raise is accepted and seen in force.
  - A partial fill of the take-profit is seen (a read, or Alpaca's fill records).
  - The raised stop is cancelled by Alpaca, not before the first part (above) and at most 5 s after it.
  - It was cancelled while the rest was still unsold (one look showing both, the take-profit not yet ended; the take-profit still partly filled at the last read; or its cancel time before the last part's fill time).
- **Alpaca's fill records** count only when they add up to at least what the last read showed sold, and agree with the partial fill a read saw. A single record of 3 after a read saw 1, or a whole fill with only the last part recorded: NOT SETTLED.
- **FAIL:** any of these:
  - The raise is refused (the stop read waiting, its take-profit live, as under "A refused raise" above), or the raised stop never took effect.
  - The raised stop is cancelled before the first part, or more than 5 s after it (Alpaca's times).
  - It is still live in a look 6 s or more after the first part, unless Alpaca's own cancel time is inside the 5 s, which beats a look. (5 s, plus 1 s because a look carries this Mac's clock and the fill time is Alpaca's. When Alpaca's fill time is missing: 5 s after the Mac's own first sight of the part.)
  - It fills, is rejected or expires, or is one the raise did not give.
  - The take-profit ends (cancelled, rejected or expired) with shares unsold.
  - **Exits dropped with nothing sold:** the raised stop, or the take-profit while the stop waits, or both at once, were ended by Alpaca with nothing sold. (A cancelled take-profit with its stop still `held` can be the stop's trigger: a FAIL only when it is still `held` 11 s after that cancel; the tool looks until 12 s, inside the trial's limit.) This is checked first of all. It beats "the move was refused or never sent" and a trial cut short, once both were read before any cancel of the tool's own. The clean-up's first read, made before it cancels anything, counts too, but only when EVERY stop of the trial was read and is over, and no stop or take-profit had sold anything: the newest stop read ended (cancelled, rejected or expired), and each one before it ended or replaced by another of the trial's. A stop that reads `new` (selling) or pending, is unread, or was replaced by one the trial does not know, means no drop was shown. A later passing run does not undo it. **The same holds in K1, K2, K6 and K9,** even when the trial was cut short.
  - With no partial fill, after the whole order sold at once, the raised stop still waits (read more than 1 s after Alpaca's time of that sale), sold too, ended otherwise, or was cancelled early.
- **NOT SETTLED, "no partial fill seen"** (the case Michael's decision 2 allows): a move was accepted, and either nothing sold and the raised stop still waits, or the whole order sold at once and the raised stop was cancelled not before that fill.
- **NOT SETTLED for another reason**, which is printed: the exits were intact but the move was refused or never sent; the stop was cancelled only as the last part filled; a time, a read or the fill records are missing or do not agree; an order still settling; a time limit. If no stock fits three shares within the day's largest position, K4 is "not run".
- **Step K4:** PASS with 1 passing run and no failed run. FAIL with any failed run. Else NOT SETTLED.

**Clean-ups.**
- **PASS:** every trial ended flat with no surprise; the last look at the whole account was flat; no check between trials found shares or orders after a first buy; and the record is whole.
- **FAIL:** any of those was seen otherwise. This includes shares that are not the trial's own, and a buy with no clear answer that was not found in 15 s (it may still land, so it is not called flat). How long each waits for a slow list before it counts:
  - A clean-up: up to 4 rounds, about 15 to 60 s in all against the fake broker. It reads its own orders by id, and looks at the account 5 times over 5.5 s in each round that gets that far.
  - More shares held than the trial owns: read again over 7 s before it is a surprise.
  - A check between trials: 4 looks over 3.5 s. The last look: 5 looks over 5.5 s. Once a clean-up has itself seen the account flat, a later look that still shows shares or orders after its wait is taken as real.
- **NOT SETTLED:** the record is not whole. Examples: a trial that began and has no result, no end row, an error, a row that could not be written, a half-written line, or a check after a first buy, or the last look, that could not be read. (The tool still prints NOT FLAT for an account it could not read.)

**UNCAPPED TEST STEPS** (Michael's decision 2 of 2026-11-30, and his answer 3 of about 5:50 PM CT that day):
- **NOT MET:** K1, K2, K4 or the clean-ups FAIL, or K6 (the take-profit 20 percent away) FAILS: uncapped entries or their moves did not work; pending Michael. (K6 counting here is the builder's addition.)
- **MET, in three ways, all with K2 and the clean-ups PASS:**
  - K1 and K4 PASS.
  - K1 PASS, and K4 NOT SETTLED only because no partial fill was ever seen (below).
  - K4 PASS, and K1 NOT SETTLED only for no price fall (above). It is printed "step 1 not settled (no price fall): allowed by Michael's decision of 5:50 PM; not a pass".
- **NOT SETTLED, K1 and K4 both not settled** (for whatever reason): nothing ships without Michael's written yes that night. The tool prints "steps 1 and 4 both not settled: nothing ships without Michael's written yes tonight; post the results and wait"; the builder posts the results and waits.
- **NOT SETTLED (not shipped by the written rule; Michael decides):** K1 or K4 not settled for any other reason; K2 not settled; or the clean-ups not settled (a crash or a record problem). The reason is printed.
- "K4 not settled only because no partial fill was ever seen" means every K4 run either ended complete with its raise in force and "no partial fill seen" as above, or bought nothing, and at least one was the first kind. It is printed "not settled, no partial fill seen: allowed by Michael's decision; not a pass".
- K6's own verdict is printed beside the line.

**CAPPED TRAIL STEPS:**
- **NOT MET:** K1, K2, K4 or the clean-ups FAIL.
- **MET:** K1, K2, K4 and the clean-ups all PASS.
- **Waits for a real partial fill:** K4 has not passed, and nothing above failed.
- **NOT SETTLED:** K4 passed and K1, K2 or the clean-ups are not settled. (The 5:50 PM allowance is for the uncapped test only.)

**Recorded, never judged: how long Alpaca holds each raise** (Michael, about 8:00 PM CT). For every accepted raise: when it was sent and answered; Alpaca's own stamp of the replace on the old order (`replaced_at`), which is the better figure, printed against the answer (it can be a few hundredths before it: two clocks); how many reads showed `pending_replace` on either order, and the first and last of them; and two bounds from the reads: the last read that really showed the new stop not yet in force (the old stop still standing or being replaced, or the new one still on its way), stamped when that read was sent, and the first that showed it in force, stamped when that read was answered. A read that shows the old stop `replaced`, or that does not hold the new stop and could not, is never counted as "not in force". The summary prints the longest hold only among raises that a read really showed still on their way, with both bounds. When there is none it says "no read showed any raise still on its way" and when the first reads that showed the raised stops came (we only know they were there by then). It adds no request.

**Limits the tool's buys respect.**
- The day's largest position: quantity times the highest price seen, plus half a percent, checked right before every buy.
- The loss stop: at the start and before every trial it refuses if a daily loss stop is stored today, if today's loss is at or past the day's loss stop, or if either cannot be read.

K6's take-profit is 20 percent above the price seen just before the buy: a bracket's take-profit is sent with the buy, so it cannot be set from the fill.

## (copy from archive 2) Michael's answers on raise counting, pairs, the trial steps and the tests (2026-11-30, about 5:50 PM CT), saved verbatim

> Michael's answers (2026-11-30, about 5:50 PM CT). Save verbatim in the C2 log and pass word for word to the trail builder, the trial-tool builder and all reviewers.
>
> 1. Raises in the budget: count them APART from the shared safety budget. A raise does not reserve from P1 or P2 and never takes room from any safety work. It is bounded by its own limits only: at most 12 raises a minute and 3 in 5 s, one at a time in the account, only when the sell queue is empty, and only while Alpaca's remaining requests are 100 or more (checked before the raise's first request). Each raise still goes through the full sell gate asking Alpaca (3 requests). Without room it is dropped, never left waiting, never retried, and entries never give way for it. The raise's own lookup after an unclear answer follows the same rules. Group 1 checks that a raise can never push Alpaca's remaining below the 80 reserve or delay any P1 or P2 try. Tell me in one line what changed from the plain version.
>
> 2. Exit pairs are never raised for now (brackets only), as the partial-fill guard already gives. Revisit when capped trailing is switched on. Confirm the tests cover a pair never being raised.
>
> 3. Trial step 1: if it ends "not settled" (no price fall in the window), the trail may still ship Tuesday night when steps 2 and 4 pass by the written criteria and both groups pass; Wednesday's uncapped paper test then shows it live. A step 1 that ends "failed" (a raised stop that misbehaved) still blocks the ship. Write this into the trial's pass criteria in the log, with how "not settled" is told apart from "failed".
>
> 4. Drop step 3 from Tuesday's trial and use its time for another try at step 1. Note in the log that a move sent straight after a raise's answer stays unmeasured on paper.
>
> 5. The other three trail questions (the plain stop, stop, trail off): I have not seen them. Post each as a plain question: what the situation is, a short example, the options, what each option does, and your recommendation. Nothing on those three is built past the safe choice until I answer.
>
> 6. The test that fails only in the main checkout: fine to fix before the merge, provided it still refuses to run beside the key file, and no test ever reads or prints the key file.
>
> Unchanged: the 10:15 AM post in commands saying whether the trial runs Tuesday or moves to Wednesday; 3 or more review rounds per group with all available time used; deploys only through the checker from a clean clone before 8:00 AM CT; market-hours deploys need Michael's written yes; no money-touching change beyond what was asked; every loop bounded with backoff; no tokens or keys printed; never skip the secret scan or touch git hooks; folder rule for you and every subagent; paper only.

- **Builder's reading of item 3, for Michael to correct:** with step 1 "not settled", steps 2 and 4 must both be PASS (a step 4 "not settled" is then not enough); with step 4 "not settled, no partial fill seen", step 1 and step 2 must both be PASS (decision 2 of about 4:00 PM). Both not settled: does not ship.

## (copy from archive 2) Michael's answers to the three trail questions (2026-11-30, about 6:00 PM CT), saved verbatim

> Michael's answers (2026-11-30, about 6:00 PM CT). Save verbatim in the C2 log and pass word for word to the trail builder, the trial-tool builder and all reviewers.
>
> The three trail questions, your recommendations accepted:
> 1. Plain stop with a late list: B. After a partly filled exit pair has ended, the leftover shares are sold at market at once (no plain stop, no second pair), even if Alpaca's list still shows the old bracket. Same ending as my answer 3 for a partly filled pair.
> 2. Stop: A. No raises while any stop flag is on (my stop, flatten or the loss stop). Stops stay where they are until resume; resume brings trailing back.
> 3. Trail off, then on again: B. A later "trail on uncapped" the same day trails the earlier uncapped positions again, from where their stop stands, never down, under the same rules as any raise.
>
> Your two readings, confirmed:
> 4. If trial steps 1 and 4 both end "not settled", nothing ships without my written yes that night. Post the results and wait.
> 5. "No price fall" means the raised stop was still waiting untriggered and nothing sold. A slow sale, a missing time or an unclear answer is not covered by that allowance.
>
> Also:
> 6. The 1 s cap on a safety sale's total wait (however many waits stack) is within what I approved. Every wait is stored.
> 7. The one-exit-pair-per-position fix may ship on its own, off hours through the checker from a clean clone, once it passes both groups, even if the trail has not. Fix the 20 s remainder delay first.
> 8. If the trail does not pass both groups in time, nothing from it ships and the uncapped test moves; post in commands which way it is going. Do not shorten reviews to make the deadline.
>
> Unchanged: 3 or more review rounds per group with all available time used; deploys only through the checker from a clean clone before 8:00 AM CT; market-hours deploys need my written yes; no money-touching change beyond what was asked; every loop bounded with backoff; no tokens or keys printed; never skip the secret scan or touch git hooks; folder rule for you and every subagent, including reviewers' test helpers (no /tmp); paper only.

## (copy from archive 2) Michael's answers on A1 and A2 (2026-11-30, about 8:00 PM CT), saved verbatim

> Michael's answers (2026-11-30, about 8:00 PM CT). Save verbatim in the C2 log and pass word for word to the trail builder and all reviewers.
>
> A1: Option B. When a raise Alpaca was holding settles during a running sale, the sale sends one more cancel of that stop by name. One cancel only, bounded and logged, through the existing sale path's limits; nothing else in the sale path changes. Tuesday's trial records how long Alpaca holds each raise. If B has not passed both groups by the deadline but the rest of the trail has, the trail ships without B (switched out, not half built) and B follows in a later release.
>
> A2: Option A. The floor stays at 100 remaining. Write the rule plainly in the log as: "Raises never draw on the stack's safety budget. At Alpaca's shared 200 a minute they can delay a safety try only on a day already running near that limit." Then in one line: why "raises pause while any P1 or P2 try is waiting or was just refused for room" was not among the options (no change needed if it adds nothing).
>
> Unchanged: 3 or more review rounds per group with all available time used; deploys only through the checker from a clean clone before 8:00 AM CT; market-hours deploys need my written yes; no money-touching change beyond what was asked; every loop bounded with backoff; every test or wait, reviewers' included, has a time limit; no tokens or keys printed; never skip the secret scan or touch git hooks; folder rule for you and every subagent; paper only.

- **A2's rule, in Michael's words:** "Raises never draw on the stack's safety budget. At Alpaca's shared 200 a minute they can delay a safety try only on a day already running near that limit."
- **Why "raises pause while any P1 or P2 try is waiting or was just refused for room" was not among the options:** it was in the trail builder's round 2 report; the coordinator left it out by mistake. Not measured; group 1 measures it in round 3. No change if it adds nothing.
- **Round 2 of the trail and the pair fix (on `00e9d1b` and `84f7249`):** the pair fix PASS in both groups (a third round follows, Michael's rule); the trail CHANGES REQUIRED in both groups: lookups without a limit (208 requests a minute with 12 hidden successors), a second raise stacking a safety sale's wait to 1.25 s, a close-out move in pieces counted as the partial-fill guard; A1 and A2 to Michael (answered above). Nothing under checks 2, 7 or 10. Round 5 of the trial tool (on `fa14d52`): group 2 PASS; group 1 CHANGES REQUIRED on one verdict fault (a healthy K4 run could read FAIL); round 6 in build.

## (copy from archive 2) Michael's recovery instructions after the usage limit (2026-11-30, about 8:50 PM CT), saved verbatim

> Recovery after the usage limit (Michael, 2026-11-30, about 8:50 PM CT). The limit is reset. Do these in order and post the recovery report (step 6) before resuming builds or reviews.
>
> 1. Re-read CLAUDE.md, PROJECT_STATE.md and the C2 log from "Michael's trailing-stop request (2026-11-30...)" to the end, including my answers of 4:00, 4:15, 4:25, 5:50, 6:00 and 8:00 PM.
>
> 2. Inventory every working copy (the main checkout, every clone or worktree in your scratch folder, each subagent's copy). For each: path, branch, HEAD commit, whether HEAD is pushed, and uncommitted changes (git --no-optional-locks status, diff stat). Do not reset, discard, stash, delete or overwrite anything yet.
>
> 3. Mutation tests: the agent running mutate2.py was cut off. Check every copy it touched for a mutated source file left behind: compare each against its own branch HEAD and against the mutation tool's original. Restore only exact originals, and only where the difference is provably the mutation. Say which files you checked and the result. If anything is uncertain, stop and ask me.
>
> 4. Interrupted work, each one: what it had done, what is committed, what is uncommitted and still sound, what is lost: trial-tool builder, round 6 (after fa14d52); trail builder, round 3: option B behind its switch, my 8:00 PM answers (after 00e9d1b); pair fix, the extra tests and brief lines (after 84f7249); group 1 and group 2 trail reviews that "finished" in 8 s: treat as NO verdict unless a full report with a verdict exists; if so, quote where it is. Keep sound uncommitted work by committing it to its own branch (secret scan on, hooks untouched, labelled "work in progress, not reviewed"). Redo anything lost from the log; nothing is reconstructed from memory.
>
> 5. Processes: list every process and background shell you or any subagent started. Tuesday's three waits must still be set: confirm each by its own marker, not pgrep on its own name, and state the time each fires. Stop any leftover test, mutation or review processes, and remove stray files they wrote (inside the repo or scratch only).
>
> 6. Post the recovery report to me: the inventory, the mutation check, what was kept and what was lost and will be redone, the waits' status, and the plan below with times.
>
> 7. Then resume without waiting for me, unless step 3 or 4 found something uncertain: a. Pair fix: finish its tests and brief lines, round 3 with both groups. Deploy before 8:00 AM CT only if both pass, through the checker from a clean clone. b. Trial tool: round 6 fixes, then both groups on the same commit, in time for the 10:15 AM post. c. Trail: option B behind its constant switch (off must leave the code unchanged, proven), group 1's measurement of the "raises pause while a safety try waits" option, then round 3 with both groups. It ships Tuesday night only under my existing conditions. Every review round starts fresh on a named commit. A review that ends without a full verdict does not count as a round.
>
> 8. If another limit is likely: commit each subagent's work to its branch at every sound step, so a cut-off loses minutes, not rounds. Do not lower review rounds to save usage. Do not restart this session (it ends Tuesday's waits); the update can wait until after Tuesday's end-of-day review.
>
> Unchanged: 3 or more review rounds per group with all available time used; deploys only through the checker from a clean clone before 8:00 AM CT; market-hours deploys need my written yes; no money-touching change beyond what was asked; every loop bounded with backoff; every test or wait has a time limit; no tokens or keys printed; never skip the secret scan or touch git hooks; folder rule for you and every subagent (no /tmp); paper only.

- **Recovery (8:50 to 8:57 PM CT):** 60 git copies in 37 scratch folders, every HEAD on the remote; no mutant left behind (249 mutations in the trail builder's lists all have their original text in its tree, no mutant text; the trial tool's 425 listed changes: 415 originals present, 10 since rewritten by the builder itself); saved uncommitted, unreviewed work: `wip-tool-r6` `aced79d`, `wip-trail-r3` `db9a497`, `wip-pair-r3` `32e13f9`; lost: the builders' final reports. The trail reviewers' 8 s replies were acknowledgements, not verdicts. No leftover process. Tuesday's waits (9:50 AM, 10:30:15 AM, 3:05:30 PM) running.

## (copy from archive 2) Michael's two additions to the recovery plan (2026-11-30, about 9:00 PM CT), saved verbatim

> Recovery report received (Michael, 2026-11-30, about 9:00 PM CT). Carry on with the plan. Two additions:
>
> 1. Leave ~/Projects/sib-tech-wt-cap60 and the other old worktrees and scratch copies as they are. Do not open, prune or delete them. Cleanup waits for my yes after the freeze.
> 2. Before you judge Tuesday's trial, read the trial's pass criteria in the log in full, every line, not in part.
>
> Everything else unchanged.

- **Before judging Tuesday's trial: read every line of "The trial tool's pass criteria, written before the run" in this log, in full, untruncated.**

## (copy from archive 2) Michael's answers on the pause option, 5a and the lookups (2026-11-30, about 9:50 PM CT), saved verbatim

> Michael's answers (2026-11-30, about 9:50 PM CT). Save verbatim in the C2 log and pass word for word to the trail builder and both trail reviewers.
>
> 1. The pause-raises option: agreed, no change, since raises already hold while any protection work runs or waits.
>
> 2. Case 5a: option B. The trail asks again every 20 s instead of 30 to 60 s while a list hides a raised stop and live updates are silent or down. Both groups check it in round 4.
>
> 3. Those lookups are protection work, so they stay in the safety budget (unlike raises, which stay counted apart). But your worst case is 76 in the first minute for 12 positions, against a shared minute of 75, and B adds about 15. In round 4, group 1 shows with numbers, with B, for 1, 6 and 12 hidden positions: the lookups' class (P1 or P2), the most they take in any minute and any 5 s, and that no P1 sale, stuck retry, close-out retry or loss-stop re-sell is delayed or refused because of them. If they could crowd out a sale, cap them so they cannot, and tell me what the cap costs in detection time. That cap is approved within this case only; nothing else in the budget changes.
>
> Unchanged: 3 or more review rounds per group with all available time used; the pair fix may ship alone once both groups pass; deploys only through the checker from a clean clone before 8:00 AM CT; market-hours deploys need my written yes; no money-touching change beyond what was asked; every loop bounded with backoff; every test or wait has a time limit; no tokens or keys printed; never skip the secret scan or touch git hooks; folder rule for you and every subagent; paper only.

- **Coordinator's correction to its own wording (sent to Michael):** two kinds of lookup were run together. The order sync's lookups of positions whose copy changed (at most 76 in the first minute for 12 positions, then 24) use the sale's safety budget; B's 15 more are the freshness asks, counted apart with the raises (at most 36 a minute and 9 in 5 s). Both are measured in round 4. Michael's item 3 was read to cover the sync's lookups; whether the freshness asks should also count in the safety budget is put to them.

## (copy from archive 2) Michael's answers on the wider 20 s rule and the lookups' class (2026-11-30, about 9:55 PM CT), saved verbatim

> Michael's answers (2026-11-30, about 9:55 PM CT). Save verbatim in the C2 log and pass word for word to the trail builder and both trail reviewers.
>
> 1. Yes to the wider rule: the 20 s pace applies whenever the list hides a raised stop, connected or not. The repeated asks stay counted with the raises, inside the trail's own 36 a minute, and raises give up room to them.
>
> 2. No: neither kind of lookup starts reserving from the 75. Your reading and group 1's correction stand; my earlier "stay in the safety budget" rested on the 76 being inside the 75, which they are not. Measure both kinds separately at 1, 6 and 12 hidden positions as planned. Add a cap only if the numbers show a sale delayed or refused, and bring me what it costs in detection time.
>
> Unchanged: 3 or more review rounds per group with all available time used; the pair fix may ship alone once both groups pass; deploys only through the checker from a clean clone before 8:00 AM CT; market-hours deploys need my written yes; no money-touching change beyond what was asked; every loop bounded with backoff; every test or wait has a time limit; no tokens or keys printed; never skip the secret scan or touch git hooks; folder rule for you and every subagent; paper only.

## (copy from archive 2) Michael's answers to the six trail questions (2026-12-01, about 5:10 AM CT), saved verbatim

> Michael's answers to the six trail questions (2026-12-01, about 5:10 AM CT). Save verbatim in the C2 log, commit and push, then do nothing more until the 9:50 AM wait, as planned. Do not start building or reviewing now.
>
> 1. The hang: limit that lookup to 1 s (your recommendation).
> 2. The fallback: Infinity. Never cancel a bracket because lookups go unanswered. Reason: during an outage, a cancel could take down a live stop with no way to place the replacement.
> 3. The pace after a partial take-profit: leave it at up to 60 s.
> 4. Store the raised price, so a restart never places a fresh stop below the raised stop in force. Money-touching: group 1.
> 5. Outside traffic above 150 a minute: no cap.
> 6. 30 positions partly filled at once: no change.
>
> These change the design, so the trail's three-in-a-row count restarts with them. The trail work resumes after Tuesday's mid-day review, in the new session after my restart. Each group may use up to 8 more rounds. If the trail cannot pass both groups in time for Tuesday night, nothing from it ships and Wednesday runs the percent bracket alone; say so in your 10:15 AM post.

- **For the new session (coordinator's note, not a decision):** answer 2 and the code at `be6e189` differ in one case. A take-profit part filled whose raised stop Alpaca KEPT, with lookups unanswered, still has that live stop cancelled and replaced (group 1: 16 of 16 in a 60 s outage, 300 ms in the simulator), because the wait applies only while the copy shows the take-profit whole; without that, round 5's fault returns (a loss the copy shows waits for the whole outage). Alpaca has been seen to cancel the stop at the first piece, so the copy normally tells the truth. Ask Michael which he means before building; it was in the round 5 and 6 reports as a cost.
- **Start of the new session:** base `trail-2026-11-30-r7` (`be6e189`, pushed). To build: the 1 s limit on that lookup; the raised price in `trail_state`; group 2's round 7 text (every known not-met case listed, not "the one known case"). `UNANSWERED_STARTS_MS` stays Infinity; the changed-copy pace, the caps and the 30-position case unchanged.

## (copy from archive 2) Michael's answer on the partly filled take-profit, and the restart plan (2026-12-01, about 7:05 AM CT), saved verbatim

> Michael (2026-12-01, about 7:05 AM CT). Save verbatim in the C2 log, commit and push, then keep waiting for 9:50.
>
> 1. Partly filled take-profit with lookups unanswered: B, keep it as built. Once a take-profit has partly filled, the position is treated as a loss and protected at once, because Alpaca cancels the stop at the first piece. This is the one exception to answer 2's "never cancel on unanswered lookups".
>
> 2. Restart plan: I will restart this session after today's mid-day review, not after the end-of-day review. The 9:50 and 10:30 waits will have fired by then. The new session re-creates the end-of-day wait (after the 3:05 PM daily summary). Before I restart, I will ask you for a handoff: PROJECT_STATE.md and the C2 log brought fully up to date, every builder and reviewer stopped at a clean boundary, every background process and wait listed and stopped, and the waits the new session must set again written down.

## (copy from archive 2) The trailing-stop trial, run (Tuesday 2026-12-01, 10:34 to 10:48 AM CT)

Run from the clean clone of `17c2c33` (blobs core `fd4f79bb`, judge `0148e7d8`, runner `e8e48271`) after the 10:30 close-out was flat (10:30:14) and Michael's own `stop` (10:33:58). Record `trial-2026-12-01.jsonl` (32 rows). Every criteria line above was read in full before judging; the offline re-judge (`--criteria`) gave the same lines. The account was flat by the tool at the end and by a separate read at 10:49 (0 positions, 0 open orders). 459 requests, lowest remaining 184, 841 s, no surprise, no record failure.

| Step | Result |
| --- | --- |
| K1 raise twice, the raised stop sells | **not settled, "no price fall"**: 1 of 3 passed (GEN, 1.94 s from the take-profit's cancel to the sale); JBS and NLY: raised stop still `held`, price never at the stop |
| K2 raise then a close-out move | **pass**, 2 of 2 (NLY, LIND) |
| K3 | not run (Michael's answer 4 of 5:50 PM) |
| K4 a part of the take-profit sells | **pass**, 1 of 1 (GEN, 3 shares) |
| K5 our own order name kept | pass, 5 of 5 |
| K6 a take-profit 20 percent away | pass (JBS) |
| K7 cancel on a raise on its way | not run, not settled |
| K8 a stop-only entry's stop raised | pass, 3 of 3 (two ended early on request room); its trigger: not settled |
| K9 an exit pair's stop raised | not run, not settled |
| Clean-ups | pass, 10 of 10 |

- **UNCAPPED TEST STEPS: MET** (K2, K4 and the clean-ups pass; K1 not settled for no price fall, allowed by Michael's decision of 5:50 PM; not a pass). K6 pass. **CAPPED TRAIL STEPS: NOT SETTLED** (K1).
- **How long Alpaca holds a raise (Michael's 8:00 PM request, A1's figure):** by Alpaca's own stamp against the answer, from 0.00 s before it to 0.02 s after, on all 18 accepted raises, all 18 seen in force; the longest answer 0.08 s; no read showed `pending_replace`. So no raise was held. (The first reads that showed the raised stop came 0.05 to 1.60 s after the answer, which is when it was first read.)
- After a raise, Alpaca's order reads showed the old stop as still live in 2 looks and no stop where one was shown before in 5, the last 2.0 s after the answer; "today's checks would have read the stop correctly in all 20 looks".
- What was not measured: K7 (a cancel while a raise is on its way) and K9 (pairs), the request room ran out, so each stays unmeasured on paper. Stop and take-profit pairs, partial fills with a raise: one (K4).
- Research input for a human decision, never an instruction to act. Paper only.

The tool's printed lines:

    symbols: GEN, JBS, NLY, LIND, TXT
    K1 run 1 on GEN: pass; flat after it; 55 requests in 61 s
    K1 run 2 on JBS: not settled; flat after it; 62 requests in 61 s
    K2 run 1 on NLY: pass; flat after it; 34 requests in 8 s
    K2 run 2 on LIND: pass; flat after it; 34 requests in 7 s
    K4 run 1 on GEN: pass; flat after it; 33 requests in 10 s
    K1 run 3 on NLY: not settled; flat after it; 56 requests in 45 s
    K6 run 1 on JBS: pass; flat after it; 32 requests in 7 s
    K8 run 1 on NLY: pass, ended: the trial's time limit (waiting for request room); flat after it; 59 requests in 43 s
    K8 run 2 on LIND: pass, ended: the trial's time limit (waiting for request room); flat after it; 59 requests in 44 s
    K8 run 3 on GEN: pass; flat after it; 28 requests in 7 s
    WHAT EACH STEP FOUND (K1 to K9 are the trial's steps 1 to 9; "not settled" means the trial did not see enough to say yes or no; it is never a pass)
    K1 raise the stop twice, the raised stop sells: not settled (1 of 3 passed; 2 needed): no price fall
       GEN, run 1: pass; from the take-profit's cancel to the sale 1.94 s
       JBS, run 2: not settled (the raised stop was not seen to sell; the price never fell to the raised stop)
       NLY, run 3: not settled (the raised stop was not seen to sell; the price never fell to the raised stop)
    K2 raise the stop, then a close-out move: pass (2 of 2 passed; 2 needed)
       NLY, run 1: pass
       LIND, run 2: pass
    K3 a close-out move sent straight after a raise: not run (dropped by Michael's answer 4 of 5:50 PM; a move sent straight after a raise's answer stays unmeasured on paper)
    K4 raise the stop, then a part of the take-profit sells: pass (1 of 1 passed; 1 needed)
       GEN, run 1: pass
    K5 the raised stop keeps our own order name: pass (5 of 5 passed; 2 needed)
    K6 a take-profit 20 percent away (uncapped), raised and moved: pass (1 of 1 passed; 1 needed)
       JBS, run 1: pass
    K7 a cancel sent while a raise is on its way: not settled (0 of 0 passed; 1 needed)
    K8 a stop-only entry's stop can be raised: pass (3 of 3 passed; 3 needed)
       NLY, run 1: pass; it ended early: the trial's time limit (waiting for request room)
       LIND, run 2: pass; it ended early: the trial's time limit (waiting for request room)
       GEN, run 3: pass
    K8 also: a raised stop-only stop sells: not settled (0 of 3 passed; 1 needed)
    K9 an exit pair's stop is raised, then its limit moved: not settled (0 of 0 passed; 1 needed)
    Clean-ups: every trial ended flat: pass (10 of 10 passed; all needed)
    After a raise: today's checks would have read the stop correctly in all 20 looks.
       Orders shown late: the old stop as still live in 2 reads, the old stop only as replaced in 0, no stop where one was shown before in 5; the last 2002 ms after the answer.
    How long Alpaca held each raise (18 accepted raises, 18 seen in force): no read showed any raise still on its way; the first reads that showed the raised stop came 0.05 s to 1.60 s after the answer (we only know it was there by then).
       The better figure, Alpaca's own stamp of the replace: from 0.00 s before the answer to 0.02 s after the answer (two clocks, so a few hundredths either way). The longest answer took 0.08 s; no read showed pending_replace.
    UNCAPPED TEST STEPS: MET (K2, K4 and the clean-ups pass; step 1 not settled (no price fall): allowed by Michael's decision of 5:50 PM; not a pass). The 20 percent take-profit (K6), which uncapped needs: pass.
    CAPPED TRAIL STEPS: NOT SETTLED (K1 not settled: no price fall).
    done

<!-- SPLIT 2 HEADER ENDS: everything below this line is the original log text, byte for byte -->

## (copy from archive 3) Michael's answers on the trail, the trial rerun, the reviews and the waits (2026-12-01, about noon CT), saved verbatim

> Michael's answers (2026-12-01, about noon CT). Save verbatim in the C2 log, commit and push.
>
> 1. Yes, resume the trail now: the 1 s lookup limit, the stored raised price, and the full list of known not-met cases. Before building, confirm in one line whether answer 2 ("Infinity": never cancel a bracket because lookups go unanswered, except after a partial take-profit per my 7:05 AM answer) is already in the code at be6e189. If not, it is a fourth item. Each group may use up to 8 more rounds; the three-in-a-row count restarted with my 5:10 AM answers. Nothing ships unless both groups pass before 8:00 AM CT; a shipped trail stays switched off until I send "trail on uncapped".
> 2. Yes, I accept the 1 s limit's remainder.
> 3. Yes: the mid-day and end-of-day reviews measure, read only, whether a stop can trigger while its entry is still filling (IEX trades below the stop during the fill, and whether it fired), with the evidence strength stated.
> 4. I want K7, K9 and K8's missing sale run again. Not tonight: the trail comes first. On Wednesday during the day, reorder the trial tool so K7, K9 and K8's sale run first (with the owed k1Why test), both groups review it, and the run is at Thursday's mid-day pause with my stop. K1 retries go in that run only if the trail has not shipped.
> 5. If the trail ships, the reviews count live K1 cases: every raised stop that sells under trail on uncapped, from the stored raise rows, with Alpaca's times.
> 6. I will trade this afternoon (resume, then go). The end-of-day review reports especially: any exit pair moved at the 2:45 close-out, close-out moves on percent brackets, and stops during slow fills.
> 7. Yes, set Wednesday's mid-day and end-of-day waits, each time-limited and recorded by process id.
> 8. Backlog stays on hold until after the trail.
> 9. The two idle sessions: list what each is and whether either has a running process or wait. Do not touch them; tell me.
>
> Unchanged: all standing rules in CLAUDE.md. Paper only.

- **Answer 2 of 5:10 AM, the one line:** yes, already in the code at `be6e189` (`UNANSWERED_STARTS_MS` is Infinity, and the wait applies only while the copy shows the take-profit whole), so it is not a fourth item; besides a partly filled take-profit, a copy that shows the take-profit cancelled or ended, or a live update telling a loss, also starts today's handling (a loss that was shown, not the missing answer).
- **Waits:** Tuesday's end-of-day wait pid 6025 (as above); Wednesday's mid-day wait pid 7436 (phase `middayFlat: yes` for 2026-12-02; first look 10:30:15 AM CT, then 15 s growing to 60 s; gives up 11:13 AM, hard exit 11:15 AM); Wednesday's end-of-day wait pid 7438 (phase `summary` for 2026-12-02; first look 3:05:30 PM CT, then 30 s growing to 5 minutes; gives up 9:00 PM, hard exit 9:02 PM).
- **Answers 3 and 5 are in both review briefs** (the last two sections); group 2 reads them with the trail's round.
- **Answer 6, for today's end-of-day review:** especially any exit pair moved at the 2:45 close-out, close-out moves on percent brackets, and stops during slow fills (answer 3's measurement, the morning's 10 entries included).
- **Answer 4 (Wednesday, not tonight):** the trial tool reordered so K7, K9 and K8's sale run first, with the owed `k1Why` test; both groups; the run at Thursday 2026-12-03's mid-day pause with Michael's `stop`; K1 retries in it only if the trail has not shipped.
- **Answer 9, the two idle sessions (read only; not touched):** "Project state catch-up" (background, process 39853, started Monday 2026-11-30 about 11:05 AM CT, session `3ee9e50e`, a forked copy of an earlier session of this project) and "sib-tech-6a" (interactive, process 86893 in a terminal, a resumed session of 2026-11-21, window about 9 days old). Each has one child: its own Playwright browser helper (idle; pids 39898 and 3855). Neither has a wait, test, shell or worker process running.

## (copy from archive 3) Michael's message on the merge scan, the old scratch folders and the idle sessions (2026-12-01, about 12:30 PM CT), saved verbatim

> Michael (2026-12-01, about 12:30 PM CT). Save verbatim in the C2 log.
>
> 1. Merge-commit scan gap: yes, add a pre-push check that runs the same secret scan on every commit about to be pushed, merges included, and refuses the push if it finds a key. It adds a check; it must not switch off, replace or bypass the existing pre-commit hook, and must not change the hooks path. Group 2 reviews it (on its own commit, separate from the trail). Until it is live, scan by hand before every merge push, as you said. Never skip either.
> 2. Old scratch folders: stay out of them, names included, unless I say so.
> 3. The idle sessions: I will close the ones that are not this session myself. Do not touch them.

- **What was found (told to Michael):** git does not run the pre-commit hook on a merge commit, so the merge `d24363a` (branch `trail-2026-12-01-r8`) was pushed before it was scanned; the whole branch was scanned by hand after it (`--tree`, 333 files, clean). Earlier merges were made the same way.
- **A slip by the coordinator (told to Michael):** it listed the names of earlier sessions' scratch folders, listed the contents and read the git state of the old trail build folder, and read two scripts the handoff named. Nothing was changed.

## (copy from archive 3) Michael's message on the history scan, the commit scan follow-up and archiving the log (2026-12-01, about 1:15 PM CT), saved verbatim

> Michael (2026-12-01, about 1:15 PM CT). Save verbatim in the C2 log.
>
> 1. Now, read only (no file changed, nothing printed): scan the whole git history of the repo, every branch on GitHub, for the stack's keys, comparing each value from .env.local both with and without its quotes, and also scanning file names. Report only "clean" or how many commits match and on which branches, never the value or the matching text. If anything matches, stop and tell me; do nothing else about it.
>
> 2. Yes to the follow-up, after the trail: tighten the existing pre-commit scan so it scans file names, never prints a path or name that holds a key, compares quoted .env.local values without their quotes, and refuses (does not skip) a file it cannot read. Stricter only: it must not switch off, loosen or bypass anything, and must not change the hooks path. Group 2 reviews it on its own commit.
>
> 3. Add to CLAUDE.md as a standing rule, saved word for word: "Archive older sections of builds/build-c2-log.md at every session restart, or when it passes about 2,500 lines, whichever comes first. Keep in the live log the open work and every decision of Michael's still in force; move the rest to the next numbered archive file with a heading index; prove with a script that the archive's body plus the log's body equal the old file byte for byte."
>
> Unchanged: all standing rules in CLAUDE.md. The trail comes first. Paper only.

- **1, the history scan: clean.** All 78 branches GitHub lists (their tips asked of GitHub, every one available here; no tags or other refs): 786 commits, 2,817 file versions (binary ones too), 786 commit texts, 2,728 folder lists, 363 whole paths, and the branch names. 14 key values compared, with and without quotes (none of the 14 is quoted today). Nothing written, no fetch. Not a check of copies encoded another way, and no known match was planted as a control.
- **2 is for after the trail** (backlog: the pre-commit scan tightened, stricter only, its own commit, group 2).
- **3 is in CLAUDE.md**, word for word.

## (copy from archive 3) Michael's answers on the trail's four questions and the scans (2026-12-01, about 2:25 PM CT), saved verbatim

> Michael's answers (2026-12-01, about 2:25 PM CT). Save verbatim in the C2 log and pass word for word to the trail builder and both trail reviewers.
>
> 1. The sale line: decided after group 1's view, not now. When group 1 reports, bring me (b) and (c) side by side with its figures, including what happens under (c) if the replacement stop is refused during an outage, and how long the position is without a stop. Keep the code as it is meanwhile.
> 2. Yes: a loss told by a live update after a restart is acted on even when the list hides it and lookups go unanswered.
> 3. Yes, keep the builder's extra: a lookup in progress is dropped when a loss becomes known, and the position is looked at again at once.
> 4. Yes, accept up to 60 s on a refused raise's higher price after a restart.
> 5. The abandoned lookups (26 rate-limit answers against 4): group 1 decides whether they delay any safety step. If they do, it is blocking, and they need a limit and a backoff like every other loop.
> 6. The after-trail scan follow-up covers both the commit scan and the push scan, kept identical in how they read .env.local, plus the two leftovers. Add a time limit to each scan: past it, the scan refuses (never skips) and says so. Stricter only; never switch off, loosen or bypass a hook or change the hooks path. Group 2 reviews it on its own commit.
>
> Unchanged: all standing rules in CLAUDE.md. The trail comes first. Paper only.

- **Acted on:** passed word for word to both reviewers of round 8 (running) and to the builder (which builds nothing until round 8's reports are in, except that item 2 is now asked for). Item 1 waits for group 1's figures. Item 6 is in the after-trail list: both scans read `.env.local` the same way, the commit scan's four points of 1:15 PM, the two leftovers, and a time limit on each scan that refuses; one commit of its own, group 2.

## (copy from archive 3) Michael's answers on the sale line, the additions and the end-of-day review (2026-12-01, about 4:25 PM CT), saved verbatim

> Michael's answers (2026-12-01, about 4:25 PM CT). Save verbatim in the C2 log and pass the trail items word for word to the trail builder and both trail reviewers.
>
> TRAIL
> 1. Sale line: (c). Once a loss is shown, do not ask Alpaca about the raised stop; protect at once from the stored raised price. If the replacement stop is refused, today's market sale follows. In round 9, both groups measure, with figures: the stuck-sale table (1, 6, 12 positions, shown by the list and told after a restart) under (c) against trailing off; rate-limit answers and close-out retry times at 12 positions; and how long a position is without a stop when Alpaca had kept the stop, including during an outage. If (c) leaves any safety step later than trailing off, say how much.
> 2. Yes to both additions for my answer 2: an unclear report is kept and judged again (at most 4 an entry, 200 in all), and a raise Alpaca confirms after a restart becomes the stored price. Group 1 judges both.
> 3. Send round 9 to both groups on one commit now. Each group may use up to 8 more rounds. Nothing ships unless both pass before 8:00 AM CT; a shipped trail stays off until I send "trail on uncapped".
>
> END-OF-DAY REVIEW
> 4. The 5-second findings at 2:45 (5.36 to 5.91 s, about 3 s of it Alpaca's cancel hold): your reading of my November 11 and 18 rulings is right, a pass. No build. Keep measuring Alpaca's 2:45 hold in the reviews.
> 5. Stops during slow fills: keep measuring read only in every review. After the trail, write a proposal (no code): what Alpaca does with a bracket's stop while its entry is partly filled (from Alpaca's documentation and our records), the options (for example cancelling an entry's unfilled rest after a few seconds), what each costs in fills and requests, and how to test each on paper. Nothing is built until I approve.
> 6. The exit pair's move at a close-out stays untested live; keep it in the reviews.
>
> DONE ON MY SIDE
> 7. I sent approve and "bracket stop 1% take 2%" for Wednesday. I will send pair on (and trail on uncapped only if it shipped) on Wednesday morning.
>
> Unchanged: all standing rules in CLAUDE.md. Paper only.

- **Acted on:** the trail items passed word for word to the builder (which builds (c) on `cd793d5`) and to both reviewers of round 9 in their instructions. Read with the noon answer, "up to 8 more rounds" is counted from round 9. Items 4 and 6: the reviews keep both. Item 5: an after-trail proposal (no code), on the list with the scan follow-up.

## (copy from archive 3) Michael's answers on round 9 (2026-12-01, about 7:30 PM CT), saved verbatim

Michael's answers (2026-12-01, about 7:30 PM CT). Save verbatim in the C2 log and pass word for word to the trail builder and both trail reviewers.

1. The passing take-profit states: (a). Only states that mean the take-profit is going or gone count as a loss. Include in the fix and its tests: a take-profit in a state caused by the stack's own replace or cancel (above all a close-out's moved take-profit, "pending_replace" or "replaced") never counts as a loss, so the trail never cancels a stop during a close-out move. Group 1 confirms with figures that no healthy bracket is replaced in any of the seven states, and that close-out moves behave as with trailing off.
2. Yes to your own-reading fix: a limit and a backoff on the trail's whole-order lookups after a restart, applying only with the trail on. If it would touch anything trailing-off code uses, stop and ask me.
3. Group 2's B5: my summary must be accurate. State plainly every case where trailing on protects later than trailing off, with the figures, the rate-limit answers, the close-out retry times, and the false alert until it is fixed.

Round 10 goes to both groups on one commit. Nothing ships unless both pass before 8:00 AM CT; a shipped trail stays off until I send "trail on uncapped".

Unchanged: all standing rules in CLAUDE.md. Paper only.

## (copy from archive 3) Michael's answers on round 10 and the review standard (2026-12-01, about 9:40 PM CT), saved verbatim

Michael's answers (2026-12-01, about 9:40 PM CT). Save verbatim in the C2 log and pass word for word to the trail builder and both trail reviewers.

1. Decision 1: (a), group 1's setting (lookups allowed down to 83 remaining, more lookups a minute for positions tracked since the last restart).
2. Decision 2: yes, I accept those costs.
3. The close-out with sales refused and a 60 s late list: accepted as listed. The reworded alert's true share count: fine.

4. Review standard for the trail from round 11 on. A timing gap against trailing off that needs several rare failures at once (outages, restarts, late lists, refusals together) is recorded with its figures in the known-cases list, and is NOT a blocking finding. These remain blocking: any oversell or wrong trade; a position left without a stop with no bounded end; any change to trailing-off behaviour; a retry or wait without a limit and backoff; anything under paper-only, secrets or hard stops (checks 2, 7, 10); an untrue statement in my summary. Reviewers say in each verdict which findings they classed as recorded rather than blocking, and why.

5. After the trail ships, no more rare-scenario test campaigns unless live paper data shows a need. Thursday's trial rerun (K7, K9, K8's sale) still goes ahead.

Nothing ships unless both groups pass before 8:00 AM CT; a shipped trail stays off until I send "trail on uncapped".

Unchanged: all standing rules in CLAUDE.md. Paper only.

## (copy from archive 3) Michael's clarification of the review standard (2026-12-01, about 10:05 PM CT), saved verbatim

Michael (2026-12-01, about 10:05 PM CT). Save verbatim in the C2 log and pass word for word to the trail builder and both trail reviewers. This clarifies my 9:40 PM item 4; it narrows it, it does not widen anything.

The only findings that may be recorded instead of blocking are timing gaps against trailing off that need several rare failures at once (outages, restarts, late lists, refusals together). Everything else keeps the normal review bar, including, and not limited to:
- deliberate code breaks the tests do not catch in money-touching code (each must be caught, or the reviewer explains why the break cannot change behaviour);
- any untrue or misleading text in an alert, a Discord line, a log line or my summary;
- missing or wrong review notes that a review needs to judge a case (such as telling a kept stop from a lost one with live updates down);
- everything I listed as blocking at 9:40 PM.
If a reviewer is unsure whether a finding is a rare stacked-failure timing gap, it is blocking.

Unchanged: all standing rules in CLAUDE.md. Paper only.

## (copy from archive 3) Michael's overnight and morning instructions (2026-12-01, about 10:30 PM CT), saved verbatim

Michael (2026-12-01, about 10:30 PM CT, going to bed). Save verbatim in the C2 log.

OVERNIGHT
1. Keep building and reviewing the trail without me, under every standing rule in CLAUDE.md and my answers so far (including the 9:40 PM standard as clarified at 10:05 PM).
2. Keep making the kinds of decisions you have been making: choices inside what I have already approved. Where a choice would go beyond that (a money-touching change I have not asked for, a reversal of one of my answers, anything near a hard stop), take the safer option (sends less, protects sooner, or ships nothing), park it with your recommendation and the figures, and keep going on everything else.
3. Ship nothing that carries an open question. Nothing ships unless both groups pass on the same commit; deploy only through the checker from a clean clone before 8:00 AM CT; a shipped trail stays off until I send "trail on uncapped".
4. If a usage limit cuts in: commit each agent's work at every sound step, set a time-limited wait to resume after the reset, and run the recovery steps from Monday night before resuming. Do not turn on usage credits.

MORNING (I will restart this session with a clear context)
5. Stop all building and reviewing by 6:30 AM CT at a clean boundary, committed and pushed (a round cut short does not count), unless both groups have just passed and a deploy is under way; finish that deploy, then stop. No deploy after 7:45 AM.
6. Then prepare the handoff: PROJECT_STATE.md and the C2 log fully up to date (what is live, whether the trail shipped and on which release, its state and commit if not, every parked question with your recommendation, Wednesday's plan); archive the C2 log per the standing rule (byte-for-byte check); write down every wait the new session must set again (at least Wednesday's mid-day review after the 10:30 close-out and the end-of-day review after the 3:05 PM summary), then stop every background process and wait you started and list them.
7. Post in this session, by 7:45 AM: a short morning summary (what passed, what shipped, parked questions) and "safe to restart" with the commit hash.

Paper only.

## (copy from archive 3) New session: Michael's instructions (Wednesday 2026-12-02, about 7:10 AM CT), saved verbatim

> New session (Michael, Wednesday 2026-12-02, about 7:10 AM CT). Read CLAUDE.md, then PROJECT_STATE.md in full, then the live C2 log in full (long lines included). Then, in order:
>
> 1. In one line: the model, effort and Advisor you are running.
>
> 2. Re-create the two waits written in the handoff (mid-day review, 10:30:15 to 11:13 AM; end-of-day review, 3:05:30 to 9:00 PM), each time-limited, ending on its own, recorded by process id. Confirm in one line.
>
> 3. Case 18: (a). Accept it as a known case with the words "for as long as remaining stays under 83". The 80 reserve is not lowered. Yes to the one short review round (text change only), both groups on one commit, under my 9:40 PM standard as clarified at 10:05 PM.
>
> 4. Deploy plan, if both groups pass: today at the mid-day pause, by the mid-day route through the checker from a clean clone, after the 10:30 close-out is flat and after the mid-day review. It needs my written yes for that deploy: ask me in this session with the commit and release number, and wait. Before the deploy I will send "hold" so trading does not resume on its own. After it, I send "trail on uncapped", check status, then "go". If the round has not passed by 12:30 PM, no mid-day deploy; then it goes after the 3:00 PM close.
>
> 5. Because the trail may ship today, hold the trial-tool reorder until we know; if the trail ships, K1 needs no retry and the rerun covers K7, K9 and K8's sale only.
>
> 6. Then tell me in a few lines: where things stand and anything parked for me.
>
> Unchanged: all standing rules in CLAUDE.md. Paper only.

- **Read first, in full:** CLAUDE.md, PROJECT_STATE.md, this log (all 1,275 lines, long lines included).
- **Waits (item 2), set at 7:18 AM CT, each a node process that ends by itself, reading the day record in a read-only transaction (Node `pg`, `process.loadEnvFile`, never sourced), its result in a file, never matching its own command line:**
  - mid-day review: pid 8728 (task `bpykufzqp`), phase `midday` with `middayFlat: yes` for 2026-12-02; first look 10:30:15 AM CT, then 15 s growing by half to 60 s; gives up 11:13 AM; hard exit 11:15 AM.
  - end-of-day review: pid 8729 (task `bjpsj6xm8`), phase `summary` for 2026-12-02; first look 3:05:30 PM CT, then 30 s growing by half to 5 minutes; gives up 9:00 PM; hard exit 9:02 PM.
  - Script `phase-wait.mjs` in this session's scratch folder; tested first against Tuesday's stored phases (fired at once on both) and against an absent one (gave up at its limit). They need this session open and the Mac awake.
- **No re-split of this log now:** the split of 1:17 AM was made for this restart, and the log is under 2,500 lines.

## (copy from archive 3) Michael's answer on round 18 (2026-12-02, about 7:45 AM CT), saved verbatim

> Michael (2026-12-02, about 7:45 AM CT). Save verbatim in the C2 log.
>
> 1. Yes to round 18, both groups on one commit, changing only the summary file (builds/trail-summary-for-michael.md, from your corrected draft). If round 18 finds more in the summary, you may run further summary-only rounds, both groups on one commit each, until 12:00 PM CT. If any finding needs a change to code, the 18-case list or the review briefs, stop and tell me instead.
> 2. Deploy plan unchanged: if both groups pass, ask me here for my written yes for v46 after the 10:30 close-out is flat and the mid-day review is done. No mid-day deploy if it has not passed by 12:30 PM; then it goes after the 3:00 PM close.
> 3. For the record: I sent pair on at 6:53 AM; the bot confirmed "Exit pairs on for today". Check the day's record rather than assuming.
> 4. From now on, no need to confirm the model, effort or Advisor in a new session.
>
> Unchanged: all standing rules in CLAUDE.md. Paper only.

- **3, checked (read only, 7:41 AM CT):** the day record for 2026-12-02 has `exitPair` "on", `bracket` "stop 1.00 take 2.00", status `approved`.
- **4:** saved as a working note for future sessions.

## Wednesday 2026-12-02 mid-day session review (v45, normal day; exit pairs on; bracket stop 1%, take-profit 2%)

Research input for a human decision, never an instruction to act. Paper trading only.

**Verdict: holds, on all four criteria.** Highest accepted orders a minute **7** (calendar minute 8:35; busiest 60 s **8**, from 8:35:01.7); **0 rate-limit answers** (the running total, which restarts at a worker start or the daily summary, is 0 in every row, so 0 since Tuesday's summary); Alpaca's remaining requests never below **168** in the morning (10:17 row; reserve 80); no safety sale waited more than 5 s on the stack (slowest broken-pair sale: CHYM-1, 2.25 s from the stack seeing the break to the sale at Alpaca, about 0.97 s of it Alpaca's list still showing the pair's rest; slowest exit pair placed: JEM-10, 3.74 s from learned to accepted, of which Alpaca's list lag was between 0.81 and 1.94 s, so the stack's part was about 1.8 to 2.9 s; close-out queue waits at most 3.16 s); mid-day close-out **flat at 10:30:11.2**.

**Does anything need Michael today? No fix and no safety step.** The account is flat and paused for the mid-day cycle, and **Michael's `stop` is NOT on today** (unlike Tuesday). So, as the stack's own 10:30 line says: after a deploy before 1:30 PM CT it resumes trading on its own under today's limits unless Michael sends `hold`; without a deploy it stays paused until `go` (last entry 2:00 PM). No decision is asked of him from this review; seven observations for information are in section 8.

**Facts that bear on a deploy while flat at the pause (read only; the deploy itself is not judged here):**

- **Alpaca, read at 10:42:34:** 0 positions, 0 open orders, no order created after 10:30:12; equity and cash 16,148.76; multiplier 1 (cap 1); trading not blocked. The earlier read at 10:32:44 showed the same (0 and 0).
- **Day record (read 10:42:26):** status approved; day phase `midday` 10:30:11.229 with `middayFlat` "yes"; `bracket` "stop 1.00 take 2.00"; `exitPair` "on". No `stop`, `hold`, `go`, `flatten` or `load afternoon` phase.
- **Control rows (read 10:42:26):** `midday_pause:2026-12-02` on since 10:30:00.041, reason "mid-day cycle", `resumedAt`, `resumedBy` and `deployedAt` all null. `stop_flag` **off** (last set by Michael's `resume` at 12:23 PM Tuesday). **No `midday_hold:2026-12-02` row** (no `hold` sent). `not_flat` off.
- **Commands since 6 PM Tuesday:** Michael's `pair on` (6:53:52 AM) and `status` (7:03:41 AM) only; nothing since. No post in `alerts`.
- **Worker and checks:** Fly release v45, one machine `847319a2d79518` started, last updated Monday 9:03 PM CT; no `worker_started` since then and no Healthchecks flip since then (no restart). Healthchecks up, last ping 10:42:34. The 10:30 morning line in `commands` reads "after a deploy before 1:30 PM CT I resume on my own under today's limits, unless you send `hold`".
- **What follows from CLAUDE.md (inferred, not judged):** with the stop flag off and no `hold`, a mid-day-route deploy restarts trading on its own under today's limits, bracket and exit pairs; the route also needs the reviewed release, the time before 1:30 PM CT and Michael's written yes, which this review does not check.

**How it was read.** Per `builds/midday-review-brief.md`, normal-day sections, with every "Since" clause that applies to v45 (the trail is not shipped, so "Live K1 cases" does not apply). Records read 10:31 to 10:43 AM CT, after the close-out: Supabase (read-only transactions, rolled back), Alpaca paper (15 GET requests, at least 1.3 s apart, lowest remaining seen 197), Discord (GET only), Healthchecks, Fly status and Fly's metrics. Nothing was changed, sent, posted or ordered; no background wait or test process was started, so none is left to stop. Fly's log was not read (it keeps 100 lines, so not the morning); lines stored only there (`pair_tried_store_failed`, `budget_refused`, `cancel_resent`, `pause_wait_failed`, `liquidation_stood_aside`) are not checked. Times are Central. "Measured" is read from a timestamp or counter; "inferred" is worked out; "guess" is neither. Spans between the worker's clock and Alpaca's mix two clocks whose difference is not measured.

**What was excluded.** Nothing: no trial ran this morning, and Alpaca's 131 top-level orders hold no `ptest-` or `cyrus-t-` id (112 entries, 9 `cyrus-p-` exit pairs, 10 `cyrus-x-` market sales; the 13 `cyrus-m-` moves are legs of their entries).

**The day's settings (stored):** limits 250 / 500 / 100 / cap 1, approved at 4:20:09 PM Tuesday (`approve`; `bracket` at 4:20:23; no limit command since); bracket "stop 1.00 take 2.00"; `exitPair` on (Michael's `pair on` at 6:53 AM; `exit_pair_switch` on, was off); **not a load day** (`screen_done` load false, 20 names, OMH dropped as not tradable). `worker_started` Monday 9:03:58 PM, deploy true, `closeoutMinutesBeforeClose` 15. **All 112 entries carry stop 1% and take-profit 2% of the signal price, to the cent (112 of 112 checked).** Wider exits than before 2026-12-01: compare with other days only knowing that.

### v45's second morning (exit pairs)

**One pair per position held in every case; the late-list case again did not come up; and the first live case of a pair closed by its own stop (the held item 3) came and did no harm.**

- **One pair per position: yes, 9 of 9.** Alpaca shows nine `cyrus-p-` pairs, one each for JEM-10, JEM-16, JEM-18, GTLB-14, JEM-29, CHYM-1, PCVX-4, GTLB-15 and JEM-42. No entry got a second pair and no plain stop followed a pair. No `fresh_stop_refused` or `fresh_stop_unclear`; no row with `pairTriedEarlier`, `pairRefusedEarlier` or `afterPairRefused`. The stored set `pair_tried:2026-12-02` lists the nine in `entries`.
- **How the nine ended (measured from Alpaca):** 5 partly filled, then the rest cancelled and sold at market (JEM-16, GTLB-14, CHYM-1, GTLB-15, JEM-42: 6 shares, 1, 1, 2, 1, 1); 3 filled whole (JEM-29 and PCVX-4 in one piece; **JEM-10 in two pieces, 6 then 3, 0.38 s apart**, so the stack saw a break, cancelled a rest that had already filled, and found nothing to sell); **1 closed by its own stop (JEM-18).**
- **`pairPart`: 0 of 7** `missing_exit_sale_checks` rows. None of the sales ran while Alpaca's list still showed the OLD BRACKET open. **So v45's fix for a late list is still untested live** (two clean mornings now).
- **JEM-18, the first live pair closed by its own stop (held item 3, Michael's choice (d) of 2026-11-27).** Pair of 1 share placed 9:35:16.405 (limit 24.23, stop 23.51); Alpaca cancelled its limit at 20.513, the stop went out at 20.558 and sold the share at 21.302 at 23.40 (11 cents below the stop). The stack stored `fresh_stop_ended` ("canceled") at 20.589, then `unprotected_position` and `fresh_stop_gone` ("canceled") at 21.036, and ran a missing-exit try 21.101 to 22.721 whose first look (21.309) found 0 shares held; `remainder_recount` sold 0. No sale sent, no alert, no line in `alerts`. So the protection path read it as a gone stop, not a stop exit, at the cost of one try of about 1.6 s and its reads; the five-minute line (9:31 to 9:36) counted it as a stop (the day's lines add to 61 stops against 60 bracket stops; take-profits add to 44, which matches 27 whole, 9 parts, 5 partly filled pairs and 3 whole pairs). No harm seen. JEM-18 is not in the set's `part` list. **Data for the strategy-phase revisit, not a finding.**
- **Messages:** 5 `exit_pair_rest_sold` (all "sale"), 5 in the five-minute lines (9:26, 9:57, 10:07, 10:17, 10:22), **0 posts in `alerts`.** As designed. Each of the 6 `exit_pair_rest_cancel` rows names its own entry's pair (6 of 6); none names a pair of an earlier entry.
- **Counts:** `bare_remainder` 14 (9 got pairs; the other 5, RBRK-3, XYZ-1, JEM-9, JEM-15 and JEM-34, were sold whole by their own take-profit's later pieces before any action: JEM-34's `remainder_recount` "bare" sold 0), `fresh_stop` 9 (all pairs), `exit_pair_broken` 6 (all live update; JEM-10 plus the five partly filled), `unprotected_position` 7 and `fresh_stop_gone` 7 (the six broken pairs plus JEM-18; no other position), `exit_pair_sale_start` 6, `missing_exit_sale_checks` 7 (no errors, no retry), `remainder_recount` 8 (7 "missing", 1 "bare"), `exit_pair_forgotten` 6, `exit_pair_broken_wait` 0, **`late_notice` 1** (JEM-10, below), `stop_cancel_list_lag` 13, `stop_cancel_list_cleared` 6 (the other 7 remainders were gone first). Order stream: "authenticating" warn at 8:25:05.669, live 123 ms later, 0 reconnects all morning.
- **For information:** the set's `part` list holds eight, including JEM-10, JEM-29 and PCVX-4, whose pairs filled whole: the known note from v44's reviews. No harm seen.

**The five partly filled pairs, judged from the pair's end at Alpaca (all `pairPart` absent; measured):**

| Entry | Pair placed | First piece, pair's stop cancelled | Seen (ms) | Seen to sale start (ms) | Pair's rest ended | Pair's end to sale at Alpaca | Alpaca's list still showed the pair (ms after its end) | Sold (shares, last fill) | Time without a stop | Stack's part |
| :--- | :--- | :--- | ---: | ---: | :--- | ---: | :--- | :--- | ---: | ---: |
| JEM-16 | 9:21:50.080 | 9:21:50.757 | 53 | 100 | 51.242 | 0.84 s | 44 to 440 | 1, 52.632 | 1.88 s | 0.88 s |
| GTLB-14 | 9:52:37.916 | 9:52:38.307 | 57 | 167 | 38.845 | 0.93 s | 38 to 424 | 1, 40.374 | 2.07 s | 1.03 s |
| CHYM-1 | 10:02:14.080 | 10:02:14.526 | 97 | 463 | 15.459 | 1.41 s | 454 to 1,009 | 2, 17.948 | **3.42 s** | 1.29 s |
| GTLB-15 | 10:16:09.918 | 10:16:10.305 | 59 | 153 | 10.813 | 0.84 s | 47 to 450 | 1, 12.350 | 2.05 s | 0.89 s |
| JEM-42 | 10:18:41.195 | 10:18:42.847 | 61 | 92 | 43.292 | 0.43 s | not at the first look | 1, 44.415 | 1.57 s | 0.81 s |

- Seen to the sale at Alpaca, sorted: 0.81 (JEM-42), 1.27 (JEM-16), 1.29 (GTLB-15), 1.42 (GTLB-14), 2.25 s (CHYM-1). "Stack's part" here is seen to sale less the span of the looks that still saw the rest listed (Alpaca's); it includes Alpaca's read times, so it overstates the stack. CHYM-1's 3.42 s includes Alpaca's second piece of the pair (15.000) and 1.08 s of Alpaca filling the 2-share sale.
- CHYM-1's 463 ms from seen to sale start: `msFromLookStart` 461, so the look itself (its reads) was the wait; no `exit_pair_broken_wait` row.
- Pauses ended "confirmed" 5 of 5 (9 to 38 ms). Polls: one of 250 ms in JEM-16, GTLB-14 and GTLB-15; 250 and 400 in CHYM-1; poll time beyond what was asked at most 1 ms. Not split by the rows: `exit_pair_sale_start` to `startedAt`, 34 to 42 ms.
- JEM-10 (filled whole in two pieces): seen 57 ms after the first piece, sale started 116 ms after; its rest cancel (sent 28.384) came after the last piece (28.318), so its pause ran the full half second ("timer", 501 ms; the rest had filled instead of cancelling, as the brief expects) and the first look (28.967) found 0 held. Time without a stop 0.38 s, under the pair's working limit.

**The nine pairs' placing (`fresh_stop` times; all round 1, learned by live update, one cancel each):** learned to accepted **1.62 / 1.94 / 3.74 s** (lowest, median, highest), none over 5 s. Spans in ms (lowest / median / highest): gone to learned 35 / 44 / 50; learned to sale start 239 / 663 / 2,064; start to cancel 199 / 209 / 218; cancel answered 64 / 69 / 75; answered to asked 609 / 1,157 / 1,265 (pause 11 / 18 / 46, all "confirmed"); asked to sent 134 / 139 / 152; sent to accepted 67 / 69 / 75. **JEM-10's 3.74 s:** its 2,064 ms from learned to sale start held Alpaca's list lag, a bound and not a measurement: the list still showed the stop for between 810 and 1,936 ms after the live cancel. So the stack's part of the 3.74 s was between about 1.8 and 2.9 s, under 5 s either way. Three other pairs carried a list lag (JEM-16 57 to 653 ms, JEM-18 68 to 777, JEM-29 45 to 774), and two remainders sold by their own take-profit (RBRK-3 238 to 740, JEM-9 546 to 1,651). Tuesday's: 1.26 / 1.82 / 2.06 s.

- **Answered to asked, the fresh-stop pause's measure (round 1 rows):** 609 / 1,157 / 1,265 ms against Tuesday 2026-11-24's 841 / 861 / 1,808 ms. It splits in two groups: three near 0.61 s (JEM-16, PCVX-4, GTLB-15) and six near 1.14 to 1.27 s. The pause is 11 to 46 ms in every row, so the rest is the stack's reads and polls; which looks waited is not stored for these sales (inferred: one more poll while the shares were not yet free). `sale_blocked` 0 and `fresh_stop_refused` 0 per fresh stop, as Tuesday.

### 1. The morning, 8:30 to 10:30

- **Entries: 115 decided, 112 accepted and filled, 3 refused by Alpaca** (JEM-1 8:38:55.9, JEM-3 8:50:23.0, JEM-17 9:32:11.2; each "422: stop_loss.stop_price must be <= base_price - 0.01", that is, the 1% stop from the IEX print was not at least a cent below Alpaca's own price; JEM rose from about 19.5 to 25 in the morning; each refusal was followed by the gate's one-minute wait, 2 counted rows). First accepted 8:35:01.7, last 10:26:14.9. **Highest accepted a minute: 7** (8:35), then 8:36 with 5, 8:51 and 9:17 with 4, every other minute at most 3; **busiest 60 s: 8** from 8:35:01.7. Decision to acceptance median 180 ms, 95th percentile 327, slowest 445. Tuesday 52 entries (11 a minute at most).
- **Requests:** at most **99** in a minute (row ending 10:30:29, the close-out), then 96 (10:17:04, GTLB-15's sale), 95 (9:53:29), 95 (10:02:39), 88, 85; usual minutes 47 to 57. By tag, rows 8:31:04 to 10:30:29 (120 rows): routine 5,937, first tries 290, entries 115, P2 32, P1 0 (6,374 without the clock's 488). **Lowest remaining 168** (10:17:04, 88 above the reserve); close-out row 176. The 8:30:04 row (lowest 129) is left out: it reports 17 requests in its last minute against that low of 129, and the matching worker row is a long window of 63,027 s, so the low belongs to the span since Tuesday's last row (inferred). Governor holds 0; budget refusals 0; `mostBudgetedInMinute` 6, `mostBudgetedIn5s` 4, `mostCappedIn5s` 4, `mostUrgentCappedIn5s` 0; no overdraft, forced try, stuck-sale hold, retry hold, giving-way refusal or `sentAfterEnd`; switched-off counters (`firstPaced`, `closeOutHolds`) 0. Protection loop: 47 looks, 21 actions, 16 lag looks, 0 failed, 53 put off (31 in the close-out's row), 0 waited for room. **Rate-limit answers 0 in every row.**
- **Refusals** (by stored count): already holding this symbol 1,652; **position limit smaller than one share 298** (MDB 206, CAH 92 at 266.09: both priced above the 250 dollar largest position, so neither could trade all morning); first minutes of the session 79 (to 8:34:58); an entry for this symbol is still working 4; Alpaca refused this symbol a moment ago 2. After 10:30: paused for the mid-day cycle 185 (to 10:42:09).
- **Three entries over 250 dollars at their fill:** JEM-10 250.92 (11 shares), JEM-36 251.40 (10), JEM-41 250.30 (10). The known note: sized on the price seen, a market order can fill higher.
- **Alpaca was slower at the open than later, less than Tuesday:** 7 entries, all in 8:35:01 to 8:35:54, were held over 1 s before submission (JCI-1 8.6 s, CHYM-1 8.5, CBRS-1 6.8, CHRD-1 3.0, GTLB-1 2.2, SN-1 1.2, RBRK-1 1.0); created to fully filled at most 12.9 s (CHYM-1). No entry's fills spanned more than 4.6 s.
- **Exits of the 112:** 60 by their own stop, 27 by the whole take-profit (15 in one piece, 12 in pieces), 9 by take-profit part then a pair, 16 by the close-out.
- **Cost: -29.67** (16,178.43 to 16,148.76; the stored morning line and the stack's fills walked by symbol agree to the cent; no holding ever went below zero). Best SN +7.98, PAYC +4.70; worst JEM -13.18, GTLB -11.56, RBRK -8.64. Estimated fees on the morning's 24,731.37 of sales: 0.52 (SEC 0.51, CAT 0.01; TAF paused); Alpaca posts the real figure tonight. Tuesday's recorded fees: 0.36.

### 2. Safety work in the morning

- **14 remainders: 9 pairs** (above) **and 5 sold whole by their own take-profit**; no plain stop, no refused or unclear stop, no retry of a stuck sale. Take-profits that sold in pieces (12), Alpaca's cancel of the stop to the last piece: JEM-4 0.27, JEM-24 0.53, GTLB-12 0.53, CBRS-2 0.56, XYZ-1 0.62, JEM-34 0.67, JEM-15 0.69, JEM-14 0.80, JEM-21 0.86, RBRK-3 0.90, JEM-2 1.04, **JEM-9 1.82 s**, each under its working take-profit.
- **The one `late_notice` (JEM-10, 9:15:28.113): not a gap of 14 s.** Kind "missing", `lagMs` 14,160, labelled "fresh stop ended (partially_filled): the gap began at its end, not at the bracket stop's cancel that lagMs counts from", `notAGap` false, `covering` true; `loop` idle (no wakes, no actions running), live updates connected. `lagMs` counts from the stack's own cancel of the bracket's take-profit rest (9:15:13.94), after which the shares had their exit pair from 9:15:15.311. The real gap began at the pair's first piece (27.938) and ended at its last (28.318): **0.38 s**, under the pair's working limit. The stack learned it by live update 57 ms after the first piece and started its look 116 ms after that. By the D label it is "ended another way"; its true gap is far under 5 s.
- **Blocked sales: none** (`sale_blocked` 0, so no quantities to give). `sync_slow` 2 (below), `timed_out_*` 0, `cleanup_*` 0, `lost_exit_fast*` 0 (not a load day), `cancel_not_confirmed` 0, `not_flat_check_failed` 0, `unprotected_position` outside the pairs 0.
- **Two slow order syncs, nothing safety-related behind them (measured, inferred for "nothing behind"):** 10:00:06.998, 2.30 s (looking up 5 older orders 1,225 ms, order list and positions 1,040 ms); 10:30:03.609, 2.66 s (6 older orders 2,343 ms), on the half hours like Tuesday afternoon's. `cleanups` 0. No sale or fresh stop was running at 10:00 (the next, JEM-34's remainder, began 10:00:19); at 10:30 the close-out was selling with its own reads, and the missing-exit check stands aside then by design.
- **Alerts: 0 posts, 0 mentions of Michael.** None of the fault phrases appeared.
- **Total time without a stop (separate line, not scored):**
  - Remainders before their pair (bracket stop's cancel to the pair at Alpaca): JEM-10 3.75, JEM-16 1.94, JEM-18 2.54, GTLB-14 1.91, JEM-29 2.53, CHYM-1 2.01, PCVX-4 1.78, GTLB-15 1.63, JEM-42 1.92 s; the shares sat under their own working take-profit for most of it (JEM-10 had neither exit from the rest's cancel at 13.940 to the pair at 15.311, 1.37 s).
  - Take-profits in pieces 0.27 to 1.82 s; broken pairs 0.38 to 3.42 s; whole-filled pairs 0; the pair sold by its own stop 0 (its stop sold the share); close-out 0 to 5.36 s (section 3). **Morning's worst: USFD in the close-out, 5.36 s** (3.16 s on the stack after the cancel-all, the queue behind our own sales; its original take-profit was working until 10:30:05.73).
- **Positions without exits for more than 10 s, counted from Alpaca's cancel of a stop: none (measured).**
- **Take-profits live after the entry's last piece (not scored):** within 40 ms in 90 of the 99 entries whose original take-profit is visible (the 13 moved ones show only the move); 3.4 to 7.1 s after it in five entries from the open (CHRD-1 7.10, GTLB-1 7.07, SN-1 6.26, CHYM-1 5.50, CBRS-1 3.42 s). Alpaca's, not the stack's.
- **Stops that triggered (60, counted as stop exits by ruling A):** from Alpaca's cancel of the take-profit to the stop's fill, median 1.17 s. One over 10 s, Alpaca's: GTLB-1 10.66 s (8:35:50; the stop was submitted 6.0 s after the take-profit's cancel; filled 15 cents above its stop). Slippage against the stop: worst SIG-2 -90 cents (103.60 to 102.70), VICR-3 -71, VICR-5 -53, JEM-36 -45, CHRD-3 -39.

### Can a stop trigger while its entry is still filling? (Michael's answer 3 of 2026-12-01; measured)

**Entries whose fills span more than 10 s: 0 of 112 this morning.** The longest first-piece-to-last span was 4.54 s, then 3.18 and 2.70 s. So there is nothing to read from IEX trades today, and **the evidence count for this morning is strong against 0, strong for 0, weak 0, none 0.** **Running tally (with Tuesday's whole day, 10 cases): strong against 1, strong for 0, weak 0, none 9; unchanged.** IEX is one exchange and Alpaca's own trigger source on paper is not known to be IEX (as the brief says). No entries, orders or code for this.

### 3. The mid-day close-out (measured)

**Timing:** due 10:30:00.000; **triggered 00.001 by the timer**; started 00.064; sale's turn 00.129; move step 00.360 (+0.231: clock 70, positions 78, open orders 83 ms); first replace sent 00.578; 13 replaces, last sent 03.245, answered 03.543; wait to 05.246; reads; **cancel-all sent 05.666, answered 05.767**; reads (open orders 458 ms, positions 222, open orders 161, positions 69 and 75, the sell gate's open orders 449 and positions 120); 5 market sales created 07.951 to 08.924 (Alpaca's hold 4 to 29 ms); last fill **11.089** (USFD); `liquidation_result` at 09.427 with the five sales working; `closeout_result` flat **11.215** (`waitedMs` 1,920, no remaining), day phase `midday` 11.229, `middayFlat` yes, Discord 11.354 (`trading`) and 11.750 (the morning line in `commands`). Last fill to flat recorded 0.13 s. **16 positions at the pause**; no retry, no NOT FLAT alert, no `closeout_timer_*`, cap unchanged at 1. Pause written 10:30:00.041.

**The moves (reason "mid-day close-out"; all 13 accepted, live updates connected):**

| Sent | Symbol | Shares | Old take-profit | New limit | Stop | Above stop | Priced from | Bid (quote age) | Accepted | Stop cancelled by Alpaca | Time to fill | Pieces | Fallback | Backup sold | Seen filled |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | :--- | :--- | :--- | :--- | ---: | :--- | :--- | ---: | ---: |
| 00.578 | CBRS | 2 | 120.27 | 118.55 | 116.74 | 181 c | bid | 118.56 (0.4 s) | yes, 103 ms | yes | 1,320 ms | two | no | 0 | 2 |
| 00.681 | CHYM | 7 | 35.92 | 34.98 | 34.87 | 11 c | bid | 34.99 (0.5 s) | yes, 454 ms | yes | 3,071 | three | no | 0 | 7 |
| 01.135 | GTLB | 4 | 53.30 | 52.58 | 51.73 | 85 c | **trade_stale_quote** (trade 52.59, 0.4 s) | 52.00 (30.5 s) | yes, 147 ms | no | not filled | none | yes | **4** | 0 |
| 01.282 | JCI | 1 | 146.48 | 142.78 | 142.17 | 61 c | **trade** (142.79, 4.8 s) | 136.10 (1.8 s) | yes, 74 ms | no | not filled | none | yes | **1** | 0 |
| 01.356 | LFST | 17 | 14.21 | 14.13 | 13.79 | 34 c | bid | 14.14 (0.6 s) | yes, 89 ms | yes | 1,827 | two | no | 0 | 17 |
| 01.445 | OSCR | 10 | 25.30 | 24.98 | 24.55 | 43 c | bid | 24.99 (0.5 s) | yes, 73 ms | yes | 1,076 | one | no | 0 | 10 |
| 01.518 | PAYC | 1 | 250.91 | 246.70 | 243.53 | 317 c | bid | 246.71 (14.6 s) | yes, 247 ms | yes | 1,227 | one | no | 0 | 1 |
| 01.765 | PCVX | 5 | 49.65 | 48.81 | 48.19 | 62 c | bid | 48.82 (4.0 s) | yes, 268 ms | yes | 1,944 | two | no | 0 | 5 |
| 02.033 | RBRK | 2 | 99.37 | 96.59 | 96.45 | 14 c | bid | 96.60 (17.8 s) | yes, 412 ms | yes | 2,358 | two | no | 0 | 2 |
| 02.445 | SN | 1 | 250.61 | 244.88 | 243.24 | 164 c | bid | 244.89 (6.1 s) | yes, 219 ms | yes | 930 | one | no | 0 | 1 |
| 02.664 | SR | 2 | 87.87 | 86.35 | 85.28 | 107 c | bid | 86.36 (8.3 s) | yes, 162 ms | yes | 1,692 | two | no | 0 | 2 |
| 02.826 | VICR | 1 | 152.37 | 150.24 | 147.89 | 235 c | bid | 150.25 (0.5 s) | yes, 419 ms | yes | 1,504 | one | no | 0 | 1 |
| 03.245 | XYZ | 3 | 83.03 | 80.75 | 80.59 | 16 c | bid | 80.76 (3.7 s) | yes, 298 ms | yes | 1,082 | one | no | 0 | 3 |

- **Moves tried 13, accepted 13, refused 0, filled whole 11, not filled 2** (GTLB, JCI; the backup sold 4 and 1 at market, at 52.55 average and 142.68). Time to fill 930 / 1,504 / 3,071 ms. Stops cancelled by Alpaca: yes 11, no 2 (the unfilled two kept their stop until the cancel-all). Fallbacks 2. **Price source: bid 11, `trade` 1 (JCI), `trade_stale_quote` 1 (GTLB): the first live moves priced from a trade (decisions 2 and 4).** Neither filled within the wait; the market sales then filled below each limit (GTLB at 52.55 average against 52.58, 3 cents; JCI at 142.68 against 142.78, 10 cents), and the fallback sold them with the stop live until the cancel-all, as designed. No move at exactly 2 cents. **No `pair: true` row: no pair was open at 10:30** (the last ended 10:18:43), so the pair move is still untested live.
- **Skips: 3 of 16** (`move_phase_skips`, `moved` 13): all **quote over 30 s old with the trade missing or over 10 s old**: KNTK ("quote 102 s old", bid 51.29 against a last trade of 60.205 20.2 s old), SIG (38 s; trade 88 s old), USFD (64 s; trade 164 s old); sold at market at 60.16, 103.07, 111.17. So 13 of 16 qualified. The 13 replaces took 2.67 s, inside the 3 s window; no window-over skip today.
- **Queue waits and time without a stop** (5 market sales; queue from the cancel-all's answer, 05.767, or the stop's cancel if later, to the sale created at Alpaca; two clocks): GTLB 2.18, JCI 2.42, KNTK 2.51, SIG 3.06, USFD 3.16 s: **lowest 2.18, median 2.51, highest 3.16; none over 5 s.** GTLB's 2.18 s had no earlier sale ahead of it: it is the sale's reads after the cancel-all (open orders 458 ms, the gate's 449 ms) while the shares came free.
- Time without a stop, 16 positions: **0 for 5** (OSCR, PAYC, SN, VICR, XYZ, moved and filled in one piece); moved in pieces, from the first piece to the last: LFST 0.64, SR 0.87, RBRK 0.88, CBRS 1.04, PCVX 1.34, CHYM 1.66 s; market sales from the stop's cancel: JCI 3.49, GTLB 4.11, KNTK 4.11, SIG 4.66, **USFD 5.36** (3.16 s queue, then Alpaca filled 2 shares in two pieces, 0.87 and 2.17 s after creating the sale). Lowest 0, median 0.96, highest 5.36 s, **28.1 s in all** (Tuesday 51.0 s over 20 positions).
- **First try's requests:** the row ending 10:30:29.2 holds 99 requests, 39 of them first tries and 7 clock reads (3 the close-out's); the next row (10:31:34) has 0 first tries. The stored steps and reads account for 34 first-try requests (15 reads besides 3 clock, 13 replaces, 1 cancel-all, 5 sales), **5 not explained by stored rows**. They fit the looks of the close-out's 1,920 ms wait for its own sales (after 10:30:09.43), which are not stored, as Tuesday's end-of-day review read its extra 10 (inferred). That row: 99 against Alpaca's 200, lowest remaining 176 (96 above the reserve), rate-limit answers 0. The row also held 60 routine requests (including the 10:30:03 slow sync's 6 lookups).
- No entry after the pause (last 10:26:14.9; refusals "paused for the mid-day cycle" from 10:30:00.561). Against Tuesday (v45 too): 16 positions against 20, 13 moves against 15, 5 market sales against 7, due to flat 11.2 s against 14.5 s. Different positions and prices, so not a like-for-like test.

### 4. The pause and what followed

No deploy, no `hold`, no `go` and no `stop` by 10:43; paused and flat. No restart, so nothing could be sold at start-up. From 10:31 to 10:41 the worker used 25 to 30 requests a minute (routine and clock only), lowest remaining 196; no stack event but the per-minute rows. Alpaca at 10:42:34: 0 positions, 0 open orders, equity 16,148.76, cap 1. Healthchecks up, last ping 10:42:34. **The stop flag is off**, so a deploy by the mid-day route would resume trading on its own unless `hold` (see the deploy facts at the top); without a deploy, `go` resumes.

### 5. The loss stop and the shadow book

Day start 16,178.43; lowest one-minute value before the close-out **16,151.36 at 10:24 (-27.07, 5.4 percent of the 500 dollar stop)**, and 16,148.76 (-29.67) after it (Alpaca's one-minute history; lows inside a minute are not stored); highest 16,215.73 at 9:05. The loss stop did not fire. Shadow book: largest difference **9.06 dollars** (9:48:24); `dropped` shows 1 in every row from 8:30 (a running count since the worker started Monday night, 0 in Tuesday's morning, so it happened after Tuesday's mid-day review; inferred, not looked into).

### 6. The Fly machine

Prometheus, 8:30 to 10:34: CPU burst balance full in effect (lowest 49,996 of 50,000 at 9:46), **no throttling in any minute**, CPU in use 0.93 to 1.65 (Fly's hundredths of a second, so about 1 to 2 percent of one core), steal at most 0.42 in the same units (10:29), load at most 0.32 (8:41), memory available at least 334.6 MB. Every 10 minutes, 8:30 to 10:30: 0.93, 1.32, 1.18, 1.05, 1.17, 1.27, 1.38, 1.07, 1.15, 1.08, 1.37, 1.52, 1.22. Worker rows (8:31 on, 118 rows): process CPU at most 1.4 percent, machine busy 1.6, steal 0.5, event-loop delay at most 24.6 ms (9:17:49), decision 90th percentile at most 307 ms, slowest decision 445 ms, queue wait at most 280 ms (9:38:59), 0 dropped, 115 stored orders. One long window at 8:30:04 (overnight, event-loop maximum 116 ms). Nothing here explains any slow step.

### 7. Discord volume (to 10:42)

Counted from 6:00 PM CT Tuesday: `commands` 7 (2 of Michael's: `pair on` 6:53:52 AM and `status` 7:03:41 AM; the two replies, the 7:30 post, Armed at 8:25:05 and the morning line at 10:30:11); `trading` 26 (live list, 24 five-minute lines, close-out done); **`alerts` 0.** No mention of Michael in any of the three. Limits were approved before the evening, so the 7:45 and 8:15 mentions correctly did not post; their posting is still untested live. The 10:27 to 10:32 line's "2 stops" are JEM-45 (10:28:32) and CHRD-3 (10:29:42), before the close-out; no fill after 10:30:11.1.

### 8. Anything that did not behave as designed

- **Nothing the pass rule scores.** v45's late-list case (`pairPart`) and the pair move stay untested live.
- **For information, not faults:**
  - The first live pair closed by its own stop (JEM-18): read as a gone stop by the protection path, one missing-exit try that found nothing, no harm; the five-minute line counted it as a stop (the lines' stops add to 61 against 60 bracket stops). Data for held item 3.
  - The first live trade-priced moves (JCI `trade`, GTLB `trade_stale_quote`): accepted, neither filled within the wait, both sold by the fallback with their stops live until the cancel-all.
  - Alpaca refused 3 JEM entries whose 1% stop was not a cent below its own price, a fast-moving name on the IEX feed; the gate waited its minute each time.
  - 2 of the 20 listed names (MDB, CAH) were priced above the 250 dollar largest position and could not trade at all (298 refusals). The stack is frozen except for bug fixes; this is not a bug, so no change is proposed.
  - IEX bids and quotes were again stale or far from the market for KNTK (bid 51.29 against trades near 60.2), JCI (bid 136.10 against 142.79), and quotes 38 to 102 s old for SIG, USFD and KNTK.
  - Five open-time entries had their take-profit go live 3.4 to 7.1 s after their last fill (Alpaca's).
  - 5 of the close-out's 39 first-try requests are not explained by the stored steps (inferred to be the unstored looks of its wait).

**Not measured:** Fly-log-only lines; a second pair's prevention under a late list; the pair move; the consolidated quote at 10:30 for the skipped and trade-priced positions; whether a bracket's stop can trigger while its entry is still filling (no qualifying entry today); the difference between the two clocks; the looks of the close-out's and the fresh stops' sales (not stored); the cause of the shadow book's `dropped` 1.

### Decisions for Michael

None asked by this review. The one thing to know before any mid-day deploy: **the stop flag is off and no `hold` is set**, so a deploy by the mid-day route would resume trading by itself under today's limits (bracket stop 1%, take-profit 2%, exit pairs on) unless Michael sends `hold` first.

Research input for a human decision, never an instruction to act. Paper only.

## Michael's written yes for the v46 deploy (2026-12-02, about 10:55 AM CT), saved verbatim

> Yes, deploy commit 57226e7 as Fly release v46 now, by the mid-day route through stacks/cyrus/tools/midday-deploy.mjs from a clean copy of that commit, after confirming my hold is stored. This yes covers this deploy only, plus one rollback: if v46 does not start cleanly (no clean worker_started, errors at start-up, or Healthchecks down), roll back to v45 (32e13f9) by the same route and tell me. After the deploy, tell me in one line: worker_started clean, the trail shows off in status, still flat and paused under hold. Then I send trail on uncapped, check status, and send go. (Michael, 2026-12-02, about 10:55 AM CT)

## Release v46 deployed at 10:59 AM CT (2026-12-02): the trailing stop, uncapped (`57226e7`, merged to `main` as `f785c91`)

- **Michael's written yes** (builder's session, about 10:55 AM CT), saved verbatim above: this deploy only, plus one rollback to v45 if v46 does not start cleanly.
- **Hold confirmed before the deploy:** `midday_hold:2026-12-02` on since 10:44:44 AM CT (read only, 10:54:48).
- **Clean clone** of `57226e7` from GitHub in this session's scratch folder: `git status --porcelain` empty, no key file, `node_modules` copied in (ignored by git).
- **The tool:** `midday-deploy.mjs` blob `9a855e52e65f` (committed at HEAD `9a855e52e65f`; the same blob on `main`). `--check-only` at 10:58:10, then the deploy at 10:58:32: "date 2026-12-02; checkout 57226e7; positions 0; open orders 0; pause on; stop flag off; Alpaca clock open; mid-day flat yes"; "all checks passed (route: mid-day pause; Michael's yes: builder's session, Michael, 2026-12-02 about 10:55 AM CT: ...)"; "healthchecks pause: 200"; Fly rolling update of machine 847319a2d79518, "now in a good state"; exit 0 at 10:59:19.
- **Start-up, measured (read only, 10:59:49 to 11:00:13):** Fly release v46 complete. `worker_started` 10:59:12.027 (`deploy` true, `recentStarts` 1, `closeoutMinutesBeforeClose` 15, feed iex); order stream live 10:59:13.065 (its "authenticating" warn is routine: 25 times before, at every start); price stream 20 symbols 10:59:17; 0 error rows since the deploy. Healthchecks "sib-tech stack C worker (cyrus)" up, last ping 10:59:47. Alpaca: 0 positions, 0 open orders. Pause on with `deployedAt` 10:59:17.017, `resumedAt` null; hold on; stop flag off. Day phases have no trail key, so the trail is off (status shows no trail line until it is used).
- **Merged** to `main` with `--no-commit`, then committed (commit scan clean, 40 files); the merged `stacks/cyrus` tree equals `57226e7`'s (`70c907b`), and both briefs equal the branch's.
- **Rollback:** v45 (`32e13f9`) by branch `rollback-v45` (created now), by the same route (Michael's yes covers one rollback if v46 had not started cleanly; not needed).
- **Next, Michael's:** `trail on uncapped`, status, `go`. The trial-tool reorder (item 5 of 7:10 AM): the trail shipped, so K1 needs no retry and a rerun covers K7, K9 and K8's sale only. The reviews from now on use "Live K1 cases" on any day `trail on uncapped` was sent.

## Michael's decisions on the trial rerun and the next proposal (2026-12-02, about 11:20 AM CT), saved verbatim

> Michael (2026-12-02, about 11:20 AM CT). Save verbatim in the C2 log.
>
> 1. Trial rerun: shelved. K8 (stop-only raise) and K9 (exit pair raise) are dropped, since neither design is in use. K1 is counted live from trailed positions in the reviews. The mid-day and end-of-day reviews watch for any cancel that lands while a raise is still in progress (K7's case), with Alpaca's times; rerun K7 only if live data shows one. The trial-tool reorder is not built.
>
> 2. Next, after today's end-of-day review (not now): the slow-fill stop proposal I asked for on 2026-12-01 (no code): what Alpaca does with a bracket's stop while its entry is partly filled, the options, their costs in fills and requests, and how to test each on paper.
>
> Unchanged: all standing rules in CLAUDE.md. Paper only.

- **1, how the builder applies it:** no trial run and no trial-tool change. Each review (mid-day and end-of-day) is told, in the builder's instructions to it, to count live K1 cases (the briefs' "Live K1 cases") and to look for any cancel that landed while a raise was still in progress (K7's case), with Alpaca's times (the old stop's `replaced_at`, the cancel's `canceled_at`, the raise rows); one found is reported to Michael with a proposal to rerun K7. The briefs are not changed (a brief change goes through review); the instruction rides in each review's prompt until Michael asks for a brief change.
- **2:** queued for after today's end-of-day review; no code.

## Michael's change to item 2 (2026-12-02, about 11:25 AM CT), saved verbatim

> Michael (2026-12-02, about 11:25 AM CT). Change to my 11:20 item 2: start the slow-fill stop proposal now, read only (documents, stored rows and Alpaca records; no code, no orders, no change to the worker). Finish it before the end-of-day review if you can; the end-of-day review comes first if they overlap. Bring it to me when done.

## The slow-fill stop proposal (2026-12-02, 11:41 AM CT): `builds/c2-proposal-2026-12-02-slow-fill-stop.md`

Read only, per Michael's 11:25 AM change (documents, stored rows and Alpaca records; no code, no orders, no change to the worker). Alpaca reads: 121 FILL-activity pages for 8 normal days (2026-11-19 to today's morning) and 46 nested order reads, 3 s apart, lowest remaining 189; market data for IEX trades. No process left running.
- **Alpaca's documentation:** the exits "won't be active until the first order is completely filled"; silent on cancelling a partly filled entry's rest (its group rule: "If any one of the orders is canceled, any remaining open order in the group is canceled"); "held" undocumented; paper partial fills "10% of the time".
- **Measured:** 1,479 of 2,251 multi-share entries (65.7%) filled in pieces, median span 1.25 s; 46 over 10 s, **45 of them at 8:35 to 8:40**, on 5 of 8 days. Of the 46: **strong against 12, weak 1, strong for 0, none 33** (the stop did not trigger before the last piece in any case with prints below it; triggers 0.03 to 39.9 s after the last piece). Cost about 10.32 dollars over the 13 against selling at the stop (inferred, includes normal slippage). This backfill is not added to the reviews' running tally (SMMT-1 already in it).
- **Options:** A leave it; **B no entries before 8:40 (`MIN_MINUTES_AFTER_OPEN` 5 to 10, one line of money code, about 23 fewer entries a day, would have avoided 45 of 46): recommended**; C cancel the rest after N s (5 s: 64 entries, 0.96% of shares; outcome for the exits unknown, paper test first, about 100 requests for 20 tries); D protect each piece (not possible under held exits without rebuilding entries; not recommended); E limit entries (no evidence; not recommended). Nothing built until Michael approves.

## Michael's decision on slow-fill stops (2026-12-02, about 12:15 PM CT), saved verbatim

> Michael (2026-12-02, about 12:15 PM CT). Save verbatim in the C2 log.
>
> Slow-fill stops: option B, built as a setting.
>
> 1. Now, read only (stored rows and Alpaca records, same data as the proposal; no code, no orders, no change to the worker): for every normal day you have, show by minute from 8:30 to 9:00 the share of entries that filled in pieces and the time from first piece to last (median and slowest), and the long fills (over 10 s) by minute. For cutoffs of 8:35, 8:38, 8:40, 8:42 and 8:45: entries dropped per day and long fills avoided. Say whether the long fills cluster on particular days. Describe the long fills by kind of stock, not by name: share price, the stock's typical daily volume, and the spread at the time, compared with entries that filled quickly. The names won't carry over to the real strategy's universe; the characteristics might. Treat any pattern as a hint, since paper fills are not realistic. Recommend a cutoff from the figures. The end-of-day review comes first if they overlap.
>
> 2. Then, after the end-of-day review and my choice of default: build the first entry time on normal days as one setting, stored at start-up like CLOSEOUT_MINUTES_BEFORE_CLOSE, shown in the morning and Armed lines and in status. Load days and load windows unchanged. Group 1 reviews (money code), group 2 the wording. Deploy after the close through the checker if both pass.
>
> 3. Keep option A running: the reviews keep counting long fills, and whether a stop could have worked during them, after the cutoff too.
>
> 4. Option C (cancel the unfilled rest) stays for later, only after its paper test, if long fills persist or the real strategy needs entries at the open.
>
> Unchanged: all standing rules in CLAUDE.md. Paper only.

## Slow-fill stops: Michael's item 1 answered (2026-12-02, 12:25 PM CT), addendum to `builds/c2-proposal-2026-12-02-slow-fill-stop.md`

Read only (70 more FILL pages for 2026-11-02, 03, 10 and 13, lowest remaining 192; consolidated daily bars and quotes from market data for 532 entries of 135 stocks). No code, no orders, no change to the worker; no process left running.
- **59 long fills in 12 normal days, all from entries sent 8:35 to 8:40** (41 at 8:35). From 8:41 to 8:59 the slowest fill was 8.1 s.
- **By day:** long fills on 7 of the 11 days with entries at the open; on exactly those 7 Alpaca's slowest wait to a first piece at the open was 27 to 102 s (at most 19 s on the other 4). The 5 long fills sent at 8:38 or later were on the two slowest days.
- **Cutoffs (entries dropped per day, mean over 12 days; long fills avoided):** 8:38 21.9, 54 of 59; **8:40 33.0, 58 of 59**; 8:42 44.4, 59; 8:45 57.2, 59. Correction to the proposal: "about 23 a day" counted multi-share filled entries by first piece; by send time, all entries, 8:40 drops about 33.
- **Kind of stock:** price, daily volume, dollar volume, spread at send and order size do not separate long from quick fills (medians 44 against 49 dollars, 5.2 against 5.8 M shares, 21 against 20 basis points); under 20 dollars a weak hint (12 of 17 long on slow days at 8:35 to 8:37). A hint from paper fills only.
- **Recommendation: 8:40** (10 minutes after the open). Item 2 (the setting) waits for the end-of-day review and Michael's choice of default.

## Michael's choice of default for the first entry setting (2026-12-02, about 12:35 PM CT), saved verbatim

> Michael (2026-12-02, about 12:35 PM CT). Save verbatim in the C2 log.
>
> 1. Default for the first entry setting on normal days: 10 minutes after the open (8:40 AM CT on a regular day), counted from Alpaca's open like CLOSEOUT_MINUTES_BEFORE_CLOSE counts from the close.
> 2. Build it after today's end-of-day review, as planned: one setting stored at start-up, shown in the morning and Armed lines and in status; load days and load windows unchanged. Group 1 and group 2. Deploy after the close through the checker if both pass. It is a deploy-time setting for now, not a Discord command.
> 3. Note in the proposal and the log that the long fills look like the paper fill engine at the open (Alpaca's wait before the first piece), so the cutoff is a paper finding to revisit with live data. Keep counting long fills in the reviews.
>
> Unchanged: all standing rules in CLAUDE.md. Paper only.

- **3, noted here and in the proposal ("Michael's choice"):** the long fills look like the paper fill engine at the open (Alpaca's wait before the first piece was 27 to 102 s on exactly the 7 days with long fills), not the stocks, so the 10-minute cutoff is a paper finding to revisit with live data. The reviews keep counting long fills, and whether a stop could have worked during them, after the cutoff too (each review's prompt carries it, with the K1 and K7 counts).
- **2:** queued for after the end-of-day review (wait 8729 fires after the 3:05 PM summary).

## Michael's request to start the first-entry build now (2026-12-02, about 12:40 PM CT), saved verbatim

> Michael (2026-12-02, about 12:40 PM CT): start building the first-entry setting now rather than after the end-of-day review: build and both groups' reviews in copies only, nothing deployed before the 3:00 PM close. The end-of-day review still comes first when it fires; pause the build for it if needed.

## The first-entry setting: built and sent to both groups, round 1 (2026-12-02, 12:53 PM CT)

Per Michael's 12:15, 12:35 and 12:40 PM messages (copies only; nothing deployed before the 3:00 PM close). Built in a worktree of this session's scratch folder on branch `first-entry-2026-12-02`, commit **`e01dabc`** on main's `e52d978` (commit scan "clean (17 files, 0 local secret values checked)": the key file is not in the worktree; pushed by name from `main`: "SECRET SCAN (push): clean (1 commits, 17 file versions, 14 local secret values checked)").
- **What it does:** `FIRST_ENTRY_MINUTES_AFTER_OPEN` (config.ts; a whole number 5 to 60, else the default 10 plus `setting_invalid`); `src/first-entry.ts` (the setting on a normal day; 5, the old `MIN_MINUTES_AFTER_OPEN`, on a load day, on or ended); `checkEntry` takes it, never below 5, and a non-number never lowers it (a test caught the builder's first version letting NaN through; the comparison on the time since the open itself is unchanged); the gate passes it; `worker_started` stores `firstEntryMinutesAfterOpen`; the morning line, the Armed line and status say "first entry 8:40 AM CT" on a normal day only; `fly.toml` sets "10"; both review briefs gain a clause (the setting, and long fills counted after the cutoff too, with Alpaca's slowest wait to a first piece).
- **Tests:** `npx tsc --noEmit` clean; `npm test` 1,766 of 1,766 (12 new in `test/first-entry-2026-12-02.test.ts`; `day.test.ts` runs with 5, its entry being at 8:36, with a comment; one structure test's expected line updated; the rig takes a `firstEntryMinutes` option).
- **Reviews:** group 1 (money code, with deliberate breaks) and group 2 (wording, briefs) on `e01dabc` in fresh clean clones, round 1 of up to 3.

## The first-entry setting: round 1 verdicts (both CHANGES REQUIRED, wording only) and round 2 sent (2026-12-02, 1:09 PM CT)

- **Group 1, round 1 (on `e01dabc`): CHANGES REQUIRED.** Money code correct: `limits.ts` changes only the first-minutes check (order of checks unchanged); the gate adds one context line; the worker passes the setting to the gate and the morning steps; load days (on and ended) keep 5; counted from the day's `openAt`; restart-safe; nothing beyond Michael's request. **15 of 16 deliberate breaks caught**; the 16th (`first-entry.ts` passing NaN) cannot change behaviour (`checkEntry` turns a non-finite value into 5, and the parser returns only 5 to 60). Blocking (texts): B1, the `resume` reply said "entries can start at the open" (before the open) and "Entries resume now" (8:30 to 8:40) on a normal day while the gate refuses until 8:40 (the 8:30 to 8:35 part predates the piece); B2, status showed the first entry on a lapsed or pending day. Notes: "first minutes of the session" refusal rows now for 10 minutes; a load day switched off before the open still enters from 8:35 (literal "load days unchanged"; a question for Michael, not a change); the 7:30 morning line before a later `load on`.
- **Group 2, round 1 (on `e01dabc`): CHANGES REQUIRED.** B1 the same status finding (with the wording "Entries from 8:40 AM CT today (10 minutes after the open)"); B2, the briefs' "slowest wait ... among the day's first entries" undefined. Everything else true (morning and Armed lines, load days, late open, half day, the warning, `worker_started`, no old 5-minute wording, no dashes, footers).
- **Round 2, commit `8b27770`** (commit scan clean, 6 files; pushed by name from `main`: "SECRET SCAN (push): clean (1 commits, 6 file versions, 14 local secret values checked)"): status only on an approved day, worded "Entries from 8:40 AM CT today (10 minutes after the open)"; the `resume` reply names "8:40 AM CT (the first entry time)" on a normal day before the open and between the open and it, load days unchanged; the briefs' wait figure defined (entries sent in the first 5 minutes from the first entry time, against the proposal's 27 to 102 s and at most 19 s) and a note on older `worker_started` rows; tests for each (one existing resume-reply expectation updated). No money code changed in round 2. `npx tsc --noEmit` clean; `npm test` 1,769 of 1,769. Both groups on `8b27770` in fresh clean clones, round 2 of up to 3.
- **For Michael (group 1's note, not changed):** on a load day whose window was switched off before the open (`load off` after Armed), placeholder entries still start at 8:35, per "load days unchanged".

## The first-entry setting: round 2 verdicts (both CHANGES REQUIRED, wording and tests) and round 3 sent (2026-12-02, 1:23 PM CT)

- **Group 1, round 2 (on `8b27770`): CHANGES REQUIRED.** No money code changed in round 2 (empty diff for limits.ts, gate.ts, first-entry.ts, worker.ts, config.ts); money breaks M1 to M8 all caught. Blocking: (1) no test covered 8:35 to 8:40 (the reply using the old 5 minute floor went uncaught); (2) the order of the not-armed check and the first-entry check was not pinned between the open and 8:40; (3) an older untrue reply (same text in `e52d978`): on a load day whose window was switched off (`ended`), `resume` said "entries start at 8:45 AM CT" before the open and "Entries resume now" at 8:31, while the gate's floor of 5 starts entries at 8:35. Notes: `<=` and moving the check after the last entry or mid-day pause cannot change a reply (explained). Round run: 1,768 of 1,769, the one failure the known mid-day 3 s flake, which passed alone.
- **Group 2, round 2 (on `8b27770`): CHANGES REQUIRED.** Round 1 fixed. Blocking B3: between the open and 8:40 on a normal day, the re-arm reply ("... (usually seconds).") and the not-armed reply said nothing about the first entry time.
- **Round 3, commit `a51df4b`** (commit scan clean, 2 files; pushed by name from `main`: "SECRET SCAN (push): clean (1 commits, 2 file versions, 14 local secret values checked)"): group 2's B3 texts used word for word; the arming replies and the first-entry reply come in that order; an ended load day's replies name the gate's real start ("entries can start at 8:35 AM CT" before the open, "Entries start at 8:35 AM CT." until then), the window's time only while the window is on (wording only; the gate and load days unchanged); tests at 8:37, 8:32 (re-arm and not armed), and an ended load day before the open, at 8:31 and 8:36. Group 1's two uncaught breaks re-run by the builder: both now fail a test. No money code changed. `npx tsc --noEmit` clean; `npm test` 1,772 of 1,772. Both groups on `a51df4b` in fresh clean clones, round 3, the last allowed: a blocking finding stops and flags Michael.

## The first-entry setting: round 3 verdicts (group 2 PASS, group 1 STOP AND FLAG MICHAEL); stopped, not deployed (2026-12-02, about 1:45 PM CT)

- **Group 2, round 3 (on `a51df4b`): PASS.** B3 and group 1's ended-load-day finding fixed; every `resume` branch true in order (scratch tests: ended load day at 8:32 re-arm and not armed, window on at 8:32 and 8:40, the 8:39:59 and 8:40:00 boundary, a 9:30 late open); status, morning and Armed lines, warning, `worker_started`, `fly.toml`, briefs and comments correct; no dashes; 1,772 of 1,772. Notes: on a load day switched off, entries still start at 8:35 (Michael's "load days unchanged"); the re-arm text assumes the re-arm succeeds; the `resumeReply` header comment does not list the first entry time.
- **Group 1, round 3 (on `a51df4b`): STOP AND FLAG MICHAEL** (round 3 is the last; wording and tests only, not checks 2, 7 or 10). Money code unchanged since round 1 and correct; round 2's three findings fixed; 1,772 of 1,772. Blocking: (1) break W4 uncaught: dropping `!loadOn &&` from `beforeFirstEntry` passes the suite, and would make a load day with its window on say "entries start at 8:35 AM CT" in the arming replies while the gate refuses until 8:45; (2) on a load day with its window on, between the open and 8:45, the re-arm and not-armed replies do not say entries then wait for 8:45 (the same omission as group 2's round 2 B3; the text predates the piece and names no wrong time; a fix touches load-day wording); (3) break W13 uncaught: hard-coding "(10 minutes after the open)" in `firstEntryStatus` passes the suite (the tests use 10 only; the reviewer notes Michael may rule it a note). Notes: M11 (the gate passing the raw setting on an ended load day) is caught only by a source-text test; W5, W15, W16 and M15 explained as unable to change behaviour.
- **Stopped under the standing rule; nothing fixed after round 3, nothing deployed.** Fly still runs v46. The branch stays at `a51df4b`. Proposed fix for Michael's decision (wording and tests only, no money code): on a load day with its window on, before the window's start, the arming replies name that start ("...; entries start at 8:45 AM CT."); tests for that case (closing W4) and a status assertion at setting 15 (closing W13); then a further review round, which needs his yes.

## Michael's decision after the round 3 stop (2026-12-02, about 2:00 PM CT), saved verbatim

Michael (2026-12-02, about 2:00 PM CT). Save verbatim in the C2 log.

1. Yes to your fix, wording and tests only: on a load day with its window on, before 8:45, the two arming replies end with "...; entries start at 8:45 AM CT."; a test for that case (closing group 1's point 1); a status test at a setting of 15 (closing point 3). This adds missing information to the replies; load-day behaviour is unchanged.
2. Up to two more review rounds (rounds 4 and 5), both groups on one commit each. If any finding needs a change to money code, stop and ask me.
3. If both pass, deploy after the close through the checker from a clean clone, as planned. The end-of-day review comes first.

Unchanged: all standing rules in CLAUDE.md. Paper only.

## The first-entry setting: round 4 built and sent to both groups (2026-12-02, 2:00 PM CT)

Per Michael's decision of about 2:00 PM (above). Commit **`dee61a0`** on `a51df4b` (commit scan clean, 3 files; pushed by name from `main`: "SECRET SCAN (push): clean (1 commits, 3 file versions, 14 local secret values checked)"). In `resumeReply`'s not-armed branch, a load day with its window on, before the window's start, now gets "Stop cleared. The borrowing cap is being set again at Alpaca, so entries wait until that is confirmed (usually seconds); entries start at 8:45 AM CT." or "Stop cleared. Today's limits are approved, but the day is not armed yet, so entries wait for that; entries start at 8:45 AM CT." (the older texts with Michael's ending); tests at 8:32, 8:40 and 8:50 for both; status pinned at a setting of 15. The builder confirmed break W13 and removing the new branch each fail a test; with the window branch first, W4 (dropping `!loadOn`) may no longer change any reply (for group 1 to explain or show). No money code changed. `npx tsc --noEmit` clean; `npm test` 1,773 of 1,773. Both groups on `dee61a0` in fresh clean clones, round 4 of 5.

## Michael's instructions for the close (2026-12-02, about 2:55 PM CT), saved verbatim; group 2 round 4 PASS

Michael (2026-12-02, about 2:55 PM CT): do not interrupt group 1's round 4. Run the end-of-day review when its wait fires, alongside the review; if you are mid-step at 3:05, finish the step first (the wait runs until 9:00 PM). If round 4 needs round 5, run it. Once both groups pass and the 3:05 PM summary has posted, deploy through the checker from a clean clone; that does not need to wait for the end-of-day review. Then bring me the end-of-day review and the first-entry result together.

- **Group 2, round 4 (on `dee61a0`): PASS.** The two new replies match Michael's wording, are true (the time from `loadWindow(day).start`, as the gate uses), and appear only while the window is on and before its start; nothing else changed; no dashes; 1,773 of 1,773; four breaks of the new branch and the status line all caught. Notes: the not-armed window-day reply says "entries start at 8:45 AM CT" (Michael's ending) where "start no earlier than" would be more exact if arming were still pending after 8:45, his call; the commit message's "after the window" means after the window's start.
- Group 1, round 4: running.

## The first-entry setting: group 1 round 4 CHANGES REQUIRED (tests only) and round 5 sent (2026-12-02, 3:08 PM CT)

- **Group 1, round 4 (on `dee61a0`): CHANGES REQUIRED, tests only.** Round 3's points fixed: the window-on arming replies name 8:45; the status assertion at 15 catches W13; W4 explained as unable to change any reply (whenever the window is on and before 8:35, `beforeLoadWindow` is true too, and its check comes first). Money code unchanged since round 1 and correct; 37 breaks caught. Blocking B1: break W26 (`isLoadDay(day) && now < loadWindow(day)!.start` in place of `beforeLoadWindow`) passed: no test put an ended load day in the not-armed branch. Notes: W8 (a hard-coded "8:45 AM CT") passed, a late open being untested; M11 caught only by a source-text test; M14 and W18 cannot change behaviour.
- **Round 5, commit `7f645ec`** (tests only; commit scan clean; pushed by name from `main`: "SECRET SCAN (push): clean (1 commits, 1 file versions, 14 local secret values checked)"): an ended load day in the not-armed branch at 8:32 (8:35 texts) and 8:40 (older texts); a 9:30 AM CT open where the window-on reply names 9:45 AM CT. The builder confirmed W26 and W8 each fail a test. `npx tsc --noEmit` clean; `npm test` 1,775 of 1,775. Both groups on `7f645ec`, round 5, the last allowed.
- **The end-of-day wait fired** at 3:05:29 PM CT (summary at 3:05:10 PM); the review starts now, alongside round 5.

## Release v47 deployed at 3:23 PM CT (2026-12-02): the first entry time on normal days (`7f645ec`, merged to `main` as `2982edf`)

- **Round 5 verdicts (on `7f645ec`): group 1 PASS, group 2 PASS.** Group 1: round 5 tests only; no money code changed since round 1 (`gate.ts`, `limits.ts`, `first-entry.ts`, `config.ts`, `worker.ts`, `main.ts` match `e01dabc`); W26 and W8 now fail tests; 51 breaks (24 in money code, all caught; 27 in window and wording branches, 25 caught, W4 and W7 explained as unable to change behaviour); 1,775 of 1,775. Note: break M8 (the gate passing the raw setting, which would refuse an ended load day's entries from 8:35 to 8:40) is caught only by a source-text test; a worker test of an ended load day entering at 8:36 is a suggested follow-up. Group 2: tests only; every expected text is the code's true reply; no dashes; 1,775 of 1,775.
- **Deployed** at 3:23 PM CT, after the close and the 3:05 PM summary (3:05:10), per Michael's 2:55 PM instructions, through `stacks/cyrus/tools/offhours-deploy.mjs` (blob `4fbd02c12f64`, committed at that HEAD) from a clean clone of `7f645ec` (no key file, `node_modules` copied in). Check-only at 3:22:58: Alpaca closed (next open 2026-12-03 9:30 ET), 0 positions, 0 open orders, today approved, stop flag off; all checks passed. Fly release **v47**, machine started 21:23:50 UTC.
- **Start:** `worker_started` stored at 21:23:54.800 UTC with `firstEntryMinutesAfterOpen` 10 and `closeoutMinutesBeforeClose` 15; no warning or error rows; Healthchecks "up", last ping 21:23:55 UTC.
- **Merged** into `main` (`git merge --no-commit`, then commit) as `2982edf`; its `stacks/cyrus` tree (`1893ef9`) equals `7f645ec`'s. **Rollback: v46 by branch `rollback-v46`** (main at `c7e99f4`, `stacks/cyrus` tree `70c907b` = v46's), through the reviewed checker.
- **From Thursday 2026-12-03:** on a normal day no entry before 8:40 AM CT (counted from Alpaca's open); load days keep 8:35 (the gate's floor) and the load window 8:45. The morning line, the Armed line and status name the time on an approved normal day. The reviews keep counting long fills after the cutoff (the briefs' new clause).

## Wednesday 2026-12-02 end-of-day review (v45 morning, v46 from 10:59 AM; normal day; exit pairs on; bracket stop 1%, take-profit 2%)

Research input for a human decision, never an instruction to act. Paper trading only.

**Verdict: the day holds on every criterion, and so does the afternoon, the first session with the trailing stop on (`trail on uncapped`).** Nothing failed and nothing needs a fix. The 2:45 close-out was flat at 2:45:16.8. Alpaca was slow again at 2:45 (now on 6 of 6 days with a market sale at 2:45): 3 positions sold at market went 9.5 to 10.8 s without a stop, and the stack's own part of that was at most 2.91 s.

| Criterion | Afternoon (11:13:47 to the close) | Whole day |
| :--- | :--- | :--- |
| Highest accepted orders a minute (busiest 60 s) | **8** in the calendar minute 11:14; busiest 60 s **9**, from 11:13:55.3 | **8** (11:14); busiest 60 s **9** (the morning's: 7 and 8) |
| Rate-limit answers | **0** (`rateLimitAnswers` 0 in all 235 rows of v46) | **0** (0 in all 147 rows of v45 too; the counter restarted at v46's start) |
| Lowest of Alpaca's remaining requests, per minute (reserve 80) | **180** (the minute to 2:45:12, the close-out); outside it **186** (1:19 PM) | **168** (10:17 AM, morning) |
| A safety step that waited on the stack over 5 s | none (the close-out's market sales: at most 2.91 s on the stack, see section 4) | none |
| Close-outs flat | 2:45:16.778 | 10:30:11.215 and 2:45:16.778 |

**Read how.** Per `builds/daily-review-brief.md` (normal-day sections; load-day sections skipped) with every "Since" clause that applies to v45 and v46, including "The trailing stop, uncapped", "Live K1 cases" and "Can a stop trigger while its entry is still filling?". The morning and the 10:30 close-out are in "Wednesday 2026-12-02 mid-day session review (v45, normal day; exit pairs on; bracket stop 1%, take-profit 2%)" and are not repeated. Records read 3:10 to 3:26 PM CT: Supabase (read-only transactions, rolled back; the run log dumped at 3:11 PM), Alpaca paper (18 GET requests, at least 1.2 s apart, lowest remaining seen 198; the order list read flat, 739 orders, every fill and every raise's old and new order found), Discord (GET only), Healthchecks, Fly's metrics and Fly's last 100 log lines (2:44:36 to 3:23:54 PM). Alpaca market data was not needed (no long fill today). Nothing was changed, sent, posted or ordered. Times are Central. "Measured" is read from a timestamp or counter; "inferred" is worked out; "guess" is neither. Spans between the worker's clock and Alpaca's mix two clocks whose difference is not measured.

**Releases and settings (stored).** v45 (`32e13f9`) to the 10:30 close-out; **v46 (`57226e7`) from its `worker_started` at 10:59:12.027** (`deploy` true, `closeoutMinutesBeforeClose` 15, so the close-out at 2:45). Limits 250 / 500 / 100 / cap 1; bracket "stop 1.00 take 2.00"; `exitPair` on; not a load day. **The trail:** `trail on uncapped` stored 11:06:17 (`trail_switch`: on, uncapped, `distancePct` null so the bracket's 1%, start 0.5%, step 0.25%); the day phase `trailUncapped` opened 11:06:17.307 and was still open at the close. So **every afternoon entry was uncapped** (take-profit 20% away, by design). After the session, at 3:23:54 PM, Fly's log shows another worker start (`firstEntryMinutesAfterOpen` 10): the builder's first-entry deploy, outside this review.

**Day's result: -127.17 dollars** (16,178.43 to 16,051.26; morning -29.67, **afternoon -97.50**), before 0.88 of estimated fees. JEM alone -114.36 (afternoon -101.18 over 33 entries). Day low 16,046.46 at 2:09 PM (-131.97, 26 percent of the 500 dollar loss stop; Alpaca's one-minute history). The loss stop did not fire.

### 1. The morning

In the mid-day review (sections 1 and 2): 112 entries, highest 7 a minute, 0 rate-limit answers, lowest remaining 168, no safety step over 5 s on the stack.

### 2. The mid-day close-out, the pause and the resume (measured)

- **The 10:30 close-out:** mid-day review, section 3 (16 positions, 13 moves, flat 10:30:11.215, no retry, no alert, cap unchanged at 1).
- **Michael's commands (Discord time; stored row):** `hold` 10:44:43 (10:44:44; `midday_hold` on); **`trail on uncapped` 11:06:15 (11:06:17)**; `status` 11:08:02 (11:08:07; it showed the trail line, flat, `hold` set); **`go` 11:13:43 (11:13:47)**. Nothing else after `pair on` and `status` early in the morning.
- **The v46 deploy (from the C2 log's entry "Release v46 deployed at 10:59 AM CT (2026-12-02)", checked against the stored rows):** the mid-day route with Michael's written yes (about 10:55 AM), `hold` confirmed first; the checker found positions 0, open orders 0, pause on, stop flag off, mid-day flat; the tool ran 10:58:32 to 10:59:19. Stored: `worker_started` 10:59:12.027, order stream live 10:59:13, price stream 10:59:17, the pause's `deployedAt` 10:59:17.017. The bot posted "`hold` is set, so I stay paused" at 10:59:17. No error row after the start.
- **Trading resumed by Michael's `go`:** `midday_pause` ended 11:13:47.239 (`resumedBy` "go"); the first entry stored 11:13:55.334, 8 s later. Refusals "paused for the mid-day cycle": 631 in all, the last at 11:13:46.2. The 1:30 PM phase was written at 1:30:02, after the resume, so it changed nothing.

### 3. The afternoon (normal day, trail on)

- **78 entries decided, 77 filled, 1 refused by Alpaca** (JEM-77 1:52:18.9, the morning's "422: stop_loss.stop_price must be <= base_price - 0.01"). First 11:13:55.3, last 1:59:51.8. Decision to acceptance: median 179 ms, 95th percentile 322, slowest 434. Alpaca's wait from sending to the first piece 0.14 / 0.72 / 1.29 s (lowest, median, highest).
- **Prices: 78 of 78** carry the stop 1% and the take-profit 20% from the signal price, to the cent (uncapped, by design). Over 250 dollars at the fill: JEM-73 251.10, JEM-52 250.14 (the known note: sized on the price seen).
- **Names:** JEM 33 entries, LFST 14, VICR and GTLB 4 each, 13 others 1 to 3. MDB and CAH again could not trade (above 250 dollars: 495 refusals after 10:30).
- **How the 77 ended (Alpaca's records, matching the stored `stop_raise_ended` rows and the five-minute lines' 77 entries and 64 stops):**

| Exit | Positions | Profit or loss |
| :--- | ---: | ---: |
| Its first stop (never raised) | 37 | -167.46 |
| A raised stop | 27 | +47.21 |
| Moved take-profit in the 2:45 close-out | 10 | +23.27 |
| Market sale in the 2:45 close-out | 3 | -0.52 |
| **All** | **77** | **-97.50** (equals the equity change to the cent) |

- **The 37 first stops (never raised):** Alpaca triggered each 4 to 25 ms after cancelling the take-profit (median 5 ms); take-profit cancel to the sale 0.41 / 1.06 / 3.60 s (slowest LFST-5); none over 10 s. Slippage against the stop -36 to +4 cents, median -11 (JEM-65 -36, JEM-68 -33, JEM-79 -32, SIG-6 -31).
- **No safety work all afternoon:** no partial take-profit (with a 20% take-profit none could come), so no remainder, fresh stop, exit pair, missing-exit sale, `late_notice`, `sale_blocked`, `unprotected_position` or `cancel_not_confirmed` after 10:30. Protection loop: 5 looks, 0 actions, 0 failed. Order stream live all afternoon, 0 reconnects.
- **Requests, 11:14 to 3:00 PM:** 23 to 113 a minute (median 65; 113 is the close-out's minute, no other passed 81). By tag: routine 11,393, raise 2,515, clock 819, entry 78, first tries 44, P1 and P2 0. Every budgeted counter 0 (granted, refused of every kind, overdrafts, forced, stuck-sale holds, retry hold, giving way, `firstPaced`, `closeOutHolds`, `mostBudgetedInMinute`, `mostUrgentCappedIn5s`). Governor holds 0.
- **One slow order sync:** 11:48:14, 2.49 s (order list and positions 2,144 ms, Alpaca answering slowly); `cleanups` 0, nothing safety-related running.
- **Total time without a stop, afternoon (separate line, not scored):** none outside the close-out. Every raise replaced its stop with no gap (section "The trail" below); the 33 stops that sold in pieces were working until their last piece. In the close-out 0 to 10.81 s (section 4). **The day's worst: USFD at 2:45, 10.81 s** (stack 2.91 s; Alpaca 7.90 s), above the morning's 5.36 s (USFD at 10:30).

### 4. The 2:45 regular close-out (measured)

- **Timing:** due 2:45:00.000; **triggered 00.001 by the timer**; started 00.003; sale's turn 00.072; move step 00.445 (the first three reads cover it: clock 66, positions 207, open orders 99 ms); first replace sent 00.663, 11 replaces answered by 03.290; the wait to about 05.03; second reads; **cancel-all sent 05.794, answered 05.875**; looks (open orders and positions at 05.875, 06.702, 07.480, 08.102, 08.945, 10.116, gaps of 0.6 and 0.8 s between the last ones); the sell gate's reads 10.447 and 10.641; **3 market sales created 10.838 to 10.979**; `liquidation_result` 11.346 (three working); last fill 16.647 (USFD); **`closeout_result` flat 16.778** (`waitedMs` 5,505, nothing remaining, `readsMore` 0); phase `closeout` 17.554, `not_flat` off. "Close-out done" posted 2:45:17. No retry, no NOT FLAT, no `closeout_waiting_alert`, no `closeout_timer_*`. The loss stop's retry did not run. After the close: 0 positions, 0 open orders, cap 1 (multiplier 1).
- **13 positions held** (all uncapped). Fly's log for the close-out shows no `budget_refused`, `cancel_resent`, `cancel_lookup_*`, `pause_wait_failed` or `liquidation_stood_aside`.

**The moves (reason "close-out"; all 11 accepted, live updates connected; every old take-profit about 20% above its fill and every `stopPrice` equal to that position's last raised or first stop, `stop_raise_ended.lastStop`):**

| Sent | Symbol | Shares | Old take-profit | New limit | Stop | Above stop | Priced from | Accepted | Alpaca held the replace | Stop cancelled (Alpaca; stored) | Time to fill | Pieces | Fallback | Backup sold | Time without a stop |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | :--- | :--- | ---: | :--- | ---: | ---: | :--- | ---: | ---: |
| 00.663 | CBRS | 2 | 145.69 | 124.64 | 123.64 | 100 c | bid 124.65 (0.6 s) | yes, 287 ms | 0.14 s | 02.192 at its fill (yes) | 1,528 | 1 | no | 0 | 0 |
| 00.950 | CHRD | 1 | 157.69 | 130.88 | 130.09 | 79 c | bid 130.89 (8.0 s) | yes, 128 ms | 0.15 | 01.887 at its fill (yes) | 935 | 1 | no | 0 | 0 |
| 01.078 | CHYM | 7 | 41.93 | 34.98 | 34.77 | 21 c | bid 34.99 (0.4 s) | yes, 74 ms | 0.18 | 02.407 first piece (yes) | 1,870 | 2 | no | 0 | 0.54 |
| 01.152 | GTLB | 4 | 62.30 | 53.32 | 52.72 | 60 c | bid 53.33 (1.1 s) | yes, 339 ms | 0.57 | 03.377 at its fill (yes) | 2,224 | 1 | no | 0 | 0 |
| 01.491 | JCI | 1 | 171.98 | 143.52 | 141.89 | 163 c | bid 143.53 (0.3 s) | yes, 181 ms | 0.68 | 03.217 at its fill (yes) | 1,725 | 1 | no | 0 | 0 |
| 01.672 | PAYC | 1 | 297.35 | 249.17 | 248.34 | 83 c | bid 249.18 (2.8 s) | yes, 258 ms | 0.70 | 03.273 at its fill (yes) | 1,600 | 1 | no | 0 | 0 |
| 01.930 | PCVX | 5 | 59.21 | 50.30 | 50.12 | 18 c | bid 50.31 (4.5 s) | yes, 272 ms | 0.83 | 04.376 first piece (yes) | 2,908 | 2 | no | 0 | 0.46 |
| 02.202 | RBRK | 2 | 120.05 | 100.66 | 100.08 | 58 c | bid 100.67 (6.7 s) | yes, 310 ms | 0.88 | 04.074 first piece (yes) | 3,133 | 2 | yes | 0 | 1.26 |
| 02.512 | SR | 2 | 103.70 | 86.09 | 85.56 | 53 c | **trade** 86.10 (4.4 s); bid 72.78 | yes, 277 ms | 0.98 | 05.838 our cancel-all (no) | not filled | 0 | yes | **2** | 9.96 |
| 02.789 | VICR | 1 | 181.14 | 154.51 | 152.94 | 157 c | bid 154.52 (5.4 s) | yes, 238 ms | 0.93 | 04.734 at its fill (yes) | 1,943 | 1 | no | 0 | 0 |
| 03.027 | XYZ | 3 | 96.53 | 80.49 | 80.05 | 44 c | **trade** 80.50 (0.6 s); bid 77.35 | yes, 263 ms | 1.01 | 05.837 our cancel-all (not known) | 4,536 | 1 | yes | 0 | 1.73 |

- **Moves tried 11, accepted 11, refused 0. Filled whole within the wait 8; after it 2** (RBRK's last piece 05.335; **XYZ, priced from the trade, at 07.563, 4.54 s after sending and after our cancel-all**); **not filled 1** (SR, also trade-priced; sold at market 86.08 against the 86.09 limit). **Trade-priced moves ever: 7** (CHTR, DAR and SUI before today, JCI and GTLB at 10:30, SR and XYZ at 2:45): **still none filled within the wait**; XYZ filled after it (whether CHTR or DAR filled after theirs is not checked here). Time to fill 0.94 / 1.91 / 4.54 s. Fallback "yes" 3; **backup sold 2 shares** (SR). Stops cancelled by Alpaca (stored): yes 9 (6 at the move's one-piece fill, 3 at its first piece), no 1 (SR), not known 1 (XYZ: Alpaca's records settle it as our cancel-all at 05.837, its moved limit still working until 07.563). No move at exactly 2 cents. No pair was open (none since 10:18), so the pair move is still untested live.
- **Skips: 2 of 13** (`move_phase_skips`, `moved` 11): **OSCR** "price within 2 cents of the stop" (bid 25.32, its raised stop 25.32); **USFD** "price within 2 cents of the stop" on an IEX bid of 104.80 against a stop of 110.86, with the last trade 112.14 **10.5 s old, just past the 10 s limit** for pricing from the trade. 11 of 13 qualified.
- **The 3 market sales (OSCR 9, SR 2, USFD 2):** Alpaca cancelled their limits only at 08.057 to 08.066, **2.18 to 2.19 s after the cancel-all's answer**, while it cancelled the stops at 05.837 to 05.838; it then **held each sale 2.98 to 2.99 s** before submitting it and filled them in 1.50 to 2.68 s (USFD in two pieces).
- **The 5-second rule, stated plainly.** Counted from the cancel-all's answer (05.875) to the sale created: OSCR 4.96, SR 5.03, **USFD 5.10 s, two just over 5 s on that measure.** Of each, 2.18 to 2.19 s was Alpaca not yet having cancelled the limit (its own `canceled_at`), with the shares not free (inferred: each limit's status in between is not stored, as on Tuesday): Alpaca's, by Michael's ruling of 2026-11-11; and 0.07 to 0.14 s was the sale's own queue (his ruling of 2026-11-18). **The stack's part, limit cancelled at Alpaca to the sale created: 2.78 / 2.85 / 2.91 s, all under 5 s.** So the day does not fail. The same span was 2.35 to 2.91 s on Tuesday at 2:45. Inside it (partly inferred, as Tuesday): the look at 08.102 to 08.344 began 36 to 45 ms after Alpaca cancelled the limits and did not end the wait (Alpaca's list likely still showed them; not stored); the next two looks came after polls of about 0.6 and 0.8 s, so about 2 s of the stack's 2.78 to 2.91 s is those two further polls; the third look ended the wait, then a positions re-read and the gate's two reads (194 and 157 ms). **For Michael to rule on if he reads it otherwise:** two sales were over 5 s from the cancel-all's answer (5.03 and 5.10 s).
- **Time without a stop, all 13:** 0 for 6 (CBRS, CHRD, GTLB, JCI, PAYC, VICR); moved in pieces PCVX 0.46, CHYM 0.54, RBRK 1.26; XYZ 1.73 (its moved limit working); market sales OSCR 9.48, SR 9.96, **USFD 10.81 s** (2.23 s until Alpaca cancelled its limit, 2.91 s the stack, 2.99 s Alpaca's hold, 2.68 s its fill). **Lowest 0, median 0.46, highest 10.81, 34.2 s in all.** The stored `withoutStopMs` agrees for every one. **Positions without a stop for 10 s or more: 1 (USFD); the morning had none.**
- **Requests:** the minute to 2:45:12 shows 113 requests (first tries 36, routine 65, the raise tag 11, clock 7; the next row 7 more first tries), lowest remaining 180. The stored steps explain 35 of the 43 first tries (20 reads besides 3 clock, 11 replaces, 1 cancel-all, 3 sales); the other 8 fit the unstored looks of the 5.5 s wait (inferred). The raise tag's 11 are freshness asks: the last raise was sent at 2:40:36.3, more than 10 s before the due time.

**Against 10:30 today and Tuesday's 2:45 (same bracket, different positions; measured):**

| | 10:30 today | 2:45 today | 2:45 Tuesday |
| :--- | ---: | ---: | ---: |
| Positions; moves; filled whole / part / none | 16; 13; 11 / 0 / 2 | 13; 11; 10 / 0 / 1 | 19; 15; 11 / 3 / 1 |
| Market sales; shares sold by the backup | 5; 5 | 3; 2 | 8; 5 |
| Alpaca's hold on the replaces, lowest / median / highest | 0.005 / 0.028 / 0.100 s | **0.14 / 0.70 / 1.01 s** | 0.39 / 1.74 / 2.19 s |
| Alpaca's cancel of the limits after the cancel-all's answer | at the answer (05.735 to 05.758; answered 05.767) | **2.18 to 2.19 s** | 2.99 to 3.04 s |
| Alpaca's hold on the market sales | 0.004 to 0.029 s | **2.98 to 2.99 s** | 4.94 to 4.98 s |
| Time without a stop, lowest / median / highest; total | 0 / 0.96 / 5.36 s; 28.1 s | 0 / 0.46 / 10.81 s; 34.2 s | 0 / 2.54 / 15.94 s; 127.5 s |
| Due to flat recorded | 11.2 s | 16.8 s | 23.0 s |

Alpaca's slowness at 2:45 (replaces, limit cancels and market sales held together) now shows on 6 of 6 days with a market sale at 2:45; milder today than Tuesday. Its cause is not known.

### 5. Alerts that mentioned Michael

**None all day.** `alerts` had 0 posts; no post in `trading` or `commands` mentions him. None of the brief's fault phrases appeared. Thursday's limits request (3:10:03 PM) carries no mention, as designed.

### 6. Blocked sales and late notices

**None in the afternoon; none all day for blocked sales** (`sale_blocked` 0, so no quantities to give). The day's one `late_notice` (JEM-10, 9:15:28) is in the mid-day review: not a gap of 14 s; its true gap was 0.38 s.

### 7. The daily summary against the account, to the cent (3:05:10 PM, `trading`)

| Summary line | Alpaca (measured) | |
| :--- | :--- | :--- |
| "189 entry orders sent (189 filled); Alpaca refused 4 more" | 189 distinct buy orders filled; 4 stored refusals (JEM-1, JEM-3, JEM-17, JEM-77) | match |
| "203 sells filled" | 203 distinct sell orders; 1,323 shares sold, equal to the 1,323 bought | match |
| "84 won, 117 lost, 2 broke even" | 84 / 117 / 2 (each sell against its symbol's last filled buy) | match |
| Symbol lines: JEM -114.36 (750 / 750), LFST -17.96 (271), SN +7.98 (2), CHRD -7.56 (5), CBRS +7.45 (22), PAYC +5.88 (3), GTLB -4.70 (85), RBRK -4.56 (18) | the fills, to the cent; the 10 others: SIG -4.45, CHYM +3.39, VICR +1.65, SR -1.14, USFD +0.90, JCI -0.88, KNTK +0.83, XYZ +0.28, PCVX +0.09, OSCR -0.01 | match |
| "-127.17 from closed trades; equity 16178.43 to 16051.26 (-127.17)" | sells 42,102.03 less buys 42,229.20 = -127.17; account equity 16,051.26 | match |
| Speed 180 / 323 / 445 ms (189 orders) | stored `accept_ms` (morning 180 / 327 / 445, afternoon 179 / 322 / 434) | consistent |
| Fees 0.88 (SEC 0.87, TAF 0.00 paused, CAT 0.01); running total 53.89 | SEC 0.0000206 times 42,102.03 = 0.8673, up to 0.87; CAT 1,323 shares = 0.0040, up to 0.01; 53.01 plus 0.88 = 53.89 | exact |
| Peak exposure 4232 dollars, 0.26 times equity | stored 4,232.07, ratio 0.261, at 9:01 AM | match |
| "Fresh stops after a partial take-profit: 9 placed (30 shares)" | the morning's 9 exit pairs; `stop_gap` row the same | match (the 5 broken pairs' leftover shares sold at market later are not mentioned, as on Monday and Tuesday) |
| Requests: "lowest budget seen 180 of 200; busiest minute 9 orders; governor 0; rate-limit 0" | since 10:59 only, as the line says: per minute 180 (2:45), busiest 60 s 9; the morning's were 168 and 8 | true of its window |
| "Refused entries: 6136" (holding 3,655, close 972, below one share 793, mid-day pause 631, first minutes 79) | stored counts the same, plus 4 "still working" and 2 "Alpaca refused a moment ago" not listed = 6,136 | match |
| Mid-day cycle "paused 10:30, flat 10:30, resumed 11:13 (by `go`)"; "Restarted at 10:59 AM CT ..."; "Stop flag: off. End of day: flat." | true; the restart note is present, and there was a restart | match |

- **The summary is exact to the cent.** Fly's `summary_listing` at 3:05:09: 87 windows, 87 requests, 380 orders, complete, 0 failed.
- **Fees posted:** Tuesday 2026-12-01's were 0.35 (regulatory) and 0.01 (CAT) = **0.36, exactly its estimate**; 16,178.79 less 0.36 is today's start, 16,178.43. Today's post about 7 PM.

### 8. The shadow loss-stop book

The real check (the 5 s account read) never came near the stop. The shadow book's largest difference all day: **24.86 dollars at 11:16:52**, in the first minutes after the resume (11:15 to 11:21 it stayed 23 to 25 dollars apart): the shadow estimate was *below* the real equity (16,145.54 against 16,170.40) while JEM-46's 13 shares rose about 2 dollars each, and it caught up when that position's raised stop sold at 11:21:24. So it would have fired sooner, not later. Inferred cause: IEX printed few JEM trades then (the trail held raises 3,694 times for "trades too old" in the afternoon). From 11:23:30 to the close at most 6.99 dollars (12:45:42). The morning's largest was 9.06. `dropped` 0 after the restart (the morning's 1 belonged to v45's process). Shadow only, as designed.

### 9. Discord and Healthchecks

- **Since midnight:** `commands` 18 (Michael's 6: `pair on`, `status`, `hold`, `trail on uncapped`, `status`, `go`), `trading` 63, `alerts` 0. **After the 10:30 pause:** `commands` 12, `trading` 39 (36 five-minute lines, the two close-out lines and the summary), `alerts` 0. No mention of Michael in any.
- **Healthchecks:** up, last ping 3:22:08 PM; today's flips: down 10:58:34 and up 10:58:54, around the deploy (the tool paused the check at 10:58:32). The builder's deploy at 3:23 PM came after this read.

### 10. The Fly machine (Prometheus 8:30 AM to 3:15 PM; worker rows)

- **The deploy reset the CPU burst balance:** full (50,000) at 10:55, **5,091 at 11:00**, then refilling about 1,450 every 5 minutes to full at 1:40 PM (measured). **No throttling in any minute**, so the low balance cost nothing today; a deploy that needed a burst soon after would have less (inferred).
- CPU in use, afternoon 0.57 to 2.27 (2:10 PM; Fly's hundredths of a second, about percent of one core); the day's highest 3.55 at 11:00 (start-up). Every 10 minutes from 11:20: 1.38, 1.37, 1.55, 1.28, 1.20, 1.40, 1.62, 1.57, 1.55, 1.57, 1.73, 1.62, 1.67, 1.33, 1.38, 1.82, 1.85, 2.27, 1.47, 1.87, 1.55, 0.93. Steal at most 3.17 (2:10); load at most 0.46 (2:42); memory available at least 313 MB (3:06).
- Worker rows 11:14 to 3:00 (221, no long window): process CPU at most 1.8 percent, machine busy 2.1, steal 3.0 (2:09); **event-loop delay at most 89.1 ms (2:13:42; the morning's at most 24.6)**, nothing stored around it; decision 90th percentile at most 318 ms, slowest decision 434 ms, queue wait at most 254 ms, 0 dropped. Nothing here explains any slow step.

### 11. Anything else that did not behave as designed

Nothing the pass rule scores. For information, none touching money:
- **A record's label, not a fault:** three `trail_stop_cancelled_at_partial_take_profit` rows at 2:45 (CHYM, RBRK, PCVX) carry `ours: true`. Alpaca's records show **Alpaca** cancelled each raised stop 1 ms after its moved take-profit's first piece (02.406 / 02.407, 04.073 / 04.074, 04.375 / 04.376), before our cancel-all (05.794). In the code (`src/worker.ts`) `ours` means only that the report came while a sale of ours owned the selling, "which may have cancelled it"; the brief reads `ours` true as "the stack's own cancel". No alert or message said the stack cancelled them. **So the trail cancelled no stop during the close-out's moves.**
- **`stop_raise_ended.takeProfit`** shows the moved price for the four moved positions that filled in pieces or not at all (CHYM, PCVX, RBRK, SR) but the 20% price for the seven that filled in one piece; the brief says it is the moved price after a move. Logging only.
- **`closeout_result.sold` names 11 symbols, not 13:** RBRK and XYZ were sold by their moved limits after the sale's own reads (05.335 and 07.563); both are flat in Alpaca's records. Logging only.
- **The trail's request cost is mostly asks:** of the 2,515 requests under the `raise` tag, 351 are the 117 raises (3 each), 98 their own lookups, 14 the 7 dropped tries, and **2,052 are freshness asks** of raised stops that Alpaca's order list did not show by their own id (median 10 a minute, at most 24; the tag at most 30 a minute against the trail's 36). 98 of the 117 raises were confirmed only by their own lookup, 2.1 to 7.0 s after sending, though Alpaca had already replaced the stop 32 to 111 ms after the send; inferred: Alpaca's live updates did not report those replaces. Within the trail's limits and outside the safety budget; Alpaca's remaining never went below 186 in a minute with raises outside the close-out.
- The deploy's reset of the CPU burst balance (section 10).
- **Fills far above the price seen (IEX):** 18 of the day's 189 entries filled more than 1% above the signal price, the most JEM-64 (signal 23.82, filled 24.90 at 12:41, 4.5% above): its stop, 1% below the signal at 23.58, sat 5.3% below its fill, and it lost 15.70, the afternoon's largest. The stop was where the design puts it (from the price seen); the IEX feed's print was behind the market. The same feed caused Alpaca's three JEM refusals the other way. A paper-feed observation, not a fault.
- Still untested live: the pair move, v45's late-list case (`pairPart` 0 of 7 all day), the undecided-limits mentions.

### 12. Recommended fixes, a proposal only (no code)

- **No fix proposed.** The stack did its part; the stack is frozen except for bug fixes, and nothing today is a bug that touches money.
- **Logging and review wording only (no Alpaca requests, no group 1 review), for Michael's backlog if he wants them:** (a) name what `ours` in `trail_stop_cancelled_at_partial_take_profit` means ("came while a sale of ours owned the selling"), or set it from Alpaca's own cancel time, so a review does not read Alpaca's cancel as ours; (b) say in the brief that `stop_raise_ended.takeProfit` can still show the 20% price after a move that filled in one piece; (c) say in the brief that `closeout_result.sold` leaves out positions sold by a moved limit after the sale's reads.
- **A question for later, not now:** whether the trail's freshness asks (about 10 a minute with 14 to 17 tracked positions) are worth reducing in the strategy phase. They cost Alpaca's shared requests only and left at least 186 remaining today.
- **Thursday 2026-12-03's limits (Michael's decision):** posted at 3:10:03 PM, all four waiting (suggested 250 / 500 / 100 / cap 1, mode normal); with any undecided at the 8:30 AM open there is no trading. Today's bracket, `pair on` and `trail on uncapped` end with the day: Thursday runs the default 0.4 and 0.25 percent bracket with no pairs and no trail unless he sends them again (`trail on uncapped` needs a bracket set). Today cost -127.17 on 189 entries (about -0.67 each; the afternoon -1.27 each, with JEM 33 entries -101.18); the low was 26 percent of the loss stop. Lowering a limit is a tightening he can make; raising the loss stop or a ceiling is a hard stop, his alone.

---

### The trailing stop, uncapped: how it behaved (Michael's 2026-11-30 list; measured)

**In short: 117 raises sent, 117 in force, 0 refused, 0 unclear, 0 reverted, 0 late; 0 gaps between an old stop and its raised one; nothing waited on a raise; no raise during the close-out; every raised stop that triggered sold.**

- **Tracked positions:** 77 uncapped entries; 72 `stop_raise_ended` rows. The 5 without a row (JEM-48, -51, -53, -56, -65) were each sold by their first stop 4.0 to 10.2 s after their entry's last piece (Alpaca's records: 4.03, 10.18, 6.45, 4.14, 7.22 s), so within about one order-sync gap of 10 s; that the sync never saw them is inferred from those times. `rebuilt` 0, `updatesDropped` 0, `closedWhileDown` 0 (no restart while trailing).
- **Raises:** first 11:18:23.975 (GTLB-18), last 2:40:36.287 (GTLB-21). 36 positions raised at least once, 41 never. Raises per raised position: 1 raise 9 positions, 2 raises 10, 3 raises 5, 4 raises 4, 5 raises 2, 6 raises 1 (RBRK-8), 7 raises 2 (OSCR-4, PCVX-7), 8 raises 2 (CBRS-11, GTLB-21), 11 raises 1 (SIG-8, stop 101.16 to 106.39). Rows by `settledBy`: own lookup 98 (`msToSettle` 2.07 / 3.95 / 7.05 s), order list 15 (0.21 / 1.41 / 6.96 s), live update 4 (0.80 / 1.40 / 4.51 s). Alpaca's answer 65 / 68 / 143 ms after the send; the old stop's `replaced_at` 32 / 35 / 111 ms after it (two clocks).
- **Checks on every row (117 of 117):** `newStop` above `oldStop`; strictly below `latest` less 1%; at least the larger of 10 cents and 0.5% of the price under `takeProfit`; both trades at most 10 s old; `remaining` at least 100 (lowest 190); each new order names the old one and the old one reads `replaced`; `clientIdKept` true. **At most 4 raises in any 60 s (from 12:17:05.6) and 2 in any 5 s.** No raise from 10 s before the 2:45 due time to the end of the close-out.
- **Dropped before any replace:** 7 `stop_raise_dropped` rows, all "the price or the position changed meanwhile", 2 requests each, then a 10 s wait (RBRK-8, KNTK-3, VICR-8, PCVX-7 twice, LFST-6, CBRS-11). **Held back with nothing asked** (`stopRaises.heldBack`, afternoon): "trades too old" 3,694, "another raise in flight" 128, "dropped: ..." 7, "waiting after a dropped try" 3; **"protection work on another position" 0**, so no raise was ever held for a stuck or unprotected position (none existed).
- **Waits because of a raise (`stop_raise_wait`): 0. `stop_raise_cancel_after_settle`: 0. `stop_unanswered_wait`, `stop_raise_checked`, `stop_raise_lookup_failed`, `stop_raise_failed`, `hidden_stop_sale`, `told_later_dropped`, `fresh_stop_price`: 0.** `hidden_stop_end_seen`: 9, all at 2:45 for the raised stops cancelled in the close-out (`ownSaleRunning` true).
- **The asks against the brief's bound:** at most 24 asks in a minute (2:23 PM), about 8 hidden raised stops at 3 asks a minute each (inferred); the brief's simulator has raises stop entirely from 11 hidden positions. `heldBack` never shows "room for the asks of hidden stops", so no raise waited for the asks today.
- **Requests (Michael's rule on Alpaca's shared limit):** the `raise` tag sent 2,515 in the afternoon (detail in section 11), at most 30 in a minute (2:25 PM, Alpaca's remaining 188 that minute). No safety try waited in any minute with raises (every budgeted counter 0 all afternoon). No minute with raises went below 186 remaining outside the close-out (180 in it, where the 11 were asks).
- **Time without a stop because of a raise: none.** For all 117, Alpaca's `replaced_at` of the old stop equals the new stop's `created_at` exactly. `withoutStopMs`: 0 in 33 rows; null in 33, each a stop that sold the whole position in more than one piece (no gap: the stop was working until its last piece); 541, 462 and 1,261 ms for the three moves that filled in pieces and 9,477 to 10,809 ms for the three market sales at 2:45, each matching Alpaca's records.
- **How each position exited:** in the table of section 3 (37 first stop, 27 raised stop, 10 moved take-profit, 3 market sale). No exit pair was raised (every `stop_raise` has `kind` "bracket"); no partial take-profit, so no remainder protection to check against a raised price.
- **Close-out moves from 20% away:** 11, in section 4's table; every `stopPrice` was the raised stop (or the first stop for CHRD, JCI and SR, never raised).
- **Nothing sold, re-protected or alerted about because a stop was replaced:** no `unprotected_position`, `bare_remainder`, `fresh_stop`, `exit_pair_broken`, `late_notice` or missing-exit sale in the afternoon.

**Per position (77; "Raises" is sent / in force; "Raised to" the last stop in force; profit or loss from Alpaca's fills; times Central, 12-hour, all AM 11 or later and PM from 12):**

| Entry | Shares | Fill | First stop | Raised to | Raises | Exit | At | Price | P and L |
| :--- | ---: | ---: | ---: | ---: | :--- | :--- | :--- | ---: | ---: |
| USFD-2 | 2 | 112.10 | 110.86 | - | 0 / 0 | market sale (2:45) | 2:45:16 | 112.10 | 0.00 |
| VICR-8 | 1 | 151.20 | 149.40 | 150.91 | 2 / 2 | raised stop | 12:31:14 | 150.78 | -0.42 |
| RBRK-8 | 2 | 98.70 | 97.66 | 100.02 | 6 / 6 | raised stop | 1:08:54 | 100.01 | +2.62 |
| JCI-2 | 1 | 143.36 | 141.89 | - | 0 / 0 | moved take-profit (2:45) | 2:45:03 | 143.56 | +0.20 |
| CHRD-4 | 1 | 133.03 | 131.44 | - | 0 / 0 | first stop | 1:55:53 | 131.38 | -1.65 |
| CBRS-10 | 2 | 120.78 | 119.56 | 121.45 | 4 / 4 | raised stop | 12:14:18 | 121.04 | +0.52 |
| JEM-46 | 13 | 18.70 | 18.37 | 21.01 | 2 / 2 | raised stop | 11:21:24 | 20.83 | +27.69 |
| PAYC-3 | 1 | 248.01 | 245.31 | 248.34 | 3 / 3 | moved take-profit (2:45) | 2:45:03 | 249.19 | +1.18 |
| SIG-6 | 2 | 104.86 | 103.00 | - | 0 / 0 | first stop | 12:32:27 | 102.69 | -4.34 |
| GTLB-18 | 4 | 51.35 | 50.81 | 51.44 | 3 / 3 | raised stop | 11:47:09 | 51.44 | +0.36 |
| OSCR-4 | 10 | 24.95 | 24.68 | 25.31 | 7 / 7 | raised stop | 1:30:26 | 25.27 | +3.22 |
| XYZ-4 | 3 | 81.17 | 80.33 | - | 0 / 0 | first stop | 1:05:41 | 80.37 | -2.40 |
| CHYM-3 | 7 | 34.95 | 34.59 | 34.77 | 1 / 1 | moved take-profit (2:45) | 2:45:02 | 35.00 | +0.34 |
| SR-2 | 2 | 86.43 | 85.56 | - | 0 / 0 | market sale (2:45) | 2:45:15 | 86.08 | -0.70 |
| PCVX-6 | 5 | 49.04 | 48.52 | 49.30 | 4 / 4 | raised stop | 11:48:28 | 49.13 | +0.45 |
| KNTK-2 | 4 | 60.20 | 59.52 | 60.17 | 2 / 2 | raised stop | 11:56:30 | 60.13 | -0.29 |
| JEM-47 | 11 | 21.70 | 21.24 | 22.76 | 2 / 2 | raised stop | 11:22:27 | 22.79 | +11.95 |
| JEM-48 | 11 | 22.68 | 22.45 | - | 0 / 0 | first stop (no row) | 11:22:51 | 22.23 | -4.99 |
| JEM-49 | 11 | 22.49 | 22.18 | - | 0 / 0 | first stop | 11:23:43 | 22.15 | -3.74 |
| LFST-2 | 17 | 14.10 | 13.95 | - | 0 / 0 | first stop | 11:35:11 | 13.94 | -2.72 |
| JEM-50 | 11 | 22.40 | 21.98 | - | 0 / 0 | first stop | 11:25:50 | 21.82 | -6.41 |
| JEM-51 | 10 | 22.81 | 22.54 | - | 0 / 0 | first stop (no row) | 11:28:07 | 22.45 | -3.64 |
| JEM-52 | 11 | 22.74 | 22.16 | 22.99 | 1 / 1 | raised stop | 11:32:06 | 22.65 | -0.99 |
| JEM-53 | 10 | 23.50 | 23.27 | - | 0 / 0 | first stop (no row) | 11:32:41 | 23.03 | -4.70 |
| JEM-54 | 10 | 24.49 | 23.99 | 25.06 | 2 / 2 | raised stop | 11:33:26 | 24.27 | -2.20 |
| JEM-55 | 9 | 25.39 | 25.11 | - | 0 / 0 | first stop | 11:34:01 | 25.02 | -3.33 |
| LFST-3 | 17 | 14.01 | 13.82 | 13.98 | 2 / 2 | raised stop | 1:15:40 | 13.99 | -0.41 |
| JEM-56 | 10 | 23.50 | 23.23 | - | 0 / 0 | first stop (no row) | 11:38:50 | 23.12 | -3.80 |
| JEM-57 | 10 | 23.58 | 23.29 | - | 0 / 0 | first stop | 11:39:57 | 23.10 | -4.80 |
| JEM-58 | 10 | 23.66 | 23.25 | - | 0 / 0 | first stop | 11:45:34 | 23.11 | -5.50 |
| GTLB-19 | 4 | 51.64 | 51.10 | 51.96 | 5 / 5 | raised stop | 12:38:33 | 51.88 | +0.96 |
| PCVX-7 | 5 | 49.37 | 48.85 | 50.12 | 7 / 7 | moved take-profit (2:45) | 2:45:04 | 50.31 | +4.70 |
| JEM-59 | 10 | 23.79 | 23.44 | 24.10 | 3 / 3 | raised stop | 11:58:00 | 23.96 | +1.74 |
| KNTK-3 | 4 | 60.25 | 59.58 | 60.12 | 2 / 2 | raised stop | 2:38:50 | 60.21 | -0.16 |
| JEM-60 | 10 | 24.15 | 23.70 | - | 0 / 0 | first stop | 12:05:23 | 23.40 | -7.50 |
| CBRS-11 | 2 | 121.43 | 120.20 | 123.64 | 8 / 8 | moved take-profit (2:45) | 2:45:02 | 124.86 | +6.86 |
| JEM-61 | 10 | 23.40 | 23.08 | - | 0 / 0 | first stop | 12:16:43 | 23.00 | -4.00 |
| JEM-62 | 10 | 23.53 | 23.20 | - | 0 / 0 | first stop | 12:21:39 | 23.03 | -5.00 |
| SIG-7 | 2 | 103.20 | 102.04 | - | 0 / 0 | first stop | 12:54:55 | 101.84 | -2.72 |
| JEM-63 | 10 | 23.00 | 22.53 | - | 0 / 0 | first stop | 12:36:26 | 22.40 | -6.00 |
| GTLB-20 | 4 | 52.00 | 51.47 | 52.04 | 3 / 3 | raised stop | 1:10:49 | 52.00 | 0.00 |
| VICR-9 | 1 | 151.50 | 149.57 | - | 0 / 0 | first stop | 1:23:26 | 149.51 | -1.99 |
| JEM-64 | 10 | 24.90 | 23.58 | - | 0 / 0 | first stop | 12:52:55 | 23.33 | -15.70 |
| JEM-65 | 10 | 24.00 | 23.50 | - | 0 / 0 | first stop (no row) | 12:56:39 | 23.14 | -8.60 |
| SIG-8 | 2 | 102.36 | 101.16 | 106.39 | 11 / 11 | raised stop | 2:08:47 | 106.24 | +7.76 |
| JEM-66 | 10 | 24.36 | 24.01 | - | 0 / 0 | first stop | 1:02:25 | 24.00 | -3.64 |
| JEM-67 | 10 | 23.99 | 23.65 | - | 0 / 0 | first stop | 1:04:32 | 23.50 | -4.90 |
| XYZ-5 | 3 | 80.46 | 79.64 | 80.05 | 1 / 1 | moved take-profit (2:45) | 2:45:07 | 80.51 | +0.16 |
| JEM-68 | 10 | 23.95 | 23.65 | - | 0 / 0 | first stop | 1:08:54 | 23.32 | -6.35 |
| RBRK-9 | 2 | 100.08 | 99.04 | 100.08 | 2 / 2 | moved take-profit (2:45) | 2:45:05 | 100.81 | +1.46 |
| GTLB-21 | 4 | 51.95 | 51.40 | 52.72 | 8 / 8 | moved take-profit (2:45) | 2:45:03 | 53.33 | +5.54 |
| JEM-69 | 10 | 23.90 | 23.54 | 23.79 | 1 / 1 | raised stop | 1:19:03 | 23.71 | -1.90 |
| LFST-4 | 17 | 13.99 | 13.85 | - | 0 / 0 | first stop | 1:18:34 | 13.81 | -3.14 |
| LFST-5 | 18 | 13.83 | 13.69 | - | 0 / 0 | first stop | 1:19:39 | 13.68 | -2.70 |
| LFST-6 | 18 | 13.50 | 13.36 | 13.61 | 5 / 5 | raised stop | 1:27:46 | 13.59 | +1.62 |
| JEM-70 | 10 | 24.70 | 24.28 | - | 0 / 0 | first stop | 1:22:18 | 24.21 | -4.90 |
| JEM-71 | 10 | 25.00 | 24.67 | - | 0 / 0 | first stop | 1:24:18 | 24.50 | -5.00 |
| VICR-10 | 1 | 150.49 | 148.50 | 151.32 | 1 / 1 | raised stop | 1:41:46 | 150.86 | +0.37 |
| LFST-7 | 18 | 13.55 | 13.41 | 13.53 | 2 / 2 | raised stop | 1:37:57 | 13.53 | -0.36 |
| OSCR-5 | 9 | 25.29 | 25.03 | 25.32 | 3 / 3 | market sale (2:45) | 2:45:15 | 25.31 | +0.18 |
| LFST-8 | 18 | 13.54 | 13.40 | - | 0 / 0 | first stop | 1:43:41 | 13.29 | -4.50 |
| JEM-72 | 10 | 24.36 | 24.01 | 24.36 | 1 / 1 | raised stop | 1:40:31 | 24.05 | -3.10 |
| JEM-73 | 10 | 25.11 | 24.75 | - | 0 / 0 | first stop | 1:43:58 | 24.75 | -3.60 |
| LFST-9 | 18 | 13.30 | 13.16 | - | 0 / 0 | first stop | 1:46:39 | 13.15 | -2.70 |
| JEM-74 | 9 | 25.50 | 24.97 | 25.40 | 1 / 1 | raised stop | 1:44:44 | 25.35 | -1.35 |
| JEM-75 | 9 | 25.33 | 25.07 | - | 0 / 0 | first stop | 1:46:25 | 25.10 | -2.07 |
| VICR-11 | 1 | 151.14 | 149.44 | 152.94 | 4 / 4 | moved take-profit (2:45) | 2:45:04 | 154.53 | +3.39 |
| LFST-10 | 18 | 13.18 | 13.04 | 13.11 | 1 / 1 | raised stop | 1:49:33 | 13.12 | -1.08 |
| JEM-76 | 9 | 25.10 | 24.81 | - | 0 / 0 | first stop | 1:49:05 | 24.70 | -3.60 |
| LFST-11 | 19 | 13.12 | 12.99 | - | 0 / 0 | first stop | 1:50:13 | 12.98 | -2.67 |
| LFST-12 | 19 | 12.93 | 12.76 | 12.91 | 2 / 2 | raised stop | 1:52:29 | 12.89 | -0.74 |
| LFST-13 | 19 | 12.92 | 12.79 | 12.88 | 1 / 1 | raised stop | 1:53:51 | 12.88 | -0.76 |
| LFST-14 | 19 | 12.87 | 12.72 | 12.96 | 4 / 4 | raised stop | 1:57:00 | 12.96 | +1.71 |
| JEM-78 | 9 | 26.29 | 25.90 | - | 0 / 0 | first stop | 1:56:14 | 25.80 | -4.41 |
| JEM-79 | 9 | 26.36 | 25.92 | - | 0 / 0 | first stop | 1:58:22 | 25.60 | -6.84 |
| LFST-15 | 19 | 12.90 | 12.77 | - | 0 / 0 | first stop | 2:02:41 | 12.75 | -2.91 |
| CHRD-5 | 1 | 131.46 | 130.09 | - | 0 / 0 | moved take-profit (2:45) | 2:45:01 | 130.90 | -0.56 |
| **Totals** | | | | | **117 / 117** (0 refused, 0 unclear, 0 reverted) | 37 first stop, 27 raised stop, 10 moved, 3 market | | | **-97.50** |

(OSCR-5 at 2:45: its raised stop 25.32 was also the bid, so its move was skipped and it was sold at market at 25.31.)

### Extra item 1: Live K1 cases (Michael's answer 5 of 2026-12-01)

**Named first: none.** No raised stop was dropped, refused, rejected, expired or left `held` after its take-profit's cancel. All 27 raised stops that triggered sold their whole position.

Judged by K1's written criteria (the C2 log, "The trial tool's pass criteria, written before the run"), from Alpaca's records. Times Central, 12-hour (11:xx AM, then PM). Columns: "Last raise" is the old stop's `replaced_at` (equal to the new stop's `created_at` in every case); "TP cancel" is Alpaca's `canceled_at` of the take-profit; "Trigger" the raised stop's `submitted_at`; "Sold" its `filled_at`; slip is the fill against the stop, in cents.

| Entry | Shares | Raises | Stop first / last | Last raise | TP cancel | Trigger | Sold (pieces) | Fill / stop (slip) | TP cancel to sale | Judgement |
| :--- | ---: | ---: | :--- | :--- | :--- | :--- | :--- | :--- | ---: | :--- |
| JEM-46 | 13 | 2 | 18.37 / 21.01 | 11:21:22.971 | 23.901 | 23.906 | 24.235 (1) | 20.83 / 21.01 (-18) | 0.33 s | not settled (no reads) |
| JEM-47 | 11 | 2 | 21.24 / 22.76 | 11:22:24.927 | 26.624 | 26.629 | 27.905 (2) | 22.79 / 22.76 (+3) | 1.28 | not settled (no reads) |
| PCVX-6 | 5 | 4 | 48.52 / 49.30 | 11:26:05.893 | 11:48:27.292 | 27.315 | 28.205 (1) | 49.13 / 49.30 (-17) | 0.91 | not settled (no reads) |
| GTLB-18 | 4 | 3 | 50.81 / 51.44 | 11:31:15.403 | 11:47:07.944 | 07.964 | 09.516 (3) | 51.44 / 51.44 (0) | 1.57 | not settled (no reads) |
| JEM-52 | 11 | 1 | 22.16 / 22.99 | 11:31:46.339 | 11:32:05.317 | 05.331 | 06.952 (2) | 22.65 / 22.99 (-34) | 1.64 | not settled (one raise) |
| JEM-54 | 10 | 2 | 23.99 / 25.06 | 11:33:24.321 | 25.042 | 25.047 | 26.575 (3) | 24.27 / 25.06 (-79) | 1.53 | not settled (no reads) |
| KNTK-2 | 4 | 2 | 59.52 / 60.17 | 11:38:29.873 | 11:56:28.886 | 28.905 | 30.760 (2) | 60.13 / 60.17 (-4) | 1.87 | not settled (no reads) |
| CBRS-10 | 2 | 4 | 119.56 / 121.45 | 11:51:54.140 | 12:14:17.166 | 17.172 | 18.641 (2) | 121.04 / 121.45 (-41) | 1.48 | not settled (no reads) |
| JEM-59 | 10 | 3 | 23.44 / 24.10 | 11:57:50.046 | 11:57:58.487 | 58.492 | 11:58:00.083 (3) | 23.96 / 24.10 (-14) | 1.60 | not settled (no reads) |
| GTLB-19 | 4 | 5 | 51.10 / 51.96 | 12:18:35.246 | 12:38:32.718 | 32.723 | 33.467 (1) | 51.88 / 51.96 (-8) | 0.75 | not settled (no reads) |
| VICR-8 | 1 | 2 | 149.40 / 150.91 | 12:22:38.826 | 12:31:13.498 | 13.506 | 14.304 (1) | 150.78 / 150.91 (-13) | 0.81 | not settled (no reads) |
| KNTK-3 | 4 | 2 | 59.58 / 60.12 | 12:38:44.681 | 2:38:48.211 | 48.218 | 50.243 (3) | 60.21 / 60.12 (+9) | 2.03 | not settled (no reads) |
| LFST-3 | 17 | 2 | 13.82 / 13.98 | 12:39:41.214 | 1:15:38.340 | 38.377 | 40.425 (3) | 13.99 / 13.98 (+1) | 2.09 | not settled (no reads) |
| RBRK-8 | 2 | 6 | 97.66 / 100.02 | 12:44:12.857 | 1:08:53.801 | 53.806 | 54.000 (1) | 100.01 / 100.02 (-1) | 0.20 | not settled (no reads) |
| GTLB-20 | 4 | 3 | 51.47 / 52.04 | 12:50:25.623 | 1:10:48.382 | 48.388 | 49.790 (2) | 52.00 / 52.04 (-4) | 1.41 | not settled (no reads) |
| OSCR-4 | 10 | 7 | 24.68 / 25.31 | 1:12:08.403 | 1:30:25.976 | 25.984 | 26.770 (1) | 25.27 / 25.31 (-4) | 0.79 | not settled (no reads) |
| JEM-69 | 10 | 1 | 23.54 / 23.79 | 1:18:57.759 | 1:19:02.180 | 02.197 | 03.117 (1) | 23.71 / 23.79 (-8) | 0.94 | not settled (one raise) |
| LFST-6 | 18 | 5 | 13.36 / 13.61 | 1:24:11.715 | 1:27:45.449 | 45.459 | 46.705 (2) | 13.59 / 13.61 (-2) | 1.26 | not settled (no reads) |
| LFST-7 | 18 | 2 | 13.41 / 13.53 | 1:30:51.166 | 1:37:56.119 | 56.124 | 57.293 (2) | 13.53 / 13.53 (0) | 1.17 | not settled (no reads) |
| VICR-10 | 1 | 1 | 148.50 / 151.32 | 1:36:49.495 | 1:41:45.760 | 45.766 | 46.340 (1) | 150.86 / 151.32 (-46) | 0.58 | not settled (one raise) |
| JEM-72 | 10 | 1 | 24.01 / 24.36 | 1:40:10.388 | 1:40:29.283 | 29.287 | 31.729 (4) | 24.05 / 24.36 (-31) | 2.45 | not settled (one raise) |
| JEM-74 | 9 | 1 | 24.97 / 25.40 | 1:44:23.936 | 1:44:43.303 | 43.321 | 44.826 (2) | 25.35 / 25.40 (-5) | 1.52 | not settled (one raise) |
| LFST-10 | 18 | 1 | 13.04 / 13.11 | 1:48:02.790 | 1:49:33.334 | 33.339 | 33.678 (1) | 13.12 / 13.11 (+1) | 0.34 | not settled (one raise) |
| LFST-12 | 19 | 2 | 12.76 / 12.91 | 1:51:13.589 | 1:52:28.275 | 28.280 | 29.871 (2) | 12.89 / 12.91 (-2) | 1.60 | not settled (no reads) |
| LFST-13 | 19 | 1 | 12.79 / 12.88 | 1:53:12.058 | 1:53:50.253 | 50.257 | 51.242 (2) | 12.88 / 12.88 (0) | 0.99 | not settled (one raise) |
| LFST-14 | 19 | 4 | 12.72 / 12.96 | 1:55:20.516 | 1:56:57.974 | 57.980 | 1:57:00.147 (3) | 12.96 / 12.96 (0) | 2.17 | not settled (no reads) |
| SIG-8 | 2 | 11 | 101.16 / 106.39 | 2:03:23.526 | 2:08:46.603 | 46.608 | 47.651 (2) | 106.24 / 106.39 (-15) | 1.05 | not settled (no reads) |

- **What passes, on every one of the 27, from Alpaca's records:** each raise named the old order and the old order reads `replaced`; the raised stop that sold is the last raise's order; no accepted raise ended rejected or expired; the raised stop sold the whole position; **the take-profit was cancelled by Alpaca not early** (0.72 s at the least after the last raise took effect; the rule fails it only if more than 10 ms before) and **within 5 s of the sale** (0.20 / 1.28 / 2.45 s); Alpaca stamped the trigger 4 to 37 ms after that cancel (median 6 ms); no order or share was left (every leg ended; the account flat at the close); no clean-up sale.
- **What is missing, so not one is PASS:** K1's reads by the tool, above all "no read showing the stop still `held` more than 1 s after that cancel" and "the take-profit still live in the reads after the first raise". A live raised stop has no such reads. Alpaca's `submitted_at` 4 to 37 ms after the cancel speaks to the first, but the rule is written for the tool's reads, so it is not counted. **7 also had only one raise** (K1 needs a second accepted raise): "not settled (one raise)".
- **Slippage of the raised stops' fills against their stop:** -79 to +9 cents, median -4 (JEM-54 -79 cents, JEM moving fast).
- **Running tally (first live day): 27 cases: PASS 0, FAIL 0, not settled 27** (20 with every part Alpaca's records can show passing, 7 with one raise only). Nothing dropped, refused or left held.

### Extra item 2: K7 watch (Michael, 2026-12-02, 11:20 AM)

**By Alpaca's times: no cancel landed while a raise was still in progress.** For every one of the 117 raises, Alpaca replaced the old stop 32 to 111 ms after the worker sent the replace (the old stop's `replaced_at`, equal to the new stop's `created_at`), and **no take-profit or stop of the same bracket was cancelled, filled or expired between the send and that `replaced_at`**. The nearest came 0.72 s after a replace (JEM-54, in the table below; both times Alpaca's own).

**How checked:** for each `stop_raise` row, its window was taken two ways: Alpaca's (the worker's `sentAt` to the old stop's `replaced_at`) and the stack's (`sentAt` to `sentAt` plus `msToSettle`, and the answer's time), widened by 1 s each side for the two clocks; every other order of the same bracket (Alpaca's `group_id`) was checked for a `canceled_at`, `filled_at` or `expired_at` inside it, and the new stop for its own `canceled_at`.

**In the stack's wider window, 4 cases, listed for Michael's judgement.** In each, the just-raised stop triggered and Alpaca cancelled the take-profit (its own one-cancels-the-other), after the raise had already taken effect at Alpaca but before the stack had confirmed the raise; that same live update settled the raise ("live update", about 50 ms later), and the raised stop sold the whole position:

| Entry | Raise sent | Alpaca replaced the old stop | Take-profit cancelled (Alpaca) | After the replace | Stack settled the raise |
| :--- | :--- | :--- | :--- | ---: | :--- |
| JEM-46 | 11:21:22.938 | 22.971 | 23.901 | 0.93 s | 23.951 |
| JEM-47 | 11:22:24.893 | 24.927 | 26.624 | 1.70 s | 26.674 |
| JEM-54 | 11:33:24.286 | 24.321 | 25.042 | 0.72 s | 25.089 |
| JEM-69 | 1:18:57.726 | 57.759 | 19:02.180 | 4.42 s | 19:02.239 |

None of these is a cancel racing a replace at Alpaca (K7's trial case: a cancel sent while a raise is on its way). No cancel of ours came near a raise all day: no sale ran on an uncapped position before 2:45, `stop_raise_wait` is 0, and the close-out's cancel-all (2:45:05.794) came 5 min 29 s after the last raise (2:40:36.3, settled by its own lookup a few seconds later). Whether these four count is Michael's call; on Alpaca's times, live data shows no K7 case today.

### Extra item 3: Long fills (Michael, 2026-12-02, 12:15 PM item 3 and 12:35 PM)

Method of `builds/c2-proposal-2026-12-02-slow-fill-stop.md` and its addendum: first piece to last from Alpaca's FILL activities, every entry of the day.

- **Entries whose fills spanned more than 10 s: 0 of 189** (morning 0 of 112, afternoon 0 of 77). Longest: GTLB-1 4.54 s (8:35, 2 pieces), then LFST-12 4.11 s (1:50 PM, 7 pieces, the afternoon's longest), CBRS-1 3.18 s. So there is nothing to read from IEX trades: **today's evidence: strong against 0, strong for 0, weak 0, none 0.**
- **Filled in pieces:** morning 64 of 97 entries of more than 1 share, afternoon 42 of 69 (afternoon median span 1.02 s).
- **Alpaca's slowest wait from sending to the first piece, entries sent 8:35:00 to 8:39:59 (the proposal's window; 19 that filled): 10.86 s (CHYM-1, sent 8:35:28.1),** then JCI-1 10.43 and CHRD-1 8.51 s; median 1.10 s; the addendum gave 10.9 s for this morning, so measured again it agrees. Under the 19 s of every day without long fills: the split holds as the addendum states it (long fills on 7 of the 11 days with entries at the open, slowest waits 27 to 102 s; none on the other 4, at most 19 s, today one of those 4). The afternoon's waits: 0.14 / 0.72 / 1.29 s.
- **Running tallies:** the reviews' count of "can a stop trigger while its entry is still filling" stays **strong against 1, strong for 0, weak 0, none 9** (Tuesday's whole day; this morning and afternoon add nothing). The proposal's backfill, kept apart from it: **59 long fills in 12 normal days, all from entries sent 8:35 to 8:40**; its 12 days already include this morning, so the only new day-part is this afternoon, which adds 0.
- The first-entry setting (no entries before 8:40) was **not live today**; Fly's log shows it starting at 3:23:54 PM (`firstEntryMinutesAfterOpen` 10), so Thursday is its first day. Per Michael's 12:35 PM note, the long fills look like the paper fill engine at the open, and the cutoff is a paper finding to revisit with live data.

### Not measured

The pair move and v45's late-list case (no case today); the undecided-limits mentions; today's posted fees (about 7 PM); the looks of the close-out's wait (not stored); the cause of Alpaca's slowness at 2:45; why Alpaca's live updates did not settle most raises (inferred, not read from the stream); the difference between the two clocks; Fly's log before 2:44:36 PM.

### For Michael

- **Thursday's limits are waiting** (posted 3:10 PM). With them undecided at the 8:30 AM open there is no trading. Today's bracket, `pair on` and `trail on uncapped` end with the day; send them again for Thursday if wanted (the trail needs a bracket).
- Nothing else needs action: both close-outs flat, the summary exact to the cent, no alert, the account 16,051.26 with no position or order.
- The trail's first afternoon: 117 raises, every one in force, no gap, nothing waited on a raise, 27 raised stops sold cleanly (K1: 0 fail, 27 not settled for want of the trial's reads). K7: none by Alpaca's times; four borderline cases in the stack's wider window are listed for your call. Long fills: none today.

Research input for a human decision, never an instruction to act. Paper only.

- **How it was run (builder's note):** by one read-only agent of this session from `builds/daily-review-brief.md` on main (with Michael's three extra items: live K1 cases, the K7 watch of 11:20 AM, and the long-fill count of 12:15 and 12:35 PM), records read 3:10 to 3:26 PM CT, written to the session's scratch folder and committed here by the builder after a check for dashes, account numbers and key values (none found). It ran alongside first-entry round 5 and the v47 deploy (3:23 PM), which it did not judge.

## Michael's end-of-day decisions and handoff request (2026-12-02, about 4:00 PM CT), saved verbatim

Michael (2026-12-02, about 4:00 PM CT). Save verbatim in the C2 log.

END-OF-DAY DECISIONS
1. The four JEM cases (46, 47, 54, 69): I agree they are not K7. No K7 rerun.
2. The 5-second findings at 2:45 (SR 5.03 s, USFD 5.10 s): a pass under my rulings of 2026-11-11 and 2026-11-18.
3. No limit changes or load windows to provoke K1 or K7.
4. I sent approve and "bracket stop 1% take 2%" for Thursday; pair on and trail on uncapped go in the morning.

HANDOFF (I will restart this session next)
5. Bring PROJECT_STATE.md and the C2 log fully up to date (v47 live, today's results, everything parked), archive the C2 log per the standing rule with the byte-for-byte check, and write down every wait the new session must set (Thursday's mid-day review after the 10:30 close-out, Thursday's end-of-day review after the 3:05 PM summary). Stop every background process and wait you started and list them. Commit and push. Reply "safe to restart" with the commit hash.

## The C2 log split a third time (2026-12-02, 4:15 PM CT; Michael's standing archiving rule, at his restart request of 4:00 PM)

Everything before "Wednesday 2026-12-02 mid-day session review (v45, normal day; exit pairs on; bracket stop 1%, take-profit 2%)" (the split 2 header with its 19 copies, then the entries from "Handoff before Michael's restart (Tuesday 2026-12-01, about 11:20 AM CT)" through the trail's round 19) moved to `builds/build-c2-log-archive-3.md`, with an index of its headings. Kept in this log under the rule: its new header carries, copied verbatim, the 19 sections the split 2 header carried (still headed "(copy from archive 2)") and the 11 saved-verbatim decisions of Michael's from the archived part (headed "(copy from archive 3)"); no open work was left in the archived part. Proof (the builder's script `split3.mjs` in this session's scratch folder; archive 3's body plus this log's body against the log at `b241700`): "old 355504 d85502f001ec6ccbc906129f3ca9006a620c985a87a072bf4aa2173b359477b3", "joined 355504 d85502f001ec6ccbc906129f3ca9006a620c985a87a072bf4aa2173b359477b3", "EQUAL byte for byte". Lines after the split: this log 1,292, archive 3 1,470. CLAUDE.md's pointer now names all four files. (The two review briefs' opening note still says the log is two files; a brief change goes through review, so it is left for the next brief change: read "the C2 log" there as all four files.)

## Handoff before Michael's restart (Wednesday 2026-12-02, 4:15 PM CT)

**Live:** Fly release **v47** (`7f645ec`, merged to `main` as `2982edf`) = v46 (the trailing stop, uncapped) plus the first entry time on normal days (`FIRST_ENTRY_MINUTES_AFTER_OPEN` 10: no normal-day entry before 8:40 AM CT from Thursday; load days keep 8:35 and the window 8:45). Deployed 3:23 PM CT through the off-hours checker; clean start. Rollback: v46 by branch `rollback-v46` (through the reviewed checker). Paper only.

**Today's results:** the mid-day review held (v45; flat 10:30:11); v46 deployed 10:59 AM by the mid-day route with Michael's written yes; `trail on uncapped` 11:06, `go` 11:13; the end-of-day review held on every criterion (above: 117 raises all in force, 27 raised stops sold cleanly; live K1 0 pass, 0 fail, 27 not settled; K7 none; 0 long fills; summary to the cent; day -127.17). The slow-fill proposal (`builds/c2-proposal-2026-12-02-slow-fill-stop.md`) led to option B, built as the first-entry setting (group 1 and group 2 PASS in round 5 after group 1's round 3 stop and Michael's 2:00 PM yes to rounds 4 and 5).

**Michael's decisions in force from today (in this log):** 11:20 AM (trial rerun shelved, K8 and K9 dropped, K1 counted live, K7 watched), 12:15 PM (option B as a setting; A keeps counting long fills; C later only after its paper test), 12:35 PM (default 10 minutes, paper finding), 2:00 PM (the round 4 fix, rounds 4 and 5), 2:55 PM (close instructions), 4:00 PM (the four JEM cases not K7, no K7 rerun; the 2:45 5-second findings pass; no limit changes or load windows to provoke K1 or K7; Thursday approved with `bracket stop 1% take 2%`, `pair on` and `trail on uncapped` in the morning).

**Thursday 2026-12-03:** limits approved by Michael with the bracket; he sends `pair on` and `trail on uncapped` in the morning. First normal day with entries from 8:40 AM CT. Normal day expected (Alpaca's next open 2026-12-03 9:30 AM ET per the checker at 3:22 PM); the session confirms from Alpaca's calendar.

**Parked (nothing built; each needs Michael):**
1. A load day whose window was switched off (`load off` after Armed) still enters from 8:35 (his "load days unchanged"); group 1 and group 2 raised it; his call whether the cutoff should cover it.
2. Group 1's suggested follow-up (round 5 note): a worker test of an ended load day entering at 8:36, so break M8 (the gate passing the raw setting) is caught by behaviour, not only by a source-text test. Tests only; would go through review.
3. The end-of-day review's logging findings (no fault, no money): `trail_stop_cancelled_at_partial_take_profit` rows carry `ours: true` when Alpaca cancelled the stop (CHYM, RBRK, PCVX at 2:45); `stop_raise_ended.takeProfit` shows the 20% price for moves filled in one piece; `closeout_result.sold` leaves out RBRK and XYZ sold by their moved limits after the sale's reads. A wording or logging proposal if he wants one.
4. Slow-fill option C (cancel a slow entry's rest after N s) only after its own paper test (his 12:15 PM item 4).
5. Item 3 of 2026-11-25 (an exit pair closed by its own stop read as a stop exit) held by his choice (d) of 2026-11-27, branch `night-2026-11-25`.
6. The two review briefs' opening note on the log's files (above).
Standing: after release v29 the stack is frozen except bug fixes and what the paper tests show is needed; the next phase is the trading strategy (Michael, 2026-11-17).

**Waits the new session must set (each time-limited, ending on its own, its check reading a stored phase, never a process name; this session's script cannot be reached from the new session's scratch folder, so its source is below to re-create there):**
1. **Thursday's mid-day review** after the 10:30 close-out is flat: `node phase-wait.mjs thu-midday 2026-12-03 midday 2026-12-03T16:30:30Z 30 300 2026-12-03T19:30:00Z 2026-12-03T19:32:00Z` (first look 10:30:30 AM CT, waits 30 s growing by half to 300 s, gives up 1:30 PM CT, hard exit 1:32 PM CT). When it fires: `builds/midday-review-brief.md`, normal-day sections, with the reviews' extra items (live K1 cases if the trail is on, the K7 watch of 11:20 AM, long fills after the cutoff with Alpaca's slowest wait to a first piece among entries sent 8:40 to 8:45, and the first entry time against the setting from the latest `worker_started`; the last two are in the briefs since v47).
2. **Thursday's end-of-day review** after the 3:05 PM summary: `node phase-wait.mjs thu-eod 2026-12-03 summary 2026-12-03T21:05:30Z 30 300 2026-12-04T03:00:00Z 2026-12-04T03:02:00Z` (first look 3:05:30 PM CT, gives up 9:00 PM CT, hard exit 9:02 PM CT). When it fires: `builds/daily-review-brief.md` with the same extra items.
Both need the session open and the Mac awake. Start each in the background with `echo $$ > <name>.pid && exec node ...` so its process id is known; stop only that id.

The script (`phase-wait.mjs`, read only; it reads the key file through Node's parser and never prints a key):

```js
// Bounded wait for a day phase of stack C (read only). Usage:
//   node phase-wait.mjs <name> <tradeDate> <kind: midday|summary> <firstLookIso> <firstGapMs> <maxGapMs> <giveUpIso> <hardExitIso>
// It sleeps until the first look, then reads trading_days.phases for the date in a read-only transaction,
// waiting firstGap, growing by half each time, to at most maxGap. It ends by itself: success (exit 0,
// writes <name>.result), gives up at giveUp (exit 3), or a hard exit timer (exit 4). It never prints a key.
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import path from "node:path";

const [name, tradeDate, kind, firstIso, firstGapS, maxGapS, giveUpIso, hardIso] = process.argv.slice(2);
const here = path.dirname(new URL(import.meta.url).pathname);
const repo = "/Users/mtbanta/Projects/sib-tech/stacks/cyrus";
const require = createRequire(path.join(repo, "package.json"));
const pg = require("pg");
process.loadEnvFile(path.join(repo, ".env.local"));
const url = process.env.SUPABASE_DB_URL;
const first = Date.parse(firstIso), giveUp = Date.parse(giveUpIso), hard = Date.parse(hardIso);
const resultFile = path.join(here, `${name}.result`);
const log = (s) => console.log(`${new Date().toISOString()} ${name}: ${s}`);

setTimeout(() => { log("hard exit"); writeFileSync(resultFile, `hard-exit ${new Date().toISOString()}\n`); process.exit(4); }, Math.max(0, hard - Date.now()));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function look() {
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 10_000, statement_timeout: 10_000, query_timeout: 15_000 });
  try {
    await client.connect();
    await client.query("begin read only");
    const r = await client.query("select phases from trading_days where trade_date = $1", [tradeDate]);
    await client.query("rollback");
    const phases = r.rows[0]?.phases ?? {};
    if (kind === "midday") return Boolean(phases.midday) && phases.middayFlat === "yes" ? `midday ${phases.midday} middayFlat yes` : null;
    if (kind === "summary") return phases.summary ? `summary ${phases.summary}` : null;
    throw new Error("unknown kind");
  } finally {
    await client.end().catch(() => {});
  }
}

log(`started; first look ${firstIso}; gives up ${giveUpIso}; hard exit ${hardIso}`);
if (first > Date.now()) await sleep(first - Date.now());
let gap = Number(firstGapS) * 1000;
const maxGap = Number(maxGapS) * 1000;
let looks = 0;
while (Date.now() < giveUp) {
  looks++;
  try {
    const hit = await look();
    if (hit) { log(`FIRED after ${looks} looks: ${hit}`); writeFileSync(resultFile, `fired ${new Date().toISOString()} ${hit}\n`); process.exit(0); }
  } catch (e) {
    log(`look ${looks} failed: ${String(e?.message ?? e).replace(/postgres(ql)?:\/\/\S+/g, "[address hidden]").slice(0, 160)}`);
  }
  const wait = Math.min(gap, Math.max(0, giveUp - Date.now()));
  if (wait <= 0) break;
  await sleep(wait);
  gap = Math.min(Math.round(gap * 1.5), maxGap);
}
log(`gave up after ${looks} looks`);
writeFileSync(resultFile, `gave-up ${new Date().toISOString()} looks ${looks}\n`);
process.exit(3);
```

**Processes at the end of the session (4:15 PM CT):** started this session and now ended: the end-of-day wait (process 8729, fired 3:05:29 PM and exited); every review agent (first-entry rounds 1 to 5, both groups) and the end-of-day review agent finished and reported; the deploy and every test run ended (each under a perl alarm). The build worktree (`first-entry-2026-12-02`) was removed after the merge. Nothing of this session is running (checked by process id and a process list before the handoff commit).

## New session: Michael's instructions (Wednesday 2026-12-02, evening), saved verbatim

> New session (Michael, 2026-12-02, evening). Read CLAUDE.md, then PROJECT_STATE.md in full, then the live C2 log in full. Then:
>
> 1. Re-create the waits PROJECT_STATE.md lists, each time-limited, ending on its own, recorded by process id. Confirm in one line.
>
> 2. Entry slippage, read only first (no code): on 2026-12-02, 18 of 189 entries filled more than 1% above the signal price (JEM-64 4.5%; JEM cost 114 of the day's 127 dollar loss). Explain: is a bracket's stop and take-profit set from the signal price or the fill price; what that does to the real stop distance when a fill slips; which kinds of stocks slip (price, typical volume, spread; not names); how often over all normal days you have. Then the options with their costs (for example the stop set from the fill price, skipping names that slip, a cap on the entry price). Bring it to me; nothing is built until I choose.
>
> 3. Tonight's build, two pieces, each on its own commit so either can ship alone:
>    a. Group 2 (wording, logs, review briefs): the end-of-day review's three record findings (raised stops at 2:45 labelled as cancelled by the stack when Alpaca cancelled them; the trail's end-of-position record showing the old 20 percent take-profit for positions sold by the moved take-profit; the 2:45 close-out's sold list missing RBRK and XYZ); status shows whether exit pairs are on; the pair on reply names the trading day it applies to; the limits post names an upcoming holiday or early close; section 12 of Monday 2026-11-30's review (count rest cancels from cancelsSentAt or Alpaca's records); the reviews count a live raised-stop sale as a K1 pass when Alpaca's records show it cleanly.
>    b. Group 1 (money code), and group 2 for wording: the screen skips names priced above the day's largest position; on cheap stocks a percent stop is rounded down to a full cent below Alpaca's price, or the name is skipped when that is not possible. Show which you recommend and why.
>    Never fewer than 3 review rounds per group, all available time used. Deploy before 8:00 AM CT through the checker from a clean clone, only what passes both groups. Park anything that needs my decision with a recommendation; take the safer option meanwhile.
>
> 4. Then tell me in a few lines where things stand and what is parked.
>
> Unchanged: all standing rules in CLAUDE.md. Paper only.

- **Read first, in full:** CLAUDE.md, PROJECT_STATE.md (811 lines), this log (1,388 lines).
- **Waits (item 1), set at 4:51 PM CT** from the handoff's script (`phase-wait.mjs`, copied byte for byte from the handoff entry into this session's scratch folder; tested first against today's stored summary: fired on the first look), each a node process that ends by itself, reading the day record in a read-only transaction, its result in a file, never matching its own command line:
  - Thursday's mid-day review: **pid 68018**, phase `midday` with `middayFlat: yes` for 2026-12-03; first look 10:30:30 AM CT, 30 s growing by half to 300 s; gives up 1:30 PM CT; hard exit 1:32 PM CT.
  - Thursday's end-of-day review: **pid 68020**, phase `summary` for 2026-12-03; first look 3:05:30 PM CT; gives up 9:00 PM CT; hard exit 9:02 PM CT.
  - Both need this session open and the Mac awake.
- **Alpaca's calendar (read only, 4:50 PM):** Thursday 2026-12-03 is a normal day, 9:30 to 16:00 ET. December's other sessions: 12-24 closes at 13:00 ET; 12-25 is absent (holiday).
- **No re-split of this log now:** it was split at 4:15 PM for this restart (archive 3, proved byte for byte), and it is at 1,388 lines, under 2,500. The precedent is this morning's session ("No re-split of this log now").

## Tonight's plan, and item 3b's stop rounding checked against the records (2026-12-02, about 5:05 PM CT)

- **Item 3b, the stop half, checked first (read only):** every normal-day `base_price` refusal stored since 2026-11-03 (about 40; the orders table's note "stop_loss.stop_price must be <= base_price - 0.01") had its stop the full percent step below the price seen: 0.37 to 0.44 percent under the old 0.4 percent bracket, 0.98 to 1.02 percent on 2026-12-02 (JEM-1, -3, -17, -77 at 19.47 to 25.59 dollars, stops 19 to 26 cents below). None was within a few cents of the code's 2-cent floor (`strategy.ts` keeps every normal stop at least 2 cents and the full percent below the price seen); the normal screen's floor is 10 dollars. The load days' refusals (1.5 to 2 cent stops) are cent-based, not percent. **So the refusals are not a rounding fault:** Alpaca's own price was already more than the stop distance below the IEX print (the same feed gap as item 2, the other way; item 2's analysis tests this against consolidated prices). Rounding "a full cent below Alpaca's price" needs that price before sending (a read per entry, or a retry on the refusal), which is Michael's decision. **Parked with a recommendation (no change); meanwhile the safer option, today's behaviour, stays:** the refusal itself skips the signal and the gate waits its minute.
- **Topology:** two branches from `main` `9f4e791`, each in its own worktree in this session's scratch folder: `night-2026-12-02-a` (piece a, group 2) and `night-2026-12-02-b` (piece b, the screen's price ceiling only, group 1 and group 2). Each deploys alone if only it passes; if both pass, their merge is checked (tests, and both groups confirm the merged commit) before it deploys. Deploy before 8:00 AM CT through the off-hours checker from a clean clone of the passed commit.
- **Item 2 (entry slippage):** a read-only analysis by one agent (stored rows, Alpaca's records, consolidated history), no code.

## Piece b built and sent to both groups, round 1 (2026-12-02, about 5:40 PM CT)

- **Built** on `night-2026-12-02-b`, commits `1930d78`, `1d9c65a`, **`791a318`** from `9f4e791` (commit scan clean on each; pushed by name from `main`: "SECRET SCAN (push): clean (3 commits, 14 file versions, 14 local secret values checked)").
- **What it does:** `screen()` takes a price ceiling and skips, in rank order before the cut, a name whose last daily close is above it, so spares refill the list. The ceiling is the day's largest position only when that limit is decided; undecided, unreadable or not a positive number gives no ceiling (today's behaviour), with the reason stored. The suggested value is never used. The live-list step moved from `main.ts` into `screenLiveList` in `screen.ts` (same `screen_not_tradable` row). One stored row `screen_price_ceiling` (logging only, first screen of each kind a day). The live list post gains one line only when names were skipped ("Skipped for price (above the 250 dollar largest position): 2 names."). Load lists are unchanged in practice (band top 35 dollars). The gate, sizing, limits, orders and the sell path are not in the diff (9 files, +332 / -17). A section at the end of both briefs.
- **Tests:** `npx tsc --noEmit` clean; `npm test` 1,790 of 1,790 (15 new); the builder's 15 deliberate breaks each fail a test.
- **Builder's notes for Michael:** if the largest position is undecided at 8:15 and approved before the open, that day's list is not filtered (re-screening would be new money code; recommended: leave it, the reviews count it).
- **Reviews:** group 1 and group 2 on `791a318` in fresh clean clones, round 1 of up to 3.

## Piece a built and sent for review, round 1 (2026-12-02, about 6:15 PM CT)

- **Built** on `night-2026-12-02-a`, final commit **`27e0442`** (six earlier work-in-progress commits from `9f4e791`; each commit scan clean; the last is a message-only amend of a scanned commit; pushed by name from `main`: "SECRET SCAN (push): clean (7 commits, 18 file versions, 14 local secret values checked)"). 9 files: both briefs, `closeout.ts`, `commands.ts`, `morning.ts`, `trail.ts`, `worker.ts`, two test files.
- **The three record findings:** the old fields stay as they were because code reads them (`stop_raise_ended.takeProfit` feeds `planRaise`; `closeout_result.sold` is read in `risk.ts`; `ours` kept for comparison with earlier days). New log-only fields: `pieceAt`, `msAfterPiece`, `cancelledBy` ("Alpaca" or "not known") on `trail_stop_cancelled_at_partial_take_profit`; `movedTakeProfit` on `stop_raise_ended`; `goneWithoutOwnSale` on `closeout_result`. The briefs say how to read old and new rows.
- **Status:** "Exit pairs today: on" or "off". **`pair on` / `pair off` reply:** names the day it was stored for (storage unchanged, today's Eastern date); after the close it says it changes nothing for trading and does not carry to the next trading day. **Limits post:** a "Calendar:" line on the evening post naming an early close or a weekday with no session through the next 7 days, from the calendar answer already fetched (no new request; fails soft with one `limits_calendar_note_missing` warning a day). **Briefs:** section 12 of 2026-11-30 (count rest cancels from `cancelsSentAt` or Alpaca's records); the live K1 rule (PASS needs two raises, every check from Alpaca's records); the log is four files.
- **Parked by the builder, for Michael:** (1) a `pair on` sent after the close stored for the next session (exit pairs touch money; recommended: store it for the next session and name that day); (2) a clean live sale after one raise, counted apart as "clean, one raise" (recommended: count it a pass if he agrees); (3) a 1 s bound on Alpaca's trigger stamp after the take-profit's cancel in the live K1 rule (recommended: keep 1 s; Wednesday's were 4 to 37 ms). Under the new rule Wednesday's 27 cases would read 20 PASS and 7 "clean, one raise" (the log section is not rewritten).
- **Tests and proof:** `npx tsc --noEmit` clean; `npm test` 1,794 of 1,794 (19 new); every FakeBroker and SimBroker call (method and full arguments) recorded in all 96 existing test files is identical between `main` and the branch, 522,910 calls.
- **Reviews, round 1 of up to 3:** group 2 (Michael's class for the piece) and, because the new fields sit in money-touching files, a group 1 check that no money behaviour changed (the coordinator's addition, the safer side). Fresh clean clones.

## Item 2, entry slippage: the analysis (2026-12-02, about 6:45 PM CT): `builds/c2-analysis-2026-12-02-entry-slippage.md`

Read only, by one agent of this session (128 Alpaca trading GETs, lowest remaining 198; 2,915 market-data reads; about 12 read-only database queries; no writes, no orders). The agent could not write files, so the coordinator saved its report to the repo as given.
- **Signal or fill:** both legs are priced from the price seen (the IEX print), never the fill; they go out inside the buy. JEM-64's stop sat 5.3% below its fill.
- **How often, 12 normal days, 4,326 market entries (measured):** median slip +0.07%, 99th percentile +0.88%, worst +4.53%; over 1% above: 33 (0.8%), 18 of them on 2026-12-02 in one name; over 0.5% above: 125 (2.9%); over 0.5% below: 6. The 33 cost 104.75 dollars; all entries' slip together 1,427.76 (about 9 bp of money traded on a typical day).
- **Cause:** not a stale print (prints 0.13 s old, inside the consolidated quote, at about the mid). Paper fills land on the consolidated ask, so a slip is about half the consolidated spread plus any move from signal to fill; spread the larger part in 74 of 125, move in 50 (mostly before 8:40).
- **Kinds of stock (hints from paper):** a wide consolidated spread above all; moderate usual dollar volume on an unusually busy, wide-ranging day; the first 10 minutes. Price does not matter.
- **Options and recommendation (the agent's, for Michael):** (a) re-set the stop from the fill (about 4 requests each; the re-set stop would often sit inside the spread); (b) skip a name for the day after its first fill over 1% (0 requests; would have removed 24 of the 33); (c) a capped (limit) entry (needs rule changes and the slow-fill option C paper test first); (d) a quote check (the IEX quote is too wide to filter on; the consolidated one needs live data). Recommended: nothing on the placeholder now; (c) for the strategy phase after the option C paper test; (b) if a guard is wanted now; not (a) alone.

**Corrections to this log from the analysis:**
- **To "Tonight's plan, and item 3b's stop rounding checked against the records":** that entry's "about 40" normal-day `base_price` refusals and "every one had its stop the full percent step below" were wrong in count and in side. My query matched the word in the order note across load days too, and it did not split the two sides. On normal days there are **53**: **14 on the stop side** ("stop_loss.stop_price must be <= base_price - 0.01") and **39 on the take-profit side** ("take_profit.limit_price must be >= base_price + 0.01"). The conclusion for item 3b stands, and only the 14 bear on it: all 14 had their stops the full percent below the price seen. Alpaca's price best matches the consolidated last sale without odd lots, which was more than the stop distance below the IEX print in 11 of 14, in wide spreads. So it is not rounding.
- **To "Wednesday 2026-12-02 end-of-day review", section 11, "Fills far above the price seen (IEX)":** its words "the IEX feed's print was behind the market" are not supported. The print was fresh and inside the consolidated quote; JEM-64 filled in a real buying sweep, at the consolidated ask. The section itself is left as written.

## Piece b, round 1 verdicts and round 2 (2026-12-02, about 7:20 PM CT)

- **Round 1 (`791a318`):** group 1 CHANGES REQUIRED, group 2 CHANGES REQUIRED, on the same two brief sentences, with nothing found in the money path (group 1: the gate, sizing, orders, limits, arming and the sell path are unchanged; 13 of its 16 own breaks were caught, and the three it missed were logging only). The two sentences:
  - (1) "only names ranked ahead of the last name listed, so the count is the slots the spares refilled" was untrue for a list that came out short, where every name skipped for price is counted and each is a slot lost;
  - (2) "a second afternoon screen the same day adds none" was untrue after a restart (for example a deploy by the own-stop route between two `load afternoon` windows), because the guard is held in memory.
- **Fixed in `07e3d46`** (by the coordinator; wording and tests only, no code that runs):
  - both briefs and the comments on `LiveListResult.skippedForPrice` and `logPriceCeiling` now say both cases;
  - also from the notes: the third `why` reason, the source of the listed names' closes, the gate's refusal reason ("position limit smaller than one share"), no afternoon row on a load day, and two comment wordings;
  - two tests catch group 1's logging breaks R20, R21 and R28 (each checked as caught).
  - `npx tsc --noEmit` is clean and `npm test` passes 1,792 of 1,792.
  - The commit scan in the worktree checked 0 local secret values (the key file is only in the main checkout). The push from `main` checked all 14: "SECRET SCAN (push): clean (1 commits, 5 file versions, 14 local secret values checked)".
- **Round 2 of up to 3** sent to both groups on fresh clean clones at `07e3d46`.

## Rounds so far, and a time correction (2026-12-02, 6:05 PM CT by `date`)

- **Time correction:** the times in this session's last four headings ("about 5:40 PM", "about 6:15 PM", "about 6:45 PM", "about 7:20 PM") were my estimates and ran ahead of the clock. `date` read 6:01 PM CT just before this entry. The order of events in those entries is right.
- **Piece a, round 1 (`27e0442`):**
  - **Group 1 (the no-change check): PASS.** No money behaviour changed. Every added `await` is an old one reworded, and no new timer or request was added. The `pair` switch is stored exactly as before. The limits flow and arming go ahead if the calendar line fails (28 bad calendar inputs were all caught, and the post went out each time). Group 1's own recording matched: 96 files, 522,910 broker calls identical to `main`.
  - **Group 2: CHANGES REQUIRED** on three texts:
    - (1) `cancelledBy` could say "Alpaca" when a cancel of ours took the stop. A whole-account sale (close-out, `flatten`, loss stop) was not excluded, which the reviewer forced with a cancel-all landing 5 ms after a piece.
    - (2) `goneWithoutOwnSale` could list positions as gone when the end was never read (the "(could not read positions)" marker). The brief's "`sold` plus `goneWithoutOwnSale`" is untrue on a close-out that is not flat.
    - (3) The pair reply's "Today, <day>" is wrong from 11 PM CT, when the Eastern date has already rolled.
  - A builder is fixing them in `wt-a`. The safer option meanwhile: "not known" for every whole-account sale. The exact version, which reads the liquidator's cancel times, would touch `src/sells.ts` and is parked for Michael.
- **Piece b:**
  - **Round 2 (`07e3d46`):** group 1 PASS. Group 2 CHANGES REQUIRED: any wording that the count is "the slots refilled" or "lost" was untrue, because the count can be larger than the places the ceiling changed (shown on 4,000 random cases).
  - **Fixed in `91fded1`:** the briefs, comments and test texts now say only what is counted, and that the places changed can be fewer. The close source now says it is not measured whether Alpaca can return a bar for the day itself. The third `why` is pinned by a test. `npm test` 1,792 of 1,792.
  - **Round 3 of 3** sent to both groups on fresh clean clones.

## Release v48 deployed at 6:15 PM CT (piece b, the screen's price ceiling)

- **Reviews:** piece b, `91fded1`, group 1 PASS in round 3 and group 2 PASS in round 3.
  - Group 1, round 3: comments only since round 2 (comment-stripped files byte for byte identical); its 33 breaks all caught; the gate and the money files untouched; requests never higher than before.
  - Group 2, round 3: every changed sentence true against the code; the count claim checked on 20,000 random cases; the two briefs' paragraphs identical.
  - Their non-blocking notes, left as written so as not to undo a passed review:
    - "places" in the brief's count sentence is loose;
    - "every one when the list came out short" is bounded by the 15 spare names the screen looks at (it matters only if 16 or more screened names are not tradable);
    - the morning screen adds one database read (Supabase, not Alpaca) per try.
- **Deploy:** through `stacks/cyrus/tools/offhours-deploy.mjs` (blob `4fbd02c12f64`, committed at that HEAD) from a clean clone of `91fded1` (no key file, `node_modules` copied in).
  - Check-only at 6:14 PM: Alpaca closed (next open 2026-12-03 9:30 ET), 0 positions, 0 open orders, today approved, Thursday approved with every limit decided (largest position 250), stop flag off; all checks passed.
  - Fly release **v48**, machine `847319a2d79518` started (San Jose).
- **Start:** `worker_started` at 00:15:05 UTC (6:15:05 PM CT) with `deploy: true`, `closeoutMinutesBeforeClose` 15 and `firstEntryMinutesAfterOpen` 10; no warning or error rows. Healthchecks "up", last ping 00:16:11 UTC.
- **Merged** to `main` as `e57b80d` (no difference under `stacks/cyrus` from `91fded1`); the push scan was clean (1 commit, 11 file versions, 14 local secret values checked).
- **Rollback:** v47 (`7f645ec`) by branch `rollback-v47`. The tools have not changed since v47, so the branch is v47's own commit.
- **Thursday:** the 8:15 screen will be the first with the ceiling. The mid-day and end-of-day reviews check its `screen_price_ceiling` row per the new brief section.
- **Still open tonight:** piece a (group 2 round 1 fixes being built). The flyctl note for later sessions: `flyctl` is not on this shell's path. `~/.fly/bin/fly` works for checks (the folder rule's exception), and the deploy tool calls it by that path.

## Piece a: round 1 fixes, merge with main, round 2 sent (2026-12-02, evening)

- **Fixes** by a builder on `night-2026-12-02-a`: `b74c51c`, `787e1a0`, `2d5707e`. Each commit scan was clean (0 local values in the worktree; the push scan checked all 14).
  - (1) `cancelledBy` now says "Alpaca" only when Alpaca's cancel came 0 to 10 ms after a selling-limit piece of the same bracket. The piece is keyed by Alpaca's group id, not the symbol, and the cancel time must be Alpaca's own (new field `cancelAtClock`). It also needs no whole-account sale, no own sale, no sale in the sell queue and no loss stop fired today in this process. Otherwise it says "not known".
  - (2) `goneWithoutOwnSale` is null when a close-out that is not flat could not read its end. The brief's "`sold` plus `goneWithoutOwnSale`" is limited to flat close-outs.
  - (3) The no-session pair replies say "<day> (the date now in New York)", and "today" is used only in session.
  - Group 2's non-blocking notes were taken, including the K1 text: "orders not linked" in the FAIL list, a failed item 2 bucket, and the two clocks with a 1 s allowance across clocks.
- **Parked for Michael (the safer option meanwhile):**
  - **The exact `cancelledBy` during a close-out.** It would read the liquidator's cancel times from `src/sells.ts`, which is money code, and needs a clock allowance. Until then every row during a close-out reads "not known", so the 2:45 rows like CHYM, RBRK and PCVX would read "not known". Recommended: keep the safe version now, and decide the exact one with the strategy phase if the rows are wanted.
  - **After a restart with the daily loss stop in force,** its retry's cancels are not flagged (that needs a database read). The brief says so.
  - **The builder's K1 readings:** a failed item 2 goes to "not settled (item 2)", and the 1 s allowance across clocks. Both are flagged as Michael's in the briefs.
- **Out of scope, noted:** the `trail on` reply on a non-trading day still says "Today is not a trading day", which has the same 11 PM CT issue. It is not in Michael's request, so it is left for him.
- **Merged** main (`e57b80d`, v48 with piece b) into the piece a branch: **`f2efc25`**.
  - The only conflict was in the two briefs: piece a's rewritten K1 section was kept, and main's "Names skipped for price at the screen" paragraph was kept after it. A script checked that main had left the old K1 paragraph unchanged.
  - `git diff e57b80d f2efc25` is exactly piece a (10 files).
  - `npx tsc --noEmit` is clean; `npm test` passes **1,819 of 1,819** (main's 1,792 plus piece a's 27).
  - Pushed by name from `main`: "SECRET SCAN (push): clean (4 commits, 28 file versions, 14 local secret values checked)".
- **Round 2 of up to 3:** group 2, and group 1's no-change check (the piece now also touches `src/order-stream.ts`), on fresh clean clones at `f2efc25`.

## Piece a, round 2 verdicts and round 3 sent (2026-12-02, evening)

- **Round 2 (`f2efc25`): group 2 PASS, group 1 (the no-change check) PASS.**
  - Group 2 found every round 1 finding fixed. It checked every cancel the worker sends against `cancelledBy` and found none that can now read "Alpaca" falsely. Every pair reply is true, including 11 PM to midnight CT. The briefs' sections are identical and whole after the merge.
  - Group 1 found no money behaviour changed: the two new reads have no side effects, the order stream only passes two more arguments to the hook, nothing new can throw into the live update path, and the marker text is unchanged. The broker-call recording against `e57b80d` was identical (95 common files, 523,048 calls).
- **Round 3 changes, `b38585e`, from both groups' notes:**
  - the brief's count "7 of 11" now names 6 that filled within the wait and XYZ after it;
  - the K1 rule has a catch-all ("not settled, as in K1");
  - the `ours` limit names the moment of up to about a second while the trail holds a cancel report;
  - the `pair off` reply no longer has two parentheses in a row;
  - tests for group 1's breaks I5 and F2, each checked as caught.
  - `npx tsc --noEmit` clean; `npm test` 1,820 of 1,820. Pushed by name from `main`: "SECRET SCAN (push): clean (1 commits, 4 file versions, 14 local secret values checked)".
- **Notes from the reviews, for the record:**
  - `test/midday.test.ts` "item 4 of 2026-11-16 ... 3 s" is a wall-clock test that failed once in each of two reviewers' full runs while other test runs shared the machine, and passed alone and in every other run. That flakiness predates this piece.
  - Group 1 flagged that the existing `test/secret-scan.test.ts` sets `core.hooksPath` to `.githooks` inside a temporary repo it creates, which switches the scan hooks on there. It is unchanged by this piece and asked group 1 round 3 to judge it.
- **Round 3 of 3** sent to both groups on fresh clean clones at `b38585e`.

## Piece a, round 3: STOP AND FLAG MICHAEL (group 2), group 1 PASS (2026-12-02, evening)

- **Group 2, round 3 (`b38585e`): STOP AND FLAG MICHAEL**, on one untrue sentence in both briefs. It is not under check 2, 7 or 10, and it touches no money.
  - **The sentence:** the parenthesis I added in round 3 to the `cancelledBy` limits, "(a moment of up to about a second when the trail holds the cancel report during a raise)". It is untrue for a second path.
  - **The path:** once a raise counts in force, a later cancel report for the superseded stop is held in `p.prev.held` (`Trail.confirm`). It is replayed only if `Trail.revert` later finds the raise rejected, with no time bound, and `ours` is read at the replay.
  - **The reviewer's probe** (`revert-replay.test.ts` in its scratch) ran this sequence: a raise in force; a piece, then Alpaca's cancel of the old stop 3 ms later, while a whole-account sale owned the selling; the sale ended; the raise was reported rejected 6.0 s after the cancel. It produced a row with `ours` false, `cancelAtClock` "Alpaca" and **`cancelledBy` "Alpaca"**.
  - So beyond the sentence, the probe shows the field itself can read "Alpaca" falsely on that rare path (a raise counted in force then found rejected, with a sale of ours running at the cancel). Round 2's wording ("the moment between") did not state a bound. The new parenthesis did, wrongly.
  - Its other changes checked true: the 6 plus XYZ count, the K1 catch-all, the `pair off` reply in every case, the two new tests.
- **Group 1, round 3 (`b38585e`): PASS.**
  - The only running change since round 2 is the `pair off` reply string, which reaches no decision or store.
  - The broker-call recording against `cec9757` is identical (95 files, 523,048 calls).
  - Its breaks I5 and F2 are now caught. F5 (the cancel time always from the worker's clock) and F6 (`goneWithoutOwnSale` fed into `flat`) are caught by nothing, and both are guard gaps against future changes, not faults in the piece.
  - On the hooks test: `test/secret-scan.test.ts` sets the hooks path to `.githooks` only inside the temporary repo it creates, which switches the scan on there, never off. Group 1 judges that no problem, but whether it fits the literal words "never ... change the hooks path, even in a scratch copy" is for Michael.
  - **Folder-rule disclosure by the group 1 reviewer:** early in its run it read one output file that the harness had saved under the home folder, outside the project and the scratch folder. It said that was its slip. Its recording runs also used the system temp folder (`/var/folders`, not the home folder) for Node's own cache at most. Reported to Michael as a break of the folder rule by a subagent.
- **What follows, under the rule:** piece a stops here. It is not fixed, re-reviewed or deployed without Michael's decision. Fly stays on v48 (piece b only). The branch `night-2026-12-02-a` at `b38585e` and the worktree are kept as they are.
- **My recommendation, for Michael's decision:** approve a round 4 and 5 for piece a, as he did for the first-entry release on 2026-12-02.
  - (a) Mark a replayed cancel report (one passed on by `Trail.revert`, or after a hold) so that `cancelledBy` reads "not known" for it. This is logging only: a flag on the replay, no request, no decision.
  - (b) Replace the round 3 parenthesis with a true sentence naming the held-report paths.
  - Then group 2 and group 1 review it again. The safer option meanwhile is what stands: nothing of piece a is live.
