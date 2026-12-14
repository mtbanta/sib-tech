// THE PLACEHOLDER STRATEGY ("busy"). It is MEANINGLESS AS A STRATEGY and is not meant to make money. Its only job is
// to exercise the stack at volume: it trades often, stays long only, ends the day flat (the close-out sells what is
// left; each entry also carries a take-profit and a protective stop resting at Alpaca), and stays inside every limit
// (the order gate and the governor check each entry; this file only proposes).
//
// Rule, in plain words. For each name on the day's live list, keep the last 12 trade prices. When a trade prints
// higher than the one before it AND at or above the average of those 12, and at least 15 seconds have passed since
// this name last signalled, propose a buy: a take-profit 0.25 percent above, a stop 0.4 percent below (or the day's own bracket, bracket.ts). The gate
// decides whether it goes out. The same trades always give the same signals (no clock, no randomness).
//
// Load day (load-mode.ts, release B and the speed release): while the load window is on, ANY new print is a signal once 1 second
// has passed since that name's last signal. The entry is a limit buy at the print rounded down to the cent plus 1 cent (Michael's ruling
// 3 of 2026-11-16, `limitEntryPrice`; before: at or below the price seen), with the take-profit LOAD_TAKE_PROFIT_CENTS above and the stop
// LOAD_STOP_CENTS below that limit price, so positions turn over fast. Outside the window, and on every normal day, the rule above is unchanged.
// Michael's request of 2026-11-18: an afternoon load window may carry its own stop and take-profit distances (`load afternoon stop 5 take 3`);
// `loadExits` gives the values in force at a trade's time (the defaults, 2 and 1 cents, everywhere else).
import type { Trade } from "./stream.ts";
import { DEFAULT_LOAD_EXITS, LOAD_COOLDOWN_SECONDS, limitEntryPrice, type LoadExits } from "./load-mode.ts";
import { isTurnedDown } from "./turn-down.ts";

// "Turns down" (piece 4, turn-down.ts): the listed names' reference prices and Y; the names already turned down (a restart); told once per name.
export interface TurnDownOptions {
  refs: ReadonlyMap<string, number>;
  pct: number;
  already?: Iterable<string>;
  onTurn?: (symbol: string, price: number, ref: number, at: Date) => void;
}

export const WINDOW = 12;
export const COOLDOWN_SECONDS = 15;
export const TAKE_PROFIT_FRACTION = 0.0025;
export const STOP_FRACTION = 0.004;

export interface Signal {
  symbol: string;
  price: number;
  tradeTime: Date;
  stopPrice: number;
  takeProfitPrice: number;
  // Release B: made in the load window (the gate then sends 1 share).
  load?: boolean;
  // The speed release: in the load window the entry is a limit buy at this price (the print rounded down to the cent).
  // Capped entries (Michael's answers of 2026-12-03, capped.ts): on a normal day with the switch on, the limit price of the capped entry.
  limitPrice?: number;
  // Capped entries: the cushion in percent the limit was priced with. Present means the entry must go out capped or not at all (the gate
  // recomputes the limit and refuses on any doubt); `limitPrice` is then absent only when no capped price fits under the 1% ceiling.
  capped?: { pct: number };
}

const cents = (x: number) => Math.round(x * 100) / 100;

export class BusyPlaceholder {
  private readonly watch: ReadonlySet<string>;
  private readonly prices = new Map<string, number[]>();
  private readonly lastSignal = new Map<string, number>();
  private readonly loadActive: (t: Date) => boolean;
  private readonly loadExits: (t: Date) => LoadExits;
  private readonly uncappedTake: (t: Date) => number | null;
  private readonly normalExits: (t: Date) => { stopPct: number; takePct: number } | null;
  private readonly cappedEntry: (t: Date, price: number) => { pct: number; limitPrice: number | null } | null;
  private readonly turnDown: TurnDownOptions | null;
  private readonly turned = new Set<string>();

  // `loadActive` says whether the load window is on at a trade's time (the worker passes it on a load day only). `loadExits` gives that
  // window's stop and take-profit distances at the trade's time (the defaults when not given). `cappedEntry` (capped entries, Michael's
  // answers of 2026-12-03): the cushion and the limit price for a normal entry at a trade's time and price, or null (a market buy, as before).
  constructor(symbols: readonly string[], opts: { loadActive?: (t: Date) => boolean; loadExits?: (t: Date) => LoadExits; normalExits?: (t: Date) => { stopPct: number; takePct: number } | null; uncappedTake?: (t: Date) => number | null; cappedEntry?: (t: Date, price: number) => { pct: number; limitPrice: number | null } | null; turnDown?: TurnDownOptions } = {}) {
    this.watch = new Set(symbols);
    this.loadActive = opts.loadActive ?? (() => false);
    this.loadExits = opts.loadExits ?? (() => DEFAULT_LOAD_EXITS);
    this.normalExits = opts.normalExits ?? (() => null);
    this.uncappedTake = opts.uncappedTake ?? (() => null);
    this.cappedEntry = opts.cappedEntry ?? (() => null);
    this.turnDown = opts.turnDown ?? null;
    for (const s of opts.turnDown?.already ?? []) this.turned.add(s);
  }

