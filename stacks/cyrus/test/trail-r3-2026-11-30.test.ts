// The trailing stop, round 3 (groups 1 and 2, round 2 of 2026-11-30): the freshness rule and its request ceiling, no raise while any protection work
// runs or waits, one wait clock a sale, close-out moves that fill in pieces, the ended row of a position closed while the worker was down, replies.
import { test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { trailRig, type TrailRig } from "./trail-rig.ts";
import { D, settle } from "./rig.ts";
import { currentTag, requestScope } from "../src/request-scope.ts";
import { Liquidator, SellGate, waitForRaise, RAISE_SALE_WAIT_MS } from "../src/sells.ts";
import { helpTopic } from "../src/commands.ts";
import { ENDED_WHY, STOP_ASK_FIRST_MS, STOP_ASK_MAX_MS, STOP_ASK_SLACK_MS, TRAIL_PHASE, TRAIL_REQUESTS_PER_MINUTE, TRAIL_UNCAPPED_PHASE, trailStateKey } from "../src/trail.ts";

const test = (name: string, fn: () => void | Promise<void>): void => void nodeTest(name, { timeout: 60_000 }, fn);

async function raised(opts: Parameters<typeof trailRig>[0] = {}, before?: (w: TrailRig) => void) {
  const w = await trailRig(opts);
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  before?.(w);
  await w.prints("AAA", 101);
  return { w, id };
}
const TWELVE = Array.from({ length: 12 }, (_, i) => String.fromCharCode(65 + i).repeat(3));

// ------------------------------------------------ the freshness rule ------------------------------------------------
async function twelve(hide: boolean) {
  const w = await trailRig({ midday: false });
  for (const s of TWELVE) await w.hold(s, 10, 100);
  await w.go(11_000, 1_000);
  w.sim.hideSuccessors = hide;
  // (Twelve raises with hidden successors inside two minutes would not all be let through, the asks go first: for the setup they are.)
  const trail: any = w.r.worker.trail;
  trail.leavesAsksRoom = trail.requestRoom = () => true;
  for (const s of TWELVE) {
    await w.prints(s, 101);
    await w.go(6_000, 500);
  }
  delete trail.leavesAsksRoom;
  delete trail.requestRoom;
  await w.prints("LLL", 101);
  assert.equal(w.sim.replaceLog.length, 12);
  return w;
}
async function minutes(w: TrailRig, n: number) {
  let byId = 0;
  let byClient = 0;
  const g = w.sim.getOrderById.bind(w.sim);
  (w.sim as any).getOrderById = async (x: string) => (byId++, g(x));
  const f = w.sim.findOrderByClientId.bind(w.sim);
  (w.sim as any).findOrderByClientId = async (x: string) => (byClient++, f(x));
  const out: Array<{ requests: number; asks: number; bare: number }> = [];
  for (let m = 0; m < n; m++) {
    const r0 = w.sim.requests;
    const a0 = byId + byClient;
    const b0 = w.rows("bare_remainder").length;
    await w.go(60_000, 500);
    out.push({ requests: w.sim.requests - r0, asks: byId + byClient - a0, bare: w.rows("bare_remainder").length - b0 });
  }
  return out;
}

for (const kind of ["live", "down", "restart", "restart, then down"] as const) {
  test(`the request ceiling, 12 raised positions whose successors the list hides (${kind}): at most 36 asks in any minute (and 2 for each in the first after a restart), against today's requests; nothing sold, re-protected or alerted`, async () => {
    const run = async (hide: boolean) => {
      let w = await twelve(hide);
      if (kind === "down") await w.setLive(false);
      if (kind.startsWith("restart")) {
        (w.r.worker as any).stop();
        w = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 1_000).toISOString(), midday: false });
        if (kind !== "restart") await w.setLive(false);
      }
      const got = await minutes(w, 6);
      assert.equal(w.sim.sellLog.length + w.sim.stopLog.length, 0);
      assert.deepEqual(w.alerts(), []);
      for (const s of TWELVE) assert.equal(w.sim.heldQty(s), 10);
      return { w, got };
    };
    const shown = await run(false);
    const hidden = await run(true);
    assert.equal(shown.got.reduce((n, x) => n + x.asks, 0), 0, "a list that shows them: nothing is ever asked");
    hidden.got.forEach((m, i) => {
      assert.ok(m.asks <= (i === 0 ? 60 : 36), `minute ${i + 1}: ${m.asks} asks`);
      assert.ok(m.requests <= shown.got[i]!.requests + (i === 0 ? 60 : 36), `minute ${i + 1}: ${m.requests} requests, ${shown.got[i]!.requests} when the list shows them`);
      assert.ok(m.bare <= (i === 0 ? 12 : 0), `minute ${i + 1}: ${m.bare} bare_remainder rows`);
    });
    // All of them are tracked and still protected: a real loss of one (its list still hiding) is found as before, at the raised price.
    const id = hidden.w.entry("cyrus-20261102-AAA-1") ? "cyrus-20261102-AAA-1" : "";
    assert.ok(hidden.w.r.worker.trail.position(id));
    hidden.w.sim.partialTakeProfitLive(id, 3, 120);
    await settle();
    await hidden.w.go(16_000, 500);
    assert.deepEqual(hidden.w.sim.stopLog.map((s) => [s.symbol, s.qty, s.stopPrice]), [["AAA", 7, 99.98]]);
  });
}

test("after a restart with the successor hidden, the lookup's answer starts the tracking: the position is known, with its kept counts, at its raised stop, and can be raised again", async () => {
  const { w, id } = await raised({ midday: false }, (x) => void (x.sim.hideSuccessors = true));
  await w.prints("AAA", 103);
  assert.equal(w.sim.replaceLog.length, 2);
  await settle();
  (w.r.worker as any).stop();
  const v = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 1_000).toISOString(), midday: false });
  await v.go(12_000, 500);
  const p = v.r.worker.trail.position(id)!;
  assert.ok(p, "tracked");
  assert.deepEqual([p.stopId, p.stopPrice, p.inForce, p.sent, p.firstStop, p.rebuilt], [w.sim.replaceLog[1]!.newId, 101.96, 2, 2, 99, true]);
  assert.ok(v.rows("bare_remainder").length <= 1);
  // (The live updates are connected in the new process and its own sighting is newer, so it is raised on.)
  await v.go(40_000, 500);
  await v.prints("AAA", 106);
  assert.equal(w.sim.replaceLog.length, 3);
  assert.equal(w.sim.sellLog.length + w.sim.stopLog.length, 0);
});

