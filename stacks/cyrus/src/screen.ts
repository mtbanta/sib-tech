// The daily screen. A deliberately simple placeholder: its job is to exercise the plumbing, not to find
// anything worth trading. It looks at the last few completed daily bars (consolidated prices) and keeps the
// liquid names whose last session traded far more than their recent norm.
//
// Rule, in plain words:
//   1. price: last close between MIN_PRICE and MAX_PRICE dollars
//   2. liquid: average daily dollar volume over the window of at least MIN_DOLLAR_VOLUME
//   3. rank by last session volume divided by the average of the earlier sessions (unusual activity)
//   4. keep the top N, where N is the live list size
// Michael's request of 2026-12-02 ("the screen skips names priced above the day's largest position"): with a price ceiling set
// (`priceCeilingUsd`, the day's decided largest position in dollars), a name whose last close is above it is passed over in step 4
// and the list is filled from the remaining names in rank order, so it holds only names of which at least one share can be bought within the largest position at that close.
// The gate is unchanged: a name that opens above the limit after the screen is still refused there.
// A load day (load-mode.ts) ranks instead by average daily share volume (the most shares traded gives the most prints on
// the free feed), with its own price band and list size. A normal day leaves `rankBy` unset and is unchanged.
import { DEFAULT_LIVE_LIST_SIZE } from "./config.ts";

