// The trailing stop, round 5 (group 1's findings of round 4): a raise in flight at a restart whose successor Alpaca's record names; lookups Alpaca does
// not answer, which alone never start the cancel (Michael's condition of 2026-11-30, about 10:40 PM CT); the three surviving mutations.
import { test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { trailRig, type TrailRig } from "./trail-rig.ts";
import { D, settle } from "./rig.ts";
import { TRAIL_REQUESTS_PER_MINUTE, UNANSWERED_STARTS_MS, trailStateKey } from "../src/trail.ts";

const test = (name: string, fn: () => void | Promise<void>): void => void nodeTest(name, { timeout: 120_000 }, fn);
const NAMES = Array.from({ length: 12 }, (_, i) => String.fromCharCode(65 + i).repeat(3));
const stopById = (w: TrailRig, id: string) => w.sim.orders.flatMap((o) => [o, ...o.legs]).find((l) => l.id === id)!;

// ------------------------------------------------ finding 1 ------------------------------------------------
for (const pending of [1_500, 12_000]) for (const before of [100, 600]) for (const live of [true, false]) {
  test(`a raise in flight (Alpaca holds it ${pending} ms), the worker restarted ${before} ms later, trail_state not stored, the list hiding the successor, live updates ${live ? "connected" : "down"}: the healthy bracket is kept, at its raised stop`, async () => {
    const w = await trailRig({ midday: false });
    const id = await w.hold("AAA", 10, 100);
    await w.go(11_000);
    w.sim.hideSuccessors = true;
    await w.prints("AAA", 101);
    await w.go(26_000, 500);
    w.sim.pendingReplaceMs = pending;
    await w.prints("AAA", 102.5);
    assert.equal(w.sim.replaceLog.length, 2);
    await w.go(before, 100);
    (w.r.worker as any).stop();
    await w.store.setControl(trailStateKey(D), { entries: {} });
    let cancels = 0;
    const c = w.sim.cancelOrder.bind(w.sim);
    (w.sim as any).cancelOrder = async (x: string) => (cancels++, c(x));
    const v = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 100).toISOString(), midday: false });
    if (!live) await v.setLive(false);
    await v.go(90_000, 500);
    assert.deepEqual([cancels, v.sim.sellLog.length, v.sim.stopLog.length], [0, 0, 0]);
    const nu = v.sim.replaceLog[1]!.newId;
    assert.equal(stopById(v, nu).status, "held");
    const p = v.r.worker.trail.position(id)!;
    assert.deepEqual([p.stopId, p.stopPrice], [nu, 101.47]);
    assert.deepEqual(v.alerts(), []);
    // A real part fill is then protected at that price, never lower.
    if (!live) await v.setLive(true);
    v.sim.partialTakeProfitLive(id, 3, 120);
    await settle();
    await v.go(20_000, 500);
    assert.deepEqual(v.sim.stopLog.map((s) => [s.qty, s.stopPrice]), [[7, 101.47]]);
  });
}

