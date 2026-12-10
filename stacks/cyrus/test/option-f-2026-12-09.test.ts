// Option F (Michael's decision of 2026-12-09, evening), records only: the order sync times each lookup (`sync_slow` gains each lookup
// loop's count, minimum, maximum, total and the single lookups) and marks a walk record written from a view older than STALE_VIEW_MS
// (`staleView: true`). Paper trading only. Nothing here changes what the sync decides or when it runs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Liquidator, SellGate } from "../src/sells.ts";
import { lookupTimes, RECENT_WINDOW_MS, STALE_VIEW_MS, SYNC_SLOW_LOOKUPS_LISTED, SyncMemory, syncOrders, viewAge } from "../src/risk.ts";
import { MemoryStore } from "../src/store.ts";
import { ensureDay } from "../src/morning.ts";
import { clientOrderIdFor } from "../src/gate.ts";
import { SimBroker } from "./sim-broker.ts";
import { D } from "./rig.ts";

const MID = Date.UTC(2026, 10, 2, 15, 0); // in the session

function world(opts: { log?: boolean } = {}) {
  const sim = new SimBroker(MID);
  const events: Array<{ event: string; data: any }> = [];
  const log = opts.log === false ? undefined : (event: string, data?: Record<string, unknown>) => void events.push({ event, data });
  const say = async () => true;
  const gate = new SellGate({ broker: sim, say, nowMs: () => sim.simMs, ...(log ? { log } : {}) });
  const liquidator = new Liquidator({ broker: sim, gate, now: () => new Date(sim.simMs), sleep: sim.sleep, ...(log ? { log } : {}) });
  const store = new MemoryStore();
  const now = () => new Date(sim.simMs);
  const risk = { broker: sim, store, now, say, liquidator, syncMemory: new SyncMemory(), ...(log ? { log } : {}) };
  return { sim, events, store, now, risk };
}

async function hold(w: ReturnType<typeof world>, symbol: string, qty: number, price: number, n = 1, ageMs = 1000) {
  const id = clientOrderIdFor(D, symbol, n);
  await w.sim.submitEntry({ symbol, qty, stopPrice: price - 0.06, takeProfitPrice: price + 0.01, referencePrice: price, clientOrderId: id });
  w.sim.fillEntry(id, price);
  await w.store.insertOrder({ clientOrderId: id, tradeDate: D, symbol, qty, referencePrice: price, stopPrice: price - 0.06, takeProfitPrice: price + 0.01, status: "filled", alpacaOrderId: null, filledQty: qty, filledAvgPrice: price, note: null, createdAt: new Date(w.sim.simMs - ageMs).toISOString() });
  return id;
}

function slowList(w: ReturnType<typeof world>, ms: number) {
  const real = w.sim.listOrdersPaged.bind(w.sim);
  w.sim.listOrdersPaged = async (...a: any[]) => {
    const r = await (real as any)(...a);
    w.sim.advance(ms); // a slow list read (group 2 round 3: listAgeMs starts when the read ends, so this time itself is not counted; the age in
    // the tests below comes from the reads made after the list, such as the first sync's start-up protection check)
    return r;
  };
}

test("viewAge: the list's age always, staleView only when older than STALE_VIEW_MS", () => {
  assert.equal(STALE_VIEW_MS, 2_000);
  assert.deepEqual(viewAge(0), { listAgeMs: 0 });
  assert.deepEqual(viewAge(2_000), { listAgeMs: 2_000 });
  assert.deepEqual(viewAge(2_001), { listAgeMs: 2_001, staleView: true });
});

test("lookupTimes: count, minimum, maximum, total, and at most SYNC_SLOW_LOOKUPS_LISTED single lookups", () => {
  assert.deepEqual(lookupTimes([]), { count: 0, minMs: null, maxMs: null, totalMs: 0, each: [], eachCut: false });
  assert.deepEqual(lookupTimes([[10, 500], [520, 200]]), { count: 2, minMs: 200, maxMs: 500, totalMs: 700, each: [[10, 500], [520, 200]], eachCut: false });
  const many = Array.from({ length: SYNC_SLOW_LOOKUPS_LISTED + 5 }, (_, i) => [i * 10, i + 1] as [number, number]);
  const r = lookupTimes(many);
  assert.equal(r.count, SYNC_SLOW_LOOKUPS_LISTED + 5);
  assert.equal(r.each.length, SYNC_SLOW_LOOKUPS_LISTED);
  assert.equal(r.eachCut, true);
  assert.equal(r.totalMs, many.reduce((a, t) => a + t[1], 0), "the total covers every lookup, not only the listed ones");
});

