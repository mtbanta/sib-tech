// The trailing stop: no stop lookup in a sale once an entry's loss is known (its fresh copy shows it, or a live update told of it): Michael's choice (c) of
// 2026-12-01, about 4:25 PM CT ("Once a loss is shown, do not ask Alpaca about the raised stop; protect at once from the stored raised price"; it took
// the place of round 8's 1 s limit). A copy that shows the take-profit whole, nothing told, is asked about with no limit (his answer 2), and a lookup in
// progress is left when the loss becomes known (his answer 3 of 2:25 PM); what it answers later changes nothing.
// Allowance: one step of these tests' clock (STEP); nothing else.
import { test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { trailRig, type TrailRig } from "./trail-rig.ts";
import { settle } from "./rig.ts";
import { SimBroker } from "./sim-broker.ts";
import { hangLookups, overlapPauses } from "./hang.ts";

const test = (name: string, fn: () => void | Promise<void>): void => void nodeTest(name, { timeout: 300_000 }, fn);
const STEP = 100;
const NAMES = Array.from({ length: 13 }, (_, i) => String.fromCharCode(65 + i).repeat(3));
const stopById = (w: TrailRig, id: string) => w.sim.orders.flatMap((o) => [o, ...o.legs]).find((l) => l.id === id)!;
const buy = (w: TrailRig, sym: string) => w.sim.orders.find((o) => o.symbol === sym && o.side === "buy")!;
const take = (w: TrailRig, sym: string) => buy(w, sym).legs.find((l) => l.type === "limit")!;
const stopOf = (w: TrailRig, sym: string) => {
  const r = w.sim.replaceLog.filter((x) => stopById(w, x.newId)?.symbol === sym).at(-1);
  return r ? stopById(w, r.newId) : buy(w, sym).legs.find((l) => l.type === "stop")!;
};
const acted = (w: TrailRig, sym: string) => [...w.sim.sellLog, ...w.sim.stopLog, ...w.sim.pairLog].find((x) => x.symbol === sym)?.at ?? null;
function end(w: TrailRig, l: any, tell = false) {
  l.status = "canceled";
  l.canceledAt = l.updatedAt = new Date(w.sim.simMs).toISOString();
  if (tell) w.sim.onOrderEvent!("canceled", structuredClone(l), w.sim.simMs);
}
function part(w: TrailRig, sym: string, tell = false) {
  Object.assign(take(w, sym), { filledQty: 3, status: "partially_filled" });
  (w.sim as any).positionsMap.set(sym, { qty: 7, avg: 100 });
  (w.sim as any).cash += 303;
  if (tell) w.sim.onOrderEvent!("partial_fill", structuredClone(take(w, sym)), w.sim.simMs);
}
// n positions, each raised once to 99.98 (with trailing on), the order list hiding every raised stop.
async function hidden(n: number, on: boolean, moreMs = 30_000) {
  const w = await trailRig({ midday: false, trail: on });
  for (const s of NAMES.slice(0, n)) await w.hold(s, 10, 100);
  await w.go(11_000, 1_000);
  w.sim.hideSuccessors = true;
  const trail: any = w.r.worker.trail;
  trail.leavesAsksRoom = trail.requestRoom = () => true;
  for (const s of NAMES.slice(0, n)) {
    await w.prints(s, 101);
    await w.go(6_000, 1_000);
  }
  delete trail.leavesAsksRoom;
  delete trail.requestRoom;
  await w.go(moreMs, 1_000);
  await w.go(10_000 - (w.sim.simMs % 10_000), 100); // the same clock, so the same syncs, with trailing on and off
  return w;
}
type Kind = "part filled" | "both exits gone";
function lose(w: TrailRig, sym: string, kind: Kind, tell: boolean) {
  const stop = stopOf(w, sym);
  if (kind === "part filled") part(w, sym, tell);
  else end(w, take(w, sym), tell);
  end(w, stop, tell);
}
// Change 1 of 2026-12-21: sales of different stocks run side by side while Alpaca has room. These tests compare the trailing stop's lookups only, so
// the room is always there (a lookup takes room too; the room rule has its own tests, sale-lines-2026-12-21.test.ts) and pauses overlap.
const roomAlways = (w: TrailRig): void => void ((w.r.worker as any).liquidator.d.lineRoom = () => true);
const TABLE: string[] = [];

// The losses at the same moments with trailing on and off; each position at most 1 s later. `moment`: how long the outage has lasted at the loss.
async function losses(o: { n: number; kind: Kind; hangMs: number; live: boolean; moment: number; restart?: boolean }): Promise<{ on: number[]; off: number[]; most: number; attempts: number }> {
  const run = async (on: boolean) => {
    let w = await hidden(o.n + 1, on);
    let h = null as unknown as ReturnType<typeof hangLookups>;
    if (o.restart) {
      (w.r.worker as any).stop();
      h = hangLookups(w.sim, o.hangMs); // (before the restart: the entry is not tracked)
      overlapPauses(w.sim); // change 1 of 2026-12-21: the six sales run side by side, so their pauses overlap
      w = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 1_000).toISOString(), midday: false, trail: on });
    }
    roomAlways(w);
    if (!o.live) await w.setLive(false);
    if (!o.restart) h = hangLookups(w.sim, o.hangMs);
    await w.go(o.moment, STEP);
    const t0 = w.sim.simMs;
    for (const s of NAMES.slice(0, o.n)) lose(w, s, o.kind, o.live);
    await settle();
    for (let i = 0; i < 60 && NAMES.slice(0, o.n).some((s) => acted(w, s) === null); i++) await w.go(1_000, STEP);
    await w.go(3_000, STEP);
    assert.equal(w.sim.oversellAttempts, 0);
    assert.equal(acted(w, NAMES[o.n]!), null, "the healthy one kept");
    return { at: NAMES.slice(0, o.n).map((s) => (acted(w, s) ?? Infinity) - t0), most: h.mostInAir, attempts: h.attempts.length };
  };
  const on = await run(true);
  const off = await run(false);
  assert.equal(off.attempts, 0, "trailing off asks nothing by id");
  return { on: on.at, off: off.at, most: on.most, attempts: on.attempts };
}
for (const live of [false, true]) for (const kind of ["part filled", "both exits gone"] as const) for (const hangMs of [10_000, 30_750, Infinity]) {
  test(`${kind}, ${live ? "told by live updates" : "shown by its copy, the updates down"}, lookups hanging ${hangMs / 1_000} s: 1, 3, 6 and 12 positions as soon as with trailing off`, async () => {
    for (const n of [1, 3, 6, 12]) for (const moment of n <= 3 ? [2_000, 5_300, 8_700] : [5_300]) {
      const x = await losses({ n, kind, hangMs, live, moment });
      x.on.forEach((g, i) => assert.ok(Number.isFinite(g) && g <= x.off[i]! + STEP, `${n} positions, moment ${moment}, ${NAMES[i]}: ${x.on} against ${x.off}`));
      TABLE.push(`${live ? "told" : "shown"} | ${kind} | hang ${hangMs / 1_000} | ${n} | moment ${moment} | on max ${Math.max(...x.on)} off max ${Math.max(...x.off)} | most later ${Math.max(...x.on.map((g, i) => g - x.off[i]!))} | in the air ${x.most}`);
    }
  });
}
test("after a restart (not tracked), told or shown, lookups hanging 30.75 s: as soon as with trailing off", async () => {
  for (const live of [false, true]) for (const kind of ["part filled", "both exits gone"] as const) for (const n of [1, 6]) for (const moment of [3_000, 24_000]) {
    const x = await losses({ n, kind, hangMs: 30_750, live, moment, restart: true });
    x.on.forEach((g, i) => assert.ok(Number.isFinite(g) && g <= x.off[i]! + STEP, `${live} ${kind} ${n} ${moment} ${NAMES[i]}: ${x.on} against ${x.off}`));
    TABLE.push(`restart ${live ? "told" : "shown"} | ${kind} | hang 30.75 | ${n} | moment ${moment} | on max ${Math.max(...x.on)} off max ${Math.max(...x.off)} | most later ${Math.max(...x.on.map((g, i) => g - x.off[i]!))}`);
  }
});


