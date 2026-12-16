// The trailing stop through the whole worker, against the simulator with replaced stops as Alpaca really does them (a new id each time, the old
// one `replaced`, the held stop not in the open list, the stop cancelled about 2 ms after a first partial take-profit, pending_replace, a
// cancel refused while pending_replace, 200 then rejected, lagging lists and positions, unclear answers). Michael's approvals of 2026-11-30.
import { test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { trailRig, type TrailRig } from "./trail-rig.ts";
import { D, settle, z } from "./rig.ts";
import { Liquidator, SellGate } from "../src/sells.ts";
import { CONTROL_STOP } from "../src/store.ts";
import { TRAIL_AGAIN_AFTER_OFF, TRAIL_CAPPED, trailStateKey } from "../src/trail.ts";

// Every test ends on its own: a wait that never ends fails its test, never the run.
const test = (name: string, fn: () => void | Promise<void>): void => void nodeTest(name, { timeout: 15_000 }, fn);

// Nothing the trail must never cause: a market sale, a fresh stop, a pair, an oversell, a short-sale refusal, an alert, a missing-exit row.
function quiet(w: TrailRig, why: string) {
  assert.equal(w.sim.sellLog.length, 0, `${why}: no market sale`);
  assert.equal(w.sim.stopLog.length, 0, `${why}: no fresh stop`);
  assert.equal(w.sim.pairLog.length, 0, `${why}: no pair`);
  assert.equal(w.sim.oversellAttempts, 0, `${why}: no oversell`);
  assert.deepEqual(w.alerts(), [], `${why}: no alert`);
  for (const e of ["bare_remainder", "unprotected_position", "sale_blocked", "exits_lost", "late_notice", "exit_pair_broken"]) assert.equal(w.rows(e).filter((x) => !x.stopToCheck).length, 0, `${why}: no ${e}`); // (a row that says the stop is looked up first sold nothing)
}
// One uncapped position, seen by a sync, raised once: bought at 100, stop 99, prints at 101.
async function raised(opts: Parameters<typeof trailRig>[0] = {}, before?: (w: TrailRig) => void) {
  const w = await trailRig(opts);
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  before?.(w);
  await w.prints("AAA", 101);
  return { w, id };
}

test("off by default: the bracket alone, prices rising, no replace and no trail row ever", async () => {
  const w = await trailRig({ trail: false });
  await w.hold("AAA", 10, 100);
  await w.go(11_000);
  for (const p of [101, 102, 103]) await w.prints("AAA", p);
  await w.go(15_000);
  assert.equal(w.sim.replaceLog.length, 0);
  assert.ok(!w.events.some((e) => e.event.startsWith("stop_raise")));
  quiet(w, "off");
});

test("one raise: the resting stop replaced (never cancelled), 99.98 at 101 and 1%, four requests (the gate's open orders in two pages, its positions, and the replace), its own client id, one stored row, protected throughout", async () => {
  const w = await trailRig();
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  const first = w.stopOf(id).id;
  await w.print("AAA", 101);
  assert.equal(w.sim.replaceLog.length, 0, "one print is not two");
  await w.go(100, 100);
  const before = w.sim.requests;
  await w.print("AAA", 101);
  assert.equal(w.sim.requests - before, 4, "open orders (2 pages), positions, replace");
  assert.equal(w.sim.replaceLog.length, 1);
  assert.deepEqual({ ...w.sim.replaceLog[0]!.change, clientOrderId: "x" }, { stopPrice: 99.98, clientOrderId: "x" });
  const s = w.stopOf(id);
  assert.notEqual(s.id, first);
  assert.match(s.clientOrderId, /^cyrus-t-20261102-AAA-/);
  assert.equal(s.stopPrice, 99.98);
  const [row] = w.rows("stop_raise");
  assert.equal(w.rows("stop_raise").length, 1);
  assert.deepEqual([row.symbol, row.entry, row.outcome, row.oldStop, row.newStop, row.oldId, row.newId, row.price, row.clientIdKept, row.gainPct, row.uncapped, row.unclear], ["AAA", id, "in force", 99, 99.98, first, s.id, 101, true, 1, true, false]);
  for (const k of ["ageMs", "olderAgeMs", "stepUsd", "askedAt", "sentAt", "answeredAt", "msToSettle", "settledBy", "remaining", "takeProfit"]) assert.ok(row[k] !== undefined && row[k] !== null, k);
  await w.go(30_000);
  quiet(w, "after a raise");
  assert.equal(w.sim.heldQty("AAA"), 10);
});

test("only upward, by steps, on fresh prints: falling or standing prices never move it; the next full step does, with the chain of ids", async () => {
  const { w, id } = await raised();
  const a = w.stopOf(id).id;
  for (const p of [101, 101.1, 100.2, 99.99, 101.2]) await w.prints("AAA", p);
  assert.equal(w.sim.replaceLog.length, 1);
  await w.prints("AAA", 101.3); // 100.28, a step of 0.25 or more
  assert.equal(w.sim.replaceLog.length, 2);
  assert.equal(w.sim.replaceLog[1]!.id, a, "the stop in force is the one replaced");
  assert.equal(w.stopOf(id).stopPrice, 100.28);
  await w.print("AAA", 103); // a lone high print: the pair is 101.3 and 103
  assert.equal(w.sim.replaceLog.length, 2);
  await w.go(10_100);
  await w.print("AAA", 103);
  assert.equal(w.sim.replaceLog.length, 2, "the earlier print is over 10 s old");
  await w.print("AAA", 103);
  assert.equal(w.sim.replaceLog.length, 3);
  quiet(w, "steps");
});

test("the raised stop sells: counted once as a stop, the entry closed, one ended row (raises, last stop, how it exited, no time without a stop), no alert", async () => {
  const { w, id } = await raised();
  await w.prints("AAA", 102);
  w.sim.setPrice("AAA", 100.95);
  w.sim.triggerBracketStop(id, 100.95);
  await settle();
  await w.go(12_000);
  const row = (await w.store.getOrder(id))!;
  assert.ok(row.closedAt, "closed");
  const [end] = w.rows("stop_raise_ended");
  assert.deepEqual([end.raisesSent, end.raisesInForce, end.refusals, end.unclear, end.firstStop, end.lastStop, end.exitedBy, end.withoutStopMs], [2, 2, 0, 0, 99, 100.97, "raised stop", 0]);
  assert.equal((w.r.worker as any).digest.counts.get("stop"), 1);
  quiet(w, "a raised stop sold");
});

for (const [name, set] of [
  ["the list keeps the replaced stop beside its replacement", (w: TrailRig) => void (w.sim.keepReplacedLegs = true)],
  ["the nested list shows the old stop `replaced` and not its replacement", (w: TrailRig) => void (w.sim.hideSuccessors = true)],
  ["every list and lookup lags (the old stop still open)", (w: TrailRig) => w.sim.freeze()],
  ["Alpaca names no successor in its live update and gives its own client id", (w: TrailRig) => void (w.sim.keepsReplaceClientId = false)],
] as const) {
  test(`a lagging or odd list around raises, for a minute and more: nothing sold, re-protected or alerted (${name})`, async () => {
    const { w, id } = await raised({}, set);
    assert.equal(w.sim.replaceLog.length, 1);
    await w.go(65_000, 1_000);
    quiet(w, name);
    const listedEntry = (await w.sim.listOrdersPaged("all", "2000-01-01T00:00:00Z")).orders.find((o) => o.clientOrderId === id)!;
    const seen = w.r.worker.trail.view(listedEntry).legs.filter((l) => l.type === "stop");
    // (Where the list does not show it by its own id, it was asked for by that id: the freshness rule.)
    assert.deepEqual(seen.map((l) => [l.id, l.stopPrice, l.status]), [[w.sim.replaceLog[0]!.newId, 99.98, "held"]], "one stop, the one in force");
    assert.equal(w.r.worker.trail.stopPriceFor(id), 99.98);
    assert.equal(w.sim.heldQty("AAA"), 10);
    w.sim.thaw();
    await w.prints("AAA", 102);
    assert.ok(w.sim.replaceLog.length >= 1);
    w.sim.triggerBracketStop(id, 100.9);
    await settle();
    await w.go(12_000);
    quiet(w, name);
    assert.equal(w.sim.heldQty("AAA"), 0);
  });
}

// A really lost stop, with and without raises: the same handling, as fast, at the price the stop really had.
async function lostStop(trail: boolean, set?: (w: TrailRig) => void, pair = false) {
  const w = await trailRig({ trail, pair });
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  if (trail) {
    set?.(w);
    await w.prints("AAA", 101);
    assert.equal(w.sim.replaceLog.length, 1);
  } else await w.prints("AAA", 101);
  await w.go(21_000);
  const t0 = w.sim.simMs;
  w.sim.partialTakeProfitLive(id, 3, 120);
  await settle();
  await w.go(15_000);
  return { w, id, t0, at: w.sim.stopLog[0] ? w.sim.stopLog[0].at - t0 : w.sim.pairLog[0] ? w.sim.pairLog[0].at - t0 : null };
}
test("a partial take-profit after a raise: the remainder's fresh stop goes out as fast as without a raise, at the RAISED price; the exit pair too", async () => {
  const plain = await lostStop(false);
  assert.equal(plain.w.sim.stopLog[0]!.stopPrice, 99);
  for (const [name, set] of [["nested", undefined], ["both shown", (w: TrailRig) => void (w.sim.keepReplacedLegs = true)], ["hidden", (w: TrailRig) => void (w.sim.hideSuccessors = true)]] as const) {
    const x = await lostStop(true, set);
    assert.deepEqual(x.w.sim.stopLog.map((s) => [s.symbol, s.qty, s.stopPrice]), [["AAA", 7, 99.98]], name);
    assert.ok(x.at! <= plain.at!, `${name}: ${x.at} ms against ${plain.at}`);
    assert.equal(x.w.sim.oversellAttempts, 0);
    assert.deepEqual(x.w.alerts(), [], name);
    assert.equal(x.w.sim.sellLog.length, 0, name);
  }
  const p = await lostStop(true, undefined, true);
  assert.deepEqual(p.w.sim.pairLog.map((s) => [s.qty, s.stopPrice, s.takeProfitPrice]), [[7, 99.98, 120]]);
});

test("the guard: once the take-profit has filled part, the stop is never raised again that day, whatever the price; the pair on the rest is never raised either", async () => {
  const { w } = await lostStop(true, undefined, true);
  const n = w.sim.replaceLog.length;
  for (const p of [104, 108, 112]) await w.prints("AAA", p);
  await w.go(20_000);
  for (const p of [113, 114]) await w.prints("AAA", p);
  assert.equal(w.sim.replaceLog.length, n);
  assert.equal(w.sim.heldQty("AAA"), 7);
});

test("200, then rejected: the old stop is in force again, one refused row, trailing goes on a step higher and 10 s later; nothing sold; the late fill of the old stop is this position's exit", async () => {
  const { w, id } = await raised({}, (x) => void (x.sim.rejectReplaceAfterMs = 80));
  await w.go(1_000);
  const [row] = w.rows("stop_raise");
  assert.equal(row.outcome, "refused");
  assert.match(row.why, /rejected/);
  assert.equal(w.stopOf(id).stopPrice, 99);
  await w.prints("AAA", 101.1);
  assert.equal(w.sim.replaceLog.length, 1, "within 10 s of a refusal");
  await w.go(10_000);
  await w.prints("AAA", 101.1);
  assert.equal(w.sim.replaceLog.length, 1, "not a full step above the refused try");
  w.sim.rejectReplaceAfterMs = -1;
  await w.prints("AAA", 101.3);
  assert.equal(w.sim.replaceLog.length, 2);
  assert.equal(w.stopOf(id).stopPrice, 100.28);
  await w.go(12_000);
  quiet(w, "200 then rejected");
  // The old stop filled while a later raise was rejected: the summary's fills stay right (see trail-rules), and the entry closes.
  w.sim.triggerBracketStop(id, 100.2);
  await settle();
  await w.go(11_000);
  assert.equal(w.rows("stop_raise_ended")[0].exitedBy, "raised stop");
  quiet(w, "200 then rejected, then sold");
});

test("a late rejection while both exits then end one after the other is never read as both exits lost", async () => {
  const { w, id } = await raised({}, (x) => void (x.sim.rejectReplaceAfterMs = 80));
  await w.go(1_000);
  const e = w.entry(id);
  const tp = e.legs.find((l) => l.type === "limit")!;
  // Alpaca cancels the take-profit first as the old stop triggers; the stop's fill comes a second later.
  tp.status = "canceled";
  w.sim.onOrderEvent!("canceled", structuredClone(tp), w.sim.simMs);
  await settle();
  assert.equal(w.rows("exits_lost").length, 0);
  w.sim.triggerBracketStop(id, 98.95);
  await settle();
  await w.go(11_000);
  quiet(w, "rejected then stopped out");
});

test("refused outright (422): the old stop stays, one row each; after 3 refusals trailing ends for that position, kept over a restart", async () => {
  const { w, id } = await raised({}, (x) => void (x.sim.refuseReplaceIf = () => 422));
  let p = 101;
  for (let i = 0; i < 6; i++) {
    await w.go(10_500, 500);
    p += 0.5;
    await w.prints("AAA", p);
  }
  const rows = w.rows("stop_raise");
  assert.equal(rows.length, 3);
  assert.ok(rows.every((x) => x.outcome === "refused" && x.httpStatus === 422 && x.oldStop === 99));
  assert.equal(w.stopOf(id).stopPrice, 99);
  w.sim.refuseReplaceIf = null;
  await w.prints("AAA", p + 3);
  assert.equal(w.sim.replaceLog.length, 0, "ended for the day");
  await w.go(6_000);
  assert.equal((await w.store.getControl<any>(trailStateKey(D))).entries[id].ended, "3 raises refused");
  quiet(w, "refused");
  // A restart the same day: still ended.
  const v = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 5_000).toISOString() });
  await v.go(21_000);
  await v.prints("AAA", p + 6);
  await v.go(1_000);
  await v.prints("AAA", p + 7);
  assert.equal(w.sim.replaceLog.length, 0);
});

