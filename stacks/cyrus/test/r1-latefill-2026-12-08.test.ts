// R1's late fills (Michael's item of 2026-12-08, word for word: "R1 records a fill that arrives after the fill wait ends (records only). The
// 1.3-second margin stays as is. Group 2."). At the 10:30 close-out of 2026-12-08 EQH's R1 order sold 1 share 83 ms after the fill wait ended
// and its `r1_replace` row stored no fill. Each fill of R1's order heard after the fill wait ended is now one `r1_late_fill` row.
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { MOVE_FILL_WAIT_MS, MOVE_PRICE_ALL_AT_FLOOR, MoveWatch, R1_LATE_ROWS_MAX, R1_LATE_WATCHED, R1_LATE_WINDOW_MS, R1_MIN_LEFT_MS, type R1Row } from "../src/moved-take-profit.ts";
import { STORED_INFO_EVENTS } from "../src/run-log.ts";
import type { Order } from "../src/alpaca-trading.ts";
import { D, partialScenario, r1World, type R1World } from "./r1-sim.ts";

// P-all (Michael's item 1 of 2026-12-08) is switched off for each test of this file and back on after it (CC's decision of 2026-12-08, as
// in the other R1 files): these tests drive R1, which acts only on a move priced above the floor; under P-all every move is at the floor.
beforeEach(() => {
  MOVE_PRICE_ALL_AT_FLOOR.on = false;
});
afterEach(() => {
  MOVE_PRICE_ALL_AT_FLOOR.on = true;
});

const KEY = `${D}|close-out`;
const rows = (w: R1World) => w.logs.filter((l) => l.e === "r1_replace").map((l) => l.d as unknown as R1Row);
const late = (w: R1World) => w.logs.filter((l) => l.e === "r1_late_fill").map((l) => l.d);
async function sale(w: R1World) {
  const r = await w.liquidator.flatten({ reason: "close-out", tradeDate: D, r1: { key: KEY } });
  w.sim.advance(5_000);
  return r;
}
const legById = (w: R1World, id: string): Order => w.sim.orders.flatMap((o) => o.legs).find((l) => l.id === id)!;

test("the bounds: the 1.3-second margin is unchanged; a watch lasts 60 s after its fill wait, at most 10 rows, at most 64 watches; the row is stored", () => {
  assert.equal(R1_MIN_LEFT_MS, 1_300);
  assert.equal(R1_LATE_WINDOW_MS, 60_000);
  assert.equal(R1_LATE_ROWS_MAX, 10);
  assert.equal(R1_LATE_WATCHED, 64);
  assert.ok(STORED_INFO_EVENTS.has("r1_late_fill"));
});

test("a fill of R1's order after the fill wait (here after the row is written and after the next move phase's reset) is recorded with its time, shares, price and that it was R1's order", async () => {
  const w = r1World({ waitEvent: true });
  const { t0 } = await partialScenario(w, [{ atMs: 200, qty: 6 }], { price: 19.93 }); // under the floor: R1's order rests
  // The cancel of every order at the fill wait's end: Alpaca's answer for R1's order is late here, so its update is not heard during the sale
  // (the stream's messages for it come afterwards, below).
  const realEvent = w.sim.onOrderEvent;
  let heldBack = 0;
  w.sim.onOrderEvent = (event, ord, atMs) => {
    const g = w.sim.replaceCalls[1]; // R1's request: its order replaces the move
    if (g && ord.replaces === g.id) return void heldBack++; // held back: delivered by hand after the sale
    realEvent?.(event, ord, atMs);
  };
  await sale(w);
  const r1Id = w.sim.orders.flatMap((o) => o.legs).find((l) => l.replaces === w.sim.replaceCalls[1]!.id)!.id;
  assert.ok(heldBack > 0);
  const row = rows(w)[0]!;
  assert.equal(row.result, "accepted");
  assert.equal(row.newId, r1Id);
  assert.equal(row.filledByR1, null, "the r1_replace row heard no fill of R1's order, as on 2026-12-08");
  assert.equal(late(w).length, 0);
  // The next sale's move phase forgets the moves (reset); the late watch is kept apart.
  w.watch.reset();
  const endMs = row.fillWaitEndsAtMs;
  assert.equal(endMs - t0, MOVE_FILL_WAIT_MS);
  const r1 = legById(w, r1Id);
  const atMs = endMs + 83;
  w.watch.onUpdate({ event: "partial_fill", order: { ...r1, filledQty: 7, status: "partially_filled" }, positionQty: 3, atMs, price: 19.94, fillQty: 1 });
  w.watch.onUpdate({ event: "canceled", order: { ...r1, filledQty: 7, status: "canceled" }, positionQty: null, atMs: atMs + 20 });
  const l = late(w);
  assert.equal(l.length, 1, "one row for the one fill; the cancel that followed adds none (no further shares)");
  const x = l[0]!;
  assert.deepEqual([x.symbol, x.key, x.orderId, x.moveId, x.byR1, x.matchedBy, x.event, x.fillQty, x.price, x.orderFilledQty, x.qty, x.completesMove, x.r1ReplaceRowWritten], ["AAA", KEY, r1Id, row.moveId, true, "id", "partial_fill", 1, 19.94, 7, 10, false, true]);
  assert.equal(x.alpacaAt, new Date(atMs).toISOString());
  assert.equal(x.alpacaMsAfterFillWaitEnd, 83);
  assert.ok((x.msAfterFillWaitEnd as number) >= 0);
  assert.equal(w.watch.lateWatched(), 0, "the cancel ended the watch");
});

