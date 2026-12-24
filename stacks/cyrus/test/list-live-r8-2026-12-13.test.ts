// Piece 3 round 8 pins: group 2 round 7's two findings (its probes Q6g and Q3v3, adopted with assertions) and group 1 round 7's pin gap
// (break g: `load afternoon` switched off). Wording only. Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { rig, settle, z } from "./rig.ts";
import { FakeBroker } from "./helpers.ts";
import { MemoryStore, type DayRecord } from "../src/store.ts";
import { LIST_WRITTEN_PHASE, listHoldOn } from "../src/list-hold.ts";
import type { OpenWatchResult } from "../src/after-open.ts";
import type { Round, NameRead } from "../src/shadow-watch.ts";

const D = "2026-11-02";
const OPEN = z("14:30:00").getTime();
const read = (over: Partial<NameRead>): NameRead => ({ p: 50, tt: OPEN + 60_000, dayO: 50, dayT: `${D}T05:00:00Z`, dayV: 100_000, dayVW: 50, mT: null, mL: null, ...over });
function rounds(up: Record<string, number>, flat: string[] = []): Round[] {
  const out: Round[] = [];
  for (let t = OPEN; t <= OPEN + 15 * 60_000; t += 15_000) {
    const reads = new Map<string, NameRead>();
    for (const [s, open] of Object.entries(up)) reads.set(s, read({ p: open * 1.02, dayO: open, tt: t, dayV: 100_000 * open, dayVW: open, mT: t - 30_000, mL: open * 1.01 }));
    for (const s of flat) reads.set(s, read({ p: 50, dayO: 50, tt: t }));
    out.push({ at: t, ok: true, reads });
  }
  return out;
}
const WATCH = Array.from({ length: 40 }, (_, i) => `W${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`);
const fw = (result: () => OpenWatchResult) => ({ begin: () => undefined, onPass: () => undefined, result, freshRound: async () => undefined, dayOf: () => D, causes: () => ({}) });
const OPEN_CLOCK = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
class WrittenFails extends MemoryStore {
  failWritten = false;
  override async updateDay(date: string, patch: Partial<Omit<DayRecord, "tradeDate">>): Promise<DayRecord> {
    if (this.failWritten && (patch?.phases as Record<string, string> | undefined)?.[LIST_WRITTEN_PHASE]) throw new Error("database down");
    return super.updateDay(date, patch);
  }
}
const armedAll = (r: { said(c: string): string[] }) => ["alerts", "trading", "commands"].flatMap((c) => r.said(c).filter((t) => t.startsWith("**Armed for")));
const holdLine = (s: string) => s.split("\n").find((l) => l.startsWith("List hold")) ?? "";