// ------------------------------------------------ a loss that becomes known while a whole copy's lookup hangs ------------------------------------------------
// The sale's own lookup is under way for two entries whose copies showed the take-profit whole (no limit for it), hanging.
async function wholeHanging(on: boolean, hangMs = 30_750): Promise<TrailRig> {
  const u = await hidden(2, on);
  (u.r.worker as any).stop();
  hangLookups(u.sim, hangMs);
  return trailRig({ store: u.store, sim: u.sim, start: new Date(u.sim.simMs + 1_000).toISOString(), midday: false, trail: on });
}
for (const moment of [300, 4_000, 12_000, 21_000]) for (const kind of ["part filled", "both exits gone"] as const) for (const told of [true, false]) {
  test(`${kind}, ${told ? "told" : "shown by the next list"} ${moment} ms into a whole copy's hanging lookup: as soon as with trailing off, the other kept`, async () => {
    const run = async (on: boolean) => {
      const w = await wholeHanging(on);
      if (!told) await w.setLive(false);
      await w.go(moment, STEP);
      if (on) assert.equal((w.r.worker as any).syncMemory.stopLookups.size, 2, "both wait for a lookup without a limit");
      const t0 = w.sim.simMs;
      lose(w, "AAA", kind, told);
      await settle();
      await w.go(30_000, STEP);
      assert.equal(w.sim.oversellAttempts, 0);
      if (on) {
        const rows = w.events.filter((e) => e.event === "stop_raise_checked" && e.data.symbol === "AAA" && e.at >= t0);
        assert.deepEqual(rows.map((e) => [e.data.cut, e.data.unanswered]), [[true, true]], "left, and nothing asked after");
        const row = rows[0]!;
        // It is not a wait for an answer: no row, no alert clock.
        assert.equal(w.events.filter((e) => e.event === "stop_unanswered_wait" && e.data.symbol === "AAA" && e.at >= t0 && e.at <= row.at).length, 0);
      }
      assert.equal(acted(w, "BBB"), null);
      return (acted(w, "AAA") ?? Infinity) - t0;
    };
    const on = await run(true);
    const off = await run(false);
    TABLE.push(`mid-hang ${told ? "told" : "shown"} | ${kind} | ${moment} ms in | on ${on} off ${off}`);
    assert.ok(on <= off + 2 * STEP, `${on} against ${off}`);
  });
}
test("the raised stop's own end told while a whole copy's lookup hangs (a tracked entry): looked at again at the next sync, not at the hang's end", async () => {
  const w = await hidden(1, true);
  const trail: any = w.r.worker.trail;
  const h = hangLookups(w.sim, 30_750);
  for (let i = 0; i < 300 && (w.r.worker as any).syncMemory.stopLookups.size === 0; i++) {
    const p = trail.byEntry.get([...trail.byEntry.keys()][0]);
    Object.assign(p, { seenOpenAtMs: w.sim.simMs - 300_000, askAfterMs: 0, askRetryMs: 0, checkedAtMs: -Infinity });
    await w.go(STEP, STEP);
  }
  assert.equal((w.r.worker as any).syncMemory.stopLookups.size, 1);
  const t0 = w.sim.simMs;
  end(w, stopOf(w, "AAA"), true);
  await settle();
  await w.go(14_000, STEP);
  assert.ok(acted(w, "AAA") !== null && acted(w, "AAA")! - t0 <= 12_000, `${acted(w, "AAA")! - t0}`);
  assert.ok(h.inAir >= 1, "the lookup itself still hangs");
});