test("the rule's steps: asked 10 s after a raise never seen, then every 20 s; a list that shows it asks nothing; a lookup not answered is asked again 10 s later; nothing is sold or cancelled for as long as no lookup is answered, and an answer that the stop is gone starts the protection, at the raised price", async () => {
  const { w } = await raised({ midday: false }, (x) => void (x.sim.hideSuccessors = true));
  const at: number[] = [];
  const g = w.sim.getOrderById.bind(w.sim);
  (w.sim as any).getOrderById = async (x: string) => (at.push(w.sim.simMs), g(x));
  const t0 = w.sim.simMs;
  await w.go(300_000, 500);
  const gaps = at.map((t, i) => Math.round((t - (i === 0 ? t0 : at[i - 1]!)) / 1_000));
  assert.ok(gaps[0]! <= 16, `${gaps}`);
  assert.ok(gaps.slice(1).every((x) => x >= 20 && x <= 25), `${gaps}`);
  assert.deepEqual([STOP_ASK_FIRST_MS, STOP_ASK_MAX_MS, STOP_ASK_SLACK_MS, TRAIL_REQUESTS_PER_MINUTE], [20_000, 20_000, 10_000, 36]);
  const n = at.length;
  const bare = w.rows("bare_remainder").length;
  (w.sim as any).getOrderById = async () => {
    at.push(w.sim.simMs);
    throw new Error("timeout (test)");
  };
  const last = at[n - 1]!;
  await w.go(last + 29_500 - w.sim.simMs, 500);
  const tries = at.slice(n).map((t) => Math.round((t - last) / 1_000));
  assert.ok(tries.length === 1 && tries[0]! >= 20, `${tries} (the next try is 10 s after it)`);
  assert.equal(w.sim.sellLog.length + w.sim.stopLog.length + w.rows("bare_remainder").length - bare, 0);
  await w.go(180_000, 500);
  assert.equal(w.sim.sellLog.length + w.sim.stopLog.length + w.rows("bare_remainder").length - bare, 0, "three minutes of silence");
  const later = at.slice(n).map((t) => Math.round((t - last) / 1_000));
  assert.ok(later.length >= 8 && later.length <= 11, `asked on: ${later}`);
  const stop = w.sim.orders.flatMap((o) => [o, ...o.legs]).find((l) => l.id === w.sim.replaceLog[0]!.newId)!;
  stop.status = "canceled";
  stop.canceledAt = new Date(w.sim.simMs).toISOString();
  await w.go(30_000, 500);
  assert.equal(w.sim.sellLog.length + w.sim.stopLog.length, 0, "really lost, and not answered: not found (the stated cost)");
  (w.sim as any).getOrderById = g;
  await w.go(36_000, 500);
  assert.deepEqual(w.sim.stopLog.map((x) => [x.qty, x.stopPrice]), [[10, 99.98]], "answered: protected, at the raised price");
  assert.equal(w.sim.oversellAttempts, 0);
});

test("the asks stand aside: under 100 of Alpaca's remaining, with a sell in the queue, and past the trail's own 36 requests a minute none is made; and raises leave room by the same count", async () => {
  const { w } = await raised({ midday: false }, (x) => void (x.sim.hideSuccessors = true));
  const trail: any = w.r.worker.trail;
  let looks = 0;
  trail.d.lookup = async () => (looks++, null);
  const tick = async () => {
    trail.askStops(w.sim.simMs);
    await settle();
  };
  const p = [...trail.byEntry.values()][0];
  const due = () => ((p.seenOpenAtMs = null), (p.askedMs = 0), (p.askAfterMs = 0));
  due();
  trail.d.remaining = () => 99;
  await tick();
  assert.equal(looks, 0);
  trail.d.remaining = () => 150;
  const gate = trail.d.gate();
  const idle = gate.idle;
  gate.idle = () => false;
  due();
  await tick();
  assert.equal(looks, 0);
  gate.idle = idle;
  trail.requests = Array.from({ length: 36 }, () => w.sim.simMs - 10_000);
  due();
  await tick();
  assert.equal(looks, 0);
  assert.match(String(trail.limits(null)), /36 requests/);
  trail.requests = Array.from({ length: 34 }, () => w.sim.simMs - 10_000);
  assert.match(String(trail.limits(null)), /36 requests/, "a raise needs three");
  await tick();
  assert.equal(looks, 1);
  assert.equal(trail.requests.length, 35, "counted");
  trail.requests = Array.from({ length: 9 }, () => w.sim.simMs - 1_000);
  due();
  await tick();
  assert.equal(looks, 1, "9 in 5 s");
});

// The masking: the live updates connected but saying nothing, the list hiding the successor throughout, the stop seen open once.
for (const both of [false, true]) {
  test(`connected but silent live updates, the list hiding the successor: the raised stop ends unannounced ${both ? "with the take-profit" : "alone (its take-profit still shown open)"}: protected within ${both ? "16" : "41"} s, at the raised price or sold`, async () => {
    const { w, id } = await raised({ midday: false }, (x) => void (x.sim.hideSuccessors = true));
    await w.go(100_000, 1_000); // seen open; the asks have grown to a minute
    w.sim.onOrderEvent = null; // connected, silent
    const t0 = w.sim.simMs;
    const e = w.entry(id);
    const stop = w.sim.orders.flatMap((o) => [o, ...o.legs]).find((l) => l.id === w.sim.replaceLog[0]!.newId)!;
    for (const l of both ? [stop, ...e.legs.filter((x) => x.type === "limit")] : [stop]) {
      l.status = "canceled";
      l.canceledAt = l.updatedAt = new Date(t0).toISOString();
    }
    await w.go(both ? 16_000 : 41_000, 500);
    assert.ok(w.sim.sellLog.length + w.sim.stopLog.length >= 1, "protected");
    const at = [...w.sim.sellLog, ...w.sim.stopLog][0]!.at - t0;
    assert.ok(at <= (both ? 16_000 : 41_000), `${at} ms`);
    for (const s of w.sim.stopLog) assert.equal(s.stopPrice, 99.98);
    assert.equal(w.sim.oversellAttempts, 0);
  });
}

// ------------------------------------------------ no raise while protection work runs or waits ------------------------------------------------
test("any entry's protection work, running or waiting, holds every raise back, one reason at a time", async () => {
  const w = await trailRig();
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  const k: any = w.r.worker;
  const blocked = () => k.trailBlocked("AAA", id);
  assert.equal(blocked(), null);
  const flag = (set: () => void, unset: () => void) => {
    set();
    assert.match(String(blocked()), /protection work on another position/);
    unset();
    assert.equal(blocked(), null);
  };
  flag(() => k.loop.running.add("other"), () => k.loop.running.delete("other"));
  flag(() => k.loop.wakes.set("other", {}), () => k.loop.wakes.delete("other"));
  flag(() => k.loop.roomWakes.set("other", {}), () => k.loop.roomWakes.delete("other"));
  flag(() => k.syncMemory.stuck.set("other", {}), () => k.syncMemory.stuck.delete("other"));
  flag(() => k.stopCancelPending.set("other", {}), () => k.stopCancelPending.delete("other"));
  flag(() => k.lostExitsPending.set("other", {}), () => k.lostExitsPending.delete("other"));
  flag(() => k.syncMemory.freshStops.set("other", { status: "unclear", stopClientOrderId: "x" }), () => k.syncMemory.freshStops.delete("other"));
  k.syncMemory.freshStops.set("other", { status: "new", stopClientOrderId: "x" });
  assert.equal(blocked(), null, "a remainder under its confirmed fresh stop is not work");
  k.syncMemory.freshStops.delete("other");
});

