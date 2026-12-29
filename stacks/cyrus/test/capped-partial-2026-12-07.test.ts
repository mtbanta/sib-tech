// Michael's item d of 2026-12-07 (src/capped-partial.ts), word for word: "d. Capped entries partly filled at the 5-second limit: cancel the
// unfilled rest, and protect the bought shares at once with a fresh stop at the entry's stop price (an exit pair if pair on is set), keeping
// the position. Today Alpaca cancels both exits when it cancels a partly filled entry (3 of 3 live), so this path replaces the race fix's
// sale for that case. Never sell more than held; the partial position is not trailed. This replaces my Dec 3 answer 3."
// Through the worker, from the prints to the gate to Alpaca (the simulator):
//   - case (i), partly filled at the limit: the rest cancelled, a fresh stop (or an exit pair with `pair on`) at the entry's own prices for
//     the final bought count (2 then 4 of 9: 4), the position kept; minutes later nothing sold, no fast sale, no missing-exit sale;
//   - case (ii), the cancel sent with nothing filled (the stop flag read off) and fills crossing it: no fast sale, the same protection for
//     the final count; with the flag on, unread or late, today's fast sale or sale;
//   - the exits left held (no second protection: today's held-exits sale of exactly the bought shares);
//   - the fresh stop refused (the price already under the stop) or unclear: the existing handling sells exactly the bought shares;
//   - the trail never raises the fresh stop;
//   - after `stop` the partly filled entry keeps working (his item 4 of 2026-12-03, about 5:20 PM, not replaced);
//   - a capped entry filled whole by a crossing fill keeps the fast sale (capped-worker-2026-12-03.test.ts pins it), and so does a load
//     entry (fast-sale tests unchanged).
// Every test ends on its own (simulated time, bounded loops).
import { test } from "node:test";
import assert from "node:assert/strict";
import { setPhase } from "../src/store.ts";
import { EXIT_PAIR_PHASE } from "../src/exit-pair.ts";
import { STORED_INFO_EVENTS } from "../src/run-log.ts";
import { AlpacaError } from "../src/alpaca-trading.ts";
import { cappedNotFilledLine, cappedPartialFinal, cappedSoldLine, partlyFilled } from "../src/capped-partial.ts";
import { SimBroker } from "./sim-broker.ts";
import { rig, settle, D } from "./rig.ts";
import { order } from "./helpers.ts";

const STOP = 98.9; // the entry's stop price: 1% under the 99.90 signal, rounded down
const TAKE = 101.9; // the entry's take-profit: 2% over the signal, rounded up

// The worker on a normal day with a bracket and `capped on` (and `pair on` / `trail on uncapped` when asked), after the gate has sent one
// capped entry (9 shares of AAA, limit 100.10, stop 98.90, take-profit 101.90). With `alpacaCancelsExits` the simulator cancels the held
// exits with a partly filled entry, as Alpaca did 3 of 3 times live on 2026-12-07.
async function setup(o: { pair?: boolean; trail?: boolean; alpacaCancelsExits?: boolean } = {}) {
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  sim.hideFilledParents = true;
  sim.cancelHeldExitsWithEntry = o.alpacaCancelsExits !== false;
  if (o.trail) sim.openShape20261118 = true; // as trail-rig.ts sets it for the trail's replaces
  const logged: Array<{ level: string; event: string; data: any; at: number }> = [];
  // With the trail: the latest quotes from the simulator's prices, as trail-rig.ts gives them (the trail reads them before a raise).
  const quotes = o.trail ? { latestQuotes: async (symbols: string[]) => new Map(symbols.map((x) => [x, { bid: sim.prices.get(x)!, ask: sim.prices.get(x)! + 0.01, atMs: sim.simMs }])) } : {};
  const r = rig<SimBroker>({ broker: sim, sleep: sim.sleep, simClock: sim, orderStream: true, log: (level, event, data) => void logged.push({ level, event, data, at: sim.simMs }), ...quotes });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 1000\napprove\nbracket stop 1% take 2%", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("13:30:00");
  if (o.pair) await setPhase(r.store, D, EXIT_PAIR_PHASE, "on");
  r.ownerSays("capped on", "14:10:00");
  await r.at("14:10:05");
  if (o.trail) {
    r.ownerSays("trail on uncapped", "14:10:10");
    await r.at("14:10:15");
  }
  await r.at("14:25:00");
  await r.at("14:40:00");
  await r.ramp("AAA", [...Array(12).fill(99.5), 99.9], "14:40:01");
  for (let i = 0; i < 5; i++) await settle();
  const e = sim.orders.find((x) => x.side === "buy" && x.symbol === "AAA")!;
  assert.ok(e && e.qty === 9, "the capped entry was sent");
  assert.equal(e.legs.find((l) => l.type === "stop")?.stopPrice, STOP, "the entry's stop leg");
  if (!o.trail) assert.equal(e.legs.find((l) => l.type === "limit")?.limitPrice, TAKE, "the entry's take-profit leg"); // (`trail on uncapped` moves it far out)
  assert.ok(e.legs.every((l) => l.status === "held"), "its exits held while it works");
  const sentAt = sim.simMs;
  const at = (ms: number) => new Date(sentAt + ms).toISOString().slice(11, 23);
  const upd = (event: string, filledQty: number, status: string) => ({ event, order: order({ id: e.id, clientOrderId: e.clientOrderId, symbol: "AAA", side: "buy", status, qty: 9, filledQty, filledAvgPrice: filledQty > 0 ? 100.05 : null, groupId: e.groupId }), positionQty: filledQty, atMs: sim.simMs, price: 100.05, fillQty: null }) as any;
  // `n` more shares fill; the entry keeps a pending cancel it had (the simulator's fill would overwrite it), and the live update is sent.
  const fill = async (n: number, live = true) => {
    const was = e.status;
    sim.partialFillEntry(e.clientOrderId, n, 100.05);
    if (was === "pending_cancel" && e.filledQty < e.qty) e.status = "pending_cancel";
    if (live) await r.orderUpdate(upd("partial_fill", e.filledQty, "partially_filled"));
  };
  const runOn = async (fromMs: number, steps: number, stepMs = 1_000) => {
    for (let k = 1; k <= steps; k++) await r.at(at(fromMs + k * stepMs));
  };
  const ev = (name: string) => logged.filter((x) => x.event === name);
  return { sim, r, logged, e, sentAt, at, upd, fill, runOn, ev, logTo: (level: string, event: string, data: any) => void logged.push({ level, event, data, at: sim.simMs }) };
}
type S = Awaited<ReturnType<typeof setup>>;

// Every sell order asked of the simulator, accepted or refused, in order: [quantity, stop price or null, take-profit or null].
function recordSells(s: S): Array<[number, number | null, number | null]> {
  const calls: Array<[number, number | null, number | null]> = [];
  const real = s.sim.submitSell.bind(s.sim);
  s.sim.submitSell = async (x: any) => {
    calls.push([x.qty, x.stopPrice ?? null, x.takeProfitPrice ?? null]);
    return real(x);
  };
  return calls;
}