test("told by a live update while the (frozen) list still shows the take-profit whole, lookups hanging: handled at the first look", async () => {
  const u = await hidden(1, true);
  (u.r.worker as any).stop();
  hangLookups(u.sim, 30_750);
  const w = await trailRig({ store: u.store, sim: u.sim, start: new Date(u.sim.simMs + 1_000).toISOString(), midday: false });
  await w.go(5_000, STEP);
  w.sim.freeze();
  const t0 = w.sim.simMs;
  lose(w, "AAA", "both exits gone", true);
  await settle();
  await w.go(8_000, STEP);
  const tried = w.events.find((e) => /^(sale_blocked|liquidation_result|fresh_stop)$/.test(e.event) && e.at >= t0)!;
  assert.ok(tried && tried.at - t0 <= 6_500, `${tried && tried.at - t0}`); // (the frozen list still holds the shares: the sale's own waits)
  assert.equal(w.events.filter((e) => e.event === "stop_raise_checked" && e.data.cut !== true && e.at >= t0).length, 0, "nothing asked");
});

// ------------------------------------------------ late answers ------------------------------------------------
test("what a left lookup answers later (open, replaced, filled, rejected, no such order, an error) changes nothing: the same sales, stops, rows and alerts as one that never answers, and no rejection is left unhandled", async () => {
  const unhandled: unknown[] = [];
  const onUnhandled = (e: unknown): void => void unhandled.push(e);
  process.on("unhandledRejection", onUnhandled);
  try {
    for (const kind of ["part filled", "both exits gone"] as const) for (const refuse of [false, true]) {
      const run = async (late: string) => {
        const u = await hidden(2, true);
        (u.r.worker as any).stop();
        const of = async (id: string) => {
          if (late === "error") throw new Error("late error (test)");
          if (late === "null") return null;
          const x = structuredClone(stopById(u, id)) as any;
          if (late === "open") return { ...x, status: "held", canceledAt: null };
          if (late === "replaced") return { ...x, status: "replaced", replacedBy: "00000000-0000-0000-0000-00000000abcd" };
          if (late === "filled") return { ...x, status: "filled", filledQty: 10, filledAvgPrice: 99.9, canceledAt: null };
          return { ...x, status: "rejected" };
        };
        const h = hangLookups(u.sim, late === "never" ? Infinity : 4_400, { late: of });
        const w = await trailRig({ store: u.store, sim: u.sim, start: new Date(u.sim.simMs + 1_000).toISOString(), midday: false });
        await w.go(2_000, STEP);
        assert.equal((w.r.worker as any).syncMemory.stopLookups.size, 2, "both asked, whole");
        if (refuse) {
          w.sim.refuseStops = true;
          w.sim.refuseSellIf = () => true;
        }
        for (const s of ["AAA", "BBB"]) lose(w, s, kind, true);
        await settle();
        const t0 = w.sim.simMs;
        await w.go(25_000, STEP);
        if (late !== "never") assert.ok(h.ended.length >= 2, "they did answer, late");
        const p = [...(w.r.worker.trail as any).byEntry.values()].length;
        return JSON.stringify({
          sold: w.sim.sellLog,
          stops: w.sim.stopLog.map((x) => [x.symbol, x.qty, x.stopPrice, x.at]),
          alerts: w.alerts(),
          p,
          rows: w.events.filter((e) => e.at >= t0 && /^(stop_raise|fresh_stop|unprotected|bare|liquidation_result|sale_blocked|cleanup_skipped)/.test(e.event)).map((e) => [e.event, e.at, e.data.status ?? null]),
          over: w.sim.oversellAttempts,
        });
      };
      const never = await run("never");
      for (const late of ["open", "replaced", "filled", "rejected", "null", "error"]) assert.equal(await run(late), never, `${kind} ${refuse} ${late}`);
    }
    await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(unhandled, []);
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }
});

