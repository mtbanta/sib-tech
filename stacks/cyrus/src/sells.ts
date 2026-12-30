// EVERY SELL THE STACK SENDS GOES THROUGH HERE. Two parts:
//
//  1. SellGate: the only code that may send a sell (`submitSell`). A hard check, whatever path asked for the sale
//     (close-out, flatten, loss stop, an unprotected position): a sell may not be larger than the shares held at
//     that moment minus the sells already open. If it would be, the sell is refused and Michael is told. This keeps
//     the stack long only at any borrowing cap, because a sell bigger than the position is a short sale.
//
//  2. Liquidator: sells positions reliably. It does NOT use Alpaca's bulk "close all positions" call, which on
//     2026-11-02 cancelled the protective stops and then failed on every position (a cancel takes a moment to
//     complete, and until it does the stop still holds the shares). Instead it: cancels the orders that hold the
//     shares, waits until Alpaca shows they are gone, sells each symbol with an explicit quantity through the
//     SellGate, looks again, and repeats a few times. What is still held at the end is returned so the caller can tell
//     Michael.
import type { Order, Position } from "./alpaca-trading.ts";
import { AlpacaError } from "./alpaca-trading.ts";
import type { SellBroker } from "./broker.ts";
import { MAX_EARLY_WAKES } from "./early-wake.ts";
import { FIRST_TRY_MOST } from "./request-budget.ts";
import { requestScope, type Scope } from "./request-scope.ts";
import type { PauseEnd } from "./cancel-seen.ts";
import { type ExtraWaitEnd, FILL_WAIT_EXTRA_LOOK_MS, FILL_WAIT_EXTRA_MAX_MS, FILL_WAIT_EXTRA_PIECE_MS, MOVED_TAKE_PROFIT, MOVE_ALPACA_TEXT_MAX, MOVE_CLIENT_ID_PREFIX, MOVE_FILL_WAIT_MS, MOVE_MAX_PER_SALE, MOVE_PARALLEL, type MovePlan, MOVE_SEND_WINDOW_MS, MOVE_SETS_CLIENT_ID, type MoveRow, type MoveWatch, MOVE_REPLACE_TIMEOUT_MS, MOVE_STOPS_TIMEOUT_MS, MOVE_VIEW_MAX_AGE_MS, moveFloor, moveWaitCap, pricedMoves, type QuoteIn, R1_CLOSEOUTS_KEPT, R1_CLIENT_TIMEOUT_FLOOR_MS, R1_GRACE_MS, R1_MIN_LEFT_MS, type R1LateWatch, type R1Row, type R1State, R1_VIEW_MAX_AGE_MS, type Skip, stopVerdict, structuralCandidates, withStops } from "./moved-take-profit.ts";
import { isExitPair, pairBroken, pairStopLeg } from "./exit-pair.ts";
import type { EndedEvent, EndedLookup } from "./ended-reports.ts";
import { noteShorts, shortsOf, type OnShort } from "./short-watch.ts";

export type Say = (channel: "commands" | "trading" | "alerts", text: string, opts?: { mentionOwner?: boolean }) => Promise<boolean>;

// Orders that can still execute. A cancel that has been asked for but not finished (pending_cancel) can still fill,
// so it counts as open.
export const OPEN_STATUSES = new Set(["new", "accepted", "pending_new", "partially_filled", "held", "pending_replace", "pending_cancel", "accepted_for_bidding", "calculated"]);
const EPS = 1e-6;

const remaining = (o: Order) => Math.max(0, o.qty - o.filledQty);

// Shares that open sell orders could still sell, for one symbol. Two linked exit orders (a bracket's take-profit and
// stop, or any order with sell legs under it) are one-cancels-other, only one can fill, so a linked group counts once
// (its largest member), not twice.
// `notCounted` (the close-out fix of 2026-12-03, night; whole-account sales only, see `endedNotCounted`): an order (or leg) for which it
// returns true is left out, each by its own id, so a linked order the live updates have not reported still counts. Absent: every order
// shown counts, as before.
export function openSellQty(orders: Order[], symbol: string, notCounted?: (id: string) => boolean): number {
  let total = 0;
  const live = (o: Order) => o.symbol === symbol && o.side === "sell" && OPEN_STATUSES.has(o.status) && !(notCounted?.(o.id) ?? false);
  for (const o of orders) {
    if (o.side === "buy") {
      const legs = flattenLegs(o).filter(live);
      if (legs.length > 0) total += Math.max(...legs.map(remaining));
    } else if (o.symbol === symbol) {
      const group = [o, ...flattenLegs(o)].filter(live);
      if (group.length > 0) total += Math.max(...group.map(remaining));
    }
  }
  return total;
}

// The open sell orders `openSellQty` counts for one symbol (logging only, Michael's decision of 2026-11-09): each with the client id of
// the order it belongs to (a bracket's leg has none of its own worth showing, so its entry's).
export function openSellOrdersFor(orders: Order[], symbol: string): Array<{ id: string; clientOrderId: string; type: string; status: string; qty: number; filledQty: number }> {
  const out: Array<{ id: string; clientOrderId: string; type: string; status: string; qty: number; filledQty: number }> = [];
  const live = (o: Order) => o.symbol === symbol && o.side === "sell" && OPEN_STATUSES.has(o.status);
  for (const o of orders) {
    const group = o.side === "buy" ? flattenLegs(o).filter(live) : o.symbol === symbol ? [o, ...flattenLegs(o)].filter(live) : [];
    for (const x of group) out.push({ id: x.id, clientOrderId: o.clientOrderId, type: x.type, status: x.status, qty: x.qty, filledQty: x.filledQty });
  }
  return out;
}

// The close-out fix (Michael's approval of 2026-12-03, night, item 4; ended-reports.ts): in a whole-account sale, the orders Alpaca's live
// updates reported cancelled or filled, by exact id, no longer count as holding a symbol's shares. Only when Alpaca reports a free count for
// the position (`qtyAvailable`), which every sale and the sell gate still keep their quantity under, and only for a report that arrived at
// or before `cutoffMs`, a moment before the read of the positions the count is set against began (a wait look and the gate: before their
// open orders were read, then the positions; the selling step: before its positions read). Undefined (every order counts, as before)
// without a lookup, without the position, or without a finite free count.
export function endedNotCounted(ended: EndedLookup | null | undefined, pos: Position | undefined, cutoffMs: number): ((id: string) => boolean) | undefined {
  // Group 1, round 1 note 3: a free count that is not a finite number (a NaN read from Alpaca) counts as no free count.
  if (!ended || !pos || pos.qtyAvailable == null || !Number.isFinite(pos.qtyAvailable)) return undefined;
  return (id: string) => {
    try {
      return ended.endedBefore(id, cutoffMs) !== null;
    } catch {
      return false; // when in doubt the order counts
    }
  };
}

// At most one alert about an invalid number (a free count from Alpaca, or a sell quantity) per symbol in this time, counted from the
// post Discord answered as sent (rows are never held back). Michael, 2026-12-04, about 8:50 AM CT: "At most one alert per stock every 10
// minutes: OK", and "the 10-minute alert limit starts only after a Discord post succeeds".
export const INVALID_FREE_COUNT_ALERT_GAP_MS = 10 * 60_000;
// After a failed post, the wait before the next try for that symbol: 30 s, doubling with each failure in a row, at most 2 minutes (30 s,
// 60 s, then 2 minutes). Michael, 2026-12-04, about 9:40 AM CT: "keep the backoff (my retry rule), starting at 30 seconds and doubling, but
// capped at 2 minutes instead of 10."
export const INVALID_ALERT_RETRY_CAP_MS = 2 * 60_000;
export function invalidAlertRetryMs(failuresInARow: number): number {
  return Math.min(INVALID_ALERT_RETRY_CAP_MS, 30_000 * 2 ** Math.max(0, Math.min(failuresInARow, 20) - 1));
}
// The invalid value as shown to Michael, inside the brackets after "is not a valid number": the value, what it means, and what a valid
// number is. "Not a valid number" means not finite, that is NaN or infinity (Michael, 2026-12-04, about 3:35 PM CT: "Your reading is
// right: "not a valid number" means not finite (NaN or infinity)."). Wording only: which values are refused is decided by the callers'
// own checks (Number.isFinite), never here.
function invalidShown(raw: string): string {
  const what = raw === "NaN" ? "NaN, meaning not a number" : raw === "Infinity" ? "Infinity, meaning endlessly large" : raw === "-Infinity" ? "minus Infinity, meaning endlessly far below zero" : raw;
  return `it is ${what}; only a finite number is valid`;
}
// A sale's reason as shown inside brackets in a message: a reason with its own brackets, such as "daily loss stop (retry)", is shown as
// "daily loss stop, retry", so a message never has brackets inside brackets (a group 2 note of 2026-12-04). Wording only: the reason the
// caller gave, as stored in every row's `reason` field, is unchanged; only the message texts (the alerts and the refusal's own words) show
// it this way.
// Never throws (group 2's round 1 note 2 of 2026-12-06): a reason that is not text is first made text, as the plain `${reason}` did before.
function reasonShown(reason: string): string {
  return String(reason).replace(/ \(([^()]*)\)/g, ", $1");
}

// Michael's item 2 of 2026-12-04 (about 7:20 AM CT): "a reported-cancelled or filled order also stops counting when its position is already
// gone. It must not change how any sale is sized." So this is used ONLY by the whole-account wait's test (and the close-out looks that
// record it), never by a selling step or the sell gate: for a symbol whose position is missing from a positions read that succeeded
// (`positionsRead`), an order reported cancelled or filled at or before `cutoffMs` no longer counts either. Otherwise exactly
// `endedNotCounted`. A failed read is never taken as a position gone.
export function endedNotCountedForWait(ended: EndedLookup | null | undefined, pos: Position | undefined, cutoffMs: number, positionsRead: boolean): ((id: string) => boolean) | undefined {
  if (ended && !pos && positionsRead) {
    return (id: string) => {
      try {
        return ended.endedBefore(id, cutoffMs) !== null;
      } catch {
        return false; // when in doubt the order counts
      }
    };
  }
  return endedNotCounted(ended, pos, cutoffMs);
}

// Logging only: the open sell orders shown for a symbol that `notCounted` leaves out, with the report each had (Alpaca's raw list stays in
// `openSells` beside it). Ids are the first 8 characters. Never throws (an empty list if anything fails), so a record cannot stop a sale.
export function notCountedSells(orders: Order[], symbol: string, ended: EndedLookup | null | undefined, notCounted: ((id: string) => boolean) | undefined, cutoffMs: number): Array<{ id: string; type: string; status: string; qty: number; filledQty: number; reported: EndedEvent }> {
  try {
    if (!ended || !notCounted) return [];
    const out: Array<{ id: string; type: string; status: string; qty: number; filledQty: number; reported: EndedEvent }> = [];
    for (const x of openSellOrdersFor(orders, symbol)) {
      if (!notCounted(x.id)) continue;
      const reported = ended.endedBefore(x.id, cutoffMs);
      if (reported) out.push({ id: x.id.slice(0, 8), type: x.type, status: x.status, qty: x.qty, filledQty: x.filledQty, reported });
    }
    return out;
  } catch {
    return [];
  }
}

export function flattenLegs(o: Order): Order[] {
  return o.legs.flatMap((l) => [l, ...flattenLegs(l)]);
}

// Every order id that is open for one of the symbols (parents and legs), parents first.
export function openOrderIds(orders: Order[], symbols: ReadonlySet<string>): string[] {
  const ids: string[] = [];
  for (const o of orders) {
    if (symbols.has(o.symbol) && OPEN_STATUSES.has(o.status)) ids.push(o.id);
    for (const l of flattenLegs(o)) if (symbols.has(l.symbol) && OPEN_STATUSES.has(l.status)) ids.push(l.id);
  }
  return [...new Set(ids)];
}

// `httpStatus` is Alpaca's answer code when Alpaca refused the sell (429 means its request limit was hit).
// `notSent` (logging only, group 2 round 2 of the night release): the error came before any request was sent.
// The moved take-profit (2026-11-18): what a replace through the gate did. `unclear`: no clear answer came back (a network error, a timeout,
// a 5xx), so the replace may have happened; `notSent`: stopped before any request.
// `alpacaText` (close-out speed, option P's record, Michael's item a of 2026-12-07, night): Alpaca's whole answer text when it refused (a 4xx).
export type ReplaceResult = { status: "sent"; order: Order } | { status: "refused"; reason: string } | { status: "error"; reason: string; httpStatus?: number; unclear: boolean; notSent?: true; alpacaText?: string };
// The lane (option A): `held`, nothing was sent (the lane full, the caller's read too old, or the caller's last check said no).
export type LaneReplaceResult = ReplaceResult | { status: "held"; why: string };
// The trailing stop (2026-11-30): what a raise through the gate did. `dropped`: nothing was sent (never retried, never left waiting).
export type RaiseResult = ReplaceResult | { status: "dropped"; why: string };
export interface RaiseRequest {
  orderId: string;
  symbol: string;
  qty: number;
  clientOrderId: string;
  reason: string;
  timeoutMs: number;
  // Asked with the gate's own reads of Alpaca's open orders and positions right before the replace is sent: the new stop price, or why not.
  decide: (view: { positions: Position[]; open: Order[] }) => { stopPrice: number } | { drop: string };
}
// `marketClosed`: the caller's `lastCheck` found the market closed, so the sell was not sent (no alert is posted for it here).
export type SellResult = { status: "sent"; order: Order } | { status: "refused"; reason: string; marketClosed?: true } | { status: "error"; reason: string; httpStatus?: number; notSent?: true };

export interface SellGateDeps {
  broker: SellBroker;
  say: Say;
  log?: (event: string, data?: Record<string, unknown>) => void;
  // Milliseconds now. The tests use a simulated clock.
  nowMs?: () => number;
  // The trailing stop (logging only): told when a sell or replace asked while a raise's replace was being sent had to wait for its answer.
  // Returns what to call when the wait is over (with the moment).
  onRaiseWait?: (w: { reason: string; saleSymbol: string; raiseSymbol: string; startedAtMs: number }) => ((x: { waitedMs: number; totalMs: number }) => void) | undefined;
}

// What the gate reads again at most this often. Inside a burst of sells (a liquidation of many positions) one read
// serves many sells, and every sell sent since that read is remembered here and subtracted, so nothing is double sold.
const VIEW_MAX_AGE_MS = 1_000;
// A sell the gate sent stays in its memory until a read taken clearly after it shows the effect.
const SEEN_MARGIN_MS = 500;
const FAR_PAST = "2000-01-01T00:00:00Z";

export class SellGate {
  private readonly d: SellGateDeps;
  private readonly nowMs: () => number;
  // The alerts about an invalid number (a free count from Alpaca, or a sell quantity), by symbol: no new alert before `until`. Michael's
  // rulings of about 8:50 AM CT on 2026-12-04: "At most one alert per stock every 10 minutes: OK", and "the 10-minute alert limit starts
  // only after a Discord post succeeds". `seq` ties a post's answer to the try that sent it; `failures` counts failed posts in a row.
  private readonly invalidAlertAt = new Map<string, { until: number; failures: number; seq: number }>();
  private invalidAlertSeq = 0;
  private chain: Promise<unknown> = Promise.resolve();
  private view: { positions: Position[]; open: Order[]; at: number } | null = null;
  // Change 1 of 2026-12-21 (one sale line per stock): several sales may now be at work at once, so a read can be in flight for one sale when
  // another clears the kept view. `viewGen` counts the clearings and `readSeq` the reads as they begin: a read is kept for later sells only if
  // nothing was cleared since it began and no read begun after it is already kept. The sell that made the read still uses it for its own check.
  private viewGen = 0;
  private readSeq = 0;
  private keptSeq = 0;
  private sent: Array<{ symbol: string; qty: number; at: number }> = [];
  // Sells and replaces asked for and not finished; and the raise going through the gate, with what it is doing.
  private queued = 0;
  private raising: { symbol: string; phase: "reads" | "sending"; gone: boolean; leave: () => void; answeredAtMs: number | null; settled: Promise<void> } | null = null;
  // Close-out speed, option A (Michael's item a of 2026-12-07, night): the moved take-profits' lane (replaceInLane), outside the one-at-a-time
  // queue above. `laneBusy`: replaces in the lane (waiting for a raise's answer, checking, or sent); at most MOVE_PARALLEL. `laneInFlight`:
  // those whose request is out and not yet answered. `laneReplaces`: each request sent, with its order ids and when it was answered, so a
  // sell's check whose read began before that answer (or in the same millisecond) counts its shares as open even if the read shows neither order (laneOpenFor).
  private laneBusy = 0;
  private laneInFlight = 0;
  private readonly laneReplaces: Array<{ symbol: string; qty: number; ids: Set<string>; groupId: string | null; endAt: number | null }> = [];
  // The sales whose lane replaces already counted their wait for a raise (keyed by the raise's own state), so one wait is counted once.
  private readonly laneRaiseCounted = new WeakMap<object, WeakSet<RaiseSale>>();

  constructor(deps: SellGateDeps) {
    this.d = deps;
    this.nowMs = deps.nowMs ?? Date.now;
  }

  // One sell at a time, for every path (close-out, flatten, loss stop, an unprotected position, a carried position).
  // The check is made against what the broker says NOW (never against a snapshot a caller built), minus the sells this
  // gate has sent since that read, and it is also kept below the shares Alpaca itself reports as free.
  // `stopPrice` (A4 of 2026-11-12): a stop sell instead of a market sell. The same check applies: it may not be larger than the shares
  // held minus the sells already open.
  // `time` (item 1 of 2026-11-21, logging only): the sale's timer for the gate's own reads, when this sell makes them.
  // `takeProfitPrice` (the exit pair, 2026-11-21), with `stopPrice`: one OCO order of a limit at that price and the stop; the same check.
  // `ended` (the close-out fix of 2026-12-03, night): given only by a whole-account sale's market sell. Orders Alpaca's live updates reported
  // cancelled or filled, by exact id, before this check's read began, are not counted as already being sold (`endedNotCounted`); the sell
  // must still fit under Alpaca's own free count (`qtyAvailable`) less the sells this gate sent since the read, and without a free count
  // nothing is left out.
  // A free count Alpaca sent that is not a finite number refuses every sell of that symbol that reaches this check, whoever asks (Michael's
  // item 3 of 2026-12-04; `sell_refused` with `invalidFreeCount`, and an alert at most once per symbol every 10 minutes). With NaN or minus
  // infinity the Liquidator's selling step and the loss stop's retry find no shares to ask for and stop before this check; they record it
  // through `noteInvalidFreeCount`. Other callers that ask are refused here. A sell quantity that is not a finite number is refused here too,
  // with `invalidQty` in the row and an alert of the same kind under the same limit (Michael's item 4 of 2026-12-04, about 8:50 AM CT;
  // "not a valid number" means not finite, NaN or infinity, as Michael confirmed on 2026-12-04, about 3:35 PM CT).
  // `lastCheck` (Michael's answer 1 of 2026-12-22, entry 226): given only by a close-out try that started within the last 5 minutes before the
  // close; asked last, after every read and check above and right before the order goes out. It answers why the sell must not go out (then
  // nothing is sent), or null. Without it the path to the order is as before.
  sell(req: { symbol: string; qty: number; clientOrderId: string; reason: string; stopPrice?: number; takeProfitPrice?: number; raiseSale?: RaiseSale; ended?: EndedLookup; lastCheck?: () => Promise<string | null> }, time?: GateReadTimer): Promise<SellResult> {
    const behind = this.behindRaise(req.reason, req.symbol, req.raiseSale);
    const run = this.chain.then(() => (behind?.(), this.run(req, time)));
    this.chain = run.catch(() => undefined);
    return this.counted(run);
  }

  // The trailing stop (Michael's approval of 2026-11-30). A sell or replace asked while a raise still only READS makes it leave the queue at
  // once (it sends nothing), so the sell waits for nothing; asked while its replace is being sent, it waits for that answer, at most
  // RAISE_TIMEOUT_MS (1 s), and the wait is reported.
  private behindRaise(reason: string, saleSymbol: string, sale: RaiseSale = { waitedMs: 0 }): (() => void) | null {
    const r = this.raising;
    if (!r) return null;
    if (r.phase === "reads") {
      this.abandonRaise();
      return null;
    }
    let over: ((x: { waitedMs: number; totalMs: number }) => void) | undefined;
    const from = this.nowMs();
    try {
      over = this.d.onRaiseWait?.({ reason, saleSymbol, raiseSymbol: r.symbol, startedAtMs: from });
    } catch {
      /* logging only */
    }
    return () => {
      try {
        // Until the raise had its answer (what came after it in the queue is not the raise's).
        const waitedMs = Math.max(0, (r.answeredAtMs ?? this.nowMs()) - from);
        sale.waitedMs += waitedMs;
        over?.({ waitedMs, totalMs: sale.waitedMs });
      } catch {
        /* logging only */
      }
    };
  }
  // True when nothing is going through this queue or the moves' lane (the trailing stop raises only then: never while a take-profit of the
  // same bracket may be being replaced).
  idle(): boolean {
    return this.queued === 0 && this.raising === null && this.laneBusy === 0;
  }
  private counted<T>(run: Promise<T>): Promise<T> {
    this.queued++;
    const done = () => void this.queued--;
    run.then(done, done);
    return run; // the same promise: a sell's own timing is unchanged
  }
  // A sale is being asked for (the liquidator, before it queues): a raise that has not sent its replace yet is dropped.
  abandonRaise(): void {
    const r = this.raising;
    if (!r || r.phase !== "reads") return;
    r.gone = true;
    r.leave();
  }

  // The trailing stop: raise one resting stop, through the same checks as any replace, ALWAYS read afresh from Alpaca (open orders, then
  // positions; Michael: "each raise still goes through the full sell gate asking Alpaca (3 requests)"). Only when nothing is in this queue; dropped otherwise. One replace, no retry.
  // It holds the queue only from the moment the replace is sent to its answer.
  raise(req: RaiseRequest): Promise<RaiseResult> {
    if (!this.idle()) return Promise.resolve({ status: "dropped", why: "the sell queue is not empty" });
    let leave: () => void = () => undefined;
    const left = new Promise<void>((r) => (leave = r));
    const state = { symbol: req.symbol, phase: "reads" as "reads" | "sending", gone: false, leave, answeredAtMs: null as number | null, settled: Promise.resolve() };
    this.raising = state;
    const run = this.chain.then(() => this.runRaise(req, state)).finally(() => {
      state.answeredAtMs = this.nowMs();
      if (this.raising === state) this.raising = null;
    });
    state.settled = run.then(
      () => undefined,
      () => undefined,
    );
    this.chain = Promise.race([run.then(() => undefined, () => undefined), left]);
    return run;
  }

  private async runRaise(req: RaiseRequest, state: { phase: "reads" | "sending"; gone: boolean }): Promise<RaiseResult> {
    const gone: RaiseResult = { status: "dropped", why: "a sale was asked for" };
    let v: { positions: Position[]; open: Order[] };
    try {
      if (state.gone) return gone;
      // Open orders first, then positions, as `read`; one page (a raise is three requests); not kept as the gate's view (a sale may have taken the
      // queue meanwhile).
      const listed = await this.d.broker.listOrdersPaged("open", FAR_PAST, 1, "the check before a stop raise");
      if (state.gone) return gone;
      if (!listed.complete) return { status: "dropped", why: "the list of open orders is longer than one page" };
      const positions = await this.d.broker.listPositions();
      v = { positions, open: listed.orders };
    } catch (err) {
      return { status: "dropped", why: `could not read the position: ${(err as Error).message.slice(0, 100)}` };
    }
    if (state.gone) return gone;
    const why = replaceWhyNot(v, req);
    if (why) {
      this.d.log?.("replace_refused", { symbol: req.symbol, orderId: req.orderId, qty: req.qty, held: v.positions.find((p) => p.symbol === req.symbol)?.qty ?? 0, reason: req.reason, why });
      return { status: "dropped", why };
    }
    const d = req.decide(v);
    if ("drop" in d) return { status: "dropped", why: d.drop };
    // Nothing is awaited between here and the send.
    state.phase = "sending";
    return this.sendRaise(req.orderId, { stopPrice: d.stopPrice, clientOrderId: req.clientOrderId }, req.timeoutMs);
  }

  // The moved take-profit (Michael's decision of 2026-11-18): the only way to replace a resting sell (a take-profit leg now; the stepped stop
  // raise later). In the same one-at-a-time queue as every sell. A replace never changes the quantity (the client sends none), so it adds no
  // shares to what is being sold and is not added to this gate's memory of sells sent. The check, against the broker's view as the sells use
  // it (read again when more than a second old): the shares named are no more than the shares held, and the order, when the open list shows
  // it, is a sell of that symbol for those shares. A stop leg is not shown in Alpaca's open list (2026-11-18), so an order not shown is not
  // refused for that alone. No retry here or in the client (Michael: "no retry"). Before that check, a quantity that is not finite is
  // refused with `invalidQty` and an alert (Michael's item 3 of 2026-12-04, about 9:40 AM CT; see runReplace).
  // `view` (optional): the caller's own read of the open orders and positions, taken at `atMs` (the earlier of the two reads). Used for the
  // check only while it is younger than `maxAgeMs` (default VIEW_MAX_AGE_MS, the sells' rule; at most 10 s); else the gate reads as usual. A
  // replace adds no shares (Alpaca keeps the order's own quantity, already held against the position), so a read a few seconds old cannot let
  // it oversell. It saves the gate's reads during a sale's moves. `timeoutMs`: the replace's own time limit (unclear after it).
  // Since option A of 2026-12-07 (night) the move phase sends its replaces through replaceInLane instead; this queued path is unchanged.
  replace(req: { orderId: string; symbol: string; qty: number; limitPrice?: number; stopPrice?: number; clientOrderId?: string; reason: string; timeoutMs?: number; raiseSale?: RaiseSale }, view?: { positions: Position[]; open: Order[]; atMs: number; maxAgeMs?: number }, time?: GateReadTimer): Promise<ReplaceResult> {
    const behind = this.behindRaise(req.reason, req.symbol, req.raiseSale);
    const run = this.chain.then(() => (behind?.(), this.runReplace(req, view, time)));
    this.chain = run.catch(() => undefined);
    return this.counted(run);
  }

  private async runReplace(req: { orderId: string; symbol: string; qty: number; limitPrice?: number; stopPrice?: number; clientOrderId?: string; reason: string; timeoutMs?: number }, given?: { positions: Position[]; open: Order[]; atMs: number; maxAgeMs?: number }, time?: GateReadTimer): Promise<ReplaceResult> {
    let v: { positions: Position[]; open: Order[] };
    try {
      v = given && this.nowMs() - given.atMs < Math.min(given.maxAgeMs ?? VIEW_MAX_AGE_MS, 10_000) ? given : await this.read(time);
    } catch (err) {
      this.invalidate();
      return { status: "error", reason: `could not read the position to check the replace: ${(err as Error).message.slice(0, 120)}`, unclear: false, notSent: true };
    }
    const held = v.positions.find((p) => p.symbol === req.symbol)?.qty ?? 0;
    // Michael's item 3 of 2026-12-04 (about 9:40 AM CT): "the gate's plain order change (replace) also refuses a quantity that isn't a valid
    // number. Only that check; no held-shares check on the trailing raise." The quantity is not sent to Alpaca (a replace keeps the order's
    // own); it is what the check below compares. A quantity that is not finite (NaN or infinity: what "not a valid number" means, as for
    // the sell; Michael confirmed it on 2026-12-04, about 3:35 PM CT) was mostly refused by that check already ("named, held"), but an infinite quantity against a position reported as infinite
    // shares could pass its first clause. It is now refused here first, with `invalidQty` in the row and an alert of the same kind as the
    // sell's, under the same one per symbol every 10 minutes (the alert kept by Michael, 2026-12-04, about 10:25 AM CT: "keep the alert for
    // an order change refused for an invalid quantity, as built."; the other replace refusals still send none). The trailing stop's raise is unchanged.
    if (!Number.isFinite(req.qty)) {
      const raw = String(req.qty);
      const reason = `refused a replace for ${req.symbol} (${reasonShown(req.reason)}): the quantity is not a valid number (${invalidShown(raw)}), so it cannot be checked`;
      const alerted = this.alertInvalidFreeCount(req.symbol, `**Michael: ${reason}.** Nothing was sent. This points to a fault in the shares the order change named; check the order at Alpaca.`);
      this.d.log?.("replace_refused", { symbol: req.symbol, orderId: req.orderId, qty: null, held, reason: req.reason, invalidQty: raw, alerted });
      this.invalidate();
      return { status: "refused", reason };
    }
    const why = replaceWhyNot(v, req);
    if (why) {
      this.d.log?.("replace_refused", { symbol: req.symbol, orderId: req.orderId, qty: req.qty, held, reason: req.reason, why });
      this.invalidate();
      return { status: "refused", reason: `refused a replace for ${req.symbol} (${reasonShown(req.reason)}): ${why}` };
    }
    try {
      const order = await this.d.broker.replaceOrder(req.orderId, { ...(req.limitPrice !== undefined ? { limitPrice: req.limitPrice } : {}), ...(req.stopPrice !== undefined ? { stopPrice: req.stopPrice } : {}), ...(req.clientOrderId !== undefined ? { clientOrderId: req.clientOrderId } : {}) }, req.timeoutMs);
      return { status: "sent", order };
    } catch (err) {
      this.invalidate();
      return this.replaceFailed(err);
    }
  }

