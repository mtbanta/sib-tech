// The daily summary posted after the close. It has to stay readable on a day with thousands of trades, so it reports
// totals, a handful of symbols, speed, fees and request use, not one line per trade.
import type { Account, Order } from "./alpaca-trading.ts";
import { estimateFees, tafActive, type Fill, type FeeEstimate } from "./fees.ts";
import { limitsShort } from "./day-summary.ts";
import { grouped } from "./message-look.ts";
import type { DayRecord, OrderRecord, RefusalRecord, StopFlag } from "./store.ts";
import { flattenLegs } from "./sells.ts";
import { centralClock } from "./time.ts";
import { afternoonLoadExits, exitsInWords, loadWindowRules, type LoadExits } from "./load-mode.ts";
import { NOT_ADVICE } from "./discord.ts";

export interface SummaryInput {
  day: DayRecord;
  stored: OrderRecord[];
  refusals: RefusalRecord[];
  alpacaOrders: Order[];
  account: Account;
  peak: { exposureUsd: number; equity: number; ratio: number } | null;
  stop: StopFlag | null;
  flat: boolean | null; // null = not known
  requests?: { requestsLastMinute: number; lowestBudget: number | null; peakTradesPerMinute: number; refusedByGovernor: number; rateLimitAnswers?: number } | null;
  feesRunning?: number | null;
  listComplete?: boolean;
  // A load day (load-mode.ts): the window is reported apart from the rest of the day.
  loadWindow?: { start: Date; end: Date } | null;
  // Which window loadWindow is: a load day's morning window (the default) or the afternoon load window on a normal day.
  loadWindowKind?: "morning" | "afternoon";
  // On a load day, the afternoon load window if `load afternoon` started one (its entries are in "Rest of the day").
  afternoonOnLoadDay?: { start: Date; end: Date } | null;
  // A load day: the window's settings and Alpaca's live order updates.
  loadExtras?: {
    orderStream: { events: number; freed: number; reconnects: number; medianFreeMs: number | null } | null;
    // The speed release: window entries that were limit buys and were cancelled unfilled after the wait.
    entryExpiry?: { scheduled: number; cancelled: number; filledFirst: number; failed: number } | null;
  } | null;
  // The speed release (Michael's decision 3): the shares sold 3 seconds after Alpaca cancelled their stop, against waiting 5 more seconds.
  stopGap?: StopGapDay | null;
  // Michael's decision 2 of 2026-11-06: true when the day began with shares held from an earlier day (a carried position). Only then
  // is a sold share with no buy today called carried.
  carriedAtStart?: boolean;
  // Decision 2 of 2026-11-06: the check of the order list against Alpaca's list of the day's fills (orders the listing left out are
  // fetched by the id their fill names). Null when it could not run.
  fillsCheck?: { complete: boolean; found: number; stillMissing: number } | null;
  // The mid-day cycle (Michael, 2026-11-09): its one line, and the restart note when the worker started after the open (request and
  // live-update figures then cover the afternoon only). Shown just before the stop flag line.
  middayLines?: string[];
  // Michael's item of 2026-12-08 (the sells count, 180 against Alpaca's 181): the ids of the orders named by the day's SELL fills in Alpaca's
  // list of fills (as read by the fills check, complete or not; left out when that list could not be read). The "sells filled" count is
  // the number of distinct sell orders with at least one fill, from these ids together with the sell orders counted from the listing.
  sellFillOrderIds?: string[] | null;
}

