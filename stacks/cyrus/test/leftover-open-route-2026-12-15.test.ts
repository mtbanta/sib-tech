// OPEN ROUTE, reported to Michael on 2026-12-15 (group 1 round 1's blocking finding B1 on the question 1 test; builds/build-c2-log.md). These
// tests pin CURRENT behaviour so the route is on record; they are not a requirement. If Michael approves a fix, the tests marked OPEN ROUTE
// must fail and be turned round. Tests only; no running code changes (Michael's answer to question 1: "If it can, report how the leftover's
// shares are protected then, and change nothing without asking me.").
//
// The route: the order sync closes an entry's record when its positions read lacks the stock, the entry is final, and the fill is more
// than 10 s old (`goneForGood` in src/risk.ts, syncOrders). The fill's age is taken when the walk reaches the entry, not when the positions
// were read. So a positions read taken just BEFORE the fill (correct at that moment), followed by a walk that reaches the entry more than
// 10 s AFTER the fill (a slow lookup by id, or a slow walk), closes the record while every share is held. If the gate's cached view is
// still a read from before the fill (it may be up to 15 s old) and the live fill update did not reach it, the gate then sends a second
// entry on the stock, sized as if nothing were held. The worker's background view refresh (every 10 s with the live updates connected,
// 5 s without, skipped while the request budget is at its reserve) narrows that second half; these tests do not run it.
// How a closed record's shares are protected then (groups 1, rounds 1 and 2, from the code): their own bracket at Alpaca while it is intact;
// once Alpaca cancels the stop at a take-profit's partial fill, only the take-profit's working rest (it sells on a rise only, no protection
// on a fall); otherwise only the whole-account sales: the mid-day close-outs on days they run, the afternoon load window's close-out on days
// it runs, the 2:45 PM close-out, the emergency close-out near the close, the daily loss stop, and Michael's `flatten`. Michael's `stop`
// blocks new entries (so no second entry) but sells nothing: the shares then wait for the 2:45 PM close-out or a `flatten`. The order sync,
// the fast sale for lost exits, the stop-cancel follow-ups and the carried checks all pass over a closed record.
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
  test(`OPEN ROUTE (${how}): the sync closes E1's record while Alpaca holds all 20 shares, and the gate, its view still from before the fill and no live fill applied, sends a second full-size entry`, async () => {
    const { s, e1 } = await route(how);
    assert.equal(s.broker.positions.find((p) => p.symbol === "AAA")?.qty, 20, "Alpaca holds all 20 shares");
    assert.ok((await s.store.getOrder(e1.clientOrderId))!.closedAt, "E1's record is closed while its shares are held");
    assert.ok(s.view.fastAgeMs() < 15_000, "the gate's view is the read made before the fill, under its 15 s limit");
    const r2 = await s.gate.enter(s.signal("AAA"));
    assert.equal(r2.status, "sent", "the second entry goes out");
    assert.equal(s.broker.count("submitEntry"), 2);
    const e2 = (await s.store.listOrders(D)).find((o) => o.clientOrderId !== e1.clientOrderId)!;
    assert.equal(e2.qty, 20, "sized at the full largest position, as if AAA were not held");
  });
}

test("the route's second half needs the stale view: with the live fill applied to the view (position_qty 20), the gate refuses", async () => {
  const { s } = await route("lookup");
  s.view.setPositionFromUpdate("AAA", 20, 50);
  const r2 = await s.gate.enter(s.signal("AAA"));
  assert.equal(r2.status, "refused");
  assert.equal((r2 as { reason: string }).reason, "already holding this symbol");
  assert.equal(s.broker.count("submitEntry"), 1);
});

test("the route's second half needs the stale view: a view read after the fill shows AAA held, and the gate refuses", async () => {
  const { s } = await route("lookup");
  s.view.invalidate();
  const r2 = await s.gate.enter(s.signal("AAA"));
  assert.equal(r2.status, "refused");
  assert.equal((r2 as { reason: string }).reason, "already holding this symbol");
});