test("BBB's raise is not started while AAA's sale is being prepared (its lookup), nor finished if it was only reading when the sale began; and after it is done raises go on", async () => {
  for (const when of ["prepared", "reading"] as const) {
    const w = await trailRig({ midday: false });
    const a = await w.hold("AAA", 10, 100);
    await w.hold("BBB", 10, 100);
    await w.go(11_000);
    let release: () => void = () => undefined;
    const find = w.sim.findOrderByClientId.bind(w.sim);
    (w.sim as any).findOrderByClientId = async (x: string) => {
      if (x === a) await new Promise<void>((r) => (release = r));
      return find(x);
    };
    let letGo: () => void = () => undefined;
    if (when === "reading") {
      const pos = w.sim.listPositions.bind(w.sim);
      let first = true;
      (w.sim as any).listPositions = async () => {
        if (first) {
          first = false;
          await new Promise<void>((r) => (letGo = r));
        }
        return pos();
      };
      await w.prints("BBB", 101);
    }
    for (const l of w.entry(a).legs) {
      l.status = "canceled";
      l.canceledAt = l.updatedAt = new Date(w.sim.simMs).toISOString();
      w.sim.onOrderEvent!("canceled", structuredClone(l), w.sim.simMs);
    }
    await settle();
    await w.go(700, 100);
    if (when === "prepared") await w.prints("BBB", 101);
    letGo();
    await settle();
    assert.equal(w.sim.replaceLog.length, 0, when);
    release();
    await w.go(6_000, 100);
    assert.deepEqual(w.sim.sellLog.map((s) => s.symbol), ["AAA"]);
    assert.deepEqual(w.rows("stop_raise_wait"), [], "the sale waited for no raise");
    await w.go(65_000, 500);
    await w.prints("BBB", 102);
    assert.equal(w.sim.replaceLog.length, 1, "afterwards");
  }
});

test("one clock a sale: what it waits for a held cancel report, for the raise itself and in the gate adds up, at most 1 s, each row with the sale's total so far", async () => {
  // The gate: a sale that already waited 300 ms, then 640 ms behind the replace.
  let t = 0;
  let answer: (v: unknown) => void = () => undefined;
  const broker: any = {
    listOrdersPaged: async () => ({ orders: [], complete: true, pages: 1 }),
    listPositions: async () => ["AAA", "BBB"].map((symbol) => ({ symbol, qty: 10, qtyAvailable: 10, marketValue: 0, avgEntryPrice: 0, unrealizedPl: 0 })),
    replaceOrder: () => new Promise((r) => (answer = r)),
    submitSell: async (s: any) => ((t += 5_000), { id: "s", clientOrderId: s.clientOrderId }),
  };
  const told: any[] = [];
  const gate = new SellGate({ broker, say: async () => true, nowMs: () => t, onRaiseWait: (x) => (y) => void told.push([x.saleSymbol, y.waitedMs, y.totalMs]) });
  const raise = gate.raise({ orderId: "o", symbol: "AAA", qty: 10, clientOrderId: "cyrus-t-1", reason: "raise", timeoutMs: 1_000, decide: () => ({ stopPrice: 99.5 }) });
  for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r));
  const sale = { waitedMs: 300 };
  const one = gate.sell({ symbol: "BBB", qty: 1, clientOrderId: "cyrus-x-1", reason: "x", raiseSale: sale });
  const two = gate.sell({ symbol: "AAA", qty: 1, clientOrderId: "cyrus-x-2", reason: "x" });
  t = 640;
  answer({ id: "n", clientOrderId: "cyrus-t-1", status: "new" });
  await raise;
  await one;
  await two;
  assert.equal(sale.waitedMs, 940);
  // (The second sell queued behind the first too: that part is not the raise's.)
  assert.deepEqual(told, [["BBB", 640, 940], ["AAA", 640, 640]]);
  // The sale's own wait: only what is left of its second, whatever the raise still has.
  const rows: any[] = [];
  let now = 0;
  const waits = { inFlight: () => ({ symbol: "AAA", leftMs: 1_000, fromMs: 0, settled: new Promise<void>(() => undefined), outcome: () => null }), unsettledIds: () => [], noteWait: (x: any) => void rows.push(x) };
  const s2 = { waitedMs: 700 };
  await waitForRaise(waits, new Set(["AAA"]), "x", async (ms) => void (now += ms), () => now, s2);
  assert.deepEqual([rows.length, rows[0].waitedMs, rows[0].totalMs, s2.waitedMs, now], [1, 300, 1_000, 1_000, 300]);
  await waitForRaise(waits, new Set(["AAA"]), "x", async (ms) => void (now += ms), () => now, s2);
  assert.equal(rows.length, 1, "nothing left: no wait");
  assert.equal(RAISE_SALE_WAIT_MS, 1_000);
});