async function tracked() {
  const w = await trailRig({ midday: false });
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  const trail: any = w.r.worker.trail;
  return { w, id, trail, p: trail.byEntry.get(id), stop: structuredClone(w.stopOf(id)) };
}
test("the successor taken over is the one Alpaca's record of OUR stop names, one hop a lookup, and nothing else: not a rejected one, not one it replaced, not from another symbol's or a non-stop record, not while a raise is pending", async () => {
  const { trail, p, stop, w } = await tracked();
  const first = p.stopId;
  const learn = (x: any) => trail.learn({ ...stop, ...x }, "lookup", w.sim.simMs);
  learn({ id: first, status: "replaced", replacedBy: null });
  assert.equal(p.stopId, first, "no successor named");
  learn({ id: first, status: "replaced", replacedBy: "s1", symbol: "ZZZ" });
  learn({ id: first, status: "replaced", replacedBy: "s1", type: "limit", stopPrice: null });
  learn({ id: first, status: "replaced", replacedBy: "s1", side: "buy" });
  learn({ id: first, status: "held", replacedBy: "s1" });
  learn({ id: "another", status: "replaced", replacedBy: "s1" });
  assert.equal(p.stopId, first, "not our stop's record");
  p.rejected.add("s0");
  learn({ id: first, status: "replaced", replacedBy: "s0" });
  assert.equal(p.stopId, first, "Alpaca rejected it");
  learn({ id: first, status: "replaced", replacedBy: "s1" });
  assert.deepEqual([p.stopId, p.seenOpenAtMs, p.live.status, p.superseded.has(first), p.rebuilt], ["s1", null, "not seen yet", true, true]);
  // One hop a lookup; a record that names one already replaced (a circle) is not followed.
  learn({ id: "s1", status: "replaced", replacedBy: "s2" });
  assert.equal(p.stopId, "s2");
  learn({ id: "s2", status: "replaced", replacedBy: "s1" });
  assert.equal(p.stopId, "s2");
  // Another symbol's record under its id says nothing of it.
  learn({ id: "s2", status: "held", symbol: "ZZZ" });
  assert.equal(p.seenOpenAtMs, null);
  learn({ id: "s2", status: "held", stopPrice: 101.2 });
  assert.deepEqual([p.seenOpenAtMs, p.stopPrice], [w.sim.simMs, 101.2]);
  const row = w.rows("stop_raise_late")[0];
  assert.deepEqual([row.newId, row.stopPrice, row.by], ["s1", null, "lookup"]);
  // Not while a raise of ours is pending (its own rules say what it settled as).
  const u = await tracked();
  u.w.sim.pendingReplaceMs = 60_000;
  await u.w.prints("AAA", 101);
  const own = u.p.stopId;
  u.trail.learn({ ...u.stop, id: own, status: "replaced", replacedBy: "x" }, "lookup", u.w.sim.simMs);
  assert.equal(u.p.pending, null, "settled by its own rule");
  assert.equal(u.p.stopId, "x");
});

for (const [status, want] of [["canceled", "stop"], ["filled", "sold"]] as const) {
  test(`a successor taken over that turns out not live (${status}) is known ended, and the position is handled as ever`, async () => {
    const w = await trailRig({ midday: false });
    const id = await w.hold("AAA", 10, 100);
    await w.go(11_000);
    w.sim.hideSuccessors = true;
    w.sim.pendingReplaceMs = 1_500;
    await w.prints("AAA", 101);
    (w.r.worker as any).stop();
    await w.store.setControl(trailStateKey(D), { entries: {} });
    const v = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 100).toISOString(), midday: false });
    await v.setLive(false);
    await v.go(400, 100);
    const nu = v.sim.replaceLog[0]!.newId;
    await v.go(1_600, 100);
    const stop = stopById(v, nu);
    stop.status = status;
    stop.canceledAt = new Date(v.sim.simMs).toISOString();
    if (status === "filled") {
      stop.filledQty = 10;
      stop.filledAvgPrice = 99.9;
      (v.sim as any).positionsMap.delete("AAA");
      (v.sim as any).cash += 999;
      for (const l of v.entry(id).legs) if (l.type === "limit") l.status = "canceled";
    }
    await v.go(60_000, 500);
    if (want === "stop") assert.ok(v.sim.stopLog.length + v.sim.sellLog.length === 1, "protected once");
    else assert.equal(v.sim.sellLog.length + v.sim.stopLog.length, 0, "nothing left to sell");
    assert.equal(v.sim.oversellAttempts, 0);
    for (const s of v.sim.stopLog) assert.ok(s.stopPrice >= 99, `${s.stopPrice}`);
  });
}

