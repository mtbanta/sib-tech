// The trail trials' tool (tools/trail-trials.mjs and its core), against a fake Alpaca on a virtual clock. No network: the global fetch is
// replaced by one that throws, and the runner is handed the fake. Paper only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AlpacaTrading } from "../src/alpaca-trading.ts";
import { loadSettings } from "../src/config.ts";
import * as T from "../tools/trail-trials-core.mjs";
import { FAKE_ENV } from "./fakes.ts";
import { buys, DATE, DAY, flat, invariants, rig, sells, START, STOP, type Rig } from "./trail-trials-rig.ts";
import { k1, k2, k4, raise, v, whole } from "./trail-trials-rows.ts";

// ---- the pure parts ----
test("bodies: the tool's entries, pair and replaces are exactly what the worker's client sends", { timeout: 120_000 }, async () => {
  const bodies: any[] = [];
  const settings = loadSettings(FAKE_ENV);
  const client = new AlpacaTrading(settings, {
    fetchImpl: (async (_u: unknown, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ id: "x" }), { status: 200 });
    }) as typeof fetch,
  });
  const e = { symbol: "AAA", qty: 3, stopPrice: 49.017, takeProfitPrice: 51.234, clientOrderId: "ptest-12345" };
  await client.submitEntry({ ...e, referencePrice: 50 });
  assert.deepEqual(T.entryBody(e), bodies.pop());
  const oto = { symbol: "AAA", qty: 1, stopPrice: 49.017, clientOrderId: "ptest-12345" };
  await client.submitEntry({ ...oto, referencePrice: 50 });
  assert.deepEqual(T.entryBody(oto), bodies.pop());
  const id = "00000000-0000-4000-8000-000000000001";
  for (const change of [{ stopPrice: 49.559, clientOrderId: "cyrus-t-20261201-AAA-x" }, { limitPrice: 50.129, clientOrderId: "ptest-20261201-m-AAA" }]) {
    await client.replaceOrder(id, change);
    assert.deepEqual(T.replaceBody(change), bodies.pop());
  }
  await client.submitSell({ symbol: "AAA", qty: 2, clientOrderId: "ptest-12345" });
  assert.deepEqual(T.sellBody("AAA", 2, "ptest-12345"), bodies.pop());
});

test("addresses: the paper host and the data host only, /v2/ paths only", { timeout: 120_000 }, () => {
  assert.equal(T.requestUrl("trade", "/v2/positions").hostname, "paper-api.alpaca.markets");
  assert.equal(T.requestUrl("data", "/v2/stocks/snapshots").hostname, "data.alpaca.markets");
  assert.throws(() => T.requestUrl("trade", "/v1/x"));
  assert.throws(() => T.requestUrl("trade", "//evil.example/v2/"));
  assert.throws(() => T.requestUrl("trade", "@evil.example/v2/"));
});

