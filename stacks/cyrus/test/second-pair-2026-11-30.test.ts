// One exit pair per position, tried once, whatever the order list shows (Michael's decision 3 of 2026-11-30, word for word: "Yes, fix the second
// exit pair (one pair per position, tried once, even with a delayed order list)."). On main, a lagging list showing the bracket's take-profit
// still open after a pair partly filled and its rest ended sent the entry down the remainder path again, with a second pair. Later protection
// is the plain stop, in the same round, then the market sale.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Liquidator, SellGate } from "../src/sells.ts";
import { MoveWatch } from "../src/moved-take-profit.ts";
import { SyncMemory, notePairTried, notePairsListed, pairTriedKey, PAIR_REFUSED_KEPT, syncOrders } from "../src/risk.ts";
import { MemoryStore, setPhase, type OrderRecord } from "../src/store.ts";
import { ensureDay } from "../src/morning.ts";
import { clientOrderIdFor } from "../src/gate.ts";
import { EXIT_PAIR_PHASE } from "../src/exit-pair.ts";
import { SimBroker } from "./sim-broker.ts";
import { order } from "./helpers.ts";
import { D } from "./rig.ts";

const MID = Date.UTC(2026, 10, 2, 15, 0);

function world(store = new MemoryStore(), sim = new SimBroker(MID)) {
  const events: Array<{ event: string; data: any }> = [];
  const log = (event: string, data?: Record<string, unknown>) => void events.push({ event, data });
  const say = async () => true;
  const gate = new SellGate({ broker: sim, say, nowMs: () => sim.simMs, log });
  const watch = new MoveWatch(() => sim.simMs);
  const memory = new SyncMemory();
  const liquidator = new Liquidator({ broker: sim, gate, now: () => new Date(sim.simMs), sleep: sim.sleep, log });
  const now = () => new Date(sim.simMs);
  const risk: any = { broker: sim as any, store, now, say, liquidator, syncMemory: memory, log, onRemainderSold: () => undefined };
  return { sim, events, gate, liquidator, store, now, risk, memory, watch };
}
type World = ReturnType<typeof world>;

async function pairDay(w: World) {
  await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
  await setPhase(w.store, D, EXIT_PAIR_PHASE, "on");
  return (await w.store.getDay(D))!;
}
// 10 held; the take-profit fills 3 and Alpaca cancels the stop; one sync gives the other 7 their pair (as `remainder` in the exit pair tests).
async function remainder(w: World, symbol: string, price: number, n: number, dd: any, opts: { sync?: boolean } = {}) {
  const id = clientOrderIdFor(D, symbol, n);
  await w.sim.submitEntry({ symbol, qty: 10, stopPrice: price - 0.13, takeProfitPrice: price + 0.08, referencePrice: price, clientOrderId: id });
  w.sim.fillEntry(id, price);
  await w.store.insertOrder({ clientOrderId: id, tradeDate: D, symbol, qty: 10, referencePrice: price, stopPrice: price - 0.13, takeProfitPrice: price + 0.08, status: "filled", alpacaOrderId: null, filledQty: 10, filledAvgPrice: price, note: null, createdAt: new Date(w.sim.simMs - 1000).toISOString() });
  w.sim.advance(5_000);
  w.sim.partialTakeProfit(id, 3, price + 0.08);
  w.sim.advance(300);
  if (opts.sync !== false) await syncOrders(w.risk, dd, { protect: true });
  return id;
}
// Alpaca's list and its lookup of the entry lag: they still show the bracket's take-profit open and part filled. Shares never shown wrongly
// (the positions and the sim's own order book are the truth, so an oversell is refused and counted by the simulator).
function lagTakeProfit(w: World, id: string) {
  const bend = (o: any) => {
    if (o && o.clientOrderId === id) for (const l of o.legs) if (l.type === "limit" && l.status !== "filled") l.status = "partially_filled";
    return o;
  };
  const list = w.sim.listOrdersPaged.bind(w.sim);
  (w.sim as any).listOrdersPaged = async (st: any, a: string, p?: number) => {
    const r = await list(st, a, p);
    if (st === "all") r.orders.forEach(bend);
    return r;
  };
  const find = w.sim.findOrderByClientId.bind(w.sim);
  (w.sim as any).findOrderByClientId = async (x: string) => bend(await find(x));
}
const endPairRest = (w: World, symbol: string) => {
  const p = w.sim.orders.find((o) => o.symbol === symbol && o.orderClass === "oco")!;
  p.status = "canceled";
  p.canceledAt = p.updatedAt = new Date(w.sim.simMs).toISOString();
  for (const l of p.legs) if (l.status !== "filled") l.status = "canceled";
};

