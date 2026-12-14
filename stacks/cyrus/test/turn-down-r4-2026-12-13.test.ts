// Piece 4 with piece 3's fix (c) (Michael's answers 3 and 5 of 2026-12-13, evening: "Piece 4: yes, fix (c) plus keeping the turned names").
// Group 1 round 3's probe A2 adopted as a pin: a crash restart inside the list step's switch window (the list and the turn-down state written,
// the hold not yet cleared) finishes the marked list and keeps the names turned so far, under both presets. Plus: no stored state for the
// marked list (turn-down off, logged), and a failed read of it (the step's bounded tries, then the hold stays on).
import { test } from "node:test";
import assert from "node:assert/strict";
import { rig, settle, z } from "./rig.ts";
import { FakeBroker } from "./helpers.ts";
import { MemoryStore } from "../src/store.ts";
import { TURN_DOWN_CONTROL, parseTurnDownState } from "../src/turn-down.ts";
import { listHoldOn } from "../src/list-hold.ts";
import type { NameRead, Round } from "../src/shadow-watch.ts";

const D = "2026-11-02";
const OPEN = z("14:30:00").getTime();
const read = (over: Partial<NameRead>): NameRead => ({ p: 50, tt: OPEN + 60_000, dayO: 50, dayT: `${D}T05:00:00Z`, dayV: 100_000, dayVW: 50, mT: null, mL: null, ...over });
const reads = (t: number) => new Map([["WAA", read({ p: 51, dayO: 50, tt: t, dayV: 5_000_000, dayVW: 50.5, mT: t - 30_000, mL: 50.5 })], ["WAB", read({ p: 102, dayO: 100, tt: t, dayV: 1_000, dayVW: 101, mT: t - 30_000, mL: 101 })]]);
function fullRounds(): Round[] {
  const out: Round[] = [];
  for (let t = OPEN; t <= OPEN + 15 * 60_000; t += 30_000) out.push({ at: t, ok: true, reads: reads(t) });
  return out;
}
const fullWatch = () => ({ begin: () => undefined, onPass: () => undefined, result: () => ({ state: "ready" as const, rounds: fullRounds() }), freshRound: async () => undefined, dayOf: () => D, causes: () => ({}) });
// After a restart: no rounds until the list step's fresh round, then one round at the time it ran (as the real OpenWatch, rounds in memory only).
function restartedWatch(nowMs: () => number) {
  const rs: Round[] = [];
  return {
    begin: () => undefined, onPass: () => undefined, dayOf: () => D, causes: () => ({}),
    freshRound: async () => { rs.push({ at: nowMs(), ok: true, reads: reads(nowMs()) }); },
    result: () => (rs.length === 0 ? { state: "failed" as const, why: "no price read ran", rounds: rs } : { state: "ready" as const, rounds: rs }),
  };
}
const ramp2 = [51.2, 51.21, 51.22, 51.23, 51.24, 51.25, 51.26, 51.27, 51.28, 51.29, 51.3, 51.31, 51.32, 51.33];

// The first process runs to the list time; then the crash: the outcome and the hold clear never landed.
async function firstRunThenCrash(store: MemoryStore, preset: "conservative" | "aggressive", after?: (store: MemoryStore) => Promise<void>) {
  const r = rig<FakeBroker, MemoryStore>({ store, liveList: ["WAA", "WAB"], liveListTime: 15, trendPreset: preset, watchSet: async () => ({ symbols: ["WAA", "WAB"], names: {}, passFloor: 1 }), openWatch: fullWatch() });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await r.at("14:25:00");
  await r.at("14:45:00");
  await settle();
  r.worker.stop?.();
  const day = store.days.get(D)!;
  delete (day.phases as Record<string, unknown>).listTime;
  delete (day.phases as Record<string, unknown>).listWritten;
  if (after) await after(store);
}

async function restart(store: MemoryStore, preset: "conservative" | "aggressive", times: string[]) {
  const logs: Array<{ event: string; data?: Record<string, unknown> }> = [];
  let nowMs = 0;
  const r2 = rig<FakeBroker, MemoryStore>({ store, liveList: ["WAA", "WAB"], liveListTime: 15, trendPreset: preset, log: (_l, event, data) => void logs.push({ event, ...(data ? { data } : {}) }), watchSet: async () => { throw new Error("not again"); }, openWatch: restartedWatch(() => nowMs) });
  r2.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  for (const t of times) { nowMs = z(t).getTime(); await r2.at(t); await settle(); }
  return { r2, logs, setNow: (t: string) => (nowMs = z(t).getTime()) };
}

