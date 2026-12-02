// Round 2's random runs (group 1's request): the same losses at the same moments with raises on and off: part of a take-profit filled, both exits
// lost, losses during a raise, while the live updates are down, around a restart, with a lagging list that hides successors, and with a database that
// does not answer the trail's and the pairs' own records; and again with lookups by id that fail for a while. Every loss here is shown by the entry's
// own copy, so no position is without a stop longer than with raises off by more than 1.1 s (the approved second; a loss found by the 10 s sync may be
// compared from that sync instead), failing lookups or not; nothing is sold or re-protected that was not lost, no oversell, flat at the close. (A stop
// lost ALONE, its take-profit whole, is not in these runs: test/trail-r6 checks it apart.) Seed 100 is always run too (round 6's finding).
// Round 8 (2026-12-01): and with lookups by id that HANG for a while (10 s, 30.75 s, or for good; the client's own attempts charged, test/hang.ts), where
// a loss is compared with trailing off like any other (Michael's choice (c): no lookup once it is known); and with one to three restarts at random
// moments, the list hiding every raised stop, lookups failing or hanging, a database silent for a while: no fresh stop or exit pair is ever placed below
// the raised stop in force at Alpaca when its shares were lost, except in the two named windows (its state not written when the worker died; the
// stored state not read yet), each counted.
// TRAIL_SEEDS: how many seeds (default 24).
import { test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { trailRig, type TrailRig } from "./trail-rig.ts";
import { D, settle } from "./rig.ts";
import { trailStateKey } from "../src/trail.ts";
import { pairTriedKey } from "../src/risk.ts";
import { hangLookups } from "./hang.ts";

// Every test ends on its own: a wait that never ends fails its test, never the run.
const test = (name: string, fn: () => void | Promise<void>): void => void nodeTest(name, { timeout: 600_000 }, fn);

const SEEDS = Number(process.env.TRAIL_SEEDS ?? 24);
const FROM = Number(process.env.TRAIL_FROM ?? 1);
function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
const WORKING = new Set(["new", "accepted", "held", "pending_replace"]);
function covered(w: TrailRig, sym: string): boolean {
  if (w.sim.heldQty(sym) <= 1e-9) return true;
  for (const o of w.sim.orders) {
    if (o.symbol !== sym) continue;
    if (o.side === "sell" && (WORKING.has(o.status) || o.status === "partially_filled") && (o.type === "stop" || o.type === "market")) return true;
    if (o.legs.some((l) => l.side === "sell" && l.type === "stop" && WORKING.has(l.status))) return true;
  }
  return false;
}

interface Plan {
  pair: boolean;
  midday: boolean;
  mode: number;
  pend: number[];
  loss: Map<number, Array<{ sym: string; kind: "part" | "both" | "alone"; qty: number; withRaise: boolean }>>;
  restart: Set<number>;
  down: Map<number, number>;
  silent: [number, number] | null;
  drift: number[];
  refuse: Array<[number, number]>; // every sell, stop and pair is refused from this second, for so many
  hang: Array<[number, number, number]>; // lookups by id asked for from this second, for so many, hang that many ms
  fail: Array<[number, number]>; // lookups by id fail (an error, or no answer about the order) from this second, for so many
}
const SYMS = ["AAA", "BBB", "CCC", "DDD", "EEE", "FFF", "GGG", "HHH"];
const SECS = 100;
const SALE_MS = 2_000; // one other position's sale at market in the simulator (0.5 s pause, 1.5 s to fill)
const STOP_MS = 500; // one other position's fresh stop
type How = "plain" | "failing" | "hanging" | "restarts" | "refused";
function planOf(seed: number, how: How): Plan {
  const failing = how === "failing" || how === "restarts";
  const rand = rng(seed);
  const loss: Plan["loss"] = new Map();
  SYMS.forEach((sym, i) => {
    const at = 12 + i * 8 + Math.floor(rand() * 8);
    (loss.get(at) ?? loss.set(at, []).get(at)!).push({ sym, kind: rand() < 0.55 ? "part" : "both", qty: 1 + Math.floor(rand() * 8), withRaise: rand() < 0.6 });
  });
  const down = new Map<number, number>();
  for (let k = 0; k < 3; k++) if (rand() < 0.6) down.set(10 + Math.floor(rand() * 75), 1 + Math.floor(rand() * 6));
  const plan: Plan = {
    refuse: [],
    hang: [],
    pair: rand() < 0.5,
    midday: false,
    mode: Math.floor(rand() * 4),
    pend: Array.from({ length: SECS }, () => (rand() < 0.5 ? Math.floor(rand() * 1_500) : 0)),
    loss,
    restart: new Set(rand() < 0.6 ? [20 + Math.floor(rand() * 60)] : []),
    down,
    silent: rand() < 0.4 ? [8 + Math.floor(rand() * 20), 30 + Math.floor(rand() * 50)] : null,
    drift: Array.from({ length: SECS * 2 }, () => rand()),
    fail: failing ? Array.from({ length: 1 + Math.floor(rand() * 2) }, () => [10 + Math.floor(rand() * 75), 5 + Math.floor(rand() * 36)] as [number, number]) : [],
  };
  if (how === "hanging" || how === "restarts" || how === "refused") plan.hang = Array.from({ length: 1 + Math.floor(rand() * 3) }, () => [10 + Math.floor(rand() * 75), 5 + Math.floor(rand() * 36), [10_000, 30_750, 31_500, Infinity][Math.floor(rand() * 4)]!] as [number, number, number]);
  if (how === "refused") {
    plan.mode = 2;
    plan.refuse = Array.from({ length: 1 + Math.floor(rand() * 2) }, () => [10 + Math.floor(rand() * 70), 8 + Math.floor(rand() * 25)] as [number, number]);
  }
  if (how === "restarts") {
    plan.mode = 2;
    plan.restart = new Set(Array.from({ length: 1 + Math.floor(rand() * 3) }, () => 14 + Math.floor(rand() * 70)));
    // Round 9, step 1: some lose their stop ALONE, told live (only while the updates are up, and with time for a sync before the next restart: a worker
    // that dies before its next look takes what it was told with it).
    for (const [at, l] of plan.loss) for (const x of l) {
      const up = ![...plan.down].some(([d, len]) => at >= d - 1 && at <= d + len + 1);
      const time = ![...plan.restart].some((r) => r >= at - 2 && r <= at + 16);
      if (rand() < 0.6 && up && time) Object.assign(x, { kind: "alone", withRaise: false });
    }
  }
  return plan;
}

async function run(p: Plan, trail: boolean) {
  let w = await trailRig({ trail, pair: p.pair, midday: false });
  const ids = new Map<string, string>();
  for (const s of SYMS) ids.set(s, await w.hold(s, 10, 100));
  await w.go(11_000, 1_000);
  w.sim.keepReplacedLegs = p.mode === 1;
  w.sim.hideSuccessors = p.mode >= 2;
  const price = new Map(SYMS.map((s) => [s, 100]));
  const lostAt = new Map<string, number>();
  const gaps = new Map<string, number>();
  const lost = new Set<string>();
  const alerts: string[] = [];
  let raises = 0;
  let waits = 0;
  let checked = 0;
  let down = -1;
  let calls = { s: 0, st: 0, p: 0 };
  const look = async (ms: number) => {
    if (ms > 0) await w.go(ms, ms);
    for (const [x, t] of lostAt) if (!gaps.has(x) && covered(w, x)) gaps.set(x, w.sim.simMs - t);
    for (const x of SYMS) if (!lost.has(x)) assert.ok(covered(w, x), `${x} without a stop though nothing was lost`);
  };
  const realGet = w.store.getControl.bind(w.store);
  const silence = (x: TrailRig) => {
    const get = x.store.getControl.bind(x.store);
    const set = x.store.setControl.bind(x.store);
    const mine = (k: string) => k === trailStateKey(D) || k === pairTriedKey(D);
    const never = new Promise<never>(() => undefined);
    (x.store as any).getControl = (k: string) => (quiet && mine(k) ? never : get(k));
    (x.store as any).setControl = (k: string, v: unknown) => (quiet && mine(k) ? never : set(k, v));
  };
  let jumpedWaits = 0;
  let quiet = false;
  // Item 2 of round 8: each symbol's raised stop in force at Alpaca when it was lost, and whether a restart met a state without it (window 1).
  const floor = new Map<string, number>();
  const unwritten = new Set<string>();
  const price8 = { placed: 0, raised: 0, atWindow1: 0, atWindow2: 0 };
  silence(w);
  // The simulator has one clock: another sale's own pause moves it under a wait's 50 ms steps. Those jumps are not that wait's.
  const jumps: Array<[number, number]> = [];
  const advance = w.sim.advance.bind(w.sim);
  (w.sim as { advance: unknown }).advance = (ms: number) => (ms > 50 ? void jumps.push([w.sim.simMs, ms]) : undefined, advance(ms));
  const real = w.sim.getOrderById.bind(w.sim);
  const hung = p.hang.map(([, , ms]) => {
    const keep = w.sim.getOrderById;
    hangLookups(w.sim, ms);
    const x = w.sim.getOrderById.bind(w.sim);
    (w.sim as { getOrderById: unknown }).getOrderById = keep;
    return x;
  });
  const byId = (x: string) => real(x);
  (w.sim as { getOrderById: unknown }).getOrderById = async (x: string) => {
    const sec = (w.sim.simMs - T0) / 1_000;
    const g = p.hang.findIndex(([a, n]) => sec >= a && sec < a + n);
    if (g >= 0) {
      // (A worker that has stopped is gone: what it still waited for never comes back to it.)
      const mine = w;
      return new Promise((yes, no) => void hung[g]!(x).then((v) => void (mine === w && yes(v)), (err) => void (mine === w && no(err))));
    }
    const f = p.fail.findIndex(([a, n]) => sec >= a && sec < a + n);
    if (f < 0) return byId(x);
    if (f === 0) throw new Error("timeout (test)");
    return null;
  };
  // The moments the order sync read the day's orders (not the protection loop's looks at single entries, which cannot find another's loss).
  const syncs: number[] = [w.sim.simMs];
  const lp = w.sim.listOrdersPaged.bind(w.sim) as (...a: unknown[]) => Promise<never>;
  (w.sim as { listOrdersPaged: unknown }).listOrdersPaged = (...a: unknown[]) => (a[0] === "all" && !(w.r.worker as any).loop.looking ? void syncs.push(w.sim.simMs) : undefined, lp(...a));
  let priced = { st: 0, p: 0 };
  const checkPrices = () => {
    for (const x of [...w.sim.stopLog.slice(priced.st), ...w.sim.pairLog.slice(priced.p)]) {
      if (!trail) continue;
      price8.placed++;
      const f = floor.get(x.symbol) ?? 0;
      if (f > 99 + 1e-9) price8.raised++;
      if (x.stopPrice >= f - 1e-9) continue;
      assert.ok(p.silent !== null, `${x.symbol}: protected at ${x.stopPrice}, below ${f}, the database answering all along`);
      if (unwritten.has(x.symbol) && !(w.r.worker.trail as any).byEntry.has(ids.get(x.symbol))) price8.atWindow1++;
      else if ([...w.events].reverse().find((e) => e.event === "fresh_stop_price" && e.data.symbol === x.symbol && e.at <= x.at)?.data.stateRead === false) price8.atWindow2++; // (as the row says it was when the price was decided)
      else assert.fail(`${x.symbol}: protected at ${x.stopPrice}, below the raised stop in force, ${f}`);
    }
    priced = { st: w.sim.stopLog.length, p: w.sim.pairLog.length };
  };
  const old: typeof w.events = [];
  const T0 = Math.ceil(w.sim.simMs / 10_000) * 10_000;
  for (let sec = 0; sec < SECS; sec++) {
    // Everything happens at the same moments with raises on and off.
    while (w.sim.simMs < T0 + sec * 1_000) await look(Math.min(100, T0 + sec * 1_000 - w.sim.simMs));
    const no = p.refuse.some(([a, n]) => sec >= a && sec < a + n);
    w.sim.refuseStops = no;
    w.sim.refuseSellIf = no ? () => true : null;
    w.sim.pairAnswer = no ? "refuse" : "ok";
    quiet = p.silent !== null && sec >= p.silent[0] && sec < p.silent[1];
    if (p.restart.has(sec)) {
      old.push(...w.events);
      checkPrices(); // (what the worker that stops now placed)
      alerts.push(...w.alerts());
      waits += w.rows("stop_raise_wait").length;
      checked += w.rows("stop_raise_checked").length;
      (w.r.worker as any).stop();
      const kept = ((await realGet(trailStateKey(D))) as any)?.entries ?? {};
      for (const [x, id] of ids) {
        const leg = w.entry(id).legs.find((l) => l.type === "stop" && WORKING.has(l.status));
        const s = kept[id];
        // (Its stop already lost at this restart: the raised stop it lost, `floor`; group 1, round 9, B5, seeds 3167 and 3193 of the restarts kind,
        // the database silent 40 to 44 s and the stop lost before the restart.)
        const inForce = leg ? leg.stopPrice! : (floor.get(x) ?? 0);
        if (inForce > Math.max(99, s?.stop ?? 0, s?.pending?.newStop ?? 0) + 1e-9) unwritten.add(x);
        else unwritten.delete(x);
      }
      if (down >= 0) (w.sim.onOrderEvent = null), (down = -1);
      w = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs).toISOString(), midday: false });
    }
    if (p.down.has(sec) && down < 0) {
      await w.setLive(false);
      down = sec + p.down.get(sec)!;
    }
    if (down >= 0 && sec >= down) {
      await w.setLive(true);
      down = -1;
    }
    w.sim.pendingReplaceMs = trail ? p.pend[sec]! : 0;
    const s = SYMS[Math.floor(p.drift[sec * 2]! * SYMS.length)]!;
    price.set(s, price.get(s)! + p.drift[sec * 2 + 1]! * 0.8);
    await w.prints(s, price.get(s)!);
    for (const l of p.loss.get(sec) ?? []) {
      if (l.withRaise) await w.prints(l.sym, price.get(l.sym)! + 1.5);
      const id = ids.get(l.sym)!;
      floor.set(l.sym, w.entry(id).legs.find((g) => g.type === "stop" && WORKING.has(g.status))?.stopPrice ?? 0);
      if (l.kind === "part") w.sim.partialTakeProfitLive(id, l.qty, 120);
      else
        for (const leg of w.entry(id).legs) {
          if (!WORKING.has(leg.status) || (l.kind === "alone" && leg.type !== "stop")) continue;
          leg.status = "canceled";
          leg.canceledAt = leg.updatedAt = new Date(w.sim.simMs).toISOString();
          w.sim.onOrderEvent?.("canceled", structuredClone(leg), w.sim.simMs);
        }
      lost.add(l.sym);
      lostAt.set(l.sym, w.sim.simMs);
      await settle();
    }
    await look(0);
    for (const x of [...w.sim.sellLog.slice(calls.s), ...w.sim.stopLog.slice(calls.st), ...w.sim.pairLog.slice(calls.p)]) assert.ok(lost.has(x.symbol), `sold or re-protected wrongly: ${JSON.stringify(x)}`);
    checkPrices();
    calls = { s: w.sim.sellLog.length, st: w.sim.stopLog.length, p: w.sim.pairLog.length };
  }
  if (down >= 0) await w.setLive(true);
  w.sim.refuseStops = false;
  w.sim.refuseSellIf = null;
  w.sim.pairAnswer = "ok";
  for (let i = 0; i < (p.fail.length + p.hang.length > 0 ? 1_200 : 300) && gaps.size < lostAt.size; i++) await look(100);
  w.sim.pendingReplaceMs = 0;
  quiet = false;
  alerts.push(...w.alerts());
  raises = w.sim.replaceLog.filter((x) => x.change.stopPrice !== undefined).length;
  waits += w.rows("stop_raise_wait").length;
  checked += w.rows("stop_raise_checked").length;
  for (const r of w.rows("stop_raise_wait")) {
    const from = Date.parse(r.startedAt);
    const jumped = jumps.filter(([t]) => t >= from && t < from + r.waitedMs).reduce((n, [, ms]) => n + ms, 0);
    assert.ok(r.totalMs <= 1_000 || r.totalMs - jumped <= 1_000, JSON.stringify(r));
    if (r.totalMs > 1_000) jumpedWaits++;
  }
  w.r.setNow("2026-11-02T20:54:58.000Z");
  await w.r.worker.tick();
  await settle();
  await w.go(60_000, 500);
  assert.equal(w.sim.positionsCount(), 0, "flat at the close");
  assert.equal(w.sim.oversellAttempts, 0);
  // From the loss to the first sync after it, and from there to protected.
  const toSync = new Map([...lostAt].map(([x, t]) => [x, Math.min(gaps.get(x) ?? 0, (syncs.find((m) => m >= t) ?? Infinity) - t)]));
  const end = T0 + SECS * 1_000;
  const longest = Math.max(...syncs.filter((m) => m <= end).map((m, i, l) => (i === 0 ? 0 : m - l[i - 1]!)));
  const tries = [...old, ...w.events].filter((e) => /^(sell_failed|fresh_stop_refused)$/.test(e.event)).length;
  return { tries, events: [...old, ...w.events], T0, gaps, lostAt, toSync, longest, raises, waits, checked, alerts, jumpedWaits, price8 };
}

