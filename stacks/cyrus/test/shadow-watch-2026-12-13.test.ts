// Piece 1 of builds/c2-proposal-2026-12-13-screen-after-open-revised.md: the shadow watch (logging only, shipped off).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OpenWatch } from "../src/after-open.ts";
import { AlpacaData } from "../src/alpaca-data.ts";
import { AlpacaTrading, ASSETS_TIMEOUT_MS } from "../src/alpaca-trading.ts";
import { settings as testSettings } from "./helpers.ts";
import { PRESETS, ShadowWatch, WATCH_MAX_FAILED_ROUNDS, WATCH_PAUSE_GAP_MS, WATCH_POLL_MS, dayIsToday, shadowCushion, failureWaitMs, parseSnapshots, prefilter, wouldBeList, type NameRead, type PassContext, type Round, type ShadowDeps } from "../src/shadow-watch.ts";
import { parseShadowWatch, parseWatchMinDollarVolume, parseWatchSetSize, loadSettings } from "../src/config.ts";
import { STORED_INFO_EVENTS } from "../src/run-log.ts";
import type { Bar } from "../src/screen.ts";
import { FAKE_ENV } from "./fakes.ts";

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const OPEN = Date.parse("2026-12-14T14:30:00Z"); // 8:30 AM CT, Monday
const conservative = PRESETS.find((p) => p.name === "conservative")!;
const aggressive = PRESETS.find((p) => p.name === "aggressive")!;
const read = (over: Partial<NameRead>): NameRead => ({ p: 50, tt: OPEN + 60_000, dayO: 49, dayT: "2026-12-14T05:00:00Z", dayV: 100_000, dayVW: 49.5, mT: null, mL: null, ...over });
const round = (at: number, reads: Record<string, Partial<NameRead>>, ok = true): Round => ({ at, ok, reads: new Map(Object.entries(reads).map(([s, r]) => [s, read(r)])) });

// ---------------- settings ----------------

test("settings: SHADOW_WATCH off by default and as shipped; the watch set 300 and the floor 100 million as settings, with ranges", () => {
  assert.deepEqual(parseShadowWatch(undefined), { on: false, warning: null });
  assert.deepEqual(parseShadowWatch("off"), { on: false, warning: null });
  assert.deepEqual(parseShadowWatch(" ON "), { on: true, warning: null });
  const bad = parseShadowWatch("yes");
  assert.equal(bad.on, false);
  assert.match(bad.warning!, /SHADOW_WATCH is "yes".*using the default, off/);
  assert.equal(parseWatchSetSize(undefined).size, 300);
  assert.equal(parseWatchSetSize("120").size, 120);
  assert.equal(parseWatchSetSize("29").size, 300);
  assert.match(parseWatchSetSize("601").warning!, /30 to 600/);
  assert.equal(parseWatchMinDollarVolume(undefined).dollars, 100_000_000);
  assert.equal(parseWatchMinDollarVolume("50000000").dollars, 50_000_000);
  assert.equal(parseWatchMinDollarVolume("1e8").dollars, 100_000_000);
  assert.ok(parseWatchMinDollarVolume("1e8").warning);
  const toml = src("fly.toml");
  // Michael's decision 3 of 2026-12-14 (about 12:30 AM CT): "Switch on the shadow watch (SHADOW_WATCH) in this deploy. ... Everything else stays off."
  assert.match(toml, /^\s*SHADOW_WATCH = "on"$/m);
  // Friday 2026-12-18 release (decision 1 of 2026-12-16 evening): the after-open list, the cap and the list check switched on.
  assert.match(toml, /^\s*LIVE_LIST_TIME = "25"$/m);
  assert.match(toml, /^\s*MAX_OPEN_POSITIONS = "20"$/m);
  assert.match(toml, /^\s*LIST_CHECK = "on"$/m);
  assert.match(toml, /^\s*WATCH_SET_SIZE = "300"$/m);
  assert.match(toml, /^\s*WATCH_MIN_DOLLAR_VOLUME = "100000000"$/m);
});

test("loadSettings carries the three settings and their warnings", () => {
  const s = loadSettings({ ...FAKE_ENV, SHADOW_WATCH: "maybe", WATCH_SET_SIZE: "200" });
  assert.equal(s.shadowWatch, false);
  assert.equal(s.watchSetSize, 200);
  assert.equal(s.watchMinDollarVolume, 100_000_000);
  assert.ok(s.warnings.some((w: string) => /SHADOW_WATCH/.test(w)));
  const d = loadSettings({ ...FAKE_ENV });
  assert.deepEqual([d.shadowWatch, d.watchSetSize, d.watchMinDollarVolume], [false, 300, 100_000_000]);
});

test("the bulk asset list has its own 30 s limit (measured 13.1 s off hours), one try inside; the pre-filter's own tries bound it", () => {
  const t = src("src/alpaca-trading.ts");
  assert.match(t, /export const ASSETS_TIMEOUT_MS = 30_000;/);
  assert.match(t, /this\.once\("GET", "\/v2\/assets", \{ status: "active", asset_class: "us_equity" \}, undefined, ASSETS_TIMEOUT_MS\)/);
});

test("the three shadow events are stored (the run log keeps them)", () => {
  for (const e of ["shadow_watch_set", "shadow_list", "shadow_warmup"]) assert.ok(STORED_INFO_EVENTS.has(e), e);
});

