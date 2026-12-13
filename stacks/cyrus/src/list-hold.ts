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

// Piece 5 (section 4.3): the hold is written again at each pause, so each session has its own pair of day phases: the morning's (as above),
// then "listHold1"/"listWritten1" for the first pause and "listHold2"/"listWritten2" for the second. The session that counts is the latest
// with a hold written; the hold is on while that session's list has not cleared it. With only the morning's written (and always with the
// after-open list off, when none is written), this is exactly the morning's rule.
export type HoldSession = 0 | 1 | 2;
export const holdPhase = (k: HoldSession): string => (k === 0 ? LIST_HOLD_PHASE : `${LIST_HOLD_PHASE}${k}`);
export const writtenPhase = (k: HoldSession): string => (k === 0 ? LIST_WRITTEN_PHASE : `${LIST_WRITTEN_PHASE}${k}`);
export function holdSession(day: Pick<DayRecord, "phases"> | null | undefined): HoldSession | null {
  if (!day || !day.phases) return null;
  for (const k of [2, 1, 0] as const) if (day.phases[holdPhase(k)]) return k;
  return null;
}

export function listHoldOn(day: Pick<DayRecord, "phases"> | null | undefined): boolean {
  const k = holdSession(day);
  return k !== null && !day!.phases[writtenPhase(k)];
}

// What cleared the hold, stored with the phase (for the run log and `status`).
export type ListWriter = "list_time" | "rescreen" | "load_afternoon";
export function listWrittenValue(at: Date, by: ListWriter, names: number): string {
  return `${at.toISOString()}|${by}|${names}`;
}