  // Close-out speed, option A (Michael's item a of 2026-12-07, night: "up to 4 replaces at once in a bounded lane that never gets in the way
  // of a sell's check"; CC's readings A1 to A3). The moved take-profit's replace, OUTSIDE the one-at-a-time queue: it never waits in, holds
  // or occupies that queue, so no sell's check waits behind it, and up to MOVE_PARALLEL may be in the lane at once (one more is held, not
  // sent). A replace sends no quantity (Alpaca keeps the order's own), so it adds no shares to what is sold. The check is today's replace
  // check (a valid quantity, no more than held, the order a sell of that symbol for those shares) against the CALLER's read only: the lane
  // never reads the broker itself and never touches the queue's kept read or its memory of sells sent (a sell's count depends on both), so a
  // read older than `maxAgeMs` holds the replace (not sent; before option A the queue read afresh then). The one wait: a trailing raise whose
  // replace is being sent (a raise replaces the same bracket's stop), until its answer, bounded by the raise's own time limit; a raise still
  // reading is dropped, as for any sell. Then `beforeSend` (the caller's last checks: the send window, the request budget's room, a stop
  // after a 429 or an unclear answer) is asked, and nothing is awaited between it and the request. `onSend` is told the moment the request
  // goes out and how many of the lane's requests are then in flight, this one included. One request, never retried here or in the client.
  async replaceInLane(
    req: { orderId: string; symbol: string; qty: number; limitPrice: number; clientOrderId?: string; reason: string; timeoutMs: number; raiseSale?: RaiseSale; groupId?: string },
    given: { positions: Position[]; open: Order[]; atMs: number; maxAgeMs?: number },
    opts: { beforeSend?: () => string | null; onSend?: (x: { atMs: number; inFlight: number }) => void } = {},
  ): Promise<LaneReplaceResult> {
    if (this.laneBusy >= MOVE_PARALLEL) return { status: "held", why: `${MOVE_PARALLEL} replaces already in the lane` };
    this.laneBusy++;
    try {
      const r = this.raising;
      // Group 1, round 1 note (a record and allowance correction only): one raise's wait is counted once for a sale, however many of that
      // sale's lane replaces wait for the same raise (up to MOVE_PARALLEL enter in one tick; a later one waits for part of the same span).
      // The first is counted and reported as before (`behindRaise`: its `stop_raise_wait` row, and the sale's `waitedMs`, which sets what is
      // left of the sale's one second of raise waits); the others report and count nothing. Every replace still waits for the raise's answer.
      const again = r !== null && r.phase === "sending" && req.raiseSale !== undefined && (this.laneRaiseCounted.get(r)?.has(req.raiseSale) ?? false);
      const behind = again ? null : this.behindRaise(req.reason, req.symbol, req.raiseSale);
      if (behind && r && req.raiseSale) {
        const seen = this.laneRaiseCounted.get(r) ?? new WeakSet<RaiseSale>();
        seen.add(req.raiseSale);
        this.laneRaiseCounted.set(r, seen);
      }
      if (r && r.phase === "sending") await r.settled;
      behind?.();
      const held = given.positions.find((p) => p.symbol === req.symbol)?.qty ?? 0;
      // Michael's item 3 of 2026-12-04 (about 9:40 AM CT), as in runReplace: a quantity that is not a valid number is refused, with the row
      // and the alert.
      if (!Number.isFinite(req.qty)) {
        const raw = String(req.qty);
        const reason = `refused a replace for ${req.symbol} (${reasonShown(req.reason)}): the quantity is not a valid number (${invalidShown(raw)}), so it cannot be checked`;
        const alerted = this.alertInvalidFreeCount(req.symbol, `**Michael: ${reason}.** Nothing was sent. This points to a fault in the shares the order change named; check the order at Alpaca.`);
        this.d.log?.("replace_refused", { symbol: req.symbol, orderId: req.orderId, qty: null, held, reason: req.reason, invalidQty: raw, alerted });
        return { status: "refused", reason };
      }
      const maxAge = Math.min(given.maxAgeMs ?? VIEW_MAX_AGE_MS, 10_000);
      if (!(this.nowMs() - given.atMs < maxAge)) return { status: "held", why: `the sale's read is over ${maxAge} ms old` };
      const why = replaceWhyNot(given, req);
      if (why) {
        this.d.log?.("replace_refused", { symbol: req.symbol, orderId: req.orderId, qty: req.qty, held, reason: req.reason, why });
        return { status: "refused", reason: `refused a replace for ${req.symbol} (${reasonShown(req.reason)}): ${why}` };
      }
      const stop = opts.beforeSend?.() ?? null;
      if (stop) return { status: "held", why: stop };
      // From here to the request nothing is awaited. `onSend` throwing stops this replace before anything is sent (the throw reaches the
      // caller, as before option A when the move's own preparation threw).
      const t = this.nowMs();
      opts.onSend?.({ atMs: t, inFlight: this.laneInFlight + 1 });
      this.pruneLane(t);
      const entry = { symbol: req.symbol, qty: req.qty, ids: new Set([req.orderId]), groupId: req.groupId ?? null, endAt: null as number | null };
      this.laneReplaces.push(entry);
      this.laneInFlight++;
      try {
        const order = await this.d.broker.replaceOrder(req.orderId, { limitPrice: req.limitPrice, ...(req.clientOrderId !== undefined ? { clientOrderId: req.clientOrderId } : {}) }, req.timeoutMs);
        entry.ids.add(order.id);
        for (const l of flattenLegs(order)) entry.ids.add(l.id);
        return { status: "sent", order };
      } catch (err) {
        return this.replaceFailed(err);
      } finally {
        entry.endAt = this.nowMs();
        this.laneInFlight--;
      }
    } finally {
      this.laneBusy--;
    }
  }

  // The lane's memory is kept only while a read could still be judged against it: a read in use is never more than VIEW_MAX_AGE_MS old.
  private pruneLane(t: number): void {
    for (let i = this.laneReplaces.length - 1; i >= 0; i--) {
      const e = this.laneReplaces[i]!;
      if (e.endAt !== null && e.endAt < t - VIEW_MAX_AGE_MS - 1_000) this.laneReplaces.splice(i, 1);
    }
  }

  // CC's reading A1 (for Michael to confirm): the shares a sell's check adds as open for a symbol because of the lane. A replace counts when
  // its request was in flight as the read began (sent and not answered before `v.at`, the moment just before the open orders were read; an
  // answer in the same millisecond as `v.at` counts as after it, since the clock cannot order the two) and
  // the read shows none of its orders open: neither the old order (pending replace), nor the new one, nor any order of its bracket (an
  // order listed counts by itself, as always). Then its whole quantity is added. It never lowers the count, so it can only make a sell
  // smaller or refused, never larger; a read begun after the answer shows Alpaca's own state and nothing is added.
  private laneOpenFor(symbol: string, v: { open: Order[]; at: number }, notCounted?: (id: string) => boolean): number {
    let add = 0;
    for (const e of this.laneReplaces) {
      if (e.symbol !== symbol) continue;
      if (e.endAt !== null && !(v.at <= e.endAt)) continue; // a read begun in the same millisecond as the answer may not show it: counted
      const listed = v.open.some((o) => [o, ...flattenLegs(o)].some((x) => x.symbol === symbol && x.side === "sell" && OPEN_STATUSES.has(x.status) && !(notCounted?.(x.id) ?? false) && (e.ids.has(x.id) || (x.replaces !== null && x.replaces !== undefined && e.ids.has(x.replaces)) || (e.groupId !== null && x.groupId === e.groupId))));
      if (!listed) add += e.qty;
    }
    return add;
  }

  // A raise's one replace, never retried here or in the client. The gate's kept view is untouched (a replace adds no shares).
  private async sendRaise(orderId: string, change: { stopPrice: number; clientOrderId: string }, timeoutMs: number): Promise<ReplaceResult> {
    try {
      const order = await this.d.broker.replaceOrder(orderId, change, timeoutMs);
      return { status: "sent", order };
    } catch (err) {
      return this.replaceFailed(err);
    }
  }

  private replaceFailed(err: unknown): ReplaceResult {
    const status = err instanceof AlpacaError ? err.status : undefined;
    const notSent = status === 0;
    const unclear = !notSent && (status === undefined || status >= 500);
    // Option P's record (CC's reading P4): a refusal by Alpaca (a 4xx) keeps Alpaca's whole answer text (the response body, else the whole
    // message), not shortened; `reason` stays shortened as before.
    let alpacaText: string | undefined;
    if (status !== undefined && status >= 400 && status < 500) {
      const body = err instanceof AlpacaError && typeof err.body === "string" && err.body.length > 0 ? err.body : (err as Error).message;
      alpacaText = String(body).slice(0, MOVE_ALPACA_TEXT_MAX);
    }
    return { status: "error", reason: (err as Error).message.slice(0, 200), ...(status !== undefined ? { httpStatus: status } : {}), unclear, ...(notSent ? { notSent: true as const } : {}), ...(alpacaText !== undefined ? { alpacaText } : {}) };
  }

  // True when the next sell will first read the broker again (2 requests: open orders, then positions). The loss stop's retry
  // counts those reads against its request budget.
  needsRead(): boolean {
    return !(this.view && this.nowMs() - this.view.at < VIEW_MAX_AGE_MS);
  }

  // Forget the last read (the liquidator calls this after its cancels, so the next sell checks the world as it is now).
  invalidate(): void {
    this.view = null;
    this.viewGen++;
  }

  // What the gate checks sells against: open orders and positions as the broker shows them (read again if the last read is
  // more than a second old). The loss stop's retry uses it to decide what is still unsold, so it checks against the same view.
  look(time?: GateReadTimer): Promise<{ positions: Position[]; open: Order[] }> {
    return this.read(time); // `time`: records only (entry 233)
  }

  // `at`: this gate's clock just before the open orders were read (the positions are read after them).
  private async read(time?: GateReadTimer): Promise<{ positions: Position[]; open: Order[]; at: number }> {
    const t = this.nowMs();
    if (this.view && t - this.view.at < VIEW_MAX_AGE_MS) return this.view;
    const gen = this.viewGen;
    const seq = ++this.readSeq;
    // Open orders FIRST, then positions: a sell that fills between the two reads then shows up in both (the shares gone
    // from the position AND the sell still counted as open), so the gate errs toward refusing, never toward overselling.
    // Item 1 of 2026-11-21 (logging only): a sale's timer, when given, times each of the two reads; it changes nothing they return or throw.
    const readOpen = () => this.d.broker.listOrdersPaged("open", FAR_PAST, 5, "the safety check before each sale");
    const readPositions = () => this.d.broker.listPositions();
    const listed = time ? await time("openOrders", readOpen, (l) => l.pages) : await readOpen();
    if (!listed.complete) throw new Error("the list of open orders is longer than I can read, so I cannot count the sells already open");
    const positions = time ? await time("positions", readPositions) : await readPositions();
    const v = { positions, open: listed.orders, at: t };
    if (gen === this.viewGen && seq > this.keptSeq) {
      this.view = v;
      this.keptSeq = seq;
    }
    // A sell sent clearly before this read is now part of what the broker shows.
    this.sent = this.sent.filter((x) => x.at + SEEN_MARGIN_MS > t);
    return v;
  }

  // Michael's item 3 of 2026-12-04 and his choice of about 7:35 AM CT ("Add where the sale stops"): a sale that stops before the gate because
  // Alpaca's free count for the symbol is not a valid number (the selling step of every sale through the Liquidator, and the daily loss
  // stop's retry) writes an `invalid_free_count` row and alerts Michael here, the same alert as the gate's own refusal. Logging and the
  // alert only: which sells are sent, and their size, do not change. Never throws.
  noteInvalidFreeCount(where: "selling step" | "loss stop retry", symbol: string, value: number, reason: string, round?: number): void {
    try {
      const raw = String(value);
      const alerted = this.alertInvalidFreeCount(symbol, `**Michael: Alpaca's free count for ${symbol} is not a valid number (${invalidShown(raw)}), so I did not sell ${symbol} (${reasonShown(reason)}).** No sell of ${symbol} goes out until Alpaca reports a valid free count. Check the position at Alpaca.`);
      this.d.log?.("invalid_free_count", { symbol, where, reason, invalidFreeCount: raw, alerted, ...(round !== undefined ? { round } : {}) });
    } catch {
      // logging only
    }
  }

  // At most one alert per symbol every INVALID_FREE_COUNT_ALERT_GAP_MS, whichever path saw the invalid number (Michael's "At most one
  // alert per stock every 10 minutes: OK", 2026-12-04, about 8:50 AM CT). The 10 minutes start only when Discord answers that the post
  // succeeded (his ruling of the same time). While a post is waiting for its answer no second one is sent for that symbol (Michael,
  // 2026-12-04, about 9:40 AM CT: "One post waiting at a time per stock: fine"; at most 10 minutes, then a stuck post no longer holds the
  // next alert back, the builder's limit). A failed post (Discord answered no, or the post threw) lets the next alert for that symbol go
  // after a wait that doubles with each failure in a row: 30 s, 60 s, then 2 minutes at most (Michael, same time: "keep the backoff (my
  // retry rule), starting at 30 seconds and doubling, but capped at 2 minutes instead of 10"; the loss stop's retry comes round every 5 to
  // 30 s). The count of failures starts again once an entry is pruned, 10 quiet minutes past its wait. Not awaited:
  // Discord's own rate limit must never hold up a sale. The row's `alerted` says the alert was handed to Discord, not that it was delivered.
  private alertInvalidFreeCount(symbol: string, text: string): boolean {
    const t = this.nowMs();
    for (const [s, e] of this.invalidAlertAt) if (t - e.until >= INVALID_FREE_COUNT_ALERT_GAP_MS) this.invalidAlertAt.delete(s);
    const prev = this.invalidAlertAt.get(symbol);
    if (prev && t < prev.until) return false;
    const seq = ++this.invalidAlertSeq;
    const failures = prev?.failures ?? 0;
    this.invalidAlertAt.set(symbol, { until: t + INVALID_FREE_COUNT_ALERT_GAP_MS, failures, seq });
    const answered = (ok: boolean) => {
      try {
        const e = this.invalidAlertAt.get(symbol);
        if (!e || e.seq !== seq) return; // a later try owns the entry now
        const at = this.nowMs();
        if (ok) this.invalidAlertAt.set(symbol, { until: at + INVALID_FREE_COUNT_ALERT_GAP_MS, failures: 0, seq });
        else this.invalidAlertAt.set(symbol, { until: at + invalidAlertRetryMs(failures + 1), failures: failures + 1, seq });
      } catch {
        // logging only
      }
    };
    let post: Promise<boolean>;
    try {
      post = this.d.say("alerts", text, { mentionOwner: true });
    } catch {
      answered(false);
      return true;
    }
    void Promise.resolve(post).then((ok) => answered(ok === true), () => answered(false));
    return true;
  }

  private async run(req: { symbol: string; qty: number; clientOrderId: string; reason: string; stopPrice?: number; takeProfitPrice?: number; ended?: EndedLookup; lastCheck?: () => Promise<string | null> }, time?: GateReadTimer): Promise<SellResult> {
    let v: { positions: Position[]; open: Order[]; at: number };
    try {
      v = await this.read(time);
    } catch (err) {
      this.invalidate();
      return { status: "error", reason: `could not read the position to check the sell: ${(err as Error).message.slice(0, 120)}`, notSent: true };
    }
    const pos = v.positions.find((p) => p.symbol === req.symbol);
    const held = pos?.qty ?? 0;
    // Michael's item 4 of 2026-12-04 (about 8:50 AM CT): "the sell gate refuses a sell quantity that is not a valid number (same row and
    // alert as item 3)". A quantity that is not a finite number (NaN, or plus or minus infinity: what "not a valid number" means, as
    // Michael confirmed on 2026-12-04, about 3:35 PM CT) was already refused by the count below, but under the short-sale row and alert, with one exception
    // (group 1's review): an infinite quantity against a position Alpaca reported as infinite shares with no free count passed the count and
    // was sent to Alpaca. It is now refused here first, with its own row (`invalidQty`) and an alert of the same kind with its own text, held to the same one per symbol every
    // 10 minutes. Zero and negative quantities are finite, so they keep the count's refusal, as before.
    if (!Number.isFinite(req.qty)) {
      const raw = String(req.qty);
      const reason = `refused a sell of ${req.symbol} (${reasonShown(req.reason)}): the sell quantity is not a valid number (${invalidShown(raw)}), so it cannot be checked`;
      // No `open` or `unseen` in this row: the refusal comes before any count. `qty` is null (JSON has no NaN); `invalidQty` keeps it as text.
      const alerted = this.alertInvalidFreeCount(req.symbol, `**Michael: ${reason}.** Nothing was sent. This points to a fault in how the sale was sized; check the position at Alpaca.`);
      this.d.log?.("sell_refused", { symbol: req.symbol, qty: null, held, reason: req.reason, invalidQty: raw, alerted });
      this.invalidate(); // look again next time
      return { status: "refused", reason };
    }
    // Michael's item 3 of 2026-12-04 (about 7:20 AM CT): "the sell gate refuses any sell when Alpaca's free count is not a valid number (no
    // fall-through to Alpaca's refusal), with a log row and an alert." A free count Alpaca sent that is not a finite number (NaN, or plus
    // or minus infinity) refuses every sell of the symbol, before any count; a missing free count (null, not reported) keeps the check by
    // the count below, as before.
    if (pos && pos.qtyAvailable != null && !Number.isFinite(pos.qtyAvailable)) {
      const raw = String(pos.qtyAvailable);
      const reason = `refused a sell of ${req.qty} ${req.symbol} (${reasonShown(req.reason)}): Alpaca's free count for ${req.symbol} is not a valid number (${invalidShown(raw)}), so no sell of it can be checked`;
      // No `open` or `unseen` in this row: the refusal comes before any count.
      const alerted = this.alertInvalidFreeCount(req.symbol, `**Michael: ${reason}.** Every sell of ${req.symbol} is refused until Alpaca reports a valid free count. Nothing was sent.`);
      this.d.log?.("sell_refused", { symbol: req.symbol, qty: req.qty, held, reason: req.reason, invalidFreeCount: raw, alerted });
      this.invalidate(); // look again next time
      return { status: "refused", reason };
    }
    // The close-out fix (2026-12-03, night): a whole-account market sell leaves out orders reported ended before this read began.
    const notCounted = endedNotCounted(req.ended, pos, v.at);
    // Close-out speed, option A (Michael's item a of 2026-12-07, night; CC's reading A1): a moved take-profit's replace in flight in the lane
    // when this read began, whose order (the old one, the new one, or its bracket) the read does not show open, still counts as open for its
    // shares, so this check never counts fewer shares open than are really open for sale. Zero when no replace was in flight.
    const laneOpen = this.laneOpenFor(req.symbol, v, notCounted);
    const openListed = openSellQty(v.open, req.symbol, notCounted);
    const open = openListed + laneOpen;
    const unseen = this.sent.filter((x) => x.symbol === req.symbol && x.at >= v.at).reduce((n, x) => n + x.qty, 0);
    const byCount = held - open - unseen;
    const free = pos?.qtyAvailable != null ? Math.min(byCount, pos.qtyAvailable - unseen) : byCount;
    if (!(req.qty > 0) || req.qty > free + EPS) {
      // The close-out fix (logging only): `open` is always the figure on Alpaca's list as it came (as before the fix). When this check left
      // any order out because the live updates had reported it ended (`openCounted`, the listed orders the check counted, is below it, or
      // an order is named), the row adds `openCounted` and the orders, and the alert says how many listed orders were left out. The check
      // itself used `openCounted` (or `open`, when nothing was left out) plus `laneOpen` (option A: lane replaces in flight whose orders the
      // read did not show; in the row only when above 0) plus `unseen`, as the alert's "N already being sold" does.
      const left = notCounted ? notCountedSells(v.open, req.symbol, req.ended, notCounted, v.at) : [];
      let listed = openListed;
      try {
        if (notCounted) listed = openSellQty(v.open, req.symbol);
      } catch {
        listed = openListed;
      }
      const leftOutAny = left.length > 0 || listed > openListed + EPS;
      const leftNote = !leftOutAny ? "" : left.length > 0 ? ` (${left.length} more order${left.length === 1 ? "" : "s"} Alpaca still listed, reported cancelled or filled, not counted)` : " (orders Alpaca still listed, reported cancelled or filled, not counted)";
      const reason = `refused a sell of ${req.qty} ${req.symbol} (${reasonShown(req.reason)}): ${held} held, ${open + unseen} already being sold${leftNote}, so ${Math.max(0, free)} can be sold`;
      this.d.log?.("sell_refused", { symbol: req.symbol, qty: req.qty, held, open: listed, unseen, reason: req.reason, ...(leftOutAny ? { openCounted: openListed, qtyAvailable: pos?.qtyAvailable ?? null, notCounted: left.slice(0, 5), notCountedMore: Math.max(0, left.length - 5) } : {}), ...(laneOpen > 0 ? { laneOpen } : {}) });
      this.invalidate(); // look again next time
      // Not awaited: Discord's own rate limit must never hold up the next sell, close-out sells included.
      void this.d.say("alerts", `**Michael: ${reason}.** A sell larger than the position would be a short sale, and this stack is long only. Nothing was sent.`, { mentionOwner: true }).catch(() => undefined);
      return { status: "refused", reason };
    }
    if (req.lastCheck) {
      const why = await req.lastCheck();
      if (why !== null) {
        this.d.log?.("sell_not_sent_market_closed", { symbol: req.symbol, qty: req.qty, reason: req.reason, why });
        return { status: "refused", reason: why, marketClosed: true };
      }
    }
    try {
      const order = await this.d.broker.submitSell({ symbol: req.symbol, qty: req.qty, clientOrderId: req.clientOrderId, ...(req.stopPrice !== undefined ? { stopPrice: req.stopPrice } : {}), ...(req.stopPrice !== undefined && req.takeProfitPrice !== undefined ? { takeProfitPrice: req.takeProfitPrice } : {}) });
      this.sent.push({ symbol: req.symbol, qty: req.qty, at: this.nowMs() });
      return { status: "sent", order };
    } catch (err) {
      const msg = (err as Error).message.slice(0, 200);
      this.invalidate();
      // Michael's item 2 of 2026-11-13 (afternoon): a fresh stop the order refused is logged once, by the sale (`fresh_stop_refused` or
      // `fresh_stop_unclear`), not also as a failed sale.
      if (req.stopPrice === undefined) this.d.log?.("sell_failed", { symbol: req.symbol, qty: req.qty, reason: req.reason, error: msg, status: err instanceof AlpacaError ? err.status : null });
      return { status: "error", reason: msg, httpStatus: err instanceof AlpacaError ? err.status : undefined };
    }
  }
}

// A replace's check (SellGate.replace and SellGate.raise): why this order may not be replaced, or null. The shares named are no more than the
// shares held, and the order, when the open list shows it, is a sell of that symbol for those shares.
function replaceWhyNot(v: { positions: Position[]; open: Order[] }, req: { orderId: string; symbol: string; qty: number }): string | null {
  const held = v.positions.find((p) => p.symbol === req.symbol)?.qty ?? 0;
  const target = v.open.flatMap((o) => [o, ...flattenLegs(o)]).find((x) => x.id === req.orderId);
  return !(req.qty > 0) || req.qty > held + EPS
    ? `${req.qty} ${req.symbol} named, ${held} held`
    : target && (target.side !== "sell" || target.symbol !== req.symbol)
      ? `the order is not a sell of ${req.symbol}`
      : target && Math.abs(remaining(target) - req.qty) > EPS
        ? `the order covers ${remaining(target)} shares, not ${req.qty}`
        : null;
}

// The trailing stop: the one second anything may wait because of a raise, in all (Michael: "the up-to-1 s wait for a safety sale during a raise"),
// counted on one clock from the first thing that waits (trail.ts).
export const RAISE_SALE_WAIT_MS = 1_000;
const RAISE_WAIT_STEP_MS = 50;
type RaiseOutcome = "in force" | "refused" | "not known";
// Everything one sale has waited because of raises so far (one clock a sale, whatever it waited for: a cancel report held, its own wait, the gate).
export interface RaiseSale {
  waitedMs: number;
}
// Michael's answer A1 of 2026-11-30 (about 8:00 PM CT), option B: "When a raise Alpaca was holding settles during a running sale, the sale sends one
// more cancel of that stop by name. One cancel only, bounded and logged, through the existing sale path's limits; nothing else in the sale path
// changes." Only while this switch is on. Off (one line): no raise is watched and no request is made.
export const CANCEL_AFTER_SETTLE = { on: true };
// A raise not settled when a sale began. `settledStop`: once it has settled, the stop in force then (the new one; the old one when the raise did not
// take effect); null before, and when its outcome was never seen.
export interface PendingRaise {
  raise: string;
  symbol: string;
  oldId: string;
  settledStop(): { id: string; outcome: RaiseOutcome } | null;
}
export interface RaiseWatch extends PendingRaise {
  sent: boolean;
}
// The one cancel of a raise and sale: sent once, never again whatever the answer; logged with it. No wait.
export async function cancelAfterSettle(w: RaiseWatch, sale: string, broker: { cancelOrder(id: string): Promise<unknown> }, log: ((event: string, data?: Record<string, unknown>) => void) | undefined, nowMs: () => number): Promise<{ id: string; accepted: boolean } | null> {
  const x = w.sent ? null : w.settledStop();
  if (!x) return null;
  w.sent = true;
  const at = nowMs();
  let error: string | null = null;
  try {
    await broker.cancelOrder(x.id);
  } catch (err) {
    error = (err as Error).message.slice(0, 120);
  }
  log?.("stop_raise_cancel_after_settle", { raise: w.raise, sale, symbol: w.symbol, stopId: x.id, outcome: x.outcome, sentAt: new Date(at).toISOString(), accepted: error === null, error });
  return { id: x.id, accepted: error === null };
}
export interface RaiseWaits {
  pendingRaises?(symbols: ReadonlySet<string> | null): PendingRaise[];
  inFlight(symbols: ReadonlySet<string> | null): { symbol: string; leftMs: number; fromMs: number; settled: Promise<void>; outcome: () => RaiseOutcome | null } | null;
  unsettledIds(symbols: ReadonlySet<string> | null): string[];
  noteWait(w: { reason: string; where: "sale" | "sell gate" | "cancel report"; raiseSymbol: string; saleSymbol: string; startedAtMs: number; waitedMs: number; totalMs: number; outcome: RaiseOutcome | null }): void;
}
// Waits for a raise in flight on these symbols (null: any) to settle, at most what is left of its one second, in steps of 50 ms, and stores the
// wait. Nothing in flight, or nothing left: no wait.
export async function waitForRaise(d: RaiseWaits, symbols: ReadonlySet<string> | null, reason: string, sleep: (ms: number) => Promise<void>, nowMs: () => number, sale: RaiseSale): Promise<void> {
  const f = d.inFlight(symbols);
  if (!f) return;
  const from = nowMs();
  const leftMs = Math.min(f.leftMs, RAISE_SALE_WAIT_MS - sale.waitedMs); // what is left of the raise's second, and of this sale's
  if (!(leftMs > 0)) return;
  for (let i = 0; i < RAISE_SALE_WAIT_MS / RAISE_WAIT_STEP_MS && f.outcome() === null && nowMs() - from < leftMs; i++) await Promise.race([f.settled, Promise.resolve().then(() => sleep(Math.min(RAISE_WAIT_STEP_MS, leftMs - (nowMs() - from))))]);
  const waitedMs = Math.max(0, nowMs() - from);
  sale.waitedMs += waitedMs;
  try {
    d.noteWait({ reason, where: "sale", raiseSymbol: f.symbol, saleSymbol: symbols ? [...symbols].join(",") : "whole account", startedAtMs: from, waitedMs, totalMs: sale.waitedMs, outcome: f.outcome() });
  } catch {
    /* logging only */
  }
}

