// The shadow watch's opening-price record (Michael, 2026-12-14, night; records only): "the shadow watch stores both opening prices for every
// watched name, the IEX day bar's open and the first trade at or after 8:30, and records whether using the other one would have changed each
// name's qualification." Paper trading only; research input for a human decision, never an instruction to act.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AlpacaData } from "../src/alpaca-data.ts";
import { shouldStoreEvent } from "../src/run-log.ts";
import type { Bar } from "../src/screen.ts";
import {
  OPEN_TRADE_MAX_PAGES,
  OPEN_TRADE_READ_LIMIT_MS,
  OPEN_TRADE_SPAN_ENDS_MS,
  OPEN_TRADE_TRY_WAITS_MS,
  PRESETS,
  ShadowWatch,
  compareOpens,
  firstTradesFromPage,
  wouldBeList,
  type NameRead,
  type PassContext,
  type Round,
  type ShadowDeps,
  type SnapshotAnswer,
} from "../src/shadow-watch.ts";

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const OPEN = Date.parse("2026-12-14T14:30:00Z"); // 8:30 AM CT
const iso = (t: number) => new Date(t).toISOString();
const conservative = PRESETS.find((p) => p.name === "conservative")!;
const read = (over: Partial<NameRead>): NameRead => ({ p: 50, tt: OPEN + 60_000, dayO: 49, dayT: "2026-12-14T05:00:00Z", dayV: 100_000, dayVW: 49.5, mT: null, mL: null, ...over });
const round = (at: number, reads: Record<string, Partial<NameRead>>, ok = true): Round => ({ at, ok, reads: new Map(Object.entries(reads).map(([s, r]) => [s, read(r)])) });
const base = { kind: "open" as const, openAtMs: OPEN, windowStartMs: OPEN, endMs: OPEN + 15 * 60_000, tradeDate: "2026-12-14", ceilingUsd: 200, cushionFraction: null, size: 30, pollMs: 15_000 };

test("firstTradesFromPage: each symbol's earliest priced trade; bad entries and odd shapes are left out", () => {
  const m = firstTradesFromPage({ trades: { A: [{ t: iso(OPEN + 5_000), p: 10.2 }, { t: iso(OPEN + 1_000), p: 10.1 }], B: [{ t: "bad", p: 5 }, { t: iso(OPEN), p: 0 }, { t: iso(OPEN + 2_000), p: 5.5 }], C: "x", D: [] } });
  assert.deepEqual([...m], [["A", { p: 10.1, t: OPEN + 1_000 }], ["B", { p: 5.5, t: OPEN + 2_000 }]]);
  assert.equal(firstTradesFromPage({}).size, 0);
  assert.equal(firstTradesFromPage({ trades: null } as never).size, 0);
});

test("wouldBeList: openRefs replaces the day bar's open for the names it holds (kind open only); the outcomes collector changes nothing in the result", () => {
  // Aggressive: up more than 0.3%, no hold. A: day bar open 49.9, now 50 (+0.2%, not up enough); its first trade 49.8 makes it +0.4%.
  const rs = [round(OPEN + 15 * 60_000, { A: { p: 50, dayO: 49.9, tt: OPEN + 14 * 60_000 }, B: { p: 50, dayO: 49, tt: OPEN + 14 * 60_000 } })];
  const o = { ...base, preset: PRESETS.find((p) => p.name === "aggressive")!, endMs: OPEN + 15 * 60_000 + 5_000 };
  const plain = wouldBeList(["A", "B"], rs, o);
  const out: Record<string, string> = {};
  assert.deepEqual(wouldBeList(["A", "B"], rs, { ...o, outcomes: out }), plain, "the collector does not change the result");
  assert.deepEqual(plain.list.map((x) => x.symbol), ["B"]);
  assert.deepEqual(out, { A: "not up enough", B: "qualified" });
  const of: Record<string, string> = {};
  const alt = wouldBeList(["A", "B"], rs, { ...o, openRefs: new Map([["A", 49.8]]), outcomes: of });
  assert.deepEqual(alt.list.map((x) => x.symbol).sort(), ["A", "B"]);
  assert.deepEqual(of, { A: "qualified", B: "qualified" });
  // The pause window ignores openRefs (its reference is the window's first round).
  const p = { ...o, kind: "pause" as const, windowStartMs: OPEN, endMs: OPEN + 15 * 60_000 };
  assert.deepEqual(wouldBeList(["A"], rs, { ...p, openRefs: new Map([["A", 1]]) }), wouldBeList(["A"], rs, p));
});

