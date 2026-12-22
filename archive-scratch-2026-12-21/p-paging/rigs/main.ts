// Test helper for change 1 of 2026-12-21 ("each stock gets its own sale line"): the simulator behind a clock on which several sales really
// run side by side. Every request takes the time its own sale's `lagMs` says, on a simulated clock moved to the next thing due, so nothing
// waits for real time. It imports nothing change 1 adds, so the same scenario runs on the code before it. Not a test file itself.
import { AsyncLocalStorage } from "node:async_hooks";
import { Liquidator, SellGate } from "/private/tmp/claude-501/s/586247586514/scratchpad/p-paging/main-copy/stacks/cyrus/src/sells.ts";
import { RequestBudget, withReservation } from "/private/tmp/claude-501/s/586247586514/scratchpad/p-paging/main-copy/stacks/cyrus/src/request-budget.ts";
import { SimBroker } from "/private/tmp/claude-501/s/586247586514/scratchpad/p-paging/main-copy/stacks/cyrus/test/sim-broker.ts";

export const D = "2026-11-02";
const LAGGED = new Set(["getClock", "listPositions", "listOrders", "listOrdersPaged", "findOrderByClientId", "getOrderById", "submitSell", "cancelOrder", "cancelAllOrders"]);
const settle = () => new Promise<void>((r) => setImmediate(r));

export interface Req { sym: string; call: string; from: number; to: number }

