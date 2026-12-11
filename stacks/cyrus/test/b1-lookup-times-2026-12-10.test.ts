// B1 (Michael's decision of 2026-12-10, evening), records only: every order sync (or look) that sends a lookup stores `sync_lookups`, with
// each lookup's time and whether the Alpaca client retried it, not only a sync of 2 s or more (`sync_slow`, unchanged). Paper trading only.
// Michael's words: "No extra requests, and no change to what the sync decides or when it runs."
import { test } from "node:test";
import assert from "node:assert/strict";
import { AlpacaTrading, type ReadNote } from "../src/alpaca-trading.ts";
import { loadSettings } from "../src/config.ts";
import { Liquidator, SellGate } from "../src/sells.ts";
import { lookupTries, RECENT_WINDOW_MS, SLOW_SYNC_MS, SYNC_SLOW_LOOKUPS_LISTED, SyncMemory, syncOrders } from "../src/risk.ts";
import { MemoryStore } from "../src/store.ts";
import { ensureDay } from "../src/morning.ts";
import { clientOrderIdFor } from "../src/gate.ts";
import { STORED_INFO_EVENTS, shouldStoreEvent } from "../src/run-log.ts";
import { FAKE_ENV } from "./fakes.ts";
import { SimBroker } from "./sim-broker.ts";
import { D } from "./rig.ts";

const settings = loadSettings({ ...FAKE_ENV });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const orderJson = { id: "o1", client_order_id: "cyrus-20261030-AAPL-1", symbol: "AAPL", side: "buy", qty: "3", filled_qty: "3", filled_avg_price: "100", status: "filled", order_class: "oto", type: "market", legs: [] };

function client(replies: Array<Response | Error>) {
  let calls = 0;
  const impl = (async () => {
    calls++;
    const next = replies.shift();
    if (!next) throw new Error("unexpected extra call");
    if (next instanceof Error) throw next;
    return next;
  }) as unknown as typeof fetch;
  return { calls: () => calls, c: new AlpacaTrading(settings, { fetchImpl: impl, retryDelayMs: 0 }) };
}

test("the client's note: one try, no failure, on a plain answer", async () => {
  const { c, calls } = client([json(orderJson)]);
  const note: ReadNote = { tries: 0, failed: [] };
  const o = await c.findOrderByClientId("cyrus-20261030-AAPL-1", note);
  assert.equal(o?.clientOrderId, "cyrus-20261030-AAPL-1");
  assert.deepEqual(note, { tries: 1, failed: [] });
  assert.equal(calls(), 1);
});

test("the client's note: a 503 then an answer is 2 tries with the 503 recorded; a network error is recorded as network", async () => {
  {
    const { c, calls } = client([json({ message: "busy" }, 503), json(orderJson)]);
    const note: ReadNote = { tries: 0, failed: [] };
    assert.ok(await c.findOrderByClientId("x", note));
    assert.deepEqual(note, { tries: 2, failed: [503] });
    assert.equal(calls(), 2);
  }
  {
    const { c } = client([new TypeError("fetch failed"), json({ message: "slow down" }, 429), json(orderJson)]);
    const note: ReadNote = { tries: 0, failed: [] };
    assert.ok(await c.findOrderByClientId("x", note));
    assert.deepEqual(note, { tries: 3, failed: ["network", 429] });
  }
});

test("the client's note: a 404 is one try, not found (null), as before; three 503s still throw after 3 tries; a 400 is not retried", async () => {
  {
    const { c } = client([json({ message: "not found" }, 404)]);
    const note: ReadNote = { tries: 0, failed: [] };
    assert.equal(await c.findOrderByClientId("x", note), null);
    assert.deepEqual(note, { tries: 1, failed: [404] });
  }
  {
    const { c, calls } = client([json({}, 503), json({}, 503), json({}, 503)]);
    const note: ReadNote = { tries: 0, failed: [] };
    await assert.rejects(c.findOrderByClientId("x", note), /503/);
    assert.deepEqual(note, { tries: 3, failed: [503, 503, 503] });
    assert.equal(calls(), 3);
  }
  {
    const { c, calls } = client([json({ message: "bad" }, 400)]);
    const note: ReadNote = { tries: 0, failed: [] };
    await assert.rejects(c.findOrderByClientId("x", note), /400/);
    assert.deepEqual(note, { tries: 1, failed: [400] });
    assert.equal(calls(), 1);
  }
});

