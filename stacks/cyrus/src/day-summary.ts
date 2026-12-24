// Michael's messaging fix of 2026-12-17 (night; group 2, wording only, "no change to what any command does"), word for word in the C2 log:
// "A message with several commands gets ONE reply, in ONE Discord message, well under the 2,000-character limit. Fold the day's summary
// into it ... One short line per command, no explanations. ... Keep every limit listed explicitly."
// The day's summary that ends (heads) the reply to any message that set or tried to set a day setting: one line each, read from the STORED
// day record (never from the text typed), with the same facts the long replies and the `status` lines state (a stored setting that is NOT
// used, on a load day or with no bracket, says so). Pure: no clock (the caller passes `now`), no network, no store. Words only: nothing here
// decides anything.
import type { DayRecord } from "./store.ts";
import type { LimitName } from "./limits.ts";
import { addMinutes, centralClock, dayWord } from "./time.ts";
import { DEFAULT_BRACKET_IN_WORDS, bracketInWords, storedBracket } from "./bracket.ts";
import { CAPPED_WAIT_MS, pctWords, storedCapped } from "./capped.ts";
import { UNCAPPED_TAKE_PCT, storedTrail, trailUsed } from "./trail.ts";
import { LOAD_MAX_POSITION_USD, isLoadDay, loadState } from "./load-mode.ts";
import { exitPairOn } from "./exit-pair.ts";
import { r1On } from "./r1.ts";

// The Armed message goes out this many minutes before the open (the worker arms then; commands.ts targetDay and the morning line use the same 5).
export const ARMED_MINUTES_BEFORE_OPEN = 5;

export const HELP_HINT = "`help <command>` explains one.";

export function limitsShort(day: Pick<DayRecord, "limits" | "decided" | "status">): string {
  const l = day.limits;
  const w = (n: LimitName) => (day.status !== "approved" && !day.decided[n] ? " (waiting)" : "");
  return `position $${l.maxPositionUsd}${w("position")}, loss stop $${l.dailyLossStopUsd}${w("loss")}, ${l.maxTradesPerMinute} orders a minute${w("trades")}, borrowing cap ${l.borrowingCap}${l.borrowingCap === 1 ? " (no borrowing)" : ""}${w("cap")}`;
}

// As bracketStatusLine (commands.ts) and bracketLine (bracket.ts): stored but NOT used on a load day; none stored, the default.
export function bracketShort(day: Pick<DayRecord, "phases">): string {
  const b = storedBracket(day);
  if (!b) return `default (${DEFAULT_BRACKET_IN_WORDS})`;
  return isLoadDay(day) ? `${bracketInWords(b)}, stored but NOT used: a load day` : bracketInWords(b);
}

// As cappedStatusLine (capped.ts): used only on a normal day with a bracket set.
export function cappedShort(day: Pick<DayRecord, "phases">): string {
  const pct = storedCapped(day);
  if (pct === null) return "off";
  if (isLoadDay(day)) return `on (cushion ${pctWords(pct)}) but NOT used: a load day`;
  if (!storedBracket(day)) return `on (cushion ${pctWords(pct)}) but NOT used: no bracket is set`;
  return `on, cushion ${pctWords(pct)}, ${CAPPED_WAIT_MS / 1000} s`;
}

// As trailLine (trail.ts) and the `status` trail line: used only on a normal day with a bracket set (trail.ts trailAt).
export function trailShort(day: Pick<DayRecord, "phases">): string {
  const s = storedTrail(day);
  if (!s) return trailUsed(day) ? "off since `trail off`" : "off";
  if (isLoadDay(day)) return "on but NOT used: a load day";
  const b = storedBracket(day);
  if (!b) return "on but NOT used: no bracket is set";
  return `on, ${s.uncapped ? `uncapped (take-profit ${UNCAPPED_TAKE_PCT}%)` : "capped"}, distance ${s.distancePct ?? b.stopPct}%, start ${s.startPct}%, step ${s.stepPct}%`;
}

// As loadLine (load-mode.ts), short.
export function modeShort(day: Pick<DayRecord, "phases">): string {
  const s = loadState(day);
  if (s === "on") return `load day (cheap list, 1 share churn, at most $${LOAD_MAX_POSITION_USD} a position until the mid-day pause, then a normal day)`;
  if (s === "ended") return `load window switched off (still at most $${LOAD_MAX_POSITION_USD} a position until the mid-day pause, then a normal day)`;
  return "normal";
}

