// A fake Alpaca on a virtual clock for the trail trials' tests (tools/trail-trials-core.mjs). No network, no real time. It follows what was
// measured on paper (builds/build-c2-log.md, 2026-11-18 and 2026-11-23): a replace answers with a new order whose `replaces` names the old one;
// a filled bracket shows in the open list as its take-profit alone, its stop `held` and not listed; a take-profit must stay above its stop (422);
// the first partial fill of a take-profit cancels the whole stop; a fill of one exit cancels the other; a cancel takes a moment.
/* eslint-disable @typescript-eslint/no-explicit-any */
type Raw = any;
const FINAL = new Set(["filled", "canceled", "expired", "rejected", "replaced"]);
const r2 = (x: number) => Math.round(x * 100) / 100;

// Virtual time: timers run in order once every microtask is done, so two requests in flight at once keep their order.
export class VirtualClock {
  t: number;
  private timers: Array<{ at: number; n: number; go: () => void }> = [];
  private n = 0;
  private pumping = false;
  constructor(t: number) {
    this.t = t;
  }
  now = (): number => this.t;
  sleep = (ms: number): Promise<void> =>
    new Promise((res) => {
      this.timers.push({ at: this.t + Math.max(0, ms), n: this.n++, go: res });
      this.pump();
    });
  private pump(): void {
    if (this.pumping) return;
    this.pumping = true;
    setImmediate(() => {
      this.pumping = false;
      if (!this.timers.length) return;
      this.timers.sort((a, b) => a.at - b.at || a.n - b.n);
      const next = this.timers.shift()!;
      this.t = Math.max(this.t, next.at);
      next.go();
      this.pump();
    });
  }
}

export interface Fault {
  when: (r: { method: string; path: string; body: any }) => boolean;
  what: "refuse" | "429" | "500" | "timeout" | "timeout-applied";
  times?: number;
  message?: string;
  status?: number;
}