// A load day: one line with the window's settings and one with what the live order updates did. Since decision 2 of 2026-11-06 the
// window's entries are counted from Alpaca's records (`window`: filled, and cancelled with nothing filled), not from the cancel
// requests (on 2026-11-06, 23 of the 728 cancel requests met an entry that had just filled).
// `exits`: an afternoon load window's own stop and take-profit (Michael's request of 2026-11-18); the defaults when left out.
export function loadExtraLines(x: NonNullable<SummaryInput["loadExtras"]>, window?: { sent: number; filled: number; cancelledUnfilled: number }, exits?: LoadExits): string[] {
  const s = x.orderStream;
  const e = x.entryExpiry;
  const counts = window ? `. Of ${window.sent} limit buys: ${window.filled} filled, ${window.cancelledUnfilled} cancelled unfilled${e?.failed ? `, ${e.failed} cancels failed` : ""}` : e ? `. Unfilled and cancelled: ${e.cancelled} of ${e.scheduled} (${e.filledFirst} filled before the cancel${e.failed ? `, ${e.failed} cancels failed` : ""})` : "";
  return [
    `- window settings: ${loadWindowRules(exits)}${counts}`,
    s ? `- live order updates: ${s.events} received, ${s.freed} symbols freed${s.medianFreeMs !== null ? `, typically ${s.medianFreeMs} ms after the exit filled` : ""}, ${s.reconnects} reconnects` : "- live order updates: not connected",
  ];
}

// The speed release (Michael's decision 3): the remainders after a partial take-profit (Alpaca cancels the stop on the take-profit's first
// share). Since A4 of 2026-11-12 each gets a fresh stop; one is sold at market only when Alpaca refuses that stop or another position
// shares the symbol, and each such sale is valued against waiting 5 more seconds. (Lost-exit sales are not counted here.)
export interface StopGapDay {
  sales: number;
  shares: number;
  // Sales whose take-profit price printed within 5 seconds after the sale (so waiting would likely have filled there).
  wouldHaveFilled: number;
  // Sales still being measured (the 5 seconds or the fill price not seen yet) when the summary was written.
  unmeasured: number;
  // Dollars the sales made against waiting 5 seconds (positive means selling at once did better).
  dollarsVsWaiting: number;
  // A4 of 2026-11-12: remainders given a fresh stop instead of a sale, and their shares. Optional so older saved days still read.
  freshStops?: number;
  freshStopShares?: number;
  // Michael's item 2 of 2026-12-11 (evening), counting only: of freshStops and freshStopShares, those placed for a capped entry partly filled at
  // the 5-second limit and kept (piece d, Michael's item d of 2026-12-07). Optional so older saved days still read (counted as none).
  cappedPartialStops?: number;
  cappedPartialStopShares?: number;
}

// Group 2 review of 2026-11-12, rounds 1 and 2: the line names only what it counts, the fresh-stop step after a partial take-profit and that
// step's own market sales (a remainder sold later by the missing-exit check, or after its fresh stop ended, is not counted here), so it
// never claims "none" about remainders in general.
// Michael's item 2 of 2026-12-11 (evening): the piece d cases (a capped entry partly filled at the 5-second limit, kept with a fresh stop or exit
// pair) are counted in their own sentence, apart from the fresh stops after a partial take-profit.
export function stopGapLine(g: StopGapDay): string {
  const n = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
  const capped = Math.max(0, g.cappedPartialStops ?? 0);
  const cappedShares = Math.max(0, g.cappedPartialStopShares ?? 0);
  const fresh = Math.max(0, (g.freshStops ?? 0) - capped);
  const freshShares = Math.max(0, (g.freshStopShares ?? 0) - cappedShares);
  const cappedLine = `\n- Capped entries partly filled at the 5-second limit and kept with a fresh stop or exit pair: ${capped > 0 ? `${capped} (${n(cappedShares, "share")})` : "none"}.`;
  if (fresh === 0 && g.sales === 0) return `- Fresh stops after a partial take-profit: none placed today, and no remainder sold at market at that step.${cappedLine}`;
  const placed = fresh > 0 ? `${fresh} placed (${n(freshShares, "share")})` : "none placed";
  const sold = g.sales > 0 ? `${n(g.sales, "remainder")} sold at market at that step instead (${n(g.shares, "share")}; Alpaca refused the fresh stop, or another position shared the symbol)` : "no remainder sold at market at that step";
  let line = `- Fresh stops after a partial take-profit: ${placed}; ${sold}.`;
  if (g.sales > 0) {
    const sign = g.dollarsVsWaiting >= 0 ? "+" : "-";
    line += ` Of the sales, ${g.wouldHaveFilled} would have filled at their take-profit within the next 5 seconds; selling came out ${sign}${Math.abs(g.dollarsVsWaiting).toFixed(2)} dollars against waiting 5 seconds${g.unmeasured ? ` (${g.unmeasured} not measured)` : ""}. Estimate from the free feed's prints.`;
  }
  return `${line}${cappedLine}`;
}

