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
import { MIDDAY2_PHASE } from "./midday.ts";
import { rescreenPhase } from "./rescreen.ts";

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

// The list step's outcome in words (round 5, group 2 B1 and B3 of round 4): the 8:15 step's own outcomes (an empty watch set, or no watch set
// after 3 failed reads) say so, never as if the list time had passed; the list time's own say what happened at it. Wording only.
export const EMPTY_WATCH_SET_DETAIL = "the watch set is empty";
export const NO_WATCH_SET_PREFIX = "no watch set: ";
// Michael's decision 1 of 2026-12-14 (wording only; group 2 round 1 note 1, the sibling of item H): `built`, the step's mark is there (the
// list was built and marked before its write), so a "failed" outcome says the list could not be put in force, as the alert does.
export function listStepWords(out: { outcome: "none" | "failed"; detail: string }, listClock: string, built = false): string {
  if (out.outcome === "failed" && built && !out.detail.startsWith(NO_WATCH_SET_PREFIX)) return `today's live list was built at ${listClock} but could not be put in force${out.detail ? ` (${out.detail.slice(0, 100)})` : ""}`;
  if (out.outcome === "none") return out.detail === EMPTY_WATCH_SET_DETAIL ? `today's watch set is empty (no name passed the 8:15 filter) and there is no live list at ${listClock}` : `no names qualified for the live list at ${listClock}`;
  if (out.detail.startsWith(NO_WATCH_SET_PREFIX)) return `there is no watch set today (the 8:15 read failed: ${out.detail.slice(NO_WATCH_SET_PREFIX.length, NO_WATCH_SET_PREFIX.length + 100)}) and no live list at ${listClock}`;
  return `the live list could not be built at ${listClock}${out.detail ? ` (${out.detail.slice(0, 100)})` : ""}`;
}

// What can still write a list today (round 5, group 2 B3): the next pause list still to come (its words, with its clock time), and the last
// time `load afternoon` is accepted, each null when none is left. Read by the caller (commands.ts); never guessed here.
// `heldEnded` (piece 5): the list at the second pause's time (answer 4) will not come, since the mid-day pause ended before it was written.
// `afternoonAgain` (piece 3, round 7): the window was started today and Michael's own `stop` or `flatten` ended it early, so `load afternoon`
// may start it again.
// Michael's decision 1 of 2026-12-14 (wording only): `noPauseLeft`, no mid-day pause is on now or still to come today (read from the pause
// records; only when they could be read), so `load afternoon`'s pause route is not named; `windowRunning`, an afternoon load window is running
// and was not ended early, with the time until which `load afternoon` is accepted: a `stop` or `flatten` during it lets another start. Words
// only: `afternoon`, which `go`'s refusal and the start-up check read, is unchanged by both.
export type ListChances = { list: string | null; afternoon: string | null; heldEnded?: boolean; afternoonAgain?: boolean; noPauseLeft?: boolean; windowRunning?: string | null };

// Fix (b) of piece 3 (Michael's answer 2 of 2026-12-13, evening: "resume and status must never say entries are on while the hold refuses
// them"): why the "list pending" hold refuses entries now, or will from Armed (the 8:15 step can end with no list before the hold is written),
// in words for `resume`, `go` and `status`, and until what (`until`, the end of the reply). Null when it does not refuse. "pending": the hold
// is on before the list time (the list is still to be built); "none" and "failed": the list step ended without a list; "unfinished": the hold
// is on at or after the list time with no list in force yet (the step is still running, or the hold could not be cleared). `listModeOn`:
// LIVE_LIST_TIME is on and the day is a normal day (the worker then writes the hold at Armed). The hold itself is read whatever the setting,
// as the gate reads it. `chances`: what can still write a list (round 5: "until" names only what can still happen).
export type ListHoldKind = "pending" | "none" | "failed" | "unfinished";
export function listHoldState(day: Pick<DayRecord, "phases"> | null | undefined, o: { listModeOn: boolean; listClock: string; listAt: Date | null; now: Date; chances?: ListChances }): { kind: ListHoldKind; words: string; until: string } | null {
  if (!day?.phases) return null;
  // Piece 5: the hold follows the latest session with a hold written (holdSession), so a pause's own list that cleared its session's hold is
  // never reported as the morning's outcome.
  const k = holdSession(day);
  if (k === 1 || k === 2) return pauseHoldState(day, k, o.chances);
  if (day.phases[LIST_WRITTEN_PHASE]) return null;
  const held = listHoldOn(day);
  if (!held && !o.listModeOn) return null;
  const out = listStepOutcome(day);
  const later = laterWords(o.chances);
  if (out?.outcome === "none" || out?.outcome === "failed") return { kind: out.outcome, words: listStepWords({ outcome: out.outcome, detail: out.detail }, o.listClock, Boolean(day.phases[LIST_TIME_MARK_PHASE])), until: later };
  if (!held) return null;
  if (out === null && o.listAt && o.now < o.listAt) return { kind: "pending", words: `the live list is built at ${o.listClock}`, until: "until then" };
  // Round 4, group 2 note: with the setting off no list step runs, so the words do not say it is running.
  const words = o.listModeOn ? "the live list is not in force yet (the list step is still running, or its hold could not be cleared)" : "the live list is not in force (its hold could not be cleared, and the list time is switched off)";
  return { kind: "unfinished", words, until: "until a written list clears it" };
}

