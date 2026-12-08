// Michael's decision 4 of 2026-11-25 (builds/build-c2-log.md, "Michael's decisions from Wednesday's mid-day review"): "Yes: if the quote is
// older than 30 s but the latest trade is at most 10 s old, price the move from the latest trade minus 1 cent (same checks and fallback)."
// At the 10:30 close-out of 2026-11-25 AMBA-99's exit pair was skipped for a quote 32 s old while its latest trade was 230 ms old.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Liquidator, SellGate } from "../src/sells.ts";
import { MOVE_FRESH_QUOTE_MS, MOVE_QUOTE_MAX_AGE_MS, MOVE_TRADE_MAX_AGE_MS, MoveWatch, type MoveRow, pricedMoves } from "../src/moved-take-profit.ts";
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

const now = 1_000_000;
// AMBA-99's pair at 10:30 on 2026-11-25 (the stored `move_phase_skips` row): stop 35.53, the pair's limit 35.76.
const amba = [{ symbol: "AMBA", qty: 1, legId: "pp", groupId: "g", oldLimit: 35.76, stopPrice: 35.53, pair: { legIds: ["leg"] } }];
const quote = (bid: number, quoteAgeMs: number, trade: number | null, tradeAgeMs = 0) => new Map([["AMBA", { bid, ask: bid + 0.01, atMs: now - quoteAgeMs, ...(trade !== null ? { tradePrice: trade, tradeAtMs: now - tradeAgeMs } : {}) }]]);
const priced = (r: ReturnType<typeof pricedMoves>) => (r.moves[0] ? [r.moves[0].limit, r.moves[0].priceFrom, r.moves[0].floorWhy] : ["skipped", r.skipped[0]?.why]);

// Since option P of 2026-12-07 (Michael's item a, night): a quote over MOVE_FRESH_QUOTE_MS (3 s since Michael's item c of 2026-12-08, 5 s before) old is priced at the floor (the stop plus 2
// cents), with or without a trade; decision 4's trade route and its skips are gone. The trade and both ages are kept for the record.
test("decision 4 of 2026-11-25, since option P: AMBA-99 at the 10:30 close-out (quote 31.7 s old, bid 34.67, trade 35.61 230 ms old, stop 35.53) moves at the floor 35.55 because the quote was stale (was 35.60, from the trade)", () => {
  assert.equal(MOVE_QUOTE_MAX_AGE_MS, 30_000, "kept, for the record only");
  assert.equal(MOVE_TRADE_MAX_AGE_MS, 10_000, "kept, for the record only");
  const r = pricedMoves(amba, quote(34.67, 31_747, 35.61, 230), now);
  assert.equal(r.skipped.length, 0);
  const m = r.moves[0]!;
  assert.deepEqual([m.limit, m.priceFrom, m.floorWhy, m.bid, m.quoteAgeMs, m.tradePrice, m.tradeAgeMs], [35.55, "floor", "stale_quote", 34.67, 31_747, 35.61, 230]);
  assert.deepEqual(m.pair, { legIds: ["leg"] }, "an exit pair moves by the same rule");
});

test("decision 4, since option P: the trade's 10 s limit no longer matters for a stale quote: a trade exactly 10,000 ms old and one 10,001 ms old are both priced at the floor (the second was skipped)", () => {
  assert.deepEqual(priced(pricedMoves(amba, quote(34.67, 32_000, 35.61, 10_000), now)), [35.55, "floor", "stale_quote"]);
  const over = pricedMoves(amba, quote(34.67, 32_000, 35.61, 10_001), now);
  assert.deepEqual(priced(over), [35.55, "floor", "stale_quote"]);
  assert.equal(over.moves[0]!.tradeAgeMs, 10_001);
});

test("since Michael's item c of 2026-12-08 the quote's limit for the bid is 3 s inclusive (5 s under option P before): 2,900 ms and exactly 3,000 ms old are fresh (priced from the bid); 3,001 ms, 3,100 ms, 5,000 ms (fresh under 5 s) and 30,000 ms old (fresh before option P) take the floor", optionP(() => {
  assert.equal(MOVE_FRESH_QUOTE_MS, 3_000);
  assert.deepEqual(priced(pricedMoves(amba, quote(35.7, 2_900, 35.61, 230), now)), [35.69, "bid", null]);
  assert.deepEqual(priced(pricedMoves(amba, quote(35.7, 3_000, 35.61, 230), now)), [35.69, "bid", null]);
  assert.deepEqual(priced(pricedMoves(amba, quote(35.7, 3_001, 35.61, 230), now)), [35.55, "floor", "stale_quote"], "the stale bid (35.70) is not used");
  assert.deepEqual(priced(pricedMoves(amba, quote(35.7, 3_100, 35.61, 230), now)), [35.55, "floor", "stale_quote"]);
  assert.deepEqual(priced(pricedMoves(amba, quote(35.7, 5_000, 35.61, 230), now)), [35.55, "floor", "stale_quote"], "fresh under the old 5 s, stale under 3 s");
  assert.deepEqual(priced(pricedMoves(amba, quote(35.7, 30_000, 35.61, 230), now)), [35.55, "floor", "stale_quote"], "fresh under the old 30 s limit, stale under 3 s");
  // A fresh quote with the bid below the stop and a fresh trade above it: the floor, marked as decision 2 of 2026-11-24's trade case.
  assert.deepEqual(priced(pricedMoves(amba, quote(34.67, 2_000, 35.61, 230), now)), [35.55, "floor", "trade"]);
}));

