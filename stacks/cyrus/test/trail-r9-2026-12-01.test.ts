// The trailing stop, round 9, step 1 (Michael's answer 2 of 2026-12-01, about 2:25 PM CT: "a loss told by a live update after a restart is acted on even
// when the list hides it and lookups go unanswered"): an entry not tracked since a restart, its raised stop hidden by the list, its stop's end told live.
// Allowance: one step of these tests' clock (no lookup is made once the loss is told: Michael's choice (c)).
import { test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { trailRig, type TrailRig } from "./trail-rig.ts";
import { D, settle } from "./rig.ts";
import { hangLookups } from "./hang.ts";
import { trailStateKey } from "../src/trail.ts";
import { STORED_INFO_EVENTS } from "../src/run-log.ts";

const test = (name: string, fn: () => void | Promise<void>): void => void nodeTest(name, { timeout: 300_000 }, fn);
const STEP = 100;
const buy = (w: TrailRig, sym: string) => w.sim.orders.find((o) => o.symbol === sym && o.side === "buy")!;
const working = (w: TrailRig, sym: string) => buy(w, sym).legs.find((l) => l.type === "stop" && l.status !== "replaced")!;
const acted = (w: TrailRig, sym: string) => [...w.sim.sellLog, ...w.sim.stopLog, ...w.sim.pairLog].find((x) => x.symbol === sym)?.at ?? null;
const told = (w: TrailRig, l: any, event = "canceled", change: Record<string, unknown> = {}) =>
  w.r.orderUpdate({ event, order: { ...structuredClone(l), ...change }, positionQty: null, atMs: w.sim.simMs, price: null, fillQty: null } as any);
async function end(w: TrailRig, l: any, event = "canceled") {
  l.status = event;
  l.canceledAt = l.updatedAt = new Date(w.sim.simMs).toISOString();
  await told(w, l, event);
}
const outage = (w: TrailRig, how: "error" | "null" | number) => {
  if (typeof how === "number") return void hangLookups(w.sim, how);
  (w.sim as any).getOrderById = async () => {
    if (how === "error") throw new Error("timeout (test)");
    return null;
  };
};
// AAA and BBB raised (with trailing on; `raises` times), hidden; then the worker restarts in an outage.
async function restarted(o: { on?: boolean; how?: "error" | "null" | number; raises?: number; before?: (u: TrailRig) => Promise<void>; pair?: boolean } = {}) {
  const on = o.on !== false;
  const u = await trailRig({ midday: false, trail: on, ...(o.pair ? { pair: true } : {}) });
  for (const s of ["AAA", "BBB"]) await u.hold(s, 10, 100);
  await u.go(11_000, 1_000);
  u.sim.hideSuccessors = true;
  for (let k = 0; k < (o.raises ?? 1); k++) {
    for (const s of ["AAA", "BBB"]) {
      await u.prints(s, 101 + 2 * k);
      await u.go(6_000, 500);
    }
    await u.go(26_000, 500);
  }
  await u.go(10_000 - (u.sim.simMs % 10_000), STEP);
  (u.r.worker as any).stop();
  if (o.before) await o.before(u);
  outage(u, o.how ?? "error");
  const w = await trailRig({ store: u.store, sim: u.sim, start: new Date(u.sim.simMs + 5_000).toISOString(), midday: false, trail: on });
  await w.go(10_000 - (w.sim.simMs % 10_000), STEP);
  return w;
}
const TABLE: string[] = [];

for (const [how, event] of [["error", "canceled"], ["null", "canceled"], [10_000, "canceled"], [30_750, "canceled"], [Infinity, "canceled"], ["error", "expired"]] as const) {
  test(`its stop alone ${event}, told, lookups ${typeof how === "number" ? `hanging ${how / 1_000} s` : how}: protected at the raised price, no later than with trailing off; the other kept`, async () => {
    for (const moment of process.env.TRAIL_WIDE === "1" ? [1_000, 12_300, 24_700, 38_200] : [1_000, 24_700]) {
      const run = async (on: boolean) => {
        const w = await restarted({ on, how });
        await w.go(moment, STEP);
        if (on) assert.equal((w.r.worker.trail as any).byEntry.size, 0, "not tracked");
        const t0 = w.sim.simMs;
        await end(w, working(w, "AAA"), event);
        await w.go(20_000, STEP);
        assert.equal(acted(w, "BBB"), null, "the other kept");
        assert.equal(w.sim.oversellAttempts, 0);
        if (on) {
          assert.deepEqual(w.sim.stopLog.map((x) => [x.symbol, x.qty, x.stopPrice]), [["AAA", 10, 99.98]]);
          assert.equal(w.rows("hidden_stop_ended").length, 1);
        } else assert.equal(w.rows("hidden_stop_ended").length, 0);
        return (acted(w, "AAA") ?? Infinity) - t0;
      };
      const on = await run(true);
      const off = await run(false);
      TABLE.push(`${how} ${event} ${moment}: on ${on} off ${off}`);
      assert.ok(on <= off + STEP, `${moment}: ${on} against ${off}`);
    }
  });
}
test("exit pairs on: it gets its pair at the raised stop; and a wait for an answer that had begun ends", async () => {
  const w = await restarted({ pair: true });
  await w.go(12_000, STEP);
  assert.ok(w.rows("stop_unanswered_wait").length >= 1);
  await end(w, working(w, "AAA"));
  await w.go(15_000, STEP);
  assert.deepEqual(w.sim.pairLog.map((x) => [x.symbol, x.stopPrice]), [["AAA", 99.98]]);
  assert.ok(w.rows("stop_unanswered_wait_ended").some((r) => r.symbol === "AAA" && r.how === "a live update told that its stop was cancelled"));
});
test("raised twice: the end told of the stop a raise replaced, or of the first one, is not a telling; the stored one's is, at its price", async () => {
  for (const k of [0, 1]) for (const bare of [true, false]) {
    const w = await restarted({ raises: 2 });
    const old = (w.sim as any).replacedOrders.filter((o: any) => o.symbol === "AAA");
    assert.equal(old.length, 2);
    await told(w, old[k], "canceled", bare ? { status: "canceled", replacedBy: null } : {}); // (bare: as if the report said no more than its id)
    await w.go(15_000, STEP);
    assert.deepEqual([w.rows("hidden_stop_ended").length, (w.r.worker as any).syncMemory.liveLossTold.size, acted(w, "AAA")], [0, 0, null], `${k} ${bare}`);
  }
  const w = await restarted({ raises: 2 });
  await end(w, working(w, "AAA"));
  await w.go(15_000, STEP);
  assert.deepEqual(w.sim.stopLog.map((x) => [x.symbol, x.stopPrice]), [["AAA", 101.96]]);
});
test("the stored state not read yet: known by the copy's own word of its successor (or the report's of what it replaced), at the copy's price; nothing else is", async () => {
  for (const by of ["copy", "report", "neither"] as const) {
    const w = await restarted({
      before: async (u) => {
        const get = u.store.getControl.bind(u.store);
        (u.store as any).getControl = (k: string) => (k === trailStateKey(D) ? new Promise(() => undefined) : get(k));
        if (by === "copy") return;
        const bare = (o: any) => {
          for (const l of o?.legs ?? []) if (l.status === "replaced") l.replacedBy = null;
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
      },
    });
    await w.go(1_000, STEP);
    const leg: any = working(w, "AAA");
    leg.status = "canceled";
    await told(w, leg, "canceled", by === "report" ? {} : { replaces: null });
    await w.go(15_000, STEP);
    assert.deepEqual([by, w.sim.stopLog.map((x) => x.stopPrice)], [by, by === "neither" ? [] : [99]]);
  }
});
test("told while the stored state is not read (a stop raised twice, so the copy cannot name it): acted on once the state is read, at its price", async () => {
  let free: () => void = () => undefined;
  const w = await restarted({
    raises: 2,
    before: async (u) => {
      const bare = (o: any) => {
        for (const l of o?.legs ?? []) if (l.status === "replaced") l.replacedBy = null;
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
      const get = u.store.getControl.bind(u.store);
      const gate = new Promise<void>((r) => (free = r));
      (u.store as any).getControl = async (k: string) => (k === trailStateKey(D) ? (await gate, get(k)) : get(k));
    },
  });
  working(w, "AAA").status = "canceled";
  await told(w, working(w, "AAA"), "canceled", { replaces: null });
  await w.go(12_000, STEP);
  assert.deepEqual([w.rows("hidden_stop_ended").length, acted(w, "AAA")], [0, null]);
  free();
  await settle();
  assert.equal(w.rows("hidden_stop_ended").length, 1);
  await w.go(12_000, STEP);
  assert.deepEqual(w.sim.stopLog.map((x) => [x.symbol, x.stopPrice]), [["AAA", 101.96]]);
  assert.equal((w.r.worker.trail as any).toldLater.length, 0);
});
test("a raise in flight at the restart: its old stop told replaced, it is in force (one row, its price stored), and its end is acted on; its old stop's end alone is not, unless the raise is then rejected; never known, nothing", async () => {
  const pending = async () => {
    const w = await restarted();
    const t: any = w.r.worker.trail;
    const id = buy(w, "AAA").clientOrderId;
    const s = t.saved.get(id);
    const now = w.sim.simMs;
    s.pending = { oldId: s.stopId, newId: "00000000-0000-0000-0000-00000000aaaa", clientId: "cyrus-t-x", oldStop: 99.98, newStop: 100.97, plan: { newStop: 100.97, price: 102, latest: 102, ageMs: 1, olderAgeMs: 1, gainPct: 2, stepUsd: 0.25 }, askedAtMs: now, sentAtMs: now };
    const old = { ...structuredClone(working(w, "AAA")) };
    return { w, t, id, s, old, nu: { ...old, id: "00000000-0000-0000-0000-00000000aaaa", replaces: old.id, stopPrice: 100.97 } };
  };
  {
    const { w, s, old, nu } = await pending();
    await told(w, structuredClone(working(w, "BBB")), "replaced", { status: "replaced", replacedBy: "00000000-0000-0000-0000-00000000cccc" });
    assert.ok(s.pending, "another stop's: nothing");
    await told(w, old, "replaced", { status: "replaced", replacedBy: nu.id });
    assert.deepEqual([s.stop, s.stopId, s.pending, s.inForce], [100.97, nu.id, undefined, 2]);
    assert.deepEqual(w.rows("stop_raise").filter((r) => r.afterRestart).map((r) => [r.outcome, r.settledBy, r.newStop]), [["in force", "live update", 100.97]]);
    assert.equal(w.rows("hidden_stop_ended").length, 0, "nothing told yet");
    Object.assign(working(w, "AAA"), { status: "canceled" });
    await told(w, nu, "canceled", { status: "canceled" });
    await told(w, nu, "canceled", { status: "canceled" });
    assert.equal(w.rows("hidden_stop_ended").length, 1, "told once");
    await w.go(15_000, STEP);
    assert.deepEqual([w.sim.stopLog.map((x) => x.stopPrice), acted(w, "BBB")], [[100.97], null]);
  }
  // Group 1, round 9, B1 (b): the end of the raise's NEW stop (by its id, or one that says it replaced the old one; canceled or expired) proves the raise
  // took effect: in force, and its end is acted on at once, at its price (never dropped when the raise would have timed out at 60 s).
  for (const [label, event, change] of [["its new id, canceled", "canceled", {}], ["its new id, expired", "expired", {}], ["an unknown id that replaces the old one, canceled", "canceled", { id: "00000000-0000-0000-0000-00000000dddd" }]] as const) {
    const { w, t, s, old, nu } = await pending();
    Object.assign(working(w, "AAA"), { status: event });
    await told(w, { ...nu, ...change }, event, { status: event });
    const id = (change as any).id ?? nu.id;
    assert.deepEqual([s.stop, s.stopId, s.pending, s.inForce], [100.97, id, undefined, 2], label);
    assert.deepEqual(w.rows("stop_raise").filter((r) => r.afterRestart).map((r) => [r.outcome, r.settledBy, r.newStop]), [["in force", "live update", 100.97]], label);
    assert.equal(w.rows("hidden_stop_ended").length, 1, label);
    assert.equal(t.toldLater.length, 0, label);
    await w.go(15_000, STEP);
    assert.deepEqual([w.sim.stopLog.map((x) => x.stopPrice), acted(w, "BBB")], [[100.97], null], label);
    await told(w, old, "replaced", { status: "replaced", replacedBy: nu.id });
    assert.equal(w.rows("stop_raise").filter((r) => r.afterRestart).length, 1, `${label}: its old stop's word later adds no row`);
  }
  {
    // A rejected new stop is not that raise taking effect; nor is a FILLED old stop's end.
    const { w, s, nu } = await pending();
    await told(w, nu, "canceled", { status: "rejected" });
    assert.ok(s.pending === undefined && s.stop === 99.98, "rejected: the old one stays");
    assert.equal(w.rows("hidden_stop_ended").length, 0);
  }
  {
    const { w, s, old, nu } = await pending();
    await told(w, old, "canceled", { status: "canceled" });
    await w.go(12_000, STEP);
    assert.deepEqual([w.rows("hidden_stop_ended").length, acted(w, "AAA")], [0, null], "it may be the raise taking effect");
    Object.assign(working(w, "AAA"), { status: "canceled" });
    await told(w, nu, "rejected", { status: "rejected" });
    assert.deepEqual([s.stop, s.pending, w.rows("hidden_stop_ended").length], [99.98, undefined, 1], "rejected: the old one was in force, and has ended");
    await w.go(15_000, STEP);
    assert.deepEqual(w.sim.stopLog.map((x) => x.stopPrice), [99.98]);
  }
  {
    const { w, t, id, old, nu } = await pending();
    await told(w, old, "canceled", { status: "canceled" });
    assert.equal(t.toldLater.length, 1);
    const at = (w.r.worker as any).syncMemory.lastSeen.get(id);
    for (let k = 0; k < 8; k++) t.hiddenStopEnded(id, at, { ...nu, id: `00000000-0000-0000-0000-00000000b00${k}`, replaces: null, status: "canceled" }, "canceled");
    assert.equal(t.toldLater.length, 4, "at most 4 an entry");
    await w.go(80_000, 500);
    assert.deepEqual([w.rows("hidden_stop_ended").length, acted(w, "AAA"), t.toldLater.length], [0, null, 0], "never known: nothing");
    assert.deepEqual(w.rows("stop_raise").filter((r) => r.afterRestart).map((r) => r.outcome), ["not known"]);
    await told(w, old, "replaced", { status: "replaced", replacedBy: nu.id }); // (no raise of it is stored any more)
    assert.equal(w.rows("stop_raise").length >= 1, true);
  }
});
// Group 1, round 9, B2: a live `replaced` (or a rejection) of a stop leg BEFORE the stored state is read is kept (at most 200) and applied once it is;
// by its event name or by its status alone (each settles the raise).
test("a raise in flight at the restart, its old stop told replaced before the stored state is read: kept, and its fresh stop is at the raised price", async () => {
  const NU = "00000000-0000-0000-0000-00000000aaaa";
  for (const by of ["event and status", "status only, another event name", "event only", "after the read"] as const) {
    let free = by === "after the read";
    let id = "";
    let old: any = null;
    const w = await restarted({
      how: 30_750,
      before: async (u) => {
        const raw: any = u.store;
        const real = raw.getControl.bind(raw);
        const x = await real(trailStateKey(D));
        id = buy(u, "AAA").clientOrderId;
        const st = working(u, "AAA");
        x.entries[id].pending = { oldId: st.id, newId: NU, clientId: "cyrus-t-x", oldStop: 99.98, newStop: 100.97, plan: { newStop: 100.97, price: 102, latest: 102, ageMs: 1, olderAgeMs: 1, gainPct: 2, stepUsd: 0.25 }, askedAtMs: u.sim.simMs, sentAtMs: u.sim.simMs, remaining: 150 };
        await raw.setControl(trailStateKey(D), x);
        raw.getControl = async (k: string) => {
          if (k === trailStateKey(D) && !free) throw new Error("database (test)");
          return real(k);
        };
        // At Alpaca the raise takes effect (the list hides its successor).
        old = { ...structuredClone(st), status: "replaced", replacedBy: NU };
        Object.assign(st, { id: NU, replaces: old.id, stopPrice: 100.97 });
      },
    });
    const t: any = w.r.worker.trail;
    const ev = by === "status only, another event name" ? "new" : "replaced";
    const change = by === "event only" ? { status: "new" } : {};
    if (by !== "after the read") assert.equal(t.stateLoaded, false, by);
    await told(w, old, ev, change);
    if (by !== "after the read") {
      assert.equal(t.stateLater.length, 1, `${by}: kept`);
      for (let k = 0; k < 250; k++) await told(w, { ...old, id: `00000000-0000-0000-0000-0000000f${String(k).padStart(4, "0")}` }, "replaced", {});
      assert.equal(t.stateLater.length, 200, `${by}: at most 200 kept`);
    }
    await w.go(2_000, STEP);
    free = true;
    await w.go(75_000, 500);
    const s = t.saved.get(id);
    assert.deepEqual([t.stateLoaded, s?.stop, s?.stopId, s?.pending ?? null, t.stateLater.length], [true, 100.97, NU, null, 0], by);
    assert.deepEqual(w.rows("stop_raise").filter((r) => r.afterRestart).map((r) => [r.outcome, r.settledBy, r.newStop]), [["in force", "live update", 100.97]], by);
    const leg = working(w, "AAA");
    leg.status = "canceled";
    await told(w, leg, "canceled");
    await w.go(15_000, STEP);
    assert.deepEqual([by, w.sim.stopLog.map((x) => x.stopPrice)], [by, [100.97]]);
  }
});
test("a tracked entry (no restart): the stored copy's raise in flight is never settled by a live update (the trail's own raise settles it)", async () => {
  const w = await trailRig({ midday: false, trail: true });
  await w.hold("AAA", 10, 100);
  await w.go(11_000, 1_000);
  await w.prints("AAA", 101);
  await w.go(6_000, 500);
  await w.go(26_000, 500);
  const t: any = w.r.worker.trail;
  const id = buy(w, "AAA").clientOrderId;
  assert.ok(t.byEntry.has(id), "tracked");
  const s = t.saved.get(id);
  assert.ok(s, "its stored copy");
  const NU = "00000000-0000-0000-0000-00000000abab";
  const old = structuredClone(working(w, "AAA"));
  s.pending = { oldId: old.id, newId: NU, clientId: "cyrus-t-x", oldStop: old.stopPrice, newStop: 100.5, plan: { newStop: 100.5, price: 102, latest: 102, ageMs: 1, olderAgeMs: 1, gainPct: 2, stepUsd: 0.25 }, askedAtMs: w.sim.simMs, sentAtMs: w.sim.simMs };
  const before = [s.stop, s.stopId, s.inForce];
  await told(w, old, "replaced", { status: "replaced", replacedBy: NU });
  await told(w, { ...old, id: NU, replaces: old.id }, "canceled", { status: "canceled" });
  assert.deepEqual([s.stop, s.stopId, s.inForce, w.rows("stop_raise").filter((r) => r.afterRestart).length], [...before, 0]);
});
test("told before the copy caught up (the list shows the stop before the last raise): judged again with each newer copy, acted on then; a closed entry's reports are dropped", async () => {
  const w = await restarted({ raises: 2, before: async (u) => void (await u.store.setControl(trailStateKey(D), { entries: {} })) });
  const t: any = w.r.worker.trail;
  const id = buy(w, "AAA").clientOrderId;
  const copy = (w.r.worker as any).syncMemory.lastSeen.get(id);
  const now = copy.legs.find((l: any) => l.type === "stop");
  const first = (w.sim as any).replacedOrders.find((o: any) => o.symbol === "AAA" && o.id !== now.id);
  (w.r.worker as any).syncMemory.lastSeen.set(id, { ...copy, legs: copy.legs.map((l: any) => (l === now ? structuredClone(first) : l)) }); // the copy of before the last raise
  await end(w, working(w, "AAA"));
  assert.deepEqual([w.rows("hidden_stop_ended").length, t.toldLater.length], [0, 1]);
  await w.go(12_000, STEP);
  assert.deepEqual([w.rows("hidden_stop_ended").length, t.toldLater.length, acted(w, "AAA") !== null, acted(w, "BBB")], [1, 0, true, null]);
  t.toldLater.push({ entryId: "gone", x: working(w, "BBB"), event: "canceled" });
  await w.go(12_000, STEP);
  assert.equal(t.toldLater.length, 0);
});
test("a second report of the same leg adds nothing; the wait's row and its alert end once, in plain words", async () => {
  const w = await restarted();
  await w.go(320_000, 1_000);
  assert.equal(w.alerts().filter((t) => /AAA: Alpaca's lookups do not tell|for AAA/.test(t)).length, 1, "alerted at 5 minutes");
  const leg = working(w, "AAA");
  await end(w, leg);
  await told(w, leg);
  await w.go(15_000, STEP);
  await told(w, leg);
  await w.go(15_000, STEP);
  assert.equal(w.rows("hidden_stop_ended").length, 1);
  assert.deepEqual(w.rows("stop_unanswered_wait_ended").filter((r) => r.symbol === "AAA").map((r) => [r.how, r.alerted]), [["a live update told that its stop was cancelled", true]]);
  assert.equal(w.alerts().filter((t) => /^AAA: I no longer wait .*Alpaca reported that its stop was cancelled, and I handle that/.test(t)).length, 1);
  assert.deepEqual(w.sim.stopLog.map((x) => [x.symbol, x.stopPrice]), [["AAA", 99.98]]);
});
test("a stop leg that FILLED is not a telling of a loss, nor one the stack's own sale cancelled", async () => {
  const w = await restarted();
  const leg: any = working(w, "AAA");
  Object.assign(leg, { status: "filled", filledQty: 10, filledAvgPrice: 99.9 });
  (w.sim as any).positionsMap.delete("AAA");
  (w.sim as any).cash += 999;
  await told(w, leg, "fill");
  await w.go(12_000, STEP);
  assert.equal(w.rows("hidden_stop_ended").length, 0);
  // A whole-account sale (as `flatten` sends it): every stop is cancelled by the stack, and told.
  const v = await restarted();
  let ends = 0;
  const was = v.sim.onOrderEvent!;
  v.sim.onOrderEvent = (e, o, at) => (o.type === "stop" && e === "canceled" ? ends++ : 0, was(e, o, at));
  const sale = (v.r.worker as any).liquidator.flatten({ reason: "flatten (test)", tradeDate: D });
  await v.go(30_000, STEP);
  await sale;
  assert.ok(ends >= 2, "their ends were told");
  assert.equal(v.sim.positionsCount(), 0);
  assert.equal(v.rows("hidden_stop_ended").length, 0);
  assert.equal(v.sim.oversellAttempts, 0);
});
test("healthy untracked brackets in an outage, live updates up: none cancelled, replaced or sold in 5 minutes", async () => {
  for (const how of ["error", 30_750] as const) {
    const w = await restarted({ how });
    await w.go(300_000, 1_000);
    assert.deepEqual([w.sim.sellLog, w.sim.stopLog, w.sim.pairLog, w.rows("hidden_stop_ended").length, w.sim.positionsCount()], [[], [], [], 0, 2]);
  }
});

// ------------------------------------------------ what it must never do ------------------------------------------------
test("never: the stop the copy shows, another entry's, a take-profit's, a rejected one, one that was replaced, other events, with a raise in flight at the restart, a tracked entry, trailing never on that day", async () => {
  const w = await restarted();
  const t: any = w.r.worker.trail;
  const id = buy(w, "AAA").clientOrderId;
  const copy = (w.r.worker as any).syncMemory.lastSeen.get(id);
  const leg = { ...structuredClone(working(w, "AAA")), status: "canceled" };
  const ask = (x: Record<string, unknown> = {}, event = "canceled", c: any = copy, e = id) => t.hiddenStopEnded(e, c, { ...leg, ...x }, event);
  assert.equal(ask(), true);
  assert.equal(ask({}, "expired"), true);
  for (const e of ["rejected", "replaced", "fill", "partial_fill", "new", "pending_cancel", "held", "done_for_day"]) assert.equal(ask({}, e), false, e);
  assert.equal(ask({ status: "replaced" }), false);
  assert.equal(ask({ status: "rejected" }), false, "rejected, under another event's name");
  assert.equal(ask({ status: "rejected" }, "expired"), false);
  assert.equal(ask({ replacedBy: "x" }), false);
  assert.equal(ask({ symbol: "BBB" }), false);
  assert.equal(ask({ side: "buy" }), false);
  assert.equal(ask({ type: "limit", stopPrice: null }), false);
  assert.equal(ask({ id: "another" }), false);
  t.toldLater.length = 0;
  assert.equal(ask({ id: copy.legs.find((l: any) => l.type === "stop").id }), false, "the one the copy shows");
  assert.equal(t.toldLater.length, 0, "nor kept for later");
  assert.equal(ask({ id: working(w, "BBB").id }), false);
  assert.equal(ask({}, "canceled", copy, buy(w, "BBB").clientOrderId), false, "another entry's stop");
  const hid = copy.legs.find((l: any) => l.type === "stop");
  const shown = { ...copy, legs: copy.legs.map((l: any) => (l === hid ? { ...l, id: leg.id, replacedBy: "next" } : l)) };
  assert.equal(ask({}, "canceled", shown), false, "the stored one, shown replaced");
  assert.equal(ask({ id: "next", replaces: null }, "canceled", shown), true, "... and the one that replaced it (its own state was never written)");
  assert.equal(ask({ id: "other", replaces: leg.id }, "canceled", shown), true);
  assert.equal(ask({ id: "other", replaces: null }, "canceled", shown), false);
  assert.equal(ask({}, "canceled", { ...copy, legs: copy.legs.map((l: any) => (l.type === "stop" ? { ...l, status: "held" } : l)) }), false, "the copy shows its stop open");
  assert.equal(ask({}, "canceled", { ...copy, legs: copy.legs.filter((l: any) => l.type !== "stop") }), false);
  assert.equal(ask({}, "canceled", { ...copy, legs: [...copy.legs, { ...leg, status: "held" }] }), false, "the copy shows that one");
  const s = t.saved.get(id);
  s.pending = { oldId: s.stopId, newId: null };
  assert.equal(ask(), false, "a raise in flight at the restart");
  delete s.pending;
  assert.equal(ask(), true);
  // The state of another day says nothing: the copy's own word then.
  t.stateDay = "2026-10-30";
  assert.equal(ask(), true);
  assert.equal(ask({ id: "another", replaces: null }), false);
  assert.equal(ask({ id: "another", replaces: hid.id }), true);
  t.stateDay = D;
  assert.equal(ask({ id: "another", replaces: hid.id }), false, "stored: that one only");
  t.stateLoaded = false;
  assert.equal(ask({ id: "another", replaces: hid.id }), true);
  t.stateLoaded = true;
  t.byEntry.set(id, {});
  assert.equal(ask(), false, "tracked");
  t.byEntry.delete(id);
  const day = t.d.day;
  t.d.day = () => ({ ...day(), phases: {} });
  assert.equal(ask(), false, "never on that day");
  t.d.day = () => null;
  assert.equal(ask(), false);
  t.d.day = day;
});
test("never from the stack's own: a close-out, a whole-account sale, its own running action; but told while its own action still waits for its stop's lookup", async () => {
  const run = async (how: "closeout" | "flatten" | "own" | "lookup") => {
    const w = await restarted();
    const k: any = w.r.worker;
    const id = buy(w, "AAA").clientOrderId;
    if (how === "closeout") k.closingOut = true;
    if (how === "flatten") k.liquidator.runningOthers = 1;
    if (how === "own" || how === "lookup") k.loop.running.add(id);
    if (how === "lookup") k.syncMemory.stopLookups.set(id, () => undefined);
    await told(w, working(w, "AAA"), "canceled", { status: "canceled" });
    return k.syncMemory.liveLossTold.has(id);
  };
  assert.deepEqual([await run("closeout"), await run("flatten"), await run("own"), await run("lookup")], [false, false, false, true]);
});
test("a live report of the raise taking effect after the restart (the old stop replaced, its new one new): nothing", async () => {
  const w = await restarted();
  const l = working(w, "AAA");
  await told(w, l, "replaced", { status: "replaced", replacedBy: "00000000-0000-0000-0000-00000000aaaa" });
  await told(w, l, "new", { id: "00000000-0000-0000-0000-00000000aaaa", replaces: l.id });
  await told(w, l, "rejected", { id: "00000000-0000-0000-0000-00000000aaaa", replaces: l.id, status: "rejected" });
  await w.go(20_000, STEP);
  assert.deepEqual([w.rows("hidden_stop_ended").length, acted(w, "AAA"), acted(w, "BBB")], [0, null, null]);
});
test("trailing off: the same reports tell nothing new (one request more or fewer would show in the off comparison)", async () => {
  const w = await restarted({ on: false });
  await end(w, working(w, "AAA"));
  assert.equal((w.r.worker as any).syncMemory.liveLossTold.size, 0);
});

// ------------------------------------------------ step 2: the records after a restart (logging only) ------------------------------------------------
test("fresh_stop_price: the price, what the copy said, what was stored, whether the stored state was read and a write is under way; stored; nothing with trailing never on", async () => {
  for (const e of ["fresh_stop_price", "trail_state_read", "trail_state_failed", "hidden_stop_ended"]) assert.ok(STORED_INFO_EVENTS.has(e), e);
  const w = await restarted();
  assert.deepEqual(w.rows("trail_state_read").at(-1), { entries: 2, withStop: 2, withPending: 0 });
  await end(w, working(w, "AAA"));
  await w.go(15_000, STEP);
  const { stateReadAt, ...row } = w.rows("fresh_stop_price").at(-1);
  assert.ok(typeof stateReadAt === "string" && w.rows("fresh_stop_price").length === 1);
  assert.deepEqual(row, { symbol: "AAA", clientOrderId: buy(w, "AAA").clientOrderId, price: 99.98, copyPrice: 99, tracked: false, storedPrice: 99.98, storedId: working(w, "AAA").id, storedPending: null, unseen: null, stateRead: true, writePending: false, stateFailures: 0 });
  assert.equal(w.rows("fresh_stop")[0].stopPrice, 99.98);
  const off = await restarted({ on: false });
  await end(off, working(off, "AAA"));
  await off.go(15_000, STEP);
  assert.deepEqual([off.rows("fresh_stop_price").length, off.rows("trail_state_read").length, off.rows("fresh_stop").length], [0, 0, 1]);
});
test("the stored state not read (its read never answers): the fresh stop's row says so, each failure has its row with its backoff, and so has a write that fails", async () => {
  const w = await restarted({
    before: async (u) => {
      const get = u.store.getControl.bind(u.store);
      (u.store as any).getControl = (k: string) => (k === trailStateKey(D) ? Promise.reject(new Error("database (test)")) : get(k));
    },
  });
  await end(w, working(w, "AAA"));
  await w.go(60_000, STEP);
  const row = w.rows("fresh_stop_price")[0];
  assert.deepEqual([row.stateRead, row.stateReadAt, row.writePending, row.storedPrice, row.price, row.stateFailures >= 1], [false, null, false, null, 99, true]);
  const failed = w.rows("trail_state_failed");
  assert.ok(failed.length >= 3 && failed.length <= 6 && failed.every((r, i) => r.what === "read" && r.inARow === i + 1 && typeof r.again === "string"), JSON.stringify(failed));
  assert.equal(w.rows("trail_state_read").length, 0);
  const v = await restarted();
  const t: any = v.r.worker.trail;
  const set = v.store.setControl.bind(v.store);
  (v.store as any).setControl = (k: string, x: unknown) => (k === trailStateKey(D) ? Promise.reject(new Error("database (test)")) : set(k, x));
  t.stateDirty = true;
  t.saveState();
  await settle();
  assert.deepEqual(v.rows("trail_state_failed").map((r) => [r.what, r.inARow]), [["write", 1]]);
  assert.equal(t.priceRecord({ clientOrderId: buy(v, "AAA").clientOrderId, symbol: "AAA", tradeDate: D }).writePending, true);
  (v.store as any).setControl = set;
  await v.go(8_000, 500);
  assert.equal(t.priceRecord({ clientOrderId: buy(v, "AAA").clientOrderId, symbol: "AAA", tradeDate: D }).stateFailures, 0);
  assert.equal(t.priceRecord({ clientOrderId: "nobody", symbol: "ZZZ", tradeDate: D }), null);
  const pend = () => t.priceRecord({ clientOrderId: buy(v, "AAA").clientOrderId, symbol: "AAA", tradeDate: D }).writePending;
  Object.assign(t, { stateDirty: false, stateBusySince: null });
  assert.equal(pend(), false);
  t.stateBusySince = v.sim.simMs;
  assert.equal(pend(), true, "a write under way");
  t.stateLoaded = false;
  assert.equal(pend(), false, "not read: nothing is written");
});

// ------------------------------------------------ step 3, B1, ended by choice (c): no lookup of a known loss ------------------------------------------------
// n positions raised, hidden, both exits gone (shown by the copy, or told after a restart), every sell and stop refused for `refuse` s; from then to the
// last one sold. `traffic`: that much of Alpaca's 200 a minute is used by others.
type Mode = "off" | "hang" | "503" | "404" | "answered";
async function refused(o: { mode: Mode; n: number; refuse: number; traffic: number; told: boolean }) {
  const on = o.mode !== "off";
  const NAMES = Array.from({ length: o.n }, (_, i) => String.fromCharCode(65 + i).repeat(3));
  let w = await trailRig({ midday: false, trail: on });
  for (const s of NAMES) await w.hold(s, 10, 100);
  await w.go(11_000, 1_000);
  w.sim.hideSuccessors = true;
  const trail: any = w.r.worker.trail;
  trail.leavesAsksRoom = trail.requestRoom = () => true;
  for (const s of NAMES) {
    await w.prints(s, 101);
    await w.go(6_000, 1_000);
  }
  delete trail.leavesAsksRoom;
  delete trail.requestRoom;
  await w.go(30_000, 1_000);
  if (o.told) (w.r.worker as any).stop();
  const real = w.sim.getOrderById.bind(w.sim);
  const h = o.mode === "503" ? hangLookups(w.sim, 1_500, { attemptMs: 0 }) : o.mode === "404" ? hangLookups(w.sim, 40, { late: async () => null }) : o.mode === "answered" ? hangLookups(w.sim, 100, { late: real }) : hangLookups(w.sim, 31_500);
  if (o.told) {
    w = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 5_000).toISOString(), midday: false, trail: on });
    await w.go(10_000 - (w.sim.simMs % 10_000), STEP);
  } else {
    await w.go(10_000 - (w.sim.simMs % 10_000), STEP);
    await w.setLive(false);
  }
  w.sim.refillPerMinute = 200 - o.traffic;
  w.sim.refuseStops = true;
  w.sim.refuseSellIf = () => true;
  for (const s of NAMES)
    for (const l of buy(w, s).legs) {
      if (!["new", "accepted", "held"].includes(l.status)) continue;
      l.status = "canceled";
      l.canceledAt = l.updatedAt = new Date(w.sim.simMs).toISOString();
      if (o.told) await told(w, l);
    }
  const t0 = w.sim.simMs;
  await w.go(o.refuse * 1_000, STEP);
  w.sim.refuseStops = false;
  w.sim.refuseSellIf = null;
  const t1 = w.sim.simMs;
  for (let i = 0; i < 240 && w.sim.positionsCount() > 0; i++) await w.go(1_000, STEP);
  const at = NAMES.map((s) => [...w.sim.sellLog, ...w.sim.stopLog].filter((x) => x.symbol === s && x.at >= t1).map((x) => x.at)[0] ?? Infinity);
  const cuts = new Map<string, number>();
  for (const e of w.events) if (e.event === "stop_raise_checked" && e.at >= t0 && (e.data.unanswered || e.data.orderId)) cuts.set(e.data.symbol, (cuts.get(e.data.symbol) ?? 0) + (e.data.orderId ? 0 : 1));
  const sale = h.asked.filter((x) => x.tag !== "raise" && x.at >= t0);
  assert.equal(w.sim.oversellAttempts, 0);
  return { last: Math.max(...at) - t1, asked: sale.length, per: Math.max(0, ...cuts.values()), attempts: h.attempts.filter((t) => t >= t0).length, tries: w.events.filter((e) => e.event === "missing_exit_sale_checks" && e.at >= t0 && e.at < t1).length, r429: w.sim.rejected429, after: w.r.worker.budget.takeMinute().sentAfterEnd };
}
const WIDE = process.env.TRAIL_WIDE === "1";
for (const told of [false, true]) for (const n of WIDE ? [1, 6, 12] : [1, 6]) {
  test(`sells and stops refused, ${n} position${n === 1 ? "" : "s"} ${told ? "told after a restart" : "shown"}: no lookup by id; from the end of the refusals to the last one sold as with trailing off (the figures)`, async () => {
    for (const refuse of WIDE ? [40, 80, 160] : [40]) for (const traffic of WIDE ? [0, 100] : [0]) {
      const off = await refused({ mode: "off", n, refuse, traffic, told });
      for (const mode of ["hang", "503", "404", "answered"] as const) {
        const on = await refused({ mode, n, refuse, traffic, told });
        TABLE.push(`B1 ${told ? "told" : "shown"} n ${n} refused ${refuse} traffic ${traffic} ${mode}: last ${on.last} off ${off.last}; asked ${on.asked}, attempts ${on.attempts}, tries ${on.tries} off ${off.tries}, 429 ${on.r429} off ${off.r429}`);
        assert.equal(on.asked, 0, `${mode}: ${JSON.stringify(on)}`);
        assert.ok(on.last < Infinity && off.last < Infinity, `${mode}: ${JSON.stringify(on)} ${JSON.stringify(off)}`);
      }
    }
  });
}

test("a stuck record of an entry whose copy shows the take-profit whole: its stop is still asked for (and found)", async () => {
  const w = await restarted();
  const id = buy(w, "AAA").clientOrderId;
  (w.r.worker as any).syncMemory.stuck.set(id, { symbol: "AAA", since: w.sim.simMs, nextAt: 0, delayMs: 5_000, alerted: true, escalated: true, lastTriedAt: w.sim.simMs - 60_000, why: "test" });
  delete (w.sim as any).getOrderById; // (Alpaca answers again)
  await w.go(80_000, 500);
  assert.ok((w.r.worker.trail as any).byEntry.has(id), "tracked");
  assert.equal(acted(w, "AAA"), null);
});

// ------------------------------------------------ step 3, B2: the pace of a healthy whole copy's lookups ------------------------------------------------
for (const n of [1, 6, 12]) {
  test(`${n} healthy untracked position${n === 1 ? "" : "s"}, lookups hanging 30.75 s, updates up and down: asked at round 7's pace over 10 minutes (the waits grow to 60 s, after each hang), nothing left as "its loss became known", nothing cancelled`, async () => {
    for (const live of [true, false]) {
      const NAMES = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i).repeat(3));
      const u = await trailRig({ midday: false });
      for (const s of NAMES) await u.hold(s, 10, 100);
      await u.go(11_000, 1_000);
      u.sim.hideSuccessors = true;
      const trail: any = u.r.worker.trail;
      trail.leavesAsksRoom = trail.requestRoom = () => true;
      for (const s of NAMES) {
        await u.prints(s, 101);
        await u.go(6_000, 1_000);
      }
      delete trail.leavesAsksRoom;
      delete trail.requestRoom;
      const again = live; // just restarted (not tracked), or tracked all along with the updates down
      if (again) (u.r.worker as any).stop();
      const h = hangLookups(u.sim, 30_750);
      const w = again ? await trailRig({ store: u.store, sim: u.sim, start: new Date(u.sim.simMs + 1_000).toISOString(), midday: false }) : u;
      if (!live) await w.setLive(false);
      const t0 = w.sim.simMs;
      await w.go(600_000, 500);
      const by = new Map<string, number[]>();
      for (const x of h.asked) if (x.tag !== "raise" && x.at >= t0) by.set(x.id, [...(by.get(x.id) ?? []), x.at - t0]);
      for (const [, at] of by) {
        const gaps = at.slice(1).map((t, i) => t - at[i]!);
        TABLE.push(`B2 n ${n} ${live ? "restarted, up" : "tracked, down"}: ${at.map((x) => Math.round(x / 1_000)).join(", ")}`);
        // The first is asked again 0.5 s after it ended, then 20, 40 and every 60 s: 31, 51, 71 and then 91 s apart at the least.
        gaps.forEach((g, i) => assert.ok(g >= [30_750, 50_000, 70_000][i]! - 1_000 || (i > 2 && g >= 89_000), `${n} ${live}: ${at}`));
        assert.ok(at.length <= 9, `${at.length} in 10 minutes`);
      }
      assert.ok(w.rows("stop_raise_checked").every((r) => r.cut === undefined));
      assert.deepEqual([w.sim.sellLog, w.sim.stopLog, w.sim.positionsCount()], [[], [], n]);
    }
  });
}

