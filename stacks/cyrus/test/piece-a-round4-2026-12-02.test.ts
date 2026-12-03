// Piece a of the night build of 2026-12-02, round 4 (Michael's decision of 2026-12-02, about 9:05 PM CT: "a replayed report reads "not known",
// logging only"): `trail_stop_cancelled_at_partial_take_profit.cancelledBy` reads "Alpaca" only for a cancel report handled on its first
// arrival from the live updates, at that moment. A report the trail held and handed on later (its replay after a raise counted in force was
// found rejected, by a live update or by a read; or after a raise in flight settled or its wait ended), or a second report of the same order,
// reads "not known". Logging only: no request, order, decision or timing changes. Every test ends on its own (the rigs' own clocks).
import { test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { OrderUpdateHandler, STOP_CANCELS_KEPT, type TradeUpdate } from "../src/order-stream.ts";
import { stopCancelledBy } from "../src/worker.ts";
import type { Order } from "../src/alpaca-trading.ts";
import { settle } from "./rig.ts";
import { trailRig } from "./trail-rig.ts";

const test = (name: string, fn: () => void | Promise<void>): void => void nodeTest(name, { timeout: 120_000 }, fn);

type Rig = Awaited<ReturnType<typeof trailRig>>;
const ROW = "trail_stop_cancelled_at_partial_take_profit";

// Every field of the row but `cancelledBy` is what makes "Alpaca" possible (exactly one row, `ours` false, Alpaca's clock, 0 to 10 ms after the
// piece), so each test below checks those first: `cancelledBy` is then the only field the round 4 rule decides.
function onlyRow(w: Rig, msAfterPiece: number): Record<string, any> {
  const rows = w.rows(ROW);
  assert.equal(rows.length, 1, JSON.stringify(rows));
  const row = rows[0];
  assert.deepEqual([row.symbol, row.ours, row.cancelAtClock, row.msAfterPiece], ["AAA", false, "Alpaca", msAfterPiece], JSON.stringify(row));
  return row;
}

// The round 3 probe (group 2's `revert-replay.test.ts`, copied in "Handoff before Michael's restart (Wednesday 2026-12-02, about 9:30 PM CT)"),
// ported with the repo's own rigs. On `b38585e` it printed `cancelledBy` "Alpaca"; it must now read "not known".
test("round 3 probe: a cancel report held after a raise counted in force, replayed when a live update shows the raise rejected about 6 s later, reads not known", async () => {
  const w = await trailRig({ midday: false });
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  w.sim.pendingReplaceMs = 1;
  await w.prints("AAA", 101);
  await w.go(100, 100);
  assert.equal(w.rows("stop_raise")[0]?.outcome, "in force", JSON.stringify(w.rows("stop_raise")));
  const e = w.entry(id);
  const nu = e.legs.find((l) => l.type === "stop")!;
  const oldId = w.sim.replaceLog[0]!.id;
  const old = { ...structuredClone(nu), id: oldId, replaces: null, stopPrice: 99, status: "canceled", clientOrderId: "alpaca-old" } as Order;
  // a take-profit piece, then Alpaca's cancel of the OLD stop 3 ms later (the raise already counted in force)
  const s: any = w.sim;
  const tp = e.legs.find((l) => l.type === "limit")!;
  tp.filledQty += 3;
  tp.filledAvgPrice = 120;
  tp.status = "partially_filled";
  s.removeShares("AAA", 3, 120);
  const pieceAt = w.sim.simMs;
  s.onOrderEvent("partial_fill", structuredClone(tp), pieceAt);
  s.onOrderEvent("canceled", structuredClone(old), pieceAt + 3);
  await settle();
  assert.equal(w.rows(ROW).length, 0, "held by the trail: no row on arrival");
  // a whole-account sale owns selling at the cancel's time, then ends
  const wk: any = w.r.worker;
  wk.middayOwnsSelling = true;
  await w.go(1_000, 100);
  wk.middayOwnsSelling = false;
  await w.go(5_000, 500);
  e.legs = [tp, old, { ...nu, status: "rejected" }];
  const revertAt = w.sim.simMs;
  s.onOrderEvent("rejected", { ...structuredClone(nu), status: "rejected" }, revertAt);
  await settle();
  assert.equal(w.rows("stop_raise_reverted").length, 1, JSON.stringify(w.rows("stop_raise_reverted")));
  assert.ok(revertAt - pieceAt - 3 >= 5_900, `replayed about 6 s after the cancel (${revertAt - pieceAt - 3} ms)`);
  assert.equal(onlyRow(w, 3).cancelledBy, "not known");
});

// The same hold, the revert found by a read (the order sync's list, `Trail.learn`) instead of a live update.
test("a cancel report held after a raise counted in force, replayed when the order sync's read shows the raise rejected, reads not known", async () => {
  const w = await trailRig({ midday: false });
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  w.sim.pendingReplaceMs = 1;
  await w.prints("AAA", 101);
  await w.go(100, 100);
  assert.equal(w.rows("stop_raise")[0]?.outcome, "in force", JSON.stringify(w.rows("stop_raise")));
  const e = w.entry(id);
  const nu = e.legs.find((l) => l.type === "stop")!;
  const oldId = w.sim.replaceLog[0]!.id;
  const old = { ...structuredClone(nu), id: oldId, replaces: null, stopPrice: 99, status: "canceled", clientOrderId: "alpaca-old" } as Order;
  const s: any = w.sim;
  const tp = e.legs.find((l) => l.type === "limit")!;
  tp.filledQty += 3;
  tp.filledAvgPrice = 120;
  tp.status = "partially_filled";
  s.removeShares("AAA", 3, 120);
  const pieceAt = w.sim.simMs;
  s.onOrderEvent("partial_fill", structuredClone(tp), pieceAt);
  s.onOrderEvent("canceled", structuredClone(old), pieceAt + 3);
  await settle();
  assert.equal(w.rows(ROW).length, 0, "held by the trail: no row on arrival");
  // Alpaca's records now show the raise rejected; no live update says so: the next order reads find it.
  nu.status = "rejected";
  e.legs = [tp, old, nu];
  await w.go(20_000, 500);
  const reverted = w.rows("stop_raise_reverted");
  assert.equal(reverted.length, 1, JSON.stringify(reverted));
  assert.notEqual(reverted[0].by, "live update", JSON.stringify(reverted[0]));
  assert.equal(onlyRow(w, 3).cancelledBy, "not known");
});

// A raise in flight (the replacement still pending at Alpaca): the old stop's cancel report arrives before the piece (so no piece has been seen
// and the trail holds it, `guarded` false), with Alpaca's cancel time 3 ms after the piece's.
async function heldDuringRaise(): Promise<{ w: Rig; id: string }> {
  const w = await trailRig({ midday: false });
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  w.sim.pendingReplaceMs = 60_000;
  await w.prints("AAA", 101);
  await w.go(100, 100);
  assert.equal(w.rows("stop_raise").length, 0, "the raise has not settled");
  const e = w.entry(id);
  const oldStop = e.legs.find((l) => l.type === "stop")!;
  assert.equal(oldStop.status, "pending_replace");
  const s: any = w.sim;
  const tp = e.legs.find((l) => l.type === "limit")!;
  tp.filledQty += 3;
  tp.filledAvgPrice = 120;
  tp.status = "partially_filled";
  s.removeShares("AAA", 3, 120);
  const pieceAt = w.sim.simMs;
  s.onOrderEvent("canceled", { ...structuredClone(oldStop), status: "canceled" }, pieceAt + 3);
  await settle();
  s.onOrderEvent("partial_fill", structuredClone(tp), pieceAt);
  await settle();
  assert.equal(w.rows(ROW).length, 0, "held by the trail: no row on arrival");
  return { w, id };
}

test("a cancel report held while a raise is in flight, handed on when the raise settles refused, reads not known", async () => {
  const { w, id } = await heldDuringRaise();
  const oldStop = w.entry(id).legs.find((l) => l.type === "stop")!;
  (w.sim as any).onOrderEvent("replace_rejected", structuredClone(oldStop), w.sim.simMs);
  await settle();
  assert.equal(w.rows("stop_raise")[0]?.outcome, "refused", JSON.stringify(w.rows("stop_raise")));
  const waits = w.rows("stop_raise_wait").filter((x) => x.where === "cancel report");
  assert.equal(waits.length, 1, JSON.stringify(waits));
  assert.equal(onlyRow(w, 3).cancelledBy, "not known");
});

test("a cancel report held while a raise is in flight, handed on when the raise's one second ends unsettled, reads not known", async () => {
  const { w } = await heldDuringRaise();
  await w.go(1_200, 100);
  const waits = w.rows("stop_raise_wait").filter((x) => x.where === "cancel report");
  assert.equal(waits.length, 1, JSON.stringify(waits));
  assert.equal(waits[0].settled, false, JSON.stringify(waits[0]));
  assert.equal(onlyRow(w, 3).cancelledBy, "not known");
});

// The control: the same rig, the report handled on its first arrival, reads Alpaca; the same report delivered a second time reads not known.
test("a cancel report on its first arrival reads Alpaca; the same report delivered again (as after a reconnect) reads not known", async () => {
  const w = await trailRig({ midday: false });
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000, 1_000);
  const seen: TradeUpdate[] = [];
  const s: any = w.sim;
  const real = s.onOrderEvent;
  s.onOrderEvent = (event: string, o: Order, atMs: number) => {
    seen.push({ event, order: structuredClone(o), positionQty: null, atMs, price: o.filledAvgPrice, fillQty: null } as TradeUpdate);
    real(event, o, atMs);
  };
  w.sim.partialTakeProfitLive(id, 3, 120);
  await settle();
  const first = w.rows(ROW);
  assert.equal(first.length, 1, JSON.stringify(first));
  assert.deepEqual([first[0].ours, first[0].cancelAtClock, first[0].cancelledBy], [false, "Alpaca", "Alpaca"], JSON.stringify(first[0]));
  const cancel = seen.find((u) => u.event === "canceled" && u.order.type === "stop")!;
  assert.ok(cancel, "the stop's cancel was reported");
  await w.r.orderUpdate(structuredClone(cancel));
  await settle();
  const rows = w.rows(ROW);
  assert.equal(rows.length, 2, JSON.stringify(rows));
  assert.deepEqual([rows[1].ours, rows[1].cancelAtClock, rows[1].msAfterPiece, rows[1].cancelledBy], [false, "Alpaca", first[0].msAfterPiece, "not known"], JSON.stringify(rows[1]));
});

