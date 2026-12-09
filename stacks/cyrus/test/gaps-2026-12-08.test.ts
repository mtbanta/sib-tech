// Tests only (Tuesday 2026-12-08, night): gaps the reviewers of 2026-12-07 (night) named, each pinned as behaviour against the simulators
// (see builds/build-c2-log.md, "Release 2: group 1 final round 1 PASS" and "R1 round 1" / "R1 round 2"). No source file changes.
//   1. R1 break C7: a trailing raise in flight holds R1's lane send; when the raise answers with under R1_MIN_LEFT_MS of the fill wait left,
//      R1 is not sent (the lane's last check reads the clock again) and the sale is exactly R1 off's.
//   2. The second mid-day close-out (12:30) gets no R1, by behaviour: R1 on for the day, a partly filled move at each pause; the first pause
//      sends R1, the second sends none and sells exactly as a day with R1 off.
//   3. The second mid-day close-out moves a take-profit as the first does (reason "mid-day close-out"), flat, nothing oversold.
//   4. Piece c's B11: the stuck alert after a re-read that raised the count names the re-read count (`counted`), not the first count.
//   5. R1 B18: one R1 per position per close-out key, across sales of the same close-out.
// Research input for a human decision, never an instruction to act. Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { R1_MIN_LEFT_MS, MOVE_FILL_WAIT_MS, type MoveRow, type R1Row } from "../src/moved-take-profit.ts";
import { Liquidator, SellGate } from "../src/sells.ts";
import { SyncMemory, fastLostExitSale } from "../src/risk.ts";
import { MemoryStore, type Store } from "../src/store.ts";
import { ensureDay } from "../src/morning.ts";
import { clientOrderIdFor } from "../src/gate.ts";
import { MIDDAY2_PHASE, MIDDAY_PHASE } from "../src/midday.ts";
import type { Order, ReplaceOrder } from "../src/alpaca-trading.ts";
import { D, R1Sim, holdPosition, partialScenario, r1World, type R1World } from "./r1-sim.ts";
import { SimBroker } from "./sim-broker.ts";
import { rig, settle, z } from "./rig.ts";
import { FakeBot } from "./helpers.ts";
import { MOVE_PRICE_ALL_AT_FLOOR } from "../src/moved-take-profit.ts";

// P-all (Michael's item 1 of 2026-12-08) is on by default. A test wrapped in optionP drives R1, which acts only on a move priced above the
// floor (under P-all every move is at the floor and R1 skips it), so P-all is switched off for that test only and back on after it,
// whatever happens (CC's decision of 2026-12-08). P-all's own tests, R1 inert included, are in test/pall-2026-12-08.test.ts.
const optionP = (fn: () => unknown) => async () => {
  MOVE_PRICE_ALL_AT_FLOOR.on = false;
  try {
    await fn();
  } finally {
    MOVE_PRICE_ALL_AT_FLOOR.on = true;
  }
};

const KEY = `${D}|close-out`;
const r1Rows = (w: R1World) => w.logs.filter((l) => l.e === "r1_replace").map((l) => l.d as unknown as R1Row);
const r1Skips = (w: R1World) => w.logs.filter((l) => l.e === "r1_skipped").map((l) => l.d as Record<string, unknown>);
const r1Summary = (w: R1World) => w.logs.filter((l) => l.e === "r1_summary").map((l) => l.d as Record<string, unknown>);