test("a loss its copy shows, or told: nothing is asked of Alpaca by id, whatever it would answer (an error, no such order, the truth), shown to a tracked entry and to one not tracked", async () => {
  for (const tracked of [true, false]) for (const told of [true, false]) for (const how of ["error", "null", "real"] as const) {
    let w = await hidden(1, true);
    if (!tracked) (w.r.worker as any).stop();
    const asked: string[] = [];
    const real = w.sim.getOrderById.bind(w.sim);
    (w.sim as any).getOrderById = async (id: string) => {
      asked.push(id);
      if (how === "error" || !tracked) throw new Error("timeout (test)");
      return how === "null" ? null : real(id);
    };
    if (!tracked) w = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 1_000).toISOString(), midday: false });
    else (w.r.worker.trail as any).askStops = () => undefined; // (the asks of healthy stops are not a sale's)
    if (!told) await w.setLive(false);
    const n = asked.length;
    lose(w, "AAA", "part filled", told);
    await settle();
    await w.go(14_000, STEP);
    assert.equal(asked.length, n, `${tracked} ${told} ${how}`);
    assert.deepEqual(w.sim.stopLog.map((x) => [x.qty, x.stopPrice]), [[7, 99.98]], `${tracked} ${told} ${how}`);
  }
});

test("an answer on the way that itself shows a loss (the replaced stop had sold part), the next lookup not answered, or not telling: judged in that same try, no wait and no repeat", async () => {
  for (const next of ["error", "cannot tell"] as const) {
    const u = await hidden(1, true);
    (u.r.worker as any).stop();
    const s = stopOf(u, "AAA");
    (u.sim as any).positionsMap.set("AAA", { qty: 7, avg: 100 });
    (u.sim as any).cash += 299;
    const asked: Array<[string, number]> = [];
    (u.sim as any).getOrderById = async (id: string) => {
      asked.push([id, u.sim.simMs]);
      if (id === s.id) return { ...structuredClone(s), status: "replaced", replacedBy: "00000000-0000-0000-0000-00000000abcd", filledQty: 3 };
      if (next === "error") throw new Error("timeout (test)");
      return { ...structuredClone(s), id, status: "replaced", replacedBy: null, filledQty: 3 };
    };
    const w = await trailRig({ store: u.store, sim: u.sim, start: new Date(u.sim.simMs + 1_000).toISOString(), midday: false });
    await w.go(3_000, STEP);
    // (The entry's own rule then: its stop has sold part, so nothing is bare, and nothing is done.)
    assert.deepEqual([asked.length, w.rows("cleanup_skipped").length, w.rows("stop_unanswered_wait").length], [2, 1, 0], next);
  }
});

