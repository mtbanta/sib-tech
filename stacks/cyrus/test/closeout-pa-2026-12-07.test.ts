// Close-out speed, P and A together (Michael's item a of 2026-12-07, night; proposal E, builds/c2-proposal-2026-12-06-closeout-speed.md):
// "P-where-today-fails (where today's move would price from the latest trade, use a quote over a few seconds old, or skip for price, price
// it at the stop plus 2 cents; a fresh bid keeps the bid less 1 cent; record every refused replace with Alpaca's exact text). A: up to 4
// replaces at once in a bounded lane that never gets in the way of a sell's check; the 3 s window and 30-move cap stay as backstops; after
// an unclear or 429 answer, send no more."
import { test } from "node:test";
import assert from "node:assert/strict";
import { Liquidator, SellGate } from "../src/sells.ts";
import { AlpacaError, AlpacaTrading, type Order, type ReplaceOrder } from "../src/alpaca-trading.ts";
import { loadSettings } from "../src/config.ts";
import { MOVE_FILL_WAIT_MS, MOVE_FRESH_QUOTE_MS, MOVE_MAX_PER_SALE, MOVE_MIN_ABOVE_STOP, MOVE_PARALLEL, MOVE_SEND_WINDOW_MS, MoveWatch, type MoveRow, moveFloor, pricedMoves } from "../src/moved-take-profit.ts";
import { STORED_INFO_EVENTS } from "../src/run-log.ts";
import { P1_FLOOR, RequestBudget } from "../src/request-budget.ts";
import { readFileSync } from "node:fs";
import { FAKE_ENV } from "./fakes.ts";
import { SimBroker } from "./sim-broker.ts";
import { MOVE_PRICE_ALL_AT_FLOOR } from "../src/moved-take-profit.ts";

// P-all (Michael's item 1 of 2026-12-08) is on by default. A test wrapped in optionP pins option P's own pricing (a fresh bid priced from
// the bid less 1 cent), kept as the rollback path: P-all is switched off for that test only and back on after it, whatever happens.
// P-all's own tests are in test/pall-2026-12-08.test.ts.
const optionP = (fn: () => unknown) => async () => {
  MOVE_PRICE_ALL_AT_FLOOR.on = false;
  try {
    await fn();
  } finally {
    MOVE_PRICE_ALL_AT_FLOOR.on = true;
  }
};

const D = "2026-11-02";
const FAR_PAST = "2000-01-01T00:00:00Z";

// ------------------------------------------------------------------ P: the price ------------------------------------------------------------------
const now = 1_000_000;
const cand = (stop: number, oldLimit: number) => [{ symbol: "AAA", qty: 1, legId: "tp", groupId: "g", oldLimit, stopPrice: stop }];
const q = (bid: number, quoteAgeMs: number, trade?: { price: number; ageMs: number }) => new Map([["AAA", { bid, ask: bid + 0.01, atMs: now - quoteAgeMs, ...(trade ? { tradePrice: trade.price, tradeAtMs: now - trade.ageMs } : {}) }]]);
const one = (r: ReturnType<typeof pricedMoves>) => (r.moves[0] ? { limit: r.moves[0].limit, from: r.moves[0].priceFrom, why: r.moves[0].floorWhy, floor: r.moves[0].floor } : { skipped: r.skipped[0]?.why });

test("P2 (i): where today's move priced from the latest trade (a fresh bid below the stop, a trade at most 10 s old above it), the floor, marked \"trade\"", optionP(() => {
  assert.deepEqual(one(pricedMoves(cand(44.68, 44.97), q(43.13, 1_000, { price: 44.72, ageMs: 3_000 }), now)), { limit: 44.7, from: "floor", why: "trade", floor: 44.7 });
  // Today's trade route also when the trade-priced limit would have been skipped (1 cent above the stop, or above the take-profit).
  assert.deepEqual(one(pricedMoves(cand(44.68, 44.97), q(43.13, 1_000, { price: 44.7, ageMs: 1_000 }), now)), { limit: 44.7, from: "floor", why: "trade", floor: 44.7 });
  assert.deepEqual(one(pricedMoves(cand(44.68, 44.97), q(43.13, 1_000, { price: 45.5, ageMs: 1_000 }), now)), { limit: 44.7, from: "floor", why: "trade", floor: 44.7 });
}));

test("P2 (ii), since Michael's item c of 2026-12-08 (\"a few seconds\" becomes 3 seconds): a quote over 3 s old, with or without a trade, the floor, marked \"stale_quote\"; exactly 3,000 ms old is fresh (the boundary); 2,900 ms from the bid, 3,100 ms and 4,000 ms (fresh under the old 5 s) at the floor", optionP(() => {
  assert.equal(MOVE_FRESH_QUOTE_MS, 3_000);
  const c = cand(19.92, 20.05);
  assert.deepEqual(one(pricedMoves(c, q(20, 2_900), now)), { limit: 19.99, from: "bid", why: null, floor: 19.94 }, "2,900 ms: fresh, the bid less 1 cent");
  assert.deepEqual(one(pricedMoves(c, q(20, 3_000), now)), { limit: 19.99, from: "bid", why: null, floor: 19.94 }, "3,000 ms: fresh (inclusive), the bid less 1 cent");
  assert.deepEqual(one(pricedMoves(c, q(20, 3_001), now)), { limit: 19.94, from: "floor", why: "stale_quote", floor: 19.94 }, "3,001 ms: the floor");
  assert.deepEqual(one(pricedMoves(c, q(20, 3_100), now)), { limit: 19.94, from: "floor", why: "stale_quote", floor: 19.94 }, "3,100 ms: the floor");
  assert.deepEqual(one(pricedMoves(c, q(20, 4_000), now)), { limit: 19.94, from: "floor", why: "stale_quote", floor: 19.94 }, "4,000 ms: the floor (fresh under the old 5 s)");
  assert.deepEqual(one(pricedMoves(c, q(20, 40_000), now)), { limit: 19.94, from: "floor", why: "stale_quote", floor: 19.94 }, "no trade (was skipped, \"quote 40 s old\")");
  assert.deepEqual(one(pricedMoves(c, q(20, 40_000, { price: 20.01, ageMs: 2_000 }), now)), { limit: 19.94, from: "floor", why: "stale_quote", floor: 19.94 }, "a fresh trade (was priced from the trade)");
  assert.deepEqual(one(pricedMoves(c, q(20, 40_000, { price: 20.01, ageMs: 50_000 }), now)), { limit: 19.94, from: "floor", why: "stale_quote", floor: 19.94 }, "an old trade (was skipped)");
  // A quote stamped a little in the future (the two clocks): fresh.
  assert.deepEqual(one(pricedMoves(c, q(20, -300), now)), { limit: 19.99, from: "bid", why: null, floor: 19.94 });
}));

