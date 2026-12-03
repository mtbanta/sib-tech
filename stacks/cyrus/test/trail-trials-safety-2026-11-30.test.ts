// The trail trials' safety (tools/trail-trials-core.mjs), after the reviews' round 1: the position limit, the loss stop, unclear buys, crashes and
// records, lagging lists, replaces that settle late, and the run's own rules. Fake Alpaca, virtual clock, no network. Paper only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as T from "../tools/trail-trials-core.mjs";
import { fuzzTrial } from "./trail-trials-fuzz.ts";
import { buys, flat, invariants, rig, sells, START, type Rig } from "./trail-trials-rig.ts";

// A runner on the rig's fake with its requests wrapped.
const wrapped = (r: Rig, http: (x: any, next: (x: any) => Promise<any>) => Promise<any>, more: any = {}) => {
  const next = r.a.http;
  return new T.TrailRunner({ ...(r.runner as any).d, http: (x: any) => http(x, next), ...more });
};
const judged = (row: any) => T.judgeRow(row);
const why = (row: any) => `${row.ended} ${JSON.stringify(judged(row).checks)} ${JSON.stringify(row.final)}`;

// ---- B1: the day's largest position ----
test("position limit: exactly at the limit is allowed, one cent over is not", { timeout: 120_000 }, async () => {
  const p = { base: 50, ask: 50.02, trade: 50.01 };
  assert.equal(T.buyCost(p, 1), 50.28, "the ask plus half a percent, rounded up to the cent");
  assert.ok(Math.abs(T.buyCost(p, 3) - 150.84) < 1e-9);
  for (const [limit, n] of [[50.28, 1], [50.27, 0]] as const) {
    const r = rig();
    r.a.price = () => 50.01;
    r.db.day = { ...r.db.day, limits: { ...r.db.day.limits, maxPositionUsd: limit } };
    r.runner.symbols = ["AAA"];
    // bid 50.00, ask 50.02: cost 50.28
    const row = await r.runner.trial("K2", 1);
    assert.equal(buys(r).length, n, `${limit} ${row.ended}`);
    if (!n) assert.equal(row.notRun, T.NO_FIT);
    flat(r);
  }
});

test("position limit: K4 takes a stock that fits three shares; when none fits it is not run, and not a fail", { timeout: 120_000 }, async () => {
  const r = rig();
  r.db.day = { ...r.db.day, limits: { ...r.db.day.limits, maxPositionUsd: 140 } }; // 3 of AAA (50) cost 151, 3 of CCC (33) cost 100
  await r.runner.run();
  const k4s = buys(r).filter((b) => b.body.qty === "3");
  assert.ok(k4s.length >= 1 && k4s.every((b) => b.body.symbol === "CCC"), JSON.stringify(k4s.map((b) => b.body.symbol)));
  invariants(r);
  flat(r);
  const none = rig();
  none.db.day = { ...none.db.day, limits: { ...none.db.day.limits, maxPositionUsd: 60 } };
  const res = await none.runner.run();
  assert.equal(buys(none).filter((b) => b.body.qty === "3").length, 0);
  assert.ok(buys(none).every((b) => b.body.symbol !== "BBB"), "one share of BBB is over 60 dollars");
  assert.equal(none.trials().filter((x) => x.trial === "K4").length, 1, "not tried again");
  assert.equal(res.criteria.K4.verdict, "not settled");
  assert.match(res.criteria.K4.why, /no symbol fits/);
  assert.notEqual(res.criteria.uncapped.state, "MET");
  flat(none);
});

test("position limit: lowered during the run, or the price rising between the choice and the buy, stops the buy", { timeout: 120_000 }, async () => {
  const r = rig();
  let n = 0;
  const run = wrapped(r, (x, next) => next(x), {
    record: (x: any) => {
      r.rows.push(x);
      if (x.event === "trial" && ++n === 1) r.db.day = { ...r.db.day, limits: { ...r.db.day.limits, maxPositionUsd: 10 } };
    },
  });
  await run.run();
  assert.equal(buys(r).length, 1);
  flat(r);
  const j = rig();
  let looks = 0;
  const jr = wrapped(j, async (x, next) => {
    if (x.host === "data" && ++looks === 2) j.a.price = () => 248.9; // chosen at 50, then far up
    return next(x);
  });
  jr.symbols = ["AAA"];
  const row = await jr.trial("K4", 1);
  assert.equal(buys(j).length, 0);
  assert.equal(row.notRun, T.NO_FIT);
  assert.equal(j.rows.filter((x) => x.event === "begin").length, 0);
});

// ---- B2: the loss stop ----
test("loss stop: a stored event today, or a loss at the limit, or anything unreadable, refuses, before the start and between trials", { timeout: 120_000 }, async () => {
  const cases: Array<[(r: Rig) => void, RegExp]> = [
    [(r) => (r.db.lossStopEvents = 1), /loss stop was reached/],
    [(r) => (r.db.lossStopEvents = null), /events could not/],
    [(r) => (r.a.equity = "15500.00"), /at or past/],
    [(r) => (r.a.equity = null), /equity could not/],
    [(r) => r.a.faults.push({ when: (x) => x.path === "/v2/account", what: "refuse", message: "account SECRETACCT99 not authorized" }), /equity could not/],
    [(r) => r.a.faults.push({ when: (x) => x.path === "/v2/account", what: "500", message: "SECRETACCT99" }), /equity could not/],
    [(r) => (r.db.day = { ...r.db.day, limits: {} }), /largest position could not/],
    [(r) => (r.a.noShorting = false), /no-shorting/],
    [(r) => r.a.faults.push({ when: (x) => x.path === "/v2/account/configurations", what: "refuse", message: "SECRETACCT99" }), /no-shorting/],
  ];
  for (const [set, re] of cases) {
    const r = rig();
    set(r);
    const res = await r.runner.run();
    assert.match(res.refused.join(), re);
    assert.equal(buys(r).length, 0);
    invariants(r); // the account number is nowhere
  }
  // Just inside the limit: allowed.
  const ok = rig();
  ok.a.equity = "15500.01";
  assert.equal((await ok.runner.run({ checkOnly: true })).refused, null);
  // Between trials.
  for (const [set, re] of [cases[0]!, cases[2]!]) {
    const r = rig();
    let n = 0;
    const run = wrapped(r, (x, next) => next(x), {
      record: (x: any) => {
        r.rows.push(x);
        if (x.event === "trial" && ++n === 1) set(r);
      },
    });
    await run.run();
    assert.match(run.stopReason!, re);
    assert.equal(buys(r).length, 1);
    flat(r);
  }
});

// ---- B4: unclear buys, crashes, records, the last look ----
test("an unclear buy that lands late (6 s and 12 s after) is found, cleaned up, and the run stops; a 429 on a buy is Alpaca's definite no", { timeout: 120_000 }, async () => {
  for (const late of [1_000, 7_000]) {
    const r = rig();
    let n = 0;
    const run = wrapped(r, async (x, next) => {
      if (x.method !== "POST" || x.body.side !== "buy" || n++ > 0) return next(x);
      await r.clock.sleep(5_000);
      void r.clock.sleep(late).then(() => next(x));
      throw new Error("timeout");
    });
    const res = await run.run();
    assert.equal(n, 1, "never sent again");
    assert.match(run.stopReason!, /buy got no clear answer/);
    assert.equal(r.trials().length, 1);
    assert.equal(r.trials()[0].cleanup.flat, true, JSON.stringify(r.trials()[0].cleanupNotes));
    assert.equal(res.notFlat, false);
    flat(r);
    assert.deepEqual(r.a.oversells, []);
  }
  const lost = rig();
  lost.a.faults.push({ when: (x) => x.method === "POST" && x.body.side === "buy", what: "timeout", times: 1 });
  const res = await lost.runner.run();
  assert.equal(res.notFlat, true, "not found in 15 s is not flat");
  assert.ok(lost.trials()[0].cleanupMs >= T.UNCLEAR_BUY_MS);
  const lookups = lost.a.log.filter((x) => /by_client_order_id/.test(x.path)).map((x) => x.t);
  assert.ok(lookups.length >= 5);
  assert.ok(lookups[4]! - lookups[3]! > lookups[2]! - lookups[1]! || lookups[3]! - lookups[2]! > lookups[2]! - lookups[1]!, "gaps grow");
  assert.ok(lost.said.some((s) => /^NOT FLAT/.test(s)));
  assert.ok(lost.said.some((s) => /a buy of 1 AAA got no clear answer.*may still land/.test(s)));
  assert.equal(res.criteria.uncapped.state, "NOT MET");
  const limited = rig();
  limited.a.faults.push({ when: (x) => x.method === "POST" && x.body.side === "buy", what: "429", times: 1 });
  assert.equal((await limited.runner.run()).notFlat, false);
});

test("the last look: shares that appear after the last trial, or that a guard finds between trials, are NOT FLAT", { timeout: 120_000 }, async () => {
  const r = rig({ maxMs: 100_000 });
  const run = wrapped(r, (x, next) => next(x), {
    record: (x: any) => {
      r.rows.push(x);
      if (x.event === "trial" && x.trial === "K1") r.a.pos.set("ZZZ", 7);
    },
  });
  const res = await run.run();
  assert.equal(res.notFlat, true);
  assert.equal(r.end().finalFlat, false);
  assert.match(r.end().notFlatSeen, /7 ZZZ/);
  assert.ok(r.said.some((s) => /^NOT FLAT/.test(s)) && r.said.some((s) => /7 ZZZ/.test(s)), r.said.join("\n"));
  assert.equal(res.criteria.uncapped.state, "NOT MET");
  // Found by the guard, gone by the end: still said.
  const g = rig();
  const gr = wrapped(g, (x, next) => next(x), {
    record: (x: any) => {
      g.rows.push(x);
      if (x.event === "trial") g.a.pos.set("ZZZ", 7);
    },
  });
  let reads = 0;
  const next = g.a.http;
  (gr as any).d.http = async (x: any) => {
    if (x.path === "/v2/positions" && g.a.pos.has("ZZZ") && ++reads > 4) g.a.pos.delete("ZZZ");
    return next(x);
  };
  const gres = await gr.run();
  assert.equal(g.end().finalFlat, true);
  assert.equal(gres.notFlat, true);
  // Unread at the end: not shown to be flat.
  const u = rig({ maxMs: 60_000 });
  const ur = wrapped(u, (x, n2) => n2(x), {
    record: (x: any) => {
      u.rows.push(x);
      if (x.event === "trial") u.a.faults.push({ when: (y) => y.path === "/v2/positions", what: "500" });
    },
  });
  const ures = await ur.run();
  assert.equal(u.end().finalFlat, null);
  assert.equal(u.end().notFlatSeen, null, "unread is not seen");
  assert.equal(ures.notFlat, true);
  assert.equal(ures.criteria.cleanups.verdict, "not settled");
  // The same, read again by the end: the guard's unread look still keeps it from a pass, and it is said.
  const w = rig();
  let trials = 0;
  const wr = wrapped(w, (x, n2) => n2(x), {
    record: (x: any) => {
      w.rows.push(x);
      if (x.event === "trial" && ++trials === 1) w.a.faults.push({ when: (y) => y.path === "/v2/positions", what: "500", times: 4 });
    },
  });
  const wres = await wr.run();
  assert.equal(w.end().finalFlat, true);
  assert.equal(w.end().guardUnread, true);
  assert.equal(wres.notFlat, true);
  assert.equal(wres.criteria.cleanups.verdict, "not settled");
});

