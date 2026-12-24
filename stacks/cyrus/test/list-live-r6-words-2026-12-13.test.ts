// Piece 3, round 6 pins (group 2 round 5 findings 1 to 3, as its probes P1, P2, P3, P5, with `load afternoon` switched on as in production).
// Michael's answer 2 of 2026-12-13, evening: "resume and status must never say entries are on while the hold refuses them". Wording only.
// Paper trading only.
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
function rounds(flat: string[]): Round[] {
  const out: Round[] = [];
  for (let t = OPEN; t <= OPEN + 15 * 60_000; t += 15_000) {
    const reads = new Map<string, NameRead>();
    for (const s of flat) reads.set(s, read({ p: 50, dayO: 50, tt: t }));
    out.push({ at: t, ok: true, reads });
  }
  return out;
}
const WATCH = Array.from({ length: 40 }, (_, i) => `W${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`);
const fw = (result: () => OpenWatchResult) => ({ begin: () => undefined, onPass: () => undefined, result, freshRound: async () => undefined, dayOf: () => D, causes: () => ({}) });
const OPEN_CLOCK = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
const AFTERNOON = "an afternoon load window writes one (`load afternoon` at a mid-day pause, or after your own `stop` once that pause's close-out is flat, until 1:30 PM CT)";

async function morning(o: { result: () => OpenWatchResult; set?: string[]; screen?: (o?: { load?: boolean }) => Promise<{ symbols: string[]; names: Record<string, string> }>; loadAfternoon?: boolean; approve?: string }) {
  const store = new MemoryStore();
  const r = rig<FakeBroker, MemoryStore>({
    store, liveListTime: 15, liveList: ["BBB", "CCC"],
    ...(o.screen ? { screen: o.screen } : {}),
    ...(o.loadAfternoon ? { loadAfternoon: true } : {}),
    openWatch: fw(o.result),
    watchSet: async () => ({ symbols: o.set ?? WATCH, names: { WAA: "Wa A" }, passFloor: 1 }),
  });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays(o.approve ?? "position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  return { r, store };
}
const firstPause = async (r: Awaited<ReturnType<typeof morning>>["r"]) => {
  for (const t of ["16:30:00", "16:30:05", "16:30:40", "16:31:10", "16:32:30", "16:35:00"]) { await r.at(t); await settle(); }
};

test("P1 (finding 2): resume at 8:35 after an empty watch set, `load afternoon` on: its clause carries its conditions, never 'accepted' now", async () => {
  const { r } = await morning({ set: [], result: () => ({ state: "pending" }), loadAfternoon: true });
  for (const t of ["14:15:00", "14:15:05", "14:25:00", "14:25:05"]) { await r.at(t); await settle(); }
  r.broker.clock = OPEN_CLOCK;
  await r.at("14:34:00");
  await settle();
  r.ownerSays("stop", "14:34:30");
  await r.at("14:34:35");
  r.ownerSays("resume", "14:34:41");
  await r.at("14:34:42");
  await settle();
  const reply = r.said("commands").find((t) => t.startsWith("Stop cleared")) ?? "";
  assert.equal(reply, `Stop cleared, but today's watch set is empty (no name passed the 8:15 filter) and there is no live list at 8:45 AM CT, so entries stay refused (the "list pending" hold) until the mid-day pause's re-screen (10:30 AM CT) or ${AFTERNOON}.`);
  assert.doesNotMatch(reply, /is still accepted/);
  r.ownerSays("status", "14:37:00");
  await r.at("14:37:05");
  assert.doesNotMatch(r.said("commands").at(-1) ?? "", /is still accepted/);
});

test("P2 (finding 2): go at 10:40 after the first pause's re-screen failed, `load afternoon` on: the second pause named, the window with its conditions", async () => {
  const { r, store } = await morning({ result: () => ({ state: "ready", rounds: rounds(["WAA"]) }), screen: async (o) => { if (o?.load) return { symbols: ["CHA"], names: {} }; throw new Error("daily bars unavailable"); }, loadAfternoon: true });
  await r.at("14:15:00");
  await r.at("14:25:00");
  r.broker.clock = OPEN_CLOCK;
  await r.at("14:45:00");
  await settle();
  await firstPause(r);
  assert.ok(listHoldOn(await store.getDay(D)));
  const n = r.said("commands").length;
  r.ownerSays("go", "16:40:00");
  await r.at("16:40:05");
  await settle();
  const over = r.said("commands").slice(n).filter((t) => /is over/.test(t));
  assert.equal(over[0], `The mid-day pause is over, but no names qualified for the live list at 8:45 AM CT, so entries stay refused (the "list pending" hold) until the second pause's re-screen (12:30 PM CT) or ${AFTERNOON}.`);
});

test("P3 (finding 1): go at the second pause while its re-screen waits for a retry: no re-screen promised, then status agrees", async () => {
  const { r, store } = await morning({ result: () => ({ state: "ready", rounds: rounds(["WAA"]) }), screen: async () => { throw new Error("daily bars unavailable"); } });
  await r.at("14:15:00");
  await r.at("14:25:00");
  r.broker.clock = OPEN_CLOCK;
  await r.at("14:45:00");
  await settle();
  await firstPause(r);
  r.ownerSays("go", "16:40:00");
  await r.at("16:40:05");
  await settle();
  for (const t of ["18:29:55", "18:30:00", "18:30:01", "18:30:05", "18:30:06"]) { await r.at(t); await settle(); }
  const d1 = await store.getDay(D);
  assert.equal(d1?.phases.midday2Flat, "yes", "the second close-out finished flat");
  assert.equal(d1?.phases.rescreen2, undefined, "its re-screen failed once and waits to retry");
  const n = r.said("commands").length;
  r.ownerSays("go", "18:30:15");
  await r.at("18:30:16");
  await settle();
  const over = r.said("commands").slice(n).filter((t) => /is over/.test(t));
  assert.equal(over[0], `The second mid-day pause is over, but no names qualified for the live list at 8:45 AM CT, so entries stay refused (the "list pending" hold) for the rest of today.`);
  for (const t of ["18:30:21", "18:30:40", "18:31:10", "18:32:30"]) { await r.at(t); await settle(); }
  assert.match((await store.getDay(D))?.phases.rescreen2 ?? "", /^skipped\|/, "the re-screen is then skipped, as the reply implied");
  r.ownerSays("status", "18:33:00");
  await r.at("18:33:05");
  assert.match(r.said("commands").at(-1) ?? "", /List hold: on, entries refused: no names qualified for the live list at 8:45 AM CT \(for the rest of today\)/);
});

test("P5 (finding 3): a mid-day re-arm after a pause re-screen cleared the hold: the Armed line never says entries are off", async () => {
  const { r, store } = await morning({ result: () => ({ state: "ready", rounds: rounds(["WAA"]) }), screen: async () => ({ symbols: ["BBB", "CCC"], names: {} }), approve: "position 250\ncap 2\napprove" });
  await r.at("14:15:00");
  await r.at("14:25:00");
  r.broker.clock = OPEN_CLOCK;
  await r.at("14:45:00");
  await settle();
  assert.match(r.said("commands").find((t) => t.startsWith("**Armed for")) ?? "", /\n- First entry 8:45 AM CT, after the live list$/, "the morning's Armed line, before the list step");
  await firstPause(r);
  assert.ok(!listHoldOn(await store.getDay(D)), "the re-screen's list cleared the hold");
  r.ownerSays("go", "16:40:00");
  await r.at("16:40:05");
  await settle();
  const n = r.said("commands").length;
  r.ownerSays("cap 1", "17:00:00");
  for (const t of ["17:00:05", "17:00:10", "17:00:20"]) { await r.at(t); await settle(); }
  const armed = r.said("commands").slice(n).filter((t) => t.startsWith("**Armed for"));
  assert.equal(armed.length, 1, JSON.stringify(r.said("commands").slice(n)));
  assert.doesNotMatch(armed[0]!, /no live list|no entries until|first entry/i);
});

test("pin (builder's break w12): the first pause still on at 12:31 after its re-screen failed: the second pause is no longer promised", async () => {
  const { r, store } = await morning({ result: () => ({ state: "ready", rounds: rounds(["WAA"]) }), screen: async () => { throw new Error("daily bars unavailable"); } });
  await r.at("14:15:00");
  await r.at("14:25:00");
  r.broker.clock = OPEN_CLOCK;
  await r.at("14:45:00");
  await settle();
  await firstPause(r);
  assert.ok(listHoldOn(await store.getDay(D)));
  r.ownerSays("status", "16:36:00");
  await r.at("16:36:05");
  assert.match(r.said("commands").at(-1) ?? "", /\(until the second pause's re-screen \(12:30 PM CT, if you send `go` before then\) writes a list\)/, "before 12:30 the second pause can still run");
  r.ownerSays("status", "18:31:00");
  await r.at("18:31:05");
  await settle();
  assert.match(r.said("commands").at(-1) ?? "", /List hold: on, entries refused: no names qualified for the live list at 8:45 AM CT \(for the rest of today\)/);
});

test("pin (builder's break w11): from the last entry time no pause re-screen is promised, even one that has not run", async () => {
  const { r } = await morning({ result: () => ({ state: "ready", rounds: rounds(["WAA"]) }) });
  await r.at("14:15:00");
  await r.at("14:25:00");
  r.broker.clock = OPEN_CLOCK;
  await r.at("14:45:00");
  await settle();
  r.ownerSays("status", "20:05:00");
  await r.at("20:05:05");
  await settle();
  assert.match(r.said("commands").filter((t) => t.startsWith("**Status**")).at(-1) ?? "", /List hold: on, entries refused: no names qualified for the live list at 8:45 AM CT \(for the rest of today\)/);
});