// What every kept case must show: the fresh stop (or pair) for exactly `n` shares at the entry's own prices, the position kept, nothing sold,
// no fast sale, the rows, and the plain line with the alerts footer.
function keptWithProtection(s: S, n: number, pair: boolean) {
  assert.equal(s.e.status, "canceled", "Alpaca cancelled the entry's rest");
  assert.ok(s.e.legs.every((l) => l.status === "canceled"), `both exits cancelled: ${s.e.legs.map((l) => l.status).join("/")}`);
  assert.deepEqual(s.sim.sellLog.map((x) => [x.symbol, x.qty]), [], "nothing sold");
  assert.equal(s.sim.oversellAttempts, 0, "never more than held");
  assert.equal(s.sim.heldQty("AAA"), n, "the position kept");
  if (pair) {
    assert.deepEqual(s.sim.pairLog.map((x) => [x.symbol, x.qty, x.stopPrice, x.takeProfitPrice]), [["AAA", n, STOP, TAKE]], "one exit pair at the entry's own prices");
    assert.equal(s.sim.stopLog.length, 0, "no plain stop on top");
    assert.ok(s.sim.pairLog[0]!.clientOrderId.startsWith("cyrus-p-"), "the fresh stop's own prefix");
  } else {
    assert.deepEqual(s.sim.stopLog.map((x) => [x.symbol, x.qty, x.stopPrice]), [["AAA", n, STOP]], "one fresh stop at the entry's stop price");
    assert.equal(s.sim.pairLog.length, 0);
    assert.ok(s.sim.stopLog[0]!.clientOrderId.startsWith("cyrus-p-"), "the fresh stop's own prefix");
  }
  assert.ok(!s.logged.some((x) => x.event === "lost_exit_fast_start" || x.event === "lost_exit_fast"), "no fast sale");
  assert.ok(!s.logged.some((x) => x.event === "held_exits_of_cancelled_entry"), "not the held-exits sale");
  const fin = s.ev("capped_partial_final");
  assert.equal(fin.length, 1, "one decision row");
  assert.deepEqual([fin[0]!.data.status, fin[0]!.data.qty, fin[0]!.data.filledQty, fin[0]!.data.exits.join("/"), fin[0]!.data.route], ["canceled", 9, n, "canceled/canceled", pair ? "fresh stop or exit pair" : "fresh stop"]);
  const prot = s.ev("capped_partial_protect");
  assert.equal(prot.length, 1, JSON.stringify(prot.map((x) => x.data)));
  assert.deepEqual([prot[0]!.data.outcome, prot[0]!.data.placedQty, prot[0]!.data.stopPrice, prot[0]!.data.filledQty, prot[0]!.data.qty], [pair ? "exit pair placed" : "fresh stop placed", n, STOP, n, 9]);
  assert.ok(typeof prot[0]!.data.orderId === "string" && prot[0]!.data.orderId.length > 0, "the order id");
  const fresh = s.ev("fresh_stop");
  assert.equal(fresh.length, 1);
  assert.equal(fresh[0]!.data.cappedPartial, true);
  const lines = s.r.said("alerts").filter((t) => t.startsWith("**AAA: a capped entry bought"));
  assert.equal(lines.length, 1, s.r.said("alerts").join(" | "));
  const how = pair ? `an exit pair at the entry's own prices (stop ${STOP.toFixed(2)}, take-profit ${TAKE.toFixed(2)})` : `a fresh stop at ${STOP.toFixed(2)}, the entry's own stop price`;
  assert.ok(lines[0]!.startsWith(`**AAA: a capped entry bought ${n} of its 9 shares before Alpaca cancelled the rest at its 5 second limit.**\nI keep the ${n} share${n === 1 ? "" : "s"} with ${how}.`), lines[0]!);
  assert.ok(lines[0]!.trimEnd().endsWith("Paper trading only."), "the alerts footer");
  assert.ok(!s.r.said("alerts").some((t) => t.includes("so I sold") || t.includes("I sent a sell")), "no sale line");
  assert.equal(s.r.bot.posts.filter((p) => p.mention).length, 0, "no mention");
  assert.ok(!s.logged.some((x) => x.level === "error"), s.logged.filter((x) => x.level === "error").map((x) => x.event).join(","));
}

for (const pair of [false, true]) {
  test(`case (i), pair ${pair ? "on" : "off"}: 2 bought, then the 5 second limit, then 2 more fill while the cancel travels: the rest cancelled, ${pair ? "an exit pair" : "a fresh stop"} for the final 4 (not the first 2), kept for minutes`, async () => {
    const s = await setup({ pair });
    s.sim.advance(1_000);
    await s.fill(2);
    s.r.setNow(s.at(5_100));
    for (let i = 0; i < 10; i++) await settle();
    const cancel = s.ev("capped_partial_cancel");
    assert.equal(cancel.length, 1, s.logged.map((x) => x.event).join(","));
    assert.deepEqual([cancel[0]!.data.filledQty, cancel[0]!.data.qty, cancel[0]!.data.outcome], [2, 9, "answered"]);
    assert.equal(Date.parse(cancel[0]!.data.sentAt), cancel[0]!.at - cancel[0]!.data.msToAnswer, "the time the cancel was sent");
    assert.equal(s.e.status, "pending_cancel", "the cancel is travelling");
    await s.fill(2); // 2 more fill before it lands
    await s.runOn(5_100, 120);
    keptWithProtection(s, 4, pair);
  });
}

for (const pair of [false, true]) {
  test(`case (ii), pair ${pair ? "on" : "off"}: the cancel sent with nothing filled, then 2 and 2 more fill across it: no fast sale, ${pair ? "an exit pair" : "a fresh stop"} for the final 4`, async () => {
    const s = await setup({ pair });
    s.r.setNow(s.at(5_100));
    for (let i = 0; i < 10; i++) await settle();
    assert.ok((s.r.worker as any).entryExpiry.cancelSentAt(s.e.clientOrderId) !== undefined, "the cancel was sent");
    assert.equal(s.ev("capped_partial_cancel").length, 0, "the ordinary cancel, nothing filled at the read");
    await s.fill(2);
    s.sim.advance(50);
    await s.fill(2);
    await s.runOn(5_100, 120);
    const crossed = s.ev("capped_partial_crossed");
    assert.ok(crossed.length >= 1, "the crossing partial was seen");
    assert.deepEqual([crossed[0]!.data.filledQty, crossed[0]!.data.qty], [2, 9]);
    keptWithProtection(s, 4, pair);
  });
}

test("case (ii) without any live update (the fills seen only by the order sync): the same fresh stop for the 4", async () => {
  const s = await setup();
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  await s.fill(4, false);
  await s.runOn(5_100, 60);
  keptWithProtection(s, 4, false);
  const kept = s.ev("protective_sale_checks"); // entry 233 of 2026-12-22: its reads are stored, under its own name
  assert.deepEqual(kept.map((x) => [x.data.sale, x.data.symbol, x.data.sold]), [["capped partial", "AAA", 0]]);
  assert.ok(kept[0]!.data.reads.length > 0);
});

