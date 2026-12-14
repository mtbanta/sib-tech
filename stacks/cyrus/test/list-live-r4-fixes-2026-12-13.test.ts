// Piece 3, fixes (b) and (c) (Michael's answers 2 and 5 of 2026-12-13, evening). Paper trading only.
// (b) "resume and status must never say entries are on while the hold refuses them": every hold state against `resume`, `go` and `status`.
// (c) a restart after the list step marked its list finishes that list (never builds another), with the hold cleared and the list posted.
import { test } from "node:test";
import assert from "node:assert/strict";
import { rig, settle, z } from "./rig.ts";
import { FakeBroker } from "./helpers.ts";
import { MemoryStore } from "../src/store.ts";
import { LIST_HOLD_PHASE, LIST_TIME_MARK_PHASE, LIST_WRITTEN_PHASE, listHoldOn, listHoldState, listMarkValue, listMarked } from "../src/list-hold.ts";
import { LIST_TIME_PHASE, type OpenWatchResult } from "../src/after-open.ts";
import type { Round, NameRead } from "../src/shadow-watch.ts";

const D = "2026-11-02";
const OPEN = z("14:30:00").getTime();
const read = (over: Partial<NameRead>): NameRead => ({ p: 50, tt: OPEN + 60_000, dayO: 50, dayT: `${D}T05:00:00Z`, dayV: 100_000, dayVW: 50, mT: null, mL: null, ...over });
function rounds(up: Record<string, number>, flat: string[] = []): Round[] {
  const out: Round[] = [];
  for (let t = OPEN; t <= OPEN + 15 * 60_000; t += 30_000) {
    const reads = new Map<string, NameRead>();
    for (const [s, open] of Object.entries(up)) reads.set(s, read({ p: open * 1.02, dayO: open, tt: t, dayV: 100_000 * open, dayVW: open, mT: t - 30_000, mL: open * 1.01 }));
    for (const s of flat) reads.set(s, read({ p: 50, dayO: 50, tt: t }));
    out.push({ at: t, ok: true, reads });
  }
  return out;
}
const WATCH = Array.from({ length: 40 }, (_, i) => `W${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`);
const fw = (result: () => OpenWatchResult) => ({ begin: () => undefined, onPass: () => undefined, result, freshRound: async () => undefined, dayOf: () => D, causes: () => ({}) });

async function morning(o: { result: () => OpenWatchResult; store?: MemoryStore; set?: string[]; log?: Array<{ event: string; data?: Record<string, unknown> }>; screenFails?: boolean }) {
  const store = o.store ?? new MemoryStore();
  const r = rig<FakeBroker, MemoryStore>({
    store, liveListTime: 15, liveList: ["BBB", "CCC"],
    ...(o.screenFails ? { screen: async () => { throw new Error("daily bars unavailable"); } } : {}),
    ...(o.log ? { log: (_l: string, event: string, data?: Record<string, unknown>) => void o.log!.push({ event, ...(data ? { data } : {}) }) } : {}),
    openWatch: fw(o.result), watchSet: async () => ({ symbols: o.set ?? WATCH, names: { WAA: "Wa A" }, passFloor: 1 }),
  });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await settle();
  return { r, store };
}
const ENTRIES_ON = /Entries resume now|Resumed:|entries can start|Entries start at|Entries from/;
const last = (r: { said(c: string): string[] }) => r.said("commands").at(-1) ?? "";

// ---------------- (b): the words follow the hold ----------------

test("(b) listHoldState: none, failed, pending, unfinished, cleared; the setting off with no hold says nothing", () => {
  const o = { listModeOn: true, listClock: "8:45 AM", listAt: new Date(OPEN + 15 * 60_000) };
  const before = new Date(OPEN + 10 * 60_000), after = new Date(OPEN + 20 * 60_000);
  assert.equal(listHoldState({ phases: {} }, { ...o, now: before }), null, "before Armed, no outcome: the entry time words apply");
  assert.equal(listHoldState({ phases: { [LIST_HOLD_PHASE]: "t" } }, { ...o, now: before })!.kind, "pending");
  assert.equal(listHoldState({ phases: { [LIST_HOLD_PHASE]: "t" } }, { ...o, now: after })!.kind, "unfinished");
  assert.equal(listHoldState({ phases: { [LIST_TIME_PHASE]: "t|none|the watch set is empty" } }, { ...o, now: before })!.kind, "none", "an 8:15 empty watch set before Armed");
  assert.match(listHoldState({ phases: { [LIST_HOLD_PHASE]: "t", [LIST_TIME_PHASE]: "t|failed|no snapshot round worked" } }, { ...o, now: after })!.words, /could not be built at 8:45 AM \(no snapshot round worked\)/);
  assert.equal(listHoldState({ phases: { [LIST_HOLD_PHASE]: "t", [LIST_WRITTEN_PHASE]: "t|rescreen|3" } }, { ...o, now: after }), null, "a written list cleared it");
  assert.equal(listHoldState({ phases: { [LIST_TIME_PHASE]: "t|none|0" } }, { ...o, listModeOn: false, now: after }), null, "setting off and no hold: entries are not refused by it");
  assert.equal(listHoldState({ phases: { [LIST_HOLD_PHASE]: "t" } }, { ...o, listModeOn: false, now: after })!.kind, "unfinished", "a hold left on after the setting went off still refuses (the gate reads it)");
});

