// Watching what the gate set in motion: bring the stored entries up to date from Alpaca, check that every open
// entry still has a live exit resting at Alpaca, and stop the day if the daily loss limit is reached.
import { AlpacaError, type Order, type ReadNote } from "./alpaca-trading.ts";
import { activeOrdersOldestFirst } from "./order-index.ts";
import { FIRST_TRY_MOST, Reservation, RequestBudget, withReservation, type Refusal } from "./request-budget.ts";
import { inRequestScope, requestScope, type ScopeReservation } from "./request-scope.ts";
import type { ProtectionHooks, RoomNeed } from "./protection.ts";
import type { Broker } from "./broker.ts";
import { centralClock, etInstant } from "./time.ts";
import { DEFAULT_CLOSEOUT_MINUTES_BEFORE_CLOSE } from "./config.ts";
import { CONTROL_STOP, isLossStop, type DayRecord, type OrderRecord, type StopFlag, type Store } from "./store.ts";
import { OPEN_STATUSES, flattenLegs, openOrderIds, openSellQty, type LiquidateResult, type Liquidator, type Say } from "./sells.ts";
import { exitPairOn, isExitPair, pairBroken, pairStopLeg, pairTakeProfitFor } from "./exit-pair.ts";
import { NO_SUCH_ORDER, NOT_ANSWERED, stopInForce, takeWhole, UNANSWERED_STARTS_MS, type Trail } from "./trail.ts";
import { cancelAfterSettle, waitForRaise } from "./sells.ts";
import { noteShorts, shortSentence, type OnShort } from "./short-watch.ts";
import { CAPPED_PARTIAL_KEPT, CAPPED_PARTIAL_REASON, CAPPED_SETTLE_MS, CAPPED_SETTLE_STEP_MS, CAPPED_STUCK_HOW, cappedKeptLine, cappedNotFilledLine, cappedPartialFinal, cappedSoldLine, type CappedFinal } from "./capped-partial.ts";

export interface RiskDeps {
  broker: Broker;
  store: Store;
  now: () => Date;
  say: Say;
  liquidator: Liquidator;
  log?: (event: string, data?: Record<string, unknown>) => void;
  // The short-position check, fix 1 (Michael, 2026-12-17): told about every short the order sync's and the loss stop retry's positions reads
  // show (short-watch.ts). Never sends anything; no extra read.
  onShort?: OnShort;
  // Optional: the worker passes its own, so the loss stop remembers that it fired even when the stop flag cannot be read.
  lossMemory?: LossStopMemory;
  // The regular close-out's time in minutes before the close (the setting, Michael's night build request of 2026-11-16, item 4). The
  // loss stop's retry goes quiet one minute before it. Absent: the default, 5.
  closeoutMinutesBeforeClose?: number;
  // Optional: the order-rate governor. When given, the loss stop's retry never spends Alpaca's last requests (the reserve in force,
  // decision 7 of 2026-11-06; the fixed SAFETY_RESERVE when the governor does not say), and the first sale's requests (as Alpaca
  // counted them) are charged to the loss stop's budget.
  governor?: { budget(): number; reserve?(): number; stats?(): { requestsLastMinute: number } };
  // Item 3 of the night build: the clock first tries wait on for room (at most FIRST_TRY_WAIT_MAX_MS). Without it they go ahead at once.
  sleep?: (ms: number) => Promise<void>;
  // Optional: the worker passes its own, so the order sync remembers between runs (release A, fixes 1 and 4).
  syncMemory?: SyncMemory;
  // The speed release (Michael's decision 3): told about each sale of shares left without a stop, so the worker can measure it
  // against waiting 5 more seconds.
  // Since decision 3 of 2026-11-06 it is told when Alpaca accepts the sale (not after the sale has filled), with the sale's client id.
  onBareSale?: (sale: { symbol: string; shares: number; takeProfit: number | null; atMs: number; clientOrderId?: string }) => void;
  // The speed release, item 5 (shadow only): told about each account read of the loss stop, so the worker can log its own estimate
  // of equity beside Alpaca's. It never changes what the loss stop does.
  onAccountRead?: (account: { equity: number; cash: number }) => void;
  // Messaging only (the speed release, decision 6): a successful sale of shares left without a stop is handed here, so the worker can
  // post them as one alert a minute. Without it the sale is posted to `alerts` at once, as before. Failures are always posted at once.
  // `hidden` (the trailing stop, messaging only): its stop in force was a raised one the order list did not show, so the stack cannot say Alpaca
  // cancelled it; the stack itself cancelled what it could not confirm.
  onRemainderSold?: (symbol: string, shares: number, hidden?: boolean) => void;
  // Messaging only (Michael's answer 5 of 2026-11-30): the rest of an exit pair whose take-profit filled part was sold at market, as designed
  // (answer 3 of 2026-11-21). Handed here instead of posted to `alerts`; without it, posted as before. A sale that is refused, stuck, or not
  // seen filled is still posted to `alerts`.
  onPairRestSold?: (symbol: string, shares: number) => void;
  // Logging only (Michael's approval of 2026-11-10): what the worker knows about a symbol when a sale is noticed late (when the live
  // update reported the stop's cancel, the timed sync it set, syncs put off because one was running). Must not throw.
  lateNoticeContext?: (symbol: string) => Record<string, unknown>;
  // A4 (counting only): told about each fresh stop placed for a remainder, for the summary's stop-gap line. Must not throw.
  onFreshStop?: (x: { symbol: string; shares: number; cappedPartial?: boolean }) => void;
  // Logging only (capped entries, 2026-12-03): told once per entry when the missing-exit check finds the held exits of a cancelled entry
  // (heldExitsOfCancelledEntry), so the worker can store that entry's `capped_entry` row with the shares it bought. Must not throw.
  onHeldExitsOfCancelled?: (x: { clientOrderId: string; symbol: string; filledQty: number; qty: number; status: string }) => void;
  // Michael's item d of 2026-12-07 (capped-partial.ts): true for a capped entry whose 5 second cancel (of nothing filled, or of the unfilled
  // rest of a partly filled one) this worker sent. Such an entry, found cancelled with some of its shares bought and both exits cancelled,
  // gets the remainder route's fresh stop (or exit pair) instead of the missing-exit market sale. Not given (a test's own deps, or a restart
  // that forgot it): today's handling. Must not throw.
  cappedCancelSent?: (clientOrderId: string) => boolean;
  // The redesign of 2026-11-14, part 1: the shared request budget every retry, recheck and status check draws from (request-budget.ts).
  // The worker passes its own; without one, a budget of their own is kept in the sync's or the loss stop's memory.
  budget?: RequestBudget;
}

// Group 2, round 2 of the redesign (rule 6): when a budgeted try finds no room, the sync that comes for its next try first reads the order
// list and the positions (routine work from the same Alpaca bucket). So the next try waits until there is room for those reads and the try
// together, and at least 0.5, 1, 2, then 4 s after refusals in a row (`waits`, counted by the caller; a try that starts resets it). Before
// this, such a wait brought a whole sync forward about every half second, whose reads spent the refill the try was waiting for.
export const ROOM_WAIT_FIRST_MS = 500;
export const ROOM_WAIT_MAX_MS = 4_000;
function roomWaitUntil(d: Pick<RiskDeps, "budget" | "now" | "governor">, holder: { budget?: RequestBudget }, cls: "P1" | "P2", n: number, waits: number, nowMs: number, syncReads = 2, fiveSec = true, minuteCap?: number): number {
  const room = budgetOf(d, holder).roomFor(cls, n, fiveSec, syncReads, minuteCap);
  const roomAt = room.ok ? nowMs : room.at;
  return Math.max(roomAt, nowMs + Math.min(ROOM_WAIT_FIRST_MS * 2 ** Math.max(0, waits - 1), ROOM_WAIT_MAX_MS));
}

// The shared request budget for these deps: the worker's, else one kept in `holder` (a test's own memory), on the deps' clock.
function budgetOf(d: Pick<RiskDeps, "budget" | "now" | "governor">, holder: { budget?: RequestBudget }): RequestBudget {
  if (d.budget) return d.budget;
  holder.budget ??= new RequestBudget({ now: () => d.now().getTime(), remaining: () => d.governor?.budget() ?? 200 });
  return holder.budget;
}

// Logging only (Michael's approval of 2026-11-10): a shares-without-a-stop case noticed this long after Alpaca's cancel is logged as
// `late_notice`, with what the order sync was doing. By design it is noticed at once since A4 of 2026-11-12 (BARE_GRACE_MS is 0; it was
// about 3 seconds before); on 2026-11-10
// HIMS-38 was noticed 14.7 seconds after, with no cause in the records.
export const LATE_NOTICE_MS = 6_000;

// Michael's decision D of 2026-11-19 (logging only): the label on a `late_notice` for an entry whose fresh stop was dropped in the same look
// while the shares still showed as held. Group 2, round 1: the wording follows why it was dropped, so it is true in each case.
//   - Still covering the holding and filled: the fresh stop sold the shares itself and the positions read had not caught up (RIOT-19 on
//     2026-11-19): not a gap.
//   - Still covering and never held at Alpaca (rejected, or not found there): the shares had no stop from the bracket stop's cancel, so
//     `lagMs` is the gap.
//   - Still covering and ended another way (cancelled, expired): the gap began at the fresh stop's end, not at the bracket stop's cancel.
//   - No longer covering the holding (more shares held than it protects; its status is the last one known and it may still be working):
//     the stack has no stop of its own on the rest (group 2, round 2: they may carry a stop the stack did not place, or a stale positions
//     read may show shares that are gone, so the label does not say they are without a stop).
export const FRESH_NEVER_HELD = new Set(["rejected", "unknown_at_alpaca"]);
export function freshEndedLabel(f: { status: string; stopClientOrderId: string; msFromSent: number; covering: boolean }): Record<string, unknown> {
  const freshStop = { status: f.status, stopClientOrderId: f.stopClientOrderId, msFromSent: f.msFromSent, covering: f.covering };
  if (!f.covering) return { label: `fresh stop no longer covers the holding (last seen ${f.status}): more shares held than it protects, and the stack has no stop of its own on the rest; lagMs counts from the bracket stop's cancel`, notAGap: false, freshStop };
  if (f.status === "filled") return { label: "fresh stop filled: not a gap (lagMs counts from the bracket stop's cancel; the fresh stop sold the shares)", notAGap: true, freshStop };
  if (FRESH_NEVER_HELD.has(f.status)) return { label: `fresh stop never held at Alpaca (${f.status}): lagMs, from the bracket stop's cancel, is the gap`, notAGap: false, freshStop };
  return { label: `fresh stop ended (${f.status}): the gap began at its end, not at the bracket stop's cancel that lagMs counts from`, notAGap: false, freshStop };
}
// Fix C (Michael's approval of 2026-11-10): a sale reported as "not filled yet" gets its closing line when it fills; after this long
// without a fill seen, it is dropped without a line (the order sync deals with the shares again if they are still held); a partly filled exit
// pair's sale, whose first line was not posted, gets one line then (Michael's answer 5 of 2026-11-30).
export const AWAITING_FILL_MAX_MS = 2 * 60_000;
export interface AwaitingFill {
  // Group 2 of 2026-12-07 (NNN's missing closing line): the entry the sale was for. The map is keyed by the entry's client id for its
  // first sale and by the entry's id plus the sale's ids for a further sale of the same entry, so one record never replaces another.
  entryClientOrderId: string;
  symbol: string;
  qty: number;
  kind: "missing" | "bare";
  saleIds: string[];
  since: number;
  // Messaging only: a partly filled exit pair's sale (onPairRestSold); its "not filled yet" line was not posted.
  pairRest?: true;
  // Messaging only (group 2, round 11, B1): a remainder whose raised stop the copy did not show; the stack cancelled what was left of its exits.
  hidden?: true;
}

// Release A, fix 1. On 2026-11-04 Alpaca paper cancelled a bracket's stop 2 ms after its take-profit's first partial fill (655
// times that day; Alpaca's documentation says the stop is "adjusted to the remaining quantity" instead). Until the take-profit
// finishes, the rest of the position has no stop. If it is still like that this long after the stop was cancelled, the rest is
// sold. 604 of the 655 finished within 10 seconds, 90 took longer than 5.
// The speed release (Michael's decision 3, 2026-11-05): 3 seconds, counted from Alpaca's cancel. The live update of the stop's cancel
// wakes the entry at that moment (worker.ts; since the redesign of 2026-11-14 a look of the protection loop); the 10 second sync stays the backstop. On 2026-11-05, of 1,100 such
// cancels the take-profit finished on its own within 3 seconds in 827.
// A4 of the proposal of 2026-11-12 (Michael's approval): at once. The take-profit's rest is cancelled and a fresh stop placed for the
// shares left as soon as the stop's cancel is seen (the take-profits that would have finished on their own, about two thirds, are given
// up for that; the remainder ends at its fresh stop or the close-out).
export const BARE_GRACE_MS = 0;
// A5: how long the fast sale of a lost-exit entry waits for Alpaca's own cancel of its exits to free the share (this morning's cancels
// landed 0.05 to 1.06 seconds after the fill); if the share is still held by its exits after that, Alpaca kept them and nothing is sold.
export const FAST_LOST_EXIT_WAIT_MS = 2_500;
// Release A, fix 4: at most this many entries missing from Alpaca's listing are looked up by id in one sync, and an id Alpaca
// does not know is not asked again for this long.
export const MISSING_LOOKUPS_PER_SYNC = 10;
// Michael's item 4 of 2026-11-13 (afternoon): a sync that takes this long or longer logs the time of each of its steps (`sync_slow`).
export const SLOW_SYNC_MS = 2_000;
// Michael's decision of 2026-12-09 (evening), option F, records only: a walk record written while the sync's order list and positions are
// older than this is marked `staleView: true` (the ASO `bare_remainder` at 10:30:11 on 2026-12-09 was written from a view 8.2 s old).
export const STALE_VIEW_MS = 2_000;
// Option F, records only: how many single lookups `sync_slow` lists one by one (each loop's count, minimum, maximum and total cover them all).
export const SYNC_SLOW_LOOKUPS_LISTED = 40;
// Option F of 2026-12-09, records only: the list's age as a walk record carries it, marked `staleView` when older than STALE_VIEW_MS.
export function viewAge(ageMs: number): { listAgeMs: number; staleView?: true } {
  return ageMs > STALE_VIEW_MS ? { listAgeMs: ageMs, staleView: true } : { listAgeMs: ageMs };
}
// Option F of 2026-12-09, records only: one lookup loop's timing for `sync_slow` (each pair is [start ms after the sync began, length ms]).
export function lookupTimes(times: readonly (readonly [number, number])[]): { count: number; minMs: number | null; maxMs: number | null; totalMs: number; each: (readonly [number, number])[]; eachCut: boolean } {
  const ms = times.map((t) => t[1]);
  return { count: times.length, minMs: ms.length ? Math.min(...ms) : null, maxMs: ms.length ? Math.max(...ms) : null, totalMs: ms.reduce((a, b) => a + b, 0), each: times.slice(0, SYNC_SLOW_LOOKUPS_LISTED), eachCut: times.length > SYNC_SLOW_LOOKUPS_LISTED };
}
// B1 of 2026-12-10 (Michael's decision, records only): one lookup loop's tries for `sync_lookups`, from the notes the Alpaca client filled
// in, in the same order as that loop's times. `retried` counts the lookups sent more than once, `extraTries` the retries in all; `failedEach`
// lists only the lookups with a failed try, as [their place in the loop, tries sent, each failed try's answer]. A note still at 0 tries (a
// test's fake broker that ignores it) counts in `unknown`.
export function lookupTries(notes: readonly ReadNote[]): { retried: number; extraTries: number; unknown: number; failedEach: [number, number, (number | "network")[]][]; failedCut: boolean } {
  const failedAll: [number, number, (number | "network")[]][] = [];
  notes.forEach((n, i) => {
    if (n.failed.length > 0) failedAll.push([i, n.tries, [...n.failed]]);
  });
  return {
    retried: notes.filter((n) => n.tries > 1).length,
    extraTries: notes.reduce((a, n) => a + Math.max(0, n.tries - 1), 0),
    unknown: notes.filter((n) => n.tries === 0).length,
    failedEach: failedAll.slice(0, SYNC_SLOW_LOOKUPS_LISTED),
    failedCut: failedAll.length > SYNC_SLOW_LOOKUPS_LISTED,
  };
}
// Group 2, round 4 of the weekend build: how long after a live report of a completed stop cancel the sync keeps rechecking quickly while the
// list still shows that stop open.
export const LIVE_LAG_WATCH_MS = 30_000;
// Michael's change of 2026-11-13 (evening): the longest gap between those rechecks (since part 2 of the redesign each recheck is a look of the protection loop that runs
// inside a P2 reservation of the shared request budget, charged at what it sends, once for all the remainders it serves).
export const LIVE_LAG_RECHECK_MAX_MS = 2_000;
const MISSING_RETRY_MS = 60_000;
const MISSING_INTENT_AGE_MS = 10_000;
// The speed release, item 3: while Alpaca's live order updates are connected (they free symbols and report a stop's cancel at once),
// the 10 second sync is the backstop and reads only the orders of the last 10 minutes (at most 3 pages). An open entry older than
// that is looked up by its id instead: at most OLD_LOOKUPS_PER_SYNC in one sync, each at most every OLD_LOOKUP_EVERY_MS (as often as
// the normal-day sync used to read it). While the updates are NOT connected the sync reads everything since the oldest open entry,
// as before. On 2026-11-05 one entry held from 9:33 made every sync read about 2,600 entries (6 pages) by 2:00 PM.
export const RECENT_WINDOW_MS = 10 * 60_000;
export const RECENT_MAX_PAGES = 3;
export const OLD_LOOKUPS_PER_SYNC = 4;
// Group 1 review, round 1: at least this many, and enough that every older entry is looked up at least every OLD_LOOKUP_EVERY_MS
// (no slower than the normal-day sync of v9). An entry whose exit Alpaca just reported cancelled, expired or rejected (live updates,
// `mustLook`) is looked up on the very next sync, outside this budget, so the 3 second stop-gap sale also reaches an older entry.
export const OLD_LOOKUP_EVERY_MS = 30_000;

// Release 1 of 2026-11-09 (Michael's approval of parts A and C, builds/c2-proposal-2026-11-09.md): a cleanup sale that finds the
// shares held with no open order visible is tried again after 5 seconds, then 10, 20, and at most every 30 (part A, step 1), so a
// stuck symbol no longer holds up the sync. Michael hears once when a position is first stuck, once if it is still stuck after
// 5 minutes (part A, step 4), and once when it resolves (part C).
export const STUCK_RETRY_FIRST_MS = 5_000;
export const STUCK_RETRY_MAX_MS = 30_000;
// Item 3 of 2026-11-13: the first wait for a sale held by visible open orders (about one order sync, as before).
export const STUCK_VISIBLE_RETRY_FIRST_MS = 10_000;
// Michael's ruling 1 of 2026-11-14 (night), replacing the two waits above for an ordinary stuck retry (one without a timed-out fresh stop):
// each retry is one round (so it fits the 10 requests it reserves), and the next one is due this long after it, then runs as soon as the
// shared request budget has room (a room wake: checked locally, no request, until there is room). Rule 6: its limit is the budget's cap
// (75 a minute since Michael's decision 2 of 2026-11-17, 60 before; 15 in 5 seconds; shared); its wait grows while the budget has no room (0.5, 1, 2, then 4 s, `roomWaitUntil`).
export const STUCK_RETRY_MIN_GAP_MS = 2_000;
// Michael's answer of 2026-11-14 (night) on rulings 1 and 2: ordinary stuck retries stop at 45 of the budget's 60 a minute, leaving 15 for
// urgent work (unclear fresh-stop lookups, the 15 second limit's try of 13, timed-out stop checks and tries, and then close-out retries), so one
// stuck position whose sales Alpaca refuses can never fill the minute.
// Michael's decision 2 of 2026-11-17 (about 8:25 AM): "raise stuck sales to 60 a minute ... only in the version where urgent work keeps its 15
// (shared budget 75) and the three behaviour tests (timed-out stop, unclear stop) pass". So 60 of the shared 75 (BUDGET_PER_MINUTE); the
// last 15 stay for urgent work as before, and one refused stuck position still cannot fill the minute.
export const STUCK_RETRY_MINUTE_CAP = 60;
// Michael's decision of 2026-11-13 (item 2, first point): with the live updates down, an entry with a timed-out fresh stop is tried at
// least every 10 seconds (5, then 10), within the shared request budget.
export const STUCK_RETRY_MAX_NO_STREAM_MS = 10_000;
// Item 2 of 2026-11-13: while an entry's timed-out stop is known open and our cancel of it was accepted (or it shows pending cancel), no
// sale is tried; its status is checked instead (one lookup by client id when the sync's list does not show it): every 10 seconds with the
// live updates down, every 30 seconds with them up (the live update that it ended runs the sale at once). A sale try runs once it is known
// to have ended. Since the redesign of 2026-11-14 (part 1) these checks and the tries are class P1 of the shared request budget.
export const TIMED_OUT_PROBE_NO_STREAM_MS = 10_000;
export const TIMED_OUT_PROBE_STREAM_MS = 30_000;
export const TIMED_OUT_PROBE_FAIL_MAX_MS = 60_000;
// The redesign of 2026-11-14, part 1: what each budgeted try reserves before it starts (its most requests; section 3.2's table of the
// design). A sale try for an entry with a timed-out stop: clock and positions 2, open orders 1, a cancel 1, two looks 4, re-read 1, sale 3,
// last look 1. A status check of a timed-out stop, and the 15 second limit's look: its lookup by client id, and Alpaca's open orders if that
// lookup fails. The 15 second limit reserves its look and its first try separately (group 2, round 1 of the redesign).
export const TIMED_OUT_TRY_REQUESTS = 13;
export const TIMED_OUT_CHECK_REQUESTS = 2;
export const STUCK_ESCALATE_MS = 5 * 60_000;
// The redesign of 2026-11-14, part 1 (Michael's approval): the short retries of stuck entries are class P1 of the shared request budget
// (request-budget.ts: 75 a minute (60 before 2026-11-17) and 15 in any 5 seconds for every retry and check together, down to 20 of Alpaca's remaining). Each
// retry reserves STUCK_TRY_REQUESTS before it starts (one lookup plus one short round of the sale; at most 8 were measured in the simulator
// on 2026-11-09, the 2 more are margin); what it really sends is counted as it is sent. A retry that does not fit waits for room. A
// position's first sale is never refused (it is counted, as a first try).
export const STUCK_TRY_REQUESTS = 10;
// MICHAEL'S DECISION 1 OF 2026-11-17 (about 9:10 AM): "Cheap retry: build version C for real (admits on today's 10, sends 3, gives back 7)."
// While Alpaca's live order updates are connected, an ordinary stuck retry of a missing-exit sale whose entry shows no exit still open in the
// sync's own list, and which has nothing to cancel, skips the entry lookup and reads open orders and positions once, through the sell gate
// (2 requests); its round decides from that one read and the gate's sell reuses it while it is under a second old (1 request): 3 requests,
// where the full path sends about 10. It is still admitted on STUCK_TRY_REQUESTS (10) and gives the unused room back when the try ends.
// The sell gate's own check is unchanged (open orders first, then positions, less the sells it sent since), so it can never sell more than
// is held less the sells already open. Anything else (live updates down, a first try, a timed-out stop's try, the 15 second limit's sale,
// every remainder sale, the fast sale, anything to cancel) takes the full path. Bounds on the now cheaper loop (rule 6): admitted on 10
// within the stuck retries' 60 of the shared 75, the 15 in any 5 seconds, the floor of 20, and its 2 s gap after each try (no growing
// backoff for ordinary retries since 2026-11-14), so one stuck position may now take about 16 to 17 tries a minute (3 requests each, each
// admitted on 10 under the stuck retries' 60) where the full path takes about 6 of 10 (group 2, round 2; a simulator harness figure). An object so the tests can switch it off;
// nothing in the worker changes it.
export const CHEAP_RETRY = { on: true };
// Whether a stuck retry takes the cheap path: only an ordinary retry of a missing-exit sale (every remainder sale takes the full path), not
// the fast sale, with the live updates connected, nothing to cancel, and no sell leg of the entry open in the sync's own list. The sell gate's
// one read is then the only look: it counts any sell of ours it shows as holding the shares, and Alpaca's free-share count (`qtyAvailable`)
// caps the sale too, so a leg the open list does not show still cannot be oversold (group 2, round 1: the gate's check, not the list, is
// what makes it safe).
export function cheapRetryApplies(c: { ordinaryRetry: boolean; kind: "missing" | "bare"; fast: boolean; streamLive: boolean; alsoCancel: number; listedCopy: Order }): boolean {
  return CHEAP_RETRY.on && c.ordinaryRetry && c.kind === "missing" && !c.fast && c.streamLive && c.alsoCancel === 0 && !flattenLegs(c.listedCopy).some((l) => l.side === "sell" && OPEN_STATUSES.has(l.status));
}
export interface StuckEntry {
  // Group 2 review of 2026-11-12: true when the stuck case is a remainder the stack is trying to give a fresh stop (A4), so the alerts say
  // "protect or sell", not only "sell". Since Michael's answer of 2026-11-14 (night) on ruling 1 it is also read by the order sync: such a
  // remainder seen with no exits, before any fresh stop was recorded for it (`freshStopRecorded`), still gets its fresh stop.
  protecting?: boolean;
  // Group 1, rulings round 1: a fresh stop was recorded for this entry (placed, unclear, or found resting). From then on, a remainder seen
  // with no exits is sold at market as before (A4: once its fresh stop is gone, the missing-exit check sells it).
  freshStopRecorded?: boolean;
  symbol: string;
  since: number;
  nextAt: number;
  delayMs: number;
  alerted: boolean;
  escalated: boolean;
  // Michael's decision of 2026-11-09 (after group 1 round 2 of release 1): when it was last tried, so the shared request budget's room goes
  // to the stuck entry that has waited longest (taking turns), and the reason given in its last alert, for the 5 minute alert.
  lastTriedAt: number;
  why: string;
  // Messaging only (group 2, round 3 of the night release): the entry's fresh stop that hit the 15 second limit was still working at
  // Alpaca at the last try (the sale's own read showed it holding the shares), and whether Alpaca accepted our cancel of it. Read by the
  // 5 minute alert alone, so it tells the truth (a stop resting at Alpaca, not "no protective stop"); never by the retry or the sale.
  restingStop?: { stopClientOrderId: string; cancel: "accepted" | "refused" | "pending" | "not sent" };
  // Item 3 of 2026-11-13: the wait for a sale held by visible open orders (10 s, doubling to 30). Since Michael's ruling 1 of 2026-11-14
  // (night) such a sale is tried again 2 s later as soon as the budget has room, so this is always 0 (kept so a stored record reads alike).
  visibleDelayMs?: number;
  // Messaging only (Michael's ruling 1 of 2026-11-14, night: a retry is one round, so its sale often fills after the round's last look):
  // when a retry last sent a sale that had not filled yet. Shares found gone within AWAITING_FILL_MAX_MS of it are reported "sold".
  saleSentAt?: number;
  // The redesign of 2026-11-14 (group 2, round 2): retries refused for lack of room in a row (their wait grows); reset when one starts.
  roomWaits?: number;
}

export class SyncMemory {
  // When this worker first saw an entry with its stop gone and shares left (used when Alpaca gives no cancel time).
  readonly bareSeen = new Map<string, number>();
  // Client ids Alpaca answered "not found" for, and until when not to ask again.
  readonly notFoundUntil = new Map<string, number>();
  // Release B: the latest copy of each open entry (with its exit legs) as Alpaca showed it to the last sync, and when that sync
  // finished. The live order updates read these instead of asking Alpaca again.
  readonly lastSeen = new Map<string, Order>();
  lastSyncAt = 0;
  // The speed release, item 3: when each open entry older than the recent window was last looked up by its id.
  readonly oldLookedAt = new Map<string, number>();
  // Entries (client ids) whose exit leg the live updates just reported cancelled, expired or rejected: looked up on the next sync.
  readonly mustLook = new Set<string>();
  // Release 1 of 2026-11-09: entries (client ids) whose cleanup sale could not sell their shares, with the retry and alert state.
  readonly stuck = new Map<string, StuckEntry>();
  // The trailing stop: entries whose stop could not be told from Alpaca's records once (cleanupSale).
  readonly stopUnknown = new Set<string>();
  // ... and those whose lookup Alpaca did not answer: since when, and when it is asked again (UNANSWERED_STARTS_MS, trail.ts).
  // (Not for an entry whose stop or exits a live update reported cancelled: that is news of a loss, acted on as before.)
  readonly liveLossTold = new Set<string>();
  // The lookup of its stop running for an entry now (at most one an entry): told that the entry's loss became known, it is left (StopLookup).
  readonly stopLookups = new Map<string, () => void>();
  // Entries whose own action is before its stop's lookup (a raise's wait, the lookup of the entry itself): a live report of a loss is taken then too
  // (group 1, round 9, B1 (a); case 5, Michael's answer 2 of 2026-12-01, 2:25 PM).
  readonly entryLookups = new Set<string>();
  // The trailing stop's lookups of a whole copy's hidden stop, account-wide, with trailing on only (group 2, round 9, B1; Michael's answer 5 of 2:25 PM:
  // lookups that delay safety steps "need a limit and a backoff", and his answer 2 of 7:30 PM). Every request they send is counted: the entry's own
  // lookup a try begins with and each attempt of its stop's lookups, the client's own retries included. Limits (WHOLE_REQUESTS, each kind its own):
  // entries not tracked since a restart 60 a minute and 10 in 5 s, tracked ones 36 and 9, as counted (a try's three are counted at its turn, so a
  // 5 s span can see up to 12 sent: group 2 measured it, round 10); and only while Alpaca's remaining requests are at least
  // WHOLE_LOOKUP_MIN_REMAINING. At the limit nothing more is sent (the client sends no further retry) and a try waits, sending nothing: looked at
  // again by the order sync's first look 5 s later, then 10 s (WHOLE_BLOCKED_*, the sync's own pace), with no timer of its own; reset at its turn.
  // Turns are fair: a try starts only when no other entry of its kind waiting for one (asked in the last WHOLE_TURN_STALE_MS) was looked up longer
  // ago (never looked up first, then the one waiting longest). A lookup Alpaca does not answer keeps its own pace (0.5 s, then 20, 40 and every 60 s, UNANSWERED_STARTS_MS). Kept: the last minute's
  // times; at most 2,000 entries each; dropped when the entry closes.
  readonly wholeRequests: { untracked: number[]; tracked: number[] } = { untracked: [], tracked: [] };
  readonly wholeWaiting = new Map<string, { at: number; kind: WholeKind }>(); // entry: when it last asked for a turn, and its kind
  readonly wholeLastTry = new Map<string, number>(); // entry: when it last got one
  readonly wholePrepaid = new Map<string, number>(); // entry: attempts of its try already counted
  readonly wholeRepeated = new Set<string>(); // entries whose try had its one repeat
  // 0 when `need` more requests may be sent now; else how long until they may (at least 250 ms, at most 5 s).
  wholeRoomInMs(now: number, remaining: number, kind: WholeKind, need = 1): number {
    const times = this.wholeRequests[kind];
    const [perMinute, per5s] = WHOLE_REQUESTS[kind];
    while (times.length > 0 && now - times[0]! >= 60_000) times.shift();
    const in5 = times.filter((x) => now - x < 5_000);
    if (remaining < WHOLE_LOOKUP_MIN_REMAINING) return 1_000;
    if (times.length + need > perMinute) return Math.min(5_000, Math.max(250, times[Math.max(0, times.length + need - 1 - perMinute)]! + 60_000 - now));
    if (in5.length + need > per5s) return Math.min(5_000, Math.max(250, in5[Math.max(0, in5.length + need - 1 - per5s)]! + 5_000 - now));
    return 0;
  }
  // A try that got no turn: how long before it is looked at again, 5 s, then 10 s each time after (WHOLE_BLOCKED_FIRST_MS doubled once to
  // WHOLE_BLOCKED_MAX_MS, the order sync's own pace; a look is not free: the protection loop reads), reset when it gets one. Kept for at most 2,000
  // entries, dropped when the entry closes.
  // No timer is set for it (a pending wake holds the trail's raises back): the order sync's next look after `nextMs` brings it back.
  readonly wholeBackoff = new Map<string, { ms: number; nextMs: number }>();
  wholeBlocked(id: string, now: number, roomInMs = 0): number {
    const ms = Math.min(WHOLE_BLOCKED_MAX_MS, (this.wholeBackoff.get(id)?.ms ?? WHOLE_BLOCKED_FIRST_MS / 2) * 2);
    this.wholeBackoff.delete(id);
    this.wholeBackoff.set(id, { ms, nextMs: now + Math.max(ms, roomInMs) });
    if (this.wholeBackoff.size > 2_000) this.wholeBackoff.delete(this.wholeBackoff.keys().next().value!);
    return ms;
  }
  // A try's turn: 0 to start now (taken), else how long to wait (no room, or another entry's turn first).
  wholeTurnInMs(id: string, now: number, remaining: number, kind: WholeKind): number {
    for (const [k, w] of this.wholeWaiting) if (now - w.at > WHOLE_TURN_STALE_MS) this.wholeWaiting.delete(k);
    // Its own try's one repeat half a second later (case 14: answered, and the answer did not tell) is part of that try: it needs no turn of its own;
    // its requests are counted. Once a turn.
    const last = this.wholeLastTry.get(id);
    if (last !== undefined && now - last <= WHOLE_REPEAT_MS && !this.wholeRepeated.has(id)) {
      this.wholeRepeated.add(id);
      for (let i = 0; i <= WHOLE_TRY_NEEDS; i++) this.wholeRequests[kind].push(now);
      this.wholePrepaid.set(id, WHOLE_TRY_NEEDS);
      return 0;
    }
    this.wholeWaiting.set(id, { at: now, kind }); // (one already waiting keeps its place: a Map keeps the first insertion's order)
    const inMs = this.wholeRoomInMs(now, remaining, kind, WHOLE_TRY_NEEDS + 1);
    if (inMs > 0) return inMs;
    // (Ties, entries never looked up: the one waiting longest first; the map keeps the order they began waiting.)
    const mine = this.wholeLastTry.get(id) ?? -Infinity;
    for (const [k, w] of this.wholeWaiting) if (k !== id && w.kind === kind && (this.wholeLastTry.get(k) ?? -Infinity) < mine) return 1_000;
    this.wholeWaiting.delete(id);
    this.wholeBackoff.delete(id);
    this.wholeRepeated.delete(id);
    this.wholeLastTry.delete(id);
    this.wholeLastTry.set(id, now);
    if (this.wholeLastTry.size > 2_000) this.wholeLastTry.delete(this.wholeLastTry.keys().next().value!);
    // Its entry's own lookup and two of its stop's are counted now, so that the next entry's turn sees them; those two attempts are not counted again.
    for (let i = 0; i <= WHOLE_TRY_NEEDS; i++) this.wholeRequests[kind].push(now);
    this.wholePrepaid.set(id, WHOLE_TRY_NEEDS);
    if (this.wholePrepaid.size > 2_000) this.wholePrepaid.delete(this.wholePrepaid.keys().next().value!);
    return 0;
  }

