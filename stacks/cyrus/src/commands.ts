// Commands from Michael's phone, read from the command channel. Only the owner's messages in the stack's own
// command channel count. Commands: help, status, stop, resume, flatten, limits, approve, and the four limit
// overrules. The stop flag is stored in the database, and the gate reads it before every order.
import type { Broker } from "./broker.ts";
import type { DiscordBot, DiscordMessage } from "./discord-bot.ts";
import { isOwnerCommand } from "./discord-bot.ts";
import type { Settings } from "./config.ts";
import { LIMITS_HELP, decideLimits, decideLoad, limitLines, parseCommand, type HelpTopic, type NextSessionFinder } from "./morning.ts";
import { AFTERNOON_FLAT_PHASE, AFTERNOON_PAUSE_REASON, LOAD_AFTERNOON_ENDED_EARLY_PHASE, LOAD_AFTERNOON_PHASE, LOAD_AFTERNOON_PREVIOUS_PHASE, LOAD_MAX_POSITION_USD, LOAD_PHASE, afternoonCloseoutPending, afternoonLoadStart, afternoonLoadWindow, afternoonMayStartAgain, afternoonLoadExits, beforeLoadWindow, DEFAULT_LOAD_EXITS, exitsInWords, formatLoadExits, inAfternoonLoad, isLoadDay, LOAD_AFTERNOON_EXITS_PHASE, loadLine, loadState, loadWindow, loadWindowRules, type LoadExits } from "./load-mode.ts";
import type { Liquidator, Say } from "./sells.ts";
import { inRequestScope } from "./request-scope.ts";
import { EXIT_PAIR_PHASE, exitPairOn } from "./exit-pair.ts";
import { TRAIL_CAPPED, TRAIL_PHASE, TRAIL_UNCAPPED_PHASE, UNCAPPED_TAKE_PCT, formatTrail, nextSpans, storedTrail, trailExplained, trailInWords, trailLine, trailUsed, uncappedLeft, type TrailSettings } from "./trail.ts";
import { BRACKET_PHASE, DEFAULT_BRACKET_IN_WORDS, bracketInWords, bracketLine, decideBracket, decideBracketDefault, storedBracket } from "./bracket.ts";
import { CAPPED_DEFAULT_PCT, CAPPED_PHASE, cappedNextReply, cappedNotStoredReply, cappedOnRefusal, cappedReply, cappedStatusLine, cappedSwitchedOffWords, cappedTakeRoom, cappedWillApply, formatCapped, pctWords, storedCapped } from "./capped.ts";
import { R1_PHASE, r1NextReply, r1NotStoredReply, r1On, r1Reply, r1StatusLine, r1StatusReply } from "./r1.ts";
import { CONTROL_COMMAND_CURSOR, CONTROL_NOT_FLAT, CONTROL_STOP, isLossStop, ownerStopOver, clearPhases, setPhase, type DayRecord, type NotFlatState, type OrderRecord, type StopFlag, type Store } from "./store.ts";
import { MAX_TRADES_PER_MINUTE, MAX_TRADES_PER_MINUTE_LOAD_DAY, MIN_MINUTES_BEFORE_CLOSE, describeLimits, type LimitName } from "./limits.ts";
import { firstEntryAt, firstEntryMinutes, laterListWritten } from "./first-entry.ts";
import { holdPhase, listHoldOn, listHoldState, writtenPhase, type ListChances } from "./list-hold.ts";
import { rescreenPhase } from "./rescreen.ts";
import { addMinutes, centralClock, dayWord, etDate, sessionPhase } from "./time.ts";
import { blockedNext, goRefusal, lossPast, middayFlat, middayTimes, readHold, readPause, resumedByText, setHold, updatePause, type MiddayPause } from "./midday.ts";
import { firstListEmpty, flatNextLine, heldForSecondTime, pauseGoRefusal, pauseNoListRefusal } from "./pause-list.ts";
import { MIDDAY2_PHASE, MIDDAY2_SKIPPED_PHASE, closeoutName, currentPause, holdTarget, middayPauseTimes, midday2Flat, pauseFlat, readPause2, secondCloseoutPending, secondPauseAt, secondPauseSkipWhy, type PauseNo } from "./midday.ts";
import { clockWords } from "./config.ts";
import { daySummary, settingLines, type LineOutcomes } from "./day-summary.ts";
import { skipWordsExplained } from "./after-open.ts";
import { PRESETS } from "./shadow-watch.ts";
import { isShort } from "./short-watch.ts";

export type CommandBot = Pick<DiscordBot, "post" | "latestCommandMessageId" | "commandMessagesAfter">;

export interface CommandDeps {
  settings: Settings;
  store: Store;
  // Entry 240: the name of a pause that is in force in memory only, because the database did not answer; null when there is none.
  pauseNotSaved?: () => string | null;
  broker: Broker;
  bot: CommandBot;
  liquidator: Liquidator;
  now: () => Date;
  // Finds the next trading day that has not opened yet: the day approvals and limit changes apply to.
  sessions: NextSessionFinder;
  // Extra status lines the worker knows (stream state, last price time). Optional.
  extraStatus?: () => Promise<string[]>;
  log?: (event: string, data?: Record<string, unknown>) => void;
  // `load afternoon` on a normal morning: starts the cheap-symbol screen and the price feed switch in the background (it can take
  // minutes, and the main loop must keep reading commands). The worker calls finishAfternoonLoad in a later pass, after that pass has
  // read commands, so a `stop` or `go` sent meanwhile is seen first (group 1 review, round 1). False if one is already running.
  // Returns "finishing" when an earlier screen was cancelled and is still running (fix of 2026-11-12).
  // `route`: how the command was accepted, the mid-day pause ("pause") or Michael's own stop ("stop", ruling E of 2026-11-12). The
  // screen switches the list, and the window starts, only while the same route still holds.
  afternoonScreen?: (date: string, route: "pause" | "stop", exits?: LoadExits) => boolean | "finishing";
  // Michael's approval of 2026-11-11 (after round 2): a `stop`, `flatten` or `go` handled while that screen is running or done but not
  // yet decided cancels the pending window (what Michael can do next: screenCancelledLine). True if one was pending.
  cancelAfternoonScreen?: (date: string) => boolean | "switched";
  // `load afternoon` was built but switched OFF in the release of 2026-11-11 (option B). The release of 2026-11-12 fixes group 1's
  // round 3 findings and main.ts switches it on (one line there, `loadAfternoon: true`, turns it off again).
  loadAfternoonEnabled?: boolean;
  // Piece 5: true when the worker has the parts for each pause to build its own list (the worker's pauseListMode, less its day checks:
  // the watch set, the open watch and the pause watches). With LIVE_LIST_TIME "off" (as shipped) nothing reads it.
  pauseLists?: boolean;
  // Michael's request of 2026-11-18 (group 1, found by the builder before round 1 returned): the day record just written with an afternoon
  // window's start and its stop and take-profit. The worker keeps it as its copy of the day at once, so a print that arrives before the
  // pass reads the day again (while the reply is posted) is priced with this window's values, not an earlier window's.
  dayWritten?: (day: DayRecord) => void;
}

// The reply to `pair on` / `pair off` stored for today (Michael's request of 2026-12-02, wording only): it names the exact trading day the
// switch was stored for, the record of today's Eastern date (`date`), the same record the protection code reads. Only for a trading day
// whose session has not closed (before the open or in session; `pairGoesToToday`): after the close, or on a day with no session, the switch
// goes to the next trading day instead (pairNextReply). On a day that opened with limits undecided the switch is stored but changes nothing,
// and it does not carry over: the reply says so. The reply never calls that day "today" outside its session (group 2, round 1): from
// 11:00 PM Central the Eastern date is already the next day.
export function pairReply(on: boolean, day: DayRecord, date: string, was: boolean, now: Date): string {
  const name = dayWord(date);
  const notCarried = on ? " It does not carry to the next trading day: a `pair on` sent after this day's close is stored for the next trading day." : " Every trading day starts with exit pairs off unless `pair on` was stored for it after the previous close.";
  if (day.status === "lapsed") return `Exit pairs ${on ? "on" : "off"} stored for ${name}, but that day opened with limits undecided, so there is no trading and this changes nothing.${notCarried}`;
  const phase = sessionPhase(day, now);
  const which = phase === "open" ? `today, ${name}` : phase === "before_open" && day.openAt ? `${name} (its session opens at ${centralClock(day.openAt)})` : name;
  return on
    ? `Exit pairs on for ${which}${was ? " (they were already on)" : ""}: leftover shares after a partial take-profit ${phase === "open" ? "now " : ""}get an exit pair (a take-profit at the bracket's own price and the stop, one cancelling the other) instead of a stop alone, so a close-out can move the take-profit to sell. For ${phase === "open" ? "today" : "that day"} only: off again at the start of the next trading day, or with \`pair off\`.`
    : `Exit pairs off for ${which}${was ? "" : "; they were not on"}: leftover shares get a stop alone again. Pairs already placed stay as they are and are still moved at a close-out.`;
}

// Michael's request of 2026-12-02 (night): `pair on` / `pair off` goes to today's record only on a trading day whose session has not closed
// (before the open or in session, as before). The close is the record's own close time, from Alpaca's calendar, so an early close counts.
// A trading day kept without session times is treated as before (today).
export function pairGoesToToday(day: DayRecord | null, now: Date): day is DayRecord {
  return Boolean(day?.isTradingDay && (day.closeAt === null || now < day.closeAt));
}

// Why a `pair on` / `pair off` goes to the next trading day: today's session has closed, or the date in New York has no session.
export function pairNextWhy(date: string, today: DayRecord | null): string {
  const name = dayWord(date);
  if (!today) return `${name} (the date now in New York) is not set up as a trading day`;
  if (!today.isTradingDay) return `${name} (the date now in New York) is not a trading day`;
  return `${name}'s session has closed`;
}

// The reply to `pair on` / `pair off` stored for the next trading day (Michael's request of 2026-12-02, night): it names that day and
// says the switch was stored for it. `why` is pairNextWhy's text, or "" when the next trading day is the date in New York itself.
export function pairNextReply(on: boolean, nextDate: string, openAt: Date | null, why: string, was: boolean): string {
  const name = dayWord(nextDate);
  const opens = openAt ? ` (its session opens at ${centralClock(openAt)})` : "";
  const head = `Exit pairs ${on ? "on" : "off"} stored for ${name}, the next trading day${opens}${why ? `, because ${why}` : ""}`;
  return on
    ? `${head}${was ? "; they were already on for that day" : ""}. That day, leftover shares after a partial take-profit get an exit pair (a take-profit at the bracket's own price and the stop, one cancelling the other) instead of a stop alone, so a close-out can move the take-profit to sell. For that day only: off again at the start of the trading day after it, or with \`pair off\`.`
    : `${head}${was ? "; the `pair on` stored for that day is cleared" : "; they were not on for that day"}. That day, leftover shares get a stop alone.`;
}

// Nothing stored for the next trading day: its record does not exist yet (before the evening limits post), it is not a trading day in the
// records, or the calendar could not be read (`nextDate` null).
export function pairNotStoredReply(on: boolean, nextDate: string | null, why: string, reason: "no_record" | "not_trading_day" | "calendar"): string {
  const word = `pair ${on ? "on" : "off"}`;
  const lead = `Nothing was stored: ${why ? `${why}, so ` : ""}\`${word}\` is for the next trading day`;
  if (reason === "calendar" || nextDate === null) return `${lead}, and I cannot read that day from Alpaca's calendar. Send \`${word}\` again in a few minutes, or on the morning of the trading day.`;
  if (reason === "not_trading_day") return `${lead}, ${dayWord(nextDate)}, and my record of that day says it is not a trading day. Send \`${word}\` on the morning of the trading day.`;
  return `${lead}, ${dayWord(nextDate)}, and there is no limits request for that day yet. I post it after the market closes; send \`${word}\` again after that post.`;
}

// Why `trail on` cannot be switched on for a day, in words (empty: it can). The rules of 2026-11-30, judged on the record it would be written to
// (Michael's item 1 of 2026-12-11, evening: "Its existing rules carry over to the stored day"). `which` names the day in the bracket reason
// ("today" keeps the day path's words as they were).
export function trailOnRefusals(day: DayRecord, s: TrailSettings, which: string): string[] {
  const b = storedBracket(day);
  const why: string[] = [];
  if (isLoadDay(day)) why.push("it is a load day, and trailing is for normal days only");
  if (!s.uncapped && !TRAIL_CAPPED.on) why.push("only `trail on uncapped` can be switched on until a real partial fill of a take-profit has been seen after a raise");
  if (!b) why.push(`no \`bracket stop X% take Y%\` is set for ${which}, and trailing needs it (its stop percent is the default distance, and with the default take-profit of 0.25% the price never gains enough); a bracket is set before \`Armed\``);
  const take = s.uncapped ? UNCAPPED_TAKE_PCT : (b?.takePct ?? Infinity);
  if (!(take > s.startPct)) why.push(`the take-profit (${take}%) is not above the start (${s.startPct}%), so no stop would ever be raised`);
  return why;
}

const nextDayHead = (nextDate: string, openAt: Date | null, why: string): string => `${dayWord(nextDate)}, the next trading day${openAt ? ` (its session opens at ${centralClock(openAt)})` : ""}${why ? `, because ${why}` : ""}`;

// The day named before its session opens (Michael's answer of 2026-12-11, evening, on group 2's round 3 finding).
const dayHead = (date: string, openAt: Date | null): string => `${dayWord(date)}${openAt ? ` (its session opens at ${centralClock(openAt)})` : ""}`;

// The reply to `trail on uncapped` stored for a day whose session has not opened (Michael's item 1 of 2026-12-11, evening): the next trading
// day after the close (`head` from nextDayHead), or the day itself before its open (`head` from dayHead).
export function trailOnStoredReply(s: TrailSettings, b: { stopPct: number; takePct: number }, head: string, was: boolean): string {
  return `Trailing on stored for ${head}${was ? " (it was already stored for that day)" : ""}: ${trailInWords(s, b.stopPct)}.${s.uncapped ? ` That day, entries get a take-profit ${UNCAPPED_TAKE_PCT}% away instead of ${b.takePct}%; only uncapped entries are trailed.` : ""} ${trailExplained(s, b.stopPct)} ${RAISES_PAUSE} Not in a load window, and not used if that day becomes a load day. For that day only: off again at the start of the trading day after it, or with \`trail off\` at any time before that day's close.`;
}

// The reply to `trail off` that cleared the switch stored for a day whose session has not opened.
export function trailOffClearedReply(head: string): string {
  return `Trailing cleared for ${head}: the \`trail on\` stored for that day is removed, so that day starts with trailing off and entries get the bracket's own take-profit.`;
}

// `trail off` with nothing stored for a day whose session has not opened: nothing is written.
export function trailOffNothingReply(head: string): string {
  return `Nothing was stored for ${head}: trailing was not on for that day, so \`trail off\` changes nothing.`;
}

// Nothing stored for the next trading day (the cases of pairNotStoredReply, in the same words).
// `word` is the command as sent (`trail on uncapped`, `trail on` or `trail off`; group 2, round 1: never a command that would be refused).
export function trailNotStoredReply(word: string, nextDate: string | null, why: string, reason: "no_record" | "not_trading_day" | "calendar"): string {
  const lead = `Nothing was stored: ${why ? `${why}, so ` : ""}\`${word}\` is for the next trading day`;
  if (reason === "calendar" || nextDate === null) return `${lead}, and I cannot read that day from Alpaca's calendar. Send \`${word}\` again in a few minutes, or on the morning of the trading day.`;
  if (reason === "not_trading_day") return `${lead}, ${dayWord(nextDate)}, and my record of that day says it is not a trading day. Send \`${word}\` on the morning of the trading day.`;
  return `${lead}, ${dayWord(nextDate)}, and there is no limits request for that day yet. I post it after the market closes; send \`${word}\` again after that post.`;
}

// Why `load afternoon` cannot start now, or null (Michael's standing requirement of 2026-11-11): today has a mid-day cycle, is approved
// and armed, the window was not started already, it is before 1:30 PM Central (or the last entry if earlier), the mid-day pause is on
// and its close-out finished flat, no stop is on, the not-flat flag is off, and Alpaca shows no positions and no open orders.
// Michael's ruling of 2026-11-12 (afternoon): it is also accepted while the account is flat and a plain stop flag is on (his `stop` or
// `flatten`, never the daily loss stop), after the mid-day close-out finished flat and before 1:30 PM, whether or not the pause is
// still on; it then clears the stop and starts the window (startAfternoonWindow).
// Michael's request A of 2026-12-06 (design point 7): "the mid-day pause" is read as "a mid-day pause": `pause` is the current pause
// (currentPause) and `pauseNo` says which (absent: the first, as before), so the pause route is accepted at either pause once its own
// close-out has finished flat.
export function loadAfternoonRefusal(o: { day: DayRecord | null; now: Date; pause: MiddayPause | null; pauseNo?: PauseNo; stop: StopFlag | null; notFlat: NotFlatState | null; positions: number | null; openOrders: number | null; equity?: number | null }): string | null {
  const times = o.day ? middayTimes(o.day) : null;
  if (!o.day || !times) return "there is no mid-day cycle today";
  if (o.day.status !== "approved" || !o.day.phases.armed) return "today is not approved and armed";
  // Michael's request of 2026-11-17: once a day, unless his own stop or flatten ended the window early (then it may start again).
  if (afternoonLoadStart(o.day) && !afternoonMayStartAgain(o.day)) return "the afternoon load window was already started today, and only your `stop` or `flatten` during it lets it start again";
  // Group 1, round 1: never while the earlier window's close-out has not finished flat (as for `go`), so that close-out cannot mark the
  // second window flat or sell its entries.
  if (afternoonCloseoutPending(o.day, o.now)) return "the close-out after the afternoon load window has not finished flat yet";
  if (o.now >= times.resumeUntil) return `it is ${centralClock(times.resumeUntil)} or later (\`load afternoon\` is accepted only before then)`;
  const n = o.pauseNo ?? 1;
  // Round 2 of 2026-12-06 (G1-1): never while the second close-out is due or running (from the second pause's time, before its record is
  // written, until it has finished flat), by either route, as the first close-out's flat mark already makes it for the first pause.
  if (n === 1 && secondCloseoutPending(o.day, o.now, o.pause, null, afternoonLoadStart(o.day) !== null)) return "the second mid-day close-out has not finished flat yet";
  if (plainStop(o.stop)) {
    // Round 2 of 2026-12-06 (G1-1): the current pause's own flat mark (the first pause's words unchanged).
    if (!pauseFlat(o.day, n)) return `${closeoutName(n)} has not finished flat yet`;
    // Group 1, round 1 of the night release ("never the daily loss stop"): since entry 227 (2026-12-22) a `stop` after today's loss stop keeps
    // its reason, so this route is not reached then; a loss past the limit after his own `stop` is still possible, so the loss itself is checked (the account's equity, read with the positions; `undefined` only in the pure tests).
    if (o.equity === null) return "I could not read the account";
    if (o.equity !== undefined && lossPast(o.day, o.equity)) return "today's loss is past the daily loss stop";
  } else {
    const go = goRefusal({ hasCycle: true, pause: o.pause, flat: pauseFlat(o.day, n), stop: o.stop, n });
    if (go) return go;
  }
  if (o.notFlat?.on) return "the account was not flat after the last close-out";
  if (o.positions === null || o.openOrders === null) return "I could not read Alpaca's positions and open orders";
  if (o.positions !== 0) return `Alpaca shows ${o.positions} position(s)`;
  if (o.openOrders !== 0) return `Alpaca shows ${o.openOrders} open order(s)`;
  return null;
}