test("structure: the worker only calls onPass and onTrade, inside try or the shadow's own guard; main passes the shadow only when switched on", () => {
  const w = src("src/worker.ts");
  assert.match(w, /if \(this\.d\.shadow\) this\.shadowPass\(current, now\);/);
  assert.match(w, /if \(this\.d\.shadow\) \{\n {6}try \{\n {8}this\.d\.shadow\.onTrade\(t\.symbol, t\.time\);/);
  assert.equal((w.match(/this\.d\.shadow/g) ?? []).length, 4, "only the pass, the print and shadowPass's own call");
  assert.doesNotMatch(w, /await this\.d\.shadow/);
  const m = src("src/main.ts");
  assert.match(m, /shadow: settings\.shadowWatch \? shadow : undefined,/);
  const sw = src("src/shadow-watch.ts");
  assert.doesNotMatch(sw, /from "\.\/(gate|sells|orders|alpaca-trading|governor|limits|risk)\.ts"/, "the shadow imports no money code");
  assert.doesNotMatch(sw, /submitOrder|cancelOrder|placeOrder|insertOrder|updateDay|setControl/);
});

// ---------------- pure parts ----------------

test("parseSnapshots: the latest trade, the day bar and the minute bar; a missing or null name has no read", () => {
  const m = parseSnapshots({ AAA: { latestTrade: { p: 10.5, t: "2026-12-14T14:31:00Z" }, dailyBar: { o: 10, t: "2026-12-14T05:00:00Z", v: 500, vw: 10.2 }, minuteBar: { t: "2026-12-14T14:31:00Z", l: 10.1 } }, BBB: null, CCC: { latestTrade: null } });
  assert.deepEqual(m.get("AAA"), { p: 10.5, tt: Date.parse("2026-12-14T14:31:00Z"), dayO: 10, dayT: "2026-12-14T05:00:00Z", dayV: 500, dayVW: 10.2, mT: Date.parse("2026-12-14T14:31:00Z"), mL: 10.1 });
  assert.equal(m.has("BBB"), false);
  assert.deepEqual(m.get("CCC")?.p, null);
  assert.equal(parseSnapshots({ snapshots: { DDD: { latestTrade: { p: 1, t: "2026-12-14T14:31:00Z" } } } }).get("DDD")?.p, 1);
});

test("prefilter: sessions, the price band, the floor, tradable; ranked by average dollar volume; the top N", () => {
  const bars = (c: number, v: number, n = 5): Bar[] => Array.from({ length: n }, (_, i) => ({ t: `2026-12-0${i + 1}T05:00:00Z`, o: c, h: c, l: c, c, v }));
  const m = new Map<string, Bar[]>([
    ["BIG", bars(100, 3_000_000)], // 300 M
    ["MID", bars(50, 3_000_000)], // 150 M
    ["LOW", bars(20, 1_000_000)], // 20 M, under the floor
    ["CHEAP", bars(5, 100_000_000)], // under 10 dollars
    ["DEAR", bars(600, 1_000_000)], // above the ceiling
    ["NEW", bars(100, 3_000_000, 3)], // 3 sessions
    ["HALT", bars(80, 3_000_000)], // not tradable
  ]);
  const r = prefilter(m, new Set(["BIG", "MID", "LOW", "CHEAP", "DEAR", "NEW"]), { maxPrice: 500, minDollarVolume: 100_000_000, size: 300 });
  assert.deepEqual(r.set, ["BIG", "MID"]);
  assert.equal(r.passFloor, 3); // BIG, MID, HALT
  assert.equal(r.passTradable, 2);
  assert.equal(r.smallestAvg, 150_000_000);
  assert.deepEqual(prefilter(m, new Set(["BIG", "MID"]), { maxPrice: 500, minDollarVolume: 100_000_000, size: 1 }).set, ["BIG"]);
});

test("dayIsToday and failureWaitMs", () => {
  assert.equal(dayIsToday("2026-12-14T05:00:00Z", "2026-12-14"), true);
  assert.equal(dayIsToday("2026-12-11T05:00:00Z", "2026-12-14"), false);
  assert.equal(dayIsToday("bad", "2026-12-14"), false);
  // Michael's answer of 2026-12-14: "wait 15 s, then 30 s for every further retry (never above 30 s)".
  assert.deepEqual([1, 2, 3, 9].map(failureWaitMs), [15_000, 30_000, 30_000, 30_000]);
});

const openOpts = (preset = conservative) => ({ kind: "open" as const, openAtMs: OPEN, windowStartMs: OPEN, endMs: OPEN + 15 * 60_000, tradeDate: "2026-12-14", preset, ceilingUsd: 200, cushionFraction: null, size: 30, pollMs: 30_000 });

test("the would-be open list: up more than X from today's open, held for the last N minutes, under the ceiling, ranked by dollar volume; each skip counted", () => {
  const end = OPEN + 15 * 60_000;
  const rounds: Round[] = [];
  for (let t = OPEN; t <= end; t += 30_000) {
    rounds.push(round(t, {
      UP: { p: 51, dayO: 50, dayV: 1_000_000, dayVW: 50.5, tt: t, mT: t - 30_000, mL: 50.5 },
      UP2: { p: 102, dayO: 100, dayV: 10_000, dayVW: 100.2, tt: t, mT: t - 30_000, mL: 101 },
      NOBAR: { p: 51, dayO: 50, tt: t },
      LOWBAR: { p: 51, dayO: 50, tt: t, mT: t - 30_000, mL: 49.9 },
      FLAT: { p: 50.2, dayO: 50, tt: t },
      EXACT: { p: 101, dayO: 100, tt: t }, // exactly 1 percent: not more than X
      DIP: { p: t >= end - 3 * 60_000 && t < end - 60_000 ? 49 : 51, dayO: 50, tt: t, mT: t - 30_000, mL: 50.5 }, // below the open inside the hold span
      OLD: { p: 51, dayO: 50, dayT: "2026-12-11T05:00:00Z", tt: t },
      DEAR: { p: 250, dayO: 240, tt: t, mT: t - 30_000, mL: 245 },
      QUIET: { p: 51, dayO: 50, tt: OPEN - 60_000 },
    }));
  }
  const r = wouldBeList(["UP", "UP2", "FLAT", "EXACT", "DIP", "OLD", "DEAR", "QUIET", "GONE", "NOBAR", "LOWBAR"], rounds, openOpts());
  assert.deepEqual(r.list.map((x) => x.symbol), ["UP", "UP2"]); // 50.5 M before 1 M
  assert.equal(r.list[0]!.chgPct, 2);
  assert.deepEqual(r.skips, { "not up enough": 2, "not held above the reference": 2, "no opening price": 1, "above the ceiling": 1, "no trade since the open": 1, "no read": 1, "no minute bar": 1 });
  // The aggressive preset has no hold rule: DIP passes.
  assert.ok(wouldBeList(["DIP"], rounds, openOpts(aggressive)).list.some((x) => x.symbol === "DIP"));
});

test("the would-be list fails closed: no ceiling decided, a failed last round, the cushion lowers the ceiling", () => {
  const end = OPEN + 15 * 60_000;
  const rounds = [round(end - 30_000, { A: { p: 51, dayO: 50, tt: end - 30_000 } }), round(end, { A: { p: 99.9, dayO: 90, tt: end } })];
  assert.deepEqual(wouldBeList(["A"], rounds, { ...openOpts(aggressive), ceilingUsd: null }).skips, { "no decided ceiling": 1 });
  assert.equal(wouldBeList(["A"], rounds, { ...openOpts(aggressive), ceilingUsd: 100 }).list.length, 1);
  assert.deepEqual(wouldBeList(["A"], rounds, { ...openOpts(aggressive), ceilingUsd: 100, cushionFraction: 0.002 }).skips, { "above the ceiling": 1 }); // 100 / 1.002 = 99.8
  // No usable watch data at the list time means no list (section 3.2): a failed last round, or a last good round before the list time.
  const withFail = [...rounds, { at: end + 1, ok: false, reads: new Map() }];
  assert.deepEqual(wouldBeList(["A", "B"], withFail, { ...openOpts(aggressive), ceilingUsd: 200, endMs: end + 1 }), { list: [], skips: { "no usable watch data at the list time": 2 }, qualified: 0, holdGap: false, holdMinutes: 0 });
  assert.deepEqual(wouldBeList(["A"], rounds.slice(0, 1), { ...openOpts(aggressive), ceilingUsd: 200, listAtMs: end }).skips, { "no usable watch data at the list time": 1 });
  assert.equal(wouldBeList(["A"], rounds, { ...openOpts(aggressive), ceilingUsd: 200, listAtMs: end, endMs: end + 5_000 }).list.length, 1);
  assert.deepEqual(wouldBeList(["A"], [], openOpts()).skips, { "no usable watch data at the list time": 1 });
});

test("the would-be pause list: change from the window's first price, volume in the window times the average price, the window per preset", () => {
  const pause = Date.parse("2026-12-14T16:30:00Z");
  const start = pause - 15 * 60_000;
  const end = pause - WATCH_PAUSE_GAP_MS - 5_000;
  const rounds: Round[] = [];
  for (let t = start; t <= end; t += 30_000) {
    const k = (t - start) / (end - start);
    rounds.push(round(t, { R: { p: 100 + 2 * k, dayV: 1_000_000 + 10_000 * k, tt: t, mT: t - 30_000, mL: 100.5 }, S: { p: 100 + 0.5 * k, tt: t }, LATE: { p: t >= pause - 10 * 60_000 ? 100 + 2 * k : 90, tt: t } }));
  }
  const o = { kind: "pause" as const, openAtMs: OPEN, windowStartMs: start, endMs: end, tradeDate: "2026-12-14", ceilingUsd: 200, cushionFraction: null, size: 30, pollMs: 30_000 };
  const c = wouldBeList(["R", "S"], rounds, { ...o, preset: conservative });
  assert.deepEqual(c.list.map((x) => x.symbol), ["R"]);
  // About 10,000 shares in the window at about 101. Since item 2 of 2026-12-14 the window ends 30 s before the pause, on its last round, so
  // all 10,000 shares count: at most 10,000 times 101.
  assert.ok(c.list[0]!.dollarVolume > 950_000 && c.list[0]!.dollarVolume <= 1_010_000, String(c.list[0]!.dollarVolume));
  assert.equal(c.skips["not up enough"], 1);
  // The aggressive window is 10 minutes: its reference is the first round 10 minutes before the end.
  const a = wouldBeList(["LATE"], rounds, { ...o, preset: aggressive });
  assert.equal(a.list.length, 1);
  assert.equal(wouldBeList(["LATE"], rounds, { ...o, preset: { ...aggressive, windowMinutes: 15 } }).list.length, 1); // 90 then above: up from 90
});

// ---------------- the watch (fake clock, fake reads) ----------------

function harness(over: Partial<ShadowDeps> = {}, opts: { failSnapshots?: number; failPrefilter?: number; slowMs?: number } = {}) {
  let now = OPEN - 14 * 60_000;
  const logs: Array<{ level: string; event: string; at: number; data?: Record<string, unknown> }> = [];
  const calls = { universe: 0, bars: 0, tradable: 0, snapshots: [] as Array<{ at: number; n: number }> };
  let busy = false;
  let snapFails = opts.failSnapshots ?? 0;
  let pfFails = opts.failPrefilter ?? 0;
  const syms = Array.from({ length: 150 }, (_, i) => `S${String(i).padStart(3, "0")}`.replace(/\d/g, (d) => "ABCDEFGHIJ"[Number(d)]!));
  const bar = (c: number): Bar[] => Array.from({ length: 5 }, (_, i) => ({ t: `2026-12-0${i + 1}T05:00:00Z`, o: c, h: c, l: c, c, v: 5_000_000 }));
  const deps: ShadowDeps = {
    enabled: true,
    watchSetSize: 300,
    minDollarVolume: 100_000_000,
    now: () => new Date(now),
    log: (level, event, data) => void logs.push({ level, event, at: now, ...(data ? { data } : {}) }),
    universe: async () => {
      calls.universe++;
      if (pfFails > 0) { pfFails--; throw new Error("universe failed"); }
      return syms;
    },
    dailyBars: async (s) => (calls.bars++, new Map(s.map((x) => [x, bar(50)]))),
    tradableSymbols: async () => (calls.tradable++, new Set(syms)),
    snapshots: async (s) => {
      calls.snapshots.push({ at: now, n: s.length });
      if (snapFails > 0) { snapFails--; throw new Error("snapshot failed"); }
      return { body: Object.fromEntries(s.map((x) => [x, { latestTrade: { p: 51, t: new Date(now).toISOString() }, dailyBar: { o: 50, t: "2026-12-14T05:00:00Z", v: 1000, vw: 50.5 }, minuteBar: { t: new Date(now - (now % 60_000)).toISOString(), l: 50.5 } }])), rateRemaining: 150 };
    },
    busy: () => busy,
    ...over,
  };
  const sw = new ShadowWatch(deps);
  const ctx = (o: Partial<PassContext> = {}): PassContext => ({ date: "2026-12-14", openAt: new Date(OPEN), closeAt: new Date(OPEN + 390 * 60_000), loadDay: false, approved: true, pauses: [new Date(Date.parse("2026-12-14T16:30:00Z"))], ceilingUsd: 200, cushionFraction: null, liveList: ["SAAA", "SAAB"], ...o });
  const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
  // Passes every 5 s from `now` to `until`.
  const run = async (until: number, c: Partial<PassContext> = {}) => {
    while (now <= until) {
      sw.onPass(ctx(c));
      await flush();
      now += 5_000;
    }
  };
  return { sw, logs, calls, run, ctx, setBusy: (b: boolean) => void (busy = b), setNow: (t: number) => void (now = t), get now() { return now; }, flush };
}

test("switched off: no read at all, whatever the time", async () => {
  const h = harness({ enabled: false });
  await h.run(OPEN + 20 * 60_000);
  assert.deepEqual([h.calls.universe, h.calls.bars, h.calls.tradable, h.calls.snapshots.length], [0, 0, 0, 0]);
  assert.equal(h.logs.length, 0);
});

test("the pre-filter waits for today's list (the 8:15 screen finished): with none stored, no read; once stored, one", async () => {
  const h = harness();
  await h.run(OPEN - 8 * 60_000, { liveList: [] });
  assert.equal(h.calls.universe, 0);
  await h.run(OPEN - 7 * 60_000);
  assert.equal(h.calls.universe, 1);
});

test("a load day, or a day not approved: no read", async () => {
  for (const c of [{ loadDay: true }, { approved: false }]) {
    const h = harness();
    await h.run(OPEN + 20 * 60_000, c);
    assert.equal(h.calls.universe + h.calls.snapshots.length, 0);
  }
});

test("the normal day: one pre-filter before the open, rounds every 15 s from the open to the list time in batches of 100 (decision 3 of 2026-12-14), then one would-be list row", async () => {
  const h = harness();
  await h.run(OPEN + 16 * 60_000);
  assert.deepEqual([h.calls.universe, h.calls.bars, h.calls.tradable], [1, 1, 1]);
  const set = h.logs.find((l) => l.event === "shadow_watch_set")!;
  assert.equal(set.data!.size, 150);
  const rounds = new Set(h.calls.snapshots.map((s) => s.at));
  assert.equal(rounds.size, 61, "8:30:00 to 8:45:00 every 15 s");
  assert.ok(h.calls.snapshots.every((s) => s.n <= 100));
  assert.ok(h.calls.snapshots.every((s) => s.at >= OPEN && s.at <= OPEN + 15 * 60_000 + 5_000));
  const list = h.logs.filter((l) => l.event === "shadow_list");
  assert.equal(list.length, 1);
  assert.equal(list[0]!.data!.window, "open");
  assert.equal(list[0]!.data!.rounds, 61);
  const pc = list[0]!.data!.presets as Record<string, { listed: number; qualified: number }>;
  assert.equal(pc.conservative!.listed, 30); // all up 2 percent: the list of 30
  assert.equal(pc.conservative!.qualified, 150);
  assert.equal(list[0]!.data!.overlapWithLiveList, 2);
});

test("the pause window: rounds only from 15 minutes before the pause, none later than 10 s before it", async () => {
  const h = harness();
  const pause = Date.parse("2026-12-14T16:30:00Z");
  await h.run(OPEN + 16 * 60_000);
  const before = h.calls.snapshots.length;
  h.setNow(pause - 20 * 60_000);
  await h.run(pause + 60_000);
  const late = h.calls.snapshots.slice(before);
  assert.ok(late.length > 0);
  assert.ok(late.every((s) => s.at >= pause - 15 * 60_000 && s.at <= pause - WATCH_PAUSE_GAP_MS), JSON.stringify(late.map((s) => (pause - s.at) / 1000)));
  const rows = h.logs.filter((l) => l.event === "shadow_list");
  assert.deepEqual(rows.map((r) => r.data!.window), ["open", "pause1"]);
});

test("busy (a close-out or a sale near): no round starts; counted as skipped", async () => {
  const h = harness();
  h.setNow(OPEN - 14 * 60_000);
  await h.run(OPEN - 60_000);
  h.setBusy(true);
  await h.run(OPEN + 16 * 60_000);
  assert.equal(h.calls.snapshots.length, 0);
  const row = h.logs.find((l) => l.event === "shadow_list")!;
  assert.ok((row.data!.skippedBusy as number) > 0);
  assert.equal(row.data!.rounds, 0);
});

test("a round that becomes busy sends no further request", async () => {
  let n = 0;
  let busyNow = false;
  const h = harness({ busy: () => busyNow, snapshots: async (s) => { n++; busyNow = true; return { body: Object.fromEntries(s.map((x) => [x, null])), rateRemaining: null }; } });
  await h.run(OPEN + 5_000);
  assert.equal(n, 1, "the second batch of the round was not sent");
});

test("failed rounds: the next waits 15 s then 30 s (Michael's answer of 2026-12-14); after 3 failures the window stops (bounded)", async () => {
  const h = harness({}, { failSnapshots: 1000 });
  await h.run(OPEN + 16 * 60_000);
  const at = [...new Set(h.calls.snapshots.map((s) => s.at))];
  assert.equal(at.length, WATCH_MAX_FAILED_ROUNDS);
  assert.deepEqual(at.map((t) => (t - OPEN) / 1000), [0, 15, 45]);
  const row = h.logs.find((l) => l.event === "shadow_list")!;
  assert.equal(row.data!.stoppedAfterFailures, true);
  assert.equal(h.logs.filter((l) => l.event === "shadow_error").length, 1, "one warning a window, not one a round");
});

test("the pre-filter is tried at most 3 times, 30 s then 60 s apart; then no rounds that day", async () => {
  const h = harness({}, { failPrefilter: 1000 });
  await h.run(OPEN + 16 * 60_000);
  assert.equal(h.calls.universe, 3);
  assert.equal(h.calls.snapshots.length, 0);
  const errs = h.logs.filter((l) => l.event === "shadow_error");
  assert.equal(errs.length, 3);
  assert.equal(errs[2]!.data!.givenUp, true);
});

test("a hung read never holds up the pass, and a round still running is never stacked", async () => {
  let started = 0;
  const h = harness({ snapshots: () => (started++, new Promise(() => undefined)) });
  await h.run(OPEN - 60_000);
  const t0 = Date.now();
  await h.run(OPEN + 3 * 60_000);
  assert.ok(Date.now() - t0 < 2_000, "the passes ran on");
  assert.equal(started, 1);
});

test("errors inside the shadow never reach the worker", () => {
  const sw = new ShadowWatch({ enabled: true, watchSetSize: 300, minDollarVolume: 1e8, now: () => { throw new Error("boom"); }, log: () => undefined, universe: async () => [], dailyBars: async () => new Map(), tradableSymbols: async () => new Set(), snapshots: async () => ({ body: {}, rateRemaining: null }), busy: () => false });
  assert.doesNotThrow(() => sw.onPass({ date: "2026-12-14", openAt: new Date(OPEN), closeAt: new Date(OPEN + 1), loadDay: false, approved: true, pauses: [], ceilingUsd: 1, cushionFraction: null, liveList: [] }));
  assert.doesNotThrow(() => sw.onTrade("A", "bad"));
});

test("the warm-up row: seconds from the list time to the 12th print for today's listed names, written 10 minutes later", async () => {
  const h = harness();
  await h.run(OPEN + 15 * 60_000 + 15_000);
  const since = (h.logs.find((l) => l.event === "shadow_list")!.data!.lastRound as string);
  const t0 = Date.parse(since);
  for (let i = 1; i <= 12; i++) h.sw.onTrade("SAAA", new Date(t0 + i * 1000).toISOString());
  for (let i = 1; i <= 5; i++) h.sw.onTrade("SAAB", new Date(t0 + i * 1000).toISOString());
  h.sw.onTrade("OTHER", new Date(t0 + 1000).toISOString());
  await h.run(t0 + 10 * 60_000 + 5_000);
  const w = h.logs.find((l) => l.event === "shadow_warmup")!;
  assert.deepEqual(w.data!.seconds, { SAAA: 12, SAAB: null });
  assert.equal(w.data!.reached, 1);
  assert.equal(h.logs.filter((l) => l.event === "shadow_warmup").length, 1);
});

test("a new day starts fresh", async () => {
  const h = harness();
  await h.run(OPEN + 16 * 60_000);
  const DAY = 86_400_000;
  h.setNow(OPEN + DAY - 14 * 60_000);
  await h.run(OPEN + DAY + 16 * 60_000, { date: "2026-12-15", openAt: new Date(OPEN + DAY), closeAt: new Date(OPEN + DAY + 390 * 60_000), pauses: [] });
  assert.equal(h.calls.universe, 2);
  assert.equal(h.logs.filter((l) => l.event === "shadow_list").length, 2);
});

test("busy just before the pause: once it clears, no round starts later than 10 s before the pause", async () => {
  const pause = Date.parse("2026-12-14T16:30:00Z");
  let busyNow = false;
  const h = harness({ busy: () => busyNow });
  await h.run(OPEN + 16 * 60_000);
  const before = h.calls.snapshots.length;
  h.setNow(pause - 15 * 60_000);
  await h.run(pause - 45_000);
  busyNow = true;
  await h.run(pause - 12_000);
  busyNow = false;
  await h.run(pause + 30_000);
  const late = h.calls.snapshots.slice(before);
  assert.ok(late.length > 0);
  assert.ok(late.every((s) => s.at <= pause - WATCH_PAUSE_GAP_MS), JSON.stringify(late.map((s) => (pause - s.at) / 1000)));
});

// ---------------- group 2 round 1 findings ----------------

test("R1-1: the cushion from a stored \"on 0.20\" is 0.002: with a 250 dollar ceiling a 249 dollar name is listed and a 250 dollar name is not", () => {
  const day = { isTradingDay: true, openAt: new Date(OPEN), closeAt: new Date(OPEN + 390 * 60_000), phases: { capped: "on 0.20", bracket: "stop 1.00 take 2.00" } } as any;
  const c = shadowCushion(day, new Date(OPEN + 60 * 60_000));
  assert.equal(c, 0.002);
  assert.equal(shadowCushion({ ...day, phases: { bracket: "stop 1.00 take 2.00" } }, new Date(OPEN + 60 * 60_000)), null);
  const end = OPEN + 15 * 60_000;
  const rounds = [round(end, { A: { p: 249, dayO: 240, tt: end }, B: { p: 250, dayO: 240, tt: end } })];
  const r = wouldBeList(["A", "B"], rounds, { ...openOpts(aggressive), ceilingUsd: 250, cushionFraction: c });
  assert.deepEqual(r.list.map((x) => x.symbol), ["A"]);
  assert.deepEqual(r.skips, { "above the ceiling": 1 });
  assert.match(src("src/worker.ts"), /cushionFraction: shadowCushion\(day, now\),/);
});

test("R1-2: the open row lands within 10 s of the list time whatever the passes' offset", async () => {
  for (const offset of [0, 1_000, 2_500, 4_999]) {
    const h = harness();
    h.setNow(OPEN - 14 * 60_000 + offset);
    await h.run(OPEN + 16 * 60_000);
    const row = h.logs.find((l) => l.event === "shadow_list" && l.data!.window === "open")!;
    const late = row.at - (OPEN + 15 * 60_000);
    // Written when the list-time round finishes (the fake round is instant): no later than the first pass after the list time.
    assert.ok(late >= 0 && late < 5_000, `offset ${offset}: ${late} ms after the list time`);
    assert.equal((row.data!.presets as any).conservative.listed, 30);
  }
});

// Changed by Michael's decision 2 of 2026-12-14: a skipped or failed round in the hold span is a missing read, not a failure, while at least 80%
// of the span's reads are present (9 of 11 on the 30 s grid); fewer is "too few reads in the hold time"; a present read below the reference fails.
test("R1-3 (decision 2 of 2026-12-14): rounds skipped or failed inside the hold span are missing reads; under 80% present the name fails", () => {
  const end = OPEN + 15 * 60_000;
  const all = (skipFrom: number, skipTo: number, failAt: number | null = null) => {
    const rs: Round[] = [];
    for (let t = OPEN; t <= end; t += 30_000) {
      if (t >= skipFrom && t < skipTo) continue;
      rs.push(round(t, { A: { p: 51, dayO: 50, tt: t, mT: t - 30_000, mL: 50.5 } }, t !== failAt));
    }
    return rs;
  };
  assert.equal(wouldBeList(["A"], all(0, 0), openOpts()).list.length, 1, "every grid time: held");
  // Nothing from 8:39 until the 8:45 round (the reviewer's probe): 1 of 11.
  assert.deepEqual(wouldBeList(["A"], all(OPEN + 9 * 60_000 + 30_000, end), openOpts()).skips, { "too few reads in the hold time": 1 });
  // One grid time skipped (busy, or a round still running): 10 of 11, held.
  assert.equal(wouldBeList(["A"], all(end - 120_000, end - 90_000), openOpts()).list.length, 1);
  // Two skipped: 9 of 11, exactly the 80% rounded up, held; three: 8 of 11, too few.
  assert.equal(wouldBeList(["A"], all(end - 120_000, end - 60_000), openOpts()).list.length, 1);
  assert.deepEqual(wouldBeList(["A"], all(end - 150_000, end - 60_000), openOpts()).skips, { "too few reads in the hold time": 1 });
  // A failed round in the span (and the grid times its longer wait jumps over): 7 of 11, too few.
  assert.deepEqual(wouldBeList(["A"], all(end - 150_000, end - 60_000, end - 180_000), openOpts()).skips, { "too few reads in the hold time": 1 });
  const r = wouldBeList(["A"], all(end - 150_000, end - 60_000, end - 180_000), openOpts());
  assert.deepEqual([r.holdSlots, r.holdSlotsGood, r.holdSlotsNeeded, r.holdThin, r.holdGap], [11, 7, 9, true, true]);
  // A present read below the reference still fails, with one skip in the span.
  const dip = all(end - 120_000, end - 90_000).map((x) => (x.at === end - 60_000 ? round(x.at, { A: { p: 49.9, dayO: 50, tt: x.at, mT: x.at - 30_000, mL: 50.5 } }) : x));
  assert.deepEqual(wouldBeList(["A"], dip, openOpts()).skips, { "not held above the reference": 1 });
  // A good round without the name's read is a missing read for that name only.
  const noRead = all(0, 0).map((x) => (x.at >= end - 150_000 && x.at < end - 60_000 ? round(x.at, {}) : x));
  assert.deepEqual(wouldBeList(["A"], noRead, openOpts()).skips, { "too few reads in the hold time": 1 });
  // A skip before the span does not count; the aggressive preset has no hold rule.
  assert.equal(wouldBeList(["A"], all(OPEN + 60_000, OPEN + 120_000), openOpts()).list.length, 1);
  assert.equal(wouldBeList(["A"], all(end - 120_000, end - 90_000), openOpts(aggressive)).list.length, 1);
});

// Group 1 round 1 B1 (decision 2 of 2026-12-14, "judge only the reads that exist"): a read kept from a round that was cut short (failed, or
// abandoned because busy came on after its first batch) exists, so it is judged against the reference; it never counts toward presence.
test("B1: a read below the reference in a failed or abandoned round fails the hold; such a round never counts as present", () => {
  const end = OPEN + 15 * 60_000;
  const rounds = (at: number, p: number, ok: boolean) => {
    const rs: Round[] = [];
    for (let t = OPEN; t <= end; t += 30_000) rs.push(t === at ? round(t, { A: { p, dayO: 50, tt: t, mT: t - 30_000, mL: 50.5 } }, ok) : round(t, { A: { p: 51, dayO: 50, tt: t, mT: t - 30_000, mL: 50.5 } }));
    return rs;
  };
  // A failed round at 8:42 with a read at 49 (below the open of 50): not held.
  assert.deepEqual(wouldBeList(["A"], rounds(end - 180_000, 49, false), openOpts()).skips, { "not held above the reference": 1 });
  // The same round at 51: a missing read only (10 of 11), held.
  assert.equal(wouldBeList(["A"], rounds(end - 180_000, 51, false), openOpts()).list.length, 1);
  // A good round and a cut-short one in the same slot, the cut-short one at 49: not held.
  const both = [...rounds(0, 51, true), round(end - 180_000 + 10_000, { A: { p: 49, dayO: 50, tt: end - 170_000, mT: end - 210_000, mL: 50.5 } }, false)].sort((a, b) => a.at - b.at);
  assert.deepEqual(wouldBeList(["A"], both, openOpts()).skips, { "not held above the reference": 1 });
  // Presence still comes from good rounds only: three slots whose only round failed (with good prices) leave 8 of 11, too few.
  const failed = rounds(0, 51, true).map((x) => (x.at >= end - 150_000 && x.at < end - 60_000 ? { ...x, ok: false } : x));
  assert.deepEqual(wouldBeList(["A"], failed, openOpts()).skips, { "too few reads in the hold time": 1 });
});

test("B1 through the real OpenWatch (the list step's watch): a round abandoned after its first batch read below the open lists none of those names", async () => {
  const LIST = OPEN + 15 * 60_000;
  const DIP_AT = OPEN + 12 * 60_000;
  const syms = Array.from({ length: 150 }, (_, i) => "S" + String(i).padStart(3, "0").replace(/\d/g, (d) => "ABCDEFGHIJ"[Number(d)]!));
  const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
  let now = OPEN;
  let flag = false;
  const snapshots = async (s: string[]) => {
    const dip = now === DIP_AT;
    if (dip) flag = true;
    return { body: Object.fromEntries(s.map((x) => [x, { latestTrade: { p: dip ? 49 : 51, t: new Date(now).toISOString() }, dailyBar: { o: 50, t: "2026-12-14T05:00:00Z", v: 1000, vw: 50.5 }, minuteBar: { t: new Date(now - (now % 60_000)).toISOString(), l: 50.5 } }])), rateRemaining: 150 };
  };
  const ow = new OpenWatch({ now: () => new Date(now), log: () => undefined, snapshots: snapshots as any, busy: () => { const v = flag; flag = false; return v; }, clock: () => now } as any);
  ow.begin("2026-12-14", syms, new Date(OPEN), new Date(LIST));
  while (now <= LIST + 5_000) { ow.onPass(); await flush(); now += 5_000; }
  const res = ow.result();
  assert.equal(res.state, "ready");
  if (res.state !== "ready") return;
  const dipRound = res.rounds.find((r) => r.at === DIP_AT)!;
  assert.equal(dipRound.ok, false, "abandoned when busy came on");
  const dipped = [...dipRound.reads.entries()].filter(([, r]) => r.p === 49).map(([s]) => s);
  assert.equal(dipped.length, 100, "its first batch was read");
  const okRounds = res.rounds.filter((r) => r.ok);
  const built = wouldBeList(syms, res.rounds, { kind: "open", openAtMs: OPEN, windowStartMs: OPEN, endMs: okRounds[okRounds.length - 1]!.at, listAtMs: LIST, tradeDate: "2026-12-14", preset: conservative, ceilingUsd: 200, cushionFraction: null, size: 30, pollMs: 30_000 });
  assert.equal(built.list.filter((x) => dipped.includes(x.symbol)).length, 0);
  assert.equal(built.skips["not held above the reference"], 100);
  assert.equal(built.qualified, 50, "the 50 names in the batch never read are a missing read only (10 of 11)");
  assert.equal(built.holdThin, false);
});

test("M2: the 80% is rounded up (a 4-minute hold: 9 slots, 8 needed, so 7 of 9 is too few)", () => {
  const end = OPEN + 15 * 60_000;
  const p4 = { ...conservative, holdMinutes: 4 };
  const all = (skip: number[]) => {
    const rs: Round[] = [];
    for (let t = OPEN; t <= end; t += 30_000) if (!skip.includes(t)) rs.push(round(t, { A: { p: 51, dayO: 50, tt: t, mT: t - 30_000, mL: 50.5 } }));
    return rs;
  };
  const one = wouldBeList(["A"], all([end - 60_000]), openOpts(p4));
  assert.deepEqual([one.list.length, one.holdSlots, one.holdSlotsGood, one.holdSlotsNeeded], [1, 9, 8, 8]);
  assert.deepEqual(wouldBeList(["A"], all([end - 60_000, end - 90_000]), openOpts(p4)).skips, { "too few reads in the hold time": 1 });
});

// Changed by Michael's decision 2 of 2026-12-14 ("A skipped round must not empty the list"): a short busy spell in the hold span leaves at least
// 17 of its 21 reads (15 s grid), so both presets list 30; a long one leaves too few, and the conservative preset lists nothing.
test("R1-3 (decision 2 of 2026-12-14): a short busy spell inside the hold span: both presets list 30; a long one: the conservative preset lists nothing", async () => {
  const h = harness();
  await h.run(OPEN + 13 * 60_000);
  h.setBusy(true);
  await h.run(OPEN + 13 * 60_000 + 40_000);
  h.setBusy(false);
  await h.run(OPEN + 16 * 60_000);
  const row = h.logs.find((l) => l.event === "shadow_list" && l.data!.window === "open")!;
  const p = row.data!.presets as any;
  assert.equal(p.conservative.listed, 30);
  assert.equal(p.aggressive.listed, 30);
  assert.ok(Number(row.data!.skippedBusy) >= 1);
  assert.equal(p.conservative.holdSlots, 21);
  assert.equal(p.conservative.holdSlotsNeeded, 17);
  assert.ok(p.conservative.holdSlotsGood >= 17 && p.conservative.holdSlotsGood < 21, String(p.conservative.holdSlotsGood));
  assert.equal(p.conservative.holdGap, true);
  assert.equal(p.aggressive.holdSlots, undefined, "no hold rule, no slots");
  const h2 = harness();
  await h2.run(OPEN + 12 * 60_000);
  h2.setBusy(true);
  await h2.run(OPEN + 13 * 60_000 + 30_000);
  h2.setBusy(false);
  await h2.run(OPEN + 16 * 60_000);
  const p2 = h2.logs.find((l) => l.event === "shadow_list" && l.data!.window === "open")!.data!.presets as any;
  assert.equal(p2.conservative.listed, 0);
  assert.equal(p2.conservative.skips["too few reads in the hold time"], 150);
  assert.ok(p2.conservative.holdSlotsGood < 17, String(p2.conservative.holdSlotsGood));
  assert.equal(p2.aggressive.listed, 30);
});

test("R1-4: a window stopped after failures writes its row with no list for both presets, and the failed rounds by cause", async () => {
  const h = harness({ snapshots: async (s) => { if (h.now >= OPEN + 3 * 60_000) throw new Error("Alpaca data /v2/stocks/snapshots answered 429"); return { body: Object.fromEntries(s.map((x) => [x, { latestTrade: { p: 51, t: new Date(h.now).toISOString() }, dailyBar: { o: 50, t: "2026-12-14T05:00:00Z", v: 1000, vw: 50.5 }, minuteBar: { t: new Date(h.now).toISOString(), l: 50.5 } }])), rateRemaining: 150 }; } });
  await h.run(OPEN + 16 * 60_000);
  const row = h.logs.find((l) => l.event === "shadow_list" && l.data!.window === "open")!;
  const p = row.data!.presets as any;
  for (const k of ["conservative", "aggressive"]) {
    assert.equal(p[k].listed, 0, k);
    assert.deepEqual(p[k].skips, { "no usable watch data at the list time": 150 }, k);
  }
  assert.equal(row.data!.stoppedAfterFailures, true);
  assert.deepEqual(row.data!.failedRounds, { "http 429": WATCH_MAX_FAILED_ROUNDS });
  assert.match(String(row.data!.roundTimes), /^0,15,30,.*,165,180x,195x,225x$/, "every 15 s, then the failure waits of 15 s and 30 s");
});

test("R1-4: a failed list-time round: no list, the row by the deadline (the fallback)", async () => {
  const listAt = OPEN + 15 * 60_000;
  const h = harness({ snapshots: async (s) => { if (h.now >= listAt) throw new Error("timeout"); return { body: Object.fromEntries(s.map((x) => [x, { latestTrade: { p: 51, t: new Date(h.now).toISOString() }, dailyBar: { o: 50, t: "2026-12-14T05:00:00Z", v: 1000, vw: 50.5 }, minuteBar: { t: new Date(h.now).toISOString(), l: 50.5 } }])), rateRemaining: 150 }; } });
  await h.run(OPEN + 16 * 60_000);
  const row = h.logs.find((l) => l.event === "shadow_list" && l.data!.window === "open")!;
  assert.equal((row.data!.presets as any).conservative.skips["no usable watch data at the list time"], 150);
  assert.ok(row.at - listAt <= 10_000, String(row.at - listAt));
  assert.deepEqual(row.data!.failedRounds, { error: 1 });
});

test("R1 notes 1 and 2: a pause window whose first round failed has no start price; a day bar from another day is no volume", () => {
  const pause = Date.parse("2026-12-14T16:30:00Z");
  const start = pause - 15 * 60_000;
  const end = pause - 15_000;
  const rs: Round[] = [];
  for (let t = start; t <= end; t += 30_000) rs.push(round(t, { R: { p: 100 + (t - start) / 100_000, dayV: 1_000_000 + (t - start) / 100, tt: t } }, t !== start));
  const o = { kind: "pause" as const, openAtMs: OPEN, windowStartMs: start, endMs: end, tradeDate: "2026-12-14", ceilingUsd: 200, cushionFraction: null, size: 30, pollMs: 30_000, preset: { ...aggressive, windowMinutes: 15 } };
  assert.deepEqual(wouldBeList(["R"], rs, o).skips, { "no start price": 1 });
  const ok = rs.map((r) => ({ ...r, ok: true }));
  assert.equal(wouldBeList(["R"], ok, o).list.length, 1);
  const old = ok.map((r) => round(r.at, { R: { ...r.reads.get("R")!, dayT: "2026-12-11T05:00:00Z" } }));
  assert.deepEqual(wouldBeList(["R"], old, o).skips, { "no volume": 1 });
});

test("R1 notes 7 and 9: the watch-set row names the newest daily bar and what is fixed in code", async () => {
  const h = harness();
  await h.run(OPEN - 5 * 60_000);
  const set = h.logs.find((l) => l.event === "shadow_watch_set")!;
  assert.equal(set.data!.newestBarDate, "2026-12-05");
  assert.deepEqual(set.data!.fixedInCode, { minPrice: 10, pollMs: 15_000, holdMinPresent: 0.8, presets: ["conservative", "aggressive"] });
});

// ---------------- group 1 round 1 findings ----------------

// Records the time limit of every request (AbortSignal.timeout's argument) while fn runs.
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
const answer = (status: number, body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers });

test("B1: the bulk asset read has its own 30 s limit and one try; every other trading read keeps 10 s and 3 tries", async () => {
  assert.equal(ASSETS_TIMEOUT_MS, 30_000);
  const urls: string[] = [];
  const ok = new AlpacaTrading(testSettings, { retryDelayMs: 0, fetchImpl: (async (u: URL) => (urls.push(String(u)), answer(200, [{ symbol: "AAA", tradable: true, status: "active" }, { symbol: "BBB", tradable: false, status: "active" }]))) as any });
  const a = await timeouts(() => ok.activeTradableSymbols());
  assert.deepEqual(a.ms, [30_000]);
  assert.deepEqual([...(a.result as Set<string>)], ["AAA"]);
  assert.match(urls[0]!, /\/v2\/assets\?status=active&asset_class=us_equity$/);
  let n = 0;
  const bad = new AlpacaTrading(testSettings, { retryDelayMs: 0, fetchImpl: (async () => (n++, answer(500, { message: "down" }))) as any });
  const b = await timeouts(() => bad.activeTradableSymbols());
  assert.ok(b.result instanceof Error);
  assert.equal(n, 1, "one try (the pre-filter's own 3 tries bound it)");
  n = 0;
  const p = await timeouts(() => bad.listPositions());
  assert.ok(p.result instanceof Error);
  assert.deepEqual(p.ms, [10_000, 10_000, 10_000], "other reads unchanged: 10 s, 3 tries");
});

test("B2 part 3: snapshotsRaw passes its time limit, uses the configured feed, reads the rate header and throws on a 429", async () => {
  const urls: string[] = [];
  const s = { alpaca: { dataBaseUrl: "https://data.example", keyId: "k", secretKey: "s", dataFeed: "iex" } } as never;
  const d = new AlpacaData(s, (async (u: URL) => (urls.push(String(u)), answer(200, { AAA: { latestTrade: { p: 1 } } }, { "x-ratelimit-remaining": "187" }))) as any);
  const r = await timeouts(() => d.snapshotsRaw(["AAA", "BBB", "AAA", "bad!"], 7_500));
  assert.deepEqual(r.ms, [7_500]);
  assert.equal((r.result as any).rateRemaining, 187);
  assert.match(urls[0]!, /^https:\/\/data\.example\/v2\/stocks\/snapshots\?feed=iex&symbols=AAA%2CBBB$/);
  const d429 = new AlpacaData(s, (async () => answer(429, { message: "too many" })) as any);
  const e = await timeouts(() => d429.snapshotsRaw(["AAA"], 5_000));
  assert.match(String((e.result as Error).message), /^Alpaca data \/v2\/stocks\/snapshots answered 429$/);
});

test("B2 part 2: each request's time limit is at most 10 s and shrinks to the round's 15 s; past 15 s the round fails ('time limit')", async () => {
  let clockMs = 0;
  const limits: number[] = [];
  const h = harness({
    clock: () => clockMs,
    snapshots: async (s, timeoutMs) => {
      limits.push(timeoutMs);
      clockMs += 8_000; // each request takes 8 s on the round clock
      return { body: Object.fromEntries(s.map((x) => [x, { latestTrade: { p: 51, t: new Date(h.now).toISOString() }, dailyBar: { o: 50, t: "2026-12-14T05:00:00Z", v: 1000, vw: 50.5 }, minuteBar: { t: new Date(h.now).toISOString(), l: 50.5 } }])), rateRemaining: 150 };
    },
  });
  await h.run(OPEN + 5_000);
  assert.deepEqual(limits.slice(0, 2), [10_000, 7_000], "150 names: 2 requests; the second gets what is left of 15 s");
  await h.run(OPEN + 16 * 60_000);
  const row = h.logs.find((l) => l.event === "shadow_list" && l.data!.window === "open")!;
  assert.equal((row.data!.failedRounds as any)["time limit"], WATCH_MAX_FAILED_ROUNDS);
  assert.ok(limits.every((x) => x <= 10_000 && x >= 1_000));
});

test("B2 part 4: the pre-filter never starts at or after 2 minutes before the open", async () => {
  const late = harness();
  late.setNow(OPEN - 2 * 60_000);
  await late.run(OPEN + 20 * 60_000);
  assert.equal(late.calls.universe, 0);
  assert.equal(late.calls.snapshots.length, 0);
  const just = harness();
  just.setNow(OPEN - 2 * 60_000 - 5_000);
  await just.run(OPEN - 2 * 60_000 + 5_000);
  assert.equal(just.calls.universe, 1);
});

test("notes 2 and 5: a round abandoned because busy came on is not a failure (the window goes on); a repeating pass fault logs at most 5 rows", async () => {
  let b = false;
  // Busy comes on during the 8:31 round (after its first request) and goes off by the clock at 8:34.
  const h = harness({ busy: () => b && h.now < OPEN + 4 * 60_000, snapshots: async (s) => { if (h.now >= OPEN + 60_000 && h.now < OPEN + 65_000) b = true; return { body: Object.fromEntries(s.map((x) => [x, { latestTrade: { p: 51, t: new Date(h.now).toISOString() }, dailyBar: { o: 50, t: "2026-12-14T05:00:00Z", v: 1000, vw: 50.5 }, minuteBar: { t: new Date(h.now).toISOString(), l: 50.5 } }])), rateRemaining: 150 }; } });
  await h.run(OPEN + 16 * 60_000);
  const row = h.logs.find((l) => l.event === "shadow_list" && l.data!.window === "open")!;
  assert.equal(row.data!.stoppedAfterFailures, false);
  assert.ok(Number((row.data!.failedRounds as any).busy) >= 1);
  assert.equal((row.data!.presets as any).aggressive.listed, 30);
  const f = harness({ now: () => { throw new Error("clock broke"); } });
  for (let i = 0; i < 40; i++) f.sw.onPass(f.ctx());
  assert.equal(f.logs.filter((l) => l.event === "shadow_error").length, 5);
});

test("notes 1 and 6: the rounds and the pre-filter cannot raise an unhandled rejection; the worker guards onTrade at its call site", () => {
  const s = src("src/shadow-watch.ts");
  assert.match(s, /this\.runRound\(w\)\.catch\(\(\) => undefined\);/);
  assert.match(s, /\}\)\(\)\.catch\(\(\) => undefined\);/);
  assert.match(src("src/worker.ts"), /try \{\n {8}this\.d\.shadow\.onTrade\(t\.symbol, t\.time\);/);
});