test("an unclear answer (no reply in 1 s) that happened: nothing more is sent until it is known; the live update settles it; the row says unclear", async () => {
  const { w, id } = await raised({}, (x) => void (x.sim.replaceAnswerMs = 5_000));
  assert.equal(w.rows("stop_raise").length, 0, "not known yet: Alpaca named no successor");
  await w.prints("AAA", 103);
  assert.equal(w.sim.replaceLog.length, 1, "nothing more is sent");
  await w.go(11_000);
  const [row] = w.rows("stop_raise");
  assert.deepEqual([row.outcome, row.unclear, row.settledBy], ["in force", true, "order list"]);
  assert.equal(w.stopOf(id).stopPrice, 99.98);
  quiet(w, "unclear");
});

test("an unclear answer with the live updates silent: the higher stop is assumed, at most one lookup, then what Alpaca says (both ways)", async () => {
  for (const happened of [true, false]) {
    const w = await trailRig();
    const id = await w.hold("AAA", 10, 100);
    await w.go(11_000);
    const real = w.sim.onOrderEvent!;
    w.sim.onOrderEvent = (e, o, t) => (o.side === "sell" && e === "replaced" ? undefined : real(e, o, t));
    if (happened) (w.sim.replaceAnswerMs = 5_000), (w.sim.pendingReplaceMs = 1); // (in this mode Alpaca's record names the successor)
    else w.sim.refuseReplaceIf = () => 503;
    w.sim.freeze();
    let looks = 0;
    const get = w.sim.getOrderById.bind(w.sim);
    (w.sim as any).getOrderById = async (x: string) => (looks++, get(x));
    await w.prints("AAA", 101);
    const trail = w.r.worker.trail;
    assert.equal(trail.stopPriceFor(id), 99.98, "the higher of the two");
    for (const p of [102, 103]) await w.prints("AAA", p);
    assert.equal(w.sim.replaceLog.length, happened ? 1 : 0, "nothing more is sent");
    await w.go(12_000, 500);
    w.sim.replaceAnswerMs = 0;
    w.sim.refuseReplaceIf = null;
    assert.equal(looks, 1, "one lookup");
    const [row] = w.rows("stop_raise");
    assert.deepEqual([row.outcome, row.unclear, row.lookedUp], [happened ? "in force" : "refused", true, true]);
    assert.equal(trail.stopPriceFor(id), happened ? 99.98 : null);
    w.sim.thaw();
    await w.go(12_000, 500);
    quiet(w, `unclear, happened ${happened}`);
    const end = w.rows("stop_raise").length;
    assert.ok(end >= 1);
  }
});