// ------------------------------------------------ finding 2 ------------------------------------------------
async function hidden(n: number) {
  const w = await trailRig({ midday: false });
  for (const s of NAMES.slice(0, n)) await w.hold(s, 10, 100);
  await w.go(11_000, 1_000);
  w.sim.hideSuccessors = true;
  const trail: any = w.r.worker.trail;
  trail.leavesAsksRoom = trail.requestRoom = () => true;
  for (const s of NAMES.slice(0, n)) {
    await w.prints(s, 101);
    await w.go(6_000, 500);
  }
  delete trail.leavesAsksRoom;
  delete trail.requestRoom;
  await w.go(30_000, 500);
  assert.equal(w.sim.replaceLog.length, n);
  return w;
}
// Lookups by id are not answered for `ms` (every other one an error, the rest "no such order").
function outage(w: TrailRig, ms: number, at: number[] = []) {
  const until = w.sim.simMs + ms;
  const g = w.sim.getOrderById.bind(w.sim);
  let k = 0;
  (w.sim as any).getOrderById = async (x: string) => {
    if (w.sim.simMs >= until) return g(x);
    at.push(w.sim.simMs);
    if (k++ % 2 === 0) throw new Error("timeout (test)");
    return null;
  };
  return at;
}
async function cancelsIn(w: TrailRig, ms: number) {
  let n = 0;
  const c = w.sim.cancelOrder.bind(w.sim);
  (w.sim as any).cancelOrder = async (x: string) => (n++, c(x));
  const all = w.sim.cancelAllOrders.bind(w.sim);
  (w.sim as any).cancelAllOrders = async () => (n++, all());
  await w.go(ms, 500);
  return n;
}
for (const n of [1, 6, 12]) for (const live of [true, false]) {
  test(`lookups not answered for 10, 15, 30, 60 and 120 s, ${n} hidden position${n === 1 ? "" : "s"}, live updates ${live ? "connected" : "down"}: no bracket is cancelled, nothing is sold or protected again, as with trailing off; the asks keep their pace and their 36`, async () => {
    for (const s of [10, 15, 30, 60, 120]) {
      const w = await hidden(n);
      if (!live) await w.setLive(false);
      const at = outage(w, s * 1_000);
      const cancels = await cancelsIn(w, s * 1_000 + 70_000);
      assert.deepEqual([cancels, w.sim.sellLog.length, w.sim.stopLog.length], [0, 0, 0], `${s} s`);
      assert.deepEqual(w.alerts(), []);
      for (const r of w.sim.replaceLog) assert.equal(stopById(w, r.newId).status, "held");
      const asks = (w.r.worker.trail as any).requests as number[];
      void asks;
      for (const t of at) assert.ok(at.filter((x) => x >= t && x < t + 60_000).length <= 36 + n * 3, `${s} s: ${at.length} lookups`);
    }
  });
}

test("the other value, 70 s (measured in round 4): outages of 10 to 30 s cancel nothing (a 60 s one can, its last sighting may be 20 s old when it begins); after 70 s without an answer today's handling starts, at the raised price", async () => {
  const was = UNANSWERED_STARTS_MS.ms;
  assert.equal(was, Infinity, "shipped: never");
  UNANSWERED_STARTS_MS.ms = 70_000;
  try {
    for (const s of [10, 15, 30]) {
      const w = await hidden(6);
      outage(w, s * 1_000);
      assert.equal(await cancelsIn(w, s * 1_000 + 70_000), 0, `${s} s`);
      assert.equal(w.sim.stopLog.length + w.sim.sellLog.length, 0);
    }
    const w = await hidden(1);
    const seen = (w.r.worker.trail as any).byEntry.get([...(w.r.worker.trail as any).byEntry.keys()][0]).seenOpenAtMs as number;
    outage(w, 200_000);
    await w.go(seen + 69_000 - w.sim.simMs, 500);
    assert.equal(w.sim.stopLog.length, 0);
    await w.go(16_000, 500);
    assert.deepEqual(w.sim.stopLog.map((x) => [x.qty, x.stopPrice]), [[10, 99.98]]);
    assert.equal(w.sim.oversellAttempts, 0);
  } finally {
    UNANSWERED_STARTS_MS.ms = was;
  }
});

test("a lookup answered late: nothing is cancelled while it hangs, and its answer is used", async () => {
  const w = await hidden(1);
  const g = w.sim.getOrderById.bind(w.sim);
  const open: Array<() => void> = [];
  (w.sim as any).getOrderById = (x: string) => new Promise((r) => open.push(() => void g(x).then(r)));
  assert.equal(await cancelsIn(w, 45_000), 0);
  assert.equal(w.sim.stopLog.length + w.sim.sellLog.length, 0);
  for (const f of open.splice(0)) f();
  (w.sim as any).getOrderById = g;
  await settle();
  await w.go(40_000, 500);
  assert.equal(w.sim.stopLog.length + w.sim.sellLog.length, 0);
  assert.equal(stopById(w, w.sim.replaceLog[0]!.newId).status, "held");
});