test("P2 (iii): a fresh bid whose price is under the floor, the floor, marked \"under_floor\"; the bid less 1 cent exactly at the floor keeps the bid", optionP(() => {
  const c = cand(19.92, 20.05);
  assert.deepEqual(one(pricedMoves(c, q(19.95, 0), now)), { limit: 19.94, from: "bid", why: null, floor: 19.94 }, "19.94 is exactly the floor: from the bid");
  assert.deepEqual(one(pricedMoves(c, q(19.94, 0), now)), { limit: 19.94, from: "floor", why: "under_floor", floor: 19.94 }, "19.93 is under it (was skipped)");
  assert.deepEqual(one(pricedMoves(c, q(19.5, 0), now)), { limit: 19.94, from: "floor", why: "under_floor", floor: 19.94 }, "a bid below the stop, no trade");
  assert.deepEqual(one(pricedMoves(c, q(19.5, 0, { price: 19.9, ageMs: 1_000 }), now)), { limit: 19.94, from: "floor", why: "under_floor", floor: 19.94 }, "a trade below the stop: not today's trade route");
  assert.deepEqual(one(pricedMoves(c, q(19.5, 0, { price: 20, ageMs: 10_001 }), now)), { limit: 19.94, from: "floor", why: "under_floor", floor: 19.94 }, "a trade over 10 s old: not today's trade route");
}));

test("P: the floor against the take-profit: a take-profit exactly 3 cents above the stop moves at the floor (its take-profit less 1 cent); a fresh bid at or above the take-profit plus 1 cent is still skipped; no quote is still skipped", optionP(() => {
  assert.deepEqual(one(pricedMoves(cand(4.98, 5.01), q(5, 0), now)), { limit: 5, from: "floor", why: "under_floor", floor: 5 }, "a load day's bracket (was skipped)");
  assert.deepEqual(one(pricedMoves(cand(4.98, 5.01), q(5.01, 0), now)), { limit: 5, from: "bid", why: null, floor: 5 }, "the bid at the take-profit: from the bid, as before");
  assert.deepEqual(one(pricedMoves(cand(4.98, 5.01), q(5.02, 0), now)), { skipped: "take-profit already at or below the price" }, "remains a skip");
  assert.deepEqual(one(pricedMoves(cand(19.92, 20.05), new Map(), now)), { skipped: "no quote" }, "remains a skip");
  // Every move is below its take-profit and at least 2 cents above its stop.
  for (let i = 0; i < 400; i++) {
    const stop = Math.round((1 + i * 0.731) * 100) / 100;
    const tp = Math.round((stop + 0.03 + (i % 7) * 0.01) * 100) / 100;
    for (const [bid, age] of [[stop - 1, 0], [stop + 0.015, 0], [tp + 0.5, 0], [stop, 9_000], [tp - 0.01, 0]] as const) {
      const m = pricedMoves(cand(stop, tp), q(bid, age), now).moves[0];
      if (!m) continue;
      assert.ok(m.limit >= stop + MOVE_MIN_ABOVE_STOP - 1e-9 && m.limit < tp - 1e-9, `stop ${stop}, take-profit ${tp}, bid ${bid}: limit ${m.limit}`);
    }
  }
}));

test("P: the floor is rounded UP to the cent: never below the stop plus 2 cents, with float noise or a fraction of a cent", () => {
  assert.equal(moveFloor(19.92), 19.94);
  assert.equal(moveFloor(0.1 + 0.2), 0.32); // 0.30000000000000004
  assert.equal(moveFloor(5.235), 5.26, "a fraction of a cent rounds up");
  assert.equal(moveFloor(5.231), 5.26, "5.251 rounds UP to 5.26, never to the nearest cent (5.25, under the stop plus 2 cents)");
  assert.equal(moveFloor(117.55), 117.57);
  for (let c = 100; c < 100_000; c += 37) {
    const stop = c / 100;
    const f = moveFloor(stop);
    assert.ok(f >= stop + 0.02 - 1e-9 && f <= stop + 0.03 + 1e-9, `stop ${stop}: floor ${f}`);
    assert.equal(Math.round(f * 100) / 100, f, `stop ${stop}: whole cents`);
  }
});

// ------------------------------------------------------------------ A: the lane ------------------------------------------------------------------
type Release = { status?: number; body?: string; unclear?: boolean; advanceMs?: number };
// The simulator with replaces that wait to be answered (`holdReplaces`), counted while in flight, and an open list that can hide a symbol's
// orders while one of its replaces is in flight (Alpaca mid-replace, the worst case for a sell's count; not measured at Alpaca).
class LaneSim extends SimBroker {
  holdReplaces = false;
  pending: Array<{ id: string; symbol: string; release: (r?: Release) => void }> = [];
  laneNow = 0;
  laneMax = 0;
  replaceStarts: Array<{ id: string; symbol: string; at: number }> = [];
  hideWhileReplacing = new Set<string>();
  replacing = new Map<string, number>();
  answerAdvanceMs = 0;
  cancelAllCalls = 0;
  async replaceOrder(id: string, change: ReplaceOrder, timeoutMs?: number): Promise<Order> {
    const symbol = this.orders.flatMap((o) => [o, ...o.legs]).find((x) => x.id === id)?.symbol ?? "?";
    this.laneNow++;
    this.laneMax = Math.max(this.laneMax, this.laneNow);
    this.replaceStarts.push({ id, symbol, at: this.simMs });
    this.replacing.set(symbol, (this.replacing.get(symbol) ?? 0) + 1);
    try {
      let how: Release | undefined;
      if (this.holdReplaces) how = await new Promise<Release | undefined>((res) => this.pending.push({ id, symbol, release: res }));
      else await Promise.resolve();
      const adv = how?.advanceMs ?? this.answerAdvanceMs;
      if (adv) this.advance(adv);
      if (how?.status) {
        const e = new AlpacaError(`Alpaca PATCH /v2/orders/${id} answered ${how.status}: refused (test)`, how.status);
        if (how.body !== undefined) e.body = how.body;
        throw e;
      }
      if (how?.unclear) throw new Error("The operation was aborted due to timeout");
      return await super.replaceOrder(id, change, timeoutMs);
    } finally {
      this.laneNow--;
      this.replacing.set(symbol, (this.replacing.get(symbol) ?? 1) - 1);
    }
  }
  async listOrders(status: "open" | "closed" | "all", afterIso?: string): Promise<Order[]> {
    const rows = await super.listOrders(status, afterIso);
    return rows.filter((o) => !(this.hideWhileReplacing.has(o.symbol) && (this.replacing.get(o.symbol) ?? 0) > 0));
  }
  // Paging fix part 2 (Michael's paging rule of 2026-12-15): the sell gate now reads the open orders through the paged reader, which the
  // simulator answers without `listOrders`, so the orders are hidden there too (before, every open-orders read went through `listOrders`).
  async listOrdersPaged(status: "open" | "closed" | "all", afterIso: string, maxPages = 20) {
    const r = await super.listOrdersPaged(status, afterIso, maxPages);
    return { ...r, orders: r.orders.filter((o) => !(this.hideWhileReplacing.has(o.symbol) && (this.replacing.get(o.symbol) ?? 0) > 0)) };
  }
  async cancelAllOrders() {
    this.cancelAllCalls++;
    return super.cancelAllOrders();
  }
}