test("the lagging list: a pair partly filled and ended, the bracket's take-profit still shown open: no second pair; the plain stop in the same round; no oversell", async () => {
  const w = world();
  const dd = await pairDay(w);
  const id = await remainder(w, "QXO", 13.5, 1, dd);
  assert.equal(w.sim.pairLog.length, 1);
  w.sim.advance(2_000);
  w.sim.fillPairTakeProfit("QXO", 2); // 5 left, the pair's stop cancelled
  endPairRest(w, "QXO");
  lagTakeProfit(w, id);
  w.sim.advance(1_000);
  const t0 = w.sim.simMs;
  for (let i = 0; i < 4; i++) {
    await syncOrders(w.risk, dd, { protect: true });
    w.sim.advance(10_000);
  }
  assert.equal(w.sim.pairLog.length, 1, "one pair, ever");
  const st = w.sim.stopLog.filter((x) => x.symbol === "QXO");
  assert.deepEqual(st.map((x) => [x.qty, x.stopPrice]), [[5, 13.37]], "the plain stop for exactly the shares left");
  assert.ok(st[0]!.at - t0 < 5_000, `in the first sync, ${st[0]!.at - t0} ms`);
  assert.equal(w.sim.oversellAttempts, 0);
  const row = w.events.filter((e) => e.event === "fresh_stop").at(-1)!;
  assert.equal(row.data.pairTriedEarlier, true);
  assert.equal(row.data.pair, undefined);
});

test("the plain stop refused too: the market sale in the same round (no share waits longer than with a pair)", async () => {
  const w = world();
  const dd = await pairDay(w);
  const id = await remainder(w, "QXO", 13.5, 1, dd);
  w.sim.fillPairTakeProfit("QXO", 2);
  endPairRest(w, "QXO");
  lagTakeProfit(w, id);
  w.sim.refuseStops = true;
  w.sim.advance(1_000);
  await syncOrders(w.risk, dd, { protect: true });
  assert.deepEqual(w.sim.sellLog.map((x) => [x.symbol, x.qty]), [["QXO", 5]]);
  assert.equal(w.sim.pairLog.length, 1);
  assert.equal(w.sim.oversellAttempts, 0);
});

test("an unclear pair counts as tried (marked before the send); so does a refused one", async () => {
  for (const answer of ["unclear", "refuse"] as const) {
    const w = world();
    const dd = await pairDay(w);
    w.sim.pairAnswer = answer;
    const id = await remainder(w, "QXO", 13.5, 1, dd);
    assert.ok(w.memory.pairTriedEntries.has(id), answer);
    w.sim.pairAnswer = "ok";
    // The unclear pair never landed, and any plain stop is gone: the remainder comes down its path again.
    for (const o of w.sim.orders) if (o.clientOrderId.startsWith("cyrus-p-")) o.status = "canceled";
    w.memory.freshStops.clear();
    w.memory.timedOutStops.clear();
    lagTakeProfit(w, id);
    w.sim.advance(40_000);
    await syncOrders(w.risk, dd, { protect: true });
    assert.equal(w.sim.pairLog.length, 0, answer);
    assert.ok(w.sim.stopLog.length >= 1 || w.sim.sellLog.length >= 1, `${answer}: protected or sold`);
  }
});

test("a restart keeps it: from the database, and from the order list alone when the database had nothing", async () => {
  for (const how of ["database", "list"] as const) {
    const w = world();
    const dd = await pairDay(w);
    const id = await remainder(w, "QXO", 13.5, 1, dd);
    w.sim.fillPairTakeProfit("QXO", 2);
    endPairRest(w, "QXO");
    assert.deepEqual(await w.store.getControl(pairTriedKey(D)), { entries: [id] });
    if (how === "list") await w.store.setControl(pairTriedKey(D), { entries: [] });
    else w.sim.hiddenFromListing.add(w.sim.pairLog[0]!.clientOrderId);
    const v = world(w.store, w.sim); // a new worker's memory
    lagTakeProfit(v, id);
    v.sim.advance(1_000);
    await syncOrders(v.risk, dd, { protect: true });
    assert.equal(v.sim.pairLog.length, 1, how);
    assert.ok(v.sim.stopLog.some((x) => x.qty === 5), `${how}: the plain stop`);
    assert.equal(v.sim.oversellAttempts, 0);
  }
});

