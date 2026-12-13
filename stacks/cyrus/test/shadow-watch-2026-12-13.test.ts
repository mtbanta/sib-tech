// Piece 1 of builds/c2-proposal-2026-12-13-screen-after-open-revised.md: the shadow watch (logging only, shipped off).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PRESETS, ShadowWatch, WATCH_MAX_FAILED_ROUNDS, WATCH_PAUSE_GAP_MS, dayIsToday, failureWaitMs, parseSnapshots, prefilter, wouldBeList, type NameRead, type PassContext, type Round, type ShadowDeps } from "../src/shadow-watch.ts";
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
  assert.match(toml, /^\s*SHADOW_WATCH = "off"$/m);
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

test("the three shadow events are stored (the run log keeps them)", () => {
  for (const e of ["shadow_watch_set", "shadow_list", "shadow_warmup"]) assert.ok(STORED_INFO_EVENTS.has(e), e);
});

test("structure: the worker only calls onPass and onTrade, inside try or the shadow's own guard; main passes the shadow only when switched on", () => {
  const w = src("src/worker.ts");
  assert.match(w, /if \(this\.d\.shadow\) this\.shadowPass\(current, now\);/);
  assert.match(w, /if \(this\.d\.shadow\) this\.d\.shadow\.onTrade\(t\.symbol, t\.time\);/);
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
  assert.deepEqual([1, 2, 3, 9].map(failureWaitMs), [60_000, 120_000, 120_000, 120_000]);
});

const openOpts = (preset = conservative) => ({ kind: "open" as const, openAtMs: OPEN, windowStartMs: OPEN, endMs: OPEN + 15 * 60_000, tradeDate: "2026-12-14", preset, ceilingUsd: 200, cushionPct: null, size: 30 });

test("the would-be open list: up more than X from today's open, held for the last N minutes, under the ceiling, ranked by dollar volume; each skip counted", () => {
  const end = OPEN + 15 * 60_000;
  const rounds: Round[] = [];
  for (let t = OPEN; t <= end; t += 30_000) {
    rounds.push(round(t, {
      UP: { p: 51, dayO: 50, dayV: 1_000_000, dayVW: 50.5, tt: t },
      UP2: { p: 102, dayO: 100, dayV: 10_000, dayVW: 100.2, tt: t },
      FLAT: { p: 50.2, dayO: 50, tt: t },
      EXACT: { p: 101, dayO: 100, tt: t }, // exactly 1 percent: not more than X
      DIP: { p: t >= end - 3 * 60_000 && t < end - 60_000 ? 49 : 51, dayO: 50, tt: t }, // below the open inside the hold span
      OLD: { p: 51, dayO: 50, dayT: "2026-12-11T05:00:00Z", tt: t },
      DEAR: { p: 250, dayO: 240, tt: t },
      QUIET: { p: 51, dayO: 50, tt: OPEN - 60_000 },
    }));
  }
  const r = wouldBeList(["UP", "UP2", "FLAT", "EXACT", "DIP", "OLD", "DEAR", "QUIET", "GONE"], rounds, openOpts());
  assert.deepEqual(r.list.map((x) => x.symbol), ["UP", "UP2"]); // 50.5 M before 1 M
  assert.equal(r.list[0]!.chgPct, 2);
  assert.deepEqual(r.skips, { "not up enough": 2, "not held above the reference": 1, "no opening price": 1, "above the ceiling": 1, "no trade since the open": 1, "no read": 1 });
  // The aggressive preset has no hold rule: DIP passes.
  assert.ok(wouldBeList(["DIP"], rounds, openOpts(aggressive)).list.some((x) => x.symbol === "DIP"));
});

test("the would-be list fails closed: no ceiling decided, a failed last round, the cushion lowers the ceiling", () => {
  const end = OPEN + 15 * 60_000;
  const rounds = [round(end - 30_000, { A: { p: 51, dayO: 50, tt: end - 30_000 } }), round(end, { A: { p: 99.9, dayO: 90, tt: end } })];
  assert.deepEqual(wouldBeList(["A"], rounds, { ...openOpts(aggressive), ceilingUsd: null }).skips, { "no decided ceiling": 1 });
  assert.equal(wouldBeList(["A"], rounds, { ...openOpts(aggressive), ceilingUsd: 100 }).list.length, 1);
  assert.deepEqual(wouldBeList(["A"], rounds, { ...openOpts(aggressive), ceilingUsd: 100, cushionPct: 0.002 }).skips, { "above the ceiling": 1 }); // 100 / 1.002 = 99.8
  // The last good round is what counts: a failed round after it is ignored.
  const withFail = [...rounds, { at: end + 1, ok: false, reads: new Map() }];
  assert.equal(wouldBeList(["A"], withFail, { ...openOpts(aggressive), ceilingUsd: 200, endMs: end + 1 }).list.length, 1);
  assert.deepEqual(wouldBeList(["A"], [], openOpts()).skips, { "no read": 1 });
});