const money = (x: number) => `${x >= 0 ? "+" : "-"}${Math.abs(x).toFixed(2)}`;

interface Lot {
  qty: number;
  price: number;
  pnl: number; // what its sales made so far
}
export interface SymbolResult {
  symbol: string;
  bought: number;
  sold: number;
  net: number;
  trades: number;
}

export interface DayResult {
  fills: Fill[];
  symbols: SymbolResult[];
  realized: number;
  wins: number;
  losses: number;
  // Closing sells that made exactly nothing (the summary's wording notes of 2026-11-05: 78 such trades were left out of won and lost).
  breakEven: number;
  buys: number;
  sells: number;
  // The ids of the sell orders counted in `sells` (a replaced order is folded into its replacement here; see sellOrdersFilled).
  sellOrderIds: string[];
  unmatchedSellShares: number;
  stillHeld: string[];
}

// Matches sells to earlier buys first-in first-out, per symbol, over the day's fills. Entries can repeat in a symbol,
// so profit is matched by quantity, not by order. A sell with no buy before it today (a carried position) is counted as
// unmatched and not given a profit.
// The moved take-profit (Michael's decision of 2026-11-18): the ids of orders that a replacement replaced (named in its `replaces`). A
// replacement's filled quantity and average price include the fills of the order it replaced (paper, 2026-11-18), so the replaced order is
// left out of every count: a replaced leg's fills are never counted twice.
export function replacedIds(alpacaOrders: Order[]): Set<string> {
  const out = new Set<string>();
  // A REJECTED replacement replaced nothing, so the order it names keeps its fills (the trailing stop of 2026-11-30; it applies with trailing off
  // too, to a moved take-profit Alpaca rejected).
  for (const o of alpacaOrders) for (const x of [o, ...flattenLegs(o)]) if (x.replaces && x.status !== "rejected") out.add(x.replaces);
  return out;
}

// The summary's fills check: the order ids already known from the listing (orders, their legs, and the orders a listed replacement replaced,
// whose fills are inside the replacement's), so a fill naming one of them is not looked up again.
export function knownOrderIds(alpacaOrders: Order[]): Set<string> {
  return new Set([...alpacaOrders.flatMap((o) => [o.id, ...flattenLegs(o).map((l) => l.id)]), ...replacedIds(alpacaOrders)]);
}