test("R1-4: the list-time round skipped (busy from just before the list time): no list from the round before it", async () => {
  const listAt = OPEN + 15 * 60_000;
  const h = harness();
  await h.run(listAt - 10_000);
  h.setBusy(true);
  await h.run(OPEN + 16 * 60_000);
  const row = h.logs.find((l) => l.event === "shadow_list" && l.data!.window === "open")!;
  const p = row.data!.presets as any;
  assert.deepEqual(p.aggressive.skips, { "no usable watch data at the list time": 150 });
  assert.equal(p.conservative.listed, 0);
});

test("note 2: rounds in a row abandoned because busy came on do not stop the window; the rounds stay on the 15 s grid (decision 3 of 2026-12-14)", async () => {
  // Busy comes on after each round's first request from 8:31 to 8:34 (read once, then cleared), so each of those rounds is abandoned.
  let flag = false;
  const h = harness({
    busy: () => { const v = flag; flag = false; return v; },
    snapshots: async (s) => {
      if (h.now >= OPEN + 60_000 && h.now < OPEN + 4 * 60_000) flag = true;
      return { body: Object.fromEntries(s.map((x) => [x, { latestTrade: { p: 51, t: new Date(h.now).toISOString() }, dailyBar: { o: 50, t: "2026-12-14T05:00:00Z", v: 1000, vw: 50.5 }, minuteBar: { t: new Date(h.now).toISOString(), l: 50.5 } }])), rateRemaining: 150 };
    },
  });
  await h.run(OPEN + 16 * 60_000);
  const row = h.logs.find((l) => l.event === "shadow_list" && l.data!.window === "open")!;
  assert.equal(row.data!.stoppedAfterFailures, false);
  assert.ok(Number((row.data!.failedRounds as any).busy) >= 3);
  assert.match(String(row.data!.roundTimes), /^0,15,30,45,60x,75x,90x,105x,120x,135x,150x,165x,180x,195x,210x,225x,240,255,/);
  assert.equal((row.data!.presets as any).conservative.listed, 30);
});