  tellLoss(entryClientOrderId: string): void {
    this.liveLossTold.add(entryClientOrderId);
    this.stopLookups.get(entryClientOrderId)?.();
  }
  readonly stopUnanswered = new Map<string, { sinceMs: number; nextMs: number; delayMs: number }>();
  // The trailing stop (2026-11-30, trail.ts): what is known of each raised stop. Unset (a test's own memory): no order is read differently.
  trail?: Trail;
  // Protect-first (Michael's night build request of 2026-11-16, item 2; protect-first.ts): told when the walk finds an entry without a
  // confirmed stop, when it finds one protected, and what its own positions read showed. Unset (a test's own memory): nothing is told.
  protectFirst?: { mark(entryClientOrderId: string, symbol: string, why: string): void; protectedNow(entryClientOrderId: string): void; positionsRead(heldQty: ReadonlyMap<string, number>, readStartedMs: number): void };
  // The redesign of 2026-11-14, part 1: the shared request budget when the deps bring none (a test's own memory; the worker passes its own).
  budget?: RequestBudget;
  // Whether the live order updates were connected at the start of the current sync (set by syncOrders; read by the backoff's cap).
  streamLive = false;
  // Fix C of 2026-11-10: entries whose cleanup sale was sent but not seen filled, waiting for their closing line.
  readonly awaitingFill = new Map<string, AwaitingFill>();
  // Entries already logged as `late_notice` (once per entry: a stuck entry's retries are not new late notices).
  readonly lateLogged = new Set<string>();
  // Capped entries (2026-12-03): entries already told as having the held exits of a cancelled entry (once per entry; at most 2,000 kept).
  readonly heldExitsTold = new Set<string>();
  // And those whose alert was posted (once per entry, only while the symbol showed held; at most 2,000 kept).
  readonly heldExitsAlerted = new Set<string>();
  // Michael's item d of 2026-12-07 (capped-partial.ts): capped entries whose fresh-stop route is spent for the day (a fresh stop or pair was
  // placed, found unclear or found resting, or the stop was refused): a later try takes the existing route the entry's state gives (after a
  // refused stop usually the ordinary remainder route, labelled as the capped entry's: `cappedLabel`; after a placed stop that ended, the
  // missing-exit sale). Entries
  // whose decision row was written (once each), and when this worker first saw each such entry cancelled with its exits not settled yet (the
  // settle looks). Each at most CAPPED_PARTIAL_KEPT, oldest dropped first.
  readonly cappedPartialDone = new Set<string>();
  readonly cappedPartialTold = new Set<string>();
  readonly cappedSettleSeen = new Map<string, { first: number; looks: number }>();
  // Option Q, piece 1 (Michael's decision 3 of 2026-12-15, about 6:05 PM CT; liveCancelPairTry below): entries whose live cancel update
  // has started (or stood aside from) its one try, once per entry; and when each try really began (inside the entry's claim), which the
  // walk's re-check reads. Each at most LIVE_CANCEL_KEPT, oldest dropped first.
  readonly liveCancelTriggered = new Set<string>();
  readonly liveCancelStarted = new Map<string, number>();
  // A4 of the proposal of 2026-11-12: entries (client ids) whose remainder is protected by a fresh stop the stack placed.
  readonly freshStops = new Map<string, FreshStop>();
  // The exit pair, answer 3 (2026-11-21): client ids of pairs seen broken (take-profit part filled, or stop leg ended), kept after the entry's
  // memory of its pair is dropped, so a lagging list can never make such a pair count as protection again. At most BROKEN_PAIRS_KEPT.
  // Group 1, round 1: with its order id and symbol, so the entry's missing-exit sale cancels its rest even when the sync's 10 minute order
  // list no longer shows it (a pair older than 10 minutes, the normal case with the live updates on).
  // Michael's decision 4 of 2026-11-24: `notedAt`, when the worker first noted it broken (logging only, for why its sale waited).
  // `entry`: the entry the pair protected (logging: the wait rows find a broken pair by its entry, after its fresh stop record is dropped).
  readonly brokenPairIds = new Map<string, { orderId: string | null; symbol: string; cancelled?: true; notedAt?: number; entry?: string }>();
  // Messaging only (Michael's answer 5 of 2026-11-30): the entries whose exit pair's take-profit is known to have filled part. Kept apart from
  // `brokenPairIds`, which forgets a pair as soon as the order list shows it ended (its own sale cancels it, so often during that sale; group
  // 2, round 1). Cleared when the entry gets new protection (a later lost stop is then not that pair's rest) and at a new
  // trading day; bounded like it.
  readonly pairPartFilled = new Set<string>();
  // Michael's decision 4 of 2026-11-24 ("Fix it tonight"): the trading day the remembered broken pairs belong to; a new day forgets them, and
  // a pair Alpaca shows ended (the sync's order list) or filled (a live update) is forgotten at once. Before, nothing but the 2,000 cap
  // forgot one, so Monday's filled UMC-16 pair was named in a rest cancel on Tuesday.
  brokenPairsDay: string | null = null;
  // Logging only (decision 4): broken pairs whose wait was logged, per reason (bounded: cleared with the day).
  readonly pairWaitLogged = new Set<string>();
  // Michael's answer of 2026-11-21 (afternoon): "at most one pair try per position. If the pair is refused once, later retries skip it and go
  // straight to the plain stop, then the market sale." Entries (client ids) whose pair Alpaca refused once. At most PAIR_REFUSED_KEPT.
  readonly pairRefusedEntries = new Set<string>();
  // Michael's decision 3 of 2026-11-30 ("one pair per position, tried once, even with a delayed order list"): entries (client ids) an exit
  // pair was ever asked for (marked just before it is sent, so an unclear answer counts too), found protecting, or shown in any order list.
  // Such an entry never gets another: its later protection is the plain stop, then the market sale. Kept for the day (a restart loads it from
  // the database, control key `pair_tried:<date>`; until that read has worked no pair is asked for, only the plain stop). At most
  // PAIR_REFUSED_KEPT.
  readonly pairTriedEntries = new Set<string>();
  // Michael's answer of 2026-11-30 (about 6:00 PM CT): "After a partly filled exit pair has ended, the leftover shares are sold at market at once (no
  // plain stop, no second pair), even if Alpaca's list still shows the old bracket." Entries (client ids) whose pair's take-profit is known to have
  // filled part: their walk always ends in the missing-exit sale (answer 3 of 2026-11-21), whatever exits of the bracket a lagging list still shows.
  // Forgotten at a new trading day; bounded like `pairTriedEntries`.
  readonly pairPartEntries = new Set<string>();
  pairTriedDay: string | null = null;
  pairTriedLoaded = false;
  pairTriedDirty = false;
  pairTriedAt = 0; // the backoff of the read and the write (rule 6: 5 s doubling to a minute)
  pairTriedDelayMs = 0;
  pairTriedBusySince: number | null = null; // a read or write under way (never waited on)
  // Ruling B of 2026-11-12: fresh stops that were not confirmed within 15 seconds (the stop's client id to its entry's). They are never
  // taken as protection again: if one shows up working later, its entry's missing-exit sale cancels it, waits for Alpaca's cancel, sells.
  readonly timedOutStops = new Map<string, string>();
  // Group 1, round 3 of the night release (Michael's decision 1 of 2026-11-13): timed-out fresh stops (client ids) whose cancel Alpaca has
  // already accepted once. If such a stop still holds the shares at a later try, the cancel is sent again only on the stuck backoff
  // (5, 10, 20, then every 30 seconds), a P1 try of the shared request budget, like a refused cancel: never every second.
  readonly timedOutCancelAccepted = new Set<string>();
  // Group 1, round 5 of the night release: when the live update said a timed-out stop ended (the stop's client id to the time). A sale of
  // its entry that was running then does not back off afterwards (it would undo the update's "sell now"): it is due again at once. This
  // fires once per stop end, because only an end at or after that try's start counts.
  readonly timedOutEndedAt = new Map<string, number>();
  // Michael's item 1 of 2026-11-13 (afternoon): entries (client ids) whose stop cancel Alpaca's live update reported complete, with its
  // time; set by the worker, dropped when the entry closes. Also: entries whose list lag was already logged (once each).
  readonly liveStopCancelled = new Map<string, number>();
  // Michael's decision 2 of 2026-11-23 (logging only): when the worker received that live report, on its own clock (set by the worker with
  // `liveStopCancelled`, dropped with it when the entry closes).
  readonly liveStopCancelSeenAt = new Map<string, number>();
  readonly listLagLogged = new Set<string>();
  // Group 2, round 4 of the weekend build: the quick rechecks while the list still shows such a stop open (per entry), and the entries whose
  // list clearing was logged.
  readonly liveLagTries = new Map<string, number>();
  readonly listClearLogged = new Set<string>();
  // Logging only (group 2, round 5): when a sync last saw such a stop still open (a lower bound on the list's lag).
  readonly liveLagLastOpen = new Map<string, number>();
  // The redesign of 2026-11-14, part 1: the quick list-lag recheck the last sync asked for (when it is due, its most requests, and the end
  // of the last lagging remainder's 30 second window). Read only by a sync run without the protection loop (the risk tests); with the loop the walk asks the loop for a list-lag wake instead,
  // (nothing is charged before it runs, so nothing is given back); with no room it waits for room, until `until`.
  lagRecheck: { dueAt: number; cost: number; until: number } | undefined = undefined;
  // The redesign of 2026-11-14, part 2: the pages of the order list the last sync read (a list-lag look's cost is sized from it).
  lastListPages = 1;
  // Item 3 of 2026-11-13: the wait after a failed lookup of an entry missing from Alpaca's listing (per entry, doubling to a minute).
  readonly lookupFailDelay = new Map<string, number>();
  readonly lookupFailUntil = new Map<string, number>();
  // Item 2 of 2026-11-13: per timed-out stop (client id), when its status is next checked, and when its cancel may next be sent again
  // while it is known open (on the stuck backoff's steps: 5, 10, 20, then every 30 seconds).
  // `probeFailed`: the last status check could not be read (the next one waits on the backoff).
  // `probeFailDelayMs`: after a failed check the next one waits longer (doubling from the normal interval, at most a minute), so failed
  // checks do not take the shared budget's room from the sale's tries.
  // `roomWaits` (the redesign, group 2 round 2): checks or cancels refused for lack of room in a row (their wait grows).
  readonly timedOutCheck = new Map<string, { probeAt: number; resendAt: number; resendDelayMs: number; probeFailed: boolean; probeFailDelayMs: number; roomWaits?: number }>();
  // Item 2 of 2026-11-13, second point: the start-up protection check (once per process, retried on a backoff until it succeeds), and the
  // timed-out stops written to the database (control key `timed_out_stops:<date>`) so a restart keeps them.
  startupChecked = false;
  // Group 1, round 2 of the weekend build: the stored list and Alpaca's check are done separately (a database down at a restart does not
  // stop the check of Alpaca), and the stored list is never written before it has been read (it would be overwritten).
  storedLoaded = false;
  alpacaChecked = false;
  startupStoredCount = 0; // logging only: what the parts found, whichever try did them
  startupUnconfirmed = 0;
  startupCheckAt = 0;
  startupDelayMs = 0;
  timedOutDirty = false;
  persistAt = 0;
  persisting = false;
  persistDelayMs = 0;
}

export const timedOutStopsKey = (tradeDate: string): string => `timed_out_stops:${tradeDate}`;
// Rule 6 (Michael, 2026-11-13): the start-up check and the database write are retried on a backoff (5 s doubling, at most a minute).
const START_RETRY_FIRST_MS = 5_000;
const START_RETRY_MAX_MS = 60_000;
const FAR_PAST_ISO = "2000-01-01T00:00:00Z";

// Item 2 of 2026-11-13 (Michael: "Store timed-out stop state in the database. At start-up, check every open position's protection at
// Alpaca, and treat any fresh stop not confirmed working as unprotected (the B path)."). Once per process, with ruling B on: the stops
// stored for today are loaded; Alpaca's open orders are read; for every position held, each fresh stop of ours (cyrus-p-) on its symbol
// is confirmed working when Alpaca shows it working (not pending cancel) and covering the whole holding, and is then remembered as the
// entry's fresh stop; one Alpaca shows pending cancel is a timed-out stop (the B path: its cancel waited for, then the shares sold). Only a
// symbol held by one open entry is checked (a fresh stop is placed only then, so the entry is known); a working stop covering part of the
// holding is left as it is. Any later read showing a fresh stop working (the sync's list, the sale's own read) confirms it too, and a stop
// pending cancel does not count as a working sell in the sync's walk (syncOrders). A failure is retried on the backoff; the stored list
// and Alpaca's check are done separately, and each is tried until it succeeds.
async function startupProtectionCheck(d: RiskDeps, mem: SyncMemory, tradeDate: string, positions: readonly { symbol: string; qty: number }[], latestPerSymbol: ReadonlyMap<string, OrderRecord>, openEntries: ReadonlyMap<string, number>, nowMs: number): Promise<void> {
  if (mem.startupChecked || nowMs < mem.startupCheckAt) return;
  let failed: string | null = null;
  let storedCount = 0;
  let added = 0;
  if (!mem.storedLoaded) {
    try {
      const stored = await d.store.getControl<{ stops?: Array<[string, string]> }>(timedOutStopsKey(tradeDate));
      for (const [stop, entry] of stored?.stops ?? []) {
        if (!mem.timedOutStops.has(stop)) mem.timedOutStops.set(stop, entry);
        // A timed-out stop the sale re-adopted before this read is not protection (ruling B: never taken as protection again).
        for (const [e, f] of [...mem.freshStops]) if (f.stopClientOrderId === stop) mem.freshStops.delete(e);
      }
      storedCount = stored?.stops?.length ?? 0;
      mem.startupStoredCount = storedCount;
      mem.storedLoaded = true;
      if (mem.timedOutStops.size > storedCount) mem.timedOutDirty = true; // stops timed out before the read are written with the loaded ones
    } catch (err) {
      failed = `stored list: ${(err as Error).message.slice(0, 120)}`;
    }
  }
  if (!mem.alpacaChecked) {
    try {
      const open = await d.broker.listOrdersPaged("open", FAR_PAST_ISO, 5, "the start-up protection check");
      if (!open.complete) throw new Error("the list of open orders is longer than I can read");
      for (const p of positions) {
        const entry = latestPerSymbol.get(p.symbol);
        if (!entry || (openEntries.get(p.symbol) ?? 0) !== 1) continue;
        for (const x of open.orders.filter((o) => o.symbol === p.symbol && o.side === "sell" && o.clientOrderId.startsWith("cyrus-p-"))) {
          if (mem.timedOutStops.has(x.clientOrderId)) continue;
          // The exit pair (2026-11-21): a pair whose take-profit filled part (or whose stop leg is shown ended) is not protection; it is neither
          // confirmed nor treated as a timed-out stop: the walk's missing-exit sale cancels its rest and sells (answer 3).
          if (isExitPair(x) && pairBroken(x)) {
            notePairBroken(mem, x.clientOrderId, { orderId: x.id, symbol: p.symbol, nowMs: d.now().getTime(), entry: entry.clientOrderId, partFilled: x.filledQty > 1e-9 }); // group 1, round 1: remembered, so the sale cancels it
            d.log?.("startup_exit_pair_broken", { symbol: p.symbol, clientOrderId: entry.clientOrderId, pairClientOrderId: x.clientOrderId, status: x.status, filledQty: x.filledQty });
            continue;
          }
          const covers = x.qty - x.filledQty >= p.qty - 1e-9;
          const working = x.status !== "pending_cancel";
          if (working && covers && !mem.freshStops.has(entry.clientOrderId)) {
            // A pair's parent is its limit: its stop price is on its stop leg (when listed), its take-profit price is the parent's limit.
            const pair = isExitPair(x);
            mem.pairPartFilled.delete(entry.clientOrderId); // messaging only: newly protected, so a later lost stop is not that pair's rest (group 1, round 2)
            if (pair) notePairTried(mem, entry.clientOrderId);
            mem.freshStops.set(entry.clientOrderId, { symbol: p.symbol, entryClientOrderId: entry.clientOrderId, stopClientOrderId: x.clientOrderId, orderId: x.id, qty: x.qty - x.filledQty, stopPrice: (pair ? pairStopLeg(x)?.stopPrice : x.stopPrice) ?? 0, placedAt: nowMs, status: x.status, lookedAt: nowMs, ...(pair ? { takeProfitPrice: x.limitPrice ?? 0 } : {}) });
            d.log?.("startup_fresh_stop_confirmed", { symbol: p.symbol, clientOrderId: entry.clientOrderId, stopClientOrderId: x.clientOrderId, status: x.status });
          } else if (!working) {
            mem.timedOutStops.set(x.clientOrderId, entry.clientOrderId);
            added++;
            d.log?.("startup_fresh_stop_unconfirmed", { symbol: p.symbol, clientOrderId: entry.clientOrderId, stopClientOrderId: x.clientOrderId, status: x.status, coversHolding: covers });
          }
        }
      }
      if (added > 0) mem.timedOutDirty = true;
      mem.startupUnconfirmed = added;
      mem.alpacaChecked = true;
    } catch (err) {
      failed = `${failed ? `${failed}; ` : ""}Alpaca: ${(err as Error).message.slice(0, 120)}`;
    }
  }
  if (failed === null) {
    mem.startupChecked = true;
    d.log?.("startup_protection_check", { positions: positions.length, storedTimedOut: mem.startupStoredCount, unconfirmed: mem.startupUnconfirmed });
    return;
  }
  mem.startupDelayMs = mem.startupDelayMs > 0 ? Math.min(mem.startupDelayMs * 2, START_RETRY_MAX_MS) : START_RETRY_FIRST_MS;
  mem.startupCheckAt = nowMs + mem.startupDelayMs;
  d.log?.("startup_protection_check_failed", { error: failed, retryInMs: mem.startupDelayMs, storedLoaded: mem.storedLoaded, alpacaChecked: mem.alpacaChecked });
}

// Item 2 of 2026-11-13: today's timed-out stops written to the database when they change; a failed write is retried on the backoff.
async function persistTimedOutStops(d: RiskDeps, mem: SyncMemory, tradeDate: string, nowMs: number): Promise<void> {
  if (!mem.timedOutDirty || mem.persisting || nowMs < mem.persistAt || !mem.storedLoaded) return;
  mem.persisting = true; // one write at a time
  mem.timedOutDirty = false; // a stop that times out during the write sets it again
  try {
    await d.store.setControl(timedOutStopsKey(tradeDate), { stops: [...mem.timedOutStops] });
    mem.persistDelayMs = 0;
  } catch (err) {
    mem.timedOutDirty = true;
    nowMs = d.now().getTime();
    mem.persistDelayMs = mem.persistDelayMs > 0 ? Math.min(mem.persistDelayMs * 2, START_RETRY_MAX_MS) : START_RETRY_FIRST_MS;
    mem.persistAt = nowMs + mem.persistDelayMs;
    d.log?.("timed_out_stops_save_failed", { error: (err as Error).message.slice(0, 160), retryInMs: mem.persistDelayMs });
  } finally {
    mem.persisting = false;
  }
}

// Ruling B (the worker's live update, onFreshStopUpdate): a timed-out fresh stop ended at Alpaca. Its entry's sale is due now (no new
// request), the resting-stop note is dropped, and a sale of that entry still running will not back off afterwards.
export function noteTimedOutStopEnded(mem: SyncMemory, stopClientOrderId: string, nowMs: number): void {
  const entry = mem.timedOutStops.get(stopClientOrderId);
  if (!entry) return;
  mem.timedOutEndedAt.set(stopClientOrderId, nowMs);
  const st = mem.stuck.get(entry);
  if (st) {
    st.nextAt = 0;
    st.why = "its fresh stop (not confirmed in time) has ended at Alpaca; the sale is due"; // messaging only
    delete st.restingStop; // messaging only: the 5 minute alert no longer says the stop rests at Alpaca
  }
}

// A4 of the proposal of 2026-11-12 (Michael's approval): after a partial take-profit, Alpaca cancels the bracket's stop on the first share
// sold (436 of 436 cases this week). The stack then cancels the take-profit's rest at once and places a fresh stop sell for the shares
// left, at the bracket's own stop price. The remainder ends at that stop or at the next close-out (Michael's option a): no new take-profit.
export interface FreshStop {
  symbol: string;
  entryClientOrderId: string;
  stopClientOrderId: string;
  orderId: string | null;
  qty: number;
  stopPrice: number;
  placedAt: number;
  // Alpaca's last known status of the fresh stop ("unclear" while its first answer was unclear and it has not been looked up yet).
  status: string;
  lookedAt: number;
  // The redesign of 2026-11-14 (group 1, round 1, B3): when its last lookup found no room in the shared request budget, the moment room
  // may return (the next look is scheduled then, never after the 15 second limit). Scheduling only.
  lookRoomAt?: number;
  // Lookups refused in a row (the next waits 0.5, 1, 2, then 4 s at least: a backoff, rule 6); reset by a lookup that ran.
  lookWaits?: number;
  // The exit pair (Michael's approval of 2026-11-21): set when this "fresh stop" is an exit pair (its limit at this take-profit price).
  takeProfitPrice?: number;
  // The exit pair, answer 3: once its take-profit has filled part (seen in a list, a lookup or a live update), or its stop leg is shown ended,
  // it is no longer protection, for good (a lagging list cannot make it protection again): the rest is cancelled and sold at market.
  pairBroken?: boolean;
}
// The fresh stop's status comes from the sync's own order list when it is there (any sell working on the symbol already keeps the
// missing-exit check away), else from the live order updates; this often it is also looked up by its client id (one request), and at
// every such sync while the live updates are down or its first answer was unclear.
export const FRESH_STOP_LOOKUP_MS = 30_000;
// Michael's ruling B of 2026-11-12: a fresh stop whose first answer was unclear is looked up every 5 seconds (the entry is looked at again that
// soon while one is unclear), and if it is still unclear 15 seconds after it was sent, the remainder is treated as unprotected: the stop
// is looked up by its client id and cancelled if Alpaca has it, the sale waits for that cancel, and the shares are sold through the
// checked sell path, with an alert to Michael at once and one line when it resolves.
export const FRESH_STOP_UNCLEAR_LOOKUP_MS = 5_000;
export const FRESH_STOP_CONFIRM_MS = 15_000;
// Michael's decision 2 of 2026-11-13 (the split, pre-approved): the one switch for ruling B's 15 second limit and 5 second lookups. Off
// (false), an unclear fresh stop is handled as on Fly release v20: looked up at each sync, never cancelled by a time limit, never sold on
// top of. The time-to-confirm logging of a confirmed stop stays (logging only). The switch is `on` below (an object so the tests can
// check both states; nothing in the worker changes it).
export const FRESH_STOP_LIMIT = { on: true };

// A fresh stop's status from the order list, a lookup or a live update. When it was "unclear", its time to confirm (from when it was
// sent) is logged, so the share confirmed after 15 seconds can be reported (ruling B). "unknown_at_alpaca": Alpaca does not have it.
export function settleFreshStop(log: ((event: string, data?: Record<string, unknown>) => void) | undefined, f: FreshStop, status: string, by: string, nowMs: number): void {
  const was = f.status;
  f.status = status;
  f.lookedAt = nowMs;
  if (was === "unclear" && status !== "unclear") log?.("fresh_stop_confirmed", { symbol: f.symbol, clientOrderId: f.entryClientOrderId, stopClientOrderId: f.stopClientOrderId, status, by, found: status !== "unknown_at_alpaca", msToConfirm: nowMs - f.placedAt, afterLimit: nowMs - f.placedAt >= FRESH_STOP_CONFIRM_MS });
}

// Forgets an entry's fresh stop. Group 2, round 1 of the night release: one that was still unclear gets its outcome logged
// (`fresh_stop_unclear_end`), so every unclear fresh stop ends in exactly one of fresh_stop_confirmed, fresh_stop_timeout or this.
function dropFreshStop(d: RiskDeps, mem: SyncMemory, entryClientOrderId: string, how: string, nowMs: number): void {
  const f = mem.freshStops.get(entryClientOrderId);
  if (!f) return;
  mem.freshStops.delete(entryClientOrderId);
  if (f.status === "unclear") d.log?.("fresh_stop_unclear_end", { symbol: f.symbol, clientOrderId: entryClientOrderId, stopClientOrderId: f.stopClientOrderId, how, msFromSent: nowMs - f.placedAt });
}

// True while the fresh stop can still protect its remainder. Its status is taken from the sync's own order list when it is there, else
// from the live updates, else looked up. A failed look keeps what was known (an unclear stop counts as live, so no sale goes on top).
// The redesign of 2026-11-14, part 1 (behaviour item 4): the lookup is a try of the shared request budget (1 request); with no room it is
// not made this sync, and what was known is kept. Michael's ruling 2 of 2026-11-14 (night): an unclear stop's lookup is class P1 (urgent
// work, which may go down to Alpaca's remaining of 20: it is about shares without a confirmed stop, and the 15 second limit otherwise sells
// shares whose stop Alpaca may hold); a confirmed stop's periodic lookup stays P2.
async function freshStopLive(d: RiskDeps, mem: SyncMemory, f: FreshStop, listed: Order[], nowMs: number, streamLive: boolean, syncReads = 2): Promise<boolean> {
  const inList = listed.find((x) => x.clientOrderId === f.stopClientOrderId);
  // The exit pair, answer 3: a pair whose take-profit has filled part, or whose stop leg is shown ended, is not protection (sticky).
  const notePair = (x: Order, by: string): void => {
    if (f.takeProfitPrice !== undefined && isExitPair(x) && x.filledQty > 1e-9) notePairPartFilled(mem, f.entryClientOrderId); // messaging only: also when already noted broken
    if (f.takeProfitPrice === undefined || f.pairBroken || !pairBroken(x)) return;
    f.pairBroken = true;
    notePairBroken(mem, f.stopClientOrderId, { orderId: f.orderId ?? x.id, symbol: f.symbol, nowMs: d.now().getTime(), entry: f.entryClientOrderId, partFilled: x.filledQty > 1e-9 });
    d.log?.("exit_pair_broken", { symbol: f.symbol, clientOrderId: f.entryClientOrderId, pairClientOrderId: f.stopClientOrderId, status: x.status, filledQty: x.filledQty, stopLeg: pairStopLeg(x)?.status ?? null, by });
  };
  if (inList) {
    f.orderId = inList.id;
    settleFreshStop(d.log, f, inList.status, "order list", nowMs);
    notePair(inList, "order list");
  } else if (f.status === "unclear" || !streamLive || nowMs - f.lookedAt >= FRESH_STOP_LOOKUP_MS) {
    // An unclear stop's lookup (P1) is tried again when there is room; a confirmed stop's periodic lookup (P2) simply waits for the next sync.
    const cls = f.status === "unclear" ? "P1" : "P2";
    const r = budgetOf(d, mem).tryReserve(cls, 1, { label: "fresh stop lookup" });
    // Group 1, round 1 of the redesign (B3), with the builder's check after it: the sync that comes for the next try reads the order list
    // and the positions first (routine work from the same bucket), so the next try waits until there is room for those reads and the lookup
    // together, and at least 0.5, 1, 2, then 4 s after refusals in a row (rule 6). A lookup that runs resets it.
    if (!(r instanceof Reservation)) {
      f.lookWaits = (f.lookWaits ?? 0) + 1;
      f.lookRoomAt = roomWaitUntil(d, mem, cls, 1, f.lookWaits, nowMs, syncReads);
      // Stored once per wait (the first refusal in a row), not at every sync (group 2, round 2).
      if (f.lookWaits === 1) d.log?.("fresh_stop_lookup_skipped", { symbol: f.symbol, stopClientOrderId: f.stopClientOrderId, why: r.why, roomInMs: r.at - nowMs, status: f.status });
    } else {
      f.lookRoomAt = undefined;
      f.lookWaits = 0;
      await withReservation(r, async () => {
      try {
        const x = await d.broker.findOrderByClientId(f.stopClientOrderId);
        if (x) f.orderId = x.id;
        settleFreshStop(d.log, f, x ? x.status : "unknown_at_alpaca", "lookup", nowMs);
        if (x) notePair(x, "lookup");
      } catch (err) {
        d.log?.("fresh_stop_lookup_failed", { symbol: f.symbol, error: (err as Error).message.slice(0, 120) });
      }
      });
    }
  }
  return !f.pairBroken && (OPEN_STATUSES.has(f.status) || f.status === "unclear");
}

// Michael's answer of 2026-11-21 (afternoon): an entry whose pair was refused once never asks for one again (bounded memory).
export const PAIR_REFUSED_KEPT = 2_000;
function notePairRefused(mem: SyncMemory, entryClientOrderId: string): void {
  mem.pairRefusedEntries.add(entryClientOrderId);
  if (mem.pairRefusedEntries.size > PAIR_REFUSED_KEPT) mem.pairRefusedEntries.delete(mem.pairRefusedEntries.values().next().value!);
}

// Michael's decision 3 of 2026-11-30: one exit pair per position, tried once, whatever the order list shows.
export const pairTriedKey = (tradeDate: string): string => `pair_tried:${tradeDate}`;
export function notePairTried(mem: SyncMemory, entryClientOrderId: string): void {
  if (mem.pairTriedEntries.has(entryClientOrderId)) return;
  mem.pairTriedEntries.add(entryClientOrderId);
  mem.pairTriedDirty = true;
  if (mem.pairTriedEntries.size > PAIR_REFUSED_KEPT) mem.pairTriedEntries.delete(mem.pairTriedEntries.values().next().value!);
}
// An entry whose exit pair's take-profit has filled part (see `pairPartEntries`).
export function notePairPart(mem: SyncMemory, entryClientOrderId: string): void {
  if (mem.pairPartEntries.has(entryClientOrderId)) return;
  mem.pairPartEntries.add(entryClientOrderId);
  mem.pairTriedDirty = true; // kept with the pairs tried
  if (mem.pairPartEntries.size > PAIR_REFUSED_KEPT) mem.pairPartEntries.delete(mem.pairPartEntries.values().next().value!);
}
// The shares an entry's own pairs have sold, as an order list shows them (a pair belongs to the newest open entry on its symbol filled before it).
function pairSoldOf(entry: OrderRecord, orders: readonly Order[], active: readonly OrderRecord[]): number {
  return pairOwners(orders, active).filter(([, s]) => s.clientOrderId === entry.clientOrderId).reduce((n, [o]) => n + o.filledQty, 0);
}
// Every pair of ours an order list shows (open or ended) marks its entry: the newest open entry on the symbol that had filled before the pair
// was created (both Alpaca's times; an entry the list does not show: the time the stack stored for it). A second source, beside the mark
// made before the send, for a worker that restarted.
export function notePairsListed(mem: SyncMemory, orders: readonly Order[], active: readonly OrderRecord[]): void {
  for (const [o, s] of pairOwners(orders, active)) {
    notePairTried(mem, s.clientOrderId);
    if (o.filledQty > 1e-9) notePairPart(mem, s.clientOrderId); // known after a restart too
  }
}
function pairOwners(orders: readonly Order[], active: readonly OrderRecord[]): Array<[Order, OrderRecord]> {
  const pairs = orders.filter((o) => o.clientOrderId.startsWith("cyrus-p-") && isExitPair(o));
  if (pairs.length === 0) return [];
  const byId = new Map(orders.map((o) => [o.clientOrderId, o]));
  const ms = (iso: string | null | undefined): number => (iso ? Date.parse(iso) : NaN);
  const from = (s: OrderRecord): number => {
    const t = ms(byId.get(s.clientOrderId)?.filledAt);
    const c = Number.isFinite(t) ? t : ms(s.createdAt);
    return Number.isFinite(c) ? c : -Infinity;
  };
  const out: Array<[Order, OrderRecord]> = [];
  for (const o of pairs) {
    const at = ms(o.createdAt);
    let mine: OrderRecord | null = null;
    for (const s of active) if (s.symbol === o.symbol && !(from(s) > at) && (mine === null || from(s) > from(mine))) mine = s;
    if (mine) out.push([o, mine]);
  }
  return out;
}

// Loads and saves the day's set, only once pairs are on that day, or a pair was noted and is not saved yet (a day with pairs never on does
// neither). NEVER waited on (group 1 of 2026-11-30: a database that does not answer would have held the sync up to 20 s, and with it every
// other position's protection): a read or write is started and finishes on its own, one at a time; until the read has worked `pairTriedLoaded`
// keeps every pair from being asked for. A failure, or one not finished in PAIR_STORE_LATE_MS, is tried again on one backoff (5 s doubling to a
// minute). Never throws.
export const PAIR_STORE_LATE_MS = 30_000;
function pairTriedStore(d: RiskDeps, mem: SyncMemory, day: DayRecord): void {
  const nowMs = d.now().getTime();
  const date = day.tradeDate;
  if (mem.pairTriedDay !== date) {
    if (mem.pairTriedDay !== null) {
      mem.pairTriedEntries.clear();
      mem.pairTriedDirty = false;
    }
    mem.pairTriedDay = date;
    mem.pairTriedLoaded = false;
    mem.pairTriedAt = 0;
    mem.pairTriedDelayMs = 0;
    mem.pairTriedBusySince = null;
  }
  const failed = (why: string): void => {
    mem.pairTriedDelayMs = mem.pairTriedDelayMs > 0 ? Math.min(mem.pairTriedDelayMs * 2, START_RETRY_MAX_MS) : START_RETRY_FIRST_MS;
    mem.pairTriedAt = d.now().getTime() + mem.pairTriedDelayMs;
    d.log?.("pair_tried_store_failed", { loaded: mem.pairTriedLoaded, error: why.slice(0, 160), retryInMs: mem.pairTriedDelayMs });
  };
  if (mem.pairTriedBusySince !== null) {
    if (nowMs - mem.pairTriedBusySince < PAIR_STORE_LATE_MS) return;
    mem.pairTriedBusySince = null; // it may still finish later; its answer is then used as any other
    if (mem.pairTriedLoaded) mem.pairTriedDirty = true;
    failed(`not finished in ${PAIR_STORE_LATE_MS / 1000} s`);
  }
  if (nowMs < mem.pairTriedAt || (mem.pairTriedLoaded && !mem.pairTriedDirty)) return;
  const token = nowMs;
  mem.pairTriedBusySince = token;
  void (async () => {
    try {
      if (!mem.pairTriedLoaded) {
        const stored = await d.store.getControl<{ entries?: string[]; part?: string[] }>(pairTriedKey(date));
        if (mem.pairTriedDay !== date) return;
        const known = [...mem.pairTriedEntries];
        const knownPart = [...mem.pairPartEntries];
        for (const id of stored?.part ?? []) mem.pairPartEntries.add(id);
        for (const id of stored?.entries ?? []) mem.pairTriedEntries.add(id);
        mem.pairTriedLoaded = true;
        mem.pairTriedDirty = known.some((id) => !(stored?.entries ?? []).includes(id)) || knownPart.some((id) => !(stored?.part ?? []).includes(id));
      }
      if (mem.pairTriedDirty) {
        mem.pairTriedDirty = false;
        try {
          await d.store.setControl(pairTriedKey(date), { entries: [...mem.pairTriedEntries], part: [...mem.pairPartEntries] });
        } catch (err) {
          if (mem.pairTriedDay === date) mem.pairTriedDirty = true;
          throw err;
        }
      }
      if (mem.pairTriedDay === date && mem.pairTriedBusySince === token) mem.pairTriedDelayMs = 0;
    } catch (err) {
      if (mem.pairTriedDay === date && mem.pairTriedBusySince === token) failed((err as Error).message);
    } finally {
      if (mem.pairTriedBusySince === token) mem.pairTriedBusySince = null;
    }
  })();
}