// A stop flag set by Michael (`stop` or `flatten`), not the daily loss stop.
export function plainStop(stop: StopFlag | null | undefined): boolean {
  return Boolean(stop?.on && !stop.reason.startsWith("daily loss stop"));
}

// Fix of 2026-11-12 (group 2, round 3, and group 2 rounds 1 and 2 of 2026-11-12): a failed afternoon load window's last sentence
// depends on why it failed, and never repeats what the line already says (`why`). Every branch is true in every state that reaches
// it (the list is in the release log):
//  - the daily loss stop: no more trading today (a `resume` is undone within about 5 seconds, goRefusal);
//  - the pause unknown (not readable, or no record): `status`;
//  - past the last entry: no entries are left today;
//  - a plain stop, still paused: `resume`, then `go`; a plain stop, the pause over: `resume` alone;
//  - the pause over: trading has already resumed;
//  - still paused, no stop: `go` resumes a normal afternoon (a pending screen means the account was flat).
export function afternoonFailureTail(stop: StopFlag | null, pause: MiddayPause | null | undefined, why = "", lastEntryPassed = false): string {
  if (stop?.on && stop.reason.startsWith("daily loss stop")) return /daily loss stop/.test(why) ? "There is no more trading today." : "The daily loss stop is in force, so there is no more trading today.";
  if (!pause) return "Send `status` to see what is allowed now.";
  if (lastEntryPassed) return /no entries are left/i.test(why) ? "" : "No entries are left today.";
  const named = /stop flag is on/.test(why);
  if (stop?.on && pause.on) return named ? "Send `resume`, then `go`, for a normal afternoon." : "The stop flag is on: send `resume`, then `go`, for a normal afternoon.";
  if (stop?.on) return named ? "Send `resume` to trade a normal afternoon." : "The stop flag is on: send `resume` to trade a normal afternoon.";
  if (!pause.on) return /already resumed/.test(why) ? "" : "Trading has already resumed.";
  return "Still paused; `go` resumes a normal afternoon.";
}

// Michael's answer 6 of 2026-11-11 (night): `load afternoon` sent while a cancelled screen is still finishing.
// Group 1, round 1 of 2026-11-12 (wording): true whether the earlier screen was cancelled or failed.
export const SCREEN_STILL_FINISHING = "The earlier screen is still finishing. Send `load afternoon` again in a minute or two.";

// Said when a `stop`, `flatten` or `go` cancels a pending afternoon load window.
// Group 1, round 1 of 2026-11-12 (wording): the same cancel once the screen had already switched the live list.
export const SCREEN_CANCELLED_SWITCHED = "The afternoon load window is cancelled: it will not start. Its screen had already switched the live list to the cheap names, so they stay live, and any trading on them uses today's normal limits (not the window's).";
export const SCREEN_CANCELLED = "The afternoon load window is cancelled (its cheap-symbol screen had not finished): it will not start, and the live list stays as it is.";
// Group 2, rounds 1 and 2 of 2026-11-12: what Michael can do next depends on the command that cancelled the window and its result.
// Since Michael's ruling E (2026-11-12, night release), `load afternoon` is also accepted with his own stop on (flat, before 1:30 PM),
// whether or not the pause is still on, so (group 2, round 1 of the night release):
//  - `go` that resumed trading, or a `go` refused because the pause had ended: trading runs normally; to start the window instead,
//    `stop` (or `flatten`), then `load afternoon` once flat;
//  - the daily loss stop (a refused `go` names it already; after `stop` or `flatten` it is said): no more trading today;
//  - a `go` refused for a plain stop, or `stop` or `flatten`: send `load afternoon` again once flat;
//  - once its time has passed: that it is no longer accepted today;
//  - any other refusal: `status` (never the advice to send it again).
// `ownStop`: Michael's own stop is on (a refused `go` then checks the pause first, so its reason may say trading resumed); `lastEntryPassed`:
// no entries are left today (the `go` reply already said so) (group 2, round 2 of the night release).
export function screenCancelledLine(switched: boolean | "switched", after: "go-resumed" | "go-refused" | "stop", o: { lossStop: boolean; why?: string; tooLate?: boolean; ownStop?: boolean; lastEntryPassed?: boolean }): string {
  const base = switched === "switched" ? SCREEN_CANCELLED_SWITCHED : SCREEN_CANCELLED;
  const tooLate = "`load afternoon` is no longer accepted today (its time has passed).";
  const pauseOver = o.tooLate ? `Trading has resumed normally; ${tooLate}` : "Trading has resumed normally. To start the window instead, send `stop` (or `flatten`), then `load afternoon` once flat (accepted until 1:30 PM CT, or the last entry if earlier).";
  // Group 2, rounds 1 and 2 of 2026-11-18: the stop and take-profit given with the cancelled line are not kept, so the line says how to give
  // them, as the whole line (`stop 5 take 3` alone would be read as the `stop` command).
  const tryAgain = o.tooLate ? tooLate : "To try again, send `load afternoon` again once the account is flat (accepted until 1:30 PM CT, or the last entry if earlier); for other values than the defaults, send the whole line, for example `load afternoon stop 5 take 3`.";
  const why = o.why ?? "";
  let next: string;
  if (after === "go-resumed") next = o.lastEntryPassed ? "" : pauseOver;
  else if (o.ownStop && !o.lossStop) next = tryAgain;
  else if (o.lossStop) next = /daily loss stop/.test(why) ? "There is no more trading today." : "The daily loss stop is in force, so there is no more trading today.";
  else if (after === "stop") next = tryAgain;
  else if (/already resumed|not paused/.test(why)) next = pauseOver;
  else if (/stop flag is on/.test(why)) next = tryAgain;
  else next = "Send `status` to see what is allowed now.";
  return next ? `${base} ${next}` : base;
}

// The `status` line for the afternoon load window (group 2 review, round 1).
export function afternoonStatusLine(day: DayRecord, now: Date, pause: MiddayPause | null, closeoutMinutes: number): string {
  const w = afternoonLoadWindow(day)!;
  // Michael's request of 2026-11-18: the window's own stop and take-profit are shown while it is on and after it.
  const exits = exitsInWords(afternoonLoadExits(day));
  // (Michael's answer of 2026-12-14, before 9:03 AM CT, words only: shortened so the longest `status` leaves 200 characters free.)
  if (inAfternoonLoad(day, now)) return `Afternoon load window: on, ${centralClock(w.start).replace(/ CT$/, "")} to ${centralClock(w.end)}, then a close-out to flat and entries paused; 1 share churn, ${exits}, at most ${LOAD_MAX_POSITION_USD} dollars a position, up to ${MAX_TRADES_PER_MINUTE_LOAD_DAY} orders a minute`;
  if (now < w.start) return "";
  // Group 2, round 1: true in each state after the window: the close-out flat, still selling, or overtaken by the regular close-out;
  // entries paused, or trading resumed by a later `go`.
  const closeoutAt = day.closeAt ? addMinutes(day.closeAt, -closeoutMinutes) : null;
  // (Michael's answer of 2026-12-14, before 9:03 AM CT, words only: this line shortened too, the same states.)
  const closeTxt = day.phases[AFTERNOON_FLAT_PHASE] ? "close-out flat" : closeoutAt && now >= closeoutAt ? "close-out not flat when the regular close-out took over" : "close-out still selling";
  const resumedAfter = !pause?.on && pause?.resumedAt && Date.parse(pause.resumedAt) >= w.end.getTime() ? pause : null;
  const state = resumedAfter ? `trading resumed at ${centralClock(new Date(resumedAfter.resumedAt!))} (${resumedByText(resumedAfter.resumedBy)})` : "entries paused";
  return `Afternoon load window: ran ${centralClock(w.start).replace(/ CT$/, "")} to ${centralClock(w.end)} (${exits}); ${closeTxt}, ${state}`;
}

const RAISES_PAUSE = "No stop is raised while a stop flag is on; raises come back after `resume` (the first may be up to 60 seconds later).";
export const LOAD_AFTERNOON_HELP = "`load afternoon` while flat, during a mid-day pause or after `stop` or `flatten`, which it clears, before 1:30 PM CT (or the last entry, if earlier): a load window of at most 30 minutes (1 share churn, 75 dollars a position, up to 150 orders a minute even above today's approved limit), then entries pause and a close-out sells to flat. `load afternoon stop 5 take 3`: that window only (stop 2 to 10 cents, take 1 to 10; default 2, 1). On a normal morning the cheap-symbol screen runs first (a few minutes; `stop`, `flatten` or `go` meanwhile cancels it: after `stop` or `flatten` send `load afternoon` again, after a `go` first `stop` or `flatten`).";
const LOAD_AFTERNOON_OFF_HELP = "`load afternoon` is switched off in this release while a fix to it is finished; it changes nothing.";
export const LOAD_AFTERNOON_OFF = "`load afternoon` is switched off in this release while a fix to it is finished, so nothing changed. `go` still resumes a normal afternoon.";

// The pause times of the settings, in words (one or two pauses; Michael's request A of 2026-12-06).
const pauseClocks = (): string => {
  const t = middayPauseTimes();
  return t.second === null ? clockWords(t.first) : `${clockWords(t.first)} and ${clockWords(t.second)}`;
};
export function helpText(): string {
  const pauses = pauseClocks();
  return [
  "**Commands** (only you, only here)",
  "`status` what the stack is doing",
  // Entry 234 (2026-12-22): not once the daily loss stop has fired, which stays in charge and keeps selling (entry 227); the `stop` reply says it in full.
  "`stop` no new entries, unfilled ones cancelled; positions keep their stops to the close-out, unless the daily loss stop fired",
  "`resume` clears the stop (approved limits are still needed)",
  "`flatten` stop, then sell everything now",
  "`limits` today's limits",
  "`approve` or `approve cap` accept the next trading day's limits; `position 1500`, `loss 150`, `trades 20`, `cap 2` change one",
  `\`go\` end a mid-day pause (at ${pauses}) once its close-out is flat; \`hold\` no automatic resume after a deploy`,
  "`pair on`/`pair off` exit pairs, `trail on uncapped`/`trail off`, `capped on`/`capped off` entries, `r1 on`/`r1 off`: one day",
  "`bracket stop 1% take 2%`/`bracket default` exits, before `Armed`",
  "`load on`/`load off` make the next trading day a load day or a normal day",
  "`load afternoon` a load window of at most 30 minutes (`help afternoon`)",
  "Several commands: one per line.",
  `\`help <topic>\` explains one: ${HELP_SHOWN.join(", ")}.`,
  ].join("\n");
}
// The topics `help` names (the others give the words of `approve`).
const HELP_SHOWN = ["approve", "limits", "pause", "list", "summary", "load", "afternoon", "bracket", "pair", "capped", "trail", "r1"] as const;

// The lines of `help` that moved to `help approve`, `help pause` and `help load` on 2026-12-23, word for word.
const HELP_APPROVE_LINE = "`approve` or `approve cap` accept the next trading day's limits; `position 1500`, `loss 150`, `trades 20`, `cap 2` change one (`trades` is orders a minute, 1 to 100, or up to 150 on a load day: send `load on` first, or in the same message). Until the `Armed` message 5 minutes before the open you can change any limit; after it only tighten (lower) a limit, until the evening post.";
const helpGoLine = (pauses: string): string => `\`go\` end a mid-day pause (at ${pauses}) once its close-out is flat. \`hold\` no automatic resume after a deploy in the current or next pause (that resume ends at 1:30 PM CT, or the last entry if earlier).`;
const HELP_LOAD_LINE = "`load on` / `load off` make the next trading day a load day or a normal day; `load on` until the morning screen, 15 minutes before the open (8:15 AM CT); after `Armed` only `load off`.";

// ---- `help <command>` (Michael's messaging fix of 2026-12-17, night: "The long explanations move to `help <command>` (for example `help
// capped`), word for word, so nothing is lost.") ----
//
// Each topic gives the full words the confirmation of that command used to carry, produced by the SAME functions the replies used (pairReply,
// cappedReply, trailOnStoredReply, decideLoad, limitsListFor, ...), so they are word for word. They are written for an example day and then
// made general: the day's name is shown as <day>, the day the command was sent (in "because ...") as <the day it was sent>, and the open time as
// <open time>. Values are the defaults and the examples of `help` (bracket stop 1%, take-profit 2%; cushion 0.2%; trail distance from the
// bracket, start 0.5%, step 0.25%). Each case is labelled; a sentence already shown in an earlier case of the topic is not repeated.

// The words of the in-session `trail on` and `trail off` replies as v78 gave them (with no state: not "already on", nothing left over).
export function trailOnTodayWords(s: TrailSettings, b: { stopPct: number; takePct: number }): string {
  return `Trailing on for today: ${trailInWords(s, b.stopPct)}.${s.uncapped ? ` Entries sent from now on get a take-profit ${UNCAPPED_TAKE_PCT}% away instead of ${b.takePct}%; only uncapped entries are trailed.` : ""} ${trailExplained(s, b.stopPct)} ${RAISES_PAUSE} Not in a load window. Off again at the start of the next trading day, or with \`trail off\`.`;
}
export const TRAIL_OFF_TODAY_WORDS = "Trailing off for today: no more raises, and new entries get the bracket's own take-profit. Stops already raised stay where they are. A later `trail on uncapped` today trails them again from where their stops stand.";
// The words of the `bracket stop` and `bracket default` replies as v78 gave them.
export const bracketSetWords = (date: string, b: { stopPct: number; takePct: number }): string => `Bracket for ${dayWord(date)}: ${bracketInWords(b)}, for normal entries that day only.`;
export const bracketDefaultWords = (date: string): string => `Bracket for ${dayWord(date)}: back to the default, ${DEFAULT_BRACKET_IN_WORDS}, for normal entries that day.`;

const EX_DAY = "2026-01-06"; // a Tuesday, shown as <day>
const EX_SENT = "2026-01-05"; // shown as <the day it was sent>
const EX_OPEN = new Date("2026-01-06T14:30:00.000Z"); // 8:30 AM CT, shown as <open time>
const EX_BEFORE = new Date("2026-01-06T13:00:00.000Z"); // before the open (and before Armed)
const EX_IN = new Date("2026-01-06T16:00:00.000Z"); // in the session
const EX_LIMITS = { maxPositionUsd: 250, dailyLossStopUsd: 500, maxTradesPerMinute: 100, borrowingCap: 1 as const };
const exDay = (phases: Record<string, string> = {}, over: Partial<DayRecord> = {}): DayRecord => ({ tradeDate: EX_DAY, isTradingDay: true, openAt: EX_OPEN, closeAt: new Date("2026-01-06T21:00:00.000Z"), status: "approved", dayStartEquity: 20000, suggested: EX_LIMITS, limits: EX_LIMITS, decided: { position: true, loss: true, trades: true, cap: true }, liveList: null, phases: { request: "2026-01-05T21:05:00.000Z", bracket: "stop 1.00 take 2.00", ...phases }, ...over });
const EX_BRACKET = { stopPct: 1, takePct: 2 };
const EX_TRAIL: TrailSettings = { uncapped: true, distancePct: null, startPct: 0.5, stepPct: 0.25 };
const EX_WHY = `${dayWord(EX_SENT)}'s session has closed`;
const generic = (t: string): string => t.replaceAll(dayWord(EX_DAY), "<day>").replaceAll(dayWord(EX_SENT), "<the day it was sent>").replaceAll(EX_SENT, "<date>").replaceAll(centralClock(EX_OPEN), "<open time>");