for (const preset of ["conservative", "aggressive"] as const) {
  test(`probe A2 pin (${preset}): a crash restart in the switch window keeps the turned names; no rebuilt list; the turned name does not enter`, async () => {
    const store = new MemoryStore();
    await firstRunThenCrash(store, preset, async (s) => {
      const before = parseTurnDownState(await s.getControl(TURN_DOWN_CONTROL(D)));
      assert.ok(before, "the state was stored before the crash");
      await s.setControl(TURN_DOWN_CONTROL(D), { ...before!, turned: { WAA: "2026-11-02T14:45:03.000Z" } });
    });
    const { r2, logs, setNow } = await restart(store, preset, ["14:45:20", "14:45:25", "14:45:55", "14:46:00", "14:46:05", "14:46:10"]);
    const d2 = await store.getDay(D);
    assert.match(String(d2!.phases.listTime), /\|done\|2$/, "the marked list finished");
    assert.ok(!listHoldOn(d2));
    assert.deepEqual(d2!.liveList, ["WAA", "WAB"]);
    assert.deepEqual(Object.keys(parseTurnDownState(await store.getControl(TURN_DOWN_CONTROL(D)))!.turned), ["WAA"], "the turned name is kept");
    assert.equal(logs.filter((l) => l.event === "list_time_built").length, 0, "no list built after the restart");
    const n0 = r2.broker.count("submitEntry");
    setNow("14:47:00");
    await r2.ramp("WAA", ramp2, "14:47:00");
    assert.equal(logs.filter((l) => l.event === "signal" && l.data?.symbol === "WAA").length, 0, "no signal from the turned name");
    assert.equal(r2.broker.count("submitEntry"), n0, "no entry for the turned name");
  });
}

test("a marked list with no stored turn-down state (the crash came before its write): finished, turn-down off for it, logged", async () => {
  const store = new MemoryStore();
  await firstRunThenCrash(store, "aggressive", async (s) => { s.control.delete(TURN_DOWN_CONTROL(D)); });
  const { logs } = await restart(store, "aggressive", ["14:45:20", "14:45:25", "14:45:55"]);
  const d2 = await store.getDay(D);
  assert.match(String(d2!.phases.listTime), /\|done\|2$/);
  assert.ok(logs.some((l) => l.event === "turn_down_state_missing" && l.data?.resumed === true));
  assert.equal(await store.getControl(TURN_DOWN_CONTROL(D)), null, "nothing written in its place");
});

test("a marked list whose stored state cannot be read: the step's bounded tries, then the hold stays on (fails closed)", async () => {
  const store = new MemoryStore();
  await firstRunThenCrash(store, "aggressive");
  const real = store.getControl.bind(store);
  (store as unknown as { getControl: (k: string) => Promise<unknown> }).getControl = async (k: string) => { if (k === TURN_DOWN_CONTROL(D)) throw new Error("database timeout"); return real(k); };
  const { logs } = await restart(store, "aggressive", ["14:45:20", "14:45:25", "14:45:55", "14:46:00", "14:46:30", "14:47:00", "14:47:30", "14:48:00"]);
  const d2 = await store.getDay(D);
  assert.ok(listHoldOn(d2), "the hold stays on");
  assert.match(String(d2!.phases.listTime), /\|failed\|/);
  assert.equal(logs.filter((l) => l.event === "list_time_retry").length, 2, "three tries in all");
});

test("a stored state written for another list is not taken for the marked list (turn-down off for it, logged)", async () => {
  const store = new MemoryStore();
  await firstRunThenCrash(store, "aggressive", async (s) => {
    const before = parseTurnDownState(await s.getControl(TURN_DOWN_CONTROL(D)));
    await s.setControl(TURN_DOWN_CONTROL(D), { ...before!, list: ["WAB"], turned: { WAB: "2026-11-02T14:45:03.000Z" } });
  });
  const { logs } = await restart(store, "aggressive", ["14:45:20", "14:45:25", "14:45:55"]);
  assert.match(String((await store.getDay(D))!.phases.listTime), /\|done\|2$/);
  assert.ok(logs.some((l) => l.event === "turn_down_state_missing" && l.data?.resumed === true));
});