function world(sim = new LaneSim(Date.UTC(2026, 10, 2, 20, 50))) {
  sim.openShape20261118 = true;
  const said: Array<{ ch: string; text: string }> = [];
  const logs: Array<{ e: string; d: Record<string, unknown> }> = [];
  const log = (e: string, d?: Record<string, unknown>) => void logs.push({ e, d: d ?? {} });
  const say = async (ch: string, text: string) => (said.push({ ch, text }), true);
  const gate = new SellGate({ broker: sim, say, nowMs: () => sim.simMs, log });
  const watch = new MoveWatch(() => sim.simMs);
  sim.onOrderEvent = (event, o, atMs) => watch.onUpdate({ event, order: o, positionQty: null, atMs });
  const bids = new Map<string, number>(); // a quote that differs from the simulator's price (else the price is the bid)
  const moves = {
    quotes: async (symbols: string[]) => new Map(symbols.map((s) => [s, { bid: bids.get(s) ?? sim.prices.get(s)!, ask: (bids.get(s) ?? sim.prices.get(s)!) + 0.01, atMs: sim.simMs }])),
    stopsFor: async (legs: Array<{ legId: string; groupId: string; symbol: string }>) => {
      const out = new Map<string, number>();
      for (const l of legs) {
        const stop = sim.orders.find((o) => o.groupId === l.groupId)?.legs.find((x) => x.type === "stop" || x.status === "replaced")?.stopPrice;
        if (stop) out.set(l.legId, stop);
      }
      return out;
    },
    watch,
    room: () => true,
  };
  const liquidator = new Liquidator({ broker: sim, gate, now: () => new Date(sim.simMs), sleep: sim.sleep, log, moves });
  const rows = () => logs.filter((l) => l.e === "take_profit_moved").map((l) => l.d as unknown as MoveRow);
  const skips = () => (logs.find((l) => l.e === "move_phase_skips")?.d.skipped ?? []) as Array<{ symbol: string; why: string }>;
  return { sim, said, logs, gate, watch, moves, liquidator, rows, skips, bids };
}
const sym = (i: number) => `S${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`;
async function hold(w: ReturnType<typeof world>, symbol: string, qty = 10, price = 20, stop = 19.92, tp = 20.05) {
  const id = `cyrus-${D.replaceAll("-", "")}-${symbol}-1`;
  await w.sim.submitEntry({ symbol, qty, stopPrice: stop, takeProfitPrice: tp, referencePrice: price, clientOrderId: id });
  w.sim.fillEntry(id, price);
  return id;
}
const tick = () => new Promise<void>((r) => setImmediate(r));
// Drives a sale whose replaces wait: answers the oldest waiting replace once per turn (`how` says how), at most 20,000 turns.
async function drive<T>(p: Promise<T>, sim: LaneSim, how: (x: { id: string; symbol: string }, n: number) => Release | undefined = () => undefined): Promise<T> {
  let done = false;
  void p.then(
    () => (done = true),
    () => (done = true),
  );
  let n = 0;
  for (let i = 0; i < 20_000 && !done; i++) {
    await tick();
    const x = sim.pending.shift();
    if (x) x.release(how(x, n++));
  }
  return p;
}

test("A1: never more than 4 replaces in flight; with 10 to move all 10 go out, the first 4 together; each row has its request time and how many were in flight; one row for the sends (span, most in flight)", async () => {
  assert.equal(MOVE_PARALLEL, 4);
  const w = world();
  w.sim.holdReplaces = true;
  for (let i = 0; i < 10; i++) await hold(w, sym(i));
  const r = await drive(w.liquidator.flatten({ reason: "close-out", tradeDate: D }), w.sim);
  w.sim.advance(3_000);
  assert.equal(w.sim.laneMax, 4, "4 at once, never more");
  assert.equal(w.sim.replaceStarts.length, 10);
  const rows = w.rows();
  assert.equal(rows.length, 10);
  assert.ok(rows.every((x) => x.inFlight !== null && x.inFlight >= 1 && x.inFlight <= 4 && x.requestSentAtMs !== null), JSON.stringify(rows.map((x) => x.inFlight)));
  assert.deepEqual(rows.slice(0, 4).map((x) => x.inFlight), [1, 2, 3, 4], "the first wave");
  const sends = w.logs.find((l) => l.e === "move_phase_sends")!.d;
  assert.deepEqual([sends.requests, sends.maxInFlight, sends.parallel, sends.stoppedBy], [10, 4, 4, null]);
  assert.equal(typeof sends.spanMs, "number");
  assert.ok(STORED_INFO_EVENTS.has("move_phase_sends") && STORED_INFO_EVENTS.has("move_replace_refused"), "both stored in the run log");
  assert.equal(r.flat, true);
  assert.equal(w.sim.oversellAttempts, 0);
});

test("A2: the 3 s window stays a backstop: no replace starts more than 3 s after the first, the rest are listed as \"send window\" skips and sold by today's path", async () => {
  const w = world();
  w.sim.answerAdvanceMs = 900; // each answer takes 0.9 s of the simulator's clock
  for (let i = 0; i < 20; i++) await hold(w, sym(i));
  await w.liquidator.flatten({ reason: "close-out", tradeDate: D });
  w.sim.advance(3_000);
  const first = Math.min(...w.sim.replaceStarts.map((x) => x.at));
  assert.ok(w.sim.replaceStarts.every((x) => x.at - first <= MOVE_SEND_WINDOW_MS), JSON.stringify(w.sim.replaceStarts.map((x) => x.at - first)));
  const windowSkips = w.skips().filter((s) => s.why === `send window of ${MOVE_SEND_WINDOW_MS} ms over`);
  assert.ok(windowSkips.length > 0 && w.sim.replaceStarts.length + windowSkips.length === 20, `${w.sim.replaceStarts.length} sent, ${windowSkips.length} cut off`);
  assert.ok(w.sim.laneMax <= MOVE_PARALLEL);
  assert.equal(w.sim.positionsCount(), 0, "the rest sold by today's path");
  assert.equal(w.sim.oversellAttempts, 0);
});

test("A2: the 30-move cap stays: 32 to move, 30 replaces at most 4 at a time, 2 listed \"more than 30 moves in one sale\"", async () => {
  const w = world();
  for (let i = 0; i < 32; i++) await hold(w, sym(i), 1);
  await w.liquidator.flatten({ reason: "close-out", tradeDate: D });
  w.sim.advance(5_000);
  assert.equal(w.sim.replaceStarts.length, MOVE_MAX_PER_SALE);
  assert.ok(w.sim.laneMax <= MOVE_PARALLEL);
  assert.deepEqual(w.skips().map((s) => s.why), [`more than ${MOVE_MAX_PER_SALE} moves in one sale`, `more than ${MOVE_MAX_PER_SALE} moves in one sale`]);
  assert.equal(w.sim.positionsCount(), 0);
});