test("in the worker: what a held cancel report cost is the start of that symbol's sale clock, carried through its sale into the sell gate; a sale minutes later starts its own", async () => {
  const w = await trailRig({ midday: false });
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  w.sim.pendingReplaceMs = 300;
  w.sim.rejectReplaceAfterMs = 400; // refused a moment later: the held cancel is told on then
  const k: any = w.r.worker;
  const sales: any[] = [];
  const flatten = k.liquidator.flatten.bind(k.liquidator);
  k.liquidator.flatten = async (o: any) => (sales.push([o.only?.[0], o.raiseSale && { ...o.raiseSale }, o.raiseSale]), flatten(o));
  const sells: any[] = [];
  const sell = k.sellGate.sell.bind(k.sellGate);
  k.sellGate.sell = (r: any, t: any) => (sells.push(r.raiseSale), sell(r, t));
  await w.prints("AAA", 101);
  for (const l of w.entry(id).legs) {
    l.status = "canceled";
    l.canceledAt = l.updatedAt = new Date(w.sim.simMs).toISOString();
    w.sim.onOrderEvent!("canceled", structuredClone(l), w.sim.simMs);
  }
  await settle();
  await w.go(6_000, 100);
  const held = w.rows("stop_raise_wait").filter((r) => r.where === "cancel report");
  assert.equal(held.length, 1);
  assert.ok(held[0].waitedMs > 0 && held[0].waitedMs <= 1_000 && held[0].totalMs === held[0].waitedMs);
  assert.deepEqual(w.sim.sellLog.map((s) => s.symbol), ["AAA"]);
  const mine = sales.find((x) => x[0] === "AAA")!;
  assert.deepEqual(mine[1], { waitedMs: held[0].waitedMs });
  assert.ok(sells.length >= 1 && sells.every((x) => x === mine[2]), "the same clock in the gate");
  const trail = k.trail;
  assert.equal(trail.saleFor("AAA").waitedMs, 0, "used once");
  trail.saleWaits.set("AAA", { sale: { waitedMs: 400 }, atMs: w.sim.simMs });
  assert.equal(trail.saleFor("AAA").waitedMs, 400);
  assert.equal(trail.saleFor("AAA").waitedMs, 0, "once");
  trail.saleWaits.set("AAA", { sale: { waitedMs: 400 }, atMs: w.sim.simMs - 6_000 });
  assert.equal(trail.saleFor("AAA").waitedMs, 0, "an old one is another sale's");
  // The gate's row carries the sale's total.
  k.sellGate.d.onRaiseWait({ reason: "x", saleSymbol: "AAA", raiseSymbol: "BBB", startedAtMs: w.sim.simMs })({ waitedMs: 100, totalMs: 500 });
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(w.rows("stop_raise_wait").filter((r) => r.where === "sell gate").map((r) => [r.waitedMs, r.totalMs]), [[100, 500]]);
});

test("a liquidation goes on from the clock it is given, and gives it to the gate; a held cancel report is released when the RAISE's second is up, not when one sale's is", async () => {
  const { w } = await raised({ midday: false });
  const rows: any[] = [];
  const sells: any[] = [];
  const gate: any = { abandonRaise: () => undefined, sell: async (r: any) => (sells.push(r.raiseSale), { status: "refused", reason: "x" }), invalidate: () => undefined, look: async () => ({ open: [], positions: [] }), needsRead: () => false, idle: () => true };
  let now = 0;
  const raise = { inFlight: () => ({ symbol: "AAA", leftMs: 1_000, fromMs: 0, settled: new Promise<void>(() => undefined), outcome: () => null }), unsettledIds: () => [], noteWait: (x: any) => void rows.push(x) };
  const liq = new Liquidator({ broker: w.sim as never, gate, now: () => new Date(now), sleep: async (ms: number) => void (now += ms), raise } as never);
  const sale = { waitedMs: 600 };
  for (const l of w.entry("cyrus-20261102-AAA-1").legs) l.status = "canceled";
  await liq.flatten({ reason: "x", tradeDate: D, only: ["AAA"], maxRounds: 1, raiseSale: sale });
  assert.deepEqual(rows.map((x) => [x.waitedMs, x.totalMs]), [[400, 1_000]]);
  assert.ok(sells.every((x) => x === sale));
  // releaseHeld
  const v = await trailRig({ midday: false });
  const id = await v.hold("AAA", 10, 100);
  await v.go(11_000);
  v.sim.refuseReplaceIf = () => 503;
  const trail: any = v.r.worker.trail;
  await v.prints("AAA", 101);
  trail.d.after = () => undefined;
  const st = v.entry(id).legs.find((l) => l.type === "stop")!;
  v.sim.onOrderEvent!("canceled", { ...structuredClone(st), status: "canceled", canceledAt: new Date(v.sim.simMs).toISOString() }, v.sim.simMs);
  await settle();
  const r = trail.byEntry.get(id).pending;
  assert.equal(r.held.length, 1);
  const note = (): void => trail.noteWait({ reason: "x", where: "sale", raiseSymbol: "AAA", saleSymbol: "AAA", startedAtMs: 0, waitedMs: 300, totalMs: 1_000, outcome: null });
  note();
  assert.equal(r.held.length, 1, "the raise's own second is not up");
  r.waitFromMs = v.sim.simMs - 1_000;
  note();
  assert.equal(r.held.length, 0);
});

// ------------------------------------------------ close-out moves in pieces ------------------------------------------------
for (const how of ["live update", "order list"] as const) {
  test(`a close-out move that fills in pieces is "close-out move filled", never the guard (${how}); so is one filled whole; the bracket's own take-profit in pieces is the guard`, async () => {
    for (const [cid, qty, why] of [
      ["cyrus-m-20261102-AAA-x", 4, ENDED_WHY.move],
      ["cyrus-m-20261102-AAA-x", 10, ENDED_WHY.move],
      ["", 4, ENDED_WHY.guard],
      ["", 10, ENDED_WHY.whole],
    ] as const) {
      const { w, id } = await raised({ midday: false });
      await w.go(11_000);
      const trail: any = w.r.worker.trail;
      const p = trail.byEntry.get(id);
      const take = structuredClone(w.entry(id).legs.find((l) => l.type === "limit")!);
      const o = { ...take, ...(cid ? { clientOrderId: cid } : {}), filledQty: qty, filledAvgPrice: 120, status: qty === 10 ? "filled" : "partially_filled" };
      if (how === "live update") trail.onUpdate({ event: qty === 10 ? "fill" : "partial_fill", order: o, positionQty: 10 - qty, atMs: w.sim.simMs, price: 120, fillQty: qty });
      else {
        const s = (await w.store.listOrders(D)).find((x) => x.clientOrderId === id)!;
        const copy = structuredClone(w.entry(id));
        copy.legs = [o, ...copy.legs.filter((l) => l.type !== "limit")] as never;
        trail.observeEntry(s, copy, w.sim.simMs);
      }
      assert.equal(p.endedWhy, why, `${cid} ${qty}`);
    }
  });
}

// ------------------------------------------------ rows ------------------------------------------------
test("a position that closed while the worker was down: its ended row at the next start, from what was kept (once); one still open, and one this process closed, get no such row", async () => {
  const { w, id } = await raised({ midday: false });
  const b = await w.hold("BBB", 10, 100);
  await w.go(11_000);
  await w.prints("BBB", 101);
  const c = await w.hold("CCC", 10, 100);
  await w.go(11_000);
  await w.prints("CCC", 101);
  w.sim.triggerBracketStop(c, 99.9);
  await settle();
  await w.go(12_000); // CCC closed by this process
  (w.r.worker as any).stop();
  w.sim.onOrderEvent = null;
  w.sim.triggerBracketStop(id, 99.9);
  await w.store.updateOrder(id, { closedAt: new Date(w.sim.simMs).toISOString() });
  const v = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 2_000).toISOString(), midday: false });
  await v.go(30_000, 500);
  const rows = v.rows("stop_raise_ended");
  assert.deepEqual(rows.map((r) => [r.symbol, r.entry, r.raisesSent, r.raisesInForce, r.firstStop, r.lastStop, r.withoutStopMs, r.closedWhileDown, r.rebuilt]), [["AAA", id, 1, 1, 99, null, null, true, true]]);
  assert.ok(v.r.worker.trail.position(b), "BBB goes on");
  assert.equal((await w.store.getControl<any>(trailStateKey(D))).entries[id], undefined);
  (v.r.worker as any).stop();
  const u = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 2_000).toISOString(), midday: false });
  await u.go(30_000, 500);
  assert.equal(u.rows("stop_raise_ended").length, 0, "once");
});

