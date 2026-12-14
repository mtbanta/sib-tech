// Piece 3 round 5 pins (2026-12-13, evening): the group 1 round 4 reviewer's probes A, B, C and H adopted as project tests (fix (c), Michael's answer 5: the mark strictly before the list, the marked path's bounded tries with their 30 s and 60 s waits, a crash in the switch window finishing the first list, and a restart after the first pause failing closed). Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { rig, settle, z } from "./rig.ts";
import { FakeBroker } from "./helpers.ts";
import { MemoryStore, type DayRecord } from "../src/store.ts";
import { LIST_HOLD_PHASE, LIST_TIME_MARK_PHASE, LIST_WRITTEN_PHASE, listHoldOn, listMarked } from "../src/list-hold.ts";
import { LIST_TIME_PHASE, type OpenWatchResult } from "../src/after-open.ts";
import type { Round, NameRead } from "../src/shadow-watch.ts";

const D = "2026-11-02";
const OPEN = z("14:30:00").getTime();
const read = (over: Partial<NameRead>): NameRead => ({ p: 50, tt: OPEN + 60_000, dayO: 50, dayT: `${D}T05:00:00Z`, dayV: 100_000, dayVW: 50, mT: null, mL: null, ...over });
function rounds(up: Record<string, number>): Round[] {
  const out: Round[] = [];
  for (let t = OPEN; t <= OPEN + 15 * 60_000; t += 30_000) {
    const reads = new Map<string, NameRead>();
    for (const [s, open] of Object.entries(up)) reads.set(s, read({ p: open * 1.02, dayO: open, tt: t, dayV: 100_000 * open, dayVW: open, mT: t - 30_000, mL: open * 1.01 }));
    out.push({ at: t, ok: true, reads });
  }
  return out;
}
const WATCH = Array.from({ length: 40 }, (_, i) => `W${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`);
const fw = (result: () => OpenWatchResult) => ({ begin: () => undefined, onPass: () => undefined, result, freshRound: async () => undefined, dayOf: () => D, causes: () => ({}) });

class ProbeStore extends MemoryStore {
  watching = false;
  listWrites = 0;
  unmarkedWrites = 0;
  failList = false;
  failClear = false;
  listTries = 0;
  override async updateDay(d: string, p: Partial<Omit<DayRecord, "tradeDate">>): Promise<DayRecord> {
    if (this.watching && p.liveList && p.liveList.length > 0) {
      this.listWrites++;
      this.listTries++;
      if (!listMarked(this.days.get(d), LIST_TIME_MARK_PHASE)) this.unmarkedWrites++;
      if (this.failList) throw new Error("database down (probe)");
    }
    if (this.failClear && p.phases && (p.phases as Record<string, string>)[LIST_WRITTEN_PHASE] && !this.days.get(d)?.phases[LIST_WRITTEN_PHASE]) throw new Error("hold clear failed (probe)");
    return super.updateDay(d, p);
  }
}

async function morning(store: ProbeStore, result: () => OpenWatchResult, log?: Array<{ event: string; data?: Record<string, unknown> }>, extra: Record<string, unknown> = {}) {
  const r = rig<FakeBroker, ProbeStore>({
    store, liveListTime: 15, liveList: ["BBB", "CCC"],
    ...(log ? { log: (_l: string, event: string, data?: Record<string, unknown>) => void log.push({ event, ...(data ? { data } : {}) }) } : {}),
    openWatch: fw(result), watchSet: async () => ({ symbols: WATCH, names: {}, passFloor: 1 }), ...extra,
  } as any);
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await settle();
  return r;
}
const entriesOf = (r: { broker: FakeBroker }) => r.broker.calls.filter((c) => c.fn === "submitEntry").map((c) => (c.args[0] as { symbol: string }).symbol);

test("probe A: the mark is in the store before every list write (strict order)", async () => {
  const store = new ProbeStore();
  const r = await morning(store, () => ({ state: "ready", rounds: rounds({ WAA: 50, WAB: 100 }) }));
  await r.at("14:25:00");
  store.watching = true;
  r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:45:00");
  await settle();
  assert.ok(store.listWrites >= 1, "the list was written");
  assert.equal(store.unmarkedWrites, 0, "no list write before its mark");
});

