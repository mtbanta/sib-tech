// THE MOVED TAKE-PROFIT (Michael's decision of 2026-11-18, with his answers in the session: "moves first", "one bracket only").
//
// In a sale of the whole account (the close-outs, `flatten`, the loss stop's sale, the carried-position sale) and a close-out's retry of
// named symbols, a position whose bracket still rests at Alpaca is sold by moving its take-profit to a selling price (the bid less 1 cent)
// instead of cancelling the exits and selling at market. Alpaca then cancels the stop itself when the take-profit fills, so the position
// keeps its stop until it is sold. Since P-all (2026-12-08) the selling price is the floor, the stop plus 2 cents, see pricedMoves. Paper tests of 2026-11-17 and 2026-11-18: 11 of 11 such moves sold, 0.27 to 1.41 s after the move; in 10
// of them Alpaca cancelled the stop about 2 ms after the fill (in the partly filled one it had cancelled the whole stop at the first partial
// fill, before the move); Alpaca refuses a take-profit at or below the stop (422).
//
// A position qualifies only when (Michael's scope):
//   - a single bracket's take-profit covers the symbol's whole holding and no other sell is open on the symbol (his answer "one bracket only");
//   - the take-profit has filled nothing (partly filled legs keep today's path) and is plainly working (new or accepted);
//   - its stop price is known (the order sync's copy of the entry, or the stored entry rounded as it was sent);
//   - a quote read at the move (one snapshot request) gives a selling limit (bid less 1 cent) at least 2 cents above the stop (3 cents until
//     Michael's decision A of 2026-11-19), and below the
//     take-profit's own limit; the quote may be up to MOVE_QUOTE_MAX_AGE_MS old (30 s, Michael's decision of 2026-11-19); an older quote
//     is used only through its snapshot's latest trade, when that is at most MOVE_TRADE_MAX_AGE_MS old (Michael's decision 4 of 2026-11-25).
//     Since option P (Michael's item a of 2026-12-07, night): a quote at most MOVE_FRESH_QUOTE_MS old whose bid less 1 cent is at least 2
//     cents above the stop keeps that price; every other position with a quote is priced at the floor, the stop plus 2 cents (pricedMoves).
//     Since P-all (Michael's item 1 of 2026-12-08, about 4:05 PM CT; MOVE_PRICE_ALL_AT_FLOOR): every position with a quote is priced at
//     the floor, whatever the quote's age or bid; the quote is kept for the record only. Since Michael's item 3 of 2026-12-08 (evening), a
//     position with no quote at all is priced at the floor too (`floorWhy` "no_quote").
//     Since option A (same item): up to MOVE_PARALLEL replaces in flight at once, in the sell gate's lane (SellGate.replaceInLane).
// Everything else keeps today's path. The order of a sale with moves (his answer "moves first"): the replaces are sent, the sale waits up to
// MOVE_FILL_WAIT_MS for them (ending early when the live updates report every one filled), then today's path runs unchanged for whatever is
// still held: its cancel of every order (or, in a close-out's retry of named symbols, the single cancels from a fresh open list) also
// cancels a moved take-profit that did not fill, and the shares are sold at market, as today. That is the fallback. At a scheduled close-out's
// first try the wait can go on past MOVE_FILL_WAIT_MS while a sale is still selling (FILL_WAIT_EXTRA_PIECE_MS, 2026-12-29).
//
// Research input for a human decision, never an instruction to act. Paper trading only.
import type { Order, Position } from "./alpaca-trading.ts";
import type { TradeUpdate } from "./order-stream.ts";
import { OPEN_STATUSES, flattenLegs } from "./sells.ts";
import { isExitPair, pairStopLeg } from "./exit-pair.ts";

