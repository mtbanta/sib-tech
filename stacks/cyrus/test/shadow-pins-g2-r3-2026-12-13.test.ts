// Piece 1 (the shadow watch): the group 2 round 3 reviewer's pinning tests (verdict PASS), adopted as written (test only). Each pins a design
// rule that the shipped code follows but no earlier test failed when it was broken.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PRESETS, ShadowWatch, prefilter, wouldBeList, type NameRead, type PassContext, type Round, type ShadowDeps } from "../src/shadow-watch.ts";
import type { Bar } from "../src/screen.ts";

const OPEN = Date.parse("2026-12-14T14:30:00Z");
const LIST = OPEN + 15 * 60_000;
const cons = PRESETS.find((p) => p.name === "conservative")!;
const aggr = PRESETS.find((p) => p.name === "aggressive")!;
const rd = (o: Partial<NameRead>): NameRead => ({ p: 50, tt: LIST, dayO: 49, dayT: "2026-12-14T05:00:00Z", dayV: 100_000, dayVW: 49.5, mT: LIST - 60_000, mL: 49.5, ...o });
const openO = (preset = aggr, over: Record<string, unknown> = {}) => ({ kind: "open" as const, openAtMs: OPEN, windowStartMs: OPEN, endMs: LIST + 5_000, listAtMs: LIST, tradeDate: "2026-12-14", preset, ceilingUsd: 250, cushionFraction: null, size: 30, pollMs: 30_000, ...over });
const one = (reads: Record<string, Partial<NameRead>>): Round[] => [{ at: LIST, ok: true, reads: new Map(Object.entries(reads).map(([s, r]) => [s, rd(r)])) }];

test("pin 4.1 step 2 order: not up enough is reported before above the ceiling", () => {
  assert.deepEqual(wouldBeList(["X"], one({ X: { p: 300, dayO: 300 } }), openO()).skips, { "not up enough": 1 });
});

test("pin answers 4 and 5: the open rank is by dollar volume (day bar volume times its volume-weighted price), not shares, not shares times the last price", () => {
  // CHEAP: 1,000,000 x 10 = 10 M (shares would put it first; shares x last price 20 M would too); DEAR: 60,000 x 200 = 12 M.
  const r = wouldBeList(["CHEAP", "DEAR"], one({ CHEAP: { p: 20, dayO: 19, dayV: 1_000_000, dayVW: 10 }, DEAR: { p: 200, dayO: 190, dayV: 60_000, dayVW: 200 } }), openO());
  assert.deepEqual(r.list.map((x) => [x.symbol, x.dollarVolume]), [["DEAR", 12_000_000], ["CHEAP", 10_000_000]]);
});

test("pin 4.1 step 2: under the ceiling means strictly under (a price at the ceiling is skipped)", () => {
  assert.deepEqual(wouldBeList(["X"], one({ X: { p: 250, dayO: 240 } }), openO()).skips, { "above the ceiling": 1 });
});

test("pin 3.3: at or above the reference holds (a round exactly at it, a minute low exactly at it)", () => {
  const rounds: Round[] = [];
  for (let t = OPEN; t <= LIST; t += 30_000) rounds.push({ at: t, ok: true, reads: new Map([["A", rd({ p: t === LIST ? 51 : 50, dayO: 50, tt: t, mT: t - 30_000, mL: 50 })]]) });
  assert.equal(wouldBeList(["A"], rounds, openO(cons)).list.length, 1);
});

test("pin 3.3: the conservative hold span is the last 5 minutes, both ends counted (11 reads)", () => {
  const listed = (dipAt: number) => {
    const rounds: Round[] = [];
    for (let t = OPEN; t <= LIST; t += 30_000) rounds.push({ at: t, ok: true, reads: new Map([["A", rd({ p: t === dipAt ? 49 : 51, dayO: 50, tt: t, mT: t - 30_000, mL: 50.5 })]]) });
    return wouldBeList(["A"], rounds, openO(cons)).list.length;
  };
  assert.equal(listed(LIST - 270_000), 0, "a dip 4.5 minutes before");
  assert.equal(listed(LIST - 300_000), 0, "a dip exactly 5 minutes before");
  assert.equal(listed(LIST - 330_000), 1, "a dip 5.5 minutes before is outside the span");
});

