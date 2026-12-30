// THE PAUSE LISTS FROM EACH PAUSE WINDOW (piece 5 of builds/c2-proposal-2026-12-13-screen-after-open-revised.md, sections 4.3 and 6;
// Michael's answers of 2026-12-13, 12 in particular: "A go after an empty pause list is refused, with a Discord line saying why"). Paper
// trading only. Research input for a human decision, never an instruction to act.
//
// Only with the after-open list on (LIVE_LIST_TIME, shipped "off": then today's daily-bar re-screen at each pause runs unchanged), on a
// normal day. Load days and the afternoon load window are untouched (piece 7 waits for Michael's reading R1).
//  - The window: the last RESCREEN_WINDOW_MINUTES (the preset's window, 15 conservative, 10 aggressive) before each pause, read by the same
//    snapshot rounds as the morning (after-open.ts OpenWatch, one per pause), on the same watch set, while trading goes on. The last read is
//    due 30 s before the pause and none starts later than 25 s before it, so a round reaches its own 15 s limit no later than the
//    close-out's 10 s quiet time begins (Michael's item 2 of 2026-12-14, after the 12:30 review; the same as the shadow watch's pause windows).
//  - The hold: the "list pending" hold is written again for the pause (list-hold.ts, its own pair of day phases), once the pause's close-out
//    has finished flat and before the flat mark lets `go` in.
//  - The list: at the pause, from the window's reads in memory (no read at the pause), by the morning's rule with the window's start price as
//    the reference (wouldBeList, kind "pause"); written, switched in by today's re-screen steps, then the hold cleared and the list posted.
//  - No list (none qualify, or it cannot be built): the hold stays, the stream ends (the day record's list emptied), and `go` is refused for
//    that pause (answer 12) with a line saying why. This replaces today's "a failed re-screen keeps the current list" in this mode.
import { WATCH_PASS_SLACK_MS, WATCH_PAUSE_GAP_MS, type Preset } from "./shadow-watch.ts";
import { holdPhase, holdSession, listMarkValue, listMarked, writtenPhase } from "./list-hold.ts";
import { MIDDAY2_PHASE, type MiddayPause } from "./midday.ts";
import { centralClock, centralTime } from "./time.ts";
import type { FailedRead } from "./after-open.ts";
import { rescreenPhase, rescreenValue } from "./rescreen.ts";

// Round 5 (group 2 round 4 B1; wording only): a deploy that ends pause n before that pause's list step has an outcome or a written list. The
// next pass's list step then finds the pause off and records "skipped" ("trading resumed before it could run"; worker.ts rescreenStep, which
// also writes the session's hold if its write at the flat mark failed), so no list comes for this session, marked or not. The deploy line
// therefore reads the hold as that step will leave it (the words `status` gives right after it), never "not built yet ... until it is
// written". A view for the words only: nothing is written, and the day is returned unchanged when the list step already has an outcome
// or the session's list is written.
export function resumedBeforeListView<D extends { phases: Record<string, string> }>(day: D, n: 1 | 2, now: Date): D {
  if (day.phases[rescreenPhase(n)] || day.phases[writtenPhase(n)]) return day;
  return { ...day, phases: { ...day.phases, [holdPhase(n)]: day.phases[holdPhase(n)] ?? now.toISOString(), [rescreenPhase(n)]: rescreenValue("skipped", now, "trading resumed before it could run") } };
}

// The window's last read is due this long before the pause (30 s; none starts later than 25 s before it, as the shadow watch's windows).
export const PAUSE_LIST_LAST_READ_BEFORE_MS = WATCH_PAUSE_GAP_MS + WATCH_PASS_SLACK_MS;

