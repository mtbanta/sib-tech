// Round 2 of the trailing stop's reviews (2026-11-30, night): the reviewers' own cases, each compared with trailing off where it is about time, and
// the records the briefs read.
import { test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { trailRig, type TrailRig } from "./trail-rig.ts";
import { D, settle } from "./rig.ts";
import { CONTROL_STOP } from "../src/store.ts";
import { ENDED_WHY, TRAIL_AGAIN_AFTER_OFF, trailStateKey, TRAIL_PHASE } from "../src/trail.ts";

// Every test ends on its own: a wait that never ends fails its test, never the run.
const test = (name: string, fn: () => void | Promise<void>): void => void nodeTest(name, { timeout: 15_000 }, fn);

async function raised(opts: Parameters<typeof trailRig>[0] = {}, before?: (w: TrailRig) => void, qty = 10) {
  const w = await trailRig(opts);
  const id = await w.hold("AAA", qty, 100);
  await w.go(11_000);
  before?.(w);
  await w.prints("AAA", 101);
  return { w, id };
}
// Both exits of an entry ended at Alpaca by someone else, told to the live updates (or not, while they are down).
async function loseBoth(w: TrailRig, id: string) {
  for (const l of w.entry(id).legs) {
    if (!["new", "held", "accepted", "pending_replace"].includes(l.status)) continue;
    l.status = "canceled";
    l.canceledAt = l.updatedAt = new Date(w.sim.simMs).toISOString();
    w.sim.onOrderEvent!("canceled", structuredClone(l), w.sim.simMs);
  }
  await settle();
}
const protectedAt = (w: TrailRig) => Math.min(...[...w.sim.sellLog.map((s) => s.at), ...w.sim.stopLog.map((s) => s.at), ...w.sim.pairLog.map((s) => s.at), Infinity]);
const unsafe = (w: TrailRig) => w.sim.sellLog.length + w.sim.stopLog.length + w.sim.pairLog.length;

// ---------------------------------------------------- group 1, finding 2 ----------------------------------------------------
for (const mode of ["hidden", "both shown", "plain"] as const) {
  for (const loss of ["both legs", "partial take-profit"] as const) {
    test(`finding 2 (${mode}, ${loss}): the live updates drop during a pending raise and the new stop is lost meanwhile: protected as soon as with trailing off`, async () => {
      const run = async (trail: boolean) => {
        const w = await trailRig({ trail });
        const id = await w.hold("AAA", 10, 100);
        await w.go(11_000);
        if (trail) {
          w.sim.pendingReplaceMs = 300;
          w.sim.hideSuccessors = mode === "hidden";
          w.sim.keepReplacedLegs = mode === "both shown";
        }
        await w.prints("AAA", 101);
        await w.setLive(false);
        await w.go(400, 50);
        const t0 = w.sim.simMs;
        if (loss === "both legs") await loseBoth(w, id);
        else w.sim.partialTakeProfitLive(id, 3, 120);
        await w.go(2_600, 100);
        await w.setLive(true);
        await w.go(60_000, 500);
        return { w, ms: protectedAt(w) - t0 };
      };
      const off = await run(false);
      const on = await run(true);
      assert.equal(on.w.sim.replaceLog.length, 1);
      assert.ok(on.ms <= off.ms + 1_000, `${on.ms} ms, off ${off.ms} ms`);
      assert.equal(on.w.sim.oversellAttempts, 0);
      if (loss === "partial take-profit") assert.deepEqual(on.w.sim.stopLog.map((s) => [s.qty, s.stopPrice]), [[7, 99.98]], "at the raised price");
    });
  }
}

test("the invariant: view never shows the new stop open before it was itself seen open, nor longer than the freshness rule after it (30 s), nor with a copy that shows its exits changed since", async () => {
  const { w, id } = await raised({}, (x) => void (x.sim.hideSuccessors = true));
  const trail = w.r.worker.trail;
  const listed = async () => (await w.sim.listOrdersPaged("all", "2000-01-01T00:00:00Z")).orders.find((o) => o.clientOrderId === id)!;
  const open = async () => trail.view(await listed()).legs.some((l) => l.type === "stop" && ["held", "new", "accepted"].includes(l.status));
  const nu = w.sim.replaceLog[0]!.newId;
  assert.equal(await open(), false, "replaced by it, not seen itself");
  assert.equal(trail.needsCheck(await listed()), nu, "asked of Alpaca by its id");
  trail.learn((await w.sim.getOrderById(nu))!, "sale lookup", w.sim.simMs);
  assert.equal(await open(), true);
  (w.sim as any).getOrderById = async () => null; // never answered again
  await w.setLive(false);
  await w.go(29_000, 1_000);
  // (The walk's own ask, unanswered, sells nothing either while it stands.)
  assert.equal(await open(), true, "seen open 29 s ago, its exits as they were");
  const copy = await listed();
  copy.legs.find((l) => l.type === "limit")!.filledQty = 3;
  assert.equal(trail.view(copy).legs.some((l) => l.type === "stop" && l.status === "held"), false, "a copy that shows a change");
  // Its end, once seen, is final.
  w.sim.onOrderEvent!("canceled", { ...structuredClone(w.stopOf(id)), status: "canceled" }, w.sim.simMs);
  await w.setLive(true);
  w.sim.onOrderEvent!("canceled", { ...structuredClone(w.stopOf(id)), status: "canceled" }, w.sim.simMs);
  await settle();
  trail.learn(structuredClone(w.stopOf(id)), "order list", w.sim.simMs);
  assert.equal(await open(), false);
  assert.equal(trail.position(id)!.live.status, "canceled");
});

// ---------------------------------------------------- group 1, finding 3 ----------------------------------------------------
for (const [name, later] of [
  ["trailing still on", null],
  ["trailing switched off since", "off"],
] as const) {
  test(`finding 3 (${name}): a restart, the entry list hides the raised stop: it is looked up, nothing is cancelled, sold or re-protected; a real loss then is protected at the RAISED price`, async () => {
    const { w, id } = await raised({}, (x) => void (x.sim.hideSuccessors = true));
    if (later) {
      w.r.ownerSays("trail off", new Date(w.sim.simMs).toISOString());
      await w.go(6_000);
    }
    const v = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 5_000).toISOString() });
    let cancels = 0;
    const c = w.sim.cancelOrder.bind(w.sim);
    (w.sim as any).cancelOrder = async (x: string) => (cancels++, c(x));
    await v.go(65_000, 1_000);
    assert.equal(cancels, 0);
    assert.equal(unsafe(v), 0);
    assert.deepEqual(v.alerts(), []);
    assert.ok(v.rows("stop_raise_checked").length >= 1);
    const t0 = v.sim.simMs;
    w.sim.partialTakeProfitLive(id, 3, 120);
    await settle();
    await v.go(25_000, 250);
    assert.deepEqual(v.sim.stopLog.map((s) => [s.qty, s.stopPrice]), [[7, 99.98]]);
    assert.ok(v.sim.stopLog[0]!.at - t0 < 16_000, `${v.sim.stopLog[0]!.at - t0}`);
    assert.equal(v.sim.oversellAttempts, 0);
  });
}