// The exit pair, answer 3: remembers a broken pair's client id (bounded: the oldest is forgotten past BROKEN_PAIRS_KEPT).
export const BROKEN_PAIRS_KEPT = 2_000;
// Messaging only (Michael's answer 5 of 2026-11-30): marks the entry whose pair's take-profit filled part (see `pairPartFilled`).
export function notePairPartFilled(mem: SyncMemory, entryClientOrderId: string): void {
  mem.pairPartFilled.add(entryClientOrderId);
  notePairPart(mem, entryClientOrderId);
  if (mem.pairPartFilled.size > BROKEN_PAIRS_KEPT) mem.pairPartFilled.delete(mem.pairPartFilled.values().next().value!);
}
// Decision 4 of 2026-11-24 (logging): `nowMs`, when the worker learned the pair was broken (the live update's arrival, or the moment the read
// that showed it returned), kept from the first note; `entry`, the entry it protected. A pair noted again keeps its `cancelled` flag (an
// earlier cancel Alpaca answered is not sent again; before, a second note cleared it and the cancel was named again).
export function notePairBroken(mem: SyncMemory, pairClientOrderId: string, where: { orderId: string | null; symbol: string; nowMs?: number; entry?: string; partFilled?: boolean }): void {
  const had = mem.brokenPairIds.get(pairClientOrderId);
  const notedAt = had?.notedAt ?? where.nowMs;
  const entry = had?.entry ?? where.entry;
  mem.brokenPairIds.set(pairClientOrderId, { orderId: where.orderId ?? had?.orderId ?? null, symbol: where.symbol, ...(had?.cancelled ? { cancelled: true as const } : {}), ...(notedAt !== undefined ? { notedAt } : {}), ...(entry !== undefined ? { entry } : {}) });
  if (where.partFilled && entry !== undefined) notePairPartFilled(mem, entry);
  if (mem.brokenPairIds.size > BROKEN_PAIRS_KEPT) mem.brokenPairIds.delete(mem.brokenPairIds.keys().next().value!);
}

// Michael's decision 4 of 2026-11-24 (logging only): "record why a partly filled pair waits before its cancel and sale". The entry's own
// broken pair (by `entry`, not yet cancelled), and a wait row stored once per pair and reason with the time since the worker learned of it.
function brokenPairOf(mem: SyncMemory, entryClientOrderId: string): { cid: string; notedAt?: number } | null {
  for (const [cid, b] of mem.brokenPairIds) if (b.entry === entryClientOrderId && !b.cancelled) return { cid, ...(b.notedAt !== undefined ? { notedAt: b.notedAt } : {}) };
  return null;
}
// Option F of 2026-12-09 (group 2 round 3): `view` is the walk's list age (viewAge), given when the row is written from the listed view.
function logPairWait(d: Pick<RiskDeps, "log" | "now">, mem: SyncMemory, s: Pick<OrderRecord, "clientOrderId" | "symbol">, why: string, view?: ReturnType<typeof viewAge>): void {
  try {
    const b = brokenPairOf(mem, s.clientOrderId);
    if (!b) return;
    const k = `${b.cid}|${why}`;
    if (mem.pairWaitLogged.has(k)) return;
    mem.pairWaitLogged.add(k);
    if (mem.pairWaitLogged.size > BROKEN_PAIRS_KEPT) mem.pairWaitLogged.delete(mem.pairWaitLogged.values().next().value!);
    d.log?.("exit_pair_broken_wait", { symbol: s.symbol, clientOrderId: s.clientOrderId, pairClientOrderId: b.cid, why, msFromBroken: b.notedAt !== undefined ? d.now().getTime() - b.notedAt : null, ...(view ?? {}) });
  } catch {
    /* logging only */
  }
}

// Michael's decision 4 of 2026-11-24: forget the remembered broken pairs of an earlier trading day (the account is flat at every close).
export function forgetOldBrokenPairs(mem: SyncMemory, tradeDate: string): void {
  if (mem.brokenPairsDay === tradeDate) return;
  if (mem.brokenPairsDay !== null) {
    mem.brokenPairIds.clear();
    mem.pairPartFilled.clear();
    mem.pairPartEntries.clear();
    mem.pairWaitLogged.clear();
  }
  mem.brokenPairsDay = tradeDate;
}
const PAIR_ENDED = new Set(["filled", "canceled", "expired", "rejected"]);
// Decision 4: a remembered broken pair that Alpaca's order list shows ended (filled, cancelled, expired, rejected) is forgotten: there is
// nothing left of it to cancel, and an ended order never counts as protection. Returns the client ids forgotten.
export function forgetEndedBrokenPairs(mem: SyncMemory, orders: readonly Order[]): string[] {
  const out: string[] = [];
  for (const o of orders) {
    if (!mem.brokenPairIds.has(o.clientOrderId) || !PAIR_ENDED.has(o.status)) continue;
    mem.brokenPairIds.delete(o.clientOrderId);
    out.push(o.clientOrderId);
  }
  return out;
}

// Ruling B: true when the entry has a fresh stop that hit the 15 second limit.
const hasTimedOut = (mem: SyncMemory, entryClientOrderId: string): boolean => [...mem.timedOutStops.values()].includes(entryClientOrderId);
// The backoff's longest step: 30 seconds, or 10 for an entry with a timed-out stop while the live updates are down (item 2, first point).
const backoffCap = (mem: SyncMemory, entryClientOrderId: string): number => (!mem.streamLive && hasTimedOut(mem, entryClientOrderId) ? STUCK_RETRY_MAX_NO_STREAM_MS : STUCK_RETRY_MAX_MS);
const fallbackSync = new SyncMemory();

// An entry whose stop is no longer live (cancelled or expired, not filled) while some of its shares are not sold yet: those shares
// have no stop, even if the take-profit is still open. Null when the stop is live, filled, absent, or nothing is left.
// Michael's item 1 of 2026-11-13 (afternoon): `liveCancelledAtMs`, when Alpaca's live update has reported this entry's stop cancel as
// complete (event "canceled"), while the order list Alpaca serves may still show the stop open (pending cancel) for several seconds (7 of
// 34 remainders waited 11 to 16 s on 2026-11-13). The live update is taken over the lagging list. The sell gate still counts any sell the
// list shows as open, so no sale or fresh stop can go on top of shares a stop still holds.
export function bareRemainder(o: Order, liveCancelledAtMs?: number, trailUsed = true): { shares: number; stop: Order; liveCancel: boolean } | null {
  const stop = stopLeg(o, trailUsed);
  if (!stop || stop.filledQty > 0) return null;
  const liveCancel = OPEN_STATUSES.has(stop.status) && liveCancelledAtMs !== undefined;
  if (OPEN_STATUSES.has(stop.status) && !liveCancel) return null;
  const left = o.filledQty - exitFilledQty(o);
  return left > 1e-9 ? { shares: left, stop, liveCancel } : null;
}

// A live exit leg of an entry: a sell leg that can still execute.
export const hasLiveExit = (o: Order): boolean => flattenLegs(o).some((l) => l.side === "sell" && OPEN_STATUSES.has(l.status));
const exitFilledQty = (o: Order): number => flattenLegs(o).filter((l) => l.side === "sell").reduce((n, l) => n + l.filledQty, 0);
// Michael's approved change of 2026-12-03 (about 6:55 PM CT, "Treat as unprotected, sell"): "The missing-exit check counts the held exits of
// a cancelled entry as no protection, and sells exactly those shares through the checked sell path, with a log row and an alert." True when
// Alpaca shows the entry itself cancelled or expired with some, not all, of its shares bought, and every exit that could still execute is
// `held` (Alpaca's word for an exit waiting for its entry to fill completely, which a cancelled entry never will), none of them having sold
// anything. A capped entry whose fill crosses its 5 second cancel is the case this is for (group 1's K1 to K4). A load entry (1 share) can
// never match: one share cannot be partly bought. An entry still working (partly filled) never matches: its held exits wake when it fills.
export function heldExitsOfCancelledEntry(o: Order): boolean {
  if (o.side !== "buy" || (o.status !== "canceled" && o.status !== "expired")) return false;
  if (!(o.filledQty > 1e-9) || !(o.filledQty < o.qty - 1e-9)) return false;
  const open = flattenLegs(o).filter((l) => l.side === "sell" && OPEN_STATUSES.has(l.status));
  return open.length > 0 && open.every((l) => l.status === "held") && !(exitFilledQty(o) > 1e-9);
}
// A live exit that protects the entry's shares: as hasLiveExit, except the held exits of a cancelled entry (above), which never protect.
const protectingExit = (o: Order): boolean => hasLiveExit(o) && !heldExitsOfCancelledEntry(o);

// Messaging only (entry 240): the symbols whose shares had no working stop in the order sync's last copy of each open entry. No request.
export function withoutStopAtLastLook(mem: SyncMemory): string[] {
  const out = new Set<string>();
  for (const [id, o] of mem.lastSeen) {
    if (!(o.filledQty - exitFilledQty(o) > 1e-9)) continue;
    const fresh = mem.freshStops.get(id);
    if (fresh && fresh.status !== "unclear" && !fresh.pairBroken) continue;
    if (!protectingExit(o) || bareRemainder(o, mem.liveStopCancelled.get(id), mem.trail?.used() === true)) out.add(o.symbol);
  }
  return [...out].sort();
}

// Kept for older callers and tests: the protective stop leg, if Alpaca shows one.
export function stopLeg(o: Order, trailUsed = true): Order | undefined {
  // The trailing stop: with a replaced stop beside its replacement, the one in force (with none, the first, as before). Trailing not used that day:
  // v45's choice, the first stop leg (group 1, round 14).
  if (!trailUsed) return o.legs.find((l) => l.side === "sell" && (l.type === "stop" || l.stopPrice !== null));
  return stopInForce(o.legs);
}

export interface SyncOptions {
  // False while a close-out is running or after the close-out time: the missing-exit check is skipped and NO sell is
  // placed. The close-out alone flattens the account. (On 2026-11-02 this check sold five positions the close-out had
  // just un-protected on purpose, and raised five false alarms.)
  // A function is asked again just before each sale, so a close-out that starts while the sync is running switches it off.
  protect: boolean | (() => boolean);
  // The speed release, item 3: true while Alpaca's live order updates are connected; then only the last 10 minutes are read.
  streamLive?: boolean;
  // Michael's decision of 2026-11-09 ("Mid-day owns it"): true while the mid-day close-out is selling (10:30 until flat). Its own two
  // alerts (not flat yet, and 5 minutes later) cover those positions, so the stuck-entry 5 minute alert stands aside meanwhile.
  middayOwnsSelling?: () => boolean;
  // The redesign of 2026-11-14, part 2: the protection loop (protection.ts). The walk hands each entry's action (a sale, a fresh stop, the 15
  // second limit's work) to it and carries on, and asks it for a wake instead of a sync. Without one (a sync run on its own, as in the risk
  // tests), an inline loop runs each action as the walk reaches it and gathers the wakes into `recheckAt`, as before.
  loop?: ProtectionHooks;
  // A look of the loop: only these entries are walked and looked up; everything else (which entries are open, the newest per symbol, what is
  // forgotten) is still worked out from every open entry.
  only?: ReadonlySet<string>;
}

// The statuses in which an entry has finished buying (syncOrders, entry 240). Not the opposite of OPEN_STATUSES (sells.ts): `stopped`,
// `suspended` and a status this code does not know are in neither, and an entry in one of them may still buy.
const ENTRY_ENDED: ReadonlySet<string> = new Set(["filled", "canceled", "expired", "rejected", "done_for_day", "replaced"]);

// Updates stored entries from Alpaca by looking only at orders newer than the oldest entry still being watched
// (paged, so a day with thousands of orders is read in full). An entry is judged by its OWN order and its OWN exit
// legs, never by symbol, because a symbol can be entered again after the first position closed.
// An open entry with no live exit while its position is still held is sold at once and reported.
// Release A: `recheckAt` is the earliest moment a bare remainder (fix 1) reaches its grace time; the worker runs the next sync then.
export async function syncOrders(d: RiskDeps, day: DayRecord, opts: SyncOptions = { protect: true }): Promise<{ unprotected: string[]; incomplete: boolean; recheckAt?: number }> {
  const mem = d.syncMemory ?? fallbackSync;
  mem.streamLive = opts.streamLive === true;
  forgetOldBrokenPairs(mem, day.tradeDate); // decision 4 of 2026-11-24
  if (exitPairOn(day) || mem.pairTriedDirty) pairTriedStore(d, mem, day); // Michael's decision 3 of 2026-11-30; never waited on
  // The redesign of 2026-11-14, group 1 round 1 (rule 6): a list-lag recheck is asked for afresh by each sync's walk (at its end); one the
  // last sync asked for is dropped here, so a sync that returns early (no open entry) or fails never leaves a stale recheck to fire again.
  mem.lagRecheck = undefined;
  // Logging only (Michael's approval of 2026-11-10): what this sync did before it reached an entry noticed late.
  const syncStartMs = d.now().getTime();
  // Michael's item 4 of 2026-11-13 (afternoon), logging only: the time of each step of this sync, logged (and stored) when the sync took
  // SLOW_SYNC_MS or more, so a slow sync can be diagnosed.
  const steps: Record<string, number> = {};
  let stepFrom = syncStartMs;
  const mark = (name: string): void => {
    const t = d.now().getTime();
    steps[name] = (steps[name] ?? 0) + (t - stepFrom);
    stepFrom = t;
  };
  const prevSyncEndedAt = mem.lastSyncAt;
  const mustLookAtStart = new Set(mem.mustLook);
  const lookedUp = new Set<string>();
  // Option F of 2026-12-09, records only: each lookup's start (ms after the sync began) and length, for `sync_slow`. Reads the clock only.
  const olderTimes: [number, number][] = [];
  const missingTimes: [number, number][] = [];
  // B1 of 2026-12-10, records only: each lookup's note (tries sent, failed answers), filled in by the Alpaca client, for `sync_lookups`.
  const olderNotes: ReadNote[] = [];
  const missingNotes: ReadNote[] = [];
  let cleanupsThisSync = 0;
  let cleanupMsThisSync = 0;
  // Michael's approval C of 2026-11-12: the index's still-working set, oldest first as before (the walk keeps that order).
  const active = await activeOrdersOldestFirst(d.store, day.tradeDate);
  if (active.length === 0) {
    await settleAwaiting(d, mem, null, new Set());
    // Group 2 review, round 1: an entry reported stuck whose record was closed elsewhere (the live updates close a record when an exit
    // fill leaves the symbol flat) still gets its one resolution line.
    // The redesign of 2026-11-14, part 2 (group 2, round 1): not while the entry's own action runs (it resolves the record itself, with the
    // right line; otherwise the first sync after it ends does), so one resolution never posts two lines.
    for (const id of [...mem.stuck.keys()]) if (!opts.loop?.busy(id)) await resolveStuck(d, mem, id, "no longer held");
    mem.bareSeen.clear();
    mem.lastSeen.clear();
    for (const id of [...mem.freshStops.keys()]) dropFreshStop(d, mem, id, "its entry is no longer open", syncStartMs);
    mem.trail?.prune(new Set());
    mem.lastSyncAt = d.now().getTime();
    return { unprotected: [], incomplete: false };
  }
  const activeIds = new Set(active.map((o) => o.clientOrderId));
  mem.trail?.prune(activeIds);
  for (const id of [...mem.lastSeen.keys()]) if (!activeIds.has(id)) mem.lastSeen.delete(id);
  for (const id of [...mem.oldLookedAt.keys()]) if (!activeIds.has(id)) mem.oldLookedAt.delete(id);
  for (const id of [...mem.mustLook]) if (!activeIds.has(id)) mem.mustLook.delete(id);
  for (const id of [...mem.lateLogged]) if (!activeIds.has(id)) mem.lateLogged.delete(id);
  for (const id of [...mem.liveStopCancelled.keys()]) if (!activeIds.has(id)) mem.liveStopCancelled.delete(id);
  for (const id of [...mem.liveLossTold]) if (!activeIds.has(id)) mem.liveLossTold.delete(id);
  for (const id of [...mem.stopUnanswered.keys()]) if (!activeIds.has(id)) mem.stopUnanswered.delete(id);
  for (const m of [mem.wholeWaiting, mem.wholeBackoff, mem.wholeLastTry, mem.wholePrepaid]) for (const id of [...m.keys()]) if (!activeIds.has(id)) m.delete(id);
  for (const id of [...mem.wholeRepeated]) if (!activeIds.has(id)) mem.wholeRepeated.delete(id);
  for (const id of [...mem.liveStopCancelSeenAt.keys()]) if (!activeIds.has(id)) mem.liveStopCancelSeenAt.delete(id);
  for (const id of [...mem.listLagLogged]) if (!activeIds.has(id)) mem.listLagLogged.delete(id);
  for (const id of [...mem.liveLagTries.keys()]) if (!activeIds.has(id)) mem.liveLagTries.delete(id);
  for (const id of [...mem.listClearLogged]) if (!activeIds.has(id)) mem.listClearLogged.delete(id);
  for (const id of [...mem.liveLagLastOpen.keys()]) if (!activeIds.has(id)) mem.liveLagLastOpen.delete(id);
  for (const id of [...mem.freshStops.keys()]) if (!activeIds.has(id)) dropFreshStop(d, mem, id, "its entry is no longer open", syncStartMs);
  for (const id of [...mem.stuck.keys()]) if (!activeIds.has(id) && !opts.loop?.busy(id)) await resolveStuck(d, mem, id, "no longer held");
  const midnight = etInstant(day.tradeDate, "00:00").getTime();
  const nowMs = d.now().getTime();
  const createdMs = (o: OrderRecord) => (o.createdAt ? new Date(o.createdAt).getTime() : midnight);
  const oldest = Math.min(...active.map(createdMs));
  const fromMs = Math.max(midnight, oldest - 60_000, opts.streamLive ? nowMs - RECENT_WINDOW_MS : midnight);
  const since = new Date(fromMs).toISOString();
  mark("store");
  // Michael's answer of 2026-12-15 (about 7:01 AM CT), the narrowing: when the positions read below is sent. A record counts as "position
  // gone" only when this moment is at least 10 s after the entry's fill, so a fill that lands after the read started never closes one.
  const positionsReadAtMs = d.now().getTime();
  const [listed, positions] = await Promise.all([d.broker.listOrdersPaged("all", since, opts.streamLive ? RECENT_MAX_PAGES : 20), d.broker.listPositions()]);
  noteShorts(d.onShort, positions, "order sync"); // the short-position check, fix 1 (no request, never throws)
  mark("orderListAndPositions");
  // Logging only (Michael's decision of 2026-11-09): how old this order list and these positions are when the sync acts on them.
  const listedAtMs = d.now().getTime();
  mem.trail?.observe(listed.orders, nowMs); // the trailing stop: raises confirmed or rejected by the list, before the walk reads it
  const listAgeMs = () => d.now().getTime() - listedAtMs;
  const byClientId = new Map(listed.orders.map((o) => [o.clientOrderId, o]));
  // Fix C of 2026-11-10: a sale reported as "not filled yet" that has now filled gets its closing line.
  await settleAwaiting(d, mem, listed.orders, activeIds);
  // Decision 4 of 2026-11-24: remembered broken pairs the list shows ended are forgotten (logging the ids).
  { const gone = forgetEndedBrokenPairs(mem, listed.orders); if (gone.length > 0) d.log?.("exit_pair_forgotten", { pairClientOrderIds: gone.slice(0, 20), by: "order list" }); }
  // Michael's decision 3 of 2026-11-30: one exit pair per position: any pair the list shows is noted before the walk.
  notePairsListed(mem, listed.orders, active);
  mark("settleAwaiting");
  // Item 3: open entries made before the window read above are looked up by id, a few per sync, oldest look first.
  if (opts.streamLive) {
    const older = active.filter((s) => createdMs(s) < fromMs && !byClientId.has(s.clientOrderId) && (!opts.only || opts.only.has(s.clientOrderId)));
    const must = older.filter((s) => mem.mustLook.has(s.clientOrderId));
    const due = older.filter((s) => !mem.mustLook.has(s.clientOrderId) && nowMs - (mem.oldLookedAt.get(s.clientOrderId) ?? 0) >= OLD_LOOKUP_EVERY_MS);
    due.sort((a, b) => (mem.oldLookedAt.get(a.clientOrderId) ?? 0) - (mem.oldLookedAt.get(b.clientOrderId) ?? 0) || createdMs(a) - createdMs(b));
    const budget = Math.max(OLD_LOOKUPS_PER_SYNC, Math.ceil(older.length / 3));
    for (const s of [...must, ...due.slice(0, budget)]) {
      mem.oldLookedAt.set(s.clientOrderId, nowMs);
      mem.mustLook.delete(s.clientOrderId);
      const lookAt = d.now().getTime();
      const note: ReadNote = { tries: 0, failed: [] };
      try {
        const found = await d.broker.findOrderByClientId(s.clientOrderId, note);
        if (found) {
          byClientId.set(s.clientOrderId, found);
          lookedUp.add(s.clientOrderId);
        }
      } catch (err) {
        d.log?.("order_lookup_failed", { clientOrderId: s.clientOrderId, error: (err as Error).message.slice(0, 120) });
      } finally {
        olderTimes.push([lookAt - syncStartMs, d.now().getTime() - lookAt]);
        olderNotes.push(note);
      }
    }
  }
  mark("olderLookups");
  // Release A, fix 4: on 2026-11-04 Alpaca's listing left out 2 of the day's entries. An entry that should be at Alpaca but is
  // missing from the listing is fetched by its client id, so it still gets its record update and its missing-exit check. (An entry
  // older than the window read above is not "missing": item 3's lookups above take care of it.)
  let lookups = 0;
  // Decision 1 of 2026-11-06: an entry the live updates just reported (both exits lost, or an exit ended) is looked up first, so it
  // is never left behind the other missing entries on a busy day.
  const lookupOrder = [...active].sort((a, b) => Number(mem.mustLook.has(b.clientOrderId)) - Number(mem.mustLook.has(a.clientOrderId)));
  for (const s of lookupOrder) {
    if (byClientId.has(s.clientOrderId) || lookups >= MISSING_LOOKUPS_PER_SYNC) continue;
    if (opts.only && !opts.only.has(s.clientOrderId)) continue;
    if (createdMs(s) < fromMs) continue;
    const age = s.createdAt ? nowMs - new Date(s.createdAt).getTime() : Infinity;
    if (!(s.status === "submitted" || s.status === "filled" || (s.status === "intent" && age > MISSING_INTENT_AGE_MS))) continue;
    if ((mem.notFoundUntil.get(s.clientOrderId) ?? 0) > nowMs) continue;
    // A failed lookup's wait (item 3 of 2026-11-13) does not hold back an entry a live update has just flagged.
    if ((mem.lookupFailUntil.get(s.clientOrderId) ?? 0) > nowMs && !mem.mustLook.has(s.clientOrderId)) continue;
    lookups++;
    mem.mustLook.delete(s.clientOrderId);
    const lookAt = d.now().getTime();
    const note: ReadNote = { tries: 0, failed: [] };
    try {
      const found = await d.broker.findOrderByClientId(s.clientOrderId, note);
      if (found) {
        byClientId.set(s.clientOrderId, found);
        lookedUp.add(s.clientOrderId);
      } else mem.notFoundUntil.set(s.clientOrderId, nowMs + MISSING_RETRY_MS);
      mem.lookupFailDelay.delete(s.clientOrderId);
      d.log?.("order_missing_from_listing", { clientOrderId: s.clientOrderId, found: found !== null });
    } catch (err) {
      // Item 3 of 2026-11-13 (Michael's retry rule): a lookup that failed waits 10 seconds, doubling to 60, before it is tried again.
      const delay = Math.min((mem.lookupFailDelay.get(s.clientOrderId) ?? 5_000) * 2, MISSING_RETRY_MS);
      mem.lookupFailDelay.set(s.clientOrderId, delay);
      mem.lookupFailUntil.set(s.clientOrderId, nowMs + delay);
      d.log?.("order_lookup_failed", { clientOrderId: s.clientOrderId, error: (err as Error).message.slice(0, 120), retryInMs: delay });
    } finally {
      missingTimes.push([lookAt - syncStartMs, d.now().getTime() - lookAt]);
      missingNotes.push(note);
    }
  }
  mark("missingLookups");
  // B1 of 2026-12-10 (Michael's decision, records only): every sync (or look) that sent a lookup records each lookup's time and tries here,
  // not only a sync of SLOW_SYNC_MS or more (`sync_slow`, unchanged). Written as soon as the lookups end, so a walk that fails still leaves
  // it; logging only, never waited on. `syncStartedAt` (the worker's clock) joins it to that sync's `sync_slow` row, when there is one.
  if (olderTimes.length + missingTimes.length > 0) {
    d.log?.("sync_lookups", {
      syncStartedAt: new Date(syncStartMs).toISOString(),
      look: opts.only !== undefined,
      streamLive: opts.streamLive === true,
      listMs: steps.orderListAndPositions ?? null,
      msToLookupsEnd: d.now().getTime() - syncStartMs,
      older: { ...lookupTimes(olderTimes), ...lookupTries(olderNotes) },
      missing: { ...lookupTimes(missingTimes), ...lookupTries(missingNotes) },
    });
  }
  const held = new Set(positions.map((p) => p.symbol));
  let recheckAt: number | undefined;
  // Logging only (Michael's approval of 2026-11-10): an entry whose stop (or both exits) Alpaca cancelled more than LATE_NOTICE_MS ago.
  const lateNotice = (s: OrderRecord, kind: "missing" | "bare", cancelledAt: string | null, extra: Record<string, unknown> = {}) => {
    // Group 2 review, round 1: once per entry, and never for an entry already reported stuck (its retries go down the missing-exit
    // path measured from the take-profit cancel our own cleanup made, which is not a late notice).
    if (mem.stuck.has(s.clientOrderId) || mem.lateLogged.has(s.clientOrderId)) return;
    const t = cancelledAt ? Date.parse(cancelledAt) : NaN;
    const at = d.now().getTime();
    if (!Number.isFinite(t) || at - t <= LATE_NOTICE_MS) return;
    mem.lateLogged.add(s.clientOrderId);
    let ctx: Record<string, unknown> = {};
    try {
      ctx = d.lateNoticeContext?.(s.symbol) ?? {};
    } catch {
      /* logging must never break the sync */
    }
    d.log?.("late_notice", { symbol: s.symbol, clientOrderId: s.clientOrderId, kind, lagMs: at - t, cancelledAt, syncStartedAgoMs: at - syncStartMs, gapSincePreviousSyncMs: prevSyncEndedAt > 0 ? syncStartMs - prevSyncEndedAt : null, cleanupsEarlierThisSync: cleanupsThisSync, cleanupMsThisSync, foundBy: lookedUp.has(s.clientOrderId) ? "lookup" : "listing", mustLook: mustLookAtStart.has(s.clientOrderId), ...viewAge(listAgeMs()), streamLive: opts.streamLive === true, ...extra, ...ctx });
  };
  const timedCleanup = async (...args: Parameters<typeof cleanupSale>) => {
    const t0 = d.now().getTime();
    try {
      return await cleanupSale(...args);
    } finally {
      cleanupsThisSync++;
      cleanupMsThisSync += d.now().getTime() - t0;
    }
  };
  const latestPerSymbol = new Map<string, OrderRecord>();
  for (const s of active) {
    const prev = latestPerSymbol.get(s.symbol);
    if (!prev || (s.createdAt ?? "") > (prev.createdAt ?? "") || ((s.createdAt ?? "") === (prev.createdAt ?? "") && s.clientOrderId > prev.clientOrderId)) latestPerSymbol.set(s.symbol, s);
  }
  // Item 2 of 2026-11-13: the start-up protection check (ruling B on), once per process until it has succeeded.
  if (FRESH_STOP_LIMIT.on) {
    const openEntries = new Map<string, number>();
    for (const s of active) openEntries.set(s.symbol, (openEntries.get(s.symbol) ?? 0) + 1);
    // A first try (the redesign of 2026-11-14): counted, never refused; never charged to a recheck's reservation.
    if (!mem.startupChecked) await withReservation(budgetOf(d, mem).first("start-up protection check"), () => startupProtectionCheck(d, mem, day.tradeDate, positions, latestPerSymbol, openEntries, nowMs), "first");
  }
  mark("startupCheck");
  // A sell already working on a symbol (a liquidation in progress) explains a missing exit: no false alarm.
  // A4 (group 1 review, round 2): a fresh stop of ours (cyrus-p-) counts only when it covers the symbol's whole holding (it is placed only
  // when its entry holds the whole symbol). With another position on the symbol it protects only its own shares, so it must not keep the
  // check away from the other position.
  const heldQty = new Map(positions.map((p) => [p.symbol, p.qty]));
  mem.protectFirst?.positionsRead(heldQty, syncStartMs);
  // Ruling B (group 1, round 2 of the night release): a fresh stop that hit the 15 second limit never counts here (it is not protection and
  // not a sale of ours): the walk reaches its entry, whose missing-exit sale cancels it, waits for Alpaca's cancel and sells.
  // The exit pair, answer 3: a pair whose take-profit has filled part, or whose stop leg is shown ended (now or earlier: `pairBroken` in the
  // memory is sticky), never counts here either: the walk reaches its entry, whose missing-exit sale cancels the pair's rest and sells.
  const brokenPairs = new Set([...mem.brokenPairIds.keys(), ...[...mem.freshStops.values()].filter((f) => f.pairBroken).map((f) => f.stopClientOrderId)]);
  // The trailing stop: a raised stop listed on its own is its entry's stop, never a sale already working on the symbol.
  const sellingSymbols = new Set(listed.orders.filter((x) => x.side === "sell" && OPEN_STATUSES.has(x.status) && !mem.trail?.isRaisedStop(x) && !mem.timedOutStops.has(x.clientOrderId) && !(isExitPair(x) && (pairBroken(x) || brokenPairs.has(x.clientOrderId))) && (!x.clientOrderId.startsWith("cyrus-p-") || (!(FRESH_STOP_LIMIT.on && x.status === "pending_cancel") && x.qty - x.filledQty >= (heldQty.get(x.symbol) ?? 0) - 1e-9))).map((x) => x.symbol));
  const unprotected: string[] = [];
  // Item 2 of 2026-11-13 (group 1, round 1 of the weekend build): a timed-out stop the sync's own list shows ended is noted before the
  // 5 minute alerts below, so they never give an older reason; its entry's sale is then tried in the walk.
  if (FRESH_STOP_LIMIT.on) {
    for (const [stop, entry] of mem.timedOutStops) {
      if (mem.timedOutEndedAt.has(stop)) continue;
      const shown = byClientId.get(stop) ?? listed.orders.find((x) => x.clientOrderId === stop);
      if (shown && !OPEN_STATUSES.has(shown.status)) {
        noteTimedOutStopEnded(mem, stop, nowMs);
        d.log?.("fresh_stop_timeout_ended", { symbol: shown.symbol, clientOrderId: entry, stopClientOrderId: stop, status: shown.status, by: "order list" });
      }
    }
  }
  // Michael's decision of 2026-11-09: the 5 minute alert goes by the clock, for every entry reported stuck, whether or not its retry
  // has had room yet.
  // Group 2, round 1 of the night release: a symbol the position list does not show is passed as 0 held (nothing left to protect).
  mark("timedOutEnds");
  // The redesign of 2026-11-14, part 2: not in a look of the loop for other entries, and not for an entry whose action is running (its try is
  // changing what the alert reads; the next sync looks again).
  if (!opts.middayOwnsSelling?.()) for (const id of [...mem.stuck.keys()]) {
    if ((opts.only && !opts.only.has(id)) || opts.loop?.busy(id)) continue;
    await escalateIfDue(d, mem, id, positions.find((p) => p.symbol === mem.stuck.get(id)?.symbol)?.qty ?? 0, listed.orders);
  }
  // Michael's decision of 2026-11-09: entries on the short retry list are walked last, longest waiting first, so the first one due
  // takes the shared budget's room and the others take turns (before, the same few won every minute).
  const shortRetry = (s: OrderRecord) => (mem.stuck.get(s.clientOrderId)?.nextAt ?? 0) > 0;
  // Ruling B of 2026-11-12: an unclear fresh stop that the sync's own order list shows is confirmed here, before the walk (the walk
  // skips a symbol with a working sell, which is how a resting fresh stop appears), so its time to confirm is logged and the 15 second
  // limit never cancels a stop Alpaca visibly holds.
  if (FRESH_STOP_LIMIT.on) for (const f of mem.freshStops.values()) {
    if (f.status !== "unclear") continue;
    const shown = listed.orders.find((x) => x.clientOrderId === f.stopClientOrderId);
    if (shown) {
      f.orderId = shown.id;
      settleFreshStop(d.log, f, shown.status, "order list", nowMs);
    }
  }
  mark("alerts");
  // Michael's change of 2026-11-13 (evening): one look serves every remainder whose list still lags (a list-lag wake of the loop; without the loop, gathered in `ctx.lag`).
  const walk = [...active.filter((s) => !shortRetry(s)), ...active.filter(shortRetry).sort((a, b) => mem.stuck.get(a.clientOrderId)!.lastTriedAt - mem.stuck.get(b.clientOrderId)!.lastTriedAt)];
  const ctx: WalkCtx = { brokenPairs, d, day, mem, opts, nowMs, listed, held, heldQty, latestPerSymbol, sellingSymbols, lookedUp, listAgeMs, fromMs, createdMs, lateNotice, timedCleanup, unprotected, lag: { until: 0, lookups: 0 }, loop: undefined as unknown as ProtectionHooks, readFromMs: syncStartMs };
  ctx.loop = opts.loop ?? inlineLoop(ctx);
  mem.lastListPages = Math.max(1, listed.pages);
  // Part 2 of the database outage fix (entry 240): a failed or hanging save never stops the protection of its stock or of the ones after it.
  // The save goes to memory at once and to the database without being waited on; the caching store keeps one that fails and tries it again
  // (after 2 s, doubling to 30 s; retrySoonWrites). A store without that is written as before, and its first error is thrown after the walk.
  let saveError: unknown = null;
  const save = async (id: string, patch: Parameters<Store["updateOrder"]>[1]): Promise<void> => {
    if (d.store.updateOrderSoon) return void d.store.updateOrderSoon(id, patch);
    try {
      await d.store.updateOrder(id, patch);
    } catch (err) {
      saveError ??= err;
    }
  };
  for (const s of walk) {
    if (opts.only && !opts.only.has(s.clientOrderId)) continue;
    const raw = byClientId.get(s.clientOrderId);
    const o = raw && mem.trail ? mem.trail.view(raw) : raw; // the trailing stop: which stop is in force
    if (!o) {
      // Decision 4 of 2026-11-24 (logging only): an entry with a broken pair that this look could not see (older than the order list's window
      // and not looked up in this look) is left for a later look.
      logPairWait(d, mem, s, "not seen in this look (older than the order list and not looked up)", viewAge(listAgeMs()));
      continue;
    }
    mem.lastSeen.set(s.clientOrderId, o);
    mem.trail?.observeEntry(s, o, nowMs);
    mem.trail?.toldAgain(s.clientOrderId); // (live reports that an earlier copy could not place)
    if (s.status === "intent" && o.status !== "filled" && o.status !== "canceled" && o.status !== "expired" && o.status !== "rejected") {
      await save(s.clientOrderId, { status: "submitted", alpacaOrderId: o.id, note: null });
    }
    if (o.status === "filled" && s.status !== "filled") {
      await save(s.clientOrderId, { status: "filled", filledQty: o.filledQty, filledAvgPrice: o.filledAvgPrice, alpacaOrderId: o.id });
    } else if ((o.status === "canceled" || o.status === "expired") && o.filledQty === 0 && s.status !== "canceled") {
      await save(s.clientOrderId, { status: "canceled", alpacaOrderId: o.id });
    } else if ((o.status === "canceled" || o.status === "expired") && o.filledQty > 0 && s.status !== "filled") {
      // cancelled after a partial fill: what filled is a real position
      await save(s.clientOrderId, { status: "filled", filledQty: o.filledQty, filledAvgPrice: o.filledAvgPrice, alpacaOrderId: o.id, note: "cancelled after a partial fill" });
    } else if (o.status === "partially_filled" && (s.filledQty ?? 0) !== o.filledQty) {
      await save(s.clientOrderId, { filledQty: o.filledQty, filledAvgPrice: o.filledAvgPrice, alpacaOrderId: o.id });
    } else if (o.status === "rejected" && s.status !== "rejected") {
      await save(s.clientOrderId, { status: "rejected", alpacaOrderId: o.id, note: "rejected by Alpaca" });
      await d.say("commands", `Alpaca rejected the entry for ${s.symbol}.`);
    }
    if (!(o.filledQty > 0)) continue;
    // Michael's yes of 2026-12-23 (entry 240 of builds/c2-decisions-in-force.md): a record closes on its exits' sales only once its entry has
    // finished buying. Only the six ended statuses (ENTRY_ENDED) count as finished; in any other, one this code does not know included, exits
    // that sold all it bought SO FAR leave the record open: nothing is sent, the gate refuses a second entry in the stock, and shares it buys
    // later are watched as usual. The block below then clears the entry's wakes, its bare and last-seen notes, its fresh stop and (unless its
    // action is running) its stuck report, so none of those carries over to the later shares; what a sync clears only for entries no longer
    // open (mustLook, lateLogged, liveLagTries and the like) stays until the record closes.
    const stillBuying = !ENTRY_ENDED.has(o.status); // (never true with goneForGood, whose three final statuses are all in ENTRY_ENDED)
    // Closed: its entry has finished buying and its exits sold all it bought, or the position is gone. "Gone" counts only when the entry order is
    // final (not still working at Alpaca) and its fill is clearly old: the orders and positions are read at nearly the same
    // moment, and an entry that fills between the two reads would otherwise look closed. An unknown fill time is treated as
    // recent unless the entry itself is more than a minute old.
    // Michael's answer of 2026-12-15 (about 7:01 AM CT), word for word: "Build the narrowing: close a record as "position gone" only when
    // the positions read started at least 10 seconds after the fill." So both ages are taken when the positions read was sent
    // (positionsReadAtMs), not when the walk reaches the entry: a slow lookup or a slow walk no longer ages a fill that the positions read
    // could not yet have seen (the route pinned on 2026-12-15, test/leftover-open-route-2026-12-15.test.ts). Known fill time: at least
    // 10 s (his "at least"). Unknown fill time: more than 60 s from the record's creation, as before, measured from the same moment.
    const orderFinal = o.status === "filled" || o.status === "canceled" || o.status === "expired";
    const ageAtRead = (iso: string | null) => (iso ? positionsReadAtMs - new Date(iso).getTime() : null);
    const fillAge = ageAtRead(o.filledAt) ?? ageAtRead(s.createdAt ?? null);
    const goneForGood = !held.has(s.symbol) && orderFinal && fillAge !== null && (o.filledAt ? fillAge >= 10_000 : fillAge > 60_000);
    if (exitFilledQty(o) >= o.filledQty - 1e-9 || goneForGood) {
      if (!stillBuying) await save(s.clientOrderId, { closedAt: d.now().toISOString() });
      (opts.loop as { forget?: (id: string) => void } | undefined)?.forget?.(s.clientOrderId);
      mem.bareSeen.delete(s.clientOrderId);
      mem.lastSeen.delete(s.clientOrderId);
      dropFreshStop(d, mem, s.clientOrderId, stillBuying ? "its shares are gone (its entry is still buying)" : "its entry closed (its shares are gone)", nowMs);
      if (!opts.loop?.busy(s.clientOrderId)) await resolveStuck(d, mem, s.clientOrderId, "no longer held");
      continue;
    }
    await protectEntry(ctx, s, o);
  }
  // The redesign of 2026-11-14, part 1: the quick recheck is asked of the worker with its most requests (the order list's pages and the
  // positions as this sync read them, plus a lookup per lagging entry older than the list's window). Without the protection loop it is kept in `lagRecheck`; with the loop each lagging entry has a list-lag wake, and its
  // look runs inside a P2 reservation of that size, so it is charged when it runs, at what it really sends (nothing ahead, nothing to give
  // back). With no room it waits for room (entries give way while it waits on the floor of 80), until the last lagging remainder's 30
  // second window ends; after that the regular sync carries on.
  if (ctx.recheckAt !== undefined) recheckAt = recheckAt === undefined ? ctx.recheckAt : Math.min(recheckAt, ctx.recheckAt);
  if (ctx.lag.gap !== undefined) {
    const t = d.now().getTime();
    mem.lagRecheck = { dueAt: t + ctx.lag.gap, cost: Math.max(1, listed.pages) + 1 + ctx.lag.lookups, until: ctx.lag.until };
  } else mem.lagRecheck = undefined;
  mark("walk");
  if (!listed.complete) d.log?.("order_list_incomplete", { since, pages: listed.pages });
  if (FRESH_STOP_LIMIT.on) void persistTimedOutStops(d, mem, day.tradeDate, d.now().getTime()); // never waited on (entry 240), never throws
  if (mem.pairTriedDirty) pairTriedStore(d, mem, day); // never waited on
  mark("save");
  const totalMs = d.now().getTime() - syncStartMs;
  if (totalMs >= SLOW_SYNC_MS) d.log?.("sync_slow", { totalMs, steps, active: active.length, listed: listed.orders.length, pages: listed.pages, cleanups: cleanupsThisSync, cleanupMs: cleanupMsThisSync, olderLookups: lookedUp.size, olderLookupTimes: lookupTimes(olderTimes), missingLookupTimes: lookupTimes(missingTimes), streamLive: opts.streamLive === true });
  mem.lastSyncAt = d.now().getTime();
  if (saveError !== null) throw saveError;
  return { unprotected, incomplete: !listed.complete, ...(recheckAt !== undefined ? { recheckAt } : {}) };
}