test("records: no begin row, no buy; a row that cannot be written stops the run and is never a pass", { timeout: 120_000 }, async () => {
  const b = rig({ recordFails: (x) => x.event === "begin" });
  const br = await b.runner.run();
  assert.equal(buys(b).length, 0);
  assert.match(b.runner.stopReason!, /record could not be written/);
  assert.equal(br.broken, true);
  for (const ev of ["trial", "ids", "end"]) {
    const r = rig({ recordFails: (x) => x.event === ev });
    const res = await r.runner.run();
    assert.equal(res.broken, true, ev);
    assert.notEqual(res.criteria.cleanups.verdict, "pass", ev);
    assert.notEqual(res.criteria.uncapped.state, "MET", ev);
    if (ev !== "end") assert.equal(buys(r).length, 1, ev);
    flat(r);
  }
  const s = rig({ recordFails: (x) => x.event === "start" });
  assert.match((await s.runner.run()).refused.join(), /record could not be written/);
});

test("a crash in the middle: the run still ends with its last look and an end row that says so, never a pass", { timeout: 120_000 }, async () => {
  const r = rig();
  let n = 0;
  const run = wrapped(r, (x, next) => next(x), {
    say: (m: string) => {
      if (/^K\d run/.test(m) && ++n === 2) throw new Error("boom");
      r.said.push(m);
    },
  });
  const res = await run.run();
  assert.equal(r.end().crashed, "boom");
  assert.equal(r.end().finalFlat, true);
  assert.equal(res.broken, true);
  assert.equal(res.criteria.cleanups.verdict, "not settled");
  flat(r);
});

// ---- group 2, 2: no false fails when Alpaca works correctly but slowly ----
test("lists and positions 1 to 6 s behind: no trial fails, every one ends flat, nothing is sold twice", { timeout: 120_000 }, async () => {
  for (const [open, pos] of [[1_000, 1_000], [3_500, 0], [0, 3_500], [5_000, 5_000], [6_000, 6_000], [6_000, 0], [0, 6_000]] as const)
    for (const kind of ["K1", "K2", "K3", "K4", "K6", "K8", "K9"]) {
      const r = rig();
      r.a.openLagMs = open;
      r.a.posLagMs = pos;
      r.a.partialQty = kind === "K4" ? 1 : 0;
      r.runner.symbols = ["AAA"];
      const row = await r.runner.trial(kind, 1, { triggerToo: true });
      assert.notEqual(judged(row).verdict, "fail", `${kind} ${open}/${pos}: ${why(row)}`);
      assert.equal(row.cleanup.flat, true, `${kind} ${open}/${pos}: ${JSON.stringify(row.cleanupNotes)}`);
      assert.equal(row.surprise, null, `${kind} ${open}/${pos}`);
      invariants(r);
      flat(r);
    }
});

test("a replace that takes effect late (0.3 to 4 s): no trial fails, every one ends flat", { timeout: 300_000 }, async () => {
  for (const ms of [300, 1_200, 4_000])
    for (const kind of ["K1", "K2", "K3", "K4", "K6", "K7", "K8", "K9"]) {
      const r = rig();
      r.a.pendingReplaceMs = ms;
      r.a.partialQty = kind === "K4" ? 1 : 0;
      r.runner.symbols = ["AAA"];
      const row = await r.runner.trial(kind, 1, { triggerToo: true, delayMs: 25 });
      assert.notEqual(judged(row).verdict, "fail", `${kind} ${ms}: ${why(row)} ${JSON.stringify(row.k7)}`);
      assert.equal(row.cleanup.flat, true, `${kind} ${ms}: ${JSON.stringify(row.cleanupNotes)}`);
      invariants(r);
      flat(r);
    }
});

test("200, then rejected because the order before it filled first: the one that filled is judged", { timeout: 120_000 }, async () => {
  // K2: the first move fills while the second is on its way.
  const r = rig();
  r.a.limitFillMs = 6_400; // the first move rests past its 5 s wait and fills as the second settles
  r.a.pendingReplaceMs = 0;
  let moves = 0;
  const run = wrapped(r, async (x, next) => {
    if (x.method === "PATCH" && x.body.limit_price) {
      if (++moves === 2) r.a.pendingReplaceMs = 3_000;
    }
    return next(x);
  });
  run.symbols = ["AAA"];
  const row = await run.trial("K2", 1);
  assert.equal(moves, 2, row.ended);
  assert.equal(row.final.rejected.length, 1, why(row));
  assert.equal(row.final.tp.id, row.moves[0].newId);
  assert.equal(judged(row).verdict, "pass", why(row));
  flat(r);
  // K1: a later trigger raise rejected because the earlier raised stop filled.
  const k = rig();
  let raises = 0;
  let t0 = 0;
  k.a.price = (_s, t) => (raises < 2 ? 50 : raises === 2 ? 50 + Math.min(0.5, ((t - (t0 ||= t)) / 1_000) * 0.02) : 49.9);
  const kr = wrapped(k, async (x, next) => {
    if (x.method === "PATCH" && x.body.stop_price && ++raises === 3) k.a.pendingReplaceMs = 3_000;
    return next(x);
  });
  kr.symbols = ["AAA"];
  const krow = await kr.trial("K1", 1);
  assert.equal(raises, 3, why(krow));
  assert.equal(krow.final.stop.id, krow.raises[1].newId, why(krow));
  assert.equal(judged(krow).verdict, "pass", why(krow));
  flat(k);
});

test("a triggered stop, as measured: stamped submitted after its take-profit's cancel (4 ms to 7.7 s), sold up to 10 s later; never a fail, and watched until it sells", { timeout: 120_000 }, async () => {
  for (const [submit, sell, want] of [[4, 2_000, "pass"], [70, 4_200, "pass"], [2_500, 2_000, null], [7_671, 2_000, null], [40, 10_000, "not settled"], [40, 20_000, "not settled"]] as const) {
    const r = rig();
    r.a.triggerSubmitMs = submit;
    r.a.stopFillMs = sell;
    let raises = 0;
    r.a.price = () => (raises >= 2 ? 49.9 : 50); // the second raise triggers at once
    const run = wrapped(r, (x, next) => {
      if (x.method === "PATCH" && x.body.stop_price) raises++;
      return next(x);
    });
    run.symbols = ["AAA"];
    const row = await run.trial("K1", 1);
    assert.notEqual(judged(row).verdict, "fail", `${submit}/${sell} ${why(row)}`);
    if (want) assert.equal(judged(row).verdict, want, `${submit}/${sell} ${why(row)}`);
    assert.equal(row.final.stop.status, "filled", `${submit}/${sell}: watched until it sold`);
    assert.equal(raises, 2, "no further raise over a stop that is selling");
    assert.ok(row.watch.some((w: any) => Date.parse(w.at) >= Date.parse(row.final.stop.filled_at)) || row.watch.at(-1).stop === "filled", "its sale was seen in the watch itself");
    assert.ok(row.final.spread.cancelToSoldMs >= submit + sell - 200, JSON.stringify(row.final.spread));
    assert.ok(row.final.stop.submitted_at > row.final.tp.canceled_at);
    assert.equal(row.cleanup.sales, 0);
    flat(r);
  }
});

test("a triggered stop that does not sell in the watch time: no raise is sent over it, the clean-up ends it, not settled", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.stopFillMs = 600_000;
  let raises = 0;
  let t0 = 0;
  r.a.price = (_s, t) => (raises < 2 ? 50 : t - (t0 ||= t) < 1_000 ? 49.9 : 50.5); // triggers, then the price is back above
  const run = wrapped(r, (x, next) => {
    if (x.method === "PATCH" && x.body.stop_price) raises++;
    return next(x);
  });
  run.symbols = ["AAA"];
  const row = await run.trial("K1", 1);
  assert.equal(raises, 2, why(row));
  assert.equal(judged(row).verdict, "not settled", why(row));
  assert.ok(row.bodyMs <= T.LIMIT_MS.K1! - T.CLEANUP_MS + 1_000);
  assert.equal(row.cleanup.flat, true);
  flat(r);
});

test("the final look waits 8 s for a slow list, and counts only steady live orders as left open", { timeout: 120_000 }, async () => {
  const run1 = async (clearsAfterMs: number, status?: string) => {
    const r = rig();
    let stale: any = null;
    let at = 0;
    const run = wrapped(r, async (x, next) => {
      const a = await next(x);
      if (x.method === "PATCH" && x.body.limit_price) (stale = a.json), (at = r.clock.t);
      if (stale && /status=open/.test(x.path) && r.clock.t - at < clearsAfterMs && r.trials().length === 0 && !(run as any).ctx?.row.final?.complete) return { ...a, json: [stale] };
      if (status && stale && x.path.startsWith(`/v2/orders/${stale.id}`) && (run as any).ctx?.row.final?.openLeft) return { ...a, json: { ...a.json, status } };
      return a;
    });
    run.symbols = ["AAA"];
    return run.trial("K2", 1);
  };
  const slow = await run1(8_000);
  assert.equal(judged(slow).verdict, "pass", why(slow));
  const never = await run1(60_000);
  assert.equal(judged(never).verdict, "not settled");
  for (const st of ["pending_cancel", "pending_replace"]) {
    const p = await run1(60_000, st);
    assert.equal(p.final.openConfirmed, 0, st);
    assert.equal(judged(p).verdict, "not settled", why(p));
  }
  const live = await run1(60_000, "new");
  assert.equal(live.final.openConfirmed, 1);
  assert.equal(judged(live).verdict, "fail");
});