test("an ANSWER that the stop is not open starts the protection as ever, in and after an outage; a loss the live updates tell is acted on at once though the lookups are not answered", async () => {
  // Answered: gone.
  const w = await hidden(1);
  outage(w, 30_000);
  await w.go(10_000, 500);
  await w.setLive(false);
  const stop = stopById(w, w.sim.replaceLog[0]!.newId);
  stop.status = "canceled";
  stop.canceledAt = new Date(w.sim.simMs).toISOString();
  await w.go(19_000, 500);
  assert.equal(w.sim.stopLog.length + w.sim.sellLog.length, 0, "not answered yet: not found (the cost)");
  await w.go(36_000, 500);
  assert.deepEqual(w.sim.stopLog.map((x) => [x.qty, x.stopPrice]), [[10, 99.98]]);
  // Told by the live updates, with no lookup answered: the part fill of a tracked position, and both exits of one not tracked (a restart).
  const v = await hidden(1);
  const id = [...(v.r.worker.trail as any).byEntry.keys()][0] as string;
  outage(v, 300_000);
  await v.go(40_000, 500);
  v.sim.partialTakeProfitLive(id, 3, 120);
  await settle();
  await v.go(5_000, 500);
  assert.deepEqual(v.sim.stopLog.map((x) => [x.qty, x.stopPrice]), [[7, 99.98]]);
  const u = await hidden(1);
  const uid = [...(u.r.worker.trail as any).byEntry.keys()][0] as string;
  (u.r.worker as any).stop();
  outage(u, 300_000);
  const x = await trailRig({ store: u.store, sim: u.sim, start: new Date(u.sim.simMs + 1_000).toISOString(), midday: false });
  await x.go(45_000, 500);
  assert.equal(x.sim.stopLog.length + x.sim.sellLog.length, 0);
  assert.equal(x.r.worker.trail.position(uid), null, "nothing known of it");
  for (const l of [...x.entry(uid).legs, stopById(x, x.sim.replaceLog[0]!.newId)]) {
    if (!["new", "held"].includes(l.status)) continue;
    l.status = "canceled";
    l.canceledAt = l.updatedAt = new Date(x.sim.simMs).toISOString();
    x.sim.onOrderEvent!("canceled", structuredClone(l), x.sim.simMs);
  }
  await settle();
  await x.go(5_000, 500);
  assert.deepEqual(x.sim.sellLog.map((s) => s.qty), [10]);
});

test("not answered by the order sync's lookups: asked again 0.5 s later, then 20, 40 and every 60 s (two requests each); a copy that shows a loss waits for nothing (the stated cost: with its stop kept by Alpaca, that stop is replaced, at the raised price); the record is bounded and goes with its entry", async () => {
  const w = await hidden(1);
  const id = [...(w.r.worker.trail as any).byEntry.keys()][0] as string;
  (w.r.worker as any).stop();
  const at = outage(w, 10_000_000);
  const v = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 1_000).toISOString(), midday: false });
  const t0 = at[0]!;
  await v.go(260_000, 500);
  const gaps = at.map((t, i) => (i === 0 ? 0 : (t - at[i - 1]!) / 1_000));
  assert.ok(gaps[1]! <= 1 && gaps[2]! >= 20 && gaps[2]! <= 30 && gaps[3]! >= 40 && gaps[3]! <= 50 && gaps.slice(4).every((x) => x >= 60 && x <= 70), `${gaps}`);
  assert.ok(t0 > 0);
  const mem = (v.r.worker as any).syncMemory;
  assert.ok(mem.stopUnanswered.has(id));
  const rows = v.rows("stop_raise_checked").filter((r) => r.unanswered);
  assert.ok(rows.length >= 4 && rows.every((r) => r.status === "not known"));
  const k = at.length;
  const take = v.entry(id).legs.find((l) => l.type === "limit")!;
  take.filledQty = 1;
  take.status = "partially_filled";
  (v.sim as any).positionsMap.set("AAA", { qty: 9, avg: 100 });
  (v.sim as any).cash += 101;
  await v.go(11_000, 500);
  assert.equal(at.length, k, "a loss its copy shows: nothing is asked (Michael's choice (c) of 2026-12-01)");
  assert.deepEqual(v.sim.stopLog.map((x) => x.qty), [9], "and not waited for");
  assert.equal(v.sim.oversellAttempts, 0);
  mem.liveLossTold.add(id);
  mem.stopUnanswered.set(id, { sinceMs: 0, nextMs: 0, delayMs: 0 });
  await v.store.updateOrder(id, { closedAt: new Date(v.sim.simMs).toISOString() });
  await v.hold("ZZZ", 1, 100);
  await v.go(15_000, 500);
  assert.equal(mem.stopUnanswered.size, 0);
  assert.equal(mem.liveLossTold.has(id), false);
});