  // The names turned down on this list (piece 4).
  turnedDown(): string[] {
    return [...this.turned];
  }

  // S1 of the after-open list (piece 3, section 4.2; Michael's answer 3 of 2026-12-13): when the stream switches from the provisional names to the
  // list, a name on both keeps the prices it has seen, so its 12-print warm-up is not started again. Only the prices are carried; no signal
  // time is (a refused signal during the hold never delays the first entry after the list).
  carryPricesFrom(previous: BusyPlaceholder): number {
    let carried = 0;
    for (const [symbol, ring] of previous.prices) {
      if (!this.watch.has(symbol) || this.prices.has(symbol)) continue;
      this.prices.set(symbol, ring.slice(-WINDOW));
      carried++;
    }
    return carried;
  }

  onTrade(t: Trade): Signal | null {
    if (!this.watch.has(t.symbol) || !(t.price > 0)) return null;
    const time = new Date(t.time);
    if (Number.isNaN(time.getTime())) return null;
    const ring = this.prices.get(t.symbol) ?? [];
    const previous = ring[ring.length - 1];
    ring.push(t.price);
    if (ring.length > WINDOW) ring.shift();
    this.prices.set(t.symbol, ring);
    const load = this.loadActive(time);
    // Piece 4: a name that turned down gets no new signal until the next list (a new strategy); its prices are still kept above. Never in a
    // load window (load periods are unchanged; round 1, its probe P5).
    if (this.turnDown && !load) {
      if (this.turned.has(t.symbol)) return null;
      const ref = this.turnDown.refs.get(t.symbol);
      if (ref !== undefined && isTurnedDown(t.price, ref, this.turnDown.pct)) {
        this.turned.add(t.symbol);
        try {
          this.turnDown.onTurn?.(t.symbol, t.price, ref, time);
        } catch {
          /* a listener must never break the stream */
        }
        return null;
      }
    }
    // Release B: in the load window any new print is a signal (once the cooldown has passed); outside it, the uptick rule.
    if (!load) {
      if (ring.length < WINDOW || previous === undefined || !(t.price > previous)) return null;
      const mean = ring.reduce((s, x) => s + x, 0) / ring.length;
      if (t.price < mean) return null;
    }
    const cooldown = load ? LOAD_COOLDOWN_SECONDS : COOLDOWN_SECONDS;
    const last = this.lastSignal.get(t.symbol);
    if (last !== undefined && time.getTime() - last < cooldown * 1000) return null;
    const limit = load ? limitEntryPrice(t.price) : null;
    const exits = load ? this.loadExits(time) : DEFAULT_LOAD_EXITS;
    if (load && (limit === null || limit - exits.stopCents / 100 <= 0)) return null;
    this.lastSignal.set(t.symbol, time.getTime());
    if (load) {
      const stopPrice = cents(limit! - exits.stopCents / 100);
      const takeProfitPrice = cents(limit! + exits.takeProfitCents / 100);
      return { symbol: t.symbol, price: t.price, tradeTime: time, stopPrice, takeProfitPrice, load: true, limitPrice: limit! };
    }
    // Michael's answer 4 of 2026-11-30 (bracket.ts): the day's own bracket in percent, else the defaults.
    // The trailing stop, uncapped (Michael, 2026-11-30, trail.ts): the bracket's own take-profit is replaced by the far one.
    const day = this.normalExits(time);
    const far = day ? this.uncappedTake(time) : null;
    const own = day && far !== null ? { ...day, takePct: far } : day;
    const stopPrice = Math.min(cents(t.price * (1 - (own ? own.stopPct / 100 : STOP_FRACTION))), cents(t.price - 0.02));
    const takeProfitPrice = Math.max(cents(t.price * (1 + (own ? own.takePct / 100 : TAKE_PROFIT_FRACTION))), cents(t.price + 0.02));
    // Capped entries (answer 4: the exits stay priced from the signal price, above): the same signal carrying its limit price.
    const capped = this.cappedEntry(time, t.price);
    if (capped) return { symbol: t.symbol, price: t.price, tradeTime: time, stopPrice, takeProfitPrice, capped: { pct: capped.pct }, ...(capped.limitPrice !== null ? { limitPrice: capped.limitPrice } : {}) };
    return { symbol: t.symbol, price: t.price, tradeTime: time, stopPrice, takeProfitPrice };
  }
}
