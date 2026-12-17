// Michael's item 2 of 2026-12-16 evening (records only): at each pause, the reference prices side by side (the window's start 15 minutes
// before the pause, the day's opening price, the price when the previous list went live, the price at the pause), which names each would
// qualify, and each qualified name's change 60 and 90 minutes later. Also the fix of 2026-12-16 night: with the after-open list on, the
// shadow watch's pre-filter starts once the 8:15 step has finished (the live list stays empty until the list time).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AlpacaData } from "../src/alpaca-data.ts";
import { writtenPhase } from "../src/list-hold.ts";
import { rescreenPhase } from "../src/rescreen.ts";
import { STORED_INFO_EVENTS } from "../src/run-log.ts";
import type { Bar } from "../src/screen.ts";
import {
  BARS_PAGE_TRY_WAITS_MS,
  FOLLOW_TRY_WAITS_MS,
  PAUSE_REFS,
  PRESETS,
  ShadowWatch,
  addBarsFromPage,
  outcomeStats,
  prevListTimes,
  priceAt,
  wouldBeList,
  type NameRead,
  type PassContext,
  type Round,
  type ShadowDeps,
} from "../src/shadow-watch.ts";

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const OPEN = Date.parse("2026-12-14T14:30:00Z"); // 8:30 AM CT
const PAUSE = Date.parse("2026-12-14T16:30:00Z"); // 10:30 AM CT
const CLOSE = OPEN + 390 * 60_000;
const PREV = OPEN + 25 * 60_000; // the 8:55 list went live
const AT60 = PAUSE + 60 * 60_000;
const AT90 = PAUSE + 90 * 60_000;
const aggressive = PRESETS.find((p) => p.name === "aggressive")!;
const iso = (t: number) => new Date(t).toISOString();

// The names: the window's first price, the price at the end of the window; every day bar opens at 50.
//  A: 50 -> 51 (up 2% from the window's start and from the open)
//  B: 51 -> 51 (flat in the window, up 2% from the open)
//  C: 52 -> 51 (down in the window, up 2% from the open)
//  D: 50 -> 50.1 (up 0.2% from both: not enough), up 2.2% from the previous list's 49
const P0: Record<string, number> = { AAA: 50, BBB: 51, CCC: 52, DDD: 50 };
const PEND: Record<string, number> = { AAA: 51, BBB: 51, CCC: 51, DDD: 50.1 };
const PREV_PRICE: Record<string, number> = { AAA: 50, BBB: 50, CCC: 50, DDD: 49 };
const P60: Record<string, number> = { AAA: 52.02, BBB: 50.49, CCC: 51, DDD: 51.102 };
const P90: Record<string, number> = { AAA: 51, BBB: 51.51, CCC: 50.49, DDD: 50.1 };
const SYMS = Object.keys(P0);

type BarsCall = { at: number; symbols: string[]; start: string; end: string };