// ------------------------------------------------ the three survivors of round 4 ------------------------------------------------
test("a stop whose next raise is pending is not asked for, nor counted among the asks to come", async () => {
  const w = await hidden(2);
  const trail: any = w.r.worker.trail;
  const p = trail.byEntry.get([...trail.byEntry.keys()][0]);
  assert.equal(trail.askable(p), true);
  w.sim.pendingReplaceMs = 20_000;
  Object.assign(p, { okSinceMs: w.sim.simMs, demoted: false });
  await w.prints(p.symbol, 104);
  assert.ok(p.pending);
  assert.equal(trail.askable(p), false);
  const asked: string[] = [];
  trail.d.lookup = async (x: string) => (asked.push(x), null);
  Object.assign(p, { seenOpenAtMs: 0, askedMs: 0 });
  trail.askStops(w.sim.simMs);
  await settle();
  assert.ok(!asked.includes(p.stopId));
});

test("room is kept for the asks for a full minute after the last list that hid a stop, and no longer", async () => {
  const w = await hidden(1);
  const trail: any = w.r.worker.trail;
  // A minute full of raise requests: the trail's own limit (48 a minute since Michael's answer of entry 195, 2026-12-15, a raise counted as 4
  // under his paging rule; 36 when written). With 36 the minute now has room, so the test would no longer check what it is about.
  trail.raiseRequests = Array.from({ length: TRAIL_REQUESTS_PER_MINUTE }, () => w.sim.simMs - 30_000);
  for (const [ago, kept] of [[0, true], [21_000, true], [59_000, true], [60_000, false]] as const) {
    trail.hidesAtMs = w.sim.simMs - ago;
    assert.equal(trail.leavesAsksRoom(), !kept, `${ago} ms ago`);
  }
});

test("a stop not seen open since it took over is first asked for 10 s after, not before", async () => {
  const w = await hidden(1);
  const trail: any = w.r.worker.trail;
  const p = trail.byEntry.get([...trail.byEntry.keys()][0]);
  Object.assign(p, { seenOpenAtMs: null, askedMs: w.sim.simMs, askAfterMs: 0 });
  assert.equal(trail.askDue(p), w.sim.simMs + 10_000);
  const asked: string[] = [];
  trail.d.lookup = async (x: string) => (asked.push(x), null);
  trail.askStops(w.sim.simMs + 9_000);
  await settle();
  assert.equal(asked.length, 0);
  trail.askStops(w.sim.simMs + 10_000);
  await settle();
  assert.equal(asked.length, 1);
});

// A worker restarted in an outage: the entry is not tracked, its stop not told.
async function untracked(ms = 300_000) {
  const w = await hidden(1);
  const id = [...(w.r.worker.trail as any).byEntry.keys()][0] as string;
  (w.r.worker as any).stop();
  const at = outage(w, ms);
  const v = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 1_000).toISOString(), midday: false });
  return { v, id, at, mem: (v.r.worker as any).syncMemory };
}

test("told by a live update, also when the (frozen) list shows nothing new and it is not yet time to ask: both exits, or a remainder's stop", async () => {
  for (const how of ["both", "stop"] as const) {
    const { v, id, mem } = await untracked();
    await v.go(45_000, 500);
    assert.ok(mem.stopUnanswered.get(id).nextMs > v.sim.simMs);
    const stop = stopById(v, v.sim.replaceLog[0]!.newId);
    const take = v.entry(id).legs.find((l) => l.type === "limit")!;
    v.sim.freeze();
    const cancel = (l: any) => {
      l.status = "canceled";
      l.canceledAt = l.updatedAt = new Date(v.sim.simMs).toISOString();
      v.sim.onOrderEvent!("canceled", structuredClone(l), v.sim.simMs);
    };
    if (how === "both") cancel(take);
    else {
      take.filledQty = 3;
      take.status = "partially_filled";
      (v.sim as any).positionsMap.set("AAA", { qty: 7, avg: 100 });
      (v.sim as any).cash += 360;
      v.sim.onOrderEvent!("partial_fill", structuredClone(take), v.sim.simMs);
    }
    cancel(stop);
    await settle();
    await v.go(6_000, 500);
    assert.ok(mem.liveLossTold.has(id), how);
    assert.ok(v.rows("liquidation_result").length >= 1, `${how}: acted on`); // (the frozen open list may still block the sale itself)
    assert.equal(v.sim.oversellAttempts, 0);
  }
});

