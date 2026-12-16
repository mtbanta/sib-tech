// Option Q, piece 1 (Michael's decision 3 of 2026-12-15, about 6:05 PM CT, word for word: "Option Q: Q1, Alpaca's live cancel update starts
// a one-entry try with one lookup, using the one-action-per-entry claim plus a re-check before the order sync acts. I accept the change to the
// one-owner design. The lost-exit sale is included, as a second piece after the exit-pair piece."). The design: builds/c2-proposal-option-q-
// 2026-12-15.md, Q1, the pair route (the lost-exit sale is piece 2). Through the worker and the simulator, with item d's rig
// (capped-partial-2026-12-07.test.ts): a capped entry bought 4 of 9 shares, Alpaca cancelled the rest and both exits.
//   T1/T4: with the "risk" slot held (a long order sync), the live cancel update alone places the fresh stop (or pair), from one lookup;
//   T3b: the lookup still shows the exits held: no action, no retry, the walk decides later;
//   T6: a repeated trigger does nothing (once per entry);
//   T7: the walk's action holds the entry's claim: the try stands aside;
//   T8: the try places the stop inside the walk's await window: the walk's re-check skips; one stop, never above held;
//   T9: the exits' cancels arrive before the fill update;
//   T10: no live updates: no try, today's walk;
//   T11: the lookup fails: handed back, no retry;
//   T12: the exclusions (close-out, the close-out time, the loss stop, another open entry of the symbol, an entry not capped);
//   T14: an entry that is not item d's (not capped) never starts a try.
// T13 (a restart after the pair is placed) is item d's own restart test (capped-partial-2026-12-07.test.ts): a new worker's memory holds no
// trigger, so the try cannot start for an update from before the restart. T5 (HIMS, the lost-exit sale) is piece 2.
// Every test ends on its own (simulated time, bounded loops).
import { test } from "node:test";
import assert from "node:assert/strict";
import { setPhase } from "../src/store.ts";
import { EXIT_PAIR_PHASE } from "../src/exit-pair.ts";
import { STORED_INFO_EVENTS } from "../src/run-log.ts";
import { SimBroker } from "./sim-broker.ts";
import { rig, settle, D } from "./rig.ts";
import { order } from "./helpers.ts";

const STOP = 98.9;
const TAKE = 101.9;

async function setup(o: { pair?: boolean } = {}) {
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  sim.hideFilledParents = true;
  sim.cancelHeldExitsWithEntry = true;
  const logged: Array<{ level: string; event: string; data: any; at: number }> = [];
  const r = rig<SimBroker>({ broker: sim, sleep: sim.sleep, simClock: sim, orderStream: true, log: (level, event, data) => void logged.push({ level, event, data, at: sim.simMs }) });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 1000\napprove\nbracket stop 1% take 2%", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("13:30:00");
  if (o.pair) await setPhase(r.store, D, EXIT_PAIR_PHASE, "on");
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
  const fill = async (n: number, live = true) => {
    const was = e.status;
    sim.partialFillEntry(e.clientOrderId, n, 100.05);
    if (was === "pending_cancel" && e.filledQty < e.qty) e.status = "pending_cancel";
    if (live) await r.orderUpdate(upd("partial_fill", e.filledQty, "partially_filled"));
  };
  const runOn = async (fromMs: number, steps: number, stepMs = 1_000) => {
    for (let k = 1; k <= steps; k++) await r.at(at(fromMs + k * stepMs));
  };
  const ev = (name: string) => logged.filter((x) => x.event === name);
  const w = r.worker as any;
  // The exits' live cancel updates, as Alpaca sends them (each leg with the entry's group id).
  const legUpdates = async () => {
    for (const l of e.legs) await r.orderUpdate({ event: "canceled", order: order({ ...structuredClone(l), status: "canceled", groupId: e.groupId }), positionQty: null, atMs: sim.simMs } as any);
  };
  // Case (i) up to the cancels landing: 2 bought, the 5 second limit's cancel, 2 more while it travels; then (the "risk" slot held, so no
  // order sync or look can run) the entry and both exits cancelled at Alpaca.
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
  return { sim, r, w, logged, e, at, fill, runOn, ev, legUpdates, toLanded, release };
}
type S = Awaited<ReturnType<typeof setup>>;

function recordSells(s: S): Array<[number, number | null, number | null]> {
  const calls: Array<[number, number | null, number | null]> = [];
  const real = s.sim.submitSell.bind(s.sim);
  s.sim.submitSell = async (x: any) => {
    calls.push([x.qty, x.stopPrice ?? null, x.takeProfitPrice ?? null]);
    return real(x);
  };
  return calls;
}