test("finding 3 (an entry never tracked): its stop replaced by something else (by hand), the list hiding the successor: looked up, never read as gone; with Alpaca not answering once, asked again half a second later", async () => {
  for (const fails of [0, 1]) {
    // (Trailing on, the entry never raised so never tracked: with trailing not used that day the path is v45's, round 15.)
    const w = await trailRig({ trail: true });
    const id = await w.hold("AAA", 10, 100);
    await w.go(11_000);
    w.sim.hideSuccessors = true;
    await w.sim.replaceOrder(w.stopOf(id).id, { stopPrice: 99.5 });
    let left = fails;
    const get = w.sim.getOrderById.bind(w.sim);
    (w.sim as any).getOrderById = async (x: string) => {
      if (left-- > 0) throw new Error("timeout (test)");
      return get(x);
    };
    await w.go(45_000, 1_000);
    assert.equal(unsafe(w), 0);
    assert.deepEqual(w.alerts(), []);
    assert.equal(w.sim.cancelsRefusedPendingReplace, 0);
    w.sim.partialTakeProfitLive(id, 3, 120);
    await settle();
    await w.go(20_000, 250);
    assert.deepEqual(w.sim.stopLog.map((s) => [s.qty, s.stopPrice]), [[7, 99.5]], "never below the stop that was in force");
  }
});

test("a replaced stop Alpaca cannot be asked about at all: half a second later today's handling goes ahead (never left without a stop for long)", async () => {
  // (Trailing on, the entry never tracked; trailing off is v45's path, round 15.)
  const w = await trailRig({ trail: true });
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  w.sim.hideSuccessors = true;
  await w.sim.replaceOrder(w.stopOf(id).id, { stopPrice: 99.5 });
  (w.sim as any).getOrderById = async () => null;
  await w.go(20_000, 500);
  assert.equal(w.sim.heldQty("AAA") > 0 ? w.sim.stopLog.length >= 1 || w.sim.orders.some((o) => o.clientOrderId.startsWith("cyrus-")) : true, true);
  assert.equal(w.sim.oversellAttempts, 0);
});

// ------------------------------------- group 1, finding 4 and group 2, finding 2: one second in all -------------------------------------
for (const what of ["remainder", "both legs"] as const) {
  for (const pending of [600, 1_800, 4_000]) {
    test(`one clock (${what}, the replace pending ${pending} ms at Alpaca): everything that waits because of a raise waits at most 1 s in all against trailing off, and every wait is stored`, async () => {
      const run = async (trail: boolean) => {
        const w = await trailRig({ trail });
        const id = await w.hold("AAA", 10, 100);
        await w.go(11_000);
        if (trail) w.sim.pendingReplaceMs = pending;
        await w.prints("AAA", 101);
        const t0 = w.sim.simMs;
        if (what === "both legs") await loseBoth(w, id);
        else w.sim.partialTakeProfitLive(id, 3, 120);
        await settle();
        await w.go(20_000, 50);
        return { w, ms: protectedAt(w) - t0 };
      };
      const off = await run(false);
      const on = await run(true);
      assert.ok(on.ms <= off.ms + 1_000 + 100, `${on.ms} ms, off ${off.ms} ms`);
      const rows = on.w.rows("stop_raise_wait");
      assert.ok(rows.length >= 1);
      for (const r of rows) {
        assert.ok(r.waitedMs <= 1_000 && r.totalMs <= 1_000, JSON.stringify(r));
        assert.deepEqual([r.raiseSymbol, r.saleSymbol, r.limitMs, r.nearLimit], ["AAA", "AAA", 1_000, r.totalMs >= 900]);
        assert.ok(Number.isFinite(Date.parse(r.startedAt)) && typeof r.reason === "string" && ["sale", "sell gate", "cancel report"].includes(r.where));
        assert.equal(r.settled, r.outcome !== "not settled");
      }
      // The waits do not overlap into more than one second in all.
      const from = Math.min(...rows.map((r) => Date.parse(r.startedAt)));
      const to = Math.max(...rows.map((r) => Date.parse(r.startedAt) + r.waitedMs));
      assert.ok(to - from <= 1_000, `${to - from} ms in all`);
      assert.equal(on.w.sim.oversellAttempts, 0);
    });
  }
}

test("an unclear raise (503), then both exits really cancelled: the cancel report held at most 1 s, told on, sold; the hold is stored with its outcome and the position's row has the real time without a stop", async () => {
  const w = await trailRig();
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  w.sim.refuseReplaceIf = () => 503;
  await w.prints("AAA", 101);
  const t0 = w.sim.simMs;
  await loseBoth(w, id);
  await w.go(15_000, 50);
  const sold = w.sim.sellLog[0]!.at - t0;
  assert.ok(sold <= 1_200, `${sold} ms`);
  const [hold] = w.rows("stop_raise_wait").filter((r) => r.where === "cancel report");
  assert.deepEqual([hold.settled, hold.outcome, hold.waitedMs <= 1_000], [false, "not settled", true]);
  await w.go(12_000, 500);
  const [end] = w.rows("stop_raise_ended");
  assert.ok(end.withoutStopMs >= sold && end.withoutStopMs <= sold + 2_500, `${end.withoutStopMs}, sold ${sold} ms after`);
  assert.equal(end.exitedBy, "market sale");
});

test("sell gate: the row of a sell that waited says both symbols and how the raise really ended", async () => {
  const w = await trailRig();
  await w.hold("AAA", 10, 100);
  await w.go(11_000);
  let answer: (v: unknown) => void = () => undefined;
  const rep = w.sim.replaceOrder.bind(w.sim);
  (w.sim as any).replaceOrder = (...a: any[]) => new Promise((_res, rej) => (answer = () => rej(new Error("aborted (test)"))));
  await w.prints("AAA", 101);
  const gate = (w.r.worker as any).sellGate;
  const s = gate.sell({ symbol: "BBB", qty: 1, clientOrderId: "cyrus-x-20261102-BBB-q", reason: "daily loss stop (retry)" });
  await w.go(1_000, 100);
  answer(null);
  await s;
  await settle();
  const [r] = w.rows("stop_raise_wait");
  assert.deepEqual([r.where, r.raiseSymbol, r.saleSymbol, r.settled, r.outcome, r.waitedMs, r.nearLimit], ["sell gate", "AAA", "BBB", false, "not settled", 1_000, true]);
  (w.sim as any).replaceOrder = rep;
});

// ------------------------------------- group 2, finding 1: exits and time without a stop -------------------------------------
test("the ended row: a raised stop in one piece is 0; a market sale of a lost position its measured time; nothing seen is null", async () => {
  const a = await raised();
  a.w.sim.triggerBracketStop(a.id, 99.9);
  await settle();
  await a.w.go(12_000);
  assert.deepEqual([a.w.rows("stop_raise_ended")[0].exitedBy, a.w.rows("stop_raise_ended")[0].withoutStopMs, a.w.rows("stop_raise_ended")[0].endedWhy], ["raised stop", 0, ENDED_WHY.stop]);
  const b = await raised();
  const t0 = b.w.sim.simMs;
  await loseBoth(b.w, b.id);
  await b.w.go(15_000);
  const e = b.w.rows("stop_raise_ended")[0];
  assert.equal(e.exitedBy, "market sale");
  assert.ok(e.withoutStopMs > 0 && e.withoutStopMs === b.w.sim.sellLog[0]!.at + b.w.sim.sellFillDelayMs - t0, `${e.withoutStopMs}`);
  const c = await raised();
  await c.w.setLive(false);
  c.w.sim.triggerBracketStop(c.id, 99.9);
  await c.w.go(25_000, 500);
  assert.deepEqual([c.w.rows("stop_raise_ended")[0].exitedBy, c.w.rows("stop_raise_ended")[0].withoutStopMs, c.w.rows("stop_raise_ended")[0].updatesDropped], ["not seen by the live updates", null, true]);
});