function harness(over: Partial<ShadowDeps> = {}, opts: { barsFail?: number } = {}) {
  let now = OPEN - 14 * 60_000;
  let busy = false;
  let barsFail = opts.barsFail ?? 0;
  const logs: Array<{ level: string; event: string; at: number; data?: Record<string, unknown> }> = [];
  const calls = { universe: 0, bars: [] as BarsCall[] };
  const day = (c: number): Bar[] => Array.from({ length: 5 }, (_, i) => ({ t: `2026-12-0${i + 1}T05:00:00Z`, o: c, h: c, l: c, c, v: 5_000_000 }));
  const deps: ShadowDeps = {
    enabled: true,
    watchSetSize: 300,
    minDollarVolume: 100_000_000,
    now: () => new Date(now),
    log: (level, event, data) => void logs.push({ level, event, at: now, ...(data ? { data } : {}) }),
    universe: async () => (calls.universe++, SYMS),
    dailyBars: async (s) => new Map(s.map((x) => [x, day(50)])),
    tradableSymbols: async () => new Set(SYMS),
    snapshots: async (s) => {
      const first = now < PAUSE - 14 * 60_000;
      return { body: Object.fromEntries(s.map((x) => [x, { latestTrade: { p: first ? P0[x] : PEND[x], t: iso(now) }, dailyBar: { o: 50, t: "2026-12-14T05:00:00Z", v: 1000 + (now - OPEN) / 1000, vw: 50.5 }, minuteBar: { t: iso(now - (now % 60_000)), l: 49 } }])), rateRemaining: 150 };
    },
    minuteBars: async (symbols, start, end, _token, _timeoutMs) => {
      calls.bars.push({ at: now, symbols, start, end });
      if (barsFail > 0) { barsFail--; throw new Error("Alpaca data /v2/stocks/bars answered 503"); }
      const s = Date.parse(start);
      const e = Date.parse(end);
      const all: Record<string, Array<{ t: string; c: number; o: number }>> = {};
      for (const x of symbols) {
        const list = [
          { t: PREV - 120_000, c: PREV_PRICE[x]! },
          { t: PREV + 60_000, c: 99 }, // after the list went live: never used for it
          { t: AT60 - 60_000, c: P60[x]! },
          { t: AT90 - 60_000, c: P90[x]! },
        ].filter((b) => b.t >= s && b.t < e);
        all[x] = list.map((b) => ({ t: iso(b.t), c: b.c, o: b.c }));
      }
      return { body: { bars: all, next_page_token: null }, rateRemaining: 190 };
    },
    busy: () => busy,
    sleep: async () => undefined,
    ...over,
  };
  const sw = new ShadowWatch(deps);
  const ctx = (o: Partial<PassContext> = {}): PassContext => ({ date: "2026-12-14", openAt: new Date(OPEN), closeAt: new Date(CLOSE), loadDay: false, approved: true, pauses: [new Date(PAUSE)], ceilingUsd: 200, cushionFraction: null, liveList: [], screenDone: true, prevListAt: [PREV, null], prevListWhy: [null, "no list went live at the first pause"], ...o });
  const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
  const run = async (until: number, c: Partial<PassContext> = {}, step = 5_000) => {
    while (now <= until) {
      sw.onPass(ctx(c));
      await flush();
      now += step;
    }
  };
  return { sw, logs, calls, run, setBusy: (b: boolean) => void (busy = b), setNow: (t: number) => void (now = t), get now() { return now; } };
}

// Runs a whole morning to the pause window and on to `until`, skipping the dead time between windows.
async function day(h: ReturnType<typeof harness>, until: number, c: Partial<PassContext> = {}) {
  await h.run(OPEN + 16 * 60_000, c);
  h.setNow(PAUSE - 16 * 60_000);
  await h.run(Math.min(until, PAUSE + 3 * 60_000), c);
  if (until > PAUSE + 3 * 60_000) {
    h.setNow(AT90 - 60_000);
    await h.run(until, c);
  }
}

test("the fix: with the after-open list on (no live list before the list time), the pre-filter starts once the 8:15 step has finished", async () => {
  const h = harness();
  await h.run(OPEN - 8 * 60_000, { screenDone: false });
  assert.equal(h.calls.universe, 0, "neither a stored list nor the 8:15 step: no pre-filter");
  await h.run(OPEN - 7 * 60_000);
  assert.equal(h.calls.universe, 1, "the 8:15 step finished, the live list still empty: the pre-filter runs");
  assert.ok(h.logs.some((l) => l.event === "shadow_watch_set"));
});

test("the references side by side, and which names each would qualify (both presets recorded)", async () => {
  const h = harness();
  await day(h, PAUSE + 3 * 60_000);
  const row = h.logs.find((l) => l.event === "shadow_pause_refs")!;
  assert.ok(row, "the reference row is written");
  const d = row.data!;
  assert.equal(d.window, "pause1");
  assert.equal(d.pauseAt, iso(PAUSE));
  assert.equal(d.previousListAt, iso(PREV));
  assert.deepEqual(d.columns, ["windowStart", "dayBarOpen", "firstTradeOpen", "previousList", "atPause"]);
  const prices = d.prices as Record<string, Array<number | null>>;
  assert.deepEqual(prices.AAA, [50, 50, null, 50, 51]);
  assert.deepEqual(prices.DDD, [50, 50, null, 49, 50.1]);
  const q = d.qualified as Record<string, Record<string, string[]>>;
  assert.deepEqual(Object.keys(q), [...PAUSE_REFS]);
  assert.deepEqual(q.windowStart!.aggressive, ["AAA"]);
  assert.deepEqual(q.dayBarOpen!.aggressive, ["AAA", "BBB", "CCC"]);
  assert.deepEqual(q.firstTradeOpen!.aggressive, [], "no first trades were read (no trades reader): no reference, nothing qualifies");
  assert.deepEqual(q.previousList!.aggressive, ["AAA", "BBB", "CCC", "DDD"]);
  assert.ok(Array.isArray(q.windowStart!.conservative));
  assert.equal(d.outcomeNames, 4);
  // The previous list's price: bars from 15 minutes before it to the moment it went live, never after.
  const refsRead = h.calls.bars[0]!;
  assert.deepEqual([refsRead.start, refsRead.end], [iso(PREV - 15 * 60_000), iso(PREV)]);
  assert.ok(refsRead.at >= PAUSE + 60_000, "read after the pause's close-out began, not inside the window");
});