test("a raise counted in force and then rejected is counted in the ended row's `reverted`", async () => {
  const { w, id } = await raised({ midday: false }, (x) => void (x.sim.rejectReplaceAfterMs = 0));
  w.sim.rejectReplaceAfterMs = -1;
  await w.go(12_000);
  const trail: any = w.r.worker.trail;
  await w.go(60_000, 1_000);
  await w.prints("AAA", 103);
  const p = trail.byEntry.get(id);
  assert.ok(p.inForce >= 1 && p.prev);
  trail.revert(p, p.stopId, "live update");
  assert.equal(p.reverted, 1);
  w.sim.triggerBracketStop(id, 98.9);
  await settle();
  await w.store.updateOrder(id, { closedAt: new Date(w.sim.simMs).toISOString() });
  await w.go(12_000);
  assert.equal(w.rows("stop_raise_ended")[0].reverted, 1);
});

test("held back: old trades and too few trades are counted, once each time they become so", async () => {
  const w = await trailRig();
  await w.hold("AAA", 10, 100);
  await w.go(11_000);
  const trail: any = w.r.worker.trail;
  trail.takeMinute();
  await w.print("AAA", 101);
  assert.deepEqual(trail.takeMinute().heldBack, { "no two trades": 1 });
  await w.go(15_000);
  await w.print("AAA", 101); // the older of the two is 15 s old
  assert.deepEqual(trail.takeMinute().heldBack, { "trades too old": 1 });
  for (let i = 0; i < 3; i++) trail.consider(trail.byEntry.values().next().value);
  const again = trail.takeMinute();
  assert.equal(again?.heldBack["trades too old"], undefined, "not once a print");
});

// ------------------------------------------------ the gate's and the sale's own checks ------------------------------------------------
test("a raise whose reads take more than their two requests sends nothing; nor does one whose open orders do not fit one page", async () => {
  const w = await trailRig({ midday: false });
  await w.hold("AAA", 10, 100);
  await w.go(11_000);
  const pos = w.sim.listPositions.bind(w.sim);
  (w.sim as any).listPositions = async () => (requestScope.getStore()?.reservation?.charge("/v2/positions"), pos());
  await w.prints("AAA", 101);
  assert.equal(w.sim.replaceLog.length, 0);
  assert.match(w.rows("stop_raise_dropped")[0].why, /more than their two requests/);
  (w.sim as any).listPositions = pos;
  await w.go(15_000);
  const lp = w.sim.listOrdersPaged.bind(w.sim);
  (w.sim as any).listOrdersPaged = async (st: any, a: any, p: any) => ({ ...(await lp(st, a, p)), ...(p === 1 ? { complete: false } : {}) });
  await w.prints("AAA", 101);
  assert.equal(w.sim.replaceLog.length, 0);
  assert.match(w.rows("stop_raise_dropped")[1].why, /longer than one page/);
});

test("which stop is in force cannot be told (after a restart): asked once a try, not four times; nothing sold or cancelled before the second ask 0.5 s later; a rejected successor is not taken for the stop; told later, the next time starts afresh", async () => {
  const { w, id } = await raised({ midday: false }, (x) => void (x.sim.hideSuccessors = true));
  (w.r.worker as any).stop();
  const real = w.sim.getOrderById.bind(w.sim);
  const nu = w.sim.replaceLog[0]!.newId;
  // Alpaca's answers: the successor `rejected` (it took its answer back), then nothing new.
  let mode: "rejected" | "real" = "rejected";
  const asked: number[] = [];
  (w.sim as any).getOrderById = async (x: string) => {
    asked.push(w.sim.simMs);
    const o = await real(x);
    return mode === "rejected" && o && x === nu ? { ...o, status: "rejected" } : o;
  };
  let cancels = 0;
  const cancel = w.sim.cancelOrder.bind(w.sim);
  (w.sim as any).cancelOrder = async (x: string) => (cancels++, cancel(x));
  const t0 = w.sim.simMs;
  const v = await trailRig({ store: w.store, sim: w.sim, start: new Date(t0 + 1_000).toISOString(), midday: false });
  await settle();
  assert.ok(asked.length >= 1);
  const first = asked[0]!;
  const inFirst = asked.filter((t) => t - first < 400).length;
  assert.equal(inFirst, 1, "once a try");
  assert.equal(cancels + w.sim.sellLog.length + w.sim.stopLog.length, 0, "nothing on the first try");
  mode = "real";
  await v.go(1_000, 100);
  assert.equal(cancels + w.sim.sellLog.length + w.sim.stopLog.length, 0, "the second ask told it");
  assert.ok(v.r.worker.trail.position(id));
  assert.equal((v.r.worker as any).syncMemory.stopUnknown.size, 0, "the next time starts afresh");
});

// ------------------------------------------------ replies ------------------------------------------------
test("the replies: raises pause under a stop flag and come back after `resume`; the earlier positions are trailed again after `trail off`; after the last entry it says so; `status` says the pause only while the flag is on", async () => {
  const w = await trailRig({ midday: false });
  const last = () => w.r.bot.posts.filter((p) => p.channel === "commands").at(-1)!.text;
  const say = async (text: string) => {
    w.r.ownerSays(text, new Date(w.sim.simMs).toISOString());
    await w.go(6_000);
    return last();
  };
  // Messaging fix of 2026-12-17: `trail on uncapped` is confirmed by the day's summary; the stop-flag sentence is in `help trail`.
  const on = w.r.bot.posts.find((p) => p.channel === "commands" && p.text.startsWith("**Monday 2026-11-02: set") && p.text.includes("\n- Trail: on, uncapped"))!.text;
  assert.match(helpTopic("trail"), /No stop is raised while a stop flag is on; raises come back after `resume` \(the first may be up to 60 seconds later\)\./);
  assert.ok(!on.includes("Trailed again"));
  await w.hold("AAA", 10, 100);
  await w.go(11_000);
  await w.prints("AAA", 101);
  await say("trail off");
  const again = await say("trail on uncapped");
  assert.match(again, /\*\*Note\*\* `trail on uncapped`: Trailed again from where their stops stand: open uncapped positions: AAA\./);
  assert.ok(!(await say("status")).includes("no raises while the stop flag is on"));
  await say("stop");
  assert.match(await say("status"), /Trail today: .*; no raises while the stop flag is on/);
  await say("resume");
  await say("trail off");
  w.r.setNow("20:05:00");
  await settle();
  const late = await say("trail on uncapped");
  assert.match(late, /\*\*Warning\*\* `trail on uncapped`: No entries are left today \(last entry 2:00 PM CT\), so no new position will be trailed\./);
  assert.ok(!late.includes("Entries sent from now on"));
});
void TRAIL_PHASE;
void TRAIL_UNCAPPED_PHASE;

