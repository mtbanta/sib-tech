// The trailing stop's rules (Michael's approvals of 2026-11-30; src/trail.ts): the settings and their ranges, the price, the start, the distance,
// the step, the take-profit's gap, the wait after a refusal, the command, the posts, and which stop of an entry is in force.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TRAIL_CAPPED, TRAIL_PHASE, TRAIL_UNCAPPED_PHASE, formatTrail, isUncappedEntry, nextSpans, parseTrail, planRaise, stepUsd, stopBelow, stopInForce, storedTrail, takeGap, trailAt, trailLine, trailSuffix, uncappedSpans, uncappedTakeAt, whyNotWhole, RAISE_REQUESTS } from "../src/trail.ts";
import { parseCommand } from "../src/morning.ts";
import { armedLine, formatMorningLine, limitLines } from "../src/morning.ts";
import { BRACKET_PHASE } from "../src/bracket.ts";
import { LOAD_PHASE, LOAD_AFTERNOON_PHASE } from "../src/load-mode.ts";
import { BusyPlaceholder } from "../src/strategy.ts";
import { computeDay, knownOrderIds, replacedIds } from "../src/summary.ts";
import { pairBroken, pairStopLeg } from "../src/exit-pair.ts";
import { structuralCandidates } from "../src/moved-take-profit.ts";
import { bareRemainder, hasLiveExit, stopLeg } from "../src/risk.ts";
import { STORED_INFO_EVENTS } from "../src/run-log.ts";
import { RAISE_SALE_WAIT_MS } from "../src/sells.ts";
import { order, FakeBroker } from "./helpers.ts";
import { rig, D, settle } from "./rig.ts";
import { MemoryStore, setPhase, type DayRecord } from "../src/store.ts";

const NOW = Date.UTC(2026, 10, 2, 15, 0);
const DEF = { uncapped: true, distancePct: null, startPct: 0.5, stepPct: 0.25 };
const base = { avgFill: 100, currentStop: 99, takeProfit: 120, nowMs: NOW, distance: 1, startPct: 0.5, stepPct: 0.25 };
const tr = (a: number, b: number, ageA = 2_000, ageB = 1_000) => [{ price: a, atMs: NOW - ageA }, { price: b, atMs: NOW - ageB }];
const plan = (o: Partial<Parameters<typeof planRaise>[0]>) => planRaise({ ...base, trades: tr(100.5, 100.5), ...o });
const why = (o: Partial<Parameters<typeof planRaise>[0]>) => {
  const r = plan(o);
  return r.ok ? "ok" : r.why;
};

test("the proposal's example: bought 100.00, stop 99.00, trail 1%: at 100.50 the stop goes to 99.49, at 101.50 to 100.48", () => {
  const a = plan({});
  assert.ok(a.ok && a.plan.newStop === 99.49);
  const b = plan({ currentStop: 99.49, trades: tr(101.5, 101.5) });
  assert.ok(b.ok && b.plan.newStop === 100.48);
});

test("the price is the lower of the last two trades, both at most 10 s old by their own time; a third, older trade does not count; never a future print", () => {
  const r = plan({ trades: [{ price: 90, atMs: NOW - 5_000 }, ...tr(101.5, 100.6)] });
  assert.ok(r.ok && r.plan.price === 100.6 && r.plan.latest === 100.6 && r.plan.newStop === stopBelow(100.6, 1));
  const q = plan({ trades: tr(100.6, 103) });
  assert.ok(q.ok && q.plan.price === 100.6, "one odd high print cannot drag the stop up");
  assert.equal(why({ trades: tr(100.5, 100.5, 10_000, 10_000) }), "ok", "exactly 10 s");
  assert.equal(why({ trades: tr(100.5, 100.5, 10_001, 1_000) }), "trades too old");
  assert.equal(why({ trades: tr(100.5, 100.5, 2_000, 10_001) }), "trades too old");
  assert.equal(why({ trades: tr(100.5, 100.5, 2_000, -10_001) }), "trades too old", "a print from the future");
  assert.equal(why({ trades: tr(100.5, 100.5).slice(1) }), "no two trades");
  assert.equal(why({ trades: [] }), "no two trades");
  assert.equal(why({ trades: [{ price: 100.5, atMs: NaN }, { price: 100.5, atMs: NOW }] }), "trades too old");
});

