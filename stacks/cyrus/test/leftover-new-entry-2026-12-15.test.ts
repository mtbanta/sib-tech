// Michael's answer to question 1 of 2026-12-15 (builds/build-c2-log.md, "New session: Michael's instructions (Tuesday 2026-12-15, morning), saved
// verbatim"; builds/c2-decisions-in-force.md, entry 191): "Every held share must stay watched and protected. Close the 2026-11-24 question only if
// you show from the code, with a test, that a new entry can't open on a stock while an older leftover of it is held."
// The 2026-11-24 question (PROJECT_STATE.md, Open Issues): "once a newer entry opens on a symbol, an older remainder's unprotected shares stop
// being watched." Tests only; no running code changes.
//
// What these tests pin. Only the order gate sends a buy (the structure test in gate.test.ts). The gate refuses an entry on a stock while
//   A. its cached view of the account shows the stock held ("already holding this symbol", limits.ts), or
//   B. the day's records hold an entry on the stock that is not closed ("an entry for this symbol is still working", gate.ts), or
//   C. any held stock has no order from today (a carried position: every entry is refused).
// A leftover (an entry's shares left after part of its take-profit filled and its stop was cancelled) keeps both A and B in place:
//   - the view loses the stock only on Alpaca's word: a positions read without it, a live fill whose `position_qty` is 0, or, when a live fill
//     carries no `position_qty`, the entry's own exits adding up to its whole fill;
//   - the record closes only when its own exits filled its whole fill (Alpaca's order record), or Alpaca's own positions list (read by the
//     sync itself, not the cached view) no longer shows the stock and the fill is more than 10 seconds old, or a live fill shows the stock
//     flat as above.
// CORRECTION (group 1 round 1, 2026-12-15): the 10 seconds are measured when the sync's walk reaches the entry, not when its positions read
// was taken. A read taken just before the fill, with a walk that reaches the entry more than 10 s after it, closes the record while every share
// is held, with Alpaca's records right; with the gate's view also from before the fill, a second entry can then go out. So these tests do
// NOT show that a new entry can never open beside a held leftover. That route is pinned, as current behaviour reported to Michael, in
// test/leftover-open-route-2026-12-15.test.ts, and the 2026-11-24 question stays open.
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
import { OrderUpdateHandler, type TradeUpdate } from "../src/order-stream.ts";
import { FakeBroker, order } from "./helpers.ts";

const D = "2026-11-02";
const T0 = Date.parse("2026-11-02T15:30:00Z"); // 10:30 New York, an hour into the session

async function setup() {
  const store = new MemoryStore();
  const broker = new FakeBroker();
  let nowMs = T0;
  const say = async () => true;
  const governor = new Governor(() => nowMs);
  const view = new BrokerView(broker, () => nowMs);
  const liquidator = new Liquidator({ broker, gate: new SellGate({ broker, say: say as any }), now: () => new Date(nowMs), sleep: async () => undefined });
  const deps = { broker, store, now: () => new Date(nowMs), say: say as any, liquidator };
  await ensureDay(deps, D);
  await store.updateDay(D, { status: "approved", decided: { position: true, loss: true, trades: true, cap: true }, phases: { request: "2026-11-01T22:10:00.000Z", armed: "2026-11-02T14:25:00.000Z" } });
  const gate = new OrderGate({ broker, store, view, governor, now: () => new Date(nowMs), say: say as any, note: () => undefined });
  const signal = (symbol = "AAA", price = 50): Signal => ({ symbol, price, tradeTime: new Date(nowMs - 5_000), stopPrice: Math.round(price * 0.985 * 100) / 100, takeProfitPrice: Math.round(price * 1.0025 * 100) / 100 });
  // Moves the clock on and drops the cached view, so the next entry reads Alpaca again (a fresh view).
  const later = (ms: number) => {
    nowMs += ms;
    view.invalidate();
  };
  const handler = new OrderUpdateHandler({
    getOrder: (id) => store.getOrder(id),
    closeOrder: (id, p) => store.updateOrder(id, p),
    dropPosition: (sym) => view.dropPosition(sym),
    setPosition: (sym, qty, price) => view.setPositionFromUpdate(sym, qty, price),
    now: () => nowMs,
  });
  return { store, broker, gate, deps, view, signal, later, handler, nowMs: () => nowMs };
}

// The first AAA entry, sent by the gate: 20 shares at 50 (the 1,000 dollar default largest position).
async function firstEntry(s: Awaited<ReturnType<typeof setup>>) {
  const r = await s.gate.enter(s.signal("AAA", 50));
  assert.equal(r.status, "sent");
  await s.gate.settled();
  const row = (await s.store.listOrders(D))[0]!;
  assert.equal(row.qty, 20);
  return row;
}