test("the live updates down while the raised stop is lost: never 0: measured from Alpaca's own cancel time once all its sales were seen, else null", async () => {
  const { w, id } = await raised();
  await w.setLive(false);
  const t0 = w.sim.simMs;
  await loseBoth(w, id);
  await w.go(300, 100);
  await w.setLive(true); // back before the sale
  await w.go(40_000, 250);
  const e = w.rows("stop_raise_ended")[0];
  assert.ok(e.withoutStopMs === null || e.withoutStopMs >= w.sim.sellLog[0]!.at - t0, `${e.withoutStopMs}`);
  assert.notEqual(e.withoutStopMs, 0);
});

test("a remainder under an exit pair: its time without a stop is the real gap to the pair; the pair's stop leg, or the moved pair, named as the exit", async () => {
  for (const exit of ["stop", "moved"] as const) {
    const { w, id } = await raised({ pair: true });
    const t0 = w.sim.simMs;
    w.sim.partialTakeProfitLive(id, 3, 120);
    await settle();
    await w.go(10_000);
    const gap = w.sim.pairLog[0]!.at - t0;
    assert.ok(gap > 0);
    if (exit === "stop") {
      w.sim.setPrice("AAA", 99.5);
      w.sim.triggerPairStop("AAA");
      await settle();
      await w.go(12_000);
    } else {
      w.r.setNow("2026-11-02T16:29:59.900Z");
      await w.r.worker.tick();
      await settle();
      await w.go(45_000, 250);
    }
    const e = w.rows("stop_raise_ended")[0];
    assert.equal(e.exitedBy, exit === "stop" ? "exit pair's stop" : "moved exit pair");
    assert.ok(Math.abs(e.withoutStopMs - gap) <= 300, `${e.withoutStopMs}, the pair was placed after ${gap}`);
    assert.equal(e.endedWhy, ENDED_WHY.guard);
    assert.deepEqual(e.exits.map((x: any) => [x.by, x.qty]), [["take-profit", 3], [exit === "stop" ? "exit pair's stop" : "moved exit pair", 7]]);
    assert.equal(w.sim.replaceLog.filter((x) => x.change.stopPrice !== undefined).length, 1, "the pair's stop never raised");
  }
});

test("the first news of a raise is its stop's fill: labelled the raised stop; a position never raised: its first stop; a take-profit filled whole; a close-out move: each its own `endedWhy`", async () => {
  const w = await trailRig();
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  const real = w.sim.onOrderEvent!;
  w.sim.onOrderEvent = (ev, o, t) => (ev === "replaced" ? undefined : real(ev, o, t));
  w.sim.keepReplacedLegs = true; // (the replaced leg named)
  await w.prints("AAA", 101);
  w.sim.triggerBracketStop(id, 99.9);
  await settle();
  await w.go(12_000);
  assert.deepEqual(w.rows("stop_raise_ended")[0].exits.map((x: any) => x.by), ["raised stop"]);
  const v = await trailRig();
  const i2 = await v.hold("BBB", 10, 100);
  await v.go(11_000);
  v.sim.triggerBracketStop(i2, 98.9);
  await settle();
  await v.go(12_000);
  assert.deepEqual([v.rows("stop_raise_ended")[0].exitedBy, v.rows("stop_raise_ended")[0].raisesSent, v.rows("stop_raise_ended")[0].endedWhy], ["its first stop", 0, ENDED_WHY.stop]);
  const x = await raised();
  x.w.sim.partialTakeProfitLive(x.id, 10, 120);
  await settle();
  await x.w.go(12_000);
  assert.deepEqual([x.w.rows("stop_raise_ended")[0].exitedBy, x.w.rows("stop_raise_ended")[0].endedWhy], ["take-profit", ENDED_WHY.whole]);
  const y = await raised();
  y.w.r.setNow("2026-11-02T16:29:59.900Z");
  await y.w.r.worker.tick();
  await settle();
  await y.w.go(20_000, 250);
  assert.deepEqual([y.w.rows("stop_raise_ended")[0].exitedBy, y.w.rows("stop_raise_ended")[0].endedWhy, y.w.rows("stop_raise_ended")[0].withoutStopMs], ["moved take-profit", ENDED_WHY.move, 0]);
});

test("many partial fills: one line an order, the last fill decides how it exited, every share counted", async () => {
  const { w, id } = await raised({}, undefined, 40);
  const st = w.stopOf(id);
  for (let i = 1; i <= 20; i++) {
    st.filledQty = i * 2;
    st.filledAvgPrice = 99.9;
    st.status = i === 20 ? "filled" : "partially_filled";
    (w.sim as any).removeShares("AAA", 2, 99.9);
    w.sim.onOrderEvent!(i === 20 ? "fill" : "partial_fill", structuredClone(st), w.sim.simMs + i);
  }
  for (const l of w.entry(id).legs) if (l.type === "limit") l.status = "canceled";
  await settle();
  await w.go(12_000);
  const e = w.rows("stop_raise_ended")[0];
  // Group 2 of 2026-12-07 (logging only): one stop that sold every share in pieces is 0 (it was null before).
  assert.deepEqual([e.exitedBy, e.soldSeen, e.exitOrders, e.exits[0].pieces, e.withoutStopMs], ["raised stop", 40, 1, 20, 0]);
});

test("the stop's end learned from a list or a lookup counts too (not only the live updates)", async () => {
  const { w, id } = await raised();
  const st = w.stopOf(id);
  const at = new Date(w.sim.simMs).toISOString();
  w.r.worker.trail.learn({ ...structuredClone(st), status: "canceled", canceledAt: at }, "order list", w.sim.simMs);
  assert.equal(w.r.worker.trail.position(id)!.gapFromMs, Date.parse(at));
});

test("a position that cannot be trailed (not uncapped) is not tracked and has no ended row", async () => {
  const w = await trailRig();
  const id = await w.hold("AAA", 10, 100, { take: 102 });
  await w.go(11_000);
  assert.equal(w.r.worker.trail.position(id), null);
  w.sim.triggerBracketStop(id, 98.9);
  await settle();
  await w.go(12_000);
  assert.equal(w.rows("stop_raise_ended").length, 0);
});

// ------------------------------------- group 2, finding 3: a restart -------------------------------------
test("a restart keeps the counts (raises, refusals, unclear), marks the row rebuilt, and gives a raise in flight its row", async () => {
  const { w, id } = await raised();
  await w.prints("AAA", 102);
  w.sim.refuseReplaceIf = () => 422;
  await w.prints("AAA", 103);
  w.sim.refuseReplaceIf = null;
  await w.go(11_000, 500);
  const real = w.sim.onOrderEvent!;
  w.sim.onOrderEvent = (ev, o, t) => (o.side === "sell" ? undefined : real(ev, o, t));
  w.sim.replaceAnswerMs = 5_000; // the answer never comes; the worker dies now
  await w.prints("AAA", 104);
  w.sim.replaceAnswerMs = 0;
  await settle();
  assert.equal(w.rows("stop_raise").length, 3, "two in force, one refused; the fourth is in flight");
  const saved = (await w.store.getControl<any>(trailStateKey(D))).entries[id];
  assert.deepEqual([saved.sent, saved.inForce, saved.refusals, Boolean(saved.pending)], [4, 2, 1, true]);
  const v = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 3_000).toISOString() });
  await v.prints("AAA", 104); // (its first print starts the read of the day's counts)
  await v.go(22_000, 500);
  const [row] = v.rows("stop_raise");
  assert.deepEqual([row.outcome, row.newStop, row.afterRestart, row.settledBy.startsWith("order list")], ["in force", 102.95, true, true]);
  v.sim.triggerBracketStop(id, 102.9);
  await settle();
  await v.go(12_000);
  const [end] = v.rows("stop_raise_ended");
  assert.deepEqual([end.raisesSent, end.raisesInForce, end.refusals, end.rebuilt, end.firstStop], [4, 3, 1, true, 99]);
});