export function lineWorld(o: { tokens?: number; room?: (left: number, n: number) => boolean; ownSalesMayRun?: () => boolean } = {}) {
  const sim = new SimBroker(Date.UTC(2026, 10, 2, 15, 0));
  sim.tokens = o.tokens ?? 200;
  const t0 = sim.simMs;
  const who = new AsyncLocalStorage<{ sym: string; lagMs: number }>();
  const timers: Array<{ at: number; go: () => void }> = [];
  const after = (ms: number) => new Promise<void>((go) => void timers.push({ at: sim.simMs + ms, go }));
  const reqs: Req[] = []; const afterFn = (ms: number) => after(ms); const uses: any[] = [];
  // Test-side holds: a call that waits for `release` (a sell Alpaca holds).
  const broker = new Proxy(sim, {
    get(t: any, k: string) {
      const f = t[k];
      if (typeof f !== "function") return f;
      if (!LAGGED.has(k)) return f.bind(t);
      return async (...a: unknown[]) => {
        const w = who.getStore() ?? { sym: "?", lagMs: 0 };
        const r: Req = { sym: w.sym, call: k, from: sim.simMs - t0, to: -1 };
        reqs.push(r);
        // The request reaches Alpaca halfway; its answer comes at the end.
        if (w.lagMs > 0) await after(w.lagMs / 2);
        const x = await f.apply(t, a);
        if (w.lagMs > 0) await after(w.lagMs / 2);
        r.to = sim.simMs - t0;
        return x;
      };
    },
  }) as SimBroker;
  if ((sim as any).listPage) {
    const page = (sim as any).listPage.bind(sim);
    let last = new WeakMap<object, string>();
    (sim as any).listPage = async (st: string, after?: string, until?: string) => {
      const w = who.getStore();
      if (w && w.lagMs > 0 && after && !/^(19|200|201)/.test(after)) await afterFn(w.lagMs);
      return page(st, after, until);
    };
  }
  const events: Array<{ event: string; data: any; at: number }> = [];
  const log = (event: string, data?: Record<string, unknown>) => void events.push({ event, data, at: sim.simMs - t0 });
  const said: Array<{ ch: string; text: string }> = [];
  const gate = new SellGate({ broker, say: async (ch, text) => (said.push({ ch, text }), true), nowMs: () => sim.simMs, log });
  const budget = new RequestBudget({ now: () => sim.simMs, remaining: () => sim.tokens });
  const deps: any = { broker, gate, now: () => new Date(sim.simMs), sleep: after, log, ...(o.ownSalesMayRun ? { ownSalesMayRun: o.ownSalesMayRun } : {}) };
  // The worker's own rule (worker.ts): 80 kept, and 10 for its routine reads.
  deps.lineRoom = (n: number) => (o.room ? o.room(sim.tokens, n) : budget.urgentRoom(n + 70));
  const liquidator = new Liquidator(deps);
  // Runs the clock until `done` (or `maxMs` of simulated time).
  const run = async (done: () => boolean, maxMs = 300_000): Promise<void> => {
    const end = sim.simMs + maxMs;
    for (let i = 0; i < 200_000; i++) {
      for (let k = 0; k < 4; k++) await settle();
      if (done()) return;
      timers.sort((a, b) => a.at - b.at);
      const next = timers.shift();
      if (!next || next.at > end) throw new Error(`the sales did not end: ${JSON.stringify(reqs.filter((r) => r.to < 0))}`);
      sim.advanceTo(next.at);
      next.go();
    }
    throw new Error("too many steps");
  };
  // A position of `qty` shares bought by its own bracket; `exits` "gone" (Alpaca cancelled both) or "live".
  const hold = async (sym: string, qty: number, exits: "gone" | "live" | "left") => {
    const id = `cyrus-20261102-${sym}-1`;
    const on = sim.bucketOn;
    sim.bucketOn = false;
    await sim.submitEntry({ symbol: sym, qty: exits === "left" ? qty + 1 : qty, stopPrice: 99, takeProfitPrice: 120, referencePrice: 100, clientOrderId: id });
    sim.fillEntry(id, 100);
    if (exits === "gone") sim.cancelExitsAtFill(id);
    if (exits === "left") sim.partialTakeProfit(id, 1, 120); // one share taken: the rest of its take-profit is still open, to be cancelled
    sim.bucketOn = on;
    return id;
  };
  const inLine = <T>(sym: string, lagMs: number, fn: () => Promise<T>) => who.run({ sym, lagMs }, () => { const r = budget.first("test sale"); uses.push({ sym, r }); return withReservation(r, fn, "first"); });
  // One position's own sale as risk.ts cleanupSale asks for it: "pair" (a kept remainder's exit pair), "missing" (a missing-exit sale at
  // market) or "quick" (the fast sale for lost exits).
  const own = (sym: string, qty: number, kind: "pair" | "missing" | "quick", lagMs: number, more: Record<string, unknown> = {}) =>
    inLine(sym, lagMs, () =>
      liquidator.flatten({
        reason: kind === "pair" ? "stop cancelled after a partial take-profit" : "protective stop not confirmed",
        tradeDate: D,
        only: [sym],
        maxRounds: kind === "quick" ? 1 : 3,
        cancelIds: [],
        yieldToPriority: true,
        ownEntryOnly: { maxQty: { [sym]: qty } },
        endWhenHiddenHold: kind !== "quick",
        ...(kind === "pair" ? { protectWithStop: { [sym]: 99 }, protectWithPair: { [sym]: { takeProfitPrice: 120 } } } : {}),
        ...(kind === "quick" ? { waitForAlpacaCancel: true, waitCancelMs: 2_500 } : {}),
        ownRecheck: { always: kind === "quick", entry: `cyrus-20261102-${sym}-1`, read: async () => {
          const x = await broker.findOrderByClientId(`cyrus-20261102-${sym}-1`);
          return x ? x.filledQty - x.legs.reduce((n, l) => n + l.filledQty, 0) : null;
        } },
        ...more,
      } as any),
    );
  const whole = (reason: string, lagMs: number, more: Record<string, unknown> = {}) => inLine("(all)", lagMs, () => liquidator.flatten({ reason, tradeDate: D, ...more } as any));
  return { uses, sim, broker, reqs, events, said, gate, liquidator, budget, deps, after, run, hold, own, whole, inLine, now: () => sim.simMs - t0 };
}