// The clock read right before a sell of a late close-out try (LiquidateOptions.closeCheck): its time limit. A normal answer takes about 0.1 s.
export const CLOSE_CHECK_TIMEOUT_MS = 1_000;
// Michael's yes of 2026-12-22 (entry 230), word for word: "Once a sale has spent 2 seconds in total on clock checks, it uses the worker's own
// clock." The last check's own limit is cut to what is left of it, so one sale never waits longer than this on its checks.
export const CLOSE_CHECKS_TOTAL_MS = 2_000;

export interface LiquidateOptions {
  reason: string;
  tradeDate: string;
  // Michael's decision 2 of 2026-12-03 (logging only): keep what each look of the wait saw (CloseoutChecks). Set only by the close-out.
  recordCloseoutLooks?: boolean;
  // Only these symbols (an unprotected position). Without it: every position, and every open order.
  only?: string[];
  maxRounds?: number;
  waitCancelMs?: number;
  // Release A, fix 1: order ids to cancel first in an `only` sale (a filled bracket's exit legs, which Alpaca's open list may
  // not show). An answer that the order is already filled or cancelled is not a failure.
  cancelIds?: string[];
  // Michael's decision 1 of 2026-11-17 (the cheap stuck retry, CHEAP_RETRY in risk.ts): one read of open orders then positions through the
  // sell gate, reused for every look in the round; the gate's sell reuses it while it is under a second old (VIEW_MAX_AGE_MS). Honoured only
  // for a one-symbol sale with nothing to cancel.
  cheap?: boolean;
  // Ruling B (group 1, round 2 of the night release), set only for a fresh stop that hit the 15 second limit: if a cancel this round is
  // not accepted, the attempt ends at once (no waiting and polling for a cancel that was not made); the order sync tries again on the
  // stuck backoff within the shared request budget.
  endOnCancelFail?: boolean;
  // Release A, fix 2, set only by the close-out: from round 2 on, if every share still held is covered by a sell this stack
  // sent (client id cyrus-x-), stop and return those symbols as `working` instead of waiting out the remaining rounds.
  returnWhenOnlyOwnSells?: boolean;
  // The speed release, item 6 (Michael's approval of 2026-11-05): the daily loss stop's sale is marked `priority`. It is never held
  // behind a remainder sale: a sale marked `yieldToPriority` (the order sync's sales of one position left without a stop) that is
  // running or waiting while a priority sale is waiting or running stops at its next step and returns `yielded`, and the loss
  // stop's whole-account sale sells those shares as well. Before, the loss stop could wait about 20 seconds behind such a sale.
  priority?: boolean;
  yieldToPriority?: boolean;
  // The trailing stop: what the caller already waited for this sale because of raises (its own wait before the sale, a cancel report held).
  raiseSale?: RaiseSale;
  // Michael's decision 3 of 2026-11-06 (measurement only): told about each sell the moment Alpaca has accepted it (before any wait
  // for its fill), with its client id and that moment. It must not throw; an error in it is caught and ignored.
  onSellSent?: (s: { symbol: string; qty: number; clientOrderId: string; atMs: number }) => void;
  // Release 1 of 2026-11-09 (Michael's approval of part B, builds/c2-proposal-2026-11-09.md): a cleanup sale of ONE entry, with
  // `only`. Only `cancelIds` are cancelled (that entry's own exits), never any other order of the symbol, and at most `maxQty[symbol]`
  // shares are sold in this liquidation (that entry's own shares), so a newer position on the same symbol keeps its exits and its
  // shares. The wait after the cancels ends as soon as that many shares are free, and there is no wait when nothing was cancelled.
  ownEntryOnly?: { maxQty: Record<string, number> };
  // Part A, step 1: end the attempt after a round in which nothing was sold and every symbol still to sell was held with no open
  // order visible (Alpaca reports fewer shares free than held, and no open sell explains it). Those symbols are returned in
  // `hiddenHold`, so the caller can retry them later without holding up its other work.
  endWhenHiddenHold?: boolean;
  // A4 of the proposal of 2026-11-12 (Michael's approval), with `ownEntryOnly` only: instead of selling a symbol's remainder at market,
  // place one stop sell for it at this price (per symbol), once every share of it is free, and end the liquidation there. Only when the
  // entry's shares were the whole holding at the first look (with another position on the symbol, the remainder is sold at market, as
  // before). If Alpaca refuses the stop outright (an answer in the 400s other than 429, for example the price is already below the stop
  // price), the shares are sold at market in the same round, as before.
  protectWithStop?: Record<string, number>;
  // The exit pair (Michael's approval of 2026-11-21, exit-pair.ts), with `protectWithStop` for the same symbol: an exit pair (a limit at this
  // take-profit price and the stop at `protectWithStop`'s price, one OCO order) is placed instead of the plain stop. Answer 2: a definite
  // refusal of the pair -> the plain stop at once (its own client id); that refused too -> the market sale, as before; an unclear answer at
  // either step ends the chain (nothing more is sent on top). At most two orders are sent in this step before the market sale.
  protectWithPair?: Record<string, { takeProfitPrice: number }>;
  // Michael's decision 3 of 2026-11-30 (one exit pair per position, tried once): told just before the pair is handed to the sell gate, so a pair
  // whose answer is unclear counts as tried. It must not throw; an error in it is ignored.
  onPairAsk?: () => void;
  // Logging only: kept in the `fresh_stop_unclear` and `fresh_stop_refused` rows of this sale (a pair skipped because the entry had one).
  freshStopNote?: Record<string, unknown>;
  // The exit pair (group 1, round 1): client ids of pairs remembered broken (answer 3); never taken as a fresh stop holding the shares.
  notProtection?: string[];
  // Michael's decision 2 of 2026-11-23 (logging only), with `protectWithStop`: the caller's times for that symbol's fresh stop (when Alpaca
  // cancelled the old stop, when the stack learned it was gone, and how), copied into the fresh stop's `times` (FreshStopTimes). Never
  // changes what the sale does.
  protectTimes?: Record<string, { stopGoneAt: string | null; learnedAt: string | null; learnedBy: string | null }>;
  // Michael's decision 1 of 2026-11-24 (the SUNB false alert), with `ownEntryOnly` only: when the entry's shares are not free at the sale's
  // step and another order holds them or another bracket's stops cover the holding, its own remaining shares are recounted once in this sale
  // by its own id (one lookup; null when unknown). Only this recount can end the sale.
  ownRecount?: () => Promise<number | null>;
  // A5 of the proposal of 2026-11-12, with `ownEntryOnly` only: the entry filled as the stack's cancel reached Alpaca, and Alpaca cancels
  // its exits itself. Nothing is cancelled here; the sale waits (up to `waitCancelMs`) for Alpaca's cancel to free the shares. If they
  // never come free (Alpaca kept the exits), nothing is sold, no blocked sale is logged, and `exitsKept` lists the symbol.
  waitForAlpacaCancel?: boolean;
  // R1 (Michael's item b of 2026-12-07, night, r1.ts): set only by a close-out whose day switch is on (closeout.ts, worker.ts r1For). In the
  // move phase's fill wait, a move partly filled with no further piece for R1_GRACE_MS has its limit replaced once at the floor (the stop plus
  // 2 cents); `key` names the close-out, so each position gets at most one R1 replace in it. Unset: the move phase exactly as before.
  r1?: { key: string };
  // Michael's yes of 2026-12-29 (entry 244): this sale's fill wait may take extra time (FILL_WAIT_EXTRA_PIECE_MS in moved-take-profit.ts). Set only
  // by the worker for the first try of a scheduled close-out; `closeout` names it for the row. Unset: the 3 s wait and its cap exactly as before.
  extraFillWait?: { closeout: string };
  // Michael's answer 1 of 2026-12-22 (entry 226): "Clock check before close-out sales: yes, but only for tries that start within the last 5
  // minutes before the close, so regular close-outs aren't slowed." Set only by closeout.ts, for such a try. Alpaca's clock is then read once
  // more right before each market sell, in the sell gate, after the gate's own reads: one try, at most CLOSE_CHECK_TIMEOUT_MS, no retry. When it
  // says the market is closed, that sell is not sent and the whole sale ends there (no other sell, no further round). When it does not answer,
  // the worker's own clock decides against `closeAtMs`, for that sell and the rest of the sale, without asking again (so a silent clock costs one
  // time limit a sale, not one a sell): from the close on nothing is sent, before it the sell goes out. The same once the sale has spent
  // CLOSE_CHECKS_TOTAL_MS in total on these checks (entry 230: a clock that answers, but slowly). The moved
  // take-profits and the cancels are not checked again (each round reads the clock before them, as before).
  closeCheck?: { closeAtMs: number };
  // Michael's item c of 2026-12-07 ("The quick sale re-checks the held count right before it sells, for every single-position sale that
  // waited its turn"), with `ownEntryOnly` and one symbol in `only`: the entry's own shares are read again by its own id (`read`, one request:
  // the entry's filled quantity less what its exits sold, as the caller counted them for `maxQty`), once in the sale, at the selling step,
  // right before its first sell or fresh stop is asked of the sell gate. Made when `always` (the fast sale for lost exits) or when this sale
  // waited its turn in the one-at-a-time queue (another sale was running or waiting when it was asked). A number replaces `maxQty` for the
  // symbol, up or down; 0 ends the sale with nothing sent (`ownNoneLeft`); null, a throw or a value that is not a number keeps `maxQty`.
  // No loop and no retry. The sell gate still caps every sell (held less open sells and sells just sent, and Alpaca's free count). Stored
  // as `sale_recheck` (LiquidateResult.recheck). `entry`: the entry's client id, for the row.
  ownRecheck?: { always: boolean; entry: string; read: () => Promise<number | null> };
}

// Michael's item c of 2026-12-07 (stored as `sale_recheck`, one row a sale for which the re-check was due): why it was due, the queue wait
// (from the ask to the sale's turn), the count the sale was given (`earlier`), the re-read (`reread`; null when it failed or was unclear, or
// was not made), the count the sale was sized from (`used`), what came of it (`outcome`), when the re-read was asked and how long it took, and
// what the sale then sent (`sold`, market shares; `freshStopQty`, a fresh stop's shares).
export interface SaleRecheck {
  symbol: string;
  entry: string;
  reason: string;
  why: "quick sale" | "waited its turn" | "quick sale, waited its turn";
  queued: boolean;
  queueWaitMs: number;
  earlier: number;
  reread: number | null;
  used: number;
  outcome: "sized from the re-read" | "same as before" | "nothing left, no sale" | "re-read failed, earlier count kept" | "re-read unclear, earlier count kept" | "not re-read";
  notReadWhy?: string;
  readAt: string | null;
  readMs: number | null;
  error?: string;
  sold: number;
  freshStopQty: number;
}

// What a sale did and when (release A, fix 5: written to the close-out's run-log event).
// Michael's approval of 2026-11-21, item 1 (logging only): each read from Alpaca's trading interface made inside one sale (the clock, the
// positions, the open orders, a cancel's one lookup), with when it was asked for, how long it took to answer, and whether it answered.
// The time includes the Alpaca client's own retries of that read, if any; it adds no request and no wait. At most SALE_READS_STORED a sale,
// the rest counted in `readsMore` (the first 40 are kept, so the first step's reads always are). Read by the close-out's record
// (`closeout_result.timing.reads`). When the moved take-profit sends a replace, round 1 starts again from fresh reads and keeps its number,
// so the record then holds two sets of round 1 reads: the first step is the first three entries (round 1's clock, positions and open
// orders, each answered by `movePhaseStartedAt`), and a second round 1 clock read, asked at or after it, begins the set after the moves. Not included: the move step's stop lookup and quote read (market data), and the close-out's own reads outside the sale.
export interface SaleRead {
  what: "clock" | "positions" | "openOrders" | "orderLookup";
  round: number;
  at: string;
  ms: number;
  ok: boolean;
  // openOrders only: the pages of 500 read.
  pages?: number;
  // "gate": made by the sell gate to check a sell or a replace of this sale (otherwise by the sale itself).
  by?: "gate";
}
export const SALE_READS_STORED = 40;
// The sale's timer handed to the sell gate for the gate's own reads (open orders, then positions) before a sell or a replace; those are
// stored with `by: "gate"`.
export type GateReadTimer = <T>(what: "openOrders" | "positions", f: () => Promise<T>, pagesOf?: (v: T) => number) => Promise<T>;

// Michael's decision 2 of 2026-11-23 (logging only): "record for every fresh stop when the stack learned the old stop was gone, when it sent
// the new one, and when Alpaca accepted it, so cases like SNDK's 5.9 s can be judged against the 5-second rule." Stored on `fresh_stop`,
// `fresh_stop_unclear` and `fresh_stop_refused`. Every time is an ISO time on the worker's own clock except `stopGoneAt`, which is Alpaca's
// (its cancel of the old stop). `learnedAt`/`learnedBy`: the worker's first sight of the old stop gone, by Alpaca's live update (its arrival)
// or by the order sync (the start of the sync that first saw it, kept across a stuck try; after a restart, the new worker's first sync).
// The rest are THIS TRY's: `saleStartedAt`, when its sale began (its turn in the sale queue); `cancelsSentAt`/`cancelsAnsweredAt`, its
// cancels (for a remainder, the take-profit's rest), sent and answered, at most 3 each (a cancel that threw has no answer, so the two lists
// can differ in length); SNDK's 3.76 s on 2026-11-23 sat here. `askedAt`: when the sale asked the sell gate for the stop (the old
// `sentAtMs`); `sentAt`: an estimate of when the order went to Alpaca, the end of the gate's own timed reads after `askedAt` (the sale's
// reads with `by: "gate"`; equal to `askedAt` when none is recorded; it does not include a wait in the gate's queue or the client's own
// retries); `acceptedAt` (fresh_stop) or `answeredAt` (unclear, refused): the answer, after the client's own retries. `round`: the round.
export interface FreshStopTimes {
  stopGoneAt: string | null;
  learnedAt: string | null;
  learnedBy: string | null;
  saleStartedAt: string | null;
  cancelsSentAt: string[];
  cancelsAnsweredAt: string[];
  askedAt: string;
  sentAt: string;
  acceptedAt?: string;
  answeredAt?: string;
  round: number;
  // Builder's addition to Michael's approval of 2026-11-24 (evening), item 2 (logging only): in one position's own sale, how the round's
  // half-second pause after its cancels ended (cancel-seen.ts), and the time it really took on the worker's clock (whatever ended it).
  // Absent when the round that placed the stop did not pause.
  pause?: { ms: number; endedBy: PauseEnd };
}

// Michael's decision 2 of 2026-11-25 (logging only): "the missing-exit sale records its checks (logging only), so cases like AMBA-57 can be
// split." In one position's own sale (`ownEntryOnly`), what each look showed and how long each wait took, beside the timed reads (SaleRead):
//   - `looks`: each look of the wait for the shares to come free (`by: "wait"`: the open orders, then the positions) and the positions read
//     before the sale's step (`by: "step"`), with when it was asked (`at`) and how long the reads took (`openMs`, `positionsMs`; null when
//     not made), and what it showed for the symbol: shares held, Alpaca's free count (`qtyAvailable`), shares open sells hold (`openSellQty`)
//     and those sells (at most 3: the first 8 characters of the id, type, status, shares, filled), what the sale counted free (`free`) and
//     still its own to sell (`left`), and whether the wait went on (`holding`; null for a step read);
//   - `pauses`: each round's pause after its cancels (the worker's clock: its start, the time it took, how it ended, cancel-seen.ts);
//   - `polls`: each poll's wait (asked, counted toward the waiting limit, and the time it really took);
//   - `sales`: each market sale asked of the sell gate (its shares, when asked and answered, and the gate's answer).
// At most SALE_LOOKS_STORED looks and polls are kept (the rest counted in `looksMore`, `pollsMore`), SALE_SALES_STORED sales. Recording
// never throws and adds no request, no wait and no step: what the sale sends, and when, is unchanged.
export interface SaleLook {
  round: number;
  by: "wait" | "step";
  at: string;
  openMs: number | null;
  positionsMs: number | null;
  ok: boolean;
  held: number | null;
  qtyAvailable: number | null;
  openSellQty: number | null;
  openSells?: Array<{ id: string; type: string; status: string; qty: number; filledQty: number }>;
  free: number | null;
  left: number | null;
  holding: boolean | null;
}
export interface SaleChecks {
  rounds: number;
  looks: SaleLook[];
  looksMore: number;
  pauses: Array<{ round: number; at: string; ms: number; endedBy: PauseEnd }>;
  polls: Array<{ round: number; at: string; askedMs: number; countedMs: number; ms: number }>;
  pollsMore: number;
  sales: Array<{ round: number; qty: number; askedAt: string; answeredAt: string; status: string }>;
}
export const SALE_LOOKS_STORED = 40;
export const SALE_SALES_STORED = 10;

// Michael's decision 2 of 2026-12-03 (about 12:30 PM CT; builds/build-c2-log.md, "Michael's decisions on close-out scoring and the close-out's
// checks"): "the close-out stores what each of its checks saw (open orders, free shares, positions, with times), logging only, like
// missing-exit sales." With `recordCloseoutLooks` (set only by the close-out, closeout.ts), the sale keeps one account-wide entry per look
// of its wait for the shares to come free (`by: "wait"`, the open orders then the positions; `blind: true` for the look made before the
// plain half second, whose answer the wait does not act on; `ok: false` for a look whose reads failed) and one per positions read before
// its selling step (`by: "step"`, beside the open orders of the wait's last look), each with when it was asked (`at`) and how long its
// reads took (`openMs`, `positionsMs`; null when not made), and what it showed for each half of the wait's test: the open sells Alpaca
// still listed for the symbols the wait tests (the round's positions: `openSells`, the first 8 characters of the id, the symbol, type,
// status, shares, filled) and the positions whose free count was below the shares held (`notFree`: the symbol, shares, Alpaca's
// `qtyAvailable`), with the positions and shares held; `heldBy`, which half of the wait's own test was true at this look, computed from
// the same expressions the loop uses (`openList`: an open sell for one of the round's symbols; `freeCount`: a position whose free count
// is below its shares; null when not read); whether the wait's counted time had reached its limit at this look (`timedOut`, the loop's
// own `waited >= waitMs`; null for a blind look, a failed look and a step read); and whether the wait went on (`holding`; null for a
// blind look, a failed look and a step read). `holding: false` with both halves false is a look that found the shares free;
// `holding: false` with `timedOut` true and a half still true is a wait that ran out its time (a look with both halves false found
// the shares free whatever `timedOut` says). A step look's `heldBy.openList` comes from the wait's last open orders, not a new read.
// Each poll's wait as in SaleChecks.
// The close-out fix (Michael's approval of 2026-12-03, night, item 4): `openSells` stays Alpaca's list as it came; an order in it that the
// live updates had reported cancelled or filled (by exact id) before the cutoff, for a symbol whose position is in that look's positions
// read with a free count from Alpaca, carries `reported` ("canceled" or "fill") and is not counted. The cutoff is the look's `at` (asked
// before its open orders, then its positions, were read); for a step look it is the step's own positions read (`at`), beside the wait's last
// open orders, so a step look can leave out an order the wait's last look still counted. An order reported for a symbol with no position or
// no free count in that read is counted and carries no `reported`. `heldBy.openList` is the test with those orders left out;
// `heldBy.openListAsListed` (present only in a whole-account sale) is the same test on the list as it came (what the wait tested before the
// fix). They differ only when a report was used. Only non-blind `by: "wait"` looks are the wait's own test; a blind look and a step look are
// recorded the same way but the wait does not act on them.
// Kept: the first CLOSEOUT_LOOKS_FIRST looks in `looks` and the latest CLOSEOUT_LOOKS_LAST after them in `lastLooks` (those between
// counted in `looksMore`), so a long close-out keeps its start and its end; at most CLOSEOUT_POLLS_STORED polls (the rest in
// `pollsMore`); CLOSEOUT_LOOK_ITEMS_STORED open sells and positions per look (the rest counted in `openSellsMore`, `notFreeMore`).
// Recording never throws and adds no request, no wait and no step: what the sale sends, and when, is unchanged.
export interface CloseoutLook {
  round: number;
  by: "wait" | "step";
  at: string;
  openMs: number | null;
  positionsMs: number | null;
  ok: boolean;
  blind?: true;
  positions: number | null;
  shares: number | null;
  openSells: Array<{ id: string; symbol: string; type: string; status: string; qty: number; filledQty: number; reported?: EndedEvent }> | null;
  openSellsMore: number;
  notFree: Array<{ symbol: string; qty: number; qtyAvailable: number }> | null;
  notFreeMore: number;
  heldBy: { openList: boolean | null; openListAsListed?: boolean | null; freeCount: boolean | null };
  timedOut: boolean | null;
  holding: boolean | null;
}
export interface CloseoutChecks {
  rounds: number;
  looks: CloseoutLook[];
  lastLooks: CloseoutLook[];
  looksMore: number;
  polls: Array<{ round: number; at: string; askedMs: number; countedMs: number; ms: number }>;
  pollsMore: number;
}
export const CLOSEOUT_LOOKS_FIRST = 12;
export const CLOSEOUT_LOOKS_LAST = 12;
export const CLOSEOUT_POLLS_STORED = 48;
export const CLOSEOUT_LOOK_ITEMS_STORED = 20;

export interface LiquidateSteps {
  cancelsSentAt: string[];
  cancelsAnsweredAt: string[];
  sells: Array<{ symbol: string; qty: number; at: string }>;
  // The moved take-profit (2026-11-18): each replace sent, with Alpaca's answer (accepted or not).
  replaces?: Array<{ symbol: string; at: string; accepted: boolean }>;
}

export interface LiquidateResult {
  flat: boolean;
  remaining: string[];
  sold: Array<{ symbol: string; qty: number }>;
  errors: string[];
  // Only with returnWhenOnlyOwnSells: the symbols still held whose every share is covered by a working sell of ours.
  working?: string[];
  // The short-position check, fix 2 (Michael, 2026-12-17): the shorts (negative counts) this sale's latest positions read showed, with
  // their signed counts, so the close-out and the loss stop can say so. Absent when that read showed none (or no read was made).
  shorts?: Array<{ symbol: string; qty: number }>;
  steps?: LiquidateSteps;
  // Michael's decision B of 2026-11-19 (logging only): when this sale began (its turn in the one-at-a-time sale queue came, before its
  // first read) and when its move step began (the moved take-profit's phase; absent when no move phase ran). Read by the close-out's record.
  startedAt?: string;
  movePhaseStartedAt?: string;
  // Michael's approval of 2026-11-21, item 1 (logging only): the sale's reads from Alpaca (SaleRead), and how many more were not kept.
  reads?: SaleRead[];
  readsMore?: number;
  // Michael's decision 2 of 2026-11-25 (logging only), with `ownEntryOnly` only: what the sale's looks showed and its waits (SaleChecks).
  checks?: SaleChecks;
  // Michael's decision 2 of 2026-12-03 (logging only), with `recordCloseoutLooks` only: what each look of the close-out's sale saw (CloseoutChecks).
  closeoutChecks?: CloseoutChecks;
  // Only with yieldToPriority: the sale stopped early because the daily loss stop's sale goes first, or (with `ownEntryOnly`) it stood
  // aside at its turn, before any request (`stoodAside`): a sale of the whole account was asked for ("whole account"), or a close-out step
  // owns selling or the close-out time has come ("close-out").
  yielded?: boolean;
  stoodAside?: "whole account" | "close-out";
  // Only with endWhenHiddenHold: the symbols held with no open order visible when the attempt ended early (part A, step 1).
  hiddenHold?: string[];
  // Ruling B (group 1, round 2 of the night release): a cancel this sale sent was not accepted (an error from Alpaca or no answer).
  cancelFailed?: boolean;
  // Group 2, round 4 of the night release (read by the caller's log and alert): the order ids this sale sent a cancel for in an `only` sale
  // (`cancelsTried`), and those Alpaca answered without an error (`cancelsAccepted`; "already filled or cancelled" counts as answered).
  cancelsTried?: string[];
  cancelsAccepted?: string[];
  // Group 2, round 4 of the night release (reported only, nothing here acts on it): at the last round's look, a fresh stop of ours
  // (cyrus-p-) still open that holds the shares of a symbol this sale could not sell, and that this sale was cancelling (named in
  // `cancelIds`) or that shows pending cancel. The caller decides (ruling B: a timed-out stop whose cancel has not cleared).
  freshStopStillOpen?: Array<{ symbol: string; clientOrderId: string; orderId: string; status: string }>;
  // Group 2, round 6 of the night release (reported only): true when the last round's look read both the open orders and the positions,
  // so `freshStopStillOpen` and `heldByFreshStop` describe what Alpaca showed then. False when that round ended before such a look (a
  // failed read, a cancel that ended the try, the market closed).
  lastLookOk?: boolean;
  // Shares held per symbol at the first look and at the last look of this liquidation (release 1 of 2026-11-09: a cleanup sale of
  // one entry judges its own shares by the change, since a newer position on the same symbol may still be held).
  heldBefore?: Record<string, number>;
  heldAfter?: Record<string, number>;
  // Fix A (Michael's approval of 2026-11-10), with `ownEntryOnly` only: the entry's own shares as recounted when its last sale was
  // sent (the original count less the shares its exits took while their cancel landed), and the symbols held at the first look that
  // are no longer held at the last look (every one of its shares is gone, whoever sold them).
  ownTarget?: Record<string, number>;
  ownGone?: string[];
  // Michael's decision 1 of 2026-11-24, with `ownEntryOnly` only: the sale ended with no sale or stop sent because the entry's own recount by
  // its id found none of its shares left, with every share of the symbol under another bracket's working stop (`fullyProtected`) or not
  // (`ownNoneLeft`, with the recount). It may already have cancelled the entry's own take-profit rest.
  fullyProtected?: string[];
  ownNoneLeft?: { symbol: string; recounted: number };
  // A4: the fresh stop placed (with `protectWithStop`), when one was.
  // `sentAtMs`: when the fresh stop was sent (Michael's ruling B of 2026-11-12: its time to confirm is stored, and an unclear one is
  // timed from it). `times`: Michael's decision 2 of 2026-11-23 (logging only, FreshStopTimes).
  freshStop?: { symbol: string; qty: number; stopPrice: number; clientOrderId: string; orderId: string; sentAtMs: number; answerMs: number; pair?: { takeProfitPrice: number }; afterPairRefusedMs?: number; times?: FreshStopTimes };
  // The exit pair: Alpaca refused the pair outright (its reason); the plain stop was then tried (answer 2).
  pairRefused?: string;
  // A4: Alpaca refused the fresh stop and the shares were sold at market instead (the reason Alpaca gave).
  freshStopRefused?: string;
  // A4: the fresh stop's answer was unclear (it may exist at Alpaca); nothing else was sent.
  freshStopUnclear?: { symbol: string; qty: number; stopPrice: number; clientOrderId: string; sentAtMs: number; pair?: { takeProfitPrice: number } };
  // A5: the symbols whose shares never came free because Alpaca kept the exits (nothing was sold for them).
  exitsKept?: string[];
  // A5, with `ownEntryOnly`: the symbols whose shares a sale of ours (cyrus-x-) already covers, so this cleanup had nothing to do.
  coveredByOwnSale?: string[];
  // A4 (group 1 review, round 1): the symbols whose shares a resting fresh stop of ours (cyrus-p-) holds, so nothing was sold: the
  // position is protected. With the open fresh stop that covers them, so the caller can remember it.
  heldByFreshStop?: Array<{ symbol: string; clientOrderId: string; orderId: string; qty: number; stopPrice: number | null; status: string; takeProfitPrice?: number | null }>;
  // The exit pair (group 1, round 1 of 2026-11-21): broken pairs (answer 3) this sale's own read found holding the shares, not taken as
  // protection; the caller remembers them so its next try cancels them and sells.
  brokenPairsSeen?: Array<{ symbol: string; clientOrderId: string; orderId: string; status: string; filledQty: number }>;
  // The moved take-profit (2026-11-18): how many replaces were sent, accepted, and filled within the wait (the rest went to today's path).
  moved?: { sent: number; accepted: number; filledInWait: number };
  // Michael's item c of 2026-12-07, with `ownRecheck` only, when the re-check was due (SaleRecheck).
  recheck?: SaleRecheck;
}

