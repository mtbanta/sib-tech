// The moved take-profit (Michael's decision of 2026-11-18; his answers "moves first" and "one bracket only"), against the simulator in its
// 2026-11-18 mode: the open list shows a filled bracket as its take-profit alone; a replace answers with a new order (new id, same group,
// `replaces`); a take-profit at or below the stop is refused (422); a selling limit fills about 0.6 s later and Alpaca cancels the stop.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Liquidator, SellGate } from "../src/sells.ts";
import { MOVED_TAKE_PROFIT, MOVE_FILL_WAIT_MS, MoveWatch, moveWaitCap, type MoveRow, pricedMoves, structuralCandidates, withStops } from "../src/moved-take-profit.ts";
import { OrderUpdateHandler, type TradeUpdate } from "../src/order-stream.ts";
import { MemoryStore } from "../src/store.ts";
import { order } from "./helpers.ts";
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

function world(opts: { moves?: boolean; room?: () => boolean } = {}) {
  const sim = new SimBroker(Date.UTC(2026, 10, 2, 20, 50));
  sim.openShape20261118 = true;
  const said: Array<{ ch: string; text: string }> = [];
  const logs: Array<{ e: string; d: Record<string, unknown> }> = [];
  const log = (e: string, d?: Record<string, unknown>) => void logs.push({ e, d: d ?? {} });
  const say = async (ch: string, text: string) => (said.push({ ch, text }), true);
  const gate = new SellGate({ broker: sim, say, nowMs: () => sim.simMs, log });
  const watch = new MoveWatch(() => sim.simMs);
  sim.onOrderEvent = (event, o, atMs) => watch.onUpdate({ event, order: o, positionQty: null, atMs });
  const bids = new Map<string, number>(); // a quote that differs from the simulator's price (else the price is the bid)
  const quoteCalls: string[][] = [];
  const moves = {
    quotes: async (symbols: string[]) => {
      quoteCalls.push(symbols);
      return new Map(symbols.map((s) => [s, { bid: bids.get(s) ?? sim.prices.get(s)!, ask: (bids.get(s) ?? sim.prices.get(s)!) + 0.01, atMs: sim.simMs }]));
    },
    stopsFor: async (legs: Array<{ legId: string; groupId: string; symbol: string }>) => {
      const out = new Map<string, number>();
      for (const l of legs) {
        const stop = sim.orders.find((o) => o.groupId === l.groupId)?.legs.find((x) => x.type === "stop" || x.status === "replaced")?.stopPrice;
        if (stop) out.set(l.legId, stop);
      }
      return out;
    },
    watch,
    room: opts.room ?? (() => true),
  };
  const liquidator = new Liquidator({ broker: sim, gate, now: () => new Date(sim.simMs), sleep: sim.sleep, log, ...(opts.moves === false ? {} : { moves }) });
  const rows = () => logs.filter((l) => l.e === "take_profit_moved").map((l) => l.d as unknown as MoveRow);
  return { sim, said, logs, gate, watch, bids, quoteCalls, liquidator, rows };
}

// A filled bracket: `stop` and `tp` as given (a normal day's 0.4 percent stop, or a load day's 2 cents).
async function hold(w: ReturnType<typeof world>, symbol: string, qty: number, price: number, stop: number, tp: number, n = 1) {
  const id = `cyrus-${D.replaceAll("-", "")}-${symbol}-${n}`;
  await w.sim.submitEntry({ symbol, qty, stopPrice: stop, takeProfitPrice: tp, referencePrice: price, clientOrderId: id });
  w.sim.fillEntry(id, price);
  return id;
}
const normal = (w: ReturnType<typeof world>, s: string, qty = 10, p = 20) => hold(w, s, qty, p, 19.92, 20.05);
const loadDay = (w: ReturnType<typeof world>, s: string, p = 5) => hold(w, s, 1, p, p - 0.02, p + 0.01);
// A bracket whose take-profit is only 2 cents above its stop: it can never be moved (withStops), so it always takes today's path. Since
// option P (Michael's item a of 2026-12-07, night) a load day's default bracket (3 cents apart) is moved at the floor, so the tests that
// needed "a position that takes today's path" use this one instead.
const twoCent = (w: ReturnType<typeof world>, s: string, p = 5) => hold(w, s, 1, p, p - 0.01, p + 0.01);

// ---- the rules ----
test("rules: one bracket's take-profit covering the whole holding qualifies; two sells, a partly filled or pending take-profit, or a short count do not", () => {
  const tp = (over: Record<string, unknown> = {}) => order({ id: "tp-1", symbol: "AAA", side: "sell", type: "limit", orderClass: "bracket", status: "new", qty: 10, filledQty: 0, limitPrice: 20.05, groupId: "g1", ...over });
  const pos = (qty = 10, qtyAvailable: number | null = 0) => [{ symbol: "AAA", qty, qtyAvailable, marketValue: 0, avgEntryPrice: 20, unrealizedPl: 0 }];
  assert.equal(structuralCandidates(pos(), [tp()]).candidates.length, 1);
  assert.equal(structuralCandidates(pos(), [tp(), order({ id: "x", symbol: "AAA", side: "sell", status: "new", qty: 2 })]).candidates.length, 0, "another sell open");
  assert.equal(structuralCandidates(pos(), [tp({ status: "partially_filled", filledQty: 3 })]).candidates.length, 0, "partly filled");
  assert.equal(structuralCandidates(pos(), [tp({ status: "pending_cancel" })]).candidates.length, 0, "being cancelled");
  assert.equal(structuralCandidates(pos(12, 2), [tp()]).candidates.length, 0, "a second position on the symbol without its own exit");
  assert.equal(structuralCandidates(pos(), [tp({ orderClass: "" })]).candidates.length, 0, "a plain limit sell, not a bracket's");
  assert.equal(structuralCandidates(pos(), [tp()], () => null).skipped[0]!.why, "stop price unknown");
  const c = structuralCandidates(pos(), [tp()]).candidates;
  assert.equal(withStops(c, new Map()).candidates.length, 0, "no stop known: today's path");
  assert.equal(withStops(c, new Map([["tp-1", 19.92]])).candidates[0]!.stopPrice, 19.92);
});

