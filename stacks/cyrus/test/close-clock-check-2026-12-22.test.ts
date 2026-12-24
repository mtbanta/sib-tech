// Michael's answer 1 of 2026-12-22 (entry 226 of builds/c2-decisions-in-force.md), word for word: "Clock check before close-out sales: yes, but only
// for tries that start within the last 5 minutes before the close, so regular close-outs aren't slowed." The close-out (closeout.ts, sells.ts)
// against the simulated Alpaca: every request takes `lag` ms (reaching Alpaca halfway) and the market closes at 21:00:00 UTC on the simulator's
// clock. The lags are chosen to cross the close, not measured. Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { AlpacaError, AlpacaTrading } from "../src/alpaca-trading.ts";
import { CLOSE_CHECK_WITHIN_MS, UNREAD_POSITIONS, closeCheckFor, closeOut, type CloseoutOptions } from "../src/closeout.ts";
import { clientOrderIdFor } from "../src/gate.ts";
import { CLOSE_CHECKS_TOTAL_MS, CLOSE_CHECK_TIMEOUT_MS, Liquidator, SellGate } from "../src/sells.ts";
import { MemoryStore } from "../src/store.ts";
import { FakeBroker, settings } from "./helpers.ts";
import { D, rig, settle, z } from "./rig.ts";
import { SimBroker } from "./sim-broker.ts";

const CLOSE = Date.UTC(2026, 10, 2, 21, 0);
const NAMES = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((c) => `A${c}A`);
const USED_UP = "this sale's 2 seconds of clock checks were used up and the close has passed by the worker's own clock, so this sell was not sent";
type ClockFault = "none" | "throws" | "hangs";

async function world(o: { beforeCloseMs: number; symbols?: number; lag?: number; closeMs?: number; clockLateFault?: ClockFault; checkMs?: number; refuseSells?: number; clockBackMs?: number; failCheck?: number; silentCheck?: number; timerEarlyMs?: number }) {
  const close = o.closeMs ?? CLOSE;
  const start = close - o.beforeCloseMs;
  const sim = new SimBroker(start - 60_000);
  sim.cancelMs = 200;
  for (const s of NAMES.slice(0, o.symbols ?? 1)) {
    const id = clientOrderIdFor(D, s, 1);
    await sim.submitEntry({ symbol: s, qty: 5, stopPrice: 45, takeProfitPrice: 55, referencePrice: 50, clientOrderId: id });
    sim.fillEntry(id, 50);
  }
  sim.advanceTo(start);
  const lag = o.lag ?? 100;
  let nth = 0; // the checks right before the sells, counted; the `failCheck`th one fails after `lag`
  let refuse = o.refuseSells ?? 0; // this many sells are refused first
  let behindMs = 0; // the worker's own clock steps back by `clockBackMs` during the first check
  const calls: Array<{ name: string; at: number; oneTryMs?: number }> = [];
  for (const name of ["listOrdersPaged", "listPositions", "getClock", "getOrderById", "cancelOrder", "cancelAllOrders", "submitSell", "setAccountConfig"]) {
    const f = (sim as any)[name].bind(sim);
    (sim as any)[name] = async (...a: any[]) => {
      if (name === "getClock" && a[0] !== undefined && (o.clockLateFault ?? "none") !== "none") {
        calls.push({ name, at: sim.simMs, oneTryMs: a[0] });
        sim.advance(o.clockLateFault === "hangs" ? a[0] : lag); // the client gives up at its time limit
        throw new Error("no answer (test)");
      }
      // `checkMs`: how long the checks right before the sells take to answer (the other requests keep `lag`).
      const mine = name === "getClock" && a[0] !== undefined ? (o.checkMs ?? lag) : lag;
      if (name === "getClock" && a[0] !== undefined && (++nth === o.failCheck || nth === o.silentCheck)) {
        calls.push({ name, at: sim.simMs, oneTryMs: a[0] });
        sim.advance(nth === o.silentCheck ? a[0] : lag);
        throw new Error("an error at once, or silence to the limit (test)");
      }
      if (mine > (name === "getClock" ? (a[0] ?? Infinity) : Infinity)) {
        calls.push({ name, at: sim.simMs, oneTryMs: a[0] });
        sim.advance(a[0] - (o.timerEarlyMs ?? 0));
        throw new Error("no answer in time (test)");
      }
      sim.advance(mine / 2);
      calls.push({ name, at: sim.simMs, ...(name === "getClock" && a[0] !== undefined ? { oneTryMs: a[0] } : {}) });
      if (name === "submitSell" && refuse-- > 0) throw new AlpacaError("refused (test)", 403);
      if (mine !== lag && a[0] !== undefined && behindMs === 0) behindMs = o.clockBackMs ?? 0;
      const open = sim.simMs < close;
      const v = name === "getClock" ? { isOpen: open, timestamp: new Date(sim.simMs).toISOString(), nextOpen: "", nextClose: new Date(open ? close : close + 24 * 3_600_000).toISOString() } : await f(...a);
      sim.advance(mine / 2);
      return v;
    };
  }
  const logs: Array<{ event: string; data: any }> = [];
  const log = (event: string, data?: Record<string, unknown>) => void logs.push({ event, data });
  const said: Array<{ channel: string; text: string }> = [];
  const say = async (channel: string, text: string) => (said.push({ channel, text }), true);
  const now = () => new Date(sim.simMs - behindMs);
  const gate = new SellGate({ broker: sim, say, nowMs: () => sim.simMs, log });
  const liquidator = new Liquidator({ broker: sim, gate, now, sleep: sim.sleep, log });
  const store = new MemoryStore();
  const run = (opts: CloseoutOptions = {}) => closeOut({ broker: sim, liquidator, store, now, say, sleep: sim.sleep, log }, D, { closeAt: new Date(close), ...opts });
  const sells = () => calls.filter((c) => c.name === "submitSell");
  const checks = () => calls.filter((c) => c.oneTryMs !== undefined);
  return { sim, calls, sells, checks, logs, said, store, run, close };
}

