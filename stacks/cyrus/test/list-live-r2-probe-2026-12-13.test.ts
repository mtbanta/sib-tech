// Piece 3, group 1 round 2, B1: the reviewer's probe R2-A, adopted. A pass that read the day before the list step's write landed, whose I/O (the carried
// scan's broker read) lets the write land, and whose loss check has just become ready: does its stream block start the provisional names?
import { test } from "node:test";
import assert from "node:assert/strict";
import { rig, settle, z } from "./rig.ts";
import { FakeBroker } from "./helpers.ts";
import { MemoryStore } from "../src/store.ts";
import { listHoldOn } from "../src/list-hold.ts";
import type { OpenWatchResult } from "../src/after-open.ts";
import type { Round, NameRead } from "../src/shadow-watch.ts";

const D = "2026-11-02";
const OPEN = z("14:30:00").getTime();
const read = (over: Partial<NameRead>): NameRead => ({ p: 50, tt: OPEN + 60_000, dayO: 50, dayT: `${D}T05:00:00Z`, dayV: 100_000, dayVW: 50, mT: null, mL: null, ...over });
function rounds(up: Record<string, number>): Round[] {
  const out: Round[] = [];
  for (let t = OPEN; t <= OPEN + 15 * 60_000; t += 15_000) {
    const reads = new Map<string, NameRead>();
    for (const [s, open] of Object.entries(up)) reads.set(s, read({ p: open * 1.02, dayO: open, tt: t, dayV: 100_000 * open, dayVW: open, mT: t - 30_000, mL: open * 1.01 }));
    out.push({ at: t, ok: true, reads });
  }
  return out;
}
const WATCH = Array.from({ length: 40 }, (_, i) => `W${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`);
const fw = (result: () => OpenWatchResult) => ({ begin: () => undefined, onPass: () => undefined, result, freshRound: async () => undefined, dayOf: () => D, causes: () => ({}) });

class HeldWrite extends MemoryStore {
  hold = false;
  private rel: (() => void) | null = null;
  override async updateDay(date: string, patch: any) {
    if (this.hold && Array.isArray(patch?.liveList) && patch.liveList.length > 0) { this.hold = false; await new Promise<void>((r) => (this.rel = r)); }
    return super.updateDay(date, patch);
  }
  release() { this.rel?.(); }
}

test("probe R2-A: stale pass copy vs the list step's write: provisional stream started after the list is written?", async () => {
  const store = new HeldWrite();
  const r1 = rig<FakeBroker, MemoryStore>({ store, liveListTime: 15, openWatch: fw(() => ({ state: "pending" })), watchSet: async () => ({ symbols: WATCH, names: {}, passFloor: 1 }) } as any);
  await r1.at("2026-11-01T22:10:00Z");
  r1.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r1.at("2026-11-01T22:20:10Z");
  r1.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r1.at("14:15:00");
  await settle();
  await r1.at("14:25:00");
  r1.worker.stop?.();
  // The restart: the loss check fails until told otherwise.
  const broker = new FakeBroker();
  let historyOk = false;
  const realHist = (broker as any).getEquityHistoryToday?.bind(broker);
  (broker as any).getEquityHistoryToday = async () => { if (!historyOk) throw new Error("history down"); return realHist ? realHist() : []; };
  let armed = false;
  const realList = broker.listPositions.bind(broker);
  (broker as any).listPositions = async () => {
    if (armed && (new Error().stack ?? "").includes("scanForCarried")) {
      armed = false;
      store.release();
      for (let i = 0; i < 20; i++) await settle();
    }
    return realList();
  };
  const r2 = rig<FakeBroker, MemoryStore>({ store, broker, liveListTime: 15, openWatch: fw(() => ({ state: "ready", rounds: rounds({ WAA: 50 }) })), watchSet: async () => { throw new Error("must not run"); } } as any);
  r2.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r2.at("14:44:00");
  await r2.at("14:44:30");
  store.hold = true;
  await r2.at("14:45:00"); // the list step starts; its list write is held
  await settle();
  historyOk = true;
  await r2.at("14:45:05"); // the loss check works in the background
  await settle();
  armed = true;
  await r2.at("14:45:40"); // this pass read the day before the write lands; its carried scan lets the write land
  await settle();
  await r2.at("14:45:45");
  await settle();
  await r2.ramp("WAB", [50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50.3], "14:46:00");
  await settle();
  assert.ok(r2.streamSymbols.every((s) => s.length === 1 && s[0] === "WAA"), "only the written list is ever streamed");
  assert.ok(!listHoldOn(await store.getDay(D)), "the list step finished");
  assert.deepEqual(r2.broker.calls.filter((c) => c.fn === "submitEntry").map((c) => (c.args[0] as { symbol: string }).symbol), [], "no entry for a name not on the list");
});
