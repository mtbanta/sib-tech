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
// gets the same wait (CAPPED_WAIT_MS, 5 seconds from Alpaca's acceptance) and the same single cancel (answer 2), with one difference: a
// capped entry partly filled at its time limit is NOT cancelled (answer 3: "keep working until Friday's option C test
// answers what Alpaca does"); it is logged (`capped_partial_at_limit`, logging only) and keeps working. Any fill arrived on the live updates
// means no cancel, as for load entries. Since Michael's choice 1 of 2026-12-03 (about 5:45 PM, "Yes, build it"), a partial fill the live
// updates never delivered is caught too: just before the cancel of a capped entry, that one order is read from Alpaca once, with no retry
// (`readOrder`: a scope that allows the client no retry; counted in the shared request budget like every read). If any shares have filled,
// or the read fails, it is not cancelled: it keeps working, is logged, and is left to the close-outs. Load entries are exactly as before (no
// read). "No retry" is the read's alone: the cancel itself is the client's cancelOrder, unchanged from the load entries' (one request,
// retried up to 5 times on a 429, a 5xx or a network error, waiting 0.25, 0.5, 1, 2 and 2 s, while its request scope allows; an order already
// gone, 404 or 422, counts as cancelled). So an unfilled capped entry costs up to 3 requests (the entry, the read, the cancel), more when the
// cancel is retried. A cancel that crosses a fill is the A5 case above: the worker's fast sale sells the whole filled quantity through the
// sell gate when Alpaca cancels the exits; when Alpaca instead leaves them held under the cancelled entry, the order sync's missing-exit check
// counts them as no protection and sells exactly the bought shares (Michael's approved change of 2026-12-03, about 6:55 PM CT; risk.ts
// heldExitsOfCancelledEntry).
// Each capped entry's outcome is logged once (`capped_entry`: filled at once, filled within the limit, partial at the limit, expired, the
// cancel failed, or the read failed), plus a second row "crossed" when a fill arrives on the live updates after its cancel was sent, and a
// row "bought_after_cancel" when the order sync finds it cancelled with shares bought and its exits held (noteBoughtAfterCancel). A partly
// filled one also has its `capped_partial_at_limit` row (both are kept: the review briefs name both). Logging only: no outcome changes what
// is sent.

import { CAPPED_AT_ONCE_MS } from "./capped.ts";

const CANCEL_SENT_KEEP = 20_000;
// G2-1 of the capped entries' round 1: first fills that arrived before the gate's continuation scheduled their entry (the live update can
// come before the HTTP answer). Every entry's first fill is noted (the timer cannot tell a capped one yet); only the newest are kept.
const EARLY_FILLS_KEEP = 500;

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
  // Capped entries only (Michael's choice 1 of 2026-12-03): that one order as Alpaca shows it, read once with no retry (null: Alpaca does
  // not know it). Not given: no read (the cancel is decided on the live updates alone, as for load entries).
  readOrder?: (alpacaOrderId: string) => Promise<{ filledQty: number; qty: number; status: string } | null>;
}

export interface ExpiryCounts {
  scheduled: number;
  // Cancel requests sent (Alpaca may still have filled some first; the live updates count the entries really cancelled).
  cancelled: number;
  // Not cancelled because their fill had already arrived.
  filledFirst: number;
  // Cancel requests that failed (the entry stays working; the order sync and the close-out still see it).
  failed: number;
}
const NO_COUNTS: ExpiryCounts = { scheduled: 0, cancelled: 0, filledFirst: 0, failed: 0 };

interface CappedEntry {
  e: { clientOrderId: string; symbol: string; qty: number; capped: CappedInfo };
  acceptedAt: number;
  firstFillAt?: number;
  fillBeforeAnswer?: boolean;
  boughtAfterCancelLogged?: boolean;
}