// P1 (Michael's approval of 2026-12-21, evening: "P1 uses the last good price read only if it is at most 20 seconds old (not 30)", "no retry, no extra
// requests"): when only the window's latest read failed, the list is built from the reads up to the last good one, if that one started at most this
// long before the list time (the window's last read is due then). The window ends at that read; every other check is unchanged.
// The same when that read never started (Michael, 2026-12-22, evening: "a last price read that never starts is handled like one that fails").
// The after-open list uses the same 20 seconds, to its own list time (Michael, 2026-12-22, evening: "as P1 does at the pauses").
export const PAUSE_LAST_GOOD_WITHIN_MS = 20_000;
const FAIL_WORDS: Readonly<Record<string, string>> = { timeout: "no answer in time", "time limit": "it took too long", busy: "cut short by a sale", error: "an error" };
export function lastReadFailedLine(f: FailedRead): string {
  if (f.neverStarted) return `Built from price reads up to ${centralTime(new Date(f.lastGoodAt))} CT: the last read, due at ${centralTime(new Date(f.at))} CT, could not start.`;
  return `Built from price reads up to ${centralTime(new Date(f.lastGoodAt))} CT: the last read, at ${centralTime(new Date(f.at))} CT, failed (${FAIL_WORDS[f.cause] ?? f.cause}).`;
}

// Why a window's first read (its start prices) is missing, for the missing-list alert, its stored reason and the refusals that repeat it (Michael's
// item 2 of 2026-12-30, entry 245: "when a late `go` or a pause still on is the cause, it says so instead of blaming "a restart or a late
// start". Any other cause keeps a true reason."). Words only: whether there is a list is decided before this. In order: the read was made
// and failed; the first pause was on without its list in place then (firstListLate; before a restart, which then lost nothing that mattered);
// this worker started after it was due; anything else that holds a read back (the watch's "not now", a slow database, a late pass).
export function noStartPricesWhy(o: { dueMs: number; failedAtMs: number | null; workerStartedMs: number; heldByPause: boolean; goAt: Date | null }): string {
  const due = `${centralTime(new Date(o.dueMs))} CT`;
  if (o.failedAtMs !== null) return `it was tried at ${centralTime(new Date(o.failedAtMs))} CT and failed`;
  if (o.heldByPause) return `the mid-day pause was still on at ${due} without its own list${o.goAt ? `; \`go\` came at ${centralTime(o.goAt)} CT` : ""}`;
  if (o.workerStartedMs > o.dueMs) return `the worker restarted at ${centralTime(new Date(o.workerStartedMs))} CT, after the first read was due at ${due}`;
  return `a sale, a nearby close-out, a slow database or a late worker held the first read back at ${due}`;
}

// The first pause was on at `dueMs` and its own list had no outcome yet (nor a written mark), from the stored records, so a restart does not
// lose it. Words only (noStartPricesWhy). `p1` undefined: the pause record could not be read, so the day record decides alone.
export function firstListLate(day: { phases: Record<string, string> }, p1: MiddayPause | null | undefined, dueMs: number): boolean {
  const times = [String(day.phases[rescreenPhase(1)] ?? "").split("|")[1], String(day.phases[writtenPhase(1)] ?? "").split("|")[0]].map((x) => Date.parse(x ?? "")).filter((x) => Number.isFinite(x));
  if (times.some((x) => x <= dueMs)) return false;
  if (p1 === undefined) return true;
  return Boolean(p1?.since) && Date.parse(p1!.since!) <= dueMs && (p1!.on || (p1!.resumedAt !== null && Date.parse(p1!.resumedAt) > dueMs));
}

export interface PauseWindow {
  pauseMs: number;
  startMs: number; // the window's first read, and its reference prices
  listAtMs: number; // the window's last read: the list needs a good read at or after it
}

export function pauseWindow(pauseAt: Date, preset: Pick<Preset, "windowMinutes">): PauseWindow {
  const pauseMs = pauseAt.getTime();
  return { pauseMs, startMs: pauseMs - preset.windowMinutes * 60_000, listAtMs: pauseMs - PAUSE_LIST_LAST_READ_BEFORE_MS };
}

// Point (d), accepted by Michael (answer 5 of 2026-12-13, evening: "Piece 5's point (d), finishing a written list after a restart instead of
// rebuilding it: accepted, for piece 3 too"): the pause list's own "written" mark, a day phase written right before the list itself, holding
// the list (the shared helpers in list-hold.ts, as the 8:45 step's). A later try (after a restart, or after a step that failed once the mark
// was written) finishes that list (writes it if needed, switches it in, clears the hold, posts it) and never builds another, so a restart
// cannot replace a written list or lose its turned names (the stored turn-down state is put back for it).
export const pauseListMarkPhase = (n: 1 | 2): string => `pauseList${n}`;
export function pauseListMarkValue(at: Date, list: readonly string[]): string {
  return listMarkValue(at, list);
}
export function pauseListMarked(day: { phases: Record<string, string> } | null | undefined, n: 1 | 2): string[] | null {
  return listMarked(day, pauseListMarkPhase(n));
}

// Michael's answer 4 of 2026-12-13 (evening): "after an empty or failed 10:30 list, the 12:30 pause builds its own list, but it never ends the
// pause by itself: post the list and wait for my go, as every pause does today." The first pause then stays on (its `go` was refused), so the
// second pause's close-out never runs (it is recorded as skipped, as today); its window is still read, and at its time a list is built for
// the session after it while the first pause stays on. True when the first pause's list ended with no list.
export function firstListEmpty(day: { phases: Record<string, string> } | null | undefined): boolean {
  const v = String(day?.phases?.[rescreenPhase(1)] ?? "");
  return v.startsWith("none|") || v.startsWith("nolist|");
}

// The outcome a `go` for pause n reads: this pause's list, or, for a first pause still on after an empty or failed list, the list built at the
// second pause's time once it has an outcome (answer 4). Undefined while no list has an outcome yet.
export function goListOutcome(day: { phases: Record<string, string> }, n: 1 | 2): string | undefined {
  if (n === 1 && firstListEmpty(day) && day.phases[rescreenPhase(2)]) return day.phases[rescreenPhase(2)];
  return day.phases[rescreenPhase(n)];
}

// The reply to a `go` refused after an empty or failed pause list (answer 12), from the stored outcome (rescreen.ts): "none" (no name qualified)
// or "nolist" (it could not be built, or was not switched in). Null for any other outcome, so `go` works as today. `later`: the second pause's
// clock time when a list is still to be tried then (answer 4). `afternoon`: the time until which `load afternoon` is accepted now (round 2,
// group 2 B2 of round 1: never leave out a way out that exists), or null.
export function goRefusedForNoList(outcome: string | undefined | null, o: { later?: string | null; afternoon?: string | null } = {}): string | null {
  const v = String(outcome ?? "");
  const next = o.later ? `. A new list is tried at ${o.later} from the minutes before it and posted in trading; send \`go\` once it is posted` : "";
  const window = o.afternoon ? `. Or send \`load afternoon\` before ${o.afternoon}: an afternoon load window builds its own list` : "";
  if (v.startsWith("none|")) return `no names qualified for this session's live list, so there is no list and nothing can be entered. The pause stays on${next}${window}`;
  if (v.startsWith("nolist|")) {
    const why = v.split("|").slice(2).join("|");
    return `this session's live list could not be built (${why}), so there is no list and nothing can be entered. The pause stays on${next}${window}`;
  }
  return null;
}