// The handler itself: `firstDelivery` is true only from `handle` on a stop cancel report's first arrival.
const order = (x: Partial<Order>): Order =>
  ({ id: "x", clientOrderId: "x", symbol: "AAA", side: "sell", type: "limit", qty: 10, filledQty: 0, filledAvgPrice: null, limitPrice: null, stopPrice: null, status: "new", groupId: "g1", legs: [], replaces: null, orderClass: "bracket", createdAt: null, ...x }) as Order;
const upd = (event: string, o: Order, atMs: number): TradeUpdate => ({ event, order: o, positionQty: null, atMs, price: o.filledAvgPrice, fillQty: null }) as TradeUpdate;
function handler(held: (u: TradeUpdate) => boolean = () => false) {
  const seen: Array<{ firstDelivery?: boolean }> = [];
  const h = new OrderUpdateHandler({ getOrder: async () => null, closeOrder: async () => undefined, dropPosition: () => undefined, onStopCancelled: (i) => void seen.push(i), heldByTrail: held, now: () => 0 });
  return { h, seen };
}
const entryFill = upd("fill", order({ id: "e1", clientOrderId: "cyrus-2026-11-02-AAA-1", side: "buy", type: "market", filledQty: 10, filledAvgPrice: 100, status: "filled" }), 1);
const piece = upd("partial_fill", order({ id: "tp1", clientOrderId: "tp1", filledQty: 3, filledAvgPrice: 120, limitPrice: 120, status: "partially_filled" }), 1_000);
const stopCancel = () => upd("canceled", order({ id: "sl1", clientOrderId: "sl1", type: "stop", stopPrice: 99, status: "canceled" }), 1_003);