// The sentences (and list lines) of a text, for the topic's "not repeated" rule. A sentence that starts with what was stored for which day
// ("Capped entries on for <day> ...:", with "from now on" after it, or "That day,") is split into that head and the explanation after it,
// so the explanation is not repeated under each case. The head is the confirmation (the day's summary says what is stored): it is shown with
// its explanation, and left out with it when the explanation was already shown.
// (A colon inside a time, "8:30", is not the head's end.)
const HELP_HEAD = /^((?:Capped entries|Exit pairs|Trailing|R1|Bracket for)(?:[^:]|:(?=\S))*?:(?: from now on)?|That day,)\s+(?=\S)/;
// A list (several lines, as the limits list) is taken line by line, each line whole.
export function helpPieces(t: string): Array<{ head: string; body: string }> {
  return t
    .split(t.includes("\n") ? "\n" : /(?<=\.)\s+(?=[A-Z`*(<])/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => {
      const m = HELP_HEAD.exec(x);
      return m ? { head: m[1]!, body: x.slice(m[0].length) } : { head: "", body: x };
    });
}

function helpSection(title: string, cases: Array<[string, string]>): string {
  const seen = new Set<string>();
  const out = [title];
  for (const [label, text] of cases) {
    const fresh = helpPieces(generic(text)).filter((p) => !seen.has(p.body));
    fresh.forEach((p) => seen.add(p.body));
    const words = fresh.map((p) => (p.head ? `${p.head} ${p.body}` : p.body));
    // A list (the limits list's lines) keeps one line each.
    if (words.length > 0) out.push(text.includes("\n") ? `${label}:\n${words.join("\n")}` : `${label}: ${words.join(" ")}`);
  }
  return out.join("\n");
}

// What the topics need of this worker's settings (left out: as shipped).
export interface HelpContext {
  loadAfternoon?: boolean;
  pauseLists?: boolean;
  preset?: "conservative" | "aggressive";
}
export function helpTopic(topic: HelpTopic, ctx: HelpContext = {}): string {
  const day = exDay();
  switch (topic) {
    case "approve":
      return ["**help approve**: the limits, and when they can change", ...[...LIMITS_HELP, HELP_APPROVE_LINE].map((l) => `- ${l}`), "`help limits` shows the numbered limits list and the old replies."].join("\n");
    case "afternoon":
      return `**help afternoon**\n${ctx.loadAfternoon ? LOAD_AFTERNOON_HELP : LOAD_AFTERNOON_OFF_HELP}`;
    case "pause": {
      const t = middayTimes(day)!;
      return [
        "**help pause**: the mid-day pauses (times of a full day; earlier on a half day)",
        "- At each pause entries stop and a close-out sells to flat.",
        `- ${flatNextLine({ until: centralClock(t.resumeUntil), last: centralClock(t.lastEntryAt), sameEnd: false, pauseLists: ctx.pauseLists === true })}`,
        `- ${helpGoLine(pauseClocks())}`,
        "- P and L in a pause's summary is the day's so far, from the equity the day started with.",
        "- \"429s\" are Alpaca's answers that too many requests were sent, counted for the day so far.",
      ].join("\n");
    }
    case "list": {
      const p = PRESETS.find((x) => x.name === ctx.preset) ?? PRESETS[0]!;
      const held = (ref: string) => (p.holdMinutes > 0 ? `, and not below ${ref} in the last ${p.holdMinutes} minutes` : "");
      return [
        "**help list**: how a live list is built",
        `- Session 1: names up more than ${p.upPct}% from the open${held("the opening price")}.`,
        `- After a pause: names up more than ${p.upPct}% over the ${p.windowMinutes} minutes before it${held("the window's first price")}.`,
        "- All under the price ceiling, ranked by IEX dollar volume (since the open, or in the window), the largest first.",
        "- The figure after a name is its percent change by that rule (left out when a list was finished after an interruption).",
        "- A list from the daily bars (never with figures): the most heavily traded names at the 8:15 screen or its re-run at a pause; on a load day or in the afternoon load window, cheap ones.",
        "- \"N in, N out\": names new to the list, and names that left it.",
        "**Skipped, in full**",
        ...skipWordsExplained().map((l) => `- ${l}`),
      ].join("\n");
    }
    case "summary":
      return [
        "**help summary**: the daily summary's figures",
        "- Largest results: the 8 symbols with the largest net result, gain or loss.",
        "- Speed: decision to Alpaca accepting the order.",
        "- Fees: estimated regulatory fees for the day (Alpaca charges them on this paper account too, posted that evening): SEC, FINRA TAF and CAT.",
        "- Closed trades: positions sold in full, each counted once however many sales it took.",
        "- Lowest budget: the fewest requests left of Alpaca's 200 a minute, from that day's open to its close.",
        "- Busiest minute: the most entry orders in any 60 seconds.",
        "- Held back: entries held back by the governor, which keeps requests under that limit.",
        "- 429s: rate-limit answers from Alpaca.",
      ].join("\n");
    case "pair":
      return helpSection("**help pair**: `pair on` / `pair off`, exit pairs for one trading day (after the close, the next one).", [
        ["Before the day's open", pairReply(true, day, EX_DAY, false, EX_BEFORE)],
        ["In its session", pairReply(true, day, EX_DAY, false, EX_IN)],
        ["Sent after the close", pairNextReply(true, EX_DAY, EX_OPEN, EX_WHY, false)],
        ["`pair off`", pairReply(false, day, EX_DAY, true, EX_BEFORE)],
        ["`pair off` after the close", pairNextReply(false, EX_DAY, EX_OPEN, EX_WHY, true)],
      ]);
    case "capped": {
      const on = { on: true as const, pct: CAPPED_DEFAULT_PCT };
      return helpSection("**help capped**: `capped on` / `capped on N%` / `capped off`, capped entries for one trading day (after the close, the next one).", [
        ["In its session", cappedReply(on, day, EX_DAY, null, EX_IN)],
        ["Before the day's open", cappedReply(on, day, EX_DAY, null, EX_BEFORE)],
        ["Sent after the close", cappedNextReply(on, EX_DAY, EX_OPEN, EX_WHY, null, EX_BRACKET.takePct)],
        ["With a 1% take-profit", cappedNextReply(on, EX_DAY, EX_OPEN, EX_WHY, null, 1)],
        ["`capped off`", cappedReply({ on: false }, day, EX_DAY, CAPPED_DEFAULT_PCT, EX_BEFORE)],
        ["`capped off` when it was not on", cappedReply({ on: false }, day, EX_DAY, null, EX_BEFORE)],
        ["`capped off` after the close", cappedNextReply({ on: false }, EX_DAY, EX_OPEN, EX_WHY, CAPPED_DEFAULT_PCT)],
      ]);
    }
    case "trail":
      return helpSection("**help trail**: `trail on uncapped` (or with `distance 1% start 0.5% step 0.25%` after it) / `trail off`, for one trading day (after the close, the next one).", [
        ["In its session", trailOnTodayWords(EX_TRAIL, EX_BRACKET)],
        ["Before the day's open, or sent after the close", trailOnStoredReply(EX_TRAIL, EX_BRACKET, nextDayHead(EX_DAY, EX_OPEN, EX_WHY), false)],
        ["`trail off` in its session", TRAIL_OFF_TODAY_WORDS],
        ["`trail off` before the open or after the close", trailOffClearedReply(nextDayHead(EX_DAY, EX_OPEN, EX_WHY))],
      ]);
    case "bracket":
      return helpSection("**help bracket**: `bracket stop 1% take 2%` / `bracket default`, set with the limits, before `Armed`.", [
        ["`bracket stop 1% take 2%`", bracketSetWords(EX_DAY, EX_BRACKET)],
        ["`bracket default`", bracketDefaultWords(EX_DAY)],
      ]);
    case "r1":
      return helpSection("**help r1**: `r1 on` / `r1 off` for one trading day (after the close, the next one); `r1` alone shows it.", [
        ["Before the day's open", r1Reply(true, day, EX_DAY, false, EX_BEFORE)],
        ["In its session", r1Reply(true, day, EX_DAY, false, EX_IN)],
        ["Sent after the close", r1NextReply(true, EX_DAY, EX_OPEN, EX_WHY, false)],
        ["`r1 off`", r1Reply(false, day, EX_DAY, true, EX_BEFORE)],
        ["`r1 off` after the close", r1NextReply(false, EX_DAY, EX_OPEN, EX_WHY, true)],
      ]);
    case "load": {
      const asked = new Date("2026-01-05T22:00:00.000Z");
      const words = (d: DayRecord, on: boolean, now: Date, mode: "edit" | "tighten") => decideLoad(d, on, now, asked, mode).reply.split("\n")[0]!;
      return helpSection("**help load**: `load on` / `load off`, the next trading day a load day or a normal day.", [
        ["When", HELP_LOAD_LINE],
        ["`load on`", words(day, true, EX_BEFORE, "edit")],
        ["`load on` before all four limits are decided", words(exDay({}, { status: "pending" }), true, EX_BEFORE, "edit")],
        ["`load off`", words(day, false, EX_BEFORE, "edit")],
        ["`load off` after the morning screen", words(exDay({ load: "on", screen: "2026-01-06T14:15:00.000Z" }), false, new Date("2026-01-06T14:20:00.000Z"), "edit")],
        ["`load off` after Armed", words(exDay({ load: "on", armed: "2026-01-06T14:25:00.000Z" }), false, EX_IN, "tighten")],
        ["The mode line of the limits list", [loadLine(exDay({ load: "on" })), loadLine(exDay({ load: "ended" })), loadLine(day)].join("\n")],
      ]);
    }
    default: {
      // limits, position, loss, trades, cap: the old one-line replies, and the limits list that ended them.
      const pending = exDay({ bracket: "", trail: "" }, { status: "pending", decided: { position: true }, carried: { position: EX_SENT } });
      const closing = (d: DayRecord, mode: "edit" | "tighten") => limitsListFor(d, mode).split("\n").at(-1)!;
      return helpSection("**help limits** (also `position`, `loss`, `trades`, `cap`): the old replies.", [
        ["`approve`", "approve: all four limits accepted."],
        ["`approve cap` (or `approve position`, `approve loss`, `approve trades`)", "approve cap: accepted."],
        ["`position 1500` (or `loss 150`, `trades 20`, `cap 2`)", "position 1500: noted."],
        ["The limits list, with one limit decided", limitsListFor(pending, "edit")],
        ["All four decided, before Armed", closing(day, "edit")],
        ["All four decided, after Armed", closing(day, "tighten")],
        ["The bracket and trail lines of the list", [bracketLine(day)!, trailLine(exDay({ trail: "on uncapped distance day start 0.50 step 0.25" }))!].join("\n")],
        ["On a load day", [limitLines(exDay({ load: "on" })).split("\n")[2]!, bracketLine(exDay({ load: "on" }))!, trailLine(exDay({ load: "on", trail: "on uncapped distance day start 0.50 step 0.25" }))!].join("\n")],
      ]);
    }
  }
}

// The limits list that ends a reply to a limit or load command (once per message), with a closing line on what it means.
export function limitsListFor(day: DayRecord, mode: "edit" | "tighten"): string {
  const closing =
    day.status === "approved"
      ? mode === "tighten"
        ? "All four decided. The day is armed, so a limit can only be lowered until the next evening post."
        : "All four decided: trading is allowed within these. You can change any of them until the Armed message, 5 minutes before the open."
      : day.status === "pending"
        ? "Not all decided yet: if any limit is still waiting at the open, I will not trade that day."
        : "";
  return [`**${dayWord(day.tradeDate)}** (${day.status}):`, limitLines(day), closing].filter(Boolean).join("\n");
}

// Michael's messaging fix of 2026-12-17 (night): what one line of a message replied, and how it is shown. "plain": the reply of a command
// that sets nothing (as before). The others are marked and kept whole, word for word: "refused" (nothing was stored, or the command was not
// accepted), "nochange" (accepted, but there was nothing to change), "warning" (a caution about what was stored: a setting switched off by
// another, a value lowered, a day that changes nothing, the stop flag on), "note" (what is left over), "unknown" (a line not understood),
// "error" (a command that failed).
export type ReplyKind = "plain" | "refused" | "nochange" | "warning" | "note" | "unknown" | "error";
export interface ReplyItem {
  kind: ReplyKind;
  text: string;
  // The line is a day setting (SETTING_KINDS). A command that sets nothing, sent alone, keeps its reply unmarked, except a refusal (of `go`,
  // `hold` or `load afternoon`), which is always marked (Michael's messaging cleanup of 2026-12-21).
  setting?: boolean;
}

// The commands that set (or try to set) a day setting: their confirmation is the day's summary.
export const SETTING_KINDS: ReadonlySet<string> = new Set(["approve", "set", "bracket", "bracketInvalid", "bracketDefault", "load", "pair", "trail", "trailInvalid", "capped", "cappedInvalid", "r1"]);
export const REPLY_LABEL: Record<Exclude<ReplyKind, "plain">, string> = { refused: "**Refused**", nochange: "**No change**", warning: "**Warning**", note: "**Note**", unknown: "**Not understood**", error: "**Error**" };

// One item of the reply: a plain reply named by its line in a several-line message (as before); a marked one always names its line.
export function replyLine(it: ReplyItem, line: string, multi: boolean): string {
  // A `help <command>` text carries its own heading (`**help capped**: ...`), so it gets no second one.
  if (it.kind === "plain" || (!multi && !it.setting && it.kind !== "refused")) return multi && !it.text.startsWith("**help ") ? `**${line.slice(0, 40)}**: ${it.text}` : it.text;
  const name = line.trim().slice(0, 40).replaceAll("`", "");
  return name ? `${REPLY_LABEL[it.kind]} \`${name}\`: ${it.text}` : `${REPLY_LABEL[it.kind]}: ${it.text}`;
}

// What a message's lines did, for one day's heading (day-summary.ts summaryHeading). `days`: the days each line set (true) or tried to set
// (false). A line that was for another day only does not count here; a refused line that names no day counts for every day shown.
export function lineOutcomes(date: string, slots: readonly ReplyItem[][], days: ReadonlyArray<ReadonlyMap<string, boolean>>, notRead: number): LineOutcomes {
  const o: LineOutcomes = { stored: false, lines: slots.length + notRead, refused: 0, failed: notRead, error: false, settingMissed: notRead > 0, settingError: false };
  slots.forEach((items, i) => {
    const mine = days[i]!;
    if (mine.get(date)) o.stored = true;
    if (mine.size > 0 && !mine.has(date)) return;
    const has = (k: ReplyKind) => items.some((it) => it.kind === k);
    if (has("refused")) o.refused++;
    else if (has("error") || has("unknown")) o.failed++;
    if (has("error")) o.error = true;
    // A line not understood may have been meant as a day setting.
    if (has("unknown") || items.some((it) => it.setting && (it.kind === "refused" || it.kind === "error"))) o.settingMissed = true;
    if (items.some((it) => it.setting && it.kind === "error")) o.settingError = true;
  });
  return o;
}

// Discord's limit for one message.
export const DISCORD_MAX = 2000;

// The over-2,000 policy (Michael's rule 4, "Never shorten a refusal"): the reply is one post whenever it fits in 2,000 characters (every
// normal block does). Only when it would not, it is sent as the fewest posts that each fit, split BETWEEN whole items (the summary first,
// then each line's reply in order), never inside one, so every refusal arrives whole. A single item longer than 2,000 characters on its own
// (none is today) is left to the bot's own split at line breaks (discord.ts splitMessage: consecutive messages, nothing cut).
export function packReply(pieces: readonly string[], max = DISCORD_MAX): string[] {
  const posts: string[] = [];
  let cur = "";
  for (const p of pieces) {
    if (cur !== "" && cur.length + 1 + p.length > max) {
      posts.push(cur);
      cur = p;
    } else cur = cur === "" ? p : `${cur}\n${p}`;
  }
  if (cur !== "") posts.push(cur);
  return posts;
}

// Discord message ids are increasing numbers (snowflakes); true when `a` is later than `b`.
function laterId(a: string, b: string): boolean {
  return a.length !== b.length ? a.length > b.length : a > b;
}

// The first entry time in `status` on an approved normal day (Michael's decision of 2026-12-02; first-entry.ts): when entries may start, not
// when one went out. Nothing on a load day (its own rules apply), and the caller shows it only on an approved day (group 2, round 1: a
// lapsed or pending day has no entries to start).
export function firstEntryStatus(day: DayRecord, setting: number, listMinutes?: number): string {
  const f = firstEntryAt(day, setting, listMinutes);
  if (!f) return "";
  // Decision 1 of 2026-12-14 (wording only): once a later list has replaced the morning's, the morning's first entry note is not shown.
  if (f.afterList && laterListWritten(day)) return "";
  return f.afterList ? `Entries from ${f.clock} today, once the live list is built (${listMinutes} minutes after the open)` : `Entries from ${f.clock} today (${setting} minutes after the open)`;
}

// Piece 3 (B5): LIVE_LIST_TIME in minutes when the after-open list is on ("off", stored as null, gives nothing).
export function liveListMinutes(s: { liveListTime?: number | null }): number | undefined {
  return typeof s.liveListTime === "number" ? s.liveListTime : undefined;
}

// Michael's request of 2026-12-14 (about 8:30 AM CT): `status` shows the after-open settings as this worker has them. They are deploy-time
// settings (fly.toml), read once at the start; a bad value has already fallen back to "off" (config.ts). Words only: nothing here decides
// anything. Where each applies: the shadow watch, approved normal days (shadow-watch.ts); the list time, normal days (worker.ts); the position
// cap, normal days outside an afternoon load window (gate.ts openCapApplies); the list check, every entry (gate.ts). Kept short (Michael's answer
// of 2026-12-14, before 8:47 AM CT: the longest `status` leaves at least 200 characters free): the values only, not where each applies.
// Michael's item of 2026-12-22 (entries 228 and 229): the first-entries gap and the trend preset are named too. The words around them are shorter
// ("minutes after the open", "names" and "(logging only)" went), so `status` keeps the 200 characters free of his answer of 2026-12-14.
export function afterOpenSettingsLine(s: { shadowWatch?: boolean; liveListTime?: number | null; maxOpenPositions?: number | null; listCheck?: boolean; firstEntriesGapSeconds?: number | null; trendPreset?: "conservative" | "aggressive" }): string {
  const shadow = s.shadowWatch === true ? "on" : "off";
  const listTime = typeof s.liveListTime === "number" ? `${s.liveListTime} min` : "off";
  const cap = typeof s.maxOpenPositions === "number" ? String(s.maxOpenPositions) : "off";
  const check = s.listCheck === true ? "on" : "off";
  const gap = typeof s.firstEntriesGapSeconds === "number" ? `${s.firstEntriesGapSeconds} s` : "off";
  return `After the open: shadow watch ${shadow}; list time ${listTime}; position cap ${cap}; list check ${check}; first-entries gap ${gap}; trend preset ${s.trendPreset ?? "conservative"}`;
}

// The pending view's limits in `status` (Michael's answer of 2026-12-14, before 9:03 AM CT, words only: "in the short pending view, each limit
// still shows whether it is decided or waiting (for example "position 250 (waiting)"), since an undecided limit at the open means no trading").
// The evening post (limitLines) is unchanged.
export function pendingLimitsShort(day: Pick<DayRecord, "limits" | "decided">): string {
  const l = day.limits;
  const m = (n: LimitName) => (day.decided[n] ? "decided" : "waiting");
  return `position ${l.maxPositionUsd} dollars (${m("position")}), loss stop ${l.dailyLossStopUsd} dollars (${m("loss")}), ${l.maxTradesPerMinute} orders a minute (${m("trades")}), borrowing cap ${l.borrowingCap} (${m("cap")})`;
}

// The bracket's `status` line (Michael's answer of 2026-12-14, before 8:47 AM CT, words only: shorter than the evening post's "6. bracket:" line,
// bracketLine, which is unchanged). Empty when no bracket is stored (as before: the defaults are not named here).
export function bracketStatusLine(day: Pick<DayRecord, "phases">): string {
  const b = storedBracket(day);
  if (!b) return "";
  return isLoadDay(day) ? `Bracket today: ${bracketInWords(b)}, stored but NOT used: a load day` : `Bracket today: ${bracketInWords(b)} (not in a load window)`;
}

export class CommandProcessor {
  private readonly d: CommandDeps;
  constructor(deps: CommandDeps) {
    this.d = deps;
  }

  // While one owner message is being handled, replies are collected and posted together as one message.
  private readonly pending = new Set<Promise<unknown>>();
  // Resolves when every background flatten started by a command has finished (the tests use it).
  async idle(): Promise<void> {
    while (this.pending.size > 0) await Promise.allSettled([...this.pending]);
  }

  // Michael's messaging fix of 2026-12-17 (night; wording only): each reply of a message's lines is kept with its kind, so the one reply can
  // put the day's summary first, then each line's own words: a plain reply (a command that sets nothing, as before), or a reply marked as
  // refused, no change, a warning, a note, not understood or an error, always word for word.
  private out: ReplyItem[] | null = null;
  private prefix = "";
  // The days a line of this message set, or tried to set (a limit, the bracket, the mode, the exit pair, capped entries, the trail, R1). Each
  // gets the summary of its STORED record once, in the order first touched (normally one day).
  private touched: string[] = [];
  // The days the line being handled set (true) or tried to set (false), for the summary's heading.
  private lineDays = new Map<string, boolean>();
  // The line being handled is a day setting (SETTING_KINDS).
  private lineSetting = false;

  private async say(text: string): Promise<boolean> {
    return this.mark("plain", text);
  }

  private async mark(kind: ReplyKind, text: string): Promise<boolean> {
    if (this.out) {
      this.out.push({ kind, text, setting: this.lineSetting });
      return true;
    }
    return this.d.bot.post("commands", text);
  }

  // A day setting stored for `date` (called after the write): that day's summary is part of the reply.
  private setting(date: string): void {
    this.showList(date);
    this.lineDays.set(date, true);
  }

  // Reads new messages and acts on the owner's. The cursor moves after each message is handled, so a restart
  // never skips a command. A replayed command is harmless: every command is safe to run twice, and limit
  // decisions older than this morning's request are ignored.
  // How many messages the last command read returned (the worker treats a read of Discord's maximum, 50, as possibly incomplete).
  lastReadCount = 0;

  // Item 3 of 2026-11-13 (Michael's retry rule): the last message this process handled. If writing the cursor fails, the next read starts
  // after this one, so no command is run again on every pass (the read itself stays every pass: a `stop` must never wait).
  private handledUpTo: string | null = null;

  async poll(): Promise<number> {
    const stored = await this.d.store.getControl<{ id: string }>(CONTROL_COMMAND_CURSOR);
    const cursor = stored && this.handledUpTo !== null && laterId(this.handledUpTo, stored.id) ? { id: this.handledUpTo } : stored;
    if (!cursor) {
      // First run: start after whatever is already there, never act on history.
      const latest = await this.d.bot.latestCommandMessageId();
      await this.d.store.setControl(CONTROL_COMMAND_CURSOR, { id: latest ?? "0" });
      return 0;
    }
    const messages = await this.d.bot.commandMessagesAfter(cursor.id);
    this.lastReadCount = messages.length;
    let handled = 0;
    for (const m of messages) {
      if (isOwnerCommand(m, this.d.settings)) {
        handled++;
        try {
          await this.handle(m);
        } catch (err) {
          this.d.log?.("command_failed", { error: (err as Error).message });
          await this.say("That command failed. Nothing may have changed, so check `status`.");
        }
      }
      this.handledUpTo = m.id;
      await this.d.store.setControl(CONTROL_COMMAND_CURSOR, { id: m.id });
    }
    return handled;
  }

  // One message can hold several commands, one per line. The whole message gets ONE reply (Michael's messaging fix of 2026-12-17, night):
  //  1. the summary of each day a line set or tried to set (daySummary: one short line per setting, read from the stored record, every limit
  //     named), which is the confirmation of every day setting that was stored (their long explanations moved to `help <command>`);
  //  2. then, in the order of the lines, each line's own reply: a command that sets nothing keeps its reply as before (named by its line in a
  //     several-line message), and anything refused, not understood, a warning, a note or an error is marked and kept whole, word for word.
  // It is ONE post (the 1,800-character chunker that split tonight's reply in two is gone). Only a reply that would pass Discord's 2,000
  // characters goes out as more than one post, split between whole items (packReply), never inside a refusal. What each command DOES is
  // unchanged: the same store writes, broker calls and log rows (test/msg-reply-2026-12-17.test.ts compares them with v78's).
  async handle(m: DiscordMessage): Promise<void> {
    const lines = m.content.split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== "");
    const multi = lines.length > 1;
    // Michael's ruling of 2026-11-06: `load on` / `load off` lines are handled first, so `trades 150` in the same message is judged
    // against the day's mode as that message sets it, whatever the order of the lines.
    // The replies keep the order of the lines as written.
    const isLoadLine = (l: string) => /^load\s+(on|off)$/i.test(l);
    const shown = multi ? lines.slice(0, 20) : [m.content];
    const order = multi ? [...shown.keys()].sort((x, y) => Number(!isLoadLine(shown[x]!)) - Number(!isLoadLine(shown[y]!)) || x - y) : [0];
    const slots: ReplyItem[][] = shown.map(() => []);
    const days: Array<Map<string, boolean>> = shown.map(() => new Map());
    this.out = [];
    this.touched = [];
    const pieces: string[] = [];
    try {
      for (const idx of order) {
        const line = shown[idx]!;
        // Kept for `flatten`'s later "account is flat" message, which names its line in a several-line message as before.
        this.prefix = multi ? `**${line.slice(0, 40)}**: ` : "";
        const mark = this.out.length;
        this.lineDays = days[idx]!;
        try {
          await this.handleLine({ ...m, content: line });
        } catch (err) {
          this.d.log?.("command_failed", { error: (err as Error).message });
          this.out.push({ kind: "error", text: "That command failed. Nothing may have changed, so check `status`.", setting: this.lineSetting });
        }
        slots[idx] = this.out.splice(mark);
      }
      const now = this.d.now();
      for (const date of this.touched) {
        const day = await this.d.store.getDay(date).catch(() => null);
        // A setting stored has no other confirmation, so a summary that cannot be read says so (never an empty reply).
        pieces.push(day ? daySummary(day, now, lineOutcomes(date, slots, days, lines.length > shown.length ? lines.length - shown.length : 0)) : `${REPLY_LABEL.warning}: I could not read ${dayWord(date)} back to show its summary, so check \`status\` or \`limits\`.`);
      }
      slots.forEach((items, i) => items.forEach((it) => pieces.push(replyLine(it, shown[i]!, multi))));
      if (lines.length > shown.length) pieces.push(`${REPLY_LABEL.warning}: I only read the first ${shown.length} lines; ${lines.length - shown.length} more were ignored.`);
    } finally {
      // A failure while the reply was put together still posts what was gathered (as before).
      if (pieces.length === 0 && this.out) for (const it of [...slots.flat(), ...this.out]) pieces.push(replyLine(it, "", false));
      this.out = null;
      this.prefix = "";
      this.touched = [];
      for (const post of packReply(pieces)) await this.d.bot.post("commands", post);
    }
  }

  // A limit, bracket or load command was in this message (the day it applies to): that day's summary is part of the reply, as the limits
  // list was before (also when the command was refused; `setting` says it was stored).
  private showList(date: string): void {
    if (!this.touched.includes(date)) this.touched.push(date);
    if (!this.lineDays.has(date)) this.lineDays.set(date, false);
  }

  private async handleLine(m: DiscordMessage): Promise<void> {
    this.lineSetting = false;
    if (m.content.trim() === "") {
      // Discord hides message text from a bot whose Message Content switch is off. Say that, not "did not understand".
      this.d.log?.("command", { kind: "empty_text" });
      await this.say("I can see that you wrote a message, but its text came through empty, so I cannot read it. If this keeps happening, the bot's **Message Content Intent** is off: Discord Developer Portal, this bot's application, Bot page, Privileged Gateway Intents.");
      return;
    }
    const cmd = parseCommand(m.content);
    this.lineSetting = SETTING_KINDS.has(cmd.kind);
    const now = this.d.now();
    this.d.log?.("command", { kind: cmd.kind });
    switch (cmd.kind) {
      case "help":
        // Michael's messaging fix of 2026-12-17: `help <command>` gives the explanations the replies no longer carry (helpTopic).
        await this.say(cmd.topic ? helpTopic(cmd.topic, { loadAfternoon: this.d.loadAfternoonEnabled === true, pauseLists: this.d.pauseLists === true && liveListMinutes(this.d.settings) !== undefined, preset: this.d.settings.trendPreset }) : helpText());
        return;
      case "unknown":
        await this.mark("unknown", `I did not understand the line "${cmd.text}". Nothing was done for it. Type \`help\` for the list.`);
        return;
      // Michael's bug fix request of 2026-11-17 (item 4 of the speed release): acknowledged only; nothing is done and nothing any step reads
      // is stored (the usual `command` row for the line is stored, as for every command).
      case "deployApproval":
        await this.say(`Deploy approval for ${cmd.commit} noted; the builder will deploy it if every check passes.`);
        return;
      case "stop": {
        // Fix of 2026-11-12 (group 2, round 3): the pending afternoon window is cancelled before the stop is saved, so a screen finishing
        // during the save is already cancelled (it says nothing) and this reply keeps its cancel line.
        const screenCancelled = this.d.cancelAfternoonScreen?.(etDate(now)) ?? false;
        const stop = await this.tryOwnerStop("owner command (stop)", now);
        const saved = stop !== null;
        let n = 0;
        let cancelFailed = false;
        const seen = { partlyFilled: 0 };
        try {
          n = await this.cancelUnfilledEntries(seen);
        } catch {
          cancelFailed = true;
        }
        if (saved) await this.markAfternoonEndedEarly(now, "stop"); // after the cancels (group 1, round 1: no delay before them)
        if (!saved) {
          await this.mark("error", "**STOP DID NOT COMPLETE.** The stack could not save the stop flag. It also cannot place new entries while its database is unreachable, but check Alpaca's dashboard and cancel or close anything open by hand.");
        } else if (cancelFailed) {
          await this.mark("error", "Stop flag is set, so no new entries. But **cancelling unfilled entries failed**: check Alpaca's dashboard for open buy orders.");
        } else {
          // Capped entries (group 1, round 1, wording only): a partly filled capped entry keeps working after `stop` (Michael's item 4 of
          // 2026-12-03, about 5:20 PM), and its exits are held until it fills completely, so the reply says so on a day capped entries are on,
          // and (round 3, group 2 note 3 and group 1 note 7) whenever the open list just read shows a buy partly filled and still working, for
          // example after a mid-day `capped off`.
          const today = await this.d.store.getDay(etDate(now)).catch(() => null);
          const cappedToday = cappedWillApply(today);
          const cappedClause = cappedToday !== null || seen.partlyFilled > 0 ? " (a capped entry already partly filled keeps working until it fills completely or the close-out, and its shares have no active stop until it fills completely)" : "";
          // The daily loss stop fired today and stays in charge (entry 227, with "correct the stop reply"): what it has not sold yet may have no
          // stop. After the close nothing is sold, so the selling words are left out (group 1, round 1).
          const selling = today?.closeAt && now >= today.closeAt ? "." : ": it keeps selling any position still held (the close-out sells what is left), and a position not sold yet may have no protective stop.";
          if (isLossStop(stop)) await this.say(`Stopped. No new entries. Cancelled ${n} unfilled entr${n === 1 ? "y" : "ies"}. The daily loss stop fired today and stays in charge until \`resume\`${selling}`);
          else await this.say(`Stopped. No new entries. Cancelled ${n} unfilled entr${n === 1 ? "y" : "ies"}. Open positions keep their protective stops${cappedClause} and will be closed at the end of the day (or type \`flatten\`).`);
        }
        if (screenCancelled) await this.mark("warning", screenCancelledLine(screenCancelled, "stop", { lossStop: isLossStop(stop) || (await this.lossStillPast(now)) !== null, tooLate: await this.afternoonTooLate(now) }));
        // The stop hint (Michael, 2026-11-30): words after `stop` change nothing above; the reply only asks whether the bracket was meant.
        if (cmd.extra) await this.mark("warning", `Did you mean \`bracket stop ${cmd.extra}\`?`);
        return;
      }
      case "resume": {
        await this.setStop(false, "owner command (resume)", now);
        // Group 1, round 1 (Michael's request of 2026-11-17 reads "ended early"): a `resume` while the afternoon window is still on means it
        // did not end early, so the mark no longer counts (cleared; the window may not start again unless another stop or flatten comes).
        await this.clearAfternoonEndedEarly(now);
        // Wording only (the 10:31 AM note of 2026-11-03): if today's loss is still past the limit, the daily loss stop puts the stop
        // back on at its next check, so the reply says so. The resume itself is done above and is not changed by this look.
        const past = await this.lossStillPast(now);
        await this.mark(past ? "warning" : "plain", past ? `Stop cleared, but today's loss (${past.loss.toFixed(2)} dollars) is still past the ${past.limit} dollar daily limit, so the daily loss stop will put the stop back on within about 5 seconds, and it stays on until the next trading day.` : await this.resumeReply(now));
        return;
      }
      case "flatten": {
        const screenCancelled = this.d.cancelAfternoonScreen?.(etDate(now)) ?? false; // before the stop's save, as for `stop`
        const stop = await this.tryOwnerStop("owner command (flatten)", now);
        const saved = stop !== null;
        // Not awaited, so the sale starts at once (group 1, round 1); if it lands after a quick `load afternoon`, that start is refused (the safe side).
        if (saved) void this.markAfternoonEndedEarly(now, "flatten");
        // The sale can take a while (it waits for cancels). It runs in the background so the next command, the heartbeat
        // and the rest of the pass are not held up; the reply follows when it is done.
        const task = (async () => {
          let flat = false;
          let remaining: string[] = [];
          let failed = false;
          try {
            // A first try of safety work (the redesign of 2026-11-14): counted by the shared request budget, never refused.
            const r = await inRequestScope({ tag: "first" }, () => this.d.liquidator.flatten({ reason: "flatten command", tradeDate: etDate(now) }));
            flat = r.flat;
            remaining = r.remaining;
          } catch {
            failed = true;
          }
          const text =
            failed || !flat
              ? `${saved ? "Stop flag is set" : "**The stop flag could not be saved**"}, but **the account is not flat yet${remaining.length ? ` (${remaining.join(", ")})` : ""}**. I keep the stop on; check Alpaca's dashboard and close positions by hand if it stays that way.`
              : saved
                ? "Stopped, and sold every position and cancelled every open order: the account is flat."
                : "Sold everything, but **the stop flag could not be saved**: no new entries can happen while the database is down, check `status` once it is back.";
          const line = this.prefix ? `${this.prefix}${text}` : text;
          await this.d.bot.post("commands", line);
        })();
        this.pending.add(task);
        void task.finally(() => this.pending.delete(task));
        await this.mark(saved ? "plain" : "error", saved ? "Stopped. Selling every position and cancelling every open order now; I will post the result here." : "**The stop flag could not be saved.** Selling every position now anyway; I will post the result here.");
        if (screenCancelled) await this.mark("warning", screenCancelledLine(screenCancelled, "stop", { lossStop: isLossStop(stop) || (await this.lossStillPast(now)) !== null, tooLate: await this.afternoonTooLate(now) }));
        return;
      }
      case "limits": {
        const next = await this.d.sessions.next(now);
        const nextDay = next ? await this.d.store.getDay(next.date) : null;
        const today = await this.d.store.getDay(etDate(now));
        const parts: string[] = [];
        if (today && today.isTradingDay && today.status !== "not_trading_day" && (!nextDay || today.tradeDate !== nextDay.tradeDate)) {
          parts.push([`**Today, ${dayWord(today.tradeDate)} (${today.status})**`, ...settingLines(today)].join("\n"));
        }
        if (nextDay) parts.push([`**${dayWord(nextDay.tradeDate)} (${nextDay.status})**`, ...settingLines(nextDay)].join("\n"));
        await this.say(parts.length > 0 ? `${parts.join("\n\n")}\n\`help approve\` explains the limits.` : next ? `No limits request yet for ${dayWord(next.date)}. It is posted after the close.` : "No upcoming trading day found.");
        return;
      }
      case "status":
        await this.say(await this.statusText(now));
        return;
      case "go": {
        const screenCancelled = this.d.cancelAfternoonScreen?.(etDate(now)) ?? false;
        // The mid-day cycle (Michael, 2026-11-09): end the pause, only when the mid-day close-out is flat and no stop is on.
        const date = etDate(now);
        const day = await this.d.store.getDay(date);
        // Michael's request A of 2026-12-06 (design point 5): `go` ends whichever pause is current (the second once it has started), with that
        // pause's own refusals; the first pause's words are unchanged.
        const cur = currentPause(await readPause(this.d.store, date), await readPause2(this.d.store, date));
        const pause = cur.pause;
        const stop = await this.d.store.getControl<StopFlag>(CONTROL_STOP);
        // Michael, 2026-11-12 (afternoon): never while the close-out after the afternoon load window is still selling.
        const closeoutAt = day?.closeAt ? addMinutes(day.closeAt, -this.d.settings.closeoutMinutesBeforeClose) : null;
        const pendingWhy = closeoutAt && now >= closeoutAt ? "the close-out after the afternoon load window did not finish flat (the regular close-out has taken over)" : "the close-out after the afternoon load window has not finished flat yet";
        // Entry 240: the database did not answer at the pause, so the pause is held in memory and `go` has no saved pause to end yet.
        const notSaved = pause?.on ? null : (this.d.pauseNotSaved?.() ?? null);
        const why = day && afternoonCloseoutPending(day, now) ? pendingWhy : notSaved ? `${notSaved} is not saved in the database yet (it did not answer in time at the pause). I keep trying, at most a minute apart; send \`go\` again after that` : goRefusal({ hasCycle: Boolean(day && middayTimes(day)), pause, flat: Boolean(day && pauseFlat(day, cur.n)), stop, n: cur.n });
        if (why) {
          await this.mark("refused", `Not resumed: ${why}.`);
          if (screenCancelled) await this.mark("warning", screenCancelledLine(screenCancelled, "go-refused", { lossStop: Boolean(stop?.on && stop.reason.startsWith("daily loss stop")), why, tooLate: await this.afternoonTooLate(now), ownStop: plainStop(stop) }));
          return;
        }
        // Piece 5, Michael's answer 12 of 2026-12-13 ("A go after an empty pause list is refused, with a Discord line saying why") and answer 4
        // of 2026-12-13, evening ("after an empty or failed 10:30 list, the 12:30 pause builds its own list, but it never ends the pause by
        // itself: post the list and wait for my go, as every pause does today. A go sent before a pause list is written is refused, with a
        // Discord line saying the list isn't ready yet."). Only with the after-open list on (LIVE_LIST_TIME), on a normal day; with it "off"
        // `go` is exactly as before. The outcome that counts: this pause's list, or, for a first pause still on after an empty or failed list,
        // the list built at the second pause's time (pause-list.ts goListOutcome).
        const pauseLists = this.d.pauseLists === true && liveListMinutes(this.d.settings) !== undefined && Boolean(day) && !isLoadDay(day!);
        if (pauseLists) {
          // The list built at the second pause's time while the mid-day pause stays on (answer 4) is the one that counts after an empty or
          // failed first list; the second pause's own close-out then never runs (its `midday2` phase is never written). pause-list.ts
          // pauseGoRefusal, shared with the worker's lines that offer `go`.
          const refused = await this.pauseGoRefusal(day!, cur.n, now);
          if (refused) {
            await this.mark("refused", `Not resumed: ${refused}.`);
            if (screenCancelled) await this.mark("warning", screenCancelledLine(screenCancelled, "go-refused", { lossStop: false, why: refused, tooLate: await this.afternoonTooLate(now), ownStop: plainStop(stop) }));
            return;
          }
        }
        await updatePause(this.d.store, date, { on: false, resumedAt: now.toISOString(), resumedBy: "go" }, cur.n);
        const lastEntryAt = middayTimes(day!)!.lastEntryAt;
        const which = cur.n === 2 ? "the second mid-day pause" : "the mid-day pause";
        // Piece 3 fix (b), wording only: a `go` while the "list pending" hold refuses entries says so instead of "Resumed".
        const goHold = now >= lastEntryAt ? null : await this.listHold(await this.d.store.getDay(date).catch(() => day), now);
        await this.say(now >= lastEntryAt ? `${cur.n === 2 ? "The second mid-day pause" : "The mid-day pause"} is over, but no entries are left today (last entry ${centralClock(lastEntryAt)}).` : goHold ? `${cur.n === 2 ? "The second mid-day pause" : "The mid-day pause"} is over, but ${goHold.words}, so entries stay refused (the "list pending" hold) ${goHold.until}.` : `Resumed: ${which} is over. Same limits as this morning; the loss stop counts from the open.`);
        if (screenCancelled) await this.mark("warning", screenCancelledLine(screenCancelled, "go-resumed", { lossStop: false, tooLate: await this.afternoonTooLate(now), lastEntryPassed: now >= lastEntryAt }));
        return;
      }
      case "loadAfternoonInvalid": {
        // Michael's request of 2026-11-18: a stop or take-profit that is not accepted starts nothing and changes nothing.
        await this.mark("refused", this.d.loadAfternoonEnabled ? `Not started: ${cmd.why}. Nothing changed.` : LOAD_AFTERNOON_OFF);
        return;
      }
      case "loadAfternoon": {
        if (!this.d.loadAfternoonEnabled) {
          await this.mark("refused", LOAD_AFTERNOON_OFF);
          return;
        }
        const date = etDate(now);
        const facts = await this.afternoonFacts(date);
        const why = loadAfternoonRefusal({ ...facts, now });
        if (why) {
          await this.mark("refused", `Not started: ${why}.`);
          return;
        }
        // A load day already has the cheap list live: the window starts now (the facts above were just read, Alpaca included).
        if (isLoadDay(facts.day)) {
          await this.startAfternoonWindow(date, { switched: false, list: facts.day!.liveList ?? [], exits: cmd.exits }, facts, now);
          return;
        }
        if (!this.d.afternoonScreen) {
          await this.mark("refused", "Not started: this part of the stack cannot switch the live list.");
          return;
        }
        const started = this.d.afternoonScreen(date, plainStop(facts.stop) ? "stop" : "pause", cmd.exits);
        // Michael's request of 2026-11-18: the reply names the stop and take-profit the window will use.
        const isDefault = cmd.exits.stopCents === DEFAULT_LOAD_EXITS.stopCents && cmd.exits.takeProfitCents === DEFAULT_LOAD_EXITS.takeProfitCents;
        const values = isDefault ? ` The window will use the defaults, ${exitsInWords(cmd.exits)}.` : ` The window will use ${exitsInWords(cmd.exits)} (this window only).`;
        // "Still finishing" drops this line (send it again), so it is a refusal; "already running" is information: the earlier one goes on.
        await this.mark(
          started === "finishing" ? "refused" : "plain",
          started === "finishing"
            ? SCREEN_STILL_FINISHING + (cmd.given ? ` The stop and take-profit in this line were not kept; include them again (\`load afternoon ${formatLoadExits(cmd.exits)}\`).` : "")
            : started
              ? plainStop(facts.stop)
                ? // Michael's ruling E (2026-11-12): on a normal morning with his own stop on, the screen runs while the stop keeps entries off.
                  "Running the cheap-symbol screen for the afternoon load window now; it can take a few minutes. Your stop stays on meanwhile. When it is done I check again that the account is flat and the stop is still on, then clear the stop, start the window and resume trading. `stop`, `flatten` or `go` before then cancels the window; after a `resume` it does not start." + values
                : "Running the cheap-symbol screen for the afternoon load window now; it can take a few minutes. When it is done I check again that the account is flat and paused, then start the window and resume trading. `stop`, `flatten` or `go` before then cancels the window." + values
              : `Not started yet: the cheap-symbol screen for the afternoon load window is already running.${cmd.given ? " The stop and take-profit in this line were not used; the window keeps the values sent with the earlier `load afternoon`." : ""}`,
        );
        return;
      }
      case "pair": {
        // The exit pair (Michael's approval of 2026-11-21, answer 4): stored in one day's record, so it is off on every new trading day and
        // survives a restart the same day. It affects only remainders protected after it; pairs already placed stay as they are.
        // Before the open or in session on a trading day: today's record, as before. After today's close, or on a day with no session:
        // the next trading day's record (Michael's request of 2026-12-02, night), found as `bracket stop` finds it after the close.
        const date = etDate(now);
        const day = await this.d.store.getDay(date);
        if (pairGoesToToday(day, now)) {
          const was = exitPairOn(day);
          await setPhase(this.d.store, date, EXIT_PAIR_PHASE, cmd.on ? "on" : "off");
          this.d.log?.("exit_pair_switch", { date, on: cmd.on, was });
          // The summary's "Exit pairs" line is the confirmation; the full words are in `help pair`. On a day that opened with limits undecided
          // they say it changes nothing: a warning, kept whole.
          this.setting(date);
          if (day.status === "lapsed") await this.mark("warning", pairReply(cmd.on, day, date, was, now));
          return;
        }
        await this.pairForNextDay(cmd.on, date, day, now);
        return;
      }
      case "trailInvalid": {
        await this.mark("refused", `Not changed: ${cmd.why}.`);
        return;
      }
      case "cappedInvalid": {
        await this.mark("refused", `Not changed: ${cmd.why}.`);
        return;
      }
      case "capped": {
        await this.cappedCommand(cmd, now);
        return;
      }
      case "r1": {
        await this.r1Command(cmd.on, now);
        return;
      }
      case "r1Status": {
        const date = etDate(now);
        const day = await this.d.store.getDay(date);
        const next = await this.d.sessions.next(now).catch(() => null);
        const nextDay = next && next.date !== date ? await this.d.store.getDay(next.date).catch(() => null) : null;
        await this.say(r1StatusReply(date, day, next ? { date: next.date, day: nextDay } : null));
        return;
      }
      case "trail": {
        await this.trailCommand(cmd, now);
        return;
      }
      case "hold": {
        // No automatic resume after a mid-day deploy today. It never pauses trading that has already resumed (`stop` does that).
        const date = etDate(now);
        const day = await this.d.store.getDay(date);
        // A `hold` that holds nothing is a refusal (Michael's messaging cleanup of 2026-12-21: "go, hold and load afternoon refusals get the
        // Refused label"): nothing is stored, for the reasons `go` is refused for.
        if (!day || !middayTimes(day)) {
          await this.mark("refused", "There is no mid-day cycle today, so `hold` changes nothing.");
          return;
        }
        // Michael's request A of 2026-12-06 (design point 5): the hold is for the pause in progress, else the next pause still to come today;
        // a hold for the first pause does not carry to the second. With no pause left, it changes nothing (the first pause's words).
        const p1 = await readPause(this.d.store, date);
        const p2 = await readPause2(this.d.store, date);
        const at2 = secondPauseAt(day);
        const secondPending = at2 !== null && !day.phases[MIDDAY2_SKIPPED_PHASE] && !afternoonLoadStart(day);
        const n = holdTarget(p1, p2, secondPending);
        if (n === null) {
          await this.mark("refused", p2?.resumedAt ? "Trading has already resumed after the second mid-day pause, so `hold` changes nothing. Send `stop` to halt new entries." : "Trading has already resumed today, so `hold` changes nothing. Send `stop` to halt new entries.");
          return;
        }
        const pause = n === 1 ? p1 : p2;
        await setHold(this.d.store, date, now.toISOString(), n);
        const times = middayTimes(day)!;
        const pauseAt = n === 1 ? times.pauseAt : at2!;
        const stop = await this.d.store.getControl<StopFlag>(CONTROL_STOP);
        // Wording only: after a daily loss stop, is the loss still past the limit? Before the pause, `go` cannot be used yet.
        const equity = stop?.on && stop.reason.startsWith("daily loss stop") ? ((await this.d.broker.getAccount().catch(() => null))?.equity ?? null) : null;
        const blocked = blockedNext({ stop, now, lastEntryAt: times.lastEntryAt, lossPast: lossPast(day, equity), pauseAt: pause?.on ? null : pauseAt, n });
        // Group 2, round 1 note (CC's yes of 2026-12-06): on a day with a second pause still to come, a hold for the first says it is for the
        // first only; a day with one pause keeps the words exactly.
        const firstOnly = n === 1 && secondPending ? " (the first pause; the second needs its own `hold`)" : "";
        const forWhich = n === 2 ? ` (for the second mid-day pause, ${centralClock(at2!)})` : firstOnly;
        if (blocked) await this.say(`Hold noted${forWhich}. ${blocked}`);
        else if (pause?.on) {
          // Piece 5 (round 3, group 2 finding 2 of round 2; wording only): in pause-list mode, never offer a `go` that would be refused.
          const pauseLists = this.d.pauseLists === true && liveListMinutes(this.d.settings) !== undefined && !isLoadDay(day);
          const refusal = pauseLists ? await this.pauseGoRefusal(day, n, now).catch(() => null) : null;
          const goWords = refusal ? `A \`go\` now would be refused: ${refusal}.` : `Send \`go\` to trade until ${centralClock(times.lastEntryAt)} (the last entry).`;
          await this.say(n === 2 ? `Hold: after a deploy during the second mid-day pause I stay paused. ${goWords}` : `Hold: after a mid-day deploy today I stay paused${firstOnly}. ${goWords}`);
        }
        else await this.say(n === 2 ? `Hold: after a deploy during the second mid-day pause (${centralClock(at2!)}) I will stay paused until you send \`go\`.` : `Hold: after today's mid-day deploy I will stay paused until you send \`go\`${firstOnly}.`);
        return;
      }
      case "bracketInvalid": {
        await this.mark("refused", `Not changed: ${cmd.why}.`);
        return;
      }
      case "bracket": {
        // Michael's answer 4 of 2026-11-30: set with the limits (the same day a limit would change), stored in that day's record only.
        const target = await this.targetDay(now);
        if (!target) {
          await this.mark("refused", "I cannot find the next trading day in Alpaca's calendar, so there is no day to set a bracket for.");
          return;
        }
        if (!target.day) {
          await this.mark("refused", `There is no limits request for ${dayWord(target.date)} yet, so the bracket was not changed. I post it after the market closes.`);
          return;
        }
        // Decided on the record as it is now, just before writing (the clock may have passed Armed meanwhile).
        const latest = (await this.d.store.getDay(target.date)) ?? target.day;
        const decision = decideBracket(latest, cmd.bracket, this.d.now(), m.at, target.mode);
        this.showList(target.date);
        if (!decision.ok) {
          await this.mark("refused", decision.reply);
          return;
        }
        const was = storedBracket(latest);
        await setPhase(this.d.store, target.date, BRACKET_PHASE, decision.value);
        this.setting(target.date);
        this.d.log?.("bracket_set", { date: target.date, stopPct: cmd.bracket.stopPct, takePct: cmd.bracket.takePct, was: was ? bracketInWords(was) : "defaults" });
        // Michael's choice 4 of 2026-12-03 (about 5:45 PM, "Bracket set, capped off"): the bracket is accepted; if its take-profit leaves too
        // little room for the stored cushion, capped entries are switched off for that day and the reply says why.
        const pct = storedCapped(latest);
        const room = pct !== null ? cappedTakeRoom(pct, cmd.bracket.takePct) : null;
        const off = pct !== null && room ? await this.cappedOffBy(target.date, latest, now, "bracket", { kind: "small_take", pct, takePct: cmd.bracket.takePct, largest: room.largest }) : "";
        // The summary's "Bracket" line is the confirmation (the words are in `help bracket`); capped entries switched off by it: a warning.
        if (off) await this.mark("warning", off.trim());
        return;
      }
      case "bracketDefault": {
        // Michael's backlog item of 2026-11-30: the day back to the default bracket, before Armed. The same day and timing as `bracket stop`.
        const target = await this.targetDay(now);
        if (!target) {
          await this.mark("refused", "I cannot find the next trading day in Alpaca's calendar, so there is no day to set a bracket for.");
          return;
        }
        if (!target.day) {
          await this.mark("refused", `There is no limits request for ${dayWord(target.date)} yet, so the bracket was not changed. I post it after the market closes.`);
          return;
        }
        const latest = (await this.d.store.getDay(target.date)) ?? target.day;
        const decision = decideBracketDefault(latest, this.d.now(), m.at, target.mode, storedTrail(latest) !== null);
        this.showList(target.date);
        if (!decision.ok) {
          await this.mark("already" in decision ? "nochange" : "refused", "already" in decision ? `The bracket for ${dayWord(target.date)} was already the default (${DEFAULT_BRACKET_IN_WORDS}), so nothing changed.` : decision.reply);
          return;
        }
        await setPhase(this.d.store, target.date, BRACKET_PHASE, decision.value);
        this.setting(target.date);
        this.d.log?.("bracket_default", { date: target.date, was: bracketInWords(decision.was) });
        // Michael's decision 2 of 2026-12-03 (about 5:20 PM) and choice 3 (about 5:45 PM, "Really off, both").
        const off = storedCapped(latest) !== null ? await this.cappedOffBy(target.date, latest, now, "bracket default", { kind: "bracket_default" }) : "";
        if (off) await this.mark("warning", off.trim()); // the confirmation: the summary (`help bracket`)
        return;
      }
      case "load": {
        const target = await this.targetDay(now);
        if (!target) {
          await this.mark("refused", "I cannot find the next trading day in Alpaca's calendar, so there is nothing to switch.");
          return;
        }
        const { date, day, mode } = target;
        if (!day) {
          await this.mark("refused", `There is no limits request for ${dayWord(date)} yet. I post it after the market closes.`);
          return;
        }
        // Decided again on the record as it is now, just before writing (the clock may have passed a deadline meanwhile).
        const latest = await this.d.store.getDay(date);
        const decision = latest ? decideLoad(latest, cmd.on, this.d.now(), m.at, mode) : decideLoad(day, cmd.on, now, m.at, mode);
        this.showList(date);
        if (!decision.ok || !latest) {
          await this.mark("refused", decision.reply);
          return;
        }
        await setPhase(this.d.store, date, LOAD_PHASE, decision.value);
        this.setting(date);
        this.d.log?.("load_mode", { date, value: decision.value, mode });
        // Michael's choice 3 of 2026-12-03 (about 5:45 PM, "Really off, both"): `load on` after `capped on` sets the switch to off for that day.
        const cappedOff = decision.value === "on" && storedCapped(latest) !== null ? await this.cappedOffBy(date, latest, now, "load on", { kind: "load_on" }) : "";
        // Michael's ruling of 2026-11-06: above 100 orders a minute only while the load window is on. Switching it off lowers an
        // approved value above 100 to 100 (lowering is always allowed); the gate caps at 100 from then on in any case.
        let lowered = "";
        if (decision.value !== "on" && latest.limits.maxTradesPerMinute > MAX_TRADES_PER_MINUTE) {
          await this.d.store.updateDay(date, { limits: { ...latest.limits, maxTradesPerMinute: MAX_TRADES_PER_MINUTE } });
          lowered = ` \`trades\` lowered from ${latest.limits.maxTradesPerMinute} to ${MAX_TRADES_PER_MINUTE} (above ${MAX_TRADES_PER_MINUTE}, up to ${MAX_TRADES_PER_MINUTE_LOAD_DAY}, is for load days only).`;
          this.d.log?.("trades_lowered_for_load_off", { date, from: latest.limits.maxTradesPerMinute });
        }
        // The summary's "Mode" line is the confirmation (the first line of decision.reply is in `help load`); `trades` lowered and capped
        // entries switched off by it are warnings, kept whole.
        if (lowered) await this.mark("warning", lowered.trim());
        if (cappedOff) await this.mark("warning", cappedOff.trim());
        return;
      }
      case "approve":
      case "set": {
        const target = await this.targetDay(now);
        if (!target) {
          await this.mark("refused", "I cannot find the next trading day in Alpaca's calendar, so there is nothing to approve.");
          return;
        }
        const { date, day, mode } = target;
        if (!day) {
          await this.mark("refused", `There is no limits request for ${dayWord(date)} yet, so there is nothing to approve. I post it after the market closes.`);
          return;
        }
        this.showList(date);
        const account = await this.d.broker.getAccount();
        const decision = decideLimits(day, cmd, account.equity, now, m.at, mode);
        if (!decision.ok) {
          await this.mark("refused", decision.reply);
          return;
        }
        // The scheduler may have lapsed the day while we were talking to Alpaca: look again before writing.
        // The borrowing cap itself is set at Alpaca only at 5 minutes before the open (arming), never here.
        const latest = await this.d.store.getDay(date);
        const stillOpenForChange = latest && latest.status !== "lapsed" && (mode === "tighten" ? latest.closeAt !== null && this.d.now() < latest.closeAt : !(latest.openAt && this.d.now() >= latest.openAt));
        if (!latest || !stillOpenForChange) {
          await this.mark("refused", "Too late: the market opened while I was saving that, so that day's limits are fixed and nothing changed.");
          return;
        }
        // A changed cap after the day was armed must be set at Alpaca again, so arming is undone and the scheduler
        // arms again (the gate refuses entries in between). Other limits are read from the day at each entry.
        // `rearm` keeps the day in the "armed, tighten only" state while that happens.
        const { armed: _armed, ...phasesWithoutArmed } = latest.phases;
        const rearm = latest.phases.armed !== undefined && decision.patch.limits.borrowingCap !== latest.limits.borrowingCap;
        await this.d.store.updateDay(date, rearm ? { ...decision.patch, phases: { ...phasesWithoutArmed, rearm: this.d.now().toISOString() } } : decision.patch);
        this.setting(date);
        // The summary's "Limits" line (every limit, and which are still waiting) is the confirmation; the words of the old one-line replies
        // ("all four limits accepted.", "accepted.", "noted.") and of the limits list are in `help approve`. The cap set again at Alpaca, and
        // the stop flag on, are warnings, kept whole.
        if (rearm) await this.mark("warning", "The cap changed after arming, so I will set it at Alpaca again in a few seconds.");
        const flag = await this.d.store.getControl<StopFlag>(CONTROL_STOP).catch(() => null);
        if (flag?.on && decision.patch.status === "approved") await this.mark("warning", `**Note: the stop flag is ON (${flag.reason}), so there will be no entries until you type \`resume\`.**`);
        this.d.log?.("limits_decision", { status: decision.patch.status, limits: decision.patch.limits, mode, date });
        return;
      }
    }
  }

  // Which day a limit command applies to, at this moment:
  //  - before the "Armed" message (5 minutes before the open): the next session that has not opened, any change allowed;
  //  - from "Armed" until the close of that session: the day that is running, and a limit may only be tightened;
  //  - after the close (the evening post): the next session again.
  private async targetDay(now: Date): Promise<{ date: string; day: DayRecord | null; mode: "edit" | "tighten" } | null> {
    const today = await this.d.store.getDay(etDate(now));
    // Armed, re-arming, or an approved day inside its last 5 minutes before the open whose arming has not worked yet: in all
    // of these a limit may only be tightened.
    const armed = today && (today.phases.armed !== undefined || today.phases.rearm !== undefined || (today.status === "approved" && today.openAt !== null && now.getTime() >= today.openAt.getTime() - 5 * 60_000));
    if (today && today.isTradingDay && today.status === "approved" && armed && today.openAt && today.closeAt && now < today.closeAt) {
      return { date: today.tradeDate, day: today, mode: "tighten" };
    }
    const next = await this.d.sessions.next(now);
    if (!next) return null;
    return { date: next.date, day: await this.d.store.getDay(next.date), mode: "edit" };
  }

  // `pair on` / `pair off` after today's close, or on a day with no session (Michael's request of 2026-12-02, night): stored in the next
  // trading day's record, the session Alpaca's calendar lists next that has not opened (the day `bracket stop` sets after the close).
  // Nothing is stored when that day has no record yet (before the evening limits post) or the calendar cannot be read.
  private async pairForNextDay(on: boolean, date: string, today: DayRecord | null, now: Date): Promise<void> {
    const why = pairNextWhy(date, today);
    let next: Awaited<ReturnType<NextSessionFinder["next"]>> = null;
    try {
      next = await this.d.sessions.next(now);
    } catch (err) {
      this.d.log?.("exit_pair_not_stored", { sentOn: date, on, reason: "calendar", error: (err as Error).message });
      await this.mark("refused", pairNotStoredReply(on, null, why, "calendar"));
      return;
    }
    if (!next) {
      this.d.log?.("exit_pair_not_stored", { sentOn: date, on, reason: "calendar" });
      await this.mark("refused", pairNotStoredReply(on, null, why, "calendar"));
      return;
    }
    const nextWhy = next.date === date ? "" : why;
    // Read just before writing, as `bracket stop` does.
    const target = await this.d.store.getDay(next.date);
    if (!target || !target.isTradingDay) {
      const reason = target ? "not_trading_day" : "no_record";
      this.d.log?.("exit_pair_not_stored", { sentOn: date, on, reason, date: next.date });
      await this.mark("refused", pairNotStoredReply(on, next.date, nextWhy, reason));
      return;
    }
    const was = exitPairOn(target);
    await setPhase(this.d.store, next.date, EXIT_PAIR_PHASE, on ? "on" : "off");
    this.d.log?.("exit_pair_switch", { date: next.date, on, was, sentOn: date, nextTradingDay: true });
    this.setting(next.date); // the full words: `help pair`
  }

  // Capped entries (Michael's answers of 2026-12-03, capped.ts; answer 6: "today only, off each morning, any time that day, and stored for the
  // next session if sent after the close, like pair on"): stored in one day's record exactly as `pair on` is. Before the open or in session on
  // a trading day: today's record (pairGoesToToday). After today's close, or on a day with no session: the next trading day's record, found as
  // pairForNextDay finds it, with the same "nothing stored" cases. `capped on` is refused (nothing stored, the reason said and logged) on a load
  // day, in an afternoon load window, and on a day with no `bracket` set, judged on the record it would be written to. `capped off` is always
  // accepted: it only returns entries to market buys, as before. One `capped_switch` row, or one `capped_not_stored` row with the reason.
  // Michael's choices 3 and 4 of 2026-12-03 (about 5:45 PM): `bracket default`, `load on`, or a `bracket` too small for the stored cushion,
  // sent after `capped on`, set that day's stored switch to off (capped entries come back only by `capped on`). One `capped_switch` row
  // (`by` says which command; `sentOn` and `nextTradingDay` when the day is not today's Eastern date). Returns the sentence for the reply.
  private async cappedOffBy(date: string, before: DayRecord, now: Date, by: "bracket default" | "load on" | "bracket", why: Parameters<typeof cappedSwitchedOffWords>[2]): Promise<string> {
    const was = storedCapped(before);
    if (was === null) return "";
    const written = await setPhase(this.d.store, date, CAPPED_PHASE, "off");
    this.d.dayWritten?.(written); // only taken when it is today's record (worker.ts)
    const sentOn = etDate(now);
    this.d.log?.("capped_switch", { date, on: false, was, by, ...(sentOn !== date ? { sentOn, nextTradingDay: true } : {}) });
    return ` ${cappedSwitchedOffWords(dayWord(date), sessionPhase(before, now) === "open", why)}`;
  }

  private async cappedCommand(cmd: { on: false } | { on: true; pct: number }, now: Date): Promise<void> {
    const date = etDate(now);
    const day = await this.d.store.getDay(date);
    const on = cmd.on;
    const pct = cmd.on ? { pct: cmd.pct } : {};
    if (pairGoesToToday(day, now)) {
      // In the day's session the words say "today", else they name the day (group 2, round 1).
      const refusal = cmd.on && day ? cappedOnRefusal(day, now, cmd.pct, sessionPhase(day, now) === "open" ? "today" : dayWord(date)) : null;
      if (refusal) {
        this.d.log?.("capped_not_stored", { date, on, ...pct, reason: "refused", why: refusal });
        await this.mark("refused", cappedNotStoredReply(cmd, { date, next: false }, "", "refused", refusal));
        return;
      }
      const was = storedCapped(day);
      const written = await setPhase(this.d.store, date, CAPPED_PHASE, cmd.on ? formatCapped(cmd.pct) : "off");
      this.d.dayWritten?.(written); // the strategy reads it at once, before the next pass reads the day again
      this.d.log?.("capped_switch", { date, on, ...pct, was });
      this.setting(date); // the full words: `help capped`; a lapsed day: a warning, kept whole
      if (day.status === "lapsed") await this.mark("warning", cappedReply(cmd, day, date, was, now));
      return;
    }
    const why = pairNextWhy(date, day);
    let next: Awaited<ReturnType<NextSessionFinder["next"]>> = null;
    try {
      next = await this.d.sessions.next(now);
    } catch (err) {
      this.d.log?.("capped_not_stored", { sentOn: date, on, ...pct, reason: "calendar", error: (err as Error).message });
      await this.mark("refused", cappedNotStoredReply(cmd, { date: null, next: true }, why, "calendar"));
      return;
    }
    if (!next) {
      this.d.log?.("capped_not_stored", { sentOn: date, on, ...pct, reason: "calendar" });
      await this.mark("refused", cappedNotStoredReply(cmd, { date: null, next: true }, why, "calendar"));
      return;
    }
    const nextWhy = next.date === date ? "" : why;
    // Read just before writing, as `pair on` does.
    const target = await this.d.store.getDay(next.date);
    if (!target || !target.isTradingDay) {
      const reason = target ? "not_trading_day" : "no_record";
      this.d.log?.("capped_not_stored", { sentOn: date, on, ...pct, reason, date: next.date });
      await this.mark("refused", cappedNotStoredReply(cmd, { date: next.date, next: true }, nextWhy, reason));
      return;
    }
    const refusal = cmd.on ? cappedOnRefusal(target, null, cmd.pct, "that day") : null;
    if (refusal) {
      this.d.log?.("capped_not_stored", { sentOn: date, on, ...pct, reason: "refused", why: refusal, date: next.date });
      await this.mark("refused", cappedNotStoredReply(cmd, { date: next.date, next: true }, nextWhy, "refused", refusal));
      return;
    }
    const was = storedCapped(target);
    await setPhase(this.d.store, next.date, CAPPED_PHASE, cmd.on ? formatCapped(cmd.pct) : "off");
    this.d.log?.("capped_switch", { date: next.date, on, ...pct, was, sentOn: date, nextTradingDay: true });
    this.setting(next.date); // the full words: `help capped`
  }

  // R1 (Michael's item b of 2026-12-07, night, r1.ts; CC's reading R1-1): `r1 on` / `r1 off`, stored in one day's record exactly as `pair on`
  // is. Before the open or in session on a trading day: today's record (pairGoesToToday); the worker takes the record at once (`dayWritten`),
  // so the next close-out that starts reads it. After today's close, or on a day with no session: the next trading day's record, found as
  // pairForNextDay finds it, with the same "nothing stored" cases. Always accepted otherwise (no refusal: it only changes how a close-out sells
  // the leftover of a partly filled move). One `r1_switch` row, or one `r1_not_stored` row with the reason. Plain one-line replies, no footer.
  private async r1Command(on: boolean, now: Date): Promise<void> {
    const date = etDate(now);
    const day = await this.d.store.getDay(date);
    if (pairGoesToToday(day, now)) {
      const was = r1On(day);
      const written = await setPhase(this.d.store, date, R1_PHASE, on ? "on" : "off");
      this.d.dayWritten?.(written);
      this.d.log?.("r1_switch", { date, on, was });
      this.setting(date); // the full words: `help r1`; a lapsed day, or the close-out already run: a warning, kept whole
      if (day.status === "lapsed" || day.phases?.closeout) await this.mark("warning", r1Reply(on, day, date, was, now));
      return;
    }
    const why = pairNextWhy(date, day);
    let next: Awaited<ReturnType<NextSessionFinder["next"]>> = null;
    try {
      next = await this.d.sessions.next(now);
    } catch (err) {
      this.d.log?.("r1_not_stored", { sentOn: date, on, reason: "calendar", error: (err as Error).message });
      await this.mark("refused", r1NotStoredReply(on, null, why, "calendar"));
      return;
    }
    if (!next) {
      this.d.log?.("r1_not_stored", { sentOn: date, on, reason: "calendar" });
      await this.mark("refused", r1NotStoredReply(on, null, why, "calendar"));
      return;
    }
    const nextWhy = next.date === date ? "" : why;
    const target = await this.d.store.getDay(next.date);
    if (!target || !target.isTradingDay) {
      const reason = target ? "not_trading_day" : "no_record";
      this.d.log?.("r1_not_stored", { sentOn: date, on, reason, date: next.date });
      await this.mark("refused", r1NotStoredReply(on, next.date, nextWhy, reason));
      return;
    }
    const was = r1On(target);
    await setPhase(this.d.store, next.date, R1_PHASE, on ? "on" : "off");
    this.d.log?.("r1_switch", { date: next.date, on, was, sentOn: date, nextTradingDay: true });
    this.setting(next.date); // the full words: `help r1`
  }

  // The stop flag is the first thing a stop does; if it cannot be saved the broker side still gets its turn.
  // Answers the flag then in force, null when it could not be saved. Today's daily loss stop stays in charge over it (ownerStopOver).
  private async tryOwnerStop(reason: string, now: Date): Promise<StopFlag | null> {
    const own: StopFlag = { on: true, at: now.toISOString(), reason };
    const decide = (current: StopFlag | null) => ownerStopOver(current, own);
    try {
      if (this.d.store.setOwnerStop) return await this.d.store.setOwnerStop(own, decide);
      const flag = decide(await this.d.store.getControl<StopFlag>(CONTROL_STOP));
      await this.d.store.setControl(CONTROL_STOP, flag);
      return flag;
    } catch {
      return null;
    }
  }

  private async setStop(on: boolean, reason: string, now: Date): Promise<void> {
    const flag: StopFlag = { on, at: now.toISOString(), reason };
    await this.d.store.setControl(CONTROL_STOP, flag);
  }

  // For the `resume` reply only: today's loss if it is still at or past the approved daily limit on an armed day, else null. Never
  // throws, and gives up after 3 seconds (then the plain reply is used), so it can neither fail nor hold up the resume.
  private async lossStillPast(now: Date): Promise<{ loss: number; limit: number } | null> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = (async () => {
      const day = await this.d.store.getDay(etDate(now));
      if (!day || day.status !== "approved" || !(day.phases.armed || day.phases.rearm) || day.dayStartEquity === null) return null;
      const account = await this.d.broker.getAccount();
      const loss = day.dayStartEquity - account.equity;
      return loss >= day.limits.dailyLossStopUsd ? { loss, limit: day.limits.dailyLossStopUsd } : null;
    })().catch(() => null);
    try {
      return await Promise.race([look, new Promise<null>((r) => (timer = setTimeout(() => r(null), 3_000)))]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  // Wording only (group 2, round 2 of 2026-11-12): is it past the time `load afternoon` is accepted today (1:30 PM CT, or the last
  // entry if earlier)? Reads only; false if it cannot tell.
  private async afternoonTooLate(now: Date): Promise<boolean> {
    try {
      const day = await this.d.store.getDay(etDate(now));
      const times = day ? middayTimes(day) : null;
      return times !== null && now >= times.resumeUntil;
    } catch {
      return false;
    }
  }

  // Piece 3 fix (b): the "list pending" hold as `resume`, `go` and `status` describe it (list-hold.ts listHoldState). Reads only the pause
  // record (round 5: what can still write a list today, listChances).
  private async listHold(day: DayRecord | null | undefined, now: Date): Promise<ReturnType<typeof listHoldState>> {
    if (!day) return null;
    const listMinutes = liveListMinutes(this.d.settings);
    const listAt = day.openAt && listMinutes !== undefined ? addMinutes(day.openAt, listMinutes) : null;
    const base = { listModeOn: listMinutes !== undefined && !isLoadDay(day), listClock: listAt ? centralClock(listAt) : "the list time", listAt, now };
    if (!listHoldState(day, base)) return null;
    const chances = await this.listChances(day, now);
    // Piece 5 (round 3, group 2 finding 1 of round 2; wording only): the hold of the list at the second pause's time (answer 4) with that
    // list not written, while the mid-day pause is no longer on (a deploy ended it): the list never comes (rescreenStep builds it only while
    // the pause is on), so the words say so. A failed read says nothing new.
    // Unreviewed fix for group 2 round 3's finding (for Michael): only answer 4's held case (an empty or failed first list), never a normal
    // second pause between its hold write and its `midday2` write.
    if (day.phases[holdPhase(2)] && firstListEmpty(day) && !day.phases[MIDDAY2_PHASE] && !day.phases[rescreenPhase(2)]) {
      const p1 = await readPause(this.d.store, day.tradeDate).catch(() => undefined);
      if (p1 !== undefined && !p1?.on) return listHoldState(day, { ...base, chances: { ...chances, heldEnded: true } });
    }
    return listHoldState(day, { ...base, chances });
  }

  // Piece 5 (round 2): why a `go` for pause n would be refused now in pause-list mode, or null (pause-list.ts pauseGoRefusal), with the time
  // until which `load afternoon` is accepted (listChances). Read by `go`, the `hold` reply and the worker's lines that offer `go`. Reads only.
  async pauseGoRefusal(day: DayRecord, n: 1 | 2, now: Date): Promise<string | null> {
    const afternoon = (await this.listChances(day, now)).afternoon;
    return pauseGoRefusal(day, { n, now, at2: secondPauseAt(day), lastAt: middayTimes(day)?.lastEntryAt ?? null, afternoonStarted: afternoonLoadStart(day) !== null, afternoon });
  }

  // Michael's decision 2 of 2026-12-13 (night): the same refusal, only when it comes from an empty or failed pause list (pause-list.ts
  // pauseNoListRefusal). Read by the worker's mid-day start-up so a deploy keeps the pause on exactly where `go` is refused for that reason.
  async pauseNoListRefusal(day: DayRecord, n: 1 | 2, now: Date): Promise<string | null> {
    const afternoon = (await this.listChances(day, now)).afternoon;
    return pauseNoListRefusal(day, { n, now, at2: secondPauseAt(day), lastAt: middayTimes(day)?.lastEntryAt ?? null, afternoonStarted: afternoonLoadStart(day) !== null, afternoon });
  }

  // Piece 5 (round 2, group 2 B3 of round 1): the hold's words for the worker's deploy-resume line (as the `go` reply uses them). Reads only.
  holdWordsFor(day: DayRecord | null, now: Date): Promise<{ words: string; until: string } | null> {
    return this.listHold(day, now);
  }

  // Round 5 of piece 3 (group 2 B3 of round 4; wording only): what can still write a list today, so the hold's "until" names only what can
  // still happen. The next pause re-screen: the first pause's while it has not run (and trading has not resumed past it); else the second
  // pause's while it can still run (secondPauseSkipWhy; with the first pause still on, only once trading resumes by `go`). `load afternoon`:
  // while it is switched on and before its last time (1:30 PM CT). None after an afternoon load window started or on a load day. A failed
  // read of the pause record names no pause (it never promises a list it cannot see).
  // Decision 1 of 2026-12-14 (wording only): adds `noPauseLeft` (list-hold.ts ListChances) when `load afternoon` is named without its
  // again form and no pause list is still to come. `list`, `afternoon` and `afternoonAgain` are exactly listChancesFor's.
  private async listChances(day: DayRecord, now: Date): Promise<ListChances> {
    const c = await this.listChancesFor(day, now);
    if (!c.afternoon || c.afternoonAgain || c.list) return c;
    return (await this.noPauseLeft(day, now)) ? { ...c, noPauseLeft: true } : c;
  }

  // No mid-day pause is on now and none is still to come today: after the first pause's time, neither pause record is on, and the second
  // pause has run (its record is written), was skipped, or has no time today. False when a record cannot be read (the words then stay as before).
  private async noPauseLeft(day: DayRecord, now: Date): Promise<boolean> {
    const mt = middayTimes(day);
    if (!mt || now < mt.pauseAt) return false;
    try {
      const p1 = await readPause(this.d.store, day.tradeDate);
      const p2 = await readPause2(this.d.store, day.tradeDate);
      if (p1?.on || p2?.on) return false;
      if (secondPauseAt(day) && !p2 && !day.phases[MIDDAY2_SKIPPED_PHASE]) return false;
      return true;
    } catch {
      return false;
    }
  }

  // True only when the stop flag was read and is off (words only; false on a failed read).
  private async stopOffForWords(): Promise<boolean> {
    try {
      const stop = await this.d.store.getControl<StopFlag>(CONTROL_STOP);
      return !stop?.on;
    } catch {
      return false;
    }
  }

  private async listChancesFor(day: DayRecord, now: Date): Promise<ListChances> {
    const mt = middayTimes(day);
    if (!mt || isLoadDay(day)) return { list: null, afternoon: null };
    // Round 7 (group 2 round 6 finding 2; Michael's decision 1 of 2026-12-13, night; wording only): once a window has started no pause re-screen runs, but if
    // Michael's own `stop` or `flatten` ended it early, `load afternoon` may start another (loadAfternoonRefusal), until 1:30 PM CT.
    if (afternoonLoadStart(day)) {
      const again = this.d.loadAfternoonEnabled === true && afternoonMayStartAgain(day) && now < mt.resumeUntil;
      // Decision 1 of 2026-12-14 (wording only): while the window runs (not ended early), a `stop` or `flatten` during it lets another start.
      // Group 2 round 1 (B1): only while no stop is on (read here as a value only; a failed read leaves the route out): after the daily
      // loss stop, `load afternoon` is refused whatever Michael sends.
      const running = this.d.loadAfternoonEnabled === true && !again && inAfternoonLoad(day, now) && now < mt.resumeUntil && (await this.stopOffForWords());
      return { list: null, afternoon: again ? centralClock(mt.resumeUntil) : null, afternoonAgain: again, ...(running ? { windowRunning: centralClock(mt.resumeUntil) } : {}) };
    }
    const afternoon = this.d.loadAfternoonEnabled && now < mt.resumeUntil ? centralClock(mt.resumeUntil) : null;
    let p1: MiddayPause | null;
    try {
      p1 = await readPause(this.d.store, day.tradeDate);
    } catch {
      return { list: null, afternoon };
    }
    // Round 6 (group 1 note of round 5): no pause re-screen runs from the last entry time on (rescreenStep: "no entries are left today").
    if (now >= mt.lastEntryAt) return { list: null, afternoon };
    // Piece 5: with the after-open list on, each pause builds its own list from the minutes before it (pause-list.ts); the words keep
    // "re-screen", as the list step's alerts do.
    const lists = this.d.pauseLists === true && liveListMinutes(this.d.settings) !== undefined;
    const word = "re-screen";
    if (!day.phases[rescreenPhase(1)] && !(p1?.resumedAt && !p1.on)) return { list: now < mt.pauseAt ? `the mid-day pause's ${word} (${centralClock(mt.pauseAt)})` : `the mid-day pause's ${word}`, afternoon };
    const at2 = secondPauseAt(day);
    // Piece 5, Michael's answer 4 of 2026-12-13 (evening): after an empty or failed first pause list, with the mid-day pause still on, a list
    // is built at the second pause's time (the second pause's own close-out is recorded as skipped, as today), and the pause stays on.
    if (lists && at2 && p1?.on && heldForSecondTime(day, { afternoonStarted: false }) && !day.phases[rescreenPhase(2)]) return { list: now < at2 ? `the list at the second pause's time (${centralClock(at2)})` : "the list at the second pause's time", afternoon };
    if (!at2 || day.phases[rescreenPhase(2)] || day.phases[MIDDAY2_SKIPPED_PHASE]) return { list: null, afternoon };
    // Round 6 (group 2, non-blocking note of round 5): the second pause decides at its own time whether it runs, so a `go` after it is too late.
    if (p1?.on) return { list: now < at2 ? `the second pause's ${word} (${centralClock(at2)}, if you send \`go\` before then)` : null, afternoon };
    if (secondPauseSkipWhy({ p1, afternoonStarted: false })) return { list: null, afternoon };
    // Round 6 (group 2 finding 1 of round 5): the second pause's own record. Once it has resumed and is not on, its re-screen (if not already
    // recorded above) is skipped at the next pass, so none is promised. A failed read promises none.
    let p2: MiddayPause | null;
    try {
      p2 = await readPause2(this.d.store, day.tradeDate);
    } catch {
      return { list: null, afternoon };
    }
    if (p2?.resumedAt && !p2.on) return { list: null, afternoon };
    return { list: now < at2 ? `the second pause's ${word} (${centralClock(at2)})` : `the second pause's ${word}`, afternoon };
  }

  // For the `resume` reply only (fix of 2026-11-11: at 1:31 PM it said "Entries still need the day's limits approved" on an approved,
  // armed day, and entries restarted at once). Says what happens next, following the order gate's own early checks in the same order
  // (gate.ts: armed, not flat, approved, the mid-day pause, the load window's start, the last entry). Wording only: it reads, never
  // writes, never throws, and gives up after 3 seconds (then a neutral reply is used).
  private async resumeReply(now: Date): Promise<string> {
    const neutral = "Stop cleared. Entries go ahead only on an approved and armed day, outside the mid-day pause.";
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = (async (): Promise<string> => {
      const day = await this.d.store.getDay(etDate(now));
      const phase = sessionPhase(day, now);
      if (!day || phase === "no_session" || phase === "after_close") return "Stop cleared. No session is running now, so nothing trades until the next one (on its approved limits).";
      if (day.status !== "approved") return "Stop cleared. Entries still need the day's limits approved.";
      const notFlat = await this.d.store.getControl<NotFlatState>(CONTROL_NOT_FLAT);
      if (notFlat?.on) return "Stop cleared, but the account was not flat after the last close-out, so there are no entries until those positions are sold.";
      // Michael's decision of 2026-12-02 (group 1, round 1): on a normal day entries start at the first entry time, not at the open. Group 1,
      // round 2: a load day whose window was switched off (`ended`) trades the normal placeholder from the gate's floor (5 minutes), so its
      // reply names that time, not the window's (wording only; the gate is unchanged). A load day with its window on keeps the window's time.
      const listMinutes = liveListMinutes(this.d.settings);
      const f = firstEntryAt(day, this.d.settings.firstEntryMinutesAfterOpen, listMinutes);
      const loadOn = loadState(day) === "on";
      // Piece 3 fix (b): with the after-open list on, entries wait for the list, so the time compared is the list time (as the words say).
      const listAt = day.openAt && listMinutes !== undefined ? addMinutes(day.openAt, listMinutes) : null;
      const entryAt = f?.afterList && listAt ? listAt : day.openAt ? addMinutes(day.openAt, firstEntryMinutes(day, this.d.settings.firstEntryMinutesAfterOpen)) : null;
      const entryWords = f ? (f.afterList ? `${f.clock}, once the live list is built` : `${f.clock} (the first entry time)`) : entryAt ? centralClock(entryAt) : null;
      // Piece 3 fix (b) (Michael's answer 2 of 2026-12-13, evening): never say entries are on while the "list pending" hold refuses them.
      const hold = await this.listHold(day, now);
      const holdReply = hold && hold.kind !== "pending" ? `Stop cleared, but ${hold.words}, so entries stay refused (the "list pending" hold) ${hold.until}.` : null;
      if (phase === "before_open") {
        const w = loadOn ? loadWindow(day) : null;
        if (!w && holdReply) return holdReply;
        return w ? `Stop cleared. Today's limits are approved; it is a load day, so entries start at ${centralClock(w.start)}.` : entryWords ? `Stop cleared. Today's limits are approved, so entries can start at ${entryWords}.` : "Stop cleared. Today's limits are approved, so entries can start at the open.";
      }
      // Group 2, round 2: between the open and the first entry time on a normal day, the arming replies name that time too.
      const beforeFirstEntry = !loadOn && entryAt !== null && entryWords !== null && now < entryAt;
      if (!day.phases.armed && holdReply && !beforeLoadWindow(day, now)) return holdReply;
      if (!day.phases.armed) {
        // Michael's decision of 2026-12-02 (about 2:00 PM CT, after group 1's round 3): on a load day with its window on, before the window's
        // start, the arming replies also name that start (wording only; the gate is unchanged).
        if (beforeLoadWindow(day, now)) {
          const start = centralClock(loadWindow(day)!.start);
          return day.phases.rearm ? `Stop cleared. The borrowing cap is being set again at Alpaca, so entries wait until that is confirmed (usually seconds); entries start at ${start}.` : `Stop cleared. Today's limits are approved, but the day is not armed yet, so entries wait for that; entries start at ${start}.`;
        }
        if (beforeFirstEntry) return day.phases.rearm ? `Stop cleared. The borrowing cap is being set again at Alpaca (usually seconds); entries start at ${entryWords}.` : `Stop cleared. Today's limits are approved, but the day is not armed yet; entries wait for that and start no earlier than ${entryWords}.`;
        return day.phases.rearm ? "Stop cleared. The borrowing cap is being set again at Alpaca, so entries wait until that is confirmed (usually seconds)." : "Stop cleared. Today's limits are approved, but the day is not armed yet, so entries wait for that.";
      }
      const lastEntryAt = middayTimes(day)?.lastEntryAt ?? addMinutes(day.closeAt!, -MIN_MINUTES_BEFORE_CLOSE);
      if (now >= lastEntryAt) return `Stop cleared. Today's last entry time (${centralClock(lastEntryAt)}) has passed, so there are no more entries today.`;
      if (holdReply) return holdReply;
      const pause = middayTimes(day) ? await readPause(this.d.store, day.tradeDate) : null;
      if (pause?.on) return "Stop cleared. Today's limits are approved, but entries stay paused for the mid-day cycle until you send `go`.";
      // The second mid-day pause (2026-12-06), as the gate refuses it.
      const pause2 = middayTimes(day) ? await readPause2(this.d.store, day.tradeDate) : null;
      if (pause2?.on) return "Stop cleared. Today's limits are approved, but entries stay paused for the second mid-day pause until you send `go`.";
      if (beforeLoadWindow(day, now)) return `Stop cleared. It is a load day, so entries start at ${centralClock(loadWindow(day)!.start)}.`;
      if (beforeFirstEntry) return `Stop cleared. Entries start at ${entryWords}.`;
      // Piece 3 fix (b): the hold still on here (a pending hold whose list time is not named above) is never "resume now".
      if (hold) return `Stop cleared, but ${hold.words}, so entries stay refused (the "list pending" hold) ${hold.until}.`;
      return "Stop cleared. Entries resume now under today's approved limits.";
    })().catch(() => neutral);
    try {
      return await Promise.race([look, new Promise<string>((r) => (timer = setTimeout(() => r(neutral), 3_000)))]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  // Cancels buy orders that have not filled at all. Protective stops of filled entries are left alone.
  // A first try of safety work (the redesign of 2026-11-14): counted by the shared request budget, never refused.
  // `seen` (wording only, capped entries round 3): how many limit buys the same open list showed partly filled and still working (a capped
  // entry; a load entry is 1 share and cannot be partly filled), which this never cancels (no extra request; nothing it cancels changes).
  private async cancelUnfilledEntries(seen?: { partlyFilled: number }): Promise<number> {
    return inRequestScope({ tag: "first" }, () => this.cancelUnfilledEntriesNow(seen));
  }
  private async cancelUnfilledEntriesNow(seen?: { partlyFilled: number }): Promise<number> {
    const open = await this.d.broker.listOrders("open", undefined, "a command's cancel of unfilled entries");
    if (seen) seen.partlyFilled = open.filter((o) => o.side === "buy" && o.type === "limit" && o.filledQty > 0 && o.filledQty < o.qty && o.status === "partially_filled").length;
    let n = 0;
    for (const o of open) {
      if (o.side === "buy" && o.filledQty === 0) {
        await this.d.broker.cancelOrder(o.id);
        n++;
      }
    }
    return n;
  }

  // What `load afternoon` is decided on: the day, the pause, the stop and not-flat flags, and Alpaca's positions and open orders
  // (null when Alpaca cannot be read: refused, fail closed).
  private async afternoonFacts(date: string) {
    const day = await this.d.store.getDay(date);
    // Michael's request A of 2026-12-06 (design point 7): the current pause, either of the two (currentPause).
    const cur = currentPause(await readPause(this.d.store, date), await readPause2(this.d.store, date));
    const pause = cur.pause;
    const pauseNo: PauseNo = cur.n;
    const stop = await this.d.store.getControl<StopFlag>(CONTROL_STOP);
    const notFlat = await this.d.store.getControl<NotFlatState>(CONTROL_NOT_FLAT);
    let positions: number | null = null;
    let openOrders: number | null = null;
    let equity: number | null | undefined = undefined;
    try {
      positions = (await this.d.broker.listPositions()).length;
      openOrders = (await this.d.broker.listOrders("open", undefined, "the load afternoon check")).length;
    } catch {
      positions = null;
      openOrders = null;
    }
    // The stop route also checks the day's loss (one account read, only then).
    if (plainStop(stop)) equity = await this.d.broker.getAccount().then((a) => a.equity).catch(() => null);
    return { day, pause, pauseNo, stop, notFlat, positions, openOrders, ...(equity !== undefined ? { equity } : {}) };
  }

  // Michael's request of 2026-11-17: his `stop` or `flatten` while the afternoon load window is on is written down (a day phase), so
  // `load afternoon` may start it again today (still only while flat, before 1:30 PM). A failed read or write only means it cannot start
  // again (the safe side); the stop itself is already saved.
  private async markAfternoonEndedEarly(now: Date, by: "stop" | "flatten"): Promise<void> {
    try {
      const date = etDate(now);
      const day = await this.d.store.getDay(date);
      if (!inAfternoonLoad(day, now)) return;
      await setPhase(this.d.store, date, LOAD_AFTERNOON_ENDED_EARLY_PHASE, now.toISOString());
      this.d.log?.("load_afternoon_ended_early", { date, by });
    } catch {
      /* the window then cannot start again today; nothing else depends on it */
    }
  }

  // Group 1, round 1: a `resume` while the window is on clears the early-end mark (an empty value never counts).
  private async clearAfternoonEndedEarly(now: Date): Promise<void> {
    try {
      const date = etDate(now);
      const day = await this.d.store.getDay(date);
      if (!inAfternoonLoad(day, now) || !day?.phases[LOAD_AFTERNOON_ENDED_EARLY_PHASE]) return;
      await setPhase(this.d.store, date, LOAD_AFTERNOON_ENDED_EARLY_PHASE, "");
      this.d.log?.("load_afternoon_ended_early", { date, cleared: true, by: "resume" });
    } catch {
      /* a failed clear leaves the mark; the window could then start again only after it ends (logged in the review) */
    }
  }

  // Writes the window's start and ends the pause, then says so.
  private async startAfternoonWindow(date: string, r: { switched: boolean; list: string[]; exits?: LoadExits }, facts: Awaited<ReturnType<CommandProcessor["afternoonFacts"]>>, at: Date): Promise<void> {
    // Michael's ruling of 2026-11-12 (afternoon): accepted with his own stop on (flat, checked by loadAfternoonRefusal), it clears the
    // stop with the same write `resume` makes. The window's phase is written first, so a failed clear leaves entries stopped (safe).
    const clearsStop = plainStop(facts.stop);
    // Michael's request of 2026-11-17: a window starting again (the earlier one ended early by his stop or flatten) keeps the earlier start
    // in its own phase and clears the earlier window's flat mark in the same write, so its own close-out runs when it ends.
    const previous = afternoonLoadStart(facts.day);
    // Michael's request of 2026-11-18: the window's stop and take-profit are written in the same write as its start, every time (the
    // defaults when none were given), so a window never runs with an earlier window's values.
    const exits: LoadExits = r.exits ?? { ...DEFAULT_LOAD_EXITS };
    const written = await setPhase(this.d.store, date, LOAD_AFTERNOON_PHASE, at.toISOString(), { [LOAD_AFTERNOON_EXITS_PHASE]: formatLoadExits(exits), ...(previous ? { [LOAD_AFTERNOON_PREVIOUS_PHASE]: previous.toISOString(), [AFTERNOON_FLAT_PHASE]: "" } : {}) });
    // Before the pause ends or the stop clears (both written next), so no entry can be priced from an earlier copy of the day.
    this.d.dayWritten?.(written);
    // Ends the current pause (2026-12-06: the second, when the window starts during it). The pause after the window is written on the first
    // pause's record (afternoonCloseoutPhase), as before, so `go` after the window ends it there.
    await updatePause(this.d.store, date, { on: false, resumedAt: at.toISOString(), resumedBy: "load afternoon" }, facts.pauseNo);
    if (clearsStop) await this.setStop(false, "owner command (load afternoon)", at);
    this.d.log?.("load_afternoon", { date, switched: r.switched, symbols: r.list.length, clearedStop: clearsStop, stopCents: exits.stopCents, takeProfitCents: exits.takeProfitCents, ...(previous ? { again: true, previousStart: previous.toISOString() } : {}) });
    const day = facts.day!;
    const end = afternoonLoadWindow({ ...day, phases: { ...day.phases, [LOAD_AFTERNOON_PHASE]: at.toISOString() } })?.end ?? middayTimes(day)!.lastEntryAt;
    const closeoutAt = day.closeAt ? centralClock(addMinutes(day.closeAt, -this.d.settings.closeoutMinutesBeforeClose)) : "the usual time";
    // Round 5 of piece 3 (group 2 B2 of round 4; wording only): the "list pending" hold as written with the window's start (the day record
    // that write returned, which carries the hold's phases). Still on (its clear by the window's list failed): the reply never says trading
    // resumed. The gate refuses by the hold either way.
    const holdOn = listHoldOn(written);
    const holdWords = `the "list pending" hold is still on (the window's list could not clear it), so entries stay refused for the rest of today: nothing tries the clear again, and only another afternoon load window's list could clear it. `;
    await this.say(
      [
        `**Afternoon load window on${previous ? " again" : ""} until ${centralClock(end)}**${previous ? " (the earlier one ended early by your stop or flatten)" : ""}`,
        `${loadWindowRules(exits)}`,
        `At most ${LOAD_MAX_POSITION_USD} dollars a position and up to ${MAX_TRADES_PER_MINUTE_LOAD_DAY} orders a minute (your ruling, this window only)`,
        r.switched ? `The live list is now ${r.list.length} cheap names (posted in trading)` : "",
        `${clearsStop ? (facts.pause?.on ? `Stop cleared, and ${facts.pauseNo === 2 ? "the second mid-day pause" : "the mid-day pause"} is over: ${holdOn ? holdWords : "trading resumed. "}` : `Stop cleared: ${holdOn ? holdWords : "trading resumed. "}`) : holdOn ? `${facts.pauseNo === 2 ? "The second mid-day pause" : "The mid-day pause"} is over, but ${holdWords}` : `Resumed: ${facts.pauseNo === 2 ? "the second mid-day pause" : "the mid-day pause"} is over. `}`.trim(),
        `At ${centralClock(end)} entries pause and a close-out sells to flat; trading does not resume on its own after it`,
        `The loss stop counts from the open; the regular close-out runs at ${closeoutAt}`,
        `In force for this window only: ${exitsInWords(exits)}${exits.stopCents === DEFAULT_LOAD_EXITS.stopCents && exits.takeProfitCents === DEFAULT_LOAD_EXITS.takeProfitCents ? " (the defaults)" : `; after it, back to the defaults (${exitsInWords(DEFAULT_LOAD_EXITS)})`}`,
      ].filter(Boolean).map((l, i) => (i === 0 ? l : `- ${l}`)).join("\n"),
    );
  }

  // `load afternoon` on a normal morning, once the screen and the feed switch are done: called by the worker in a pass that has
  // already read commands since the screen finished. Every condition is read again (Alpaca included, fail closed) just before the
  // window starts.
  async finishAfternoonLoad(date: string, r: { switched: boolean; list: string[]; route?: "pause" | "stop"; exits?: LoadExits }): Promise<void> {
    // A second guard (group 1's quick review of option B): nothing here runs unless `load afternoon` is switched on.
    if (!this.d.loadAfternoonEnabled) return;
    const at = this.d.now();
    if (etDate(at) !== date) return;
    const facts = await this.afternoonFacts(date);
    // Michael's ruling E (2026-11-12): the stop route is accepted on a normal morning too, under the same conditions. A window whose
    // command came in by the mid-day pause never starts with a stop that appeared since (a `stop` or `flatten` cancels the screen; any
    // other stop, for example one set by hand, is never cleared here).
    // Group 2, round 1 of the night release: a window whose command came in by Michael's stop starts only while that stop is still on
    // (a `resume` after the screen finished means it does not start, as the reply promised).
    const route = r.route ?? "pause";
    const why = loadAfternoonRefusal({ ...facts, now: at }) ?? (route === "pause" && facts.stop?.on ? "the stop flag is on" : route === "stop" && !plainStop(facts.stop) ? "the stop flag was cleared" : null);
    if (why) {
      this.d.log?.("load_afternoon_refused", { date, why });
      // Fix of 2026-11-12: the closing sentence depends on the reason (a stop on, or trading already resumed).
      const times = facts.day ? middayTimes(facts.day) : null;
      const lastEntryPassed = times !== null && at >= times.lastEntryAt;
      // The list note says when the list was switched and, while trading can still happen today, that any trading on those names uses
      // today's normal limits.
      const noMoreTrading = lastEntryPassed || Boolean(facts.stop?.on && facts.stop.reason.startsWith("daily loss stop"));
      const listNote = r.switched ? ` The live list was switched to the cheap names while ${route === "stop" ? "your stop kept entries off" : "paused"}${noMoreTrading ? "" : "; any trading on them uses today's normal limits (not the window's)"}.` : "";
      const tail = facts.stop?.on || (facts.pause && !facts.pause.on) || lastEntryPassed ? afternoonFailureTail(facts.stop, facts.pause, why, lastEntryPassed) : r.switched ? "If you send `go`, the normal placeholder trades on them." : "";
      // Its own post, after the command's reply, so the label and the command's name are written here.
      await this.say(replyLine({ kind: "refused", text: `Afternoon load window not started: ${why}.${listNote}${tail ? ` ${tail}` : ""}` }, "load afternoon", false));
      return;
    }
    await this.startAfternoonWindow(date, r, facts, at);
  }

  // The trailing stop (Michael's approvals of 2026-11-30, trail.ts): stored in today's day record, like the exit pair's switch, so it is off on
  // every new trading day and survives a restart the same day.
  private async trailCommand(cmd: { on: false } | { on: true; settings: TrailSettings }, now: Date): Promise<void> {
    const date = etDate(now);
    const day = await this.d.store.getDay(date);
    const word = `trail ${cmd.on ? "on" : "off"}`;
    const later = "Send it on the morning of the trading day (it is for that day only)";
    // Michael's item 1 of 2026-12-11 (evening): after today's close, or on a day with no session, stored for the next trading day, found as
    // `pair on` and `capped on` find it (pairGoesToToday). Before the close of a trading day, everything below is as before.
    if (!pairGoesToToday(day, now)) return void (await this.trailForNextDay(cmd, date, day, now));
    if (day.status === "lapsed") return void (await this.mark("refused", `Today opened with limits undecided, so there is no trading and \`${word}\` changes nothing now. ${later}.`));
    // Michael's answer of 2026-12-11 (evening), on group 2's round 3 finding: before the day's session opens (the morning, and from 11:00 PM
    // Central the evening before, when the date in New York is already that day) the replies name the day and `trail off` clears the switch.
    if (sessionPhase(day, now) === "before_open") return void (await this.trailBeforeOpen(cmd, date, day, now));
    const was = storedTrail(day);
    if (!cmd.on) {
      if (!trailUsed(day)) return void (await this.mark("nochange", "Trailing has not been on today, so `trail off` changes nothing."));
      const written = await setPhase(this.d.store, date, TRAIL_PHASE, "off", { [TRAIL_UNCAPPED_PHASE]: nextSpans(day, false, now) });
      this.d.dayWritten?.(written);
      this.d.log?.("trail_switch", { date, on: false, was: was !== null });
      const left = uncappedLeft(written, await this.d.store.listOrders(date));
      // The summary's "Trail" line is the confirmation (the words are in `help trail`); what is left over is a note, kept whole.
      this.setting(date);
      if (left) await this.mark("note", `Left over: ${left}. Each keeps its stop as it is now and a take-profit ${UNCAPPED_TAKE_PCT}% away until it exits or the close-out sells it (an entry not filled yet gets the same if it fills).`);
      return;
    }
    const s = cmd.settings;
    const b = storedBracket(day);
    const why = trailOnRefusals(day, s, "today");
    if (why.length > 0 || !b) return void (await this.mark("refused", `Trailing not switched on: ${why.join("; and ")}.`));
    // What an earlier `trail on uncapped` of the day left, trailed again (TRAIL_AGAIN_AFTER_OFF).
    const again = !was && s.uncapped ? uncappedLeft(day, await this.d.store.listOrders(date)) : null;
    const lastEntryAt = day.closeAt ? addMinutes(day.closeAt, -MIN_MINUTES_BEFORE_CLOSE) : null;
    const noEntries = lastEntryAt !== null && now >= lastEntryAt;
    const written = await setPhase(this.d.store, date, TRAIL_PHASE, formatTrail(s), { [TRAIL_UNCAPPED_PHASE]: nextSpans(day, s.uncapped, now) });
    this.d.dayWritten?.(written);
    this.d.log?.("trail_switch", { date, on: true, was: was !== null, uncapped: s.uncapped, distancePct: s.distancePct, startPct: s.startPct, stepPct: s.stepPct });
    // The summary's "Trail" line is the confirmation (the words are in `help trail`); no entries left today is a warning and what is trailed
    // again a note, each kept whole.
    this.setting(date);
    if (noEntries) await this.mark("warning", `No entries are left today (last entry ${centralClock(lastEntryAt!)}), so no new position will be trailed.`);
    if (again) await this.mark("note", `Trailed again from where their stops stand: ${again}.`);
  }

  // `trail on uncapped` / `trail off` on a trading day before its session opens (Michael's answer of 2026-12-11, evening, on group 2's round 3
  // finding: "Outside the open session, the replies name the day (as `pair on` does), and `trail off` on a day trailing has not run yet clears
  // the setting instead of writing "off"."). The day's own record, as the day path writes it (the worker's copy replaced at once, `dayWritten`),
  // and the day path's rules judged on it; the replies are those of the next-day route, naming the day. Trailing cannot have run before the
  // open (no entry is sent before it), so `trail off` removes the switch and its span (`clearPhases`): the day reads as if trailing was never on.
  private async trailBeforeOpen(cmd: { on: false } | { on: true; settings: TrailSettings }, date: string, day: DayRecord, now: Date): Promise<void> {
    const head = dayHead(date, day.openAt);
    const was = storedTrail(day);
    if (!cmd.on) {
      if (!trailUsed(day)) {
        this.d.log?.("trail_not_stored", { date, on: false, reason: "nothing_stored", beforeOpen: true });
        await this.mark("nochange", trailOffNothingReply(head));
        return;
      }
      const written = await clearPhases(this.d.store, date, [TRAIL_PHASE, TRAIL_UNCAPPED_PHASE]);
      this.d.dayWritten?.(written);
      this.d.log?.("trail_switch", { date, on: false, was: was !== null, cleared: true, beforeOpen: true });
      this.setting(date); // the full words: `help trail`
      return;
    }
    const s = cmd.settings;
    const b = storedBracket(day);
    const refusals = trailOnRefusals(day, s, "that day");
    if (refusals.length > 0 || !b) {
      this.d.log?.("trail_not_stored", { date, on: true, reason: "refused", why: refusals.join("; "), beforeOpen: true });
      await this.mark("refused", `Nothing was stored: \`trail on${s.uncapped ? " uncapped" : ""}\` is for ${head}, and ${refusals.join("; and ")}.`);
      return;
    }
    const written = await setPhase(this.d.store, date, TRAIL_PHASE, formatTrail(s), { [TRAIL_UNCAPPED_PHASE]: nextSpans(day, s.uncapped, now) });
    this.d.dayWritten?.(written);
    this.d.log?.("trail_switch", { date, on: true, was: was !== null, uncapped: s.uncapped, distancePct: s.distancePct, startPct: s.startPct, stepPct: s.stepPct, beforeOpen: true });
    this.setting(date); // the full words: `help trail`
  }

  // `trail on uncapped` / `trail off` after today's close, or on a day with no session (Michael's item 1 of 2026-12-11, evening): stored in the
  // next trading day's record exactly as `pair on` and `capped on` are (the same day-finding and the same "nothing stored" cases). The rules of
  // the day path apply to the record it would be written to: refused on a load day, without a bracket set for that day (a stored one counts),
  // and `trail on` without `uncapped` as today; `uncapped` takes no percent (the parser). `trail off` removes the stored switch and its span, so
  // that day reads as if trailing was never on; with nothing stored it writes nothing. One `trail_switch` row (`sentOn`, `nextTradingDay`), or
  // one `trail_not_stored` row with the reason.
  private async trailForNextDay(cmd: { on: false } | { on: true; settings: TrailSettings }, date: string, today: DayRecord | null, now: Date): Promise<void> {
    const on = cmd.on;
    const word = cmd.on ? (cmd.settings.uncapped ? "trail on uncapped" : "trail on") : "trail off";
    const why = pairNextWhy(date, today);
    let next: Awaited<ReturnType<NextSessionFinder["next"]>> = null;
    try {
      next = await this.d.sessions.next(now);
    } catch (err) {
      this.d.log?.("trail_not_stored", { sentOn: date, on, reason: "calendar", error: (err as Error).message });
      await this.mark("refused", trailNotStoredReply(word, null, why, "calendar"));
      return;
    }
    if (!next) {
      this.d.log?.("trail_not_stored", { sentOn: date, on, reason: "calendar" });
      await this.mark("refused", trailNotStoredReply(word, null, why, "calendar"));
      return;
    }
    const nextWhy = next.date === date ? "" : why;
    // Read just before writing, as `pair on` does.
    const target = await this.d.store.getDay(next.date);
    if (!target || !target.isTradingDay) {
      const reason = target ? "not_trading_day" : "no_record";
      this.d.log?.("trail_not_stored", { sentOn: date, on, reason, date: next.date });
      await this.mark("refused", trailNotStoredReply(word, next.date, nextWhy, reason));
      return;
    }
    const openAt = target.openAt ?? next.openAt;
    if (!cmd.on) {
      if (!trailUsed(target)) {
        this.d.log?.("trail_not_stored", { sentOn: date, on, reason: "nothing_stored", date: next.date });
        await this.mark("nochange", trailOffNothingReply(nextDayHead(next.date, openAt, nextWhy)));
        return;
      }
      await clearPhases(this.d.store, next.date, [TRAIL_PHASE, TRAIL_UNCAPPED_PHASE]);
      this.d.log?.("trail_switch", { date: next.date, on: false, was: storedTrail(target) !== null, cleared: true, sentOn: date, nextTradingDay: true });
      this.setting(next.date); // the full words: `help trail`
      return;
    }
    const s = cmd.settings;
    const b = storedBracket(target);
    const refusals = trailOnRefusals(target, s, "that day");
    if (refusals.length > 0 || !b) {
      this.d.log?.("trail_not_stored", { sentOn: date, on, reason: "refused", why: refusals.join("; "), date: next.date });
      await this.mark("refused", `Nothing was stored: \`trail on${s.uncapped ? " uncapped" : ""}\` is for ${dayWord(next.date)}, the next trading day${nextWhy ? ` (${nextWhy})` : ""}, and ${refusals.join("; and ")}.`);
      return;
    }
    const was = storedTrail(target);
    await setPhase(this.d.store, next.date, TRAIL_PHASE, formatTrail(s), { [TRAIL_UNCAPPED_PHASE]: nextSpans(target, s.uncapped, now) });
    this.d.log?.("trail_switch", { date: next.date, on: true, was: was !== null, uncapped: s.uncapped, distancePct: s.distancePct, startPct: s.startPct, stepPct: s.stepPct, sentOn: date, nextTradingDay: true });
    this.setting(next.date); // the full words: `help trail`
  }

  // The status line: on (its settings), or off with what it left over; nothing on a day it was never on.
  private trailStatus(day: DayRecord, orders: OrderRecord[], stopOn: boolean): string {
    const s = storedTrail(day);
    const left = uncappedLeft(day, orders);
    // (Michael's answer of 2026-12-14, before 8:47 AM CT, words only: shorter than the evening post's "7. trail:" line, trailLine, which is
    // unchanged; the `trail on` reply keeps the full words.)
    if (s) {
      const b = storedBracket(day);
      const head = isLoadDay(day) ? `Trail today: on but NOT used: a load day${left ? ` (${left})` : ""}` : `Trail today: on, ${trailInWords(s, b?.stopPct ?? null)}; not in a load window`;
      return `${head}${stopOn ? "; no raises while the stop flag is on" : ""}`;
    }
    return trailUsed(day) ? `Trail today: off since \`trail off\`${left ? `; ${left} (their stops stay as they are, take-profit ${UNCAPPED_TAKE_PCT}% away)` : ""}` : "";
  }

  // The mid-day cycle's status line (empty on a day without one).
  private async middayStatus(day: DayRecord | null): Promise<string> {
    if (!day || !middayTimes(day)) return "";
    const pause = await readPause(this.d.store, day.tradeDate).catch(() => null);
    const hold = (await readHold(this.d.store, day.tradeDate).catch(() => false)) ? "; `hold` is set" : "";
    // Group 2, round 1: the pause after the afternoon load window names that window's end and its own close-out.
    const w = afternoonLoadWindow(day);
    if (pause?.on && pause.reason === AFTERNOON_PAUSE_REASON && w) {
      // Group 2, round 2: from the regular close-out time on, that close-out has taken over (the afternoon one stops trying).
      const closeoutAt = day.closeAt ? addMinutes(day.closeAt, -this.d.settings.closeoutMinutesBeforeClose) : null;
      const state = day.phases[AFTERNOON_FLAT_PHASE] ? "flat" : closeoutAt && this.d.now() >= closeoutAt ? "the regular close-out took over" : "its close-out still selling";
      return `Mid-day cycle: entries paused again at ${centralClock(w.end)}, when the afternoon load window ended (${state})${hold}`;
    }
    if (pause?.on) return `Mid-day cycle: entries paused since ${pause.since ? centralClock(new Date(pause.since)) : "?"} (${middayFlat(day) ? "flat" : "mid-day close-out still selling"})${hold}`;
    if (pause?.resumedAt) return `Mid-day cycle: resumed at ${centralClock(new Date(pause.resumedAt))} (${resumedByText(pause.resumedBy)})`;
    return `Mid-day cycle: pause at ${centralClock(middayTimes(day)!.pauseAt)}${hold}`;
  }

  // The second mid-day pause's status line (Michael's request A of 2026-12-06), empty on a day without one.
  private async midday2Status(day: DayRecord | null): Promise<string> {
    const at = day ? secondPauseAt(day) : null;
    // Group 2, round 1 note: on a day with a first pause but no second (an early-close day, or the second at or after the last entry or the
    // close minus 5 minutes), `status` says so; with the setting "off" the "Settings:" line says it.
    if (day && !at && middayTimes(day) && middayPauseTimes().second !== null) return "No second mid-day pause today (its time is at or after today's last entry)";
    if (!day || !at) return "";
    const p = await readPause2(this.d.store, day.tradeDate).catch(() => null);
    const hold = (await readHold(this.d.store, day.tradeDate, 2).catch(() => false)) ? "; `hold` is set for it" : "";
    const skipped = day.phases[MIDDAY2_SKIPPED_PHASE];
    if (p?.on) return `Second mid-day pause: entries paused since ${p.since ? centralClock(new Date(p.since)) : "?"} (${midday2Flat(day) ? "flat" : "second mid-day close-out still selling"})${hold}`;
    if (p?.resumedAt) return `Second mid-day pause: resumed at ${centralClock(new Date(p.resumedAt))} (${resumedByText(p.resumedBy)})`;
    if (typeof skipped === "string" && skipped) return `Second mid-day pause: not run today (${skipped})`;
    // Round 2 (G2-4): after `load afternoon` before the second pause's time, it will not run (the check `hold` uses for a second pause to come).
    if (afternoonLoadStart(day)) return "Second mid-day pause: will not run today (an afternoon load window was started)";
    return `Second mid-day pause: at ${centralClock(at)}${hold}`;
  }

  // The settings of Michael's request A of 2026-12-06, as in use, and (his item of 2026-12-22, entries 228 and 229) today's close-out time,
  // from today's own close (a half day's is earlier); left out on a day with no session.
  private pauseSettingsLine(day: DayRecord | null): string {
    const t = middayPauseTimes();
    const pauses = t.second === null ? `pause ${clockWords(t.first)} (no second pause)` : `pauses ${clockWords(t.first).replace(/ CT$/, "")} and ${clockWords(t.second)}`;
    const closeout = day?.isTradingDay && day.closeAt ? `; close-out ${centralClock(addMinutes(day.closeAt, -this.d.settings.closeoutMinutesBeforeClose))}` : "";
    return `Settings: ${pauses}${closeout}; list size ${this.d.settings.liveListSize} (load day 30)`;
  }

  private async statusText(now: Date): Promise<string> {
    const flag = await this.d.store.getControl<StopFlag>(CONTROL_STOP);
    const day = await this.d.store.getDay(etDate(now));
    const [account, positions, clock] = await Promise.all([this.d.broker.getAccount(), this.d.broker.listPositions(), this.d.broker.getClock()]);
    const orders = day ? await this.d.store.listOrders(day.tradeDate) : [];
    const next = await this.d.sessions.next(now).catch(() => null);
    // Before the open the next session is today: its limits and switches are on the "Today" lines below, so the line names only the open
    // (Michael's item of 2026-12-22, entry 228: it said "limits request not posted yet" beside "Today: approved").
    const nextIsToday = Boolean(next && day && next.date === day.tradeDate);
    const nextDay = next && !nextIsToday ? await this.d.store.getDay(next.date) : null;
    const phase = sessionPhase(day, now);
    const phaseText = { no_session: "no session today (weekend, holiday or not set up)", before_open: `session not started (opens ${day?.openAt ? centralClock(day.openAt) : "?"})`, open: "session in progress", after_close: "session ended" }[phase];
    const disagree = (phase === "open") !== clock.isOpen && phase !== "no_session" ? " (the calendar and Alpaca's clock disagree, so check Alpaca)" : "";
    const hold = day && day.isTradingDay ? await this.listHold(day, now) : null;
    const lines = [
      "**Status**",
      `Stop flag: ${flag?.on ? `ON (${flag.reason})` : "off"}`,
      `Market: ${clock.isOpen ? "open" : "closed"} by Alpaca's clock; ${phaseText}${disagree}`,
      // Michael's yes of 2026-12-03 (about 7:15 AM, item 4): an exit pair switch stored for the next session (an evening `pair on`) shows here.
      next && nextIsToday ? `Next session: ${dayWord(next.date)}, opens ${centralClock(next.openAt)}` : next ? `Next session: ${dayWord(next.date)}, opens ${centralClock(next.openAt)}${nextDay ? `, limits ${nextDay.status}` : ", limits request not posted yet"}${nextDay && exitPairOn(nextDay) ? ", exit pairs on" : ""}${nextDay && cappedWillApply(nextDay) !== null ? `, capped entries on (cushion ${pctWords(cappedWillApply(nextDay)!)})` : ""}${nextDay && storedTrail(nextDay) ? `, trail on (${storedTrail(nextDay)!.uncapped ? "uncapped" : "capped"}${isLoadDay(nextDay) ? ", NOT used: a load day" : ""})` : ""}` : "",
      day ? `Today (${day.tradeDate}): ${day.status}${day.isTradingDay ? `, limits: ${day.status === "pending" ? pendingLimitsShort(day) : describeLimits(day.limits)}` : ""}` : "Today: not set up yet",
      day && day.isTradingDay ? loadLine(day).replace(/^5\. mode: /, "Mode today: ") : "",
      // Piece 3 fix (b): while the "list pending" hold refuses entries (or will from Armed), the line says so and names no entry time.
      day && day.isTradingDay && day.status === "approved" ? (hold && hold.kind !== "pending" ? "" : firstEntryStatus(day, this.d.settings.firstEntryMinutesAfterOpen, liveListMinutes(this.d.settings))) : "",
      hold ? `List hold: ${listHoldOn(day) ? "on" : "goes on at Armed"}, entries refused: ${hold.words} (${hold.until})` : "",
      // (Michael's answer of 2026-12-14, before 9:03 AM CT: the pending view shows the bracket and trail in these short forms too, not the
      // evening post's lines.)
      day && day.isTradingDay ? bracketStatusLine(day) : "",
      day && day.isTradingDay ? this.trailStatus(day, orders, flag?.on === true) : "",
      // Michael's request of 2026-12-02 (reading only): today's stored exit pair switch, the same record the protection code reads.
      day && day.isTradingDay ? `Exit pairs today: ${exitPairOn(day) ? "on" : "off"}` : "",
      // Capped entries (Michael's answers of 2026-12-03): today's stored switch, the same record the strategy and the gate read.
      day && day.isTradingDay ? cappedStatusLine(day) : "",
      // R1 (Michael's item b of 2026-12-07, night): only on a day it is on.
      day && day.isTradingDay ? r1StatusLine(day) : "",
      day && afternoonLoadWindow(day) ? afternoonStatusLine(day, now, await readPause(this.d.store, day.tradeDate).catch(() => null), this.d.settings.closeoutMinutesBeforeClose) : "",
      `Live list: ${day?.liveList ? day.liveList.join(" ") || "(empty)" : "not built yet"}`,
      // The short-position check, fix 2 (Michael, 2026-12-17): each held symbol with its signed share count (a short shows below 0).
      `Entries today: ${orders.filter((o) => o.status !== "failed" && o.status !== "rejected").length}; positions now: ${positions.length}${heldCounts(positions)}`,
      `Equity: ${account.equity.toFixed(2)} (day start ${day?.dayStartEquity?.toFixed(2) ?? "?"})`,
      await this.middayStatus(day),
      await this.midday2Status(day),
      this.pauseSettingsLine(day),
      afterOpenSettingsLine(this.d.settings),
      ...((await this.d.extraStatus?.()) ?? []),
    ];
    // (Unchanged on 2026-12-23: already a headline and one fact a line, and its longest must leave 200 characters free, Michael 2026-12-14.)
    return lines.filter(Boolean).join("\n");
  }
}

// The short-position check, fix 2 (Michael, 2026-12-17): the `status` line's held symbols with their signed share counts, shorts first
// (a short reads below 0), at most STATUS_HELD_SHOWN of them, then how many more. "" when nothing is held, so that line is as before.
export const STATUS_HELD_SHOWN = 12;
export function heldCounts(positions: ReadonlyArray<{ symbol: string; qty: number }>): string {
  if (positions.length === 0) return "";
  const ordered = [...positions.filter((p) => isShort(p.qty)), ...positions.filter((p) => !isShort(p.qty))];
  const shown = ordered.slice(0, STATUS_HELD_SHOWN).map((p) => `${p.symbol} ${p.qty}`);
  const more = ordered.length - shown.length;
  return ` (${shown.join(", ")}${more > 0 ? `, ${more} more` : ""})`;
}