export class EntryExpiry {
  // Every scheduled entry, load and capped (the per-minute statistics store this shape, `governor_stats.entryExpiry`).
  counts: ExpiryCounts = { ...NO_COUNTS };
  // Load entries only, for the load window's summary line (summary.ts loadExtraLines), so a capped morning's cancels never show there.
  loadCounts: ExpiryCounts = { ...NO_COUNTS };
  private readonly d: EntryExpiryDeps;
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly pending = new Set<Promise<void>>();
  // A5: when the cancel of each entry (client id) was sent, for the day (at most CANCEL_SENT_KEEP entries are kept).
  private readonly cancelSent = new Map<string, number>();
  // Capped entries (log only): each scheduled capped entry by client id, with when Alpaca's acceptance was known and when its first fill
  // arrived (at most CANCEL_SENT_KEEP kept, oldest dropped first).
  private readonly capped = new Map<string, CappedEntry>();
  // G2-1: first fills seen before their entry was scheduled (client id: Alpaca's time of the fill), at most EARLY_FILLS_KEEP.
  private readonly earlyFills = new Map<string, number>();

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
    if (!e.capped) this.loadCounts.scheduled++;
    if (e.capped) {
      const c: CappedEntry = { e: { clientOrderId: e.clientOrderId, symbol: e.symbol, qty: e.qty, capped: e.capped }, acceptedAt: this.now() };
      const early = this.earlyFills.get(e.clientOrderId);
      if (early !== undefined) {
        c.firstFillAt = early;
        c.fillBeforeAnswer = true;
      }
      this.capped.set(e.clientOrderId, c);
      if (this.capped.size > CANCEL_SENT_KEEP) this.capped.delete(this.capped.keys().next().value!);
    }
    this.earlyFills.delete(e.clientOrderId);
    this.setTimer(() => {
      const p = this.expire(e).finally(() => this.pending.delete(p));
      this.pending.add(p);
    }, waitMs);
  }

  // Capped entries (log only): the first fill of an entry arrived on the live order updates (the worker tells every first entry fill), at
  // `atMs` (Alpaca's time of the fill when the update gives it). One that arrives before its entry was scheduled is kept for it (G2-1). A
  // fill of a capped entry whose cancel was already sent is the crossing case: logged as "crossed" (the worker starts the fast sale itself).
  noteEntryFill(clientOrderId: string, filledQty: number, atMs?: number | null): void {
    const at = typeof atMs === "number" && Number.isFinite(atMs) ? atMs : this.now();
    const c = this.capped.get(clientOrderId);
    if (!c) {
      if (!this.earlyFills.has(clientOrderId)) {
        this.earlyFills.set(clientOrderId, at);
        if (this.earlyFills.size > EARLY_FILLS_KEEP) this.earlyFills.delete(this.earlyFills.keys().next().value!);
      }
      return;
    }
    if (c.firstFillAt === undefined) c.firstFillAt = at;
    const sentAt = this.cancelSent.get(clientOrderId);
    if (sentAt !== undefined) this.logCapped(c, "crossed", { filledQty, msFromCancel: Math.max(0, c.firstFillAt - sentAt) });
  }

  // Capped entries (log only; Michael's approved change of 2026-12-03, about 6:55 PM CT): the order sync found this entry cancelled (or
  // expired) by Alpaca after it bought `filledQty` of its shares, its exits left held; the missing-exit sale sells them. Its earlier row may
  // say "expired" (the cancel was sent when nothing had filled), so one more row says shares were bought: "bought_after_cancel", once an
  // entry, whether or not a "crossed" row came first (the live update of the fill may arrive late or never).
  noteBoughtAfterCancel(clientOrderId: string, filledQty: number, status: string): void {
    const c = this.capped.get(clientOrderId);
    if (!c || c.boughtAfterCancelLogged) return;
    c.boughtAfterCancelLogged = true;
    this.logCapped(c, "bought_after_cancel", { filledQty, status, seenBy: "order sync", cancelSent: this.cancelSent.has(clientOrderId) });
  }

  private logCapped(c: CappedEntry, outcome: string, extra: Record<string, unknown> = {}): void {
    const k = c.e.capped;
    // Group 2 of 2026-12-07 (logging only): `cushion` holds the limit price less the signal price in dollars, not the cushion setting (on a
    // signal price with a fraction of a cent the limit is rounded down, so the two differ). Kept as it was, so earlier rows read the same;
    // `limitMinusSignal` holds the same value under a plain name. The setting itself is `cushionPct`.
    const limitMinusSignal = Math.round((k.limitPrice - k.signalPrice) * 10_000) / 10_000;
    this.d.log?.("capped_entry", { symbol: c.e.symbol, clientOrderId: c.e.clientOrderId, outcome, qty: c.e.qty, signalPrice: k.signalPrice, limitPrice: k.limitPrice, cushion: limitMinusSignal, limitMinusSignal, cushionPct: k.pct, msToFill: c.firstFillAt !== undefined ? Math.max(0, c.firstFillAt - c.acceptedAt) : null, ...(c.fillBeforeAnswer ? { fillBeforeAnswer: true } : {}), ...extra });
  }

  // A capped entry at its time limit with shares filled (log only; nothing is sent): partly filled (answer 3, it keeps working) or filled.
  // `f`: the filled and final state, from the live updates or (seenBy "read") from Alpaca's own answer to the read.
  private cappedFilled(c: CappedEntry, f: { filledQty: number; final: boolean } | null, seenBy: "live update" | "read"): void {
    const by = seenBy === "read" ? { seenBy } : {};
    if (f && !f.final && f.filledQty < c.e.qty - 1e-9) {
      this.d.log?.("capped_partial_at_limit", { symbol: c.e.symbol, clientOrderId: c.e.clientOrderId, filledQty: f.filledQty, qty: c.e.qty, limitPrice: c.e.capped.limitPrice, signalPrice: c.e.capped.signalPrice, ...by });
      this.logCapped(c, "partial_at_limit", { filledQty: f.filledQty, ...by });
      return;
    }
    const ms = c.firstFillAt !== undefined ? c.firstFillAt - c.acceptedAt : null;
    const atOnce = ms !== null && ms <= CAPPED_AT_ONCE_MS;
    this.logCapped(c, atOnce ? "filled_at_once" : "filled_within_limit", { filledQty: f?.filledQty ?? null, ...by });
  }

  // Resolves when every cancel started so far has finished (the tests use it).
  async settled(): Promise<void> {
    while (this.pending.size > 0) await Promise.allSettled([...this.pending]);
  }

  resetDay(): void {
    this.counts = { ...NO_COUNTS };
    this.loadCounts = { ...NO_COUNTS };
    this.cancelSent.clear();
    this.capped.clear();
    this.earlyFills.clear();
  }

  // A5: when this entry's cancel was sent (milliseconds), or undefined if it was never sent.
  cancelSentAt(clientOrderId: string): number | undefined {
    return this.cancelSent.get(clientOrderId);
  }

  private async expire(e: { clientOrderId: string; alpacaOrderId: string; symbol: string }): Promise<void> {
    const c = this.capped.get(e.clientOrderId);
    if (this.d.wasFilled(e.clientOrderId)) {
      this.counts.filledFirst++;
      if (!c) this.loadCounts.filledFirst++;
      if (c) this.cappedFilled(c, this.d.fillState?.(e.clientOrderId) ?? null, "live update"); // the log only (answer 3)
      return;
    }
    // Capped entries only (Michael's choice 1 of 2026-12-03): Alpaca's own view of that one order, read once. Shares filled, or no answer:
    // not cancelled (it keeps working; the close-outs cancel it and sell what it bought, as today).
    if (c && this.d.readOrder) {
      let o: { filledQty: number; qty: number; status: string } | null;
      try {
        o = await this.d.readOrder(e.alpacaOrderId);
      } catch (err) {
        // Not counted in `counts` (neither cancelled nor seen filled); its `capped_entry` row says so.
        this.logCapped(c, "read_failed", { error: (err as Error).message.slice(0, 120) });
        return;
      }
      if (!o) {
        this.logCapped(c, "read_failed", { error: "Alpaca does not know the order" });
        return;
      }
      if (o.filledQty > 0) {
        this.counts.filledFirst++;
        this.cappedFilled(c, { filledQty: o.filledQty, final: o.status !== "partially_filled" && o.filledQty >= o.qty - 1e-9 }, "read");
        return;
      }
      // A fill that arrived on the live updates while the read was in flight: not cancelled either (choice 1: "If any shares have filled").
      if (this.d.wasFilled(e.clientOrderId)) {
        this.counts.filledFirst++;
        this.cappedFilled(c, this.d.fillState?.(e.clientOrderId) ?? null, "live update");
        return;
      }
    }
    this.cancelSent.set(e.clientOrderId, this.now());
    if (this.cancelSent.size > CANCEL_SENT_KEEP) this.cancelSent.delete(this.cancelSent.keys().next().value!);
    try {
      await this.d.cancelOrder(e.alpacaOrderId);
      this.counts.cancelled++;
      if (!c) this.loadCounts.cancelled++;
      this.d.log?.("entry_expired", { symbol: e.symbol });
      if (c) this.logCapped(c, "expired");
    } catch (err) {
      this.counts.failed++;
      if (!c) this.loadCounts.failed++;
      this.d.log?.("entry_expiry_failed", { symbol: e.symbol, error: (err as Error).message.slice(0, 120) });
      if (c) this.logCapped(c, "cancel_failed", { error: (err as Error).message.slice(0, 120) });
    }
  }
}