// ------------------------------------------------ what must not change ------------------------------------------------
test("a copy that shows the take-profit whole, nothing told: no limit; an answer after 8 s is used and nothing is cancelled or sold", async () => {
  const u = await hidden(1, true);
  (u.r.worker as any).stop();
  hangLookups(u.sim, 8_000, { late: async (id) => structuredClone(stopById(u, id)) });
  const w = await trailRig({ store: u.store, sim: u.sim, start: new Date(u.sim.simMs + 1_000).toISOString(), midday: false });
  assert.equal((w.r.worker as any).syncMemory.stopLookups.size, 1);
  await w.go(6_500, STEP);
  assert.equal((w.r.worker as any).syncMemory.stopLookups.size, 1, "still waiting for its answer");
  await w.go(30_000, STEP);
  assert.deepEqual([acted(w, "AAA"), w.sim.oversellAttempts], [null, 0]);
  assert.ok(w.rows("stop_raise_checked").some((r) => r.status === "held"));
  assert.equal((w.r.worker.trail as any).byEntry.size, 1, "tracked from the answer");
});
test("a whole copy's hanging lookup is left alone by the syncs that go on meanwhile: one request in 25 s", async () => {
  const u = await hidden(1, true);
  (u.r.worker as any).stop();
  const h = hangLookups(u.sim, 30_750);
  const w = await trailRig({ store: u.store, sim: u.sim, start: new Date(u.sim.simMs + 1_000).toISOString(), midday: false });
  await w.go(25_000, STEP);
  assert.deepEqual([h.asked.length, acted(w, "AAA")], [1, null]);
});
test("the loss told in the moment the first lookup is answered: no second request of that try", async () => {
  const u = await hidden(1, true);
  const entry = buy(u, "AAA").clientOrderId;
  const first = u.sim.replaceLog[0]!.id;
  (u.r.worker as any).stop();
  const bare = (o: any) => {
    if (o?.clientOrderId === entry) for (const l of o.legs) if (l.status === "replaced") l.replacedBy = null;
    return o;
  };
  const list = u.sim.listOrdersPaged.bind(u.sim);
  (u.sim as any).listOrdersPaged = async (a: any, b: any, c: any) => {
    const r = await list(a, b, c);
    r.orders.forEach(bare);
    return r;
  };
  const find = u.sim.findOrderByClientId.bind(u.sim);
  (u.sim as any).findOrderByClientId = async (x: string) => bare(await find(x));
  const real = u.sim.getOrderById.bind(u.sim);
  let v: TrailRig | null = null;
  const asked: string[] = [];
  let free: () => void = () => undefined;
  // (Answered and told in one moment, the answer first.)
  (u.sim as any).getOrderById = (id: string) => {
    asked.push(id);
    if (asked.length > 1) return new Promise(() => undefined);
    const x = real(id);
    return new Promise((yes) => (free = () => void x.then((y) => (yes(y), (v!.r.worker as any).syncMemory.stopLookups.get(entry)()))));
  };
  v = await trailRig({ store: u.store, sim: u.sim, start: new Date(u.sim.simMs + 1_000).toISOString(), midday: false });
  assert.deepEqual(asked, [first]);
  const loop = (v.r.worker as any).loop;
  loop.wake = () => undefined; // (the look that follows is not this test's)
  free();
  await settle();
  assert.deepEqual(asked, [first]);
  assert.equal((v.r.worker as any).syncMemory.stopLookups.size, 0);
});
test("trailing off: no lookup by id, for losses shown and told", async () => {
  const w = await hidden(3, false);
  let limits = 0;
  const m = (w.r.worker as any).syncMemory.stopLookups;
  m.set = (...a: any[]) => (limits++, Map.prototype.set.apply(m, a as any));
  const h = hangLookups(w.sim, 30_750);
  lose(w, "AAA", "part filled", true);
  await w.setLive(false);
  lose(w, "BBB", "both exits gone", false);
  end(w, stopOf(w, "CCC")); // its stop alone: the take-profit stays whole
  await w.go(30_000, STEP);
  assert.ok(acted(w, "AAA") !== null && acted(w, "BBB") !== null && acted(w, "CCC") !== null);
  assert.deepEqual([limits, h.asked.length], [0, 0]);
});