// Answer 4's held case: the first pause still waiting, after an empty or failed first list, for the list at the second pause's time. Never
// once an afternoon load window has started (then no list is built at the second pause's time: the window's own screen decides) or once
// session 1 has a written list (the window's list cleared its hold), nor once the second pause's close-out has run (round 2, group 1 and
// group 2 B1 of round 1). The worker (rescreenStep), `go` and `listChances` all read this one check.
export function heldForSecondTime(d: { phases: Record<string, string> }, o: { afternoonStarted: boolean }): boolean {
  return !o.afternoonStarted && firstListEmpty(d) && !d.phases[writtenPhase(1)] && !d.phases[MIDDAY2_PHASE];
}

// Michael's item 1 of 2026-12-30 (entry 245): "The 12:20 price reads for the 12:30 list also run while the first pause has its list and is
// waiting for my `go`." True when the first pause is flat and a `go` would not be refused for its list (goRefusalWhy, the rule `go` itself
// reads, so the two never disagree). An empty or failed first list is answer 4's case (heldForSecondTime). Read only by the second window's
// price reads (worker.ts pauseWindowPass); it ends no pause and builds no list.
export function firstPauseWaitsForGo(d: { phases: Record<string, string> }, o: { now: Date; at2: Date | null; flat: boolean }): boolean {
  return o.flat && goRefusalWhy(d, { n: 1, now: o.now, at2: o.at2, lastAt: null, afternoonStarted: false, afternoon: null }) === null;
}