// What the order sync's walk knows when it comes to an entry's protection (the redesign of 2026-11-14, part 2, step 1: the walk's reads and
// its decision for one entry are apart, with no change in behaviour). `unprotected`, the earliest recheck asked for and the list-lag recheck
// are gathered here for the sync's result.
interface WalkCtx {
  // The exit pair (2026-11-21): the client ids of pairs remembered as broken (answer 3; sticky), from the sync's start.
  brokenPairs: ReadonlySet<string>;
  d: RiskDeps;
  day: DayRecord;
  mem: SyncMemory;
  opts: SyncOptions;
  nowMs: number;
  listed: { orders: Order[]; pages: number; complete: boolean };
  held: ReadonlySet<string>;
  heldQty: ReadonlyMap<string, number>;
  latestPerSymbol: ReadonlyMap<string, OrderRecord>;
  sellingSymbols: ReadonlySet<string>;
  lookedUp: ReadonlySet<string>;
  listAgeMs: () => number;
  fromMs: number;
  createdMs: (o: OrderRecord) => number;
  lateNotice: (s: OrderRecord, kind: "missing" | "bare", cancelledAt: string | null, extra?: Record<string, unknown>) => void;
  timedCleanup: (...args: Parameters<typeof cleanupSale>) => ReturnType<typeof cleanupSale>;
  unprotected: string[];
  recheckAt?: number;
  lag: { gap?: number; until: number; lookups: number };
  loop: ProtectionHooks;
  // Option Q, piece 1: when this sync (or look) began, before any of its reads; the walk's re-check skips an action for an entry whose live
  // cancel try began at or after it (its copy may be older than that try's pair).
  readFromMs: number;
}

// A sync run on its own (no protection loop, as in the risk tests): each action runs as the walk reaches it, and the wakes are gathered into
// the sync's `recheckAt` and its list-lag recheck, as before part 2.
function inlineLoop(ctx: WalkCtx): ProtectionHooks {
  return {
    busy: () => false,
    act: async (_id, _label, run) => {
      const r = await run();
      if (r && r.recheckAt !== undefined) ask(ctx, r.recheckAt);
    },
    wake: (_id, at, kind, extra = {}) => {
      if (kind === "protect") return ask(ctx, at);
      const gap = at - ctx.d.now().getTime();
      ctx.lag.gap = ctx.lag.gap === undefined ? gap : Math.min(ctx.lag.gap, gap);
      ctx.lag.until = Math.max(ctx.lag.until, extra.untilMs ?? 0);
      ctx.lag.lookups += extra.extraRequests ?? 0;
    },
  };
}
const ask = (ctx: WalkCtx, at: number): void => {
  ctx.recheckAt = ctx.recheckAt === undefined ? at : Math.min(ctx.recheckAt, at);
};

// Michael's approved change of 2026-12-03 (about 6:55 PM CT): the missing-exit check found an entry Alpaca shows cancelled (or expired) after
// it bought some of its shares, with its exits held, which never protect them. Once per entry: a stored row (`held_exits_of_cancelled_entry`),
// the worker told (for its `capped_entry` row), and one alert in `alerts` (the footer is added there) while the position list still shows the
// symbol held. The alert is not waited for (a slow Discord never delays the sale). The sale itself is the missing-exit sale that follows, as
// for any position with no live exit. Messaging and records only: nothing here sends an order. Never throws.
// The row and the alert are each once per entry, apart: a first look whose position list missed the symbol writes the row, and a later look
// that shows it held still posts the alert.
function noteHeldExitsOfCancelled(d: RiskDeps, mem: SyncMemory, s: OrderRecord, o: Order, nowMs: number, foundBy: "lookup" | "listing", held: boolean, view: ReturnType<typeof viewAge>): void {
  if (!mem.heldExitsTold.has(s.clientOrderId)) {
    mem.heldExitsTold.add(s.clientOrderId);
    if (mem.heldExitsTold.size > 2_000) mem.heldExitsTold.delete(mem.heldExitsTold.values().next().value!);
    const endedAt = o.canceledAt ?? o.updatedAt ?? null;
    const t = endedAt ? Date.parse(endedAt) : NaN;
    try {
      d.log?.("held_exits_of_cancelled_entry", { symbol: s.symbol, clientOrderId: s.clientOrderId, status: o.status, qty: o.qty, filledQty: o.filledQty, exits: flattenLegs(o).filter((l) => l.side === "sell").map((l) => l.status), msFromEnded: Number.isFinite(t) ? Math.max(0, nowMs - t) : null, foundBy, ...view, streamLive: mem.streamLive });
      d.onHeldExitsOfCancelled?.({ clientOrderId: s.clientOrderId, symbol: s.symbol, filledQty: o.filledQty, qty: o.qty, status: o.status });
    } catch {
      /* records must never break the sync */
    }
  }
  if (!held || mem.heldExitsAlerted.has(s.clientOrderId)) return;
  mem.heldExitsAlerted.add(s.clientOrderId);
  if (mem.heldExitsAlerted.size > 2_000) mem.heldExitsAlerted.delete(mem.heldExitsAlerted.values().next().value!);
  const n = o.filledQty;
  // Wording (group 1's round 3 note 2 of 2026-12-03): the sale's own fresh look of the entry follows about half a second later, and if that
  // look finds the exits working (no longer held) it counts them as protection and sells nothing; so the promise says so, and the follow-up
  // post is promised only for a sale. Messaging only: the sale and its decision are unchanged.
  const text = `**${s.symbol}: Alpaca ${o.status === "expired" ? "ended" : "cancelled"} its entry after it bought ${n} of ${o.qty} shares, and left its exits held (held exits never protect the shares of a cancelled entry), so I count ${n === 1 ? "that share" : `those ${n} shares`} as unprotected and am selling exactly ${n}, unless my own look just before the sale finds the exits working (then they protect ${n === 1 ? "it" : "them"} and I sell nothing).** If I sell, I will post again when ${n === 1 ? "it is" : "they are"} sold.`;
  try {
    void Promise.resolve(d.say("alerts", text)).catch(() => undefined); // an alert that fails must never stop the sale
  } catch {
    /* (a say that throws at once) */
  }
}

// Michael's item d of 2026-12-07 (logging only): the walk's decision for a capped entry whose 5 second cancel this worker sent, found with no
// protecting exit: the entry's final state as Alpaca's copy shows it (its status, asked and bought counts, each exit's status) and the route
// taken (the fresh stop or pair, or today's handling and why). Once per entry. Never throws.
function noteCappedPartialDecision(d: RiskDeps, mem: SyncMemory, s: OrderRecord, o: Order, cp: CappedFinal, route: string, note: string | null, foundBy: "lookup" | "listing", nowMs: number, view: ReturnType<typeof viewAge>): void {
  if (mem.cappedPartialTold.has(s.clientOrderId)) return;
  mem.cappedPartialTold.add(s.clientOrderId);
  if (mem.cappedPartialTold.size > CAPPED_PARTIAL_KEPT) mem.cappedPartialTold.delete(mem.cappedPartialTold.values().next().value!);
  try {
    const t = Date.parse(o.canceledAt ?? o.updatedAt ?? "");
    // Round 2 (group 2's blocking 2, logging only): `settleWaitedMs`, the time this worker really waited for the exits to settle (from its
    // first sight of them held or pending cancel to this look's start; null when there was no settle wait); `decidedAt`, this worker's clock
    // at the decision (once per entry). Before the first try's turn in the sale queue (its stock's line) came (the fresh stop row's
    // `times.saleStartedAt`) there are also the protection loop starting the try, its request reservation, any wait for a trailing-stop
    // raise of the same stock, and the try's own fresh look of the entry.
    const seen = mem.cappedSettleSeen.get(s.clientOrderId);
    d.log?.("capped_partial_final", { symbol: s.symbol, clientOrderId: s.clientOrderId, status: o.status, qty: o.qty, filledQty: o.filledQty, exits: cp.exits, route, ...(cp.ok ? {} : { why: cp.why }), ...(note ? { note } : {}), stopPrice: s.stopPrice, msFromEntryCancel: Number.isFinite(t) ? Math.max(0, nowMs - t) : null, settleWaitedMs: seen ? Math.max(0, nowMs - seen.first) : null, decidedAt: d.now().toISOString(), foundBy, ...view, streamLive: mem.streamLive });
  } catch {
    /* records must never break the sync */
  }
}
function noteCappedPartialDone(mem: SyncMemory, entryClientOrderId: string): void {
  mem.cappedPartialDone.add(entryClientOrderId);
  if (mem.cappedPartialDone.size > CAPPED_PARTIAL_KEPT) mem.cappedPartialDone.delete(mem.cappedPartialDone.values().next().value!);
}

// The walk's decision for one entry that has shares and is not closed: whether it needs a sale, a fresh stop, a check, a recheck, or nothing.
async function protectEntry(ctx: WalkCtx, s: OrderRecord, o: Order): Promise<void> {
  const { d, day, mem, opts, nowMs, listed, held, heldQty, latestPerSymbol, sellingSymbols, lookedUp, listAgeMs, fromMs, createdMs, lateNotice, timedCleanup } = ctx;
  const brokenPairs = new Set(ctx.brokenPairs);
  const id = s.clientOrderId;
  // Michael's decision 4 of 2026-11-24 (logging only): each reason this look leaves an entry with a broken pair alone is stored once per pair
  // (`exit_pair_broken_wait`, module helper logPairWait); the sale's own start is stored as `exit_pair_sale_start` below.
  const pairWait = (why: string): void => logPairWait(d, mem, s, why, viewAge(listAgeMs()));
  const brokenMine = brokenPairOf(mem, id);
  // The redesign of 2026-11-14, part 2: an entry whose action is running is decided again when it ends (the loop keeps its wake).
  if (ctx.loop.busy(id)) {
    // The trailing stop: its action still waits for a lookup of its stop, begun with a copy that showed the take-profit whole, and this copy shows a
    // loss (or shows its stop ended, known since, so that no lookup is needed): that lookup is left now and the entry is looked at again at once
    // (StopLookup). Never because the trail vouches for a healthy stop again (group 1, round 8, B2).
    // And it is decided in this same look, once that action has ended (it ends at once: nothing is waited for after the lookup is left), so it keeps its
    // place among the sales this look begins (group 1, round 9, B4; Michael's choice (c): "protect at once").
    if (!(mem.stopLookups.has(id) && (!takeWhole(o) || ((mem.trail?.needsCheck(o) ?? unknownStop(o, mem)) === null && !OPEN_STATUSES.has(stopInForce(o.legs)?.status ?? ""))))) return pairWait("its own action is still running");
    mem.stopLookups.get(id)!();
    for (let i = 0; i < 200 && ctx.loop.busy(id); i++) await Promise.resolve(); // (bounded: microtasks only, no timer)
    if (ctx.loop.busy(id)) return pairWait("its own action is still running");
  }
  const wake = (at: number, room?: RoomNeed): void => ctx.loop.wake(id, at, "protect", room ? { room } : {});
  // Asked again just before each action starts (a close-out or another liquidation may have started meanwhile).
  const stillProtect = (): boolean => (typeof opts.protect === "function" ? opts.protect() : opts.protect);
  const protectNow = typeof opts.protect === "function" ? opts.protect() : opts.protect;
  // Group 1 review, round 1 (messaging): an entry reported stuck that is no longer the newest on its symbol gets its resolution line.
  if (latestPerSymbol.get(s.symbol)?.clientOrderId !== s.clientOrderId) await resolveStuck(d, mem, s.clientOrderId, `a newer ${s.symbol} position took over, and I watch that one now`);
  if (!protectNow || latestPerSymbol.get(s.symbol)?.clientOrderId !== s.clientOrderId || sellingSymbols.has(s.symbol)) {
    pairWait(!protectNow ? "selling is owned by a close-out or another sale" : latestPerSymbol.get(s.symbol)?.clientOrderId !== s.clientOrderId ? "a newer position on the symbol" : "another open sell holds the symbol");
    return;
  }
  // A4: a remainder protected by its fresh stop is left alone while that stop can still execute. Once the stop is gone (cancelled,
  // expired or rejected by anyone but our own sale) and the shares are still held, the missing-exit check below sells them, as before.
  const fresh = mem.freshStops.get(s.clientOrderId);
  // Michael's decision D of 2026-11-19 (logging only): this entry's fresh stop ended in this look while the shares still showed as held. Its
  // `late_notice` below then carries a label, since its lag counts from the bracket stop's cancel, not from the fresh stop's end (on
  // 2026-11-19 RIOT-19's 1-share fresh stop filled at 1:53:49.360 while the sync's positions read, 540 ms old, still showed the share, and
  // the record read as a gap of 800 s although the share was under its fresh stop all along).
  let freshEnded: { status: string; stopClientOrderId: string; msFromSent: number; covering: boolean } | null = null;
  // The exit pair, answer 3: this entry's pair, when it was dropped in this look as broken (its rest is cancelled by the sale below).
  let brokenPairId: string | null = null;
  if (fresh) {
    // Only while it covers the whole holding (group 1 review, round 2).
    const covering = held.has(s.symbol) && fresh.qty >= (heldQty.get(s.symbol) ?? 0) - 1e-9;
    // Michael's ruling B of 2026-11-12: still unclear 15 seconds after it was sent (as known before this sync's look): unprotected. The
    // look at the limit is part of cancelling it (freshStopTimeout), not a late confirmation.
    if (FRESH_STOP_LIMIT.on && covering && fresh.status === "unclear" && nowMs - fresh.placedAt >= FRESH_STOP_CONFIRM_MS) {
      await ctx.loop.act(id, "15 second limit", async () => {
        if (!stillProtect()) return;
        const t = await freshStopTimeout(d, day, mem, s, o, fresh, nowMs);
        if (t.attempted) (ctx.unprotected.push(s.symbol), mem.protectFirst?.mark(s.clientOrderId, s.symbol, "the order sync found it unprotected"));
        return t.recheckAt !== undefined ? { recheckAt: t.recheckAt, ...(t.room ? { room: t.room } : {}) } : undefined;
      });
      return;
    }
    const live = covering && (await freshStopLive(d, mem, fresh, listed.orders, nowMs, opts.streamLive === true, Math.max(1, listed.pages) + 1));
  if (live) {
      if (FRESH_STOP_LIMIT.on && fresh.status === "unclear") {
        // Still unclear: looked up again within 5 seconds, and the entry is looked at again at the 15 second limit (it is looked up at that
        // sync too, even if it is older than the 10 minute list).
        // Group 1, round 1 of the redesign (B3), with group 2's round 2: a lookup that found no room is tried again when there is room for it
      // and the coming sync's reads, and at least 0.5, 1, 2, then 4 s after refusals in a row (`roomWaitUntil`).
        const roomAt = fresh.lookRoomAt !== undefined ? Math.max(nowMs + 250, fresh.lookRoomAt) : Infinity;
        const due = Math.min(nowMs + FRESH_STOP_UNCLEAR_LOOKUP_MS, roomAt, fresh.placedAt + FRESH_STOP_CONFIRM_MS);
        wake(due);
        mem.mustLook.add(s.clientOrderId);
      }
      return;
    }
    if (fresh.pairBroken) {
      brokenPairs.add(fresh.stopClientOrderId);
      if (fresh.orderId) brokenPairId = fresh.orderId;
    }
    dropFreshStop(d, mem, s.clientOrderId, fresh.pairBroken ? "its exit pair's take-profit filled part (or its stop leg ended)" : held.has(s.symbol) ? "it no longer covers the holding" : "the shares are no longer held", nowMs);
    if (held.has(s.symbol)) {
      d.log?.("fresh_stop_gone", { symbol: s.symbol, clientOrderId: s.clientOrderId, stopClientOrderId: fresh.stopClientOrderId, status: fresh.status, msFromSent: nowMs - fresh.placedAt, ...viewAge(listAgeMs()) });
      freshEnded = { status: fresh.status, stopClientOrderId: fresh.stopClientOrderId, msFromSent: nowMs - fresh.placedAt, covering };
    }
  }
  // Michael's answer of 2026-11-30 (about 6:00 PM CT): the entry's pair filled part: its leftover shares go the missing-exit way (the pair's rest
  // cancelled, the shares sold at market), also while a lagging list still shows an exit of the old bracket open. Only then does it differ
  // from before: with no exit shown the same path is taken as always.
  const pairPart = mem.pairPartEntries.has(id) && hasLiveExit(o) && held.has(s.symbol);
  if (brokenMine && hasLiveExit(o) && !pairPart) pairWait("the order list still shows a live exit of the bracket"); // decision 4, logging only
  if (!protectingExit(o) || pairPart) {
    // Michael's item d of 2026-12-07 (capped-partial.ts): a capped entry whose 5 second cancel this worker sent. Alpaca's copy shows it
    // cancelled with some shares bought while an exit still shows held or pending cancel: looked at again after 0.25, 0.5 and 1 s (doubling)
    // and at CAPPED_SETTLE_MS from this worker's first sight of it (Alpaca's list may be behind its cancel of the exits), then decided as it
    // shows. At most 4 settle looks per entry.
    const cp: CappedFinal | null = !pairPart && d.cappedCancelSent?.(id) === true ? cappedPartialFinal(o) : null;
    if (cp && !cp.ok && cp.settling && !mem.cappedPartialDone.has(id)) {
      let seen = mem.cappedSettleSeen.get(id);
      if (seen === undefined) {
        seen = { first: nowMs, looks: 0 };
        mem.cappedSettleSeen.set(id, seen);
        if (mem.cappedSettleSeen.size > CAPPED_PARTIAL_KEPT) mem.cappedSettleSeen.delete(mem.cappedSettleSeen.keys().next().value!);
        // (Round 2, group 2's blocking 2, logging only: written at the first sight, so it carries the longest wait, `maxWaitMs`; the time
        // really waited is `capped_partial_final.settleWaitedMs`.)
        d.log?.("capped_partial_settle", { symbol: s.symbol, clientOrderId: id, exits: cp.exits, filledQty: o.filledQty, qty: o.qty, maxWaitMs: CAPPED_SETTLE_MS, foundBy: lookedUp.has(id) ? "lookup" : "listing", ...viewAge(listAgeMs()) });
      }
      if (nowMs - seen.first < CAPPED_SETTLE_MS) {
        mem.protectFirst?.mark(id, s.symbol, "a capped entry partly filled, its exits not settled");
        mem.mustLook.add(id);
        wake(Math.min(seen.first + CAPPED_SETTLE_MS, d.now().getTime() + CAPPED_SETTLE_STEP_MS * 2 ** Math.min(seen.looks, 3)));
        seen.looks++;
        return;
      }
    }
    // Michael's approved change of 2026-12-03 (about 6:55 PM CT): the held exits of a cancelled entry are no protection; told once per entry.
    if (heldExitsOfCancelledEntry(o)) noteHeldExitsOfCancelled(d, mem, s, o, nowMs, lookedUp.has(s.clientOrderId) ? "lookup" : "listing", held.has(s.symbol), viewAge(listAgeMs()));
    // Item 2 of 2026-11-13: an entry whose timed-out stop is known open with its cancel accepted or pending waits for that stop to end
    // (status checks, no sale tries); one known to have ended is tried at once.
    if (hasTimedOut(mem, s.clientOrderId)) {
      const w = await timedOutWait(d, mem, s, listed.orders, d.now().getTime());
      if (w !== null) {
        (ctx.unprotected.push(s.symbol), mem.protectFirst?.mark(s.clientOrderId, s.symbol, "the order sync found it unprotected"));
        wake(w.at, w.room);
        return;
      }
    }
    const due = retryDue(d, mem, s.clientOrderId, d.now().getTime());
    if ("wait" in due) {
      // Part A, step 1: tried moments ago and stuck; it is tried again at `due` (or when the shared request budget has room), and the
      // sync carries on with the others.
      (ctx.unprotected.push(s.symbol), mem.protectFirst?.mark(s.clientOrderId, s.symbol, "the order sync found it unprotected"));
      pairWait("waiting for its retry time or for room in the request budget"); // decision 4, logging only
      wake(due.wait, due.room);
      return;
    }
    // Michael's answer of 2026-11-14 (night) on ruling 1: a remainder the stack is already trying to give a fresh stop (A4; its stuck record
    // says so) whose take-profit our own cleanup cancelled is seen here with no exits at all once that cancel lands between one-round retries.
    // It still gets its fresh stop (the remainder's sale, with the stop price), not a market sale. Only before any fresh stop was recorded for
    // it (group 1, rulings round 1): a fresh stop that existed and then ended is sold at market as before; never for a timed-out stop (ruling B).
    const stRem = mem.stuck.get(id);
    // Michael's item d of 2026-12-07: the capped entry's bought shares (its final count, from this copy: the entry cancelled, both exits
    // cancelled, nothing sold) get the remainder route's fresh stop at the entry's own stop price, once per entry (`cappedPartialDone`).
    const cappedOk = cp?.ok === true && s.stopPrice > 0;
    const cappedStop = cappedOk && !mem.cappedPartialDone.has(id) && stRem?.freshStopRecorded !== true && !hasTimedOut(mem, id) ? s.stopPrice : null;
    const remainderStop = pairPart ? null : cappedStop ?? (stRem?.protecting === true && stRem.freshStopRecorded !== true && !hasTimedOut(mem, id) ? (stopLeg(o, mem.trail?.used() === true)?.stopPrice ?? s.stopPrice) : null); // (the trailing stop: cleanupSale puts the raised price in)
    const waiting = mem.trail?.waiting(id) === true && takeWhole(o); // (for the record; nothing branches on it but the protect-first mark)
    mem.protectFirst?.mark(s.clientOrderId, s.symbol, "no live exit");
    d.log?.("unprotected_position", { symbol: s.symbol, clientOrderId: s.clientOrderId, foundBy: lookedUp.has(s.clientOrderId) ? "lookup" : "listing", ...viewAge(listAgeMs()), ...(remainderStop !== null ? { asRemainder: true } : {}), ...(cappedOk ? { cappedPartial: true } : {}),...((mem.trail?.needsCheck(o) ?? unknownStop(o, mem)) !== null ? { stopToCheck: true } : {}), ...(waiting ? { waiting: true } : {}) });
    const endedAt = flattenLegs(o).filter((l) => l.side === "sell" && !OPEN_STATUSES.has(l.status)).map((l) => l.canceledAt ?? l.updatedAt ?? "").filter((x) => Number.isFinite(Date.parse(x))).sort().at(-1) ?? null;
    lateNotice(s, "missing", endedAt, freshEnded ? freshEndedLabel(freshEnded) : {});
    // Ruling B: a timed-out fresh stop of this entry still shown working is cancelled by this sale (which waits for Alpaca's cancel).
    const timedOutShown = listed.orders.filter((x) => mem.timedOutStops.get(x.clientOrderId) === s.clientOrderId && OPEN_STATUSES.has(x.status));
    const timedOutIds = timedOutShown.map((x) => x.id);
    // The exit pair, answer 3: the rest of a pair on this symbol (a broken one: part filled, or its stop leg ended; or the entry's own pair
    // just dropped as broken although the list still lags) is cancelled by this sale, which then sells the shares at market. Never a pair
    // that still protects (a protecting pair keeps the walk away: sellingSymbols).
    // Group 1, round 1: also every pair remembered broken on this symbol (by its order id), whether or not the list still shows it; a cancel
    // of one already ended is answered "already done" (the client treats 404 and 422 on a cancel as done).
    // Bounded: once Alpaca has answered a cancel of one (`cancelled`), it is not cancelled again; at most the 5 newest per symbol.
    const rememberedBroken = [...mem.brokenPairIds.values()].filter((b) => b.symbol === s.symbol && b.orderId && !b.cancelled).map((b) => b.orderId!).slice(-5);
    const pairIds = [...new Set([...listed.orders.filter((x) => x.symbol === s.symbol && x.clientOrderId.startsWith("cyrus-p-") && isExitPair(x) && OPEN_STATUSES.has(x.status) && (pairBroken(x) || brokenPairs.has(x.clientOrderId))).map((x) => x.id), ...rememberedBroken, ...(brokenPairId ? [brokenPairId] : [])])].filter((x) => !timedOutIds.includes(x));
    if (pairIds.length > 0) d.log?.("exit_pair_rest_cancel", { symbol: s.symbol, clientOrderId: s.clientOrderId, orderIds: pairIds, ...viewAge(listAgeMs()) });
    // Decision 4 of 2026-11-24 (logging only): when the sale of a broken pair's shares starts: how long after the worker learned this entry's
    // pair was broken (`msFromBroken`), and how much of that was this look's own reads (`msFromLookStart`, from the start of the look or sync
    // that reached the entry); the rest is the time before the look reached it.
    const own = brokenPairOf(mem, id);
    // Michael's item d of 2026-12-07 (logging only): what this look decided for a capped entry whose 5 second cancel was sent, once per entry.
    // Round 2 (group 2's blocking 3, rows and texts only): when item d's route is spent and this copy still shows the capped entry cancelled
    // with both exits cancelled and nothing sold (`cappedOk`), a remainder try (the ordinary route, after a refused stop) is labelled as the
    // capped entry's (`cappedLabel`): its rows and words only; what it cancels, sends, prices or skips is exactly the ordinary route's.
    const asBare = remainderStop !== null && timedOutIds.length === 0 && pairIds.length === 0;
    if (cp) noteCappedPartialDecision(d, mem, s, o, cp, cappedStop !== null && asBare ? (exitPairOn(day) ? "fresh stop or exit pair" : "fresh stop") : "today's handling", cappedStop !== null && !asBare ? "another order of the symbol must be cancelled first" : cappedOk && cappedStop === null ? "its fresh-stop route is spent" : null, lookedUp.has(id) ? "lookup" : "listing", nowMs, viewAge(listAgeMs()));
    // Group 2, round 3 (logging only): the cancel's outcome is logged by the sale after it was tried (cleanupSale), not here before it.
    await ctx.loop.act(id, "missing-exit sale", async () => {
      // Option Q, piece 1 (Michael's decision 3 of 2026-12-15): the re-check before the order sync acts. A live cancel try for this entry
      // that began at or after this sync's reads began, or a fresh stop (or pair) recorded for it since this walk decided, means this copy may
      // be older than that try's work: nothing is cancelled or sent, and the entry is looked at again at once (its next look decides from a
      // fresh copy). Bounded: one wake per skip, and a try runs at most once per entry a day.
      const qAt = mem.liveCancelStarted.get(id);
      if (qAt !== undefined && (qAt >= ctx.readFromMs || (mem.freshStops.has(id) && fresh === undefined))) {
        d.log?.("q_walk_skipped", { symbol: s.symbol, clientOrderId: id, liveCancelStartedAt: new Date(qAt).toISOString(), readFrom: new Date(ctx.readFromMs).toISOString(), freshStopNow: mem.freshStops.has(id) });
        return { recheckAt: d.now().getTime() };
      }
      if (pairIds.length > 0) {
        try {
          const t = d.now().getTime();
          d.log?.("exit_pair_sale_start", { symbol: s.symbol, clientOrderId: s.clientOrderId, pairClientOrderId: own?.cid ?? null, msFromBroken: own?.notedAt !== undefined ? t - own.notedAt : null, msFromLookStart: t - nowMs, protectNow: stillProtect() });
        } catch {
          /* logging only */
        }
      }
      if (!stillProtect()) return;
      const c = asBare
        ? await inTry(d, mem, s, due.go, "remainder", () => timedCleanup(d, day, mem, s, o, "bare", undefined, { stopPrice: remainderStop, stopCancelledAt: stopLeg(o, mem.trail?.used() === true)?.canceledAt ?? null, learned: learnedGone(mem, s.clientOrderId, mem.bareSeen.get(s.clientOrderId) ?? nowMs), ...(cp?.ok === true && cappedStop !== null ? { cappedPartial: { filledQty: cp.filledQty, qty: cp.qty } } : cp?.ok === true && cappedOk ? { cappedLabel: { filledQty: cp.filledQty, qty: cp.qty } } : {}) }))
        : await inTry(d, mem, s, due.go, "missing-exit sale", () => timedCleanup(d, day, mem, s, o, "missing", undefined, { ...(timedOutIds.length > 0 || pairIds.length > 0 ? { alsoCancel: [...timedOutIds, ...pairIds], alsoCancelStops: timedOutShown.map((x) => x.clientOrderId) } : {}), ...(pairPart ? { pairPart: { sold: pairSoldOf(s, listed.orders, [...ctx.latestPerSymbol.values()]) } } : {}) }));
      if (c.attempted) (ctx.unprotected.push(s.symbol), mem.protectFirst?.mark(s.clientOrderId, s.symbol, "the order sync found it unprotected"));
      return c.recheckAt !== undefined ? { recheckAt: c.recheckAt, ...(c.room ? { room: c.room } : {}) } : undefined;
    });
    return;
  }
  // Release A, fix 1: the take-profit is still open (so the check above passes) but the stop is gone and shares are left.
  const liveAt = mem.liveStopCancelled.get(s.clientOrderId);
  const bare = held.has(s.symbol) ? bareRemainder(o, liveAt, mem.trail?.used() === true) : null;
  // Michael's item 1 of 2026-11-13 (afternoon), logging first: what this sync's list showed for a stop the live update reported cancelled.
  if (liveAt !== undefined && !mem.listLagLogged.has(s.clientOrderId)) {
    const leg = stopLeg(o, mem.trail?.used() === true);
    if (leg && OPEN_STATUSES.has(leg.status)) {
      mem.listLagLogged.add(s.clientOrderId);
      d.log?.("stop_cancel_list_lag", { symbol: s.symbol, clientOrderId: s.clientOrderId, listStatus: leg.status, msFromLiveCancel: nowMs - liveAt, foundBy: lookedUp.has(s.clientOrderId) ? "lookup" : "listing", ...viewAge(listAgeMs()) });
    }
  }
  if (!bare) {
    mem.bareSeen.delete(s.clientOrderId);
    // Protect-first: its exits are live and no remainder is bare, so it is protected.
    if (!mem.stuck.has(s.clientOrderId)) mem.protectFirst?.protectedNow(s.clientOrderId);
    return;
  }
  // Group 2, round 4 of the weekend build: while the list still shows the stop open, the sale is not started (the sell gate counts that
  // stop, so the sale would wait inside this sync, up to about 22 s, and every entry after it would wait too). The entry is looked at again soon
  // instead (a list-lag wake of the protection loop): 0.5 s, then 1, then every 2 s (Michael, 2026-11-13 evening), for up to LIVE_LAG_WATCH_MS after the live report, each charged
  // run by the worker inside a P2 reservation of the shared request budget (rule 6: the 30 s window and the budget, and these steps); the sale
  // then starts in the first look or sync after the list clears. After that window the regular syncs carry on.
  if (bare.liveCancel) {
    const tries = (mem.liveLagTries.get(s.clientOrderId) ?? 0) + 1;
    mem.liveLagTries.set(s.clientOrderId, tries);
    mem.liveLagLastOpen.set(s.clientOrderId, nowMs);
    if (nowMs - liveAt! < LIVE_LAG_WATCH_MS) {
      // Michael's change of 2026-11-13 (evening): every 2 s after the first steps; since the redesign of 2026-11-14 each recheck runs inside
      // a P2 reservation of its cost (the sync's order list, its positions and this entry's lookup), so many remainders at once can never exceed it. With
      // no room the recheck waits for room (the loop's list-lag wake) until the last lagging remainder's 30 second window ends.
      const gap = Math.min(500 * 2 ** (tries - 1), LIVE_LAG_RECHECK_MAX_MS);
      // A list-lag wake (a lookup by id at the look for an entry older than the order list's window; its 30 s window).
      // Group 1, round 1 of part 2: timed from now (after the look's reads), as v22 and part 1 timed the recheck from the sync's end, so the
      // steps stay 0.5, 1, then 2 s apart however long the reads take.
      ctx.loop.wake(id, d.now().getTime() + gap, "lag", { extraRequests: createdMs(s) < fromMs ? 1 : 0, untilMs: liveAt! + LIVE_LAG_WATCH_MS });
      mem.mustLook.add(s.clientOrderId);
    }
    return;
  }
  // Logging only: the list now shows the stop ended, for an entry whose lag was logged. The list's lag lies between `lagAtLeastMs` (the
  // last sync that still saw the stop open) and `msFromLiveCancel` (this sync, the first that saw it ended); `syncsSawOpen` counts the
  // syncs that saw it still open (the quick rechecks and any other sync).
  if (liveAt !== undefined && mem.listLagLogged.has(s.clientOrderId) && !mem.listClearLogged.has(s.clientOrderId)) {
    mem.listClearLogged.add(s.clientOrderId);
    d.log?.("stop_cancel_list_cleared", { symbol: s.symbol, clientOrderId: s.clientOrderId, msFromLiveCancel: nowMs - liveAt, lagAtLeastMs: (mem.liveLagLastOpen.get(s.clientOrderId) ?? liveAt) - liveAt, syncsSawOpen: mem.liveLagTries.get(s.clientOrderId) ?? 0, ...viewAge(listAgeMs()) });
  }
  const firstSeen = mem.bareSeen.get(s.clientOrderId) ?? nowMs;
  mem.bareSeen.set(s.clientOrderId, firstSeen);
  const cancelTime = bare.stop.canceledAt ?? (bare.liveCancel ? new Date(liveAt!).toISOString() : (bare.stop.updatedAt ?? null));
  const parsed = cancelTime ? Date.parse(cancelTime) : NaN;
  // Alpaca's own cancel time, never later than this worker's first sight of it (a clock that runs behind cannot add wait).
  const since = Number.isFinite(parsed) ? Math.min(parsed, firstSeen) : firstSeen;
  if (nowMs - since < BARE_GRACE_MS) {
    const due = since + BARE_GRACE_MS;
    wake(due);
    // Group 1 review, round 2: the sync at the grace time must look this entry up again, even if it is older than the 10 minute read.
    mem.mustLook.add(s.clientOrderId);
    return;
  }
  const stuckDue = retryDue(d, mem, s.clientOrderId, d.now().getTime());
  if ("wait" in stuckDue) {
    // Part A, step 1: tried moments ago and stuck; it is tried again then (or when the shared request budget has room), and the sync
    // carries on with the others.
    (ctx.unprotected.push(s.symbol), mem.protectFirst?.mark(s.clientOrderId, s.symbol, "the order sync found it unprotected"));
    wake(stuckDue.wait, stuckDue.room);
    return;
  }
  const waiting = mem.trail?.waiting(id) === true && takeWhole(o); // (for the record; nothing branches on it but the protect-first mark)
  if (!waiting) mem.protectFirst?.mark(s.clientOrderId, s.symbol, "a remainder without its stop");
  // (Waiting for its turn at the trail's whole-copy lookups, a wait with its own row: not written again at each look; logging only.)
  if (!mem.wholeWaiting.has(id)) d.log?.("bare_remainder", { symbol: s.symbol, clientOrderId: s.clientOrderId, shares: bare.shares, stopCancelledAt: cancelTime, foundBy: lookedUp.has(s.clientOrderId) ? "lookup" : "listing", ...viewAge(listAgeMs()), ...((mem.trail?.needsCheck(o) ?? unknownStop(o, mem)) !== null ? { stopToCheck: true } : {}), ...(waiting ? { waiting: true } : {}) });
  lateNotice(s, "bare", cancelTime, { firstSeenAgoMs: d.now().getTime() - firstSeen });
  const tp = flattenLegs(o).find((l) => l.side === "sell" && l.type === "limit");
  // Decision 3 of 2026-11-06: the measurement starts the moment Alpaca accepts the sale, so it sees the sale's fill and the prints
  // after it (before, it was told only after the sale had filled, and 99 of 103 sales went unmeasured).
  const onSellSent = (x: { symbol: string; qty: number; clientOrderId: string; atMs: number }) => {
    if (x.symbol !== s.symbol) return;
    try {
      d.onBareSale?.({ symbol: x.symbol, shares: x.qty, takeProfit: tp?.limitPrice ?? null, atMs: x.atMs, clientOrderId: x.clientOrderId });
    } catch {
      /* a measurement must never break the sync */
    }
  };
  await ctx.loop.act(id, "remainder", async () => {
    if (!stillProtect()) return;
    const c = await inTry(d, mem, s, stuckDue.go, "remainder", () => timedCleanup(d, day, mem, s, o, "bare", onSellSent, { stopPrice: bare.stop.stopPrice ?? s.stopPrice, stopCancelledAt: cancelTime, learned: learnedGone(mem, s.clientOrderId, firstSeen) }));
    if (c.attempted) (ctx.unprotected.push(s.symbol), mem.protectFirst?.mark(s.clientOrderId, s.symbol, "the order sync found it unprotected"));
    if (!c.stuck) mem.bareSeen.delete(s.clientOrderId);
    return c.recheckAt !== undefined ? { recheckAt: c.recheckAt, ...(c.room ? { room: c.room } : {}) } : undefined;
  });
}

