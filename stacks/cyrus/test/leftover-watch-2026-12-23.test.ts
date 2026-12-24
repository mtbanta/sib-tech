// Michael's pick of 2026-12-23 (builds/c2-decisions-in-force.md, entry 238): "Keep watching an older leftover's unprotected shares after a newer
// entry opens in the same stock (row 8)". The known route was closed on 2026-12-15 (entry 192). These tests were written before any
// money code, to pin what was left. Route 3 was then closed in src/risk.ts, syncOrders (Michael's yes, entry 240: a record closes on its exits'
// sales only once its entry has finished buying); its tests are requirements now. The other open routes are unchanged.
//
// For a second entry on a stock BOTH locks must open: A, the gate's view shows no shares of it; B, no open record of it.
//   OPEN ROUTE: a test that pins current behaviour in which older shares end up unwatched. Each needs something to be wrong or to behave in a way
//   not seen on paper; the test's name says what. These are reported to Michael, not requirements: a fix should turn them round.
//   CLOSED: a requirement.
// Already pinned elsewhere, not repeated: test/leftover-new-entry-2026-12-15.test.ts (a take-profit's part fill, A and B each alone, carried
// shares, and the control in which Alpaca's positions list lacks the stock and a second entry goes out), test/leftover-open-route-2026-12-15.test.ts
// (the narrowing), test/release-b.test.ts (a late update never closes the newer record), test/release-r1.test.ts part B and
// test/release-2026-11-10.test.ts fix A (the older record's own shares ARE sold beside newer shares while the older record is the newest open one
// this look knows), test/gate.test.ts (an unclear or duplicate-id submission keeps its record working; a restarted gate still refuses) and
// test/speed-release.test.ts item 1 (a close not yet written reads as open from the database).
// Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { OrderGate } from "../src/gate.ts";
import type { Order } from "../src/alpaca-trading.ts";
import type { Signal } from "../src/strategy.ts";
import type { OrderRecord } from "../src/store.ts";
import { SyncMemory, syncOrders } from "../src/risk.ts";
import { ensureDay } from "../src/morning.ts";
import { MemoryStore } from "../src/store.ts";
import { BrokerView } from "../src/broker-view.ts";
import { Governor } from "../src/governor.ts";
import { Liquidator, SellGate } from "../src/sells.ts";
import { OrderUpdateHandler, type TradeUpdate } from "../src/order-stream.ts";
import { FakeBroker, order } from "./helpers.ts";

const D = "2026-11-02";
const T0 = Date.parse("2026-11-02T15:30:00Z");
const HELD = "already holding this symbol"; // A
const WORKING = "an entry for this symbol is still working"; // B

async function setup() {
  const store = new MemoryStore();
  const broker = new FakeBroker();
  broker.sellsStick = true; // a sale is accepted and the shares stay: the tests count what is sent
  const clock = { ms: T0 };
  const say = async () => true;
  const governor = new Governor(() => clock.ms);
  const view = new BrokerView(broker, () => clock.ms);
  const liquidator = new Liquidator({ broker, gate: new SellGate({ broker, say: say as any }), now: () => new Date(clock.ms), sleep: async () => undefined });
  const deps = { broker, store, now: () => new Date(clock.ms), say: say as any, liquidator };
  await ensureDay(deps, D);
  await store.updateDay(D, { status: "approved", decided: { position: true, loss: true, trades: true, cap: true }, phases: { request: "2026-11-01T22:10:00.000Z", armed: "2026-11-02T14:25:00.000Z" } });
  const gate = new OrderGate({ broker, store, view, governor, now: () => new Date(clock.ms), say: say as any, note: () => undefined });
  const handler = new OrderUpdateHandler({
    getOrder: (id) => store.getOrder(id),
    closeOrder: (id, p) => store.updateOrder(id, p),
    dropPosition: (sym) => view.dropPosition(sym),
    setPosition: (sym, qty, price) => view.setPositionFromUpdate(sym, qty, price),
    now: () => clock.ms,
  });
  const enter = async (): Promise<string> => {
    const signal: Signal = { symbol: "AAA", price: 50, tradeTime: new Date(clock.ms - 5_000), stopPrice: 49.25, takeProfitPrice: 50.13 };
    const r = await gate.enter(signal);
    await gate.settled();
    return r.status === "refused" ? (r as { reason: string }).reason : r.status;
  };
  assert.equal(await enter(), "sent");
  const e1 = (await store.listOrders(D))[0]!;
  assert.equal(e1.qty, 20);
  // The gate reads Alpaca afresh.
  const freshView = () => view.invalidate();
  // The gate's view as it stands when Alpaca holds `qty` AAA.
  const holds = async (qty: number) => {
    broker.positions = qty > 0 ? [{ symbol: "AAA", qty, marketValue: qty * 50, avgEntryPrice: 50, unrealizedPl: 0 }] : [];
    clock.ms += 1_000;
    view.invalidate();
    await view.refreshFast();
  };
  const sync = async (protect: boolean) => syncOrders({ ...deps }, (await store.getDay(D))!, { protect });
  const closed = async (id = e1.clientOrderId) => Boolean((await store.getOrder(id))!.closedAt);
  const sells = () => broker.calls.filter((c) => c.fn === "submitSell").map((c) => (c.args[0] as { qty: number }).qty);
  const entries = () => broker.count("submitEntry");
  return { deps, store, broker, clock, view, handler, enter, e1, freshView, holds, sync, closed, sells, entries };
}
type S = Awaited<ReturnType<typeof setup>>;