// The switch (one constant, so the release can ship with it off if a review stalls).
export const MOVED_TAKE_PROFIT = { on: true };
// The selling limit: the bid less this, in dollars (option P; under P-all, MOVE_PRICE_ALL_AT_FLOOR on, it only labels `floorWhy`).
export const MOVE_BELOW_BID = 0.01;
// The smallest gap between the selling limit and the stop. Michael's decision A of 2026-11-19 (evening): "lower the move's margin from 3
// cents to 2 cents above the stop" (it was 3, the smallest gap Alpaca had accepted on paper on 2026-11-18; 1 or 2 cents was not tested).
// Inferred, not measured: Alpaca's refusal text ("take_profit.limit_price must be > stop_loss.stop_price") suggests any gap above the stop
// is accepted; a refused replace is stored with Alpaca's answer and the shares are sold by today's path, so a refusal costs one request.
// At the flatten of 2026-11-19 every skip was this rule: with 2 cents, 8 more of its 14 skipped positions would have qualified.
export const MOVE_MIN_ABOVE_STOP = 0.02;
// The margin in whole cents, for the skip reasons' wording.
export const MOVE_MIN_ABOVE_STOP_CENTS = Math.round(MOVE_MIN_ABOVE_STOP * 100);
// How long a move may take to fill before today's path takes over. It was 2 s (Michael, 2026-11-18: "no fill within 2 s falls back") until
// Michael's decision of 2026-12-08 (evening), word for word: "Fill wait: change it from 2 s to 3 s." R1_VIEW_MAX_AGE_MS below is derived
// from this and so grew by 1 s with it (8 s to 9 s), by itself; R1_MIN_LEFT_MS (1,300 ms) is unchanged.
export const MOVE_FILL_WAIT_MS = 3_000;
// The fill wait's count of turns, a backstop against a hot loop (the wait is bounded by time, MOVE_FILL_WAIT_MS after the last move was
// sent, and ends early once every accepted move has filled; no request is awaited inside it; with R1 on, R1 can fire at most one replace
// per move, none under P-all). Michael's answer of 2026-12-08 (evening), word for word: "Yes, raise the fill wait's wake-up cap so a burst
// of updates can't end the 3 s wait early. Keep a cap (a limit still applies), sized with headroom above 3 s at a burst pace." Each live
// update for the moved symbols wakes the wait for one turn. The burst pace: one update every MOVE_WAIT_BURST_MS (10 ms, five times as fast
// as the 50 ms pace of the test of 2026-11-18). The cap is twice the turns such a burst needs to fill the whole wait, plus 20 per move (a
// move makes 3 or 4 updates: replaced, new, fill, the stop's cancel) and, with R1, 2 more per move (R1's wake-ups at a due time). 600 + 20
// per move (+ 2 per move with R1) for a 3 s wait; a wait the cap ends (not the clock) writes one `move_wait_cap_reached` row (sells.ts); it was a fixed 40 + 20 per move, sized for 2 s, which
// a burst of one update every 50 ms used up at exactly 3,000 ms. Derived from MOVE_FILL_WAIT_MS, so it follows the wait if that changes.
export const MOVE_WAIT_BURST_MS = 10;
export function moveWaitCap(accepted: number, r1: boolean, waitMs = MOVE_FILL_WAIT_MS): number {
  return 2 * Math.ceil(waitMs / MOVE_WAIT_BURST_MS) + 20 * accepted + (r1 ? 2 * accepted : 0);
}
// The fill wait's extra time (Michael's yes of 2026-12-29, entry 244), word for word: "when the 3-second fill wait ends, keep waiting only while
// at least one unfinished sale has sold a piece in the last 1.6 seconds. Never wait more than 5 seconds after the last move was sent. End at once
// when everything has sold, or when no unfinished sale has sold a piece in the last 1.6 seconds." Only for a sale given `extraFillWait` (the
// first try of a scheduled close-out: the worker's four callers); every other sale, and every retry, keeps the 3 s and the old cap. Its cap is
// 1,000 plus 20 a move (moveWaitCap with FILL_WAIT_EXTRA_MAX_MS), counted over the 3 s and the extra time together. MOVE_FILL_WAIT_MS and what is
// derived from it (R1's limits) do not change. A piece's age is counted on the worker's own clock, from when the live updates told of it.
export const FILL_WAIT_EXTRA_PIECE_MS = 1_600;
export const FILL_WAIT_EXTRA_MAX_MS = 5_000;
// The longest single pause inside the extra time: how late a loss stop or lost live updates can be seen (an update for a moved stock wakes the
// wait at once). No request is made at a turn.
export const FILL_WAIT_EXTRA_LOOK_MS = 100;
export type ExtraWaitEnd = "all sold" | "no recent piece" | "the 5-second limit" | "the wake-up cap" | "a sale that goes first" | "live updates lost";
// A quote older than this is not used (the position takes today's path). Michael's decision of 2026-11-19 (about 11:20 AM CT): 30 s, was 5 s.
// The age is that of the feed's own last quote change, not of the read: on the free IEX feed, at the 10:30 close-out of 2026-11-19, 6 of 10
// brackets had quotes 5.5 to 94 s old in a read made at the move. Relying on the fallback: the stop stays live while the move waits, a limit
// at or below the real bid fills at the real bid, a limit above it rests and falls back after MOVE_FILL_WAIT_MS, and a stray low bid fails
// the margin rule (MOVE_MIN_ABOVE_STOP).
export const MOVE_QUOTE_MAX_AGE_MS = 30_000;
// Michael's decision 2 of 2026-11-24: "When the bid is below the stop but the latest trade (from the same snapshot) is above it, price the
// move from the latest trade minus 1 cent; today's fallback still applies if it does not fill." With his answer on the trade's age: "10 s
// limit on the latest trade's age." On the free IEX feed a thin name's bid can sit far below the market (BIP, SJM, SNDK and SUNB at the
// 10:30 close-out of 2026-11-24, by up to 6.6 dollars; their market sales then filled above their stops). The trade-priced limit must
// still pass every other rule (the 2 cent margin above the stop, below the old take-profit). The quote's own age was checked first until
// Michael's decision 4 of 2026-11-25: since then a quote over MOVE_QUOTE_MAX_AGE_MS old with a trade at most this old is priced from the
// trade (`priceFrom` "trade_stale_quote", see pricedMoves), and with no such trade it is still skipped.
export const MOVE_TRADE_MAX_AGE_MS = 10_000;
// Close-out speed, option P-where-today-fails (Michael's item a of 2026-12-07, night, proposal E, builds/c2-proposal-2026-12-06-closeout-speed.md):
// "where today's move would price from the latest trade, use a quote over a few seconds old, or skip for price, price it at the stop plus 2
// cents; a fresh bid keeps the bid less 1 cent". A quote is fresh when it is at most this old (inclusive: exactly 3,000 ms is fresh,
// 3,001 ms is not). It was 5 s (CC's reading P1) until Michael's item c of 2026-12-08 (about 7:28 AM CT): ""a few seconds" becomes 3
// seconds". Since option P, MOVE_QUOTE_MAX_AGE_MS and MOVE_TRADE_MAX_AGE_MS no longer decide a price: they only label why a move
// was priced at the floor (`floorWhy` "trade", today's trade route).
// Under P-all (MOVE_PRICE_ALL_AT_FLOOR on) this, MOVE_BELOW_BID and the trade's age decide no price either: they only label `floorWhy`
// for the records ("stale_quote", "fresh_bid", "trade", "under_floor").
export const MOVE_FRESH_QUOTE_MS = 3_000;
// P-all (Michael's item 1 of 2026-12-08, about 4:05 PM CT, word for word: "P-all: every close-out move is priced at the stop plus 2 cents,
// whatever the quote's age (keep reading the snapshot, for the records only). Today's evidence: 28 of 28 floor-priced moves accepted across
// three close-outs. Keep recording any refused replace with Alpaca's exact text. Group 1 and group 2."). On: every move is priced at the
// floor (moveFloor), whatever the quote's age or bid; the snapshot is still read and kept on each move's row for the record. Since Michael's
// item 3 of 2026-12-08 (evening) that includes a position with no quote at all ("A position with no quote at all should get its P-all move
// at the stop plus 2 cents like every other position, since the floor price needs no quote. Keep recording that the quote was missing."):
// `floorWhy` "no_quote", bid, ask and quote age null. Off: exactly option P (a fresh bid whose bid less 1 cent is at or above the floor
// keeps that price; no quote at all is skipped, "no quote"). A switch only so that the R1 tests can
// still drive moves priced above the floor (CC's decision of 2026-12-08), and a one-line rollback to option P; no command, setting or
// Discord control reaches it. Under P-all R1 finds every move already at the floor (its `r1_skipped` "already at floor"), so R1 and its
// fix 1 do not fire while this is on.
export const MOVE_PRICE_ALL_AT_FLOOR = { on: true };
// Bounds on the phase (the advisor's point: one hung replace is 10 s): at most this many replaces in one sale, and none sent once this
// long has passed since the phase began. What is not moved takes today's path.
export const MOVE_MAX_PER_SALE = 30;
export const MOVE_SEND_WINDOW_MS = 3_000;
// Close-out speed, option A (Michael's item a of 2026-12-07, night): "up to 4 replaces at once in a bounded lane that never gets in the way of
// a sell's check; the 3 s window and 30-move cap stay as backstops; after an unclear or 429 answer, send no more". At most this many replaces
// are in flight at once (CC's reading A1). The window and the cap above still bound the whole phase; no retry is added.
export const MOVE_PARALLEL = 4;
// Option P's record of a refused replace (CC's reading P4: "Alpaca's whole message text, not shortened"): the answer's body is stored whole
// up to this many characters, a guard against a runaway body only (Alpaca's refusals seen so far are under 200 characters).
export const MOVE_ALPACA_TEXT_MAX = 10_000;
// Time limits (measured on paper on 2026-11-18: a replace answered in 50 to 244 ms, median 58; a market-data quote in 46 to 405 ms, median
// 68). A replace without an answer in this time is unclear (it may have happened); no further replace is sent in that sale.
export const MOVE_REPLACE_TIMEOUT_MS = 2_000;
export const MOVE_QUOTE_TIMEOUT_MS = 1_000;
// The sale's own read of positions and open orders may serve the replaces' check for this long (a replace adds no shares, so a read a few
// seconds old cannot let it oversell: Alpaca keeps the order's own quantity, already held against the position).
export const MOVE_VIEW_MAX_AGE_MS = MOVE_SEND_WINDOW_MS + 1_000;
// The stop prices come from what the worker holds in memory (the order sync's copy, the cached entry); one time limit for the whole lookup
// (group 1, round 1: a cache miss reaches the database, which can be slow exactly when it is in trouble). What is not found by then is unknown
// and takes today's path.
export const MOVE_STOPS_TIMEOUT_MS = 300;
// The client id a replacement carries. The 1-share paper test of 2026-11-18 (12:17 PM CT, Michael's yes) showed Alpaca keeps the client id
// asked for on a replaced take-profit (both replaces), finds the order by it, and shows it in the open list and in the entry's legs, in the
// same group. Never `cyrus-x-`: every whole-account sale treats an open cyrus-x- sell as its own market sale still working (the close-out
// then waits for it to its deadline, and the fallback after the fill wait would never run). The new id is also tracked (MoveWatch), whatever it is.
export const MOVE_CLIENT_ID_PREFIX = "cyrus-m-";
export const MOVE_SETS_CLIENT_ID = { on: true };
// R1 (Michael's item b of 2026-12-07, night: "when a move is partly filled and no further piece comes within a short grace (set from the gaps
// between pieces in Alpaca's fill records, Friday and today), replace its limit once at the stop plus 2 cents; one per position per
// close-out, no loop; any refusal or unclear answer leaves today's path"). The grace: CC's decision of 2026-12-07 (8:15 PM CT, C2 log, "R1's
// grace measured from Alpaca's fill records"): the gaps between a move's pieces ran about 470 to 1,970 ms and leftovers ended 356 to 1,710 ms
// after their last piece, so no value separates "more pieces are coming" from "it has stopped"; 300 ms, acting inside today's fill wait,
// whose own timing is unchanged. It will also replace moves that were about to finish (estimated 3 to 7 extra replaces a close-out),
// accepted for the live test. The time is counted on the worker's clock, from when the live updates told it of the move's latest piece.
export const R1_GRACE_MS = 300;
// The sale's own read serves R1's replace check for this long (the lane's own cap is 10 s): the send window, the last replace's time limit and
// the fill wait, plus 1 s (9 s since the fill wait became 3 s, Michael's decision of 2026-12-08 evening; it was 8 s). Like the move's, R1's replace sends no quantity (Alpaca keeps the order's own), so an older read cannot let it
// oversell; the check is today's lane check (the shares named no more than held at that read).
export const R1_VIEW_MAX_AGE_MS = MOVE_SEND_WINDOW_MS + MOVE_REPLACE_TIMEOUT_MS + MOVE_FILL_WAIT_MS + 1_000;
// R1 never extends the fill wait or delays the cancel of every order after it (CC's reading R1-5): nothing waits for an R1 replace. It is
// sent only while at least this much of the fill wait is left, so its answer is expected before the wait ends and the cancel of every order
// finds R1's order in force, not one Alpaca is still replacing (Alpaca refuses to cancel that one; R1's resting order would then hold the
// sale's wait for its shares to come free, up to its 6 s bound, for every symbol: group 1, round 1 of R1, measured in the simulator).
// 1,300 ms: CC's choice (option a of group 1's round 1 finding, for Michael to confirm): proposal E records replaces at 2:45 held 0.4 to
// 1.2 s at Alpaca; answers are usually 50 to 250 ms on paper. Its request's time limit is what is left of the fill wait, at most
// MOVE_REPLACE_TIMEOUT_MS; the client never waits less than R1_CLIENT_TIMEOUT_FLOOR_MS, which this minimum is above. A replace Alpaca still
// holds past the wait's end can still slow the close-out's leftovers, up to that 6 s bound (the residual risk, for Michael) (before fix 1,
// or when its re-cancel is refused or unclear).
export const R1_MIN_LEFT_MS = 1_300;
// The Alpaca client's own floor on a replace's time limit (AlpacaTrading.replaceOrder: `Math.max(500, Math.min(timeoutMs, 10_000))`; a
// structure test pins it): the limit it really uses is at least this, whatever is asked. R1's row records that effective limit.
export const R1_CLIENT_TIMEOUT_FLOOR_MS = 500;
// The close-outs remembered for "one per position per close-out" (the oldest is forgotten first): bounded memory.
export const R1_CLOSEOUTS_KEPT = 16;
// R1's late fills (Michael's item of 2026-12-08, word for word: "R1 records a fill that arrives after the fill wait ends (records only). The
// 1.3-second margin stays as is."). The `r1_replace` row is completed from the live updates seen when it is written, and only a fill that
// completes the move sets its fill fields; at the 10:30 close-out of 2026-12-08 EQH's R1 order sold 1 share 83 ms after the fill wait ended
// and its row showed no fill. So each R1 request sent is also watched, apart from the move's own watch (never cleared by `reset`, read by
// nothing that decides anything), and every fill of R1's order the worker hears after the fill wait ended is written as one `r1_late_fill`
// row. Bounds: a watch lasts at most R1_LATE_WINDOW_MS after its fill wait ended, ends at its order's final update (filled, cancelled, expired,
// rejected) and after R1_LATE_ROWS_MAX rows; at most R1_LATE_WATCHED watches are kept (the oldest dropped first). No request, no wait.
export const R1_LATE_WINDOW_MS = 60_000;
export const R1_LATE_ROWS_MAX = 10;
export const R1_LATE_WATCHED = 64;