test("guards: each one refuses by itself", { timeout: 120_000 }, () => {
  const ok = { nyDate: DATE, central: { hour: 10, minute: 32 }, day: DAY, stop: STOP, lossStopEvents: 0, equity: "15501", noShorting: true, clockOpen: true, positions: [], open: [] };
  assert.deepEqual(T.guardProblems(ok, DATE), []);
  assert.deepEqual(T.guardProblems({ ...ok, stop: { on: true, reason: "owner command (flatten)" } }, DATE), []);
  assert.deepEqual(T.guardProblems({ ...ok, central: { hour: 11, minute: 12 } }, DATE), []);
  const bad: Array<[any, RegExp]> = [
    [{ nyDate: "2026-12-02" }, /not 2026-12-01/],
    [{ central: { hour: 11, minute: 13 } }, /11:13/],
    [{ central: { hour: 13, minute: 0 } }, /11:13/],

    [{ day: { ...DAY, is_trading_day: false } }, /trading day/],
    [{ day: { ...DAY, phases: { midday: "x" } } }, /mid-day/],
    [{ day: { ...DAY, phases: { middayFlat: "yes" } } }, /mid-day/],
    [{ stop: null }, /not on/],
    [{ stop: { on: false, reason: "owner command (stop)" } }, /not on/],
    [{ stop: { on: true, reason: "daily loss stop reached (512.00 dollars)" } }, /Michael's own/],
    [{ stop: { on: true, reason: "something else" } }, /Michael's own/],
    [{ lossStopEvents: 1 }, /loss stop was reached/],
    [{ lossStopEvents: null }, /events could not/],
    [{ lossStopEvents: undefined }, /events could not/],
    [{ equity: "15500" }, /at or past/],
    [{ equity: "12000.10" }, /at or past/],
    [{ equity: null }, /equity could not/],
    [{ equity: "" }, /equity could not/],
    [{ equity: "abc" }, /equity could not/],
    [{ day: { ...DAY, day_start_equity: null } }, /starting equity or loss stop could not/],
    [{ day: { ...DAY, limits: { maxPositionUsd: 250 } } }, /starting equity or loss stop could not/],
    [{ day: { ...DAY, limits: { dailyLossStopUsd: 500 } } }, /largest position could not/],
    [{ day: { ...DAY, limits: { maxPositionUsd: null, dailyLossStopUsd: 500 } } }, /largest position could not/],
    [{ day: { ...DAY, limits: { maxPositionUsd: 0, dailyLossStopUsd: 500 } } }, /largest position could not/],
    [{ noShorting: false }, /no-shorting/],
    [{ noShorting: null }, /no-shorting/],
    [{ clockOpen: false }, /clock/],
    [{ clockOpen: null }, /clock/],
    [{ positions: [{}] }, /not flat/],
    [{ positions: null }, /positions could not/],
    [{ open: [{}] }, /open order/],
    [{ open: null }, /open orders could not/],
  ];
  assert.ok(T.guardProblems({ ...ok, day: null }, DATE).length >= 3, "no day record: nothing about the day can be read");
  for (const [x, re] of bad) {
    const p = T.guardProblems({ ...ok, ...x }, DATE);
    assert.equal(p.length, 1, JSON.stringify(x));
    assert.match(p[0]!, re);
  }
});

test("symbols: entered today, 10 to 249 dollars, ranked by trades with a narrow live quote; prices only when fresh", { timeout: 120_000 }, () => {
  assert.deepEqual(T.acceptedSymbols([{ symbol: "A", px: 9.99 }, { symbol: "B", px: 10 }, { symbol: "C", px: 250 }, { symbol: "BRK.B", px: 400 }, { symbol: "D", px: 249 }]), ["B", "D"]);
  const now = START;
  const at = new Date(now - 1_000).toISOString();
  const s = (bp: number, ap: number, p: number, n: number, t = at) => ({ latestQuote: { bp, ap, t }, latestTrade: { p, t }, dailyBar: { n } });
  assert.deepEqual(T.rankSymbols(["A", "B", "C", "D", "E"], { A: s(50, 50.02, 50, 5), B: s(50, 50.02, 50, 9), C: s(50, 51, 50, 99), D: s(9, 9.01, 9, 99), E: s(50, 50.02, 50, 99, new Date(now - 90_000).toISOString()) }, now), ["B", "A"]);
  const old = new Date(now - 11_000).toISOString();
  assert.equal(T.usablePrice({ latestQuote: { bp: 50, ap: 50.02, t: at }, latestTrade: { p: 50.01, t: at } }, now).base, 50);
  assert.equal(T.usablePrice({ latestQuote: { bp: 48, ap: 52, t: at }, latestTrade: { p: 50.01, t: at } }, now).base, 50.01, "a bid far from the trade is not used");
  assert.equal(T.usablePrice({ latestQuote: { bp: 50, ap: 50.02, t: at }, latestTrade: { p: 47, t: old } }, now).base, 50);
  assert.equal(T.usablePrice({ latestQuote: { bp: 50, ap: 50.02, t: old }, latestTrade: { p: 50, t: old } }, now), null);
  assert.equal(T.usablePrice({ latestQuote: { bp: 48, ap: 52, t: at }, latestTrade: { p: 50, t: old } }, now), null);
  assert.equal(T.usablePrice(undefined, now), null);
});

test("budget: the whole plan fits 15 minutes at its limits, and the guaranteed trials run even when the others overrun", { timeout: 120_000 }, () => {
  const sum = T.PLAN.reduce((n, s) => n + T.LIMIT_MS[s.kind]!, 0);
  assert.ok(sum <= T.MAX_RUN_MS, `${sum}`);
  const g = T.PLAN.filter((s) => s.guaranteed).map((s) => s.kind);
  assert.deepEqual(g, ["K1", "K2", "K4", "K8", "K8", "K8"]);
  assert.deepEqual(T.PLAN.map((s) => s.kind), ["K1", "K1", "K2", "K2", "K4", "K1", "K6", "K8", "K8", "K8", "K7", "K9"], "K3 dropped, a third K1 in its place (Michael, 5:50 PM)");
  assert.equal(sum, 810_000);
  assert.equal(T.PLAN.filter((s) => s.guaranteed).reduce((n, s) => n + T.LIMIT_MS[s.kind]!, 0), 400_000);
  assert.equal(T.PLAN.filter((s) => s.guaranteed || s.reserve).reduce((n, s) => n + T.LIMIT_MS[s.kind]!, 0), 570_000);
  const walk = (cost: (k: string) => number, max: number) => {
    let left = max;
    let pending = [...T.PLAN];
    const ran: string[] = [];
    for (;;) {
      const s = T.nextSlot(pending, left);
      if (!s) return ran;
      pending = pending.filter((x) => x !== s);
      ran.push(s.kind);
      left -= cost(s.kind);
    }
  };
  assert.deepEqual(walk((k) => T.LIMIT_MS[k]!, T.MAX_RUN_MS), T.PLAN.map((s) => s.kind));
  const slow = walk((k) => T.LIMIT_MS[k]! * 1.25, T.MAX_RUN_MS);
  assert.equal(slow.filter((k) => k === "K1").length, 3);
  for (const k of ["K1", "K2", "K4"]) assert.ok(slow.includes(k), k);
  assert.equal(slow.filter((k) => k === "K8").length, 3);
  // 10 minutes: every guaranteed and reserved one; 8 minutes: every guaranteed one, the second K1 only if it fits beside them.
  const ten = walk((k) => T.LIMIT_MS[k]!, 10 * 60_000);
  assert.deepEqual([...ten].sort(), ["K1", "K1", "K1", "K2", "K4", "K8", "K8", "K8"]);
  // 8 minutes: only the guaranteed ones, in priority order (and a small one that fits beside them).
  const short = walk((k) => T.LIMIT_MS[k]!, 8 * 60_000);
  assert.deepEqual([...new Set(short)].filter((k) => ["K1", "K2", "K4", "K8"].includes(k)), ["K1", "K2", "K4", "K8"]);
  assert.equal(short.filter((k) => k === "K8").length, 3);
  assert.equal(T.nextSlot([...T.PLAN], 0), null);
  assert.equal(T.nextSlot([...T.PLAN], 29_000), null);
});

test("views: what a read shows of the stop leg, and what today's worker code makes of it", { timeout: 120_000 }, () => {
  const entry = (legs: any[]) => ({ id: "e", client_order_id: "ptest-x", symbol: "A", side: "buy", qty: "1", filled_qty: "1", status: "filled", type: "market", order_class: "bracket", legs });
  const tp = { id: "t", symbol: "A", side: "sell", type: "limit", qty: "1", filled_qty: "0", status: "new", limit_price: "52" };
  const st = (id: string, status: string) => ({ id, symbol: "A", side: "sell", type: "stop", qty: "1", filled_qty: "0", status, stop_price: "49" });
  const ids = { symbol: "A", entryId: "e", oldId: "o", newId: "n" };
  assert.equal(T.stopView([entry([tp, st("n", "held")])], ids).label, "new");
  assert.equal(T.stopView([entry([tp, st("o", "held")])], ids).label, "old live");
  assert.equal(T.stopView([entry([tp, st("o", "replaced")])], ids).label, "old replaced only");
  assert.equal(T.stopView([entry([tp])], ids).label, "absent");
  assert.equal(T.stopView([entry([tp, st("n", "rejected")])], ids).label, "new, not in force");
  assert.equal(T.workerMisreads([entry([tp, st("o", "replaced")])], "e", false), true, "today's missing-stop check reads a replaced stop as missing");
  assert.equal(T.workerMisreads([entry([tp, st("n", "held")])], "e", false), false);
  assert.equal(T.workerMisreads([], "e", false), null);
});

// ---- whole runs against the fake ----
test("a whole run: every trial, the key steps pass with a partial fill, the limits hold", { timeout: 120_000 }, async () => {
  const r = rig();
  // The next limit fill of a 3 share take-profit is 1 share.
  const post = r.a.http;
  r.a.http = async (x) => {
    if (x.method === "POST" && x.body.qty === "3") r.a.partialQty = 1;
    return post(x);
  };
  const res = await new T.TrailRunner({ ...(r.runner as any).d, http: r.a.http }).run();
  assert.equal(res.refused, null);
  assert.equal(res.notFlat, false);
  invariants(r);
  flat(r);
  const kinds = r.trials().map((x) => x.trial);
  assert.deepEqual(kinds.slice(0, 12), T.PLAN.map((s) => s.kind));
  assert.deepEqual(Object.entries(res.criteria).filter(([k]) => k !== "K3").filter(([, x]: any) => (x.verdict ? x.verdict !== "pass" : x.state !== "MET")), [], r.said.join("\n"));
  const end = r.end();
  assert.ok(end.elapsedMs <= T.MAX_RUN_MS, `${end.elapsedMs}`);
  assert.equal(end.stopReason, null);
  // Guards before the start and before every trial.
  assert.equal(r.dbReads(), kinds.length + 1);
  assert.ok(!kinds.includes("K3"), "dropped from the plan");
  // Records: ids, times, baselines, all three reads.
  const k1row = r.trials()[0];
  assert.equal(k1row.raises[0].replaces, k1row.raises[0].oldId);
  assert.ok(k1row.raises[0].baseline.open && k1row.raises[0].looks.length >= 2);
  assert.equal(k1row.raises[0].baseline.open.label, "absent", "a held stop is not in the open list, before or after");
  assert.equal(end.reads.absentWhereShownBefore, 0);
  assert.equal(k1row.raises[0].baseline.open.misread, null, "the open list never lists the filled entry, so its misread is not known");
  assert.ok(Number.isFinite(k1row.raises[0].looks[0].all.ms), "each read is timed");
  assert.ok(k1row.orders.length >= 5, "every order of the trial is recorded");
  assert.equal(new Set(r.trials().filter((x) => x.trial === "K1").map((x) => x.symbol)).size, 3);
  assert.ok(r.said.some((x) => /^K3 .*: not run \(dropped by Michael's answer 4 of 5:50 PM; a move sent straight after a raise's answer stays unmeasured on paper\)/.test(x)));
  assert.ok(r.said.some((s) => /^UNCAPPED TEST STEPS: MET/.test(s)) && r.said.some((s) => /^CAPPED TRAIL STEPS: MET/.test(s)), r.said.join("\n"));
  // The records judge the same again.
  assert.deepEqual(T.overall(r.rows), res.criteria);
  // Rows in order: a begin before each buy, its ids after it, the trial, and one end.
  assert.equal(r.rows.filter((x) => x.event === "begin").length, kinds.length);
  assert.equal(r.rows.filter((x) => x.event === "end").length, 1);
  assert.equal(r.end().finalFlat, true);
});

test("a run with no partial fill: K4 is tried again, stays not settled; the uncapped steps are met by Michael's decision, the capped trail waits", { timeout: 120_000 }, async () => {
  const r = rig();
  const res = await r.runner.run();
  assert.equal(res.criteria.K4.verdict, "not settled");
  assert.equal(res.criteria.K1.verdict, "pass", r.said.join("\n"));
  assert.equal(res.criteria.K4.noPartialOnly, true, res.criteria.K4.why);
  assert.equal(res.criteria.uncapped.state, "MET");
  assert.ok(r.said.some((s) => /^UNCAPPED TEST STEPS: MET .*not settled, no partial fill seen: allowed by Michael's decision; not a pass/.test(s)));
  assert.ok(r.said.some((s) => /^CAPPED TRAIL STEPS: waits for a real partial fill/.test(s)));
  assert.ok(r.trials().filter((x) => x.trial === "K4").length > 1);
  invariants(r);
  flat(r);
});

test("check only: every guard, nothing sent; and a refused guard sends nothing", { timeout: 120_000 }, async () => {
  const r = rig();
  const res = await r.runner.run({ checkOnly: true });
  assert.equal(res.checked, true);
  assert.equal(r.a.log.filter((x) => x.method !== "GET").length, 0);
  const bad = rig();
  bad.db.stop = { on: true, reason: "daily loss stop reached (500.00 dollars)" };
  const b = await bad.runner.run();
  assert.match(b.refused.join(), /Michael's own/);
  assert.equal(bad.a.log.filter((x) => x.method !== "GET").length, 0);
  const chosen = rig({ chosen: ["PENNY"] });
  assert.match((await chosen.runner.run()).refused.join(), /not entered by the stack today.*PENNY/);
  const stranger = rig({ chosen: ["AAA", "ZZZ"] });
  assert.match((await stranger.runner.run()).refused.join(), /ZZZ/);
  const late = rig({ start: Date.parse("2026-12-01T17:13:00Z") });
  assert.match((await late.runner.run()).refused.join(), /11:13/);
  const held = rig();
  held.a.pos.set("AAA", 1);
  assert.match((await held.runner.run()).refused.join(), /not flat/);
  assert.equal(held.a.log.filter((x) => x.method !== "GET").length, 0);
});

test("guards are checked again before each trial: a cleared stop, 11:13, or someone else's position ends the run", { timeout: 120_000 }, async () => {
  const r = rig();
  const http = r.a.http;
  let n = 0;
  const run = new T.TrailRunner({ ...(r.runner as any).d, http, record: (x: any) => {
    r.rows.push(x);
    if (x.event === "trial" && ++n === 2) r.db.stop = { on: false, reason: "owner command (resume)", at: "x" };
  } });
  await run.run();
  assert.equal(r.trials().length, 2);
  assert.match(run.stopReason!, /stop flag is not on/);
  flat(r);
  const late = rig({ start: Date.parse("2026-12-01T17:11:30Z") });
  await late.runner.run();
  // 11:13 counts in the time left: K1, K2 and K4 (reserved) start only while there is time for them before it.
  assert.ok(late.trials().length >= 1);
  assert.ok(buys(late).every((b) => b.t < Date.parse("2026-12-01T17:13:00Z")));
  const cut = rig({ start: Date.parse("2026-12-01T17:05:00Z") }); // 8 minutes before 11:13
  await cut.runner.run();
  const ck = cut.trials().map((x) => x.trial);
  for (const k of ["K1", "K2", "K4"]) assert.ok(ck.includes(k), ck.join(" "));
  assert.equal(ck.filter((k) => k === "K8").length >= 3, true, ck.join(" "));
  assert.ok(buys(cut).every((b) => b.t < Date.parse("2026-12-01T17:13:00Z")));
  flat(late);
  invariants(late);
});

test("refused: an entry, a first raise, a move, a stop-only raise, a pair; each trial still ends flat and the run goes on", { timeout: 120_000 }, async () => {
  const cases: Array<[string, (r: Rig) => void, string, string]> = [
    ["K1", (r) => r.a.faults.push({ when: (x) => x.method === "POST" && x.body.side === "buy", what: "refuse", times: 1 }), "not settled", "entry"],
    ["K1", (r) => r.a.faults.push({ when: (x) => x.method === "PATCH" && Boolean(x.body.stop_price), what: "refuse", times: 1 }), "fail", "raise"],
    ["K2", (r) => r.a.faults.push({ when: (x) => x.method === "PATCH" && Boolean(x.body.limit_price), what: "refuse", times: 1 }), "fail", "move"],
    ["K3", (r) => r.a.faults.push({ when: (x) => x.method === "PATCH" && Boolean(x.body.limit_price), what: "refuse", times: 1 }), "fail", "move at once"],
    ["K6", (r) => r.a.faults.push({ when: (x) => x.method === "POST" && x.body.side === "buy", what: "refuse", times: 1 }), "fail", "20 percent"],
    ["K6", (r) => r.a.faults.push({ when: (x) => x.method === "POST" && x.body.side === "buy", what: "refuse", status: 403, times: 1 }), "not settled", "no buying power"],
    ["K8", (r) => (r.a.refuseOtoReplace = true), "fail", "stop-only"],
    ["K9", (r) => r.a.faults.push({ when: (x) => x.method === "POST" && x.body.order_class === "oco", what: "refuse", times: 1 }), "fail", "pair"],
  ];
  for (const [kind, set, want, what] of cases) {
    const r = rig();
    set(r);
    r.runner.symbols = ["AAA", "BBB"];
    const row = await r.runner.trial(kind, 1, { triggerToo: true });
    assert.equal(T.judgeRow(row).verdict, want, `${what}: ${row.ended} ${JSON.stringify(T.judgeRow(row).checks)}`);
    assert.equal(row.cleanup.flat, true, what);
    assert.equal(r.runner.stopReason, null, what);
    invariants(r);
    flat(r);
  }
});

test("no answer: a buy, a raise, a move or a pair that times out, applied or not, is never sent again and ends flat", { timeout: 120_000 }, async () => {
  const when: Array<[string, (x: any) => boolean]> = [
    ["K1", (x) => x.method === "POST" && x.body.side === "buy"],
    ["K1", (x) => x.method === "PATCH" && Boolean(x.body.stop_price)],
    ["K2", (x) => x.method === "PATCH" && Boolean(x.body.limit_price)],
    ["K9", (x) => x.method === "POST" && x.body.order_class === "oco"],
    ["K9", (x) => x.method === "PATCH" && Boolean(x.body.limit_price)],
    ["K7", (x) => x.method === "PATCH"],
  ];
  for (const [kind, w] of when)
    for (const what of ["timeout", "timeout-applied", "500"] as const) {
      const r = rig();
      r.a.faults.push({ when: w, what, times: 1 });
      r.runner.symbols = ["AAA"];
      const row = await r.runner.trial(kind, 1);
      assert.equal(T.judgeRow(row).verdict, "not settled", `${kind} ${what} ${row.ended} ${JSON.stringify(T.judgeRow(row).checks)}`);
      // A buy that got no answer and was never found is not called flat: it may still land.
      const lost = kind === "K1" && w({ method: "POST", body: { side: "buy" } }) && what !== "timeout-applied";
      assert.equal(row.cleanup.flat, !lost, `${kind} ${what} ${JSON.stringify(row.cleanupNotes)}`);
      if (lost) assert.match(row.cleanup.left, /may still land/);
      else assert.equal(row.surprise, null);
      if (w({ method: "POST", body: { side: "buy" } }) && kind === "K1") assert.match(r.runner.stopReason!, /buy got no clear answer/);
      invariants(r);
      flat(r);
    }
});

test("the clean-up's own sale: refused, or no answer (applied or not), still ends flat without selling twice", { timeout: 120_000 }, async () => {
  for (const what of ["timeout", "timeout-applied", "refuse", "500"] as const) {
    const r = rig();
    r.a.faults.push({ when: (x) => x.method === "PATCH", what: "refuse", times: 1 }); // ends the trial holding 1 share
    r.a.faults.push({ when: (x) => x.method === "POST" && x.body.side === "sell", what, times: 1 });
    r.runner.symbols = ["AAA"];
    const row = await r.runner.trial("K1", 1);
    assert.equal(row.cleanup.flat, true, `${what} ${JSON.stringify(row.cleanupNotes)}`);
    assert.equal(sells(r).length, what === "timeout-applied" ? 1 : 2, what);
    assert.equal(r.a.fills.filter((f) => f.side === "sell").length, 1);
    assert.equal(row.surprise, null, what);
    invariants(r);
    flat(r);
  }
  // Refused every time: at most 3 sales, then it says it is not flat and the run stops.
  const r = rig();
  r.a.faults.push({ when: (x) => x.method === "PATCH", what: "refuse", times: 1 }, { when: (x) => x.method === "POST" && x.body.side === "sell", what: "refuse" });
  r.runner.symbols = ["AAA"];
  const row = await r.runner.trial("K1", 1);
  assert.equal(row.cleanup.flat, false);
  assert.ok(sells(r).length <= 3);
  assert.match(r.runner.stopReason!, /not flat/);
  invariants(r);
});

test("the clean-up's sale lands late (1.2 s after no answer): it is found, and not sold again", { timeout: 120_000 }, async () => {
  const r = rig();
  const http = r.a.http;
  let late = 0;
  r.a.faults.push({ when: (x) => x.method === "PATCH", what: "refuse", times: 1 });
  const run = new T.TrailRunner({ ...(r.runner as any).d, http: async (x: any) => {
    if (x.method !== "POST" || x.body.side !== "sell" || late++ > 0) return http(x);
    await r.clock.sleep(5_000);
    void r.clock.sleep(1_200).then(() => http(x));
    throw new Error("timeout");
  } });
  run.symbols = ["AAA"];
  const row = await run.trial("K1", 1);
  assert.equal(late, 1, "one sale");
  assert.equal(row.surprise, null);
  assert.equal(row.cleanup.flat, true);
  flat(r);
});

test("shares sold by something else (held 0, this trial's records say 1): nothing is sold, and the run stops as a surprise", { timeout: 120_000 }, async () => {
  const r = rig();
  const http = r.a.http;
  const run = new T.TrailRunner({ ...(r.runner as any).d, http: async (x: any) => {
    if (x.method === "PATCH") {
      r.a.pos.delete("AAA");
      r.a.faults.push({ when: (y) => y.method === "PATCH", what: "refuse" });
    }
    return http(x);
  } });
  run.symbols = ["AAA"];
  const row = await run.trial("K1", 1);
  assert.equal(sells(r).length, 0);
  assert.equal(row.cleanup.flat, true);
  assert.match(row.surprise, /sold by something else/);
});

test("a position that shows up late (4 s behind): flat is not believed while the trial's own shares are unsold", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.listLagMs = 4_000;
  r.a.faults.push({ when: (x) => x.method === "PATCH", what: "refuse", times: 1 });
  r.a.faults.push({ when: (x) => x.method === "GET" && /status=all/.test(x.path), what: "429", times: 1 }); // ends the trial within 1 s of the fill
  r.runner.symbols = ["AAA"];
  const row = await r.runner.trial("K1", 1);
  assert.equal(row.cleanup.flat, true, JSON.stringify(row.cleanupNotes));
  assert.equal(sells(r).length, 1);
  assert.equal(row.surprise, null);
  flat(r);
});

test("guards: a stale open order in the first read is given time, and a lasting one refuses", { timeout: 120_000 }, async () => {
  for (const [stale, ok] of [[2, true], [99, false]] as const) {
    const r = rig();
    const http = r.a.http;
    let n = 0;
    const run = new T.TrailRunner({ ...(r.runner as any).d, http: async (x: any) => {
      const a = await http(x);
      return /status=open/.test(x.path) && n++ < stale ? { ...a, json: [{ id: "x", symbol: "AAA" }] } : a;
    } });
    const res = await run.run({ checkOnly: true });
    assert.equal(res.refused === null, ok);
  }
});

test("the run's limit cuts a trial's steps short even inside the trial's own limit", { timeout: 120_000 }, async () => {
  const r = rig({ maxMs: 8_000 });
  r.a.price = () => 50; // the raised stop is never reached, so the trial would watch for 30 s
  r.runner.symbols = ["AAA"];
  const row = await r.runner.trial("K1", 1);
  assert.equal(row.ended, "the run's time limit");
  assert.ok(row.bodyMs < 11_000, `${row.bodyMs}`);
  flat(r);
});

test("429: the run stops, the clean-up still ends flat, no more buys", { timeout: 120_000 }, async () => {
  for (const w of [(x: any) => x.method === "PATCH", (x: any) => x.method === "POST" && x.body.side === "buy", (x: any) => x.method === "GET" && /status=all/.test(x.path)]) {
    const r = rig();
    r.a.faults.push({ when: w, what: "429", times: 1 });
    await r.runner.run();
    assert.match(r.runner.stopReason!, /429/);
    assert.equal(r.trials().length, 1);
    assert.equal(buys(r).length, 1);
    invariants(r);
    flat(r);
  }
});

test("remaining under 100: the run stops after a flat clean-up", { timeout: 120_000 }, async () => {
  const r = rig();
  const http = r.a.http;
  let n = 0;
  const run = new T.TrailRunner({ ...(r.runner as any).d, http: async (x: any) => {
    if (x.method === "PATCH" && ++n === 1) r.a.remainingForced = 99;
    return http(x);
  } });
  await run.run();
  assert.match(run.stopReason!, /fell to 99/);
  assert.equal(r.trials().length, 1);
  flat(r);
  // Already under 100 at the start: refused, nothing sent.
  const low = rig();
  low.a.remainingForced = 80;
  assert.match((await low.runner.run()).refused.join(), /fell to 80/);
  assert.equal(low.a.log.filter((x) => x.method !== "GET").length, 0);
});

test("a stuck cancel: nothing is sold over it, the run stops and says not flat; a slow cancel (5 s) is waited out", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.faults.push({ when: (x) => x.method === "PATCH", what: "refuse", times: 1 });
  r.a.stuckCancels = true;
  const res = await r.runner.run();
  assert.equal(res.notFlat, true);
  assert.equal(sells(r).length, 0, "nothing sold while an exit is open");
  assert.equal(r.trials().length, 1);
  assert.match(r.runner.stopReason!, /not flat/);
  assert.ok(r.said.some((s) => /^NOT FLAT/.test(s)));
  assert.ok(r.trials()[0].cleanupMs < 90_000, "the clean-up is bounded");
  assert.equal(res.criteria.uncapped.state, "NOT MET");
  assert.equal(res.criteria.capped.state, "NOT MET");
  assert.ok(r.said.some((s) => /after K1 run 1: AAA: 1 share\(s\) left; its stop still rests/.test(s)), r.said.join("\n"));
  invariants(r);
  const slow = rig();
  slow.a.cancelMs = 5_000;
  slow.a.faults.push({ when: (x) => x.method === "PATCH", what: "refuse", times: 1 });
  slow.runner.symbols = ["AAA"];
  const row = await slow.runner.trial("K1", 1);
  assert.equal(row.cleanup.flat, true, JSON.stringify(row.cleanupNotes));
  invariants(slow);
  flat(slow);
});

test("lagging lists (2 s behind): no false stop, no second sale; what they showed after a raise is counted", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.listLagMs = 2_000;
  const res = await r.runner.run();
  assert.equal(r.runner.stopReason, null, r.runner.stopReason ?? "");
  assert.equal(res.notFlat, false);
  invariants(r);
  flat(r);
  assert.ok(r.end().reads.oldLive > 0, "the lagging all list still showed the old stop");
  assert.equal(r.trials().filter((x) => x.trial === "K8").length >= 3, true);
});

test("a lagging list that shows the old stop as replaced: today's checks would misread it, and it is counted", { timeout: 120_000 }, async () => {
  const r = rig();
  const http = r.a.http;
  // For 1 s after a replace the all list shows the old stop, replaced, in place of the new one.
  let at = -Infinity;
  let old: any = null;
  const run = new T.TrailRunner({ ...(r.runner as any).d, http: async (x: any) => {
    if (x.method === "PATCH" && x.body.stop_price) {
      old = structuredClone(r.a.orders.get(x.path.split("/").pop()));
      at = r.clock.t;
    }
    const a = await http(x);
    if (/status=all/.test(x.path) && r.clock.t - at < 1_000) for (const o of a.json) if (o.legs) o.legs = o.legs.map((l: any) => (l.type === "stop" ? { ...old, status: "replaced" } : l));
    return a;
  } });
  run.symbols = ["AAA"];
  await run.trial("K2", 1);
  const s = T.readSummary(r.rows);
  assert.ok(s.oldReplacedOnly > 0 && s.misreadLooks > 0 && s.lastMisreadMs < 1_500);
  assert.ok(T.criteriaLines(r.rows).some((x) => /today's checks would have read the stop as missing in \d+ of \d+ looks, the last \d+ ms after the answer/.test(x)));
});

test("time: a slow broker and a price that never moves: no trial starts and no step runs past 15 minutes, the guaranteed trials all run", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.latencyMs = 700;
  r.a.price = (s) => (s === "AAA" ? 50 : s === "BBB" ? 120 : 33); // the raised stop is never reached
  await r.runner.run();
  const first = r.runner.firstBuyAt!;
  assert.ok(buys(r).every((b) => b.t - first < T.MAX_RUN_MS));
  // Nothing but a clean-up (reads, cancels, sales) after the 15 minutes.
  assert.ok(r.a.log.filter((x) => x.method === "PATCH").every((x) => x.t - first <= T.MAX_RUN_MS));
  const kinds = r.trials().map((x) => x.trial);
  for (const k of ["K1", "K2", "K4"]) assert.ok(kinds.includes(k), `${k}: ${kinds.join(" ")}`);
  assert.ok(kinds.filter((k) => k === "K8").length >= 3, kinds.join(" "));
  for (const t of r.trials()) assert.ok(t.bodyMs <= T.LIMIT_MS[t.trial]! - T.CLEANUP_MS + 8_000, `${t.trial} ${t.bodyMs}`);
  invariants(r);
  flat(r);
  // A short run: --max-minutes 2.
  const s = rig({ maxMs: 120_000 });
  await s.runner.run();
  assert.ok(buys(s).every((b) => b.t - s.runner.firstBuyAt! < 120_000));
  assert.ok(s.a.log.filter((x) => x.method === "PATCH").every((x) => x.t - s.runner.firstBuyAt! <= 120_000));
  invariants(s);
  flat(s);
});

test("interrupted: the trial ends, its clean-up runs, nothing more is bought", { timeout: 120_000 }, async () => {
  const r = rig();
  const http = r.a.http;
  const run = new T.TrailRunner({ ...(r.runner as any).d, http: async (x: any) => {
    if (x.method === "PATCH") run.stop("interrupted (SIGINT)");
    return http(x);
  } });
  await run.run();
  assert.equal(buys(r).length, 1);
  assert.equal(run.stopReason, "interrupted (SIGINT)");
  flat(r);
});

test("the worker's sweep takes an unfilled buy: not run, nothing sent again, the run goes on", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.fillMs = 5_000;
  r.a.sweepUnfilledBuys = true;
  r.runner.symbols = ["AAA"];
  const row = await r.runner.trial("K8", 1);
  assert.match(row.notRun, /not run/);
  assert.equal(T.judgeRow(row).verdict, "not settled");
  assert.equal(row.cleanup.flat, true);
  assert.equal(r.runner.stopReason, null);
  assert.equal(buys(r).length, 1);
  flat(r);
});

test("shares that are not the trial's: only its own are sold, and the run stops as a surprise", { timeout: 120_000 }, async () => {
  const r = rig();
  const http = r.a.http;
  const run = new T.TrailRunner({ ...(r.runner as any).d, http: async (x: any) => {
    if (x.method === "PATCH") {
      r.a.pos.set("AAA", (r.a.pos.get("AAA") ?? 0) + 5); // someone else bought 5
      r.a.faults.push({ when: (y) => y.method === "PATCH", what: "refuse" });
    }
    return http(x);
  } });
  run.symbols = ["AAA"];
  const row = await run.trial("K1", 1);
  assert.equal(r.a.pos.get("AAA"), 5, "the other 5 shares are untouched");
  assert.equal(sells(r).reduce((n, s) => n + Number(s.body.qty), 0), 1);
  assert.match(row.surprise, /owns 1/);
  assert.equal(row.cleanup.flat, false);
  assert.match(run.stopReason!, /surprise/);
});

test("K7: the raise wins or the cancel wins, recorded either way; both sends left within the delay", { timeout: 120_000 }, async () => {
  for (const [patchLatencyMs, winner] of [[20, "raise"], [600, "cancel"]] as const) {
    const r = rig();
    r.a.patchLatencyMs = patchLatencyMs;
    r.runner.symbols = ["AAA"];
    const row = await r.runner.trial("K7", 1, { delayMs: 50 });
    assert.equal(row.k7.winner, winner, JSON.stringify(row.k7));
    assert.equal(T.judgeRow(row).verdict, "pass");
    assert.equal(Date.parse(row.k7.cancel.sentAt) - Date.parse(row.k7.raise.sentAt), 50);
    assert.equal(row.cleanup.flat, true);
    invariants(r);
    flat(r);
  }
});

test("K2 and K6: the raised stop outliving the take-profit is a fail, and the clean-up takes it away", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.stopSurvivesTakeProfit = true;
  r.runner.symbols = ["AAA"];
  const row = await r.runner.trial("K2", 1);
  assert.equal(T.judgeRow(row).checks.raisedStopCancelled, false);
  assert.equal(T.judgeRow(row).verdict, "fail");
  assert.equal(row.cleanup.flat, true);
  flat(r);
});

test("K4 when Alpaca leaves the raised stop in place: a fail, still flat", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.partialCancelsStop = false;
  r.a.partialQty = 1;
  r.a.restMs = 30_000;
  r.runner.symbols = ["AAA"];
  const row = await r.runner.trial("K4", 1);
  assert.equal(T.judgeRow(row).verdict, "fail", JSON.stringify(row.k4));
  assert.equal(row.cleanup.flat, true, JSON.stringify(row.cleanupNotes));
  invariants(r);
  flat(r);
});