// Won, lost and broke even count positions (Michael's item 1c of 2026-12-29), not closing sales: one position is one entry's bought shares,
// counted once, when the last of them is sold, by the sum of its sales. One still held in part is not closed, so not counted. Before this a
// position sold in two orders counted twice (DVN and WULF on 2026-12-29: 69 for 67 positions). The money is computed as before.
// Adding a position's sales leaves rounding dust, so less than a hundredth of a cent is even.
const EVEN_WITHIN_USD = 1e-4;
export function computeDay(alpacaOrders: Order[]): DayResult {
  const replaced = replacedIds(alpacaOrders);
  const all = alpacaOrders.flatMap((o) => [o, ...flattenLegs(o)]).filter((o) => !replaced.has(o.id));
  const filled = all.filter((o) => o.filledQty > 0 && o.filledAvgPrice !== null);
  const seen = new Set<string>();
  const events = filled
    .filter((o) => (seen.has(o.id) ? false : (seen.add(o.id), true)))
    .map((o) => ({ id: o.id, symbol: o.symbol, side: o.side as "buy" | "sell", qty: o.filledQty, price: o.filledAvgPrice!, at: o.filledAt ?? o.createdAt ?? "" }))
    .sort((a, b) => a.at.localeCompare(b.at));
  const lots = new Map<string, Lot[]>();
  const per = new Map<string, SymbolResult>();
  let realized = 0;
  let wins = 0;
  let losses = 0;
  let evens = 0;
  let unmatched = 0;
  const get = (s: string) => per.get(s) ?? (per.set(s, { symbol: s, bought: 0, sold: 0, net: 0, trades: 0 }), per.get(s)!);
  for (const e of events) {
    const r = get(e.symbol);
    if (e.side === "buy") {
      (lots.get(e.symbol) ?? lots.set(e.symbol, []).get(e.symbol)!).push({ qty: e.qty, price: e.price, pnl: 0 });
      r.bought += e.qty;
      r.trades++;
    } else {
      r.sold += e.qty;
      let left = e.qty;
      let pnl = 0;
      const q = lots.get(e.symbol) ?? [];
      while (left > 1e-9 && q.length > 0) {
        const lot = q[0]!;
        const take = Math.min(lot.qty, left);
        const gain = (e.price - lot.price) * take;
        pnl += gain;
        lot.pnl += gain;
        lot.qty -= take;
        left -= take;
        if (lot.qty <= 1e-9) {
          q.shift();
          if (lot.pnl > EVEN_WITHIN_USD) wins++;
          else if (lot.pnl < -EVEN_WITHIN_USD) losses++;
          else evens++;
        }
      }
      unmatched += left;
      r.net += pnl;
      realized += pnl;
    }
  }
  const stillHeld = [...lots.entries()].filter(([, q]) => q.reduce((s, l) => s + l.qty, 0) > 1e-9).map(([s]) => s);
  return {
    fills: events.map((e) => ({ side: e.side, qty: e.qty, price: e.price })),
    symbols: [...per.values()],
    realized,
    wins,
    losses,
    breakEven: evens,
    buys: events.filter((e) => e.side === "buy").length,
    sells: events.filter((e) => e.side === "sell").length,
    sellOrderIds: events.filter((e) => e.side === "sell").map((e) => e.id),
    unmatchedSellShares: unmatched,
    stillHeld,
  };
}

// The summary's "sells filled" (Michael's item of 2026-12-08): the number of distinct Alpaca sell orders with at least one fill today, as
// Alpaca counts them. computeDay folds a replaced order into its replacement (the replacement's filled count includes the replaced order's
// fills, so the money is never counted twice), which counted one sell where Alpaca shows two when a moved take-profit filled in part and was
// then replaced (EQH at 10:30 CT on 2026-12-08: its move sold 1 share, R1's replacement 1 more; 180 against 181). So the count is the union,
// by order id, of the sell orders counted from the listing and the orders the day's sell fills name. Counts only: the money lines are
// computed exactly as before.
export function sellOrdersFilled(result: Pick<DayResult, "sellOrderIds">, sellFillOrderIds?: readonly string[] | null): number {
  return new Set([...result.sellOrderIds, ...(sellFillOrderIds ?? [])].filter((id) => id !== "")).size;
}

// The order ids the day's sell fills name (Alpaca's list of fills; its `side` is "sell" for a sale).
export function sellFillIds(fills: ReadonlyArray<{ orderId: string; side: string }>): string[] {
  return [...new Set(fills.filter((f) => f.side === "sell" && f.orderId !== "").map((f) => f.orderId))];
}

// Typical (median), 95th percentile and slowest time Alpaca took to accept an order, in milliseconds.
export function speedStats(rows: OrderRecord[]): { n: number; median: number; p95: number; slowest: number } | null {
  const xs = rows.map((r) => r.acceptMs).filter((x): x is number => typeof x === "number").sort((a, b) => a - b);
  if (xs.length === 0) return null;
  const at = (p: number) => xs[Math.min(xs.length - 1, Math.floor(p * xs.length))]!;
  return { n: xs.length, median: at(0.5), p95: at(0.95), slowest: xs[xs.length - 1]! };
}