// ------------------------------------------------------------------ 1. R1 and a trailing raise in flight (C7) ------------------------------------------------------------------
// AAA: a move filled 6 of 10 at 200 ms (R1 due at 500 ms with 1,500 ms of a 2 s fill wait left, so `fire`'s own check passes; the tests
// below shift this world by SHIFT for the 3 s wait). BBB: a second position whose move rests; its stop gets a trailing raise from 400 ms, held at Alpaca until `releaseAt`. R1's lane send waits for that
// raise's answer; what happens then depends only on the time left.
// `shiftMs` moves the piece and the raise later by that much (the release is given as is), so a scenario keeps its distance from the fill
// wait's end: C7 below uses SHIFT, the 1 s the fill wait grew by (Michael's item 2 of 2026-12-08, evening).
const SHIFT = MOVE_FILL_WAIT_MS - 2_000;
async function raiseWorld(r1: boolean, releaseAt: number | null, shiftMs = 0) {
  const w = r1World({ waitEvent: true });
  const { t0 } = await partialScenario(w, [{ atMs: 200 + shiftMs, qty: 6 }]);
  const bEntry = await holdPosition(w, "BBB", 10, 30, 29.88, 30.08);
  w.bids.set("BBB", 30);
  w.sim.setPrice("BBB", 29.95);
  const bStop = w.sim.orders.find((o) => o.clientOrderId === bEntry)!.legs.find((l) => l.type === "stop")!;
  if (releaseAt !== null) {
    w.sim.how = ({ change }) => (change.stopPrice === 29.9 ? { hold: true } : undefined);
    const raise: { result: Promise<unknown> | null } = { result: null };
    w.sim.plan.push({ at: t0 + 400 + shiftMs, run: () => void (raise.result = w.gate.raise({ orderId: bStop.id, symbol: "BBB", qty: 10, clientOrderId: "cyrus-t-20261102-BBB-x", reason: "trailing stop", timeoutMs: 1_000, decide: () => ({ stopPrice: 29.9 }) })) });
    w.sim.plan.push({
      at: t0 + releaseAt,
      run: () => {
        const i = w.sim.pending.findIndex((p) => p.id === bStop.id);
        if (i >= 0) w.sim.pending.splice(i, 1)[0]!.release(undefined);
      },
    });
  }
  const r0 = w.sim.requests;
  const res = await w.liquidator.flatten({ reason: "close-out", tradeDate: D, ...(r1 ? { r1: { key: KEY } } : {}) });
  w.sim.advance(5_000);
  for (const p of w.sim.pending.splice(0)) p.release(undefined); // nothing left waiting (none expected)
  const raiseCall = w.sim.replaceCalls.find((x) => x.id === bStop.id);
  return {
    w,
    t0,
    res,
    raiseAt: raiseCall ? raiseCall.at - t0 : null,
    r1Sends: w.sim.replaceCalls.filter((x) => x.change.limitPrice === 19.94).map((x) => x.at - t0),
    sells: w.sim.sellLog.map((x) => [x.symbol, x.qty, x.at - t0]),
    cancels: w.sim.cancelAllAt.map((x) => x - t0),
    moves: w.sim.replaceCalls.filter((x) => x.change.limitPrice !== undefined && x.change.limitPrice !== 19.94).map((x) => [x.id === bStop.id ? "raise" : "move", x.at - t0, x.change.limitPrice]),
    requests: w.sim.requests - r0,
  };
}

// Since the 3 s fill wait (Michael's item 2 of 2026-12-08, evening) the world is shifted 1 s later (SHIFT): the piece at 1,200 ms, R1 due at
// 1,500, the raise from 1,400, answered at 1,900, 1,100 ms before the wait's end at 3,000, as before (900 ms of a 2 s wait).
test("C7: a trailing raise in flight holds R1's send to 1,100 ms before the fill wait's end (under the 1,300 ms minimum): R1 is not sent, `r1_skipped` says why, and the sale is exactly R1 off's", optionP(async () => {
  const on = await raiseWorld(true, 900 + SHIFT, SHIFT);
  assert.ok(on.raiseAt !== null && on.raiseAt < 500 + SHIFT, `the raise's replace went out before R1 fell due (at ${on.raiseAt} ms)`);
  assert.deepEqual(on.r1Sends, [], "no R1 replace was sent");
  assert.deepEqual(r1Skips(on.w).map((s) => [s.symbol, s.why]), [["AAA", `under ${R1_MIN_LEFT_MS} ms of the fill wait left`]]);
  assert.deepEqual(r1Rows(on.w), []);
  assert.deepEqual(r1Summary(on.w).map((s) => [s.due, s.sent, s.skipped]), [[1, 0, 1]]);
  // The same world with R1 off (the raise as well): the same cancel and market sales at the same moments.
  const off = await raiseWorld(false, 900 + SHIFT, SHIFT);
  assert.deepEqual(on.cancels, off.cancels);
  assert.deepEqual(on.sells, off.sells);
  assert.deepEqual(on.cancels, [MOVE_FILL_WAIT_MS]);
  assert.deepEqual(on.sells.find((x) => x[0] === "AAA"), ["AAA", 4, MOVE_FILL_WAIT_MS + 500], "AAA's leftover at market, as R1 off");
  assert.equal(on.res.flat, true);
  assert.equal(on.w.sim.positionsCount(), 0);
  assert.equal(on.w.sim.oversellAttempts, 0);
}));

