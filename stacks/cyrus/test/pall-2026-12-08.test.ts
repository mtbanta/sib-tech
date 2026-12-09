// P-all (Michael's item 1 of 2026-12-08, about 4:05 PM CT), word for word: "P-all: every close-out move is priced at the stop plus 2 cents,
// whatever the quote's age (keep reading the snapshot, for the records only). Today's evidence: 28 of 28 floor-priced moves accepted across
// three close-outs. Keep recording any refused replace with Alpaca's exact text. Group 1 and group 2."
// With MOVE_PRICE_ALL_AT_FLOOR on (the default), every move is priced at the floor, with a quote or (since Michael's item 3 of 2026-12-08,
// evening) without one (`floorWhy` "no_quote"); `floorWhy` records what option P would have done. With it off, option P exactly (the R1
// tests switch it off; see src/moved-take-profit.ts). Research input for a human decision, never an instruction to act. Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MOVE_FRESH_QUOTE_MS, MOVE_PRICE_ALL_AT_FLOOR, pricedMoves } from "../src/moved-take-profit.ts";
import { D, partialScenario, r1World } from "./r1-sim.ts";

const now = 1_000_000;
const cand = (stop: number, oldLimit: number) => [{ symbol: "AAA", qty: 1, legId: "tp", groupId: "g", oldLimit, stopPrice: stop }];
const q = (bid: number, quoteAgeMs: number, trade?: { price: number; ageMs: number }) => new Map([["AAA", { bid, ask: bid + 0.01, atMs: now - quoteAgeMs, ...(trade ? { tradePrice: trade.price, tradeAtMs: now - trade.ageMs } : {}) }]]);
const full = (r: ReturnType<typeof pricedMoves>) => {
  const m = r.moves[0];
  return m ? { limit: m.limit, from: m.priceFrom, why: m.floorWhy, floor: m.floor, bid: m.bid, ask: m.ask, quoteAgeMs: m.quoteAgeMs, tradePrice: m.tradePrice, tradeAgeMs: m.tradeAgeMs } : { skipped: r.skipped[0]?.why };
};

test("P-all: the switch is on by default", () => {
  assert.equal(MOVE_PRICE_ALL_AT_FLOOR.on, true);
  assert.equal(MOVE_FRESH_QUOTE_MS, 3_000, "unchanged, now used only for the records label");
});

test("P-all: a fresh quote with a high bid (option P priced it from the bid less 1 cent) gives the floor, labelled \"fresh_bid\"; the bid, ask, quote age and trade kept for the record", () => {
  assert.deepEqual(full(pricedMoves(cand(19.92, 20.05), q(20, 1_000, { price: 20.01, ageMs: 500 }), now)), { limit: 19.94, from: "floor", why: "fresh_bid", floor: 19.94, bid: 20, ask: 20.01, quoteAgeMs: 1_000, tradePrice: 20.01, tradeAgeMs: 500 });
  // The bid less 1 cent exactly at the floor (option P's boundary, from the bid): the floor, "fresh_bid".
  assert.deepEqual(full(pricedMoves(cand(19.92, 20.05), q(19.95, 0), now)).why, "fresh_bid");
  // Exactly 3,000 ms old is still fresh for the label.
  assert.deepEqual(full(pricedMoves(cand(19.92, 20.05), q(20, 3_000), now)).why, "fresh_bid");
});

test("P-all: a stale quote (over 3 s old) gives the floor, labelled \"stale_quote\", whatever the bid or trade", () => {
  for (const [bid, trade] of [[20, undefined], [20, { price: 20.01, ageMs: 2_000 }], [19.5, undefined], [25, { price: 25, ageMs: 50_000 }]] as const) {
    const r = full(pricedMoves(cand(19.92, 20.05), q(bid, 3_001, trade), now));
    assert.deepEqual([r.limit, r.from, r.why], [19.94, "floor", "stale_quote"], `bid ${bid}`);
  }
});