test("rules: the selling limit is the bid less 1 cent, at least 2 cents above the stop (3 until Michael's decision A of 2026-11-19), below the take-profit, priced from the bid only with a quote at most MOVE_FRESH_QUOTE_MS old (3 s since Michael's item c of 2026-12-08, 5 s before; until option P of 2026-12-07 a quote at most 30 s old, 5 s until Michael's decision of 2026-11-19), else at the floor", optionP(() => {
  const c = [{ symbol: "AAA", qty: 1, legId: "tp", groupId: "g", oldLimit: 20.05, stopPrice: 19.95 }];
  const q = (bid: number, ageMs = 0) => new Map([["AAA", { bid, ask: bid + 0.01, atMs: 1_000_000 - ageMs }]]);
  assert.equal(pricedMoves(c, q(19.99), 1_000_000).moves[0]!.limit, 19.98, "19.98 is 3 cents above 19.95: allowed");
  assert.equal(pricedMoves(c, q(19.98), 1_000_000).moves[0]!.limit, 19.97, "19.97 is exactly 2 cents above the stop: allowed since decision A");
  // Since option P (Michael's item a of 2026-12-07, night): a bid less 1 cent under the floor is priced at the floor (the stop plus 2 cents),
  // where before it was skipped ("price within 2 cents of the stop"); a quote over MOVE_FRESH_QUOTE_MS old (3 s since Michael's item c of
  // 2026-12-08, 5 s before) is priced at the floor, where before a quote over 30 s old was skipped.
  const under = pricedMoves(c, q(19.97), 1_000_000);
  assert.deepEqual([under.moves[0]?.limit, under.moves[0]?.priceFrom, under.moves[0]?.floorWhy, under.skipped.length], [19.97, "floor", "under_floor", 0], "19.96 is 1 cent above the stop: the floor since option P (was today's path)");
  assert.equal(pricedMoves(c, q(20.06), 1_000_000).moves.length, 0, "the take-profit is already at or below the price");
  const stale = pricedMoves(c, q(19.99, 31_000), 1_000_000).moves[0];
  assert.deepEqual([stale?.limit, stale?.priceFrom, stale?.floorWhy], [19.97, "floor", "stale_quote"], "a stale quote: the floor since option P (was skipped)");
  assert.equal(pricedMoves(c, new Map(), 1_000_000).skipped[0]!.why, "no quote");
  assert.equal(pricedMoves([{ ...c[0]!, stopPrice: 19.5 }], q(20.0049), 1_000_000).moves[0]!.limit, 19.99, "rounded down to the cent");
}));

test("decision A of 2026-11-19, boundaries at real prices: exactly 2 cents above the stop qualifies and 1 cent does not; a take-profit exactly 3 cents above the stop passes the first step and 2 cents does not (no float noise either side)", optionP(() => {
  // Prices from the stack's own brackets of 2026-11-18 and 2026-11-19 (stop, then the selling limit 2 and 1 cents above it).
  for (const stop of [5.23, 6.62, 7.81, 11.25, 12.78, 13.34, 24.71, 34.39, 117.55, 159.19]) {
    const two = Math.round((stop + 0.02) * 100) / 100;
    const one = Math.round((stop + 0.01) * 100) / 100;
    const c = [{ symbol: "AAA", qty: 1, legId: "tp", groupId: "g", oldLimit: Math.round((stop + 0.08) * 100) / 100, stopPrice: stop }];
    const at = (bid: number) => pricedMoves(c, new Map([["AAA", { bid, ask: bid + 0.01, atMs: 5_000 }]]), 5_000);
    assert.equal(at(Math.round((two + 0.01) * 100) / 100).moves[0]?.limit, two, `stop ${stop}: a limit of ${two} qualifies`);
    assert.equal(at(Math.round((two + 0.01) * 100) / 100).moves[0]?.priceFrom, "bid", `stop ${stop}: the bid less 1 cent exactly at the floor is priced from the bid`);
    // Since option P (Michael's item a of 2026-12-07, night): a bid whose price would be 1 cent above the stop is priced at the floor instead.
    const low = at(Math.round((one + 0.01) * 100) / 100).moves[0];
    assert.deepEqual([low?.limit, low?.priceFrom], [two, "floor"], `stop ${stop}: a limit of ${one} is raised to the floor ${two} (was today's path)`);
    const tp3 = Math.round((stop + 0.03) * 100) / 100;
    const tp2 = Math.round((stop + 0.02) * 100) / 100;
    const cand = (oldLimit: number) => [{ symbol: "AAA", qty: 1, legId: "tp", groupId: "g", oldLimit, stopPrice: NaN }];
    assert.equal(withStops(cand(tp3), new Map([["tp", stop]])).candidates.length, 1, `stop ${stop}: a take-profit at ${tp3} (3 cents) passes the first step`);
    const sk = withStops(cand(tp2), new Map([["tp", stop]])).skipped;
    assert.deepEqual(sk.map((x) => x.why), ["take-profit within 3 cents of the stop"], `stop ${stop}: a take-profit at ${tp2} (2 cents) cannot qualify`);
  }
}));

// ---- the sell gate ----
test("sell gate: a replace adds no shares (never refused for the exits already open), but names no more than the shares held and only a sell of that symbol", async () => {
  const w = world();
  await normal(w, "AAA", 10);
  const tpId = w.sim.orders[0]!.legs.find((l) => l.type === "limit")!.id;
  assert.equal((await w.gate.replace({ orderId: tpId, symbol: "AAA", qty: 11, limitPrice: 19.99, reason: "test" })).status, "refused", "more than held");
  const r0 = await w.gate.replace({ orderId: w.sim.orders[0]!.id, symbol: "AAA", qty: 10, limitPrice: 19.99, reason: "test" });
  assert.ok(r0.status === "error" && r0.httpStatus === 404, "an order the open list does not show (the filled entry, like a held stop) is not refused by the gate for that alone; Alpaca answers");
  const w2 = world();
  await normal(w2, "BBB", 10);
  const tp2 = w2.sim.orders[0]!.legs.find((l) => l.type === "limit")!.id;
  const r = await w2.gate.replace({ orderId: tp2, symbol: "BBB", qty: 10, limitPrice: 19.99, reason: "test" });
  assert.equal(r.status, "sent");
  assert.equal(w2.said.length, 0, "no short-sale alert: a replace is not a new sell");
  const w3 = world();
  await normal(w3, "CCC", 10);
  w3.sim.refuseReplaceIf = () => 503;
  const r3 = await w3.gate.replace({ orderId: w3.sim.orders[0]!.legs.find((l) => l.type === "limit")!.id, symbol: "CCC", qty: 10, limitPrice: 19.99, reason: "test" });
  assert.ok(r3.status === "error" && r3.unclear, "a 5xx is unclear: the replace may have happened");
  w3.sim.refuseReplaceIf = () => 422;
  const r4 = await w3.gate.replace({ orderId: w3.sim.orders[0]!.legs.find((l) => l.type === "limit")!.id, symbol: "CCC", qty: 10, limitPrice: 19.99, reason: "test" });
  assert.ok(r4.status === "error" && !r4.unclear && r4.httpStatus === 422, "a 422 is a definite refusal");
});

