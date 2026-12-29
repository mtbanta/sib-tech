// CAPPED ENTRIES PARTLY FILLED AT THE 5 SECOND LIMIT (Michael's item d of 2026-12-07, about 7:55 PM CT, word for word: "Capped entries
// partly filled at the 5-second limit: cancel the unfilled rest, and protect the bought shares at once with a fresh stop at the entry's stop
// price (an exit pair if pair on is set), keeping the position. Today Alpaca cancels both exits when it cancels a partly filled entry (3 of 3
// live), so this path replaces the race fix's sale for that case. Never sell more than held; the partial position is not trailed. This
// replaces my Dec 3 answer 3. Group 1 and group 2.") His Dec 3 answer 3 ("Partly filled at the time limit: keep working until Friday's
// option C test answers what Alpaca does") is replaced; his 5:20 PM item 4 ("A partly filled capped entry after stop: keep working as built
// until Friday's option C test answers what Alpaca does with a cancelled rest") is not.
//
// Who does what (nothing here sends anything). Until 2026-12-15 the order sync's walk was the one owner of this route. Michael's decision 3
// of 2026-12-15 (about 6:05 PM CT), word for word: "Option Q: Q1, Alpaca's live cancel update starts a one-entry try with one lookup, using
// the one-action-per-entry claim plus a re-check before the order sync acts. I accept the change to the one-owner design." So there are now
// two starters of the same route, never both for one entry at once:
//   - Option Q, piece 1 (worker.ts liveCancelPair, risk.ts liveCancelPairTry): when the live updates tell that both exits ended with nothing
//     sold, ONE try, once per entry a day, inside the protection loop's claim for the entry (`loop.act`): one lookup of the entry, and only if
//     that copy passes `cappedPartialFinal` below, the same route the walk takes (the fresh stop or pair, sized by the sell gate). Anything
//     else is left to the walk as described next. While the walk's action holds the claim, the try stands aside.
//   - The walk (risk.ts protectEntry), as described below, re-checks before it acts: a live cancel try that began after its reads began, or a
//     fresh stop recorded since it decided, and it does nothing and looks again at once.
// The rest, as before:
//   - The 5 second limit (entry-expiry.ts): a capped entry partly filled then (from the live updates, or from the read just before the
//     cancel) gets the same single cancel the unfilled ones get, so its unfilled rest is cancelled; while the stop flag is on (or cannot be
//     read) it keeps working instead (item 4). A capped entry whose 5 second cancel was sent and whose first fill then arrives in pieces (the
//     "crossed" case: NNN-1, IONQ-1, PATH-1 on 2026-12-07) no longer starts the fast sale (worker.ts onEntryFill) when the stop flag was read
//     off as that cancel went out; a crossing first fill that buys the whole entry, or one with the flag on, not read or not answered yet,
//     keeps today's fast sale (and item d then leaves the entry alone: entry-expiry.ts dropCappedPartial).
//   - Either way the worker asks the protection loop to look at the entry at once, then 0.5, 1 and 2 s later (the lost-exit follow-ups, at
//     most 3 within 10 s), the regular 10 second sync being the backstop. The look reads Alpaca's own copy of the entry and its two exits.
//   - Only when that copy shows the entry cancelled with some, not all, of its shares bought (its final count, never the first piece's) and
//     BOTH exits cancelled with nothing sold (`cappedPartialFinal`) does the walk give the shares the existing remainder route: a fresh stop
//     at the entry's stop price, or an exit pair with `pair on` (risk.ts cleanupSale with `stopPrice`, sells.ts `protectWithStop`), sized by
//     the sell gate from what is held. Its failure handling is the existing one: a definite refusal of the pair goes to the plain stop, a
//     definite refusal of the stop to the market sale of exactly the free shares; an unclear answer stops the chain and hands the stop to the
//     15 second limit (ruling B of 2026-11-12); shares not free yet go on the stuck backoff.
//   - Once a fresh stop (or pair) was placed, found unclear or found resting for the entry, or the stop was refused, this route is spent for
//     that entry for the day (`cappedPartialDone` in the order sync's memory). A later try then takes whichever existing route the entry's
//     state gives: after a refused stop whose sale did not go through, usually the ordinary remainder route (risk.ts, the stuck entry's
//     `protecting` record with no fresh stop recorded), which tries one more fresh stop at the entry's stop leg's price and, refused, the
//     market sale of exactly the free shares; a fresh stop that was placed and later ends is handled as any fresh stop that ends (the
//     missing-exit sale). Round 2 (group 2's blocking 3, rows and texts only): that later remainder try carries the same capped rows and
//     words (`cappedLabel` in risk.ts cleanupSale); it changes no order, price or skip.
//   - Exits Alpaca kept `held` under the cancelled entry, or in any other state: no second protection; today's handling (the held exits of a
//     cancelled entry are no protection, and the missing-exit sale cancels them and sells exactly the bought shares, Michael's approved change
//     of 2026-12-03, about 6:55 PM CT). A copy that shows the entry cancelled with its exits still `held` or `pending_cancel` is first looked
//     at again for up to CAPPED_SETTLE_MS (Alpaca's list has lagged a cancelled stop by seconds before, 2026-11-13), then decided as it shows.
//   - The trail never raises it: the trail only ever tracks an entry Alpaca shows filled whole (trail.ts `start`), which a partly bought,
//     cancelled entry never is, and it never replaces a fresh stop or pair of ours (cyrus-p-).
//
// Research input for a human decision, never an instruction to act. Paper trading only.
import type { Order } from "./alpaca-trading.ts";
import { flattenLegs } from "./sells.ts";

