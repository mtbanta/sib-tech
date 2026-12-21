// The first entry time on a normal day (Michael's decision of 2026-12-02, option B of builds/c2-proposal-2026-12-02-slow-fill-stop.md, with
// his default of about 12:35 PM CT: "10 minutes after the open (8:40 AM CT on a regular day), counted from Alpaca's open like
// CLOSEOUT_MINUTES_BEFORE_CLOSE counts from the close"). On paper, entries sent in the first minutes after 8:35 sometimes filled in pieces
// over 10 to 174 s, and a bracket's stop does not work until its entry has completely filled; 58 of the 59 such fills in 12 normal days
// were sent before 8:40. A paper finding, to revisit with live data.
//
// The setting is FIRST_ENTRY_MINUTES_AFTER_OPEN (config.ts), fixed at deploy time and stored in `worker_started`. Load days keep the gate's
// old floor of 5 minutes (MIN_MINUTES_AFTER_OPEN): their load window starts at 8:45, and after the mid-day pause the morning is long past.
// The afternoon load window is after 10:30, so this never touches it either.
import { MIN_MINUTES_AFTER_OPEN } from "./limits.ts";
import { isLoadDay } from "./load-mode.ts";
import { LIST_TIME_MARK_PHASE, LIST_WRITTEN_PHASE, listHoldOn, listStepOutcome, listStepWords, writtenPhase } from "./list-hold.ts";
import { MIDDAY_PHASE } from "./midday.ts";
import type { DayRecord } from "./store.ts";
import { addMinutes, centralClock } from "./time.ts";

// The minutes after the open before which no entry is sent on this day. Never below the gate's floor; the floor itself when no setting
// is given (a caller that does not pass one keeps the old rule) or on a load day.
export function firstEntryMinutes(day: Pick<DayRecord, "phases"> | null | undefined, setting: number | undefined): number {
  if (setting === undefined || !Number.isFinite(setting) || isLoadDay(day)) return MIN_MINUTES_AFTER_OPEN;
  return Math.max(MIN_MINUTES_AFTER_OPEN, setting);
}

// The 9:00 split (Michael's approval of 2026-12-21, evening: "one entry every 3 s for the first minute. The position cap and the first-signal rule
// stay as they are."): how long an entry must still wait (ms; 0: none), for the minute that starts at the day's first entry time, counted from
// the last entry sent. A signal inside the gap is refused, not queued; the next signal after it, of any listed name, takes the slot. Off without the
// setting. The caller applies it on a normal day only (never a load day or the afternoon load window), as the position cap.
export const FIRST_ENTRIES_MINUTE_MS = 60_000;
export function firstEntriesGapLeftMs(day: Pick<DayRecord, "phases" | "openAt"> | null | undefined, o: { now: Date; firstEntryMinutes: number | undefined; gapSeconds: number | null | undefined; lastEntryMs: number | null }): number {
  if (!day?.openAt || typeof o.gapSeconds !== "number" || !(o.gapSeconds > 0) || o.lastEntryMs === null) return 0;
  const from = addMinutes(day.openAt, firstEntryMinutes(day, o.firstEntryMinutes)).getTime();
  const t = o.now.getTime();
  if (t < from || t >= from + FIRST_ENTRIES_MINUTE_MS) return 0;
  return Math.max(0, o.lastEntryMs + o.gapSeconds * 1_000 - t);
}

// "8:40 AM" on a normal day with the setting given; null on a load day, without the setting or without an open time (the lines then say
// nothing about it). Piece 3 (group 2 round 1, B5): with the after-open list on (`listMinutes`, LIVE_LIST_TIME), entries wait for the list, so a
// list time at or after the first entry time is named instead, "8:45 AM, after the live list" (the gate refuses until the list is in force).
export function firstEntryAt(day: Pick<DayRecord, "phases" | "openAt"> | null | undefined, setting: number | undefined, listMinutes?: number): { clock: string; afterList: boolean } | null {
  if (!day?.openAt || setting === undefined || isLoadDay(day)) return null;
  const m = firstEntryMinutes(day, setting);
  if (typeof listMinutes === "number" && Number.isFinite(listMinutes) && listMinutes >= m) return { clock: centralClock(addMinutes(day.openAt, listMinutes)), afterList: true };
  return { clock: centralClock(addMinutes(day.openAt, m)), afterList: false };
}
export function firstEntryClock(day: Pick<DayRecord, "phases" | "openAt"> | null | undefined, setting: number | undefined, listMinutes?: number): string | null {
  const f = firstEntryAt(day, setting, listMinutes);
  return f ? (f.afterList ? `${f.clock}, after the live list` : f.clock) : null;
}