const EPS_QTY = 1e-9;

// The stuck record on the hidden-hold backoff (5, 10, 20, then every 30 seconds; retryDue reserves room in the shared request budget when
// it is due).
function backoffStuck(mem: SyncMemory, symbol: string, clientOrderId: string, nowMs: number, why: string): StuckEntry {
  const st = mem.stuck.get(clientOrderId) ?? { symbol, since: nowMs, nextAt: 0, delayMs: 0, alerted: false, escalated: false, lastTriedAt: nowMs, why: "" };
  st.lastTriedAt = nowMs;
  st.delayMs = st.delayMs > 0 ? Math.min(st.delayMs * 2, backoffCap(mem, clientOrderId)) : STUCK_RETRY_FIRST_MS;
  st.nextAt = nowMs + st.delayMs;
  if (!st.why) st.why = why;
  mem.stuck.set(clientOrderId, st);
  return st;
}

// A retry's reservation (the redesign of 2026-11-14): what `inTry` reserves when the try starts.
type TrySpec = { n: number; timedOut: boolean };
// Group 1, round 4 of part 2: what a P1 try of `n` requests waiting for room will ask the budget, with the look's two reads (the order list
// and the positions) ahead of it, as `roomWaitUntil` counts them. The loop checks it locally (no request) before it looks again.
const p1Room = (n: number, minuteCap?: number): RoomNeed => ({ cls: "P1", n, reads: 2, ...(minuteCap !== undefined ? { minuteCap } : {}) });
// Michael's ruling of 2026-11-17: a stuck sale's room need (an ordinary stuck retry or a timed-out stop's try), so its local room check keeps
// new entries giving way while it waits for Alpaca's room.
const saleRoom = (n: number, minuteCap?: number): RoomNeed => ({ ...p1Room(n, minuteCap), stuckSale: true });
// An ordinary stuck retry's ceiling on the budgeted minute (none for a timed-out stop's try).
const retryCap = (timedOut: boolean): number | undefined => (timedOut ? undefined : STUCK_RETRY_MINUTE_CAP);
function retryDue(d: RiskDeps, mem: SyncMemory, clientOrderId: string, nowMs: number): { wait: number; room: RoomNeed } | { go: TrySpec | null } {
  const st = mem.stuck.get(clientOrderId);
  const timedOut = hasTimedOut(mem, clientOrderId);
  // A first try (no stuck record, or due at once) goes ahead, never refused (decision 4): counted as a first try. Since group 1's round 1
  // of the weekend build, a try for an entry with a timed-out stop is never a first try: it always needs room for a whole try.
  if (!timedOut && (!st || st.nextAt === 0)) return { go: null };
  // Group 1, round 4 of part 2: any wait of a retry ends in a try that needs room for its whole try, so the loop's wake for it is a room
  // wake: checked against the budget locally, with no look (and no request) until the try would have room.
  if (st && st.nextAt > nowMs) return { wait: st.nextAt, room: saleRoom(timedOut ? TIMED_OUT_TRY_REQUESTS : STUCK_TRY_REQUESTS, retryCap(timedOut)) };
  // The redesign of 2026-11-14, part 1: a retry is class P1 of the shared request budget. It starts only with room for its whole try
  // (TIMED_OUT_TRY_REQUESTS for an entry with a timed-out stop, else STUCK_TRY_REQUESTS); what it sends is counted as it is sent. Part 2
  // (the advisor's point, and group 1's leak note): here the room is only looked at; the reservation is taken when the try starts (`inTry`,
  // inside the loop's action, after its busy check and the stand-aside rules are asked again).
  const n = timedOut ? TIMED_OUT_TRY_REQUESTS : STUCK_TRY_REQUESTS; // the cheap retry (CHEAP_RETRY) is admitted on the same 10
  const room = budgetOf(d, mem).roomFor("P1", n, true, 0, retryCap(timedOut));
  if (room.ok) return { go: { n, timedOut } };
  return { wait: waitForRoom(d, mem, st, clientOrderId, timedOut, n, room, nowMs), room: saleRoom(n, retryCap(timedOut)) };
}

// Waiting for room (not a backoff step of the try itself): until there is room for the coming sync's reads and the try, and at least 0.5, 1,
// 2, then 4 s after refusals in a row (group 2, round 2 of the redesign).
function waitForRoom(d: RiskDeps, mem: SyncMemory, st: StuckEntry | undefined, clientOrderId: string, timedOut: boolean, n: number, refusal: Refusal, nowMs: number): number {
  const why = refusal.why;
  const waits = st ? (st.roomWaits = (st.roomWaits ?? 0) + 1) : 1;
  const at = roomWaitUntil(d, mem, "P1", n, waits, nowMs, 2, true, retryCap(timedOut));
  if (st) st.nextAt = at;
  // Michael's ruling of 2026-11-17: refused for Alpaca's room, new entries give way until this sale looks again (request-budget.ts).
  budgetOf(d, mem).noteStuckSaleWaiting(refusal, at, timedOut ? "timed-out stop try" : "stuck retry");
  if (timedOut && waits === 1) d.log?.("timed_out_try_out_of_room", { clientOrderId, why, retryInMs: at - nowMs });
  return at;
}