test("the outcome: each qualified name's price and change 60 and 90 minutes after the pause, from the price at the pause; summaries per reference", async () => {
  const h = harness();
  await day(h, AT90 + 3 * 60_000);
  const row = h.logs.find((l) => l.event === "shadow_pause_outcome")!;
  assert.ok(row);
  const d = row.data!;
  assert.equal(d.at60, iso(AT60));
  assert.equal(d.at90, iso(AT90));
  assert.ok(row.at >= AT90 + 2 * 60_000, "read 2 minutes after the 90-minute mark");
  const n = d.names as Record<string, Array<number | null>>;
  assert.deepEqual(Object.keys(n), SYMS);
  assert.deepEqual(n.AAA, [51, 52.02, 2, 51, 0]);
  assert.deepEqual(n.BBB, [51, 50.49, -1, 51.51, 1]);
  assert.deepEqual(n.DDD, [50.1, 51.102, 2, 50.1, 0]);
  const by = d.byReference as Record<string, Record<string, { names: number; at60: { n: number; mean: number | null }; at90: { n: number; mean: number | null } }>>;
  assert.equal(by.windowStart!.aggressive!.names, 1);
  assert.deepEqual(by.windowStart!.aggressive!.at60, { n: 1, mean: 2, median: 2 });
  assert.equal(by.previousList!.aggressive!.names, 4);
  assert.equal(by.firstTradeOpen!.aggressive!.names, 0);
  // One read for the outcomes, covering both marks.
  const out = h.calls.bars[1]!;
  assert.deepEqual([out.start, out.end], [iso(AT60 - 15 * 60_000), iso(AT90)]);
  assert.equal(h.calls.bars.length, 2);
});

test("busy (group 1 round 1): nothing runs while busy; past the deadline the reference row is written not judged, and no outcome is read", async () => {
  const h = harness();
  await day(h, PAUSE - 20_000); // the window's last round (30 s before the pause) has run
  h.setBusy(true);
  h.setNow(PAUSE);
  await h.run(PAUSE + 21 * 60_000, {}, 15_000);
  assert.equal(h.calls.bars.length, 0, "no read while busy");
  const rows = h.logs.filter((l) => l.event === "shadow_pause_refs");
  assert.equal(rows.length, 1);
  const row = rows[0]!;
  assert.ok(row.at > PAUSE + 20 * 60_000, "written only past its deadline");
  assert.match(String(row.data!.previousListRead), /busy until its deadline/);
  assert.match(String(row.data!.notJudged), /busy until its deadline/);
  assert.deepEqual(row.data!.qualified, {}, "nothing judged while busy");
  assert.deepEqual((row.data!.prices as Record<string, unknown[]>).AAA, [50, 50, null, null, 51], "the prices it has are still written");
  h.setNow(AT90);
  await h.run(AT90 + 31 * 60_000, {}, 15_000);
  assert.equal(h.calls.bars.length, 0);
  assert.equal(h.logs.filter((l) => l.event === "shadow_pause_outcome").length, 0, "no outcome without a judging");
});

test("busy holds back the no-read path too (no previous list): the judging waits until not busy", async () => {
  const h = harness();
  await day(h, PAUSE - 20_000, { prevListAt: [null, null], prevListWhy: ["the 8:15 list went out before the open", null] });
  h.setBusy(true);
  h.setNow(PAUSE);
  await h.run(PAUSE + 5 * 60_000, { prevListAt: [null, null] }, 15_000);
  assert.equal(h.logs.filter((l) => l.event === "shadow_pause_refs").length, 0, "not judged while busy");
  h.setBusy(false);
  await h.run(PAUSE + 6 * 60_000, { prevListAt: [null, null] }, 15_000);
  const row = h.logs.find((l) => l.event === "shadow_pause_refs")!;
  assert.ok(row.at >= PAUSE + 5 * 60_000);
  assert.deepEqual((row.data!.qualified as Record<string, Record<string, string[]>>).dayBarOpen!.aggressive, ["AAA", "BBB", "CCC"]);
  assert.equal(row.data!.notJudged, undefined);
});