// Michael's decision 1 of 2026-11-24 (the SUNB false alert): shares of one symbol under a working stop of another bracket, from the open
// orders already read. Counted only for a bracket listed under its own entry (a buy) that has filled: at most the shares that entry still
// holds (its fill less what its exits filled), its stop leg open and not pending cancel. Never counted: a bracket whose take-profit has filled
// any piece (Alpaca cancels the stop at the first piece, and its list can show it `held` for about 2 s more), an entry not yet filled, a sell
// listed without its entry, a take-profit limit, a fresh stop or exit pair of ours (cyrus-p-), a broken pair, one named in `notProtection`, or
// an order this sale is cancelling (`excludeIds`). Each leg once. Group 1, round 1 of 2026-11-24: this count alone never ends a sale; it
// only asks for the entry's own recount by its id (`ownRecount`), which decides.
export function bracketStopCover(orders: Order[], symbol: string, excludeIds: readonly string[], notProtection: readonly string[] = []): number {
  let total = 0;
  const seen = new Set<string>();
  const isStop = (x: Order) => x.type === "stop" || x.type === "stop_limit" || x.type === "trailing_stop";
  for (const o of orders) {
    if (o.side !== "buy" || o.clientOrderId.startsWith("cyrus-p-") || notProtection.includes(o.clientOrderId)) continue;
    if (!(o.filledQty > EPS)) continue;
    const exits = flattenLegs(o).filter((x) => x.symbol === symbol && x.side === "sell");
    if (exits.length === 0) continue;
    if (exits.some((x) => x.type === "limit" && x.filledQty > EPS)) continue;
    const stops = exits.filter((x) => OPEN_STATUSES.has(x.status) && x.status !== "pending_cancel" && isStop(x) && !excludeIds.includes(x.id) && !seen.has(x.id));
    if (stops.length === 0) continue;
    const holds = Math.max(0, o.filledQty - exits.reduce((n, x) => n + x.filledQty, 0));
    for (const x of stops) seen.add(x.id);
    total += Math.min(holds, Math.max(...stops.map(remaining)));
  }
  return total;
}

// Shares that sells this stack sent (client id cyrus-x-) could still sell, for one symbol.
export function ownOpenSellQty(orders: Order[], symbol: string): number {
  return orders.filter((o) => o.symbol === symbol && o.side === "sell" && o.clientOrderId.startsWith("cyrus-x-") && OPEN_STATUSES.has(o.status)).reduce((n, o) => n + remaining(o), 0);
}

export interface LiquidatorDeps {
  broker: SellBroker;
  gate: SellGate;
  now: () => Date;
  sleep?: (ms: number) => Promise<void>;
  log?: (event: string, data?: Record<string, unknown>) => void;
  // The speed release, item 9: waits up to `ms`, ending early (true) when a live order update arrives for one of these symbols, so a
  // wait for a cancel or a fill ends at the event; the timed look stays as the backstop. Without it (or with the stream down) this is
  // a plain pause.
  waitEvent?: (symbols: ReadonlySet<string>, ms: number) => Promise<boolean>;
  // Michael's approval of 2026-11-24 (evening), item 2, option B: in one position's own sale only, the half-second pause after its cancels
  // ends as soon as Alpaca's live updates have reported every order it cancelled (exact ids) cancelled (cancel-seen.ts). Unset: the full pause.
  waitCancelled?: (ids: readonly string[], ms: number) => Promise<PauseEnd>;
  // The redesign of 2026-11-14, part 2 (group 1, round 3; design 4.3, "from the close-out time, and while the 2:55 close-out, the mid-day
  // close-out or the afternoon close-out owns selling: no selling action"): the worker's own stand-aside rule (false from the close-out
  // time, and while a close-out, mid-day or carried step owns selling), asked when a one-entry cleanup sale's turn comes.
  ownSalesMayRun?: () => boolean;
  // Item 3 of the night build: told the moment a sale of the whole account is asked (the worker wakes one-entry first tries waiting for room).
  onWholeAccountAsk?: () => void;
  // Item 1 of the night build (round 1 follow-up): whether there is room for one lookup of a cancel's result above the urgent floor (the
  // shared request budget's `urgentRoom(1)`). Unset: always (the lookup is made, as in the tests that build a liquidator alone).
  lookupRoom?: () => boolean;
  // Change 1 of 2026-12-21 (one sale line per stock): whether Alpaca's remaining requests, less the room reserved unsent, stay at or above the
  // reserve of 80 after `n` more (no request). Unset: always.
  lineRoom?: (n: number) => boolean;
  // The moved take-profit (Michael's decision of 2026-11-18): what a sale of the whole account (and a close-out's retry of named symbols)
  // needs to move take-profits. Unset: no moves (today's path for every position). `quotes`: one market-data read of the latest bid and ask
  // (short time limit). `stopsFor`: the stop price of each take-profit leg's bracket, by leg id, from what the worker already holds (no
  // request); a leg left out has an unknown stop. `watch`: the live updates about the moves.
  // `room(n)`: whether the shared request budget has room for `n` more requests above the urgent floor (the worker's `urgentRoom(n)`; a
  // replace is sent only then). Since option A (group 1, round 1, B1) the move phase asks for 1 plus its own replaces sent and not yet
  // answered, which the budget does not see until their answers come.
  moves?: {
    quotes: (symbols: string[]) => Promise<ReadonlyMap<string, QuoteIn>>;
    stopsFor: (legs: Array<{ legId: string; groupId: string; symbol: string }>, tradeDate: string) => Promise<ReadonlyMap<string, number>>;
    watch: MoveWatch;
    room?: (n: number) => boolean;
    // Whether the live order updates are connected (stored on each row, so a reader knows whether "not seen" can mean "did not happen").
    live?: () => boolean;
    // The trailing stop: whether an order is a raised stop (never counted as a second open sell beside its own bracket's take-profit).
    isRaisedStop?: (o: Order) => boolean;
  };
  // The trailing stop (2026-11-30): the raise in flight a sale of these symbols (null: the whole account) waits for, and where each wait is told.
  // `unsettledIds`: the new stops, where known, of raises not settled, which a sale cancels by name.
  raise?: RaiseWaits;
  // The close-out fix (Michael's approval of 2026-12-03, night, item 4): the orders Alpaca's live updates reported cancelled or filled, by
  // exact id (ended-reports.ts). Read only by a sale of the whole account (no `only`): its wait's test, its own count of the shares free and
  // its sell gate check leave those orders out (`endedNotCounted`). Unset: every order shown counts, as before.
  ended?: EndedLookup;
  // The short-position check, fix 1 (Michael, 2026-12-17): told about every short this sale's own positions reads show (short-watch.ts).
  // Never sends anything; no extra read.
  onShort?: OnShort;
}

// At most MAX_EARLY_WAKES early wake-ups in one liquidation, so a burst of updates cannot turn the waits into a run of extra looks (5
// since Michael's decision of 2026-11-06, early-wake.ts; the worker's waits also ignore updates while the budget is near the reserve).

// Item 1 of the night build (Michael's request of 2026-11-16, about 8:50 PM: "a flatten or close-out sends each cancel once and then waits
// for its result (live update or one lookup) instead of re-sending every round"). In a sale of the whole account (and a close-out's retry of
// some symbols), an order already pending cancel at Alpaca is never cancelled again, and an order this liquidator cancelled in the last
// CANCEL_MEMORY_MS is not cancelled again while its result is awaited: the open list each round (which live updates bring up to date), and,
// if it still shows the order working CANCEL_RESULT_WAIT_MS after the cancel, one lookup by its id. Only if that lookup shows it still working
// (the cancel refused or lost) is the cancel sent again: the wait doubling each time (2, 4, then 8 s). Per order per 60 s cancel memory: at
// most 2 re-sends (CANCEL_RESENDS_MAX), so 3 cancels; up to 6 lookups, 3 answered (CANCEL_LOOKUPS_MAX) and 3 failed
// (CANCEL_LOOKUP_FAILS_MAX; a failed lookup sends the cancel again within the re-sends instead); and up to about 3 stored
// `cancel_not_confirmed` rows (group 2, night round 2, with failed and answered lookups mixed: 3 cancels, 5 lookups, 3 rows). The memory
// restarts at the last re-send, or at a failed lookup after the re-sends are used; 60 s after that, an order still shown working is treated
// as new and the cycle repeats, so a cancel Alpaca keeps refusing costs about 3 cancels and up to 6 lookups a minute at most (measured in a
// test with answered lookups only: a cycle every 78 s). With too little room above the urgent floor the lookup is skipped and the cancel
// re-sent directly, as v24 does; a cancel that throws is not counted (CANCEL_THROWS_MAX). "Cancel every order" is sent in round 1 as before; in a later round only for orders
// not yet asked, or, for shares held by orders the list does not show, on the same bounded schedule. On 2026-11-16 (simulator), a `flatten`
// whose second round began before Alpaca's 8 s cancels had finished re-sent 81 single cancels for orders already pending cancel.
export const CANCEL_MEMORY_MS = 60_000;
export const CANCEL_RESULT_WAIT_MS = 2_000;
export const CANCEL_RESENDS_MAX = 2;
export const CANCEL_LOOKUPS_MAX = 3;
// Group 1, night build round 1 (finding 3): lookups that failed (threw) count separately, at most this many an order within the memory; each
// falls back to re-sending the cancel (within CANCEL_RESENDS_MAX), or, with no re-send left, to a later lookup after the doubling wait.
export const CANCEL_LOOKUP_FAILS_MAX = 3;
// Group 1, night build round 1 follow-up (the reviewer's cancel-throw probe): a single cancel that threw was not sent. It is tried again in
// the next round, as on v24, without counting as a re-send or starting the memory, at most this many times an order (kept for
// CANCEL_THROWS_MEMORY_MS); after that a cancel that throws counts as sent and `cancel_not_confirmed` is stored once.
export const CANCEL_THROWS_MAX = 3;
export const CANCEL_THROWS_MEMORY_MS = 10 * 60_000;
// Change 1 of 2026-12-21 (one sale line per stock): what a one-entry sale is taken to send, for the room asked of Alpaca before one more
// starts beside those running: the shared budget's own measured figure for a one-entry sale's 3 rounds (FIRST_TRY_MOST, 25). A running
// sale counts only for what is left of that, since Alpaca's remaining already shows what it sent. A sale waiting on a slow cancel can send more
// (up to 42 measured with cancels of 11 s: each look is 2 requests), spread over many seconds of refill. With 13 (group 1 round 1's finding B1 of
// 2026-12-21) six or more sales with slow cancels could use Alpaca's requests up; with 25, 96 such cases in the simulator had no rate-limit
// answer (3 went below 80, the lowest 67). A budgeted retry counts nothing here: its room is already held in the shared budget. Quick sales are not
// counted when another kind starts (below), and the oldest sale starts whatever the room, so with little room already two or more can run at once and use
// Alpaca's requests up: in the whole worker's simulated trials (280, half of them starting at 125 or less) 17 had rate-limit answers, 1 before change 1; in those
// 17 no position was without its exits more than 0.1 s longer than before change 1, and the mean time halved.
export const SALE_LINE_REQUESTS = FIRST_TRY_MOST;
interface SaleLine {
  quick: boolean;
  toSend: () => number;
}
type CancelSent = { at: number; waitMs: number; resends: number; lookups: number; lookupFails?: number };

export class Liquidator {
  private readonly d: LiquidatorDeps;
  private readonly sleep: (ms: number) => Promise<void>;
  // Change 1 (Michael's approval of 2026-12-21, evening: "each stock gets its own sale line"): the end of each stock's line of one-entry sales,
  // while that line has a sale waiting or running, and the end of the last whole-account sale, while one is waiting or running.
  private readonly lines = new Map<string, Promise<unknown>>();
  private alone: Promise<unknown> | null = null;
  private running = 0;
  // Item 1 of the night build: the cancels sent by whole-account sales, by order id, and the last "cancel every order".
  private readonly cancelSent = new Map<string, CancelSent>();
  private cancelAll: CancelSent = { at: -Infinity, waitMs: CANCEL_RESULT_WAIT_MS, resends: 0, lookups: 0 };
  // Group 1, night build round 1 follow-up: cancels that threw (not sent), by order id, and when the last one threw.
  private readonly cancelThrows = new Map<string, { n: number; at: number }>();