const EPS = 1e-9;
const floorCents = (x: number): number => Math.floor(x * 100 + 1e-9) / 100;

export interface MoveCandidate {
  symbol: string;
  qty: number;
  legId: string;
  groupId: string;
  oldLimit: number;
  stopPrice: number;
  // The exit pair (2026-11-21): set for a remainder's pair, with the ids of its stop leg(s) as listed (MoveWatch tracks a pair by its orders'
  // ids, since Alpaca may give a pair no group id).
  pair?: { legIds: string[] };
}
export interface MovePlan extends MoveCandidate {
  limit: number;
  // The quote at the move; null only for a position with no quote at all, moved at the floor under P-all (`floorWhy` "no_quote", Michael's
  // item 3 of 2026-12-08, evening).
  bid: number | null;
  ask: number | null;
  quoteAgeMs: number | null;
  // The snapshot's latest trade (null when it carried none): for the record, and the price itself when `priceFrom` is "trade" or
  // "trade_stale_quote".
  tradePrice: number | null;
  tradeAgeMs: number | null;
  // Which price the limit came from. Since option P (Michael's item a of 2026-12-07, night): "bid" (a fresh bid, the bid less 1 cent, at or
  // above the floor) or "floor" (the stop plus 2 cents). "trade" and "trade_stale_quote" (decisions 2 of 2026-11-24 and 4 of 2026-11-25)
  // are no longer produced; they stay in the type for rows stored before. Under P-all (MOVE_PRICE_ALL_AT_FLOOR on) only "floor".
  priceFrom: "bid" | "floor" | "trade" | "trade_stale_quote";
  // The floor (the stop plus MOVE_MIN_ABOVE_STOP, rounded UP to the cent), for every move.
  floor: number;
  // Why a move was priced at the floor (null when priced from the bid): "stale_quote" (the quote is over MOVE_FRESH_QUOTE_MS old, with or
  // without a trade), "trade" (a fresh bid under the stop with a trade at most MOVE_TRADE_MAX_AGE_MS old above it: today's trade route),
  // "under_floor" (a fresh bid whose price is under the floor, the old "price within 2 cents of the stop" skip), and under P-all
  // "fresh_bid" (a fresh bid whose price less 1 cent is at or above the floor: option P would have priced from the bid, except where that
  // price was also at or above the take-profit's own limit, `oldLimit`, which option P skipped, "take-profit already at or below the
  // price", and sold at market; both are on the row, so such rows can be told apart), and under P-all "no_quote" (no quote at all for the
  // symbol: bid, ask and quote age null; option P skipped it, "no quote"; Michael's item 3 of 2026-12-08, evening). Records only.
  floorWhy: FloorWhy | null;
}
export type FloorWhy = "stale_quote" | "trade" | "under_floor" | "fresh_bid" | "no_quote";
// Why a position was not moved (Michael's request of 2026-11-19: stored for every position skipped, in every move phase). The prices are
// given where the step that skipped it knew them.
export type Skip = { symbol: string; why: string; stopPrice?: number; oldLimit?: number; bid?: number; quoteAgeMs?: number; tradePrice?: number | null; tradeAgeMs?: number | null };
// A quote as the move reads it (the latest trade only when the snapshot carried one).
export type QuoteIn = { bid: number; ask: number; atMs: number; tradePrice?: number; tradeAtMs?: number };