test("K1 with a price that never falls reads no price fall, by whole reads inside its limit; a stop the price reached that did not sell does not", { timeout: 120_000 }, async () => {
  for (const lag of [0, 2_000]) {
    const r = rig();
    r.a.price = () => 50;
    r.a.listLagMs = lag;
    r.runner.symbols = ["AAA"];
    const row = await r.runner.trial("K1", 1);
    assert.equal(T.k1Category(row), "no fall", `${T.k1Why(row)} ${why(row)}`);
    assert.ok(row.raises.length >= 2 && row.watch.length >= 3 && row.watch.every((x: any) => x.price === null || x.price > x.stopPrice) && row.watch.some((x: any) => x.price !== null));
    assert.ok(row.bodyMs <= T.LIMIT_MS.K1! - T.CLEANUP_MS);
    const firstCancel = r.a.log.find((x) => x.method === "DELETE")!.t;
    assert.equal(r.a.log.filter((x) => x.path === "/v2/positions/AAA" && x.t < firstCancel).length, 1, "a waiting stop is a whole look: one is enough");
    assert.equal(row.cleanup.flat, true);
    invariants(r);
    flat(r);
  }
  // The price falls through the raised stop and Alpaca (made up) does nothing.
  const d = rig();
  let raises = 0;
  d.a.price = () => (raises >= 2 ? 49.5 : 50);
  d.a.stopsIgnore = true;
  const run = wrapped(d, (x, next) => {
    if (x.method === "PATCH" && x.body.stop_price) raises++;
    return next(x);
  });
  run.symbols = ["AAA"];
  const row = await run.trial("K1", 1);
  assert.equal(T.k1Category(row), "other", why(row));
  assert.match(T.k1Why(row), /the price reached the raised stop and no sale was seen/);
  flat(d);
});

test("a whole run with no price fall: K1 is tried 3 times and more, the uncapped steps follow K4", { timeout: 120_000 }, async () => {
  for (const part of [1, 0]) {
    const r = rig();
    r.a.price = (s, t) => (s === "AAA" ? 50 : s === "BBB" ? 120 : 33) + 0.0001 * ((t - START) / 1_000);
    const run = wrapped(r, (x, next) => {
      if (x.method === "POST" && x.body.qty === "3") r.a.partialQty = part;
      return next(x);
    });
    const res = await run.run();
    assert.ok(r.trials().filter((x) => x.trial === "K1").length >= 3);
    assert.ok(r.trials().filter((x) => x.trial === "K8").length >= 3);
    assert.ok(r.trials().filter((x) => x.trial === "K8" && x.raises.length > 1).length <= 2, "the stop-only trigger is tried in at most the first two runs");
    assert.equal(res.criteria.K1.noFallOnly, true, res.criteria.K1.why);
    assert.equal(res.criteria.uncapped.state, part ? "MET" : "NOT SETTLED", res.criteria.uncapped.text);
    if (part) assert.ok(r.said.some((x) => /^UNCAPPED TEST STEPS: MET .*step 1 not settled \(no price fall\): allowed by Michael's decision of 5:50 PM; not a pass/.test(x)));
    invariants(r);
    flat(r);
  }
});

test("a K1 or K2 not settled is repeated after the reserved trials and before K7 and K9", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.quoteAgeMs = 30_000; // no fresh price while the first two K1 runs look for one
  const run = wrapped(r, (x, next) => next(x), {
    record: (x: any) => {
      r.rows.push(x);
      if (x.event === "trial" && x.trial === "K1" && x.run === 2) r.a.quoteAgeMs = 500;
    },
  });
  await run.run();
  const kinds = r.trials().map((x) => x.trial);
  const k1s = kinds.flatMap((k, i) => (k === "K1" ? [i] : []));
  // The first two K1 runs bought nothing, the third (after K4) passed: a fourth comes before K7 and K9.
  assert.ok(k1s.length >= 4, kinds.join(" "));
  assert.ok(k1s[3]! > kinds.lastIndexOf("K8"), kinds.join(" "));
  for (const k of ["K7", "K9"]) if (kinds.includes(k)) assert.ok(kinds.indexOf(k) > k1s[3]!, kinds.join(" "));
  assert.equal(T.overall(r.rows).K1!.passes >= 2, true);
  flat(r);
  const good = rig();
  await good.runner.run();
  assert.deepEqual(good.trials().map((x) => x.trial).slice(0, 12), T.PLAN.map((s) => s.kind), "nothing to repeat: the plan as written");
});

test("an entry partly filled when its 8 s end is not called not run", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.fillMs = 30_000;
  const run = wrapped(r, async (x, next) => {
    const a = await next(x);
    if (x.method === "GET" && x.path.startsWith("/v2/orders/") && a.json?.side === "buy" && a.json.status === "accepted") return { ...a, json: { ...a.json, status: "partially_filled", filled_qty: "1" } };
    return a;
  });
  run.symbols = ["AAA"];
  const row = await run.trial("K4", 1);
  assert.match(row.ended, /did not fill within 8 s/);
  assert.equal(row.notRun, null);
  assert.equal(T.k4Category(row), "other");
});

test("a final look cut short (a 429, an interruption, the time limit) is not a final state: not settled", { timeout: 120_000 }, async () => {
  for (const how of ["429", "stop", "time"] as const) {
    const r = rig();
    r.a.stopSurvivesTakeProfit = true; // would be a fail if this half look counted
    let finals = 0;
    const run = wrapped(r, async (x, next) => {
      if (/^\/v2\/positions\/AAA/.test(x.path) && ++finals === 1) {
        if (how === "429") r.a.faults.push({ when: (y) => y.path.startsWith("/v2/positions/"), what: "429", times: 1 });
        if (how === "stop") run.stop("interrupted (SIGHUP)");
        if (how === "time") await r.clock.sleep(60_000);
      }
      return next(x);
    });
    run.symbols = ["AAA"];
    const row = await run.trial("K2", 1);
    assert.equal(row.final.complete, false, how);
    assert.equal(judged(row).verdict, "not settled", `${how} ${why(row)}`);
    assert.equal(row.cleanup.flat, true);
    flat(r);
  }
});

test("Alpaca misbehaving (made up): the take-profit dropped at a raise, the stop dropped at a move, are fails, still flat", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.dropStopAt = "raise";
  r.runner.symbols = ["AAA"];
  const row = await r.runner.trial("K1", 1);
  assert.equal(judged(row).checks.takeProfitCancelled, false, `it sold, but the take-profit went at the first raise: ${why(row)}`);
  assert.equal(judged(row).verdict, "fail");
  flat(r);
  const n = rig();
  n.a.dropStopAt = "raise";
  n.a.price = (_s, t) => 50 + Math.min(0.9, ((t - START) / 1_000) * 0.03); // always rising: the raised stop is never reached
  n.runner.symbols = ["AAA"];
  const nr = await n.runner.trial("K1", 1);
  assert.equal(judged(nr).checks.takeProfitKeptByRaise, false, why(nr));
  assert.equal(judged(nr).checks.raisedStopSold, false, "still held 10 s after its take-profit was cancelled");
  flat(n);
  for (const kind of ["K2", "K4"]) {
    const m = rig();
    m.a.dropStopAt = "part-before";
    m.a.partialQty = kind === "K4" ? 1 : 0;
    m.runner.symbols = ["AAA"];
    const mr = await m.runner.trial(kind, 1);
    assert.equal(judged(mr).verdict, "fail", why(mr));
    assert.equal(mr.cleanup.flat, true);
    flat(m);
  }
});

test("K4, K2: both exits dropped by Alpaca after a raise, the move then refused, or never sent: a fail, still flat, and a later passing run does not undo it", { timeout: 120_000 }, async () => {
  for (const kind of ["K4", "K2", "K6"])
    for (const how of ["refused", "no price", "price at the take-profit"] as const) {
      const r = rig();
      r.a.dropBothAt = "raise";
      let raised = 0;
      const run = wrapped(r, async (x, next) => {
        if (x.method === "PATCH" && x.body.stop_price) raised = r.clock.t;
        if (how === "no price" && raised && r.clock.t - raised > 1_000) r.a.quoteAgeMs = 60_000;
        if (how === "price at the take-profit") r.a.price = (_s, t) => (raised && t - raised > 1_400 ? 61 : 50);
        return next(x);
      });
      run.symbols = ["AAA"];
      const row = await run.trial(kind, 1);
      assert.equal(row.moves.some((m: any) => m.ok), false);
      assert.equal(row.moves.length, how === "refused" ? 1 : 0, `${kind} ${how}`);
      if (how === "no price") assert.equal(row.ended, "no fresh price");
      assert.equal(judged(row).verdict, "fail", `${kind} ${how}: ${why(row)} ${JSON.stringify(row.k4)}`);
      assert.equal(row.cleanup.flat, true);
      flat(r);
      if (kind !== "K4") continue;
      r.a.dropBothAt = null;
      r.a.quoteAgeMs = 500;
      r.a.partialQty = 1;
      r.a.price = (_s, t) => 33 + 0.06 * Math.sin(t / 1_300);
      const again = rig();
      again.a.partialQty = 1;
      again.runner.symbols = ["AAA"];
      const ok = await again.runner.trial("K4", 2);
      assert.equal(judged(ok).verdict, "pass", why(ok));
      assert.equal(T.overall([row, ok]).K4!.verdict, "fail");
    }
});

test("both exits dropped, and the trial cut short (stopped, a 429) before its own reads: a fail, still flat; intact exits cut short: not settled", { timeout: 120_000 }, async () => {
  for (const kind of ["K1", "K2", "K4"])
    for (const drop of [true, false])
      for (const how of ["stop", "429"] as const) {
        const r = rig();
        r.a.dropBothAt = drop ? "raise" : null;
        r.a.price = () => 50;
        let raised = 0;
        const run = wrapped(r, (x, next) => {
          if (x.method === "PATCH" && x.body.stop_price) raised ||= r.clock.t;
          if (raised && r.clock.t - raised > 1_450 && !(run as any).stopReason) {
            if (how === "stop") run.stop("interrupted (SIGHUP)");
            else r.a.faults.push({ when: () => true, what: "429", times: 1 });
          }
          return next(x);
        });
        run.symbols = ["AAA"];
        const row = await run.trial(kind, 1);
        assert.notEqual(row.ended, "complete");
        assert.equal(judged(row).verdict, drop ? "fail" : "not settled", `${kind} ${drop} ${how}: ${row.ended} ${JSON.stringify(row.beforeCleanup)} ${JSON.stringify(judged(row).checks)}`);
        assert.equal(row.cleanup.flat, true);
        flat(r);
      }
});