// ------------------------------------------------ step 3: the limit goes by the fresh copy ------------------------------------------------
test("the list still shows the take-profit whole, the entry's own fresh copy shows it part filled, lookups hanging: nothing is asked, it is protected at once", async () => {
  const u = await trailRig({ midday: false });
  await u.hold("AAA", 10, 100);
  await u.go(11_000, 1_000);
  u.sim.hideSuccessors = true;
  await u.prints("AAA", 101);
  await u.go(26_000, 500);
  (u.r.worker as any).stop();
  const h = hangLookups(u.sim, 30_750);
  // The list of before (frozen); the lookup of the entry by its client id answers as it is.
  const frozen = (await u.sim.listOrdersPaged("all", "2000-01-01T00:00:00Z")).orders;
  const list = u.sim.listOrdersPaged.bind(u.sim);
  (u.sim as any).listOrdersPaged = async (a: any, b: any, c: any) => {
    const r = await list(a, b, c);
    return a === "all" ? { ...r, orders: structuredClone(frozen) } : r;
  };
  const stop = working(u, "AAA");
  Object.assign(buy(u, "AAA").legs.find((l) => l.type === "limit")!, { filledQty: 3, status: "partially_filled" });
  (u.sim as any).positionsMap.set("AAA", { qty: 7, avg: 100 });
  (u.sim as any).cash += 303;
  stop.status = "canceled";
  const w = await trailRig({ store: u.store, sim: u.sim, start: new Date(u.sim.simMs + 5_000).toISOString(), midday: false });
  const t0 = w.sim.simMs;
  await w.go(8_000, STEP);
  assert.equal(h.asked.filter((x) => x.tag !== "raise").length, 0);
  assert.deepEqual(w.sim.stopLog.map((x) => [x.qty, x.stopPrice]), [[7, 99.98]]);
  assert.ok(w.sim.stopLog[0]!.at - t0 <= 900, `${w.sim.stopLog[0]!.at - t0}`);
});