test("caps: at most 12 raises a minute and 3 in 5 s, one in flight in the whole account; the rest dropped, counted by reason, never queued", async () => {
  const w = await trailRig();
  const syms = ["AAA", "BBB", "CCC", "DDD", "EEE", "FFF"];
  for (const s of syms) await w.hold(s, 1, 100);
  await w.go(11_000);
  let p = 101;
  const t0 = w.sim.simMs;
  for (let i = 0; i < 60; i++) {
    p += 0.3;
    for (const s of syms) await w.print(s, p);
    await w.go(1_000, 500);
  }
  const at = w.sim.replaceLog.map((x) => x.at - t0);
  for (const a of at) {
    assert.ok(at.filter((x) => x >= a && x < a + 60_000).length <= 12, "12 in any minute");
    assert.ok(at.filter((x) => x >= a && x < a + 5_000).length <= 3, "3 in any 5 s");
  }
  assert.ok(at.length >= 11, `${at.length} sent`);
  const stats = w.r.store.events.filter((e) => e.event === "governor_stats" && (e.data as any).stopRaises).map((e) => (e.data as any).stopRaises.heldBack);
  const reasons = new Set(stats.flatMap((h) => Object.keys(h)));
  assert.ok(reasons.has("12 a minute") && reasons.has("3 in 5 s"), [...reasons].join());
  quiet(w, "caps");
});

test("Alpaca's remaining under 100, dropped at once; the shared safety budget, full or not, neither holds a raise back nor counts it, and entries do not give way", async () => {
  const w = await trailRig();
  await w.hold("AAA", 10, 100);
  await w.go(11_000);
  w.sim.tokens = 103;
  await w.r.broker.getAccount(); // the governor hears 102
  w.r.governor.observe({ path: "/v2/account", status: 200, limit: 200, remaining: 99, reset: null });
  await w.print("AAA", 101);
  await w.print("AAA", 101);
  assert.equal(w.sim.replaceLog.length, 0);
  w.r.governor.observe({ path: "/v2/account", status: 200, limit: 200, remaining: 180, reset: null });
  // Counted apart: the shared budget full of safety work neither holds a raise back nor hears of it.
  const p2 = w.r.worker.budget.tryReserve("P2", 38, { label: "test", fiveSec: false });
  const p1 = w.r.worker.budget.tryReserve("P1", 35, { label: "test", fiveSec: false });
  assert.ok("end" in p2 && "end" in p1);
  const use = w.r.worker.budget.inUse();
  const before = w.sim.requests;
  await w.print("AAA", 101);
  assert.equal(w.sim.replaceLog.length, 1);
  assert.equal(w.sim.requests - before, 4);
  assert.deepEqual(w.r.worker.budget.inUse(), use);
  assert.equal(w.r.worker.budget.givingWay(), false);
  // Paging fix (Michael's paging rule of 2026-12-15; his answer of entry 195: a raise is counted as 4): all four of its requests (the open
  // orders in two pages, the positions, the replace) are counted under its own tag (3 when written, at one page).
  assert.equal(w.r.worker.budget.takeMinute().sent.raise, 4, "counted under their own tag");
  assert.equal("raise" in w.r.worker.budget.takeMinute().sent, false, "and only in a minute that had one");
  (p1 as any).end(), (p2 as any).end();
});

test("a position only partly held, a second position on the symbol, a take-profit not shown open: never raised", async () => {
  const w = await trailRig();
  await w.hold("AAA", 10, 100);
  await w.go(11_000);
  (w.sim as any).positionsMap.set("AAA", { qty: 9, avg: 100 });
  await w.prints("AAA", 101);
  assert.equal(w.sim.replaceLog.length, 0, "9 held of 10");
  (w.sim as any).positionsMap.set("AAA", { qty: 12, avg: 100 });
  await w.go(60_500, 1_000);
  await w.prints("AAA", 101);
  assert.equal(w.sim.replaceLog.length, 0, "12 held");
  (w.sim as any).positionsMap.set("AAA", { qty: 10, avg: 100 });
  const tp = w.entry(w.sim.orders[0]!.clientOrderId).legs.find((l) => l.type === "limit")!;
  const was = tp.status;
  tp.status = "pending_cancel";
  await w.go(60_500, 1_000);
  await w.prints("AAA", 101);
  assert.equal(w.sim.replaceLog.length, 0);
  tp.status = was;
  await w.go(60_500, 1_000);
  await w.prints("AAA", 101);
  assert.equal(w.sim.replaceLog.length, 1);
});

test("a dropped try that asked Alpaca something waits 10 s, doubling to a minute, before that position is tried again", async () => {
  const w = await trailRig();
  await w.hold("AAA", 10, 100);
  await w.go(11_000);
  (w.sim as any).positionsMap.set("AAA", { qty: 9, avg: 100 });
  let reads = 0;
  const lp = w.sim.listOrdersPaged.bind(w.sim);
  (w.sim as any).listOrdersPaged = async (st: any, a: any, p: any) => (st === "open" ? reads++ : 0, lp(st, a, p));
  for (let i = 0; i < 120; i++) {
    await w.prints("AAA", 101);
    await w.go(900, 900);
  }
  assert.ok(reads >= 3 && reads <= 6, `${reads} tries in two minutes`);
});

test("an entry not sent uncapped is never trailed while the capped switch is off; with the switch on it is, up to the take-profit's gap", async () => {
  const run = async () => {
    const w = await trailRig();
    const id = await w.hold("AAA", 10, 100, { take: 102 });
    await w.go(11_000);
    for (const p of [101, 101.3, 101.6, 101.9]) {
      await w.prints("AAA", p);
      await w.go(5_000, 500);
    }
    return { w, id };
  };
  const off = await run();
  assert.equal(off.w.sim.replaceLog.length, 0);
  TRAIL_CAPPED.on = true;
  try {
    const on = await run();
    assert.ok(on.w.sim.replaceLog.length >= 3);
    assert.ok(on.w.stopOf(on.id).stopPrice! <= 102 - 0.505);
    quiet(on.w, "capped");
  } finally {
    TRAIL_CAPPED.on = false;
  }
});

