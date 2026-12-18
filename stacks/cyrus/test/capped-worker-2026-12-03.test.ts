// Capped (limit) entries on normal days, the flows around a working entry (Michael's answers of 2026-12-03, about 11:05 AM CT: "2. Time
// limit 5 seconds, then cancel. 3. Partly filled at the time limit: keep working until Friday's option C test answers what Alpaca does."):
//   - through the worker, from the prints to the gate to Alpaca: a limit bracket of several shares, cancelled once 5 seconds after it was
//     sent, its `capped_entry` row; and the switch sent in the commands channel reaching the strategy at once;
//   - a cancel that crosses a fill: the whole filled quantity is sold by the existing fast sale (A5 of 2026-11-12), several shares, both a
//     full fill and a partial (4 of 10) landing after the cancel was sent;
//   - partly filled at the time limit: not cancelled, and the order sync neither sells it nor places a stop of its own while it works;
//   - the close-outs (the regular one and the mid-day one): a working capped entry, unfilled or partly filled, is cancelled and what it
//     bought is sold, flat.
// Michael's item d of 2026-12-07 replaces answer 3 through the worker (the tests changed for it say so above each): a capped entry partly
// filled at its time limit has its rest cancelled and its bought shares kept with a fresh stop; a fill in part crossing the cancel no
// longer starts the fast sale. The direct calls of the fast sale and of the order sync below (without the worker's 5 second limit) are
// unchanged. The item's own tests are in capped-partial-2026-12-07.test.ts.
// The arithmetic, the gate, the commands and the lines are in capped-2026-12-03.test.ts. Every test ends on its own (simulated time,
// bounded loops).
import { test } from "node:test";
import assert from "node:assert/strict";
import { Liquidator, SellGate } from "../src/sells.ts";
import { SyncMemory, fastLostExitSale, syncOrders } from "../src/risk.ts";
import { closeOut } from "../src/closeout.ts";
import { MemoryStore, setPhase } from "../src/store.ts";
import { ensureDay } from "../src/morning.ts";
import { clientOrderIdFor } from "../src/gate.ts";
import { CAPPED_PHASE, cappedLimitPrice } from "../src/capped.ts";
import { AlpacaError } from "../src/alpaca-trading.ts";
import { SimBroker } from "./sim-broker.ts";
import { rig, settle, z, D } from "./rig.ts";
import { order } from "./helpers.ts";

const MID = Date.UTC(2026, 10, 2, 15, 0); // 9:00 AM Central on the rig's day, in the session
const CLOSE = new Date(Date.UTC(2026, 10, 2, 21, 0));

// Every single cancel the stack sends (the ids), recorded around the simulator's own.
function recordCancels(sim: SimBroker): string[] {
  const ids: string[] = [];
  const real = sim.cancelOrder.bind(sim);
  sim.cancelOrder = async (id: string) => {
    ids.push(id);
    return real(id);
  };
  return ids;
}

function world(startMs = MID) {
  const sim = new SimBroker(startMs);
  const events: Array<{ event: string; data: any }> = [];
  const log = (event: string, data?: Record<string, unknown>) => void events.push({ event, data });
  const said: Array<{ ch: string; text: string; mention?: boolean }> = [];
  const say = async (ch: string, text: string, opts?: { mentionOwner?: boolean }) => (said.push({ ch, text, mention: opts?.mentionOwner }), true);
  const gate = new SellGate({ broker: sim, say, nowMs: () => sim.simMs, log });
  const liquidator = new Liquidator({ broker: sim, gate, now: () => new Date(sim.simMs), sleep: sim.sleep, log });
  const store = new MemoryStore();
  const now = () => new Date(sim.simMs);
  const memory = new SyncMemory();
  const fresh: Array<{ symbol: string; shares: number }> = [];
  const risk: any = { broker: sim as any, store, now, say, liquidator, syncMemory: memory, log, onRemainderSold: () => undefined, onFreshStop: (x: { symbol: string; shares: number }) => void fresh.push(x) };
  const cancelled = recordCancels(sim);
  return { sim, events, said, say, gate, liquidator, store, now, risk, memory, fresh, cancelled };
}
type World = ReturnType<typeof world>;
const entryOf = (w: World, id: string) => w.sim.orders.find((o) => o.clientOrderId === id)!;
const mentions = (w: World) => w.said.filter((m) => m.ch === "alerts" && m.mention);
async function day(w: World) {
  await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
  await setPhase(w.store, D, "bracket", "stop 1.00 take 2.00");
  await setPhase(w.store, D, CAPPED_PHASE, "on 0.20");
  return (await w.store.getDay(D))!;
}