test("the would-be pause list: change from the window's first price, volume in the window times the average price, the window per preset", () => {
  const pause = Date.parse("2026-12-14T16:30:00Z");
  const start = pause - 15 * 60_000;
  const end = pause - WATCH_PAUSE_GAP_MS - 5_000;
  const rounds: Round[] = [];
  for (let t = start; t <= end; t += 30_000) {
    const k = (t - start) / (end - start);
    rounds.push(round(t, { R: { p: 100 + 2 * k, dayV: 1_000_000 + 10_000 * k, tt: t }, S: { p: 100 + 0.5 * k, tt: t }, LATE: { p: t >= pause - 10 * 60_000 ? 100 + 2 * k : 90, tt: t } }));
  }
  const o = { kind: "pause" as const, openAtMs: OPEN, windowStartMs: start, endMs: end, tradeDate: "2026-12-14", ceilingUsd: 200, cushionPct: null, size: 30 };
  const c = wouldBeList(["R", "S"], rounds, { ...o, preset: conservative });
  assert.deepEqual(c.list.map((x) => x.symbol), ["R"]);
  assert.ok(c.list[0]!.dollarVolume > 950_000 && c.list[0]!.dollarVolume < 1_010_000, String(c.list[0]!.dollarVolume)); // about 10,000 shares in the window at about 101
  assert.equal(c.skips["not up enough"], 1);
  // The aggressive window is 10 minutes: its reference is the first round 10 minutes before the end.
  const a = wouldBeList(["LATE"], rounds, { ...o, preset: aggressive });
  assert.equal(a.list.length, 1);
  assert.equal(wouldBeList(["LATE"], rounds, { ...o, preset: { ...aggressive, windowMinutes: 15 } }).list.length, 1); // 90 then above: up from 90
});

// ---------------- the watch (fake clock, fake reads) ----------------

function harness(over: Partial<ShadowDeps> = {}, opts: { failSnapshots?: number; failPrefilter?: number; slowMs?: number } = {}) {
  let now = OPEN - 14 * 60_000;
  const logs: Array<{ level: string; event: string; data?: Record<string, unknown> }> = [];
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
    log: (level, event, data) => void logs.push({ level, event, ...(data ? { data } : {}) }),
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
      return { body: Object.fromEntries(s.map((x) => [x, { latestTrade: { p: 51, t: new Date(now).toISOString() }, dailyBar: { o: 50, t: "2026-12-14T05:00:00Z", v: 1000, vw: 50.5 } }])), rateRemaining: 150 };
    },
    busy: () => busy,
    ...over,
  };
  const sw = new ShadowWatch(deps);
  const ctx = (o: Partial<PassContext> = {}): PassContext => ({ date: "2026-12-14", openAt: new Date(OPEN), closeAt: new Date(OPEN + 390 * 60_000), loadDay: false, approved: true, pauses: [new Date(Date.parse("2026-12-14T16:30:00Z"))], ceilingUsd: 200, cushionPct: null, liveList: ["SAAA", "SAAB"], ...o });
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

test("the normal day: one pre-filter before the open, rounds every 30 s from the open to the list time in batches of 100, then one would-be list row", async () => {
  const h = harness();
  await h.run(OPEN + 16 * 60_000);
  assert.deepEqual([h.calls.universe, h.calls.bars, h.calls.tradable], [1, 1, 1]);
  const set = h.logs.find((l) => l.event === "shadow_watch_set")!;
  assert.equal(set.data!.size, 150);
  const rounds = new Set(h.calls.snapshots.map((s) => s.at));
  assert.equal(rounds.size, 31, "8:30:00 to 8:45:00 every 30 s");
  assert.ok(h.calls.snapshots.every((s) => s.n <= 100));
  assert.ok(h.calls.snapshots.every((s) => s.at >= OPEN && s.at <= OPEN + 15 * 60_000 + 5_000));
  const list = h.logs.filter((l) => l.event === "shadow_list");
  assert.equal(list.length, 1);
  assert.equal(list[0]!.data!.window, "open");
  assert.equal(list[0]!.data!.rounds, 31);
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

test("failed rounds: the next waits 60 s then 120 s; after 3 failures the window stops (bounded)", async () => {
  const h = harness({}, { failSnapshots: 1000 });
  await h.run(OPEN + 16 * 60_000);
  const at = [...new Set(h.calls.snapshots.map((s) => s.at))];
  assert.equal(at.length, WATCH_MAX_FAILED_ROUNDS);
  assert.deepEqual(at.map((t) => (t - OPEN) / 1000), [0, 60, 180]);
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
  assert.doesNotThrow(() => sw.onPass({ date: "2026-12-14", openAt: new Date(OPEN), closeAt: new Date(OPEN + 1), loadDay: false, approved: true, pauses: [], ceilingUsd: 1, cushionPct: null, liveList: [] }));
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