test("a raise in flight at a restart whose entry was closed meanwhile still has a row", async () => {
  const { w, id } = await raised();
  const real = w.sim.onOrderEvent!;
  w.sim.onOrderEvent = (ev, o, t) => (o.side === "sell" ? undefined : real(ev, o, t));
  w.sim.refuseReplaceIf = () => 503;
  await w.prints("AAA", 102);
  w.sim.refuseReplaceIf = null;
  w.sim.triggerBracketStop(id, 99.9);
  const other = await w.hold("BBB", 10, 100);
  await settle();
  await w.store.updateOrder(id, { closedAt: new Date(w.sim.simMs).toISOString() });
  const v = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 3_000).toISOString() });
  await v.go(12_000, 500);
  await v.prints("BBB", 101);
  await v.go(70_000, 1_000);
  const rows = v.rows("stop_raise").filter((r) => r.symbol === "AAA");
  assert.deepEqual(rows.map((r) => [r.outcome, r.afterRestart]), [["not known", true]]);
  assert.ok(other);
});

test("a database that does not answer (nor fail): the day's counts never read: no raise, nothing held up; a write never answered: raises go on", async () => {
  for (const what of ["read", "write"] as const) {
    const w = await trailRig();
    const id = await w.hold("AAA", 10, 100);
    const get = w.store.getControl.bind(w.store);
    const set = w.store.setControl.bind(w.store);
    const never = new Promise<never>(() => undefined);
    (w.store as any).getControl = (k: string) => (what === "read" && k === trailStateKey(D) ? never : get(k));
    if (what === "read") (w.r.worker.trail as any).stateDay = null; // as at a start: the day's counts not read yet
    (w.store as any).setControl = (k: string, v: unknown) => (what === "write" && k === trailStateKey(D) ? never : set(k, v));
    await w.go(11_000);
    await w.prints("AAA", 101);
    await w.prints("AAA", 102);
    await w.go(1_000);
    assert.equal(w.sim.replaceLog.length, what === "read" ? 0 : 2);
    const t0 = w.sim.simMs;
    w.sim.partialTakeProfitLive(id, 3, 120);
    await settle();
    await w.go(10_000);
    assert.ok(w.sim.stopLog[0]!.at - t0 < 4_000);
  }
});

test("the stop flag read hangs: the raise is dropped when it comes late, another position is not raised meanwhile, nothing else waits; Alpaca's remaining is read again before the first request", async () => {
  const w = await trailRig();
  await w.hold("AAA", 10, 100);
  await w.go(11_000);
  const get = w.store.getControl.bind(w.store);
  let release: () => void = () => undefined;
  const late = new Promise<void>((r) => (release = r));
  let hang = true;
  (w.store as any).getControl = async (k: string) => {
    if (k === CONTROL_STOP && hang) await late;
    return get(k);
  };
  const trail: any = w.r.worker.trail;
  trail.d.stopFlagOn = async () => ((await w.store.getControl<any>(CONTROL_STOP))?.on === true);
  await w.prints("AAA", 101);
  w.r.setNow(new Date(w.sim.simMs + 20_000).toISOString());
  hang = false;
  release();
  await settle();
  assert.equal(w.sim.replaceLog.length, 0, "read too slowly: dropped");
  // Fresh prints while it hangs: still dropped, because the flag itself was read too slowly.
  await w.go(11_000, 500);
  let go2: () => void = () => undefined;
  trail.d.stopFlagOn = () => new Promise<boolean>((r) => (go2 = () => r(false)));
  await w.prints("AAA", 101);
  await w.go(5_000, 500);
  await w.prints("AAA", 101);
  go2();
  await settle();
  assert.equal(w.sim.replaceLog.length, 0, "5 s for the flag: dropped though the prints are fresh");
  // Remaining falls while the flag is read: no request is made.
  await w.go(21_000, 500);
  const real = trail.d.remaining;
  trail.d.stopFlagOn = async () => {
    trail.d.remaining = () => 99;
    return false;
  };
  await w.print("AAA", 101);
  const before = w.sim.requests;
  await w.print("AAA", 101);
  assert.equal(w.sim.requests - before, 0);
  trail.d.remaining = real;
  assert.equal(w.sim.replaceLog.length, 0);
});

// ------------------------------------- the row's own figures -------------------------------------
test("the raise's row: the two trades' ages the right way round, the remaining before its first request, the time to settle, and Alpaca's answer even when the live update came first", async () => {
  const w = await trailRig();
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  await w.print("AAA", 101);
  await w.go(3_000, 500);
  w.sim.pendingReplaceMs = 250;
  w.r.governor.observe({ path: "/v2/account", status: 200, limit: 200, remaining: 151, reset: null });
  await w.print("AAA", 101);
  await w.go(1_000, 50);
  const [r] = w.rows("stop_raise");
  assert.equal(r.ageMs, 0);
  assert.ok(r.olderAgeMs >= 3_000 && r.olderAgeMs < 3_500, `${r.olderAgeMs}`);
  assert.equal(r.remaining, 151);
  assert.equal(r.msToSettle, 250);
  assert.ok(r.answeredAt !== null && r.clientIdKept === true);
  // The live update first, the answer after.
  const v = await trailRig();
  await v.hold("AAA", 10, 100);
  await v.go(11_000);
  v.sim.keepReplacedLegs = true;
  v.sim.replaceAnswerMs = 400;
  await v.prints("AAA", 101);
  await v.go(1_000, 100);
  const [q] = v.rows("stop_raise");
  assert.deepEqual([q.outcome, q.settledBy, q.clientIdKept], ["in force", "live update", true]);
  assert.ok(Date.parse(q.answeredAt) - Date.parse(q.sentAt) >= 400);
  assert.equal(v.rows("stop_raise").length, 1);
  assert.ok(id);
});

test("refusals by cause, and which count toward the 3", async () => {
  const causes: any[] = [];
  for (const how of ["422", "429", "rejected", "unclear", "filled"] as const) {
    const w = await trailRig();
    const id = await w.hold("AAA", 10, 100);
    await w.go(11_000);
    if (how === "422") w.sim.refuseReplaceIf = () => 422;
    if (how === "429") w.sim.refuseReplaceIf = () => 429;
    if (how === "rejected") w.sim.rejectReplaceAfterMs = 50;
    if (how === "unclear") w.sim.refuseReplaceIf = () => 503;
    if (how === "filled") w.sim.pendingReplaceMs = 500;
    await w.prints("AAA", 101);
    if (how === "filled") {
      w.sim.triggerBracketStop(id, 98.9);
      await settle();
    }
    await w.go(9_000, 250);
    const [r] = w.rows("stop_raise");
    causes.push([how, r.outcome, r.cause, r.countsToward3, r.unclear]);
  }
  assert.deepEqual(causes, [
    ["422", "refused", "refused by Alpaca", true, false],
    ["429", "refused", "rate limit (429)", true, false],
    ["rejected", "refused", "rejected by Alpaca", true, false],
    ["unclear", "refused", "unclear, settled by a look", true, true],
    ["filled", "refused", "the old stop filled first", false, false],
  ]);
});