// ------------------------------------------------ what the abandoned lookups cost ------------------------------------------------
test("every sell and stop refused, lookups hanging: no lookup of a sale, as many tries as with trailing off, the budgeted minute the same", async () => {
  for (const n of [1, 6, 12]) {
    const run = async (on: boolean) => {
      const w = await hidden(n, on);
      await w.setLive(false);
      const h = hangLookups(w.sim, 31_500);
      w.sim.refuseStops = true;
      w.sim.refuseSellIf = () => true;
      for (const s of NAMES.slice(0, n)) lose(w, s, "both exits gone", false);
      const t0 = w.sim.simMs;
      w.r.worker.budget.takeMinute();
      let after = 0;
      for (let k = 0; k < 10; k++) {
        await w.go(30_000, STEP);
        after += w.r.worker.budget.takeMinute().sentAfterEnd;
      }
      const sale = h.asked.filter((x) => x.tag !== "raise" && x.at >= t0);
      const per = (ts: number[], ms: number) => Math.max(0, ...ts.map((t) => ts.filter((x) => x >= t && x < t + ms).length));
      const all = w.sim.bucketTimes.filter((t) => t >= t0);
      const left = w.events.filter((e) => e.at >= t0 && e.event === "stop_raise_checked" && e.data.cut).length;
      const tries = w.events.filter((e) => e.at >= t0 && e.event === "missing_exit_sale_checks").length;
      return { sale: sale.length, left, most: h.mostInAir, lookupMinute: per(h.attempts.filter((t) => t >= t0), 60_000), allMinute: per(all, 60_000), tries, after, peak: w.r.worker.budget.peak.minute, low: Math.floor(w.sim.lowestTokens), r429: w.sim.rejected429, over: w.sim.oversellAttempts };
    };
    const on = await run(true);
    const off = await run(false);
    console.log(`COST8 ${n} positions, 5 minutes: on ${JSON.stringify(on)} off ${JSON.stringify(off)}`);
    assert.equal(on.over, 0);
    assert.deepEqual([on.sale, on.left, on.after], [0, 0, 0]);
    assert.deepEqual([on.tries, on.peak], [off.tries, off.peak]);
    assert.ok(on.r429 <= off.r429 + 4, `${on.r429} against ${off.r429}`); // (the healthy stops' own asks of before the loss share Alpaca's 200 a minute)
  }
});

