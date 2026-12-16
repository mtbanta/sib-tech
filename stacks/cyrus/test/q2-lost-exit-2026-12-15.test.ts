// Option Q, piece 2 (Michael's decision 3 of 2026-12-15, about 6:05 PM CT, word for word: "Option Q: Q1, Alpaca's live cancel update starts
// a one-entry try with one lookup, using the one-action-per-entry claim plus a re-check before the order sync acts. I accept the change to the
// one-owner design. The lost-exit sale is included, as a second piece after the exit-pair piece."). The design: builds/c2-proposal-option-q-
// 2026-12-15.md, Q1, the lost-exit route. Through the worker and the simulator, with piece 1's rig (q1-live-cancel-2026-12-15.test.ts): a
// capped entry of 9 bought 2 by its 5 second limit; its cancel was sent; the other 7 filled as the cancel landed (the entry filled whole), and
// Alpaca then cancelled both exits (the HIMS-3 case of Monday 2026-12-14, 12:00).
//   T5: with the "risk" slot held (a long order sync), the live cancel update alone sells the 9 from one lookup; the later sync finds it
//       covered: one sale, never above held;
//   duplicates: a repeated update and a direct second start do nothing;
//   the fast sale (A5): once A5 has taken the entry, the try stands aside; and if both start at once, one sale (the sell path's own check);
//   the walk: a try inside the walk's await window: one sale;
//   the exclusions; the lookup fails (handed back, no retry, the walk sells); the exits not ended yet on the lookup (handed back); the stream
//   down (no try; the walk sells as today); `lostExitFinal` itself.
// Every test ends on its own (simulated time, bounded loops).
import { test } from "node:test";
import assert from "node:assert/strict";
import { lostExitFinal } from "../src/risk.ts";
import { SimBroker } from "./sim-broker.ts";
import { rig, settle, D } from "./rig.ts";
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
  const runOn = async (fromMs: number, steps: number, stepMs = 1_000) => {
    for (let k = 1; k <= steps; k++) await r.at(at(fromMs + k * stepMs));
  };
  const ev = (name: string) => logged.filter((x) => x.event === name);
  const w = r.worker as any;
  const legUpdates = async () => {
    for (const l of e.legs) await r.orderUpdate({ event: "canceled", order: order({ ...structuredClone(l), status: "canceled", groupId: e.groupId }), positionQty: null, atMs: sim.simMs } as any);
  };
  // HIMS-3 up to Alpaca's cancel of both exits: 2 bought by the 5 second limit, the rest's cancel sent, then the other 7 filled as it landed
  // (the entry filled whole; the simulator wakes its exits), and Alpaca cancelled both exits. The "risk" slot is held, so no order sync or
  // look can run.
  const toLost = async () => {
    sim.advance(1_000);
    sim.partialFillEntry(e.clientOrderId, 2, 100.05);
    await r.orderUpdate(upd("partial_fill", 2, "partially_filled"));
    r.setNow(at(5_100));
    for (let i = 0; i < 10; i++) await settle();
    assert.equal(e.status, "pending_cancel", "the cancel is travelling");
    w.inflight.add("risk");
    sim.partialFillEntry(e.clientOrderId, 7, 100.05);
    // (The simulator's plain mode would finish the entry's travelling cancel whatever its state; Alpaca cannot cancel an order filled
    // whole, so that one cancel is dropped. The exits' cancels stay: Alpaca cancelled both, as for HIMS-3.)
    (sim as any).cancels = (sim as any).cancels.filter((c: any) => c.id !== e.id);
    await r.orderUpdate(upd("fill", 9, "filled"));
    sim.advance(1_500);
    for (let i = 0; i < 5; i++) await settle();
    assert.equal(e.status, "filled", "the entry filled whole");
    const t = new Date(sim.simMs).toISOString();
    for (const l of e.legs) {
      l.status = "canceled";
      l.canceledAt = t;
    }
    assert.equal(sim.heldQty("AAA"), 9);
  };
  const release = () => w.inflight.delete("risk");
  return { sim, r, w, logged, e, at, runOn, ev, legUpdates, toLost, release };
}
type S = Awaited<ReturnType<typeof setup>>;

// Sold once, all 9, never above held, nothing protected instead.
function soldOnce(s: S) {
  assert.deepEqual(s.sim.sellLog.map((x) => [x.symbol, x.qty]), [["AAA", 9]], "one sale of the 9");
  assert.equal(s.sim.oversellAttempts, 0, "never more than held");
  assert.equal(s.sim.heldQty("AAA"), 0, "flat in AAA");
  assert.equal(s.sim.stopLog.length + s.sim.pairLog.length, 0, "no stop or pair for an entry filled whole");
  assert.ok(!s.logged.some((x) => x.level === "error"), s.logged.filter((x) => x.level === "error").map((x) => x.event).join(","));
}