test("start: exactly 0.5% over the fill counts, a cent under does not", () => {
  assert.equal(why({ trades: tr(100.5, 100.5) }), "ok");
  assert.equal(why({ trades: tr(100.49, 100.5) }), "not started");
  assert.equal(why({ trades: tr(101.99, 101.99), startPct: 2 }), "not started");
  assert.equal(why({ trades: tr(102, 102), startPct: 2 }), "ok");
});

test("the new stop is always strictly below the latest trade less the distance, to the cent, over many prices and distances", () => {
  for (let i = 0; i < 20_000; i++) {
    const price = Math.round((1 + ((i * 7919) % 50_000) / 100) * 100) / 100;
    const d = 0.5 + ((i * 31) % 151) / 100;
    const s = stopBelow(price, d);
    assert.ok(s < price * (1 - d / 100) - 1e-12, `${price} ${d} ${s}`);
    assert.ok(s > price * (1 - d / 100) - 0.02001);
    assert.ok(Math.abs(s * 100 - Math.round(s * 100)) < 1e-6);
  }
  assert.equal(stopBelow(100, 1), 98.99, "exactly 99.00: one cent lower again");
});

test("step: at least 0.25% of the fill and at least 1 cent above the current stop; only upward", () => {
  assert.equal(stepUsd(100, 0.25), 0.25);
  assert.equal(stepUsd(2, 0.25), 0.01);
  assert.equal(why({ currentStop: 99.24 }), "ok", "99.49 is exactly 0.25 above");
  assert.equal(why({ currentStop: 99.25 }), "step too small");
  assert.equal(why({ currentStop: 99.49 }), "step too small");
  assert.equal(why({ currentStop: 105 }), "step too small", "never lowered");
  assert.equal(why({ avgFill: 2, currentStop: 1.98, takeProfit: 2.4, trades: tr(2.02, 2.02) }), "ok");
});

test("the stop never goes closer to the take-profit than the larger of 10 cents and 0.5% of the price", () => {
  assert.equal(takeGap(10), 0.1);
  assert.equal(takeGap(20), 0.1);
  assert.equal(takeGap(100), 0.5);
  // 100.50: new stop 99.49; gap 0.5025.
  assert.equal(why({ takeProfit: 100.0 }), "ok");
  assert.equal(why({ takeProfit: 99.99 }), "too near the take-profit");
  // A cheap stock: 10 cents is the larger. Fill 10, price 10.10, new stop 9.99 (10.10 less 1% is 9.999), gap 0.10.
  const c = { avgFill: 10, currentStop: 9.9, trades: tr(10.1, 10.1) };
  assert.equal(why({ ...c, takeProfit: 10.09 }), "ok");
  assert.equal(why({ ...c, takeProfit: 10.08 }), "too near the take-profit");
  assert.equal(why({ trades: tr(100.5, 110), takeProfit: 100.02 }), "too near the take-profit", "the gap is of the higher print");
});

test("after a refusal: at least 10 s, and a full step above the refused try", () => {
  assert.equal(why({ currentStop: 98, refused: { stop: 99.24, atMs: NOW - 10_000 } }), "ok");
  assert.equal(why({ currentStop: 98, refused: { stop: 99.24, atMs: NOW - 9_999 } }), "waiting after a refusal");
  assert.equal(why({ currentStop: 98, refused: { stop: 99.25, atMs: NOW - 20_000 } }), "not a full step above the refused try");
});

test("unknown prices: no raise", () => {
  assert.equal(why({ avgFill: NaN }), "prices unknown");
  assert.equal(why({ currentStop: 0 }), "prices unknown");
  assert.equal(why({ takeProfit: 0 }), "prices unknown");
});