// Kept with exactly one protection for the 4, nothing sold, never above held, one decision row.
function keptOnce(s: S, pair: boolean, n = 4) {
  assert.deepEqual(s.sim.sellLog.map((x) => [x.symbol, x.qty]), [], "nothing sold");
  assert.equal(s.sim.oversellAttempts, 0, "never more than held");
  assert.equal(s.sim.heldQty("AAA"), n, "the position kept");
  if (pair) {
    assert.deepEqual(s.sim.pairLog.map((x) => [x.symbol, x.qty, x.stopPrice, x.takeProfitPrice]), [["AAA", n, STOP, TAKE]], "one exit pair");
    assert.equal(s.sim.stopLog.length, 0);
  } else {
    assert.deepEqual(s.sim.stopLog.map((x) => [x.symbol, x.qty, x.stopPrice]), [["AAA", n, STOP]], "one fresh stop");
    assert.equal(s.sim.pairLog.length, 0);
  }
  assert.equal(s.ev("capped_partial_final").length, 1, "one decision row");
  assert.equal(s.ev("capped_partial_protect").length, 1, "one protect row");
  assert.ok(!s.logged.some((x) => x.level === "error"), s.logged.filter((x) => x.level === "error").map((x) => x.event).join(","));
}

const protections = (s: S) => s.sim.stopLog.length + s.sim.pairLog.length;

for (const pair of [false, true]) {
  test(`T1/T4, pair ${pair ? "on" : "off"}: the "risk" slot held by a long sync, the live cancel update alone places ${pair ? "the exit pair" : "the fresh stop"} for the 4, from one lookup`, async () => {
    const s = await setup({ pair });
    await s.toLanded();
    let lookups = 0;
    const real = s.sim.findOrderByClientId.bind(s.sim);
    s.sim.findOrderByClientId = async (id: string) => (id === s.e.clientOrderId && lookups++, real(id));
    await s.legUpdates();
    for (let i = 0; i < 20; i++) await settle();
    assert.equal(s.ev("exits_lost").length, 1, "the loss was seen");
    assert.equal(protections(s), 1, "protected while the slot is still held");
    const q = s.ev("q_start");
    assert.equal(q.length, 1, JSON.stringify(q.map((x) => x.data)));
    assert.deepEqual([q[0]!.data.piece, q[0]!.data.route, q[0]!.data.attempted, q[0]!.data.freshStopNow], ["exit pair", pair ? "fresh stop or exit pair" : "fresh stop", true, true]);
    assert.ok(typeof q[0]!.data.lookupMs === "number" && typeof q[0]!.data.arrivedAt === "string" && typeof q[0]!.data.alpacaAt === "string");
    assert.equal(s.ev("capped_partial_final")[0]!.data.note, "started by the live cancel update");
    assert.equal(s.ev("capped_partial_final")[0]!.data.foundBy, "lookup");
    // One lookup of its own; the try's own lookup (cleanupSale, unchanged) is the second.
    assert.equal(lookups, 2, "Q's one lookup plus the try's own");
    s.release();
    await s.runOn(7_000, 120);
    keptOnce(s, pair);
    assert.equal(s.ev("q_start").length, 1, "no second try");
    assert.equal(s.ev("q_walk_skipped").length, 0);
  });
}

test("T3b: the lookup still shows the exits held: handed back, no action, no retry; the walk then gives the 4 their stop", async () => {
  const s = await setup();
  await s.toLanded();
  const real = s.sim.findOrderByClientId.bind(s.sim);
  let first = true;
  s.sim.findOrderByClientId = async (id: string) => {
    const o = await real(id);
    if (first && o && id === s.e.clientOrderId) {
      first = false;
      return { ...o, legs: o.legs.map((l) => ({ ...l, status: "held" })) };
    }
    return o;
  };
  await s.legUpdates();
  for (let i = 0; i < 20; i++) await settle();
  const q = s.ev("q_start");
  assert.equal(q.length, 1);
  assert.equal(q[0]!.data.route, "handed back");
  assert.match(q[0]!.data.why, /held\/held/);
  assert.equal(protections(s), 0, "no action by the try");
  s.release();
  await s.runOn(7_000, 120);
  keptOnce(s, false);
  assert.equal(s.ev("q_start").length, 1, "no retry of its own");
  assert.equal(s.ev("capped_partial_final")[0]!.data.note ?? null, null, "decided by the walk");
});