test("a raise stopped by the gate after it asked Alpaca has its own row (no replace, not a refusal)", async () => {
  const w = await trailRig();
  await w.hold("AAA", 10, 100);
  await w.go(11_000);
  (w.sim as any).positionsMap.set("AAA", { qty: 9, avg: 100 });
  await w.prints("AAA", 101);
  const [r] = w.rows("stop_raise_dropped");
  assert.deepEqual([r.symbol, r.requests, r.waitMs, /9 (AAA|held)|10 AAA named, 9 held/.test(r.why)], ["AAA", 3, 10_000, true]); // open orders (2 pages), positions
  assert.equal(w.rows("stop_raise").length, 0);
});

test("held back counts raises, not prints", async () => {
  const w = await trailRig();
  await w.hold("AAA", 10, 100);
  await w.go(11_000);
  w.r.governor.observe({ path: "/v2/account", status: 200, limit: 200, remaining: 60, reset: null });
  for (let i = 0; i < 30; i++) await w.print("AAA", 101);
  const t = w.r.worker.trail.takeMinute()!;
  assert.deepEqual(t.heldBack, { "Alpaca's remaining under 100": 1, "no two trades": 1 });
});

// ------------------------------------- budgets -------------------------------------
test("a raise is three requests at most, whatever happens: no client retry of its reads, a read that fails ends it, remaining read again before the replace, its lookup only with remaining 100 or more and within the same caps", async () => {
  const w = await trailRig();
  await w.hold("AAA", 10, 100);
  await w.go(11_000);
  const scope = await import("../src/request-scope.ts");
  const seen: boolean[] = [];
  const lp = w.sim.listOrdersPaged.bind(w.sim);
  (w.sim as any).listOrdersPaged = async (st: any, a: any, p: any) => {
    if (st === "open") seen.push(scope.retryAllowedInScope(), scope.currentTag() === "raise");
    return lp(st, a, p);
  };
  // Remaining falls during its own reads (other work): dropped before the replace.
  const pos = w.sim.listPositions.bind(w.sim);
  (w.sim as any).listPositions = async () => {
    const r = await pos();
    if (scope.currentTag() === "raise") w.r.governor.observe({ path: "/v2/positions", status: 200, limit: 200, remaining: 90, reset: null });
    return r;
  };
  await w.prints("AAA", 101);
  assert.deepEqual(seen, [false, true], "the client may not retry inside a raise");
  assert.equal(w.sim.replaceLog.length, 0);
  assert.equal(w.rows("stop_raise_dropped")[0].why, "Alpaca's remaining fell under 100");
  (w.sim as any).listPositions = pos;
  // The lookup of an unclear raise: not under 100; with room, once.
  await w.go(12_000, 500);
  w.sim.refuseReplaceIf = () => 503;
  const real = w.sim.onOrderEvent!;
  w.sim.onOrderEvent = (ev, o, t) => (o.side === "sell" ? undefined : real(ev, o, t));
  w.sim.freeze();
  let looks = 0;
  const get = w.sim.getOrderById.bind(w.sim);
  (w.sim as any).getOrderById = async (x: string) => (looks++, get(x));
  await w.prints("AAA", 101);
  for (let i = 0; i < 4; i++) {
    (w.r.worker.trail as any).d.remaining = () => 99;
    w.r.worker.trail.tick();
    await w.go(2_000, 500);
  }
  (w.r.worker.trail as any).d.remaining = () => w.r.governor.budget();
  assert.equal(looks, 0, "under 100");
  w.r.governor.observe({ path: "/v2/account", status: 200, limit: 200, remaining: 150, reset: null });
  await w.go(6_000, 500);
  assert.equal(looks, 1);
  assert.equal(w.rows("stop_raise")[0].cause, "unclear, settled by a look");
});

// ------------------------------------- trail off, stop and resume, another day -------------------------------------
test("`trail on uncapped` again the same day trails the earlier uncapped positions again, from where their stop stands, never down (and with the one-line switch off it does not)", async () => {
  for (const again of [true, false]) {
    TRAIL_AGAIN_AFTER_OFF.on = again;
    try {
      const { w, id } = await raised();
      await w.prints("AAA", 102);
      assert.equal(w.stopOf(id).stopPrice, 100.97);
      w.r.ownerSays("trail off", new Date(w.sim.simMs).toISOString());
      await w.go(6_000);
      await w.prints("AAA", 104);
      assert.deepEqual(w.rows("trail_switch").map((r) => [r.on, r.was]), [[true, false], [false, true]]);
      assert.equal(w.sim.replaceLog.length, 2, "off");
      w.r.ownerSays("trail on uncapped", new Date(w.sim.simMs).toISOString());
      await w.go(6_000);
      await w.prints("AAA", 101.5); // below: never down
      assert.equal(w.sim.replaceLog.length, 2);
      await w.prints("AAA", 104);
      assert.deepEqual(w.sim.replaceLog.map((x) => x.change.stopPrice), again ? [99.98, 100.97, 102.95] : [99.98, 100.97]);
    } finally {
      TRAIL_AGAIN_AFTER_OFF.on = true;
    }
  }
});

test("`stop`, then `resume`: no raise while the flag is on (stops stay), and trailing comes back on its own after resume", async () => {
  const { w, id } = await raised();
  w.r.ownerSays("stop", new Date(w.sim.simMs).toISOString());
  await w.go(6_000);
  for (const p of [102, 103]) await w.prints("AAA", p);
  assert.equal(w.sim.replaceLog.length, 1);
  assert.equal(w.stopOf(id).stopPrice, 99.98);
  w.r.ownerSays("resume", new Date(w.sim.simMs).toISOString());
  await w.go(16_000, 500);
  await w.prints("AAA", 103);
  assert.equal(w.stopOf(id).stopPrice, 101.96);
});

test("a live-updates stream started afresh after one that ended while down (the next day): raises come back by themselves", async () => {
  const w = await trailRig();
  await w.hold("AAA", 10, 100);
  await w.go(11_000);
  await w.setLive(false);
  const worker: any = w.r.worker;
  worker.endOrderStream();
  worker.startOrderStream(D); // as the next morning does
  await w.r.orderStreamStatus("connecting");
  await w.go(1_000);
  await w.r.orderStreamStatus("live");
  await w.go(21_000, 500);
  await w.prints("AAA", 101);
  assert.equal(w.sim.replaceLog.length, 1);
});