// The first entry clause of the Armed and morning lines (round 5 of piece 3, group 2 B1 of round 4; wording only): "first entry 8:45 AM CT,
// after the live list", or, when the list step has already ended with no list (an empty or failed 8:15 watch set, or none at the list time),
// that there is no list, so no entries until the mid-day pause's re-screen writes a list. Null when the line names no first entry.
export function firstEntryClause(day: Pick<DayRecord, "phases" | "openAt"> | null | undefined, setting: number | undefined, listMinutes?: number): string | null {
  const f = firstEntryAt(day, setting, listMinutes);
  if (!f) return null;
  const out = f.afterList ? listStepOutcome(day) : null;
  if (out && out.outcome !== "done") {
    // Round 6 (group 2 finding 3 of round 5): the "no list" words only while no later list has cleared the hold and the mid-day pause (its
    // close-out, then its re-screen) is still to come; otherwise (a re-arm later in the day) the line names no first entry.
    if (day?.phases[LIST_WRITTEN_PHASE] || day?.phases[MIDDAY_PHASE]) return null;
    return `${listStepWords({ outcome: out.outcome, detail: out.detail }, f.clock, Boolean(day?.phases[LIST_TIME_MARK_PHASE]))}, so no entries until the mid-day pause's re-screen writes a list`;
  }
  // Round 7 (group 2 round 6 finding 1; Michael's decision 1 of 2026-12-13, night; wording only): the list step wrote its list (its mark is there) but the hold
  // was not cleared, so entries are still refused: the line names no first entry rather than "first entry 8:45 AM CT, after the live list".
  if (f.afterList && day?.phases[LIST_TIME_MARK_PHASE] && !day.phases[LIST_WRITTEN_PHASE] && listHoldOn(day)) return null;
  // Round 8 (group 2 round 7 finding 2; wording only): a list written by a later writer (a pause re-screen, an afternoon load window), not
  // the 8:45 step, cleared the hold, so the 8:45 list never came into force: a re-arm then names no first entry (as round 6's P5 after the
  // "none" or "failed" outcomes), never "first entry 8:45 AM CT, after the live list".
  const writer = listWriter(day?.phases[LIST_WRITTEN_PHASE]);
  // Piece 5 (merge of piece 3 round 8): each pause's own list (and a later writer) clears its own session's hold, so a written list of
  // session 1 or 2 is a later writer too.
  const later = Boolean(day?.phases[writtenPhase(1)] || day?.phases[writtenPhase(2)]);
  if (f.afterList && (later || writer === "rescreen" || writer === "load_afternoon")) return null;
  return `first entry ${f.afterList ? `${f.clock}, after the live list` : f.clock}`;
}

// The writer stored in a "list written" phase (listWrittenValue: "<time>|<writer>|<names>"), or null when there is none.
function listWriter(v: string | undefined): string | null {
  return v ? (v.split("|")[1] ?? "") : null;
}

// Michael's decision 1 of 2026-12-14 (wording only; group 2 round 4 note of piece 5): a list written by a later writer than the 8:45 step (a
// pause's own list, of session 1 or 2, or the morning hold cleared by a pause re-screen or an afternoon load window) has replaced the
// morning's, so `status` no longer says "Entries from 8:45 AM CT today, once the live list is built". The same test as firstEntryClause's
// round 8 rule. Words only.
export function laterListWritten(day: Pick<DayRecord, "phases"> | null | undefined): boolean {
  if (!day?.phases) return false;
  const writer = listWriter(day.phases[LIST_WRITTEN_PHASE]);
  return Boolean(day.phases[writtenPhase(1)] || day.phases[writtenPhase(2)]) || writer === "rescreen" || writer === "load_afternoon";
}
