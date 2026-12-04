// The close-out fix (Michael's approval of 2026-12-03, night, item 4; builds/build-c2-log.md, "New session: Michael's instructions (Thursday
// 2026-12-03, night), saved verbatim"): "in whole-account sales, an order no longer counts as holding shares when Alpaca's live updates have
// reported that exact order cancelled or filled, or when Alpaca's positions show the shares free and the only orders the list says hold them
// are already reported cancelled or filled. No extra requests."
//
// Thursday 2026-12-03's 2:45 shape: after the cancel-all, Alpaca's open-orders list kept showing the take-profits as pending_cancel (here the
// simulator's `freeze()` holds the list as it was right after the cancel-all) while the cancels had finished and the positions showed every
// share free. Research input for a human decision, never an instruction to act. Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Liquidator, SellGate, openSellQty, endedNotCounted, notCountedSells, type LiquidateResult } from "../src/sells.ts";
import { EndedReports, ENDED_REPORTS_MAX, ENDED_REPORTS_MEMORY_MS } from "../src/ended-reports.ts";
import type { Order } from "../src/alpaca-trading.ts";
import { clientOrderIdFor } from "../src/gate.ts";
import { SimBroker } from "./sim-broker.ts";
import { D, rig, z } from "./rig.ts";
import { FakeBroker, order } from "./helpers.ts";
import { MemoryStore } from "../src/store.ts";

const START = Date.UTC(2026, 11, 3, 20, 45);

function world(opts: { ended: boolean; reportQtyAvailable?: boolean }) {
  const sim = new SimBroker(START);
  sim.cancelMs = 200;
  if (opts.reportQtyAvailable === false) sim.reportQtyAvailable = false;
  const events: Array<{ event: string; data: any }> = [];
  const log = (event: string, data?: Record<string, unknown>) => void events.push({ event, data });
  const says: string[] = [];
  const say = async (_channel: string, text: string) => {
    says.push(text);
    return true;
  };
  const gate = new SellGate({ broker: sim, say, nowMs: () => sim.simMs, log });
  const ended = new EndedReports(() => sim.simMs);
  sim.onOrderEvent = (event, o, atMs) => ended.note({ event, order: o, positionQty: null, atMs });
  const liquidator = new Liquidator({ broker: sim, gate, now: () => new Date(sim.simMs), sleep: sim.sleep, log, ...(opts.ended ? { ended } : {}) });
  // Every broker request after `start()`, to show the fix adds none.
  const calls: string[] = [];
  let recording = false;
  for (const name of ["listOrdersPaged", "listPositions", "getClock", "getOrderById", "cancelOrder", "cancelAllOrders", "submitSell"]) {
    const f = (sim as any)[name].bind(sim);
    (sim as any)[name] = async (...a: any[]) => {
      if (recording) calls.push(name);
      return f(...a);
    };
  }
  return { sim, events, says, gate, ended, liquidator, calls, start: () => (recording = true) };
}
type World = ReturnType<typeof world>;

async function hold(w: World, symbol: string, qty: number, price: number, n: number) {
  const id = clientOrderIdFor(D, symbol, n);
  await w.sim.submitEntry({ symbol, qty, stopPrice: price - 0.13, takeProfitPrice: price + 0.08, referencePrice: price, clientOrderId: id });
  w.sim.fillEntry(id, price);
  return id;
}

// Alpaca's list stops moving right after the first cancel (the cancel-all, or a single cancel in a sale of named symbols): it keeps showing
// the take-profits as pending_cancel until `thawAfterMs` later.
function staleListAfterCancelAll(w: World, thawAfterMs: number) {
  const cancelAll = w.sim.cancelAllOrders.bind(w.sim);
  const cancelOne = w.sim.cancelOrder.bind(w.sim);
  let thawAt = Infinity;
  const frozen = () => {
    if (thawAt === Infinity) {
      w.sim.freeze();
      thawAt = w.sim.simMs + thawAfterMs;
    }
  };
  w.sim.cancelAllOrders = async () => {
    const r = await cancelAll();
    frozen();
    return r;
  };
  w.sim.cancelOrder = async (id: string) => {
    const r = await cancelOne(id);
    frozen();
    return r;
  };
  const list = w.sim.listOrdersPaged.bind(w.sim);
  w.sim.listOrdersPaged = async (...a: Parameters<SimBroker["listOrdersPaged"]>) => {
    if (w.sim.simMs >= thawAt) w.sim.thaw();
    return list(...a);
  };
}