test("a stop that reads ended only because the take-profit just sold is not a dropped stop: the take-profits are read again after the stops", { timeout: 120_000 }, async () => {
  const r = rig();
  const o = (id: string, status: string) => [id, { id, status, filled_qty: "0", replaced_by: null }] as const;
  const ctx: any = { row: { raises: [], moves: [], sends: [], cleanupNotes: [] }, known: new Map([o("s", "canceled"), o("t", "new")]), unclear: new Set(), stopIds: ["s"], tpIds: ["t"], cancelsSent: 0 };
  (r.runner as any).req = async () => ({ ok: true, json: { id: "t", status: "filled", filled_qty: "1" } });
  await (r.runner as any).beforeCleanup(ctx);
  assert.equal(ctx.row.beforeCleanup.tps[0].filled_qty, "1");
  assert.equal(ctx.row.beforeCleanup.stops[0].status, "canceled");
});

test("K1's third raise overtaken by its stop, the sale still working when the trial ends, or cut by a 429 mid-sale: never a drop, not settled, still flat (the true drop is the test above)", { timeout: 120_000 }, async () => {
  for (const how of ["slow sale", "429"] as const) {
    const r = rig();
    r.a.stopFillMs = how === "slow sale" ? 600_000 : 60_000;
    let raises = 0;
    let t0 = 0;
    let third = Infinity;
    r.a.price = (_s, t) => (t - third > 500 ? 49.5 : raises < 2 ? 50 : 50 + Math.min(0.5, ((t - (t0 ||= t)) / 1_000) * 0.02));
    const run = wrapped(r, async (x, next) => {
      if (x.method === "PATCH" && x.body.stop_price && ++raises === 3) (r.a.pendingReplaceMs = 3_000), (third = r.clock.t); // the stop triggers before this one takes effect
      if (how === "429" && raises === 3 && !(run as any).stopReason && x.method === "GET" && [...r.a.orders.values()].some((o: any) => o.status === "rejected")) r.a.faults.push({ when: () => true, what: "429", times: 1 });
      return next(x);
    });
    run.symbols = ["AAA"];
    const row = await run.trial("K1", 1);
    assert.equal(raises, 3);
    assert.ok([...r.a.orders.values()].some((o: any) => o.status === "rejected"), "the third was overtaken");
    assert.notEqual(judged(row).verdict, "fail", `${how}: ${why(row)} ${JSON.stringify(row.beforeCleanup)}`);
    assert.notEqual(T.k1Category(row), "no fall");
    assert.equal(row.cleanup.flat, true, JSON.stringify(row.cleanupNotes));
    flat(r);
  }
});

test("a move refused because the stop had just triggered (its take-profit already cancelled) is not a refusal of the move", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.stopFillMs = 3_000;
  let raised = 0;
  r.a.price = (_s, t) => (raised && t - raised > 1_700 && t - raised < 1_900 ? 49.4 : 50); // dips to the raised stop for a moment, just before the move
  const run = wrapped(r, (x, next) => {
    if (x.method === "PATCH" && x.body.stop_price) raised = r.clock.t;
    return next(x);
  });
  run.symbols = ["AAA"];
  const row = await run.trial("K2", 1);
  assert.equal(row.moves.length, 1);
  assert.equal(row.moves[0].refused, true);
  assert.equal(row.moves[0].oldAfter.status, "canceled");
  assert.equal(judged(row).verdict, "not settled", why(row));
  flat(r);
});

test("K1's early whole look needs a live take-profit and the share held", { timeout: 120_000 }, async () => {
  for (const what of ["take-profit", "share"] as const) {
    const r = rig();
    r.a.price = () => 50;
    let n = 0;
    const run = wrapped(r, async (x, next) => {
      const a = await next(x);
      const f = (run as any).ctx?.row.final;
      if (what === "share" && x.path === "/v2/positions/AAA" && ++n === 1) return { ...a, status: 404, json: { code: 40410000, message: "position does not exist" } };
      if (what === "take-profit" && f && !f.complete && a.json?.type === "limit" && a.json.side === "sell" && ++n === 1) return { ...a, json: { ...a.json, status: "pending_cancel" } };
      return a;
    });
    run.symbols = ["AAA"];
    const row = await run.trial("K1", 1);
    assert.equal(row.final.held, 1, what);
    assert.equal(row.final.tp.status, "new", what);
    assert.equal(T.k1Category(row), "no fall", `${what} ${T.k1Why(row)}`);
    flat(r);
  }
});

test("11 s are kept for K1's final look: a stop that triggers late and does not sell still gets a whole last look inside the limit", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.stopFillMs = 600_000;
  // The stop of the last raise triggers at about 38 s of the trial's 70 s: the watch for its sale would run into the limit.
  r.a.price = (_s, t) => (t - START > 37_500 ? 49.5 : 50);
  r.runner.symbols = ["AAA"];
  const row = await r.runner.trial("K1", 2);
  assert.equal(row.final?.complete, true, `${row.ended} ${row.bodyMs}`);
  assert.equal(row.ended, "complete");
  assert.ok(row.bodyMs <= T.LIMIT_MS.K1! - T.CLEANUP_MS);
  assert.equal(judged(row).verdict, "not settled", why(row));
  flat(r);
});

test("R5-1, seed 16: K4's take-profit sells whole between the stop's read and its own: the stop is read again, and the run is not a fail", { timeout: 120_000 }, async () => {
  for (const cancelMs of [2, 1_500, 8_000]) {
    const r = rig();
    r.a.siblingCancelMs = cancelMs;
    r.a.limitFillMs = 600_000; // it sells only when the test says
    r.a.price = () => 50;
    let armed = false;
    const run = wrapped(r, async (x, next) => {
      const k = (run as any).ctx?.row.k4;
      const a = await next(x);
      // The moment the stop has been read (held), the take-profit becomes sellable and sells before its own read.
      if (!armed && k && !k.polledPartial && a.json?.type === "stop" && a.json.status === "held" && !k.stopAfter && (run as any).ctx.row.moves.length >= 1) {
        armed = true;
        for (const o of r.a.orders.values()) if ((o as any).type === "limit" && (o as any).status === "new") (r.a as any).fill(o, 3, 50);
      }
      return a;
    });
    run.symbols = ["AAA"];
    const row = await run.trial("K4", 1);
    assert.equal(armed, true);
    assert.equal(row.k4.tpAfter.filled_qty, "3");
    assert.equal(T.k4Category(row), cancelMs <= 1_500 ? "no partial" : "fail", `${cancelMs}: ${JSON.stringify(row.k4.stopAfter)} ${row.k4.stopReadAt}`);
    flat(r);
  }
});

test("the order of the reads in the final look: a stop that ended because the take-profit sold after its own read is not a drop (the take-profit is read again)", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.price = () => 50;
  let last = 0;
  const run = wrapped(r, async (x, next) => {
    const f = (run as any).ctx?.row.final;
    if (f && !(run as any).ctx.cleared) ((run as any).ctx.cleared = true), ((run as any).sent = []); // room for the whole 8 s
    // Until the last look the stop reads held; then the take-profit sells just after its own read.
    const a = await next(x);
    if (f && !f.complete && a.json?.type === "limit" && a.json.side === "sell" && a.json.status === "new" && r.clock.t - ((run as any).ctx.finalSince ??= r.clock.t) > 7_500 && !last++)
      for (const o of r.a.orders.values()) if ((o as any).id === a.json.id) (r.a as any).fill(o, 1, 50);
    return a;
  });
  run.symbols = ["AAA"];
  r.a.limitFillMs = 600_000; // the move never fills by itself
  const row = await run.trial("K2", 1);
  assert.equal(last, 1, why(row));
  assert.equal(row.final.tp.status, "filled", why(row));
  assert.notEqual(judged(row).verdict, "fail", why(row));
  flat(r);
});

test("the 12 s look after a take-profit's cancel stays inside the trial's limit, and the look stays whole", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.price = () => 50;
  const run = wrapped(r, async (x, next) => {
    const a = await next(x);
    if (x.method === "PATCH" && x.body.limit_price) {
      await r.clock.sleep(27_000); // a very slow answer uses up the trial's time
      const o: any = r.a.orders.get(a.json.id);
      Object.assign(o, { status: "canceled", canceled_at: new Date(r.clock.t).toISOString() });
    }
    return a;
  });
  run.symbols = ["AAA"];
  const row = await run.trial("K2", 1);
  assert.equal(row.final?.complete, true, `${row.ended} ${row.bodyMs}`);
  assert.equal(row.final.stop.status, "held");
  assert.ok(row.bodyMs <= T.LIMIT_MS.K2! - T.CLEANUP_MS, `${row.bodyMs}`);
  assert.equal(judged(row).verdict, "not settled", why(row));
  flat(r);
});

test("a refused move: the runner reads its take-profit afterwards (live: a fail; unread: not settled)", { timeout: 120_000 }, async () => {
  for (const unread of [false, true]) {
    const r = rig();
    r.a.price = () => 50;
    let refused = 0;
    r.a.faults.push({ when: (x) => x.method === "PATCH" && Boolean(x.body.limit_price), what: "refuse", times: 1 });
    const run = wrapped(r, async (x, next) => {
      const a = await next(x);
      if (x.method === "PATCH" && x.body.limit_price) refused = 1;
      else if (refused === 1 && unread) {
        refused = 2;
        return { ...a, status: 500, json: null };
      } else if (refused === 1) refused = 2;
      return a;
    });
    run.symbols = ["AAA"];
    const row = await run.trial("K2", 1);
    assert.equal(row.moves[0].refused, true);
    assert.equal(row.moves[0].oldAfter?.status ?? null, unread ? null : "new");
    assert.equal(judged(row).verdict, unread ? "not settled" : "fail", why(row));
    flat(r);
  }
});

test("K1's watch price through the runner: a trade older than its quote, a rising price, reads no price fall; a trade from before the raise never counts", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.tradeAgeMs = 8_000; // the latest trade is always 8 s old (its price from then), the quote 0.5 s
  r.a.price = (_s, t) => 50 + Math.round(((t - START) / 1_000) * 1) / 100; // up 1 cent a second
  r.runner.symbols = ["AAA"];
  const row = await r.runner.trial("K1", 1);
  assert.ok(row.watch.some((w: any) => w.priceFrom === "bid"), JSON.stringify(row.watch));
  for (const w of row.watch) if (w.priceFrom === "trade") assert.ok(Date.parse(w.priceAt) > Date.parse(row.raises.find((x: any) => x.newId === w.id).answeredAt) + 1_000);
  assert.equal(T.k1Category(row), "no fall", T.k1Why(row));
  flat(r);
});