test("ASO's case: a remainder seen from a list older than 2 s is marked staleView; the same from a fresh list is not", async () => {
  for (const [lagMs, stale] of [[0, false], [3_000, true]] as const) {
    const w = world();
    await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
    const day = (await w.store.getDay(D))!;
    const bare = await hold(w, "ASO", 10, 50, 1);
    w.sim.advance(1_000);
    w.sim.partialTakeProfit(bare, 3, 50.01);
    w.sim.advance(10_000);
    if (lagMs) slowList(w, lagMs);
    await syncOrders(w.risk, day, { protect: true });
    const b = w.events.find((e) => e.event === "bare_remainder");
    assert.ok(b, "the remainder was seen");
    assert.equal(b!.data.staleView === true, stale, JSON.stringify(b!.data));
    assert.ok(typeof b!.data.listAgeMs === "number");
    assert.equal(b!.data.foundBy, "listing", "group 2 round 1: the record says where its copy came from");
  }
});

test("a missing exit seen from a stale list: unprotected_position carries staleView", async () => {
  const w = world();
  await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
  const day = (await w.store.getDay(D))!;
  const lost = await hold(w, "LOST", 4, 16.46);
  for (const l of w.sim.orders.find((o) => o.clientOrderId === lost)!.legs) await w.sim.cancelOrder(l.id);
  w.sim.advance(2_000);
  slowList(w, 2_500);
  await syncOrders(w.risk, day, { protect: true });
  const u = w.events.find((e) => e.event === "unprotected_position");
  assert.ok(u, "seen");
  assert.equal(u!.data.staleView, true, JSON.stringify(u!.data));
});

test("sync_slow times each older lookup (live updates connected): count, minimum, maximum, total and each start and length", async () => {
  const w = world();
  await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
  const day = (await w.store.getDay(D))!;
  await hold(w, "OLDA", 5, 20, 1);
  await hold(w, "OLDB", 5, 21, 1);
  w.sim.advance(RECENT_WINDOW_MS + 120_000); // both entries now older than the 10-minute window the list reads
  const real = w.sim.findOrderByClientId.bind(w.sim);
  const lengths = [700, 1_500];
  let i = 0;
  w.sim.findOrderByClientId = async (id: string) => {
    w.sim.advance(lengths[i++ % lengths.length]!);
    return real(id);
  };
  await syncOrders(w.risk, day, { protect: true, streamLive: true });
  const slow = w.events.find((e) => e.event === "sync_slow");
  assert.ok(slow, "2.2 s of lookups make a slow sync");
  const t = slow!.data.olderLookupTimes;
  assert.equal(t.count, 2, JSON.stringify(slow!.data));
  assert.equal(t.minMs, 700);
  assert.equal(t.maxMs, 1_500);
  assert.equal(t.totalMs, 2_200);
  assert.equal(t.each.length, 2);
  assert.equal(t.each[0][1], 700);
  assert.equal(t.each[1][0] - t.each[0][0], 700, "the second lookup started when the first ended (one at a time, as before)");
  assert.equal(slow!.data.missingLookupTimes.count, 0);
  assert.equal(slow!.data.olderLookups, 2, "the existing count is unchanged");
});

test("sync_slow times each missing-entry lookup, including one that failed", async () => {
  const w = world();
  await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
  const day = (await w.store.getDay(D))!;
  const a = await hold(w, "MISA", 5, 20, 1);
  const b = await hold(w, "MISB", 5, 21, 1);
  w.sim.hiddenFromListing.add(a);
  w.sim.hiddenFromListing.add(b);
  const real = w.sim.findOrderByClientId.bind(w.sim);
  w.sim.findOrderByClientId = async (id: string) => {
    w.sim.advance(1_200);
    if (id === b) throw new Error("timeout");
    return real(id);
  };
  await syncOrders(w.risk, day, { protect: true });
  const slow = w.events.find((e) => e.event === "sync_slow");
  assert.ok(slow, "logged");
  const t = slow!.data.missingLookupTimes;
  assert.equal(t.count, 2, JSON.stringify(slow!.data));
  assert.equal(t.totalMs, 2_400);
  assert.ok(w.events.some((e) => e.event === "order_lookup_failed" && e.data.clientOrderId === b), "the failure is still logged as before");
});