test("`trail off`: no more raises; the raised stop stays; `trail on` again goes on from it", async () => {
  const { w, id } = await raised();
  w.r.ownerSays("trail off", new Date(w.sim.simMs).toISOString());
  await w.go(6_000);
  await w.prints("AAA", 103);
  assert.equal(w.sim.replaceLog.length, 1);
  assert.equal(w.stopOf(id).stopPrice, 99.98);
  w.sim.hideSuccessors = true; // and the raised stop is still read right with trailing off
  await w.go(21_000, 1_000);
  w.r.ownerSays("trail on uncapped", new Date(w.sim.simMs).toISOString());
  await w.go(6_000);
  await w.prints("AAA", 103);
  assert.equal(w.sim.replaceLog.length, 2, "an entry of the first span is still uncapped");
  quiet(w, "off and on");
});

test("the stop flag on (any reason), or unreadable: no raise", async () => {
  const { w } = await raised();
  await w.store.setControl(CONTROL_STOP, { on: true, at: "x", reason: "owner command (stop)" });
  await w.prints("AAA", 103);
  assert.equal(w.sim.replaceLog.length, 1);
  await w.store.setControl(CONTROL_STOP, { on: false, at: "x", reason: "" });
  await w.prints("AAA", 103);
  assert.equal(w.sim.replaceLog.length, 1, "asked again only 5 s later");
  await w.go(5_000);
  await w.prints("AAA", 103);
  assert.equal(w.sim.replaceLog.length, 2, "after `resume` trailing goes on");
  const get = w.store.getControl.bind(w.store);
  (w.store as any).getControl = async (k: string) => {
    if (k === CONTROL_STOP) throw new Error("down");
    return get(k);
  };
  await w.prints("AAA", 104);
  assert.equal(w.sim.replaceLog.length, 2);
  let asked = 0;
  (w.store as any).getControl = async (k: string) => {
    if (k === CONTROL_STOP) asked++, (() => { throw new Error("down"); })();
    return get(k);
  };
  const trailAsks = () => w.events.length; // (the worker's own reads of the flag are counted too)
  void trailAsks;
  asked = 0;
  for (let i = 0; i < 4; i++) await w.prints("AAA", 104);
  assert.ok(asked <= 1, `not one read a print: ${asked}`);
  (w.store as any).getControl = get;
  await w.go(11_000, 500);
  await w.prints("AAA", 104);
  assert.equal(w.sim.replaceLog.length, 3);
});

test("close-outs: no raise from 10 s before the 10:30 mid-day close-out until it has finished, and none from 10 s before the regular one", async () => {
  const w = await trailRig();
  await w.hold("AAA", 10, 100);
  await w.go(11_000);
  w.r.setNow("16:29:49");
  await w.r.worker.tick();
  await settle();
  await w.go(250);
  await w.prints("AAA", 101);
  assert.equal(w.sim.replaceLog.length, 1, "10:29:50 less a moment: allowed");
  w.r.setNow("16:29:50.100".length ? "2026-11-02T16:29:50.100Z" : "");
  await settle();
  await w.prints("AAA", 103);
  assert.equal(w.sim.replaceLog.length, 1, "inside the 10 s");
  const v = await trailRig({ midday: false });
  await v.hold("AAA", 10, 100);
  await v.go(11_000);
  v.r.setNow("20:54:40");
  await v.r.worker.tick();
  await settle();
  await v.go(5_250);
  await v.prints("AAA", 101);
  const n = v.sim.replaceLog.length;
  assert.equal(n, 1, "10 s before 2:55 and a little earlier: allowed");
  v.r.setNow("2026-11-02T20:54:50.200Z");
  await settle();
  await v.prints("AAA", 103);
  assert.equal(v.sim.replaceLog.length, 1);
});

// Since P-all (Michael's item 1 of 2026-12-08) the move's price is the floor, the RAISED stop plus 2 cents (100.99; option P gave the bid less
// 1 cent, 101.99).
test("a close-out after a raise: the take-profit is moved from 20% away to the floor (since P-all; the bid less 1 cent before) against the RAISED stop; sold with its stop on", async () => {
  const { w, id } = await raised();
  await w.prints("AAA", 102); // the stop at 100.97
  w.r.setNow("2026-11-02T16:29:59.900Z");
  await w.r.worker.tick();
  await settle();
  await w.go(8_000, 100);
  const [m] = w.rows("take_profit_moved");
  assert.deepEqual([m.symbol, m.oldLimit, m.limit, m.stopPrice, m.accepted], ["AAA", 120, 100.99, 100.97, true]);
  assert.deepEqual([m.priceFrom, m.floor, m.floorWhy], ["floor", 100.99, "fresh_bid"]);
  assert.equal(w.sim.heldQty("AAA"), 0);
  assert.equal(w.sim.sellLog.length, 0, "no market sale");
  assert.equal(w.rows("stop_raise_wait").length, 0);
  await w.go(12_000);
  assert.equal(w.rows("stop_raise_ended")[0].exitedBy, "moved take-profit");
  assert.equal(w.entry(id).legs.find((l) => l.type === "stop")!.status, "canceled");
});

test("`flatten` while a raise's replace is pending at Alpaca: it waits at most 1 s, the wait is stored, no cancel is refused, flat", async () => {
  const { w } = await raised({}, (x) => void (x.sim.pendingReplaceMs = 600));
  assert.equal(w.stopOf(w.sim.orders[0]!.clientOrderId).status, "pending_replace");
  w.r.ownerSays("flatten", new Date(w.sim.simMs).toISOString());
  const t0 = w.sim.simMs;
  await w.at(new Date(w.sim.simMs + 1).toISOString());
  await w.go(15_000, 250);
  const waits = w.rows("stop_raise_wait");
  assert.equal(waits.length, 1);
  assert.ok(waits[0].waitedMs > 0 && waits[0].waitedMs <= 1_000 && waits[0].settled === true, JSON.stringify(waits[0]));
  assert.equal(w.sim.cancelsRefusedPendingReplace, 0);
  assert.equal(w.sim.heldQty("AAA"), 0);
  assert.equal(w.sim.oversellAttempts, 0);
  assert.ok(w.sim.simMs - t0 < 20_000);
});

test("a raise still pending after the 1 s: the sale goes on, its new stop is cancelled by name, flat", async () => {
  const { w } = await raised({ quotes: false }, (x) => void (x.sim.pendingReplaceMs = 1_800));
  w.r.ownerSays("flatten", new Date(w.sim.simMs).toISOString());
  const cancels: string[] = [];
  const c = w.sim.cancelOrder.bind(w.sim);
  (w.sim as any).cancelOrder = async (id: string) => (cancels.push(id), c(id));
  await w.at(new Date(w.sim.simMs + 1).toISOString());
  await w.go(40_000, 250);
  const [wait] = w.rows("stop_raise_wait");
  assert.deepEqual([wait.settled, wait.waitedMs >= 1_000 && wait.waitedMs <= 1_050], [false, true]);
  assert.ok(cancels.includes(w.sim.replaceLog[0]!.newId), "the new stop named");
  assert.equal(w.sim.heldQty("AAA"), 0, "flat");
  assert.equal(w.sim.oversellAttempts, 0);
});