test("a raise rejected because the stop before it filled, the fill landing between the last reads of the two orders: not a fail (the new order is read first, then the old)", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.price = () => 50;
  const o = (id: string, status: string, x: any = {}) => ({ id, symbol: "AAA", side: "sell", type: "stop", status, qty: "1", filled_qty: "0", replaced_by: null, ...x });
  const row: any = { raises: [{ ok: true, oldId: "a", newId: "b", seenInForce: false, oldAfter: { status: "held", filled_qty: "0" } }] };
  const ctx: any = { row, known: new Map(), holds: [], deadline: START + 60_000 };
  let filled = false;
  // The old stop (it triggered, still reading held) fills right after whichever order is read first; Alpaca then rejects the new one.
  (r.runner as any).get = async (_c: any, id: string) => {
    const a = id === "a" ? o("a", filled ? "filled" : "held", filled ? { filled_qty: "1" } : {}) : o("b", "rejected");
    filled = true;
    return a;
  };
  await (r.runner as any).endOfRaises(ctx);
  assert.equal(row.raises[0].newAtEnd.status, "rejected");
  assert.equal(row.raises[0].oldAfter.status, "filled");
  // And a replaced read from before is not trusted when the new one was rejected: the old one is read again.
  const two: any = { raises: [{ ok: true, oldId: "a", newId: "b", seenInForce: false, oldAfter: { status: "pending_replace" } }] };
  await (r.runner as any).endOfRaises({ ...ctx, row: two });
  assert.equal(two.raises[0].oldAfter.status, "filled");
});

test("K9: the pair's stop leg is read again after its take-profit sold, not taken from that earlier read", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.siblingCancelMs = 3_000;
  r.a.hideLegReplacedBy = true; // the new leg is found only under the moved pair
  r.a.price = () => 50;
  r.runner.symbols = ["AAA"];
  const row = await r.runner.trial("K9", 1);
  assert.equal(row.final.stop.status, "canceled", why(row));
  assert.equal(judged(row).verdict, "pass", why(row));
  flat(r);
});

test("K1's watch counts the very quote a raise was priced from while it still stands", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.price = () => 50;
  r.a.quoteEveryMs = 8_000;
  r.a.tradeAgeMs = 9_500; // never from after a raise
  r.runner.symbols = ["AAA"];
  const row = await r.runner.trial("K1", 1);
  assert.ok(row.watch.some((w: any) => w.priceFrom === "bid" && Date.parse(w.priceAt) < Date.parse(row.raises.find((x: any) => x.newId === w.id).answeredAt)), JSON.stringify(row.watch));
  flat(r);
});

test("K1's watch never counts the standing quote of a raise priced from a trade", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.price = (_s, t) => (t - START < 1_500 ? 49.7 : 50); // the trade (9.5 s old) is far under the bid, so the raise is priced from the trade
  r.a.quoteEveryMs = 8_000;
  r.a.tradeAgeMs = 9_500;
  r.runner.symbols = ["AAA"];
  const row = await r.runner.trial("K1", 2);
  const t = row.raises.filter((x: any) => x.ok && x.label.startsWith("trigger"));
  assert.ok(t.some((x: any) => x.price.from === "trade"), JSON.stringify(t.map((x: any) => x.price)));
  for (const x of t.filter((y: any) => y.price.from === "trade"))
    for (const w of row.watch.filter((y: any) => y.id === x.newId && y.priceFrom === "bid")) assert.ok(Date.parse(w.priceAt) > Date.parse(x.answeredAt) + 1_000, JSON.stringify(w));
  flat(r);
});

test("looks are stamped when their read is sent: K4's second read of the stop, and the final look's", { timeout: 120_000 }, async () => {
  const k4 = rig();
  k4.a.siblingCancelMs = 8_000;
  k4.a.latencyMs = 300;
  k4.runner.symbols = ["AAA"];
  const a = await k4.runner.trial("K4", 1);
  const reads = (r: Rig, id: string) => r.a.log.filter((x) => x.method === "GET" && x.path.startsWith(`/v2/orders/${id}`)).map((x) => x.t);
  assert.ok(reads(k4, a.k4.stopAfter.id).includes(Date.parse(a.k4.stopReadAt)), `${a.k4.stopReadAt}`);
  const k2 = rig();
  k2.a.latencyMs = 300;
  k2.a.stopSurvivesTakeProfit = true;
  k2.runner.symbols = ["AAA"];
  const b = await k2.runner.trial("K2", 1);
  assert.ok(reads(k2, b.final.stop.id).includes(Date.parse(b.final.stopReadAt)));
  assert.ok(reads(k2, b.final.tp.id).includes(Date.parse(b.final.tpReadAt)));
  flat(k4);
  flat(k2);
});

test("K1's trigger raise refused because the raised stop had just triggered: no further raise over it, its sale is watched, never a fail", { timeout: 120_000 }, async () => {
  for (const submit of [40, 5_000]) {
    const r = rig();
    r.a.stopFillMs = 6_000;
    r.a.triggerSubmitMs = submit;
    let raises = 0;
    let fell = Infinity;
    r.a.price = (_s, t) => (t >= fell - 200 && t < fell + 600 ? 49.3 : 50); // a dip through the raised stop, then back up
    const run = wrapped(r, (x, next) => {
      if (x.method === "PATCH" && x.body.stop_price && ++raises === 2) fell = r.clock.t; // just as the second raise is sent
      return next(x);
    });
    run.symbols = ["AAA"];
    const row = await run.trial("K1", 1);
    assert.equal(row.raises.length, 2, why(row));
    assert.equal(row.raises[1].refused, true);
    assert.equal(row.final.stop.status, "filled", why(row));
    assert.notEqual(judged(row).verdict, "fail", why(row));
    assert.notEqual(T.k1Category(row), "no fall");
    assert.equal(row.cleanup.sales, 0);
    flat(r);
  }
});