test("the exits left held after the entry is cancelled: no second protection; after the settle wait today's held-exits sale sells exactly the 4", async () => {
  const s = await setup({ alpacaCancelsExits: false });
  s.sim.advance(1_000);
  await s.fill(4);
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  assert.equal(s.ev("capped_partial_cancel").length, 1);
  await s.runOn(5_100, 60);
  assert.equal(s.e.status, "canceled");
  assert.deepEqual(s.sim.sellLog.map((x) => [x.symbol, x.qty]), [["AAA", 4]], "exactly the 4, once");
  assert.equal(s.sim.stopLog.length + s.sim.pairLog.length, 0, "no fresh stop or pair");
  assert.equal(s.sim.heldQty("AAA"), 0);
  assert.equal(s.sim.oversellAttempts, 0);
  assert.equal(s.ev("held_exits_of_cancelled_entry").length, 1, "today's handling");
  const settleRow = s.ev("capped_partial_settle")[0]!;
  const fin = s.ev("capped_partial_final");
  assert.equal(fin.length, 1);
  assert.deepEqual([fin[0]!.data.route, fin[0]!.data.exits.join("/")], ["today's handling", "held/held"]);
  assert.ok(fin[0]!.at - settleRow.at >= 2_000 && fin[0]!.at - settleRow.at <= 3_000, `decided after the settle wait: ${fin[0]!.at - settleRow.at} ms`);
  // Round 2 (group 2's blocking 2): the settle row carries the longest wait, the decision row the time really waited.
  assert.equal(settleRow.data.maxWaitMs, 2_000);
  assert.equal(settleRow.data.waitMs, undefined);
  assert.ok(fin[0]!.data.settleWaitedMs >= 2_000 && fin[0]!.data.settleWaitedMs <= fin[0]!.at - settleRow.at, `waited ${fin[0]!.data.settleWaitedMs} ms`);
  assert.equal(typeof fin[0]!.data.decidedAt, "string");
  assert.ok(!s.logged.some((x) => x.event === "lost_exit_fast_start"), "no fast sale");
});

test("the price already under the stop: Alpaca refuses the fresh stop, and the existing route sells exactly the 4 in the same try", async () => {
  const s = await setup();
  s.sim.advance(1_000);
  await s.fill(4);
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  s.sim.setPrice("AAA", 98.5);
  s.sim.refuseStops = true; // what Alpaca answers a sell stop at or above the market
  await s.runOn(5_100, 60);
  assert.deepEqual(s.sim.sellLog.map((x) => [x.symbol, x.qty]), [["AAA", 4]], "exactly the 4, once");
  assert.equal(s.sim.stopLog.length, 0);
  assert.equal(s.sim.heldQty("AAA"), 0);
  assert.equal(s.sim.oversellAttempts, 0);
  assert.equal(s.ev("fresh_stop_refused").length, 1);
  const prot = s.ev("capped_partial_protect");
  assert.deepEqual(prot.map((x) => x.data.outcome), ["refused, sold at market"]);
  assert.ok(s.r.said("alerts").some((t) => t.startsWith("**AAA: Alpaca refused the fresh stop for the 4 shares a capped entry bought before Alpaca cancelled the rest at its 5 second limit, so I sold them.**")), s.r.said("alerts").join(" | "));
  assert.ok(!s.logged.some((x) => x.event === "lost_exit_fast_start"));
});

test("pair on and the pair refused, then the plain stop refused too: sold exactly the 4 (the existing order: pair, stop, sale)", async () => {
  const s = await setup({ pair: true });
  s.sim.advance(1_000);
  await s.fill(4);
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  s.sim.pairAnswer = "refuse";
  s.sim.refuseStops = true;
  await s.runOn(5_100, 60);
  assert.deepEqual(s.sim.sellLog.map((x) => [x.symbol, x.qty]), [["AAA", 4]]);
  assert.equal(s.sim.heldQty("AAA"), 0);
  assert.equal(s.sim.oversellAttempts, 0);
});

test("pair on and the pair refused: the plain fresh stop at the entry's stop price for the 4, kept", async () => {
  const s = await setup({ pair: true });
  s.sim.advance(1_000);
  await s.fill(4);
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  s.sim.pairAnswer = "refuse";
  await s.runOn(5_100, 60);
  assert.deepEqual(s.sim.stopLog.map((x) => [x.qty, x.stopPrice]), [[4, STOP]]);
  assert.equal(s.sim.sellLog.length, 0);
  assert.equal(s.sim.heldQty("AAA"), 4);
});

for (const reached of [false, true]) {
  test(`the fresh stop unclear (no answer; it ${reached ? "did" : "never"} reached Alpaca): never unprotected with no owner; the existing look by its client id ${reached ? "finds it resting and keeps it" : "finds it missing and sells exactly the 4"}`, async () => {
    const s = await setup();
    s.sim.advance(1_000);
    await s.fill(4);
    s.r.setNow(s.at(5_100));
    for (let i = 0; i < 10; i++) await settle();
    const real = s.sim.submitSell.bind(s.sim);
    s.sim.submitSell = async (x: any) => {
      if (x.stopPrice !== undefined) {
        if (reached) await real(x);
        throw new AlpacaError("service unavailable (test)", 503);
      }
      return real(x);
    };
    await s.runOn(5_100, 90);
    const trail = () => s.logged.filter((x) => x.at >= s.sentAt + 5_000).map((x) => `${x.at - s.sentAt} ${x.event}`).slice(0, 40).join(", ");
    assert.equal(s.ev("fresh_stop_unclear").length, 1, trail());
    assert.equal(s.ev("capped_partial_protect").length, 1, "the capped route tried once");
    assert.equal(s.ev("capped_partial_protect")[0]!.data.outcome, "not confirmed (the 15 second limit decides)");
    assert.equal(s.sim.oversellAttempts, 0);
    if (reached) {
      assert.equal(s.ev("fresh_stop_confirmed").length >= 1, true, trail());
      assert.deepEqual(s.sim.stopLog.map((x) => [x.qty, x.stopPrice]), [[4, STOP]], "one stop, resting");
      assert.equal(s.sim.sellLog.length, 0, trail());
      assert.equal(s.sim.heldQty("AAA"), 4);
    } else {
      assert.equal(s.ev("fresh_stop_gone").length, 1, trail());
      assert.deepEqual(s.sim.sellLog.map((x) => [x.symbol, x.qty]), [["AAA", 4]], "exactly the 4");
      assert.equal(s.sim.heldQty("AAA"), 0);
      const sold = s.sim.sellLog[0]!.at - s.sentAt;
      assert.ok(sold <= 10_000, `sold ${sold} ms after the entry was sent`);
    }
  });
}

// The price rising for 2.5 minutes after `fromMs`, in prints and in the simulator's quotes.
async function rise(s: S, fromMs: number) {
  for (let k = 0; k < 30; k++) {
    const p = Math.round((100.2 + k * 0.1) * 100) / 100;
    s.sim.setPrice("AAA", p);
    await s.r.ramp("AAA", [p], s.at(fromMs + k * 5_000));
    await s.runOn(fromMs + k * 5_000, 5);
  }
}

