// Michael's items 2 and 3 of 2026-12-08 (evening), word for word: "2. Fill wait: change it from 2 s to 3 s. 3. Quote-less positions: change
// this. A position with no quote at all should get its P-all move at the stop plus 2 cents like every other position, since the floor price
// needs no quote. Keep recording that the quote was missing. If this turns out to be more than a small change, stop and tell me before
// building it." Research input for a human decision, never an instruction to act. Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MOVE_FILL_WAIT_MS, MOVE_PRICE_ALL_AT_FLOOR, R1_MIN_LEFT_MS, R1_VIEW_MAX_AGE_MS, pricedMoves } from "../src/moved-take-profit.ts";
import { D, holdPosition, partialScenario, r1World } from "./r1-sim.ts";

const now = 1_000_000;
const cand = (stop: number, oldLimit: number) => [{ symbol: "AAA", qty: 1, legId: "tp", groupId: "g", oldLimit, stopPrice: stop }];

test("item 2: the fill wait is 3 s; R1's view age grows with it by itself; R1's 1,300 ms minimum is unchanged", () => {
  assert.equal(MOVE_FILL_WAIT_MS, 3_000);
  assert.equal(R1_VIEW_MAX_AGE_MS, 9_000);
  assert.equal(R1_MIN_LEFT_MS, 1_300);
});

test("item 3, P-all on: a position with no quote at all is moved at the floor, floorWhy \"no_quote\", with no bid, ask, quote age or trade", () => {
  assert.equal(MOVE_PRICE_ALL_AT_FLOOR.on, true);
  const r = pricedMoves(cand(19.92, 20.05), new Map(), now);
  assert.deepEqual(r.skipped, []);
  assert.equal(r.moves.length, 1);
  const m = r.moves[0]!;
  assert.deepEqual(
    { limit: m.limit, from: m.priceFrom, why: m.floorWhy, floor: m.floor, bid: m.bid, ask: m.ask, quoteAgeMs: m.quoteAgeMs, tradePrice: m.tradePrice, tradeAgeMs: m.tradeAgeMs },
    { limit: 19.94, from: "floor", why: "no_quote", floor: 19.94, bid: null, ask: null, quoteAgeMs: null, tradePrice: null, tradeAgeMs: null },
  );
  // A stop with a fraction of a cent: the floor is rounded up to the cent, as for a move with a quote.
  assert.equal(pricedMoves(cand(19.921, 20.05), new Map(), now).moves[0]!.limit, 19.95);
});

test("item 3, P-all on: a no-quote position whose floor is not below its take-profit is still skipped by the backstop", () => {
  // Take-profit exactly at the floor (withStops would already have let it through only from 3 cents up; the backstop stays).
  const r = pricedMoves(cand(19.92, 19.94), new Map(), now);
  assert.equal(r.moves.length, 0);
  assert.deepEqual(r.skipped, [{ symbol: "AAA", why: "take-profit already at or below the price (the floor)", stopPrice: 19.92, oldLimit: 19.94 }]);
});

test("item 3, P-all off: option P exactly, no quote at all is still skipped \"no quote\"", () => {
  MOVE_PRICE_ALL_AT_FLOOR.on = false;
  try {
    const r = pricedMoves(cand(19.92, 20.05), new Map(), now);
    assert.equal(r.moves.length, 0);
    assert.deepEqual(r.skipped, [{ symbol: "AAA", why: "no quote", stopPrice: 19.92, oldLimit: 20.05 }]);
  } finally {
    MOVE_PRICE_ALL_AT_FLOOR.on = true;
  }
});

const movedRows = (w: ReturnType<typeof r1World>) => w.logs.filter((l) => l.e === "take_profit_moved").map((l) => l.d as Record<string, unknown>);

test("item 3, through the sale: a position with no quote is moved at the floor; its take_profit_moved row records floorWhy \"no_quote\" and bid null", async () => {
  const w = r1World({ waitEvent: true });
  await holdPosition(w, "AAA");
  w.sim.setPrice("AAA", 19.96); // the floor, 19.94, is at or below the market, so the moved take-profit fills
  w.moves.quotes = async () => new Map(); // the quote reader answered, with no quote for AAA
  await w.liquidator.flatten({ reason: "close-out", tradeDate: D });
  const rows = movedRows(w);
  assert.equal(rows.length, 1);
  const row = rows[0]!;
  assert.deepEqual(
    { symbol: row.symbol, limit: row.limit, floor: row.floor, priceFrom: row.priceFrom, floorWhy: row.floorWhy, bid: row.bid, quoteAgeMs: row.quoteAgeMs, tradePrice: row.tradePrice, tradeAgeMs: row.tradeAgeMs, accepted: row.accepted },
    { symbol: "AAA", limit: 19.94, floor: 19.94, priceFrom: "floor", floorWhy: "no_quote", bid: null, quoteAgeMs: null, tradePrice: null, tradeAgeMs: null, accepted: true },
  );
  assert.equal(w.sim.replaceCalls.length, 1, "one replace, at the floor");
  assert.equal(w.sim.replaceCalls[0]!.change.limitPrice, 19.94);
  assert.ok(typeof row.filledAtMs === "number", "the move filled");
  assert.equal(w.logs.filter((l) => l.e === "move_phase_none").length, 0);
  assert.equal(w.sim.oversellAttempts, 0);
});