test("records only: with or without a note the client sends the same tries and gives the same answer or error", async () => {
  const scripts: Array<() => Array<Response | Error>> = [
    () => [json(orderJson)],
    () => [json({}, 503), json(orderJson)],
    () => [new TypeError("fetch failed"), new TypeError("fetch failed"), json(orderJson)],
    () => [json({}, 404)],
    () => [json({}, 500), json({}, 500), json({}, 500)],
    () => [json({}, 422)],
  ];
  for (const s of scripts) {
    const outcome = async (withNote: boolean) => {
      const { c, calls } = client(s());
      try {
        const o = await c.findOrderByClientId("x", withNote ? { tries: 0, failed: [] } : undefined);
        return { ok: JSON.stringify(o), calls: calls() };
      } catch (err) {
        return { err: (err as Error).message, calls: calls() };
      }
    };
    assert.deepEqual(await outcome(true), await outcome(false));
  }
});

test("lookupTries: retried, extra tries, unknown (a fake that ignores the note), and at most SYNC_SLOW_LOOKUPS_LISTED failed lookups listed", () => {
  assert.deepEqual(lookupTries([]), { retried: 0, extraTries: 0, unknown: 0, failedEach: [], failedCut: false });
  const r = lookupTries([{ tries: 1, failed: [] }, { tries: 2, failed: [503] }, { tries: 0, failed: [] }, { tries: 1, failed: [404] }, { tries: 3, failed: ["network", 500] }]);
  assert.deepEqual(r, { retried: 2, extraTries: 3, unknown: 1, failedEach: [[1, 2, [503]], [3, 1, [404]], [4, 3, ["network", 500]]], failedCut: false });
  const many = Array.from({ length: SYNC_SLOW_LOOKUPS_LISTED + 3 }, () => ({ tries: 2, failed: [503] as (number | "network")[] }));
  const m = lookupTries(many);
  assert.equal(m.failedEach.length, SYNC_SLOW_LOOKUPS_LISTED);
  assert.equal(m.failedCut, true);
  assert.equal(m.retried, SYNC_SLOW_LOOKUPS_LISTED + 3, "the counts cover every lookup, not only the listed ones");
});

test("sync_lookups is a stored info event; sync_slow still is", () => {
  assert.ok(STORED_INFO_EVENTS.has("sync_lookups"));
  assert.ok(shouldStoreEvent("info", "sync_lookups"));
  assert.ok(shouldStoreEvent("info", "sync_slow"));
});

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

async function hold(w: ReturnType<typeof world>, symbol: string, qty: number, price: number, n = 1) {
  const id = clientOrderIdFor(D, symbol, n);
  await w.sim.submitEntry({ symbol, qty, stopPrice: price - 0.06, takeProfitPrice: price + 0.01, referencePrice: price, clientOrderId: id });
  w.sim.fillEntry(id, price);
  await w.store.insertOrder({ clientOrderId: id, tradeDate: D, symbol, qty, referencePrice: price, stopPrice: price - 0.06, takeProfitPrice: price + 0.01, status: "filled", alpacaOrderId: null, filledQty: qty, filledAvgPrice: price, note: null, createdAt: new Date(w.sim.simMs - 1000).toISOString() });
  return id;
}

// A fake lookup that fills in the note as the real client would: the first lookup retried once after a 503.
function retryingLookups(w: ReturnType<typeof world>, ms: number) {
  const real = w.sim.findOrderByClientId.bind(w.sim);
  let i = 0;
  w.sim.findOrderByClientId = async (id: string, note?: ReadNote) => {
    w.sim.advance(ms);
    if (note) {
      note.tries = i === 0 ? 2 : 1;
      if (i === 0) note.failed.push(503);
    }
    i++;
    return real(id);
  };
}

test("a fast sync with older lookups stores sync_lookups (times and tries) and no sync_slow", async () => {
  const w = world();
  await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
  const day = (await w.store.getDay(D))!;
  await hold(w, "OLDA", 5, 20, 1);
  await hold(w, "OLDB", 5, 21, 1);
  w.sim.advance(RECENT_WINDOW_MS + 120_000); // both older than the 10-minute window the list reads
  retryingLookups(w, 80);
  const startMs = w.sim.simMs;
  await syncOrders(w.risk, day, { protect: true, streamLive: true });
  assert.ok(!w.events.some((e) => e.event === "sync_slow"), "under SLOW_SYNC_MS: no sync_slow, as before");
  const rows = w.events.filter((e) => e.event === "sync_lookups");
  assert.equal(rows.length, 1);
  const r = rows[0]!.data;
  assert.equal(r.syncStartedAt, new Date(startMs).toISOString());
  assert.equal(r.look, false);
  assert.equal(r.streamLive, true);
  assert.ok(r.msToLookupsEnd < SLOW_SYNC_MS);
  assert.equal(r.older.count, 2);
  assert.equal(r.older.minMs, 80);
  assert.equal(r.older.totalMs, 160);
  assert.equal(r.older.retried, 1);
  assert.equal(r.older.extraTries, 1);
  assert.equal(r.older.unknown, 0);
  assert.deepEqual(r.older.failedEach, [[0, 2, [503]]]);
  assert.equal(r.missing.count, 0);
  assert.equal(r.missing.retried, 0);
});