test("handler: a stop cancel report through `handle` on its first arrival is a first delivery; through `apply` alone (the trail's replay) it is not", async () => {
  const a = handler();
  await a.h.handle(entryFill);
  await a.h.handle(piece);
  await a.h.handle(stopCancel());
  assert.deepEqual(a.seen.map((x) => x.firstDelivery), [true]);
  const b = handler();
  await b.h.handle(entryFill);
  await b.h.handle(piece);
  await b.h.apply(stopCancel());
  assert.deepEqual(b.seen.map((x) => x.firstDelivery), [false]);
});

test("handler: a report the trail held is marked on arrival, so its later hand-on, and any second arrival, is not a first delivery", async () => {
  let hold = true;
  const a = handler((u) => hold && u.event === "canceled");
  await a.h.handle(entryFill);
  await a.h.handle(piece);
  const u = stopCancel();
  await a.h.handle(u);
  assert.equal(a.seen.length, 0, "held: nothing reported on arrival");
  hold = false;
  await a.h.apply(u); // the trail hands it on (Trail.tellOn or Trail.revert, via the worker's `replay`)
  await a.h.handle(stopCancel()); // the same order's cancel arriving again
  assert.deepEqual(a.seen.map((x) => x.firstDelivery), [false, false]);
});

test("handler: a report that arrived before the piece (no row then) and arrives again after it is not a first delivery", async () => {
  const a = handler();
  await a.h.handle(entryFill);
  await a.h.handle(stopCancel());
  assert.equal(a.seen.length, 0, "no piece yet: not a stop left without cover");
  await a.h.handle(piece);
  await a.h.handle(stopCancel());
  assert.deepEqual(a.seen.map((x) => x.firstDelivery), [false]);
});