test("the trail's control: the same rig with the entry filled whole within its 5 seconds, the price rising: the trail raises its stop", async () => {
  const s = await setup({ trail: true });
  s.sim.advance(800);
  s.sim.fillEntry(s.e.clientOrderId, 100.05);
  await s.r.orderUpdate(s.upd("fill", 9, "filled"));
  await s.runOn(800, 20);
  assert.equal((s.r.worker as any).entryExpiry.cancelSentAt(s.e.clientOrderId), undefined, "no cancel");
  await rise(s, 26_000);
  assert.ok(s.sim.replaceLog.length > 0, "the trail raised the whole entry's stop");
});

test("the trail never raises the fresh stop: `trail on uncapped`, the price rising for minutes, no replace names it", async () => {
  const s = await setup({ trail: true });
  // The trail is on for this entry: `trail on uncapped` sent it with its take-profit moved far out (as trail-rules-2026-11-30 pins), and
  // the control above shows the same rig raising a whole entry's stop.
  assert.ok((s.e.legs.find((l) => l.type === "limit")?.limitPrice ?? 0) > 110, "the uncapped trail's take-profit");
  s.sim.advance(1_000);
  await s.fill(4);
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  await s.runOn(5_100, 20);
  assert.equal(s.sim.stopLog.length, 1, "the fresh stop rests");
  const stop = s.sim.orders.find((x) => x.clientOrderId === s.sim.stopLog[0]!.clientOrderId)!;
  await rise(s, 26_000);
  assert.equal(s.sim.replaceLog.length, 0, `no replace: ${JSON.stringify(s.sim.replaceLog)}`);
  assert.equal(stop.stopPrice, STOP, "the stop price unchanged");
  assert.equal(stop.status, "accepted", "still resting");
  assert.equal(s.sim.heldQty("AAA"), 4);
  assert.equal(s.sim.sellLog.length, 0);
});

test("after `stop`, a partly filled capped entry keeps working (item 4 of 2026-12-03, not replaced): no cancel, no stop, nothing sold", async () => {
  const s = await setup();
  s.sim.advance(1_000);
  await s.fill(4);
  s.r.ownerSays("stop", s.at(2_000));
  await s.r.at(s.at(2_100));
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  assert.equal(s.ev("capped_partial_cancel").length, 0, "no cancel of the rest");
  const kept = s.ev("capped_partial_kept");
  assert.equal(kept.length, 1, s.logged.map((x) => x.event).join(","));
  await s.runOn(5_100, 60);
  assert.equal(s.e.status, "partially_filled", "still working");
  assert.equal(s.sim.stopLog.length + s.sim.pairLog.length, 0);
  assert.equal(s.sim.sellLog.length, 0);
  assert.equal(s.sim.heldQty("AAA"), 4);
});

test("the stop flag unreadable at the limit: kept working as when it is on (the safe side), with a row", async () => {
  const s = await setup();
  s.sim.advance(1_000);
  await s.fill(4);
  const realGet = s.r.store.getControl.bind(s.r.store);
  (s.r.store as any).getControl = async (k: string) => {
    if (k === "stop_flag") throw new Error("store down (test)");
    return realGet(k as any);
  };
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  (s.r.store as any).getControl = realGet;
  assert.equal(s.ev("capped_partial_cancel").length, 0);
  assert.equal(s.ev("capped_partial_kept").length, 1);
  assert.equal(s.e.status, "partially_filled");
});

test("rows: every new row name is stored", () => {
  for (const n of ["capped_partial_cancel", "capped_partial_kept", "capped_partial_crossed", "capped_partial_settle", "capped_partial_final", "capped_partial_protect", "capped_partial_skipped"]) assert.ok(STORED_INFO_EVENTS.has(n), n);
});

test("cappedPartialFinal: only a cancelled buy, part bought, nothing sold, both exits cancelled; held or pending cancel exits are settling", () => {
  const leg = (status: string, filledQty = 0, type: "limit" | "stop" = "stop") => order({ id: `l${type}`, clientOrderId: `l${type}`, symbol: "AAA", side: "sell", qty: 9, type, status, filledQty });
  const ent = (status: string, filledQty: number, legs: any[]) => order({ id: "e", clientOrderId: "e", symbol: "AAA", side: "buy", qty: 9, status, filledQty, type: "limit", legs });
  assert.equal(cappedPartialFinal(ent("canceled", 4, [leg("canceled", 0, "limit"), leg("canceled")])).ok, true);
  assert.equal(cappedPartialFinal(ent("canceled", 9, [leg("canceled", 0, "limit"), leg("canceled")])).ok, false, "all bought");
  assert.equal(cappedPartialFinal(ent("canceled", 0, [leg("canceled", 0, "limit"), leg("canceled")])).ok, false, "none bought");
  assert.equal(cappedPartialFinal(ent("pending_cancel", 4, [leg("canceled", 0, "limit"), leg("canceled")])).ok, false, "not cancelled yet");
  assert.equal(cappedPartialFinal(ent("canceled", 4, [leg("canceled", 1, "limit"), leg("canceled")])).ok, false, "a leg sold");
  assert.equal(cappedPartialFinal(ent("canceled", 4, [leg("canceled")])).ok, false, "one leg only");
  const held = cappedPartialFinal(ent("canceled", 4, [leg("held", 0, "limit"), leg("canceled")]));
  assert.equal(held.ok, false);
  assert.equal(!held.ok && held.settling, true);
  const pc = cappedPartialFinal(ent("canceled", 4, [leg("pending_cancel", 0, "limit"), leg("pending_cancel")]));
  assert.equal(!pc.ok && pc.settling, true);
  const live = cappedPartialFinal(ent("canceled", 4, [leg("new", 0, "limit"), leg("canceled")]));
  assert.equal(!live.ok && live.settling, false, "a working exit is not settling");
  assert.equal(partlyFilled({ filledQty: 4, final: false }, 9), true);
  assert.equal(partlyFilled({ filledQty: 0, final: false }, 9), false);
  assert.equal(partlyFilled({ filledQty: 9, final: false }, 9), false);
  assert.equal(partlyFilled({ filledQty: 4, final: true }, 9), false, "already ended");
  assert.equal(partlyFilled(null, 9), false);
});

// ------------------------------------------------------------ added after the advisor's review ------------------------------------------------------------

test("`stop` before the limit with nothing filled: `stop`'s own cancel, and a fill in part crossing it: today's handling (no item d rows, no fresh stop; the missing-exit sale of exactly the 4)", async () => {
  const s = await setup();
  s.r.ownerSays("stop", s.at(2_000));
  await s.r.at(s.at(2_050));
  assert.ok(["pending_cancel", "canceled"].includes(s.e.status), `stop's cancel sent: ${s.e.status}`);
  if (s.e.status === "canceled") s.e.status = "pending_cancel"; // the fill reaches Alpaca before stop's cancel does
  await s.fill(4);
  await s.runOn(2_050, 60);
  assert.equal(s.e.status, "canceled");
  assert.ok(!s.logged.some((x) => x.event.startsWith("capped_partial_") && x.event !== "capped_partial_at_limit" && x.event !== "capped_partial_kept"), s.logged.filter((x) => x.event.startsWith("capped_partial_")).map((x) => x.event).join(","));
  assert.equal(s.sim.stopLog.length + s.sim.pairLog.length, 0, "no fresh stop");
  assert.deepEqual(s.sim.sellLog.map((x) => [x.symbol, x.qty]), [["AAA", 4]], "exactly the 4");
  assert.equal(s.sim.heldQty("AAA"), 0);
  assert.equal(s.sim.oversellAttempts, 0);
});

