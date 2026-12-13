// THE PAUSE LISTS FROM EACH PAUSE WINDOW (piece 5 of builds/c2-proposal-2026-12-13-screen-after-open-revised.md, sections 4.3 and 6;
// Michael's answers of 2026-12-13, 12 in particular: "A go after an empty pause list is refused, with a Discord line saying why"). Paper
// trading only. Research input for a human decision, never an instruction to act.
//
// Only with the after-open list on (LIVE_LIST_TIME, shipped "off": then today's daily-bar re-screen at each pause runs unchanged), on a
// normal day. Load days and the afternoon load window are untouched (piece 7 waits for Michael's reading R1).
//  - The window: the last RESCREEN_WINDOW_MINUTES (the preset's window, 15 conservative, 10 aggressive) before each pause, read by the same
//    snapshot rounds as the morning (after-open.ts OpenWatch, one per pause), on the same watch set, while trading goes on. The last read is
//    due 15 s before the pause and none starts later than 10 s before it (the close-out's quiet period, as the shadow watch of piece 1).
//  - The hold: the "list pending" hold is written again for the pause (list-hold.ts, its own pair of day phases), once the pause's close-out
//    has finished flat and before the flat mark lets `go` in.
//  - The list: at the pause, from the window's reads in memory (no read at the pause), by the morning's rule with the window's start price as
//    the reference (wouldBeList, kind "pause"); written, switched in by today's re-screen steps, then the hold cleared and the list posted.
//  - No list (none qualify, or it cannot be built): the hold stays, the stream ends (the day record's list emptied), and `go` is refused for
//    that pause (answer 12) with a line saying why. This replaces today's "a failed re-screen keeps the current list" in this mode.
import { WATCH_PASS_SLACK_MS, WATCH_PAUSE_GAP_MS, type Preset } from "./shadow-watch.ts";

// The window's last read is due this long before the pause (piece 1's pause windows: 15 s; none starts later than 10 s before it).
export const PAUSE_LIST_LAST_READ_BEFORE_MS = WATCH_PAUSE_GAP_MS + WATCH_PASS_SLACK_MS;

export interface PauseWindow {
  pauseMs: number;
  startMs: number; // the window's first read, and its reference prices
  listAtMs: number; // the window's last read: the list needs a good read at or after it
}

export function pauseWindow(pauseAt: Date, preset: Pick<Preset, "windowMinutes">): PauseWindow {
  const pauseMs = pauseAt.getTime();
  return { pauseMs, startMs: pauseMs - preset.windowMinutes * 60_000, listAtMs: pauseMs - PAUSE_LIST_LAST_READ_BEFORE_MS };
}

// Point (d), builder's design for Michael to confirm (the same design proposed for the 8:45 step): the pause list's own "written" mark, a day
// phase written right before the list itself, holding the list. A later try (after a restart, or after a step that failed once the mark
// was written) finishes that list (writes it if needed, switches it in, clears the hold, posts it) and never builds another, so a restart
// cannot replace a written list or lose its turned names (the stored turn-down state is put back for it).
export const pauseListMarkPhase = (n: 1 | 2): string => `pauseList${n}`;
export function pauseListMarkValue(at: Date, list: readonly string[]): string {
  return `${at.toISOString()}|${list.join(",")}`;
}
export function pauseListMarked(day: { phases: Record<string, string> } | null | undefined, n: 1 | 2): string[] | null {
  const v = day?.phases?.[pauseListMarkPhase(n)];
  if (typeof v !== "string") return null;
  const i = v.indexOf("|");
  if (i < 0) return null;
  const parts = v.slice(i + 1).split(",");
  const list = parts.filter((s) => /^[A-Z][A-Z0-9.]{0,9}$/.test(s));
  return list.length > 0 && list.length === parts.length ? list : null;
}

// The reply to a `go` refused after an empty or failed pause list (answer 12), from the pause's stored outcome (rescreen.ts): "none" (no name
// qualified) or "nolist" (it could not be built, or was not switched in). Null for any other outcome, so `go` works as today.
export function goRefusedForNoList(outcome: string | undefined | null): string | null {
  const v = String(outcome ?? "");
  if (v.startsWith("none|")) return "no names qualified for this session's live list, so there is no list and nothing can be entered. The pause stays on";
  if (v.startsWith("nolist|")) {
    const why = v.split("|").slice(2).join("|");
    return `this session's live list could not be built (${why}), so there is no list and nothing can be entered. The pause stays on`;
  }
  return null;
}