for (const kind of ["429", "unclear"] as const) {
  test(`A3: after ${kind === "429" ? "a rate-limit answer (429)" : "an unclear answer (no answer in time)"} no new replace starts; the 3 already in flight are waited for before the rest of the close-out (nothing cancelled or sold meanwhile); no retry`, async () => {
    const w = world();
    w.sim.holdReplaces = true;
    for (let i = 0; i < 8; i++) await hold(w, sym(i));
    const seenAtRelease: Array<{ sells: number; cancelAll: number }> = [];
    await drive(w.liquidator.flatten({ reason: "close-out", tradeDate: D }), w.sim, (_x, n) => {
      seenAtRelease.push({ sells: w.sim.sellLog.length, cancelAll: w.sim.cancelAllCalls });
      return n === 0 ? (kind === "429" ? { status: 429 } : { unclear: true }) : undefined;
    });
    w.sim.advance(3_000);
    assert.equal(w.sim.replaceStarts.length, 4, "only the first wave was ever sent");
    assert.deepEqual(seenAtRelease, Array.from({ length: 4 }, () => ({ sells: 0, cancelAll: 0 })), "the fallback waited for every replace in flight");
    const why = kind === "429" ? "no further move after a rate-limit answer" : "no further move after an unclear answer";
    assert.deepEqual(w.skips().map((s) => s.why), [why, why, why, why]);
    const rows = w.rows();
    assert.equal(rows.length, 4);
    assert.equal(rows.filter((x) => x.accepted).length, 3, "the other three were accepted");
    assert.equal(w.logs.find((l) => l.e === "move_phase_sends")!.d.stoppedBy, why);
    // The stopping move's own record (group 1 and group 2, round 1 notes).
    const stopper = rows.find((x) => !x.accepted)!;
    const refusedRows = w.logs.filter((l) => l.e === "move_replace_refused");
    if (kind === "429") {
      assert.equal(stopper.httpStatus, 429);
      assert.equal(refusedRows.length, 1, "a 429 is a 4xx: its own move_replace_refused row");
      assert.equal(refusedRows[0]!.d.httpStatus, 429);
      assert.equal(refusedRows[0]!.d.symbol, stopper.symbol);
      assert.equal(typeof refusedRows[0]!.d.alpacaText, "string");
    } else {
      assert.ok((stopper.answer ?? "").startsWith("unclear:"), String(stopper.answer));
      assert.equal(stopper.httpStatus, null);
      assert.equal(stopper.alpacaText, null);
      assert.equal(refusedRows.length, 0, "an unclear answer writes no move_replace_refused row");
    }
    assert.equal(w.sim.positionsCount(), 0);
    assert.equal(w.sim.oversellAttempts, 0);
  });
}

// Group 1, round 1, B1: the request budget check before each send asks for room for 1 plus this phase's replaces sent and not yet answered.
// The budget is the real one, with Alpaca's remaining count held still (as the governor's estimate is until an answer brings a new one).
for (const remaining of [21, 22, 23, 24]) {
  test(`B1: room runs out partway through a wave of four: with ${remaining} remaining (the urgent floor ${P1_FLOOR}) and no answers yet, exactly ${remaining - P1_FLOOR} sent; ${remaining - P1_FLOOR < 4 ? "the next send is held for room and the rest take today's path" : "room for the whole wave, the rest go out as answers come"}`, async () => {
    const w = world();
    w.sim.holdReplaces = true;
    const budget = new RequestBudget({ now: () => w.sim.simMs, remaining: () => remaining });
    const asked: number[] = [];
    w.moves.room = ((n: number) => (asked.push(n), budget.urgentRoom(n))) as typeof w.moves.room;
    for (let i = 0; i < 8; i++) await hold(w, sym(i));
    let firstWave = -1;
    let askedBeforeAnswers: number[] = [];
    const r = await drive(w.liquidator.flatten({ reason: "close-out", tradeDate: D }), w.sim, (_x, k) => {
      if (k === 0) [firstWave, askedBeforeAnswers] = [w.sim.replaceStarts.length, [...asked]];
      return undefined;
    });
    w.sim.advance(3_000);
    const n = remaining - P1_FLOOR;
    assert.equal(firstWave, n, `the wave sent ${firstWave} before any answer`);
    assert.deepEqual(askedBeforeAnswers, Array.from({ length: Math.min(n + 1, 4) }, (_, i) => i + 1), "each send asks for 1 plus those still unanswered");
    const noRoom = "no room in the request budget";
    if (n === 4) assert.equal(w.sim.replaceStarts.length, 8, "room for the whole wave; the rest go out as answers come");
    else {
      assert.equal(w.sim.replaceStarts.length, n, "nothing sent after the wave stopped");
      assert.deepEqual(asked, askedBeforeAnswers);
      assert.deepEqual(w.skips().map((s) => s.why), Array.from({ length: 8 - n }, () => noRoom), "the held send and the rest");
      assert.equal(w.skips()[0]!.symbol, sym(n), "the wave stopped at the right send");
      const nr = w.logs.find((l) => l.e === "move_phase_no_room")!.d;
      assert.deepEqual([nr.sent, nr.left], [n, 8 - n]);
      assert.equal(w.logs.find((l) => l.e === "move_phase_sends")!.d.stoppedBy, noRoom);
    }
    assert.equal(r.flat, true);
    assert.equal(w.sim.oversellAttempts, 0);
  });
}

test("B1: an answered replace leaves the count (no leak): 10 moves with 24 remaining held still all go out, never more than 4 in flight, each send asking at most for 4", async () => {
  const w = world();
  w.sim.holdReplaces = true;
  const budget = new RequestBudget({ now: () => w.sim.simMs, remaining: () => 24 });
  const asked: number[] = [];
  w.moves.room = ((n: number) => (asked.push(n), budget.urgentRoom(n))) as typeof w.moves.room;
  for (let i = 0; i < 10; i++) await hold(w, sym(i));
  await drive(w.liquidator.flatten({ reason: "close-out", tradeDate: D }), w.sim, (_x, k) => (k === 2 ? { status: 422, body: "{\"message\":\"refused (test)\"}" } : undefined));
  w.sim.advance(3_000);
  assert.equal(w.sim.replaceStarts.length, 10, "an accepted and a refused answer both leave the count");
  assert.deepEqual(asked.slice(0, 4), [1, 2, 3, 4]);
  assert.ok(asked.every((x) => x <= 4), JSON.stringify(asked));
  assert.ok(w.sim.laneMax <= MOVE_PARALLEL);
});

