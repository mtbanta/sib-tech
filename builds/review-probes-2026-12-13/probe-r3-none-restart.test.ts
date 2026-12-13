// Reviewer probe (piece 3, group 1, round 3), not for the repo: after a "none" outcome, endListStep ends the stream and clears streamDate before its
// phase write lands. Does a pass that runs while that write is in flight start the provisional 30 again, and if so does anything trade?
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
function flatRounds(names: string[]): Round[] {
  const out: Round[] = [];
  for (let t = OPEN; t <= OPEN + 15 * 60_000; t += 30_000) {
    const reads = new Map<string, NameRead>();
    for (const s of names) reads.set(s, read({ p: 50, dayO: 50, tt: t }));
    out.push({ at: t, ok: true, reads });
  }
  return out;
}
const WATCH = Array.from({ length: 40 }, (_, i) => `W${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`);
const fw = (result: () => OpenWatchResult) => ({ begin: () => undefined, onPass: () => undefined, result, freshRound: async () => undefined, dayOf: () => D, causes: () => ({}) });

class HeldNone extends MemoryStore {
  hold = false;
  held = false;
  private rel: (() => void) | null = null;
  override async updateDay(date: string, patch: any) {
    if (this.hold && typeof patch?.phases?.listTime === "string" && /\|none\|/.test(patch.phases.listTime)) { this.hold = false; this.held = true; await new Promise<void>((r) => (this.rel = r)); }
    return super.updateDay(date, patch);
  }
  release() { this.rel?.(); }
}

test("probe N: a pass during the 'none' outcome write: provisional names streamed again? any entry?", async () => {
  const store = new HeldNone();
  const r = rig<FakeBroker, MemoryStore>({ store, liveListTime: 15, openWatch: fw(() => ({ state: "ready", rounds: flatRounds(WATCH) })), watchSet: async () => ({ symbols: WATCH, names: {}, passFloor: 1 }) } as any);
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await settle();
  await r.at("14:25:00");
  await settle();
  r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  const startsBefore = r.counts().streamStarts;
  store.hold = true;
  await r.at("14:45:00");
  await settle();
  const heldNow = store.held;
  await r.at("14:45:01"); // a pass while the "none" write is in flight
  await settle();
  const startsDuring = r.counts().streamStarts - startsBefore;
  store.release();
  await settle();
  await r.at("14:46:00");
  await settle();
  await r.ramp("WAA", [50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50.3], "14:47:00");
  await settle();
  const entries = r.broker.calls.filter((c) => c.fn === "submitEntry").map((c) => (c.args[0] as { symbol: string }).symbol);
  console.log(JSON.stringify({ heldNow, startsDuring, lastStream: r.streamSymbols[r.streamSymbols.length - 1]?.length, holdOn: listHoldOn(await store.getDay(D)), entries }));
  assert.deepEqual(entries, [], "no entry while the hold is on");
});