test("the command: Michael's ranges, each refusal names its range; `uncapped` takes no percent; anything else is refused", () => {
  assert.deepEqual(parseTrail(["on", "uncapped"]), { on: true, settings: DEF });
  assert.deepEqual(parseTrail(["on"]), { on: true, settings: { ...DEF, uncapped: false } });
  assert.deepEqual(parseTrail(["off"]), { on: false });
  assert.deepEqual(parseTrail("on uncapped step 0.1% distance 2% start 2%".split(" ")), { on: true, settings: { uncapped: true, distancePct: 2, startPct: 2, stepPct: 0.1 } });
  const err = (t: string) => (parseTrail(t.split(" ")) as any).error as string;
  assert.match(err("on uncapped 20%"), /takes no percent.*fixed at 20%/);
  assert.match(err("on uncapped 15%"), /takes no percent/);
  assert.match(err("on uncapped 15"), /takes no percent/);
  for (const [name, lo, hi] of [["distance", 0.5, 2], ["start", 0.25, 2], ["step", 0.1, 1]] as const) {
    for (const v of [lo, hi]) assert.ok("on" in parseTrail(["on", "uncapped", name, `${v}%`]), `${name} ${v}`);
    for (const v of [lo - 0.01, hi + 0.01]) assert.match(err(`on uncapped ${name} ${v.toFixed(2)}%`), new RegExp(`the ${name} must be from ${lo}% to ${hi}%`));
    assert.match(err(`on uncapped ${name} ${lo}`), /must be from/, "a percent sign is needed");
    assert.match(err(`on uncapped ${name}`), /got `nothing`/);
    assert.match(err(`on uncapped ${name} 1.001%`), /two decimals/);
  }
  assert.match(err("on uncapped step 0.2% step 0.3%"), /given twice/);
  for (const bad of ["", "on capped", "on distance", "off now", "maybe", "on uncapped uncapped", "on uncapped now"]) assert.ok(err(bad), bad);
  assert.deepEqual(parseCommand("Trail ON Uncapped"), { kind: "trail", on: true, settings: DEF });
  assert.deepEqual(parseCommand("trail off"), { kind: "trail", on: false });
  assert.equal(parseCommand("trail").kind, "trailInvalid");
  assert.equal(parseCommand("trail on uncapped 20%").kind, "trailInvalid");
});

const day = (phases: Record<string, string> = {}): DayRecord => ({ tradeDate: D, isTradingDay: true, openAt: new Date(Date.UTC(2026, 10, 2, 14, 30)), closeAt: new Date(Date.UTC(2026, 10, 2, 21, 0)), status: "approved", dayStartEquity: 20000, suggested: {} as any, limits: { maxPositionUsd: 250, dailyLossStopUsd: 500, maxTradesPerMinute: 60, borrowingCap: 1 } as any, decided: {}, liveList: null, phases });
const B = { [BRACKET_PHASE]: "stop 1.00 take 2.00" };

test("stored and read back; off on another value; only with a bracket; never on a load day or in a load window; capped not while its switch is off", () => {
  assert.equal(formatTrail(DEF), "on uncapped distance day start 0.50 step 0.25");
  assert.deepEqual(storedTrail(day({ [TRAIL_PHASE]: formatTrail(DEF) })), DEF);
  assert.equal(storedTrail(day()), null);
  assert.equal(storedTrail(day({ [TRAIL_PHASE]: "off" })), null);
  assert.equal(storedTrail(day({ [TRAIL_PHASE]: "on uncapped distance 3.00 start 0.50 step 0.25" })), null, "out of range in the database: off");
  const t = new Date(NOW);
  const on = { [TRAIL_PHASE]: formatTrail(DEF), ...B };
  assert.equal(trailAt(day(on), t)?.distance, 1, "the bracket's stop percent");
  assert.equal(trailAt(day({ ...on, [TRAIL_PHASE]: formatTrail({ ...DEF, distancePct: 0.8 }) }), t)?.distance, 0.8);
  assert.equal(trailAt(day({ [TRAIL_PHASE]: formatTrail(DEF) }), t), null, "no bracket");
  assert.equal(trailAt(day({ ...on, [LOAD_PHASE]: "on" }), t), null);
  assert.equal(trailAt(day({ ...on, [LOAD_AFTERNOON_PHASE]: "2026-11-02T17:00:00.000Z" }), new Date(Date.UTC(2026, 10, 2, 17, 5))), null, "in the afternoon load window");
  assert.ok(trailAt(day({ ...on, [LOAD_AFTERNOON_PHASE]: "2026-11-02T17:00:00.000Z" }), new Date(Date.UTC(2026, 10, 2, 18, 5))));
  assert.equal(uncappedTakeAt(day(on), t), 20);
  const capped = { ...on, [TRAIL_PHASE]: formatTrail({ ...DEF, uncapped: false }) };
  assert.equal(trailAt(day(capped), t), null);
  TRAIL_CAPPED.on = true;
  try {
    assert.ok(trailAt(day(capped), t));
    assert.equal(uncappedTakeAt(day(capped), t), null);
  } finally {
    TRAIL_CAPPED.on = false;
  }
});

