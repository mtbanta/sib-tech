// Piece 3, round 5 (group 2 round 4 findings B1, B2, B3 and its pins; group 1 round 4 notes M11, M12, M19). Michael's answer 2 of 2026-12-13,
// evening: "resume and status must never say entries are on while the hold refuses them". Wording only. Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { rig, settle, z } from "./rig.ts";
import { FakeBroker } from "./helpers.ts";
import { MemoryStore, type DayRecord } from "../src/store.ts";
import { LIST_HOLD_PHASE, LIST_WRITTEN_PHASE, listHoldOn, listHoldState } from "../src/list-hold.ts";
import { LIST_TIME_PHASE, type OpenWatchResult } from "../src/after-open.ts";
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
const ENTRIES_ON = /Entries resume now|Resumed:|trading resumed|entries can start|Entries start at|Entries from|first entry 8:45/;
const OPEN_CLOCK = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };

class WrittenFails extends MemoryStore {
  failWritten = false;
  override async updateDay(date: string, patch: Partial<Omit<DayRecord, "tradeDate">>): Promise<DayRecord> {
    if (this.failWritten && (patch?.phases as Record<string, string> | undefined)?.[LIST_WRITTEN_PHASE]) throw new Error("database down");
    return super.updateDay(date, patch);
  }
}

async function morning(o: { result: () => OpenWatchResult; store?: MemoryStore; set?: string[]; watchFails?: boolean; screen?: (o?: { load?: boolean }) => Promise<{ symbols: string[]; names: Record<string, string> }>; loadAfternoon?: boolean }) {
  const store = o.store ?? new MemoryStore();
  const r = rig<FakeBroker, MemoryStore>({
    store, liveListTime: 15, liveList: ["BBB", "CCC"],
    ...(o.screen ? { screen: o.screen } : {}),
    ...(o.loadAfternoon ? { loadAfternoon: true } : {}),
    openWatch: fw(o.result),
    watchSet: o.watchFails ? async () => { throw new Error("daily bars unavailable"); } : async () => ({ symbols: o.set ?? WATCH, names: { WAA: "Wa A" }, passFloor: 1 }),
  });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  return { r, store };
}
const armedOf = (r: { said(c: string): string[] }) => r.said("commands").find((t) => t.startsWith("**Armed for")) ?? "";

// ---------------- B1: the Armed line after the 8:15 step ended with no list ----------------

test("B1: an empty 8:15 watch set: the Armed line says there is no live list and no entries until the first pause, never 'first entry 8:45'", async () => {
  const { r } = await morning({ set: [], result: () => ({ state: "pending" }) });
  for (const t of ["14:15:00", "14:15:05", "14:20:00", "14:25:00", "14:25:05"]) { await r.at(t); await settle(); }
  const armed = armedOf(r);
  assert.match(armed, /\n- Today's watch set is empty \(no name passed the 8:15 filter\) and there is no live list at 8:45 AM CT, so no entries until the mid-day pause's re-screen writes a list$/);
  assert.doesNotMatch(armed, ENTRIES_ON);
});