test("the EQH shape: R1's piece heard 83 ms after the fill wait ended, while the sale is still running (before its r1_replace row is written): one late row, and the r1_replace row still shows no completion by R1", async () => {
  const w = r1World({ waitEvent: true });
  const { t0 } = await partialScenario(w, [{ atMs: 200, qty: 6 }], { price: 19.93 }); // under the floor: R1's order rests
  const realEvent = w.sim.onOrderEvent;
  w.sim.onOrderEvent = (event, ord, atMs) => {
    const g = w.sim.replaceCalls[1];
    if (g && ord.replaces === g.id) return; // R1's own updates: only the one handed over below is heard
    realEvent?.(event, ord, atMs);
  };
  const end = t0 + MOVE_FILL_WAIT_MS;
  w.sim.plan.push({
    at: end + 83,
    run: () => {
      const r1 = w.sim.orders.flatMap((o) => o.legs).find((l) => l.replaces === w.sim.replaceCalls[1]?.id);
      if (r1) w.watch.onUpdate({ event: "partial_fill", order: { ...r1, filledQty: 7, status: "partially_filled" }, positionQty: 3, atMs: end + 83, price: 19.94, fillQty: 1 });
    },
  });
  await sale(w);
  const l = late(w);
  assert.equal(l.length, 1);
  assert.deepEqual([l[0]!.event, l[0]!.fillQty, l[0]!.byR1, l[0]!.msAfterFillWaitEnd, l[0]!.r1ReplaceRowWritten], ["partial_fill", 1, true, 83, false]);
  const row = rows(w)[0]!;
  assert.deepEqual([row.result, row.filledByR1, row.filledAtMs, row.filledQtyAtEnd], ["accepted", null, null, 7], "a piece that does not complete the move leaves filledByR1 null; filledQtyAtEnd counts it");
});

test("a fill of R1's order before the fill wait ends is recorded as today (the r1_replace row) and gives no late row", async () => {
  const w = r1World({ waitEvent: true });
  await partialScenario(w, [{ atMs: 200, qty: 6 }]); // the market at 19.96: R1's order at 19.94 fills at once
  await sale(w);
  const row = rows(w)[0]!;
  assert.deepEqual([row.result, row.filledByR1, row.filledQtyAtEnd], ["accepted", true, 10]);
  assert.equal(late(w).length, 0);
  assert.equal(w.watch.lateWatched(), 0, "its final fill ended the watch");
});

test("no fill of R1's order: no late row (the cancel of every order ends the watch with no shares)", async () => {
  const w = r1World({ waitEvent: true });
  await partialScenario(w, [{ atMs: 200, qty: 6 }], { price: 19.93 });
  await sale(w);
  assert.equal(rows(w)[0]!.result, "accepted");
  assert.equal(late(w).length, 0);
  assert.equal(w.watch.lateWatched(), 0);
});

test("a refused R1 has no watch; an R1 refused before its answer adds nothing later", async () => {
  const w = r1World({ waitEvent: true });
  w.sim.how = ({ n }) => (n === 1 ? { status: 422, body: '{"message":"refused (test)"}' } : undefined);
  await partialScenario(w, [{ atMs: 200, qty: 6 }], { price: 19.93 });
  await sale(w);
  assert.equal(rows(w)[0]!.result, "refused");
  assert.equal(w.watch.lateWatched(), 0);
  assert.equal(late(w).length, 0);
});

// ------------------------------------------------------------------ the watch itself ------------------------------------------------------------------
function order(o: Partial<Order> & { id: string }): Order {
  return { clientOrderId: "", symbol: "EQH", side: "sell", qty: 10, filledQty: 0, filledAvgPrice: null, status: "new", orderClass: "bracket", type: "limit", stopPrice: null, limitPrice: 40.02, createdAt: null, filledAt: null, legs: [], ...o };
}
function watchWorld() {
  let now = 1_000_000;
  const w = new MoveWatch(() => now);
  const out: Array<Record<string, unknown>> = [];
  const add = (o: { moveId?: string; clientId?: string | null; r1Id?: string | null; endsAt?: number; lastQty?: number } = {}) =>
    w.watchR1Late({ reason: "close-out", key: KEY, symbol: "EQH", groupId: "g1", moveId: o.moveId ?? "m1", clientId: o.clientId ?? null, r1Id: o.r1Id ?? null, qty: 10, fillWaitEndsAtMs: o.endsAt ?? now, lastQty: o.lastQty ?? 6, emit: (f) => void out.push(f) });
  return { w, out, add, at: (ms: number) => void (now = ms), get now() { return now; } };
}