const tp = (over: Partial<Order> = {}): Order => order({ id: "e1-tp", clientOrderId: "e1-tp-uuid", symbol: "AAA", side: "sell", type: "limit", limitPrice: 50.13, qty: 20, status: "new", groupId: "g1", ...over });
const stop = (over: Partial<Order> = {}): Order => order({ id: "e1-stop", clientOrderId: "e1-stop-uuid", symbol: "AAA", side: "sell", type: "stop", stopPrice: 49.25, qty: 20, status: "held", groupId: "g1", ...over });
// An entry as Alpaca lists it, filled `agoMs` before now.
const entryAt = (s: S, row: Pick<OrderRecord, "clientOrderId" | "alpacaOrderId">, legs: Order[], over: Partial<Order> = {}, agoMs = 60_000): Order =>
  order({ id: row.alpacaOrderId!, clientOrderId: row.clientOrderId, symbol: "AAA", status: "filled", qty: 20, filledQty: 20, filledAvgPrice: 50, filledAt: new Date(s.clock.ms - agoMs).toISOString(), groupId: "g1", legs, ...over });
const upd = (s: S, event: string, o: Order, positionQty: number | null): TradeUpdate => ({ event, order: o, positionQty, atMs: s.clock.ms });
const bought = (s: S, over: Partial<Order> = {}, positionQty = 20) => upd(s, "fill", order({ id: s.e1.alpacaOrderId!, clientOrderId: s.e1.clientOrderId, symbol: "AAA", status: "filled", qty: 20, filledQty: 20, filledAvgPrice: 50, groupId: "g1", ...over }), positionQty);
// The older 12 with both exits ended: what the sync sells when it watches the record.
const lostExits = () => [tp({ filledQty: 8, status: "canceled" }), stop({ status: "canceled" })];

// ---------------------------------------------------------------- open routes ----------------------------------------------------------------

test("OPEN ROUTE 1 (needs ONE wrong live figure: position_qty 0 on a take-profit's part fill, 12 shares still held): both locks open at once, a second entry goes out, and the older 12 without exits are then not sold; a fresh view refuses a third", async () => {
  const s = await setup();
  await s.holds(20);
  await s.handler.handle(bought(s));
  await s.handler.handle(upd(s, "partial_fill", tp({ filledQty: 8, status: "partially_filled" }), 0)); // Alpaca's true count would be 12
  assert.equal(await s.closed(), true, "E1's record is closed though its exits sold 8 of 20");
  assert.equal(await s.enter(), "sent", "the view is under 15 s old and was not read again");
  assert.equal(s.entries(), 2);
  const e2 = (await s.store.listOrders(D)).find((x) => x.clientOrderId !== s.e1.clientOrderId)!;
  await s.holds(32);
  assert.equal(await s.enter(), HELD);
  s.clock.ms += 60_000;
  s.broker.orders = [entryAt(s, s.e1, lostExits(), {}, 90_000), entryAt(s, e2, [tp({ id: "e2-tp", groupId: "g2" }), stop({ id: "e2-stop", groupId: "g2" })], { groupId: "g2" }, 50_000)];
  await s.sync(true);
  assert.deepEqual(s.sells(), [], "E1's 12 shares have no exit and nothing acts on them");
});