test("a sync that sends no lookup stores no sync_lookups", async () => {
  const w = world();
  await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
  const day = (await w.store.getDay(D))!;
  await hold(w, "NEW", 5, 20, 1); // recent: read from the list, no lookup
  await syncOrders(w.risk, day, { protect: true, streamLive: true });
  assert.ok(!w.events.some((e) => e.event === "sync_lookups"), JSON.stringify(w.events.map((e) => e.event)));
});

test("missing-entry lookups are recorded too, including a failed one; the sim broker's lookups (no note) count as unknown", async () => {
  const w = world();
  await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
  const day = (await w.store.getDay(D))!;
  const a = await hold(w, "MISA", 5, 20, 1);
  const b = await hold(w, "MISB", 5, 21, 1);
  w.sim.hiddenFromListing.add(a);
  w.sim.hiddenFromListing.add(b);
  const real = w.sim.findOrderByClientId.bind(w.sim);
  w.sim.findOrderByClientId = async (id: string) => {
    w.sim.advance(100);
    if (id === b) throw new Error("timeout");
    return real(id);
  };
  await syncOrders(w.risk, day, { protect: true });
  const r = w.events.find((e) => e.event === "sync_lookups")!.data;
  assert.equal(r.missing.count, 2);
  assert.equal(r.missing.totalMs, 200);
  assert.equal(r.missing.unknown, 2, "this fake does not fill in the note");
  assert.ok(w.events.some((e) => e.event === "order_lookup_failed" && e.data.clientOrderId === b), "the failure is still logged as before");
});

test("a look (only) that sends a lookup is marked look: true", async () => {
  const w = world();
  await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
  const day = (await w.store.getDay(D))!;
  const a = await hold(w, "MISA", 5, 20, 1);
  w.sim.hiddenFromListing.add(a);
  await syncOrders(w.risk, day, { protect: true, only: new Set([a]) });
  const r = w.events.find((e) => e.event === "sync_lookups")!.data;
  assert.equal(r.look, true);
  assert.equal(r.missing.count, 1);
});

test("a slow sync stores both rows; sync_slow keeps exactly its fields of v62", async () => {
  const w = world();
  await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
  const day = (await w.store.getDay(D))!;
  await hold(w, "OLDA", 5, 20, 1);
  await hold(w, "OLDB", 5, 21, 1);
  w.sim.advance(RECENT_WINDOW_MS + 120_000);
  retryingLookups(w, 1_200);
  await syncOrders(w.risk, day, { protect: true, streamLive: true });
  const slow = w.events.find((e) => e.event === "sync_slow")!.data;
  assert.deepEqual(Object.keys(slow).sort(), ["active", "cleanupMs", "cleanups", "listed", "missingLookupTimes", "olderLookupTimes", "olderLookups", "pages", "steps", "streamLive", "totalMs"].sort());
  assert.deepEqual(Object.keys(slow.olderLookupTimes).sort(), ["count", "each", "eachCut", "maxMs", "minMs", "totalMs"]);
  const r = w.events.find((e) => e.event === "sync_lookups")!.data;
  assert.deepEqual(r.older.each, slow.olderLookupTimes.each, "the same times in both rows");
});

test("records only: the same sync makes the same requests, sells and stored orders with the new record and without any log", async () => {
  async function run(log: boolean) {
    const w = world({ log });
    await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
    const day = (await w.store.getDay(D))!;
    const bare = await hold(w, "ASO", 10, 50, 1);
    const lost = await hold(w, "LOST", 4, 16.46, 1);
    await hold(w, "OLDA", 5, 20, 1);
    w.sim.advance(RECENT_WINDOW_MS + 120_000);
    w.sim.partialTakeProfit(bare, 3, 50.01);
    const hidden = await hold(w, "HIDE", 3, 30, 1);
    w.sim.hiddenFromListing.add(hidden);
    for (const l of w.sim.orders.find((o) => o.clientOrderId === lost)!.legs) await w.sim.cancelOrder(l.id);
    w.sim.advance(10_000);
    retryingLookups(w, 90);
    const before = w.sim.requests;
    await syncOrders(w.risk, day, { protect: true, streamLive: true });
    const orders = await w.store.listOrders(D);
    if (log) {
      const r = w.events.find((e) => e.event === "sync_lookups");
      assert.ok(r && r.data.older.count >= 1 && r.data.missing.count >= 1, "both lookup loops ran and were recorded");
    }
    return { requests: w.sim.requests - before, sells: JSON.stringify(w.sim.sellLog), ms: w.sim.simMs, orders: JSON.stringify(orders.map((o) => [o.clientOrderId, o.status, o.filledQty])) };
  }
  const withLog = await run(true);
  assert.ok(JSON.parse(withLog.sells).length > 0, "the scenario really sells");
  assert.deepEqual(withLog, await run(false));
});