test("an entry counts as uncapped only inside a stored span and with the take-profit the strategy set from it (a bracket of 20% before it does not)", () => {
  const at = (iso: string) => new Date(iso);
  let d = day(B);
  d = { ...d, phases: { ...d.phases, [TRAIL_UNCAPPED_PHASE]: nextSpans(d, true, at("2026-11-02T15:00:00.000Z")) } };
  assert.equal(nextSpans(d, true, at("2026-11-02T15:05:00.000Z")), d.phases[TRAIL_UNCAPPED_PHASE], "on again: the span goes on");
  const e = (createdAt: string, ref: number, tp: number) => ({ createdAt, referencePrice: ref, takeProfitPrice: tp });
  assert.ok(isUncappedEntry(d, e("2026-11-02T15:00:01.000Z", 13.37, 16.04)));
  assert.ok(!isUncappedEntry(d, e("2026-11-02T14:59:59.000Z", 13.37, 16.04)), "before the switch, even at 20%");
  assert.ok(!isUncappedEntry(d, e("2026-11-02T15:00:01.000Z", 13.37, 13.64)), "decided before the switch, written just after");
  d = { ...d, phases: { ...d.phases, [TRAIL_UNCAPPED_PHASE]: nextSpans(d, false, at("2026-11-02T16:00:00.000Z")) } };
  assert.ok(isUncappedEntry(d, e("2026-11-02T16:00:05.000Z", 100, 120)), "decided before the switch off, written just after");
  assert.ok(!isUncappedEntry(d, e("2026-11-02T16:00:11.000Z", 100, 120)));
  d = { ...d, phases: { ...d.phases, [TRAIL_UNCAPPED_PHASE]: nextSpans(d, true, at("2026-11-02T17:00:00.000Z")) } };
  assert.equal(uncappedSpans(d).length, 2);
  assert.ok(isUncappedEntry(d, e("2026-11-02T17:30:00.000Z", 100, 120)));
  assert.deepEqual(uncappedSpans(day({ [TRAIL_UNCAPPED_PHASE]: "junk" })), []);
  assert.equal(nextSpans(day(), false, at("2026-11-02T16:00:00.000Z")), "", "off, never on: nothing");
});

test("the strategy: uncapped replaces the bracket's take-profit for a normal entry, its stop stays; without a bracket nothing changes; a load entry never", () => {
  const sig = (opts: any) => {
    const s = new BusyPlaceholder(["AAA"], opts);
    let out: any = null;
    for (let i = 0; i < 13; i++) out = s.onTrade({ symbol: "AAA", price: 100 + i * 0.01, size: 1, time: new Date(NOW + i * 1000).toISOString() }) ?? out;
    return out;
  };
  const b = { stopPct: 1, takePct: 2 };
  const plain = sig({ normalExits: () => b });
  const far = sig({ normalExits: () => b, uncappedTake: () => 20 });
  assert.equal(far.stopPrice, plain.stopPrice);
  assert.equal(plain.takeProfitPrice, Math.round(plain.price * 1.02 * 100) / 100);
  assert.equal(far.takeProfitPrice, Math.round(far.price * 1.2 * 100) / 100);
  assert.deepEqual(sig({ uncappedTake: () => 20 }), sig({}));
  assert.deepEqual(sig({ loadActive: () => true, uncappedTake: () => 20, normalExits: () => b }), sig({ loadActive: () => true }));
});

test("the posts: line 7 of the limits list, the Armed line and the morning line, only when on", () => {
  const on = day({ ...B, [TRAIL_PHASE]: formatTrail(DEF), armed: "x" });
  assert.equal(trailLine(day(B)), null);
  assert.equal(limitLines(day(B)).includes("trail"), false);
  assert.equal(trailLine(on), "7. trail: on, uncapped (take-profit 20%), distance 1% (the bracket's stop), start 0.5%, step 0.25%; today only, not in a load window. Entries sent while it is on get that take-profit instead of the bracket's 2%");
  assert.ok(limitLines(on).split("\n").at(-1)!.startsWith("7. trail: on"));
  assert.ok(armedLine(on, 1, 20000).includes("; bracket: stop 1%, take-profit 2%; trail: uncapped (take-profit 20%), distance 1% (the bracket's stop), start 0.5%, step 0.25%."));
  assert.ok(formatMorningLine(on).includes("; trail: uncapped"));
  assert.equal(trailSuffix(day({ ...B, [TRAIL_PHASE]: "off" })), "");
  assert.match(trailLine(day({ ...B, [TRAIL_PHASE]: formatTrail(DEF), [LOAD_PHASE]: "on" }))!, /NOT used/);
});