// ---- the sale ----
test("a load day's brackets (1 cent up, 2 down) at a bid below the take-profit: one quote read (decision A of 2026-11-19), and since option P of 2026-12-07 each is moved at the floor (its take-profit less 1 cent); without moves, today's market sales", async () => {
  const run = async (moves: boolean) => {
    const w = world({ moves });
    await loadDay(w, "AAA");
    await loadDay(w, "BBB", 7);
    const t0 = w.sim.simMs;
    const r = await w.liquidator.flatten({ reason: "mid-day close-out", tradeDate: D });
    w.sim.advance(3_000);
    return { sells: w.sim.sellLog.map((s) => `${s.symbol}@${s.at - t0}`), flat: r.flat, replaces: w.sim.replaceLog.map((x) => x.change.limitPrice), rows: w.rows().map((x) => [x.symbol, x.priceFrom, x.floorWhy, x.limit]), quotes: w.quoteCalls.length };
  };
  const off = await run(false);
  const on = await run(true);
  assert.deepEqual([off.replaces, off.sells.length, off.quotes, off.flat], [[], 2, 0, true], "without moves: two market sales, no quote read");
  // Before option P these were skipped ("price within 2 cents of the stop") and sold at market exactly as without moves.
  assert.deepEqual(on.replaces, [5, 7], "each moved to the stop plus 2 cents (its take-profit less 1 cent)");
  assert.deepEqual(on.rows, [["AAA", "floor", "under_floor", 5], ["BBB", "floor", "under_floor", 7]]);
  assert.deepEqual([on.sells.length, on.flat, on.quotes], [0, true, 1], "both sold by their moves at the simulator's price; one quote read for both");
});

test("decision A of 2026-11-19: a load bracket (1 cent up, 2 down) whose bid is at its take-profit moves to the take-profit less 1 cent (the stop plus 2 cents), and fills", async () => {
  const w = world();
  await loadDay(w, "AAA"); // entry 5.00, take-profit 5.01, stop 4.98
  w.bids.set("AAA", 5.01);
  const r = await w.liquidator.flatten({ reason: "mid-day close-out", tradeDate: D });
  w.sim.advance(3_000);
  assert.deepEqual(w.sim.replaceLog.map((x) => x.change.limitPrice), [5]);
  assert.equal(w.sim.heldQty("AAA"), 0);
  assert.equal(w.sim.sellLog.length, 0, "sold by its move, no market sale");
  assert.equal(w.sim.oversellAttempts, 0);
  assert.equal(r.flat, true);
  assert.equal(w.rows()[0]!.limit, 5);
});

test("decision A of 2026-11-19: a replace Alpaca refuses at exactly 2 cents above the stop is stored with its answer, the shares are sold by today's path, and the next move still goes out", async () => {
  const w = world();
  await normal(w, "AAA", 10); // stop 19.92, take-profit 20.05
  await normal(w, "BBB", 10, 20);
  w.bids.set("AAA", 19.95); // limit 19.94: exactly 2 cents above the stop
  w.bids.set("BBB", 20.0);
  const aaaTp = w.sim.orders.find((o) => o.symbol === "AAA")!.legs.find((l) => l.type === "limit")!.id;
  w.sim.refuseReplaceIf = (id) => (id === aaaTp ? 422 : null);
  const r = await w.liquidator.flatten({ reason: "close-out", tradeDate: D });
  w.sim.advance(5_000);
  const rows = w.rows();
  const a = rows.find((x) => x.symbol === "AAA")!;
  const b = rows.find((x) => x.symbol === "BBB")!;
  assert.equal(a.limit, 19.94);
  assert.equal(a.accepted, false);
  assert.equal(a.httpStatus, 422);
  assert.ok(a.answer && a.answer.length > 0, "Alpaca's answer stored");
  assert.equal(b.accepted, true, "a definite refusal does not stop the next move");
  assert.equal(w.sim.heldQty("AAA"), 0, "AAA sold by today's path");
  assert.equal(w.sim.heldQty("BBB"), 0);
  assert.deepEqual(w.sim.sellLog.map((x) => x.symbol), ["AAA"], "only the refused one sold at market");
  assert.equal(a.fallbackSoldQty, 10);
  assert.equal(w.sim.oversellAttempts, 0);
  assert.equal(r.flat, true);
});

test("one qualifying position is sold by its moved take-profit (Alpaca cancels the stop); the others take today's path after the wait; one row stored", async () => {
  const w = world();
  await normal(w, "AAA", 10);
  await twoCent(w, "BBB"); // a position that takes today's path (option P moves a load bracket)
  const t0 = w.sim.simMs;
  const r = await w.liquidator.flatten({ reason: "mid-day close-out", tradeDate: D });
  w.sim.advance(3_000);
  assert.equal(w.sim.replaceLog.length, 1);
  assert.deepEqual(w.sim.sellLog.map((s) => s.symbol), ["BBB"], "no market sell for the moved position");
  assert.ok(w.sim.sellLog[0]!.at - t0 <= MOVE_FILL_WAIT_MS + 1_500, "the other position's sale started after the wait (moves first)");
  assert.equal(w.sim.heldQty("AAA"), 0);
  assert.equal(w.sim.oversellAttempts, 0);
  assert.deepEqual(r.moved, { sent: 1, accepted: 1, filledInWait: 1 });
  const [row] = w.rows();
  assert.ok(row);
  // Since P-all (Michael's item 1 of 2026-12-08): the floor, the stop plus 2 cents (19.94; option P gave the bid less 1 cent, 19.99).
  assert.deepEqual([row.symbol, row.accepted, row.fallback, row.stopCancelledByAlpaca, row.timeToFillMs, row.limit, row.priceFrom, row.floorWhy], ["AAA", true, false, true, 600, 19.94, "floor", "fresh_bid"]);
  assert.equal(w.said.length, 0, "no alert");
});