test("B1: a refusal by the sell gate in the middle of a wave sends no request, so it does not lower the count of unanswered replaces: 23 remaining, the second symbol refused, 3 sent asking 1, 2, 3, then the next asks 4 and is held", async () => {
  const w = world();
  w.sim.holdReplaces = true;
  const budget = new RequestBudget({ now: () => w.sim.simMs, remaining: () => 23 });
  const asked: number[] = [];
  w.moves.room = ((n: number) => (asked.push(n), budget.urgentRoom(n))) as typeof w.moves.room;
  for (let i = 0; i < 8; i++) await hold(w, sym(i));
  const real = w.gate.replaceInLane.bind(w.gate);
  (w.gate as unknown as { replaceInLane: typeof real }).replaceInLane = async (req, given, opts) => {
    if (req.symbol === sym(1)) return { status: "refused", reason: "refused by the gate (test)" };
    return real(req, given, opts);
  };
  let firstWave = -1;
  let askedBeforeAnswers: number[] = [];
  const r = await drive(w.liquidator.flatten({ reason: "close-out", tradeDate: D }), w.sim, (_x, k) => {
    if (k === 0) [firstWave, askedBeforeAnswers] = [w.sim.replaceStarts.length, [...asked]];
    return undefined;
  });
  w.sim.advance(3_000);
  assert.equal(firstWave, 3, `the wave sent ${firstWave} before any answer`);
  assert.deepEqual(askedBeforeAnswers, [1, 2, 3, 4], "the refused move asked nothing and left the count as it was");
  assert.equal(w.sim.replaceStarts.length, 3, "nothing sent after the wave stopped");
  assert.equal(w.logs.find((l) => l.e === "move_phase_sends")!.d.stoppedBy, "no room in the request budget");
  assert.equal(r.flat, true);
  assert.equal(w.sim.oversellAttempts, 0);
});

test("A2: a sale that goes first (the daily loss stop's priority sale) asked in the middle of a wave starts no new replace; the 4 in flight finish; stoppedBy names it; no oversell", async () => {
  const w = world();
  w.sim.holdReplaces = true;
  for (let i = 0; i < 8; i++) await hold(w, sym(i));
  const first = w.liquidator.flatten({ reason: "close-out", tradeDate: D, yieldToPriority: true });
  for (let i = 0; i < 2_000 && w.sim.pending.length < 4; i++) await tick();
  assert.equal(w.sim.pending.length, 4, "the first wave is out and unanswered");
  const loss = w.liquidator.flatten({ reason: "daily loss stop", tradeDate: D, priority: true });
  let startsWhenFirstDone = -1;
  void first.then(
    () => void (startsWhenFirstDone = w.sim.replaceStarts.length),
    () => undefined,
  );
  await drive(Promise.all([first, loss]), w.sim);
  w.sim.advance(3_000);
  const why = "a sale that goes first was asked for";
  // The close-out's own records (the priority sale that follows has its own move phase, with reason "daily loss stop").
  const mine = (e: string) => w.logs.find((l) => l.e === e && l.d.reason === "close-out")?.d;
  assert.equal(startsWhenFirstDone, 4, "the close-out started no replace after the priority sale was asked for");
  const rows = w.rows().filter((x) => x.reason === "close-out");
  assert.equal(rows.length, 4);
  assert.equal(rows.filter((x) => x.accepted).length, 4, "the replaces already in flight finished");
  assert.equal(mine("move_phase_sends")!.stoppedBy, why);
  assert.deepEqual(((mine("move_phase_skips")!.skipped ?? []) as Array<{ why: string }>).map((s) => s.why), [why, why, why, why], "the four never tried");
  assert.equal(w.sim.oversellAttempts, 0);
  assert.equal(w.sim.positionsCount(), 0, "everything sold in the end");
});

test("B1: the worker passes the number asked through to the request budget (room(n) is urgentRoom(n), not urgentRoom(1))", () => {
  const src = readFileSync(new URL("../src/worker.ts", import.meta.url), "utf8");
  assert.ok(src.includes("room: (n: number) => this.budget.urgentRoom(n)"), "the worker's moves.room");
  assert.ok(!src.includes("room: () => this.budget.urgentRoom(1)"));
});

test("A1 note: one raise's wait is counted once for a sale when four of its lane replaces wait for it together; every replace still waits for the raise's answer", async () => {
  const sim = new LaneSim(Date.UTC(2026, 10, 2, 20, 50));
  const waits: Array<{ waitedMs: number; totalMs: number }> = [];
  const gate = new SellGate({ broker: sim, say: async () => true, nowMs: () => sim.simMs, onRaiseWait: () => (x) => void waits.push(x) });
  const w = world(sim);
  sim.holdReplaces = true;
  for (let i = 0; i < 4; i++) await hold(w, sym(i));
  const stopLeg = sim.orders[0]!.legs.find((l) => l.type === "stop")!;
  const raise = gate.raise({ orderId: stopLeg.id, symbol: sym(0), qty: 10, clientOrderId: "cyrus-t-20261102-SAA-x", reason: "trailing stop", timeoutMs: 1_000, decide: () => ({ stopPrice: 19.95 }) });
  for (let i = 0; i < 200 && sim.pending.length === 0; i++) await tick();
  assert.equal(sim.pending.length, 1, "the raise's replace is out");
  const view = { positions: await sim.listPositions(), open: (await sim.listOrdersPaged("open", FAR_PAST)).orders, atMs: sim.simMs, maxAgeMs: 4_000 };
  const sale = { waitedMs: 0 };
  const lanes = [0, 1, 2, 3].map((i) => {
    const tp = sim.orders.find((o) => o.symbol === sym(i))!.legs.find((l) => l.type === "limit")!;
    return gate.replaceInLane({ orderId: tp.id, symbol: sym(i), qty: 10, limitPrice: 19.99, reason: "close-out, moved take-profit", timeoutMs: 2_000, raiseSale: sale }, view);
  });
  for (let i = 0; i < 50; i++) await tick();
  assert.equal(sim.replaceStarts.length, 1, "all four wait for the raise's answer");
  sim.advance(300);
  sim.pending.shift()!.release();
  await raise;
  let settled = 0;
  for (const l of lanes) void l.then(() => void settled++, () => void settled++);
  // Answers every replace as it goes out, at most 400 turns, so a lane left waiting fails below instead of hanging.
  for (let i = 0; i < 400 && settled < 4; i++) {
    while (sim.pending.length) sim.pending.shift()!.release();
    await tick();
  }
  assert.equal(settled, 4, "every lane replace answered");
  const done = await Promise.all(lanes);
  assert.deepEqual(done.map((x) => x.status), ["sent", "sent", "sent", "sent"]);
  assert.equal(sale.waitedMs, 300, "300 ms waited once, not four times");
  assert.deepEqual(waits, [{ waitedMs: 300, totalMs: 300 }], "one wait reported");
});