// Shifted 1 s later as C7 above (SHIFT), so the answer still comes 1,350 ms before the fill wait's end.
test("C7 boundary: the same raise answered 1,350 ms before the fill wait's end (at least the minimum): R1 goes out right after the raise's answer, and sells the leftover", optionP(async () => {
  const on = await raiseWorld(true, 650 + SHIFT, SHIFT);
  assert.ok(on.raiseAt !== null && on.raiseAt < 500 + SHIFT);
  assert.deepEqual(on.r1Sends, [650 + SHIFT], "R1 waited for the raise's answer, then went out with 1,350 ms left");
  const row = r1Rows(on.w)[0]!;
  assert.deepEqual([row.symbol, row.result, row.requestSentAtMs! - on.t0, row.firedAtMs - on.t0], ["AAA", "accepted", 650 + SHIFT, 500 + SHIFT]);
  assert.deepEqual(r1Skips(on.w), []);
  assert.ok(!on.sells.some((x) => x[0] === "AAA"), "no market sale for AAA: R1's order sold the leftover");
  assert.equal(on.w.sim.positionsCount(), 0);
  assert.equal(on.w.sim.oversellAttempts, 0);
}));

// ------------------------------------------------------------------ 2 and 3. The second mid-day close-out ------------------------------------------------------------------
// An approved day in the R1 simulator with Alpaca's live updates and quotes (bid 20 over a market of 19.96, so a move at 19.99 rests), both
// pauses at their defaults (10:30 and 12:30 CT, 16:30 and 18:30 UTC). AAA is bought before each pause (entry 1 at 10:00 CT, entry 2 at
// 12:00 CT, 10 shares at 20, stop 19.92, take-profit 20.05). When a close-out's move of AAA's take-profit to 19.99 is answered, 6 of its 10
// shares fill at once, so the move is partly filled from the start of the fill wait.
type Seen = { e: string; d: Record<string, unknown>; at: number };
async function twoPauseDay(r1: boolean) {
  const sim = new R1Sim(Date.UTC(2026, 10, 1, 22, 0));
  sim.openShape20261118 = true;
  const events: Seen[] = [];
  const bot = new FakeBot();
  const r = rig<R1Sim>({
    broker: sim, sleep: sim.sleep, simClock: sim, bot, orderStream: true,
    log: (_l, e, d) => void events.push({ e, d: (d ?? {}) as Record<string, unknown>, at: sim.simMs }),
    latestQuotes: async (symbols) => new Map(symbols.map((s) => [s, { bid: s === "AAA" ? 20 : sim.prices.get(s)!, ask: (s === "AAA" ? 20 : sim.prices.get(s)!) + 0.01, atMs: sim.simMs }])),
  });
  sim.onOrderEvent = (event, ord, atMs) => void r.orderUpdate({ event, order: ord, positionQty: null, atMs });
  // What each close-out sale was given (to show the 12:30 one had no R1 handed to it).
  const given: Array<{ at: number; o: Record<string, unknown> }> = [];
  const liq = (r.worker as unknown as { liquidator: Liquidator }).liquidator;
  const realFlatten = liq.flatten.bind(liq);
  liq.flatten = ((o: Parameters<Liquidator["flatten"]>[0]) => (given.push({ at: sim.simMs, o: o as unknown as Record<string, unknown> }), realFlatten(o))) as Liquidator["flatten"];
  // The piece: once per armed entry, right after the move's replace is answered.
  let armed: string | null = null;
  const realReplace = sim.replaceOrder.bind(sim);
  sim.replaceOrder = async (id: string, change: ReplaceOrder, timeoutMs?: number): Promise<Order> => {
    const out = await realReplace(id, change, timeoutMs);
    if (armed && change.limitPrice === 19.99 && out.symbol === "AAA") {
      const entry = armed;
      armed = null;
      sim.partialTakeProfitLive(entry, 6, 19.99);
    }
    return out;
  };
  const until = async (cond: () => Promise<boolean>) => {
    for (let i = 0; i < 400 && !(await cond()); i++) await settle();
  };
  const phaseOf = async (name: string) => (await r.store.getDay(D))!.phases[name];
  const buyAAA = async (n: number) => {
    const id = clientOrderIdFor(D, "AAA", n);
    await sim.submitEntry({ symbol: "AAA", qty: 10, stopPrice: 19.92, takeProfitPrice: 20.05, referencePrice: 20, clientOrderId: id });
    sim.fillEntry(id, 20);
    sim.setPrice("AAA", 19.96);
    await r.store.insertOrder({ clientOrderId: id, tradeDate: D, symbol: "AAA", qty: 10, referencePrice: 20, stopPrice: 19.92, takeProfitPrice: 20.05, status: "filled", alpacaOrderId: sim.orders.find((o) => o.clientOrderId === id)!.id, filledQty: 10, filledAvgPrice: 20, note: null, createdAt: new Date(sim.simMs - 1000).toISOString() });
    armed = id;
    return id;
  };
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("cap 2\nposition 300\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("14:15:00");
  await r.at("14:25:00");
  await r.at("14:30:05");
  if (r1) {
    r.ownerSays("r1 on", "15:00:00");
    await r.at("15:00:05");
  }
  // The first pause.
  sim.advanceTo(z("16:00:00").getTime());
  await buyAAA(1);
  await r.at("16:15:00");
  const p1From = sim.simMs;
  await r.at("16:30:00");
  await until(async () => Boolean(await phaseOf(MIDDAY_PHASE)) && (await r.store.getDay(D))!.phases.middayFlat === "yes");
  await r.at("16:30:05");
  await until(async () => Boolean(await phaseOf("rescreen1")));
  const p1To = sim.simMs;
  r.ownerSays("go", "16:35:00");
  await r.at("16:35:05");
  // The second pause.
  sim.advanceTo(z("18:00:00").getTime());
  await buyAAA(2);
  await r.at("18:15:00");
  const p2From = sim.simMs;
  await r.at("18:30:00");
  await until(async () => Boolean(await phaseOf(MIDDAY2_PHASE)) && (await r.store.getDay(D))!.phases.midday2Flat === "yes");
  await r.at("18:30:05");
  const p2To = sim.simMs;
  // One pause's sale, relative to its move (the replace at 19.99).
  const pause = (from: number, to: number) => {
    const move = sim.replaceCalls.find((x) => x.at >= from && x.at <= to && x.change.limitPrice === 19.99);
    const t0 = move ? move.at : NaN;
    const inside = (at: number) => at >= from && at <= to;
    return {
      t0,
      replaces: sim.replaceCalls.filter((x) => inside(x.at)).map((x) => [x.at - t0, x.change.limitPrice ?? null]),
      sells: sim.sellLog.filter((x) => inside(x.at)).map((x) => [x.symbol, x.qty, x.at - t0]),
      cancels: sim.cancelAllAt.filter(inside).map((x) => x - t0),
      moveRows: events.filter((x) => x.e === "take_profit_moved" && inside(x.at)).map((x) => x.d as unknown as MoveRow),
      r1Events: events.filter((x) => x.e.startsWith("r1_") && x.e !== "r1_switch" && inside(x.at)),
      flattens: given.filter((g) => inside(g.at)).map((g) => g.o),
    };
  };
  return { sim, r, events, p1: pause(p1From, p1To), p2: pause(p2From, p2To) };
}

test("item 3: the second mid-day close-out moves a partly filled take-profit as the first pause's does: the move at the bid less 1 cent, reason \"mid-day close-out\", 6 filled by the move and 4 sold at market, flat, nothing oversold; the same steps at the same moments", optionP(async () => {
  const d = await twoPauseDay(false);
  for (const [name, p] of [["first", d.p1], ["second", d.p2]] as const) {
    assert.ok(Number.isFinite(p.t0), `the ${name} pause's close-out moved AAA's take-profit`);
    assert.equal(p.moveRows.length, 1, `${name}: one take_profit_moved row`);
    const row = p.moveRows[0]!;
    assert.deepEqual([row.symbol, row.reason, row.accepted, row.limit, row.stopPrice, row.filledQtySeen, row.fallback, row.fallbackSoldQty], ["AAA", "mid-day close-out", true, 19.99, 19.92, 6, true, 4], name);
    assert.deepEqual(p.sells, [["AAA", 4, MOVE_FILL_WAIT_MS + 500]], `${name}: the 4 left sold at market after the fill wait`);
    assert.deepEqual(p.r1Events, [], `${name}: no R1 on a day it is off`);
  }
  assert.deepEqual(d.p2.replaces, d.p1.replaces, "the same replaces at the same moments");
  assert.deepEqual(d.p2.cancels, d.p1.cancels);
  assert.deepEqual(d.p2.sells, d.p1.sells);
  assert.equal(d.sim.positionsCount(), 0, "flat");
  assert.equal(d.sim.oversellAttempts, 0);
  assert.equal((await d.r.store.getDay(D))!.phases.midday2Flat, "yes");
}));

test("item 2: with R1 on for the day, the first mid-day close-out sends R1 for the partly filled move, the second (12:30) sends none: no R1 row of any kind, its sale given no R1, and it sells exactly as on a day with R1 off", optionP(async () => {
  const on = await twoPauseDay(true);
  const off = await twoPauseDay(false);
  // The control: the first pause's sale is given R1 and R1 acts there (300 ms after the piece, at the floor, the stop plus 2 cents).
  assert.deepEqual(on.p1.flattens.map((o) => o.r1), [{ key: `${D}|midday` }]);
  const sent1 = on.p1.r1Events.filter((x) => x.e === "r1_replace").map((x) => x.d as unknown as R1Row);
  assert.deepEqual(sent1.map((x) => [x.symbol, x.key, x.result, x.newLimit, x.remaining]), [["AAA", `${D}|midday`, "accepted", 19.94, 4]]);
  assert.deepEqual(on.p1.replaces, [[0, 19.99], [300, 19.94]]);
  assert.deepEqual(on.p1.sells, [], "R1's order sold the leftover at the first pause");
  // The second pause: no R1 handed to its sale and none acting in it.
  assert.ok(on.p2.flattens.length >= 1, "the second close-out sold");
  assert.deepEqual(on.p2.r1Events.map((x) => x.e), [], "no r1_replace, r1_skipped or r1_summary at 12:30");
  assert.deepEqual(on.p2.replaces, off.p2.replaces, "the same replaces as R1 off");
  assert.deepEqual(on.p2.cancels, off.p2.cancels);
  assert.deepEqual(on.p2.sells, off.p2.sells);
  assert.deepEqual(on.p2.sells, [["AAA", 4, MOVE_FILL_WAIT_MS + 500]]);
  assert.equal(on.p2.moveRows[0]!.fallbackSoldQty, 4);
  assert.equal(on.sim.positionsCount(), 0);
  assert.equal(on.sim.oversellAttempts, 0);
  // Last, so a break is caught by what the sale did before this: the 12:30 sale was handed no R1.
  for (const o of on.p2.flattens) assert.equal(o.r1, undefined, "the 12:30 sale is given no R1");
}));

// ------------------------------------------------------------------ 4. Piece c's B11: the count the stuck alert names ------------------------------------------------------------------
// NNN-1's shape (quick-sale-recheck-2026-12-07.test.ts): a capped entry of 6 filled 2, the fast sale starts; at its first pause 2 more
// fill and Alpaca cancels the entry and both exits. The re-read at the selling step finds 4 (the first read said 2). Alpaca refuses the
// market sell, so nothing is sold and the sale ends stuck: the alert must name the 4 the sale was sized from.
test("B11: a quick sale whose re-read raised the count (2 to 4) and whose sell Alpaca refused: the stuck alert names NNN's 4 shares, the count the sale was sized from, not the first read's 2", async () => {
  const sim = new SimBroker(Date.UTC(2026, 10, 2, 15, 0));
  const events: Array<{ event: string; data: any }> = [];
  const log = (event: string, data?: Record<string, unknown>) => void events.push({ event, data });
  const said: Array<{ ch: string; text: string; mention?: boolean }> = [];
  const say = async (ch: string, text: string, o?: { mentionOwner?: boolean }) => (said.push({ ch, text, mention: o?.mentionOwner }), true);
  const gate = new SellGate({ broker: sim, say, nowMs: () => sim.simMs, log });
  const liquidator = new Liquidator({ broker: sim, gate, now: () => new Date(sim.simMs), sleep: sim.sleep, log });
  const store: Store = new MemoryStore();
  const now = () => new Date(sim.simMs);
  const memory = new SyncMemory();
  const risk: any = { broker: sim as any, store, now, say, liquidator, syncMemory: memory, log, onRemainderSold: () => undefined, onFreshStop: () => undefined };
  await ensureDay({ store, broker: sim, now }, D);
  const dd = (await store.getDay(D))!;
  const id = clientOrderIdFor(D, "NNN", 1);
  const sent = await sim.submitEntry({ symbol: "NNN", qty: 6, stopPrice: 19.8, takeProfitPrice: 20.4, limitPrice: 20.04, referencePrice: 20, clientOrderId: id, capped: true });
  await store.insertOrder({ clientOrderId: id, tradeDate: D, symbol: "NNN", qty: 6, referencePrice: 20, stopPrice: 19.8, takeProfitPrice: 20.4, status: "submitted", alpacaOrderId: sent.id, filledQty: null, filledAvgPrice: null, note: null, createdAt: new Date(sim.simMs).toISOString() });
  sim.advance(5_000);
  sim.partialFillEntry(id, 2, 20.04);
  const fillAt = sim.simMs;
  let first = true;
  (liquidator as any).sleep = async (ms: number) => {
    if (first) {
      first = false;
      sim.partialFillEntry(id, 2, 20.04);
      const o = sim.orders.find((x) => x.clientOrderId === id)!;
      o.status = "canceled";
      for (const l of o.legs) l.status = "canceled";
    }
    return sim.sleep(ms);
  };
  sim.refuseSellIf = (s) => s.symbol === "NNN" && s.stopPrice === undefined;
  const row = (await store.listOrders(D)).find((x) => x.clientOrderId === id)!;
  await fastLostExitSale(risk, dd, memory, row, fillAt);
  assert.equal(sim.sellLog.length, 0, "nothing sold: Alpaca refused the sell");
  assert.equal(sim.heldQty("NNN"), 4);
  assert.equal(sim.maxSellQtyEver, 4, "the sale asked for the re-read's 4");
  assert.equal(sim.oversellAttempts, 0);
  const rc = events.filter((e) => e.event === "sale_recheck").map((e) => e.data);
  assert.deepEqual(rc.map((r) => [r.earlier, r.reread, r.used, r.sold]), [[2, 4, 4, 0]]);
  assert.ok(memory.stuck.has(id), "stuck: its shares are still held");
  const alerts = said.filter((m) => m.ch === "alerts" && m.mention);
  assert.equal(alerts.length, 1, said.map((m) => m.text).join(" | "));
  assert.match(alerts[0]!.text, /^\*\*Michael: I can't confirm a protective stop for NNN's 4 shares \(since /, alerts[0]!.text);
});

// ------------------------------------------------------------------ 5. R1 B18: once per position per close-out ------------------------------------------------------------------
// Two sales of one close-out (the same key) on one liquidator. The first: AAA's move filled 6 of 10, R1 sold the leftover. Then a second,
// whole bracket on AAA (a new entry, as a later try of that close-out could meet only in a test: in a real retry a partly filled
// take-profit no longer qualifies for a move) is moved and partly filled the same way. Under the same key R1 has had its one chance for AAA;
// under another key (another close-out) it acts again.
async function secondSale(w: R1World, key: string) {
  const id = `cyrus-${D.replaceAll("-", "")}-AAA-2`;
  await w.sim.submitEntry({ symbol: "AAA", qty: 10, stopPrice: 19.92, takeProfitPrice: 20.05, referencePrice: 20, clientOrderId: id });
  w.sim.fillEntry(id, 20);
  w.sim.setPrice("AAA", 19.96);
  const t0 = w.sim.simMs;
  w.sim.plan.push({ at: t0 + 200, run: () => w.sim.partialTakeProfitLive(id, 6, 19.99) });
  const res = await w.liquidator.flatten({ reason: "close-out", tradeDate: D, r1: { key } });
  w.sim.advance(5_000);
  return { t0, res };
}

for (const [label, key2, fires] of [
  ["the same close-out (same key): no second R1 for AAA", KEY, false],
  ["another close-out (another key): R1 acts again", `${D}|midday`, true],
] as const) {
  test(`B18: a second sale with a partly filled move on AAA, ${label}`, optionP(async () => {
    const w = r1World({ waitEvent: true });
    const { t0 } = await partialScenario(w, [{ atMs: 200, qty: 6 }]);
    const first = await w.liquidator.flatten({ reason: "close-out", tradeDate: D, r1: { key: KEY } });
    w.sim.advance(5_000);
    assert.equal(first.flat, true);
    assert.deepEqual(w.sim.replaceCalls.filter((x) => x.change.limitPrice === 19.94).map((x) => x.at - t0), [500], "the first sale's R1");
    const n1 = r1Rows(w).length;
    const second = await secondSale(w, key2);
    const r1Second = w.sim.replaceCalls.filter((x) => x.at >= second.t0 && x.change.limitPrice === 19.94).map((x) => x.at - second.t0);
    const sum = r1Summary(w).at(-1)!;
    if (fires) {
      assert.deepEqual(r1Second, [500]);
      assert.equal(r1Rows(w).length, n1 + 1);
      assert.deepEqual([sum.due, sum.sent], [1, 1]);
      assert.ok(!w.sim.sellLog.some((x) => x.at >= second.t0), "R1 sold the leftover");
    } else {
      assert.deepEqual(r1Second, [], "no R1 replace in the second sale");
      assert.equal(r1Rows(w).length, n1);
      assert.deepEqual([sum.key, sum.due, sum.sent], [KEY, 0, 0], "AAA was not even due: its one chance in this close-out was taken");
      assert.deepEqual(w.sim.sellLog.filter((x) => x.at >= second.t0).map((x) => [x.symbol, x.qty, x.at - second.t0]), [["AAA", 4, MOVE_FILL_WAIT_MS + 500]], "today's path sold the leftover");
    }
    assert.equal(second.res.flat, true);
    assert.equal(w.sim.positionsCount(), 0);
    assert.equal(w.sim.oversellAttempts, 0);
  }));
}