test("holds: every accepted raise records its times and the reads that showed pending_replace; the longest is printed in words; no request is added", { timeout: 120_000 }, async () => {
  const one = async (ms: number, kind: string, set: (r: Rig) => void = () => undefined) => {
    const r = rig();
    r.a.pendingReplaceMs = ms;
    r.a.price = () => 50;
    set(r);
    r.runner.symbols = ["AAA"];
    const row = await r.runner.trial(kind, 2, { delayMs: 50 });
    flat(r);
    return { row, rows: r.rows, r };
  };
  for (const ms of [0, 1_200]) {
    const { row, rows } = await one(ms, "K1");
    for (const x of row.raises) {
      const h = x.hold;
      assert.deepEqual([h.oldId, h.newId, h.sentAt, h.answeredAt], [x.oldId, x.newId, x.sentAt, x.answeredAt]);
      assert.ok(h.oldReplacedAt, "the old order's replaced_at");
      assert.ok(h.inForceMs >= ms - 150, `${h.inForceMs}`);
      if (ms === 0) assert.equal(h.lastNotInForceMs, null, "nothing was held: no read showed it on its way");
      else if (h.lastNotInForceMs !== null) assert.ok(h.lastNotInForceMs < h.inForceMs && h.lastNotInForceMs <= ms + 150, JSON.stringify(h));
      if (h.pendingReplaceReads) assert.ok(Date.parse(h.pendingReplaceFirstAt) <= Date.parse(h.pendingReplaceLastAt) && Date.parse(h.pendingReplaceLastAt) < Date.parse(h.inForceAt));
    }
    const s = T.holdSummary(rows);
    assert.equal(s.raises, row.raises.length);
    const text = T.holdLines(rows).join("\n");
    assert.match(text, /How long Alpaca held each raise \(\d+ accepted raises, \d+ seen in force\)/);
    assert.match(text, /The better figure, Alpaca's own stamp of the replace: /);
    if (ms === 0) {
      assert.match(text, /no read showed any raise still on its way; the first reads that showed the raised stop came \d+\.\d\d s( to \d+\.\d\d s)? after the answer \(we only know it was there by then\)/);
      assert.match(text, /no read showed pending_replace/);
      assert.ok(!/still did not|The longest \(/.test(text), text);
    } else {
      assert.match(text, /read still on (its|their) way\. The longest \(K1 run 2 on AAA, .*\): not in force \d+\.\d\d s after the answer, in force by \d+\.\d\d s \(between those two\)/);
      assert.match(text, /\d+ reads?, on \d+ raises?, still showed pending_replace, the last \d+\.\d\d s after the answer/);
    }
    assert.ok(T.criteriaLines(rows).some((l) => l.startsWith("How long Alpaca held each raise")));
  }
  // Recording only: the same trial sends exactly the same requests with the recording taken out.
  const count = async (off: boolean) => {
    const r = rig();
    r.a.price = () => 50;
    if (off) (r.runner as any).observe = () => undefined;
    r.runner.symbols = ["AAA"];
    await r.runner.trial("K2", 1);
    return r.a.log.map((x) => `${x.t} ${x.method} ${x.path}`);
  };
  assert.deepEqual(await count(false), await count(true));
});

test("holds in K7: an immediate replace is never said to have been held; a 1 s and a 2 s one are, between the right bounds", { timeout: 120_000 }, async () => {
  for (const ms of [0, 300, 1_000, 2_000]) {
    const r = rig();
    r.a.pendingReplaceMs = ms;
    r.a.price = () => 50;
    r.a.faults.push({ when: (x) => x.method === "DELETE", what: "refuse", times: 1 }); // the cancel is refused, so the raise stands
    r.runner.symbols = ["AAA"];
    const row = await r.runner.trial("K7", 1, { delayMs: 0 });
    const h = row.k7.hold;
    const text = T.holdLines(r.rows).join("\n");
    assert.ok(h.inForceMs !== null && h.inForceMs >= ms - 200, `${ms}: ${JSON.stringify(h)}`);
    if (ms === 0) {
      assert.equal(h.lastNotInForceMs, null, JSON.stringify(h));
      assert.equal(h.readsNotInForce, 0);
      assert.match(text, /no read showed any raise still on its way/);
    } else if (ms >= 1_000) {
      assert.ok(h.lastNotInForceMs !== null && h.lastNotInForceMs <= ms + 150 && h.inForceMs > h.lastNotInForceMs, `${ms}: ${JSON.stringify(h)}`);
      assert.match(text, /1 raise was read still on its way\. The longest \(K7 run 1 on AAA\): not in force /);
    }
    flat(r);
  }
});

test("holds: with slow answers the bounds still hold the true time, however slow the reads", { timeout: 120_000 }, async () => {
  for (const latency of [80, 300, 700])
    for (const ms of [1_000, 2_000]) {
      const r = rig();
      r.a.pendingReplaceMs = ms;
      r.a.latencyMs = latency;
      r.a.price = () => 50;
      r.a.faults.push({ when: (x) => x.method === "DELETE", what: "refuse", times: 1 });
      r.runner.symbols = ["AAA"];
      const h = (await r.runner.trial("K7", 1, { delayMs: 0 })).k7.hold;
      // The fake takes the replace half a request before its answer: in force `ms` after that.
      const really = ms - latency / 2;
      assert.ok(h.lastNotInForceMs === null || h.lastNotInForceMs <= really, `${latency} ${ms}: ${JSON.stringify(h)}`);
      assert.ok(h.inForceMs >= really, `${latency} ${ms}: ${JSON.stringify(h)}`);
      if (h.pendingReplaceLastAt) assert.ok(Date.parse(h.pendingReplaceLastAt) - Date.parse(h.answeredAt) <= really);
      flat(r);
    }
});

test("holds, read by read: what counts as in force, as not yet in force, and as neither", { timeout: 120_000 }, () => {
  const r = rig();
  const run = r.runner as any;
  const ctx: any = { holds: [] };
  const h = run.newHold(ctx, { oldId: "a", newId: "b", sentAt: new Date(START).toISOString(), answeredAt: new Date(START).toISOString(), answerMs: 10, statusAnswered: "held" });
  const o = (id: string, status: string, x: any = {}) => ({ id, status, ...x });
  const see = (ms: number, ...orders: any[]) => ((r.clock as any).t = START + ms, run.observe(ctx, orders, START + ms - 40)); // sent 40 ms before it answers
  see(100, o("a", "replaced", { replaced_at: "2026-12-01T16:32:00.050Z" }));
  assert.deepEqual([h.readsNotInForce, h.inForceMs, h.oldReplacedAt], [0, null, "2026-12-01T16:32:00.050Z"], "the old one replaced, alone: says nothing");
  see(150, o("z", "held"));
  see(160, o("a", "replaced"), o("b", "pending_new"));
  assert.equal(h.readsNotInForce, 0, "the old one reads replaced: never counted as not in force");
  see(200, o("a", "canceled"));
  see(210, o("b", "rejected"));
  assert.deepEqual([h.readsNotInForce, h.lastNotInForceMs], [0, null], "ended ones say nothing");
  see(300, o("a", "held"));
  assert.deepEqual([h.readsNotInForce, h.lastNotInForceMs], [1, 260], "the old one still standing");
  see(400, o("a", "pending_replace"));
  assert.deepEqual([h.readsNotInForce, h.lastNotInForceMs, h.pendingReplaceReads], [2, 360, 1]);
  see(500, o("b", "pending_replace"));
  assert.deepEqual([h.readsNotInForce, h.pendingReplaceReads, h.pendingReplaceLastAt], [3, 2, new Date(START + 460).toISOString()], "pending_replace on the new one counts too");
  see(600, { id: "e", status: "filled", legs: [o("b", "held")] });
  assert.deepEqual([h.inForceMs, h.lastNotInForceMs], [600, 460], "in force, inside its entry");
  see(700, o("a", "held"));
  assert.equal(h.readsNotInForce, 3, "nothing is counted after it was seen in force");
  // Being replaced, or replaced, by a later raise: it was in force by then; that pending_replace belongs to the later one.
  for (const st of ["replaced", "pending_replace"]) {
    const c2: any = { holds: [] };
    const first = run.newHold(c2, { oldId: "a", newId: "b", sentAt: h.sentAt, answeredAt: h.answeredAt, answerMs: 1, statusAnswered: "held" });
    const second = run.newHold(c2, { oldId: "b", newId: "c", sentAt: h.sentAt, answeredAt: h.answeredAt, answerMs: 1, statusAnswered: "held" });
    (r.clock as any).t = START + 900;
    run.observe(c2, [o("b", st)], START + 850);
    assert.equal(first.inForceMs, 900, st);
    assert.equal(first.pendingReplaceReads, 0);
    assert.equal(second.pendingReplaceReads, st === "pending_replace" ? 1 : 0);
  }
});

test("the open list feeds the hold record (recording only)", { timeout: 120_000 }, async () => {
  const r = rig();
  const run = r.runner as any;
  const ctx: any = { holds: [], deadline: START + 60_000, row: { sends: [] } };
  const h = run.newHold(ctx, { oldId: "a", newId: "b", sentAt: new Date(START).toISOString(), answeredAt: new Date(START).toISOString(), answerMs: 1, statusAnswered: "new" });
  run.req = async () => ({ ok: true, json: [{ id: "b", status: "new" }] });
  await run.openFor(ctx);
  assert.ok(h.inForceMs !== null);
});

test("holds in words: singular and plural, before and after the answer, held and never seen, nothing recorded", { timeout: 120_000 }, () => {
  const at0 = "2026-12-01T16:40:00.000Z";
  const t = (ms: number) => new Date(Date.parse(at0) + ms).toISOString();
  const hold = (x: any = {}) => ({ oldId: "a", newId: "b", sentAt: t(-60), answeredAt: at0, answerMs: 60, oldReplacedAt: t(-20), pendingReplaceReads: 0, pendingReplaceFirstAt: null, pendingReplaceLastAt: null, readsNotInForce: 0, lastNotInForceMs: null, inForceMs: 1_580, ...x });
  const rows = (...hs: any[]) => [{ event: "trial", trial: "K8", run: 2, symbol: "CCC", raises: hs.map((h) => ({ label: "first", hold: h })) }];
  const text = (...hs: any[]) => T.holdLines(rows(...hs)).join("\n");
  assert.match(text(hold()), /\(1 accepted raise, 1 seen in force\): no read showed any raise still on its way; the first reads that showed the raised stop came 1\.58 s after the answer/);
  assert.match(text(hold()), /The better figure, Alpaca's own stamp of the replace: 0\.02 s before the answer \(two clocks/);
  assert.ok(!/at most -/.test(text(hold())));
  assert.match(text(hold(), hold({ oldReplacedAt: t(1_040) })), /from 0\.02 s before the answer to 1\.04 s after the answer/);
  assert.match(text(hold({ pendingReplaceReads: 1, pendingReplaceLastAt: t(700), lastNotInForceMs: 700, readsNotInForce: 1 })), /1 raise was read still on its way\. The longest \(K8 run 2 on CCC, first\): not in force 0\.70 s after the answer, in force by 1\.58 s \(between those two\).*\n.*1 read, on 1 raise, still showed pending_replace, the last 0\.70 s after the answer/);
  assert.match(text(hold({ lastNotInForceMs: 400, inForceMs: 500 }), hold({ lastNotInForceMs: 900, inForceMs: 950 }), hold({ inForceMs: 5_000 })), /2 raises were read still on their way\. The longest .*not in force 0\.90 s after the answer, in force by 0\.95 s/, "a late first read of one that was never held is not a hold");
  assert.match(text(hold({ lastNotInForceMs: 400, inForceMs: 5_000 }), hold({ lastNotInForceMs: 1_900, inForceMs: 2_000 })), /not in force 1\.90 s after the answer, in force by 2\.00 s/, "the longest really seen, not the sparsest reads");
  assert.match(text(hold({ lastNotInForceMs: 2_000, inForceMs: null })), /not in force 2\.00 s after the answer, and not seen in force after that/);
  assert.match(text(hold({ inForceMs: null })), /no read showed any raise still on its way; and none was read in force/);
  assert.match(text(hold({ oldReplacedAt: null })), /Alpaca's own time of the replace was not read/);
  assert.match(T.holdLines([])[0]!, /no accepted raise was recorded/);
});

test("K8's first raise refused because its stop had triggered: looked at until it sold, not settled; refused with the stop still waiting: a fail", { timeout: 120_000 }, async () => {
  for (const fell of [true, false]) {
    const r = rig();
    r.a.stopFillMs = 9_000;
    let bought = false;
    r.a.price = () => (bought && fell ? 48.5 : 50);
    if (!fell) r.a.refuseOtoReplace = true;
    const run = wrapped(r, (x, next) => {
      if (x.method === "PATCH") bought = true;
      return next(x);
    });
    run.symbols = ["AAA"];
    const row = await run.trial("K8", 1);
    assert.equal(row.raises[0].refused, true, why(row));
    assert.equal(row.raises[0].oldAfter.status, fell ? "filled" : "new");
    assert.equal(judged(row).verdict, fell ? "not settled" : "fail", why(row));
    flat(r);
  }
});

test("only a price end is taken as no move: an unclear move ends the trial at once", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.faults.push({ when: (x) => x.method === "PATCH" && Boolean(x.body.limit_price), what: "timeout", times: 1 });
  r.runner.symbols = ["AAA"];
  const row = await r.runner.trial("K2", 1);
  assert.equal(row.ended, "a move's answer was unclear");
  assert.equal(row.final, null);
  assert.equal(row.noMove, undefined);
  flat(r);
});

test("K2, K4: the take-profit cancelled by its stop's trigger, the stop read held for up to 7.7 s, is never a fail; held 11 s with nothing sold is", { timeout: 120_000 }, async () => {
  for (const kind of ["K2", "K4"]) {
    const r = rig();
    r.a.triggerSubmitMs = 7_671;
    let raised = 0;
    r.a.price = (_s, t) => (raised && t - raised > 1_900 ? 49.4 : 50); // falls to the raised stop just before the move
    const run = wrapped(r, (x, next) => {
      if (x.method === "PATCH" && x.body.stop_price) raised = r.clock.t;
      return next(x);
    });
    run.symbols = ["AAA"];
    const row = await run.trial(kind, 1);
    assert.notEqual(judged(row).verdict, "fail", `${kind}: ${why(row)} ${JSON.stringify(row.k4)} ${JSON.stringify(row.moves)}`);
    assert.equal(row.cleanup.flat, true);
    flat(r);
    const d = rig();
    d.a.dropStopAt = "raise"; // only the take-profit goes, the stop stays
    d.a.price = () => 50;
    d.runner.symbols = ["AAA"];
    const dr = await d.runner.trial(kind, 1);
    assert.equal(judged(dr).verdict, "fail", `${kind}: ${why(dr)} ${JSON.stringify(dr.k4)}`);
    flat(d);
  }
});

test("K4: no price for its second step, after an accepted first move, is no early end; with no move at all it is", { timeout: 120_000 }, async () => {
  for (const [after, want] of [[true, "no partial"], [false, "other"]] as const) {
    const r = rig();
    r.a.price = () => 50; // nothing sells
    const run = wrapped(r, (x, next) => {
      if (x.method === "PATCH" && (after ? x.body.limit_price : x.body.stop_price)) r.a.quoteAgeMs = 60_000;
      return next(x);
    });
    run.symbols = ["AAA"];
    const row = await run.trial("K4", 1);
    assert.equal(row.moves.length, after ? 1 : 0);
    assert.equal(T.k4Category(row), want, `${row.ended} ${JSON.stringify(row.k4)}`);
    assert.equal(row.ended, after ? "complete" : "no fresh price");
    flat(r);
  }
});

test("K4's settling wait after a whole fill is 3 s: a stop cancelled 2 s later is seen, one not cancelled in it is a fail", { timeout: 120_000 }, async () => {
  for (const [ms, want] of [[2_000, "no partial"], [8_000, "fail"]] as const) {
    const r = rig();
    r.a.siblingCancelMs = ms;
    r.runner.symbols = ["AAA"];
    const row = await r.runner.trial("K4", 1);
    assert.equal(Number(row.k4.tpAfter.filled_qty), 3);
    assert.equal(T.k4Category(row), want, JSON.stringify(row.k4));
    assert.equal(row.cleanup.flat, true);
    flat(r);
  }
});

// ---- group 2, 3 and the non-blocking points ----
test("an open list that never catches up is not a fail: its orders are final by their own ids; the account's error text is never kept", { timeout: 120_000 }, async () => {
  const r = rig();
  let stale: any = null;
  const run = wrapped(r, async (x, next) => {
    const a = await next(x);
    if (x.method === "PATCH" && x.body.limit_price) stale = a.json;
    return stale && /status=open/.test(x.path) && r.trials().length === 0 && !(run as any).ctx?.row.final?.complete ? { ...a, json: [stale] } : a;
  });
  run.symbols = ["AAA"];
  const row = await run.trial("K2", 1);
  assert.ok(row.final.openLeft > 0 && row.final.openConfirmed === 0, why(row));
  assert.equal(judged(row).verdict, "not settled", why(row));
  const e = rig();
  e.a.faults.push({ when: (x) => x.path.startsWith("/v2/account"), what: "refuse", message: "account SECRETACCT99" });
  for (const path of ["/v2/account", "/v2/account/configurations"]) assert.ok(!/SECRETACCT99/.test((await e.runner.req("GET", path)).error));
});

test("a cheap stock low in the ranking is kept for K4", { timeout: 120_000 }, async () => {
  const r = rig();
  const dear = "ABCDEFGHI".split("").map((x) => `D${x}`);
  r.a.price = (s) => (s === "CHEAP" ? 33 : 200);
  r.db.traded = [...dear, "CHEAP"].map((symbol) => ({ symbol, n: 1, px: symbol === "CHEAP" ? 33 : 200 }));
  await r.runner.run({});
  assert.ok(r.runner.symbols.includes("CHEAP") && r.runner.symbols.length <= 12);
  assert.ok(buys(r).some((b) => b.body.qty === "3" && b.body.symbol === "CHEAP"));
  flat(r);
});

test("a 404 that is not Alpaca's definite no-position answer is not 0 shares", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.positionGone404 = { code: 1, message: "not found" };
  r.runner.symbols = ["AAA"];
  const row = await r.runner.trial("K2", 1);
  assert.equal(row.final.held, null);
  assert.equal(judged(row).verdict, "not settled", why(row));
});

test("N1: the position 2 s behind after a partial fill is not a surprise", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.posLagMs = 2_000;
  r.a.partialQty = 1;
  r.a.restMs = 60_000;
  r.runner.symbols = ["AAA"];
  const row = await r.runner.trial("K4", 1);
  assert.equal(row.surprise, null);
  assert.equal(row.cleanup.flat, true, JSON.stringify(row.cleanupNotes));
  assert.equal(sells(r).length, 1);
  assert.equal(sells(r)[0]!.body.qty, "2");
  invariants(r);
  flat(r);
});

test("a run that is stopped ends the trial it is in at once: at most one wait later, and nothing more is sent but its clean-up", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.price = () => 50; // the raised stop is never reached: the trial would watch for 30 s
  let stoppedAt = 0;
  const run = wrapped(r, (x, next) => next(x));
  run.symbols = ["AAA"];
  const go = run.trial("K1", 1);
  void r.clock.sleep(14_000).then(() => {
    stoppedAt = r.clock.t;
    run.stop("interrupted (SIGINT)");
  });
  const row = await go;
  const ended = Date.parse(row.startedAt) + row.bodyMs;
  assert.ok(stoppedAt > 0 && ended - stoppedAt <= 2_500, `${ended - stoppedAt}`);
  assert.equal(row.ended, "interrupted (SIGINT)");
  assert.ok(r.a.log.filter((x) => x.t > stoppedAt + 2_500 && (x.method === "PATCH" || (x.method === "POST" && x.body.side === "buy"))).length === 0);
  flat(r);
});

