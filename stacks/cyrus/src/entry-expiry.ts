// THE LOAD WINDOW'S ENTRY WAIT (the speed release, Michael's decision 4 of 2026-11-05). In the load window every entry is a 1-share
// LIMIT buy at the price seen plus 1 cent (Michael's ruling 3 of 2026-11-16; before: at or below the price seen). One that Alpaca has not filled LOAD_ENTRY_WAIT_MS after it accepted it is cancelled, so its
// symbol is free for the next print instead of waiting on a price that has moved away.
//
// Safety:
//   - only an entry the gate sent as a 1-share limit buy is ever scheduled here (a 1-share order cannot partly fill, so a cancel can
//     never leave part of a position behind), or a capped entry (below), which once any fill of it has arrived is cancelled only when it
//     is partly filled at its time limit (its unfilled rest; Michael's item d of 2026-12-07), never when it is filled whole;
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
// gets the same wait (CAPPED_WAIT_MS, 5 seconds from Alpaca's acceptance) and the same single cancel (answer 2). Michael's item d of
// 2026-12-07 replaces his answer 3 (capped-partial.ts): a capped entry partly filled at its time limit has its unfilled rest cancelled by
// that same single cancel (`partialPath`), logged (`capped_partial_at_limit` and `capped_partial_cancel`), and the worker's protection loop
// then gives the bought shares a fresh stop once Alpaca shows the entry and both exits cancelled. While the stop flag is on, or the flag
// cannot be read, it keeps working as before (his 5:20 PM item 4, not replaced): `capped_partial_kept`. Without `partialPath` (a test's own
// deps) it keeps working as before. A capped entry filled whole is never cancelled. Since Michael's choice 1 of 2026-12-03 (about 5:45 PM,
// "Yes, build it"), a partial fill the live updates never delivered is caught too: just before the cancel of a capped entry, that one order
// is read from Alpaca once, with no retry (`readOrder`: a scope that allows the client no retry; counted in the shared request budget like
// every read). If the read fails it is not cancelled: it keeps working, is logged, and is left to the close-outs. Load entries are exactly as
// before (no read). "No retry" is the read's alone: the cancel itself is the client's cancelOrder, unchanged from the load entries' (one request,
// retried up to 5 times on a 429, a 5xx or a network error, waiting 0.25, 0.5, 1, 2 and 2 s, while its request scope allows; an order already
// gone, 404 or 422, counts as cancelled). So an unfilled capped entry costs up to 3 requests (the entry, the read, the cancel), more when the
// cancel is retried. A cancel that crosses a fill is the A5 case above: since Michael's item d of 2026-12-07, a crossing fill that buys only
// part of a capped entry no longer starts the fast sale; the worker's protection loop gives the bought shares a fresh stop once Alpaca shows
// the entry and both exits cancelled, when the stop flag was read off as the cancel went out (a crossing first fill of the whole entry, or
// one with the flag on, not read or not answered yet, keeps the fast sale). When Alpaca instead leaves the exits held
// under the cancelled entry, the order sync's missing-exit check counts them as no protection and sells exactly the bought shares (Michael's
// approved change of 2026-12-03, about 6:55 PM CT; risk.ts heldExitsOfCancelledEntry).
// Each capped entry's outcome is logged once (`capped_entry`: filled at once, filled within the limit, partial at the limit, expired, the
// cancel failed, or the read failed), plus a second row "crossed" when a fill arrives on the live updates after its cancel was sent, and a
// row "bought_after_cancel" when the order sync finds it cancelled with shares bought and its exits held (noteBoughtAfterCancel). A partly
// filled one also has its `capped_partial_at_limit` row (both are kept: the review briefs name both). The rows are logging only; what is
// sent for a partly filled one is the single cancel of its rest above.

