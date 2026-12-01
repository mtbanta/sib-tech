// One exit pair per position, tried once, whatever the order list shows (Michael's decision 3 of 2026-11-30, word for word: "Yes, fix the second
// exit pair (one pair per position, tried once, even with a delayed order list)."). On main, a lagging list showing the bracket's take-profit
// still open after a pair partly filled and its rest ended sent the entry down the remainder path again, with a second pair. Later protection
// is the plain stop, in the same round, then the market sale.
import { test as nodeTest } from "node:test";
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
import { D, rig, settle } from "./rig.ts";

// Every test ends on its own: a wait that never ends fails its test, never the run.
const test = (name: string, fn: () => void | Promise<void>): void => void nodeTest(name, { timeout: 30_000 }, fn);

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

test("the lagging list: a pair partly filled and ended, the bracket's take-profit still shown open: the shares left are sold at market at once (no plain stop, no second pair), exactly those shares, counted in the 5-minute line", async () => {
  const w = world();
  const sold: Array<[string, number]> = [];
  w.risk.onPairRestSold = (s: string, n: number) => void sold.push([s, n]);
  const said: string[] = [];
  w.risk.say = async (ch: string, text: string) => (said.push(`${ch}: ${text}`), true);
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
  assert.equal(w.sim.stopLog.length, 0, "no plain stop");
  assert.deepEqual(w.sim.sellLog.map((x) => [x.symbol, x.qty]), [["QXO", 5]], "the shares left, once");
  assert.ok(w.sim.sellLog[0]!.at - t0 < 5_000, `in the first sync, ${w.sim.sellLog[0]!.at - t0} ms`);
  assert.equal(w.sim.heldQty("QXO"), 0);
  assert.equal(w.sim.oversellAttempts, 0);
  assert.deepEqual(sold, [["QXO", 5]], "counted in the 5-minute line");
  assert.deepEqual(said, [], "nothing in alerts");
});

test("a pair partly filled whose rest is still open, with the same lagging list: its rest is cancelled and the shares sold at market", async () => {
  const w = world();
  const dd = await pairDay(w);
  const id = await remainder(w, "QXO", 13.5, 1, dd);
  w.sim.fillPairTakeProfit("QXO", 2);
  lagTakeProfit(w, id);
  w.sim.advance(1_000);
  for (let i = 0; i < 3; i++) {
    await syncOrders(w.risk, dd, { protect: true });
    w.sim.advance(5_000);
  }
  assert.deepEqual(w.sim.sellLog.map((x) => x.qty), [5]);
  assert.equal(w.sim.pairLog.length, 1);
  assert.equal(w.sim.stopLog.length, 0);
  assert.equal(w.sim.oversellAttempts, 0);
});

test("the pair filled WHOLE while both the list and the positions lag: nothing is sold a second time", async () => {
  const w = world();
  const dd = await pairDay(w);
  const id = await remainder(w, "QXO", 13.5, 1, dd);
  w.sim.fillPairTakeProfit("QXO", 2);
  const stale = await w.sim.listPositions();
  (stale[0] as { qtyAvailable?: number }).qtyAvailable = 5; // the positions still show 5, and free
  (w.sim as { listPositions: () => Promise<unknown> }).listPositions = async () => structuredClone(stale);
  w.sim.fillPairTakeProfit("QXO", 5); // all sold
  lagTakeProfit(w, id);
  w.sim.advance(1_000);
  for (let i = 0; i < 3; i++) {
    await syncOrders(w.risk, dd, { protect: true });
    w.sim.advance(5_000);
  }
  assert.equal(w.sim.sellLog.length, 0);
  assert.equal(w.sim.pairLog.length, 1);
  assert.equal(w.sim.oversellAttempts, 0);
});