// A capped entry as the gate sends it: a limit bracket of `qty` shares at the signal plus the cushion, exits from the signal price, recorded
// as the gate records it (status "submitted", the signal price as the reference). Nothing filled yet.
async function cappedEntry(w: World, symbol: string, qty: number, signal: number, n: number) {
  const id = clientOrderIdFor(D, symbol, n);
  const limitPrice = cappedLimitPrice(signal, 0.2)!;
  const stopPrice = Math.floor(signal * 0.99 * 100) / 100;
  const takeProfitPrice = Math.ceil(signal * 1.02 * 100) / 100;
  const sent = await w.sim.submitEntry({ symbol, qty, stopPrice, takeProfitPrice, limitPrice, referencePrice: signal, clientOrderId: id, capped: true });
  await w.store.insertOrder({ clientOrderId: id, tradeDate: D, symbol, qty, referencePrice: signal, stopPrice, takeProfitPrice, status: "submitted", alpacaOrderId: sent.id, filledQty: null, filledAvgPrice: null, note: null, createdAt: new Date(w.sim.simMs).toISOString() });
  return { id, limitPrice };
}
const rowOf = async (w: World, id: string) => (await w.store.listOrders(D)).find((r) => r.clientOrderId === id)!;

// ------------------------------------------------------------ through the worker ------------------------------------------------------------

test("through the worker: `capped on` in the commands channel, then a signal: a limit bracket of several shares at the signal plus 0.2%, cancelled once 5 s after it was sent, its row stored as expired", async () => {
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  const logged: Array<{ event: string; data: any }> = [];
  const cancelled = recordCancels(sim);
  const entries: unknown[] = [];
  const realSubmit = sim.submitEntry.bind(sim);
  sim.submitEntry = async (x) => {
    entries.push(structuredClone(x));
    return realSubmit(x);
  };
  const r = rig<SimBroker>({ broker: sim, sleep: sim.sleep, simClock: sim, orderStream: true, log: (_l, event, data) => void logged.push({ event, data }) });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 1000\napprove\nbracket stop 1% take 2%", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("13:30:00");
  r.ownerSays("capped on", "14:10:00");
  await r.at("14:10:05");
  // (Michael's messaging fix of 2026-12-17: the reply is Monday's summary, its capped line naming the cushion.)
  assert.ok(r.said("commands").some((t) => t.startsWith("**Monday 2026-11-02: set (approved)**\n") && t.includes("\n- Capped entries: on, cushion 0.2%, 5 s\n")), r.said("commands").join(" | "));
  await r.at("14:25:00");
  await r.at("14:40:00");
  const cancelsBefore = cancelled.length;
  await r.ramp("AAA", [...Array(12).fill(99.5), 99.9], "14:40:01");
  for (let i = 0; i < 5; i++) await settle();
  const e = sim.orders.find((o) => o.side === "buy" && o.symbol === "AAA")!;
  assert.ok(e, "an entry was sent");
  // What the worker asked the client to send (the simulator does not keep the order type or the limit price).
  assert.deepEqual(entries, [{ symbol: "AAA", qty: 9, stopPrice: 98.9, takeProfitPrice: 101.9, referencePrice: 99.9, clientOrderId: e.clientOrderId, limitPrice: 100.1, capped: true }], "a limit bracket at 99.90 + 0.20, sized at the limit price (1000 / 100.10 = 9 shares, not 10), exits from the signal price");
  assert.equal(cancelled.length, cancelsBefore, "not cancelled before its time");
  // 5 seconds after it was sent: the cancel, once.
  const sentAt = sim.simMs;
  r.setNow(new Date(sentAt + 5_100).toISOString().slice(11, 23));
  for (let i = 0; i < 10; i++) await settle();
  assert.ok((r.worker as any).entryExpiry.cancelSentAt(e.clientOrderId) !== undefined, "the cancel was sent");
  const row = logged.find((x) => x.event === "capped_entry")!;
  assert.ok(row, logged.map((x) => x.event).join(","));
  assert.deepEqual([row.data.outcome, row.data.qty, row.data.signalPrice, row.data.limitPrice, row.data.cushion, row.data.cushionPct], ["expired", 9, 99.9, 100.1, 0.2, 0.2]);
  sim.advance(1_000);
  assert.equal(e.status, "canceled");
  // No second cancel later (no retry).
  const n = cancelled.length;
  r.setNow(new Date(sentAt + 20_000).toISOString().slice(11, 23));
  for (let i = 0; i < 10; i++) await settle();
  assert.equal(cancelled.filter((x) => x === e.id).length, 1, "the entry was cancelled once");
  assert.ok(cancelled.length <= n);
});