test("a partial fill of the old stop while a raise is pending: the new stop is doubted, not called rejected: shown in force later it is taken", async () => {
  const w = await trailRig();
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  w.sim.pendingReplaceMs = 800;
  await w.prints("AAA", 101);
  const old = w.entry(id).legs.find((l) => l.type === "stop")!;
  w.sim.onOrderEvent!("partial_fill", { ...structuredClone(old), filledQty: 1, status: "partially_filled" }, w.sim.simMs);
  await settle();
  const p = w.r.worker.trail.position(id)!;
  const nu = w.sim.replaceLog[0]!.newId;
  assert.equal(p.rejected.has(nu), false);
  await w.go(2_000, 100);
  assert.equal(w.r.worker.trail.position(id)!.stopId, nu, "taken when Alpaca shows it");
  assert.equal(w.rows("stop_raise_late").length, 1);
  assert.deepEqual([w.rows("stop_raise_late")[0].oldStop, w.rows("stop_raise_late")[0].stopPrice, typeof w.rows("stop_raise_late")[0].clientId], [99, 99.98, "string"]);
});

// ------------------------------------- an exit pair is never raised (Michael's answer 2) -------------------------------------
test("an exit pair is never raised: a remainder under its pair, the price rising for minutes, before and after a restart and after `trail on` again: no replace ever names the pair or its stop", async () => {
  const { w, id } = await raised({ pair: true });
  w.sim.partialTakeProfitLive(id, 3, 120);
  await settle();
  await w.go(10_000);
  const pair = w.sim.orders.find((o) => o.orderClass === "oco")!;
  const ids = new Set([pair.id, ...pair.legs.map((l) => l.id)]);
  const n = w.sim.replaceLog.length;
  const rise = async (x: TrailRig, from: number) => {
    for (let i = 0; i < 8; i++) {
      await x.prints("AAA", from + i);
      await x.go(6_000, 1_000);
    }
  };
  await rise(w, 103);
  w.r.ownerSays("trail on uncapped", new Date(w.sim.simMs).toISOString());
  await w.go(6_000);
  await rise(w, 108);
  const v = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 5_000).toISOString() });
  await v.go(11_000);
  await rise(v, 112);
  assert.equal(w.sim.replaceLog.length, n);
  assert.ok(w.sim.replaceLog.every((x) => !ids.has(x.id)));
  assert.equal(pair.legs[0]!.stopPrice, 99.98);
  assert.equal(w.sim.heldQty("AAA"), 7);
  void TRAIL_PHASE;
});

// ------------------------------------- counted apart: Michael's answer 1 -------------------------------------
import { RequestBudget, Reservation } from "../src/request-budget.ts";
import { chargeFromScope, requestScope } from "../src/request-scope.ts";
test("counted apart: over random sequences of P1 tries, P2 tries, stuck retries and close-out retries, every admission, refusal, time, hold, give-way and statistic is exactly the same with raises at their cap running beside them (Alpaca's remaining the same)", () => {
  const sequence = (seed: number, raises: boolean): { out: unknown[]; raises: number } => {
    let s = (seed * 2654435761) >>> 0;
    const rand = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
    let now = 1_000_000;
    const left = Array.from({ length: 700 }, () => 60 + Math.floor(rand() * 140)); // Alpaca's remaining, the same both times
    const b = new RequestBudget({ now: () => now, remaining: () => left[Math.floor((now - 1_000_000) / 1_000) % left.length]! });
    const out: unknown[] = [];
    const open: Array<{ r: Reservation; until: number; left: number }> = [];
    const raiseAt: number[] = [];
    for (let i = 0; i < 2_400; i++) {
      now += 250;
      for (const o of [...open]) {
        if (o.left > 0 && rand() < 0.6) o.left--, requestScope.run(o.r.scope(), () => (chargeFromScope("/v2/x"), b.onSend("/v2/x")));
        if (now >= o.until) o.r.end(), open.splice(open.indexOf(o), 1);
      }
      const roll = rand();
      const kind = roll < 0.06 ? "stuck" : roll < 0.1 ? "closeout" : roll < 0.14 ? "loss" : roll < 0.2 ? "lag" : roll < 0.23 ? "look" : null;
      if (kind) {
        const n = kind === "stuck" ? 10 : kind === "closeout" ? 20 + Math.floor(rand() * 41) : kind === "loss" ? 15 : kind === "lag" ? 3 + Math.floor(rand() * 8) : 2;
        const r = kind === "stuck" ? b.tryReserve("P1", n, { label: kind, minuteCap: 60 }) : kind === "closeout" ? b.tryReserve("P1", n, { label: kind, fiveSec: false, closeOut: true }) : kind === "lag" ? b.tryReserve("P2", n, { label: kind, waitKey: "list lag recheck" }) : b.tryReserve("P1", n, { label: kind });
        if (r instanceof Reservation) open.push({ r, until: now + 500 + Math.floor(rand() * 3_000), left: n });
        out.push([i, kind, r instanceof Reservation ? "granted" : { why: r.why, at: r.at, floorShort: r.floorShort ?? null }]);
      }
      if (rand() < 0.1) out.push([i, "room", b.roomFor("P1", 10, true, 2, 60), b.givingWayReason(), b.urgentRoom(1), b.inUse()]);
      if (raises && raiseAt.filter((t) => now - t < 60_000).length < 12 && raiseAt.filter((t) => now - t < 5_000).length < 3) {
        raiseAt.push(now);
        for (let k = 0; k < 3; k++) requestScope.run({ tag: "raise", reservation: { charge: () => undefined, retryRoomLeft: () => 0 } }, () => (chargeFromScope("/v2/x"), b.onSend("/v2/x")));
      }
      if (i % 240 === 239) {
        const m = b.takeMinute();
        const { raise, ...sent } = m.sent;
        out.push([i, { ...m, sent }, raise === undefined ? "none" : "raises"].slice(0, 2));
      }
    }
    return { out, raises: raiseAt.length };
  };
  let n = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const a = sequence(seed, false);
    const b = sequence(seed, true);
    n += b.raises;
    assert.ok(b.raises > 90);
    assert.deepEqual(b.out, a.out, `seed ${seed}`);
  }
  assert.ok(n > 4_000);
});

// ------------------------------------- the reviewers' surviving mutations -------------------------------------
import { TRAIL_CAPPED, whyNotWhole } from "../src/trail.ts";
import { LOAD_AFTERNOON_PHASE } from "../src/load-mode.ts";

test("every reason a raise stands aside for, one by one: the close-out flags, positions carried over, the afternoon window's quiet time, any sale, and this entry's own protection work", async () => {
  const w = await trailRig();
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  const k: any = w.r.worker;
  const blocked = () => k.trailBlocked("AAA", id);
  assert.equal(blocked(), null);
  const flag = (set: () => void, unset: () => void, why: RegExp) => {
    set();
    assert.match(String(blocked()), why);
    unset();
    assert.equal(blocked(), null);
  };
  for (const name of ["closingOut", "middayOwnsSelling"]) flag(() => (k[name] = true), () => (k[name] = false), /close-out/);
  for (const name of ["closeout", "carried", "midday"]) flag(() => k.inflight.add(name), () => k.inflight.delete(name), /close-out/);
  flag(() => (k.notFlat = true), () => (k.notFlat = false), /carried over/);
  const liq = k.liquidator.isLiquidating;
  flag(() => (k.liquidator.isLiquidating = () => true), () => (k.liquidator.isLiquidating = liq), /a sale/);
  const busy = k.loop.busy;
  flag(() => (k.loop.busy = (x: string) => x === id), () => (k.loop.busy = busy), /protection work on this position/);
  for (const name of ["stuck", "freshStops", "bareSeen", "liveStopCancelled"]) flag(() => k.syncMemory[name].set(id, {}), () => k.syncMemory[name].delete(id), /protection work on this position/);
  flag(() => k.syncMemory.timedOutStops.set("x", id), () => k.syncMemory.timedOutStops.delete("x"), /protection work on this position/);
  for (const name of ["stopCancelPending", "lostExitsPending"]) flag(() => k[name].set(id, { symbol: "AAA", at: 0, tries: 0 }), () => k[name].delete(id), /protection work on this position/);
  const day = k.lastDay;
  const start = new Date(w.sim.simMs - 30 * 60_000 + 5_000).toISOString(); // its 30 minutes end in 5 s
  flag(() => (k.lastDay = { ...day, phases: { ...day.phases, [LOAD_AFTERNOON_PHASE]: start } }), () => (k.lastDay = day), /close-out/);
  flag(() => (k.sessionForSync = null), () => (k.sessionForSync = { day, closeAt: day.closeAt }), /session/);
});