test("a moved take-profit that does not fill within the fill wait falls back: today's cancel and a market sale, the row says so", optionP(async () => {
  const w = world();
  await normal(w, "AAA", 10);
  w.sim.setPrice("AAA", 19.97); // the quote said 20.00, the price has moved below the limit 19.99
  w.bids.set("AAA", 20);
  const t0 = w.sim.simMs;
  await w.liquidator.flatten({ reason: "close-out", tradeDate: D });
  w.sim.advance(3_000);
  assert.equal(w.sim.replaceLog.length, 1);
  assert.equal(w.sim.sellLog.length, 1, "sold at market");
  assert.ok(w.sim.sellLog[0]!.at - t0 >= MOVE_FILL_WAIT_MS, "only after the fill wait");
  assert.equal(w.sim.heldQty("AAA"), 0);
  assert.equal(w.sim.oversellAttempts, 0);
  const [row] = w.rows();
  assert.deepEqual([row!.accepted, row!.fallback, row!.stopCancelledByAlpaca, row!.timeToFillMs], [true, true, false, null]);
}));

// The same fallback under P-all (Michael's item 1 of 2026-12-08): the move asks the floor (19.94), so it rests only when the price has fallen
// below the floor (19.93, still above the stop 19.92).
test("P-all: a move at the floor that does not fill within the fill wait (the price fell to 19.93, under the floor 19.94) falls back: today's cancel and a market sale, the row says so", async () => {
  const w = world();
  await normal(w, "AAA", 10);
  w.sim.setPrice("AAA", 19.93);
  w.bids.set("AAA", 20);
  const t0 = w.sim.simMs;
  await w.liquidator.flatten({ reason: "close-out", tradeDate: D });
  w.sim.advance(3_000);
  assert.deepEqual(w.sim.replaceLog.map((x) => x.change.limitPrice), [19.94]);
  assert.equal(w.sim.sellLog.length, 1, "sold at market");
  assert.ok(w.sim.sellLog[0]!.at - t0 >= MOVE_FILL_WAIT_MS, "only after the fill wait");
  assert.equal(w.sim.heldQty("AAA"), 0);
  assert.equal(w.sim.oversellAttempts, 0);
  const [row] = w.rows();
  assert.deepEqual([row!.accepted, row!.fallback, row!.stopCancelledByAlpaca, row!.timeToFillMs, row!.fallbackSoldQty, row!.priceFrom], [true, true, false, null, 10, "floor"]);
});

test("a refused replace (422) and an unclear one (503) go to today's path at once, with Alpaca's answer stored", async () => {
  for (const status of [422, 503]) {
    const w = world();
    await normal(w, "AAA", 10);
    w.sim.refuseReplaceIf = () => status;
    const t0 = w.sim.simMs;
    await w.liquidator.flatten({ reason: "flatten command", tradeDate: D });
    w.sim.advance(3_000);
    assert.equal(w.sim.heldQty("AAA"), 0);
    assert.equal(w.sim.sellLog.length, 1);
    assert.ok(w.sim.sellLog[0]!.at - t0 < MOVE_FILL_WAIT_MS, "no fill wait for a refusal");
    const [row] = w.rows();
    assert.equal(row!.accepted, false);
    assert.equal(row!.httpStatus, status);
    assert.ok(status === 503 ? row!.answer!.startsWith("unclear") : !row!.answer!.startsWith("unclear"));
  }
});

test("the moved take-profit fills while today's cancel is landing (a pending cancel can still fill): no second sale, no short, no false alert", async () => {
  const w = world();
  await normal(w, "AAA", 10);
  w.sim.replaceFillDelayMs = 3_100; // fills just after the fallback began (the fill wait is 3 s since Michael's item 2 of 2026-12-08, evening; 2,100 under 2 s)
  await w.liquidator.flatten({ reason: "close-out", tradeDate: D });
  w.sim.advance(3_000);
  assert.equal(w.sim.heldQty("AAA"), 0);
  assert.equal(w.sim.sellLog.length, 0, "the shares were gone by the time today's path looked");
  assert.equal(w.sim.oversellAttempts, 0);
  assert.equal(w.said.length, 0);
  assert.equal(w.rows()[0]!.fallback, true, "still held at the first read after the wait: today's path ran; its late fill is recorded");
  assert.equal(w.rows()[0]!.timeToFillMs, 3_100);
  assert.equal(w.rows()[0]!.stopCancelledByAlpaca, null, "the fill came after today's cancel was sent: who cancelled the stop is not known");
});

test("a close-out's retry of named symbols moves too; its fallback's single cancels reach the new take-profit (whatever its id) and free the shares", async () => {
  const w = world();
  await normal(w, "AAA", 10);
  await hold(w, "ZZZ", 5, 30, 29.88, 30.08);
  w.sim.setPrice("AAA", 19.97);
  w.bids.set("AAA", 20);
  await w.liquidator.flatten({ reason: "mid-day close-out", tradeDate: D, only: ["AAA"], maxRounds: 1 });
  w.sim.advance(3_000);
  assert.equal(w.sim.heldQty("AAA"), 0, "sold after the fallback");
  assert.equal(w.sim.heldQty("ZZZ"), 5, "a symbol not named is left alone");
  assert.equal(w.sim.replaceLog.filter((r) => r.change.limitPrice !== undefined).length, 1, "only the named symbol was moved");
});

test("the daily loss stop's one-round sale: the moves, then today's round for the rest in the same single round", async () => {
  const w = world();
  await normal(w, "AAA", 10);
  await twoCent(w, "BBB"); // a position that takes today's path (option P moves a load bracket)
  await w.liquidator.flatten({ reason: "daily loss stop", tradeDate: D, maxRounds: 1, priority: true });
  w.sim.advance(3_000);
  assert.equal(w.sim.heldQty("AAA"), 0);
  assert.equal(w.sim.heldQty("BBB"), 0);
  assert.deepEqual(w.sim.sellLog.map((s) => s.symbol), ["BBB"]);
});

test("one entry's own sale never moves; the switch off, or no room in the shared budget, means today's path", async () => {
  const own = world();
  await normal(own, "AAA", 10);
  await own.liquidator.flatten({ reason: "missing exit", tradeDate: D, only: ["AAA"], ownEntryOnly: { maxQty: { AAA: 10 } }, maxRounds: 1 });
  assert.equal(own.sim.replaceLog.length, 0);
  MOVED_TAKE_PROFIT.on = false;
  try {
    const off = world();
    await normal(off, "AAA", 10);
    await off.liquidator.flatten({ reason: "close-out", tradeDate: D });
    assert.equal(off.sim.replaceLog.length, 0);
    assert.equal(off.quoteCalls.length, 0);
  } finally {
    MOVED_TAKE_PROFIT.on = true;
  }
  const full = world({ room: () => false });
  await normal(full, "AAA", 10);
  await full.liquidator.flatten({ reason: "close-out", tradeDate: D });
  assert.equal(full.sim.replaceLog.length, 0);
  assert.ok(full.logs.some((l) => l.e === "move_phase_no_room"));
  full.sim.advance(3_000);
  assert.equal(full.sim.heldQty("AAA"), 0, "sold by today's path");
});

