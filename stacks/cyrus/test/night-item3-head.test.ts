// Item 3 reworked (Michael's answer of 2026-11-16, about 10:25 PM: "pacing at the head of the one-at-a-time sale queue, with the timer wired
// for production"). A first try (one entry's missing-exit, remainder or fast sale) waits for room only when its turn in the sale queue has
// come, so waiting first tries are released one at a time; at most 6 looks and 3 s; a sale of the whole account asked meanwhile ends the wait
// at once; the clock is the liquidator's own, a real timer in production (main.ts builds the Worker without `sleep`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FIRST_TRY_MAX_LOOKS, FIRST_TRY_PACING, FIRST_TRY_WAIT_MAX_MS, RequestBudget } from "../src/request-budget.ts";
import { Liquidator, SellGate } from "../src/sells.ts";
import { clientOrderIdFor } from "../src/gate.ts";
import { SimBroker } from "./sim-broker.ts";
import { D } from "./rig.ts";

const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");

// Positions whose exits are gone, and a liquidator on a clock the test moves; `room` answers `firstRoom`.
async function world(symbols: string[], opts: { realClock?: boolean } = {}) {
  const sim: any = new SimBroker(Date.UTC(2026, 10, 2, 15, 0));
  const holds: Array<{ until: number; res: () => void }> = [];
  const sleep = (ms: number) => new Promise<void>((res) => holds.push({ until: sim.simMs + ms, res }));
  const state = { room: false, asked: 0 };
  const events: Array<{ e: string; d: any; t: number }> = [];
  const liq: any = new Liquidator({
    broker: sim,
    gate: new SellGate({ broker: sim, say: async () => true, nowMs: () => sim.simMs }),
    now: () => new Date(sim.simMs),
    ...(opts.realClock ? {} : { sleep }),
    log: (e: string, d: any) => void events.push({ e, d, t: sim.simMs }),
    firstRoom: () => (state.asked++, state.room),
  });
  for (const s of symbols) {
    const id = clientOrderIdFor(D, s, 1);
    await sim.submitEntry({ symbol: s, qty: 5, stopPrice: 9, takeProfitPrice: 11, referencePrice: 10, clientOrderId: id });
    sim.fillEntry(id, 10);
    for (const l of sim.orders.find((x: any) => x.clientOrderId === id)!.legs) await sim.cancelOrder(l.id);
  }
  sim.advance(1_000);
  const sells: Array<{ s: string; t: number }> = [];
  const realSell = sim.submitSell.bind(sim);
  sim.submitSell = (x: any) => {
    sells.push({ s: x.symbol, t: sim.simMs });
    return realSell(x);
  };
  const drive = async (until: number) => {
    while (sim.simMs < until) {
      sim.advance(50);
      for (const h of holds.filter((h) => h.until <= sim.simMs)) {
        holds.splice(holds.indexOf(h), 1);
        h.res();
      }
      for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r));
    }
  };
  // Drives the clock until `p` settles (at most `maxMs` of simulated time), then returns its result.
  const settle = async <T,>(p: Promise<T>, maxMs = 60_000): Promise<T> => {
    let done = false;
    void p.then(() => (done = true), () => (done = true));
    const until = sim.simMs + maxMs;
    while (!done && sim.simMs < until) await drive(sim.simMs + 50);
    return p;
  };
  const first = (s: string) => liq.flatten({ reason: s, tradeDate: D, only: [s], ownEntryOnly: { maxQty: { [s]: 5 } }, yieldToPriority: true, maxRounds: 1, firstTry: 25 });
  return { sim, liq, state, events, sells, drive, first, settle };
}

test("item 3 reworked: the constants and the switch", () => {
  assert.equal(FIRST_TRY_WAIT_MAX_MS, 3_000);
  assert.equal(FIRST_TRY_MAX_LOOKS, 6);
  assert.equal(typeof FIRST_TRY_PACING.on, "boolean");
});

test("item 3 reworked: three first tries asked together wait one at a time at the head of the queue (never released together), each at most 3 s", async () => {
  const w = await world(["AAA", "BBB", "CCC"]);
  const t0 = w.sim.simMs;
  const all = [w.first("AAA"), w.first("BBB"), w.first("CCC")];
  await w.drive(t0 + 40_000);
  await w.settle(Promise.all(all));
  const t = (s: string) => w.sells.find((x) => x.s === s)!.t - t0;
  assert.ok(t("AAA") >= 2_900 && t("AAA") <= 3_300, `AAA sold at ${t("AAA")} ms (waited its 3 s)`);
  assert.ok(t("BBB") - t("AAA") >= 2_900, `BBB waited its own 3 s after AAA (${t("BBB") - t("AAA")} ms)`);
  assert.ok(t("CCC") - t("BBB") >= 2_900, `CCC after BBB (${t("CCC") - t("BBB")} ms)`);
  const paced = w.events.filter((x) => x.e === "first_try_paced");
  assert.equal(paced.length, 3);
  assert.ok(paced.every((x) => x.d.looks <= FIRST_TRY_MAX_LOOKS && x.d.waitedMs <= FIRST_TRY_WAIT_MAX_MS));
});