// Alpaca's view of a leftover: the entry filled 20, its take-profit sold 8 and is still working, its stop was cancelled (Alpaca cancels a bracket's
// stop at a take-profit's partial fill); 12 shares are held.
function leftoverAtAlpaca(s: Awaited<ReturnType<typeof setup>>, row: { alpacaOrderId: string | null; clientOrderId: string }, filledAgoMs = 60 * 60_000) {
  s.broker.positions = [{ symbol: "AAA", qty: 12, marketValue: 600, avgEntryPrice: 50, unrealizedPl: 0 }];
  s.broker.orders = [
    order({
      id: row.alpacaOrderId!,
      clientOrderId: row.clientOrderId,
      symbol: "AAA",
      status: "filled",
      qty: 20,
      filledQty: 20,
      filledAvgPrice: 50,
      filledAt: new Date(s.nowMs() - filledAgoMs).toISOString(),
      legs: [
        order({ id: "tp-1", side: "sell", type: "limit", limitPrice: 50.13, qty: 20, filledQty: 8, status: "partially_filled" }),
        order({ id: "stop-1", side: "sell", type: "stop", stopPrice: 49.25, qty: 20, status: "canceled" }),
      ],
    }),
  ];
}

const refusal = async (s: Awaited<ReturnType<typeof setup>>, symbol = "AAA") => {
  const r = await s.gate.enter(s.signal(symbol, 50));
  return r.status === "refused" ? (r as { reason: string }).reason : r.status;
};

test("a leftover keeps its record open in the order sync, however old its fill: its own exits sold 8 of 20 and Alpaca still lists the stock", async () => {
  const s = await setup();
  const row = await firstEntry(s);
  leftoverAtAlpaca(s, row);
  // Protection off: this test is about the record only (with it on, the sync would sell the 12 shares as a missing exit, as gate.test.ts pins).
  await syncOrders({ ...s.deps }, (await s.store.getDay(D))!, { protect: false });
  const after = (await s.store.getOrder(row.clientOrderId))!;
  assert.equal(after.status, "filled");
  assert.equal(after.closedAt ?? null, null, "the leftover's record stays open (not closed by its age, its partial exit or its cancelled stop)");
  assert.equal(s.broker.count("submitSell"), 0);
});

test("a new entry on the stock is refused while the leftover is held: by the view (A), by the open record (B) when the view has lost the stock, and by the view alone when the record is closed", async () => {
  const s = await setup();
  const row = await firstEntry(s);
  leftoverAtAlpaca(s, row);
  await syncOrders({ ...s.deps }, (await s.store.getDay(D))!, { protect: false });
  s.later(1_000);

  // A and B both in place: the view (read fresh from Alpaca) shows 12 AAA, and the record is open.
  assert.equal(await refusal(s), "already holding this symbol");

  // B alone: the view loses AAA (as a wrong or early live update would make it), the record is still open.
  s.view.dropPosition("AAA");
  assert.equal(await refusal(s), "an entry for this symbol is still working");

  // A alone: the record is closed (as a wrong close would make it), but a fresh read of Alpaca still lists the 12 shares.
  await s.store.updateOrder(row.clientOrderId, { closedAt: new Date(s.nowMs()).toISOString() });
  s.later(1_000);
  assert.equal(await refusal(s), "already holding this symbol");

  assert.equal(s.broker.count("submitEntry"), 1, "only the first entry was ever sent");
});

test("only when both are gone, the record closed and Alpaca's own list without the stock, does a new entry go out (the control)", async () => {
  const s = await setup();
  const row = await firstEntry(s);
  leftoverAtAlpaca(s, row);
  await syncOrders({ ...s.deps }, (await s.store.getDay(D))!, { protect: false });
  // The 12 shares are sold (by the missing-exit check, a stop or a close-out); Alpaca's list no longer shows AAA.
  s.broker.positions = [];
  s.later(1_000);
  // The record is still open, so the entry still waits, though the view shows nothing.
  assert.equal(await refusal(s), "an entry for this symbol is still working");
  // The sync reads Alpaca's positions itself: AAA is gone and the fill is more than 10 seconds old, so the record closes.
  await syncOrders({ ...s.deps }, (await s.store.getDay(D))!, { protect: false });
  assert.ok((await s.store.getOrder(row.clientOrderId))!.closedAt, "closed once Alpaca's own list is without the stock");
  s.later(1_000);
  const r = await s.gate.enter(s.signal("AAA", 50));
  assert.equal(r.status, "sent");
  assert.equal(s.broker.count("submitEntry"), 2);
});