test("OPEN ROUTE 2 (needs TWO gaps in the live updates: no position_qty, and a raised stop whose update does not name the order it replaced): the exit count adds one sale twice and a second entry goes out; with the replaced order named it is refused", async () => {
  for (const named of [false, true]) {
    const s = await setup();
    await s.holds(20);
    await s.handler.handle(bought(s));
    await s.handler.handle(upd(s, "partial_fill", stop({ filledQty: 10, status: "partially_filled" }), null));
    // The replacement's count includes the 10 the old order sold.
    await s.handler.handle(upd(s, "partial_fill", stop({ id: "e1-stop-2", filledQty: 11, status: "partially_filled", ...(named ? { replaces: "e1-stop" } : {}) }), null));
    assert.equal(await s.closed(), !named);
    assert.equal(await s.enter(), named ? HELD : "sent", named ? "named: counted once, 9 still held" : "not named: 10 and 11 read as 21 of 20, though 9 are held");
  }
});

// Route 3: 8 of 20 bought and all 8 sold while the entry can still buy 12 (seen strongly against once and never for on paper).
const stillBuying = (s: S, status = "partially_filled", legs = [tp({ status: "held" }), stop({ filledQty: 8, status: "partially_filled" })]): Order =>
  entryAt(s, s.e1, legs, { status, filledQty: 8, filledAt: null });

test("ROUTE 3 CLOSED (entry 240): 8 of 20 bought, all 8 sold, the entry still filling: the record stays open, a second entry is refused, and the later 12, once without exits, are sold", async () => {
  const s = await setup();
  await s.holds(0); // Alpaca's true count: 8 bought, 8 sold
  s.broker.orders = [stillBuying(s)];
  await s.sync(true);
  assert.equal(await s.closed(), false, "the entry can still buy 12");
  assert.equal(await s.enter(), WORKING);
  assert.equal(s.entries(), 1);
  // The entry then fills its last 12 and its exits end.
  await s.holds(12);
  s.clock.ms += 60_000;
  s.broker.orders = [entryAt(s, s.e1, [tp({ status: "canceled" }), stop({ filledQty: 8, status: "canceled" })])];
  await s.sync(true);
  assert.deepEqual(s.sells(), [12], "its 12 shares are watched and sold, no more than those");
  assert.equal(s.entries(), 1);
});

test("ROUTE 3 CLOSED: the later 12 under a live stop are left alone and watched (record open, second entry refused, nothing sold), and the record closes when that stop has sold them", async () => {
  const s = await setup();
  await s.holds(0);
  s.broker.orders = [stillBuying(s)];
  await s.sync(true);
  await s.holds(12);
  s.clock.ms += 60_000;
  s.broker.orders = [entryAt(s, s.e1, [tp({ status: "held" }), stop({ filledQty: 8, status: "partially_filled" })])];
  await s.sync(true);
  assert.equal(await s.closed(), false);
  assert.deepEqual(s.sells(), []);
  assert.equal(await s.enter(), HELD);
  await s.holds(0);
  s.broker.orders = [entryAt(s, s.e1, [tp({ status: "canceled" }), stop({ filledQty: 20, status: "filled" })], {}, 1_000)]; // a fill 1 s old: only the count can close it
  await s.sync(true);
  assert.equal(await s.closed(), true);
  assert.equal(await s.enter(), "sent", "the stock is free again");
});

test("ROUTE 3 CLOSED: 7 more bought while the entry is STILL filling (15 of 20, 8 sold), with both exits ended: those 7 are sold in that sync, and the record stays open", async () => {
  const s = await setup();
  await s.holds(0);
  s.broker.orders = [stillBuying(s)];
  await s.sync(true);
  await s.holds(7);
  s.clock.ms += 10_000;
  s.broker.orders = [entryAt(s, s.e1, [tp({ status: "canceled" }), stop({ filledQty: 8, status: "canceled" })], { status: "partially_filled", filledQty: 15, filledAt: null })];
  await s.sync(true);
  assert.deepEqual(s.sells(), [7]);
  assert.equal(await s.closed(), false);
});

