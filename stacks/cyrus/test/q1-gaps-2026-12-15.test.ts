// Option Q, piece 1's gaps found by its group 1 review (round 1 of 2026-12-15; tests only, piece 1's code unchanged), added with piece 2:
//   (1) the try's own stillProtect, asked before its lookup (the state changes after the worker's checks, before the try) and after it;
//   (2) each "spent" hand-back before the lookup (item d's route spent, a fresh stop recorded, a stuck record, a timed-out stop, a broken pair
//       on the symbol), and the second check after the lookup (the route taken meanwhile);
//   (3) a real try inside a walk's await window that ends with the route spent and no fresh stop recorded (Alpaca refused the fresh stop, so
//       the 4 were sold): the walk's re-check (liveCancelStarted) is what skips the walk's action on its older copy.
// The rig is piece 1's (q1-live-cancel-2026-12-15.test.ts): a capped entry bought 4 of 9 shares, Alpaca cancelled the rest and both exits.
// Every test ends on its own (simulated time, bounded loops).
import { test } from "node:test";
import assert from "node:assert/strict";
import { SimBroker } from "./sim-broker.ts";
import { rig, settle } from "./rig.ts";
import { order } from "./helpers.ts";

async function setup() {
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  sim.hideFilledParents = true;
  sim.cancelHeldExitsWithEntry = true;
  const logged: Array<{ level: string; event: string; data: any; at: number }> = [];
  const r = rig<SimBroker>({ broker: sim, sleep: sim.sleep, simClock: sim, orderStream: true, log: (level, event, data) => void logged.push({ level, event, data, at: sim.simMs }) });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 1000\napprove\nbracket stop 1% take 2%", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("13:30:00");
  r.ownerSays("capped on", "14:10:00");
  await r.at("14:10:05");
  await r.at("14:25:00");
  await r.at("14:40:00");
  await r.ramp("AAA", [...Array(12).fill(99.5), 99.9], "14:40:01");
  for (let i = 0; i < 5; i++) await settle();
  const e = sim.orders.find((x) => x.side === "buy" && x.symbol === "AAA")!;
  assert.ok(e && e.qty === 9, "the capped entry was sent");
  const sentAt = sim.simMs;
  const at = (ms: number) => new Date(sentAt + ms).toISOString().slice(11, 23);
  const upd = (event: string, filledQty: number, status: string) => ({ event, order: order({ id: e.id, clientOrderId: e.clientOrderId, symbol: "AAA", side: "buy", status, qty: 9, filledQty, filledAvgPrice: filledQty > 0 ? 100.05 : null, groupId: e.groupId }), positionQty: filledQty, atMs: sim.simMs, price: 100.05, fillQty: null }) as any;
  const fill = async (n: number) => {
    const was = e.status;
    sim.partialFillEntry(e.clientOrderId, n, 100.05);
    if (was === "pending_cancel" && e.filledQty < e.qty) e.status = "pending_cancel";
    await r.orderUpdate(upd("partial_fill", e.filledQty, "partially_filled"));
  };
  const runOn = async (fromMs: number, steps: number, stepMs = 1_000) => {
    for (let k = 1; k <= steps; k++) await r.at(at(fromMs + k * stepMs));
  };
  const ev = (name: string) => logged.filter((x) => x.event === name);
  const w = r.worker as any;
  const legUpdates = async () => {
    for (const l of e.legs) await r.orderUpdate({ event: "canceled", order: order({ ...structuredClone(l), status: "canceled", groupId: e.groupId }), positionQty: null, atMs: sim.simMs } as any);
  };
  const toLanded = async () => {
    sim.advance(1_000);
    await fill(2);
    r.setNow(at(5_100));
    for (let i = 0; i < 10; i++) await settle();
    assert.equal(e.status, "pending_cancel", "the cancel is travelling");
    await fill(2);
    w.inflight.add("risk");
    sim.advance(1_500);
    for (let i = 0; i < 5; i++) await settle();
    assert.equal(e.status, "canceled", "Alpaca cancelled the rest");
    assert.ok(e.legs.every((l) => l.status === "canceled"), "and both exits");
  };
  const release = () => w.inflight.delete("risk");
  return { sim, r, w, logged, e, at, runOn, ev, legUpdates, toLanded, release };
}
type S = Awaited<ReturnType<typeof setup>>;

const protections = (s: S) => s.sim.stopLog.length + s.sim.pairLog.length;
const sent = (s: S) => protections(s) + s.sim.orders.filter((x) => x.side === "sell" && x.type === "market").length;

function oneHandBack(s: S, why: RegExp, afterLookup: boolean) {
  const q = s.ev("q_start");
  assert.equal(q.length, 1, JSON.stringify(q.map((x) => x.data)));
  assert.equal(q[0]!.data.route, "handed back");
  assert.match(q[0]!.data.why, why);
  assert.equal(typeof q[0]!.data.lookupMs === "number", afterLookup, afterLookup ? "after the lookup" : "before the lookup");
  assert.equal(sent(s), 0, "nothing sent by the try");
}

