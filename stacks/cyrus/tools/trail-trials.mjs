// The trailing stop's paper trials (Michael's answers of 2026-11-30: "I will send stop once the 10:30 close-out is flat. Run it for 15
// minutes. Include the stop-only (OTO) raise test, repeated at least 3 times, not once."; proposal builds/c2-proposal-2026-11-30-trailing-stop.md,
// sections 6, 9 and 10). One or 3 shares, PAPER only. The working parts are in trail-trials-core.mjs; this file checks, reads the key file, and runs.
//
// THE TRIALS, in priority order (K1 to K9 are the trial's steps 1 to 9; only K names are used below, except in Michael's words and the two lines printed from them)
//   K1 (key) bracket: raise the stop twice, the second to just under the price so it triggers; the raised stop sells; Alpaca cancels the take-profit.
//   K2 (key) bracket: raise once (1 percent under the price), then a close-out move: the take-profit to the bid less 1 cent; it fills; Alpaca cancels the raised stop.
//   K3 (dropped from Tuesday's trial, Michael's answer 4 of 5:50 PM; its code is kept, unused): as K2, the move sent straight after the raise's answer. A move sent straight after a
//      raise's answer therefore stays unmeasured on paper.
//   K4 (key) 3 shares: raise, then the take-profit to the ask (then the bid); after a first PARTIAL fill, what Alpaca does with the raised stop.
//   K5 (inside K1 and K2) the client id asked for on a replaced stop is kept, and the order is found by it.
//   K6 bracket with its take-profit 20 percent above the price seen just before the buy (Michael: "Uncapped take-profit: fixed at 20%, no setting"; a
//      bracket's take-profit is sent with the buy, so it cannot be set from the fill): accepted; raise; move; it fills; the raised stop is cancelled.
//   K7 a cancel of the same stop sent 25, 0 or 50 ms after a raise, which is not waited for: which wins. Limits: it cancels by the old order's id, while a
//      whole-account sale uses one bulk cancel; the gap is as sent from this Mac, not as it reaches Alpaca.
//   K8 a stop-only (OTO) entry, 3 runs: is a raise by replace accepted; in at least one, a second raise to just under the price so it sells.
//   K9 (last; its plain buy has no stop until the pair is placed, straight after the fill) exit pair (OCO): raise its stop leg, then move its limit to the bid less 1 cent.
//
// MICHAEL'S DECISIONS (2026-11-30, word for word)
//   "1. Trial tool: yes to one more try at a different price, for the trial only. The live trail keeps no retry. 2. If the partial-fill step ends "not settled", the trail
//   may still ship for Wednesday's uncapped test, provided the other key steps and both groups pass. ... Capped trailing waits for a real partial fill to be seen."
//   "5. Trial tool, before round 2: write the pass criteria for each key step (1, 2 and 4 decide Tuesday's deploy) into the tool's log entry, including how a stop cancelled
//   early by Alpaca and a slow Alpaca list are each judged, so the verdict can be checked against the criteria afterward. The tool's buys must respect the day's approved limits
//   (largest position, loss stop) and it refuses after any loss stop that day, as round 1 found."
//   About 5:50 PM CT: "3. Trial step 1: if it ends "not settled" (no price fall in the window), the trail may still ship Tuesday night when steps 2 and 4 pass by the written criteria and
//   both groups pass; Wednesday's uncapped paper test then shows it live. A step 1 that ends "failed" (a raised stop that misbehaved) still blocks the ship. Write this into the trial's
//   pass criteria in the log, with how "not settled" is told apart from "failed". 4. Drop step 3 from Tuesday's trial and use its time for another try at step 1. Note in the log that a
//   move sent straight after a raise's answer stays unmeasured on paper."
//   About 6:00 PM CT: "4. If trial steps 1 and 4 both end "not settled", nothing ships without my written yes that night. Post the results and wait. 5. "No price fall" means the raised
//   stop was still waiting untriggered and nothing sold. A slow sale, a missing time or an unclear answer is not covered by that allowance."
//
// PASS, FAIL, NOT SETTLED (written before the run; judged by `judgeRow` and `overall` in trail-trials-judge.mjs from the recorded rows; the log entry says the same).
// Each run is a list of checks; each is true, false, or not seen. Any false: the run is FAIL. All true: PASS. Anything else (a price that never came, an entry that did not
// fill, a time limit, a 429, an unclear answer, a final look cut short): NOT SETTLED, which is never read as a pass.
//   Refused means Alpaca answered 4xx other than 408 and 429. "By Alpaca" means before this tool had sent any cancel in that trial. Times are Alpaca's own.
//   The FINAL LOOK reads every order by its own id, the open list and the position, until all are done or 8 s have passed. It counts only if it ran its course.
//   EARLY CANCEL: an exit that Alpaca ended before the sale that should have ended it is a FAIL, allowing 10 ms between two of Alpaca's times (measured: on 20 one-share exits of
//      2026-11-30 the stop was cancelled 1 to 4 ms after the take-profit filled, never before). A missing time: not settled. In each rule below "not before" carries those 10 ms.
//      A raise took effect at the replaced order's replaced_at, which must equal the new stop's created_at (equal on every raise measured; missing or different: not settled). A stop's
//      submitted_at is never used: Alpaca stamps it when the stop triggers (measured on 148 stop exits of 2026-11-30: 4 ms to 7.7 s after the take-profit's cancel, median 11 ms).
//   SLOW LISTS: within K1 to K9 a list or position that lags is never a fail. A long lag can still fail the CLEAN-UPS (their waits are below), because an account that cannot be shown
//      flat is not called flat. An order a list still shows counts as left open only when its own id says it is steadily live; otherwise, when the order list or the position is not
//      empty after the 8 s, not settled.
//   STILL SETTLING at the last look (pending_cancel, pending_replace, replaced, or a stop that has triggered and reads `new` while it sells): never "left open" and never a fail by
//      itself; not settled. (One exception, in K4: a stop that still reads live, `new` included, past the 5 s after a first part was not cancelled in time.)
//   ORDER OF THE READS: a look is stamped before its read (only K4's first sight of a part after it, the safe side). An order read still live counts against a sale only when that read was made more than 1 s after Alpaca's time of the sale (the
//      two clocks); the order that sold and the one it should have ended are each read again after the other; otherwise not settled.
//   A REFUSED RAISE is a fail only when the stop was then read waiting (held or accepted) with its take-profit live; one that had triggered, ended or sold, or could not be read, settles
//      nothing here and the exits' own rules decide. A refused move whose take-profit could not be read afterwards: not settled.
//   A 200 THEN REJECTED: a replace Alpaca accepted and then rejected because the order before it had filled is Alpaca working correctly: the order that filled is judged. The same for a
//      raise still on its way when the take-profit sold (both its stops cancelled, never in force): not a broken link.
//   K1 run: the first raise is accepted; each raise's answer is a new order whose `replaces` is the old id, and the old order reads `replaced` (a `replaced_by`, when shown, is the new
//      id); the first raised stop is seen in force (held, new, accepted or filled) under its new id; no later raise that Alpaca accepted ends rejected or expired without ever being in
//      force (not settled when the stop before it was not read, or may be selling); the take-profit is still live in the reads after the first raise (excused when a raised stop sold: then its time decides); a second raise is accepted and not rejected; a
//      raised stop FILLS in full; the take-profit reads `canceled`, by Alpaca, not before the raise that gave that stop took effect; nothing open, 0 held, no sale by the clean-up.
//      FAIL on any of those seen otherwise (a refused raise only as above; nothing open, 0 held and no clean-up sale are judged only once a raised stop sold), and: nothing sold and the stop still `held` 11 s or more after its take-profit was cancelled (10 s, plus 1 s because a look
//      carries this Mac's clock); a raised stop that ends rejected, expired
//      or cancelled with the shares held (a raise 1 cent under the price that Alpaca accepts and then rejects is therefore a FAIL as written: read the record before calling the
//      trail broken); a take-profit that stays live, fills or ends any other way than cancelled when the stop sold. NOT SETTLED: a read that showed the stop `held`
//      more than 1 s after that cancel, the take-profit sold, or a sale more than 5 s from it (on 2026-11-30 that was 13 of 148, none of 37 entries after 10:00 AM; the spread is recorded and printed).
//      A second raise refused 0.2 percent or more under the price is a fail; one refused closer than that can be the price itself: the tool tries once more, 1 s later, 0.3 percent
//      under a fresh price. K1 step: 2 passing runs on 2 different stocks, and no failed run.
//      NO PRICE FALL (not settled, the case Michael's answer 3 of 5:50 PM allows), told from a FAIL by recorded facts. A FAIL is a raised stop Alpaca refused, ended, dropped or did not
//      honour, or that was still `held` 11 s after a cancelled take-profit (above). NO PRICE FALL needs all of: the run ended complete, its last look whole, no cancel of ours; at least
//      2 raises, every one accepted, linked and seen in force, the take-profit live after the first; at the last look the last raised stop `held` and unsold, its take-profit live and
//      unsold, the share held, the open list read; every watch read of the stop `held`; and after each trigger raise at least one price read, all of them
//      above that raised stop: the latest trade only when its own time is more than 1 s after the raise's answer (the two clocks' margin) and it is at most 10 s old; else the bid of a
//      quote at most 10 s old and narrow, its own time after the raise's answer by the same margin, or the very quote the raise was priced from; else no price. One read that shows the stop settling (pending), even if later reads say held, loses the allowance (on the safe side). Anything else not settled has its own reason (a time limit, a 429, an unclear answer, an error, orders settling, a look cut short, a
//      price that reached the stop with no sale seen, a slow sale, a missing time): not covered.
//      THE ODDS: a run settles only if the price falls 1 cent or more under a fresh price within 12 s of a raise, at most 3 times a run (then up to 25 s more for the stop to sell,
//      inside the 85 s limit; no raise is sent over a stop already seen to have triggered, but one can still meet a stop that triggers as it is sent: Alpaca then refuses or rejects it), on 2 different stocks. On 2026-11-23, of 3 stocks, APG's stop sold, CGNX's did not trigger in 15 s, and UMC's move was refused (the same price).
//   K2 run: the raise is accepted, linked and in force as above; the first move is accepted; a take-profit a move gave FILLS in full (within 5 s, or after one second move at a fresh
//      price); the final stop is one a raise gave and reads `canceled`, by Alpaca, its canceled_at not before the take-profit's filled_at; nothing open, 0 held, no sale by the clean-up.
//      FAIL: a refused raise (as above) or first move (not when the refused move's take-profit reads cancelled or being cancelled, as when its stop triggers, or sold or
//      selling); not linked; the raised stop never in force; after the sale the stop still waiting (held or accepted), filled, rejected, expired or cancelled
//      early, or not one a raise gave; a take-profit that ended unsold while the stop ended unsold too, or waits untriggered (cancelled: only from 11 s after, as in K1); the stop ended by Alpaca with nothing sold, whatever
//      became of the move (also when no move could be priced). NOT SETTLED: the price never there; a take-profit
//      cancelled because the raised stop triggered (the stop `new` or sold). K2 step: 2 passing runs on 2 stocks, none failed. The fill time is recorded only.
//   K4 run: the raise is accepted and in force; a PARTIAL fill of the take-profit is seen (a poll, or Alpaca's fill records); the raised stop reads `canceled`, by Alpaca, not before the
//      first part's fill time and at most 5 s after it, and while the rest was unsold (a look showing both, the take-profit still partly filled at the last read, or Alpaca's time
//      before the last part's). Alpaca's fill records count only when they add up to at least what the last read showed sold and agree with the partial fill a read saw; else not settled.
//      FAIL: cancelled before the first part or more than 5 s after it; still live in a look 6 s or more after it (5 s, plus 1 s because a look carries this Mac's clock; 5 s after the
//      Mac's own first sight when Alpaca's fill time is missing), unless Alpaca's own cancel time is inside the 5 s, which beats a look; filled, rejected or expired; a stop the raise
//      did not give; the take-profit ended with shares unsold. (On 2026-11-18 the stop was cancelled about 2 ms after the first part.)
//      NO PARTIAL FILL (not settled, the case Michael's decision 2 allows) only if a move was accepted and either nothing sold and the raised stop still waits, or the whole order
//      sold at once and the raised stop was cancelled not before that fill. With no partial fill it is a FAIL when the raised stop, or the take-profit, or both, were ended by Alpaca
//      with nothing sold (checked first of all: it beats "the move was refused or never sent" and a trial cut short, once both were read before any cancel of ours; a take-profit
//      that reads canceled with its stop still held can be the stop's trigger, so only from 11 s after that cancel; the clean-up's first read, made before it cancels anything, counts too,
//      for K1, K2, K4, K6 and K9, but only when EVERY stop of the trial was read and is over, nothing sold: the newest read ended (canceled, rejected or expired), each one before it ended or replaced by another of
//      the trial's; one that reads new or pending, is unread, or was replaced by one the trial does not know means no drop was shown), or when, after a whole fill, the stop still waits, sold too, ended otherwise or was cancelled early. With the exits intact, a refused or absent move: not settled, with its reason, as is anything
//      unread. K4 step: 1 passing run, none failed. No stock that fits three shares in the day's largest position: not run.
//   K3, K9: as K2 (K3 without the "in force" reads; K9 with the pair accepted first, a 403 right after the buy not settled, and its final stop linked back to a raise). K6: as K2, and the
//      entry is accepted (a 400 or 422 refusal of it is a fail).
//   K5: kept and found, in at least 2 runs, none otherwise (no client id in the answer: not seen).
//   K7 run: the cancel accepted and no stop live, or the cancel refused and exactly one stop live, at the last look 2 s later; still settling or shares sold meanwhile: not settled; else a fail.
//   K8 run: the entry accepted; the raise accepted, linked, and in force. K8 step: 3 passing runs, none failed. "K8 trigger" apart: a raised stop-only stop sold in full, nothing left, no
//      sale by the clean-up (a second raise refused: as K1).
//   Clean-ups: PASS when every trial ended flat with no surprise, the last look at the account was flat, no guard found shares or orders after a first buy, and the record is whole.
//      FAIL when any of those was seen otherwise, after these waits: a clean-up's 4 rounds (about 15 to 60 s, its own orders read by id, the account looked at 5 times over 5.5 s in each
//      round that gets that far); a check between trials 4 looks over 3.5 s; the last look 5 looks over 5.5 s. Once a clean-up has itself seen the account flat, a later look that still
//      shows shares or orders after its wait is taken as real. More shares held than the trial owns is read again over 7 s before it is a surprise. NOT SETTLED when the record is not whole: a trial that began without a result, no end row, an error, a row that could not be
//      written, a half-written line, or a check after a first buy, or the last look,
//      that could not be read.
//   UNCAPPED TEST STEPS: NOT MET on any fail of K1, K2, K4 or the clean-ups, or of K6 (the builder's addition: "uncapped entries or their moves did not work", pending Michael). MET when K2,
//      K4 and the clean-ups pass and K1 passes, or is not settled only for no price fall: every K1 run passed, read NO PRICE FALL or bought nothing, and at least one read NO PRICE FALL
//      (printed "step 1 not settled (no price fall): allowed by Michael's decision of 5:50 PM; not a pass"). Also MET when K1, K2 and the clean-ups pass and K4 is not settled only because no partial fill was seen: every K4 run either ended complete with its raise in force and no partial fill, or bought nothing,
//      and at least one was the first kind. K1 and K4 both not settled: NOT SETTLED, "steps 1 and 4 both not settled: nothing ships without Michael's written yes tonight;
//      post the results and wait". K1 or K4 not
//      settled for any other reason, or K2 or the clean-ups not settled: NOT SETTLED, with the reason; Michael decides (not shipped by the written rule). K6's own verdict is printed beside it.
//   CAPPED TRAIL STEPS: NOT MET on any fail of K1, K2, K4 or the clean-ups. MET when K1, K2, K4 and the clean-ups pass. While K4 has not passed: waits for a real partial fill. Else NOT SETTLED.
// What the order reads show of the stop right after each raise (by id, the open list, the all list, each timed; with a reading taken just before the raise to compare) is recorded and
// summed up, and is never part of a verdict. The open list never lists a filled entry, so what today's checks would make of that list is "not known".
//
// THE 15 MINUTES. From the first buy; --max-minutes 1 to 15. Whole-trial limits, the guards and 15 s of clean-up included: K1 85 s, K4 75, the others 60.
// The plan is K1 K1 K2 K2 K4 K1 K6 K8 K8 K8 K7 K9, 810 s if every trial takes its whole limit. Must run: one K1, one K2, one K4 and three K8 (400 s). Reserved too: the second and third
// K1 (570 s in all); they start only if every must-run trial not run yet still fits. Any other trial starts only if every must-run and reserved trial not run yet still fits; 11:13 AM Central counts as an end of that time, so a start after about 10:57 is cut by it. The request cap
// is what paces the run (against the fake broker a trial took about 20 to 65 requests, and a run about 390 to 600; never over 60 in any 60 s): the wait for a trial's room comes before its guards and
// its buy, while flat. Once every must-run trial has run, and before K7 or K9, which decide nothing, the reserved K1s run, or if one no longer fits a K1 or K2 not settled is repeated. What is left goes to repeats of what is not
// settled (K1, K2, K8, K4, then K7; at most 10).
// The stop-only trigger is tried in at most the first two K8 runs. A trial's steps stop at its limit or at the 15 minutes; its clean-up
// always runs, as does a last look at the account.
//
// GUARDS, all checked before the start and again before every trial: --date is today in New York; before 11:13 AM Central; today's record says the mid-day close-out finished flat; the
// stop flag is on with exactly "owner command (stop)" or "owner command (flatten)"; no daily loss stop is stored today (the worker's `daily_loss_stop` event), and the day's starting
// equity less the account's equity now is under the day's loss stop (nothing else of the account is kept or printed); Alpaca's clock open; no position and no open order (a lagging
// list is given 4 looks); the day's largest position is known; symbols the stack entered today at 10 to 249 dollars (--symbols: 1 to 6 of those). Once, at the start: Alpaca's
// no-shorting switch is on. Before every buy: quantity times the highest price seen (ask, trade) plus half a percent is at most the day's largest position. Anything unreadable refuses.
// Alpaca's paper host only. At most 60 trading requests in any 60 s (a trial's own steps stop at 48, so the clean-up has 12); remaining under 100 or a 429 ends the run after the
// clean-up. An order, a replace and a sale are sent once, never again (one exception, Michael's decision 1, for the trial only: a trigger raise refused near the price, K1 and K8, is
// followed by at most one replace of that order at a different price, 1 s later); a cancel of one order at most twice, at least 4 s apart. Every wait is bounded with growing gaps. A
// buy without a clear answer ends the run and is looked for 15 s; not found, it is never called flat. A clean-up has at most 4 rounds and 3 sales; a later sale goes only when Alpaca
// shows the earlier one final, refused or unknown to it (4 reads over 6 s). It cancels only this trial's orders, and sells the least of its own shares, the shares held and the shares
// free. Not flat, or shares that are not this trial's: the run stops and says what is left. Client ids: ptest-<date>-..., and cyrus-t-<date>-<symbol>-... on raised stops. The trial
// keeps a raised stop 3 cents under the take-profit; the live trail stays further away (the larger of 10 cents or 0.5 percent).
// HOLDS (Michael, about 8:00 PM CT: "Tuesday's trial records how long Alpaca holds each raise"): for every accepted raise, when it was sent and answered, the old order's
// replaced_at (Alpaca's own stamp, the better figure), the reads that showed pending_replace on either order (how many, first and last), and two bounds from the reads: the last
// read that really showed it not yet in force and the first that showed it in force. A read that shows the old stop replaced, or that does not hold the new one and could not, is never
// counted as "not in force". The longest is printed only among raises read still on their way. From the reads the trial makes anyway; never part of a verdict.
// RECORDS: a "begin" row before each buy (no row, no buy), an "ids" row after it, one row a trial, one end row.
//
// KC, THE OPTION C TRIAL (--trials KC; builds/c2-proposal-2026-12-03-option-c-trial.md; Michael, 2026-12-03, about 11:05 AM CT: "OPTION C TEST: your plan
// accepted. ... Fewer than 2 useful tries reads "not settled"."; his request of 2026-12-06, about 12:30 PM CT: "The option C trial step (buy 10 shares,
// cancel the rest at the first partial fill, read what Alpaca does with the stop and take-profit) in the reviewed trial tool, for Monday's first pause
// with my stop."). Run alone; the plan above is not run with it, and its numbers are unchanged.
//   ONE TRY: 10 shares bought as a market bracket priced as the worker prices a normal entry (the day's `bracket`, else the defaults), client id trial-<date>-...
//   (never cyrus-, so the worker never takes it for its own). The entry is marketable on purpose: while Michael's stop is on, the worker's sweep cancels a
//   buy that has not started to fill, and leaves one that has. The entry read by its id 4 times a second for up to 3 s after Alpaca accepts it; at the first
//   read showing it partly filled, ONE cancel to the entry. Then the entry, its two exits nested, read every 0.5 s for up to 10 s; then each exit by its
//   own id and the position (at most 3 reads). Then the clean-up, as for every trial. Nothing is sent twice; only reads repeat, on fixed schedules.
//   JUDGED by the rules written before the run (judgeKC in trail-trials-judge.mjs): outcome 1 (exits resized and active), 2 (exits cancelled), 3 (exits
//   still held for 10), crossed, no partial caught, not run, not settled. THE ANSWER: an outcome seen in at least 2 tries, with no other outcome seen;
//   anything else is NOT SETTLED (never a pass).
//   GUARDS: as above, before the start and before every try, with KC's own numbers: before 11:15 AM Central; symbols entered by the stack today at 5 to 60
//   dollars; 10 shares within the day's largest position; at most 80 trading requests in any 60 s (a try's own steps stop at 64). New: at most 40 tries
//   and 15 minutes; the run ends early after 3 informative tries, after a try whose exits could not both be read, after a clean-up that could not show
//   flat, and (the builder's addition) after two tries in a row that could not be run. KC never resumes trading and never writes to the database or Discord.
//
// Run from the clean checkout of the reviewed commit (a fresh clone with no node_modules link: a link shows as an untracked file and is refused):
//   node <clean clone>/stacks/cyrus/tools/trail-trials.mjs --dir <clean clone>/stacks/cyrus --reviewed <commit> --date 2026-12-07
//        --out <new file outside the repo> --trials KC [--symbols A,B] [--max-minutes 15] [--check-only]
//
// The trailing-stop plan, the same way:
//   node <clean clone>/stacks/cyrus/tools/trail-trials.mjs --dir <clean clone>/stacks/cyrus --reviewed <commit> --date 2026-12-01
//        --out <new file outside the repo> [--symbols A,B,C] [--max-minutes 15] [--check-only]
//   node ... trail-trials.mjs --criteria --out <file>     judges one run's record file again (a KC run by KC's rules); no key file, no network.
// Exit codes: 0 done, 2 refused, 3 not flat, a surprise, an error or a record that could not be written. Ctrl-C (or a closed window) ends the trial, cleans up and stops. Never prints a key.
// Paper only. Research input for a human decision, never an instruction to act.
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, lstatSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join, resolve, sep } from "node:path";
import { toolSelfCheck } from "./self-check.mjs";
import { criteriaLines, MAX_RUN_MS, requestUrl, TrailRunner } from "./trail-trials-core.mjs";
import { loadSettings } from "../src/config.ts";

