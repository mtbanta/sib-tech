// THE LOAD WINDOW'S ENTRY WAIT (the speed release, Michael's decision 4 of 2026-11-05). In the load window every entry is a 1-share
// LIMIT buy at the price seen plus 1 cent (Michael's ruling 3 of 2026-11-16; before: at or below the price seen). One that Alpaca has not filled LOAD_ENTRY_WAIT_MS after it accepted it is cancelled, so its
// symbol is free for the next print instead of waiting on a price that has moved away.
//
// Safety:
//   - only an entry the gate sent as a 1-share limit buy is ever scheduled here (a 1-share order cannot partly fill, so a cancel can
//     never leave part of a position behind), or a capped entry (below), which is never cancelled once any fill of it has arrived;
//   - the cancel goes to the entry order itself. If Alpaca has already filled it, Alpaca may refuse the cancel ("already filled",
//     treated as done by the client) and the position keeps both of its exits. But when the cancel reaches Alpaca as the entry fills,
//     Alpaca fills the entry and still cancels both exits (0.05 to 1.06 seconds later): 24 of 24 such cases on 2026-11-11, and 3 on
//     2026-11-09 (the earlier comment here said the exits were kept, which was wrong). A5 of 2026-11-12: the time each cancel was sent is
//     kept, so a fill that arrives after it starts the fast sale at once (worker.ts, risk.ts fastLostExitSale);
//   - an entry whose fill has already arrived on the live order updates is not cancelled at all;
//   - nothing here sends an order or a sell, and the symbol is freed only by the live update of the cancel (order-stream.ts), or by
//     the order sync, never by this timer.
// Each cancel is one request to Alpaca (not an order: it does not count against the trades-a-minute ceiling).
//
// CAPPED ENTRIES (Michael's answers of 2026-12-03, capped.ts): a capped entry is a limit bracket of any number of shares on a normal day. It
// gets the same wait (CAPPED_WAIT_MS, 5 seconds from Alpaca's acceptance) and the same single cancel, sent once with no retry (answer 2), with
// one difference: a capped entry partly filled at its time limit is NOT cancelled (answer 3: "keep working until Friday's option C test
// answers what Alpaca does"); it is logged (`capped_partial_at_limit`, logging only) and keeps working. Any fill arrived means no cancel, as
// for load entries, so a partly filled entry was already never cancelled here; only the log is new. A cancel that crosses a fill is the A5
// case above: the worker's fast sale sells the whole filled quantity through the sell gate. Each capped entry's outcome is logged once
// (`capped_entry`: filled at once, filled within the limit, partial at the limit, expired, or the cancel failed), plus a second row
// "crossed" when a fill arrives after its cancel was sent. Logging only: no outcome changes what is sent.

import { CAPPED_AT_ONCE_MS } from "./capped.ts";

const CANCEL_SENT_KEEP = 20_000;

export interface CappedInfo {
  limitPrice: number;
  signalPrice: number;
  pct: number;
}

export interface EntryExpiryDeps {
  cancelOrder: (alpacaOrderId: string) => Promise<void>;
  // True once a fill of this entry has arrived on the live order updates.
  wasFilled: (clientOrderId: string) => boolean;
  setTimer?: (fn: () => void, ms: number) => unknown;
  log?: (event: string, data?: Record<string, unknown>) => void;
  // Milliseconds now (A5: when each cancel was sent). The tests use a simulated clock.
  nowMs?: () => number;
  // Capped entries, for the log only: the entry's filled and final state as the live order updates last showed it (null: not known).
  fillState?: (clientOrderId: string) => { filledQty: number; final: boolean } | null;
}

// Capped entries, for the log only (separate from `counts`, whose shape the per-minute statistics store).
export interface CappedCounts {
  scheduled: number;
  filledAtOnce: number;
  filledWithinLimit: number;
  partialAtLimit: number;
  expired: number;
  crossed: number;
  cancelFailed: number;
}
const NO_CAPPED: CappedCounts = { scheduled: 0, filledAtOnce: 0, filledWithinLimit: 0, partialAtLimit: 0, expired: 0, crossed: 0, cancelFailed: 0 };

export interface ExpiryCounts {
  scheduled: number;
  // Cancel requests sent (Alpaca may still have filled some first; the live updates count the entries really cancelled).
  cancelled: number;
  // Not cancelled because their fill had already arrived.
  filledFirst: number;
  // Cancel requests that failed (the entry stays working; the order sync and the close-out still see it).
  failed: number;
}

export class EntryExpiry {
  counts: ExpiryCounts = { scheduled: 0, cancelled: 0, filledFirst: 0, failed: 0 };
  private readonly d: EntryExpiryDeps;
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly pending = new Set<Promise<void>>();
  // A5: when the cancel of each entry (client id) was sent, for the day (at most CANCEL_SENT_KEEP entries are kept).
  private readonly cancelSent = new Map<string, number>();
  // Capped entries (log only): each scheduled capped entry by client id, with when Alpaca's acceptance was known and when its first fill
  // arrived (at most CANCEL_SENT_KEEP kept, oldest dropped first).
  private readonly capped = new Map<string, { e: { clientOrderId: string; symbol: string; qty: number; capped: CappedInfo }; acceptedAt: number; firstFillAt?: number }>();
  cappedCounts: CappedCounts = { ...NO_CAPPED };

  constructor(deps: EntryExpiryDeps) {
    this.d = deps;
    this.setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  }

  private now(): number {
    return (this.d.nowMs ?? Date.now)();
  }