export interface Bar {
  t: string;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export interface ScreenOptions {
  minPrice: number;
  maxPrice: number;
  minDollarVolume: number;
  minSessions: number;
  listSize: number;
  rankBy?: "ratio" | "shares";
  // The price ceiling in dollars (Michael's request of 2026-12-02): skip a name whose last close is above it. Unset: no ceiling.
  priceCeilingUsd?: number;
}

// listSize: since Michael's request A of 2026-12-06 the live list's size on a normal day is the setting LIVE_LIST_SIZE (default 25, config.ts),
// which main.ts passes as the size; this default matches it.
export const DEFAULT_SCREEN: ScreenOptions = { minPrice: 10, maxPrice: 500, minDollarVolume: 100_000_000, minSessions: 4, listSize: DEFAULT_LIVE_LIST_SIZE };

export interface Candidate {
  symbol: string;
  lastClose: number;
  avgDollarVolume: number;
  volumeRatio: number;
  avgShares: number;
}

// A name passed over for price: its last close was above the ceiling while the list was still being filled.
// `keptBefore`: how many names the screen had kept ahead of it in rank order.
export interface PriceSkip {
  symbol: string;
  lastClose: number;
  keptBefore: number;
}

export function screen(barsBySymbol: ReadonlyMap<string, readonly Bar[]>, options: ScreenOptions = DEFAULT_SCREEN): Candidate[] {
  return screenWithSkips(barsBySymbol, options).list;
}

// The screen, also returning the names passed over for price: each one met in rank order before the list reached its size (every one
// when the candidates ran out first). Names ranked after the list filled are not looked at, so not counted.
export function screenWithSkips(barsBySymbol: ReadonlyMap<string, readonly Bar[]>, options: ScreenOptions = DEFAULT_SCREEN): { list: Candidate[]; skippedForPrice: PriceSkip[] } {
  const out: Candidate[] = [];
  for (const [symbol, bars] of barsBySymbol) {
    if (bars.length < options.minSessions) continue;
    const sorted = [...bars].sort((a, b) => a.t.localeCompare(b.t));
    const last = sorted[sorted.length - 1]!;
    if (!(last.c >= options.minPrice && last.c <= options.maxPrice)) continue;
    const avgDollar = sorted.reduce((s, b) => s + b.c * b.v, 0) / sorted.length;
    if (!(avgDollar >= options.minDollarVolume)) continue;
    const earlier = sorted.slice(0, -1);
    const earlierAvg = earlier.reduce((s, b) => s + b.v, 0) / earlier.length;
    if (!(earlierAvg > 0)) continue;
    out.push({ symbol, lastClose: last.c, avgDollarVolume: avgDollar, volumeRatio: last.v / earlierAvg, avgShares: sorted.reduce((s, b) => s + b.v, 0) / sorted.length });
  }
  // Highest ratio first (or, on a load day, most shares traded); ties broken by symbol so the same data always gives the same list.
  if (options.rankBy === "shares") out.sort((a, b) => b.avgShares - a.avgShares || a.symbol.localeCompare(b.symbol));
  else out.sort((a, b) => b.volumeRatio - a.volumeRatio || a.symbol.localeCompare(b.symbol));
  // The price ceiling is applied in rank order before the list is cut to size, so the list is filled from the remaining names in rank order. A ceiling that is
  // not a positive number is no ceiling (today's behaviour).
  const ceiling = options.priceCeilingUsd;
  const hasCeiling = typeof ceiling === "number" && Number.isFinite(ceiling) && ceiling > 0;
  const list: Candidate[] = [];
  const skippedForPrice: PriceSkip[] = [];
  for (const c of out) {
    if (list.length >= options.listSize) break;
    if (hasCeiling && c.lastClose > ceiling) skippedForPrice.push({ symbol: c.symbol, lastClose: c.lastClose, keptBefore: list.length });
    else list.push(c);
  }
  return { list, skippedForPrice };
}

// The free IEX stream carries at most 30 symbols. A bigger request is cut down, never sent.
export const IEX_STREAM_CAP = 30;
export function liveListSize(requested: number, feed: "iex" | "sip"): number {
  return feed === "iex" ? Math.min(requested, IEX_STREAM_CAP) : requested;
}

// Michael, 2026-11-12 (afternoon): every screen asks Alpaca whether each name is tradable and drops any that is not (OMH, refused 166
// times on 2026-11-12 as "not tradable"). Names are checked in rank order until the list is full. A check that fails (not an answer)
// keeps the name and is reported as unchecked: a name Alpaca refuses only costs refused entries, while dropping on a failed check
// could empty the list.
export const TRADABLE_SPARE = 15; // extra ranked names screened so dropped ones can be replaced
export async function pickTradable(ranked: readonly string[], size: number, tradable: (symbol: string) => Promise<boolean>): Promise<{ kept: string[]; dropped: string[]; unchecked: string[] }> {
  const kept: string[] = [];
  const dropped: string[] = [];
  const unchecked: string[] = [];
  for (const s of ranked) {
    if (kept.length >= size) break;
    let ok: boolean | null;
    try {
      ok = await tradable(s);
    } catch {
      ok = null;
    }
    if (ok === false) dropped.push(s);
    else {
      kept.push(s);
      if (ok === null) unchecked.push(s);
    }
  }
  return { kept, dropped, unchecked };
}

// The screen as the worker's live list uses it (main.ts calls this; kept here so it can be tested): the ranked names plus spares, with
// the day's price ceiling, then Alpaca's tradable check in rank order. Logs `screen_not_tradable` as before. `skippedForPrice` keeps only
// the names passed over ahead of the last name listed when the list is full, and every one when it is short.
export async function screenLiveList(args: {
  bars: ReadonlyMap<string, readonly Bar[]>;
  base: ScreenOptions;
  size: number;
  load: boolean;
  priceCeilingUsd?: number;
  tradable: (symbol: string) => Promise<boolean>;
  log?: (level: "info" | "warn" | "error", event: string, data?: Record<string, unknown>) => void;
}): Promise<{ symbols: string[]; skippedForPrice: Array<{ symbol: string; lastClose: number }> }> {
  const { list, skippedForPrice } = screenWithSkips(args.bars, { ...args.base, listSize: args.size + TRADABLE_SPARE, ...(args.priceCeilingUsd !== undefined ? { priceCeilingUsd: args.priceCeilingUsd } : {}) });
  const ranked = list.map((c) => c.symbol);
  const { kept: symbols, dropped, unchecked } = await pickTradable(ranked, args.size, args.tradable);
  if (dropped.length > 0 || unchecked.length > 0) args.log?.(dropped.length > 0 ? "info" : "warn", "screen_not_tradable", { load: args.load, dropped, unchecked });
  // The list is full: count only the names skipped ahead of its last name. Not full: every ranked name was looked at, so all count.
  const reach = symbols.length >= args.size && symbols.length > 0 ? ranked.indexOf(symbols[symbols.length - 1]!) : Infinity;
  return { symbols, skippedForPrice: skippedForPrice.filter((s) => s.keptBefore <= reach).map((s) => ({ symbol: s.symbol, lastClose: s.lastClose })) };
}

// The date (YYYY-MM-DD, as the bar's own time starts) of the newest daily bar the screen saw, or null with no bars. Logging only (Michael's
// request A of 2026-12-06; main.ts buildLiveList reads it from the same bars): the re-screen at a pause records it, so the first day
// measures whether a mid-day read of daily bars includes today's partial bar. The ranking never reads it.
export function newestBarDay(bars: ReadonlyMap<string, readonly Bar[]>): string | null {
  let newest: string | null = null;
  for (const list of bars.values()) for (const b of list) if (typeof b.t === "string" && (newest === null || b.t > newest)) newest = b.t;
  return newest === null ? null : newest.slice(0, 10);
}

// The price ceiling for a screen (Michael's request of 2026-12-02): the day's largest position as stored when the screen runs, if
// Michael has decided that limit (approved it, or set it by command). Undecided (no trading follows unless he decides it before the
// open), or the day cannot be read, or the value is not a positive number: no ceiling, today's behaviour, and the caller logs why.
// If Michael changes the limit after the screen (before Armed either way, after Armed tighter only), the list is not screened again;
// the gate still decides every entry against the limit in force.
export function priceCeilingFor(day: { decided: Partial<Record<string, boolean>>; limits: { maxPositionUsd: number } } | null | undefined): { ceilingUsd: number } | { ceilingUsd: null; why: string } {
  if (!day) return { ceilingUsd: null, why: "the day record could not be read" };
  if (day.decided.position !== true) return { ceilingUsd: null, why: "the largest position is not decided yet" };
  const v = day.limits.maxPositionUsd;
  if (!(typeof v === "number" && Number.isFinite(v) && v > 0)) return { ceilingUsd: null, why: "the stored largest position is not a positive number" };
  return { ceilingUsd: v };
}

// The live list post's line when any name was skipped for price (no names: the run log has them). Empty when none were skipped.
export function priceSkipLine(skipped: number, ceilingUsd: number | null): string {
  if (!(skipped > 0) || ceilingUsd === null) return "";
  return `Skipped for price (above the ${ceilingUsd} dollar largest position): ${skipped} ${skipped === 1 ? "name" : "names"}.`;
}