test("ROUTE 3 CLOSED: a stuck report about the shares already sold ends when they are gone, though the record stays open: it gets its closing line and never becomes a 5 minute alert about later shares under a live stop", async () => {
  const s = await setup();
  const said: string[] = [];
  const mem = new SyncMemory();
  const sync = async () => syncOrders({ ...s.deps, syncMemory: mem, say: (async (_c: string, text: string) => (said.push(text), true)) as any }, (await s.store.getDay(D))!, { protect: true });
  mem.stuck.set(s.e1.clientOrderId, { symbol: "AAA", since: s.clock.ms, nextAt: s.clock.ms + 30_000, delayMs: 30_000, alerted: true, escalated: false, lastTriedAt: s.clock.ms, why: "" });
  await s.holds(0);
  s.broker.orders = [stillBuying(s)];
  await sync();
  assert.equal(await s.closed(), false);
  assert.equal(mem.stuck.size, 0);
  assert.equal(said.length, 1);
  assert.match(said[0]!, /AAA: no longer held/);
  await s.holds(12);
  s.clock.ms += 6 * 60_000;
  s.broker.orders = [entryAt(s, s.e1, [tp({ status: "held" }), stop({ filledQty: 8, status: "partially_filled" })])];
  await sync();
  assert.equal(said.length, 1, "no alert about the 12, whose stop is live");
  assert.deepEqual(s.sells(), []);
});

// The stock is still shown held in each (by someone else's 5 shares), so "position gone" cannot close the record: only the count can.
for (const [status, bought] of [["filled", 20], ["canceled", 8], ["expired", 8], ["rejected", 8], ["done_for_day", 8], ["replaced", 8]] as const) {
  test(`ROUTE 3 CLOSED: a record kept open while its entry was filling closes at the first sync that shows the entry ${status} with ${bought} of 20 bought and all sold`, async () => {
    const s = await setup();
    await s.holds(5);
    s.broker.orders = [stillBuying(s)];
    await s.sync(true);
    assert.equal(await s.closed(), false);
    s.clock.ms += 10_000;
    s.broker.orders = [entryAt(s, s.e1, [tp({ status: "canceled" }), stop({ filledQty: bought, status: bought === 20 ? "filled" : "canceled" })], { status, filledQty: bought, filledAt: null })];
    await s.sync(true);
    assert.equal(await s.closed(), true, "it never stays open for ever");
    assert.deepEqual(s.sells(), []);
  });
}

// Every status that is not one of the six ended ones: all nine of sells.ts OPEN_STATUSES, the two in which Alpaca holds an order that is not
// ended, and one this code does not know.
for (const status of ["new", "accepted", "pending_new", "partially_filled", "held", "pending_replace", "pending_cancel", "accepted_for_bidding", "calculated", "stopped", "suspended", "a_status_we_do_not_know"]) {
  test(`ROUTE 3 CLOSED: an entry shown ${status} may still buy: with all 8 bought so far sold its record stays open, a second entry is refused, and 7 bought later without exits are sold`, async () => {
    const s = await setup();
    s.clock.ms += 90_000; // the record is over 60 s old and the stock not held: "position gone" would close it if the status let it
    await s.holds(0);
    s.broker.orders = [stillBuying(s, status)];
    await s.sync(true);
    assert.equal(await s.closed(), false);
    assert.equal(await s.enter(), WORKING);
    assert.equal(s.entries(), 1);
    await s.holds(7);
    s.clock.ms += 10_000;
    s.broker.orders = [entryAt(s, s.e1, [tp({ status: "canceled" }), stop({ filledQty: 8, status: "canceled" })], { status, filledQty: 15, filledAt: null })];
    await s.sync(true);
    assert.deepEqual(s.sells(), [7]);
    assert.equal(await s.closed(), false);
  });
}

test("ROUTE 3 CLOSED: a fresh stop remembered for the 8 sold shares is dropped though the record stays open, so it is never taken for the stop of 8 bought later: those 8, without exits, are sold in that sync", async () => {
  const s = await setup();
  const mem = new SyncMemory();
  const sync = async () => syncOrders({ ...s.deps, syncMemory: mem }, (await s.store.getDay(D))!, { protect: true, streamLive: true });
  mem.freshStops.set(s.e1.clientOrderId, { symbol: "AAA", entryClientOrderId: s.e1.clientOrderId, stopClientOrderId: "cyrus-p-AAA-9", orderId: "p9", qty: 8, stopPrice: 49.25, placedAt: s.clock.ms, status: "new", lookedAt: s.clock.ms });
  await s.holds(0);
  s.broker.orders = [stillBuying(s)];
  await sync();
  assert.equal(await s.closed(), false);
  assert.equal(mem.freshStops.size, 0);
  await s.holds(8);
  s.clock.ms += 5_000;
  s.broker.orders = [entryAt(s, s.e1, [tp({ status: "canceled" }), stop({ filledQty: 8, status: "canceled" })], { status: "partially_filled", filledQty: 16, filledAt: null })];
  await sync();
  assert.deepEqual(s.sells(), [8]);
});