export class FakeAlpaca {
  readonly orders = new Map<string, Raw>();
  readonly log: Array<{ t: number; host: string; method: string; path: string; body: any; status: number }> = [];
  readonly fills: Raw[] = [];
  readonly oversells: string[] = [];
  readonly pos = new Map<string, number>();
  faults: Fault[] = [];
  latencyMs = 80;
  patchLatencyMs: number | null = null;
  fillMs = 300; // market orders
  limitFillMs = 500;
  stopFillMs = 700; // from the stop's submitted_at
  triggerSubmitMs = 40; // a triggered stop is stamped submitted this long after its take-profit's cancel (measured 2026-11-30: 4 ms to 7.7 s, median 11 ms)
  cancelMs = 200;
  stuckCancels = false; // a cancel stays pending_cancel for good
  listLagMs = 0; // open and all lists, and positions, show the account this long ago
  openLagMs: number | null = null; // the open list alone, when set
  posLagMs: number | null = null; // positions alone, when set
  pendingReplaceMs = 0; // a replace takes effect this long after its 200; if the old order fills first, the new one is rejected
  equity: unknown = "16000.00";
  noShorting: unknown = true;
  fillRecordsFrom = 0; // how many reads of the fill records come back empty first
  hideLegReplacedBy = false; // a pair's move: its old stop leg reads replaced with no link to the new one
  stopsIgnore = false; // made up: stops never trigger
  siblingCancelMs = 0; // how long after a take-profit's whole fill its stop is cancelled
  dropBothAt: "raise" | null = null; // made up: both exits ended at once, 1.2 s after a raise
  dropStopAt: "raise" | "part-before" | null = null; // made-up misbehaviour
  positionGone404 = { code: 40410000, message: "position does not exist" };
  remainingForced: number | null = null;
  partialQty = 0; // the next take-profit fill is of this many shares, the rest `restMs` later
  restMs = 2_500;
  partialCancelsStop = true;
  refuseOtoReplace = false;
  keepsReplaceClientId = true;
  stopSurvivesTakeProfit = false;
  sweepUnfilledBuys = false; // the worker's sweep while its stop is on: it cancels a live buy with nothing filled (src/risk.ts, sweepEntriesWhileStopped)
  // KC (the option C trial). `entryPlan(i)`, for the i-th buy (from 0): a first part of `firstQty` shares at `fillMs`, then the rest `restMs` later (null:
  // never), or `never` (nothing fills). Null or no plan: the whole buy fills at once at `fillMs`, as before.
  // `firstMs`, when set, is when the first part fills (instead of `fillMs`).
  entryPlan: ((i: number) => { firstQty?: number; firstMs?: number; restMs?: number | null; never?: boolean } | null) | null = null;
  private buysSeen = 0;
  // What a cancel of a partly filled bracket entry does to its exits (made up, one per outcome the trial tells apart): "cancel" both (outcome 2, as
  // before: the entry and its exits end together); "resize" them to the shares bought, the take-profit new and the stop held (outcome 1); the same by
  // replacing each with a new order ("resize-replace"); leave both "hold" for the full quantity (outcome 3); or "mixed" (the take-profit cancelled, the
  // stop held for the shares bought).
  partialEntryCancel: "cancel" | "resize" | "resize-replace" | "hold" | "mixed" = "cancel";
  heldCancelRefused = false; // made up: a held exit of a cancelled entry refuses a cancel (422)
  otherCancelAfterPartialMs: number | null = null; // something other than the tool (the worker's sweep racing a fill) cancels the entry this long after its first part
  clockOpen = true;
  price: (symbol: string, t: number) => number;
  quoteAgeMs = 500;
  quoteEveryMs = 0; // when set, the quote changes only this often (its time is that of the last change)
  tradeAgeMs: number | null = null; // the latest trade's age when it differs from the quote's (its price is from then)
  clock: VirtualClock;
  private n = 0;
  private due: Array<{ at: number; go: () => void }> = [];
  private history: Array<{ t: number; orders: Raw[]; pos: Array<[string, number]> }> = [];
  private lastStep: number;
  constructor(clock: VirtualClock) {
    this.clock = clock;
    this.lastStep = clock.t;
    this.price = (s, t) => r2((s === "AAA" ? 50 : s === "BBB" ? 120 : 33) + 0.06 * Math.sin(t / 1_300));
  }
  bid = (s: string, t = this.clock.t): number => r2(this.price(s, t) - 0.01);
  private id(): string {
    this.n++;
    return `00000000-0000-4000-8000-${String(this.n).padStart(12, "0")}`;
  }
  private iso(t = this.clock.t): string {
    return new Date(t).toISOString();
  }
  private later(ms: number, go: () => void): void {
    this.due.push({ at: this.clock.t + ms, go });
  }
  private snap(): void {
    if (this.listLagMs > 0 || this.openLagMs || this.posLagMs) this.history.push({ t: this.clock.t, orders: structuredClone([...this.orders.values()]), pos: [...this.pos] });
  }
  private view(lag = this.listLagMs): { orders: Raw[]; pos: Map<string, number> } {
    if (lag <= 0) return { orders: [...this.orders.values()], pos: this.pos };
    const at = this.clock.t - lag;
    const h = this.history.filter((x) => x.t <= at);
    const last = h[h.length - 1];
    return last ? { orders: last.orders, pos: new Map(last.pos) } : { orders: [], pos: new Map() };
  }
  private set(o: Raw, status: string, extra: Raw = {}): void {
    Object.assign(o, { status, updated_at: this.iso() }, extra);
    this.snap();
  }
  private mk(x: Raw): Raw {
    const o = { id: this.id(), client_order_id: `alpaca-${this.n}`, filled_qty: "0", filled_avg_price: null, limit_price: null, stop_price: null, replaces: null, replaced_by: null, created_at: this.iso(), submitted_at: this.iso(), filled_at: null, canceled_at: null, replaced_at: null, time_in_force: "day", order_class: "", parent: null, ...x };
    this.orders.set(o.id, o);
    return o;
  }
  private live = (o: Raw): boolean => !FINAL.has(o.status);
  private group(o: Raw): Raw[] {
    // Its linked exits: those of the same entry (or the pair's own two orders).
    const root = o.parent ?? (o.order_class === "oco" && o.side === "sell" ? o.id : null);
    return root === null ? [] : [...this.orders.values()].filter((x) => x.id !== o.id && x.side === "sell" && (x.parent === root || x.id === root));
  }
  private cancelSibling(o: Raw): void {
    for (const x of this.group(o)) if (this.live(x) && x.replaces === o.id && x.status === "pending_new") this.set(x, "rejected");
    else if (this.live(x)) this.set(x, "canceled", { canceled_at: this.iso(this.clock.t + 2) });
  }
  private fill(o: Raw, qty: number, px: number): void {
    if (!this.live(o)) return;
    const done = Number(o.filled_qty) + qty;
    const p = (this.pos.get(o.symbol) ?? 0) + (o.side === "buy" ? qty : -qty);
    if (p < 0) this.oversells.push(o.id);
    if (p === 0) this.pos.delete(o.symbol);
    else this.pos.set(o.symbol, p);
    this.fills.push({ order_id: o.id, symbol: o.symbol, side: o.side, qty: String(qty), transaction_time: this.iso(), type: done >= Number(o.qty) ? "fill" : "partial_fill" });
    const whole = done >= Number(o.qty);
    this.set(o, whole ? "filled" : "partially_filled", { filled_qty: String(done), filled_avg_price: String(px), filled_at: whole ? this.iso() : null });
    if (o.side === "sell" && o.type === "limit") {
      if (whole && this.siblingCancelMs > 0) this.later(this.siblingCancelMs, () => this.cancelSibling(o));
      else if (whole ? !this.stopSurvivesTakeProfit : this.partialCancelsStop) this.cancelSibling(o);
    }
    if (o.side === "buy" && whole)
      for (const l of this.orders.values()) if (l.parent === o.id && l.status === "held" && (l.type === "limit" || o.order_class === "oto")) this.set(l, "new");
    if (o.side === "buy" && !whole && done === qty && this.otherCancelAfterPartialMs !== null)
      this.later(this.otherCancelAfterPartialMs, () => {
        if (!this.live(o) || o.status === "pending_cancel") return;
        this.set(o, "pending_cancel");
        this.later(this.cancelMs, () => this.live(o) && this.endEntry(o));
      });
  }
  // A cancelled buy: a partly filled bracket entry by `partialEntryCancel`; anything else as before (the buy and its live exits cancelled).
  private endEntry(o: Raw): void {
    const filled = Number(o.filled_qty);
    if (!(filled > 0 && filled < Number(o.qty)) || this.partialEntryCancel === "cancel") return this.endBuy(o);
    this.set(o, "canceled", { canceled_at: this.iso() });
    const legs = [...this.orders.values()].filter((l) => l.parent === o.id && this.live(l));
    for (const l of legs) {
      const live = l.type === "limit" ? "new" : "held";
      if (this.partialEntryCancel === "resize") this.set(l, live, { qty: String(filled) });
      else if (this.partialEntryCancel === "resize-replace") {
        const nl = this.mk({ ...l, id: this.id(), replaces: l.id, replaced_by: null, qty: String(filled), status: live, created_at: this.iso(), submitted_at: this.iso() });
        this.set(l, "replaced", { replaced_by: nl.id, replaced_at: this.iso() });
      } else if (this.partialEntryCancel === "mixed") {
        if (l.type === "limit") this.set(l, "canceled", { canceled_at: this.iso() });
        else this.set(l, "held", { qty: String(filled) });
      }
    }
  }
  // Advances the market to now in 100 ms steps: due work, triggered stops, crossed limits.
  private step(): void {
    const end = this.clock.t;
    while (this.lastStep < end) {
      this.lastStep = Math.min(end, this.lastStep + 100);
      const real = this.clock.t;
      this.clock.t = this.lastStep;
      for (const d of this.due.filter((x) => x.at <= this.lastStep).sort((a, b) => a.at - b.at)) {
        this.due.splice(this.due.indexOf(d), 1);
        d.go();
      }
      for (const o of [...this.orders.values()]) {
        if (o.side !== "sell" || !["new", "held", "partially_filled", "pending_replace"].includes(o.status) || o.busy) continue;
        if (!this.pos.get(o.symbol)) continue;
        const bid = this.bid(o.symbol);
        if (o.type === "stop" && !this.stopsIgnore && bid <= Number(o.stop_price)) {
          // As measured: the take-profit is cancelled at the trigger; then the stop is stamped submitted and reads new; then it fills.
          o.busy = true;
          if (o.parent) this.cancelSibling(o);
          this.later(this.triggerSubmitMs, () => {
            if (!this.live(o)) return;
            if (o.status === "pending_replace") o.prev = "new";
            else this.set(o, "new");
            o.submitted_at = this.iso();
            this.later(this.stopFillMs, () => this.fill(o, Number(o.qty) - Number(o.filled_qty), bid));
          });
        } else if (o.type === "limit" && bid >= Number(o.limit_price)) {
          o.busy = true;
          this.later(this.limitFillMs, () => {
            o.busy = false;
            if (!this.live(o)) return;
            const left = Number(o.qty) - Number(o.filled_qty);
            const part = this.partialQty;
            if (part > 0 && part < left) {
              this.partialQty = 0;
              this.fill(o, part, Number(o.limit_price));
              o.busy = true;
              this.later(this.restMs, () => {
                o.busy = false;
              });
            } else this.fill(o, left, Number(o.limit_price));
          });
        }
      }
      if (this.sweepUnfilledBuys) for (const o of [...this.orders.values()]) if (o.side === "buy" && this.live(o) && Number(o.filled_qty) === 0 && this.clock.t - Date.parse(o.created_at) > 400) this.endBuy(o);
      this.clock.t = real;
    }
  }
  private endBuy(o: Raw): void {
    this.set(o, "canceled", { canceled_at: this.iso() });
    for (const l of this.orders.values()) if (l.parent === o.id && this.live(l)) this.set(l, "canceled", { canceled_at: this.iso() });
  }
  private out(o: Raw, all: Raw[]): Raw {
    const { parent: _p, busy: _b, prev: _v, ...rest } = o;
    const legs = all.filter((x) => x.parent === o.id && x.status !== "replaced" && x.status !== "pending_new" && !(x.status === "rejected" && x.replaces)).map((l) => this.out(l, all));
    return structuredClone({ ...rest, legs: legs.length ? legs : null });
  }
  private post(b: Raw): { status: number; json: any } {
    if ([...this.orders.values()].some((o) => o.client_order_id === b.client_order_id)) return { status: 422, json: { message: "client_order_id must be unique" } };
    const qty = Number(b.qty);
    if (b.side === "sell") {
      const held = this.pos.get(b.symbol) ?? 0;
      const reserved = Math.max(0, ...[...this.orders.values()].filter((o) => o.symbol === b.symbol && o.side === "sell" && this.live(o)).map((o) => Number(o.qty) - Number(o.filled_qty)));
      if (qty > held - reserved) return { status: 403, json: { message: "insufficient qty available for order" } };
      const o = this.mk({ client_order_id: b.client_order_id, symbol: b.symbol, side: "sell", qty: b.qty, type: b.type, status: "accepted", order_class: b.order_class ?? "" });
      if (b.order_class === "oco") {
        o.limit_price = b.take_profit.limit_price;
        this.set(o, "new");
        this.mk({ symbol: b.symbol, side: "sell", qty: b.qty, type: "stop", order_class: "oco", stop_price: b.stop_loss.stop_price, status: "held", parent: o.id });
      } else this.later(this.fillMs, () => this.fill(o, qty, this.bid(b.symbol)));
      this.snap();
      return { status: 200, json: this.out(o, [...this.orders.values()]) };
    }
    const o = this.mk({ client_order_id: b.client_order_id, symbol: b.symbol, side: "buy", qty: b.qty, type: "market", status: "accepted", order_class: b.order_class ?? "" });
    if (b.take_profit) this.mk({ symbol: b.symbol, side: "sell", qty: b.qty, type: "limit", order_class: b.order_class, limit_price: b.take_profit.limit_price, status: "held", parent: o.id });
    if (b.stop_loss) this.mk({ symbol: b.symbol, side: "sell", qty: b.qty, type: "stop", order_class: b.order_class, stop_price: b.stop_loss.stop_price, status: "held", parent: o.id });
    const plan = this.entryPlan?.(this.buysSeen++) ?? null;
    const first = plan?.firstQty ?? 0;
    if (plan?.never) {
      // nothing fills
    } else if (first > 0 && first < qty) {
      const at = plan?.firstMs ?? this.fillMs;
      this.later(at, () => this.fill(o, first, this.price(b.symbol, this.clock.t)));
      if (plan?.restMs !== null && plan?.restMs !== undefined) this.later(at + plan.restMs, () => this.fill(o, qty - first, this.price(b.symbol, this.clock.t)));
    } else this.later(this.fillMs, () => this.fill(o, qty, this.price(b.symbol, this.clock.t)));
    this.snap();
    return { status: 200, json: this.out(o, [...this.orders.values()]) };
  }
  private patch(id: string, b: Raw): { status: number; json: any } {
    const o = this.orders.get(id);
    if (!o) return { status: 404, json: { message: "order not found" } };
    if (!this.live(o) || o.status === "pending_cancel" || o.status === "pending_replace" || (o.busy && o.type === "stop")) return { status: 422, json: { message: `order is not open (${o.status})` } };
    if (this.refuseOtoReplace && o.order_class === "oto") return { status: 422, json: { message: "order replacement is not supported for this order" } };
    const sib = this.group(o).find((x) => this.live(x));
    const limit = o.type === "limit" ? Number(b.limit_price ?? o.limit_price) : sib ? Number(sib.limit_price) : null;
    const stop = o.type === "stop" ? Number(b.stop_price ?? o.stop_price) : sib ? Number(sib.stop_price) : null;
    if (limit !== null && stop !== null && !(limit > stop)) return { status: 422, json: { message: "take_profit.limit_price must be > stop_loss.stop_price" } };
    if (Number(b.limit_price ?? o.limit_price) === Number(o.limit_price) && Number(b.stop_price ?? o.stop_price) === Number(o.stop_price)) return { status: 422, json: { message: "order parameters are not changed" } };
    const nu = this.mk({ ...o, id: this.id(), busy: false, client_order_id: b.client_order_id && this.keepsReplaceClientId ? b.client_order_id : `alpaca-r${this.n}`, replaces: o.id, replaced_by: null, submitted_at: this.iso(), created_at: this.iso(), ...(b.limit_price ? { limit_price: b.limit_price } : {}), ...(b.stop_price ? { stop_price: b.stop_price } : {}) });
    if (o.order_class === "oco" && o.parent === null) for (const l of this.orders.values()) if (l.parent === o.id && this.live(l)) {
      const nl = this.mk({ ...l, id: this.id(), replaces: l.id, parent: nu.id });
      this.set(l, "replaced", { replaced_by: this.hideLegReplacedBy ? null : nl.id, replaced_at: this.iso() });
    }
    if (this.pendingReplaceMs > 0) {
      nu.status = "pending_new";
      o.prev = o.status;
      this.set(o, "pending_replace");
      const answer = this.out(nu, [...this.orders.values()]);
      this.later(this.pendingReplaceMs, () => {
        if (!this.live(o)) {
          if (this.live(nu)) this.set(nu, "rejected");
          return;
        }
        if (!this.live(nu)) {
          if (o.status === "pending_replace") this.set(o, o.prev); // its replacement ended first: it goes on as it was
          return;
        }
        // The stop has triggered meanwhile and is selling: the replacement is rejected, the stop goes on.
        if (o.busy && o.type === "stop") {
          this.set(nu, "rejected");
          if (o.status === "pending_replace") this.set(o, "new");
          return;
        }
        this.set(nu, o.status === "partially_filled" ? "partially_filled" : o.prev, { filled_qty: o.filled_qty, busy: false, created_at: this.iso() });
        this.set(o, "replaced", { replaced_by: nu.id, replaced_at: this.iso() });
      });
      return { status: 200, json: answer };
    }
    this.set(o, "replaced", { replaced_by: nu.id, replaced_at: this.iso() });
    if (this.dropBothAt === "raise" && o.type === "stop")
      this.later(1_200, () => {
        for (const x of [nu, ...this.group(nu)]) if (this.live(x)) this.set(x, "canceled", { canceled_at: this.iso() });
      });
    if (this.dropStopAt === "raise" && o.type === "stop") for (const x of this.group(nu)) if (this.live(x) && x.type === "limit") this.set(x, "canceled", { canceled_at: this.iso() });
    if (this.dropStopAt === "part-before" && o.type === "limit") for (const x of this.group(nu)) if (this.live(x) && x.type === "stop") this.set(x, "canceled", { canceled_at: this.iso() });
    return { status: 200, json: this.out(nu, [...this.orders.values()]) };
  }
  private del(id: string): { status: number; json: any } {
    const o = this.orders.get(id);
    if (!o) return { status: 404, json: { message: "order not found" } };
    if (!this.live(o) || o.status === "pending_cancel" || o.status === "pending_replace") return { status: 422, json: { message: `order is already in "${o.status}" state` } };
    if (this.heldCancelRefused && o.status === "held" && this.orders.get(o.parent)?.status === "canceled") return { status: 422, json: { message: "order is not cancelable" } };
    this.set(o, "pending_cancel");
    if (!this.stuckCancels)
      this.later(this.cancelMs, () => {
        if (!this.live(o)) return;
        if (o.side === "buy") return this.endEntry(o);
        this.set(o, "canceled", { canceled_at: this.iso() });
        this.cancelSibling(o);
      });
    return { status: 204, json: null };
  }
  private get(path: string): { status: number; json: any } {
    const u = new URL(path, "https://x");
    const all = [...this.orders.values()];
    if (u.pathname === "/v2/clock") return { status: 200, json: { is_open: this.clockOpen } };
    if (u.pathname === "/v2/account") return { status: 200, json: { account_number: "SECRETACCT99", id: "acct-secret-id", equity: this.equity, cash: "1" } };
    if (u.pathname === "/v2/account/configurations") return { status: 200, json: { no_shorting: this.noShorting } };
    const posLag = this.posLagMs ?? this.listLagMs;
    if (u.pathname === "/v2/positions") return { status: 200, json: [...this.view(posLag).pos].map(([symbol, q]) => ({ symbol, qty: String(q) })) };
    if (u.pathname.startsWith("/v2/positions/")) {
      const s = u.pathname.split("/").pop()!;
      const q = this.view(posLag).pos.get(s);
      if (q === undefined) return { status: 404, json: this.positionGone404 };
      const reserved = Math.max(0, ...all.filter((o) => o.symbol === s && o.side === "sell" && this.live(o)).map((o) => Number(o.qty) - Number(o.filled_qty)));
      return { status: 200, json: { symbol: s, qty: String(q), qty_available: String(q - reserved) } };
    }
    if (u.pathname === "/v2/orders:by_client_order_id") {
      const o = all.find((x) => x.client_order_id === u.searchParams.get("client_order_id"));
      return o ? { status: 200, json: this.out(o, all) } : { status: 404, json: { message: "order not found" } };
    }
    if (u.pathname === "/v2/orders") {
      const v = this.view(u.searchParams.get("status") === "open" ? (this.openLagMs ?? this.listLagMs) : this.listLagMs).orders;
      if (u.searchParams.get("status") === "open") {
        const top: Raw[] = [];
        for (const o of v) {
          if (FINAL.has(o.status)) continue;
          if (o.parent === null) top.push(this.out(o, v));
          else {
            const p = v.find((x) => x.id === o.parent);
            if (p && FINAL.has(p.status) && o.status !== "held") top.push(this.out(o, v));
          }
        }
        return { status: 200, json: top };
      }
      const after = Date.parse(u.searchParams.get("after") ?? "1970-01-01");
      return { status: 200, json: v.filter((o) => o.parent === null && Date.parse(o.submitted_at) > after).map((o) => this.out(o, v)) };
    }
    if (u.pathname.startsWith("/v2/orders/")) {
      const o = this.orders.get(u.pathname.split("/").pop()!);
      return o ? { status: 200, json: this.out(o, all) } : { status: 404, json: { message: "order not found" } };
    }
    if (u.pathname === "/v2/account/activities/FILL") return { status: 200, json: this.fillRecordsFrom-- > 0 ? [] : [...this.fills].reverse() };
    return { status: 404, json: { message: "unknown path" } };
  }
  private data(path: string): { status: number; json: any } {
    const u = new URL(path, "https://x");
    const t = this.clock.t;
    const at = new Date(this.quoteEveryMs > 0 ? t - (t % this.quoteEveryMs) - 1 : t - this.quoteAgeMs).toISOString();
    return { status: 200, json: Object.fromEntries((u.searchParams.get("symbols") ?? "").split(",").map((s, i) => [s, { latestQuote: { bp: this.bid(s), ap: r2(this.bid(s) + 0.02), t: at }, latestTrade: { p: this.price(s, t - (this.tradeAgeMs ?? this.quoteAgeMs)), t: new Date(t - (this.tradeAgeMs ?? this.quoteAgeMs)).toISOString() }, dailyBar: { n: 1000 - i } }])) };
  }
  http = async (r: { host: "trade" | "data"; method: string; path: string; body: any; timeoutMs: number }): Promise<{ status: number; json: any; remaining: number | null }> => {
    const entry = { t: this.clock.t, host: r.host, method: r.method, path: r.path, body: r.body, status: 0 };
    this.log.push(entry);
    const half = (r.method === "PATCH" && this.patchLatencyMs !== null ? this.patchLatencyMs : this.latencyMs) / 2;
    await this.clock.sleep(half);
    this.step();
    if (r.host === "data") {
      const a = this.data(r.path);
      await this.clock.sleep(half);
      return { ...a, remaining: null };
    }
    const f = this.faults.find((x) => (x.times ?? Infinity) > 0 && x.when(r));
    if (f?.times !== undefined) f.times--;
    const apply = () => {
      const id = r.path.split("?")[0]!.split("/").pop()!;
      return r.method === "POST" ? this.post(r.body) : r.method === "PATCH" ? this.patch(id, r.body) : r.method === "DELETE" ? this.del(id) : this.get(r.path);
    };
    if (f?.what === "timeout" || f?.what === "timeout-applied") {
      if (f.what === "timeout-applied") apply();
      await this.clock.sleep(r.timeoutMs);
      throw new Error("The operation was aborted due to timeout");
    }
    const a = f ? { status: f.what === "429" ? 429 : f.what === "500" ? 500 : (f.status ?? 422), json: { message: f.message ?? "refused by the test" } } : apply();
    const last60 = this.log.filter((x) => x.host === "trade" && this.clock.t - x.t <= 60_000).length;
    await this.clock.sleep(half);
    this.step();
    entry.status = a.status;
    return { ...a, remaining: this.remainingForced ?? 200 - last60 };
  };
  // The most trading requests in any 60 s.
  busiest(): number {
    const t = this.log.filter((x) => x.host === "trade").map((x) => x.t);
    let most = 0;
    for (let i = 0, j = 0; i < t.length; i++) {
      while (t[i]! - t[j]! > 60_000) j++;
      most = Math.max(most, i - j + 1);
    }
    return most;
  }
}