const SAYS: Record<How, string> = { plain: "", failing: ", and lookups by id that fail for a while", hanging: ", and lookups by id that hang for a while", restarts: ", one to three restarts with lookups failing and hanging, and no price below the raised stop in force", refused: ", with every sell, stop and pair refused for a while and lookups that hang" };
for (const how of ["plain", "failing", "hanging", "restarts", "refused"] as const) test(`random losses, restarts, drops, a silent database and lagging lists${SAYS[how]} over ${SEEDS} seeds, raises on against off`, async () => {
  let raises = 0;
  let waits = 0;
  let checked = 0;
  let events = 0;
  let syncFound = 0;
  let longOn = 0;
  let longOff = 0;
  let jumped = 0;
  const over: number[] = [];
  const sums: string[] = [];
  let alones = 0;
  const refusedLate: number[] = [];
  const tries = { on: 0, off: 0 };
  const price8 = { placed: 0, raised: 0, atWindow1: 0, atWindow2: 0 };
  const seeds = Array.from({ length: SEEDS }, (_, i) => FROM + i);
  if (!seeds.includes(100)) seeds.push(100); // the regression of round 6: a loss its copy shows, lookups failing, another lost meanwhile
  // Group 1's round 9 seeds of the restarts kind: 3057 (a raise in flight at a restart, its new stop's own cancel told), 3167 and 3193 (the database
  // silent 40 to 44 s, a raised stop lost before a restart whose write never landed: window 1).
  if (how === "restarts") for (const x of [3057, 3167, 3193]) if (!seeds.includes(x)) seeds.push(x);
  for (const seed of seeds) {
    const p = planOf(seed, how);
    const on = await run(p, true).catch((err) => {
      throw new Error(`seed ${seed} (on): ${(err as Error).message}`);
    });
    const off = await run(p, false).catch((err) => {
      throw new Error(`seed ${seed} (off): ${(err as Error).message}`);
    });
    raises += on.raises;
    tries.on += on.tries;
    tries.off += off.tries;
    for (const k of Object.keys(price8) as Array<keyof typeof price8>) price8[k] += on.price8[k];
    jumped += on.jumpedWaits;
    waits += on.waits;
    checked += on.checked;
    assert.equal(off.raises, 0);
    for (const s of SYMS) {
      events++;
      const g = on.gaps.get(s);
      const b = off.gaps.get(s);
      assert.ok(g !== undefined && b !== undefined, `seed ${seed} ${s}: protected`);
      // A loss while the live updates are down is found by the regular sync, every 10 s, whose moment is not the same in the two runs (an earlier
      // sync, asked for by a sale or a live update, moves the next one): there the time from that sync to protected is compared, and the raises
      // never stretch the syncs themselves (below).
      const at = [...p.loss].find(([, l]) => l.some((x) => x.sym === s))![0];
      const alone = [...p.loss].some(([, l]) => l.some((x) => x.sym === s && x.kind === "alone"));
      if (alone) alones++;
      const bySync = alone || [...p.down].some(([d, len]) => at >= d && at <= d + len) || [...p.restart].some((r) => at <= r && r - at <= 3);
      if (bySync) syncFound++;
      else if (g! > b!) over.push(g! - b!);
      // (With lookups failing too: every loss here is shown by the entry's own copy, so it is compared with trailing off like any other.)
      // Runs with hanging lookups: no sale asks once the loss is known (Michael's choice (c)), so what a position may be later comes from the records between
      // its loss and its protection, nothing else: the wait for a raise in flight as stored (at most its 1 s), and, for each OTHER position whose own sale or
      // fresh stop the records show ending between this one's first look and its protection (it went first in the one-at-a-time queue: a whole copy's lookup
      // was left for this one meanwhile, or a raise was waited for), SALE_MS or STOP_MS; one step for a lookup left (the look that follows it), and a restart inside it (a raise's second waited
      // by the worker that died, at most 1 s, has no row).
      const t0 = on.lostAt.get(s)!;
      const mine = on.events.filter((e) => e.at >= t0 && e.at <= t0 + g!);
      const waited = Math.min(1_000, Math.max(0, ...mine.filter((e) => e.event === "stop_raise_wait" && (e.data.saleSymbol === s || e.data.raiseSymbol === s)).map((e) => e.data.totalMs as number)));
      const cut = mine.some((e) => e.event === "stop_raise_checked" && e.data.symbol === s && e.data.cut === true);
      const again = [...p.restart].some((r) => on.T0 + r * 1_000 >= t0 && on.T0 + r * 1_000 <= t0 + g!);
      const firstLook = mine.find((e) => (e.event === "bare_remainder" || e.event === "unprotected_position") && e.data.symbol === s)?.at ?? t0;
      const first = mine.filter((e) => e.at > firstLook && e.data.symbol !== s && (e.event === "fresh_stop" || e.event === "missing_exit_sale_checks"));
      const behind = first.length > 0;
      const ahead = first.reduce((n, e) => n + (e.event === "fresh_stop" ? STOP_MS : SALE_MS), 0);
      // Refused sales (round 9, B1): the tries go on at the stuck retry's own pace within the shared budget, so once any sale was refused the moment of one
      // position's next try differs either way by many seconds (measured: from 39 s sooner to 17 s later): from then on it is the AVERAGE that is
      // compared (below), and a loss told is never asked about (one only shown is known from the next list on: a whole copy's lookup may end before it).
      const overlapped = p.refuse.some(([a]) => on.T0 + a * 1_000 <= t0 + Math.max(g!, b!));
      if (p.refuse.length > 0) {
        const told = mine.findIndex((e) => e.data.symbol === s && /^(exits_lost|stop_cancelled_at_partial_take_profit|hidden_stop_ended)$/.test(e.event));
        const times = told < 0 ? 0 : mine.slice(told).filter((e) => e.event === "stop_raise_checked" && e.data.symbol === s && e.data.cut !== true).length;
        assert.equal(times, 0, `seed ${seed} ${s}: asked about ${times} times after it was told`);
        if (overlapped) refusedLate.push(g! - b!);
      }
      const most = (overlapped ? Infinity : 0) + (p.hang.length === 0 ? 1_100 : 100 + waited + (cut ? 100 : 0) + (again ? 1_000 : 0) + ahead);
      const late = Math.min(g! - b!, bySync ? g! - on.toSync.get(s)! - (b! - off.toSync.get(s)!) : Infinity);
      if (late > 1_100) sums.push([late, waited > 0 ? "raise" : "", cut ? "a lookup left" : "", again ? "restart" : "", behind ? "another's sale" : ""].filter(Boolean).join(" + "));
      assert.ok(late <= most, `seed ${seed} ${s}: ${g} ms with raises, ${b} without, at most ${most} later allowed (${JSON.stringify([...p.loss].find(([, l]) => l.some((x) => x.sym === s)))}, mode ${p.mode}, restart ${[...p.restart]}, down ${JSON.stringify([...p.down])}, silent ${p.silent}, hang ${JSON.stringify(p.hang)})`);
    }
    longOn = Math.max(longOn, on.longest);
    longOff = Math.max(longOff, off.longest);
    // (Not with refused sales: which of them are still stuck at an alert's moment differs either way.)
    if (how !== "refused") assert.deepEqual(on.alerts.filter((t) => /Michael/.test(t)).length <= off.alerts.filter((t) => /Michael/.test(t)).length, true, `seed ${seed}: ${JSON.stringify(on.alerts)} against ${JSON.stringify(off.alerts)}`);
  }
  // (Refused sales: the tries go on at the same pace with trailing on, within a tenth; a wait added to every stuck retry shows here.)
  if (how === "refused" && tries.off >= 50) assert.ok(tries.on >= tries.off * 0.9, `refused tries: ${tries.on} with raises, ${tries.off} without`);
  if (refusedLate.length >= 20) assert.ok(refusedLate.reduce((a, b) => a + b, 0) / refusedLate.length <= 2_000, `refused sales: later on average ${refusedLate.reduce((a, b) => a + b, 0) / refusedLate.length} ms`);
  // (Not with refused sales: their waits move the simulator's one clock for seconds on end with no pass between; seed 14: 17.85 s, all of it such waits.)
  assert.ok(how === "refused" || longOn <= longOff + 1_100, `the syncs are stretched: ${longOn} ms between two with raises, ${longOff} without`);
  over.sort((a, b) => a - b);
  console.log(`random r2: ${raises} raises, ${events} losses (${syncFound} of them found by the 10 s sync), ${over.length} protected later than without raises (most ${over.at(-1) ?? 0} ms later), ${waits} waits stored, ${checked} stops looked up, longest between two syncs ${longOn} ms (without ${longOff})${SAYS[how]}${price8.placed > 0 ? `; ${price8.placed} stops and pairs placed, ${price8.raised} of them after a raise, below the raised stop in force: ${price8.atWindow1} with its state not written, ${price8.atWindow2} with the state not read yet` : ""}${jumped > 0 ? `; ${jumped} waits with a clock jump inside` : ""}${refusedLate.length > 0 ? `; ${refusedLate.length} met refused sales: later than without raises on average ${Math.round(refusedLate.reduce((a, b) => a + b, 0) / refusedLate.length)} ms, most ${Math.max(...refusedLate)}, least ${Math.min(...refusedLate)}` : ""}${alones > 0 ? `; ${alones} lost their stop alone, told` : ""}${sums.length > 0 ? `; over 1.1 s later (ms, and what it came from): ${sums.join("; ")}` : ""}`);
});
