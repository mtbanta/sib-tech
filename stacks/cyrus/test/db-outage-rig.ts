// The rig of the database outage tests (Michael's yes of 2026-12-23, entry 240). Paper only, simulator only: a worker with the real caching
// store over an in-memory database that can refuse, hang or answer late, and a watch on shares held with no stop and no sale working.
import { FakeBot } from "./helpers.ts";
import { rig, settle, D, z } from "./rig.ts";
import { SimBroker } from "./sim-broker.ts";
import { MemoryStore } from "../src/store.ts";
import { CachingStore } from "../src/caching-store.ts";

// refuse: every call fails at once. hang: it fails after `hangMs` (pg-store's own limits). late: it is done, and answers, after `hangMs`.
export type Mode = "refuse" | "hang" | "late";
const OPEN = new Set(["new", "accepted", "partially_filled", "pending_cancel", "pending_replace"]);
export interface Options { mode?: Mode; hangMs?: number; closeoutMinutes?: number; close?: string }

export async function world(o: Options = {}) {
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  sim.hideFilledParents = true;
  if (o.close) sim.calendar = [{ date: D, open: "09:30", close: o.close }];
  const mem = new MemoryStore();
  const db = { down: false, failIf: null as ((method: string, args: any[]) => boolean) | null, hangIf: null as ((method: string, args: any[]) => boolean) | null, calls: [] as Array<{ at: number; method: string; args: any[] }> };
  const waits: Array<{ at: number; go: () => void }> = [];
  const inner: any = new Proxy(mem, {
    get(t: any, k: string) {
      const f = t[k];
      if (typeof f !== "function") return f;
      return async (...a: any[]) => {
        db.calls.push({ at: sim.simMs, method: k, args: a });
        if (db.hangIf?.(k, a)) await new Promise<void>((go) => void waits.push({ at: sim.simMs + (o.hangMs ?? 10_000), go })); // it fails after that
        else if (!db.down && !db.failIf?.(k, a)) return f.apply(t, a);
        else if (db.down && (o.mode ?? "refuse") !== "refuse") await new Promise<void>((go) => void waits.push({ at: sim.simMs + (o.hangMs ?? 10_000), go }));
        if (db.down && o.mode === "late") return f.apply(t, a);
        throw new Error("connect ECONNREFUSED (test)");
      };
    },
  });
  const bot = new FakeBot();
  const logs: Array<{ level: string; event: string; data: any; at: number }> = [];
  const boot = () => {
    const store = new CachingStore(inner, () => sim.simMs);
    const r = rig<SimBroker, any>({ store: store as any, broker: sim, bot, sleep: sim.sleep, simClock: sim, orderStream: true, loadAfternoon: true, closeoutMinutes: o.closeoutMinutes ?? 15, log: (level, event, data) => void logs.push({ level, event, data, at: sim.simMs }) });
    return { store, r, w: r.worker as any };
  };
  let now = boot();
  let live = true;
  sim.onOrderEvent = (event, ord, atMs) => {
    if (!live) return;
    void now.r.orderUpdate({ event, order: ord, positionQty: event === "fill" || event === "partial_fill" ? sim.heldQty(ord.symbol) : null, atMs, price: ord.filledAvgPrice, fillQty: null } as any).catch(() => undefined);
  };
  // Shares of a symbol that a working stop or a sale under way covers.
  const covered = (sym: string): number => {
    let n = 0;
    for (const x of sim.orders) {
      if (x.symbol !== sym) continue;
      if (x.side === "sell" && OPEN.has(x.status) && (x.type === "stop" || x.type === "market")) n += x.qty - x.filledQty;
      for (const l of x.legs) if (l.side === "sell" && l.type === "stop" && (OPEN.has(l.status) || (l.status === "held" && (x.status === "filled" || x.side === "sell")))) n += l.qty - l.filledQty;
    }
    return n;
  };
  const watch = new Map<string, { bareMs: number; since: number | null }>();
  const look = () => {
    for (const [s, g] of watch) {
      const bare = sim.heldQty(s) > covered(s) + 1e-9;
      if (bare && g.since === null) g.since = sim.simMs;
      if (!bare && g.since !== null) (g.bareMs += sim.simMs - g.since), (g.since = null);
    }
  };
  let lastTick = 0;
  const order: string[] = []; // which of the pause and its flat mark the database held first
  // Moves the clock to `to` in 250 ms steps, a pass every 5 s (never waited on; every step when steps are longer), and lets the hung calls end when due.
  const run = async (to: string, stepMs = 250) => {
    const end = z(to).getTime();
    while (sim.simMs < end) {
      const next = Math.min(end, sim.simMs + stepMs);
      now.r.setNow(new Date(next).toISOString());
      for (const x of [...waits]) if (sim.simMs >= x.at) (waits.splice(waits.indexOf(x), 1), x.go());
      if (sim.simMs - lastTick >= 5_000) {
        lastTick = sim.simMs;
        void now.r.worker.tick();
      }
      for (let i = 0; i < 2; i++) await settle();
      look();
      const day = await mem.getDay(D);
      if (day?.phases.midday && !order.length) order.push((await mem.getControl<{ on: boolean }>(`midday_pause:${D}`))?.on ? "pause first" : "flat mark without the pause");
    }
  };
  let seq = 0;
  const enter = async (symbol: string, x: { qty?: number; working?: boolean } = {}) => {
    const id = `cyrus-20261102-${symbol}-${++seq}`;
    const qty = x.qty ?? 10;
    await now.store.insertOrder({ clientOrderId: id, tradeDate: D, symbol, qty, referencePrice: 100, stopPrice: 99, takeProfitPrice: 102, status: "intent", alpacaOrderId: null, filledQty: null, filledAvgPrice: null, note: null } as any);
    const ord = await sim.submitEntry({ symbol, qty, stopPrice: 99, takeProfitPrice: 102, referencePrice: 100, clientOrderId: id } as any);
    await now.store.updateOrder(id, { status: "submitted", alpacaOrderId: ord.id });
    watch.set(symbol, { bareMs: 0, since: null });
    if (!x.working) await fill(id);
    return id;
  };
  const fill = async (id: string) => {
    sim.fillEntry(id, 100);
    sim.onOrderEvent?.("fill", structuredClone(sim.orders.find((q) => q.clientOrderId === id)!), sim.simMs);
    await settle();
  };
  // What the gate answers to a signal now.
  const ask = async (symbol: string): Promise<{ status: string; reason?: string }> => {
    const p = now.w.gate.enter({ symbol, price: 100, tradeTime: new Date(sim.simMs), stopPrice: 99, takeProfitPrice: 102 });
    for (let i = 0; i < 5; i++) await settle();
    return Promise.race([p, new Promise<any>((g) => setTimeout(() => g({ status: "waiting" }), 200))]);
  };
  await now.r.at("2026-11-01T22:10:00Z");
  now.r.ownerSays("position 1000\napprove", "2026-11-01T22:20:00Z");
  await now.r.at("2026-11-01T22:20:10Z");
  await now.r.at("13:30:00");
  await now.r.at("14:25:00");
  await now.r.at("14:30:05");
  const posts = (ch: string) => bot.posts.filter((p) => p.channel === ch).map((p) => p.text);
  return {
    sim, mem, db, logs, run, enter, fill, ask, order, D,
    get w() { return now.w; },
    get store() { return now.store; },
    // The clock as "HH:MM:SS" (UTC) of the last sale sent, or null while anything is held (the fills land about 3 s later in the simulator).
    soldAt: () => (sim.positionsCount() > 0 || sim.sellLog.length === 0 ? null : new Date(sim.sellLog.at(-1)!.at).toISOString().slice(11, 19)),
    bare: (sym: string) => { const g = watch.get(sym)!; return (g.bareMs + (g.since === null ? 0 : sim.simMs - g.since)) / 1000; },
    says: (text: string, t: string) => now.r.ownerSays(text, t),
    alerts: () => posts("alerts"),
    commands: () => posts("commands"),
    trading: () => posts("trading"),
    live: (on: boolean) => void (live = on),
    // The worker is replaced by a new process: nothing held in memory survives.
    restart: () => { now.w.stop(); now = boot(); },
    pause: (n: 1 | 2 = 1) => mem.getControl<any>(`${n === 1 ? "midday_pause" : "midday_pause2"}:${D}`),
    phases: async () => (await mem.getDay(D))!.phases,
    count: (event: string) => logs.filter((l) => l.event === event).length,
  };
}