test("ROUTE 3 CLOSED: a record kept open is saved once (its 8 bought), not at each of 50 syncs, and nothing is looked up, said or sent", async () => {
  const s = await setup();
  await s.holds(0);
  const saves: unknown[] = [];
  const said: string[] = [];
  const save = s.store.updateOrder.bind(s.store);
  s.store.updateOrder = async (id, patch) => (saves.push(patch), save(id, patch));
  for (let i = 0; i < 50; i++) {
    s.clock.ms += 10_000;
    s.broker.orders = [stillBuying(s)];
    await syncOrders({ ...s.deps, syncMemory: new SyncMemory(), say: (async (_c: string, text: string) => (said.push(text), true)) as any }, (await s.store.getDay(D))!, { protect: true });
  }
  assert.equal(await s.closed(), false);
  assert.equal(saves.length, 1);
  assert.equal((saves[0] as { filledQty?: number }).filledQty, 8);
  assert.deepEqual(said, []);
  assert.equal(s.broker.count("findOrderByClientId"), 0);
  assert.deepEqual(s.sells(), []);
});

for (const status of ["partially_filled", "pending_cancel"]) {
  test(`ROUTE 3 CLOSED: an entry shown ${status}, all it bought so far sold and both exits ended, is kept open with no lookup, no sale and no unprotected mark, sync after sync`, async () => {
    const s = await setup();
    await s.holds(5); // (someone else's: a false mark would show)
    for (let i = 0; i < 3; i++) {
      s.clock.ms += 10_000;
      s.broker.orders = [stillBuying(s, status, [tp({ status: "canceled" }), stop({ filledQty: 8, status: "canceled" })])];
      const r = await s.sync(true);
      assert.deepEqual(r.unprotected, []);
      assert.equal(await s.closed(), false);
    }
    assert.equal(s.broker.count("findOrderByClientId"), 0);
    assert.deepEqual(s.sells(), []);
  });
}

test("OPEN ROUTE 4 (needs this worker's clock 10 s or more ahead of Alpaca's): positions read just before the fill, orders just after, so the fill looks 11 s old; the record closes with every share held, and a view from before the fill lets a second entry out", async () => {
  for (const aheadMs of [11_000, 9_000]) {
    const s = await setup();
    await s.holds(0); // read before the fill: right at that moment
    // Alpaca's fill time, on Alpaca's clock, is now; this worker's clock reads `aheadMs` more.
    s.broker.orders = [entryAt(s, s.e1, [tp(), stop()], {}, aheadMs)];
    await s.sync(true);
    assert.equal(await s.closed(), aheadMs === 11_000);
    assert.equal(await s.enter(), aheadMs === 11_000 ? "sent" : WORKING);
  }
});

// ------------------------------------------- unwatched shares, though no second entry can go out -------------------------------------------

// What the sync does with the older 12 (exits ended, 12 held) once its record is no longer open.
async function unwatched(s: S): Promise<void> {
  await s.holds(12);
  s.clock.ms += 60_000;
  s.broker.orders = [entryAt(s, s.e1, lostExits(), {}, 90_000)];
  const before = s.sells().length;
  await s.sync(true);
  assert.equal(s.sells().length, before, "the 12 shares have no exit and nothing acts on them");
  s.freshView();
  assert.equal(await s.enter(), HELD, "and only the view (A) keeps a second entry out");
  assert.equal(s.entries(), 1);
}

test("control for the unwatched cases: with the record open, the same 12 shares are sold in the first sync", async () => {
  const s = await setup();
  await s.holds(12);
  s.clock.ms += 60_000;
  s.broker.orders = [entryAt(s, s.e1, lostExits(), {}, 90_000)];
  await s.sync(true);
  assert.deepEqual(s.sells(), [12]);
});

test("OPEN ROUTE 5, unwatched only (needs Alpaca's order to list a replaced exit AND its replacement, each with the same sale): the exits read as 20 sold of 20 with 10 held; the record closes and is not opened again", async () => {
  const s = await setup();
  await s.holds(10);
  s.broker.orders = [entryAt(s, s.e1, [tp(), stop({ filledQty: 10, status: "replaced" }), stop({ id: "e1-stop-2", replaces: "e1-stop", filledQty: 10, status: "partially_filled" })])];
  await s.sync(true);
  assert.equal(await s.closed(), true);
  await unwatched(s);
});

