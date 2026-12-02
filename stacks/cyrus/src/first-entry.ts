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
import type { DayRecord } from "./store.ts";
import { addMinutes, centralClock } from "./time.ts";

// The minutes after the open before which no entry is sent on this day. Never below the gate's floor; the floor itself when no setting
// is given (a caller that does not pass one keeps the old rule) or on a load day.
export function firstEntryMinutes(day: Pick<DayRecord, "phases"> | null | undefined, setting: number | undefined): number {
  if (setting === undefined || !Number.isFinite(setting) || isLoadDay(day)) return MIN_MINUTES_AFTER_OPEN;
  return Math.max(MIN_MINUTES_AFTER_OPEN, setting);
}

// "8:40 AM" on a normal day with the setting given; null on a load day, without the setting or without an open time (the lines then say
// nothing about it).
export function firstEntryClock(day: Pick<DayRecord, "phases" | "openAt"> | null | undefined, setting: number | undefined): string | null {
  if (!day?.openAt || setting === undefined || isLoadDay(day)) return null;
  return centralClock(addMinutes(day.openAt, firstEntryMinutes(day, setting)));
}