test("K1's trigger raise refused near the price: tried once more 0.3 percent under; refused there too, a fail; the first raise refused, a fail", { timeout: 120_000 }, async () => {
  for (const [times, want, sells2] of [[1, "pass", true], [99, "fail", false]] as const) {
    const r = rig();
    let n = 0;
    r.a.faults.push({ when: (x) => x.method === "PATCH" && Boolean(x.body.stop_price) && ++n > 1, what: "refuse", times, message: "stop price must be less than current price" });
    let t0 = 0;
    r.a.price = (_s, t) => 50 - (n > 1 ? Math.min(0.4, ((t - (t0 ||= t)) / 1_000) * 0.04) : 0); // then it slides to the stop
    r.runner.symbols = ["AAA"];
    const row = await r.runner.trial("K1", 1);
    assert.equal(T.judgeRow(row).verdict, want, `${row.ended} ${JSON.stringify(T.judgeRow(row).checks)} ${JSON.stringify(row.raises.map((x: any) => [x.newStop, x.ok, x.nearPrice]))}`);
    assert.equal(row.raises[1].nearPrice, true);
    assert.equal(row.raises[2].nearPrice, false);
    assert.ok(Date.parse(row.raises[2].sentAt) - Date.parse(row.raises[1].answeredAt) >= 1_000, "a second before the one further try");
    assert.equal(row.raises[2].ok, sells2);
    assert.equal(row.cleanup.flat, true);
    invariants(r);
    flat(r);
  }
  assert.equal(v(k1({ raises: [raise(), raise({ ok: false, refused: true, nearPrice: true })] })), "not settled");
  assert.equal(v(k1({ raises: [raise(), raise({ ok: false, refused: true, nearPrice: false, oldAfter: { status: "held" }, tpAtRefusal: { status: "new" } })] })), "fail");
});