test("through the worker: a capped entry that fills within its 5 seconds is not cancelled and keeps its exits", async () => {
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  sim.hideFilledParents = true;
  const logged: Array<{ event: string; data: any }> = [];
  const r = rig<SimBroker>({ broker: sim, sleep: sim.sleep, simClock: sim, orderStream: true, log: (_l, event, data) => void logged.push({ event, data }) });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 1000\napprove\nbracket stop 1% take 2%", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("13:30:00");
  r.ownerSays("capped on", "14:10:00");
  await r.at("14:10:05");
  await r.at("14:25:00");
  await r.at("14:40:00");
  await r.ramp("AAA", [...Array(12).fill(99.5), 99.9], "14:40:01");
  for (let i = 0; i < 5; i++) await settle();
  const e = sim.orders.find((o) => o.side === "buy" && o.symbol === "AAA")!;
  const sentAt = sim.simMs;
  sim.advance(800);
  sim.fillEntry(e.clientOrderId, 100.05);
  await r.orderUpdate({ event: "fill", order: order({ id: e.id, clientOrderId: e.clientOrderId, symbol: "AAA", side: "buy", status: "filled", qty: 9, filledQty: 9, filledAvgPrice: 100.05, groupId: e.groupId }), positionQty: 9, atMs: sim.simMs } as any);
  r.setNow(new Date(sentAt + 5_100).toISOString().slice(11, 23));
  for (let i = 0; i < 10; i++) await settle();
  assert.equal((r.worker as any).entryExpiry.cancelSentAt(e.clientOrderId), undefined, "no cancel");
  assert.ok(e.legs.every((l) => l.status === "new"), "the exits rest");
  assert.equal(sim.sellLog.length, 0);
  assert.equal(logged.find((x) => x.event === "capped_entry")!.data.outcome, "filled_at_once");
});

// ------------------------------------------------------------ a cancel that crosses a fill ------------------------------------------------------------

test("crossing: the 5 second cancel is sent, then all 10 shares fill and Alpaca cancels both exits: the fast sale sells all 10, once, no oversell", async () => {
  const w = world();
  const dd = await day(w);
  const { id } = await cappedEntry(w, "SOFI", 10, 20, 1);
  w.sim.advance(5_000);
  await w.sim.cancelOrder(entryOf(w, id).id); // the stack's cancel, sent
  const o = entryOf(w, id);
  o.status = "new"; // the fill reaches Alpaca first
  w.sim.fillEntry(id, 20.03);
  const fillAt = w.sim.simMs;
  w.sim.cancelExitsAtFill(id); // Alpaca cancels both exits (APLD-81's shape, 2026-11-11)
  await fastLostExitSale(w.risk, dd, w.memory, await rowOf(w, id), fillAt);
  assert.deepEqual(w.sim.sellLog.map((x) => [x.symbol, x.qty]), [["SOFI", 10]]);
  w.sim.advance(3_000);
  assert.equal(w.sim.heldQty("SOFI"), 0);
  assert.equal(w.sim.oversellAttempts, 0);
  assert.equal(mentions(w).length, 0);
});

test("crossing with a partial: the 5 second cancel is sent, 4 of 10 shares fill as it lands, the rest and the held exits are cancelled: the fast sale sells the 4, no oversell", async () => {
  const w = world();
  const dd = await day(w);
  const { id, limitPrice } = await cappedEntry(w, "SOFI", 10, 20, 2);
  w.sim.advance(5_000);
  await w.sim.cancelOrder(entryOf(w, id).id);
  w.sim.partialFillEntry(id, 4, limitPrice); // 4 fill while the cancel travels
  const fillAt = w.sim.simMs;
  const o = entryOf(w, id);
  o.status = "canceled"; // Alpaca cancels the 6 left
  for (const l of o.legs) l.status = "canceled"; // and the exits, which never woke
  await fastLostExitSale(w.risk, dd, w.memory, await rowOf(w, id), fillAt);
  assert.deepEqual(w.sim.sellLog.map((x) => [x.symbol, x.qty]), [["SOFI", 4]]);
  w.sim.advance(3_000);
  assert.equal(w.sim.heldQty("SOFI"), 0);
  assert.equal(w.sim.oversellAttempts, 0);
});