// ---------------- round 2 notes ----------------

test("R2 note 1: prints in the seconds after the list time, before the row, count toward the warm-up", async () => {
  const h = harness();
  h.setNow(OPEN - 14 * 60_000 + 4_999);
  await h.run(OPEN + 15 * 60_000 - 1);
  const listAt = OPEN + 15 * 60_000;
  for (let i = 0; i < 12; i++) h.sw.onTrade("SAAA", new Date(listAt + 500 + i * 400).toISOString());
  h.sw.onTrade("SAAB", new Date(listAt - 1_000).toISOString()); // before the list time: not counted
  await h.run(OPEN + 26 * 60_000);
  const wu = h.logs.find((l) => l.event === "shadow_warmup")!;
  assert.equal((wu.data!.seconds as any).SAAA, 5);
  assert.equal((wu.data!.seconds as any).SAAB, null);
});

test("R2 note 2: a pause window whose first grid time was skipped (busy) has no start price, not a later round's", () => {
  const pause = Date.parse("2026-12-14T16:30:00Z");
  const start = pause - 15 * 60_000;
  const end = pause - 10_000;
  const rs: Round[] = [];
  const grid = (): number[] => { const g: number[] = []; for (let t = start; t <= pause - 30_000; t += 30_000) g.push(t); g.push(pause - 15_000); return g; };
  for (const t of grid()) if (t !== pause - 10 * 60_000) rs.push(round(t, { R: { p: 100 + (t - start) / 100_000, dayV: 1_000_000 + (t - start) / 100, tt: t } }));
  const o = { kind: "pause" as const, openAtMs: OPEN, windowStartMs: start, endMs: end, listAtMs: pause - 15_000, tradeDate: "2026-12-14", ceilingUsd: 200, cushionFraction: null, size: 30, pollMs: 30_000, preset: aggressive };
  assert.deepEqual(wouldBeList(["R"], rs, o).skips, { "no start price": 1 });
  const all: Round[] = [];
  for (const t of grid()) all.push(round(t, { R: { p: 100 + (t - start) / 100_000, dayV: 1_000_000 + (t - start) / 100, tt: t } }));
  assert.equal(wouldBeList(["R"], all, o).list.length, 1);
});