test("until the day's set has been read no pair is asked for (the plain stop at once); the read is retried on a backoff; a failed write too", async () => {
  const w = world();
  const dd = await pairDay(w);
  const get = w.store.getControl.bind(w.store);
  let reads = 0;
  (w.store as any).getControl = async (k: string) => {
    if (k === pairTriedKey(D)) {
      reads++;
      throw new Error("database down (test)");
    }
    return get(k);
  };
  await remainder(w, "QXO", 13.5, 1, dd);
  assert.equal(w.sim.pairLog.length, 0);
  assert.deepEqual(w.sim.stopLog.map((x) => x.qty), [7], "the plain stop, in that same sync");
  for (let i = 0; i < 10; i++) {
    w.sim.advance(1_000);
    await syncOrders(w.risk, dd, { protect: true });
  }
  assert.ok(reads <= 3, `backoff: ${reads} reads in about 16 s`);
  (w.store as any).getControl = get;
  w.sim.advance(60_000);
  const set = w.store.setControl.bind(w.store);
  let writes = 0;
  (w.store as any).setControl = async (k: string, v: unknown) => {
    if (k === pairTriedKey(D) && ++writes === 1) throw new Error("database down (test)");
    return set(k, v);
  };
  await remainder(w, "SOFI", 9.5, 2, dd);
  assert.equal(w.sim.pairLog.length, 1, "pairs again once it was read");
  w.sim.advance(70_000);
  await syncOrders(w.risk, dd, { protect: true });
  assert.equal(((await w.store.getControl(pairTriedKey(D))) as any).entries.length, 1, "written again after the failure");
});

test("switch off: nothing is read or written for it, and the set is empty", async () => {
  const w = world();
  await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
  const dd = (await w.store.getDay(D))!;
  const keys: string[] = [];
  const get = w.store.getControl.bind(w.store);
  (w.store as any).getControl = async (k: string) => (keys.push(k), get(k));
  await remainder(w, "QXO", 13.5, 1, dd);
  assert.ok(!keys.some((k) => k.startsWith("pair_tried")));
  assert.equal(await get(pairTriedKey(D)), null);
  assert.equal(w.memory.pairTriedEntries.size, 0);
});

test("another position, and another day, still get their one pair; the set is bounded", async () => {
  const w = world();
  const dd = await pairDay(w);
  await remainder(w, "QXO", 13.5, 1, dd);
  await remainder(w, "SOFI", 9.5, 2, dd);
  assert.deepEqual(w.sim.pairLog.map((x) => x.symbol), ["QXO", "SOFI"]);
  for (let i = 0; i < PAIR_REFUSED_KEPT + 50; i++) notePairTried(w.memory, `cyrus-x${i}`);
  assert.equal(w.memory.pairTriedEntries.size, PAIR_REFUSED_KEPT);
  await syncOrders(w.risk, { ...dd, tradeDate: "2026-11-03" } as any, { protect: true });
  // (no entries that day, so the walk ends early; the set belongs to the first day until a sync of the next one with entries)
  const mem = new SyncMemory();
  const a: OrderRecord = { clientOrderId: "cyrus-20261102-AAA-1", tradeDate: D, symbol: "AAA", qty: 1, referencePrice: 1, stopPrice: 1, takeProfitPrice: 2, status: "filled", alpacaOrderId: null, filledQty: 1, filledAvgPrice: 1, note: null, createdAt: "2026-11-02T15:00:00.000Z" };
  const b = { ...a, clientOrderId: "cyrus-20261102-AAA-2", createdAt: "2026-11-02T16:00:00.000Z" };
  const pair = (at: string) => order({ symbol: "AAA", side: "sell", type: "limit", orderClass: "oco", clientOrderId: "cyrus-p-20261102-AAA-q-s1", createdAt: at, status: "canceled" });
  notePairsListed(mem, [pair("2026-11-02T15:30:00.000Z")], [a, b]);
  assert.deepEqual([...mem.pairTriedEntries], [a.clientOrderId], "the entry before the pair, not the newer one");
  notePairsListed(mem, [pair("2026-11-02T16:30:00.000Z")], [a, b]);
  assert.ok(mem.pairTriedEntries.has(b.clientOrderId));
  notePairsListed(mem, [{ ...pair("2026-11-02T14:00:00.000Z") }], [a]);
  assert.equal(mem.pairTriedEntries.size, 2, "a pair from before the entry marks nothing");
  notePairsListed(mem, [order({ symbol: "AAA", side: "sell", type: "stop", stopPrice: 1, clientOrderId: "cyrus-p-x", createdAt: "2026-11-02T16:30:00.000Z" })], [a]);
  assert.equal(mem.pairTriedEntries.size, 2, "a plain stop is not a pair");
});
