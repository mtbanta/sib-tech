// The close-out fix (Michael's approval of 2026-12-03, night, item 4): "in whole-account sales, an order no longer counts as holding shares
// when Alpaca's live updates have reported that exact order cancelled or filled, or when Alpaca's positions show the shares free and the only
// orders the list says hold them are already reported cancelled or filled. No extra requests."
//
// Why: at the 2:45 close-out of 2026-12-03 Alpaca's open-orders list still showed the take-profits as pending_cancel 5.4 s and 15.5 s after
// Alpaca's own records had them cancelled (the two blocked looks), while its positions already showed every share free; the sale's wait ran out twice on that list.
//
// This module only remembers, by exact Alpaca order id, the orders the live updates reported `canceled` or `fill` (filled in full), with the
// worker's clock at the report's FIRST arrival. Never `partial_fill`, `pending_cancel`, `replaced`, `expired` or any update for the symbol. It
// sends nothing and never retries. A sale asks `endedBefore(id, cutoffMs)`: the report counts only if it arrived at or before `cutoffMs`, a
// moment before the sale's read of the positions it acts on began (for a wait look and the gate, before their open orders were read too),
// so that read already shows the report's effect (a filled sale's shares gone, a cancelled order's shares back). Where Alpaca does not report
// a finite free count (`qtyAvailable`) for the position, or the position is not in that read, the sales do not ask at all (narrower than Michael's first clause; every sale and the sell gate keep each sell under
// that free count). One exception, by Michael's item 2 of 2026-12-04 ("a reported-cancelled or filled order also stops counting when its
// position is already gone. It must not change how any sale is sized."): the whole-account wait's test, and the close-out looks that
// record it, do ask for a position gone from a positions read that succeeded (sells.ts, `endedNotCountedForWait`); the selling step and
// the sell gate still do not.
//
// Builder's reading, accepted by Michael (2026-12-04, about 7:20 AM CT: "Clause 2: your reading is accepted"): his second clause ("when Alpaca's positions show the shares free and the only orders the list
// says hold them are already reported cancelled or filled") needs no rule of its own. It is what the per-id rule gives together with the
// other half of the whole-account wait's test (a position whose free count is below its shares still holds the wait): nothing is ever left
// out without its own report by exact id.
//
// Bounds: a report older than ENDED_REPORTS_MEMORY_MS is dropped, and at most ENDED_REPORTS_MAX are kept. When the memory is full after the old
// reports are dropped, a new report is NOT added (it is counted in `full`), so the order keeps counting as holding shares, as before this fix:
// forgetting only ever makes a sale wait longer, never sell more.
//
// Research input for a human decision, never an instruction to act. Paper trading only.
import type { TradeUpdate } from "./order-stream.ts";

export const ENDED_REPORTS_MEMORY_MS = 15 * 60_000;
export const ENDED_REPORTS_MAX = 20_000;

export type EndedEvent = "canceled" | "fill";

// What a sale reads: the report for this exact order id, if it arrived at or before `cutoffMs` (and is still remembered), else null.
export interface EndedLookup {
  endedBefore(id: string, cutoffMs: number): EndedEvent | null;
}

export class EndedReports implements EndedLookup {
  private readonly now: () => number;
  // Order id -> the report and the worker's clock at its first arrival. Insertion order is arrival order.
  private readonly seen = new Map<string, { event: EndedEvent; atMs: number }>();
  readonly counts = { noted: 0, full: 0 };
  constructor(now: () => number) {
    this.now = now;
  }

  // Told about every live update on arrival (never throws). A second report of the same order keeps the first arrival.
  note(u: TradeUpdate): void {
    try {
      if (u.event !== "canceled" && u.event !== "fill") return;
      const id = u.order?.id;
      if (typeof id !== "string" || id === "") return;
      const t = this.now();
      this.prune(t);
      if (this.seen.has(id)) return;
      if (this.seen.size >= ENDED_REPORTS_MAX) {
        this.counts.full++;
        return;
      }
      this.seen.set(id, { event: u.event, atMs: t });
      this.counts.noted++;
    } catch {
      // bookkeeping only: never breaks the live updates
    }
  }

  private prune(t: number): void {
    for (const [id, r] of this.seen) {
      if (t - r.atMs <= ENDED_REPORTS_MEMORY_MS) break;
      this.seen.delete(id);
    }
  }

  endedBefore(id: string, cutoffMs: number): EndedEvent | null {
    const r = this.seen.get(id);
    if (!r || !Number.isFinite(cutoffMs)) return null;
    if (r.atMs > cutoffMs) return null;
    if (this.now() - r.atMs > ENDED_REPORTS_MEMORY_MS) return null;
    return r.event;
  }

  // For tests: how many reports are remembered (nothing stores it, nor `counts`).
  size(): number {
    return this.seen.size;
  }
}