test("T6: a repeated trigger (the update again, then a direct second start) does nothing: one try", async () => {
  const s = await setup();
  await s.toLanded();
  await s.legUpdates();
  await s.legUpdates();
  for (let i = 0; i < 20; i++) await settle();
  await s.w.liveCancelPair(s.e.clientOrderId, "AAA", s.sim.simMs);
  for (let i = 0; i < 20; i++) await settle();
  assert.equal(s.ev("exits_lost").length, 1, "the loss reported once per group");
  assert.equal(s.ev("q_start").length, 1);
  assert.equal(protections(s), 1);
  s.release();
  await s.runOn(7_000, 60);
  keptOnce(s, false);
});

test("T7: the walk's action holds the entry's claim: the try stands aside (a row), the walk decides; one stop", async () => {
  const s = await setup();
  await s.toLanded();
  let free!: () => void;
  await s.w.loop.act(s.e.clientOrderId, "test: the walk's action", () => new Promise<void>((res) => (free = res)));
  await s.legUpdates();
  for (let i = 0; i < 20; i++) await settle();
  const q = s.ev("q_start");
  assert.equal(q.length, 1);
  assert.equal(q[0]!.data.route, "handed back");
  assert.match(q[0]!.data.why, /claim is held/);
  assert.equal(protections(s), 0);
  free();
  s.release();
  await s.runOn(7_000, 120);
  keptOnce(s, false);
});

test("T8: the try places the stop inside the walk's await window (between its read and its action): the walk's re-check skips; one stop, nothing sold, never above held", async () => {
  const s = await setup();
  const sells = recordSells(s);
  await s.toLanded();
  // The next order sync's list read: its copy is taken, then the live cancel update's try runs to the end, then the walk acts on the copy.
  const real = s.sim.listOrdersPaged.bind(s.sim);
  let armed = true;
  (s.sim as any).listOrdersPaged = async (...a: any[]) => {
    const copy = await (real as any)(...a);
    if (armed) {
      armed = false;
      await s.w.liveCancelPair(s.e.clientOrderId, "AAA", s.sim.simMs);
      for (let i = 0; i < 30; i++) await settle();
      assert.equal(protections(s), 1, "the try placed the stop inside the walk's window");
    }
    return copy;
  };
  s.release();
  await s.runOn(7_000, 120);
  assert.equal(armed, false, "the window was used");
  // (Here the walk reads the fresh stop from the stack's own memory, which is live, so it leaves the entry alone whether or not its re-check
  // fires; the re-check itself is pinned by the next test.)
  assert.deepEqual(sells.map((x) => [x[0], x[1]]), [[4, STOP]], "only the try's one stop was ever asked");
  keptOnce(s, false);
});

test("T8, the re-check itself: a live cancel try that began after the walk's reads began: the walk's action sends nothing and looks again at once; the next look (reads begun after it) gives the one stop", async () => {
  const s = await setup();
  const sells = recordSells(s);
  await s.toLanded();
  const real = s.sim.listOrdersPaged.bind(s.sim);
  let armed = true;
  (s.sim as any).listOrdersPaged = async (...a: any[]) => {
    const copy = await (real as any)(...a);
    if (armed) {
      armed = false;
      s.w.syncMemory.liveCancelStarted.set(s.e.clientOrderId, s.sim.simMs); // a try began inside this read's window
    }
    return copy;
  };
  s.release();
  await s.runOn(7_000, 120);
  assert.equal(armed, false);
  const skipped = s.ev("q_walk_skipped");
  assert.equal(skipped.length, 1, JSON.stringify(skipped.map((x) => x.data)));
  assert.deepEqual(sells.map((x) => [x[0], x[1]]), [[4, STOP]], "one stop, asked only after the skip");
  assert.ok(s.ev("fresh_stop")[0]!.at >= skipped[0]!.at);
  keptOnce(s, false);
});