test("the last word, right before the replace: whatever changed while the raise read (a sale, the position's end, the live updates, its stop, its price) drops it, with no replace", async () => {
  for (const how of ["blocked", "ended", "live", "stop", "price", "off"] as const) {
    const w = await trailRig();
    const id = await w.hold("AAA", 10, 100);
    await w.go(11_000);
    const trail: any = w.r.worker.trail;
    const p = trail.byEntry.get(id);
    const pos = w.sim.listPositions.bind(w.sim);
    (w.sim as any).listPositions = async () => {
      const r = await pos();
      if (how === "blocked") (w.r.worker as any).closingOut = true;
      if (how === "ended") trail.end(p, ENDED_WHY.guard);
      if (how === "live") trail.d.live = () => false;
      if (how === "stop") p.stopId = "another";
      if (how === "price") await w.r.trade("AAA", 100.1, new Date(w.sim.simMs).toISOString());
      if (how === "off") (w.r.worker as any).lastDay = { ...(w.r.worker as any).lastDay, phases: { ...(w.r.worker as any).lastDay.phases, [TRAIL_PHASE]: "off" } };
      return r;
    };
    await w.prints("AAA", 101);
    for (let i = 0; i < 5; i++) await settle();
    assert.equal(w.sim.replaceLog.length, 0, how);
    assert.equal(w.rows("stop_raise_dropped").length, 1, `${how}: ${JSON.stringify(trail.takeMinute())}`);
    assert.equal(w.rows("stop_raise").length, 0);
    (w.r.worker as any).closingOut = false;
  }
  void whyNotWhole;
});

test("one raise in flight in the whole account: another position's waits for it to settle (dropped, not queued), at most 2 s; the sell queue not empty: dropped, nothing asked, no raise counted", async () => {
  const w = await trailRig();
  await w.hold("AAA", 10, 100);
  await w.hold("BBB", 10, 100);
  await w.go(11_000);
  w.sim.pendingReplaceMs = 5_000;
  await w.prints("AAA", 101);
  await w.prints("BBB", 101);
  assert.equal(w.sim.replaceLog.length, 1);
  await w.go(2_000, 100);
  w.sim.pendingReplaceMs = 0;
  await w.prints("BBB", 101);
  assert.equal(w.sim.replaceLog.length, 2);
  const trail: any = w.r.worker.trail;
  const gate = trail.d.gate();
  await w.go(6_000, 500);
  const idle = gate.idle;
  gate.idle = () => false;
  const before = w.sim.requests;
  const sends = trail.sends.length;
  trail.takeMinute();
  await w.prints("BBB", 102);
  assert.equal(w.sim.requests, before);
  assert.equal(trail.sends.length, sends);
  assert.deepEqual(trail.takeMinute().heldBack, { "the sell queue is not empty": 1 });
  gate.idle = idle;
});

test("tracked while capped was allowed, then not: never raised; demoted positions are never raised; a drop during a pending raise demotes", async () => {
  const w = await trailRig();
  TRAIL_CAPPED.on = true;
  let id = "";
  try {
    id = await w.hold("AAA", 10, 100, { take: 110 });
    await w.go(11_000);
  } finally {
    TRAIL_CAPPED.on = false;
  }
  await w.prints("AAA", 101);
  assert.equal(w.sim.replaceLog.length, 0);
  const v = await trailRig();
  const b = await v.hold("BBB", 10, 100);
  await v.go(11_000);
  const p: any = v.r.worker.trail.position(b);
  p.demoted = true;
  await v.prints("BBB", 101);
  assert.equal(v.sim.replaceLog.length, 0);
  p.demoted = false;
  v.sim.pendingReplaceMs = 4_000;
  await v.prints("BBB", 101);
  assert.equal(v.sim.replaceLog.length, 1);
  await v.setLive(false);
  assert.equal(p.demoted, true);
});

test("a raise reverted: what was said of the old stop meanwhile is told on (its cancel, with the take-profit's: both exits lost)", async () => {
  const w = await trailRig();
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  w.sim.pendingReplaceMs = 1;
  const old = structuredClone(w.stopOf(id));
  await w.prints("AAA", 101);
  await w.go(100, 100);
  const nu = structuredClone(w.stopOf(id));
  const e = w.entry(id);
  w.sim.onOrderEvent!("canceled", { ...old, status: "canceled", canceledAt: new Date(w.sim.simMs).toISOString() }, w.sim.simMs);
  const tp = e.legs.find((l) => l.type === "limit")!;
  tp.status = "canceled";
  w.sim.onOrderEvent!("canceled", structuredClone(tp), w.sim.simMs);
  await settle();
  assert.equal(w.rows("exits_lost").length, 0, "the raise stands: nothing lost yet");
  e.legs = [tp, { ...old, status: "canceled", canceledAt: new Date(w.sim.simMs).toISOString() }, { ...nu, status: "rejected" }];
  w.sim.onOrderEvent!("rejected", { ...nu, status: "rejected" }, w.sim.simMs);
  await settle();
  assert.equal(w.rows("exits_lost").length, 1);
  await w.go(10_000);
  assert.deepEqual(w.sim.sellLog.map((s) => s.qty), [10]);
});

test("one entry's own sale names the unsettled new stop in its cancels, and its pause waits for what it cancels itself alone", async () => {
  const w = await trailRig();
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  w.sim.pendingReplaceMs = 1_900;
  await w.prints("AAA", 101);
  const cancels: string[] = [];
  const c = w.sim.cancelOrder.bind(w.sim);
  (w.sim as any).cancelOrder = async (x: string) => (cancels.push(x), c(x));
  const asked: string[][] = [];
  const wait = w.r.worker.cancelSeen.wait.bind(w.r.worker.cancelSeen);
  (w.r.worker.cancelSeen as any).wait = (ids: string[], ms: number) => (asked.push([...ids]), wait(ids, ms));
  w.sim.partialTakeProfitLive(id, 3, 120);
  await settle();
  await w.go(6_000, 100);
  const nu = w.sim.replaceLog[0]!.newId;
  assert.ok(cancels.includes(nu));
  assert.ok(asked.length >= 1 && asked.every((x) => !x.includes(nu)));
});

test("a raised stop seen by its id once is not looked up again at every sync (the walk reads the entry with what is known)", async () => {
  const { w } = await raised({}, (x) => void (x.sim.hideSuccessors = true));
  let looks = 0;
  const get = w.sim.getOrderById.bind(w.sim);
  (w.sim as any).getOrderById = async (x: string) => (looks++, get(x));
  await w.go(65_000, 1_000);
  assert.ok(looks >= 1 && looks <= 5, `${looks} in 65 s: 10 s after the raise at the latest, then every 20 s`);
  assert.ok(w.rows("bare_remainder").length <= 1, "nor taken for bare at every sync");
});