// ------------------------------------------------------------ partly filled at the time limit ------------------------------------------------------------

test("answer 3: partly filled at the time limit (4 of 10), the entry keeps working: the order sync, again and again, sells nothing, places no stop and cancels nothing; when it completes the exits wake", async () => {
  const w = world();
  const dd = await day(w);
  const { id, limitPrice } = await cappedEntry(w, "SOFI", 10, 20, 3);
  w.sim.advance(1_200);
  w.sim.partialFillEntry(id, 4, limitPrice);
  const cancelsBefore = w.cancelled.length;
  for (const step of [4_000, 10_000, 10_000, 30_000, 60_000, 120_000]) {
    w.sim.advance(step);
    await syncOrders(w.risk, dd, { protect: true });
    await syncOrders(w.risk, dd, { protect: true, streamLive: true });
  }
  assert.equal(entryOf(w, id).status, "partially_filled", "still working");
  assert.equal(w.sim.sellLog.length, 0, "nothing sold");
  assert.equal(w.sim.stopLog.length, 0, "no stop of its own");
  assert.equal(w.cancelled.length, cancelsBefore, "nothing cancelled");
  assert.equal(w.sim.heldQty("SOFI"), 4);
  assert.equal(mentions(w).length, 0, "no alert");
  w.sim.partialFillEntry(id, 6, limitPrice);
  assert.equal(entryOf(w, id).status, "filled");
  assert.ok(entryOf(w, id).legs.every((l) => l.status === "new"), "both exits rest once it is complete");
  w.sim.advance(10_000);
  await syncOrders(w.risk, dd, { protect: true });
  assert.equal(w.sim.sellLog.length, 0);
  assert.equal(w.sim.oversellAttempts, 0);
});

// ------------------------------------------------------------ the close-outs ------------------------------------------------------------

for (const path of ["close-out", "midday"] as const) {
  test(`the ${path} close-out with working capped entries (one unfilled, one partly filled): both are cancelled, the partly bought shares sold, flat`, async () => {
    const w = world(CLOSE.getTime() - 15 * 60_000);
    await day(w);
    const a = await cappedEntry(w, "AAA", 9, 99.9, 1);
    const b = await cappedEntry(w, "BBB", 10, 20, 2);
    w.sim.advance(500);
    w.sim.partialFillEntry(b.id, 4, b.limitPrice);
    await closeOut({ broker: w.sim, liquidator: w.liquidator, store: w.store, now: w.now, say: w.say as any, sleep: w.sim.sleep }, D, path === "midday" ? { closeAt: CLOSE, path: "midday", alert: false, maxRounds: 4, waitForOwnSells: false } : { closeAt: CLOSE, path: "close-out" });
    w.sim.advance(5_000);
    assert.equal(entryOf(w, a.id).status, "canceled", "the unfilled one is cancelled");
    assert.equal(entryOf(w, b.id).status, "canceled", "the partly filled one is cancelled");
    assert.deepEqual(w.sim.sellLog.map((x) => [x.symbol, x.qty]), [["BBB", 4]]);
    assert.equal(w.sim.heldQty("AAA"), 0);
    assert.equal(w.sim.heldQty("BBB"), 0);
    assert.equal(w.sim.oversellAttempts, 0);
  });
}

// ------------------------------------------------------------ the same flows through the worker's own wiring ------------------------------------------------------------