// Step 1, from the reads the sale already makes (no request): the positions whose one bracket could be moved, before any price is known.
// Without `stopFor` the stop is not checked here (`stopPrice` is NaN): the sale then looks the stops up for these candidates (withStops).
// The trailing stop (2026-11-30): a raised stop Alpaca lists on its own (`isRaisedStop`, or its client id) is its bracket's stop, not a second
// open sell.
export function structuralCandidates(positions: Position[], open: Order[], stopFor?: (leg: Order) => number | null, isRaisedStop?: (o: Order) => boolean): { candidates: MoveCandidate[]; skipped: Skip[] } {
  const candidates: MoveCandidate[] = [];
  const skipped: Skip[] = [];
  for (const p of positions) {
    if (!(p.qty > EPS)) continue;
    const sells: Order[] = [];
    for (const o of open) for (const x of [o, ...flattenLegs(o)]) if (x.symbol === p.symbol && x.side === "sell" && OPEN_STATUSES.has(x.status)) sells.push(x);
    const unique = [...new Map(sells.map((x) => [x.id, x])).values()].filter((x) => !(x.type !== "limit" && (isRaisedStop?.(x) || x.clientOrderId.startsWith("cyrus-t-"))));
    // The exit pair (Michael's approval of 2026-11-21): a remainder's pair (cyrus-p-, an OCO whose parent is the take-profit limit and whose
    // child is the stop) counts as one sell: its parent with its own stop leg, when listed, and nothing else open on the symbol. It is moved
    // like a bracket's take-profit, by the same rules. A pair whose stop leg is listed as a separate top-level sell is not recognised (more
    // than one sell open: today's path).
    const pairs = unique.filter((x) => isExitPair(x) && x.legs !== undefined);
    if (pairs.length === 1 && unique.every((x) => x.id === pairs[0]!.id || flattenLegs(pairs[0]!).some((l) => l.id === x.id))) {
      const pp = pairs[0]!;
      const leg = pairStopLeg(pp);
      if (!(pp.status === "new" || pp.status === "accepted") || pp.filledQty > EPS || pp.limitPrice === null) {
        skipped.push({ symbol: p.symbol, why: pp.filledQty > EPS ? "exit pair's take-profit partly filled" : `exit pair ${pp.status}` });
        continue;
      }
      if (leg && !OPEN_STATUSES.has(leg.status)) {
        skipped.push({ symbol: p.symbol, why: `exit pair's stop ${leg.status}` });
        continue;
      }
      if (Math.abs(pp.qty - p.qty) > EPS || (p.qtyAvailable != null && p.qtyAvailable > EPS)) {
        skipped.push({ symbol: p.symbol, why: "the exit pair does not cover the whole holding" });
        continue;
      }
      // The stop price: from the pair's own stop leg when listed, else from `stopFor` (the worker's memory of the pair it placed).
      const stop = leg?.stopPrice ?? (stopFor ? stopFor(pp) : NaN);
      if ((leg || stopFor) && (stop === null || !(stop > 0))) {
        skipped.push({ symbol: p.symbol, why: "stop price unknown" });
        continue;
      }
      candidates.push({ symbol: p.symbol, qty: p.qty, legId: pp.id, groupId: pp.groupId || `pair-${pp.id}`, oldLimit: pp.limitPrice, stopPrice: stop ?? NaN, pair: { legIds: flattenLegs(pp).map((l) => l.id) } });
      continue;
    }
    if (unique.length !== 1) {
      skipped.push({ symbol: p.symbol, why: unique.length === 0 ? "no take-profit open" : "more than one sell open" });
      continue;
    }
    const tp = unique[0]!;
    if (tp.type !== "limit" || tp.orderClass !== "bracket" || tp.limitPrice === null || !tp.groupId) {
      skipped.push({ symbol: p.symbol, why: "the open sell is not a bracket's take-profit" });
      continue;
    }
    if (!(tp.status === "new" || tp.status === "accepted") || tp.filledQty > EPS) {
      skipped.push({ symbol: p.symbol, why: tp.filledQty > EPS ? "take-profit partly filled" : `take-profit ${tp.status}` });
      continue;
    }
    if (Math.abs(tp.qty - p.qty) > EPS || (p.qtyAvailable != null && p.qtyAvailable > EPS)) {
      skipped.push({ symbol: p.symbol, why: "the take-profit does not cover the whole holding" });
      continue;
    }
    const stop = stopFor ? stopFor(tp) : NaN;
    if (stopFor && (stop === null || !(stop > 0))) {
      skipped.push({ symbol: p.symbol, why: "stop price unknown" });
      continue;
    }
    candidates.push({ symbol: p.symbol, qty: p.qty, legId: tp.id, groupId: tp.groupId, oldLimit: tp.limitPrice, stopPrice: stop ?? NaN });
  }
  return { candidates, skipped };
}

// The candidates whose stop price is known (by take-profit leg id); the others take today's path.
export function withStops(candidates: MoveCandidate[], stops: ReadonlyMap<string, number>): { candidates: MoveCandidate[]; skipped: Skip[] } {
  const out: MoveCandidate[] = [];
  const skipped: Skip[] = [];
  for (const c of candidates) {
    const s = stops.get(c.legId);
    if (!(s !== undefined && s > 0 && Number.isFinite(s))) skipped.push({ symbol: c.symbol, why: "stop price unknown", oldLimit: c.oldLimit });
    // No price can qualify unless the take-profit sits at least the margin plus 1 cent above the stop (the selling limit must be at least
    // MOVE_MIN_ABOVE_STOP above the stop, 2 cents since Michael's decision A of 2026-11-19, and at least 1 cent below the take-profit: so 3
    // cents in all, 4 before). Since decision A a load bracket at the defaults (1 cent up, 2 cents down: exactly 3 cents apart) passes this
    // step, so a sale holding load positions makes the quote read (one market-data request, outside the trading budget, limit 1 s), and such
    // a position moves only at a bid exactly at its take-profit (limit = take-profit less 1 cent = stop plus 2 cents; a higher bid gives a
    // limit at or above the take-profit, which pricedMoves skips); a sale with any move
    // then waits for it (up to MOVE_FILL_WAIT_MS) before today's path. Before decision A such a bracket never qualified and a sale of only
    // such positions made no quote read. An afternoon load window given a wider stop or take-profit (Michael's request of 2026-11-18) can
    // qualify, by this same rule.
    else if (!(c.oldLimit - s >= MOVE_MIN_ABOVE_STOP + 0.01 - EPS)) skipped.push({ symbol: c.symbol, why: `take-profit within ${MOVE_MIN_ABOVE_STOP_CENTS + 1} cents of the stop`, stopPrice: s, oldLimit: c.oldLimit });
    else out.push({ ...c, stopPrice: s });
  }
  return { candidates: out, skipped };
}

// The floor: the stop plus MOVE_MIN_ABOVE_STOP, rounded UP to the cent (never below the stop plus 2 cents, whatever float noise or a
// fraction of a cent the stop carries).
export function moveFloor(stopPrice: number): number {
  return Math.ceil((stopPrice + MOVE_MIN_ABOVE_STOP) * 100 - 1e-6) / 100;
}