test("the freshness rule, piece by piece: the age, a copy that changed, what the live updates said, the steps after a change (9, 18, 36, 60 s), and the list's own sighting", async () => {
  const { w, id } = await raised({ midday: false }, (x) => void (x.sim.hideSuccessors = true));
  const trail: any = w.r.worker.trail;
  const p = trail.byEntry.get(id);
  const nu = w.sim.replaceLog[0]!.newId;
  const listed = async () => structuredClone((await w.sim.listOrdersPaged("all", "2000-01-01T00:00:00Z")).orders.find((o) => o.clientOrderId === id)!);
  const shown = (o: any) => trail.view(o).legs.some((l: any) => l.id === nu && l.status === "held");
  const copy = await listed();
  trail.learn((await w.sim.getOrderById(nu))!, "lookup", w.sim.simMs);
  p.checkedAtMs = -Infinity;
  p.askMs = STOP_ASK_FIRST_MS;
  const now = w.sim.simMs;
  for (const [ask, age, yes] of [[20_000, 29_000, true], [20_000, 31_000, false]] as const) {
    p.askMs = ask;
    p.seenOpenAtMs = now - age;
    assert.equal(shown(copy), yes, `${ask} ${age}`);
  }
  p.askMs = STOP_ASK_FIRST_MS;
  p.seenOpenAtMs = now;
  p.legGone = true;
  assert.equal(shown(copy), false, "the live updates said an exit is gone");
  p.legGone = false;
  const changed = structuredClone(copy);
  Object.assign(changed.legs.find((l: any) => l.type === "limit")!, { filledQty: 3, status: "partially_filled" });
  assert.equal(shown(changed), false);
  const stop = (await w.sim.getOrderById(nu))!;
  const steps: number[] = [];
  for (let i = 0; i < 4; i++) {
    trail.learn(stop, "sale lookup", now, changed);
    assert.equal(shown(changed), true, "the decision that asked");
    p.checkedAtMs = -Infinity;
    steps.push(p.askMs);
    p.seenOpenAtMs = now - p.askMs + 10;
    assert.equal(shown(changed), true);
    p.seenOpenAtMs = now - p.askMs - 10;
    assert.equal(shown(changed), false);
  }
  assert.deepEqual(steps, [9_000, 18_000, 36_000, 60_000]);
  assert.equal(trail.askStops(now), undefined);
  // The pass does not ask about a copy that changed (the order sync does).
  let looks = 0;
  trail.d.lookup = async () => (looks++, null);
  p.seenOpenAtMs = null;
  p.askedMs = 0;
  trail.askStops(now);
  await settle();
  assert.equal(looks, 0);
  // The list itself shows the stop by its own id: its own copy is what was seen.
  const own = structuredClone(copy);
  own.legs = [...own.legs.filter((l: any) => l.type === "limit"), structuredClone(stop)];
  trail.observe([own], now);
  assert.ok(p.sig.startsWith("whole "));
  assert.equal(p.askMs, STOP_ASK_FIRST_MS);
  assert.equal(p.seenOpenAtMs, now);
});

test("a take-profit partly filled whose raised stop Alpaca keeps (the live updates down, the list hiding it): nothing is asked; it is replaced at once by a fresh stop at the raised price (Michael's choice (c) of 2026-12-01), once", async () => {
  const { w, id } = await raised({ midday: false }, (x) => void (x.sim.hideSuccessors = true));
  await w.go(12_000, 500);
  await w.setLive(false);
  const take = w.entry(id).legs.find((l) => l.type === "limit")!;
  take.filledQty = 3;
  take.status = "partially_filled";
  (w.sim as any).positionsMap.set("AAA", { qty: 7, avg: 100 });
  (w.sim as any).cash += 3 * 101;
  let asks = 0;
  const g = w.sim.getOrderById.bind(w.sim);
  (w.sim as any).getOrderById = async (x: string) => (currentTag() === "raise" ? 0 : asks++, g(x)); // (a healthy stop's own ask, before the sync saw the loss, aside)
  await w.go(300_000, 500);
  assert.equal(asks, 0);
  assert.deepEqual([w.sim.sellLog.length, w.sim.stopLog.map((x) => [x.qty, x.stopPrice]), w.sim.oversellAttempts], [0, [[7, 99.98]], 0]);
  assert.equal(w.sim.orders.flatMap((o) => [o, ...o.legs]).find((l) => l.id === w.sim.replaceLog[0]!.newId)!.status, "canceled", "the kept one went with the take-profit");
});

test("a pass asks about at most 3 stops, one after the other, and never starts a second round while one waits", async () => {
  const w = await twelve(true);
  const trail: any = w.r.worker.trail;
  trail.requests = [];
  trail.sends = [];
  const asked: string[] = [];
  let letGo: () => void = () => undefined;
  trail.d.lookup = (id: string) => (asked.push(id), new Promise((r) => (letGo = () => r(null))));
  for (const p of trail.byEntry.values()) Object.assign(p, { seenOpenAtMs: 0, askedMs: 0, askAfterMs: 0 });
  trail.askStops(w.sim.simMs);
  await settle();
  trail.askStops(w.sim.simMs);
  await settle();
  assert.equal(asked.length, 1, "one at a time");
  for (let i = 0; i < 5; i++) {
    letGo();
    await settle();
  }
  assert.equal(asked.length, 3);
  assert.equal(trail.requests.length, 3);
  // A raise counts three, its own lookup one.
  trail.requests = [];
  trail.hidesAtMs = -Infinity; // (with twelve hidden stops no raise has room)
  trail.d.lookup = async () => null;
  for (const p of trail.byEntry.values()) Object.assign(p, { seenOpenAtMs: w.sim.simMs, askedMs: w.sim.simMs, okSinceMs: w.sim.simMs });
  w.sim.refuseReplaceIf = () => 503;
  await w.prints("AAA", 104);
  assert.equal(trail.requests.length, 3);
  const p = [...trail.byEntry.values()].find((x: any) => x.symbol === "AAA") as any;
  assert.ok(p.pending);
  p.pending.sentAtMs -= 3_000;
  trail.tick();
  await settle();
  assert.equal(trail.requests.length, 4);
});