async function thursday(w: World): Promise<{ res: LiquidateResult; cancelAt: number }> {
  await hold(w, "AAA", 7, 20, 1);
  await hold(w, "BBB", 17, 30, 2);
  await hold(w, "CCC", 3, 40, 3);
  staleListAfterCancelAll(w, 30_000);
  const cancelAt = w.sim.simMs;
  w.start();
  const res = await w.liquidator.flatten({ reason: "close-out", tradeDate: D });
  return { res, cancelAt };
}

test("Thursday's shape: with the reports, every position is sold in round 1, about a second after the cancels, never above what is held", async () => {
  const w = world({ ended: true });
  const { res, cancelAt } = await thursday(w);
  assert.equal(res.flat, true);
  assert.equal(w.events.filter((e) => e.event === "sale_blocked").length, 0, "no blocked sale");
  assert.equal(w.events.filter((e) => e.event === "sell_refused").length, 0, "the gate refused nothing");
  assert.equal(w.sim.oversellAttempts, 0, "no sell larger than the free shares ever reached Alpaca");
  assert.deepEqual(new Map(w.sim.sellLog.map((s) => [s.symbol, s.qty])), new Map([["AAA", 7], ["BBB", 17], ["CCC", 3]]));
  for (const s of w.sim.sellLog) assert.ok(s.at - cancelAt < 2_000, `${s.symbol} sold ${s.at - cancelAt} ms after the cancel-all`);
  assert.equal(w.sim.sellLog.length, 3, "one sale per position");
});

test("Thursday's shape without the reports (unset `ended`): the wait runs out and the step is blocked, as on v53", async () => {
  const w = world({ ended: false });
  const { res, cancelAt } = await thursday(w);
  assert.ok(w.events.filter((e) => e.event === "sale_blocked").length >= 3, "blocked while the list is stale");
  assert.equal(w.sim.oversellAttempts, 0);
  const first = Math.min(...w.sim.sellLog.map((s) => s.at));
  assert.ok(!Number.isFinite(first) || first - cancelAt >= 6_000, "no sale before the 6 s wait ran out");
  void res;
});

test("the same shape with the reports switched on adds no request: the fixed sale makes fewer requests than the old one", async () => {
  const a = world({ ended: true });
  await thursday(a);
  const b = world({ ended: false });
  await thursday(b);
  const count = (c: string[], n: string) => c.filter((x) => x === n).length;
  assert.ok(a.calls.length < b.calls.length, `${a.calls.length} requests with the fix, ${b.calls.length} without`);
  assert.equal(count(a.calls, "submitSell"), 3);
  assert.ok(count(a.calls, "cancelAllOrders") <= count(b.calls, "cancelAllOrders"));
});

test("no free count from Alpaca (qtyAvailable not reported): nothing is left out, the sale behaves as without the reports", async () => {
  const a = world({ ended: true, reportQtyAvailable: false });
  await thursday(a);
  const b = world({ ended: false, reportQtyAvailable: false });
  await thursday(b);
  assert.deepEqual(a.sim.sellLog, b.sim.sellLog, "the same sells at the same simulated times");
  assert.deepEqual(a.calls, b.calls, "the same requests");
  assert.equal(a.sim.oversellAttempts, 0);
});