test("T5 (HIMS-3): the \"risk\" slot held by a long sync, the live cancel update alone sends the sale of the 9, from one lookup; the later sync finds it covered", async () => {
  const s = await setup();
  await s.toLost();
  let lookups = 0;
  const real = s.sim.findOrderByClientId.bind(s.sim);
  s.sim.findOrderByClientId = async (id: string) => (id === s.e.clientOrderId && lookups++, real(id));
  await s.legUpdates();
  for (let i = 0; i < 30; i++) await settle();
  assert.equal(s.ev("exits_lost").length, 1, "the loss was seen");
  const q = s.ev("q_start");
  assert.equal(q.length, 1, JSON.stringify(q.map((x) => x.data)));
  assert.deepEqual([q[0]!.data.piece, q[0]!.data.route, q[0]!.data.attempted], ["lost-exit sale", "lost-exit sale", true]);
  assert.ok(typeof q[0]!.data.lookupMs === "number");
  assert.ok(lookups >= 1, "the try's lookup");
  const lookupsAtSale = lookups;
  assert.ok(s.sim.sellLog.length + s.sim.orders.filter((x) => x.side === "sell" && x.type === "market").length >= 1, "the sale was sent while the slot is still held");
  assert.equal(s.ev("capped_partial_final").length, 0, "item d's test is not the one used");
  s.release();
  await s.runOn(7_000, 120);
  soldOnce(s);
  assert.equal(s.ev("q_start").length, 1, "no second try");
  assert.ok(lookupsAtSale <= 2, `at most the try's one lookup plus the sale's own (${lookupsAtSale})`);
});

test("duplicates: the update again, then a direct second start: one try, one sale", async () => {
  const s = await setup();
  await s.toLost();
  await s.legUpdates();
  await s.legUpdates();
  for (let i = 0; i < 30; i++) await settle();
  await s.w.liveCancelPair(s.e.clientOrderId, "AAA", s.sim.simMs);
  for (let i = 0; i < 30; i++) await settle();
  assert.equal(s.ev("exits_lost").length, 1, "the loss reported once per group");
  assert.equal(s.ev("q_start").length, 1);
  s.release();
  await s.runOn(7_000, 120);
  soldOnce(s);
});

test("A5 first: once the fast sale has taken the entry (dropCappedPartial), the live cancel update starts no try; one sale", async () => {
  const s = await setup();
  await s.toLost();
  s.w.entryExpiry.dropCappedPartial(s.e.clientOrderId);
  await s.legUpdates();
  for (let i = 0; i < 30; i++) await settle();
  assert.equal(s.ev("q_start").length, 0);
  s.release();
  await s.runOn(7_000, 120);
  soldOnce(s);
});

test("A5 after the trigger: a try started after the fast sale took the entry stands aside after its lookup (the lost-exit route's own guard); one sale", async () => {
  const s = await setup();
  await s.toLost();
  s.w.entryExpiry.dropCappedPartial(s.e.clientOrderId);
  await s.w.liveCancelPair(s.e.clientOrderId, "AAA", s.sim.simMs); // as if the update had arrived just before A5 took it
  for (let i = 0; i < 30; i++) await settle();
  const q = s.ev("q_start");
  assert.deepEqual([q.length, q[0]?.data.route], [1, "handed back"], JSON.stringify(q.map((x) => x.data)));
  assert.equal(q[0]!.data.why, "the fast sale has taken the entry");
  assert.equal(q[0]!.data.piece, "lost-exit sale");
  assert.equal(s.sim.sellLog.length, 0, "the try sent nothing");
  s.release();
  await s.runOn(7_000, 120);
  soldOnce(s);
});

test("both at once: the fast sale (A5) and the try start together for the same entry: exactly one sale, never above held", async () => {
  const s = await setup();
  await s.toLost();
  await Promise.all([s.w.fastLostExit(s.e.clientOrderId, "AAA", s.sim.simMs), s.w.liveCancelPair(s.e.clientOrderId, "AAA", s.sim.simMs)]);
  for (let i = 0; i < 30; i++) await settle();
  s.release();
  await s.runOn(7_000, 120);
  soldOnce(s);
});