test("busy coming on during the judging stops it (checked before each of the 8 list builds); the read is kept and not repeated", async () => {
  let h!: ReturnType<typeof harness>;
  let turnBusy = false;
  h = harness({
    busy: () => turnBusy,
    minuteBars: async (symbols, start, end) => {
      h.calls.bars.push({ at: h.now, symbols, start, end });
      turnBusy = true; // busy comes on as the read answers: the judging must not run
      const s = Date.parse(start);
      const e = Date.parse(end);
      return { body: { bars: Object.fromEntries(symbols.map((x) => [x, [{ t: PREV - 120_000, c: PREV_PRICE[x]! }].filter((b) => b.t >= s && b.t < e).map((b) => ({ t: iso(b.t), c: b.c }))])), next_page_token: null }, rateRemaining: 190 };
    },
  });
  await day(h, PAUSE + 3 * 60_000);
  assert.equal(h.calls.bars.length, 1);
  assert.equal(h.logs.filter((l) => l.event === "shadow_pause_refs").length, 0, "held back while busy");
  turnBusy = false;
  h.setNow(PAUSE + 4 * 60_000);
  await h.run(PAUSE + 5 * 60_000);
  assert.equal(h.calls.bars.length, 1, "the read is kept, not repeated");
  const row = h.logs.find((l) => l.event === "shadow_pause_refs")!;
  assert.deepEqual((row.data!.qualified as Record<string, Record<string, string[]>>).previousList!.aggressive, ["AAA", "BBB", "CCC", "DDD"]);
});

test("the outcome read waits out busy; past its deadline the outcome row says so", async () => {
  const h = harness();
  await day(h, PAUSE + 3 * 60_000);
  h.setBusy(true);
  h.setNow(AT90);
  await h.run(AT90 + 31 * 60_000, {}, 15_000);
  assert.equal(h.calls.bars.length, 1, "only the reference read, before busy");
  const out = h.logs.find((l) => l.event === "shadow_pause_outcome")!;
  assert.match(String(out.data!.note), /busy until its deadline/);
  assert.ok(out.at > AT90 + 30 * 60_000);
});

test("bounded: a failing bars read is tried at most 3 times a page and at most 3 times in all (9 requests), then written with its cause", async () => {
  assert.deepEqual([...BARS_PAGE_TRY_WAITS_MS], [2_000, 4_000]);
  assert.deepEqual([...FOLLOW_TRY_WAITS_MS], [30_000, 60_000]);
  const h = harness({}, { barsFail: 1_000 });
  await day(h, PAUSE + 5 * 60_000);
  assert.equal(h.calls.bars.length, 9);
  const row = h.logs.find((l) => l.event === "shadow_pause_refs")!;
  const r = row.data!.read as { complete: boolean; cause: string; tries: number; requests: number };
  assert.deepEqual([r.complete, r.cause, r.tries, r.requests], [false, "http 503", 3, 3]);
  const gaps = h.calls.bars.filter((_, i) => i % 3 === 0).map((c, i, a) => (i ? c.at - a[i - 1]!.at : 0));
  assert.ok(gaps[1]! >= 30_000 && gaps[2]! >= 60_000, JSON.stringify(gaps));
});

test("no previous list (after-open list off, or none went live): the reference is empty with why; no read for it", async () => {
  const h = harness();
  await day(h, PAUSE + 3 * 60_000, { prevListAt: [null, null], prevListWhy: ["the 8:15 list went out before the open", null] });
  const row = h.logs.find((l) => l.event === "shadow_pause_refs")!;
  assert.equal(row.data!.previousListAt, null);
  assert.equal(row.data!.previousListNote, "the 8:15 list went out before the open");
  assert.equal(h.calls.bars.length, 0);
});

test("no bars reader: the references from the rounds are still judged; the previous list says it was not read; no outcome read", async () => {
  const h = harness({ minuteBars: undefined });
  await day(h, AT90 + 3 * 60_000);
  const row = h.logs.find((l) => l.event === "shadow_pause_refs")!;
  assert.match(String(row.data!.previousListRead), /no bars reader/);
  assert.deepEqual((row.data!.qualified as Record<string, Record<string, string[]>>).dayBarOpen!.aggressive, ["AAA", "BBB", "CCC"]);
  const out = h.logs.find((l) => l.event === "shadow_pause_outcome")!;
  assert.equal((out.data!.names as Record<string, unknown[]>).AAA![1], null);
});