// How long after this worker first saw a capped entry cancelled (its 5 second cancel sent) a copy showing its exits still held or pending
// cancel is looked at again before it is decided (the builder's figure, for Michael to confirm: Alpaca cancelled the exits 1 to 2 ms after the
// entry in 3 of 3 live cases; 2 s covers that with room for a list a few looks behind, and adds at most 2 s before today's held-exits sale).
export const CAPPED_SETTLE_MS = 2_000;
// The settle looks: the first a quarter second after the first sight, each wait then doubled (0.25, 0.5, 1 s), the last at CAPPED_SETTLE_MS:
// at most 4 looks (retry rule of 2026-11-13: a limit and a backoff).
export const CAPPED_SETTLE_STEP_MS = 250;
// Memory bounds (entries per day).
export const CAPPED_PARTIAL_KEPT = 2_000;

// The sale reason the sell gate shows (and its refusal alert, and the `sell_failed` row): what the stack knows. Round 2 (group 2's blocking
// 1): true both when some shares were bought by the limit and when the fill crossed the cancel sent at the limit (nothing bought by then).
export const CAPPED_PARTIAL_REASON = "a capped entry bought part of its shares before Alpaca cancelled the rest at its 5 second limit, both its exits cancelled";

// A capped entry at its time limit is partly filled: some shares bought, not all, and not complete.
export function partlyFilled(f: { filledQty: number; final: boolean } | null, qty: number): boolean {
  return f !== null && !f.final && f.filledQty > 1e-9 && f.filledQty < qty - 1e-9;
}