const KEY_FILE = "/Users/mtbanta/Projects/sib-tech/stacks/cyrus/.env.local";

const args = process.argv.slice(2);
const value = (n) => {
  const i = args.indexOf(n);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : null;
};
const say = (m) => console.log(m);
const refuse = (m) => {
  say("refused: " + m);
  process.exit(2);
};
const out = value("--out") ? resolve(value("--out")) : null;
// A record file's rows; a line that is not whole JSON (a crash in the middle of a write) is reported in words. `runs`: how many real runs it holds.
function readRecord() {
  const rows = [];
  const problems = [];
  readFileSync(out, "utf8").split("\n").forEach((l, i) => {
    if (!l.trim()) return;
    try {
      const r = JSON.parse(l);
      if (r && typeof r === "object") rows.push(r);
      else problems.push(`line ${i + 1} of the file is not a record`);
    } catch {
      problems.push(`line ${i + 1} of the file is half written (a crash while writing?)`);
    }
  });
  const real = rows.filter((r) => !(r.event === "start" && (r.checkOnly || r.guards?.length)));
  return { rows: real, problems, runs: real.filter((r) => r.event === "start").length };
}
if (args.includes("--criteria")) {
  if (!out || !existsSync(out)) refuse("--criteria needs --out <an existing record file>");
  const { rows, problems, runs } = readRecord();
  if (runs > 1) refuse("the record file holds more than one run; judge one run at a time");
  if (!rows.some((r) => r.event === "trial" || r.event === "begin")) refuse("the record file holds no trial");
  for (const line of criteriaLines(rows, problems)) say(line);
  process.exit(0);
}
const dir = value("--dir") ? resolve(value("--dir")) : null;
const reviewed = value("--reviewed");
const date = value("--date");
if (!dir || !reviewed || reviewed.length < 7 || !date || !/^\d{4}-\d\d-\d\d$/.test(date) || !out) refuse("--dir, --reviewed <commit>, --date YYYY-MM-DD and --out <file> are required");
const maxArg = args.includes("--max-minutes") ? Number(value("--max-minutes")) : MAX_RUN_MS / 60_000;
if (!(maxArg >= 1 && maxArg <= MAX_RUN_MS / 60_000)) refuse("--max-minutes must be 1 to 15");
const chosen = args.includes("--symbols") ? [...new Set((value("--symbols") ?? "").split(",").map((x) => x.trim().toUpperCase()).filter(Boolean))] : null;
if (chosen !== null && (chosen.length < 1 || chosen.length > 6 || chosen.some((x) => !/^[A-Z]{1,5}$/.test(x)))) refuse("--symbols takes 1 to 6 symbols, comma separated");
// --trials KC: the option C trial alone (KC in trail-trials-core.mjs). Without --trials, the trailing-stop plan runs as before. Nothing else is taken.
const trials = args.includes("--trials") ? value("--trials") : null;
if (args.includes("--trials") && trials !== "KC") refuse("--trials takes KC (the option C trial); leave it out for the trailing-stop plan");
// The paths first (by their real places, links followed), then whether --out already holds a run; neither needs the checkout.
const realOf = (p) => {
  try {
    return realpathSync(p);
  } catch {
    return null;
  }
};
try {
  if (lstatSync(out).isSymbolicLink()) refuse("--out is a link; give a plain new file");
} catch {
  // no such file: the usual case
}
const outFolder = realOf(dirname(out));
if (!outFolder) refuse("--out's folder does not exist");
const outReal = join(outFolder, basename(out));
const inside = (folder) => Boolean(folder) && (outReal + sep).startsWith(folder + sep);
const realDir = realOf(dir);
if (inside(realDir) || (realDir?.endsWith(join(sep, "stacks", "cyrus")) && inside(realOf(join(realDir, "..", "..")))) || outReal.includes("/Projects/sib-tech/")) refuse("--out must be outside the repo");
if (existsSync(out)) {
  const { rows, problems } = readRecord();
  if (rows.length || problems.length) refuse("--out already holds a run; give a new file");
}
if (existsSync(`${dir}/.env.local`)) refuse("the checkout holds a key file");
const root = (spawnSync("git", ["-C", dir, "rev-parse", "--show-toplevel"], { encoding: "utf8" }).stdout || "").trim();
if (!root) refuse("--dir is not in a git checkout");
if (inside(realOf(root))) refuse("--out must be outside the repo");
const self = toolSelfCheck(import.meta.url, dir, "trail-trials.mjs");
say(`tool: trail-trials.mjs blob ${self.blob.slice(0, 12)} (committed at HEAD: ${self.committed.slice(0, 12)})`);
if (self.problems.length) refuse(self.problems.join("; "));
// The core and the verdicts are imported from beside this file, so they are the checkout's too; their committed copies are checked and printed the same way.
for (const name of ["trail-trials-core.mjs", "trail-trials-judge.mjs"]) {
  const c = toolSelfCheck(new URL(`./${name}`, import.meta.url).href, dir, name);
  say(`with: ${name} blob ${c.blob.slice(0, 12)} (committed at HEAD: ${c.committed.slice(0, 12)})`);
  if (c.problems.length) refuse(c.problems.join("; "));
}
const head = (spawnSync("git", ["-C", dir, "rev-parse", "HEAD"], { encoding: "utf8" }).stdout || "").trim();
const st = spawnSync("git", ["-C", dir, "status", "--porcelain"], { encoding: "utf8" });
if (!head.startsWith(reviewed)) refuse(`checkout is ${head.slice(0, 7)}, not ${reviewed}`);
if (st.status !== 0 || (st.stdout || "").trim() !== "") refuse("checkout not clean");