// TRAIL_WIDE=1: all 110 outages (about a minute); else 18 of them.
const WIDE = process.env.TRAIL_WIDE === "1";
test("healthy brackets in outages of 10 to 300 s, lookups failing, empty or hanging (10 s, 30.75 s, for good), updates up and down, 1, 6 and 12 positions, tracked or just restarted: 0 cancelled, replaced or sold", async () => {
  let rows = 0;
  let replaced = 0;
  for (const n of [1, 6, 12]) for (const secs of n === 6 ? (WIDE ? [10, 15, 30, 60, 120, 300] : [30, 120]) : [60]) for (const how of WIDE ? (["error", "null", 10_000, 30_750, Infinity] as const) : (["error", 10_000, Infinity] as const)) for (const live of WIDE ? [true, false] : [false]) for (const again of n === 6 && secs !== 60 ? [false] : [false, true]) {
    let w = await hidden(n, true);
    if (again) (w.r.worker as any).stop();
    const until = w.sim.simMs + secs * 1_000;
    if (typeof how === "number") hangLookups(w.sim, how, { when: () => w.sim.simMs < until });
    else {
      const real = w.sim.getOrderById.bind(w.sim);
      (w.sim as any).getOrderById = async (x: string) => {
        if (w.sim.simMs >= until) return real(x);
        if (how === "error") throw new Error("timeout (test)");
        return null;
      };
    }
    if (again) w = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 1_000).toISOString(), midday: false });
    if (!live) await w.setLive(false);
    await w.go(secs * 1_000 + 40_000, 1_000);
    rows++;
    replaced += w.sim.sellLog.length + w.sim.stopLog.length + w.sim.pairLog.length;
    assert.deepEqual([w.sim.sellLog, w.sim.stopLog, w.sim.pairLog, w.sim.positionsCount()], [[], [], [], n], `${n} ${secs} ${how} ${live} ${again}`);
    for (const s of NAMES.slice(0, n)) assert.equal(stopOf(w, s).status, "held");
  }
  console.log(`HEALTHY8 ${rows} outages, ${replaced} replaced`);
});

// ------------------------------------------------ the one-at-a-time sale queue (case 13, ended by (c)) ------------------------------------------------
// X (raised, hidden, lookups hanging) lost together with positions that need no lookup (never raised): X keeps its place, every position as with trailing off.
test("X's lookup hanging, 1, 3, 5 and 8 others that need no lookup lost with it, at the same moment or 0.1 to 0.9 s after: X and the others as with trailing off (the figures)", async () => {
  for (const restart of [false, true]) for (const live of [false, true]) for (const kind of ["part filled", "both exits gone"] as const) for (const others of WIDE ? [1, 3, 5, 8] : [1, 5]) for (const after of live ? (WIDE ? [0, 100, 500, 900] : [0, 500]) : [0]) {
    const run = async (on: boolean) => {
      const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
      overlapPauses(sim);
      let w = await trailRig({ sim, midday: false, trail: on });
      const OTHERS = NAMES.slice(1, others + 1);
      for (const s of [NAMES[0]!, ...OTHERS]) await w.hold(s, 10, 100);
      await w.go(11_000, 1_000);
      w.sim.hideSuccessors = true;
      await w.prints("AAA", 101);
      await w.go(36_000, 1_000);
      if (restart) (w.r.worker as any).stop();
      const h = hangLookups(w.sim, 30_750);
      if (restart) w = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 1_000).toISOString(), midday: false, trail: on });
      roomAlways(w);
      await w.go(10_000 - (w.sim.simMs % 10_000), STEP);
      if (!live) await w.setLive(false);
      await w.go(5_300, STEP);
      const t0 = w.sim.simMs;
      lose(w, "AAA", kind, live);
      if (after > 0) await w.go(after, STEP);
      for (const s of OTHERS) lose(w, s, "both exits gone", live);
      await settle();
      const all = ["AAA", ...OTHERS];
      for (let i = 0; i < 60 && all.some((s) => acted(w, s) === null); i++) await w.go(1_000, STEP);
      assert.equal(w.sim.oversellAttempts, 0);
      void h;
      return all.map((s) => (acted(w, s) ?? Infinity) - t0);
    };
    const on = await run(true);
    const off = await run(false);
    TABLE.push(`mixed ${restart ? "restart " : ""}${live ? "told" : "shown"} | ${kind} | ${others} others ${after} ms after | X on ${on[0]} off ${off[0]} | later ${on[0]! - off[0]!}`);
    // (Restarted and shown: X's own whole copy's lookup was still under way when the list showed the loss; it is left, and X looked at again after the same
    // look has begun the others' sales: X stands behind them, 2.0 s each, counted from the same sync. Told: X first, as with trailing off.)
    const left = restart && !live;
    if (left) assert.ok(on[0]! - on[1]! <= others * 2_000 + 600, `X: ${on}`);
    else for (let i = 0; i <= others; i++) assert.ok(on[i]! <= off[i]! + STEP, `${i}: ${on} against ${off}`);
  }
});

test("the table (round 9, choice (c))", () => {
  for (const x of TABLE) console.log(`TABLE8 ${x}`);
});
