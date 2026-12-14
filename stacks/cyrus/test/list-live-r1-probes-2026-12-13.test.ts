// Piece 3: the group 1 round 1 reviewer's probes, adopted as tests (probe A's expectation rewritten for the fix: the list step waits for the
// gate's queue before the settle wait, so the hold stays on until the held entry has met it).
// Reviewer probes (group 1, piece 3, round 1). Not part of the piece; in the reviewer's scratch clone only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { rig, settle, z } from "./rig.ts";
import { FakeBroker } from "./helpers.ts";
import { MemoryStore, CONTROL_STOP } from "../src/store.ts";
import { LIST_HOLD_PHASE, listHoldOn } from "../src/list-hold.ts";
import { LIST_TIME_PHASE, type OpenWatchResult } from "../src/after-open.ts";
import type { Round, NameRead } from "../src/shadow-watch.ts";

const D = "2026-11-02";
const OPEN = z("14:30:00").getTime();
const read = (over: Partial<NameRead>): NameRead => ({ p: 50, tt: OPEN + 60_000, dayO: 50, dayT: `${D}T05:00:00Z`, dayV: 100_000, dayVW: 50, mT: null, mL: null, ...over });
function rounds(up: Record<string, number>, flat: string[], untilMs = OPEN + 15 * 60_000): Round[] {
  const out: Round[] = [];
  for (let t = OPEN; t <= untilMs; t += 15_000) {
    const reads = new Map<string, NameRead>();
    for (const [s, open] of Object.entries(up)) reads.set(s, read({ p: open * 1.02, dayO: open, tt: t, dayV: 100_000 * open, dayVW: open, mT: t - 30_000, mL: open * 1.01 }));
    for (const s of flat) reads.set(s, read({ p: 50, dayO: 50, tt: t }));
    out.push({ at: t, ok: true, reads });
  }
  return out;
}
const WATCH = Array.from({ length: 40 }, (_, i) => `W${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`);
function fakeWatch(result: () => OpenWatchResult) {
  const calls = { fresh: 0, onPass: 0 };
  return { calls, watch: { begin: () => undefined, onPass: () => void calls.onPass++, result, freshRound: async () => void calls.fresh++, dayOf: () => D, causes: () => ({}) } };
}

async function setup(store: MemoryStore, result: () => OpenWatchResult, extra: Record<string, unknown> = {}) {
  const fw = fakeWatch(result);
  const logs: Array<{ event: string; data?: Record<string, unknown> }> = [];
  const r = rig<FakeBroker, MemoryStore>({ store, liveListTime: 15, openWatch: fw.watch, log: (_l: string, event: string, data?: Record<string, unknown>) => logs.push({ event, ...(data ? { data } : {}) }), watchSet: async () => ({ symbols: WATCH, names: {}, passFloor: 1 }), ...extra } as any);
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await settle();
  await r.at("14:25:00");
  return { r, fw, logs };
}

// P-A: a signal from a provisional name (not on the list) that passed the gate's stale check just before the switch, whose database reads
// are slow, reads the day after the hold is cleared.
class SlowGateStore extends MemoryStore {
  block = false;
  private release: (() => void) | null = null;
  blocked = 0;
  override async getControl<T = unknown>(key: string): Promise<T | null> {
    if (this.block && key === CONTROL_STOP && (new Error().stack ?? "").includes("OrderGate.run")) {
      this.block = false;
      this.blocked++;
      await new Promise<void>((res) => (this.release = res));
    }
    return super.getControl<T>(key);
  }
  go() { this.release?.(); }
}

test("probe A (group 1 round 1, B1): a non-list signal already past the stale check, with a slow database read: the list step waits for it, it meets the hold, then the hold clears", async () => {
  const store = new SlowGateStore();
  const { r } = await setup(store, () => ({ state: "ready", rounds: rounds({ WAA: 50 }, []) }));
  r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:41:00");
  // Warm WAB (a provisional name, not on the coming list) with no signal yet: 12 flat prints.
  for (let i = 0; i < 12; i++) await r.trade("WAB", 50, `14:44:${String(30 + i).padStart(2, "0")}`);
  store.block = true;
  await r.trade("WAB", 50.5, "14:44:59"); // the uptick: one signal; its gate run passes the stale check and waits on the stop-flag read
  assert.equal(store.blocked, 1, "the gate's read is held");
  await r.at("14:45:00");
  await settle();
  let day = await store.getDay(D);
  assert.deepEqual(day!.liveList, ["WAA"], "the list is written");
  assert.ok(listHoldOn(day), "the hold stays on while an entry queued before the switch is still in the gate");
  store.go();
  for (let i = 0; i < 6; i++) await settle();
  await r.at("14:45:10");
  await settle();
  const entries = r.broker.calls.filter((c) => c.fn === "submitEntry").map((c) => (c.args[0] as { symbol: string }).symbol);
  assert.deepEqual(entries, [], "no entry for a name not on the list");
  day = await store.getDay(D);
  assert.ok(!listHoldOn(day), "then the hold is cleared");
});