test("T9: the exits' cancels arrive before the fill update: one try once the fill is known, one stop", async () => {
  const s = await setup();
  s.sim.advance(1_000);
  s.sim.partialFillEntry(s.e.clientOrderId, 2, 100.05); // (no live update for it yet)
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  s.sim.partialFillEntry(s.e.clientOrderId, 2, 100.05);
  if (s.e.filledQty < s.e.qty) s.e.status = "pending_cancel";
  s.w.inflight.add("risk");
  s.sim.advance(1_500);
  for (let i = 0; i < 5; i++) await settle();
  await s.legUpdates();
  for (let i = 0; i < 20; i++) await settle();
  const before = s.ev("q_start").length;
  await s.r.orderUpdate({ event: "partial_fill", order: order({ id: s.e.id, clientOrderId: s.e.clientOrderId, symbol: "AAA", side: "buy", status: "canceled", qty: 9, filledQty: 4, filledAvgPrice: 100.05, groupId: s.e.groupId }), positionQty: 4, atMs: s.sim.simMs, price: 100.05, fillQty: null } as any);
  for (let i = 0; i < 20; i++) await settle();
  assert.ok(s.ev("q_start").length <= 1, "at most one try");
  assert.ok(before <= 1);
  s.release();
  await s.runOn(7_000, 120);
  keptOnce(s, false);
});

test("T10: no live updates for the exits: no try; the walk protects as today", async () => {
  const s = await setup();
  await s.toLanded();
  s.release();
  await s.runOn(7_000, 120);
  assert.equal(s.ev("q_start").length, 0);
  keptOnce(s, false);
});

test("T11: the lookup fails: handed back with the reason, no retry; the walk protects", async () => {
  const s = await setup();
  await s.toLanded();
  const real = s.sim.findOrderByClientId.bind(s.sim);
  let first = true;
  s.sim.findOrderByClientId = async (id: string) => {
    if (first && id === s.e.clientOrderId) {
      first = false;
      throw new Error("simulated lookup failure");
    }
    return real(id);
  };
  await s.legUpdates();
  for (let i = 0; i < 20; i++) await settle();
  const q = s.ev("q_start");
  assert.deepEqual([q.length, q[0]!.data.route, q[0]!.data.why], [1, "handed back", "the lookup failed"]);
  assert.equal(protections(s), 0);
  s.release();
  await s.runOn(7_000, 120);
  assert.equal(s.ev("q_start").length, 1, "no retry");
  keptOnce(s, false);
});

const exclusions: Array<[string, (s: S) => void | Promise<void>, RegExp]> = [
  ["a close-out runs", (s) => void (s.w.closingOut = true), /close-out/],
  ["the close-out time has come", (s) => void (s.w.closeoutAt = () => new Date(0)), /close-out time/],
  ["the daily loss stop is in force", (s) => void (s.w.lossStopInForce = async () => true), /loss stop/],
  ["mid-day selling", (s) => void (s.w.middayOwnsSelling = true), /close-out or another sale/],
  ["another open entry of the symbol", async (s) => {
    await s.r.store.insertOrder({ clientOrderId: "cyrus-older-aaa", tradeDate: D, symbol: "AAA", qty: 1, referencePrice: 99, stopPrice: 98, takeProfitPrice: 101, status: "filled", alpacaOrderId: null, filledQty: 1, filledAvgPrice: 99, note: null, createdAt: new Date(s.sim.simMs - 60_000).toISOString() });
  }, /another open entry/],
];
for (const [name, arrange, why] of exclusions) {
  test(`T12, the exclusions: ${name}: no try (a handed-back row), nothing sent by it`, async () => {
    const s = await setup();
    await s.toLanded();
    const sells = recordSells(s);
    await arrange(s);
    await s.legUpdates();
    for (let i = 0; i < 20; i++) await settle();
    const q = s.ev("q_start");
    if (name === "a close-out runs") {
      // (onExitsLost itself returns before any start while a close-out runs: no row at all.)
      assert.equal(q.length, 0);
    } else {
      assert.equal(q.length, 1, JSON.stringify(q.map((x) => x.data)));
      assert.equal(q[0]!.data.route, "handed back");
      assert.match(q[0]!.data.why, why);
    }
    assert.equal(sells.length, 0, "nothing sent");
  });
}

test("T12/T14: an entry whose 5 second cancel this worker did not send (not item d's, or the stop flag on at the cancel) never starts a try", async () => {
  const s = await setup();
  await s.toLanded();
  s.w.entryExpiry.dropCappedPartial(s.e.clientOrderId);
  await s.legUpdates();
  for (let i = 0; i < 20; i++) await settle();
  assert.equal(s.ev("exits_lost").length, 1);
  assert.equal(s.ev("q_start").length, 0);
  assert.equal(protections(s), 0);
});

test("rows: q_start and q_walk_skipped are stored", () => {
  for (const e of ["q_start", "q_walk_skipped"]) assert.ok(STORED_INFO_EVENTS.has(e), e);
});