test("which tries are checked: the close-out, its retry and the emergency one, from 5 minutes before the close; by the clock's own close, else the known one", () => {
  const at = (ms: number) => new Date(CLOSE - ms).getTime();
  const iso = new Date(CLOSE).toISOString();
  for (const path of ["close-out", "retry", "emergency"] as const) {
    assert.deepEqual(closeCheckFor(path, at(CLOSE_CHECK_WITHIN_MS), iso, undefined), { closeAtMs: CLOSE });
    assert.equal(closeCheckFor(path, at(CLOSE_CHECK_WITHIN_MS + 1), iso, undefined), null, "one ms earlier: not checked");
    assert.deepEqual(closeCheckFor(path, at(2_000), "", new Date(CLOSE)), { closeAtMs: CLOSE });
    assert.deepEqual(closeCheckFor(path, at(2_000), undefined, new Date(CLOSE)), { closeAtMs: CLOSE });
    assert.equal(closeCheckFor(path, at(2_000), "not a time", undefined), null);
    assert.equal(closeCheckFor(path, at(2_000), undefined, undefined), null);
    // The clock's own close wins (a half day the caller does not know of).
    assert.deepEqual(closeCheckFor(path, at(3 * 3_600_000 + 60_000), new Date(CLOSE - 3 * 3_600_000).toISOString(), new Date(CLOSE)), { closeAtMs: CLOSE - 3 * 3_600_000 });
  }
  // Michael's 5 minutes, as a number.
  assert.deepEqual([closeCheckFor("retry", CLOSE - 300_000, iso, undefined), closeCheckFor("retry", CLOSE - 300_001, iso, undefined)], [{ closeAtMs: CLOSE }, null]);
  for (const path of ["midday", "carried"] as const) assert.equal(closeCheckFor(path, at(2_000), iso, new Date(CLOSE)), null);
});

test("a try that starts seconds before the close: no sell goes out after a check that says closed; what is left is one request's own travel time", async () => {
  let stopped = 0;
  for (const path of ["close-out", "retry", "emergency"] as const) {
    for (const symbols of [1, 5]) {
      for (const lag of [100, 200, 300, 400, 600, 900]) {
        for (const beforeCloseMs of [1_000, 2_000, 4_000, 7_000]) {
          const w = await world({ beforeCloseMs, symbols, lag });
          const r = await w.run({ path });
          const name = `${path}, ${symbols}, lag ${lag}, ${beforeCloseMs} ms before`;
          // A sell takes half its lag to reach Alpaca, and the check's own answer the other half before it: the only time left.
          for (const s of w.sells()) assert.ok(s.at < CLOSE + lag, `${name}: a sell reached Alpaca ${s.at - CLOSE} ms after the close`);
          if (w.logs.some((l) => l.event === "sell_not_sent_market_closed")) {
            stopped++;
            assert.equal(r.flat, false, name);
            assert.equal(w.calls.filter((c) => c.name === "submitSell" && c.at > CLOSE + lag).length, 0, name);
          }
        }
      }
    }
  }
  assert.ok(stopped >= 10, `the check ended ${stopped} of these sales`);
});

