// THE DAY'S BRACKET (Michael's answer 4 of 2026-11-30, word for word: "a new command, "bracket stop X% take Y%", set with the limits. ...
// The command accepts a stop from 1% to 2% and a take-profit from 1% to 20%, and refuses anything outside those ranges. It resets to the
// defaults each morning, and applies on normal days only for now (not load days or load windows; load days later).").
//
// Stored in that day's own record (day phase BRACKET_PHASE, "stop 1.00 take 2.00"), like the exit pair's switch, so every new trading day
// starts at the defaults (strategy.ts: 0.4 percent down, 0.25 percent up) and a restart the same day keeps it. It only moves the two prices
// of a normal entry's bracket: sizing, limits, the gate's checks and the exits' order types are unchanged. A stored value that does not read
// back as two values in range gives the defaults.
//
// `bracket default` (Michael's backlog item of 2026-11-30, built 2026-12-02) writes BRACKET_DEFAULT_VALUE, read back as the defaults, before
// Armed under the same timing rule (decideBracketDefault).
//
// Research input for a human decision, never an instruction to act. Paper trading only.
import type { DayRecord } from "./store.ts";
import { inAfternoonLoad, isLoadDay } from "./load-mode.ts";
import { STOP_FRACTION, TAKE_PROFIT_FRACTION } from "./strategy.ts";

export const BRACKET_PHASE = "bracket";
// `bracket default` (Michael's backlog item of 2026-11-30, built 2026-12-02): the phase is written with this word, which storedBracket reads
// back as null, so the day uses the defaults again. (setPhase writes a value; it cannot remove one.)
export const BRACKET_DEFAULT_VALUE = "default";
// The defaults in words, from the strategy's own fractions: "stop 0.4%, take-profit 0.25%".
export const DEFAULT_BRACKET_IN_WORDS = `stop ${Number((STOP_FRACTION * 100).toFixed(4))}%, take-profit ${Number((TAKE_PROFIT_FRACTION * 100).toFixed(4))}%`;
export const BRACKET_STOP_MIN_PCT = 1;
export const BRACKET_STOP_MAX_PCT = 2;
export const BRACKET_TAKE_MIN_PCT = 1;
export const BRACKET_TAKE_MAX_PCT = 20;

export interface Bracket {
  stopPct: number;
  takePct: number;
}

const USAGE = `write it as \`bracket stop 1% take 2%\` (stop ${BRACKET_STOP_MIN_PCT}% to ${BRACKET_STOP_MAX_PCT}%, take-profit ${BRACKET_TAKE_MIN_PCT}% to ${BRACKET_TAKE_MAX_PCT}%, at most two decimals), or \`bracket default\` for the default exits`;
const PERCENT = /^(-?\d{1,6}(?:\.\d{1,2})?)%$/;
const inRange = (b: Bracket): boolean => b.stopPct >= BRACKET_STOP_MIN_PCT && b.stopPct <= BRACKET_STOP_MAX_PCT && b.takePct >= BRACKET_TAKE_MIN_PCT && b.takePct <= BRACKET_TAKE_MAX_PCT;

// The words after `bracket` (already lower case, split on spaces). At most two decimals; anything outside the ranges is refused.
export function parseBracket(words: readonly string[]): { bracket: Bracket } | { error: string } {
  if (words.length !== 4 || words[0] !== "stop" || words[2] !== "take") return { error: USAGE };
  const stop = PERCENT.exec(words[1]!);
  const take = PERCENT.exec(words[3]!);
  if (!stop || !take) return { error: USAGE };
  const b = { stopPct: Number(stop[1]), takePct: Number(take[1]) };
  if (!(b.stopPct >= BRACKET_STOP_MIN_PCT && b.stopPct <= BRACKET_STOP_MAX_PCT)) return { error: `the stop must be from ${BRACKET_STOP_MIN_PCT}% to ${BRACKET_STOP_MAX_PCT}% (got ${b.stopPct}%)` };
  if (!(b.takePct >= BRACKET_TAKE_MIN_PCT && b.takePct <= BRACKET_TAKE_MAX_PCT)) return { error: `the take-profit must be from ${BRACKET_TAKE_MIN_PCT}% to ${BRACKET_TAKE_MAX_PCT}% (got ${b.takePct}%)` };
  return { bracket: b };
}