test("A1: a sell's check during a replace never waits behind it (the replace still unanswered, another symbol's sell goes out), and never counts fewer shares open than are open for sale, even when Alpaca's list shows neither the old nor the new take-profit", async () => {
  const w = world();
  w.sim.holdReplaces = true;
  w.sim.reportQtyAvailable = false; // no free count from Alpaca: the count alone must hold the line
  w.sim.hideWhileReplacing.add("AAA");
  await hold(w, "AAA", 10);
  const z = await hold(w, "ZZZ", 5, 30, 29.88, 30.08);
  w.sim.cancelExitsAtFill(z); // ZZZ: held with nothing open for sale
  const sale = w.liquidator.flatten({ reason: "close-out", tradeDate: D });
  for (let i = 0; i < 200 && w.sim.pending.length === 0; i++) await tick();
  assert.equal(w.sim.pending.length, 1, "AAA's replace is in flight and unanswered");
  // A sell asked now (the loss stop's retry, the only seller that can reach the gate during a close-out's move phase).
  w.gate.invalidate();
  const zz = await w.gate.sell({ symbol: "ZZZ", qty: 5, clientOrderId: "cyrus-x-20261102-ZZZ-test-r", reason: "daily loss stop (retry)" });
  assert.equal(zz.status, "sent", "it did not wait for the replace");
  assert.equal(w.sim.pending.length, 1, "the replace is still unanswered");
  w.gate.invalidate();
  const aa = await w.gate.sell({ symbol: "AAA", qty: 10, clientOrderId: "cyrus-x-20261102-AAA-test-r", reason: "daily loss stop (retry)" });
  assert.equal(aa.status, "refused", "the shares under the take-profit being replaced count as open, though the list shows neither order");
  const refused = w.logs.find((l) => l.e === "sell_refused" && l.d.symbol === "AAA")!.d;
  assert.deepEqual([refused.open, refused.laneOpen], [0, 10]);
  assert.equal(w.sim.oversellAttempts, 0);
  // Answer the replace: a check whose read begins after the answer sees Alpaca's own list (the new take-profit) and adds nothing.
  w.sim.pending.shift()!.release();
  for (let i = 0; i < 50; i++) await tick();
  w.gate.invalidate();
  const after = await w.gate.sell({ symbol: "AAA", qty: 10, clientOrderId: "cyrus-x-20261102-AAA-test-r2", reason: "daily loss stop (retry)" });
  const late = w.logs.filter((l) => l.e === "sell_refused" && l.d.symbol === "AAA")[1];
  assert.ok(after.status === "refused" || w.sim.heldQty("AAA") === 0, "refused by the count (or already sold by its move)");
  if (late) assert.equal(late.d.laneOpen, undefined, "nothing added after the answer");
  await drive(sale, w.sim);
  w.sim.advance(5_000);
  assert.equal(w.sim.oversellAttempts, 0);
  assert.equal(w.sim.positionsCount(), 0);
});

for (const gapMs of [0, 100]) test(`A1: a read made while a replace was in flight still counts its shares after the answer (the gate keeps a read up to 1 s), also after a later replace in the lane; answer ${gapMs} ms after the read`, async () => {
  const w = world();
  w.sim.holdReplaces = true;
  w.sim.reportQtyAvailable = false;
  w.sim.hideWhileReplacing.add("AAA");
  await hold(w, "AAA", 10);
  await hold(w, "BBB", 4, 30, 29.88, 30.08);
  const z = await hold(w, "ZZZ", 5, 30, 29.88, 30.08);
  w.sim.cancelExitsAtFill(z);
  const view = async () => ({ positions: await w.sim.listPositions(), open: (await w.sim.listOrdersPaged("open", FAR_PAST)).orders, atMs: w.sim.simMs, maxAgeMs: 4_000 });
  const leg = (s: string) => w.sim.orders.find((o) => o.symbol === s)!.legs.find((l) => l.type === "limit")!;
  const v0 = await view();
  const laneA = w.gate.replaceInLane({ orderId: leg("AAA").id, symbol: "AAA", qty: 10, limitPrice: 19.99, reason: "close-out, moved take-profit", timeoutMs: 2_000, groupId: leg("AAA").groupId ?? undefined }, v0);
  for (let i = 0; i < 200 && w.sim.pending.length === 0; i++) await tick();
  // The gate reads now, with AAA's replace in flight and AAA's orders hidden; a sell of ZZZ keeps that read.
  w.gate.invalidate();
  assert.equal((await w.gate.sell({ symbol: "ZZZ", qty: 5, clientOrderId: "cyrus-x-20261102-ZZZ-test-r", reason: "daily loss stop (retry)" })).status, "sent");
  w.sim.pending.shift()!.release({ advanceMs: gapMs });
  const ra = await laneA;
  assert.equal(ra.status, "sent", JSON.stringify(ra));
  // A later replace in the lane (BBB), answered, before the check.
  const laneB = w.gate.replaceInLane({ orderId: leg("BBB").id, symbol: "BBB", qty: 4, limitPrice: 29.99, reason: "close-out, moved take-profit", timeoutMs: 2_000 }, v0);
  for (let i = 0; i < 200 && w.sim.pending.length === 0; i++) await tick();
  w.sim.pending.shift()!.release();
  const rb = await laneB;
  assert.equal(rb.status, "sent", JSON.stringify(rb));
  // The check of AAA uses the read made during AAA's replace (no time passed): AAA's shares still count as open.
  const aa = await w.gate.sell({ symbol: "AAA", qty: 10, clientOrderId: "cyrus-x-20261102-AAA-test-r", reason: "daily loss stop (retry)" });
  assert.equal(aa.status, "refused");
  assert.equal(w.logs.find((l) => l.e === "sell_refused" && l.d.symbol === "AAA")!.d.laneOpen, 10);
  assert.equal(w.sim.oversellAttempts, 0);
});

test("A1: while a replace is in the lane the gate is not idle, so no trailing raise starts on the same bracket's stop", async () => {
  const w = world();
  w.sim.holdReplaces = true;
  await hold(w, "AAA", 10);
  const sale = w.liquidator.flatten({ reason: "close-out", tradeDate: D });
  for (let i = 0; i < 200 && w.sim.pending.length === 0; i++) await tick();
  assert.equal(w.gate.idle(), false);
  const stopLeg = w.sim.orders[0]!.legs.find((l) => l.type === "stop")!;
  const r = await w.gate.raise({ orderId: stopLeg.id, symbol: "AAA", qty: 10, clientOrderId: "cyrus-t-20261102-AAA-x", reason: "trailing stop", timeoutMs: 1_000, decide: () => ({ stopPrice: 19.95 }) });
  assert.deepEqual(r, { status: "dropped", why: "the sell queue is not empty" });
  await drive(sale, w.sim);
  assert.equal(w.gate.idle(), true);
});