test("the case the reviewer saw (2026-12-21): the sell that went out about 3 s after the close is not sent, the sale ends, Michael is told NOT FLAT once with the true reason", async () => {
  // As the reviewer's probe: started 2 s before the close, the shares only free after it.
  const w = await world({ beforeCloseMs: 2_000, symbols: 3, lag: 200 });
  w.sim.cancelMs = 4_000;
  const r = await w.run({ path: "retry" });
  assert.equal(w.sells().length, 0);
  assert.deepEqual([r.flat, r.remaining.length], [false, 3]);
  assert.equal(w.logs.filter((l) => l.event === "sell_not_sent_market_closed").length, 1, "the first sell's check ends the whole sale");
  const alerts = w.said.filter((s) => s.channel === "alerts");
  assert.equal(alerts.length, 1, alerts.map((a) => a.text).join(" | "));
  assert.match(alerts[0]!.text, /NOT FLAT after the close-out: AAA, ABA, ACA\..*the market closed before this sell went out, so it was not sent/);
  const row = w.store.events.find((e) => e.event === "closeout_result")!;
  assert.equal((row.data as any).flat, false);
  assert.ok((row.data as any).timing.reads.some((x: any) => x.what === "clock" && x.by === "gate"), "the check is in the stored reads");
});

test("the control: the same sale without the check (a path that has none) sends its sells after the close", async () => {
  const w = await world({ beforeCloseMs: 2_000, symbols: 3, lag: 200 });
  w.sim.cancelMs = 4_000;
  await w.run({ path: "midday" });
  assert.ok(w.sells().length > 0 && w.sells().every((c) => c.at > CLOSE + 1_000), JSON.stringify(w.sells()));
});

test("a try that starts just before the last 5 minutes sends exactly what it sent before; one that starts within them reads the clock once more before each sell and nothing else", async () => {
  for (const symbols of [1, 5, 20]) {
    const names = async (beforeCloseMs: number) => {
      const w = await world({ beforeCloseMs, symbols, lag: 20 });
      const r = await w.run({ path: "close-out" });
      assert.equal(r.flat, true);
      return w;
    };
    const early = await names(CLOSE_CHECK_WITHIN_MS + 1);
    const late = await names(CLOSE_CHECK_WITHIN_MS);
    assert.equal(early.checks().length, 0);
    assert.equal(late.checks().length, symbols, "one a sell");
    assert.equal(late.sells().length, symbols);
    for (const [i, c] of late.calls.entries()) {
      if (c.name === "submitSell") assert.equal(late.calls[i - 1]!.oneTryMs, CLOSE_CHECK_TIMEOUT_MS, "the check is the last thing before the sell");
    }
    assert.deepEqual(late.sells().length, early.sells().length);
    if (symbols === 1) assert.deepEqual(late.calls.filter((c) => c.oneTryMs === undefined).map((c) => c.name), early.calls.map((c) => c.name));
  }
});

test("the clock does not answer at the check: before the close the sell goes out, from the close on nothing is sent", async () => {
  for (const clockLateFault of ["throws", "hangs"] as const) {
    const before = await world({ beforeCloseMs: 4 * 60_000, symbols: 3, clockLateFault });
    const r = await before.run({ path: "retry" });
    assert.equal(r.flat, true, clockLateFault);
    assert.equal(before.sells().length, 3);
    assert.equal(before.checks().length, 1, "one try, no retry, and not asked again in this sale");
    const after = await world({ beforeCloseMs: 2_000, symbols: 3, lag: 200, clockLateFault });
    after.sim.cancelMs = 4_000;
    const r2 = await after.run({ path: "retry" });
    assert.equal(after.sells().length, 0, clockLateFault);
    assert.equal(r2.flat, false);
    assert.equal(after.checks().length, 1);
    assert.match(after.said.find((s) => s.channel === "alerts")!.text, /the market clock did not answer and the close has passed, so this sell was not sent/);
  }
});

