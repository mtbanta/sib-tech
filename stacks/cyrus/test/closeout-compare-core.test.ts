// The review script that compares the 2:30 close-out days with the 2:45 days (builds/session-tools/closeout-compare.mjs; Michael's request of
// 2026-12-22, evening), its measures against made-up rows with no network and no database. Reviews only: no trading code uses it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compareGroups, groupCloseouts, measureDay, type OrderRow, type StoredRow } from "../../../builds/session-tools/closeout-compare-core.mjs";

const DAY = "2026-12-22";
const OPEN = `${DAY}T14:30:00.000Z`;
const CLOSE = `${DAY}T21:00:00.000Z`;
const DUE = Date.parse(`${DAY}T20:30:00.000Z`);
const t = (s: number) => new Date(DUE + s * 1000).toISOString();
const row = (at: string, data: Record<string, unknown>): StoredRow => ({ at, data });
const closeout = (at: number, over: Record<string, unknown> = {}, due: string | null = t(0)) => row(t(at), { path: "close-out", flat: true, remaining: [], timing: { dueAt: due, triggeredAt: t(0) }, ...over });
const buy = (symbol: string, qty: number, price: number, at = t(-3600)): OrderRow => ({ symbol, side: "buy", type: "limit", status: "filled", filled_qty: String(qty), filled_avg_price: String(price), filled_at: at });
const sell = (symbol: string, qty: number, price: number, at: number, type = "limit", over: Partial<OrderRow> = {}): OrderRow => ({ symbol, side: "sell", type, status: "filled", filled_qty: String(qty), filled_avg_price: String(price), filled_at: t(at), ...over });
const stop = (symbol: string, price: number, cancelledAt: number): OrderRow => ({ symbol, side: "sell", type: "stop", status: "canceled", filled_qty: "0", filled_at: null, stop_price: String(price), canceled_at: t(cancelledAt) });
const file = (orders: OrderRow[], over = {}) => ({ from: OPEN, to: `${DAY}T21:05:00.000Z`, nested: false, complete: true, orders, ...over });
const day = (closeouts: StoredRow[], orders: OrderRow[] | null, liquidations: StoredRow[] = [], over = {}) => measureDay({ date: DAY, openAt: OPEN, closeAt: CLOSE, closeouts, liquidations, file: orders ? file(orders, over) : null });

test("one close-out: last sale, flat, the worst time without a stop, a leftover's market sale below its stop, and the session's result", () => {
  const d = day(
    [closeout(9)],
    [
      buy("AAA", 10, 20), sell("AAA", 10, 20.1, 2), stop("AAA", 19.9, 2.001), // one piece: the stop left with the fill
      buy("BBB", 5, 40), sell("BBB", 5, 40.2, 4.5), stop("BBB", 39.8, 3), // in pieces: the stop left at the first
      buy("CCC", 3, 10), stop("CCC", 9.9, 5), sell("CCC", 3, 9.8, 7, "market"), // the move did not fill: sold at market, below its stop
    ],
    [row(t(8), { flat: true, reason: "close-out" }), row(t(1), { flat: true, reason: "protective stop not confirmed" })],
  );
  const c = d.closeouts[0];
  assert.equal(d.ready && d.regular, true);
  assert.equal(c.minutesBeforeClose, 30);
  assert.deepEqual([c.lastSaleMs, c.flatMs, c.flatFrom], [7000, 8000, "liquidation_result"]);
  assert.deepEqual(c.positions.map((p: any) => [p.symbol, p.noStopMs]), [["AAA", 0], ["BBB", 1500], ["CCC", 2000]]);
  assert.deepEqual([c.worstNoStop, c.totalNoStopMs, c.noStopUnknown], [{ symbol: "CCC", ms: 2000, atLeast: false }, 3500, []]);
  assert.deepEqual([c.leftovers, c.marketSales], [[{ symbol: "CCC", qty: 3 }], { positions: 1, qty: 3 }]);
  assert.equal(c.belowStop.qty, 3);
  assert.ok(Math.abs(c.belowStop.usd - 0.3) < 1e-9);
  assert.ok(Math.abs(c.result.usd - (1 + 1 - 0.6)) < 1e-9);
  assert.deepEqual([c.result.entries, c.result.unbalanced], [3, []]);
});

test("a position with no stop seen leaving is named, never counted as 0; one whose own stop sold it is 0", () => {
  const c = day([closeout(9)], [buy("AAA", 1, 20), sell("AAA", 1, 20, 3), buy("BBB", 1, 20), sell("BBB", 1, 19.8, 1, "stop", { stop_price: "19.8" })]).closeouts[0];
  assert.deepEqual(c.noStopUnknown, ["AAA"]);
  assert.deepEqual(c.worstNoStop, { symbol: "BBB", ms: 0, atLeast: false });
});

test("flat: the close-out's own row when the sale stored none; a close-out that did not end flat has no time of flat", () => {
  assert.deepEqual([day([closeout(9)], []).closeouts[0].flatMs, day([closeout(9)], []).closeouts[0].flatFrom], [9000, "closeout_result"]);
  const c = day([closeout(9, { flat: false, remaining: ["AAA"] })], [], [row(t(8), { flat: false, reason: "close-out" })]).closeouts[0];
  assert.deepEqual([c.flatMs, c.stillHeld], [null, ["AAA"]]);
});