// The worker on a normal day with a bracket and `capped on`, after the gate has sent one capped entry (9 shares of AAA, limit 100.10).
async function workerWithEntry() {
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  sim.hideFilledParents = true;
  const logged: Array<{ level: string; event: string; data: any }> = [];
  const cancelled = recordCancels(sim);
  const r = rig<SimBroker>({ broker: sim, sleep: sim.sleep, simClock: sim, orderStream: true, log: (level, event, data) => void logged.push({ level, event, data }) });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 1000\napprove\nbracket stop 1% take 2%", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("13:30:00");
  r.ownerSays("capped on", "14:10:00");
  await r.at("14:10:05");
  await r.at("14:25:00");
  await r.at("14:40:00");
  await r.ramp("AAA", [...Array(12).fill(99.5), 99.9], "14:40:01");
  for (let i = 0; i < 5; i++) await settle();
  const e = sim.orders.find((o) => o.side === "buy" && o.symbol === "AAA")!;
  assert.ok(e && e.qty === 9, "the capped entry was sent");
  const sentAt = sim.simMs;
  const at = (ms: number) => new Date(sentAt + ms).toISOString().slice(11, 23);
  const upd = (event: string, filledQty: number, status: string, positionQty: number | null) => ({ event, order: order({ id: e.id, clientOrderId: e.clientOrderId, symbol: "AAA", side: "buy", status, qty: 9, filledQty, filledAvgPrice: filledQty > 0 ? 100.05 : null, groupId: e.groupId }), positionQty, atMs: sim.simMs, price: 100.05, fillQty: null }) as any;
  const mentioned = () => r.bot.posts.filter((p) => p.mention);
  return { sim, r, logged, cancelled, e, sentAt, at, upd, mentioned };
}

