// THE ROUTE, CLOSED (2026-12-15). Group 1 round 1 on the question 1 test found it (finding B1; builds/build-c2-log.md), and this file first
// pinned it as current behaviour. Michael then approved the fix (2026-12-15, about 7:01 AM CT; word for word): "Build the narrowing: close a
// record as "position gone" only when the positions read started at least 10 seconds after the fill." The tests once marked OPEN ROUTE are
// turned round here and are now requirements.
//
// The route: the order sync closed an entry's record when its positions read lacked the stock, the entry was final, and the fill was more
// than 10 s old (`goneForGood` in src/risk.ts, syncOrders). The fill's age was taken when the walk reached the entry, not when the positions
// were read. So a positions read taken just BEFORE the fill (correct at that moment), followed by a walk reaching the entry more than 10 s
// AFTER the fill (a slow lookup by id, or a slow walk), closed the record while every share was held. If the gate's cached view was still a
// read from before the fill (up to 15 s old) and the live fill update had not reached it, the gate then sent a second entry on the stock,
// sized as if nothing were held.
//
// The narrowing: both ages are now taken when the positions read was sent. A known fill time counts as gone only at 10,000 ms or more
// before that moment. An unknown fill time counts only when the record was created more than 60 s before it. The boundary tests below
// pin both limits and show that a late walk no longer ages a fill.
//
// Michael's standing requirement (2026-12-15): "Every held share must stay watched and protected."
// Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { OrderGate } from "../src/gate.ts";
import type { Signal } from "../src/strategy.ts";
import { syncOrders } from "../src/risk.ts";
import { ensureDay } from "../src/morning.ts";
import { MemoryStore } from "../src/store.ts";
import { BrokerView } from "../src/broker-view.ts";
import { Governor } from "../src/governor.ts";
import { Liquidator, SellGate } from "../src/sells.ts";
import { FakeBroker, order } from "./helpers.ts";

const D = "2026-11-02";
const T0 = Date.parse("2026-11-02T15:30:00Z");

async function setup() {
  const store = new MemoryStore();
  const broker = new FakeBroker();
  const clock = { ms: T0 };
  const said: Array<{ ch: string; text: string }> = [];
  const say = async (ch: string, text: string) => (said.push({ ch, text }), true);
  const governor = new Governor(() => clock.ms);
  const view = new BrokerView(broker, () => clock.ms);
  const liquidator = new Liquidator({ broker, gate: new SellGate({ broker, say: say as any }), now: () => new Date(clock.ms), sleep: async () => undefined });
  const deps = { broker, store, now: () => new Date(clock.ms), say: say as any, liquidator };
  await ensureDay(deps, D);
  await store.updateDay(D, { status: "approved", decided: { position: true, loss: true, trades: true, cap: true }, phases: { request: "2026-11-01T22:10:00.000Z", armed: "2026-11-02T14:25:00.000Z" } });
  const gate = new OrderGate({ broker, store, view, governor, now: () => new Date(clock.ms), say: say as any, note: () => undefined });
  const signal = (symbol: string, price = 50): Signal => ({ symbol, price, tradeTime: new Date(clock.ms - 5_000), stopPrice: Math.round(price * 0.985 * 100) / 100, takeProfitPrice: Math.round(price * 1.0025 * 100) / 100 });
  return { store, broker, gate, deps, view, clock, signal, said };
}

const AAA = (qty: number) => ({ symbol: "AAA", qty, marketValue: qty * 50, avgEntryPrice: 50, unrealizedPl: 0 });

// Runs the route: the first entry E1 (20 AAA) is sent at T0; the sync reads positions at T0 + 2 s (AAA not yet filled: correct then); E1 fills
// at T0 + 2.5 s; the walk reaches E1 11 s after the fill, through a slow lookup by id ("lookup": Alpaca's list left the entry out, as on
// 2026-11-04) or a slow store write ("slow walk": the list served just after the fill).
async function route(how: "lookup" | "slow walk") {
  const s = await setup();
  const r1 = await s.gate.enter(s.signal("AAA"));
  assert.equal(r1.status, "sent");
  await s.gate.settled();
  const e1 = (await s.store.listOrders(D))[0]!;
  s.clock.ms += 2_000;
  const filledAtMs = s.clock.ms + 500;
  const filled = order({ id: e1.alpacaOrderId!, clientOrderId: e1.clientOrderId, symbol: "AAA", status: "filled", qty: 20, filledQty: 20, filledAvgPrice: 50, filledAt: new Date(filledAtMs).toISOString(), legs: [order({ id: "e1-tp", side: "sell", type: "limit", limitPrice: 50.13, qty: 20, status: "new" }), order({ id: "e1-stop", side: "sell", type: "stop", stopPrice: 49.25, qty: 20, status: "new" })] });
  s.broker.positions = [];
  const afterFill = () => {
    s.clock.ms = filledAtMs + 11_000;
    s.broker.positions = [AAA(20)];
  };
  if (how === "lookup") {
    s.broker.orders = [];
    s.broker.findOrderByClientId = async (id: string) => {
      afterFill();
      return id === e1.clientOrderId ? filled : null;
    };
  } else {
    s.broker.orders = [filled];
    const realUpdate = s.store.updateOrder.bind(s.store);
    let slowed = false;
    s.store.updateOrder = async (id: string, patch: any) => {
      if (!slowed && patch.status === "filled") {
        slowed = true;
        afterFill();
      }
      return realUpdate(id, patch);
    };
  }
  await syncOrders({ ...s.deps }, (await s.store.getDay(D))!, { protect: true });
  return { s, e1, filled };
}