process.loadEnvFile(KEY_FILE);
const secrets = Object.entries(process.env).filter(([k, v]) => /TOKEN|KEY|SECRET|URL|ID/.test(k) && v && v.length >= 8).map(([, v]) => v.trim());
const scrub = (s) => secrets.reduce((t, k) => t.split(k).join("<redacted>"), String(s ?? ""));
let settings;
try {
  settings = loadSettings(process.env, { requireDatabase: false }); // refuses a key that is not a paper key
} catch (err) {
  refuse(scrub(err.message).slice(0, 200));
}
const H = { "APCA-API-KEY-ID": settings.alpaca.keyId, "APCA-API-SECRET-KEY": settings.alpaca.secretKey };
// One HTTP call, no retry, to Alpaca's paper host or its data host only (requestUrl refuses anything else).
const http = async ({ host, method, path, body, timeoutMs }) => {
  const r = await fetch(requestUrl(host, path), { method, headers: { ...H, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined, redirect: "error", signal: AbortSignal.timeout(timeoutMs) });
  const text = await r.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { text: text.slice(0, 200) };
  }
  const rem = r.headers.get("x-ratelimit-remaining");
  return { status: r.status, json, remaining: rem === null ? null : Number(rem) };
};
const pg = createRequire("/Users/mtbanta/Projects/sib-tech/stacks/cyrus/package.json")("pg");
async function readDb() {
  const db = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 5_000, query_timeout: 5_000 });
  db.on("error", () => undefined); // a dropped connection must not end the process in the middle of a trial
  await db.connect();
  try {
    await db.query("begin transaction read only");
    const day = (await db.query("select is_trading_day, phases, limits, day_start_equity from trading_days where trade_date = $1", [date])).rows[0] ?? null;
    const stop = (await db.query("select value from control where key = 'stop_flag'")).rows[0]?.value ?? null;
    // The worker stores this event when the daily loss stop fires (src/risk.ts); the day is the New York one.
    const lossStopEvents = (await db.query("select count(*)::int as n from events where event = 'daily_loss_stop' and at >= ($1::date::timestamp at time zone 'America/New_York') and at < (($1::date + 1)::timestamp at time zone 'America/New_York')", [date])).rows[0]?.n ?? null;
    // Entered: the entry filled.
    const traded = (await db.query("select symbol, count(*)::int as n, max(reference_price)::float as px from orders where trade_date = $1 and (status = 'filled' or filled_qty > 0) group by symbol order by n desc limit 40", [date])).rows;
    await db.query("rollback");
    return { day, stop, lossStopEvents, traded };
  } finally {
    await Promise.race([db.end().catch(() => undefined), new Promise((r) => setTimeout(r, 2_000))]);
  }
}
const facts = {
  nyDate: (t) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t)),
  central: (t) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    return { hour: Number(p.hour), minute: Number(p.minute) };
  },
};
const runner = new TrailRunner({
  http,
  clock: { now: () => Date.now(), sleep: (n) => new Promise((r) => setTimeout(r, n)) },
  readDb,
  facts,
  record: (row) => appendFileSync(out, scrub(JSON.stringify({ at: new Date().toISOString(), checkout: head.slice(0, 7), ...row })) + "\n"),
  say: (m) => say(scrub(m)),
  scrub,
  date,
  maxMs: maxArg * 60_000,
  chosen,
  trials,
});
for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(sig, () => runner.stop(`interrupted (${sig})`));
try {
  const r = await runner.run({ checkOnly: args.includes("--check-only") });
  if (r.refused) refuse(r.refused.join("; "));
  say(`done; records in ${out}`);
  process.exit(r.notFlat || r.surprise || r.broken ? 3 : 0);
} catch (err) {
  say(`stopped by an error: ${scrub(err?.message ?? "").slice(0, 200)}`);
  process.exit(3);
}