// Runs one try: inside its P1 reservation (a retry), taken now, or counted as a first try. The reservation ends with the try. A retry that
// finds no room now (another try took it since the walk looked) sends nothing and waits for room.
async function inTry(d: RiskDeps, mem: SyncMemory, s: OrderRecord, spec: TrySpec | null, label: string, fn: () => Promise<{ attempted: boolean; stuck: boolean; recheckAt?: number }>): Promise<{ attempted: boolean; stuck: boolean; recheckAt?: number; room?: RoomNeed }> {
  if (!spec) {
    // Item 3 of the night build (decision 4 changed): a first try would wait for room above the urgent floor, at most 3 s, then go ahead;
    // switched off (FIRST_TRY_PACING in request-budget.ts), so it goes ahead at once as on v24.
    if (d.sleep) await budgetOf(d, mem).paceFirst(FIRST_TRY_MOST, label, d.sleep, true);
    return withReservation(budgetOf(d, mem).first(label), fn, "first");
  }
  const r = budgetOf(d, mem).tryReserve("P1", spec.n, { label: spec.timedOut ? "timed-out stop try" : "stuck retry", limitRetries: spec.timedOut, ...(spec.timedOut ? {} : { minuteCap: STUCK_RETRY_MINUTE_CAP }) });
  const st = mem.stuck.get(s.clientOrderId);
  if (!(r instanceof Reservation)) return { attempted: true, stuck: true, recheckAt: waitForRoom(d, mem, st, s.clientOrderId, spec.timedOut, spec.n, r, d.now().getTime()), room: saleRoom(spec.n, retryCap(spec.timedOut)) };
  if (st) st.roomWaits = 0;
  return withReservation(r, fn);
}
const plural = (n: number, one: string, many: string = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const minutesText = (ms: number): string => (ms < 60_000 ? plural(Math.max(1, Math.round(ms / 1000)), "second") : plural(Math.round(ms / 60_000), "minute"));

// Part A, step 4: the one alert after 5 minutes stuck (mentions Michael), by the clock (Michael's decision of 2026-11-09).
// Group 2 review of 2026-11-12, rounds 1 and 2 (messaging only): not posted while the entry's remembered fresh stop protects the position:
// its known status is working, or the order list the sync has already read (`listed`, read only) shows that stop (by its client id)
// working, in either case covering the holding. This is the case of a fresh stop whose first answer was unclear and which Alpaca in fact
// holds. Nothing is written here (not the stuck record, not the fresh stop's status), so the alert can still come if that stop ends.
async function escalateIfDue(d: RiskDeps, mem: SyncMemory, clientOrderId: string, heldQty?: number, listed?: readonly Order[]): Promise<void> {
  const st = mem.stuck.get(clientOrderId);
  const now = d.now().getTime();
  if (!st || !st.alerted || st.escalated || now - st.since < STUCK_ESCALATE_MS) return;
  // Messaging only (group 2, round 1 of the night release): nothing held, nothing to escalate; the entry's closing line follows.
  if (heldQty !== undefined && heldQty <= 1e-9) return;
  const fresh = mem.freshStops.get(clientOrderId);
  const covers = (q: number) => heldQty === undefined || q >= heldQty - 1e-9;
  const working = (status: string) => OPEN_STATUSES.has(status) && status !== "pending_cancel";
  const shown = fresh ? listed?.find((x) => x.clientOrderId === fresh.stopClientOrderId && working(x.status)) : undefined;
  // A status still "unclear" holds it too: the sync's walk looks that stop up (or the list shows it) and settles it, so a real problem is
  // reported at most one sync later.
  if (fresh && (fresh.status === "unclear" || (working(fresh.status) && covers(fresh.qty)) || (shown && covers(shown.qty - shown.filledQty)))) return;
  // Group 2, round 1 of the night release (messaging only): not posted while a sale of ours (cyrus-x-) covering the holding is working
  // in the list the sync has already read (ruling B's sale after the 15 second limit, waiting for Alpaca to fill it).
  const ourSale = (listed ?? []).filter((x) => x.symbol === st.symbol && x.side === "sell" && x.clientOrderId.startsWith("cyrus-x-") && working(x.status)).reduce((n, x) => n + Math.max(0, x.qty - x.filledQty), 0);
  if (ourSale > 0 && covers(ourSale)) return;
  st.escalated = true;
  // Michael's decision 2 of 2026-11-13 (10:15 AM), messaging only: the 5 minute alert says only what the stack knows, so it is true
  // whether or not a stop rests at Alpaca. One present-tense variant states what the list this sync has just read shows; every other
  // case leads with "I can't confirm a protective stop", plus what the stack last saw, in the past tense.
  const shownStop = (listed ?? []).find((x) => mem.timedOutStops.get(x.clientOrderId) === clientOrderId && OPEN_STATUSES.has(x.status));
  const minutes = minutesText(now - st.since);
  if (shownStop) {
    const known = st.restingStop?.stopClientOrderId === shownStop.clientOrderId ? st.restingStop.cancel : undefined;
    const cancel = shownStop.status === "pending_cancel" ? "Alpaca shows it pending cancel but has not finished cancelling it" : known === "refused" ? "Alpaca did not accept my last cancel of it" : known === "accepted" || mem.timedOutCancelAccepted.has(shownStop.clientOrderId) ? "Alpaca accepted my cancel of it but still shows it working" : "my cancel of it has not taken effect";
    await d.say("alerts", `**Michael: ${st.symbol}'s fresh protective stop, not confirmed in time, is still resting at Alpaca after ${minutes}; ${cancel}, so I still cannot sell the shares.** That stop may still protect them, but I no longer count on it. Please check ${st.symbol} in Alpaca's dashboard and close it there if needed. I keep trying.`, { mentionOwner: true });
    return;
  }
  // What the stack last saw of the entry's timed-out stop, as a fact with its time (never a claim about now).
  const noted = st.restingStop;
  let seen = "";
  if (noted && (listed ?? []).some((x) => x.clientOrderId === noted.stopClientOrderId && !OPEN_STATUSES.has(x.status))) {
    delete st.restingStop;
    seen = " Alpaca's order list now shows its fresh stop (not confirmed in time) ended.";
  } else if (noted) {
    const cancel = noted.cancel === "pending" ? "Alpaca showed it pending cancel" : noted.cancel === "refused" ? "Alpaca did not accept my last cancel of it" : noted.cancel === "accepted" || mem.timedOutCancelAccepted.has(noted.stopClientOrderId) ? "Alpaca had accepted my cancel of it but still showed it working" : "my cancel of it had not taken effect";
    seen = ` At my last check its fresh stop (not confirmed in time) was still resting at Alpaca; ${cancel}.`;
  }
  const what = st.protecting ? "protect or sell it" : "sell it";
  // Group 2, round 3 of the weekend build: the reason is left out when it says what the sentence after it says (the last check's finding).
  const reason = seen && (st.why ?? "").startsWith("at my last check") ? "" : ` (${st.why || "still held"})`;
  await d.say("alerts", `**Michael: I can't confirm a protective stop for ${st.symbol} after ${minutes}, and I have not been able to ${what} yet**${reason}.${seen} I am checking, and I will ${what} if it is still unconfirmed. Please check ${st.symbol} in Alpaca's dashboard and close it there if needed. I keep trying.`, { mentionOwner: true });
}

// Fix C (Michael's approval of 2026-11-10): the closing line for a sale reported as "not filled yet": when every sale of the entry is seen
// filled in Alpaca's list, or the entry is no longer open (its shares are gone). A sale Alpaca ended unfilled, or one not seen filled
// within AWAITING_FILL_MAX_MS, is dropped without a line (the order sync deals with the shares if they are still held), except a partly filled
// exit pair's sale (one line). No request.
// Group 2 of 2026-12-07 (messaging only): where a "not filled yet" record is kept. On 2026-12-07 NNN's two sales (the fast sale's 2
// shares, then the order sync's sale of the 2 filled after the fast sale's read) were both reported "not filled yet", and the second record
// replaced the first under the entry's id, so only one closing line came and no drop was stored. The entry's id is the key while it holds no
// other sale's record (or holds this same sale's); otherwise the entry's id with this sale's ids, so each reported sale keeps its own record.
function awaitingKey(mem: SyncMemory, entryId: string, saleIds: readonly string[]): string {
  const prev = mem.awaitingFill.get(entryId);
  if (!prev || (prev.saleIds.length === saleIds.length && prev.saleIds.every((x, i) => x === saleIds[i]))) return entryId;
  return `${entryId}#${saleIds.join(",")}`;
}
async function settleAwaiting(d: RiskDeps, mem: SyncMemory, orders: Order[] | null, activeIds: ReadonlySet<string>): Promise<void> {
  const now = d.now().getTime();
  for (const [key, a] of [...mem.awaitingFill]) {
    const id = a.entryClientOrderId;
    const sales = orders ? a.saleIds.map((sid) => orders.find((o) => o.clientOrderId === sid) ?? null) : [];
    const ended = sales.some((o) => o !== null && (o.status === "canceled" || o.status === "expired" || o.status === "rejected") && !(o.filledQty > 0));
    const filled = sales.length > 0 && sales.every((o) => o !== null && o.status === "filled");
    if (filled || (!activeIds.has(id) && !ended)) {
      mem.awaitingFill.delete(key);
      if (a.pairRest) {
        d.onPairRestSold?.(a.symbol, a.qty);
        d.log?.("exit_pair_rest_sold", { symbol: a.symbol, clientOrderId: id, qty: a.qty, by: "order sync" });
      }
      else if (a.kind === "bare" && d.onRemainderSold) d.onRemainderSold(a.symbol, a.qty, a.hidden === true);
      // Group 1 review, round 1 (note 4): not waited for, so a slow Discord can never hold up the sync's safety sales after it.
      else void Promise.resolve(d.say("alerts", a.kind === "bare" ? `**${a.symbol}: the sale of the remaining ${plural(a.qty, "share")} has filled.**` : `**${a.symbol}: the sale of its ${plural(a.qty, "share")} has filled.**`)).catch(() => undefined);
      continue;
    }
    if (ended || now - a.since > AWAITING_FILL_MAX_MS) {
      mem.awaitingFill.delete(key);
      // Its first line was kept out of `alerts`, so a sale that ended unfilled, or is not seen filled in time, is said here (once).
      if (a.pairRest) void Promise.resolve(d.say("alerts", `**${a.symbol}: the market sale of the ${plural(a.qty, "share")} left by a partly filled exit pair ${ended ? "ended without filling" : "is not seen filled after 2 minutes"}.** I keep checking the position, and post again only if its shares cannot be protected or sold.`)).catch(() => undefined);
      d.log?.("awaiting_fill_dropped", { symbol: a.symbol, clientOrderId: id, saleClientOrderIds: a.saleIds.slice(0, 5), qty: a.qty, ended, ageMs: now - a.since });
    }
  }
}

// Group 2, round 2 of the weekend build (messaging only): an entry with a timed-out stop that has no open report in this process (after a
// restart, a stop loaded from the database or found pending cancel at start-up; or an older entry that is again the newest on its symbol
// after its earlier report was resolved) gets the first alert once, and from then the 5 minute alert and the resolution line as any other.
// The time given is when this process noticed it (group 2, round 3), not when protection was lost.
async function reportTimedOutOnce(d: RiskDeps, mem: SyncMemory, s: OrderRecord, nowMs: number): Promise<void> {
  const st = mem.stuck.get(s.clientOrderId);
  if (st?.alerted) return;
  const rec = st ?? { symbol: s.symbol, since: nowMs, nextAt: 0, delayMs: 0, alerted: false, escalated: false, lastTriedAt: nowMs, why: "" };
  rec.alerted = true;
  rec.why ||= "its fresh stop was not confirmed in time, so I do not count it as protection";
  mem.stuck.set(s.clientOrderId, rec);
  await d.say("alerts", `**Michael: I can't confirm a protective stop for ${s.symbol} (noticed at ${centralClock(new Date(nowMs))}): its fresh stop was not confirmed in time, so I do not count it as protection.** I am checking, and I will sell it if still unconfirmed. I will post again when it is sold or gone.`, { mentionOwner: true });
}

// Item 2 of 2026-11-13 (Michael's decision, the leftovers), with group 1's round 1 fixes: what to do this sync for an entry with a timed-out
// fresh stop. Returns null to go on to the sale (whole tries, P1 reservations of the shared request budget), or the moment to look again while it
// waits. It waits while the stop is known open (the sync's list shows it, or the last try or check saw it, whatever the state of our cancel:
// accepted, pending or refused): a sale try could not sell the shares that stop holds. Its status comes free from the sync's list when the
// list shows it; otherwise one lookup by client id (a P1 reservation of 2 in the shared request budget, with the open orders below), every 10 seconds with the live updates down and every 30
// with them up, then Alpaca's open orders if that lookup fails; a check that fails both ways waits on its own backoff (doubling to a
// minute). Ended (cancelled, expired, rejected, unknown to Alpaca, or not among the open orders): noted, and the sale is tried (when a whole
// try fits). While it waits its cancel is sent again on the backoff's steps (5, 10, 20, then every 30 seconds; the first at once), 1
// request each, never while Alpaca shows it pending cancel.
// Group 1, round 4 of part 2: the time to look again, and when that time is a check's or a cancel's (each needs room in the budget), what it
// will ask for, so the loop waits for that room locally (no request) instead of looking again.
async function timedOutWait(d: RiskDeps, mem: SyncMemory, s: OrderRecord, listed: readonly Order[], nowMs: number): Promise<{ at: number; room?: RoomNeed } | null> {
  await reportTimedOutOnce(d, mem, s, nowMs);
  const st = mem.stuck.get(s.clientOrderId);
  for (const [stop, entry] of mem.timedOutStops) {
    if (entry !== s.clientOrderId || mem.timedOutEndedAt.has(stop)) continue;
    const shown = listed.find((x) => x.clientOrderId === stop);
    if (shown && !OPEN_STATUSES.has(shown.status)) {
      // The sync's own list shows it ended (or filled: the shares are gone, and the sale finds nothing to sell).
      noteTimedOutStopEnded(mem, stop, nowMs);
      d.log?.("fresh_stop_timeout_ended", { symbol: s.symbol, clientOrderId: s.clientOrderId, stopClientOrderId: stop, status: shown.status, by: "order list" });
      continue;
    }
    const noted = st?.restingStop?.stopClientOrderId === stop ? st.restingStop.cancel : undefined;
    // Group 1, round 1 of the weekend build: also when our cancel was refused. A stop known open holds the shares, so a sale try cannot sell
    // them; a cheap check and the cancel sent again (on the backoff) do the work at 1 request each.
    const waiting = shown ? true : noted === "accepted" || noted === "pending" || noted === "refused";
    if (!waiting) continue;
    // The first cancel goes at once if none has been tried yet; later ones on the backoff.
    const tried = noted !== undefined || mem.timedOutCancelAccepted.has(stop);
    const chk = mem.timedOutCheck.get(stop) ?? { probeAt: 0, resendAt: tried ? nowMs + STUCK_RETRY_FIRST_MS : nowMs, resendDelayMs: STUCK_RETRY_FIRST_MS, probeFailed: false, probeFailDelayMs: 0 };
    mem.timedOutCheck.set(stop, chk);
    let status = shown?.status;
    let orderId = shown?.id;
    if (!shown) {
      // Group 1, round 1 of the weekend build: a failed check is simply checked again on its backoff (a sale try could not sell shares
      // the known-open stop holds, and would spend about 13 requests).
      if (chk.probeAt > nowMs) return { at: chk.probeAt, room: p1Room(TIMED_OUT_CHECK_REQUESTS) };
      // The redesign of 2026-11-14, part 1: the check is class P1 of the shared request budget, with room for both of its reads.
      const r = budgetOf(d, mem).tryReserve("P1", TIMED_OUT_CHECK_REQUESTS, { label: "timed-out stop check", limitRetries: true });
      if (!(r instanceof Reservation)) {
        chk.roomWaits = (chk.roomWaits ?? 0) + 1;
        chk.probeAt = roomWaitUntil(d, mem, "P1", TIMED_OUT_CHECK_REQUESTS, chk.roomWaits, nowMs);
        return { at: chk.probeAt, room: p1Room(TIMED_OUT_CHECK_REQUESTS) };
      }
      chk.roomWaits = 0;
      try {
        await withReservation(r, async () => {
          try {
            const x = await d.broker.findOrderByClientId(stop);
            status = x ? x.status : "unknown_at_alpaca";
            orderId = x?.id;
          } catch (err) {
            // The lookup by client id failed: Alpaca's open orders are the second way (one more request, in the same reservation; as at
            // the 15 second limit). Not among them: taken as ended, and the sale is tried (it never sells shares a working stop holds, sells.ts).
            d.log?.("fresh_stop_lookup_failed", { symbol: s.symbol, stopClientOrderId: stop, by: "status check", error: (err as Error).message.slice(0, 120) });
            const x = (await d.broker.listOrders("open", undefined, "the status check of a timed-out stop")).find((y) => y.clientOrderId === stop);
            status = x ? x.status : "not in Alpaca's open orders";
            orderId = x?.id;
          }
        });
      } catch (err) {
        d.log?.("fresh_stop_lookup_failed", { symbol: s.symbol, stopClientOrderId: stop, by: "status check, open orders", error: (err as Error).message.slice(0, 120) });
        // Rule of 2026-11-13: the next check comes on a backoff (the normal interval, doubling, at most a minute), never at the next sync.
        chk.probeFailed = true;
        const base = mem.streamLive ? TIMED_OUT_PROBE_STREAM_MS : TIMED_OUT_PROBE_NO_STREAM_MS;
        chk.probeFailDelayMs = chk.probeFailDelayMs > 0 ? Math.min(chk.probeFailDelayMs * 2, TIMED_OUT_PROBE_FAIL_MAX_MS) : base;
        chk.probeAt = d.now().getTime() + chk.probeFailDelayMs;
        return { at: chk.probeAt, room: p1Room(TIMED_OUT_CHECK_REQUESTS) };
      }
      chk.probeFailed = false;
      chk.probeFailDelayMs = 0;
      d.log?.("fresh_stop_timeout_check", { symbol: s.symbol, clientOrderId: s.clientOrderId, stopClientOrderId: stop, status });
      if (!OPEN_STATUSES.has(status as string)) {
        noteTimedOutStopEnded(mem, stop, d.now().getTime());
        continue;
      }
      chk.probeAt = d.now().getTime() + (mem.streamLive ? TIMED_OUT_PROBE_STREAM_MS : TIMED_OUT_PROBE_NO_STREAM_MS);
      // The cancel state we know is kept (a refused cancel stays refused until one is accepted); pending cancel is what Alpaca shows.
      if (st) st.restingStop = { stopClientOrderId: stop, cancel: status === "pending_cancel" ? "pending" : noted === "refused" ? "refused" : "accepted" };
    }
    // Messaging only: the reason the 5 minute alert gives is what this check found, not an older error.
    // Past tense (group 2, round 2 of the weekend build): the alert can come a check later, so it states what this check saw.
    if (st) st.why = status === "pending_cancel" ? "at my last check Alpaca had not finished cancelling its fresh stop (not confirmed in time)" : "at my last check its fresh stop (not confirmed in time) was still open at Alpaca";
    // Known open: our cancel again, at most on the backoff's steps (not while Alpaca shows it pending cancel).
    if (status !== "pending_cancel" && orderId && chk.resendAt <= nowMs) {
      // The redesign of 2026-11-14, part 1: class P1 of the shared request budget (1 request).
      const r = budgetOf(d, mem).tryReserve("P1", 1, { label: "timed-out stop cancel again", limitRetries: true });
      if (r instanceof Reservation) {
        chk.roomWaits = 0;
        try {
          await withReservation(r, () => d.broker.cancelOrder(orderId!));
          d.log?.("fresh_stop_timeout_cancel", { symbol: s.symbol, clientOrderId: s.clientOrderId, stopClientOrderId: stop, by: "status check", again: mem.timedOutCancelAccepted.has(stop) });
          mem.timedOutCancelAccepted.add(stop);
        } catch (err) {
          d.log?.("fresh_stop_timeout_cancel_failed", { symbol: s.symbol, clientOrderId: s.clientOrderId, stopClientOrderId: stop, by: "status check", again: mem.timedOutCancelAccepted.has(stop), error: (err as Error).message.slice(0, 120) });
          if (st) {
            st.restingStop = { stopClientOrderId: stop, cancel: "refused" };
            st.why = "Alpaca did not accept my last cancel of its fresh stop (not confirmed in time)";
          }
        }
        chk.resendDelayMs = Math.min(chk.resendDelayMs * 2, STUCK_RETRY_MAX_MS);
        chk.resendAt = d.now().getTime() + chk.resendDelayMs;
      } else {
        // Group 1, round 1 of the weekend build: no room now, so not before the budget has room (never a quick look again).
        chk.roomWaits = (chk.roomWaits ?? 0) + 1;
        chk.resendAt = roomWaitUntil(d, mem, "P1", 1, chk.roomWaits, nowMs);
      }
    }
    const lookAt = shown ? nowMs + 10_000 : chk.probeAt;
    const resendAt = status !== "pending_cancel" ? chk.resendAt : Infinity;
    const next = Math.max(Math.min(lookAt, resendAt), nowMs + 250);
    // Room only when the next time is the cancel's (it needs room for one request) or the check's; a look at a stop the list shows is not.
    if (resendAt <= lookAt) return { at: next, room: p1Room(1) };
    return shown ? { at: next } : { at: next, room: p1Room(TIMED_OUT_CHECK_REQUESTS) };
  }
  return null;
}

// Part C: the one line when a position that was reported stuck resolves (no mention). Nothing is posted for an entry never reported.
// Michael's ruling B of 2026-11-12: a fresh stop still unclear 15 seconds after it was sent. The remainder is treated as unprotected:
// the stop is looked up by its client id and, if Alpaca has it open, cancelled through the cleanup sale (which waits for Alpaca's cancel
// before it sells, and never counts that stop as protection); the shares are then sold through the checked sell path (it never sells more
// than is held counting sells already open, so a stop Alpaca did take cannot be sold on top of). Michael gets an alert at once, and the
// stuck record (already "alerted") gives the one line when it resolves (sold, or gone).
async function freshStopTimeout(d: RiskDeps, day: DayRecord, mem: SyncMemory, s: OrderRecord, o: Order, f: FreshStop, nowMs: number): Promise<{ attempted: boolean; stuck: boolean; recheckAt?: number; room?: RoomNeed }> {
  mem.freshStops.delete(s.clientOrderId);
  mem.timedOutStops.set(f.stopClientOrderId, s.clientOrderId);
  mem.timedOutDirty = true; // written to the database by this sync (item 2 of 2026-11-13)
  let cancelId: string | null = f.orderId;
  let found: string = "lookup failed";
  // The redesign of 2026-11-14, part 1 (with group 2's round 1 finding): the 15 second limit's lookups (TIMED_OUT_CHECK_REQUESTS, 2) and its
  // first try (TIMED_OUT_TRY_REQUESTS, 13) are each a P1 try of the shared request budget, reserved separately, so a lookup made in the last
  // 5 seconds (the unclear stop's own, every 5 seconds) does not keep the limit from looking. Without room for the lookups they are skipped;
  // without room for the first try it comes when the budget has room (the order sync's walk, on the stuck record's time), as a try for an
  // entry with a timed-out stop (it never sells shares a working stop holds, sells.ts). The alert says which.
  const budget = budgetOf(d, mem);
  const look = budget.tryReserve("P1", TIMED_OUT_CHECK_REQUESTS, { label: "15 second limit lookup", limitRetries: true });
  if (!(look instanceof Reservation)) found = "not looked up (no room in the request budget)";
  else
    await withReservation(look, async () => {
      try {
        const x = await d.broker.findOrderByClientId(f.stopClientOrderId);
        found = x ? x.status : "unknown_at_alpaca";
        if (x) cancelId = OPEN_STATUSES.has(x.status) ? x.id : null;
        else cancelId = null;
      } catch (err) {
        d.log?.("fresh_stop_lookup_failed", { symbol: f.symbol, error: (err as Error).message.slice(0, 120) });
        // The lookup by client id failed: Alpaca's open orders are a second way to find it (one more request, in the same reservation).
        try {
          const x = (await d.broker.listOrders("open", undefined, "the check on a new stop order that was slow to confirm")).find((y) => y.clientOrderId === f.stopClientOrderId);
          found = x ? x.status : "not in Alpaca's open orders";
          cancelId = x ? x.id : null;
        } catch {
          /* neither read answered: the sale below still cannot sell shares a working stop holds (sells.ts) */
        }
      }
    });
  d.log?.("fresh_stop_timeout", { symbol: s.symbol, clientOrderId: s.clientOrderId, stopClientOrderId: f.stopClientOrderId, msFromSent: nowMs - f.placedAt, found, cancelling: cancelId !== null });
  // The stop filled after all: its shares are sold; the next sync closes the entry. Nothing to cancel or sell.
  if (found === "filled") return { attempted: false, stuck: false };
  const sale = budget.tryReserve("P1", TIMED_OUT_TRY_REQUESTS, { label: "timed-out stop try", limitRetries: true });
  const saleNow = sale instanceof Reservation;
  const left = f.qty;
  const st = mem.stuck.get(s.clientOrderId) ?? { symbol: s.symbol, since: nowMs, nextAt: 0, delayMs: 0, alerted: false, escalated: false, lastTriedAt: nowMs, why: "" };
  if (!st.alerted) {
    st.alerted = true;
    st.why = "its fresh protective stop was not confirmed within 15 seconds";
    mem.stuck.set(s.clientOrderId, st);
    const it = left === 1 ? "it" : "them";
    const notAsked = found.startsWith("not looked up");
    // Messaging only (group 2, round 1 of the redesign): what the stack is doing now, true whether or not the budget had room.
    const what = saleNow
      ? cancelId
        ? `I am cancelling that stop and selling ${it} now`
        : notAsked || found === "lookup failed"
          ? `Alpaca could not be asked about that stop, so I am selling ${it} now`
          : `Alpaca told me it does not hold that stop open, so I am selling ${it} now`
      : cancelId
        ? `I will cancel that stop and sell ${it} as soon as my request budget has room`
        : notAsked
          ? `I have not been able to ask Alpaca about that stop yet (no room in my request budget); I will sell ${it} as soon as there is room`
          : found === "lookup failed"
            ? `Alpaca could not be asked about that stop, so I will sell ${it} as soon as my request budget has room`
            : `Alpaca told me it does not hold that stop open, so I will sell ${it} as soon as my request budget has room`;
    try {
      await d.say("alerts", `**Michael: ${s.symbol}'s fresh protective stop for ${plural(left, "share")} was not confirmed within 15 seconds, so I treat ${it} as unprotected.** ${what}, and will post again when ${left === 1 ? "it is" : "they are"} sold or gone.`, { mentionOwner: true });
    } catch (err) {
      if (saleNow) sale.end(); // never left holding room
      throw err;
    }
  }
  if (!saleNow) {
    // Its first try waits for room (not a backoff step).
    st.roomWaits = (st.roomWaits ?? 0) + 1;
    st.nextAt = roomWaitUntil(d, mem, "P1", TIMED_OUT_TRY_REQUESTS, st.roomWaits, nowMs);
    st.lastTriedAt = nowMs;
    d.log?.("timed_out_try_out_of_room", { symbol: s.symbol, clientOrderId: s.clientOrderId, stage: "15 second limit", why: sale.why, retryInMs: st.nextAt - nowMs });
    // Michael's ruling of 2026-11-17: an unprotected position's sale waiting for Alpaca's room: new entries give way until it looks again.
    budgetOf(d, mem).noteStuckSaleWaiting(sale, st.nextAt, "15 second limit's sale");
    return { attempted: true, stuck: true, recheckAt: st.nextAt, room: saleRoom(TIMED_OUT_TRY_REQUESTS) };
  }
  return withReservation(sale, () => cleanupSale(d, day, mem, s, o, "missing", undefined, cancelId ? { alsoCancel: [cancelId], alsoCancelStops: [f.stopClientOrderId], alsoCancelBy: "15 second limit" } : {}));
}

async function resolveStuck(d: RiskDeps, mem: SyncMemory, clientOrderId: string, how: string): Promise<boolean> {
  const st = mem.stuck.get(clientOrderId);
  mem.stuck.delete(clientOrderId);
  if (!st?.alerted) return false;
  // Messaging only: the shares left after a sale of ours went out (ruling 1's one-round retries): they were sold.
  if (how === "no longer held" && st.saleSentAt !== undefined && d.now().getTime() - st.saleSentAt <= AWAITING_FILL_MAX_MS) how = "sold";
  await d.say("alerts", `${st.symbol}: ${how} (${minutesText(d.now().getTime() - st.since)} after I reported that I could not confirm its protective stop).`);
  return true;
}

// Release 1 of 2026-11-09 (Michael's approval of parts A, B and C, builds/c2-proposal-2026-11-09.md): the cleanup sale of ONE entry
// whose exits are gone ("missing") or whose stop is gone with shares left ("bare").
// - Part B, step 1 (and part A, step 2): the entry is looked up again by its client id right before acting (one request), since the
//   sync's own list can be a minute old. If its exits have sold every share, or (for "missing") it has a live exit after all, or (for
//   "bare") its stop is live, nothing is cancelled or sold.
// - Part B, steps 2 to 4: only that entry's own live exits are cancelled (by id, which also reaches exits Alpaca's open list does not
//   show), and at most that entry's own shares are sold, so a newer position on the same symbol keeps its exits and its shares.
// - Part A, step 1: a round that finds the shares held with no open order visible ends the attempt; it is retried after 5, 10, 20, then
//   every 30 seconds.
// - Part C and part A, step 4: one alert when first stuck, one after 5 minutes stuck, one line when it resolves.
// A4: `extra.stopPrice` (a "bare" remainder): a fresh stop at that price instead of the market sale (sells.ts protectWithStop).
// A5: `extra.fast` (a "missing" entry that filled as the stack's 5 second cancel reached Alpaca): sold at once, without waiting for
// Alpaca's cancel of its exits to show; the sale waits in sells.ts until that cancel frees the share, and nothing happens if Alpaca kept them.
// Michael's decision 2 of 2026-11-23 (logging only): the worker's first sight of an entry's old stop gone, on its own clock: the live
// update's arrival (`liveStopCancelSeenAt`) or the order sync's first sight (`seenMs`: `bareSeen`, kept across a stuck try, else this
// sync's start), whichever came first. Reads memory only. After a restart the memory is empty, so it is the new worker's first sync.
export interface LearnedGone {
  atMs: number;
  by: "live update" | "order sync";
}
export function learnedGone(mem: Pick<SyncMemory, "liveStopCancelSeenAt">, clientOrderId: string, seenMs: number | undefined): LearnedGone | undefined {
  const live = mem.liveStopCancelSeenAt.get(clientOrderId);
  if (live !== undefined && Number.isFinite(live) && (seenMs === undefined || !Number.isFinite(seenMs) || live <= seenMs)) return { atMs: live, by: "live update" };
  return seenMs !== undefined && Number.isFinite(seenMs) ? { atMs: seenMs, by: "order sync" } : undefined;
}

// Michael's decision 2 of 2026-11-25 (logging only): "the missing-exit sale records its checks (logging only), so cases like AMBA-57 can be
// split." One `missing_exit_sale_checks` row at the end of each missing-exit sale (the order sync's sale of a position found without its
// exits, or of a broken exit pair's rest, its stuck retries, a timed-out stop's tries, and ruling B's 15 second limit route,
// freshStopTimeout; not the fast sale, which stores its own rows, and not a try that ends before its sale, `cleanup_skipped`): when it
// started and ended, its rounds, its timed
// reads (SaleRead, at most 40, `readsMore`), its looks, pauses, polls and market sales (SaleChecks, sells.ts), its cancels sent and answered,
// and what it sold. Built only from what the sale returned: no request, no wait; never throws.
// Michael's yes of 2026-12-22 (entry 233, records only: "each read's time during a protective sale"): every other one-position protective sale stores the
// same row as `protective_sale_checks`, with `sale`: "fast" (the quick sale for lost exits), "capped partial" (a capped entry's part, item d of
// 2026-12-07) or "remainder" (shares left without their stop). So `missing_exit_sale_checks` keeps its meaning and its count.
function logMissingExitChecks(d: Pick<RiskDeps, "log" | "now">, s: Pick<OrderRecord, "symbol" | "clientOrderId">, r: LiquidateResult, alsoCancel: readonly string[], pairPart = false, other: "fast" | "capped partial" | "remainder" | null = null): void {
  try {
    const c = r.checks;
    d.log?.(other ? "protective_sale_checks" : "missing_exit_sale_checks", {
      ...(other ? { sale: other } : {}),
      symbol: s.symbol,
      clientOrderId: s.clientOrderId,
      ...(alsoCancel.length > 0 ? { alsoCancel: alsoCancel.slice(0, 5).map((x) => x.slice(0, 8)) } : {}),
      ...(pairPart ? { pairPart: true } : {}), // the rest of a partly filled pair, sold although the list still showed the old bracket
      startedAt: r.startedAt ?? null,
      endedAt: d.now().toISOString(),
      rounds: c?.rounds ?? null,
      cancelsSentAt: r.steps?.cancelsSentAt.slice(0, 6) ?? [],
      cancelsAnsweredAt: r.steps?.cancelsAnsweredAt.slice(0, 6) ?? [],
      reads: r.reads ?? [],
      ...(r.readsMore ? { readsMore: r.readsMore } : {}),
      looks: c?.looks ?? [],
      ...(c?.looksMore ? { looksMore: c.looksMore } : {}),
      pauses: c?.pauses ?? [],
      polls: c?.polls ?? [],
      ...(c?.pollsMore ? { pollsMore: c.pollsMore } : {}),
      sales: c?.sales ?? [],
      sold: r.sold.filter((x) => x.symbol === s.symbol).reduce((n, x) => n + x.qty, 0),
      flat: r.flat,
      ...(r.yielded ? { yielded: true, stoodAside: r.stoodAside ?? null } : {}),
      errors: r.errors.slice(0, 3).map((e) => e.slice(0, 160)),
    });
  } catch {
    /* logging only */
  }
}

// Michael's choice (c) of 2026-12-01 (about 4:25 PM CT): "Once a loss is shown, do not ask Alpaca about the raised stop; protect at once from the stored
// raised price." So a sale asks about the stop (`knownStop`) only while the entry's copy shows the take-profit whole and nothing was told; with no limit
// (his answer 2, Infinity). And his answer 3 of 2:25 PM: "a lookup in progress is dropped when a loss becomes known, and the position is looked at again at
// once": told by a live update (`mem.tellLoss`), or by a later look that finds the action busy. What a left lookup answers later changes nothing (it is
// not learned from, and its error is taken); the client's own attempts of it (at most 3, each at most 10 s) go on, counted as ever. No timer.
// Requests a minute and in 5 s: entries not tracked since a restart (their first lookup), and tracked ones (a sighting too old). Measured (round 10):
// tighter limits on the first kind leave a stop lost alone after a restart unfound for minutes at 20 hidden positions; looser ones on the second
// delay the sales of a loss of 20 positions that comes after those lookups.
export type WholeKind = "untracked" | "tracked";
export const WHOLE_REQUESTS: Record<WholeKind, readonly [number, number]> = { untracked: [60, 10], tracked: [36, 9] };
// A try starts only with room for its entry's own lookup and two of its stop's (the stop and the one hop to its successor, the usual answered case).
export const WHOLE_TRY_NEEDS = 2;
export const WHOLE_BLOCKED_FIRST_MS = 5_000;
export const WHOLE_BLOCKED_MAX_MS = 10_000;
// A waiting entry holds back others' turns only while it asked again within this long (more than the longest wait between its looks).
export const WHOLE_TURN_STALE_MS = 65_000;
// How soon after its turn a try's own repeat counts as part of it (the repeat comes 0.5 s later).
export const WHOLE_REPEAT_MS = 1_000;
// Alpaca's remaining requests a whole copy's lookup leaves at least (the trail's own asks: RAISE_MIN_REMAINING, 100).
// Group 1's prototype of round 10 (B1, for Michael): a floor of 83, so that other traffic holding Alpaca's remaining near 90 does not stop them.
export const WHOLE_LOOKUP_MIN_REMAINING = 83;
export const NO_ROOM = "no room (the trail's own limit)";
export class StopLookup {
  left = false;
  private end: () => void = () => undefined;
  private readonly over = new Promise<"over">((r) => (this.end = () => r("over")));
  private readonly told = (): void => {
    this.left = true;
    this.end();
  };
  private readonly mem: SyncMemory;
  private readonly id: string;
  private readonly now: () => number;
  private readonly remaining: () => number;
  private readonly limited: boolean;
  private readonly kind: WholeKind;
  constructor(mem: SyncMemory, id: string, now: () => number, remaining: () => number, limited: boolean, kind: WholeKind) {
    this.mem = mem;
    this.id = id;
    this.now = now;
    this.remaining = remaining;
    this.limited = limited;
    this.kind = kind;
    mem.stopLookups.set(id, this.told);
  }
  async race<T>(ask: () => Promise<T>): Promise<T> {
    if (this.limited && !this.left && !this.room()) throw new Error(NO_ROOM);
    const x = this.left ? "over" : await Promise.race([this.limited ? this.counted(ask) : ask(), this.over]);
    if (x === "over") throw new Error("left: its loss became known");
    return x as T;
  }
  done(): void {
    if (this.mem.stopLookups.get(this.id) === this.told) this.mem.stopLookups.delete(this.id);
  }
  // Room for one more attempt: one of its try's own counted ones, else the account-wide room.
  private room(): boolean {
    return (this.mem.wholePrepaid.get(this.id) ?? 0) > 0 || this.mem.wholeRoomInMs(this.now(), this.remaining(), this.kind) === 0;
  }
  // Each attempt the lookup sends is counted account-wide; the client retries only while there is room (in the scope it was asked in, charged as before).
  private counted<T>(ask: () => Promise<T>): Promise<T> {
    const outer = requestScope.getStore();
    const reservation: ScopeReservation = {
      charge: (path) => {
        const pre = this.mem.wholePrepaid.get(this.id) ?? 0;
        if (pre > 0) this.mem.wholePrepaid.set(this.id, pre - 1);
        else this.mem.wholeRequests[this.kind].push(this.now());
        outer?.reservation?.charge(path);
      },
      retryRoomLeft: () => Math.min(outer?.reservation?.retryRoomLeft() ?? Infinity, this.room() ? 1 : 0),
    };
    return requestScope.run({ tag: outer?.tag ?? "routine", reservation }, ask);
  }
}

// The trailing stop (group 1 of 2026-11-30): which stop of this entry is in force, when the copy at hand cannot say: its stop is shown `replaced` with
// no successor (on any entry, tracked or not, before or after a restart, on a day trailing is used), or the trail cannot vouch for it (`needsCheck`). Asked
// of Alpaca by id (the successor Alpaca names, else the stop itself), at most 4 lookups. `unknown`: it could not be told.
// Trailing not used that day (group 1, round 14): none, as v45, which never looked a stop up by id (a stop replaced by hand stays v45's case).
function unknownStop(o: Order, mem: SyncMemory): string | null {
  if (mem.trail?.used() !== true) return null;
  const st = stopInForce(o.legs);
  return st && st.status === "replaced" ? (st.replacedBy ?? st.id) : null;
}
async function knownStop(d: RiskDeps, mem: SyncMemory, s: OrderRecord, o: Order, kind: string, asked: StopLookup): Promise<{ o: Order; unknown: boolean; resolved: boolean; answered: boolean; said: string }> {
  const seen = new Set<string>();
  const copy = o;
  const chain: string[] = stopInForce(o.legs)?.status === "replaced" ? [stopInForce(o.legs)!.id] : []; // the stops found replaced on the way
  let resolved = false;
  let said = ""; // what it got when it was not answered
  let answered = true; // the last lookup made (an error, a timeout or "no such order" is not an answer about the stop)
  for (let i = 0; i < 4; i++) {
    const id = mem.trail?.needsCheck(o) ?? unknownStop(o, mem);
    if (id === null) return { o, unknown: false, resolved, answered, said };
    if (seen.has(id)) break;
    seen.add(id);
    try {
      const at = d.now().getTime();
      const x = await asked.race(() => d.broker.getOrderById(id));
      answered = x !== null;
      if (!x) {
        said = NO_SUCH_ORDER;
        break;
      }
      resolved = true;
      mem.trail?.learn(x, "sale lookup", at, copy);
      d.log?.("stop_raise_checked", { symbol: s.symbol, entry: s.clientOrderId, orderId: id, status: x.status, kind });
      const st = stopInForce(o.legs);
      // (A position the trail knows is read through `view`; the copy of another is put right here, never by a replacement Alpaca rejected.)
      if (st && st.status === "replaced" && !mem.trail?.knows(s.clientOrderId) && x.status !== "rejected") o = { ...o, legs: o.legs.map((l) => (l.id !== st.id ? l : x.id === st.id ? { ...l, status: x.status, replacedBy: x.replacedBy ?? null, filledQty: x.filledQty, canceledAt: x.canceledAt ?? null } : { ...x, legs: [] })) };
      // After a restart this is the first the trail hears of the entry: the stop in force found, it is tracked from here on.
      if (mem.trail && x.status === "replaced") chain.push(x.id);
      else mem.trail?.track(s, copy, x, chain, at);
      o = mem.trail?.view(o) ?? o;
    } catch (err) {
      answered = false;
      said = (err as Error).message === NO_ROOM ? NO_ROOM : NOT_ANSWERED;
      d.log?.("cleanup_lookup_failed", { symbol: s.symbol, clientOrderId: s.clientOrderId, kind, error: (err as Error).message.slice(0, 120) });
      break;
    }
  }
  // Only a stop shown `replaced` stays unknown: one the copy shows ended, with no successor Alpaca could name open, is gone.
  const unknown = stopInForce(o.legs)?.status === "replaced" && (mem.trail?.needsCheck(o) ?? unknownStop(o, mem)) !== null;
  // (Each lookup that failed or was empty is in this row too, with which it was.)
  if (unknown || !answered) d.log?.("stop_raise_checked", { symbol: s.symbol, entry: s.clientOrderId, orderId: null, status: unknown ? "not known" : "told otherwise", kind, ...(answered ? {} : { unanswered: true, said, ...(asked.left ? { cut: true } : {}) }) });
  return { o, unknown, resolved, answered, said };
}

// A stop not told, its lookup not answered (or not sent: no room), while the copy shows the take-profit whole: nothing is cancelled or sold
// (UNANSWERED_STARTS_MS); asked again 0.5 s later, then 20, 40 and every 60 s. Null once UNANSWERED_STARTS_MS has passed (the other value only).
function unansweredWait(d: RiskDeps, mem: SyncMemory, s: OrderRecord, kind: "missing" | "bare", said: string): { attempted: false; stuck: false; recheckAt?: number } | null {
  const now = d.now().getTime();
  const u = mem.stopUnanswered.get(s.clientOrderId) ?? { sinceMs: mem.trail?.seenOpenAt(s.clientOrderId) ?? now, nextMs: 0, delayMs: 0 };
  if (!(now - u.sinceMs < UNANSWERED_STARTS_MS.ms)) return null;
  u.delayMs = u.delayMs === 0 ? 500 : Math.min(60_000, Math.max(20_000, u.delayMs * 2));
  u.nextMs = Math.min(now + u.delayMs, u.sinceMs + UNANSWERED_STARTS_MS.ms);
  mem.stopUnanswered.set(s.clientOrderId, u);
  if (mem.stopUnanswered.size > 2_000) mem.stopUnanswered.delete(mem.stopUnanswered.keys().next().value!);
  // (A wait: not an unprotected position found and tried; the row and the one alert are the trail's.)
  mem.trail?.waitStarted(s.clientOrderId, s.symbol, kind, u.sinceMs, said);
  mem.protectFirst?.protectedNow(s.clientOrderId);
  return { attempted: false, stuck: false, ...(u.delayMs === 500 ? { recheckAt: u.nextMs } : {}) };
}

async function cleanupSale(d: RiskDeps, day: DayRecord, mem: SyncMemory, s: OrderRecord, listedCopy: Order, kind: "missing" | "bare", onSellSent?: (x: { symbol: string; qty: number; clientOrderId: string; atMs: number }) => void, extra: { stopPrice?: number | null; stopCancelledAt?: string | null; fast?: { fillAtMs: number }; alsoCancel?: string[]; alsoCancelStops?: string[]; alsoCancelBy?: string; learned?: LearnedGone; pairPart?: { sold: number }; cappedPartial?: { filledQty: number; qty: number }; cappedLabel?: { filledQty: number; qty: number } } = {}): Promise<{ attempted: boolean; stuck: boolean; recheckAt?: number }> {
  let o = listedCopy;
  // Group 1, round 5: a live update during this try that the entry's timed-out stop ended overrides any backoff this try would set.
  const tryStartMs = d.now().getTime();
  const stopEndedDuringTry = (): boolean => [...mem.timedOutStops].some(([stop, entry]) => entry === s.clientOrderId && (mem.timedOutEndedAt.get(stop) ?? -1) >= tryStartMs);
  const dueNow = (now: number): { attempted: true; stuck: true; recheckAt: number } => {
    const st = mem.stuck.get(s.clientOrderId);
    if (st) {
      st.nextAt = 0;
      delete st.restingStop;
    }
    return { attempted: true, stuck: true, recheckAt: now };
  };
  // Item 2 of 2026-11-13: a try for an entry with a timed-out stop is shaped to fit its reservation (TIMED_OUT_TRY_REQUESTS): one round, a
  // half-second wait for Alpaca's cancel, no entry lookup. Since the redesign of 2026-11-14 (part 1) it runs inside its P1 reservation in the
  // shared request budget (taken by the caller before the try starts); every request it sends is counted as it is sent, and it is never cut
  // short for lack of room.
  const timedOutTry = hasTimedOut(mem, s.clientOrderId);
  // The trailing stop: this entry's stop could not be told and Alpaca did not answer about it; it is not time to ask again (no request). Only while
  // its copy shows the take-profit whole (open, nothing sold).
  const unanswered = extra.fast ? undefined : mem.stopUnanswered.get(s.clientOrderId);
  // The account-wide room for a try that would look a whole copy's hidden stop up (`wholeRoomInMs`): none, nothing is sent; looked at again once
  // there is room (a wait, its row as an unanswered one's). Its own lookup is counted as one of those requests.
  const wholeKind: WholeKind = mem.trail?.tracks(s.clientOrderId) ? "tracked" : "untracked";
  const wholeAsk = !extra.fast && mem.trail?.used() === true && takeWhole(listedCopy) && !mem.liveLossTold.has(s.clientOrderId) && (mem.trail?.needsCheck(listedCopy) ?? unknownStop(listedCopy, mem)) !== null;
  if (!wholeAsk) mem.wholeWaiting.delete(s.clientOrderId);
  if (wholeAsk && !(unanswered && d.now().getTime() < unanswered.nextMs)) {
    const now = d.now().getTime();
    // (Not before its wait has passed: nothing is sent, no turn asked for.)
    if (now < (mem.wholeBackoff.get(s.clientOrderId)?.nextMs ?? 0)) return { attempted: false, stuck: false };
    const inMs = mem.wholeTurnInMs(s.clientOrderId, now, d.governor?.budget() ?? Infinity, wholeKind);
    if (inMs > 0) {
      mem.trail?.waitStarted(s.clientOrderId, s.symbol, kind, unanswered?.sinceMs ?? mem.trail?.seenOpenAt(s.clientOrderId) ?? now, NO_ROOM);
      mem.protectFirst?.protectedNow(s.clientOrderId);
      mem.wholeBlocked(s.clientOrderId, now, inMs);
      return { attempted: false, stuck: false };
    }
  }
  if (unanswered && takeWhole(listedCopy) && !mem.liveLossTold.has(s.clientOrderId) && d.now().getTime() < unanswered.nextMs && (mem.trail?.needsCheck(listedCopy) ?? unknownStop(listedCopy, mem)) !== null) return { attempted: false, stuck: false };
  // Michael's ruling 1 of 2026-11-14 (night): a retry (a try for an entry already reported stuck) is one round, so it fits its reservation;
  // a first try keeps its 3 rounds (it is counted, never refused, decision 4).
  const ordinaryRetry = !timedOutTry && mem.stuck.has(s.clientOrderId);
  // A5: the fast sale has just looked the entry up itself, so it is not looked up a second time here. Item 2 of 2026-11-13: nor a try for an
  // entry with a timed-out stop (whose bracket exits ended long ago): the copy from this sync's own list or lookup is used.
  // Michael's decision 1 of 2026-11-17 (CHEAP_RETRY): the cheap path skips the entry lookup and sells against the sell gate's one read.
  const cheap = cheapRetryApplies({ ordinaryRetry, kind, fast: !!extra.fast, streamLive: mem.streamLive, alsoCancel: extra.alsoCancel?.length ?? 0, listedCopy });
  // The trailing stop: a raise of this symbol in flight is waited for here, before the entry is looked up (at most what is left of its one second,
  // stored; the sale below then waits no more).
  const raiseSale = mem.trail?.saleFor(s.symbol);
  mem.entryLookups.add(s.clientOrderId);
  try {
  if (mem.trail?.inFlight(new Set([s.symbol]))) await waitForRaise(mem.trail, new Set([s.symbol]), kind === "missing" ? "missing-exit sale" : "remainder", d.sleep ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms))), () => d.now().getTime(), raiseSale!);
  if (!extra.fast && !timedOutTry && !cheap) try {
    const fresh = await d.broker.findOrderByClientId(s.clientOrderId);
    if (fresh) o = mem.trail?.view(fresh) ?? fresh;
    else d.log?.("cleanup_lookup_empty", { symbol: s.symbol, clientOrderId: s.clientOrderId, kind });
  } catch (err) {
    d.log?.("cleanup_lookup_failed", { symbol: s.symbol, clientOrderId: s.clientOrderId, kind, error: (err as Error).message.slice(0, 120) });
  }
  } finally {
    mem.entryLookups.delete(s.clientOrderId);
  }
  // The trailing stop: a stop this copy shows `replaced` with no successor (or one the trail cannot vouch for) is NOT KNOWN, never gone. While the copy
  // shows the take-profit whole and no live update told of a loss, Alpaca is asked about it by id before anything is cancelled or sold. Answered, and still
  // not told: once more half a second later, then today's handling. Not answered: nothing is cancelled or sold (UNANSWERED_STARTS_MS, trail.ts); asked again
  // 0.5 s later, then 20, 40 and every 60 s. With a loss known nothing is asked: today's handling at once, at the raised price (Michael's choice (c)).
  let stopResolved = false;
  if (!extra.fast) {
    // (Nothing to ask: no await either, so a sale with trailing off interleaves as it always has.)
    const loss = !takeWhole(o) || mem.liveLossTold.has(s.clientOrderId);
    const ask = !loss && (mem.trail?.needsCheck(o) ?? unknownStop(o, mem)) !== null ? new StopLookup(mem, s.clientOrderId, () => d.now().getTime(), () => d.governor?.budget() ?? Infinity, mem.trail?.used() === true, mem.trail?.tracks(s.clientOrderId) ? "tracked" : "untracked") : null;
    const k = ask === null ? { o, unknown: false, resolved: false, answered: true, said: "" } : await knownStop(d, mem, s, o, kind, ask).finally(() => ask.done());
    // Its loss became known while the lookup ran: this try's own copy is older than the loss, so the entry is looked at again at once.
    if (ask?.left) return { attempted: false, stuck: false, recheckAt: d.now().getTime() };
    o = k.o;
    stopResolved = k.resolved;
    if (k.unknown && !k.answered && takeWhole(o) && k.said === NO_ROOM) {
      // No room for its stop's lookup (the account-wide limit): nothing more is sent; looked at again after its wait, as above.
      const now = d.now().getTime();
      mem.trail?.waitStarted(s.clientOrderId, s.symbol, kind, mem.stopUnanswered.get(s.clientOrderId)?.sinceMs ?? mem.trail?.seenOpenAt(s.clientOrderId) ?? now, NO_ROOM);
      mem.protectFirst?.protectedNow(s.clientOrderId);
      mem.wholeBlocked(s.clientOrderId, now, mem.wholeRoomInMs(now, d.governor?.budget() ?? Infinity, mem.trail?.tracks(s.clientOrderId) ? "tracked" : "untracked"));
      return { attempted: false, stuck: false };
    }
    if (k.unknown && !k.answered && takeWhole(o)) {
      const w = unansweredWait(d, mem, s, kind, k.said);
      if (w) return w;
      mem.trail?.waitEnded(s.clientOrderId, `no answer for ${UNANSWERED_STARTS_MS.ms / 1_000} s`);
    } else {
      mem.stopUnanswered.delete(s.clientOrderId);
      if (mem.trail?.waiting(s.clientOrderId)) mem.trail.waitEnded(s.clientOrderId, mem.liveLossTold.has(s.clientOrderId) ? "a live update told" : !takeWhole(o) ? "its copy shows the loss" : k.unknown ? "answered: which stop is in force was not told" : "answered");
    }
    if (k.unknown && takeWhole(o) && !mem.stopUnknown.has(s.clientOrderId)) {
      mem.stopUnknown.add(s.clientOrderId);
      if (mem.stopUnknown.size > 2_000) mem.stopUnknown.delete(mem.stopUnknown.values().next().value!);
      return { attempted: true, stuck: false, recheckAt: d.now().getTime() + 500 };
    }
    mem.stopUnknown.delete(s.clientOrderId);
  }
  // Messaging and records only (group 2, round 9): the stop in force is a raised one the copy does not show (or cannot vouch for), so nothing here
  // knows whether Alpaca kept it, cancelled it, or is selling with it; the words then say only that.
  const hiddenStop = (mem.trail?.needsCheck(o) ?? unknownStop(o, mem));
  if (hiddenStop !== null && !extra.fast) d.log?.("hidden_stop_sale", { symbol: s.symbol, clientOrderId: s.clientOrderId, kind, stopId: hiddenStop, takeProfit: flattenLegs(o).find((l) => l.side === "sell" && l.type === "limit")?.status ?? null, atMs: d.now().getTime() });
  // Michael's item d of 2026-12-07: the copy this try decides on (its own lookup, when it made one) must still show the capped entry cancelled
  // with some shares bought and both exits cancelled with nothing sold; otherwise nothing is cancelled or sent, the route is spent, and the
  // entry is looked at again at once (today's handling then).
  if (extra.cappedPartial) {
    const again = cappedPartialFinal(o);
    if (!again.ok) {
      noteCappedPartialDone(mem, s.clientOrderId);
      d.log?.("capped_partial_skipped", { symbol: s.symbol, clientOrderId: s.clientOrderId, why: again.why, exits: again.exits });
      return { attempted: false, stuck: false, recheckAt: d.now().getTime() };
    }
  }
  // Round 2 (group 2's blocking 3, rows and texts only): the capped entry's rows and words go on item d's own try (`cappedPartial`) and on a
  // later remainder try (`cappedLabel`) whose copy here still shows the capped entry cancelled with both exits cancelled and nothing sold.
  // Nothing that cancels, sends, prices or skips reads `cappedTag`; those read `extra.cappedPartial` only.
  const cappedTag = extra.cappedPartial ?? (extra.cappedLabel && cappedPartialFinal(o).ok ? extra.cappedLabel : null);
  // (After a partly filled pair seen through a lagging list, what the pair itself sold is not this entry's to sell any more.)
  // Michael's item c of 2026-12-07: one count, used here and by the sale's re-check right before it sells (`ownRecheck` below).
  const ownCountOf = (x: Order): number => x.filledQty - exitFilledQty(x) - (extra.pairPart?.sold ?? 0);
  const ownShares = ownCountOf(o);
  // A5: at the moment the entry's fill arrives, Alpaca has not cancelled its exits yet, so they still look live: the sale goes ahead and
  // waits for that cancel in sells.ts (if Alpaca keeps the exits, nothing is sold).
  // Michael's approved change of 2026-12-03 (about 6:55 PM CT): the held exits of a cancelled entry are no protection here either (the entry's
  // own lookup above still shows them held); this sale cancels them with the entry's other open exits and sells exactly its bought shares.
  const stillNeeded = extra.fast || extra.pairPart ? true : kind === "missing" ? !protectingExit(o) : bareRemainder(o, undefined, mem.trail?.used() === true) !== null;
  if (!(ownShares > EPS_QTY) || !stillNeeded) {
    d.log?.("cleanup_skipped", { symbol: s.symbol, clientOrderId: s.clientOrderId, kind, ownShares, liveExit: hasLiveExit(o) });
    await resolveStuck(d, mem, s.clientOrderId, ownShares > EPS_QTY ? "it has a live exit again" : "its own exit orders sold the shares");
    return { attempted: false, stuck: false };
  }
  // A5: nothing is cancelled by the fast sale (the exits are Alpaca's to cancel, or to keep).
  // Ruling B of 2026-11-12: `alsoCancel`, a fresh stop that was not confirmed in time (cancelled here, and never counted as protection).
  const cancelIds = extra.fast ? [] : [...flattenLegs(o).filter((l) => l.side === "sell" && OPEN_STATUSES.has(l.status)).map((l) => l.id), ...(extra.alsoCancel ?? [])];
  // Michael's decision 2 of 2026-11-13 (group 2, round 1 of the weekend build): this reason reaches Discord in the sell gate's refusal
  // alert, so it says only what the stack knows. Nothing branches on it.
  const reason = kind === "missing" ? "protective stop not confirmed" : cappedTag ? CAPPED_PARTIAL_REASON : "stop cancelled after a partial take-profit";
  // Fix C of 2026-11-10: the client ids of this entry's sales, for the closing line when a sale is not seen filled yet.
  const saleIds: string[] = [];
  let firstSaleAt: number | null = null;
  const sent = (x: { symbol: string; qty: number; clientOrderId: string; atMs: number }) => {
    if (x.symbol === s.symbol) {
      saleIds.push(x.clientOrderId);
      firstSaleAt ??= x.atMs;
    }
    onSellSent?.(x);
  };
  // The trailing stop: the raised price as it stands now (the wait and the lookup above may have settled a raise).
  const asked = extra.stopPrice ?? 0;
  const tracked = mem.trail?.knows(s.clientOrderId) === true;
  const copyStop = tracked ? (mem.trail!.stopPriceFor(s.clientOrderId) ?? stopLeg(o)?.stopPrice ?? extra.stopPrice) : stopResolved ? Math.max(asked, stopLeg(o, mem.trail?.used() === true)?.stopPrice ?? 0) : extra.stopPrice;
  // Michael's answer 4 of 2026-12-01: never below the raised stop stored before a restart (an entry not tracked; a tracked one's is in stopPriceFor).
  const bareStop = tracked ? copyStop : Math.max(copyStop ?? 0, mem.trail?.storedStopFor(s) ?? 0) || copyStop;
  // Michael's item d of 2026-12-07: a capped entry's fresh stop is at the entry's own stop price exactly (its stop leg was never raised: the
  // trail never tracks a partly bought entry).
  const protectAt = kind === "bare" && extra.stopPrice != null && extra.stopPrice > 0 && bareStop != null ? (extra.cappedPartial ? extra.stopPrice : bareStop) : null;
  // Logging only (group 2, round 8): where the price of the fresh stop (or pair) this try may place came from.
  const priceRecord = protectAt !== null ? (mem.trail?.priceRecord(s) ?? null) : null;
  if (priceRecord) d.log?.("fresh_stop_price", { symbol: s.symbol, clientOrderId: s.clientOrderId, price: protectAt, copyPrice: copyStop ?? null, ...priceRecord });
  // The exit pair (Michael's approval of 2026-11-21): with the day's switch on, the remainder gets an exit pair instead of the stop alone, its
  // limit at the bracket's original take-profit price (answer 1). Not when that price is unknown or not at least 1 cent above the stop.
  // Michael's answer of 2026-11-21 (afternoon): at most one pair try per position; once refused, later tries go straight to the plain stop.
  const pairRefusedEarlier = protectAt !== null && exitPairOn(day) && mem.pairRefusedEntries.has(s.clientOrderId); // logging (group 2, round 1)
  // Michael's decision 3 of 2026-11-30: one pair per position, tried once, whatever the order list shows (a lagging list can show the bracket's
  // take-profit still open after a pair partly filled and its rest ended, and the entry then comes down this path again). The plain stop goes
  // in the same round instead, then the market sale.
  const pairTriedEarlier = protectAt !== null && exitPairOn(day) && mem.pairTriedEntries.has(s.clientOrderId);
  const pairTp = protectAt !== null && exitPairOn(day) && !pairRefusedEarlier && !pairTriedEarlier && mem.pairTriedLoaded && mem.pairTriedDay === day.tradeDate ? pairTakeProfitFor(o, s.takeProfitPrice, protectAt) : null;
  // The Alpaca client's own retries inside this sale are charged to the caller's reservation like any other request (request-scope.ts).
  const r = await d.liquidator.flatten({
    reason,
    tradeDate: day.tradeDate,
    only: [s.symbol],
    // Item 2 of 2026-11-13: a try for an entry with a timed-out stop runs one round, so a whole try fits its reservation (and the budget's
    // 15 in 5 seconds); the next try comes on the backoff.
    maxRounds: extra.fast || timedOutTry || ordinaryRetry ? 1 : 3,
    cancelIds,
    yieldToPriority: true,
    ...(cheap ? { cheap: true } : {}), // CHEAP_RETRY: one read through the sell gate for the whole round
    ownEntryOnly: { maxQty: { [s.symbol]: ownShares } },
    endWhenHiddenHold: !extra.fast,
    onSellSent: sent,
    ...(protectAt !== null ? { protectWithStop: { [s.symbol]: protectAt } } : {}),
    ...(protectAt !== null && pairTp !== null ? { protectWithPair: { [s.symbol]: { takeProfitPrice: pairTp } }, onPairAsk: () => notePairTried(mem, s.clientOrderId) } : {}),
    ...((pairTriedEarlier && !pairRefusedEarlier) || cappedTag ? { freshStopNote: { ...(pairTriedEarlier && !pairRefusedEarlier ? { pairTriedEarlier: true } : {}), ...(cappedTag ? { cappedPartial: true } : {}) } } : {}),
    // Michael's decision 2 of 2026-11-23 (logging only): the fresh stop's times start from these.
    ...(protectAt !== null ? { protectTimes: { [s.symbol]: { stopGoneAt: extra.stopCancelledAt ?? null, learnedAt: extra.learned && Number.isFinite(extra.learned.atMs) ? new Date(extra.learned.atMs).toISOString() : null, learnedBy: extra.learned?.by ?? null } } } : {}),
    ...(mem.brokenPairIds.size > 0 ? { notProtection: [...mem.brokenPairIds.entries()].filter(([, b]) => b.symbol === s.symbol).map(([cid]) => cid) } : {}),
    // Michael's decision 1 of 2026-11-24: the entry's own remaining shares by its own id, looked up at most once in the sale and only when its
    // shares are not free at the sale's step (one request). Not on the fast sale or a timed-out stop's try, whose shapes are fixed.
    ...(!extra.fast && !timedOutTry ? { ownRecount: async () => {
      const raw = await d.broker.findOrderByClientId(s.clientOrderId);
      const x = raw && mem.trail ? mem.trail.view(raw) : raw;
      return x ? Math.max(0, x.filledQty - exitFilledQty(x)) : null;
    } } : {}),
    // Michael's item c of 2026-12-07 ("The quick sale re-checks the held count right before it sells, for every single-position sale that
    // waited its turn"): the entry looked up again by its own id at the sale's selling step, counted as `ownShares` above, once; always for the
    // fast sale, and for every other sale here when it waited its turn (behind a sale of its stock, a whole-account sale, or for Alpaca's room; sells.ts decides, `ownRecheck`).
    ownRecheck: { always: !!extra.fast, entry: s.clientOrderId, read: async () => {
      const raw = await d.broker.findOrderByClientId(s.clientOrderId);
      const x = raw && mem.trail ? mem.trail.view(raw) : raw;
      return x ? ownCountOf(x) : null;
    } },
    ...((extra.alsoCancel?.length ?? 0) > 0 ? { endOnCancelFail: true } : {}),
    // Item 2 of 2026-11-13: such a try waits half a second for Alpaca's cancel (a cancel usually lands in about 0.2 s), so a whole try (at
    // most about 13 requests) fits; after that the stop's status checks take over (timedOutWait).
    ...(raiseSale ? { raiseSale } : {}),
    ...(timedOutTry ? { waitCancelMs: 500 } : {}),
    ...(extra.fast ? { waitForAlpacaCancel: true, waitCancelMs: FAST_LOST_EXIT_WAIT_MS } : {}),
  });
  logMissingExitChecks(d, s, r, extra.alsoCancel ?? [], extra.pairPart !== undefined, extra.fast ? "fast" : kind === "missing" ? null : extra.cappedPartial ? "capped partial" : "remainder");
  const soldQty = r.sold.filter((x) => x.symbol === s.symbol).reduce((n, x) => n + x.qty, 0);
  const now = d.now().getTime();
  // Round 2 (group 2's round 1 note, messaging only): the capped lines name another position of the same stock as the cause only when the
  // sale's own first read showed more shares held than this entry's own (the sell step's `soleHolder` then false).
  const cappedOtherHolder = cappedTag !== null && (r.heldBefore?.[s.symbol] ?? 0) > ownShares + EPS_QTY;
  // Michael's item d of 2026-12-07: the route is spent for this entry once a fresh stop or pair was placed, found unclear or found resting,
  // the stop was refused, or shares were sold; a try that placed nothing (the shares not free yet, a sale that gave way) leaves it open for the
  // next try (the stuck backoff). One row for each try, with what it did (logging only).
  if (extra.cappedPartial) {
    const placed = r.freshStop?.symbol === s.symbol ? r.freshStop : null;
    const unclear = r.freshStopUnclear?.symbol === s.symbol ? r.freshStopUnclear : null;
    const resting = soldQty === 0 ? r.heldByFreshStop?.find((x) => x.symbol === s.symbol) : undefined;
    if (placed || unclear || resting || r.freshStopRefused !== undefined || soldQty > 0) noteCappedPartialDone(mem, s.clientOrderId);
    const outcome = placed ? (placed.pair ? "exit pair placed" : "fresh stop placed") : unclear ? "not confirmed (the 15 second limit decides)" : resting ? "a fresh stop of ours already rests" : r.freshStopRefused !== undefined ? (soldQty > 0 ? "refused, sold at market" : "refused, not sold yet") : soldQty > 0 ? "sold at market" : r.yielded ? "gave way to another sale" : "nothing placed yet";
    d.log?.("capped_partial_protect", { symbol: s.symbol, clientOrderId: s.clientOrderId, outcome, filledQty: o.filledQty, qty: o.qty, ownShares, stopPrice: protectAt, pairAsked: pairTp !== null, ...(placed ? { stopClientOrderId: placed.clientOrderId, orderId: placed.orderId, placedQty: placed.qty, msToAnswer: placed.answerMs, sentAtMs: placed.sentAtMs, ...(placed.pair ? { takeProfitPrice: placed.pair.takeProfitPrice } : {}) } : {}), ...(unclear ? { stopClientOrderId: unclear.clientOrderId, sentAtMs: unclear.sentAtMs } : {}), ...(r.freshStopRefused !== undefined ? { refused: r.freshStopRefused } : {}), ...(soldQty > 0 ? { soldQty } : {}), entryCanceledAt: o.canceledAt ?? null });
  }
  if (r.pairRefused) notePairRefused(mem, s.clientOrderId); // one pair try per position (Michael, 2026-11-21)
  // The exit pair (group 1, round 1): a remembered broken pair whose cancel Alpaca answered is not cancelled again; a broken pair the sale's
  // own read found (and so did not take as protection) is remembered, so the next try cancels its rest and sells (answer 3).
  for (const b of mem.brokenPairIds.values()) if (b.orderId && r.cancelsAccepted?.includes(b.orderId)) b.cancelled = true;
  // Messaging only (Michael's answer 5 of 2026-11-30): this sale is of shares left by an exit pair whose take-profit filled part. Only a pair
  // of this entry, known to have filled part; any other unconfirmed stop keeps its alert.
  const pairRest = kind === "missing" && d.onPairRestSold !== undefined && (mem.pairPartFilled.has(s.clientOrderId) || extra.pairPart !== undefined);
  let newlyBroken = false;
  for (const b of r.brokenPairsSeen ?? []) {
    if (b.symbol !== s.symbol) continue;
    if (!mem.brokenPairIds.has(b.clientOrderId)) newlyBroken = true;
    // Logging: the sale's read saw it broken some time in the sale; its start is the earliest that read can have been.
    notePairBroken(mem, b.clientOrderId, { orderId: b.orderId, symbol: b.symbol, nowMs: r.startedAt ? Date.parse(r.startedAt) : now, entry: s.clientOrderId, partFilled: b.filledQty > 1e-9 });
    d.log?.("exit_pair_broken", { symbol: b.symbol, clientOrderId: s.clientOrderId, pairClientOrderId: b.clientOrderId, status: b.status, filledQty: b.filledQty, by: "sale" });
  }
  // A pair seen broken for the first time by this sale's own read held the shares, so nothing was sold: looked at again in half a second (once
  // per pair, since it is now remembered), when the missing-exit sale cancels its rest and sells.
  if (newlyBroken && soldQty === 0 && !r.freshStop && !r.freshStopUnclear) return { attempted: true, stuck: false, recheckAt: now + 500 };
  // Michael's decision 1 of 2026-11-24 (the SUNB false alert): the sale found every share of the symbol under another bracket's working stop,
  // or the entry's own recount by its id found none of its shares left. Nothing was sent; not stuck, no alert (a stuck record from an earlier
  // try gets its one resolution line).
  if (soldQty === 0 && (r.fullyProtected?.includes(s.symbol) || r.ownNoneLeft?.symbol === s.symbol)) {
    await resolveStuck(d, mem, s.clientOrderId, r.ownNoneLeft ? "its own exit orders sold the shares" : "every share held is under another position's protective stop");
    return { attempted: false, stuck: false };
  }
  // Ruling B, group 2 round 3 (logging only): the outcome of the cancel of a timed-out fresh stop, logged after the sale tried it
  // (`cancelFailed`: a cancel this sale sent was not accepted, by Alpaca's answer or for lack of one).
  // Group 2, round 4: by what the sale really did with each such cancel (sent and answered, sent and not accepted, or never sent, for
  // example when the sale gave way to the loss stop's sale or the market was closed). Only a cancel Alpaca answered is remembered as
  // accepted (`timedOutCancelAccepted`, which spaces later cancels of that stop).
  const timedOutCancel = (extra.alsoCancel?.length ?? 0) > 0;
  const cancelOutcome = new Map<string, "accepted" | "refused" | "not sent">();
  if (timedOutCancel) {
    (extra.alsoCancel ?? []).forEach((orderId, i) => {
      const stopClientOrderId = extra.alsoCancelStops?.[i];
      if (!stopClientOrderId) return;
      const tried = r.cancelsTried?.includes(orderId) === true;
      const accepted = r.cancelsAccepted?.includes(orderId) === true;
      const outcome = accepted ? "accepted" : tried ? "refused" : "not sent";
      cancelOutcome.set(stopClientOrderId, outcome);
      const event = outcome === "accepted" ? "fresh_stop_timeout_cancel" : outcome === "refused" ? "fresh_stop_timeout_cancel_failed" : "fresh_stop_timeout_cancel_not_sent";
      d.log?.(event, { symbol: s.symbol, clientOrderId: s.clientOrderId, stopClientOrderId, by: extra.alsoCancelBy ?? "missing-exit sale", again: mem.timedOutCancelAccepted.has(stopClientOrderId), ...(outcome === "refused" ? { error: (r.errors.find((e) => e.includes("cancel failed")) ?? "").slice(0, 120) } : {}) });
      if (accepted) mem.timedOutCancelAccepted.add(stopClientOrderId);
    });
  }
  // Messaging only: what the last try saw of a timed-out stop the sync's list does not show is set again below (the hidden route); a stop
  // the list shows is read from the list by the 5 minute alert itself.
  // Group 2, round 5: only a try that read the account clears it (not one that gave way to the loss stop's sale, found the market closed,
  // or could not read positions).
  const stuckBefore = mem.stuck.get(s.clientOrderId);
  // Group 2, round 6: and only when that try's last look read both the open orders and the positions (`lastLookOk`); a look that failed
  // never saw the stop, so it cannot say the stop is gone.
  if (stuckBefore && !r.yielded && r.lastLookOk === true) delete stuckBefore.restingStop;
  // A4: the remainder now has a fresh stop. Nothing is sold; the entry stays open until the stop fills or the close-out sells it.
  if (r.freshStop && r.freshStop.symbol === s.symbol) {
    const f = r.freshStop;
    mem.pairPartFilled.delete(s.clientOrderId); // messaging only: newly protected, so a later lost stop is not that pair's rest (group 1, round 2)
    mem.freshStops.set(s.clientOrderId, { symbol: s.symbol, entryClientOrderId: s.clientOrderId, stopClientOrderId: f.clientOrderId, orderId: f.orderId, qty: f.qty, stopPrice: f.stopPrice, placedAt: f.sentAtMs, status: "accepted", lookedAt: now, ...(f.pair ? { takeProfitPrice: f.pair.takeProfitPrice } : {}) });
    { const stRec = mem.stuck.get(s.clientOrderId); if (stRec) stRec.freshStopRecorded = true; }
    mem.trail?.protectedAgain(s.clientOrderId, f.sentAtMs + f.answerMs); // the record of time without a stop only
    const cancelled = extra.stopCancelledAt ? Date.parse(extra.stopCancelledAt) : NaN;
    // Ruling B: its time to confirm is Alpaca's answer to the order itself (`msToConfirm`). The exit pair: `pair` and its take-profit price;
    // a plain stop placed after a refused pair says so, with the time the extra step took (`afterPairRefusedMs`).
    d.log?.("fresh_stop", { symbol: s.symbol, clientOrderId: s.clientOrderId, stopClientOrderId: f.clientOrderId, qty: f.qty, stopPrice: f.stopPrice, msFromStopCancel: Number.isFinite(cancelled) ? now - cancelled : null, msToConfirm: f.answerMs, confirmedBy: "answer", ...(f.pair ? { pair: true, takeProfitPrice: f.pair.takeProfitPrice } : {}), ...(r.pairRefused ? { afterPairRefused: true, afterPairRefusedReason: r.pairRefused, afterPairRefusedMs: f.afterPairRefusedMs ?? null } : {}), ...(pairRefusedEarlier ? { pairRefusedEarlier: true } : pairTriedEarlier ? { pairTriedEarlier: true } : {}), ...(cappedTag ? { cappedPartial: true } : {}), times: f.times ?? null });
    try {
      d.onFreshStop?.({ symbol: s.symbol, shares: f.qty, cappedPartial: Boolean(cappedTag) }); // the summary's count only (item 2 of 2026-12-11)
    } catch {
      /* a count must never break the sync */
    }
    // Michael's item d of 2026-12-07 (messaging only): the plain line that the partial position is kept with its fresh stop (or pair), in
    // place of the fast sale's lines. Not waited for: a slow Discord never delays the order sync.
    if (cappedTag) {
      try {
        void Promise.resolve(d.say("alerts", cappedKeptLine(s.symbol, o.filledQty, o.qty, f.qty, f.stopPrice, f.pair?.takeProfitPrice ?? null))).catch(() => undefined);
      } catch {
        /* (a say that throws at once) */
      }
    }
    await resolveStuck(d, mem, s.clientOrderId, "it has a fresh protective stop");
    return { attempted: true, stuck: false };
  }
  if (r.freshStopUnclear && r.freshStopUnclear.symbol === s.symbol) {
    const f = r.freshStopUnclear;
    // Ruling B: timed from its sending; looked up at the next look of the entry, 2 seconds on, then every 5 seconds while still unclear. The entry
    // itself is looked up at each of those syncs too (group 1, round 1 of the night release): one older than the sync's 10 minute list
    // would otherwise be skipped by the walk and its limit would come late.
    if (FRESH_STOP_LIMIT.on) mem.mustLook.add(s.clientOrderId);
    mem.pairPartFilled.delete(s.clientOrderId); // messaging only: newly protected, so a later lost stop is not that pair's rest (group 1, round 2)
    mem.freshStops.set(s.clientOrderId, { symbol: s.symbol, entryClientOrderId: s.clientOrderId, stopClientOrderId: f.clientOrderId, orderId: null, qty: f.qty, stopPrice: f.stopPrice, placedAt: f.sentAtMs, status: "unclear", lookedAt: 0, ...(f.pair ? { takeProfitPrice: f.pair.takeProfitPrice } : {}) });
    { const stRec = mem.stuck.get(s.clientOrderId); if (stRec) stRec.freshStopRecorded = true; }
    return { attempted: true, stuck: false, recheckAt: now + 2_000 };
  }
  // Group 2 round 4 and the group 1 note with it (Michael's decision 1 of 2026-11-13): at the sale's last look, the entry's timed-out
  // stop was still open and holding the shares, either named by this sale to cancel (the sync's list showed it) or pending cancel (the
  // sync's list may not show it). Nothing was sold. Its cancel has not cleared: the stuck backoff (P1 tries of the shared budget), never
  // the next sync (before, a stop pending cancel that the sync's list did not show was retried at every sync). The 5 minute alert says the
  // stop rests at Alpaca. A live update that the stop ended still runs the sale at once.
  const stillOpen = soldQty === 0 ? r.freshStopStillOpen?.find((x) => x.symbol === s.symbol && mem.timedOutStops.get(x.clientOrderId) === s.clientOrderId) : undefined;
  if (stillOpen) {
    if (stopEndedDuringTry()) return dueNow(now);
    await reportTimedOutOnce(d, mem, s, now);
    const outcome = cancelOutcome.get(stillOpen.clientOrderId);
    const cancel = stillOpen.status === "pending_cancel" ? "pending" : outcome === "accepted" || (outcome === undefined && mem.timedOutCancelAccepted.has(stillOpen.clientOrderId)) ? "accepted" : outcome === "refused" ? "refused" : "not sent";
    const st = backoffStuck(mem, s.symbol, s.clientOrderId, now, "the cancel of the unconfirmed fresh stop has not cleared at Alpaca");
    st.restingStop = { stopClientOrderId: stillOpen.clientOrderId, cancel };
    d.log?.("fresh_stop_timeout_still_open", { symbol: s.symbol, clientOrderId: s.clientOrderId, stopClientOrderId: stillOpen.clientOrderId, status: stillOpen.status, retryInMs: st.nextAt - now });
    return { attempted: true, stuck: true, recheckAt: st.nextAt };
  }
  const heldBy = r.heldByFreshStop?.find((x) => x.symbol === s.symbol);
  if (heldBy && soldQty === 0 && mem.timedOutStops.has(heldBy.clientOrderId)) {
    await reportTimedOutOnce(d, mem, s, now);
    // Ruling B of 2026-11-12: a fresh stop that was not confirmed in time is never taken as protection again: cancelled now.
    // Group 1, round 3 of the night release (Michael's decision 1 of 2026-11-13, and his rule that every retry loop has a limit and a
    // backoff): only the FIRST accepted cancel of a stop gets a look in a second, a P1 try of the shared request budget (Alpaca's cancel then
    // shows, and the sale waits for it if still pending). If the stop still holds the shares after a cancel Alpaca accepted, or Alpaca refused the cancel, the entry goes on
    // the stuck backoff (5, 10, 20, then every 30 seconds), each retry a P1 try of the shared request budget (75 requests a minute since 2026-11-17, 60 before; 15 in 5
    // seconds). A live update that the stop ended still runs the sale at once (worker.ts, onFreshStopUpdate).
    if (stopEndedDuringTry()) return dueNow(now);
    const acceptedBefore = mem.timedOutCancelAccepted.has(heldBy.clientOrderId);
    d.log?.("fresh_stop_timeout_still_open", { symbol: s.symbol, clientOrderId: s.clientOrderId, stopClientOrderId: heldBy.clientOrderId, status: heldBy.status, by: "sale" });
    try {
      await d.broker.cancelOrder(heldBy.orderId);
      d.log?.("fresh_stop_timeout_cancel", { symbol: s.symbol, clientOrderId: s.clientOrderId, stopClientOrderId: heldBy.clientOrderId, by: "sale", again: acceptedBefore });
      mem.timedOutCancelAccepted.add(heldBy.clientOrderId);
      if (stopEndedDuringTry()) return dueNow(d.now().getTime());
      const stNow = mem.stuck.get(s.clientOrderId);
      if (!acceptedBefore) {
        // The look a second later is a retry like the others: due then, with its reservation in the shared budget when it runs (retryDue), so
        // several such stops at once take turns instead of bursting.
        if (stNow) {
          stNow.restingStop = { stopClientOrderId: heldBy.clientOrderId, cancel: "accepted" };
          stNow.lastTriedAt = now;
          stNow.nextAt = now + 1_000;
        }
        return { attempted: true, stuck: false, recheckAt: now + 1_000 };
      }
      const st = backoffStuck(mem, s.symbol, s.clientOrderId, now, "Alpaca accepted the cancel of the unconfirmed fresh stop but still shows it working");
      st.restingStop = { stopClientOrderId: heldBy.clientOrderId, cancel: "accepted" };
      return { attempted: true, stuck: true, recheckAt: st.nextAt };
    } catch (err) {
      d.log?.("fresh_stop_timeout_cancel_failed", { symbol: s.symbol, clientOrderId: s.clientOrderId, stopClientOrderId: heldBy.clientOrderId, by: "sale", again: acceptedBefore, error: (err as Error).message.slice(0, 120) });
      if (stopEndedDuringTry()) return dueNow(d.now().getTime());
      // Group 1, round 2 of the night release: refused or unanswered: tried again on the stuck backoff (5, 10, 20, then every 30 seconds)
      // within the shared request budget, never every second.
      const st = backoffStuck(mem, s.symbol, s.clientOrderId, now, "Alpaca did not accept the cancel of the unconfirmed fresh stop");
      st.restingStop = { stopClientOrderId: heldBy.clientOrderId, cancel: "refused" };
      return { attempted: true, stuck: true, recheckAt: st.nextAt };
    }
  }
  if (heldBy && soldQty === 0) {
    // A4 (group 1 review, round 1): a resting fresh stop of ours protects the shares: remember it, say nothing, not stuck. The exit pair
    // (group 1, round 1 of 2026-11-21): a pair keeps its identity (its take-profit price, its stop from its leg), so a later partial fill is
    // still recognised (answer 3); a broken pair never reaches here (the sale does not take it as protection).
    mem.pairPartFilled.delete(s.clientOrderId); // messaging only: newly protected, so a later lost stop is not that pair's rest (group 1, round 2)
    if (heldBy.takeProfitPrice != null) notePairTried(mem, s.clientOrderId);
    mem.freshStops.set(s.clientOrderId, { symbol: s.symbol, entryClientOrderId: s.clientOrderId, stopClientOrderId: heldBy.clientOrderId, orderId: heldBy.orderId, qty: heldBy.qty, stopPrice: heldBy.stopPrice ?? 0, placedAt: now, status: heldBy.status, lookedAt: now, ...(heldBy.takeProfitPrice != null ? { takeProfitPrice: heldBy.takeProfitPrice } : {}) });
    { const stRec = mem.stuck.get(s.clientOrderId); if (stRec) stRec.freshStopRecorded = true; }
    d.log?.("fresh_stop_recovered", { symbol: s.symbol, clientOrderId: s.clientOrderId, stopClientOrderId: heldBy.clientOrderId, by: "sale" });
    await resolveStuck(d, mem, s.clientOrderId, "it has a fresh protective stop");
    return { attempted: false, stuck: false };
  }
  if (soldQty === 0 && r.coveredByOwnSale?.includes(s.symbol)) {
    // A5 (group 1 review, rounds 1 and 2): another sale of ours (the fast sale, or the order sync's own) already covers the entry's
    // shares: nothing to do here, and not stuck. That sale says what happened.
    d.log?.(extra.fast ? "lost_exit_fast_skipped" : "cleanup_covered_by_own_sale", { symbol: s.symbol, clientOrderId: s.clientOrderId, kind, reason: "a sale of ours already covers it" });
    return { attempted: false, stuck: false };
  }
  if (extra.fast && soldQty === 0 && r.exitsKept?.includes(s.symbol)) {
    d.log?.("lost_exit_fast_skipped", { symbol: s.symbol, clientOrderId: s.clientOrderId, reason: "Alpaca kept the exits" });
    return { attempted: false, stuck: false };
  }
  if (extra.fast && firstSaleAt !== null) d.log?.("lost_exit_fast", { symbol: s.symbol, clientOrderId: s.clientOrderId, msFromFill: firstSaleAt - extra.fast.fillAtMs });
  if (r.yielded && soldQty === 0) {
    d.log?.(kind === "missing" ? "unprotected_position_yielded" : "bare_remainder_yielded", { symbol: s.symbol, to: r.stoodAside === "whole account" ? "a sale of the whole account (stood aside at its turn)" : r.stoodAside === "close-out" ? "the close-out (stood aside at its turn)" : "the daily loss stop's sale" });
    return { attempted: true, stuck: false };
  }
  const before = r.heldBefore?.[s.symbol];
  const after = r.heldAfter?.[s.symbol] ?? 0;
  // Fix A (Michael's approval of 2026-11-10): every one of the entry's shares has left the holding (its take-profit filled the rest while
  // its cancel landed, and our sale, if any, filled): sold, not stuck.
  const gone = r.ownGone?.includes(s.symbol) === true;
  if (soldQty === 0 && gone) {
    d.log?.("remainder_recount", { symbol: s.symbol, clientOrderId: s.clientOrderId, kind, counted: ownShares, recounted: 0, sold: 0 });
    // Wording (Michael's answer 3 of 2026-12-21, night, entry 225): only the holding was seen to go, not who sold it
    // (its exits, an earlier sale of ours, or a sale by hand).
    await resolveStuck(d, mem, s.clientOrderId, "no longer held");
    return { attempted: true, stuck: false };
  }
  // Michael's item c of 2026-12-07: the count the sale was sized from after its re-check (the same as `ownShares` unless the re-read changed it).
  const counted = r.recheck?.symbol === s.symbol ? r.recheck.used : ownShares;
  // Fix A: what was still the entry's to sell when its sale was sent (its exits may have taken some while their cancel landed).
  let target = r.ownTarget?.[s.symbol] ?? counted;
  let soldWhole = (x: number) => (before === undefined ? r.flat || !r.remaining.includes(s.symbol) : gone || after <= before - x + EPS_QTY);
  // (Messaging only: with a re-read count, the holding must fall by that count, or by all of the first look's holding when shares came after it.)
  let soldMeasure = Math.abs(counted - ownShares) > EPS_QTY ? Math.min(counted, before ?? counted) : ownShares;
  if (soldQty > 0 && soldQty < target - EPS_QTY) {
    // Fix A, the narrow case: the take-profit filled more before the sale's first look at the holding, so the recount could not see it.
    // One more look at the entry (one request, only here) says what was still its own.
    try {
      const againRaw = await d.broker.findOrderByClientId(s.clientOrderId);
      const again = againRaw && mem.trail ? mem.trail.view(againRaw) : againRaw;
      const ownNow = again ? again.filledQty - exitFilledQty(again) : null;
      if (ownNow !== null && soldQty >= ownNow - EPS_QTY) {
        target = ownNow;
        soldMeasure = soldQty; // the holding at the sale's first look already lacked what the take-profit took
        soldWhole = (x: number) => (before === undefined ? r.flat || !r.remaining.includes(s.symbol) : after <= before - x + EPS_QTY);
      }
    } catch (err) {
      d.log?.("cleanup_lookup_failed", { symbol: s.symbol, clientOrderId: s.clientOrderId, kind, error: (err as Error).message.slice(0, 120) });
    }
  }
  if (soldQty > 0 && soldQty >= target - EPS_QTY) {
    if (target < ownShares - EPS_QTY) d.log?.("remainder_recount", { symbol: s.symbol, clientOrderId: s.clientOrderId, kind, counted: ownShares, recounted: target, sold: soldQty });
    // Its own shares are gone if the symbol's holding fell by at least that much (a newer position may still be held).
    const filled = soldWhole(soldMeasure);
    if (filled) {
      if (!(await resolveStuck(d, mem, s.clientOrderId, "sold"))) {
        if (pairRest) {
          d.onPairRestSold?.(s.symbol, soldQty);
          d.log?.("exit_pair_rest_sold", { symbol: s.symbol, clientOrderId: s.clientOrderId, qty: soldQty, by: "sale" });
        }
        else if (cappedTag) await d.say("alerts", cappedSoldLine(s.symbol, soldQty, r.freshStopRefused !== undefined, cappedOtherHolder)); // item d of 2026-12-07, messaging only
        else if (kind === "missing") await d.say("alerts", `**${s.symbol}: I could not confirm a live protective stop, so I sold it.**`);
        // Messaging only (speed release, decision 6): the worker gathers these into one alert a minute; without it, posted at once.
        else if (d.onRemainderSold) d.onRemainderSold(s.symbol, soldQty, hiddenStop !== null);
        else await d.say("alerts", `**${s.symbol}: ${hiddenStop !== null ? "its take-profit partly filled and I could not confirm its raised stop, so I cancelled what was left of its exits" : "Alpaca cancelled its stop when the take-profit partly filled"}, so I sold the remaining ${soldQty} shares.**`);
      }
      return { attempted: true, stuck: false };
    }
    // The sell went out and Alpaca has not filled it yet (paper has held sells 16 seconds before submitting them): not a failure.
    const stuckNow = mem.stuck.get(s.clientOrderId);
    if (stuckNow?.alerted) stuckNow.saleSentAt = now; // messaging only: its resolution line says "sold" if the shares then go
    if (!stuckNow?.alerted) {
      const what = cappedTag ? cappedNotFilledLine(s.symbol, soldQty, r.freshStopRefused !== undefined, cappedOtherHolder) : kind === "missing" ? `**${s.symbol}: I could not confirm a live protective stop.** I sent a sell for its ${plural(soldQty, "share")}` : `**${s.symbol}: ${hiddenStop !== null ? "its take-profit partly filled and I could not confirm its raised stop." : "Alpaca cancelled its stop when the take-profit partly filled."}** I sent a sell for the remaining ${plural(soldQty, "share")}`;
      if (!pairRest) await d.say("alerts", `${what}; Alpaca has not filled it yet. I will say when it has.`);
      // Fix C: its closing line comes from the order sync when the sale is seen filled.
      mem.awaitingFill.set(awaitingKey(mem, s.clientOrderId, saleIds), { entryClientOrderId: s.clientOrderId, symbol: s.symbol, qty: soldQty, kind: cappedTag ? "missing" : kind, saleIds: [...saleIds], since: now, ...(pairRest ? { pairRest: true as const } : {}), ...(hiddenStop !== null ? { hidden: true as const } : {}) });
    }
    return { attempted: true, stuck: false };
  }
  if ((r.flat || gone) && soldQty === 0) {
    d.log?.(kind === "missing" ? "unprotected_position_already_gone" : "bare_remainder_already_gone", { symbol: s.symbol });
    await resolveStuck(d, mem, s.clientOrderId, "no longer held");
    return { attempted: true, stuck: false };
  }
  // Stuck: its shares are still held and not all of them could be sold.
  const st = mem.stuck.get(s.clientOrderId) ?? { symbol: s.symbol, since: now, nextAt: 0, delayMs: 0, alerted: false, escalated: false, lastTriedAt: now, why: "" };
  st.lastTriedAt = now;
  const hidden = r.hiddenHold?.includes(s.symbol) === true;
  // Ruling B: a sale that had to cancel a timed-out fresh stop and is still stuck goes on the same backoff and budget class (P1) as a hidden hold,
  // whether Alpaca refused that cancel (group 1, round 2 of the night release) or accepted it and the stop still holds the shares (group 1,
  // round 3, Michael's decision 1 of 2026-11-13: before, the second case was tried again at every sync, about 165 requests a minute for
  // one stop whose cancel stayed pending). A live update that the stop ended still runs the sale at once.
  // Group 1, round 4: and whenever this entry has a timed-out stop at all (whatever state Alpaca shows it in), so no try of ruling B's
  // ever falls back to the retry at every sync.
  const hasTimedOutStop = [...mem.timedOutStops.values()].includes(s.clientOrderId);
  const endedNow = hasTimedOutStop && stopEndedDuringTry();
  if (endedNow) {
    // Group 1, round 5: the live update said the timed-out stop ended during this try: due again at once (when a whole try fits), not on
    // the backoff.
    st.nextAt = 0;
    delete st.restingStop;
  } else if (timedOutCancel || hasTimedOutStop) {
    st.delayMs = st.delayMs > 0 ? Math.min(st.delayMs * 2, backoffCap(mem, s.clientOrderId)) : STUCK_RETRY_FIRST_MS;
    st.nextAt = now + st.delayMs;
  } else {
    // Michael's ruling 1 of 2026-11-14 (night): an ordinary stuck sale (a hidden hold, or shares held by visible open orders) is tried again
    // 2 s later, or as soon as the shared request budget has room after that (`retryDue` makes the wait a room wake), not on a fixed longer
    // backoff. It replaces the November 9 backoff (5, 10, 20, then 30 s) and item 3's (10, 20, then 30 s) for these.
    st.delayMs = 0;
    st.visibleDelayMs = 0;
    st.nextAt = now + STUCK_RETRY_MIN_GAP_MS;
  }
  mem.stuck.set(s.clientOrderId, st);
  // Messaging only (group 2, round 4): the sale ended at once because Alpaca did not accept the cancel of the timed-out stop, which the
  // sync's list showed open at the start of this try.
  const refusedStop = [...cancelOutcome].find(([, v]) => v === "refused")?.[0];
  if (refusedStop && !endedNow) st.restingStop = { stopClientOrderId: refusedStop, cancel: "refused" };
  const left = Math.max(0, target - soldQty) || counted - soldQty;
  const lastError = [...r.errors].reverse()[0];
  // (Group 2, round 10, S3, messaging only: with a raised stop the copy does not show, that stop may be the order holding them.)
  const why = hidden ? (hiddenStop !== null ? "Alpaca reports the shares as not free to sell, and no order in Alpaca's list explains it; its raised stop may be holding them" : "Alpaca reports the shares as not free to sell, and no open order explains it") : lastError ? lastError.slice(0, 120) : "still held";
  st.why = why;
  // Messaging only: a remainder the stack is trying to give a fresh stop (A4) is waiting to be protected, not only to be sold.
  const protecting = kind === "bare" && protectAt !== null;
  st.protecting = protecting;
  // (A raised stop the copy does not show: only what is known. Its take-profit is not open, or filled part; the stop itself may be working, cancelled or
  // selling.)
  // (Group 2's round 3 note 2 of 2026-12-03, messaging only: the held exits of a cancelled entry were not gone, they were left held, which
  // never protects the shares; the words follow the entry's copy this sale decided on, and stay true when the sale has since cancelled them.)
  const how = cappedTag ? CAPPED_STUCK_HOW : hiddenStop !== null ? (kind === "missing" ? "its take-profit is no longer open and its raised stop is not shown, so I cannot tell whether that stop is working or selling" : "its take-profit filled part and its raised stop is not shown") : kind === "missing" ? (heldExitsOfCancelledEntry(o) ? `Alpaca ${o.status === "expired" ? "ended" : "cancelled"} its entry after a partial fill, leaving its exits held, which never protect its shares` : "its exits are gone") : "Alpaca cancelled the stop when the take-profit partly filled";
  // The shares still held, as this sale last saw them, when fewer (a raised stop the copy does not show may have sold some).
  const held = r.heldAfter?.[s.symbol];
  const told = held !== undefined && held < left - EPS_QTY ? Math.max(0, held) : left;
  if (!st.alerted) {
    st.alerted = true;
    // Group 2 review, round 1: since when. The latest cancel or expiry among the entry's own exits (as Alpaca reports it), else now.
    const endedAt = flattenLegs(o).filter((l) => l.side === "sell" && !OPEN_STATUSES.has(l.status)).map((l) => Date.parse(l.canceledAt ?? l.updatedAt ?? "")).filter((t) => Number.isFinite(t) && t <= now);
    const lostAt = new Date(endedAt.length > 0 ? Math.max(...endedAt) : now);
    const it = told === 1 ? "it" : "them";
    const tail = protecting ? `I keep trying and will post again when ${told === 1 ? "it has" : "they have"} a stop, ${told === 1 ? "is" : "are"} sold, or ${told === 1 ? "is" : "are"} gone.` : `I keep trying and will post again when ${told === 1 ? "it is" : "they are"} sold or gone.`;
    // Michael's decision 2 of 2026-11-13 (10:15 AM), messaging only: what the stack knows, true whether or not a stop rests at Alpaca.
    await d.say("alerts", `**Michael: I can't confirm a protective stop for ${s.symbol}'s ${plural(told, "share")} (since ${centralClock(lostAt)}), and I could not ${protecting ? "protect or sell" : "sell"} ${it} yet** (${how}; ${why}). I am checking, and I will ${protecting ? "protect or sell" : "sell"} ${it} if still unconfirmed. ${tail}`, { mentionOwner: true });
    // Group 2, round 6 (messaging only): not after a try whose last look failed (it has no view of the stop); the next sync's own
    // escalation, which has the order list, decides then.
  } else if (r.lastLookOk === true) await escalateIfDue(d, mem, s.clientOrderId, r.heldAfter?.[s.symbol]); // messaging only: the holding this sale last saw, read only
  return { attempted: true, stuck: true, ...(st.nextAt > 0 ? { recheckAt: st.nextAt } : endedNow ? { recheckAt: now } : {}) };
}