// ------------------------------------------------ which stop is in force (every place) ------------------------------------------------
const leg = (id: string, o: any = {}) => order({ id, side: "sell", type: "stop", stopPrice: 99, qty: 10, status: "held", symbol: "AAA", groupId: "g", clientOrderId: `c-${id}`, ...o });
const tp = (o: any = {}) => order({ id: "tp", side: "sell", type: "limit", limitPrice: 120, qty: 10, status: "new", symbol: "AAA", groupId: "g", clientOrderId: "c-tp", orderClass: "bracket", ...o });
const entry = (legs: any[], o: any = {}) => order({ id: "e", clientOrderId: "cyrus-20261102-AAA-1", symbol: "AAA", side: "buy", qty: 10, filledQty: 10, filledAvgPrice: 100, status: "filled", orderClass: "bracket", groupId: "g", legs, ...o });

test("stopInForce: one stop is itself; a replaced one never beats its replacement, in any order; a rejected replacement replaced nothing; unchanged without replacements", () => {
  const a = leg("a");
  assert.equal(stopInForce([tp(), a]), a);
  assert.equal(stopInForce([tp()]), undefined);
  const old = leg("a", { status: "replaced" });
  const nu = leg("b", { replaces: "a", stopPrice: 101 });
  for (const legs of [[tp(), old, nu], [nu, old, tp()]]) assert.equal(stopInForce(legs)!.id, "b");
  for (const st of ["canceled", "filled", "expired"]) assert.equal(stopInForce([old, { ...nu, status: st }])!.id, "b", st);
  const rej = leg("b", { replaces: "a", status: "rejected" });
  assert.equal(stopInForce([leg("a"), rej])!.id, "a");
  assert.equal(stopInForce([rej, leg("a", { status: "filled", filledQty: 10 })])!.id, "a", "200 then rejected, the old stop filled");
  const c = leg("c", { replaces: "b", stopPrice: 102 });
  assert.equal(stopInForce([old, { ...nu, status: "replaced" }, c])!.id, "c", "a chain");
  const x = leg("x", { status: "canceled" });
  assert.equal(stopInForce([x, leg("y")]), x, "two unrelated stops: the first, as before trailing");
  assert.equal(stopLeg(entry([tp(), old, nu]))!.id, "b");
});

test("bareRemainder and hasLiveExit with a replaced stop beside its replacement: protected; a really lost one is bare exactly as today", () => {
  const old = leg("a", { status: "replaced" });
  const part = tp({ status: "partially_filled", filledQty: 3 });
  assert.equal(bareRemainder(entry([part, old, leg("b", { replaces: "a" })])), null);
  const gone = bareRemainder(entry([part, old, leg("b", { replaces: "a", status: "canceled", stopPrice: 101 })]));
  assert.ok(gone && gone.shares === 7 && gone.stop.stopPrice === 101, "the raised price");
  assert.ok(bareRemainder(entry([part, leg("a", { status: "canceled" })])), "no raise: as today");
  assert.ok(bareRemainder(entry([part, old])), "replaced and no successor known from anywhere: the loud side");
  assert.equal(hasLiveExit(entry([tp({ status: "canceled" }), old, leg("b", { replaces: "a" })])), true);
});

test("an exit pair's stop shown `replaced` is not a broken pair; a cancelled one is, as today", () => {
  const pair = (legs: any[]) => order({ id: "p", side: "sell", type: "limit", orderClass: "oco", clientOrderId: "cyrus-p-x", status: "new", qty: 5, limitPrice: 120, legs });
  assert.equal(pairBroken(pair([leg("a", { status: "replaced" })])), false);
  assert.equal(pairBroken(pair([leg("a", { status: "replaced" }), leg("b")])), false);
  assert.equal(pairBroken(pair([leg("a", { status: "replaced" }), leg("b", { status: "canceled" })])), true);
  assert.equal(pairStopLeg(pair([leg("a", { status: "replaced" }), leg("b")]))!.id, "b");
  assert.equal(pairBroken(pair([leg("a", { status: "canceled" })])), true);
  assert.equal(pairBroken({ ...pair([leg("a")]), filledQty: 1 }), true);
});

