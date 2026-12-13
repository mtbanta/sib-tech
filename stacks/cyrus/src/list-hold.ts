// THE "LIST PENDING" HOLD (piece 3 of builds/c2-proposal-2026-12-13-screen-after-open-revised.md, section 4.1 step 1, G2; Michael's answer 1 of
// 2026-12-13: "G2."). Paper trading only.
//
// With the after-open list switched on (LIVE_LIST_TIME not "off") on a normal day, the worker writes the hold to the day record at Armed, before
// the stream starts. While it is on, the order gate refuses every entry (gate.ts, LIST_PENDING). The gate reads the day record from the database
// for every entry and refuses when it cannot, so the hold fails closed and survives a restart. Only a written list clears it (the list at the
// list time, the re-screen's list at a pause, or the `load afternoon` list); Michael's `go`, `resume` and other commands do not.
//
// Stored as two day phases: LIST_HOLD_PHASE (when it was written) and LIST_WRITTEN_PHASE (when a written list cleared it, with what wrote it).
// The hold is on while the first is there and the second is not. With LIVE_LIST_TIME "off" (as shipped) neither is ever written, so nothing
// changes.
import type { DayRecord } from "./store.ts";

// The writer in plain words, for the alerts (round 1 note: no raw codes to Michael).
export const LIST_WRITER_WORDS: Readonly<Record<ListWriter, string>> = { list_time: "the list step at the list time", rescreen: "the pause re-screen", load_afternoon: "the afternoon load list" };
export const LIST_HOLD_PHASE = "listHold";
export const LIST_WRITTEN_PHASE = "listWritten";
export const LIST_PENDING = "the list for this session is not built yet (list pending)";

export function listHoldOn(day: Pick<DayRecord, "phases"> | null | undefined): boolean {
  if (!day || !day.phases) return false;
  return Boolean(day.phases[LIST_HOLD_PHASE]) && !day.phases[LIST_WRITTEN_PHASE];
}

// What cleared the hold, stored with the phase (for the run log and `status`).
export type ListWriter = "list_time" | "rescreen" | "load_afternoon";
export function listWrittenValue(at: Date, by: ListWriter, names: number): string {
  return `${at.toISOString()}|${by}|${names}`;
}