test("compareOpens: both prices for every name, the names whose qualification changes with both outcomes, and the list difference", () => {
  const at = OPEN + 15 * 60_000;
  const rs = [round(at, { A: { p: 50, dayO: 49.6, tt: at - 60_000 }, B: { p: 50, dayO: 49, tt: at - 60_000 }, C: { p: 50, dayO: 49, tt: at - 60_000 }, D: { p: 50, dayO: 49, tt: at - 60_000 } })];
  const firsts = new Map([["A", { p: 49.4, t: OPEN + 2_000 }], ["B", { p: 49.9, t: OPEN + 30_000 }], ["D", { p: 49, t: OPEN + 1_000 }], ["Z", { p: 1, t: OPEN }]]);
  const c = compareOpens(["A", "B", "C", "D"], rs, { ...base, endMs: at + 5_000 }, firsts);
  assert.deepEqual(c.opens, { A: [49.6, 49.4, 2], B: [49, 49.9, 30], C: [49, null, null], D: [49, 49, 1] }, "Z is not watched; C has no first trade");
  assert.equal(c.differ, 2);
  assert.equal(c.maxAbsDiffPct, 1.837); // B: 49 to 49.9
  assert.equal(c.medianAbsDiffPct, 0.403); // A: 49.6 to 49.4, the middle of 0, 0.403, 1.837
  const cons = c.presets.conservative!;
  // Conservative (up more than 1%, hold 5 minutes): no name qualifies either way here (one round, no minute bar), so nothing changes.
  assert.deepEqual([cons.changed, cons.dayBar.qualified, cons.firstTrade.qualified], [[], 0, 0]);
  const agg = c.presets.aggressive!; // up more than 0.3%, no hold
  assert.deepEqual(agg.changed, ["B dayBar: qualified; firstTrade: not up enough"], "A qualifies both ways; C has no first trade so it never shows; D's prices are equal");
  assert.deepEqual([agg.dayBar, agg.firstTrade], [{ qualified: 4, listed: 4 }, { qualified: 3, listed: 3 }]);
  assert.deepEqual([agg.listAdded, agg.listRemoved], [[], ["B"]]);
});

test("compareOpens: a day bar from another day is not today's open; the name keeps its first trade and is left out of the differences", () => {
  const at = OPEN + 15 * 60_000;
  const rs = [round(at, { A: { p: 50, dayO: 49.6, tt: at - 60_000 }, B: { p: 50, dayO: 40, dayT: "2026-12-11T05:00:00Z", tt: at - 60_000 } })];
  const firsts = new Map([["A", { p: 49.4, t: OPEN + 2_000 }], ["B", { p: 49.9, t: OPEN + 3_000 }]]);
  const c = compareOpens(["A", "B"], rs, { ...base, endMs: at + 5_000 }, firsts);
  assert.deepEqual(c.opens, { A: [49.6, 49.4, 2], B: [null, 49.9, 3] });
  assert.equal(c.differ, 1, "only A has both prices");
  assert.equal(c.medianAbsDiffPct, 0.403);
  assert.equal(c.maxAbsDiffPct, 0.403);
});

// ---------------- the watch with the record (fake clock, fake reads) ----------------

