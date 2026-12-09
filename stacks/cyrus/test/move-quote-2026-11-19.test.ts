// Michael's request of 2026-11-19 (about 11:15 AM CT) and his answer to the quote question (about 11:20 AM CT): the moved take-profit accepts a
// quote up to 30 s old (was 5 s), relying on the fallback with the stop still live; the quote is read in one multi-symbol snapshot request;
// every move phase stores why each position was skipped (`move_phase_skips`), and each move row stores whether the backup step actually sold
// (`fallbackSoldQty`). Against the simulator in its 2026-11-18 mode, as in moved-take-profit-2026-11-18.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Liquidator, SellGate } from "../src/sells.ts";
import { MOVE_FRESH_QUOTE_MS, MOVE_QUOTE_MAX_AGE_MS, MoveWatch, type MoveRow, pricedMoves } from "../src/moved-take-profit.ts";
import { AlpacaData } from "../src/alpaca-data.ts";
import { STORED_INFO_EVENTS } from "../src/run-log.ts";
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

function world(opts: { room?: () => boolean; logThrowsOn?: string; quotesFail?: boolean } = {}) {
  const sim = new SimBroker(Date.UTC(2026, 10, 2, 20, 50));
  sim.openShape20261118 = true;
  const logs: Array<{ e: string; d: Record<string, unknown> }> = [];
  const log = (e: string, d?: Record<string, unknown>) => {
    if (e === opts.logThrowsOn) throw new Error("log boom");
    logs.push({ e, d: d ?? {} });
  };
  const gate = new SellGate({ broker: sim, say: async () => true, nowMs: () => sim.simMs, log });
  const watch = new MoveWatch(() => sim.simMs);
  sim.onOrderEvent = (event, o, atMs) => watch.onUpdate({ event, order: o, positionQty: null, atMs });
  const bids = new Map<string, number>();
  const ages = new Map<string, number>(); // quote age in ms at the read (default 0)
  const trades = new Map<string, { price: number; ageMs: number }>();
  const quoteCalls: string[][] = [];
  const moves = {
    quotes: async (symbols: string[]) => {
      quoteCalls.push(symbols);
      if (opts.quotesFail) throw new Error("market data down");
      return new Map(symbols.map((s) => {
        const bid = bids.get(s) ?? sim.prices.get(s)!;
        const t = trades.get(s);
        return [s, { bid, ask: bid + 0.01, atMs: sim.simMs - (ages.get(s) ?? 0), ...(t ? { tradePrice: t.price, tradeAtMs: sim.simMs - t.ageMs } : {}) }];
      }));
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
  const liquidator = new Liquidator({ broker: sim, gate, now: () => new Date(sim.simMs), sleep: sim.sleep, log, moves });
  const rows = () => logs.filter((l) => l.e === "take_profit_moved").map((l) => l.d as unknown as MoveRow);
  const skips = () => logs.filter((l) => l.e === "move_phase_skips").map((l) => l.d as { reason: string; positions: number; moved: number; skipped: Array<Record<string, unknown>>; more?: number });
  return { sim, logs, bids, ages, trades, quoteCalls, liquidator, rows, skips, gate };
}

async function hold(w: ReturnType<typeof world>, symbol: string, qty: number, price: number, stop: number, tp: number, n = 1) {
  const id = `cyrus-${D.replaceAll("-", "")}-${symbol}-${n}`;
  await w.sim.submitEntry({ symbol, qty, stopPrice: stop, takeProfitPrice: tp, referencePrice: price, clientOrderId: id });
  w.sim.fillEntry(id, price);
  return id;
}
const normal = (w: ReturnType<typeof world>, s: string, qty = 10, p = 20) => hold(w, s, qty, p, 19.92, 20.05);
const loadDay = (w: ReturnType<typeof world>, s: string, p = 5) => hold(w, s, 1, p, p - 0.02, p + 0.01);
// A bracket whose take-profit is only 2 cents above its stop: never movable (withStops), so always today's path (since option P of
// 2026-12-07 a load day's default bracket is moved at the floor).
const twoCent = (w: ReturnType<typeof world>, s: string, p = 5) => hold(w, s, 1, p, p - 0.01, p + 0.01);

test("since Michael's item c of 2026-12-08 the quote's limit for the bid is 3 s (5 s under option P of 2026-12-07 before): a quote at most 3 s old moves from the bid; an older one (3.001 s, 3.1 s, 5 s, 6 s, 29 s, 31 s, with or without a fresh trade) is priced at the floor, with its prices and the snapshot's last trade kept (was: up to 30 s from the bid, then the trade or a skip)", optionP(() => {
  assert.equal(MOVE_QUOTE_MAX_AGE_MS, 30_000, "kept, for the record only");
  assert.equal(MOVE_FRESH_QUOTE_MS, 3_000);
  const c = [{ symbol: "AAA", qty: 1, legId: "tp", groupId: "g", oldLimit: 20.05, stopPrice: 19.95 }];
  const now = 1_000_000;
  const q = (ageMs: number) => new Map([["AAA", { bid: 19.99, ask: 20, atMs: now - ageMs, tradePrice: 19.995, tradeAtMs: now - 4_000 }]]);
  for (const age of [2_900, 3_000]) {
    const fresh = pricedMoves(c, q(age), now).moves[0]!;
    assert.deepEqual([fresh.limit, fresh.priceFrom, fresh.floorWhy, fresh.quoteAgeMs], [19.98, "bid", null, age], `${age} ms old: fresh (exactly 3 s included)`);
  }
  for (const age of [3_001, 3_100, 5_000, 6_000, 29_000, 31_000]) {
    const m = pricedMoves(c, q(age), now).moves[0]!;
    assert.deepEqual([m.limit, m.priceFrom, m.floorWhy, m.floor, m.quoteAgeMs, m.tradePrice, m.tradeAgeMs], [19.97, "floor", "stale_quote", 19.97, age, 19.995, 4_000], `${age} ms old: the floor`);
  }
  const qOld = (ageMs: number, tradeAgeMs: number) => new Map([["AAA", { bid: 19.99, ask: 20, atMs: now - ageMs, tradePrice: 19.995, tradeAtMs: now - tradeAgeMs }]]);
  const s = pricedMoves(c, qOld(31_000, 11_000), now);
  assert.equal(s.skipped.length, 0, "a stale quote with a stale trade: the floor (was skipped, \"quote 31 s old\")");
  assert.deepEqual([s.moves[0]!.limit, s.moves[0]!.floorWhy, s.moves[0]!.tradeAgeMs], [19.97, "stale_quote", 11_000]);
  const noTrade = pricedMoves(c, new Map([["AAA", { bid: 19.9, ask: 20, atMs: now }]]), now).moves[0]!;
  assert.deepEqual([noTrade.limit, noTrade.priceFrom, noTrade.floorWhy, noTrade.tradePrice, noTrade.tradeAgeMs], [19.97, "floor", "under_floor", null, null], "a fresh bid under the floor (was skipped, \"price within 2 cents of the stop\")");
}));

test("the quote read is ONE multi-symbol snapshot request on the configured feed; a symbol without a usable quote is left out; the trade is kept", async () => {
  const calls: string[] = [];
  const fakeFetch = (async (url: URL | string) => {
    calls.push(String(url));
    const body = {
      AAA: { latestQuote: { bp: 19.99, ap: 20, t: "2026-11-19T16:30:05.000Z" }, latestTrade: { p: 19.995, t: "2026-11-19T16:30:04.000Z" } },
      BBB: { latestQuote: { bp: 0, ap: 0, t: "2026-11-19T16:30:05.000Z" }, latestTrade: { p: 5, t: "2026-11-19T16:30:04.000Z" } },
      CCC: { latestQuote: { bp: 7.1, ap: 7.12, t: "2026-11-19T16:29:00.000Z" }, latestTrade: null },
      DDD: null,
    };
    return new Response(JSON.stringify(body), { status: 200 });
  }) as unknown as typeof fetch;
  const data = new AlpacaData({ alpaca: { dataBaseUrl: "https://data.example", keyId: "k", secretKey: "s", dataFeed: "iex" } } as never, fakeFetch);
  const q = await data.latestQuotes(["AAA", "BBB", "CCC", "DDD", "AAA", "bad symbol"]);
  assert.equal(calls.length, 1, "one request for every symbol");
  const u = new URL(calls[0]!);
  assert.equal(u.pathname, "/v2/stocks/snapshots");
  assert.equal(u.searchParams.get("symbols"), "AAA,BBB,CCC,DDD");
  assert.equal(u.searchParams.get("feed"), "iex");
  assert.deepEqual([...q.keys()], ["AAA", "CCC"], "BBB has no usable bid, DDD no snapshot");
  assert.deepEqual(q.get("AAA"), { bid: 19.99, ask: 20, atMs: Date.parse("2026-11-19T16:30:05.000Z"), tradePrice: 19.995, tradeAtMs: Date.parse("2026-11-19T16:30:04.000Z") });
  assert.deepEqual(q.get("CCC"), { bid: 7.1, ask: 7.12, atMs: Date.parse("2026-11-19T16:29:00.000Z") }, "no trade fields when the snapshot carried none");
  // The wrapped shape is read too.
  const wrapped = (async () => new Response(JSON.stringify({ snapshots: { AAA: { latestQuote: { bp: 1, ap: 1.01, t: "2026-11-19T16:30:05.000Z" } } } }), { status: 200 })) as unknown as typeof fetch;
  assert.deepEqual([...(await new AlpacaData({ alpaca: { dataBaseUrl: "https://data.example", keyId: "k", secretKey: "s", dataFeed: "iex" } } as never, wrapped).latestQuotes(["AAA"])).keys()], ["AAA"]);
  assert.equal((await data.latestQuotes([])).size, 0);
  assert.equal(calls.length, 1, "no request for no symbols");
});

test("a sale with moves stores why every other position was skipped (one row, the stage that skipped each, with its prices); since option P of 2026-12-07 the old quote-age and price skips are floor moves, and each move row says why it was priced at the floor", async () => {
  const w = world();
  await normal(w, "AAA", 10); // quote 6 s old: the floor since option P (moved from the bid under the 30 s limit before)
  await normal(w, "BBB", 10); // quote 40 s old, trade 50 s old: the floor (skipped before, "quote 40 s old")
  await normal(w, "CCC", 10); // bid 19.94: limit 19.93, 1 cent above the stop: the floor (skipped before, "price within 2 cents of the stop")
  await loadDay(w, "DDD"); // a load bracket at bid 5.00: limit 4.99, 1 cent above its stop: the floor 5.00 (skipped before)
  await twoCent(w, "EEE"); // take-profit 2 cents above the stop: still skipped (no limit can be 2 cents above the stop and below it)
  w.ages.set("AAA", 6_000);
  w.ages.set("BBB", 40_000);
  w.trades.set("BBB", { price: 20.01, ageMs: 50_000 });
  w.bids.set("CCC", 19.94);
  await w.liquidator.flatten({ reason: "mid-day close-out", tradeDate: D });
  w.sim.advance(3_000);
  const rows = Object.fromEntries(w.rows().map((r) => [r.symbol, r]));
  assert.deepEqual(Object.keys(rows).sort(), ["AAA", "BBB", "CCC", "DDD"]);
  assert.deepEqual([rows.AAA!.limit, rows.AAA!.priceFrom, rows.AAA!.floorWhy, rows.AAA!.floor, rows.AAA!.quoteAgeMs], [19.94, "floor", "stale_quote", 19.94, 6_000]);
  assert.deepEqual([rows.BBB!.limit, rows.BBB!.floorWhy, rows.BBB!.bid, rows.BBB!.quoteAgeMs, rows.BBB!.tradePrice, rows.BBB!.tradeAgeMs, rows.BBB!.stopPrice, rows.BBB!.oldLimit], [19.94, "stale_quote", 20, 40_000, 20.01, 50_000, 19.92, 20.05]);
  assert.deepEqual([rows.CCC!.limit, rows.CCC!.floorWhy, rows.CCC!.bid], [19.94, "under_floor", 19.94]);
  assert.deepEqual([rows.DDD!.limit, rows.DDD!.floorWhy, rows.DDD!.bid, rows.DDD!.stopPrice, rows.DDD!.oldLimit], [5, "under_floor", 5, 4.98, 5.01]);
  const sk = w.skips();
  assert.equal(sk.length, 1, "one row per move phase");
  assert.deepEqual([sk[0]!.reason, sk[0]!.positions, sk[0]!.moved], ["mid-day close-out", 5, 4]);
  assert.deepEqual(sk[0]!.skipped.map((s) => [s.symbol, s.why]), [["EEE", "take-profit within 3 cents of the stop"]]);
  assert.equal(["AAA", "BBB", "CCC", "DDD", "EEE"].reduce((n, s) => n + w.sim.heldQty(s), 0), 0, "all sold");
  assert.deepEqual(w.sim.sellLog.map((x) => x.symbol), ["EEE"], "only the unmovable one sold at market");
  assert.ok(STORED_INFO_EVENTS.has("move_phase_skips"), "stored in the run log, not only Fly's log");
});

test("a sale with no move still stores its skips: before any quote read when nothing could qualify (take-profits 2 cents above their stops), after one read for a load day's brackets (since decision A of 2026-11-19), and with no read at all when nothing is held", async () => {
  const w = world();
  await hold(w, "AAA", 1, 5, 4.99, 5.01); // take-profit 2 cents above the stop: no selling limit can be 2 cents above the stop and below it
  await hold(w, "BBB", 1, 7, 6.99, 7.01);
  await w.liquidator.flatten({ reason: "close-out", tradeDate: D });
  w.sim.advance(3_000);
  assert.equal(w.quoteCalls.length, 0, "no quote read");
  const sk = w.skips();
  assert.equal(sk.length, 1);
  assert.deepEqual(sk[0]!.skipped.map((s) => [s.symbol, s.why]), [["AAA", "take-profit within 3 cents of the stop"], ["BBB", "take-profit within 3 cents of the stop"]]);
  assert.equal(sk[0]!.moved, 0);
  const ld = world();
  await loadDay(ld, "AAA");
  await loadDay(ld, "BBB", 7);
  await ld.liquidator.flatten({ reason: "close-out", tradeDate: D });
  ld.sim.advance(3_000);
  assert.equal(ld.quoteCalls.length, 1, "a load day's brackets (1 cent up, 2 down): one quote read since decision A (none before)");
  // Since option P of 2026-12-07: bids at the entry price give a limit 1 cent above the stop, so each is moved at the floor (the stop plus
  // 2 cents, its take-profit less 1 cent); before, both were skipped ("price within 2 cents of the stop") and sold by today's path.
  assert.deepEqual(ld.sim.replaceLog.map((x) => x.change.limitPrice), [5, 7], "moved at the floor");
  assert.equal(ld.skips().length, 0, "nothing skipped");
  assert.equal(ld.sim.heldQty("AAA") + ld.sim.heldQty("BBB"), 0, "both sold by their moves");
  const empty = world();
  await empty.liquidator.flatten({ reason: "close-out", tradeDate: D });
  assert.equal(empty.skips().length, 0, "nothing held: nothing to say");
});

test("moves not sent are stored with why: no room in the request budget", async () => {
  const w = world({ room: () => false });
  await normal(w, "AAA", 10);
  await normal(w, "BBB", 10);
  await w.liquidator.flatten({ reason: "flatten command", tradeDate: D });
  w.sim.advance(3_000);
  assert.equal(w.sim.replaceLog.length, 0);
  assert.deepEqual(w.skips()[0]!.skipped.map((s) => [s.symbol, s.why]), [["AAA", "no room in the request budget"], ["BBB", "no room in the request budget"]]);
  assert.equal(w.sim.heldQty("AAA") + w.sim.heldQty("BBB"), 0, "sold by today's path");
});

test("whether the backup step sold: 0 when the move sold the shares (even when it filled after the wait's read), the shares sent when the fallback sold them", async () => {
  // The move fills in the wait: no backup sale.
  const a = world();
  await normal(a, "AAA", 10);
  await a.liquidator.flatten({ reason: "close-out", tradeDate: D });
  a.sim.advance(3_000);
  assert.deepEqual([a.rows()[0]!.fallback, a.rows()[0]!.fallbackSoldQty], [false, 0]);
  // 2026-11-19's case: the move fills just after the wait (the read says still held), before the fallback acts: fallback true, sold 0.
  const b = world();
  await normal(b, "AAA", 10);
  b.sim.replaceFillDelayMs = 3_100; // 100 ms after the fill wait's end (2,100 when the wait was 2 s, before Michael's item 2 of 2026-12-08, evening)
  await b.liquidator.flatten({ reason: "close-out", tradeDate: D });
  b.sim.advance(3_000);
  assert.equal(b.sim.sellLog.length, 0);
  assert.deepEqual([b.rows()[0]!.fallback, b.rows()[0]!.fallbackSoldQty], [true, 0], "the backup step ran but sold nothing");
  // The move does not fill (the price fell below the limit): the backup sells all 10. Since P-all (Michael's item 1 of 2026-12-08) the limit
  // is the floor, 19.94, so the price falls to 19.93 (it was 19.97, under option P's 19.99).
  const c = world();
  await normal(c, "AAA", 10);
  c.sim.setPrice("AAA", 19.93);
  c.bids.set("AAA", 20);
  await c.liquidator.flatten({ reason: "close-out", tradeDate: D });
  c.sim.advance(3_000);
  assert.equal(c.sim.sellLog.length, 1);
  assert.deepEqual([c.rows()[0]!.fallback, c.rows()[0]!.fallbackSoldQty], [true, 10]);
  assert.equal(c.sim.heldQty("AAA"), 0);
  // A refused replace: never sent, the backup sold it.
  const d = world();
  await normal(d, "AAA", 10);
  d.sim.refuseReplaceIf = () => 422;
  await d.liquidator.flatten({ reason: "close-out", tradeDate: D });
  d.sim.advance(3_000);
  assert.deepEqual([d.rows()[0]!.accepted, d.rows()[0]!.fallbackSoldQty], [false, 10]);
});

test("the move row carries the snapshot's last trade for the record; the selling limit still comes from the bid alone", optionP(async () => {
  const w = world();
  await normal(w, "AAA", 10);
  w.trades.set("AAA", { price: 20.03, ageMs: 1_500 });
  await w.liquidator.flatten({ reason: "close-out", tradeDate: D });
  w.sim.advance(3_000);
  const r = w.rows()[0]!;
  assert.deepEqual([r.limit, r.bid, r.tradePrice, r.tradeAgeMs], [19.99, 20, 20.03, 1_500]);
}));

test("group 2, round 1 note: the skip row lists at most 40 positions and counts the rest; with 35 qualifying, 30 move and the other 5 are listed once (more than 30), nothing moved is listed", async () => {
  const w = world();
  // 45 positions none of which can be moved (two-cent brackets: since option P of 2026-12-07 a load bracket would be moved at the floor).
  for (let i = 0; i < 45; i++) await twoCent(w, `L${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`, Math.round((5 + i * 0.1) * 100) / 100);
  await w.liquidator.flatten({ reason: "close-out", tradeDate: D });
  w.sim.advance(5_000);
  const sk = w.skips()[0]!;
  assert.deepEqual([sk.positions, sk.skipped.length, sk.more], [45, 40, 5]);
  const v = world();
  for (let i = 0; i < 35; i++) await hold(v, `Q${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`, 1, 20, 19.92, 20.05);
  await v.liquidator.flatten({ reason: "close-out", tradeDate: D });
  v.sim.advance(5_000);
  const moved = new Set(v.rows().map((r) => r.symbol));
  const listed = v.skips()[0]!.skipped;
  assert.equal(moved.size, 30);
  assert.equal(listed.length, 5);
  assert.ok(listed.every((s) => s.why === "more than 30 moves in one sale" && !moved.has(String(s.symbol))));
  assert.equal(new Set(listed.map((s) => s.symbol)).size, 5, "each listed once");
});

test("group 1, round 1 note: a skip log that throws cannot reach the sale (round 1's cancels and sales go ahead, nothing reports a cancel failure)", async () => {
  const w = world({ logThrowsOn: "move_phase_skips" });
  await normal(w, "AAA", 10);
  await twoCent(w, "BBB"); // skipped (a load bracket is moved at the floor since option P of 2026-12-07)
  const r = await w.liquidator.flatten({ reason: "close-out", tradeDate: D });
  w.sim.advance(3_000);
  assert.equal(w.sim.heldQty("AAA") + w.sim.heldQty("BBB"), 0);
  assert.ok(!r.errors.some((e) => /log boom/.test(e)), r.errors.join("; "));
  assert.deepEqual(w.sim.sellLog.map((x) => x.symbol), ["BBB"], "the load position sold in round 1 after the moves, as without the throw");
});

test("group 1 and group 2, round 1 notes: a move phase that throws part way lists the moves it never tried as \"move phase failed\"; lookups that fail keep the old take-profit", async () => {
  // Since option A of 2026-12-07 the moves go through the lane, up to 4 at once: AAA to DDD are started together; BBB's send throws before
  // any request (no row: nothing went out), the other three go out; EEE and FFF are never tried. Every one is listed or has a row.
  const w = world();
  const six = ["AAA", "BBB", "CCC", "DDD", "EEE", "FFF"];
  for (const s of six) await normal(w, s, 10);
  const real = w.gate.replaceInLane.bind(w.gate);
  let n = 0;
  w.gate.replaceInLane = (async (...a: Parameters<typeof real>) => {
    if (++n === 2) throw new Error("replace threw");
    return real(...a);
  }) as typeof w.gate.replaceInLane;
  await w.liquidator.flatten({ reason: "close-out", tradeDate: D });
  w.sim.advance(3_000);
  assert.equal(six.reduce((t, s) => t + w.sim.heldQty(s), 0), 0, "sold anyway");
  assert.ok(w.logs.some((l) => l.e === "move_phase_failed"));
  const rows = w.rows().map((r) => r.symbol);
  const listed = w.skips()[0]!.skipped;
  assert.deepEqual(rows.sort(), ["AAA", "CCC", "DDD"], "a row for each that went out");
  assert.deepEqual(listed.map((s) => [s.symbol, s.why]).sort(), [["BBB", "move phase failed"], ["EEE", "move phase failed"], ["FFF", "move phase failed"]]);
  const q = world({ quotesFail: true });
  await normal(q, "AAA", 10);
  await q.liquidator.flatten({ reason: "close-out", tradeDate: D });
  q.sim.advance(3_000);
  assert.deepEqual(q.skips()[0]!.skipped, [{ symbol: "AAA", why: "quote read failed", oldLimit: 20.05 }]);
});