test("P-all: a fresh bid under the floor gives the floor, labelled \"under_floor\", or \"trade\" where the old trade route would have applied", () => {
  assert.deepEqual(full(pricedMoves(cand(19.92, 20.05), q(19.94, 0), now)).why, "under_floor");
  const r = full(pricedMoves(cand(19.92, 20.05), q(19.5, 0), now));
  assert.deepEqual([r.limit, r.from, r.why], [19.94, "floor", "under_floor"]);
  const t = full(pricedMoves(cand(44.68, 44.97), q(43.13, 1_000, { price: 44.72, ageMs: 3_000 }), now));
  assert.deepEqual([t.limit, t.from, t.why], [44.7, "floor", "trade"]);
});

test("P-all: a fresh bid at or above the take-profit plus 1 cent (option P skipped it) is moved at the floor; no quote at all is moved at the floor too, \"no_quote\" (Michael's item 3 of 2026-12-08, evening; it was skipped \"no quote\")", () => {
  const r = full(pricedMoves(cand(4.98, 5.01), q(5.02, 0), now));
  assert.deepEqual([r.limit, r.from, r.why], [5, "floor", "fresh_bid"]);
  assert.deepEqual(full(pricedMoves(cand(19.92, 20.05), new Map(), now)), { limit: 19.94, from: "floor", why: "no_quote", floor: 19.94, bid: null, ask: null, quoteAgeMs: null, tradePrice: null, tradeAgeMs: null });
});

test("P-all off: option P exactly (a fresh bid keeps the bid less 1 cent; stale and under-floor quotes at the floor; the high bid still skipped)", () => {
  MOVE_PRICE_ALL_AT_FLOOR.on = false;
  try {
    assert.deepEqual([full(pricedMoves(cand(19.92, 20.05), q(20, 1_000), now))].map((r) => [r.limit, r.from, r.why]), [[19.99, "bid", null]]);
    assert.deepEqual([full(pricedMoves(cand(19.92, 20.05), q(20, 3_001), now))].map((r) => [r.limit, r.from, r.why]), [[19.94, "floor", "stale_quote"]]);
    assert.deepEqual([full(pricedMoves(cand(19.92, 20.05), q(19.94, 0), now))].map((r) => [r.limit, r.from, r.why]), [[19.94, "floor", "under_floor"]]);
    assert.deepEqual(full(pricedMoves(cand(4.98, 5.01), q(5.02, 0), now)), { skipped: "take-profit already at or below the price" });
  } finally {
    MOVE_PRICE_ALL_AT_FLOOR.on = true;
  }
});

// R1 under P-all (CC's decision of 2026-12-08): every move starts at the floor, so R1 finds each partly filled move already there and sends
// nothing; R1 and its fix 1 do not fire while P-all is on.
test("P-all: R1 is inert: a partly filled move (6 of 10) is skipped by R1 as \"already at floor\"; no R1 replace and no re-cancel is sent", async () => {
  const w = r1World({ waitEvent: true });
  await partialScenario(w, [{ atMs: 200, qty: 6 }]);
  await w.liquidator.flatten({ reason: "close-out", tradeDate: D, r1: { key: `${D}|close-out` } });
  w.sim.advance(5_000);
  await new Promise<void>((r) => setImmediate(r));
  const moved = w.logs.filter((l) => l.e === "take_profit_moved").map((l) => l.d as Record<string, unknown>);
  assert.ok(moved.length > 0 && moved.every((m) => m.priceFrom === "floor" && m.limit === m.floor), "the move went out at the floor");
  const skipped = w.logs.filter((l) => l.e === "r1_skipped").map((l) => (l.d as Record<string, unknown>).why);
  assert.deepEqual(skipped, ["already at floor"]);
  assert.equal(w.logs.filter((l) => l.e === "r1_replace" || l.e === "r1_recancel").length, 0);
  assert.equal(w.sim.replaceCalls.length, 1, "the move's replace only");
  assert.equal(w.sim.oversellAttempts, 0);
});