test("a pair that ended with nothing filled keeps today's handling: with the lagging list the plain stop in the same round, refused: the market sale", async () => {
  for (const refuse of [false, true]) {
    const w = world();
    const dd = await pairDay(w);
    const id = await remainder(w, "QXO", 13.5, 1, dd);
    endPairRest(w, "QXO");
    lagTakeProfit(w, id);
    w.sim.refuseStops = refuse;
    w.sim.advance(1_000);
    await syncOrders(w.risk, dd, { protect: true });
    assert.equal(w.sim.pairLog.length, 1);
    if (refuse) assert.deepEqual(w.sim.sellLog.map((x) => [x.symbol, x.qty]), [["QXO", 7]]);
    else {
      assert.deepEqual(w.sim.stopLog.map((x) => [x.qty, x.stopPrice]), [[7, 13.37]]);
      assert.equal(w.events.filter((e) => e.event === "fresh_stop").at(-1)!.data.pairTriedEarlier, true);
    }
    assert.equal(w.sim.oversellAttempts, 0);
  }
});

test("main's own partly-filled-pair path (no lag) is as before: the missing-exit sale of the rest", async () => {
  const w = world();
  const sold: number[] = [];
  w.risk.onPairRestSold = (_s: string, n: number) => void sold.push(n);
  const dd = await pairDay(w);
  await remainder(w, "QXO", 13.5, 1, dd);
  w.sim.fillPairTakeProfit("QXO", 2);
  w.sim.advance(1_000);
  await syncOrders(w.risk, dd, { protect: true });
  w.sim.advance(5_000);
  await syncOrders(w.risk, dd, { protect: true });
  assert.deepEqual(w.sim.sellLog.map((x) => x.qty), [5]);
  assert.deepEqual(sold, [5]);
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
    await syncOrders(w.risk, dd, { protect: () => false }); // the part fill is seen (nothing may be sold)
    await new Promise((r) => setImmediate(r));
    assert.deepEqual(await w.store.getControl(pairTriedKey(D)), { entries: [id], part: [id] });
    if (how === "list") await w.store.setControl(pairTriedKey(D), { entries: [] });
    else w.sim.hiddenFromListing.add(w.sim.pairLog[0]!.clientOrderId);
    const v = world(w.store, w.sim); // a new worker's memory
    const restSold: number[] = [];
    v.risk.onPairRestSold = (_s: string, n: number) => void restSold.push(n);
    lagTakeProfit(v, id);
    v.sim.advance(1_000);
    await syncOrders(v.risk, dd, { protect: true });
    assert.equal(v.sim.pairLog.length, 1, how);
    assert.deepEqual(v.sim.sellLog.map((x) => x.qty), [5], how);
    assert.deepEqual(restSold, [5], `${how}: counted in the 5-minute line`);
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
  assert.ok(w.events.filter((e) => e.event === "pair_tried_store_failed" && e.data.loaded === false).length === reads, "each failed read logged");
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
  assert.ok(w.events.some((e) => e.event === "pair_tried_store_failed" && e.data.loaded === true), "the failed write logged");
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

test("a pair found resting by the start-up check, and one adopted by a sale's own read, mark their entry (nothing else known of them)", async () => {
  for (const how of ["start-up", "sale"] as const) {
    const w = world();
    const dd = await pairDay(w);
    const id = await remainder(w, "QXO", 13.5, 1, dd);
    const v = world(w.store, w.sim);
    await v.store.setControl(pairTriedKey(D), { entries: [] });
    // The order list does not show the pair (it is found in Alpaca's open orders only).
    const list = v.sim.listOrdersPaged.bind(v.sim);
    (v.sim as any).listOrdersPaged = async (st: any, a: string, p?: number) => {
      const r = await list(st, a, p);
      if (st === "all") r.orders = r.orders.filter((o: any) => !o.clientOrderId.startsWith("cyrus-p-"));
      if (st === "open" && how === "sale" && !v.memory.alpacaChecked) r.orders = r.orders.filter((o: any) => !o.clientOrderId.startsWith("cyrus-p-"));
      return r;
    };
    v.sim.advance(11_000);
    await syncOrders(v.risk, dd, { protect: true });
    if (how === "sale") {
      assert.ok(v.events.some((e) => e.event === "fresh_stop_recovered"), "adopted by the sale's own read");
    } else assert.ok(v.events.some((e) => e.event === "startup_fresh_stop_confirmed"));
    assert.ok(v.memory.pairTriedEntries.has(id), how);
    assert.equal(v.sim.pairLog.length, 1);
  }
});

test("the plain stop refused, or unclear, after an earlier pair: its row says so", async () => {
  for (const how of ["refused", "unclear"] as const) {
    const w = world();
    const dd = await pairDay(w);
    const id = await remainder(w, "QXO", 13.5, 1, dd);
    endPairRest(w, "QXO"); // ended with nothing filled
    lagTakeProfit(w, id);
    if (how === "refused") w.sim.refuseStops = true;
    else {
      const sell = w.sim.submitSell.bind(w.sim);
      (w.sim as any).submitSell = async (s: any) => {
        if (s.stopPrice !== undefined) throw new Error("socket hang up (test)");
        return sell(s);
      };
    }
    w.sim.advance(1_000);
    await syncOrders(w.risk, dd, { protect: true });
    assert.equal(w.events.find((e) => e.event === `fresh_stop_${how}`)!.data.pairTriedEarlier, true);
  }
});

// Group 1, round 1 (finding 1): a database that does not answer never holds the sync.
test("a hanging database (not a failing one): the pair's read, or its write, never answered: every remainder is protected as fast as without it, with the plain stop until the set was read", async () => {
  for (const what of ["read", "write"] as const) {
    const w = world();
    const dd = await pairDay(w);
    const get = w.store.getControl.bind(w.store);
    const set = w.store.setControl.bind(w.store);
    const never = new Promise<never>(() => undefined);
    (w.store as any).getControl = (k: string) => (what === "read" && k === pairTriedKey(D) ? never : get(k));
    let writes = 0;
    (w.store as any).setControl = (k: string, v: unknown) => (what === "write" && k === pairTriedKey(D) ? (writes++, never) : set(k, v));
    const done = (p: Promise<unknown>) => Promise.race([p.then(() => "done"), new Promise((r) => setTimeout(() => r("held up"), 3_000))]);
    for (const [sym, n] of [["QXO", 1], ["SOFI", 2], ["RRC", 3]] as const) {
      assert.equal(await done(remainder(w, sym, 10 + n, n, dd)), "done", `${what}: the sync is not held up`);
      const placed = w.sim.stopLog.filter((x) => x.symbol === sym).length + w.sim.pairLog.filter((x) => x.symbol === sym).length;
      assert.equal(placed, 1, `${what} ${sym}: protected in that sync`);
    }
    assert.equal(w.sim.pairLog.length, what === "read" ? 0 : 3);
    // Not finished in 30 s: counted as failed and tried again, on the backoff.
    for (let i = 0; i < 20; i++) {
      w.sim.advance(5_000);
      assert.equal(await done(syncOrders(w.risk, dd, { protect: true })), "done");
    }
    assert.ok(w.events.filter((e) => e.event === "pair_tried_store_failed" && /not finished/.test(e.data.error)).length >= 1);
    assert.ok(writes <= 4);
  }
});

test("times are compared as times: Alpaca's nanosecond fills and the store's milliseconds order right", () => {
  const mem = new SyncMemory();
  const a: OrderRecord = { clientOrderId: "cyrus-20261102-AAA-1", tradeDate: D, symbol: "AAA", qty: 1, referencePrice: 1, stopPrice: 1, takeProfitPrice: 2, status: "filled", alpacaOrderId: null, filledQty: 1, filledAvgPrice: 1, note: null, createdAt: "2026-11-02T15:00:00.000Z" };
  const entry = order({ clientOrderId: a.clientOrderId, symbol: "AAA", filledAt: "2026-11-02T15:00:01Z" });
  const pair = order({ symbol: "AAA", side: "sell", type: "limit", orderClass: "oco", clientOrderId: "cyrus-p-20261102-AAA-q-s1", createdAt: "2026-11-02T15:00:01.123456789Z" });
  notePairsListed(mem, [entry, pair], [a]); // as text "...01Z" sorts after "...01.123..."
  assert.ok(mem.pairTriedEntries.has(a.clientOrderId));
});

test("marks made before the day's set was first looked at are kept; a new day's are not carried over", async () => {
  const w = world();
  const dd = await pairDay(w);
  notePairTried(w.memory, "cyrus-20261102-ZZZ-9");
  await remainder(w, "QXO", 13.5, 1, dd);
  assert.ok(w.memory.pairTriedEntries.has("cyrus-20261102-ZZZ-9"));
  const next = { ...dd, tradeDate: "2026-11-03" } as any;
  w.memory.pairPartEntries.add("cyrus-20261102-ZZZ-9");
  await syncOrders(w.risk, next, { protect: true });
  assert.equal(w.memory.pairTriedEntries.size, 0);
  assert.equal(w.memory.pairPartEntries.size, 0);
});

test("a restart with only the database knowing the pair (the list hides it), and it had ended with nothing filled: no second pair, the plain stop", async () => {
  const w = world();
  const dd = await pairDay(w);
  const id = await remainder(w, "QXO", 13.5, 1, dd);
  await new Promise((r) => setImmediate(r));
  endPairRest(w, "QXO");
  w.sim.hiddenFromListing.add(w.sim.pairLog[0]!.clientOrderId);
  const v = world(w.store, w.sim);
  lagTakeProfit(v, id);
  v.sim.advance(1_000);
  await syncOrders(v.risk, dd, { protect: true });
  assert.equal(v.sim.pairLog.length, 1);
  assert.deepEqual(v.sim.stopLog.map((x) => x.qty), [7]);
});

// The whole worker: the pair's part fill is known from its live update alone (the order list never shows the pair), and the list lags.
test("a pair's part fill told by the live update alone, with a list that hides the pair and still shows the old bracket: the rest is sold at market once (no plain stop, no second pair), its row says pairPart", async () => {
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  const rows: Array<{ event: string; data: any }> = [];
  const r = rig<SimBroker>({ broker: sim, sleep: sim.sleep, simClock: sim, orderStream: true, midday: false, log: (_l, event, data) => void rows.push({ event, data }) });
  sim.onOrderEvent = (event, o, atMs) => void r.orderUpdate({ event, order: o, positionQty: event === "fill" || event === "partial_fill" ? sim.heldQty(o.symbol) : null, atMs, price: o.filledAvgPrice, fillQty: null }).catch(() => undefined);
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("trades 20\nposition 300\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await setPhase(r.store, D, EXIT_PAIR_PHASE, "on");
  for (const t of ["14:15:00", "14:25:00", "14:30:05"]) await r.at(t);
  const go = async (ms: number) => {
    const end = sim.simMs + ms;
    for (let i = 0; i < 1_000 && sim.simMs < end; i++) {
      r.setNow(new Date(Math.min(end, sim.simMs + 500)).toISOString());
      await settle();
      if (i % 10 === 0) await r.worker.tick();
      await settle();
    }
  };
  const id = clientOrderIdFor(D, "QXO", 1);
  await sim.submitEntry({ symbol: "QXO", qty: 10, stopPrice: 13.37, takeProfitPrice: 13.58, referencePrice: 13.5, clientOrderId: id });
  sim.fillEntry(id, 13.5);
  await r.store.insertOrder({ clientOrderId: id, tradeDate: D, symbol: "QXO", qty: 10, referencePrice: 13.5, stopPrice: 13.37, takeProfitPrice: 13.58, status: "filled", alpacaOrderId: null, filledQty: 10, filledAvgPrice: 13.5, note: null, createdAt: new Date(sim.simMs).toISOString() });
  await go(11_000);
  sim.partialTakeProfit(id, 3, 13.58);
  await go(12_000);
  assert.equal(sim.pairLog.length, 1);
  const pair = sim.orders.find((o) => o.orderClass === "oco")!;
  // From now on Alpaca's list and lookup hide the pair and show the bracket's take-profit open.
  sim.hiddenFromListing.add(pair.clientOrderId);
  lagTakeProfit({ sim } as World, id);
  const memory = (r.worker as any).syncMemory;
  const f = [...memory.freshStops.values()][0] as any;
  // It is already noted broken (its stop's end was seen first, with nothing filled): the fill's own note is the only one.
  f.pairBroken = true;
  sim.fillPairTakeProfit("QXO", 2);
  pair.status = "partially_filled";
  await r.orderUpdate({ event: "partial_fill", order: structuredClone(pair), positionQty: 5, atMs: sim.simMs, price: 13.58, fillQty: 2 });
  endPairRest({ sim } as World, "QXO");
  assert.ok(memory.pairPartEntries.has(id), "known from the live update alone");
  await go(30_000);
  assert.deepEqual(sim.sellLog.map((x) => x.qty), [5]);
  assert.equal(sim.pairLog.length, 1);
  assert.equal(sim.stopLog.length, 0);
  assert.equal(sim.oversellAttempts, 0);
  assert.deepEqual(rows.filter((x) => x.event === "missing_exit_sale_checks").map((x) => [x.data.pairPart, x.data.sold]), [[true, 5]]);
});

test("a partly filled pair whose shares are all gone, with a list still showing the old bracket: not taken for unprotected, nothing asked of Alpaca for it", async () => {
  const w = world();
  const dd = await pairDay(w);
  const id = await remainder(w, "QXO", 13.5, 1, dd);
  w.sim.fillPairTakeProfit("QXO", 2);
  await syncOrders(w.risk, dd, { protect: () => false });
  assert.ok(w.memory.pairPartEntries.has(id));
  w.sim.fillPairTakeProfit("QXO", 5);
  endPairRest(w, "QXO");
  lagTakeProfit(w, id);
  w.memory.freshStops.clear(); // (the fresh stop's own record is gone too)
  const from = w.events.length;
  let lookups = 0;
  const find = w.sim.findOrderByClientId.bind(w.sim);
  (w.sim as any).findOrderByClientId = async (x: string) => (lookups++, find(x));
  // At once (the entry filled a few seconds ago, so it is not closed as gone yet), then later.
  for (let i = 0; i < 4; i++) {
    await syncOrders(w.risk, dd, { protect: true });
    w.sim.advance(i === 0 ? 1_000 : 10_000);
  }
  assert.equal(w.events.slice(from).filter((e) => e.event === "unprotected_position").length, 0);
  assert.equal(lookups, 0);
  assert.equal(w.sim.sellLog.length, 0);
});

test("an ordinary missing-exit sale's row has no pairPart", async () => {
  const w = world();
  const dd = await pairDay(w);
  const id = clientOrderIdFor(D, "QXO", 1);
  await w.sim.submitEntry({ symbol: "QXO", qty: 10, stopPrice: 13.37, takeProfitPrice: 13.58, referencePrice: 13.5, clientOrderId: id });
  w.sim.fillEntry(id, 13.5);
  await w.store.insertOrder({ clientOrderId: id, tradeDate: D, symbol: "QXO", qty: 10, referencePrice: 13.5, stopPrice: 13.37, takeProfitPrice: 13.58, status: "filled", alpacaOrderId: null, filledQty: 10, filledAvgPrice: 13.5, note: null, createdAt: new Date(w.sim.simMs - 1000).toISOString() });
  for (const l of w.sim.orders.find((o) => o.clientOrderId === id)!.legs) l.status = "canceled";
  w.sim.advance(1_000);
  await syncOrders(w.risk, dd, { protect: true });
  const row = w.events.find((e) => e.event === "missing_exit_sale_checks")!;
  assert.ok(row && row.data.sold === 10 && !("pairPart" in row.data));
});