// ---- the live updates' tally ----
test("the live updates never count a replaced leg twice: the replacement's count includes the old order's, which is dropped", async () => {
  const store = new MemoryStore();
  const dropped: string[] = [];
  const t = Date.parse("2026-11-18T16:00:00.000Z");
  const watch = new MoveWatch(() => t);
  const h = new OrderUpdateHandler({ getOrder: (id) => store.getOrder(id), closeOrder: (id, p) => store.updateOrder(id, p), dropPosition: (s) => void dropped.push(s), now: () => t, replacedOf: (o) => watch.replacedOf(o) });
  await store.insertOrder({ clientOrderId: "cyrus-20261118-AAA-1", tradeDate: "2026-11-18", symbol: "AAA", qty: 3, referencePrice: 20, stopPrice: 19.92, takeProfitPrice: 20.05, status: "submitted", alpacaOrderId: null, filledQty: null, filledAvgPrice: null, note: null, createdAt: "2026-11-18T15:59:00.000Z" });
  const up = (o: Record<string, unknown>, event = "fill"): TradeUpdate => ({ event, order: order({ symbol: "AAA", ...o }), positionQty: null, atMs: t });
  await h.handle(up({ clientOrderId: "cyrus-20261118-AAA-1", side: "buy", status: "filled", qty: 3, filledQty: 3, filledAvgPrice: 20, groupId: "g" }));
  await h.handle(up({ id: "old-tp", side: "sell", type: "limit", status: "partially_filled", qty: 3, filledQty: 1, groupId: "g" }, "partial_fill"));
  // the stack replaced old-tp; the replacement has filled 1 more, so it reports 2 (cumulative), without a `replaces` field in the update
  watch.expect("g", "old-tp", 3); // expected before the send; the update arrives before the answer named the new id
  await h.handle(up({ id: "new-tp", side: "sell", type: "limit", status: "partially_filled", qty: 3, filledQty: 2, groupId: "g" }, "partial_fill"));
  assert.deepEqual(dropped, [], "2 of 3 sold, not 1 + 2 = 3: still held");
  await h.handle(up({ id: "new-tp", side: "sell", type: "limit", status: "filled", qty: 3, filledQty: 3, groupId: "g" }));
  assert.deepEqual(dropped, ["AAA"], "all 3 sold");
  // the same through Alpaca's own `replaces` field
  const h2dropped: string[] = [];
  const h2 = new OrderUpdateHandler({ getOrder: (id) => store.getOrder(id), closeOrder: async () => undefined, dropPosition: (s) => void h2dropped.push(s), now: () => t });
  await h2.handle(up({ clientOrderId: "cyrus-20261118-AAA-1", side: "buy", status: "filled", qty: 3, filledQty: 3, filledAvgPrice: 20, groupId: "g2" }));
  await h2.handle(up({ id: "o2", side: "sell", type: "limit", status: "partially_filled", qty: 3, filledQty: 1, groupId: "g2" }, "partial_fill"));
  await h2.handle(up({ id: "n2", side: "sell", type: "limit", status: "partially_filled", qty: 3, filledQty: 2, groupId: "g2", replaces: "o2" }, "partial_fill"));
  assert.deepEqual(h2dropped, []);
});

// ---- the summary ----
test("the summary never counts a replaced leg twice: an order a replacement replaced (if a listing or lookup returns it) is left out", async () => {
  const { computeDay, partLines, replacedIds } = await import("../src/summary.ts");
  const entry = order({ id: "e1", clientOrderId: "cyrus-20261118-AAA-1", symbol: "AAA", side: "buy", status: "filled", qty: 3, filledQty: 3, filledAvgPrice: 20, filledAt: "2026-11-18T16:00:00Z", orderClass: "bracket", legs: [
    order({ id: "new-tp", clientOrderId: "cyrus-m-20261118-AAA-x", symbol: "AAA", side: "sell", type: "limit", status: "filled", qty: 3, filledQty: 3, filledAvgPrice: 20.1, filledAt: "2026-11-18T16:00:05Z", replaces: "old-tp" }),
    order({ id: "sl", symbol: "AAA", side: "sell", type: "stop", status: "canceled", qty: 3, filledQty: 0 }),
  ] });
  // the old take-profit had filled 1 share before the replace; the fills check fetched it by its id, as a top-level order
  const old = order({ id: "old-tp", symbol: "AAA", side: "sell", type: "limit", status: "replaced", qty: 3, filledQty: 1, filledAvgPrice: 20.1, filledAt: "2026-11-18T16:00:02Z" });
  assert.deepEqual([...replacedIds([entry, old])], ["old-tp"]);
  const day = computeDay([entry, old]);
  assert.equal(day.symbols[0]!.sold, 3, "3 sold, not 4");
  assert.ok(Math.abs(day.realized - 0.3) < 1e-9);
  assert.equal(day.unmatchedSellShares, 0);
  const rows = [{ clientOrderId: "cyrus-20261118-AAA-1", tradeDate: "2026-11-18", symbol: "AAA", qty: 3, referencePrice: 20, stopPrice: 19.92, status: "filled" as const, alpacaOrderId: "e1", filledQty: 3, filledAvgPrice: 20, note: null, createdAt: "2026-11-18T15:59:59Z", acceptMs: 50 }];
  assert.ok(partLines("Day", rows as never, [entry, old])[0]!.includes("Closed by take-profit 0, by stop 0 (+0.00 on those), closed later or still open 1"), "a close-out sale by a moved take-profit counts as closed later, like any close-out exit, not as a take-profit close");
});

test("the request math: a sale with moves costs today's trading requests plus 2 (round 1's fresh reads after the moves); each replace stands in for a sale", async () => {
  const run = async (moves: boolean) => {
    const w = world({ moves });
    await normal(w, "AAA", 10);
    await hold(w, "BBB", 4, 30, 29.88, 30.08);
    await twoCent(w, "CCC"); // a position that takes today's path (option P moves a load bracket)
    const b0 = w.sim.bucketTimes.length;
    await w.liquidator.flatten({ reason: "close-out", tradeDate: D, returnWhenOnlyOwnSells: true });
    w.sim.advance(3_000);
    return { trading: w.sim.bucketTimes.length - b0, replaces: w.sim.replaceLog.length, sells: w.sim.sellLog.length, flat: w.sim.heldQty("AAA") + w.sim.heldQty("BBB") + w.sim.heldQty("CCC") === 0 };
  };
  const off = await run(false);
  const on = await run(true);
  assert.deepEqual([off.replaces, off.sells, off.flat], [0, 3, true]);
  assert.deepEqual([on.replaces, on.sells, on.flat], [2, 1, true]);
  // Paging fix (Michael's paging rule of 2026-12-15): round 1's fresh reads after the moves are positions (1) and the open orders read to
  // their end (2 pages: the orders and the page that brings nothing new), so plus 3 (plus 2 when written, one page).
  assert.equal(on.trading, off.trading + 3, `with moves ${on.trading}, today ${off.trading}`);
});