test("the after-close marks on a half day: a mark after the close has no price and is named", async () => {
  const h = harness();
  const close = AT60 + 10 * 60_000; // the close falls between the two marks
  await day(h, AT90 + 3 * 60_000, {});
  // A second harness with an early close.
  const e = harness();
  await e.run(OPEN + 16 * 60_000, { closeAt: new Date(close) });
  e.setNow(PAUSE - 16 * 60_000);
  await e.run(PAUSE + 3 * 60_000, { closeAt: new Date(close) });
  e.setNow(AT90 - 60_000);
  await e.run(AT90 + 3 * 60_000, { closeAt: new Date(close) });
  const out = e.logs.find((l) => l.event === "shadow_pause_outcome")!;
  assert.deepEqual(out.data!.afterTheClose, [iso(AT90)]);
  const n = out.data!.names as Record<string, Array<number | null>>;
  assert.equal(n.AAA![1], 52.02);
  assert.equal(n.AAA![3], null);
  assert.equal(e.calls.bars[1]!.end, iso(close));
});

test("a restart-free new day forgets the old day's queued reads", async () => {
  const h = harness();
  await day(h, PAUSE + 3 * 60_000);
  assert.equal(h.logs.filter((l) => l.event === "shadow_pause_refs").length, 1);
  h.setNow(AT90 + 2 * 60_000);
  await h.run(AT90 + 3 * 60_000, { date: "2026-12-15" });
  assert.equal(h.logs.filter((l) => l.event === "shadow_pause_outcome").length, 0);
});

// ---------------- pure parts ----------------

const read = (over: Partial<NameRead>): NameRead => ({ p: 50, tt: PAUSE - 60_000, dayO: 50, dayT: "2026-12-14T05:00:00Z", dayV: 100_000, dayVW: 49.5, mT: null, mL: null, ...over });
const round = (at: number, reads: Record<string, Partial<NameRead>>, ok = true): Round => ({ at, ok, reads: new Map(Object.entries(reads).map(([s, r]) => [s, read(r)])) });

test("wouldBeList: pauseRefs replaces the window's first price (a name missing from it has no start price); without it, the result is unchanged", () => {
  const start = PAUSE - 15 * 60_000;
  // The aggressive preset's own 10-minute window starts on the grid point 615 s before the pause (its volume is counted from there).
  const rounds = [round(start, { AAA: { p: 50, dayV: 1000 }, BBB: { p: 51, dayV: 1000 } }), round(PAUSE - 615_000, { AAA: { p: 50, tt: PAUSE - 616_000, dayV: 1000 }, BBB: { p: 51, tt: PAUSE - 616_000, dayV: 1000 } }), round(PAUSE - 30_000, { AAA: { p: 51, tt: PAUSE - 31_000, dayV: 2000 }, BBB: { p: 51, tt: PAUSE - 31_000, dayV: 2000 } })];
  const base = { kind: "pause" as const, openAtMs: OPEN, windowStartMs: start, endMs: PAUSE - 25_000, listAtMs: PAUSE - 30_000, tradeDate: "2026-12-14", preset: aggressive, ceilingUsd: 200, cushionFraction: null, size: 30, pollMs: 15_000 };
  const plain = wouldBeList(["AAA", "BBB"], rounds, base);
  const again = wouldBeList(["AAA", "BBB"], rounds, { ...base, pauseRefs: undefined });
  assert.deepEqual(plain, again);
  const o: Record<string, string> = {};
  const withRefs = wouldBeList(["AAA", "BBB"], rounds, { ...base, pauseRefs: new Map([["BBB", 50]]), outcomes: o });
  assert.deepEqual(withRefs.list.map((x) => x.symbol), ["BBB"]);
  assert.deepEqual(o, { AAA: "no start price", BBB: "qualified" });
});

test("priceAt: the close of the last minute bar that ended at or before the time, within 15 minutes", () => {
  const T = PREV;
  const bars = [{ t: T - 20 * 60_000, c: 1 }, { t: T - 3 * 60_000, c: 2 }, { t: T - 60_000, c: 3 }, { t: T - 30_000, c: 4 }, { t: T, c: 5 }];
  assert.equal(priceAt(bars, T), 3, "the bar from T-60 s ended at T; the bar from T-30 s had not ended");
  assert.equal(priceAt([{ t: T - 20 * 60_000, c: 1 }], T), null, "older than 15 minutes: none");
  assert.equal(priceAt(undefined, T), null);
  const into = new Map<string, Array<{ t: number; c: number }>>();
  addBarsFromPage({ bars: { AAA: [{ t: iso(T), c: 7 }, { t: "bad", c: 1 }, { t: iso(T), c: 0 }], BBB: "x" } }, into);
  addBarsFromPage({ bars: { AAA: [{ t: iso(T + 60_000), c: 8 }] } }, into);
  assert.deepEqual(into.get("AAA"), [{ t: T, c: 7 }, { t: T + 60_000, c: 8 }]);
  assert.equal(into.has("BBB"), false);
  assert.deepEqual(outcomeStats([1, null, 3, 2]), { n: 3, mean: 2, median: 2 });
  assert.deepEqual(outcomeStats([1, 2]), { n: 2, mean: 1.5, median: 1.5 });
  assert.deepEqual(outcomeStats([null]), { n: 0, mean: null, median: null });
});