test("the sale's own recount, and its last look, count what the raised stop sold though Alpaca's copy hides it", async () => {
  const { w, id } = await raised({}, (x) => void (x.sim.hideSuccessors = true));
  const liq: any = (w.r.worker as any).liquidator;
  const real = liq.flatten.bind(liq);
  let recount: number | null = null;
  let calls = 0;
  liq.flatten = async (o: any) => {
    if (!o.ownEntryOnly || calls++ > 0) return real(o);
    recount = await o.ownRecount();
    return { flat: false, remaining: ["AAA"], sold: [{ symbol: "AAA", qty: 3 }], errors: [], heldBefore: { AAA: 3 }, heldAfter: { AAA: 0 }, lastLookOk: true };
  };
  const st = w.stopOf(id);
  // The raised stop sells 4 and is cancelled, the take-profit 3: 3 are left.
  w.sim.partialTakeProfitLive(id, 3, 120);
  w.sim.onOrderEvent!("partial_fill", { ...structuredClone(st), status: "partially_filled", filledQty: 4, filledAvgPrice: 99.9 }, w.sim.simMs);
  w.sim.onOrderEvent!("canceled", { ...structuredClone(st), status: "canceled", filledQty: 4, filledAvgPrice: 99.9, canceledAt: new Date(w.sim.simMs).toISOString() }, w.sim.simMs);
  for (const l of w.entry(id).legs) if (l.status !== "filled") l.status = "canceled";
  await settle();
  await w.go(12_000, 500);
  assert.equal(recount, 3);
  assert.deepEqual(w.alerts().filter((t) => /Michael/.test(t)), [], "3 sold of 3: not stuck");
});

test("the sale's last look: what the raised stop sold while the sale ran is counted though Alpaca's copy hides it: not stuck", async () => {
  const { w, id } = await raised({}, (x) => void (x.sim.hideSuccessors = true));
  const liq: any = (w.r.worker as any).liquidator;
  const real = liq.flatten.bind(liq);
  const st = structuredClone(w.stopOf(id));
  const end = (filledQty: number) => w.sim.onOrderEvent!("canceled", { ...st, status: "canceled", filledQty, filledAvgPrice: 99.9, canceledAt: new Date(w.sim.simMs).toISOString() }, w.sim.simMs);
  let calls = 0;
  liq.flatten = async (o: any) => {
    if (!o.ownEntryOnly || calls++ > 0) return real(o);
    end(4); // it turns out the stop had sold 4
    await settle();
    return { flat: false, remaining: ["AAA"], sold: [{ symbol: "AAA", qty: 3 }], errors: [], heldBefore: { AAA: 3 }, heldAfter: { AAA: 0 }, lastLookOk: true };
  };
  w.sim.partialTakeProfitLive(id, 3, 120);
  for (const l of w.entry(id).legs) if (l.status !== "filled") l.status = "canceled";
  await settle();
  await w.go(1_000, 100);
  assert.equal(calls >= 1, true);
  assert.deepEqual(w.alerts().filter((t) => /Michael/.test(t)), []);
});

test("counts in the ended row: an unclear raise; a raise in flight at a restart that never happened settles as refused", async () => {
  const w = await trailRig();
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  w.sim.refuseReplaceIf = () => 503;
  await w.prints("AAA", 101);
  w.sim.refuseReplaceIf = null;
  await settle();
  const saved = (await w.store.getControl<any>(trailStateKey(D))).entries[id];
  assert.ok(saved.pending);
  const v = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 4_000).toISOString() });
  await v.go(20_000, 500);
  const [row] = v.rows("stop_raise");
  assert.deepEqual([row.outcome, row.cause, row.afterRestart, row.unclear], ["refused", "unclear, settled by a look", true, true]);
  v.sim.triggerBracketStop(id, 98.9);
  await settle();
  await v.go(12_000);
  assert.deepEqual([v.rows("stop_raise_ended")[0].unclear, v.rows("stop_raise_ended")[0].refusals], [1, 1]);
});

test("the guard seen only in the order list (the live updates down): the raises end for that reason", async () => {
  const { w, id } = await raised();
  await w.setLive(false);
  w.sim.partialTakeProfitLive(id, 3, 120);
  await w.go(11_000, 500);
  assert.equal(w.r.worker.trail.position(id)!.endedWhy, ENDED_WHY.guard);
});

test("a partial take-profit while a raise is not settled (longer than the wait): the remainder's fresh stop is at the HIGHER of the two prices", async () => {
  for (const pending of [1_900, 9_000]) {
    const w = await trailRig();
    const id = await w.hold("AAA", 10, 100);
    await w.go(11_000, 1_000);
    w.sim.pendingReplaceMs = pending;
    await w.prints("AAA", 101);
    w.sim.partialTakeProfitLive(id, 3, 120);
    await settle();
    await w.go(20_000, 100);
    assert.deepEqual(w.sim.stopLog.map((s) => [s.qty, s.stopPrice]), [[7, 99.98]], `${pending}`);
  }
});

test("a stuck remainder protected later by the remainder route (asRemainder), after a raise: its fresh stop is at the RAISED price", async () => {
  for (const hide of [false, true]) {
    const { w, id } = await raised({}, (x) => void (x.sim.hideSuccessors = hide));
    await w.go(11_000, 500);
    w.sim.cancelMs = 24_000; // the take-profit's cancel lands between two tries
    w.sim.partialTakeProfitLive(id, 3, 120);
    await settle();
    await w.go(90_000, 500);
    assert.ok(w.rows("unprotected_position").some((r) => r.asRemainder === true), "the remainder route");
    assert.deepEqual(w.sim.stopLog.map((s) => [s.qty, s.stopPrice]), [[7, 99.98]], `hide ${hide}`);
    assert.equal(w.sim.sellLog.length, 0);
  }
});

test("one clock, one release: when a sale has used the whole second, a cancel report still held for that raise is told on at that moment, not by its own timer later", async () => {
  const w = await trailRig();
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  w.sim.refuseReplaceIf = () => 503;
  const trail: any = w.r.worker.trail;
  await w.prints("AAA", 101);
  const after = trail.d.after;
  trail.d.after = () => undefined; // the hold's own timer never fires
  const st = w.stopOf(id);
  for (const l of w.entry(id).legs) {
    l.status = "canceled";
    l.canceledAt = l.updatedAt = new Date(w.sim.simMs).toISOString();
    w.sim.onOrderEvent!("canceled", structuredClone(l), w.sim.simMs);
  }
  assert.ok(st);
  await settle();
  assert.equal(w.rows("stop_raise_wait").length, 0, "held");
  const t0 = w.sim.simMs;
  await (w.r.worker as any).liquidator.flatten({ reason: "test", tradeDate: D });
  const rows = w.rows("stop_raise_wait");
  trail.d.after = after;
  assert.ok(rows.some((r) => r.where === "cancel report") && rows.some((r) => r.where === "sale"), JSON.stringify(rows));
  for (const r of rows) assert.ok(r.totalMs <= 1_000 && Date.parse(r.startedAt) + r.waitedMs - t0 <= 1_000, JSON.stringify(r));
});