test("the summary: a raised stop counts once, as its own fill; a REJECTED replacement never hides the old stop's fill", () => {
  const buy = { filledAt: "2026-11-02T15:00:00Z" };
  const sold = { filledQty: 10, filledAvgPrice: 101, status: "filled", filledAt: "2026-11-02T15:10:00Z" };
  const raised = computeDay([entry([tp({ status: "canceled" }), leg("a", { status: "replaced" }), leg("b", { replaces: "a", ...sold })], buy)]);
  assert.equal(raised.sells, 1);
  assert.ok(Math.abs(raised.realized - 10) < 1e-9);
  const rejected = [entry([tp({ status: "canceled" }), leg("a", { ...sold }), leg("b", { replaces: "a", status: "rejected" })], buy)];
  assert.equal(computeDay(rejected).sells, 1);
  assert.ok(Math.abs(computeDay(rejected).realized - 10) < 1e-9);
  assert.deepEqual([...replacedIds(rejected)], []);
  assert.ok(knownOrderIds(rejected).has("a"));
});

test("the moves: a raised stop listed on its own beside its take-profit is not a second open sell (by its client id, or by the trail's record of its id)", () => {
  const pos = [{ symbol: "AAA", qty: 10, qtyAvailable: 0, marketValue: 1000, avgEntryPrice: 100, unrealizedPl: 0 }];
  const alone = (clientOrderId: string) => [tp(), leg("b", { clientOrderId })];
  assert.equal(structuralCandidates(pos, alone("cyrus-t-20261102-AAA-q")).candidates.length, 1);
  assert.equal(structuralCandidates(pos, alone("alpaca-own")).candidates.length, 0, "unknown: today's path");
  assert.equal(structuralCandidates(pos, alone("alpaca-own"), undefined, (o) => o.id === "b").candidates.length, 1);
  assert.equal(structuralCandidates(pos, [tp(), tp({ id: "tp2" })], undefined, () => true).candidates.length, 0, "a second limit is never left out");
});

test("whyNotWhole: the whole position is the entry's, its take-profit open and untouched, no other sell", () => {
  const p = { symbol: "AAA", qty: 10, takeId: "tp", stopId: "a" };
  const v = (held: number, open: any[]) => ({ positions: [{ symbol: "AAA", qty: held, qtyAvailable: 0, marketValue: 0, avgEntryPrice: 0, unrealizedPl: 0 }], open });
  assert.equal(whyNotWhole(v(10, [tp()]), p), null);
  assert.equal(whyNotWhole(v(10, [tp(), leg("a")]), p), null);
  assert.equal(whyNotWhole(v(10, [entry([tp(), leg("a")])]), p), null);
  assert.match(whyNotWhole(v(9, [tp()]), p)!, /9 held/);
  assert.match(whyNotWhole(v(11, [tp()]), p)!, /11 held/);
  assert.match(whyNotWhole(v(10, []), p)!, /not shown open/);
  assert.match(whyNotWhole(v(10, [tp({ filledQty: 1, status: "partially_filled" })]), p)!, /part filled/);
  assert.match(whyNotWhole(v(10, [tp({ status: "pending_cancel" })]), p)!, /pending_cancel/);
  assert.match(whyNotWhole(v(10, [tp({ qty: 9 })]), p)!, /take-profit/);
  assert.match(whyNotWhole(v(10, [tp(), leg("z")]), p)!, /another sell/);
});

// ------------------------------------------------ the command through the worker ------------------------------------------------
async function tradingDay(phases: Record<string, string> = {}) {
  const r = rig();
  await r.at("13:00:00");
  for (const [k, v] of Object.entries(phases)) await setPhase(r.store, D, k, v);
  return r;
}
const ask = async (r: any, text: string, t: string) => {
  const n = r.said("commands").length;
  r.ownerSays(text, t);
  await r.at(t);
  return r.said("commands").slice(n).join("\n") as string;
};

