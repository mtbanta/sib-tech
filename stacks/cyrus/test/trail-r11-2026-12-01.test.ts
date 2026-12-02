// The trailing stop, round 11 (group 1's round 10 findings): the whole-copy lookups' limit, piece by piece, and inert with trailing off.
import { test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { trailRig, type TrailRig } from "./trail-rig.ts";
import { requestScope, retryAllowedInScope } from "../src/request-scope.ts";
import { NO_ROOM, StopLookup, SyncMemory, syncOrders } from "../src/risk.ts";
import { STORED_INFO_EVENTS } from "../src/run-log.ts";
import { settle } from "./rig.ts";

const test = (name: string, fn: () => void | Promise<void>): void => void nodeTest(name, { timeout: 300_000 }, fn);
const STEP = 100;
const buy = (w: TrailRig, sym: string) => w.sim.orders.find((o) => o.symbol === sym && o.side === "buy")!;

// One raised position (AAA) and one never raised (BBB), the list hiding the raised stop's successor; then a restart with lookups failing.
async function restarted(on = true) {
  const u = await trailRig({ midday: false, trail: on });
  for (const s of ["AAA", "BBB"]) await u.hold(s, 10, 100);
  await u.go(11_000, 1_000);
  u.sim.hideSuccessors = true;
  await u.prints("AAA", 101);
  await u.go(36_000, 500);
  await u.go(10_000 - (u.sim.simMs % 10_000), STEP);
  (u.r.worker as any).stop();
  (u.sim as any).getOrderById = async () => {
    throw new Error("timeout (test)");
  };
  const w = await trailRig({ store: u.store, sim: u.sim, start: new Date(u.sim.simMs + 5_000).toISOString(), midday: false, trail: on });
  return w;
}

test("a stop's lookup with no room sends nothing (first attempt), the client sends no retry, and a try's own counted attempts go out", async () => {
  const m = new SyncMemory();
  const T = 1_000_000;
  for (let i = 0; i < 10; i++) m.wholeRequests.untracked.push(T);
  let asked = 0;
  const a = new StopLookup(m, "e1", () => T, () => 200, true, "untracked");
  await assert.rejects(a.race(async () => (asked++, null)), (e: Error) => e.message === NO_ROOM);
  assert.equal(asked, 0, "nothing sent");
  // With its turn's two counted attempts: sent, and the client may retry only while one is left.
  m.wholePrepaid.set("e2", 2);
  const b = new StopLookup(m, "e2", () => T, () => 200, true, "untracked");
  const seen: boolean[] = [];
  await requestScope.run({ tag: "first" }, () =>
    b.race(async () => {
      for (let i = 0; i < 3; i++) {
        seen.push(retryAllowedInScope());
        requestScope.getStore()?.reservation?.charge("/v2/orders/x");
      }
      return null;
    }),
  );
  assert.deepEqual(seen, [true, true, false], "two counted attempts, then no room for a retry");
  // Not limited (trailing off): sent whatever the count.
  const c = new StopLookup(m, "e3", () => T, () => 200, false, "untracked");
  assert.equal(await c.race(async () => (asked++, "ok")), "ok");
  assert.equal(asked, 1);
});

test("a try's one repeat within 1 s of its turn needs no turn of its own; a second does", async () => {
  const m = new SyncMemory();
  const T = 1_000_000;
  assert.equal(m.wholeTurnInMs("e", T, 200, "tracked"), 0);
  while (m.wholeRoomInMs(T, 200, "tracked") === 0) m.wholeRequests.tracked.push(T); // (the rest of the tracked kind's 5 s used by others)
  assert.equal(m.wholeRoomInMs(T, 200, "tracked"), 5_000, "the tracked kind's 5 s are used");
  assert.equal(m.wholeTurnInMs("e", T + 500, 200, "tracked"), 0, "its repeat");
  assert.ok(m.wholeTurnInMs("e", T + 600, 200, "tracked") > 0, "a second repeat waits for room");
  assert.ok(m.wholeTurnInMs("f", T + 2_000, 200, "tracked") > 0, "another entry waits for room");
});

test("a try with no turn is not asked again before its wait (5 s), then 10 s: looks in between ask for nothing", async () => {
  const w = await restarted();
  const worker: any = w.r.worker;
  const m: SyncMemory = worker.syncMemory;
  const id = buy(w, "AAA").clientOrderId;
  // (Its own unanswered lookups' pace, 0.5 s, 20, 40, 60 s, is another wait: cleared here, so that only the turn's wait is seen.)
  const fill = () => {
    m.stopUnanswered.delete(id);
    for (const k of ["untracked", "tracked"] as const) {
      m.wholeRequests[k].length = 0;
      for (let i = 0; i < 10; i++) m.wholeRequests[k].push(w.sim.simMs);
    }
  };
  // (Not within 1 s of a turn the worker's own sync gave it: that would be its try's repeat.)
  m.wholeLastTry.delete(id);
  fill();
  await syncOrders(worker.riskDeps(), worker.lastDay, { protect: true, streamLive: false });
  assert.equal(m.wholeBackoff.get(id)?.ms, 5_000, `blocked: 5 s`);
  const next = m.wholeBackoff.get(id)!.nextMs;
  await w.go(1_000, STEP);
  fill();
  await syncOrders(worker.riskDeps(), worker.lastDay, { protect: true, streamLive: false });
  assert.deepEqual([m.wholeBackoff.get(id)?.ms, m.wholeBackoff.get(id)?.nextMs], [5_000, next], "a look within its wait asks for no turn");
  await w.go(5_000, STEP);
  fill();
  await syncOrders(worker.riskDeps(), worker.lastDay, { protect: true, streamLive: false });
  assert.equal(m.wholeBackoff.get(id)?.ms, 10_000, "then 10 s");
});

test("trailing off, a stop shown replaced with its successor hidden (a replace made outside the stack): none of the whole-copy limits is used", async () => {
  const w = await trailRig({ midday: false, trail: false });
  for (const s of ["AAA", "BBB"]) await w.hold(s, 10, 100);
  await w.go(11_000, 1_000);
  w.sim.hideSuccessors = true;
  const stop = buy(w, "AAA").legs.find((l) => l.type === "stop")!;
  await w.sim.replaceOrder(stop.id, { stopPrice: 99.5 } as any);
  await w.go(60_000, 500);
  const m: any = (w.r.worker as any).syncMemory;
  assert.deepEqual([m.wholeRequests.untracked.length, m.wholeRequests.tracked.length, m.wholeWaiting.size, m.wholeLastTry.size, m.wholeBackoff.size], [0, 0, 0, 0, 0]);
  assert.equal(w.rows("stop_unanswered_wait").filter((r) => r.said === NO_ROOM).length, 0);
});

test("an ask pass skips a stop whose loss was shown after the pass began (Michael's choice (c))", async () => {
  const w = await trailRig({ midday: false, trail: true });
  for (const s of ["AAA", "BBB", "CCC"]) await w.hold(s, 10, 100);
  await w.go(11_000, 1_000);
  w.sim.hideSuccessors = true;
  for (const s of ["AAA", "BBB", "CCC"]) {
    await w.prints(s, 101);
    await w.go(6_000, 500);
  }
  const t: any = w.r.worker.trail;
  const asked: string[] = [];
  const due: Array<() => void> = [];
  (w.sim as any).getOrderById = (x: string) => {
    asked.push(x);
    return new Promise((yes) => due.push(() => yes(null)));
  };
  // Every raised stop due for its ask now.
  for (const p of t.byEntry.values()) {
    p.askedMs = -Infinity;
    p.seenOpenAtMs = 0;
    p.askAfterMs = 0;
    p.askRetryMs = 0;
  }
  t.asking = false;
  t.askStops(w.sim.simMs + 3_600_000);
  assert.equal(asked.length, 1, "the first ask is out");
  const first = asked[0]!;
  for (const p of t.byEntry.values()) if (p.stopId !== first) p.lossShown = true;
  for (let k = 0; k < 5; k++) {
    due.splice(0).forEach((f) => f());
    await new Promise((r) => setImmediate(r));
  }
  assert.deepEqual(asked, [first], "no ask for the stops whose loss was shown meanwhile");
});

test("a raise in flight at the restart: a rejected order that says it replaced the old stop (an id not the raise's) does not settle that raise", async () => {
  const w = await restarted();
  const t: any = w.r.worker.trail;
  const id = buy(w, "AAA").clientOrderId;
  const s = t.saved.get(id);
  const now = w.sim.simMs;
  s.pending = { oldId: s.stopId, newId: "00000000-0000-0000-0000-00000000aaaa", clientId: "cyrus-t-x", oldStop: 99.98, newStop: 100.97, plan: { newStop: 100.97, price: 102, latest: 102, ageMs: 1, olderAgeMs: 1, gainPct: 2, stepUsd: 0.25 }, askedAtMs: now, sentAtMs: now };
  const old = structuredClone(buy(w, "AAA").legs.find((l) => l.type === "stop" && l.status !== "replaced")!);
  const other = { ...old, id: "00000000-0000-0000-0000-00000000bbbb", replaces: old.id, stopPrice: 100.97, status: "rejected" };
  await w.r.orderUpdate({ event: "canceled", order: other, positionQty: null, atMs: w.sim.simMs, price: null, fillQty: null } as any);
  assert.ok(s.pending, "still not known");
  assert.equal(s.stop ?? 99.98, 99.98);
  assert.equal(w.rows("stop_raise").filter((r) => r.afterRestart && r.outcome === "in force").length, 0);
});

// Group 2, round 10, S5: the records stored, and the messages of a hidden raised stop's sale in their own words.
test("stored: hidden_stop_sale, hidden_stop_end_seen, told_later_dropped, trail_stop_cancelled_at_partial_take_profit", () => {
  for (const e of ["hidden_stop_sale", "hidden_stop_end_seen", "told_later_dropped", "trail_stop_cancelled_at_partial_take_profit", "hidden_stop_ended", "fresh_stop_price", "trail_state_read", "trail_state_failed"]) assert.ok(STORED_INFO_EVENTS.has(e), e);
  assert.equal(STORED_INFO_EVENTS.has("stop_cancelled_at_partial_take_profit"), false, "as with trailing off: the Fly log only");
});

// AAA raised, the list hiding its successor; its take-profit fills part and Alpaca KEEPS the stop (updates up).
async function kept(o: { refuseStops?: boolean; refuseSells?: boolean; sellFillDelayMs?: number }) {
  const w = await trailRig({ midday: false });
  await w.hold("AAA", 10, 100);
  await w.go(11_000, 1_000);
  w.sim.hideSuccessors = true;
  await w.prints("AAA", 101);
  await w.go(36_000, 1_000);
  (w.r.worker.trail as any).askStops = () => undefined;
  if (o.refuseStops) {
    w.sim.refuseStops = true;
    w.sim.pairAnswer = "refuse";
  }
  if (o.refuseSells) w.sim.refuseSellIf = () => true;
  if (o.sellFillDelayMs !== undefined) (w.sim as any).sellFillDelayMs = o.sellFillDelayMs;
  const sim: any = w.sim;
  const e = sim.orders.find((x: any) => x.symbol === "AAA" && x.side === "buy");
  const tp = e.legs.find((l: any) => l.type === "limit");
  tp.filledQty += 3;
  tp.filledAvgPrice = 120;
  tp.status = "partially_filled";
  sim.positionsMap.set("AAA", { qty: 7, avg: 100 });
  sim.cash += 360;
  sim.onOrderEvent?.("partial_fill", structuredClone(tp), sim.simMs);
  await settle();
  return w;
}
test("a kept raised stop's sale not filled yet: its line says the take-profit partly filled and the raised stop could not be confirmed", async () => {
  const w = await kept({ refuseStops: true, sellFillDelayMs: 90_000 });
  await w.go(40_000, 100);
  const said: string[] = (w.r as any).bot.posts.map((p: any) => p.text);
  const line = said.find((x: string) => /has not filled it yet/.test(x));
  assert.ok(line, JSON.stringify(said));
  assert.match(line, /AAA: its take-profit partly filled and I could not confirm its raised stop\./);
  assert.doesNotMatch(line, /Alpaca cancelled/);
  // Group 2, round 10, S4: the stack's own cancel of the kept stop, stored with trailing used (logging only).
  const own = w.rows("trail_stop_cancelled_at_partial_take_profit");
  assert.ok(own.length >= 1 && own.every((r) => r.ours === true && r.symbol === "AAA"), JSON.stringify(own));
  assert.ok(own.every((r) => typeof r.atMs === "number" && r.atMs <= w.sim.simMs && r.atMs > w.sim.simMs - 60_000), "Alpaca's time of the report");
});
test("a kept raised stop whose every stop and sale is refused: the alert says its take-profit filled part and its raised stop is not shown, and how many shares are held", async () => {
  const w = await kept({ refuseStops: true, refuseSells: true });
  await w.go(120_000, 500);
  const said: string[] = (w.r as any).bot.posts.map((p: any) => p.text);
  const alert = said.find((x: string) => /I can't confirm a protective stop/.test(x));
  assert.ok(alert, JSON.stringify(said));
  assert.match(alert, /AAA's 7 shares/);
  assert.match(alert, /its take-profit filled part and its raised stop is not shown/);
  assert.doesNotMatch(alert, /Alpaca cancelled/);
});

test("the end of a raised stop reported rejected has its hidden_stop_end_seen row", async () => {
  const w = await trailRig({ midday: false, trail: true });
  await w.hold("AAA", 10, 100);
  await w.go(11_000, 1_000);
  await w.prints("AAA", 101);
  await w.go(8_000, 500);
  const worker: any = w.r.worker;
  const id = buy(w, "AAA").clientOrderId;
  const x = structuredClone(buy(w, "AAA").legs.find((l) => l.type === "stop" && l.status !== "replaced")!);
  assert.ok(worker.trail.isRaisedStop(x), "the raised stop");
  worker.hiddenStopEndSeen(id, worker.syncMemory.lastSeen.get(id) ?? buy(w, "AAA"), { ...x, status: "rejected" }, "rejected");
  assert.deepEqual(w.rows("hidden_stop_end_seen").map((r) => r.event), ["rejected"]);
});

test("a stop's lookup with no room in the middle of a try: its row says no room, not that Alpaca did not answer", async () => {
  const w = await restarted();
  const worker: any = w.r.worker;
  const m: SyncMemory = worker.syncMemory;
  const id = buy(w, "AAA").clientOrderId;
  await w.go(2_000, STEP);
  m.stopUnanswered.delete(id);
  m.wholeLastTry.delete(id);
  m.wholeBackoff.delete(id);
  for (const k of ["untracked", "tracked"] as const) m.wholeRequests[k].length = 0;
  // Its turn is given; then, while its entry is looked up, others use the room and its counted attempts are gone.
  const find = w.sim.findOrderByClientId.bind(w.sim);
  (w.sim as any).findOrderByClientId = async (x: string) => {
    if (x === id) {
      m.wholePrepaid.delete(id);
      for (const k of ["untracked", "tracked"] as const) for (let i = 0; i < 10; i++) m.wholeRequests[k].push(w.sim.simMs);
    }
    return find(x);
  };
  const e0 = w.events.length;
  await syncOrders(worker.riskDeps(), worker.lastDay, { protect: true, streamLive: false });
  const rows = w.events.slice(e0).filter((e) => e.event === "stop_raise_checked" && e.data.symbol === "AAA");
  assert.ok(rows.length >= 1, "its lookup was tried");
  assert.equal(rows.at(-1)!.data.said, NO_ROOM);
});

// Group 2, round 10, mutant 5: without the worker's one-a-minute digest (risk.ts called on its own), a kept raised stop's remainder sold at once
// gets its own line, in the hidden stop's words.
test("risk.ts without the digest: a kept raised stop's remainder sold gets its own line, naming the stack's own cancel", async () => {
  const w = await trailRig({ midday: false });
  await w.hold("AAA", 10, 100);
  await w.go(11_000, 1_000);
  w.sim.hideSuccessors = true;
  await w.prints("AAA", 101);
  await w.go(36_000, 1_000);
  const worker: any = w.r.worker;
  worker.stop();
  w.sim.refuseStops = true;
  w.sim.pairAnswer = "refuse";
  const sim: any = w.sim;
  const e = sim.orders.find((x: any) => x.symbol === "AAA" && x.side === "buy");
  const tp = e.legs.find((l: any) => l.type === "limit");
  tp.filledQty += 3;
  tp.filledAvgPrice = 120;
  tp.status = "partially_filled";
  sim.positionsMap.set("AAA", { qty: 7, avg: 100 });
  sim.cash += 360;
  const said: string[] = [];
  const deps = { ...worker.riskDeps(), onRemainderSold: undefined, say: async (_c: string, text: string) => void said.push(text) };
  const run = syncOrders(deps, worker.lastDay, { protect: true, streamLive: false });
  for (let k = 0; k < 100 && said.every((x) => !/AAA/.test(x)); k++) await w.go(100, 100);
  await run;
  const line = said.find((x) => /AAA/.test(x));
  assert.ok(line, JSON.stringify(said));
  assert.match(line, /AAA: its take-profit partly filled and I could not confirm its raised stop, so I cancelled what was left of its exits/);
  assert.equal(w.sim.sellLog.length, 1, "sold at market (the fresh stop refused)");
});

// Group 2, round 11, B1: the sale reported "not filled yet" that fills later keeps its words in the 5-minute line.
test("a kept raised stop's sale filled 90 s later: the remainder line names the stack's own cancel, not Alpaca's", async () => {
  const w = await kept({ refuseStops: true, sellFillDelayMs: 90_000 });
  await w.go(200_000, 500);
  const said: string[] = (w.r as any).bot.posts.map((p: any) => p.text);
  assert.ok(said.some((x) => /has not filled it yet/.test(x)), "first reported not filled yet");
  const line = said.find((x) => /remainder/.test(x) && /AAA 7/.test(x));
  assert.ok(line, JSON.stringify(said));
  assert.match(line, /the take-profit partly filled and I could not confirm the raised stop, so I cancelled what was left of the exits\): AAA 7/);
  assert.doesNotMatch(line, /Alpaca cancelled/);
});

// Group 2, round 11, B3: with trailing off the reason keeps its old words, and the trail's stored row is never written.
test("trailing off: both exits of a position ended and its shares held by an order the list does not show: the old reason words, no trail row", async () => {
  const w = await trailRig({ midday: false, trail: false });
  await w.hold("AAA", 10, 100);
  await w.go(11_000, 1_000);
  const sim: any = w.sim;
  const e = sim.orders.find((x: any) => x.symbol === "AAA" && x.side === "buy");
  w.sim.refuseStops = true;
  w.sim.pairAnswer = "refuse";
  sim.reportQtyAvailable = true;
  sim.staleHeld.set("AAA", 10);
  for (const l of e.legs) {
    l.status = "canceled";
    l.canceledAt = l.updatedAt = new Date(sim.simMs).toISOString();
    sim.onOrderEvent?.("canceled", structuredClone(l), sim.simMs);
  }
  await settle();
  await w.go(120_000, 500);
  assert.equal(w.rows("trail_stop_cancelled_at_partial_take_profit").length, 0, "no trail row with trailing off");
  const said: string[] = (w.r as any).bot.posts.map((p: any) => p.text);
  for (const x of said) assert.doesNotMatch(x, /raised stop/, "no hidden-stop words with trailing off");
  const alert = said.find((x) => /I can't confirm a protective stop/.test(x));
  assert.ok(alert, JSON.stringify(said));
  assert.match(alert!, /Alpaca reports the shares as not free to sell, and no open order explains it\)/);
});

// Group 1, round 11, B1 (mutant 35): a turn's three requests are counted once, at the turn; its two attempts that follow are not counted again.
test("at 36 and 9: three tracked turns fill the 9 in 5 s, and their stops' two attempts each still go out, counted once", async () => {
  const m = new SyncMemory();
  const T = 1_000_000;
  for (const id of ["e1", "e2", "e3"]) assert.equal(m.wholeTurnInMs(id, T, 200, "tracked"), 0, id);
  assert.equal(m.wholeRequests.tracked.length, 9);
  assert.ok(m.wholeRoomInMs(T, 200, "tracked") > 0, "the 5 s are full");
  let sent = 0;
  for (const id of ["e1", "e2", "e3"]) {
    const s = new StopLookup(m, id, () => T, () => 200, true, "tracked");
    await requestScope.run({ tag: "first" }, () =>
      s.race(async () => {
        for (let i = 0; i < 2; i++) {
          assert.equal(retryAllowedInScope(), true, `${id}: its attempt ${i + 1}`);
          requestScope.getStore()?.reservation?.charge("/v2/orders/x");
          sent++;
        }
        return null;
      }),
    );
  }
  assert.equal(sent, 6);
  assert.equal(m.wholeRequests.tracked.length, 9, "counted once, at the turns");
});

test("trailing off: the Fly log's stop_cancelled_at_partial_take_profit line is v45's ({ symbol } only)", async () => {
  const w = await trailRig({ midday: false, trail: false });
  await w.hold("AAA", 10, 100);
  await w.go(11_000, 1_000);
  const e = w.sim.orders.find((x) => x.symbol === "AAA" && x.side === "buy")!;
  // (As if a sale of the stack owned the selling: with trailing on that report would be marked `ours`.)
  const worker: any = w.r.worker;
  const real = worker.protectNow.bind(worker);
  worker.protectNow = () => false;
  (w.sim as any).partialTakeProfitLive(e.clientOrderId, 3, 120);
  await settle();
  worker.protectNow = real;
  await w.go(15_000, 500);
  const rows = w.rows("stop_cancelled_at_partial_take_profit");
  assert.ok(rows.length >= 1);
  for (const r of rows) assert.deepEqual(Object.keys(r).sort(), ["symbol"]);
  assert.equal(w.rows("trail_stop_cancelled_at_partial_take_profit").length, 0, "no trail row with trailing off");
});

// Group 1, round 12 (messaging): with trailing off a remainder's lines keep their old words, Alpaca's cancel, at once and after a late fill.
for (const late of [false, true])
  test(`trailing off: a remainder sold after Alpaca cancelled its stop at a partial take-profit${late ? ", the sale filled 90 s later" : ""}: the old words, Alpaca's cancel`, async () => {
    const w = await trailRig({ midday: false, trail: false });
    await w.hold("AAA", 10, 100);
    await w.go(11_000, 1_000);
    w.sim.refuseStops = true;
    w.sim.pairAnswer = "refuse";
    if (late) (w.sim as any).sellFillDelayMs = 90_000;
    const e = w.sim.orders.find((x) => x.symbol === "AAA" && x.side === "buy")!;
    (w.sim as any).partialTakeProfitLive(e.clientOrderId, 3, 120);
    await settle();
    await w.go(late ? 200_000 : 90_000, 500);
    const said: string[] = (w.r as any).bot.posts.map((p: any) => p.text);
    if (late) {
      const first = said.find((x) => /has not filled it yet/.test(x));
      assert.ok(first, JSON.stringify(said));
      assert.match(first!, /AAA: Alpaca cancelled its stop when the take-profit partly filled\./);
    }
    const line = said.find((x) => /remainder/.test(x) && /AAA 7/.test(x));
    assert.ok(line, JSON.stringify(said));
    assert.match(line!, /\(Alpaca cancelled the stop when the take-profit partly filled\): AAA 7/);
    for (const x of said) assert.doesNotMatch(x, /I cancelled what was left|raised stop/);
  });
