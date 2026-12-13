// Piece 3 of builds/c2-proposal-2026-12-13-screen-after-open-revised.md: the after-open list live (LIVE_LIST_TIME, shipped "off"), the "list
// pending" hold (G2), the stream on the top 30 from Armed (S1), the list step and the no-list paths.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rig, settle, z } from "./rig.ts";
import { FakeBroker } from "./helpers.ts";
import { MemoryStore } from "../src/store.ts";
import { LIST_HOLD_PHASE, LIST_PENDING, LIST_WRITTEN_PHASE, listHoldOn } from "../src/list-hold.ts";
import { LIST_TIME_PHASE, OpenWatch, WATCH_SET_CONTROL, listSkipsLine, type OpenWatchResult } from "../src/after-open.ts";
import { parseLiveListTime, parseTrendPreset, loadSettings } from "../src/config.ts";
import { BusyPlaceholder } from "../src/strategy.ts";
import { STORED_INFO_EVENTS } from "../src/run-log.ts";
import type { Round, NameRead } from "../src/shadow-watch.ts";
import { FAKE_ENV } from "./fakes.ts";

const D = "2026-11-02";
const OPEN = z("14:30:00").getTime();
const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const read = (over: Partial<NameRead>): NameRead => ({ p: 50, tt: OPEN + 60_000, dayO: 50, dayT: `${D}T05:00:00Z`, dayV: 100_000, dayVW: 50, mT: null, mL: null, ...over });

// Rounds every 30 s from the open to the list time; `up` names are 2 percent above their open throughout, others flat.
function rounds(up: Record<string, number>, flat: string[], untilMs = OPEN + 15 * 60_000): Round[] {
  const out: Round[] = [];
  for (let t = OPEN; t <= untilMs; t += 30_000) {
    const reads = new Map<string, NameRead>();
    for (const [s, open] of Object.entries(up)) reads.set(s, read({ p: open * 1.02, dayO: open, tt: t, dayV: 100_000 * open, dayVW: open, mT: t - 30_000, mL: open * 1.01 }));
    for (const s of flat) reads.set(s, read({ p: 50, dayO: 50, tt: t }));
    out.push({ at: t, ok: true, reads });
  }
  return out;
}

// A fake open watch: the worker's calls are recorded; the result is set by the test.
function fakeWatch(result: () => OpenWatchResult) {
  const calls = { begin: [] as Array<{ date: string; n: number; listAt: string }>, onPass: 0, fresh: 0 };
  return {
    calls,
    watch: {
      begin: (date: string, set: readonly string[], _o: Date, listAt: Date) => void calls.begin.push({ date, n: set.length, listAt: listAt.toISOString() }),
      onPass: () => void calls.onPass++,
      result,
      freshRound: async () => void calls.fresh++,
      dayOf: () => D,
    },
  };
}

const WATCH = Array.from({ length: 40 }, (_, i) => `W${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`);