test("a close-out that failed is never a quiet day: what is still held counts in every measure (group 2 round 1, finding 1)", () => {
  // Nothing sold at all.
  const a = day([closeout(9, { flat: false, remaining: ["AAA"] })], [buy("AAA", 1, 10), stop("AAA", 9, 2)]);
  assert.deepEqual([a.closeouts[0].nothingHeld, a.closeouts[0].positions.length, a.closeouts[0].worstNoStop], [false, 1, { symbol: "AAA", ms: 7000, atLeast: true }]);
  const ga = compareGroups([a]).at230;
  assert.deepEqual([ga.nothingHeld, ga.notFlat, ga.stillHeld, ga.worstIsAtLeast, ga.lastSaleMs], [[], [DAY], 1, true, null]);
  // One sold in one piece, one still held 10 minutes later with its stop gone.
  const b = day([closeout(600, { flat: false, remaining: [{ symbol: "BBB", qty: 1 }] })], [buy("AAA", 1, 10), sell("AAA", 1, 11, 2), stop("AAA", 9, 2), buy("BBB", 1, 10), stop("BBB", 9, 3)], [], {}).closeouts[0];
  assert.deepEqual([b.positions.length, b.stillHeld, b.worstNoStop], [2, ["BBB"], { symbol: "BBB", ms: 597_000, atLeast: true }]);
  // Still held with its stop never seen leaving: named, not 0. Not flat with nothing named: still not a quiet day.
  assert.deepEqual(day([closeout(9, { flat: false, remaining: ["AAA"] })], []).closeouts[0].noStopUnknown, ["AAA"]);
  const g = compareGroups([day([closeout(9, { flat: false })], [])]).at230;
  assert.deepEqual([g.nothingHeld, g.notFlat], [[], [DAY]]);
  // Truly nothing held.
  assert.equal(day([closeout(1)], []).closeouts[0].nothingHeld, true);
});

test("a retry joins the close-out that was not flat; after a flat one, a row with no due time is a close-out of its own", () => {
  const retry = closeout(60, { path: "retry" }, null);
  const joined = groupCloseouts([retry, closeout(9, { flat: false, remaining: ["AAA"] })]);
  assert.deepEqual(joined.map((g) => [g.retries, g.flat, g.endMs - DUE, g.remaining]), [[1, true, 60_000, []]]);
  assert.equal(groupCloseouts([closeout(9), retry]).length, 2);
  assert.equal(groupCloseouts([closeout(9), retry])[1]!.fromDue, false);
});

test("sessions: each close-out's result counts only the fills since the one before; shares bought and not sold are named", () => {
  const mid = row(t(-7200 + 8), { path: "midday", flat: true, remaining: [], timing: { dueAt: t(-7200) } });
  const d = day([closeout(9), mid], [buy("AAA", 1, 10, t(-9000)), sell("AAA", 1, 11, -7195), stop("AAA", 9, -7195), buy("BBB", 2, 10), sell("BBB", 1, 12, 3), stop("BBB", 9, 3)]);
  assert.deepEqual(d.closeouts.map((c: any) => [c.minutesBeforeClose, c.result.usd, c.result.unbalanced]), [[null, 1, []], [30, -8, ["BBB"]]]);
});

test("a day that cannot be measured says why: nothing stored, no file, nested, incomplete, too short", () => {
  assert.equal(day([], []).why, "no close-out stored yet");
  assert.equal(day([closeout(9)], null).why, "no order file for the day");
  assert.match(day([closeout(9)], [], [], { nested: true }).why, /nested/);
  assert.match(day([closeout(9)], [], [], { complete: false }).why, /not complete/);
  assert.match(day([closeout(9)], [], [], { to: t(5) }).why, /does not cover/);
  assert.equal(day([closeout(9)], [], [], { to: t(5) }).ready, false);
});

test("the comparison: grouped by the stored due time (a half day's 11:30 AM too); a close-out with nothing held gives no times", () => {
  const held = [buy("AAA", 1, 10), sell("AAA", 1, 11, 4), stop("AAA", 9, 3)];
  const half = measureDay({ date: "2026-12-24", openAt: OPEN, closeAt: t(1800), closeouts: [closeout(6)], liquidations: [], file: file(held) });
  const at245 = (orders: OrderRow[]) => measureDay({ date: "2026-12-21", openAt: OPEN, closeAt: t(900), closeouts: [closeout(12)], liquidations: [], file: file(orders) });
  const g = compareGroups([half, at245(held), at245([]), day([], [])]);
  assert.deepEqual([g.at230.days, g.at230.lastSaleMs, g.at230.flatMs], [["2026-12-24"], { n: 1, lowest: 4000, median: 4000, highest: 4000 }, { n: 1, lowest: 6000, median: 6000, highest: 6000 }]);
  assert.deepEqual([g.at245.days.length, g.at245.nothingHeld.length, g.at245.lastSaleMs?.n, g.at245.resultUsd?.n], [2, 1, 1, 1]);
});

test("the script reads only: a read-only transaction, selects, no call to Alpaca, and only a scratch folder's files", () => {
  const src = readFileSync(new URL("../../../builds/session-tools/closeout-compare.mjs", import.meta.url), "utf8");
  assert.match(src, /begin read only/);
  assert.doesNotMatch(src, /fetch\(|\b(insert into|update \w+ set|delete from)\b/i);
  assert.doesNotMatch(src, /writeFile/);
});