export function feeLines(date: string, fees: FeeEstimate, running: number | null | undefined): string[] {
  return [
    `- Fees (estimate): ${fees.total.toFixed(2)} dollars (SEC ${fees.sec.toFixed(2)}, FINRA TAF ${fees.taf.toFixed(2)}${tafActive(date) ? "" : " [paused by FINRA until 2027-01-01]"}, CAT ${fees.cat.toFixed(2)})${running === null || running === undefined ? "" : `. Running total ${running.toFixed(2)} dollars`}`,
  ];
}

// The most entries decided in any 60 seconds.
export function busiestMinute(rows: OrderRecord[]): number {
  const ts = rows.map((r) => (r.createdAt ? Date.parse(r.createdAt) : NaN)).filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  let best = 0;
  for (let i = 0, j = 0; i < ts.length; i++) {
    while (ts[i]! - ts[j]! >= 60_000) j++;
    best = Math.max(best, i - j + 1);
  }
  return best;
}

// One part of a load day (the window, or the rest of the day): entries, the busiest minute, speed, and how the entries closed.
// Profit is counted for entries closed by their own take-profit or stop at Alpaca; an entry closed another way (the close-out,
// the loss stop) is counted, without profit, as closed later.
export function partLines(label: string, rows: OrderRecord[], alpacaOrders: Order[]): string[] {
  const byId = new Map(alpacaOrders.map((o) => [o.clientOrderId, o]));
  const replaced = replacedIds(alpacaOrders);
  const sent = rows.filter(isSentEntry);
  let tp = 0;
  let stop = 0;
  let other = 0;
  let pnl = 0;
  let filled = 0;
  for (const r of sent) {
    const o = byId.get(r.clientOrderId);
    if (!o || !(o.filledQty > 0) || o.filledAvgPrice === null) continue;
    filled++;
    const legs = flattenLegs(o).filter((l) => l.side === "sell" && l.filledQty > 0 && l.filledAvgPrice !== null && !replaced.has(l.id));
    const exitQty = legs.reduce((n, l) => n + l.filledQty, 0);
    // The moved take-profit (2026-11-18): a take-profit the stack moved to sell in a close-out, `flatten` or the loss stop (client id
    // cyrus-m-) is a sale of that kind, counted as closed later (no profit here), like the close-out's own market sales.
    if (legs.some((l) => l.clientOrderId.startsWith("cyrus-m-"))) other++;
    else if (exitQty >= o.filledQty - 1e-9) {
      pnl += legs.reduce((n, l) => n + l.filledQty * l.filledAvgPrice!, 0) - o.filledQty * o.filledAvgPrice;
      if (legs.some((l) => l.type === "stop")) stop++;
      else tp++;
    } else other++;
  }
  const speed = speedStats(sent);
  return [
    `**${label}:** ${sent.length} entries sent (${filled} filled), busiest minute ${busiestMinute(sent)}. Closed by take-profit ${tp}, by stop ${stop} (${money(pnl)} on those), closed later or still open ${other}.`,
    speed ? `- speed: typical ${speed.median} ms, 95th percentile ${speed.p95} ms, slowest ${speed.slowest} ms` : "- speed: no orders",
  ];
}

// Decision 2 of 2026-11-06: the load window's limit buys, counted from Alpaca's records.
export function windowLimitCounts(rows: OrderRecord[], alpacaOrders: Order[]): { sent: number; filled: number; cancelledUnfilled: number } {
  const byId = new Map(alpacaOrders.map((o) => [o.clientOrderId, o]));
  let sent = 0;
  let filled = 0;
  let cancelledUnfilled = 0;
  for (const r of rows) {
    const o = byId.get(r.clientOrderId);
    if (!o || o.type !== "limit") continue;
    sent++;
    if (o.filledQty > 0) filled++;
    else if (o.status === "canceled" || o.status === "expired") cancelledUnfilled++;
  }
  return { sent, filled, cancelledUnfilled };
}

