// Michael's item 2 of 2026-12-11 (evening), the daily summary's wording: the refusal list includes "market is closed" refusals, and the "fresh
// stops" line says what it counts (piece d cases apart from other new stops). Counting and words only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkEntry } from "../src/limits.ts";
import { MARKET_CLOSED_REASON, formatSummary, refusalsShown, stopGapLine } from "../src/summary.ts";
import { StopGapMeter } from "../src/stop-gap.ts";

const D = "2026-11-02";
const dayRec = { tradeDate: D, isTradingDay: true, openAt: new Date(`${D}T14:30:00Z`), closeAt: new Date(`${D}T21:00:00Z`), status: "approved", dayStartEquity: 20000, suggested: {}, limits: { maxPositionUsd: 500, dailyLossStopUsd: 500, maxTradesPerMinute: 100, borrowingCap: 1 }, decided: {}, liveList: [], phases: {} } as never;
const summary = (refusals: Array<{ reason: string; count?: number }>, stopGap: any = null) =>
  formatSummary({ day: dayRec, stored: [], refusals: refusals.map((r) => ({ tradeDate: D, symbol: r.count ? "(many)" : "AAA", reason: r.reason, detail: r.count ? { count: r.count } : {} })) as never, alpacaOrders: [], account: { equity: 20000 } as never, peak: null, stop: null, flat: true, stopGap });
const refusedLine = (text: string) => text.split("\n").find((l) => l.startsWith("- Refused entries:"))!;

test("the gate's refusal reason while the market is closed is the one the summary looks for", () => {
  const d = checkEntry({ symbol: "AAA", price: 10, limits: { maxPositionUsd: 500, dailyLossStopUsd: 500, maxTradesPerMinute: 100, borrowingCap: 1 }, stopFlag: false, marketOpen: false, minutesSinceOpen: 30, minutesToClose: 120, tradesLastMinute: 0, heldSymbols: new Set(), dayStartEquity: 20000, equity: 20000, grossExposure: 0, priceAgeSeconds: 1 });
  assert.deepEqual(d, { ok: false, reason: MARKET_CLOSED_REASON });
});

test("the refusal list: the five most frequent as before, then \"market is closed\" when it is not among them; the total counts every refusal", () => {
  const rows = [
    { reason: "already holding or entry working", count: 4462 },
    { reason: "second mid-day pause", count: 1447 },
    { reason: "too close to the close", count: 1377 },
    { reason: "first mid-day pause", count: 1244 },
    { reason: "first minutes after the open", count: 197 },
    { reason: "still working", count: 3 },
    { reason: MARKET_CLOSED_REASON },
    { reason: MARKET_CLOSED_REASON },
    { reason: MARKET_CLOSED_REASON },
    { reason: MARKET_CLOSED_REASON },
  ];
  assert.equal(
    refusedLine(summary(rows)),
    "- Refused entries: 8734 (already holding or entry working: 4462; second mid-day pause: 1447; too close to the close: 1377; first mid-day pause: 1244; first minutes after the open: 197; market is closed: 4; other reasons: 3)",
  );
  // Among the five already: listed once, in its place.
  assert.equal(refusedLine(summary([{ reason: "a", count: 9 }, { reason: MARKET_CLOSED_REASON, count: 5 }])), "- Refused entries: 14 (a: 9; market is closed: 5)");
  // None of them: the list is as before.
  assert.equal(refusedLine(summary([{ reason: "a", count: 9 }, { reason: "b", count: 3 }])), "- Refused entries: 12 (a: 9; b: 3)");
  assert.equal(refusedLine(summary([])), "- Refused entries: 0");
  assert.deepEqual(refusalsShown(new Map([["x", 1], ["y", 2], ["z", 3], ["v", 4], ["w", 5], ["u", 6]])), [["u", 6], ["w", 5], ["v", 4], ["z", 3], ["y", 2]]);
});

test("the fresh stops line: piece d cases (a capped entry kept after a partial fill at the 5-second limit) counted in their own sentence, apart from the fresh stops after a partial take-profit", () => {
  const m = new StopGapMeter();
  m.startDay(D, null);
  for (let i = 0; i < 9; i++) m.onFreshStop({ shares: i === 0 ? 7 : 9, cappedPartial: true });
  m.onFreshStop({ shares: 5, cappedPartial: false });
  m.onFreshStop({ shares: 3 });
  m.settle(0);
  const g = m.saved();
  assert.deepEqual([g.freshStops, g.freshStopShares, g.cappedPartialStops, g.cappedPartialStopShares], [11, 87, 9, 79]);
  assert.equal(stopGapLine(g), "- Fresh stops after a partial take-profit: 2 placed (8 shares); no remainder sold at market at that step.\n- Capped entries partly filled at the 5-second limit and kept with a fresh stop or exit pair: 9 (79 shares).");
  // Friday 2026-12-11's case: all nine were piece d.
  assert.equal(stopGapLine({ sales: 0, shares: 0, wouldHaveFilled: 0, unmeasured: 0, dollarsVsWaiting: 0, freshStops: 9, freshStopShares: 79, cappedPartialStops: 9, cappedPartialStopShares: 79 }), "- Fresh stops after a partial take-profit: none placed today, and no remainder sold at market at that step.\n- Capped entries partly filled at the 5-second limit and kept with a fresh stop or exit pair: 9 (79 shares).");
  // An older saved day without the new counts reads as before, with none counted apart.
  assert.equal(stopGapLine({ sales: 0, shares: 0, wouldHaveFilled: 0, unmeasured: 0, dollarsVsWaiting: 0, freshStops: 2, freshStopShares: 4 }), "- Fresh stops after a partial take-profit: 2 placed (4 shares); no remainder sold at market at that step.\n- Capped entries partly filled at the 5-second limit and kept with a fresh stop or exit pair: none.");
  // The daily summary carries the line.
  assert.ok(summary([], g).includes(stopGapLine(g)));
});

test("the piece d counts survive a restart (the saved totals carried into the new meter) and start again on a new day", () => {
  const a = new StopGapMeter();
  a.startDay(D, null);
  a.onFreshStop({ shares: 4, cappedPartial: true });
  a.settle(0);
  const b = new StopGapMeter();
  b.startDay(D, a.saved());
  b.onFreshStop({ shares: 2, cappedPartial: true });
  b.onFreshStop({ shares: 1 });
  assert.deepEqual([b.totals().freshStops, b.totals().freshStopShares, b.totals().cappedPartialStops, b.totals().cappedPartialStopShares], [3, 7, 2, 6]);
  b.startDay("2026-11-03", null);
  assert.equal(b.totals().cappedPartialStops, undefined);
  assert.match(stopGapLine(b.totals()), /exit pair: none\.$/);
});