// Changed by Michael's decision 2 of 2026-12-14: the list-time round is still its own grid point (12 slots on the 30 s grid, 10 needed), but one
// or two skipped rounds are missing reads, not failures; three are too few.
// The tests-and-comments commit (group 1 round 1's note 4): this test builds the OLD pause timing, reads every 30 s (pollMs 30 s) with the
// list-time read 15 s before the pause, off that grid. It stays valid as a unit test of wouldBeList's hold rule, but it is not today's
// timing: since Michael's items 2 and 3 of 2026-12-14 (after the 12:30 review) both watches read every 15 s and a pause window's last read
// is due 30 s before the pause, on the grid (21 slots in the hold time, 17 needed; see pause-list-2026-12-13.test.ts and N-B on the 15 s grid).
test("R2 note 3 (decision 2 of 2026-12-14): at a pause, one or two skipped rounds in the hold span are missing reads; three are too few (the list-time round is its own grid point)", () => {
  const pause = Date.parse("2026-12-14T16:30:00Z");
  const start = pause - 15 * 60_000;
  const make = (skip: number | null) => {
    const rs: Round[] = [];
    const times: number[] = [];
    for (let t = start; t <= pause - 30_000; t += 30_000) times.push(t);
    times.push(pause - 15_000);
    for (const t of times) if (t !== skip) rs.push(round(t, { R: { p: 102, dayV: 1_000_000 + (t - start) / 100, tt: t, mT: t - 30_000, mL: 101 } }));
    rs[0] = round(start, { R: { p: 100, dayV: 1_000_000, tt: start } });
    return rs;
  };
  const o = { kind: "pause" as const, openAtMs: OPEN, windowStartMs: start, endMs: pause - 10_000, listAtMs: pause - 15_000, tradeDate: "2026-12-14", ceilingUsd: 200, cushionFraction: null, size: 30, pollMs: 30_000, preset: conservative };
  assert.equal(wouldBeList(["R"], make(null), o).list.length, 1, "every round: held");
  assert.equal(wouldBeList(["R"], make(pause - 30_000), o).list.length, 1);
  assert.equal(wouldBeList(["R"], make(pause - 60_000), o).list.length, 1);
  const r = wouldBeList(["R"], make(pause - 30_000), o);
  assert.deepEqual([r.holdSlots, r.holdSlotsGood, r.holdSlotsNeeded, r.holdThin], [12, 11, 10, false]);
  const many = (skips: number[]) => make(null).filter((x) => !skips.includes(x.at));
  assert.equal(wouldBeList(["R"], many([pause - 30_000, pause - 60_000]), o).list.length, 1, "10 of 12");
  assert.deepEqual(wouldBeList(["R"], many([pause - 30_000, pause - 60_000, pause - 90_000]), o).skips, { "too few reads in the hold time": 1 });
});