// THE 9:00 CASES of Friday 2026-12-18 and Monday 2026-12-21, from the stored rows (the two 10:30 reviews in the C2 log): when Alpaca cancelled
// the exits, when the sale asked for its turn, and how long it took from its turn to its end on the day, in seconds after 9:00:00 CT. `kind`:
// "pair" ends when the exit pair is accepted, "sale" when its last share is sold, "none" is a quick sale that sold nothing.
export interface Case { sym: string; kind: "pair" | "sale" | "none"; goneAt: number | null; askAt: number; tookS: number; actualS: number | null }
export const FRIDAY: Case[] = [
  { sym: "IREN", kind: "pair", goneAt: 17.304, askAt: 18.491, tookS: 7.219, actualS: 8.93 },
  { sym: "CRWV", kind: "pair", goneAt: 19.571, askAt: 22.385, tookS: 5.145, actualS: 12.23 },
  { sym: "DAL", kind: "pair", goneAt: 22.049, askAt: 22.969, tookS: 6.2, actualS: 16.8 },
  { sym: "WFC", kind: "sale", goneAt: 23.008, askAt: 23.79, tookS: 7.716, actualS: 24.03 },
];
export const MONDAY: Case[] = [
  { sym: "TPR", kind: "pair", goneAt: 18.379, askAt: 18.908, tookS: 6.928, actualS: 7.46 },
  { sym: "NU", kind: "none", goneAt: null, askAt: 20.0, tookS: 10.5, actualS: null },
  { sym: "RIVN", kind: "pair", goneAt: 20.267, askAt: 21.841, tookS: 3.887, actualS: 20.39 },
  { sym: "COP", kind: "none", goneAt: null, askAt: 22.5, tookS: 9.9, actualS: null },
  { sym: "CMG", kind: "pair", goneAt: 22.191, askAt: 23.631, tookS: 3.82, actualS: 32.27 },
  { sym: "DXCM", kind: "pair", goneAt: 23.139, askAt: 24.608, tookS: 2.433, actualS: 33.84 },
  { sym: "NFLX", kind: "none", goneAt: null, askAt: 26.8, tookS: 9.4, actualS: null },
  { sym: "BSX", kind: "pair", goneAt: 35.749, askAt: 36.794, tookS: 4.306, actualS: 35.11 },
];

const base = (cs: Case[]) => Math.min(...cs.map((c) => c.askAt));
// Runs the cases at their own ask times with each one's request time; returns when each ended (seconds after 9:00) and the world.
export async function replay(cs: Case[], lag: ReadonlyMap<string, number>, tokens = 179) {
  const w = lineWorld({ tokens });
  const b = base(cs);
  for (const c of cs) await w.hold(c.sym, 3, c.kind === "none" ? "live" : "gone");
  const end = new Map<string, number>();
  let left = cs.length;
  for (const c of cs) {
    void w.after((c.askAt - b) * 1_000).then(async () => {
      await w.own(c.sym, 3, c.kind === "pair" ? "pair" : "quick", lag.get(c.sym)!);
      if (c.kind === "sale") while (w.sim.heldQty(c.sym) > 0) await w.after(50);
      end.set(c.sym, b + w.now() / 1_000);
      left--;
    });
  }
  await w.run(() => left === 0);
  return { end, w };
}
// Each case's request time, so that alone it takes what it took on the day after its turn came (halving, 14 steps).
export async function fitLags(cs: Case[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  for (const c of cs) {
    let lo = 0, hi = 4_000;
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) / 2;
      const { end } = await replay([c], new Map([[c.sym, mid]]));
      if (end.get(c.sym)! - c.askAt > c.tookS) hi = mid;
      else lo = mid;
    }
    out.set(c.sym, Math.round((lo + hi) / 2));
  }
  return out;
}
export const timesWithout = (cs: Case[], end: ReadonlyMap<string, number>): Record<string, number> => Object.fromEntries(cs.filter((c) => c.goneAt !== null).map((c) => [c.sym, Math.round((end.get(c.sym)! - c.goneAt!) * 100) / 100]));