// The refusal reasons the summary lists: the five most frequent, as before, and (Michael's item 2 of 2026-12-11, evening) "market is closed"
// whenever there were any, after them if it is not among the five.
export const MARKET_CLOSED_REASON = "market is closed";
export function refusalsShown(reasons: ReadonlyMap<string, number>): Array<[string, number]> {
  const top = [...reasons].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const closed = reasons.get(MARKET_CLOSED_REASON);
  if (closed !== undefined && !top.some(([r]) => r === MARKET_CLOSED_REASON)) top.push([MARKET_CLOSED_REASON, closed]);
  return top;
}

// An entry that reached Alpaca: not refused by Alpaca, and not one cancelled before it was sent. The summary's "entry orders sent"
// and the mid-day morning line count the same way.
export const isSentEntry = (r: OrderRecord): boolean => r.status !== "failed" && !(r.status === "canceled" && !r.alpacaOrderId);

export function formatSummary(i: SummaryInput): string {
  const head = `**Daily summary for ${i.day.tradeDate}**`;
  if (!i.day.isTradingDay) return `${head}\nNot a trading day.`;
  if (i.day.status !== "approved") {
    return `${head}\nNo trading today: the limits were not all decided before the open. Equity ${i.account.equity.toFixed(2)}.`;
  }
  const result = computeDay(i.alpacaOrders);
  const sent = i.stored.filter(isSentEntry);
  const refusedByAlpaca = i.stored.filter((r) => r.status === "failed").length;
  const change = i.day.dayStartEquity === null ? null : i.account.equity - i.day.dayStartEquity;
  const reasons = new Map<string, number>();
  let refusedTotal = 0;
  for (const r of i.refusals) {
    const n = typeof r.detail?.count === "number" ? (r.detail.count as number) : 1;
    reasons.set(r.reason, (reasons.get(r.reason) ?? 0) + n);
    refusedTotal += n;
  }
  const closedCount = result.wins + result.losses + result.breakEven;
  // Michael's item 1b of 2026-12-29: the refusals for reasons not listed, so the counts add up to the total.
  const listedReasons = refusalsShown(reasons);
  const refusedOther = refusedTotal - listedReasons.reduce((n, [, c]) => n + c, 0);
  const speed = speedStats(i.stored);
  const fees = estimateFees(i.day.tradeDate, result.fills);
  const bySize = [...result.symbols].sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
  const shown = bySize.slice(0, 8);
  const inWindow = (r: OrderRecord): boolean => Boolean(r.createdAt && Date.parse(r.createdAt) >= i.loadWindow!.start.getTime() && Date.parse(r.createdAt) < i.loadWindow!.end.getTime());
  const lines = [
    head,
    `- Limits: ${limitsShort(i.day)}`,
    `- ${sent.length} ${sent.length === 1 ? "entry" : "entries"} sent (${result.buys} filled)${refusedByAlpaca > 0 ? `; Alpaca refused ${refusedByAlpaca} more` : ""}, ${sellOrdersFilled(result, i.sellFillOrderIds)} sells filled`,
    `- Closed trades: ${closedCount} ${closedCount === 1 ? "position" : "positions"} (${result.wins} won, ${result.losses} lost, ${result.breakEven} broke even)`,
    `- Profit or loss: ${money(result.realized)} from closed trades`,
    change === null ? "" : `- Account equity: ${grouped(i.day.dayStartEquity!)} to ${grouped(i.account.equity)} (${money(change)})`,
    shown.length > 0 ? `- Largest results: ${shown.map((s) => `${s.symbol} ${money(s.net)}`).join("  ")}${bySize.length > shown.length ? `  and ${bySize.length - shown.length} more symbols` : ""}` : "",
    // Decision 2 of 2026-11-06: "carried" only when the day really began with shares held; otherwise the shares are named as unmatched.
    result.unmatchedSellShares > 1e-9 ? (i.carriedAtStart ? `- Note: ${result.unmatchedSellShares} shares were sold that were bought before today (a carried position), with no profit counted for them.` : `- Note: ${result.unmatchedSellShares} sold shares could not be matched to a buy Alpaca showed for today, so no profit is counted for them.`) : "",
    speed ? `- Speed: typical ${speed.median} ms, 95th percentile ${speed.p95} ms, slowest ${speed.slowest} ms (${speed.n} orders)` : "- Speed: no orders were sent",
    ...feeLines(i.day.tradeDate, fees, i.feesRunning),
    i.peak ? `- Borrowing: peak exposure ${i.peak.exposureUsd.toFixed(0)} dollars, ${i.peak.ratio.toFixed(2)} times equity (approved cap ${i.day.limits.borrowingCap})` : "- Borrowing: no entries, none",
    i.stopGap ? stopGapLine(i.stopGap) : "",
    i.requests ? `- Alpaca requests: about ${i.requests.requestsLastMinute} in the minute before this summary, lowest budget in the session ${i.requests.lowestBudget === null ? "unknown" : Math.floor(i.requests.lowestBudget)} of 200, busiest minute ${i.requests.peakTradesPerMinute} orders, held back ${i.requests.refusedByGovernor}${i.requests.rateLimitAnswers !== undefined ? ` · 429s: ${i.requests.rateLimitAnswers}` : ""}` : "",
    `- Refused entries: ${refusedTotal}${refusedTotal ? ` (${[...listedReasons.map(([r, n]) => `${r.slice(0, 70)}: ${n}`), ...(refusedOther > 0 ? [`other reasons: ${refusedOther}`] : [])].join("; ")})` : ""}`,
    ...(i.middayLines ?? []).map((l) => `- ${l}`),
    `- Stop flag: ${i.stop?.on ? `ON (${i.stop.reason})` : "off"}. End of day: ${i.flat === null ? "flat status not checked" : i.flat ? "flat" : "**NOT FLAT**"}.`,
    // The load window's part and the rest of the day come last: the facts above are the whole day's.
    ...(i.loadWindow
      ? [
          i.loadWindowKind === "afternoon" ? "**Afternoon load window**" : "**Load day**",
          ...partLines(`${i.loadWindowKind === "afternoon" ? "Afternoon load window" : "Load window"} (${centralClock(i.loadWindow.start)} to ${centralClock(i.loadWindow.end)})`, i.stored.filter(inWindow), i.alpacaOrders),
          ...(i.loadExtras ? loadExtraLines(i.loadExtras, windowLimitCounts(i.stored.filter(inWindow), i.alpacaOrders), i.loadWindowKind === "afternoon" ? afternoonLoadExits(i.day) : undefined) : []),
          ...partLines("Rest of the day", i.stored.filter((r) => !inWindow(r)), i.alpacaOrders),
          ...(i.afternoonOnLoadDay ? [`- afternoon load window ${centralClock(i.afternoonOnLoadDay.start)} to ${centralClock(i.afternoonOnLoadDay.end)} (by \`load afternoon\`, ${exitsInWords(afternoonLoadExits(i.day))}): its entries are counted in the rest of the day`] : []),
        ]
      : []),
    // Last, so "the totals above" covers the load window's part too.
    i.listComplete === false ? "**Warning: the day's order list was longer than I could read, so the totals above may be incomplete.**" : "",
    i.fillsCheck === null || (i.fillsCheck && (!i.fillsCheck.complete || i.fillsCheck.stillMissing > 0)) ? "**Warning: I could not check every order against Alpaca's list of today's fills, so orders Alpaca's order list left out may be missing from the totals above.**" : "",
    "`help summary` explains the figures.",
  ];
  // The footer rule (discord.ts): the daily summary is research input for Michael's next decisions.
  return [...lines.filter(Boolean), NOT_ADVICE].join("\n");
}