test("gap 1: a close-out starts after the worker's checks and before the try (the store read): the try's own stillProtect hands back before its lookup", async () => {
  const s = await setup();
  await s.toLanded();
  const real = s.r.store.listOrders.bind(s.r.store);
  let armed = true;
  (s.r.store as any).listOrders = async (...a: any[]) => {
    const rows = await (real as any)(...a);
    if (armed) {
      armed = false;
      s.w.closingOut = true; // after liveCancelPair's own protectNow, before loop.act runs the try
    }
    return rows;
  };
  let lookups = 0;
  const realFind = s.sim.findOrderByClientId.bind(s.sim);
  s.sim.findOrderByClientId = async (id: string) => (id === s.e.clientOrderId && lookups++, realFind(id));
  await s.legUpdates();
  for (let i = 0; i < 20; i++) await settle();
  assert.equal(armed, false, "the store read was the window");
  oneHandBack(s, /close-out or another sale/, false);
  assert.equal(lookups, 0, "no lookup");
});

test("gap 1: the close-out time comes during the try's lookup: the try's stillProtect after the lookup hands back", async () => {
  const s = await setup();
  await s.toLanded();
  const real = s.sim.findOrderByClientId.bind(s.sim);
  let first = true;
  s.sim.findOrderByClientId = async (id: string) => {
    const o = await real(id);
    if (first && id === s.e.clientOrderId) {
      first = false;
      s.w.closeoutAt = () => new Date(0);
    }
    return o;
  };
  await s.legUpdates();
  for (let i = 0; i < 20; i++) await settle();
  oneHandBack(s, /close-out or another sale/, true);
});

const spent: Array<[string, (s: S) => void, RegExp]> = [
  ["item d's route spent", (s) => void s.w.syncMemory.cappedPartialDone.add(s.e.clientOrderId), /route is spent/],
  ["a fresh stop recorded", (s) => void s.w.syncMemory.freshStops.set(s.e.clientOrderId, { symbol: "AAA", entryClientOrderId: s.e.clientOrderId, stopClientOrderId: "cyrus-p-test", orderId: "x", qty: 4, stopPrice: 98.9, placedAt: s.sim.simMs, status: "new", lookedAt: s.sim.simMs }), /fresh stop is already recorded/],
  ["a stuck record", (s) => void s.w.syncMemory.stuck.set(s.e.clientOrderId, { symbol: "AAA", firstTriedAt: s.sim.simMs, lastTriedAt: s.sim.simMs, tries: 1 }), /stuck record/],
  ["a timed-out stop", (s) => void s.w.syncMemory.timedOutStops.set("cyrus-stop-test", s.e.clientOrderId), /timed-out stop/],
  ["a broken pair on the symbol", (s) => void s.w.syncMemory.brokenPairIds.set("cyrus-pair-test", { orderId: "y", symbol: "AAA" }), /broken pair/],
];
for (const [name, arrange, why] of spent) {
  test(`gap 2, spent before the lookup: ${name}: handed back before any lookup, nothing sent`, async () => {
    const s = await setup();
    await s.toLanded();
    let lookups = 0;
    const real = s.sim.findOrderByClientId.bind(s.sim);
    s.sim.findOrderByClientId = async (id: string) => (id === s.e.clientOrderId && lookups++, real(id));
    arrange(s);
    await s.legUpdates();
    for (let i = 0; i < 20; i++) await settle();
    oneHandBack(s, why, false);
    assert.equal(lookups, 0, "no lookup");
  });
}

test("gap 2, the second check after the lookup: item d's route taken during the lookup: handed back, nothing sent", async () => {
  const s = await setup();
  await s.toLanded();
  const real = s.sim.findOrderByClientId.bind(s.sim);
  let first = true;
  s.sim.findOrderByClientId = async (id: string) => {
    const o = await real(id);
    if (first && id === s.e.clientOrderId) {
      first = false;
      s.w.syncMemory.cappedPartialDone.add(id);
    }
    return o;
  };
  await s.legUpdates();
  for (let i = 0; i < 20; i++) await settle();
  oneHandBack(s, /taken meanwhile/, true);
});

test("gap 3: a real try inside the walk's await window ends with the route spent and no fresh stop (Alpaca refused it; the 4 sold): the walk's re-check skips its action on the older copy; one sale, never above held", async () => {
  const s = await setup();
  s.sim.refuseStops = true;
  await s.toLanded();
  const real = s.sim.listOrdersPaged.bind(s.sim);
  let armed = true;
  (s.sim as any).listOrdersPaged = async (...a: any[]) => {
    const copy = await (real as any)(...a);
    if (armed) {
      armed = false;
      await s.w.liveCancelPair(s.e.clientOrderId, "AAA", s.sim.simMs);
      for (let i = 0; i < 30; i++) await settle();
      assert.ok(!s.w.syncMemory.freshStops.has(s.e.clientOrderId), "no fresh stop recorded");
    }
    return copy;
  };
  s.release();
  await s.runOn(7_000, 120);
  assert.equal(armed, false, "the window was used");
  const q = s.ev("q_start");
  assert.equal(q.length, 1, JSON.stringify(q.map((x) => x.data)));
  assert.equal(q[0]!.data.attempted, true, "the try acted");
  assert.equal(s.ev("q_walk_skipped").length, 1, "the walk's action on its older copy was skipped");
  assert.deepEqual(s.sim.sellLog.map((x) => [x.symbol, x.qty]), [["AAA", 4]], "one sale of the 4");
  assert.equal(s.sim.oversellAttempts, 0, "never more than held");
  assert.equal(s.sim.heldQty("AAA"), 0);
});