test("a trial's own steps stop at 48 requests in 60 s; its clean-up may use the rest", { timeout: 120_000 }, async () => {
  const r = rig();
  r.runner.symbols = ["AAA"];
  r.runner.sent = Array(44).fill(START); // with the guard's own 5, the trial's first step has no room
  await r.runner.trial("K2", 1);
  assert.ok(buys(r)[0] === undefined || buys(r)[0]!.t >= START + 60_000, "it waits (or ends), never goes over 48");
  assert.equal(buys(r).length, 0, "a wait past the trial's own limit ends it at once");
  const c = rig();
  c.runner.symbols = ["AAA"];
  c.a.price = () => 50;
  const seen: number[] = [];
  const run = wrapped(c, (x, next) => {
    if (x.host === "trade" && x.method === "PATCH") seen.push((run as any).sent.length);
    return next(x);
  });
  run.symbols = ["AAA"];
  run.sent = Array(20).fill(START);
  await run.trial("K1", 1);
  assert.ok(seen.length > 0 && seen.every((n) => n <= 48), seen.join());
  invariants(c);
});

test("pacing never waits past a trial's limit: the trial ends and its clean-up starts", { timeout: 120_000 }, async () => {
  const r = rig();
  r.runner.symbols = ["AAA"];
  const run = wrapped(r, (x, next) => {
    if (x.method === "PATCH") (run as any).sent.push(...Array(40).fill(r.clock.t)); // the window fills up in the middle of the trial
    return next(x);
  });
  run.symbols = ["AAA"];
  const row = await run.trial("K2", 1);
  assert.match(row.ended, /waiting for request room/);
  assert.ok(row.bodyMs < 10_000, `${row.bodyMs}`);
});

test("shares are counted once: a replaced order's fills belong to the order that replaced it", { timeout: 120_000 }, () => {
  const r = rig();
  const o = (id: string, side: string, status: string, filled: string) => [id, { id, side, status, filled_qty: filled }] as const;
  assert.equal(r.runner.ownNet({ known: new Map([o("b", "buy", "filled", "3"), o("t0", "sell", "replaced", "1"), o("t1", "sell", "canceled", "1")]) }), 2);
});

test("the clean-up's own sale is waited for, never cancelled; an exit's second cancel comes at least 4 s after its first", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.faults.push({ when: (x) => x.method === "PATCH", what: "refuse", times: 1 });
  const run = wrapped(r, (x, next) => {
    if (x.method === "POST" && x.body.side === "sell") r.a.fillMs = 12_000; // the market sale is slow
    return next(x);
  });
  run.symbols = ["AAA"];
  const row = await run.trial("K1", 1);
  assert.equal(row.cleanup.flat, true, JSON.stringify(row.cleanupNotes));
  assert.equal(sells(r).length, 1);
  const sale = [...r.a.orders.values()].find((o: any) => o.client_order_id === sells(r)[0]!.body.client_order_id);
  assert.ok(r.a.log.every((x) => !(x.method === "DELETE" && x.path.endsWith(sale.id))));
  const s = rig();
  s.a.faults.push({ when: (x) => x.method === "PATCH", what: "refuse", times: 1 }, { when: (x) => x.method === "DELETE", what: "refuse" });
  s.runner.symbols = ["AAA"];
  const bad = await s.runner.trial("K1", 1);
  assert.equal(bad.cleanup.flat, false);
  assert.match(bad.cleanup.left, /AAA: 1 share\(s\) left; its stop still rests \(held, at 4[89]\.\d\d\)/);
  const by = new Map<string, number[]>();
  for (const x of s.a.log.filter((y) => y.method === "DELETE")) by.set(x.path, [...(by.get(x.path) ?? []), x.t]);
  assert.ok([...by.values()].some((t) => t.length === 2));
  for (const t of by.values()) if (t.length === 2) assert.ok(t[1]! - t[0]! >= 4_000, `${t[1]! - t[0]!}`);
  invariants(s);
});

test("a raise only goes upward, and stays at least 3 cents under the take-profit", { timeout: 120_000 }, async () => {
  const dip = rig();
  let bought = false;
  dip.a.price = () => (bought ? 49.2 : 50); // 1.6 percent down after the entry: 1 percent under that is below the old stop
  const dr = wrapped(dip, async (x, next) => {
    const a = await next(x);
    if (x.method === "POST" && x.body.side === "buy") bought = true;
    return a;
  });
  dr.symbols = ["AAA"];
  const row = await dr.trial("K1", 1);
  assert.match(row.ended, /not be above the old one/);
  assert.equal(dip.a.log.filter((x) => x.method === "PATCH").length, 0);
  flat(dip);
  // Up against the take-profit (51.00): every raise stays 3 cents under it.
  const up = rig();
  let n = 0;
  up.a.price = () => (n >= 1 ? 50.99 : 50);
  const ur = wrapped(up, async (x, next) => {
    if (x.method === "PATCH") n++;
    return next(x);
  });
  ur.symbols = ["AAA"];
  await ur.trial("K1", 1);
  const stops = up.a.log.filter((x) => x.method === "PATCH" && x.body.stop_price).map((x) => Number(x.body.stop_price));
  assert.ok(stops.length >= 2 && stops.every((s) => s <= 50.96 + 1e-9), stops.join());
  const tight = rig();
  tight.a.price = () => (n >= 1 ? 50 : 50);
  tight.runner.symbols = ["AAA"];
  const tr = tight.runner as any;
  const ctx = { kind: "K1", symbol: "AAA", deadline: START + 60_000, stopId: "a", stopPrice: 49, tpPrice: 51, tpId: "t", stopIds: ["a"], tpIds: ["t"], row: { raises: [], sends: [] }, known: new Map(), unclear: new Set() };
  await assert.rejects(() => tr.raise(ctx, "x", 50.98, null), /too close/);
  await assert.rejects(() => tr.raise(ctx, "x", 49, null), /above the old one/);
  assert.equal(tight.a.log.length, 0);
});

