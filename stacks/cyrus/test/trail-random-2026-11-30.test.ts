// Long seeded random runs of the trailing stop through the whole worker on the simulator (bounded: fixed seeds and lengths).
//   A. Paired: the same take-profits filled in part at the same moments, with raises on and off. A remainder is never without a stop longer with
//      raises on than off, beyond the approved wait of at most 1 s.
//   B. Anything at once (odd and lagging lists, lagging positions, pending_replace, 200 then rejected, refusals, unclear answers, live updates
//      dropping): no oversell, nothing sold, re-protected or alerted about on a position whose stop Alpaca holds, flat at the end.
import { test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { trailRig, type TrailRig } from "./trail-rig.ts";
import { settle } from "./rig.ts";

// Every test ends on its own: a wait that never ends fails its test, never the run.
const test = (name: string, fn: () => void | Promise<void>): void => void nodeTest(name, { timeout: 600_000 }, fn);

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
const WORKING = new Set(["new", "accepted", "held", "pending_replace"]);
// True while Alpaca (the simulator's own book) holds a working stop or a sale for the shares held.
function covered(w: TrailRig, sym: string): boolean {
  if (w.sim.heldQty(sym) <= 1e-9) return true;
  for (const o of w.sim.orders) {
    if (o.symbol !== sym) continue;
    if (o.side === "sell" && (WORKING.has(o.status) || o.status === "partially_filled") && (o.type === "stop" || o.type === "market")) return true;
    if (o.legs.some((l) => l.side === "sell" && l.type === "stop" && WORKING.has(l.status))) return true;
  }
  return false;
}

async function paired(seed: number, trail: boolean, pair: boolean) {
  const rand = rng(seed);
  const w = await trailRig({ trail, pair, midday: false });
  const syms = ["AAA", "BBB", "CCC", "DDD", "EEE", "FFF", "GGG", "HHH"];
  const ids = new Map<string, string>();
  for (const s of syms) ids.set(s, await w.hold(s, 10, 100));
  await w.go(11_000, 1_000);
  const price = new Map(syms.map((s) => [s, 100]));
  const lostAt = new Map<string, number>();
  const gaps = new Map<string, number>();
  const mode = Math.floor(rand() * 3);
  if (mode === 1) w.sim.keepReplacedLegs = true;
  if (mode === 2) w.sim.hideSuccessors = true;
  const pend = Math.floor(rand() * 400);
  if (trail) w.sim.pendingReplaceMs = pend;
  const at = new Map(syms.map((s, i) => [s, 10 + Math.floor(rand() * 40) + i * 5]));
  for (let sec = 0; sec < 110; sec++) {
    const part = syms.filter((s) => at.get(s) === sec);
    const s = syms[Math.floor(rand() * syms.length)]!;
    price.set(s, price.get(s)! + rand() * 0.8);
    await w.prints(s, price.get(s)!);
    for (const x of part) {
      if (rand() < 0.5) await w.prints(x, price.get(x)! + 1.5); // a raise just before the take-profit fills part
      w.sim.partialTakeProfitLive(ids.get(x)!, 1 + Math.floor(rand() * 8), 120);
      lostAt.set(x, w.sim.simMs);
      await settle();
    }
    for (let k = 0; k < 9; k++) {
      await w.go(100, 100);
      for (const [x, t] of lostAt) if (!gaps.has(x) && covered(w, x)) gaps.set(x, w.sim.simMs - t);
    }
  }
  assert.equal(w.sim.oversellAttempts, 0);
  return { w, gaps, raises: w.sim.replaceLog.length };
}

test("A. paired runs: a partly filled position is never without its stop longer with raises on than off, but for the approved wait of at most 1 s", async () => {
  let raises = 0;
  let events = 0;
  let worse = 0;
  for (let seed = 1; seed <= 8; seed++) {
    for (const pair of [false, true]) {
      const on = await paired(seed, true, pair);
      const off = await paired(seed, false, pair);
      raises += on.raises;
      assert.equal(on.gaps.size, 8, `seed ${seed}: every remainder protected`);
      for (const [s, g] of on.gaps) {
        events++;
        const base = off.gaps.get(s)!;
        if (g > base) worse++;
        assert.ok(g <= base + 1_000, `seed ${seed} ${s}: ${g} ms with raises, ${base} without`);
      }
      assert.deepEqual(on.w.alerts(), off.w.alerts(), `seed ${seed}: the same alerts`);
      assert.equal(on.w.rows("unprotected_position").length, off.w.rows("unprotected_position").length);
      for (const x of on.w.rows("stop_raise_wait")) assert.ok(x.waitedMs <= 1_000);
    }
  }
  assert.ok(raises > 200, `${raises} raises`);
  console.log(`paired: ${raises} raises, ${events} partial take-profits, ${worse} protected later than without raises (each by at most 1 s)`);
});

test("B. anything at once: no oversell, no sale, fresh stop, pair or alert for a position whose stop Alpaca holds, flat at the close", async () => {
  let raises = 0;
  let waits = 0;
  const outcomes = new Map<string, number>();
  for (let seed = 101; seed <= 112; seed++) {
    const rand = rng(seed);
    const w = await trailRig({ midday: false, pair: rand() < 0.5 });
    const syms = ["AAA", "BBB", "CCC", "DDD", "EEE"];
    const ids = new Map<string, string>();
    const broken = new Set<string>(); // symbols whose stop was really lost (a partial take-profit)
    const price = new Map<string, number>();
    const open = async (s: string) => {
      ids.set(s, await w.hold(s, 4, 100));
      price.set(s, 100);
      broken.delete(s);
    };
    for (const s of syms) await open(s);
    await w.go(11_000, 1_000);
    w.sim.keepReplacedLegs = rand() < 0.4;
    w.sim.hideSuccessors = !w.sim.keepReplacedLegs && rand() < 0.5;
    w.sim.keepsReplaceClientId = rand() < 0.5;
    let lists: number | null = null;
    let down: number | null = null;
    let sold = { sells: 0, stops: 0, pairs: 0 };
    for (let sec = 0; sec < 240; sec++) {
      const roll = rand();
      w.sim.pendingReplaceMs = rand() < 0.3 ? Math.floor(rand() * 1_500) : 0;
      w.sim.rejectReplaceAfterMs = rand() < 0.1 ? Math.floor(rand() * 500) : -1;
      w.sim.replaceAnswerMs = rand() < 0.08 ? 2_000 : 0;
      w.sim.refuseReplaceIf = rand() < 0.06 ? () => 422 : rand() < 0.05 ? () => 503 : null;
      if (lists === null && roll < 0.05) {
        w.sim.freeze();
        lists = sec + 2 + Math.floor(rand() * 20);
      }
      if (lists !== null && sec >= lists) {
        w.sim.thaw();
        lists = null;
      }
      if (down === null && roll > 0.98) {
        await w.setLive(false);
        down = sec + 1 + Math.floor(rand() * 6);
      }
      if (down !== null && sec >= down) {
        await w.setLive(true);
        down = null;
      }
      const s = syms[Math.floor(rand() * syms.length)]!;
      price.set(s, Math.max(95, price.get(s)! + (rand() - 0.35) * 0.9));
      await w.prints(s, price.get(s)!);
      // The market touches the stop Alpaca holds: it sells.
      const e = w.entry(ids.get(s)!);
      const st = e.legs.find((l) => l.type === "stop" && ["new", "accepted", "held"].includes(l.status));
      if (st && price.get(s)! <= st.stopPrice!) {
        w.sim.triggerBracketStop(ids.get(s)!, price.get(s)!);
        await settle();
      } else if (st && rand() < 0.01 && w.sim.heldQty(s) > 1) {
        w.sim.partialTakeProfitLive(ids.get(s)!, 1, 120);
        broken.add(s);
        await settle();
      }
      await w.go(1_000, 500);
      // Every sale, fresh stop and pair the stack sent is for a symbol whose stop was really lost.
      for (const x of [...w.sim.sellLog.slice(sold.sells), ...w.sim.stopLog.slice(sold.stops), ...w.sim.pairLog.slice(sold.pairs)]) assert.ok(broken.has(x.symbol), `seed ${seed} at ${sec} s: ${JSON.stringify(x)}`);
      sold = { sells: w.sim.sellLog.length, stops: w.sim.stopLog.length, pairs: w.sim.pairLog.length };
      for (const x of syms) if (!broken.has(x)) assert.ok(covered(w, x), `seed ${seed} at ${sec} s: ${x} without a stop`);
      // A closed symbol is entered again, as the stack would (only while the lists are current, so the two are never mixed up by the test).
      if (lists === null && down === null && sec % 20 === 19) for (const x of syms) if (w.sim.heldQty(x) === 0 && (await w.store.getOrder(ids.get(x)!))?.closedAt) await open(x);
    }
    w.sim.thaw();
    if (down !== null) await w.setLive(true);
    assert.equal(w.sim.oversellAttempts, 0, `seed ${seed}`);
    assert.deepEqual(w.alerts().filter((t) => !syms.some((s) => broken.has(s) && t.includes(s))), [], `seed ${seed}: no alert about a protected position`);
    const prefix = w.sim.orders.filter((o) => o.side === "sell" && o.clientOrderId.startsWith("cyrus-x-")).length;
    assert.ok(prefix <= broken.size * 3 + 3);
    raises += w.sim.replaceLog.length;
    waits += w.rows("stop_raise_wait").length;
    for (const x of w.rows("stop_raise")) outcomes.set(`${x.outcome}${x.unclear ? " (unclear)" : ""}`, (outcomes.get(`${x.outcome}${x.unclear ? " (unclear)" : ""}`) ?? 0) + 1);
    // The close-out sells whatever is left.
    w.sim.pendingReplaceMs = 0;
    w.sim.rejectReplaceAfterMs = -1;
    w.sim.replaceAnswerMs = 0;
    w.sim.refuseReplaceIf = null;
    w.r.setNow("2026-11-02T20:54:58.000Z");
    await w.r.worker.tick();
    await settle();
    await w.go(60_000, 500);
    assert.equal(w.sim.positionsCount(), 0, `seed ${seed}: flat`);
    assert.equal(w.sim.oversellAttempts, 0, `seed ${seed}: close-out`);
  }
  assert.ok(raises > 150, `${raises}`);
  console.log(`anything: ${raises} raises sent, ${waits} sales waited, outcomes ${JSON.stringify([...outcomes])}`);
});