// Step 2, with the quote: the selling limit and the margin rule (MOVE_MIN_ABOVE_STOP, 2 cents since Michael's decision A of 2026-11-19).
// P-all (Michael's item 1 of 2026-12-08, about 4:05 PM CT; MOVE_PRICE_ALL_AT_FLOOR on, the default):
//   - no quote at all for the symbol (left out of the quote map): the floor too ("floor", `floorWhy` "no_quote", bid, ask, quote age and
//     trade null). Michael's item 3 of 2026-12-08 (evening), word for word: "A position with no quote at all should get its P-all move at the
//     stop plus 2 cents like every other position, since the floor price needs no quote. Keep recording that the quote was missing." (Until
//     then it was skipped, "no quote".) A failed quote read as a whole (the read itself throws) is not this case: the sale skips every
//     candidate, "quote read failed", unchanged;
//   - every other position: the floor, the stop plus 2 cents ("floor"), whatever the quote's age and bid. `floorWhy` records only what option
//     P would have done: "stale_quote" (over MOVE_FRESH_QUOTE_MS old), "fresh_bid" (fresh, the bid less 1 cent at or above the floor: option P
//     priced from the bid, unless that price was also at or above `oldLimit`, see the next point), "trade" or "under_floor" (fresh, the bid
//     less 1 cent under the floor, as below). It decides no price;
//   - then the same backstops as below. A fresh bid at or above the take-profit plus 1 cent, which option P skipped ("take-profit already at
//     or below the price") and sold at market, is now moved at the floor; its row is labelled "fresh_bid" too (no label of its own), and is
//     told apart by its bid less 1 cent at or above its `oldLimit`.
// With MOVE_PRICE_ALL_AT_FLOOR off, exactly option P, as follows.
// Option P-where-today-fails (Michael's item a of 2026-12-07, night; CC's readings P1 and P2, for Michael to confirm):
//   - no quote at all for the symbol: skipped, as before ("no quote");
//   - a quote at most MOVE_FRESH_QUOTE_MS old: the bid less 1 cent when that is at or above the floor ("bid", as before); else the floor
//     ("floor"; `floorWhy` "trade" where today's decision 2 of 2026-11-24 would have priced from the latest trade, else "under_floor",
//     where today's rule skipped for "price within 2 cents of the stop");
//   - a quote over MOVE_FRESH_QUOTE_MS old (with or without a trade): the floor ("floor", `floorWhy` "stale_quote"; today's "quote N s old"
//     skip and decision 4 of 2026-11-25's trade route both become this);
//   - then, as before, the limit must be below the take-profit's own limit ("take-profit already at or below the price" otherwise). The
//     floor always is: withStops lets through only take-profits at least 3 cents above the stop.
// The margin check stays as a backstop (the floor always passes it). The bid, the trade, both ages and the floor are kept for the record.
export function pricedMoves(candidates: MoveCandidate[], quotes: ReadonlyMap<string, QuoteIn>, nowMs: number): { moves: MovePlan[]; skipped: Skip[] } {
  const moves: MovePlan[] = [];
  const skipped: Skip[] = [];
  for (const c of candidates) {
    const q = quotes.get(c.symbol);
    const known = { stopPrice: c.stopPrice, oldLimit: c.oldLimit };
    if (!q) {
      if (!MOVE_PRICE_ALL_AT_FLOOR.on) {
        skipped.push({ symbol: c.symbol, why: "no quote", ...known });
        continue;
      }
      // P-all, no quote (Michael's item 3 of 2026-12-08, evening): the floor needs no quote. The same backstops as a move with a quote.
      const floor = moveFloor(c.stopPrice);
      if (!(floor >= c.stopPrice + MOVE_MIN_ABOVE_STOP - EPS)) {
        skipped.push({ symbol: c.symbol, why: `price within ${MOVE_MIN_ABOVE_STOP_CENTS} cents of the stop`, ...known });
        continue;
      }
      if (!(floor < c.oldLimit - EPS)) {
        skipped.push({ symbol: c.symbol, why: "take-profit already at or below the price (the floor)", ...known });
        continue;
      }
      moves.push({ ...c, limit: floor, bid: null, ask: null, quoteAgeMs: null, tradePrice: null, tradeAgeMs: null, priceFrom: "floor", floor, floorWhy: "no_quote" });
      continue;
    }
    const age = nowMs - q.atMs;
    const tradePrice = typeof q.tradePrice === "number" ? q.tradePrice : null;
    const tradeAgeMs = tradePrice !== null && typeof q.tradeAtMs === "number" ? Math.max(0, nowMs - q.tradeAtMs) : null;
    const seen = { ...known, bid: q.bid, quoteAgeMs: Math.max(0, age), tradePrice, tradeAgeMs };
    const tradeFresh = tradePrice !== null && tradeAgeMs !== null && tradeAgeMs <= MOVE_TRADE_MAX_AGE_MS;
    const floor = moveFloor(c.stopPrice);
    let limit: number;
    let priceFrom: MovePlan["priceFrom"];
    let floorWhy: FloorWhy | null = null;
    if (MOVE_PRICE_ALL_AT_FLOOR.on) {
      // P-all: the floor, whatever the quote's age or bid. `floorWhy` is for the records only (what option P would have done) and decides
      // nothing: "stale_quote", "fresh_bid" (option P would have priced from the bid less 1 cent, or skipped it when that was at or above
      // `oldLimit`), "trade" or "under_floor" (as before).
      limit = floor;
      priceFrom = "floor";
      if (!(age <= MOVE_FRESH_QUOTE_MS)) floorWhy = "stale_quote";
      else if (floorCents(q.bid - MOVE_BELOW_BID) >= c.stopPrice + MOVE_MIN_ABOVE_STOP - EPS) floorWhy = "fresh_bid";
      else floorWhy = q.bid < c.stopPrice - EPS && tradePrice !== null && tradePrice > c.stopPrice + EPS && tradeFresh ? "trade" : "under_floor";
    } else if (!(age <= MOVE_FRESH_QUOTE_MS)) {
      limit = floor;
      priceFrom = "floor";
      floorWhy = "stale_quote";
    } else {
      const fromBid = floorCents(q.bid - MOVE_BELOW_BID);
      if (fromBid >= c.stopPrice + MOVE_MIN_ABOVE_STOP - EPS) {
        limit = fromBid;
        priceFrom = "bid";
      } else {
        limit = floor;
        priceFrom = "floor";
        // For the record only: where today's decision 2 of 2026-11-24 would have priced from the latest trade (the bid below the stop, the
        // same snapshot's trade above it and at most MOVE_TRADE_MAX_AGE_MS old).
        floorWhy = q.bid < c.stopPrice - EPS && tradePrice !== null && tradePrice > c.stopPrice + EPS && tradeFresh ? "trade" : "under_floor";
      }
    }
    if (!(limit >= c.stopPrice + MOVE_MIN_ABOVE_STOP - EPS)) {
      skipped.push({ symbol: c.symbol, why: `price within ${MOVE_MIN_ABOVE_STOP_CENTS} cents of the stop`, ...seen });
      continue;
    }
    if (!(limit < c.oldLimit - EPS)) {
      skipped.push({ symbol: c.symbol, why: priceFrom === "floor" ? "take-profit already at or below the price (the floor)" : "take-profit already at or below the price", ...seen });
      continue;
    }
    moves.push({ ...c, limit, bid: q.bid, ask: q.ask, quoteAgeMs: Math.max(0, age), tradePrice, tradeAgeMs, priceFrom, floor, floorWhy });
  }
  return { moves, skipped };
}