test("pin section 6: the pause volume is the day bar's growth times the window's mean price, not the last price", () => {
  const pause = Date.parse("2026-12-14T16:30:00Z");
  const start = pause - 15 * 60_000;
  const end = pause - 15_000;
  const rounds: Round[] = [];
  const ats: number[] = [];
  for (let t = start; t < end; t += 30_000) ats.push(t);
  ats.push(end);
  ats.forEach((t, i) => rounds.push({ at: t, ok: true, reads: new Map([["R", rd({ p: i === ats.length - 1 ? 150 : 100, dayV: 1_000_000 + (i === ats.length - 1 ? 10_000 : 0), tt: t, mT: t - 30_000, mL: 100 })]]) }));
  const r = wouldBeList(["R"], rounds, { kind: "pause", openAtMs: OPEN, windowStartMs: start, endMs: pause - 10_000, listAtMs: end, tradeDate: "2026-12-14", preset: aggr, ceilingUsd: 250, cushionFraction: null, size: 30, pollMs: 30_000 });
  const inWin = rounds.filter((x) => x.at >= pause - 10_000 - 10 * 60_000);
  const mean = inWin.reduce((s, x) => s + x.reads.get("R")!.p!, 0) / inWin.length;
  assert.equal(r.list.length, 1, JSON.stringify(r.skips));
  assert.equal(r.list[0]!.dollarVolume, Math.round(10_000 * mean));
});

test("pin 3.1: the pre-filter ranks by AVERAGE daily dollar volume and cuts the price band on the LAST close; the top W after the tradable check", () => {
  const b = (cs: number[], vs: number[]): Bar[] => cs.map((c, i) => ({ t: `2026-12-0${i + 1}T05:00:00Z`, o: c, h: c, l: c, c, v: vs[i]! }));
  const m = new Map<string, Bar[]>([
    ["STEADY", b([100, 100, 100, 100, 100], [3e6, 3e6, 3e6, 3e6, 3e6])], // avg 300 M, last day 300 M
    ["SPIKE", b([100, 100, 100, 100, 100], [1e6, 1e6, 1e6, 1e6, 8e6])], // avg 240 M, last day 800 M
    ["ROSE", b([8, 8, 8, 8, 20], [1e7, 1e7, 1e7, 1e7, 1e7])], // first close 8 (under 10), last close 20: in the band (avg 104 M)
    ["FELL", b([20, 20, 20, 20, 8], [1e7, 1e7, 1e7, 1e7, 1e7])], // last close 8: out (avg 176 M)
    ["HALT", b([100, 100, 100, 100, 100], [5e6, 5e6, 5e6, 5e6, 5e6])], // avg 500 M, not tradable
  ]);
  const r = prefilter(m, new Set(["STEADY", "SPIKE", "ROSE", "FELL"]), { maxPrice: 500, minDollarVolume: 100_000_000, size: 2 });
  assert.deepEqual(r.set, ["STEADY", "SPIKE"], "HALT (first by average) is dropped as untradable before the cut; SPIKE's big last day does not lift it above STEADY");
  assert.deepEqual(prefilter(m, new Set(["ROSE", "FELL"]), { maxPrice: 500, minDollarVolume: 100_000_000, size: 5 }).set, ["ROSE"]);
});

function rig(over: Partial<ShadowDeps>, ctxOver: Partial<PassContext> = {}, symsIn?: string[]) {
  let now = OPEN - 14 * 60_000;
  const logs: Array<{ event: string; at: number; data?: Record<string, unknown> }> = [];
  const barsCalls: Array<{ start: string; end: string }> = [];
  const syms = symsIn ?? ["AAA", "BBB", "DEAR"];
  const deps: ShadowDeps = {
    enabled: true, watchSetSize: 300, minDollarVolume: 1,
    now: () => new Date(now),
    log: (_l, event, data) => void logs.push({ event, at: now, ...(data ? { data } : {}) }),
    universe: async () => syms,
    dailyBars: async (s, start, end) => (barsCalls.push({ start, end }), new Map(s.map((x) => [x, Array.from({ length: 5 }, (_, i) => ({ t: `2026-12-0${i + 1}T05:00:00Z`, o: 1, h: 1, l: 1, c: x === "DEAR" ? 300 : 50, v: 5_000_000 }))]))),
    tradableSymbols: async () => new Set(syms),
    snapshots: async (s) => ({ body: Object.fromEntries(s.map((x) => [x, { latestTrade: { p: 51, t: new Date(now).toISOString() }, dailyBar: { o: 50, t: "2026-12-14T05:00:00Z", v: 1000, vw: 50.5 }, minuteBar: { t: new Date(now).toISOString(), l: 50.5 } }])), rateRemaining: 150 }),
    busy: () => false,
    ...over,
  };
  const sw = new ShadowWatch(deps);
  const ctx: PassContext = { date: "2026-12-14", openAt: new Date(OPEN), closeAt: new Date(OPEN + 390 * 60_000), loadDay: false, approved: true, pauses: [new Date(Date.parse("2026-12-14T16:30:00Z"))], ceilingUsd: 250, cushionFraction: null, liveList: ["AAA", "ZZZ"], ...ctxOver };
  const run = async (until: number) => { while (now <= until) { sw.onPass(ctx); for (let i = 0; i < 20; i++) await Promise.resolve(); now += 5_000; } };
  return { sw, logs, barsCalls, run, setNow: (t: number) => void (now = t) };
}