// What the loss stop remembers in this process (the worker keeps one). It lets the loss stop keep selling when the stop flag
// cannot be read: without it, a database that keeps failing would make every pass fire the stop again from scratch.
export class LossStopMemory {
  firedDate: string | null = null;
  lastSaveAlert = 0;
  // The retry of a failed loss stop sale (Michael's ruling, 2026-11-03): the pause after a rate-limit answer. Since the redesign of
  // 2026-11-14 (part 1) its requests come from the shared request budget (the worker's; `budget` here only when the deps bring none).
  budget?: RequestBudget;
  backoffMs = 0;
  backoffUntil = 0;
  turn = 0; // where the next retry starts in the list of unsold symbols, so with a tight budget every symbol gets its turn
  lastRetryAlert = 0;
  awaitingFlat = false; // the first sale ended with shares still held: say so once the account is flat
}

// THE LOSS STOP'S RE-SELLS AND THE SHARED REQUEST BUDGET (the redesign of 2026-11-14, part 1, Michael's approval with his change A): each
// retry check is class P1 of the shared budget (request-budget.ts: 75 a minute (60 before 2026-11-17) and 15 in any 5 seconds for every retry and check together),
// reserving LOSS_STOP_RETRY_PER_CHECK before it starts, and starts only while Alpaca's remaining requests stay at or above 20 after it; since
// decision 2 of 2026-11-17 it may use the whole shared 75 (Michael's answer of about 9:30 AM: "Free to 75"), so it shares the urgent 15. The
// equity check every 5 seconds is routine work (counted, not limited). The first sale when the stop fires is a first try: never held back
// (it is the stop's whole job), ONE round of the liquidator (cancel the exits, wait, sell each symbol), a bounded burst, counted.
// At most this many requests in one retry check, so the minute's budget is spread over the checks instead of spent in one burst.
export const LOSS_STOP_RETRY_PER_CHECK = 15;
// From one minute before the regular close-out the retry is quiet: the close-out (5 minutes before the close by default; the setting,
// Michael's night build request of 2026-11-16, item 4) sells everything still held, and the minute before it is left to it, so the
// close-out never starts on a request bucket the retry has just used. 6 minutes before the close at the default.
export const RETRY_QUIET_BEFORE_CLOSEOUT_MS = 60_000;
export function retryQuietBeforeCloseMs(closeoutMinutesBeforeClose = DEFAULT_CLOSEOUT_MINUTES_BEFORE_CLOSE): number {
  return closeoutMinutesBeforeClose * 60_000 + RETRY_QUIET_BEFORE_CLOSEOUT_MS;
}
const RETRY_BACKOFF_FIRST_MS = 10_000;
const RETRY_BACKOFF_MAX_MS = 60_000;
const LOSS_REFUSED_BACKOFF_FIRST_MS = 5_000;
const LOSS_REFUSED_BACKOFF_MAX_MS = 30_000;
// The waits above in words, for the loss stop's messages (Michael's answer 3 of 2026-12-21, night, entry 225): each wait ends at the next check, up to 5 s on.
const LOSS_RETRY_WORDS = "about 5 seconds apart at first, longer while Alpaca keeps refusing, at most about a minute";
const is429 = (err: unknown) => err instanceof AlpacaError && err.status === 429;