test("a sale of named symbols (`only`) never reads the reports: identical with and without them", async () => {
  const run = async (ended: boolean) => {
    const w = world({ ended });
    await hold(w, "AAA", 7, 20, 1);
    await hold(w, "BBB", 5, 30, 2);
    staleListAfterCancelAll(w, 30_000);
    w.start();
    await w.liquidator.flatten({ reason: "close-out retry", tradeDate: D, only: ["AAA"] });
    return w;
  };
  const a = await run(true);
  const b = await run(false);
  assert.ok(a.events.some((e) => e.event === "sale_blocked"), "the stale list still holds a sale of named symbols");
  assert.deepEqual(a.sim.sellLog, b.sim.sellLog);
  assert.deepEqual(a.calls, b.calls);
  assert.deepEqual(a.events.map((e) => e.event), b.events.map((e) => e.event));
});

test("with the reports used, the step still sells no more than Alpaca's free count (a lagging free count): nothing reaches the gate too big", async () => {
  const w = world({ ended: true });
  await hold(w, "AAA", 7, 20, 1);
  await hold(w, "BBB", 5, 30, 2);
  staleListAfterCancelAll(w, 30_000);
  w.sim.staleHeld.set("AAA", 3); // Alpaca keeps 3 of AAA's 7 reported as not free for the whole sale
  const res = await w.liquidator.flatten({ reason: "close-out", tradeDate: D, maxRounds: 2 });
  assert.equal(w.events.filter((e) => e.event === "sell_refused").length, 0, "the step never asked the gate for more than the free count");
  assert.equal(w.sim.oversellAttempts, 0);
  const aaa = w.sim.sellLog.filter((s) => s.symbol === "AAA").reduce((n, s) => n + s.qty, 0);
  assert.equal(aaa, 4, "only AAA's 4 free shares were sold");
  assert.equal(w.sim.sellLog.filter((s) => s.symbol === "BBB").reduce((n, s) => n + s.qty, 0), 5);
  void res;
});

test("the gate: a report that arrived after its read began is not used (the order still counts as being sold)", async () => {
  const w = world({ ended: true });
  await hold(w, "AAA", 10, 20, 1);
  const entry = w.sim.orders.find((o) => o.symbol === "AAA" && o.side === "buy")!;
  const tp = entry.legs.find((l) => l.type === "limit")!;
  w.sim.freeze(); // the list keeps showing the take-profit open
  for (const l of w.sim.orders.find((o) => o.symbol === "AAA" && o.side === "buy")!.legs) await w.sim.cancelOrder(l.id); // both exits
  // The gate reads now (before the cancel is reported): its view starts before the report.
  const view = await w.gate.look();
  w.sim.advance(300); // the cancel finishes and is reported after the read began
  assert.equal(w.ended.endedBefore(tp.id, w.sim.simMs), "canceled");
  assert.equal(w.ended.endedBefore(tp.id, (view as any).at), null);
  const r = await w.gate.sell({ symbol: "AAA", qty: 10, clientOrderId: "cyrus-x-test-1", reason: "close-out", ended: w.ended });
  assert.equal(r.status, "refused", "the view from before the report still counts the take-profit");
  const row = w.events.find((e) => e.event === "sell_refused")!.data;
  assert.equal(row.open, 10);
  assert.equal("openCounted" in row, false, "nothing was left out, so the row is as before the fix");
  assert.ok(!w.says.some((s) => s.includes("not counted")));
  assert.equal(w.sim.oversellAttempts, 0);
});