test("pin 3.1: the pre-filter reads 12 days of daily bars ending 16 minutes ago (no partial bar for today), and cuts at the decided ceiling", async () => {
  const h = rig({});
  await h.run(OPEN - 13 * 60_000);
  assert.equal(h.barsCalls.length, 1);
  const t = OPEN - 14 * 60_000;
  assert.equal(Date.parse(h.barsCalls[0]!.end), t - 16 * 60_000);
  assert.equal(Date.parse(h.barsCalls[0]!.start), t - 12 * 86_400_000);
  const set = h.logs.find((l) => l.event === "shadow_watch_set")!;
  assert.equal(set.data!.maxPrice, 250);
  assert.equal(set.data!.size, 2, "DEAR (last close 300) is above the 250 ceiling");
});

test("pin section 12: the row's overlaps are of the listed names; the lowest rate header is the lowest seen", async () => {
  let n = 0;
  const h = rig({
    snapshots: async (s) => {
      n++;
      return { body: Object.fromEntries(s.map((x) => [x, { latestTrade: { p: x === "BBB" ? 50 : 51, t: new Date(OPEN + 15 * 60_000).toISOString() }, dailyBar: { o: 50, t: "2026-12-14T05:00:00Z", v: 1000, vw: 50.5 }, minuteBar: { t: new Date(OPEN + 14 * 60_000).toISOString(), l: 50.5 } }])), rateRemaining: n === 3 ? 120 : 190 };
    },
  }, { liveList: ["AAA", "BBB"] });
  await h.run(OPEN + 16 * 60_000);
  const row = h.logs.find((l) => l.event === "shadow_list")!;
  assert.equal(row.data!.minRateRemaining, 120);
  // BBB is in the watch set and on the live list but not up: it is not in the overlap of the listed names.
  assert.equal(row.data!.overlapWithLiveList, 1);
  assert.equal(row.data!.overlapWithProvisional30, 1, "the provisional 30 is AAA and BBB; only AAA is listed");
});

test("pin section 12: the provisional 30 is the watch set's top 30 (31 names, all up: 30 listed, all 30 in the provisional 30)", async () => {
  const syms = Array.from({ length: 31 }, (_, i) => "S" + String.fromCharCode(65 + Math.floor(i / 26)) + String.fromCharCode(65 + (i % 26)));
  const h = rig({}, {}, syms);
  await h.run(OPEN + 16 * 60_000);
  const row = h.logs.find((l) => l.event === "shadow_list")!;
  assert.equal((row.data!.presets as any).conservative.listed, 30);
  assert.equal(row.data!.overlapWithProvisional30, 30);
});

test("pin 9.2: prints before the list time do not count toward the warm-up", async () => {
  const h = rig({});
  await h.run(OPEN + 15 * 60_000 + 5_000);
  for (let i = 1; i <= 12; i++) h.sw.onTrade("AAA", new Date(LIST - 60_000 + i * 1000).toISOString()); // 12 prints before the list time
  h.sw.onTrade("AAA", new Date(LIST + 3_000).toISOString());
  await h.run(LIST + 10 * 60_000 + 5_000);
  const w = h.logs.find((l) => l.event === "shadow_warmup")!;
  assert.equal((w.data!.seconds as Record<string, number | null>).AAA, null);
});