const syms = Array.from({ length: 150 }, (_, i) => `S${String(i).padStart(3, "0")}`.replace(/\d/g, (d) => "ABCDEFGHIJ"[Number(d)]!));
const bar = (c: number): Bar[] => Array.from({ length: 5 }, (_, i) => ({ t: `2026-12-0${i + 1}T05:00:00Z`, o: c, h: c, l: c, c, v: 5_000_000 }));
type TradesCall = { at: number; names: number; start: string; end: string; token: string | null; timeoutMs: number };
function harness(trades?: (call: TradesCall) => Promise<SnapshotAnswer>, over: Partial<ShadowDeps> = {}, opts: { busyAfterList?: boolean } = {}) {
  let now = OPEN - 14 * 60_000;
  let clockMs = 0;
  const logs: Array<{ level: string; event: string; at: number; data?: Record<string, unknown> }> = [];
  const calls: TradesCall[] = [];
  const sleeps: number[] = [];
  let busy = false;
  const deps: ShadowDeps = {
    enabled: true,
    watchSetSize: 300,
    minDollarVolume: 100_000_000,
    now: () => new Date(now),
    log: (level, event, data) => void logs.push({ level, event, at: now, ...(data ? { data } : {}) }),
    universe: async () => syms,
    dailyBars: async (s) => new Map(s.map((x) => [x, bar(50)])),
    tradableSymbols: async () => new Set(syms),
    snapshots: async (s) => ({ body: Object.fromEntries(s.map((x) => [x, { latestTrade: { p: 51, t: new Date(now).toISOString() }, dailyBar: { o: 50, t: "2026-12-14T05:00:00Z", v: 1000, vw: 50.5 }, minuteBar: { t: new Date(now - (now % 60_000)).toISOString(), l: 50.5 } }])), rateRemaining: 150 }),
    busy: () => busy || (Boolean(opts.busyAfterList) && logs.some((l) => l.event === "shadow_list")),
    clock: () => clockMs,
    sleep: async (n) => void sleeps.push(n),
    ...(trades
      ? {
          trades: async (s, start, end, token, timeoutMs) => {
            const call = { at: now, names: s.length, start, end, token, timeoutMs };
            calls.push(call);
            return trades(call);
          },
        }
      : {}),
    ...over,
  };
  const sw = new ShadowWatch(deps);
  const ctx: PassContext = { date: "2026-12-14", openAt: new Date(OPEN), closeAt: new Date(OPEN + 390 * 60_000), loadDay: false, approved: true, pauses: [new Date(Date.parse("2026-12-14T16:30:00Z"))], ceilingUsd: 200, cushionFraction: null, liveList: ["SAAA", "SAAB"] };
  const flush = async () => { for (let i = 0; i < 200; i++) await Promise.resolve(); };
  const run = async (until: number) => {
    while (now <= until) {
      sw.onPass(ctx);
      await flush();
      now += 5_000;
    }
  };
  return { sw, ctx, logs, calls, sleeps, run, flush, setBusy: (b: boolean) => void (busy = b), addClock: (n: number) => void (clockMs += n) };
}
const rowOf = <T extends { event: string }>(logs: T[], event: string): T[] => logs.filter((l) => l.event === event);
// Each name trades first at 2 s after the open (even positions) or 20 s (odd); the first trade 49.9 (even) or 50.2 (odd).
const firstAt = (s: string) => (syms.indexOf(s) % 2 === 0 ? { t: OPEN + 2_000, p: 49.9 } : { t: OPEN + 20_000, p: 50.2 });
const page = (names: string[], from: number, to: number) => Object.fromEntries(names.map((s) => [s, firstAt(s)]).filter(([, f]) => (f as { t: number }).t >= from && (f as { t: number }).t < to).map(([s, f]) => [s, [{ t: iso((f as { t: number }).t), p: (f as { p: number }).p }, { t: iso((f as { t: number }).t + 500), p: 99 }]]));
const symbolsOf = (n: number) => syms.slice(0, n);