test("OPEN ROUTE 6, unwatched only (needs one positions read that wrongly lacks a stock held for 10 s or more): the record closes, and it stays closed when the next read shows the stock again", async () => {
  const s = await setup();
  s.clock.ms += 60_000;
  await s.holds(0);
  s.broker.orders = [entryAt(s, s.e1, [tp(), stop()])];
  await s.sync(true);
  assert.equal(await s.closed(), true);
  await unwatched(s);
});

test("OPEN ROUTE 7, unwatched only (needs Alpaca to show an entry cancelled with 0 bought, or to refuse it, and then fill it): a record marked canceled or failed is never looked at again", async () => {
  for (const how of ["canceled", "failed"] as const) {
    const s = await setup();
    if (how === "canceled") {
      s.broker.orders = [entryAt(s, s.e1, [], { status: "canceled", filledQty: 0, filledAt: null })];
      await s.sync(true);
    } else await s.store.updateOrder(s.e1.clientOrderId, { status: "failed" }); // as the gate writes a definite refusal
    assert.equal((await s.store.getOrder(s.e1.clientOrderId))!.status, how);
    await unwatched(s);
  }
});

test("OPEN ROUTE 8, unwatched only (needs a buy by hand in a stock traded today): the entry's own exits sold all 20, its record closes rightly, and the 12 bought by hand have no stop and no watcher", async () => {
  const s = await setup();
  await s.holds(12);
  s.broker.orders = [entryAt(s, s.e1, [tp({ filledQty: 20, status: "filled" }), stop({ status: "canceled" })])];
  await s.sync(true);
  assert.equal(await s.closed(), true);
  await unwatched(s);
});

// ----------------------------------------------------------- two open records ---------------------------------------------------------------

test("two open records on one stock (the gate cannot make them; put in the store here): the older one's 12 shares without exits are not sold while the newer record is open, and are sold at the first sync after the newer one closes", async () => {
  const s = await setup();
  const e2: OrderRecord = { ...s.e1, clientOrderId: "cyrus-20261102-AAA-2", alpacaOrderId: "e2", createdAt: new Date(T0 + 30_000).toISOString() };
  assert.equal(await s.store.insertOrder(e2), true);
  await s.holds(32);
  s.clock.ms += 90_000;
  const older = entryAt(s, s.e1, lostExits(), {}, 90_000);
  s.broker.orders = [older, entryAt(s, e2, [tp({ id: "e2-tp", groupId: "g2" }), stop({ id: "e2-stop", groupId: "g2" })], { groupId: "g2" })];
  await s.sync(true);
  assert.deepEqual(s.sells(), [], "only the newest open record on a stock is protected");
  assert.equal(await s.closed(), false, "the older record stays open");
  // The newer one's take-profit sells its 20: its record closes, and the older one is the newest again.
  await s.holds(12);
  s.broker.orders = [older, entryAt(s, e2, [tp({ id: "e2-tp", groupId: "g2", filledQty: 20, status: "filled" }), stop({ id: "e2-stop", groupId: "g2", status: "canceled" })], { groupId: "g2" })];
  await s.sync(true);
  assert.equal(await s.closed(e2.clientOrderId), true);
  s.clock.ms += 10_000;
  await s.sync(true);
  assert.deepEqual(s.sells(), [12]);
});

// --------------------------------------------------------------- closed routes ---------------------------------------------------------------

test("CLOSED: a capped entry partly bought and then cancelled keeps its record open through the live updates (even one with position_qty 0 on its exit) and through the sync, so a second entry is refused by the open record", async () => {
  const s = await setup();
  await s.holds(8);
  await s.handler.handle(bought(s, { status: "partially_filled", filledQty: 8 }, 8));
  await s.handler.handle(upd(s, "canceled", order({ id: s.e1.alpacaOrderId!, clientOrderId: s.e1.clientOrderId, symbol: "AAA", status: "canceled", qty: 20, filledQty: 8, groupId: "g1" }), null));
  assert.equal(await s.closed(), false, "the live cancel of a partly bought entry does not close it");
  await s.handler.handle(upd(s, "partial_fill", stop({ filledQty: 3, status: "partially_filled" }), 0)); // a wrong 0: 5 are held
  assert.equal(await s.closed(), false, "an entry that did not fill completely is left to the sync");
  assert.equal(await s.enter(), WORKING);
  s.clock.ms += 60_000;
  s.broker.positions = [{ symbol: "AAA", qty: 5, marketValue: 250, avgEntryPrice: 50, unrealizedPl: 0 }];
  s.broker.orders = [entryAt(s, s.e1, [tp({ status: "canceled" }), stop({ filledQty: 3, status: "canceled" })], { status: "canceled", filledQty: 8 })];
  await s.sync(false);
  assert.equal(await s.closed(), false, "5 of its 8 are still held");
  s.freshView();
  assert.equal(await s.enter(), HELD);
  assert.equal(s.entries(), 1);
});

