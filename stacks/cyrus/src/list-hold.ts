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
import { LIST_TIME_PHASE } from "./after-open.ts";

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

// A LIST'S OWN "WRITTEN" MARK (Michael's answer 5 of 2026-12-13, evening: "Piece 5's point (d), finishing a written list after a restart instead of
// rebuilding it: accepted, for piece 3 too"). A day phase written right before the list itself, holding the list. A later try of the same step
// (after a restart, or after a try that failed once the mark was written) finishes that list (writes it if needed, switches it in, clears the
// hold, posts it) and never builds another. The 8:45 step's mark is LIST_TIME_MARK_PHASE; the pause lists use their own (pause-list.ts).
export const LIST_TIME_MARK_PHASE = "listTimeList";
const SYMBOL = /^[A-Z][A-Z0-9.]{0,9}$/;
export function listMarkValue(at: Date, list: readonly string[]): string {
  return `${at.toISOString()}|${list.join(",")}`;
}
// The marked list, or null when there is no mark or it cannot be read whole (then the step goes on as if unmarked; a list that cannot be read
// is never half used).
export function listMarked(day: { phases: Record<string, string> } | null | undefined, phase: string): string[] | null {
  const v = day?.phases?.[phase];
  if (typeof v !== "string") return null;
  const i = v.indexOf("|");
  if (i < 0) return null;
  const parts = v.slice(i + 1).split(",");
  const list = parts.filter((s) => SYMBOL.test(s));
  return list.length > 0 && list.length === parts.length ? list : null;
}

// The list step's stored outcome (after-open.ts LIST_TIME_PHASE, "time|outcome|detail"), or null before it has one.
export function listStepOutcome(day: Pick<DayRecord, "phases"> | null | undefined): { outcome: "done" | "none" | "failed"; detail: string } | null {
  const v = day?.phases?.[LIST_TIME_PHASE];
  if (typeof v !== "string") return null;
  const [, outcome, ...rest] = v.split("|");
  return outcome === "done" || outcome === "none" || outcome === "failed" ? { outcome, detail: rest.join("|") } : null;
}

// Fix (b) of piece 3 (Michael's answer 2 of 2026-12-13, evening: "resume and status must never say entries are on while the hold refuses
// them"): why the "list pending" hold refuses entries now, or will from Armed (the 8:15 step can end with no list before the hold is written),
// in words for `resume`, `go` and `status`. Null when it does not refuse. "pending": the hold is on before the list time (the list is still to
// be built); "none" and "failed": the list step ended without a list; "unfinished": the hold is on at or after the list time with no list in
// force yet (the step is still running, or the hold could not be cleared). `listModeOn`: LIVE_LIST_TIME is on and the day is a normal day (the
// worker then writes the hold at Armed). The hold itself is read whatever the setting, as the gate reads it.
export type ListHoldKind = "pending" | "none" | "failed" | "unfinished";
export function listHoldState(day: Pick<DayRecord, "phases"> | null | undefined, o: { listModeOn: boolean; listClock: string; listAt: Date | null; now: Date }): { kind: ListHoldKind; words: string } | null {
  if (!day?.phases || day.phases[LIST_WRITTEN_PHASE]) return null;
  const held = listHoldOn(day);
  if (!held && !o.listModeOn) return null;
  const out = listStepOutcome(day);
  if (out?.outcome === "none") return { kind: "none", words: `no names qualified for the live list at ${o.listClock}` };
  if (out?.outcome === "failed") return { kind: "failed", words: `the live list could not be built at ${o.listClock}${out.detail ? ` (${out.detail.slice(0, 100)})` : ""}` };
  if (!held) return null;
  if (out === null && o.listAt && o.now < o.listAt) return { kind: "pending", words: `the live list is built at ${o.listClock}` };
  return { kind: "unfinished", words: "the live list is not in force yet (the list step is still running, or its hold could not be cleared)" };
}
// The end of a reply after those words: until what the hold stays.
export function listHoldUntil(kind: ListHoldKind): string {
  return kind === "unfinished" ? "until a written list clears it" : kind === "pending" ? "until then" : "until a pause's re-screen writes a list";
}