// One move as the sale and the live updates saw it. Stored once as `take_profit_moved` (Michael: "accepted or refused with Alpaca's answer,
// stop cancelled by Alpaca, time to fill, fallback used"). Built from the live updates only: no lookup is made for it.
export interface MoveRow {
  // The exit pair (2026-11-21): true when the order moved was a remainder's exit pair (its parent), not a bracket's take-profit.
  pair?: true;
  reason: string;
  symbol: string;
  qty: number;
  oldId: string;
  newId: string | null;
  groupId: string;
  limit: number;
  oldLimit: number;
  stopPrice: number;
  // Null only for a move made with no quote at all (`floorWhy` "no_quote", see MovePlan).
  bid: number | null;
  quoteAgeMs: number | null;
  // The snapshot's latest trade at the move, for the record (Michael's request of 2026-11-19); null when it carried none.
  tradePrice: number | null;
  tradeAgeMs: number | null;
  // Michael's decision 2 of 2026-11-24: the price the limit came from ("bid", or "trade" when the bid was below the stop); Michael's
  // decision 4 of 2026-11-25: "trade_stale_quote" when the quote was over 30 s old and the trade at most 10 s old. Since option P
  // (Michael's item a of 2026-12-07, night): "bid" or "floor" only, with the floor and why (see MovePlan). Since P-all (2026-12-08):
  // "floor" only, `floorWhy` for the record.
  priceFrom: "bid" | "floor" | "trade" | "trade_stale_quote";
  floor: number;
  floorWhy: FloorWhy | null;
  sentAtMs: number;
  answerMs: number;
  // Option A (Michael's item a of 2026-12-07, night; CC's reading A5): when the request itself went to Alpaca (after the gate's check; null
  // when it never did), and how many of this sale's replaces were in flight at that moment, this one included (at most MOVE_PARALLEL).
  requestSentAtMs: number | null;
  inFlight: number | null;
  accepted: boolean;
  // Alpaca's answer when not accepted (its status code and message), or "unclear" (no answer: the replace may have happened).
  answer: string | null;
  // Option P's record (CC's reading P4): when Alpaca refused the replace (a 4xx), its whole answer text as it came, not shortened (the
  // response body; at most MOVE_ALPACA_TEXT_MAX characters, far above any answer seen); null otherwise.
  alpacaText: string | null;
  httpStatus: number | null;
  clientId: string | null;
  // From the live updates: the replacement's fill (Alpaca's time, less the worker's time at the send: two clocks, so a guide to within
  // the clocks' difference) and the shares it had filled (a partial fill shows fewer than `qty`), and the stop's cancel.
  filledAtMs: number | null;
  timeToFillMs: number | null;
  filledQtySeen: number | null;
  // True only when the live updates showed the moved take-profit filled BEFORE today's path sent any cancel and showed the stop cancelled
  // (then only Alpaca can have cancelled it); false only when they showed the moved take-profit cancelled with nothing filled (today's path
  // cancelled the bracket); null otherwise (not known).
  stopCancelledByAlpaca: boolean | null;
  // From the sale's first read of positions after the wait (no extra request): true when the symbol was still held, so today's path had
  // shares to cancel and sell; false when they were gone; null when that read failed. Whether the live updates were connected at the start.
  fallback: boolean | null;
  // Michael's request of 2026-11-19: whether the backup step actually sold. The shares of this symbol that today's path (the fallback's
  // market sales, `cyrus-x-`) was sent to sell in this sale after the move; 0 when it sent none (for example the move filled after the read
  // above but before the fallback's cancel, as three moves did on 2026-11-19). Sent, not filled: the close-out's own wait and the order
  // records say when it filled.
  fallbackSoldQty: number;
  liveUpdates: boolean | null;
}

// R1's row (CC's reading R1-6): one per R1 replace whose request went out, stored once as `r1_replace` at the end of the sale, completed from
// the live updates seen by then. Times are the worker's clock in ms unless named Alpaca's.
export interface R1Row {
  pair?: true;
  reason: string;
  // The close-out (worker.ts r1For): R1 fires at most once per position per key.
  key: string;
  symbol: string;
  groupId: string;
  // The move's order R1 replaced (the first replacement), and R1's own (null until known: refused, or an unclear answer not seen since).
  moveId: string;
  newId: string | null;
  qty: number;
  // From the live updates when R1 fired: the shares filled and left (the quantity named to the sell gate; Alpaca keeps the order's own).
  filledQty: number;
  remaining: number;
  moveLimit: number;
  newLimit: number;
  stopPrice: number;
  graceMs: number;
  // The latest piece: Alpaca's time (null when the update carried none) and how long before R1 fired the worker heard of it.
  lastPieceAtMs: number | null;
  sinceLastPieceMs: number;
  firedAtMs: number;
  requestSentAtMs: number | null;
  // The request's effective time limit: what was left of the fill wait as it went out, at most MOVE_REPLACE_TIMEOUT_MS and at least the
  // client's floor (R1_CLIENT_TIMEOUT_FLOOR_MS), as the client uses it.
  timeoutMs: number | null;
  answeredAtMs: number | null;
  inFlight: number | null;
  // "accepted", "refused" (a 4xx other than 429), "rate_limited" (429), "unclear" (no clear answer: it may have happened), "error" (a
  // definite failure that is neither).
  result: "accepted" | "refused" | "rate_limited" | "unclear" | "error";
  answer: string | null;
  httpStatus: number | null;
  alpacaText: string | null;
  clientId: string | null;
  // When the fill wait ends (R1 never moves it), and from the live updates at the end of the sale: when the move completed and whether R1's
  // order was the one that completed it, the time from R1's request to that fill (two clocks, as the move row's), and the shares filled.
  fillWaitEndsAtMs: number;
  filledAtMs: number | null;
  filledByR1: boolean | null;
  timeToFillMs: number | null;
  filledQtyAtEnd: number | null;
  liveUpdates: boolean | null;
}