test("handler: once STOP_CANCELS_KEPT order ids are kept, a new report is not a first delivery (nothing is forgotten and taken for new)", async () => {
  const a = handler();
  const kept: Set<string> = (a.h as any).stopCancelsReceived;
  for (let i = 0; i < STOP_CANCELS_KEPT; i++) kept.add(`old-${i}`);
  await a.h.handle(entryFill);
  await a.h.handle(piece);
  await a.h.handle(stopCancel());
  assert.deepEqual(a.seen.map((x) => x.firstDelivery), [false]);
  assert.equal(kept.size, STOP_CANCELS_KEPT);
});

test("stopCancelledBy: Alpaca only with `firstDelivery` true; false or missing reads not known", () => {
  const base = { ours: false, atFromAlpaca: true };
  assert.equal(stopCancelledBy(1_003, 1_000, { ...base, firstDelivery: true }).cancelledBy, "Alpaca");
  assert.equal(stopCancelledBy(1_003, 1_000, { ...base, firstDelivery: false }).cancelledBy, "not known");
  assert.equal(stopCancelledBy(1_003, 1_000, base).cancelledBy, "not known");
});

// The paths of the table (commit message of round 4): the hook has one caller, `apply`; `apply` has two callers, `handle` (which passes the flag)
// and the worker's `replay` for the trail (which does not); the trail calls `replay` from `revert` and `tellOn` only.
test("structure: the only routes to the stop-cancel hook are `handle` (first arrival) and the trail's replay (never a first delivery)", () => {
  const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  // Every source file of the worker (src/*.ts), so a new caller anywhere is caught.
  const files = readdirSync(new URL("../src/", import.meta.url)).filter((f) => f.endsWith(".ts")).sort();
  assert.ok(files.length > 20 && files.includes("order-stream.ts") && files.includes("worker.ts") && files.includes("trail.ts"), files.join(" "));
  const all = files.map((f) => [f, src(f)] as const);
  const count = (re: RegExp) => all.map(([f, s]) => [f, (s.match(re) ?? []).length] as const).filter(([, n]) => n > 0);
  // the hook is called in one place (its definition in worker.ts is `onStopCancelled: (info) =>`, not a call)
  assert.deepEqual(count(/onStopCancelled\s*(\?\.)?\s*\(/g), [["order-stream.ts", 1]]);
  // the handler's `apply` is called in two places: `handle` with the flag, the trail's replay without it
  assert.deepEqual(count(/\.apply\(u\b/g), [["order-stream.ts", 1], ["worker.ts", 1]]);
  assert.deepEqual(count(/[hH]andler\??\.apply\(/g), [["worker.ts", 1]]);
  assert.match(src("order-stream.ts"), /await this\.apply\(u, first\);/);
  assert.match(src("worker.ts"), /replay: \(u\) => void outsideScope\(\(\) => this\.orderHandler\?\.apply\(u\)\.catch/);
  // the trail hands a held report on in two places only (Trail.revert and Trail.tellOn)
  assert.deepEqual(count(/\.replay\(/g), [["trail.ts", 2]]);
  // nothing sets the flag true by hand
  assert.deepEqual(count(/firstDelivery\s*[:=]\s*true/g), []);
});
