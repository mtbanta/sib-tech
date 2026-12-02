// The trailing stop, round 8, item 2 (Michael's answer 4 of 2026-12-01, about 5:10 AM CT: "Store the raised price, so a restart never places a fresh stop
// below the raised stop in force"): the price and order id of the raised stop in force are kept in `trail_state`, and after a restart no protection of
// that entry is priced below it, also when its stop was not looked up (or the lookup is not answered).
import { test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { trailRig, type TrailRig } from "./trail-rig.ts";
import { D, settle } from "./rig.ts";
import { ENDED_WHY, trailStateKey } from "../src/trail.ts";
import type { MemoryStore } from "../src/store.ts";

const test = (name: string, fn: () => void | Promise<void>): void => void nodeTest(name, { timeout: 120_000 }, fn);
const buy = (w: TrailRig, sym: string) => w.sim.orders.find((o) => o.symbol === sym && o.side === "buy")!;
const take = (w: TrailRig, sym: string) => buy(w, sym).legs.find((l) => l.type === "limit")!;
const working = (w: TrailRig, sym: string) => buy(w, sym).legs.find((l) => l.type === "stop" && l.status !== "replaced")!;
function end(w: TrailRig, l: any, tell = false) {
  l.status = "canceled";
  l.canceledAt = l.updatedAt = new Date(w.sim.simMs).toISOString();
  if (tell) w.sim.onOrderEvent!("canceled", structuredClone(l), w.sim.simMs);
}
function lose(w: TrailRig, sym: string, tell = false) {
  const stop = working(w, sym);
  Object.assign(take(w, sym), { filledQty: 3, status: "partially_filled" });
  (w.sim as any).positionsMap.set(sym, { qty: 7, avg: 100 });
  (w.sim as any).cash += 303;
  if (tell) w.sim.onOrderEvent!("partial_fill", structuredClone(take(w, sym)), w.sim.simMs);
  end(w, stop, tell);
}
async function raised(o: { pair?: boolean; syms?: string[]; to?: number } = {}) {
  const w = await trailRig({ midday: false, ...(o.pair ? { pair: true } : {}) });
  for (const s of o.syms ?? ["AAA"]) await w.hold(s, 10, 100);
  await w.go(11_000, 1_000);
  w.sim.hideSuccessors = true;
  for (const s of o.syms ?? ["AAA"]) {
    await w.prints(s, o.to ?? 101);
    await w.go(6_000, 500);
  }
  await w.go(16_000, 500);
  return w;
}
const stored = async (st: MemoryStore) => ((await st.getControl<any>(trailStateKey(D))) ?? { entries: {} }).entries as Record<string, any>;
const setStored = async (st: MemoryStore, id: string, patch: Record<string, unknown> | null) => {
  const entries = structuredClone(await stored(st));
  if (patch === null) delete entries[id];
  else entries[id] = { ...entries[id], ...patch };
  await st.setControl(trailStateKey(D), { entries });
};
const outage = (w: TrailRig) => void ((w.sim as any).getOrderById = async () => Promise.reject(new Error("timeout (test)")));
const restart = async (u: TrailRig, o: { loseFirst?: string; before?: (u: TrailRig) => Promise<void> } = {}) => {
  (u.r.worker as any).stop();
  if (o.before) await o.before(u);
  return trailRig({ store: u.store, sim: u.sim, start: new Date(u.sim.simMs + 1_000).toISOString(), midday: false });
};
const prices = (w: TrailRig) => [...w.sim.stopLog, ...w.sim.pairLog].map((x) => x.stopPrice);
const id1 = (w: TrailRig) => buy(w, "AAA").clientOrderId;

test("stored with the raise: its price and order id, the count as before; nothing for an entry never raised", async () => {
  const w = await raised({ syms: ["AAA"] });
  await w.hold("BBB", 10, 100);
  await w.go(11_000, 500);
  const s = await stored(w.store);
  assert.deepEqual([s[id1(w)].stop, s[id1(w)].stopId, s[id1(w)].inForce, s[id1(w)].pending], [99.98, w.sim.replaceLog[0]!.newId, 1, undefined]);
  assert.equal(s[buy(w, "BBB").clientOrderId], undefined);
  // The next raise: the store follows.
  await w.prints("AAA", 103);
  await w.go(6_000, 500);
  const t = await stored(w.store);
  assert.deepEqual([t[id1(w)].stop, t[id1(w)].stopId], [101.96, w.sim.replaceLog[1]!.newId]);
});

for (const told of [false, true]) for (const pair of [false, true]) {
  test(`after a restart, its stop not looked up (lookups not answered), the loss ${told ? "told live" : "shown"}${pair ? ", exit pairs on" : ""}: protected at the raised price`, async () => {
    const u = await raised({ pair });
    outage(u);
    const w = await restart(u);
    await w.go(5_000, 250);
    assert.equal((w.r.worker.trail as any).byEntry.size, 0, "not tracked");
    lose(w, "AAA", told);
    await settle();
    await w.go(25_000, 250);
    assert.deepEqual(prices(w), [99.98]);
    assert.equal(w.sim.pairLog.length, pair ? 1 : 0);
    assert.equal(w.sim.oversellAttempts, 0);
  });
}
test("a second restart keeps it; so does a loss already there when the worker starts", async () => {
  const u = await raised();
  outage(u);
  const v = await restart(u);
  await v.go(12_000, 250);
  const w = await restart(v, { before: async (x) => lose(x, "AAA") });
  await w.go(20_000, 250);
  assert.deepEqual(prices(w), [99.98]);
});

test("rows of before round 8 (no price), and prices or ids that are not ones, parse and count for nothing: the copy's price, as before", async () => {
  for (const patch of [{ stop: undefined, stopId: undefined }, { stop: undefined }, { stopId: undefined }, { stop: "99.98" }, { stop: -1 }, { stop: null }, { stop: 0 }, { stopId: 7 }, { stopId: "" }] as Array<Record<string, unknown>>) {
    const u = await raised();
    outage(u);
    const w = await restart(u, { before: async (x) => setStored(x.store, id1(x), patch) });
    assert.equal((w.r.worker.trail as any).saved.size, 1);
    await w.go(3_000, 250);
    lose(w, "AAA");
    await w.go(20_000, 250);
    assert.deepEqual(prices(w), [99], JSON.stringify(patch));
  }
});

test("never lower: a stored price below what the copy says counts for nothing", async () => {
  const u = await raised();
  outage(u);
  const w = await restart(u, { before: async (x) => setStored(x.store, id1(x), { stop: 98.5 }) });
  lose(w, "AAA");
  await w.go(20_000, 250);
  assert.deepEqual(prices(w), [99]);
});

test("only its own: another entry's, another symbol's, another trade date's, one whose take-profit filled whole, and one no longer stored are not used; one whose raises ended for another reason (the guard) is", async () => {
  const w = await raised();
  const id = id1(w);
  const t: any = w.r.worker.trail;
  const row = { symbol: "AAA", sent: 1, inForce: 1, refusals: 0, unclear: 0, reverted: 0, firstStop: 99, stop: 99.98, stopId: "x-1" };
  t.saved.set("other", row);
  const ask = (x: Record<string, unknown> = {}) => t.storedStopFor({ clientOrderId: "other", symbol: "AAA", tradeDate: D, ...x });
  assert.equal(ask(), 99.98);
  assert.equal(ask({ clientOrderId: "another" }), null);
  assert.equal(ask({ symbol: "BBB" }), null);
  assert.equal(ask({ tradeDate: "2026-10-30" }), null);
  for (const [why, want] of [[ENDED_WHY.guard, 99.98], [ENDED_WHY.refused, 99.98], [ENDED_WHY.unseen, 99.98], [ENDED_WHY.stop, 99.98], [ENDED_WHY.move, 99.98], [ENDED_WHY.whole, null]] as const) {
    t.saved.set("other", { ...row, ended: why });
    assert.equal(ask(), want, why);
  }
  t.saved.set("other", row);
  t.stateLoaded = false;
  assert.equal(ask(), null, "not read yet");
  t.stateLoaded = true;
  t.stateDay = "2026-10-30";
  assert.equal(ask(), null, "another day's");
  t.stateDay = D;
  // A closed entry is dropped from the store and not taken from it again.
  Object.assign(working(w, "AAA"), { status: "filled", filledQty: 10, filledAvgPrice: 99.9 });
  (w.sim as any).positionsMap.delete("AAA");
  w.sim.hideSuccessors = false;
  end(w, take(w, "AAA"));
  t.saved.delete("other");
  await w.go(25_000, 500);
  assert.equal((await stored(w.store))[id], undefined);
  assert.equal(t.storedStopFor({ clientOrderId: id, symbol: "AAA", tradeDate: D }), null);
});

test("once every share of a tracked position is sold, no price is stored for it", async () => {
  const w = await raised();
  const t: any = w.r.worker.trail;
  const p = t.byEntry.get(id1(w));
  p.exits.set("z", { by: "raised stop", qty: 10, price: 99.9, pieces: 1, firstAtMs: 0, lastAtMs: 0 });
  t.keep(p);
  assert.deepEqual([t.saved.get(id1(w)).stop, t.saved.get(id1(w)).stopId], [undefined, undefined]);
  p.exits.get("z").qty = 4;
  t.keep(p);
  assert.equal(t.saved.get(id1(w)).stop, 99.98);
});

test("a raise not settled at the restart: the higher of the two, as in the process; refused or rejected before: never", async () => {
  // In flight: stored before it was sent, not yet in force.
  for (const how of ["pending", "refused", "rejected", "pending, then 60 s"] as const) {
    const u = await raised();
    if (how === "refused") u.sim.refuseReplaceIf = () => 422;
    else if (how === "rejected") u.sim.rejectReplaceAfterMs = 300;
    else u.sim.pendingReplaceMs = 600_000;
    await u.prints("AAA", 103);
    await u.go(how.startsWith("pending") ? 500 : 6_000, 100);
    const s = (await stored(u.store))[id1(u)];
    assert.deepEqual([s.stop, s.pending?.newStop], how.startsWith("pending") ? [99.98, 101.96] : [99.98, undefined], how);
    outage(u);
    const w = await restart(u);
    await w.go(how === "pending, then 60 s" ? 70_000 : 3_000, 250);
    assert.equal((w.r.worker.trail as any).byEntry.size, 0);
    // (Really lost: whatever of the two is open.)
    for (const l of buy(w, "AAA").legs) if (l.type === "stop" && l.status !== "replaced") end(w, l);
    const was = take(w, "AAA");
    Object.assign(was, { filledQty: 3, status: "partially_filled" });
    (w.sim as any).positionsMap.set("AAA", { qty: 7, avg: 100 });
    (w.sim as any).cash += 303;
    await w.go(25_000, 250);
    assert.deepEqual(prices(w), [how === "pending" ? 101.96 : 99.98], how);
  }
});

test("the raise whose replacement Alpaca rejects after the restart (told live, its entry not tracked): the stored newer price counts no more, one row", async () => {
  const u = await raised();
  u.sim.pendingReplaceMs = 600_000;
  await u.prints("AAA", 103);
  await u.go(500, 100);
  outage(u);
  const w = await restart(u);
  await w.go(3_000, 250);
  const newId = (await stored(w.store))[id1(w)].pending.newId;
  assert.equal(typeof newId, "string");
  const t: any = w.r.worker.trail;
  const ask = () => t.storedStopFor({ clientOrderId: id1(w), symbol: "AAA", tradeDate: D });
  assert.equal(ask(), 101.96);
  await w.r.orderUpdate({ event: "rejected", order: { ...structuredClone(working(w, "AAA")), id: newId, status: "rejected" }, positionQty: null, atMs: w.sim.simMs, price: null, fillQty: null } as any);
  assert.equal(ask(), 99.98);
  const row = w.rows("stop_raise").filter((r) => r.afterRestart && r.outcome === "refused");
  assert.deepEqual(row.map((r) => [r.settledBy, r.cause, r.countsToward3, r.why, r.newId]), [["live update", "rejected by Alpaca", true, "the replacement was rejected", newId]]);
  assert.equal(w.rows("stop_raise_reverted").length, 0);
  await w.go(6_000, 500);
  assert.deepEqual([(await stored(w.store))[id1(w)].pending, (await stored(w.store))[id1(w)].refusals], [undefined, 1]);
  // The stop in force itself rejected after all (told live): not used either.
  const s1 = (await stored(w.store))[id1(w)].stopId;
  await w.r.orderUpdate({ event: "rejected", order: { ...structuredClone(working(w, "AAA")), id: s1, status: "rejected" }, positionQty: null, atMs: w.sim.simMs, price: null, fillQty: null } as any);
  assert.equal(ask(), null);
  assert.deepEqual(w.rows("stop_raise_reverted").map((r) => [r.symbol, r.newId, r.storedPrice, r.by, r.afterRestart]), [["AAA", s1, 99.98, "live update", true]]);
  await w.go(6_000, 500);
  assert.deepEqual([(await stored(w.store))[id1(w)].stop, (await stored(w.store))[id1(w)].stopId], [undefined, undefined]);
});

test("a raise counted in force and reverted (rejected after all): the store goes back to the stop before it", async () => {
  const w = await raised();
  const t: any = w.r.worker.trail;
  await w.prints("AAA", 103);
  await w.go(6_000, 500);
  const p = t.byEntry.get(id1(w));
  const two = p.stopId;
  assert.equal((await stored(w.store))[id1(w)].stop, 101.96);
  await w.r.orderUpdate({ event: "rejected", order: { ...structuredClone(working(w, "AAA")), id: two, status: "rejected" }, positionQty: null, atMs: w.sim.simMs, price: null, fillQty: null } as any);
  await w.go(1_000, 500);
  assert.equal((await stored(w.store))[id1(w)].stop, 99.98);
  assert.equal(t.stopPriceFor(id1(w)), 99.98);
  assert.equal(w.rows("stop_raise_reverted").length, 1, "one row, from the position itself");
});

// ------------------------------------------------ a list that still shows the stop of before the raise ------------------------------------------------
// The restart meets a list frozen before the raise: the entry is tracked with its first stop, shown open.
async function stale(u: TrailRig, frozen: any[]): Promise<TrailRig> {
  const list = u.sim.listOrdersPaged.bind(u.sim);
  (u.sim as any).listOrdersPaged = async (a: any, b: any, c: any) => {
    const r = await list(a, b, c);
    if (a === "all") r.orders = r.orders.map((o) => frozen.find((f) => f.clientOrderId === o.clientOrderId) ?? o).map((o) => structuredClone(o));
    return r;
  };
  return restart(u);
}
async function staleRig() {
  const u = await trailRig({ midday: false });
  await u.hold("AAA", 10, 100);
  await u.go(11_000, 1_000);
  const frozen = structuredClone(u.sim.orders.filter((o) => o.side === "buy"));
  await u.prints("AAA", 101);
  await u.go(6_000, 500);
  return { u, frozen };
}
test("a list still showing the first stop open after the restart: tracked, priced at the raised one, kept so in the store, its raises held until that order is seen; seen, everything goes on", async () => {
  const { u, frozen } = await staleRig();
  const real = u.sim.listOrdersPaged.bind(u.sim);
  const w = await stale(u, frozen);
  await w.go(11_000, 500);
  const t: any = w.r.worker.trail;
  const p = t.byEntry.get(id1(w));
  assert.deepEqual([p.stopPrice, p.stored?.price, t.stopPriceFor(id1(w))], [99, 99.98, 99.98]);
  p.pending = { newStop: 99.5, done: true }; // (a raise not settled, lower than what is stored)
  assert.equal(t.stopPriceFor(id1(w)), 99.98);
  p.pending = { newStop: 99.5, done: false };
  const rec = t.priceRecord({ clientOrderId: id1(w), symbol: "AAA", tradeDate: D });
  assert.deepEqual([rec.storedPending, rec.unseen, rec.tracked, rec.storedPrice], [99.5, 99.98, true, 99.98]);
  p.pending = null;
  const sends = w.sim.replaceLog.length;
  await w.prints("AAA", 104);
  await w.go(1_000, 250);
  assert.equal(w.sim.replaceLog.length, sends, "no raise of a stop that is not the one in force");
  assert.ok((t.takeMinute()?.heldBack ?? {})["its stored raised stop has not been seen yet"] >= 1);
  // Whatever else is written meanwhile keeps it (its raises ended by the guard).
  t.end(p, ENDED_WHY.guard);
  await w.go(1_000, 250);
  assert.deepEqual([(await stored(w.store))[id1(w)].stop, (await stored(w.store))[id1(w)].stopId], [99.98, p.stored.id]);
  p.endedWhy = null;
  t.keep(p);
  await w.go(1_000, 250);
  // Afresh: the list shows the raised one.
  (w.sim as any).listOrdersPaged = real;
  const v = await restart(w);
  await v.go(11_000, 500);
  const q = (v.r.worker.trail as any).byEntry.get(id1(v));
  assert.deepEqual([q.stopPrice, q.stored, (v.r.worker.trail as any).stopPriceFor(id1(v))], [99.98, null, 99.98]);
  await v.prints("AAA", 104);
  await v.go(6_000, 500);
  assert.equal((await stored(v.store))[id1(v)].stop, 102.95);
});
test("taken over from Alpaca's record, without its price, while the stored one was not seen: not the lower price, in the process and in the store", async () => {
  const { u, frozen } = await staleRig();
  const w = await stale(u, frozen);
  await w.go(11_000, 500);
  const t: any = w.r.worker.trail;
  const p = t.byEntry.get(id1(w));
  t.learn({ ...structuredClone(frozen[0]!.legs.find((l: any) => l.type === "stop")), status: "replaced", replacedBy: "00000000-0000-0000-0000-00000000ffff" }, "lookup", w.sim.simMs);
  assert.deepEqual([p.stopId, t.stopPriceFor(id1(w))], ["00000000-0000-0000-0000-00000000ffff", 99.98]);
  await w.go(1_000, 250);
  assert.equal((await stored(w.store))[id1(w)].stop, 99.98);
});
test("the stored one taken over by its id, its price not told yet: the stored price; told, the price is stored anew by itself", async () => {
  const { u, frozen } = await staleRig();
  const w = await stale(u, frozen);
  await w.go(11_000, 500);
  const t: any = w.r.worker.trail;
  const p = t.byEntry.get(id1(w));
  const s = p.stored.id;
  t.learn({ ...structuredClone(frozen[0]!.legs.find((l: any) => l.type === "stop")!), status: "replaced", replacedBy: s }, "order list", w.sim.simMs);
  assert.deepEqual([p.stopId, p.stored, t.stopPriceFor(id1(w))], [s, null, 99.98]);
  // (Alpaca's own record of it, at another price: known now, so stored.)
  t.learn({ ...structuredClone(working(w, "AAA")), stopPrice: 100.4 }, "order list", w.sim.simMs);
  await settle();
  assert.deepEqual([t.stopPriceFor(id1(w)), (await stored(w.store))[id1(w)].stop], [100.4, 100.4]);
});
test("a stored stop that is not on Alpaca's chain (the lookup found another open): not used, and the store put right; a stored raise Alpaca never had is settled by that same lookup", async () => {
  const u = await raised();
  const w = await restart(u, { before: async (x) => setStored(x.store, id1(x), { stop: 105, stopId: "00000000-0000-0000-0000-0000000bad00", pending: { oldId: x.sim.replaceLog[0]!.newId, newId: null, clientId: "cyrus-t-x", oldStop: 99.98, newStop: 103, plan: { newStop: 103, price: 104, latest: 104, ageMs: 1, olderAgeMs: 1, gainPct: 4, stepUsd: 0.25 }, askedAtMs: x.sim.simMs, sentAtMs: x.sim.simMs, remaining: 150 } }) });
  await settle();
  await w.go(250, 250);
  const t: any = w.r.worker.trail;
  const p = t.byEntry.get(id1(w));
  assert.ok(p, "tracked by the sale's lookup");
  assert.deepEqual([p.stored, p.pending, t.stopPriceFor(id1(w))], [null, null, 99.98]);
  assert.deepEqual(w.rows("stop_raise").map((r) => [r.outcome, r.afterRestart]), [["refused", true]]);
  const s = (await stored(w.store))[id1(w)];
  assert.deepEqual([s.stop, s.stopId, s.pending], [99.98, u.sim.replaceLog[0]!.newId, undefined]);
  assert.equal(w.sim.sellLog.length + w.sim.stopLog.length, 0);
});
test("the same without a raise in flight: the store is put right", async () => {
  const u = await raised();
  const w = await restart(u, { before: async (x) => setStored(x.store, id1(x), { stop: 105, stopId: "00000000-0000-0000-0000-0000000bad00" }) });
  await settle();
  await w.go(250, 250);
  const s = (await stored(w.store))[id1(w)];
  assert.deepEqual([s.stop, s.stopId, (w.r.worker.trail as any).stopPriceFor(id1(w))], [99.98, u.sim.replaceLog[0]!.newId, 99.98]);
});
test("an entry never raised has no stored price, whatever else is kept of it; a raised one seen before the state was read keeps its counts", async () => {
  const w = await raised();
  const b = await w.hold("BBB", 10, 100);
  await w.go(11_000, 500);
  const t: any = w.r.worker.trail;
  t.end(t.byEntry.get(b), ENDED_WHY.guard);
  await w.go(1_000, 250);
  const s = (await stored(w.store))[b];
  assert.deepEqual([s.ended, s.stop, s.stopId], [ENDED_WHY.guard, undefined, undefined]);
  const u = await raised();
  u.sim.hideSuccessors = false; // the list shows both, the old one `replaced`
  const get = u.store.getControl.bind(u.store);
  let free: () => void = () => undefined;
  const gate = new Promise<void>((r) => (free = r));
  (u.store as any).getControl = async (k: string) => (k === trailStateKey(D) ? (await gate, get(k)) : get(k));
  const v = await restart(u);
  await v.go(21_000, 500);
  const p = (v.r.worker.trail as any).byEntry.get(id1(v));
  assert.deepEqual([p.inForce, p.sent], [1, 0]);
  free();
  await settle();
  await v.go(1_000, 250);
  const x = (await stored(v.store))[id1(v)];
  assert.deepEqual([p.sent, x.sent, x.stop, p.stored], [1, 1, 99.98, null]);
});
test("what a tracked position takes from the store: only its own symbol's, not of one whose take-profit filled whole, nor an order it knows (its own, one replaced, one rejected)", async () => {
  const w = await raised();
  const t: any = w.r.worker.trail;
  const p = t.byEntry.get(id1(w));
  const row = { symbol: "AAA", sent: 1, inForce: 1, refusals: 0, unclear: 0, reverted: 0, firstStop: 99, stop: 103, stopId: "x-1" };
  const taken = (x: Record<string, unknown> = {}) => {
    p.stored = null;
    t.takeStored(p, { ...row, ...x });
    const got = p.stored?.price ?? null;
    p.stored = null;
    return got;
  };
  assert.equal(taken(), 103);
  assert.equal(taken({ symbol: "BBB" }), null);
  assert.equal(taken({ stop: 0 }), null);
  assert.equal(taken({ ended: ENDED_WHY.whole }), null);
  assert.equal(taken({ ended: ENDED_WHY.guard }), 103);
  assert.equal(taken({ stopId: p.stopId }), null);
  assert.equal(taken({ stopId: [...p.superseded][0] }), null);
  p.rejected.add("x-1");
  assert.equal(taken(), null);
  // The order id alone is put right too.
  t.saved.get(id1(w)).stopId = "another";
  t.keepStop(p);
  assert.equal(t.saved.get(id1(w)).stopId, p.stopId);
});
test("a row of before round 8, its raised stop shown by the list after the restart: its price is stored at once", async () => {
  const u = await raised();
  u.sim.hideSuccessors = false;
  const w = await restart(u, { before: async (x) => setStored(x.store, id1(x), { stop: undefined, stopId: undefined }) });
  await settle();
  await w.go(250, 250);
  const s = (await stored(w.store))[id1(w)];
  assert.deepEqual([s.stop, s.stopId, s.sent], [99.98, u.sim.replaceLog[0]!.newId, 1]);
});
test("a position that closed before the stored state was read is not taken from it again", async () => {
  const u = await raised();
  u.sim.hideSuccessors = false;
  const get = u.store.getControl.bind(u.store);
  let free: () => void = () => undefined;
  const gate = new Promise<void>((r) => (free = r));
  (u.store as any).getControl = async (k: string) => (k === trailStateKey(D) ? (await gate, get(k)) : get(k));
  const w = await restart(u);
  await w.go(11_000, 500);
  Object.assign(working(w, "AAA"), { status: "filled", filledQty: 10, filledAvgPrice: 99.9 });
  (w.sim as any).positionsMap.delete("AAA");
  (w.sim as any).cash += 999;
  end(w, take(w, "AAA"));
  await w.go(22_000, 500);
  assert.equal(w.rows("stop_raise_ended").length, 1);
  free();
  await settle();
  await w.go(25_000, 500);
  assert.deepEqual([w.rows("stop_raise_ended").length, (w.r.worker.trail as any).saved.size], [1, 0]);
});
for (const how of ["seen in a list", "a lookup says the first one is open", "a lookup says it was rejected", "the next one replaced it"] as const) {
  test(`what is stored stops counting once Alpaca tells: ${how}`, async () => {
    const { u, frozen } = await staleRig();
    const w = await stale(u, frozen);
    await w.go(11_000, 500);
    const t: any = w.r.worker.trail;
    const p = t.byEntry.get(id1(w));
    const s = p.stored.id;
    assert.equal(t.stopPriceFor(id1(w)), 99.98);
    const leg = structuredClone(frozen[0]!.legs.find((l: any) => l.type === "stop"));
    if (how === "seen in a list") {
      t.learn(structuredClone(working(w, "AAA")), "order list", w.sim.simMs);
      assert.equal(p.inForce, 1, "counted once");
    }
    else if (how === "a lookup says the first one is open") {
      t.learn({ ...leg, status: "pending_replace" }, "lookup", w.sim.simMs);
      assert.equal(p.stored?.id, s, "pending_replace does not tell");
      t.learn({ ...leg, status: "held" }, "order list", w.sim.simMs);
      assert.equal(p.stored?.id, s, "a list does not tell");
      t.learn({ ...leg, status: "held" }, "lookup", w.sim.simMs);
    } else if (how === "a lookup says it was rejected") t.learn({ ...structuredClone(working(w, "AAA")), status: "rejected" }, "lookup", w.sim.simMs);
    else {
      t.learn({ ...structuredClone(working(w, "AAA")), status: "replaced", replacedBy: "00000000-0000-0000-0000-00000000eeee" }, "order list", w.sim.simMs);
      t.learn({ ...structuredClone(working(w, "AAA")), id: "00000000-0000-0000-0000-00000000eeee", replaces: s, stopPrice: 101 }, "order list", w.sim.simMs);
    }
    assert.equal(p.stored, null);
    const want = how === "seen in a list" ? 99.98 : how === "the next one replaced it" ? 101 : 99;
    assert.equal(t.stopPriceFor(id1(w)) ?? p.stopPrice, want);
    assert.deepEqual(w.rows("stop_raise_reverted").map((r) => [r.newId, r.by]), how === "a lookup says it was rejected" ? [[s, "lookup"]] : []);
    if (how === "the next one replaced it") assert.equal(p.inForce, 2);
  });
}
test("kept by this process before the stored state was read: the stored price still counts (and is written again)", async () => {
  const { u, frozen } = await staleRig();
  const get = u.store.getControl.bind(u.store);
  let free: () => void = () => undefined;
  const gate = new Promise<void>((r) => (free = r));
  (u.store as any).getControl = async (k: string) => (k === trailStateKey(D) ? (await gate, get(k)) : get(k));
  const w = await stale(u, frozen);
  await w.go(11_000, 500);
  const t: any = w.r.worker.trail;
  const p = t.byEntry.get(id1(w));
  t.end(p, ENDED_WHY.guard); // kept, before the read
  assert.equal(t.stopPriceFor(id1(w)), null, "the state is not read: its window");
  free();
  await settle();
  await w.go(1_000, 250);
  assert.equal(t.stopPriceFor(id1(w)), 99.98);
  assert.deepEqual([(await stored(w.store))[id1(w)].stop, p.endedWhy], [99.98, ENDED_WHY.guard]);
  t.learn(structuredClone(working(w, "AAA")), "order list", w.sim.simMs);
  assert.deepEqual([p.inForce, t.stopPriceFor(id1(w))], [1, 99.98], "seen: counted, and still the price");
});

// ------------------------------------------------ the named windows, and a price above the market ------------------------------------------------
test("window 1, a raise in force at Alpaca whose state was never written (the database silent from before it was sent): the copy's price, as with trailing off", async () => {
  const u = await trailRig({ midday: false });
  await u.hold("AAA", 10, 100);
  await u.go(11_000, 1_000);
  u.sim.hideSuccessors = true;
  const set = u.store.setControl.bind(u.store);
  (u.store as any).setControl = (k: string, v: unknown) => (k === trailStateKey(D) ? new Promise(() => undefined) : set(k, v));
  await u.prints("AAA", 101);
  await u.go(2_000, 250);
  assert.equal(u.sim.replaceLog.length, 1);
  outage(u);
  const w = await restart(u);
  lose(w, "AAA");
  await w.go(20_000, 250);
  assert.deepEqual(prices(w), [99]);
});
test("not a window: the write before the raise was sent landed, the one after it did not: the higher of the two (the one in force)", async () => {
  const u = await trailRig({ midday: false });
  await u.hold("AAA", 10, 100);
  await u.go(11_000, 1_000);
  u.sim.hideSuccessors = true;
  const set = u.store.setControl.bind(u.store);
  let n = 0;
  (u.store as any).setControl = (k: string, v: unknown) => (k === trailStateKey(D) && n++ > 0 ? new Promise(() => undefined) : set(k, v));
  await u.prints("AAA", 101);
  await u.go(2_000, 250);
  assert.ok((await stored(u.store))[id1(u)].pending);
  outage(u);
  const w = await restart(u);
  await w.go(1_000, 250);
  lose(w, "AAA");
  await w.go(20_000, 250);
  assert.deepEqual(prices(w), [99.98]);
});
test("window 2, the stored state not read yet when the loss is handled: the copy's price, not waited for", async () => {
  const u = await raised();
  outage(u);
  const get = u.store.getControl.bind(u.store);
  (u.store as any).getControl = (k: string) => (k === trailStateKey(D) ? new Promise(() => undefined) : get(k));
  const w = await restart(u);
  const t0 = w.sim.simMs;
  lose(w, "AAA");
  await w.go(20_000, 250);
  assert.deepEqual(prices(w), [99]);
  assert.ok(w.sim.stopLog[0]!.at - t0 <= 12_000, "nothing waited for the database");
});
test("a stored price above the market: Alpaca refuses the stop and the shares are sold at market at once, as for any refused fresh stop (exit pairs on or off)", async () => {
  for (const pair of [false, true]) {
    const u = await raised({ pair });
    outage(u);
    const w = await restart(u);
    await w.go(2_000, 250);
    w.sim.setPrice("AAA", 99.5);
    w.sim.refuseStops = true;
    w.sim.pairAnswer = "refuse";
    lose(w, "AAA");
    await w.go(25_000, 250);
    assert.deepEqual(w.sim.sellLog.map((x) => [x.symbol, x.qty]), [["AAA", 7]]);
    assert.ok(w.rows("fresh_stop_refused").every((r) => r.stopPrice === 99.98), JSON.stringify(w.rows("fresh_stop_refused")));
    assert.equal(w.sim.oversellAttempts, 0);
  }
});