test("records only: the same slow, stale sync makes the same requests, sells and stored orders with and without a log", async () => {
  async function run(log: boolean) {
    const w = world({ log });
    await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
    const day = (await w.store.getDay(D))!;
    const bare = await hold(w, "ASO", 10, 50, 1);
    const lost = await hold(w, "LOST", 4, 16.46, 1);
    await hold(w, "OLDA", 5, 20, 1);
    w.sim.advance(RECENT_WINDOW_MS + 120_000);
    w.sim.partialTakeProfit(bare, 3, 50.01);
    const hidden = await hold(w, "HIDE", 3, 30, 1); // a recent entry missing from the list: the missing-entries loop runs too
    w.sim.hiddenFromListing.add(hidden);
    for (const l of w.sim.orders.find((o) => o.clientOrderId === lost)!.legs) await w.sim.cancelOrder(l.id);
    w.sim.advance(10_000);
    slowList(w, 3_000);
    const before = w.sim.requests;
    await syncOrders(w.risk, day, { protect: true, streamLive: true });
    const orders = await w.store.listOrders(D);
    if (log) {
      const slow = w.events.find((e) => e.event === "sync_slow");
      assert.ok(slow && slow.data.missingLookupTimes.count >= 1, "the hidden entry was looked up (the missing-entries loop ran)");
      assert.ok(slow.data.olderLookupTimes.count >= 1, "the older entry was looked up");
    }
    return { requests: w.sim.requests - before, sells: JSON.stringify(w.sim.sellLog), ms: w.sim.simMs, orders: JSON.stringify(orders.map((o) => [o.clientOrderId, o.status, o.filledQty])) };
  }
  const withLog = await run(true);
  assert.ok(JSON.parse(withLog.sells).length > 0, "the scenario really sells (the remainder and the missing exit)");
  assert.deepEqual(withLog, await run(false));
});

test("group 2 round 3: ASO's real cause, slow lookups after the list read, makes a remainder's record staleView", async () => {
  const w = world();
  await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
  const day = (await w.store.getDay(D))!;
  await hold(w, "OLDA", 5, 20, 1);
  await hold(w, "OLDB", 5, 21, 1);
  w.sim.advance(RECENT_WINDOW_MS + 120_000); // both older than the window: looked up one at a time after the list read
  await syncOrders(w.risk, day, { protect: true, streamLive: true }); // a first sync (its start-up check runs once, here)
  const bare = await hold(w, "ASO", 10, 50, 1);
  w.sim.advance(1_000);
  w.sim.partialTakeProfit(bare, 3, 50.01);
  w.sim.advance(31_000); // the older entries are due for their lookup again
  const real = w.sim.findOrderByClientId.bind(w.sim);
  w.sim.findOrderByClientId = async (id: string) => {
    w.sim.advance(1_500); // Alpaca slow after a 5-minute mark
    return real(id);
  };
  w.events.length = 0;
  await syncOrders(w.risk, day, { protect: true, streamLive: true });
  const b = w.events.find((e) => e.event === "bare_remainder" && e.data.symbol === "ASO");
  assert.ok(b, "the remainder was seen");
  assert.ok(b!.data.listAgeMs >= 3_000, JSON.stringify(b!.data));
  assert.equal(b!.data.staleView, true);
});

test("group 2 round 3: exit_pair_broken_wait carries the view's age when written from the walk", async () => {
  const src = (await import("node:fs")).readFileSync(new URL("../src/risk.ts", import.meta.url), "utf8");
  assert.ok(src.includes("const pairWait = (why: string): void => logPairWait(d, mem, s, why, viewAge(listAgeMs()));"), "the walk's pair waits pass the view");
  assert.ok(src.includes(", ...(view ?? {}) });"), "the row spreads it");
});