test("K5: a client id Alpaca does not keep is a fail of K5 only", { timeout: 120_000 }, async () => {
  const r = rig();
  r.a.keepsReplaceClientId = false;
  r.runner.symbols = ["AAA"];
  const row = await r.runner.trial("K2", 1);
  assert.equal(T.judgeK5(row), "fail");
  assert.equal(T.judgeRow(row).verdict, "pass", JSON.stringify(T.judgeRow(row).checks));
  flat(r);
});

test("one send each: the runner refuses a second POST of an id, a second PATCH of an order (but for the one exception), a third DELETE", { timeout: 120_000 }, async () => {
  const r = rig();
  await r.runner.req("POST", "/v2/orders", { client_order_id: "ptest-20261201-x", symbol: "AAA", qty: "1", side: "buy", type: "market" });
  await assert.rejects(() => r.runner.req("POST", "/v2/orders", { client_order_id: "ptest-20261201-x" }), /again/);
  await r.runner.req("PATCH", "/v2/orders/a", {});
  await assert.rejects(() => r.runner.req("PATCH", "/v2/orders/a", {}), /again/);
  await assert.rejects(() => r.runner.req("PATCH", "/v2/orders/a", {}, { otherPrice: true }), /again/, "the same price again");
  await r.runner.req("PATCH", "/v2/orders/a", { stop_price: "1.00" }, { otherPrice: true }); // refused (404) the first time, another price
  await assert.rejects(() => r.runner.req("PATCH", "/v2/orders/a", { stop_price: "2.00" }, { otherPrice: true }), /again/);
  r.a.faults.push({ when: (x) => x.path === "/v2/orders/b", what: "timeout", times: 1 });
  await r.runner.req("PATCH", "/v2/orders/b", { stop_price: "1.00" });
  await assert.rejects(() => r.runner.req("PATCH", "/v2/orders/b", { stop_price: "2.00" }, { otherPrice: true }), /again/, "an unclear replace is never followed by another");
  await r.runner.req("DELETE", "/v2/orders/a");
  await r.runner.req("DELETE", "/v2/orders/a");
  await assert.rejects(() => r.runner.req("DELETE", "/v2/orders/a"), /again/);
});