test("tracking started by a lookup: the whole chain of replaced stops, only today's entry, only an open stop; a copy with something sold ends its raises for the right reason", async () => {
  const { w, id } = await raised({ midday: false });
  const trail: any = w.r.worker.trail;
  const s = (await w.store.listOrders(D)).find((x) => x.clientOrderId === id)!;
  const copy = structuredClone(w.entry(id));
  const base = copy.legs.find((l) => l.type === "stop")!;
  const leg = (n: string, status: string, replaces: string | null) => ({ ...structuredClone(base), id: n, status, replaces, replacedBy: null });
  copy.legs = [copy.legs.find((l) => l.type === "limit")!, leg("s0", "replaced", null)] as never;
  const x = leg("s3", "held", "s2") as never;
  const fresh = () => {
    trail.byEntry.delete(id);
    trail.bySymbol.delete("AAA");
  };
  fresh();
  trail.track({ ...s, tradeDate: "2026-11-03" }, copy, x, ["s0", "s1", "s2"], w.sim.simMs);
  assert.equal(trail.knows(id), false, "another day's");
  trail.track(s, copy, leg("s3", "canceled", "s2") as never, ["s0"], w.sim.simMs);
  assert.equal(trail.knows(id), false, "not open");
  trail.saved.clear();
  trail.track(s, copy, x, ["s0", "s1", "s2"], w.sim.simMs);
  const p = trail.byEntry.get(id);
  assert.deepEqual([[...p.superseded].sort(), p.inForce, p.stopId, p.rebuilt, p.endedWhy], [["s0", "s1", "s2"], 3, "s3", true, null]);
  assert.equal(trail.needsCheck(copy), null, "known now");
  fresh();
  const part = structuredClone(copy);
  Object.assign(part.legs[0] as object, { filledQty: 3, status: "partially_filled" });
  trail.track(s, part, x, ["s0"], w.sim.simMs);
  assert.deepEqual([trail.byEntry.get(id).endedWhy, trail.byEntry.get(id).askMs], [ENDED_WHY.guard, 9_000]);
});

test("the sale's lookup follows the whole chain of replaced stops after a restart", async () => {
  const { w, id } = await raised({ midday: false }, (x) => void (x.sim.hideSuccessors = true));
  (w.r.worker as any).stop();
  await w.store.setControl(trailStateKey(D), { entries: {} }); // nothing kept
  // Alpaca's records: the list's replaced stop -> s1 -> s2 -> s3 (held).
  const first = w.sim.replaceLog[0]!.newId;
  const real = w.sim.getOrderById.bind(w.sim);
  const nu = (await real(first))!;
  const chain: Record<string, any> = {
    [first]: { ...nu, status: "replaced", replacedBy: "s2" },
    s2: { ...nu, id: "s2", status: "replaced", replaces: first, replacedBy: "s3" },
    s3: { ...nu, id: "s3", replaces: "s2", stopPrice: 100.5 },
  };
  (w.sim as any).getOrderById = async (x: string) => (chain[x] ? structuredClone(chain[x]) : real(x));
  const v = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 1_000).toISOString(), midday: false });
  await v.go(12_000, 500);
  const p = v.r.worker.trail.position(id)!;
  assert.deepEqual([p.stopId, p.stopPrice, p.inForce], ["s3", 100.5, 3]);
  assert.ok(p.superseded.has(first) && p.superseded.has("s2"));
  assert.equal(w.sim.sellLog.length + w.sim.stopLog.length, 0);
});

test("one clock a raise too: a whole-account sale asked 600 ms after a cancel report was first held for that raise waits at most the 400 ms left of it", async () => {
  const w = await trailRig({ midday: false });
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  w.sim.refuseReplaceIf = () => 503;
  await w.prints("AAA", 101);
  const st = w.entry(id).legs.find((l) => l.type === "stop")!;
  w.sim.onOrderEvent!("canceled", { ...structuredClone(st), status: "canceled", canceledAt: new Date(w.sim.simMs).toISOString() }, w.sim.simMs);
  await settle();
  await w.go(600, 100);
  await (w.r.worker as any).liquidator.flatten({ reason: "x", tradeDate: D, maxRounds: 1 });
  const [row] = w.rows("stop_raise_wait").filter((r) => r.where === "sale");
  assert.ok(row.waitedMs > 0 && row.waitedMs <= 400, JSON.stringify(row));
});

test("an entry that cannot be tracked (its stop found by a lookup): its remainder's fresh stop is at the price found, not at the copy's", async () => {
  const { w, id } = await raised({ midday: false }, (x) => void (x.sim.hideSuccessors = true));
  (w.r.worker as any).stop();
  const v = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 1_000).toISOString(), midday: false });
  const trail: any = v.r.worker.trail;
  trail.track = () => undefined;
  trail.byEntry.clear();
  v.sim.partialTakeProfitLive(id, 3, 120);
  await settle();
  await v.go(12_000, 500);
  assert.deepEqual(v.sim.stopLog.map((s) => [s.qty, s.stopPrice]), [[7, 99.98]]);
});

for (const kind of ["live", "down", "restart", "restart, then down"] as const) {
  test(`the request ceiling when every one of 12 hidden raised stops' take-profits shows part filled and Alpaca keeps the stops (${kind}): no lookup for them (the healthy asks before aside), each gets one fresh stop at the raised price, nothing is sold`, async () => {
    let w = await twelve(true);
    if (kind === "down") await w.setLive(false);
    for (const s of TWELVE) {
      const take = w.sim.orders.find((o) => o.symbol === s && o.side === "buy")!.legs.find((l) => l.type === "limit")!;
      take.filledQty = 3;
      take.status = "partially_filled";
      (w.sim as any).positionsMap.set(s, { qty: 7, avg: 100 });
      (w.sim as any).cash += 303;
    }
    if (kind.startsWith("restart")) {
      (w.r.worker as any).stop();
      w = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 1_000).toISOString(), midday: false });
      if (kind !== "restart") await w.setLive(false);
    }
    const before = w.rows("stop_raise_checked").length;
    const got = await minutes(w, 5);
    console.log(`KEPT12 ${kind}: ${JSON.stringify(got)}`);
    got.forEach((m, i) => assert.ok(m.asks <= (i === 0 ? 24 : 0), `minute ${i + 1}: ${JSON.stringify(m)}`));
    assert.equal(w.rows("stop_raise_checked").length, before, "no sale asked");
    assert.deepEqual([w.sim.sellLog.length, w.sim.stopLog.map((x) => `${x.symbol} ${x.qty} ${x.stopPrice}`).sort(), w.sim.oversellAttempts], [0, TWELVE.map((s) => `${s} 7 99.98`).sort(), 0]);
  });
}