test("(b) no names at 8:45: resume at 9:00 and status say entries stay refused, never that they resume", async () => {
  const { r } = await morning({ result: () => ({ state: "ready", rounds: rounds({}, ["WAA"]) }) });
  await r.at("14:25:00");
  r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:45:00");
  await settle();
  r.ownerSays("stop", "15:00:00");
  await r.at("15:00:05");
  r.ownerSays("resume", "15:00:10");
  await r.at("15:00:15");
  const reply = r.said("commands").find((t) => t.startsWith("Stop cleared")) ?? "";
  assert.match(reply, /no names qualified for the live list at 8:45 AM CT, so entries stay refused \(the "list pending" hold\) until the mid-day pause's re-screen \(10:30 AM CT\) writes a list\.$/);
  assert.doesNotMatch(reply, ENTRIES_ON);
  r.ownerSays("status", "15:01:00");
  await r.at("15:01:05");
  const st = last(r);
  assert.match(st, /List hold: on, entries refused: no names qualified/);
  assert.doesNotMatch(st, ENTRIES_ON);
});

test("(b) an empty 8:15 watch set: resume before the open says entries stay refused, not that they can start at 8:45", async () => {
  const { r } = await morning({ set: [], result: () => ({ state: "pending" }) });
  r.ownerSays("resume", "14:20:00");
  await r.at("14:20:05");
  const reply = r.said("commands").find((t) => t.startsWith("Stop cleared")) ?? "";
  // Round 5 (group 2 B3 of round 4): the 8:15 outcome in its own words, never as if 8:45 had passed.
  assert.equal(reply, `Stop cleared, but today's watch set is empty (no name passed the 8:15 filter) and there is no live list at 8:45 AM CT, so entries stay refused (the "list pending" hold) until the mid-day pause's re-screen (10:30 AM CT) writes a list.`);
  assert.doesNotMatch(reply, ENTRIES_ON);
  r.ownerSays("status", "14:20:10");
  await r.at("14:20:15");
  assert.match(last(r), /List hold: goes on at Armed, entries refused: today's watch set is empty/);
  assert.doesNotMatch(last(r), ENTRIES_ON);
});

test("(b) the hold on at 8:42, before the list time: resume names the list time and the list, not 'resume now'", async () => {
  const { r } = await morning({ result: () => ({ state: "pending" }) });
  await r.at("14:25:00");
  r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:42:00");
  r.ownerSays("resume", "14:42:00");
  await r.at("14:42:05");
  const reply = r.said("commands").find((t) => t.startsWith("Stop cleared")) ?? "";
  assert.match(reply, /Entries start at 8:45 AM CT, once the live list is built/);
  assert.doesNotMatch(reply, /resume now/);
  r.ownerSays("status", "14:42:10");
  await r.at("14:42:15");
  assert.match(last(r), /List hold: on, entries refused: the live list is built at 8:45 AM CT \(until then\)/);
});

test("(b) the list step failed: resume says so; status shows no entry time", async () => {
  const { r } = await morning({ result: () => ({ state: "failed", why: "no snapshot round worked", rounds: [], final: true }) });
  await r.at("14:25:00");
  r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:45:00");
  await settle();
  r.ownerSays("resume", "14:50:00");
  await r.at("14:50:05");
  const reply = r.said("commands").find((t) => t.startsWith("Stop cleared")) ?? "";
  assert.match(reply, /the live list could not be built at 8:45 AM CT/);
  assert.doesNotMatch(reply, ENTRIES_ON);
  r.ownerSays("status", "14:50:10");
  await r.at("14:50:15");
  assert.doesNotMatch(last(r), ENTRIES_ON);
});

test("(b) after the list clears the hold, resume says entries resume (the words come back)", async () => {
  const { r } = await morning({ result: () => ({ state: "ready", rounds: rounds({ WAA: 50 }) }) });
  await r.at("14:25:00");
  r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:45:00");
  await settle();
  r.ownerSays("resume", "14:50:00");
  await r.at("14:50:05");
  assert.match(r.said("commands").find((t) => t.startsWith("Stop cleared")) ?? "", /Entries resume now/);
  r.ownerSays("status", "14:50:10");
  await r.at("14:50:15");
  assert.doesNotMatch(last(r), /List hold/);
});

test("(b) a go at the first pause while the hold is still on says entries stay refused, not 'Resumed'", async () => {
  // No names at 8:45, then the pause's re-screen fails, so the hold is still on when `go` ends the pause.
  const { r, store } = await morning({ screenFails: true, result: () => ({ state: "ready", rounds: rounds({}, ["WAA"]) }) });
  await r.at("14:25:00");
  r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:45:00");
  await settle();
  // The first pause (10:30 AM CT): its close-out finishes flat; the re-screen fails, so the hold is still on.
  for (const t of ["16:30:00", "16:30:05", "16:30:40", "16:31:10", "16:32:30", "16:35:00"]) { await r.at(t); await settle(); }
  const day = await store.getDay(D);
  assert.ok(listHoldOn(day), "the hold is still on at the pause");
  const before = r.said("commands").length;
  r.ownerSays("go", "16:40:00");
  await r.at("16:40:05");
  await settle();
  const over = r.said("commands").slice(before).filter((t) => /is over/.test(t));
  assert.equal(over.length, 1, `one reply that the pause is over: ${JSON.stringify(r.said("commands").slice(before))}`);
  assert.match(over[0]!, /^The mid-day pause is over, but no names qualified for the live list at 8:45 AM CT, so entries stay refused \(the "list pending" hold\)/);
});

// ---------------- (c): a marked list is finished after a restart, never rebuilt ----------------

test("(c) list mark helpers: written and read whole, or not at all", () => {
  const v = listMarkValue(new Date(OPEN), ["WAA", "BRK.B"]);
  assert.deepEqual(listMarked({ phases: { [LIST_TIME_MARK_PHASE]: v } }, LIST_TIME_MARK_PHASE), ["WAA", "BRK.B"]);
  assert.equal(listMarked({ phases: { [LIST_TIME_MARK_PHASE]: "t|WAA,bad name" } }, LIST_TIME_MARK_PHASE), null);
  assert.equal(listMarked({ phases: { [LIST_TIME_MARK_PHASE]: "t|" } }, LIST_TIME_MARK_PHASE), null);
  assert.equal(listMarked({ phases: {} }, LIST_TIME_MARK_PHASE), null);
});

test("(c) the list step writes its mark before the list", async () => {
  const { r, store } = await morning({ result: () => ({ state: "ready", rounds: rounds({ WAA: 50, WAB: 100 }) }) });
  await r.at("14:25:00");
  await r.at("14:45:00");
  await settle();
  const day = await store.getDay(D);
  assert.deepEqual(listMarked(day, LIST_TIME_MARK_PHASE), day!.liveList);
});

for (const listWritten of [true, false]) {
  test(`(c) a restart after the mark (${listWritten ? "list written, hold not cleared" : "before the list write"}): the new process finishes the marked list, builds none, clears the hold, posts it`, async () => {
    const store = new MemoryStore();
    const a = await morning({ store, result: () => ({ state: "ready", rounds: rounds({ WAA: 50 }) }) });
    await a.r.at("14:25:00");
    await a.r.at("14:45:00");
    await settle();
    a.r.worker.stop?.();
    // The crash: the outcome and the hold clear never landed (and, in the second case, nor did the list).
    const day = store.days.get(D)!;
    delete (day.phases as Record<string, unknown>)[LIST_TIME_PHASE];
    delete (day.phases as Record<string, unknown>)[LIST_WRITTEN_PHASE];
    if (!listWritten) day.liveList = [];
    assert.ok(listHoldOn(day));
    // The new process's watch would build a different list (WAB only) if it built one.
    const log: Array<{ event: string; data?: Record<string, unknown> }> = [];
    const r2 = rig<FakeBroker, MemoryStore>({ store, liveListTime: 15, log: (_l, event, data) => void log.push({ event, ...(data ? { data } : {}) }), openWatch: fw(() => ({ state: "ready", rounds: rounds({ WAB: 100 }) })), watchSet: async () => { throw new Error("not again"); } });
    r2.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
    for (const t of ["14:45:20", "14:45:25", "14:45:35", "14:45:55"]) { await r2.at(t); await settle(); }
    const d2 = await store.getDay(D);
    assert.deepEqual(d2!.liveList, ["WAA"], "the marked list, not a rebuilt one");
    assert.ok(!listHoldOn(d2), "the hold is cleared");
    assert.match(d2!.phases[LIST_TIME_PHASE]!, /\|done\|1$/);
    assert.equal(log.filter((l) => l.event === "list_time_built").length, 0, "no list built in the new process");
    assert.equal(log.filter((l) => l.event === "list_time_resumed").length, 1);
    assert.ok(r2.said("trading").some((t) => /Today's live list \(1\), built at 8:45 AM CT and finished after a restart:\nWAA \(Wa A\)/.test(t)));
  });
}