// Why a `go` for pause n would be refused now in pause-list mode (answers 4 and 12), or null when it would be accepted. One function for the
// `go` command and the worker's lines that offer `go` (round 2, group 2 B1 and B3 of round 1), so they never disagree.
// - Never refused once this session's list is written and its hold cleared, by any writer (the pause list, or an afternoon load window's
//   list) (B1).
// - Answer 4's held case (a first pause still on after an empty or failed list, waiting for the list at the second pause's time) never applies
//   once an afternoon load window has started: then no list is built at the second pause's time (the window's own screen decides).
type GoRefusalInput = { n: 1 | 2; now: Date; at2: Date | null; lastAt: Date | null; afternoonStarted: boolean; afternoon: string | null };
export function pauseGoRefusal(d: { phases: Record<string, string> }, o: GoRefusalInput): string | null {
  return goRefusalWhy(d, o)?.line ?? null;
}

// Michael's decision 2 of 2026-12-13 (night): "a mid-day deploy after an empty or failed pause list keeps the pause on, consistent with my
// answer 4 (a go is refused then, so a deploy must not end the pause either)". The `go` refusal above when, and only when, it comes from an
// empty or failed pause list: this pause's own list (or answer 4's list at the second pause's time) ended "none" or "nolist", or answer 4's
// held wait after an empty or failed first list (before the second pause's time, after it while that list is not written yet, and after
// the last entry). Null otherwise, including a pause whose list is simply not written yet with no empty or failed list (as `go` it is
// refused "isn't ready yet", but that is not "after an empty or failed pause list": a deploy there resumes as before; a reading for
// Michael under his rule of 2026-11-03). The worker's start-up reads this, so a deploy and `go` never disagree in these states.
export function pauseNoListRefusal(d: { phases: Record<string, string> }, o: GoRefusalInput): string | null {
  const why = goRefusalWhy(d, o);
  return why?.noList ? why.line : null;
}

function goRefusalWhy(d: { phases: Record<string, string> }, o: GoRefusalInput): { line: string; noList: boolean } | null {
  const held = heldForSecondTime(d, { afternoonStarted: o.afternoonStarted }) && o.n === 1 && o.at2 !== null;
  if (held && !d.phases[rescreenPhase(2)] && !d.phases[writtenPhase(2)]) {
    // Answer 4's held case: the first list ended empty or failed (firstListEmpty), so every refusal here is "after an empty or failed list".
    if (o.now < o.at2!) return noListLine(goRefusedForNoList(d.phases[rescreenPhase(1)], { later: centralClock(o.at2!), afternoon: o.afternoon }));
    if (o.lastAt && o.now >= o.lastAt) return noListLine(goRefusedForNoList(d.phases[rescreenPhase(1)], { afternoon: o.afternoon }));
    return { line: goRefusedListNotReady(1, true), noList: true };
  }
  // A list written and its hold cleared whose outcome could not be recorded counts as ready (never "not ready" for ever), but only a list
  // of this session's own (a pause list, or an afternoon load window's), never the morning list's late clear (round 2, group 1 B2).
  // The session whose list counts: answer 4's held list (session 2) while held; after an afternoon load window, the newest held session (the
  // window's list clears the newest hold, which after answer 4's 12:30 list is session 2: round 3, group 1 R2-B1 of round 2); else pause n's.
  const newest = holdSession(d);
  const s: 1 | 2 = held ? 2 : o.afternoonStarted && newest !== null && newest >= 1 ? (newest as 1 | 2) : o.n;
  const w = String(d.phases[writtenPhase(s)] ?? "");
  if (w && w.split("|")[1] !== "list_time") return null;
  const outcome = o.afternoonStarted ? d.phases[rescreenPhase(s)] : goListOutcome(d, o.n);
  const noList = goRefusedForNoList(outcome, { afternoon: o.afternoon });
  if (noList) return { line: noList, noList: true };
  return outcome ? null : { line: goRefusedListNotReady(o.n), noList: false };
}

// firstListEmpty guarantees a "none" or "nolist" outcome, so the line is never null in the held case; a null would mean the refusal is gone.
function noListLine(line: string | null): { line: string; noList: boolean } | null {
  return line === null ? null : { line, noList: true };
}