test("answered, and still not told which stop is in force (no successor named): as before, half a second later today's handling goes ahead", async () => {
  const w = await hidden(1);
  const id = [...(w.r.worker.trail as any).byEntry.keys()][0] as string;
  const first = w.sim.replaceLog[0]!.id;
  (w.r.worker as any).stop();
  const old = (w.sim as any).replacedOrders.find((o: any) => o.id === first) ?? stopById(w, first);
  (w.sim as any).getOrderById = async () => ({ ...structuredClone(old), status: "replaced", replacedBy: null });
  const list = w.sim.listOrdersPaged.bind(w.sim);
  const bare = (o: any) => {
    if (o?.clientOrderId === id) for (const l of o.legs) if (l.status === "replaced") l.replacedBy = null;
    return o;
  };
  (w.sim as any).listOrdersPaged = async (a: any, b: any, c: any) => {
    const r = await list(a, b, c);
    r.orders.forEach(bare);
    return r;
  };
  const find = w.sim.findOrderByClientId.bind(w.sim);
  (w.sim as any).findOrderByClientId = async (x: string) => bare(await find(x));
  const v = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 1_000).toISOString(), midday: false });
  await v.go(15_000, 500);
  assert.equal((v.r.worker as any).syncMemory.stopUnanswered.size, 0);
  assert.ok(v.sim.stopLog.length + v.sim.sellLog.length >= 1);
});

test("with the 70 s value, an entry never seen: today's handling starts 70 s after the first unanswered lookup, not at a later ask's time", async () => {
  const was = UNANSWERED_STARTS_MS.ms;
  UNANSWERED_STARTS_MS.ms = 70_000;
  try {
    const { v, at } = await untracked();
    const t0 = at[0]!;
    await v.go(t0 + 69_000 - v.sim.simMs, 500);
    assert.equal(v.sim.stopLog.length + v.sim.sellLog.length, 0);
    await v.go(14_000, 500);
    assert.equal(v.sim.stopLog.length + v.sim.sellLog.length, 1);
  } finally {
    UNANSWERED_STARTS_MS.ms = was;
  }
});

test("answered at last: forgotten, tracked, nothing done; and an end learned meanwhile is acted on at the next sync, whatever the time to ask", async () => {
  const { v, id, mem } = await untracked(30_000);
  await v.go(25_000, 500);
  assert.equal(mem.stopUnanswered.size, 1);
  await v.go(70_000, 500);
  assert.equal(mem.stopUnanswered.size, 0);
  assert.ok(v.r.worker.trail.position(id));
  assert.equal(v.sim.stopLog.length + v.sim.sellLog.length, 0);
  await v.setLive(false);
  const trail: any = v.r.worker.trail;
  const p = trail.byEntry.get(id);
  const listed = (await v.sim.listOrdersPaged("all", "2000-01-01T00:00:00Z")).orders.find((o) => o.clientOrderId === id)!;
  mem.stopUnanswered.set(id, { sinceMs: v.sim.simMs, nextMs: v.sim.simMs + 55_000, delayMs: 60_000, exits: trail.view(listed).legs.map((l: any) => `${l.id} ${l.status} ${l.filledQty}`).join() });
  const stop = stopById(v, v.sim.replaceLog[0]!.newId);
  stop.status = "canceled";
  stop.canceledAt = new Date(v.sim.simMs).toISOString();
  trail.learn((await v.sim.getOrderById(stop.id))!, "lookup", v.sim.simMs);
  assert.equal(p.live.status, "canceled");
  const after = trail.view(listed).legs.map((l: any) => `${l.id} ${l.status} ${l.filledQty}`).join();
  mem.stopUnanswered.get(id).exits = after;
  await v.go(12_000, 500);
  assert.equal(v.sim.stopLog.length + v.sim.sellLog.length, 1);
});