test("B1: the 8:15 watch set failing 3 times: the Armed line says there is no watch set and no list, never 'first entry 8:45'", async () => {
  const { r } = await morning({ watchFails: true, result: () => ({ state: "pending" }) });
  for (const t of ["14:15:00", "14:15:05", "14:15:40", "14:16:45", "14:17:00", "14:20:00", "14:25:00", "14:25:05"]) { await r.at(t); await settle(); }
  const armed = armedOf(r);
  assert.match(armed, /\n- There is no watch set today \(the 8:15 read failed: daily bars unavailable\) and no live list at 8:45 AM CT, so no entries until the mid-day pause's re-screen writes a list$/);
  assert.doesNotMatch(armed, ENTRIES_ON);
});

test("B1: a normal morning: the Armed line still names the first entry after the live list", async () => {
  const { r } = await morning({ result: () => ({ state: "pending" }) });
  for (const t of ["14:15:00", "14:15:05", "14:20:00", "14:25:00", "14:25:05"]) { await r.at(t); await settle(); }
  assert.match(armedOf(r), /\n- First entry 8:45 AM CT, after the live list$/);
});

// ---------------- pins (group 2 M2, M8; group 1 M11, M12): about 8:35 after "none" or "failed" ----------------

for (const kind of ["none", "failed"] as const) {
  for (const armed of [true, false]) {
    test(`pin: at 8:35 after the 8:15 step ended "${kind}" (day ${armed ? "armed" : "not armed"}), resume says entries stay refused, never 'Entries start at 8:45'`, async () => {
      const { r, store } = await morning(kind === "none" ? { set: [], result: () => ({ state: "pending" }) } : { watchFails: true, result: () => ({ state: "pending" }) });
      for (const t of ["14:15:00", "14:15:05", "14:15:40", "14:16:45", "14:17:00", "14:25:00", "14:25:05"]) { await r.at(t); await settle(); }
      r.broker.clock = OPEN_CLOCK;
      await r.at("14:34:00");
      await settle();
      const day = store.days.get(D)!;
      assert.match(day.phases[LIST_TIME_PHASE] ?? "", new RegExp(`\\|${kind}\\|`));
      assert.ok(listHoldOn(day), "the hold is on from Armed");
      r.ownerSays("stop", "14:34:30");
      await r.at("14:34:35");
      // Not armed: the borrowing cap being set again (group 1 note M11), written as resume-reply.test.ts does.
      if (!armed) {
        const phases = { ...(await r.store.getDay(D))!.phases };
        delete phases.armed;
        phases.rearm = z("14:34:40").toISOString();
        await r.store.updateDay(D, { phases });
      }
      r.ownerSays("resume", "14:34:41");
      await r.at("14:34:42");
      const reply = r.said("commands").find((t) => t.startsWith("Stop cleared")) ?? "";
      assert.match(reply, /^Stop cleared, but .* so entries stay refused \(the "list pending" hold\) until the mid-day pause's re-screen \(10:30 AM CT\) writes a list\.$/);
      assert.doesNotMatch(reply, ENTRIES_ON);
      assert.doesNotMatch(reply, /not armed yet|entries wait for that/);
    });
  }
}

// ---------------- M19: the words come back after a pause's re-screen clears the hold ----------------

test("pin: no names at 8:45, then the pause's re-screen writes a list and clears the hold: go says Resumed, status shows no hold", async () => {
  const { r, store } = await morning({ result: () => ({ state: "ready", rounds: rounds({}, ["WAA"]) }), screen: async () => ({ symbols: ["BBB", "CCC"], names: {} }) });
  await r.at("14:15:00");
  await r.at("14:25:00");
  r.broker.clock = OPEN_CLOCK;
  await r.at("14:45:00");
  await settle();
  assert.match((await store.getDay(D))!.phases[LIST_TIME_PHASE] ?? "", /\|none\|/);
  for (const t of ["16:30:00", "16:30:05", "16:30:40", "16:31:10", "16:32:30", "16:35:00"]) { await r.at(t); await settle(); }
  const day = await store.getDay(D);
  assert.ok(!listHoldOn(day), "the re-screen's list cleared the hold");
  const before = r.said("commands").length;
  r.ownerSays("go", "16:40:00");
  await r.at("16:40:05");
  await settle();
  assert.ok(r.said("commands").slice(before).some((t) => /^Resumed: the mid-day pause is over/.test(t)), JSON.stringify(r.said("commands").slice(before)));
  r.ownerSays("status", "16:41:00");
  await r.at("16:41:05");
  assert.doesNotMatch(r.said("commands").at(-1) ?? "", /List hold/);
});

// ---------------- B3: "until" names only what can still write a list ----------------

test("B3: listHoldState's until: the next pause list when one is left, else the rest of today; `load afternoon` while accepted", () => {
  const o = { listModeOn: true, listClock: "8:45 AM CT", listAt: new Date(OPEN + 15 * 60_000), now: new Date(OPEN + 60 * 60_000) };
  const day = { phases: { [LIST_HOLD_PHASE]: "t", [LIST_TIME_PHASE]: "t|none|0" } };
  assert.equal(listHoldState(day, { ...o, chances: { list: "the second pause's re-screen (12:30 PM CT)", afternoon: null } })!.until, "until the second pause's re-screen (12:30 PM CT) writes a list");
  assert.equal(listHoldState(day, { ...o, chances: { list: null, afternoon: null } })!.until, "for the rest of today");
  // Round 6 (group 2 finding 2 of round 5): `load afternoon` with its conditions, never "accepted" now.
  const window = "an afternoon load window writes one (`load afternoon` at a mid-day pause, or after your own `stop` once that pause's close-out is flat, until 1:30 PM CT)";
  assert.equal(listHoldState(day, { ...o, chances: { list: null, afternoon: "1:30 PM CT" } })!.until, `for the rest of today, unless ${window}`);
  assert.equal(listHoldState(day, { ...o, chances: { list: "the second pause's re-screen (12:30 PM CT)", afternoon: "1:30 PM CT" } })!.until, `until the second pause's re-screen (12:30 PM CT) or ${window}`);
  assert.equal(listHoldState(day, o)!.until, "for the rest of today", "no chances read: never a promise");
  assert.equal(listHoldState({ phases: { [LIST_HOLD_PHASE]: "t" } }, { ...o, now: new Date(OPEN + 10 * 60_000) })!.until, "until then");
  assert.equal(listHoldState({ phases: { [LIST_HOLD_PHASE]: "t" } }, o)!.until, "until a written list clears it");
  // Round 4 note: a hold left on after the setting went off never says the list step is running.
  assert.equal(listHoldState({ phases: { [LIST_HOLD_PHASE]: "t" } }, { ...o, listModeOn: false })!.words, "the live list is not in force (its hold could not be cleared, and the list time is switched off)");
  // The 8:15 outcomes in their own words.
  assert.equal(listHoldState({ phases: { [LIST_TIME_PHASE]: "t|none|the watch set is empty" } }, o)!.words, "today's watch set is empty (no name passed the 8:15 filter) and there is no live list at 8:45 AM CT");
  assert.equal(listHoldState({ phases: { [LIST_TIME_PHASE]: "t|failed|no watch set: daily bars unavailable" } }, o)!.words, "there is no watch set today (the 8:15 read failed: daily bars unavailable) and no live list at 8:45 AM CT");
  assert.equal(listHoldState({ phases: { [LIST_TIME_PHASE]: "t|failed|no snapshot round worked" } }, o)!.words, "the live list could not be built at 8:45 AM CT (no snapshot round worked)");
});

test("B3: a go at the first pause after its re-screen failed names the second pause's re-screen, not 'a pause's re-screen'", async () => {
  const { r, store } = await morning({ result: () => ({ state: "ready", rounds: rounds({}, ["WAA"]) }), screen: async () => { throw new Error("daily bars unavailable"); } });
  await r.at("14:15:00");
  await r.at("14:25:00");
  r.broker.clock = OPEN_CLOCK;
  await r.at("14:45:00");
  await settle();
  for (const t of ["16:30:00", "16:30:05", "16:30:40", "16:31:10", "16:32:30", "16:35:00"]) { await r.at(t); await settle(); }
  assert.ok(listHoldOn(await store.getDay(D)));
  r.ownerSays("status", "16:36:00");
  await r.at("16:36:05");
  assert.match(r.said("commands").at(-1) ?? "", /List hold: on, entries refused: no names qualified for the live list at 8:45 AM CT \(until the second pause's re-screen \(12:30 PM CT, if you send `go` before then\) writes a list\)/);
  const before = r.said("commands").length;
  r.ownerSays("go", "16:40:00");
  await r.at("16:40:05");
  await settle();
  const over = r.said("commands").slice(before).filter((t) => /is over/.test(t));
  assert.equal(over[0], `The mid-day pause is over, but no names qualified for the live list at 8:45 AM CT, so entries stay refused (the "list pending" hold) until the second pause's re-screen (12:30 PM CT) writes a list.`);
});

// ---------------- B2: `load afternoon` while the hold it failed to clear still refuses ----------------

test("B2: load afternoon whose hold clear fails: the reply never says trading resumed; status says for the rest of today", async () => {
  const store = new WrittenFails();
  const { r } = await morning({
    store, loadAfternoon: true,
    screen: async (o) => { if (o?.load) return { symbols: ["CHA", "CHB"], names: {} }; throw new Error("daily bars unavailable"); },
    result: () => ({ state: "ready", rounds: rounds({}, ["WAA"]) }),
  });
  await r.at("14:15:00");
  await r.at("14:25:00");
  r.broker.clock = OPEN_CLOCK;
  await r.at("14:45:00");
  await settle();
  for (const t of ["16:30:00", "16:30:05", "16:30:40", "16:31:10", "16:32:30", "16:35:00"]) { await r.at(t); await settle(); }
  assert.ok(listHoldOn(await store.getDay(D)), "hold on at the pause");
  store.failWritten = true;
  const before = r.said("commands").length;
  r.ownerSays("load afternoon", "16:40:00");
  for (const t of ["16:40:05", "16:40:10", "16:40:20", "16:41:00"]) { await r.at(t); await settle(); }
  assert.ok(listHoldOn(await store.getDay(D)), "the clear failed, so the hold is still on");
  const on = r.said("commands").slice(before).filter((t) => t.startsWith("**Afternoon load window on"));
  assert.equal(on.length, 1, JSON.stringify(r.said("commands").slice(before)));
  assert.match(on[0]!, /The mid-day pause is over, but the "list pending" hold is still on \(the window's list could not clear it\), so entries stay refused for the rest of today: nothing tries the clear again, and only another afternoon load window's list could clear it\.\n/);
  assert.doesNotMatch(on[0]!, /Resumed:|trading resumed/);
  r.ownerSays("status", "16:42:00");
  await r.at("16:42:05");
  // Michael's decision 1 of 2026-12-14 (wording only): while the window runs, the route that ends it early and starts another is named.
  assert.match(r.said("commands").at(-1) ?? "", /List hold: on, entries refused: no names qualified for the live list at 8:45 AM CT \(for the rest of today, unless you end this afternoon load window early with your own `stop` or `flatten` and another window writes one \(`load afternoon` again, while the account is flat and no close-out of this window is still running, until 1:30 PM CT\)\)/);
});
