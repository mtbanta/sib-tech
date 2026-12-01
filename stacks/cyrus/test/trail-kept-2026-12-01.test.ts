// Michael's choice (c) of 2026-12-01 (about 4:25 PM CT), its cost: a take-profit that filled part while Alpaca KEPT the raised stop (the list hiding it). The
// loss is shown, nothing is asked, and the kept stop is replaced: how long the shares lack a stop or a working sale, when the replacement is accepted,
// refused (then today's market sale), when every sell and stop is refused for a while, and when they get no answer for a while (an outage).
// With trailing off the list shows the kept stop open and nothing is done (0 s). Printed (KEPT9); asserted: no oversell, at most one sale of the shares,
// and in the end a stop at the raised price or no shares.
import { test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { trailRig, type TrailRig } from "./trail-rig.ts";
import { AlpacaError } from "../src/alpaca-trading.ts";
import { settle } from "./rig.ts";

const test = (name: string, fn: () => void | Promise<void>): void => void nodeTest(name, { timeout: 300_000 }, fn);
const WIDE = process.env.TRAIL_WIDE === "1";
const NAMES = Array.from({ length: 6 }, (_, i) => String.fromCharCode(65 + i).repeat(3));
const WORKING = new Set(["new", "accepted", "held", "pending_replace", "pending_cancel", "partially_filled"]);
function covered(w: TrailRig, sym: string): boolean {
  if (w.sim.heldQty(sym) <= 1e-9) return true;
  return w.sim.orders.some((o) => o.symbol === sym && ((o.side === "sell" && WORKING.has(o.status) && (o.type === "stop" || o.type === "market" || o.legs.some((l) => l.type === "stop" && WORKING.has(l.status)))) || o.legs.some((l) => l.side === "sell" && l.type === "stop" && WORKING.has(l.status))));
}
type Case = "accepted" | "refused" | "all refused" | "unanswered";
async function kept(o: { on: boolean; n: number; c: Case; secs: number; pair: boolean }) {
  const w = await trailRig({ midday: false, trail: o.on, pair: o.pair });
  const names = NAMES.slice(0, o.n);
  for (const s of names) await w.hold(s, 10, 100);
  await w.go(11_000, 1_000);
  w.sim.hideSuccessors = true;
  const trail: any = w.r.worker.trail;
  trail.leavesAsksRoom = trail.requestRoom = () => true;
  for (const s of names) {
    await w.prints(s, 101);
    await w.go(6_000, 1_000);
  }
  delete trail.leavesAsksRoom;
  delete trail.requestRoom;
  await w.go(30_000, 1_000);
  await w.go(10_000 - (w.sim.simMs % 10_000), 100);
  await w.setLive(false);
  await w.go(5_300, 100);
  let until = Infinity; // set by the first send: the window is counted from it
  if (o.c === "refused") {
    w.sim.refuseStops = true;
    w.sim.pairAnswer = "refuse";
  }
  const bare = new Map(names.map((s) => [s, 0]));
  const longest = new Map(names.map((s) => [s, 0]));
  const run = new Map(names.map((s) => [s, 0]));
  let sent = 0;
  const submit = w.sim.submitSell.bind(w.sim);
  const due: Array<{ at: number; run: () => void }> = [];
  const advance = w.sim.advance.bind(w.sim);
  // Every move of the simulator's clock (a sale's own pauses too) in slices of 25 ms, looked at after each.
  let watching = false;
  (w.sim as any).advance = (ms: number) => {
    for (let left = ms; left > 0; left -= 25) {
      const step = Math.min(25, left);
      advance(step);
      for (const d of due.splice(0)) d.at <= w.sim.simMs ? d.run() : due.push(d);
      if (!watching) continue;
      for (const s of names) {
        const b = covered(w, s) ? 0 : step;
        bare.set(s, bare.get(s)! + b);
        run.set(s, b > 0 ? run.get(s)! + b : 0);
        longest.set(s, Math.max(longest.get(s)!, run.get(s)!));
      }
    }
  };
  (w.sim as any).submitSell = async (s: any) => {
    sent++;
    if (until === Infinity) until = w.sim.simMs + o.secs * 1_000;
    if (w.sim.simMs >= until || o.c === "accepted" || o.c === "refused") return submit(s);
    if (o.c === "all refused") throw new AlpacaError("refused (test)", 403);
    // No answer: the client gives each of its two sends 10 s, and then says the outcome is unclear (here nothing landed).
    await new Promise<void>((yes) => due.push({ at: w.sim.simMs + 20_000, run: yes }));
    throw new AlpacaError("outcome of the first send is still unclear (test)", 502);
  };
  for (const s of names) {
    const take = w.sim.orders.find((x) => x.symbol === s && x.side === "buy")!.legs.find((l) => l.type === "limit")!;
    Object.assign(take, { filledQty: 3, status: "partially_filled" });
    (w.sim as any).positionsMap.set(s, { qty: 7, avg: 100 });
    (w.sim as any).cash += 303;
  }
  await settle();
  watching = true;
  await w.go((o.secs + 130) * 1_000, 50);
  assert.equal(w.sim.oversellAttempts, 0);
  for (const s of names) {
    assert.ok(covered(w, s), `${s} covered in the end`);
    assert.ok(w.sim.sellLog.filter((x) => x.symbol === s).length <= 1, `${s} sold once at most`);
    for (const x of [...w.sim.stopLog, ...w.sim.pairLog]) assert.ok(x.stopPrice >= (o.on ? 99.98 : 99) - 1e-9, `${x.stopPrice}`);
  }
  return { bare: Math.max(...bare.values()), mean: Math.round([...bare.values()].reduce((a, b) => a + b, 0) / o.n), longest: Math.max(...longest.values()), stops: w.sim.stopLog.length + w.sim.pairLog.length, sold: w.sim.sellLog.length, sent, alerts: w.alerts().length };
}
for (const pair of WIDE ? [false, true] : [false]) for (const n of [1, 6]) for (const [c, secs] of [["accepted", 0], ["refused", 0], ["all refused", 5], ["all refused", 15], ["all refused", 60], ["unanswered", 5], ["unanswered", 15], ["unanswered", 60]] as Array<[Case, number]>) {
  if (!WIDE && n === 6 && secs !== 0 && secs !== 15) continue;
  test(`a kept raised stop, ${n} position${n === 1 ? "" : "s"}, the replacement ${c}${secs > 0 ? ` for ${secs} s` : ""}${pair ? ", exit pairs on" : ""}`, async () => {
    const on = await kept({ on: true, n, c, secs, pair });
    const off = await kept({ on: false, n, c, secs, pair });
    console.log(`KEPT9 ${pair ? "pair " : ""}n ${n} ${c}${secs ? ` ${secs} s` : ""}: without a stop or sale, most ${on.bare} ms (mean ${on.mean}, longest stretch ${on.longest}); stops ${on.stops} sold ${on.sold} alerts ${on.alerts}; off ${off.bare} ms stops ${off.stops} sold ${off.sold}`);
    assert.deepEqual([off.bare, off.stops, off.sold], [0, 0, 0], "trailing off does nothing: the list shows the kept stop open");
    if (c === "accepted") assert.ok(on.bare <= 600 * n && on.stops === n && on.sold === 0, JSON.stringify(on));
    if (c === "refused") assert.ok(on.sold === n && on.stops === 0, JSON.stringify(on));
  });
}

// ------------------------------------------------ what a lookup would have told: the raised stop sold, or is selling ------------------------------------------------
for (const tracked of [true, false]) for (const how of ["sold", "selling", "sold, the positions read behind for 3 s"] as const) {
  test(`the raised stop ${how} while the list hides it and shows the take-profit cancelled, the updates down, ${tracked ? "tracked" : "just restarted"}: no second sale, no oversell`, async () => {
    let w = await trailRig({ midday: false });
    await w.hold("AAA", 10, 100);
    await w.go(11_000, 1_000);
    w.sim.hideSuccessors = true;
    await w.prints("AAA", 101);
    await w.go(26_000, 500);
    if (!tracked) {
      (w.r.worker as any).stop();
      (w.sim as any).getOrderById = async () => Promise.reject(new Error("timeout (test)"));
      w = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 5_000).toISOString(), midday: false });
    }
    await w.go(10_000 - (w.sim.simMs % 10_000), 100);
    await w.setLive(false);
    await w.go(9_700, 100);
    const e = w.sim.orders.find((x) => x.symbol === "AAA" && x.side === "buy")!;
    const stop = e.legs.find((l) => l.type === "stop" && l.status !== "replaced")!;
    if (how.startsWith("sold,")) await w.sim.freezePositions();
    const whole = how !== "selling";
    Object.assign(stop, { status: whole ? "filled" : "partially_filled", filledQty: whole ? 10 : 4, filledAvgPrice: 99.9, filledAt: new Date(w.sim.simMs).toISOString() });
    e.legs.find((l) => l.type === "limit")!.status = "canceled";
    if (whole) (w.sim as any).positionsMap.delete("AAA");
    else (w.sim as any).positionsMap.set("AAA", { qty: 6, avg: 100 });
    (w.sim as any).cash += whole ? 999 : 400;
    // What Alpaca would refuse (more than is free) is counted, and a sale sent is.
    await w.go(3_000, 100);
    w.sim.thaw();
    await w.go(9_000, 100);
    if (!whole) {
      assert.deepEqual([w.sim.sellLog.length, w.sim.stopLog.length], [0, 0], "its own sale is under way: nothing beside it");
      Object.assign(stop, { status: "filled", filledQty: 10 });
      (w.sim as any).positionsMap.delete("AAA");
      (w.sim as any).cash += 599;
    }
    await w.go(40_000, 500);
    console.log(`SOLD9 ${tracked ? "tracked" : "restarted"} ${how}: sells ${w.sim.sellLog.length}, stops ${w.sim.stopLog.length}, refused as too many ${w.sim.oversellAttempts}, alerts ${JSON.stringify(w.alerts().map((x) => x.slice(0, 90)))}`);
    assert.deepEqual([w.sim.sellLog.length, w.sim.stopLog.length, w.sim.positionsCount()], [0, 0, 0]);
    if (!how.startsWith("sold,")) assert.equal(w.sim.oversellAttempts, 0);
  });
}