// Piece 5: a pause session's hold (k 1: after the mid-day pause; k 2: after the second, or the list built at the second pause's time while
// the mid-day pause stays on, Michael's answer 4 of 2026-12-13, evening). Its outcome is that pause's (rescreen.ts, "outcome|time|detail").
// Null once its own list cleared it.
function pauseHoldState(day: Pick<DayRecord, "phases">, k: 1 | 2, chances: ListChances | undefined): { kind: ListHoldKind; words: string; until: string } | null {
  if (day.phases[writtenPhase(k)]) return null;
  const at = k === 1 ? "the mid-day pause" : day.phases[MIDDAY2_PHASE] ? "the second mid-day pause" : "the second pause's time";
  const v = String(day.phases[rescreenPhase(k)] ?? "");
  const [outcome, , ...rest] = v.split("|");
  const detail = rest.join("|").slice(0, 240); // long enough for the longest reason of a missing list (noStartPricesWhy); 100 cut its cause off
  if (outcome === "none") return { kind: "none", words: `no names qualified for the live list at ${at}`, until: laterWords(chances) };
  if (outcome === "nolist") return { kind: "failed", words: `the live list could not be built at ${at}${detail ? ` (${detail})` : ""}`, until: laterWords(chances) };
  if (outcome === "skipped") return { kind: "failed", words: `there is no live list for the session after ${at} (the pause ended before it was built)`, until: laterWords(chances) };
  if (!outcome && k === 2 && !day.phases[MIDDAY2_PHASE] && chances?.heldEnded) return { kind: "failed", words: "there is no live list for the session after the second pause's time (the mid-day pause ended before it was built)", until: laterWords(chances) };
  if (!outcome) return { kind: "unfinished", words: `the live list for the session after ${at} is not built yet`, until: "until it is written and posted in trading" };
  return { kind: "unfinished", words: `the live list for the session after ${at} is not in force yet (its hold could not be cleared)`, until: "until a written list clears it" };
}

// "until" for a hold with no list coming from the list step: the next pause list if one is still to come, otherwise the rest of today; and
// `load afternoon` while it is still accepted.
function laterWords(c: ListChances | undefined): string {
  // Round 6 (group 2 finding 2 of round 5): `load afternoon` named with its conditions, never as if it were accepted now.
  // Decision 1 of 2026-12-14 (wording only): the again words add that no close-out of the earlier window may still be running (piece 3 group
  // 2 round 8 note: `load afternoon` is refused while it runs, though the account is flat); a running window names the `stop` route that ends
  // it early (piece 3 group 2 rounds 7 and 8 note); with no mid-day pause on or still to come, only the `stop` route is named (piece 5 group
  // 2 round 5 note).
  const window = !c?.afternoon
    ? c?.windowRunning
      ? `you end this afternoon load window early with your own \`stop\` or \`flatten\` and another window writes one (\`load afternoon\` again, while the account is flat and no close-out of this window is still running, until ${c.windowRunning})`
      : null
    : c.afternoonAgain
      ? // Round 8 (group 2 round 7 finding 1): the routes as conditions, never as if accepted now (after `go` it needs a fresh `stop`).
        `another afternoon load window writes one (\`load afternoon\` again, since your own \`stop\` or \`flatten\` ended today's window early: at a mid-day pause, or after your own \`stop\`, while the account is flat and no close-out of that window is still running, until ${c.afternoon})`
      : c.noPauseLeft
        ? `an afternoon load window writes one (\`load afternoon\` after your own \`stop\` or \`flatten\`, once the account is flat, until ${c.afternoon})`
        : `an afternoon load window writes one (\`load afternoon\` at a mid-day pause, or after your own \`stop\` once that pause's close-out is flat, until ${c.afternoon})`;
  if (c?.list) return window ? `until ${c.list} or ${window}` : `until ${c.list} writes a list`;
  return window ? `for the rest of today, unless ${window}` : "for the rest of today";
}
