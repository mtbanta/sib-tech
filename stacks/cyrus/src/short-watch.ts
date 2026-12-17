// Fixes 1 and 2 of the short-position check (Michael's approval of 2026-12-17: "Fixes 1 and 2: build them, group 1, on their own branch.";
// the C2 log, "The short-position check, parts 1 and 2"). Alpaca support says both linked exits of a bracket or an exit pair may fill in
// a very fast market, which leaves a negative share count (a short) on a long-only account. This stack never buys to cover (fix 3 is
// held: Michael closes a short by hand), so all it does here is notice, record and say so plainly.
//
// It never sends an order and never reads Alpaca itself: it is told about the positions reads and live updates that already happen.
// Bounds (the run log cannot be flooded by a short that persists): at most one `short_position_seen` row per symbol and place a trading
// day, at most SHORT_ROWS_PER_DAY rows a day in all, and at most one alert per symbol a day (at most SHORT_ALERTS_PER_DAY alerts a day).
// The memory is this process's only: a restart may post a symbol's alert once more that day.

// A count below this is a short (the same tolerance the stream uses for "flat").
export const SHORT_EPS = 1e-9;
export const SHORT_ROWS_PER_DAY = 50;
export const SHORT_ALERTS_PER_DAY = 30;

// Where a short was seen: a fixed small set, so the per-day row key stays bounded.
export type ShortWhere = "positions read" | "live update" | "order sync" | "sale" | "close-out" | "loss stop" | "not-flat check";
export type OnShort = (symbol: string, qty: number, where: ShortWhere) => void;

export const isShort = (qty: number): boolean => qty < -SHORT_EPS;

export function shortsOf(positions: ReadonlyArray<{ symbol: string; qty: number }>): Array<{ symbol: string; qty: number }> {
  return positions.filter((p) => isShort(p.qty)).map((p) => ({ symbol: p.symbol, qty: p.qty }));
}

// One short in plain words (the alert's text without the mention).
export function shortReads(symbol: string, qty: number): string {
  return `${symbol} reads ${qty} shares (a short).`;
}
export const SHORT_CANNOT_COVER = "The stack is long only and cannot buy to cover; close it by hand in Alpaca.";

// The sentence the close-out, loss stop, not-flat and morning texts add for shorts, or "" when there are none.
export function shortSentence(shorts: ReadonlyArray<{ symbol: string; qty: number }>): string {
  if (shorts.length === 0) return "";
  return `${shorts.map((s) => shortReads(s.symbol, s.qty)).join(" ")} ${SHORT_CANNOT_COVER}`;
}

// The alert: "**Michael: SYM reads -N shares (a short).** The stack is long only and cannot buy to cover; close it by hand in Alpaca."
export function shortAlertText(symbol: string, qty: number): string {
  return `**Michael: ${shortReads(symbol, qty)}** ${SHORT_CANNOT_COVER}`;
}

// Tells `onShort` about every short in `positions`. Never throws (the reads it rides on must never break).
export function noteShorts(onShort: OnShort | undefined, positions: ReadonlyArray<{ symbol: string; qty: number }>, where: ShortWhere): void {
  if (!onShort) return;
  try {
    for (const p of positions) if (isShort(p.qty)) onShort(p.symbol, p.qty, where);
  } catch {
    /* noticing must never break a read */
  }
}

export interface ShortWatchDeps {
  now: () => number;
  // The trading day (America/New_York date) of a time, for the per-day memory.
  dateOf: (ms: number) => string;
  // Stores the `short_position_seen` row (the worker logs it at warn level, which is always stored). Never awaited.
  row: (fields: Record<string, unknown>) => void;
  // Posts the alert to `alerts`, naming Michael. Never awaited.
  alert: (text: string) => void;
}

export class ShortWatch {
  private date: string | null = null;
  private readonly rows = new Set<string>();
  private readonly alerted = new Set<string>();
  readonly counts = { seen: 0, rows: 0, alerts: 0 };
  private readonly d: ShortWatchDeps;

  constructor(deps: ShortWatchDeps) {
    this.d = deps;
  }

  // A short was seen. Synchronous, never throws, never waits.
  seen(symbol: string, qty: number, where: ShortWhere): void {
    try {
      if (!isShort(qty)) return;
      const t = this.d.now();
      const date = this.d.dateOf(t);
      if (date !== this.date) {
        this.date = date;
        this.rows.clear();
        this.alerted.clear();
      }
      this.counts.seen++;
      const key = `${symbol}\n${where}`;
      if (!this.rows.has(key) && this.rows.size < SHORT_ROWS_PER_DAY) {
        this.rows.add(key);
        this.counts.rows++;
        this.d.row({ symbol, qty, where, at: new Date(t).toISOString() });
      }
      if (!this.alerted.has(symbol) && this.alerted.size < SHORT_ALERTS_PER_DAY) {
        this.alerted.add(symbol);
        this.counts.alerts++;
        this.d.alert(shortAlertText(symbol, qty));
      }
    } catch {
      /* noticing must never break the caller */
    }
  }
}