test("group 1 R2 note 1: with 3 batches, the round's 15 s limit stops the third request (the check inside the loop)", async () => {
  let clockMs = 0;
  const limits: number[] = [];
  const syms = Array.from({ length: 250 }, (_, i) => `T${String.fromCharCode(65 + Math.floor(i / 26) % 26)}${String.fromCharCode(65 + (i % 26))}`);
  const h = harness({
    clock: () => clockMs,
    universe: async () => syms,
    dailyBars: async (s) => new Map(s.map((x) => [x, Array.from({ length: 5 }, (_, i) => ({ t: `2026-12-0${i + 1}T05:00:00Z`, o: 50, h: 50, l: 50, c: 50, v: 5_000_000 }))])),
    tradableSymbols: async () => new Set(syms),
    snapshots: async (s, timeoutMs) => {
      limits.push(timeoutMs);
      clockMs += 8_000;
      return { body: {}, rateRemaining: 150 };
    },
  });
  await h.run(OPEN + 5_000);
  assert.deepEqual(limits, [10_000, 7_000], "no third request after 16 s");
});

// Michael's item 4 of 2026-12-14 (after the 12:30 review): group 1's two suggested pins from the hold rule's round 2.
test("N-B: a read with no price is not a read present (three such slots leave 8 of 11: too few)", () => {
  const end = OPEN + 15 * 60_000;
  const rs: Round[] = [];
  for (let t = OPEN; t <= end; t += 30_000) rs.push(round(t, { A: { p: t >= end - 150_000 && t < end - 60_000 ? null : 51, dayO: 50, tt: t, mT: t - 30_000, mL: 50.5 } }));
  const r = wouldBeList(["A"], rs, openOpts());
  assert.deepEqual(r.skips, { "too few reads in the hold time": 1 });
  assert.equal(r.holdSlotsGood, 11, "the rounds were good; only the name's price was missing");
  // The control: two such slots leave 9 of 11, exactly the 80% (this unit test reads on a 30 s grid, pollMs 30 s): the name is listed.
  const rs2: Round[] = [];
  for (let t = OPEN; t <= end; t += 30_000) rs2.push(round(t, { A: { p: t >= end - 120_000 && t < end - 60_000 ? null : 51, dayO: 50, tt: t, mT: t - 30_000, mL: 50.5 } }));
  assert.deepEqual(wouldBeList(["A"], rs2, openOpts()).list.map((x) => x.symbol), ["A"]);
});