for (const how of ["lookup", "slow walk"] as const) {
  test(`ROUTE CLOSED (${how}): the sync keeps E1's record open while Alpaca holds all 20 shares, and the gate, its view still from before the fill and no live fill applied, refuses a second entry`, async () => {
    const { s, e1 } = await route(how);
    assert.equal(s.broker.positions.find((p) => p.symbol === "AAA")?.qty, 20, "Alpaca holds all 20 shares");
    const rec = (await s.store.getOrder(e1.clientOrderId))!;
    assert.equal(rec.status, "filled", "the walk saw the fill");
    assert.equal(rec.closedAt ?? null, null, "E1's record stays open: its fill came after the positions read was sent");
    assert.ok(s.view.fastAgeMs() < 15_000, "the gate's view is the read made before the fill, under its 15 s limit");
    const r2 = await s.gate.enter(s.signal("AAA"));
    assert.equal(r2.status, "refused");
    assert.equal((r2 as { reason: string }).reason, "an entry for this symbol is still working", "the open record refuses it (B)");
    assert.equal(s.broker.count("submitEntry"), 1, "no second entry goes out");
  });
}

test("with the live fill applied to the view (position_qty 20), the gate refuses by the view (A)", async () => {
  const { s } = await route("lookup");
  s.view.setPositionFromUpdate("AAA", 20, 50);
  const r2 = await s.gate.enter(s.signal("AAA"));
  assert.equal(r2.status, "refused");
  assert.equal((r2 as { reason: string }).reason, "already holding this symbol");
  assert.equal(s.broker.count("submitEntry"), 1);
});

test("a view read after the fill shows AAA held, and the gate refuses by the view (A)", async () => {
  const { s } = await route("lookup");
  s.view.invalidate();
  const r2 = await s.gate.enter(s.signal("AAA"));
  assert.equal(r2.status, "refused");
  assert.equal((r2 as { reason: string }).reason, "already holding this symbol");
});

test("after the route is tried, E1 stays watched: the next sync (positions read after the fill) keeps its record open, and once its take-profit has sold 8 and both exits are cancelled, the sync sells E1's 12 left", async () => {
  const { s, e1, filled } = await route("lookup");
  s.broker.findOrderByClientId = async (id: string) => s.broker.orders.find((o) => o.clientOrderId === id) ?? null;
  s.broker.orders = [filled];
  s.clock.ms += 30_000;
  await syncOrders({ ...s.deps }, (await s.store.getDay(D))!, { protect: true });
  assert.equal((await s.store.getOrder(e1.clientOrderId))!.closedAt ?? null, null, "still open: Alpaca lists AAA");
  assert.equal(s.broker.count("submitSell"), 0, "its bracket is intact: nothing to sell");
  s.broker.sellsStick = true; // a sale is accepted but the shares stay until it fills: the test only counts what is sent
  s.broker.orders = [{ ...filled, legs: [order({ id: "e1-tp", side: "sell", type: "limit", limitPrice: 50.13, qty: 20, filledQty: 8, status: "canceled" }), order({ id: "e1-stop", side: "sell", type: "stop", stopPrice: 49.25, qty: 20, status: "canceled" })] }];
  s.broker.positions = [AAA(12)];
  s.clock.ms += 30_000;
  const sellsBefore = s.broker.count("submitSell");
  const r = await syncOrders({ ...s.deps }, (await s.store.getDay(D))!, { protect: true });
  const sells = s.broker.calls.filter((c) => c.fn === "submitSell").slice(sellsBefore).map((c) => (c.args[0] as { qty: number }).qty);
  assert.ok(r.unprotected.includes("AAA") || sells.length > 0, "E1's lost exits are acted on");
  assert.deepEqual(sells, [12], "E1's 12 left are sold");
  assert.equal((await s.store.getOrder(e1.clientOrderId))!.closedAt ?? null, null, "and its record is still open while they are held");
});