test("the watch: R1's order found before its answer by its client id, or (an unclear answer) as the order replacing the move; a fill before the wait's end is not late", () => {
  const x = watchWorld();
  x.add({ clientId: "cyrus-m-r", endsAt: x.now + 500 });
  x.w.onUpdate({ event: "partial_fill", order: order({ id: "r1", clientOrderId: "cyrus-m-r", filledQty: 7 }), positionQty: null, atMs: null, fillQty: 1 });
  assert.equal(x.out.length, 0, "before the fill wait's end: today's record");
  x.at(x.now + 600);
  x.w.onUpdate({ event: "partial_fill", order: order({ id: "r1", clientOrderId: "cyrus-m-r", filledQty: 8 }), positionQty: null, atMs: null, fillQty: 1 });
  assert.deepEqual(x.out.map((r) => [r.orderId, r.matchedBy, r.fillQty, r.alpacaAt, r.alpacaMsAfterFillWaitEnd, r.msAfterFillWaitEnd]), [["r1", "id", 1, null, null, 100]]);
  const y = watchWorld();
  y.add({ endsAt: y.now - 10 });
  y.w.onUpdate({ event: "fill", order: order({ id: "other", replaces: "zzz", filledQty: 10 }), positionQty: null, atMs: null, fillQty: 4 });
  assert.equal(y.out.length, 0, "another order is not R1's");
  y.w.onUpdate({ event: "fill", order: order({ id: "r1b", replaces: "m1", filledQty: 10, status: "filled" }), positionQty: null, atMs: null, fillQty: 4 });
  assert.deepEqual(y.out.map((r) => [r.orderId, r.matchedBy, r.fillQty, r.completesMove]), [["r1b", "replaces", 4, true]]);
  assert.equal(y.w.lateWatched(), 0, "the final fill ended it");
});

test("the watch: a cancel whose filled count rose (the fill's own update missed) is recorded with the shares from the count", () => {
  const x = watchWorld();
  x.add({ r1Id: "r1", endsAt: x.now - 1 });
  x.w.onUpdate({ event: "canceled", order: order({ id: "r1", filledQty: 7, status: "canceled" }), positionQty: null, atMs: null });
  assert.deepEqual(x.out.map((r) => [r.event, r.fillQty, r.price]), [["canceled", 1, null]]);
});

test("the bounds hold: nothing after 60 s from the fill wait's end; at most 10 rows a watch; at most 64 watches (the oldest dropped)", () => {
  const x = watchWorld();
  x.add({ r1Id: "r1", endsAt: x.now });
  x.at(x.now + R1_LATE_WINDOW_MS + 1);
  x.w.onUpdate({ event: "partial_fill", order: order({ id: "r1", filledQty: 7 }), positionQty: null, atMs: null, fillQty: 1 });
  assert.equal(x.out.length, 0);
  assert.equal(x.w.lateWatched(), 0);

  const y = watchWorld();
  y.add({ r1Id: "r1", endsAt: y.now, lastQty: 0 });
  for (let q = 1; q <= 15; q++) y.w.onUpdate({ event: "partial_fill", order: order({ id: "r1", qty: 100, filledQty: q }), positionQty: null, atMs: null, fillQty: 1 });
  assert.equal(y.out.length, R1_LATE_ROWS_MAX);
  assert.equal(y.w.lateWatched(), 0);

  const z = watchWorld();
  for (let i = 0; i < R1_LATE_WATCHED + 6; i++) z.add({ r1Id: `r${i}`, moveId: `m${i}`, endsAt: z.now });
  assert.equal(z.w.lateWatched(), R1_LATE_WATCHED);
  z.w.onUpdate({ event: "partial_fill", order: order({ id: "r0", filledQty: 7 }), positionQty: null, atMs: null, fillQty: 1 });
  assert.equal(z.out.length, 0, "the oldest was dropped");
  z.w.onUpdate({ event: "partial_fill", order: order({ id: `r${R1_LATE_WATCHED + 5}`, filledQty: 7 }), positionQty: null, atMs: null, fillQty: 1 });
  assert.equal(z.out.length, 1);
});

test("a record never breaks the moves' own record: an emit that throws changes nothing the move watch keeps", () => {
  let now = 5_000;
  const w = new MoveWatch(() => now);
  w.watchR1Late({ reason: "close-out", key: KEY, symbol: "EQH", groupId: "g1", moveId: "m1", clientId: null, r1Id: "r1", qty: 10, fillWaitEndsAtMs: 0, lastQty: 6, emit: () => {
    throw new Error("boom");
  } });
  w.expect("g2", "tp2", 5);
  assert.doesNotThrow(() => w.onUpdate({ event: "partial_fill", order: order({ id: "r1", filledQty: 7 }), positionQty: null, atMs: null, fillQty: 1 }));
  w.onUpdate({ event: "fill", order: order({ id: "n2", groupId: "g2", qty: 5, filledQty: 5, limitPrice: 10 }), positionQty: null, atMs: 4_000 });
  assert.equal(w.seen("g2").filledAtMs, 4_000, "the move's own record goes on as before");
  now++;
});