test("the normal day: after the 8:45 row, the read takes the spans in turn (paged), and one comparison row holds both prices for every name", async () => {
  const h = harness(async (c) => {
    const from = Date.parse(c.start);
    const to = Date.parse(c.end);
    const names = symbolsOf(150).filter((s) => !(from > OPEN && firstAt(s).t < from)); // the names the builder still asks for
    // Span 1 comes in two pages: the first half of the names, then the rest.
    if (from === OPEN && c.token === null) return { body: { trades: page(names.slice(0, 75), from, to), next_page_token: "p2" }, rateRemaining: 180 };
    if (from === OPEN) return { body: { trades: page(names.slice(75), from, to), next_page_token: null }, rateRemaining: 179 };
    return { body: { trades: page(names, from, to) }, rateRemaining: 178 };
  });
  await h.run(OPEN + 16 * 60_000);
  await h.flush();
  const list = rowOf(h.logs, "shadow_list");
  assert.equal(list.length, 1);
  assert.ok(h.calls.every((c) => c.at >= list[0]!.at), "no trades read before the open window's row");
  assert.deepEqual(h.calls.map((c) => [Date.parse(c.start) - OPEN, Date.parse(c.end) - OPEN, c.names, c.token]), [
    [0, OPEN_TRADE_SPAN_ENDS_MS[0], 150, null],
    [0, OPEN_TRADE_SPAN_ENDS_MS[0], 150, "p2"],
    [OPEN_TRADE_SPAN_ENDS_MS[0], OPEN_TRADE_SPAN_ENDS_MS[1], 75, null],
  ], "span 2 only for the 75 names with no trade in span 1; no span 3 (none left)");
  assert.ok(h.calls.every((c) => c.timeoutMs <= 10_000 && c.timeoutMs >= 1_000));
  const rows = rowOf(h.logs, "shadow_open_compare");
  assert.equal(rows.length, 1);
  const r = rows[0]!.data!;
  assert.equal(r.watchSet, 150);
  assert.equal(r.found, 150);
  assert.deepEqual([r.unknown, r.none, r.requests, r.minRateRemaining], [[], [], 3, 178]);
  assert.deepEqual(r.spans, [{ fromS: 0, toS: 10, names: 150, found: 75, pages: 2, complete: true }, { fromS: 10, toS: 60, names: 75, found: 75, pages: 1, complete: true }]);
  const opens = r.opens as Record<string, unknown[]>;
  assert.equal(Object.keys(opens).length, 150);
  assert.deepEqual(opens.SAAA, [50, 49.9, 2]);
  assert.deepEqual(opens.SAAB, [50, 50.2, 20]);
  assert.equal(r.differ, 150);
  // Every snapshot read 51 against a day bar open of 50 (+2%); the first trade 49.9 makes it +2.2%, 50.2 makes it +1.59%: both qualify for
  // both presets, so no name changes; the lists are the same.
  for (const p of ["conservative", "aggressive"]) {
    const x = (r.presets as Record<string, { changed: string[]; listAdded: string[]; listRemoved: string[] }>)[p]!;
    assert.deepEqual([x.changed, x.listAdded, x.listRemoved], [[], [], []], p);
  }
});

test("a name whose trades run onto a later page keeps its earliest trade (a later page never replaces it)", async () => {
  const h = harness(async (c) => {
    const from = Date.parse(c.start);
    const names = symbolsOf(150);
    if (from !== OPEN) return { body: { trades: {} }, rateRemaining: null };
    // Page 1: every name, SAAA at 2 s for 49.7; page 2: SAAA again, later and at another price (the 10,000-trade limit is shared by all names).
    if (c.token === null) return { body: { trades: { ...Object.fromEntries(names.map((x) => [x, [{ t: iso(OPEN + 5_000), p: 50.1 }]])), SAAA: [{ t: iso(OPEN + 2_000), p: 49.7 }] }, next_page_token: "p2" }, rateRemaining: null };
    return { body: { trades: { SAAA: [{ t: iso(OPEN + 8_000), p: 52 }] }, next_page_token: null }, rateRemaining: null };
  });
  await h.run(OPEN + 16 * 60_000);
  await h.flush();
  const r = rowOf(h.logs, "shadow_open_compare")[0]!.data!;
  assert.deepEqual((r.opens as Record<string, unknown[]>).SAAA, [50, 49.7, 2]);
  assert.deepEqual((r.opens as Record<string, unknown[]>).SAAB, [50, 50.1, 5]);
});

test("the open window's row is the same with the record as without it", async () => {
  const a = harness(async () => ({ body: { trades: {} }, rateRemaining: null }));
  const b = harness();
  await a.run(OPEN + 16 * 60_000);
  await b.run(OPEN + 16 * 60_000);
  const strip = (logs: typeof a.logs) => logs.filter((l) => l.event !== "shadow_open_compare").map((l) => [l.event, l.at, l.data]);
  assert.deepEqual(strip(a.logs), strip(b.logs));
  assert.equal(rowOf(b.logs, "shadow_open_compare").length, 0, "no trades read given: no record");
});

test("no trade anywhere: all three spans are read in full, and every name is 'none'", async () => {
  const h = harness(async () => ({ body: { trades: {} }, rateRemaining: null }));
  await h.run(OPEN + 16 * 60_000);
  await h.flush();
  assert.equal(h.calls.length, 3);
  assert.equal(Date.parse(h.calls[2]!.end) - OPEN, 15 * 60_000 + 5_000, "the last span ends at the open window's deadline");
  const r = rowOf(h.logs, "shadow_open_compare")[0]!.data!;
  assert.equal((r.none as string[]).length, 150);
  assert.deepEqual([r.found, r.unknown, r.differ, r.medianAbsDiffPct], [0, [], 0, null]);
});