// Group 1, round 1, finding B1: with the limit spent on every sell, 16 of these 20 were still held at the close.
test("a clock that stays silent costs one time limit a sale, not one a sell: 20 names started 8 s before the close are all sold", async () => {
  const w = await world({ beforeCloseMs: 8_000, symbols: 20, clockLateFault: "hangs" });
  const r = await w.run({ path: "retry" });
  assert.deepEqual([w.sells().length, w.checks().length, r.remaining.length], [20, 1, 0]);
  const last = w.sells().at(-1)!.at - (CLOSE - 8_000);
  assert.ok(last <= 6_000, `the last sell ${last} ms after the start`); // the reviewer's 4.05 s without any check, plus the one limit
});

// Michael's cap (entry 230). Without it 16 of these 20 were still held at the close (group 1, round 2, note 1).
test("a clock that answers slowly: a sale spends at most 2 s in total on its checks, then the worker's own clock decides; 20 names started 8 s before the close are all sold", async () => {
  assert.equal(CLOSE_CHECKS_TOTAL_MS, 2_000);
  const w = await world({ beforeCloseMs: 8_000, symbols: 20, checkMs: 900 });
  const r = await w.run({ path: "retry" });
  assert.deepEqual([w.sells().length, r.remaining.length], [20, 0]);
  assert.deepEqual(w.checks().map((c) => c.oneTryMs), [1_000, 1_000, 200], "0.9 s, 0.9 s, then the 0.2 s left");
  // The next sale starts with its own 2 s.
  const again = await world({ beforeCloseMs: 60_000, symbols: 3, checkMs: 900 });
  await again.run({ path: "retry" });
  const id = clientOrderIdFor(D, "AZA", 1);
  await again.sim.submitEntry({ symbol: "AZA", qty: 5, stopPrice: 45, takeProfitPrice: 55, referencePrice: 50, clientOrderId: id });
  again.sim.fillEntry(id, 50);
  const before = again.checks().length;
  await again.run({ path: "retry" });
  assert.equal(again.checks()[before]!.oneTryMs, 1_000);
});

test("after the 2 s are spent, nothing is sent from the close on by the worker's own clock", async () => {
  const w = await world({ beforeCloseMs: 5_000, symbols: 20, checkMs: 900 });
  const r = await w.run({ path: "retry" });
  assert.equal(w.checks().length, 3);
  assert.ok(w.sells().length > 0 && w.sells().length < 20, String(w.sells().length));
  for (const s of w.sells()) assert.ok(s.at < CLOSE + 100, `a sell reached Alpaca ${s.at - CLOSE} ms after the close`);
  assert.equal(r.flat, false);
  assert.ok(w.said.find((s) => s.channel === "alerts")!.text.includes(`: ${USED_UP}`), "the last check was cut short to 0.2 s");
  // The 2 s used up exactly, every check answered (the reviewer's case).
  const exact = await world({ beforeCloseMs: 4_000, symbols: 8, checkMs: 500 });
  await exact.run({ path: "retry" });
  assert.deepEqual(exact.checks().map((c) => c.oneTryMs), [1_000, 1_000, 1_000, 500]);
  const text = exact.said.find((s) => s.channel === "alerts")!.text;
  assert.ok(text.includes(`: ${USED_UP}`) && !text.includes("did not answer"), text);
});

test("a last check that fails at once, before the 2 s are used up, is still told as a clock that did not answer", async () => {
  const w = await world({ beforeCloseMs: 3_600, symbols: 8, checkMs: 500, failCheck: 4 });
  await w.run({ path: "retry" });
  assert.deepEqual(w.checks().map((c) => c.oneTryMs), [1_000, 1_000, 1_000, 500]);
  const text = w.said.find((s) => s.channel === "alerts")!.text;
  assert.ok(text.includes(": the market clock did not answer and the close has passed, so this sell was not sent"), text);
});

// Group 1, the cap's round 2: a real timer was measured ending 1 ms before its limit.
test("which text: a cut-short last check whose timer ends 1 ms early is told as used up; a full second of silence as no answer, also when it ends the 2 s", async () => {
  const early = await world({ beforeCloseMs: 5_000, symbols: 20, checkMs: 900, timerEarlyMs: 1 });
  await early.run({ path: "retry" });
  assert.deepEqual(early.checks().map((c) => c.oneTryMs), [1_000, 1_000, 200]);
  const a = early.said.find((s) => s.channel === "alerts")!.text;
  assert.ok(a.includes(`: ${USED_UP}`), a);
  const silent = await world({ beforeCloseMs: 4_000, symbols: 8, checkMs: 500, silentCheck: 3 });
  await silent.run({ path: "retry" });
  assert.deepEqual(silent.checks().map((c) => c.oneTryMs), [1_000, 1_000, 1_000]);
  const b = silent.said.find((s) => s.channel === "alerts")!.text;
  assert.ok(b.includes(": the market clock did not answer and the close has passed, so this sell was not sent"), b);
});