async function morning(o: { listTime?: number; result?: () => OpenWatchResult; set?: string[]; commands?: string; store?: MemoryStore; setSymbols?: boolean; loadDay?: boolean } = {}) {
  const logs: Array<{ event: string; data?: Record<string, unknown> }> = [];
  let watchSets = 0;
  const fw = fakeWatch(o.result ?? (() => ({ state: "pending" })));
  const r = rig<FakeBroker, MemoryStore>({
    liveList: ["BBB", "CCC"],
    log: (_l, event, data) => logs.push({ event, ...(data ? { data } : {}) }),
    ...(o.listTime !== undefined ? { liveListTime: o.listTime } : {}),
    watchSet: async () => (watchSets++, { symbols: o.set ?? WATCH, names: { WAA: "Wa A" }, passFloor: 700 }),
    openWatch: fw.watch,
    ...(o.store ? { store: o.store } : {}),
    ...(o.setSymbols ? { streamSetSymbols: true } : {}),
  });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays(o.commands ?? (o.loadDay ? "position 250\nload on\napprove" : "position 250\napprove"), "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await settle();
  return { r, logs, fw, watchSets: () => watchSets, day: () => r.store.getDay(D), ev: (e: string) => logs.filter((l) => l.event === e) };
}

// ---------------- settings and structure ----------------

test("settings: LIVE_LIST_TIME off by default and as shipped, 5 to 45; TREND_PRESET conservative by default; both in fly.toml", () => {
  assert.deepEqual(parseLiveListTime(undefined), { minutes: null, warning: null });
  assert.deepEqual(parseLiveListTime("off"), { minutes: null, warning: null });
  assert.deepEqual(parseLiveListTime("15"), { minutes: 15, warning: null });
  assert.equal(parseLiveListTime("4").minutes, null);
  assert.match(parseLiveListTime("46").warning!, /5 to 45.*default, off/);
  assert.equal(parseTrendPreset(undefined).preset, "conservative");
  assert.equal(parseTrendPreset("Aggressive").preset, "aggressive");
  assert.match(parseTrendPreset("wild").warning!, /TREND_PRESET/);
  const s = loadSettings({ ...FAKE_ENV });
  assert.equal(s.liveListTime, null);
  assert.equal(s.trendPreset, "conservative");
  assert.match(src("fly.toml"), /^\s*LIVE_LIST_TIME = "off"$/m);
  assert.match(src("fly.toml"), /^\s*TREND_PRESET = "conservative"$/m);
  assert.match(src("fly.toml"), /^\s*LIVE_LIST_SIZE = "25"$/m);
});

test("main.ts gives the worker the watch set and the open watch only with the list time on; the new events are stored", () => {
  assert.match(src("src/main.ts"), /\.\.\.\(listOn \? \{ buildWatchSet, openWatch \} : \{\}\),/);
  for (const e of ["watch_set_done", "list_hold_on", "list_hold_cleared", "list_time_built", "list_time_none", "list_time_failed"]) assert.ok(STORED_INFO_EVENTS.has(e), e);
});

test("listHoldOn: on with the hold phase and no written-list phase; off otherwise", () => {
  assert.equal(listHoldOn({ phases: {} }), false);
  assert.equal(listHoldOn({ phases: { [LIST_HOLD_PHASE]: "t" } }), true);
  assert.equal(listHoldOn({ phases: { [LIST_HOLD_PHASE]: "t", [LIST_WRITTEN_PHASE]: "t2" } }), false);
  assert.equal(listHoldOn(null), false);
});

test("the strategy keeps the prices of names on both lists (S1), and only those", () => {
  const a = new BusyPlaceholder(["AAA", "BBB"]);
  for (let i = 0; i < 12; i++) { a.onTrade({ symbol: "AAA", price: 10 + i * 0.01, size: 1, time: new Date(OPEN + i * 1000).toISOString() }); a.onTrade({ symbol: "BBB", price: 20, size: 1, time: new Date(OPEN + i * 1000).toISOString() }); }
  const b = new BusyPlaceholder(["AAA", "CCC"]);
  assert.equal(b.carryPricesFrom(a), 1);
  // AAA is warm at once: the next uptick above the mean signals.
  const s = b.onTrade({ symbol: "AAA", price: 10.2, size: 1, time: new Date(OPEN + 13_000).toISOString() });
  assert.ok(s, "AAA signals without a new 12-print warm-up");
  assert.equal(b.onTrade({ symbol: "CCC", price: 30, size: 1, time: new Date(OPEN + 13_000).toISOString() }), null);
});

// ---------------- switched off: today's behaviour ----------------

test("off (as shipped): the 8:15 list as today, no watch set, no hold, the stream on today's list", async () => {
  const m = await morning();
  assert.equal(m.r.counts().screens, 1);
  assert.equal(m.watchSets(), 0);
  await m.r.at("14:25:00");
  await m.r.at("14:46:00");
  const day = await m.day();
  assert.equal(day!.phases[LIST_HOLD_PHASE], undefined);
  assert.equal(day!.phases[LIST_TIME_PHASE], undefined);
  assert.deepEqual(m.r.streamSymbols[0], ["BBB", "CCC"]);
  assert.equal(m.fw.calls.onPass, 0);
});

test("on, but a load day: today's load screen, no hold", async () => {
  const m = await morning({ listTime: 15, loadDay: true });
  await m.r.at("14:25:00");
  const day = await m.day();
  assert.equal(m.watchSets(), 0);
  assert.equal(day!.phases[LIST_HOLD_PHASE], undefined);
});

// ---------------- switched on, a normal day ----------------

test("on: 8:15 builds the watch set (no daily-bar list), stores it with the names and posts one line", async () => {
  const m = await morning({ listTime: 15 });
  assert.equal(m.r.counts().screens, 0);
  assert.equal(m.watchSets(), 1);
  const stored = await m.r.store.getControl<{ symbols: string[] }>(WATCH_SET_CONTROL(D));
  assert.equal(stored!.symbols.length, 40);
  const day = await m.day();
  assert.ok(day!.phases.screen);
  assert.deepEqual(day!.liveList ?? [], []);
  assert.ok(m.r.said("trading").some((t) => /Today's watch set: 40 names.*15 minutes after the open/.test(t)));
});

test("on: at Armed the hold is written before the stream starts, and the stream carries only the top 30 of the watch set", async () => {
  const m = await morning({ listTime: 15 });
  await m.r.at("14:25:00");
  const day = await m.day();
  assert.ok(listHoldOn(day));
  assert.deepEqual(m.r.streamSymbols.at(-1), WATCH.slice(0, 30));
  assert.equal(m.ev("list_hold_on").length, 1);
});

test("the hold refuses every entry, also after the first-entry time and a go", async () => {
  const m = await morning({ listTime: 15 });
  await m.r.at("14:25:00");
  m.r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await m.r.at("14:41:00");
  await m.r.ramp("WAA", [50, 50.01, 50.02, 50.03, 50.04, 50.05, 50.06, 50.07, 50.08, 50.09, 50.1, 50.11, 50.12, 50.13, 50.14], "14:41:00");
  assert.equal(m.r.broker.count("submitEntry"), 0);
  assert.ok(m.logs.some((l) => l.event === "entry_refused" && l.data?.reason === LIST_PENDING), "refused with the hold's reason");
  m.r.ownerSays("go", "14:42:00");
  await m.r.at("14:42:05");
  await m.r.ramp("WAA", [50.2, 50.21, 50.22, 50.23, 50.24, 50.25, 50.26, 50.27, 50.28, 50.29, 50.3, 50.31, 50.32, 50.33], "14:42:10");
  assert.equal(m.r.broker.count("submitEntry"), 0);
  assert.ok(listHoldOn(await m.day()));
});

test("the gate refuses with the hold's reason (read from the day record)", () => {
  const g = src("src/gate.ts");
  assert.match(g, /if \(listHoldOn\(day\)\) return this\.refuse\(date, symbol, LIST_PENDING\);/);
  assert.ok(g.indexOf("if (listHoldOn(day))") > g.indexOf("if (afternoonCloseoutPending(day, now))"));
  assert.ok(g.indexOf("if (listHoldOn(day))") < g.indexOf("const snap = await") || g.indexOf("if (listHoldOn(day))") < g.indexOf("snap = await this.d.view.snapshot"));
  assert.equal(LIST_PENDING, "the list for this session is not built yet (list pending)");
});

test("the list step: the open watch runs from the open; at the list time the list is written, the stream switched first, then the hold cleared; entries go out", async () => {
  const m = await morning({ listTime: 15, result: () => ({ state: "ready", rounds: rounds({ WAA: 50, WAB: 100 }, ["WAC"]) }) });
  await m.r.at("14:25:00");
  await m.r.at("14:31:00");
  assert.ok(m.fw.calls.onPass > 0);
  assert.equal(m.fw.calls.begin[0]!.listAt, "2026-11-02T14:45:00.000Z");
  await m.r.at("14:45:00");
  await settle();
  const day = await m.day();
  assert.deepEqual(day!.liveList, ["WAB", "WAA"]); // ranked by dollar volume since the open
  assert.ok(!listHoldOn(day));
  assert.match(day!.phases[LIST_TIME_PHASE]!, /\|done\|2$/);
  assert.match(day!.phases[LIST_WRITTEN_PHASE]!, /\|list_time\|2$/);
  assert.deepEqual(m.r.streamSymbols.at(-1), ["WAB", "WAA"]);
  assert.ok(m.r.said("trading").some((t) => /Today's live list \(2\), built 15 minutes after the open/.test(t)));
  m.r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await m.r.ramp("WAA", [51, 51.01, 51.02, 51.03, 51.04, 51.05, 51.06, 51.07, 51.08, 51.09, 51.1, 51.11, 51.12, 51.13], "14:46:00");
  assert.ok(m.r.broker.count("submitEntry") > 0, "an entry once the list is written");
});

test("the list step with a stream that switches in place: setSymbols to the list, the strategy carries the prices", async () => {
  const m = await morning({ listTime: 15, setSymbols: true, result: () => ({ state: "ready", rounds: rounds({ WAA: 50 }, []) }) });
  await m.r.at("14:25:00");
  for (let i = 0; i < 12; i++) await m.r.trade("WAA", 51 + i * 0.001, `14:44:${String(i * 2).padStart(2, "0")}`);
  await m.r.at("14:45:00");
  await settle();
  assert.deepEqual(m.r.setSymbolsCalls.at(-1), ["WAA"]);
  m.r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await m.r.trade("WAA", 51.2, "14:45:30");
  assert.ok(m.r.broker.count("submitEntry") > 0, "WAA warm at once: no new 12-print wait");
});

test("no names qualify: the hold stays, the stream ends, one line to trading, the step never runs again", async () => {
  const m = await morning({ listTime: 15, result: () => ({ state: "ready", rounds: rounds({}, ["WAA", "WAB"]) }) });
  await m.r.at("14:25:00");
  await m.r.at("14:45:00");
  await settle();
  const day = await m.day();
  assert.ok(listHoldOn(day));
  assert.match(day!.phases[LIST_TIME_PHASE]!, /\|none\|/);
  assert.ok(m.r.counts().streamStops >= 1);
  assert.ok(m.r.said("trading").some((t) => /No names qualify for the live list/.test(t)));
  const before = m.r.counts().streamStarts;
  await m.r.at("14:46:00");
  await m.r.at("14:50:00");
  assert.equal(m.r.counts().streamStarts, before, "no stream on the provisional names again");
  assert.equal(m.ev("list_time_built").length, 1);
});

test("no usable watch data: two more tries (30 s, then 60 s later) with a fresh round each, then one alert; the hold stays", async () => {
  const m = await morning({ listTime: 15, result: () => ({ state: "failed", why: "no snapshot round worked", rounds: [] }) });
  await m.r.at("14:25:00");
  await m.r.at("14:45:00");
  await m.r.at("14:45:10");
  assert.equal(m.fw.calls.fresh, 0);
  await m.r.at("14:45:31");
  assert.equal(m.fw.calls.fresh, 1);
  await m.r.at("14:46:00");
  assert.equal(m.fw.calls.fresh, 1);
  await m.r.at("14:46:32");
  assert.equal(m.fw.calls.fresh, 2);
  await m.r.at("14:50:00");
  const day = await m.day();
  assert.ok(listHoldOn(day));
  assert.match(day!.phases[LIST_TIME_PHASE]!, /\|failed\|no snapshot round worked/);
  assert.equal(m.r.said("alerts").filter((t) => /could not be built at the list time/.test(t)).length, 1);
  assert.equal(m.fw.calls.fresh, 2, "bounded: no fourth try");
});

test("a restart between Armed and the list time: the hold is still on, the stream starts on the stored top 30, and the list step still runs once", async () => {
  const store = new MemoryStore();
  const m = await morning({ listTime: 15, store });
  await m.r.at("14:25:00");
  m.r.worker.stop?.();
  const ready = () => ({ state: "ready" as const, rounds: rounds({ WAA: 50 }, []) });
  const fw = fakeWatch(ready);
  const r2 = rig<FakeBroker, MemoryStore>({ store, liveListTime: 15, watchSet: async () => { throw new Error("must not run again"); }, openWatch: fw.watch });
  r2.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r2.at("14:35:00");
  await r2.at("14:35:05");
  assert.ok(listHoldOn(await store.getDay(D)));
  assert.deepEqual(r2.streamSymbols.at(-1), WATCH.slice(0, 30));
  await r2.at("14:45:00");
  await settle();
  assert.deepEqual((await store.getDay(D))!.liveList, ["WAA"]);
  assert.ok(!listHoldOn(await store.getDay(D)));
});

test("a written list from the re-screen or the load afternoon list clears the hold (structure: both call clearListHold after their switch)", () => {
  const w = src("src/worker.ts");
  assert.match(w, /onSwitched\(\);\n    await this\.clearListHold\(date, "load_afternoon", list\.length\);/);
  assert.match(w, /this\.rescreenTry = null;\n      await this\.clearListHold\(date, "rescreen", list\.length\);/);
});

test("listSkipsLine", () => {
  assert.equal(listSkipsLine({}), "");
  assert.equal(listSkipsLine({ "not up enough": 5, "no read": 0, "above the ceiling": 2 }), "Skipped: not up enough 5, above the ceiling 2.");
});

// ---------------- the open watch (fake snapshots) ----------------

function owHarness(fail = 0) {
  let now = OPEN - 60_000;
  let fails = fail;
  let busy = false;
  const calls: number[] = [];
  const ow = new OpenWatch({
    now: () => new Date(now),
    log: () => undefined,
    busy: () => busy,
    snapshots: async (s) => {
      calls.push(now);
      if (fails > 0) { fails--; throw new Error("down"); }
      return { body: Object.fromEntries(s.map((x) => [x, { latestTrade: { p: 51, t: new Date(now).toISOString() }, dailyBar: { o: 50, t: `${D}T05:00:00Z`, v: 1000, vw: 50 } }])), rateRemaining: 190 };
    },
  });
  ow.begin(D, WATCH, new Date(OPEN), new Date(OPEN + 15 * 60_000));
  const run = async (until: number) => { while (now <= until) { ow.onPass(); for (let i = 0; i < 10; i++) await Promise.resolve(); now += 5_000; } };
  return { ow, calls, run, setBusy: (b: boolean) => void (busy = b), setNow: (t: number) => void (now = t) };
}

test("the open watch: rounds every 30 s from the open to the list time, then ready", async () => {
  const h = owHarness();
  assert.equal(h.ow.result().state, "pending");
  await h.run(OPEN + 15 * 60_000 + 5_000);
  assert.equal(new Set(h.calls).size, 31);
  assert.equal(h.ow.result().state, "ready");
});

test("the open watch: after 3 failed rounds in a row it stops (60 s, then 120 s apart) and the result is failed", async () => {
  const h = owHarness(1000);
  await h.run(OPEN + 15 * 60_000 + 5_000);
  assert.deepEqual([...new Set(h.calls)].map((t) => (t - OPEN) / 1000), [0, 60, 180]);
  const r = h.ow.result();
  assert.equal(r.state, "failed");
  assert.match((r as { why: string }).why, /3 failed rounds/);
});

test("the open watch: a last good round more than 60 s before the list time is no usable data; busy rounds are skipped", async () => {
  const h = owHarness();
  await h.run(OPEN + 13 * 60_000);
  h.setBusy(true);
  await h.run(OPEN + 15 * 60_000 + 5_000);
  const r = h.ow.result();
  assert.equal(r.state, "failed");
  assert.match((r as { why: string }).why, /before the list time/);
  h.setBusy(false);
  await h.ow.freshRound();
  assert.equal(h.ow.result().state, "ready", "a fresh round at a retry makes it usable");
});

test("the open watch never throws and a hung read never stacks rounds", async () => {
  let started = 0;
  let now = OPEN;
  const ow = new OpenWatch({ now: () => new Date(now), log: () => undefined, busy: () => false, snapshots: () => (started++, new Promise(() => undefined)) });
  ow.begin(D, WATCH, new Date(OPEN), new Date(OPEN + 15 * 60_000));
  for (let i = 0; i < 40; i++) { ow.onPass(); await Promise.resolve(); now += 5_000; }
  assert.equal(started, 1);
  assert.doesNotThrow(() => new OpenWatch({ now: () => { throw new Error("x"); }, log: () => undefined, busy: () => false, snapshots: async () => ({ body: {}, rateRemaining: null }) }).onPass());
});