test("bounds: a failing page is tried at most 3 times, waiting 2 s then 4 s; then the span stops, its names are unknown, and no later span is read", async () => {
  const h = harness(async () => { throw new Error("Alpaca data /v2/stocks/trades answered 429"); });
  await h.run(OPEN + 16 * 60_000);
  await h.flush();
  assert.equal(h.calls.length, 3);
  assert.deepEqual(h.sleeps, [...OPEN_TRADE_TRY_WAITS_MS]);
  const r = rowOf(h.logs, "shadow_open_compare")[0]!.data!;
  assert.deepEqual(r.spans, [{ fromS: 0, toS: 10, names: 150, found: 0, pages: 0, complete: false, cause: "http 429" }]);
  assert.equal((r.unknown as string[]).length, 150);
  assert.deepEqual(r.none, []);
});

test("bounds: at most 5 pages a span; the names not reached are unknown", async () => {
  let n = 0;
  const h = harness(async (c) => {
    const one = syms[n++]!;
    return { body: { trades: page([one], Date.parse(c.start), Date.parse(c.end) + 60_000), next_page_token: `t${n}` }, rateRemaining: null };
  });
  await h.run(OPEN + 16 * 60_000);
  await h.flush();
  assert.equal(h.calls.length, OPEN_TRADE_MAX_PAGES);
  const r = rowOf(h.logs, "shadow_open_compare")[0]!.data!;
  assert.deepEqual(r.spans, [{ fromS: 0, toS: 10, names: 150, found: 5, pages: 5, complete: false, cause: "page limit" }]);
  assert.equal((r.unknown as string[]).length, 145);
});

test("bounds: the whole read stops at 60 s, and each request's own limit shrinks to the time left (never below 1 s)", async () => {
  let h: ReturnType<typeof harness>;
  h = harness(async () => {
    h.addClock(25_000);
    throw new Error("Alpaca data /v2/stocks/trades answered 500");
  });
  await h.run(OPEN + 16 * 60_000);
  await h.flush();
  assert.deepEqual(h.calls.map((c) => c.timeoutMs), [10_000, 10_000, 10_000], "0 s, 25 s and 50 s in: 10 s each (50 s in, 10 s are left)");
  assert.equal(OPEN_TRADE_READ_LIMIT_MS, 60_000);
  const r = rowOf(h.logs, "shadow_open_compare")[0]!.data!;
  assert.equal((r.spans as Array<{ cause: string }>)[0]!.cause, "http 500");
  let k: ReturnType<typeof harness>;
  k = harness(async () => {
    k.addClock(35_000);
    throw new Error("Alpaca data /v2/stocks/trades answered 500");
  });
  await k.run(OPEN + 16 * 60_000);
  await k.flush();
  assert.deepEqual(k.calls.map((c) => c.timeoutMs), [10_000, 10_000], "35 s in, 25 s left: 10 s; at 70 s none starts");
  assert.equal((rowOf(k.logs, "shadow_open_compare")[0]!.data!.spans as Array<{ cause: string }>)[0]!.cause, "time limit");
});

test("busy (a close-out or a sale near or running): no request starts; the names are unknown with the cause", async () => {
  const h = harness(async () => ({ body: { trades: {} }, rateRemaining: null }), {}, { busyAfterList: true });
  await h.run(OPEN + 16 * 60_000);
  await h.flush();
  assert.equal(rowOf(h.logs, "shadow_list").length, 1);
  assert.equal(h.calls.length, 0);
  const r = rowOf(h.logs, "shadow_open_compare")[0]!.data!;
  assert.deepEqual(r.spans, [{ fromS: 0, toS: 10, names: 150, found: 0, pages: 0, complete: false, cause: "busy" }]);
});

test("busy after a failed try: no further request starts after the wait; the span stops with the cause", async () => {
  let h: ReturnType<typeof harness>;
  h = harness(async () => {
    h.setBusy(true);
    throw new Error("Alpaca data /v2/stocks/trades answered 503");
  });
  await h.run(OPEN + 16 * 60_000);
  await h.flush();
  assert.equal(h.calls.length, 1);
  assert.deepEqual(h.sleeps, [OPEN_TRADE_TRY_WAITS_MS[0]]);
  const r = rowOf(h.logs, "shadow_open_compare")[0]!.data!;
  assert.deepEqual(r.spans, [{ fromS: 0, toS: 10, names: 150, found: 0, pages: 0, complete: false, cause: "busy" }]);
});