test("item 3 reworked: with room a first try goes at once; a retry (no firstTry) never waits", async () => {
  const w = await world(["AAA", "BBB"]);
  w.state.room = true;
  const t0 = w.sim.simMs;
  const a = w.first("AAA");
  await w.drive(t0 + 500);
  assert.equal(w.sells.filter((x) => x.s === "AAA").length, 1, "at once");
  await w.settle(a);
  w.state.room = false;
  const asked = w.state.asked;
  const t1 = w.sim.simMs;
  const b = w.liq.flatten({ reason: "BBB", tradeDate: D, only: ["BBB"], ownEntryOnly: { maxQty: { BBB: 5 } }, maxRounds: 1 });
  await w.drive(t1 + 500);
  assert.equal(w.sells.filter((x) => x.s === "BBB").length, 1, "the retry at once");
  await w.settle(b);
  assert.equal(w.state.asked, asked, "and never asked for room");
});

test("item 3 reworked: the count bound: with a clock that does not move, the wait ends after 6 looks", async () => {
  const sim: any = new SimBroker(Date.UTC(2026, 10, 2, 15, 0));
  let looks = 0;
  const liq: any = new Liquidator({ broker: sim, gate: new SellGate({ broker: sim, say: async () => true, nowMs: () => sim.simMs }), now: () => new Date(sim.simMs), sleep: async () => undefined, firstRoom: () => (looks++, false) });
  await liq.waitAtHead({ reason: "x", tradeDate: D, firstTry: 25 });
  assert.equal(looks, FIRST_TRY_MAX_LOOKS + 1, "the first look, then 6 more, and it stops");
});

test("item 3 reworked: a sale of the whole account asked while a first try waits at the head ends the wait at once; the first try stands aside", async () => {
  const w = await world(["AAA"]);
  const t0 = w.sim.simMs;
  const a = w.first("AAA");
  await w.drive(t0 + 1_000);
  const whole = w.liq.flatten({ reason: "flatten command", tradeDate: D, maxRounds: 1 });
  await w.drive(w.sim.simMs + 200);
  const r: any = await w.settle(a);
  assert.equal(r.stoodAside, "whole account");
  assert.ok(w.events.some((x) => x.e === "first_try_paced" && x.d.wholeAccount === true && x.d.waitedMs < 1_500));
  await w.settle(whole);
});

test("item 3 reworked: with no clock given (as main.ts builds the Worker), the wait runs on a real timer", async () => {
  const w = await world(["AAA"], { realClock: true });
  const started = Date.now();
  setTimeout(() => (w.state.room = true), 400);
  await w.liq.waitAtHead({ reason: "AAA", tradeDate: D, only: ["AAA"], firstTry: 25 });
  const real = Date.now() - started;
  assert.ok(real >= 350 && real < 3_300, `waited ${real} ms of real time`);
});

test("item 3 reworked: the production wiring: main.ts passes no sleep; the worker hands the liquidator its sleep (none) and the budget's room rule; the liquidator falls back to a real timer; first tries are marked in risk.ts, not paced there", () => {
  assert.doesNotMatch(src("main.ts").match(/new Worker\(\{[\s\S]*?\n\}\);/)![0], /\bsleep\b/);
  const worker = src("worker.ts");
  assert.match(worker, /new Liquidator\(\{ broker: deps\.broker, gate: this\.sellGate, now: deps\.now, sleep: deps\.sleep,/);
  assert.match(worker, /firstRoom: \(n\) => this\.budget\.firstRoom\(n\),/);
  assert.match(src("sells.ts"), /this\.sleep = deps\.sleep \?\? \(\(ms\) => new Promise<void>\(\(r\) => setTimeout\(r, ms\)\)\);/);
  const risk = src("risk.ts");
  assert.match(risk, /\.\.\.\(!timedOutTry && !ordinaryRetry && protectAt === null \? \{ firstTry: FIRST_TRY_MOST \} : \{\}\),/);
  assert.doesNotMatch(risk, /paceFirst\(/, "no pacing left in risk.ts");
  const b = new RequestBudget({ now: () => 0, remaining: () => 44 });
  assert.equal(b.firstRoom(25), false);
});
