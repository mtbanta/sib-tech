// Test helpers for R1 (Michael's item b of 2026-12-07, night): the simulator with planned events (a move's partial pieces at set simulated
// times, run in time order inside any advance of the clock), replaces answered as a test says (refused, 429, unclear with or without the
// replace having happened, held until released), and a close-out world like piece a's (test/closeout-pa-2026-12-07.test.ts), with the live
// updates' wait (`waitEvent`, the worker's real path) or plain pauses. It imports nothing R1 adds, so the same scenario runs on piece a's code
// (the builder's off-path comparison). Not a test file itself.
import { Liquidator, SellGate } from "../src/sells.ts";
import { AlpacaError, type Order, type ReplaceOrder } from "../src/alpaca-trading.ts";
import { MoveWatch } from "../src/moved-take-profit.ts";
import { SimBroker } from "./sim-broker.ts";

export const D = "2026-11-02";
// `pendingAtAlpaca` (with `hold`): while the answer is held, Alpaca is still replacing the order (its status `pending_replace`, so a cancel of
// it is refused, as Alpaca's page says); on release the replace takes effect (or the answer `release` is given).
export type How = { status?: number; body?: string; unclear?: boolean; happened?: boolean; advanceMs?: number; hold?: boolean; pendingAtAlpaca?: boolean; pendingMs?: number };

export class R1Sim extends SimBroker {
  plan: Array<{ at: number; run: () => void }> = [];
  how: ((x: { id: string; n: number; change: ReplaceOrder }) => How | undefined) | null = null;
  readonly replaceCalls: Array<{ id: string; at: number; change: ReplaceOrder; timeoutMs: number | undefined }> = [];
  readonly pending: Array<{ id: string; release: (h?: How) => void }> = [];
  readonly cancelAllAt: number[] = [];
  advance(ms: number): void {
    const end = this.simMs + ms;
    for (let g = 0; g < 1_000; g++) {
      this.plan.sort((a, b) => a.at - b.at);
      const next = this.plan[0];
      if (!next || next.at > end) break;
      this.plan.shift();
      if (next.at > this.simMs) super.advance(next.at - this.simMs);
      next.run();
    }
    if (end > this.simMs) super.advance(end - this.simMs);
  }
  async replaceOrder(id: string, change: ReplaceOrder, timeoutMs?: number): Promise<Order> {
    const n = this.replaceCalls.length;
    this.replaceCalls.push({ id, at: this.simMs, change: { ...change }, timeoutMs });
    let h = this.how?.({ id, n, change });
    if (h?.pendingMs !== undefined) {
      // Alpaca replacing the order for `pendingMs` of simulated time (a cancel of it is refused meanwhile), then the replace takes effect.
      // The client answers then, or gives up at its own time limit (an unclear answer; the replace still takes effect later).
      const leg = this.orders.flatMap((o) => o.legs).find((l) => l.id === id);
      if (!leg) throw new AlpacaError("order not found", 404);
      const was = leg.status;
      leg.status = "pending_replace";
      const start = this.simMs;
      const limit = timeoutMs ?? 10_000;
      const pendingMs = h.pendingMs;
      return await new Promise<Order>((resolve, reject) => {
        let settled = false;
        const settle = (f: () => void) => {
          if (!settled) {
            settled = true;
            f();
          }
        };
        this.plan.push({
          at: start + pendingMs,
          run: () => {
            if (leg.status === "pending_replace") leg.status = was;
            super.replaceOrder(id, change, timeoutMs).then(
              (o) => settle(() => resolve(o)),
              (e: unknown) => settle(() => reject(e)),
            );
          },
        });
        this.plan.push({ at: start + limit, run: () => settle(() => reject(new Error("The operation was aborted due to timeout"))) });
      });
    }
    if (h?.hold) {
      const leg = h.pendingAtAlpaca ? this.orders.flatMap((o) => o.legs).find((l) => l.id === id) : undefined;
      const was = leg?.status;
      if (leg) leg.status = "pending_replace";
      h = await new Promise<How | undefined>((res) => this.pending.push({ id, release: res }));
      if (leg && leg.status === "pending_replace") leg.status = was!;
    } else await Promise.resolve();
    if (h?.advanceMs) this.advance(h.advanceMs);
    if (h?.status) {
      const e = new AlpacaError(`Alpaca PATCH /v2/orders/${id} answered ${h.status}: refused (test)`, h.status);
      if (h.body !== undefined) e.body = h.body;
      throw e;
    }
    if (h?.unclear) {
      if (h.happened) await super.replaceOrder(id, change, timeoutMs);
      throw new Error("The operation was aborted due to timeout");
    }
    return super.replaceOrder(id, change, timeoutMs);
  }
  async cancelAllOrders() {
    this.cancelAllAt.push(this.simMs);
    return super.cancelAllOrders();
  }
  // The open limit sell of a symbol's bracket (the moved take-profit, or R1's order).
  openLimit(symbol: string): Order | undefined {
    return this.orders.find((o) => o.symbol === symbol)?.legs.find((l) => l.type === "limit" && ["new", "accepted", "partially_filled", "held"].includes(l.status));
  }
}