test("item 3, through the sale: a failed quote read as a whole still skips every candidate (\"quote read failed\"), unchanged", async () => {
  const w = r1World({ waitEvent: true });
  await holdPosition(w, "AAA");
  w.sim.setPrice("AAA", 19.96);
  w.moves.quotes = async () => {
    throw new Error("market data down (test)");
  };
  await w.liquidator.flatten({ reason: "close-out", tradeDate: D });
  assert.equal(movedRows(w).length, 0);
  assert.equal(w.sim.replaceCalls.length, 0);
  assert.deepEqual(w.logs.filter((l) => l.e === "move_phase_skipped").map((l) => l.d.why), ["quote read failed"]);
});

test("item 3, R1 with P-all on: a partly filled no-quote move (6 of 10) is already at the floor: `r1_skipped` \"already at floor\", no R1 request, no re-cancel", async () => {
  const w = r1World({ waitEvent: true });
  await partialScenario(w, [{ atMs: 200, qty: 6 }]);
  w.moves.quotes = async () => new Map(); // no quote for AAA
  await w.liquidator.flatten({ reason: "close-out", tradeDate: D, r1: { key: `${D}|close-out` } });
  w.sim.advance(5_000);
  await new Promise<void>((r) => setImmediate(r));
  const row = movedRows(w)[0]!;
  assert.deepEqual([row.floorWhy, row.bid, row.limit, row.floor], ["no_quote", null, 19.94, 19.94]);
  assert.deepEqual(w.logs.filter((l) => l.e === "r1_skipped").map((l) => l.d.why), ["already at floor"]);
  assert.equal(w.logs.filter((l) => l.e === "r1_replace" || l.e === "r1_recancel").length, 0);
  assert.equal(w.sim.replaceCalls.length, 1, "the move's replace only");
  assert.equal(w.sim.oversellAttempts, 0);
});

// The market sits at 19.93: above the stop (19.92), below the floor (19.94), so the moved take-profit rests until the test fills it.
async function restingMove(fillAtMs: number | null) {
  const w = r1World({ waitEvent: true });
  const entryId = await holdPosition(w, "AAA");
  w.sim.setPrice("AAA", 19.93);
  const t0 = w.sim.simMs;
  if (fillAtMs !== null) w.sim.plan.push({ at: t0 + fillAtMs, run: () => w.sim.partialTakeProfitLive(entryId, 10, 19.94) });
  await w.liquidator.flatten({ reason: "close-out", tradeDate: D });
  return { w, t0 };
}

test("item 2, through the sale: a move that fills 2.5 s after it was sent (after the old 2 s, within 3 s) is waited for; no market sale", async () => {
  const { w, t0 } = await restingMove(2_500);
  const row = movedRows(w)[0]!;
  assert.deepEqual([row.limit, row.floorWhy], [19.94, "under_floor"], "the bid (19.93) less 1 cent is under the floor");
  assert.equal(row.filledAtMs, t0 + 2_500, "filled inside the fill wait");
  assert.equal(row.fallbackSoldQty, 0);
  assert.equal(w.sim.sellLog.length, 0, "nothing sold at market");
  assert.equal(w.sim.oversellAttempts, 0);
});

test("item 2, through the sale: a move with no fill by 3 s falls back: the cancel of every order at 3 s after the send, then the market sale", async () => {
  const { w, t0 } = await restingMove(null);
  assert.equal(w.sim.cancelAllAt[0]! - t0, MOVE_FILL_WAIT_MS, "the fallback starts at the fill wait's end, 3 s");
  assert.deepEqual(w.sim.sellLog.map((x) => [x.symbol, x.qty]), [["AAA", 10]], "the 10 shares sold at market");
  assert.ok(w.sim.sellLog[0]!.at - t0 >= MOVE_FILL_WAIT_MS);
  assert.equal(movedRows(w)[0]!.fallbackSoldQty, 10);
  assert.equal(w.sim.oversellAttempts, 0);
});