test("reports kept for later: at most 4 an entry and 200 in all; each dropped one has its row", async () => {
  const w = await restarted();
  const t: any = w.r.worker.trail;
  t.toldLater.length = 0;
  const id = buy(w, "AAA").clientOrderId;
  const copy = (w.r.worker as any).syncMemory.lastSeen.get(id);
  t.stateLoaded = false; // (nothing can be judged: every report is kept)
  for (let e = 0; e < 80; e++) for (let k = 0; k < 6; k++) t.hiddenStopEnded(`entry-${e}`, { ...copy, clientOrderId: `entry-${e}` }, { ...structuredClone(working(w, "AAA")), id: `x-${e}-${k}`, replaces: null, status: "canceled" }, "canceled");
  assert.equal(t.toldLater.length, 200);
  assert.equal(new Set(t.toldLater.map((r: any) => r.entryId)).size, 50);
  t.stateLoaded = true;
  t.dropToldLater((r: any) => r.entryId === "entry-3", "a test");
  assert.deepEqual(w.rows("told_later_dropped").map((r) => [r.entry, r.why]), Array.from({ length: 4 }, () => ["entry-3", "a test"]));
});
test("the stored state's failures in a row: counted, and back to 0 after a read that works", async () => {
  let fail = 2;
  const w = await restarted({
    before: async (u) => {
      const get = u.store.getControl.bind(u.store);
      (u.store as any).getControl = (k: string) => (k === trailStateKey(D) && fail-- > 0 ? Promise.reject(new Error("database (test)")) : get(k));
    },
  });
  const t: any = w.r.worker.trail;
  const rec = () => t.priceRecord({ clientOrderId: buy(w, "AAA").clientOrderId, symbol: "AAA", tradeDate: D });
  assert.equal(rec().stateRead, false);
  assert.ok(rec().stateFailures >= 1);
  await w.go(40_000, 500);
  assert.deepEqual([rec().stateRead, rec().stateFailures, w.rows("trail_state_failed").length], [true, 0, 2]);
});

test("the table (round 9, step 1)", () => {
  for (const x of TABLE) console.log(`TABLE9 ${x}`);
});
