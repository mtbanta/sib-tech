// The scheduler: one pass every few seconds ("tick") that runs the day. Each step of the day is recorded in
// the database when it finishes, so a restart picks up where it left off and never repeats a step.
//
// A day, in New York time (Michael sees Central time in messages):
//   close + 10 min  request for the NEXT trading day's limits, with a checklist (Michael answers that evening)
//   open - 60 min   review of that day's limits (he can change them again)   open - 10 min  reminder if undecided
//   open - 45, open - 15 min (7:45, 8:15 AM Central)  a mention in commands if any limit is still undecided (Michael, 2026-11-27)
//   open - 45 min   daily screen builds the live list      open - 5 min   arming (cap and long only set at Alpaca), live prices
//   open            undecided limits lapse: no trading     open to close  entries (gate), order sync, loss stop
//   close - 5 min   close-out: flat                        close + 5 min  daily summary
// Commands are read on every tick, at any hour. The heartbeat is sent at the end of a tick that worked, and
// "fail" after a tick that did not, so Healthchecks hears when the worker is unwell, not only when it is dead.
import type { FullBroker } from "./broker.ts";
import { BrokerView } from "./broker-view.ts";
import { CommandProcessor, afternoonFailureTail, plainStop, replyLine, type CommandBot } from "./commands.ts";
import { dayOrderIndex } from "./order-index.ts";
import { COMMAND_READ_LIMIT } from "./discord-bot.ts";
import { DIGEST_PERIOD_MS, TradeDigest } from "./digest.ts";
import { addToRunning, CONTROL_FEES, estimateFees, type FeesRunning } from "./fees.ts";
import type { Governor } from "./governor.ts";
import { Liquidator, OPEN_STATUSES, SellGate, flattenLegs } from "./sells.ts";
import { MoveWatch } from "./moved-take-profit.ts";
import { CancelSeen } from "./cancel-seen.ts";
import { EndedReports } from "./ended-reports.ts";
import type { Order, RiddenStall } from "./alpaca-trading.ts";
import { changeWords, clockSpan, listPost, sessionDone } from "./message-look.ts";
import { priceCeilingFor, priceSkipLine } from "./screen.ts";
import type { Settings } from "./config.ts";
import { closeOut, type CloseoutOptions } from "./closeout.ts";
import { OrderGate, peakKey } from "./gate.ts";
import { resetOldShapeFutureDays, armDay, calendarNote, ensureDay, lapseIfUndecided, NextSessionFinder, NudgeTries, postLimitsRequest, postMorningReview, postReminderIfNeeded, postUndecidedNudges, suggestedFromHistory, type MorningSteps } from "./morning.ts";
import { ProgressGap, RetryBackoff } from "./retry-backoff.ts";
import { NotFlatWatch, type BeforeOpen } from "./not-flat-watch.ts";
import { BARE_GRACE_MS, enforceDailyLoss, fastLostExitSale, LIVE_CANCEL_KEPT, liveCancelPairTry, LossStopMemory, notePairBroken, notePairPartFilled, noteTimedOutStopEnded, settleFreshStop, SyncMemory, sweepEntriesWhileStopped, syncOrders, withoutStopAtLastLook } from "./risk.ts";
import { isExitPair } from "./exit-pair.ts";
import { bracketAt } from "./bracket.ts";
import { CAPPED_WAIT_MS, cappedAt, cappedEntryAt } from "./capped.ts";
import { PRESETS, WATCH_PASS_SLACK_MS, WATCH_POLL_MS, prevListTimes, shadowCushion, wouldBeList, type ShadowWatch } from "./shadow-watch.ts";
import { EMPTY_WATCH_SET_DETAIL, LIST_HOLD_PHASE, LIST_TIME_MARK_PHASE, LIST_WRITER_WORDS, LIST_WRITTEN_PHASE, NO_WATCH_SET_PREFIX, holdPhase, holdSession, listHoldOn, listMarkValue, listMarked, listWrittenValue, writtenPhase, type HoldSession, type ListWriter } from "./list-hold.ts";
import { flatNextShort, heldDeployUntil, heldLine, firstListEmpty, firstPauseWaitsForGo, heldForSecondTime, noStartPricesWhy, pauseListMarkPhase, pauseListMarkValue, pauseListMarked, pauseWindow, resumedBeforeListView, type PauseWindow, PAUSE_LAST_GOOD_WITHIN_MS, lastReadFailedLine } from "./pause-list.ts";
import { TURN_DOWN_CONTROL, isSuperseded, laterListOn, latestListBy, parseTurnDownState, sameList, type TurnDownState } from "./turn-down.ts";
import { LIST_STEP_LATEST_MS, LIST_STEP_WAITS_MS, LIST_TIME_PHASE, PROVISIONAL_STREAM_SIZE, SWITCH_SETTLE_MS, WATCH_SET_CONTROL, WATCH_SET_WAITS_MS, listSkipsLine, listSkipsShort, type OpenWatch } from "./after-open.ts";
import { r1On } from "./r1.ts";
import { CLOSEOUT_QUIET_MS, TRAIL_CAPPED, isUncappedEntry, stopInForce, Trail, trailStateKey, trailUsed, uncappedTakeAt } from "./trail.ts";
import { RiddenLog, STALE_SIGNAL, StallLog } from "./stall-log.ts";
import type { SelfMonitor } from "./self-monitor.ts";
import { SCREEN_MINUTES_BEFORE_OPEN, AFTERNOON_FLAT_PHASE, AFTERNOON_PAUSE_REASON, LOAD_ENTRY_WAIT_MS, LOAD_NOTE_PHASE, afternoonCloseoutPending, afternoonLoadStart, afternoonLoadWindow, inLoadWindow, isLoadDay, loadExitsAt, loadLine, loadWindow, type LoadExits } from "./load-mode.ts";
import { BusyPlaceholder } from "./strategy.ts";
import { RESCREEN_MOST_TRIES, RESCREEN_RETRY_WAITS_MS, RESCREEN_THEN_LOAD_DAY, RESCREEN_THEN_NO_ENTRIES, RESCREEN_THEN_RESUMED, RESCREEN_THEN_WINDOW, RESCREEN_WINDOW_ASKED, listChange, rescreenFailedThen, rescreenPhase, rescreenValue, rescreenWords } from "./rescreen.ts";
import { OrderUpdateHandler, type TradeUpdate } from "./order-stream.ts";
import { EntryExpiry } from "./entry-expiry.ts";
import { StopGapMeter, stopGapKey } from "./stop-gap.ts";
import { sessionLowKey, type SessionLowSaved } from "./session-low.ts";
import { ShadowLedger } from "./shadow-ledger.ts";
import { earlyLookAllowed } from "./early-wake.ts";
import type { Trade } from "./stream.ts";
import { CONTROL_NOT_FLAT, CONTROL_STOP, setPhase, type DayRecord, type NotFlatState, type StopFlag, type Store } from "./store.ts";
import { computeDay, formatSummary, isSentEntry, knownOrderIds, sellFillIds, type StopGapDay } from "./summary.ts";
import { listDaySliced, summaryWindows } from "./summary-listing.ts";
import { addMinutes, centralClock, centralTime, dayWord, etDate, etInstant, sessionPhase } from "./time.ts";
import { noteShorts, shortSentence, shortsOf, ShortWatch, type ShortWhere } from "./short-watch.ts";
import { PAPER_ONLY } from "./discord.ts";
import { CLOSEOUT_RETRY_MOST, MIDDAY_NOT_FINISHED, MIDDAY_NOT_FLAT_ALERT_AFTER_MS, MIDDAY_NOTE_PHASE, MIDDAY_PHASE, MIDDAY_RETRY_MS, blockedNext, lossPast, middayFlat, middayTimes, readHold, readPause, resumedByText, retrySymbols, startupAction, middayKey, midday2Key, updatePause, type MiddayPause, type StartupAction } from "./midday.ts";
import { MIDDAY2_PHASE, MIDDAY2_SKIPPED_PHASE, closeoutName, configureMiddayPauses, currentPause, lateResumeLine, midday2Flat, pauseFlat, pauseName, readPause2, secondPauseAt, secondPauseSkipWhy, twoPauses, type PauseNo } from "./midday.ts";
import { P1_FLOOR, P2_FLOOR, Reservation, RequestBudget, SALE_LINE_ROUTINE_MARGIN, withReservation } from "./request-budget.ts";
import { ProtectFirst } from "./protect-first.ts";
import { inRequestScope, outsideScope, type ScopeReservation } from "./request-scope.ts";
import { ProtectionLoop, type WakeKind } from "./protection.ts";
import type { PingKind } from "./heartbeat.ts";

export type Channel = "commands" | "trading" | "alerts";

export interface StreamLike {
  start(): void;
  stop(): void;
  status(): string;
  // A new live list on the same connection (the afternoon load window). A stream without it is stopped and started again.
  setSymbols?(symbols: string[]): void;
}

export interface LiveListResult {
  symbols: string[];
  names: Record<string, string>;
  // Michael's request of 2026-12-02: the names the screen passed over because their last close was above the price ceiling (when the list
  // filled, only those ranked ahead of the last name listed; when it came out short, every one). Absent: none.
  skippedForPrice?: Array<{ symbol: string; lastClose: number }>;
  // Logging only (Michael's request A of 2026-12-06): the date of the newest daily bar the screen saw.
  newestBarDate?: string | null;
}

export interface WorkerDeps {
  // The moved take-profit (Michael's decision of 2026-11-18): the latest bid and ask of some symbols, in one market-data read with a short
  // time limit. Unset (the tests that do not set it): no take-profit is moved; every sale keeps today's path.
  latestQuotes?: (symbols: string[]) => Promise<ReadonlyMap<string, { bid: number; ask: number; atMs: number; tradePrice?: number; tradeAtMs?: number }>>;
  settings: Settings;
  broker: FullBroker;
  governor: Governor;
  store: Store;
  bot: CommandBot;
  now: () => Date;
  ping: (kind: PingKind) => Promise<boolean>;
  // Builds the day's live list (universe, daily bars, screen). Slow (minutes), so it runs in the background.
  // `priceCeilingUsd` (Michael's request of 2026-12-02): the day's decided largest position; absent when undecided or unreadable.
  buildLiveList: (opts?: { load?: boolean; priceCeilingUsd?: number }) => Promise<LiveListResult>;
  makeStream: (symbols: string[], onTrade: (t: Trade) => void) => StreamLike;
  // Self-monitoring (Michael's approval of 2026-11-11): one `self_monitor` row a minute in the session. Absent: none.
  selfMonitor?: Pick<SelfMonitor, "sample">;
  // `load afternoon` on (the tests only, in the release of 2026-11-11: switched off, Michael's fallback option B).
  loadAfternoon?: boolean;
  // Alpaca's live order updates (order-stream.ts), connected from "Armed" to the close on every day (the speed release; release B
  // had them on load days only). Optional: without it the order sync alone frees symbols, as before.
  // `onStatus` (Michael's mid-day build of 2026-11-16, item 1): the stream's status as it changes, so a reconnect can bring an order sync.
  makeOrderStream?: (onUpdate: (u: TradeUpdate) => void, onStatus?: (status: string) => void) => StreamLike & { reconnects?: () => number };
  sleep?: (ms: number) => Promise<void>;
  log?: (level: "info" | "warn" | "error", event: string, data?: Record<string, unknown>) => void;
  // The timer for the order sync brought forward by a stop's cancel (default setTimeout; the tests run it by hand).
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  // The mid-day cycle (Michael, 2026-11-09) is on unless this is false. main.ts never sets it; only tests about something else, whose
  // simulated day crosses 10:30 AM Central, turn it off (the cycle itself is tested in test/midday.test.ts).
  middayCycle?: boolean;
  // The shadow watch (piece 1 of the screen-after-open proposal; logging only). Unset, or switched off inside: nothing.
  shadow?: Pick<ShadowWatch, "onPass" | "onTrade">;
  // The after-open list (piece 3; LIVE_LIST_TIME, shipped "off"): the 8:15 watch set and the morning rounds. Both unset, or the setting off: today's
  // 8:15 list, exactly as before.
  buildWatchSet?: (opts?: { priceCeilingUsd?: number }) => Promise<{ symbols: string[]; names: Record<string, string>; passFloor: number }>;
  openWatch?: Pick<OpenWatch, "begin" | "onPass" | "result" | "freshRound" | "dayOf" | "causes">;
  // Piece 5: one watch per pause window (main.ts gives them with the open watch). Without them the pauses keep today's daily-bar re-screen.
  pauseWatch?: (n: PauseNo) => Pick<OpenWatch, "begin" | "onPass" | "result" | "dayOf" | "causes">;
  // The redesign of 2026-11-14, part 1: the shared request budget (main.ts makes it, so the Alpaca client's `onSend` counts into it).
  // Without one, the worker makes its own on its clock and the governor's estimate of Alpaca's remaining requests.
  budget?: RequestBudget;
}

// The speed release, item 3: the order sync runs every 10 seconds on every day (it was 30 on a normal day, 10 on a load day). With the
// live order updates connected it is the backstop and reads only the last 10 minutes of orders (risk.ts).
// Decision 2 of 2026-11-06: the day phase set when shares carried from an earlier day were sold (the summary's "carried" note).
export const CARRIED_PHASE = "carried";
// Decision 2 of 2026-11-06: the summary's reads (on a day of 10,000 fills or more, a few hundred: the fills' pages and the lookups) wait
// while Alpaca's request budget is below this, so the summary never runs the bucket low and never causes a rate-limit answer.
export const SUMMARY_MIN_BUDGET = 100;
export const SYNC_EVERY_MS = 10_000;
// Michael's mid-day build of 2026-11-16, item 4: the most entries the morning line looks up at Alpaca (those still stored as working).
export const MORNING_LINE_LOOKUPS = 20;
// Group 2, round 1: the most time, in all, the morning line's lookups may take (real time).
export const MORNING_LINE_LOOKUP_MS = 3_000;
// The speed release, item 8: the gate's cached account and positions are read every 10 seconds while the live order updates are
// connected (they keep the positions current in between), and every 5 seconds, as before, while they are not. 10, not the
// proposal's 15: the gate refreshes a view older than 15 seconds inside the order path, and passes run every 5 seconds.
export const VIEW_EVERY_MS = 10_000;
export const VIEW_EVERY_NO_STREAM_MS = 5_000;
// The speed release, item 10: the request and stream statistics are written every minute of the session (they were every 5 minutes,
// and every minute only around a load window).
export const STATS_EVERY_MS = 60_000;
// A self-monitoring sample covering more than this is written as a marker row only (`longWindow`).
export const SELF_MONITOR_MAX_WINDOW_MS = 120_000;
// Successful remainder sales (shares left without a stop, sold by the order sync) are gathered into one alert a minute (the speed
// release, decision 6): on 2026-11-05 they were 101 separate alerts, and at the 3 second grace of that time about 270 a day were expected.
// A sell not filled yet is still posted at once; a position that cannot be sold gets one alert, one after 5 minutes and one line when it
// resolves (release 1 of 2026-11-09, risk.ts `cleanupSale`).
export const REMAINDER_ALERT_EVERY_MS = 60_000;
// (Since A4 of 2026-11-12 a remainder gets a fresh stop, so these sales are only the fallbacks: a refused fresh stop, or another position on
// the symbol.)

// The batched alert: one line listing each symbol and the shares sold.
// A raised stop the order list did not show (`hidden`, the trailing stop): the stack cancelled what was left of its exits itself, so those are named apart.
export function remainderAlert(sales: Array<{ symbol: string; shares: number; hidden?: boolean }>): string {
  const n = sales.length;
  const list = (x: typeof sales) => x.map((s) => `${s.symbol} ${s.shares}`).join(", ");
  const by = sales.filter((s) => !s.hidden);
  const mine = sales.filter((s) => s.hidden);
  const head = `**Sold ${n} remainder${n === 1 ? "" : "s"} left without a stop**`;
  if (mine.length === 0) return `${head} (Alpaca cancelled the stop when the take-profit partly filled): ${list(by)}.`;
  const own = `the take-profit partly filled and I could not confirm the raised stop, so I cancelled what was left of the exits: ${list(mine)}`;
  return by.length === 0 ? `${head} (${own.replace(": ", "): ")}.` : `${head}: Alpaca cancelled the stop when the take-profit partly filled: ${list(by)}; ${own}.`;
}
const FLUSH_EVERY_MS = 60_000;
// The database outage fix (entry 240): the longest a sale or the order sync waits for the database, and how long a stock is seen without a
// working stop during an outage before it is named in an alert.
const DB_WAIT_MS = 2_000;
const WITHOUT_STOP_ALERT_AFTER_MS = 15_000;
const isLossStop = (flag: StopFlag | null): boolean => !!flag?.on && flag.reason.startsWith("daily loss stop");
type PauseWhich = "first" | "second" | "afternoon";
const PAUSE_WORDS: Record<PauseWhich, string> = { first: "the mid-day pause", second: "the second mid-day pause", afternoon: "the pause after the afternoon load window" };
const NOT_FLAT_WITHOUT_DB = " The database did not answer in time, so this close-out runs without it; treat the stocks named as having no working stop.";
// Capped entries (Michael's choice 1 of 2026-12-03, about 5:45 PM): the read of one capped entry just before its 5 second cancel is sent
// once, with no retry: this scope leaves the Alpaca client no room for a retry (retryAllowedInScope). Its one request is counted in the shared
// request budget like every other (the client's onSend, tagged "entry"); nothing is reserved for it.
export const READ_ONCE: ScopeReservation ={ charge: () => undefined, retryRoomLeft: () => 0 };
// The close-out's first retry wait before the close (item 3 of 2026-11-13: then 40 s, at most 60, and 20 s again in the last minute).
const CLOSEOUT_RETRY_MS = 20_000;
// Michael's change B of 2026-11-14: from this long before the close (2:58 PM Central on a normal day) the regular close-out's retry (at
// the set time, 2:55 by default) is counted but never refused by the shared request budget, so the account always gets flat before the close.
export const CLOSEOUT_NEVER_REFUSED_MS = 2 * 60_000;
// The emergency close-out's most tries in a day, the first included (Michael's answer 1 of 2026-12-21, night, entry 225: "More tries with
// growing waits, up to a fixed number and ending at the close"; the number is the builder's; a restart starts the count again). The waits are 20 s, then
// 40 s, then 60 s each (without the regular close-out's 20 s in the last minute), so 31 tries reach the close even when they start at the setting's longest, 30 minutes before it.
export const EMERGENCY_CLOSEOUT_TRIES = 31;
// Item 3 of 2026-11-13: the wait before the next try after `attempts` tries: `firstMs` after the first, doubling, at most `maxMs`.
export function retryGapMs(firstMs: number, attempts: number, maxMs = 3 * firstMs): number {
  return attempts <= 1 ? firstMs : Math.min(firstMs * 2 ** (attempts - 1), maxMs);
}
// The daily loss stop is checked every 5 seconds (Michael's ruling, 2026-11-03; it was 30, then 10). Passes run on a 5 second
// tick, so the check runs on every tick; the 1 second allowance keeps a tick that fires a few milliseconds early from pushing it
// to 10.
export const LOSS_STOP_EVERY_MS = 5_000;
const LOSS_STOP_SLACK_MS = 1_000;
// Michael's ruling, 2026-11-03: if his commands cannot be read for this long, new entries are blocked (one alert) until a read
// works again. Stops at Alpaca, the daily loss stop and the close-out carry on. After a start, entries also wait for the first
// read that works: a `stop` sent while the worker was down may be waiting, and the worker cannot know how long it has waited.
export const COMMANDS_UNREAD_BLOCK_MS = 120_000;
// A pass that has run this long is stuck (review round 5, finding 1). Every call in a pass has its own time limit now, so this
// should never happen; if it does, the watchdog takes over the safety work that needs only the broker (see watchdog()).
export const PASS_WATCHDOG_MS = 60_000;
// The close-out timer (Michael's decision of 2026-11-20): a pass sets a close-out's timer once its first try is due within this time (three
// passes), and a timer that fires early is set again for the rest at most this many times.
export const CLOSEOUT_TIMER_AHEAD_MS = 15_000;
export const CLOSEOUT_TIMER_REARMS = 3;
type CloseoutTimerKind = "midday" | "midday2" | "afternoon" | "regular";

// The afternoon screen switches the live list only while nothing trades, by the route its command came in: the mid-day pause on with
// no stop (as before), or (Michael's ruling E of 2026-11-12) Michael's own stop still on (`stop` or `flatten`, never the daily loss
// stop), which keeps entries off until the window starts.
export function switchAllowed(pause: { on: boolean } | null, stop: StopFlag | null, route: "pause" | "stop" = "pause"): boolean {
  return route === "stop" ? plainStop(stop) : Boolean(pause?.on) && !stop?.on;
}
// Why it was not allowed (only called when switchAllowed is false); the pause route keeps its earlier wording.
export function notSwitchedWhy(pause: { on: boolean } | null, stop: StopFlag | null, route: "pause" | "stop" = "pause"): string {
  if (route === "stop") return stop?.on ? "the daily loss stop is on" : "the stop flag was cleared";
  return stop?.on ? "the stop flag is on" : "trading is no longer paused for the mid-day cycle";
}


// Michael's request of 2026-12-02 (logging only): who cancelled a bracket's stop that Alpaca's live updates reported cancelled while its
// take-profit had partly filled. Alpaca cancels a bracket's stop itself at the take-profit's first piece, 1 to 4 ms after it on every case
// measured (2026-11-30, 2026-12-02), so a cancel 0 to 10 ms after the latest selling-limit piece of the same bracket (Alpaca's group id; both
// times Alpaca's own; 10 ms is the allowance the K rules give two linked orders) is "Alpaca", but only when no sale of ours could have sent
// the cancel. Never "Alpaca" (group 2, round 1): while `guard.ours` is true (a whole-account sale owned the selling, a close-out, `flatten`,
// the loss stop's sale, a carried sale or the mid-day close-out; this entry's own sale ran; any sale was in the sell queue; or the daily loss
// stop fired today in this process, whose retry cancels exits itself: any of them may have sent the cancel), nor when the
// cancel's time is this worker's clock standing in for Alpaca's (`cancelAtClock` "worker"), nor without a piece of that bracket, nor (piece a,
// round 4) for a report that is not being handled on its first arrival at that moment (`firstDelivery` not true: a report the trail held and
// handed on later, by its replay after a raise was found rejected or after a raise in flight settled or its wait ended, or a second report of
// the same order): either way `ours` is not read at the report's first arrival. Then
// "not known": read Alpaca's records against the sale's own `cancelsSentAt` or the close-out's steps. During a sale of ours it stays "not
// known" by Michael's ruling of 2026-12-02 (9:05 PM, item 3).
export function stopCancelledBy(
  cancelAtMs: number,
  pieceAtMs: number | undefined,
  guard: { ours: boolean; atFromAlpaca: boolean | undefined; firstDelivery?: boolean | undefined },
): { pieceAt: string | null; msAfterPiece: number | null; cancelAtClock: "Alpaca" | "worker"; cancelledBy: "Alpaca" | "not known" } {
  const cancelAtClock = guard.atFromAlpaca === true ? "Alpaca" : "worker";
  if (pieceAtMs === undefined || !Number.isFinite(pieceAtMs) || !Number.isFinite(cancelAtMs)) return { pieceAt: null, msAfterPiece: null, cancelAtClock, cancelledBy: "not known" };
  const ms = cancelAtMs - pieceAtMs;
  const alpaca = guard.ours === false && guard.firstDelivery === true && cancelAtClock === "Alpaca" && ms >= 0 && ms <= STOP_CANCEL_AT_PIECE_MS;
  return { pieceAt: new Date(pieceAtMs).toISOString(), msAfterPiece: ms, cancelAtClock, cancelledBy: alpaca ? "Alpaca" : "not known" };
}
export const STOP_CANCEL_AT_PIECE_MS = 10;
// At most this many brackets' latest selling-limit piece kept a day (the oldest dropped first; a dropped one reads "not known").
export const LIMIT_PIECES_KEPT = 5_000;

// Michael's answers of 2026-12-14 (before 9:56 AM CT; words and display only): in `status`, a "Last problem" text over 80 characters shows
// its first 80 and a pointer to the run log, and the full text is stored in the run log once per distinct problem, not on every `status`.
export const LAST_PROBLEM_SHOWN = 80;
export const LAST_PROBLEM_POINTER = "... (full text in the run log)";
// At most this many distinct problems remembered as already stored (the set is emptied when full; a problem stored again after that is harmless).
export const LAST_PROBLEMS_REMEMBERED = 100;
export function lastProblemLine(text: string): { line: string; cut: boolean } {
  if (text.length <= LAST_PROBLEM_SHOWN) return { line: `Last problem: ${text}`, cut: false };
  return { line: `Last problem: ${text.slice(0, LAST_PROBLEM_SHOWN)}${LAST_PROBLEM_POINTER}`, cut: true };
}

export class Worker {
  private readonly d: WorkerDeps;
  private readonly commands: CommandProcessor;
  private readonly gate: OrderGate;
  private readonly inflight = new Set<string>();
  private stream: StreamLike | null = null;
  private streamDate: string | null = null;
  private strategy: BusyPlaceholder | null = null;
  private lastSync = 0;
  private lastTradeAt: Date | null = null;
  private lastTickError: string | null = null;
  private readonly problemsStored = new Set<string>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private ticking = false;
  private failedTicks = 0;
  private lastOkPing = 0;
  private notFlat = false;
  private notFlatLoaded = false;
  private notFlatSaved = false;
  private lastFlowAlert = 0;
  private lastCarriedScan = 0;
  private lastScanAlert = 0;
  private notFlatAlertDate: string | null = null;
  // The emergency close-out's tries today (in memory only: a restart starts them again). See emergencyCloseoutIfNeeded.
  private emergency: { date: string; closeAt: Date; tries: number; running: boolean; endedAt: number; threw: boolean; remaining: string[]; lastCost: number } | null = null;
  private lastCloseoutAttempt = 0;
  // Item 3 of 2026-11-13 (Michael's retry rule: a maximum number of tries or a maximum rate, always with a backoff): one backoff for each
  // older retry that had none. Each wait starts small and doubles to its cap; a success resets it.
  private readonly unsavedStopRetry = new RetryBackoff(5_000, 30_000);
  private readonly notFlatSaveRetry = new RetryBackoff(5_000, 30_000);
  private readonly migrateRetry = new RetryBackoff(5_000, 60_000);
  private readonly carriedScanRetry = new RetryBackoff(5_000, 60_000); // the first retry on the next pass, as before
  private readonly lapseRetry = new RetryBackoff(5_000, 60_000);
  private readonly stopGapRetry = new RetryBackoff(5_000, 60_000);
  private readonly sessionLowRetry = new RetryBackoff(5_000, 60_000); // its reads and saves (records only)
  private sessionLowBusy = false;
  private readonly limitsFlowRetry = new RetryBackoff(5_000, 60_000);
  private readonly armRetry = new RetryBackoff(10_000, 60_000);
  // Background steps that are retried when they fail (the screen, the daily summary): waits by step name.
  private readonly stepRetry = new Map<string, RetryBackoff>([
    ["screen", new RetryBackoff(5_000, 60_000)],
    ["summary", new RetryBackoff(5_000, 5 * 60_000)],
  ]);
  private lastCarriedAttempt = 0;
  // The redesign of 2026-11-14: what the last carried-position try sent (the next retry's reservation).
  private carriedLastCost: number | null = null;
  private carriedAttemptDate: string | null = null;
  private carriedAttempts = 0;
  // Group 1, round 2 of the weekend build: the mid-day and afternoon close-out retries grow their wait only while they sell nothing.
  private readonly middayProgress = new ProgressGap();
  private readonly afternoonProgress = new ProgressGap();
  // Close-out tries since the close (their own count: the tries before the close do not lengthen the first wait after it).
  private closeoutAttemptsAfterClose = 0;
  private lastArmAttempt = 0;
  // Michael's request of 2026-11-27: failed tries of the 7:45 and 8:15 AM undecided-limits mentions (morning.ts, at most 3 each).
  private readonly nudgeTries = new NudgeTries();
  private lastArmAlert = 0;
  // True while any close-out (regular, carried-over or emergency) is running, so two never overlap.
  private closingOut = false;
  private readonly sessions: NextSessionFinder;
  private readonly calendarNoteMissed = new Set<string>(); // the dates whose missing calendar line was logged (once each)
  private readonly view: BrokerView;
  // The short-position check, fix 1 (Michael, 2026-12-17; short-watch.ts): every short a positions read or a live update shows, one stored
  // `short_position_seen` row per symbol and place a day (at most 50 a day) and one alert naming Michael per symbol a day. Never sends an order.
  readonly shortWatch: ShortWatch;
  private readonly digest = new TradeDigest();
  private readonly liquidator: Liquidator;
  private readonly sellGate: SellGate;
  private migrated = false;
  private lastViewSlow = 0;
  private lastDigest = 0;
  private remainderSales: Array<{ symbol: string; shares: number; hidden?: boolean }> = [];
  private lastRemainderAlert = 0;
  private lastFlush = 0;
  private lastStatsEvent = 0;
  private lastViewError = 0;
  // Michael's item 1 of 2026-12-14 (after the 12:30 review): one stored row per Alpaca stall like the 11:34 one (records only; see noteStall).
  private readonly stallLog = new StallLog();
  // Michael's item 3 of 2026-12-14, evening: reads the Alpaca client's tries rode through for 20 s or more (records only; see noteRiddenStall).
  private readonly riddenLog = new RiddenLog();
  // Michael's decision 5 of 2026-12-15, evening (records only): the trading date whose rows answered before the open were written.
  private riddenOpenDate = "";
  private lastLossCheckAlert = 0;
  private lastCommandReadOk: number | null = null;
  private startedAtMs: number | null = null;
  private commandsAlerted = false;
  // Review round 5 (finding 1): when the current pass started, and the watchdog's state for a pass that runs too long.
  private passStartedAt = 0;
  private watchdogRunning = false;
  private watchdogAlerted = false;
  private lastWatchdogPing = 0;
  // Review round 5 (finding 3): the last day record read for today, used when the database cannot be read.
  private lastDay: DayRecord | null = null;
  private lastDayFallbackAlert = 0;
  // Michael's instructions of 2026-12-12: outside market hours, when the not-flat check is tried again after a failure and which alerts
  // about the failure are posted (not-flat-watch.ts). Replaces the 30-minute alert of decision 5 of 2026-11-24.
  private readonly notFlatWatch = new NotFlatWatch();
  private passDegraded = false;
  private lastMigrateAlert = 0;
  // The loss stop's own schedule and memory, and the date its first check after this start (with today's equity history) worked.
  private lastLossStop = 0;
  private readonly lossMemory = new LossStopMemory();
  // Release A, fix 1: what the order sync remembers between runs, and when a bare remainder reaches its grace time (the next
  // sync runs then instead of waiting the full 10 or 30 seconds).
  private readonly syncMemory = new SyncMemory();
  // Release A, fixes 3 and 5: the day whose close-out has been attempted, and how many times (the first is "close-out", the
  // rest "retry"). The carried-position sale never runs on a day whose close-out has started.
  private closeoutAttemptDate: string | null = null;
  private closeoutAttempts = 0;
  // Release A, fix 5: heartbeat failure signals sent in the current not-flat episode.
  private failPings = 0;
  private lossRederivedDate: string | null = null;
  private lastBackgroundAlert = new Map<string, number>();
  private retryingStop = false;
  // Release B: the live order updates (every day since the speed release), and what they freed; the last price seen per symbol.
  private orderStream: (StreamLike & { reconnects?: () => number }) | null = null;
  private orderStreamDate: string | null = null;
  private orderHandler: OrderUpdateHandler | null = null;
  private readonly lastPrices = new Map<string, number>();
  // The speed release: waits that end at a live order update (item 9); the load window's entry wait (decision 4); the stop-gap
  // measurement (decision 3); the sync brought forward by a stop's cancel (decision 3); the per-minute statistics (item 10).
  private readonly waiters = new Set<{ symbols: ReadonlySet<string>; wake: () => void }>();
  private readonly entryExpiry: EntryExpiry;
  private readonly stopGap = new StopGapMeter();
  private stopGapDate: string | null = null;
  private stopGapSaving = false;
  // The redesign of 2026-11-14, part 2: the protection loop (protection.ts) owns when each position's protection work runs: the order sync
  // hands it each action and asks it for wakes, and the live updates wake the entry they are about. It replaces the sync brought forward by
  // a timer (`syncAt`), fix (a)'s marks and the list-lag recheck's own timer.
  readonly loop: ProtectionLoop;
  // Refusals in a row of a list-lag look for room (its out-of-room event is stored once per wait).
  private lagWaits = 0;
  // Logging only (Michael's approval of 2026-11-10), for `late_notice`: when the live updates last reported each symbol's stop cancelled,
  // and the moment the protection loop was woken for (since the redesign of 2026-11-14; the timed sync is gone).
  private readonly stopCancelSeen = new Map<string, { alpacaAtMs: number; receivedMs: number; wokeFor: number }>();
  // Michael's request of 2026-12-02 (logging only): Alpaca's time of the latest piece of a selling limit (a take-profit or a moved one) that the
  // live updates reported for each bracket today (by Alpaca's group id, which a bracket's legs and their replacements share), for
  // `trail_stop_cancelled_at_partial_take_profit.cancelledBy`. Never read by a decision. Cleared each day; at most LIMIT_PIECES_KEPT kept.
  private readonly lastLimitSellPieceAt = new Map<string, number>();
  // The trade digest only (messaging): take-profit legs already counted (Alpaca order ids), so a partial fill and a later fill count once.
  private readonly digestTakeProfits = new Set<string>();
  private syncAgain = false;
  private sessionForSync: { day: DayRecord; closeAt: Date } | null = null;
  // Michael's mid-day build of 2026-11-16, item 1: the live updates went down (a reconnect is under way), and a sync is owed once they are
  // live again but could not start yet because another sync was running.
  private orderStreamWasDown = false;
  private reconnectSyncOwed = false;
  private lastRawSampleAt = 0;
  private rawSample: string | null = null;
  // Decision 4 of 2026-11-06 (shadow only): the estimate's own book of cash and shares, and each loss-stop read's comparison.
  private readonly shadowLedger = new ShadowLedger();
  private shadowReconnects = 0;
  private shadow: Array<{ diff: number; at: number; estimate: number; equity: number; sinceFillMs: number | null; sinceBaseMs: number | null }> = [];
  private shadowNoEstimate = 0;
  // Decision 1 of 2026-11-06: entries whose two exits the live updates reported lost, with the symbol, when, and the syncs tried.
  private readonly lostExitsPending = new Map<string, { symbol: string; at: number; tries: number }>();
  // Protect-first (Michael's night build request of 2026-11-16, item 2; protect-first.ts): while a held position lacks a confirmed stop,
  // new entries stop and P2 gives way for up to 30 s, then entries run at a reduced rate until every position is protected or sold.
  // (Switched off: see the constant, PROTECT_FIRST.)
  readonly protectFirst: ProtectFirst;
  // Michael's item 1 of 2026-11-13 (afternoon): a remainder whose stop cancel the live update reported complete gets up to 3 more syncs,
  // 0.5, 1 and 2 seconds apart, until it has its fresh stop (or is sold or closed); the 10 second sync is the backstop after that.
  private readonly stopCancelPending = new Map<string, { symbol: string; at: number; tries: number }>();
  // The mid-day cycle (Michael, 2026-11-09): what started this process (main.ts, from the start note), whether the start-up decision
  // about the pause has been made, the mid-day close-out's last attempt, and the day its not-flat alert went out.
  private startInfo: { deploy: boolean; release: string } | null = null;
  private middayStartupDone = false;
  private lastMiddayAttempt = 0;
  private middayAlertDate: string | null = null;
  // Michael's ruling of 2026-11-09 on a mid-day close-out that ends not flat: the first try is not held back; each retry (one round,
  // every 20 seconds at most) runs only with room in the shared request budget (the redesign of 2026-11-14: P1, its estimated cost against
  // the minute, down to 20 of Alpaca's remaining). Each try's real cost is what it sent. One alert when a try first ends not flat, and one
  // more if still not flat 5 minutes later.
  readonly budget: RequestBudget;
  private closeoutLastCost: number | null = null;
  private middayAttemptDate: string | null = null;
  private middayAttempts = 0;
  private middayLastCost: number | null = null;
  private middayNotFlatSince: number | null = null;
  private middayLastRemaining: string[] = [];
  private middayFiveMinAlertDate: string | null = null;
  // The second mid-day pause (Michael's request A of 2026-12-06): its close-out's own tries, counted apart from the first's so its first try
  // is a first try (never refused) with its own alert, exactly like the first's. Retries: the first's rules (MIDDAY_RETRY_MS, longer while
  // nothing sells, at most a minute; P1 of the shared budget within 60 a minute; MIDDAY_RETRY_SYMBOLS a retry), until flat or the regular
  // close-out's time.
  private lastMidday2Attempt = 0;
  private midday2AttemptDate: string | null = null;
  private midday2Attempts = 0;
  private midday2LastCost: number | null = null;
  private midday2NotFlatSince: number | null = null;
  private midday2LastRemaining: string[] = [];
  private midday2AlertDate: string | null = null;
  private midday2FiveMinAlertDate: string | null = null;
  private readonly midday2Progress = new ProgressGap();
  // The date the second pause was found not to run (design point 4), held in memory too so a failed write of its day phase cannot start it.
  private midday2SkippedDate: string | null = null;
  // True from 10:30 until the mid-day close-out has finished flat (set on every pass): the mid-day close-out alone sells then.
  private middayOwnsSelling = false;
  // The close-out timers (Michael's decision of 2026-11-20): at most one per kind, with its due time and how often it was set again.
  private readonly closeoutTimers = new Map<CloseoutTimerKind, { dueMs: number; handle: unknown; rearms: number }>();
  // The close-out after the afternoon load window (Michael, 2026-11-12). Since Michael's request of 2026-11-17 the "date" fields hold the
  // window's key (the date and the window's start), as the window may start again the same day.
  private lastAfternoonAttempt = 0;
  private afternoonAttemptDate: string | null = null;
  private afternoonAttempts = 0;
  private afternoonLastCost: number | null = null;
  private afternoonLastRemaining: string[] = [];
  private afternoonAlertDate: string | null = null;

  private secondReadsHeldDate: string | null = null; // the day the second window's reads waited for the first pause's list (words only)
  private readonly madeAtMs: number; // when this process's worker was made (words only: noStartPricesWhy)
  constructor(deps: WorkerDeps) {
    this.d = deps;
    this.madeAtMs = deps.now().getTime();
    this.shortWatch = new ShortWatch({
      now: () => deps.now().getTime(),
      dateOf: (ms) => etDate(new Date(ms)),
      row: (fields) => deps.log?.("warn", "short_position_seen", fields),
      alert: (text) => void this.say("alerts", text, { mentionOwner: true }).catch(() => undefined),
    });
    // Michael's request A of 2026-12-06: the two pause times from the settings, set once for this process (midday.ts).
    if (typeof deps.settings.middayPause1Minutes === "number") configureMiddayPauses({ first: deps.settings.middayPause1Minutes, second: deps.settings.middayPause2Minutes ?? null });
    this.budget = deps.budget ?? new RequestBudget({ now: () => deps.now().getTime(), remaining: () => deps.governor.budget(), log: (e, data) => deps.log?.("info", e, data) });
    this.syncMemory.budget = this.budget;
    this.lossMemory.budget = this.budget;
    deps.governor.setSafetyHold?.(this.budget);
    this.loop = new ProtectionLoop({ now: () => deps.now().getTime(), ...(deps.setTimer ? { setTimer: deps.setTimer } : {}), ...(deps.clearTimer ? { clearTimer: deps.clearTimer } : {}), look: (ids, kind, extra, until) => this.look(ids, kind, extra, until), log: (e, data) => deps.log?.("info", e, data), onActionFailed: (id, label, err) => this.protectionActionFailed(id, label, err), onLagDropped: () => this.lagWaitOver(), roomAt: (need) => {
      // Group 1, round 4 of part 2: asked locally (no request): when the shared budget would grant that try with the look's reads ahead of it.
      const r = this.budget.roomFor(need.cls, need.n, true, need.reads, need.minuteCap);
      if (r.ok) return null;
      // Michael's ruling of 2026-11-17: a stuck sale still waiting for Alpaca's room keeps new entries giving way until it is checked again.
      if (need.stuckSale) this.budget.noteStuckSaleWaiting(r, r.at, "stuck sale room check");
      return r.at;
    } });
    this.sessions = new NextSessionFinder(deps.broker);
    this.view = new BrokerView(deps.broker, () => deps.now().getTime(), (symbol, qty, where) => this.shortWatch.seen(symbol, qty, where));
    this.protectFirst = new ProtectFirst({ now: () => deps.now().getTime(), heldSince: (symbol, sinceMs) => this.view.heldSince(symbol, sinceMs), stuck: this.syncMemory.stuck, freshStops: this.syncMemory.freshStops, timedOutStops: this.syncMemory.timedOutStops, log: (e, data) => deps.log?.("info", e, data) });
    this.syncMemory.protectFirst = this.protectFirst;
    this.budget.p2GivesWay = () => this.protectFirst.p2GivesWay();
    this.sellGate = new SellGate({ broker: deps.broker, say: (c, t, o) => this.say(c, t, o), log: (e, data) => deps.log?.("info", e, data), nowMs: () => deps.now().getTime(), onRaiseWait: (w) => {
      const r = this.trail.raiseOf(w.raiseSymbol);
      // The raise's outcome is known a moment after its replace answers, so the row is written just after.
      return (x) => void setImmediate(() => this.trail.noteWait({ reason: w.reason, where: "sell gate", raiseSymbol: w.raiseSymbol, saleSymbol: w.saleSymbol, startedAtMs: w.startedAtMs, waitedMs: x.waitedMs, totalMs: x.totalMs, outcome: r?.outcome() ?? null }));
    } });
    // The trailing stop (Michael's approvals of 2026-11-30, trail.ts): off until that day's record says otherwise.
    this.trail = new Trail({
      now: () => deps.now().getTime(),
      gate: () => this.sellGate,
      remaining: () => deps.governor.budget(),
      live: () => this.orderStreamLive(),
      day: () => (this.lastDay?.tradeDate === etDate(deps.now()) ? this.lastDay : null),
      blocked: (symbol, entryId) => this.trailBlocked(symbol, entryId),
      stopFlagOn: async () => (await deps.store.getControl<StopFlag>(CONTROL_STOP))?.on === true,
      lookup: (id) => deps.broker.getOrderById(id),
      loadState: async (date) => (await deps.store.getControl<{ entries?: Record<string, never> }>(trailStateKey(date)))?.entries ?? null,
      saveState: (date, entries) => deps.store.setControl(trailStateKey(date), { entries }),
      replay: (u) => void outsideScope(() => this.orderHandler?.apply(u).catch((err) => deps.log?.("error", "order_stream_update_failed", { error: (err as Error).message.slice(0, 200) }))),
      after: (ms, fn) => {
        const h = (deps.setTimer ?? setTimeout)(fn, ms) as { unref?: () => void };
        h?.unref?.();
      },
      say: (text, mention) => void this.say("alerts", text, mention ? { mentionOwner: true } : undefined).catch(() => undefined),
      toldAgain: (id, x, event) => this.hiddenStopEnded(id, x, event),
      log: (e, data) => deps.log?.("info", e, data),
    });
    this.syncMemory.trail = this.trail;
    this.moveWatch = new MoveWatch(() => deps.now().getTime());
    // Michael's approval of 2026-11-24 (evening), item 2: the live cancel confirmations by exact order id (never sends anything).
    this.cancelSeen = new CancelSeen({ now: () => deps.now().getTime(), live: () => this.orderStreamLive(), sleep: deps.sleep ?? ((t: number) => new Promise<void>((r) => setTimeout(r, t))) });
    // The close-out fix (Michael's approval of 2026-12-03, night, item 4): the live updates' reports of ended orders, by exact id, on the same
    // clock as the sell gate and the sales (never sends anything).
    this.endedReports = new EndedReports(() => deps.now().getTime());
    const latestQuotes = deps.latestQuotes;
    this.liquidator = new Liquidator({ broker: deps.broker, gate: this.sellGate, now: deps.now, sleep: deps.sleep, log: (e, data) => deps.log?.("info", e, data), waitEvent: (symbols, ms) => this.waitEvent(symbols, ms),
      // Item 2 of 2026-11-24 (evening): one position's own sale ends its half-second pause once every order it cancelled is reported cancelled.
      waitCancelled: (ids, ms) => this.cancelSeen.wait(ids, ms),
      // The close-out fix: read only by a sale of the whole account.
      ended: this.endedReports,
      // The short-position check, fix 1: the sale's own positions reads (no extra read).
      onShort: (symbol, qty, where) => this.shortWatch.seen(symbol, qty, where),
      // The moved take-profit (Michael's decision of 2026-11-18): each replace only with room above the urgent floor for the `n` requests the
      // move phase asks for (1 plus its own replaces sent and not yet answered, since option A, group 1 round 1 B1).
      ...(latestQuotes ? { moves: { quotes: (symbols: string[]) => latestQuotes(symbols), stopsFor: (legs: Array<{ legId: string; groupId: string; symbol: string }>) => this.stopsForMoves(legs), watch: this.moveWatch, room: (n: number) => this.budget.urgentRoom(n), live: () => this.orderStreamLive(), isRaisedStop: (o: Order) => this.trail.isRaisedStop(o) } } : {}),
      // The trailing stop: a sale waits for a raise in flight (at most 1 s, stored).
      raise: { inFlight: (symbols) => this.trail.inFlight(symbols), unsettledIds: (symbols) => this.trail.unsettledIds(symbols), pendingRaises: (symbols) => this.trail.pendingRaises(symbols), noteWait: (row) => this.trail.noteWait(row) },
      ownSalesMayRun: () => {
      const s = this.sessionForSync;
      return !s || this.protectNow(s.closeAt);
    },
      // Item 3 of the night build: one-entry first tries waiting for room go ahead the moment a sale of the whole account is asked.
      onWholeAccountAsk: () => this.budget.wakeFirstWaiters(),
      // Item 1 of the night build (round 1 follow-up): a cancel's result is looked up only with room above the urgent floor.
      lookupRoom: () => this.budget.urgentRoom(1),
      // Change 1 of 2026-12-21: one more sale line starts only while Alpaca's remaining stays at or above the reserve of 80 (urgentRoom's
      // floor is 20, so the 60 between the two is asked for as well), with SALE_LINE_ROUTINE_MARGIN left for the worker's own routine reads.
      lineRoom: (n) => this.budget.urgentRoom(n + P2_FLOOR - P1_FLOOR + SALE_LINE_ROUTINE_MARGIN),
    });
    // The load window's 5 second cancels are part of entering (tagged as entries for the shared request budget's statistics).
    this.entryExpiry = new EntryExpiry({ cancelOrder: (id) => inRequestScope({ tag: "entry" }, () => deps.broker.cancelOrder(id)), wasFilled: (id) => this.orderHandler?.wasFilled(id) ?? false, fillState: (id) => this.orderHandler?.entryFill(id) ?? null, readOrder: (id) => inRequestScope({ tag: "entry", reservation: READ_ONCE }, () => deps.broker.getOrderById(id)), partialPath: { stopFlagOn: async () => (await deps.store.getControl<StopFlag>(CONTROL_STOP))?.on === true, onCancelSent: (x) => this.cappedPartialLook(x.clientOrderId, x.symbol, "a capped entry partly filled at its 5 second limit, its rest cancelled") }, log: (e, data) => deps.log?.("info", e, data), nowMs: () => deps.now().getTime(), ...(deps.setTimer ? { setTimer: deps.setTimer } : {}) });
    this.commands = new CommandProcessor({
      sessions: this.sessions,
      settings: deps.settings,
      store: deps.store,
      broker: deps.broker,
      liquidator: this.liquidator,
      bot: deps.bot,
      now: deps.now,
      extraStatus: async () => this.statusLines(),
      afternoonScreen: (date, route, exits) => this.startAfternoonScreen(date, route, exits),
      cancelAfternoonScreen: (date) => this.cancelAfternoonScreen(date),
      pauseNotSaved: () => this.pauseNotSaved(),
      loadAfternoonEnabled: deps.loadAfternoon === true,
      pauseLists: Boolean(deps.buildWatchSet && deps.openWatch && deps.pauseWatch),
      // Michael's request of 2026-11-18: the day just written with an afternoon window's start becomes the copy the strategy reads.
      dayWritten: (d) => {
        if (d.tradeDate === etDate(this.d.now())) this.lastDay = d;
      },
      log: (e, data) => deps.log?.("info", e, data),
    });
    this.gate = new OrderGate({
      broker: deps.broker,
      store: deps.store,
      view: this.view,
      governor: deps.governor,
      now: deps.now,
      say: (c, t) => this.say(c, t),
      // (An accepted entry is counted by its id, from the gate's answer: onTrade.)
      note: (line, kind) => (kind === "entry" ? undefined : this.digest.add(line, kind)),
      log: (e, data) => deps.log?.("info", e, data),
      entryBlock: () => this.entryBlockReason(),
      protectFirst: this.protectFirst,
      // Capped entries (Michael's answer 2 of 2026-12-03): their own 5 second limit, of any number of shares (entry-expiry.ts).
      onLimitEntrySent: (e) => this.entryExpiry.schedule(e, e.capped ? CAPPED_WAIT_MS : LOAD_ENTRY_WAIT_MS),
      firstEntryMinutesAfterOpen: deps.settings.firstEntryMinutesAfterOpen,
      // Piece 2 and 2b of the screen-after-open proposal: both shipped off (MAX_OPEN_POSITIONS "off", LIST_CHECK "off").
      maxOpenPositions: deps.settings.maxOpenPositions ?? null,
      listCheck: deps.settings.listCheck === true,
      firstEntriesGapSeconds: deps.settings.firstEntriesGapSeconds ?? null,
    });
  }

  // The moved take-profit (Michael's decision of 2026-11-18): the live updates about the running sale's moves (never sends anything).
  readonly moveWatch: MoveWatch;
  // The trailing stop (2026-11-30).
  readonly trail: Trail;

  // The trailing stop (Michael's answer 2 of 2026-12-01, about 2:25 PM CT): "a loss told by a live update after a restart is acted on even when the list
  // hides it and lookups go unanswered". An entry the trail does not track, whose raised stop the list hides, and a live report that this stop ended
  // (which order counts: Trail.hiddenStopEnded). Not while a close-out or another sale owns the selling, nor from this entry's own running action (its
  // cancels are our own), unless that action still waits for its stop's lookup (it has cancelled nothing yet). The next look then acts as for any loss
  // told; nothing is sent or woken here.
  private hiddenStopEnded(clientOrderId: string, x: Order, event: string): void {
    // (Trailing not used that day: nothing, as v45, which had no such report; group 1, round 14.)
    if (!this.trail.used()) return;
    const s = this.sessionForSync;
    const copy = this.syncMemory.lastSeen.get(clientOrderId);
    this.hiddenStopEndSeen(clientOrderId, copy, x, event);
    if (!s || !copy || !this.protectNow(s.closeAt) || this.syncMemory.liveLossTold.has(clientOrderId)) return; // (told already: nothing new)
    if (this.loop.busy(clientOrderId) && !this.syncMemory.stopLookups.has(clientOrderId) && !this.syncMemory.entryLookups.has(clientOrderId)) return;
    if (!this.trail.hiddenStopEnded(clientOrderId, copy, x, event)) return;
    this.d.log?.("info", "hidden_stop_ended", { symbol: x.symbol, clientOrderId, orderId: x.id, event });
    this.syncMemory.tellLoss(clientOrderId);
    this.trail.waitEnded(clientOrderId, "a live update told that its stop was cancelled");
  }

  // The record only (group 2, round 9): the end of a raised stop, or of a stop of an entry whose copy hides its raised stop, with Alpaca's own time of it and whether this
  // stack's own sale was running then. A review tells a KEPT stop (ended after this stack's own cancels: its sale's `cancelsSentAt`) from a lost one.
  // Once an order; at most 2,000 kept.
  private readonly endsSeen = new Set<string>();
  private hiddenStopEndSeen(clientOrderId: string, copy: Order | undefined, x: Order, event: string): void {
    if (!copy || this.endsSeen.has(x.id) || x.side !== "sell" || !(x.type === "stop" || x.stopPrice !== null) || !(this.trail.isRaisedStop(x) || stopInForce(copy.legs)?.status === "replaced")) return;
    if (event !== "canceled" && event !== "expired" && event !== "rejected") return;
    this.endsSeen.add(x.id);
    if (this.endsSeen.size > 2_000) this.endsSeen.delete(this.endsSeen.values().next().value!);
    const s = this.sessionForSync;
    const ownSale = !s || !this.protectNow(s.closeAt) || this.loop.busy(clientOrderId);
    this.d.log?.("info", "hidden_stop_end_seen", { symbol: x.symbol, clientOrderId, orderId: x.id, event, alpacaAt: x.canceledAt ?? x.updatedAt ?? null, ownSaleRunning: ownSale });
  }

  // The trailing stop: why no raise may go out now for this position, or null (no request, no wait). Never from CLOSEOUT_QUIET_MS before a
  // close-out is due until it has finished, nor while any sale runs or waits (a close-out, `flatten`, the loss stop, a carried sale, one entry's
  // own), nor while this entry's own protection work runs or waits. (The stop flag is asked apart, trail.ts.)
  private trailBlocked(symbol: string, entryId: string): string | null {
    const s = this.sessionForSync;
    const now = this.d.now();
    const day = this.lastDay;
    if (!s || !day || day.tradeDate !== etDate(now) || !day.phases.armed || !day.openAt || !day.closeAt || now < day.openAt) return "not in the session";
    const quiet = (due: Date | null | undefined, finished: boolean): boolean => !!due && !finished && now.getTime() >= due.getTime() - CLOSEOUT_QUIET_MS;
    const mt = this.d.middayCycle === false ? null : middayTimes(day);
    if (quiet(this.closeoutAt(day.closeAt), false) || quiet(mt?.pauseAt, Boolean(day.phases[MIDDAY_PHASE])) || quiet(afternoonLoadWindow(day)?.end, Boolean(day.phases[AFTERNOON_FLAT_PHASE]))) return "a close-out is near or running";
    // Round 2 of 2026-12-06 (G1-2): the second mid-day close-out the same way, from CLOSEOUT_QUIET_MS before the second pause until it has
    // finished flat, with midday2Due's conditions for "finished" (it was recorded or held in memory as not running, or an afternoon load
    // window was started, so it never runs).
    const at2 = this.d.middayCycle === false ? null : secondPauseAt(day);
    const done2 = Boolean(day.phases[MIDDAY2_PHASE] || day.phases[MIDDAY2_SKIPPED_PHASE]) || this.midday2SkippedDate === day.tradeDate || afternoonLoadStart(day) !== null;
    if (quiet(at2, done2)) return "a close-out is near or running";
    if (this.closingOut || this.middayOwnsSelling || this.inflight.has("closeout") || this.inflight.has("carried") || this.inflight.has("midday")) return "a close-out is near or running";
    if (this.notFlat) return "positions carried over";
    if (this.liquidator.isLiquidating()) return "a sale is running or waiting";
    const m = this.syncMemory;
    if (this.loop.busy(entryId) || m.stuck.has(entryId) || m.freshStops.has(entryId) || m.bareSeen.has(entryId) || m.liveStopCancelled.has(entryId) || this.stopCancelPending.has(entryId) || this.lostExitsPending.has(entryId) || this.loop.pendingWakes().has(entryId) || [...m.timedOutStops.values()].includes(entryId)) return "protection work on this position";
    // Group 1, round 2: nor while ANY entry's protection work runs or waits (an action of the protection loop, a wake or a wait for room of it, a
    // stuck sale, an unclear fresh stop, a lost exit or a cancelled stop not dealt with yet): its sale must not find another position's raise in its way.
    if (this.loop.actionsRunning() > 0 || this.loop.pendingWakes().size > 0 || this.loop.waitingForRoom() > 0 || m.stuck.size > 0 || this.stopCancelPending.size > 0 || this.lostExitsPending.size > 0 || [...m.freshStops.values()].some((f) => f.status === "unclear")) return "protection work on another position";
    void symbol;
    return null;
  }
// ---------------- piece 3: the after-open list ----------------

  private readonly holdRetry = new RetryBackoff(5_000, 60_000);
  private holdWriteAlerted: string | null = null;
  private watchSetCache: { date: string; symbols: string[]; names: Record<string, string> } | null = null;
  // The list step's state for the day (round 1 fixes, group 1 B2 and group 2 B2): its tries (at most 3 in all, whatever fails), the next try's
  // time, the list once built (never built again: a later try only finishes the steps that failed), and whether it has ended. Held in memory,
  // so a failed write of the outcome never starts the step again in this process.
  private listTry: { date: string; tries: number; nextAt: number; ended: boolean; built?: { list: string[]; post: string; td?: TurnDownState }; marked?: boolean; written?: boolean; switchedMs?: number; cleared?: boolean } | null = null;
  // The 8:15 watch set's tries in list mode (round 1, group 1 B4 and group 2 B1; section 3.1): at once, then 30 s and 60 s later, then none.
  private watchSetTry: { date: string; tries: number; nextAt: number; ended: boolean } | null = null;
  // Group 1 round 2, B1: the day the list step's list write returned, set with no wait after it. A pass that read the day before the write
  // landed never starts the provisional names once this is set (it looks again after its own reads, right before the start).
  private listWrittenDate: string | null = null;
  // Group 2 round 2, note 3: the last hold clear's database error, for the list step's alert.
  private holdClearError = "";

  // True on a normal day with LIVE_LIST_TIME on and both parts given. False on a load day and with the setting "off" (as shipped).
  private listMode(day: DayRecord): boolean {
    return typeof this.d.settings.liveListTime === "number" && Boolean(this.d.buildWatchSet && this.d.openWatch) && !isLoadDay(day);
  }

  private listClock(day: DayRecord): string {
    return day.openAt ? centralClock(addMinutes(day.openAt, this.d.settings.liveListTime ?? 0)) : "the list time";
  }

  // The 8:15 step in list mode: at most 3 tries (section 3.1), one alert after the last, then no watch set today: the list step's outcome is
  // stored as failed (so it never runs) and the hold stays until a later list (the pause re-screen). Never under the 8:15 screen's own retry.
  private watchSetStep(day: DayRecord, date: string): void {
    if (day.phases[LIST_TIME_PHASE]) return;
    if (this.watchSetTry?.date !== date) this.watchSetTry = { date, tries: 0, nextAt: 0, ended: false };
    const st = this.watchSetTry;
    if (st.ended || this.d.now().getTime() < st.nextAt || this.inflight.has("watchset")) return;
    st.tries++;
    this.background("watchset", async () => {
      try {
        await this.watchSetPhase(date, day);
        st.ended = true;
      } catch (err) {
        const why = (err as Error).message.slice(0, 120).replace(/\.$/, "");
        if (st.tries < 1 + WATCH_SET_WAITS_MS.length) {
          st.nextAt = this.d.now().getTime() + WATCH_SET_WAITS_MS[st.tries - 1]!;
          this.d.log?.("warn", "watch_set_retry", { date, tries: st.tries, error: why });
          return;
        }
        st.ended = true;
        this.d.log?.("error", "watch_set_failed", { date, tries: st.tries, error: why });
        await this.endListStep(date, "failed", `${NO_WATCH_SET_PREFIX}${why}`).catch((e: Error) => this.d.log?.("error", "list_time_phase_write_failed", { date, error: String(e?.message ?? e).slice(0, 160) }));
        await this.say("alerts", `**No watch set today:** the 8:15 read failed ${st.tries} times (${why}). There will be no live list at ${this.listClock(day)}, so no entries until the first pause's re-screen writes a list. The stop flag is not touched.\n${PAPER_ONLY}`, { mentionOwner: true }).catch(() => undefined);
      }
    });
  }

  // One try of the 8:15 step: the watch set (section 3.1), stored with the names, then one line to `trading`. An empty set ends the list step
  // at once ("none"), so no second message comes at the list time.
  private async watchSetPhase(date: string, day: DayRecord): Promise<void> {
    const startedMs = this.d.now().getTime();
    const { opts, ceiling } = await this.screenOptions(date, false);
    const r = await this.d.buildWatchSet!(opts?.priceCeilingUsd !== undefined ? { priceCeilingUsd: opts.priceCeilingUsd } : {});
    await this.d.store.setControl(WATCH_SET_CONTROL(date), { symbols: r.symbols, names: r.names });
    this.watchSetCache = { date, symbols: r.symbols, names: r.names };
    await setPhase(this.d.store, date, "screen", this.d.now().toISOString(), { watchSet: String(r.symbols.length) });
    this.d.log?.("info", "watch_set_done", { date, size: r.symbols.length, passFloor: r.passFloor, ceilingUsd: ceiling.ceilingUsd, durationMs: this.d.now().getTime() - startedMs });
    const at = this.listClock(day);
    const band = ceiling.ceilingUsd !== null ? "under the price ceiling" : "under 500 dollars, as no price ceiling is decided yet";
    const line = r.symbols.length > 0
      ? `**Today's watch set: ${r.symbols.length} names**\n- Heavily traded, ${band}\n- The live list is built from them at ${at}; no entries until then\n- Streaming the top ${Math.min(PROVISIONAL_STREAM_SIZE, r.symbols.length)} from 5 minutes before the open`
      : `**Today's watch set is empty** (no name passed the 8:15 filter)\nThere will be no live list at ${at} and no entries until the first pause's re-screen.`;
    await this.say("trading", `${line}\n${PAPER_ONLY}`);
    if (r.symbols.length === 0) await this.endListStep(date, "none", EMPTY_WATCH_SET_DETAIL);
  }

  private async watchSetFor(date: string): Promise<{ symbols: string[]; names: Record<string, string> } | null> {
    if (this.watchSetCache?.date === date) return this.watchSetCache;
    const v = await this.d.store.getControl<{ symbols?: unknown; names?: unknown }>(WATCH_SET_CONTROL(date)).catch(() => null);
    if (!v || !Array.isArray(v.symbols)) return null;
    const symbols = v.symbols.filter((s): s is string => typeof s === "string");
    const names = v.names && typeof v.names === "object" ? (v.names as Record<string, string>) : {};
    this.watchSetCache = { date, symbols, names };
    return this.watchSetCache;
  }

  // Each pass with the after-open list on: the open watch's rounds, and the list step once the list time has come. Never once a list is
  // written (the pause re-screen's, for one), once the first pause has begun, or once the step has ended; its first try must start within
  // LIST_STEP_LATEST_MS of the list time (a late watch set, a restart after it), or the step ends as failed (round 1, both groups).
  private async listTimePass(day: DayRecord, now: Date): Promise<void> {
    if (this.listTry?.date === day.tradeDate && this.listTry.ended) return;
    // A step that has written its list finishes its own tries (clearing the hold, recording the outcome) whatever the day shows now.
    if (this.listTry?.date === day.tradeDate && this.listTry.written) {
      if (now.getTime() >= this.listTry.nextAt && !this.inflight.has("listtime")) this.background("listtime", () => this.listTimePhase(day.tradeDate));
      return;
    }
    if (!day.openAt || !day.closeAt || !day.phases.screen || day.phases[LIST_TIME_PHASE] || day.phases[LIST_WRITTEN_PHASE]) return;
    const mt = this.d.middayCycle === false ? null : middayTimes(day);
    if (mt && now >= mt.pauseAt) {
      // Group 2 round 2, note 1: a list time at or after the first pause (LIVE_LIST_TIME 45 against MIDDAY_PAUSE_1 9:00): the step never ran,
      // so it ends as failed, once, with one alert (the hold stays until the pause re-screen writes a list).
      if (day.phases[LIST_HOLD_PHASE] && !(this.listTry?.date === day.tradeDate) && !this.inflight.has("listtime")) {
        const st = (this.listTry = { date: day.tradeDate, tries: 0, nextAt: 0, ended: true });
        const listAt = new Date(day.openAt.getTime() + this.d.settings.liveListTime! * 60_000);
        this.background("listtime", () => this.failListStep(day.tradeDate, `the first pause (${centralClock(mt.pauseAt)}) began before the list time (${centralClock(listAt)})`, st));
      }
      return;
    }
    // Fix (c) (Michael's answers 2 and 5 of 2026-12-13, evening): a list this step marked as written (LIST_TIME_MARK_PHASE, written right
    // before the list) is finished, never built again: after a restart, a new process takes the marked list and does only what is left
    // (write it if needed, switch it in, clear the hold, record the outcome, post it). No price read and no list time limit apply to it.
    const marked = listMarked(day, LIST_TIME_MARK_PHASE);
    if (marked && day.phases[LIST_HOLD_PHASE]) {
      if (this.listTry?.date !== day.tradeDate || !this.listTry.built) {
        this.listTry = { date: day.tradeDate, tries: 0, nextAt: 0, ended: false, marked: true, built: { list: marked, post: "" } };
        this.d.log?.("warn", "list_time_resumed", { date: day.tradeDate, listed: marked.length });
      }
      const st = this.listTry;
      if (now.getTime() >= st.nextAt && !this.inflight.has("listtime")) this.background("listtime", () => this.listTimePhase(day.tradeDate));
      return;
    }
    const set = await this.watchSetFor(day.tradeDate);
    if (!set) return;
    const listAt = new Date(day.openAt.getTime() + this.d.settings.liveListTime! * 60_000);
    this.d.openWatch!.begin(day.tradeDate, set.symbols, day.openAt, listAt);
    this.d.openWatch!.onPass();
    if (now < listAt || now >= day.closeAt || !day.phases[LIST_HOLD_PHASE]) return;
    if (this.listTry?.date !== day.tradeDate) this.listTry = { date: day.tradeDate, tries: 0, nextAt: 0, ended: false };
    const st = this.listTry;
    if (now.getTime() < st.nextAt || this.inflight.has("listtime")) return;
    if (st.tries === 0 && now.getTime() > listAt.getTime() + LIST_STEP_LATEST_MS) {
      st.ended = true;
      this.background("listtime", () => this.failListStep(day.tradeDate, `the list time (${this.listClock(day)}) had passed before the list step could start`, st));
      return;
    }
    if (st.tries === 0 && this.listReads(true).state === "pending") return;
    this.background("listtime", () => this.listTimePhase(day.tradeDate));
  }

  // The list step's price reads. P1 at the after-open list (Michael, 2026-12-22, evening): on the first try, a last read that failed or never
  // started is left out when the good read before it started at most 20 s before the list time. A retry reads afresh and needs that read, as before.
  private listReads(firstTry: boolean): ReturnType<OpenWatch["result"]> {
    return this.d.openWatch!.result(firstTry ? { lastGoodWithinMs: PAUSE_LAST_GOOD_WITHIN_MS, orNeverStarted: true } : {});
  }

  // The list step (section 4.1 steps 2 and 3, section 4.3). At most 3 tries in all (the second 30 s and the third 60 s after the one before),
  // whatever fails: building (a fresh price read on a retry), writing, clearing the hold or recording the outcome. The list is built once; a
  // later try finishes only what failed. No qualifying name: the hold stays, the stream ends, one line to `trading`. No usable data (the reads
  // stopped, fewer than 80% of the hold time's reads good, or the last try): the hold stays, the stream ends, one alert. A list: written to the day record first
  // (the hold is on, so nothing trades meanwhile), then the strategy and a live stream switched to it with no wait, then every entry queued
  // before the switch finishes its run in the gate, then at least 6 s more, then the hold is cleared (round 1: group 1 B1, B3; group 2 B2).
  private async listTimePhase(date: string): Promise<void> {
    const st = this.listTry!;
    st.tries++;
    try {
      if (!st.built) {
        if (st.tries > 1) await this.d.openWatch!.freshRound();
        const res = this.listReads(st.tries === 1);
        const day = await this.d.store.getDay(date);
        if (!day || !day.openAt) throw new Error("no day record for today");
        if (res.state !== "ready") {
          const why = res.state === "failed" ? res.why : "the price reads were still running";
          // Group 2 round 1, B4: no retry can change a stopped watch (or no watch set): it ends at once, with the true count.
          if (res.state === "failed" && res.final) return await this.failListStep(date, why, st);
          return await this.retryListStep(date, st, why);
        }
        const set = (await this.watchSetFor(date))?.symbols ?? [];
        const okRounds = res.rounds.filter((r) => r.ok);
        const cut = res.lastFailed ?? null;
        const endMs = okRounds[okRounds.length - 1]!.at;
        const preset = PRESETS.find((p) => p.name === this.d.settings.trendPreset) ?? PRESETS[0]!;
        const ceiling = priceCeilingFor(day);
        // The capped-entry cushion as a fraction (0.002 for "on 0.20"; piece 1's round 1 finding 1).
        const cushion = shadowCushion(day, this.d.now());
        // Without the last read, the list time is the last good read's own slot on the reads' grid (as at the pauses).
        const openMs = day.openAt.getTime();
        const listAtMs = cut ? openMs + Math.floor((endMs - openMs) / WATCH_POLL_MS) * WATCH_POLL_MS : openMs + this.d.settings.liveListTime! * 60_000;
        const built = wouldBeList(set, res.rounds, { kind: "open", openAtMs: day.openAt.getTime(), windowStartMs: day.openAt.getTime(), endMs, listAtMs, tradeDate: date, preset, ceilingUsd: ceiling.ceilingUsd, cushionFraction: cushion, size: Math.min(this.d.settings.liveListSize, PROVISIONAL_STREAM_SIZE), pollMs: WATCH_POLL_MS });
        const list = built.list.map((x) => x.symbol);
        this.d.log?.("info", "list_time_built", { date, preset: preset.name, qualified: built.qualified, listed: list.length, skips: built.skips, holdGap: Boolean(built.holdGap), holdSlots: built.holdSlots ?? null, holdSlotsGood: built.holdSlotsGood ?? null, holdSlotsNeeded: built.holdSlotsNeeded ?? null, ceilingUsd: ceiling.ceilingUsd, cushionFraction: cushion, rounds: res.rounds.length + (cut && !cut.neverStarted ? 1 : 0), roundsOk: okRounds.length, failedRounds: this.d.openWatch!.causes(), windowEnd: new Date(endMs).toISOString(), lastReadFailed: cut ? { at: new Date(cut.at).toISOString(), cause: cut.cause, ...(cut.neverStarted ? { neverStarted: true } : {}) } : null, list: built.list.map((x) => `${x.symbol} ${x.chgPct}%`) });
        const hm = built.holdMinutes ?? 0;
        // Michael's decision 2 of 2026-12-14: a missing read in the hold time is not a failure. Only when fewer than 80% of its reads were good
        // (no name could pass the hold) does the step end at once with the cause; a retry cannot fill the missing reads.
        if (built.holdThin) return await this.failListStep(date, `only ${built.holdSlotsGood ?? 0} of ${built.holdSlots ?? 0} price reads due in the last ${hm} minutes were good (${built.holdSlotsNeeded ?? 0} needed), so the ${hm}-minute hold could not be checked`, st);
        const rule = `up more than ${preset.upPct}% from the open${hm > 0 ? `, held ${hm} minutes` : ""}`;
        const skips = listSkipsLine(built.skips);
        const skipLine = cut ? `${lastReadFailedLine(cut)}${skips ? `\n${skips}` : ""}` : skips;
        if (list.length === 0) {
          await this.endListStep(date, "none", "0");
          await this.say("trading", `**No names qualify for the live list at ${this.listClock(day)}** (${rule})\nNo entries until the first pause's re-screen.${skipLine ? `\n${skipLine}` : ""}\n${PAPER_ONLY}`);
          return;
        }
        const post = listPost({ title: `Session 1 list (${this.listClock(day)})`, rows: built.list, foot: [listSkipsShort(built.skips)], notes: cut ? [lastReadFailedLine(cut)] : [] });
        // Piece 4: the list's reference prices (each name's opening price, from the round the list was built from), kept with the list.
        const lastRound = okRounds[okRounds.length - 1]!;
        const refs: Record<string, number> = {};
        for (const s of list) {
          const o = lastRound.reads.get(s)?.dayO;
          if (typeof o === "number" && o > 0) refs[s] = o;
        }
        const td: TurnDownState = { by: "list_time", list, refs, turned: {}, pct: preset.downPct, writtenAt: this.d.now().toISOString() };
        st.built = { list, post, td };
      }
      const b = st.built;
      if (!b.post) {
        // A marked list taken over after a restart (fix (c)): its post names the list without the figures the first process built it from.
        const day = this.lastDay?.tradeDate === date ? this.lastDay : await this.d.store.getDay(date);
        b.post = listPost({ title: `Session 1 list (${day ? this.listClock(day) : "the list time"})`, rows: b.list.map((symbol) => ({ symbol })), notes: ["Finished after a restart."] });
      }
      if (!st.marked) {
        // Fix (c): the mark first, holding the list, so a later try or a new process finishes this list and never builds another.
        const m = await setPhase(this.d.store, date, LIST_TIME_MARK_PHASE, listMarkValue(this.d.now(), b.list));
        if (this.lastDay?.tradeDate === date) this.lastDay = m;
        st.marked = true;
      }
      if (!st.written) {
        const names = (await this.watchSetFor(date))?.names ?? {};
        // Michael's answer 3 of 2026-12-13 (evening): "fix (c) plus keeping the turned names". A marked list taken over after a restart has no
        // state of its own: it takes the stored state written for this very list, with every name turned so far. None stored (no turn was
        // saved for it: the crash came before the state's write, or that write failed; a name that turned in memory but whose write never landed
        // can trade again, the standing reading of 2026-12-13): turn-down is off for this list, logged. A failed read throws, so the step tries again
        // (at most 3 tries) and otherwise ends with the hold on (fails closed), never trading a name it may have turned.
        if (!b.td) b.td = (await this.storedTurnDownFor(date, b.list)) ?? undefined;
        if (b.td) {
          this.turnDownState = { date, state: b.td };
          await this.writeTurnDown(date, b.td);
        } else {
          this.turnDownState = { date, state: null };
          this.d.log?.("warn", "turn_down_state_missing", { date, resumed: true });
        }
        const updated = await this.d.store.updateDay(date, { liveList: b.list });
        this.listWrittenDate = date;
        this.lastDay = updated;
        await this.d.store.setControl(`live_names:${date}`, Object.fromEntries(b.list.filter((s) => names[s]).map((s) => [s, names[s]!]))).catch(() => undefined);
        // The switch, with no wait from here: from now no signal comes from a name that is not on the list. Only a live stream is switched; with
        // none, the pass's own guarded start (alive, the loss stop ready, the start-up check) takes the written list (group 1 round 1, B3).
        if (this.stream && this.streamDate === date) {
          const previous = this.strategy;
          this.strategy = this.makeStrategy(updated, b.list);
          if (previous) this.strategy.carryPricesFrom(previous);
          if (this.stream.setSymbols) this.stream.setSymbols(b.list);
          else {
            const s = this.strategy;
            this.endStream();
            this.startStream(updated, b.list);
            if (s && this.strategy) this.strategy.carryPricesFrom(s);
          }
        }
        st.written = true;
        // Group 1 round 1, B1: every entry queued in the gate before the switch finishes its run (its reads may outlast the 5 s queue limit),
        // and only then does the settle wait start.
        await this.gate.queueDrained();
        st.switchedMs = Date.now();
      }
      if (!st.cleared) {
        const wait = SWITCH_SETTLE_MS - (Date.now() - st.switchedMs!);
        if (wait > 0) await (this.d.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms))))(wait);
        if (!(await this.clearListHold(date, "list_time", b.list.length, true, 0))) throw new Error(`the list pending hold could not be cleared: ${this.holdClearError}`);
        st.cleared = true;
      }
      const done = await setPhase(this.d.store, date, LIST_TIME_PHASE, `${this.d.now().toISOString()}|done|${b.list.length}`);
      this.lastDay = done;
      st.ended = true;
      await this.say("trading", b.post);
    } catch (err) {
      await this.retryListStep(date, st, (err as Error).message.slice(0, 120).replace(/\.$/, ""));
    }
  }

  // The next try 30 s, then 60 s later; after the third, the step ends (failListStep).
  private async retryListStep(date: string, st: NonNullable<Worker["listTry"]>, why: string): Promise<void> {
    if (st.tries < 1 + LIST_STEP_WAITS_MS.length) {
      st.nextAt = this.d.now().getTime() + LIST_STEP_WAITS_MS[st.tries - 1]!;
      this.d.log?.("warn", "list_time_retry", { date, tries: st.tries, why, stage: st.cleared ? "record" : st.written ? "hold" : st.built ? "write" : "build" });
      return;
    }
    await this.failListStep(date, why, st);
  }

  // The list step ends without finishing. Before the list was written: the outcome "failed" (the stream ends, the hold stays) and one alert.
  // After it was written: the list stays in force (written and switched); the alert says whether the hold could not be cleared (entries stay
  // refused until a later list) or only the outcome could not be recorded.
  private async failListStep(date: string, why: string, st: NonNullable<Worker["listTry"]>): Promise<void> {
    st.ended = true;
    const tries = st.tries === 0 ? "before any try" : `${st.tries} ${st.tries === 1 ? "try" : "tries"}`;
    if (st.written) {
      this.d.log?.("error", "list_time_unfinished", { date, why, tries: st.tries, cleared: Boolean(st.cleared) });
      if (st.cleared) {
        // Group 2 round 2, note 2: the list is in force, so it is posted.
        if (st.built) await this.say("trading", st.built.post).catch(() => undefined);
        await this.say("alerts", `Today's live list is in force (posted in trading), but I could not record the list step's outcome (${why}; ${tries}). Nothing else changes.\n${PAPER_ONLY}`).catch(() => undefined);
      }
      else await this.say("alerts", `**Today's live list is written and streaming, but I could not clear the "list pending" hold** (${why}; ${tries}), so entries stay refused until the first pause's re-screen writes a list. The stop flag is not touched.\n${PAPER_ONLY}`, { mentionOwner: true }).catch(() => undefined);
      return;
    }
    await this.endListStep(date, "failed", why).catch((err: Error) => this.d.log?.("error", "list_time_phase_write_failed", { date, error: String(err?.message ?? err).slice(0, 160) }));
    // Decision 1 of 2026-12-14 (wording only; piece 4 group 1 rounds 5 and 6 note): a list already built (this process built it, or took over
    // the list a process before a restart marked) whose write then failed was built, so the alert says it could not be put in force.
    const head = st.built ? "Today's live list was built but could not be put in force at the list time" : "The live list could not be built at the list time";
    await this.say("alerts", `**${head}** (${why}; ${tries}). No entries until the first pause's re-screen writes a list. The stop flag is not touched.\n${PAPER_ONLY}`, { mentionOwner: true }).catch(() => undefined);
  }

  // No list at the list time: the step is marked ended in memory first (so a failed write never starts it again in this process), the
  // provisional stream ends, the outcome is stored, and the hold stays. A list written later (the pause's re-screen) starts the stream again
  // from the pass (streamDate is cleared).
  private async endListStep(date: string, outcome: "none" | "failed", detail: string): Promise<void> {
    this.listTry = { date, tries: this.listTry?.date === date ? this.listTry.tries : 0, nextAt: 0, ended: true };
    if (this.streamDate === date) {
      this.endStream();
      this.streamDate = null;
    }
    this.d.log?.("info", outcome === "none" ? "list_time_none" : "list_time_failed", { date, detail });
    const w = await setPhase(this.d.store, date, LIST_TIME_PHASE, `${this.d.now().toISOString()}|${outcome}|${detail.slice(0, 120)}`);
    if (this.lastDay?.tradeDate === date) this.lastDay = w;
  }

  // A written list clears the hold (list-hold.ts). Only when it is on; true when it is off or cleared. A failed write is logged and leaves it
  // on (fails closed); it alerts unless the caller handles it (`quiet`, the list step's own tries) or the after-open list is off (round 1 N2).
  private async clearListHold(date: string, by: ListWriter, names: number, quiet = false, session?: HoldSession): Promise<boolean> {
    const off = typeof this.d.settings.liveListTime !== "number";
    try {
      const day = this.lastDay?.tradeDate === date ? this.lastDay : await this.d.store.getDay(date);
      if (!listHoldOn(day)) return true;
      // Piece 5: the writer's own session (round 2, group 1 B2 of round 1: the 8:45 step session 0, a pause list its own pause's session),
      // else (the afternoon load list, the daily-bar re-screen) the current session (the latest written hold). A late clear of an older
      // session's hold never clears a newer one (listHoldOn reads the newest session).
      const w = await setPhase(this.d.store, date, writtenPhase(session ?? holdSession(day) ?? 0), listWrittenValue(this.d.now(), by, names));
      if (this.lastDay?.tradeDate === date) this.lastDay = w;
      this.d.log?.("info", "list_hold_cleared", { date, by, names });
      return true;
    } catch (err) {
      this.holdClearError = (err as Error).message.slice(0, 100);
      this.d.log?.("error", "list_hold_clear_failed", { date, by, error: (err as Error).message.slice(0, 160) });
      if (!quiet && !off) await this.say("alerts", `The live list from ${LIST_WRITER_WORDS[by]} was written, but I could not clear the "list pending" hold (${(err as Error).message.slice(0, 100)}). Entries stay refused until a later list clears it.\n${PAPER_ONLY}`, { mentionOwner: true }).catch(() => undefined);
      return false;
    }
  }

  // The shadow watch (piece 1; logging only): what it needs from this pass. Never throws (a failure is the shadow's, not the pass's).
  private shadowPass(day: DayRecord, now: Date): void {
    try {
      if (!day.openAt || !day.closeAt || !day.isTradingDay) return;
      const mt = this.d.middayCycle === false ? null : middayTimes(day);
      const at2 = this.d.middayCycle === false ? null : secondPauseAt(day);
      const ceiling = priceCeilingFor(day);
      this.d.shadow!.onPass({
        date: day.tradeDate,
        openAt: day.openAt,
        closeAt: day.closeAt,
        loadDay: isLoadDay(day),
        approved: day.status === "approved",
        pauses: [mt?.pauseAt, at2].filter((d): d is Date => d instanceof Date),
        ceilingUsd: ceiling.ceilingUsd,
        cushionFraction: shadowCushion(day, now),
        liveList: day.liveList ?? [],
        // Records only (2026-12-16 night): the pre-filter's start with the after-open list on, and the pause reference record's previous lists.
        screenDone: Boolean(day.phases.screen),
        ...prevListTimes(day.phases, typeof this.d.settings.liveListTime === "number"),
      });
    } catch {
      /* logging only */
    }
  }

  // The shadow watch's "not now" (piece 1): a close-out is near or running, or any sale runs or waits (the moved take-profits read the same
  // snapshot endpoint). The quiet periods are the trailing stop's (CLOSEOUT_QUIET_MS before each close-out until it has finished).
  shadowBusy(): boolean {
    const day = this.lastDay;
    const now = this.d.now();
    if (!day || day.tradeDate !== etDate(now) || !day.openAt || !day.closeAt) return true;
    if (this.closingOut || this.middayOwnsSelling || this.inflight.has("closeout") || this.inflight.has("carried") || this.inflight.has("midday") || this.liquidator.isLiquidating()) return true;
    const quiet = (due: Date | null | undefined, finished: boolean): boolean => !!due && !finished && now.getTime() >= due.getTime() - CLOSEOUT_QUIET_MS;
    const mt = this.d.middayCycle === false ? null : middayTimes(day);
    const at2 = this.d.middayCycle === false ? null : secondPauseAt(day);
    const done2 = Boolean(day.phases[MIDDAY2_PHASE] || day.phases[MIDDAY2_SKIPPED_PHASE]) || this.midday2SkippedDate === day.tradeDate || afternoonLoadStart(day) !== null;
    return quiet(this.closeoutAt(day.closeAt), false) || quiet(mt?.pauseAt, Boolean(day.phases[MIDDAY_PHASE])) || quiet(afternoonLoadWindow(day)?.end, Boolean(day.phases[AFTERNOON_FLAT_PHASE])) || quiet(at2, done2);
  }

  // Item 2 of 2026-11-24 (evening): orders the live updates reported cancelled, by exact id (cancel-seen.ts).
  readonly cancelSeen: CancelSeen;
  // The close-out fix (2026-12-03, night): orders the live updates reported cancelled or filled, by exact id (ended-reports.ts).
  readonly endedReports: EndedReports;

  // The moved take-profit: the stop price of each take-profit leg's bracket, from what the worker already holds (no request). First the order
  // sync's copy of the entry (its stop leg, exactly as Alpaca holds it); else the entry's stored row, its stop rounded down to the cent as it
  // was sent (submitEntry). The stack never moves a stop, so the two agree. A leg whose entry is not known is left out (today's path).
  private async stopsForMoves(legs: Array<{ legId: string; groupId: string; symbol: string }>): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    const byGroup = new Map<string, Order>();
    for (const o of this.syncMemory.lastSeen.values()) if (o.groupId) byGroup.set(o.groupId, o);
    for (const l of legs) {
      // The exit pair (2026-11-21): a remainder's pair (its parent's id is the leg moved): the stop price it was placed with, while it is
      // still whole (not broken, answer 3). A pair whose stop leg was listed already carries its stop price (structuralCandidates), and the move
      // phase uses that even for a pair declined here (group 1, round 1: a lagging list showing a broken pair whole). That is safe: in a
      // close-out the shares are being sold, and a move that does not fill falls back to today's cancel and sell.
      const pair = [...this.syncMemory.freshStops.values()].find((f) => f.takeProfitPrice !== undefined && f.orderId === l.legId && f.symbol === l.symbol);
      if (pair) {
        if (!pair.pairBroken && pair.stopPrice > 0) out.set(l.legId, pair.stopPrice);
        continue;
      }
      const seen = byGroup.get(l.groupId);
      const stopLegs = seen ? flattenLegs(this.trail.view(seen)).filter((x) => x.side === "sell" && (x.type === "stop" || x.type === "stop_limit") && x.stopPrice !== null && x.stopPrice > 0) : [];
      // (Trailing not used that day: v45's choice, the first stop leg; group 1, round 14.)
      const stopLeg = this.trail.used() ? stopInForce(stopLegs) : stopLegs[0];
      // Michael's scope, "both legs open" (group 1, round 1): a stop the sync's copy shows ended (cancelled, filled) leaves the leg unknown.
      if (stopLeg && !OPEN_STATUSES.has(stopLeg.status)) continue;
      // The trailing stop: the raised price (the higher of the two while a raise is not settled), so a move is never priced under the real stop.
      const raised = this.trail.stopPriceFor(seen?.clientOrderId ?? this.trail.entryOfGroup(l.groupId) ?? "");
      if (raised !== null) {
        out.set(l.legId, raised);
        continue;
      }
      if (stopLeg && stopLeg.stopPrice !== null && seen!.symbol === l.symbol) {
        out.set(l.legId, stopLeg.stopPrice);
        continue;
      }
      const cid = seen?.clientOrderId ?? this.orderHandler?.entryClientIdForGroup(l.groupId) ?? null;
      if (!cid) continue;
      const row = await this.d.store.getOrder(cid).catch(() => null);
      // The stored stop of an entry that may have been raised (a restart) may be below the real one: such a leg is left out (today's path).
      if (row && trailUsed(this.lastDay) && (TRAIL_CAPPED.on || isUncappedEntry(this.lastDay, row))) continue;
      if (row && row.symbol === l.symbol && row.stopPrice > 0) out.set(l.legId, Math.floor(row.stopPrice * 100 + 1e-9) / 100);
    }
    return out;
  }

  // Told by main.ts before start(): whether this start is a new release (a deploy) or the same release again (a plain restart). The
  // mid-day cycle resumes on its own only after a deploy. Without it (tests, a failed start note) a start counts as a plain restart.
  setStartInfo(info: { deploy: boolean; release: string }): void {
    this.startInfo = info;
  }

  // True while Alpaca's live order updates are connected and listening.
  private orderStreamLive(): boolean {
    return this.orderStream !== null && this.orderStream.status() === "live";
  }

  // Item 9: waits up to `ms`; ends early (true) when a live order update arrives for one of the symbols. A plain pause while the
  // updates are not connected. Since Michael's decision of 2026-11-06 (early-wake.ts) an update is ignored while Alpaca's request
  // budget is less than EARLY_LOOK_HEADROOM above the reserve: the wait then runs to its timed look.
  private waitEvent(symbols: ReadonlySet<string>, ms: number): Promise<boolean> {
    const sleep = this.d.sleep ?? ((t: number) => new Promise<void>((r) => setTimeout(r, t)));
    if (!this.orderStreamLive()) return sleep(ms).then(() => false);
    return new Promise<boolean>((resolve) => {
      let done = false;
      const w = {
        symbols,
        wake: () => {
          if (done) return;
          if (!earlyLookAllowed(this.d.governor.budget(), this.d.governor.reserve())) return;
          done = true;
          this.waiters.delete(w);
          resolve(true);
        },
      };
      this.waiters.add(w);
      void sleep(ms).then(() => {
        if (done) return;
        done = true;
        this.waiters.delete(w);
        resolve(false);
      });
    });
  }

  private say(channel: Channel, text: string, opts?: { mentionOwner?: boolean }): Promise<boolean> {
    return this.d.bot.post(channel, text, opts);
  }

  // Posts the trade digest (one line per 5 minute period, digest.ts), the batched remainder-sale alert (one a minute) and the
  // gate's counted refusals. Never called from the order path.
  private async flushDigest(force = false): Promise<void> {
    const t = this.d.now().getTime();
    if (force || t - this.lastDigest >= DIGEST_PERIOD_MS) {
      // With seconds (entry 234, 2026-12-22): without them, entries of 9:00:00 to 9:00:48 stood under "8:55 AM CT to 9:00 AM CT".
      const clock = (ms: number) => `${centralTime(new Date(ms))} CT`;
      const from = this.lastDigest > 0 ? clock(this.lastDigest) : null;
      this.lastDigest = t;
      for (const m of this.digest.take(from ? `${from} to ${clock(t)}` : `To ${clock(t)}`)) await this.say("trading", m);
    }
    if (this.remainderSales.length > 0 && (force || t - this.lastRemainderAlert >= REMAINDER_ALERT_EVERY_MS)) {
      this.lastRemainderAlert = t;
      const sales = this.remainderSales;
      this.remainderSales = [];
      await this.say("alerts", remainderAlert(sales));
    }
    if (force || t - this.lastFlush >= FLUSH_EVERY_MS) {
      this.lastFlush = t;
      await this.gate.flush();
    }
  }

  // The regular close-out's time on a day that closes at `closeAt`: the setting's minutes before it (Michael's night build request of
  // 2026-11-16, item 4; default 5, 2:55 PM Central).
  closeoutAt(closeAt: Date): Date {
    return addMinutes(closeAt, -this.d.settings.closeoutMinutesBeforeClose);
  }

  // May the order sync sell a position whose exits are gone? Not while any liquidation runs or waits (close-out, flatten, loss
  // stop, carried, emergency), and not from the close-out time on: the close-out alone flattens the account. Since the redesign of
  // 2026-11-14 (part 2) one position's own cleanup sale (the loop's, or the fast sale) does not stop the others: they wait their turn in the
  // sale lines (`isLiquidatingOthers`; one line per stock since change 1 of 2026-12-21).
  protectNow(closeAt: Date): boolean {
    return !this.closingOut && !this.liquidator.isLiquidatingOthers() && !this.inflight.has("closeout") && !this.inflight.has("carried") && !this.inflight.has("midday") && !this.middayOwnsSelling && this.d.now() < this.closeoutAt(closeAt);
  }

  private riskDeps() {
    return {
      broker: this.d.broker,
      store: this.d.store,
      now: this.d.now,
      say: (c: Channel, t: string, o?: { mentionOwner?: boolean }) => this.say(c, t, o),
      liquidator: this.liquidator,
      lossMemory: this.lossMemory,
      closeoutMinutesBeforeClose: this.d.settings.closeoutMinutesBeforeClose,
      syncMemory: this.syncMemory,
      governor: this.d.governor,
      log: (e: string, data?: Record<string, unknown>) => this.d.log?.("info", e, data),
      // The short-position check, fix 1: the order sync's and the loss stop retry's positions reads (no extra read).
      onShort: (symbol: string, qty: number, where: ShortWhere) => this.shortWatch.seen(symbol, qty, where),
      onBareSale: (sale: { symbol: string; shares: number; takeProfit: number | null; atMs: number; clientOrderId?: string }) => this.stopGap.onSale(sale),
      onFreshStop: (x: { symbol: string; shares: number; cappedPartial?: boolean }) => this.stopGap.onFreshStop(x),
      // Capped entries (log only): the `capped_entry` row saying shares were bought after the cancel (entry-expiry.ts). Never throws.
      onHeldExitsOfCancelled: (x: { clientOrderId: string; filledQty: number; status: string }) => {
        try {
          this.entryExpiry.noteBoughtAfterCancel(x.clientOrderId, x.filledQty, x.status);
        } catch {
          /* logging only */
        }
      },
      // Michael's item d of 2026-12-07 (capped-partial.ts): a capped entry whose 5 second cancel this worker sent. Never throws.
      cappedCancelSent: (id: string) => {
        try {
          return this.entryExpiry.cappedCancelSent(id);
        } catch {
          return false;
        }
      },
      budget: this.budget,
      // Item 3 of the night build: first tries wait for room (at most 3 s) with the worker's own clock.
      ...(this.d.sleep ? { sleep: this.d.sleep } : {}),
      onRemainderSold: (symbol: string, shares: number, hidden?: boolean) => void this.remainderSales.push({ symbol, shares, ...(hidden ? { hidden: true } : {}) }),
      // Michael's answer 5 of 2026-11-30 (messaging only): the sale of a partly filled exit pair's rest is counted in the 5-minute line.
      onPairRestSold: () => this.digest.count("pair_sale"),
      onAccountRead: (account: { equity: number; cash: number }) => this.shadowEstimate(account),
      lateNoticeContext: (symbol: string) => this.lateNoticeContext(symbol),
    };
  }

  // Logging only (Michael's approval of 2026-11-10): what the worker knew when a sale was noticed late. Times are "ms ago" from now.
  private lateNoticeContext(symbol: string): Record<string, unknown> {
    const now = this.d.now().getTime();
    const ago = (t: number) => (t > 0 ? now - t : null);
    const seen = this.stopCancelSeen.get(symbol);
    const next = this.loop.nextLookAt();
    return {
      streamReportedCancel: seen ? { alpacaAgoMs: ago(seen.alpacaAtMs), receivedAgoMs: ago(seen.receivedMs), wokeForAgoMs: ago(seen.wokeFor) } : null,
      streamStatus: this.orderStream ? this.orderStreamLive() : false,
      // The redesign of 2026-11-14, part 2: the protection loop's next look and its pending wakes (replacing the timed sync's figures).
      loop: { nextLookInMs: next === null ? null : next - now, pendingWakes: this.loop.pendingWakes().size, actionsRunning: this.loop.actionsRunning() },
      workerSyncStartedAgoMs: ago(this.lastSync),
      saleRunning: this.liquidator.isLiquidating(),
    };
  }

  // Item 5, SHADOW ONLY: the stack's own estimate of equity beside Alpaca's equity at each loss stop read. Logged per minute; it
  // triggers nothing. Since decision 4 of 2026-11-06 the estimate comes from its own book (shadow-ledger.ts): cash and shares moved by
  // the live fills, set from a quiet read, so cash and shares are from the same moment.
  private shadowEstimate(account: { equity: number; cash: number }): void {
    if (!Number.isFinite(account.equity)) return;
    this.shadowCheckStream();
    const t = this.d.now().getTime();
    const estimate = this.shadowLedger.estimate(this.lastPrices, t);
    if (estimate === null) {
      this.shadowNoEstimate++;
      return;
    }
    const lastFill = this.shadowLedger.lastFillTime();
    const base = this.shadowLedger.baseTime();
    this.shadow.push({ diff: estimate - account.equity, at: t, estimate, equity: account.equity, sinceFillMs: Number.isFinite(lastFill) ? t - lastFill : null, sinceBaseMs: base !== null ? t - base : null });
    if (this.shadow.length > 1_000) this.shadow.shift();
  }

  // The book can only follow the fills while the live updates are connected: when they are not, or have reconnected since the last
  // look (a fill may have been missed), it is dropped until the next quiet read.
  private shadowCheckStream(): void {
    const reconnects = this.orderStream?.reconnects?.() ?? 0;
    if (!this.orderStreamLive() || reconnects !== this.shadowReconnects) {
      this.shadowReconnects = reconnects;
      this.shadowLedger.drop();
    }
  }

  // A view refresh (account and positions asked together) is offered to the book; it is used only if no fill came near it.
  private shadowRebase(startedMs: number, endedMs: number): void {
    try {
      this.shadowCheckStream();
      if (!this.orderStreamLive()) return;
      const account = this.view.cachedAccount();
      const positions = this.view.cachedPositions();
      if (account && positions) this.shadowLedger.offerBase(account.cash, positions, startedMs, endedMs);
    } catch {
      /* shadow logging must never break the view refresh */
    }
  }

  // R1 (Michael's item b of 2026-12-07, night, r1.ts): the close-out's R1 setting, from the worker's copy of today's record (kept current each
  // pass and at once by an `r1 on` / `r1 off`, `dayWritten`), so no read is added before the sale. Unknown (no copy, or another day's) is off.
  // Given by the regular close-out and its retries, the first mid-day close-out and the afternoon window's close-out (with their retries);
  // never by the second mid-day close-out (middayPhase2), the carried-position sale, the emergency close-out, `flatten` or the daily loss stop.
  private r1For(date: string, key: string): { key: string } | undefined {
    const day = this.lastDay;
    return day && day.tradeDate === date && r1On(day) ? { key } : undefined;
  }

  private closeoutDeps() {
    return { broker: this.d.broker, liquidator: this.liquidator, store: this.d.store, now: this.d.now, say: (c: Channel, t: string, o?: { mentionOwner?: boolean }) => this.say(c, t, o), sleep: this.d.sleep, log: (e: string, data?: Record<string, unknown>) => this.d.log?.("info", e, data), waitEvent: (symbols: ReadonlySet<string>, ms: number) => this.waitEvent(symbols, ms), onShort: (symbol: string, qty: number, where: ShortWhere) => this.shortWatch.seen(symbol, qty, where) };
  }

  private statusLines(): string[] {
    return [
      `Live prices: ${this.stream ? this.stream.status() : "not started"}${this.lastTradeAt ? `, last trade seen ${centralClock(this.lastTradeAt)}` : ""}`,
      (() => {
        const g = this.d.governor.stats();
        return `Orders in the last minute: ${this.d.governor.tradesInLastMinute()}; Alpaca requests in the last minute: about ${g.requestsLastMinute} of 200`;
      })(),
      this.lastProblemStatus(),
    ].filter(Boolean);
  }

  // The "Last problem" line of `status` (see lastProblemLine). A cut text is stored in full in the run log the first time it is shown.
  private lastProblemStatus(): string {
    const text = this.lastTickError;
    if (!text) return "";
    const { line, cut } = lastProblemLine(text);
    if (cut && !this.problemsStored.has(text)) {
      if (this.problemsStored.size >= LAST_PROBLEMS_REMEMBERED) this.problemsStored.clear();
      this.problemsStored.add(text);
      this.d.log?.("warn", "last_problem_full", { text });
    }
    return line;
  }

  start(everyMs = 5_000): void {
    void this.tick();
    this.timer = setInterval(() => void this.tick(), everyMs);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    for (const kind of [...this.closeoutTimers.keys()]) this.clearCloseoutTimer(kind);
    this.loop.stop();
    this.stream?.stop();
    this.orderStream?.stop();
  }

  // Runs a long step in the background once; its finish is recorded in the database by the step itself.
  // The redesign of 2026-11-14, part 1: it starts outside any request scope (request-scope.ts), so a timer or a try set up inside one never
  // carries its scope into this new work. Returns whether it started.
  private background(name: string, fn: () => Promise<void>): boolean {
    if (!this.backgroundReady(name)) return false;
    const retry = this.stepRetry.get(name);
    this.inflight.add(name);
    outsideScope(() => fn())
      .then(() => retry?.succeeded())
      .catch((err) => {
        retry?.failed(this.d.now().getTime());
        this.lastTickError = `${name}: ${(err as Error).message.slice(0, 150)}`;
        this.d.log?.("error", "background_failed", { name, error: (err as Error).message.slice(0, 200) });
        // At most one alert per step every 5 minutes (a database outage would otherwise post one every 30 seconds). The summary step,
        // which is retried every pass until midnight Eastern, alerts once per trading day (fix of 2026-11-11: it posted about 95 alerts
        // that evening); every failure is still in the run log.
        const t = this.d.now().getTime();
        const key = name === "summary" ? `${name}:${etDate(this.d.now())}` : name;
        const gap = name === "summary" ? Infinity : 5 * 60_000;
        const last = this.lastBackgroundAlert.get(key);
        if (last === undefined || t - last >= gap) {
          this.lastBackgroundAlert.set(key, t);
          void this.say("alerts", `Step "${name}" failed: ${(err as Error).message.slice(0, 150)}`).catch(() => undefined);
        }
      })
      .finally(() => {
        this.inflight.delete(name);
        // Item 1 of 2026-11-16: a sync owed after a reconnect starts as soon as the sync that was running then has ended.
        if (name === "risk" && this.reconnectSyncOwed) this.syncAfterReconnect();
      });
    return true;
  }

  // Michael's mid-day build of 2026-11-16, item 1: an order sync at once after Alpaca's live updates reconnect, because updates sent while
  // they were down are lost (on 2026-11-16 at 9:54:56 three fills were missed, so the 5 second cancels went to filled entries and Alpaca
  // cancelled their exits; the regular sync found them 14 s later). One sync per reconnect, routine work; it never repeats on its own (a
  // reconnect itself waits 2, 4, 8, 16, then 30 s, order-stream.ts), so it adds no retry loop. Only in the session; never doubled: if a
  // sync is running it is owed and starts when that one ends.
  private onOrderStreamStatus(status: string): void {
    if (status === "reconnecting") {
      this.orderStreamWasDown = true;
      this.trail.streamDropped();
      return;
    }
    if (status === "live" && this.orderStreamWasDown) this.trail.streamBack();
    if (status !== "live" || !this.orderStreamWasDown) return;
    this.orderStreamWasDown = false;
    // Group 2, round 1: logged only when a sync is really owed (in the session).
    const s = this.sessionForSync;
    if (!s || this.d.now() >= s.closeAt) return;
    this.reconnectSyncOwed = true;
    this.d.log?.("info", "order_stream_reconnect_sync", { syncRunning: this.inflight.has("risk") });
    this.syncAfterReconnect();
  }

  private syncAfterReconnect(): void {
    const s = this.sessionForSync;
    if (!s || this.d.now() >= s.closeAt) {
      this.reconnectSyncOwed = false;
      return;
    }
    if (!this.backgroundReady("risk")) return; // owed: starts when the running sync ends (`background`), or at the next regular sync
    this.reconnectSyncOwed = false;
    this.startSync(s.day, s.closeAt);
  }

  // Whether `background(name, ...)` would start now (not running, and not waiting out a failure's backoff).
  private backgroundReady(name: string): boolean {
    if (this.inflight.has(name)) return false;
    const retry = this.stepRetry.get(name);
    return !(retry && !retry.due(this.d.now().getTime()));
  }

  async tick(): Promise<boolean> {
    if (this.startedAtMs === null) this.startedAtMs = this.d.now().getTime();
    // Protect-first: its start, 30 s limit and end are logged on time even when no entry asks.
    this.protectFirst.refresh();
    if (this.ticking) {
      // A pass that is slow or stuck is not reading commands either: the 2 minute rule is checked from here too.
      this.commandsWatch(this.d.now());
      // A slow pass is still running: do not start a second one. The daily loss stop does not wait for it (a Discord rate
      // limit in the digest can hold a pass for minutes): it is started from here, from the day record held in memory, on its
      // usual 5 second schedule. If the pass has run too long, the watchdog acts as well.
      this.lossStopFromMemory(this.d.now());
      this.safetyWorkFromMemory(this.d.now());
      await this.watchdog();
      return true;
    }
    this.ticking = true;
    this.passStartedAt = this.d.now().getTime();
    this.passDegraded = false;
    let ok = true;
    try {
      await this.pass();
      if (this.passDegraded) {
        // The pass ran on the day record held in memory (the database could not be read). It did the safety work, but the
        // heartbeat must still say the worker is unwell, and the broker-only close-out still stands by near the close.
        ok = false;
        this.failedTicks++;
        await this.emergencyCloseoutIfNeeded("The database is unreachable near the close", true).catch(() => undefined);
      } else {
        this.lastTickError = null;
        this.failedTicks = 0;
      }
    } catch (err) {
      ok = false;
      this.failedTicks++;
      this.lastTickError = (err as Error).message.slice(0, 150);
      this.d.log?.("error", "tick_failed", { error: this.lastTickError });
      // The database may be what failed. Selling needs only the broker, so the end of the day does not wait for it.
      await this.emergencyCloseoutIfNeeded("The database is unreachable near the close").catch(() => undefined);
    } finally {
      this.ticking = false;
      this.watchdogAlerted = false;
    }
    this.commandsWatch(this.d.now()); // after the pass's own read of commands, so a read that worked is counted first
    await this.heartbeat(ok);
    return ok;
  }

  // Runs on a tick that finds the previous pass still running. Once that pass is older than PASS_WATCHDOG_MS it is treated as
  // stuck: the heartbeat says "fail" (so Healthchecks alerts now, not after its grace period), Michael is told once, the daily
  // loss stop is run from the day record held in memory, and near the close the broker-only close-out runs. The stuck pass is
  // left alone: starting a second pass beside it could do things twice, and restarting the worker in market hours is not allowed.
  private async watchdog(): Promise<void> {
    const now = this.d.now();
    const stuckMs = now.getTime() - this.passStartedAt;
    if (stuckMs < PASS_WATCHDOG_MS || this.watchdogRunning) return;
    this.watchdogRunning = true;
    try {
      this.lastTickError = `a pass has been running for ${Math.round(stuckMs / 1000)} seconds`;
      if (!this.watchdogAlerted) {
        this.watchdogAlerted = true;
        this.d.log?.("error", "pass_stuck", { seconds: Math.round(stuckMs / 1000) });
        void this.say("alerts", `**Michael: my main loop is stuck** (one pass has run for ${Math.round(stuckMs / 1000)} seconds). Entries are not being placed by it. I keep running the daily loss stop and, near the close, the close-out from the broker alone. Check the Fly logs.`, { mentionOwner: true }).catch(() => undefined);
      }
      if (now.getTime() - this.lastWatchdogPing >= 30_000) {
        this.lastWatchdogPing = now.getTime();
        void this.d.ping("fail").catch(() => false);
      }
      this.retryUnsavedStop();
      this.lossStopFromMemory(now);
      await this.emergencyCloseoutIfNeeded("My main loop is stuck near the close").catch(() => undefined);
    } finally {
      this.watchdogRunning = false;
    }
  }

  // Tries again to save a stop that could not be saved, in the background, one try at a time (review round 5).
  private retryUnsavedStop(): void {
    const store = this.d.store;
    if (this.retryingStop || !store.hasUnsavedStop?.()) return;
    if (!this.unsavedStopRetry.due(this.d.now().getTime())) return;
    this.retryingStop = true;
    void store
      .retryUnsavedStop!()
      .then((saved) => {
        if (store.hasUnsavedStop?.()) this.unsavedStopRetry.failed(this.d.now().getTime());
        else this.unsavedStopRetry.succeeded();
        if (saved) {
          this.d.log?.("info", "unsaved_stop_saved");
          void this.say("alerts", "The stop flag that could not be saved earlier is now saved in the database.").catch(() => undefined);
        }
      })
      .catch((err) => {
        this.unsavedStopRetry.failed(this.d.now().getTime());
        this.d.log?.("warn", "unsaved_stop_retry_failed", { error: (err as Error).message.slice(0, 120) });
      })
      .finally(() => void (this.retryingStop = false));
  }

  // True while the stop flag is on for the daily loss stop. The flag itself decides, so Michael's `resume` ends it and the
  // missing-exit check watches again (round 8 review). Only if the flag cannot be read do its last copy and this process's memory that the
  // loss stop fired today count (lossStopFromCopy), as in enforceDailyLoss. An owner's plain `stop` does not count: positions then keep their
  // exits, and the missing-exit check must keep watching them.
  private async lossStopInForce(date: string): Promise<boolean> {
    let flag: StopFlag | null;
    try {
      flag = await this.withinDbWait(this.d.store.getControl<StopFlag>(CONTROL_STOP));
    } catch {
      return this.lossStopFromCopy(date);
    }
    return isLossStop(flag);
  }
  // Entry 240: the same from the last copy of the flag, which has every `stop` (saved or not), `resume` that was saved and loss stop of this process.
  // With no copy, this process's memory that it fired. Once the database has failed (not only been slow), a loss stop that fired before a restart
  // does not count: its own retry of the sale needs the flag from the database or this process's memory (enforceDailyLoss), so without either
  // the missing-exit check must keep watching.
  private lossStopFromCopy(date: string): boolean {
    const firedHere = this.lossMemory.firedDate === date;
    const seen = this.d.store.lastSeenControl?.<StopFlag>(CONTROL_STOP);
    if (seen === undefined) return firedHere;
    return isLossStop(seen) && (firedHere || !(this.d.store.databaseFailed?.() ?? true));
  }

  // THE DATABASE OUTAGE FIX (Michael's yes of 2026-12-23, entry 240). Waits at most DB_WAIT_MS for a database call. Only the wait ends: the call
  // itself goes on until pg-store's own time limits end it (10 s to connect, 20 s for a query; the server ends a statement at 15 s).
  private withinDbWait<T>(call: Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const set = this.d.setTimer ?? ((fn: () => void, ms: number) => {
        const h = setTimeout(fn, ms);
        h.unref?.();
        return h;
      });
      const h = set(() => reject(new Error(`the database did not answer within ${DB_WAIT_MS / 1000} seconds`)), DB_WAIT_MS);
      const done = () => (this.d.clearTimer ?? ((x: unknown) => clearTimeout(x as ReturnType<typeof setTimeout>)))(h);
      call.then((v) => (done(), resolve(v)), (e) => (done(), reject(e)));
    });
  }

  // A pause read, decided and saved before its close-out sells, waited for at most DB_WAIT_MS. "run": saved, sell. "no": it does not run now.
  // "unsaved": the database failed or did not answer in time; the caller then decides from this process's last copies and sells anyway.
  // `sold`: nothing is left to sell, so the save already running is waited for to its end (pg-store's own limits bound each of its few calls)
  // and its answer is used; if none is running, a new one is made. So a database that is only slow still gets its flat mark.
  // One at a time: while one has not ended, none is started, and no flat mark is written without a "run", so a late save can never land after a
  // `go` (which needs the flat mark). Nothing here retries: the close-out's own tries do (20 s, growing to a minute, until the regular close-out).
  private pausePreparing: { which: PauseWhich; done: Promise<boolean> } | null = null;
  private async preparePause(which: PauseWhich, prepare: () => Promise<boolean>, sold = false): Promise<"run" | "no" | "unsaved"> {
    if (this.pausePreparing && !sold) return "unsaved";
    try {
      if (this.pausePreparing && this.pausePreparing.which !== which) await this.pausePreparing.done.catch(() => false); // another pause's: only its end matters
      let done = this.pausePreparing?.done;
      if (!done) {
        done = prepare().finally(() => void (this.pausePreparing = null));
        this.pausePreparing = { which, done };
      }
      return (await (sold ? done : this.withinDbWait(done))) ? "run" : "no";
    } catch (err) {
      this.d.log?.("error", "pause_not_saved", { pause: which, error: (err as Error).message.slice(0, 160) });
      return "unsaved";
    }
  }

  // This process's last copy of a pause's record (undefined: never read in this process).
  private lastSeenPause(date: string, n: PauseNo): MiddayPause | null | undefined {
    return this.d.store.lastSeenControl?.<MiddayPause>(n === 1 ? middayKey(date) : midday2Key(date));
  }

  // When a pause's close-out first ran in this process, so a pause saved later still says when it began.
  private readonly pauseStarts = new Map<string, string>();
  private pauseStart(key: string): string {
    if (!this.pauseStarts.has(key)) this.pauseStarts.set(key, this.d.now().toISOString());
    return this.pauseStarts.get(key)!;
  }

  // The pause in force in memory only (its close-out ran, or runs, without the database), and what was told about it: once per pause.
  private pauseOnlyInMemory: { date: string; which: PauseWhich } | null = null;
  private readonly soldWithoutDbTold = new Set<string>();
  private pauseNotSaved(): string | null {
    const p = this.pauseOnlyInMemory;
    const now = this.d.now();
    return p && p.date === etDate(now) && this.lastDay?.tradeDate === p.date && this.middayOwnsSellingAt(this.lastDay, now) ? PAUSE_WORDS[p.which] : null;
  }
  // Flat, but the pause or its flat mark is not in the database: entries stay blocked (entryBlockReason) and the next try saves it.
  private async flatWithoutDatabase(date: string, which: PauseWhich, key: string, pauseSaved = false): Promise<void> {
    this.d.log?.("warn", "closeout_flat_without_database", { date, pause: which, pauseSaved });
    if (this.soldWithoutDbTold.has(key)) return;
    this.soldWithoutDbTold.add(key);
    await this.say("alerts", `**Michael: ${pauseSaved ? `the close-out at ${PAUSE_WORDS[which]} is done and the account is flat, but the database did not answer when I recorded it.**` : `the database did not answer at ${PAUSE_WORDS[which]}, so I ran its close-out without it. The account is flat.**`} New entries stay blocked until it is recorded. I keep trying, at most a minute apart, and will say when it is. A \`go\` is refused until then.`, { mentionOwner: true });
  }

  // Runs while a pass is still waiting and the database is failing or hanging (only then): what that pass would have started from the copy
  // in memory. The mid-day and afternoon close-outs' due tries and timers, and the order sync (never the regular close-out). Each has its own guard, so
  // none runs twice, and its own spacing (20 s and more; the sync 10 s).
  private safetyWorkFromMemory(now: Date): void {
    const day = this.lastDay;
    if (!day || day.tradeDate !== etDate(now) || !this.d.store.databaseTrouble?.()) return;
    try {
      this.middayOwnsSelling = this.middayOwnsSellingAt(day, now);
      this.startMiddayCloseouts(day, now, day.tradeDate, "pass");
      this.armCloseoutTimers(day, now, true);
      const s = this.sessionForSync;
      if (s && now < s.closeAt && now.getTime() - this.lastSync >= SYNC_EVERY_MS) this.startSync(s.day, s.closeAt);
      this.withoutStopWatch(day, now);
    } catch (err) {
      this.d.log?.("error", "safety_work_from_memory_failed", { error: (err as Error).message.slice(0, 200) });
    }
  }

  // What runs and who sells now, in whole sentences, for the alerts of a database outage. The missing-exit check stands aside while a close-out
  // or a loss stop in force owns the selling.
  private whatRuns(day: DayRecord, now: Date): string {
    if (!day.isTradingDay || !day.openAt || !day.closeAt || now < day.openAt || now >= day.closeAt) return "The market is closed, so nothing is being sold.";
    if (this.closeoutDoneFlat(day)) return "The day's close-out has finished and the account was flat, so nothing is being sold.";
    const aside = "which sells whatever is still held (the missing-exit check stands aside meanwhile)";
    const approved = day.status === "approved";
    if (now >= this.closeoutAt(day.closeAt)) return `I keep running ${approved ? "the daily loss stop and " : ""}the day's close-out, ${aside}, from the copy in memory.`;
    if (!approved) return "Today is not approved for trading, so there are no entries. The day's close-out runs at its time.";
    if (this.middayOwnsSellingAt(day, now)) return `I keep running the daily loss stop, the mid-day close-out, ${aside}, and the day's close-out from the copy in memory.`;
    if (this.lossStopFromCopy(day.tradeDate)) return "The daily loss stop is in force: it sells whatever is still held, and the missing-exit check stands aside meanwhile. The day's close-out runs at its time.";
    // Here the last copy of the flag shows that a `resume` ended it (entry 241), so enforceDailyLoss only checks the loss again.
    const fired = this.lossMemory.firedDate === day.tradeDate ? " (it fired earlier today and was ended by your `resume`; it sells again only if the loss is at or past the limit)" : "";
    return `I keep running the daily loss stop${fired}, the missing-exit check and the day's close-out from the copy in memory.`;
  }
  private closeoutDoneFlat(day: DayRecord): boolean {
    return Boolean(day.phases.closeout) && day.phases.flat === "yes";
  }

  // Messaging only: during a database outage, a stock seen without a working stop for WITHOUT_STOP_ALERT_AFTER_MS is named in one alert, once
  // per stock per outage. From the order sync's own last look at Alpaca (no request).
  private readonly withoutStopSince = new Map<string, number>();
  private readonly withoutStopTold = new Set<string>();
  private readonly withoutStopToldAt = new Map<string, number>(); // kept across outages: a database that comes and goes names a stock at most every 10 minutes
  private withoutStopWatch(day: DayRecord, now: Date): void {
    if (this.closeoutDoneFlat(day)) return;
    const t = now.getTime();
    const bare = withoutStopAtLastLook(this.syncMemory);
    for (const s of [...this.withoutStopSince.keys()]) if (!bare.includes(s)) this.withoutStopSince.delete(s);
    for (const s of bare) if (!this.withoutStopSince.has(s)) this.withoutStopSince.set(s, t);
    const tell = bare.filter((s) => !this.withoutStopTold.has(s) && t - (this.withoutStopToldAt.get(s) ?? -Infinity) >= 10 * 60_000 && t - this.withoutStopSince.get(s)! >= WITHOUT_STOP_ALERT_AFTER_MS);
    if (tell.length === 0) return;
    for (const s of tell) {
      this.withoutStopTold.add(s);
      this.withoutStopToldAt.set(s, t);
    }
    void this.say("alerts", `**Michael: no working stop for ${tell.slice(0, 30).join(", ")}, and the database is not answering.** That is from my last look at Alpaca. ${this.whatRuns(day, now)} Please check ${tell.length === 1 ? "it" : "them"} in Alpaca.`, { mentionOwner: true }).catch(() => undefined);
  }
  private outageOver(): void {
    this.withoutStopSince.clear();
    this.withoutStopTold.clear();
  }

  // Order records that could not be saved while the day's record can be read (the outage alert covers the other case): at most one alert every 10
  // minutes. The saves themselves are tried again by the caching store, at most 30 s apart.
  private lastOrderSaveAlert = 0;
  private orderSavesWatch(now: Date): void {
    const failing = this.d.store.failingOrderSaves?.() ?? null;
    if (!failing || this.passDegraded || now.getTime() - failing.sinceMs < 30_000 || now.getTime() - this.lastOrderSaveAlert < 10 * 60_000) return;
    this.lastOrderSaveAlert = now.getTime();
    this.d.log?.("error", "order_saves_failing", { count: failing.count, since: new Date(failing.sinceMs).toISOString() });
    void this.say("alerts", `I cannot save ${failing.count} order record${failing.count === 1 ? "" : "s"} to the database (since ${centralClock(new Date(failing.sinceMs))}). I keep them in memory and keep trying. Stops and sales do not wait for these saves.`).catch(() => undefined);
  }

  // Why new entries are blocked right now because Michael's commands are not being read, or null when they are being read.
  // Read by the order gate before every entry (twice: at the start and just before sending).
  entryBlockReason(): string | null {
    const now = this.d.now().getTime();
    if (this.lastCommandReadOk === null) return "my commands have not been read since I started, so no entry yet";
    if (now - this.lastCommandReadOk >= COMMANDS_UNREAD_BLOCK_MS) return "my commands could not be read for 2 minutes, so no new entries";
    // Entry 240: from a mid-day or afternoon close-out's time until it is recorded as finished flat (which is written only once its pause is
    // saved), by the clock and the day's copy in memory, so it needs no database and holds after a restart too.
    const day = this.lastDay;
    if (day && day.tradeDate === etDate(new Date(now)) && this.middayOwnsSellingAt(day, new Date(now))) return MIDDAY_NOT_FINISHED;
    return null;
  }

  private commandsReadOk(): void {
    this.lastCommandReadOk = this.d.now().getTime();
    if (this.commandsAlerted) {
      this.commandsAlerted = false;
      this.d.log?.("warn", "commands_readable_again");
      void this.say("alerts", "I can read your commands again, so new entries are allowed again (within today's limits).").catch(() => undefined);
    }
  }

  // Runs on every tick, also while a pass is slow or stuck: one alert when commands have gone unread for 2 minutes.
  private commandsWatch(now: Date): void {
    const since = this.lastCommandReadOk ?? this.startedAtMs ?? now.getTime();
    if (!this.commandsAlerted && now.getTime() - since >= COMMANDS_UNREAD_BLOCK_MS) {
      this.commandsAlerted = true;
      this.d.log?.("error", "commands_unread_entries_blocked", { seconds: Math.round((now.getTime() - since) / 1000) });
      void this.say("alerts", "**Michael: I have not been able to read your commands for 2 minutes, so I have blocked new entries.** Protective stops at Alpaca, the daily loss stop and the close-out carry on. Entries resume as soon as a read works.", { mentionOwner: true }).catch(() => undefined);
    }
  }

  // While a pass is still running (slow or stuck), the daily loss stop is scheduled from the last copy of today's record held
  // in memory. Only in today's session on an approved day; scheduleLossStop's own timer and the one-at-a-time guard apply.
  private lossStopFromMemory(now: Date): void {
    const day = this.lastDay;
    if (day && day.tradeDate === etDate(now) && day.status === "approved" && day.openAt && day.closeAt && now >= day.openAt && now < day.closeAt) this.scheduleLossStop(day, now);
  }

  // The daily loss stop has its own background task every 5 seconds, so a failed or slow order sync can never keep it from
  // running (round 3 review). One check at a time: while a check is still waiting on Alpaca (each request has a time limit,
  // about 31.5 seconds at worst with retries), later slots are skipped, never queued, so slow checks cannot pile up. Its first run after a start also reads today's equity history (round 5), and until that run has
  // worked the live price stream is not started, so no entry can follow a loss stop that a restart forgot.
  private scheduleLossStop(day: DayRecord, now: Date): void {
    if (this.inflight.has("lossstop")) return; // the previous check is still running: skip this slot, never queue it
    if (now.getTime() - this.lastLossStop < LOSS_STOP_EVERY_MS - LOSS_STOP_SLACK_MS) return;
    this.lastLossStop = now.getTime();
    const risk = this.riskDeps();
    const rederive = this.lossRederivedDate !== day.tradeDate;
    this.background("lossstop", async () => {
      try {
        await enforceDailyLoss(risk, day, { rederive });
        if (rederive) this.lossRederivedDate = day.tradeDate;
      } catch (err) {
        this.lastTickError = `daily loss stop: ${(err as Error).message.slice(0, 120)}`;
        this.d.log?.("error", "loss_stop_check_failed", { error: (err as Error).message.slice(0, 200) });
        if (this.d.now().getTime() - this.lastLossCheckAlert >= 5 * 60_000) {
          this.lastLossCheckAlert = this.d.now().getTime();
          void this.say("alerts", `**Michael: I could not check the daily loss stop** (${(err as Error).message.slice(0, 100)}). I try again in 5 seconds.`, { mentionOwner: true }).catch(() => undefined);
        }
      }
    });
  }

  // "ok" at most every 30 seconds; "fail" after 3 failed passes in a row, or at once while the account is
  // still holding positions after the close-out time.
  private async heartbeat(ok: boolean): Promise<void> {
    const nowMs = this.d.now().getTime();
    if (this.notFlat) {
      this.failPings++;
      // Release A, fix 5: every failure signal is logged, and the first of an episode is kept in the run log.
      this.d.log?.("warn", "heartbeat_fail", { reason: "not flat", count: this.failPings });
      if (this.failPings === 1) void this.d.store.addEvent("warn", "heartbeat_fail", { reason: "not flat" }).catch(() => undefined);
      await this.d.ping("fail").catch(() => false);
      return;
    }
    if (!ok) {
      if (this.failedTicks >= 3) {
        this.failPings++;
        this.d.log?.("warn", "heartbeat_fail", { reason: "failed passes", failedTicks: this.failedTicks, count: this.failPings });
        if (this.failPings === 1) void this.d.store.addEvent("warn", "heartbeat_fail", { reason: "failed passes" }).catch(() => undefined);
        await this.d.ping("fail").catch(() => false);
      }
      return;
    }
    if (this.failPings > 0) {
      this.d.log?.("info", "heartbeat_recovered", { failSignals: this.failPings });
      this.failPings = 0;
    }
    if (nowMs - this.lastOkPing >= 30_000) {
      this.lastOkPing = nowMs;
      await this.d.ping("ok").catch(() => false);
    }
  }

  // Needs no database: reads the market clock from the broker and sells everything near the close.
  //
  // Tried again since Michael's answer 1 of 2026-12-21, night (entry 225), while the last try threw or left positions. What bounds it: at most
  // EMERGENCY_CLOSEOUT_TRIES a day, waits of 20 s, 40 s, then 60 s from the end of one try to the next (a refused reservation is not a try; the
  // next pass asks again, locally), and none starts from the close on (the close the first try read; no clock is
  // read between tries). A try that starts in the last 5 minutes checks the time against the close before each sell (closeCheckFor in closeout.ts).
  //  - `passFinished`: a pass that ran to its end on the day record in memory started the regular close-out's own tries, so there is no
  //    further emergency try then, only the first as before. A pass that threw or is stuck did not.
  //  - A further try is a mid-day close-out's retry: one round without the wait for its own sells (the next try looks again), at most ten
  //    positions in turn, class P1 of the shared request budget, never refused in the last 2 minutes. So it never holds a pass for long.
  //  - It posts no second "closing everything" line and no second NOT FLAT alert; when it gets flat, closeOut says so in `trading`.
  private async emergencyCloseoutIfNeeded(why: string, passFinished = false): Promise<void> {
    const now = this.d.now();
    const date = etDate(now);
    if (this.closingOut || this.inflight.has("closeout")) return;
    const e = this.emergency;
    if (e?.date === date) {
      if (passFinished || e.running || e.tries >= EMERGENCY_CLOSEOUT_TRIES || !(now < e.closeAt) || !(e.threw || this.notFlat)) return;
      if (now.getTime() - Math.max(e.endedAt, this.lastCloseoutAttempt) < retryGapMs(CLOSEOUT_RETRY_MS, e.tries, 60_000)) return;
      const force = now.getTime() >= e.closeAt.getTime() - CLOSEOUT_NEVER_REFUSED_MS;
      const res = this.budget.tryReserve("P1", Math.min(CLOSEOUT_RETRY_MOST, e.lastCost), { fiveSec: false, force, closeOut: true, label: "emergency close-out retry" });
      if (res instanceof Reservation) await this.emergencyTry(e, res);
      return;
    }
    const clock = await this.d.broker.getClock();
    const closeAt = new Date(clock.nextClose);
    const minutesToClose = (closeAt.getTime() - now.getTime()) / 60_000;
    if (!clock.isOpen || minutesToClose > this.d.settings.closeoutMinutesBeforeClose) return;
    if (this.emergency?.date === date) return; // started by the other caller (a pass, the watchdog) during the clock read
    const first = (this.emergency = { date, closeAt, tries: 0, running: true, endedAt: 0, threw: true, remaining: [], lastCost: CLOSEOUT_RETRY_MOST });
    await this.say("alerts", `${why}, so I am closing everything from the broker's clock alone.`).catch(() => false); // a post that fails never stops the sale
    // A first try of safety work (the redesign of 2026-11-14): counted, never refused.
    await this.emergencyTry(first, this.budget.first("emergency close-out"));
  }

  private async emergencyTry(e: NonNullable<Worker["emergency"]>, res: Reservation): Promise<void> {
    const { date } = e;
    const again = e.tries > 0;
    const only = again ? retrySymbols(e.remaining, e.tries - 1) : null;
    e.tries++;
    e.running = true;
    e.threw = true; // until this try has its result
    this.closingOut = true;
    try {
      const result = await withReservation(res, () => closeOut(this.closeoutDeps(), date, { path: "emergency", closeForCheck: e.closeAt, ...(again ? { alert: this.notFlatAlertDate !== date, closeAt: e.closeAt, maxRounds: 1, waitForOwnSells: false, ...(only ? { onlySymbols: only } : {}) } : {}) }), again ? undefined : "first");
      e.threw = false;
      e.remaining = result.remaining;
      await this.setNotFlat(!result.flat, result.remaining, date);
    } finally {
      this.closingOut = false;
      e.running = false;
      e.endedAt = this.d.now().getTime();
      e.lastCost = res.used;
      this.d.log?.("info", "emergency_closeout", { date, try: e.tries, most: EMERGENCY_CLOSEOUT_TRIES, flat: !e.threw && !this.notFlat, remaining: e.remaining.length, requests: res.used });
    }
  }

  // "Not flat" is remembered in the database as well as in memory, so a restart cannot forget it. Saving it is
  // best effort: with the database down the in-memory value still drives the heartbeat.
  private async setNotFlat(on: boolean, remaining: string[], date: string): Promise<void> {
    this.notFlat = on;
    if (on) this.notFlatAlertDate = date;
    const state: NotFlatState = { on, since: this.d.now().toISOString(), remaining };
    this.notFlatSaved = false;
    await this.d.store
      .setControl(CONTROL_NOT_FLAT, state)
      .then(() => {
        this.notFlatSaved = true;
        this.notFlatSaveRetry.succeeded();
      })
      .catch((err) => {
        this.notFlatSaveRetry.failed(this.d.now().getTime());
        this.d.log?.("warn", "not_flat_save_failed", { error: (err as Error).message.slice(0, 120) });
      });
  }

  // Runs on every pass, on any day (outside market hours, after a failure, only when not-flat-watch.ts says the next try is due; see
  // pass()). Loads the remembered state after a restart. Outside the session (before the
  // open, after the close, a weekend) any position that is held counts as not flat, even if no flag was ever
  // saved (the worker was down across the close, or the database was down when a close-out failed): it sets the
  // flag, saves it, and alerts. Clears the flag as soon as the account is seen flat, and then puts the borrowing
  // cap back to 1 if that happens outside the session.
  // Returns "skipped" when a close-out or carried sale was running, so nothing was read (2026-12-12: such a pass is neither a success nor
  // a failure for the retry schedule outside market hours); otherwise "checked".
  private async notFlatCheck(today: DayRecord, now: Date): Promise<"checked" | "skipped"> {
    if (!this.notFlatLoaded) {
      const saved = await this.d.store.getControl<NotFlatState>(CONTROL_NOT_FLAT);
      this.notFlatLoaded = true;
      if (saved?.on) {
        this.notFlat = true;
        this.notFlatSaved = true;
        await this.say("alerts", `**Michael: the worker restarted while the account was NOT FLAT** (${saved.remaining.join(", ") || "positions held"}, since ${centralClock(new Date(saved.since))}). It stays flagged until the account is seen flat. No entries until then.`, { mentionOwner: true });
      }
    }
    const idle = !this.closingOut && !this.inflight.has("closeout") && !this.inflight.has("carried");
    const outside = sessionPhase(today, now) !== "open";
    if (!idle) return "skipped";
    // During the session a held position is normal, but one this worker did not enter today is a carried one (the
    // worker was down across the close, or came back after the open): flag it like any other carried position.
    if (!outside && !this.notFlat) {
      await this.scanForCarried(today, now);
      return "checked";
    }
    if (!(this.notFlat || outside)) return "checked";
    const positionsHeld = await this.d.broker.listPositions();
    const held = positionsHeld.map((p) => p.symbol);
    // The short-position check (fixes 1 and 2): a short is noticed and named as one the stack cannot close.
    noteShorts((symbol, qty, where) => this.shortWatch.seen(symbol, qty, where), positionsHeld, "not-flat check");
    const shorts = shortsOf(positionsHeld);
    const date = etDate(now);
    if (held.length === 0) {
      if (!this.notFlat) return "checked";
      await this.setNotFlat(false, [], date);
      await this.say("commands", "The account is flat now, so the not-flat flag is cleared.");
      if (outside) {
        try {
          await this.d.broker.setAccountConfig({ maxMarginMultiplier: 1 }); // the armed cap must not sit at Alpaca overnight
        } catch {
          await this.say("commands", "The account is flat, but I could not set the borrowing cap back to 1. Check it before the next open.");
        }
      }
      return "checked";
    }
    if (!this.notFlat) {
      await this.setNotFlat(true, held, date);
      const longs = held.filter((sym) => !shorts.some((x) => x.symbol === sym));
      if (shorts.length > 0) await this.say("alerts", `**Michael: positions are held outside the session (${held.join(", ")}) and nothing had flagged it.** Flagged as not flat: no entries until the account is flat.${longs.length > 0 ? ` I will sell ${longs.join(", ")} at the next open.` : ""} ${shortSentence(shorts)}`, { mentionOwner: true });
      else await this.say("alerts", `**Michael: positions are held outside the session (${held.join(", ")}) and nothing had flagged it.** Flagged as not flat: no entries until the account is flat, and I will sell at the next open. You can also close by hand in Alpaca.`, { mentionOwner: true });
    } else if (!this.notFlatSaved && this.notFlatSaveRetry.due(now.getTime())) {
      await this.setNotFlat(true, held, date); // the earlier save failed (database down): save it again, on the backoff
    }
    return "checked";
  }

  // In-session check, every 30 seconds while nothing is flagged: any held symbol with no stored order from today
  // (every entry is written down by the gate before it is sent, so a legitimate position always has one) is carried.
  private async scanForCarried(today: DayRecord, now: Date): Promise<void> {
    if (now.getTime() - this.lastCarriedScan < 30_000 || !this.carriedScanRetry.due(now.getTime())) return;
    try {
      const held = (await this.view.freshPositions(10_000)).map((p) => p.symbol);
      let carried: string[] = [];
      if (held.length > 0) {
        const known = new Set((await this.d.store.listOrders(today.tradeDate)).map((o) => o.symbol));
        carried = held.filter((sym) => !known.has(sym));
      }
      this.lastCarriedScan = now.getTime(); // only a scan that finished counts; a failed one is retried on the backoff (5 s doubling to 60)
      this.carriedScanRetry.succeeded();
      if (carried.length === 0) return;
      await this.setNotFlat(true, carried, etDate(now));
      await this.say("alerts", `**Michael: positions are held that this worker did not enter today (${carried.join(", ")}).** Treated as carried over: no entries until the account is flat, and I am selling everything now (nothing here has a protective stop from today).`, { mentionOwner: true });
    } catch (err) {
      this.lastTickError = `carried-position scan: ${(err as Error).message.slice(0, 120)}`;
      this.carriedScanRetry.failed(now.getTime());
      this.d.log?.("error", "carried_scan_failed", { error: (err as Error).message.slice(0, 200) });
      if (now.getTime() - this.lastScanAlert >= 5 * 60_000) {
        this.lastScanAlert = now.getTime();
        await this.say("alerts", `I could not check for carried-over positions (${(err as Error).message.slice(0, 100)}). The order gate refuses any entry beside a position it did not enter today, and I retry on the next pass.`);
      }
    }
  }

  private async pass(): Promise<void> {
    const now = this.d.now();
    // A stop that could not be saved is retried on every pass, at any hour (it carries over to later days until `resume`).
    this.retryUnsavedStop();
    if (!this.migrated && this.migrateRetry.due(now.getTime())) {
      // Once per start, before any command is read: a future day saved by an older release (before build C2) is put in the
      // new shape and its old request is forgotten, so an old reply cannot count and the request is posted again. If the
      // database cannot do it now, commands and the limits flow wait for it (an old reply must not count), and so do live
      // prices: nothing trades while a `stop` could go unread (review round 6). The safety work below still runs (round 5 audit).
      try {
        const reset = await resetOldShapeFutureDays(this.d.store, now);
        this.migrated = true;
        if (reset.length > 0) this.d.log?.("info", "future_days_reset", { days: reset });
      } catch (err) {
        this.lastTickError = `start-up check of future days: ${(err as Error).message.slice(0, 120)}`;
        this.migrateRetry.failed(now.getTime());
        this.d.log?.("error", "future_days_reset_failed", { error: (err as Error).message.slice(0, 200) });
        this.passDegraded = true;
        if (now.getTime() - this.lastMigrateAlert >= 10 * 60_000) {
          this.lastMigrateAlert = now.getTime();
          void this.say("alerts", `I could not run my start-up check of future days (${(err as Error).message.slice(0, 100)}). Until it works I do not read commands, so I place no entries either; the daily loss stop and the close-out continue. I keep trying.`).catch(() => undefined);
        }
      }
    }
    // Commands first, at any hour: a stop must never wait behind anything else. A failed read of Discord (or of the database for the
    // command cursor) must not stop the rest of the pass, least of all the daily loss stop: it is reported, rate limited, and the
    // pass goes on.
    if (this.migrated) {
      const pollStartedAt = now.getTime();
      try {
        await this.commands.poll();
        this.commandsReadOk();
        // Fix of 2026-11-12 (round 3 note): a read that returned Discord's maximum of 50 messages may have left more waiting, so only a
        // read that returned fewer counts for deciding the afternoon load window.
        if (this.commands.lastReadCount < COMMAND_READ_LIMIT) this.lastPollStartedAt = pollStartedAt;
      } catch (err) {
        // Logged (and kept in the run log) every time; Michael is told once, when it has lasted 2 minutes (commandsWatch).
        this.lastTickError = `commands: ${(err as Error).message.slice(0, 120)}`;
        this.d.log?.("error", "command_poll_failed", { error: (err as Error).message.slice(0, 200) });
      }
    }
    // `load afternoon` on a normal morning: once its screen is done, the window is decided in a pass whose command read started after
    // the screen finished, so a `stop` or `go` sent while the screen ran has been read first (group 1 review, round 1).
    const screened = this.afternoonScreenState;
    if (screened?.state === "ready" && screened.readyAt < this.lastPollStartedAt) {
      this.afternoonScreenState = null;
      try {
        await this.commands.finishAfternoonLoad(screened.date, screened.result!);
      } catch (err) {
        this.d.log?.("error", "load_afternoon_finish_failed", { error: (err as Error).message.slice(0, 200) });
        // The window's start is written before the pause is ended, so a failure may leave either state: say so plainly.
        await this.say("commands", "Afternoon load window: I could not finish starting it (the database did not answer). Send `status` to see whether the window is on and whether trading is still paused.").catch(() => undefined);
      }
    }

    const date = etDate(now);
    this.writeRidden(date, false); // item 3 of 2026-12-14, evening: rows of an earlier date, at once (records only, never throws)
    // Review round 5 (finding 3): if today's record cannot be read, the pass carries on with the copy held in memory, so the
    // daily loss stop, the missing-exit check and the close-out are still scheduled. Only a copy of TODAY counts; with none,
    // the pass fails as before (and the broker-only close-out stands by). The order gate does not use this copy: it reads the
    // database itself and refuses when it cannot.
    let today: DayRecord;
    try {
      today = await ensureDay({ store: this.d.store, broker: this.d.broker, now: this.d.now }, date);
      this.lastDay = today;
      this.outageOver();
      this.flatMarkLanded(today);
    } catch (err) {
      if (!this.lastDay || this.lastDay.tradeDate !== date) throw err;
      today = this.lastDay;
      this.passDegraded = true;
      this.lastTickError = `day record: ${(err as Error).message.slice(0, 120)}`;
      this.d.log?.("error", "day_read_failed_using_memory", { error: (err as Error).message.slice(0, 200) });
      if (now.getTime() - this.lastDayFallbackAlert >= 10 * 60_000) {
        this.lastDayFallbackAlert = now.getTime();
        const bare = today.closeAt && now < today.closeAt && !this.closeoutDoneFlat(today) ? withoutStopAtLastLook(this.syncMemory) : [];
        void this.say("alerts", `**Michael: I cannot read today's record from the database** (${(err as Error).message.slice(0, 100)}). ${this.whatRuns(today, now)} The order gate refuses any entry it cannot write down first.${bare.length > 0 ? ` **No working stop at my last look at Alpaca: ${bare.slice(0, 30).join(", ")}.**` : ""} I keep trying.`, { mentionOwner: true }).catch(() => undefined);
      }
    }
    // Michael's instructions of 2026-12-12: in the session the check runs on every pass exactly as before (item 4); outside market hours a
    // failed check is tried again on the growing waits of not-flat-watch.ts (5 s, 30 s, 2 min, 10 min, then 30 min; on a trading day also
    // at 60 minutes before Armed and then at least every 5 minutes until the open), and the alerts about the failure follow its pattern
    // (start, clear, at most one reminder every 6 hours, and the one alert 60 minutes before Armed). Alerts are never waited on.
    const nfPhase = sessionPhase(today, now);
    const beforeOpen: BeforeOpen | null = nfPhase === "before_open" && today.openAt ? { tradeDate: today.tradeDate, dayLabel: dayWord(today.tradeDate), openAtMs: today.openAt.getTime() } : null;
    const postNotFlatAlerts = (alerts: Array<{ text: string; mention: boolean }>): void => {
      for (const a of alerts) void this.say("alerts", a.text.slice(0, 1800), { mentionOwner: a.mention }).catch(() => undefined);
    };
    if (nfPhase === "open") this.notFlatWatch.reset();
    if (nfPhase === "open" || this.notFlatWatch.due(now.getTime(), beforeOpen)) {
      try {
        const result = await this.notFlatCheck(today, now);
        if (nfPhase !== "open" && result === "checked") postNotFlatAlerts(this.notFlatWatch.succeeded(this.d.now().getTime()));
      } catch (err) {
        // A failed check must not stop the limits flow, arming or the close-out below; the gate reads the saved flag itself.
        this.lastTickError = `not-flat check: ${(err as Error).message.slice(0, 120)}`;
        const outsideTry = nfPhase !== "open";
        let alerts: Array<{ text: string; mention: boolean }> = [];
        try {
          if (outsideTry) alerts = this.notFlatWatch.failed(this.d.now().getTime(), (err as Error).message, beforeOpen);
        } catch {
          /* the schedule must never break the pass */
        }
        this.d.log?.("error", "not_flat_check_failed", {
          error: (err as Error).message.slice(0, 200),
          ...(outsideTry ? { failedTries: this.notFlatWatch.failedTries, nextTryAt: new Date(this.notFlatWatch.dueAt(beforeOpen)).toISOString() } : {}),
        });
        postNotFlatAlerts(alerts);
      }
    }
    const steps: MorningSteps = { store: this.d.store, broker: this.d.broker, say: (c, t, o) => this.say(c, t, o), now: this.d.now, feed: this.d.settings.alpaca.dataFeed, firstEntryMinutes: this.d.settings.firstEntryMinutesAfterOpen, ...(typeof this.d.settings.liveListTime === "number" && this.d.buildWatchSet && this.d.openWatch ? { liveListMinutes: this.d.settings.liveListTime } : {}) };
    steps.calendarNote = (day) => this.limitsCalendarNote(day); // Michael's request of 2026-12-02 (messaging only)

    // The limits flow for the next session (it may be a later day) runs at any hour, even on a weekend.
    // A failure here (the calendar, Discord) must not skip the order sync, the loss stop or the close-out below.
    let current: DayRecord = today;
    try {
      if (this.migrated && this.limitsFlowRetry.due(now.getTime())) {
        current = await this.limitsFlow(now, date, today, steps);
        this.limitsFlowRetry.succeeded();
      }
    } catch (err) {
      this.limitsFlowRetry.failed(now.getTime());
      this.lastTickError = `limits flow: ${(err as Error).message.slice(0, 120)}`;
      this.d.log?.("error", "limits_flow_failed", { error: (err as Error).message.slice(0, 200) });
      if (now.getTime() - this.lastFlowAlert >= 10 * 60_000) {
        this.lastFlowAlert = now.getTime();
        await this.say("alerts", `The limits flow hit a problem (${(err as Error).message.slice(0, 120)}). Trading checks continue; I keep trying.`);
      }
    }
    const day = current;
    if (!day.isTradingDay || !day.openAt || !day.closeAt) return;
    // Michael's decision 5 of 2026-12-15, evening (records only, never throws): at the first pass at or after today's open, the ridden rows
    // answered before the open (overnight or in the morning) are written, by the clock, approved or not; the rest wait for the close.
    if (day.tradeDate === date && now >= day.openAt && this.riddenOpenDate !== date) {
      this.riddenOpenDate = date;
      this.writeRiddenBefore(day.openAt.getTime());
    }
    const at = (minutesFromOpen: number) => now >= addMinutes(day.openAt!, minutesFromOpen);
    const alivePending = current.status === "approved" || current.status === "pending";

    // Michael's item 4 of 2026-11-13: the morning screen at 8:15 AM Central (15 minutes before the open), after `load on` closes.
    // Piece 3: with the after-open list on (a normal day), 8:15 builds the watch set instead of today's list (the same step and retry).
    const listMode = this.listMode(current);
    // Round 1 (group 1 B4, group 2 B1): in list mode the watch set has its own bounded step (3 tries), never the screen's open-ended retry.
    if (at(-SCREEN_MINUTES_BEFORE_OPEN) && now < day.closeAt && alivePending && !current.phases.screen) {
      if (listMode) this.watchSetStep(current, date);
      else this.background("screen", () => this.screenPhase(date, isLoadDay(current)));
    }

    // Arming: set long only and the approved cap at Alpaca. Until it works the gate refuses every entry.
    if (at(-5) && now < day.closeAt && current.status === "approved" && !current.phases.armed && now.getTime() - this.lastArmAttempt >= 10_000 && this.armRetry.due(now.getTime())) {
      this.lastArmAttempt = now.getTime();
      try {
        current = await armDay(steps, current);
        this.armRetry.succeeded();
      } catch (err) {
        this.armRetry.failed(now.getTime());
        this.lastTickError = `arming: ${(err as Error).message.slice(0, 120)}`;
        if (now.getTime() - this.lastArmAlert >= 5 * 60_000) {
          this.lastArmAlert = now.getTime();
          await this.say("alerts", `Could not arm today (${(err as Error).message.slice(0, 120)}). There will be no entries until it works; I keep trying.`);
        }
      }
    }
    if (at(0) && this.lapseRetry.due(now.getTime())) {
      try {
        current = await lapseIfUndecided(steps, current);
        this.lapseRetry.succeeded();
      } catch (err) {
        this.lapseRetry.failed(now.getTime());
        this.lastTickError = `lapse: ${(err as Error).message.slice(0, 120)}`; // retried on the backoff; an undecided day never trades
      }
    }
    if (current.tradeDate === date) this.lastDay = current;

    // Live prices: from 5 minutes before the open, only while the day is still alive.
    const alive = current.status === "approved" || current.status === "pending";
    // After a start in the middle of the session, live prices wait until the loss stop's first check (with today's equity
    // history) has worked: no entry may follow a loss stop that the restart forgot (review round 5).
    const lossReady = now < day.openAt || this.lossRederivedDate === date;
    // Review round 6: no live prices (so no signals and no entries) until the start-up check has worked, because until then
    // Michael's commands are not read, and the stack must never trade while a `stop` could go unread.
    // Piece 3 (G2): the "list pending" hold, written at Armed before the stream starts; tried again on a backoff (5 s, doubling, at most 60 s).
    if (listMode && at(-5) && now < day.closeAt && alive && !current.phases[LIST_HOLD_PHASE] && this.holdRetry.due(now.getTime())) {
      try {
        current = await setPhase(this.d.store, date, LIST_HOLD_PHASE, now.toISOString());
        this.lastDay = current;
        this.holdRetry.succeeded();
        this.d.log?.("info", "list_hold_on", { date });
      } catch (err) {
        this.holdRetry.failed(now.getTime());
        this.d.log?.("error", "list_hold_write_failed", { date, error: (err as Error).message.slice(0, 160) });
        // Round 1 note: the first failure of the day is posted once (until the hold is written there is no stream, so no entries).
        if (this.holdWriteAlerted !== date) {
          this.holdWriteAlerted = date;
          void this.say("alerts", `I could not write today's "list pending" hold (${(err as Error).message.slice(0, 100)}). I keep trying, with growing waits up to a minute apart. Until it is written there is no price stream and no entries.\n${PAPER_ONLY}`).catch(() => undefined);
        }
      }
    }
    if (at(-5) && now < day.closeAt && alive && lossReady && this.migrated && this.streamDate !== date) {
      // Round 1 (group 1 B3): provisional only while no list is written; a written list (the list step's, also during its settle wait, or the
      // pause re-screen's) is streamed here, under this pass's guards.
      if (listMode && !current.phases[LIST_TIME_PHASE] && !current.phases[LIST_WRITTEN_PHASE] && !(current.liveList && current.liveList.length > 0) && this.listWrittenDate !== date) {
        // S1: before the list step has ended, only on the top 30 of the watch set, and only once the hold is written. Once a list is written
        // (the hold cleared, also when the list step never ran because the 8:15 watch set failed), the stream takes the written list.
        const set = current.phases[LIST_HOLD_PHASE] ? await this.watchSetFor(date) : null;
        const provisional = set ? set.symbols.slice(0, PROVISIONAL_STREAM_SIZE) : [];
        // Group 1 round 2, B1: looked at again after the read above, with no wait before the start. A list written meanwhile is streamed by the
        // next pass (the hold stays on until at least 6 s after the list step's switch).
        if (provisional.length > 0 && this.listWrittenDate !== date) this.startStream(current, provisional);
      } else if (current.liveList && current.liveList.length > 0) {
        if (listMode) await this.ensureTurnDown(date);
        this.startStream(current, current.liveList);
      }
    }
    // Piece 3: the morning rounds (never waited on), then the list step at the list time.
    if (listMode) await this.listTimePass(current, now);
    // Piece 5: the pause windows' reads (never waited on).
    if (listMode) await this.pauseWindowPass(current, now);
    if (this.stream && (!alive || now >= day.closeAt)) this.endStream();
    // The shadow watch (piece 1; logging only): told about this pass; it starts its own reads in the background and returns at once.
    if (this.d.shadow) this.shadowPass(current, now);
    // Live order updates on every day (the speed release, item 1), from "Armed" to the close.
    if (this.d.makeOrderStream && current.phases.armed && now < day.closeAt && alive && this.migrated && this.orderStreamDate !== date) this.startOrderStream(date);
    if (this.orderStream && (!alive || now >= day.closeAt || this.orderStreamDate !== date)) this.endOrderStream();

    const inSession = now >= day.openAt && now < day.closeAt && current.status === "approved";
    // The mid-day cycle: from 10:30 until the mid-day close-out has finished flat, it alone sells (as the regular close-out, at the set time, does from its
    // time on), so the order sync's missing-exit check stands aside and its sales cannot spend Alpaca's requests outside the mid-day
    // close-out's 60 a minute (CLOSEOUT_MINUTE_CAP; the shared minute is 75 since Michael's decision 2 of 2026-11-17) (group 1 review, round 1: 40 positions with refused sales made 80 such sales in 10 minutes).
    // The close-out after the afternoon load window (Michael, 2026-11-12) owns selling the same way until it has finished flat.
    // Michael's decision of 2026-11-20 (the close-out timer): judged at this moment's time, not the pass's start, so a pass that began just
    // before 10:30 and gets here after the timer has started the mid-day close-out cannot set it back to false (middayOwnsSellingAt).
    this.middayOwnsSelling = this.middayOwnsSellingAt(current, this.d.now());
    // The loss stop is scheduled first, before anything else in the session that waits on the broker.
    if (inSession) this.scheduleLossStop(current, now);
    if (inSession) outsideScope(() => this.trail.tick()); // the trailing stop: the one lookup of a raise not settled
    // Closes the live updates wrote to memory but could not write to the database yet are tried again (item 1). Never waited on.
    void this.d.store.retrySoonWrites?.().catch(() => undefined);
    this.orderSavesWatch(now);
    if (inSession && this.passDegraded) this.withoutStopWatch(current, now);
    // Entry 240: both pause records are read once while the database answers, so a last copy exists if it stops answering at a pause.
    if (inSession && !this.passDegraded && this.d.store.lastSeenControl && !this.inflight.has("pause-copies") && (this.lastSeenPause(date, 1) === undefined || this.lastSeenPause(date, 2) === undefined)) {
      this.inflight.add("pause-copies");
      void Promise.allSettled([readPause(this.d.store, date), readPause2(this.d.store, date)]).finally(() => this.inflight.delete("pause-copies"));
    }
    this.sessionForSync = inSession ? { day: current, closeAt: day.closeAt } : null;
    if (inSession && current.phases.armed) await this.refreshView(now, date);
    // The regular order sync, every 10 seconds (the record of truth). Since the redesign of 2026-11-14 (part 2) protection work never brings it
    // forward: the protection loop looks at the entries that are due (`look`).
    if (inSession && now.getTime() - this.lastSync >= SYNC_EVERY_MS) this.startSync(current, day.closeAt);
    if (inSession || (day.closeAt && now < addMinutes(day.closeAt, 10))) {
      // Michael's item 1 of 2026-12-14 (after the 12:30 review), group 2 round 1 (B1): after the close the view is no longer refreshed, so the
      // stall log writes a stall still open (endAt null, openAtClose) and every row still in its wait now, before any deploy after the close.
      if (!inSession && day.closeAt && now >= day.closeAt) this.noteStall((s) => s.atClose(date));
      if (!inSession && day.closeAt && now >= day.closeAt) this.writeRidden(date, true); // item 3 of 2026-12-14, evening: every kept row
      await this.flushDigest();
      await this.stopGapStep(date, now);
      this.sessionLowStep(date, current, now);
      if (inSession && now.getTime() - this.lastStatsEvent >= STATS_EVERY_MS) {
        this.lastStatsEvent = now.getTime();
        await this.d.store.addEvent("info", "governor_stats", this.minuteStats()).catch(() => undefined);
        if (this.d.selfMonitor) {
          let row: Record<string, unknown> | null = null;
          try {
            row = this.d.selfMonitor.sample(this.gate.takeDecisionTimes()) as unknown as Record<string, unknown>;
          } catch {
            row = null; // measurement must never break the pass
          }
          // A window much longer than a minute (the first sample of a day, after a start, or a real stall) is written as a short
          // marker row only: its length and the event loop's worst delay, flagged `longWindow` (group 2 review, rounds 1 and 2).
          if (row && typeof row.windowMs === "number" && row.windowMs > SELF_MONITOR_MAX_WINDOW_MS) row = { windowMs: row.windowMs, longWindow: true, eventLoopDelayMs: row.eventLoopDelayMs ?? null };
          if (row) await this.d.store.addEvent("info", "self_monitor", row).catch(() => undefined);
        }
      }
    }

    // Positions carried over from a close-out that did not get flat: sold as soon as the market is open again.
    // Release A, fix 3: only before the day's close-out time, and never once that day's close-out has started; from then on the
    // close-out and its retry alone sell (on 2026-11-04 both ran and each posted "Close-out done").
    const closeoutStarted = this.closeoutAttemptDate === date || Boolean(current.phases.closeout);
    // Item 3 of 2026-11-13, with group 1's round 2: tried again after 1 minute, then 2, 4, at most every 5 (v21's interval); the count starts
    // again each day and whenever the account is flat (a later carried position starts from the first wait).
    if (this.carriedAttemptDate !== date || !this.notFlat) {
      this.carriedAttemptDate = date;
      this.carriedAttempts = 0;
    }
    const carriedGapMs = this.carriedAttempts === 0 ? 0 : Math.min(60_000 * 2 ** (this.carriedAttempts - 1), 5 * 60_000);
    if (this.notFlat && now >= day.openAt && now < this.closeoutAt(day.closeAt) && !closeoutStarted && !this.closingOut && now.getTime() - this.lastCarriedAttempt >= carriedGapMs && this.backgroundReady("carried")) {
      // The redesign of 2026-11-14 (decision 6, every retry joins): the first try is a first try (counted, never refused); a retry is a P1 try
      // of the shared request budget, reserving the last try's measured cost (at most CLOSEOUT_RETRY_MOST) against the minute only, down to
      // 20 of Alpaca's remaining. Refused, it is not an attempt; the next pass asks again.
      const retry = this.carriedAttempts > 0;
      const res = retry ? this.budget.tryReserve("P1", Math.min(CLOSEOUT_RETRY_MOST, this.carriedLastCost ?? CLOSEOUT_RETRY_MOST), { fiveSec: false, closeOut: true, label: "carried-position retry" }) : this.budget.first("carried-position sale");
      if (res instanceof Reservation) {
        this.lastCarriedAttempt = now.getTime();
        this.carriedAttempts++;
        const started = this.background("carried", () =>
          withReservation(res, async () => {
            try {
              await this.carriedPhase(date);
            } finally {
              this.carriedLastCost = res.used;
            }
          }, retry ? undefined : "first"),
        );
        if (!started) res.end();
      }
    }

    // The mid-day cycle (Michael, 2026-11-09) and the afternoon window's close-out: their tries (startMiddayCloseouts). Michael's decision of
    // 2026-11-20: a first try is started by a timer at its due time (closeoutTimers), so this pass starts it only if that timer did not.
    const mt = this.d.middayCycle === false ? null : middayTimes(current);
    this.startMiddayCloseouts(current, now, date, "pass");
    // The second alert: still not flat 5 minutes after a try first ended not flat (once a day).
    if (inSession && mt && this.middayAttemptDate === date && this.middayNotFlatSince !== null && !current.phases[MIDDAY_PHASE] && this.middayFiveMinAlertDate !== date && now.getTime() - this.middayNotFlatSince >= MIDDAY_NOT_FLAT_ALERT_AFTER_MS) {
      this.middayFiveMinAlertDate = date;
      void this.say("alerts", `**Michael: the mid-day close-out is still NOT FLAT after 5 minutes: ${this.middayLastRemaining.length > 0 ? this.middayLastRemaining.join(", ") : "the positions could not be listed"}.** Entries stay paused and I keep trying within 60 Alpaca requests a minute. You can also close them by hand in Alpaca. No deploy until the account is flat.`, { mentionOwner: true }).catch(() => undefined);
    }
    // The same second alert for the second mid-day close-out (once a day).
    if (inSession && this.midday2AttemptDate === date && this.midday2NotFlatSince !== null && !current.phases[MIDDAY2_PHASE] && this.midday2FiveMinAlertDate !== date && now.getTime() - this.midday2NotFlatSince >= MIDDAY_NOT_FLAT_ALERT_AFTER_MS) {
      this.midday2FiveMinAlertDate = date;
      void this.say("alerts", `**Michael: the second mid-day close-out is still NOT FLAT after 5 minutes: ${this.midday2LastRemaining.length > 0 ? this.midday2LastRemaining.join(", ") : "the positions could not be listed"}.** Entries stay paused and I keep trying within 60 Alpaca requests a minute. You can also close them by hand in Alpaca. No deploy until the account is flat.`, { mentionOwner: true }).catch(() => undefined);
    }
    if (inSession && mt && current.phases.armed) {
      try {
        await this.middayFollowUps(date, current, mt, now);
      } catch (err) {
        this.lastTickError = `mid-day cycle: ${(err as Error).message.slice(0, 120)}`;
        this.d.log?.("error", "midday_followup_failed", { error: (err as Error).message.slice(0, 200) });
      }
      // The second pause after an afternoon load window (design point 4 of 2026-12-06): recorded once, nothing else changes.
      try {
        await this.recordSecondPauseAfterAfternoon(current, now, date);
      } catch (err) {
        this.d.log?.("error", "midday2_skip_record_failed", { error: (err as Error).message.slice(0, 200) });
      }
      // The re-screen at each pause (Michael's request A of 2026-12-06).
      try {
        await this.rescreenStep(current, now, date);
      } catch (err) {
        this.lastTickError = `re-screen: ${(err as Error).message.slice(0, 120)}`;
        this.d.log?.("error", "rescreen_step_failed", { error: (err as Error).message.slice(0, 200) });
      }
    }

    // The regular close-out and its retries (startRegularCloseout); its first try's timer is set below.
    this.startRegularCloseout(current, now, date, "pass");
    // Michael's decision of 2026-11-20: the timers for the close-outs due within the next few passes.
    this.armCloseoutTimers(current, now);
    if (now >= addMinutes(day.closeAt, 5) && current.phases.closeout && !current.phases.summary) {
      this.background("summary", () => this.summaryPhase(date));
    }
  }

  // Whether the mid-day close-out (from the pause until it has finished flat) or the afternoon window's close-out (from the window's end
  // until it has finished flat) owns selling at time `t`: the order sync's missing-exit check and stuck retries stand aside. The rule is
  // v34's, moved here from the pass so the close-out timer sets it the same way before it starts a try (Michael's decision of 2026-11-20).
  private middayOwnsSellingAt(current: DayRecord, t: Date): boolean {
    if (!current.isTradingDay || !current.openAt || !current.closeAt) return false;
    const inSession = t >= current.openAt && t < current.closeAt && current.status === "approved";
    const mt = this.d.middayCycle === false ? null : middayTimes(current);
    const afternoonCloseoutDue = Boolean(inSession && current.phases.armed && afternoonCloseoutPending(current, t) && t < this.closeoutAt(current.closeAt));
    return Boolean(inSession && mt && current.phases.armed && t >= mt.pauseAt && !current.phases[MIDDAY_PHASE] && t < this.closeoutAt(current.closeAt)) || afternoonCloseoutDue || this.midday2Due(current, t);
  }

  // The second mid-day close-out (2026-12-06) is due or running at time t: from the second pause's time until it has finished flat, unless it
  // was found not to run today (its day phase `midday2Skipped`, or the same held in memory) or an afternoon load window was started (then it
  // never runs, design point 4), and never from the regular close-out's time on. Its first try decides whether it runs at all (middayPhase2),
  // so on a day it does not run this is true only for that one try's moment.
  private midday2Due(current: DayRecord, t: Date): boolean {
    if (!current.isTradingDay || !current.openAt || !current.closeAt || this.d.middayCycle === false) return false;
    const inSession = t >= current.openAt && t < current.closeAt && current.status === "approved";
    const at = secondPauseAt(current);
    return Boolean(inSession && at && current.phases.armed && t >= at && !current.phases[MIDDAY2_PHASE] && !current.phases[MIDDAY2_SKIPPED_PHASE] && this.midday2SkippedDate !== current.tradeDate && !afternoonLoadStart(current) && t < this.closeoutAt(current.closeAt));
  }

  // MICHAEL'S DECISION OF 2026-11-20, word for word: "start every close-out on a timer at its due time, instead of on the next 5-second
  // pass". Each pass sets a one-shot timer for each close-out whose first try is due within CLOSEOUT_TIMER_AHEAD_MS: the mid-day close-out
  // at the pause (10:30 AM Central), the afternoon window's close-out at the window's end, the regular close-out at its set time. When it
  // fires it runs the pass's own start code (startMiddayCloseouts, startRegularCloseout) on today's day record held in memory (as the
  // daily loss stop does when a pass is slow), after setting who owns selling as the pass does; every condition and guard is judged
  // again then, so a timer whose due time has moved, or whose close-out has already started, starts nothing. Unchanged and still on the
  // pass: every retry, the carried sale and the emergency close-out (none has a due time). If the timer does not start a first try (no
  // record of today in memory, a condition not met), the next pass starts it, as in v34. Bounds: at most one timer per kind; a timer that
  // fires before its due time (the wall clock and the timer's clock may differ by a few milliseconds) is set again for the rest, at most
  // CLOSEOUT_TIMER_REARMS times; it sends nothing itself and is not a retry loop.
  private armCloseoutTimers(current: DayRecord, now: Date, middayOnly = false): void {
    const t = now.getTime();
    const due = new Map<CloseoutTimerKind, number>();
    if (current.isTradingDay && current.openAt && current.closeAt) {
      const mt = this.d.middayCycle === false ? null : middayTimes(current);
      if (mt) due.set("midday", mt.pauseAt.getTime());
      const at2 = this.d.middayCycle === false ? null : secondPauseAt(current);
      if (at2) due.set("midday2", at2.getTime());
      const w = afternoonLoadWindow(current);
      if (w) due.set("afternoon", w.end.getTime());
      due.set("regular", this.closeoutAt(current.closeAt).getTime());
    }
    for (const [kind, set] of [...this.closeoutTimers]) if (due.get(kind) !== set.dueMs) this.clearCloseoutTimer(kind);
    for (const [kind, dueMs] of due) {
      if (this.closeoutTimers.has(kind) || (middayOnly && kind === "regular")) continue;
      if (dueMs > t && dueMs - t <= CLOSEOUT_TIMER_AHEAD_MS) this.setCloseoutTimer(kind, dueMs, 0);
    }
  }

  private setCloseoutTimer(kind: CloseoutTimerKind, dueMs: number, rearms: number): void {
    const set = this.d.setTimer ?? ((fn: () => void, ms: number) => {
      const h = setTimeout(fn, ms);
      h.unref?.();
      return h;
    });
    const handle = set(() => this.closeoutTimerFired(kind, dueMs), Math.max(0, dueMs - this.d.now().getTime()));
    this.closeoutTimers.set(kind, { dueMs, handle, rearms });
  }

  private clearCloseoutTimer(kind: CloseoutTimerKind): void {
    const set = this.closeoutTimers.get(kind);
    if (!set) return;
    (this.d.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>)))(set.handle);
    this.closeoutTimers.delete(kind);
  }

  private closeoutTimerFired(kind: CloseoutTimerKind, dueMs: number): void {
    const set = this.closeoutTimers.get(kind);
    if (!set || set.dueMs !== dueMs) return; // cleared or replaced meanwhile
    this.closeoutTimers.delete(kind);
    const now = this.d.now();
    if (now.getTime() < dueMs) {
      if (set.rearms < CLOSEOUT_TIMER_REARMS) this.setCloseoutTimer(kind, dueMs, set.rearms + 1);
      else this.d.log?.("warn", "closeout_timer_early", { kind, dueAt: new Date(dueMs).toISOString(), rearms: set.rearms });
      return;
    }
    const date = etDate(now);
    const current = this.lastDay;
    if (!current || current.tradeDate !== date) {
      this.d.log?.("warn", "closeout_timer_no_day", { kind, dueAt: new Date(dueMs).toISOString() });
      return; // the next pass starts it
    }
    try {
      if (kind === "regular") this.startRegularCloseout(current, now, date, "timer");
      else {
        this.middayOwnsSelling = this.middayOwnsSellingAt(current, now);
        this.startMiddayCloseouts(current, now, date, "timer");
      }
    } catch (err) {
      // Never thrown into the timer: the next pass starts the close-out as before.
      this.d.log?.("error", "closeout_timer_failed", { kind, error: (err as Error).message.slice(0, 200) });
    }
  }

  // The mid-day close-out's and the afternoon window's close-out's tries: unchanged conditions, guards and budget (moved here from the pass
  // by Michael's decision of 2026-11-20 so the close-out timer starts a first try through the same code). Synchronous up to `background`,
  // which marks the step in flight at once, so a pass and the timer can never both start the same try. `by` is stored in `timing`.
  private startMiddayCloseouts(current: DayRecord, now: Date, date: string, by: "timer" | "pass"): void {
    if (!current.isTradingDay || !current.openAt || !current.closeAt) return;
    const closeAt = current.closeAt;
    const inSession = now >= current.openAt && now < closeAt && current.status === "approved";
    const afternoonCloseoutDue = Boolean(inSession && current.phases.armed && afternoonCloseoutPending(current, now) && now < this.closeoutAt(closeAt));
    const mt = this.d.middayCycle === false ? null : middayTimes(current);
    // The mid-day cycle (Michael, 2026-11-09): at 10:30 AM Central the pause goes on and the mid-day close-out sells everything, retried
    // every 20 seconds until flat, never from the regular close-out time on (that close-out takes over). Its own phase, never `closeout`.
    if (inSession && mt && current.phases.armed && now >= mt.pauseAt && !current.phases[MIDDAY_PHASE] && now < this.closeoutAt(closeAt) && !this.closingOut && !this.inflight.has("carried") && !this.inflight.has("midday") && now.getTime() - this.lastMiddayAttempt >= (this.middayAttemptDate === date ? this.middayProgress.gapMs(MIDDAY_RETRY_MS, 60_000, this.middayLastRemaining.length) : 0)) {
      if (this.middayAttemptDate !== date) {
        this.middayAttemptDate = date;
        this.middayAttempts = 0;
        this.middayLastCost = null;
        this.middayNotFlatSince = null;
        this.middayLastRemaining = [];
        this.middayProgress.reset();
      }
      const retry = this.middayAttempts > 0;
      // A retry's cost is estimated from the last try's measured cost, at most CLOSEOUT_RETRY_MOST; it reserves that against the shared
      // budget's minute (P1, down to 20 of Alpaca's remaining). The first try is a first try: never refused, counted.
      const estimate = Math.min(CLOSEOUT_RETRY_MOST, this.middayLastCost ?? CLOSEOUT_RETRY_MOST);
      const res = !this.backgroundReady("midday") ? null : retry ? this.budget.tryReserve("P1", estimate, { fiveSec: false, closeOut: true, label: "mid-day close-out retry" }) : this.budget.first("mid-day close-out");
      if (res instanceof Reservation) {
        this.lastMiddayAttempt = now.getTime();
        // A retry sells at most MIDDAY_RETRY_SYMBOLS positions, in turn (the first retry takes the first ten left, and so on).
        const only = retry ? retrySymbols(this.middayLastRemaining, this.middayAttempts - 1) : null;
        this.middayProgress.started(retry ? this.middayLastRemaining.length : Infinity);
        this.middayAttempts++;
        // Decision B of 2026-11-19 (logging only): when it was due and when it was decided to start it (by the pass, or since 2026-11-20 its timer).
        const timing = { dueAt: retry ? null : mt.pauseAt.toISOString(), triggeredAt: this.d.now().toISOString(), triggeredBy: by };
        if (!this.background("midday", () => withReservation(res, () => this.middayPhase(date, current, mt.pauseAt, retry, only, res, timing), retry ? undefined : "first"))) res.end();
      }
    }
    // The second mid-day pause (Michael's request A of 2026-12-06): exactly the first's tries, guards and budget, with its own counters. The
    // same background name ("midday"), so every guard that stands aside for the first close-out stands aside for this, and the two can never
    // run at once. Its first try first decides whether it runs today (middayPhase2, design point 4). Bounds: a retry at most every
    // MIDDAY_RETRY_MS (longer while nothing sells, at most a minute), each within the shared budget's P1 class, until flat or the regular
    // close-out's time.
    const at2 = this.d.middayCycle === false ? null : secondPauseAt(current);
    if (at2 && this.midday2Due(current, now) && !this.closingOut && !this.inflight.has("carried") && !this.inflight.has("midday") && now.getTime() - this.lastMidday2Attempt >= (this.midday2AttemptDate === date ? this.midday2Progress.gapMs(MIDDAY_RETRY_MS, 60_000, this.midday2LastRemaining.length) : 0)) {
      if (this.midday2AttemptDate !== date) {
        this.midday2AttemptDate = date;
        this.midday2Attempts = 0;
        this.midday2LastCost = null;
        this.midday2NotFlatSince = null;
        this.midday2LastRemaining = [];
        this.midday2Progress.reset();
      }
      const retry = this.midday2Attempts > 0;
      const estimate = Math.min(CLOSEOUT_RETRY_MOST, this.midday2LastCost ?? CLOSEOUT_RETRY_MOST);
      const res = !this.backgroundReady("midday") ? null : retry ? this.budget.tryReserve("P1", estimate, { fiveSec: false, closeOut: true, label: "second mid-day close-out retry" }) : this.budget.first("second mid-day close-out");
      if (res instanceof Reservation) {
        this.lastMidday2Attempt = now.getTime();
        const only = retry ? retrySymbols(this.midday2LastRemaining, this.midday2Attempts - 1) : null;
        this.midday2Progress.started(retry ? this.midday2LastRemaining.length : Infinity);
        this.midday2Attempts++;
        const timing = { dueAt: retry ? null : at2.toISOString(), triggeredAt: this.d.now().toISOString(), triggeredBy: by }; // decision B (logging only)
        if (!this.background("midday", () => withReservation(res, () => this.middayPhase2(date, current, at2, retry, only, res, timing), retry ? undefined : "first"))) res.end();
      }
    }
    // The close-out after the afternoon load window (Michael, 2026-11-12): when the window's 30 minutes are up (or the last entry comes
    // first), entries pause again and the mid-day close-out code sells everything, retried 20 seconds apart (longer while nothing sells, at
    // most a minute; item 3 of 2026-11-13) within the same 60 requests
    // a minute and above the reserve, until flat. Never from the regular close-out time on (that close-out takes over). Its own phase.
    // Michael's request of 2026-11-17 (the window may start again the same day): the close-out's tries and its alert are counted per window
    // (the date and the window's start), so a second window's close-out starts with a first try and can alert again.
    const afternoonKey = `${date}|${afternoonLoadStart(current)?.toISOString() ?? ""}`;
    if (afternoonCloseoutDue && !this.closingOut && !this.inflight.has("carried") && !this.inflight.has("midday") && now.getTime() - this.lastAfternoonAttempt >= (this.afternoonAttemptDate === afternoonKey ? this.afternoonProgress.gapMs(MIDDAY_RETRY_MS, 60_000, this.afternoonLastRemaining.length) : 0)) {
      if (this.afternoonAttemptDate !== afternoonKey) {
        this.afternoonAttemptDate = afternoonKey;
        this.afternoonAttempts = 0;
        this.afternoonLastCost = null;
        this.afternoonLastRemaining = [];
        this.afternoonProgress.reset();
      }
      const retry = this.afternoonAttempts > 0;
      const estimate = Math.min(CLOSEOUT_RETRY_MOST, this.afternoonLastCost ?? CLOSEOUT_RETRY_MOST);
      const res = !this.backgroundReady("midday") ? null : retry ? this.budget.tryReserve("P1", estimate, { fiveSec: false, closeOut: true, label: "afternoon close-out retry" }) : this.budget.first("afternoon close-out");
      if (res instanceof Reservation) {
        this.lastAfternoonAttempt = now.getTime();
        const only = retry ? retrySymbols(this.afternoonLastRemaining, this.afternoonAttempts - 1) : null;
        this.afternoonProgress.started(retry ? this.afternoonLastRemaining.length : Infinity);
        this.afternoonAttempts++;
        // The same background name as the mid-day close-out, so every guard that stands aside for it stands aside for this too.
        const windowStart = afternoonLoadStart(current)?.toISOString() ?? null;
        const timing = { dueAt: retry ? null : (afternoonLoadWindow(current)?.end.toISOString() ?? null), triggeredAt: this.d.now().toISOString(), triggeredBy: by }; // decision B (logging only)
        if (!this.background("midday", () => withReservation(res, () => this.afternoonCloseoutPhase(date, retry, only, res, windowStart, timing), retry ? undefined : "first"))) res.end();
      }
    }
  }

  // The regular close-out's tries (moved here from the pass by Michael's decision of 2026-11-20, unchanged; see startMiddayCloseouts).
  private startRegularCloseout(current: DayRecord, now: Date, date: string, by: "timer" | "pass"): void {
    if (!current.isTradingDay || !current.closeAt) return;
    const closeAt = current.closeAt;
    // Close-out runs until the account is flat (after the close it only reports, it sends nothing; a try from 30 minutes after the close
    // writes the phase), and the heartbeat says "fail" for as long as positions remain.
    // Item 3 of 2026-11-13: before the close the retries come 20 s apart, then 40, then every 60; after the close (it only reports then, and
    // a try from 30 minutes on writes the phase) 5 minutes apart for the first two, then 10, then every 15, until the day ends. No hard end (group 2, round 2
    // of the weekend build): with the database down past the hour, the phase, and with it the daily summary, would never come.
    // Group 1, round 2 of the weekend build: in the last minute before the close the tries come every 20 seconds again (the last chances to
    // get flat before the shares, already without their stops, are held overnight); after the close the waits count the tries since the close.
    const attemptsToday = this.closeoutAttemptDate === date ? this.closeoutAttempts : 0;
    const lastMinute = now >= addMinutes(closeAt, -1);
    const retryMs = now < closeAt ? (lastMinute ? CLOSEOUT_RETRY_MS : retryGapMs(CLOSEOUT_RETRY_MS, attemptsToday, 60_000)) : retryGapMs(5 * 60_000, Math.max(1, this.closeoutAttemptsAfterClose), 15 * 60_000);
    if (now >= this.closeoutAt(closeAt) && !current.phases.closeout && !this.closingOut && now.getTime() - this.lastCloseoutAttempt >= retryMs && this.backgroundReady("closeout")) {
      if (this.closeoutAttemptDate !== date) {
        this.closeoutAttemptDate = date;
        this.closeoutAttempts = 0;
        this.closeoutAttemptsAfterClose = 0;
        this.closeoutLastCost = null;
      }
      const path = this.closeoutAttempts === 0 ? "close-out" : "retry";
      // The redesign of 2026-11-14 (decision 6 with Michael's change B): a retry is class P1 of the shared request budget, reserving its
      // estimated cost (the last try's measured cost, at most CLOSEOUT_RETRY_MOST) against the minute, down to 20 of Alpaca's remaining;
      // from CLOSEOUT_NEVER_REFUSED_MS before the close (2:58 PM Central) it is counted but never refused. Refused, it is not an attempt:
      // the next pass asks again. The first try is a first try (never refused, counted).
      const force = now.getTime() >= closeAt.getTime() - CLOSEOUT_NEVER_REFUSED_MS;
      const res = path === "retry" ? this.budget.tryReserve("P1", Math.min(CLOSEOUT_RETRY_MOST, this.closeoutLastCost ?? CLOSEOUT_RETRY_MOST), { fiveSec: false, force, closeOut: true, label: "close-out retry" }) : this.budget.first("close-out");
      if (res instanceof Reservation) {
        this.lastCloseoutAttempt = now.getTime();
        this.closeoutAttempts++;
        if (now >= closeAt) this.closeoutAttemptsAfterClose++;
        const timing = { dueAt: path === "close-out" ? this.closeoutAt(closeAt).toISOString() : null, triggeredAt: this.d.now().toISOString(), triggeredBy: by }; // decision B (logging only)
        const started = this.background("closeout", () =>
          withReservation(res, async () => {
            try {
              await this.closeoutPhase(date, now >= addMinutes(closeAt, 30), closeAt, path, timing);
            } finally {
              this.closeoutLastCost = res.used;
            }
          }, path === "retry" ? undefined : "first"),
        );
        if (!started) res.end();
      }
    }
  }

  // The order sync, in the background: a sale that takes a while (a liquidation waits for cancels) must never hold up reading
  // Michael's next command. While a close-out is running, and from the close-out time on, the missing-exit check is switched off
  // and nothing is sold here: the close-out alone flattens the account. It is asked again just before each sale, so a close-out
  // that starts meanwhile switches it off. One at a time: a sync already running is never doubled.
  // The redesign of 2026-11-14, part 2: it hands each entry's action to the protection loop and carries on (it never waits on a sale), and
  // asks the loop for wakes instead of a sync brought forward. It is routine work.
  private startSync(dayNow: DayRecord, closeAt: Date): void {
    if (!this.backgroundReady("risk")) return;
    this.lastSync = this.d.now().getTime();
    // Item 1 of 2026-11-16 (group 1, round 1): any full sync that starts after a reconnect is the sync owed for it (never two in a row).
    this.reconnectSyncOwed = false;
    const risk = this.riskDeps();
    const protect = () => this.protectNow(closeAt);
    const streamLive = this.orderStreamLive();
    this.background("risk", async () => {
      // While the daily loss stop is in force its own retry re-sells whatever is still held, inside its request budget; the
      // missing-exit check would otherwise start a liquidation of its own for every such position every 30 seconds (round 8).
      const lossStopped = await this.lossStopInForce(dayNow.tradeDate);
      const synced = await syncOrders(risk, dayNow, { protect: () => !lossStopped && protect(), streamLive, middayOwnsSelling: () => this.middayOwnsSelling, loop: this.loop });
      await this.lostExitsFollowUp(dayNow.tradeDate, synced.unprotected);
      await this.stopCancelFollowUp(dayNow.tradeDate);
      // Entry 240: the flag is read with a bounded wait; not answered in time, the last copy of it counts (an unsaved stop is in it).
      const stop = await this.withinDbWait(this.d.store.getControl<StopFlag>(CONTROL_STOP)).catch(() => this.d.store.lastSeenControl?.<StopFlag>(CONTROL_STOP));
      if (stop?.on) await sweepEntriesWhileStopped(risk, stop);
    });
  }

  // Group 2, round 1 of the redesign (part 2): an action of the loop that threw is logged at error level and alerted, at most once every 5
  // minutes (as a failed "risk" step was before part 2); the loop waits 5 s, doubling to 30 s, before acting on that entry again.
  private protectionActionFailed(id: string, label: string, err: unknown): void {
    const msg = (err as Error)?.message?.slice(0, 150) ?? String(err).slice(0, 150);
    this.lastTickError = `protection (${label}): ${msg}`;
    this.d.log?.("error", "protection_action_failed", { clientOrderId: id, label, error: msg });
    const t = this.d.now().getTime();
    const last = this.lastBackgroundAlert.get("protection");
    if (last === undefined || t - last >= 5 * 60_000) {
      this.lastBackgroundAlert.set("protection", t);
      void this.say("alerts", `Step "protection" failed (${label}): ${msg}`).catch(() => undefined);
    }
  }

  // The list-lag wait is over only when no list-lag wake is left in the loop (one dropped window or a protection look for another entry does
  // not end it while another list-lag look still waits on its floor; group 2, round 2 of part 2): its out-of-room event is then stored
  // afresh next time (part 1, group 2 round 4), and entries stop giving way for it.
  private lagWaitOver(): void {
    for (const w of this.loop.pendingWakes().values()) if (w.kind === "lag") return;
    this.lagWaits = 0;
    this.budget.stopWaiting("list lag recheck");
  }

  // The redesign of 2026-11-14, part 2: one look of the protection loop for the entries that are due: the reads the order sync makes, for
  // those entries only, and their decisions (risk.ts `syncOrders` with `only`). One at a time with the regular sync (both are "risk"); it
  // never resets the regular sync's 10 seconds. A look only for list-lag rechecks runs inside a P2 reservation of its cost (the order list's
  // pages as the last sync read them, the positions, and a lookup per older entry), as in part 1; any other look is routine work, as the
  // sync it replaces was. Without room it waits for room (entries give way meanwhile).
  private async look(ids: ReadonlySet<string>, kind: WakeKind, extraRequests: number, untilMs = Infinity): Promise<{ outcome: "busy" | "done" | "failed" | "idle" } | { outcome: "wait"; retryAt: number }> {
    const s = this.sessionForSync;
    if (!s || this.d.now() >= s.closeAt) return { outcome: "idle" };
    // Group 1, round 1 of part 2: the regular sync (the record of truth, every 10 s) goes first. When it is due, it starts now and the look
    // waits a quarter second (its wakes kept), so looks can never crowd it out.
    if (this.d.now().getTime() - this.lastSync >= SYNC_EVERY_MS) {
      this.startSync(s.day, s.closeAt);
      return { outcome: "busy" };
    }
    if (!this.backgroundReady("risk")) return { outcome: "busy" };
    let res: Reservation | null = null;
    if (kind === "lag") {
      const cost = this.syncMemory.lastListPages + 1 + extraRequests;
      const r = this.budget.tryReserve("P2", cost, { label: "list lag recheck", waitKey: "list lag recheck" });
      if (!(r instanceof Reservation)) {
        // Stored once per wait (the first refusal in a row; group 2, round 3 of part 1); `next` says what comes: the look when there is room,
        // or the regular sync when the 30 s window ends first (the loop then drops it).
        if (++this.lagWaits === 1) this.d.log?.("info", "timed_out_try_out_of_room", { stage: "list lag recheck", cost, why: r.why, roomInMs: r.at - this.d.now().getTime(), next: r.at < untilMs ? "when the budget has room" : "regular sync" });
        // Decision 5 as changed by A (part 1, round 4): entries give way while it waits on its floor, through to its next look (the loop
        // looks again at `retryAt`), never past the latest due lag window's end; a refusal for another reason ends the give-way (the budget).
        if (r.why === "floor") this.budget.extendWait("list lag recheck", Math.min(r.at + 500, untilMs));
        return { outcome: "wait", retryAt: r.at };
      }
      this.lagWaits = 0;
      res = r;
    }
    this.inflight.add("risk");
    try {
      await outsideScope(async () => {
        const risk = this.riskDeps();
        const protect = () => this.protectNow(s.closeAt);
        const lossStopped = await this.lossStopInForce(s.day.tradeDate);
        const run = () => syncOrders(risk, s.day, { protect: () => !lossStopped && protect(), streamLive: this.orderStreamLive(), middayOwnsSelling: () => this.middayOwnsSelling, loop: this.loop, only: ids });
        const synced = res ? await withReservation(res, run) : await run();
        await this.lostExitsFollowUp(s.day.tradeDate, synced.unprotected);
        await this.stopCancelFollowUp(s.day.tradeDate);
      });
      // A protection look may have served list-lag wakes (a lag look's grant already ended its wait): the wait is over if no list-lag wake
      // is left (part 1, group 2 round 4; group 2, round 2 of part 2).
      if (kind !== "lag") this.lagWaitOver();
      return { outcome: "done" };
    } catch (err) {
      this.d.log?.("warn", kind === "lag" ? "list_lag_recheck_failed" : "protection_look_failed", { error: (err as Error).message.slice(0, 120), entries: ids.size, next: "a look again after the loop's wait (1 s, doubling to 10 s)" });
      return { outcome: "failed" };
    } finally {
      res?.end();
      this.inflight.delete("risk");
      // A regular sync that fell due while this look ran (its pass found "risk" held) starts now.
      if (this.d.now().getTime() - this.lastSync >= SYNC_EVERY_MS && this.sessionForSync && this.d.now() < this.sessionForSync.closeAt) this.startSync(this.sessionForSync.day, this.sessionForSync.closeAt);
      // Item 1 of 2026-11-16 (group 1, round 1): a sync owed after a reconnect that came while this look ran starts now.
      else if (this.reconnectSyncOwed) this.syncAfterReconnect();
    }
  }

  // Decision 1 of 2026-11-06: after a sync, an entry reported with both exits lost that the sync neither sold nor found closed (Alpaca's
  // order list may not show the cancel yet) gets another sync shortly: at most 3 more, 0.5, 1 and 2 seconds later. After that the
  // 10 second sync is the backstop, as before.
  private async lostExitsFollowUp(date: string, sold: string[]): Promise<void> {
    if (this.lostExitsPending.size === 0) return;
    const rows = await this.d.store.listOrders(date).catch(() => null);
    const now = this.d.now().getTime();
    for (const [id, p] of [...this.lostExitsPending]) {
      const row = rows?.find((r) => r.clientOrderId === id);
      // The redesign of 2026-11-14, part 2: handled also when the loop is running its action, or it is on the stuck list.
      if (sold.includes(p.symbol) || this.loop.busy(id) || this.syncMemory.stuck.has(id) || !row || row.closedAt || p.tries >= 3 || now - p.at > 10_000) {
        this.lostExitsPending.delete(id);
        continue;
      }
      const wait = [500, 1_000, 2_000][p.tries]!;
      p.tries++;
      this.loop.wake(id, now + wait, "protect");
    }
  }

  // Michael's item 1 of 2026-11-13 (afternoon), the backup: after a sync, a remainder reported by the live update whose entry has no fresh
  // stop yet and is still open gets another sync, at most 3 more, 0.5, 1 and 2 seconds later, within 10 seconds of the report.
  // Michael's change of 2026-11-13 (evening): an entry whose order list any sync saw still showing the stop open (`liveLagTries`) is left
  // to the sync's own quick rechecks, which run inside P2 reservations of the shared request budget, or, after their 30 seconds, to the
  // regular sync; the backup never adds uncharged syncs for it.
  private async stopCancelFollowUp(date: string): Promise<void> {
    if (this.stopCancelPending.size === 0) return;
    const rows = await this.d.store.listOrders(date).catch((err) => {
      this.d.log?.("warn", "stop_cancel_followup_read_failed", { error: (err as Error).message.slice(0, 120), pending: this.stopCancelPending.size });
      return null;
    });
    const now = this.d.now().getTime();
    for (const [id, p] of [...this.stopCancelPending]) {
      const row = rows?.find((r) => r.clientOrderId === id);
      const handled = this.syncMemory.freshStops.has(id) || this.syncMemory.stuck.has(id) || this.syncMemory.liveLagTries.has(id) || this.loop.busy(id);
      if (handled || !row || row.closedAt || p.tries >= 3 || now - p.at > 10_000) {
        this.stopCancelPending.delete(id);
        continue;
      }
      const wait = [500, 1_000, 2_000][p.tries]!;
      p.tries++;
      this.loop.wake(id, now + wait, "protect");
    }
  }

  // Decision 3's measurement: loads the day's saved totals once, settles the sales whose 5 seconds are over, and saves the totals.
  private async stopGapStep(date: string, now: Date): Promise<void> {
    if (this.stopGapDate !== date) {
      if (!this.stopGapRetry.due(now.getTime())) return;
      let saved: StopGapDay | null;
      try {
        saved = await this.d.store.getControl<StopGapDay>(stopGapKey(date));
        this.stopGapRetry.succeeded();
      } catch {
        this.stopGapRetry.failed(now.getTime());
        return; // tried again on the backoff
      }
      this.stopGap.startDay(date, saved);
      this.stopGapDate = date;
    }
    if (this.stopGap.settle(now.getTime()) && !this.stopGapSaving) {
      this.stopGapSaving = true;
      void this.d.store
        .setControl(stopGapKey(date), this.stopGap.saved())
        .catch(() => undefined)
        .finally(() => void (this.stopGapSaving = false));
    }
  }

  // Michael's item 1a of 2026-12-29 (records only): the lowest request budget of the day's session, kept in the database so a restart does not
  // lose it. One read a day, then one save each time the figure falls (at most one a pass), one at a time and never waited on; a failed one
  // is tried again after 5 s, doubling to 60 s, and only until 10 minutes after the close (the caller's own limit).
  private sessionLowStep(date: string, day: DayRecord, now: Date): void {
    const low = this.d.governor.sessionLow;
    if (!low || !day.openAt || !day.closeAt) return;
    low.startDay(date, day.openAt, day.closeAt);
    // Never while the database is not answering: a failed save counts as database trouble (caching-store.ts), and a record must not add to
    // that. The figure stays in memory and is saved once it answers.
    if (this.passDegraded) return;
    if (this.sessionLowBusy || !this.sessionLowRetry.due(now.getTime())) return;
    const save = low.toSave();
    if (!low.needsRead() && !save) return;
    this.sessionLowBusy = true;
    void (save
      ? this.d.store.setControl(sessionLowKey(save.date), save.value).then(() => low.savedOk(save.date, save.value.lowest))
      : this.d.store.getControl<SessionLowSaved>(sessionLowKey(date)).then((saved) => low.loaded(date, saved))
    )
      .then(() => this.sessionLowRetry.succeeded())
      .catch(() => this.sessionLowRetry.failed(this.d.now().getTime()))
      .finally(() => void (this.sessionLowBusy = false));
  }

  // Item 10: one line of statistics a minute, all session.
  private minuteStats(): Record<string, unknown> {
    const frees = this.orderHandler?.takeMinuteFrees() ?? [];
    const writes = this.d.store.takeSoonWriteTimes?.() ?? [];
    const med = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]! : null);
    const shadow = this.shadow;
    this.shadow = [];
    const noEstimate = this.shadowNoEstimate;
    this.shadowNoEstimate = 0;
    const worst = shadow.length ? shadow.reduce((a, b) => (Math.abs(b.diff) > Math.abs(a.diff) ? b : a)) : null;
    const reserve = this.d.governor.takeMinuteReserve?.();
    const raw = this.rawSample;
    this.rawSample = null;
    return {
      ...this.d.governor.stats(),
      tradesLastMinute: this.d.governor.tradesInLastMinute(),
      orderStream: this.orderStreamStats(),
      freesThisMinute: { n: frees.length, medianMs: med(frees), slowestMs: frees.length ? Math.max(...frees) : null },
      databaseCloses: { n: writes.length, medianMs: med(writes), slowestMs: writes.length ? Math.max(...writes) : null },
      entryExpiry: this.entryExpiry.counts,
      // Decision 4 of 2026-11-06: with the read time of the largest gap, the time since the last fill and since the book's quiet read.
      lossStopShadow: shadow.length || noEstimate ? { n: shadow.length, noEstimate, meanDiff: shadow.length ? Math.round((shadow.reduce((a, b) => a + b.diff, 0) / shadow.length) * 100) / 100 : null, maxAbsDiff: worst ? Math.round(Math.abs(worst.diff) * 100) / 100 : null, ...(worst ? { maxAt: new Date(worst.at).toISOString(), maxEstimate: Math.round(worst.estimate * 100) / 100, maxEquity: Math.round(worst.equity * 100) / 100, maxSinceFillMs: worst.sinceFillMs, maxSinceBaseMs: worst.sinceBaseMs } : {}), book: this.shadowLedger.counts } : null,
      // Decision 7 of 2026-11-06: the request reserve's range this minute.
      ...(reserve ? { reserveThisMinute: reserve } : {}),
      viewEveryMs: this.orderStreamLive() ? VIEW_EVERY_MS : VIEW_EVERY_NO_STREAM_MS,
      ...(raw ? { rawUpdate: raw } : {}),
      // The redesign of 2026-11-14, part 1: the shared request budget this minute: requests sent by tag (entries, first tries, P1, P2,
      // routine, and the clock's separate bucket), tries granted and refused (and why), forced (the regular close-out's retry from 2:58), overdrafts, the
      // most budgeted requests in any minute and any 5 seconds (at most 60 and 15 unless forced or overdrawn), and entries refused while a
      // P2 try waited on its floor or (Michael's ruling of 2026-11-17) a stuck sale waited for Alpaca's room (`stuckSaleHolds`,
      // `stuckSaleEntriesRefused`).
      requestBudget: this.budget.takeMinute(),
      // The trailing stop: raises held back this minute, by reason (only on a minute with a tracked position).
      ...(() => {
        const t = this.trail.takeMinute();
        return t ? { stopRaises: t } : {};
      })(),
      // The redesign of 2026-11-14, part 2: the protection loop this minute (looks run, list-lag looks, failed, put off while a sync ran,
      // waited for room, actions started, wakes asked for; wakes pending and actions running now).
      protectionLoop: this.loop.takeMinute(),
    };
  }

  // Michael's request of 2026-12-02 (messaging only): the evening limits post's calendar line, from the calendar answer the session finder
  // already read (no request of its own). Without one, or if building the line fails, the post goes out without it, logged once per day.
  private limitsCalendarNote(day: DayRecord): string | null {
    const cal = this.sessions.calendar();
    try {
      if (!cal) throw new Error("no calendar answer kept");
      return calendarNote(day, cal, this.d.now());
    } catch (err) {
      if (!this.calendarNoteMissed.has(day.tradeDate)) {
        this.calendarNoteMissed.add(day.tradeDate);
        this.d.log?.("warn", "limits_calendar_note_missing", { date: day.tradeDate, why: (err as Error).message.slice(0, 120) });
      }
      return null;
    }
  }

  // Posts the request for the next session once the current session is over, and the review and reminder before
  // an open. Returns today's record (updated if today is the next session).
  private async limitsFlow(now: Date, date: string, today: DayRecord, steps: MorningSteps): Promise<DayRecord> {
    const next = await this.sessions.next(now);
    if (!next) return today;
    if (next.date !== date) {
      // The next session is a later day. Its request goes out once today's session is over and summarized.
      const sessionOn = today.isTradingDay && today.openAt !== null && today.closeAt !== null && now >= today.openAt && now < addMinutes(today.closeAt, 10);
      if (sessionOn) return today;
      const target = await ensureDay(steps, next.date);
      await this.loadNoteIfNeeded(steps, await postLimitsRequest(steps, target), now);
      return today;
    }
    // Today is the next session and has not opened: post the request if the evening one was missed, then the
    // review at open - 60 and the reminder at open - 10.
    let cur = await postLimitsRequest(steps, today);
    cur = await this.loadNoteIfNeeded(steps, cur, now);
    cur = await postMorningReview(steps, cur);
    // Michael's request of 2026-11-27: a mention at 7:45 and 8:15 AM Central while any limit is undecided (messaging only).
    cur = await postUndecidedNudges(steps, cur, this.nudgeTries);
    cur = await postReminderIfNeeded(steps, cur);
    return cur;
  }

  // Once per day record: a request posted before load mode existed (by an older release) did not show the day's mode. Since the
  // speed release (decision 6, "one limits post") no separate note is posted for it: the mode is line 5 of every limits list (the
  // morning review, every limits reply, `limits`), so the day is only marked as shown.
  private async loadNoteIfNeeded(steps: MorningSteps, day: DayRecord, now: Date): Promise<DayRecord> {
    if (!day.isTradingDay || !day.phases.request || day.phases.request === "skipped" || day.phases[LOAD_NOTE_PHASE] || day.status === "lapsed" || !day.openAt || now >= day.openAt) return day;
    return setPhase(steps.store, day.tradeDate, LOAD_NOTE_PHASE, `folded into the limits lists ${now.toISOString()}`);
  }

  // Michael's request of 2026-12-02: the screen skips names whose last close is above the day's largest position, read here when the
  // screen runs (priceCeilingFor: only a decided limit counts; undecided or unreadable means no ceiling, today's behaviour). If Michael
  // changes the limit after the screen (before Armed either way, after Armed tighter only), the list is not screened again; the gate
  // still decides every entry, so a name that gaps above the limit after the screen is refused there as before.
  private async screenOptions(date: string, load: boolean): Promise<{ opts: { load?: boolean; priceCeilingUsd?: number } | undefined; ceiling: ReturnType<typeof priceCeilingFor> }> {
    const day = await this.d.store.getDay(date).catch(() => null);
    const ceiling = priceCeilingFor(day);
    const opts = { ...(load ? { load: true } : {}), ...(ceiling.ceilingUsd !== null ? { priceCeilingUsd: ceiling.ceilingUsd } : {}) };
    return { opts: Object.keys(opts).length > 0 ? opts : undefined, ceiling };
  }

  // One `screen_price_ceiling` row (stored, logging only) for the first screen of each kind each day: the ceiling used and the names
  // skipped for price (an empty list when none), or why there was no ceiling. The afternoon row is logged once its screen returns,
  // whether or not the window's list then goes live. The guard is held in memory: within one run of the worker a second afternoon
  // screen the same day adds no row, but after a restart the next screen of that kind stores a row again.
  private priceCeilingLogged = new Set<string>();
  private logPriceCeiling(date: string, kind: "morning" | "afternoon", load: boolean, ceiling: ReturnType<typeof priceCeilingFor>, skipped: LiveListResult["skippedForPrice"]): void {
    const key = `${date}:${kind}`;
    if (this.priceCeilingLogged.has(key)) return;
    this.priceCeilingLogged.add(key);
    if (ceiling.ceilingUsd === null) this.d.log?.("info", "screen_price_ceiling", { date, kind, load, ceilingUsd: null, why: ceiling.why });
    else this.d.log?.("info", "screen_price_ceiling", { date, kind, load, ceilingUsd: ceiling.ceilingUsd, skipped: skipped ?? [] });
  }

  private async screenPhase(date: string, load = false): Promise<void> {
    const startedMs = this.d.now().getTime();
    const { opts, ceiling } = await this.screenOptions(date, load);
    const { symbols: list, names, skippedForPrice } = await this.d.buildLiveList(opts);
    await this.d.store.updateDay(date, { liveList: list });
    await this.d.store.setControl(`live_names:${date}`, names).catch(() => undefined);
    await setPhase(this.d.store, date, "screen", this.d.now().toISOString());
    // Item 4 of 2026-11-13 (logging only, stored): how long the screen took, so each morning measures it against the 10 minutes to "Armed".
    this.d.log?.("info", "screen_done", { load, symbols: list.length, durationMs: this.d.now().getTime() - startedMs });
    this.logPriceCeiling(date, "morning", load, ceiling, skippedForPrice);
    const skipLine = priceSkipLine(skippedForPrice?.length ?? 0, ceiling.ceilingUsd);
    await this.say("trading", list.length > 0 ? listPost({ title: load ? "Today's list, a load day (cheap, heavily traded)" : "Today's list", rows: list.map((symbol) => ({ symbol })), notes: [skipLine] }) : `**Today's list is empty** (nothing passed the screen)\n${skipLine ? `${skipLine}\n` : ""}${PAPER_ONLY}`);
  }

  // Keeps the cached broker view fresh while the session runs: account and positions every 10 seconds while the live order updates
  // are connected (they keep the positions current in between), every 5 seconds while they are not (2 requests); settings and clock
  // every 30 seconds. Skipped while Alpaca's request budget is down to the safety reserve.
  private async refreshView(now: Date, date: string): Promise<void> {
    const t = now.getTime();
    try {
      // By the view's own age, so a read made earlier in the pass (the carried-position scan) is not repeated.
      if (this.view.fastAgeMs() >= (this.orderStreamLive() ? VIEW_EVERY_MS : VIEW_EVERY_NO_STREAM_MS) - 500 && this.d.governor.canSpend()) {
        const readFrom = this.d.now().getTime();
        await this.view.refreshFast();
        this.shadowRebase(readFrom, this.d.now().getTime());
        this.noteStall((s) => s.viewOk(date, this.d.now().getTime()));
      }
      // Decision 7 (2026-11-06): the request reserve follows the symbols open (held, or with an entry working). The gate counts them
      // before each entry; this keeps the count current as positions close.
      const positions = this.view.cachedPositions();
      if (positions) {
        // Michael's approval C of 2026-11-12: the index's still-working set (the same one the sync and the gate read), not the full list.
        const working = await dayOrderIndex(this.d.store, date).then((i) => i.active()).catch(() => null);
        if (working) this.d.governor.setOpenSymbols(new Set([...positions.map((p) => p.symbol), ...working.map((o) => o.symbol)]).size);
      }
      if (t - this.lastViewSlow >= 30_000) {
        this.lastViewSlow = t;
        await Promise.all([this.view.refreshConfig(), this.view.refreshClock()]);
      }
    } catch (err) {
      this.lastTickError = `broker view: ${(err as Error).message.slice(0, 120)}`;
      this.noteStall((s) => s.viewFailed(date, this.d.now().getTime(), (err as Error).message));
      if (t - this.lastViewError >= 5 * 60_000) {
        this.lastViewError = t;
        await this.say("alerts", `I could not refresh my view of the account (${(err as Error).message.slice(0, 100)}). Entries are refused while it is stale; I keep trying.`);
      }
    }
  }

  private startStream(day: DayRecord, symbols: string[]): void {
    this.streamDate = day.tradeDate;
    // A load day: the churn rules apply while its window is on (read from the latest copy of the day, so `load off` takes effect).
    this.strategy = this.makeStrategy(day, symbols);
    this.stream = this.d.makeStream(symbols, (t) => this.onTrade(t));
    this.stream.start();
    this.d.log?.("info", "stream_started", { symbols: symbols.length });
  }

  // The churn rules apply while a load window is on: a load day's morning window, or the afternoon load window (Michael, 2026-11-11),
  // read from the latest copy of the day, so `load off` and `load afternoon` take effect. On a normal day without `load afternoon`,
  // inLoadWindow is always false, so the placeholder behaves exactly as before.
  private makeStrategy(day: DayRecord, symbols: string[]): BusyPlaceholder {
    // Michael's request of 2026-11-18: the afternoon load window's own stop and take-profit, read from the same latest copy of the day.
    const latest = () => (this.lastDay?.tradeDate === day.tradeDate ? this.lastDay : day);
    const td = this.turnDownFor(day, symbols);
    return new BusyPlaceholder(symbols, { loadActive: (t) => inLoadWindow(latest(), t), loadExits: (t) => loadExitsAt(latest(), t), normalExits: (t) => bracketAt(latest(), t), uncappedTake: (t) => uncappedTakeAt(latest(), t), cappedEntry: (t, price) => cappedEntryAt(latest(), t, price), ...(td ? { turnDown: td } : {}) });
  }

  // ---------------- piece 4: "turns down" ----------------

  private turnDownState: { date: string; state: TurnDownState | null } | null = null;

  // The strategy's turn-down option: only with the after-open list on, on a normal day, for the very list the stored state was written for.
  private turnDownFor(day: DayRecord, symbols: string[]): { refs: Map<string, number>; pct: number; already: string[]; onTurn: (symbol: string, price: number, ref: number, at: Date) => void } | null {
    if (!this.listMode(day)) return null;
    const c = this.turnDownState;
    if (!c || c.date !== day.tradeDate || !c.state || !sameList(c.state.list, symbols)) return null;
    const st = c.state;
    return {
      refs: new Map(Object.entries(st.refs)),
      pct: st.pct,
      already: Object.keys(st.turned),
      onTurn: (symbol, price, ref, at) => {
        st.turned[symbol] = at.toISOString();
        this.d.log?.("info", "turned_down", { date: day.tradeDate, symbol, price, ref, pct: st.pct, downPct: Math.round(((ref - price) / ref) * 10_000) / 100, at: at.toISOString() });
        // Kept for a restart; never waited on (the stream's path), a failed write only logged.
        void this.writeTurnDown(day.tradeDate, st);
      },
    };
  }

  // One write chain per day: each write runs after the one before has finished and writes the state as it is then, so a later write can
  // never be overtaken by an older copy. No retry (a failed write is logged; the next turn or switch writes the whole state again).
  private turnDownChain: { date: string; tail: Promise<void> } | null = null;
  private writeTurnDown(date: string, value: unknown): Promise<void> {
    const prev = this.turnDownChain?.date === date ? this.turnDownChain.tail : Promise.resolve();
    const tail = prev.then(() => this.d.store.setControl(TURN_DOWN_CONTROL(date), this.turnDownState?.date === date && this.turnDownState.state ? this.turnDownState.state : value)).then(
      () => undefined,
      (err: Error) => this.d.log?.("error", "turn_down_write_failed", { date, error: String(err?.message ?? err).slice(0, 160) }),
    );
    this.turnDownChain = { date, tail };
    return tail;
  }

  // A later list (the pause re-screen, the afternoon load window) ends the list step's turn-down: at once in memory (no wait, called in the
  // switch), and the stored state marked superseded on the chain, so a restart does not bring it back.
  private dropTurnDown(date: string, by: "rescreen" | "load_afternoon"): void {
    if (this.turnDownState?.date !== date || !this.turnDownState.state) {
      if (this.turnDownState?.date !== date) this.turnDownState = { date, state: null };
      return;
    }
    this.turnDownState = { date, state: null };
    this.d.log?.("info", "turn_down_ended", { date, by });
    void this.writeTurnDown(date, { superseded: by, at: this.d.now().toISOString() });
  }

  // A marked list taken over after a restart (piece 3 fix (c), Michael's answer 3 of 2026-12-13, evening): the turn-down state written for this
  // very list, from memory when the pass has read it (the same object, so a name turned since is kept), otherwise read now. Null when none is
  // stored for this list. A failed read throws (the list step's bounded tries).
  private async storedTurnDownFor(date: string, list: readonly string[]): Promise<TurnDownState | null> {
    if (this.turnDownState?.date === date) return this.turnDownState.state && sameList(this.turnDownState.state.list, list) ? this.turnDownState.state : null;
    const state = parseTurnDownState(await this.d.store.getControl<unknown>(TURN_DOWN_CONTROL(date)));
    return state && sameList(state.list, list) ? state : null;
  }

  // After a restart: the stored turn-down state for today, read once before the stream starts. A failed read leaves turn-down off for that
  // list (logged); entries are still checked by every other rule.
  private async ensureTurnDown(date: string): Promise<void> {
    if (this.turnDownState?.date === date) return;
    try {
      const v = await this.d.store.getControl<unknown>(TURN_DOWN_CONTROL(date));
      const day = this.lastDay?.tradeDate === date ? this.lastDay : await this.d.store.getDay(date);
      const later = Boolean(day && laterListOn(day, afternoonLoadStart(day) !== null));
      // Piece 5: the stored state applies only if the list in force wrote it (the list step's, or a pause list from its window).
      const parsed = parseTurnDownState(v);
      const by = day ? latestListBy(day, afternoonLoadStart(day) !== null) : null;
      const state = parsed && by && parsed.by === by ? parsed : null;
      this.turnDownState = { date, state };
      // Round 1, N2: the list step wrote a list but no usable state is stored (its write failed, or the row is malformed): turn-down is off for it.
      // Round 2 note R2-1: a superseded mark is not a lost state (a later list switched in before its day phase was written).
      if (!later && !state && !isSuperseded(v) && String(day?.phases[LIST_TIME_PHASE] ?? "").includes("|done|")) this.d.log?.("warn", "turn_down_state_missing", { date });
    } catch (err) {
      this.d.log?.("warn", "turn_down_read_failed", { date, error: String((err as Error)?.message ?? err).slice(0, 160) });
    }
  }

  // `load afternoon` on a normal morning (Michael's standing requirement of 2026-11-11): the command has checked every condition and
  // starts this. The screen runs in the background (it can take minutes); the window itself is decided later (see pass). False if one
  // is already running for today.
  // `exits`: the stop and take-profit given with this `load afternoon` (Michael's request of 2026-11-18), carried to the window's start.
  private afternoonScreenState: { date: string; route: "pause" | "stop"; exits?: LoadExits; state: "running" | "ready" | "cancelled"; readyAt: number; switched?: boolean; result?: { switched: boolean; list: string[]; route: "pause" | "stop"; exits?: LoadExits } } | null = null;
  private lastPollStartedAt = -Infinity;
  private startAfternoonScreen(date: string, route: "pause" | "stop" = "pause", exits?: LoadExits): boolean | "finishing" {
    // Fix of 2026-11-12 (round 3, group 2): a cancelled screen still running is told apart from one that is live, so the reply can ask
    // Michael to send the command again instead of saying "already running" with nothing to follow.
    if (this.inflight.has("afternoon-screen")) return this.afternoonScreenState === null || this.afternoonScreenState.state === "cancelled" ? "finishing" : false;
    if (this.afternoonScreenState?.date === date && this.afternoonScreenState.state !== "cancelled") return false;
    const mine = { date, route, ...(exits ? { exits: { ...exits } } : {}), state: "running" as "running" | "ready" | "cancelled", readyAt: 0 } as NonNullable<Worker["afternoonScreenState"]>;
    this.afternoonScreenState = mine;
    this.background("afternoon-screen", async () => {
      try {
        const result = await this.afternoonLoadList(date, () => mine.state === "cancelled", () => void (mine.switched = true), route);
        if (result === null || mine.state === "cancelled") return; // cancelled by a command: it said so
        mine.state = "ready";
        mine.readyAt = this.d.now().getTime();
        mine.result = { ...result, route, ...(mine.exits ? { exits: mine.exits } : {}) };
      } catch (err) {
        if (this.afternoonScreenState === mine) this.afternoonScreenState = null;
        if (mine.state === "cancelled") return;
        const why = (err as Error).message.slice(0, 200).replace(/\.$/, "");
        this.d.log?.("info", "load_afternoon_failed", { error: why });
        const stopNow = await this.d.store.getControl<StopFlag>(CONTROL_STOP).catch(() => null);
        // `undefined` when the pause cannot be read: the tail is then neutral (never "Still paused" after "no longer paused").
        const pauseNow = await this.pauseNowFor(date).catch(() => undefined);
        const dayNow = await this.d.store.getDay(date).catch(() => null);
        const timesNow = dayNow ? middayTimes(dayNow) : null;
        const tail = afternoonFailureTail(stopNow, pauseNow, why, timesNow !== null && this.d.now() >= timesNow.lastEntryAt);
        // Labelled as finishAfternoonLoad's line is (Michael's messaging cleanup of 2026-12-21).
        await this.say("commands", replyLine({ kind: "refused", text: `Afternoon load window not started: ${why}.${tail ? ` ${tail}` : ""}` }, "load afternoon", false));
      }
    });
    return true;
  }

  // A `stop`, `flatten` or `go` while the screen is running or done but not decided: the pending window is cancelled for good (the
  // finished screen then changes nothing). True if one was pending.
  // "switched" when the screen had already switched the live list to the cheap names (they then stay live; the reply says so).
  private cancelAfternoonScreen(date: string): boolean | "switched" {
    const st = this.afternoonScreenState;
    if (!st || st.date !== date || st.state === "cancelled") return false;
    st.state = "cancelled";
    this.d.log?.("info", "load_afternoon_cancelled", { date, switched: Boolean(st.switched) });
    return st.switched ? "switched" : true;
  }

  // The screen and the feed switch for `load afternoon`. On a load day the cheap list is already live. Otherwise the cheap-symbol
  // screen runs and the price feed switches to its 30 names on the same connection. Throws if the screen fails or finds nothing.
  // Returns null (and changes nothing) if the window was cancelled while the screen ran; throws if, when it finishes, its route no longer
  // holds (the pause route: the pause on with no stop; the stop route, ruling E of 2026-11-12: Michael's own stop still on): the list
  // and the feed switch only while nothing trades.
  // The current pause's record (2026-12-06, design point 7: `load afternoon` is accepted with either pause on, so its screen switches the list
  // while either is on): the pause that is on, else the second once started, else the first (currentPause).
  private async pauseNowFor(date: string) {
    return currentPause(await readPause(this.d.store, date), await readPause2(this.d.store, date)).pause;
  }

  private async afternoonLoadList(date: string, cancelled: () => boolean = () => false, onSwitched: () => void = () => undefined, route: "pause" | "stop" = "pause"): Promise<{ switched: boolean; list: string[] } | null> {
    const day = await this.d.store.getDay(date);
    if (!day) throw new Error("no day record for today");
    if (isLoadDay(day)) return { switched: false, list: day.liveList ?? [] };
    // Michael's request of 2026-12-02, the same rule: the cheap band (LOAD_SCREEN, at most 35 dollars) is already under the smallest
    // largest position Michael can set (50), so the ceiling changes nothing here in practice and the post carries no skip line.
    const ceiling = priceCeilingFor(day);
    const { symbols: list, names, skippedForPrice } = await this.d.buildLiveList({ load: true, ...(ceiling.ceilingUsd !== null ? { priceCeilingUsd: ceiling.ceilingUsd } : {}) });
    this.logPriceCeiling(date, "afternoon", true, ceiling, skippedForPrice);
    if (cancelled()) return null;
    if (list.length === 0) throw new Error("the cheap-symbol screen found no names");
    const pauseNow = await this.pauseNowFor(date);
    const stopNow = await this.d.store.getControl<StopFlag>(CONTROL_STOP);
    if (cancelled()) return null;
    if (!switchAllowed(pauseNow, stopNow, route)) {
      this.d.log?.("info", "load_afternoon_not_switched", { pause: Boolean(pauseNow?.on), stop: Boolean(stopNow?.on) });
      throw new Error(`${notSwitchedWhy(pauseNow, stopNow, route)}, so the live list was not changed`);
    }
    // Fix of 2026-11-12 (group 1, round 3, probes G and H): a `go` or `stop` handled while these writes are in flight must still win. The
    // old list and names are kept; after the writes the cancel, the pause and the stop are read again, and if any changed the old list
    // is written back and nothing else changes (no strategy or feed switch, no post). From the last check to the switch in memory
    // there is no wait, so nothing can slip in between. Group 1, round 1 of 2026-11-12: any error from the first list write on (a
    // failed write, a failed read after it) is handled the same way: logged, the old list written back once, and if that write-back
    // fails, an alert, because a restart that day would start the feed from the stored list. This runs when the window was cancelled too.
    const oldList = day.liveList ?? [];
    const oldNames = await this.d.store.getControl<Record<string, string>>(`live_names:${date}`).catch(() => null);
    let restored = false;
    let restoreFailed = false;
    const putBack = async (why: string): Promise<void> => {
      restored = true;
      try {
        const back = await this.d.store.updateDay(date, { liveList: oldList });
        if (oldNames !== null) await this.d.store.setControl(`live_names:${date}`, oldNames).catch(() => undefined);
        this.lastDay = back;
        this.d.log?.("info", "load_afternoon_list_restored", { why });
      } catch (err) {
        restoreFailed = true;
        this.d.log?.("error", "load_afternoon_restore_failed", { why, error: (err as Error).message.slice(0, 160) });
        await this.say("alerts", `Afternoon load window: I could not put the live list back after the window did not start (${why}). The names trading now are unchanged, but the stored live list may still be the cheap names, and a restart would trade them. Send \`status\`; if its live list shows the cheap names, tell the builder before any restart or deploy.\n${PAPER_ONLY}`).catch(() => undefined);
      }
    };
    let updated: DayRecord;
    try {
      updated = await this.d.store.updateDay(date, { liveList: list });
      await this.d.store.setControl(`live_names:${date}`, names).catch(() => undefined);
      const pauseAfter = await this.pauseNowFor(date);
      const stopAfter = await this.d.store.getControl<StopFlag>(CONTROL_STOP);
      if (cancelled() || !switchAllowed(pauseAfter, stopAfter, route)) {
        const why = cancelled() ? "cancelled by a command" : notSwitchedWhy(pauseAfter, stopAfter, route);
        await putBack(why);
        if (cancelled()) return null;
        // Group 2, round 1 of 2026-11-12: "the live list was not changed" only when the write-back worked; otherwise the stored list
        // may still be the cheap names (the alert says so).
        const after = restoreFailed ? "; the names trading are unchanged, but the stored live list could not be put back (see the alert in alerts)" : ", so the live list was not changed";
        throw new Error(`${why}${after}`);
      }
    } catch (err) {
      if (!restored) {
        this.d.log?.("error", "load_afternoon_write_failed", { error: (err as Error).message.slice(0, 160) });
        await putBack(`an error: ${(err as Error).message.slice(0, 80)}`);
      }
      throw err;
    }
    // No await from here to the end of the switch.
    this.lastDay = updated;
    this.dropTurnDown(date, "load_afternoon");
    if (this.stream && this.streamDate === date) {
      this.strategy = this.makeStrategy(updated, list);
      if (this.stream.setSymbols) this.stream.setSymbols(list);
      else {
        this.endStream();
        this.startStream(updated, list);
      }
    }
    onSwitched();
    await this.clearListHold(date, "load_afternoon", list.length);
    this.d.log?.("info", "afternoon_load_list", { symbols: list.length });
    // Group 1, round 1 of 2026-11-12 (wording): the post does not promise the window, since a `stop`, `flatten` or `go` before the
    // decision cancels it and leaves these names live.
    await this.say("trading", listPost({ title: "Afternoon load window list (cheap, heavily traded)", rows: list.map((symbol) => ({ symbol })), notes: ["- The window starts only after I check again that the account is flat and paused", "- A `stop`, `flatten` or `go` before then cancels it, and these names stay live under today's normal limits"] }));
    return { switched: true, list };
  }

  // THE RE-SCREEN AT EACH MID-DAY PAUSE (Michael's request A of 2026-12-06; rescreen.ts). Run from the pass, in session on an armed day: once a
  // pause's close-out has finished flat (the second's once it is flat, else the first's), and while that pause is still on, at most once per
  // pause (its day phase keeps the outcome). Bounds (Michael's standing rule of 2026-11-13): at most RESCREEN_MOST_TRIES tries in all, the
  // second 30 s and the third 60 s after the one before (RESCREEN_RETRY_WAITS_MS), each only while the pause is still on and the account flat.
  private rescreenTry: { date: string; n: PauseNo; tries: number; nextAt: number; alerted: boolean; lastError?: string } | null = null;
  private async rescreenStep(day: DayRecord, now: Date, date: string): Promise<void> {
    if (this.d.middayCycle === false || !this.backgroundReady("rescreen")) return;
    // Michael's answer 4 of 2026-12-13 (evening): after an empty or failed first pause list (pause-list mode only), the first pause stays on
    // and, at the second pause's time, the list for the session after it is built from the second window (session 2's list, held by pause 1),
    // posted, and the pause still waits for Michael's `go`.
    const at2 = secondPauseAt(day);
    const heldLater = this.pauseListMode(day) && middayFlat(day) && heldForSecondTime(day, { afternoonStarted: afternoonLoadStart(day) !== null }) && !day.phases[rescreenPhase(2)] && at2 !== null && now >= at2;
    const n: PauseNo | null = midday2Flat(day) && !day.phases[rescreenPhase(2)] ? 2 : middayFlat(day) && !day.phases[rescreenPhase(1)] && !day.phases[MIDDAY2_PHASE] ? 1 : heldLater ? 2 : null;
    // The pause that is on while this list is built: pause 1 for the list built at the second pause's time after an empty first list.
    const heldBy: PauseNo = heldLater && n === 2 && !midday2Flat(day) ? 1 : (n ?? 1);
    if (n === null || this.rescreenEnded.has(`${date}:${n}`)) return;
    const prior = this.rescreenTry?.date === date && this.rescreenTry.n === n ? this.rescreenTry : null;
    const skip = async (why: string, extra: Record<string, unknown> = {}): Promise<void> => {
      this.rescreenTry = null;
      this.d.log?.("info", "rescreen_skipped", { date, pause: n, why, ...extra });
      await this.markRescreen(date, n, rescreenValue("skipped", this.d.now(), why));
    };
    // Rounds 2 and 3 (G2-2): once a try has failed (its alert already posted), every reason the next try does not come is worded as such
    // ("failed once, then ... before the next try"), never "did not run". Wording and records only: each check below stops the re-screen
    // exactly as before.
    const endWith = (why: string, then: string): Promise<void> => (prior && prior.tries > 0 ? skip(rescreenFailedThen(prior.tries, prior.lastError ?? "", then), { afterFailedTries: prior.tries }) : skip(why));
    // CC's choice (c) of 2026-12-06 (builder's reading, for Michael to confirm): a load day keeps its 30-name list all day.
    if (isLoadDay(day)) return endWith("a load day keeps its 30-name list all day", RESCREEN_THEN_LOAD_DAY);
    if (afternoonLoadStart(day) || this.afternoonScreenState?.date === date || this.inflight.has("afternoon-screen")) return endWith(RESCREEN_WINDOW_ASKED, RESCREEN_THEN_WINDOW);
    const pause = await readPause(this.d.store, date, heldBy);
    // Answer 4's list is only for a first pause still on; once it has ended (a deploy, `load afternoon`), the second pause's own rules apply.
    if (!pause?.on && heldBy !== n) return;
    if (!pause?.on) {
      // Piece 5: in pause-list mode the session then has no list: the hold for this pause is written if its write at the flat mark failed
      // (point c: else the morning's list would keep trading into this session), and the stream ends with the day's list emptied.
      if (this.pauseListMode(day)) {
        if (!day.phases[holdPhase(n)]) await this.writePauseHold(date, n);
        await this.noPauseList(date);
      }
      return endWith("trading resumed before it could run", RESCREEN_THEN_RESUMED);
    }
    const mt = middayTimes(day);
    if (!mt || now >= mt.lastEntryAt) return endWith("no entries are left today", RESCREEN_THEN_NO_ENTRIES);
    const state = prior ?? { date, n, tries: 0, nextAt: 0, alerted: false };
    if (now.getTime() < state.nextAt) return;
    this.rescreenTry = state;
    state.tries++;
    this.background("rescreen", () => (this.pauseListMode(day) ? this.pauseListPhase(date, n, state, heldBy) : this.rescreenPhase(date, n, state)));
  }

  // Design point 4 of 2026-12-06: on a day an afternoon load window was started before the second pause's time, the second pause does not
  // run (midday2Due is false, so its close-out never starts); this writes that once, at the second pause's time (a `midday2_skipped` row and
  // the day phase `midday2Skipped`, which the summary reports). Records only: it sells, pauses and sends nothing. A window started during
  // the second pause (its record already started) is not a skip.
  private async recordSecondPauseAfterAfternoon(day: DayRecord, now: Date, date: string): Promise<void> {
    const at2 = this.d.middayCycle === false ? null : secondPauseAt(day);
    if (!at2 || now < at2 || !afternoonLoadStart(day) || day.phases[MIDDAY2_PHASE] || day.phases[MIDDAY2_SKIPPED_PHASE] || this.midday2SkippedDate === date) return;
    if ((await readPause2(this.d.store, date))?.since) return;
    const why = secondPauseSkipWhy({ p1: null, afternoonStarted: true })!;
    this.midday2SkippedDate = date;
    this.d.log?.("info", "midday2_skipped", { date, why, pauseAt: at2.toISOString() });
    const written = await setPhase(this.d.store, date, MIDDAY2_SKIPPED_PHASE, why);
    if (this.lastDay?.tradeDate === date) this.lastDay = written;
  }

  // The outcome is held in memory first, so a failed write of its day phase can never start the same pause's re-screen again in this process.
  private readonly rescreenEnded = new Set<string>();
  private async markRescreen(date: string, n: PauseNo, value: string): Promise<void> {
    this.rescreenEnded.add(`${date}:${n}`);
    // A failed write is logged and changes nothing else: it is never counted as a failed screen (no alert, no further try), and this
    // process's memory above still stops a second run; after a restart the run log has the outcome's row.
    try {
      const written = await setPhase(this.d.store, date, rescreenPhase(n), value);
      if (this.lastDay?.tradeDate === date) this.lastDay = written;
    } catch (err) {
      this.d.log?.("error", "rescreen_phase_write_failed", { date, pause: n, outcome: value.split("|")[0], error: (err as Error).message.slice(0, 160) });
    }
  }

  // Why the re-screen must not switch the list now, or null: the pause no longer on, an afternoon load window asked for (its screen then
  // decides the list, and the two never switch over each other), or (with `alpaca`) Alpaca showing a position or an open order.
  // Round 2 of 2026-12-06 (G1-5): the pause is read last, after every other wait, and the afternoon window's in-memory marks are looked at
  // again after it with no wait between, so nothing that ends the pause or asks for a window during the other reads is missed; the caller
  // switches with no wait after this returns.
  private async rescreenBlocked(date: string, n: PauseNo, alpaca: boolean): Promise<string | null> {
    const day = await this.d.store.getDay(date);
    if (afternoonLoadStart(day) || this.afternoonScreenState?.date === date || this.inflight.has("afternoon-screen")) return RESCREEN_WINDOW_ASKED;
    if (alpaca) {
      const positions = (await this.d.broker.listPositions()).length;
      const open = (await this.d.broker.listOrders("open", undefined, "the mid-day re-screen's check that the account is flat")).length;
      if (positions !== 0 || open !== 0) return `Alpaca shows ${positions} position(s) and ${open} open order(s), so the account is not flat`;
    }
    const pause = await readPause(this.d.store, date, n);
    if (!pause?.on) return "the pause ended meanwhile";
    if (this.afternoonScreenState?.date === date || this.inflight.has("afternoon-screen")) return RESCREEN_WINDOW_ASKED;
    return null;
  }

  // One try: the 8:15 screen again (screenOptions as on a normal day: the day's price ceiling, the normal-day list size in buildLiveList), then
  // the switch by the afternoon switch's steps (check, write the list first, check again, switch with no wait, the old list written back on
  // any failure). A failure keeps the current list, alerts once, and leaves the next try to rescreenStep (at most twice more).
  private async rescreenPhase(date: string, n: PauseNo, state: { tries: number; nextAt: number; alerted: boolean; lastError?: string }): Promise<void> {
    const screenAt = this.d.now();
    // Rounds 2 and 3 (G2-2): the screen ran but the list was not switched, whatever the reason (the afternoon load window asked for while it
    // ran included): stored as "notswitched" (worded "ran but did not switch the list"); the run-log row stays `rescreen_skipped`, with
    // `ran: true`.
    const notSwitched = async (why: string): Promise<void> => {
      this.rescreenTry = null;
      this.d.log?.("info", "rescreen_skipped", { date, pause: n, why, ran: true });
      await this.markRescreen(date, n, rescreenValue("notswitched", this.d.now(), why));
    };
    try {
      const { opts, ceiling } = await this.screenOptions(date, false);
      const r = await this.d.buildLiveList(opts);
      const list = r.symbols;
      if (list.length === 0) throw new Error("the screen found no names");
      const blocked = await this.rescreenBlocked(date, n, true);
      if (blocked) {
        await notSwitched(blocked);
        return;
      }
      const day = await this.d.store.getDay(date);
      if (!day) throw new Error("no day record for today");
      const oldList = day.liveList ?? [];
      const oldNames = await this.d.store.getControl<Record<string, string>>(`live_names:${date}`).catch(() => null);
      let restored = false;
      const putBack = async (why: string): Promise<void> => {
        restored = true;
        try {
          const back = await this.d.store.updateDay(date, { liveList: oldList });
          if (oldNames !== null) await this.d.store.setControl(`live_names:${date}`, oldNames).catch(() => undefined);
          this.lastDay = back;
          this.d.log?.("info", "rescreen_list_restored", { date, pause: n, why });
        } catch (err) {
          this.d.log?.("error", "rescreen_restore_failed", { date, pause: n, why, error: (err as Error).message.slice(0, 160) });
          await this.say("alerts", `Re-screen at ${pauseName(n)}: I could not put the live list back after it did not switch (${why}). The names trading now are unchanged, but the stored live list may be the new names, and a restart would trade them. Send \`status\`; tell the builder before any restart or deploy.\n${PAPER_ONLY}`).catch(() => undefined);
        }
      };
      let updated: DayRecord;
      try {
        updated = await this.d.store.updateDay(date, { liveList: list });
        await this.d.store.setControl(`live_names:${date}`, r.names).catch(() => undefined);
        const why = await this.rescreenBlocked(date, n, false);
        if (why) {
          await putBack(why);
          await notSwitched(why);
          return;
        }
      } catch (err) {
        if (!restored) await putBack(`an error: ${(err as Error).message.slice(0, 80)}`);
        throw err;
      }
      // No await from here to the end of the switch.
      this.lastDay = updated;
      this.dropTurnDown(date, "rescreen");
      if (this.stream && this.streamDate === date) {
        this.strategy = this.makeStrategy(updated, list);
        if (this.stream.setSymbols) this.stream.setSymbols(list);
        else {
          this.endStream();
          this.startStream(updated, list);
        }
      }
      this.rescreenTry = null;
      await this.clearListHold(date, "rescreen", list.length);
      const change = listChange(oldList, list);
      this.d.log?.("info", "rescreen_done", { date, pause: n, size: list.length, in: change.in, out: change.out, screenAt: screenAt.toISOString(), durationMs: this.d.now().getTime() - screenAt.getTime(), newestBarDate: r.newestBarDate ?? null, ceilingUsd: ceiling.ceilingUsd, ...(ceiling.ceilingUsd === null ? { why: ceiling.why } : {}), skipped: r.skippedForPrice ?? [], tries: state.tries });
      await this.markRescreen(date, n, rescreenValue("done", this.d.now(), String(list.length)));
      const skipLine = priceSkipLine(r.skippedForPrice?.length ?? 0, ceiling.ceilingUsd);
      // Group 2, round 1 note: the post says whether the names changed.
      await this.say("trading", listPost({ title: `Session ${n + 1} list, re-screened on the daily bars`, rows: list.map((symbol) => ({ symbol })), foot: [changeWords(change)], notes: [skipLine] }));
    } catch (err) {
      const why = (err as Error).message.slice(0, 150).replace(/\.$/, "");
      const final = state.tries >= RESCREEN_MOST_TRIES;
      state.lastError = why;
      this.d.log?.("info", "rescreen_failed", { date, pause: n, try: state.tries, final, error: why, screenAt: screenAt.toISOString() });
      if (!state.alerted) {
        state.alerted = true;
        await this.say("alerts", `Re-screen at ${pauseName(n)} failed (${why}). The current live list stays. I try again at most twice (30 seconds, then 60 seconds later), only while flat and paused.\n${PAPER_ONLY}`).catch(() => undefined);
      }
      if (final) {
        this.rescreenTry = null;
        await this.markRescreen(date, n, rescreenValue("failed", this.d.now(), why));
      } else state.nextAt = this.d.now().getTime() + RESCREEN_RETRY_WAITS_MS[state.tries - 1]!;
    }
  }

  // ---------------- piece 5: the pause lists from each pause window (pause-list.ts) ----------------

  // Only with the after-open list on, on a normal day, with the pause watches given (main.ts gives them with the open watch). Otherwise the
  // pauses keep today's daily-bar re-screen unchanged.
  private pauseListMode(day: DayRecord): boolean {
    return this.listMode(day) && Boolean(this.d.pauseWatch);
  }

  private trendPreset() {
    return PRESETS.find((p) => p.name === this.d.settings.trendPreset) ?? PRESETS[0]!;
  }

  private pauseWindowFor(day: DayRecord, n: PauseNo): PauseWindow | null {
    if (this.d.middayCycle === false) return null;
    const at = n === 1 ? (middayTimes(day)?.pauseAt ?? null) : secondPauseAt(day);
    return at ? pauseWindow(at, this.trendPreset()) : null;
  }

  // Each pass: each pause window's reads, from its start to its last read (30 s before the pause; none started later than 25 s before it),
  // never waited on (the watch starts its own
  // rounds in the background, never while a close-out is near or a sale runs). Not after an afternoon load window started (its own list
  // stands; piece 7 waits for Michael's reading R1), and not for a second pause that will not run.
  private async pauseWindowPass(day: DayRecord, now: Date): Promise<void> {
    if (!this.pauseListMode(day) || !day.openAt || afternoonLoadStart(day)) return;
    for (const n of [1, 2] as const) {
      const win = this.pauseWindowFor(day, n);
      if (!win || now.getTime() < win.startMs || now.getTime() > win.listAtMs + WATCH_PASS_SLACK_MS) continue;
      // The second window once trading has resumed after the first pause by `go` or a deploy (the second pause's own rule, secondPauseSkipWhy),
      // or (Michael's answer 4 of 2026-12-13, evening) while the first pause is still on after its list ended with no list: the list for the
      // session after it is then built at the second pause's time; or (Michael's item 1 of 2026-12-30, entry 245) while the first pause has its
      // list and waits for `go`, so a `go` before the second pause's time still finds the window's reads. With no `go` by then the reads are
      // not used: no list is built then, as before (middayPhase2, rescreenStep). They only read prices. A failed read skips it (fails closed).
      if (n === 2) {
        const p1 = await readPause(this.d.store, day.tradeDate).catch(() => null);
        const heldLater = Boolean(p1?.on) && middayFlat(day) && heldForSecondTime(day, { afternoonStarted: afternoonLoadStart(day) !== null });
        const waiting = Boolean(p1?.on) && firstPauseWaitsForGo(day, { now, at2: secondPauseAt(day), flat: middayFlat(day) });
        if (!heldLater && (day.phases[MIDDAY2_SKIPPED_PHASE] || (!waiting && secondPauseSkipWhy({ p1, afternoonStarted: false })))) {
          // For the missing-list alert's words only (noStartPricesWhy): the reads waited while the first pause was on without its list.
          if (p1?.on && this.d.pauseWatch!(n).dayOf() !== day.tradeDate) this.secondReadsHeldDate = day.tradeDate;
          continue;
        }
      }
      const set = await this.watchSetFor(day.tradeDate);
      if (!set) continue;
      const watch = this.d.pauseWatch!(n);
      watch.begin(day.tradeDate, set.symbols, new Date(win.startMs), new Date(win.listAtMs));
      watch.onPass();
    }
  }

  // The "list pending" hold written again for pause n (section 4.3), once its close-out is flat and before the flat mark lets `go` in. Only in
  // pause-list mode, never after an afternoon load window started (the later pause is then not held, as today). True when it is written (or
  // was, or is not wanted). Never throws: a failure is logged, and the pause list's own try writes it again (within its 3 tries).
  private async writePauseHold(date: string, n: PauseNo): Promise<boolean> {
    try {
      const day = await this.d.store.getDay(date);
      if (!day || !this.pauseListMode(day) || afternoonLoadStart(day) || day.phases[holdPhase(n)]) return true;
      const w = await setPhase(this.d.store, date, holdPhase(n), this.d.now().toISOString());
      if (this.lastDay?.tradeDate === date) this.lastDay = w;
      this.d.log?.("info", "list_hold_on", { date, pause: n });
      return true;
    } catch (err) {
      this.d.log?.("error", "list_hold_write_failed", { date, pause: n, error: (err as Error).message.slice(0, 160) });
      return false;
    }
  }

  // No list for the session: the stream ends and the day record's list is emptied, so no signal comes from a name that is not listed and the
  // pass starts no stream until a later list is written; the earlier list's turn-down ends with it. The hold is left as it is (on). A failed
  // write of the empty list is logged: the old names may then stream again, and the hold still refuses every entry (fails closed).
  private async noPauseList(date: string): Promise<void> {
    if (this.streamDate === date) {
      this.endStream();
      this.streamDate = null;
    }
    this.dropTurnDown(date, "rescreen");
    try {
      const w = await this.d.store.updateDay(date, { liveList: [] });
      this.lastDay = w;
    } catch (err) {
      this.d.log?.("error", "pause_list_empty_write_failed", { date, error: (err as Error).message.slice(0, 160) });
    }
  }

  // The pause list (sections 4.3 and 6), run by rescreenStep under its bounds (at most RESCREEN_MOST_TRIES tries, 30 s then 60 s apart, only
  // while flat and paused). From the window's reads in memory, no read at the pause. Order: the hold for this pause (written again if its
  // write at the flat mark failed), the list built (no usable data, or fewer than 80% of the hold span's reads good: no list, at once, since
  // a retry cannot add reads already missed), the checks (flat, paused, no afternoon window asked for), the turn-down state written, the list
  // written, the checks again, then with no wait the strategy and a live stream switched, then every entry queued before the switch finishes
  // its run in the gate, then the hold cleared and the list posted. None qualify or no list: the hold stays, the stream ends, and `go` is
  // refused for this pause (answer 12).
  private async pauseListPhase(date: string, n: PauseNo, state: { tries: number; nextAt: number; alerted: boolean; lastError?: string }, heldBy: PauseNo = n): Promise<void> {
    const startedAt = this.d.now();
    // Answer 4 of 2026-12-13 (evening): the list built at the second pause's time while the first pause is still on is for the session after it.
    const held = heldBy !== n;
    const session = held ? "the session after the mid-day pause" : `session ${n + 1}`;
    // The pause with its clock time once the window is known (round note from piece 3: clock times in the posts).
    let where = held ? "the second pause's time" : pauseName(n);
    let until: string | null = null;
    let later: string | null = null;
    // Point (a), with answer 4: after no list `go` is refused, so trading stays paused. After an empty or failed first list, a list is still
    // built at the second pause's time (when today has one); after that, none. The afternoon load window is still open to Michael until its
    // last time.
    const after = (): string => `${n === 1 && later ? `no entries until a list is built at ${later} from the minutes before it and posted in trading; the pause stays on until you send \`go\`` : "no entries for the rest of the day"}${until ? `; \`load afternoon\` is still accepted until ${until}` : ""}`;
    const failAlert = (why: string): string => `**No live list for ${session}** (the list at ${where}): ${why}. The "list pending" hold stays and \`go\` is refused for this pause, so ${after()}. The stop flag is not touched.\n${PAPER_ONLY}`;
    const noList = async (outcome: "none" | "nolist", why: string, post: { trading?: string; alert?: string }): Promise<void> => {
      this.rescreenTry = null;
      await this.noPauseList(date);
      this.d.log?.("info", outcome === "none" ? "pause_list_none" : "pause_list_failed", { date, pause: n, why, tries: state.tries });
      await this.markRescreen(date, n, rescreenValue(outcome, this.d.now(), why));
      if (post.trading) await this.say("trading", post.trading).catch(() => undefined);
      if (post.alert) await this.say("alerts", post.alert, { mentionOwner: true }).catch(() => undefined);
    };
    // An afternoon load window asked for: its own screen decides the list (today's rule); the list is not switched, nothing else changes.
    const notSwitched = async (why: string): Promise<void> => {
      this.rescreenTry = null;
      this.d.log?.("info", "rescreen_skipped", { date, pause: n, why, ran: true });
      await this.markRescreen(date, n, rescreenValue("notswitched", this.d.now(), why));
    };
    try {
      const day = await this.d.store.getDay(date);
      if (!day || !day.openAt) throw new Error("no day record for today");
      if (!day.phases[holdPhase(n)] && !(await this.writePauseHold(date, n))) throw new Error("the list pending hold for this session could not be written");
      const times = middayTimes(day);
      if (times) until = centralClock(times.resumeUntil);
      // Decision 1 of 2026-12-14 (wording only): the held list's line names a mid-day deploy only while the automatic-resume time is ahead.
      const heldUntil = (): string | null => heldDeployUntil(this.d.now(), times?.resumeUntil ?? null);
      const at2 = this.d.middayCycle === false ? null : secondPauseAt(day);
      if (n === 1 && at2 && !afternoonLoadStart(day)) later = centralClock(at2);
      const win = this.pauseWindowFor(day, n);
      if (win) where = `${held ? "the second pause's time" : pauseName(n)} (${centralClock(new Date(win.pauseMs))})`;
      const listTitle = (): string => `${held ? "List for the session after the mid-day pause" : `Session ${n + 1} list`}${win ? ` (${centralClock(new Date(win.pauseMs))})` : ""}`;
      // Point (d): a list already written for this pause is finished, never built again.
      const marked = pauseListMarked(day, n);
      if (marked) {
        const blockedM = await this.rescreenBlocked(date, heldBy, true);
        if (blockedM) {
          if (blockedM === RESCREEN_WINDOW_ASKED) {
            this.dropTurnDown(date, "rescreen");
            return await notSwitched(blockedM);
          }
          return await noList("nolist", blockedM, { alert: failAlert(blockedM) });
        }
        // The list's turn-down as stored, its turned names kept; none stored for this list: off for it, logged.
        const stored = parseTurnDownState(await this.d.store.getControl<unknown>(TURN_DOWN_CONTROL(date)).catch(() => null));
        const kept = stored && stored.by === (n === 1 ? "pause1" : "pause2") && sameList(stored.list, marked) ? stored : null;
        if (!kept) this.d.log?.("warn", "turn_down_state_missing", { date, pause: n });
        this.turnDownState = { date, state: kept };
        const namesM = (await this.watchSetFor(date))?.names ?? {};
        const updatedM = sameList(day.liveList ?? [], marked) ? day : await this.d.store.updateDay(date, { liveList: marked });
        await this.d.store.setControl(`live_names:${date}`, Object.fromEntries(marked.filter((s) => namesM[s]).map((s) => [s, namesM[s]!]))).catch(() => undefined);
        this.lastDay = updatedM;
        this.switchPauseList(date, updatedM, marked);
        this.rescreenTry = null;
        await this.gate.queueDrained();
        await this.clearListHold(date, "rescreen", marked.length, false, n);
        this.d.log?.("info", "rescreen_done", { date, pause: n, source: "window", size: marked.length, finished: "written before", screenAt: startedAt.toISOString(), tries: state.tries });
        await this.markRescreen(date, n, rescreenValue("done", this.d.now(), String(marked.length)));
        await this.say("trading", listPost({ title: listTitle(), rows: marked.map((symbol) => ({ symbol })), notes: ["Its switch was interrupted (a restart or a failed step), so the written list was switched in on a later try.", held ? heldLine(heldUntil()) : ""] }));
        return;
      }
      const set = (await this.watchSetFor(date))?.symbols ?? null;
      if (!win || !set) return await noList("nolist", "there is no watch set today", { alert: failAlert("there is no watch set today") });
      // Words only: the true cause of missing start prices (Michael's item 2 of 2026-12-30). A failed read of the pause leaves its `go` out.
      const noStart = async (failedAtMs: number | null): Promise<string> => {
        const heldByPause = n === 2 && this.secondReadsHeldDate === date;
        const p1 = heldByPause ? await readPause(this.d.store, date).catch(() => null) : null;
        return noStartPricesWhy({ dueMs: win.startMs, failedAtMs, workerStartedMs: this.madeAtMs, heldByPause, goAt: p1?.resumedBy === "go" && p1.resumedAt ? new Date(p1.resumedAt) : null });
      };
      const watch = this.d.pauseWatch!(n);
      if (watch.dayOf() !== date) {
        const why = `no price reads ran in the window (${await noStart(null)})`;
        return await noList("nolist", why, { alert: failAlert(why) });
      }
      // P1 (Michael, 2026-12-21; 2026-12-22, evening, for a read that never starts): a latest read that failed or never started no longer ends
      // the list when the read before it is good and recent enough.
      const res = watch.result({ lastGoodWithinMs: PAUSE_LAST_GOOD_WITHIN_MS, orNeverStarted: true });
      if (res.state === "pending") throw new Error("the window's price reads were still running");
      if (res.state === "failed") return await noList("nolist", res.why, { alert: failAlert(res.why) });
      // The reference is the window's first read (section 3.3): it must be good and from the window's first poll interval (WATCH_POLL_MS, 15 s since item 3 of 2026-12-14; it was 30 s). After a restart inside the
      // window the reads begin late and there are no start prices: no list (fails closed).
      const first = res.rounds[0];
      if (!first || !first.ok || first.at >= win.startMs + WATCH_POLL_MS) {
        const failedAt = first && !first.ok && first.at < win.startMs + WATCH_POLL_MS ? first.at : null;
        const why = `the window's first price read failed or is missing (${await noStart(failedAt)}), so there are no start prices`;
        return await noList("nolist", why, { alert: failAlert(why) });
      }
      const okRounds = res.rounds.filter((r) => r.ok);
      const cut = res.lastFailed ?? null;
      const endMs = okRounds[okRounds.length - 1]!.at;
      // Without the latest read, the list time is the last good read's own slot on the reads' grid, so the hold rule expects no later read.
      const listAtMs = cut ? win.startMs + Math.floor((endMs - win.startMs) / WATCH_POLL_MS) * WATCH_POLL_MS : win.listAtMs;
      const preset = this.trendPreset();
      const ceiling = priceCeilingFor(day);
      const cushion = shadowCushion(day, this.d.now());
      const built = wouldBeList(set, res.rounds, { kind: "pause", openAtMs: day.openAt.getTime(), windowStartMs: win.startMs, endMs, listAtMs, tradeDate: date, preset, ceilingUsd: ceiling.ceilingUsd, cushionFraction: cushion, size: Math.min(this.d.settings.liveListSize, PROVISIONAL_STREAM_SIZE), pollMs: WATCH_POLL_MS });
      const list = built.list.map((x) => x.symbol);
      this.d.log?.("info", "pause_list_built", { date, pause: n, preset: preset.name, windowMinutes: preset.windowMinutes, qualified: built.qualified, listed: list.length, skips: built.skips, holdGap: Boolean(built.holdGap), holdSlots: built.holdSlots ?? null, holdSlotsGood: built.holdSlotsGood ?? null, holdSlotsNeeded: built.holdSlotsNeeded ?? null, ceilingUsd: ceiling.ceilingUsd, cushionFraction: cushion, rounds: res.rounds.length + (cut && !cut.neverStarted ? 1 : 0), roundsOk: okRounds.length, failedRounds: watch.causes(), windowEnd: new Date(endMs).toISOString(), lastReadFailed: cut ? { at: new Date(cut.at).toISOString(), cause: cut.cause, ...(cut.neverStarted ? { neverStarted: true } : {}) } : null, list: built.list.map((x) => `${x.symbol} ${x.chgPct}%`) });
      const hm = built.holdMinutes ?? 0;
      // Michael's decision 2 of 2026-12-14: only too few good reads in the hold time (under 80%) ends the step; a single gap does not.
      if (built.holdThin) {
        const why = `only ${built.holdSlotsGood ?? 0} of ${built.holdSlots ?? 0} price reads due in the last ${hm} minutes of the window were good (${built.holdSlotsNeeded ?? 0} needed), so the ${hm}-minute hold could not be checked`;
        return await noList("nolist", why, { alert: failAlert(why) });
      }
      const rule = `up more than ${preset.upPct}% over the last ${preset.windowMinutes} minutes${hm > 0 ? `, held ${hm} minutes` : ""}`;
      const skips = listSkipsLine(built.skips, "pause");
      const skipLine = cut ? `${lastReadFailedLine(cut)}${skips ? `\n${skips}` : ""}` : skips;
      if (list.length === 0) return await noList("none", "0", { trading: `**No names qualify for the live list for ${session} at ${where}** (${rule})\nThe "list pending" hold stays and \`go\` is refused for this pause, so ${after()}.${skipLine ? `\n${skipLine}` : ""}\n${PAPER_ONLY}` });
      const blocked = await this.rescreenBlocked(date, heldBy, true);
      if (blocked) return blocked === RESCREEN_WINDOW_ASKED ? await notSwitched(blocked) : await noList("nolist", blocked, { alert: failAlert(blocked) });
      // The list's turn-down (section 4.4: the window's start price is the reference), in force and written before the list, as the list step's.
      const refs: Record<string, number> = {};
      for (const s of list) {
        const p = first.reads.get(s)?.p;
        if (typeof p === "number" && p > 0) refs[s] = p;
      }
      const td: TurnDownState = { by: n === 1 ? "pause1" : "pause2", list, refs, turned: {}, pct: preset.downPct, writtenAt: this.d.now().toISOString() };
      this.turnDownState = { date, state: td };
      await this.writeTurnDown(date, td);
      const oldList = day.liveList ?? [];
      const names = (await this.watchSetFor(date))?.names ?? {};
      // Point (d): the list's own written mark first, so an interrupted switch is finished on a later try, never built again.
      await setPhase(this.d.store, date, pauseListMarkPhase(n), pauseListMarkValue(this.d.now(), list));
      const updated = await this.d.store.updateDay(date, { liveList: list });
      await this.d.store.setControl(`live_names:${date}`, Object.fromEntries(list.filter((s) => names[s]).map((s) => [s, names[s]!]))).catch(() => undefined);
      const why = await this.rescreenBlocked(date, heldBy, false);
      if (why) {
        if (why === RESCREEN_WINDOW_ASKED) {
          // The afternoon window's switch writes its own list after this; the old list is put back first, as today's re-screen does.
          this.dropTurnDown(date, "rescreen");
          const back = await this.d.store.updateDay(date, { liveList: oldList }).catch(() => null);
          if (back) this.lastDay = back;
          return await notSwitched(why);
        }
        return await noList("nolist", why, { alert: failAlert(why) });
      }
      // No await from here to the end of the switch.
      this.lastDay = updated;
      this.switchPauseList(date, updated, list);
      this.rescreenTry = null;
      // Every entry queued in the gate before the switch finishes its run (the pause refuses it), then the hold is cleared.
      await this.gate.queueDrained();
      await this.clearListHold(date, "rescreen", list.length, false, n);
      const change = listChange(oldList, list);
      this.d.log?.("info", "rescreen_done", { date, pause: n, source: "window", size: list.length, in: change.in, out: change.out, screenAt: startedAt.toISOString(), durationMs: this.d.now().getTime() - startedAt.getTime(), ceilingUsd: ceiling.ceilingUsd, tries: state.tries });
      await this.markRescreen(date, n, rescreenValue("done", this.d.now(), String(list.length)));
      await this.say("trading", listPost({ title: listTitle(), rows: built.list, foot: [changeWords(change), listSkipsShort(built.skips)], notes: [cut ? lastReadFailedLine(cut) : "", held ? heldLine(heldUntil()) : ""] }));
    } catch (err) {
      const why = (err as Error).message.slice(0, 150).replace(/\.$/, "");
      const final = state.tries >= RESCREEN_MOST_TRIES;
      state.lastError = why;
      this.d.log?.("info", "rescreen_failed", { date, pause: n, source: "window", try: state.tries, final, error: why });
      if (final) await noList("nolist", `${why}; ${state.tries} tries`, { alert: failAlert(`${why}; ${state.tries} tries`) });
      else state.nextAt = this.d.now().getTime() + RESCREEN_RETRY_WAITS_MS[state.tries - 1]!;
    }
  }

  // Today's re-screen switch steps, with no await (point e: a fresh strategy, no prices carried across the pause, as today's re-screen).
  private switchPauseList(date: string, updated: DayRecord, list: string[]): void {
    if (!this.stream || this.streamDate !== date) return;
    this.strategy = this.makeStrategy(updated, list);
    if (this.stream.setSymbols) this.stream.setSymbols(list);
    else {
      this.endStream();
      this.startStream(updated, list);
    }
  }

  private endStream(): void {
    this.stream?.stop();
    this.stream = null;
    this.strategy = null;
  }

  // Alpaca's live order updates (every day since the speed release). A fill that leaves a symbol at 0 shares frees it at once, in
  // memory first (order-stream.ts, caching-store.ts updateOrderSoon).
  private startOrderStream(date: string): void {
    this.endOrderStream();
    this.orderStreamDate = date;
    // The shadow book starts each day afresh (group 2 review, round 1): it is set again from the first quiet read.
    this.shadowLedger.drop();
    this.lastLimitSellPieceAt.clear(); // logging only (Michael's request of 2026-12-02)
    const store = this.d.store;
    this.orderHandler = new OrderUpdateHandler({
      getOrder: (id) => store.getOrder(id),
      closeOrder: (id, patch) => (store.updateOrderSoon ? store.updateOrderSoon(id, patch) : store.updateOrder(id, patch)),
      dropPosition: (symbol) => this.view.dropPosition(symbol),
      setPosition: (symbol, qty, price) => this.view.setPositionFromUpdate(symbol, qty, price),
      // The short-position check, fix 1: a fill's position_qty below zero.
      onShort: (symbol, qty) => this.shortWatch.seen(symbol, qty, "live update"),
      onExitEnded: (clientOrderId) => this.syncMemory.mustLook.add(clientOrderId),
      onLegEnded: (clientOrderId, x, event) => this.hiddenStopEnded(clientOrderId, x, event),
      onStopCancelled: (info) => {
        // (`ours`, the record only: it came while a sale of this stack owned the selling or this entry's own sale ran, which may have cancelled it.)
        const s = this.sessionForSync;
        const ours = !s || !this.protectNow(s.closeAt) || (this.loop.busy(info.clientOrderId) && !this.syncMemory.stopLookups.has(info.clientOrderId));
        // (`ours` only with trailing used that day: with trailing off the line is v45's, { symbol } only; group 1, round 11, B3.)
        this.d.log?.("info", "stop_cancelled_at_partial_take_profit", { symbol: info.symbol, ...(ours && this.trail.used() ? { ours: true } : {}) });
        if (this.trail.used()) {
          // Michael's request of 2026-12-02 (logging only): who cancelled it, never "Alpaca" while `ours` (any sale of ours may have sent it).
          let by: ReturnType<typeof stopCancelledBy> | Record<string, never> = {};
          try {
            // (Also any sale going through the sell queue, a one-entry sale outside the protection loop such as the fast sale included, and the
            // daily loss stop's retry once it fired in this process: they may cancel a bracket's stop too. From flags already held; group 2, round 1.)
            const anySale = this.liquidator.isLiquidating() || (s !== null && this.lossMemory.firedDate === s.day.tradeDate);
            by = stopCancelledBy(info.atMs, info.groupId ? this.lastLimitSellPieceAt.get(info.groupId) : undefined, { ours: ours || anySale, atFromAlpaca: info.atFromAlpaca, firstDelivery: info.firstDelivery });
          } catch {
            by = {};
          }
          this.d.log?.("info", "trail_stop_cancelled_at_partial_take_profit", { symbol: info.symbol, clientOrderId: info.clientOrderId, ours, atMs: info.atMs, ...by });
        }
        // Item 1 of 2026-11-13 (afternoon): the order sync takes this live report over an order list that may still show the stop open.
        this.syncMemory.liveStopCancelled.set(info.clientOrderId, info.atMs);
        this.syncMemory.tellLoss(info.clientOrderId);
        this.trail.waitEnded(info.clientOrderId, "a live update told that its stop was cancelled");
        // Michael's decision 2 of 2026-11-23 (logging only): when this worker received the report, on its own clock (the first only).
        if (!this.syncMemory.liveStopCancelSeenAt.has(info.clientOrderId)) this.syncMemory.liveStopCancelSeenAt.set(info.clientOrderId, this.d.now().getTime());
        this.protectFirst.mark(info.clientOrderId, info.symbol, "a remainder's stop was cancelled");
        this.stopCancelPending.set(info.clientOrderId, { symbol: info.symbol, at: this.d.now().getTime(), tries: 0 });
        this.stopCancelSeen.set(info.symbol, { alpacaAtMs: info.atMs, receivedMs: this.d.now().getTime(), wokeFor: info.atMs + BARE_GRACE_MS });
        // A4 of 2026-11-12: BARE_GRACE_MS is 0, so the entry is looked at once and the remainder gets its fresh stop (the redesign of
        // 2026-11-14: a wake of the protection loop for that entry, not a sync of the whole account).
        this.loop.wake(info.clientOrderId, info.atMs + BARE_GRACE_MS, "protect");
      },
      // A4 of 2026-11-12: a fresh stop's status. If it ended (cancelled, expired or rejected) other than by one of our own sales, the
      // remainder is unprotected again: the protection loop looks at the entry at once and its missing-exit check sells it, as before A4.
      onFreshStopUpdate: (info) => {
        const f = [...this.syncMemory.freshStops.values()].find((x) => x.stopClientOrderId === info.clientOrderId);
        if (!f) {
          // Ruling B (group 1, round 2 of the night release): a fresh stop that hit the 15 second limit has ended at Alpaca: its entry's
          // sale is due now (no new request; a pending retry time for that entry is cleared), so the protection loop looks at the entry at once.
          const entry = this.syncMemory.timedOutStops.get(info.clientOrderId);
          if (entry && (info.event === "canceled" || info.event === "expired" || info.event === "rejected")) {
            // Recorded before any early return (group 1, round 5): a sale of that entry running now will not back off afterwards.
            noteTimedOutStopEnded(this.syncMemory, info.clientOrderId, this.d.now().getTime());
            if (this.closingOut || this.liquidator.isLiquidatingOthers() || this.middayOwnsSelling) return;
            this.protectFirst.mark(entry, info.symbol, "a fresh stop that hit the 15 second limit ended");
            this.loop.wake(entry, this.d.now().getTime(), "protect");
          }
          return;
        }
        // Ruling B of 2026-11-12: a stop that was unclear gets its time to confirm logged here too.
        settleFreshStop((e, data) => this.d.log?.("info", e, data), f, info.status, "live update", this.d.now().getTime());
        // The exit pair, answer 3 (Michael's approval of 2026-11-21): its take-profit filled part. Alpaca most likely cancels the pair's stop
        // then (as it does a bracket's), so the rest is no longer protected: remembered for good (a lagging list cannot undo it), and the
        // protection loop looks at the entry at once; its missing-exit sale cancels the pair's rest and sells at market. No second pair.
        if (f.takeProfitPrice !== undefined && info.event === "partial_fill") notePairPartFilled(this.syncMemory, f.entryClientOrderId); // messaging only
        if (f.takeProfitPrice !== undefined && info.event === "partial_fill" && !f.pairBroken) {
          f.pairBroken = true;
          notePairBroken(this.syncMemory, f.stopClientOrderId, { orderId: f.orderId, symbol: f.symbol, nowMs: this.d.now().getTime(), entry: f.entryClientOrderId, partFilled: true });
          this.d.log?.("info", "exit_pair_broken", { symbol: info.symbol, clientOrderId: f.entryClientOrderId, pairClientOrderId: info.clientOrderId, status: info.status, by: "live update" });
          if (this.closingOut || this.liquidator.isLiquidatingOthers() || this.middayOwnsSelling) return;
          this.protectFirst.mark(f.entryClientOrderId, info.symbol, "an exit pair's take-profit filled part");
          // Michael's answer of 2026-11-24 ("Fix it tonight", group 2's finding 1): the look this wakes looks the entry up even when it is older
          // than the order list's 10 minute window (before, such an entry looked up in the last 30 s was skipped, and its shares could wait up
          // to about 30 s without a stop: in the simulator 30.05 s; Monday's GAP, UMC and MOS fit). As a bracket's ended exit already does.
          this.syncMemory.mustLook.add(f.entryClientOrderId);
          this.loop.wake(f.entryClientOrderId, this.d.now().getTime(), "protect");
          return;
        }
        if (info.event === "canceled" || info.event === "expired" || info.event === "rejected") {
          this.d.log?.("info", "fresh_stop_ended", { symbol: info.symbol, stopClientOrderId: info.clientOrderId, event: info.event });
          if (this.closingOut || this.liquidator.isLiquidatingOthers() || this.middayOwnsSelling) return;
          this.protectFirst.mark(f.entryClientOrderId, info.symbol, "a fresh stop ended");
          this.loop.wake(f.entryClientOrderId, this.d.now().getTime(), "protect");
        }
      },
      // A5 of 2026-11-12: an entry filled after the load window's 5 second cancel was sent: its exits are most likely being cancelled by
      // Alpaca, so its share is sold at once (the sale waits for that cancel; nothing is sold if Alpaca kept the exits).
      onEntryFill: (info) => {
        // Capped entries (log only): the time of the first fill, and a fill after the cancel was sent logged as "crossed". Never throws on.
        try {
          this.entryExpiry.noteEntryFill(info.clientOrderId, info.filledQty, info.atMs);
        } catch {
          /* the log must never stop the fast sale below */
        }
        const sentAt = this.entryExpiry.cancelSentAt(info.clientOrderId);
        if (sentAt === undefined) return;
        // Michael's item d of 2026-12-07 (capped-partial.ts): a capped entry whose first fill after its 5 second cancel buys only part of it
        // does not start the fast sale; the protection loop looks at it (now, then the follow-ups) and gives its bought shares a fresh stop
        // once Alpaca shows the entry and both exits cancelled. Only when the stop flag was read off as that cancel was sent; otherwise, and
        // for a crossing first fill of the whole entry, the fast sale below as today (and item d leaves the entry alone from then on).
        const cappedQty = this.entryExpiry.cappedQty(info.clientOrderId);
        if (cappedQty !== null) {
          const part = info.filledQty < cappedQty - 1e-9;
          if (part && this.entryExpiry.cappedCancelSent(info.clientOrderId)) {
            this.d.log?.("info", "capped_partial_crossed", { symbol: info.symbol, clientOrderId: info.clientOrderId, filledQty: info.filledQty, qty: cappedQty, msFromCancel: Math.max(0, info.atMs - sentAt), route: "fresh stop look" });
            this.cappedPartialLook(info.clientOrderId, info.symbol, "a capped entry filled in part after its cancel was sent");
            return;
          }
          this.entryExpiry.dropCappedPartial(info.clientOrderId);
          if (part) this.d.log?.("info", "capped_partial_crossed", { symbol: info.symbol, clientOrderId: info.clientOrderId, filledQty: info.filledQty, qty: cappedQty, msFromCancel: Math.max(0, info.atMs - sentAt), route: "today's fast sale", stopFlagAtCancel: this.entryExpiry.stopFlagAtCancel(info.clientOrderId) });
        }
        this.protectFirst.mark(info.clientOrderId, info.symbol, "a load entry filled after its cancel was sent");
        void this.fastLostExit(info.clientOrderId, info.symbol, info.atMs);
      },
      // Decision 1 of 2026-11-06: both exits of a filled entry ended with nothing filled. The order sync runs at once (not at the
      // next 10 second sync); its missing-exit check sells the shares, with its guards (no sale while a close-out or any other sale
      // runs, only the newest entry of the symbol, none if a sell is already working on it). Not while a sale or the close-out
      // runs: the exits were most likely cancelled by that sale itself, and the check is off then anyway.
      onExitsLost: (info) => {
        this.syncMemory.mustLook.add(info.clientOrderId);
        this.syncMemory.tellLoss(info.clientOrderId);
        this.trail.waitEnded(info.clientOrderId, "a live update told that its exits were cancelled");
        if (this.closingOut || this.liquidator.isLiquidatingOthers()) return;
        this.d.log?.("info", "exits_lost", { symbol: info.symbol });
        this.protectFirst.mark(info.clientOrderId, info.symbol, "both exits lost");
        this.lostExitsPending.set(info.clientOrderId, { symbol: info.symbol, at: this.d.now().getTime(), tries: 0 });
        this.loop.wake(info.clientOrderId, this.d.now().getTime(), "protect");
        // Option Q, pieces 1 and 2 (Michael's decision 3 of 2026-12-15): a capped entry whose 5 second cancel this worker sent (item d) starts
        // its one try at once, inside the entry's claim (liveCancelPair): item d's pair or fresh stop for a part bought, or (piece 2) the
        // lost-exit sale for an entry filled whole. The wake above stays, as the backstop.
        if (this.entryExpiry.cappedCancelSent(info.clientOrderId)) void this.liveCancelPair(info.clientOrderId, info.symbol, info.atMs);
      },
      entryForGroup: (groupId) => [...this.syncMemory.lastSeen.values()].find((o) => o.groupId === groupId) ?? null,
      onAnyUpdate: (u) => this.moveWatch.onUpdate(u),
      replacedOf: (o) => this.moveWatch.replacedOf(o),
      heldByTrail: (u) => this.trail.onUpdate(u),
      now: () => this.d.now().getTime(),
      log: (e, data) => this.d.log?.("info", e, data),
    });
    const handler = this.orderHandler;
    this.orderStreamWasDown = false;
    this.reconnectSyncOwed = false;
    this.trail.streamDropped(); // a stream started afresh: its trail sees it connected by itself (`tick`)
    this.orderStream = this.d.makeOrderStream!(
      (u) => {
        handler.handle(u).catch((err) => this.d.log?.("error", "order_stream_update_failed", { error: (err as Error).message.slice(0, 200) }));
        this.afterOrderUpdate(u);
      },
      (status) => this.onOrderStreamStatus(status),
    );
    this.orderStream.start();
    this.d.log?.("info", "order_stream_started", {});
  }

  // Michael's item d of 2026-12-07 (capped-partial.ts): a capped entry partly filled whose 5 second cancel was sent. The protection loop looks
  // at it now and, as for lost exits, 0.5, 1 and 2 s after each look while it is not dealt with (at most 3 within 10 s: lostExitsFollowUp),
  // the regular 10 second sync being the backstop; the look decides from Alpaca's own copy (risk.ts protectEntry). Only looks: nothing here
  // sends anything. Not while a close-out or another sale of the whole account runs (it sells the position itself). Never throws.
  private cappedPartialLook(clientOrderId: string, symbol: string, why: string): void {
    try {
      this.syncMemory.mustLook.add(clientOrderId);
      this.protectFirst.mark(clientOrderId, symbol, why);
      if (this.closingOut || this.liquidator.isLiquidatingOthers()) return;
      const now = this.d.now().getTime();
      if (!this.lostExitsPending.has(clientOrderId)) this.lostExitsPending.set(clientOrderId, { symbol, at: now, tries: 0 });
      this.loop.wake(clientOrderId, now, "protect");
    } catch (err) {
      this.d.log?.("warn", "capped_partial_look_failed", { symbol, error: (err as Error).message.slice(0, 120) });
    }
  }

  // A5 of 2026-11-12: the fast sale of an entry that filled as its cancel reached Alpaca. Not while a close-out, the mid-day close-out or
  // a carried-position sale runs, nor from the close-out time on, nor while the daily loss stop is in force (they sell it themselves);
  // only the newest open entry of its symbol (the order sync's rule). Another one-entry sale running does not stop it: it waits its turn in
  // the one checked sell path, and stands aside at its turn if a sale of the whole account was asked for, a close-out step owns selling
  // or the close-out time has come (part 2 of the redesign, `Liquidator.run`). Never throws.
  private async fastLostExit(clientOrderId: string, symbol: string, fillAtMs: number): Promise<void> {
    try {
      const s = this.sessionForSync;
      if (!s || this.d.now() >= this.closeoutAt(s.closeAt)) return;
      if (this.closingOut || this.middayOwnsSelling || this.inflight.has("closeout") || this.inflight.has("carried") || this.inflight.has("midday")) return;
      if (await this.lossStopInForce(s.day.tradeDate)) return;
      const rows = await this.d.store.listOrders(s.day.tradeDate);
      const row = rows.find((r) => r.clientOrderId === clientOrderId);
      if (!row || row.closedAt || row.symbol !== symbol) return;
      const newer = rows.some((r) => r.symbol === symbol && !r.closedAt && r.clientOrderId !== clientOrderId && (r.createdAt ?? "") > (row.createdAt ?? ""));
      if (newer) return;
      this.d.log?.("info", "lost_exit_fast_start", { symbol, msFromFill: this.d.now().getTime() - fillAtMs });
      await fastLostExitSale(this.riskDeps(), s.day, this.syncMemory, row, fillAtMs);
    } catch (err) {
      this.d.log?.("warn", "lost_exit_fast_failed", { symbol, error: (err as Error).message.slice(0, 120) });
    }
  }

  // Option Q, piece 1 (Michael's decision 3 of 2026-12-15, about 6:05 PM CT; risk.ts liveCancelPairTry): the live update told that both
  // exits of a capped entry whose 5 second cancel this worker sent ended with nothing sold. Once per entry a day (`liveCancelTriggered`, at
  // most LIVE_CANCEL_KEPT kept): the same stand-aside rules as the fast sale (no close-out, mid-day selling or carried sale, not from the
  // close-out time, not with the daily loss stop in force, only the newest open entry of its symbol, and here also no other open entry of
  // the symbol at all), then ONE try inside the protection loop's claim for the entry (`loop.act`): while the walk's own action for it runs,
  // this stands aside (a `q_start` row says so) and the walk decides as today. No retry of its own. `alpacaAtMs`: the update's own time when
  // it carried one (else its arrival). Never throws. Piece 2 (the same decision): the same try also takes the lost exit of an entry Alpaca
  // shows filled whole (risk.ts lostExitFinal; the fast sale's own sale); that route alone stands aside once the fast sale (A5) has taken the entry.
  private async liveCancelPair(clientOrderId: string, symbol: string, alpacaAtMs: number): Promise<void> {
    const arrivedMs = this.d.now().getTime();
    const mem = this.syncMemory;
    const handBack = (why: string): void => this.d.log?.("info", "q_start", { symbol, clientOrderId, piece: "either", alpacaAt: new Date(alpacaAtMs).toISOString(), arrivedAt: new Date(arrivedMs).toISOString(), route: "handed back", why });
    try {
      if (mem.liveCancelTriggered.has(clientOrderId)) return; // once per entry: a repeated update does nothing
      mem.liveCancelTriggered.add(clientOrderId);
      if (mem.liveCancelTriggered.size > LIVE_CANCEL_KEPT) mem.liveCancelTriggered.delete(mem.liveCancelTriggered.values().next().value!);
      const s = this.sessionForSync;
      if (!s) return handBack("no session");
      if (!this.protectNow(s.closeAt)) return handBack("selling is owned by a close-out or another sale, or the close-out time has come");
      if (await this.lossStopInForce(s.day.tradeDate)) return handBack("the daily loss stop is in force");
      const rows = await this.d.store.listOrders(s.day.tradeDate);
      const row = rows.find((r) => r.clientOrderId === clientOrderId);
      if (!row || row.closedAt || row.symbol !== symbol) return handBack("no open entry of ours");
      if (rows.some((r) => r.symbol === symbol && !r.closedAt && r.clientOrderId !== clientOrderId)) return handBack("another open entry of the symbol");
      const risk = this.riskDeps();
      let ran = false;
      await this.loop.act(clientOrderId, "live cancel pair", async () => {
        ran = true;
        // Piece 2 (its route only): the lost-exit sale stands aside once the fast sale (A5) has taken the entry (`dropCappedPartial`); the
        // pair route's checks are piece 1's, unchanged.
        return liveCancelPairTry(risk, s.day, mem, row, { alpacaAtMs, arrivedMs }, () => this.protectNow(s.closeAt), () => this.entryExpiry.cappedCancelSent(clientOrderId));
      });
      if (!ran) handBack("the entry's claim is held (its own action runs), or its last action failed moments ago");
    } catch (err) {
      this.d.log?.("warn", "q_start_failed", { symbol, error: (err as Error).message.slice(0, 120) });
    }
  }

  // After the handler has seen an update: wake the waits for that symbol (item 9), give the stop-gap measurement the fill price of one
  // of our own sells, and keep one raw update a minute for the statistics (item 10).
  private afterOrderUpdate(u: TradeUpdate): void {
    const o = u.order;
    this.cancelSeen.note(u); // item 2 of 2026-11-24 (evening); never throws
    // The close-out fix (2026-12-03, night): every update, as it arrives from the live updates, whether or not the trail holds it (the
    // handler's own trail check runs just before this; a report the trail holds is still noted here, once). Never throws.
    this.endedReports.note(u);
    for (const w of [...this.waiters]) if (w.symbols.has(o.symbol)) w.wake();
    const nowMs = this.d.now().getTime();
    // Michael's decision 4 of 2026-11-24: a remembered broken pair that Alpaca reports filled is forgotten (its shares are sold; nothing is
    // left to cancel). Other ends are forgotten when the sync's order list shows them (forgetEndedBrokenPairs).
    if (o.side === "sell" && u.event === "fill" && this.syncMemory.brokenPairIds.delete(o.clientOrderId)) this.d.log?.("info", "exit_pair_forgotten", { pairClientOrderIds: [o.clientOrderId], by: "live update" });
    // Michael's request of 2026-12-02 (logging only): Alpaca's time of a selling limit's piece, for the trail's stop-cancel row.
    if (o.side === "sell" && (u.event === "fill" || u.event === "partial_fill") && o.type === "limit" && o.stopPrice === null && u.atMs !== null && o.groupId) {
      this.lastLimitSellPieceAt.delete(o.groupId);
      this.lastLimitSellPieceAt.set(o.groupId, u.atMs);
      if (this.lastLimitSellPieceAt.size > LIMIT_PIECES_KEPT) this.lastLimitSellPieceAt.delete(this.lastLimitSellPieceAt.keys().next().value!);
    }
    // Decision 4 of 2026-11-06 (shadow only): every fill moves the estimate's own book.
    if ((u.event === "fill" || u.event === "partial_fill") && (o.side === "buy" || o.side === "sell")) {
      try {
        this.shadowLedger.onFill({ symbol: o.symbol, side: o.side, fillQty: u.fillQty ?? null, price: u.price ?? null, positionQty: u.positionQty, arrivedMs: nowMs });
      } catch {
        /* shadow logging must never break the live updates */
      }
    }
    if (o.side === "sell" && o.clientOrderId.startsWith("cyrus-x-") && u.event === "fill") {
      const px = o.filledAvgPrice ?? u.price ?? null;
      if (px !== null && px > 0) this.stopGap.onOwnSellFill(o.clientOrderId, o.symbol, px, u.atMs ?? nowMs, nowMs);
    }
    // The trade digest's counts (messaging only): entries filled, never-filled entries cancelled, and exits by take-profit or stop.
    const entryOfOurs = o.side === "buy" && o.clientOrderId.startsWith("cyrus-") && !o.clientOrderId.startsWith("cyrus-x-");
    // An entry partly filled whose rest then ended is its own outcome, so the outcomes add up to the entries sent (2026-12-23).
    if (entryOfOurs && (u.event === "fill" || u.event === "canceled" || u.event === "expired" || u.event === "rejected")) {
      const created = o.createdAt ? Date.parse(o.createdAt) : NaN;
      this.digest.outcome(o.clientOrderId, u.event === "fill" ? "filled" : o.filledQty > 0 ? "partly" : "unfilled", created < (this.startedAtMs ?? 0));
    }
    // A4 of 2026-11-12 (group 2 review, messaging only): a fresh stop (cyrus-p-, no group id) that fills is a stop; a take-profit leg is
    // counted once, at its first fill or partial fill, because A4 cancels the rest of a partly filled take-profit (its full fill never comes).
    // The exit pair (2026-11-21, messaging only): its parent (cyrus-p-, a limit) filling is a take-profit; its stop leg (Alpaca's own client id)
    // filling is a stop.
    // Group 2, round 1: a pair's take-profit is counted once, at its first fill or partial fill (answer 3 cancels the rest of a partly filled
    // pair, so its full fill may never come), like a bracket's take-profit below.
    else if (o.side === "sell" && (u.event === "fill" || u.event === "partial_fill") && o.clientOrderId.startsWith("cyrus-p-") && isExitPair(o)) {
      if (!this.digestTakeProfits.has(o.id)) {
        this.digestTakeProfits.add(o.id);
        if (this.digestTakeProfits.size > 20_000) this.digestTakeProfits.delete(this.digestTakeProfits.values().next().value!);
        this.digest.count("take_profit");
      }
    } else if (o.side === "sell" && u.event === "fill" && o.clientOrderId.startsWith("cyrus-p-")) this.digest.count("stop");
    else if (o.side === "sell" && u.event === "fill" && o.orderClass === "oco" && (o.type === "stop" || o.type === "stop_limit" || o.stopPrice !== null)) this.digest.count("stop");
    else if (o.side === "sell" && o.groupId && (u.event === "fill" || u.event === "partial_fill")) {
      if (o.type === "stop" || o.stopPrice !== null) {
        if (u.event === "fill") this.digest.count("stop");
      } else if (o.type === "limit" && !o.clientOrderId.startsWith("cyrus-m-") && !this.digestTakeProfits.has(o.id)) {
        // (A take-profit the stack moved to sell in a close-out, `flatten` or the loss stop, client id cyrus-m-, is that sale, not a
        // take-profit: like the close-out's own market sales it is not counted here. Group 2, round 1 of 2026-11-18.)
        this.digestTakeProfits.add(o.id);
        if (this.digestTakeProfits.size > 20_000) this.digestTakeProfits.delete(this.digestTakeProfits.values().next().value!);
        this.digest.count("take_profit");
      }
    }
    if (u.raw && nowMs - this.lastRawSampleAt >= 60_000) {
      this.lastRawSampleAt = nowMs;
      try {
        // Only the fields the statistics need (group 1 review note): the event, its time, price, quantity and share count, and the
        // order's symbol, side, type, status and quantities.
        const r = u.raw;
        const ord = (r.order ?? {}) as Record<string, unknown>;
        const pick = (x: Record<string, unknown>, keys: string[]) => Object.fromEntries(keys.filter((k) => k in x).map((k) => [k, x[k]]));
        this.rawSample = JSON.stringify({ ...pick(r, ["event", "timestamp", "price", "qty", "position_qty"]), order: pick(ord, ["symbol", "side", "type", "order_class", "status", "qty", "filled_qty", "filled_avg_price", "limit_price", "stop_price"]) }).slice(0, 1500);
      } catch {
        this.rawSample = null;
      }
    }
  }

  private endOrderStream(): void {
    this.orderStream?.stop();
    this.orderStream = null;
  }

  private orderStreamStats(): { status: string; events: number; freed: number; closedRecords: number; cancelledEntries: number; stopGaps: number; reconnects: number; medianFreeMs: number | null } | null {
    if (!this.orderHandler) return null;
    return { status: this.orderStream ? this.orderStream.status() : "stopped", ...this.orderHandler.counts, reconnects: this.orderStream?.reconnects?.() ?? 0, medianFreeMs: this.orderHandler.medianFreeMs() };
  }

  private onTrade(t: Trade): void {
    this.lastTradeAt = new Date(t.time);
    if (this.d.shadow) {
      try {
        this.d.shadow.onTrade(t.symbol, t.time); // logging only; its own guard too
      } catch {
        /* logging only */
      }
    }
    if (t.price > 0) {
      this.lastPrices.set(t.symbol, t.price);
      this.stopGap.onPrint(t.symbol, t.price, this.lastTradeAt.getTime());
    }
    // Backstop for the rule above: never act on a price while commands are not being read (the start-up check has not worked).
    if (!this.migrated) return;
    // The trailing stop: whether a stop may be raised on this print (never waited on; off: one look at a map).
    try {
      outsideScope(() => this.trail.onTrade(t));
    } catch (err) {
      this.d.log?.("error", "stop_raise_failed", { symbol: t.symbol, error: (err as Error).message.slice(0, 160) });
    }
    const signal = this.strategy?.onTrade(t);
    if (!signal) return;
    this.d.log?.("info", "signal", { symbol: signal.symbol, price: signal.price });
    const askedMs = this.d.now().getTime();
    this.gate
      .enter(signal)
      .then((r) => {
        this.noteStall((s) => s.decision(askedMs, this.d.now().getTime() - askedMs, r.status === "refused" && STALE_SIGNAL.test(r.reason)));
        if (r.status === "sent") this.digest.sent(r.clientOrderId); // messaging only
      })
      .catch((err) => this.d.log?.("error", "gate_failed", { error: (err as Error).message.slice(0, 200) }));
  }

  // Michael's item 3 of 2026-12-14, evening (records only, never throws): the Alpaca client's observer (main.ts) hands over a read its tries
  // rode through for 20 s or more. Called inside the client's read, so it only keeps the row in memory; the passes write it (writeRidden).
  noteRiddenStall(info: RiddenStall): void {
    try {
      this.riddenLog.add(etDate(new Date(info.answeredAt)), info);
    } catch {
      /* records only */
    }
  }

  // Records only, never throws: writes the kept ridden rows due on date `date` (an earlier date's; with `closed`, all) as warn rows.
  private writeRidden(date: string, closed: boolean): void {
    try {
      for (const row of this.riddenLog.take(date, closed)) this.d.log?.("warn", "alpaca_stall_ridden", row);
    } catch {
      /* records only */
    }
  }

  // Michael's decision 5 of 2026-12-15, evening. Records only, never throws: writes the kept ridden rows answered before `ms` as warn rows.
  private writeRiddenBefore(ms: number): void {
    try {
      for (const row of this.riddenLog.takeAnsweredBefore(ms)) this.d.log?.("warn", "alpaca_stall_ridden", row);
    } catch {
      /* records only */
    }
  }

  // Records only, never throws: feeds the stall log, then writes any finished stall's row (a warn row, so it is stored).
  private noteStall(step: (s: StallLog) => void): void {
    try {
      step(this.stallLog);
      for (const row of this.stallLog.take(this.d.now().getTime())) this.d.log?.("warn", "alpaca_stall", row);
    } catch {
      /* records only */
    }
  }

  private async closeoutPhase(date: string, lastTry: boolean, closeAt: Date | null = null, path: "close-out" | "retry" = "close-out", timing?: CloseoutOptions["timing"]): Promise<void> {
    this.endStream();
    this.closingOut = true;
    try {
      const r1 = this.r1For(date, `${date}|close-out`);
      const result = await closeOut(this.closeoutDeps(), date, { alert: this.notFlatAlertDate !== date, closeAt: closeAt ?? undefined, path, ...(path === "close-out" ? { extraFillWait: { closeout: "regular" } } : {}), ...(timing ? { timing } : {}), ...(r1 ? { r1 } : {}) });
      await this.setNotFlat(!result.flat, result.remaining, date);
      // Recorded as done only when flat (or when this was the last try), so otherwise the next tick tries again.
      if (result.flat || lastTry) await setPhase(this.d.store, date, "closeout", this.d.now().toISOString(), { flat: result.flat ? "yes" : "no" });
    } finally {
      this.closingOut = false;
    }
  }

  // The mid-day close-out (Michael, 2026-11-09): the pause first (the gate refuses every entry from then on, and looks again just
  // before sending), then the regular close-out's code with path "midday". Unlike the regular close-out's wrapper it never writes the `closeout` phase or
  // the close-out's attempt date (the regular close-out, the carried-position sale and the summary must not take it for the day's close),
  // never stops the price stream (a `go` without a deploy trades at once), never sets the not-flat flag, and leaves the borrowing cap
  // alone (closeOut skips that for this path). The missing-exit check is off while it runs (protectNow). The first try is the full
  // close-out; a retry is ONE round of it without the wait for its own sells (the next retry looks again), which is how retries stay
  // inside 60 requests a minute. Since the redesign of 2026-11-14 each retry reserves its estimate in the shared request budget first, and its requests are counted as they are sent.
  private async middayPhase(date: string, day: DayRecord, pauseAt: Date, retry = false, only: string[] | null = null, res: Reservation | null = null, timing?: CloseoutOptions["timing"]): Promise<void> {
    // Entry 240: the database is waited for at most 2 s; without it the sale runs from the last copies held here.
    const startedAt = this.pauseStart(`${date}|first`);
    const prepare = async (): Promise<boolean> => {
      const pause = await readPause(this.d.store, date);
      if (pause?.resumedAt) return false; // already resumed today
      if (!pause?.on) await updatePause(this.d.store, date, { on: true, since: startedAt, reason: "mid-day cycle" });
      return true;
    };
    let ready = await this.preparePause("first", prepare);
    if (ready === "no" || (ready === "unsaved" && this.lastSeenPause(date, 1)?.resumedAt)) return;
    if (ready === "unsaved") this.pauseOnlyInMemory = { date, which: "first" };
    let result;
    try {
      const r1 = this.r1For(date, `${date}|midday`);
      result = await closeOut(this.closeoutDeps(), date, { ...(retry ? { alert: false, path: "midday", maxRounds: 1, waitForOwnSells: false, ...(only ? { onlySymbols: only } : {}) } : { alert: false, path: "midday", extraFillWait: { closeout: "first mid-day" } }), ...(timing ? { timing } : {}), ...(r1 ? { r1 } : {}) });
    } finally {
      // What this try sent (counted as it was sent, in its reservation): the next retry's estimate.
      if (res) this.middayLastCost = res.used;
    }
    // Builder's reading (2026-12-06): the first pause's messages keep their words exactly (the morning line names its time, 10:30 by default);
    // every message about the second pause says "second".
    if (result.flat) {
      this.middayNotFlatSince = null;
      this.middayLastRemaining = [];
      if (ready === "unsaved") ready = await this.preparePause("first", prepare, true);
      if (ready === "no") return;
      if (ready === "unsaved") return this.flatWithoutDatabase(date, "first", `${date}|first`);
      await this.writePauseHold(date, 1); // piece 5: before the flat mark lets `go` in; never throws (a failure is written again by the pause list's try)
      return this.markCloseoutFlat(date, "first", `${date}|first`, MIDDAY_PHASE, { middayFlat: "yes" }, async () => {
        await this.say("trading", "Mid-day close-out done: the account is flat. Paused for the mid-day cycle.");
        await this.say("commands", await this.middayMorningLine(date, day, pauseAt));
        await this.lateLineNoted(date, day);
      });
    }
    this.middayLastRemaining = result.remaining;
    if (this.middayNotFlatSince === null) this.middayNotFlatSince = this.d.now().getTime();
    if (this.middayAlertDate !== date) {
      this.middayAlertDate = date;
      await this.say("alerts", `**Michael: the mid-day close-out is NOT FLAT yet: ${result.remaining.length > 0 ? result.remaining.join(", ") : "the positions could not be listed"}.** New entries stay paused.${ready === "unsaved" ? NOT_FLAT_WITHOUT_DB : ""} I keep trying (20 seconds apart, longer while nothing sells, at most a minute) within 60 Alpaca requests a minute. No deploy until the account is flat.`, { mentionOwner: true });
    }
  }

  // Entry 240: the flat mark of a close-out whose pause is saved. A failed write leaves the close-out due (the next try writes it) and entries
  // blocked. The worker's own copy of the day takes the mark at once.
  // `done` posts its done lines, once: here, or (the mark landed but the answer was lost) from the pass that reads the mark (flatMarkLanded).
  private flatMarkPending: { date: string; phase: string; key: string; done: () => Promise<void> } | null = null;
  private readonly closeoutDoneTold = new Set<string>();
  private async tellCloseoutDone(key: string, done: () => Promise<void>): Promise<void> {
    this.flatMarkPending = null;
    this.pauseOnlyInMemory = null;
    if (this.closeoutDoneTold.has(key)) return;
    this.closeoutDoneTold.add(key);
    await done();
  }
  private flatMarkLanded(today: DayRecord): void {
    const p = this.flatMarkPending;
    if (!p || p.date !== today.tradeDate || !today.phases[p.phase]) return;
    void this.tellCloseoutDone(p.key, p.done).catch((err) => this.d.log?.("error", "closeout_done_line_failed", { error: (err as Error).message.slice(0, 160) }));
  }
  private async markCloseoutFlat(date: string, which: PauseWhich, key: string, phase: string, extra: Record<string, string>, done: () => Promise<void>): Promise<void> {
    try {
      const written = await setPhase(this.d.store, date, phase, this.d.now().toISOString(), extra);
      if (this.lastDay?.tradeDate === date) this.lastDay = written;
    } catch (err) {
      this.flatMarkPending = { date, phase, key, done };
      this.d.log?.("error", "closeout_flat_mark_failed", { date, pause: which, error: (err as Error).message.slice(0, 160) });
      return this.flatWithoutDatabase(date, which, key, true);
    }
    await this.tellCloseoutDone(key, done);
  }

  // The second mid-day close-out (Michael's request A of 2026-12-06): exactly the first's (middayPhase), on the second pause's own record and
  // day phase. Before the pause goes on, its first try decides whether the second pause runs at all today (design point 4: only if trading
  // resumed after the first pause by `go` or a deploy and no afternoon load window was started); if not, it writes that once (the day phase
  // `midday2Skipped` with the reason, and a run-log row) and changes nothing else. The decision is made once: the day phase (and this
  // process's memory) keep it, so a later `go` can never start a late second close-out.
  private async middayPhase2(date: string, day: DayRecord, pauseAt: Date, retry = false, only: string[] | null = null, res: Reservation | null = null, timing?: CloseoutOptions["timing"]): Promise<void> {
    const startedAt = this.pauseStart(`${date}|second`);
    const prepare = async (): Promise<boolean> => {
      const pause2 = await readPause2(this.d.store, date);
      if (pause2?.resumedAt) return false; // already resumed after the second pause
      if (pause2?.on) return true;
      const p1 = await readPause(this.d.store, date);
      const dayNow = (await this.d.store.getDay(date)) ?? day;
      if (dayNow.phases[MIDDAY2_SKIPPED_PHASE]) {
        this.midday2SkippedDate = date;
        return false;
      }
      const why = secondPauseSkipWhy({ p1, afternoonStarted: afternoonLoadStart(dayNow) !== null }) ?? (this.midday2NotRun?.date === date ? this.midday2NotRun.why : null);
      if (why) {
        this.midday2SkippedDate = date;
        this.d.log?.("info", "midday2_skipped", { date, why, pauseAt: pauseAt.toISOString() });
        const written = await setPhase(this.d.store, date, MIDDAY2_SKIPPED_PHASE, why);
        if (this.lastDay?.tradeDate === date) this.lastDay = written;
        return false;
      }
      await updatePause(this.d.store, date, { on: true, since: startedAt, reason: "second mid-day cycle" }, 2);
      return true;
    };
    let ready = await this.preparePause("second", prepare);
    if (ready === "no") return;
    if (ready === "unsaved") {
      const why = this.secondPauseSkipFromMemory(date, day);
      if (why) {
        // Decided once: the next try with the database records it, also if a `go` came first (a later `go` never starts a late second close-out).
        this.midday2NotRun ??= { date, why };
        if (this.midday2NotRun.date !== date) this.midday2NotRun = { date, why };
        this.d.log?.("info", "midday2_not_run_without_database", { date, why });
        return;
      }
      this.pauseOnlyInMemory = { date, which: "second" };
    }
    let result;
    try {
      result = await closeOut(this.closeoutDeps(), date, { ...(retry ? { alert: false, path: "midday", maxRounds: 1, waitForOwnSells: false, ...(only ? { onlySymbols: only } : {}) } : { alert: false, path: "midday", extraFillWait: { closeout: "second mid-day" } }), ...(timing ? { timing } : {}) });
    } finally {
      if (res) this.midday2LastCost = res.used;
    }
    // Its own row (the close-out's own `closeout_result` row says path "midday" for both pauses).
    this.d.log?.("info", "midday2_closeout", { date, step: retry ? "retry" : "first", flat: result.flat, remaining: result.remaining.length });
    if (result.flat) {
      this.midday2NotFlatSince = null;
      this.midday2LastRemaining = [];
      if (ready === "unsaved") ready = await this.preparePause("second", prepare, true);
      if (ready === "no") return;
      if (ready === "unsaved") return this.flatWithoutDatabase(date, "second", `${date}|second`);
      await this.writePauseHold(date, 2); // piece 5, as at the first pause
      return this.markCloseoutFlat(date, "second", `${date}|second`, MIDDAY2_PHASE, { midday2Flat: "yes" }, async () => {
        await this.say("trading", "Second mid-day close-out done: the account is flat. Paused for the second mid-day pause.");
        await this.say("commands", await this.session2Line(date, day, pauseAt));
        await this.lateLineNoted(date, day);
      });
    }
    this.midday2LastRemaining = result.remaining;
    if (this.midday2NotFlatSince === null) this.midday2NotFlatSince = this.d.now().getTime();
    if (this.midday2AlertDate !== date) {
      this.midday2AlertDate = date;
      await this.say("alerts", `**Michael: the second mid-day close-out is NOT FLAT yet: ${result.remaining.length > 0 ? result.remaining.join(", ") : "the positions could not be listed"}.** New entries stay paused.${ready === "unsaved" ? NOT_FLAT_WITHOUT_DB : ""} I keep trying (20 seconds apart, longer while nothing sells, at most a minute) within 60 Alpaca requests a minute. No deploy until the account is flat.`, { mentionOwner: true });
    }
  }

  private midday2NotRun: { date: string; why: string } | null = null;
  // Entry 240: whether the second pause runs, from this process's last copies (the database did not answer): the same rule. If the first pause's
  // record was never read here, its flat mark in the day's copy decides: shares held after it can only come from a resumed session.
  private secondPauseSkipFromMemory(date: string, day: DayRecord): string | null {
    const p2 = this.lastSeenPause(date, 2);
    if (p2?.resumedAt) return "already resumed after the second pause";
    if (p2?.on) return null;
    const copy = this.lastDay?.tradeDate === date ? this.lastDay : day;
    if (copy.phases[MIDDAY2_SKIPPED_PHASE]) return "recorded as not run";
    const p1 = this.lastSeenPause(date, 1);
    const afternoonStarted = afternoonLoadStart(copy) !== null;
    if (p1 !== undefined) return secondPauseSkipWhy({ p1, afternoonStarted });
    if (afternoonStarted) return "an afternoon load window was started today";
    return copy.phases[MIDDAY_PHASE] ? null : "the first mid-day close-out has not finished";
  }

  // The close-out after the afternoon load window (Michael, 2026-11-12): the pause back on first (the gate refuses every entry from
  // then on), then the mid-day close-out code (path "midday": no `closeout` phase, no not-flat flag, the borrowing cap untouched, the
  // price stream kept). A retry is one round without the wait for its own sells, as for the mid-day close-out. When flat it writes its
  // own phase and says so; entries stay paused (no automatic return to normal trading).
  private async afternoonCloseoutPhase(date: string, retry: boolean, only: string[] | null, res: Reservation | null = null, windowStart: string | null = null, timing?: CloseoutOptions["timing"]): Promise<void> {
    const startedAt = this.pauseStart(`${date}|afternoon|${windowStart ?? ""}`);
    const key = `${date}|afternoon|${windowStart ?? ""}`;
    const prepare = async (): Promise<boolean> => {
      const pause = await readPause(this.d.store, date);
      if (!pause?.on) {
        // The pause's start time stays the mid-day one (the summary and `status` name it); only the flag and the reason change.
        await updatePause(this.d.store, date, { on: true, since: pause?.since ?? startedAt, reason: AFTERNOON_PAUSE_REASON });
        this.d.log?.("info", "afternoon_closeout", { date, step: "paused" });
      }
      return true;
    };
    let ready = await this.preparePause("afternoon", prepare);
    if (ready === "unsaved") this.pauseOnlyInMemory = { date, which: "afternoon" };
    let result;
    try {
      const r1 = this.r1For(date, `${date}|afternoon|${windowStart ?? ""}`);
      result = await closeOut(this.closeoutDeps(), date, { ...(retry ? { alert: false, path: "midday", maxRounds: 1, waitForOwnSells: false, ...(only ? { onlySymbols: only } : {}) } : { alert: false, path: "midday", extraFillWait: { closeout: "afternoon load window" } }), ...(timing ? { timing } : {}), ...(r1 ? { r1 } : {}) });
    } finally {
      if (res) this.afternoonLastCost = res.used;
    }
    this.d.log?.("info", "afternoon_closeout", { date, step: retry ? "retry" : "first", flat: result.flat, remaining: result.remaining.length });
    if (result.flat) {
      // Group 1, round 1 (Michael's request of 2026-11-17): the flat mark is written only for the window this close-out was closing; if a
      // new window started meanwhile (it cannot while this is pending, but a second guard), it is not marked flat by an older close-out.
      // Entry 240: an unreadable day is not a newer window: the close-out stays due and the next try marks it.
      this.afternoonLastRemaining = [];
      if (ready === "unsaved") ready = await this.preparePause("afternoon", prepare, true);
      if (ready !== "run") return this.flatWithoutDatabase(date, "afternoon", key);
      const dayNow0 = await this.d.store.getDay(date).catch(() => undefined); // (nothing is left to sell, so a slow answer is waited for)
      if (dayNow0 === undefined) return this.flatWithoutDatabase(date, "afternoon", key, true);
      const startNow = afternoonLoadStart(dayNow0)?.toISOString() ?? null;
      if (windowStart !== null && startNow !== windowStart) {
        this.d.log?.("warn", "afternoon_closeout_stale", { date, windowStart, startNow });
        return;
      }
      return this.markCloseoutFlat(date, "afternoon", key, AFTERNOON_FLAT_PHASE, {}, () => this.afternoonDone(date));
    }
    this.afternoonLastRemaining = result.remaining;
    if (this.afternoonAlertDate !== this.afternoonAttemptDate) {
      this.afternoonAlertDate = this.afternoonAttemptDate; // once a window (its date and start; Michael's request of 2026-11-17)
      await this.say("alerts", `**Michael: the close-out after the afternoon load window is NOT FLAT yet: ${result.remaining.length > 0 ? result.remaining.join(", ") : "the positions could not be listed"}.** New entries stay paused.${ready === "unsaved" ? NOT_FLAT_WITHOUT_DB : ""} I keep trying (20 seconds apart, longer while nothing sells, at most a minute) within 60 Alpaca requests a minute; the regular close-out takes over at its time.`, { mentionOwner: true });
    }
  }

  private async afternoonDone(date: string): Promise<void> {
    await this.say("trading", "Afternoon load window over: the close-out after it is done and the account is flat. Entries stay paused.");
    const dayNow = await this.d.store.getDay(date).catch(() => null);
    const lastEntryAt = dayNow ? (middayTimes(dayNow)?.lastEntryAt ?? null) : null;
    // Group 2, round 1: what really comes next, as the mid-day line says it (the stop flag, the daily loss stop, no entries left), else
    // what `go` does.
    const now = this.d.now();
    const blocked = dayNow && lastEntryAt ? (await this.middayBlocked(dayNow, now, lastEntryAt).catch(() => null))?.blocked ?? null : null;
    const refusal = dayNow && lastEntryAt && now < lastEntryAt ? await this.goRefusalLine(dayNow, now) : null;
    const next = blocked ?? refusal ?? (lastEntryAt && now < lastEntryAt ? `\`go\` resumes a normal afternoon until ${centralClock(lastEntryAt)} (the last entry).` : "");
    await this.say("commands", ["**Afternoon load window over**", "- Entries paused and the account is flat", "- Trading does not resume on its own", ...(next ? [`- Next: ${next}`] : []), "- The regular close-out and the daily summary run as usual"].join("\n"));
  }

  // What to tell Michael comes next while paused and flat: what really blocks trading (the stop flag, the daily loss stop, no entries
  // left today), or else what `go` does.
  private async middayBlocked(day: DayRecord, now: Date, lastEntryAt: Date): Promise<{ blocked: string | null; stop: StopFlag | null; lossStop: boolean; goLine: string }> {
    const stop = await this.d.store.getControl<StopFlag>(CONTROL_STOP).catch(() => null);
    const lossStop = Boolean(stop?.on && stop.reason.startsWith("daily loss stop"));
    // Wording only: after a daily loss stop, is the loss still past the limit (then `resume` would be stopped again)?
    const equity = lossStop ? ((await this.d.broker.getAccount().catch(() => null))?.equity ?? null) : null;
    const refusal = await this.goRefusalLine(day, now);
    return { blocked: blockedNext({ stop, now, lastEntryAt, lossPast: lossPast(day, equity) }), stop, lossStop, goLine: refusal ?? `Send \`go\` to trade until ${centralClock(lastEntryAt)} (the last entry).` };
  }

  // Piece 5 (round 2, group 2 B3 of round 1): in pause-list mode, the lines that offer `go` say instead why a `go` now would be refused (the
  // same reasons the `go` command gives: commands.ts pauseGoRefusal). Null otherwise (with LIVE_LIST_TIME "off" always, so the lines are as
  // before). Reads only; a failed read gives null (the old line).
  private async goRefusalLine(day: DayRecord, now: Date): Promise<string | null> {
    if (!this.pauseListMode(day)) return null;
    try {
      const cur = currentPause(await readPause(this.d.store, day.tradeDate), await readPause2(this.d.store, day.tradeDate));
      const refusal = await this.commands.pauseGoRefusal(day, cur.n, now);
      return refusal ? `A \`go\` now would be refused: ${refusal}.` : null;
    } catch {
      return null;
    }
  }

  // The morning in one line for `commands`, and what happens next.
  private async middayMorningLine(date: string, day: DayRecord, pauseAt: Date): Promise<string> {
    const mt = middayTimes(day)!;
    const now = this.d.now();
    const stored = await this.d.store.listOrders(date).catch(() => []);
    const sent = stored.filter(isSentEntry).length;
    // Michael's mid-day build of 2026-11-16, item 4: the line is written right after the close-out is flat, when a few entries can still be
    // stored as working although Alpaca has filled them (on 2026-11-16 it said 3,481 filled; Alpaca and the records later said 3,483). Those
    // are looked up at Alpaca by client id: at most MORNING_LINE_LOOKUPS, once each, no retry (a failed lookup keeps the stored status and the
    // line says how many it could not confirm). Messaging only; read-only lookups while paused and flat.
    // Group 2, round 1: the lookups run inside the mid-day step, so they stop after MORNING_LINE_LOOKUP_MS in all (each one is also cut
    // off at what is left of that time; the request itself may finish later, unread): the step is never held up longer than that.
    const notFinal = stored.filter((o) => isSentEntry(o) && (o.status === "intent" || o.status === "submitted"));
    let lateFilled = 0;
    let looked = 0;
    let unconfirmed = 0;
    const lookDeadline = Date.now() + MORNING_LINE_LOOKUP_MS;
    for (const o of notFinal.slice(0, MORNING_LINE_LOOKUPS)) {
      const left = lookDeadline - Date.now();
      if (left <= 0) break;
      looked++;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const cutOff = new Promise<undefined>((res) => (timer = setTimeout(() => res(undefined), left)));
      const a = await Promise.race([this.d.broker.findOrderByClientId(o.clientOrderId).catch(() => undefined), cutOff]);
      clearTimeout(timer);
      if (a === undefined) unconfirmed++;
      else if (a && a.status === "filled") lateFilled++;
    }
    unconfirmed += notFinal.length - looked;
    const filled = stored.filter((o) => o.status === "filled").length + lateFilled;
    // Michael's item 3 of 2026-11-13 (afternoon): entries Alpaca refused (status "failed": a definite refusal, nothing sent) shown apart.
    const refused = stored.filter((o) => o.status === "failed").length;
    const account = await this.d.broker.getAccount().catch(() => null);
    const start = day.dayStartEquity;
    const hold = await readHold(this.d.store, date).catch(() => false);
    const { blocked } = await this.middayBlocked(day, now, mt.lastEntryAt);
    const until = centralClock(mt.resumeUntil);
    const last = centralClock(mt.lastEntryAt);
    const next =
      blocked ??
      (hold
        ? `\`hold\` is set: after a deploy I stay paused. Send \`go\` to trade until ${last} (the last entry).`
        : now >= mt.resumeUntil
          ? lateResumeLine(until, last)
          : flatNextShort({ until, last, pauseLists: this.pauseListMode(day) }));
    // A worker that started after the open counts Alpaca's rate-limit answers only from its start: said, as in session 2's.
    const countedSince = this.startedAtMs !== null && day.openAt !== null && this.startedAtMs > day.openAt.getTime() ? new Date(this.startedAtMs) : null;
    return sessionDone({ n: 1, from: day.openAt!, to: pauseAt, sent, filled, unconfirmed, refused, rateLimitAnswers: this.d.governor.stats().rateLimitAnswers, countedSince, start, equity: account?.equity ?? null, next });
  }

  // The second session in one line for `commands` (2026-12-06), written when the second close-out is flat, in the same form as the morning's
  // line: the entries sent since trading resumed after the first pause (the same bounded lookups of entries still stored as working: at most
  // MORNING_LINE_LOOKUPS, once each, no retry, within MORNING_LINE_LOOKUP_MS in all), the day's P and L so far (the day's start equity is the
  // only stored base), Alpaca's rate-limit answers as the governor counts them (from the worker's start when that was after the open, said
  // so; otherwise since the last daily summary, as the morning line), and what happens next at the second pause. Messaging only.
  private async session2Line(date: string, day: DayRecord, pauseAt: Date): Promise<string> {
    const mt = middayTimes(day)!;
    const now = this.d.now();
    const p1 = await readPause(this.d.store, date).catch(() => null);
    const fromMs = p1?.resumedAt ? Date.parse(p1.resumedAt) : (mt.pauseAt.getTime());
    const stored = (await this.d.store.listOrders(date).catch(() => [])).filter((o) => o.createdAt && Date.parse(o.createdAt) >= fromMs);
    const sent = stored.filter(isSentEntry).length;
    const notFinal = stored.filter((o) => isSentEntry(o) && (o.status === "intent" || o.status === "submitted"));
    let lateFilled = 0;
    let looked = 0;
    let unconfirmed = 0;
    const lookDeadline = Date.now() + MORNING_LINE_LOOKUP_MS;
    for (const o of notFinal.slice(0, MORNING_LINE_LOOKUPS)) {
      const left = lookDeadline - Date.now();
      if (left <= 0) break;
      looked++;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const cutOff = new Promise<undefined>((r) => (timer = setTimeout(() => r(undefined), left)));
      const a = await Promise.race([this.d.broker.findOrderByClientId(o.clientOrderId).catch(() => undefined), cutOff]);
      clearTimeout(timer);
      if (a === undefined) unconfirmed++;
      else if (a && a.status === "filled") lateFilled++;
    }
    unconfirmed += notFinal.length - looked;
    const filled = stored.filter((o) => o.status === "filled").length + lateFilled;
    const refused = stored.filter((o) => o.status === "failed").length;
    const account = await this.d.broker.getAccount().catch(() => null);
    const start = day.dayStartEquity;
    const hold = await readHold(this.d.store, date, 2).catch(() => false);
    const { blocked } = await this.middayBlocked(day, now, mt.lastEntryAt);
    const until = centralClock(mt.resumeUntil);
    const last = centralClock(mt.lastEntryAt);
    const next =
      blocked ??
      (hold
        ? `\`hold\` is set for the second mid-day pause: after a deploy I stay paused. Send \`go\` to trade until ${last} (the last entry).`
        : now >= mt.resumeUntil
          ? lateResumeLine(until, last)
          : flatNextShort({ until, last, pauseLists: this.pauseListMode(day) }));
    // Rounds 2 and 3 (G2-3a): the governor's count starts when this process starts and again after each daily summary (resetDayStats). A
    // process that started after today's open counts only from its start, so the line says so; otherwise the count covers the whole session,
    // and the line has no qualifier, as the morning line.
    const startedAfterOpen = this.startedAtMs !== null && day.openAt !== null && this.startedAtMs > day.openAt.getTime();
    return sessionDone({ n: 2, from: new Date(fromMs), to: pauseAt, sent, filled, unconfirmed, refused, rateLimitAnswers: this.d.governor.stats().rateLimitAnswers, countedSince: startedAfterOpen ? new Date(this.startedAtMs!) : null, start, equity: account?.equity ?? null, next });
  }

  // Round 2 of 2026-12-06 (G2-3b): a mid-day line written at or after the end of the automatic resume (1:30 PM, or the last entry if
  // earlier) already says what the 1:30 note would (a deploy no longer resumes on its own; `go` does), so the note's day phase is written
  // and the note is not repeated. Messaging only; a failed write only lets the note follow too.
  private async lateLineNoted(date: string, day: DayRecord): Promise<void> {
    const mt = middayTimes(day);
    if (!mt || this.d.now() < mt.resumeUntil) return;
    await setPhase(this.d.store, date, MIDDAY_NOTE_PHASE, this.d.now().toISOString()).catch(() => undefined);
  }

  // After the mid-day close-out is flat: the start-up decision (once per start, after this start's first read of commands, so a
  // `hold` sent while the worker was down counts), and the 1:30 PM note.
  private async middayFollowUps(date: string, day: DayRecord, mt: { pauseAt: Date; resumeUntil: Date; lastEntryAt: Date }, now: Date): Promise<void> {
    // Also only after the loss stop's first check since this start (with today's equity history) has worked, so a resume can never
    // come before a loss stop that the restart has not seen yet.
    if (!this.middayStartupDone && this.lastCommandReadOk !== null && this.lossRederivedDate === date) {
      this.middayStartupDone = true;
      // Michael's request A of 2026-12-06 (design point 5): the decision is about whichever pause is current (currentPause): the second once
      // it has started, else the first; its own record, hold and flat mark. On a day with one pause this is the first, as before.
      const cur = currentPause(await readPause(this.d.store, date), await readPause2(this.d.store, date));
      const n: PauseNo = cur.n;
      const pause = cur.pause;
      const hold = await readHold(this.d.store, date, n);
      const { blocked, stop, lossStop, goLine } = await this.middayBlocked(day, now, mt.lastEntryAt);
      const deploy = this.startInfo?.deploy === true;
      const release = this.startInfo?.release ?? "unknown";
      // Only a start after the pause began is a mid-day start (a start before it, such as an evening deploy, is not).
      const startedAfterPause = Boolean(pause?.since) && this.startedAtMs !== null && this.startedAtMs > Date.parse(pause!.since!);
      // Michael, 2026-11-12 (afternoon): once the afternoon load window has started, a start never resumes on its own (the pause after
      // that window has no automatic return to normal trading).
      let action: StartupAction | "stay-no-list" = afternoonLoadStart(day) ? "none" : startupAction({ pause, hold, flat: pauseFlat(day, n), deploy, now, resumeUntil: mt.resumeUntil, stop, startedAfterPause });
      // Michael's decision 2 of 2026-12-13 (night): "a mid-day deploy after an empty or failed pause list keeps the pause on, consistent with
      // my answer 4 (a go is refused then, so a deploy must not end the pause either)". Only in pause-list mode (with LIVE_LIST_TIME "off"
      // nothing more is read). The same check `go` makes (pause-list.ts pauseNoListRefusal); a failed check keeps the pause on (fails closed;
      // builder's reading). A pause whose list is simply not written yet (no empty or failed list) resumes as before.
      let noList: string | null = null;
      let noListUnread = false;
      if (action === "resume" && this.pauseListMode(day)) {
        try {
          noList = await this.commands.pauseNoListRefusal((await this.d.store.getDay(date)) ?? day, n, now);
        } catch {
          noListUnread = true;
        }
        if (noList !== null || noListUnread) action = "stay-no-list";
      }
      if (action !== "none") this.d.log?.("info", "midday_startup", { action, deploy, release, ...(n === 2 ? { pause: 2 } : {}), ...(noListUnread ? { listCheck: "failed" } : {}) });
      const late = now >= mt.lastEntryAt;
      // The second pause is named in these messages; the first pause's keep their words.
      const during = n === 2 ? " during the second mid-day pause" : "";
      if (action === "resume") {
        await updatePause(this.d.store, date, { on: false, resumedAt: now.toISOString(), resumedBy: "deploy", deployedAt: now.toISOString() }, n);
        // Piece 5 (round 2, group 2 B3 of round 1): in pause-list mode, while the "list pending" hold still refuses entries, say so instead of
        // "same limits as this morning" (as the `go` reply does). Wording only: the deploy ends the pause as before.
        // Round 5 (group 2 round 4 B1; wording only): a session whose list step has no outcome yet never gets its list once this deploy has
        // ended the pause (the step records "skipped"), so the words are read from that view (pause-list.ts resumedBeforeListView).
        const h = this.pauseListMode(day) && now < mt.lastEntryAt ? await this.d.store.getDay(date).catch(() => day).then((d) => this.commands.holdWordsFor(d ? resumedBeforeListView(d, n, now) : d, now)).catch(() => null) : null;
        await this.say("commands", h ? `Resumed after release ${release} (deployed while flat${during}), but ${h.words}, so entries stay refused (the "list pending" hold) ${h.until}.` : `Resumed after release ${release} (deployed while flat${during}): same limits as this morning; the loss stop counts from the open.`);
      } else if (action === "stay-plain-restart") {
        await this.say("alerts", `**Michael: I restarted during ${n === 2 ? "the second mid-day pause" : "the mid-day pause"} without a new release, so I stay paused.** ${blocked ?? goLine}`, { mentionOwner: !late && !lossStop });
      } else if (action === "stay-hold") {
        await updatePause(this.d.store, date, { deployedAt: now.toISOString() }, n);
        await this.say("commands", `Release ${release} started while flat and paused${during}. \`hold\` is set, so I stay paused. ${blocked ?? goLine}`);
      } else if (action === "stay-no-list") {
        // Decision 2 (night): as stay-stop, the deploy is recorded and the pause stays on; the line says why, in the words `go` would use.
        await updatePause(this.d.store, date, { deployedAt: now.toISOString() }, n);
        await this.say(
          "commands",
          noList !== null
            ? `Release ${release} started while flat and paused${during}. I stay paused, since a \`go\` now would be refused: ${noList}.`
            : // Decision 1 of 2026-12-14 (wording only; groups 1 and 2 round 4 notes): when `go`'s own refusal could not be read either, never
              // "Send `go` to trade", since `go` makes this list check itself and is refused if there is no list.
              `Release ${release} started while flat and paused${during}. I stay paused: I could not check whether this session has a live list, so I do not resume on my own. ${blocked ?? (goLine.startsWith("A `go` now would be refused") ? goLine : `Send \`go\` to try (until ${centralClock(mt.lastEntryAt)}, the last entry): it checks this session's list first and is refused if there is none.`)}`,
        );
      } else if (action === "stay-stop") {
        await updatePause(this.d.store, date, { deployedAt: now.toISOString() }, n);
        await this.say("commands", `Release ${release} started while flat and paused${during}, so I stay paused. ${blocked ?? goLine}`);
      } else if (action === "stay-late") {
        await updatePause(this.d.store, date, { deployedAt: now.toISOString() }, n);
        await this.say("commands", `Release ${release} started while flat and paused${during}, but it is ${centralClock(mt.resumeUntil)} or later, so I stay paused. ${blocked ?? goLine}`);
      }
    }
    // The 1:30 note: only after this start's decision (so it can never contradict it), and only while there is still time to trade. One note
    // a day (`midday1330`), about whichever pause is current at 1:30 PM (2026-12-06): the second once it has started, else the first.
    if (this.middayStartupDone && now >= mt.resumeUntil && middayFlat(day) && !day.phases[MIDDAY_NOTE_PHASE]) {
      const cur = currentPause(await readPause(this.d.store, date), await readPause2(this.d.store, date));
      // Round 2 (G2-3b): while the second close-out has started and is not flat yet, the note waits (nothing is written); once flat, the
      // session 2 line says what comes next (lateLineNoted), or this note does.
      if (cur.n === 2 && cur.pause?.on && !midday2Flat(day)) return;
      const pause = cur.pause;
      if (pause?.on && !pause.deployedAt && now < mt.lastEntryAt && !afternoonLoadStart(day)) {
        const { blocked } = await this.middayBlocked(day, now, mt.lastEntryAt);
        const refusal = blocked ? null : await this.goRefusalLine(day, now);
        await this.say("commands", `${centralClock(mt.resumeUntil)}: nothing was deployed, so I stay paused. ${blocked ?? refusal ?? `Send \`go\` to trade until ${centralClock(mt.lastEntryAt)} (the last entry), or nothing.`}`);
      }
      await setPhase(this.d.store, date, MIDDAY_NOTE_PHASE, now.toISOString());
    }
  }

  // The summary's mid-day lines: the cycle (paused, flat, resumed and how, or stayed paused) and, if this process started after the
  // open, which figures cover only the time since then.
  private async middaySummaryLines(date: string, day: DayRecord): Promise<string[]> {
    const lines: string[] = [];
    const mt = middayTimes(day);
    const pause = mt ? await readPause(this.d.store, date).catch(() => null) : null;
    if (mt && pause?.since) {
      const flatIso = middayFlat(day) ? day.phases[MIDDAY_PHASE] : undefined;
      const resumed = pause.resumedAt ? `resumed at ${centralClock(new Date(pause.resumedAt))} (${resumedByText(pause.resumedBy)})` : "stayed paused for the rest of the day";
      lines.push(`Mid-day cycle: paused at ${centralClock(new Date(pause.since))}, ${flatIso ? `flat at ${centralClock(new Date(flatIso))}` : "**never flat at mid-day**"}, ${resumed}.`);
    }
    // The second pause (2026-12-06): what it did, or why it did not run (once, design point 4); then each pause's re-screen.
    if (mt && secondPauseAt(day)) {
      const p2 = await readPause2(this.d.store, date).catch(() => null);
      const skipped = day.phases[MIDDAY2_SKIPPED_PHASE];
      if (p2?.since) {
        const flat2 = midday2Flat(day) ? day.phases[MIDDAY2_PHASE] : undefined;
        const resumed2 = p2.resumedAt ? `resumed at ${centralClock(new Date(p2.resumedAt))} (${resumedByText(p2.resumedBy)})` : "stayed paused for the rest of the day";
        lines.push(`Second mid-day pause: paused at ${centralClock(new Date(p2.since))}, ${flat2 ? `flat at ${centralClock(new Date(flat2))}` : "**never flat at the second pause**"}, ${resumed2}.`);
      } else if (typeof skipped === "string" && skipped) lines.push(`Second mid-day pause: did not run (${skipped}).`);
    }
    for (const n of [1, 2] as const) {
      const r = day.phases[rescreenPhase(n)];
      // Piece 5, answer 4: a second outcome with the second pause not run is the list built at its time while the mid-day pause stayed on.
      const at = n === 2 && !day.phases[MIDDAY2_PHASE] ? "the second pause's time (the mid-day pause still on)" : pauseName(n);
      if (typeof r === "string" && r) lines.push(`Re-screen at ${at}: ${rescreenWords(r)}.`);
    }
    if (this.startedAtMs !== null && day.openAt && this.startedAtMs > day.openAt.getTime()) {
      const t = centralClock(new Date(this.startedAtMs));
      const saved = this.d.governor.sessionLow?.includesSaved(date) ?? false; // the lowest budget takes in the figure saved before the restart
      lines.push(`Restarted at ${t}; the request figures${saved ? " (except the lowest budget)" : ""}, the live-update figures and the entry-expiry counts cover only the time since ${t}.`);
    }
    return lines;
  }

  // Sells positions carried over from an earlier close-out that ended not flat. The market is open, so this sends.
  private async carriedPhase(date: string): Promise<void> {
    this.closingOut = true;
    try {
      // Decision 2 of 2026-11-06: the day began with shares held, so the summary may call an unmatched sale "carried".
      // Not waited on: the sale never waits on the database.
      void setPhase(this.d.store, date, CARRIED_PHASE, this.d.now().toISOString()).catch(() => undefined);
      const result = await closeOut(this.closeoutDeps(), date, { alert: this.notFlatAlertDate !== date, path: "carried" });
      await this.setNotFlat(!result.flat, result.remaining, date);
    } finally {
      this.closingOut = false;
    }
  }

  // Decision 2 of 2026-11-06: waits (at most a minute) while Alpaca's request budget is below SUMMARY_MIN_BUDGET.
  private async summaryPace(): Promise<void> {
    const sleep = this.d.sleep ?? ((t: number) => new Promise<void>((r) => setTimeout(r, t)));
    for (let i = 0; i < 240 && this.d.governor.budget() < SUMMARY_MIN_BUDGET; i++) await sleep(250);
  }

  private async summaryPhase(date: string): Promise<void> {
    // The day's request figures are taken before the summary's own reads, so they describe the session, not the summary.
    // The lowest budget is the session's own (item 1a of 2026-12-29), read once more here if this worker has not read the saved figure yet.
    const low = this.d.governor.sessionLow;
    const requestsAtClose = this.d.governor.stats();
    await this.flushDigest(true);
    const day = (await this.d.store.getDay(date))!;
    if (low && day.openAt && day.closeAt) {
      low.startDay(date, day.openAt, day.closeAt);
      if (low.needsRead()) await this.d.store.getControl<SessionLowSaved>(sessionLowKey(date)).then((saved) => low.loaded(date, saved)).catch(() => undefined);
    }
    const [account, positions] = await Promise.all([this.d.broker.getAccount(), this.d.broker.listPositions()]);
    // Bring the stored entries up to date from the final fills before summarising (no sells: the day is over).
    await syncOrders(this.riskDeps(), day, { protect: false }).catch(() => undefined);
    const stored = await this.d.store.listOrders(date);
    // Fix of 2026-11-11: the day's orders are read in bounded windows (summary-listing.ts), not in one open-ended listing, which Alpaca
    // answered too slowly (about 28 s) and only in part on a day of about 8,000 orders.
    // The windows end 10 minutes past the close (the regular close-out's last sales, at the set time, 2:55 by default, are inside them); without a close time, a minute from now.
    const listUntil = day.closeAt ? new Date(day.closeAt.getTime() + 10 * 60_000) : new Date(this.d.now().getTime() + 60_000);
    // Only entries Alpaca has (the same rule as the lookups below) count as missing; refused or never-sent rows do not.
    const atAlpaca = stored.filter((s) => s.alpacaOrderId || s.status === "filled" || s.status === "submitted");
    const sliced = await listDaySliced(this.d.broker, summaryWindows(etInstant(date, "00:00"), day.openAt, listUntil), atAlpaca, () => this.summaryPace());
    const listed = { orders: sliced.orders, complete: sliced.complete };
    this.d.log?.("info", "summary_listing", { windows: sliced.windows, requests: sliced.requests, orders: sliced.orders.length, failedWindows: sliced.failedWindows, rereadWindows: sliced.rereadWindows, complete: sliced.complete });
    // Release A, fix 4, and Michael's decision 2 of 2026-11-06: every entry Alpaca's listing left out (71 on 2026-11-06) is fetched by
    // its client id, with no cap (the cap of 50 left 21 filled entries out on 2026-11-06), so the counts and the profit match the account.
    const listedIds = new Set(listed.orders.map((o) => o.clientOrderId));
    const missing = stored.filter((s) => !listedIds.has(s.clientOrderId) && (s.alpacaOrderId || s.status === "filled" || s.status === "submitted"));
    let lookupsFailed = 0;
    for (const s of missing) {
      await this.summaryPace();
      const found = await this.d.broker.findOrderByClientId(s.clientOrderId).catch(() => (lookupsFailed++, null));
      if (found) listed.orders.push(found);
    }
    if (missing.length > 0) this.d.log?.("info", "summary_orders_missing_from_listing", { missing: missing.length, lookupsFailed });
    // Decision 2 of 2026-11-06: sells are not stored, so a sell the listing left out (4 on 2026-11-06) is found from Alpaca's list of
    // the day's fills: every fill names its order, and an order not known yet is fetched by that id.
    let fillsCheck: { complete: boolean; found: number; stillMissing: number } | null = null;
    // Michael's item of 2026-12-08: the orders the day's sell fills name, for the "sells filled" count (summary.ts, sellOrdersFilled).
    let sellFillOrderIds: string[] | null = null;
    try {
      const fills = await this.d.broker.listFillsForDay(date, 400, () => this.summaryPace());
      sellFillOrderIds = sellFillIds(fills.fills);
      // The moved take-profit (2026-11-18): an order a listed replacement replaced is known too (its fills are inside the replacement's).
      const known = knownOrderIds(listed.orders);
      const unknown = [...new Set(fills.fills.map((f) => f.orderId).filter((id) => id && !known.has(id)))];
      let found = 0;
      for (const id of unknown) {
        if (known.has(id)) continue; // a leg of an order fetched a moment ago
        await this.summaryPace();
        const o = await this.d.broker.getOrderById(id).catch(() => null);
        if (!o) continue;
        listed.orders.push(o);
        for (const x of [o, ...flattenLegs(o)]) known.add(x.id);
        found++;
      }
      fillsCheck = { complete: fills.complete, found, stillMissing: unknown.filter((id) => !known.has(id)).length };
      if (unknown.length > 0) this.d.log?.("info", "summary_fills_check", fillsCheck);
    } catch (err) {
      this.d.log?.("warn", "summary_fills_check_failed", { error: (err as Error).message.slice(0, 120) });
    }
    const result = computeDay(listed.orders);
    const fees = estimateFees(date, result.fills);
    const prev = await this.d.store.getControl<FeesRunning>(CONTROL_FEES).catch(() => null);
    const running = addToRunning(prev, date, fees.total);
    await this.d.store.setControl(CONTROL_FEES, running).catch(() => undefined);
    const text = formatSummary({
      day,
      stored,
      refusals: await this.d.store.listRefusals(date),
      alpacaOrders: listed.orders,
      account,
      peak: await this.d.store.getControl(peakKey(date)),
      stop: await this.d.store.getControl<StopFlag>(CONTROL_STOP),
      flat: positions.length === 0,
      requests: { ...requestsAtClose, lowestBudget: low?.lowestFor(date) ?? null },
      feesRunning: running.total,
      // Complete if every window was read, or if what a failed window hid was all found by the lookups and the fills check.
      listComplete: lookupsFailed === 0 && (listed.complete || (fillsCheck !== null && fillsCheck.complete && fillsCheck.stillMissing === 0)),
      // A load day reports its morning window; a normal day with `load afternoon` reports the afternoon window.
      loadWindow: isLoadDay(day) ? loadWindow(day) : afternoonLoadWindow(day),
      loadWindowKind: isLoadDay(day) ? "morning" : "afternoon",
      afternoonOnLoadDay: isLoadDay(day) ? afternoonLoadWindow(day) : null,
      ...(isLoadDay(day) || afternoonLoadWindow(day) ? { loadExtras: { orderStream: this.orderStreamStats(), entryExpiry: { ...this.entryExpiry.loadCounts } } } : {}),
      stopGap: this.stopGapDate === date ? this.stopGap.totals() : await this.d.store.getControl<StopGapDay>(stopGapKey(date)).catch(() => null),
      carriedAtStart: Boolean(day.phases[CARRIED_PHASE]),
      fillsCheck,
      middayLines: await this.middaySummaryLines(date, day).catch(() => []),
      sellFillOrderIds,
    });
    await this.say("trading", text);
    await setPhase(this.d.store, date, "summary", this.d.now().toISOString());
    this.d.governor.resetDayStats();
    this.entryExpiry.resetDay();
  }
}