test("the 2 s, and a silent clock, count for the whole sale: refused sells tried again in later rounds do not start afresh", async () => {
  const slow = await world({ beforeCloseMs: 120_000, symbols: 3, checkMs: 900, refuseSells: 3 });
  await slow.run({ path: "retry" });
  assert.equal(slow.sells().length, 6, "each refused once, then sent");
  assert.deepEqual(slow.checks().map((c) => c.oneTryMs), [1_000, 1_000, 200]);
  const two = await world({ beforeCloseMs: 120_000, symbols: 2, checkMs: 900, refuseSells: 2 });
  await two.run({ path: "retry" });
  assert.deepEqual(two.checks().map((c) => c.oneTryMs), [1_000, 1_000, 200], "round 2 has only what round 1 left");
  const silent = await world({ beforeCloseMs: 120_000, symbols: 2, clockLateFault: "hangs", refuseSells: 2 });
  await silent.run({ path: "retry" });
  assert.deepEqual([silent.sells().length, silent.checks().length], [4, 1]);
});

test("the worker's own clock stepping back during a check gives no time back", async () => {
  const w = await world({ beforeCloseMs: 120_000, symbols: 6, checkMs: 900, clockBackMs: 5_000 });
  await w.run({ path: "retry" });
  assert.deepEqual(w.checks().map((c) => c.oneTryMs), [1_000, 1_000, 1_000, 200], "that one check counts as 0, the next ones as before");
});

test("a failed check, by the worker's own clock: sent up to the last ms before the close, not at the close itself", async () => {
  let atClose = 0;
  for (let beforeCloseMs = 500; beforeCloseMs <= 3_000; beforeCloseMs += 50) {
    const w = await world({ beforeCloseMs, clockLateFault: "throws" });
    await w.run({ path: "retry" });
    const c = w.checks()[0];
    if (!c) continue; // the round's own clock read already said closed
    const decided = c.at + 100;
    if (decided === CLOSE) atClose++;
    assert.equal(w.sells().length, decided < CLOSE ? 1 : 0, `decided ${decided - CLOSE} ms from the close`);
  }
  assert.ok(atClose > 0, "the exact close was met");
});

test("the 2 s with a clock at its normal speed (0.1 s): 20 sells are all checked, from the 21st the worker's own clock decides", async () => {
  for (const [symbols, checks] of [[19, 19], [20, 20], [26, 20]] as const) {
    const w = await world({ beforeCloseMs: 60_000, symbols });
    await w.run({ path: "close-out" });
    assert.deepEqual([w.sells().length, w.checks().length], [symbols, checks]);
  }
});

// Finding B2: what is still held is read again where the check ends the sale.
test("the sale ended by the check: positions gone by then make it flat; a failed read is never taken for flat", async () => {
  for (const what of ["gone", "one gone", "unread"] as const) {
    const w = await world({ beforeCloseMs: 2_000, symbols: 3, lag: 200 });
    w.sim.cancelMs = 4_000;
    const held: Map<string, unknown> = (w.sim as any).positionsMap;
    const clock = (w.sim as any).getClock.bind(w.sim);
    const positions = (w.sim as any).listPositions.bind(w.sim);
    let ended = false;
    (w.sim as any).getClock = async (ms?: number) => {
      const c = await clock(ms);
      if (ms !== undefined && !c.isOpen) {
        ended = true;
        if (what === "gone") held.clear();
        if (what === "one gone") held.delete("AAA");
      }
      return c;
    };
    (w.sim as any).listPositions = async () => { if (ended && what === "unread") throw new Error("no answer (test)"); return positions(); };
    const r = await w.run({ path: "retry" });
    assert.ok(ended, what);
    assert.equal(w.sells().length, 0);
    assert.deepEqual([r.flat, r.remaining], what === "gone" ? [true, []] : [false, what === "one gone" ? ["ABA", "ACA"] : [UNREAD_POSITIONS]], what);
  }
});