// Told about the live updates for the moves of the running sale (the worker connects it to the order stream). It never sends anything.
// A move is expected BEFORE its replace is sent (by the bracket's group and the old take-profit's id): on paper a fill can come about as fast
// as an answer (fills 0.27 s and more after the send, answers up to 0.24 s), so an update about the replacement may arrive before the answer
// names it. Until then the replacement is recognised as the bracket's take-profit (a limit sell in that group) that is not the old order.
// R1 (Michael's item b of 2026-12-07, night): a second replace of the same move (R1) is expected before its request goes out (`expectR1`), as
// the first is; until its answer names it, an update about an order that replaces the first replacement (its `replaces`, or the same shape
// as above) is taken for R1's order. A replacement's filled count includes what the order it replaced had filled (measured on paper,
// 2026-11-18), so the move's count runs on across R1. Each fill that raises the count is a piece, with its times (`r1State`).
type MoveEntry = { key: string; oldId: string; newId: string | null; qty: number; filledAtMs: number | null; filledSeenAtMs: number | null; filledQty: number; fillHeard: boolean; canceledAtMs: number | null; canceledSeenAtMs: number | null; stopCanceledAtMs: number | null; stopCanceledSeenAtMs: number | null; pieceAtMs: number | null; pieceSeenAtMs: number | null; filledById: string | null; r1Pending: boolean; r1Id: string | null };
// What R1 reads of one move (no request).
export interface R1State {
  curId: string | null;
  qty: number;
  filledQty: number;
  pieceAtMs: number | null;
  pieceSeenAtMs: number | null;
  // Neither completed nor ended (cancelled, expired or rejected) as far as the live updates told.
  open: boolean;
  r1Id: string | null;
  r1Pending: boolean;
  filledAtMs: number | null;
  filledById: string | null;
}
// One R1 request's late-fill watch (records only; see R1_LATE_WINDOW_MS). The sale fills in `r1Id` and `ids` when R1's answer names its order,
// marks `rowWritten` when its `r1_replace` row is written, and `ended` when no R1 order can exist (a definite refusal).
export interface R1LateWatch {
  reason: string;
  key: string;
  symbol: string;
  groupId: string;
  // The order R1 replaced, its client id (when the stack set one) and, once known, R1's own order id and its legs' ids (an exit pair).
  moveId: string;
  clientId: string | null;
  r1Id: string | null;
  ids: string[];
  qty: number;
  fillWaitEndsAtMs: number;
  // The highest filled count heard for R1's order (it includes what the order R1 replaced had filled), from the move's count when R1 fired.
  lastQty: number;
  rows: number;
  rowWritten: boolean;
  ended: boolean;
  emit: (fields: Record<string, unknown>) => void;
}
export class MoveWatch {
  // R1's late-fill watches (bounded: R1_LATE_WATCHED, R1_LATE_WINDOW_MS, R1_LATE_ROWS_MAX). Kept apart from the moves below on purpose:
  // `reset` (the next move phase) does not clear them, and nothing that decides an order reads them.
  private readonly late: R1LateWatch[] = [];
  private readonly byGroup = new Map<string, MoveEntry>();
  private readonly oldOf = new Map<string, string>();
  // The exit pair (2026-11-21): a move found by its orders' ids (the pair's parent, its stop leg(s), the replacement and its legs), since
  // Alpaca may give a pair no group id. A bracket is still found by its group id first.
  private readonly keyOfId = new Map<string, string>();
  private readonly now: () => number;
  constructor(now: () => number) {
    this.now = now;
  }
  // Before a replace is sent: the bracket's group, the old take-profit's id, and its shares.
  expect(groupId: string, oldId: string, qty: number, otherIds: readonly string[] = []): void {
    for (const id of [oldId, ...otherIds]) this.keyOfId.set(id, groupId);
    this.byGroup.set(groupId, { key: groupId, oldId, newId: null, qty, filledAtMs: null, filledSeenAtMs: null, filledQty: 0, fillHeard: false, canceledAtMs: null, canceledSeenAtMs: null, stopCanceledAtMs: null, stopCanceledSeenAtMs: null, pieceAtMs: null, pieceSeenAtMs: null, filledById: null, r1Pending: false, r1Id: null });
  }
  // R1: before its replace of the move's order is sent (a fill may come before the answer). Only for a move whose first replacement is known.
  expectR1(groupId: string): void {
    const m = this.byGroup.get(groupId);
    if (m && m.newId !== null) m.r1Pending = true;
  }
  // R1's replace was accepted: its order's id (and, for an exit pair, its legs').
  registerR1(groupId: string, id: string, otherIds: readonly string[] = []): void {
    const m = this.byGroup.get(groupId);
    if (!m || m.newId === null) return;
    for (const x of [id, ...otherIds]) this.keyOfId.set(x, m.key);
    m.r1Id = id;
    this.oldOf.set(id, m.newId);
  }
  // R1's replace was refused (a definite answer): no further order is expected. After an unclear answer it is kept (it may still show up).
  dropR1(groupId: string): void {
    const m = this.byGroup.get(groupId);
    if (m && m.r1Id === null) m.r1Pending = false;
  }
  r1State(groupId: string): R1State | null {
    const m = this.byGroup.get(groupId);
    if (!m) return null;
    return { curId: m.r1Id ?? m.newId, qty: m.qty, filledQty: m.fillHeard ? m.filledQty : 0, pieceAtMs: m.pieceAtMs, pieceSeenAtMs: m.pieceSeenAtMs, open: m.filledAtMs === null && m.canceledAtMs === null, r1Id: m.r1Id, r1Pending: m.r1Pending, filledAtMs: m.filledAtMs, filledById: m.filledById };
  }
  // The replace was accepted: the new order's id.
  register(groupId: string, newId: string, otherIds: readonly string[] = []): void {
    const m = this.byGroup.get(groupId);
    if (!m) return;
    for (const id of [newId, ...otherIds]) this.keyOfId.set(id, groupId);
    m.newId = newId;
    this.oldOf.set(newId, m.oldId);
  }
  // The replace was refused or unclear: the group is no longer expected to change (an unclear one may still show up; it is kept for the row).
  drop(groupId: string): void {
    const m = this.byGroup.get(groupId);
    if (m && m.newId === null && m.filledAtMs === null) this.byGroup.delete(groupId);
  }
  private isReplacement(o: Order, m: { oldId: string; newId: string | null; r1Pending: boolean; r1Id: string | null }): boolean {
    const shape = o.side === "sell" && (o.type === "limit" || o.limitPrice !== null) && o.stopPrice === null;
    if (m.newId === null) return o.id !== m.oldId && shape;
    if (o.id === m.newId) return true;
    // R1: its order, once known; before that (its replace sent, no answer yet), an order replacing the first replacement, or of the same shape.
    if (m.r1Id !== null) return o.id === m.r1Id;
    return m.r1Pending && o.id !== m.oldId && (o.replaces === m.newId || shape);
  }
  // The order this one replaced, when the stack replaced it (the live updates' fill tally drops it, so a replaced leg is never counted twice).
  // R1's order replaced the first replacement (its immediate predecessor), not the original take-profit.
  replacedOf(o: Order): string | null {
    const known = this.oldOf.get(o.id);
    if (known) return known;
    const m = this.find(o);
    return m && this.isReplacement(o, m) ? (m.newId !== null && o.id !== m.newId ? m.newId : m.oldId) : null;
  }
  // The move an update belongs to: by its group id (a bracket), else by its own id or the id it replaces (an exit pair).
  private find(o: Order) {
    const byGroup = o.groupId ? this.byGroup.get(o.groupId) : undefined;
    if (byGroup) return byGroup;
    const key = this.keyOfId.get(o.id) ?? (o.replaces ? this.keyOfId.get(o.replaces) : undefined);
    return key ? this.byGroup.get(key) : undefined;
  }
  // R1's late fills (records only): start watching one R1 request, as it goes out. Never throws.
  watchR1Late(w: Omit<R1LateWatch, "rows" | "rowWritten" | "ended" | "ids"> & { ids?: string[] }): R1LateWatch {
    const watch: R1LateWatch = { ...w, ids: w.ids ?? [], rows: 0, rowWritten: false, ended: false };
    try {
      this.pruneLate();
      this.late.push(watch);
      while (this.late.length > R1_LATE_WATCHED) this.late.shift();
    } catch {
      /* a record must never break a sale */
    }
    return watch;
  }
  // How many late-fill watches are still live (for the tests: the bound). Ended or expired ones are dropped first.
  lateWatched(): number {
    this.pruneLate();
    return this.late.length;
  }
  private pruneLate(): void {
    const t = this.now();
    for (let i = this.late.length - 1; i >= 0; i--) {
      const w = this.late[i]!;
      if (w.ended || t > w.fillWaitEndsAtMs + R1_LATE_WINDOW_MS) this.late.splice(i, 1);
    }
  }
  // Each update: a fill of a watched R1 order heard after its fill wait ended is written as one `r1_late_fill` row. Reads only the watches;
  // changes nothing the moves' own record or any decision reads.
  private lateCheck(u: TradeUpdate): void {
    if (this.late.length === 0) return;
    this.pruneLate();
    const o = u.order;
    if (o.side !== "sell") return;
    const t = this.now();
    for (const w of this.late) {
      const by = w.r1Id !== null && (o.id === w.r1Id || w.ids.includes(o.id)) ? "id" : w.r1Id === null && w.clientId !== null && o.clientOrderId === w.clientId ? "clientId" : w.r1Id === null && o.id !== w.moveId && o.replaces === w.moveId ? "replaces" : null;
      if (by === null) continue;
      if (w.r1Id === null) w.r1Id = o.id;
      const isFill = u.event === "fill" || u.event === "partial_fill";
      const final = u.event === "fill" || u.event === "canceled" || u.event === "expired" || u.event === "rejected";
      const rose = o.filledQty > w.lastQty + EPS;
      const piece = isFill && u.fillQty != null && u.fillQty > EPS ? u.fillQty : rose ? o.filledQty - w.lastQty : null;
      if ((isFill || final) && piece !== null && t >= w.fillWaitEndsAtMs && w.rows < R1_LATE_ROWS_MAX) {
        w.rows++;
        try {
          w.emit({ reason: w.reason, key: w.key, symbol: w.symbol, groupId: w.groupId, moveId: w.moveId, orderId: o.id, byR1: true, matchedBy: by, event: u.event, fillQty: piece, price: isFill ? (u.price ?? null) : null, orderFilledQty: o.filledQty, qty: w.qty, completesMove: o.filledQty >= w.qty - EPS, alpacaAt: u.atMs !== null ? new Date(u.atMs).toISOString() : null, seenAt: new Date(t).toISOString(), fillWaitEndsAt: new Date(w.fillWaitEndsAtMs).toISOString(), msAfterFillWaitEnd: t - w.fillWaitEndsAtMs, alpacaMsAfterFillWaitEnd: u.atMs !== null ? u.atMs - w.fillWaitEndsAtMs : null, r1ReplaceRowWritten: w.rowWritten, lateRow: w.rows });
        } catch {
          /* a record must never break the handler */
        }
      }
      if (rose) w.lastQty = o.filledQty;
      if (final || w.rows >= R1_LATE_ROWS_MAX) w.ended = true;
      return; // an update belongs to one R1 order at most
    }
  }
  onUpdate(u: TradeUpdate): void {
    try {
      this.lateCheck(u);
    } catch {
      /* a record must never break the moves' own record */
    }
    const o = u.order;
    const m = this.find(o);
    if (!m) return;
    const at = u.atMs ?? this.now();
    if (this.isReplacement(o, m)) {
      if (m.newId === null) {
        m.newId = o.id;
        this.oldOf.set(o.id, m.oldId);
      } else if (o.id !== m.newId && m.r1Id === null) {
        // R1's order, seen before its answer named it.
        m.r1Id = o.id;
        this.oldOf.set(o.id, m.newId);
        this.keyOfId.set(o.id, m.key);
      }
      if (u.event === "fill" || u.event === "partial_fill") {
        m.fillHeard = true;
        // R1: a fill that raises the count is a piece (the worker's clock for the grace, Alpaca's for the record).
        if (o.filledQty > m.filledQty + EPS) {
          m.pieceAtMs = u.atMs ?? null;
          m.pieceSeenAtMs = this.now();
        }
        m.filledQty = Math.max(m.filledQty, o.filledQty);
        if (o.filledQty >= m.qty - EPS && m.filledAtMs === null) {
          m.filledAtMs = at;
          m.filledSeenAtMs = this.now(); // the worker's own clock, to compare with its own cancels
          m.filledById = o.id;
        }
      } else if (u.event === "canceled" || u.event === "expired" || u.event === "rejected") {
        // The order's own count of shares filled is taken from its cancel too (group 2, round 3: a partial fill's own update may be missed).
        if (o.filledQty > EPS) {
          m.fillHeard = true;
          m.filledQty = Math.max(m.filledQty, o.filledQty);
        }
        if (m.canceledAtMs === null) {
          m.canceledAtMs = at;
          m.canceledSeenAtMs = this.now();
        }
      }
      return;
    }
    if (o.side === "sell" && (o.type === "stop" || o.stopPrice !== null) && u.event === "canceled" && m.stopCanceledAtMs === null) {
      m.stopCanceledAtMs = at;
      m.stopCanceledSeenAtMs = this.now(); // the worker's clock, to compare with its own cancels
    }
  }
  filled(groupId: string): boolean {
    return this.byGroup.get(groupId)?.filledAtMs != null;
  }
  // What the live updates said about one move so far.
  // `filledQty` is null when no fill was heard at all (not 0: the updates may not have been connected).
  seen(groupId: string): MoveSeen {
    const m = this.byGroup.get(groupId);
    return { newId: m?.newId ?? null, filledAtMs: m?.filledAtMs ?? null, filledSeenAtMs: m?.filledSeenAtMs ?? null, filledQty: m && m.fillHeard ? m.filledQty : null, canceledAtMs: m?.canceledAtMs ?? null, canceledSeenAtMs: m?.canceledSeenAtMs ?? null, stopCanceledAtMs: m?.stopCanceledAtMs ?? null, stopCanceledSeenAtMs: m?.stopCanceledSeenAtMs ?? null };
  }
  // R1's own view of one move for its row: its order's id (also one first seen in the updates) and the move's completion.
  r1Seen(groupId: string): { r1Id: string | null; filledAtMs: number | null; filledById: string | null; filledQty: number | null } {
    const m = this.byGroup.get(groupId);
    return { r1Id: m?.r1Id ?? null, filledAtMs: m?.filledAtMs ?? null, filledById: m?.filledById ?? null, filledQty: m && m.fillHeard ? m.filledQty : null };
  }
  // Forget the last sale's moves (called at the start of each move phase): bounded memory. The old-to-new map is kept longer (the fill
  // tally may meet a late update), at most 2,000 entries.
  reset(): void {
    this.byGroup.clear();
    this.keyOfId.clear();
    while (this.oldOf.size > 2_000) this.oldOf.delete(this.oldOf.keys().next().value!);
  }
}