// P-B: the list step throws after it has switched (a database write fails): how often is it tried again?
class PhaseFails extends MemoryStore {
  phaseFail = true;
  override async updateDay(date: string, patch: any) {
    if (this.phaseFail && patch?.phases?.[LIST_TIME_PHASE]) throw new Error("database down");
    return super.updateDay(date, patch);
  }
}

test("probe B: the list-time phase write fails every time: count the list step's tries and fresh rounds over 2 minutes", async () => {
  const store = new PhaseFails();
  const { r, fw, logs } = await setup(store, () => ({ state: "ready", rounds: rounds({ WAA: 50 }, []) }));
  for (let t = OPEN + 15 * 60_000; t <= OPEN + 17 * 60_000; t += 1_000) await r.at(new Date(t).toISOString());
  await settle();
  const fails = logs.filter((l) => l.event === "background_failed" && l.data?.name === "listtime").length;
  const built = logs.filter((l) => l.event === "list_time_built").length;
  assert.ok(fw.calls.fresh <= 2, `fresh rounds bounded by the step's 3 tries (got ${fw.calls.fresh})`);
});

// P-C: a restart between the open and the list time, with the loss stop's first check failing: does the list step start the stream?
test("probe C: after a restart in the session, the list step starts the price stream before the loss stop's first check has worked", async () => {
  const store = new MemoryStore();
  const first = await setup(store, () => ({ state: "pending" }));
  first.r.worker.stop?.();
  const fw = fakeWatch(() => ({ state: "ready", rounds: rounds({ WAA: 50 }, []) }));
  const broker = new FakeBroker();
  // The loss stop's first check reads the account's equity history; make every account read fail so it never works.
  (broker as any).getEquityHistoryToday = async () => { throw new Error("history down"); };
  const r2 = rig<FakeBroker, MemoryStore>({ store, broker, liveListTime: 15, openWatch: fw.watch, watchSet: async () => { throw new Error("must not run"); } } as any);
  r2.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r2.at("14:44:00");
  await r2.at("14:44:30");
  const before = r2.streamSymbols.length;
  await r2.at("14:45:00");
  await settle();
  await r2.at("14:45:05");
  assert.equal(r2.streamSymbols.length, before, "no stream started by the list step while the loss stop has not been re-derived");
});

test("probe C2: same restart; after the list step's stream, can an entry go out before the loss stop's first check has worked?", async () => {
  const store = new MemoryStore();
  const first = await setup(store, () => ({ state: "pending" }));
  first.r.worker.stop?.();
  const fw = fakeWatch(() => ({ state: "ready", rounds: rounds({ WAA: 50 }, []) }));
  const broker = new FakeBroker();
  let historyReads = 0;
  (broker as any).getEquityHistoryToday = async () => { historyReads++; throw new Error("history down"); };
  const r2 = rig<FakeBroker, MemoryStore>({ store, broker, liveListTime: 15, openWatch: fw.watch, watchSet: async () => { throw new Error("must not run"); } } as any);
  r2.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r2.at("14:44:00");
  await r2.at("14:44:30");
  await r2.at("14:45:00");
  await settle();
  await r2.at("14:45:05");
  await r2.ramp("WAA", [51, 51, 51, 51, 51, 51, 51, 51, 51, 51, 51, 51, 51.3], "14:45:10");
  await settle();
  const w: any = r2.worker;
  assert.equal(r2.broker.count("submitEntry"), 0, "no entry before the loss stop has been re-derived");
});