test("the stop flag on when the 5 second cancel is sent (nothing filled), then a fill in part crosses it: today's fast sale, item d leaves it alone", async () => {
  const s = await setup();
  await s.r.store.setControl("stop_flag", { on: true, at: new Date(s.sim.simMs).toISOString(), reason: "test" });
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  assert.ok((s.r.worker as any).entryExpiry.cancelSentAt(s.e.clientOrderId) !== undefined, "the 5 second cancel was sent");
  assert.equal((s.r.worker as any).entryExpiry.stopFlagAtCancel(s.e.clientOrderId), "on");
  await s.fill(4);
  await s.runOn(5_100, 60);
  assert.ok(s.logged.some((x) => x.event === "lost_exit_fast_start"), "the fast sale started, as today");
  const crossed = s.ev("capped_partial_crossed");
  assert.deepEqual(crossed.map((x) => [x.data.route, x.data.stopFlagAtCancel]), [["today's fast sale", "on"]]);
  assert.equal(s.ev("capped_partial_final").length + s.ev("capped_partial_protect").length, 0, "item d did not act");
  assert.equal(s.sim.stopLog.length + s.sim.pairLog.length, 0);
  assert.deepEqual(s.sim.sellLog.map((x) => [x.symbol, x.qty]), [["AAA", 4]], "exactly the 4");
  assert.equal(s.sim.heldQty("AAA"), 0);
  assert.equal(s.sim.oversellAttempts, 0);
});

test("crossing in pieces that ends whole (4 then 5 of 9) and Alpaca cancels both exits at the fill: outside item d (not partly filled); exactly the 9 sold once by today's missing-exit sale", async () => {
  const s = await setup();
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  await s.fill(4);
  s.sim.advance(100);
  s.sim.partialFillEntry(s.e.clientOrderId, 5, 100.05);
  assert.equal(s.e.status, "filled");
  s.sim.cancelExitsAtFill(s.e.clientOrderId);
  const filledAt = s.sim.simMs;
  await s.r.orderUpdate(s.upd("fill", 9, "filled"));
  await s.runOn(5_300, 60, 250);
  assert.deepEqual(s.sim.sellLog.map((x) => [x.symbol, x.qty]), [["AAA", 9]], "exactly the 9, once");
  assert.equal(s.sim.stopLog.length + s.sim.pairLog.length, 0, "no fresh stop: not partly filled");
  assert.equal(s.sim.heldQty("AAA"), 0);
  assert.equal(s.sim.oversellAttempts, 0);
  const ms = s.sim.sellLog[0]!.at - filledAt;
  assert.ok(ms <= 3_000, `sold ${ms} ms after the last piece`);
  s.logTo("info", "test_measure", { soldMsAfterLastPiece: ms });
  console.log(`# crossing pieces ending whole: sold ${ms} ms after the last piece`);
});

test("capped_partial_skipped: the try's own lookup shows an exit working again: nothing cancelled or sent by that try; then today's handling", async () => {
  const s = await setup();
  s.sim.advance(1_000);
  await s.fill(4);
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  // From here, the first lookup of the entry by the sale's own try (risk.ts cleanupSale) answers a copy with its stop leg working.
  const real = s.sim.findOrderByClientId.bind(s.sim);
  let changed = 0;
  s.sim.findOrderByClientId = async (id: string) => {
    const o = await real(id);
    if (o && id === s.e.clientOrderId && (s.r.worker as any).syncMemory.entryLookups.has(id) && changed === 0 && o.status === "canceled" && o.legs.every((l) => l.status === "canceled")) {
      changed++;
      return { ...o, legs: o.legs.map((l) => (l.type === "stop" ? { ...l, status: "new" } : l)) };
    }
    return o;
  };
  const sellsBefore = s.sim.sellLog.length;
  await s.runOn(5_100, 60);
  const sk = s.ev("capped_partial_skipped");
  assert.equal(changed, 1, "the changed copy was answered");
  assert.equal(sk.length, 1, s.logged.filter((x) => x.event.startsWith("capped_partial_")).map((x) => x.event).join(","));
  assert.match(sk[0]!.data.why, /not both cancelled/);
  assert.equal(s.ev("capped_partial_protect").length, 0, "no try placed anything as item d");
  assert.equal(s.sim.stopLog.length + s.sim.pairLog.length, 0, "no fresh stop from item d");
  assert.deepEqual(s.sim.sellLog.slice(sellsBefore).map((x) => [x.symbol, x.qty]), [["AAA", 4]], "today's handling sold exactly the 4");
  assert.equal(s.sim.oversellAttempts, 0);
});

test("\"at once\": case (i) in 100 ms passes: the fresh stop's time after Alpaca's cancel of the entry landed", async () => {
  const s = await setup();
  s.sim.advance(1_000);
  await s.fill(4);
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  await s.runOn(5_100, 100, 100);
  assert.equal(s.sim.stopLog.length, 1);
  const landed = Date.parse(s.e.canceledAt!);
  const ms = s.sim.stopLog[0]!.at - landed;
  assert.ok(ms >= 0 && ms <= 1_000, `the fresh stop ${ms} ms after the entry's cancel landed`);
  console.log(`# at once: fresh stop ${ms} ms after Alpaca's cancel landed (the simulator's cancel: ${s.sim.cancelMs} ms after it was sent)`);
});

test("a restart after the fresh stop is placed: the new worker confirms the cyrus-p- stop at start-up and keeps it (held 4 under its one stop, nothing sold)", async () => {
  const s = await setup();
  s.sim.advance(1_000);
  await s.fill(4);
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  await s.runOn(5_100, 20);
  assert.equal(s.sim.stopLog.length, 1, "the fresh stop rests");
  const oldRows = s.logged.length;
  const logged2: Array<{ event: string; data: any; at: number }> = [];
  const r2 = rig<SimBroker>({ broker: s.sim, store: s.r.store, sleep: s.sim.sleep, simClock: s.sim, orderStream: true, log: (_l, event, data) => void logged2.push({ event, data, at: s.sim.simMs }) });
  for (let k = 1; k <= 60; k++) await r2.at(s.at(26_000 + k * 1_000));
  const what = { sold: s.sim.sellLog.map((x) => x.qty), stops: s.sim.stopLog.map((x) => x.qty), pairs: s.sim.pairLog.length, held: s.sim.heldQty("AAA"), events: [...new Set(logged2.map((x) => x.event))].filter((e) => /unprotected|fresh_stop|missing|held_exits|capped|startup|stuck|sale/.test(e)) };
  console.log(`# restart: ${JSON.stringify(what)}`);
  // Round 2 (group 1's finding C): the outcome pinned, not either one.
  assert.equal(s.sim.oversellAttempts, 0, "never more than held");
  assert.equal(s.sim.heldQty("AAA"), 4, "kept");
  assert.deepEqual(s.sim.stopLog.map((x) => [x.symbol, x.qty, x.stopPrice]), [["AAA", 4, STOP]], "its one fresh stop, at the entry's stop price");
  assert.deepEqual(s.sim.sellLog, [], "nothing sold");
  assert.equal(s.sim.pairLog.length, 0);
  assert.ok(logged2.some((x) => x.event === "startup_fresh_stop_confirmed"), JSON.stringify(what));
  assert.equal(s.logged.length, oldRows, "the old worker did nothing after the restart");
});