test("the walk: the try sends the sale inside the walk's await window (between its read and its action): one sale, never above held", async () => {
  const s = await setup();
  await s.toLost();
  const real = s.sim.listOrdersPaged.bind(s.sim);
  let armed = true;
  (s.sim as any).listOrdersPaged = async (...a: any[]) => {
    const copy = await (real as any)(...a);
    if (armed) {
      armed = false;
      await s.w.liveCancelPair(s.e.clientOrderId, "AAA", s.sim.simMs);
      for (let i = 0; i < 30; i++) await settle();
    }
    return copy;
  };
  s.release();
  await s.runOn(7_000, 120);
  assert.equal(armed, false, "the window was used");
  assert.equal(s.ev("q_start")[0]?.data.route, "lost-exit sale");
  assert.equal(s.ev("q_walk_skipped").length, 1, "the walk's action on its older copy was skipped by its re-check");
  soldOnce(s);
});

test("a stuck record appears during the try's lookup (another sale tried it): handed back, nothing sent by the try", async () => {
  const s = await setup();
  await s.toLost();
  const real = s.sim.findOrderByClientId.bind(s.sim);
  let first = true;
  s.sim.findOrderByClientId = async (id: string) => {
    const o = await real(id);
    if (first && id === s.e.clientOrderId) {
      first = false;
      s.w.syncMemory.stuck.set(id, { symbol: "AAA", firstTriedAt: s.sim.simMs, lastTriedAt: s.sim.simMs, tries: 1 });
    }
    return o;
  };
  await s.legUpdates();
  for (let i = 0; i < 30; i++) await settle();
  const q = s.ev("q_start");
  assert.equal(q.length, 1, JSON.stringify(q.map((x) => x.data)));
  assert.deepEqual([q[0]!.data.route, q[0]!.data.why], ["handed back", "the entry was taken meanwhile"]);
  assert.equal(s.sim.orders.filter((x) => x.side === "sell" && x.type === "market").length, 0, "nothing sent");
});

test("the close-out time comes during the try's lookup: handed back after the lookup, nothing sent by the try", async () => {
  const s = await setup();
  await s.toLost();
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
  for (let i = 0; i < 30; i++) await settle();
  const q = s.ev("q_start");
  assert.equal(q.length, 1, JSON.stringify(q.map((x) => x.data)));
  assert.deepEqual([q[0]!.data.piece, q[0]!.data.route], ["lost-exit sale", "handed back"]);
  assert.equal(typeof q[0]!.data.lookupMs, "number", "after the lookup");
  assert.equal(s.sim.orders.filter((x) => x.side === "sell" && x.type === "market").length, 0, "nothing sent");
});

test("the walk's re-check: a try that began after the walk's reads began: the walk's action sends nothing and looks again; one sale", async () => {
  const s = await setup();
  await s.toLost();
  const real = s.sim.listOrdersPaged.bind(s.sim);
  let armed = true;
  (s.sim as any).listOrdersPaged = async (...a: any[]) => {
    const copy = await (real as any)(...a);
    if (armed) {
      armed = false;
      s.w.syncMemory.liveCancelStarted.set(s.e.clientOrderId, s.sim.simMs);
    }
    return copy;
  };
  s.release();
  await s.runOn(7_000, 120);
  assert.equal(s.ev("q_walk_skipped").length, 1);
  soldOnce(s);
});

const exclusions: Array<[string, (s: S) => void | Promise<void>, RegExp]> = [
  ["the close-out time has come", (s) => void (s.w.closeoutAt = () => new Date(0)), /close-out time/],
  ["the daily loss stop is in force", (s) => void (s.w.lossStopInForce = async () => true), /loss stop/],
  ["mid-day selling", (s) => void (s.w.middayOwnsSelling = true), /close-out or another sale/],
  ["another open entry of the symbol", async (s) => {
    await s.r.store.insertOrder({ clientOrderId: "cyrus-older-aaa", tradeDate: D, symbol: "AAA", qty: 1, referencePrice: 99, stopPrice: 98, takeProfitPrice: 101, status: "filled", alpacaOrderId: null, filledQty: 1, filledAvgPrice: 99, note: null, createdAt: new Date(s.sim.simMs - 60_000).toISOString() });
  }, /another open entry/],
];
for (const [name, arrange, why] of exclusions) {
  test(`the exclusions: ${name}: no try (a handed-back row), nothing sent by it`, async () => {
    const s = await setup();
    await s.toLost();
    await arrange(s);
    await s.legUpdates();
    for (let i = 0; i < 30; i++) await settle();
    const q = s.ev("q_start");
    assert.equal(q.length, 1, JSON.stringify(q.map((x) => x.data)));
    assert.equal(q[0]!.data.route, "handed back");
    assert.match(q[0]!.data.why, why);
    assert.equal(s.sim.sellLog.length, 0, "nothing sold");
    assert.equal(s.sim.orders.filter((x) => x.side === "sell" && x.type === "market").length, 0, "nothing sent");
  });
}