test("a held stock with no order from today (a leftover carried from an earlier day) refuses every entry, its own stock and any other (C)", async () => {
  const s = await setup();
  s.broker.positions = [{ symbol: "AAA", qty: 12, marketValue: 600, avgEntryPrice: 50, unrealizedPl: 0 }];
  for (const sym of ["AAA", "BBB"]) assert.equal(await refusal(s, sym), "a held position has no order from today (AAA), so it is carried over: no entry", sym);
  assert.equal(s.broker.count("submitEntry"), 0);
});

// The live order updates (order-stream.ts), wired to the same view the gate reads.
const buyFill = (clientOrderId: string, atMs: number): TradeUpdate => ({ event: "fill", order: order({ id: "entry-1", clientOrderId, symbol: "AAA", side: "buy", status: "filled", qty: 20, filledQty: 20, filledAvgPrice: 50, groupId: "g1" }), positionQty: 20, atMs });
const tpPartial = (positionQty: number | null, atMs: number): TradeUpdate => ({ event: "partial_fill", order: order({ id: "tp-1", clientOrderId: "tp-uuid", symbol: "AAA", side: "sell", type: "limit", status: "partially_filled", qty: 20, filledQty: 8, filledAvgPrice: 50.13, groupId: "g1" }), positionQty, atMs });
const stopCancelled = (atMs: number): TradeUpdate => ({ event: "canceled", order: order({ id: "stop-1", clientOrderId: "stop-uuid", symbol: "AAA", side: "sell", type: "stop", stopPrice: 49.25, status: "canceled", qty: 20, filledQty: 0, groupId: "g1" }), positionQty: null, atMs });

for (const positionQty of [12, null]) {
  test(`live updates: a take-profit's partial fill (position_qty ${positionQty === null ? "not given" : positionQty}) and the stop's cancel leave the stock held in the view and the record open, so a new entry is refused`, async () => {
    const s = await setup();
    const row = await firstEntry(s);
    s.broker.positions = [{ symbol: "AAA", qty: 20, marketValue: 1000, avgEntryPrice: 50, unrealizedPl: 0 }];
    s.later(1_000);
    await s.view.refreshFast();
    await s.handler.handle(buyFill(row.clientOrderId, s.nowMs()));
    await s.handler.handle(tpPartial(positionQty, s.nowMs()));
    await s.handler.handle(stopCancelled(s.nowMs()));
    const held = s.view.cachedPositions()!.find((p) => p.symbol === "AAA");
    assert.equal(held?.qty, positionQty ?? 20, "the view keeps the stock: Alpaca's own count when given, else the last known count");
    assert.equal((await s.store.getOrder(row.clientOrderId))!.closedAt ?? null, null, "the record stays open");
    assert.equal(await refusal(s), "already holding this symbol");
    assert.equal(s.broker.count("submitEntry"), 1);
  });
}

test("live updates: selling the leftover frees the view only on Alpaca's word (position_qty 0), and the record of an exit sold outside its own bracket waits for the sync, so the entry still waits", async () => {
  const s = await setup();
  const row = await firstEntry(s);
  s.broker.positions = [{ symbol: "AAA", qty: 20, marketValue: 1000, avgEntryPrice: 50, unrealizedPl: 0 }];
  s.later(1_000);
  await s.view.refreshFast();
  await s.handler.handle(buyFill(row.clientOrderId, s.nowMs()));
  await s.handler.handle(tpPartial(12, s.nowMs()));
  await s.handler.handle(stopCancelled(s.nowMs()));
  // The stack's own sale of the 12 (not in the bracket's group) fills; Alpaca says the stock is now 0 shares.
  const sale: TradeUpdate = { event: "fill", order: order({ id: "sale-1", clientOrderId: "cyrus-x-AAA-1", symbol: "AAA", side: "sell", type: "market", status: "filled", qty: 12, filledQty: 12, filledAvgPrice: 49.9 }), positionQty: 0, atMs: s.nowMs() };
  await s.handler.handle(sale);
  assert.equal(s.view.cachedPositions()!.some((p) => p.symbol === "AAA"), false, "Alpaca's 0 frees the view");
  assert.equal((await s.store.getOrder(row.clientOrderId))!.closedAt ?? null, null, "a sale outside the bracket does not close the record");
  assert.equal(await refusal(s), "an entry for this symbol is still working");
  assert.equal(s.broker.count("submitEntry"), 1);
});
