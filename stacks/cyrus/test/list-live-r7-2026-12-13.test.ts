// Piece 3: the builder's pins for the two group 2 round 6 findings (STOP AND FLAG MICHAEL at the then last approved round), reviewed from
// round 7 under Michael's decision 1 of 2026-12-13, night. Wording only. Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { rig, settle, z } from "./rig.ts";
import { FakeBroker } from "./helpers.ts";
import { MemoryStore, type DayRecord } from "../src/store.ts";
import { firstEntryClause } from "../src/first-entry.ts";
import { LIST_HOLD_PHASE, LIST_TIME_MARK_PHASE, LIST_WRITTEN_PHASE, listHoldState } from "../src/list-hold.ts";

const D = "2026-11-02";
const openAt = z("14:30:00");

test("finding 1: the list written but its hold not cleared: the Armed clause names no first entry; before the list, and once cleared, it does", () => {
  const marked = { openAt, phases: { [LIST_TIME_MARK_PHASE]: `${z("14:45:01").toISOString()}|WAA`, [LIST_HOLD_PHASE]: z("14:00:00").toISOString() } };
  assert.equal(firstEntryClause(marked, 10, 15), null);
  assert.equal(firstEntryClause({ openAt, phases: { [LIST_HOLD_PHASE]: z("14:00:00").toISOString() } }, 10, 15), "first entry 8:45 AM CT, after the live list");
  const cleared = { openAt, phases: { [LIST_TIME_MARK_PHASE]: `${z("14:45:01").toISOString()}|WAA`, [LIST_WRITTEN_PHASE]: z("14:45:02").toISOString() } };
  assert.equal(firstEntryClause(cleared, 10, 15), "first entry 8:45 AM CT, after the live list");
});

test("finding 2: after Michael's stop ended today's window early, the hold's words name `load afternoon` again until 1:30 PM CT", async () => {
  const r = rig<FakeBroker, MemoryStore>({ liveList: ["BBB"], liveListTime: 15, loadAfternoon: true });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("14:15:00");
  await settle();
  const day0 = (await r.store.getDay(D))!;
  const phases = { ...day0.phases, loadAfternoon: z("16:40:00").toISOString(), loadAfternoonEndedEarly: z("16:50:00").toISOString() };
  const day = { ...day0, phases };
  const c = r.worker as unknown as { commands: { listChances: (d: DayRecord, now: Date) => Promise<{ list: string | null; afternoon: string | null; afternoonAgain?: boolean }> } };
  assert.deepEqual(await c.commands.listChances(day, z("16:57:00")), { list: null, afternoon: "1:30 PM CT", afternoonAgain: true });
  assert.deepEqual(await c.commands.listChances(day, z("19:31:00")), { list: null, afternoon: null, afternoonAgain: false }, "not after 1:30 PM CT");
  const once = { ...day0, phases: { ...day0.phases, loadAfternoon: z("16:40:00").toISOString() } };
  // Michael's decision 1 of 2026-12-14 (wording only): while that window still runs, a `stop` or `flatten` during it lets another start, so
  // that route is named (windowRunning); `afternoon` stays null (`go`'s refusal and the start-up check read it). Once it has ended: none.
  assert.deepEqual(await c.commands.listChances(once, z("16:57:00")), { list: null, afternoon: null, afternoonAgain: false, windowRunning: "1:30 PM CT" }, "a window running, not ended early: only the stop route");
  assert.deepEqual(await c.commands.listChances(once, z("17:15:00")), { list: null, afternoon: null, afternoonAgain: false }, "a window ended, not early: none");
  const held = { phases: { [LIST_HOLD_PHASE]: z("14:00:00").toISOString(), listTime: `${z("14:45:05").toISOString()}|none|0` } as Record<string, string> };
  const s = listHoldState(held, { listModeOn: true, listClock: "8:45 AM CT", listAt: z("14:45:00"), now: z("16:57:00"), chances: { list: null, afternoon: "1:30 PM CT", afternoonAgain: true } });
  assert.match(s?.until ?? "", /^for the rest of today, unless another afternoon load window writes one \(`load afternoon` again, since your own `stop` or `flatten` ended today's window early: at a mid-day pause, or after your own `stop`, while the account is flat and no close-out of that window is still running, until 1:30 PM CT\)$/, JSON.stringify(s));
});