test("pin section 12 wiring: the worker passes the day's approval and load-day flag to the shadow", () => {
  const w = readFileSync(new URL("../src/worker.ts", import.meta.url), "utf8");
  assert.match(w, /loadDay: isLoadDay\(day\),/);
  assert.match(w, /approved: day\.status === "approved",/);
});

// The pause row through the watch (closes break B34: no earlier test showed a pause row with a list).
const PAUSE = Date.parse("2026-12-14T16:30:00Z");

function pauseRig(opts: { names: number; msPerCall: number; busyFrom: number | null }) {
  let now = OPEN - 14 * 60_000;
  const logs: Array<{ event: string; at: number; data?: Record<string, unknown> }> = [];
  const syms = Array.from({ length: opts.names }, (_, i) => "S" + String.fromCharCode(65 + Math.floor(i / 26) % 26) + String.fromCharCode(65 + (i % 26)) + String.fromCharCode(65 + Math.floor(i / 676)));
  const deps: ShadowDeps = {
    enabled: true, watchSetSize: 300, minDollarVolume: 1,
    now: () => new Date(now),
    clock: () => now,
    log: (_l, event, data) => void logs.push({ event, at: now, ...(data ? { data } : {}) }),
    universe: async () => syms,
    dailyBars: async (s) => new Map(s.map((x) => [x, Array.from({ length: 5 }, (_, i) => ({ t: `2026-12-0${i + 1}T05:00:00Z`, o: 1, h: 1, l: 1, c: 50, v: 5_000_000 }))])),
    tradableSymbols: async () => new Set(syms),
    snapshots: async (s) => {
      const at = now;
      now += opts.msPerCall; // the request takes this long
      // Prices rise through the window so both presets see "up" against the window's first round.
      const p = 50 + (at - (PAUSE - 15 * 60_000)) / 60_000;
      return { body: Object.fromEntries(s.map((x) => [x, { latestTrade: { p, t: new Date(at).toISOString() }, dailyBar: { o: 50, t: "2026-12-14T05:00:00Z", v: 1000 + (at - OPEN) / 1000, vw: 50.5 }, minuteBar: { t: new Date(at - (at % 60_000)).toISOString(), l: p - 0.01 } }])), rateRemaining: 150 };
    },
    busy: () => opts.busyFrom !== null && now >= opts.busyFrom && now < PAUSE + 60_000,
  };
  const sw = new ShadowWatch(deps);
  const ctx: PassContext = { date: "2026-12-14", openAt: new Date(OPEN), closeAt: new Date(OPEN + 390 * 60_000), loadDay: false, approved: true, pauses: [new Date(PAUSE)], ceilingUsd: 250, cushionFraction: null, liveList: ["SAAA"] };
  // Passes every 5 s on a fixed schedule from `start` (a request moving the clock does not shift the schedule).
  const run = async (start: number, until: number) => { for (let t = start; t <= until; t += 5_000) { if (now < t) now = t; sw.onPass(ctx); for (let i = 0; i < 20; i++) await Promise.resolve(); } };
  return { logs, run, setNow: (t: number) => void (now = t) };
}

test("pause row through the watch lists at every pass offset (instant requests, not busy)", async () => {
  for (const off of [0, 1_000, 2_500, 4_999]) {
    const h = pauseRig({ names: 40, msPerCall: 0, busyFrom: null });
    h.setNow(OPEN - 14 * 60_000 + off);
    await h.run(OPEN - 14 * 60_000 + off, OPEN + 16 * 60_000);
    await h.run(PAUSE - 20 * 60_000 + off, PAUSE + 60_000);
    const row = h.logs.find((l) => l.event === "shadow_list" && l.data!.window === "pause1");
    assert.ok(row, `offset ${off}: no pause row`);
    const pc = row!.data!.presets as Record<string, { listed: number; skips: Record<string, number> }>;
    assert.equal(pc.conservative!.listed, 30);
    assert.equal(pc.aggressive!.listed, 30);
    // Item 2 of 2026-12-14 (after the 12:30 review): the last round is due 30 s before the pause and none starts later than 25 s before it.
    const last = Date.parse(row!.data!.lastRound as string);
    assert.ok(last >= PAUSE - 30_000 && last <= PAUSE - 25_000, `offset ${off}: ${row!.data!.lastRound}`);
    assert.ok(row!.at < PAUSE);
  }
});