test("the freshness asks and a raise's own lookup are made under the raise tag (outside the safety budget), and the asks are counted in the minute's statistics", async () => {
  const { w } = await raised({ midday: false }, (x) => void (x.sim.hideSuccessors = true));
  const trail: any = w.r.worker.trail;
  const tags: string[] = [];
  const lookup = trail.d.lookup;
  trail.d.lookup = async (id: string) => (tags.push(currentTag()), lookup(id));
  trail.takeMinute();
  w.r.worker.budget.takeMinute();
  trail.askStops(w.sim.simMs + 60_000);
  await settle();
  assert.deepEqual(tags, ["raise"]);
  const sent = w.r.worker.budget.takeMinute().sent as Record<string, number>;
  assert.deepEqual([sent.raise, sent.P1 ?? 0, sent.P2 ?? 0, sent.first ?? 0], [1, 0, 0, 0]);
  assert.equal(trail.takeMinute().asks, 1);
  assert.equal("asks" in trail.takeMinute(), false, "none: not there");
  const p = [...trail.byEntry.values()][0];
  w.sim.refuseReplaceIf = () => 503;
  Object.assign(p, { okSinceMs: w.sim.simMs, demoted: false });
  await w.prints("AAA", 104);
  assert.ok(p.pending);
  trail.requests = [];
  p.pending.sentAtMs -= 3_000;
  trail.tick();
  await settle();
  assert.equal(tags.at(-1), "raise");
  assert.equal(tags.length, 2);
});

// ------------------------------------------------ the asks go first ------------------------------------------------
test("the asks go first: with raises wanted all the time and hidden stops, no ask due is ever refused or kept waiting for room because of raises, at the minute's 36 and at the 5 s's 9; the trail's requests never pass either; with a list that shows the stops the raises keep their own 12", async () => {
  for (const n of [1, 6, 12]) {
    const w = await trailRig({ midday: false });
    const names = TWELVE.slice(0, n);
    for (const s of names) await w.hold(s, 10, 100);
    await w.go(11_000, 1_000);
    w.sim.hideSuccessors = true;
    const trail: any = w.r.worker.trail;
    const spent: number[] = [];
    const spend = trail.spend.bind(trail);
    trail.spend = (k: number) => {
      for (let i = 0; i < k; i++) spent.push(w.sim.simMs);
      spend(k);
    };
    let because = 0;
    const room = trail.requestRoom.bind(trail);
    trail.requestRoom = (k: number) => {
      const ok = room(k);
      const now = w.sim.simMs;
      const raises = (ms: number) => trail.raiseRequests.filter((t: number) => now - t < ms).length;
      const all = (ms: number) => trail.requests.filter((t: number) => now - t < ms).length;
      if (!ok && k === 1 && all(60_000) - raises(60_000) + 1 <= 36 && all(5_000) - raises(5_000) + 1 <= 9) because++;
      return ok;
    };
    let late = 0;
    const px = names.map(() => 101);
    for (let i = 0; i < 400; i++) {
      for (let j = 0; j < 3; j++) {
        const x = (i * 3 + j) % n;
        if (px[x]! < 117) await w.prints(names[x]!, (px[x]! += n === 1 ? 0.1 : 0.4));
      }
      await w.go(500, 500);
      for (const p of trail.byEntry.values()) if (trail.askable(p) && w.sim.simMs - p.listedAtMs > 15_000) late = Math.max(late, w.sim.simMs - trail.askDue(p));
    }
    assert.equal(because, 0, `${n}`);
    assert.ok(late <= 5_500, `${n}: ${late} ms past its time (a pass is every 5 s)`);
    for (const t of spent) {
      assert.ok(spent.filter((x) => x >= t && x < t + 60_000).length <= 36);
      assert.ok(spent.filter((x) => x >= t && x < t + 5_000).length <= 9);
    }
    assert.ok(w.sim.replaceLog.length >= 1);
  }
});

test("the asks go first, at the limits: the raises' 36 a minute or 9 in 5 s as they would stand, with asks to come, hold a raise back; a list that has hidden nothing keeps no room", async () => {
  const w = await twelve(true);
  const trail: any = w.r.worker.trail;
  const now = () => w.sim.simMs;
  trail.requests = [];
  trail.sends = [];
  trail.raiseRequests = [];
  const all = [...trail.byEntry.values()] as any[];
  const hidden = (k: number, due: number) => all.forEach((p, i) => Object.assign(p, { listedAtMs: i < k ? -Infinity : now(), seenOpenAtMs: now() - 20_000 + due, askedMs: 0, askAfterMs: 0, askMs: 20_000 }));
  trail.hidesAtMs = now();
  for (const [k, sent, ok] of [[0, 30, true], [0, 31, false], [5, 15, true], [5, 16, false], [10, 0, true], [11, 0, false]] as const) {
    hidden(k, 10_000); // due in 10, 30 and 50 s: three each, and the new stop's own three
    trail.raiseRequests = Array.from({ length: sent }, () => now() - 30_000);
    assert.equal(trail.leavesAsksRoom(), ok, `${k} hidden, ${sent} raise requests`);
  }
  for (const [k, sent, ok] of [[1, 3, true], [3, 3, true], [5, 3, true], [1, 6, false], [0, 6, true], [0, 7, false]] as const) {
    hidden(k, 4_000);
    if (k === 5) trail.raiseRequests = [];
    trail.raiseRequests = Array.from({ length: sent }, () => now() - 1_000);
    assert.equal(trail.leavesAsksRoom(), ok, `${k} due in 5 s, ${sent} in the last 5 s`);
  }
  hidden(0, 0);
  trail.raiseRequests = Array.from({ length: 33 }, () => now() - 61_000);
  assert.equal(trail.leavesAsksRoom(), true, "over a minute ago");
  // What the list said: one read before the raise took over says nothing; one after it that shows the stop says it is not hidden.
  const p0 = all[0];
  const e = w.sim.orders.find((o) => o.symbol === p0.symbol && o.side === "buy")!;
  const gone = { ...structuredClone(e), legs: structuredClone(e.legs).filter((l) => l.id !== p0.stopId) };
  trail.hidesAtMs = -Infinity;
  p0.askedMs = now() - 1_000;
  trail.observe([gone], now() - 2_000);
  assert.equal(trail.hidesAtMs, -Infinity);
  trail.observe([gone], now());
  assert.equal(trail.hidesAtMs, now());
  p0.listedAtMs = -Infinity;
  const real = (await w.sim.getOrderById(p0.stopId))!;
  trail.observe([{ ...gone, legs: [...gone.legs, { ...real, legs: [] }] }], now());
  assert.equal(p0.listedAtMs, now());
  trail.hidesAtMs = now() - 60_000;
  hidden(12, 0);
  trail.raiseRequests = Array.from({ length: 33 }, () => now() - 30_000);
  assert.equal(trail.leavesAsksRoom(), true, "nothing hidden in the last minute");
});