export const formatBracket = (b: Bracket): string => `stop ${b.stopPct.toFixed(2)} take ${b.takePct.toFixed(2)}`;
export const bracketInWords = (b: Bracket): string => `stop ${b.stopPct}%, take-profit ${b.takePct}%`;

// What the day's record holds, whether or not it applies at a given moment (the limits list). Null: the defaults.
export function storedBracket(day: Pick<DayRecord, "phases"> | null | undefined): Bracket | null {
  const v = day?.phases?.[BRACKET_PHASE];
  const m = typeof v === "string" ? /^stop (\d{1,2}\.\d{2}) take (\d{1,2}\.\d{2})$/.exec(v) : null;
  if (!m) return null;
  const b = { stopPct: Number(m[1]), takePct: Number(m[2]) };
  return inRange(b) ? b : null;
}

// The bracket for a normal entry signalled at time t, or null for the defaults: never on a load day (its afternoon included), never inside
// an afternoon load window.
export function bracketAt(day: Pick<DayRecord, "phases" | "openAt" | "closeAt" | "isTradingDay"> | null | undefined, t: Date): Bracket | null {
  if (!day || isLoadDay(day) || inAfternoonLoad(day, t)) return null;
  return storedBracket(day);
}

// Line 6 of the limits list, only when a bracket is set (at the defaults the list is as before).
export function bracketLine(day: Pick<DayRecord, "phases">): string | null {
  const b = storedBracket(day);
  if (!b) return null;
  return isLoadDay(day) ? `6. bracket: ${bracketInWords(b)} is stored but NOT used: it is a load day, and it applies on normal days only` : `6. bracket: ${bracketInWords(b)}, that day only (not in a load window)`;
}

// Michael: "set with the limits". The same timing as a limit before Armed; after Armed it is locked. Pure: no clock, no network.
export function decideBracket(day: DayRecord, b: Bracket, now: Date, messageAt: Date, mode: "edit" | "tighten"): { ok: true; value: string } | { ok: false; reply: string } {
  const why = bracketRefusal(day, now, messageAt, mode);
  return why ? { ok: false, reply: why } : { ok: true, value: formatBracket(b) };
}

// Why the day's bracket cannot be changed now, or null. Shared by `bracket stop X% take Y%` and `bracket default` (the same timing rule).
function bracketRefusal(day: DayRecord, now: Date, messageAt: Date, mode: "edit" | "tighten"): string | null {
  if (!day.isTradingDay) return "That day is not a trading day, so the bracket was not changed.";
  if (day.status === "lapsed") return "Too late: that day opened with limits undecided, so there is no trading that day and the bracket was not changed.";
  const asked = day.phases.request && day.phases.request !== "skipped" ? new Date(day.phases.request) : null;
  if (!asked || messageAt < asked) return "That message is older than the request for that day, so I ignored it.";
  if (mode === "tighten" || day.phases.armed !== undefined || day.phases.rearm !== undefined) return "Locked: the day is armed, so the bracket can no longer be changed. It opens again with the next evening post.";
  if (!day.openAt || now >= day.openAt) return "Too late: that day has already opened, so the bracket was not changed.";
  if (isLoadDay(day)) return "Not changed: it is a load day, and the bracket setting applies on normal days only. Send `load off` first if you want a normal day.";
  return null;
}

// `bracket default` (Michael, 2026-11-30: "a \"bracket default\" command that returns the day to the default bracket before Armed"). The same
// timing rule as `bracket stop` first, so after Armed it gives the same reason. Then, while trailing is on for that day, it is refused
// (`trailOn`, the caller's read of the same record): trailing needs a bracket set, so `trail off` comes first (the builder's safer choice,
// for Michael to confirm). With no bracket set there is nothing to change (`already`; the caller words that reply, naming the day).
// Pure: no clock, no network.
export function decideBracketDefault(day: DayRecord, now: Date, messageAt: Date, mode: "edit" | "tighten", trailOn: boolean): { ok: true; value: string; was: Bracket } | { ok: false; reply: string } | { ok: false; already: true } {
  const why = bracketRefusal(day, now, messageAt, mode);
  if (why) return { ok: false, reply: why };
  const was = storedBracket(day);
  if (trailOn) return { ok: false, reply: `Not changed: trailing is on for that day, and it needs a bracket set. Send \`trail off\` first, then \`bracket default\`.` };
  if (!was) return { ok: false, already: true };
  return { ok: true, value: BRACKET_DEFAULT_VALUE, was };
}