export interface LossStopOptions {
  // First check after a start: also look at today's equity history at Alpaca, so a loss stop that fired (or should have) before
  // a restart is found again even if equity has since recovered and the stop flag never reached the database (round 5).
  rederive?: boolean;
}

// The lowest equity Alpaca shows for today's session after a moment (the open, or the last saved change to the stop flag,
// whichever is later, so Michael's own `resume` is respected). Null when there is no point after that moment.
export async function worstEquitySince(d: Pick<RiskDeps, "broker">, sinceMs: number): Promise<number | null> {
  const points = (await d.broker.getEquityHistoryToday()).filter((p) => p.atMs > sinceMs);
  return points.length ? Math.min(...points.map((p) => p.equity)) : null;
}

// When equity has fallen by the approved daily loss limit, stop the day: set the stop flag, sell everything.
// Runs again and again without harm (once the flag is set it does nothing new).
//
// Review round 5: the sale waits on nothing but the broker. The stop-flag write, the run-log event and every Discord post are
// started and left to finish on their own (each with its own error handling), so a database or Discord that hangs cannot hold
// the sale back, and cannot leave this task stuck so that it never runs again. The order gate still refuses entries from the
// moment the stop is decided: the caching store (caching-store.ts) believes a stop as soon as `setControl` is called, before
// its first wait, and keeps believing it until a later write succeeds. If the stop flag cannot be READ, equity is checked
// anyway and the stop fires if the line is crossed (the direction of selling).
// The resume fix (Michael's yes of 2026-12-24, entry 241): once it has fired, a flag that cannot be read means "still in force" (the sale is tried
// again) unless this process's last copy of the flag shows that Michael's `resume` ended it. Then only the equity check above decides, as
// it does after a `resume` with the database up: it fires again if the loss is at the limit. A `resume` that was not saved is not in the copy.
export async function enforceDailyLoss(d: RiskDeps, day: DayRecord, opts: LossStopOptions = {}): Promise<boolean> {
  // Not before arming: until then the starting equity may be an earlier day's number.
  // (A day that is re-arming after a lowered cap counts as armed: its start equity was read at the first arming, and the loss stop
  // must not go dark while a re-arm is failing.)
  if (day.status !== "approved" || !(day.phases.armed || day.phases.rearm) || day.dayStartEquity === null) return false;
  const mem = d.lossMemory;
  let flag: StopFlag | null = null;
  let flagUnreadable = false;
  try {
    flag = await d.store.getControl<StopFlag>(CONTROL_STOP);
  } catch (err) {
    flagUnreadable = true;
    d.log?.("loss_stop_flag_unreadable", { error: (err as Error).message.slice(0, 120) });
  }
  // Read after the failed read, so it is the newest copy (undefined: none, then this process's memory that it fired decides, as before).
  const copy = flagUnreadable ? d.store.lastSeenControl?.<StopFlag>(CONTROL_STOP) : undefined;
  const firedHere = mem?.firedDate === day.tradeDate && (copy === undefined || isLossStop(copy));
  if (flag?.on || (flagUnreadable && firedHere)) {
    // The loss stop already fired. If its sale did not finish, try again on every pass. An owner's plain `stop` is
    // left alone: it keeps positions.
    if ((flag?.on && flag.reason.startsWith("daily loss stop")) || (flagUnreadable && firedHere)) await retryLossStopSale(d, day);
    return false;
  }
  const account = await d.broker.getAccount();
  try {
    d.onAccountRead?.(account);
  } catch {
    /* shadow logging must never break the loss stop */
  }
  const start = day.dayStartEquity;
  const limit = day.limits.dailyLossStopUsd;
  let loss = start - account.equity;
  let earlier: number | null = null;
  if (loss < limit && opts.rederive && day.openAt) {
    const saved = flag ?? (copy?.on === false ? copy : null); // a `resume` counts from the copy too, so a dip before it never fires the stop
    const savedAt = saved?.at ? Date.parse(saved.at) : NaN;
    const since = Math.max(day.openAt.getTime(), Number.isFinite(savedAt) ? savedAt : 0);
    const worst = await worstEquitySince(d, since);
    if (worst !== null && start - worst >= limit) {
      earlier = worst;
      loss = start - worst;
    }
  }
  if (loss < limit) return false;
  if (mem) mem.firedDate = day.tradeDate;
  const why = earlier !== null ? `daily loss stop reached earlier today (equity fell to ${earlier.toFixed(2)}, found after a restart)` : `daily loss stop reached (${loss.toFixed(2)} dollars)`;
  const flagNow: StopFlag = { on: true, at: d.now().toISOString(), reason: why };
  // Not waited on (see above). The caching store already believes the stop when this call returns.
  void d.store.setControl(CONTROL_STOP, flagNow).catch((err) => {
    const t = d.now().getTime();
    if (mem && t - mem.lastSaveAlert < 5 * 60_000) return;
    if (mem) mem.lastSaveAlert = t;
    void d.say("alerts", `**Michael: the daily loss stop was reached but the stop flag could not be saved** (${(err as Error).message.slice(0, 80)}). I sold anyway, I keep the stop in force in memory, and I keep trying to save it.`, { mentionOwner: true }).catch(() => undefined);
  });
  void d.store.addEvent("warn", "daily_loss_stop", { loss, earlier }).catch(() => undefined);
  // One round (round 8): with sells refused, the liquidator's later rounds would send every refused sell again, with fresh reads
  // each time (about 500 requests for 40 positions, more than Alpaca allows in a minute). What is still unsold after this round
  // is retried by retryLossStopSale on the next checks, every 5 seconds, inside the budget.
  const r = await withReservation(budgetOf(d, mem ?? fallbackMemory).first("loss stop first sale"), () => d.liquidator.flatten({ reason: "daily loss stop", tradeDate: day.tradeDate, maxRounds: 1, priority: true }), "first");
  // Sells that went out but have not filled yet are not failures; only symbols with no sell sent are.
  const all = r.remaining.filter((sym) => !r.sold.some((x) => x.symbol === sym));
  // The short-position check, fix 2 (Michael, 2026-12-17): a short (a negative count, from the sale's own latest read) cannot be sold; it is
  // named as one the stack cannot close. With no short every text below is as before.
  const shorts = (r.shorts ?? []).filter((x) => all.includes(x.symbol));
  const unsold = all.filter((sym) => !shorts.some((x) => x.symbol === sym));
  if (mem && !r.flat) mem.awaitingFlat = true;
  const outcome = r.flat ? (r.sold.length > 0 ? "sold everything" : "nothing was held, so nothing needed selling") : shorts.length > 0 && unsold.length === 0 ? (r.sold.length > 0 ? "sent a sell for every long position (I will say when the account is flat)" : "had nothing it could sell") : unsold.length === 0 ? "sent a sell for every position (I will say when the account is flat)" : `sent sells, but could not sell ${unsold.join(", ")} yet (I retry only those, ${LOSS_RETRY_WORDS})`;
  void d.say("commands", `**Daily loss stop reached** (down ${loss.toFixed(2)} of the ${limit} dollar limit${earlier !== null ? ", seen in today's equity history after a restart" : ""}). Stopped for the day and ${outcome}.${shorts.length > 0 ? ` ${shortSentence(shorts)}` : ""}`).catch(() => undefined);
  if (unsold.length > 0) void d.say("alerts", `**Michael: daily loss stop reached but I could not sell ${unsold.join(", ")} yet.** Check Alpaca now. I retry ${LOSS_RETRY_WORDS}.`, { mentionOwner: true }).catch(() => undefined);
  if (shorts.length > 0) void d.say("alerts", `**Michael: daily loss stop reached, and I cannot close ${shorts.map((x) => x.symbol).join(", ")}.** ${shortSentence(shorts)}`, { mentionOwner: true }).catch(() => undefined);
  return true;
}

// Sells what the loss stop failed to sell (Michael's ruling, 2026-11-03): on every loss stop check (every 5 seconds), only the
// symbols still held, each with one sell through the sell gate, never another whole-account liquidation. Inside the loss stop's
// request budget and never below the governor's safety reserve, so it cannot crowd out the close-out, a flatten, a stop or a
// protective sell; it stands aside completely while any liquidation (close-out, flatten, carried position, the first sale) runs.
// It pauses after a rate-limit answer from Alpaca (10 seconds, doubling to 60) and, since item 3 of 2026-11-13, after a check in which
// every sale was refused (5 seconds, doubling to 30). Shares still held by an exit resting at Alpaca (an entry that filled late) have that exit cancelled first; the
// sale follows on the next check. A sell of ours that is still working is left alone.
async function retryLossStopSale(d: RiskDeps, day: DayRecord): Promise<void> {
  const mem = d.lossMemory ?? fallbackMemory;
  const nowMs = d.now().getTime();
  if (d.liquidator.isLiquidating()) return;
  if (nowMs < mem.backoffUntil) return;
  if (day.closeAt && nowMs >= day.closeAt.getTime() - retryQuietBeforeCloseMs(d.closeoutMinutesBeforeClose)) return;
  // The redesign of 2026-11-14, part 1: the check's whole room is reserved in the shared request budget first (P1, at most
  // LOSS_STOP_RETRY_PER_CHECK requests, down to 20 of Alpaca's remaining). Without room the check waits for the next one (5 seconds).
  // Michael's answer of 2026-11-17 (about 9:30 AM, "Free to 75"): it may use the whole shared minute, the urgent 15 included.
  const res = budgetOf(d, mem).tryReserve("P1", LOSS_STOP_RETRY_PER_CHECK, { label: "loss stop re-sell" });
  if (!(res instanceof Reservation)) return;
  await withReservation(res, () => retryLossStopCheck(d, day, mem));
}

async function retryLossStopCheck(d: RiskDeps, day: DayRecord, mem: LossStopMemory): Promise<void> {
  let spentHere = 0;
  // Within the check's reservation: at most LOSS_STOP_RETRY_PER_CHECK requests, as before.
  const canSpend = (n: number) => spentHere + n <= LOSS_STOP_RETRY_PER_CHECK;
  const spend = (n: number) => {
    spentHere += n;
  };
  const rateLimited = () => {
    mem.backoffMs = Math.min(RETRY_BACKOFF_MAX_MS, mem.backoffMs > 0 ? mem.backoffMs * 2 : RETRY_BACKOFF_FIRST_MS);
    mem.backoffUntil = d.now().getTime() + mem.backoffMs;
    d.log?.("loss_stop_retry_backoff", { ms: mem.backoffMs });
  };
  // The cheap look first (1 request): flat means nothing to do, which is every check of a normal afternoon after the stop.
  if (!canSpend(1)) return;
  spend(1);
  let held;
  try {
    held = await d.broker.listPositions();
  } catch (err) {
    if (is429(err)) return rateLimited();
    throw err;
  }
  noteShorts(d.onShort, held, "loss stop"); // the short-position check, fix 1 (no request, never throws)
  if (held.length === 0) {
    mem.backoffMs = 0;
    if (mem.awaitingFlat) {
      mem.awaitingFlat = false;
      void d.say("commands", "Daily loss stop: everything is sold, the account is flat.").catch(() => undefined);
    }
    return;
  }
  const gate = d.liquidator.sellGate;
  if (!canSpend(2)) return;
  spend(2);
  let view;
  try {
    gate.invalidate();
    view = await gate.look(); // open orders, then positions, as the gate checks sells against them
  } catch (err) {
    if (is429(err)) return rateLimited();
    throw err;
  }
  // A sale already working: any open market sell (ours, or one placed by hand at Alpaca) is left alone, never cancelled; only the
  // shares no sell covers are sold again.
  const ours = (o: Order) => o.side === "sell" && (o.type === "market" || o.clientOrderId.startsWith("cyrus-x-"));
  const others = view.open.filter((o) => !ours(o));
  const mine = view.open.filter(ours);
  const n = view.positions.length;
  const first = n > 0 ? mem.turn % n : 0;
  const ordered = [...view.positions.slice(first), ...view.positions.slice(0, first)];
  let sent = 0;
  let hit429 = false;
  let looked = 0;
  const failed: string[] = [];
  for (const p of ordered) {
    looked++;
    const openMine = openSellQty(mine, p.symbol);
    const openOthers = openSellQty(others, p.symbol);
    const free = Math.min(p.qty - openMine - openOthers, p.qtyAvailable ?? Infinity);
    // Michael's item 3 of 2026-12-04 and his choice of about 7:35 AM CT (logging and the alert only): an invalid free count from Alpaca stops
    // this retry's sale of the symbol here, before the gate, so the row and the alert are made here (sells.ts, SellGate.noteInvalidFreeCount).
    if (!(free > 1e-6) && p.qtyAvailable != null && !Number.isFinite(p.qtyAvailable)) gate.noteInvalidFreeCount("loss stop retry", p.symbol, p.qtyAvailable, "daily loss stop (retry)");
    if (free > 1e-6) {
      const cost = gate.needsRead() ? 3 : 1; // the gate reads again (2 requests) after a refused sell
      if (!canSpend(cost)) {
        looked--;
        break;
      }
      spend(cost);
      const id = `cyrus-x-${day.tradeDate.replaceAll("-", "")}-${p.symbol}-${d.now().getTime().toString(36)}-r`;
      const r = await gate.sell({ symbol: p.symbol, qty: free, clientOrderId: id, reason: "daily loss stop (retry)" });
      if (r.status === "sent") sent++;
      else {
        failed.push(p.symbol);
        if (r.status === "error" && r.httpStatus === 429) {
          hit429 = true;
          break;
        }
      }
    } else if (openOthers > 1e-6 && openMine <= 1e-6) {
      for (const id of openOrderIds(others, new Set([p.symbol]))) {
        if (!canSpend(1)) break;
        spend(1);
        try {
          await d.broker.cancelOrder(id);
        } catch (err) {
          if (is429(err)) hit429 = true;
          break;
        }
      }
      if (hit429) break;
    } else if (!(openMine > 1e-6)) {
      // Option B (Michael, 2026-11-30; only while sells.ts's CANCEL_AFTER_SETTLE is on): shares held with nothing shown open, and a raise that was not settled when the
      // loss stop's sale began has settled since: its stop's one cancel, inside this check's own requests; the sale follows on the next check.
      const w = d.liquidator.lossWatch.find((x) => !x.sent && x.symbol === p.symbol && x.settledStop() !== null); // (empty with the switch off)
      if (w && canSpend(1)) {
        spend(1);
        await cancelAfterSettle(w, "daily loss stop (retry)", d.broker, d.log, () => d.now().getTime());
      }
    }
  }
  mem.turn = n > 0 ? (first + looked) % n : 0; // the next check starts where this one stopped
  if (hit429) rateLimited();
  else if (failed.length > 0 && sent === 0) {
    // Item 3 of 2026-11-13 (Michael's retry rule): every sale this check tried was refused (not a rate limit): the next check waits 5
    // seconds, doubling to 30 (kept short: this is the loss stop's sale).
    mem.backoffMs = Math.min(LOSS_REFUSED_BACKOFF_MAX_MS, mem.backoffMs > 0 ? mem.backoffMs * 2 : LOSS_REFUSED_BACKOFF_FIRST_MS);
    mem.backoffUntil = d.now().getTime() + mem.backoffMs;
    d.log?.("loss_stop_retry_backoff", { ms: mem.backoffMs, refused: failed.length });
  } else mem.backoffMs = 0;
  d.log?.("loss_stop_sale_retried", { held: n, sent, failed: failed.length, backoffMs: mem.backoffMs });
  // At most one nudge every 5 minutes, not one on every check.
  if (failed.length > 0 && d.now().getTime() - mem.lastRetryAlert >= 5 * 60_000) {
    mem.lastRetryAlert = d.now().getTime();
    void d.say("alerts", `**Michael: daily loss stop: selling is still failing (${failed.slice(0, 10).join(", ")}${failed.length > 10 ? ", ..." : ""}).** I retry only those, ${LOSS_RETRY_WORDS}, inside a fixed request budget. Check Alpaca now.`, { mentionOwner: true }).catch(() => undefined);
  }
}
const fallbackMemory = new LossStopMemory();

// While the stop flag is on, cancel any entry that has not filled. This catches an entry that passed the gate's
// last look at the flag just before a stop command and reached Alpaca after the command's own cancel pass.
// Exits resting at Alpaca (sell orders) and entries that have started to fill are left alone.
// Part of the stop command's work (the redesign of 2026-11-14): its requests are counted as a first try, never refused.
// `known`: the stop flag the caller has just read, or its last copy while the database does not answer (entry 240), so nothing is read again here.
export async function sweepEntriesWhileStopped(d: RiskDeps, known?: StopFlag | null): Promise<number> {
  return inRequestScope({ tag: "first" }, () => sweepEntriesNow(d, known));
}
async function sweepEntriesNow(d: RiskDeps, known?: StopFlag | null): Promise<number> {
  const flag = known ?? (await d.store.getControl<StopFlag>(CONTROL_STOP));
  if (!flag?.on) return 0;
  const open = await d.broker.listOrders("open", undefined, "the check for unfilled entries while stopped");
  let n = 0;
  for (const o of open) {
    if (o.side === "buy" && o.filledQty === 0) {
      await d.broker.cancelOrder(o.id);
      n++;
    }
  }
  if (n > 0) {
    d.log?.("entries_swept_while_stopped", { cancelled: n });
    await d.say("commands", `The stop flag is on and ${n} unfilled entr${n === 1 ? "y" : "ies"} reached Alpaca late, so I cancelled ${n === 1 ? "it" : "them"}.`);
  }
  return n;
}

// A5 of the proposal of 2026-11-12 (Michael's approval): a load-window entry filled as the stack's 5 second cancel reached Alpaca. On
// 2026-11-11 Alpaca then cancelled both exits in 24 of 24 such cases (0.05 to 1.06 s later), and five waited 10 to 17 s for the order sync.
// The entry's share is sold at once through the checked sell path; the sale waits in sells.ts for Alpaca's cancel to free the share, and
// sells nothing if Alpaca kept the exits. Never throws.
export async function fastLostExitSale(d: RiskDeps, day: DayRecord, mem: SyncMemory, s: OrderRecord, fillAtMs: number): Promise<void> {
  // A first try (the redesign of 2026-11-14, part 1): counted, never refused.
  // Item 3 of the night build (decision 4 changed): the fast sale's first try would wait for room too, at most 3 s; switched off
  // (FIRST_TRY_PACING), so it goes at once as on v24.
  if (d.sleep) await budgetOf(d, mem).paceFirst(FIRST_TRY_MOST, "fast sale", d.sleep, true);
  return withReservation(budgetOf(d, mem).first("fast sale"), () => fastLostExitSaleInner(d, day, mem, s, fillAtMs), "first");
}
async function fastLostExitSaleInner(d: RiskDeps, day: DayRecord, mem: SyncMemory, s: OrderRecord, fillAtMs: number): Promise<void> {
  try {
    const o = await d.broker.findOrderByClientId(s.clientOrderId);
    // Michael's mid-day build of 2026-11-16, item 3: these two endings are stored too (`lost_exit_fast_ended`); with
    // `unprotected_position_yielded` now stored as well, every way a fast sale ends leaves a stored event (on 2026-11-16, 24 of 68 starts had
    // none stored). Logging only.
    if (!o || !(o.filledQty > 0) || o.side !== "buy") {
      d.log?.("lost_exit_fast_ended", { symbol: s.symbol, clientOrderId: s.clientOrderId, why: "Alpaca shows no filled buy for it" });
      return;
    }
    if (exitFilledQty(o) > 1e-9) {
      // an exit has sold shares: it was not a lost-exit case
      d.log?.("lost_exit_fast_ended", { symbol: s.symbol, clientOrderId: s.clientOrderId, why: "an exit already sold its shares", exitFilledQty: exitFilledQty(o) });
      return;
    }
    await cleanupSale(d, day, mem, s, o, "missing", undefined, { fast: { fillAtMs } });
  } catch (err) {
    d.log?.("lost_exit_fast_failed", { symbol: s.symbol, error: (err as Error).message.slice(0, 120) });
  }
}

// OPTION Q, PIECE 1 (Michael's decision 3 of 2026-12-15, about 6:05 PM CT, word for word: "Option Q: Q1, Alpaca's live cancel update starts
// a one-entry try with one lookup, using the one-action-per-entry claim plus a re-check before the order sync acts. I accept the change to the
// one-owner design. The lost-exit sale is included, as a second piece after the exit-pair piece."). This is the first piece: the exit pair
// (or fresh stop) of item d's capped entry. The design is builds/c2-proposal-option-q-2026-12-15.md, Q1.
//
// The worker calls it inside the protection loop's claim for the entry (`loop.act`), when the live updates tell that both exits of a capped
// entry whose 5 second cancel this worker sent ended with nothing sold (`onExitsLost`). It makes ONE lookup of the entry (Alpaca's own copy,
// never the live update's counts) and, only if that copy passes item d's own test (`cappedPartialFinal`: the entry cancelled with some, not
// all, of its shares bought, both exits cancelled, nothing sold), runs item d's own route: cleanupSale "bare" at the entry's stop price, with
// `cappedPartial` (a fresh stop, or an exit pair with `pair on`, sized by the sell gate from what is held; the failure handling unchanged).
// Anything else (an exit still held or pending cancel, the lookup failed or found nothing, the route already spent, a stuck or timed-out
// record, another open entry or a broken pair on the symbol) does nothing and leaves the entry to today's wake, its settle looks, the
// follow-ups and the 10 second sync. No retry of its own: one lookup, one try, once per entry a day (the worker's `liveCancelTriggered`).
// Its requests are a first try of the shared budget (`budget.first`, class P1, counted and never refused, as the walk's own first try and the
// fast sale), so it never waits for room. The walk's re-check (protectEntry, "missing-exit sale") keeps the walk from acting on a copy older
// than this try.
//
// Records only: one `q_start` row per try (Alpaca's time of the update when known, its arrival here, the lookup's time, the route and the
// outcome). Never throws.
//
// OPTION Q, PIECE 2 (the same decision: "The lost-exit sale is included, as a second piece after the exit-pair piece."): the same try, from
// the same trigger, claim, once-per-entry set, exclusions and ONE lookup, also takes the lost exit of an entry FILLED WHOLE (the HIMS type of
// 2026-12-14: the last share filled as the 5 second cancel landed, and Alpaca then cancelled both exits). If that lookup shows the entry
// filled whole and both exits ended with nothing sold (`lostExitFinal`), it runs the fast sale's own sale at once (cleanupSale "missing"
// with `fast`, as fastLostExitSale does after its lookup; A5 itself is unchanged) instead of waiting for the walk's missing-exit check. The
// sell path's own checks stay: no sale above the shares held counting sells already open, and a sale of ours that already covers the entry
// (A5's, or the walk's) makes this one do nothing ("a sale of ours already covers it"). No retry of its own.
export const LIVE_CANCEL_KEPT = 2_000;
const LEG_ENDED = new Set(["canceled", "expired", "rejected"]);
export type LostExitFinal = { ok: true; filledQty: number; exits: string[] } | { ok: false; why: string; exits: string[] };
// Option Q, piece 2: Alpaca's own copy of an entry (one lookup) shows a lost exit of an entry filled whole: a buy, filled (all its shares),
// at least its 2 exits shown, every exit ended (cancelled, expired or rejected) and none of them sold a share. Pure.
export function lostExitFinal(o: Order): LostExitFinal {
  const legs = flattenLegs(o).filter((l) => l.side === "sell");
  const exits = legs.map((l) => l.status);
  if (o.side !== "buy") return { ok: false, why: "not a buy", exits };
  if (o.status !== "filled" || !(o.filledQty > 1e-9) || !(o.filledQty >= o.qty - 1e-9)) return { ok: false, why: `the entry is ${o.status} with ${o.filledQty} of ${o.qty} bought, not filled whole`, exits };
  if (legs.some((l) => l.filledQty > 1e-9)) return { ok: false, why: "an exit has sold shares", exits };
  if (legs.length < 2) return { ok: false, why: `Alpaca's copy shows ${legs.length} of its 2 exits`, exits };
  if (!legs.every((l) => LEG_ENDED.has(l.status))) return { ok: false, why: `its exits are ${exits.join("/")}, not both ended`, exits };
  return { ok: true, filledQty: o.filledQty, exits };
}
export type LiveCancelInfo = { alpacaAtMs: number | null; arrivedMs: number };
// `lostExitAllowed` (piece 2, its route only): false once the fast sale (A5) has taken the entry; the pair route never reads it.
export async function liveCancelPairTry(d: RiskDeps, day: DayRecord, mem: SyncMemory, s: OrderRecord, info: LiveCancelInfo, stillProtect: () => boolean, lostExitAllowed: () => boolean = () => true): Promise<{ recheckAt?: number; room?: RoomNeed } | void> {
  const id = s.clientOrderId;
  const startedMs = d.now().getTime();
  // Piece 2: which piece the row belongs to is known only from the lookup ("exit pair" or "lost-exit sale"); before it, "either".
  let piece = "either";
  const row = (route: string, extra: Record<string, unknown> = {}): void => {
    try {
      d.log?.("q_start", { symbol: s.symbol, clientOrderId: id, piece, alpacaAt: info.alpacaAtMs !== null ? new Date(info.alpacaAtMs).toISOString() : null, arrivedAt: new Date(info.arrivedMs).toISOString(), msFromAlpaca: info.alpacaAtMs !== null ? Math.max(0, info.arrivedMs - info.alpacaAtMs) : null, msToStart: startedMs - info.arrivedMs, route, ...extra });
    } catch {
      /* records must never break the try */
    }
  };
  try {
    if (!stillProtect()) return row("handed back", { why: "selling is owned by a close-out or another sale" });
    const spent = mem.cappedPartialDone.has(id) ? "its fresh-stop route is spent" : mem.freshStops.has(id) ? "a fresh stop is already recorded" : mem.stuck.has(id) ? "a stuck record exists" : hasTimedOut(mem, id) ? "a timed-out stop" : [...mem.brokenPairIds.values()].some((b) => b.symbol === s.symbol && !b.cancelled) ? "a broken pair on the symbol" : null;
    if (spent) return row("handed back", { why: spent });
    if (d.sleep) await budgetOf(d, mem).paceFirst(FIRST_TRY_MOST, "live cancel pair", d.sleep, true);
    return await withReservation(budgetOf(d, mem).first("live cancel pair"), async () => {
      let o: Order | null = null;
      const t0 = d.now().getTime();
      try {
        o = await d.broker.findOrderByClientId(id);
      } catch (err) {
        return row("handed back", { why: "the lookup failed", error: (err as Error).message.slice(0, 120), lookupMs: d.now().getTime() - t0 });
      }
      const lookupMs = d.now().getTime() - t0;
      if (!o) return row("handed back", { why: "the lookup found no order", lookupMs });
      // Option Q, piece 2: an entry Alpaca shows filled whole goes to the lost-exit sale's test, never item d's.
      if (o.status === "filled") {
        piece = "lost-exit sale";
        const lost = lostExitFinal(o);
        if (!lost.ok) return row("handed back", { why: lost.why, exits: lost.exits, lookupMs });
        // Asked again after the lookup's await, as for the pair (a close-out or another sale of the whole account may have started
        // meanwhile); and, for this route only, the fast sale (A5) may have taken the entry.
        if (!stillProtect()) return row("handed back", { why: "selling is owned by a close-out or another sale", lookupMs });
        if (!lostExitAllowed()) return row("handed back", { why: "the fast sale has taken the entry", lookupMs });
        if (mem.freshStops.has(id) || mem.stuck.has(id)) return row("handed back", { why: "the entry was taken meanwhile", lookupMs });
        const nowMs = d.now().getTime();
        // From here on the try may send the sale: a walk whose reads began before now must not act on its older copy (its re-check).
        mem.liveCancelStarted.set(id, nowMs);
        if (mem.liveCancelStarted.size > LIVE_CANCEL_KEPT) mem.liveCancelStarted.delete(mem.liveCancelStarted.keys().next().value!);
        const filledAtMs = Date.parse(o.filledAt ?? "");
        const fillAtMs = Number.isFinite(filledAtMs) ? filledAtMs : (info.alpacaAtMs ?? info.arrivedMs);
        // The fast sale's own sale (fastLostExitSale after its lookup: a filled buy, no exit sold, then this), from this try's lookup.
        const c = await cleanupSale(d, day, mem, s, o, "missing", undefined, { fast: { fillAtMs } });
        row("lost-exit sale", { lookupMs, attempted: c.attempted, stuck: c.stuck, msToEnd: d.now().getTime() - startedMs });
        if (c.attempted) mem.protectFirst?.mark(id, s.symbol, "the live cancel update's try");
        return c.recheckAt !== undefined ? { recheckAt: c.recheckAt } : undefined;
      }
      piece = "exit pair";
      const cp = cappedPartialFinal(o);
      if (!cp.ok) return row("handed back", { why: cp.why, exits: cp.exits, lookupMs });
      if (!(s.stopPrice > 0)) return row("handed back", { why: "no stop price recorded", lookupMs });
      // Asked again after the lookup's await (a close-out may have started meanwhile, or the walk may have acted before this claim).
      if (!stillProtect()) return row("handed back", { why: "selling is owned by a close-out or another sale", lookupMs });
      if (mem.cappedPartialDone.has(id) || mem.freshStops.has(id)) return row("handed back", { why: "its fresh-stop route was taken meanwhile", lookupMs });
      const nowMs = d.now().getTime();
      // From here on the try may place a pair: a walk whose reads began before now must not act on its older copy (its re-check).
      mem.liveCancelStarted.set(id, nowMs);
      if (mem.liveCancelStarted.size > LIVE_CANCEL_KEPT) mem.liveCancelStarted.delete(mem.liveCancelStarted.keys().next().value!);
      noteCappedPartialDecision(d, mem, s, o, cp, exitPairOn(day) ? "fresh stop or exit pair" : "fresh stop", "started by the live cancel update", "lookup", nowMs, viewAge(nowMs - t0));
      const c = await cleanupSale(d, day, mem, s, o, "bare", undefined, { stopPrice: s.stopPrice, stopCancelledAt: stopLeg(o, mem.trail?.used() === true)?.canceledAt ?? null, learned: learnedGone(mem, id, mem.bareSeen.get(id) ?? nowMs), cappedPartial: { filledQty: cp.filledQty, qty: cp.qty } });
      row(exitPairOn(day) ? "fresh stop or exit pair" : "fresh stop", { lookupMs, attempted: c.attempted, stuck: c.stuck, freshStopNow: mem.freshStops.has(id), msToEnd: d.now().getTime() - startedMs });
      if (c.attempted) mem.protectFirst?.mark(id, s.symbol, "the live cancel update's try");
      return c.recheckAt !== undefined ? { recheckAt: c.recheckAt } : undefined;
    }, "first");
  } catch (err) {
    row("failed", { error: (err as Error).message.slice(0, 120) });
  }
}