test("finding 1 (Q6g): after the window ended early by `stop`, its close-out, `resume` and `go`: the words give `load afternoon` again only as conditions, and it is refused until a fresh `stop`", async () => {
  const store = new WrittenFails();
  const r = rig<FakeBroker, MemoryStore>({
    store, liveListTime: 15, liveList: ["BBB", "CCC"], loadAfternoon: true,
    screen: async (o?: { load?: boolean }) => { if (o?.load) return { symbols: ["CHA", "CHB"], names: {} }; throw new Error("daily bars unavailable"); },
    openWatch: fw(() => ({ state: "ready", rounds: rounds({}, ["WAA"]) })),
    watchSet: async () => ({ symbols: WATCH, names: { WAA: "Wa A" }, passFloor: 1 }),
  });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await r.at("14:25:00");
  r.broker.clock = OPEN_CLOCK;
  await r.at("14:45:00");
  await settle();
  for (const t of ["16:30:00", "16:30:05", "16:30:40", "16:31:10", "16:32:30", "16:35:00"]) { await r.at(t); await settle(); }
  store.failWritten = true;
  r.ownerSays("load afternoon", "16:40:00");
  for (const t of ["16:40:05", "16:40:10", "16:40:20", "16:41:00"]) { await r.at(t); await settle(); }
  assert.ok(listHoldOn(await store.getDay(D)), "the window's clear failed: the hold stays");
  store.failWritten = false;
  r.ownerSays("stop", "16:50:00");
  await r.at("16:50:05");
  await settle();
  for (const t of ["17:10:00", "17:10:05", "17:10:30", "17:11:00", "17:12:00"]) { await r.at(t); await settle(); }
  r.ownerSays("resume", "17:15:00");
  await r.at("17:15:05");
  await settle();
  let n = r.said("commands").length;
  r.ownerSays("go", "17:16:00");
  await r.at("17:16:05");
  await settle();
  r.ownerSays("status", "17:16:30");
  await r.at("17:16:35");
  await settle();
  const after = r.said("commands").slice(n);
  const status = after.find((t) => t.startsWith("**Status**")) ?? "";
  // Decision 1 of 2026-12-14 (wording only): the close-out condition added (piece 3 group 2 round 8 note).
  const conditional = "(`load afternoon` again, since your own `stop` or `flatten` ended today's window early: at a mid-day pause, or after your own `stop`, while the account is flat and no close-out of that window is still running, until 1:30 PM CT)";
  assert.ok(holdLine(status).includes(conditional), holdLine(status));
  for (const t of after) assert.doesNotMatch(t, /ended today's window early, once its close-out is flat/, t);
  n = r.said("commands").length;
  r.ownerSays("load afternoon", "17:17:00");
  for (const t of ["17:17:05", "17:17:10"]) { await r.at(t); await settle(); }
  assert.ok(r.said("commands").slice(n).some((t) => /^\*\*Refused\*\* `load afternoon`: Not started: trading has already resumed today/.test(t)), JSON.stringify(r.said("commands").slice(n)));
  // The route the words name: a fresh `stop`, then `load afternoon` again, accepted; its list clears the hold.
  r.ownerSays("stop", "17:18:00");
  await r.at("17:18:05");
  await settle();
  n = r.said("commands").length;
  r.ownerSays("load afternoon", "17:19:00");
  for (const t of ["17:19:05", "17:19:10", "17:19:20", "17:20:00"]) { await r.at(t); await settle(); }
  assert.ok(!r.said("commands").slice(n).some((t) => t.includes("Not started")), JSON.stringify(r.said("commands").slice(n)));
  assert.equal(listHoldOn(await store.getDay(D)), false);
});

test("finding 2 (Q3v3): a re-arm after a pause re-screen cleared the hold (the 8:45 list never in force) names no first entry; nor while the 8:45 list's clear failed", async () => {
  const store = new WrittenFails();
  const r = rig<FakeBroker, MemoryStore>({ store, liveListTime: 15, liveList: ["BBB", "CCC"], screen: async () => ({ symbols: ["BBB", "CCC"], names: {} }), openWatch: fw(() => ({ state: "ready", rounds: rounds({ WAA: 50, WAB: 40 }) })), watchSet: async () => ({ symbols: WATCH, names: { WAA: "Wa A" }, passFloor: 1 }) });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\ncap 4\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await r.at("14:25:00");
  r.broker.clock = OPEN_CLOCK;
  store.failWritten = true;
  for (const t of ["14:45:00", "14:45:05", "14:45:30", "14:45:35", "14:46:30", "14:46:35", "14:48:00"]) { await r.at(t); await settle(); }
  assert.ok(listHoldOn(await store.getDay(D)));
  let a = armedAll(r).length;
  r.ownerSays("cap 2", "15:30:00");
  for (const t of ["15:30:05", "15:30:10", "15:30:20", "15:31:00"]) { await r.at(t); await settle(); }
  const at930 = armedAll(r).slice(a);
  assert.ok(at930.length > 0, "re-armed at 9:30");
  for (const t of at930) assert.doesNotMatch(t, /first entry/i, t);
  store.failWritten = false;
  for (const t of ["16:30:00", "16:30:05", "16:30:40", "16:31:10", "16:32:30", "16:35:00"]) { await r.at(t); await settle(); }
  assert.match(String((await store.getDay(D))!.phases[LIST_WRITTEN_PHASE] ?? ""), /\|rescreen\|/, "the pause re-screen cleared the hold");
  r.ownerSays("go", "16:40:00");
  await r.at("16:40:05");
  await settle();
  a = armedAll(r).length;
  r.ownerSays("cap 1", "17:00:00");
  for (const t of ["17:00:05", "17:00:10", "17:00:20"]) { await r.at(t); await settle(); }
  const at1100 = armedAll(r).slice(a);
  assert.ok(at1100.length > 0, "re-armed at 11:00");
  for (const t of at1100) assert.doesNotMatch(t, /first entry/i, t);
});

test("group 1 round 7 break g: with `load afternoon` switched off, no `load afternoon` again is named after a window ended early", async () => {
  const r = rig<FakeBroker, MemoryStore>({ liveList: ["BBB"], liveListTime: 15, loadAfternoon: false });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("14:15:00");
  await settle();
  const day0 = (await r.store.getDay(D))!;
  const day = { ...day0, phases: { ...day0.phases, loadAfternoon: z("16:40:00").toISOString(), loadAfternoonEndedEarly: z("16:50:00").toISOString() } };
  const c = r.worker as unknown as { commands: { listChances: (d: DayRecord, now: Date) => Promise<{ list: string | null; afternoon: string | null; afternoonAgain?: boolean }> } };
  assert.deepEqual(await c.commands.listChances(day, z("16:57:00")), { list: null, afternoon: null, afternoonAgain: false });
});