// The closing line: what can still change. Before Armed, any change (and, on a pending day, the rule of the open, as the limits list said it);
// from Armed (or re-arming, or an approved day inside its last 5 minutes before the open) until the close, a limit can only be lowered; then
// nothing for that day.
export function summaryClosing(day: DayRecord, now: Date): string {
  if (!day.isTradingDay) return HELP_HINT;
  if (day.status === "lapsed") return `That day opened with limits undecided, so there is no trading that day. ${HELP_HINT}`;
  if (day.closeAt && now >= day.closeAt) return `That day's session has closed. ${HELP_HINT}`;
  const armedAt = day.openAt ? addMinutes(day.openAt, -ARMED_MINUTES_BEFORE_OPEN) : null;
  const armed = day.phases.armed !== undefined || day.phases.rearm !== undefined || (day.status === "approved" && armedAt !== null && now >= armedAt);
  if (armed) return `Armed: a limit can only be lowered until the next evening post. ${HELP_HINT}`;
  const pending = day.status === "pending" ? "Not all decided yet: if any limit is still waiting at the open, I will not trade that day.\n" : "";
  return `${pending}Change any of these until Armed${armedAt ? ` (${centralClock(armedAt)})` : ""}. ${HELP_HINT}`;
}

// What the lines of one message did, for the heading of one day's summary (Michael's messaging cleanup of 2026-12-21: "the heading must not
// say "set" when every line was refused"). `stored`: a line stored something for this day. `lines`: every line of the message. `refused` and
// `failed` (not understood, not read, or an error): the lines not carried out, less those that were for another day only.
// `error`: one of the failed lines ended in an error (it may have acted in part, as a `flatten` whose stop flag was not saved). `settingMissed`:
// a line not carried out was, or may have been, a day setting. `settingError`: a day setting ended in an error, so what it changed is not known.
export interface LineOutcomes {
  stored: boolean;
  lines: number;
  refused: number;
  failed: number;
  error: boolean;
  settingMissed: boolean;
  settingError: boolean;
}

const NONE_CHANGED = "none of these settings changed";

// The heading: "set (approved)" exactly as before when every line was accepted; otherwise the day's status first, so it never reads as the
// answer to a refused line, then what is true of the whole message.
// "None of these settings changed" speaks only of the settings listed under it: another line of the message (`stop`, `flatten`, `resume`, `go`,
// `hold`, `load afternoon`) may have acted (group 2, round 1).
export function summaryHeading(day: Pick<DayRecord, "tradeDate" | "status">, o?: LineOutcomes): string {
  const name = dayWord(day.tradeDate);
  const notDone = o ? o.refused + o.failed : 0;
  if (!o || (o.stored && notDone === 0)) return `**${name}: set (${day.status})**`;
  const count = `${notDone} line${notDone === 1 ? "" : "s"} ${o.failed === 0 ? "refused" : o.error ? "not fully done" : "not done"}`;
  let what: string;
  if (o.stored) what = `${o.settingMissed ? "set in part" : "set"}, ${count}`;
  else if (o.settingError) what = `as stored now, ${count}`;
  else if (notDone === 0) what = NONE_CHANGED;
  else if (o.refused === o.lines) what = `${NONE_CHANGED}, ${o.lines === 1 ? "refused" : "every line refused"}`;
  else what = `${NONE_CHANGED}, ${count}`;
  return `**${name} (${day.status}): ${what}**`;
}

// The day's settings, one line each: the approval reply, `limits`, the morning line (Michael's request of 2026-12-23: one style).
export function settingLines(day: DayRecord): string[] {
  return [
    `- Limits: ${limitsShort(day)}`,
    `- Bracket: ${bracketShort(day)}`,
    `- Exit pairs: ${exitPairOn(day) ? "on" : "off"}`,
    `- Capped entries: ${cappedShort(day)}`,
    `- Trail: ${trailShort(day)}`,
    `- Mode: ${modeShort(day)}`,
    ...(r1On(day) ? ["- R1: on"] : []),
  ];
}

export function daySummary(day: DayRecord, now: Date, o?: LineOutcomes): string {
  return [summaryHeading(day, o), ...settingLines(day), summaryClosing(day, now)].join("\n");
}