import { CAPPED_AT_ONCE_MS } from "./capped.ts";
import { partlyFilled } from "./capped-partial.ts";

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
  // Capped entries only (Michael's item d of 2026-12-07): a capped entry partly filled at its time limit has its unfilled rest cancelled
  // (the same single cancel) unless `stopFlagOn` answers true or fails (his item 4: after `stop` it keeps working); `onCancelSent` is told
  // once the cancel was tried (answered or failed: the protection loop's look decides from Alpaca's own copy). Not given: it keeps working.
  partialPath?: {
    stopFlagOn: () => Promise<boolean>;
    onCancelSent: (x: { clientOrderId: string; symbol: string; filledQty: number; qty: number }) => void;
  };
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
  // Michael's item d of 2026-12-07: when the cancel of each partly filled capped entry's rest was sent (client id), at most CANCEL_SENT_KEEP.
  private readonly partialCancel = new Map<string, number>();
  // Item d (case ii): the stop flag read when each capped entry's 5 second cancel was sent, and the entries the fast sale took, each at most
  // CANCEL_SENT_KEEP.
  private readonly flagAtCancel = new Map<string, "pending" | "off" | "on" | "unread" | "late">();
  private readonly partialDropped = new Set<string>();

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

  // A capped entry at its time limit with shares filled (the rows): partly filled or filled. `f`: the filled and final state, from the live
  // updates or (seenBy "read") from Alpaca's own answer to the read. Returns the bought count when it is partly filled (Michael's item d of
  // 2026-12-07: its rest is then cancelled by the caller), else null. A partial whose state is not known keeps today's rows and is not cancelled.
  private cappedFilled(c: CappedEntry, f: { filledQty: number; final: boolean } | null, seenBy: "live update" | "read"): number | null {
    const by = seenBy === "read" ? { seenBy } : {};
    if (f && !f.final && f.filledQty < c.e.qty - 1e-9) {
      this.d.log?.("capped_partial_at_limit", { symbol: c.e.symbol, clientOrderId: c.e.clientOrderId, filledQty: f.filledQty, qty: c.e.qty, limitPrice: c.e.capped.limitPrice, signalPrice: c.e.capped.signalPrice, ...by });
      this.logCapped(c, "partial_at_limit", { filledQty: f.filledQty, ...by });
      return partlyFilled(f, c.e.qty) ? f.filledQty : null;
    }
    const ms = c.firstFillAt !== undefined ? c.firstFillAt - c.acceptedAt : null;
    const atOnce = ms !== null && ms <= CAPPED_AT_ONCE_MS;
    this.logCapped(c, atOnce ? "filled_at_once" : "filled_within_limit", { filledQty: f?.filledQty ?? null, ...by });
    return null;
  }

  // Michael's item d of 2026-12-07: the unfilled rest of a capped entry partly filled at its time limit is cancelled with the same single
  // cancel (the client's cancelOrder: one request, retried up to 5 times on a 429, a 5xx or a network error, waiting 0.25, 0.5, 1, 2 and 2 s,
  // while its request scope allows; an order already gone, 404 or 422, counts as cancelled). Not while the stop flag is on or cannot be read
  // (his item 4: it keeps working). The worker is told after the try either way (answered or not, its look reads Alpaca's own copy).
  private async cancelRest(c: CappedEntry, alpacaOrderId: string, filledQty: number, seenBy: "live update" | "read"): Promise<void> {
    const pp = this.d.partialPath;
    if (!pp) return;
    const base = { symbol: c.e.symbol, clientOrderId: c.e.clientOrderId, filledQty, qty: c.e.qty, seenBy };
    let stopOn: boolean | null;
    try {
      stopOn = await pp.stopFlagOn();
    } catch {
      stopOn = null;
    }
    if (stopOn !== false) {
      this.d.log?.("capped_partial_kept", { ...base, why: stopOn === true ? "the stop flag is on" : "the stop flag could not be read" });
      return;
    }
    const sentAtMs = this.now();
    this.partialCancel.set(c.e.clientOrderId, sentAtMs);
    if (this.partialCancel.size > CANCEL_SENT_KEEP) this.partialCancel.delete(this.partialCancel.keys().next().value!);
    // Round 2 (group 2's round 1 note, logging only): the row is written after the answer, so it carries the time the cancel was sent
    // (`sentAt`, this worker's clock) as well as `msToAnswer`.
    const sentAt = new Date(sentAtMs).toISOString();
    try {
      await this.d.cancelOrder(alpacaOrderId);
      this.d.log?.("capped_partial_cancel", { ...base, outcome: "answered", sentAt, msToAnswer: this.now() - sentAtMs });
    } catch (err) {
      this.d.log?.("capped_partial_cancel", { ...base, outcome: "failed", sentAt, msToAnswer: this.now() - sentAtMs, error: (err as Error).message.slice(0, 120) });
    }
    try {
      pp.onCancelSent({ clientOrderId: c.e.clientOrderId, symbol: c.e.symbol, filledQty, qty: c.e.qty });
    } catch {
      /* the worker's look is asked for by its own follow-ups and the regular sync too */
    }
  }

  private readFlagAtCancel(clientOrderId: string, pp: NonNullable<EntryExpiryDeps["partialPath"]>): void {
    const set = (v: "off" | "on" | "unread") => {
      if (this.flagAtCancel.get(clientOrderId) === "pending") this.flagAtCancel.set(clientOrderId, v);
    };
    this.flagAtCancel.set(clientOrderId, "pending");
    if (this.flagAtCancel.size > CANCEL_SENT_KEEP) this.flagAtCancel.delete(this.flagAtCancel.keys().next().value!);
    try {
      void Promise.resolve(pp.stopFlagOn()).then((on) => set(on === true ? "on" : on === false ? "off" : "unread"), () => set("unread"));
    } catch {
      set("unread");
    }
  }

  // Michael's item d of 2026-12-07: true for a capped entry whose 5 second cancel this worker sent and whose bought shares item d protects:
  // the cancel of a partly filled entry's rest, or the cancel of an entry with nothing filled sent while the stop flag was off. False once
  // the fast sale has taken the entry (dropCappedPartial). A read not answered when first asked here is settled as "late" (today's handling)
  // and its later answer ignored, so the path chosen for an entry never changes under a sale already started.
  cappedCancelSent(clientOrderId: string): boolean {
    if (!this.capped.has(clientOrderId) || this.partialDropped.has(clientOrderId)) return false;
    if (this.partialCancel.has(clientOrderId)) return true;
    if (!this.cancelSent.has(clientOrderId)) return false;
    if (this.flagAtCancel.get(clientOrderId) === "pending") this.flagAtCancel.set(clientOrderId, "late");
    return this.flagAtCancel.get(clientOrderId) === "off";
  }

  // The stop flag as read when this capped entry's 5 second cancel was sent: "off", "on", "unread", "late" (not answered when first needed),
  // "pending" (not answered yet, not needed yet), or null.
  stopFlagAtCancel(clientOrderId: string): string | null {
    return this.flagAtCancel.get(clientOrderId) ?? null;
  }

  // Michael's item d of 2026-12-07: the fast sale has taken this entry (a crossing fill of the whole entry, or one while the stop flag was not
  // read off): item d leaves it alone from now on, for the day.
  dropCappedPartial(clientOrderId: string): void {
    if (!this.capped.has(clientOrderId)) return;
    this.partialDropped.add(clientOrderId);
    if (this.partialDropped.size > CANCEL_SENT_KEEP) this.partialDropped.delete(this.partialDropped.values().next().value!);
  }

  // The number of shares a capped entry asked for, or null when it is not a capped entry this worker scheduled.
  cappedQty(clientOrderId: string): number | null {
    return this.capped.get(clientOrderId)?.e.qty ?? null;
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
    this.partialCancel.clear();
    this.flagAtCancel.clear();
    this.partialDropped.clear();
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
      if (c) {
        const part = this.cappedFilled(c, this.d.fillState?.(e.clientOrderId) ?? null, "live update");
        if (part !== null) await this.cancelRest(c, e.alpacaOrderId, part, "live update"); // item d of 2026-12-07
      }
      return;
    }
    // Capped entries only (Michael's choice 1 of 2026-12-03): Alpaca's own view of that one order, read once. No answer: not cancelled (it
    // keeps working; the close-outs cancel it and sell what it bought, as today). Partly filled: its rest is cancelled (item d of 2026-12-07).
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
        const part = this.cappedFilled(c, { filledQty: o.filledQty, final: o.status !== "partially_filled" && o.filledQty >= o.qty - 1e-9 }, "read");
        if (part !== null) await this.cancelRest(c, e.alpacaOrderId, part, "read"); // item d of 2026-12-07
        return;
      }
      // A fill that arrived on the live updates while the read was in flight: not cancelled as an unfilled one (choice 1: "If any shares have
      // filled"); partly filled, its rest is cancelled (item d of 2026-12-07).
      if (this.d.wasFilled(e.clientOrderId)) {
        this.counts.filledFirst++;
        const part = this.cappedFilled(c, this.d.fillState?.(e.clientOrderId) ?? null, "live update");
        if (part !== null) await this.cancelRest(c, e.alpacaOrderId, part, "live update");
        return;
      }
    }
    // Michael's item d of 2026-12-07 (case ii): the stop flag as it stands when a capped entry's 5 second cancel is sent, read alongside the
    // cancel (one read, the store's own cache or query; never waited for: the cancel goes at once). Only "off" lets a fill crossing this
    // cancel take item d's path; "on", unread or not answered yet keep today's fast sale (the `stop` path keeps today's behaviour).
    if (c && this.d.partialPath) this.readFlagAtCancel(e.clientOrderId, this.d.partialPath);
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