test("more shares sold than bought is a surprise", { timeout: 120_000 }, async () => {
  const r = rig();
  const run = wrapped(r, async (x, next) => {
    const a = await next(x);
    if (x.method === "GET" && x.path.startsWith("/v2/orders/") && a.json?.type === "limit" && a.json.status === "filled") a.json.filled_qty = "2";
    return a;
  });
  run.symbols = ["AAA"];
  const row = await run.trial("K2", 1);
  assert.match(row.surprise, /sold more shares than it bought/);
  assert.match(run.stopReason!, /surprise/);
});

test("K1 and K2 look the raised stop up by its client id; K6 asks for 20 percent; a second move is tried at a new price", { timeout: 120_000 }, async () => {
  for (const kind of ["K1", "K2"]) {
    const r = rig();
    r.runner.symbols = ["AAA"];
    const row = await r.runner.trial(kind, 2);
    assert.deepEqual([row.raises[0].lookup.found, row.raises[0].lookup.id], [true, row.raises[0].newId], kind);
    assert.equal(T.judgeK5(row), "pass");
  }
  const six = rig();
  six.a.price = () => 50.01;
  six.runner.symbols = ["AAA"];
  await six.runner.trial("K6", 1);
  assert.equal(buys(six)[0]!.body.take_profit.limit_price, "60.00", "20 percent above the bid of 50.00");
  const m = rig();
  let moves = 0;
  m.a.price = () => (moves >= 1 ? 49.95 : 50.01); // just under the first move's limit
  const run = wrapped(m, (x, next) => {
    if (x.method === "PATCH" && x.body.limit_price) moves++;
    return next(x);
  });
  run.symbols = ["AAA"];
  const row = await run.trial("K2", 1);
  assert.equal(row.moves.length, 2);
  assert.ok(row.moves[1].newLimit < row.moves[0].newLimit);
  assert.equal(judged(row).verdict, "pass", why(row));
  // The wait follows the newest order: the second move's own fill is the one recorded.
  assert.equal(row.final.tp.id, row.moves[1].newId);
  assert.ok(Date.parse(row.moves[1].filledAt) > Date.parse(row.moves[1].sentAt));
  assert.equal(row.moves[0].filledAt, undefined);
});

test("looks: more of them while a list still shows the old stop; a pair's lost stop leg is counted as today's checks would read it", { timeout: 120_000 }, async () => {
  const count = async (lag: number) => {
    const r = rig();
    r.a.listLagMs = lag;
    r.a.openLagMs = 0;
    r.a.posLagMs = 0;
    r.runner.symbols = ["AAA"];
    return (await r.runner.trial("K2", 1)).raises[0].looks.length;
  };
  assert.equal(await count(0), 2);
  assert.ok((await count(5_000)) > 2);
  // The list shows the pair's legs in a state the stack's own check (`pairBroken`, src/exit-pair.ts) reads as a lost stop leg.
  // Merged into main on 2026-12-02 (night): since release v46 (the trailing stop) `pairBroken` no longer counts a leg shown
  // `replaced` as ended, so this test now shows the list's legs `canceled`, which today's check still counts as broken; the
  // `replaced` case is kept below as what today's check reads correctly. The tool's code is unchanged; `misread` follows src.
  const forced = async (status: string) => {
    const p = rig();
    let raised = false;
    const run = wrapped(p, async (x, next) => {
      if (x.method === "PATCH" && x.body.stop_price) raised = true;
      const a = await next(x);
      if (raised && /status=all/.test(x.path)) for (const o of a.json) if (o.order_class === "oco" && o.legs) o.legs = o.legs.map((l: any) => ({ ...l, status }));
      return a;
    });
    run.symbols = ["AAA"];
    return { row: await run.trial("K9", 1), p };
  };
  const { row, p } = await forced("canceled");
  assert.equal(row.raises[0].looks[0].all.misread, true, JSON.stringify(row.raises[0].looks[0].all));
  assert.equal(row.raises[0].looks[0].byId.misread, false);
  assert.ok(T.readSummary(p.rows).misreadLooks > 0);
  const replaced = await forced("replaced");
  assert.equal(replaced.row.raises[0].looks[0].all.misread, false, JSON.stringify(replaced.row.raises[0].looks[0].all));
});

test("records keep Alpaca's error text, HTTP status and answers; a 429 on a raise is not a refusal", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.faults.push({ when: (x) => x.method === "PATCH", what: "refuse", message: "a reason in words", times: 1 });
  r.runner.symbols = ["AAA"];
  const row = await r.runner.trial("K1", 1);
  assert.match(row.raises[0].error, /a reason in words/);
  assert.equal(row.raises[0].http, 422);
  assert.ok(Date.parse(row.raises[0].answeredAt) > Date.parse(row.raises[0].sentAt));
  assert.equal(row.entry.http, 200);
  assert.ok(row.sends.some((s: any) => s.method === "PATCH" && s.http === 422 && /a reason in words/.test(s.error)));
  assert.ok(row.orders.length >= 4 && row.orders.every((o: any) => o.id && o.status));
  const l = rig();
  l.a.faults.push({ when: (x) => x.method === "PATCH", what: "429", times: 1 });
  l.runner.symbols = ["AAA"];
  const lr = await l.runner.trial("K1", 1);
  assert.equal(lr.raises[0].refused, false);
  assert.equal(lr.raises[0].http, 429);
  assert.equal(judged(lr).verdict, "not settled");
  const k = rig();
  k.a.partialQty = 1;
  k.a.fillRecordsFrom = 2; // the fill records come a moment late
  k.runner.symbols = ["AAA"];
  const kr = await k.runner.trial("K4", 1);
  assert.ok(kr.k4.fills.length >= 1 && kr.k4.fills[0].qty === 1 && kr.k4.fills[0].orderId && Number.isFinite(Date.parse(kr.k4.fills[0].at)), JSON.stringify(kr.k4));
  assert.equal(judged(kr).verdict, "pass", JSON.stringify(kr.k4));
});

test("K7: shares sold while it ran are not judged", { timeout: 120_000 }, async () => {
  const r = rig();
  let cancels = 0;
  const run = wrapped(r, async (x, next) => {
    if (x.method === "DELETE" && ++cancels === 1) r.a.price = () => 55; // the take-profit (51.00) fills
    return next(x);
  });
  r.a.cancelMs = 3_000;
  run.symbols = ["AAA"];
  const row = await run.trial("K7", 1, { delayMs: 0 });
  assert.equal(row.k7.soldMeanwhile, true, JSON.stringify(row.k7.steps.at(-1)));
  assert.equal(judged(row).verdict, "not settled");
  flat(r);
});

test("K9: the pair goes straight after the fill (no price read in between); a 403 right after the buy is not settled", { timeout: 120_000 }, async () => {
  const r = rig();
  r.runner.symbols = ["AAA"];
  const row = await r.runner.trial("K9", 1);
  assert.equal(judged(row).verdict, "pass", why(row));
  const i = r.a.log.findIndex((x) => x.method === "POST" && x.body.order_class === "oco");
  assert.equal(r.a.log[i - 1]!.method, "GET");
  assert.match(r.a.log[i - 1]!.path, /^\/v2\/orders\//);
  assert.ok(row.noStopMs >= 0 && row.noStopMs < 1_500, `${row.noStopMs}`);
  const f = rig();
  f.a.faults.push({ when: (x) => x.method === "POST" && x.body.order_class === "oco", what: "refuse", status: 403, times: 1 });
  f.runner.symbols = ["AAA"];
  const fr = await f.runner.trial("K9", 1);
  assert.equal(judged(fr).verdict, "not settled");
  assert.equal(fr.cleanup.flat, true);
  flat(f);
});

test("command line structure: SIGHUP ends the run like Ctrl-C; a dropped database connection cannot end the process; the events query is the worker's own event name", { timeout: 120_000 }, () => {
  const main = readFileSync(join(import.meta.dirname, "../tools/trail-trials.mjs"), "utf8");
  assert.match(main, /\["SIGINT", "SIGTERM", "SIGHUP"\]/);
  assert.match(main, /db\.on\("error"/);
  assert.match(main, /Promise\.race\(\[db\.end\(\)/);
  assert.match(main, /event = 'daily_loss_stop' and at >= /, "a range on the column itself, so its index serves it");
  assert.match(readFileSync(join(import.meta.dirname, "../src/risk.ts"), "utf8"), /addEvent\("warn", "daily_loss_stop"/);
  assert.match(main, /trail-trials-judge\.mjs/);
});

// ---- fuzz (trail-trials-fuzz.ts) ----
test("fuzz: 560 runs with no fault (slow answers, late lists, late replaces, partial fills, any price) never read FAIL, and every one ends flat", { timeout: 300_000 }, async () => {
  const seen: Record<string, number> = {};
  for (let seed = 1; seed <= 70; seed++)
    for (const kind of ["K1", "K2", "K3", "K4", "K6", "K7", "K8", "K9"]) {
      const { r, row } = await fuzzTrial(seed, kind);
      const j = judged(row);
      seen[`${kind} ${j.verdict}`] = (seen[`${kind} ${j.verdict}`] ?? 0) + 1;
      assert.notEqual(j.verdict, "fail", `${kind} seed ${seed}: ${why(row)} ${JSON.stringify(row.k4)} ${JSON.stringify(row.k7)} ${JSON.stringify(row.beforeCleanup)}`);
      if (kind === "K8") assert.notEqual(T.judgeK8Trigger(row), "fail", `K8 trigger seed ${seed}: ${why(row)}`);
      assert.equal(row.cleanup.flat, true, `${kind} seed ${seed}: ${JSON.stringify(row.cleanupNotes)}`);
      assert.equal(row.surprise, null, `${kind} seed ${seed}: ${row.surprise}`);
      invariants(r);
      flat(r);
    }
  // The fuzz reaches passes in every kind, so it is not only failing to get anywhere.
  for (const kind of ["K1", "K2", "K3", "K4", "K6", "K7", "K8", "K9"]) assert.ok((seen[`${kind} pass`] ?? 0) > 0, JSON.stringify(seen));
});