test("each request's own limit shrinks to the time left near the 60 s end, never below 1 s", async () => {
  const add = [55_000, 4_500, 0];
  let h: ReturnType<typeof harness>;
  h = harness(async () => {
    h.addClock(add[h.calls.length - 1]!);
    throw new Error("Alpaca data /v2/stocks/trades answered 500");
  });
  await h.run(OPEN + 16 * 60_000);
  await h.flush();
  assert.deepEqual(h.calls.map((c) => c.timeoutMs), [10_000, 5_000, 1_000], "0 s in: 10 s; 55 s in: 5 s left; 59.5 s in: 0.5 s left, the 1 s floor");
});

test("a date change while the read runs: no row is written", async () => {
  let release: (() => void) | null = null;
  let n = 0;
  const h = harness(async () => {
    if (n++ === 0) await new Promise<void>((r) => { release = r; }); // only the first page waits; the later spans answer at once
    return { body: { trades: {} }, rateRemaining: null };
  });
  await h.run(OPEN + 16 * 60_000);
  assert.equal(h.calls.length, 1, "the first page is still being read");
  h.sw.onPass({ ...h.ctx, date: "2026-12-15", openAt: new Date(OPEN + 86_400_000), closeAt: new Date(OPEN + 86_400_000 + 390 * 60_000) });
  release!();
  await h.flush();
  assert.equal(h.calls.length, 3, "the read went on to its end");
  assert.equal(rowOf(h.logs, "shadow_open_compare").length, 0);
});

test("a trade for a name not asked for is ignored", async () => {
  const h = harness(async (c) => ({ body: { trades: { ...page(symbolsOf(150), Date.parse(c.start), Date.parse(c.end) + 60_000), ZZZZ: [{ t: iso(OPEN), p: 7 }] } }, rateRemaining: null }));
  await h.run(OPEN + 16 * 60_000);
  await h.flush();
  const r = rowOf(h.logs, "shadow_open_compare")[0]!.data!;
  assert.equal(r.found, 150);
  assert.equal((r.opens as Record<string, unknown>).ZZZZ, undefined);
});

test("a fault inside the record is caught and logged once as shadow_error; the watch goes on", async () => {
  const logs: Array<{ event: string; data?: Record<string, unknown> }> = [];
  let calls = 0;
  const g = harness(async () => ({ body: { trades: {} }, rateRemaining: null }), {
    log: (level, event, data) => {
      if (event === "shadow_open_compare") { calls++; throw new Error("store down"); }
      logs.push({ event, ...(data ? { data } : {}) });
    },
  });
  await g.run(OPEN + 16 * 60_000);
  await g.flush();
  assert.equal(calls, 1);
  assert.deepEqual(logs.filter((l) => l.event === "shadow_error").map((l) => l.data!.where), ["open compare"]);
});

// ---------------- the data client, the stored events and the wiring ----------------

const answer = (status: number, body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers });
async function timeouts<T>(fn: () => Promise<T>): Promise<{ ms: number[]; result: T | Error }> {
  const orig = AbortSignal.timeout;
  const ms: number[] = [];
  (AbortSignal as any).timeout = (n: number) => (ms.push(n), orig.call(AbortSignal, n));
  try {
    return { ms, result: await fn().catch((e: Error) => e) };
  } finally {
    (AbortSignal as any).timeout = orig;
  }
}