test("the gate's cutoff: positions show every share free, but the report arrived after the gate's read began, so its view still refuses", async () => {
  const w = world({ ended: true });
  await hold(w, "AAA", 10, 20, 1);
  // The reports reach the worker late: held back here, delivered after the gate's read.
  const late: Array<[string, Order, number]> = [];
  w.sim.onOrderEvent = (event, o, atMs) => void late.push([event, o, atMs]);
  w.sim.freeze(); // the list keeps showing both exits
  for (const l of w.sim.orders.find((o) => o.symbol === "AAA" && o.side === "buy")!.legs) await w.sim.cancelOrder(l.id);
  w.sim.advance(300); // cancelled at Alpaca: the positions show all 10 free
  w.gate.invalidate();
  const view = await w.gate.look();
  w.sim.advance(10);
  for (const [event, o, atMs] of late) w.ended.note({ event: event as any, order: o, positionQty: null, atMs });
  assert.ok(late.length > 0, "the cancels were reported, after the read");
  const pos = (view as any).positions.find((p: any) => p.symbol === "AAA");
  assert.equal(pos.qtyAvailable, 10, "Alpaca's free count does not hold the sell back");
  const r = await w.gate.sell({ symbol: "AAA", qty: 10, clientOrderId: "cyrus-x-test-6", reason: "close-out", ended: w.ended });
  assert.equal(r.status, "refused", "a report after the read began is not used, even with every share free");
  assert.equal(w.sim.oversellAttempts, 0);
});

test("the gate: with the report in before its read, the sell goes, and is still kept under Alpaca's free count", async () => {
  const w = world({ ended: true });
  await hold(w, "AAA", 10, 20, 1);
  const entry = w.sim.orders.find((o) => o.symbol === "AAA" && o.side === "buy")!;
  const tp = entry.legs.find((l) => l.type === "limit")!;
  w.sim.freeze();
  for (const l of w.sim.orders.find((o) => o.symbol === "AAA" && o.side === "buy")!.legs) await w.sim.cancelOrder(l.id); // both exits
  w.sim.advance(300); // cancelled and reported
  // Alpaca's free count still says 4 are held (a lagging count): the gate allows no more than 6.
  w.sim.staleHeld.set("AAA", 4);
  w.gate.invalidate();
  const big = await w.gate.sell({ symbol: "AAA", qty: 10, clientOrderId: "cyrus-x-test-2", reason: "close-out", ended: w.ended });
  assert.equal(big.status, "refused");
  const refused = w.events.find((e) => e.event === "sell_refused")!.data;
  assert.equal(refused.notCounted[0].reported, "canceled", "the refusal names the order left out");
  // Round 2 (group 2, round 1 finding 2): `open` stays the figure on Alpaca's list as it came; `openCounted` is what the check used.
  assert.equal(refused.open, 10, "Alpaca's list still showed the bracket's 10");
  assert.equal(refused.openCounted, 0, "the check left both reported exits out");
  assert.equal(refused.qtyAvailable, 6);
  assert.equal(refused.notCountedMore, 0);
  const alert = w.says.find((s) => s.includes("refused a sell of 10 AAA"))!;
  assert.match(alert, /0 already being sold \(2 more orders Alpaca still listed, reported cancelled or filled, not counted\), so 6 can be sold/);
  w.gate.invalidate();
  const ok = await w.gate.sell({ symbol: "AAA", qty: 6, clientOrderId: "cyrus-x-test-3", reason: "close-out", ended: w.ended });
  assert.equal(ok.status, "sent");
  assert.equal(w.sim.oversellAttempts, 0);
});

test("the gate without `ended` (every path but a whole-account market sell) is unchanged by the reports", async () => {
  const w = world({ ended: true });
  await hold(w, "AAA", 10, 20, 1);
  const tp = w.sim.orders.find((o) => o.symbol === "AAA" && o.side === "buy")!.legs.find((l) => l.type === "limit")!;
  w.sim.freeze();
  for (const l of w.sim.orders.find((o) => o.symbol === "AAA" && o.side === "buy")!.legs) await w.sim.cancelOrder(l.id); // both exits
  w.sim.advance(300);
  w.gate.invalidate();
  const r = await w.gate.sell({ symbol: "AAA", qty: 10, clientOrderId: "cyrus-x-test-4", reason: "no live protective stop" });
  assert.equal(r.status, "refused");
});