for (const [what, id] of [["fresh stop or exit pair", "cyrus-p-AAA-1"], ["quick or market sale", "cyrus-x-AAA-1"]] as const) {
  test(`CLOSED: the stack's own ${what} that sold part of the 12 (5, so 7 are held) never closes the older record, not even with a wrong position_qty 0`, async () => {
    const s = await setup();
    await s.holds(12);
    await s.handler.handle(bought(s));
    await s.handler.handle(upd(s, "partial_fill", tp({ filledQty: 8, status: "partially_filled" }), 12));
    const sale = order({ id: "own-1", clientOrderId: id, symbol: "AAA", side: "sell", type: id.startsWith("cyrus-p-") ? "stop" : "market", qty: 12, filledQty: 5, status: "partially_filled" });
    await s.handler.handle(upd(s, "partial_fill", sale, 7));
    assert.equal(await s.enter(), HELD);
    await s.handler.handle(upd(s, "partial_fill", sale, 0));
    assert.equal(await s.closed(), false);
    assert.equal(await s.enter(), WORKING);
    s.clock.ms += 60_000;
    await s.holds(7);
    s.broker.orders = [entryAt(s, s.e1, lostExits()), sale];
    await s.sync(false);
    assert.equal(await s.closed(), false);
    assert.equal(s.entries(), 1);
  });
}

test("CLOSED: a late position_qty 0 of the first entry's exit, after a second entry rightly opened, clears the view but not the second record, so the gate refuses a third entry", async () => {
  const s = await setup();
  await s.holds(20);
  await s.handler.handle(bought(s));
  const soldAll = upd(s, "fill", tp({ filledQty: 20, status: "filled" }), 0);
  await s.handler.handle(soldAll);
  assert.equal(await s.closed(), true, "all 20 sold: closed rightly");
  assert.equal(await s.enter(), "sent");
  const e2 = (await s.store.listOrders(D)).find((x) => x.clientOrderId !== s.e1.clientOrderId)!;
  await s.handler.handle(upd(s, "fill", order({ id: e2.alpacaOrderId!, clientOrderId: e2.clientOrderId, symbol: "AAA", status: "filled", qty: 20, filledQty: 20, filledAvgPrice: 50, groupId: "g2" }), 20));
  await s.handler.handle(soldAll);
  assert.equal(s.view.cachedPositions()!.some((p) => p.symbol === "AAA"), false, "the view lost the second entry's shares");
  assert.equal(await s.closed(e2.clientOrderId), false);
  assert.equal(await s.enter(), WORKING);
  assert.equal(s.entries(), 2);
});

test("CLOSED: the stack's own sale takes the holding to a true 0 while a capped entry (8 of 20 bought) can still fill: the view frees the stock, but neither that update nor the sync closes the record, so a second entry is refused", async () => {
  const s = await setup();
  await s.holds(8);
  await s.handler.handle(bought(s, { status: "partially_filled", filledQty: 8 }, 8));
  await s.handler.handle(upd(s, "fill", order({ id: "own-1", clientOrderId: "cyrus-x-AAA-1", symbol: "AAA", side: "sell", type: "market", qty: 8, filledQty: 8, status: "filled" }), 0));
  assert.equal(await s.enter(), WORKING);
  s.clock.ms += 90_000;
  await s.holds(0);
  s.broker.orders = [entryAt(s, s.e1, [tp({ status: "held" }), stop()], { status: "partially_filled", filledQty: 8, filledAt: null })];
  await s.sync(true);
  assert.equal(await s.closed(), false, "an entry still working is never closed as gone");
  assert.equal(await s.enter(), WORKING);
  assert.equal(s.entries(), 1);
});