test("A1: a lane replace asked while a trailing raise's replace is being sent waits for that answer (a raise and a move never replace the same bracket at once), without joining the sell queue", async () => {
  const sim = new LaneSim(Date.UTC(2026, 10, 2, 20, 50));
  const w = world(sim);
  sim.holdReplaces = true;
  await hold(w, "AAA", 10);
  const stopLeg = sim.orders[0]!.legs.find((l) => l.type === "stop")!;
  const tpLeg = sim.orders[0]!.legs.find((l) => l.type === "limit")!;
  const raise = w.gate.raise({ orderId: stopLeg.id, symbol: "AAA", qty: 10, clientOrderId: "cyrus-t-20261102-AAA-x", reason: "trailing stop", timeoutMs: 1_000, decide: () => ({ stopPrice: 19.95 }) });
  for (let i = 0; i < 200 && sim.pending.length === 0; i++) await tick();
  assert.equal(sim.pending[0]?.id, stopLeg.id, "the raise's replace is out");
  const view = { positions: await sim.listPositions(), open: (await sim.listOrdersPaged("open", FAR_PAST)).orders, atMs: sim.simMs, maxAgeMs: 4_000 };
  const lane = w.gate.replaceInLane({ orderId: tpLeg.id, symbol: "AAA", qty: 10, limitPrice: 19.99, reason: "close-out, moved take-profit", timeoutMs: 2_000, groupId: tpLeg.groupId ?? undefined }, view);
  for (let i = 0; i < 50; i++) await tick();
  assert.equal(sim.replaceStarts.length, 1, "the move waits for the raise's answer");
  sim.pending.shift()!.release();
  await raise;
  for (let i = 0; i < 200 && sim.pending.length === 0; i++) await tick();
  assert.equal(sim.replaceStarts.length, 2, "then the move goes out");
  sim.pending.shift()!.release();
  const r = await lane;
  assert.ok(r.status === "sent" || r.status === "error", r.status);
});

test("A1: the lane holds a replace (sends nothing) when the sale's read is too old, or when the caller's last check says no; it never reads the broker itself", async () => {
  const w = world();
  await hold(w, "AAA", 10);
  const tpLeg = w.sim.orders[0]!.legs.find((l) => l.type === "limit")!;
  const view = { positions: await w.sim.listPositions(), open: (await w.sim.listOrdersPaged("open", FAR_PAST)).orders, atMs: w.sim.simMs, maxAgeMs: 4_000 };
  const req = { orderId: tpLeg.id, symbol: "AAA", qty: 10, limitPrice: 19.99, reason: "close-out, moved take-profit", timeoutMs: 2_000 };
  const before = w.sim.requests;
  assert.deepEqual(await w.gate.replaceInLane(req, view, { beforeSend: () => "no room in the request budget" }), { status: "held", why: "no room in the request budget" });
  w.sim.advance(4_000);
  assert.deepEqual(await w.gate.replaceInLane(req, view), { status: "held", why: "the sale's read is over 4000 ms old" });
  assert.equal(w.sim.requests, before, "no request at all");
  assert.equal(w.sim.replaceStarts.length, 0);
});

test("A1: the lane keeps today's replace check against the sale's read: more shares than held, an order that is not a sell of the symbol, or a quantity that is not a valid number is refused with nothing sent (the last with its alert)", async () => {
  const w = world();
  await hold(w, "AAA", 10);
  await hold(w, "BBB", 4, 30, 29.88, 30.08);
  const tpA = w.sim.orders.find((o) => o.symbol === "AAA")!.legs.find((l) => l.type === "limit")!;
  const view = { positions: await w.sim.listPositions(), open: (await w.sim.listOrdersPaged("open", FAR_PAST)).orders, atMs: w.sim.simMs, maxAgeMs: 4_000 };
  const req = { orderId: tpA.id, symbol: "AAA", qty: 10, limitPrice: 19.99, reason: "close-out, moved take-profit", timeoutMs: 2_000 };
  const more = await w.gate.replaceInLane({ ...req, qty: 11 }, view);
  assert.ok(more.status === "refused" && more.reason.includes("11 AAA named, 10 held"), JSON.stringify(more));
  const other = await w.gate.replaceInLane({ ...req, symbol: "BBB", qty: 4 }, view);
  assert.ok(other.status === "refused" && other.reason.includes("not a sell of BBB"), JSON.stringify(other));
  const nan = await w.gate.replaceInLane({ ...req, qty: Number.NaN }, view);
  assert.ok(nan.status === "refused" && nan.reason.includes("not a valid number"), JSON.stringify(nan));
  await tick();
  assert.equal(w.said.filter((s) => s.ch === "alerts").length, 1, "one alert, for the invalid quantity");
  assert.equal(w.sim.replaceStarts.length, 0, "nothing sent");
  assert.equal((await w.gate.replaceInLane(req, view)).status, "sent", "the right one goes out");
});

test("A1: the gate's own backstop: a fifth replace asked while 4 are in the lane is held, nothing sent", async () => {
  const w = world();
  w.sim.holdReplaces = true;
  for (let i = 0; i < 5; i++) await hold(w, sym(i));
  const view = { positions: await w.sim.listPositions(), open: (await w.sim.listOrdersPaged("open", FAR_PAST)).orders, atMs: w.sim.simMs, maxAgeMs: 4_000 };
  const asks = [0, 1, 2, 3, 4].map((i) => {
    const tp = w.sim.orders.find((o) => o.symbol === sym(i))!.legs.find((l) => l.type === "limit")!;
    return w.gate.replaceInLane({ orderId: tp.id, symbol: sym(i), qty: 10, limitPrice: 19.99, reason: "close-out, moved take-profit", timeoutMs: 2_000 }, view);
  });
  for (let i = 0; i < 50; i++) await tick();
  const sent = w.sim.replaceStarts.length;
  // Answer everything first, so a broken cap fails here instead of leaving a replace waiting for ever.
  for (let i = 0; i < 200 && (w.sim.pending.length || i < 10); i++) {
    while (w.sim.pending.length) w.sim.pending.shift()!.release();
    await tick();
  }
  assert.equal(sent, 4, "never a fifth in flight");
  assert.deepEqual(await asks[4], { status: "held", why: "4 replaces already in the lane" });
  const done = await Promise.all(asks.slice(0, 4));
  assert.deepEqual(done.map((x) => x.status), ["sent", "sent", "sent", "sent"]);
  assert.equal(w.gate.idle(), true);
});

// ------------------------------------------------------------- P4: a refused replace's whole text -------------------------------------------------------------
test("P4: a replace Alpaca refuses is stored at once with Alpaca's whole answer text (not shortened), the symbol, the limit asked, the stop and the status; the position takes today's path", optionP(async () => {
  const w = world();
  w.sim.holdReplaces = true;
  await hold(w, "AAA", 10);
  await hold(w, "BBB", 4, 30, 29.88, 30.08);
  const body = JSON.stringify({ code: 42210000, message: `potential wash trade detected. use complex orders ${"x".repeat(520)} end` });
  await drive(w.liquidator.flatten({ reason: "close-out", tradeDate: D }), w.sim, (x) => (x.symbol === "AAA" ? { status: 422, body } : undefined));
  w.sim.advance(3_000);
  const refused = w.logs.filter((l) => l.e === "move_replace_refused").map((l) => l.d);
  assert.equal(refused.length, 1);
  assert.deepEqual([refused[0]!.symbol, refused[0]!.limit, refused[0]!.stopPrice, refused[0]!.httpStatus, refused[0]!.priceFrom, refused[0]!.floor], ["AAA", 19.99, 19.92, 422, "bid", 19.94]);
  assert.equal(refused[0]!.alpacaText, body, "the whole text, byte for byte");
  assert.ok(body.length > 500);
  const row = w.rows().find((x) => x.symbol === "AAA")!;
  assert.equal(row.alpacaText, body);
  assert.equal(row.httpStatus, 422);
  assert.ok((row.answer ?? "").length <= 200, "the short reason as before");
  assert.equal(w.rows().find((x) => x.symbol === "BBB")!.alpacaText, null, "an accepted move has none");
  assert.deepEqual(w.sim.sellLog.map((x) => [x.symbol, x.qty]), [["AAA", 10]], "today's path sold the refused one");
  assert.equal(w.sim.positionsCount(), 0);
}));

