// Reviewer probes (piece 4, group 1, round 3). Scratch only; never committed.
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
function rounds(): Round[] {
  const out: Round[] = [];
  const last = OPEN + 15 * 60_000;
  for (let t = OPEN; t <= last; t += 30_000) out.push({ at: t, ok: true, reads: new Map([["WAA", read({ p: 51, dayO: 50, tt: t, dayV: 5_000_000, dayVW: 50.5, mT: t - 30_000, mL: 50.5 })], ["WAB", read({ p: 102, dayO: 100, tt: t, dayV: 1_000, dayVW: 101, mT: t - 30_000, mL: 101 })]]) });
  return out;
}
const watch = () => ({ begin: () => undefined, onPass: () => undefined, result: () => ({ state: "ready" as const, rounds: rounds() }), freshRound: async () => undefined, dayOf: () => D, causes: () => ({}) });
const ramp2 = [51.2, 51.21, 51.22, 51.23, 51.24, 51.25, 51.26, 51.27, 51.28, 51.29, 51.3, 51.31, 51.32, 51.33];

class Counting extends MemoryStore {
  tdReads = 0;
  tdWrites = 0;
  override async getControl<T = unknown>(key: string): Promise<T | null> {
    if (key.startsWith("turn_down:")) this.tdReads++;
    return super.getControl<T>(key);
  }
  override async setControl(key: string, value: unknown): Promise<void> {
    if (key.startsWith("turn_down:")) this.tdWrites++;
    return super.setControl(key, value);
  }
}

async function morning(store: MemoryStore, listTime: number | null, logs: Array<{ event: string; data?: Record<string, unknown> }>) {
  const r = rig<FakeBroker, MemoryStore>({ store, liveList: ["WAA", "WAB"], log: (_l, event, data) => logs.push({ event, ...(data ? { data } : {}) }), ...(listTime === null ? {} : { liveListTime: listTime }), watchSet: async () => ({ symbols: ["WAA", "WAB"], names: {}, passFloor: 1 }), openWatch: watch() });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await r.at("14:25:00");
  await r.at("14:45:00");
  await settle();
  r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  return r;
}

test("PROBE C: switched off, no turn-down read or write at all through a whole morning and the pause", async () => {
  const store = new Counting();
  const logs: Array<{ event: string }> = [];
  const r = await morning(store, null, logs);
  await r.trade("WAA", 40, "14:47:00");
  await r.at("16:30:00");
  await r.at("16:30:30");
  await r.at("16:31:05");
  await r.at("16:31:10");
  await settle();
  console.log("PROBE C reads", store.tdReads, "writes", store.tdWrites, "rows", logs.filter((l) => /turn/.test(l.event)).map((l) => l.event));
  assert.equal(store.tdReads, 0);
  assert.equal(store.tdWrites, 0);
});

test("PROBE A: a restart after the list write but before the hold clear (within 3 minutes of the list time) rebuilds the state and forgets a turned name", async () => {
  const store = new Counting();
  const logs: Array<{ event: string; data?: Record<string, unknown> }> = [];
  await morning(store, 15, logs);
  const before = parseTurnDownState(await store.getControl(TURN_DOWN_CONTROL(D)));
  // Mark WAA as turned in storage (as if it turned in the settle seconds), then take the step back to "list written, hold not cleared".
  await store.setControl(TURN_DOWN_CONTROL(D), { ...before!, turned: { WAA: "2026-11-02T14:45:03.000Z" } });
  const day = store.days.get(D)!;
  delete (day.phases as Record<string, unknown>).listTime;
  delete (day.phases as Record<string, unknown>).listWritten;
  console.log("PROBE A day phases before restart", Object.keys(day.phases).join(","), "liveList", day.liveList);
  const logs2: Array<{ event: string; data?: Record<string, unknown> }> = [];
  const r2 = rig<FakeBroker, MemoryStore>({ store, liveList: ["WAA", "WAB"], liveListTime: 15, log: (_l, event, data) => logs2.push({ event, ...(data ? { data } : {}) }), watchSet: async () => { throw new Error("not again"); }, openWatch: watch() });
  r2.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r2.at("14:45:30");
  await r2.at("14:45:35");
  await r2.at("14:45:40");
  await settle();
  const after = parseTurnDownState(await store.getControl(TURN_DOWN_CONTROL(D)));
  console.log("PROBE A stored turned after restart", JSON.stringify(after?.turned), "list events", logs2.filter((l) => /list_time|turn/.test(l.event)).map((l) => l.event).join(","));
  await r2.ramp("WAA", ramp2, "14:46:00");
  const sig = logs2.filter((l) => l.event === "signal" && l.data?.symbol === "WAA").length;
  console.log("PROBE A WAA signals after restart", sig, "entries", r2.broker.count("submitEntry"));
});