// ---- through the worker (live updates connected, quotes wired, the order sync's copies, the close-out) ----
test("in the worker: the 2:55 close-out moves a qualifying take-profit (stop from the sync's copy), the live updates end the wait, one row is logged, every replace is tagged", async () => {
  const { rig, settle, z } = await import("./rig.ts");
  const { clientOrderIdFor } = await import("../src/gate.ts");
  const { routineSafetyCalls } = await import("./tag-audit.ts");
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  sim.openShape20261118 = true;
  sim.replaceAnswerMs = 60;
  const auditBefore = routineSafetyCalls.length;
  const events: Array<{ e: string; d: Record<string, unknown> }> = [];
  const quoted: string[][] = [];
  const r = rig<SimBroker>({ broker: sim, sleep: sim.sleep, simClock: sim, midday: false, orderStream: true, log: (_l, e, d) => void events.push({ e, d: d ?? {} }), latestQuotes: async (symbols) => (quoted.push(symbols), new Map(symbols.map((s) => [s, { bid: sim.prices.get(s)!, ask: sim.prices.get(s)! + 0.01, atMs: sim.simMs }]))) });
  sim.onOrderEvent = (event, o, atMs) => void r.orderUpdate({ event, order: o, positionQty: null, atMs });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("approve", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("14:25:00");
  await r.at("14:30:05");
  const id = clientOrderIdFor(D, "AAA", 1);
  await sim.submitEntry({ symbol: "AAA", qty: 10, stopPrice: 19.92, takeProfitPrice: 20.05, referencePrice: 20, clientOrderId: id });
  sim.fillEntry(id, 20);
  // The stored row's stop differs on purpose (19.90): the stop must come from the order sync's copy of the bracket (19.92, as Alpaca holds it).
  await r.store.insertOrder({ clientOrderId: id, tradeDate: D, symbol: "AAA", qty: 10, referencePrice: 20, stopPrice: 19.9, takeProfitPrice: 20.05, status: "filled", alpacaOrderId: sim.orders[0]!.id, filledQty: 10, filledAvgPrice: 20, note: null, createdAt: new Date(sim.simMs - 1000).toISOString() });
  await r.at("20:54:30");
  await r.at("20:55:00");
  for (let i = 0; i < 400 && !(await r.store.getDay(D))!.phases.closeout; i++) await settle();
  assert.equal(sim.heldQty("AAA"), 0, "flat");
  assert.equal(sim.replaceLog.length, 1, "the take-profit was moved");
  assert.equal(sim.sellLog.length, 0, "no market sale");
  assert.equal(quoted.length, 1);
  const rowsLogged = events.filter((x) => x.e === "take_profit_moved");
  assert.equal(rowsLogged.length, 1, "exactly one row");
  const row = rowsLogged[0]!.d as unknown as MoveRow;
  assert.equal(row.liveUpdates, true);
  // Since P-all (Michael's item 1 of 2026-12-08): the floor against the sync's stop (19.94; option P gave the bid less 1 cent, 19.99).
  assert.deepEqual([row.accepted, row.fallback, row.stopCancelledByAlpaca, row.limit, row.stopPrice], [true, false, true, 19.94, 19.92]);
  assert.ok(row.clientId?.startsWith("cyrus-m-"), "the stack's own client id");
  assert.equal(routineSafetyCalls.slice(auditBefore).filter((c) => c.fn === "replaceOrder").length, 0, "no replace sent outside a request scope (the shared budget counts it)");
  void z;
});

test("a fill that arrives before the replace's answer is caught (the move is expected before the send): no fill wait, no fallback", async () => {
  const w = world();
  await normal(w, "AAA", 10);
  await twoCent(w, "BBB"); // a position that takes today's path (option P moves a load bracket)
  w.sim.replaceFillDelayMs = 100;
  w.sim.replaceAnswerMs = 240; // the fill (0.1 s) comes before the answer (0.24 s)
  const t0 = w.sim.simMs;
  await w.liquidator.flatten({ reason: "close-out", tradeDate: D });
  assert.equal(w.rows()[0]!.fallback, false);
  assert.equal(w.rows()[0]!.timeToFillMs, 100);
  assert.ok(w.sim.sellLog[0]!.at - t0 < 1_000, `the other sale did not wait for the fill wait (${w.sim.sellLog[0]!.at - t0} ms)`);
});

test("a replace with no answer within its 2 s limit is unclear: no further replace, the fallback cancels whatever happened, and the row says what the updates saw", async () => {
  const w = world();
  await normal(w, "AAA", 10);
  await hold(w, "CCC", 5, 30, 29.88, 30.08);
  w.sim.replaceAnswerMs = 2_500; // past MOVE_REPLACE_TIMEOUT_MS; the replace happened at Alpaca all the same
  w.sim.replaceFillDelayMs = 5_000; // and its selling limit does not fill before today's path cancels it
  w.sim.setPrice("AAA", 19.995);
  await w.liquidator.flatten({ reason: "close-out", tradeDate: D });
  w.sim.advance(3_000);
  // Since option A (Michael's item a of 2026-12-07, night) both replaces are started together, before the unclear answer comes (the
  // simulator answers in turn, so its clock shows the second 2 s later); no NEW one after it is tested in closeout-pa-2026-12-07.test.ts.
  assert.equal(w.sim.replaceLog.length, 2, "both were in flight before the unclear answer");
  assert.equal(w.sim.heldQty("AAA") + w.sim.heldQty("CCC"), 0, "both sold by today's path");
  assert.equal(w.sim.oversellAttempts, 0);
  const row = w.rows().find((x) => x.symbol === "AAA")!;
  assert.ok(row.answer?.startsWith("unclear"));
  assert.ok(row.newId, "the new id seen in the live updates is recorded");
});

test("a burst of live updates during the wait does not end it early: the count backstop is far above the updates a sale's moves make", async () => {
  const sim = new SimBroker(Date.UTC(2026, 10, 2, 20, 50));
  sim.openShape20261118 = true;
  const watch = new MoveWatch(() => sim.simMs);
  sim.onOrderEvent = (event, o, atMs) => watch.onUpdate({ event, order: o, positionQty: null, atMs });
  const gate = new SellGate({ broker: sim, say: async () => true, nowMs: () => sim.simMs });
  let wakes = 0;
  // An update for these symbols every 50 ms, so 60 updates in the whole 3 s wait. The cap (moveWaitCap) allows 620 turns for one move since
  // Michael's answer of 2026-12-08 (evening); before it the cap was 40 + 20 per move, also 60 turns for one move.
  const waitEvent = async (_s: ReadonlySet<string>, ms: number) => { const step = Math.min(ms, 50); sim.advance(step); wakes++; return step < ms; };
  const quotes = async (symbols: string[]) => new Map(symbols.map((s) => [s, { bid: sim.prices.get(s)!, ask: sim.prices.get(s)! + 0.01, atMs: sim.simMs }]));
  const stopsFor = async (legs: Array<{ legId: string; groupId: string }>) => new Map(legs.map((l) => [l.legId, sim.orders.find((o) => o.groupId === l.groupId)!.legs.find((x) => x.type === "stop")!.stopPrice!]));
  const liquidator = new Liquidator({ broker: sim, gate, now: () => new Date(sim.simMs), sleep: sim.sleep, waitEvent, moves: { quotes, stopsFor, watch } });
  const id = "cyrus-20261102-AAA-1";
  await sim.submitEntry({ symbol: "AAA", qty: 10, stopPrice: 19.92, takeProfitPrice: 20.05, referencePrice: 20, clientOrderId: id });
  sim.fillEntry(id, 20);
  sim.replaceFillDelayMs = 1_600;
  await liquidator.flatten({ reason: "close-out", tradeDate: D });
  assert.equal(sim.sellLog.length, 0, "the move filled at 1.6 s; it was not cancelled by an early end of the wait");
  assert.equal(sim.heldQty("AAA"), 0);
  assert.ok(wakes <= moveWaitCap(1, false), `bounded (${wakes} waits)`);
});


// ---- group 2, round 1: the row never stores "no" for "not known"; moved shares are counted as sold whatever the live updates saw ----
test("live updates not connected: a move that sold the shares is judged by the next read of positions (fallback false, counted as sold), its stop verdict and fill time unknown", async () => {
  const w = world();
  w.sim.onOrderEvent = null; // the live updates are not connected
  await normal(w, "AAA", 10);
  const r = await w.liquidator.flatten({ reason: "daily loss stop", tradeDate: D, maxRounds: 1, priority: true });
  assert.equal(w.sim.heldQty("AAA"), 0);
  assert.equal(w.sim.sellLog.length, 0);
  assert.deepEqual(r.sold, [{ symbol: "AAA", qty: 10 }], "counted as sold (the loss stop's message then says it sold everything)");
  const row = w.rows()[0]!;
  assert.deepEqual([row.accepted, row.fallback, row.stopCancelledByAlpaca, row.timeToFillMs], [true, false, null, null]);
});

test("an unclear replace that happened and filled within the wait: fallback false, counted as sold, no market sale", async () => {
  const w = world();
  await normal(w, "AAA", 10);
  w.sim.replaceAnswerMs = 2_500; // no answer within the 2 s limit
  w.sim.replaceFillDelayMs = 300; // but it happened, and filled at 0.3 s
  const r = await w.liquidator.flatten({ reason: "daily loss stop", tradeDate: D, maxRounds: 1, priority: true });
  assert.equal(w.sim.heldQty("AAA"), 0);
  assert.equal(w.sim.sellLog.length, 0);
  assert.deepEqual(r.sold, [{ symbol: "AAA", qty: 10 }]);
  const row = w.rows()[0]!;
  assert.ok(row.answer!.startsWith("unclear"));
  assert.deepEqual([row.accepted, row.fallback, row.stopCancelledByAlpaca, row.timeToFillMs], [false, false, true, 300]);
});

test("the stop-price lookup has one time limit: a hung lookup (a slow database) gives today's path at once, no replace", async () => {
  const w = world();
  await normal(w, "AAA", 10);
  (w.liquidator as any).d.moves.stopsFor = () => new Promise(() => undefined); // never answers
  const realStart = Date.now();
  await w.liquidator.flatten({ reason: "close-out", tradeDate: D });
  assert.ok(Date.now() - realStart < 2_000, "the sale did not wait on the hung lookup");
  assert.equal(w.sim.replaceLog.length, 0);
  assert.ok(w.logs.some((l) => l.e === "move_phase_skipped" && String(l.d.why).includes("300 ms")));
  w.sim.advance(3_000);
  assert.equal(w.sim.heldQty("AAA"), 0, "sold by today's path");
});

test("bounds: no further replace after a rate-limit answer; at most 30 replaces in one sale; an error inside the phase falls to today's path", async () => {
  // Since option A (Michael's item a of 2026-12-07, night): the first MOVE_PARALLEL (4) replaces go out together; after the 429 no new one.
  const w = world();
  const six = ["AAA", "BBB", "CCC", "DDD", "EEE", "FFF"];
  for (const [i, s] of six.entries()) await hold(w, s, 4, 30, 29.88, 30.08, i + 1);
  w.sim.refuseReplaceIf = () => 429;
  await w.liquidator.flatten({ reason: "close-out", tradeDate: D });
  w.sim.advance(3_000);
  assert.equal(w.rows().length, 4, "the four in flight together were tried, then none after the 429");
  const skipped = w.logs.find((l) => l.e === "move_phase_skips")!.d.skipped as Array<{ symbol: string; why: string }>;
  assert.deepEqual(skipped.map((s) => [s.symbol, s.why]), [["EEE", "no further move after a rate-limit answer"], ["FFF", "no further move after a rate-limit answer"]]);
  assert.equal(six.reduce((n, s) => n + w.sim.heldQty(s), 0), 0);
  const many = world();
  for (let i = 0; i < 32; i++) await hold(many, `S${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`, 1, 20, 19.92, 20.05, i + 1);
  await many.liquidator.flatten({ reason: "close-out", tradeDate: D });
  assert.equal(many.sim.replaceLog.length, 30, "the cap");
  many.sim.advance(5_000);
  assert.equal(many.sim.positionsCount(), 0, "the rest sold by today's path");
  const boom = world();
  await normal(boom, "AAA", 10);
  (boom.liquidator as any).d.moves.watch.expect = () => { throw new Error("test fault"); };
  await boom.liquidator.flatten({ reason: "close-out", tradeDate: D });
  boom.sim.advance(3_000);
  assert.ok(boom.logs.some((l) => l.e === "move_phase_failed"));
  assert.equal(boom.sim.heldQty("AAA"), 0, "today's path still ran");
});

test("the trade digest does not count a moved take-profit's fill as a take-profit (it is the close-out's sale)", async () => {
  const { rig, z } = await import("./rig.ts");
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  const r = rig<SimBroker>({ broker: sim, sleep: sim.sleep, simClock: sim, orderStream: true });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("approve", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("14:25:00");
  sim.advanceTo(z("15:00:00").getTime());
  await r.at("15:00:00");
  const counts = () => Object.fromEntries((r.worker as any).digest.counts as Map<string, number>) as Record<string, number>;
  const before = counts();
  await r.orderUpdate({ event: "fill", order: order({ id: "m-1", clientOrderId: "cyrus-m-20261102-QXO-abc", symbol: "QXO", side: "sell", type: "limit", status: "filled", qty: 10, filledQty: 10, groupId: "g1", replaces: "tp-1" }), positionQty: 0, atMs: null });
  await r.orderUpdate({ event: "fill", order: order({ id: "tp-9", clientOrderId: "x", symbol: "SOFI", side: "sell", type: "limit", status: "filled", qty: 10, filledQty: 10, groupId: "g9" }), positionQty: 0, atMs: null });
  const after = counts();
  assert.equal((after.take_profit ?? 0) - (before.take_profit ?? 0), 1, "only the real take-profit");
});

test("the summary's fills check knows a replaced order (no lookup for it): its fills are inside the replacement's", async () => {
  const { knownOrderIds } = await import("../src/summary.ts");
  const entry = order({ id: "e1", side: "buy", status: "filled", legs: [order({ id: "new-tp", side: "sell", type: "limit", replaces: "old-tp" }), order({ id: "sl", side: "sell", type: "stop" })] });
  assert.deepEqual([...knownOrderIds([entry])].sort(), ["e1", "new-tp", "old-tp", "sl"]);
});

// ---- group 2, round 2 ----
test("stop verdict: a partly filled move whose stop Alpaca cancelled before today's cancels is 'yes'; the stop filling instead is 'not known'; 'no' only with nothing filled after today's cancels", async () => {
  const { stopVerdict } = await import("../src/moved-take-profit.ts");
  let now = 0;
  const watch = new MoveWatch(() => now);
  const up = (event: string, o: Record<string, unknown>): TradeUpdate => ({ event, order: order({ symbol: "AAA", groupId: "g", ...o }), positionQty: null, atMs: now });
  watch.expect("g", "old", 10);
  now = 1_400;
  watch.onUpdate(up("partial_fill", { id: "new", side: "sell", type: "limit", status: "partially_filled", qty: 10, filledQty: 4 }));
  now = 1_402;
  watch.onUpdate(up("canceled", { id: "sl", side: "sell", type: "stop", stopPrice: 19.92, status: "canceled", qty: 10 }));
  now = 3_100;
  watch.onUpdate(up("canceled", { id: "new", side: "sell", type: "limit", status: "canceled", qty: 10, filledQty: 4 }));
  assert.equal(stopVerdict(watch.seen("g"), 3_000), true, "partly filled at 1.4 s, the stop cancelled at 1.402 s, today's first cancel at 3.0 s");
  assert.equal(watch.seen("g").filledQty, 4);
  // the stop filled during the wait and Alpaca cancelled the moved take-profit (nothing filled on it)
  const w2 = new MoveWatch(() => now);
  w2.expect("g", "old", 10);
  now = 1_000;
  w2.onUpdate(up("canceled", { id: "new", side: "sell", type: "limit", status: "canceled", qty: 10, filledQty: 0 }));
  assert.equal(stopVerdict(w2.seen("g"), 3_000), null, "cancelled before today's cancels: not by today's path");
  assert.equal(w2.seen("g").filledQty, null, "no fill heard: not known, not 0");
  // nothing filled, cancelled after today's cancels: today's path cancelled the bracket
  const w3 = new MoveWatch(() => now);
  w3.expect("g", "old", 10);
  now = 3_200;
  w3.onUpdate(up("canceled", { id: "new", side: "sell", type: "limit", status: "canceled", qty: 10, filledQty: 0 }));
  assert.equal(stopVerdict(w3.seen("g"), 3_000), false);
});

test("an error after a replace went out still judges that move by the next read (counted as sold), and moves never sent are marked as today's path", async () => {
  const w = world();
  await normal(w, "AAA", 10);
  await hold(w, "BBB", 4, 30, 29.88, 30.08);
  let calls = 0;
  (w.liquidator as any).d.moves.room = () => { if (++calls === 2) throw new Error("test fault"); return true; };
  const r = await w.liquidator.flatten({ reason: "daily loss stop", tradeDate: D, maxRounds: 1, priority: true });
  w.sim.advance(3_000);
  assert.ok(w.logs.some((l) => l.e === "move_phase_failed"));
  const aaa = w.rows().find((x) => x.symbol === "AAA")!;
  assert.equal(aaa.accepted, true);
  assert.notEqual(aaa.fallback, null, "judged by the next read");
  assert.ok(r.sold.some((x) => x.symbol === "AAA"), "AAA sold, by its move or today's path");
  const g = world();
  await normal(g, "CCC", 10);
  (g.liquidator as any).d.gate.replaceInLane = async () => ({ status: "refused", reason: "test" }); // the moves' lane since option A
  await g.liquidator.flatten({ reason: "close-out", tradeDate: D });
  assert.equal(g.rows()[0]!.fallback, true, "never sent: today's path sold it");
});

test("stop verdict: a partial fill whose own update was missed is still known from the cancel update's count (never 'no')", async () => {
  const { stopVerdict } = await import("../src/moved-take-profit.ts");
  let now = 0;
  const watch = new MoveWatch(() => now);
  watch.expect("g", "old", 10);
  now = 3_100;
  watch.onUpdate({ event: "canceled", order: order({ id: "new", symbol: "AAA", groupId: "g", side: "sell", type: "limit", status: "canceled", qty: 10, filledQty: 4 }), positionQty: null, atMs: now });
  assert.equal(watch.seen("g").filledQty, 4);
  assert.equal(stopVerdict(watch.seen("g"), 3_000), null, "shares filled, the stop's cancel not heard: not known");
});