// P-all (Michael's item 1 of 2026-12-08: "Keep recording any refused replace with Alpaca's exact text"): the same world with P-all on (the
// default). The replace asks the floor (the stop plus 2 cents), its records label is "fresh_bid" (option P would have priced from the bid),
// and a refusal is still stored at once with Alpaca's whole answer text.
test("P-all, P4: a refused floor-priced replace is stored with Alpaca's whole answer text; the limit asked is the floor; the position takes today's path", async () => {
  const w = world();
  w.sim.holdReplaces = true;
  await hold(w, "AAA", 10);
  await hold(w, "BBB", 4, 30, 29.88, 30.08);
  const body = JSON.stringify({ code: 42210000, message: `potential wash trade detected. use complex orders ${"x".repeat(520)} end` });
  await drive(w.liquidator.flatten({ reason: "close-out", tradeDate: D }), w.sim, (x) => (x.symbol === "AAA" ? { status: 422, body } : undefined));
  w.sim.advance(3_000);
  const refused = w.logs.filter((l) => l.e === "move_replace_refused").map((l) => l.d);
  assert.equal(refused.length, 1);
  assert.deepEqual([refused[0]!.symbol, refused[0]!.limit, refused[0]!.stopPrice, refused[0]!.httpStatus, refused[0]!.priceFrom, refused[0]!.floorWhy, refused[0]!.floor], ["AAA", 19.94, 19.92, 422, "floor", "fresh_bid", 19.94]);
  assert.equal(refused[0]!.alpacaText, body, "the whole text, byte for byte");
  const row = w.rows().find((x) => x.symbol === "AAA")!;
  assert.deepEqual([row.alpacaText, row.httpStatus, row.limit, row.bid], [body, 422, 19.94, 20]);
  const bbb = w.rows().find((x) => x.symbol === "BBB")!;
  assert.deepEqual([bbb.alpacaText, bbb.priceFrom, bbb.limit, bbb.floor], [null, "floor", 29.9, 29.9], "an accepted move has none, and went out at its floor");
  assert.deepEqual(w.sim.sellLog.map((x) => [x.symbol, x.qty]), [["AAA", 10]], "today's path sold the refused one");
  assert.equal(w.sim.positionsCount(), 0);
});

test("P4: the Alpaca client keeps the whole answer body on the error it throws; the message is unchanged", async () => {
  const settings = loadSettings({ ...FAKE_ENV });
  const longMessage = `take_profit.limit_price must be > stop_loss.stop_price ${"y".repeat(400)}`;
  const text = JSON.stringify({ code: 42210000, message: longMessage });
  const impl = (async () => new Response(text, { status: 422, headers: { "Content-Type": "application/json" } })) as unknown as typeof fetch;
  const client = new AlpacaTrading(settings, { fetchImpl: impl, retryDelayMs: 0 });
  const err = await client.replaceOrder("0123abcd-0123-4567-89ab-0123456789ab", { limitPrice: 19.99 }).then(() => null, (e) => e as AlpacaError);
  assert.ok(err instanceof AlpacaError);
  assert.equal(err.status, 422);
  assert.equal(err.body, text);
  assert.equal(err.message, `Alpaca PATCH /v2/orders/0123abcd-0123-4567-89ab-0123456789ab answered 422: ${longMessage}`);
  const plain = (async () => new Response("not json at all ".repeat(30), { status: 403 })) as unknown as typeof fetch;
  const err2 = await new AlpacaTrading(settings, { fetchImpl: plain, retryDelayMs: 0 }).replaceOrder("0123abcd-0123-4567-89ab-0123456789ab", { limitPrice: 19.99 }).then(() => null, (e) => e as AlpacaError);
  assert.equal(err2!.body, "not json at all ".repeat(30), "a body that is not JSON is kept whole too (the message keeps its 200 characters)");
});

// ------------------------------------------------------------- A4: the fallback unchanged -------------------------------------------------------------
// The figures below are main's (baec341), measured by running this same scenario against main's code (the builder's scratch script, see the
// report): the fallback's market sale goes out at the same simulated moment with the same shares.
test("A4: the fallback after an unclear replace and after a move that does not fill is unchanged: the same market sale, same shares, same simulated time as before option A; nothing refused, no alert", optionP(async () => {
  const unclear = world(new LaneSim(Date.UTC(2026, 10, 2, 20, 50)));
  await hold(unclear, "AAA", 10);
  unclear.sim.replaceAnswerMs = 2_500; // past the 2 s limit: unclear, though the replace happened
  unclear.sim.replaceFillDelayMs = 5_000;
  unclear.sim.setPrice("AAA", 19.995);
  const t0 = unclear.sim.simMs;
  await unclear.liquidator.flatten({ reason: "close-out", tradeDate: D });
  unclear.sim.advance(3_000);
  assert.deepEqual(unclear.sim.sellLog.map((x) => [x.symbol, x.qty, x.at - t0]), FALLBACK_MAIN.unclear);
  const rest = world(new LaneSim(Date.UTC(2026, 10, 2, 20, 50)));
  await hold(rest, "AAA", 10);
  rest.sim.setPrice("AAA", 19.97); // the move (from the quote's bid 20.00: 19.99) rests above the market
  rest.bids.set("AAA", 20);
  const t1 = rest.sim.simMs;
  await rest.liquidator.flatten({ reason: "close-out", tradeDate: D });
  rest.sim.advance(3_000);
  assert.deepEqual(rest.sim.sellLog.map((x) => [x.symbol, x.qty, x.at - t1]), FALLBACK_MAIN.rests);
  for (const x of [unclear, rest]) {
    assert.equal(x.logs.filter((l) => l.e === "sell_refused").length, 0);
    assert.equal(x.said.length, 0);
    assert.equal(x.sim.oversellAttempts, 0);
    assert.equal(x.sim.positionsCount(), 0);
    // The unclear replace's sale comes after its late answer (2,500 ms; no fill wait for an unclear answer), the resting move's after the
    // fill wait (3 s since Michael's item 2 of 2026-12-08, evening; both were at or after the 2 s wait before).
    assert.ok(x.sim.sellLog[0]!.at - (x === unclear ? t0 : t1) >= (x === unclear ? 2_500 : MOVE_FILL_WAIT_MS));
  }
}));
// The move that rests now falls back 1 s later than main's 2,500: the fill wait became 3 s (Michael's item 2 of 2026-12-08, evening). The
// unclear replace takes no fill wait, so its figure is main's.
const FALLBACK_MAIN: { unclear: Array<[string, number, number]>; rests: Array<[string, number, number]> } = { unclear: [["AAA", 10, 2_500]], rests: [["AAA", 10, 3_500]] };