test("prevListTimes: pause 1 from the after-open list's written time (off: none, it went out before the open); pause 2 from the first pause's list", () => {
  assert.equal(writtenPhase(0), "listWritten");
  assert.equal(writtenPhase(1), "listWritten1");
  assert.equal(rescreenPhase(1), "rescreen1");
  const t1 = "2026-12-18T14:55:07.000Z";
  const t2 = "2026-12-18T16:31:40.000Z";
  assert.deepEqual(prevListTimes({ listWritten: `${t1}|list_time|30`, listWritten1: `${t2}|rescreen|12` }, true), { prevListAt: [Date.parse(t1), Date.parse(t2)], prevListWhy: [null, null] });
  assert.deepEqual(prevListTimes({}, true), { prevListAt: [null, null], prevListWhy: ["no list went live at the list time", "no list went live at the first pause"] });
  assert.deepEqual(prevListTimes({ rescreen1: `done|${t2}|25` }, false), { prevListAt: [null, Date.parse(t2)], prevListWhy: ["the 8:15 list went out before the open", null] });
  assert.deepEqual(prevListTimes({ rescreen1: `failed|${t2}|x` }, false).prevListAt, [null, null]);
});

test("minuteBarsPageRaw: one-minute bars on the configured feed, its own time limit, the rate header; throws on an error answer", async () => {
  const urls: string[] = [];
  const answer = (status: number, body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers });
  const s = { alpaca: { dataBaseUrl: "https://data.example", keyId: "k", secretKey: "s", dataFeed: "iex" } } as never;
  const d = new AlpacaData(s, (async (u: URL) => (urls.push(String(u)), answer(200, { bars: {} }, { "x-ratelimit-remaining": "180" }))) as any);
  const r = await d.minuteBarsPageRaw(["AAA", "BBB", "AAA", "bad!"], iso(PREV - 900_000), iso(PREV), "tok", 5_000);
  assert.equal(r.rateRemaining, 180);
  const u = new URL(urls[0]!);
  assert.equal(u.pathname, "/v2/stocks/bars");
  assert.deepEqual([u.searchParams.get("feed"), u.searchParams.get("symbols"), u.searchParams.get("timeframe"), u.searchParams.get("page_token"), u.searchParams.get("sort")], ["iex", "AAA,BBB", "1Min", "tok", "asc"]);
  const bad = new AlpacaData(s, (async () => answer(429, {})) as any);
  await assert.rejects(() => bad.minuteBarsPageRaw(["AAA"], iso(PREV - 60_000), iso(PREV), null, 1_000), /bars answered 429/);
});

test("structure: records only; the live list steps never pass pauseRefs; the worker passes screenDone and the previous lists; main the bars reader; both rows stored", () => {
  const worker = src("src/worker.ts");
  assert.ok(!/pauseRefs/.test(worker), "the live steps never pass pauseRefs");
  assert.match(worker, /screenDone: Boolean\(day\.phases\.screen\),\n\s+\.\.\.prevListTimes\(day\.phases, typeof this\.d\.settings\.liveListTime === "number"\),/);
  assert.match(src("src/main.ts"), /minuteBars: \(symbols, startIso, endIso, pageToken, timeoutMs\) => data\.minuteBarsPageRaw\(symbols, startIso, endIso, pageToken, timeoutMs\),/);
  for (const e of ["shadow_pause_refs", "shadow_pause_outcome"]) assert.ok(STORED_INFO_EVENTS.has(e), e);
  // The pause-list code (money-adjacent) is unchanged by this piece.
  assert.ok(!/pauseRefs|prevListTimes|minuteBars/.test(src("src/pause-list.ts")));
  assert.ok(!/pauseRefs|prevListTimes|minuteBars/.test(src("src/after-open.ts")));
});