test("a sale asked while a raise only reads: the raise is dropped at once, nothing is replaced, the sale waits for nothing", async () => {
  const w = await trailRig();
  await w.hold("AAA", 10, 100);
  await w.go(11_000);
  let release: () => void = () => undefined;
  const lp = w.sim.listOrdersPaged.bind(w.sim);
  let first = true;
  (w.sim as any).listOrdersPaged = async (st: any, a: any, p: any) => {
    if (st === "open" && first) {
      first = false;
      await new Promise<void>((r) => (release = r));
    }
    return lp(st, a, p);
  };
  await w.prints("AAA", 101);
  const gate = w.r.worker.trail["d"].gate();
  const t0 = w.sim.simMs;
  const sale = (w.r.worker as any).liquidator.flatten({ reason: "flatten command", tradeDate: D });
  const r = await Promise.race([sale, new Promise((res) => setTimeout(() => res("stuck"), 2_000))]);
  assert.notEqual(r, "stuck", "the sale does not wait for the raise's reads");
  release();
  await settle();
  assert.equal(w.sim.replaceLog.filter((x) => x.change.stopPrice !== undefined).length, 0, "no raise");
  assert.equal(w.rows("stop_raise_wait").length, 0);
  assert.equal(w.rows("stop_raise").length, 0);
  assert.ok(gate);
  assert.ok(w.sim.simMs - t0 < 30_000);
});

test("a remainder's sale that meets a raise in flight on its own symbol waits for it once (at most 1 s, stored); another symbol's does not wait", async () => {
  for (const same of [true, false]) {
    const w = await trailRig();
    const a = await w.hold("AAA", 10, 100);
    const b = await w.hold("BBB", 10, 100);
    await w.go(11_000);
    w.sim.pendingReplaceMs = 400;
    await w.prints("AAA", 101);
    assert.equal(w.sim.replaceLog.length, 1);
    const t0 = w.sim.simMs;
    w.sim.partialTakeProfitLive(same ? a : b, 3, 120);
    await settle();
    await w.go(12_000);
    const waits = w.rows("stop_raise_wait");
    assert.equal(waits.length, same ? 1 : 0, JSON.stringify(waits));
    if (same) assert.ok(waits[0].waitedMs <= 1_000);
    assert.equal(w.sim.stopLog.length, 1, "the fresh stop");
    assert.ok(w.sim.stopLog[0]!.at - t0 < 4_000, `${w.sim.stopLog[0]!.at - t0}`);
    assert.equal(w.sim.oversellAttempts, 0);
    assert.deepEqual(w.alerts(), []);
  }
});

test("the old stop really cancelled while a raise is in flight (a partial take-profit beats it): told on at once, the fresh stop goes out, at the old price when the raise never took", async () => {
  const w = await trailRig();
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  w.sim.pendingReplaceMs = 300;
  await w.prints("AAA", 101);
  w.sim.partialTakeProfitLive(id, 3, 120); // the stop, pending_replace, is cancelled; the replacement is then rejected
  await settle();
  await w.go(15_000);
  assert.equal(w.rows("stop_raise")[0].outcome, "refused");
  assert.deepEqual(w.sim.stopLog.map((s) => [s.qty, s.stopPrice]), [[7, 99]]);
  assert.deepEqual(w.alerts(), []);
  assert.equal(w.sim.oversellAttempts, 0);
});

test("a restart: the stop is read from the order list (its id and price), raises go on from it, and a close-out move is priced over it", async () => {
  for (const both of [false, true]) {
    const { w, id } = await raised({}, (x) => void (x.sim.keepReplacedLegs = both));
    const v = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 5_000).toISOString() });
    await v.go(11_000);
    await v.prints("AAA", 102);
    await v.go(1_000);
    await v.prints("AAA", 102);
    assert.equal(w.sim.replaceLog.length, 2);
    assert.equal(w.stopOf(id).stopPrice, 100.97);
    v.r.setNow("2026-11-02T16:29:59.900Z");
    await v.r.worker.tick();
    await settle();
    await v.go(8_000, 100);
    assert.equal(v.rows("take_profit_moved")[0].stopPrice, 100.97);
    assert.equal(w.sim.heldQty("AAA"), 0);
    assert.equal(w.sim.sellLog.length, 0);
  }
});

test("the live updates drop: no raise until the sync has seen the position whole again; a list that hides the successor is then settled by one lookup before any sale, and nothing is sold", async () => {
  const { w } = await raised({}, (x) => void (x.sim.hideSuccessors = true));
  await w.setLive(false);
  await w.prints("AAA", 103);
  assert.equal(w.sim.replaceLog.length, 1, "not while they are down");
  await w.go(22_000, 1_000);
  quiet2(w);
  await w.setLive(true);
  await w.prints("AAA", 103);
  await w.go(21_000, 1_000);
  quiet2(w);
  assert.equal(w.sim.heldQty("AAA"), 10);
  function quiet2(x: TrailRig) {
    assert.equal(x.sim.sellLog.length + x.sim.stopLog.length + x.sim.pairLog.length, 0);
    assert.deepEqual(x.alerts(), []);
  }
});

test("the live updates drop and the raised stop is REALLY lost meanwhile: found by the sync and protected, as without a raise", async () => {
  for (const hide of [false, true]) {
    const { w, id } = await raised({}, (x) => void (x.sim.hideSuccessors = hide));
    await w.setLive(false);
    w.sim.partialTakeProfitLive(id, 3, 120);
    await w.go(25_000, 500);
    assert.deepEqual(w.sim.stopLog.map((s) => [s.qty, s.stopPrice]), [[7, 99.98]], `hide ${hide}`);
    assert.equal(w.sim.oversellAttempts, 0);
  }
});

test("a raised stop cancelled by someone else (both legs then): found and sold as today's missing exit", async () => {
  const { w, id } = await raised();
  const e = w.entry(id);
  for (const l of e.legs) {
    l.status = "canceled";
    l.canceledAt = l.updatedAt = new Date(w.sim.simMs).toISOString();
    w.sim.onOrderEvent!("canceled", structuredClone(l), w.sim.simMs);
  }
  await settle();
  await w.go(10_000);
  assert.deepEqual(w.sim.sellLog.map((s) => s.qty), [10]);
  assert.equal(w.rows("exits_lost").length, 1);
});

test("an older print arriving late never counts among the last two", async () => {
  const w = await trailRig();
  await w.hold("AAA", 10, 100);
  await w.go(11_000);
  await w.print("AAA", 101);
  const t = new Date(w.sim.simMs - 3_000).toISOString();
  w.r.worker["onTrade"]({ symbol: "AAA", price: 101, size: 1, time: t });
  await settle();
  assert.equal(w.sim.replaceLog.length, 0);
});

// Alpaca shows the replacement working for a moment, and rejects it after all.
test("a raise counted in force and then rejected after all: the old stop is in force again; a later real loss of it is handled as today, at its own price", async () => {
  for (const how of ["live", "list"] as const) {
    const w = await trailRig();
    const id = await w.hold("AAA", 10, 100);
    await w.go(11_000);
    w.sim.pendingReplaceMs = 1; // the successor is named
    await w.prints("AAA", 101);
    await w.go(100, 100);
    assert.equal(w.rows("stop_raise")[0].outcome, "in force");
    const e = w.entry(id);
    const nu = e.legs.find((l) => l.type === "stop")!;
    const old = { ...structuredClone(nu), id: w.sim.replaceLog[0]!.id, replaces: null, stopPrice: 99, status: "held", clientOrderId: "alpaca-old" };
    e.legs = [e.legs.find((l) => l.type === "limit")!, old, { ...nu, status: "rejected" }];
    if (how === "live") {
      w.sim.onOrderEvent!("rejected", { ...structuredClone(nu), status: "rejected" }, w.sim.simMs);
      await settle();
    } else await w.go(11_000);
    assert.equal(w.rows("stop_raise_reverted").length, 1, how);
    assert.equal(w.r.worker.trail.position(id)!.stopPrice, 99);
    await w.go(25_000, 1_000);
    quiet(w, `reverted (${how})`);
    w.sim.partialTakeProfitLive(id, 3, 120);
    await settle();
    await w.go(10_000);
    assert.deepEqual(w.sim.stopLog.map((s) => [s.qty, s.stopPrice]), [[7, 99]], how);
    assert.deepEqual(w.alerts(), []);
  }
});