test("decision 4, since option P: a stale quote with no trade, or with a trade over 10 s old, is priced at the floor (SLF at 10:30 on 2026-11-25: quote 75 s, trade 71.7 s; both were skipped)", () => {
  assert.deepEqual(priced(pricedMoves(amba, quote(34.67, 32_000, null), now)), [35.55, "floor", "stale_quote"]);
  const slf = pricedMoves([{ symbol: "AMBA", qty: 1, legId: "tp", groupId: "g", oldLimit: 69.88, stopPrice: 69.43 }], quote(69.41, 75_190, 69.66, 71_655), now);
  assert.deepEqual(priced(slf), [69.45, "floor", "stale_quote"]);
  assert.equal(slf.skipped.length, 0);
});

test("decision 4, since option P: the trade's price no longer matters for a stale quote: 1 cent above the stop, exactly 2 cents above, below the stop, above the old take-profit, or with a stale bid above the stop, the limit is the floor (some were skipped, some priced from the trade)", () => {
  for (const trade of [35.55, 35.56, 35.4, 35.8, 35.61]) assert.deepEqual(priced(pricedMoves(amba, quote(34.67, 32_000, trade, 230), now)), [35.55, "floor", "stale_quote"], `trade ${trade}`);
  assert.deepEqual(priced(pricedMoves(amba, quote(36, 32_000, 35.61, 230), now)), [35.55, "floor", "stale_quote"], "a stale bid above the stop changes nothing");
});

// ------------------------------------------------------------- in a sale -------------------------------------------------------------
const D = "2026-11-02";
function world() {
  const sim = new SimBroker(Date.UTC(2026, 10, 2, 20, 50));
  sim.openShape20261118 = true;
  const logs: Array<{ e: string; d: Record<string, unknown> }> = [];
  const log = (e: string, d?: Record<string, unknown>) => void logs.push({ e, d: d ?? {} });
  const gate = new SellGate({ broker: sim, say: async () => true, nowMs: () => sim.simMs, log });
  const watch = new MoveWatch(() => sim.simMs);
  sim.onOrderEvent = (event, o, atMs) => watch.onUpdate({ event, order: o, positionQty: null, atMs });
  const q = { bid: 0, ageMs: 0, trade: 0, tradeAgeMs: 0 };
  const moves = {
    quotes: async (symbols: string[]) => new Map(symbols.map((s) => [s, { bid: q.bid, ask: q.bid + 0.01, atMs: sim.simMs - q.ageMs, tradePrice: q.trade, tradeAtMs: sim.simMs - q.tradeAgeMs }])),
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
  return { sim, q, liquidator, rows };
}
async function hold(w: ReturnType<typeof world>, symbol: string, qty: number, price: number, stop: number, tp: number) {
  const id = `cyrus-${D.replaceAll("-", "")}-${symbol}-1`;
  await w.sim.submitEntry({ symbol, qty, stopPrice: stop, takeProfitPrice: tp, referencePrice: price, clientOrderId: id });
  w.sim.fillEntry(id, price);
}

test("decision 4, in a close-out, since option P: a stale quote sends the move at the floor and its row says so; filled, nothing else is sold; not filled (the market under the floor), today's fallback sells; a stale trade too is moved at the floor now", async () => {
  const a = world();
  await hold(a, "AMBA", 3, 35.6, 35.53, 35.76);
  Object.assign(a.q, { bid: 34.67, ageMs: 31_747, trade: 35.61, tradeAgeMs: 230 });
  await a.liquidator.flatten({ reason: "mid-day close-out", tradeDate: D });
  a.sim.advance(3_000);
  const r = a.rows()[0]!;
  assert.deepEqual([r.limit, r.priceFrom, r.floorWhy, r.accepted, r.quoteAgeMs, r.tradePrice, r.tradeAgeMs], [35.55, "floor", "stale_quote", true, 31_747, 35.61, 230]);
  assert.equal(a.sim.heldQty("AMBA"), 0);
  assert.equal(a.sim.sellLog.length, 0, "the move sold it");
  const b = world();
  await hold(b, "AMBA", 3, 35.6, 35.53, 35.76);
  b.sim.setPrice("AMBA", 35.54); // the market is below the floor: the move rests
  Object.assign(b.q, { bid: 34.67, ageMs: 31_747, trade: 35.61, tradeAgeMs: 230 });
  await b.liquidator.flatten({ reason: "mid-day close-out", tradeDate: D });
  b.sim.advance(3_000);
  const rb = b.rows()[0]!;
  assert.equal(rb.priceFrom, "floor");
  assert.deepEqual([rb.fallback, rb.fallbackSoldQty], [true, 3], "today's fallback sold the shares");
  assert.equal(b.sim.heldQty("AMBA"), 0);
  // A stale quote with a stale trade: moved at the floor since option P (before, no move and a market sale).
  const c = world();
  await hold(c, "AMBA", 3, 35.6, 35.53, 35.76);
  Object.assign(c.q, { bid: 34.67, ageMs: 31_747, trade: 35.61, tradeAgeMs: 10_001 });
  await c.liquidator.flatten({ reason: "mid-day close-out", tradeDate: D });
  c.sim.advance(3_000);
  assert.deepEqual(c.rows().map((x) => [x.symbol, x.limit, x.floorWhy]), [["AMBA", 35.55, "stale_quote"]]);
  assert.deepEqual(c.sim.sellLog.map((x) => [x.symbol, x.qty]), [], "sold by its move");
  assert.equal(c.sim.heldQty("AMBA"), 0);
});