// What Alpaca's copy of a capped entry (with its legs) says for this path. `ok`: the entry is cancelled with some, not all, of its shares
// bought, and every exit shown is cancelled with nothing sold, both of them shown. `settling`: the entry is cancelled with some shares bought
// and nothing sold, but an exit still shows `held` or `pending_cancel` (it may be Alpaca's list behind its cancel). Otherwise not this path.
export type CappedFinal = { ok: true; filledQty: number; qty: number; exits: string[] } | { ok: false; settling: boolean; why: string; exits: string[] };
export function cappedPartialFinal(o: Order): CappedFinal {
  const legs = flattenLegs(o).filter((l) => l.side === "sell");
  const exits = legs.map((l) => l.status);
  if (o.side !== "buy") return { ok: false, settling: false, why: "not a buy", exits };
  if (o.status !== "canceled") return { ok: false, settling: false, why: `the entry is ${o.status}, not cancelled`, exits };
  if (!(o.filledQty > 1e-9) || !(o.filledQty < o.qty - 1e-9)) return { ok: false, settling: false, why: `bought ${o.filledQty} of ${o.qty}, not some of them`, exits };
  if (legs.some((l) => l.filledQty > 1e-9)) return { ok: false, settling: false, why: "an exit has sold shares", exits };
  if (legs.length < 2) return { ok: false, settling: false, why: `Alpaca's copy shows ${legs.length} of its 2 exits`, exits };
  if (legs.every((l) => l.status === "canceled")) return { ok: true, filledQty: o.filledQty, qty: o.qty, exits };
  const settling = legs.every((l) => l.status === "canceled" || l.status === "held" || l.status === "pending_cancel");
  return { ok: false, settling, why: `its exits are ${exits.join("/")}, not both cancelled`, exits };
}

const money = (x: number): string => x.toFixed(2);
const shares = (n: number): string => `${n} share${n === 1 ? "" : "s"}`;

// Round 2 (group 2's blocking 1, messaging only): every line says the shares were bought "before Alpaca cancelled the rest at its 5 second
// limit", true in both cases: some bought by the limit (case i), or a fill crossing the cancel sent at the limit with nothing bought by then
// (case ii, the one seen 3 of 3 live on 2026-12-07).
const BOUGHT_BEFORE = "before Alpaca cancelled the rest at its 5 second limit";

// The alert once the fresh stop (or pair) is placed (Alpaca accepted it). Messaging only. Michael's item 1e of 2026-12-29: a bold headline (what
// happened) with the detail (what I did) below it in normal text, the content unchanged.
export function cappedKeptLine(symbol: string, filledQty: number, qty: number, kept: number, stopPrice: number, pairTakeProfit: number | null): string {
  const how = pairTakeProfit !== null ? `an exit pair at the entry's own prices (stop ${money(stopPrice)}, take-profit ${money(pairTakeProfit)})` : `a fresh stop at ${money(stopPrice)}, the entry's own stop price`;
  return `**${symbol}: a capped entry bought ${filledQty} of its ${qty} shares ${BOUGHT_BEFORE}.**\nI keep the ${kept === filledQty ? shares(kept) : `${kept} of them`} with ${how}.`;
}

// The shares were sold (or sent for sale) instead of kept. `refused`: Alpaca refused the fresh stop. `otherHolder`: the sale's own first read
// showed more shares of the stock held than these (another position of the stack holds the same stock), so the existing remainder route
// sells instead of placing a stop for these shares alone. Neither known: the plain words, with no cause (group 2's round 1 note). Messaging only.
const whyNoStop = (n: number, refused: boolean, otherHolder: boolean): string =>
  refused
    ? `Alpaca refused the fresh stop for the ${shares(n)} a capped entry bought ${BOUGHT_BEFORE}`
    : otherHolder
      ? `a fresh stop could not be placed for the ${shares(n)} a capped entry bought ${BOUGHT_BEFORE} alone (another position holds the same stock)`
      : `no fresh stop was placed for the ${shares(n)} a capped entry bought ${BOUGHT_BEFORE}`;
export function cappedSoldLine(symbol: string, n: number, refused: boolean, otherHolder = false): string {
  return `**${symbol}: ${whyNoStop(n, refused, otherHolder)}, so I sold ${n === 1 ? "it" : "them"}.**`;
}
export function cappedNotFilledLine(symbol: string, n: number, refused: boolean, otherHolder = false): string {
  return `**${symbol}: ${whyNoStop(n, refused, otherHolder)}.** I sent a sell for ${n === 1 ? "it" : "them"}`;
}
// For the stuck alert's "how" (messaging only).
export const CAPPED_STUCK_HOW = `a capped entry bought them ${BOUGHT_BEFORE}, and Alpaca cancelled both its exits`;