test("a restart before protection (after the cancel of the rest, before any stop): the new worker no longer knows the entry was capped; today's handling sells exactly the 4, no stop", async () => {
  const s = await setup();
  s.sim.advance(1_000);
  await s.fill(2);
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  assert.equal(s.ev("capped_partial_cancel").length, 1, "the cancel of the rest was sent");
  assert.equal(s.e.status, "pending_cancel", "the cancel is travelling");
  await s.fill(2); // 2 more fill before it lands
  assert.equal(s.sim.stopLog.length + s.sim.pairLog.length + s.sim.sellLog.length, 0, "no stop, pair or sale at the restart");
  const oldRows = s.logged.length;
  const logged2: Array<{ event: string; data: any; at: number }> = [];
  const r2 = rig<SimBroker>({ broker: s.sim, store: s.r.store, sleep: s.sim.sleep, simClock: s.sim, orderStream: true, log: (_l, event, data) => void logged2.push({ event, data, at: s.sim.simMs }) });
  for (let k = 1; k <= 60; k++) await r2.at(s.at(5_100 + k * 1_000));
  assert.equal(s.e.status, "canceled");
  assert.deepEqual(s.sim.sellLog.map((x) => [x.symbol, x.qty]), [["AAA", 4]], "exactly the 4, once");
  assert.equal(s.sim.stopLog.length + s.sim.pairLog.length, 0, "no fresh stop or pair");
  assert.equal(s.sim.heldQty("AAA"), 0);
  assert.equal(s.sim.oversellAttempts, 0, "never more than held");
  assert.ok(!logged2.some((x) => x.event.startsWith("capped_partial_")), logged2.map((x) => x.event).join(","));
  assert.ok(logged2.some((x) => x.event === "unprotected_position"), "the new worker's missing-exit sale");
  assert.equal(s.logged.length, oldRows, "the old worker did nothing after the restart");
});

const REASON = "a capped entry bought part of its shares before Alpaca cancelled the rest at its 5 second limit, both its exits cancelled";
const SOLD_REFUSED = "**AAA: Alpaca refused the fresh stop for the 4 shares a capped entry bought before Alpaca cancelled the rest at its 5 second limit";

test("the sold and not-filled lines: the cause named only when known (refused; another position of the stock; neither)", () => {
  assert.equal(cappedSoldLine("AAA", 4, true), `${SOLD_REFUSED}, so I sold them.**`);
  assert.equal(cappedSoldLine("AAA", 4, false, true), "**AAA: a fresh stop could not be placed for the 4 shares a capped entry bought before Alpaca cancelled the rest at its 5 second limit alone (another position holds the same stock), so I sold them.**");
  assert.equal(cappedSoldLine("AAA", 1, false), "**AAA: no fresh stop was placed for the 1 share a capped entry bought before Alpaca cancelled the rest at its 5 second limit, so I sold it.**");
  assert.equal(cappedNotFilledLine("AAA", 4, true), `${SOLD_REFUSED}.** I sent a sell for them`);
  assert.equal(cappedNotFilledLine("AAA", 4, false, true), "**AAA: a fresh stop could not be placed for the 4 shares a capped entry bought before Alpaca cancelled the rest at its 5 second limit alone (another position holds the same stock).** I sent a sell for them");
  assert.equal(cappedNotFilledLine("AAA", 4, false), "**AAA: no fresh stop was placed for the 4 shares a capped entry bought before Alpaca cancelled the rest at its 5 second limit.** I sent a sell for them");
  for (const t of [cappedSoldLine("AAA", 4, false), cappedNotFilledLine("AAA", 4, false), cappedSoldLine("AAA", 4, true)]) assert.ok(!t.includes("another position"), t);
});

test("the fresh stop refused and every sale of that try refused: item d's route is spent after that one try (one capped_partial_protect row); the later remainder try's stop (at the entry's stop, for the 4) is refused too and it sells exactly the 4, with the capped rows and words", async () => {
  const s = await setup();
  s.sim.advance(1_000);
  await s.fill(4);
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  s.sim.refuseStops = true;
  s.sim.refuseSellIf = () => s.ev("capped_partial_protect").length === 0; // every sale of the first try refused, then accepted
  const calls = recordSells(s);
  await s.runOn(5_100, 90);
  // The orders asked of Alpaca, exactly as before round 2 (fbd8447): three rounds of stop then sale, then the later try's stop then sale.
  assert.deepEqual(calls, [[4, STOP, null], [4, null, null], [4, STOP, null], [4, null, null], [4, STOP, null], [4, null, null], [4, STOP, null], [4, null, null]], JSON.stringify(calls));
  const prot = s.ev("capped_partial_protect");
  assert.deepEqual(prot.map((x) => x.data.outcome), ["refused, not sold yet"], JSON.stringify(prot.map((x) => x.data)));
  // Round 2 (group 1's finding C, group 2's blocking 3): every refused stop, the later try's included, pinned, and labelled as the capped entry's.
  const refused = s.ev("fresh_stop_refused");
  assert.deepEqual(refused.map((x) => [x.data.qty, x.data.stopPrice, x.data.cappedPartial]), [[4, STOP, true], [4, STOP, true], [4, STOP, true], [4, STOP, true]], JSON.stringify(refused.map((x) => x.data)));
  const failed = s.ev("sell_failed");
  assert.equal(failed.length, 3, "the first try's three refused sales");
  assert.ok(failed.every((x) => x.data.reason === REASON), JSON.stringify(failed.map((x) => x.data.reason)));
  assert.deepEqual(s.sim.sellLog.map((x) => [x.symbol, x.qty]), [["AAA", 4]], "then exactly the 4 sold");
  assert.equal(s.sim.heldQty("AAA"), 0);
  assert.equal(s.sim.oversellAttempts, 0);
  const alerts = s.r.said("alerts");
  // (The first try's stuck alert was posted, so the later sale is told by its resolution line, not a sold line.)
  assert.ok(alerts.some((x) => x.includes("(a capped entry bought them before Alpaca cancelled the rest at its 5 second limit, and Alpaca cancelled both its exits;")), alerts.join(" | "));
  assert.ok(alerts.some((x) => x.startsWith("AAA: sold (")), alerts.join(" | "));
  assert.ok(!alerts.some((x) => x.includes("take-profit")), alerts.join(" | "));
  assert.ok(!s.logged.some((x) => typeof x.data?.reason === "string" && x.data.reason.includes("partial take-profit")), "no row says take-profit");
});