// The tests-and-comments commit (Michael's answer 4 of 2026-12-14; group 1 round 1's note 6): N-B again on the 15 s grid both watches read
// on in production (WATCH_POLL_MS): 21 slots in the 5-minute hold time, 17 needed (80% rounded up). The 30 s test above is kept.
test("N-B on the 15 s grid: a read with no price is not a read present (five such slots leave 16 of 21: too few; four leave 17: listed)", () => {
  const end = OPEN + 15 * 60_000;
  const o = { ...openOpts(), pollMs: WATCH_POLL_MS };
  assert.equal(WATCH_POLL_MS, 15_000);
  const rounds = (from: number, to: number): Round[] => {
    const rs: Round[] = [];
    for (let t = OPEN; t <= end; t += 15_000) rs.push(round(t, { A: { p: t >= from && t < to ? null : 51, dayO: 50, tt: t, mT: t - 30_000, mL: 50.5 } }));
    return rs;
  };
  const r = wouldBeList(["A"], rounds(end - 150_000, end - 75_000), o);
  assert.deepEqual(r.skips, { "too few reads in the hold time": 1 });
  assert.deepEqual([r.holdSlots, r.holdSlotsGood, r.holdSlotsNeeded], [21, 21, 17], "the rounds were good; only the name's price was missing");
  // The control: four such slots leave 17 of 21, exactly the 80%: the name is listed.
  assert.deepEqual(wouldBeList(["A"], rounds(end - 135_000, end - 75_000), o).list.map((x) => x.symbol), ["A"]);
  assert.deepEqual(wouldBeList(["A"], rounds(0, 0), o).list.map((x) => x.symbol), ["A"], "every read present");
});

test("N-C: a round skipped because busy is followed by the next one 15 s later, not 30", async () => {
  const h = harness({ busy: () => h.now === OPEN + 60_000 });
  await h.run(OPEN + 16 * 60_000);
  const row = h.logs.find((l) => l.event === "shadow_list" && l.data!.window === "open")!;
  assert.equal(row.data!.skippedBusy, 1);
  assert.match(String(row.data!.roundTimes), /^0,15,30,45,75,90,105,/);
});