test("`trail on`: refused with no bracket set that day, refused without `uncapped`, refused on a load day; each with the reason, nothing stored", async () => {
  const r = await tradingDay();
  assert.match(await ask(r, "trail on uncapped", "15:00:00"), /Trailing not switched on: no `bracket stop X% take Y%` is set for today/);
  await setPhase(r.store, D, BRACKET_PHASE, "stop 1.00 take 2.00");
  assert.match(await ask(r, "trail on", "15:01:00"), /only `trail on uncapped` can be switched on until a real partial fill/);
  assert.match(await ask(r, "trail on distance 1%", "15:01:30"), /only `trail on uncapped`/);
  await setPhase(r.store, D, LOAD_PHASE, "on");
  assert.match(await ask(r, "trail on uncapped", "15:02:00"), /load day/);
  assert.match(await ask(r, "trail on uncapped 20%", "15:03:00"), /Not changed: `uncapped` takes no percent/);
  assert.equal((await r.store.getDay(D))!.phases[TRAIL_PHASE], undefined);
});

test("`trail on uncapped` and `trail off`: stored in today's record only, with the span; `status` shows it; `trail off` lists the open uncapped positions", async () => {
  const r = await tradingDay({ [BRACKET_PHASE]: "stop 1.00 take 2.00" });
  const on = await ask(r, "trail on uncapped", "15:00:00");
  assert.match(on, /Trailing on for today: uncapped \(take-profit 20%\), distance 1% \(the bracket's stop\), start 0.5%, step 0.25%\. Entries sent from now on get a take-profit 20% away instead of 2%; only they are trailed\./);
  const d = (await r.store.getDay(D))!;
  assert.equal(d.phases[TRAIL_PHASE], "on uncapped distance day start 0.50 step 0.25");
  assert.match(d.phases[TRAIL_UNCAPPED_PHASE]!, /^2026-11-02T15:00:0\d\.\d{3}Z>$/);
  const row = (n: number, sym: string, tp2: number, closedAt: string | null) => ({ clientOrderId: `cyrus-20261102-${sym}-${n}`, tradeDate: D, symbol: sym, qty: 1, referencePrice: 100, stopPrice: 99, takeProfitPrice: tp2, status: "filled" as const, alpacaOrderId: null, filledQty: 1, filledAvgPrice: 100, note: null, createdAt: "2026-11-02T15:10:00.000Z", ...(closedAt ? { closedAt } : {}) });
  await r.store.insertOrder(row(1, "BBB", 120, null));
  await r.store.insertOrder(row(2, "AAA", 120, null));
  await r.store.insertOrder(row(3, "CCC", 102, null));
  await r.store.insertOrder(row(4, "DDD", 120, "2026-11-02T15:20:00.000Z"));
  const off = await ask(r, "trail off", "15:30:00");
  assert.match(off, /Trailing off for today: no more raises, and new entries get the bracket's own take-profit\. Stops already raised stay where they are\. Open uncapped positions: AAA, BBB\./);
  assert.equal((await r.store.getDay(D))!.phases[TRAIL_PHASE], "off");
  assert.match((await r.store.getDay(D))!.phases[TRAIL_UNCAPPED_PHASE]!, /Z>2026-/);
  assert.match(await ask(r, "trail off", "15:31:00"), /\(it was not on\)/);
  assert.equal(uncappedTakeAt({ ...(await r.store.getDay(D))!, phases: {} }, new Date()), null, "another day starts off");
});

test("the numbers the design fixes, and every new row is stored", () => {
  assert.equal(RAISE_SALE_WAIT_MS, 1_000);
  assert.equal(RAISE_REQUESTS, 3);
  for (const e of ["trail_switch", "stop_raise", "stop_raise_ended", "stop_raise_wait", "stop_raise_late", "stop_raise_reverted", "stop_raise_checked"]) assert.ok(STORED_INFO_EVENTS.has(e), e);
  const src = readFileSync(new URL("../src/trail.ts", import.meta.url), "utf8");
  for (const line of ["RAISES_PER_MINUTE = 12", "RAISES_PER_5S = 3", "RAISE_MIN_REMAINING = 100", "RAISE_TIMEOUT_MS = 1_000", "RAISE_REFUSALS_MAX = 3", "RAISE_REFUSED_WAIT_MS = 10_000", "CLOSEOUT_QUIET_MS = 10_000", "UNCAPPED_TAKE_PCT = 20", "TRAIL_CAPPED = { on: false }"]) assert.ok(src.includes(line), line);
  assert.ok(!src.includes("waitKey: "), "a raise never makes entries give way");
  void FakeBroker; void settle; void MemoryStore;
});