test("through the worker, crossing: the 5 second cancel is sent, then all 9 shares fill and Alpaca cancels both exits: the worker's fast sale sells all 9", async () => {
  const w = await workerWithEntry();
  w.r.setNow(w.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  assert.ok((w.r.worker as any).entryExpiry.cancelSentAt(w.e.clientOrderId) !== undefined, "the cancel was sent");
  w.e.status = "new"; // the fill reaches Alpaca before the cancel
  w.sim.fillEntry(w.e.clientOrderId, 100.05);
  w.sim.cancelExitsAtFill(w.e.clientOrderId);
  await w.r.orderUpdate(w.upd("fill", 9, "filled", 9));
  for (let i = 0; i < 40 && w.sim.sellLog.length === 0; i++) await settle();
  assert.deepEqual(w.sim.sellLog.map((x) => [x.symbol, x.qty]), [["AAA", 9]]);
  w.sim.advance(3_000);
  assert.equal(w.sim.heldQty("AAA"), 0);
  assert.equal(w.sim.oversellAttempts, 0);
  assert.deepEqual(w.logged.filter((x) => x.event === "capped_entry").map((x) => x.data.outcome), ["expired", "crossed"]);
});

// Michael's item d of 2026-12-07 replaces this case's sale (was: "4 shares fill (the fast sale starts) ... all 7 are sold"): no fast sale,
// and the final 7 (not the first 4) are kept with one fresh stop at the entry's stop price.
test("through the worker, crossing in two fills: the cancel is sent, 4 shares fill (no fast sale), 3 more fill, then the cancel lands: one fresh stop for all 7, nothing sold, no oversell", async () => {
  const w = await workerWithEntry();
  w.r.setNow(w.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  assert.ok((w.r.worker as any).entryExpiry.cancelSentAt(w.e.clientOrderId) !== undefined, "the cancel was sent");
  w.e.status = "new";
  w.sim.partialFillEntry(w.e.clientOrderId, 4, 100.05);
  await w.r.orderUpdate(w.upd("partial_fill", 4, "partially_filled", 4));
  w.sim.advance(150);
  w.sim.partialFillEntry(w.e.clientOrderId, 3, 100.05);
  await w.r.orderUpdate(w.upd("partial_fill", 7, "partially_filled", 7));
  w.sim.advance(100);
  // The cancel lands: the 2 left and the exits (never woken) are cancelled.
  w.e.status = "canceled";
  for (const l of w.e.legs) l.status = "canceled";
  await w.r.orderUpdate(w.upd("canceled", 7, "canceled", null));
  for (let i = 0; i < 40; i++) await settle();
  // Then the worker runs on for a minute (its order syncs and missing-exit checks).
  for (let s = 1; s <= 60; s += 1) await w.r.at(w.at(5_100 + s * 1_000));
  w.sim.advance(3_000);
  assert.equal(w.sim.sellLog.length, 0, JSON.stringify(w.sim.sellLog.map((x) => [x.symbol, x.qty])));
  assert.deepEqual(w.sim.stopLog.map((x) => [x.symbol, x.qty, x.stopPrice]), [["AAA", 7, 98.9]], "one fresh stop for the final 7");
  assert.ok(!w.logged.some((x) => x.event === "lost_exit_fast_start"), "no fast sale");
  assert.equal(w.sim.heldQty("AAA"), 7);
  assert.equal(w.sim.oversellAttempts, 0);
  // Round 3 (group 2): the `crossed` row stores the first fill only (4), not the 7 finally bought; the briefs say so.
  const crossed = w.logged.filter((x) => x.event === "capped_entry" && x.data.outcome === "crossed");
  assert.deepEqual(crossed.map((x) => x.data.filledQty), [4], JSON.stringify(crossed.map((x) => x.data)));
});

// Michael's item d of 2026-12-07 replaces answer 3 (was: "no cancel ... minutes of the worker's syncs sell nothing", the entry still
// working): the rest is cancelled once, and with Alpaca cancelling both exits the 4 are kept with one fresh stop at the entry's stop price.
test("through the worker, item d (was answer 3): partly filled (4 of 9) at the time limit: the rest cancelled once, the row from the live updates' own counts, the 4 kept with one fresh stop; minutes of syncs sell nothing and alert Michael about nothing", async () => {
  const w = await workerWithEntry();
  w.sim.cancelHeldExitsWithEntry = true;
  w.sim.advance(1_000);
  w.sim.partialFillEntry(w.e.clientOrderId, 4, 100.05);
  await w.r.orderUpdate(w.upd("partial_fill", 4, "partially_filled", 4));
  w.r.setNow(w.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  const row = w.logged.find((x) => x.event === "capped_partial_at_limit");
  assert.ok(row, w.logged.map((x) => x.event).join(","));
  assert.deepEqual([row.data.filledQty, row.data.qty, row.data.limitPrice, row.data.signalPrice], [4, 9, 100.1, 99.9]);
  for (let s = 1; s <= 240; s += 1) await w.r.at(w.at(5_100 + s * 1_000));
  assert.equal(w.cancelled.filter((x) => x === w.e.id).length, 1, "the rest cancelled once");
  assert.equal(w.e.status, "canceled");
  assert.equal(w.sim.sellLog.length, 0, "nothing sold");
  assert.deepEqual(w.sim.stopLog.map((x) => [x.qty, x.stopPrice]), [[4, 98.9]], "one fresh stop for the 4");
  assert.equal(w.sim.heldQty("AAA"), 4);
  assert.equal(w.mentioned().length, 0, "no alert to Michael");
  // Michael's item 2 of 2026-12-11 (evening): the summary's count of this piece d case, apart from the fresh stops after a partial take-profit.
  const gap = await w.r.store.getControl<any>(`stop_gap:${D}`);
  assert.deepEqual([gap?.freshStops, gap?.freshStopShares, gap?.cappedPartialStops, gap?.cappedPartialStopShares], [1, 4, 1, 4], JSON.stringify(gap));
  assert.ok(!w.logged.some((x) => x.level === "error"), w.logged.filter((x) => x.level === "error").map((x) => x.event).join(","));
});

// G2-1 of round 1, through the worker: the fill's live update is handled before the gate's continuation after Alpaca's answer schedules the
// 5 second wait. The outcome is timed from the update's own time: filled at once, marked fillBeforeAnswer.
test("G2-1 through the worker: a fill delivered before the HTTP answer's continuation is logged filled_at_once with fillBeforeAnswer", async () => {
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  sim.hideFilledParents = true;
  const logged: Array<{ level: string; event: string; data: any }> = [];
  const cancelled = recordCancels(sim);
  const r = rig<SimBroker>({ broker: sim, sleep: sim.sleep, simClock: sim, orderStream: true, log: (level, event, data) => void logged.push({ level, event, data }) });
  const realSubmit = sim.submitEntry.bind(sim);
  sim.submitEntry = async (x) => {
    const o = await realSubmit(x);
    // Alpaca fills it at once, and its live update is handled before the answer reaches the gate.
    sim.fillEntry(x.clientOrderId, 100.05);
    await r.orderUpdate({ event: "fill", order: order({ id: o.id, clientOrderId: x.clientOrderId, symbol: x.symbol, side: "buy", status: "filled", qty: x.qty, filledQty: x.qty, filledAvgPrice: 100.05, groupId: o.groupId }), positionQty: x.qty, atMs: sim.simMs, price: 100.05, fillQty: x.qty } as any);
    return o;
  };
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 1000\napprove\nbracket stop 1% take 2%", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("13:30:00");
  r.ownerSays("capped on", "14:10:00");
  await r.at("14:10:05");
  await r.at("14:25:00");
  await r.at("14:40:00");
  await r.ramp("AAA", [...Array(12).fill(99.5), 99.9], "14:40:01");
  for (let i = 0; i < 5; i++) await settle();
  const e = sim.orders.find((o) => o.side === "buy" && o.symbol === "AAA")!;
  assert.ok(e && e.status === "filled");
  r.setNow(new Date(sim.simMs + 5_100).toISOString().slice(11, 23));
  for (let i = 0; i < 10; i++) await settle();
  assert.ok(!cancelled.includes(e.id), "not cancelled");
  const row = logged.find((x) => x.event === "capped_entry");
  assert.ok(row, logged.map((x) => x.event).join(","));
  assert.deepEqual([row.data.outcome, row.data.msToFill, row.data.fillBeforeAnswer], ["filled_at_once", 0, true]);
});

// Michael's choice 1 of 2026-12-03 (about 5:45 PM, "Yes, build it"): the read of that one order just before the 5 second cancel.
// Item d of 2026-12-07 replaces the "no cancel" here (was: "no cancel ... minutes later nothing sold"): the read finds the 4, the rest is
// cancelled once (by item d's own cancel, not the 5 second cancel's record that starts the fast sale), and the 4 are kept with a fresh stop.
test("choice 1, through the worker: a partial fill (4 of 9) the live updates never deliver: the read finds it, `capped_partial_at_limit` seen by the read, the rest cancelled once (item d), the 4 kept with a fresh stop; minutes later nothing sold", async () => {
  const w = await workerWithEntry();
  w.sim.cancelHeldExitsWithEntry = true;
  const reads: string[] = [];
  const real = w.sim.getOrderById.bind(w.sim);
  w.sim.getOrderById = async (id: string) => {
    reads.push(id);
    return real(id);
  };
  w.sim.advance(1_000);
  w.sim.partialFillEntry(w.e.clientOrderId, 4, 100.05); // no live update for it
  w.r.setNow(w.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  assert.deepEqual(reads, [w.e.id], "read once");
  assert.equal(w.cancelled.filter((x) => x === w.e.id).length, 1, "the rest cancelled");
  assert.equal((w.r.worker as any).entryExpiry.cancelSentAt(w.e.clientOrderId), undefined, "not the 5 second cancel's record (no fast sale)");
  const row = w.logged.find((x) => x.event === "capped_partial_at_limit");
  assert.ok(row, w.logged.map((x) => x.event).join(","));
  assert.deepEqual([row.data.filledQty, row.data.qty, row.data.seenBy], [4, 9, "read"]);
  const c = w.logged.find((x) => x.event === "capped_partial_cancel")!;
  assert.deepEqual([c.data.filledQty, c.data.qty, c.data.seenBy, c.data.outcome], [4, 9, "read", "answered"]);
  for (let s = 1; s <= 120; s += 1) await w.r.at(w.at(5_100 + s * 1_000));
  assert.equal(w.cancelled.filter((x) => x === w.e.id).length, 1, "cancelled once");
  assert.equal(w.sim.sellLog.length, 0);
  assert.deepEqual(w.sim.stopLog.map((x) => [x.qty, x.stopPrice]), [[4, 98.9]]);
  assert.equal(w.sim.heldQty("AAA"), 4);
  assert.equal(w.mentioned().length, 0);
});

test("choice 1, through the worker: the read fails: no cancel, outcome read_failed; the entry is left to the close-outs", async () => {
  const w = await workerWithEntry();
  let reads = 0;
  w.sim.getOrderById = async () => {
    reads++;
    throw new AlpacaError("internal error (test)", 500);
  };
  w.r.setNow(w.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  assert.equal(reads, 1, "one read, no retry");
  assert.ok(!w.cancelled.includes(w.e.id), "not cancelled");
  const row = w.logged.find((x) => x.event === "capped_entry")!;
  assert.deepEqual([row.data.outcome, row.data.qty], ["read_failed", 9]);
  assert.equal(w.e.status, "accepted", "still working");
});