  // A single cancel threw (a 5xx or a network failure after the client's own retries): Alpaca did not take it, so it is not counted as sent.
  // It is forgotten (neither a re-send nor the start of the 60 s memory) and so sent again in the next round, as on v24, at most
  // CANCEL_THROWS_MAX times an order. The next one that throws is counted as sent (the item 1 schedule and its bounds apply) and stored once
  // as not confirmed.
  private cancelThrew(id: string, reason: string): void {
    const n = (this.cancelThrows.get(id)?.n ?? 0) + 1;
    this.cancelThrows.set(id, { n, at: this.d.now().getTime() });
    if (n <= CANCEL_THROWS_MAX) {
      this.cancelSent.delete(id);
      return;
    }
    if (n === CANCEL_THROWS_MAX + 1) this.d.log?.("cancel_not_confirmed", { reason, id, thrown: n });
  }
  // Priority sales (the daily loss stop) asked for and not finished yet.
  private priorityPending = 0;
  // R1 (Michael's item b of 2026-12-07, night): the symbols that had their one R1 chance, by close-out (LiquidateOptions.r1.key), across the
  // close-out's retries. At most R1_CLOSEOUTS_KEPT close-outs are remembered (the oldest forgotten first).
  private readonly r1Done = new Map<string, Set<string>>();
  private r1DoneFor(key: string): Set<string> {
    let s = this.r1Done.get(key);
    if (!s) {
      s = new Set<string>();
      this.r1Done.set(key, s);
      while (this.r1Done.size > R1_CLOSEOUTS_KEPT) this.r1Done.delete(this.r1Done.keys().next().value!);
    }
    return s;
  }
  constructor(deps: LiquidatorDeps) {
    this.d = deps;
    this.sleep = deps.sleep ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms)));
  }

  // The one sell gate every sale goes through (the loss stop's retry uses it directly, see risk.ts retryLossStopSale).
  get sellGate(): SellGate {
    return this.d.gate;
  }

  // True from the moment a liquidation is asked for until it has finished (including while it waits its turn). The
  // order sync's missing-exit check is off for that whole time, whichever path asked: close-out, flatten, loss stop,
  // carried position, emergency.
  isLiquidating(): boolean {
    return this.running > 0;
  }

  // The redesign of 2026-11-14, part 2: true while a liquidation other than a one-entry cleanup sale (`ownEntryOnly`: the protection loop's
  // sales and the fast sale) is asked for or running: a close-out, `flatten`, the loss stop's sale, a carried-position sale. One position's
  // own sale no longer keeps the loop from deciding for the others (since change 1 of 2026-12-21 each stock's sales wait only in its own line).
  isLiquidatingOthers(): boolean {
    return this.runningOthers > 0;
  }
  private runningOthers = 0;

  // Change 1 (Michael's approval of 2026-12-21, evening): "each stock gets its own sale line; the final check before each sell stays single file;
  // close-outs, flatten and the loss stop still run alone, after any sale already under way."
  //  - A one-entry cleanup sale of one stock (`ownEntryOnly`, one symbol) waits only for the sales of that same stock asked before it, and for a
  //    whole-account sale asked before it. Sales of different stocks run side by side, so one that finds nothing to sell holds up no other stock.
  //  - Every other sale (the close-outs, `flatten`, the loss stop, a carried position, a close-out's retry) runs alone: it waits for every sale
  //    asked before it, in every line, and every sale asked after it waits for it.
  // So two sales can never work on the same shares at once: within a line a second request waits for the first and then looks again (usually it
  // finds nothing left to do). Each sell still goes through the one sell gate, one at a time.
  // How many lines run at once is bounded by Alpaca's room (`lineRoom`, no request): the first always starts; one more starts only while the
  // remaining requests stay at or above the reserve of 80 after what it and the lines running can still send (SALE_LINE_REQUESTS). Without that room it waits
  // for a line to end; the oldest sale not ended always starts, so none starts later than in the single queue before change 1. The quick sale for lost exits (`waitForAlpacaCancel`),
  // which often finds the exits kept and sells nothing, is never counted against another kind of sale, so it takes no place from it; only a
  // further quick sale counts those running (so many at once cannot all start on the same room). The wait sends nothing and has no timer or
  // retry of its own: it is looked at again at each order-list read of a running sale and when a sale ends (one always runs while another waits). Once a
  // whole-account sale is asked, the waiting sales stand aside at that next look, sending nothing.
  // A priority sale still waits for the sales running ahead of it, but a remainder sale (`yieldToPriority`) gives way at its next step.
  flatten(o: LiquidateOptions): Promise<LiquidateResult> {
    const line = o.ownEntryOnly && o.only && new Set(o.only).size === 1 ? o.only[0]! : null;
    const ahead: Promise<unknown>[] = [...(this.alone ? [this.alone] : []), ...(line === null ? this.lines.values() : this.lines.has(line) ? [this.lines.get(line)!] : [])];
    // Michael's item c of 2026-12-07: whether this sale waits its turn (another sale is running or waiting ahead of it in its line, or a
    // whole-account sale), and when it asked.
    const queue = { queued: ahead.length > 0, askedAtMs: this.d.now().getTime() };
    this.running++;
    const other = !o.ownEntryOnly;
    this.d.gate.abandonRaise(); // the trailing stop: a raise that has not sent its replace yet is dropped, so this sale waits for nothing
    if (other) this.runningOthers++;
    if (other) this.d.onWholeAccountAsk?.();
    if (o.priority) this.priorityPending++;
    const turn: Promise<unknown> = ahead.length === 0 ? Promise.resolve() : ahead.length === 1 ? ahead[0]! : Promise.all(ahead); // (none ever rejects)
    const held = requestScope.getStore()?.reservation;
    const place: SaleLine = { quick: o.waitForAlpacaCancel === true, toSend: () => (held?.budgeted ? 0 : Math.max(0, SALE_LINE_REQUESTS - (held?.used ?? 0))) };
    if (line !== null) this.linesAsked.add(place);
    // Records only (Michael, 2026-12-22, entry 233: "each wait between sales"): what it waited behind, as it stood when it asked.
    const behind = ahead.length > 0 ? { wholeAccount: this.alone !== null, symbols: line === null ? [...this.lines.keys()].slice(0, 10) : this.lines.has(line) ? [line] : [], ...(line === null && this.lines.size > 10 ? { more: this.lines.size - 10 } : {}) } : null;
    const turned = (): void => {
      if (behind) this.noteWait("sale_turn_waited", { symbol: line ?? (o.only?.length === 1 ? o.only[0]! : null), reason: o.reason, behind }, queue.askedAtMs);
    };
    const run = line === null ? turn.then(() => (turned(), this.run(o, queue))) : turn.then(() => (turned(), this.runLine(o, queue, line, place)));
    const end = run.catch(() => undefined);
    if (line === null) this.alone = end;
    else this.lines.set(line, end);
    return run.finally(() => {
      if (line === null) {
        if (this.alone === end) this.alone = null;
      } else if (this.lines.get(line) === end) this.lines.delete(line);
      this.running--;
      if (other) this.runningOthers--;
      if (o.priority) this.priorityPending--;
    });
  }

  // Change 1: every one-entry sale asked for and not ended, oldest first; those running now; and those whose turn came without Alpaca's room for
  // one more line (in the order they came).
  private readonly linesAsked = new Set<SaleLine>();
  private readonly linesRunning = new Set<SaleLine>();
  private readonly waitingForRoom: Array<{ line: SaleLine; start: () => void }> = [];
  private lineMayStart(line: SaleLine): boolean {
    if (this.runningOthers > 0 || this.d.ownSalesMayRun?.() === false) return true; // it stands aside at once, sending nothing (run)
    const beside = [...this.linesRunning].filter((x) => line.quick || !x.quick);
    if (beside.length === 0) return true;
    // Group 1 round 2's finding (2026-12-21): the oldest sale not ended always starts, whatever the room and whoever runs beside it. So no sale starts
    // later than after every one-entry sale asked before it, as in the single queue before change 1, and none asked later can hold it back.
    if (this.linesAsked.values().next().value === line) return true;
    return this.d.lineRoom?.(beside.reduce((n, x) => n + x.toSend(), line.toSend())) ?? true;
  }
  private startWaitingLines(): void {
    for (const w of [...this.waitingForRoom]) {
      if (!this.lineMayStart(w.line)) continue;
      this.waitingForRoom.splice(this.waitingForRoom.indexOf(w), 1);
      this.linesRunning.add(w.line); // counted as it starts, so the next one waiting sees it
      w.start();
    }
  }
  // Records only: one row for a wait that has just ended, `sale_turn_waited` (behind another sale) or `sale_line_waited` (for Alpaca's room; a sale
  // can have both, one after the other). No request, no wait; never throws.
  private noteWait(event: "sale_turn_waited" | "sale_line_waited", fields: Record<string, unknown>, fromMs: number): void {
    try {
      this.d.log?.(event, { ...fields, from: new Date(fromMs).toISOString(), waitedMs: Math.max(0, this.d.now().getTime() - fromMs) });
    } catch {
      // logging only
    }
  }
  private async runLine(o: LiquidateOptions, queue: { queued: boolean; askedAtMs: number }, symbol: string, line: SaleLine): Promise<LiquidateResult> {
    let waitedFrom: number | null = null;
    if (this.lineMayStart(line)) this.linesRunning.add(line);
    else {
      waitedFrom = this.d.now().getTime();
      queue.queued = true; // it waited its turn (item c of 2026-12-07: its shares are read again before it sells)
      await new Promise<void>((go) => this.waitingForRoom.push({ line, start: go }));
    }
    try {
      if (waitedFrom !== null) this.noteWait("sale_line_waited", { symbol, reason: o.reason }, waitedFrom);
      return await this.run(o, queue);
    } finally {
      this.linesRunning.delete(line);
      this.linesAsked.delete(line);
      this.startWaitingLines();
    }
  }

  // True while a priority sale (the daily loss stop) is waiting or running.
  priorityWaiting(): boolean {
    return this.priorityPending > 0;
  }

  // `time`: item 1 of 2026-11-21 (logging only), the sale's timer for the listing.
  private async openOrders(time?: <T extends { pages: number }>(f: () => Promise<T>) => Promise<T>): Promise<Order[]> {
    const read = () => this.d.broker.listOrdersPaged("open", FAR_PAST, 5, "a sale's own look (close-out, flatten, loss stop or missing-exit sale)");
    const listed = time ? await time(read) : await read();
    this.startWaitingLines(); // change 1: Alpaca's room may have come back meanwhile (nothing waiting: nothing)
    if (!listed.complete) throw new Error("the list of open orders is longer than I can read");
    return listed.orders;
  }

  // Option B: the raises the loss stop's sale still watches, for its retries every 5 seconds (retryLossStopSale).
  lossWatch: RaiseWatch[] = [];
  private async run(o: LiquidateOptions, queue: { queued: boolean; askedAtMs: number } = { queued: false, askedAtMs: this.d.now().getTime() }): Promise<LiquidateResult> {
    const rounds = o.maxRounds ?? 4;
    const raiseSale: RaiseSale = o.raiseSale ?? { waitedMs: 0 }; // the trailing stop: what this sale waits because of raises, on one clock
    const waitMs = o.waitCancelMs ?? 6_000;
    const only = o.only ? new Set(o.only) : null;
    // The close-out fix (2026-12-03, night): only a sale of the whole account reads the live updates' reports of ended orders.
    const ended: EndedLookup | null = only === null ? (this.d.ended ?? null) : null;
    const result: LiquidateResult = { flat: false, remaining: [], sold: [], errors: [] };
    const steps: LiquidateSteps = { cancelsSentAt: [], cancelsAnsweredAt: [], sells: [] };
    const stamp = () => this.d.now().toISOString();
    result.startedAt = stamp(); // decision B of 2026-11-19 (logging only)
    // Item 1 of 2026-11-21 (logging only): every read from Alpaca in this sale, timed with the same clock. Recording never throws and
    // never changes what the read returns or throws.
    const reads: SaleRead[] = [];
    let readsMore = 0;
    let readRound = 0; // the round the next read belongs to (0: before the first round)
    const noteRead = (what: SaleRead["what"], startMs: number, ok: boolean, pages?: number, by?: "gate"): void => {
      try {
        if (reads.length >= SALE_READS_STORED) {
          readsMore++;
          return;
        }
        reads.push({ what, round: readRound, at: new Date(startMs).toISOString(), ms: Math.max(0, this.d.now().getTime() - startMs), ok, ...(pages !== undefined ? { pages } : {}), ...(by ? { by } : {}) });
      } catch {
        // logging only
      }
    };
    const timedRead = async <T>(what: SaleRead["what"], fn: () => Promise<T>, pagesOf?: (v: T) => number, by?: "gate"): Promise<T> => {
      const t = this.d.now().getTime();
      let v: T;
      try {
        v = await fn();
      } catch (err) {
        noteRead(what, t, false, undefined, by);
        throw err;
      }
      let pages: number | undefined;
      try {
        pages = pagesOf ? pagesOf(v) : undefined;
      } catch {
        pages = undefined;
      }
      noteRead(what, t, true, pages, by);
      return v;
    };
    const gateTimer: GateReadTimer = (what, f, pagesOf) => timedRead(what, f, pagesOf, "gate");
    // Michael's decision 2 of 2026-11-25 (logging only): one position's own sale records its checks (SaleChecks). Each helper never throws.
    const checks: SaleChecks | null = o.ownEntryOnly ? { rounds: 0, looks: [], looksMore: 0, pauses: [], polls: [], pollsMore: 0, sales: [] } : null;
    const iso = (ms: number): string => new Date(ms).toISOString();
    const noteLook = (look: SaleLook): void => {
      try {
        if (!checks) return;
        if (checks.looks.length >= SALE_LOOKS_STORED) checks.looksMore++;
        else checks.looks.push(look);
      } catch {
        // logging only
      }
    };
    // What a look showed for one symbol, from the reads it made (no request). `free` and `left` are the sale's own counts, given by the caller.
    const lookOf = (round: number, by: SaleLook["by"], at: number, openMs: number | null, positionsMs: number | null, sym: string, held: Position[] | null, open: Order[] | null, free: number | null, left: number | null, holding: boolean | null): SaleLook => {
      const p = held?.find((x) => x.symbol === sym);
      const sells = open ? openSellOrdersFor(open, sym) : [];
      const fin = (x: number | null): number | null => (x === null || !Number.isFinite(x) ? null : x);
      return { round, by, at: iso(at), openMs, positionsMs, ok: held !== null, held: held ? (p?.qty ?? 0) : null, qtyAvailable: p?.qtyAvailable ?? null, openSellQty: open ? openSellQty(open, sym) : null, ...(sells.length > 0 ? { openSells: sells.slice(0, 3).map((x) => ({ id: x.id.slice(0, 8), type: x.type, status: x.status, qty: x.qty, filledQty: x.filledQty })) } : {}), free: fin(free), left: fin(left), holding };
    };
    // Michael's decision 2 of 2026-12-03 (logging only): the close-out's looks (CloseoutChecks). Each helper never throws.
    const coChecks: CloseoutChecks | null = o.recordCloseoutLooks === true && !o.ownEntryOnly ? { rounds: 0, looks: [], lastLooks: [], looksMore: 0, polls: [], pollsMore: 0 } : null;
    // What one look showed, from the reads it made (no request): `held` and `open` are null when not read; `syms` are the symbols the
    // wait tests (the round's positions), so `openSells` and `heldBy.openList` follow the loop's own test (group 2, round 1).
    const noteCoLook = (round: number, by: CloseoutLook["by"], at: number, openMs: number | null, positionsMs: number | null, syms: ReadonlySet<string>, held: Position[] | null, open: Order[] | null, holding: boolean | null, blind: boolean, timedOut: boolean | null = null): void => {
      try {
        if (!coChecks) return;
        // The close-out fix (2026-12-03, night): which orders the wait leaves out at this look (reports that arrived by `at`; for a position
        // gone from a positions read that succeeded, too, by Michael's item 2 of 2026-12-04).
        const notCountedOf = (sym: string) => endedNotCountedForWait(ended, held?.find((p) => p.symbol === sym), at, held != null);
        const sells = open
          ? [...syms].flatMap((sym) => {
              const nc = notCountedOf(sym);
              return openSellOrdersFor(open, sym).map((x) => {
                const reported = nc?.(x.id) ? ended?.endedBefore(x.id, at) : null;
                return { id: x.id.slice(0, 8), symbol: sym, type: x.type, status: x.status, qty: x.qty, filledQty: x.filledQty, ...(reported ? { reported } : {}) };
              });
            })
          : null;
        const notFree = held ? held.filter((p) => p.qtyAvailable != null && p.qtyAvailable < p.qty - EPS).map((p) => ({ symbol: p.symbol, qty: p.qty, qtyAvailable: p.qtyAvailable as number })) : null;
        // The two halves of the whole-account wait's test (`stillHolding` below), written the same way; `openListAsListed` without the fix.
        const heldBy = {
          openList: open ? [...syms].some((sym) => openSellQty(open, sym, notCountedOf(sym)) > EPS) : null,
          ...(ended ? { openListAsListed: open ? [...syms].some((sym) => openSellQty(open, sym) > EPS) : null } : {}),
          freeCount: held ? held.some((p) => p.qtyAvailable != null && p.qtyAvailable < p.qty - EPS) : null,
        };
        const N = CLOSEOUT_LOOK_ITEMS_STORED;
        const look: CloseoutLook = { round, by, at: iso(at), openMs, positionsMs, ok: held !== null, ...(blind ? { blind: true as const } : {}), positions: held ? held.length : null, shares: held ? held.reduce((t, p) => t + p.qty, 0) : null, openSells: sells ? sells.slice(0, N) : null, openSellsMore: sells ? Math.max(0, sells.length - N) : 0, notFree: notFree ? notFree.slice(0, N) : null, notFreeMore: notFree ? Math.max(0, notFree.length - N) : 0, heldBy, timedOut, holding };
        if (coChecks.looks.length < CLOSEOUT_LOOKS_FIRST) coChecks.looks.push(look);
        else {
          coChecks.lastLooks.push(look);
          if (coChecks.lastLooks.length > CLOSEOUT_LOOKS_LAST) {
            coChecks.lastLooks.shift();
            coChecks.looksMore++;
          }
        }
      } catch {
        // logging only
      }
    };
    // Michael's decision 2 of 2026-11-23 (logging only): the fresh stop's times (FreshStopTimes). Never throws; never changes the sale.
    const freshStopTimes = (symbol: string, askedAtMs: number, answeredAtMs: number, accepted: boolean, round: number): FreshStopTimes | undefined => {
      try {
        const iso = (ms: number) => new Date(ms).toISOString();
        const gateEnds = reads.filter((x) => x.by === "gate" && Date.parse(x.at) >= askedAtMs).map((x) => Date.parse(x.at) + x.ms).filter((t) => Number.isFinite(t) && t <= answeredAtMs);
        const sentAtMs = gateEnds.length > 0 ? Math.max(...gateEnds) : askedAtMs;
        const given = o.protectTimes?.[symbol];
        const pause = pauseNote && pauseNote.round === round ? { ms: pauseNote.ms, endedBy: pauseNote.endedBy } : undefined;
        return { stopGoneAt: given?.stopGoneAt ?? null, learnedAt: given?.learnedAt ?? null, learnedBy: given?.learnedBy ?? null, saleStartedAt: result.startedAt ?? null, cancelsSentAt: steps.cancelsSentAt.slice(0, 3), cancelsAnsweredAt: steps.cancelsAnsweredAt.slice(0, 3), askedAt: iso(askedAtMs), sentAt: iso(sentAtMs), ...(accepted ? { acceptedAt: iso(answeredAtMs) } : { answeredAt: iso(answeredAtMs) }), round, ...(pause ? { pause } : {}) };
      } catch {
        return undefined;
      }
    };
    const closeCheck = o.closeCheck;
    let clockSpentMs = 0; // what this sale has waited on its checks so far, over all its rounds (CLOSE_CHECKS_TOTAL_MS)
    // Why this sale asks the clock no more; from then on the worker's own clock decides. A check got no answer (group 1, round 1), or the total is
    // used up, by a last check cut short to what was left too (group 1, the cap's round 1: an alert must not blame a clock that answers).
    let clockDone: string | null = null;
    const lastCheck = closeCheck
      ? async (): Promise<string | null> => {
          const usedUp = "this sale's 2 seconds of clock checks were used up and the close has passed by the worker's own clock, so this sell was not sent";
          const left = CLOSE_CHECKS_TOTAL_MS - clockSpentMs;
          if (clockDone === null && left <= 0) clockDone = usedUp;
          if (clockDone === null) {
            const t0 = this.d.now().getTime();
            const c = await timedRead("clock", () => this.d.broker.getClock(Math.min(CLOSE_CHECK_TIMEOUT_MS, left)), undefined, "gate").catch(() => null);
            clockSpentMs += Math.max(0, this.d.now().getTime() - t0);
            if (c) return c.isOpen ? null : "the market closed before this sell went out, so it was not sent";
            // 10 ms of grace: a timer may end a cut-short check a moment early.
            clockDone = left < CLOSE_CHECK_TIMEOUT_MS && clockSpentMs >= CLOSE_CHECKS_TOTAL_MS - 10 ? usedUp : "the market clock did not answer and the close has passed, so this sell was not sent";
          }
          return this.d.now().getTime() < closeCheck.closeAtMs ? null : clockDone;
        }
      : null;
    const cancelIds = [...new Set(o.cancelIds ?? [])];
    const pairRefusedIn = new Set<string>(); // the exit pair: symbols whose pair was refused in this sale (one try per position)
    // Group 1, round 1 (2026-11-17): honoured only for the one caller's shape (one symbol, one round, its own entry's shares, nothing to
    // cancel, no stop to place, no wait on Alpaca's cancel), so no other sale can take it by mistake.
    const cheapOk = o.cheap === true && cancelIds.length === 0 && !!only && only.size === 1 && o.maxRounds === 1 && !!o.ownEntryOnly && !o.protectWithStop && !o.protectWithPair && !o.waitForAlpacaCancel;
    let cheapView: { positions: Position[]; open: Order[] } | null = null;
    // Group 1, round 1: the cheap look starts from a fresh read (the gate's view is cleared first), never a read from before an earlier sale
    // of the same symbol within the last second, which would make the gate refuse the sell and post a false "short sale" alert. Still 2 reads
    // here, and the gate's sell reuses them: 3 requests.
    const cview = async () => {
      if (!cheapView) {
        this.d.gate.invalidate();
        cheapView = await this.d.gate.look((what, f, pagesOf) => timedRead(what, f, pagesOf));
      }
      return cheapView;
    };
    // Item 1 of 2026-11-21: the plain reads are timed (the cheap retry's one look too, and the entry's own recount below: entry 233).
    const heldNow = async (): Promise<Position[]> => {
      const ps = (cheapOk ? (await cview()).positions : await timedRead("positions", () => this.d.broker.listPositions())).filter((p) => !only || only.has(p.symbol));
      // The short-position check (fixes 1 and 2): this read's shorts are noted and kept for the caller's wording. Reads nothing more.
      const shorts = shortsOf(ps);
      if (shorts.length > 0) result.shorts = shorts;
      else delete result.shorts;
      noteShorts(this.d.onShort, ps, "sale");
      return ps;
    };
    const openOrdersR = async (): Promise<Order[]> => (cheapOk ? (await cview()).open : await this.openOrders((f) => timedRead("openOrders", f, (l) => l.pages)));
    // Item 6: a remainder sale stops at its next step while the daily loss stop's sale waits or runs; that sale sells these shares too.
    const yieldNow = (): boolean => o.yieldToPriority === true && !o.priority && this.priorityPending > 0;
    const yielded = (): LiquidateResult => {
      result.yielded = true;
      result.flat = false;
      result.errors.push("stopped: the daily loss stop's sale goes first and sells these shares");
      this.d.log?.("liquidation_yielded", { reason: o.reason, only: o.only ?? null });
      return done();
    };
    let earlyWakes = 0;
    // Item 2 of 2026-11-24 (evening), logging only: how the current round's pause ended (FreshStopTimes.pause).
    let pauseNote: { round: number; ms: number; endedBy: PauseEnd } | null = null;
    let blocked = 0; // logging only: symbols skipped in step 3 because their shares were not free
    // Release 1 of 2026-11-09, part B: shares sold per symbol in this liquidation, and what is still to sell under `ownEntryOnly`.
    const soldBy = new Map<string, number>();
    // (A copy: Michael's item c of 2026-12-07, the re-check below, may replace the count for its symbol; the caller's object is left as given.)
    const own = o.ownEntryOnly && only ? { ...o.ownEntryOnly.maxQty } : null;
    // Michael's item c of 2026-12-07 (`ownRecheck`): due for the fast sale always, and for any other one-entry sale of one symbol that waited
    // its turn. Made at most once in this sale (`made`), so at most one request.
    const rcSym = only && only.size === 1 ? [...only][0]! : null;
    const rc = o.ownRecheck && own && rcSym !== null && (o.ownRecheck.always || queue.queued) ? { sym: rcSym, made: false, earlier: own[rcSym] ?? 0, reread: null as number | null, outcome: "not re-read" as SaleRecheck["outcome"], readAtMs: null as number | null, readMs: null as number | null, error: undefined as string | undefined, stepSeen: null as "held" | "gone" | null } : null;
    // Decision 1 of 2026-11-24: the entry's own count recounted by its id (`ownRecount`), never above the count it was given.
    const ownRecount = new Map<string, number>();
    let ownRecounted = false;
    const need = (sym: string): number => (own ? Math.max(0, Math.min(own[sym] ?? 0, ownRecount.get(sym) ?? Infinity) - (soldBy.get(sym) ?? 0)) : Infinity);
    // Fix A (Michael's approval of 2026-11-10): the entry's own shares still to sell, recounted from the holding. On 2026-11-10 the
    // take-profit filled more shares while its cancel was landing (QXO: 9 counted, 8 of them then filled at the take-profit), and the
    // sale waited its full 6 seconds for a count that could never come free. Shares that leave the holding are no longer the entry's
    // to sell: held now, less our own sells still working. Never above the original count less what this liquidation sold. No extra
    // request: it uses the reads the wait already makes.
    // Only when the entry's shares were the whole holding at the first look: with another position on the symbol, a drop in the holding
    // could be that position's exit filling, so the original count is kept there (release 1's behaviour; the cleanup sale's one extra
    // lookup still keeps a stale count from being reported stuck).
    // Michael's item c of 2026-12-07: against the larger of the count the sale was given and its re-read (a re-read above it, NNN's case, makes
    // the entry the whole holding; one below it, its exits having sold some, leaves this answer as it was, so a remainder still gets its fresh stop).
    const soleHolder = (sym: string): boolean => {
      const before = result.heldBefore?.[sym];
      return own !== null && before !== undefined && before <= Math.max(own[sym] ?? 0, o.ownEntryOnly?.maxQty[sym] ?? 0) + EPS;
    };
    const ownLeft = (sym: string, heldQty: number, open: Order[]): number => {
      if (!own) return Infinity;
      if (!soleHolder(sym)) return need(sym);
      return Math.min(need(sym), Math.max(0, heldQty - ownOpenSellQty(open, sym)));
    };
    // Part A, step 1: a cancel sent in this attempt explains a hold even when Alpaca's open list does not show the order (it has not
    // been seen to show a filled entry's exits), so a hold counts as unexplained only in an attempt that cancelled nothing.
    // A5: Alpaca's own cancel of the exits is what the wait is for, so the attempt counts as having cancelled something.
    let cancelledInAttempt = o.waitForAlpacaCancel === true;
    // Item 9: a pause that ends early at a live update for these symbols. Returns the time to count as waited: the full pause when it
    // ran out, the time that really passed when an update ended it (at most MAX_EARLY_WAKES times, then the full pause again).
    const pauseFor = async (symbols: ReadonlySet<string>, ms: number): Promise<number> => {
      if (!this.d.waitEvent) {
        await this.sleep(ms);
        return ms;
      }
      if (earlyWakes >= MAX_EARLY_WAKES) {
        await this.sleep(ms); // after the cap, plain pauses again (group 1 review, round 1)
        return ms;
      }
      const t = this.d.now().getTime();
      const woke = await this.d.waitEvent(symbols, ms);
      if (!woke) return ms;
      earlyWakes++;
      return Math.min(ms, Math.max(0, this.d.now().getTime() - t));
    };
    // The moved take-profit (Michael's decision of 2026-11-18; his answers "moves first" and "one bracket only"): in a sale that is not one
    // entry's own (a sale of the whole account, or a close-out's retry of named symbols), once, in round 1, from the positions and open orders
    // that round has just read (no extra trading request when nothing qualifies): the take-profits that qualify (moved-take-profit.ts) are
    // replaced with a selling limit, up to MOVE_PARALLEL at a time in the sell gate's lane since option A of 2026-12-07 (one at a time before),
    // inside fixed bounds, and the sale waits up to MOVE_FILL_WAIT_MS for them (ending early once
    // the live updates report every one filled). If any replace was sent, round 1 then starts again from fresh reads, exactly as today: its
    // cancels also cancel a moved take-profit that did not fill (whatever its id), and those shares are sold at market (the fallback).
    let movePhaseDone = !(MOVED_TAKE_PROFIT.on && this.d.moves && !o.ownEntryOnly);
    const moveRows: MoveRow[] = [];
    // R1 (Michael's item b of 2026-12-07, night): one row per R1 replace sent in this sale, written with the move rows at its end, or when its
    // answer comes if that is later. Each is completed from the live updates seen by then (an unclear R1 that happened shows its order here).
    // A record must never break a sale.
    const r1Rows: R1Row[] = [];
    let r1RowsWritten = false;
    // R1's late fills (Michael's item of 2026-12-08; records only): each R1 request sent in this sale has a watch (MoveWatch.watchR1Late) that
    // writes an `r1_late_fill` row for every fill of R1's order heard after the fill wait ended (R1_LATE_WINDOW_MS and the other bounds there).
    const r1Late = new Map<R1Row, R1LateWatch>();
    const writeR1Row = (row: R1Row): void => {
      try {
        const lw = r1Late.get(row);
        if (lw) lw.rowWritten = true;
        const mv = this.d.moves;
        if (mv) {
          const s = mv.watch.r1Seen(row.groupId);
          if (!row.newId && s.r1Id && row.result === "unclear") row.newId = s.r1Id;
          row.filledAtMs = s.filledAtMs;
          row.filledByR1 = s.filledAtMs === null ? null : s.r1Id !== null && s.filledById === s.r1Id;
          row.timeToFillMs = row.filledByR1 && s.filledAtMs !== null && row.requestSentAtMs !== null ? Math.max(0, s.filledAtMs - row.requestSentAtMs) : null;
          row.filledQtyAtEnd = s.filledQty;
        }
        this.d.log?.("r1_replace", { ...row });
      } catch {
        /* a record must never break a sale */
      }
    };
    const r1RowDone = (row: R1Row): void => {
      if (r1RowsWritten) writeR1Row(row);
      else r1Rows.push(row);
    };
    // R1 fix 1 (Michael's item b of 2026-12-08, word for word: "R1: build fix 1 only: cancel R1's order again as soon as Alpaca finishes its
    // change, like the trail's option B"). Each R1 replace sent in this sale is listed as its request goes out (never with R1 off: then the
    // list stays empty, nothing below runs and nothing is awaited). A cancel of every order sent after R1's request went out may reach the
    // order while Alpaca is still making R1's change; Alpaca then refuses that cancel for it (its answer for that order is not measured:
    // `cancelAllNamed` records whether it named the order R1 changed), and R1's order comes into force afterwards and rests. CC's reading of
    // "as soon as Alpaca finishes its change" (for Michael): once armed (r1Armed: the change may still have been in progress as the cancel of
    // every order went out, or R1's answer was "unclear"), a later look of the sale's wait (the open orders it already reads, not the look before the plain half second;
    // no extra request) shows R1's new order WORKING, that is listed with a status other than pending_new, pending_replace or pending_cancel, found by its id
    // (R1's answer or the live updates), its client id, or as the order that replaced the one R1 changed. With the live updates connected, an
    // update wakes the wait early, so the look comes at once. Then exactly ONE cancel of that order by its id: one request (the client's own
    // retry switched off for it through the request scope, its charge still the sale's), not awaited (the wait and its 6 s bound go on
    // exactly as today, so a refused or unclear answer changes nothing), never sent again for that R1 order whatever the answer, logged with
    // Alpaca's answer (`r1_recancel`). An accepted cancel is remembered like the sale's other cancels (as option B does). An R1 order the cancel
    // of every order did reach shows pending cancel or is gone: nothing is sent.
    type R1Recancel = { key: string; symbol: string; groupId: string; row: R1Row; cancelAllAtMs: number | null; cancelAllNamed: boolean; sent: boolean };
    const r1Recancels: R1Recancel[] = [];
    // Armed only when R1's change may still have been in progress as the cancel of every order went out: the round's own read of open orders,
    // made just before it, showed the order R1 changed still pending replace, or R1's request had no answer yet, or R1's answer was "unclear"
    // (Michael's one-line R1 change of 2026-12-08: "fix 1 also switches on when R1's answer was "unclear""; the client's time limit on R1's
    // request ends with the fill wait or before it (at most MOVE_REPLACE_TIMEOUT_MS), so R1 is usually answered "unclear" by the arming
    // (with the 3 s wait an R1 sent with more than 2 s left can time out to "unclear" on its own before the wait ends; the outcome is the
    // same), and a lagging list can show the changed order as "new"). An R1 order already in force then and answered accepted was reached by that cancel, so a list that is slow to show the cancel
    // never starts a re-cancel for it. An unclear R1 whose change was in fact finished and reached by the cancel, seen with a lagging list,
    // can cost one cancel by id more (accepted as harmless: the client counts 404 and 422, already ended, as done); an unclear R1 that never
    // happened at Alpaca shows no new order, so nothing is sent (r1Working).
    const r1Armed = (atMs: number, failed: readonly string[], before: readonly Order[]): void => {
      const pendingReplace = new Set(before.flatMap((y) => [y, ...flattenLegs(y)]).filter((x) => x.status === "pending_replace").map((x) => x.id));
      for (const s of r1Recancels) {
        if (s.cancelAllAtMs !== null || s.row.requestSentAtMs === null) continue;
        if (!(pendingReplace.has(s.row.moveId) || s.row.answeredAtMs === null || s.row.result === "unclear")) continue;
        s.cancelAllAtMs = atMs;
        s.cancelAllNamed = failed.some((f) => f.startsWith(`${s.row.moveId}:`));
      }
    };
    const R1_NOT_WORKING = new Set(["pending_new", "pending_replace", "pending_cancel"]);
    const r1Working = (s: R1Recancel, open: readonly Order[]): Order | null => {
      const seenId = this.d.moves?.watch.r1Seen(s.groupId).r1Id ?? null;
      for (const x of open.flatMap((y) => [y, ...flattenLegs(y)])) {
        if (x.symbol !== s.symbol || x.side !== "sell" || x.id === s.row.moveId) continue;
        const ours = x.id === s.row.newId || x.id === seenId || (s.row.clientId !== null && x.clientOrderId === s.row.clientId) || x.replaces === s.row.moveId;
        if (ours && OPEN_STATUSES.has(x.status) && !R1_NOT_WORKING.has(x.status)) return x;
      }
      return null;
    };
    const r1Recancel = (open: readonly Order[], symbols: ReadonlySet<string>, lookAtMs: number): void => {
      for (const s of r1Recancels) {
        if (s.cancelAllAtMs === null || s.sent || !symbols.has(s.symbol)) continue;
        let x: Order | null = null;
        try {
          x = r1Working(s, open);
        } catch {
          x = null;
        }
        if (!x) continue;
        s.sent = true; // the one cancel, whatever its answer
        const id = x.id;
        const sentAtMs = this.d.now().getTime();
        const rec: Record<string, unknown> = { reason: o.reason, key: s.key, symbol: s.symbol, groupId: s.groupId, moveId: s.row.moveId, orderId: id, orderStatus: x.status, r1Result: s.row.result, r1RequestSentAt: s.row.requestSentAtMs !== null ? new Date(s.row.requestSentAtMs).toISOString() : null, cancelAllAt: new Date(s.cancelAllAtMs).toISOString(), cancelAllNamed: s.cancelAllNamed, lookAt: new Date(lookAtMs).toISOString(), sentAt: new Date(sentAtMs).toISOString(), msAfterCancelAll: sentAtMs - s.cancelAllAtMs, answeredAt: null, accepted: false, result: "unclear", httpStatus: null, alpacaText: null, error: null };
        const outer = requestScope.getStore();
        const once: Scope = { tag: outer?.tag ?? "routine", reservation: { charge: (p: string) => outer?.reservation?.charge(p), retryRoomLeft: () => 0 } };
        let sending: Promise<void>;
        try {
          sending = requestScope.run(once, () => this.d.broker.cancelOrder(id));
        } catch (err) {
          sending = Promise.reject(err);
        }
        void sending
          .then(
            () => {
              rec.accepted = true;
              rec.result = "accepted";
              this.cancelSent.set(id, { at: this.d.now().getTime(), waitMs: CANCEL_RESULT_WAIT_MS, resends: 0, lookups: 0 });
            },
            (err: unknown) => {
              const status = err instanceof AlpacaError ? err.status : undefined;
              rec.httpStatus = status ?? null;
              rec.result = status === undefined || status >= 500 ? "unclear" : status === 0 ? "not sent" : status === 429 ? "rate_limited" : "refused";
              rec.error = String((err as Error)?.message ?? err).slice(0, 300);
              const body = err instanceof AlpacaError && typeof err.body === "string" && err.body.length > 0 ? err.body : null;
              rec.alpacaText = body !== null ? body.slice(0, MOVE_ALPACA_TEXT_MAX) : status !== undefined && status >= 400 && status < 500 ? String(rec.error) : null;
            },
          )
          .then(() => {
            rec.answeredAt = new Date(this.d.now().getTime()).toISOString();
            this.d.log?.("r1_recancel", rec);
          })
          .catch(() => {
            /* a record must never break a sale */
          });
      }
    };
    let moveCheckPending = false;
    // Michael's request of 2026-11-19: the shares of each symbol that today's path's market sales (cyrus-x-) were sent to sell in this sale,
    // for each move row's `fallbackSoldQty` (whether the backup step actually sold). Only market sales count, never a fresh stop.
    const marketSentBy = new Map<string, number>();
    // The first read of positions after the moves (before today's path cancels anything): a moved symbol no longer held was sold by its
    // move (or its own exits) within the wait; it is counted as sold by this sale (the close-out's record, the loss stop's message), and
    // each row's `fallback` says whether today's path still had shares to sell. No request: round 1 makes this read anyway.
    const checkMovesAgainst = (held: Position[]): void => {
      if (!moveCheckPending) return;
      moveCheckPending = false;
      const still = new Set(held.map((p) => p.symbol));
      let gone = 0;
      for (const row of moveRows) {
        const tried = row.accepted || (row.answer ?? "").startsWith("unclear");
        row.fallback = !tried ? true : still.has(row.symbol);
        if (tried && !still.has(row.symbol)) {
          gone++;
          result.sold.push({ symbol: row.symbol, qty: row.qty });
          soldBy.set(row.symbol, (soldBy.get(row.symbol) ?? 0) + row.qty);
        }
      }
      if (result.moved) result.moved.filledInWait = gone;
    };
    // Returns true when at least one replace was sent (whatever its answer): round 1 then starts again from fresh reads. Never throws: any
    // error here is logged and the sale goes on with today's path (the advisor's point: a throw must not skip round 1's cancels).
    // Michael's request of 2026-11-19: why each position was not moved, stored once per move phase (`move_phase_skips`), whether or not any
    // move went out (before, only a phase with no move logged its skips). At most MOVE_SKIPS_STORED positions are listed; `more` counts the rest.
    let phaseSkips: Skip[] = [];
    const MOVE_SKIPS_STORED = 40;
    // The moves this phase planned to send, how many it tried, and whether the ones not sent are already listed: if the phase throws
    // part way (group 1 and group 2, round 1 notes), the moves never tried are listed as "move phase failed".
    let sendList: MovePlan[] = [];
    let triedSoFar = 0;
    let unsentListed = false;
    const movePhase = async (held: Position[], open: Order[], readAtMs: number): Promise<boolean> => {
      result.movePhaseStartedAt = stamp(); // decision B of 2026-11-19 (logging only); the phase runs at most once a sale
      let sent = 0;
      phaseSkips = [];
      sendList = [];
      triedSoFar = 0;
      unsentListed = false;
      try {
        sent = await movePhaseInner(held, open, readAtMs);
      } catch (err) {
        if (!unsentListed) phaseSkips.push(...sendList.slice(triedSoFar).map((m) => ({ symbol: m.symbol, why: "move phase failed" })));
        this.d.log?.("move_phase_failed", { reason: o.reason, error: (err as Error).message.slice(0, 160), sent });
        // A replace may have gone out before the error (group 1 and group 2, round 2): round 1 then starts again and judges the moves as usual.
        sent = Math.max(sent, moveRows.some((r) => r.accepted || r.httpStatus !== null || r.answer === null || (r.answer ?? "").startsWith("unclear")) ? 1 : 0);
        if (sent > 0) moveCheckPending = true;
      }
      // Moves that were never sent (refused by the sell gate, or stopped before the send): today's path sells those shares.
      if (sent === 0) for (const row of moveRows) row.fallback ??= true;
      if (phaseSkips.length > 0) {
        // Group 1, round 1 note: this log is outside the try above, so it gets its own catch (the phase never throws into the sale, which
        // would skip round 1's cancels).
        try {
          const positions = held.filter((p) => p.qty > EPS).length;
          this.d.log?.("move_phase_skips", { reason: o.reason, positions, moved: moveRows.length, skipped: phaseSkips.slice(0, MOVE_SKIPS_STORED), ...(phaseSkips.length > MOVE_SKIPS_STORED ? { more: phaseSkips.length - MOVE_SKIPS_STORED } : {}) });
        } catch {
          /* a record must never break a sale */
        }
      }
      return sent > 0;
    };
    // Close-out speed (Michael's item a of 2026-12-07, night): ONE replace of one position's resting take-profit at a given limit, through the
    // sell gate's lane (SellGate.replaceInLane), with its row. Kept as one function for the next piece (R1, a second replace of a partly
    // filled move's leftover at the floor). The row is made the moment the request goes out (or when the gate refuses before any request);
    // the live updates' watch expects the move before the request (a fill may come before the answer). Nothing is retried here. A refusal
    // by Alpaca (a 4xx) is also stored at once as `move_replace_refused`, with Alpaca's whole answer text (CC's reading P4); the position
    // then takes today's path, as before. Returns the row (null when nothing was sent and the gate did not refuse) and the lane's result.
    const sendMove = async (m: MovePlan, limit: number, ctx: { live: boolean | null; view: { positions: Position[]; open: Order[]; atMs: number; maxAgeMs?: number }; beforeSend?: () => string | null; onSend?: (x: { atMs: number; inFlight: number }) => void }): Promise<{ row: MoveRow | null; result: LaneReplaceResult }> => {
      const mv = this.d.moves!;
      const sentAtMs = this.d.now().getTime();
      const cid = MOVE_SETS_CLIENT_ID.on ? `${MOVE_CLIENT_ID_PREFIX}${o.tradeDate.replaceAll("-", "")}-${m.symbol}-${sentAtMs.toString(36)}` : undefined;
      const made: { row: MoveRow | null } = { row: null };
      const makeRow = (requestSentAtMs: number | null, inFlight: number | null): MoveRow => {
        const r: MoveRow = { ...(m.pair ? { pair: true as const } : {}), reason: o.reason, symbol: m.symbol, qty: m.qty, oldId: m.legId, newId: null, groupId: m.groupId, limit, oldLimit: m.oldLimit, stopPrice: m.stopPrice, bid: m.bid, quoteAgeMs: m.quoteAgeMs, tradePrice: m.tradePrice, tradeAgeMs: m.tradeAgeMs, priceFrom: m.priceFrom, floor: m.floor, floorWhy: m.floorWhy, sentAtMs, answerMs: 0, requestSentAtMs, inFlight, accepted: false, answer: null, alpacaText: null, httpStatus: null, clientId: cid ?? null, filledAtMs: null, timeToFillMs: null, filledQtySeen: null, stopCancelledByAlpaca: null, fallback: null, fallbackSoldQty: 0, liveUpdates: ctx.live };
        moveRows.push(r);
        return r;
      };
      const r = await this.d.gate.replaceInLane(
        { orderId: m.legId, symbol: m.symbol, qty: m.qty, limitPrice: limit, ...(cid ? { clientOrderId: cid } : {}), reason: `${o.reason}, moved take-profit`, timeoutMs: MOVE_REPLACE_TIMEOUT_MS, raiseSale, ...(m.pair ? {} : { groupId: m.groupId }) },
        ctx.view,
        {
          ...(ctx.beforeSend ? { beforeSend: ctx.beforeSend } : {}),
          onSend: (x) => {
            made.row = makeRow(x.atMs, x.inFlight);
            mv.watch.expect(m.groupId, m.legId, m.qty, m.pair?.legIds ?? []); // before the request: a fill may come before the answer
            ctx.onSend?.(x);
          },
        },
      );
      if (r.status === "held") return { row: null, result: r };
      const done: MoveRow = made.row ?? makeRow(null, null);
      done.answerMs = this.d.now().getTime() - sentAtMs;
      if (r.status === "sent") {
        done.accepted = true;
        done.newId = r.order.id;
        done.clientId = r.order.clientOrderId;
        mv.watch.register(m.groupId, r.order.id, m.pair ? flattenLegs(r.order).map((l) => l.id) : []);
      } else {
        done.answer = r.status === "refused" ? `sell gate: ${r.reason}` : r.unclear ? `unclear: ${r.reason}` : r.reason;
        done.httpStatus = r.status === "error" ? (r.httpStatus ?? null) : null;
        if (r.status === "error" && r.alpacaText !== undefined) {
          done.alpacaText = r.alpacaText;
          try {
            this.d.log?.("move_replace_refused", { reason: o.reason, symbol: m.symbol, orderId: m.legId, limit, stopPrice: m.stopPrice, oldLimit: m.oldLimit, floor: m.floor, priceFrom: m.priceFrom, floorWhy: m.floorWhy, httpStatus: r.httpStatus ?? null, alpacaText: r.alpacaText });
          } catch {
            /* a record must never break a sale */
          }
        }
        if (!(r.status === "error" && r.unclear)) mv.watch.drop(m.groupId);
      }
      (steps.replaces ??= []).push({ symbol: m.symbol, at: stamp(), accepted: done.accepted });
      return { row: done, result: r };
    };
    // R1 (Michael's item b of 2026-12-07, night: "when a move is partly filled and no further piece comes within a short grace ..., replace
    // its limit once at the stop plus 2 cents; one per position per close-out, no loop; any refusal or unclear answer leaves today's path").
    // Run only inside the move phase's fill wait of a sale given `o.r1` (a close-out with the day's switch on), whose timing it never moves:
    //   - the trigger (CC's reading R1-2): a move accepted in this sale whose live updates show it filled in part (above 0, below its shares),
    //     not completed or ended, and whose latest piece the worker heard at least R1_GRACE_MS ago. No request is made to find it: the pieces
    //     come from the live updates (MoveWatch), which the fill wait already listens to; with the live updates not connected no piece is
    //     seen and R1 never fires (today's path). `check` returns the next moment one could fall due, so the wait wakes then;
    //   - the action (R1-3): ONE replace of that order's limit to the floor (moveFloor, the stop plus 2 cents rounded up to the cent), through
    //     the sell gate's lane (SellGate.replaceInLane, so it counts in the lane's replaces in flight like any move) with today's checks
    //     against the sale's own read (R1_VIEW_MAX_AGE_MS), naming the shares still unfilled (the lane counts them as open for a sell's check
    //     while it is in flight). Alpaca keeps the order's own quantity (the client sends none), so the replace adds no shares. A move already
    //     priced at or below the floor is not replaced (`r1_skipped`, "already at floor"). Each position's one chance is taken the moment it
    //     falls due (`r1Done`, by close-out), whatever follows: a replace held or refused before it is sent is not tried again. No loop, no
    //     retry;
    //   - its last checks right before the request: no earlier 429 or unclear answer (to a move of this sale or to an R1), at least
    //     R1_MIN_LEFT_MS of the fill wait left, no sale that goes first, room in the request budget for 1 plus R1's own requests sent and not yet
    //     answered (`room(n)`, urgentRoom(n) in the worker, as the move phase asks; Alpaca's remaining count reaches the budget only with each
    //     answer, so several R1s due in one turn would otherwise all see the same room), and the move still open. No move of the move phase
    //     can be in flight then: its sends are all answered (each lane call awaited) before the fill wait starts, and R1 runs only inside the
    //     fill wait, each R1 request's time limit ending by the wait's end, so R1's count is the lane's whole count;
    //   - the failure (R1-4): a refusal (its text kept), a 429, a timeout or an unclear answer changes nothing else: today's path runs after
    //     the fill wait exactly as before (its cancel of every order reaches the old or the new order, whichever is open). After a 429 or an
    //     unclear answer no further R1 is sent in this sale;
    //   - the timing (R1-5): R1 never extends the fill wait or delays the cancel of every order: nothing is awaited for it, inside the wait or
    //     after. It is sent only with at least R1_MIN_LEFT_MS (1,300) of the fill wait left, so its answer is expected before the wait ends.
    //     Its request's time limit is what is left of the fill wait (read as the request goes out, at most MOVE_REPLACE_TIMEOUT_MS; the client
    //     never uses less than R1_CLIENT_TIMEOUT_FLOOR_MS, 500, which the minimum is above), so the client's timeout, if it comes, is at or
    //     before the wait's end (before it when more than MOVE_REPLACE_TIMEOUT_MS of the wait is left, possible since the fill wait became
    //     3 s, Michael's decision of 2026-12-08 evening). The residual risk (for Michael): a replace Alpaca still holds past the wait's end
    //     makes Alpaca refuse the cancel of that order; R1's order then rests, and the sale's wait for shares to come free can slow the close-out's leftovers, every symbol's, up to
    //     its own 6 s bound, until R1's order is cancelled and what is left is sold (simulator before fix 1: 10,050 ms and 8,550 against
    //     2,500). Since R1 fix 1 (Michael's item b of 2026-12-08) the sale cancels such an order once by its id as soon as a look of its wait
    //     shows Alpaca has finished the change (r1Recancels above; simulator: both at 2,750; a refused or unclear re-cancel keeps 10,050 and
    //     8,550);
    //   - the rows (R1-6): `r1_replace` per request sent (written with the move rows at the end of the sale, or when its answer comes, if
    //     later), `r1_skipped` per position due but not sent, `r1_summary` once when the wait ends, and since Michael's item of 2026-12-08
    //     `r1_late_fill` per fill of R1's order heard after the fill wait ended (written by MoveWatch's late-fill watch, bounded there). Never
    //     throws into the sale.
    //   - the raise clock (Michael's item e of 2026-12-08, records only): R1's lane requests wait behind a trailing raise on R1's OWN clock
    //     (one per sale, so several R1s behind one raise still count once), never the sale's (`raiseSale`): the sale did not wait for it.
    //     Nothing reads either clock after the sale's own raise wait (waitForRaise, before the move phase), so no decision changes.
    const r1Runner = (key: string, accepted: Array<{ groupId: string; row: MoveRow }>, last: number, view: { positions: Position[]; open: Order[]; atMs: number }, live: boolean | null) => {
      const mv = this.d.moves!;
      const nowMs = () => this.d.now().getTime();
      const done = this.r1DoneFor(key);
      const r1RaiseSale: RaiseSale = { waitedMs: 0 };
      // Requests sent and not answered yet.
      let inFlight = 0;
      const counts = { due: 0, sent: 0, accepted: 0, skipped: 0 };
      let stop: string | null = moveRows.some((r) => r.httpStatus === 429) ? "no R1 after a rate-limit answer to a move" : moveRows.some((r) => (r.answer ?? "").startsWith("unclear")) ? "no R1 after an unclear answer to a move" : null;
      type Base = { symbol: string; moveId: string; qty: number; filledQty: number; moveLimit: number; floor: number; stopPrice: number; sinceLastPieceMs: number };
      const skip = (b: Base, why: string): void => {
        counts.skipped++;
        try {
          this.d.log?.("r1_skipped", { reason: o.reason, key, why, ...b });
        } catch {
          /* a record must never break a sale */
        }
      };
      const tooLate = (): string | null => (last - nowMs() >= R1_MIN_LEFT_MS ? null : `under ${R1_MIN_LEFT_MS} ms of the fill wait left`);
      const whyNot = (groupId: string, moveId: string): string | null => {
        if (stop) return stop;
        const late = tooLate();
        if (late) return late;
        if (yieldNow()) return "a sale that goes first was asked for";
        if (mv.room && !mv.room(1 + inFlight)) return "no room in the request budget";
        const s = mv.watch.r1State(groupId);
        if (!s || !s.open || s.curId !== moveId) return "the move filled or ended before the send";
        return null;
      };
      const fire = (a: { groupId: string; row: MoveRow }, s: R1State & { curId: string; pieceSeenAtMs: number }, t: number): void => {
        counts.due++;
        const m = a.row;
        const floor = moveFloor(m.stopPrice);
        const base: Base = { symbol: m.symbol, moveId: s.curId, qty: s.qty, filledQty: s.filledQty, moveLimit: m.limit, floor, stopPrice: m.stopPrice, sinceLastPieceMs: t - s.pieceSeenAtMs };
        if (!(m.limit > floor + EPS)) return skip(base, "already at floor");
        if (stop) return skip(base, stop);
        const late = tooLate();
        if (late) return skip(base, late);
        const remaining = s.qty - s.filledQty;
        const cid = MOVE_SETS_CLIENT_ID.on ? `${MOVE_CLIENT_ID_PREFIX}${o.tradeDate.replaceAll("-", "")}-${m.symbol}-${t.toString(36)}r` : undefined;
        const row: R1Row = { ...(m.pair ? { pair: true as const } : {}), reason: o.reason, key, symbol: m.symbol, groupId: a.groupId, moveId: s.curId, newId: null, qty: s.qty, filledQty: s.filledQty, remaining, moveLimit: m.limit, newLimit: floor, stopPrice: m.stopPrice, graceMs: R1_GRACE_MS, lastPieceAtMs: s.pieceAtMs, sinceLastPieceMs: t - s.pieceSeenAtMs, firedAtMs: t, requestSentAtMs: null, timeoutMs: null, answeredAtMs: null, inFlight: null, result: "error", answer: null, httpStatus: null, alpacaText: null, clientId: cid ?? null, fillWaitEndsAtMs: last, filledAtMs: null, filledByR1: null, timeToFillMs: null, filledQtyAtEnd: null, liveUpdates: live };
        let sentNow = false;
        const run = async (): Promise<void> => {
          const r = await this.d.gate.replaceInLane(
            {
              orderId: s.curId,
              symbol: m.symbol,
              qty: remaining,
              limitPrice: floor,
              ...(cid ? { clientOrderId: cid } : {}),
              reason: `${o.reason}, R1 leftover at the floor`,
              // Read by the lane as the request goes out (after `beforeSend`): what is then left of the fill wait, at most the client's usual
              // limit (`beforeSend` refused under R1_MIN_LEFT_MS left, so this is at least 1,300, above the client's 500 floor).
              get timeoutMs(): number {
                return Math.max(1, Math.min(MOVE_REPLACE_TIMEOUT_MS, last - nowMs()));
              },
              raiseSale: r1RaiseSale,
              ...(m.pair ? {} : { groupId: a.groupId }),
            },
            { ...view, maxAgeMs: R1_VIEW_MAX_AGE_MS },
            {
              beforeSend: () => whyNot(a.groupId, s.curId),
              onSend: (x) => {
                row.requestSentAtMs = x.atMs;
                // The limit the client really uses (its floor applied), as G1-2 of R1's round 1 asked.
                row.timeoutMs = Math.max(R1_CLIENT_TIMEOUT_FLOOR_MS, Math.min(MOVE_REPLACE_TIMEOUT_MS, last - x.atMs));
                row.inFlight = x.inFlight;
                sentNow = true;
                inFlight++;
                counts.sent++;
                mv.watch.expectR1(a.groupId); // before the request: a fill may come before the answer
                r1Recancels.push({ key, symbol: m.symbol, groupId: a.groupId, row, cancelAllAtMs: null, cancelAllNamed: false, sent: false });
                try {
                  // Records only (r1_late_fill): no request, nothing waits for it.
                  r1Late.set(row, mv.watch.watchR1Late({ reason: o.reason, key, symbol: m.symbol, groupId: a.groupId, moveId: s.curId, clientId: cid ?? null, r1Id: null, qty: s.qty, fillWaitEndsAtMs: last, lastQty: s.filledQty, emit: (f) => this.d.log?.("r1_late_fill", f) }));
                } catch {
                  /* a record must never break a sale */
                }
              },
            },
          );
          if (r.status === "held") return skip(base, r.why);
          if (r.status === "refused") return skip(base, `sell gate: ${r.reason}`);
          if (r.status === "error" && r.notSent) return skip(base, `not sent: ${r.reason}`);
          row.answeredAtMs = nowMs();
          if (r.status === "sent") {
            row.result = "accepted";
            row.newId = r.order.id;
            row.clientId = r.order.clientOrderId;
            counts.accepted++;
            mv.watch.registerR1(a.groupId, r.order.id, m.pair ? flattenLegs(r.order).map((l) => l.id) : []);
            try {
              const lw = r1Late.get(row); // records only (r1_late_fill)
              if (lw) {
                lw.r1Id = r.order.id;
                lw.ids = m.pair ? flattenLegs(r.order).map((l) => l.id) : [];
              }
            } catch {
              /* a record must never break a sale */
            }
            return;
          }
          row.answer = r.unclear ? `unclear: ${r.reason}` : r.reason;
          row.httpStatus = r.httpStatus ?? null;
          row.alpacaText = r.alpacaText ?? null;
          row.result = r.unclear ? "unclear" : r.httpStatus === 429 ? "rate_limited" : r.httpStatus !== undefined && r.httpStatus >= 400 && r.httpStatus < 500 ? "refused" : "error";
          if (r.unclear || r.httpStatus === 429) stop ??= r.httpStatus === 429 ? "no further R1 after a rate-limit answer" : "no further R1 after an unclear answer";
          if (!r.unclear) mv.watch.dropR1(a.groupId);
          if (!r.unclear) {
            try {
              const lw = r1Late.get(row); // records only: a definite refusal, no R1 order, nothing to watch
              if (lw) lw.ended = true;
            } catch {
              /* a record must never break a sale */
            }
          }
        };
        void run()
          .catch((err: unknown) => {
            // Never into the sale. A request that may have gone out is kept as unclear (no further R1, its order still watched).
            stop ??= "no further R1 after an error in R1";
            const msg = `R1 failed: ${(err as Error)?.message?.slice(0, 160) ?? String(err)}`;
            if (row.requestSentAtMs === null) return skip(base, msg);
            row.result = "unclear";
            row.answer = `unclear: ${msg}`;
          })
          .finally(() => {
            if (!sentNow) return;
            inFlight--;
            r1RowDone(row);
          });
      };
      return {
        // Fires every R1 now due (not awaited); returns the next moment one could fall due, or null.
        check: (): number | null => {
          let next: number | null = null;
          try {
            const t = nowMs();
            for (const a of accepted) {
              if (done.has(a.row.symbol)) continue;
              const s = mv.watch.r1State(a.groupId);
              if (!s || !s.open || s.curId === null || s.pieceSeenAtMs === null || !(s.filledQty > EPS) || !(s.filledQty < s.qty - EPS)) continue;
              const due = s.pieceSeenAtMs + R1_GRACE_MS;
              if (t < due) {
                next = next === null ? due : Math.min(next, due);
                continue;
              }
              done.add(a.row.symbol); // the one chance, taken now
              fire(a, { ...s, curId: s.curId, pieceSeenAtMs: s.pieceSeenAtMs }, t);
            }
          } catch (err) {
            stop ??= "no further R1 after an error in R1";
            this.d.log?.("move_phase_failed", { reason: o.reason, error: `R1 check: ${(err as Error).message.slice(0, 160)}`, sent: counts.sent });
          }
          return next;
        },
        // When the fill wait ends: the summary row only. Nothing is awaited (R1 never delays what comes after the wait); a request still
        // without an answer is counted in `inFlightAtEnd` and its row is written when its answer or timeout comes.
        finish: (): void => {
          try {
            this.d.log?.("r1_summary", { reason: o.reason, key, graceMs: R1_GRACE_MS, moves: accepted.length, due: counts.due, sent: counts.sent, accepted: counts.accepted, skipped: counts.skipped, inFlightAtEnd: inFlight, stoppedBy: stop, liveUpdates: live });
          } catch {
            /* a record must never break a sale */
          }
        },
      };
    };
    // The fill wait's extra time (Michael's yes of 2026-12-29, entry 244; only with `o.extraFillWait`), entered when the 3 s are over (`last`).
    // It goes on only while an accepted move still open has sold a piece, not all, and its latest piece was heard less than
    // FILL_WAIT_EXTRA_PIECE_MS ago; a move with no piece yet, or cancelled, never holds it. What bounds it: FILL_WAIT_EXTRA_MAX_MS after the last
    // move was sent, and the turns counted over the 3 s and this together (`cap`). It ends at once (within FILL_WAIT_EXTRA_LOOK_MS) for the daily
    // loss stop's sale waiting its turn: asked here directly, since a close-out's sale never gives way by `yieldNow` (its first 3 s wait does not
    // end for the loss stop, before this and now). Without live updates (none, or lost meanwhile) there is no extra time. No request is made.
    // R1 is not asked here: its limits stay those of the 3 s wait. Returns the turns used in all, and whether the cap ended it. Never throws.
    const extraFillWait = async (accepted: Array<{ groupId: string; row: MoveRow }>, last: number, syms: ReadonlySet<string>, turns: number, cap: number): Promise<{ turns: number; capped: boolean }> => {
      const mv = this.d.moves!;
      const nowMs = () => this.d.now().getTime();
      let i = turns;
      let endedBy: ExtraWaitEnd | null = null;
      try {
        const start = nowMs();
        const hard = last - MOVE_FILL_WAIT_MS + FILL_WAIT_EXTRA_MAX_MS;
        const filledAtStart = new Map(accepted.map((a) => [a.groupId, mv.watch.r1State(a.groupId)?.filledQty ?? 0]));
        const heldBy = new Set<string>();
        for (;;) {
          const t = nowMs();
          let until = 0; // when the last of the recent pieces is no longer recent
          const holders: string[] = [];
          for (const a of accepted) {
            const s = mv.watch.r1State(a.groupId);
            if (!s || !s.open || s.pieceSeenAtMs === null || !(s.filledQty > EPS) || !(s.filledQty < s.qty - EPS) || t - s.pieceSeenAtMs >= FILL_WAIT_EXTRA_PIECE_MS) continue;
            holders.push(a.groupId);
            until = Math.max(until, s.pieceSeenAtMs + FILL_WAIT_EXTRA_PIECE_MS);
          }
          if (accepted.every((a) => mv.watch.filled(a.groupId))) endedBy = "all sold";
          else if (this.priorityPending > 0) endedBy = "a sale that goes first";
          else if (mv.live?.() !== true) endedBy = "live updates lost";
          else if (holders.length === 0) endedBy = "no recent piece";
          else if (t >= hard) endedBy = "the 5-second limit";
          else if (i >= cap) endedBy = "the wake-up cap";
          if (endedBy) break;
          for (const g of holders) heldBy.add(g);
          const left = Math.max(1, Math.min(FILL_WAIT_EXTRA_LOOK_MS, hard - t, until - t));
          if (this.d.waitEvent) await this.d.waitEvent(syms, left);
          else await this.sleep(left);
          i++;
        }
        // One stored row for each use (his words: "which close-out, how long, which stocks held it, and how it ended"); none when it was not used.
        if (heldBy.size > 0) {
          const end = nowMs();
          const at = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString());
          const stocks = accepted.map((a) => ({ g: a.groupId, symbol: a.row.symbol, qty: a.row.qty, s: mv.watch.r1State(a.groupId), sold: mv.watch.filled(a.groupId) }));
          this.d.log?.("fill_wait_extra", {
            reason: o.reason,
            closeout: o.extraFillWait?.closeout ?? null,
            endedBy,
            extraMs: end - start,
            afterLastMoveMs: end - (last - MOVE_FILL_WAIT_MS),
            startedAt: at(start),
            endedAt: at(end),
            heldBy: stocks.filter((x) => heldBy.has(x.g)).map((x) => ({ symbol: x.symbol, qty: x.qty, soldAtStart: filledAtStart.get(x.g) ?? 0, soldAtEnd: x.s?.filledQty ?? 0, allSold: x.sold, lastPieceHeardAt: at(x.s?.pieceSeenAtMs ?? null), lastPieceAt: at(x.s?.pieceAtMs ?? null) })),
            otherUnsold: stocks.filter((x) => !x.sold && !heldBy.has(x.g)).map((x) => ({ symbol: x.symbol, qty: x.qty, sold: x.s?.filledQty ?? 0 })),
            moves: accepted.length,
            wakeups: i,
            cap,
          });
        }
      } catch (err) {
        // An error ends the extra time only: today's path follows, as after the 3 s wait.
        try {
          this.d.log?.("move_phase_failed", { reason: o.reason, error: `extra fill wait: ${(err as Error).message.slice(0, 160)}`, sent: accepted.length });
        } catch {
          /* a record must never break a sale */
        }
      }
      return { turns: i, capped: endedBy === "the wake-up cap" };
    };
    const movePhaseInner = async (held: Position[], open: Order[], readAtMs: number): Promise<number> => {
      const mv = this.d.moves!;
      mv.watch.reset();
      const structuralR = structuralCandidates(held, open, undefined, mv.isRaisedStop);
      phaseSkips.push(...structuralR.skipped);
      const structural = structuralR.candidates;
      if (structural.length === 0) return 0;
      const skipAll = (list: Array<{ symbol: string; oldLimit: number }>, why: string) => phaseSkips.push(...list.map((c) => ({ symbol: c.symbol, why, oldLimit: c.oldLimit })));
      let stops: ReadonlyMap<string, number>;
      try {
        // One time limit for the whole lookup (group 1, round 1): a stop not found by then is unknown (today's path). The timer is cleared so
        // a quick answer leaves nothing running.
        let timer: ReturnType<typeof setTimeout> | undefined;
        const limit = new Promise<"late">((res) => (timer = setTimeout(() => res("late"), MOVE_STOPS_TIMEOUT_MS)));
        const got = await Promise.race([mv.stopsFor(structural.map((c) => ({ legId: c.legId, groupId: c.groupId, symbol: c.symbol })), o.tradeDate), limit]).finally(() => clearTimeout(timer));
        if (got === "late") {
          this.d.log?.("move_phase_skipped", { reason: o.reason, why: `stop prices not found within ${MOVE_STOPS_TIMEOUT_MS} ms` });
          skipAll(structural, `stop prices not found within ${MOVE_STOPS_TIMEOUT_MS} ms`);
          return 0;
        }
        // The exit pair (2026-11-21): a pair whose stop leg was listed already carries its stop price; it is used when the lookup has none.
        const known = new Map(got);
        for (const c of structural) if (Number.isFinite(c.stopPrice) && c.stopPrice > 0 && !known.has(c.legId)) known.set(c.legId, c.stopPrice);
        stops = known;
      } catch (err) {
        this.d.log?.("move_phase_skipped", { reason: o.reason, why: "stop prices not found", error: (err as Error).message.slice(0, 120) });
        skipAll(structural, "stop prices not found");
        return 0;
      }
      const stopped = withStops(structural, stops);
      phaseSkips.push(...stopped.skipped);
      const { candidates } = stopped;
      if (candidates.length === 0) return 0; // nothing could qualify (every take-profit within 3 cents of its stop, or no stop known): no quote read, no wait
      let quotes: ReadonlyMap<string, QuoteIn>;
      try {
        quotes = await mv.quotes(candidates.map((c) => c.symbol));
      } catch (err) {
        this.d.log?.("move_phase_skipped", { reason: o.reason, why: "quote read failed", error: (err as Error).message.slice(0, 120) });
        skipAll(candidates, "quote read failed");
        return 0;
      }
      const { moves, skipped } = pricedMoves(candidates, quotes, this.d.now().getTime());
      phaseSkips.push(...skipped);
      if (moves.length === 0) {
        this.d.log?.("move_phase_none", { reason: o.reason, candidates: candidates.length, skipped: skipped.slice(0, 10) });
        return 0;
      }
      const t0 = this.d.now().getTime();
      let sent = 0;
      const accepted: Array<{ groupId: string; row: MoveRow }> = [];
      let live: boolean | null = null;
      try {
        live = mv.live ? mv.live() : null;
      } catch {
        live = null;
      }
      sendList = moves.slice(0, MOVE_MAX_PER_SALE);
      if (moves.length > MOVE_MAX_PER_SALE) phaseSkips.push(...moves.slice(MOVE_MAX_PER_SALE).map((m) => ({ symbol: m.symbol, why: `more than ${MOVE_MAX_PER_SALE} moves in one sale` })));
      // Close-out speed, option A (Michael's item a of 2026-12-07, night; CC's readings A1 to A3): up to MOVE_PARALLEL replaces in flight at
      // once, in the sell gate's lane, never in its one-at-a-time sell queue. `halt`: why no NEW replace is started (the first reason wins):
      // the 3 s send window (from `t0`, just before the first send) or the 30-move cap (the list above), a sale that goes first, no room in the request budget,
      // or a 429 or an unclear answer ("after an unclear or 429 answer, send no more"). Replaces already in flight are waited for (each within
      // MOVE_REPLACE_TIMEOUT_MS, the client's own time limit); nothing is retried. Bounded: at most MOVE_MAX_PER_SALE requests, MOVE_PARALLEL
      // at a time, none started after the window.
      let halt: string | null = null;
      let next = 0;
      const sends: Array<{ atMs: number; inFlight: number }> = [];
      // Group 1, round 1, B1: this phase's replaces sent and not yet answered. The shared budget learns of a request only from its answer
      // (Alpaca's remaining count comes with it), so up to MOVE_PARALLEL sends in one tick would all see the same room. Raised when a request
      // goes out (`onSend`, after the check below), lowered in the worker once that send's lane call has returned, whatever its result (a
      // little after the answer: a late lowering only asks for more room, never less).
      let unanswered = 0;
      // The checks asked right before each request (today's order: the window, a sale that goes first, the room). The room asked is for 1
      // plus `unanswered` (`urgentRoom(1 + unanswered)` in the worker), with nothing awaited between it and the request, so each send sees
      // the ones before it that are still unanswered as well as those the budget has already counted.
      const whyNot = (): string | null => {
        if (halt) return halt;
        if (this.d.now().getTime() - t0 > MOVE_SEND_WINDOW_MS) halt = `send window of ${MOVE_SEND_WINDOW_MS} ms over`;
        else if (yieldNow()) halt = "a sale that goes first was asked for";
        else if (mv.room && !mv.room(1 + unanswered)) {
          halt = "no room in the request budget";
          this.d.log?.("move_phase_no_room", { reason: o.reason, sent: sends.length, left: sendList.length - sends.length });
        }
        return halt;
      };
      const worker = async (): Promise<void> => {
        while (halt === null && next < sendList.length) {
          const m = sendList[next]!;
          next++;
          triedSoFar = next;
          let out: { row: MoveRow | null; result: LaneReplaceResult };
          let counted = false; // this send's request went out and is counted in `unanswered`
          try {
            out = await sendMove(m, m.limit, {
              live,
              view: { positions: held, open, atMs: readAtMs, maxAgeMs: MOVE_VIEW_MAX_AGE_MS },
              beforeSend: whyNot,
              onSend: (x) => {
                sends.push(x);
                unanswered++;
                counted = true;
              },
            });
          } catch (err) {
            halt ??= "move phase failed";
            // A send that threw before its request went out has no row: it is listed with the moves never tried.
            if (!moveRows.some((x) => x.oldId === m.legId)) phaseSkips.push({ symbol: m.symbol, why: "move phase failed" });
            throw err;
          } finally {
            // Its lane call has returned (sent, refused, unclear or thrown): no longer unanswered.
            if (counted) unanswered--;
          }
          const r = out.result;
          if (r.status === "held") {
            halt ??= r.why;
            phaseSkips.push({ symbol: m.symbol, why: r.why });
            break;
          }
          if (r.status === "sent") {
            sent++;
            accepted.push({ groupId: m.groupId, row: out.row! });
          } else if (r.status === "error") {
            if (!r.notSent) sent++; // a request went out (refused by Alpaca, or no clear answer)
            // No new replace after a rate-limit answer or an unclear one: the rest take today's path.
            if (r.unclear || r.httpStatus === 429) halt ??= r.httpStatus === 429 ? "no further move after a rate-limit answer" : "no further move after an unclear answer";
          }
        }
      };
      const lanes = await Promise.allSettled(Array.from({ length: Math.min(MOVE_PARALLEL, sendList.length) }, () => worker()));
      const failed = lanes.find((x): x is PromiseRejectedResult => x.status === "rejected");
      if (failed) throw failed.reason;
      if (halt) phaseSkips.push(...sendList.slice(next).map((m) => ({ symbol: m.symbol, why: halt! })));
      unsentListed = true;
      // CC's reading A5 (logging only): the span from the first to the last request sent and the most in flight at once, for the reviews.
      if (sends.length > 0) {
        try {
          const first = Math.min(...sends.map((x) => x.atMs));
          const lastAt = Math.max(...sends.map((x) => x.atMs));
          this.d.log?.("move_phase_sends", { reason: o.reason, parallel: MOVE_PARALLEL, requests: sends.length, firstSentAt: new Date(first).toISOString(), lastSentAt: new Date(lastAt).toISOString(), spanMs: lastAt - first, maxInFlight: Math.max(...sends.map((x) => x.inFlight)), stoppedBy: halt });
        } catch {
          /* a record must never break a sale */
        }
      }
      if (accepted.length > 0) {
        // Bounded by time: until every accepted move has filled, or MOVE_FILL_WAIT_MS after the last one was sent. Each wait ends early at a
        // live update for these symbols; the count is a backstop against a burst of updates (no request is made here).
        const last = Math.max(...accepted.map((a) => a.row.sentAtMs)) + MOVE_FILL_WAIT_MS;
        const syms = new Set(accepted.map((a) => a.row.symbol));
        // R1 (only with `o.r1`): checked at each turn of this wait; its wake-ups at a due time are allowed for on top of today's count (one
        // R1 chance per move), so the count never ends this wait sooner than before.
        const r1 = o.r1 ? r1Runner(o.r1.key, accepted, last, { positions: held, open, atMs: readAtMs }, live) : null;
        // What bounds this loop: the time (`last`), and the count (moveWaitCap, sized for a burst of live updates over the whole wait, a
        // backstop against a hot loop). It ends early once every accepted move has filled. No request is awaited inside it; with R1 on, R1
        // can fire at most one replace per move (none under P-all).
        // With the extra time allowed (Michael's yes of 2026-12-29) the count is 1,000 plus 20 a move, over both parts of the wait.
        const maxWaits = moveWaitCap(accepted.length, r1 !== null, o.extraFillWait ? FILL_WAIT_EXTRA_MAX_MS : MOVE_FILL_WAIT_MS);
        const waitStartMs = this.d.now().getTime();
        let i = 0;
        for (; i < maxWaits && this.d.now().getTime() < last && !accepted.every((a) => mv.watch.filled(a.groupId)); i++) {
          if (yieldNow()) break;
          const due = r1 ? r1.check() : null;
          let left = Math.max(1, Math.min(500, last - this.d.now().getTime()));
          if (due !== null) left = Math.max(1, Math.min(left, due - this.d.now().getTime()));
          if (this.d.waitEvent) await this.d.waitEvent(syms, left);
          else await this.sleep(left);
        }
        // R1's summary; nothing is awaited for R1 here (see r1Runner, R1-5).
        if (r1) r1.finish();
        // The extra time, only once the 3 s are over by the clock (not after a wait its cap ended, or one every move filled in).
        let capped = false;
        if (o.extraFillWait && i < maxWaits && this.d.now().getTime() >= last && !yieldNow()) ({ turns: i, capped } = await extraFillWait(accepted, last, syms, i, maxWaits));
        // Michael's answer of 2026-12-08 (evening; records only), word for word: "Yes to the log row: one row when the cap, not the clock,
        // ends a fill wait, with the wake-up count, the cap, the number of moves watched and the time waited." Ended by the cap: the count
        // reached it (a break for a sale that goes first leaves it below), while the clock had not run out and not every move had filled.
        // At most one row per fill wait (one fill wait per sale). A record must never break a sale.
        try {
          const nowMs = this.d.now().getTime();
          if (capped || (i >= maxWaits && nowMs < last && !accepted.every((a) => mv.watch.filled(a.groupId)))) {
            this.d.log?.("move_wait_cap_reached", { reason: o.reason, wakeups: i, cap: maxWaits, moves: accepted.length, waitedMs: Math.max(0, nowMs - waitStartMs), fillWaitMs: MOVE_FILL_WAIT_MS });
          }
        } catch {
          /* a record must never break a sale */
        }
      }
      // Whether each moved symbol is still held is judged by round 1's fresh read of positions, which comes next (moveCheckPending): the
      // live updates may not be connected, and an unclear replace may have happened.
      moveCheckPending = sent > 0;
      result.moved = { sent, accepted: accepted.length, filledInWait: 0 };
      return sent;
    };
    // One stored row per move (Michael: "accepted or refused with Alpaca's answer, stop cancelled by Alpaca, time to fill, fallback used"),
    // completed from the live updates seen by the end of the sale. Written once.
    const writeMoveRows = (): void => {
      const mv = this.d.moves;
      const firstCancel = steps.cancelsSentAt[0] ? Date.parse(steps.cancelsSentAt[0]) : null;
      for (const row of moveRows.splice(0)) {
        row.fallbackSoldQty = marketSentBy.get(row.symbol) ?? 0;
        if (mv) {
          const seen = mv.watch.seen(row.groupId);
          if (!row.newId && seen.newId && (row.answer ?? "").startsWith("unclear")) row.newId = seen.newId; // an unclear replace that happened
          if (row.newId) {
            row.filledAtMs = seen.filledAtMs;
            row.timeToFillMs = seen.filledAtMs !== null ? Math.max(0, seen.filledAtMs - row.sentAtMs) : null;
            row.filledQtySeen = seen.filledQty;
            row.stopCancelledByAlpaca = stopVerdict(seen, firstCancel);
          }
        }
        this.d.log?.("take_profit_moved", { ...row });
      }
      // R1's rows answered by now; one answered later is written when its answer comes (r1RowDone).
      r1RowsWritten = true;
      for (const row of r1Rows.splice(0)) writeR1Row(row);
    };
    const done = (): LiquidateResult => {
      writeMoveRows();
      if (reads.length > 0) result.reads = reads; // item 1 of 2026-11-21 (logging only)
      if (readsMore > 0) result.readsMore = readsMore;
      if (checks) result.checks = checks; // decision 2 of 2026-11-25 (logging only)
      if (coChecks) result.closeoutChecks = coChecks; // decision 2 of 2026-12-03 (logging only)
      if (steps.cancelsSentAt.length > 0 || steps.sells.length > 0 || (steps.replaces?.length ?? 0) > 0) result.steps = steps;
      // Michael's item c of 2026-12-07 (logging only): the re-check's row, once, whatever ended the sale. Never throws.
      if (rc) {
        try {
          const startedMs = Date.parse(result.startedAt ?? "");
          const notReadWhy = rc.made ? undefined : result.yielded ? "the sale stood aside or gave way" : rc.stepSeen === null ? "no selling step read the positions" : rc.stepSeen === "gone" ? "not held at the selling step" : "no shares free to sell at the selling step";
          result.recheck = {
            symbol: rc.sym,
            entry: o.ownRecheck!.entry,
            reason: o.reason,
            why: o.ownRecheck!.always ? (queue.queued ? "quick sale, waited its turn" : "quick sale") : "waited its turn",
            queued: queue.queued,
            queueWaitMs: Number.isFinite(startedMs) ? Math.max(0, startedMs - queue.askedAtMs) : 0,
            earlier: rc.earlier,
            reread: rc.reread,
            used: own?.[rc.sym] ?? rc.earlier,
            outcome: rc.outcome,
            ...(notReadWhy ? { notReadWhy } : {}),
            readAt: rc.readAtMs !== null ? iso(rc.readAtMs) : null,
            readMs: rc.readMs,
            ...(rc.error ? { error: rc.error } : {}),
            sold: soldBy.get(rc.sym) ?? 0,
            freshStopQty: result.freshStop?.symbol === rc.sym ? result.freshStop.qty : 0,
          };
          // (Not stored when nothing was free to sell: a stuck retry that waited behind another sale would add a row each try; its
          // `sale_blocked` rows already say what held the shares.)
          if (notReadWhy !== "no shares free to sell at the selling step") this.d.log?.("sale_recheck", { ...result.recheck });
        } catch {
          // logging only
        }
      }
      // Michael's decision of 2026-11-09 (logging only): an attempt that sold nothing and met no error but left shares held is logged
      // too (on 2026-11-09 such attempts left no trace), with how many times a symbol was skipped because its shares were not free.
      if (result.sold.length > 0 || result.errors.length > 0 || !result.flat) this.d.log?.("liquidation_result", { reason: o.reason, flat: result.flat, remaining: result.remaining, sold: result.sold.length, errors: result.errors.slice(0, 5), ...(result.working ? { working: result.working } : {}), ...(blocked > 0 ? { blocked } : {}) });
      return result;
    };

    // The redesign of 2026-11-14, part 2 (group 1, round 2; design 4.3, "while the 2:55 close-out, the mid-day close-out or the afternoon
    // close-out owns selling: no selling action", unchanged from v22, where the order sync stood aside while any liquidation was asked for):
    // a one-entry cleanup sale whose turn in this queue comes while a sale of the whole account (a close-out, `flatten`, the loss stop's
    // sale, a carried-position sale) is asked for or running stands aside before sending, cancelling or reading anything; that sale sells
    // these shares. A cleanup sale already running when one is asked for carries on (as in v22), except for the loss stop (item 6).
    // Group 1, round 3: also from the close-out time (the set time, 2:55 by default) and while a close-out, mid-day or carried step owns selling (the worker's rule),
    // so a sale whose turn comes between the close-out time and the close-out's own ask does not run ahead of it either (v22's sync started no
    // cleanup from 2:55:00).
    const standAside: LiquidateResult["stoodAside"] | null = !o.ownEntryOnly ? null : this.runningOthers > 0 ? "whole account" : this.d.ownSalesMayRun?.() === false ? "close-out" : null;
    if (standAside) {
      result.yielded = true;
      result.stoodAside = standAside;
      result.flat = false;
      result.errors.push(standAside === "whole account" ? "stood aside: a sale of the whole account was asked for and sells these shares" : "stood aside: the close-out owns selling (or its time has come) and sells these shares");
      this.d.log?.("liquidation_stood_aside", { reason: o.reason, only: o.only ?? null, for: standAside });
      return done();
    }
    // The trailing stop (Michael's answer 2 of 2026-11-30: "Approved: the up-to-1 s wait for a safety sale during a raise. Log every such wait").
    // Alpaca refuses to cancel an order it is still replacing, so a sale first waits for a raise in flight (one entry's own sale: only for a
    // raise of its own symbol), at most RAISE_SALE_WAIT_MS. Nothing in flight: no wait, no await.
    if (this.d.raise && this.d.raise.inFlight(only)) await waitForRaise(this.d.raise, only, o.reason, this.sleep, () => this.d.now().getTime(), raiseSale);
    const unsettledStops = this.d.raise?.unsettledIds(only) ?? [];
    // Option B: the raises not settled as this sale begins (one entry's own sale: only a raise of a stop it names itself).
    const watched: RaiseWatch[] = !CANCEL_AFTER_SETTLE.on ? [] : (this.d.raise?.pendingRaises?.(only) ?? []).filter((x) => !o.ownEntryOnly || (o.cancelIds ?? []).includes(x.oldId)).map((x) => ({ ...x, sent: false }));
    if (o.priority) this.lossWatch = watched;
    for (let round = 1; round <= rounds; round++) {
      readRound = round; // item 1 of 2026-11-21 (logging only); a round started again after the moves keeps its number
      if (checks) checks.rounds = round; // decision 2 of 2026-11-25 (logging only)
      if (coChecks) coChecks.rounds = round; // decision 2 of 2026-12-03 (logging only)
      result.lastLookOk = false; // set true below only by this round's successful look (reported only)
      if (yieldNow()) return yielded();
      // Nothing is sent while the market is closed: a market sell then queues for the next open (and cancelling the
      // exits first would leave the position bare overnight). If the clock cannot be read, carry on.
      const clock = await timedRead("clock", () => this.d.broker.getClock()).catch(() => null);
      if (clock && !clock.isOpen) {
        result.errors.push("the market is closed, so nothing was sent");
        try {
          result.remaining = (await heldNow()).map((p) => p.symbol);
        } catch {
          result.remaining = ["(could not read positions)"];
        }
        result.flat = result.remaining.length === 0;
        return done();
      }
      let positions: Position[];
      const positionsReadAt = this.d.now().getTime(); // the moved take-profit: the replaces' check may use this round's reads
      try {
        positions = await heldNow();
        if (!result.heldBefore) result.heldBefore = Object.fromEntries(positions.map((p) => [p.symbol, p.qty]));
        checkMovesAgainst(positions);
      } catch (err) {
        result.errors.push(`round ${round}: could not read positions: ${(err as Error).message.slice(0, 100)}`);
        result.remaining = ["(could not read positions)"];
        await this.sleep(1_000 * round);
        continue;
      }
      // Part B (one entry only): that entry's own shares are all sold and the holding has fallen by that much: done (a newer position on
      // the same symbol may still be held, with its own exits). Fix A of 2026-11-10: when the entry held the whole symbol, its holding at
      // 0 is enough, whoever sold the shares (our sale, or its own take-profit while its cancel landed).
      // (Item c of 2026-12-07, left as it was: with a re-read count above the first look's holding this test is not met while shares are held;
      // the round then finds nothing left to sell (`need` is 0 once the count is sold), and a symbol no longer held ends the sale below.)
      if (own && only && [...only].every((sym) => (need(sym) <= EPS || soleHolder(sym)) && (positions.find((p) => p.symbol === sym)?.qty ?? 0) <= (result.heldBefore?.[sym] ?? Infinity) - (own[sym] ?? 0) + EPS)) break;
      if (positions.length === 0) {
        // Nothing to sell. A whole-account request still clears any order left open (an entry that never filled).
        if (!only && round === 1) {
          try {
            if ((await openOrdersR()).length > 0) await this.d.broker.cancelAllOrders();
          } catch (err) {
            result.errors.push(`could not cancel the remaining open orders: ${(err as Error).message.slice(0, 100)}`);
          }
        }
        result.flat = true;
        result.remaining = [];
        // Fix A, group 1 review round 1 (note 1): one entry's sale ending here (its symbol no longer held) has had every share leave
        // the holding, so its verdict is "sold", not "not filled yet".
        if (own && only) {
          result.heldAfter = {};
          result.ownGone = [...only].filter((sym) => result.heldBefore?.[sym] !== undefined);
        }
        return done();
      }
      result.remaining = positions.map((p) => p.symbol);
      const symbols = new Set(positions.map((p) => p.symbol));

      // 1. Cancel what holds the shares (the exits resting at Alpaca) and, for a whole-account sale, any open order at
      //    all. Never a sell this liquidator sent itself in an earlier round: that sale may simply be slow, and cancelling
      //    it would only start the same sale again.
      let cancelled = false;
      let onlyOwn = false;
      // Item 2 of 2026-11-24 (evening): the orders one position's own sale asked Alpaca to cancel in this round (whatever the answer).
      const ownCancelAsked: string[] = [];
      // Item 1 of the night build: a round in which 20ba5bd would have cancelled again (orders still shown, pending cancel included, or
      // shares held by orders the list does not show) keeps 20ba5bd's timing, its blind half second and then the same looks, without the
      // cancel, so no sale goes out later than on 20ba5bd.
      let v24Cancelled = false;
      try {
        const open = await openOrdersR();
        // The moved take-profit (2026-11-18): once, in round 1, from this round's reads. If any replace was sent, round 1 starts again from
        // fresh reads (today's path, unchanged), with the gate's view cleared so no sell is checked against a list from before the moves.
        if (!movePhaseDone) {
          movePhaseDone = true;
          if (await movePhase(positions, open, positionsReadAt)) {
            this.d.gate.invalidate();
            round--;
            continue;
          }
        }
        // Release A, fix 2 (the close-out only): every share still held is covered by a sell of ours that is working. Waiting out
        // the remaining rounds on it does nothing useful; the close-out waits for the fills itself, gently.
        // The short-position check, fix 2 (Michael, 2026-12-17): a negative count (a short) is never "covered by a sell of ours" (no sell can
        // close it), so the sale ends with it named and the close-out reports it at once. For a long position the added test is always true.
        if (o.returnWhenOnlyOwnSells && round >= 2 && positions.every((p) => p.qty > EPS && ownOpenSellQty(open, p.symbol) >= p.qty - EPS)) onlyOwn = true;
        const ours = (x: Order) => x.side === "sell" && x.clientOrderId.startsWith("cyrus-x-");
        const others = open.filter((x) => !ours(x));
        const targets = only ? symbols : new Set(others.flatMap((x) => [x.symbol, ...flattenLegs(x).map((l) => l.symbol)]));
        // Alpaca's own "cancel every order" reaches a filled entry's resting exits whether or not the open list shows them
        // (that listing has only been seen to show an UNFILLED bracket with its legs), so a whole-account sale asks for it in
        // round 1 whatever the list says, and again later if shares are still reported as held by orders that nothing visible
        // explains. Never while one of our own sells is open: that would cancel the sale itself.
        const heldByHiddenOrders = positions.some((p) => p.qtyAvailable != null && p.qtyAvailable < p.qty - EPS && openSellQty(open, p.symbol) < p.qty - p.qtyAvailable - EPS);
        // Item 1 of the night build (whole-account sales and close-out retries; one entry's own sale is unchanged): what still needs a
        // cancel. `fresh`: shown working and never cancelled here; `awaited`: cancelled here, shown working (or not shown at all), result
        // awaited. Orders shown pending cancel are left alone.
        const nowMs = this.d.now().getTime();
        for (const [id, c] of this.cancelSent) if (nowMs - c.at > CANCEL_MEMORY_MS) this.cancelSent.delete(id);
        for (const [id, x] of this.cancelThrows) if (nowMs - x.at > CANCEL_THROWS_MEMORY_MS) this.cancelThrows.delete(id);
        const statusOf = new Map<string, string>();
        for (const x of others) {
          statusOf.set(x.id, x.status);
          for (const l of flattenLegs(x)) statusOf.set(l.id, l.status);
        }
        const consider = own ? [] : [...new Set([...openOrderIds(others, targets), ...(only ? cancelIds : [])])].filter((id) => statusOf.get(id) !== "pending_cancel");
        const fresh = consider.filter((id) => !this.cancelSent.has(id));
        const awaited = consider.filter((id) => this.cancelSent.has(id));
        const cancelAllDue = round === 1 || fresh.length > 0 || (heldByHiddenOrders && nowMs - this.cancelAll.at >= this.cancelAll.waitMs && this.cancelAll.resends < CANCEL_RESENDS_MAX);
        // 20ba5bd's own rule for when this round cancels (a whole-account sale: "cancel every order" while no sell of ours is open and
        // anything is shown or held; otherwise every order shown, plus a close-out retry's named ids).
        v24Cancelled = !own && !onlyOwn && (!only && !open.some(ours) ? round === 1 || others.length > 0 || heldByHiddenOrders : openOrderIds(others, targets).length > 0 || (only !== null && cancelIds.length > 0));
        if (onlyOwn) {
          // nothing to cancel: see above
        } else if (!only && !open.some(ours) && cancelAllDue) {
          cancelled = true;
          steps.cancelsSentAt.push(stamp());
          const r = await this.d.broker.cancelAllOrders();
          steps.cancelsAnsweredAt.push(stamp());
          if (r.failed.length > 0) result.errors.push(`round ${round}: cancel answers: ${r.failed.slice(0, 3).join("; ").slice(0, 200)}`);
          // R1 fix 1: every R1 request sent before this cancel of every order (stamped just before it went out) may have been refused it (see
          // r1Recancels). With R1 off the list is empty and nothing more is read.
          if (r1Recancels.length > 0) r1Armed(Date.parse(steps.cancelsSentAt[steps.cancelsSentAt.length - 1]!), r.failed, open);
          // The trailing stop: a raise still not settled after its wait: its new stop is named too (Alpaca's answer to "cancel every order" may
          // have been about the old one). One request, once.
          for (const id of unsettledStops.splice(0)) {
            try {
              await this.d.broker.cancelOrder(id);
            } catch (err) {
              result.errors.push(`round ${round}: cancel of a raised stop: ${(err as Error).message.slice(0, 100)}`);
            }
          }
          // Every order it covered is now awaited; a later "cancel every order" for hidden holds waits 2 s, then 4 s, at most twice more.
          if (round === 1 || fresh.length > 0) this.cancelAll = { at: nowMs, waitMs: CANCEL_RESULT_WAIT_MS, resends: 0, lookups: 0 };
          else this.cancelAll = { at: nowMs, waitMs: this.cancelAll.waitMs * 2, resends: this.cancelAll.resends + 1, lookups: 0 };
          for (const id of fresh) this.cancelSent.set(id, { at: nowMs, waitMs: CANCEL_RESULT_WAIT_MS, resends: 0, lookups: 0 });
        } else if (!own) {
          // Single cancels (one of our own sells is open, or a close-out's retry of some symbols): each fresh order once.
          for (const id of fresh) {
            cancelled = true;
            cancelledInAttempt = true;
            steps.cancelsSentAt.push(stamp());
            (result.cancelsTried ??= []).push(id);
            this.cancelSent.set(id, { at: this.d.now().getTime(), waitMs: CANCEL_RESULT_WAIT_MS, resends: 0, lookups: 0 });
            try {
              await this.d.broker.cancelOrder(id);
            } catch (err) {
              this.cancelThrew(id, o.reason);
              throw err; // the round goes on as on v24 (the error is recorded below)
            }
            (result.cancelsAccepted ??= []).push(id);
            steps.cancelsAnsweredAt.push(stamp());
          }
        }
        // Item 1: an awaited cancel whose result has not shown after its wait gets one lookup; only if that shows the order still working
        // (not pending cancel, cancelled, filled or gone) is the cancel sent again (bounded, see CANCEL_RESENDS_MAX).
        if (!onlyOwn) for (const id of awaited) {
          const c = this.cancelSent.get(id)!;
          const t = this.d.now().getTime();
          if (t - c.at < c.waitMs || c.lookups >= CANCEL_LOOKUPS_MAX || (c.lookupFails ?? 0) >= CANCEL_LOOKUP_FAILS_MAX) continue;
          let still = false;
          // Night build round 1 follow-up (a judgment call under Michael's overnight instructions, item 1: "fastest protection of positions
          // without a stop first, then fewest rate-limit answers on sale, cancel or close-out steps"): when Alpaca's remaining, as the
          // governor estimates it, less the room reserved unsent, is below the urgent floor of 20 plus the lookup's 1, the lookup is skipped and
          // the cancel sent again directly, as v24 does (a lookup there cost a sale check a rate-limit answer: sold 18 s later than v24 in the
          // simulator). The re-send allowance and every other bound are unchanged.
          if (this.d.lookupRoom && !this.d.lookupRoom()) {
            if (c.resends >= CANCEL_RESENDS_MAX) continue; // nothing left to send: looked up once there is room (bounded as above)
            this.d.log?.("cancel_lookup_skipped", { reason: o.reason, id, resends: c.resends }); // Fly's log, at most once a re-send
            still = true;
          } else try {
            const x = await timedRead("orderLookup", () => this.d.broker.getOrderById(id));
            c.lookups++; // only a lookup that answered counts toward CANCEL_LOOKUPS_MAX
            still = !!x && OPEN_STATUSES.has(x.status) && x.status !== "pending_cancel";
          } catch (err) {
            // Group 1, night build round 1 (finding 3): a failed lookup does not use up the allowance; the result is unknown, so the cancel is
            // sent again within CANCEL_RESENDS_MAX (the client treats 404 and 422 on a cancel as done). Failed lookups have their own limit.
            c.lookupFails = (c.lookupFails ?? 0) + 1;
            this.d.log?.("cancel_lookup_failed", { reason: o.reason, id, fails: c.lookupFails, error: (err as Error).message.slice(0, 100) });
            if (c.resends >= CANCEL_RESENDS_MAX) {
              // Nothing left to send: looked up again after the next wait while failures allow; at the last allowed failure it is given up
              // for the memory, and stored as not confirmed (logging only).
              if (c.lookupFails >= CANCEL_LOOKUP_FAILS_MAX) this.d.log?.("cancel_not_confirmed", { reason: o.reason, id, resends: c.resends, lookupsFailed: c.lookupFails });
              c.at = this.d.now().getTime();
              c.waitMs = Math.min(c.waitMs * 2, 8_000);
              continue;
            }
            still = true;
          }
          if (!still) continue; // the cancel took (or the order ended): nothing more to send
          if (c.resends >= CANCEL_RESENDS_MAX) {
            this.d.log?.("cancel_not_confirmed", { reason: o.reason, id, resends: c.resends });
            continue;
          }
          c.resends++;
          c.at = this.d.now().getTime();
          c.waitMs = Math.min(c.waitMs * 2, 8_000);
          cancelled = true;
          cancelledInAttempt = true;
          steps.cancelsSentAt.push(stamp());
          (result.cancelsTried ??= []).push(id);
          try {
            await this.d.broker.cancelOrder(id);
          } catch (err) {
            this.cancelThrew(id, o.reason);
            throw err;
          }
          // Logged only once Alpaca took the re-send (group 2, night round 2; logging only).
          this.d.log?.("cancel_resent", { reason: o.reason, id, resends: c.resends });
          (result.cancelsAccepted ??= []).push(id);
          steps.cancelsAnsweredAt.push(stamp());
        }
        if (onlyOwn || !own) {
          // done above
        } else {
          // In an `only` sale, the ids the caller named are cancelled too (Alpaca's open list may not show a filled bracket's
          // legs). The client treats "already filled or cancelled" (404, 422) as done.
          // Part B (one entry only): just that entry's own exits; from round 2, only those still shown open.
          const named = round === 1 ? unsettledStops.splice(0) : []; // a raised stop not settled: cancelled too, but the pause never waits for its confirmation
          const ids = [...new Set(round === 1 ? [...cancelIds, ...named] : openOrderIds(others, targets).filter((id) => cancelIds.includes(id)))];
          for (const id of ids) {
            const byName = named.includes(id) && !cancelIds.includes(id);
            if (!byName) cancelled = true; // (the pause after the cancels is for what this sale itself had to cancel)
            cancelledInAttempt = true;
            if (!byName) ownCancelAsked.push(id);
            steps.cancelsSentAt.push(stamp());
            (result.cancelsTried ??= []).push(id);
            await this.d.broker.cancelOrder(id);
            (result.cancelsAccepted ??= []).push(id);
            steps.cancelsAnsweredAt.push(stamp());
          }
        }
      } catch (err) {
        result.errors.push(`round ${round}: cancel failed: ${(err as Error).message.slice(0, 120)}`);
        result.cancelFailed = true;
        if (o.endOnCancelFail) {
          result.remaining = positions.map((p) => p.symbol);
          return done();
        }
      }
      if (onlyOwn) {
        result.working = positions.map((p) => p.symbol);
        result.remaining = result.working;
        return done();
      }
      if (yieldNow()) return yielded();

      // 2. Wait until Alpaca shows nothing holding those shares (no open order, and no shares reported as held by orders):
      //    a cancel is not instant. If the open orders cannot be read, no sell is sent this round.
      let openOrders: Order[] = [];
      let openReadAt = 0; // logging only: when `openOrders` was read
      let readOk = true;
      const t0 = this.d.now().getTime();
      let waited = 0;
      let polls = 0;
      let blindWaitDone = false;
      pauseNote = null;
      for (;;) {
        if (yieldNow()) return yielded();
        // Option B (above): a watched raise has settled: its stop's one cancel. Nothing watched: no await.
        for (const w of watched) {
          if (w.sent || !symbols.has(w.symbol) || (result.cancelsAccepted ?? []).includes(w.settledStop()?.id ?? "")) continue;
          if (w.settledStop() === null) continue;
          const c = await cancelAfterSettle(w, o.reason, this.d.broker, this.d.log, () => this.d.now().getTime());
          if (c?.accepted) this.cancelSent.set(c.id, { at: this.d.now().getTime(), waitMs: CANCEL_RESULT_WAIT_MS, resends: 0, lookups: 0 });
        }
        // Michael's approval of 2026-11-24 (evening), item 2 ("drop the discarded reads; end the pause on Alpaca's live cancel confirmation;
        // single-position sales only, close-outs unchanged"). One position's own sale (`ownEntryOnly`) that cancelled something pauses BEFORE
        // its first look (option A: the reads made before the pause were never used), and the pause ends as soon as the live updates have
        // reported every order this round asked to cancel cancelled, by exact id (option B, `waitCancelled`); without that, the full half
        // second as before. If the look after it still shows the shares held, the polls below wait 250 ms, then 400 ms, as before.
        // Every other sale (the close-outs, `flatten`, the loss stop, the carried-position sale, close-out retries) is unchanged: it reads,
        // then pauses the plain half second, below.
        if (own && cancelled && polls === 0 && !blindWaitDone) {
          blindWaitDone = true;
          const pt = this.d.now().getTime();
          let endedBy: PauseEnd = "timer";
          if (this.d.waitCancelled && ownCancelAsked.length > 0) {
            try {
              endedBy = await this.d.waitCancelled(ownCancelAsked, 500);
            } catch (err) {
              endedBy = "timer";
              this.d.log?.("pause_wait_failed", { reason: o.reason, round, error: (err as Error)?.message?.slice(0, 100) ?? null }); // Fly's log
              const left = 500 - Math.max(0, this.d.now().getTime() - pt);
              if (left > 0) await this.sleep(left);
            }
          } else {
            await this.sleep(500);
          }
          // Counted as the full half second toward `waitMs` whatever ended it (group 1, round 1 of 2026-11-24 evening, finding 1): the looks
          // and polls that follow are exactly those of the old order (so a timed-out stop's try, `waitCancelMs` 500, still makes one look and
          // stays inside its request reservation); only the time is shorter.
          waited += 500;
          pauseNote = { round, ms: Math.max(0, this.d.now().getTime() - pt), endedBy };
          try {
            if (checks) checks.pauses.push({ round, at: iso(pt), ms: pauseNote.ms, endedBy }); // decision 2 of 2026-11-25 (logging only)
          } catch {
            // logging only
          }
          continue;
        }
        let held: Position[] = [];
        const lookAt = this.d.now().getTime(); // decision 2 of 2026-11-25 (logging only)
        try {
          openOrders = await openOrdersR();
          openReadAt = this.d.now().getTime();
          held = await heldNow();
        } catch (err) {
          result.errors.push(`round ${round}: could not read open orders or positions: ${(err as Error).message.slice(0, 100)}`);
          readOk = false;
          try {
            if (checks) for (const sym of symbols) noteLook(lookOf(round, "wait", lookAt, openReadAt >= lookAt ? openReadAt - lookAt : null, null, sym, null, openReadAt >= lookAt ? openOrders : null, null, null, null));
            if (coChecks) noteCoLook(round, "wait", lookAt, openReadAt >= lookAt ? openReadAt - lookAt : null, null, symbols, null, openReadAt >= lookAt ? openOrders : null, null, false); // decision 2 of 2026-12-03
          } catch {
            // logging only
          }
          break;
        }
        // R1 fix 1 (r1Recancels above): this look shows an R1 order the cancel of every order did not reach, now working: its one cancel by
        // id, not awaited. Not the look made just before the plain half second (the wait does not act on it either: the cancels may not show
        // yet). With R1 off (nothing listed) nothing runs here.
        if (r1Recancels.length > 0 && !((cancelled || v24Cancelled) && polls === 0 && !blindWaitDone)) r1Recancel(openOrders, symbols, lookAt);
        // If cancels were just asked for and nothing visible shows what they were holding, give them half a second once: a cancel
        // takes about 0.2 s, and neither the open list nor qty_available is guaranteed to show the exits.
        if ((cancelled || v24Cancelled) && polls === 0 && !blindWaitDone) {
          blindWaitDone = true;
          // Decision 2 of 2026-12-03 (logging only): the look made before the plain half second, whose answer the wait does not act on.
          try {
            if (coChecks) noteCoLook(round, "wait", lookAt, openReadAt - lookAt, this.d.now().getTime() - openReadAt, symbols, held, openOrders, null, true);
          } catch {
            // logging only
          }
          // A plain half second, never ended early by an update (group 1 review, round 1): Alpaca's open list may not show a filled
          // entry's exits, so this pause is what lets the cancels land before the first look.
          await this.sleep(500);
          waited += 500;
          continue;
        }
        // Part B (one entry only): waiting is over once that entry's own shares are free (a newer position's exits stay open on
        // purpose), and there is nothing to wait for when this attempt cancelled nothing.
        const freeNow = (sym: string): number => {
          const p = held.find((x) => x.symbol === sym);
          return p ? Math.min(p.qty - openSellQty(openOrders, sym), p.qtyAvailable ?? Infinity) : Infinity;
        };
        // Fix A: against the recounted shares, so a count that the take-profit made stale no longer holds the wait for 6 seconds.
        const leftNow = (sym: string): number => ownLeft(sym, held.find((x) => x.symbol === sym)?.qty ?? 0, openOrders);
        // The close-out fix (2026-12-03, night): in a sale of the whole account (`ended` set), an order the live updates reported cancelled or
        // filled before this look began is not counted (where Alpaca reports the position's free count, which the second half tests; and,
        // by Michael's item 2 of 2026-12-04, where the position is already gone from this look's positions read).
        const stillHolding = own
          ? [...symbols].some((sym) => leftNow(sym) > EPS && freeNow(sym) < leftNow(sym) - EPS)
          : [...symbols].some((sym) => openSellQty(openOrders, sym, endedNotCountedForWait(ended, held.find((p) => p.symbol === sym), lookAt, true)) > EPS) || held.some((p) => p.qtyAvailable != null && p.qtyAvailable < p.qty - EPS);
        // Whether the wait goes on (the same condition as before, written once so the record below and the loop share it).
        const goesOn = stillHolding && !(waited >= waitMs) && !(own && !cancelledInAttempt);
        try {
          // Decision 2 of 2026-11-25 (logging only): what this look showed, and whether the wait goes on. The cheap retry's look reuses the
          // sell gate's one read (made before the wait; its times are in the stored reads), so its read times are null, not 0.
          if (checks) for (const sym of symbols) noteLook(lookOf(round, "wait", lookAt, cheapOk ? null : openReadAt - lookAt, cheapOk ? null : this.d.now().getTime() - openReadAt, sym, held, openOrders, freeNow(sym), leftNow(sym), goesOn));
          if (coChecks) noteCoLook(round, "wait", lookAt, openReadAt - lookAt, this.d.now().getTime() - openReadAt, symbols, held, openOrders, goesOn, false, waited >= waitMs); // decision 2 of 2026-12-03
        } catch {
          // logging only
        }
        if (!goesOn) break;
        // Poll gently: a cancel usually finishes in a fraction of a second, and every look costs one of Alpaca's 200 requests a minute.
        const pause = [250, 400, 600, 800][Math.min(polls++, 3)]!;
        const pollAt = this.d.now().getTime(); // decision 2 of 2026-11-25 (logging only)
        const counted = await pauseFor(symbols, pause);
        waited += counted;
        try {
          if (checks) {
            if (checks.polls.length >= SALE_LOOKS_STORED) checks.pollsMore++;
            else checks.polls.push({ round, at: iso(pollAt), askedMs: pause, countedMs: counted, ms: Math.max(0, this.d.now().getTime() - pollAt) });
          }
          if (coChecks) {
            // decision 2 of 2026-12-03 (logging only)
            if (coChecks.polls.length >= CLOSEOUT_POLLS_STORED) coChecks.pollsMore++;
            else coChecks.polls.push({ round, at: iso(pollAt), askedMs: pause, countedMs: counted, ms: Math.max(0, this.d.now().getTime() - pollAt) });
          }
        } catch {
          // logging only
        }
        if (this.d.now().getTime() - t0 > waitMs * 3) break; // a clock that moves much faster than the loop
      }

      // 3. Sell each symbol with an explicit quantity, through the sell gate (never more than is free).
      const hiddenThisRound = new Set<string>();
      let soldThisRound = 0;
      const capThisRound = new Map<string, number>(); // fix A: the recounted shares per symbol in this round
      if (readOk) {
        result.freshStopStillOpen = undefined; // what the last round's look saw (group 2, round 4 of the night release)
        if (!cheapOk) this.d.gate.invalidate(); // the cheap retry keeps the gate's one read (nothing was cancelled this round)
        let freshPositions: Position[] = [];
        const stepAt = this.d.now().getTime(); // decision 2 of 2026-11-25 (logging only)
        try {
          freshPositions = await heldNow();
          // Group 1 and group 2, round 7: only now has this round's look read the open orders AND the positions it acts on (reported only).
          result.lastLookOk = true;
        } catch (err) {
          result.errors.push(`round ${round}: could not re-read positions: ${(err as Error).message.slice(0, 100)}`);
        }
        try {
          // Decision 2 of 2026-11-25 (logging only): the positions the step acts on, with the open orders of the wait's last look.
          if (checks) for (const sym of symbols) noteLook(lookOf(round, "step", stepAt, null, cheapOk ? null : Math.max(0, this.d.now().getTime() - stepAt), sym, result.lastLookOk ? freshPositions : null, openOrders, null, null, null));
          if (coChecks) noteCoLook(round, "step", stepAt, null, Math.max(0, this.d.now().getTime() - stepAt), symbols, result.lastLookOk ? freshPositions : null, openOrders, null, false); // decision 2 of 2026-12-03
        } catch {
          // logging only
        }
        if (rc && result.lastLookOk && !freshPositions.some((p) => p.symbol === rc.sym)) rc.stepSeen ??= "gone"; // logging only
        for (const p of freshPositions) {
          if (yieldNow()) return yielded();
          if (rc && p.symbol === rc.sym) rc.stepSeen = "held"; // logging only
          let cap = ownLeft(p.symbol, p.qty, openOrders);
          capThisRound.set(p.symbol, cap);
          if (own && !(cap > EPS)) {
            // A5 (group 1 review, round 1): a sale of ours already covers the entry's shares (the order sync's own missing-exit sale got
            // there first): nothing to do, and not "stuck".
            if (ownOpenSellQty(openOrders, p.symbol) > EPS) (result.coveredByOwnSale ??= []).push(p.symbol);
            continue; // that entry's own shares are sold, or gone at its own exits (part B, fix A)
          }
          // The close-out fix (2026-12-03, night): a whole-account sale leaves out orders reported ended before this step's positions read began.
          const notCounted = endedNotCounted(ended, p, stepAt);
          let free = Math.min(p.qty - openSellQty(openOrders, p.symbol, notCounted), p.qtyAvailable ?? Infinity, cap);
          // Michael's item c of 2026-12-07: right before this sale first asks the sell gate for a sell or a fresh stop of its entry's shares
          // (some are free now), the entry's own shares are read again by its id, once (`ownRecheck`). The count it was given came from a
          // read made before its wait (for its turn in this queue, or for Alpaca's cancel of the exits); on 2026-12-07 NNN-1 filled 2 more
          // shares in that time and the fast sale sold only the first 2. A number replaces the count, up or down, and this step is sized from
          // it; 0 (its exits sold every share) ends the sale with nothing sent; a failed or unclear read keeps the count (still capped below
          // and by the sell gate). One request, no loop, no retry.
          if (rc && !rc.made && p.symbol === rc.sym && free > EPS && own) {
            rc.made = true;
            rc.readAtMs = this.d.now().getTime();
            let n: number | null = null;
            try {
              const v = await timedRead("orderLookup", () => o.ownRecheck!.read());
              n = v;
              if (v === null || typeof v !== "number" || !Number.isFinite(v)) {
                n = null;
                rc.outcome = "re-read unclear, earlier count kept";
                if (v !== null) rc.error = `not a number: ${String(v).slice(0, 40)}`;
              }
            } catch (err) {
              n = null;
              rc.outcome = "re-read failed, earlier count kept";
              rc.error = ((err as Error)?.message ?? String(err)).slice(0, 120);
            }
            rc.readMs = Math.max(0, this.d.now().getTime() - rc.readAtMs);
            if (n !== null) {
              const count = Math.max(0, n);
              rc.reread = count;
              if (!(count > EPS)) {
                // Nothing of the entry's own is left to sell (its exits sold the shares): nothing is sent (the caller's "own none left" ending).
                rc.outcome = "nothing left, no sale";
                result.ownNoneLeft = { symbol: p.symbol, recounted: count };
                result.remaining = [p.symbol];
                return done();
              }
              rc.outcome = Math.abs(count - (own[p.symbol] ?? 0)) <= EPS ? "same as before" : "sized from the re-read";
              own[p.symbol] = count; // (an earlier recount of decision 1 of 2026-11-24 in this sale, if any, still caps `need` below it)
              cap = ownLeft(p.symbol, p.qty, openOrders);
              capThisRound.set(p.symbol, cap);
              free = Math.min(p.qty - openSellQty(openOrders, p.symbol, notCounted), p.qtyAvailable ?? Infinity, cap);
            }
          }
          // Michael's item 3 of 2026-12-04 and his choice of about 7:35 AM CT (logging and the alert only): an invalid free count from Alpaca
          // stops this sale here, before the gate (`free` is not above 0), so the row and the alert are made here (SellGate.noteInvalidFreeCount).
          const invalidFree = p.qtyAvailable != null && !Number.isFinite(p.qtyAvailable) ? String(p.qtyAvailable) : null;
          if (invalidFree !== null && !(free > EPS)) this.d.gate.noteInvalidFreeCount("selling step", p.symbol, p.qtyAvailable as number, o.reason, round);
          // A4 (group 1 review, rounds 1 and 2): a resting fresh stop of ours (cyrus-p-) holds the shares (for example after a restart, when
          // the worker's memory of it is gone). It counts as protection only when it covers the symbol's WHOLE holding (it is placed only
          // when its entry holds the whole symbol); then nothing is sold, nothing is cancelled, and it is not stuck. With another position
          // on the symbol it protects only its own shares, and this sale goes on as before.
          // Michael's ruling B of 2026-11-12: a fresh stop this sale is cancelling (named in `cancelIds`) never counts as protection.
          // The exit pair (group 1, round 1 of 2026-11-21, answer 3): a broken pair (its take-profit filled part, or its stop leg shown ended) is
          // never protection; it is reported (`brokenPairsSeen`) so the caller cancels it and sells.
          const ownP = (x: Order) => x.symbol === p.symbol && x.side === "sell" && x.clientOrderId.startsWith("cyrus-p-") && OPEN_STATUSES.has(x.status) && x.status !== "pending_cancel" && !cancelIds.includes(x.id) && remaining(x) >= p.qty - EPS;
          if (own && !(free > EPS)) for (const x of openOrders) if (ownP(x) && isExitPair(x) && pairBroken(x)) (result.brokenPairsSeen ??= []).push({ symbol: p.symbol, clientOrderId: x.clientOrderId, orderId: x.id, status: x.status, filledQty: x.filledQty });
          const freshHolding = own && !(free > EPS) ? openOrders.find((x) => ownP(x) && !(isExitPair(x) && pairBroken(x)) && !o.notProtection?.includes(x.clientOrderId)) : undefined;
          if (freshHolding) {
            const asPair = isExitPair(freshHolding);
            (result.heldByFreshStop ??= []).push({ symbol: p.symbol, clientOrderId: freshHolding.clientOrderId, orderId: freshHolding.id, qty: remaining(freshHolding), stopPrice: asPair ? (pairStopLeg(freshHolding)?.stopPrice ?? null) : freshHolding.stopPrice, status: freshHolding.status, ...(asPair ? { takeProfitPrice: freshHolding.limitPrice } : {}) });
            continue;
          }
          // Reported only (the sale goes on exactly as before): a fresh stop of ours being cancelled still holds the shares.
          const stillOpen = own && !(free > EPS) ? openOrders.find((x) => x.symbol === p.symbol && x.side === "sell" && x.clientOrderId.startsWith("cyrus-p-") && OPEN_STATUSES.has(x.status) && (x.status === "pending_cancel" || cancelIds.includes(x.id)) && remaining(x) >= p.qty - EPS) : undefined;
          if (stillOpen) (result.freshStopStillOpen ??= []).push({ symbol: p.symbol, clientOrderId: stillOpen.clientOrderId, orderId: stillOpen.id, status: stillOpen.status });
          if (o.waitForAlpacaCancel && own && !(free > EPS)) {
            // A5: Alpaca kept the exits (it refused the cancel because the entry had filled): the position is protected, nothing to do.
            (result.exitsKept ??= []).push(p.symbol);
            continue;
          }
          const stopPrice = o.protectWithStop?.[p.symbol];
          if (stopPrice !== undefined && own && soleHolder(p.symbol) && free > EPS && free < cap - EPS) {
            // A4: only part of the remainder is free yet; a stop is placed only for all of it at once, so look again next round.
            blocked++;
            this.d.log?.("sale_blocked", { symbol: p.symbol, reason: o.reason, round, qty: p.qty, qtyAvailable: p.qtyAvailable ?? null, openSellQty: openSellQty(openOrders, p.symbol), openSells: openSellOrdersFor(openOrders, p.symbol).slice(0, 5), openListAgeMs: this.d.now().getTime() - openReadAt, waitedMs: waited, hiddenHold: false, freshStopWaitsFor: cap });
            continue;
          }
          if (stopPrice !== undefined && own && soleHolder(p.symbol) && free > EPS) {
            // Its own prefix (cyrus-p-, "protect"), not cyrus-x-: every whole-account sale (the close-outs, the loss stop and its retry, `flatten`)
            // treats an open cyrus-x- sell as a sale of ours still working and leaves it alone, but must cancel a fresh stop like any exit.
            // The exit pair (Michael's approval of 2026-11-21, answer 2): with `protectWithPair`, the pair first; a definite refusal of it is
            // followed at once by the plain stop (client id ending "b"), and a definite refusal of that by the market sale below. An unclear
            // answer at either step ends the chain. The same prefix for the pair, so everything that knows a fresh stop knows the pair.
            // Michael's answer of 2026-11-21 (afternoon): at most one pair try per position, so a pair refused in an earlier round of this sale is
            // not asked for again in a later round (the caller remembers it for later tries).
            const pairAsk = pairRefusedIn.has(p.symbol) ? undefined : o.protectWithPair?.[p.symbol];
            const steps2: Array<"pair" | "stop"> = pairAsk ? ["pair", "stop"] : ["stop"];
            let pairSentAt: number | null = null;
            let placed = false;
            for (const kind of steps2) {
              const asPair = kind === "pair" && pairAsk !== undefined;
              const sid = `cyrus-p-${o.tradeDate.replaceAll("-", "")}-${p.symbol}-${this.d.now().getTime().toString(36)}-s${round}${kind === "stop" && pairAsk ? "b" : ""}`;
              const sentAtMs = this.d.now().getTime();
              if (asPair) {
                pairSentAt = sentAtMs;
                try {
                  o.onPairAsk?.();
                } catch {
                  /* bookkeeping must never break a sale */
                }
              }
              const st = await this.d.gate.sell({ symbol: p.symbol, qty: free, clientOrderId: sid, reason: asPair ? `${o.reason}, as an exit pair` : `${o.reason}, as a fresh stop`, stopPrice, ...(asPair ? { takeProfitPrice: pairAsk.takeProfitPrice } : {}), raiseSale }, gateTimer);
              const answeredAtMs = this.d.now().getTime();
              if (st.status === "sent") {
                const times = freshStopTimes(p.symbol, sentAtMs, answeredAtMs, true, round);
                result.freshStop = { symbol: p.symbol, qty: free, stopPrice, clientOrderId: sid, orderId: st.order.id, sentAtMs, answerMs: answeredAtMs - sentAtMs, ...(asPair ? { pair: { takeProfitPrice: pairAsk.takeProfitPrice } } : {}), ...(!asPair && pairSentAt !== null ? { afterPairRefusedMs: sentAtMs - pairSentAt } : {}), ...(times ? { times } : {}) };
                steps.sells.push({ symbol: p.symbol, qty: free, at: stamp() });
                try {
                  result.heldAfter = Object.fromEntries((await heldNow()).map((x) => [x.symbol, x.qty]));
                } catch {
                  /* only for the record */
                }
                result.remaining = [p.symbol];
                placed = true;
                break;
              }
              // A definite refusal: Alpaca answered in the 400s (not 429). For the pair also our own client's refusal before sending (status 0:
              // nothing was sent, for example the stop not 1 cent below the limit), so the plain stop is tried.
              const definite = st.status === "error" && st.httpStatus !== undefined && ((st.httpStatus >= 400 && st.httpStatus < 500 && st.httpStatus !== 429) || (asPair && st.httpStatus === 0));
              if (!definite) {
                // Unclear (a network error, a timeout, a 5xx) or refused by our own sell gate: the stop (or pair) may exist, so no market sale on top
                // of it; the next order sync looks again.
                result.errors.push(`round ${round}: ${p.symbol}: ${asPair ? "exit pair" : "fresh stop"} not confirmed: ${st.reason}`);
                // `sentToAlpaca: false`: our own sell gate stopped it before any request (the briefs leave it out of the stops sent).
                this.d.log?.("fresh_stop_unclear", { symbol: p.symbol, stopClientOrderId: sid, qty: free, stopPrice, reason: st.reason.slice(0, 160), sentToAlpaca: !(st.status === "refused" || (st.status === "error" && st.notSent === true)), ...(asPair ? { pair: true, takeProfitPrice: pairAsk.takeProfitPrice } : {}), ...(o.freshStopNote ?? {}), times: freshStopTimes(p.symbol, sentAtMs, answeredAtMs, false, round) ?? null });
                result.freshStopUnclear = { symbol: p.symbol, qty: free, stopPrice, clientOrderId: sid, sentAtMs, ...(asPair ? { pair: { takeProfitPrice: pairAsk.takeProfitPrice } } : {}) };
                result.remaining = [p.symbol];
                return done();
              }
              this.d.gate.invalidate();
              if (asPair) {
                pairRefusedIn.add(p.symbol);
                result.pairRefused = st.reason.slice(0, 160);
                this.d.log?.("exit_pair_refused", { symbol: p.symbol, pairClientOrderId: sid, qty: free, stopPrice, takeProfitPrice: pairAsk.takeProfitPrice, reason: st.reason.slice(0, 160), httpStatus: st.status === "error" ? (st.httpStatus ?? null) : null });
                continue; // answer 2: the plain stop at once
              }
              result.freshStopRefused = st.reason.slice(0, 160);
              this.d.log?.("fresh_stop_refused", { symbol: p.symbol, stopClientOrderId: sid, qty: free, stopPrice, reason: st.reason.slice(0, 160), httpStatus: st.status === "error" ? (st.httpStatus ?? null) : null, ...(pairSentAt !== null ? { afterPairRefused: true } : {}), ...(o.freshStopNote ?? {}), times: freshStopTimes(p.symbol, sentAtMs, answeredAtMs, false, round) ?? null });
              // Falls through to the market sale below, as before A4.
            }
            if (placed) return done();
          }
          if (own && !(free > EPS)) {
            // Michael's decision 1 of 2026-11-24 (the SUNB false alert of that morning: a remainder sold out by its own take-profit while a
            // newer entry held the symbol under its own bracket; the sale read the newer entry's shares as the remainder's): "the leftover-share
            // step matches positions by the entry's own id, never by symbol alone, and skips any position that is fully protected."
            // When another order holds the symbol's shares, or every share is under another bracket's working stop (`bracketStopCover`), the
            // entry's own remaining shares are recounted once in this sale by its own id (one lookup). Only that recount ends the sale: none of
            // its own shares left -> nothing more to do (stored as `cleanup_fully_protected` when the stops cover the holding, else
            // `cleanup_own_none_left`). Group 1, round 1 of 2026-11-24: never on the symbol's stops alone (a stop of an entry not yet filled,
            // or one Alpaca already cancelled while its list lags, protects nothing). A hold with no other order visible (Alpaca's hidden hold)
            // keeps today's path and costs no lookup.
            const cover = bracketStopCover(openOrders, p.symbol, cancelIds, o.notProtection ?? []);
            const fully = cover >= p.qty - EPS;
            const heldByOther = openSellOrdersFor(openOrders, p.symbol).some((x) => !cancelIds.includes(x.id));
            if (o.ownRecount && !ownRecounted && (fully || heldByOther)) {
              ownRecounted = true;
              let n: number | null = null;
              try {
                n = await timedRead("orderLookup", () => o.ownRecount!());
              } catch {
                n = null; // unknown: the sale goes on as before
              }
              if (n !== null && !(n > EPS)) {
                if (fully) {
                  (result.fullyProtected ??= []).push(p.symbol);
                  this.d.log?.("cleanup_fully_protected", { symbol: p.symbol, reason: o.reason, round, qty: p.qty, stopCover: cover, recounted: n });
                } else {
                  result.ownNoneLeft = { symbol: p.symbol, recounted: n };
                  this.d.log?.("cleanup_own_none_left", { symbol: p.symbol, reason: o.reason, round, held: p.qty, recounted: n, stopCover: cover });
                }
                result.remaining = [p.symbol];
                return done();
              }
              if (n !== null) ownRecount.set(p.symbol, n);
              // Logging only: the list's stops cover the holding, but the entry's own count says it still holds shares (a stale list).
              if (fully && n !== null) this.d.log?.("cleanup_cover_disagrees", { symbol: p.symbol, reason: o.reason, round, qty: p.qty, stopCover: cover, recounted: n });
            }
          }
          if (!(free > EPS)) {
            // Part A, step 1: held, not free, and no open order visible that would explain it.
            const hidden = !cancelledInAttempt && openSellQty(openOrders, p.symbol) <= EPS && p.qtyAvailable != null && p.qtyAvailable < p.qty - EPS;
            if (hidden) hiddenThisRound.add(p.symbol);
            // Something is still holding the shares; the next round cancels again. Michael's decision of 2026-11-09 (logging only, no
            // request added): say what held them, from the reads already made.
            blocked++;
            // The close-out fix (logging only): the orders shown that this step left out (reported ended), beside Alpaca's list as it came.
            const leftOut = notCountedSells(openOrders, p.symbol, ended, notCounted, stepAt);
            this.d.log?.("sale_blocked", {
              symbol: p.symbol,
              reason: o.reason,
              round,
              qty: p.qty,
              qtyAvailable: p.qtyAvailable ?? null,
              openSellQty: openSellQty(openOrders, p.symbol),
              openSells: openSellOrdersFor(openOrders, p.symbol).slice(0, 5),
              ...(leftOut.length > 0 ? { openSellQtyCounted: openSellQty(openOrders, p.symbol, notCounted), notCounted: leftOut.slice(0, 5), notCountedMore: Math.max(0, leftOut.length - 5) } : {}),
              // Item 3 of 2026-12-04 (logging only): `qtyAvailable` above is null for an invalid value (JSON has no NaN); this keeps it as text.
              ...(invalidFree !== null ? { invalidFreeCount: invalidFree } : {}),
              openListAgeMs: this.d.now().getTime() - openReadAt,
              waitedMs: waited,
              hiddenHold: hidden,
            });
            continue;
          }
          const id = `cyrus-x-${o.tradeDate.replaceAll("-", "")}-${p.symbol}-${this.d.now().getTime().toString(36)}-${round}`;
          const saleAskedAt = this.d.now().getTime(); // decision 2 of 2026-11-25 (logging only)
          const r = await this.d.gate.sell({ symbol: p.symbol, qty: free, clientOrderId: id, reason: o.reason, raiseSale, ...(ended ? { ended } : {}), ...(lastCheck ? { lastCheck } : {}) }, gateTimer);
          try {
            if (checks && checks.sales.length < SALE_SALES_STORED) checks.sales.push({ round, qty: free, askedAt: iso(saleAskedAt), answeredAt: iso(this.d.now().getTime()), status: r.status });
          } catch {
            // logging only
          }
          if (r.status === "sent") {
            if (own) (result.ownTarget ??= {})[p.symbol] = (soldBy.get(p.symbol) ?? 0) + cap; // fix A: the recount at this sale
            soldBy.set(p.symbol, (soldBy.get(p.symbol) ?? 0) + free);
            marketSentBy.set(p.symbol, (marketSentBy.get(p.symbol) ?? 0) + free);
            soldThisRound++;
            result.sold.push({ symbol: p.symbol, qty: free });
            steps.sells.push({ symbol: p.symbol, qty: free, at: stamp() });
            try {
              o.onSellSent?.({ symbol: p.symbol, qty: free, clientOrderId: id, atMs: this.d.now().getTime() });
            } catch {
              /* a measurement must never break a sale */
            }
          } else result.errors.push(`round ${round}: ${p.symbol}: ${r.reason}`);
          if (r.status === "refused" && r.marketClosed) {
            // The market is closed: the sale ends here, with what is still held read once more (as when a round's own clock read says closed).
            try {
              result.remaining = (await heldNow()).map((x) => x.symbol);
            } catch {
              result.remaining = ["(could not read positions)"];
            }
            result.flat = result.remaining.length === 0;
            return done();
          }
        }
      }

      // Part A, step 1: nothing sold and every symbol still to sell held with no open order visible: end this attempt now.
      if (o.endWhenHiddenHold && soldThisRound === 0 && hiddenThisRound.size > 0 && [...symbols].every((sym) => (capThisRound.get(sym) ?? need(sym)) <= EPS || hiddenThisRound.has(sym))) {
        result.hiddenHold = [...hiddenThisRound];
        break;
      }

      // 4. Look again after the sells have had a moment to fill (sooner if a fill or cancel for these symbols arrives).
      await pauseFor(symbols, 1_000);
    }

    try {
      const left = await heldNow();
      result.flat = left.length === 0;
      result.remaining = left.map((p) => p.symbol);
      result.heldAfter = Object.fromEntries(left.map((p) => [p.symbol, p.qty]));
      // The symbol no longer held: every share gone, the entry's included (whoever held it alone or not).
      if (own && only) result.ownGone = [...only].filter((sym) => result.heldBefore?.[sym] !== undefined && (result.heldAfter?.[sym] ?? 0) <= EPS);
    } catch {
      result.remaining = result.remaining.length > 0 ? result.remaining : ["(could not read positions)"];
    }
    return done();
  }
}