test("a list from before the rejection, showing the replacement accepted, never brings a rejected raise back", async () => {
  const w = await trailRig();
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  w.sim.rejectReplaceAfterMs = 50;
  await w.prints("AAA", 101);
  const e = w.entry(id);
  const nuId = w.sim.replaceLog[0]!.newId;
  const stop = e.legs.find((l) => l.type === "stop")!;
  e.legs.push({ ...structuredClone(stop), id: nuId, replaces: stop.id, stopPrice: 99.98, status: "accepted", clientOrderId: "cyrus-t-x" });
  w.sim.freeze();
  e.legs.pop();
  await w.go(200, 50);
  assert.equal(w.rows("stop_raise")[0].outcome, "refused");
  await w.go(25_000, 1_000);
  assert.equal(w.r.worker.trail.position(id)!.stopId, stop.id);
  assert.equal(w.rows("stop_raise_late").length, 0);
  w.sim.thaw();
  w.sim.partialTakeProfitLive(id, 3, 120);
  await settle();
  await w.go(10_000);
  assert.deepEqual(w.sim.stopLog.map((s) => [s.qty, s.stopPrice]), [[7, 99]]);
});

test("a raise taken for refused (its lookup lagged) that Alpaca shows in force after all: adopted, priced at the higher stop, its loss handled as the raised stop's", async () => {
  for (const how of ["live", "list"] as const) {
    const w = await trailRig();
    const id = await w.hold("AAA", 10, 100);
    await w.go(11_000);
    const real = w.sim.onOrderEvent!;
    let mute = true;
    w.sim.onOrderEvent = (ev, o, t) => (mute && o.side === "sell" ? undefined : real(ev, o, t));
    w.sim.pendingReplaceMs = 1;
    const before = structuredClone(w.stopOf(id));
    const get = w.sim.getOrderById.bind(w.sim);
    (w.sim as any).getOrderById = async (x: string) => (x === before.id ? before : get(x));
    w.sim.freeze();
    await w.prints("AAA", 101);
    await w.go(9_000, 500);
    assert.equal(w.rows("stop_raise")[0].outcome, "refused", how);
    mute = false;
    if (how === "list") w.sim.thaw();
    else {
      w.sim.onOrderEvent!("new", structuredClone(w.stopOf(id)), w.sim.simMs);
      await settle();
    }
    await w.go(11_000);
    assert.equal(w.rows("stop_raise_late").length, 1, how);
    assert.equal(w.r.worker.trail.stopPriceFor(id), 99.98);
    await w.go(15_000, 1_000);
    quiet(w, how);
    w.sim.thaw();
    w.sim.partialTakeProfitLive(id, 3, 120);
    await settle();
    await w.go(10_000);
    assert.deepEqual(w.sim.stopLog.map((s) => [s.qty, s.stopPrice]), [[7, 99.98]]);
  }
});

test("the old stop's cancel reported while a raise is not settled is told on after 1 s at the latest", async () => {
  const w = await trailRig();
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  w.sim.refuseReplaceIf = () => 503; // unclear: nobody knows
  await w.prints("AAA", 101);
  const st = w.stopOf(id);
  const t0 = w.sim.simMs;
  for (const l of w.entry(id).legs) {
    l.status = "canceled";
    l.canceledAt = l.updatedAt = new Date(w.sim.simMs).toISOString();
    w.sim.onOrderEvent!("canceled", structuredClone(l), w.sim.simMs);
  }
  await settle();
  await w.go(6_000, 100);
  assert.ok(st);
  assert.deepEqual(w.sim.sellLog.map((s) => s.qty), [10]);
  // The 1 s the report was held, then today's own handling (its half-second pause, at most a look later).
  assert.ok(w.sim.sellLog[0]!.at - t0 <= 1_700, `${w.sim.sellLog[0]!.at - t0} ms`);
  const held = w.rows("stop_raise_wait").filter((r) => r.where === "cancel report");
  assert.ok(held.length >= 1 && held.every((r) => r.waitedMs <= 1_000 && r.totalMs <= 1_000), JSON.stringify(held));
});

test("a raise whose outcome is not known for a while: no other raise of that position (one row, `not known`, after a minute; trailing ends for it)", async () => {
  const w = await trailRig();
  await w.hold("AAA", 10, 100);
  await w.go(11_000);
  const real = w.sim.onOrderEvent!;
  w.sim.onOrderEvent = (e, o, t) => (o.side === "sell" ? undefined : real(e, o, t));
  let looks = 0;
  (w.sim as any).getOrderById = async () => (looks++, null);
  w.sim.freeze();
  w.sim.refuseReplaceIf = () => 503;
  await w.prints("AAA", 101);
  w.sim.refuseReplaceIf = null;
  for (let i = 0; i < 20; i++) {
    await w.go(4_000, 1_000);
    await w.prints("AAA", 102 + i / 2);
  }
  assert.equal(w.sim.replaceLog.length, 0);
  assert.equal(looks, 1);
  const rows = w.rows("stop_raise");
  assert.deepEqual(rows.map((r) => r.outcome), ["not known"]);
  quiet(w, "not known");
});

test("live updates not connected (any status but live): no raise; after a reconnect none until a sync has seen the position whole", async () => {
  const w = await trailRig();
  await w.hold("AAA", 10, 100);
  await w.go(11_000);
  await w.r.orderStreamStatus("auth_failed");
  await w.prints("AAA", 101);
  assert.equal(w.sim.replaceLog.length, 0);
  await w.setLive(false);
  const lp = w.sim.listOrdersPaged.bind(w.sim);
  (w.sim as any).listOrdersPaged = async (st: any, a: any, p: any) => {
    if (st === "all") throw new Error("list failed (test)");
    return lp(st, a, p);
  };
  await w.setLive(true);
  await w.prints("AAA", 101);
  assert.equal(w.sim.replaceLog.length, 0, "not seen since");
  (w.sim as any).listOrdersPaged = lp;
  await w.go(30_000, 500);
  await w.prints("AAA", 101);
  assert.equal(w.sim.replaceLog.length, 1);
});

test("the new stop's first live update is its cancel (a partial take-profit at that moment): the raise counts, the remainder is protected at the raised price, no further raise", async () => {
  const w = await trailRig();
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  const real = w.sim.onOrderEvent!;
  w.sim.onOrderEvent = (ev, o, t2) => (ev === "replaced" ? undefined : real(ev, o, t2));
  await w.prints("AAA", 101);
  assert.equal(w.rows("stop_raise").length, 0, "nothing confirmed it yet");
  w.sim.partialTakeProfitLive(id, 3, 120);
  await settle();
  await w.go(10_000);
  assert.equal(w.rows("stop_raise")[0].outcome, "in force");
  assert.deepEqual(w.sim.stopLog.map((s) => [s.qty, s.stopPrice]), [[7, 99.98]]);
  await w.prints("AAA", 105);
  assert.equal(w.sim.replaceLog.length, 1);
  assert.deepEqual(w.alerts(), []);
});