// The narrowing's limits. One entry E1 (20 AAA, final, its bracket ended), Alpaca's positions read without AAA. The positions read is sent at
// the sync's clock time (no clock moves before it is sent); `readTakesMs` moves the clock inside the positions read, before it answers (a
// slow read; group 1 round 1's finding B1 of 2026-12-15); `walkLateMs` moves the clock at E1's store write, inside the walk.
async function gone(opts: { fillBeforeReadMs: number | null; createdBeforeReadMs: number; walkLateMs?: number; readTakesMs?: number }): Promise<boolean> {
  const s = await setup();
  const r1 = await s.gate.enter(s.signal("AAA"));
  assert.equal(r1.status, "sent");
  await s.gate.settled();
  const e1 = (await s.store.listOrders(D))[0]!;
  const readAtMs = T0 + opts.createdBeforeReadMs;
  s.clock.ms = readAtMs;
  const filledAt = opts.fillBeforeReadMs === null ? null : new Date(readAtMs - opts.fillBeforeReadMs).toISOString();
  s.broker.positions = [];
  s.broker.orders = [order({ id: e1.alpacaOrderId!, clientOrderId: e1.clientOrderId, symbol: "AAA", status: "filled", qty: 20, filledQty: 20, filledAvgPrice: 50, filledAt, legs: [order({ id: "e1-tp", side: "sell", type: "limit", limitPrice: 50.13, qty: 20, status: "canceled" }), order({ id: "e1-stop", side: "sell", type: "stop", stopPrice: 49.25, qty: 20, status: "canceled" })] })];
  if (opts.readTakesMs) {
    const realList = s.broker.listPositions.bind(s.broker);
    let slowed = false;
    s.broker.listPositions = async () => {
      const out = await realList();
      if (!slowed) {
        slowed = true;
        s.clock.ms += opts.readTakesMs!;
      }
      return out;
    };
  }
  if (opts.walkLateMs) {
    const realUpdate = s.store.updateOrder.bind(s.store);
    let moved = false;
    s.store.updateOrder = async (id: string, patch: any) => {
      if (!moved) {
        moved = true;
        s.clock.ms += opts.walkLateMs!;
      }
      return realUpdate(id, patch);
    };
  }
  await syncOrders({ ...s.deps }, (await s.store.getDay(D))!, { protect: true });
  const rec = (await s.store.getOrder(e1.clientOrderId))!;
  if (!rec.closedAt) assert.equal(s.broker.count("submitSell"), 0, "nothing is sold: Alpaca shows nothing held");
  return Boolean(rec.closedAt);
}

test("the narrowing, known fill time: gone at exactly 10,000 ms before the positions read was sent (his \"at least\"), not at 9,999", async () => {
  assert.equal(await gone({ fillBeforeReadMs: 10_000, createdBeforeReadMs: 12_000 }), true);
  assert.equal(await gone({ fillBeforeReadMs: 9_999, createdBeforeReadMs: 12_000 }), false);
});

test("the narrowing, known fill time: a late walk no longer ages the fill (9,999 ms before the read stays open with the walk 60 s later)", async () => {
  assert.equal(await gone({ fillBeforeReadMs: 9_999, createdBeforeReadMs: 12_000, walkLateMs: 60_000 }), false);
  assert.equal(await gone({ fillBeforeReadMs: 10_000, createdBeforeReadMs: 12_000, walkLateMs: 60_000 }), true);
});

test("the narrowing: a fill time after the positions read was sent never counts as gone, however late the walk", async () => {
  assert.equal(await gone({ fillBeforeReadMs: -1, createdBeforeReadMs: 12_000, walkLateMs: 120_000 }), false);
});

test("the narrowing, no fill time from Alpaca: gone only when the record was created more than 60 s before the positions read was sent, however late the walk", async () => {
  assert.equal(await gone({ fillBeforeReadMs: null, createdBeforeReadMs: 60_001 }), true);
  assert.equal(await gone({ fillBeforeReadMs: null, createdBeforeReadMs: 60_000 }), false);
  assert.equal(await gone({ fillBeforeReadMs: null, createdBeforeReadMs: 60_000, walkLateMs: 120_000 }), false);
});

test("the narrowing: the age is taken when the positions read is sent, not when it answers (a read taking 2 s; group 1 round 1's finding B1)", async () => {
  assert.equal(await gone({ fillBeforeReadMs: 9_000, createdBeforeReadMs: 12_000, readTakesMs: 2_000 }), false, "sent 9 s after the fill, answered 11 s after it: stays open");
  assert.equal(await gone({ fillBeforeReadMs: 9_999, createdBeforeReadMs: 12_000, readTakesMs: 2_000, walkLateMs: 60_000 }), false, "and a late walk on top changes nothing");
  assert.equal(await gone({ fillBeforeReadMs: 10_000, createdBeforeReadMs: 12_000, readTakesMs: 2_000 }), true, "sent 10 s after the fill: gone");
  assert.equal(await gone({ fillBeforeReadMs: null, createdBeforeReadMs: 59_000, readTakesMs: 2_000 }), false, "no fill time: created 59 s before the read was sent stays open, though 61 s before it answered");
});