test("openSellQty leaves out only the reported orders, each by its own id; a linked order not reported still counts", () => {
  const leg = (id: string, type: string, status: string, qty: number, filledQty = 0): Order => ({ id, clientOrderId: id, symbol: "AAA", side: "sell", type, status, qty, filledQty, legs: [] }) as unknown as Order;
  const entry = { id: "E", clientOrderId: "E", symbol: "AAA", side: "buy", type: "limit", status: "filled", qty: 10, filledQty: 10, legs: [leg("TP", "limit", "pending_cancel", 10), leg("SL", "stop", "held", 10)] } as unknown as Order;
  const pair = { ...leg("P", "limit", "partially_filled", 8, 2), legs: [leg("PS", "stop", "held", 8)] } as unknown as Order;
  // The bracket counts 10 (its largest leg), the pair 8 (its stop's 8 is above the limit's 6 left).
  assert.equal(openSellQty([entry, pair], "AAA"), 18);
  assert.equal(openSellQty([entry, pair], "AAA", (id) => id === "TP"), 18, "the bracket's stop still counts for the bracket");
  assert.equal(openSellQty([entry, pair], "AAA", (id) => id === "TP" || id === "SL"), 8);
  assert.equal(openSellQty([entry, pair], "AAA", (id) => id === "P"), 18, "the pair's stop still counts for the pair");
  assert.equal(openSellQty([entry, pair], "AAA", (id) => id === "PS"), 16, "the pair's limit still counts (6 left) once its stop is out");
  assert.equal(openSellQty([entry, pair], "AAA", () => true), 0);
});

test("endedNotCounted: nothing is left out without a lookup, without the position or without Alpaca's free count", () => {
  const e = new EndedReports(() => 1_000);
  e.note({ event: "canceled", order: { id: "X" } as Order, positionQty: null, atMs: null });
  const pos = { symbol: "AAA", qty: 5, qtyAvailable: 5, marketValue: 0, avgEntryPrice: 0, unrealizedPl: 0 } as any;
  assert.equal(endedNotCounted(null, pos, 2_000), undefined);
  assert.equal(endedNotCounted(e, undefined, 2_000), undefined);
  assert.equal(endedNotCounted(e, { ...pos, qtyAvailable: undefined }, 2_000), undefined);
  assert.equal(endedNotCounted(e, { ...pos, qtyAvailable: null }, 2_000), undefined);
  assert.equal(endedNotCounted(e, { ...pos, qtyAvailable: Number.NaN }, 2_000), undefined, "a free count that is not a number is no free count");
  assert.equal(endedNotCounted(e, pos, 2_000)!("X"), true);
  assert.equal(endedNotCounted(e, pos, 999)!("X"), false, "a report after the cutoff is not used");
});

test("EndedReports: only `canceled` and `fill`, by exact id, first arrival kept, old reports dropped, a full memory adds nothing", () => {
  let now = 0;
  const e = new EndedReports(() => now);
  const u = (event: string, id: string) => ({ event, order: { id } as Order, positionQty: null, atMs: null });
  for (const ev of ["partial_fill", "pending_cancel", "replaced", "expired", "rejected", "new", "pending_replace"]) e.note(u(ev, `id-${ev}`));
  assert.equal(e.size(), 0);
  now = 10;
  e.note(u("canceled", "A"));
  now = 20;
  e.note(u("fill", "B"));
  now = 30;
  e.note(u("canceled", "A")); // a second report keeps the first arrival
  assert.equal(e.endedBefore("A", 10), "canceled");
  assert.equal(e.endedBefore("A", 9), null);
  assert.equal(e.endedBefore("B", 20), "fill");
  assert.equal(e.endedBefore("C", 99), null);
  now = 10 + ENDED_REPORTS_MEMORY_MS + 1;
  assert.equal(e.endedBefore("A", now), null, "older than the memory: not used");
  assert.equal(e.endedBefore("B", now), "fill", "B is still inside the memory");
  e.note(u("canceled", "D")); // prunes A only
  assert.equal(e.size(), 2);
  // A full memory: a new report is not added (the order keeps counting, as before the fix).
  const f = new EndedReports(() => 0);
  for (let i = 0; i < ENDED_REPORTS_MAX; i++) f.note(u("canceled", `k${i}`));
  f.note(u("canceled", "late"));
  assert.equal(f.size(), ENDED_REPORTS_MAX);
  assert.equal(f.endedBefore("late", 0), null);
  assert.equal(f.counts.full, 1);
  // Never throws on a bad update.
  f.note({ event: "canceled", order: null } as any);
  f.note(null as any);
});