test("an update about a stop a raise replaced (Alpaca reporting it cancelled, later), or about a rejected replacement, never counts as an exit that ended", async () => {
  for (const rejected of [false, true]) {
    const { w, id } = await raised({}, (x) => void (x.sim.rejectReplaceAfterMs = rejected ? 50 : -1));
    await w.go(1_000, 100);
    const st = w.stopOf(id);
    const other = rejected ? { ...structuredClone(st), id: w.sim.replaceLog[0]!.newId, replaces: null } : { ...structuredClone(st), id: w.sim.replaceLog[0]!.id, replaces: null };
    w.sim.onOrderEvent!("canceled", { ...other, status: "canceled" }, w.sim.simMs);
    await settle();
    const tp = w.entry(id).legs.find((l) => l.type === "limit")!;
    tp.status = "canceled"; // the stop triggers: Alpaca cancels the take-profit first, the fill comes later
    w.sim.onOrderEvent!("canceled", structuredClone(tp), w.sim.simMs);
    await settle();
    assert.equal(w.rows("exits_lost").length, 0, `rejected ${rejected}`);
    w.sim.triggerBracketStop(id, 99);
    await settle();
    await w.go(11_000);
    quiet(w, `rejected ${rejected}`);
  }
});

test("the old stop and the take-profit really cancelled while a raise is pending, the replacement then rejected: told on at the rejection, not later", async () => {
  const w = await trailRig();
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  w.sim.pendingReplaceMs = 300;
  await w.prints("AAA", 101);
  const t0 = w.sim.simMs;
  for (const l of w.entry(id).legs) {
    l.status = "canceled";
    l.canceledAt = l.updatedAt = new Date(w.sim.simMs).toISOString();
    w.sim.onOrderEvent!("canceled", structuredClone(l), w.sim.simMs);
  }
  await settle();
  assert.equal(w.rows("exits_lost").length, 0, "not yet: the raise is pending");
  await w.go(5_000, 50);
  const lost = w.events.find((e) => e.event === "exits_lost")!;
  assert.ok(lost.at - t0 <= 350, `${lost.at - t0} ms`);
  assert.deepEqual(w.sim.sellLog.map((s) => s.qty), [10]);
});

test("a stop that has started to fill is never raised, even when the positions read lags", async () => {
  const { w, id } = await raised();
  const st = w.stopOf(id);
  await w.sim.freezePositions();
  st.filledQty = 4;
  w.sim.onOrderEvent!("partial_fill", { ...structuredClone(st), status: "partially_filled" }, w.sim.simMs);
  await settle();
  await w.prints("AAA", 104);
  assert.equal(w.sim.replaceLog.length, 1);
});

test("view: a rejected replacement is left out of the entry's legs, whatever it names", async () => {
  const { w, id } = await raised({}, (x) => void (x.sim.rejectReplaceAfterMs = 50));
  await w.go(1_000, 100);
  const e = structuredClone(w.entry(id));
  e.legs = [{ ...structuredClone(w.stopOf(id)), id: w.sim.replaceLog[0]!.newId, status: "rejected", replaces: null }, ...e.legs];
  assert.deepEqual(w.r.worker.trail.view(e).legs.filter((l) => l.type === "stop").map((l) => l.status), ["held"]);
});

test("a raise that settles between the sync's look and the sale's own lookup: the lookup's copy is read with it, nothing is sold or cancelled", async () => {
  const w = await trailRig();
  await w.hold("AAA", 10, 100);
  await w.go(11_000);
  const real = w.sim.onOrderEvent!;
  const kept: any[] = [];
  let mute = true;
  w.sim.onOrderEvent = (ev, o, t2) => (mute && o.side === "sell" ? void kept.push([ev, o, t2]) : real(ev, o, t2));
  w.sim.hideSuccessors = true;
  w.sim.replaceAnswerMs = 5_000; // the answer never comes
  const get = w.sim.getOrderById.bind(w.sim);
  const oldStop = w.stopOf(w.sim.orders[0]!.clientOrderId).id;
  (w.sim as any).getOrderById = async (x: string) => (x === oldStop ? null : get(x));
  // Alpaca's list does not name the successor.
  const lp = w.sim.listOrdersPaged.bind(w.sim);
  (w.sim as any).listOrdersPaged = async (st: any, a: any, p: any) => {
    const r = await lp(st, a, p);
    for (const o of r.orders) for (const l of o.legs) delete l.replacedBy;
    return r;
  };
  const find = w.sim.findOrderByClientId.bind(w.sim);
  let asked = 0;
  (w.sim as any).findOrderByClientId = async (x: string) => {
    asked++;
    mute = false;
    for (const k of kept.splice(0)) real(k[0], k[1], k[2]);
    return find(x);
  };
  let cancels = 0;
  const c = w.sim.cancelOrder.bind(w.sim);
  (w.sim as any).cancelOrder = async (x: string) => (cancels++, c(x));
  await w.prints("AAA", 101);
  w.sim.replaceAnswerMs = 0;
  await w.go(12_000, 500);
  assert.ok(asked >= 1, "the sync looked at it as bare");
  assert.equal(cancels, 0);
  assert.equal(w.sim.sellLog.length + w.sim.stopLog.length, 0);
  assert.equal(w.rows("stop_raise")[0].outcome, "in force");
  (w.sim as any).getOrderById = get;
  assert.deepEqual(w.alerts(), []);
});

test("a raised stop listed on its own, and by a stale list still working after it was cancelled: never a sale that keeps the check away, never undoes the news; the remainder is protected", async () => {
  const { w, id } = await raised({}, (x) => void (x.sim.hideSuccessors = true));
  await w.go(11_000, 1_000);
  const stale = structuredClone(w.stopOf(id));
  const lp = w.sim.listOrdersPaged.bind(w.sim);
  (w.sim as any).listOrdersPaged = async (st: any, a: any, p: any) => {
    const r = await lp(st, a, p);
    if (st === "all") r.orders.push(structuredClone(stale));
    return r;
  };
  await w.go(11_000, 1_000);
  quiet(w, "listed on its own");
  const t0 = w.sim.simMs;
  w.sim.partialTakeProfitLive(id, 3, 120);
  await settle();
  await w.go(10_000);
  assert.deepEqual(w.sim.stopLog.map((s) => [s.qty, s.stopPrice]), [[7, 99.98]]);
  assert.ok(w.sim.stopLog[0]!.at - t0 <= 1_000, `no raise in flight: today's own time, ${w.sim.stopLog[0]!.at - t0}`);
});

test("no raise of any position while any sale runs or waits its turn (one entry's own sale of another stock too)", async () => {
  const w = await trailRig();
  await w.hold("AAA", 10, 100);
  await w.go(11_000);
  const liq = (w.r.worker as any).liquidator;
  let end: () => void = () => undefined;
  const running = new Promise<void>((r) => (end = r));
  liq.chain = running; // a sale ahead in the queue
  const sale = liq.flatten({ reason: "protective stop not confirmed", tradeDate: D, only: ["BBB"], ownEntryOnly: { maxQty: { BBB: 1 } } });
  await w.prints("AAA", 101);
  assert.equal(w.sim.replaceLog.length, 0);
  end();
  await sale;
  await w.prints("AAA", 101);
  assert.equal(w.sim.replaceLog.length, 1);
});

test("a close-out with a raise whose outcome is not known: the move is priced over the HIGHER of the two stops", async () => {
  const w = await trailRig();
  await w.hold("AAA", 10, 100);
  await w.go(11_000);
  w.r.setNow("2026-11-02T16:29:35.000Z");
  await w.r.worker.tick();
  await settle();
  const real = w.sim.onOrderEvent!;
  w.sim.onOrderEvent = (e, o, t2) => (o.side === "sell" && e !== "fill" ? undefined : real(e, o, t2));
  (w.sim as any).getOrderById = async () => null;
  w.sim.refuseReplaceIf = (_id, ch) => (ch.stopPrice !== undefined ? 503 : null);
  await w.prints("AAA", 101);
  await w.go(40_000, 250);
  assert.equal(w.rows("take_profit_moved")[0].stopPrice, 99.98);
  assert.equal(w.sim.heldQty("AAA"), 0);
});

