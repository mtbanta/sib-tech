// Piece 3 round 5 pin (2026-12-13, evening): the group 1 round 4 reviewer's probe T adopted: a restart finishes a two-name marked list exactly (names and order), with the list written and before its write. Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { rig, settle, z } from "./rig.ts";
import { FakeBroker } from "./helpers.ts";
import { MemoryStore } from "../src/store.ts";
import { LIST_TIME_MARK_PHASE, LIST_WRITTEN_PHASE, listHoldOn, listMarked } from "../src/list-hold.ts";
import { LIST_TIME_PHASE, type OpenWatchResult } from "../src/after-open.ts";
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

for (const listWritten of [true, false]) test(`probe T (${listWritten ? "list written" : "before the write"}): two-name marked list finished exactly after a restart`, async () => {
  const store = new MemoryStore();
  const r = rig<FakeBroker, MemoryStore>({ store, liveListTime: 15, liveList: ["BBB"], openWatch: fw(() => ({ state: "ready", rounds: rounds({ WAA: 50, WAB: 100 }) })), watchSet: async () => ({ symbols: WATCH, names: {}, passFloor: 1 }) } as any);
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await settle();
  await r.at("14:25:00");
  r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:45:00");
  await settle();
  r.worker.stop?.();
  const day = store.days.get(D)!;
  const first = [...(day.liveList ?? [])];
  assert.equal(first.length, 2, JSON.stringify(first));
  assert.deepEqual(listMarked(day, LIST_TIME_MARK_PHASE), first);
  delete (day.phases as Record<string, unknown>)[LIST_TIME_PHASE];
  delete (day.phases as Record<string, unknown>)[LIST_WRITTEN_PHASE];
  if (!listWritten) day.liveList = [];
  const r2 = rig<FakeBroker, MemoryStore>({ store, liveListTime: 15, openWatch: fw(() => ({ state: "ready", rounds: rounds({ WAC: 70 }) })), watchSet: async () => { throw new Error("not again"); } } as any);
  r2.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  for (const t of ["14:45:20", "14:45:25", "14:45:35", "14:45:55"]) { await r2.at(t); await settle(); }
  const d2 = await store.getDay(D);
  assert.deepEqual(d2!.liveList, first, "exactly the marked list, in order");
  assert.ok(!listHoldOn(d2));
  const post = r2.said("trading").find((t) => /Finished after a restart/.test(t)) ?? "";
  assert.match(post, new RegExp(`^\\*\\*Session 1 list \\(8:45 AM CT\\): 2 names\\*\\*\\n${first[0]}  ${first[1]}\\nFinished after a restart\\.\\n`));
});
