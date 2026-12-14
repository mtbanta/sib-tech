// Piece 3, fix (a) (Michael's answer 2 of 2026-12-13, evening): group 1 round 3's probe I adopted as written, plus the assertion it asked for.
// The in-place switch (a stream with setSymbols, as TradeStream, the path production runs): after the list is written and the hold cleared, a
// trade still arriving for a provisional name that is not on the list sends no entry, and a list name outside the provisional 30 trades.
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

async function toListTime(up: Record<string, number>, warm?: string) {
  const store = new MemoryStore();
  const r = rig<FakeBroker, MemoryStore>({ store, liveListTime: 15, streamSetSymbols: true, openWatch: fw(() => ({ state: "ready", rounds: rounds(up) })), watchSet: async () => ({ symbols: WATCH, names: {}, passFloor: 1 }) } as any);
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await settle();
  await r.at("14:25:00");
  await settle();
  if (warm) for (let i = 0; i < 12; i++) await r.trade(warm, 50 + i * 0.001, `14:44:${String(i * 2).padStart(2, "0")}`);
  r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:45:00");
  await settle();
  return { r, store };
}
const entriesOf = (r: { broker: FakeBroker }) => r.broker.calls.filter((c) => c.fn === "submitEntry").map((c) => (c.args[0] as { symbol: string }).symbol);

test("probe I: in-place switch; a provisional name off the list does not trade after the hold clears", async () => {
  const { r, store } = await toListTime({ WAA: 50 }, "WAB"); // WAB is in the provisional 30 and warms up before the list time
  assert.deepEqual(r.setSymbolsCalls.at(-1), ["WAA"], "switched in place to the list");
  assert.ok(!listHoldOn(await store.getDay(D)), "the hold is cleared");
  await r.trade("WAB", 50.3, "14:45:30");
  await settle();
  assert.deepEqual(entriesOf(r).filter((s) => s !== "WAA"), [], "no entry for a provisional name off the list");
});

test("in-place switch: a list name outside the provisional 30 trades after the hold clears", async () => {
  // WBN is the 40th name of the watch set, so it was never in the provisional 30 the stream carried before the list.
  const { r, store } = await toListTime({ WBN: 50 });
  assert.deepEqual(r.setSymbolsCalls.at(-1), ["WBN"], "switched in place to the list");
  assert.ok(!listHoldOn(await store.getDay(D)), "the hold is cleared");
  for (let i = 0; i < 12; i++) await r.trade("WBN", 50 + i * 0.001, `14:45:${String(10 + i * 2).padStart(2, "0")}`);
  await r.trade("WBN", 50.3, "14:45:40");
  await settle();
  assert.deepEqual(entriesOf(r), ["WBN"], "the list name outside the provisional 30 entered");
});