test("a restart right before a close-out, no order list read yet: the stored original stop is not trusted on a day trailing was used; the position is sold today's way", async () => {
  const { w } = await raised();
  const lp = w.sim.listOrdersPaged.bind(w.sim);
  (w.sim as any).listOrdersPaged = async (st: any, a: any, p: any) => {
    if (st === "all") throw new Error("list failed (test)");
    return lp(st, a, p);
  };
  const v = await trailRig({ store: w.store, sim: w.sim, start: "2026-11-02T16:30:01.000Z" });
  await v.go(20_000, 250);
  assert.equal(v.rows("take_profit_moved").length, 0);
  assert.ok(v.rows("move_phase_skips").some((r) => r.skipped.some((x: any) => x.why === "stop price unknown")));
  assert.equal(w.sim.heldQty("AAA"), 0);
});

test("close-out moves: the stored original stop of an uncapped entry is not used on a day trailing was on; any other entry's is, as today", async () => {
  for (const [trail, take] of [[true, 120], [true, 102], [false, 120]] as const) {
    const w = await trailRig({ trail });
    const id = await w.hold("AAA", 10, 100, { take });
    const e = structuredClone(w.entry(id));
    const worker: any = w.r.worker;
    worker.syncMemory.lastSeen.set(id, { ...e, legs: [] }); // a copy that shows no legs
    const m = await worker.stopsForMoves([{ legId: "tp", groupId: e.groupId, symbol: "AAA" }]);
    assert.deepEqual([...m], trail && take === 120 ? [] : [["tp", 99]]);
  }
});

test("a remainder's sale whose raise is still pending after its 1 s waits no second time", async () => {
  const w = await trailRig();
  const a = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  w.sim.pendingReplaceMs = 1_900;
  await w.prints("AAA", 101);
  w.sim.partialTakeProfitLive(a, 3, 120);
  await settle();
  await w.go(12_000);
  const waits = w.rows("stop_raise_wait");
  assert.deepEqual(waits.map((x) => [x.settled, x.waitedMs >= 1_000 && x.waitedMs <= 1_050]), [[false, true]]);
  assert.equal(w.sim.stopLog.length, 1);
});

// The sell gate alone: a broker whose replace answers when told.
async function gateWorld() {
  let t = 0;
  const calls: string[] = [];
  let answer: (v: any) => void = () => undefined;
  let readGate: Promise<void> | null = null;
  const pos = ["AAA", "BBB"].map((symbol) => ({ symbol, qty: 10, qtyAvailable: 10, marketValue: 0, avgEntryPrice: 0, unrealizedPl: 0 }));
  const broker: any = {
    listOrdersPaged: async () => (calls.push("open"), readGate && (await readGate), { orders: [], complete: true, pages: 1 }),
    listPositions: async () => (calls.push("positions"), pos),
    replaceOrder: (_id: string, c: any, ms: number) => (calls.push(`replace ${c.stopPrice} ${ms}`), new Promise((r) => (answer = r))),
    submitSell: async (s: any) => (calls.push(`sell ${s.qty}`), { id: "s", clientOrderId: s.clientOrderId }),
  };
  const waits: any[] = [];
  const gate = new SellGate({ broker, say: async () => true, nowMs: () => t, onRaiseWait: (x) => (w) => void waits.push({ ...x, waitedMs: w.waitedMs, totalMs: w.totalMs }) });
  const req = (decide: any = () => ({ stopPrice: 99.5 })) => ({ orderId: "o", symbol: "AAA", qty: 10, clientOrderId: "cyrus-t-1", reason: "raise", timeoutMs: 1_000, decide });
  return { gate, calls, waits, req, answer: (v: any) => answer(v), setT: (x: number) => void (t = x), readWait: (p: Promise<void> | null) => void (readGate = p) };
}
const tick = async () => {
  for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r));
};
test("sell gate: a raise makes the gate's two reads and one replace (1 s limit, no retry); a sell asked meanwhile waits for its answer, and the wait is told; a second raise is dropped", async () => {
  const w = await gateWorld();
  const r = w.gate.raise(w.req());
  await tick();
  assert.deepEqual(w.calls, ["open", "positions", "replace 99.5 1000"]);
  assert.deepEqual(await w.gate.raise(w.req()), { status: "dropped", why: "the sell queue is not empty" });
  const s = w.gate.sell({ symbol: "BBB", qty: 1, clientOrderId: "cyrus-x-1", reason: "daily loss stop (retry)" });
  await tick();
  assert.equal(w.calls.some((c) => c.startsWith("sell")), false, "behind the replace");
  w.setT(640);
  w.answer({ id: "n", clientOrderId: "cyrus-t-1", status: "new" });
  assert.equal((await r).status, "sent");
  await s;
  assert.deepEqual(w.waits, [{ reason: "daily loss stop (retry)", saleSymbol: "BBB", raiseSymbol: "AAA", startedAtMs: 0, waitedMs: 640, totalMs: 640 }]);
  assert.ok(w.calls.at(-1) === "sell 1");
  assert.equal(w.gate.idle(), true);
});
test("sell gate: a sell asked while the raise reads goes first and waits for nothing; the raise sends nothing; with a sell waiting or running a raise is dropped", async () => {
  const w = await gateWorld();
  let go: () => void = () => undefined;
  w.readWait(new Promise<void>((r) => (go = r)));
  const r = w.gate.raise(w.req());
  await tick();
  w.readWait(null);
  const s = await w.gate.sell({ symbol: "AAA", qty: 1, clientOrderId: "cyrus-x-1", reason: "x" });
  assert.equal(s.status, "sent");
  go();
  assert.deepEqual(await r, { status: "dropped", why: "a sale was asked for" });
  assert.ok(!w.calls.some((c) => c.startsWith("replace")));
  assert.deepEqual(w.waits, []);
  const p = w.gate.sell({ symbol: "AAA", qty: 1, clientOrderId: "cyrus-x-2", reason: "x" });
  assert.equal((await w.gate.raise(w.req())).status, "dropped");
  await p;
});
test("a sale asked of the liquidator drops a raise that only reads, at any point of its reads", async () => {
  const w = await gateWorld();
  for (const when of ["open", "positions"] as const) {
    let go: () => void = () => undefined;
    const held = new Promise<void>((r) => (go = r));
    const b: any = (w.gate as any).d.broker;
    const name = when === "open" ? "listOrdersPaged" : "listPositions";
    const real = b[name];
    b[name] = async () => (await held, real());
    (w.gate as any).view = null;
    let decided = 0;
    const r = w.gate.raise(w.req(() => (decided++, { stopPrice: 99.5 })));
    await tick();
    b[name] = real;
    const liq = new Liquidator({ broker: { ...b, getClock: async () => ({ isOpen: false }) } as any, gate: w.gate, now: () => new Date(0) });
    const f = liq.flatten({ reason: "x", tradeDate: D });
    go();
    assert.deepEqual(await r, { status: "dropped", why: "a sale was asked for" }, when);
    assert.equal(decided, 0);
    await f;
  }
});
test("sell gate: a raise may name no more shares than are held; it ALWAYS makes both reads afresh (a sale's read a moment ago is not used, nor kept for a sale)", async () => {
  const w = await gateWorld();
  assert.deepEqual(await w.gate.raise({ ...w.req(), qty: 11 }), { status: "dropped", why: "11 AAA named, 10 held" });
  await w.gate.sell({ symbol: "AAA", qty: 1, clientOrderId: "cyrus-x-1", reason: "x" });
  const n = w.calls.length;
  void w.gate.raise(w.req());
  await tick();
  assert.deepEqual(w.calls.slice(n), ["open", "positions", "replace 99.5 1000"]);
});
void z;