test("group 2 round 1: missing-entry lookups record the client's tries too (retried, extra tries, failed answers, none unknown)", async () => {
  const w = world();
  await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
  const day = (await w.store.getDay(D))!;
  const a = await hold(w, "MISA", 5, 20, 1);
  const b = await hold(w, "MISB", 5, 21, 1);
  w.sim.hiddenFromListing.add(a);
  w.sim.hiddenFromListing.add(b);
  retryingLookups(w, 50); // the first lookup retried once after a 503, the second one try
  await syncOrders(w.risk, day, { protect: true });
  const r = w.events.find((e) => e.event === "sync_lookups")!.data;
  assert.equal(r.older.count, 0);
  assert.equal(r.missing.count, 2);
  assert.equal(r.missing.retried, 1);
  assert.equal(r.missing.extraTries, 1);
  assert.equal(r.missing.unknown, 0);
  assert.deepEqual(r.missing.failedEach, [[0, 2, [503]]]);
});

test("group 2 round 1: listMs is that sync's list read, streamLive false when the live updates are down, msToLookupsEnd covers the lookups", async () => {
  const w = world();
  await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
  const day = (await w.store.getDay(D))!;
  const a = await hold(w, "MISA", 5, 20, 1);
  w.sim.hiddenFromListing.add(a);
  const realList = w.sim.listOrdersPaged.bind(w.sim);
  w.sim.listOrdersPaged = async (...args: any[]) => {
    const res = await (realList as any)(...args);
    w.sim.advance(300);
    return res;
  };
  retryingLookups(w, 120);
  const start = w.sim.simMs;
  await syncOrders(w.risk, day, { protect: true });
  const r = w.events.find((e) => e.event === "sync_lookups")!.data;
  assert.equal(r.streamLive, false);
  assert.equal(r.listMs, 300);
  assert.ok(r.msToLookupsEnd >= r.listMs + r.older.totalMs + r.missing.totalMs, JSON.stringify(r));
  assert.ok(r.msToLookupsEnd <= w.sim.simMs - start);
});

test("group 2 round 1: the row is written before the walk, so a walk that fails still leaves it", async () => {
  const w = world();
  await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
  const day = (await w.store.getDay(D))!;
  const a = await hold(w, "MISA", 5, 20, 1);
  w.sim.hiddenFromListing.add(a);
  await w.store.updateOrder(a, { status: "submitted", filledQty: 0, filledAvgPrice: null }); // stored behind Alpaca: the walk must update it
  retryingLookups(w, 40);
  w.store.updateOrder = async () => {
    throw new Error("store down");
  };
  await assert.rejects(syncOrders(w.risk, day, { protect: true }), /store down/);
  const r = w.events.find((e) => e.event === "sync_lookups");
  assert.ok(r, "the lookups were recorded before the walk failed");
  assert.equal(r!.data.missing.count, 1);
});

test("B1 round 3 gap (Michael's approval of 2026-12-10, night): recording tries leaves the read's retry wait unchanged", async () => {
  // A real (small) retry wait: 40 ms, then 80 ms. The gaps between tries are measured with and without a note.
  async function gaps(withNote: boolean) {
    const times: number[] = [];
    const replies = [json({}, 503), json({}, 503), json(orderJson)];
    const impl = (async () => {
      times.push(performance.now());
      return replies.shift()!;
    }) as unknown as typeof fetch;
    const c = new AlpacaTrading(settings, { fetchImpl: impl, retryDelayMs: 40 });
    const note: ReadNote = { tries: 0, failed: [] };
    assert.ok(await c.findOrderByClientId("x", withNote ? note : undefined));
    if (withNote) assert.deepEqual(note, { tries: 3, failed: [503, 503] });
    assert.equal(times.length, 3);
    return [times[1]! - times[0]!, times[2]! - times[1]!];
  }
  for (const withNote of [false, true]) {
    const [g1, g2] = await gaps(withNote);
    assert.ok(g1! >= 38 && g1! < 400, `first wait about 40 ms (note ${withNote}): ${g1}`);
    assert.ok(g2! >= 78 && g2! < 400, `second wait about 80 ms (note ${withNote}): ${g2}`);
  }
});