const tick = () => new Promise<void>((r) => setImmediate(r));

export function r1World(o: { waitEvent?: boolean } = {}) {
  const sim = new R1Sim(Date.UTC(2026, 10, 2, 20, 45));
  sim.openShape20261118 = true;
  const said: Array<{ ch: string; text: string }> = [];
  const logs: Array<{ e: string; d: Record<string, unknown> }> = [];
  const log = (e: string, d?: Record<string, unknown>) => void logs.push({ e, d: d ?? {} });
  const say = async (ch: string, text: string) => (said.push({ ch, text }), true);
  const gate = new SellGate({ broker: sim, say, nowMs: () => sim.simMs, log });
  const watch = new MoveWatch(() => sim.simMs);
  sim.onOrderEvent = (event, ord, atMs) => watch.onUpdate({ event, order: ord, positionQty: null, atMs });
  const bids = new Map<string, number>();
  let roomOk = true;
  const roomCalls: number[] = [];
  const roomAsked: number[] = []; // the `n` of each room(n) asked, in order
  const moves = {
    quotes: async (symbols: string[]) => new Map(symbols.map((s) => [s, { bid: bids.get(s) ?? sim.prices.get(s)!, ask: (bids.get(s) ?? sim.prices.get(s)!) + 0.01, atMs: sim.simMs }])),
    stopsFor: async (legs: Array<{ legId: string; groupId: string; symbol: string }>) => {
      const out = new Map<string, number>();
      for (const l of legs) {
        const stop = sim.orders.find((x) => x.groupId === l.groupId)?.legs.find((x) => x.type === "stop" || x.status === "replaced")?.stopPrice;
        if (stop) out.set(l.legId, stop);
      }
      return out;
    },
    watch,
    room: (n: number) => (roomCalls.push(sim.simMs), roomAsked.push(n), roomOk),
    live: () => true,
  };
  // Pending work (a replace's answer) settles before the clock moves, so a request made at a moment takes effect at that moment.
  const sleep = async (ms: number) => {
    await tick();
    sim.advance(ms);
  };
  // The worker's wait: ends early at the next planned event (a piece) within `ms`.
  const waitEvent = async (_syms: ReadonlySet<string>, ms: number): Promise<boolean> => {
    await tick();
    const end = sim.simMs + ms;
    const next = sim.plan.filter((p) => p.at <= end).sort((a, b) => a.at - b.at)[0];
    if (next) {
      sim.advance(Math.max(0, next.at - sim.simMs));
      return true;
    }
    sim.advance(ms);
    return false;
  };
  const liquidator = new Liquidator({ broker: sim, gate, now: () => new Date(sim.simMs), sleep, log, moves, ...(o.waitEvent ? { waitEvent } : {}) });
  return { sim, said, logs, gate, watch, moves, liquidator, bids, roomCalls, roomAsked, setRoom: (ok: boolean) => void (roomOk = ok) };
}
export type R1World = ReturnType<typeof r1World>;

// One position under a bracket (10 shares at 20, stop 19.92, take-profit 20.05 by default), filled.
export async function holdPosition(w: R1World, symbol: string, qty = 10, price = 20, stop = 19.92, tp = 20.05): Promise<string> {
  const id = `cyrus-${D.replaceAll("-", "")}-${symbol}-1`;
  await w.sim.submitEntry({ symbol, qty, stopPrice: stop, takeProfitPrice: tp, referencePrice: price, clientOrderId: id });
  w.sim.fillEntry(id, price);
  return id;
}

// The scenario: AAA's move is priced from the bid (20.00, so 19.99) while the market sits at 19.96 (the move rests; the floor, 19.94,
// would fill), and pieces of `qty` shares fill at the given moments after the sale starts (Alpaca cancels the stop at the first piece).
export async function partialScenario(w: R1World, pieces: Array<{ atMs: number; qty: number }>, opts: { symbol?: string; price?: number; bid?: number } = {}): Promise<{ t0: number; entryId: string }> {
  const symbol = opts.symbol ?? "AAA";
  const entryId = await holdPosition(w, symbol);
  w.bids.set(symbol, opts.bid ?? 20);
  w.sim.setPrice(symbol, opts.price ?? 19.96);
  const t0 = w.sim.simMs;
  for (const p of pieces) w.sim.plan.push({ at: t0 + p.atMs, run: () => w.sim.partialTakeProfitLive(entryId, p.qty, 19.99) });
  return { t0, entryId };
}

// Drives a sale whose replaces may wait (`hold`): answers each waiting replace when `release` says so (at most 20,000 turns).
export async function driveSale<T>(p: Promise<T>, sim: R1Sim, release: (x: { id: string }, n: number) => How | undefined | "wait" = () => undefined): Promise<T> {
  let done = false;
  void p.then(
    () => (done = true),
    () => (done = true),
  );
  let n = 0;
  for (let i = 0; i < 20_000 && !done; i++) {
    await tick();
    const x = sim.pending[0];
    if (!x) continue;
    const how = release(x, n);
    if (how === "wait") continue;
    sim.pending.shift();
    n++;
    x.release(how);
  }
  return p;
}