  // Starts the wait for one entry the gate has just sent (Alpaca has accepted it). A load entry only when it is 1 share; a capped entry of
  // any whole number of shares.
  schedule(e: { clientOrderId: string; alpacaOrderId: string; symbol: string; qty: number; capped?: CappedInfo }, waitMs: number): void {
    if (!(waitMs > 0)) return;
    if (e.capped ? !(Number.isInteger(e.qty) && e.qty >= 1) : e.qty !== 1) return;
    this.counts.scheduled++;
    if (e.capped) {
      this.cappedCounts.scheduled++;
      this.capped.set(e.clientOrderId, { e: { clientOrderId: e.clientOrderId, symbol: e.symbol, qty: e.qty, capped: e.capped }, acceptedAt: this.now() });
      if (this.capped.size > CANCEL_SENT_KEEP) this.capped.delete(this.capped.keys().next().value!);
    }
    this.setTimer(() => {
      const p = this.expire(e).finally(() => this.pending.delete(p));
      this.pending.add(p);
    }, waitMs);
  }

  // Capped entries (log only): the first fill of an entry arrived on the live order updates (the worker tells every first entry fill). A fill
  // of a capped entry whose cancel was already sent is the crossing case: logged as "crossed" (the worker starts the fast sale itself).
  noteEntryFill(clientOrderId: string, filledQty: number): void {
    const c = this.capped.get(clientOrderId);
    if (!c) return;
    if (c.firstFillAt === undefined) c.firstFillAt = this.now();
    const sentAt = this.cancelSent.get(clientOrderId);
    if (sentAt !== undefined) {
      this.cappedCounts.crossed++;
      this.logCapped(c, "crossed", { filledQty, msFromCancel: c.firstFillAt - sentAt });
    }
  }

  private logCapped(c: { e: { clientOrderId: string; symbol: string; qty: number; capped: CappedInfo }; acceptedAt: number; firstFillAt?: number }, outcome: string, extra: Record<string, unknown> = {}): void {
    const k = c.e.capped;
    this.d.log?.("capped_entry", { symbol: c.e.symbol, clientOrderId: c.e.clientOrderId, outcome, qty: c.e.qty, signalPrice: k.signalPrice, limitPrice: k.limitPrice, cushion: Math.round((k.limitPrice - k.signalPrice) * 10_000) / 10_000, cushionPct: k.pct, msToFill: c.firstFillAt !== undefined ? c.firstFillAt - c.acceptedAt : null, ...extra });
  }

  // Capped entries at the time limit with a fill arrived (log only; nothing is sent): partly filled (answer 3, it keeps working) or filled.
  private cappedFilled(clientOrderId: string): void {
    const c = this.capped.get(clientOrderId);
    if (!c) return;
    const f = this.d.fillState?.(clientOrderId) ?? null;
    if (f && !f.final && f.filledQty < c.e.qty - 1e-9) {
      this.cappedCounts.partialAtLimit++;
      this.d.log?.("capped_partial_at_limit", { symbol: c.e.symbol, clientOrderId, filledQty: f.filledQty, qty: c.e.qty, limitPrice: c.e.capped.limitPrice, signalPrice: c.e.capped.signalPrice });
      this.logCapped(c, "partial_at_limit", { filledQty: f.filledQty });
      return;
    }
    const ms = c.firstFillAt !== undefined ? c.firstFillAt - c.acceptedAt : null;
    const atOnce = ms !== null && ms <= CAPPED_AT_ONCE_MS;
    if (atOnce) this.cappedCounts.filledAtOnce++;
    else this.cappedCounts.filledWithinLimit++;
    this.logCapped(c, atOnce ? "filled_at_once" : "filled_within_limit", { filledQty: f?.filledQty ?? null });
  }

  // Resolves when every cancel started so far has finished (the tests use it).
  async settled(): Promise<void> {
    while (this.pending.size > 0) await Promise.allSettled([...this.pending]);
  }

  resetDay(): void {
    this.counts = { scheduled: 0, cancelled: 0, filledFirst: 0, failed: 0 };
    this.cancelSent.clear();
    this.capped.clear();
    this.cappedCounts = { ...NO_CAPPED };
  }

  // A5: when this entry's cancel was sent (milliseconds), or undefined if it was never sent.
  cancelSentAt(clientOrderId: string): number | undefined {
    return this.cancelSent.get(clientOrderId);
  }

  private async expire(e: { clientOrderId: string; alpacaOrderId: string; symbol: string }): Promise<void> {
    if (this.d.wasFilled(e.clientOrderId)) {
      this.counts.filledFirst++;
      this.cappedFilled(e.clientOrderId); // capped entries: the log only (a partly filled one keeps working, answer 3)
      return;
    }
    this.cancelSent.set(e.clientOrderId, this.now());
    if (this.cancelSent.size > CANCEL_SENT_KEEP) this.cancelSent.delete(this.cancelSent.keys().next().value!);
    const c = this.capped.get(e.clientOrderId);
    try {
      await this.d.cancelOrder(e.alpacaOrderId);
      this.counts.cancelled++;
      this.d.log?.("entry_expired", { symbol: e.symbol });
      if (c) {
        this.cappedCounts.expired++;
        this.logCapped(c, "expired");
      }
    } catch (err) {
      this.counts.failed++;
      this.d.log?.("entry_expiry_failed", { symbol: e.symbol, error: (err as Error).message.slice(0, 120) });
      if (c) {
        this.cappedCounts.cancelFailed++;
        this.logCapped(c, "cancel_failed", { error: (err as Error).message.slice(0, 120) });
      }
    }
  }
}