test("a close-out look records Alpaca's list as it came, the orders left out with their report, and both forms of the wait's test", async () => {
  const w = world({ ended: true });
  await hold(w, "AAA", 7, 20, 1);
  staleListAfterCancelAll(w, 30_000);
  const res = await w.liquidator.flatten({ reason: "close-out", tradeDate: D, recordCloseoutLooks: true });
  const looks = [...(res.closeoutChecks?.looks ?? []), ...(res.closeoutChecks?.lastLooks ?? [])];
  const used = looks.find((l) => l.openSells?.some((s) => s.reported === "canceled"));
  assert.ok(used, "a look shows the take-profit left out, with its report");
  assert.equal(used!.openSells![0]!.status, "pending_cancel", "the status stays as Alpaca listed it");
  assert.equal(used!.heldBy.openListAsListed, true);
  assert.equal(used!.heldBy.openList, false);
});

test("the wait's cutoff: a report that arrives after a look began (between its open-orders read and its positions read) is not used by that look", async () => {
  const w = world({ ended: true });
  w.sim.cancelMs = 2_000; // the cancels finish after the plain half second, so the first look the wait acts on comes before them
  await hold(w, "AAA", 7, 20, 1);
  staleListAfterCancelAll(w, 30_000);
  // In the first positions read of a look the wait acts on (after the blind look): the cancels finish and are reported just before it, after
  // that look's open orders were read.
  const cancelAll = w.sim.cancelAllOrders.bind(w.sim);
  let cancelAt = Infinity;
  w.sim.cancelAllOrders = async () => {
    const r = await cancelAll();
    if (cancelAt === Infinity) cancelAt = w.sim.simMs;
    return r;
  };
  const listPositions = w.sim.listPositions.bind(w.sim);
  let reportedAt = Infinity;
  w.sim.listPositions = async (...a: Parameters<SimBroker["listPositions"]>) => {
    if (reportedAt === Infinity && w.sim.simMs >= cancelAt + 450) {
      w.sim.advance(2_000);
      reportedAt = w.sim.simMs;
    }
    return listPositions(...a);
  };
  const res = await w.liquidator.flatten({ reason: "close-out", tradeDate: D, recordCloseoutLooks: true });
  assert.ok(Number.isFinite(reportedAt), "the reports came during a look");
  const looks = [...(res.closeoutChecks?.looks ?? []), ...(res.closeoutChecks?.lastLooks ?? [])].filter((l) => l.by === "wait" && !l.blind);
  const during = looks.filter((l) => Date.parse(l.at) < reportedAt).at(-1);
  assert.ok(during, "a wait look began before the reports");
  assert.equal(during!.heldBy.openList, true, "that look still counts the take-profit (its report came after the look began)");
  assert.ok(!during!.openSells?.some((s) => s.reported), "and marks nothing as reported");
  assert.ok(looks.some((l) => Date.parse(l.at) >= reportedAt && l.heldBy.openList === false), "the next look uses the report");
  assert.equal(res.flat, true);
  assert.equal(w.sim.oversellAttempts, 0);
});