import { OpenWatch } from "../src/after-open.ts";
test("probe D: the 8:15 watch set fails until 10:00, then works: does a list get built and the hold cleared hours after the list time (aggressive)?", async () => {
  let worker: any = null;
  let sets = 0;
  const ow = new OpenWatch({
    now: () => worker.d.now(), log: () => undefined, busy: () => false,
    snapshots: async (s) => {
      const now = worker.d.now().getTime();
      return { body: Object.fromEntries(s.map((x) => [x, x === "WAA" ? { latestTrade: { p: 51, t: new Date(now).toISOString() }, dailyBar: { o: 50, t: `${D}T05:00:00Z`, v: 5_000_000, vw: 50.5 }, minuteBar: { t: new Date(now - 30_000).toISOString(), l: 50.6 } } : null])), rateRemaining: 190 };
    },
  });
  const logs: Array<{ event: string; data?: Record<string, unknown> }> = [];
  const r = rig<FakeBroker, MemoryStore>({ liveListTime: 15, trendPreset: "aggressive", openWatch: ow, log: (_l: string, event: string, data?: Record<string, unknown>) => logs.push({ event, ...(data ? { data } : {}) }), watchSet: async () => { sets++; if (worker.d.now().getTime() < z("16:00:00").getTime()) throw new Error("bars down"); return { symbols: ["WAA", "WAB"], names: {}, passFloor: 1 }; } } as any);
  worker = r.worker;
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  for (let t = z("14:15:00").getTime(); t <= z("16:05:00").getTime(); t += 5_000) await r.at(new Date(t).toISOString());
  await settle();
  const day = await r.store.getDay(D);
  const alerts = r.said("alerts").filter((t) => /screen/.test(t)).length;
  assert.ok(listHoldOn(day), "no list from a watch set built hours after the list time");
});

class ListWriteFails extends MemoryStore {
  override async updateDay(date: string, patch: any) {
    if (Array.isArray(patch?.liveList) && patch.liveList.length > 0) throw new Error("database down");
    return super.updateDay(date, patch);
  }
}
test("probe B2: the list write fails every time: hold, strategy rebuilds and fresh rounds over 2 minutes", async () => {
  const store = new ListWriteFails();
  const { r, fw, logs } = await setup(store, () => ({ state: "ready", rounds: rounds({ WAA: 50 }, []) }));
  for (let t = OPEN + 15 * 60_000; t <= OPEN + 17 * 60_000; t += 1_000) await r.at(new Date(t).toISOString());
  await settle();
  const fails = logs.filter((l) => l.event === "background_failed" && l.data?.name === "listtime").length;
  assert.ok(fw.calls.fresh <= 2, `bounded (got ${fw.calls.fresh})`);
});

async function lateWatch(preset: "conservative" | "aggressive") {
  let worker: any = null;
  const ow = new OpenWatch({
    now: () => worker.d.now(), log: () => undefined, busy: () => false,
    snapshots: async (s) => {
      const now = worker.d.now().getTime();
      return { body: Object.fromEntries(s.map((x) => [x, x === "WAA" ? { latestTrade: { p: 51, t: new Date(now).toISOString() }, dailyBar: { o: 50, t: `${D}T05:00:00Z`, v: 5_000_000, vw: 50.5 }, minuteBar: { t: new Date(now - 30_000).toISOString(), l: 50.6 } } : null])), rateRemaining: 190 };
    },
  });
  const r = rig<FakeBroker, MemoryStore>({ liveListTime: 15, trendPreset: preset, openWatch: ow, watchSet: async () => { if (worker.d.now().getTime() < z("16:00:00").getTime()) throw new Error("bars down"); return { symbols: ["WAA", "WAB"], names: {}, passFloor: 1 }; } } as any);
  worker = r.worker;
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  for (let t = z("14:15:00").getTime(); t <= z("16:05:00").getTime(); t += 5_000) await r.at(new Date(t).toISOString());
  await settle();
  return r.store.getDay(D);
}
test("probe D2: the late watch set with the conservative preset", async () => {
  const day = await lateWatch("conservative");
  assert.ok(listHoldOn(day));
});

test("probe E: a restart at 9:30 CT (crash path) with the hold on and no list step outcome yet (aggressive)", async () => {
  const store = new MemoryStore();
  const first = await setup(store, () => ({ state: "pending" }));
  first.r.worker.stop?.();
  let worker: any = null;
  const ow = new OpenWatch({
    now: () => worker.d.now(), log: () => undefined, busy: () => false,
    snapshots: async (s) => {
      const now = worker.d.now().getTime();
      return { body: Object.fromEntries(s.map((x) => [x, x === "WAA" ? { latestTrade: { p: 51, t: new Date(now).toISOString() }, dailyBar: { o: 50, t: `${D}T05:00:00Z`, v: 5_000_000, vw: 50.5 }, minuteBar: { t: new Date(now - 30_000).toISOString(), l: 50.6 } } : null])), rateRemaining: 190 };
    },
  });
  const r2 = rig<FakeBroker, MemoryStore>({ store, liveListTime: 15, trendPreset: "aggressive", openWatch: ow, watchSet: async () => { throw new Error("must not run"); } } as any);
  worker = r2.worker;
  r2.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  for (let t = z("15:30:00").getTime(); t <= z("15:33:00").getTime(); t += 5_000) await r2.at(new Date(t).toISOString());
  await settle();
  const day = await store.getDay(D);
  assert.ok(listHoldOn(day), "no list an hour after the list time");
});