test("probe H: real crash inside the switch window (hold clear failing), new process with a different watch finishes the first list", async () => {
  const store = new ProbeStore();
  const a = await morning(store, () => ({ state: "ready", rounds: rounds({ WAA: 50 }) }));
  await a.at("14:25:00");
  store.failClear = true;
  a.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await a.at("14:45:00");
  await settle();
  const d1 = await store.getDay(D);
  assert.deepEqual(d1!.liveList, ["WAA"]);
  assert.ok(listHoldOn(d1), "hold still on (clear failed)");
  a.worker.stop?.();
  store.failClear = false;
  const log: Array<{ event: string; data?: Record<string, unknown> }> = [];
  const r2 = rig<FakeBroker, ProbeStore>({ store, liveListTime: 15, streamSetSymbols: true, log: (_l: string, event: string, data?: Record<string, unknown>) => void log.push({ event, ...(data ? { data } : {}) }), openWatch: fw(() => ({ state: "ready", rounds: rounds({ WAB: 100, WAC: 80 }) })), watchSet: async () => { throw new Error("not again"); } } as any);
  r2.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  for (const t of ["14:45:20", "14:45:25", "14:45:35", "14:45:55", "14:46:30", "14:48:00"]) { await r2.at(t); await settle(); }
  const d2 = await store.getDay(D);
  assert.deepEqual(d2!.liveList, ["WAA"], "the first list, never a rebuilt one");
  assert.deepEqual(listMarked(d2, LIST_TIME_MARK_PHASE), ["WAA"], "the mark unchanged");
  assert.ok(!listHoldOn(d2));
  assert.equal(log.filter((l) => l.event === "list_time_built").length, 0);
  // WAB (would be on a rebuilt list, and in the provisional 30) never trades.
  for (let i = 0; i < 12; i++) await r2.trade("WAB", 100 + i * 0.001, `14:48:${String(10 + i * 2).padStart(2, "0")}`);
  await r2.trade("WAB", 100.6, "14:48:40");
  await settle();
  assert.deepEqual(entriesOf(r2).filter((s) => s !== "WAA"), [], "no entry for a name off the first list");
});

test("probe B: marked path after a restart with the list write failing: exactly 3 tries, waits 30 s then 60 s, then ends, hold stays, no entries", async () => {
  const store = new ProbeStore();
  const a = await morning(store, () => ({ state: "ready", rounds: rounds({ WAA: 50 }) }));
  await a.at("14:25:00");
  a.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await a.at("14:45:00");
  await settle();
  a.worker.stop?.();
  const day = store.days.get(D)!;
  delete (day.phases as Record<string, unknown>)[LIST_TIME_PHASE];
  delete (day.phases as Record<string, unknown>)[LIST_WRITTEN_PHASE];
  day.liveList = [];
  assert.ok(listMarked(day, LIST_TIME_MARK_PHASE));
  store.watching = true;
  store.failList = true;
  store.listTries = 0;
  const log: Array<{ event: string; data?: Record<string, unknown> }> = [];
  const r2 = rig<FakeBroker, ProbeStore>({ store, liveListTime: 15, log: (_l: string, event: string, data?: Record<string, unknown>) => void log.push({ event, ...(data ? { data } : {}) }), openWatch: fw(() => ({ state: "ready", rounds: rounds({ WAB: 100 }) })), watchSet: async () => { throw new Error("not again"); } } as any);
  r2.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  const times: string[] = [];
  for (let s = 20; s <= 600; s += 5) { const t = new Date(Date.parse(`${D}T14:45:00Z`) + s * 1000).toISOString(); times.push(t); }
  const triesAt: number[] = [];
  for (const t of times) { const before = store.listTries; await r2.at(t); await settle(); if (store.listTries > before) triesAt.push(Date.parse(t)); }
  assert.equal(store.listTries, 3, `tries ${store.listTries}`);
  assert.ok(triesAt[1]! - triesAt[0]! >= 30_000, `wait 1 ${triesAt[1]! - triesAt[0]!}`);
  assert.ok(triesAt[2]! - triesAt[1]! >= 60_000, `wait 2 ${triesAt[2]! - triesAt[1]!}`);
  const d2 = await store.getDay(D);
  assert.ok(listHoldOn(d2), "the hold stays on");
  assert.match(d2!.phases[LIST_TIME_PHASE] ?? "", /\|failed\|/);
  assert.equal(log.filter((l) => l.event === "list_time_built").length, 0, "never rebuilt");
  for (let i = 0; i < 12; i++) await r2.trade("WAA", 50 + i * 0.001, `14:56:${String(10 + i * 2).padStart(2, "0")}`);
  await r2.trade("WAA", 50.3, "14:56:40");
  await settle();
  assert.deepEqual(entriesOf(r2), [], "no entries while the hold is on");
});

test("probe C: restart after the first pause began, with the mark and the hold: fails closed (no list cleared, no entries)", async () => {
  const store = new ProbeStore();
  const a = await morning(store, () => ({ state: "ready", rounds: rounds({ WAA: 50 }) }), undefined, { screen: async () => { throw new Error("daily bars unavailable"); } });
  await a.at("14:25:00");
  store.failClear = true;
  a.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await a.at("14:45:00");
  await settle();
  a.worker.stop?.();
  const r2 = rig<FakeBroker, ProbeStore>({ store, liveListTime: 15, openWatch: fw(() => ({ state: "ready", rounds: rounds({ WAB: 100 }) })), watchSet: async () => { throw new Error("not again"); }, screen: async () => { throw new Error("daily bars unavailable"); } } as any);
  r2.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  for (const t of ["16:31:00", "16:31:30", "16:32:30"]) { await r2.at(t); await settle(); }
  const d2 = await store.getDay(D);
  assert.ok(listHoldOn(d2), "hold stays on");
  assert.deepEqual(entriesOf(r2), []);
});