test("the first try's stop and sales refused, then the later try's stop accepted (the ordinary remainder route): kept, with the capped rows and line", async () => {
  const s = await setup();
  s.sim.advance(1_000);
  await s.fill(4);
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  s.sim.refuseSellIf = () => s.ev("capped_partial_protect").length === 0; // every order of the first try refused, then accepted
  const calls = recordSells(s);
  await s.runOn(5_100, 90);
  // The orders asked of Alpaca, exactly as before round 2 (fbd8447).
  assert.deepEqual(calls, [[4, STOP, null], [4, null, null], [4, STOP, null], [4, null, null], [4, STOP, null], [4, null, null], [4, STOP, null]], JSON.stringify(calls));
  assert.deepEqual(s.sim.stopLog.map((x) => [x.symbol, x.qty, x.stopPrice]), [["AAA", 4, STOP]], "the later try's stop, at the entry's stop price, for the 4");
  assert.deepEqual(s.sim.sellLog, [], "nothing sold");
  assert.equal(s.sim.heldQty("AAA"), 4, "kept");
  assert.equal(s.sim.oversellAttempts, 0);
  assert.deepEqual(s.ev("capped_partial_protect").map((x) => x.data.outcome), ["refused, not sold yet"], "item d's one try; the later try writes no such row");
  assert.ok(s.ev("fresh_stop_refused").every((x) => x.data.cappedPartial === true), "the first try's refusals");
  const fresh = s.ev("fresh_stop");
  assert.equal(fresh.length, 1);
  assert.deepEqual([fresh[0]!.data.qty, fresh[0]!.data.stopPrice, fresh[0]!.data.cappedPartial], [4, STOP, true], JSON.stringify(fresh[0]!.data));
  assert.equal(typeof fresh[0]!.data.times.stopGoneAt, "string", "Alpaca's cancel of the stop leg");
  assert.equal(typeof fresh[0]!.data.times.acceptedAt, "string", "the fresh stop accepted");
  const kept = s.r.said("alerts").filter((x) => x.startsWith("**AAA: a capped entry bought"));
  assert.equal(kept.length, 1, s.r.said("alerts").join(" | "));
  assert.ok(kept[0]!.startsWith("**AAA: a capped entry bought 4 of its 9 shares before Alpaca cancelled the rest at its 5 second limit.**\nI keep the 4 shares with a fresh stop at 98.90, the entry's own stop price."), kept[0]!);
  assert.ok(!s.r.said("alerts").some((x) => x.includes("take-profit")), s.r.said("alerts").join(" | "));
});

test("a crossing first fill of the whole entry (stop flag off): today's fast sale, and item d writes no decision row for it", async () => {
  const s = await setup();
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  assert.equal((s.r.worker as any).entryExpiry.stopFlagAtCancel(s.e.clientOrderId), "off");
  s.e.status = "new"; // the fill reaches Alpaca before the cancel
  s.sim.fillEntry(s.e.clientOrderId, 100.05);
  s.sim.cancelExitsAtFill(s.e.clientOrderId);
  await s.r.orderUpdate(s.upd("fill", 9, "filled"));
  await s.runOn(5_100, 60);
  assert.ok(s.logged.some((x) => x.event === "lost_exit_fast_start"), "the fast sale");
  assert.equal((s.r.worker as any).entryExpiry.cappedCancelSent(s.e.clientOrderId), false, "item d leaves it alone");
  assert.equal(s.ev("capped_partial_final").length + s.ev("capped_partial_settle").length + s.ev("capped_partial_crossed").length, 0);
  assert.deepEqual(s.sim.sellLog.map((x) => [x.symbol, x.qty]), [["AAA", 9]]);
  assert.equal(s.sim.oversellAttempts, 0);
});

test("the settle looks: with the exits held, at most 4 looks after the first sight, their waits growing (0.25, 0.5, 1 s, then the 2 s mark)", async () => {
  const s = await setup({ alpacaCancelsExits: false });
  s.sim.advance(1_000);
  await s.fill(4);
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  const looks: number[] = [];
  const realLook = (s.r.worker as any).look.bind(s.r.worker);
  (s.r.worker as any).look = (...a: any[]) => {
    looks.push(s.sim.simMs);
    return realLook(...a);
  };
  await s.runOn(5_100, 300, 10);
  const seen = s.ev("capped_partial_settle")[0]!;
  const fin = s.ev("capped_partial_final")[0]!;
  const between = looks.filter((t) => t > seen.at && t <= fin.at).map((t) => t - seen.at);
  assert.ok(between.length >= 1 && between.length <= 6, `looks after the first sight up to the decision: ${between.join(", ")}`);
  assert.ok(fin.at - seen.at >= 2_000 && fin.at - seen.at <= 2_100, `decided at the 2 s mark: ${fin.at - seen.at}`);
  const settleWakes = (s.r.worker as any).syncMemory.cappedSettleSeen.get(s.e.clientOrderId);
  assert.ok(settleWakes.looks <= 4, `settle looks: ${settleWakes.looks}`);
  console.log(`# settle looks: ${settleWakes.looks}; looks after first sight (ms): ${between.join(", ")}`);
});

// The stop flag read made alongside the 5 second cancel (entry-expiry.ts readFlagAtCancel) throws, or does not answer in time; every other
// read of the flag is answered as usual.
function flagReadAtCancel(s: S, how: "throw" | "hang") {
  const realGet = s.r.store.getControl.bind(s.r.store);
  let release: (v: unknown) => void = () => undefined;
  (s.r.store as any).getControl = (k: string) => {
    if (k === "stop_flag" && String(new Error().stack).includes("readFlagAtCancel")) {
      if (how === "throw") return Promise.reject(new Error("store down (test)"));
      return new Promise((res) => (release = res));
    }
    return realGet(k as any);
  };
  return { answerOff: () => release({ on: false, at: new Date(s.sim.simMs).toISOString(), reason: "test" }) };
}

test("the stop flag read at the 5 second cancel fails, then a fill in part crosses it: today's fast sale, item d leaves it alone", async () => {
  const s = await setup();
  flagReadAtCancel(s, "throw");
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  assert.equal((s.r.worker as any).entryExpiry.stopFlagAtCancel(s.e.clientOrderId), "unread");
  await s.fill(4);
  await s.runOn(5_100, 60);
  assert.ok(s.logged.some((x) => x.event === "lost_exit_fast_start"), "the fast sale, as today");
  assert.deepEqual(s.ev("capped_partial_crossed").map((x) => [x.data.route, x.data.stopFlagAtCancel]), [["today's fast sale", "unread"]]);
  assert.equal(s.ev("capped_partial_final").length + s.ev("capped_partial_protect").length + s.ev("capped_partial_settle").length, 0);
  assert.equal(s.sim.stopLog.length + s.sim.pairLog.length, 0);
  assert.deepEqual(s.sim.sellLog.map((x) => [x.symbol, x.qty]), [["AAA", 4]]);
  assert.equal(s.sim.oversellAttempts, 0);
});