// The time heldLine names: the automatic-resume time (resumeUntil) while it is still ahead, else null (a held list posted at or after it,
// for example on a restart's later try, names only `go`). Words only.
export function heldDeployUntil(now: Date, resumeUntil: Date | null): string | null {
  return resumeUntil && now < resumeUntil ? centralClock(resumeUntil) : null;
}

// The flat-mark lines' "Next:" sentence (the morning line and the session 2 line), when no stop, loss stop or `hold` decides it and the
// automatic-resume time is still ahead. With pause lists off, word for word today's sentence. Michael's decision 1 of 2026-12-14 (wording
// only; group 2 round 4 note of piece 5): with pause lists on the line is posted before this pause's list exists, so it says what each outcome
// does: `go` once the list is posted; a deploy before `until` ends the pause, unless `hold` is sent or the list ends empty or cannot be built
// (decision 2 of 2026-12-13, night: then a deploy keeps the pause on, as `go` is refused); a deploy before the list is in force ends the pause
// with no list for this session (the reading confirmed by both groups in round 4: the list step then records "skipped").
export function flatNextLine(o: { until: string; last: string; sameEnd: boolean; pauseLists: boolean }): string {
  const tail = o.sameEnd ? ` (last entry ${o.last})` : `; from ${o.until} I stay paused unless you send \`go\` (last entry ${o.last})`;
  if (!o.pauseLists) return `Next: after a deploy before ${o.until} I resume on my own under today's limits, unless you send \`hold\`. Without a deploy, send \`go\` to resume${tail}.`;
  return `Next: this pause's own live list is built from the minutes before it; once it is posted in trading, send \`go\` to resume${tail}. A deploy before ${o.until} ends the pause on its own, unless you send \`hold\` or the list ends empty or cannot be built (then \`go\` is refused and a deploy keeps the pause on); a deploy before the list is in force ends the pause with no list for this session.`;
}

// The same, short, for the pause summary (Michael, 2026-12-23): the full sentence above, with what a deploy does, is in `help pause`.
// Michael's item 1e of 2026-12-29: with the time to send it by, `until`, the day's automatic-resume time (1:30 PM CT, or the last entry if
// earlier, as on a half day). A `go` after it still works until the last entry; `help pause` says so.
export function flatNextShort(o: { until: string; last: string; pauseLists: boolean }): string {
  return `send \`go\` ${o.pauseLists ? "once the list posts" : "to resume"} (by ${o.until}); last entry ${o.last}`;
}

// Answer 4: the list built at the second pause's time while the first pause is still on never ends the pause by itself.
// Michael's decision 1 of 2026-12-14 (wording only; group 2 round 4 note of piece 5): a mid-day deploy before the automatic-resume time also
// ends the pause on this list (the start-up's "resume", unless `hold` is set), so the line names it while that time is still ahead (`until`,
// the clock time; null once it has passed, when only `go` can).
export function heldLine(until: string | null): string {
  return until
    ? `The mid-day pause is still on: trading starts on this list when you send \`go\`, or after a mid-day deploy before ${until} (unless \`hold\` is set or a stop is on).`
    : "The mid-day pause is still on: trading starts on this list only when you send `go`.";
}

// Answer 4: "A go sent before a pause list is written is refused, with a Discord line saying the list isn't ready yet."
// `held`: the list built at the second pause's time while the mid-day pause stays on (answer 4), not built yet.
// Michael's decision 1 of 2026-12-14 (wording only; group 2 round 4 note): "send `go` once the list is posted", never "again", since the same
// words are also used where no `go` was sent (the deploy line, the `hold` reply, the 1:30 note).
export function goRefusedListNotReady(n: 1 | 2, held = false): string {
  if (held) return "the live list built at the second pause's time isn't ready yet (it is built from the minutes before that time, and posted in trading). The pause stays on; send `go` once the list is posted";
  return `the live list for after ${n === 1 ? "the mid-day pause" : "the second mid-day pause"} isn't ready yet (it is built from the minutes before the pause once the close-out is flat, and posted in trading). The pause stays on; send \`go\` once the list is posted`;
}
