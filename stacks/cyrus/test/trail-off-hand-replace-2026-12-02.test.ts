// Trailing OFF all day, a stop replaced by hand (as from Alpaca's dashboard) with the order list hiding the replacement (group 1, round 14):
// v45's path exactly. No lookup of the stop by id, no trail row or event, `bare_remainder` without the trail's fields, and v45's outcome: the
// take-profit cancelled and one fresh stop at the next look (measured on v45 by group 1's tMR: 16 of 16 rows).
import { test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { trailRig } from "./trail-rig.ts";
import { settle } from "./rig.ts";
import { hangLookups } from "./hang.ts";

const test = (name: string, fn: () => void | Promise<void>): void => void nodeTest(name, { timeout: 300_000 }, fn);
const TRAIL_EVENTS = /^(stop_raise|stop_unanswered_wait|hidden_stop|trail_|told_later|fresh_stop_price|stop_raise_checked)/;

for (const up of [true, false])
  for (const look of ["answered", "hanging"] as const)
    for (const after of ["healthy", "both exits lost", "part fill", "stop lost alone"] as const)
      test(`trailing off, a stop replaced by hand and its replacement hidden, updates ${up ? "up" : "down"}, lookups ${look}, ${after}: v45's path`, async () => {
        const w = await trailRig({ midday: false, trail: false });
        for (const s of ["AAA", "BBB"]) await w.hold(s, 10, 100);
        await w.go(12_000, 100);
        const lookups: string[] = [];
        if (look === "hanging") hangLookups(w.sim, Infinity);
        const real = w.sim.getOrderById.bind(w.sim);
        (w.sim as any).getOrderById = (x: string) => (lookups.push(x), real(x));
        w.sim.hideSuccessors = true;
        if (!up) await w.setLive(false);
        const e = w.sim.orders.find((x) => x.symbol === "AAA" && x.side === "buy")!;
        const stop = e.legs.find((l) => l.type === "stop")!;
        await w.sim.replaceOrder(stop.id, { stopPrice: 99.5 } as any);
        await w.go(40_000, 100);
        const sim: any = w.sim;
        const take = e.legs.find((l) => l.type === "limit")!;
        const now = new Date(sim.simMs).toISOString();
        if (after === "part fill") {
          // (As group 1's tMR: the take-profit fills 3 and the stop in force ends.)
          Object.assign(take, { filledQty: 3, filledAvgPrice: 120, status: "partially_filled" });
          sim.removeShares("AAA", 3, 101);
          if (up) sim.onOrderEvent?.("partial_fill", structuredClone(take), sim.simMs);
        }
        if (after !== "healthy") {
          for (const l of e.legs.filter((l) => l.type === "stop" || (after === "both exits lost" && l === take))) {
            if (l.status === "replaced") continue;
            Object.assign(l, { status: "canceled", canceledAt: now, updatedAt: now });
            if (up) sim.onOrderEvent?.("canceled", structuredClone(l), sim.simMs);
          }
        }
        await settle();
        await w.go(60_000, 100);
        assert.deepEqual(lookups, [], "no lookup of a stop by id");
        const trailRows = w.events.filter((x) => TRAIL_EVENTS.test(x.event)).map((x) => x.event);
        assert.deepEqual(trailRows, [], "no trail row or event");
        for (const r of w.rows("bare_remainder")) assert.ok(!("stopToCheck" in r) && !("waiting" in r), JSON.stringify(r));
        assert.equal(w.sim.stopLog.filter((x) => x.symbol === "AAA").length, 1, "one fresh stop, as v45");
        assert.equal(w.sim.heldQty("AAA"), after === "part fill" ? 7 : 10);
        assert.equal(w.sim.sellLog.length, 0);
      });

// Group 2, round 15: the replaced leg listed BEFORE its replacement (Alpaca's order is not promised). v45 takes the first stop leg, the
// replaced one, so it reads the stop as gone: the exits cancelled and a fresh stop. Each call site, with trailing off.
async function shownFirst(o: { refuseStopsFor?: number; refuseSells?: boolean } = {}) {
  const w = await trailRig({ midday: false, trail: false });
  for (const s of ["AAA", "BBB"]) await w.hold(s, 10, 100);
  await w.go(12_000, 100);
  const lookups: string[] = [];
  const real = w.sim.getOrderById.bind(w.sim);
  (w.sim as any).getOrderById = (x: string) => (lookups.push(x), real(x));
  w.sim.keepReplacedLegs = true;
  (w.sim as any).replacedLegsFirst = true;
  const e = w.sim.orders.find((x) => x.symbol === "AAA" && x.side === "buy")!;
  const stop = e.legs.find((l) => l.type === "stop")!;
  const cancels: string[] = [];
  const cancel = w.sim.cancelOrder.bind(w.sim);
  (w.sim as any).cancelOrder = async (x: string) => (cancels.push(x), cancel(x));
  return { w, e, stop, lookups, cancels };
}
const noTrail = (w: any) => w.events.filter((x: any) => TRAIL_EVENTS.test(x.event)).map((x: any) => x.event);

test("trailing off, the replaced leg listed first, healthy: v45 reads the stop as gone, cancels the exits and places one fresh stop at the old stop's price", async () => {
  const { w, e, stop, lookups, cancels } = await shownFirst();
  await w.sim.replaceOrder(stop.id, { stopPrice: 99.5 } as any);
  await w.go(40_000, 100);
  assert.deepEqual(lookups, []);
  assert.deepEqual(noTrail(w), []);
  const bare = w.rows("bare_remainder").filter((r) => r.symbol === "AAA");
  assert.equal(bare.length, 1, "bare, as v45");
  for (const r of bare) assert.ok(!("stopToCheck" in r) && !("waiting" in r));
  assert.deepEqual(w.sim.stopLog.filter((x) => x.symbol === "AAA").map((x) => [x.qty, x.stopPrice]), [[10, 99]]);
  assert.equal(cancels.length, 2, "its take-profit and the hand-made stop, as v45");
  assert.equal(w.rows("cleanup_skipped").filter((r) => r.symbol === "AAA").length, 0, "the sale still needed (stillNeeded as v45)");
  void e;
});

test("trailing off, the replaced leg listed first, the hand-made stop cancelled at once: the fresh stop's row has no stop-cancel time (v45's first leg, the replaced one, has none)", async () => {
  const { w, e, stop } = await shownFirst();
  await w.sim.replaceOrder(stop.id, { stopPrice: 99.5 } as any);
  const nu = e.legs.find((l) => l.type === "stop" && l.status !== "replaced")!;
  const now = new Date(w.sim.simMs).toISOString();
  Object.assign(nu, { status: "canceled", canceledAt: now, updatedAt: now });
  await w.go(40_000, 100);
  const fresh = w.rows("fresh_stop").filter((r) => r.symbol === "AAA");
  assert.equal(fresh.length, 1);
  assert.deepEqual([fresh[0].msFromStopCancel, fresh[0].times?.stopGoneAt ?? null], [null, null]);
  assert.equal(w.rows("bare_remainder").find((r) => r.symbol === "AAA")?.stopCancelledAt ?? null, null);
});

test("trailing off, the replaced leg listed first, a live report that the hand-made stop was cancelled at a partial take-profit while the list lags: no list-lag row (v45's first leg is the replaced one, not open)", async () => {
  const { w, e, stop } = await shownFirst();
  await w.sim.replaceOrder(stop.id, { stopPrice: 99.5 } as any);
  w.sim.freeze();
  const sim: any = w.sim;
  const take = e.legs.find((l) => l.type === "limit")!;
  const nu = e.legs.find((l) => l.type === "stop" && l.status !== "replaced")!;
  Object.assign(take, { filledQty: 3, filledAvgPrice: 120, status: "partially_filled" });
  sim.removeShares("AAA", 3, 101);
  sim.onOrderEvent?.("partial_fill", structuredClone(take), sim.simMs);
  const now = new Date(sim.simMs).toISOString();
  Object.assign(nu, { status: "canceled", canceledAt: now, updatedAt: now });
  sim.onOrderEvent?.("canceled", structuredClone(nu), sim.simMs);
  await settle();
  await w.go(12_000, 100);
  assert.equal(w.rows("stop_cancel_list_lag").filter((r) => r.symbol === "AAA").length, 0);
  w.sim.thaw();
  await w.go(20_000, 100);
  assert.equal(w.sim.stopLog.filter((x) => x.symbol === "AAA").length, 1);
});

for (const cancelled of [false, true])
test(`trailing off, the replaced leg listed first${cancelled ? ", the hand-made stop then cancelled" : ""}, every stop and sale refused for a while: the retry's fresh stop is at v45's price (the replaced leg's)${cancelled ? " and has no stop-cancel time" : ""}`, async () => {
  const { w, e, stop } = await shownFirst();
  w.sim.refuseStops = true;
  w.sim.pairAnswer = "refuse";
  w.sim.refuseSellIf = () => true;
  await w.sim.replaceOrder(stop.id, { stopPrice: 99.5 } as any);
  if (cancelled) {
    // (After v45's first try has cancelled what it could: the hand-made stop then shows cancelled, with Alpaca's time.)
    await w.go(15_000, 100);
    const nu = e.legs.find((l) => l.type === "stop" && l.status !== "replaced")!;
    const now = new Date(w.sim.simMs).toISOString();
    Object.assign(nu, { status: "canceled", canceledAt: now, updatedAt: now });
  }
  await w.go(30_000, 100);
  w.sim.refuseStops = false;
  w.sim.pairAnswer = "ok";
  w.sim.refuseSellIf = null;
  await w.go(60_000, 100);
  const placed = w.sim.stopLog.filter((x) => x.symbol === "AAA").map((x) => x.stopPrice);
  const sold = w.sim.sellLog.filter((x) => x.symbol === "AAA").length;
  assert.ok(placed.length + sold >= 1, "protected or sold");
  for (const p of placed) assert.equal(p, 99, "never the hand-made stop's price with trailing off (v45's leg)");
  if (cancelled) for (const r of w.rows("fresh_stop").filter((r) => r.symbol === "AAA")) assert.equal(r.times?.stopGoneAt ?? null, null, JSON.stringify(r.times));
});

test("trailing off, the replaced leg listed first: a close-out's move leaves that take-profit out (v45's first stop leg is the replaced one, not open), as v45", async () => {
  const w = await trailRig({ trail: false });
  for (const s of ["AAA", "BBB"]) await w.hold(s, 10, 100);
  await w.go(11_000, 1_000);
  w.sim.keepReplacedLegs = true;
  (w.sim as any).replacedLegsFirst = true;
  const e = w.sim.orders.find((x) => x.symbol === "AAA" && x.side === "buy")!;
  const stop = e.legs.find((l) => l.type === "stop")!;
  await w.sim.replaceOrder(stop.id, { stopPrice: 99.5 } as any);
  const worker: any = w.r.worker;
  const copy = await w.sim.findOrderByClientId(e.clientOrderId);
  worker.syncMemory.lastSeen.set(e.clientOrderId, copy);
  const take = copy!.legs.find((l) => l.type === "limit")!;
  const out: Map<string, number> = await worker.stopsForMoves([{ legId: take.id, groupId: copy!.groupId, symbol: "AAA" }]);
  assert.equal(out.has(take.id), false, "left out, as v45 (the replaced leg first is not open)");
});