test("the stop flag read at the 5 second cancel not answered when the order sync needs it (no live update): settled as late, today's handling sells exactly the 4; its later answer \"off\" changes nothing", async () => {
  const s = await setup();
  const read = flagReadAtCancel(s, "hang");
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  assert.equal((s.r.worker as any).entryExpiry.stopFlagAtCancel(s.e.clientOrderId), "pending");
  await s.fill(4, false);
  await s.runOn(5_100, 30);
  assert.equal((s.r.worker as any).entryExpiry.stopFlagAtCancel(s.e.clientOrderId), "late");
  read.answerOff();
  await s.runOn(35_100, 30);
  assert.equal((s.r.worker as any).entryExpiry.stopFlagAtCancel(s.e.clientOrderId), "late", "the late answer is ignored");
  assert.equal(s.ev("capped_partial_final").length + s.ev("capped_partial_protect").length, 0, "item d did not act");
  assert.equal(s.sim.stopLog.length + s.sim.pairLog.length, 0, "no fresh stop on top of the sale");
  assert.deepEqual(s.sim.sellLog.map((x) => [x.symbol, x.qty]), [["AAA", 4]], "exactly the 4, once");
  assert.equal(s.sim.heldQty("AAA"), 0);
  assert.equal(s.sim.oversellAttempts, 0);
});

test("`flatten` with a kept position: its fresh stop is cancelled and exactly the 4 are sold, flat", async () => {
  const s = await setup();
  s.sim.advance(1_000);
  await s.fill(4);
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  await s.runOn(5_100, 20);
  assert.equal(s.sim.stopLog.length, 1, "kept under its fresh stop");
  const stop = s.sim.orders.find((x) => x.clientOrderId === s.sim.stopLog[0]!.clientOrderId)!;
  s.r.ownerSays("flatten", s.at(26_000));
  await s.runOn(26_000, 30);
  assert.equal(stop.status, "canceled", "the fresh stop cancelled");
  assert.deepEqual(s.sim.sellLog.map((x) => [x.symbol, x.qty]), [["AAA", 4]], "exactly the 4");
  assert.equal(s.sim.heldQty("AAA"), 0, "flat");
  assert.equal(s.sim.oversellAttempts, 0);
});

// Round 3 (both groups' note, tests only): item d's own try while it waits its turn in the liquidator's one-at-a-time queue. A one-position
// sale of ZZZ (1 share, no entry of the stack's) is running ahead of it, its market sell held at the simulator until released.
test("item d's try that waits its turn behind another sale: one `sale_recheck` row (queued, its queue wait), the fresh stop for exactly the 4, kept, nothing oversold", async () => {
  const s = await setup();
  const liquidator = (s.r.worker as any).liquidator;
  liquidator.d.lineRoom = () => false; // change 1 of 2026-12-21: no room at Alpaca for a second sale line, so the sales go one at a time
  // Every flatten asked, by symbols.
  const asked: string[][] = [];
  const realFlatten = liquidator.flatten.bind(liquidator);
  liquidator.flatten = (o: any) => (asked.push(o.only ?? []), realFlatten(o));
  // The sale ahead: its market sell of ZZZ is held until `release()`.
  (s.sim as any).positionsMap.set("ZZZ", { qty: 1, avg: 10 });
  s.sim.prices.set("ZZZ", 10);
  let release: () => void = () => undefined;
  const held = new Promise<void>((r) => (release = r));
  let zzzAsked = false;
  const realSell = s.sim.submitSell.bind(s.sim);
  s.sim.submitSell = async (x: any) => {
    if (x.symbol === "ZZZ" && x.stopPrice == null) {
      zzzAsked = true;
      await held;
    }
    return realSell(x);
  };
  s.sim.advance(1_000);
  await s.fill(4); // 4 of 9 bought before the 5 second limit
  const ahead = liquidator.flatten({ reason: "test: a sale ahead", tradeDate: D, only: ["ZZZ"], maxRounds: 1, ownEntryOnly: { maxQty: { ZZZ: 1 } } });
  for (let i = 0; i < 200 && !zzzAsked; i++) await settle();
  assert.ok(zzzAsked, "the sale ahead is running, its sell held");
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  assert.equal(s.ev("capped_partial_cancel").length, 1, "the rest cancelled");
  // The protection loop's look decides and item d's try asks for its turn while the sale ahead still runs.
  for (let k = 1; k <= 20 && !asked.some((o) => o.includes("AAA")); k++) await s.r.at(s.at(5_100 + k * 250));
  assert.ok(asked.some((o) => o.includes("AAA")), `item d's try asked while the sale ahead ran: ${JSON.stringify(asked)}`);
  assert.equal(s.ev("capped_partial_final").length, 1, "item d decided");
  assert.equal(s.sim.stopLog.length, 0, "nothing placed while it waits");
  s.sim.advance(1_500); // the wait for its turn
  release();
  await ahead;
  await s.runOn(12_000, 30);
  // Exactly one row for the try, from the queue.
  const rows = s.ev("sale_recheck").filter((x) => x.data.symbol === "AAA");
  assert.equal(rows.length, 1, JSON.stringify(rows.map((x) => x.data)));
  const r = rows[0]!.data;
  assert.deepEqual([r.entry, r.why, r.queued, r.earlier, r.reread, r.used, r.outcome, r.sold, r.freshStopQty], [s.e.clientOrderId, "waited its turn", true, 4, 4, 4, "same as before", 0, 4]);
  assert.ok(r.queueWaitMs >= 1_500, `queue wait ${r.queueWaitMs} ms`);
  assert.ok(typeof r.readAt === "string" && typeof r.readMs === "number", "the re-check's one read");
  // The fresh stop for exactly the 4 at the entry's stop price; kept; only the sale ahead sold; nothing oversold.
  assert.deepEqual(s.sim.stopLog.map((x) => [x.symbol, x.qty, x.stopPrice]), [["AAA", 4, STOP]]);
  assert.deepEqual(s.sim.sellLog.map((x) => [x.symbol, x.qty]), [["ZZZ", 1]], "only the sale ahead sold");
  assert.equal(s.sim.heldQty("AAA"), 4, "the 4 kept");
  assert.equal(s.sim.oversellAttempts, 0);
  const prot = s.ev("capped_partial_protect");
  assert.equal(prot.length, 1);
  assert.deepEqual([prot[0]!.data.outcome, prot[0]!.data.placedQty, prot[0]!.data.ownShares, prot[0]!.data.pairAsked], ["fresh stop placed", 4, 4, false]);
  assert.equal(s.ev("fresh_stop").filter((x) => x.data.symbol === "AAA" && x.data.cappedPartial === true).length, 1);
  assert.ok(!s.logged.some((x) => x.level === "error"), s.logged.filter((x) => x.level === "error").map((x) => x.event).join(","));
});