test("tradesPageRaw: one GET of the trades history on the configured feed, oldest first, its own time limit, the rate header; throws on an error status", async () => {
  const urls: string[] = [];
  const s = { alpaca: { dataBaseUrl: "https://data.example", keyId: "k", secretKey: "s", dataFeed: "iex" } } as never;
  const d = new AlpacaData(s, (async (u: URL, init: RequestInit) => (urls.push(`${init.method ?? "GET"} ${String(u)}`), answer(200, { trades: {} }, { "x-ratelimit-remaining": "190" }))) as any);
  const r = await timeouts(() => d.tradesPageRaw(["AAA", "BBB", "AAA", "bad!"], "2026-12-14T14:30:00.000Z", "2026-12-14T14:30:10.000Z", null, 8_000));
  assert.deepEqual(r.ms, [8_000]);
  assert.equal((r.result as any).rateRemaining, 190);
  assert.equal(urls[0], "GET https://data.example/v2/stocks/trades?feed=iex&symbols=AAA%2CBBB&start=2026-12-14T14%3A30%3A00.000Z&end=2026-12-14T14%3A30%3A10.000Z&limit=10000&sort=asc");
  await d.tradesPageRaw(["AAA"], "a", "b", "tok", 1_000);
  assert.match(urls[1]!, /&page_token=tok$/);
  const empty = await d.tradesPageRaw(["bad!"], "a", "b", null, 1_000);
  assert.deepEqual([empty, urls.length], [{ body: {}, rateRemaining: null }, 2], "no valid symbol: no request");
  const d429 = new AlpacaData(s, (async () => answer(429, { message: "too many" })) as any);
  const e = await d429.tradesPageRaw(["AAA"], "a", "b", null, 1_000).catch((x: Error) => x);
  assert.match(String((e as Error).message), /^Alpaca data \/v2\/stocks\/trades answered 429$/);
});

test("the comparison row is stored in the run log; main.ts gives the shadow watch the trades read", () => {
  assert.equal(shouldStoreEvent("info", "shadow_open_compare"), true);
  assert.match(src("src/main.ts"), /trades: \(symbols, startIso, endIso, pageToken, timeoutMs\) => data\.tradesPageRaw\(symbols, startIso, endIso, pageToken, timeoutMs\),/);
});

// ---------------- the round 3 notes N8 to N10 of 2026-12-14 (night), pinned by Michael's item 2 of that night (tests only) ----------------

test("N8, compareOpens: equal prices count in the median as zero gaps (intended); `differ` counts only the names whose prices differ", () => {
  const at = OPEN + 15 * 60_000;
  const rs = [round(at, { A: { dayO: 49, tt: at - 60_000 }, B: { dayO: 49, tt: at - 60_000 }, C: { dayO: 50, tt: at - 60_000 } })];
  const firsts = new Map([["A", { p: 49, t: OPEN + 1_000 }], ["B", { p: 49, t: OPEN + 2_000 }], ["C", { p: 49, t: OPEN + 3_000 }]]);
  const c = compareOpens(["A", "B", "C"], rs, { ...base, endMs: at + 5_000 }, firsts);
  assert.equal(c.differ, 1, "only C's two prices differ");
  assert.equal(c.medianAbsDiffPct, 0, "gaps 0, 0 and 2: the middle one is 0 (with the zeros left out it would be 2)");
  assert.equal(c.maxAbsDiffPct, 2);
});

test("N9: a page that fails once and then answers clears the span's cause; the span is complete, with no cause, after one 2 s wait", async () => {
  let n = 0;
  const h = harness(async (c) => {
    if (n++ === 0) throw new Error("Alpaca data /v2/stocks/trades answered 500");
    return { body: { trades: page(symbolsOf(150), Date.parse(c.start), Date.parse(c.end) + 60_000), next_page_token: null }, rateRemaining: null };
  });
  await h.run(OPEN + 16 * 60_000);
  await h.flush();
  assert.equal(h.calls.length, 2);
  assert.deepEqual(h.sleeps, [OPEN_TRADE_TRY_WAITS_MS[0]]);
  const r = rowOf(h.logs, "shadow_open_compare")[0]!.data!;
  assert.deepEqual(r.spans, [{ fromS: 0, toS: 10, names: 150, found: 150, pages: 1, complete: true }], "no `cause` key: the failed try's cause was cleared");
  assert.deepEqual([r.requests, r.found, r.unknown, r.none], [2, 150, [], []]);
});

test("N10: only the open window starts the read; the mid-day pause window's row starts none, and there is one comparison row a day", async () => {
  const h = harness(async () => ({ body: { trades: {} }, rateRemaining: null }));
  const pause = h.ctx.pauses[0]!.getTime();
  await h.run(pause);
  await h.flush();
  const lists = rowOf(h.logs, "shadow_list");
  assert.deepEqual(lists.map((l) => l.data!.window), ["open", "pause1"], "the pause window's row was written (the test reaches it)");
  assert.equal(rowOf(h.logs, "shadow_open_compare").length, 1);
  assert.equal(h.calls.length, 3, "the open window's three spans only");
  assert.ok(h.calls.every((c) => c.at >= lists[0]!.at && c.at < lists[1]!.at), "every trades read follows the open window's row and none follows the pause window's");
});