export interface MoveSeen {
  newId: string | null;
  filledAtMs: number | null;
  filledSeenAtMs: number | null;
  filledQty: number | null;
  canceledAtMs: number | null;
  canceledSeenAtMs: number | null;
  stopCanceledAtMs: number | null;
  stopCanceledSeenAtMs: number | null;
}

// The row's verdict on the stop (group 2, rounds 1 and 2 of 2026-11-18: "unknown" is never stored as "no"). Times compared are the worker's
// own (when it heard each update, and when today's path sent its first cancel, `firstCancelAtMs`, null when it sent none).
//   true:  the moved take-profit had filled some shares (all, or part: Alpaca cancels the whole stop at a take-profit's first partial fill,
//          measured 2026-11-04 and 2026-11-18) and the stop's cancel was heard before today's path sent any cancel: only Alpaca can have
//          cancelled it then.
//   false: nothing filled, and the moved take-profit was cancelled after today's path sent its cancels: today's path cancelled the bracket.
//   null:  anything else (not heard, or heard after today's cancels were sent, or the stop filled and Alpaca cancelled the take-profit).
export function stopVerdict(seen: MoveSeen, firstCancelAtMs: number | null): boolean | null {
  const filledSome = seen.filledQty !== null && seen.filledQty > 0;
  if (filledSome && seen.stopCanceledSeenAtMs !== null && (firstCancelAtMs === null || seen.stopCanceledSeenAtMs < firstCancelAtMs)) return true;
  if (!filledSome && seen.canceledSeenAtMs !== null && firstCancelAtMs !== null && seen.canceledSeenAtMs >= firstCancelAtMs) return false;
  return null;
}