test("a close-out runs: onExitsLost returns before any start; no row, nothing sent by the try", async () => {
  const s = await setup();
  await s.toLost();
  s.w.closingOut = true;
  await s.legUpdates();
  for (let i = 0; i < 30; i++) await settle();
  assert.equal(s.ev("q_start").length, 0);
  assert.equal(s.sim.orders.filter((x) => x.side === "sell" && x.type === "market").length, 0);
});

test("the lookup fails: handed back with the reason, no retry; the walk sells the 9", async () => {
  const s = await setup();
  await s.toLost();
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
  for (let i = 0; i < 30; i++) await settle();
  const q = s.ev("q_start");
  assert.deepEqual([q.length, q[0]!.data.route, q[0]!.data.why], [1, "handed back", "the lookup failed"]);
  assert.equal(s.sim.sellLog.length, 0);
  s.release();
  await s.runOn(7_000, 120);
  assert.equal(s.ev("q_start").length, 1, "no retry");
  soldOnce(s);
});

test("the lookup still shows an exit pending cancel: handed back as the lost-exit piece, no retry; the walk sells the 9", async () => {
  const s = await setup();
  await s.toLost();
  const real = s.sim.findOrderByClientId.bind(s.sim);
  let first = true;
  s.sim.findOrderByClientId = async (id: string) => {
    const o = await real(id);
    if (first && o && id === s.e.clientOrderId) {
      first = false;
      return { ...o, legs: o.legs.map((l, i) => ({ ...l, status: i === 0 ? "pending_cancel" : l.status })) };
    }
    return o;
  };
  await s.legUpdates();
  for (let i = 0; i < 30; i++) await settle();
  const q = s.ev("q_start");
  assert.equal(q.length, 1);
  assert.deepEqual([q[0]!.data.piece, q[0]!.data.route], ["lost-exit sale", "handed back"]);
  assert.match(q[0]!.data.why, /pending_cancel/);
  assert.equal(s.sim.sellLog.length, 0);
  s.release();
  await s.runOn(7_000, 120);
  assert.equal(s.ev("q_start").length, 1, "no retry");
  soldOnce(s);
});

test("stream down (no live updates for the exits): no try; the walk sells as today", async () => {
  const s = await setup();
  await s.toLost();
  s.release();
  await s.runOn(7_000, 120);
  assert.equal(s.ev("q_start").length, 0);
  soldOnce(s);
});

test("lostExitFinal: only a buy filled whole with both exits ended and nothing sold", () => {
  const leg = (status: string, filledQty = 0) => order({ side: "sell", status, filledQty, qty: 9 });
  const entry = (status: string, filledQty: number, legs: any[]) => order({ side: "buy", status, qty: 9, filledQty, legs });
  assert.equal(lostExitFinal(entry("filled", 9, [leg("canceled"), leg("canceled")])).ok, true);
  assert.equal(lostExitFinal(entry("filled", 9, [leg("expired"), leg("rejected")])).ok, true);
  assert.equal(lostExitFinal(entry("canceled", 4, [leg("canceled"), leg("canceled")])).ok, false, "a part bought is item d's");
  assert.equal(lostExitFinal(entry("partially_filled", 4, [leg("held"), leg("held")])).ok, false);
  assert.equal(lostExitFinal(entry("filled", 9, [leg("canceled"), leg("new")])).ok, false, "an exit still live");
  assert.equal(lostExitFinal(entry("filled", 9, [leg("canceled"), leg("pending_cancel")])).ok, false, "an exit still ending");
  assert.equal(lostExitFinal(entry("filled", 9, [leg("canceled"), leg("filled", 9)])).ok, false, "an exit sold");
  assert.equal(lostExitFinal(entry("filled", 9, [leg("canceled"), leg("canceled", 3)])).ok, false, "an exit sold part, then ended");
  assert.equal(lostExitFinal(entry("filled", 9, [leg("canceled")])).ok, false, "one exit shown");
  assert.equal(lostExitFinal(order({ side: "sell", status: "filled", qty: 9, filledQty: 9, legs: [] })).ok, false, "not a buy");
});