// After the route: E1 (closed record, 20 shares) and E2 (open, 20 shares) both on AAA; Alpaca holds 40.
async function afterRoute() {
  const { s, e1, filled } = await route("lookup");
  await s.gate.enter(s.signal("AAA"));
  await s.gate.settled();
  const e2 = (await s.store.listOrders(D)).find((o) => o.clientOrderId !== e1.clientOrderId)!;
  s.broker.findOrderByClientId = async (id: string) => s.broker.orders.find((o) => o.clientOrderId === id) ?? null;
  s.broker.sellsStick = true; // a sale is accepted but the shares stay until it fills: the test only counts what is sent
  s.clock.ms += 30_000;
  const e2Order = (stop: "new" | "canceled") => order({ id: e2.alpacaOrderId!, clientOrderId: e2.clientOrderId, symbol: "AAA", status: "filled", qty: 20, filledQty: 20, filledAvgPrice: 50, filledAt: new Date(s.clock.ms - 20_000).toISOString(), legs: [order({ id: "e2-tp", side: "sell", type: "limit", limitPrice: 50.13, qty: 20, status: "new" }), order({ id: "e2-stop", side: "sell", type: "stop", stopPrice: 49.25, qty: 20, status: stop })] });
  // E1's take-profit sold 8 and is still working; Alpaca cancelled E1's stop at that partial fill: 12 of E1's shares have no stop.
  const e1Leftover = { ...filled, legs: [order({ id: "e1-tp", side: "sell", type: "limit", limitPrice: 50.13, qty: 20, filledQty: 8, status: "partially_filled" }), order({ id: "e1-stop", side: "sell", type: "stop", stopPrice: 49.25, qty: 20, status: "canceled" })] };
  s.broker.positions = [AAA(32)];
  return { s, e1, e2, e2Order, e1Leftover };
}

test("OPEN ROUTE: after it, E1's 12 shares left without a stop (its take-profit partly filled, its stop cancelled) get no sale, no fresh stop and no alert from the order sync, while E2 is intact", async () => {
  const w = await afterRoute();
  w.s.broker.orders = [w.e1Leftover, w.e2Order("new")];
  const sellsBefore = w.s.broker.count("submitSell");
  const r = await syncOrders({ ...w.s.deps }, (await w.s.store.getDay(D))!, { protect: true });
  assert.deepEqual(r.unprotected, [], "nothing is reported unprotected");
  assert.equal(w.s.broker.count("submitSell"), sellsBefore, "nothing is sold and no fresh stop is placed");
  assert.equal(w.s.said.filter((m) => m.text.includes("AAA")).length, 0, "no alert names AAA");
  assert.equal((await w.s.store.getOrder(w.e2.clientOrderId))!.closedAt ?? null, null, "E2 is still watched");
});

test("E1's still-working take-profit leg (nested under E1 in Alpaca's order list) does not mute E2's own missing-exit check: with E2's stop cancelled, the sync sells E2's own 20 (OPEN ROUTE: E1's 12 still not acted on)", async () => {
  const w = await afterRoute();
  w.s.broker.orders = [w.e1Leftover, w.e2Order("canceled")];
  const sellsBefore = w.s.broker.count("submitSell");
  const r = await syncOrders({ ...w.s.deps }, (await w.s.store.getDay(D))!, { protect: true });
  assert.ok(r.unprotected.includes("AAA") || w.s.broker.count("submitSell") > sellsBefore, "E2's lost stop is acted on");
  const sells = w.s.broker.calls.filter((c) => c.fn === "submitSell").slice(sellsBefore).map((c) => (c.args[0] as { qty: number }).qty);
  // OPEN ROUTE: the sale is E2's own 20 shares; E1's 12 (closed record) are still not acted on.
  assert.deepEqual(sells, [20], "E2's own shares only");
});