// ---- the command line (no key file, no network: every case here ends before the key file is read) ----
const TOOL = join(import.meta.dirname, "../tools/trail-trials.mjs");
const cli = (...a: string[]) => spawnSync(process.execPath, [TOOL, ...a], { encoding: "utf8", timeout: 20_000, env: { ...process.env, GIT_CEILING_DIRECTORIES: realpathSync(tmpdir()) }, stdio: ["ignore", "pipe", "pipe"] });

test("command line: refuses bad arguments before anything else, and judges a record file offline", { timeout: 120_000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), "trail-cli-"));
  try {
    const out = join(dir, "o.jsonl");
    const plain = join(dir, "plain");
    mkdirSync(plain);
    const base = ["--dir", join(import.meta.dirname, ".."), "--reviewed", "0000000", "--date", DATE, "--out", out];
    for (const [a, re] of [
      [[], /required/],
      [["--dir", "x", "--reviewed", "abc", "--date", DATE, "--out", out], /required/],
      [[...base, "--max-minutes", "16"], /1 to 15/],
      [[...base, "--max-minutes", "0"], /1 to 15/],
      [[...base, "--symbols", "AAA,b.b"], /1 to 6 symbols/],
      [["--dir", plain, "--reviewed", "0000000", "--date", DATE, "--out", out], /not in a git checkout/],
      [["--criteria", "--out", join(dir, "none.jsonl")], /existing record file/],
    ] as Array<[string[], RegExp]>) {
      const r = cli(...a);
      assert.equal(r.status, 2, r.stdout + r.stderr);
      assert.match(r.stdout, re);
    }
    // Beside a key file it refuses, and never reads or prints it (a made-up one, in this test's own folder).
    const beside = join(dir, "beside");
    mkdirSync(beside);
    writeFileSync(join(beside, ".env.local"), "MADE_UP=marker-not-a-secret\n");
    const kf = cli("--dir", beside, "--reviewed", "0000000", "--date", DATE, "--out", join(dir, "new.jsonl"));
    assert.equal(kf.status, 2);
    assert.match(kf.stdout, /the checkout holds a key file/);
    assert.ok(!/marker-not-a-secret/.test(kf.stdout + kf.stderr));
    // The paths are checked before --out is read: inside the repo refuses, also through a link, even when it already holds a run.
    const repoIn = join(import.meta.dirname, "trail-trials-rig.ts");
    const rp = cli("--dir", join(import.meta.dirname, ".."), "--reviewed", "0000000", "--date", DATE, "--out", repoIn);
    assert.match(rp.stdout, /--out must be outside the repo/);
    symlinkSync(import.meta.dirname, join(dir, "link"));
    assert.match(cli("--dir", join(import.meta.dirname, ".."), "--reviewed", "0000000", "--date", DATE, "--out", join(dir, "link", "x.jsonl")).stdout, /--out must be outside the repo/);
    symlinkSync(join(dir, "elsewhere.jsonl"), join(dir, "linked.jsonl"));
    assert.match(cli(...base.slice(0, -1), join(dir, "linked.jsonl")).stdout, /--out is a link/);
    assert.match(cli(...base.slice(0, -1), join(dir, "nowhere", "x.jsonl")).stdout, /folder does not exist/);
    const write = (rows: any[], tail = "") => writeFileSync(out, rows.map((x) => JSON.stringify(x)).join("\n") + "\n" + tail);
    const judge = () => cli("--criteria", "--out", out);
    const good = [k1(), k1({ run: 2, symbol: "B" }), k2(), k2({ run: 2, symbol: "B" })];
    write(whole(good));
    let r = judge();
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /K1 raise the stop twice, the raised stop sells: pass \(2 of 2 passed; 2 needed\)/);
    assert.match(r.stdout, /K4 .*: not settled \(0 of 0 passed; 1 needed\): it never ran/);
    assert.match(r.stdout, /UNCAPPED TEST STEPS: NOT SETTLED \(K4 not settled: it never ran; Michael decides\)/);
    // A crash in the middle of a write, a trial that began and has no result, no end row: in words, never a stack, never a pass.
    write([...whole([...good, k4()]).slice(0, -1), { event: "begin", trial: "K6", run: 1, symbol: "A" }], '{"event":"trial","trial":"K6","ra');
    r = judge();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, "");
    assert.match(r.stdout, /line 12 of the file is half written/);
    assert.match(r.stdout, /K6 run 1 \(A\) began and has no result/);
    assert.match(r.stdout, /no end record/);
    assert.match(r.stdout, /UNCAPPED TEST STEPS: NOT SETTLED \(the clean-ups not settled/);
    assert.match(r.stdout, /CAPPED TRAIL STEPS: NOT SETTLED/);
    // Fail, mixed, and a time limit.
    write(whole([...good, k4(), k2({ run: 3, final: { ...k2().final, held: 0, openConfirmed: 1, openLeft: 1 } })]));
    assert.match(judge().stdout, /UNCAPPED TEST STEPS: NOT MET \(K2 failed\)/);
    write(whole([k1(), k1({ run: 2, symbol: "B", final: null, ended: "the trial's time limit" }), ...good.slice(2), k4()]));
    r = judge();
    assert.match(r.stdout, /B, run 2: not settled \(.*it ended early: the trial's time limit/);
    assert.match(r.stdout, /UNCAPPED TEST STEPS: NOT SETTLED \(K1 not settled: run 2: the trial's time limit; Michael decides\)/);
    // Two runs in one file are refused, a check-only start beside a run is not.
    write([{ event: "start" }, ...whole(good), { event: "start" }, ...whole(good)]);
    r = judge();
    assert.equal(r.status, 2);
    assert.match(r.stdout, /more than one run/);
    write([{ event: "start", checkOnly: true }, { event: "start", guards: ["x"] }, { event: "start", guards: [] }, ...whole([...good, k4()])]);
    r = judge();
    assert.equal(r.status, 0);
    assert.match(r.stdout, /UNCAPPED TEST STEPS: MET \(K1, K2, K4 and the clean-ups pass\)/);
    // A real run refuses a file that already holds one; check-only rows alone are fine (it then goes on to the next check, the self-check).
    r = cli(...base);
    assert.equal(r.status, 2);
    assert.match(r.stdout, /already holds a run/);
    write([{ event: "start", checkOnly: true }]);
    assert.ok(!/already holds a run/.test(cli(...base).stdout));
    // Nothing raw in what is printed.
    assert.ok(!/idsLinked|[{}]/.test(r.stdout));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("structure: one fetch, in the command line file, through requestUrl; the core has none, no live address, and no retrying client call", { timeout: 120_000 }, () => {
  const main = readFileSync(TOOL, "utf8");
  const core = readFileSync(join(import.meta.dirname, "../tools/trail-trials-core.mjs"), "utf8");
  assert.equal(main.match(/fetch\(/g)!.length, 1);
  assert.match(main, /fetch\(requestUrl\(host, path\)/);
  assert.ok(!/fetch\(/.test(core));
  for (const s of [main, core]) {
    assert.ok(!/https:\/\/api\.alpaca\.markets/.test(s));
    assert.ok(!/submitEntry\(|submitSell\(|\.cancelOrder\(|cancelAllOrders|new AlpacaTrading/.test(s), "the worker's client retries, so it is not used to send");
    assert.ok(!/DELETE", "\/v2\/(orders"|positions)/.test(s), "no bulk cancel and no closing of positions");
    assert.ok(!/[\u2013\u2014]/.test(s));
  }
  // The key file is read once, after every refusal that needs no key.
  assert.equal(main.match(/loadEnvFile\(/g)!.length, 1);
  assert.ok(main.indexOf("checkout not clean") < main.indexOf("loadEnvFile("));
});