test("the record helper never throws into a sale: a lookup that throws when asked again still leaves the gate's refusal and its row", async () => {
  const w = world({ ended: true });
  await hold(w, "AAA", 10, 20, 1);
  w.sim.freeze();
  for (const l of w.sim.orders.find((o) => o.symbol === "AAA" && o.side === "buy")!.legs) await w.sim.cancelOrder(l.id);
  w.sim.advance(300);
  w.sim.staleHeld.set("AAA", 4);
  w.gate.invalidate();
  const asked = new Map<string, number>();
  const awkward = {
    endedBefore(id: string, cutoffMs: number) {
      const n = (asked.get(id) ?? 0) + 1;
      asked.set(id, n);
      if (n > 1) throw new Error("asked twice");
      return w.ended.endedBefore(id, cutoffMs);
    },
  };
  const r = await w.gate.sell({ symbol: "AAA", qty: 10, clientOrderId: "cyrus-x-test-5", reason: "close-out", ended: awkward });
  assert.equal(r.status, "refused");
  const row = w.events.find((e) => e.event === "sell_refused")!.data;
  assert.ok(row, "the refusal row is still written");
  // Group 2, round 2 note: the record's own asks found no report, yet the check left orders out; `open` stays Alpaca's listed figure.
  assert.equal(row.open, 10, "open is the figure on Alpaca's list as it came");
  assert.equal(row.openCounted, 0, "what the check used");
  assert.deepEqual(row.notCounted, []);
  assert.ok(w.says.some((s) => s.includes("0 already being sold (orders Alpaca still listed, reported cancelled or filled, not counted), so 6 can be sold")));
  // Group 1, round 2 note 2: the helper's own catch, reached directly (an open sell it must ask about, a lookup that throws).
  const tpOpen = { id: "TP-open-1", clientOrderId: "TP-open-1", symbol: "AAA", side: "sell", type: "limit", status: "pending_cancel", qty: 10, filledQty: 0, legs: [] } as unknown as Order;
  const held = { id: "E-1", clientOrderId: "E-1", symbol: "AAA", side: "buy", type: "limit", status: "filled", qty: 10, filledQty: 10, legs: [tpOpen] } as unknown as Order;
  assert.deepEqual(notCountedSells([held], "AAA", { endedBefore: () => { throw new Error("x"); } }, () => true, w.sim.simMs), [], "the helper returns an empty list");
  assert.equal(w.sim.oversellAttempts, 0);
});

test("the worker: every live update reaches the reports on arrival, and the worker's sales are given them", async () => {
  const r = rig<FakeBroker, MemoryStore>({ liveList: ["BBB"], orderStream: true });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 500\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await r.at("14:25:00");
  const w = r.worker as any;
  assert.equal(w.liquidator.d.ended, r.worker.endedReports, "the liquidator reads the worker's reports");
  const at = z("14:25:00").getTime();
  await r.orderUpdate({ event: "partial_fill", order: order({ id: "22222222-2222-2222-2222-222222222222", clientOrderId: "tp", symbol: "BBB", side: "sell", type: "limit", status: "partially_filled", qty: 5, filledQty: 2 }), positionQty: 3, atMs: at });
  await r.orderUpdate({ event: "canceled", order: order({ id: "22222222-2222-2222-2222-222222222222", clientOrderId: "tp", symbol: "BBB", side: "sell", type: "limit", status: "canceled", qty: 5, filledQty: 2 }), positionQty: null, atMs: at });
  await r.orderUpdate({ event: "fill", order: order({ id: "33333333-3333-3333-3333-333333333333", clientOrderId: "x", symbol: "BBB", side: "sell", type: "market", status: "filled", qty: 3, filledQty: 3 }), positionQty: 0, atMs: at });
  const now = r.worker["d"].now().getTime();
  assert.equal(r.worker.endedReports.endedBefore("22222222-2222-2222-2222-222222222222", now), "canceled");
  assert.equal(r.worker.endedReports.endedBefore("33333333-3333-3333-3333-333333333333", now), "fill");
  assert.equal(r.worker.endedReports.size(), 2, "the partial fill is not a report");
});
