// A worker on the simulated broker with the trailing stop's day set up: the bracket set the evening before, live order updates connected, Alpaca's
// remaining requests told to the governor, and `trail on uncapped` sent after the open (unless `trail: false`).
import { SimBroker } from "./sim-broker.ts";
import { D, rig, settle, z } from "./rig.ts";
import { setPhase, type Store, MemoryStore } from "../src/store.ts";
import { clientOrderIdFor } from "../src/gate.ts";
import { BRACKET_PHASE } from "../src/bracket.ts";
import { EXIT_PAIR_PHASE } from "../src/exit-pair.ts";
import { DEFAULT_CLOSEOUT_MINUTES_BEFORE_CLOSE } from "../src/config.ts";

export type Ev = { event: string; data: any; at: number };
export interface TrailRigOptions {
  trail?: boolean;
  pair?: boolean;
  midday?: boolean;
  store?: MemoryStore;
  sim?: SimBroker;
  bracket?: boolean;
  quotes?: boolean;
  start?: string;
}

export async function trailRig(o: TrailRigOptions = {}) {
  void DEFAULT_CLOSEOUT_MINUTES_BEFORE_CLOSE;
  const restart = o.store !== undefined;
  const sim = o.sim ?? new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  sim.openShape20261118 = true;
  sim.tellOwnFills = true;
  const events: Ev[] = [];
  const r = rig<SimBroker, MemoryStore>({
    broker: sim,
    sleep: sim.sleep,
    simClock: sim,
    orderStream: true,
    ...(o.store ? { store: o.store } : {}),
    ...(o.midday === false ? { midday: false } : {}),
    log: (_l, event, data) => void events.push({ event, data: data ?? {}, at: sim.simMs }),
    ...(o.quotes === false ? {} : { latestQuotes: async (symbols: string[]) => new Map(symbols.map((s) => [s, { bid: sim.prices.get(s)!, ask: sim.prices.get(s)! + 0.01, atMs: sim.simMs }])) }),
  });
  sim.onRate = (remaining) => r.governor.observe({ path: "/v2/sim", status: 200, limit: 200, remaining, reset: null });
  sim.onSend = (path) => r.worker.budget.onSend(path); // the per-tag statistics, as main.ts wires the Alpaca client
  let live = true;
  sim.onOrderEvent = (event, ord, atMs) => {
    if (!live) return;
    void r.orderUpdate({ event, order: ord, positionQty: event === "fill" || event === "partial_fill" ? sim.heldQty(ord.symbol) : null, atMs, price: ord.filledAvgPrice, fillQty: null }).catch(() => undefined);
  };
  if (!restart) {
    await r.at("2026-11-01T22:10:00Z");
    r.ownerSays("trades 20\nposition 300\napprove", "2026-11-01T22:20:00Z");
    await r.at("2026-11-01T22:20:10Z");
    if (o.bracket !== false) await setPhase(r.store, D, BRACKET_PHASE, "stop 1.00 take 2.00");
    if (o.pair) await setPhase(r.store, D, EXIT_PAIR_PHASE, "on");
    await r.at("14:15:00");
    await r.at("14:25:00");
  }
  await r.at(o.start ?? "14:30:05");
  if (!restart && o.trail !== false) {
    r.ownerSays("trail on uncapped", "14:30:06");
    await r.at("14:30:10");
  }
  // Moves the clock `ms` on, in steps, with the worker's pass every 5 s and its timers on time.
  let passes = Math.floor(sim.simMs / 5_000);
  const go = async (ms: number, step = 250) => {
    const end = sim.simMs + ms;
    while (sim.simMs < end) {
      const next = Math.min(end, sim.simMs + step);
      r.setNow(new Date(next).toISOString());
      await settle();
      // (The simulator's clock also moves inside a sale's own pauses, so a pass is never skipped because of one.)
      if (Math.floor(sim.simMs / 5_000) > passes) {
        passes = Math.floor(sim.simMs / 5_000);
        await r.worker.tick();
        await settle();
      }
    }
  };
  let n = 0;
  // A held entry as the gate and Alpaca leave it: bought at `price` in uncapped mode (its take-profit 20 percent away) unless `take` says else.
  const hold = async (symbol: string, qty: number, price: number, opt: { take?: number; stop?: number; filledAt?: number } = {}) => {
    const id = clientOrderIdFor(D, symbol, ++n);
    const stop = opt.stop ?? Math.round(price * 0.99 * 100) / 100;
    const take = opt.take ?? Math.round(price * 1.2 * 100) / 100;
    await sim.submitEntry({ symbol, qty, stopPrice: stop, takeProfitPrice: take, referencePrice: price, clientOrderId: id });
    sim.fillEntry(id, opt.filledAt ?? price);
    const legs = sim.orders.find((x) => x.clientOrderId === id)!.legs;
    for (const l of legs) if (l.type === "stop") l.status = "held";
    await r.store.insertOrder({ clientOrderId: id, tradeDate: D, symbol, qty, referencePrice: price, stopPrice: stop, takeProfitPrice: take, status: "filled", alpacaOrderId: null, filledQty: qty, filledAvgPrice: opt.filledAt ?? price, note: null, createdAt: new Date(sim.simMs).toISOString() });
    return id;
  };
  // A live trade at the simulator's clock.
  const print = async (symbol: string, price: number, moveMarket = true) => {
    if (moveMarket) sim.setPrice(symbol, price);
    await r.trade(symbol, price, new Date(sim.simMs).toISOString());
  };
  // Two prints at `price`, a tenth of a second apart (the two-trade rule), then a moment for the raise.
  const prints = async (symbol: string, price: number) => {
    await print(symbol, price);
    await go(100, 100);
    await print(symbol, price);
  };
  const entry = (id: string) => sim.orders.find((x) => x.clientOrderId === id)!;
  const stopOf = (id: string) => entry(id).legs.find((l) => l.type === "stop" && !["replaced", "rejected"].includes(l.status))!;
  const rows = (event: string) => events.filter((e) => e.event === event).map((e) => e.data);
  const mentions = () => r.bot.posts.filter((p) => p.channel === "alerts").map((p) => p.text);
  const setLive = async (on: boolean) => {
    live = on;
    await r.orderStreamStatus(on ? "live" : "reconnecting");
  };
  return { r, sim, events, go, hold, print, prints, entry, stopOf, rows, alerts: mentions, setLive, store: r.store as MemoryStore, at: (t: string) => r.at(t), z };
}
export type TrailRig = Awaited<ReturnType<typeof trailRig>>;
export type { Store };
