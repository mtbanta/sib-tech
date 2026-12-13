// Reviewer probe (piece 3, group 1, round 3), not for the repo: the in-place switch (a stream with setSymbols, as TradeStream). After the list is
// written and the hold cleared, a trade still arriving for a provisional name that is not on the list (an in-flight message, or a stream that
// has not dropped it): no signal may reach the gate.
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
  for (let t = OPEN; t <= OPEN + 15 * 60_000; t += 30_000) {
    const reads = new Map<string, NameRead>();
    for (const [s, open] of Object.entries(up)) reads.set(s, read({ p: open * 1.02, dayO: open, tt: t, dayV: 100_000 * open, dayVW: open, mT: t - 30_000, mL: open * 1.01 }));
    out.push({ at: t, ok: true, reads });
  }
  return out;
}
const WATCH = Array.from({ length: 40 }, (_, i) => `W${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`);
const fw = (result: () => OpenWatchResult) => ({ begin: () => undefined, onPass: () => undefined, result, freshRound: async () => undefined, dayOf: () => D, causes: () => ({}) });

test("probe I: in-place switch; a provisional name off the list trades after the hold clears?", async () => {
  const store = new MemoryStore();
  const r = rig<FakeBroker, MemoryStore>({ store, liveListTime: 15, streamSetSymbols: true, openWatch: fw(() => ({ state: "ready", rounds: rounds({ WAA: 50 }) })), watchSet: async () => ({ symbols: WATCH, names: {}, passFloor: 1 }) } as any);
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await settle();
  await r.at("14:25:00");
  await settle();
  // WAB is in the provisional 30 and warms up before the list time.
  for (let i = 0; i < 12; i++) await r.trade("WAB", 50 + i * 0.001, `14:44:${String(i * 2).padStart(2, "0")}`);
  r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:45:00");
  await settle();
  assert.deepEqual(r.setSymbolsCalls.at(-1), ["WAA"], "switched in place to the list");
  assert.ok(!listHoldOn(await store.getDay(D)), "the hold is cleared");
  await r.trade("WAB", 50.3, "14:45:30");
  await settle();
  const entries = r.broker.calls.filter((c) => c.fn === "submitEntry").map((c) => (c.args[0] as { symbol: string }).symbol);
  assert.deepEqual(entries.filter((s) => s !== "WAA"), [], "no entry for a provisional name off the list");
});