test("a half day: the check follows Alpaca's own close (12:00 PM CT)", async () => {
  const closeMs = Date.UTC(2026, 10, 2, 18, 0);
  const w = await world({ beforeCloseMs: 2_000, symbols: 2, lag: 200, closeMs });
  w.sim.cancelMs = 4_000;
  await w.run({ path: "close-out", closeAt: new Date(CLOSE) }); // a caller that still has the full day's close
  assert.equal(w.sells().length, 0);
  const ok = await world({ beforeCloseMs: 4 * 60_000, symbols: 2, closeMs });
  await ok.run({ path: "close-out" });
  assert.equal(ok.checks().length, 2);
});

test("the mid-day close-out is never checked, however late (`flatten` and the loss stop's sale do not go through closeOut)", async () => {
  const mid = await world({ beforeCloseMs: 60_000, symbols: 3 });
  await mid.run({ path: "midday" });
  assert.deepEqual([mid.sells().length, mid.checks().length], [3, 0]);
});

test("the emergency close-out's first try, whose own clock read fails, is checked against the close it knows, and its waits are not changed", async () => {
  const broker = new FakeBroker();
  broker.calendar = [{ date: D, open: "09:30", close: "16:00" }];
  broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: z("21:00:00").toISOString() };
  const r = rig({ broker, closeoutMinutes: 15, midday: false });
  await r.at("2026-11-01T22:10:00Z");
  await r.at("14:15:00");
  broker.positions = [{ symbol: "AAA", qty: 5, marketValue: 500, avgEntryPrice: 100, unrealizedPl: 0 }];
  const w = r.worker as any;
  w.pass = async () => { throw new Error("the database is unreachable (test)"); };
  const seen: any[] = [];
  const flatten = w.liquidator.flatten.bind(w.liquidator);
  w.liquidator.flatten = (o: any) => (seen.push(o), flatten(o));
  const clock = broker.getClock.bind(broker);
  let n = 0;
  (broker as any).getClock = async (ms?: number) => { if (++n > 1) throw new Error("no answer (test)"); return clock(); }; // only the emergency path's own read works
  await r.at("20:57:00");
  await settle();
  assert.equal(seen.length, 1);
  assert.deepEqual(seen[0].closeCheck, { closeAtMs: z("21:00:00").getTime() });
});

test("the client: a clock read with a time limit is one try, given up at that limit; without one it is the read it always was", async () => {
  let tries = 0;
  const hang = new AlpacaTrading(settings, { retryDelayMs: 0, fetchImpl: ((_u: any, init: any) => { tries++; return new Promise((_ok, no) => init.signal.addEventListener("abort", () => no(init.signal.reason))); }) as any });
  const keep = setTimeout(() => undefined, 5_000);
  const t0 = Date.now();
  await assert.rejects(hang.getClock(50));
  clearTimeout(keep);
  assert.equal(tries, 1);
  assert.ok(Date.now() - t0 < 1_500);
  tries = 0;
  const bad = new AlpacaTrading(settings, { retryDelayMs: 0, fetchImpl: (async () => (tries++, new Response("{}", { status: 500 }))) as any });
  await assert.rejects(bad.getClock());
  assert.equal(tries, 3);
  tries = 0;
  await assert.rejects(bad.getClock(500));
  assert.equal(tries, 1);
});

// Finding B2: the first emergency try must not be given `closeAt` (its wait for its own sells would end 2 minutes before the close instead of
// after 60 s, so here at once).
test("the emergency close-out's first try, 90 s before the close, still waits its 60 s for its own working sells", async () => {
  const broker = new FakeBroker();
  broker.calendar = [{ date: D, open: "09:30", close: "16:00" }];
  broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: z("21:00:00").toISOString() };
  let waits = 0;
  const r = rig({ broker, closeoutMinutes: 15, midday: false, sleep: async (ms) => { if (ms === 2_000) waits++; } });
  await r.at("2026-11-01T22:10:00Z");
  await r.at("14:15:00");
  broker.positions = [{ symbol: "AAA", qty: 5, marketValue: 500, avgEntryPrice: 100, unrealizedPl: 0 }];
  broker.sellsStick = true;
  const w = r.worker as any;
  w.pass = async () => { throw new Error("the database is unreachable (test)"); };
  waits = 0;
  await r.at("20:58:30");
  for (let i = 0; i < 40; i++) await settle();
  assert.ok(waits >= 30, `${waits} looks of 2 s`);
});
