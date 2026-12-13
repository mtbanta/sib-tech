// Reviewer probe A2 (piece 4, group 1, round 3): Probe A with a watch that behaves as the real OpenWatch after a restart (rounds kept in
// memory only, so none before the restart; no round after listAt + 5 s from the pass; the list step's second try runs one fresh round).
import { test } from "node:test";
import assert from "node:assert/strict";
import { rig, settle, z } from "./rig.ts";
import { FakeBroker } from "./helpers.ts";
import { MemoryStore } from "../src/store.ts";
import { TURN_DOWN_CONTROL, parseTurnDownState } from "../src/turn-down.ts";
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
// After a restart: no rounds until the list step's fresh round, then one round at the time it ran.
function restartedWatch(nowMs: () => number) {
  const rs: Round[] = [];
  return {
    begin: () => undefined, onPass: () => undefined, dayOf: () => D, causes: () => ({}),
    freshRound: async () => { rs.push({ at: nowMs(), ok: true, reads: reads(nowMs()) }); },
    result: () => (rs.length === 0 ? { state: "failed" as const, why: "no price read ran", rounds: rs } : { state: "ready" as const, rounds: rs }),
  };
}
const ramp2 = [51.2, 51.21, 51.22, 51.23, 51.24, 51.25, 51.26, 51.27, 51.28, 51.29, 51.3, 51.31, 51.32, 51.33];

for (const preset of ["conservative", "aggressive"] as const) {
  test(`PROBE A2 (${preset})`, async () => {
    const store = new MemoryStore();
    const r = rig<FakeBroker, MemoryStore>({ store, liveList: ["WAA", "WAB"], liveListTime: 15, trendPreset: preset, watchSet: async () => ({ symbols: ["WAA", "WAB"], names: {}, passFloor: 1 }), openWatch: fullWatch() });
    await r.at("2026-11-01T22:10:00Z");
    r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
    await r.at("2026-11-01T22:20:10Z");
    r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
    await r.at("14:15:00");
    await r.at("14:25:00");
    await r.at("14:45:00");
    await settle();
    const before = parseTurnDownState(await store.getControl(TURN_DOWN_CONTROL(D)));
    assert.ok(before, "state stored");
    await store.setControl(TURN_DOWN_CONTROL(D), { ...before!, turned: { WAA: "2026-11-02T14:45:03.000Z" } });
    const day = store.days.get(D)!;
    delete (day.phases as Record<string, unknown>).listTime;
    delete (day.phases as Record<string, unknown>).listWritten;
    const logs2: Array<{ event: string; data?: Record<string, unknown> }> = [];
    let nowMs = 0;
    const w = restartedWatch(() => nowMs);
    const r2 = rig<FakeBroker, MemoryStore>({ store, liveList: ["WAA", "WAB"], liveListTime: 15, trendPreset: preset, log: (_l, event, data) => logs2.push({ event, ...(data ? { data } : {}) }), watchSet: async () => { throw new Error("not again"); }, openWatch: w });
    r2.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
    for (const t of ["14:45:20", "14:45:25", "14:45:55", "14:46:00", "14:46:05", "14:46:10"]) { nowMs = z(t).getTime(); await r2.at(t); await settle(); }
    const after = await store.getControl(TURN_DOWN_CONTROL(D));
    const d2 = await store.getDay(D);
    console.log(`PROBE A2 ${preset}: listTime=${String(d2!.phases.listTime)} listWritten=${String(Boolean(d2!.phases.listWritten))} stored turned=${JSON.stringify((after as { turned?: unknown })?.turned)} events=${logs2.filter((l) => /list_time|turn/.test(l.event)).map((l) => l.event).join(",")}`);
    const n0 = r2.broker.count("submitEntry");
    nowMs = z("14:47:00").getTime();
    await r2.ramp("WAA", ramp2, "14:47:00");
    console.log(`PROBE A2 ${preset}: WAA signals=${logs2.filter((l) => l.event === "signal" && l.data?.symbol === "WAA").length} entries before=${n0} after=${r2.broker.count("submitEntry")}`);
  });
}
